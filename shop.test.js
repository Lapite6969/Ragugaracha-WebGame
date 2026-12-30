"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { FRAMES, accountId, createAccounts, supabaseStore } = require("./accounts.js");
const { PRICE, createShop } = require("./shop.js");

const ME = accountId("me"), OTHER = accountId("other"), EMAIL = "buyer@example.com";
const DB = "https://db.example.com", STORE = "store-1", CHANNEL = "channel-1";

// 가짜 포트원과 가짜 Supabase. 실제 결제사와 저장소에는 아무것도 보내지 않는다.
// 표와 함수는 portone-frame-shop.sql과 같게 움직인다.
function setup(t, { mode = "live", options = {} } = {}) {
  const db = { orders: [], inventory: [], accounts: new Map(), failComplete: 0 };
  const portone = { payments: new Map(), reads: 0, down: false };
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body ?? null) });
  const refuse = (code) => reply(400, { code, message: code });
  const row = (order) => ({ ...order });
  const rpc = {
    profile_frame_shop_ready: () => reply(200, true),
    create_profile_frame_order({ p_order_id, p_account_id, p_amount }) {
      const mine = db.orders.filter((order) => order.account_id === p_account_id);
      const ready = mine.filter((order) => order.status === "ready").at(-1);
      if (ready) return reply(200, row(ready));
      if (mine.some((order) => order.status === "confirming")) return refuse("P1002");
      const frame = FRAMES.find((name) => !db.inventory.some((item) => item.account_id === p_account_id && item.frame === name));
      if (!frame) return refuse("P0001");
      const order = { order_id: p_order_id, account_id: p_account_id, amount: p_amount, frame, status: "ready", tno: null };
      db.orders.push(order);
      return reply(200, row(order));
    },
    begin_portone_frame_order({ p_order_id, p_tno }) {
      const order = db.orders.find((item) => item.order_id === p_order_id);
      if (!order) return reply(200, null);
      if (order.status === "ready") Object.assign(order, { status: "confirming", tno: p_tno });
      else if (!["confirming", "paid"].includes(order.status) || order.tno !== p_tno) return reply(200, null);
      return reply(200, row(order));
    },
    complete_profile_frame_order({ p_order_id, p_tno }) {
      if (db.failComplete > 0) { db.failComplete -= 1; return reply(500, { code: "XX000" }); }
      const order = db.orders.find((item) => item.order_id === p_order_id);
      if (order?.status === "paid") return reply(200, { frame: order.frame });
      if (order?.status !== "confirming" || order.tno !== p_tno) return refuse("P0001");
      order.status = "paid";
      db.inventory.push({ account_id: order.account_id, frame: order.frame });
      db.accounts.set(order.account_id, { points: 0, frame: order.frame });
      return reply(200, { frame: order.frame });
    },
    fail_profile_frame_order({ p_order_id }) {
      const order = db.orders.find((item) => item.order_id === p_order_id && ["ready", "confirming"].includes(item.status));
      if (order) order.status = "failed";
      return reply(200, Boolean(order));
    },
  };
  globalThis.fetch = async (address, request = {}) => {
    const url = new URL(address);
    if (url.origin === "https://api.portone.io") {
      portone.reads += 1;
      if (portone.down) throw new Error("연결 끊김");
      assert.equal(request.headers.Authorization, "PortOne secret");
      const payment = portone.payments.get(decodeURIComponent(url.pathname.split("/").at(-1)));
      return payment ? reply(200, payment) : reply(404, { type: "PAYMENT_NOT_FOUND" });
    }
    assert.equal(url.origin, DB, `다른 곳으로 보냄: ${address}`);
    const target = url.pathname.replace("/rest/v1/", ""), is = (name) => url.searchParams.get(name)?.replace(/^eq\./, "");
    if (target.startsWith("rpc/")) return rpc[target.slice(4)](JSON.parse(request.body));
    if (target === "profile_frame_inventory") return reply(200, db.inventory.filter((item) => item.account_id === is("account_id")));
    if (target === "game_accounts") return reply(200, is("account_id") ? [db.accounts.get(is("account_id"))].filter(Boolean) : []);
    if (target === "profile_frame_orders" && is("order_id")) return reply(200, db.orders.filter((item) => item.order_id === is("order_id")).map(row));
    if (target === "profile_frame_orders") return reply(200, db.orders.filter((item) => item.account_id === is("account_id") && ["ready", "confirming"].includes(item.status)).slice(-1).map(row));
    throw new Error(`모르는 요청: ${address}`);
  };
  const accounts = createAccounts({ store: supabaseStore({ url: DB, headers: () => ({}) }), durable: true });
  const shop = createShop({ accounts, supabaseUrl: DB, supabaseKey: "key", mode, storeId: STORE, channelKey: CHANNEL, apiSecret: "secret", publicOrigin: "https://ragugaracha.app", ...options });
  // 손님이 결제창에서 결제를 마친 상태를 만든다.
  const pay = (order, changes = {}) => portone.payments.set(order.orderId, {
    status: "PAID", id: order.orderId, transactionId: `tx-${order.orderId}`, storeId: STORE, orderName: order.payment.orderName,
    channel: { type: mode === "live" ? "LIVE" : "TEST", key: CHANNEL }, amount: { total: PRICE }, currency: "KRW", ...changes,
  });
  const buy = async (account = ME) => {
    const order = await shop.order(account, EMAIL);
    pay(order);
    return shop.complete(account, order.orderId);
  };
  return { shop, accounts, db, portone, pay, buy };
}

test("결제하면 바로 뽑히고, 가진 테두리는 다시 나오지 않으며, 다 모으면 더 살 수 없다", async (t) => {
  const { shop, buy, accounts } = setup(t);
  const drawn = [];
  for (let turn = 0; turn < FRAMES.length; turn += 1) drawn.push((await buy()).frame);
  assert.deepEqual([...drawn].sort(), [...FRAMES].sort());
  assert.equal(accounts.frame(ME).id, drawn.at(-1), "방금 뽑은 테두리를 바로 쓴다");
  await assert.rejects(shop.order(ME, EMAIL), /뽑을 수 있는 테두리가 없습니다/);
  assert.equal((await shop.status(OTHER)).account.frames.length, 0);
});

test("같은 결제를 여러 번 보내도 한 번만 뽑는다", async (t) => {
  const { shop, pay, db } = setup(t);
  const order = await shop.order(ME, EMAIL);
  pay(order);
  const results = await Promise.all([1, 2, 3].map(() => shop.complete(ME, order.orderId)));
  results.push(await shop.complete(ME, order.orderId));
  assert.equal(new Set(results.map((item) => item.frame)).size, 1);
  assert.equal(db.inventory.length, 1);
});

test("금액, 통화, 가게, 상품이 다르거나 남의 주문이면 아무것도 주지 않는다", async (t) => {
  const { shop, pay, db } = setup(t);
  const order = await shop.order(ME, EMAIL);
  for (const [changes, code] of [[{ amount: { total: 1 } }, "AMOUNT"], [{ currency: "USD" }, "CURRENCY"], [{ storeId: "store-2" }, "STORE"], [{ orderName: "다른 상품" }, "ORDER_NAME"]]) {
    pay(order, changes);
    await assert.rejects(shop.complete(ME, order.orderId), { status: 409, diagnostic: `MISMATCH_${code}` });
  }
  pay(order, { status: "FAILED" });
  await assert.rejects(shop.complete(ME, order.orderId), { status: 409, message: "결제가 완료되지 않았습니다." });
  pay(order);
  await assert.rejects(shop.complete(OTHER, order.orderId), { status: 404 });
  await assert.rejects(shop.complete(ME, "frame-x"), { status: 400 });
  await assert.rejects(shop.complete(null, order.orderId), { status: 401 });
  assert.equal(db.inventory.length, 0);
});

test("실제 판매 중에는 테스트 채널로 한 결제를 받지 않고, 그 주문을 닫아 새로 살 수 있게 한다", async (t) => {
  const { shop, pay, db } = setup(t);
  const order = await shop.order(ME, EMAIL);
  pay(order, { channel: { type: "TEST", key: "sandbox" } });
  await assert.rejects(shop.complete(ME, order.orderId), { status: 409, diagnostic: "MISMATCH_TEST_CHANNEL" });
  assert.equal((await shop.status(ME)).restored, null);
  assert.equal(db.inventory.length, 0);
  assert.notEqual((await shop.order(ME, EMAIL)).orderId, order.orderId);

  const trial = setup(t, { mode: "test" });
  assert.equal((await trial.buy()).status, "paid", "테스트로 열어 둔 상점에서는 테스트 결제가 된다");
});

test("결제한 뒤 창이 닫혀도 상점을 다시 열면 한 번만 마저 준다", async (t) => {
  const { shop, pay, db } = setup(t);
  pay(await shop.order(ME, EMAIL));
  const reopened = await shop.status(ME);
  assert.ok(FRAMES.includes(reopened.restored));
  assert.deepEqual(reopened.account.frames, [reopened.restored]);
  assert.equal((await shop.status(ME)).restored, null, "두 번 주지 않는다");
  assert.equal(db.inventory.length, 1);
});

test("보상 저장이 끊겨 확인 중에 멈춘 주문도 다시 열면 풀린다", async (t) => {
  const { shop, pay, db } = setup(t);
  const order = await shop.order(ME, EMAIL);
  pay(order);
  db.failComplete = 3;
  await assert.rejects(shop.complete(ME, order.orderId));
  assert.equal(db.orders[0].status, "confirming");
  const again = await shop.order(ME, EMAIL);
  assert.deepEqual(again, { orderId: order.orderId, completed: true }, "새로 결제시키지 않고 지난 결제를 마무리한다");
  assert.equal(db.inventory.length, 1);
  assert.equal((await shop.order(ME, EMAIL)).completed, undefined, "그다음에는 새로 살 수 있다");
});

test("환불된 주문 번호는 다시 쓰지 않고, 결제하지 않은 주문은 이어서 쓴다", async (t) => {
  const { shop, pay, portone } = setup(t);
  const first = await shop.order(ME, EMAIL);
  assert.equal((await shop.order(ME, EMAIL)).orderId, first.orderId, "결제창만 닫은 사람은 같은 주문을 이어서 쓴다");
  pay(first, { status: "CANCELLED" });
  const second = await shop.order(ME, EMAIL);
  assert.notEqual(second.orderId, first.orderId);
  pay(second, { status: "PAY_PENDING" });
  await assert.rejects(shop.order(ME, EMAIL), { status: 409 });
  portone.down = true;
  assert.equal((await shop.status(ME)).open, true, "포트원이 잠시 안 되어도 상점 화면은 열린다");
  await assert.rejects(shop.order(ME, EMAIL), { status: 503, diagnostic: "PORTONE_NETWORK" });
});

test("설정이 빠졌거나 이메일이 없으면 주문을 만들지 않는다", async (t) => {
  for (const options of [{ mode: "" }, { mode: "real" }, { storeId: "" }, { channelKey: "" }, { apiSecret: "" }, { publicOrigin: "http://ragugaracha.app" }, { supabaseKey: "" }]) {
    const { shop, db } = setup(t, { options });
    assert.equal((await shop.status(ME)).open, false, JSON.stringify(options));
    await assert.rejects(shop.order(ME, EMAIL), { status: 503 });
    assert.equal(db.orders.length, 0);
  }
  const { shop } = setup(t);
  for (const email of [undefined, "", "없음", `${"a".repeat(250)}@b.co`]) await assert.rejects(shop.order(ME, email), { status: 409 });
});

test("보관함 표가 아직 없으면 테두리 없이 계정을 보여 준다", async (t) => {
  const { accounts } = setup(t);
  const inner = globalThis.fetch;
  globalThis.fetch = async (address, request) => String(address).includes("profile_frame_inventory")
    ? { ok: false, status: 404, json: async () => ({ code: "PGRST205" }), text: async () => "" } : inner(address, request);
  assert.deepEqual((await accounts.summary(ME)).frames, []);
});
