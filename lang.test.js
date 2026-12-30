"use strict";

process.env.NODE_ENV = "test";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createTranslator, guess } = require("./lang.js");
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
  assert.equal(en("할 일 · 지도 앱 열기"), "To do · Open Map");
  assert.equal(ja("대치동 08-07"), "テチ洞 08-07");
  assert.equal(en("라꾸까라차"), "라꾸까라차");
  for (const item of BotEngine.catalog) for (const translate of [en, ja]) assert.doesNotMatch(translate(item.nickname), KOREAN, item.nickname);
  // 참가자 목록에 나오는 봇의 소개
  for (const { label } of Object.values(BotEngine.CHARACTERS)) for (const translate of [en, ja]) assert.doesNotMatch(translate(label), KOREAN, label);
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

test("접속한 나라가 잘못 잡혀도 기기에 맞는 언어로 연다", () => {
  const cases = [
    ["KR", "Asia/Seoul", "ko-KR", "ko"], ["JP", "Asia/Seoul", "ko-KR", "ko"], ["JP", "Asia/Seoul", "en-US", "ko"], ["HK", "Asia/Seoul", "ko-KR", "ko"], ["JP", "Asia/Tokyo", "ko-KR", "ko"],
    ["KR", "Asia/Seoul", "en-US", "ko"], ["KR", "Asia/Tokyo", "en-US", "ko"], ["", "Asia/Seoul", "en-US", "ko"],
    ["JP", "Asia/Tokyo", "ja-JP", "ja"], ["JP", "Asia/Tokyo", "en-US", "ja"], ["US", "Asia/Tokyo", "ja", "ja"], ["", "Asia/Tokyo", "ja-JP", "ja"],
    ["US", "America/New_York", "en-US", "en"], ["JP", "America/New_York", "en-US", "en"], ["DE", "Europe/Berlin", "de-DE", "en"], [undefined, "", undefined, "en"],
  ];
  for (const [region, zone, language, expected] of cases) assert.equal(guess(region, zone, language), expected, `${region} ${zone} ${language}`);
});

test("모든 직업에 설명이 있고, 설명은 다른 언어로도 옮겨진다", () => {
  const table = (file, start, end) => { const source = fs.readFileSync(path.join(__dirname, file), "utf8"), from = source.indexOf(start) + start.length; return Function(`return ${source.slice(from, source.indexOf(end, from) + end.length)}`)(); };
  const jobs = table("game.js", "const JOB_OPTIONS = Object.freeze(", "\n]"), stories = table("progress-ui.js", "const JOB_STORIES = Object.freeze(", "\n}");
  assert.deepEqual(Object.keys(stories).sort(), ["random", ...jobs.map(([id]) => id)].sort());
  for (const [id, text] of Object.entries(stories)) {
    assert.match(text, KOREAN, id);
    for (const translate of [en, ja]) assert.doesNotMatch(translate(text), KOREAN, id);
  }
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
  assert.match(localizePage(html, { country: "JP" }), /<html lang="ko" data-region="JP" translate="no">/);
  assert.match(localizePage(html, { country: "XX" }), /<html lang="ko" translate="no">/);
  assert.doesNotMatch(localizePage(html, { country: '"><script>' }), /data-region/);
  const page = localizePage(html, { country: "US", lang: "en" });
  assert.match(page, /<title>라꾸까라차 \(Ragugaracha\) — Online Mafia Game<\/title>/);
  assert.match(page, /rel="canonical" href="https:\/\/ragugaracha\.app\/\?lang=en"/);
  assert.doesNotMatch([...page.matchAll(/<meta (?:name|property)="(?:og:|twitter:)?(?:title|description)" content="([^"]*)"/g)].map((found) => found[1]).join(" ").replace(/라꾸까라차/g, ""), KOREAN);
});

test("영어 검색 결과로 들어와도 접속한 지역의 언어로 열고, 직접 고른 언어는 지킨다", () => {
  const { decide } = require("./lang.js"), korea = { region: "KR", zone: "Asia/Seoul" };
  assert.equal(decide({ ...korea, asked: "en", language: "ko-KR" }), "ko");
  assert.equal(decide({ ...korea, asked: "en", language: "en-US" }), "ko");
  assert.equal(decide({ ...korea, asked: "ja", language: "en-US" }), "ko");
  assert.equal(decide({ region: "JP", zone: "Asia/Tokyo", asked: "en", language: "en-US" }), "ja");
  assert.equal(decide({ region: "US", zone: "America/New_York", asked: "ja", language: "en-US" }), "en");
  assert.equal(decide({ ...korea, saved: "en", language: "ko-KR" }), "en", "직접 고른 언어");
  assert.equal(decide({ ...korea, asked: "ja", picked: true, language: "ko-KR" }), "ja", "저장하지 못하는 브라우저에서 고른 언어");
  assert.equal(decide({ region: "US", zone: "UTC", asked: "en", bot: true, language: "en-US" }), "en", "검색 로봇은 주소대로");
  assert.equal(decide({ region: "US", zone: "UTC", bot: true, language: "en-US" }), "ko");
  assert.equal(decide({ zone: "UTC", asked: "ja", language: "en-US" }), "ja", "지역을 모르면 주소를 따른다");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8"), title = (visitor) => /<title>([^<]*)/.exec(localizePage(html, visitor))[1], own = /<title>([^<]*)/.exec(html)[1];
  assert.equal(title({ country: "KR", lang: "en", agent: "Mozilla/5.0 Chrome/140" }), own);
  assert.match(title({ country: "KR", lang: "en", agent: "Googlebot/2.1" }), /Online Mafia Game/);
  assert.match(title({ country: "JP", lang: "en", agent: "Mozilla/5.0" }), /オンライン/);
  assert.match(title({ country: "US", lang: "en", agent: "Mozilla/5.0" }), /Online Mafia Game/);
});

test("초대 주소와 스타일 주소를 붙이면 그에 맞는 글과 그림이 보인다", () => {
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8"), card = (visitor) => { const page = localizePage(html, visitor), read = (name) => new RegExp(`<meta property="og:${name}" content="([^"]*)"`).exec(page)[1]; return [read("title"), read("image")]; };
  const styles = [...fs.readFileSync(path.join(__dirname, "themes.js"), "utf8").split("const UI_STYLES")[1].split("]);")[0].matchAll(/\["([a-z]+)"/g)].map((found) => found[1]);
  assert.equal(styles.length, 8);
  const titles = new Set(styles.map((style) => {
    const [title, image] = card({ style });
    assert.ok(fs.existsSync(path.join(__dirname, new URL(image).pathname)), image);
    assert.ok(image.endsWith(`/${style}.jpg`));
    assert.doesNotMatch(card({ style, lang: "en" })[0].replace(/라꾸까라차/g, ""), KOREAN);
    return title;
  }));
  assert.equal(titles.size, 8);
  assert.match(card({ room: "B-1234", style: "pirate" })[0], /초대/);
  assert.match(card({ room: "B-1234", style: "pirate" })[1], /pirate\.jpg$/);
  assert.deepEqual(card({ style: '"><script>' }), card({}));
  assert.deepEqual(card({ style: "constructor" }), card({}));
});

test("검색엔진에 다른 표기를 알려 주고, 소개 페이지는 게임에 있는 직업 설명과 같다", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
  const home = read("index.html"), about = read("about.html");
  const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(home)[1]);
  for (const item of data["@graph"]) { assert.equal(item.name, "라꾸까라차"); for (const name of ["라쿠카라챠", "Ragugaracha"]) assert.ok(item.alternateName.includes(name)); }
  for (const page of [home, about]) for (const part of [/<title>([^<]*)</, /<meta name="description" content="([^"]*)"/]) assert.match(part.exec(page)[1], /라꾸까라차\(라쿠카라챠, Ragugaracha\)/);
  const table = (file, start, end) => { const source = read(file), from = source.indexOf(start) + start.length; return Function("return " + source.slice(from, source.indexOf(end, from) + end.length))(); };
  const stories = table("progress-ui.js", "const JOB_STORIES = Object.freeze(", "\n}");
  const shown = [...about.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><\/tr>/g)].map((found) => found.slice(1));
  assert.deepEqual(shown, table("game.js", "const JOB_OPTIONS = Object.freeze(", "\n]").map(([id, name]) => [name, stories[id]]));
});

test("공개하는 파일 목록은 두 서버가 같고, 사이트 지도의 주소는 모두 열린다", () => {
  const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
  const node = [.../PUBLIC_FILES = new Set\(\[([^\]]*)\]/.exec(read("server.js"))[1].matchAll(/"([^"]+)"/g)].map((found) => found[1]).sort();
  const cloudflare = [...read(".assetsignore").matchAll(/^!(\/[^*\s]*[^*/\s])\r?$/gm)].map((found) => found[1]).sort();
  assert.deepEqual(cloudflare, node);
  for (const file of node) assert.ok(fs.existsSync(path.join(__dirname, file)), file);
  for (const address of [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((found) => new URL(found[1]))) {
    assert.equal(address.origin, "https://ragugaracha.app");
    assert.ok(node.includes(address.pathname === "/" ? "/index.html" : address.pathname), address.href);
  }
});

test("설정의 언어 이름은 그 언어로 적고, Google 번역은 꺼 둔다", () => {
  const names = /const LANGUAGE_NAMES = Object\.freeze\((\{[^}]*\})\)/.exec(fs.readFileSync(path.join(__dirname, "progress-ui.js"), "utf8"))[1];
  assert.deepEqual(Function(`return ${names}`)(), { ko: "한국어", en: "English", ja: "日本語" });
  // 게임이 글을 직접 바꾸므로 Google 번역은 꺼 둔다.
  assert.match(fs.readFileSync(path.join(__dirname, "index.html"), "utf8"), /<meta name="google" content="notranslate" \/>/);
});

test("여러 조각으로 만든 안내도 한 문장으로 옮겨진다", () => {
  for (const text of ["게임 마스터가 틱택토를 신청했습니다. 35초 안에 두지 않으면 암살됩니다.", "게임 마스터가 틱택토를 신청했습니다. 지거나 35초 안에 두지 않으면 암살됩니다.", "식당으로 이동 중", "전력 관리소로 이동 중", "헤디님을 방에서 강퇴할까요?", "헤디 봇을 방에서 강퇴할까요?", "헤디님이 과반 표를 받아 탈락했습니다.", "선동가 금지하기", "선동가 금지"])
    for (const translate of [en, ja]) assert.doesNotMatch(translate(text), KOREAN, text);
  assert.equal(en("선동가 금지하기"), "Ban Agitator");
});

test("이야기의 글은 모두 세 언어로 있고, 시설과 진행 방식은 세계마다 다르다", () => {
  const STORY = require("./story-words.js"), worlds = Object.keys(STORY.WORLDS), places = ["power", "water", "garage", "restaurant", "church"];
  let count = 0;
  const walk = (value, where) => {
    if (typeof value === "string") {
      if (!value.includes("|")) return;
      const parts = value.split("|");
      count += 1;
      assert.equal(parts.length, 3, `${where}: ${value}`);
      assert.ok(parts.every((part) => part.trim()), `${where}: ${value}`);
      for (const part of parts.slice(1)) assert.doesNotMatch(part.replace(/라꾸까라차/g, ""), KOREAN, where);
    } else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) walk(inner, `${where}.${key}`);
  };
  walk(STORY, "STORY");
  const CASE = require("./first-case.js"), BOOKS = require("./story-tales.js");
  walk(BOOKS, "BOOKS");
  assert.deepEqual(Object.keys(BOOKS).sort(), [...worlds].sort());
  walk(CASE, "CASE");
  assert.deepEqual(Object.keys(CASE.OPENING).sort(), [...worlds].sort());
  assert.equal(new Set(worlds.map((world) => CASE.OPENING[world].goal)).size, worlds.length, "놀이는 세계마다 다르다");
  assert.ok(count > 500, `${count}`);
  for (const table of [STORY.PLACES, STORY.PHASES, STORY.JOB_TALES]) assert.deepEqual(Object.keys(table).sort(), [...worlds].sort());
  // 소개하는 시설의 이름은 원래 이름으로 적어야 그 세계의 이름으로 바뀐다.
  const names = { power: "[전력 관리소]", water: "[상수도 관리소]", garage: "[정비소]", restaurant: "[식당]", church: "[교회]" };
  for (const world of worlds) {
    assert.deepEqual(Object.keys(STORY.PLACES[world]), places, world);
    for (const id of places) assert.ok(STORY.PLACES[world][id].includes(names[id]), `${world} ${id}`);
    const books = Object.entries(BOOKS[world]), fights = new Set(books.flatMap(([, { list }]) => list.flatMap(({ f }) => f || [])));
    for (const stage of [4, 8, 12, 14, 18, 20]) { assert.ok(STORY.WORLDS[world].boss[stage], world); assert.ok(fights.has(stage), `${world}: ${stage} 보스가 나오지 않음`); }
    for (const [way, book] of books) {
      // 세 언어의 대본은 칸의 수와 종류가 같고, 번역에 한국어가 남지 않는다.
      const texts = ["ko", "en", "ja"].map((code) => JSON.parse(fs.readFileSync(path.join(__dirname, `assets/story/${world}-${way}-${code}.json`), "utf8")));
      for (const text of texts) { assert.equal(text.length, book.list.length, `${world}-${way}`); assert.deepEqual(text.map((part) => part.map(([kind]) => kind).join("")), texts[0].map((part) => part.map(([kind]) => kind).join("")), `${world}-${way}`); }
      for (const text of texts.slice(1)) assert.doesNotMatch(JSON.stringify(text), KOREAN, `${world}-${way}`);
      // 실전에 쓰는 시설은 그 실전 앞에서 이름을 말해 준다.
      const all = texts[0].flat();
      for (const [stage, id] of Object.entries(STORY.SITES)) { const at = all.findIndex(([kind, number]) => kind === "f" && number === Number(stage)); if (at >= 0) assert.ok(JSON.stringify(all.slice(Math.max(0, at - 40), at)).includes(names[id]), `${world}-${way} ${stage}`); }
      // 갈림길과 건너뛰기는 대본 안의 자리만 가리킨다.
      for (const part of texts[0]) for (const beat of part) for (const to of beat[0] === "j" ? [beat[1]] : beat[0] === "i" ? [beat[3]] : beat[0] === "q" ? [...beat[5].map((option) => option[1]), ...(beat[4] ? [beat[6]] : [])] : []) assert.ok(Number.isInteger(to) && to >= 0 && to <= part.length, `${world}-${way}`);
    }
  }
  for (const id of places) assert.equal(new Set(worlds.map((world) => STORY.PLACES[world][id])).size, worlds.length, id);
  // 캐릭터의 이름은 안내자, 보스와 겹치지 않는다. 연습 상대는 이웃 다섯 사람만 맡는다.
  const NEIGHBORS = ["피코", "클라라", "팔레", "헤디", "메이벨"], people = (withCitizen) => JSON.stringify(worlds.map((world) => { const { guide, citizen, boss } = STORY.WORLDS[world]; return [guide, withCitizen ? citizen : "", Object.values(boss).map(([name]) => name)]; }));
  for (const { nickname } of BotEngine.catalog) for (const name of [nickname, en(nickname), ja(nickname)]) assert.doesNotMatch(people(!NEIGHBORS.includes(nickname)), new RegExp(`(?<!\\p{L})${name}(?!\\p{L})`, "u"), name);
});
