"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { TIERS, SKINS, createProgress, fileProgressStore, tierOf } = require("./progress.js");
const { createAi, fileAiStore, freshPrep, freshRecords, isModel, withPrep } = require("./ai-commander.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");
const shipped = require("./ai-model.json");

async function setup(t, { mmr = {}, ai = null } = {}) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ranked-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const clock = { now: Date.now() };
  const progress = createProgress({ store: fileProgressStore(path.join(folder, "progress.json")), now: () => clock.now });
  const real = progress.mmr;
  progress.mmr = (id) => mmr[id.replace("google_", "")] ?? real(id);
  let hooks;
  createOnlineMultiplayer({ progress, ai, testHooks: (value) => { hooks = value; } });
  const join = (id, rankingKey = `google_${id}`) => {
    const got = [];
    const socket = { session: { playerId: id, rankingKey, nickname: id, ip: "test" }, readyState: 1, OPEN: 1, bufferedAmount: 0, send: (text) => got.push(JSON.parse(text)), got };
    hooks.sockets.set(id, socket);
    hooks.handleMessage(socket, { type: "match.join" });
    return socket;
  };
  const say = (socket, message) => { socket.got.length = 0; hooks.handleMessage(socket, message); return socket.got.find((item) => item.type === "error")?.message || ""; };
  const open = () => { hooks.queueTick(Date.now() + 31_000); return [...hooks.rooms.values()].find((room) => room.ranked); };
  return { folder, progress, hooks, join, say, open, clock };
}
const until = (hooks, room, done) => { let at = Date.now(); for (let count = 0; count < 400 && !done(); count += 1) hooks.tickRoom(room, at += 500); assert.ok(done()); return at; };

// 봇이 무엇을 금지할지는 우연이라, 한 판에 금지되는 수(12개)보다 많은 후보에서 고른다.
const ANY_JOB = ["politician", "doctor", "racer", "agitator", "influencer", "bomber", "ninja", "warden", "herbalist", "architect", "clown", "sniper", "watcher"];
const freeJob = (room) => ANY_JOB.find((id) => !room.bannedJobs.has(id));

// 무료 기간이 끝난 것처럼 만든다.
const paidOnly = (t) => { const { gift } = require("./skins.js"), { until } = gift; gift.until = 0; t.after(() => { gift.until = until; }); };

test("산 캐릭터만 봇으로 오고, 나머지 자리는 이야기 없는 이웃이 앉는다", async (t) => {
  const { hooks, join, open, progress } = await setup(t), { catalog, personalities } = require("./bot-engine.js"), plain = catalog.map((bot) => bot.plain);
  paidOnly(t);
  const bots = (room) => [...room.members.values()].filter((member) => member.isBot);
  join("가"); join("나");
  const before = open();
  assert.ok(bots(before).every((bot) => plain.includes(bot.nickname) && bot.castId === null && Object.values(personalities).some((one) => one.label === bot.botStyle)), "아무도 사지 않은 방");
  hooks.rooms.clear();
  // 한 사람만 샀어도 그 방에는 온다. 따로 팔지 않는 하나비는 같은 테마를 산 사람과 함께 온다. 환불된 것은 오지 않는다.
  await progress.keepLooks("google_다", (looks) => {
    looks.orders.a = { item: "who-pirate-nagi", price: 5_000, gives: ["who-pirate-nagi"], at: 1, status: "paid", paidAt: 1 };
    looks.orders.b = { item: "who-horror-sayo", price: 5_000, gives: ["who-horror-sayo"], at: 1, status: "cancelled", paidAt: 1 };
  });
  join("다"); join("라");
  const after = open(), people = bots(after).filter((bot) => bot.castId);
  assert.deepEqual(people.map((bot) => bot.nickname).sort(), ["나기", "하나비"]);
  assert.equal(new Set(bots(after).map((bot) => bot.nickname)).size, 10);
  assert.ok(bots(after).filter((bot) => !bot.castId).every((bot) => plain.includes(bot.nickname)));
  // 파는 캐릭터는 한 명도 빠짐없이 봇으로 있다.
  const shop = require("./skins.js");
  for (const person of Object.values(shop.PEOPLE).flat()) assert.deepEqual(catalog.filter((bot) => bot.castId === person && shop.hasBot(bot.castId, [`who-${person}`])).length, 1, person);
  assert.equal(plain.filter(Boolean).length, 29);
  // 게임 안에서도 이름과 성격만 쓰고, 산 사람이 누구인지는 알리지 않는다.
  assert.ok(!JSON.stringify(hooks.publicRooms?.() || []).includes("castId"));
});

test("무료 기간에는 아무도 사지 않은 방에도 캐릭터 봇이 온다", async (t) => {
  const { gift } = require("./skins.js"), { until } = gift; gift.until = Infinity; t.after(() => { gift.until = until; });
  const { join, open } = await setup(t);
  join("가"); join("나");
  assert.ok([...open().members.values()].some((member) => member.isBot && member.castId));
});

test("이야기가 하나뿐이던 때 렌이나 유메를 산 사람은 보던 이야기를 잃지 않는다", async (t) => {
  paidOnly(t);
  const { progress } = await setup(t), shop = require("./skins.js"), early = Date.parse("2026-12-31T04:00:00+09:00"), later = Date.parse("2027-01-02T00:00:00+09:00");
  const buy = async (name, item, paidAt, status = "paid") => { await progress.keepLooks(`google_${name}`, (looks) => { looks.orders[item] = { item, price: 5_000, gives: [item], at: paidAt, status, paidAt }; }); return (await progress.looks(`google_${name}`)).owned; };
  assert.deepEqual(await buy("가", "who-horror-ren", early), ["who-horror-ren", "who-horror-sayo"]);
  assert.deepEqual(await buy("나", "who-pink-yume", early), ["who-pink-yume", "who-pink-momo"]);
  assert.deepEqual(await buy("다", "who-horror-ren", later), ["who-horror-ren"]);
  assert.deepEqual(await buy("라", "who-horror-ren", early, "cancelled"), []);
  assert.ok(shop.hasStory("horror", "ren", ["who-horror-ren"]) && !shop.hasStory("horror", "sayo", ["who-horror-ren"]));
});

test("랭킹전은 30초가 지나면 봇으로 12명을 채우고 30분, 마피아 두 명으로 한다", async (t) => {
  const { hooks, join, open } = await setup(t);
  join("가"); join("나");
  hooks.queueTick(Date.now() + 5_000);
  assert.equal(hooks.rooms.size, 0, "30초 전에는 기다린다");
  const room = open();
  assert.equal(room.members.size, 12);
  assert.equal([...room.members.values()].filter((member) => member.isBot).length, 10);
  assert.deepEqual([room.durationMinutes, room.mafiaCount, room.prep.step], [30, 2, "intro"]);
  until(hooks, room, () => room.game);
  assert.equal(room.game.players.length, 12);
  assert.equal(room.game.mafiaIds.length, 2);
});

test("게스트는 랭킹전에 들어갈 수 없고, 랭킹전 미션도 받지 않는다", async (t) => {
  const { hooks, join, open, progress, clock } = await setup(t);
  const guest = join("손님", "손님");
  assert.match(guest.got.find((item) => item.type === "error")?.message || "", /Google/);
  assert.equal(open(), undefined);
  assert.equal(hooks.rooms.size, 0);
  let given = 0;
  for (let day = 0; day < 60; day += 1, clock.now += 86_400_000) {
    const texts = (id) => { const { day: today, week } = progress.view(id); return [...today, ...week].map((item) => item.text).join(); };
    assert.doesNotMatch(texts("손님"), /랭킹전/);
    if (/랭킹전/.test(texts("google_가"))) given += 1;
  }
  assert.ok(given > 0, "Google 계정에는 그대로 나온다");
});

test("점수 차이가 클수록 오래 기다려야 만나고, 너무 크면 사람이 많아도 만나지 못한다", async (t) => {
  const scores = Object.fromEntries([["첫째", 2_000], ["둘째", 1_900], ...Array.from({ length: 11 }, (_, index) => [`마${index}`, 1_500 + index])]);
  const { hooks, join } = await setup(t, { mmr: scores });
  const sockets = Object.fromEntries(Object.keys(scores).map((id) => [id, join(id)])), now = Date.now();
  const humans = () => [...hooks.rooms.values()].map((room) => [...room.members.values()].filter((member) => !member.isBot).map((member) => member.id).sort());
  const seen = (id) => sockets[id].got.filter((message) => message.type === "match").at(-1).count;
  hooks.queueTick(now + 1_000);
  assert.deepEqual([humans().length, seen("첫째"), seen("마0")], [0, 1, 11], "점수가 가까운 사람만 센다");
  hooks.queueTick(now + 20_000);
  assert.equal(seen("첫째"), 2, "100점 차이는 한참 기다린 뒤에 만난다");
  assert.equal(humans().length, 0);
  hooks.queueTick(now + 31_000);
  assert.deepEqual(humans().map((ids) => ids.length).sort(), [11, 2].sort());
  assert.ok(humans().some((ids) => ids.join() === "둘째,첫째"), "400점 차이 나는 사람들과는 묶이지 않는다");
  assert.ok([...hooks.rooms.values()].every((room) => room.members.size === 12));
});

test("금지는 네 방향이 차례로 하고, 금지한 직업은 아무도 고를 수 없다", async (t) => {
  const { hooks, join, say, open } = await setup(t);
  const me = join("가");
  const room = open();
  const side = Math.floor(room.prep.seats.indexOf("가") / 3);
  until(hooks, room, () => room.prep.step === "ban");
  if (side !== room.prep.turn) assert.match(say(me, { type: "room.ban", jobId: "racer" }), /차례/);
  let at = Date.now();
  while (room.prep.turn !== side) hooks.tickRoom(room, at += 500);
  const jobId = freeJob(room);
  assert.equal(say(me, { type: "room.ban", jobId }), "");
  assert.match(say(me, { type: "room.ban", jobId: "ninja" }), /이미/);
  until(hooks, room, () => room.prep.step === "pick");
  assert.ok(room.bannedJobs.has(jobId));
  assert.match(say(me, { type: "room.job.select", jobId }), /./);
});

test("한 직업은 한 명만 할 수 있고, 누가 골랐는지와 시작 위치는 본인에게만 보인다", async (t) => {
  const { hooks, join, say, open, progress } = await setup(t);
  const first = join("가"), second = join("나");
  const room = open();
  const at = until(hooks, room, () => room.prep.step === "pick");
  const jobId = [...ANY_JOB, "impersonator", "power_worker", "social_admin", "bus_union"].find((id) => !room.bannedJobs.has(id) && progress.hasJob("google_가", id));
  assert.equal(say(first, { type: "room.job.select", jobId }), "");
  assert.match(say(second, { type: "room.job.select", jobId }), /이미 다른 참가자/);
  const taken = (id) => hooks.snapshotFor(room, id).room.prep.takenJobs;
  assert.ok(taken("나").includes(jobId) && !taken("가").includes(jobId));
  assert.equal(say(first, { type: "room.start.point", x: 1_200, y: 3_300 }), "");
  const seen = hooks.snapshotFor(room, "나").room;
  assert.equal(seen.prep.start, null);
  assert.equal(seen.members.find((member) => member.id === "가").jobId || "", "");
  assert.deepEqual(hooks.snapshotFor(room, "가").room.prep.start, { x: 1_200, y: 3_300 });
  say(first, { type: "room.ready" });
  hooks.tickRoom(room, at + 100);
  assert.equal(room.game, null, "한 사람만 준비했으면 기다린다");
  say(second, { type: "room.ready" });
  hooks.tickRoom(room, at + 200);
  const player = room.game.players.find((item) => item.id === "가");
  assert.deepEqual([Math.round(player.position.x), Math.round(player.position.y)], [1_200, 3_300]);
  const jobs = room.game.players.map((item) => item.jobId).filter((id) => id !== "civilian");
  assert.equal(new Set(jobs).size, jobs.length, "일반인 말고는 겹치지 않는다");
});

test("준비 중에 나가면 그 자리를 봇이 이어받고, 모두 나가면 방이 없어진다", async (t) => {
  const { hooks, join, say, open, progress } = await setup(t);
  const first = join("가"), second = join("나");
  const room = open();
  const seat = room.prep.seats.indexOf("가");
  say(first, { type: "room.leave" });
  assert.deepEqual([progress.view("google_가").rank.mmr, progress.view("google_가").rank.games], [980, 0], "준비 중에 나가도 점수가 깎인다");
  assert.equal(room.members.size, 12);
  assert.equal(room.members.get(room.prep.seats[seat]).isBot, true);
  say(second, { type: "room.leave" });
  assert.equal(hooks.rooms.size, 0);
});

test("랭킹전에서 살아 있을 때 나가면 진 것보다 더 깎이고, 탈락한 뒤 나가면 판이 끝날 때 결과를 받는다", async (t) => {
  const { hooks, join, say, open, progress } = await setup(t);
  const [left, out, last] = ["가", "나", "다"].map((id) => join(id));
  const room = open();
  until(hooks, room, () => room.game);
  const { game } = room;
  for (const player of game.players) player.role = "citizen";
  const mafias = game.players.filter((player) => player.isBot).slice(0, 2);
  for (const mafia of mafias) mafia.role = "mafia";
  Object.assign(game, { mafiaIds: mafias.map((mafia) => mafia.id), mafiaId: mafias[0].id });
  const player = (id) => game.players.find((item) => item.id === id);
  player("나").alive = false;
  say(left, { type: "room.leave" });
  say(out, { type: "room.leave" });
  assert.equal(progress.mmr("google_나"), 1_000, "탈락한 뒤에 나가면 그 자리에서는 깎이지 않는다");
  assert.equal(game.players.length, 12);
  hooks.endGame(room, "mafia", "시험");
  const result = out.got.find((message) => message.type === "match")?.result;
  assert.equal(result.won, false);
  assert.ok(progress.mmr("google_가") < progress.mmr("google_다") - 15, "나간 사람은 진 사람보다 더 깎인다");
  assert.equal(progress.mmr("google_나"), progress.mmr("google_다"));
  assert.deepEqual([...game.rankResults.keys()].sort(), ["나", "다"], "나간 사람의 점수를 두 번 깎지 않는다");
  assert.ok(last);
});

test("랭킹전에 사람이 없으면 바로 끝나고, 탈락한 뒤 마지막으로 나간 사람은 진 것이 된다", async (t) => {
  const { hooks, join, say, open, progress } = await setup(t);
  const me = join("가");
  const room = open();
  until(hooks, room, () => room.game);
  room.game.players.find((player) => player.id === "가").alive = false;
  say(me, { type: "room.leave" });
  assert.equal(hooks.rooms.size, 0);
  const result = me.got.find((message) => message.type === "match")?.result;
  assert.equal(result.won, false);
  assert.equal(result.after, 1_000, "브론즈는 져도 깎이지 않고, 나간 벌점도 없다");
  assert.equal(progress.mmr("google_가"), result.after);
});

test("AUTO는 브론즈만 쓰고, 봇의 실력은 티어를 따른다", async (t) => {
  const { hooks, join, open } = await setup(t, { mmr: { 은: 1_100 } });
  join("은");
  const room = open();
  assert.equal(room.members.get("은").autoAllowed, false);
  assert.equal(room.members.get("은").controlMode, "manual");
  assert.equal(room.botLevel, 1);
  until(hooks, room, () => room.game);
  // 보스가 난입한 봇만 한 단계 위로 한다.
  for (const bot of room.game.players.filter((player) => player.isBot)) assert.equal(bot.skill, room.members.get(bot.id).bossStage ? .5 : .25);
});

test("랭킹전 보스는 실버부터 가끔 한 명만 난입하고, 실력만 한 단계 높다", async (t) => {
  const count = async (mmr, games) => {
    let seen = 0;
    for (let index = 0; index < games; index += 1) {
      const { hooks, join, open } = await setup(t, { mmr: { 나: mmr } });
      join("나");
      const room = open();
      until(hooks, room, () => room.game);
      const bosses = [...room.members.values()].filter((member) => member.bossStage);
      assert.ok(bosses.length <= 1, "보스는 한 명까지");
      for (const boss of bosses) {
        seen += 1;
        assert.ok(boss.isBot);
        const skill = room.game.players.find((player) => player.id === boss.id).skill;
        const others = room.game.players.filter((player) => player.isBot && player.id !== boss.id).map((player) => player.skill);
        assert.equal(skill, others[0] + .25);
      }
    }
    return seen;
  };
  assert.equal(await count(1_000, 30), 0, "브론즈에는 보스가 없다");
  // 25%라서 80판에 3판보다 적거나 45판보다 많을 확률은 백만 번에 한 번이 안 된다.
  const silver = await count(1_100, 80);
  assert.ok(silver >= 3 && silver <= 45, `실버 80판 중 ${silver}판`);
});

test("마스터 티어에만 AI가 하나 들어오고, 끝나면 배운 것을 저장한다", async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ai-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const file = path.join(folder, "model.json");
  const ai = createAi({ store: fileAiStore(file), shipped });
  let opened = 0;
  const { hooks, join, open } = await setup(t, { mmr: { 왕: 1_600 }, ai: { ...ai, open: (world) => { opened += 1; return ai.open(world); } } });
  join("왕");
  const room = open();
  assert.equal(TIERS[room.botLevel].name, "마스터");
  let at = until(hooks, room, () => room.game);
  assert.equal(opened, 1);
  assert.ok(room.game.commander);
  for (let count = 0; count < 40; count += 1) hooks.tickRoom(room, at += 1_000);
  const games = ai.games;
  hooks.endGame(room, "citizen", "시험");
  await ai.finish(room.game.commander, room.game);
  assert.equal(ai.games, games + 2, "판이 끝날 때와 시험에서 한 번씩 배운다");
  const saved = JSON.parse(await fs.readFile(file, "utf8"));
  assert.ok(saved.version > 0 && isModel(saved.model));
});

// 준비 시간만 정해 둔 모델. 값이 커서 거의 그대로 고른다.
function modelWith(change) { const model = withPrep(structuredClone(shipped), { prep: freshPrep(), records: freshRecords() }); Object.assign(model, { prep: freshPrep(), records: freshRecords() }); change(model); return model; }

test("마스터 봇은 배운 대로 금지, 직업, 시작 위치를 고르고, 사람이 한 일까지 보고 배운다", async (t) => {
  const model = modelWith(({ prep }) => { prep.ban.sniper = 60; prep.ban.ninja = -60; prep.job.ninja = 60; prep.start = [0, 0, 0, -60, 0, 0]; });
  const ai = createAi({ shipped: model });
  const { hooks, join, say, open } = await setup(t, { mmr: { 왕: 1_600 }, ai });
  const me = join("왕");
  const room = open();
  room.prep.seats = ["왕", ...room.prep.seats.filter((id) => id !== "왕")];
  until(hooks, room, () => room.prep.step === "ban");
  room.prep.stepAt = Date.now() - 3_000;
  assert.equal(say(me, { type: "room.ban", jobId: "racer" }), "");
  until(hooks, room, () => room.prep.turn > 0);
  assert.ok(room.bannedJobs.has("sniper"), "배운 값이 가장 높은 직업을 먼저 금지한다");
  let at = until(hooks, room, () => room.prep.step === "pick");
  assert.equal(say(me, { type: "room.job.select", jobId: "civilian" }), "");
  assert.equal(say(me, { type: "room.start.point", x: 5_500, y: 500 }), "");
  hooks.tickRoom(room, at += 20_000);
  assert.ok(hooks.snapshotFor(room, "왕").room.members.every((member) => member.id === "왕" || member.jobId === null), "봇이 고른 직업은 보이지 않는다");
  assert.equal(room.game, null, "사람이 준비할 때까지 기다린다");
  say(me, { type: "room.ready" });
  hooks.tickRoom(room, at += 100);
  const bots = room.game.players.filter((player) => player.isBot);
  assert.ok(bots.some((bot) => bot.jobId === "ninja") && bots.every((bot) => bot.start && bot.ready));
  assert.ok(bots.every((bot) => Math.hypot(bot.position.x - 1_350, bot.position.y - 1_650) < 2_500), "배운 값대로 전력 관리소 가까이에서 시작한다");
  const mine = room.game.prepLog.filter((item) => item.human);
  assert.deepEqual(mine.map((item) => [item.kind, item.chosen]), [["ban", true], ["job", true], ["start", true], ["ready", true]]);
  assert.ok(mine[0].options.includes("racer") && !mine[1].options.includes("racer"));
  const won = room.game.players.find((player) => player.id === "왕").role;
  hooks.endGame(room, won, "시험");
  await ai.finish(room.game.commander, room.game);
  assert.ok(ai.model.prep.ban.racer > 0, "이긴 사람이 금지한 직업은 더 고르게 된다");
  assert.ok(ai.model.records.ban.racer[0] >= 1 && ai.model.records.zone["5,0"][0] >= 1 && ai.model.records.seconds.ban[0] >= 1);
  assert.doesNotMatch(JSON.stringify([ai.model.prep, ai.model.records]), /왕|google/, "누구의 기록인지는 남기지 않는다");
});

test("다이아 봇은 배우지 않고 마스터 판의 기록만 보고 정한다", async (t) => {
  const model = modelWith(({ prep, records }) => {
    // 배운 값과 기록이 다르면 기록을 따른다.
    prep.ban.sniper = 60; prep.job.ninja = 60;
    records.ban = { doctor: [500, 400], sniper: [500, -400], racer: [500, -400] };
    records.job = { racer: [500, 400], ninja: [500, -400] };
    records.zone = { "5,5": [500, 400], "0,0": [500, -400] };
    records.play.kill = [50, 50 * 40];
    records.play.gap = [50, 50 * 65];
  });
  const ai = createAi({ shipped: model }), before = structuredClone(ai.model);
  const { hooks, join, say, open } = await setup(t, { mmr: { 옥: 1_400 }, ai });
  const me = join("옥");
  const room = open();
  assert.equal(TIERS[room.botLevel].name, "다이아");
  until(hooks, room, () => room.prep.step === "pick");
  assert.ok(room.bannedJobs.has("doctor"));
  say(me, { type: "room.ready" });
  hooks.tickRoom(room, Date.now() + 200);
  const { game } = room, bots = game.players.filter((player) => player.isBot);
  assert.equal(game.commander, undefined);
  assert.equal(bots.filter((bot) => bot.jobId === "racer").length, 1, "기록에서 성적이 가장 좋은 직업을 한 명이 고른다");
  assert.ok(bots.every((bot) => bot.jobId !== "ninja" || room.members.get(bot.id).randomJob), "성적이 나빴던 직업은 고르지 않는다(무작위를 골라 우연히 나온 것은 괜찮다)");
  const zones = bots.map((bot) => `${Math.floor(bot.position.x / 1_000)},${Math.floor(bot.position.y / 1_000)}`);
  assert.ok(zones.every((zone) => zone === "5,5"), zones.join(" "));
  for (const bot of bots.filter((player) => player.role === "mafia")) {
    const wait = (bot.botNextAssassinationAt - game.startedAt) / 1000;
    assert.ok(wait >= 32 && wait <= 48, "이긴 마피아의 기록에 맞춰 움직인다");
  }
  hooks.endGame(room, "citizen", "시험");
  assert.deepEqual(ai.model, before, "다이아 판에서는 배우지 않는다");
});

test("준비 시간을 배우기 전에 저장된 모델도 이어서 쓴다", async () => {
  const { prep, records, ...old } = structuredClone(shipped);
  assert.ok(prep && records, "함께 나온 모델에는 준비 시간이 들어 있다");
  old.games += 3;
  const ai = createAi({ shipped, store: { read: async () => ({ version: 4, model: old }), write: async () => true } });
  ai.start();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(ai.games, shipped.games + 3);
  assert.deepEqual(ai.model.prep, prep);
  assert.deepEqual(ai.model.records, records);
  assert.deepEqual(withPrep({ ...old, prep: { ban: { racer: "x" } }, records: { games: 1 } }, shipped).prep, prep, "망가진 값은 쓰지 않는다");
});

test("일반 방의 봇은 실버 봇만큼 하고 AI를 쓰지 않는다", async (t) => {
  const { hooks } = await setup(t, { ai: { open: () => { throw new Error("부르면 안 된다"); }, finish() {} } });
  const host = { id: "방장", nickname: "방장", connected: true, isBot: false, jobId: "civilian" };
  const room = { id: "일반", name: "일반", hostId: host.id, members: new Map([[host.id, host]]), durationMinutes: 20, mafiaCount: 1, chat: [], bannedJobs: new Set() };
  for (let count = 0; count < 5; count += 1) hooks.addBot(room);
  hooks.newGame(room);
  assert.equal(room.game.commander, undefined);
  assert.ok(room.game.players.every((player) => player.skill === (player.isBot ? 0.25 : 0)));
});

test("MMR은 이기면 오르고 수가 적은 마피아가 이기면 더 오르며, 골드부터는 지면 티어만큼 깎인다", async (t) => {
  const { progress } = await setup(t);
  const row = (id, role, isBot = false) => ({ id, key: id, nickname: id, role, mmr: 1_000, isBot });
  const table = [row("마", "mafia"), ...Array.from({ length: 11 }, (_, index) => row(`시${index}`, "citizen"))];
  const mafiaWin = progress.recordRanked(table[0], table, true).delta, citizenWin = progress.recordRanked(table[1], table, true).delta;
  assert.ok(mafiaWin > citizenWin && citizenWin > 0, `${mafiaWin} ${citizenWin}`);
  const strong = progress.recordRanked(row("마2", "mafia"), [row("마2", "mafia"), ...table.slice(1)], true, { level: 5 }).delta;
  assert.ok(strong >= mafiaWin, "강한 봇을 상대로 이긴 마피아는 더 받는다");
  assert.equal(TIERS.length, 6);
  for (const [mmr, loss] of [[1_000, 0], [1_100, 0], [1_200, 10], [1_300, 20], [1_400, 30], [1_500, 40]]) for (const [role, left] of [["citizen", false], ["mafia", false], ["citizen", true]]) {
    const { progress: own } = await setup(t);
    await own.load("google_진");
    // 훨씬 약한 상대를 이기면 2점씩 오른다.
    while (own.mmr("google_진") < mmr) own.recordRanked({ ...row("google_진", "citizen"), mmr: 9_000 }, table, true);
    assert.equal(own.mmr("google_진"), mmr);
    assert.equal(own.recordRanked(row("google_진", role), [row("google_진", role), ...table.slice(1)], false, { left }).delta, 0 - loss - (left ? 20 : 0), `${mmr} ${role} ${left}`);
  }
  assert.deepEqual([999, 1_080, 5_000].map((value) => tierOf(value).name), ["브론즈", "실버", "마스터"]);
});

test("미션은 다 해야 받고, 한 번만 받는다", async (t) => {
  const { progress } = await setup(t);
  await progress.load("가");
  const daily = progress.view("가").day[0];
  await assert.rejects(async () => progress.claimMission("가", "day", daily.id));
  progress.count("가", "play", daily.need);
  progress.count("가", "win", daily.need);
  await progress.claimMission("가", "day", daily.id);
  assert.ok(progress.view("가").stars > 0);
  await assert.rejects(async () => progress.claimMission("가", "day", daily.id));
});

test("직업은 미션을 해야 열리고, 스킨은 받은 것만 쓴다", async (t) => {
  const { progress } = await setup(t);
  await progress.load("가");
  const jobs = Object.entries(progress.view("가").jobs);
  assert.ok(jobs.every(([, job]) => !job.open && job.text && job.need > 0));
  assert.equal(progress.hasJob("가", jobs[0][0]), false);
  assert.equal(progress.hasJob("가", "politician"), true, "처음부터 있던 직업은 그대로 쓴다");
  await assert.rejects(async () => progress.useSkin("가", Object.keys(SKINS)[1]));
  await progress.useSkin("가", "classic");
});

test("패스에서 받은 스킨은 보관함에 들어가고, 고를 때만 바뀐다", async (t) => {
  const { folder, progress } = await setup(t);
  await fs.writeFile(path.join(folder, "progress.json"), JSON.stringify({ google_가: { version: 1, nickname: "가", data: { stars: 5 } } }));
  await progress.load("google_가");
  const mine = () => { const { skin, skins } = progress.view("google_가"); return [skin, skins.filter((item) => item.open).map((item) => item.id).join()]; };
  assert.equal(progress.claimLevel("google_가", 1), "rose");
  assert.deepEqual(mine(), ["classic", "classic,rose"]);
  progress.useSkin("google_가", "rose");
  assert.deepEqual(mine(), ["rose", "classic,rose"]);
  progress.useSkin("google_가", "classic");
  assert.deepEqual(mine(), ["classic", "classic,rose"]);
});

test("서버를 다시 켜도 저장된 기록을 불러오기 전에는 화면에 빈 기록을 보내지 않는다", async (t) => {
  const { folder, progress } = await setup(t);
  await progress.load("google_가");
  progress.count("google_가", "ride", 10);
  await progress.flush();
  const file = fileProgressStore(path.join(folder, "progress.json"));
  let broken = true;
  const again = createProgress({ store: { ...file, read: async (id) => { if (broken) throw new Error("잠깐 끊김"); return file.read(id); } } });
  let hooks;
  createOnlineMultiplayer({ progress: again, testHooks: (value) => { hooks = value; } });
  const got = [];
  const socket = { session: { playerId: "가", rankingKey: "google_가", nickname: "가", ip: "test" }, readyState: 1, OPEN: 1, bufferedAmount: 0, send: (text) => got.push(JSON.parse(text)) };
  hooks.sockets.set("가", socket);
  const seen = () => got.filter((item) => item.type === "progress").map((item) => item.progress.jobs.dimension_walker.open);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  hooks.handleMessage(socket, { type: "progress.get" });
  again.count("google_가", "soup", 1);
  await wait(400);
  assert.deepEqual(seen(), [], "불러오지 못했으면 보내지 않는다");
  broken = false;
  hooks.handleMessage(socket, { type: "progress.get" });
  await wait(400);
  assert.ok(seen().length && seen().every(Boolean), "불러온 뒤에는 얻은 직업이 처음부터 열려 있다");
  assert.equal(again.isLoaded("게스트"), true, "게스트는 불러올 것이 없다");
});

// 서버를 따로 켜서 구글 계정 하나의 점수를 올린 바로 뒤에 종료 신호를 보낸다. 자동 저장(3초)보다 먼저 꺼진다.
async function runServer(env, script) {
  const code = `
    const parts = require("./progress.js"), make = parts.createProgress;
    let progress;
    parts.createProgress = (options) => (progress = make(options));
    require("./server.js");
    const id = "google_" + "a".repeat(32);
    const health = async () => (await fetch("http://127.0.0.1:" + process.env.PORT + "/api/health")).json();
    const win = () => progress.recordRanked({ key: id, nickname: "가", role: "citizen", mmr: 1000 }, [{ key: id, role: "citizen", mmr: 1000 }], true);
    const print = (value) => process.stdout.write("\\n@" + JSON.stringify(value) + "\\n");
    setTimeout(async () => { ${script} }, 700);
  `;
  const child = spawn(process.execPath, ["-e", code], { cwd: __dirname, env: { ...process.env, SUPABASE_URL: "", SUPABASE_SECRET_KEY: "", ...env } });
  let out = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { out += chunk; });
  const status = await new Promise((resolve) => child.on("close", resolve));
  return { status, out, values: [...out.matchAll(/^@(.*)$/gm)].map((found) => JSON.parse(found[1])) };
}
async function freePort() {
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

test("서버가 꺼질 때 남은 점수를 저장하고, 다시 켜도 그대로다", async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ranked-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const env = { AUDIT_DIR: folder, PORT: String(await freePort()) };
  const first = await runServer(env, 'await progress.load(id); win(); print(progress.mmr(id)); process.emit("SIGTERM");');
  assert.equal(first.status, 0, first.out);
  assert.ok(first.values[0] > 1_000, first.out);
  const second = await runServer(env, 'await progress.load(id); print(progress.mmr(id)); print((await health()).saved); process.exit(0);');
  assert.deepEqual(second.values, [first.values[0], false], "점수는 그대로이고, 파일에만 저장하는 서버는 저장된다고 하지 않는다");
});

test("랭킹전 테이블이 없으면 저장되지 않는다고 알리고, 테이블을 만들면 밀린 점수까지 저장한다", async (t) => {
  let table = null;
  const supabase = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const name = new URL(req.url, "http://localhost").pathname.split("/").pop();
    const reply = (status, value) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(value)); };
    if (name === "make") table = [];
    if (name !== "game_progress") return reply(200, []);
    if (!table) return reply(404, { code: "PGRST205" });
    if (req.method === "GET") return reply(200, table);
    table = [JSON.parse(body)].flat();
    return reply(200, table);
  });
  await new Promise((resolve) => supabase.listen(0, "127.0.0.1", resolve));
  t.after(() => supabase.close());
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ranked-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const env = { AUDIT_DIR: folder, PORT: String(await freePort()), SUPABASE_URL: `http://127.0.0.1:${supabase.address().port}`, SUPABASE_SECRET_KEY: "sb_secret_test" };
  const { values, out } = await runServer(env, 'win(); await progress.flush(); print((await health()).saved); await fetch(process.env.SUPABASE_URL + "/make"); await progress.flush(); print((await health()).saved); print(progress.mmr(id)); process.exit(0);');
  assert.deepEqual(values.slice(0, 2), [false, true], out);
  assert.equal(table[0].mmr, values[2]);
});

test("접속 IP는 어디에도 남지 않고, 구글 계정으로만 기억한다", async (t) => {
  const { accountId, sealLogin } = require("./accounts.js");
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ranked-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  // 예전 서버가 남긴 파일: 동의 기록, 비밀 값, 주소가 적힌 참여 기록
  const secret = Buffer.from("예전부터 쓰던 비밀 값"), at = new Date().toISOString();
  await fs.writeFile(path.join(folder, "participation-consent.json"), "{}");
  await fs.writeFile(path.join(folder, "participation-consent.key"), secret);
  await fs.writeFile(path.join(folder, "participation-audit.jsonl"), `${JSON.stringify({ at, event: "room.join", userId: "p_old", ip: "127.0.0.1" })}\n`);
  const port = await freePort(), cookie = `lac_session=${sealLogin(secret, { subject: "나", user: { name: "나" }, at: Date.now() })}`;
  const { values, out } = await runServer({ AUDIT_DIR: folder, PORT: String(port) }, `
    const origin = "http://127.0.0.1:${port}", ask = async (path, login, body) => (await fetch(origin + path, { method: body ? "POST" : "GET", headers: { Origin: origin, "Content-Type": "application/json", ...(login ? { Cookie: ${JSON.stringify(cookie)} } : {}) }, body })).json();
    const rules = (login, body) => ask("/api/story-rules", login, body).then((answer) => answer.seen);
    print([await rules(true), await rules(true, "{}"), await rules(true), await rules(false), await rules(false, "{}"), await rules(false)]);
    for (const login of [true, false]) await ask("/api/audit", login, JSON.stringify({ event: "room.create", roomId: "B-1", userId: "p_new", nickname: "나" }));
    process.emit("SIGTERM");
  `);
  assert.deepEqual(values, [[false, true, true, false, false, false]], out);
  const files = (await fs.readdir(folder)).sort();
  assert.deepEqual(files, ["login.key", "participation-audit.jsonl", "progress.json"]);
  for (const file of files) assert.ok(!/127\.0\.0\.1|"ip"/.test(await fs.readFile(path.join(folder, file), "utf8")), file);
  const records = (await fs.readFile(path.join(folder, "participation-audit.jsonl"), "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(records.map((record) => record.account), [undefined, accountId("나"), null]);
});

test("닉네임과 사진은 구글 계정을 따라가고, 로그아웃하면 게스트로 돌아간다", async (t) => {
  const { Readable } = require("node:stream");
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "names-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const progress = createProgress({ store: fileProgressStore(path.join(folder, "progress.json")) });
  let hooks, who = null, cookie = "";
  const online = createOnlineMultiplayer({ progress, getGoogleSubject: () => who, testHooks: (value) => { hooks = value; } });
  const ask = () => Object.assign(Readable.from([Buffer.from(JSON.stringify({ nickname: "손님" }))]), { method: "POST", socket: {}, headers: { host: "game.test", origin: "http://game.test", "content-type": "application/json", cookie } });
  // 접속하거나 계정을 바꾼 뒤에 브라우저가 부르는 것과 같다.
  const enter = async () => {
    let body = "";
    const res = { headersSent: false, setHeader: (name, value) => { if (name === "Set-Cookie") cookie = value.split(";")[0]; }, writeHead: () => res, end: (text) => { body = String(text || ""); } };
    await online.handleHttp(ask(), res, new URL("http://game.test/api/play/session"));
    return JSON.parse(body).player;
  };
  const guest = await enter();
  assert.equal(guest.rankingId, guest.id);
  who = "aaa";
  const first = (await enter()).rankingId;
  assert.match(first, /^google_/);
  assert.equal(await progress.nameOf(first), null, "정한 적이 없으면 비어 있다");
  const socket = { session: { playerId: guest.id, rankingKey: first, nickname: "손님", ip: "test" }, readyState: 1, OPEN: 1, bufferedAmount: 0, send: () => {} };
  hooks.sockets.set(guest.id, socket);
  hooks.handleMessage(socket, { type: "profile.update", nickname: "그냥 접속" });
  assert.equal(await progress.nameOf(first), null, "접속만 해서는 저장하지 않는다");
  hooks.handleMessage(socket, { type: "profile.update", nickname: "내 이름", keep: true });
  assert.equal(await progress.nameOf(first), "내 이름");
  // 다른 계정으로 바꾸면 그 계정이 된다. 앞 계정의 이름은 그대로 남는다.
  who = "bbb";
  const second = (await enter()).rankingId;
  assert.match(second, /^google_/);
  assert.notEqual(second, first);
  assert.equal(await progress.nameOf(second), null);
  assert.equal(await progress.nameOf(first), "내 이름");
  // 로그아웃하면 곧바로 게스트다.
  const request = ask();
  who = null;
  online.signOut(request);
  assert.equal((await enter()).rankingId, guest.id);
  // 서버가 다시 켜져도 이름은 남아 있다.
  await progress.flush();
  const again = createProgress({ store: fileProgressStore(path.join(folder, "progress.json")) });
  assert.equal(await again.nameOf(first), "내 이름");
});
