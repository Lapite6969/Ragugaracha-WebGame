"use strict";

// 나에게 일어난 일만 빛과 소리로 보여 준다. 남의 죽음처럼 나와 상관없는 일에는 아무 효과도 내지 않는다.
// 소리는 내가 바로 알아야 하는 일(죽음, 위험, 내 능력, 도착, 투표 제안, 틱택토, 나에게 온 스킬)에만 낸다. 나머지는 빛과 글자로 충분하다.

/* ---------- 바탕 ---------- */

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
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-fx-level]");
    if (!button) return;
    FX.setLevel(button.dataset.fxLevel);
    FX.pop(button, "#8fe3ff", { count: 26, power: 300 });
  });
  window.addEventListener("fx:level", renderFxLevels);
  renderFxLevels();
}
function renderFxLevels() {
  for (const button of document.querySelectorAll(".fx-levels [data-fx-level]")) button.setAttribute("aria-pressed", String(button.dataset.fxLevel === FX.level));
}

/* ---------- 게임에서 일어난 일 ---------- */

// 지도가 열려 있으면 내 핀에서, 아니면 화면 가운데에서 빛난다.
function ownSpot() {
  const pin = appWindowIsOpen("map") && document.querySelector("#gangnamMap .map-own-pin .map-person-halo, #gangnamMap .fx-wave.is-own");
  return FX.centerOf(pin) || { x: window.innerWidth / 2, y: window.innerHeight * .46 };
}
const skillSpot = () => $("skillButton");
function setMood(mood) { for (const element of document.querySelectorAll("#fxMood, .fx-desk")) if ((element.dataset.mood || "") !== mood) element.dataset.mood = mood; }
const later = (next, before) => Number(next || 0) > Number(before || 0) + 500;
const newItems = (next, before, wanted = () => true) => { const known = new Set((before || []).map((item) => item.id)); return (next || []).filter((item) => item.id && !known.has(item.id) && wanted(item)); };

function gameEffects(previous, next) {
  const me = next.players.find((player) => player.id === state.userId), world = next.world || {};
  const danger = me?.alive && me.role === "citizen" && !next.ended && (next.mafiaNearUnseen || (next.nearbyPings || []).some((ping) => ping.kind === "mafia"));
  const dark = me?.alive && me.role === "citizen" && Boolean(world.facilities?.power?.active);
  setMood(next.ended || !me?.alive || state.screen !== "gameScreen" ? "" : world.frozenClientUntil > Date.now() ? "ice" : danger ? "danger" : dark ? "dark" : "");
  if (wornBoss() && !globalThis.BOSS_SOUNDS) void loadWorld(["boss-sounds.js"]); // 내가 입은 보스의 기술 소리
  if (!previous || previous.startedAt !== next.startedAt || next.ended || !me || !gameIsOnScreen()) return;
  const was = previous.players.find((player) => player.id === me.id), old = previous.world || {};
  // 탈락한 뒤에는 되살아날 때까지 효과가 없다.
  if (!me.alive && !was?.alive) return;
  // 넓은 스킬은 내가 그 칸에 있을 때만 나와 상관이 있다.
  const inCells = (cells, position = world.position) => Boolean(position) && (cells || []).some((cell) => Math.floor(position.x / 500) === cell.x && Math.floor(position.y / 500) === cell.y);
  const spot = ownSpot(), color = JOB_ART.color(me.jobId) || "#ffd23f";
  const glow = (tone, more = {}) => { FX.ring(spot.x, spot.y, { color: tone, size: 130, width: 4, life: 800 }); FX.burst(spot.x, spot.y, { color: tone, count: 26, power: 320, ...more }); };

  // 죽음과 되살아남
  const killed = me.role === "mafia" && (later(next.assassinationReadyAt, previous.assassinationReadyAt) || later(next.bystanderKillReadyAt, previous.bystanderKillReadyAt));
  if (was?.alive && !me.alive) { playSfx("dead"); FX.lose(); }
  else if (killed) { playSfx("slash"); FX.wash("#d00024", { alpha: .6, life: 900 }); FX.burst(spot.x, spot.y, { color: "#ff2d4d", count: 44, power: 520, sparks: .75 }); FX.beam("#ff8a9a", { alpha: .4, size: 120, life: 420 }); }
  if (was && !was.alive && me.alive) FX.wash("#ffe9a0", { alpha: .5, life: 1_600 });

  // 이동
  if (me.role === "mafia" && later(next.teleportReadyAt, previous.teleportReadyAt)) { glow("#c58bff", { count: 40, power: 460 }); FX.beam("#d9b8ff", { alpha: .3 }); }
  if (world.lastTransitArrival?.at && Number(world.lastTransitArrival.at) !== Number(old.lastTransitArrival?.at || 0)) { playSfx("arrive"); glow("#5ad1ff"); }

  // 정전은 앞이 가려지는 시민에게만, 단수는 피를 못 씻는 마피아에게만 보인다.
  const power = Boolean(world.facilities?.power?.active), water = Boolean(world.facilities?.water?.active);
  if (me.role === "citizen" && power !== Boolean(old.facilities?.power?.active)) FX.wash(power ? "#05061c" : "#fff2a8", { alpha: power ? .85 : .5, life: 1_500, from: .15 });
  if (me.role === "mafia" && water && !old.facilities?.water?.active) FX.wash("#1f8fe0", { alpha: .4, life: 1_500 });
  const began = (key) => world[key] > Date.now() && !(old[key] > Date.now());
  if (began("frozenClientUntil")) FX.wash("#a8e8ff", { alpha: .7, life: 1_600, from: .25 });
  if (began("hiddenClientUntil")) glow("#9aa4d8", { fall: -60 });
  if (world.tileShuffle && !old.tileShuffle && (inCells(world.tileShuffle.cells) || inCells(world.tileShuffle.cells, old.position))) FX.wash("#9a3fd0", { alpha: .45, life: 1_400 });
  const bombs = new Set((world.bombs || []).map((bomb) => bomb.id));
  if ((old.bombs || []).some((bomb) => !bombs.has(bomb.id) && bomb.clientExplodesAt - Date.now() < 2_000 && (inCells([bomb]) || inCells([bomb], old.position)))) { playSfx("boom"); FX.wash("#ff7a1a", { alpha: .7, life: 1_100, from: .3 }); FX.beam("#ffd9a0", { alpha: .4, life: 500 }); }

  // 내 능력. 차원 교환자는 암살한 뒤 능력이 잠시 막히는데, 그것은 쓴 것이 아니다.
  const usedSkill = [...(killed && me.jobId === "dimension_swapper" ? [] : ["jobReadyAt"]), "agitatorReadyAt", "socialDeleteReadyAt", "powerWorkerHackReadyAt", "transitStopReadyAt"].some((key) => later(next[key], previous[key]))
    || (Number.isFinite(next.jobUsesLeft) && next.jobUsesLeft < previous.jobUsesLeft) || (next.possessedBodyId && !previous.possessedBodyId);
  if (usedSkill) { if (!playBossSfx(wornBoss())) playSfx("skill"); FX.pop(skillSpot(), color, { count: 40, power: 440 }); FX.beam(color, { alpha: .28 }); }

  // 시설 일
  const grown = next.upgrades && previous.upgrades;
  const work = (view, tone) => { if (appWindowIsOpen(view)) FX.pop($(GAME_APP_WINDOWS[view].id), tone, { size: 11, count: 24 }); };
  if (grown && next.upgrades.tires > previous.upgrades.tires) work("garage", "#7ec8ff");
  if (grown && next.upgrades.soup > previous.upgrades.soup) work("restaurant", "#ffb35c");
  if (grown && next.upgrades.recordCutMs > previous.upgrades.recordCutMs) work("church", "#d8c2ff");

  // 투표와 틱택토
  const vote = next.voteState || {}, before = previous.voteState || {};
  if (vote.status === "proposal" && (before.status !== "proposal" || before.proposalEndsAt !== vote.proposalEndsAt)) playSfx("gavel");
  const game = next.ticTacToe, last = previous.ticTacToe;
  if (game && game.id !== last?.id) { playSfx("turn"); FX.wash("#3a7bff", { alpha: .35 }); }

  // 남이 나에게 쓴 스킬
  if (newItems(next.privateNotices, previous.privateNotices).length) playSfx("notice");
}

// 1초마다: 가만히 있으면 죽는 시간(내 틱택토 차례, 내 칸의 폭탄)만 째깍거리고, 다시 쓸 수 있게 된 스킬은 한 번 반짝인다.
let skillWaiting = false;
function gameTicks(game) {
  if (!gameIsOnScreen() || !currentPlayer()?.alive) return;
  const left = (at) => Math.ceil((Number(at || 0) - Date.now()) / 1000), soon = (seconds, from) => seconds > 0 && seconds <= from;
  const turn = game.ticTacToe?.myTurn ? left(game.ticTacToe.clientTurnEndsAt) : 0;
  const position = game.world?.position, bomb = position && (game.world.bombs || []).find((item) => Math.floor(position.x / 500) === item.x && Math.floor(position.y / 500) === item.y);
  if (soon(turn, 5) || (bomb && soon(left(bomb.clientExplodesAt), 10))) playSfx("tick");
  const waiting = left(game.jobClientReadyAt) > 0;
  if (skillWaiting && !waiting) FX.pop(skillSpot(), "#ffd860", { count: 16, power: 200 });
  skillWaiting = waiting;
}
