"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const SKINS = require("./skins.js"), CAST = require("./cast.js");
const { createProgress, fileProgressStore } = require("./progress.js");
const { createSkinShop, titleOf } = require("./skin-shop.js");

const ME = "google_me", OTHER = "google_other", EMAIL = "buyer@example.com", DAY = 86_400_000;

// 가짜 결제사와 임시 파일만 쓴다. 바깥으로는 아무것도 보내지 않는다.
async function setup(t, options = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "skin-")), "progress.json"), clock = { at: 1.82e12 }; // 무료 기간이 끝난 뒤
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true, force: true }));
  const store = fileProgressStore(file), broken = { write: false };
  const progress = createProgress({ store: { ...store, write: (...args) => broken.write ? Promise.reject(new Error("끊김")) : store.write(...args) }, now: () => clock.at });
  await progress.refreshLeaders();
  const payments = new Map();
  const portone = { async readPayment(id) { if (!payments.has(id)) throw Object.assign(new Error("없음"), { diagnostic: "PORTONE_HTTP_404" }); return payments.get(id); } };
  const shop = createSkinShop({ progress, durable: true, mode: "live", storeId: "store-1", channelKey: "channel-1", publicOrigin: "https://game.example", portone, now: () => clock.at, ...options });
  const pay = (order, change = {}) => payments.set(order.orderId, { id: order.orderId, status: "PAID", amount: { total: order.payment.totalAmount }, currency: "KRW", orderName: order.payment.orderName, storeId: "store-1", channel: { type: "LIVE" }, transactionId: "t-1", ...change });
  return { shop, progress, payments, pay, clock, broken, store };
}

test("값은 3,000원에서 100,000원 사이이고, 많이 살수록 따로 살 때보다 싸다", () => {
  // 아직 팔지 않는 보스는 값을 셈하지 않는다.
  for (const id of SKINS.items().filter((one) => SKINS.bossSale() || SKINS.kindOf(one) !== "boss")) {
    const { price, full, left } = SKINS.quote(id);
    assert.ok(price >= 3_000 && price <= 100_000 && price <= full && left.length, id);
    assert.ok(titleOf(id).length <= 40 && !titleOf(id).includes("undefined"), id);
  }
  const saved = (id) => { const { price, full } = SKINS.quote(id); return 1 - price / full; };
  assert.ok(saved("set-pirate") > 0.15 && saved("all-all") > saved("set-pirate"));
  // 이미 가진 것이 있으면 묶음 값에서 뺀다. 남은 것을 하나씩 사는 것보다 비싸지 않다.
  const owned = ["who-pirate-shiori", "plate-pirate"], part = SKINS.quote("set-pirate", owned);
  assert.ok(part.price < SKINS.quote("set-pirate").price && part.price <= part.full);
  assert.equal(SKINS.quote("set-pirate", SKINS.contains("set-pirate")).price, 0);
  assert.deepEqual([SKINS.contains("set-none"), SKINS.contains("who-pirate-none"), SKINS.contains("__proto__"), SKINS.contains("")], [[], [], [], []]);
});

test("파는 캐릭터는 모두 자기 목소리가 있고, 그 목소리는 이야기에서 나오지 않는다", () => {
  const game = fs.readFileSync(path.join(__dirname, "game.js"), "utf8"), [, ids] = game.match(/const WHO_VOICES = Object\.freeze\(\[([^\]]*)\]\)/), voiced = ids.match(/[a-z]+-(?:[a-z]+|\d+)/g) || [], sold = SKINS.contains("all-all").filter((one) => SKINS.kindOf(one) === "who").map(SKINS.pictureOf);
  for (const id of sold) assert.ok(voiced.includes(id), `${id} 목소리 없음`);
  for (const id of voiced) for (const clip of ["start", "vote", "voteEnd", "mafiaWin", "citizenWin"]) assert.ok(fs.statSync(path.join(__dirname, "assets/voice/who", id, `ko-${clip}.mp3`)).size > 4_000, `${id} ${clip}`);
  assert.match(game, /function wornVoice\(clip\) \{\s+if \(state\.room\?\.story/);
});

test("파는 캐릭터는 모두 그림이 있다", () => {
  for (const id of SKINS.contains("all-all")) {
    if (!["who", "dress"].includes(SKINS.kindOf(id))) continue;
    for (const folder of ["", "face/", "m/"]) assert.ok(fs.existsSync(path.join(__dirname, "assets/cast", folder, `${SKINS.pictureOf(id)}.webp`)), `${folder}${id}`);
    if (SKINS.kindOf(id) === "who") assert.ok(CAST.ART[SKINS.pictureOf(id)], id);
  }
});

test("결제가 확인된 주문만 스킨을 주고, 두 번 불러도 한 번만 준다", async (t) => {
  const { shop, progress, pay } = await setup(t);
  const order = await shop.order(ME, "set-pirate", EMAIL);
  assert.match(order.orderId, /^skin-[a-f0-9]{32}$/);
  assert.equal(order.payment.totalAmount, SKINS.quote("set-pirate").price);
  await assert.rejects(shop.complete(ME, order.orderId), /결제가 완료되지 않았습니다/);
  assert.deepEqual((await progress.looks(ME)).owned, []);
  pay(order);
  await assert.rejects(shop.complete(OTHER, order.orderId), /주문을 찾을 수 없습니다/);
  const [one, two] = await Promise.all([shop.complete(ME, order.orderId), shop.complete(ME, order.orderId)]);
  assert.deepEqual(one, two);
  assert.deepEqual((await progress.looks(ME)).owned.sort(), SKINS.contains("set-pirate").sort());
  // 저절로 바뀌지 않는다. 쓰기를 눌러야 다른 사람에게도 보인다.
  assert.equal(progress.look(ME), null);
  for (const [slot, id] of [["plate", "plate-pirate"], ["who", "who-pirate-shiori"], ["fx", "fx-pirate"]]) await shop.use(ME, slot, id);
  assert.deepEqual(progress.look(ME), { plate: "pirate", who: "pirate-shiori", fx: "pirate" });
  await assert.rejects(shop.order(ME, "set-pirate", EMAIL), /이미 가지고 있는/);
  assert.equal((await shop.order(ME, "all-all", EMAIL)).payment.totalAmount, SKINS.quote("all-all", SKINS.contains("set-pirate")).price);
});

test("금액, 통화, 상품 이름, 상점, 테스트 결제가 다르면 주지 않는다", async (t) => {
  for (const [change, code] of [[{ amount: { total: 100 } }, "AMOUNT"], [{ currency: "USD" }, "CURRENCY"], [{ orderName: "다른 것" }, "ORDER_NAME"], [{ storeId: "x" }, "STORE"], [{ channel: { type: "TEST" } }, "TEST_CHANNEL"], [{ id: "x" }, "ID"]]) {
    const { shop, progress, pay } = await setup(t), order = await shop.order(ME, "who-pink-momo", EMAIL);
    pay(order, change);
    await assert.rejects(shop.complete(ME, order.orderId), (error) => error.diagnostic === `MISMATCH_${code}`);
    assert.deepEqual((await progress.looks(ME)).owned, []);
  }
});

test("결제하고 화면을 닫았어도 상점을 다시 열면 받고, 환불하면 빠진다", async (t) => {
  const { shop, progress, pay, payments, clock } = await setup(t);
  const order = await shop.order(ME, "fx-space", EMAIL);
  pay(order);
  const opened = await shop.status(ME);
  assert.equal(opened.restored.item, "fx-space");
  assert.deepEqual(opened.account.owned, ["fx-space"]);
  assert.equal(opened.items.find((item) => item.id === "fx-space").price, 0);
  payments.get(order.orderId).status = "CANCELLED";
  clock.at += DAY;
  assert.deepEqual((await shop.status(ME)).account.owned, []);
  assert.equal(progress.look(ME), null);
  assert.equal((await shop.order(ME, "fx-space", EMAIL)).payment.totalAmount, SKINS.PRICE.fx, "환불한 뒤에는 다시 살 수 있다");
});

test("같은 물건을 다시 누르면 앞의 주문을 이어 쓰고, 저장하지 못하면 결제창을 열지 않는다", async (t) => {
  const { shop, broken } = await setup(t);
  const first = await shop.order(ME, "plate-dev", EMAIL), second = await shop.order(ME, "plate-dev", EMAIL);
  assert.equal(first.orderId, second.orderId);
  broken.write = true;
  await assert.rejects(shop.order(ME, "plate-space", EMAIL), (error) => error.status === 503);
  broken.write = false;
  await assert.rejects(shop.order(ME, "who-pirate-none", EMAIL), /없는 스킨/);
  await assert.rejects(shop.order(ME, "plate-space", "이메일 아님"), /이메일/);
});

test("가진 스킨만, 맞는 자리에만 쓸 수 있고 빼기도 된다", async (t) => {
  const { shop, progress, pay } = await setup(t), order = await shop.order(ME, "who-dev-shin", EMAIL);
  pay(order); await shop.complete(ME, order.orderId);
  await assert.rejects(shop.use(ME, "who", "who-dev-nene"), /가지고 있지 않은/);
  await assert.rejects(shop.use(ME, "plate", "who-dev-shin"), /가지고 있지 않은/);
  await assert.rejects(shop.use(ME, "level", "who-dev-shin"), /요청/);
  await shop.use(ME, "who", null);
  assert.equal(progress.look(ME), null);
  assert.deepEqual((await shop.use(ME, "who", "who-dev-shin")).use, { plate: null, who: "who-dev-shin", fx: null });
  assert.equal(progress.view(ME).looks.use.who, "who-dev-shin");
});

test("주문한 서버와 결제를 확인하는 서버가 달라도 스킨을 받는다", async (t) => {
  const { shop, progress, pay, payments, store } = await setup(t);
  const other = createProgress({ store, now: () => 1.82e12 });
  await other.refreshLeaders();
  await other.looks(ME);
  const order = await shop.order(ME, "who-pink-momo", EMAIL);
  pay(order);
  const second = createSkinShop({ progress: other, durable: true, mode: "live", storeId: "store-1", channelKey: "channel-1", publicOrigin: "https://game.example", portone: { readPayment: async (id) => payments.get(id) }, now: () => 1.82e12 });
  await second.complete(ME, order.orderId);
  // 앞 서버가 그 뒤에 다른 기록을 저장해도 산 스킨은 지워지지 않는다.
  progress.count(ME, "game"); await progress.flush();
  assert.deepEqual((await progress.looks(ME)).owned, ["who-pink-momo"]);
  assert.deepEqual((await other.looks(ME)).owned, ["who-pink-momo"]);
});

test("무료 기간에는 누구나 상점의 스킨을 쓰고 스킨 결제는 막히며, 1월 31일 0시에 산 것과 운영자 계정만 빼고 모두 회수한다", async (t) => {
  const { shop, progress, pay, clock } = await setup(t), everything = SKINS.contains("all-all").sort(), until = Date.parse("2027-01-31T00:00:00+09:00");
  assert.equal(SKINS.gift.until, until);
  // 무료 기간보다 먼저 결제한 사람이 있다고 친다.
  const order = await shop.order(OTHER, "who-pirate-shiori", EMAIL); pay(order); await shop.complete(OTHER, order.orderId);
  progress.unlockAll("google_master"); await progress.load("google_master");
  clock.at = until - 1;
  assert.deepEqual((await progress.looks(ME)).owned.filter((id) => SKINS.kindOf(id) !== "boss").sort(), everything);
  assert.deepEqual(progress.ownedNow("guest_1").filter((id) => SKINS.kindOf(id) !== "boss").sort(), everything, "계정을 잇지 않아도 이야기와 봇은 만난다");
  for (const [slot, id] of [["plate", "plate-pirate"], ["who", "who-horror-ren"], ["fx", "fx-space"]]) await shop.use(ME, slot, id);
  assert.deepEqual(progress.look(ME), { plate: "pirate", who: "horror-ren", fx: "space" });
  const status = await shop.status(ME);
  assert.deepEqual(status.account.owned, [], "빌린 것은 산 것으로 적지 않는다");
  assert.ok(status.items.every((item) => !["who", "plate", "fx"].includes(SKINS.kindOf(item.id)) || item.price > 0));
  for (const id of ["who-horror-ren", "set-pirate", "all-all"]) await assert.rejects(shop.order(ME, id, EMAIL), /모든 스킨이 무료/);
  clock.at = until;
  assert.deepEqual([(await progress.looks(ME)).owned, progress.ownedNow("guest_1"), progress.look(ME)], [[], [], null]);
  await assert.rejects(shop.use(ME, "who", "who-horror-ren"));
  assert.deepEqual((await progress.looks(OTHER)).owned, ["who-pirate-shiori"], "결제한 것은 남는다");
  assert.ok(everything.every((id) => progress.ownedNow("google_master").includes(id)));
  assert.equal((await shop.order(ME, "who-horror-ren", EMAIL)).payment.totalAmount, SKINS.PRICE.who);
});

test("결제 연결이나 저장소가 없으면 팔지 않는다", async (t) => {
  const { shop } = await setup(t, { durable: false });
  assert.equal((await shop.status(ME)).open, false);
  await assert.rejects(shop.order(ME, "plate-dev", EMAIL), (error) => error.status === 503);
});

// 하나라도 빠지면 올린 뒤 게임 서버가 켜지지 않는다.
test("운영자 계정은 모든 스킨과 직업, 이야기를 가지고, 다른 계정에는 아무 영향이 없다", async (t) => {
  const { shop, progress } = await setup(t);
  progress.unlockAll(ME);
  for (const id of [ME, OTHER]) await progress.load(id);
  const mine = (await progress.looks(ME)).owned, boss = SKINS.bossesOf("pirate")[0];
  for (const world of Object.keys(SKINS.WORLDS)) { assert.ok(SKINS.hasTheme(world, mine)); for (const hero of SKINS.STORIES[world] || []) assert.ok(SKINS.hasStory(world, hero, mine), `${world}-${hero}`); for (const id of [...SKINS.partsOf(world), ...SKINS.bossesOf(world)]) assert.ok(mine.includes(id), id); }
  assert.deepEqual([progress.hasJob(ME, "sniper"), progress.hasJob(OTHER, "sniper")], [true, false]);
  const [view, other] = [progress.view(ME), progress.view(OTHER)];
  assert.ok(view.master && Object.values(view.jobs).every((job) => job.open) && view.skins.every((skin) => skin.open));
  assert.ok(!other.master && !other.looks.owned.length && Object.values(other.jobs).every((job) => !job.open));
  // 아직 팔지 않는 보스의 모습도 쓸 수 있고, 이미 가진 것을 다시 사게 하지는 않는다.
  assert.equal((await shop.use(ME, "who", boss)).use.who, boss);
  await assert.rejects(shop.order(ME, "who-pirate-nagi", EMAIL), /이미 가지고/);
  await assert.rejects(shop.use(OTHER, "who", boss), /가지고 있지 않은/);
});

test("서버가 부르는 파일은 모두 컨테이너에 담긴다", () => {
  const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8"), seen = new Set(), queue = ["server.js"];
  while (queue.length) {
    const name = queue.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    if (name.endsWith(".js")) for (const [, next] of read(name).matchAll(/require\("\.\/([\w.-]+)"\)/g)) queue.push(/\.\w+$/.test(next) ? next : `${next}.js`);
  }
  const copied = read("cloudflare/Dockerfile").match(/^COPY server\.js .*$/m)[0].split(/\s+/), sent = read(".dockerignore").split(/\r?\n/);
  for (const name of seen) assert.ok(copied.includes(name) && sent.includes(`!${name}`), name);
});

test("보스는 한 명에 59,000원이고 묶음에 들지 않으며, 사면 그 스타일의 보스 테마곡이 열린다", async (t) => {
  assert.equal(SKINS.PRICE.boss, 59_000);
  for (const world of Object.keys(SKINS.WORLDS)) {
    assert.ok(!SKINS.contains(`set-${world}`).some((id) => id.startsWith("boss-")) && !SKINS.contains("all-all").some((id) => id.startsWith("boss-")));
    for (const id of SKINS.bossesOf(world)) {
      for (const size of ["", "face"]) assert.ok(fs.existsSync(path.join(__dirname, SKINS.fileOf(SKINS.pictureOf(id), size))), id);
      assert.ok(CAST.BOSSES.has(SKINS.pictureOf(id)), id);
    }
  }
  const [id] = Object.keys(SKINS.WORLDS).flatMap(SKINS.bossesOf);
  assert.ok(id);
  const { shop, progress, pay } = await setup(t);
  if (!SKINS.bossSale()) { // 팔기 전에는 보이기만 하고 살 수 없다
    const item = (await shop.status(ME)).items.find((one) => one.id === id);
    assert.ok(item.soon && item.price === 59_000 && item.names.every(Boolean));
    await assert.rejects(shop.order(ME, id, EMAIL), { status: 400 });
    return;
  }
  const order = await shop.order(ME, id, EMAIL);
  assert.equal(order.payment.totalAmount, 59_000);
  pay(order);
  assert.deepEqual((await shop.complete(ME, order.orderId)).gives, [id]);
  await shop.use(ME, "who", id);
  const { owned, use } = await progress.looks(ME);
  assert.equal(use.who, id);
  assert.deepEqual(Object.keys(SKINS.WORLDS).filter((world) => SKINS.hasSong(world, owned)), [SKINS.worldOf(id)]);
});

test("이야기의 인물이 보스로 나오는 편은 첫 화면의 상점 배너에 미리 나오지 않는다", () => {
  assert.ok(SKINS.isPerson("boss-classic-26") && !SKINS.isPerson("boss-classic-20"));
  assert.ok(require("./skin-shop.js").bossCards().every((card) => !SKINS.isPerson(card.id)));
});
test("캐릭터를 사면 그 테마의 화면과 이야기, 음악이 열리고, 기본 테마의 첫 이야기는 무료다", () => {
  assert.equal(SKINS.PRICE.who, 5_000);
  const worlds = Object.keys(SKINS.WORLDS), open = (rule, owned) => worlds.filter((world) => rule(world, owned));
  assert.deepEqual([open(SKINS.hasTheme, []), open(SKINS.hasSong, [])], [["classic"], []]);
  assert.ok(Object.keys(CAST.ROUTES.classic).some((hero) => SKINS.hasStory("classic", hero, [])));
  for (const world of worlds.filter((one) => one !== "classic")) {
    for (const hero of Object.keys(CAST.ROUTES[world])) assert.ok(!SKINS.hasStory(world, hero, ["plate-pink", `plate-${world}`, `fx-${world}`]), "이름표나 연출로는 열리지 않는다");
    for (const id of SKINS.partsOf(world).filter((one) => SKINS.kindOf(one) === "who")) {
      assert.deepEqual([open(SKINS.hasTheme, [id]), open(SKINS.hasSong, [id])], [["classic", world], [world]]);
      assert.ok(Object.keys(CAST.ROUTES[world]).some((hero) => SKINS.hasStory(world, hero, [id])), `${id}: 읽을 이야기가 있다`);
    }
  }
  // 이야기가 따로 있는 주인공은 자기 이야기만 연다.
  for (const [world, heroes] of Object.entries(SKINS.STORIES)) for (const hero of heroes) {
    assert.ok(SKINS.PEOPLE[world].includes(`${world}-${hero}`) && Object.hasOwn(CAST.ROUTES[world], hero), hero);
    assert.deepEqual(heroes.filter((one) => SKINS.hasStory(world, one, [`who-${world}-${hero}`]) && `${world}-${one}` !== SKINS.FREE_STORY), `${world}-${hero}` === SKINS.FREE_STORY ? [] : [hero]);
  }
  // 함께 나오는 사람을 사면 그 사람이 나오는 이야기가 열린다.
  for (const [world, routes] of Object.entries(CAST.ROUTES)) for (const [hero, people] of Object.entries(routes)) for (const who of people) {
    if (!SKINS.PEOPLE[world]?.includes(`${world}-${who}`) || SKINS.STORIES[world].includes(who)) continue;
    const opened = Object.keys(routes).filter((one) => SKINS.hasStory(world, one, [`who-${world}-${who}`]) && `${world}-${one}` !== SKINS.FREE_STORY);
    assert.ok(opened.some((one) => routes[one].includes(who)) || world === SKINS.FREE && !opened.length, `${world}-${who}: ${opened}`);
  }
  // 파는 이야기가 화면 파일로 새어 나가지 않는다.
  assert.deepEqual(fs.readFileSync(path.join(__dirname, ".assetsignore"), "utf8").split(/\r?\n/).filter((line) => line.includes("assets/story")), [`!/assets/story/${SKINS.FREE_STORY}-*.json`]);
  assert.match(fs.readFileSync(path.join(__dirname, "server.js"), "utf8"), /isSold = decoded\.startsWith\("\/assets\/story\/"\) && !decoded\.startsWith\(`\/assets\/story\/\$\{SKINS\.FREE_STORY\}-`\)/);
});
