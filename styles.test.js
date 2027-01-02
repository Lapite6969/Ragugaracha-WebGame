"use strict";

// 스타일, 배경 음악, 캐릭터 그림처럼 화면에서만 쓰는 자료가 서로 맞는지 본다.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8"), has = (name) => fs.existsSync(path.join(__dirname, name));
const STYLES = ["classic", "horror", "pink", "cyber", "dungeon", "pirate", "space", "dev"];
const STORY = require("./story-words.js"), BOOKS = require("./story-tales.js");
// 화면 파일은 브라우저 없이 읽을 수 있는 만큼만 따로 떼어 실행한다.
const box = vm.createContext({ console });
vm.runInContext(`${read("cast.js")}\n;globalThis.CAST ||= typeof CAST === "undefined" ? null : CAST;`, box);
const { CAST } = box;

// 보스는 그림 한 장으로 등장하고, 바로 대화가 이어진다.
test("보스가 모습을 드러내는 자리에는 그림 한 장과 이어지는 말이 있다", () => {
  let shown = 0;
  for (const style of STYLES) for (const hero of Object.keys(BOOKS[style])) for (const code of ["ko", "en", "ja"]) for (const beats of JSON.parse(read(`assets/story/${style}-${hero}-${code}.json`))) beats.forEach((beat, index) => {
    assert.notEqual(beat[0], "m", `${style} ${hero}: 없어진 무비`);
    if (beat[0] !== "b" || !beat[2]) return;
    shown += 1;
    assert.ok(STORY.WORLDS[style].boss[beat[1]], `${style} ${hero} ${beat[1]}: 보스 이름이 없음`);
    assert.ok(["s", "f"].includes(beats[index + 1]?.[0]), `${style} ${hero} ${beat[1]}: 이어지는 말이 없음`);
  });
  assert.ok(shown >= 3 * 6 * STYLES.length, `${shown}곳`);
});

test("보스와 안내역의 그림 파일이 모두 있다", () => {
  for (const style of STYLES) for (const name of ["guide", ...Object.keys(STORY.WORLDS[style].boss).filter((stage) => stage < 22)]) assert.ok(has(`assets/themes/${style}-${name}.svg`), `${style}-${name}`);
});

test("보스마다 기술 소리가 하나씩 있고 모두 다르며, 입은 보스의 소리는 나에게만 들린다", () => {
  const { BOSS_SOUNDS, BOSS_SOUND_TRIM } = Function(`const globalThis = {}; ${read("boss-sounds.js")}; return globalThis;`)(), made = BOSS_SOUNDS(new Proxy({}, { get: () => () => {} }));
  const bosses = Object.entries(STORY.ARTS).flatMap(([world, arts]) => Object.keys(arts).map((stage) => `${world}-${stage}`)).sort();
  assert.deepEqual(Object.keys(made).sort(), bosses);
  assert.deepEqual(Object.keys(BOSS_SOUND_TRIM).sort(), bosses);
  assert.equal(new Set(Object.values(made).map(String)).size, bosses.length);
  for (const trim of Object.values(BOSS_SOUND_TRIM)) assert.ok(trim > .1 && trim < 5);
  // 내가 능력을 썼을 때만 울리고, 이야기에서는 상대 보스의 소리만 난다.
  assert.match(read("game-fx.js"), /if \(usedSkill\) \{ if \(!playBossSfx\(wornBoss\(\)\)\) playSfx\("skill"\)/);
  assert.match(read("game.js"), /const wornBoss = \(\) => \(state\.room\?\.story \? ""/);
});

test("완성된 캐릭터 그림은 전신과 얼굴 파일이 모두 있고, 얼굴 자리가 그림 안에 있다", () => {
  for (const [id, art] of Object.entries(CAST.ART)) {
    assert.ok(has(`assets/cast/${id}.webp`), id);
    assert.ok(has(`assets/cast/face/${id}.webp`), `${id} 얼굴`);
    for (const mood of art.moods) assert.ok(has(`assets/cast/${id}-${mood}.webp`), `${id}-${mood}`);
    const [x, y, size] = art.face, [w, h] = art.size;
    assert.ok(x >= 0 && y >= 0 && x + size <= w && y + size <= h, `${id} 얼굴 자리`);
  }
});

test("스타일마다 주인공이 셋이고 이름이 겹치지 않는다", () => {
  const names = STYLES.flatMap((style) => { assert.equal(CAST.HEROES[style].length, 3); return CAST.HEROES[style].map((hero) => hero.name[0]); });
  // 이야기의 인물은 새 이웃까지 열한 명을 넘지 않고, 남자는 한 명이다. 주인공마다 이야기가 따로 있다.
  for (const style of STYLES) {
    assert.ok(CAST.CREW[style].length >= 3 && CAST.CREW[style].length <= 11, style);
    names.push(...CAST.CREW[style].map((person) => person.name[0]));
    for (const [hero, people] of Object.entries(CAST.ROUTES[style])) { assert.equal(people[0], hero); assert.equal(new Set(people).size, 3); assert.ok(people.every((id) => CAST.heroOf(style, id)), `${style} ${hero}`); }
    if (!BOOKS[style].all) assert.deepEqual(Object.keys(CAST.ROUTES[style]).sort(), Object.keys(BOOKS[style]).sort(), style);
    // 새 이야기에 나오는 사람은 모두 그림이 있다.
    if (!BOOKS[style].all) for (const id of new Set(Object.values(CAST.ROUTES[style]).flat())) assert.ok(CAST.ART[`${style}-${id}`], `${style}-${id}`);
  }
  assert.equal(new Set(names).size, names.length);
});

test("배경 음악은 스타일마다 두 곡에 어두운 곡과 보스의 곡 여섯이고 파일이 모두 있다", () => {
  const long = JSON.parse(`{${/LONG = Object\.freeze\(\{(.*?)\}\)/.exec(read("music.js"))[1]}}`);
  const dark = [.../"([\w-]+-dark)": "/g[Symbol.matchAll](/DARK_SONGS = Object\.freeze\(\{([\s\S]*?)\}\)/.exec(read("music.js"))[1])].map((found) => found[1]);
  assert.deepEqual(Object.keys(long).sort(), STYLES.flatMap((style) => [style, `${style}-boss`, ...[4, 8, 12, 14, 18, 20].map((stage) => `${style}-${stage}`)]).concat("classic-26", "pink-27", "classic-27", "horror-27", dark).sort());
  assert.ok(STYLES.every((style) => dark.includes(`${style}-dark`)));
  // 다른 이야기의 주인공이 쫓아오는 싸움(24번)이 있는 테마에는 그 사람의 곡이 하나 있다.
  for (const style of STYLES) if (Object.keys(CAST.ROUTES[style]).some((hero) => has(`assets/story/${style}-${hero}-ko.json`) && read(`assets/story/${style}-${hero}-ko.json`).includes('["f",24]'))) assert.equal(dark.filter((id) => id.startsWith(`${style}-`) && id.split("-").length === 3).length, 1, style);
  // 그 곡들은 상점에서 24번 보스의 곡으로 미리 들을 수 있다.
  for (const id of dark) if (id.split("-").length === 3) assert.ok(has(`assets/music/hear/${id.split("-")[0]}-24.mp3`), id);
  // 이야기의 어두운 곡은 정해진 규칙이 아니라 이야기마다 다른 장면에서 나온다. 첫 편과 마지막 편에는 나오지 않는다.
  const heavy = Function(`return {${/DARK_PARTS = Object\.freeze\(\{([\s\S]*?)\n  \}\)/.exec(read("music.js").replace(/\r/g, ""))[1]}}`)();
  for (const style of STYLES) for (const hero of Object.keys(CAST.ROUTES[style])) if (has(`assets/story/${style}-${hero}-ko.json`)) {
    const count = JSON.parse(read(`assets/story/${style}-${hero}-ko.json`)).length;
    assert.ok(heavy[`${style}-${hero}`]?.length && heavy[`${style}-${hero}`].every((part) => part > 1 && part < count), `${style}-${hero}`);
  }
  // 주인공의 곡은 그 테마의 인물에게만 있다.
  for (const [style, hero] of dark.map((id) => id.split("-")).filter((parts) => parts.length === 3)) assert.ok(CAST.heroOf(style, hero), hero);
  for (const name of Object.keys(long)) assert.ok(has(`assets/music/${name}.mp3`), name);
  // 상점의 30초 미리듣기 파일. 곡을 바꾸면 이 파일도 다시 만든다.
  for (const name of Object.keys(long).filter((id) => /-\d+$/.test(id))) assert.ok(has(`assets/music/hear/${name}.mp3`), `hear/${name}`);
});

test("모든 직업에 도감 그림과 능력 효과가 있다", () => {
  const art = read("job-art.js"), jobs = [.../^  (\w+): "/gm[Symbol.matchAll](/const JOBS = Object\.freeze\(\{([\s\S]*?)\}\);/.exec(read("online-multiplayer.js"))[1])].map((found) => found[1]);
  assert.ok(jobs.length >= 32);
  const [looks, effects] = [/const LOOKS = \{([\s\S]*?)\n  \};/, /const EFFECTS = \{([\s\S]*?)\n  \};/].map((part) => part.exec(art.replace(/\r/g, ""))[1]);
  for (const job of jobs) { assert.match(looks, new RegExp(`^    ${job}: \\{`, "m"), `${job} 그림`); assert.match(effects, new RegExp(`^    ${job}: \\{`, "m"), `${job} 효과`); }
});

// 실전이 열린 뒤에도 안내 카드가 남으면 게임을 누를 수 없다(2026-12-30에 실제로 있었던 일).
test("스토리 실전이 열리면 안내 카드를 닫고, 거절당하면 다시 누를 수 있다", () => {
  const code = fs.readFileSync(path.join(__dirname, "story-mode.js"), "utf8").replace(/\r\n/g, "\n");
  const opened = code.slice(code.indexOf('addEventListener("screenchange"')).split("\n});")[0];
  assert.match(opened, /gameScreen/);
  assert.match(opened, /hideStoryCard\(\)/);
  assert.match(opened, /closeScene\(\)/);
  const refused = code.slice(code.indexOf('addEventListener("online:error"')).split("\n});")[0];
  assert.match(refused, /story\.fighting = false/);
});
