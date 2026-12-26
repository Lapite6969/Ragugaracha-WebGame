"use strict";

// 게임에서 일어난 일을 빛과 소리로 보여 준다. 내 화면에 이미 보이는 일만 다루므로 숨은 정보를 알려 주지 않는다.

/* ---------- 바탕과 창 ---------- */

const FX_WINDOWS = ".desk-window, .phone-app, .job-picker, .modal-backdrop, .tutorial-picker, .volume-panel, .game-action-picker, #ticTacToeWindow";
let lastTouchAt = -1e9;
function setupGameFx() {
  const desk = document.createElement("div");
  desk.className = "fx-desk";
  desk.setAttribute("aria-hidden", "true");
  desk.append(document.createElement("i"), document.createElement("i"), document.createElement("i"));
  document.querySelector(".app-shell").prepend(desk);
  const mood = document.createElement("div");
  mood.id = "fxMood";
  mood.setAttribute("aria-hidden", "true");
  document.body.append(mood);
  for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, () => { lastTouchAt = performance.now(); }, { passive: true, capture: true });
  // 내가 눌러서 열고 닫은 창만 소리를 낸다. AUTO나 게임이 스스로 여닫는 창은 조용하다.
  const shown = new Map();
  const watcher = new MutationObserver((records) => {
    let opened = false, closed = false;
    for (const { target } of records) {
      const now = !target.classList.contains("hidden");
      if (shown.get(target) === now) continue;
      shown.set(target, now);
      if (now) opened = true; else closed = true;
    }
    if ((opened || closed) && performance.now() - lastTouchAt < 700) playSfx(opened ? "open" : "close");
  });
  for (const element of document.querySelectorAll(FX_WINDOWS)) {
    shown.set(element, !element.classList.contains("hidden"));
    watcher.observe(element, { attributes: true, attributeFilter: ["class"] });
  }
  $("fxLevels").addEventListener("click", (event) => {
    const button = event.target.closest("[data-fx-level]");
    if (!button) return;
    FX.setLevel(button.dataset.fxLevel);
    FX.pop(button, "#8fe3ff", { count: 26, power: 300 });
  });
  window.addEventListener("fx:level", renderFxLevels);
  renderFxLevels();
}
function renderFxLevels() {
  for (const button of $("fxLevels").querySelectorAll("[data-fx-level]")) button.setAttribute("aria-pressed", String(button.dataset.fxLevel === FX.level));
}

/* ---------- 전체 화면 연출 ---------- */

// 가운데에서 빛이 번져 화면을 덮고, 걷힐 때는 앞으로 다가오며 사라진다.
function animateCutinLight(reveal) {
  const light = $("cutinLight");
  if (FX.level === "off" || typeof light?.animate !== "function") return Promise.resolve();
  const frames = FX.calm ? [{ opacity: 0 }, { opacity: 1 }]
    : reveal ? [{ opacity: 0, transform: "scale(1.5)", filter: "blur(14px)" }, { opacity: 1, transform: "none", filter: "none" }]
      : [{ clipPath: "circle(0% at 50% 48%)" }, { clipPath: "circle(76% at 50% 48%)" }];
  const animation = light.animate(reveal ? frames.reverse() : frames, { duration: FX.calm ? 320 : reveal ? 460 : 560, easing: reveal ? "ease-in" : "cubic-bezier(.3,.8,.3,1)", fill: "both" });
  const wide = window.innerWidth / 2, high = window.innerHeight * .48;
  if (!reveal) FX.ring(wide, high, { color: "#ffffff", size: Math.max(wide, high) * 1.2, width: 7, life: 640 });
  return new Promise((resolve) => setTimeout(() => { if (!reveal) animation.cancel(); else light.getAnimations().forEach((item) => item !== animation && item.cancel()); resolve(); }, FX.calm ? 330 : reveal ? 450 : 560));
}
function clearCutinLight() { $("cutinLight")?.getAnimations?.().forEach((item) => item.cancel()); }
const CUTIN_LIGHTS = { start: "#4c9bff", live: "#4c9bff", vote: "#ffc13d", voteEnd: "#b9cbff" };
function cutinEffects(kind, won) {
  if (kind === "end") { if (won) FX.win(); else FX.lose(); return; }
  const color = CUTIN_LIGHTS[kind] || "#ffffff", wide = window.innerWidth / 2, high = window.innerHeight * .48;
  playSfx("impact");
  FX.beam(color, { alpha: .5 });
  FX.ring(wide, high, { color, size: Math.min(wide, 420), width: 5, life: 900 });
  FX.burst(wide, high, { color, count: 60, power: 720, size: 15, life: 1_200 });
}

/* ---------- 게임에서 일어난 일 ---------- */

// 지도가 열려 있으면 내 핀에서, 아니면 화면 가운데에서 빛난다.
function ownSpot() {
  const pin = appWindowIsOpen("map") && document.querySelector("#gangnamMap .map-own-pin .map-person-halo, #gangnamMap .fx-wave.is-own");
  return FX.centerOf(pin) || { x: window.innerWidth / 2, y: window.innerHeight * .46 };
}
function setMood(mood) { for (const element of document.querySelectorAll("#fxMood, .fx-desk")) if ((element.dataset.mood || "") !== mood) element.dataset.mood = mood; }
const later = (next, before) => Number(next || 0) > Number(before || 0) + 500;
const newItems = (next, before, wanted = () => true) => { const known = new Set((before || []).map((item) => item.id)); return (next || []).filter((item) => item.id && !known.has(item.id) && wanted(item)); };

function gameEffects(previous, next) {
  const me = next.players.find((player) => player.id === state.userId), world = next.world || {};
  const danger = me?.alive && me.role === "citizen" && !next.ended && (next.mafiaNearUnseen || (next.nearbyPings || []).some((ping) => ping.kind === "mafia"));
  const dark = me?.alive && me.role === "citizen" && Boolean(world.facilities?.power?.active);
  setMood(next.ended || !me?.alive || state.screen !== "gameScreen" ? "" : world.frozenClientUntil > Date.now() ? "ice" : danger ? "danger" : dark ? "dark" : "");
  if (!previous || previous.startedAt !== next.startedAt || next.ended || !me || !gameIsOnScreen()) return;
  const was = previous.players.find((player) => player.id === me.id), old = previous.world || {};
  const spot = ownSpot(), color = JOB_ART.color(me.jobId) || "#ffd23f";
  const glow = (tone, sound, more = {}) => { playSfx(sound); FX.ring(spot.x, spot.y, { color: tone, size: 130, width: 4, life: 800 }); FX.burst(spot.x, spot.y, { color: tone, count: 26, power: 320, ...more }); };

  // 죽음과 되살아남
  const alive = new Map(previous.players.map((player) => [player.id, player.alive]));
  const died = next.players.filter((player) => !player.alive && alive.get(player.id));
  const back = next.players.filter((player) => player.alive && alive.get(player.id) === false);
  const killed = me.role === "mafia" && later(next.assassinationReadyAt, previous.assassinationReadyAt);
  if (was?.alive && !me.alive) { playSfx("dead"); FX.lose(); }
  else if (killed) { playSfx("slash"); FX.wash("#d00024", { alpha: .6, life: 900 }); FX.burst(spot.x, spot.y, { color: "#ff2d4d", count: 44, power: 520, sparks: .75 }); FX.beam("#ff8a9a", { alpha: .4, size: 120, life: 420 }); }
  else if (died.length) { playSfx("kill"); FX.wash("#8a1020", { alpha: .45, life: 1_400 }); }
  if (back.length) { playSfx("revive"); FX.wash("#ffe9a0", { alpha: .5, life: 1_600 }); }

  // 이동
  if (me.role === "mafia" && later(next.teleportReadyAt, previous.teleportReadyAt)) { glow("#c58bff", "teleport", { count: 40, power: 460 }); FX.beam("#d9b8ff", { alpha: .3 }); }
  if (me.alive && world.transit && !old.transit) playSfx("depart");
  if (world.lastTransitArrival?.at && Number(world.lastTransitArrival.at) !== Number(old.lastTransitArrival?.at || 0)) glow("#5ad1ff", "arrive");

  // 시설과 넓은 스킬
  const power = Boolean(world.facilities?.power?.active), water = Boolean(world.facilities?.water?.active);
  if (power !== Boolean(old.facilities?.power?.active)) { playSfx(power ? "powerdown" : "powerup"); FX.wash(power ? "#05061c" : "#fff2a8", { alpha: power ? .85 : .5, life: 1_500, from: .15 }); }
  if (water && !old.facilities?.water?.active) { playSfx("water"); FX.wash("#1f8fe0", { alpha: .4, life: 1_500 }); }
  const began = (key) => world[key] > Date.now() && !(old[key] > Date.now());
  if (began("frozenClientUntil")) { playSfx("freeze"); FX.wash("#a8e8ff", { alpha: .7, life: 1_600, from: .25 }); }
  if (began("hiddenClientUntil")) glow("#9aa4d8", "hide", { fall: -60 });
  if (began("buildingsOffClientUntil")) { playSfx("powerdown"); FX.wash("#101428", { alpha: .7, life: 1_300 }); }
  if (world.groundSeal && !old.groundSeal) { playSfx("quake"); FX.wash("#8a5a24", { alpha: .55, life: 1_500 }); }
  if (world.tileShuffle && !old.tileShuffle) { playSfx("teleport"); FX.wash("#9a3fd0", { alpha: .45, life: 1_400 }); }
  const bombs = new Set((world.bombs || []).map((bomb) => bomb.id));
  if ((old.bombs || []).some((bomb) => !bombs.has(bomb.id) && bomb.clientExplodesAt - Date.now() < 2_000)) { playSfx("boom"); FX.wash("#ff7a1a", { alpha: .7, life: 1_100, from: .3 }); FX.beam("#ffd9a0", { alpha: .4, life: 500 }); }

  // 내 능력
  const usedSkill = ["jobReadyAt", "agitatorReadyAt", "socialDeleteReadyAt", "powerWorkerHackReadyAt", "transitStopReadyAt"].some((key) => later(next[key], previous[key]))
    || (Number.isFinite(next.jobUsesLeft) && next.jobUsesLeft < previous.jobUsesLeft) || (next.possessedBodyId && !previous.possessedBodyId);
  if (usedSkill) { playSfx("skill"); FX.pop($("skillButton"), color, { count: 40, power: 440 }); FX.beam(color, { alpha: .28 }); }

  // 시설 일
  const grown = next.upgrades && previous.upgrades;
  const work = (view, sound, tone) => { playSfx(sound); if (appWindowIsOpen(view)) FX.pop($(GAME_APP_WINDOWS[view].id), tone, { size: 11, count: 24 }); };
  if (grown && next.upgrades.tires > previous.upgrades.tires) work("garage", "wrench", "#7ec8ff");
  if (grown && next.upgrades.soup > previous.upgrades.soup) work("restaurant", "slurp", "#ffb35c");
  if (grown && next.upgrades.recordMs < previous.upgrades.recordMs) work("church", "pray", "#d8c2ff");

  // 투표와 틱택토
  const vote = next.voteState || {}, before = previous.voteState || {};
  if (vote.status === "proposal" && (before.status !== "proposal" || before.proposalEndsAt !== vote.proposalEndsAt)) { playSfx("gavel"); FX.wash("#e0a020", { alpha: .3 }); }
  const game = next.ticTacToe, last = previous.ticTacToe;
  if (game && game.id !== last?.id) { playSfx("turn"); FX.wash("#3a7bff", { alpha: .35 }); }
  else if (game?.result && !last?.result) playSfx(game.result === "win" ? "fanfare" : game.result === "lose" ? "sad" : "notice");
  else if (game && game.board.join() !== last?.board.join()) playSfx("stone");

  // 새 소식은 가장 중요한 것 하나만 울린다.
  if (newItems(next.privateNotices, previous.privateNotices).length) playSfx("notice");
  else if (newItems(next.subscriptionAlerts, previous.subscriptionAlerts).length) playSfx("alert");
  else if (newItems(next.socialFeed, previous.socialFeed).length) playSfx("post");
  else if (newItems(next.messages, previous.messages, (message) => !message.own && !message.system).length) playSfx("message");
}

// 1초마다: 얼마 남지 않은 시간은 째깍거리고, 다시 쓸 수 있게 된 능력은 한 번 반짝인다.
const readyBefore = new Map();
function gameTicks(game) {
  if (!gameIsOnScreen() || !currentPlayer()?.alive) return;
  const left = (at) => Math.ceil((Number(at || 0) - Date.now()) / 1000), soon = (seconds, from) => seconds > 0 && seconds <= from;
  const turn = game.ticTacToe?.myTurn ? left(game.ticTacToe.clientTurnEndsAt) : 0;
  const position = game.world?.position, bomb = position && (game.world.bombs || []).find((item) => Math.floor(position.x / 500) === item.x && Math.floor(position.y / 500) === item.y);
  if (soon(game.seconds, 10) || (game.voteState?.status === "active" && soon(game.voteState.seconds, 5)) || soon(turn, 5) || (bomb && soon(left(bomb.clientExplodesAt), 60))) playSfx("tick");
  for (const [key, at] of [["skill", game.jobClientReadyAt], ["kill", currentPlayer().role === "mafia" ? game.assassinationClientReadyAt : 0]]) {
    const waiting = left(at) > 0;
    if (readyBefore.get(key) && !waiting && Number(at) >= 0) { playSfx("charged"); if (key === "skill") FX.pop($("skillButton"), "#ffd860", { count: 16, power: 200 }); }
    readyBefore.set(key, waiting);
  }
}

// 대기실에 누가 들어오거나 나갔을 때
function lobbyEffects(previous, next) {
  if (!previous || previous.id !== next.id || next.prep || next.ranked) return;
  const change = next.members.length - previous.members.length;
  if (change) playSfx(change > 0 ? "join" : "leave");
}
// 내가 누른 일 가운데 서버 답을 기다리지 않고 바로 울리는 소리
const ACTION_SOUNDS = Object.freeze({ "transport.destination": "pin", "vote.ballot": "stamp", "vote.approve": "stamp", "game.chat": "pick", "vote.chat": "pick", "game.chat.pin": "pin", "subscriptions.set": "confirm", "herb.collect": "coin", "restroom.clean": "water" });
