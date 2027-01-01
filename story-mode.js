"use strict";

// 스토리 모드: 스타일마다 편 수와 형식이 다른 이야기. 배움과 실전은 이야기 중간에 들어간다. 대본을 읽어 나가는 일은 story-book.js 가 한다.
// 대화는 서 있는 인물, 아래 대사창, 선택지로 이루어진다. 선택지는 게임에서 이기는 데 필요한 생각만 묻는다.
// 규칙과 이름은 story-words.js, 이야기의 목차는 story-tales.js, 그림은 cast.js, 배우는 문제는 tutorial.js 를 쓴다. 글과 꾸밈 파일은 처음 열 때만 받는다.

const story = { movie: false, world: "", /* 읽고 있는 이야기의 세계. 화면의 테마(uiStyle)와는 따로다. */ stage: 0, picked: 0, names: {}, scene: null, page: null, pick: null, run: null, part: 0, auto: false, fighting: false, queued: 0, losses: {} };
let storyReady = null;
function loadStory() {
  storyReady ||= Promise.all([
    // 기본 테마로도 다른 세계의 이야기를 읽을 수 있도록 그 세계의 이름을 받아 둔다.
    WORLD.ready || loadWorld(["worlds.js"]),
    ...["story-words.js", "story-tales.js", "first-case.js", "story-book.js"].map((name) => new Promise((done, fail) => { document.head.append(Object.assign(document.createElement("script"), { src: fileUrl(name), onload: done, onerror: fail })); })),
    new Promise((done, fail) => { const sheet = Object.assign(document.createElement("link"), { rel: "stylesheet", href: fileUrl("story.css"), onload: done, onerror: fail }); document.head.append(sheet); }),
  ]).catch((error) => { storyReady = null; throw error; });
  return storyReady;
}

/* ---------- 무비 ---------- */

let movieReady = null, oldMovieReady = null;
// 새 이야기 가운데 무비 그림이 있는 세계
const FILMED = ["pirate"];
function loadMovie() {
  const add = (name) => new Promise((done, fail) => { document.head.append(Object.assign(document.createElement("script"), { src: fileUrl(name), onload: done, onerror: fail })); });
  // 새 이야기의 무비는 원화를 잇는 film.js, 아직 옛 이야기인 스타일은 movie.js 를 쓴다.
  movieReady ||= Promise.all([add("film.js"), add("movie-words.js")]).catch((error) => { movieReady = null; throw error; });
  return movieReady.then(() => bookKey(story.world) === "all" && (oldMovieReady ||= add("movie.js").catch((error) => { oldMovieReady = null; throw error; })));
}
const LETTER_SECONDS = { ko: 0.085, en: 0.05, ja: 0.095 };
const wait = (time) => new Promise((done) => setTimeout(done, time));
// 끝까지 보았으면 true, 건너뛰었거나 보여 줄 수 없으면 false, 아직 그림이 없는 무비면 null
// 벌하지 않고 보내 주는 보스: 친구의 언니인 미라, 그리고 함선의 또 다른 목소리였던 제로
const MERCY = { pirate: 14, space: 20 };
// judge: 보스를 투표로 내보낸 뒤의 심판 장면. { name: 보스였던 사람, text: 정체를 밝히는 말 }
// number 는 무비의 이름, stage 는 그 무비에 나오는 보스의 편이다. 21 은 마지막 싸움을 이긴 다음의 맺음 장면이다.
async function playMovie(number, stage = 0, judge = null) {
  if (story.movie) return false;
  story.movie = true;
  try {
    await Promise.race([loadMovie(), wait(6_000).then(() => { throw new Error("늦음"); })]);
    const world = story.world, lines = judge ? [["n", MOVIE_WORDS[world].judge], ["n", judge.text], ["b", storyBoss(stage)[2]]] : MOVIE_WORDS[world]?.[number], hero = storyHero();
    const film = !judge && FILM.has(world, number);
    if (!lines) return false;
    if (!film && (bookKey(world) !== "all" || !globalThis.MOVIE_SET)) return null;
    const say = (text) => STORY.at(text, LANG.code), name = storyName, boss = storyBoss(stage)?.[0] || "", guide = storyTale().guide;
    const friend = storyMate(), other = storyFriends().find((person) => person !== friend);
    if (!film) await Promise.race([Promise.all([hero, friend, other].map((person) => CAST.live(world, person)).filter(Boolean).map((art) => LIVE.picture(art.url).catch(() => {}))), wait(2_500)]);
    document.body.classList.add("movie-on");
    MUSIC.setScene([11, 21].includes(number) ? `${world}-love` : number === 1 || number === 14 ? world : `${world}-act`);
    const ids = { h: hero.id, f: friend.id, a: other.id };
    return await (film ? FILM : MOVIE_SET).play({
      world, number: judge ? (MERCY[world] === stage ? "mercy" : "judge") : number, stage: stage || Number(number) || 1, lines, still: FX.still, label: LANG.t("스토리 무비"), skip: LANG.t("건너뛰기"),
      title: number === 1 ? say(MOVIE_WORDS[world].title) : "", end: number === 21 ? ["끝", "The End", "おわり"][storyLang()] : "",
      people: { h: hero, f: friend, a: other, s: judge && (CAST.painting(judge.name) || CAST.byName(judge.name, world) || CAST.extra(judge.name, world)) }, pictures: { b: boss && storyPicture(stage), g: number === 20 && storyPicture("guide") },
      names: { h: name(hero), f: name(friend), a: name(other), b: say(boss), g: say(guide) },
      text: ([who, text]) => petTalk(ids[who], taleText(text)), say, lang: storyLang(),
      long: ([, text]) => Math.max(2, 1 + say(text).length * LETTER_SECONDS[LANG.code]),
      sound: (kind) => playSfx(kind), volume: gameSoundVolume("made"), hush: (on) => MUSIC.rest(on),
    });
  } catch { return false; } finally {
    story.movie = false;
    document.body.classList.remove("movie-on");
    MUSIC.setScene("");
  }
}

/* ---------- 저장 ---------- */

function storySaves() { try { const saved = JSON.parse(storeRead("blockout_story", "{}")); return saved && typeof saved === "object" ? saved : {}; } catch { return {}; } }
// 이야기의 대사는 그 세계의 이름으로 읽는다. 게임 화면에서 할 일을 알려 주는 글은 storyText 로 지금 테마의 이름을 쓴다.
const taleText = (text) => storyText(text, story.world);
// 이야기 창은 전에 읽던 세계로, 처음이면 지금 테마로 연다. 그 세계에 가진 이야기가 없으면 기본 이야기로 연다.
const hasTales = (world) => Object.keys(CAST.ROUTES[world] || {}).some((id) => SKINS.hasStory(world, id, myThings()));
const storyStart = () => [storeRead("blockout_story_world", ""), uiStyle()].find(hasTales) || SKINS.FREE;
// 그 보스를 이긴 적이 있는가. 이야기의 목차로 안다.
const storyBeaten = (world, stage) => Object.entries(globalThis.STORY_BOOKS?.[world] || {}).some(([way, book]) => storyOwn(world, way).done.some((number) => book.list[number - 1]?.f?.includes(stage)));
const bookKey = (world) => { const hero = storyRoute(world); return globalThis.STORY_BOOKS?.[world]?.[hero] ? hero : "all"; };
// 지금 고른 주인공. 고른 적이 없으면 산 이야기 가운데 첫 번째 사람이다.
const storyRoute = (world = story.world || uiStyle()) => { const picked = storySaves()[world]?.hero, routes = CAST.ROUTES[world]; const open = Object.keys(routes).filter((id) => SKINS.hasStory(world, id, myThings())); return open.includes(picked) ? picked : open[0] || Object.keys(routes)[0]; };
// 진행은 이야기마다 따로 저장한다. 한 스타일에 이야기가 하나뿐이면 all 이다.
function storyOwn(world = story.world || uiStyle(), way = bookKey(world)) {
  const saved = storySaves()[world] || {}, own = saved.ways?.[way] || (way === "all" || way === Object.keys(CAST.ROUTES[world])[0] ? saved : {}), book = globalThis.STORY_BOOKS?.[world]?.[way], rev = own.rev || 1, done = Array.isArray(own.done) ? own.done : [], moved = book && book.rev !== rev;
  const dict = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
  // 이야기가 새로 바뀌었으면 전에 끝낸 배움과 실전이 들어 있는 편을 끝낸 것으로 옮겨 준다.
  return {
    hearts: dict(own.hearts), flags: moved ? {} : dict(own.flags), mark: !moved && Array.isArray(own.mark) ? own.mark : null, rev: book?.rev || rev,
    done: moved ? book.list.flatMap(({ s }, index) => s?.every((stage) => done.includes(stage)) ? [index + 1] : []) : done,
  };
}
function storyKeep(change, world = story.world || uiStyle()) {
  const all = storySaves(), way = bookKey(world);
  all[world] = { ...all[world], ways: { ...all[world]?.ways, [way]: { ...storyOwn(world, way), ...change } } };
  storeWrite("blockout_story", JSON.stringify(all));
}
// 다른 사람의 이야기로 바꾼다. 읽던 자리는 저마다 남아 있다.
function storyChoose(hero, world = story.world || uiStyle()) {
  story.world = world;
  storeWrite("blockout_story_world", world);
  const all = storySaves();
  all[world] = { ...all[world], hero };
  storeWrite("blockout_story", JSON.stringify(all));
}
function storyFinish(number) {
  const { done } = storyOwn(story.world);
  countStep("story_clear", { number });
  if (!done.includes(number)) storyKeep({ done: [...done, number] }, story.world);
}
// 장면은 그 이야기를 읽은 만큼만 열린다. 다른 테마나 다른 주인공의 진행도는 섞지 않는다.
function storyOpen(number) {
  const { done } = storyOwn();
  return number === 1 || done.includes(number) || done.includes(number - 1) || Boolean(progressUi.data?.master);
}

/* ---------- 등장인물 ---------- */

const storyLang = () => Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code));
const storyHero = (world = story.world || uiStyle()) => CAST.crewOf(world, "h", storyRoute(world));
// 함께하는 두 사람. 앞사람이 늘 곁에 있고, 뒷사람이 추리 질문을 한다.
// 화면에 보일 이름. 이야기가 이름표를 바꾸었으면 그 이름, 진짜 이름이 밝혀지기 전이면 별명이다.
const storyName = (person) => { const role = ["h", "f", "a"][[storyHero(), ...storyFriends()].indexOf(person)]; return story.names[role] || (role in story.names ? person.name : person.alias || person.name)[storyLang()]; };
const storyFriends = (world = story.world || uiStyle()) => ["f", "a"].map((role) => CAST.crewOf(world, role, storyRoute(world)));
const storyMate = (world) => storyFriends(world)[0];
const storyStage = (number) => STORY.STAGES.find(({ n }) => n === number);
const storyTale = () => STORY.WORLDS[story.world];
const storyBoss = (number) => storyTale().boss[number];
// 24편의 추적자는 다른 이야기의 주인공이다. 쫓아오는 모습의 그림이 아직 없으면 그 사람의 그림을 쓴다.
const storyPicture = (name, small = false) => {
  if (name !== 24 || CAST.BOSSES.has(`${story.world}-24`)) return CAST.boss(story.world, name, small);
  const rival = CAST.crewOf(story.world, "h");
  return small ? CAST.portrait(rival.name[0], story.world) : CAST.live(story.world, rival)?.url || CAST.portrait(rival.name[0], story.world);
};
const STORY_TIERS = { bronze: "브론즈", silver: "실버", gold: "골드", platinum: "플래티넘", diamond: "다이아", master: "마스터" };

/* ---------- 이야기 지도와 주인공 고르기 ---------- */

// 이야기를 바꾸어도 화면의 테마는 그대로다. 테마는 설정에서만 바꾼다.
async function openStoryMode(world = "") {
  try { await loadStory(); } catch { openTutorialPicker(); return; }
  story.world = world || story.world || storyStart();
  story.fighting = false;
  story.queued = 0;
  if (state.tutorialMode) stopTutorialRun();
  closeScene();
  closeGameActionPicker();
  story.run = null;
  closePage();
  const { done, mark } = storyOwn(), numbers = partsOf().map((_, index) => index + 1);
  story.picked = mark?.[0] || (story.part && storyOpen(story.part) ? story.part : 0) || numbers.find((number) => !done.includes(number) && storyOpen(number)) || numbers.length;
  story.stage = story.part = 0;
  showScreen("storyScreen");
  renderStory();
  void askRules();
  void loadMovie().catch(() => {});
}
function closeStoryMode() {
  showScreen("homeScreen");
  $("tutorialButton").focus();
}
function renderStory() {
  $("storyBody").innerHTML = storyMapMarkup();
  // 막대의 채움은 여기서 넣는다. 태그 안에 적은 모양은 사이트의 보안 규칙이 막는다.
  const seek = $("storyBody").querySelector(".story-seek");
  if (seek) for (const [name, value] of [["--at", seek.value], ["--reach", seek.dataset.reach]]) seek.style.setProperty(name, (value - 1) / (seek.max - 1));
}
const bossOf = (part) => (part.f || []).find((stage) => storyStage(stage).boss) || 0;
const partKind = (part) => bossOf(part) ? "boss" : part.f ? "fight" : (part.s || []).some((stage) => storyStage(stage).lessons) ? "learn" : "tale";
const storyKind = (part) => ({ boss: "보스전", fight: "실전", learn: "배움", tale: "이야기" })[partKind(part)];
// 이야기는 하나로 이어진다. 가운데에 지금 읽던 장면과 이어 보기가 있고, 아래의 막대로 지난 장면에 돌아간다.
function storyMapMarkup() {
  const { done, mark } = storyOwn(), world = story.world, hero = storyHero(), route = storyRoute(), parts = partsOf(), picked = story.picked, part = partOf(picked), open = storyOpen(picked), boss = bossOf(part), going = mark?.[0] === picked && mark[1] > 0, fresh = !done.length && !mark;
  // 지난 장면은 단추를 늘어놓지 않고 영상의 재생 막대처럼 하나로 고른다.
  const reach = parts.findLastIndex((item, index) => storyOpen(index + 1)) + 1, seek = reach < 2 ? "" : `<input type="range" class="story-seek" min="1" max="${parts.length}" value="${picked}" data-reach="${reach}" aria-label="장면 고르기" />`;
  // 인물은 테마별로 모아 둔다. 위에서 테마를, 그 아래에서 이야기의 주인공을 고른다.
  const worlds = Object.entries(SKINS.WORLDS).map(([id, name]) => `<button type="button" data-story-world="${id}" aria-pressed="${id === world}">${name}</button>`).join("");
  const people = Object.keys(CAST.ROUTES[world]).map((id) => { const person = CAST.heroOf(world, id); return `<button type="button" data-story-hero="${id}"${SKINS.hasStory(world, id, myThings()) ? "" : ' class="is-locked"'} aria-pressed="${id === route}"><img src="${CAST.portrait(person.name[0], world)}" alt="" width="52" height="52" /><b data-raw>${esc((person.alias || person.name)[storyLang()])}</b></button>`; }).join("");
  const mine = SKINS.hasStory(world, route, myThings()), movie = done.includes(picked) && part.m && (bookKey(world) === "all" || FILMED.includes(world));
  const pick = mine
    ? `<article class="story-pick">${boss ? `<img class="story-boss-face" src="${storyPicture(boss, true)}" alt="" width="72" height="72" />` : ""}<div><small>${fresh ? "첫 장면" : done.includes(picked) ? "지난 장면" : "지금 장면"}</small><h3 data-raw>${taleText(part.t)}</h3></div>
          ${movie ? '<button type="button" class="secondary-button" data-story-go="movie">무비 보기</button>' : ""}<button type="button" class="primary-button" data-story-go="play"${open ? "" : " disabled"}>${fresh ? "시작하기" : going || !done.includes(picked) ? "이어서 보기" : "다시 보기"}</button></article>
        ${seek}`
    : '<article class="story-pick"><div><h3>캐릭터를 사면 이야기가 열립니다</h3></div><button type="button" class="primary-button" data-story-go="shop">상점에서 보기</button></article>';
  return `<div class="story-cover" data-world="${world}">
      <div class="story-cover-art" aria-hidden="true">${CAST.draw(hero, { mood: "normal", world })}</div>
      <div class="story-cover-copy"><div class="story-worlds" role="group" aria-label="테마">${worlds}</div><div class="story-routes" role="group" aria-label="주인공">${people}</div>
        <h2 data-raw>${taleText(bookOf().title)}</h2>${mine ? `<p class="story-lead" data-raw>${taleText(bookOf().lead)}</p>` : ""}
        ${pick}</div></div>`;
}
function storyClick(event) {
  const go = event.target.closest("[data-story-go]")?.dataset.storyGo, world = event.target.closest("[data-story-world]")?.dataset.storyWorld;
  const who = event.target.closest("[data-story-hero]")?.dataset.storyHero, shop = (hero) => void showSkinStore(story.world, `who-${story.world}-${hero}`);
  const show = (at) => { story.part = 0; void openStoryMode(story.world).then(() => $("storyBody").querySelector(at)?.focus()); };
  if (world) { story.world = world; if (hasTales(world)) storeWrite("blockout_story_world", world); show(`[data-story-world="${world}"]`); }
  else if (who && !SKINS.hasStory(story.world, who, myThings())) shop(who);
  else if (who) { storyChoose(who); show(`[data-story-hero="${who}"]`); }
  else if (go === "shop") shop(storyRoute());
  else if (go === "play") void playStory(story.picked);
  else if (go === "movie") void (async () => { for (const [name, stage] of partOf(story.picked).m) if (await playMovie(name, stage) === false) return; })();
}

// 막대를 끌면 고른 장면이 바로 바뀐다. 아직 못 본 장면으로는 넘어가지 않는다.
function storySeek(event) {
  if (!event.target.matches(".story-seek")) return;
  let number = Number(event.target.value);
  while (number > 1 && !storyOpen(number)) number -= 1;
  story.picked = number;
  renderStory();
  $("storyBody").querySelector(".story-seek").focus();
}

/* ---------- 시설 ---------- */

const PLACE_NAMES = { power: "[전력 관리소]|[power station]|[電力管理所]", water: "[상수도 관리소]|[water works]|[水道管理所]", garage: "[정비소]|[garage]|[整備所]", restaurant: "[식당]|[restaurant]|[食堂]", church: "[교회]|[church]|[教会]" };
function placeCard(id) {
  const style = story.world, sign = { power: "M27 4L11 27h10l-4 17 19-25H25z", water: "M24 5q14 18 14 26a14 13 0 0 1-28 0q0-8 14-26z", garage: "M31 6a10 10 0 0 0-9 14L7 35l6 6 15-15a10 10 0 0 0 13-12l-6 6-6-2-2-6 6-6q-1 0-2 0z", restaurant: "M5 22h38q0 14-11 18v3H16v-3Q5 36 5 22zM15 5q5 5 0 12M24 5q5 5 0 12M33 5q5 5 0 12", church: "M20 5h8v9h9v8h-9v21h-8V22h-9v-8h9z" }[id];
  const art = style !== SKINS.FREE ? `<svg viewBox="${WORLD_THINGS.indexOf(id) * 48} 0 48 48" aria-hidden="true"><image href="./assets/themes/${style}-things.svg" width="336" height="48"/></svg>` : `<svg class="is-plain is-${id}" viewBox="0 0 48 48" aria-hidden="true"><path d="${sign}"/></svg>`;
  return `<figure class="place-card">${art}<figcaption data-raw>${taleText(PLACE_NAMES[id])}</figcaption></figure>`;
}

/* ---------- 한 편의 흐름 ---------- */

function playStory(number) {
  if (!storyOpen(number) || story.movie) return;
  const { mark } = storyOwn();
  countStep("story_start", { number });
  void playPart(number, mark?.[0] === number ? mark[1] : 0);
}
// 1편은 규칙 설명 없이 사건부터 시작한다. 내가 의심받고, 기록으로 벗어난 다음, 진짜 화면에서 범인을 찾는다(first-case.js).
const openingLine = ([who, ...rest]) => ({ who: who === "n" ? "story" : who === "g" ? "guide" : who === "h" ? storyHero().id : who === "a" ? storyFriends().find((one) => one.id !== storyMate().id).id : storyMate().id, mood: rest.length > 1 ? rest[0] : "normal", text: rest.at(-1) });
const sceneOf = (lines) => new Promise((done) => playScene(lines, done));
const OPENING_SAYS = { 0: ["이제 진짜 화면에서 찾아봅시다.", "SNS부터 열어 볼까요?"] };
const storyAsks = (number, asker) => STORY.ASKS[number].map((ask) => ({ who: asker.id, mood: "think", text: ask[0], ask, note: "?", card: ask[5] ? sayCard(...ask[5]) : "" }));
// 한 사람의 말과 그 시각의 위치 기록을 위아래로 나란히 보인다.
const sayCard = (name, says, place) => `<dl class="say-card" data-raw><dt>${taleText(name)}</dt><dd class="is-say"><small data-plain>${LANG.t("채팅에서 한 말")}</small>“${taleText(says)}”</dd><dd class="is-record"><small data-plain>${LANG.t("위치 기록")}</small><time>21:00</time> <b>${taleText(place)}</b></dd></dl>`;
function storySides(mine) {
  const side = (role, name, about) => `<li class="is-${role}"><i aria-hidden="true"></i><b>${name}</b>${uiStyle() === "classic" ? "" : `<small data-plain>= ${name}</small>`}<span>${about}</span></li>`;
  return `<ul class="story-sides">${side("citizen", "시민", mine === "citizen" ? "나 · 마피아를 찾아 투표로 내보내기" : "내가 줄여야 할 상대")}${side("mafia", "마피아", mine === "mafia" ? "나 · 들키지 않고 시민 줄이기" : "시민인 척 숨어 있는 상대")}</ul>`;
}
const storyJob = (number) => STORY.jobAt(story.world, number);
function startStoryLesson(number, index, done) {
  const { lessons } = storyStage(number), [course, steps] = lessons[index], job = course === "job";
  closeScene();
  startTutorial(job ? `job-${storyJob(number)}` : course, {
    steps: steps.length ? steps : null, intro: job ? STORY.JOB_TALES[story.world][number] : "", says: number === 1 ? OPENING_SAYS : null,
    done: () => { if (index + 1 < lessons.length) startStoryLesson(number, index + 1, done); else done(); },
  });
}
function showFightCard(number) {
  const stage = storyStage(number), boss = stage.boss ? storyBoss(number) : null;
  showStoryCard(`<div class="story-versus${boss ? " is-boss" : ""}">${boss ? `<img src="${storyPicture(number)}" alt="" />` : ""}
    <div><small>${boss ? "보스전" : "실전"}${STORY.SITES[number] ? `<span data-raw> · ${storyText(PLACE_NAMES[STORY.SITES[number]])}</span>` : ""}</small><h2 data-raw>${boss ? taleText(boss[0]) : storyText(stage.title)}</h2>
    <p class="story-tier">${tierImage(stage.tier)}<span>상대 실력 <b>${STORY_TIERS[stage.tier]}</b></span></p>
    <dl>${boss && STORY.WANTS[story.world][number] ? `<dt>바라는 것</dt><dd data-raw>${taleText(STORY.WANTS[story.world][number])}</dd>` : ""}${boss ? `${bossArtRow(number, stage)}` : ""}<dt>이기려면</dt><dd>${stage.mafia ? "들키지 않고 시민 수를 마피아 수만큼 줄이기" : `마피아 ${[16, 20].includes(number) ? 2 : 1}명을 투표로 내보내기`}</dd><dt>이렇게 해 보세요</dt><dd data-raw>${storyText(stage.goal)}</dd>${storyJob(number) === "civilian" ? "" : `<dt>내 직업</dt><dd><b>${esc(jobLabel(storyJob(number)))}</b> · ${esc(TUTORIAL_JOBS[storyJob(number)].about)}</dd>`}</dl></div></div>`,
  [["map", "돌아가기"], ["fight", "시작하기", true]]);
}
async function startStoryFight(number) {
  if (story.fighting) return;
  story.fighting = true;
  try {
    if (!state.onlineConnected) await retryOnlineConnection();
    if (!state.onlineConnected) throw new Error("서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
    state.leavingRoom = null;
    onlineSend("story.start", { stage: number, style: story.world, hero: storyHero().id, tries: story.losses[number] || 0 });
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
// 실전이 끝났을 때 game.js 가 부른다. number 는 서버가 아는 실전의 번호다.
async function storyFightEnd(game, number, bossId, world) {
  story.world = world;
  try { await loadStory(); } catch { void openStoryMode(); return; }
  story.stage = number;
  story.fighting = false;
  const stage = storyStage(number), won = game.outcome === (stage.mafia ? "mafia" : "citizen"), [friend] = storyFriends(), lines = [];
  const boss = stage.boss ? storyBoss(number) : null, body = boss && !stage.mafia ? game.players.find((player) => player.id === bossId)?.nickname : "";
  // 새로고침한 뒤에 끝났어도 그 실전이 들어 있던 편의 바로 다음부터 이어 간다.
  const at = await placeOfFight(number);
  story.part = story.picked = at[0];
  if (state.room) sendLeaveRoom(state.room.id);
  resetToRoomList();
  showScreen("storyScreen");
  renderStory();
  // 이기면 투표로 정체가 드러나고 심판을 받는 장면이 나온다. 건너뛰면 정체만 글로 알려 준다.
  const judged = body && won && await playMovie("judge", number, { name: body, text: storyReveal(body, boss[0]) });
  if (body && !judged) lines.push({ who: "boss", text: storyReveal(body, boss[0]), aside: true, note: "!" });
  if (boss && won && !judged) lines.push({ who: "boss", text: boss[2] });
  if (!won) lines.push({ who: friend.id, mood: friend.type === "kind" ? "worry" : "firm", text: STORY.AFTER.lose[friend.type] });
  story.losses[number] = won ? 0 : (story.losses[number] || 0) + 1;
  if (lines.length) await sceneOf(lines);
  if (won) void playPart(at[0], at[1]);
  else showFightLost(game);
}
async function placeOfFight(number) {
  const { mark } = storyOwn(), part = partsOf().findIndex(({ f }) => f?.includes(number)) + 1;
  try {
    const book = await bookText(story.world);
    if (mark && book[mark[0] - 1]?.[mark[1]]?.[0] === "f" && book[mark[0] - 1][mark[1]][1] === number) return [mark[0], mark[1] + 1];
    return [part, book[part - 1].findIndex(([kind, stage]) => kind === "f" && stage === number) + 1];
  } catch { return [part, 0]; }
}
// 봇의 이름은 화면의 언어로 바꿔 보여 준다.
function storyReveal(nickname, boss) {
  const names = boss.split("|"), who = LANG.t(nickname), closed = (names[0].charCodeAt(names[0].length - 1) - 0xac00) % 28;
  return `${who}의 정체는 바로 ‘${names[0]}’${closed ? "이었" : "였"}습니다!|${who} was "${names[1]}" all along!|${who}の正体は「${names[2]}」でした！`;
}
function showFightLost(game) {
  showStoryCard(`<div class="story-end is-lose"><div class="story-end-art"><span>${CAST.draw(storyHero(), { mood: "worry", crop: "bust", world: story.world })}</span></div><h2>아쉽게 졌습니다</h2>${game?.endReason ? `<p>${esc(game.endReason)}</p>` : ""}<p>다시 하면 상대가 조금 약해지고, 다시 일어날 기회도 늘어납니다.</p></div>`, [["map", "돌아가기"], ["again", "다시 하기", true]]);
}
function storyCardAction(action) {
  if (action === "fight") { void startStoryFight(story.stage); return; }
  closeScene();
  if (action === "again") { showFightCard(story.stage); return; }
  if (action === "online") { showScreen("homeScreen"); $("onlineMatchButton").click(); return; }
  void openStoryMode();
}

/* ---------- 대화 화면 ---------- */

// lines: { who, mood, text, think(속마음), note(머리 위 말풍선), card(함께 보일 그림), ask(추리 질문과 답), pick(갈림길), aside(이름 없이 보일 말) }
// 이미 대화 중이면 서 있는 사람을 그대로 두고 이어 간다.
function playScene(lines, done) {
  clearSceneTimers();
  // 실전을 시작할 때의 카드가 남아 있으면 끝난 뒤의 대화를 가린다.
  hideStoryCard();
  closePage();
  const hero = storyHero(), layer = $("storyTalk"), going = !layer.classList.contains("hidden") && story.scene?.stood === hero.id ? story.scene : null;
  story.scene = { lines: [...lines], index: -1, done, said: story.scene?.said || [], gained: story.scene?.gained || 0, shown: false, right: going?.right || "", stood: hero.id, timer: 0, wait: 0 };
  dressTalk();
  layer.classList.remove("hidden", "has-card", "is-asking", "is-logging");
  layer.classList.toggle("is-auto", story.auto);
  if (!going) {
    layer.classList.remove("is-solo");
    showTalker($("talkLeft"), hero, "normal");
    $("talkLeft").className = "talk-person is-left is-away";
    $("talkRight").innerHTML = "";
    $("talkRight").className = "talk-person is-right is-away";
  }
  $("talkCard").innerHTML = $("talkChoices").innerHTML = "";
  followStory(true);
  sceneNext();
  $("talkBox").focus({ preventScroll: true });
}
// 대화 화면은 그 이야기의 세계를 입는다. 지금 테마와 같은 세계면 테마의 꾸밈도 함께 입는다.
function dressTalk() {
  $("storyTalk").dataset.world = story.world;
  $("storyTalk").toggleAttribute("data-own", story.world === uiStyle());
}
// 이야기 화면을 여닫을 때 배경과 음악이 그 이야기의 것으로 바뀌고, 닫으면 테마의 것으로 돌아온다.
function followStory(on) {
  document.body.classList.toggle("story-talking", on);
  SCENE_LIVE.follow();
  MUSIC.follow();
}
function closeScene() {
  clearSceneTimers();
  $("storyTalk").classList.add("hidden");
  followStory(false);
  if (story.scene) story.scene.stood = "";
  for (const id of ["talkLeft", "talkRight"]) { talkers.get(id)?.stop(); talkers.delete(id); }
}
function clearSceneTimers() { clearInterval(story.scene?.timer); clearTimeout(story.scene?.wait); }
function talkName(who) {
  if (who === "guide") return taleText(storyTale().guide);
  if (who === "boss") return taleText(storyBoss(story.stage)[0]);
  if (who.startsWith("x:")) { const other = bookOf().people[who.slice(2)]; return story.names[who.slice(2)] ? taleText(story.names[who.slice(2)]) : other.name ? taleText(other.name) : esc(LANG.t(other.cast)); }
  const person = CAST.heroOf(story.world, who);
  return person ? `${esc(storyName(person))}${who === storyHero().id ? ` <small>${["나", "Me", "わたし"][storyLang()]}</small>` : ""}` : "";
}
// 완성된 그림이 있으면 살아 움직이게 세우고, 없으면 도형 그림을 놓는다.
const talkers = new Map();
// 남에게 말할 때는 첫인상의 얼굴, 속마음에서는 아무도 모르는 얼굴. 그 격차는 플레이어만 본다.
const talkMood = (person, line) => line.think && CAST.live(story.world, person)?.poses.inner ? "inner" : line.mood || "normal";
function showTalker(element, person, mood) {
  talkers.get(element.id)?.stop();
  talkers.delete(element.id);
  const art = CAST.live(person.world || story.world, person);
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
  if (!line) { const done = scene.done; scene.done = null; done?.(scene.answer); return; }
  const mine = line.who === storyHero().id, tale = line.who === "story", other = line.who.startsWith("x:") ? bookOf().people[line.who.slice(2)] : null, person = other ? CAST.painting(other.cast) || CAST.side(story.world, line.who.slice(2)) : line.who === "guide" ? CAST.side(story.world, "guide") : CAST.heroOf(story.world, line.who), stage = line.who === "boss" ? story.stage : other ? CAST.sideBoss(story.world, line.who.slice(2)) : 0, left = $("talkLeft"), right = $("talkRight");
  if (!mine && !tale && scene.right !== line.who) {
    scene.right = line.who;
    if (person) showTalker(right, person, talkMood(person, line));
    else if (other && !stage) { talkers.get(right.id)?.stop(); talkers.delete(right.id); right.innerHTML = ""; }
    else { talkers.get(right.id)?.stop(); talkers.delete(right.id); right.innerHTML = `<img src="${storyPicture(stage || "guide")}" alt="" />`; if (stage) right.firstChild.style.objectPosition = `50% ${CAST.BOSS_LOW[`${story.world}-${stage}`] || 14}%`; }
    right.className = `talk-person is-right is-${person ? "person" : stage ? "boss" : other ? "unseen" : line.who}`;
    void right.offsetWidth;
  }
  if (person) setTalkFace(mine ? left : right, person, talkMood(person, line));
  left.classList.remove("is-away");
  left.classList.toggle("is-on", mine);
  right.classList.toggle("is-on", !mine && !tale);
  // 화면에 한 사람뿐이거나 혼자 생각할 때는 그 사람만 가운데에 세운다. 이어지는 해설 동안에는 자리를 옮기지 않는다.
  const beside = !right.classList.contains("is-away") && !right.classList.contains("is-unseen");
  if (!tale || !beside) {
    const solo = Boolean(line.think) || !beside;
    $("storyTalk").classList.toggle("is-solo", solo);
    left.classList.toggle("is-mid", solo && (mine || !beside));
    right.classList.toggle("is-mid", solo && !mine && beside);
  }
  $("storyTalk").classList.toggle("is-tale", tale);
  $("storyTalk").classList.toggle("is-thinking", Boolean(line.think));
  setTalking(left, false);
  setTalking(right, false);
  $("talkNote").textContent = $("talkNote").dataset.note = line.note || "";
  $("talkNote").className = line.note ? `talk-note is-${mine ? "left" : "right"}${(mine ? left : right).classList.contains("is-mid") ? " is-mid" : ""}` : "talk-note hidden";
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
function petTalk(who, html, world = story.world) {
  const pet = world === "pink" && STORY.PETS[who], [sound, bark, cry] = pet || [];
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
  return sound ? plain.replace(/([^.!?~…<>]*[가-힣])((?:<\/\w+>)*)(?=[.!?~…]+(?:\s|<|$)|$)/g, (all, said, close) => said.replace(/[^가-힣]/g, "").length < 3 || said.endsWith(sound) ? all : `${sound === "냥" ? said.replace(/냐$/, "") : said}${sound}${close}`) : plain;
}
const lineHtml = (line) => petTalk(line.who, line.html ?? taleText(line.text));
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
    else if (line.pick) void pickOne(line.pick).then((to) => { scene.answer = to; if (story.scene === scene) sceneNext(); else scene.done?.(to); });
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
  $("talkChoices").innerHTML = order.map((index) => `<button type="button" data-talk-choice="${index}" data-raw><span>${petTalk(storyHero().id, taleText([good, other][index]))}</span></button>`).join("");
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
  if ($("storyTalk").classList.contains("is-card") || story.pick) return;
  if (story.page) { pageNext(); return; }
  if (!scene?.done) return;
  if (scene.finish) scene.finish();
  else if (!scene.lines[scene.index]?.ask) sceneNext();
}
// 건너뛰기: 다음 질문이나 갈림길까지 간다. 질문은 이기는 데 필요한 내용이라 한 번은 보여 준다.
function talkSkip() {
  const scene = story.scene;
  if (story.pick) return;
  if (story.run) story.run.skip = true;
  if (story.page) { while (story.page?.rows.length) story.page.show(); pageNext(); return; }
  if (!scene?.done) return;
  clearSceneTimers();
  const stops = (line) => line?.ask || line?.pick, from = stops(scene.lines[scene.index]) ? scene.index + 1 : scene.index, next = scene.lines.findIndex((line, index) => index >= from && stops(line) && index !== scene.index);
  scene.index = (next < 0 ? scene.lines.length : next) - 1;
  sceneNext();
}
function showStoryCard(body, buttons) {
  clearSceneTimers();
  const layer = $("storyTalk");
  dressTalk();
  layer.classList.remove("hidden", "is-asking", "is-logging");
  layer.classList.add("is-card");
  $("talkPanel").innerHTML = `${body}<div class="story-actions">${buttons.map(([id, label, primary]) => `<button type="button" class="${primary ? "primary-button" : "secondary-button"}" data-story-card="${id}">${label}</button>`).join("")}</div>`;
  $("talkPanel").querySelector(".primary-button")?.focus({ preventScroll: true });
}
const hideStoryCard = () => { $("storyTalk").classList.remove("is-card"); $("talkPanel").innerHTML = ""; };

/* ---------- 게임 안 ---------- */

// 보스마다 하나뿐인 기술과 그 빈틈
function bossArtRow(number, stage) {
  const art = STORY.ARTS[story.world][number], title = stage.mafia ? "추적자의 기술" : "보스의 기술";
  if (!art) return `<dt>${title}</dt><dd data-raw>${storyText(stage.trait)}</dd>`;
  return `<dt>${title}</dt><dd><b data-raw>${storyText(art[1])}</b> · ${storyText(art[2])}</dd><dt>${stage.mafia ? "피하는 법" : "빈틈"}</dt><dd>${storyText(STORY.HOLES[art[0]])}</dd>`;
}
const BOSS_ART_MS = 9_000, BOSS_HOLE_MS = 80_000;
let bossArtSeen = "", bossArtTurn = 0, bossArtAt = 0, bossArtTimer = 0;
// 기술을 쓴 순간에는 보스의 그림과 기술 이름이 위쪽에 잠깐 나온다. 돌려주는 글은 목표 줄에 남는 빈틈이다.
// 칸 이름은 지도와 기록에 나오는 그 세계의 이름이어야 찾을 수 있으므로, 이름만 빼고 세계의 말로 바꾸게 둔다.
function showBossArt(tale) {
  const art = STORY.ARTS[tale.world]?.[tale.stage], { id, at, spots, names = [], link = "·", turn = 0 } = tale.art;
  if (!art) return null;
  const mafia = Boolean(storyStage(tale.stage).mafia), hole = storyText(STORY.HOLES[art[0]]), called = (list) => list.map((name) => LANG.t(name)).join(` ${link} `), pairs = Array.isArray(names[0]);
  const where = [...(mafia ? [] : [clockLabel(at)]), ...spots.map((spot) => plainPlace(LANG.t(spot.location))), ...(pairs ? names.map(called) : names.length ? [called(names)] : [])].map(esc).join(" · ");
  if (id !== bossArtSeen) {
    const first = !bossArtSeen && Date.now() - at > BOSS_ART_MS;
    [bossArtSeen, bossArtTurn, bossArtAt] = [id, turn, Date.now()];
    if (!first) {
      if (!$("bossArt")) document.body.insertAdjacentHTML("beforeend", '<aside id="bossArt" class="boss-art" role="status"></aside>');
      story.world = tale.world;
      $("bossArt").innerHTML = `<img src="${storyPicture(tale.stage, true)}" alt="" /><div><small data-raw>${taleText(STORY.WORLDS[tale.world].boss[tale.stage][0])}</small><b data-raw>${storyText(art[1])}</b><p>${storyText(art[2])}</p><p class="boss-art-hole"><i>${mafia ? "피하는 법" : "빈틈"}</i><span>${hole}</span></p></div>`;
      $("bossArt").dataset.world = tale.world;
      $("bossArt").classList.add("is-shown");
      clearTimeout(bossArtTimer);
      bossArtTimer = setTimeout(() => $("bossArt").classList.remove("is-shown"), BOSS_ART_MS);
      playSfx("danger");
    }
  }
  // 기술이 이어지며 이름이나 자리가 바뀌면, 바뀐 때부터 다시 보여 준다.
  if (turn !== bossArtTurn) [bossArtTurn, bossArtAt] = [turn, Date.now()];
  return Date.now() - bossArtAt < BOSS_HOLE_MS ? `<b>${mafia ? "피하는 법" : "빈틈"}</b><span>${where ? `${where} · ` : ""}${hole}</span>` : null;
}
// 빈틈이 보이는 동안에는 기술이 닿은 자리도 지도에 표시한다.
function bossArtMarks(point) {
  const art = state.room?.story?.art;
  if (!art || art.id !== bossArtSeen || Date.now() - bossArtAt >= BOSS_HOLE_MS) return "";
  const zones = (art.zones || []).map((zone) => { const [x, y] = point(zone.x, zone.y).split(","); return `<rect class="map-art-zone" x="${x}" y="${y}" width="${zone.w / 10}" height="${zone.h / 10}"/>`; });
  return [...zones, ...art.spots.map((spot) => { const [x, y] = point(spot.x, spot.y).split(","); return `<circle class="map-art-spot" cx="${x}" cy="${y}" r="16"/>`; })].join("");
}

const storyFriendIn = (id) => Boolean(state.room?.story?.friends?.includes(id));

function setupStory() {
  $("tutorialButton").addEventListener("click", () => void openStoryMode());
  // 누르려고 다가오면 글과 꾸밈 파일을 미리 받아 둔다.
  for (const near of ["pointerenter", "focus"]) $("tutorialButton").addEventListener(near, () => void loadStory().catch(() => {}), { once: true });
  $("storyClose").addEventListener("click", closeStoryMode);
  $("storyBody").addEventListener("click", storyClick);
  $("storyBody").addEventListener("input", storySeek);
  $("storyTalk").addEventListener("click", (event) => {
    const card = event.target.closest("[data-story-card]"), choice = event.target.closest("[data-talk-choice]"), pick = event.target.closest("[data-talk-pick]"), tool = event.target.closest("[data-talk-tool]")?.dataset.talkTool;
    if (card) { if (card.dataset.storyCard !== "fight") hideStoryCard(); storyCardAction(card.dataset.storyCard); }
    else if (choice) chooseTalk(Number(choice.dataset.talkChoice));
    else if (pick) story.pick?.finish(Number(pick.dataset.talkPick));
    else if (tool === "leave") { closeScene(); void openStoryMode(); }
    else if (tool === "auto") { story.auto = !story.auto; $("storyTalk").classList.toggle("is-auto", story.auto); event.target.closest("button").setAttribute("aria-pressed", String(story.auto)); if (story.auto && !story.pick && (story.page ? !story.page.rows.length : story.scene?.shown && !story.scene.lines[story.scene.index]?.ask)) talkForward(); }
    else if (tool === "log") { $("talkLog").innerHTML = story.scene.said.map(([name, text]) => `<li>${name ? `<b>${name}</b>` : ""}<span>${text}</span></li>`).join(""); $("storyTalk").classList.add("is-logging"); $("talkLog").scrollTop = $("talkLog").scrollHeight; }
    else if (tool === "skip") talkSkip();
    else if ($("storyTalk").classList.contains("is-logging")) $("storyTalk").classList.remove("is-logging");
    else talkForward();
  });
  window.addEventListener("keydown", (event) => {
    if ($("storyTalk").classList.contains("hidden")) { if (event.key === "Escape" && state.screen === "storyScreen") closeStoryMode(); return; }
    if (event.key === "Escape" && $("storyTalk").classList.contains("is-logging")) $("storyTalk").classList.remove("is-logging");
    else if ((event.key === "Enter" || event.key === " ") && !event.target.closest?.("button")) { event.preventDefault(); talkForward(); }
    else if (["1", "2", "3"].includes(event.key)) $("talkChoices").querySelectorAll("button")[Number(event.key) - 1]?.click();
  });
}
