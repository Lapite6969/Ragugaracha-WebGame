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
    let response;
    try {
      response = await fetch(address, {
        method,
        headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw Object.assign(new Error("Supabase shop request failed"), { diagnostic: "DB_NETWORK" });
    }
    const text = await response.text();
    let value;
    try { value = JSON.parse(text); } catch { value = null; }
    if (!response.ok) {
      const code = typeof value?.code === "string" && /^[A-Z0-9_-]{1,32}$/.test(value.code) ? value.code : "";
      throw Object.assign(new Error("Supabase shop request failed"), {
        statusCode: response.status,
        code: value?.code,
        diagnostic: `DB_HTTP_${response.status}${code ? `_${code}` : ""}`,
      });
    }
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
    // 아직 끝나지 않은 주문. 한 계정에 하나만 있다.
    async pendingOrder(account) {
      const rows = await call("profile_frame_orders", { query: { select: "order_id,status", account_id: `eq.${account}`, status: "in.(ready,confirming)", order: "created_at.desc", limit: "1" } });
      return rows?.[0] ? { id: rows[0].order_id, status: rows[0].status } : null;
    },
    async beginPortoneOrder(id, tno) { return rpc("begin_portone_frame_order", { p_order_id: id, p_tno: tno }); },
    async completeOrder(id, tno) { return rpc("complete_profile_frame_order", { p_order_id: id, p_tno: tno }); },
    async failOrder(id) { return rpc("fail_profile_frame_order", { p_order_id: id }); },
  };
}

function createPortoneClient({ apiSecret }) {
  return {
    async readPayment(id) {
      let response;
      try {
        response = await fetch(`https://api.portone.io/payments/${encodeURIComponent(id)}`, {
          headers: { Authorization: `PortOne ${apiSecret}`, Accept: "application/json" },
          signal: AbortSignal.timeout(15_000),
        });
      } catch {
        throw Object.assign(problem(503, "포트원 결제 정보를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요."), { diagnostic: "PORTONE_NETWORK" });
      }
      const payment = await response.json().catch(() => null);
      if (!response.ok || !payment) throw Object.assign(problem(503, "포트원 결제 정보를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요."), { diagnostic: `PORTONE_HTTP_${response.status}` });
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
    // 결제하고 나서 창이 닫혔거나 저장이 끊긴 사람에게는 상점을 다시 열 때 마저 준다.
    let restored = null;
    if (ready && account) {
      try { restored = (await settlePending(account))?.frame || null; }
      catch (error) { process.stderr.write(`지난 주문 확인 실패: ${error.diagnostic || error.message}\n`); }
    }
    return { open: ready, test: config.mode === "test", price: PRICE, stagePoints: STAGE_POINTS, restored, account: account ? await accounts.summary(account) : null };
  }

  // 채널은 결제하는 쪽 브라우저가 고른다. 실제 판매 중에는 돈이 오가지 않는 테스트 채널의 결제를 받지 않는다.
  function testInLive(payment) { return config.mode === "live" && payment.channel?.type !== "LIVE"; }
  // 끝나지 않은 주문이 있으면 포트원에 물어보고 마무리한다. 결제된 주문이면 보상을 주고, 환불된 주문이면 닫아서 새로 살 수 있게 한다.
  async function settlePending(account) {
    const pending = await store.pendingOrder(account);
    if (!pending) return null;
    let payment = null;
    try { payment = await portone.readPayment(pending.id); }
    catch (error) { if (error.diagnostic !== "PORTONE_HTTP_404") throw error; }
    const unpaid = payment?.status === "CANCELLED" || (payment?.status === "PAID" && testInLive(payment));
    if (unpaid) { await store.failOrder(pending.id); return null; }
    if (payment?.status === "PAID") return complete(account, pending.id);
    if (payment?.status === "PAY_PENDING") throw problem(409, "결제 결과를 확인하고 있습니다. 잠시 뒤 다시 확인해 주세요.");
    return null;
  }

  async function order(account, buyerEmail) {
    if (typeof buyerEmail !== "string" || buyerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      throw problem(409, "결제용 이메일 정보를 확인할 수 없습니다. Google 계정에서 다시 로그인해 주세요.");
    }
    if (!enabled || !await store.ready()) throw problem(503, "결제 연결을 확인할 수 없습니다.");
    const settled = await settlePending(account);
    if (settled) return { orderId: settled.orderId, completed: true };
    const requestedId = `frame-${crypto.randomBytes(16).toString("hex")}`;
    let saved;
    try { saved = await store.createOrder({ id: requestedId, account, amount: PRICE }); }
    catch (error) {
      if (error.code === "P0001") throw problem(409, "뽑을 수 있는 테두리가 없습니다.");
      if (error.code === "P1002") throw problem(409, "결제 결과를 확인하고 있습니다. 잠시 뒤 다시 확인해 주세요.");
      throw Object.assign(problem(503, "주문을 저장하지 못했습니다."), { diagnostic: error.diagnostic || "DB_ORDER_SAVE" });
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
        customer: { email: buyerEmail },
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
    if (payment.status !== "PAID") throw problem(409, "결제가 완료되지 않았습니다.");
    const wrong = [
      ["ID", payment.id !== id], ["AMOUNT", Number(payment.amount?.total) !== saved.amount], ["CURRENCY", payment.currency !== "KRW"],
      ["ORDER_NAME", payment.orderName !== ORDER_NAME], ["STORE", payment.storeId !== config.storeId],
      ["TEST_CHANNEL", testInLive(payment)],
    ].find(([, failed]) => failed);
    if (wrong) throw Object.assign(problem(409, "결제 정보가 주문과 일치하지 않습니다."), { diagnostic: `MISMATCH_${wrong[0]}` });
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

module.exports = { PRICE, createPortoneClient, createShop };
