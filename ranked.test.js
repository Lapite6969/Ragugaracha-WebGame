"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { TIERS, SKINS, createProgress, fileProgressStore, tierOf } = require("./progress.js");
const { createAi, fileAiStore, isModel } = require("./ai-commander.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");
const shipped = require("./ai-model.json");

async function setup(t, { mmr = {}, ai = null } = {}) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ranked-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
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

test("직업은 겹쳐도 되고, 고른 직업과 시작 위치는 본인에게만 보인다", async (t) => {
  const { hooks, join, say, open } = await setup(t);
  const first = join("가"), second = join("나");
  const room = open();
  const at = until(hooks, room, () => room.prep.step === "pick");
  const jobId = freeJob(room);
  const errors = [first, second].map((socket) => say(socket, { type: "room.job.select", jobId }));
  assert.equal(errors[0], errors[1], "먼저 고른 사람이 있어도 결과가 같다");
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
  assert.ok(result.after < 1_000 && result.after > 980, "나간 벌점은 없다");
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
  for (const bot of room.game.players.filter((player) => player.isBot)) assert.equal(bot.skill, .25);
});

test("마스터 티어에만 AI가 하나 들어오고, 끝나면 배운 것을 저장한다", async (t) => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "ai-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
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

test("일반 방의 봇에는 실력도 AI도 없다", async (t) => {
  const { hooks } = await setup(t, { ai: { open: () => { throw new Error("부르면 안 된다"); }, finish() {} } });
  const host = { id: "방장", nickname: "방장", connected: true, isBot: false, jobId: "civilian" };
  const room = { id: "일반", name: "일반", hostId: host.id, members: new Map([[host.id, host]]), durationMinutes: 20, mafiaCount: 1, chat: [], bannedJobs: new Set() };
  for (let count = 0; count < 5; count += 1) hooks.addBot(room);
  hooks.newGame(room);
  assert.equal(room.game.commander, undefined);
  assert.ok(room.game.players.every((player) => player.skill === undefined));
});

test("MMR은 이기면 오르고 지면 내리며, 수가 적은 마피아가 이기면 더 오른다", async (t) => {
  const { progress } = await setup(t);
  const row = (id, role, isBot = false) => ({ id, key: id, nickname: id, role, mmr: 1_000, isBot });
  const table = [row("마", "mafia"), ...Array.from({ length: 11 }, (_, index) => row(`시${index}`, "citizen"))];
  const mafiaWin = progress.recordRanked(table[0], table, true).delta, citizenWin = progress.recordRanked(table[1], table, true).delta;
  const citizenLose = progress.recordRanked(table[2], table, false).delta;
  assert.ok(mafiaWin > citizenWin && citizenWin > 0 && citizenLose < 0, `${mafiaWin} ${citizenWin} ${citizenLose}`);
  const strong = progress.recordRanked(row("마2", "mafia"), [row("마2", "mafia"), ...table.slice(1)], true, { level: 5 }).delta;
  assert.ok(strong >= mafiaWin, "강한 봇을 상대로 이긴 마피아는 더 받는다");
  assert.equal(TIERS.length, 6);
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
