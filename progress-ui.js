"use strict";

// 랭킹전, 미션, 직업 도감, 스킨 화면. 기록은 서버(progress.js)가 정하고 여기서는 보여 주기만 한다.
const TIER_LIST = Object.freeze([
  { id: "bronze", name: "브론즈", colors: ["#5a2f12", "#b06a34", "#e6a068"] },
  { id: "silver", name: "실버", colors: ["#3d4652", "#93a1b0", "#dfe7ee"] },
  { id: "gold", name: "골드", colors: ["#6b4300", "#dba01c", "#ffe27a"] },
  { id: "platinum", name: "플래티넘", colors: ["#0c4a44", "#2fa58f", "#a5f0d8"] },
  { id: "diamond", name: "다이아", colors: ["#143a86", "#3f86e8", "#b8e4ff"] },
  { id: "master", name: "마스터", colors: ["#4a0f5e", "#a637c9", "#ffb0f4"] },
]);
const progressUi = { data: null, ranks: [], match: null, matchSince: 0, rejoinSince: 0, missionTab: "basic", rankTab: "tier", newJobs: [] };
const jobPicker = { mode: "", memberId: "", jobId: "", isNew: false, openedId: "", stage: null, audio: null };

/* ---------- 스킨 ---------- */

function applySkin(skin) {
  document.documentElement.dataset.skin = skin;
  storeWrite("blockout_skin", skin);
  const desk = getComputedStyle(document.documentElement).getPropertyValue("--desktop-teal").trim();
  if (desk && uiStyle() === "classic") document.querySelector('meta[name="theme-color"]')?.setAttribute("content", desk);
}

/* ---------- 배경화면 사진 ---------- */

// 올린 사진은 이 기기에만 둔다. 서버로 보내지 않는다.
const wallpaper = { photo: "", on: false, url: "" };
function applyWallpaper() {
  const root = document.documentElement;
  if (wallpaper.url) URL.revokeObjectURL(wallpaper.url);
  wallpaper.url = "";
  if (wallpaper.photo) try {
    const bytes = Uint8Array.from(atob(wallpaper.photo.split(",")[1]), (letter) => letter.charCodeAt(0));
    wallpaper.url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
    root.style.setProperty("--wallpaper", `url("${wallpaper.url}")`);
  } catch { wallpaper.photo = ""; }
  root.toggleAttribute("data-wallpaper", Boolean(wallpaper.on && wallpaper.photo));
}
function showWallpaper(on) {
  wallpaper.on = on;
  storeWrite("blockout_wallpaper_on", on ? "1" : "0");
  document.documentElement.toggleAttribute("data-wallpaper", Boolean(on && wallpaper.photo));
  renderSettingsScreen();
}
async function loadWallpaper(file) {
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
    // 브라우저가 기억할 수 있는 크기가 될 때까지 줄인다.
    for (const [side, quality] of [[2560, .88], [1920, .85], [1920, .7], [1280, .7]]) {
      const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.imageSmoothingQuality = "high";
      context.fillStyle = "#008080";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      wallpaper.photo = canvas.toDataURL("image/jpeg", quality);
      if (wallpaper.photo.length > 3_000_000) continue;
      storeWrite("blockout_wallpaper", wallpaper.photo);
      if (storeRead("blockout_wallpaper", "") === wallpaper.photo) break;
    }
    applyWallpaper();
    showWallpaper(true);
    toast("배경화면을 바꿨습니다.");
  } catch { toast("사진을 열지 못했습니다. 다른 사진을 골라 주세요."); }
  finally { URL.revokeObjectURL(source); }
}

/* ---------- 설정 ---------- */

// 설정은 목록만 먼저 보이고, 고른 것 하나만 연다.
const SETTINGS_PAGES = Object.freeze({
  sound: ["소리와 효과", () => soundSettings(musicPlaces())], language: ["언어 설정", languageSettings], style: ["테마", styleSettings], wallpaper: ["배경화면 설정", wallpaperSettings], bag: ["보관함", skinBag], auto: ["AUTO 모드 설정", autoSettings],
});
// 메인 화면과 게임의 음악. 누르면 곡을 고르는 창이 그쪽으로 열린다.
const musicPlaces = () => `<div class="settings-choices music-places">${[["home", "메인 화면 음악"], ["game", "게임 음악 (온라인 대전·랭킹전)"]].map(([place, name]) => `<button type="button" data-music-open="${place}"><b>${name}</b><small>${MUSIC.titleOf(place)}</small></button>`).join("")}</div>`;
// 언어 이름은 어느 화면에서나 그 언어로 적는다.
const LANGUAGE_NAMES = Object.freeze({ ko: "한국어", en: "English", ja: "日本語" });
function openSettingsScreen() {
  showScreen("settingsScreen");
  if (window.OnlineGame?.connected) window.OnlineGame.send("progress.get");
  openSettingsPage("");
}
function openSettingsPage(page) {
  progressUi.settingsPage = page;
  renderSettingsScreen();
  if (page === "sound") { renderVolumePanel(); renderFxLevels(); }
  $("settingsBody").scrollTop = 0;
}
function renderSettingsScreen() {
  const [title, markup] = SETTINGS_PAGES[progressUi.settingsPage] || [];
  setMarkup($("settingsBody"), title
    ? `<div class="settings-head"><button type="button" class="secondary-button" data-settings-page="">← 설정</button><h2>${title}</h2></div>${markup()}`
    : `<div class="settings-menu">${Object.entries(SETTINGS_PAGES).map(([id, [name]]) => `<button type="button" class="settings-entry is-${id}" data-settings-page="${id}"><i aria-hidden="true"></i><b>${name}</b>${id === "language" && LANG.code !== "en" ? "<span data-raw>Language</span>" : ""}</button>`).join("")}</div>`);
}
function settingsChoices(name, choices) {
  return `<div class="settings-choices">${choices.map(([value, label, chosen, detail = ""]) => `<button type="button" data-${name}="${value}" aria-pressed="${chosen}">${label}${detail && `<small>${detail}</small>`}</button>`).join("")}</div>`;
}
function languageSettings() {
  return settingsChoices("language", Object.entries(LANGUAGE_NAMES).map(([code, name]) => [code, `<b data-raw>${name}</b>`, code === LANG.code]));
}
function autoSettings() {
  const on = autoModeOn();
  return settingsChoices("auto-mode", [["1", "<b>켜짐</b>", on, "채팅을 뺀 조작을 AI가 대신합니다."], ["0", "<b>꺼짐</b>", !on, "모두 직접 조작합니다."]]);
}
function wallpaperSettings() {
  const data = progressUi.data, shown = Boolean(wallpaper.on && wallpaper.photo);
  const photo = `<li class="${shown ? "is-now" : ""}"><span class="skin-sample is-photo${wallpaper.photo ? "" : " is-empty"}" aria-hidden="true"></span><b>내 사진</b>${shown ? "<i>쓰는 중</i>" : wallpaper.photo ? '<button type="button" class="secondary-button" data-photo-use>쓰기</button>' : ""}<button type="button" class="secondary-button" data-photo-pick>${wallpaper.photo ? "사진 바꾸기" : "사진 올리기"}</button></li>`;
  const skin = data?.skins.find((item) => item.id === data.skin);
  return `<ul class="skin-list">${photo}${skin ? skinTile(skin) : ""}</ul>`;
}
// 패스에서 받은 스킨은 보관함에서 고른다. 배경화면 설정에는 지금 스킨만 보인다.
function skinBag() { return `<ul class="skin-list">${(progressUi.data?.skins || []).filter((skin) => skin.open).map(skinTile).join("")}<li class="is-bought"><b>산 스킨 ${progressUi.data?.looks?.owned.length || 0}개</b><button type="button" class="secondary-button" data-skin-store>${progressUi.data?.looks?.owned.length ? "고르기" : "상점"}</button></li></ul>`; }
function skinTile(skin) {
  const now = skin.id === progressUi.data.skin && !(wallpaper.on && wallpaper.photo) && uiStyle() === "classic";
  return `<li class="${now ? "is-now" : ""}">${skinSample(skin.id)}<b>${skin.name}</b>${now ? "<i>쓰는 중</i>" : `<button type="button" class="secondary-button" data-skin-use="${skin.id}">쓰기</button>`}</li>`;
}
// 스킨은 기본 화면의 색이라, 스킨을 고르면 화면 스타일도 기본으로 돌아온다.
function useSkin(id) { setUiStyle("classic"); if (id === progressUi.data?.skin || onlineSend("skin.use", { skin: id })) showWallpaper(false); }

/* ---------- 산 테마 ---------- */

const myThings = () => progressUi.data?.looks?.owned || [];
const hasTheme = (world) => SKINS.hasTheme(world, myThings());
// 산 테마면 바로 바꾸고, 아니면 상점에서 그 테마의 캐릭터를 보여 준다. 게임 중에는 상점이 화면을 가리므로 안내만 한다.
function pickTheme(world) {
  if (hasTheme(world)) setUiStyle(world);
  else if (state.game && !state.game.ended) toast("상점에서 캐릭터를 사면 쓸 수 있습니다. 상점은 게임이 끝난 뒤에 열어 주세요.");
  else void showSkinStore(world, "who");
}
// 화면은 전에 고른 테마로 먼저 그리고, 산 것이 확인되면 맞춘다. 되돌린 테마는 기억해 두었다가 사면 다시 입힌다.
function checkTheme() {
  const now = uiStyle(), before = storeRead("blockout_theme_before", "");
  if (!hasTheme(now)) { storeWrite("blockout_theme_before", now); setUiStyle(SKINS.FREE); toast("이제 테마는 상점에서 캐릭터를 사면 쓸 수 있습니다."); }
  else if (now === SKINS.FREE && before && hasTheme(before)) { storeWrite("blockout_theme_before", ""); setUiStyle(before); }
}

/* ---------- 티어 그림 ---------- */

const tierBadges = new Map();
function tierBadge(id) {
  if (tierBadges.has(id)) return tierBadges.get(id);
  const rank = Math.max(0, TIER_LIST.findIndex((tier) => tier.id === id));
  const [dark, mid, light] = TIER_LIST[rank].colors;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const context = canvas.getContext("2d");
  const box = (x, y, width, height, color) => { context.fillStyle = color; context.fillRect(x, y, width, height); };
  const stamp = (x, y, color, rows) => rows.forEach((row, line) => [...row].forEach((cell, column) => { if (cell === "#") box(x + column, y + line, 1, 1, color); }));
  // 플래티넘부터 날개가 붙는다.
  if (rank >= 3) for (let feather = 0; feather < 4; feather += 1) {
    const length = 7 - feather, y = 11 + feather * 3;
    for (const x of [8 - length, 24]) { box(x, y, length, 3, dark); box(x + 1, y, Math.max(1, length - 2), 1, light); box(x + 1, y + 1, Math.max(1, length - 2), 1, mid); }
  }
  for (let y = 0; y < 24; y += 1) {
    const half = y < 13 ? 9 : 9 - Math.floor((y - 12) * .78);
    if (half < 1) break;
    box(16 - half, 6 + y, half * 2, 1, dark);
    if (y > 1 && half > 2) { box(18 - half, 6 + y, half - 2, 1, light); box(16, 6 + y, half - 2, 1, mid); }
  }
  const chevron = ["#.......#", "##.....##", ".##...##.", "..##.##..", "...###...", "....#...."];
  const star = ["....#....", "....#....", "...###...", "#########", ".#######.", "..#####..", "..#####..", ".##...##.", ".#.....#."];
  const gem = ["..#####..", ".#######.", "#########", ".#######.", "..#####..", "...###...", "....#...."];
  if (rank === 0) stamp(12, 13, dark, chevron);
  if (rank === 1) { stamp(12, 10, dark, chevron); stamp(12, 15, dark, chevron); }
  if (rank === 2 || rank === 3) stamp(12, 11, dark, star);
  if (rank >= 4) { stamp(12, 12, dark, gem); box(14, 13, 3, 1, "#fff"); box(13, 14, 2, 1, "#fff"); }
  // 마스터에는 왕관이 붙는다.
  if (rank === 5) stamp(9, 0, "#6b4300", ["#.....##.....#", "##...####...##", "###.######.###", "##############", "##############", "##############", "##############"]);
  if (rank === 5) stamp(10, 1, "#ffd23f", ["#....##....#", "##..####..##", "############", "############", "############"]);
  tierBadges.set(id, canvas.toDataURL());
  return tierBadges.get(id);
}
const tierImage = (id, className = "tier-badge") => `<img class="${className}" src="${tierBadge(id)}" alt="${TIER_LIST.find((tier) => tier.id === id)?.name || ""}" />`;
const progressBar = (value, max) => `<progress max="${max}" value="${Math.min(max, value)}"></progress>`;
const waitingNote = '<p class="progress-note">서버에 연결하는 중입니다.</p>';

/* ---------- 랭킹전 ---------- */

// 랭킹전은 Google 계정으로만 한다. 연결 상태를 아직 모르면 막지 않는다(서버가 다시 확인한다).
const rankNeedsGoogle = () => !state.googleProfile && !progressUi.data?.saved && (state.googleConfigReady || Boolean(progressUi.data));
function renderRankButton() { $("rankButton").setAttribute("aria-disabled", String(rankNeedsGoogle())); }
function openRankScreen() {
  if (rankNeedsGoogle()) { toast("랭킹전은 Google 계정을 연결해야 할 수 있습니다."); return; }
  showScreen("rankScreen");
  if (window.OnlineGame?.connected) { window.OnlineGame.send("progress.get"); window.OnlineGame.send("rooms.list"); }
  renderRankScreen();
}
function renderRankScreen() {
  if (!$("rankScreen")) return;
  const rank = progressUi.data?.rank, match = progressUi.match;
  const now = TIER_LIST.findIndex((tier) => tier.id === rank?.tier);
  const button = match?.waiting
    ? '<button type="button" class="primary-button rank-start" disabled>매칭 중</button>'
    : '<button type="button" class="primary-button rank-start" data-rank-start>빠른 매치</button>';
  setMarkup($("rankMe"), rank
    ? `<div class="rank-now">${tierImage(rank.tier, "tier-badge is-big")}<div><b>${rank.tierName}</b><span>MMR ${rank.mmr}</span></div></div>
      <div class="rank-next">${rank.to ? `${progressBar(rank.mmr - rank.from, rank.to - rank.from)}<span>${rank.nextName}까지 ${rank.to - rank.mmr}</span>` : "<span>가장 높은 티어입니다.</span>"}</div>
      <ol class="rank-ladder">${TIER_LIST.map((tier, index) => `<li class="${index === now ? "is-now" : index > now ? "is-later" : ""}">${tierImage(tier.id)}<span>${tier.name}</span></li>`).join("")}</ol>
      ${button}<p class="progress-note">12명이 30분 동안 합니다. 자리가 남으면 티어에 맞는 봇이 들어옵니다.${rank.tier === "master" ? " 마스터 티어의 봇은 스스로 배우는 AI가 지휘합니다." : ""}</p>`
    : waitingNote);
  for (const tab of document.querySelectorAll("[data-rank-tab]")) tab.setAttribute("aria-selected", String(tab.dataset.rankTab === progressUi.rankTab));
  const points = progressUi.rankTab === "points";
  const rows = points ? state.onlineRanking.slice(0, 10) : progressUi.ranks;
  setMarkup($("rankBoard"), `${rows.length
    ? `<ol class="rank-rows">${rows.map((row, index) => `<li class="${row.isSelf || row.id === state.accountId ? "is-me" : ""}"><b>${index + 1}</b>${avatarMarkup(row.nickname, null, "rank-avatar", row.frame, "", row.look)}<span>${nameMark(row.nickname, row.look)}</span>${points ? "" : tierImage(row.tier)}<strong>${Number(points ? row.score || 0 : row.mmr).toLocaleString()}${points ? "P" : ""}</strong></li>`).join("")}</ol>`
    : `<p class="progress-note">${points ? "아직 점수를 얻은 사람이 없습니다." : "아직 랭킹전을 한 사람이 없습니다."}</p>`}
    ${points ? '<p class="progress-note">이기면 받습니다. 마피아 100P, 시민 20P</p>' : ""}`);
}
const isMatching = () => Boolean(progressUi.match?.waiting);
// 매칭 안내. 어느 화면에서나 위쪽 가운데에 보이고, 연습 중에는 게임 화면을 가리지 않게 안내창 맨 위에 붙는다.
function renderMatchStatus() {
  const matching = isMatching(), panel = $("matchPanel"), changed = panel.classList.contains("hidden") === matching;
  document.body.classList.toggle("is-matching", matching);
  panel.classList.toggle("hidden", !matching);
  if (matching) {
    const seconds = Math.floor((Date.now() - progressUi.matchSince) / 1000), two = (value) => String(value).padStart(2, "0");
    setMarkup($("matchPanelTime"), `${two(Math.floor(seconds / 60))} : ${two(seconds % 60)}`);
    setMarkup($("matchPanelCount"), `대기 인원 ${progressUi.match.count} / ${progressUi.match.players}`);
  }
  const home = state.tutorialMode ? $("tutorialGuide") : document.body, moved = panel.parentElement !== home;
  if (moved) home.prepend(panel);
  if (state.tutorialMode && (changed || moved)) layoutTutorial();
}
function leaveQueue() {
  if (!isMatching()) return;
  progressUi.match = null;
  window.OnlineGame?.send("match.leave");
  renderRankScreen();
  renderMatchStatus();
}
// 방에 들어가면 매칭이 멈추므로 먼저 묻는다.
function askLeaveQueue(next) {
  if (!isMatching()) { next(); return; }
  openModal({
    title: "매칭 취소", body: "<p>지금 랭킹전 매칭 중입니다. 매칭을 취소할까요?</p>", confirmText: "매칭 취소", cancelText: "계속 찾기",
    onConfirm: () => { leaveQueue(); next(); },
  });
}
function applyMatch(message) {
  if (message.result) { showRankResultLater(message.result); return; }
  if (message.waiting && !isMatching()) progressUi.matchSince = progressUi.rejoinSince || Date.now();
  progressUi.rejoinSince = 0;
  progressUi.match = message.waiting ? message : null;
  renderRankScreen();
  renderMatchStatus();
}
function rankResultMarkup(result) {
  const tier = TIER_LIST.find((item) => item.id === result.tier);
  return `<div class="rank-result${result.tierUp ? " is-up" : ""}">${tierImage(result.tier, "tier-badge is-big")}<div><b>${result.tierUp ? `${tier.name} 승급!` : tier.name}</b><span>MMR ${result.after} <em class="${result.delta < 0 ? "is-down" : ""}">${result.delta < 0 ? "−" : result.delta ? "+" : ""}${Math.abs(result.delta) || ""}</em></span></div></div>`;
}
// 탈락한 뒤 먼저 나온 판이 끝났을 때
function showRankResultLater(result) {
  if (state.screen === "gameScreen" || jobPicker.mode || !$("modalBackdrop").classList.contains("hidden")) { toast(`먼저 나온 랭킹전에서 ${result.won ? "이겼습니다" : "졌습니다"}. MMR ${result.after}`); return; }
  openModal({ title: result.won ? "랭킹전 승리" : "랭킹전 패배", kicker: "먼저 나온 판의 결과", body: rankResultMarkup(result), confirmText: "확인", hideCancel: true });
}
function leaveRankedRoom() {
  if (state.room) sendLeaveRoom(state.room.id);
  closePrep();
  resetToRoomList();
}

/* ---------- 미션 ---------- */

function openMissionScreen(tab = progressUi.missionTab) {
  progressUi.missionTab = tab;
  showScreen("missionScreen");
  if (window.OnlineGame?.connected) window.OnlineGame.send("progress.get");
  renderMissionScreen();
  $("missionBody").scrollTop = 0;
}
function leftUntil(at) {
  const minutes = Math.max(1, Math.ceil((at - Date.now()) / 60_000));
  return minutes >= 1440 ? `${Math.floor(minutes / 1440)}일 뒤 바뀝니다` : minutes >= 60 ? `${Math.floor(minutes / 60)}시간 뒤 바뀝니다` : `${minutes}분 뒤 바뀝니다`;
}
function missionRow(slot, item) {
  const done = item.count >= item.need;
  const buttons = item.got ? "<i>받음</i>"
    : done ? `<button type="button" class="primary-button" data-mission-claim="${item.id}" data-slot="${slot}">받기</button>`
      : "";
  return `<li class="${item.got ? "is-got" : done ? "is-done" : ""}"><b>${item.text}</b><span class="mission-stars">★ ${item.stars}</span>${progressBar(item.count, item.need)}<span class="mission-count">${item.count} / ${item.need}</span>${buttons ? `<div class="mission-buttons">${buttons}</div>` : ""}</li>`;
}
const skinSample = (skin) => `<span class="skin-sample" data-skin="${skin}" aria-hidden="true"><i></i></span>`;
function renderMissionScreen() {
  if (!$("missionScreen")) return;
  const data = progressUi.data;
  const ready = data ? [...data.day, ...data.week].filter((item) => !item.got && item.count >= item.need).length : 0;
  const passReady = data ? data.levels.filter((level) => level.open && !level.got).length : 0;
  for (const [id, count] of [["missionTabCount", ready], ["passTabCount", passReady]]) {
    $(id).textContent = count || "";
    $(id).classList.toggle("hidden", !count);
  }
  for (const tab of document.querySelectorAll("[data-mission-tab]")) tab.setAttribute("aria-selected", String(tab.dataset.missionTab === progressUi.missionTab));
  if (!data) { setMarkup($("missionBody"), waitingNote); return; }
  const body = {
    basic: () => `<h2>오늘 <small>${leftUntil(data.dayEndsAt)}</small></h2><ul class="mission-list">${data.day.map((item) => missionRow("day", item)).join("")}</ul>
      <h2>이번 주 <small>${leftUntil(data.weekEndsAt)}</small></h2><ul class="mission-list">${data.week.map((item) => missionRow("week", item)).join("")}</ul>
      <p class="progress-note">5명 이상 모인 게임에서만 올라갑니다. 봇도 포함됩니다.</p>`,
    pass: () => {
      const next = data.levels.find((level) => !level.open);
      return `<div class="pass-head"><b>★ ${data.stars}</b>${next ? `${progressBar(data.stars - (next.level - 1) * data.levelStars, data.levelStars)}<span>다음 보상까지 ★ ${next.level * data.levelStars - data.stars}</span>` : "<span>모든 단계를 열었습니다.</span>"}</div>
        <ol class="pass-levels">${data.levels.map((level) => `<li class="${level.got ? "is-got" : level.open ? "is-done" : ""}"><small>${level.level}단계</small>${level.reward === "ticket" ? '<span class="job-ticket" aria-hidden="true">♟</span>' : skinSample(level.reward)}<b>${level.name}</b>${level.got ? "<i>받음</i>" : level.open ? `<button type="button" class="primary-button" data-pass-claim="${level.level}">받기</button>` : `<i>★ ${level.level * data.levelStars}</i>`}</li>`).join("")}</ol>`;
    },
    jobs: () => `${data.tickets ? `<p class="progress-note"><b>직업 선택권 ${data.tickets}장</b> · 직업을 눌러 바로 열 수 있습니다.</p>` : ""}<ul class="mission-list">${Object.entries(data.jobs).sort(([, a], [, b]) => Number(a.open) - Number(b.open) || b.count / b.need - a.count / a.need)
      .map(([id, job]) => `<li class="mission-job ${job.open ? "is-got" : "is-locked"}"><button type="button" data-open-codex="${id}"><img src="${JOB_ART.portrait(id)}" alt="" /><b>${jobLabel(id)}</b><span>${job.text}</span>${job.open ? "<i>얻음</i>" : `${progressBar(job.count, job.need)}<span class="mission-count">${job.count} / ${job.need}</span>`}</button></li>`).join("")}</ul>`,
  }[progressUi.missionTab]();
  setMarkup($("missionBody"), body);
}
function applyProgress(data) {
  if (!data) return;
  // 게스트로 있다가 Google 계정을 연결하면 다른 사람의 기록이 되므로 견주지 않는다.
  const before = progressUi.data?.owner === data.owner ? progressUi.data : null;
  progressUi.data = data;
  checkTheme();
  // 소개 페이지에서 세계를 누르고 온 사람에게는 그 세계를 바로 보여 준다. 산 세계면 그 테마로 바꾼다.
  const world = /^#world-([a-z]+)$/.exec(location.hash)?.[1];
  if (Object.hasOwn(SKINS.WORLDS, world || "") && state.screen === "homeScreen") { history.replaceState(null, "", location.pathname); pickTheme(world); }
  if (location.hash === "#skins" && state.screen === "homeScreen") { history.replaceState(null, "", location.pathname); void showSkinStore("mine"); }
  if (data.skin !== document.documentElement.dataset.skin) applySkin(data.skin);
  if (JSON.stringify(before?.looks) !== JSON.stringify(data.looks)) { updateProfileUI(); MUSIC.follow(); }
  const opened = before ? Object.keys(data.jobs).filter((id) => data.jobs[id].open && before.jobs[id] && !before.jobs[id].open) : [];
  // 선택권으로 연 직업은 보고 있는 창에서 바로 나타난다.
  if (opened.includes(jobPicker.openedId)) { playSfx("fanfare"); FX.win(JOB_ART.color(jobPicker.openedId)); }
  progressUi.newJobs.push(...opened.filter((id) => id !== jobPicker.openedId && !progressUi.newJobs.includes(id)));
  jobPicker.openedId = "";
  renderRankButton();
  renderRankScreen();
  renderMissionScreen();
  renderSettingsScreen();
  renderJobPicker();
  renderPromo();
  celebrateNewJobs();
}
function applyReward(message) {
  if (message.jobId) { jobPicker.openedId = message.jobId; return; }
  if (message.stars) toast(`별 ${message.stars}개를 받았습니다.`);
  else if (message.item === "ticket") toast("직업 선택권을 받았습니다. 직업 탭에서 쓸 수 있습니다.");
  else if (message.item) toast("새 스킨을 설정의 보관함에 넣었습니다.");
  if (message.stars) { playSfx("coin"); FX.pop($("missionBody"), "#ffd23f", { count: 30, power: 420 }); }
  else if (message.item) { playSfx("fanfare"); FX.win(); }
}
// 새로 얻은 직업은 게임이 끝나 다른 창이 없을 때 하나씩 보여 준다.
function celebrateNewJobs() {
  if (!progressUi.newJobs.length || state.screen === "gameScreen" || state.tutorialMode || jobPicker.mode || !$("modalBackdrop").classList.contains("hidden")) return;
  const id = progressUi.newJobs.shift();
  openCodex(id, true);
  playSfx("fanfare");
  FX.win(JOB_ART.color(id));
}

/* ---------- 메인화면 홍보 ---------- */

// 미션과 패스로 얻는 것을 메인화면에서 번갈아 보여 준다. 누르면 그 자리로 간다.
const promo = { slides: [], index: 0, timer: 0, stage: null, shown: "" };
function promoSlides() {
  const data = progressUi.data;
  if (!data) return [];
  const slides = [];
  const tasks = [...data.day.map((item) => ({ ...item, tag: "오늘의 미션" })), ...data.week.map((item) => ({ ...item, tag: "이번 주 미션" }))];
  const isReady = (item) => !item.got && item.count >= item.need;
  const task = tasks.find(isReady) || tasks.find((item) => !item.got) || tasks[0];
  const next = data.levels.find((level) => level.open && !level.got) || data.levels.find((level) => !level.got && level.reward !== "ticket") || data.levels.find((level) => !level.got);
  const locked = Object.entries(data.jobs).filter(([, job]) => !job.open).sort(([, a], [, b]) => b.count / b.need - a.count / a.need);
  const dayTurn = Math.floor(Date.now() / 86_400_000);
  for (const [id, job] of [locked[0], locked[1 + dayTurn % Math.max(1, locked.length - 1)]].filter(Boolean)) slides.push({ key: `job-${id}`, job: id, tag: "새 직업", title: jobLabel(id), text: job.text, value: job.count, need: job.need, go: () => openCodex(id) });
  if (next) slides.splice(1, 0, { key: `pass-${next.level}`, skin: next.reward, tag: `패스 ${next.level}단계`, title: next.name, text: next.open ? "지금 받을 수 있습니다" : `별 ${next.level * data.levelStars - data.stars}개를 더 모으면 받습니다`, value: Math.min(data.stars, next.level * data.levelStars), need: next.level * data.levelStars, go: () => openMissionScreen("pass") });
  // 받을 별이 있으면 맨 앞에 나온다. 미션 창은 이 배너로만 들어가므로 다 받은 뒤에도 남겨 둔다.
  if (task) slides.splice(isReady(task) ? 0 : 1, 0, { key: `task-${task.id}`, star: task.stars, tag: task.tag, title: task.text, text: task.got ? "모두 받았습니다" : isReady(task) ? "다 했습니다. 별을 받으세요" : `하면 별 ${task.stars}개를 받습니다`, value: task.count, need: task.need, go: () => openMissionScreen("basic") });
  // 배너의 마지막은 스킨 상점이다. 지금 테마의 보스가 먼저이고, 기본 테마면 아직 사지 않은 테마의 보스가 날마다 바뀌어 나온다.
  const bosses = data.looks?.bosses || [], worldOf = (item) => item.id.split("-")[1], asked = new URLSearchParams(location.search).get("style"), near = bosses.some((item) => worldOf(item) === asked) && !hasTheme(asked) ? bosses.filter((item) => worldOf(item) === asked) : uiStyle() === SKINS.FREE ? bosses.filter((item) => !hasTheme(worldOf(item))) : bosses.filter((item) => worldOf(item) === uiStyle()), list = near.length ? near : bosses, boss = list[dayTurn % list.length];
  // 어떤 세계의 그림이 붙은 주소로 왔으면 그 세계를 맨 앞에 보여 준다.
  if (boss) { slides.splice(worldOf(boss) === asked ? 0 : slides.length, 0, { key: `shop-${boss.id}`, boss: boss.id.slice(5), tag: "스킨 상점", title: data.looks.bossSale ? boss.names[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))] : `${SKINS.WORLDS[worldOf(boss)]} 이야기`, text: data.looks.bossSale ? "보스 스킨과 보스 테마곡" : "캐릭터를 사면 이야기와 테마, 음악이 열립니다", go: () => showSkinStore(worldOf(boss), data.looks.bossSale ? boss.id : "") }); return slides; }
  const faces = ["pink-mochi", "pirate-marie", "cyber-neon", "horror-eve", "space-luna", "dungeon-serena", "dev-ruby"], face = faces[dayTurn % faces.length];
  slides.push({ key: `shop-${face}`, face, tag: "스킨 상점", title: "다른 테마의 캐릭터", text: "내 얼굴과 이름표, 승리 장면을 바꿉니다", go: () => showSkinStore(face.split("-")[0]) });
  return slides;
}
function renderPromo(step = 0) {
  promo.slides = promoSlides();
  $("promo").classList.toggle("hidden", !promo.slides.length);
  const visible = promo.slides.length && state.screen === "homeScreen" && !jobPicker.mode;
  clearTimeout(promo.timer);
  if (!visible) { promo.stage?.stop(); promo.shown = ""; return; }
  promo.index = (promo.index + step + promo.slides.length) % promo.slides.length;
  promo.timer = setTimeout(() => renderPromo(document.hidden ? 0 : 1), 6_500);
  const slide = promo.slides[promo.index];
  $("promo").dataset.kind = slide.job ? "job" : slide.boss ? "boss" : slide.skin || slide.face ? "skin" : "star";
  $("promo").style.setProperty("--promo-color", slide.job ? JOB_ART.color(slide.job) : slide.skin === "ticket" ? "#ffd23f" : slide.skin ? "#5ad1ff" : "#ffd23f");
  setMarkup($("promoDots"), promo.slides.map((item, index) => `<button type="button" data-promo="${index}" aria-label="${index + 1}번째 보기" aria-pressed="${index === promo.index}"></button>`).join(""));
  setMarkup($("promoCopy"), `<i>${slide.tag}</i><b>${slide.title}</b><span>${slide.text}</span>${slide.face || slide.boss ? "" : progressBar(slide.value, slide.need)}`);
  if (promo.shown === slide.key) return;
  promo.shown = slide.key;
  $("promoStage").classList.toggle("hidden", !slide.job);
  setMarkup($("promoPicture"), slide.job ? "" : slide.boss ? `<img class="promo-boss" src="./assets/boss/face/${slide.boss}.webp" alt="" />` : slide.face ? `<img class="promo-face" src="./assets/cast/face/${slide.face}.webp" alt="" />` : slide.skin === "ticket" ? '<span class="job-ticket">♟</span>' : slide.skin ? skinSample(slide.skin) : `<span class="promo-star">★<small>${slide.star}</small></span>`);
  if (slide.job) { promo.stage ||= JOB_ART.createStage($("promoStage")); promo.stage.play(slide.job); } else promo.stage?.stop();
  // 새 내용이 빛과 함께 미끄러져 들어온다.
  $("promoCard").classList.remove("is-in");
  void $("promoCard").offsetWidth;
  $("promoCard").classList.add("is-in");
}

/* ---------- 직업 고르기와 직업 도감 ---------- */

const JOB_STORIES = Object.freeze({
  random: "게임이 시작될 때 정해집니다. 아직 얻지 못한 직업도 나올 수 있습니다.",
  civilian: "특별한 능력이 없습니다.",
  pirate: "모두에게 보이는 골드 4개를 찾아다니며 코인을 모으고, 250m 안에 있는 사람의 코인을 빼앗습니다.",
  trader: "나만 보이는 골드를 모아 코인으로 바꾸고, 2분마다 한 사람에게 코인을 보냅니다.",
  astronaut: "게임에 한 번, 최대 3분 동안 우주정거장에 숨습니다. 그동안 채팅과 투표만 할 수 있습니다.",
  streamer: "7분마다 2분 동안 방송합니다. 그동안 내 위치와 주위 250m의 핀을 모두가 봅니다.",
  impersonator: "살아 있는 다른 사람의 이름과 사진으로 채팅합니다.",
  power_worker: "정전을 멀리서 바로 고칩니다. 마피아라면 게임 중반부터 멀리서 정전을 일으킵니다.",
  agitator: "지도에서 고른 곳의 행인이 더 멀리 보게 합니다. 마피아라면 가까운 곳만 보게 합니다.",
  social_admin: "목격 글을 찾아 지우고, 채팅 맨 위에 글을 고정합니다. 시민이라면 행인의 제보가 조금 더 빨리 올라옵니다.",
  politician: "투표할 때 2표를 씁니다.",
  bus_union: "모든 버스를 잠시 멈춥니다.",
  racer: "버스가 2배 빠릅니다.",
  influencer: "고른 곳에 행인을 늘립니다. 행인이 많으면 사건을 볼 가능성이 커집니다.",
  bomber: "고른 칸에 18초 뒤 터지는 폭탄을 놓습니다. 폭탄은 모두에게 보이고, 터질 때 그 칸에 있으면 죽을 수 있습니다.",
  doctor: "탈락한 사람을 한 번 되살립니다. 마피아를 되살리면 마피아라는 것이 모두에게 알려집니다.",
  ninja: "25초 동안 지도에서 사라집니다. 한 번 쓸 수 있습니다.",
  warden: "고른 사람을 2분 동안 멈춥니다. 그 사람의 위치가 모두에게 보입니다.",
  herbalist: "나에게만 보이는 약초를 캐면, 나를 암살한 마피아에게 피가 더 묻습니다.",
  game_master: "마피아와 틱택토를 한 번 둡니다. 지면 암살되고, 이기면 아무 일도 없습니다. 마피아가 쓰면 시민과 두고, 지는 사람이 암살됩니다. 35초 안에 두지 않은 사람은 누구든 암살됩니다.",
  architect: "지도에 있는 시설 한 곳을 골라 원하는 곳으로 옮깁니다. 두 번 쓸 수 있습니다.",
  dimension_walker: "지도에서 고른 곳으로 순간이동합니다.",
  dimension_exiler: "고른 사람을 원하는 곳으로 보냅니다.",
  dimension_swapper: "고른 사람과 자리를 바꿉니다. 마피아는 암살하고 1분 동안 쓸 수 없습니다.",
  earth_transcender: "고른 칸에 있는 사람을 1분 30초 동안 멈춥니다. 나는 움직일 수 있습니다.",
  sky_transcender: "시설과 화장실을 1분 30초 동안 모두 멈춥니다.",
  clown: "고른 4칸을 1분 동안 뒤섞습니다. 그곳의 사람도 함께 옮겨집니다.",
  martial_artist: "250m 안에 있는 한 사람을 한 번 암살합니다. 누가 될지는 고를 수 없습니다.",
  sniper: "세로 2칸 안에 있는 사람을 한 번에 모두 암살합니다. 마피아가 쓰면 칸을 고를 수 없고 무작위로 맞습니다.",
  watcher: "고른 칸에 있는 사람이 게임이 끝날 때까지 모두에게 보입니다. 마피아가 쓰면 반대로 그 칸에 있는 사람의 위치가 시민에게 안 보입니다.",
  illusionist: "다음 위치 기록이 남을 때, 내가 고른 곳에 있는 것처럼 보입니다. 그다음 기록부터는 진짜 자리가 보입니다.",
  usermon_master: "500m 안의 사람을 모아 두었다가, 한 명을 골라 내 곁으로 부릅니다. 시민에게는 모은 사람의 이름이 안 보입니다.",
  stage_fighter: "비급이 있는 곳에 가면 얻고, 원할 때 씁니다. 산셴부는 순간이동하고, 랑쓰티치오는 가까운 한 사람을 날려 보내고, 룽둥쾅은 가까운 2칸을 잠시 봉쇄합니다.",
});
// 대기실에서만 열리고, 게임이 시작되거나 방에서 나오면 닫힌다. 열려 있는 동안 뒤의 화면은 누를 수 없다.
function canChooseJob(member, room = state.room) {
  return Boolean(member && isOnlineRoom() && !room.gameActive && !room.randomJobs
    && (member.id === state.userId || (room.hostId === state.userId && member.isBot)));
}
function openJobPicker(memberId, mode = "pick") {
  const member = state.room?.members.find((candidate) => candidate.id === memberId);
  if (!canChooseJob(member)) return;
  Object.assign(jobPicker, { mode, memberId, isNew: false, jobId: member.randomJob ? "random" : member.jobId || "civilian" });
  showJobPicker();
}
function openCodex(jobId = "civilian", isNew = false) {
  Object.assign(jobPicker, { mode: "codex", memberId: "", jobId, isNew });
  showJobPicker();
}
function showJobPicker() {
  $("jobPicker").classList.remove("hidden");
  renderPromo();
  blockBehindJobPicker(true);
  renderJobPicker();
  $("jobPickerList").scrollTop = 0;
  const card = $("jobPickerList").querySelector(".is-chosen");
  if (card) { card.focus({ preventScroll: true }); card.scrollIntoView({ block: "nearest" }); }
}
function closeJobPicker() {
  if (!jobPicker.mode) return;
  jobPicker.mode = "";
  jobPicker.stage?.stop();
  renderPromo();
  $("jobPicker").classList.add("hidden");
  blockBehindJobPicker(false);
}
function blockBehindJobPicker(open) {
  // 확인 창은 직업 선택 창보다 위에 뜨므로 막지 않는다.
  for (const element of document.body.children) if (!["jobPicker", "matchPanel", "rankPrep", "modalBackdrop", "toast", "fxLayer"].includes(element.id)) element.inert = open;
}
function renderJobPicker() {
  if (!jobPicker.mode) return;
  const { mode, jobId } = jobPicker, room = state.room, codex = mode === "codex", ranked = mode === "ranked";
  const member = codex ? null : room?.members.find((candidate) => candidate.id === jobPicker.memberId);
  if (!codex && !canChooseJob(member, room)) { closeJobPicker(); return; }
  const chosen = member ? (member.randomJob ? "random" : member.jobId || "civilian") : "";
  const jobs = progressUi.data?.jobs || {}, tickets = progressUi.data?.tickets || 0;
  const isLocked = (id) => Boolean((codex || member.id === state.userId) && jobs[id] && !jobs[id].open);
  const markOf = (id) => codex ? "" : id === chosen ? "선택함" : (room.bannedJobs || []).includes(id) ? "금지" : ranked ? (room.prep?.takenJobs || []).includes(id) ? "다른 사람" : ""
    : id !== "civilian" && id !== "random" && room.members.some((candidate) => candidate.id !== member.id && candidate.jobId === id) ? "다른 사람" : "";
  $("jobPickerTitle").textContent = jobPicker.isNew ? "새 직업을 얻었습니다!" : codex ? "직업 도감" : member.id === state.userId ? "내 직업 고르기" : `${member.nickname} 직업 고르기`;
  $("jobPicker").dataset.mode = mode;
  // 게임에서 고를 때는 랜덤도 있다.
  const list = [...(codex ? [] : [["random", "랜덤"]]), ...JOB_OPTIONS];
  const focused = document.activeElement?.dataset?.pickJob;
  const changed = setMarkup($("jobPickerList"), list.map(([id, label]) => {
    const locked = isLocked(id), mark = markOf(id);
    return `<button type="button" class="job-card${id === jobId ? " is-chosen" : ""}${locked ? " is-locked" : ""}${mark && id !== chosen ? " is-taken" : ""}" data-pick-job="${id}" aria-pressed="${id === jobId}"><img src="${JOB_ART.portrait(id)}" alt="" /><b>${label}</b>${mark ? `<i>${mark}</i>` : ""}${locked && !mark ? '<i class="job-card-lock">잠김</i>' : ""}</button>`;
  }).join(""));
  if (changed && focused) $("jobPickerList").querySelector(`[data-pick-job="${focused}"]`)?.focus({ preventScroll: true });

  const locked = isLocked(jobId), mission = locked ? jobs[jobId] : null, mark = markOf(jobId);
  const label = jobId === "random" ? "랜덤" : jobLabel(jobId);
  setMarkup($("jobStageInfo"), `<p>${esc(JOB_STORIES[jobId])}</p>${mission ? `<div class="job-mission"><b>얻는 방법</b><span>${mission.text}</span>${progressBar(mission.count, mission.need)}<span class="mission-count">${mission.count} / ${mission.need}</span></div>` : ""}`);
  const confirm = $("jobPickerConfirm");
  const [text, action] = locked ? (tickets ? [`직업 선택권으로 열기 (${tickets}장)`, "open"] : [codex ? "" : "아직 얻지 못했습니다", ""])
    : codex ? ["", ""]
      : mark && mark !== "선택함" ? [mark === "금지" ? ranked ? "이번 판에 금지된 직업입니다" : "방장이 금지한 직업입니다" : "다른 사람이 골랐습니다", ""]
        : ["이 직업으로 하기", ranked ? "next" : "pick"];
  confirm.textContent = text;
  confirm.dataset.action = action;
  confirm.disabled = !action;
  confirm.classList.toggle("hidden", codex && !action);
  $("jobPickerTry").classList.toggle("hidden", !codex);
  $("jobStageName").textContent = label;
  $("jobStageLock").classList.toggle("hidden", !locked);
  jobPicker.stage ||= JOB_ART.createStage($("jobStage"));
  if (jobPicker.stage.play(jobId)) restartJobNameEffect();
}
function restartJobNameEffect() {
  const name = $("jobStageName");
  name.classList.remove("is-in");
  void name.offsetWidth;
  name.classList.add("is-in");
}
// 캐릭터가 내려와 땅을 밟는 소리. 게임 소리 크기를 따른다.
function playJobSound() {
  const loud = gameSoundVolume("click");
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!loud || !Context) return;
  const audio = jobPicker.audio ||= new Context();
  if (audio.state === "suspended") audio.resume().catch(() => {});
  const tone = (type, from, to, at, length, level) => {
    const wave = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime + at;
    wave.type = type;
    wave.frequency.setValueAtTime(from, start);
    wave.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(loud * level, start);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    wave.connect(gain).connect(audio.destination);
    wave.start(start);
    wave.stop(start + length);
  };
  tone("triangle", 1100, 160, 0, .4, .5);
  tone("square", 130, 42, .42, .24, .9);
  [523, 659, 784, 1047].forEach((note, index) => tone("square", note, note * 1.001, .5 + index * .07, .15, .28));
}
function handleJobPickerClick(event) {
  const card = event.target.closest("[data-pick-job]");
  if (card) {
    const again = card.dataset.pickJob === jobPicker.jobId;
    jobPicker.jobId = card.dataset.pickJob;
    const locked = card.classList.contains("is-locked");
    // 랭킹전은 시간이 다 되면 바로 시작하므로 누르는 대로 골라 둔다.
    if (jobPicker.mode === "ranked" && !locked && !again && ![...(state.room.bannedJobs || []), ...(state.room.prep?.takenJobs || [])].includes(jobPicker.jobId)) onlineSend("room.job.select", { jobId: jobPicker.jobId, playerId: state.userId });
    renderJobPicker();
    if (again && jobPicker.stage.play(jobPicker.jobId, true)) restartJobNameEffect();
    playJobSound();
    return;
  }
  if (event.target.closest("#jobPickerClose")) {
    closeJobPicker();
    celebrateNewJobs();
    return;
  }
  if (event.target.closest("#jobPickerTry")) {
    closeJobPicker();
    startTutorial(`job-${jobPicker.jobId}`);
    return;
  }
  const action = event.target.closest("#jobPickerConfirm")?.dataset.action;
  if (action === "open") onlineSend("job.open", { jobId: jobPicker.jobId });
  else if (action === "next") goToStartMap();
  else if (action === "pick" && onlineSend("room.job.select", { jobId: jobPicker.jobId, playerId: jobPicker.memberId })) closeJobPicker();
}

/* ---------- 연결 ---------- */

function setupProgress() {
  // 온라인 대전과 같이, 처음이면 참여 기록 안내에 먼저 동의를 받는다.
  $("rankButton").addEventListener("click", () => rankNeedsGoogle() ? openRankScreen() : enterMatchmaking(openRankScreen));
  $("settingsButton").addEventListener("click", openSettingsScreen);
  $("settingsScreen").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { settingsPage, language, autoMode, skinUse, photoUse, photoPick, uiStyleChoice } = button.dataset;
    if (settingsPage !== undefined) openSettingsPage(settingsPage);
    else if (language) LANG.choose(language);
    else if (autoMode) { storeWrite("blockout_auto_mode", autoMode); renderSettingsScreen(); }
    else if (photoPick !== undefined) $("wallpaperFile").click();
    else if (photoUse !== undefined) showWallpaper(true);
    else if (uiStyleChoice) { pickTheme(uiStyleChoice); renderSettingsScreen(); }
    else if (skinUse) useSkin(skinUse);
    else if (button.hasAttribute("data-skin-store")) void showSkinStore(progressUi.data?.looks?.owned.length ? "mine" : "");
  });
  $("wallpaperFile").addEventListener("change", (event) => {
    const [file] = event.target.files;
    event.target.value = "";
    if (file) void loadWallpaper(file);
  });
  $("codexButton").addEventListener("click", () => openCodex());
  $("promoCard").addEventListener("click", () => promo.slides[promo.index]?.go());
  $("promoDots").addEventListener("click", (event) => { const dot = event.target.closest("[data-promo]"); if (dot) renderPromo(Number(dot.dataset.promo) - promo.index); });
  $("jobPicker").addEventListener("click", handleJobPickerClick);
  $("rankPrep").addEventListener("click", handlePrepClick);
  $("rankScreen").addEventListener("click", (event) => {
    const tab = event.target.closest("[data-rank-tab]");
    if (tab) { progressUi.rankTab = tab.dataset.rankTab; renderRankScreen(); }
    else if (event.target.closest("[data-rank-start]")) { if (onlineSend("match.join")) audit("session.join", null); }
  });
  $("missionScreen").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { missionTab, missionClaim, slot, passClaim, openCodex: codexJob } = button.dataset;
    if (missionTab) openMissionScreen(missionTab);
    else if (missionClaim) onlineSend("mission.claim", { slot, id: missionClaim });
    else if (passClaim) onlineSend("pass.claim", { level: Number(passClaim) });
    else if (codexJob) openCodex(codexJob);
  });
  window.addEventListener("online:ready", (event) => {
    window.OnlineGame.send("progress.get");
    if (event.detail?.roomId || event.detail?.closing) progressUi.rejoinSince = 0;
    if (progressUi.rejoinSince) window.OnlineGame.send("match.join");
  });
  // 연결이 잠깐 끊긴 것이면 다시 연결됐을 때 이어서 찾는다. 다른 창에서 접속한 것이면 그 창에 맡긴다.
  window.addEventListener("online:status", (event) => {
    if (event.detail?.connected || !progressUi.match) return;
    progressUi.rejoinSince = isMatching() && event.detail?.code !== 4001 ? progressUi.matchSince : 0;
    progressUi.match = null;
    renderRankScreen();
    renderMatchStatus();
  });
  $("matchPanelCancel").addEventListener("click", leaveQueue);
  window.setInterval(() => { if (isMatching()) renderMatchStatus(); }, 500);
  window.addEventListener("online:progress", (event) => applyProgress(event.detail.progress));
  window.addEventListener("online:ranks", (event) => { progressUi.ranks = event.detail.ranks || []; renderRankScreen(); });
  window.addEventListener("online:match", (event) => applyMatch(event.detail));
  window.addEventListener("online:reward", (event) => applyReward(event.detail));
  // 고르지 못한 직업이면(다른 사람이 먼저 골랐으면) 지금 직업으로 되돌린다.
  window.addEventListener("online:error", () => {
    if (rankPrep.step === "ban") { rankPrep.choice = ""; renderPrep(); }
    if (jobPicker.mode !== "ranked") return;
    const own = state.room?.members.find((member) => member.id === state.userId);
    if (own) { jobPicker.jobId = own.randomJob ? "random" : own.jobId || "civilian"; renderJobPicker(); }
  });
  Object.assign(wallpaper, { photo: storeRead("blockout_wallpaper", ""), on: storeRead("blockout_wallpaper_on", "") === "1" });
  applyWallpaper();
  renderRankScreen();
  renderMissionScreen();
  renderSettingsScreen();
}
