"use strict";

// 이야기책: 스타일마다 형식이 다른 대본을 차례로 읽어 진행한다. 대화, 쪽(일지·편지·명단·대화방 …), 갈림길, 배움, 실전, 무비가 어떤 순서로든 섞인다.
// 목차는 story-tales.js, 대본은 assets/story/<세계>-<주인공>-<언어>.json 이다. 대본의 한 칸은 [종류, …] 이고 make.py 가 만든다.
//   k 이름표 바꾸기 · s 말 · p 쪽 · q 갈림길 · a 추리 질문 · l 배움 · f 실전 · m 무비 · b 보스 정하기 · o e 1편의 첫 사건 · x i j 값과 건너뛰기 · z 마지막 인사

const bookTexts = new Map();
// 주인공마다 이야기가 따로 있으면 그 주인공의 것을, 아니면 하나뿐인 것(all)을 연다.
const bookOf = (world = story.world) => STORY_BOOKS[world][bookKey(world)];
const partsOf = (world = story.world) => bookOf(world).list;
const partOf = (number, world = story.world) => partsOf(world)[number - 1];
const partCount = () => partsOf().length;
async function bookText(world) {
  const key = `${world}-${bookKey(world)}-${LANG.code}`;
  // 무료 이야기는 파일로, 산 이야기는 서버가 산 사람에게만 준다.
  if (!bookTexts.has(key)) bookTexts.set(key, fetch(`${SKINS.hasStory(world, storyRoute(world)) ? `./assets/story/${key}.json` : `./api/story/${key}`}?v=${bookOf(world).v}`).then((answer) => { if (!answer.ok) throw new Error(String(answer.status)); return answer.json(); }).catch((error) => { bookTexts.delete(key); throw error; }));
  return bookTexts.get(key);
}

/* ---------- 배운 것 ---------- */

// 이 사람이 지금까지 이야기에서 배우고 치른 것. 스타일과 주인공을 가리지 않고 모은다. without 은 뺄 스타일이다.
const knownStages = (without = "") => new Set(Object.keys(storySaves()).filter((world) => STORY_BOOKS[world] && world !== without).flatMap((world) => Object.entries(STORY_BOOKS[world]).flatMap(([way, book]) => storyOwn(world, way).done.flatMap((number) => book.list[number - 1]?.s || []))));
// 다른 이야기에서 이미 배운 것은 되풀이하지 않는다. 직업은 스타일마다 다르므로 늘 배운다.
function knownElsewhere(stage) {
  const here = storyOwn(story.world).done.flatMap((number) => partOf(number)?.s || []);
  return !here.includes(stage) && knownStages().has(stage);
}

/* ---------- 한 편을 읽어 나가기 ---------- */

// 한 자리를 다 읽으면 쉬지 않고 다음 자리로 이어진다. 자리는 이어 보기를 위한 책갈피일 뿐이다.
async function playPart(number, from = 0, skip = false) {
  // 이 장면에 나올 무비의 영상은 읽는 동안 미리 받아 둔다.
  if (partOf(number)?.m) void loadMovie().then(() => { for (const [name] of partOf(number).m) FILM.ready(story.world, name); }).catch(() => {});
  const run = { skip, places: new Set() }, world = story.world, alive = () => story.run === run && story.world === world;
  story.run = run;
  story.part = story.picked = number;
  let beats;
  try { beats = (await bookText(world))[number - 1]; } catch { toast("이야기를 불러오지 못했습니다. 잠시 뒤 다시 눌러 주세요."); return; }
  if (!alive()) return;
  // 실전이 마지막 자리면, 이긴 뒤에는 남은 것이 없다. 그때는 다음 자리로 넘어간다.
  if (from > beats.length) from = 0;
  // 이어서 할 때도 그때의 보스와 쪽의 제목을 기억한다.
  const met = beats.slice(0, from).findLast((beat) => ["b", "f"].includes(beat[0]) || (beat[0] === "m" && beat[2]));
  story.stage = (met?.[0] === "m" ? met[2] : met?.[1]) || 0;
  // 이름표는 이야기에서 바뀐다. 어디서 이어 보든 그 자리까지의 이름을 다시 찾는다.
  story.names = {};
  for (const beat of [...(await bookText(world)).slice(0, number - 1).flat(), ...beats.slice(0, from)]) if (beat[0] === "k") story.names[beat[1]] = beat[2];
  for (let at = from; at < beats.length;) {
    if (!alive()) return;
    storyKeep({ mark: at ? [number, at] : null }, world);
    const beat = beats[at], [kind, one, two, three] = beat;
    if (kind === "s" || (kind === "q" && !story.page)) {
      const lines = [];
      while (beats[at]?.[0] === "s") { lines.push(lineOf(beats[at], run)); at += 1; }
      const asked = beats[at]?.[0] === "q" ? beats[at] : null;
      if (asked) { if (asked[3]) lines.push(lineOf(asked, run)); if (lines.length) lines.at(-1).pick = asked; at += 1; }
      if (run.skip) { if (!asked) continue; lines.splice(0, lines.length - 1); run.skip = false; }
      closePage();
      const choice = lines.length ? await sceneOf(lines) : await pickOne(asked);
      if (!alive()) return;
      if (asked) at = choice;
      continue;
    }
    if (kind === "p") {
      if (run.skip && beats[at + 1]?.[0] !== "q") { at += 1; continue; }
      if (two !== null || !story.page) openPage(one, two ?? beats.slice(0, at).findLast((beat) => beat[0] === "p" && beat[2] !== null)?.[2] ?? "");
      await fillPage(three, run.skip);
      run.skip = false;
      if (!alive()) return;
      at += 1;
      if (beats[at]?.[0] !== "q" && !(beats[at]?.[0] === "p" && beats[at][2] === null)) closePage();
      continue;
    }
    if (kind === "q") {
      run.skip = false;
      at = await pickOne(beat);
      if (!alive()) return;
      continue;
    }
    at += 1;
    if (kind === "j") { at = one; continue; }
    if (kind === "i") { if (storyOwn(world).flags[one] !== two) at = three; continue; }
    if (kind === "x") { storyKeep({ flags: { ...storyOwn(world).flags, [one]: two } }, world); continue; }
    if (kind === "b") { story.stage = one; continue; }
    if (kind === "t") { await turnTitle(one); continue; }
    if (kind === "k") { story.names[one] = two; continue; }
    closePage();
    run.skip = false;
    if (kind === "m") {
      closeScene();
      // 무비를 건너뛰거나 못 보여 주어도, 뒤에 이어지는 보스의 말에 이름과 그림이 붙게 한다.
      if (two) story.stage = two;
      const shown = await playMovie(one, two);
      if (!alive()) return;
      if (shown === null) { await movieTalk(one, run); if (!alive()) return; }
    }
    else if (kind === "a") { if (!knownElsewhere(one)) { await sceneOf(storyAsks(one, storyFriends()[1])); if (!alive()) return; } }
    else if (kind === "l") {
      const lessons = storyStage(one).lessons || [], jobs = lessons.some(([course]) => course === "job");
      if (jobs || !knownElsewhere(one)) {
        if (one === 9) { await sceneOf([{ who: "guide", text: storyTale().mafia.intro, card: storySides("mafia") }]); if (!alive()) return; }
        await new Promise((done) => startStoryLesson(one, 0, done));
        if (!alive()) return;
        showScreen("storyScreen");
        renderStory();
      }
    } else if (kind === "f") {
      storyKeep({ mark: [number, at - 1] }, world);
      story.stage = one;
      closeScene();
      showFightCard(one);
      return;
    } else if (kind === "o") {
      const { before, after } = FIRST_CASE.OPENING[world];
      await sceneOf(before.map(openingLine));
      if (!alive()) return;
      closeScene();
      await new Promise((done) => FIRST_CASE.play(world, storyText, done));
      if (!alive()) return;
      await sceneOf(after.map(openingLine));
    } else if (kind === "e") await sceneOf(FIRST_CASE.OPENING[world].end.map(openingLine));
    else if (kind === "z") {
      const { hearts } = storyOwn(world), closest = storyFriends().sort((a, b) => (hearts[b.id] || 0) - (hearts[a.id] || 0))[0];
      await sceneOf([{ who: closest.id, mood: "shy", text: STORY.AFTER.end[closest.type], note: "♥" }]);
    }
  }
  if (!alive()) return;
  storyKeep({ mark: null }, world);
  storyFinish(number);
  if (number < partCount()) { void playPart(number + 1, 0, run.skip); return; }
  closePage();
  closeScene();
  renderStory();
  showStoryEnd();
}
// 그림이 아직 없는 무비는 같은 장면을 대화로 이어 준다. 무비의 말은 첫 번째 주인공의 눈으로 쓰여 있어서 그 사람의 이야기에서만 쓴다.
async function movieTalk(number, run) {
  const world = story.world, lines = MOVIE_WORDS[world]?.[number];
  if (!lines || storyRoute(world) !== Object.keys(CAST.ROUTES[world])[0]) return;
  const moodOf = (text) => /\?!|!\?/.test(text) ? "surprise" : /!/.test(text) ? "firm" : /^…/.test(text) ? "worry" : "normal";
  await sceneOf(lines.map(([who, text]) => lineOf(["s", who, moodOf(text.split("|")[0]), STORY.at(text, LANG.code)], run)));
}
const personOf = (code) => ({ n: "story", g: "guide", b: "boss", h: storyHero().id, f: storyMate().id, a: storyFriends().find((one) => one.id !== storyMate().id).id })[code] || code;
// 대본의 말 한 줄을 대화창의 줄로 바꾼다. 처음 나오는 시설에는 그 시설의 그림을 함께 보인다.
function lineOf([, who, mood, text], run) {
  const think = who.endsWith("*"), line = { who: personOf(who.replace("*", "")), mood, text, think };
  const place = Object.keys(PLACE_NAMES).find((id) => !run.places.has(id) && text.includes(STORY.at(PLACE_NAMES[id], LANG.code)));
  if (place) { run.places.add(place); line.card = placeCard(place); }
  return line;
}

/* ---------- 쪽 ---------- */

const ROW_KINDS = { n: "note", "+": "line", x: "struck", r: "red", ".": "note", "#": "big", t: "time" };
function openPage(kind, title) {
  closePage();
  const layer = $("storyTalk"), page = $("talkPage");
  hideStoryCard();
  clearSceneTimers();
  layer.dataset.world = story.world;
  layer.classList.remove("hidden", "has-card", "is-asking", "is-logging", "is-tale", "is-thinking", "is-shown");
  layer.classList.add("is-page");
  document.body.classList.add("story-talking");
  page.className = `talk-page is-${kind}`;
  page.innerHTML = `<article class="book-page" data-raw>${title ? `<h3>${storyText(title)}</h3>` : ""}<ol></ol></article>`;
  story.page = { kind, rows: [], timer: 0, done: null };
}
function closePage() {
  if (!story.page) return;
  clearTimeout(story.page.timer);
  story.page = null;
  $("storyTalk").classList.remove("is-page", "is-shown");
  $("talkPage").innerHTML = "";
}
function rowOf([code, mood, text]) {
  const tag = ROW_KINDS[code];
  if (tag) return `<li class="row is-${tag}"><p>${storyText(text)}</p></li>`;
  const who = personOf(code), person = CAST.heroOf(story.world, who), other = who.startsWith("x:") ? bookOf().people[who.slice(2)] : null, name = talkName(who);
  const face = person ? CAST.portrait(person.name[0], story.world, mood) : other?.cast ? CAST.portrait(other.cast, story.world) : other ? "" : storyPicture(who === "boss" ? story.stage : "guide", true);
  return `<li class="row is-says is-${code.startsWith("x:") ? "other" : code}"><span class="row-face">${face ? `<img src="${face}" alt="" />` : `<i>${name.slice(0, 1)}</i>`}</span><b>${name}</b><p>${petTalk(who, storyText(text))}</p></li>`;
}
// 줄이 하나씩 저절로 나타난다. 누르면 바로 다음 줄이 나오고, 다 나온 뒤에 누르면 넘어간다.
function fillPage(rows, all = false) {
  const page = story.page, list = $("talkPage").querySelector("ol");
  return new Promise((done) => {
    page.rows = [...rows];
    page.done = done;
    $("storyTalk").classList.remove("is-shown");
    const show = () => {
      clearTimeout(page.timer);
      const row = page.rows.shift();
      if (row) {
        list.insertAdjacentHTML("beforeend", rowOf(row));
        (story.scene ||= { lines: [], index: -1, said: [], gained: 0 }).said.push([ROW_KINDS[row[0]] ? "" : talkName(personOf(row[0])), storyText(row[2])]);
        // 대화방은 길어지면 위의 말이 밀려 올라간다. 읽는 사람이 스크롤하지 않아도 된다.
        trimPage();
        if (row[0] === "r" || ROW_KINDS[row[0]] === undefined) playSfx("click");
      }
      if (page.rows.length) page.timer = setTimeout(show, FX.still ? 0 : 700 + row[2].length * (LANG.code === "en" ? 24 : 46) + (page.rows[0][0] === "r" ? 500 : 0));
      else { $("storyTalk").classList.add("is-shown"); if (story.auto) page.timer = setTimeout(pageNext, 1_500 + (row?.[2].length || 0) * 40); }
    };
    page.show = show;
    if (all) { while (page.rows.length > 1) show(); }
    show();
    if (all) { page.done = null; done(); }
  });
}
function trimPage() {
  const sheet = $("talkPage").firstElementChild, list = sheet.querySelector("ol");
  while (sheet.scrollHeight > sheet.clientHeight + 2 && list.children.length > 1) list.firstElementChild.remove();
}
function pageNext() {
  const page = story.page;
  if (!page?.done) return;
  if (page.rows.length) { page.show(); return; }
  clearTimeout(page.timer);
  const { done } = page;
  page.done = null;
  done();
}
// 막이 바뀔 때의 제목. 잠깐 보였다가 저절로 넘어간다.
async function turnTitle(title) {
  openPage("title", "");
  $("talkPage").querySelector("article").innerHTML = `<h3>${storyText(title)}</h3>`;
  await new Promise((done) => { story.page.done = done; story.page.timer = setTimeout(() => { if (story.page) { story.page.done = null; done(); } }, FX.still ? 900 : 2_100); });
  closePage();
}

/* ---------- 갈림길 ---------- */

// 고른 답으로 이어질 대본의 자리를 돌려준다. 시간이 정해진 질문은 제때 고르지 못한 이야기도 따로 있다.
function pickOne([, , , ask, secs, options, late, heart]) {
  return new Promise((done) => {
    const box = $("talkChoices"), layer = $("storyTalk");
    const finish = (index) => {
      if (!story.pick) return;
      clearTimeout(story.pick.timer);
      story.pick = null;
      layer.classList.remove("is-asking");
      box.innerHTML = "";
      if (index < 0) { done(late); return; }
      const [text, to, love] = options[index], says = /^[“"「]/.test(text);
      playSfx("turn");
      (story.scene ||= { lines: [], index: -1, said: [], gained: 0 }).said.push([talkName(storyHero().id), storyText(text)]);
      if (love) { const { hearts } = storyOwn(story.world), friend = personOf(heart); storyKeep({ hearts: { ...hearts, [friend]: (hearts[friend] || 0) + 1 } }, story.world); story.scene.gained += 1; }
      // 따옴표로 시작하는 답은 주인공이 소리 내어 말한다. 대화방에서는 내 말풍선으로 올라간다.
      if (!says) { done(to); return; }
      const said = text.replace(/^[“"「]|[”"」]$/g, "");
      if (story.page) { void fillPage([["h", "normal", said]], true).then(() => done(to)); return; }
      void sceneOf([{ who: storyHero().id, mood: "firm", text: said }]).then(() => done(to));
    };
    story.pick = { finish, timer: 0 };
    layer.classList.add("is-asking");
    box.innerHTML = `${ask && story.page ? `<p class="talk-ask" data-raw>${storyText(ask)}</p>` : ""}${secs ? `<i class="talk-clock" style="animation-duration:${secs}s" aria-hidden="true"></i>` : ""}${options.map(([text], index) => `<button type="button" data-talk-pick="${index}" data-raw><span>${petTalk(storyHero().id, storyText(text))}</span></button>`).join("")}`;
    if (story.page) trimPage();
    box.querySelector("button").focus({ preventScroll: true });
    if (secs) story.pick.timer = setTimeout(() => finish(-1), secs * 1_000);
  });
}

/* ---------- 이야기가 다 끝났을 때 ---------- */

function showStoryEnd() {
  const faces = [storyHero(), ...storyFriends()].map((person) => `<span>${CAST.draw(person, { mood: "smile", crop: "bust", world: story.world })}</span>`).join("");
  showStoryCard(`<div class="story-end is-win"><div class="story-end-art">${faces}</div><h2>${["끝", "The End", "おわり"][storyLang()]}</h2><p>이제 온라인 대전에서 실력을 보여 주세요.</p></div>`, [["map", "돌아가기"], ["online", "온라인 대전 하러 가기", true]]);
}
