"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { createTranslator } = require("./lang.js");
const words = require("./lang-words.js");

const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

test("어린이 화면의 글은 모두 영어와 일본어로 옮겨진다", () => {
  // 고르개(#, [data-...])와 사람 이름은 글이 아니다.
  const code = read("kids.js").replace(/^\s*\/\/.*$|\/\*.*?\*\//gm, "");
  const texts = [...code.matchAll(/"([^"\n]*[가-힣][^"\n]*)"/g)].map((found) => found[1]).filter((text) => !/[[#]data-|^\.|^#|[<>=`$]|^\)/.test(text));
  assert.ok(texts.length > 150, String(texts.length));
  for (const language of ["en", "ja"]) {
    const translate = createTranslator(words, language);
    assert.deepEqual(texts.filter((text) => /[가-힣]/.test(translate(text))), [], language);
  }
});

test("어린이 화면은 자기를 쓰는 파일보다 먼저 불러온다", () => {
  const order = [...read("index.html").matchAll(/<script src="\.\/([\w-]+\.js)/g)].map((found) => found[1]);
  assert.ok(order.indexOf("tutorial.js") < order.indexOf("kids.js"));
  assert.ok(order.indexOf("kids.js") < order.indexOf("progress-ui.js"));
  assert.ok(order.indexOf("kids.js") < order.indexOf("game.js"));
});

test("설정에서 어린이 모드를 바꿀 수 있다", () => {
  assert.match(read("progress-ui.js"), /kids: \["어린이 모드", kidsSettings\]/);
  assert.match(read("kids.js"), /settingsChoices\("kids-mode"/);
});

test("배포하는 동안 다른 버전의 파일은 저장하지 않는다", () => {
  const { cacheRule } = require("./security-headers.js"), page = read("index.html");
  const year = "public, max-age=31536000, immutable";
  const files = [page, read("pay.html")].join("").matchAll(/([\w-]+\.(?:js|css))\?v=(\w+)/g);
  for (const [, file, version] of files) assert.equal(cacheRule(page, `/${file}`, version), year, file);
  assert.equal(cacheRule(page, "/game.js", "0123456789"), "no-store");
  assert.equal(cacheRule(page, "/game.js", null), "public, max-age=300");
  assert.equal(cacheRule(page, "/index.html", null), "no-store");
  assert.doesNotMatch(cacheRule(page, "/assets/site-icon.svg", null), /immutable/);
});

test("올릴 파일이 최신이고, 화면이 찾는 파일은 모두 공개되어 있다", () => {
  const { build, LATER } = require("./tools/build.js");
  assert.deepEqual(build({ write: false }), [], "node tools/build.js 를 다시 돌려야 한다");
  const open = read("server.js").match(/const PUBLIC_FILES = new Set\(\[(.*?)\]\)/)[1], ignore = read(".assetsignore").split(/\r?\n/);
  const wanted = [read("index.html"), read("pay.html"), read("about.html")].join("").matchAll(/"\.\/([\w-]+\.(?:js|css))/g);
  for (const file of new Set([...[...wanted].map((found) => found[1]), ...LATER])) {
    assert.ok(open.includes(`"/${file}"`), `server.js: ${file}`);
    assert.ok(ignore.includes(`!/${file}`), `.assetsignore: ${file}`);
  }
});

test("내 직업 그림은 비지 않는다", () => {
  assert.match(read("styles.css"), /\.phone-job-picture \{[^}]*assets\/job-civilian\.svg/);
  assert.match(read("assets/job-civilian.svg"), /^<svg /);
  assert.match(read("game.js"), /JOB_ART\.paint\?\.\(\$\("phoneJobPicture"\), me\.jobId\)/);
});

test("랭킹전에서는 어린이 화면을 켜지 않는다", () => {
  const source = /^function kidsPlaying\(\).*$/m.exec(read("kids.js"))[0];
  const playing = (mode, state) => Function("kidsMode", "state", `${source} return kidsPlaying();`)(() => mode, state);
  const game = { screen: "gameScreen", game: {} };
  assert.equal(playing(true, { ...game, room: { ranked: false } }), true);
  assert.equal(playing(true, { ...game, room: { ranked: true } }), false);
  assert.equal(playing(false, { ...game, room: { ranked: false } }), false);
  assert.equal(playing(true, { ...game, screen: "lobbyScreen", room: null }), false);
});
