"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { createReports, fileReportStore, supabaseReportStore } = require("./reports.js");
const { createProgress, fileProgressStore } = require("./progress.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");

const HOUR = 3_600_000;
async function folderFor(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "reports-"));
  t.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return folder;
}
async function setup(t) {
  const folder = await folderFor(t);
  const clock = { now: Date.now() };
  const store = fileReportStore(path.join(folder, "reports.json"));
  const reports = createReports({ store, now: () => clock.now });
  const progress = createProgress({ store: fileProgressStore(path.join(folder, "progress.json")) });
  let hooks;
  createOnlineMultiplayer({ reports, progress, testHooks: (value) => { hooks = value; } });
  const join = (id, rankingKey = id) => {
    const got = [];
    const socket = { session: { playerId: id, rankingKey, nickname: id }, readyState: 1, OPEN: 1, bufferedAmount: 0, send: (text) => got.push(JSON.parse(text)), got };
    hooks.sockets.set(id, socket);
    return socket;
  };
  const say = (socket, message) => { socket.got.length = 0; hooks.handleMessage(socket, message); return socket.got.find((item) => item.type === "error")?.message || ""; };
  const roomOf = (socket) => socket.got.filter((item) => item.type === "snapshot").at(-1);
  // 첫 사람이 방을 만들고 나머지가 들어온다.
  const gather = (...ids) => {
    const sockets = ids.map((id) => join(id, `google_${id}`));
    assert.equal(say(sockets[0], { type: "room.create", name: "방" }), "");
    const roomId = roomOf(sockets[0]).room.id;
    for (const socket of sockets.slice(1)) assert.equal(say(socket, { type: "room.join", roomId }), "");
    return sockets;
  };
  return { clock, folder, store, reports, hooks, join, say, roomOf, gather };
}
const lastChat = (snapshot) => snapshot.room.chat.at(-1);

test("서로 다른 세 사람이 신고하면 하루 동안 채팅과 마이크가 막힌다", async (t) => {
  const { clock, reports, say, roomOf, gather, store } = await setup(t);
  const [bad, one, two, three] = gather("나쁜말", "하나", "둘", "셋");
  assert.equal(say(bad, { type: "room.chat", text: "욕설" }), "");
  const message = lastChat(roomOf(bad));
  assert.deepEqual(Object.keys(message).sort(), ["at", "authorId", "id", "nickname", "text"], "신고에 쓰는 값은 화면으로 보내지 않는다");
  for (let turn = 0; turn < 3; turn += 1) assert.equal(say(one, { type: "chat.report", messageId: message.id }), "");
  say(two, { type: "chat.report", messageId: message.id });
  say(bad, { type: "chat.report", messageId: message.id });
  assert.equal(say(bad, { type: "room.chat", text: "두 사람까지는 괜찮다" }), "");
  assert.equal(say(three, { type: "chat.report", messageId: message.id }), "");
  assert.ok(three.got.some((item) => item.type === "reported"));
  assert.match(say(bad, { type: "room.chat", text: "또 욕설" }), /^채팅이 제한되었습니다\. 24시간 뒤에 풀립니다\.$/);
  assert.equal(say(one, { type: "room.chat", text: "다른 사람은 그대로" }), "");
  assert.equal(say(bad, { type: "game.start" }), "", "게임은 할 수 있다");
  assert.match(say(bad, { type: "voice.state", enabled: true }), /제한/);
  assert.match(say(bad, { type: "game.action", action: "game.chat", data: { text: "욕설" } }), /제한/);
  await reports.flush();
  const saved = await store.read({ since: "", now: "" });
  assert.equal(saved.reports.length, 3);
  assert.equal(saved.reports[0].message, "욕설");
  clock.now += 25 * HOUR;
  assert.equal(say(bad, { type: "game.action", action: "game.chat", data: { text: "이제 된다" } }), "");
});

test("사칭한 말을 신고하면 진짜로 말한 사람에게 가고, 봇의 말은 조용히 넘긴다", async (t) => {
  const { reports, say, roomOf, gather, store, hooks } = await setup(t);
  const [actor, victim, reader] = gather("배우", "피해자", "신고자");
  assert.equal(say(actor, { type: "game.start" }), "");
  const { game } = [...hooks.rooms.values()][0];
  const player = (socket) => game.players.find((item) => item.id === socket.session.playerId);
  for (const socket of [actor, victim, reader]) player(socket).role = socket === victim ? "mafia" : "citizen";
  player(actor).jobId = "impersonator";
  assert.equal(say(actor, { type: "game.action", action: "impersonator.possess", data: { targetId: victim.session.playerId } }), "");
  assert.equal(say(actor, { type: "game.action", action: "game.chat", data: { text: "나는 피해자" } }), "");
  say(reader, { type: "game.action", action: "game.chat", data: { text: "정말요?" } });
  const shown = roomOf(reader).game.messages.find((message) => message.text === "나는 피해자");
  assert.equal(shown.nickname, "피해자");
  assert.ok(!JSON.stringify(shown).includes("배우"), "신고할 때 쓰는 진짜 이름은 화면에 가지 않는다");
  assert.equal(say(reader, { type: "chat.report", messageId: shown.id }), "");
  await reports.flush();
  assert.equal((await store.read({ since: "", now: "" })).reports[0].target_name, "배우");
  game.messages.push({ id: "msg_bot", controllerId: "bot", text: "봇의 말", at: Date.now() });
  assert.equal(say(reader, { type: "chat.report", messageId: "msg_bot" }), "");
  assert.ok(reader.got.some((item) => item.type === "reported"), "봇이라고 알려 주지 않는다");
  await reports.flush();
  assert.equal((await store.read({ since: "", now: "" })).reports.length, 1);
  assert.match(say(reader, { type: "chat.report", messageId: "없는 말" }), /이미 지나간 말/);
});

test("서버를 다시 켜도 신고와 제한이 이어지고, 운영자가 넣은 제한은 게임도 막는다", async (t) => {
  const { folder, clock, reports, join, say, gather, store } = await setup(t);
  const session = (name, rankingKey = `google_${name}`) => ({ playerId: name, rankingKey, nickname: name });
  const message = reports.sign({ id: "m1", text: "욕설" }, session("나쁜말"));
  reports.report(session("하나"), message, "B-1");
  reports.report(session("둘"), message, "B-1");
  await reports.flush();
  const again = createReports({ store: fileReportStore(path.join(folder, "reports.json")), now: () => clock.now });
  await again.refresh();
  assert.equal(again.isReady(), true);
  again.report(session("셋"), again.sign({ id: "m2", text: "욕설" }, session("나쁜말")), "B-1");
  assert.throws(() => again.check(session("나쁜말")), /채팅이 제한/);
  assert.doesNotThrow(() => again.check(session("나쁜말"), "play"));
  await again.flush();

  await store.setLimit({ target: "guest_막힌사람", kind: "play", until: new Date(clock.now + 72 * HOUR).toISOString(), note: "" });
  await store.setLimit({ target: "google_x", kind: "play", until: new Date(clock.now + 72 * HOUR).toISOString(), note: "" });
  await reports.refresh();
  gather("방장");
  assert.match(say(join("막힌사람"), { type: "room.create", name: "방" }), /^이용이 제한되었습니다\. 3일 뒤에 풀립니다\.$/);
  assert.match(say(join("계정", "google_x"), { type: "match.join" }), /^이용이 제한/);
  clock.now += 100 * 24 * HOUR;
  await reports.prune();
  assert.deepEqual(await store.read({ since: "", now: "" }), { reports: [], limits: [] });
});

test("로그인하지 않은 사람의 신고는 저장만 하고, 저절로 막는 수에는 넣지 않는다", async (t) => {
  const { reports, store } = await setup(t);
  const bad = { playerId: "p_bad", rankingKey: "google_bad", nickname: "나쁜말" };
  const message = reports.sign({ id: "m1", text: "욕설" }, bad);
  for (const id of ["p_1", "p_2", "p_3", "p_4"]) reports.report({ playerId: id, nickname: id }, message, "B-1");
  for (const id of ["google_1", "google_2"]) reports.report({ playerId: id, rankingKey: id, nickname: id }, message, "B-1");
  await reports.flush();
  await reports.refresh();
  assert.doesNotThrow(() => reports.check(bad));
  const saved = await store.read({ since: "", now: "" });
  assert.equal(saved.reports.length, 6);
  assert.ok(saved.reports.some((row) => row.reporter === "guest_p_1"));
  reports.report({ playerId: "x", rankingKey: "google_3", nickname: "셋" }, message, "B-1");
  assert.throws(() => reports.check(bad), /채팅이 제한/);
});

test("한 사람이 짧은 시간에 신고를 쏟아 낼 수 없다", async (t) => {
  const { reports } = await setup(t);
  const reader = { playerId: "신고자", nickname: "신고자" };
  const each = (turn) => reports.sign({ id: `m${turn}`, text: "말" }, { playerId: `${turn}`, nickname: `${turn}` });
  for (let turn = 0; turn < 10; turn += 1) reports.report(reader, each(turn), "B-1");
  assert.throws(() => reports.report(reader, each(10), "B-1"), /신고를 너무 많이/);
  await reports.flush();
});

test("신고 표가 없으면 준비되지 않은 것으로 알리고, 표가 생기면 밀린 신고를 저장한다", async (t) => {
  let tables = false;
  const calls = [];
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const url = new URL(req.url, "http://localhost");
    if (tables) calls.push(`${req.method} ${url.pathname.split("/").pop()}${body ? ` ${JSON.parse(body).target}` : ""}`);
    res.writeHead(tables ? 200 : 404, { "Content-Type": "application/json" });
    res.end(tables && req.method === "GET" ? "[]" : tables ? "" : "{}");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const reports = createReports({ store: supabaseReportStore({ url: `http://127.0.0.1:${server.address().port}`, headers: () => ({}) }) });
  const message = reports.sign({ id: "m1", text: "욕설" }, { playerId: "나쁜말", nickname: "나쁜말" });
  reports.report({ playerId: "하나", nickname: "하나" }, message, "B-1");
  await reports.refresh();
  assert.equal(reports.isReady(), false);
  tables = true;
  await reports.refresh();
  assert.equal(reports.isReady(), true);
  assert.equal(calls[0], "POST game_reports guest_나쁜말");
  assert.deepEqual(calls.slice(1).sort(), ["GET game_limits", "GET game_reports"]);
});

test("같은 이름으로 들어오면 숫자를 붙이고, 사람이 모자라면 봇을 채워 바로 시작한다", async (t) => {
  const { hooks, join, say, roomOf } = await setup(t);
  const host = join("방장"), friend = join("친구"), third = join("셋째");
  assert.equal(say(host, { type: "room.create", name: "방" }), "");
  const roomId = roomOf(host).room.id;
  for (const socket of [friend, third]) { say(socket, { type: "profile.update", nickname: "졸린 수달" }); assert.equal(say(socket, { type: "room.join", roomId }), ""); }
  const names = () => roomOf(host).room.members.map((member) => member.nickname);
  assert.deepEqual(names().slice(1), ["졸린 수달", "졸린 수달 2"]);
  say(friend, { type: "profile.update", nickname: names()[0] });
  assert.equal(new Set(names()).size, 3, "이름을 바꿔도 겹치지 않는다");
  assert.equal(say(third, { type: "room.leave" }), "");
  assert.match(say(host, { type: "game.start" }), /3명/);
  assert.match(say(friend, { type: "game.start", fill: true }), /방장/);
  assert.equal(say(host, { type: "game.start", fill: true }), "");
  assert.equal(hooks.isPlaying(), true);
  assert.equal(roomOf(host).game.players.length, 7);
});

test("업데이트를 알리면 하던 게임은 이어지고, 새 게임은 막힌다", async (t) => {
  const { hooks, join, say, roomOf, gather } = await setup(t);
  const [host] = gather("방장", "친구", "이웃");
  assert.equal(say(host, { type: "game.start" }), "");
  const [other] = gather("다른 방장");
  assert.equal(say(join("기다림", "google_w"), { type: "match.join" }), "");
  for (const socket of hooks.sockets.values()) socket.got.length = 0;
  hooks.announceClosing();
  for (const socket of hooks.sockets.values()) assert.equal(socket.got.filter((item) => item.type === "closing").length, 1);
  assert.equal(hooks.matchQueue.size, 0);
  assert.equal(hooks.isPlaying(), true);
  assert.equal(hooks.isEmpty(), false);
  assert.equal(say(host, { type: "game.action", action: "game.chat", data: { text: "계속한다" } }), "");
  assert.ok(roomOf(host).game.messages.some((message) => message.system && message.text.startsWith("업데이트가 있어")));
  for (const [socket, message] of [[other, { type: "game.start" }], [join("새 사람"), { type: "room.create", name: "방" }], [join("새 계정", "google_n"), { type: "match.join" }]]) {
    assert.match(say(socket, message), /^곧 서버가 다시 켜집니다/);
  }
});

test("업데이트 신호를 받은 서버는 사람이 모두 나가면 꺼지고, 옛 주소는 새 주소로 넘긴다", async (t) => {
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  const code = `
    require("./server.js");
    const http = require("node:http");
    const get = (path, host) => new Promise((resolve) => http.get({ host: "127.0.0.1", port: ${port}, path, headers: { host } }, (res) => { let body = ""; res.on("data", (part) => body += part).on("end", () => resolve([res.statusCode, res.headers.location || body])); }));
    const print = (value) => process.stdout.write("\\n@" + JSON.stringify(value) + "\\n");
    setTimeout(async () => {
      const old = "ragugaracha-webgame.onrender.com";
      print([await get("/?room=B-1234", old), await get("/privacy.html", old), (await get("/api/health", old))[0], (await get("/", "localhost"))[0], (await get("/privacy.html", "localhost"))[0]]);
      const origin = "http://127.0.0.1:${port}";
      const joined = await fetch(origin + "/api/play/session", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ nickname: "손님" }) });
      const socket = new (require("ws"))(origin.replace("http", "ws") + "/ws", { headers: { Origin: origin, Cookie: joined.headers.getSetCookie()[0].split(";")[0] } });
      const told = new Promise((resolve) => socket.on("message", (text) => { if (JSON.parse(text).type === "closing") resolve(); }));
      await new Promise((resolve) => socket.on("open", resolve));
      process.emit("SIGUSR2");
      await told;
      print(JSON.parse((await get("/api/health", "localhost"))[1]).closing);
      socket.close();
    }, 700);
  `;
  const child = spawn(process.execPath, ["-e", code], { cwd: __dirname, env: { ...process.env, PORT: String(port), AUDIT_DIR: await folderFor(t), SUPABASE_URL: "", SUPABASE_SECRET_KEY: "" } });
  let out = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { out += chunk; });
  const status = await new Promise((resolve) => child.on("close", resolve));
  const [pages, closing] = [...out.matchAll(/^@(.*)$/gm)].map((found) => JSON.parse(found[1]));
  assert.deepEqual(pages, [[301, "https://ragugaracha.app/?room=B-1234"], [301, "https://ragugaracha.app/privacy.html"], 200, 200, 200], out);
  assert.equal(closing, true);
  assert.equal(status, 0, out);
});
