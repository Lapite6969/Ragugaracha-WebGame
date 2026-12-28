"use strict";

const crypto = require("node:crypto");
const { FRAMES, STAGE_POINTS } = require("./accounts.js");

const PRICE = 5_000;
const ORDER_NAME = "프로필 테두리 뽑기 1회";

function problem(status, message) { return Object.assign(new Error(message), { status }); }

function createSupabaseShopStore({ url, key }) {
  const headers = { apikey: key, "Content-Type": "application/json", ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}) };
  async function call(target, { method = "GET", query = {}, body, prefer = "" } = {}) {
    const address = new URL(`/rest/v1/${target}`, url);
    for (const [name, value] of Object.entries(query)) address.searchParams.set(name, value);
    const response = await fetch(address, {
      method,
      headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
    const text = await response.text();
    let value;
    try { value = JSON.parse(text); } catch { value = null; }
    if (!response.ok) throw Object.assign(new Error(`Supabase shop request failed (${response.status})`), { statusCode: response.status, code: value?.code });
    return value;
  }
  const rpc = (name, body) => call(`rpc/${name}`, { method: "POST", body });
  return {
    async ready() {
      try { return (await rpc("profile_frame_shop_ready", {})) === true; }
      catch { return false; }
    },
    async createOrder(order) { return rpc("create_profile_frame_order", { p_order_id: order.id, p_account_id: order.account, p_amount: order.amount }); },
    async readOrder(id) {
      const rows = await call("profile_frame_orders", { query: { select: "order_id,account_id,amount,frame,status,tno", order_id: `eq.${id}`, limit: "1" } });
      const row = rows?.[0];
      return row ? { id: row.order_id, account: row.account_id, amount: Number(row.amount), frame: row.frame, status: row.status, tno: row.tno } : null;
    },
    async beginPortoneOrder(id, tno) { return rpc("begin_portone_frame_order", { p_order_id: id, p_tno: tno }); },
    async completeOrder(id, tno) { return rpc("complete_profile_frame_order", { p_order_id: id, p_tno: tno }); },
    async failOrder(id) { return rpc("fail_profile_frame_order", { p_order_id: id }); },
  };
}

function createPortoneClient({ apiSecret }) {
  return {
    async readPayment(id) {
      const response = await fetch(`https://api.portone.io/payments/${encodeURIComponent(id)}`, {
        headers: { Authorization: `PortOne ${apiSecret}`, Accept: "application/json" },
        signal: AbortSignal.timeout(15_000),
      });
      const payment = await response.json().catch(() => null);
      if (!response.ok || !payment) throw problem(503, "포트원 결제 정보를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
      return payment;
    },
  };
}

function createShop({ accounts, supabaseUrl = "", supabaseKey = "", mode = "", storeId = "", channelKey = "", apiSecret = "", publicOrigin = "" }) {
  const config = {
    mode: String(mode).trim(),
    storeId: String(storeId).trim(),
    channelKey: String(channelKey).trim(),
    apiSecret: String(apiSecret).trim(),
    publicOrigin: String(publicOrigin).trim().replace(/\/$/, ""),
  };
  const portone = ["test", "live"].includes(config.mode) && config.storeId && config.channelKey && config.apiSecret && /^https:\/\//.test(config.publicOrigin)
    ? createPortoneClient({ apiSecret: config.apiSecret }) : null;
  const store = supabaseUrl && supabaseKey ? createSupabaseShopStore({ url: supabaseUrl, key: supabaseKey }) : null;
  const enabled = Boolean(portone && store && accounts.durable);
  const completionLocks = new Map();

  async function status(account) {
    let ready = false;
    try { ready = enabled && await store.ready(); } catch { ready = false; }
    return { open: ready, test: config.mode === "test", price: PRICE, stagePoints: STAGE_POINTS, account: account ? await accounts.summary(account) : null };
  }

  async function order(account) {
    if (!enabled || !await store.ready()) throw problem(503, "결제 연결을 확인할 수 없습니다.");
    const requestedId = `frame-${crypto.randomBytes(16).toString("hex")}`;
    let saved;
    try { saved = await store.createOrder({ id: requestedId, account, amount: PRICE }); }
    catch (error) {
      if (error.code === "P0001") throw problem(409, "뽑을 수 있는 테두리가 없습니다.");
      if (error.code === "P1002") throw problem(409, "결제 결과를 확인하고 있습니다. 잠시 뒤 다시 확인해 주세요.");
      throw problem(503, "주문을 저장하지 못했습니다.");
    }
    const reserved = saved && typeof saved === "object" ? saved : {};
    if (reserved.status !== "ready" || !reserved.frame) throw problem(409, "새 주문을 만들 수 없습니다.");
    const id = reserved.order_id || requestedId;
    return {
      orderId: id,
      payment: {
        storeId: config.storeId,
        channelKey: config.channelKey,
        paymentId: id,
        orderName: ORDER_NAME,
        totalAmount: PRICE,
        currency: "CURRENCY_KRW",
        payMethod: "CARD",
        windowType: { pc: "REDIRECTION", mobile: "REDIRECTION" },
        redirectUrl: `${config.publicOrigin}/pay.html?order=${encodeURIComponent(id)}`,
        forceRedirect: true,
      },
    };
  }

  async function result(account, id) {
    if (!/^frame-[a-f0-9]{32}$/.test(id || "")) throw problem(400, "주문 정보를 확인해 주세요.");
    let saved = await store.readOrder(id);
    if (!saved || saved.account !== account) throw problem(404, "주문을 찾을 수 없습니다.");
    if (saved.status === "confirming" && saved.tno) {
      const completed = await store.completeOrder(id, saved.tno);
      const frame = typeof completed === "string" ? completed : completed?.frame;
      if (frame && FRAMES.includes(frame)) {
        await accounts.load(account, { fresh: true }).catch(() => {});
        saved = { ...saved, frame, status: "paid" };
      }
    }
    return { status: saved.status, frame: saved.status === "paid" ? saved.frame : null };
  }

  async function complete(account, id) {
    if (!account) throw problem(401, "Google 계정을 연결해 주세요.");
    if (!/^frame-[a-f0-9]{32}$/.test(id || "")) throw problem(400, "주문 정보를 확인해 주세요.");
    if (completionLocks.has(id)) return completionLocks.get(id);
    const running = completePayment(account, id).finally(() => completionLocks.delete(id));
    completionLocks.set(id, running);
    return running;
  }

  async function completePayment(account, id) {
    if (!enabled) throw problem(503, "포트원 결제 연결을 확인할 수 없습니다.");
    const saved = await store.readOrder(id);
    if (!saved || saved.account !== account) throw problem(404, "주문을 찾을 수 없습니다.");
    if (saved.status === "paid") return { orderId: id, status: "paid", frame: saved.frame };
    const payment = await portone.readPayment(id);
    if (payment.id !== id || payment.status !== "PAID" || Number(payment.amount?.total) !== saved.amount
      || payment.currency !== "KRW" || payment.orderName !== ORDER_NAME
      || payment.storeId !== config.storeId) {
      throw problem(409, "결제 정보가 주문과 일치하지 않습니다.");
    }
    const transactionId = String(payment.transactionId || id);
    const begun = await store.beginPortoneOrder(id, transactionId);
    if (!begun || typeof begun !== "object" || !["confirming", "paid"].includes(begun.status)) throw problem(409, "결제 주문 상태를 확인할 수 없습니다.");
    if (begun.status === "paid") return { orderId: id, status: "paid", frame: begun.frame };
    let completed;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try { completed = await store.completeOrder(id, transactionId); break; }
      catch (error) { if (attempt === 2) throw error; await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1))); }
    }
    const frame = typeof completed === "string" ? completed : completed?.frame;
    if (!frame || !FRAMES.includes(frame)) throw problem(503, "결제는 확인됐지만 보상 저장을 마치지 못했습니다.");
    await accounts.load(account, { fresh: true }).catch(() => {});
    return { orderId: id, status: "paid", frame };
  }

  return { status, order, result, complete, isOpen: async () => enabled && store.ready() };
}

module.exports = { PRICE, createShop };
