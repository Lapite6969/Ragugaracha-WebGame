"use strict";

// 프로필 테두리 상점. 결제는 토스페이먼츠로 하고, 금액 확인과 승인과 뽑기는 모두 여기(서버)에서 한다.
const crypto = require("crypto");
const { FRAMES, STAGE_POINTS } = require("./accounts.js");

const PRICE = 5_000;
const ORDER_NAME = "프로필 테두리 뽑기 1회";
const TOSS_API = "https://api.tosspayments.com/v1/payments";

function problem(status, message) { return Object.assign(new Error(message), { status }); }

function tossClient(secretKey) {
  const headers = { Authorization: `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`, "Content-Type": "application/json" };
  async function call(address, options = {}) {
    const response = await fetch(`${TOSS_API}${address}`, { ...options, headers: { ...headers, ...options.headers }, signal: AbortSignal.timeout(20_000) });
    const body = await response.json().catch(() => ({}));
    if (response.ok) return body;
    // 4xx만 확실한 거절이다. 나머지는 결제가 되었을 수도 있으므로 나중에 다시 확인한다.
    throw Object.assign(new Error(body.message || "결제사 응답 오류"), { code: body.code, refused: response.status >= 400 && response.status < 500 && ![408, 429].includes(response.status) });
  }
  return {
    confirm: (order, paymentKey) => call("/confirm", { method: "POST", headers: { "Idempotency-Key": order.id }, body: JSON.stringify({ paymentKey, orderId: order.id, amount: order.amount }) }),
    find: (order) => call(`/orders/${encodeURIComponent(order.id)}`),
    refund: (paymentKey, reason) => call(`/${encodeURIComponent(paymentKey)}/cancel`, { method: "POST", headers: { "Idempotency-Key": `refund-${paymentKey}`.slice(0, 300) }, body: JSON.stringify({ cancelReason: reason }) }),
  };
}

function createShop({ accounts, clientKey = "", secretKey = "", sellerInfo = "" }) {
  const { store } = accounts;
  const mode = /^(test|live)_ck_/.exec(clientKey)?.[1];
  const keysMatch = Boolean(mode) && secretKey.startsWith(`${mode}_sk_`);
  // 실제 돈을 받으려면 판매자 정보가 있고, 산 물건이 사라지지 않는 곳에 저장되어야 한다.
  const configured = keysMatch && (mode === "test" || Boolean(sellerInfo && accounts.durable));
  const toss = configured ? tossClient(secretKey) : null;
  const finishing = new Map();
  const isOpen = () => configured && accounts.isReady();
  const left = (entry) => FRAMES.filter((name) => !entry.frames.includes(name));

  async function draw(order, payment) {
    // 결제사가 돌려준 값이 주문과 같을 때만 뽑는다.
    if (payment.orderId !== order.id || payment.totalAmount !== order.amount || payment.currency !== "KRW") throw problem(409, "결제 내용이 주문과 다릅니다.");
    if (payment.status !== "DONE") {
      if (["CANCELED", "PARTIAL_CANCELED", "ABORTED", "EXPIRED"].includes(payment.status)) await store.moveOrder(order.id, ["confirming"], { status: "failed" });
      return null;
    }
    for (let attempt = 0; attempt <= FRAMES.length; attempt += 1) {
      const choices = left(await accounts.load(order.account, { fresh: true }));
      if (!choices.length) {
        await toss.refund(payment.paymentKey, "더 뽑을 테두리가 없습니다.");
        await store.moveOrder(order.id, ["confirming"], { status: "refunded" });
        throw problem(409, "모든 테두리를 이미 가지고 있어 결제를 취소했습니다.");
      }
      const frame = choices[crypto.randomInt(choices.length)];
      try {
        if (await store.moveOrder(order.id, ["confirming"], { status: "paid", frame, paymentKey: payment.paymentKey })) {
          await accounts.load(order.account, { fresh: true });
          // 새로 뽑은 테두리를 바로 쓴다. 실패해도 상점에서 고를 수 있다.
          await accounts.setFrame(order.account, frame).catch(() => {});
          return frame;
        }
        return (await store.readOrder(order.id))?.frame || null;
      } catch (error) { if (!error.duplicate) throw error; }
    }
    throw problem(503, "뽑기를 마치지 못했습니다. 상점을 다시 열어 주세요.");
  }
  // 같은 주문은 한 번에 하나씩만 처리한다.
  function once(orderId, work) {
    if (!finishing.has(orderId)) finishing.set(orderId, work().finally(() => finishing.delete(orderId)));
    return finishing.get(orderId);
  }

  // 결제는 됐는데 뽑기가 끝나지 않은 주문을 마저 처리한다.
  async function resume(account) {
    const frames = [];
    for (const order of await store.unfinishedOrders(account)) {
      try {
        const frame = await once(order.id, async () => draw(order, await toss.find(order)));
        if (frame) frames.push(frame);
      } catch (error) { process.stderr.write(`결제 재확인 실패: ${error.message}\n`); }
    }
    return frames;
  }

  async function status(account) {
    const shop = { price: PRICE, open: isOpen(), test: mode === "test", seller: configured ? sellerInfo : "", stagePoints: STAGE_POINTS };
    if (!account) return { ...shop, account: null };
    const restored = shop.open ? await resume(account) : [];
    return { ...shop, restored, account: await accounts.summary(account) };
  }

  async function order(account) {
    if (!isOpen()) throw problem(503, "지금은 뽑을 수 없습니다.");
    if (!left(await accounts.load(account, { fresh: true })).length) throw problem(409, "모든 테두리를 이미 가지고 있습니다.");
    const id = `frame-${crypto.randomBytes(16).toString("hex")}`;
    await store.insertOrder({ id, account, amount: PRICE });
    // 결제사에는 계정 정보 대신, 추측할 수 없는 값을 보낸다.
    const customerKey = crypto.createHmac("sha256", secretKey).update(account).digest("hex").slice(0, 48);
    return { orderId: id, amount: PRICE, orderName: ORDER_NAME, clientKey, customerKey };
  }

  async function confirm(account, { orderId, paymentKey, amount }) {
    if (!configured) throw problem(503, "지금은 뽑을 수 없습니다.");
    if (!/^frame-[a-f0-9]{32}$/.test(orderId || "") || typeof paymentKey !== "string" || !/^[\w-]{1,200}$/.test(paymentKey)) throw problem(400, "결제 정보가 올바르지 않습니다.");
    const saved = await store.readOrder(orderId);
    if (!saved || saved.account !== account) throw problem(404, "주문을 찾을 수 없습니다.");
    if (saved.status === "paid") return { frame: saved.frame };
    if (!["ready", "confirming"].includes(saved.status)) throw problem(409, "이미 끝난 주문입니다.");
    if (Number(amount) !== saved.amount) throw problem(400, "결제 금액이 주문과 다릅니다.");
    return once(orderId, async () => {
      if (!left(await accounts.load(account, { fresh: true })).length) throw problem(409, "모든 테두리를 이미 가지고 있습니다. 결제되지 않았습니다.");
      if (!await store.moveOrder(orderId, ["ready", "confirming"], { status: "confirming", paymentKey })) return (await store.readOrder(orderId))?.frame || null;
      let payment;
      try { payment = await toss.confirm(saved, paymentKey); }
      catch (error) {
        if (error.code === "ALREADY_PROCESSED_PAYMENT") payment = await toss.find(saved);
        else if (error.refused) {
          await store.moveOrder(orderId, ["confirming"], { status: "failed" });
          throw problem(402, error.message);
        } else throw problem(503, "결제를 확인하고 있습니다. 잠시 뒤 상점을 다시 열어 주세요.");
      }
      return draw(saved, payment);
    }).then((frame) => {
      if (!frame) throw problem(409, "결제가 완료되지 않았습니다.");
      return { frame };
    });
  }

  return { status, order, confirm, isOpen };
}

module.exports = { PRICE, createShop };
