"use strict";

// 랭킹전 준비 화면. 창이 아니라 화면 전체를 쓴다.
// 매칭 알림 → 네 방향이 돌아가며 직업 금지(모두 보임) → 직업 고르기 → 시작 위치 고르기(나만 보임)
const PREP_SIDE_NAMES = Object.freeze(["위쪽", "오른쪽", "아래쪽", "왼쪽"]);
const rankPrep = { step: "", choice: "", map: false, clock: 0, bans: "", turn: -1 };

const prepLeft = () => Math.max(0, Math.ceil((Number(state.room?.prep?.clientEndsAt || 0) - Date.now()) / 1000));
function prepSideOf(prep, id) { return Math.floor(prep.seats.findIndex((seat) => seat.id === id) / (prep.seats.length / prep.sides)); }
const jobNameOf = (id) => id === "random" ? "랜덤" : jobLabel(id);

function renderPrep() {
  const room = state.room, prep = room?.ranked && !room.gameActive ? room.prep : null;
  if (!prep) { closePrep(); return; }
  const screen = $("rankPrep");
  if (screen.classList.contains("hidden")) {
    screen.classList.remove("hidden");
    clearInterval(rankPrep.clock);
    rankPrep.clock = setInterval(renderPrepClock, 200);
    Object.assign(rankPrep, { step: "", choice: "", map: false, bans: "", turn: -1 });
  }
  const isNew = rankPrep.step !== prep.step;
  rankPrep.step = prep.step;
  screen.dataset.step = prep.step;
  screen.dataset.view = prep.step === "pick" ? (prep.ready ? "done" : rankPrep.map ? "map" : "job") : prep.step;
  blockBehindPrep(true);
  if (prep.step !== "pick" && jobPicker.mode === "ranked") closeJobPicker();
  if (prep.step === "intro") renderPrepIntro(room, prep, isNew);
  else if (prep.step === "ban") renderPrepBan(room, prep);
  else renderPrepPick(room, prep, isNew);
  renderPrepClock();
}
function closePrep() {
  if (!$("rankPrep") || $("rankPrep").classList.contains("hidden")) return;
  $("rankPrep").classList.add("hidden");
  clearInterval(rankPrep.clock);
  rankPrep.step = "";
  if (jobPicker.mode === "ranked") closeJobPicker();
  blockBehindPrep(false);
}
function blockBehindPrep(open) {
  document.documentElement.classList.toggle("prep-open", open);
  for (const element of document.body.children) if (!["rankPrep", "jobPicker", "modalBackdrop", "toast", "fxLayer"].includes(element.id)) element.inert = open;
}
function renderPrepClock() {
  const prep = state.room?.prep;
  if (!prep) return;
  const left = prepLeft(), clock = $("prepClock");
  if (clock.textContent !== String(left)) {
    clock.textContent = left;
    if (left <= 3 && left > 0 && prep.step !== "intro") { playSfx("tick"); FX.pop(clock, "#ff6b6b", { count: 8, power: 150, size: 7 }); }
  }
  clock.classList.toggle("is-short", left <= 5 && prep.step !== "intro");
  const mine = prep.step === "ban" && prepSideOf(prep, state.userId) === prep.turn;
  const title = prep.step === "intro" ? "매칭 완료" : prep.step === "ban" ? (mine ? "금지할 직업을 고르세요" : `${PREP_SIDE_NAMES[prep.turn]}이 고르는 중`)
    : prep.ready ? "준비 완료" : rankPrep.map ? "시작 위치를 고르세요" : "직업을 고르세요";
  if ($("prepTitle").textContent !== title) $("prepTitle").textContent = title;
}

/* ---------- 매칭 알림 ---------- */

function prepSeat(room, prep, seat, showBan = true) {
  const member = room.members.find((item) => item.id === seat.id);
  if (!member) return "";
  const own = member.id === state.userId, turn = prep.step === "ban" && prepSideOf(prep, seat.id) === prep.turn;
  const ban = !showBan ? "" : seat.ban ? `<span class="prep-ban is-set"><img src="${JOB_ART.portrait(seat.ban)}" alt="" /><i>${jobNameOf(seat.ban)} 금지</i></span>`
    : `<span class="prep-ban${turn && seat.ban === null ? " is-open" : ""}"><i>${seat.ban === "" ? "금지 안 함" : turn ? "고르는 중" : ""}</i></span>`;
  return `<li class="prep-seat${own ? " is-me" : ""}${turn && seat.ban === null ? " is-turn" : ""}" data-ui-color="--player-color:${playerUiColor(member.id, room.members)}">
    <span class="prep-person">${avatarMarkup(member.nickname, member.avatarUrl, "avatar-block", member.frame, "", member.look)}<b>${nameMark(member.nickname, member.look)}</b>${tierImage(member.tier)}</span>${ban}</li>`;
}
function renderPrepIntro(room, prep, isNew) {
  patchMarkup($("prepBody"), "intro", `<div class="prep-intro"><strong class="prep-big">게임 준비</strong><p>직업 금지, 직업 고르기, 시작 위치 고르기를 하고 바로 시작합니다.</p>
    <ol class="prep-crew">${prep.seats.map((seat) => prepSeat(room, prep, seat, false)).join("")}</ol></div>`);
  if (!isNew) return;
  playSfx("matched");
  FX.wash("#1d6bff", { alpha: .7, life: 1_600 });
  FX.beam("#bfe6ff", { alpha: .6, life: 1_100 });
  requestAnimationFrame(() => FX.pop(document.querySelector(".prep-big"), "#7fd4ff", { count: 44, power: 520, size: 16, life: 1_100 }));
}

/* ---------- 직업 금지 ---------- */

function renderPrepBan(room, prep) {
  const own = prep.seats.find((seat) => seat.id === state.userId);
  const mine = own && own.ban === null && prepSideOf(prep, own.id) === prep.turn;
  const banned = new Set(room.bannedJobs || []);
  if (banned.has(rankPrep.choice)) rankPrep.choice = "";
  const per = prep.seats.length / prep.sides;
  const sides = ["top", "right", "bottom", "left"].map((name, side) =>
    `<ol class="prep-side is-${name}${side === prep.turn ? " is-turn" : ""}">${prep.seats.slice(side * per, side * per + per).map((seat) => prepSeat(room, prep, seat)).join("")}</ol>`).join("");
  const cards = JOB_OPTIONS.filter(([id]) => id !== "civilian").map(([id, label]) =>
    `<button type="button" class="prep-job${banned.has(id) ? " is-banned" : ""}${rankPrep.choice === id ? " is-chosen" : ""}" data-ban-job="${id}" ${banned.has(id) || !mine ? "disabled" : ""}><img src="${JOB_ART.portrait(id)}" alt="" /><b>${label}</b></button>`).join("");
  patchMarkup($("prepBody"), "ban", `<div class="prep-table">${sides}
    <div class="prep-center"><div class="prep-jobs">${cards}</div>${rankPrep.choice ? `<p class="prep-story" aria-live="polite">${esc(JOB_STORIES[rankPrep.choice])}</p>` : ""}
      <div class="prep-actions"><button type="button" class="secondary-button" data-ban-skip ${mine ? "" : "disabled"}>금지 안 함</button><button type="button" class="primary-button prep-go is-ban" data-ban-confirm ${mine && rankPrep.choice ? "" : "disabled"}>${rankPrep.choice ? `${jobNameOf(rankPrep.choice)} 금지하기` : "금지할 직업 고르기"}</button></div></div></div>`);
  // 내가 금지한 직업에서만 붉은 빛이 터진다.
  const bans = prep.seats.map((seat) => seat.ban || "").join(",");
  if (bans !== rankPrep.bans) {
    const before = rankPrep.bans.split(",");
    prep.seats.forEach((seat, index) => {
      if (seat.id !== state.userId || !seat.ban || before[index] === seat.ban) return;
      FX.pop(document.querySelectorAll(".prep-table .prep-seat")[index]?.querySelector(".prep-ban"), "#ff4b5c", { count: 22, power: 300 });
      FX.pop(document.querySelector(`[data-ban-job="${seat.ban}"]`), "#ff4b5c", { count: 10, power: 140 });
    });
    rankPrep.bans = bans;
  }
  if (rankPrep.turn !== prep.turn) {
    rankPrep.turn = prep.turn;
    if (mine) { FX.wash("#ffb020", { alpha: .55 }); playSfx("turn"); }
  }
}

/* ---------- 직업과 시작 위치 ---------- */

function renderPrepPick(room, prep, isNew) {
  if (isNew) { FX.wash("#7a3cff", { alpha: .55, life: 1_400 }); FX.beam("#e2ccff", { alpha: .5 }); }
  const own = room.members.find((member) => member.id === state.userId);
  if (!prep.ready && !rankPrep.map) {
    patchMarkup($("prepBody"), "job", "");
    if (jobPicker.mode === "ranked") renderJobPicker();
    else openJobPicker(state.userId, "ranked");
    return;
  }
  if (jobPicker.mode === "ranked") closeJobPicker();
  blockBehindPrep(true);
  const jobId = own?.randomJob ? "random" : own?.jobId || "civilian";
  const spot = prep.start;
  const pin = spot ? `<g class="prep-pin" transform="translate(${spot.x / 10} ${spot.y / 10})"><circle class="prep-pin-wave" r="16"/><circle class="prep-pin-wave is-late" r="16"/><circle class="prep-pin-dot" r="7"/></g>` : "";
  const places = prep.places.map((place) => `<g class="prep-place" transform="translate(${place.x / 10} ${place.y / 10})"><circle r="9"/><text x="${place.x > 4_600 ? -13 : 13}" y="5" text-anchor="${place.x > 4_600 ? "end" : "start"}">${esc(place.name)}</text></g>`).join("");
  patchMarkup($("prepBody"), "map", `<div class="prep-place-layout"><div class="prep-map" id="prepMap"><svg viewBox="0 0 600 600" role="img" aria-label="시작 위치를 고르는 지도">${mapBaseMarkup(prep, places + pin)}</svg></div>
    <aside class="prep-mine"><img src="${JOB_ART.portrait(jobId)}" alt="" /><b>${jobNameOf(jobId)}</b><span>${spot ? shortDong(spot, prep) : "시작 위치를 고르지 않으면 아무 데서나 시작합니다."}</span>
      ${prep.ready ? '<p class="prep-wait" role="status">곧 게임이 시작됩니다</p>' : '<button type="button" class="secondary-button" data-prep-back>직업 다시 고르기</button><button type="button" class="primary-button prep-go" data-prep-ready>준비 완료</button>'}</aside></div>`);
}
function shortDong(point, prep) {
  const x = Math.min(11, Math.floor(point.x / 500)), y = Math.min(11, Math.floor(point.y / 500));
  return `${prep.legalDongs[prep.dongGrid[y][x]]}에서 시작`;
}
function handlePrepClick(event) {
  const prep = state.room?.prep;
  if (!prep) return;
  if (event.target.closest("#prepLeave")) {
    openModal({ title: "랭킹전에서 나가기", body: "<p>지금 나가면 20점이 깎입니다. 자리는 봇이 이어받습니다.</p>", confirmText: "나가기", onConfirm: leaveRankedRoom });
    return;
  }
  const card = event.target.closest("[data-ban-job]");
  if (card && !card.disabled) { rankPrep.choice = card.dataset.banJob; renderPrep(); return; }
  if (event.target.closest("[data-ban-confirm]") && rankPrep.choice) { onlineSend("room.ban", { jobId: rankPrep.choice }); return; }
  if (event.target.closest("[data-ban-skip]")) { onlineSend("room.ban", { jobId: "" }); return; }
  if (event.target.closest("[data-prep-back]")) { rankPrep.map = false; renderPrep(); return; }
  if (event.target.closest("[data-prep-ready]")) {
    if (onlineSend("room.ready")) FX.pop(event.target, "#6dffb0", { count: 34, power: 380 });
    return;
  }
  const map = event.target.closest("#prepMap svg");
  if (map && !prep.ready) {
    // 그림이 상자보다 작게 그려져도 누른 자리가 정확하도록 svg의 좌표계로 바꾼다.
    const spot = new DOMPoint(event.clientX, event.clientY).matrixTransform(map.getScreenCTM().inverse());
    if (spot.x < 0 || spot.x > 600 || spot.y < 0 || spot.y > 600) return;
    if (onlineSend("room.start.point", { x: Math.round(spot.x * 10), y: Math.round(spot.y * 10) })) { FX.ring(event.clientX, event.clientY, { color: "#ffe27a", size: 110 }); FX.burst(event.clientX, event.clientY, { color: "#ffd23f", count: 22 }); }
  }
}
// 직업을 정하면 지도에서 시작 위치를 고르러 간다.
function goToStartMap() { rankPrep.map = true; renderPrep(); }
