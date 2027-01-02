"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { FRAMES, STAGE_POINTS, accountId, createAccounts, fileStore, frameStage, openLogin, sealLogin, supabaseStore } = require("./accounts.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");

const ME = accountId("me"), OTHER = accountId("other");

// frames를 주면 ME가 그 테두리를 가진 것으로 본다.
async function setup(t, { frames = [] } = {}) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "frame-accounts-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const store = fileStore(path.join(folder, "accounts.json"));
  const read = store.read;
  store.read = async (id) => ({ ...await read(id), frames: id === ME ? frames : [] });
  const accounts = createAccounts({ store });
  await accounts.refreshLeaders();
  return { accounts, folder };
}

test("테두리 단계는 포인트로 7단계까지, 그다음은 순위로 오른다", () => {
  assert.equal(frameStage(0), 1);
  STAGE_POINTS.forEach((points, index) => assert.equal(frameStage(points), index + 1));
  assert.equal(frameStage(STAGE_POINTS[6] - 1, 1), 6, "1등이어도 1년치를 채우기 전에는 7단계가 안 된다");
  const top = STAGE_POINTS[6];
  assert.deepEqual([null, 31, 30, 21, 20, 2, 1].map((rank) => frameStage(top, rank)), [7, 7, 8, 8, 9, 9, 10]);
});

test("가지지 않은 테두리는 쓸 수 없고, 뺄 수는 있다", async (t) => {
  const { accounts } = await setup(t, { frames: ["brick"] });
  const frame = "brick";
  await assert.rejects(accounts.setFrame(ME, FRAMES.find((name) => name !== frame)), { status: 400 });
  await accounts.setFrame(ME, null);
  assert.equal(accounts.frame(ME), null);
  await accounts.setFrame(ME, frame);
  assert.deepEqual(accounts.frame(ME), { id: frame, stage: 1 });
});

test("게임이 끝나면 구글 계정에만 포인트가 쌓이고, 저장이 실패해도 나중에 한 번만 저장된다", async (t) => {
  const { accounts, folder } = await setup(t);
  let hooks;
  createOnlineMultiplayer({ accounts, testHooks: (value) => { hooks = value; } });
  const add = accounts.store.addPoints;
  accounts.store.addPoints = async (item) => { await add(item); throw new Error("응답 끊김"); };
  const members = new Map([["a", ME], ["b", "p_guest"], ["c", OTHER], ["d", "p_guest2"]].map(([id, rankingKey]) => [id, { id, nickname: id, connected: true, jobId: "civilian", rankingKey }]));
  const room = { id: "R1", name: "점검", hostId: "a", members, durationMinutes: 20, mafiaCount: 1, bannedJobs: new Set(), maxPlayers: 30, chat: [] };
  hooks.newGame(room);
  for (const player of room.game.players) player.role = player.id === "a" ? "mafia" : "citizen";
  hooks.endGame(room, "mafia", "끝");
  await accounts.flush();
  assert.equal(accounts.points(ME), 100, "저장이 끝나지 않아도 화면에는 바로 보인다");
  accounts.store.addPoints = add;
  await accounts.flush();
  await accounts.flush();
  assert.equal(accounts.points(ME), 100);
  assert.equal((await fileStore(path.join(folder, "accounts.json")).read(ME)).points, 100, "두 번 더해지지 않는다");
  assert.equal(accounts.points(OTHER), 0);
  assert.deepEqual(accounts.leaders().map((leader) => leader.id), [ME]);
});

test("게임 중에 나가면 포인트가 깎이고, 저장이 실패해도 한 번만 깎이며 0보다 작아지지 않는다", async (t) => {
  const { accounts, folder } = await setup(t);
  let hooks;
  createOnlineMultiplayer({ accounts, testHooks: (value) => { hooks = value; } });
  accounts.addPoints(ME, "a", 50, "first");
  await accounts.flush();
  const members = new Map([["a", ME], ["b", "p_guest"], ["c", OTHER], ["d", "p_guest2"]].map(([id, rankingKey]) => [id, { id, nickname: id, connected: true, jobId: "civilian", rankingKey }]));
  const room = { id: "R1", name: "점검", hostId: "a", members, durationMinutes: 20, mafiaCount: 1, bannedJobs: new Set(), maxPlayers: 30, chat: [] };
  hooks.newGame(room);
  const take = accounts.store.takePoints;
  accounts.store.takePoints = async () => { throw new Error("연결 끊김"); };
  hooks.leaveActiveGame(room, room.game.players.find((player) => player.id === "a"));
  await accounts.flush();
  assert.equal(accounts.points(ME), 30, "저장이 끝나지 않아도 화면에는 바로 보인다");
  accounts.store.takePoints = take;
  await accounts.flush();
  await accounts.flush();
  assert.equal(accounts.points(ME), 30);
  assert.equal((await fileStore(path.join(folder, "accounts.json")).read(ME)).points, 30);
  hooks.leaveActiveGame(room, room.game.players.find((player) => player.id === "c"));
  await accounts.flush();
  assert.equal(accounts.points(OTHER), 0);
});

test("Supabase에서 점수를 깎을 때 그사이 바뀌었으면 다시 하고, 답을 못 받았으면 두 번 깎지 않는다", async (t) => {
  let saved = 50, broken = "";
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (address, { method, body }) => {
    const url = new URL(address);
    if (method === "GET") return new Response(JSON.stringify([{ points: saved }]));
    assert.equal(method, "PATCH");
    if (broken === "바뀜") saved += 100;
    if (url.searchParams.get("points") !== `eq.${saved}`) return new Response("[]");
    saved = JSON.parse(body).points;
    if (broken === "답 없음") throw new Error("답 없음");
    return new Response(JSON.stringify([{ points: saved }]));
  };
  const store = supabaseStore({ url: "https://example.test", headers: () => ({}) });
  const item = {};
  broken = "바뀜";
  await assert.rejects(store.takePoints({ id: ME, points: 20, item }), /바뀌었습니다/);
  broken = "답 없음";
  await assert.rejects(store.takePoints({ id: ME, points: 20, item }), /답 없음/);
  broken = "";
  assert.equal(await store.takePoints({ id: ME, points: 20, item }), 130);
  assert.equal(saved, 130);
});

test("사칭한 채팅에는 사칭당한 사람의 테두리가 보인다", async (t) => {
  const { accounts } = await setup(t, { frames: ["brick"] });
  const frame = "brick";
  await accounts.setFrame(ME, frame);
  let hooks;
  createOnlineMultiplayer({ accounts, testHooks: (value) => { hooks = value; } });
  const members = new Map([["a", ME], ["b", "p_b"], ["c", "p_c"], ["d", "p_d"]].map(([id, rankingKey]) => [id, { id, nickname: id, connected: true, jobId: "civilian", rankingKey }]));
  const room = { id: "R2", name: "점검", hostId: "a", members, durationMinutes: 20, mafiaCount: 1, bannedJobs: new Set(), maxPlayers: 30, chat: [] };
  hooks.newGame(room);
  room.game.messages.push(
    { id: "m1", controllerId: "a", personaId: "a", displayPersonaId: "b", text: "a가 b인 척", at: Date.now() },
    { id: "m2", controllerId: "c", personaId: "c", displayPersonaId: "a", text: "c가 a인 척", at: Date.now() });
  const seen = Object.fromEntries(hooks.snapshotFor(room, "d").game.messages.filter((message) => /^m/.test(message.id) && !message.system).map((message) => [message.id, message.frame]));
  assert.equal(seen.m1, null, "a의 테두리가 새지 않는다");
  assert.deepEqual(seen.m2, { id: frame, stage: 1 });
  assert.deepEqual(hooks.snapshotFor(room, "d").room.members.find((member) => member.id === "a").frame, { id: frame, stage: 1 });
});

test("저장소를 아직 읽지 못해도 내 단계와 포인트를 보여 준다", async () => {
  const failing = async () => { throw new Error("테이블 없음"); };
  const accounts = createAccounts({ store: { read: failing, top: failing, addPoints: failing, setFrame: failing } });
  await accounts.refreshLeaders();
  accounts.addPoints(ME, "나", 100, "k");
  await accounts.flush();
  assert.deepEqual(await accounts.summary(ME), { points: 100, rank: null, stage: 2, frame: null, frames: [] });
});

test("로그인 쿠키는 서버가 다시 켜져도 열리고, 고치거나 기한이 지나면 열리지 않는다", () => {
  const day = 24 * 60 * 60_000, now = Date.now(), login = { subject: "me", user: { name: "나 😀", email: "a@example.com", picture: null }, at: now };
  const secret = Buffer.from("서버 비밀 값"), text = sealLogin(secret, login);
  assert.match(text, /^[\w-]+$/);
  assert.ok(!Buffer.from(text, "base64url").toString("utf8").includes("example.com"), "쿠키만 봐서는 이메일을 알 수 없다");
  assert.deepEqual(openLogin(Buffer.from("서버 비밀 값"), text, 180 * day, now + 179 * day), login);
  assert.equal(openLogin(secret, text, 180 * day, now + 181 * day), null);
  assert.equal(openLogin(Buffer.from("다른 값"), text, 180 * day), null);
  assert.equal(openLogin(secret, `${text.slice(0, -2)}${text.endsWith("AA") ? "BB" : "AA"}`, 180 * day), null);
  for (const wrong of ["", "a".repeat(64), "가".repeat(60), undefined]) assert.equal(openLogin(secret, wrong, 180 * day), null);
});
