"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createTranslator } = require("./lang.js");
const WORDS = require("./lang-words.js");
const BotBrain = require("./bot-brain.js");
const BotWords = require("./bot-words.js");
const BotEngine = require("./bot-engine.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");
const { localizePage } = require("./page-language.js");

const KOREAN = /[가-힣]/;
const en = createTranslator(WORDS, "en"), ja = createTranslator(WORDS, "ja");
const holes = (text) => [...text.matchAll(/\{\w+\}/g)].map((found) => found[0]).sort().join();

test("사전의 모든 줄에 영어와 일본어가 있고, 빈칸 개수가 같다", () => {
  assert.equal(new Set(WORDS.map((row) => row[0])).size, WORDS.length, "같은 글이 두 번 있다");
  for (const row of WORDS) {
    assert.equal(row.length, 3, row[0]);
    for (const text of row.slice(1)) {
      assert.ok(typeof text === "string", row[0]);
      // 게임 이름과 글꼴 이름은 어느 언어에서나 한글로 둔다.
      assert.doesNotMatch(text.replace(/라꾸까라차|둥근모/g, ""), KOREAN, row[0]);
      assert.equal(holes(text), holes(row[0]), row[0]);
    }
  }
});

test("이어 붙인 글도 나누어 옮기고, 한국어에서는 그대로 둔다", () => {
  assert.equal(en("강남구 역삼동 03-04 · 00:13:25 기록"), "Yeoksam 03-04, Gangnam · Logged 00:13:25");
  assert.equal(en("추천 행동 1/6 · 지도 앱 열기 · 눌러서 변경"), "Suggested 1/6 · Open Map · tap to change");
  assert.equal(ja("대치동 08-07"), "テチ洞 08-07");
  assert.equal(en("라꾸까라차"), "라꾸까라차");
  for (const item of BotEngine.catalog) for (const translate of [en, ja]) assert.doesNotMatch(translate(item.nickname), KOREAN, item.nickname);
  assert.equal(createTranslator(WORDS, "ko")("지도 앱 열기"), "지도 앱 열기");
});

test("규칙과 튜토리얼의 문장에는 옮기지 못한 한글이 남지 않는다", () => {
  const source = fs.readFileSync(path.join(__dirname, "game.js"), "utf8");
  const from = source.indexOf("const RULE_QUESTIONS = "), to = source.indexOf("\n];", from);
  const rules = Function(`return ${source.slice(from + "const RULE_QUESTIONS = ".length, to)}\n]`)();
  const lines = rules.flatMap(([question, answers]) => [question, ...answers, ...answers.flatMap((answer) => /^[^:]{2,12}: (.+)$/.exec(answer)?.[1] ?? [])]);
  const tutorial = fs.readFileSync(path.join(__dirname, "tutorial.js"), "utf8");
  lines.push(...[...tutorial.matchAll(/\b(?:say|result|about|name): "((?:[^"\\]|\\.)*)"/g)].map((found) => found[1]).filter((text) => KOREAN.test(text) && !text.includes("{time}")));
  assert.ok(lines.length > 300);
  for (const text of lines) for (const translate of [en, ja]) assert.doesNotMatch(translate(text).replace(/라꾸까라차/g, ""), KOREAN, text);
});

test("봇의 말은 세 언어의 개수와 빈칸이 같다", () => {
  for (const lang of ["en", "ja"]) {
    for (const [intent, bank] of Object.entries(BotBrain.LINES)) for (const [tone, lines] of Object.entries(bank)) {
      const other = BotWords.LINES[lang][intent]?.[tone];
      assert.equal(other?.length, lines.length, `${lang} ${intent} ${tone}`);
      other.forEach((text) => assert.doesNotMatch(text, KOREAN));
    }
    for (const [length, lines] of Object.entries(BotBrain.EXACT_LINES)) assert.equal(BotWords.EXACT_LINES[lang][length]?.length, lines.length, `${lang} ${length}`);
  }
});

test("봇은 영어와 일본어로 건 말도 알아듣는다", () => {
  const cases = { greet: ["hi all", "こんにちは"], askSuspect: ["who is the mafia?", "だれが怪しい？"], askWhere: ["where are you", "どこにいるの？"], accuse: ["FireEscape is sus", "非常口が怪しい"], voteCall: ["let's vote", "投票しよう"] };
  for (const [intent, lines] of Object.entries(cases)) for (const text of lines) assert.equal(BotBrain.understand(text), intent, text);
  assert.equal(BotEngine.facilityRequestFromText("please go to the diner"), "restaurant");
  assert.equal(BotEngine.facilityRequestFromText("整備所に行って"), "garage");
  const players = BotEngine.catalog.slice(0, 4);
  for (const player of players) for (const translate of [en, ja]) assert.ok(BotBrain.mentionedPlayers(`${translate(player.nickname)} ?`, players).includes(player), translate(player.nickname));
});

test("같은 방에서도 봇의 말은 보는 사람의 언어로 가고, 사람이 쓴 글은 그대로 간다", () => {
  let hooks;
  createOnlineMultiplayer({ testHooks: (value) => { hooks = value; } });
  const people = ["한국", "미국"].map((id) => ({ id, nickname: id, connected: true, isBot: false, jobId: "civilian", rankingKey: id }));
  const bots = BotEngine.catalog.slice(0, 6).map((bot) => ({ ...bot, botPersonality: bot.personality, isBot: true, connected: true, rankingKey: bot.id }));
  const room = { id: "언어", name: "언어", hostId: "한국", members: new Map([...people, ...bots].map((member) => [member.id, member])), durationMinutes: 20, mafiaCount: 1, chat: [], bannedJobs: new Set() };
  for (const [id, lang] of [["한국", "ko"], ["미국", "en"]]) hooks.sockets.set(id, { session: { playerId: id, nickname: id, ip: "test" }, lang, readyState: 1, OPEN: 1, bufferedAmount: 0, send() {} });
  hooks.newGame(room);
  const game = room.game;
  let now = Date.now();
  for (let count = 0; count < 400 && game.messages.filter((message) => bots.some((bot) => bot.id === message.controllerId)).length < 2; count += 1) hooks.tickRoom(room, now += 1_000);
  game.messages.push({ id: "사람", controllerId: "한국", personaId: "한국", text: "안녕하세요 여러분", at: now });
  const seen = (id) => hooks.snapshotFor(room, id).game.messages;
  const spoken = game.messages.filter((message) => bots.some((bot) => bot.id === message.controllerId));
  assert.ok(spoken.length >= 2);
  for (const message of spoken) {
    assert.equal(seen("한국").find((item) => item.id === message.id).text, message.text);
    assert.doesNotMatch(seen("미국").find((item) => item.id === message.id).text, KOREAN);
  }
  assert.equal(seen("미국").find((item) => item.id === "사람").text, "안녕하세요 여러분");
});

test("첫 화면에 접속한 나라를 적고, 주소로 고른 언어의 제목을 보낸다", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.match(localizePage(html, { country: "JP" }), /<html lang="ko" data-region="JP">/);
  assert.match(localizePage(html, { country: "XX" }), /<html lang="ko">/);
  assert.doesNotMatch(localizePage(html, { country: '"><script>' }), /data-region/);
  const page = localizePage(html, { country: "US", lang: "en" });
  assert.match(page, /<title>라꾸까라차 — Online Mafia Game<\/title>/);
  assert.match(page, /rel="canonical" href="https:\/\/ragugaracha\.app\/\?lang=en"/);
});
