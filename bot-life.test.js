"use strict";

const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const BotLife = require("./bot-life.js"), BotBrain = require("./bot-brain.js"), BotMind = require("./bot-mind.js"), { catalog } = require("./bot-engine.js");
const { SCENES, PROMISES, REAL, HUMAN } = require("./bot-life-words.js"), { OWN, PAIRS, ECHO } = require("./bot-life-cast.js"), { CLUES } = require("./bot-life-clues.js");
const { HATE, SHAPES, SHAPE_OF, VOW } = require("./bot-life-hate.js"), { TRUST, claimIn, orderIn, isSorry } = require("./bot-life-trust.js"), { Heart } = BotLife;

const slotsOf = (text) => [...new Set([...text.matchAll(/\{(\w+)/g)].map((match) => match[1]))].sort().join();
const wide = [
  ...SCENES.flatMap((scene) => scene.turns.map(([, line]) => [scene.id, line])),
  ...Object.entries(PROMISES), ...Object.entries(CLUES).flatMap(([id, lines]) => lines.map((line) => [id, line])),
  ...Object.entries(REAL).flatMap(([id, sides]) => [...sides.light, ...sides.dark].map((line) => [id, line])),
  ...HUMAN.flatMap((item) => ["ask", "yes", "no", "any", "none"].filter((key) => item[key]).map((key) => [`human ${key}`, item[key]])),
  ...Object.entries(ECHO).flatMap(([id, lines]) => lines.map((line) => [id, line])),
  ...Object.entries(HATE).flatMap(([shape, kinds]) => Object.entries(kinds).flatMap(([id, lines]) => lines.map((line) => [`${shape} ${id}`, line]))),
  ...Object.entries(TRUST).flatMap(([id, lines]) => lines.map((line) => [`trust ${id}`, line])),
];
const own = [
  ...Object.entries(OWN).flatMap(([id, lines]) => [...lines.light, lines.clash, lines.dark, lines.grief].map((line) => [id, line])),
  ...PAIRS.flatMap((pair) => pair.turns.map(([, line]) => [pair.id, line])),
  ...Object.entries(VOW).map(([id, line]) => [`vow ${id}`, line]),
];

test("모든 말은 세 언어로 있고, 이름과 장소가 들어갈 자리가 서로 같다", () => {
  for (const [id, line] of wide) assert.equal(line.split("|").length, 5, `${id}: ${line}`);
  for (const [id, line] of own) {
    const parts = line.split("|");
    assert.equal(parts.length, 3, `${id}: ${line}`);
    assert.equal(new Set(parts.map(slotsOf)).size, 1, `${id}: ${line}`);
  }
  for (const [id, lines] of Object.entries(CLUES)) for (const line of lines) assert.equal(new Set(line.split("|").map(slotsOf)).size, 1, `${id}: ${line}`);
  for (const [, line] of [...wide, ...own]) assert.ok(!line.split("|").some((part) => !part.trim()), line);
});
test("캐릭터 봇은 게임인 줄 모른다: 게임을 가리키는 말을 쓰지 않는다", () => {
  const banned = /게임|플레이|이겼|승리|시민|직업|티어|랭킹|라운드|남은 시간|\d분 남|ㄱㄱ|ㅇㅈ|ㄴㄴ|\bgames?\b|\bplayers?\b|\brounds?\b|\bcitizens?\b|ゲーム|プレイ|市民|役職|ラウンド/i;
  for (const [id, line] of [...wide, ...own]) assert.doesNotMatch(line, banned, id);
});
test("이야기를 움직이는 코드는 누가 마피아인지 보지 않는다", () => {
  for (const file of ["bot-life.js", "bot-life-words.js", "bot-life-cast.js", "bot-life-clues.js", "bot-life-hate.js", "bot-life-trust.js", "bot-life-heart.js"]) assert.doesNotMatch(fs.readFileSync(path.join(__dirname, file), "utf8"), /\.role\b|jobId|botTeam|storyMafia|activePersona/, file);
});
test("모든 캐릭터 봇에게 자기만의 말이 있고, 둘만의 장면은 실제로 있는 사람들의 것이다", () => {
  const ids = new Set(catalog.map((bot) => bot.castId));
  for (const id of ids) assert.ok(OWN[id]?.light.length >= 2 && OWN[id].clash && OWN[id].dark && OWN[id].grief, id);
  // 아직 그림이 오지 않은 이야기의 사람들은 말이 먼저 와 있다.
  assert.equal(new Set(PAIRS.map((pair) => pair.id)).size, PAIRS.length);
  assert.equal(new Set(SCENES.map((scene) => scene.id)).size, SCENES.length);
  for (const pair of PAIRS) for (const id of pair.who) assert.ok(OWN[id], `${pair.id} ${id}`);
});

// 시계를 손으로 돌리는 작은 동네
function village({ casts = ["classic-mio", "horror-sayo", "pirate-nagi", "pink-momo", "extra-coco", "dungeon-ria"], human = true, seed = 7 } = {}) {
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const now = Date.now(), players = casts.map((castId, index) => ({ id: `b${index}`, nickname: catalog.find((bot) => bot.castId === castId)?.nickname || `이웃${index}`, castId: catalog.some((bot) => bot.castId === castId) ? castId : null, isBot: true, alive: true, botPersonality: "observer" }));
  if (human) players.push({ id: "h", nickname: "사람", alive: true });
  for (const player of players) if (player.isBot && player.castId) BotMind.open(player, now);
  const game = { players, deaths: [], voteState: { status: "idle", lastOutcome: null }, botSpeech: [], accusers: new Map(), facilities: { restaurant: { name: "식당" }, church: { name: "교회" }, garage: { name: "정비소" } } };
  const heard = [], follows = [], sent = [], api = {
    say: (bot, line, slots) => { assert.ok(bot.alive, "떠난 사람은 말하지 않는다"); const words = BotBrain.voiced(bot, line, slots, { habit: false }); for (const text of Object.values(words)) assert.doesNotMatch(text, /[{}|]|undefined/); heard.push({ at: clock.now, bot, line, words, slots }); },
    follow: (bot, friend) => follows.push([bot, friend]), send: (bot, facility) => sent.push([bot, facility]),
  };
  const clock = { now, run(seconds) { for (let i = 0; i < seconds; i += 1) { clock.now += 1_000; BotLife.tick(game, clock.now, api, random); } } };
  const fall = (id) => { const player = players.find((item) => item.id === id); player.alive = false; game.deaths.push({ targetId: id, targetKind: "player" }); return player; };
  return { game, players, heard, follows, sent, clock, api, fall };
}

test("시작하자마자 이야기가 시작되고 끊이지 않는다", () => {
  const town = village();
  town.clock.run(5);
  assert.ok(town.heard.length >= 1, "첫 마디가 늦다");
  town.clock.run(115);
  assert.ok(town.heard.length >= 12, `2분 동안 ${town.heard.length}마디`);
  assert.ok(new Set(town.heard.map((item) => item.bot.id)).size >= 4, "몇 사람만 떠든다");
  const scenes = town.heard.map((item) => item.line).filter((line) => !ECHO.light.includes(line));
  assert.equal(new Set(scenes).size, scenes.length, "같은 말을 되풀이한다");
});
test("캐릭터 봇이 없는 방에서는 아무 일도 없다", () => {
  const town = village({ casts: ["x", "y", "z"] });
  town.clock.run(60);
  assert.equal(town.heard.length, 0);
  assert.equal(BotLife.sideOf(town.game, town.players[0]), null);
  assert.equal(BotLife.real(town.game, town.players[0], "unsure"), null);
});
test("캐릭터 봇이 한 명뿐이어도 이웃과 이야기한다", () => {
  const town = village({ casts: ["classic-mio", "x", "y", "z"] });
  town.clock.run(180);
  assert.ok(town.heard.some((item) => item.bot.castId) && town.heard.some((item) => !item.bot.castId));
});
test("라이트사이드로 시작해 이웃이 떠날수록 다크사이드로 넘어가고, 이름을 불러 주면 돌아온다", () => {
  const town = village({ casts: ["classic-mio", "horror-sayo", "pirate-nagi", "extra-coco", "dungeon-ria", "space-nova", "dev-lint", "cyber-yuki"] });
  town.clock.run(30);
  assert.ok(town.players.filter((player) => player.isBot).every((bot) => BotLife.sideOf(town.game, bot) === "light"));
  assert.equal(BotLife.sideOf(town.game, town.players.find((player) => player.id === "h")), null);
  for (const id of ["b0", "b1", "b2"]) { town.fall(id); town.clock.run(70); }
  const dark = town.players.filter((player) => player.alive && BotLife.sideOf(town.game, player, town.clock.now) === "dark");
  assert.ok(dark.length >= 2, `다크사이드 ${dark.length}명`);
  const human = town.players.find((player) => player.id === "h"), bot = dark[0];
  for (let i = 0; i < 6; i += 1) BotLife.called(town.game, bot, human, town.clock.now);
  assert.equal(BotLife.sideOf(town.game, bot, town.clock.now), "light");
});
test("핑크핑크의 사람은 완전히 무너질 때까지 밝은 얼굴이다", () => {
  const town = village({ casts: ["pink-momo", "pink-mochi", "classic-mio", "horror-sayo", "extra-coco"] });
  town.clock.run(5);
  for (const id of ["b2", "b3", "b4"]) { town.fall(id); town.clock.run(50); }
  const momo = town.players[0];
  assert.equal(BotLife.sideOf(town.game, momo, town.clock.now), "light");
  momo.mind.until = town.clock.now + 60_000;
  assert.equal(BotLife.sideOf(town.game, momo, town.clock.now), "dark");
  assert.equal(BotLife.faceOf(town.game, momo, town.clock.now), null, "무너진 것을 얼굴로 알려 주지 않는다");
});
test("떠난 이웃과 한 약속을 기억하고, 되살아나면 반긴다", () => {
  let promised = 0, welcomed = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const town = village({ seed: seed * 991 });
    town.clock.run(200);
    const gone = town.fall("b0");
    town.clock.run(40);
    promised += town.heard.some((item) => Object.values(PROMISES).includes(item.line));
    town.heard.length = 0;
    gone.alive = true;
    town.clock.run(30);
    welcomed += town.heard.some((item) => SCENES.filter((scene) => scene.when === "back").some((scene) => scene.turns.some(([, line]) => line === item.line)));
    assert.ok(!town.heard.some((item) => Object.values(PROMISES).includes(item.line) || Object.values(OWN).some((lines) => lines.grief === item.line)), "돌아온 사람을 애도한다");
  }
  assert.ok(promised >= 4, `약속을 떠올린 판 ${promised}`);
  assert.ok(welcomed >= 10, `반긴 판 ${welcomed}`);
});
test("부탁해서 보내고, 함께 다니고, 다투고, 화해한다", () => {
  const when = new Set();
  let follows = 0, sent = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    const town = village({ seed: seed * 7919, casts: ["classic-mio", "horror-sayo", "pirate-nagi", "extra-coco", "dungeon-ria", "space-nova", "dev-lint", "cyber-yuki"] });
    town.clock.run(60);
    town.fall("b0"); town.clock.run(120);
    town.game.accusers.set("b1", new Map([["b2", town.clock.now]])); town.clock.run(60);
    town.fall("b3"); town.clock.run(240);
    follows += town.follows.length; sent += town.sent.length;
    for (const { line } of town.heard) for (const scene of SCENES) if (scene.turns.some(([, text]) => text === line)) when.add(scene.when);
  }
  for (const kind of ["day", "shock", "fear", "doubt", "fight", "sorry", "comfort"]) assert.ok(when.has(kind), kind);
  assert.ok(follows >= 5 && sent >= 2, `함께 ${follows} 보냄 ${sent}`);
});
test("사람에게 말을 걸고 대답을 알아듣는다. 사람이 말하는 동안은 기다린다", () => {
  assert.deepEqual(["응", "네 좋아요", "yes please", "うん", "아니", "ㄴㄴ", "no thanks", "いや", "글쎄", "hmm", "안 먹었어"].map(BotLife.answerOf), ["yes", "yes", "yes", "yes", "no", "no", "no", "no", "any", "any", "no"]);
  const town = village(), human = town.players.find((player) => player.id === "h");
  for (let i = 0; i < 200 && !town.game.life?.asked; i += 1) town.clock.run(1);
  const asked = town.game.life.asked;
  assert.ok(asked, "사람에게 말을 걸지 않는다");
  const before = town.heard.length, bot = town.players.find((player) => player.id === asked.botId), bond = BotLife.bondOf(town.game, bot, human);
  assert.equal(BotLife.answer(town.game, human, "응", town.clock.now, town.api), true);
  assert.equal(town.heard[before].line, asked.item.yes);
  assert.ok(BotLife.bondOf(town.game, bot, human) > bond);
  assert.equal(BotLife.answer(town.game, human, "응", town.clock.now, town.api), false);
  const said = town.heard.length;
  BotLife.hold(town.game, town.clock.now, 10_000);
  town.clock.run(8);
  assert.equal(town.heard.length, said);
});
test("투표하는 동안에는 이야기하지 않는다", () => {
  const town = village();
  town.clock.run(20);
  town.game.voteState.status = "active";
  const said = town.heard.length;
  town.clock.run(60);
  assert.equal(town.heard.length, said);
});

/* ---------- 미움과 믿음 ---------- */
const kindsOf = (town) => town.heard.map(({ line }) => Object.values(HATE).flatMap((shape) => Object.entries(shape)).concat(Object.entries(TRUST)).find(([, lines]) => lines.includes(line))?.[0] || (Object.values(VOW).includes(line) ? "vow" : "")).filter(Boolean);
const quiet = (town) => { town.clock.run(2); town.game.life.due = []; town.game.life.nextAt = Infinity; town.game.life.nextAskAt = Infinity; town.game.life.talk = null; town.game.life.heart.hates.clear(); town.heard.length = 0; return town; };
test("미워하는 모양은 사람마다 다르고, 모든 마음에 모양이 하나씩 있다", () => {
  for (const pattern of Object.keys(BotMind.PATTERNS)) assert.ok(SHAPE_OF[pattern], pattern);
  for (const [shape, patterns] of Object.entries(SHAPES)) assert.ok(HATE[shape] && patterns.length >= 4, shape);
  const faiths = Object.values(BotMind.PATTERNS).map((own) => own.faith);
  assert.ok(Math.min(...faiths) <= 0.25 && Math.max(...faiths) >= 0.75, "누구나 비슷하게 믿는다");
});
test("미움은 쌓였다가 마음을 굳히고, 그 사람이 말할 때 끼어들며, 저절로 풀리지 않는다", () => {
  const town = quiet(village()), [mio, sayo] = town.players;
  Heart.anger(town.game, mio, sayo, 0.4, town.clock.now); town.clock.run(30);
  Heart.anger(town.game, mio, sayo, 0.5, town.clock.now); town.clock.run(30);
  assert.deepEqual(kindsOf(town).slice(0, 2), ["seed", "vow"]);
  assert.ok(town.heard.filter(({ line }) => Object.values(VOW).includes(line) || Object.values(HATE).some((shape) => shape.seed.includes(line))).every((item) => item.bot === mio));
  for (let i = 0; i < 40; i += 1) { Heart.overheard(town.game, sayo, town.clock.now); town.clock.run(20); }
  assert.ok(kindsOf(town).filter((kind) => kind === "spite").length >= 3, "끼어들지 않는다");
  assert.ok(Heart.heatOf(town.game, mio, sayo) >= 0.75, "저절로 풀렸다");
  town.fall("b1"); town.clock.run(50);
  assert.ok(kindsOf(town).includes("after"), "미워하던 사람이 떠나도 아무 말이 없다");
});
test("아끼던 사람을 몰아 내보낸 이를 미워한다. 모두 앞에서 한 말만 탓한다", () => {
  const town = quiet(village()), [mio, sayo, nagi, momo] = town.players;
  mio.mind.dear = sayo.id; town.game.life.bonds.set("b0>b1", 0.8);
  town.game.accusers.set("b1", new Map([["b2", town.clock.now]]));
  town.game.voteState.lastOutcome = { kind: "wrong", targetId: "b1" }; town.fall("b1"); town.clock.run(2);
  assert.ok(Heart.heatOf(town.game, mio, nagi) >= 0.5, String(Heart.heatOf(town.game, mio, nagi)));
  assert.equal(Heart.heatOf(town.game, mio, momo), 0, "아무 말도 안 한 사람을 미워한다");
});
test("미워하는 사람의 부탁은 듣지 않고, 사과는 한 번 물리친 뒤 받아 준다", () => {
  const town = quiet(village()), [mio] = town.players, human = town.players.find((player) => player.id === "h");
  Heart.anger(town.game, mio, human, 1, town.clock.now);
  assert.ok(TRUST.hated.includes(Heart.command(town.game, mio, human, "any", null, town.clock.now).line));
  assert.ok(Object.values(HATE).some((shape) => shape.refuse.includes(Heart.apology(town.game, mio, human))));
  for (let i = 0; i < 2; i += 1) assert.ok(TRUST.forgive.includes(Heart.apology(town.game, mio, human)));
  assert.equal(Heart.hates(town.game, mio, human), false);
});
test("제 일을 말하면 성격에 따라 믿거나 의심하고, 믿는 사람이 그 일을 시킨다. 참인지는 아무도 모른다", () => {
  const seen = new Set();
  let believed = 0, doubted = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const town = quiet(village({ seed: seed * 313 })), human = town.players.find((player) => player.id === "h");
    Heart.claimed(town.game, human, "revive", town.clock.now); town.clock.run(12);
    believed += kindsOf(town).includes("believe"); doubted += kindsOf(town).includes("doubt");
    const gone = town.fall("b1"); town.clock.run(28);
    const asked = town.heard.find((item) => TRUST.revive.includes(item.line));
    if (!asked) continue;
    assert.equal(asked.slots.n, human.nickname); assert.equal(asked.slots.v, gone.nickname);
    if (seed % 2) { gone.alive = true; town.clock.run(20); } else town.clock.run(95);
    for (const kind of kindsOf(town)) seen.add(kind);
    const trust = Heart.belief(town.game, asked.bot, human);
    assert.ok(seed % 2 ? trust > 0 : trust < 0, `${seed} ${trust}`);
  }
  assert.ok(believed >= 5 && doubted >= 5, `믿음 ${believed} 의심 ${doubted}`);
  for (const kind of ["revive", "kept", "broken"]) assert.ok(seen.has(kind), kind);
});
test("부탁한 곳에 다녀오면 고마워하고, 간다고 하고 안 가면 서운해한다", () => {
  const town = quiet(village()), [mio, sayo, nagi] = town.players;
  Heart.promised(town.game, sayo, mio, "church", town.clock.now); const before = BotLife.bondOf(town.game, mio, sayo);
  Heart.went(town.game, sayo, "church", town.clock.now);
  assert.ok(BotLife.bondOf(town.game, mio, sayo) > before);
  Heart.promised(town.game, nagi, mio, "garage", town.clock.now); town.clock.run(260);
  assert.ok(Heart.heatOf(town.game, mio, nagi) > 0.1);
  assert.ok(town.heard.some((item) => TRUST.undone.includes(item.line) && item.slots.f === "정비소"));
});
test("자꾸 시키기만 하면 지치고, 편들어 준 사람은 기억한다", () => {
  const town = quiet(village()), [mio] = town.players, human = town.players.find((player) => player.id === "h");
  town.game.life.bonds.set("b0>h", 0);
  const moods = Array.from({ length: 4 }, () => Heart.favor(town.game, mio, human, town.clock.now));
  assert.ok(moods.includes("tired"), moods.join());
  const before = Heart.belief(town.game, mio, human);
  Heart.sided(town.game, mio, human, town.clock.now); town.clock.run(20);
  assert.ok(Heart.belief(town.game, mio, human) > before && kindsOf(town).includes("sided"));
});
test("제 일을 말한 것과 일을 시키는 말을 세 언어로 알아듣는다", () => {
  for (const [text, kind] of [["나 의사야", "revive"], ["저 교도소장이에요", "lock"], ["의사임", "revive"], ["i'm the doctor", "revive"], ["私は医者です", "revive"], ["사실 나 전력관리자", "light"], ["나 레이서야", "any"],
    ["너 의사야?", null], ["의사 누구야", null], ["나 의사 아니야", null], ["I'm not a doctor", null], ["하루가 의사래", null], ["나 배고파", null], ["의사", null]]) assert.equal(claimIn(text), kind, text);
  assert.equal(claimIn("의사", true), "revive");
  for (const [text, kind] of [["미오 하루 좀 살려줘", "revive"], ["시로 가둬줘", "lock"], ["불 좀 켜줘", "light"], ["능력 써줘", "any"], ["use your ability", "any"], ["能力使って", "any"], ["turn on the lights", "light"], ["안녕", null], ["살았다", null]]) assert.equal(orderIn(text), kind, text);
  for (const text of ["미안해", "sorry", "ごめん"]) assert.ok(isSorry(text), text);
  assert.ok(!isSorry("고마워"));
});
