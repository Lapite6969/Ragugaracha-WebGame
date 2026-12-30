"use strict";

// 스토리 모드: 스타일마다 다른 이야기 20편. 홀수 편에서 배우고, 바로 다음 짝수 편의 실전에서 써 본다.
// 대화는 서 있는 인물, 아래 대사창, 선택지로 이루어진다. 선택지는 게임에서 이기는 데 필요한 생각만 묻는다.
// 규칙과 이름은 story-words.js, 이어지는 이야기는 story-tales.js, 그림은 cast.js, 배우는 문제는 tutorial.js 를 쓴다. 글과 꾸밈 파일은 처음 열 때만 받는다.

const story = { movie: false, world: "", stage: 0, picked: 0, trying: "", scene: null, auto: false, fighting: false, queued: 0 };
let storyReady = null;
function loadStory() {
  storyReady ||= Promise.all([
    ...["story-words.js", "story-tales.js", "first-case.js"].map((name) => new Promise((done, fail) => { document.head.append(Object.assign(document.createElement("script"), { src: fileUrl(name), onload: done, onerror: fail })); })),
    new Promise((done, fail) => { const sheet = Object.assign(document.createElement("link"), { rel: "stylesheet", href: fileUrl("story.css"), onload: done, onerror: fail }); document.head.append(sheet); }),
  ]).catch((error) => { storyReady = null; throw error; });
  return storyReady;
}

/* ---------- 무비 ---------- */

let movieReady = null;
function loadMovie() {
  const add = (name) => new Promise((done, fail) => { document.head.append(Object.assign(document.createElement("script"), { src: fileUrl(name), onload: done, onerror: fail })); });
  movieReady ||= Promise.all([globalThis.MOVIE_SET || add("movie.js"), globalThis.MOVIE_WORDS || add("movie-words.js")]).catch((error) => { movieReady = null; throw error; });
  return movieReady;
}
// 21 은 20편을 이긴 다음에 나오는 맺음 장면이다.
const MOVIE_STAGES = new Set([1, 4, 8, 11, 12, 14, 16, 18, 20, 21]);
const LETTER_SECONDS = { ko: 0.085, en: 0.05, ja: 0.095 };
const wait = (time) => new Promise((done) => setTimeout(done, time));
// 끝까지 보았으면 true, 건너뛰었거나 보여 줄 수 없으면 false
// 벌하지 않고 보내 주는 보스: 친구의 언니인 미라, 그리고 함선의 또 다른 목소리였던 제로
const MERCY = { pirate: 14, space: 20 };
// judge: 보스를 투표로 내보낸 뒤의 심판 장면. { name: 보스였던 사람, text: 정체를 밝히는 말 }
async function playMovie(number, judge = null) {
  if (!MOVIE_STAGES.has(number) || story.movie) return false;
  story.movie = true;
  try {
    await Promise.race([loadMovie(), wait(6_000).then(() => { throw new Error("늦음"); })]);
    const world = story.world, lines = judge ? [["n", MOVIE_WORDS[world].judge], ["n", judge.text], ["b", storyBoss(number)[2]]] : MOVIE_WORDS[world]?.[number], hero = storyHero(), { hearts } = storyOwn(world);
    if (!lines) return false;
    const say = (text) => STORY.at(text, LANG.code), name = (person) => person.name[storyLang()], boss = storyBoss(number)?.[0] || "", guide = storyTale().guide;
    // 둘만의 장면에는 더 친해진 친구가, 다른 장면에는 이야기에서 늘 곁에 있던 친구가 나온다.
    const [friend, other] = [11, 18, 21].includes(number) ? storyFriends().sort((one, two) => (hearts[two.id] || 0) - (hearts[one.id] || 0)) : [storyMate(), storyFriends().find((person) => person !== storyMate())];
    await Promise.race([Promise.all([hero, friend, other].map((person) => CAST.live(world, person)).filter(Boolean).map((art) => LIVE.picture(art.url).catch(() => {}))), wait(2_500)]);
    document.body.classList.add("movie-on");
    MUSIC.setScene([11, 21].includes(number) ? `${world}-love` : number === 1 || number === 14 ? world : `${world}-act`);
    const ids = { h: hero.id, f: friend.id, a: other.id };
    return await MOVIE_SET.play({
      world, number: judge ? (MERCY[world] === number ? "mercy" : "judge") : number, stage: number, lines, still: FX.still, label: LANG.t("스토리 무비"), skip: LANG.t("건너뛰기"),
      title: number === 1 ? say(MOVIE_WORDS[world].title) : "", end: number === 21 ? ["끝", "The End", "おわり"][storyLang()] : "",
      people: { h: hero, f: friend, a: other, s: judge && (CAST.byName(judge.name, world) || CAST.extra(judge.name, world)) }, pictures: { b: boss && storyPicture(number), g: number === 20 && storyPicture("guide") },
      names: { h: name(hero), f: name(friend), a: name(other), b: say(boss), g: say(guide) },
      text: ([who, text]) => petTalk(ids[who], storyText(text)), say, lang: storyLang(),
      long: ([, text]) => Math.max(2, 1 + say(text).length * LETTER_SECONDS[LANG.code]),
      sound: (kind) => playSfx(kind),
    });
  } catch { return false; } finally {
    story.movie = false;
    document.body.classList.remove("movie-on");
    MUSIC.setScene("");
  }
}

/* ---------- 저장 ---------- */

function storySaves() { try { const saved = JSON.parse(storeRead("blockout_story", "{}")); return saved && typeof saved === "object" ? saved : {}; } catch { return {}; } }
function storyOwn(world = uiStyle()) {
  const own = storySaves()[world] || {};
  return { hero: CAST.heroOf(world, own.hero) ? own.hero : "", done: Array.isArray(own.done) ? own.done : [], hearts: own.hearts && typeof own.hearts === "object" ? own.hearts : {} };
}
function storyKeep(change, world = uiStyle()) {
  const all = storySaves();
  all[world] = { ...storyOwn(world), ...change };
  storeWrite("blockout_story", JSON.stringify(all));
}
function storyFinish(number) {
  const { done } = storyOwn(story.world);
  countStep("story_clear", { number });
  if (!done.includes(number)) storyKeep({ done: [...done, number] }, story.world);
}
// 다른 스타일에서 이미 끝낸 편은 배운 것이므로 여기서도 바로 열 수 있다.
function storyOpen(number) {
  return number === 1 || storyOwn().done.includes(number - 1) || Object.values(storySaves()).some((own) => Array.isArray(own?.done) && own.done.includes(number));
}

/* ---------- 등장인물 ---------- */

const storyLang = () => Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code));
const storyHero = (world = story.world || uiStyle()) => CAST.heroOf(world, storyOwn(world).hero) || CAST.HEROES[world][0];
// 주인공이 아닌 두 사람. 앞사람이 먼저 말을 걸고(혼자 들어오는 실전에도 이 사람이 온다) 뒷사람이 질문한다.
function storyFriends(world = story.world || uiStyle()) {
  const hero = storyHero(world), first = hero.type === "kind" ? "bold" : "kind";
  return CAST.HEROES[world].filter((person) => person !== hero).sort((one) => one.type === first ? -1 : 1);
}
// 배우는 동안 곁에서 말해 주는 친구. 반말을 하는 사람으로 정해 말투가 바뀌지 않게 한다.
const storyMate = (world) => storyFriends(world).find((person) => person.type !== "kind");
const storyStage = (number) => STORY.STAGES[number - 1];
const storyTale = () => STORY.WORLDS[story.world];
const storyBoss = (number) => storyTale().boss[number];
const storyPicture = (name, small = false) => CAST.boss(story.world, name, small);
const STORY_TIERS = { bronze: "브론즈", silver: "실버", gold: "골드", platinum: "플래티넘", diamond: "다이아", master: "마스터" };

/* ---------- 이야기 지도와 주인공 고르기 ---------- */

async function openStoryMode() {
  if (kidsMode()) { openTutorialPicker(); return; }
  try { await loadStory(); } catch { openTutorialPicker(); return; }
  story.world = uiStyle();
  story.fighting = false;
  story.queued = 0;
  if (state.tutorialMode) stopTutorialRun();
  closeScene();
  closeGameActionPicker();
  const next = STORY.STAGES.find((stage) => !storyOwn().done.includes(stage.n) && storyOpen(stage.n));
  story.picked = story.stage && storyOpen(story.stage) ? story.stage : next?.n || 20;
  story.stage = 0;
  story.trying = storyOwn().hero ? "" : CAST.HEROES[story.world][0].id;
  showScreen("storyScreen");
  renderStory();
  void loadMovie().catch(() => {});
}
function closeStoryMode() {
  showScreen("homeScreen");
  $("tutorialButton").focus();
}
function renderStory() {
  if (story.world !== uiStyle()) { void openStoryMode(); return; }
  $("storyScreen").classList.toggle("is-casting", Boolean(story.trying));
  $("storyBody").innerHTML = story.trying ? storyCastingMarkup() : storyMapMarkup();
}
function storyCastingMarkup() {
  return `<h2 class="story-ask">주인공을 골라 주세요</h2><p class="story-note">고르지 않은 두 사람은 친구가 되어 함께합니다. 나중에 바꿀 수 있어요.</p>
    <div class="story-heroes">${CAST.HEROES[story.world].map((hero) => {
    const on = hero.id === story.trying;
    return `<button type="button" class="story-hero${on ? " is-on" : ""}" data-story-hero="${hero.id}" aria-pressed="${on}"><span class="story-hero-art">${CAST.draw(hero, { mood: on ? "happy" : "normal", world: story.world })}</span><b data-raw>${esc(hero.full[storyLang()])}</b><small data-raw>${esc(STORY.at(STORY.TYPES[hero.type], LANG.code))}</small></button>`;
  }).join("")}</div>
    <p class="story-hello" data-raw aria-live="polite">“${storyText(STORY.HELLO[story.trying])}”</p>
    <div class="story-actions">${storyOwn().hero ? '<button type="button" class="secondary-button" data-story-go="map">그대로 두기</button>' : ""}<button type="button" class="primary-button" data-story-go="cast">이 주인공으로 시작</button></div>`;
}
const storyKind = (stage) => stage.boss ? "보스전" : stage.fight ? "실전" : "배움";
function storyMapMarkup() {
  const { done, hearts } = storyOwn(), hero = storyHero(), stage = storyStage(story.picked), open = storyOpen(stage.n);
  const tiles = STORY.STAGES.map((item) => {
    const kind = item.boss ? "boss" : item.fight ? "fight" : "learn", state = done.includes(item.n) ? "done" : storyOpen(item.n) ? "open" : "locked";
    return `<button type="button" class="story-tile is-${kind} is-${state}${item.n === stage.n ? " is-on" : ""}" data-story-stage="${item.n}" aria-label="${item.n}편 ${storyKind(item)}${state === "done" ? " 완료" : state === "locked" ? " 잠김" : ""}"${item.n === stage.n ? ' aria-current="true"' : ""}><b>${item.n}</b>${item.tier ? tierImage(item.tier) : '<i class="story-book" aria-hidden="true"></i>'}${state === "done" ? '<em aria-hidden="true">✓</em>' : ""}</button>`;
  }).join("");
  const friends = storyFriends().map((friend) => `<li><img src="${CAST.portrait(friend.name[0], story.world)}" alt="" width="40" height="40" /><b data-raw>${esc(friend.name[storyLang()])}</b><span aria-label="친한 정도 ${hearts[friend.id] || 0}">♥ ${hearts[friend.id] || 0}</span></li>`).join("");
  const boss = stage.boss ? `<img class="story-boss-face" src="${storyPicture(stage.n, true)}" alt="" width="72" height="72" />` : "";
  return `<aside class="story-me"><div class="story-me-art">${CAST.draw(hero, { mood: "normal", world: story.world })}</div><div class="story-me-name"><b data-raw>${esc(hero.name[storyLang()])}</b><button type="button" class="secondary-button" data-story-go="casting">주인공 바꾸기</button></div><ul class="story-friends">${friends}</ul></aside>
    <section class="story-road"><p class="story-count"><b>${done.length}</b> / 20편</p><div class="story-tiles">${tiles}</div>
      <article class="story-pick">${boss}<div><small>${stage.n}편 · ${storyKind(stage)}${stage.tier ? ` · 상대 실력 ${STORY_TIERS[stage.tier]}` : ""}</small><h2 data-raw>${stage.boss ? storyText(storyBoss(stage.n)[0]) : storyText(stage.title)}</h2><p data-raw>${storyText(stage.goal || stage.title)}</p></div>
      ${done.includes(stage.n) && MOVIE_STAGES.has(stage.n) ? '<button type="button" class="secondary-button" data-story-go="movie">무비 보기</button>' : ""}<button type="button" class="primary-button" data-story-go="play"${open ? "" : " disabled"}>${open ? done.includes(stage.n) ? "다시 하기" : "시작하기" : `${stage.n - 1}편을 먼저 해 주세요`}</button></article></section>`;
}
function storyClick(event) {
  const hero = event.target.closest("[data-story-hero]"), stage = event.target.closest("[data-story-stage]"), go = event.target.closest("[data-story-go]")?.dataset.storyGo;
  if (hero) { story.trying = hero.dataset.storyHero; playSfx("click"); renderStory(); $("storyBody").querySelector(".story-hero.is-on")?.focus(); }
  else if (stage) { story.picked = Number(stage.dataset.storyStage); renderStory(); $("storyBody").querySelector(".story-tile.is-on")?.focus(); }
  else if (go === "casting") { story.trying = storyHero().id; renderStory(); }
  else if (go === "map") { story.trying = ""; renderStory(); }
  else if (go === "cast") {
    // 처음이면 지도를 거치지 않고 바로 1편이 시작된다.
    const { hero: before, done } = storyOwn();
    storyKeep({ hero: story.trying });
    story.trying = "";
    playSfx("turn");
    renderStory();
    if (!before && !done.length) void playStory(1);
  }
  else if (go === "play") void playStory(story.picked);
  else if (go === "movie") void playMovie(story.picked).then((seen) => { if (seen && story.picked === 20) return playMovie(21); });
}

/* ---------- 배우기의 진행 방식: 세계마다 채워지는 것이 다르다 ---------- */

const WAY_STICKERS = ["M20 34C6 25 4 14 11 9q6-3 9 4q3-7 9-4c7 5 5 16-9 25z", "M20 18c7 0 11 6 10 11s-5 5-10 5s-9 0-10-5s3-11 10-11zM8 15a4 5 0 1 1 .1 0zM16 10a4 5 0 1 1 .1 0zM24 10a4 5 0 1 1 .1 0zM32 15a4 5 0 1 1 .1 0z", "M20 4l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z", "M20 36C9 30 6 20 9 13q11-5 22 0c3 7 0 17-11 23zM20 12l-7-6 6 1 1-5 1 5 6-1z", "M20 20L6 11v18zM20 20l14-9v18zM16 16h8v8h-8z"];
const WAY_RUNES = ["M20 9v22M20 14l8-5M20 21l8-5", "M14 31V10l12 8-12 6", "M13 10l14 20M27 10L13 30", "M20 9l8 11-8 11-8-11z", "M13 31V11l7 7 7-7v20"];
const WAY_ART = {
  classic: () => `<path d="M6 5h28v30H6z" fill="#fff" stroke="#26384c" stroke-width="2"/><path d="M11 12h18M11 28h18" stroke="#b9c6d6" stroke-width="2"/><path class="way-lit" d="M10 20l8 8L31 10" fill="none" stroke="#d3222a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  horror: () => `<path d="M13 39V21q7-3 14 0v18z" fill="#d9cbab"/><path d="M13 22q2 7 4 1q2 9 4 0q3 5 6-1v-1q-7-3-14 0z" fill="#f2e7cc"/><path d="M20 20v-5" stroke="#241a14" stroke-width="2"/><path class="way-lit way-flame" d="M20 1q8 8 5 14a5.500 5.500 0 0 1-10 0q-2-5 5-14z" fill="#ff9a2e"/><path class="way-lit way-flame" d="M20 8q4 4 2 8a2.500 2.500 0 0 1-4 0q-1-3 2-8z" fill="#fff1b8"/>`,
  pink: (index) => `<circle cx="20" cy="20" r="17" fill="none" stroke="#ff9cc6" stroke-width="2.500" stroke-dasharray="4 4"/><g class="way-lit"><path d="${WAY_STICKERS[index % 5]}" fill="#fff" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="${WAY_STICKERS[index % 5]}" fill="${["#ff3d8b", "#a35bff", "#ffc21f", "#f2385a", "#28b7e8"][index % 5]}" fill-rule="nonzero"/></g>`,
  cyber: () => `<path d="M20 3l15 8.500v17L20 37 5 28.500v-17z" fill="rgba(255,60,170,.16)" stroke="#ff4fb4" stroke-width="2"/><path class="way-dark" d="M14 19v-4a6 6 0 0 1 12 0v4M12 19h16v11H12z" fill="none" stroke="#ff8fd0" stroke-width="2.500"/><g class="way-lit"><path d="M20 3l15 8.500v17L20 37 5 28.500v-17z" fill="#22e6ff"/><path d="M13 20l6 6 9-12" fill="none" stroke="#06121f" stroke-width="4"/></g>`,
  dungeon: (index) => `<path d="M8 4h24l5 8v18l-6 7H9l-6-7V12z" fill="#4a4238" stroke="#1b1510" stroke-width="2"/><path d="${WAY_RUNES[index % 5]}" fill="none" stroke="#7d7060" stroke-width="3" stroke-linecap="round"/><path class="way-lit" d="${WAY_RUNES[index % 5]}" fill="none" stroke="#ffd36a" stroke-width="4" stroke-linecap="round"/>`,
  pirate: (index, total) => index === total - 1 ? `<path d="M3 34q17-12 34 0z" fill="#e8cf94"/><path d="M10 27V18q10-8 20 0v9z" fill="#8a4f22" stroke="#3f220c" stroke-width="2"/><path d="M10 21h20" stroke="#e7b93f" stroke-width="3"/><path class="way-lit" d="M12 18q8-14 16 0l-3-1-2 3-3-4-3 4-2-3z" fill="#ffd84a"/>` : `<path d="M3 34q17-14 34 0z" fill="#e8cf94"/><path d="M8 32q12-9 24 0z" fill="#5f9f4c"/><path d="M18 28q1-9 4-14" fill="none" stroke="#7a4f25" stroke-width="3"/><path d="M22 14q-9-6-13 1q7-3 13-1zM22 14q7-8 13-2q-7-1-13 2zM22 14q6 3 7 9q-6-4-7-9z" fill="#3f8a45"/><path class="way-lit" d="M10 30V13l9 4-9 4" fill="#e2342c" stroke="#5c130e" stroke-width="2"/>`,
  space: (index, total) => `<rect x="4" y="4" width="32" height="32" rx="7" fill="#0c1a33" stroke="#4f7fb8" stroke-width="2"/><text class="way-dark" x="20" y="28" text-anchor="middle" font-size="22" font-weight="700" fill="#8fc4ff">${total - index}</text><g class="way-lit"><rect x="4" y="4" width="32" height="32" rx="7" fill="#39e08a"/><path d="M11 21l7 7 12-15" fill="none" stroke="#04211a" stroke-width="4.500"/></g>`,
  dev: () => `<text class="way-dark" x="20" y="27" text-anchor="middle" font-size="21" font-weight="700" fill="#5f8f72">[ ]</text><text class="way-lit" x="20" y="27" text-anchor="middle" font-size="21" font-weight="700" fill="#5dff9b">[✓]</text>`,
};
const WAY_RIDE = `<i class="way-ride"><svg viewBox="0 0 48 40"><path d="M5 27h38l-7 10H12z" fill="#7a4621" stroke="#2f1a0b" stroke-width="2"/><path d="M24 27V4" stroke="#4a2d13" stroke-width="3"/><path d="M26 6q14 4 13 18H26zM22 10q-11 4-12 14h12z" fill="#fff4d8" stroke="#8a7348" stroke-width="1.500"/></svg></i>`;
const wayMark = (index, total) => `<svg viewBox="0 0 40 40" aria-hidden="true">${WAY_ART[uiStyle()](index, total)}</svg>`;
// 처음 한 번만 그리고 그다음부터는 채워진 자리만 바꿔서, 배가 다음 섬으로 옮겨 가는 것처럼 이어져 보이게 한다.
function drawWay(track, total, filled) {
  const style = uiStyle(), way = STORY.WAYS[style], key = `${style}-${total}-${LANG.code}`;
  if (track.dataset.way !== key) {
    track.dataset.way = key;
    track.innerHTML = `<b data-raw>${storyText(way.name)}</b><ol>${style === "pirate" ? WAY_RIDE : ""}${Array.from({ length: total }, (_, index) => `<li>${wayMark(index, total)}</li>`).join("")}</ol><span data-raw></span>`;
  }
  track.querySelectorAll("li").forEach((mark, index) => { mark.classList.toggle("on", index < filled); mark.classList.toggle("now", index === filled); });
  track.style.setProperty("--at", String(filled / total));
  track.lastElementChild.textContent = STORY.at(way.count, LANG.code).replace("{n}", filled).replace("{t}", total).replace("{p}", Math.round(filled / total * 100));
}
/* ---------- 시설 ---------- */

const PLACE_NAMES = { power: "[전력 관리소]|[power station]|[電力管理所]", water: "[상수도 관리소]|[water works]|[水道管理所]", garage: "[정비소]|[garage]|[整備所]", restaurant: "[식당]|[restaurant]|[食堂]", church: "[교회]|[church]|[教会]" };
function placeCard(id) {
  const style = uiStyle(), sign = { power: "M27 4L11 27h10l-4 17 19-25H25z", water: "M24 5q14 18 14 26a14 13 0 0 1-28 0q0-8 14-26z", garage: "M31 6a10 10 0 0 0-9 14L7 35l6 6 15-15a10 10 0 0 0 13-12l-6 6-6-2-2-6 6-6q-1 0-2 0z", restaurant: "M5 22h38q0 14-11 18v3H16v-3Q5 36 5 22zM15 5q5 5 0 12M24 5q5 5 0 12M33 5q5 5 0 12", church: "M20 5h8v9h9v8h-9v21h-8V22h-9v-8h9z" }[id];
  const art = WORLD.ride() ? `<svg viewBox="${WORLD_THINGS.indexOf(id) * 48} 0 48 48" aria-hidden="true"><image href="./assets/themes/${style}-things.svg" width="336" height="48"/></svg>` : `<svg class="is-plain is-${id}" viewBox="0 0 48 48" aria-hidden="true"><path d="${sign}"/></svg>`;
  return `<figure class="place-card">${art}<figcaption data-raw>${storyText(PLACE_NAMES[id])}</figcaption></figure>`;
}

/* ---------- 한 편의 흐름: 대화 → 배우기나 실전 → 대화 ---------- */

async function playStory(number) {
  if (!storyOpen(number) || story.movie) return;
  story.world = uiStyle();
  story.stage = story.picked = number;
  if (number === 1) { countStep("story_start", { number }); playOpening(); return; }
  countStep("story_start", { number });
  const stage = storyStage(number), [, asker] = storyFriends(), learns = stage.lessons || [];
  const seen = number !== 11 && await playMovie(number);
  const lines = taleLines(number, 0);
  // 찾아갈 시설이 있으면, 그 이름이 처음 나오는 말에 시설 그림을 함께 보인다.
  if (STORY.SITES[number]) lines.find((line) => /^[^|]*\[/.test(line.text)).card = placeCard(STORY.SITES[number]);
  // 무비에서 이미 만난 보스는 다시 인사하지 않는다.
  if (stage.boss && !seen) lines.push({ who: "boss", text: storyBoss(number)[1], note: "!" });
  if (number === 9) lines.push({ who: "guide", text: storyTale().mafia.intro, card: storySides("mafia") });
  if (!learns.length) lines.push(...storyAsks(number, asker));
  playScene(lines, () => { if (stage.fight) showFightCard(number); else if (learns.length) startStoryLesson(number, 0); else void storyLearned(number); });
}
// 1편은 규칙 설명 없이 사건부터 시작한다. 내가 의심받고, 기록으로 벗어난 다음, 진짜 화면에서 범인을 찾는다(first-case.js).
const openingLine = ([who, ...rest]) => ({ who: who === "n" ? "story" : who === "g" ? "guide" : who === "h" ? storyHero().id : who === "a" ? storyFriends().find((one) => one.id !== storyMate().id).id : storyMate().id, mood: rest.length > 1 ? rest[0] : "normal", text: rest.at(-1) });
// part: 0 은 시작하기 전, 1 은 끝난 다음의 이야기
const taleLines = (number, part) => STORY_TALES[story.world][number][part].map((line) => openingLine(line === "*" ? ["n", storyStage(number).fact] : line));
const sceneOf = (lines) => new Promise((done) => playScene(lines, done));
const OPENING_SAYS = { 0: ["이제 진짜 화면에서 찾아봅시다.", "SNS부터 열어 볼까요?"] };
function playOpening() {
  const { before, after } = FIRST_CASE.OPENING[story.world];
  playScene(before.map(openingLine), () => { closeScene(); FIRST_CASE.play(story.world, storyText, () => playScene(after.map(openingLine), () => startStoryLesson(1, 0))); });
}
const storyAsks = (number, asker) => STORY.ASKS[number].map((ask) => ({ who: asker.id, mood: "think", text: ask[0], ask, note: "?" }));
function storySides(mine) {
  const side = (role, name, about) => `<li class="is-${role}"><i aria-hidden="true"></i><b>${name}</b>${uiStyle() === "classic" ? "" : `<small data-plain>= ${name}</small>`}<span>${about}</span></li>`;
  return `<ul class="story-sides">${side("citizen", "시민", mine === "citizen" ? "나 · 마피아를 찾아 투표로 내보내기" : "내가 줄여야 할 상대")}${side("mafia", "마피아", mine === "mafia" ? "나 · 들키지 않고 시민 줄이기" : "시민인 척 숨어 있는 상대")}</ul>`;
}
const storyJob = (number) => STORY.jobAt(story.world, number);
function startStoryLesson(number, index) {
  const { lessons } = storyStage(number), [course, steps] = lessons[index], job = course === "job";
  closeScene();
  startTutorial(job ? `job-${storyJob(number)}` : course, {
    steps: steps.length ? steps : null, intro: job ? STORY.JOB_TALES[story.world][number] : "", says: number === 1 ? OPENING_SAYS : null,
    done: () => { if (index + 1 < lessons.length) startStoryLesson(number, index + 1); else void storyLearned(number); },
  });
}
// 배우기를 마쳤을 때. 배운 것을 짧게 되새기고 다음 사건을 예고한다. 1편은 이어서 이야기의 제목이 나온다.
async function storyLearned(number) {
  showScreen("storyScreen");
  renderStory();
  await sceneOf(number === 1 ? FIRST_CASE.OPENING[story.world].end.map(openingLine) : taleLines(number, 1));
  closeScene();
  if (number === 1 || number === 11) await playMovie(number);
  storyFinish(number);
  showStoryResult(number, "learn");
}
function showFightCard(number) {
  const stage = storyStage(number), boss = stage.boss ? storyBoss(number) : null;
  showStoryCard(`<div class="story-versus${boss ? " is-boss" : ""}">${boss ? `<img src="${storyPicture(number)}" alt="" />` : ""}
    <div><small>${stage.n}편 · ${storyKind(stage)}${STORY.SITES[number] ? `<span data-raw> · ${storyText(PLACE_NAMES[STORY.SITES[number]])}</span>` : ""}</small><h2 data-raw>${boss ? storyText(boss[0]) : storyText(stage.title)}</h2>
    <p class="story-tier">${tierImage(stage.tier)}<span>상대 실력 <b>${STORY_TIERS[stage.tier]}</b></span></p>
    <dl>${boss ? `<dt>${stage.mafia ? "추적자의 능력" : "보스의 능력"}</dt><dd data-raw>${storyText(stage.trait)}</dd>` : ""}<dt>오늘 쓸 것</dt><dd data-raw>${storyText(stage.goal)}</dd>${storyJob(number) === "civilian" ? "" : `<dt>내 직업</dt><dd><b>${esc(jobLabel(storyJob(number)))}</b> · ${esc(TUTORIAL_JOBS[storyJob(number)].about)}</dd>`}</dl></div></div>`,
  [["map", "지도로"], ["fight", "시작하기", true]]);
}
async function startStoryFight(number) {
  if (story.fighting) return;
  story.fighting = true;
  try {
    if (!state.onlineConnected) await retryOnlineConnection();
    if (!state.onlineConnected) throw new Error("서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
    state.leavingRoom = null;
    onlineSend("story.start", { stage: number, style: story.world, hero: storyHero().id });
  } catch (error) { story.fighting = false; toast(error.message); }
}
// 실전이 열리면 안내 카드를 닫는다. 닫지 않으면 카드가 게임 화면을 덮어 아무것도 누를 수 없다.
document.addEventListener("screenchange", (event) => {
  if (event.detail !== "gameScreen" || !state.room?.story) return;
  story.queued = 0;
  hideStoryCard();
  closeScene();
});
// 서버가 시작을 거절하면 단추를 다시 누를 수 있게 한다. 업데이트 중이면 끝나는 대로 저절로 시작한다.
window.addEventListener("online:error", () => {
  if (!story.fighting || state.room) return;
  story.fighting = false;
  if (state.serverClosing) { story.queued = story.stage; setTimeout(() => toast("업데이트 중입니다. 끝나면 바로 시작합니다.", 6000), 0); }
});
window.addEventListener("online:ready", (event) => {
  const number = story.queued;
  if (!number || event.detail?.closing) return;
  story.queued = 0;
  if ($("storyTalk").classList.contains("is-card") && !state.room) void startStoryFight(number);
});
// 실전이 끝났을 때 game.js 가 부른다.
async function storyFightEnd(game, number, bossId) {
  try { await loadStory(); } catch { void openStoryMode(); return; }
  story.world = uiStyle();
  story.stage = story.picked = number;
  story.fighting = false;
  const stage = storyStage(number), won = game.outcome === (stage.mafia ? "mafia" : "citizen"), [friend, asker] = storyFriends(), lines = [];
  const boss = stage.boss ? storyBoss(number) : null, body = boss && !stage.mafia ? game.players.find((player) => player.id === bossId)?.nickname : "";
  if (state.room) sendLeaveRoom(state.room.id);
  resetToRoomList();
  showScreen("storyScreen");
  renderStory();
  // 이기면 투표로 정체가 드러나고 심판을 받는 장면이 나온다. 건너뛰면 정체만 글로 알려 준다.
  const judged = body && won && await playMovie(number, { name: body, text: storyReveal(body, boss[0]) });
  if (body && !judged) lines.push({ who: "boss", text: storyReveal(body, boss[0]), aside: true, note: "!" });
  if (boss && won && !judged) lines.push({ who: "boss", text: boss[2] });
  if (!won) lines.push({ who: friend.id, mood: friend.type === "kind" ? "worry" : "firm", text: STORY.AFTER.lose[friend.type] });
  if (won && number === 20) {
    // 마지막 편은 보스와 헤어진 다음 맺음 무비가 나오고, 첫날의 일로 돌아와 끝난다.
    if (lines.length) { await sceneOf(lines.splice(0)); closeScene(); }
    await playMovie(21);
  }
  if (won) lines.push(...taleLines(number, 1));
  if (won && number === 20) {
    const { hearts } = storyOwn(), closest = [friend, asker].sort((one, two) => (hearts[two.id] || 0) - (hearts[one.id] || 0))[0];
    lines.push({ who: "guide", text: storyTale().citizen.end }, { who: closest.id, mood: "shy", text: STORY.AFTER.end[closest.type], note: "♥" });
  }
  playScene(lines, () => { if (won) storyFinish(number); showStoryResult(number, won ? "win" : "lose", game); });
}
// 봇의 이름은 화면의 언어로 바꿔 보여 준다.
function storyReveal(nickname, boss) {
  const names = boss.split("|"), who = LANG.t(nickname), closed = (names[0].charCodeAt(names[0].length - 1) - 0xac00) % 28;
  return `${who}의 정체는 바로 ‘${names[0]}’${closed ? "이었" : "였"}습니다!|${who} was "${names[1]}" all along!|${who}の正体は「${names[2]}」でした！`;
}
function showStoryResult(number, result, game = null) {
  const stage = storyStage(number), last = number === 20, friends = storyFriends(), gained = story.scene?.gained || 0;
  const title = result === "win" ? last ? "스토리 모드를 모두 끝냈습니다!" : "이겼습니다!" : "아쉽게 졌습니다";
  const text = result === "learn" ? "다음 편에서 바로 써 봅니다." : result === "win" ? last ? "이제 온라인 대전에서 실력을 보여 주세요." : "다음 편으로 갈 수 있습니다." : "다시 해도 되고, 그냥 넘어가도 됩니다.";
  const faces = (last && result === "win" ? [storyHero(), ...friends] : [storyHero()]).map((person) => `<span>${CAST.draw(person, { mood: result === "lose" ? "worry" : "smile", crop: "bust", world: story.world })}</span>`).join("");
  const next = last ? [["map", "지도로"], ["online", "온라인 대전 하러 가기", true]] : [["map", "지도로"], ["next", "다음 편", true]];
  showStoryCard(`<div class="story-end is-${result}">${result === "learn" ? `<div class="way is-full"><ol>${uiStyle() === "pirate" ? WAY_RIDE : ""}${Array.from({ length: 5 }, (_, index) => `<li class="on">${wayMark(index, 5)}</li>`).join("")}</ol></div><h2 data-raw>${storyText(STORY.WAYS[story.world].end)}</h2>${number === 1 ? storySides("citizen") : ""}` : `<div class="story-end-art">${faces}</div><h2>${title}</h2>`}${game?.endReason ? `<p>${esc(game.endReason)}</p>` : ""}<p>${text}</p>${gained ? `<p class="story-gain">♥ +${gained}</p>` : ""}${result === "learn" || !stage.goal ? "" : `<p class="story-goal" data-raw>${storyText(stage.goal)}</p>`}</div>`,
    result === "lose" ? [["skip", "그냥 넘어가기"], ["again", "다시 하기", true]] : next);
}
function storyCardAction(action) {
  const number = story.stage;
  if (action === "fight") { void startStoryFight(number); return; }
  closeScene();
  if (action === "again") { showFightCard(number); return; }
  if (action === "skip") storyFinish(number);
  if (action === "online") { showScreen("homeScreen"); $("onlineMatchButton").click(); return; }
  if (["next", "skip"].includes(action) && number < 20) { void playStory(number + 1); return; }
  void openStoryMode();
}

/* ---------- 대화 화면 ---------- */

// lines: { who, mood, text, note(머리 위 말풍선), card(함께 보일 그림), ask(질문과 답), aside(이름 없이 보일 말) }
function playScene(lines, done) {
  clearSceneTimers();
  // 실전을 시작할 때의 카드가 남아 있으면 끝난 뒤의 대화를 가린다.
  hideStoryCard();
  story.scene = { lines: [...lines], index: -1, done, said: [], gained: 0, shown: false, right: "", timer: 0, wait: 0 };
  const hero = storyHero(), layer = $("storyTalk");
  layer.dataset.world = story.world;
  layer.classList.remove("hidden", "has-card", "is-asking", "is-logging");
  layer.classList.toggle("is-auto", story.auto);
  showTalker($("talkLeft"), hero, "normal");
  $("talkLeft").className = "talk-person is-left is-away";
  $("talkRight").innerHTML = "";
  $("talkRight").className = "talk-person is-right is-away";
  $("talkCard").innerHTML = $("talkChoices").innerHTML = "";
  document.body.classList.add("story-talking");
  sceneNext();
  $("talkBox").focus({ preventScroll: true });
}
function closeScene() {
  clearSceneTimers();
  $("storyTalk").classList.add("hidden");
  document.body.classList.remove("story-talking");
  for (const id of ["talkLeft", "talkRight"]) { talkers.get(id)?.stop(); talkers.delete(id); }
}
function clearSceneTimers() { clearInterval(story.scene?.timer); clearTimeout(story.scene?.wait); }
function talkName(who) {
  if (who === "guide") return storyText(storyTale().guide);
  if (who === "boss") return storyText(storyBoss(story.stage)[0]);
  const person = CAST.heroOf(story.world, who);
  return person ? `${esc(person.name[storyLang()])}${who === storyHero().id ? ` <small>${["나", "Me", "わたし"][storyLang()]}</small>` : ""}` : "";
}
// 완성된 그림이 있으면 살아 움직이게 세우고, 없으면 도형 그림을 놓는다.
const talkers = new Map();
function showTalker(element, person, mood) {
  talkers.get(element.id)?.stop();
  talkers.delete(element.id);
  const art = CAST.live(story.world, person);
  if (art) talkers.set(element.id, LIVE.mount(element, art, mood));
  else element.innerHTML = CAST.draw(person, { mood, world: story.world });
  element.dataset.mood = mood;
}
function setTalking(element, on) { element.classList.toggle("is-talking", on); talkers.get(element.id)?.setTalking(on); }
function setTalkFace(element, person, mood) {
  talkers.get(element.id)?.setMood(mood);
  const face = element.querySelector(".cast-face");
  if (face && element.dataset.mood !== mood) { face.innerHTML = CAST.face(person, mood); element.dataset.mood = mood; }
}
function sceneNext() {
  const scene = story.scene;
  if (!scene) return;
  clearSceneTimers();
  scene.index += 1;
  const line = scene.lines[scene.index];
  if (!line) { const done = scene.done; scene.done = null; done?.(); return; }
  const mine = line.who === storyHero().id, tale = line.who === "story", person = CAST.heroOf(story.world, line.who), left = $("talkLeft"), right = $("talkRight");
  if (!mine && !tale && scene.right !== line.who) {
    scene.right = line.who;
    if (person) showTalker(right, person, line.mood || "normal");
    else { talkers.get(right.id)?.stop(); talkers.delete(right.id); right.innerHTML = `<img src="${storyPicture(line.who === "boss" ? story.stage : "guide")}" alt="" />`; }
    right.className = `talk-person is-right is-${person ? "person" : line.who}`;
    void right.offsetWidth;
  }
  if (person) setTalkFace(mine ? left : right, person, line.mood || "normal");
  left.classList.remove("is-away");
  left.classList.toggle("is-on", mine);
  right.classList.toggle("is-on", !mine && !tale);
  $("storyTalk").classList.toggle("is-tale", tale);
  setTalking(left, false);
  setTalking(right, false);
  $("talkNote").textContent = $("talkNote").dataset.note = line.note || "";
  $("talkNote").className = line.note ? `talk-note is-${mine ? "left" : "right"}` : "talk-note hidden";
  $("talkName").innerHTML = line.aside ? "" : talkName(line.who);
  $("talkName").classList.toggle("hidden", Boolean(line.aside) || tale);
  $("talkCard").innerHTML = line.card || "";
  $("storyTalk").classList.toggle("has-card", Boolean(line.card));
  $("storyTalk").classList.remove("is-asking");
  $("talkChoices").innerHTML = "";
  scene.said.push([line.aside ? "" : talkName(line.who), lineHtml(line)]);
  typeLine(line, mine ? left : right);
}
// 냥체와 멍체. 글은 같고 말끝만 캐릭터에 맞춘다. 화면 글에 이미 붙은 "냥"도 말하는 캐릭터의 것으로 바꾼다.
function petTalk(who, html) {
  const pet = story.world === "pink" && STORY.PETS[who], [sound, bark, cry] = pet || [];
  if (!pet) return html;
  if (LANG.code === "ja") {
    const plain = html.replace(/にゃ(?=[。！？…〜]|<|$)/g, "");
    return cry ? plain.replace(/([ぁ-んァ-ヶ一-龥ー])(?=(?:<\/\w+>)*(?:[。！？〜]|…+(?:$|<)))/g, `$1${cry}`) : plain;
  }
  if (LANG.code === "en") {
    const plain = html.replace(/, meow(?=[.!?~])/g, "");
    return bark ? plain.replace(/(\w(?:<\/\w+>)*)([.!?~]+)((?:<\/\w+>|\s)*)$/, `$1, ${bark}$2$3`) : plain;
  }
  // "어디냥?"은 "어디야?", "있었냥?"은 "있었어?", "메이벨이냥?"은 "메이벨이?"로 푼다. 냥체를 쓰는 친구의 말은 그대로 둔다.
  const human = sound === "냥" ? html : html.replace(/([가-힣])냥(?=[?!])/g, (_, end) => {
    const code = (end.charCodeAt(0) - 0xac00) % 28;
    return /[다라까자가는도고]/.test(end) ? end : code === 20 ? `${end}어` : code ? `${end}이야` : `${end}야`;
  });
  const plain = human.replace(/(다|라|까|자)냥(?![가-힣])/g, "$1").replace(/냐옹(?![가-힣])/g, "냐");
  // "응.", "좋아!" 같은 짧은 대답에는 붙이지 않는다.
  return sound ? plain.replace(/([^.!?~…<>]*[가-힣])((?:<\/\w+>)*)(?=[.!?~…]+(?:\s|<|$)|$)/g, (all, said, close) => said.replace(/[^가-힣]/g, "").length < 3 || said.endsWith(sound) ? all : `${said}${sound}${close}`) : plain;
}
const lineHtml = (line) => petTalk(line.who, line.html ?? storyText(line.text));
// 글자를 한 자씩 보여 준다. 누르면 한꺼번에 보이고, 다시 누르면 다음 말로 간다.
function typeLine(line, speaker) {
  const scene = story.scene, box = $("talkText"), letters = [];
  box.innerHTML = lineHtml(line);
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const node of nodes) {
    // 줄이 낱말 가운데서 바뀌지 않도록 낱말끼리 묶는다.
    const parts = document.createDocumentFragment();
    for (const word of node.data.split(/(\s+)/)) {
      if (!word) continue;
      if (/^\s+$/.test(word)) { parts.append(word); continue; }
      const group = document.createElement("span");
      if (LANG.code !== "ja") group.className = "talk-word";
      for (const letter of word) { const mark = document.createElement("i"); mark.textContent = letter; letters.push(mark); group.append(mark); }
      parts.append(group);
    }
    node.replaceWith(parts);
  }
  scene.shown = false;
  $("storyTalk").classList.remove("is-shown");
  let count = 0;
  const finish = () => {
    clearInterval(scene.timer);
    letters.forEach((letter) => letter.classList.add("on"));
    setTalking(speaker, false);
    scene.shown = true;
    scene.finish = null;
    $("storyTalk").classList.add("is-shown");
    if (line.ask) showChoices(line);
    else if (story.auto) scene.wait = setTimeout(sceneNext, 1_100 + letters.length * 45);
  };
  scene.finish = finish;
  if (FX.still) { finish(); return; }
  setTalking(speaker, true);
  scene.timer = setInterval(() => {
    for (let step = 0; step < 2 && count < letters.length; step += 1) letters[count++].classList.add("on");
    if (count >= letters.length) finish();
  }, 42);
}
function showChoices(line) {
  const [, good, , other] = line.ask, order = Math.random() < 0.5 ? [0, 1] : [1, 0];
  $("storyTalk").classList.add("is-asking");
  $("talkChoices").innerHTML = order.map((index) => `<button type="button" data-talk-choice="${index}" data-raw><span>${petTalk(storyHero().id, storyText([good, other][index]))}</span></button>`).join("");
  $("talkChoices").querySelector("button").focus({ preventScroll: true });
}
function chooseTalk(index) {
  const scene = story.scene, line = scene?.lines[scene.index];
  if (!line?.ask || !scene.shown) return;
  const [, good, goodReply, other, otherReply] = line.ask, { hearts } = storyOwn(story.world);
  storyKeep({ hearts: { ...hearts, [line.who]: (hearts[line.who] || 0) + 1 } }, story.world);
  scene.gained += 1;
  playSfx("turn");
  scene.lines.splice(scene.index + 1, 0, { who: storyHero().id, mood: "firm", text: index ? other : good }, { who: line.who, mood: "smile", text: index ? otherReply : goodReply, note: "♥" });
  sceneNext();
}
function talkForward() {
  const scene = story.scene;
  if (!scene?.done || $("storyTalk").classList.contains("is-card")) return;
  if (scene.finish) scene.finish();
  else if (!scene.lines[scene.index]?.ask) sceneNext();
}
// 건너뛰기: 다음 질문까지 간다. 질문은 이기는 데 필요한 내용이라 한 번은 보여 준다.
function talkSkip() {
  const scene = story.scene;
  if (!scene?.done) return;
  clearSceneTimers();
  const from = scene.lines[scene.index]?.ask ? scene.index + 1 : scene.index, next = scene.lines.findIndex((line, index) => index >= from && line.ask && index !== scene.index);
  scene.index = (next < 0 ? scene.lines.length : next) - 1;
  sceneNext();
}
function showStoryCard(body, buttons) {
  clearSceneTimers();
  const layer = $("storyTalk");
  layer.dataset.world = story.world;
  layer.classList.remove("hidden", "is-asking", "is-logging");
  layer.classList.add("is-card");
  $("talkPanel").innerHTML = `${body}<div class="story-actions">${buttons.map(([id, label, primary]) => `<button type="button" class="${primary ? "primary-button" : "secondary-button"}" data-story-card="${id}">${label}</button>`).join("")}</div>`;
  $("talkPanel").querySelector(".primary-button")?.focus({ preventScroll: true });
}
const hideStoryCard = () => { $("storyTalk").classList.remove("is-card"); $("talkPanel").innerHTML = ""; };

/* ---------- 게임 안 ---------- */

// 실전 동안 빠른 행동 창 위에 오늘 쓸 것 한 줄을 보여 준다.
function storyGoalLine() {
  const number = state.room?.story?.stage;
  return number && globalThis.STORY && !state.game?.ended ? storyText(storyStage(number).goal) : "";
}
const storyFriendIn = (id) => Boolean(state.room?.story?.friends?.includes(id));

function setupStory() {
  $("tutorialButton").addEventListener("click", () => void openStoryMode());
  // 누르려고 다가오면 글과 꾸밈 파일을 미리 받아 둔다.
  for (const near of ["pointerenter", "focus"]) $("tutorialButton").addEventListener(near, () => void loadStory().catch(() => {}), { once: true });
  $("storyClose").addEventListener("click", closeStoryMode);
  $("storyBody").addEventListener("click", storyClick);
  $("storyTalk").addEventListener("click", (event) => {
    const card = event.target.closest("[data-story-card]"), choice = event.target.closest("[data-talk-choice]"), tool = event.target.closest("[data-talk-tool]")?.dataset.talkTool;
    if (card) { if (card.dataset.storyCard !== "fight") hideStoryCard(); storyCardAction(card.dataset.storyCard); }
    else if (choice) chooseTalk(Number(choice.dataset.talkChoice));
    else if (tool === "auto") { story.auto = !story.auto; $("storyTalk").classList.toggle("is-auto", story.auto); event.target.closest("button").setAttribute("aria-pressed", String(story.auto)); if (story.auto && story.scene?.shown && !story.scene.lines[story.scene.index]?.ask) sceneNext(); }
    else if (tool === "log") { $("talkLog").innerHTML = story.scene.said.map(([name, text]) => `<li>${name ? `<b>${name}</b>` : ""}<span>${text}</span></li>`).join(""); $("storyTalk").classList.add("is-logging"); $("talkLog").scrollTop = $("talkLog").scrollHeight; }
    else if (tool === "skip") talkSkip();
    else if ($("storyTalk").classList.contains("is-logging")) $("storyTalk").classList.remove("is-logging");
    else talkForward();
  });
  window.addEventListener("keydown", (event) => {
    if ($("storyTalk").classList.contains("hidden")) { if (event.key === "Escape" && state.screen === "storyScreen") closeStoryMode(); return; }
    if (event.key === "Escape" && $("storyTalk").classList.contains("is-logging")) $("storyTalk").classList.remove("is-logging");
    else if ((event.key === "Enter" || event.key === " ") && !event.target.closest?.("button")) { event.preventDefault(); talkForward(); }
    else if (["1", "2"].includes(event.key)) $("talkChoices").querySelectorAll("button")[Number(event.key) - 1]?.click();
  });
}
