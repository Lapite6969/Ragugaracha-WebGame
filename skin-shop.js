"use strict";

// 스킨 결제. 주문과 산 스킨은 계정의 진행 기록에 함께 저장한다. 결제가 끝났는지는 늘 포트원에 직접 물어본다.
const crypto = require("node:crypto");
const SKINS = require("./skins.js");
const CAST = require("./cast.js");
const STORY = require("./story-words.js");
const { createPortoneClient } = require("./shop.js");

const ORDER_ID = /^skin-[a-f0-9]{32}$/;
const REUSE_MS = 30 * 60_000; // 이 안에 같은 물건을 다시 누르면 앞의 주문을 이어서 쓴다
const WAIT_MS = 7 * 86_400_000; // 결제하지 않은 주문을 지우기까지
const REFUND_CHECK_MS = 30 * 86_400_000; // 이 안에 산 것은 환불됐는지 살핀다
const REFUND_EVERY_MS = 10 * 60_000;

const problem = (status, message, diagnostic) => Object.assign(new Error(message), { status, ...(diagnostic ? { diagnostic } : {}) });
const personName = (picture) => { const [world, id] = picture.split("-"); return CAST.heroOf(world, id)?.name[0] || picture; };
const bossName = (picture, lang = "ko") => { const [world, stage] = picture.split("-"); return STORY.at(STORY.WORLDS[world].boss[stage][0], lang); };
// 메인 화면의 상점 배너에 쓰는 보스들. 그림이 있는 것만 나온다.
const bossCards = () => Object.keys(SKINS.WORLDS).flatMap(SKINS.bossesOf).filter((id) => !SKINS.isPerson(id)).map((id) => ({ id, names: ["ko", "en", "ja"].map((lang) => bossName(SKINS.pictureOf(id), lang)) }));
// 이야기가 사람마다 따로 있는 테마에서, 이 캐릭터를 사면 누구의 이야기가 열리는지. 결제 전에 정확히 적는다.
const storyOf = (id) => { const world = SKINS.worldOf(id), hero = SKINS.kindOf(id) === "who" && (SKINS.STORIES[world] || []).find((one) => SKINS.hasStory(world, one, [id])); return hero ? personName(`${world}-${hero}`) : ""; };
function titleOf(id) {
  const kind = SKINS.kindOf(id), world = SKINS.WORLDS[SKINS.worldOf(id)];
  if (kind === "all") return "모든 스킨";
  if (kind === "who") return `${personName(SKINS.pictureOf(id))} 캐릭터`;
  if (kind === "boss") return `${bossName(SKINS.pictureOf(id))} 보스 스킨과 브금`;
  if (kind === "dress") return `${personName(SKINS.pictureOf(id))} 전용 의상`;
  return `${world} ${SKINS.KINDS[kind]}`;
}

function createSkinShop({ progress, durable = false, mode = "", storeId = "", channelKey = "", apiSecret = "", publicOrigin = "", portone: given = null, now = () => Date.now() }) {
  const config = { mode: String(mode).trim(), storeId: String(storeId).trim(), channelKey: String(channelKey).trim(), publicOrigin: String(publicOrigin).trim().replace(/\/$/, "") };
  const secret = String(apiSecret).trim();
  const portone = given || (["test", "live"].includes(config.mode) && config.storeId && config.channelKey && secret && /^https:\/\//.test(config.publicOrigin) ? createPortoneClient({ apiSecret: secret }) : null);
  const running = new Map(), checked = new Map();
  const isOpen = () => Boolean(portone && durable && progress.isReady());
  const testInLive = (payment) => config.mode === "live" && payment.channel?.type !== "LIVE";

  async function readPayment(id) {
    try { return await portone.readPayment(id); }
    catch (error) { if (error.diagnostic === "PORTONE_HTTP_404") return null; throw error; }
  }
  // 같은 주문을 두 번 처리하지 않게 한 번에 하나씩 한다.
  function once(id, work) {
    if (!running.has(id)) running.set(id, work().finally(() => running.delete(id)));
    return running.get(id);
  }
  async function complete(account, id) {
    if (!account) throw problem(401, "Google 계정을 연결해 주세요.");
    if (!ORDER_ID.test(id || "")) throw problem(400, "주문 정보를 확인해 주세요.");
    if (!isOpen()) throw problem(503, "포트원 결제 연결을 확인할 수 없습니다.");
    return once(id, async () => {
      const order = (await progress.looks(account)).orders[id];
      if (!order) throw problem(404, "주문을 찾을 수 없습니다.");
      const done = { orderId: id, status: "paid", item: order.item, gives: order.gives };
      if (order.status === "paid") return done;
      const payment = await readPayment(id);
      if (payment?.status !== "PAID") throw problem(409, "결제가 완료되지 않았습니다.");
      const wrong = [
        ["ID", payment.id !== id], ["AMOUNT", Number(payment.amount?.total) !== order.price], ["CURRENCY", payment.currency !== "KRW"],
        ["ORDER_NAME", payment.orderName !== titleOf(order.item)], ["STORE", payment.storeId !== config.storeId], ["TEST_CHANNEL", testInLive(payment)],
      ].find(([, failed]) => failed);
      if (wrong) throw problem(409, "결제 정보가 주문과 일치하지 않습니다.", `MISMATCH_${wrong[0]}`);
      await progress.keepLooks(account, (looks) => {
        const saved = looks.orders[id] ||= { ...order };
        Object.assign(saved, { status: "paid", paidAt: now(), tno: String(payment.transactionId || id).slice(0, 80) });
      });
      return done;
    });
  }
  // 결제하고 나서 화면이 닫힌 주문은 마저 주고, 환불된 주문의 스킨은 거둔다.
  async function settle(account) {
    const { orders } = await progress.looks(account), at = now();
    let restored = null;
    for (const [id, order] of Object.entries(orders).filter(([, item]) => item.status === "ready").sort((a, b) => b[1].at - a[1].at).slice(0, 5)) {
      const payment = await readPayment(id);
      if (payment?.status === "PAID" && !testInLive(payment)) restored = await complete(account, id);
      else if (at - order.at > WAIT_MS) await progress.keepLooks(account, (looks) => { delete looks.orders[id]; });
    }
    if (at - (checked.get(account) || 0) < REFUND_EVERY_MS) return restored;
    checked.set(account, at);
    for (const [id] of Object.entries(orders).filter(([, item]) => item.status === "paid" && at - item.paidAt < REFUND_CHECK_MS).sort((a, b) => b[1].paidAt - a[1].paidAt).slice(0, 5)) {
      if ((await readPayment(id))?.status === "CANCELLED") await progress.keepLooks(account, (looks) => { if (looks.orders[id]) looks.orders[id].status = "cancelled"; });
    }
    return restored;
  }
  async function status(account) {
    let restored = null;
    if (isOpen() && account) {
      try { restored = await settle(account); }
      catch (error) { process.stderr.write(`스킨 주문 확인 실패: ${error.diagnostic || error.message}\n`); }
    }
    const looks = account ? await progress.looks(account) : null, owned = looks?.bought || [];
    return {
      open: isOpen(), test: config.mode === "test", restored,
      items: SKINS.items().map((id) => { const isBoss = SKINS.kindOf(id) === "boss", soon = isBoss && !SKINS.bossSale(), { price, full } = soon ? { price: SKINS.PRICE.boss, full: SKINS.PRICE.boss } : SKINS.quote(id, owned); return { id, title: titleOf(id), price, full, ...(soon ? { soon } : {}), ...(storyOf(id) ? { story: storyOf(id) } : {}), ...(isBoss ? { names: ["ko", "en", "ja"].map((lang) => bossName(SKINS.pictureOf(id), lang)) } : {}) }; }),
      account: looks ? { owned, use: looks.use } : null,
    };
  }
  async function order(account, item, buyerEmail) {
    if (typeof buyerEmail !== "string" || buyerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) throw problem(409, "결제용 이메일 정보를 확인할 수 없습니다. Google 계정에서 다시 로그인해 주세요.");
    if (!isOpen()) throw problem(503, "결제 연결을 확인할 수 없습니다.");
    if (!SKINS.contains(item).length) throw problem(400, "없는 스킨입니다.");
    if (SKINS.giftOn(now())) throw problem(409, "지금은 모든 스킨이 무료입니다. 결제하지 않고 상점에서 바로 쓸 수 있습니다.");
    const restored = await settle(account), looks = await progress.looks(account), { price, left } = SKINS.quote(item, looks.bought);
    if (restored && !left.length) return { orderId: restored.orderId, completed: true };
    if (!left.length) throw problem(409, "이미 가지고 있는 스킨입니다.");
    const old = Object.entries(looks.orders).find(([, one]) => one.status === "ready" && one.item === item && one.price === price && now() - one.at < REUSE_MS);
    const id = old?.[0] || `skin-${crypto.randomBytes(16).toString("hex")}`;
    // 주문이 저장된 것을 확인한 다음에만 결제창을 연다. 저장이 안 됐는데 결제되면 줄 물건을 알 수 없다.
    if (!old) await progress.keepLooks(account, (saved) => { saved.orders[id] = { item, price, gives: left, at: now(), status: "ready" }; });
    return {
      orderId: id,
      payment: {
        storeId: config.storeId, channelKey: config.channelKey, paymentId: id, orderName: titleOf(item), totalAmount: price, currency: "CURRENCY_KRW", payMethod: "CARD",
        customer: { email: buyerEmail }, redirectUrl: `${config.publicOrigin}/pay.html?item=${encodeURIComponent(item)}&order=${encodeURIComponent(id)}`, forceRedirect: true,
      },
    };
  }
  async function use(account, slot, id) {
    if (!["plate", "who", "fx"].includes(slot)) throw problem(400, "요청을 확인해 주세요.");
    const { owned } = await progress.looks(account);
    if (id !== null && (!owned.includes(id) || SKINS.SLOTS[SKINS.kindOf(id)] !== slot)) throw problem(400, "가지고 있지 않은 스킨입니다.");
    await progress.keepLooks(account, (looks) => { looks.use[slot] = id; });
    return { use: (await progress.looks(account)).use };
  }
  return { status, order, complete, use, isOpen };
}

module.exports = { bossCards, createSkinShop, titleOf };
