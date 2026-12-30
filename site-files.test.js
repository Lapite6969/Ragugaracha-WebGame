"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");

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

test("어린이 모드는 남아 있지 않다", () => {
  for (const file of ["index.html", "game.js", "progress-ui.js", "tutorial.js", "server.js", ".assetsignore"]) assert.doesNotMatch(read(file), /kids/i, file);
});
