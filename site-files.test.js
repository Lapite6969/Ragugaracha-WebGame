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

// 휴대폰에서는 토스페이먼츠 파일을 결제 화면 안에서 바로 부르고, 컴퓨터에서는 포트원 창 안에서 연다. 하나라도 빠지면 결제창이 뜨지 않는다.
test("결제 화면의 보안 규칙이 결제사를 막지 않고, 다른 화면에는 열어 두지 않는다", () => {
  const { securityHeaders } = require("./security-headers.js");
  const rules = (page) => Object.fromEntries(securityHeaders([], page)["Content-Security-Policy"].split(";").map((rule) => rule.trim().split(" ")).map(([name, ...hosts]) => [name, hosts]));
  const pay = rules("/pay.html"), home = rules("/index.html");
  for (const host of ["https://cdn.portone.io", "https://js.tosspayments.com"]) assert.ok(pay["script-src"].includes(host), host);
  for (const name of ["frame-src", "connect-src", "form-action"]) for (const host of ["https://checkout-service.prod.iamport.co", "https://*.tosspayments.com"]) assert.ok(pay[name].includes(host), `${name} ${host}`);
  assert.ok(!Object.values(home).flat().some((host) => /tosspayments|kcp/.test(host)));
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

// 컷씬 표에 적은 장면은 컴퓨터용과 휴대전화용 그림이 모두 있고, 실제 이야기에 나와야 한다.
test("컷씬마다 그림이 있고 이야기에서 쓰인다", () => {
  const body = read("story-cuts.js").match(/const CUTS = Object\.freeze\((\{[\s\S]*?\n\})\);/)[1], CUTS = Function(`return ${body}`)(), folder = path.join(__dirname, "assets/cut"), wanted = new Set(), used = new Set();
  for (const file of fs.readdirSync(path.join(__dirname, "assets/story")).filter((name) => name.endsWith("-ko.json"))) for (const beat of JSON.parse(read(`assets/story/${file}`)).flat()) if ((beat[0] === "b" && beat[2]) || (beat[0] === "c" && beat[1])) used.add(`${file.split("-")[0]}-${beat[1]}`);
  for (const [name, { shots }] of Object.entries(CUTS)) {
    assert(used.has(name), `${name} 이야기에 없음`);
    for (const file of shots.length > 1 ? shots.map((shot, index) => `${name}-${shot[6] || index + 1}`) : [name]) for (const size of ["", "m/"]) { assert(fs.statSync(path.join(folder, size, `${file}.webp`)).size > 20_000, size + file); wanted.add(`${size}${file}.webp`); }
  }
  for (const size of ["", "m/"]) if (fs.existsSync(path.join(folder, size))) for (const file of fs.readdirSync(path.join(folder, size)).filter((name) => name.endsWith(".webp"))) assert(wanted.has(size + file), `${size}${file} 쓰이지 않음`);
});
