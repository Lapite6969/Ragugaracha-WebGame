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
      const rows = await call("profile_frame_orders", { query: { select: "order_id,account_id,amount,frame,status,tno,enc_data,enc_info,tran_cd", order_id: `eq.${id}`, limit: "1" } });
      const row = rows?.[0];
      return row ? { id: row.order_id, account: row.account_id, amount: Number(row.amount), frame: row.frame, status: row.status, tno: row.tno, encData: row.enc_data, encInfo: row.enc_info, tranCd: row.tran_cd } : null;
    },
    async saveCallback(id, callback) { return rpc("begin_profile_frame_order", { p_order_id: id, p_enc_data: callback.encData, p_enc_info: callback.encInfo, p_tran_cd: callback.tranCd }); },
    async saveRegistration(id, transaction) {
      await call("profile_frame_orders", { method: "PATCH", query: { order_id: `eq.${id}`, status: "eq.ready" }, prefer: "return=minimal", body: { approval_key: transaction.approvalKey, pay_url: transaction.payUrl, trace_no: transaction.traceNo } });
    },
    async saveApproval(id, tno) {
      const rows = await call("profile_frame_orders", { method: "PATCH", query: { order_id: `eq.${id}`, status: "eq.confirming" }, prefer: "return=representation", body: { tno } });
      return Boolean(rows?.length);
    },
    async completeOrder(id, tno) { return rpc("complete_profile_frame_order", { p_order_id: id, p_tno: tno }); },
    async failOrder(id) { return rpc("fail_profile_frame_order", { p_order_id: id }); },
    async setTraceNo(id, traceNo) { await call("profile_frame_orders", { method: "PATCH", query: { order_id: `eq.${id}`, status: "eq.ready" }, prefer: "return=minimal", body: { trace_no: traceNo } }); },
  };
}

function normalizePem(value) { return String(value || "").trim().replace(/\\n/g, "\n"); }

function createKcpClient({ mode, siteCode, certificate, privateKey, privateKeyPassword, publicOrigin }) {
  const base = mode === "live" ? "https://spl.kcp.co.kr" : "https://stg-spl.kcp.co.kr";
  const key = crypto.createPrivateKey({ key: privateKey, format: "pem", passphrase: privateKeyPassword });
  const signature = (text) => crypto.sign("RSA-SHA256", Buffer.from(text, "utf8"), key).toString("base64");
  async function post(address, body) {
    const response = await fetch(`${base}${address}`, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw problem(503, "KCP 응답을 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    return result;
  }
  return {
    async register(order) {
      const payMethod = "CARD", regType = "web", goodMoney = String(order.amount);
      const signed = [siteCode, goodMoney, payMethod, regType, order.id].join("^");
      const result = await post("/std/brpay/treg", {
        site_cd: siteCode,
        kcp_cert_info: certificate,
        ordr_idxx: order.id,
        pay_method: payMethod,
        good_mny: goodMoney,
        good_name: ORDER_NAME,
        reg_type: regType,
        ret_URL: `${publicOrigin}/api/shop/return`,
        fail_url: `${publicOrigin}/api/shop/fail?order=${encodeURIComponent(order.id)}`,
        kcp_sign_data: signature(signed),
      });
      if (result.Code !== "0000" || result.paymentMethod !== "CARD" || typeof result.approvalKey !== "string" || typeof result.PayUrl !== "string") {
        throw problem(502, "KCP 결제창을 열지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
      }
      const payUrl = new URL(result.PayUrl);
      if (payUrl.protocol !== "https:" || !payUrl.hostname.endsWith(".kcp.co.kr")) throw problem(502, "KCP 결제창 주소를 확인할 수 없습니다.");
      return { payUrl: payUrl.href, approvalKey: result.approvalKey, traceNo: String(result.traceNo || "") };
    },
    async approve(order, callback) {
      return post("/gw/enc/v1/payment", {
        site_cd: siteCode,
        kcp_cert_info: certificate,
        enc_data: callback.encData,
        enc_info: callback.encInfo,
        tran_cd: callback.tranCd,
        ordr_mony: String(order.amount),
        pay_type: "PACA",
        ordr_no: order.id,
        ordr_idxx: order.id,
      });
    },
  };
}

function createShop({ accounts, supabaseUrl = "", supabaseKey = "", mode = "", siteCode = "", certificate = "", privateKey = "", privateKeyPassword = "", publicOrigin = "" }) {
  const config = {
    mode: String(mode).trim(),
    siteCode: String(siteCode).trim(),
    certificate: normalizePem(certificate),
    privateKey: normalizePem(privateKey),
    privateKeyPassword: String(privateKeyPassword),
    publicOrigin: String(publicOrigin).trim().replace(/\/$/, ""),
  };
  let kcp = null;
  let configError = false;
  try {
    if (["test", "live"].includes(config.mode) && /^[A-Z0-9]{5}$/.test(config.siteCode)
      && config.certificate.includes("-----BEGIN CERTIFICATE-----") && config.privateKey.includes("-----BEGIN ENCRYPTED PRIVATE KEY-----")
      && config.privateKeyPassword && /^https:\/\//.test(config.publicOrigin)) {
      kcp = createKcpClient({ mode: config.mode, siteCode: config.siteCode, certificate: config.certificate, privateKey: config.privateKey, privateKeyPassword: config.privateKeyPassword, publicOrigin: config.publicOrigin });
    }
  } catch { configError = true; }
  const store = supabaseUrl && supabaseKey ? createSupabaseShopStore({ url: supabaseUrl, key: supabaseKey }) : null;
  const enabled = Boolean(kcp && store && accounts.durable);
  const callbackLocks = new Map();

  async function status(account) {
    const ready = enabled && await store.ready();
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
    const created = { id, account, amount: PRICE };
    try {
      let transaction = reserved.approval_key && reserved.pay_url
        ? { approvalKey: reserved.approval_key, payUrl: reserved.pay_url, traceNo: reserved.trace_no || "" }
        : null;
      if (!transaction) {
        transaction = await kcp.register(created);
        await store.saveRegistration(id, transaction);
      }
      return {
        orderId: id,
        payUrl: transaction.payUrl,
        fields: {
          site_cd: config.siteCode,
          PayUrl: transaction.payUrl,
          pay_method: "CARD",
          currency: "410",
          ordr_idxx: id,
          shop_user_id: account,
          good_mny: String(PRICE),
          good_name: ORDER_NAME,
          approval_key: transaction.approvalKey,
          Ret_URL: `${config.publicOrigin}/api/shop/return`,
          site_name: "라꾸까라차",
        },
      };
    } catch (error) {
      await store.failOrder(id).catch(() => {});
      throw error;
    }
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

  async function completeCallback(input) {
    const id = String(input.ordr_idxx || "");
    if (!/^frame-[a-f0-9]{32}$/.test(id)) throw problem(400, "주문 정보를 확인할 수 없습니다.");
    if (callbackLocks.has(id)) return callbackLocks.get(id);
    const running = processCallback(id, input).finally(() => callbackLocks.delete(id));
    callbackLocks.set(id, running);
    return running;
  }

  async function processCallback(id, input) {
    const saved = await store.readOrder(id);
    if (!saved) throw problem(404, "주문을 찾을 수 없습니다.");
    if (saved.status === "paid") return { orderId: id, paid: true };
    if (saved.status === "confirming" && saved.tno) {
      const completed = await store.completeOrder(id, saved.tno);
      const frame = typeof completed === "string" ? completed : completed?.frame;
      if (frame && FRAMES.includes(frame)) return { orderId: id, paid: true };
      throw problem(503, "결제 결과 저장을 마치지 못했습니다. 잠시 뒤 다시 확인해 주세요.");
    }
    if (input.res_cd !== "0000" || typeof input.enc_data !== "string" || input.enc_data.length > 16_000 || typeof input.enc_info !== "string" || input.enc_info.length > 16_000 || typeof input.tran_cd !== "string" || !/^[A-Z0-9]{8}$/.test(input.tran_cd)) {
      await store.failOrder(id).catch(() => {});
      return { orderId: id, paid: false };
    }
    const callback = { encData: input.enc_data, encInfo: input.enc_info, tranCd: input.tran_cd };
    const begun = await store.saveCallback(id, callback);
    if (!begun || typeof begun !== "object") throw problem(409, "결제 주문 상태를 확인할 수 없습니다.");
    const order = { id: begun.order_id, account: begun.account_id, amount: Number(begun.amount), status: begun.status };
    if (order.status === "paid") return { orderId: id, paid: true };
    if (order.status !== "confirming") throw problem(409, "결제 주문 상태를 확인할 수 없습니다.");
    const approved = await kcp.approve(order, callback);
    if (approved?.res_cd !== "0000" || Number(approved.amount) !== order.amount || approved.pay_method !== "PACA" || typeof approved.tno !== "string" || !approved.tno) {
      await store.failOrder(id).catch(() => {});
      return { orderId: id, paid: false };
    }
    let savedApproval = false;
    for (let attempt = 0; attempt < 3 && !savedApproval; attempt += 1) {
      try { savedApproval = await store.saveApproval(id, approved.tno); }
      catch { if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1))); }
    }
    if (!savedApproval) throw problem(503, "결제 승인을 저장하지 못했습니다. 결제 결과를 다시 확인해 주세요.");
    let completed;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try { completed = await store.completeOrder(id, approved.tno); break; }
      catch (error) { if (attempt === 2) throw error; await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1))); }
    }
    const frame = typeof completed === "string" ? completed : completed?.frame;
    if (!frame || !FRAMES.includes(frame)) throw problem(503, "결제는 확인됐지만 보상 저장을 마치지 못했습니다.");
    await accounts.load(order.account, { fresh: true }).catch(() => {});
    return { orderId: id, paid: true };
  }

  async function fail(id) {
    if (!/^frame-[a-f0-9]{32}$/.test(id || "")) return;
    await store?.failOrder(id).catch(() => {});
  }

  return { status, order, result, completeCallback, fail, isOpen: async () => enabled && store.ready(), configError };
}

module.exports = { PRICE, createShop };
