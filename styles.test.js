"use strict";

// 스타일, 스토리 무비, 배경 음악, 캐릭터 그림처럼 화면에서만 쓰는 자료가 서로 맞는지 본다.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8"), has = (name) => fs.existsSync(path.join(__dirname, name));
const STYLES = ["classic", "horror", "pink", "cyber", "dungeon", "pirate", "space", "dev"];
const STORY = require("./story-words.js"), MOVIES = require("./movie-words.js"), BOOKS = require("./story-tales.js"), FILM = require("./film.js");
// 새 이야기로 바뀐 스타일은 film.js 의 무비를, 아직 옛 이야기인 스타일은 movie.js 의 무비를 쓴다.
const OLD = STYLES.filter((style) => BOOKS[style].all);
// 화면 파일은 브라우저 없이 읽을 수 있는 만큼만 따로 떼어 실행한다.
const box = vm.createContext({ console });
vm.runInContext(`${read("cast.js")}\n;globalThis.CAST ||= typeof CAST === "undefined" ? null : CAST;`, box);
vm.runInContext(read("movie.js"), box);
const { CAST, MOVIE_SET } = box;

test("한 스타일의 무비에서는 같은 장면이 두 번 나오지 않는다", () => {
  for (const style of OLD) {
    const seen = new Map(), add = (episode, rows) => { for (const [, scene] of rows) { assert.ok(!seen.has(scene), `${style} ${episode}: ${scene} 은 ${seen.get(scene)} 에 이미 나옴`); seen.set(scene, episode); } };
    for (const number of Object.keys(MOVIE_SET.SCRIPT).filter((key) => /^\d+$/.test(key))) add(`${number}편`, MOVIE_SET.rowsOf(number, style, Number(number)));
    for (const stage of MOVIE_SET.STAGES) add(`${stage}편 심판`, MOVIE_SET.rowsOf("judge", style, stage));
  }
});

test("무비는 스타일마다 열 편이고, 모든 줄에 세 언어와 화면이 있다", () => {
  assert.deepEqual(Object.keys(MOVIES).sort(), [...STYLES].sort());
  for (const style of OLD) {
    assert.equal(MOVIES[style].title.split("|").length, 3);
    assert.deepEqual(Object.keys(MOVIES[style]).filter((key) => /^\d+$/.test(key)).map(Number), Object.keys(MOVIE_SET.SCRIPT).filter((key) => /^\d+$/.test(key)).map(Number));
    assert.equal(MOVIES[style].judge.split("|").length, 3);
    assert.ok([4, 8, 14, 16, 18, 20].flatMap((stage) => MOVIE_SET.planOf("judge", [["n"], ["n"], ["b"]], style, stage)).every((shot) => typeof shot.act === "function"));
    for (const [number, lines] of Object.entries(MOVIES[style])) {
      if (!/^\d+$/.test(number)) continue;
      const shots = MOVIE_SET.planOf(Number(number), lines, style);
      // 대사보다 움직이는 장면이 더 많다. 맺음 장면(21)만 예외다.
      if (Number(number) !== 21) assert.ok(shots.length > lines.length, `${style} ${number}`);
      for (const shot of shots) assert.ok(shot.mood in MOVIE_SET.MOODS && shot.secs > 0 && typeof shot.act === "function", `${style} ${number}`);
      lines.forEach(([who, text], index) => {
        assert.match(who, /^[nghfab]$/);
        assert.equal(text.split("|").length, 3, `${style} ${number}: ${text}`);
        assert.ok(text.split("|").every((part) => part.trim()));
        const own = shots.filter((shot) => shot.line === index);
        assert.ok(own.length, `${style} ${number}-${index}: 화면이 없음`);
        // 말하는 사람은 화면에 있어야 한다. 해설만 예외다.
        if (who !== "n") assert.ok(own.some((shot) => shot.cast.includes(who)), `${style} ${number}-${index}: ${who} 가 화면에 없음`);
        if (who === "b" && Number(number) !== 21) assert.ok(STORY.WORLDS[style].boss[number], `${style} ${number}: 보스 이름이 없음`);
      });
    }
    assert.ok(MOVIE_SET.LOOKS[style].dust.every((kind) => MOVIE_SET.DUST[kind]));
  }
});

test("새 무비는 모든 원화가 있고, 대사가 차례대로 하나씩 모두 나온다", () => {
  assert.deepEqual(JSON.parse(/FILMED = (\[.*?\])/.exec(read("story-mode.js"))[1]), Object.keys(FILM.FILMS));
  for (const [style, films] of Object.entries(FILM.FILMS)) for (const [number, cuts] of Object.entries(films)) {
    for (const name of new Set(cuts.flatMap((cut) => [cut.p].flat()))) assert.ok(has(FILM.urlOf(style, number, name)), `${style} ${number} ${name}`);
    assert.deepEqual(cuts.filter((cut) => cut.line !== undefined).map((cut) => cut.line), MOVIES[style][number].map((_, index) => index), `${style} ${number}`);
    for (const row of MOVIES[style][number]) assert.ok(/^[nghfab]$/.test(row[0]) && row[1].split("|").length === 3);
    for (const cut of cuts) { assert.ok(cut.t > 0 && (cut.air || []).every((name) => FILM.AIR[name]) && (!cut.ease || FILM.EASE[cut.ease]), `${style} ${number}`); }
  }
});

test("보스와 안내역의 그림 파일이 모두 있다", () => {
  for (const style of STYLES) for (const name of ["guide", ...Object.keys(STORY.WORLDS[style].boss).filter((stage) => stage < 22)]) assert.ok(has(`assets/themes/${style}-${name}.svg`), `${style}-${name}`);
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
  // 이야기의 인물은 새 이웃까지 여덟 명을 넘지 않고, 남자는 한 명이다. 주인공마다 이야기가 따로 있다.
  for (const style of STYLES) {
    assert.ok(CAST.CREW[style].length >= 3 && CAST.CREW[style].length <= 8, style);
    names.push(...CAST.CREW[style].map((person) => person.name[0]));
    for (const [hero, people] of Object.entries(CAST.ROUTES[style])) { assert.equal(people[0], hero); assert.equal(new Set(people).size, 3); assert.ok(people.every((id) => CAST.heroOf(style, id)), `${style} ${hero}`); }
    if (!BOOKS[style].all) assert.deepEqual(Object.keys(CAST.ROUTES[style]).sort(), Object.keys(BOOKS[style]).sort(), style);
    // 새 이야기에 나오는 사람은 모두 그림이 있다.
    if (!BOOKS[style].all) for (const id of new Set(Object.values(CAST.ROUTES[style]).flat())) assert.ok(CAST.ART[`${style}-${id}`], `${style}-${id}`);
  }
  assert.equal(new Set(names).size, names.length);
});

test("배경 음악은 스타일마다 네 곡에 어두운 곡과 보스의 곡 여섯이고 파일이 모두 있다", () => {
  const long = JSON.parse(`{${/LONG = Object\.freeze\(\{(.*?)\}\)/.exec(read("music.js"))[1]}}`);
  const dark = [.../"([\w-]+-dark)": "/g[Symbol.matchAll](/DARK_SONGS = Object\.freeze\(\{([\s\S]*?)\}\)/.exec(read("music.js"))[1])].map((found) => found[1]);
  assert.deepEqual(Object.keys(long).sort(), STYLES.flatMap((style) => [style, `${style}-love`, `${style}-act`, `${style}-boss`, ...[4, 8, 12, 14, 18, 20].map((stage) => `${style}-${stage}`)]).concat("classic-26", dark).sort());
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
