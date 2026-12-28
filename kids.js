"use strict";

// 어린이 모드: 게임 화면만 따로 그린다. 지도는 늘 보이고, 나머지는 한 번에 하나만 연다.
// 규칙과 서버는 그대로다. 버튼을 누르면 원래 화면과 같은 요청을 보낸다.
// game.js 의 state, $, esc, ownSkill 등을 함께 쓴다.

const kids = { on: false, view: "", playerId: "", pick: null, prayer: null, soupAt: 0, startedAt: 0, openedAt: 0, seen: new Set(), held: "", lesson: null, mapHome: null, mic: false, micNote: "" };
const KIDS_REASON = "수상해요. 같이 이야기해 봐요.";
const KIDS_ICONS = Object.freeze({
  talk: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 8h32a4 4 0 0 1 4 4v18a4 4 0 0 1-4 4H24L13 43v-9H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z"/><path class="cut" d="M13 18h22M13 25h14"/></svg>',
  clue: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="line" cx="20" cy="20" r="13"/><path class="line" d="M30 30l13 13"/></svg>',
  people: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="17" cy="15" r="8"/><path d="M3 41c0-9 6-15 14-15s14 6 14 15z"/><circle cx="34" cy="18" r="6"/><path d="M34 27c7 0 11 5 11 12H34c0-5-2-8-4-11z"/></svg>',
  mic: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="16" y="4" width="16" height="25" rx="8"/><path class="line thin" d="M9 22c0 9 6 15 15 15s15-6 15-15M24 37v7M16 44h16"/></svg>',
  vote: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 24h38v18H5z"/><path class="cut" d="M15 30h18"/><path d="M14 6h20v15H14z"/><path class="cut" d="M19 13l4 4 7-8"/></svg>',
});

/* ---------- 켜고 끄기 ---------- */

function kidsMode() { return storeRead("blockout_kids", "0") === "1"; }
// 랭킹전은 기본 화면으로만 한다.
function kidsPlaying() { return Boolean(kidsMode() && state.screen === "gameScreen" && state.game && !state.room?.ranked); }
function setKidsMode(on) {
  storeWrite("blockout_kids", on ? "1" : "0");
  document.body.classList.toggle("kids-mode", on);
  renderRankButton();
}
// 지도 그림 하나를 두 화면이 함께 쓴다. 어린이 화면을 켜면 가져오고, 끄면 제자리에 돌려놓는다.
function syncKidsScreen() {
  const on = kidsPlaying();
  if (on === kids.on) return;
  kids.on = on;
  const map = $("gangnamMap");
  if (!kids.mapHome) { kids.mapHome = document.createComment("map"); map.before(kids.mapHome); }
  document.body.classList.toggle("kids-play", on);
  $("kidsGame").classList.toggle("hidden", !on);
  clearInterval(kids.ticker);
  if (on) kids.ticker = setInterval(tickKidsClocks, 200);
  if (on) { $("kidsMap").append(map); state.mapCamera = { scale: 1, x: 0, y: 0 }; renderMapApp(); }
  else { kids.mapHome.after(map); kidsPray(false); kids.view = ""; kids.pick = null; state.jobPick = null; }
}
function setupKids() {
  document.body.classList.toggle("kids-mode", kidsMode());
  const screen = $("kidsGame");
  screen.innerHTML = `<header class="kids-head" id="kidsHead"></header>
    <div class="kids-map" id="kidsMap"></div>
    <div class="kids-side">
      <div class="kids-task" id="kidsTask" aria-live="polite"></div>
      <p class="kids-last" id="kidsLast"></p>
      <nav class="kids-dock" id="kidsDock"></nav>
      <section class="kids-sheet hidden" id="kidsSheet">
        <header id="kidsSheetHead"></header>
        <div class="kids-sheet-body" id="kidsSheetBody"></div>
        <form class="kids-write hidden" id="kidsWrite"><button type="button" class="kids-mic" id="kidsMic" data-kids="mic" aria-pressed="false" aria-label="마이크 켜기">${KIDS_ICONS.mic}</button><input id="kidsInput" maxlength="240" autocomplete="off" placeholder="직접 쓰기" /><button type="submit">보내기</button></form>
      </section>
    </div>`;
  LANG.apply(screen);
  screen.addEventListener("click", (event) => {
    if (event.target.closest("#gangnamMap")) { tapKidsMap(event); return; }
    const button = event.target.closest("[data-kids]");
    if (button && !button.disabled && button.getAttribute("aria-disabled") !== "true") pressKids(button.dataset);
  });
  $("kidsWrite").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("kidsInput"), text = input.value.trim();
    if (text && kidsSay(text)) input.value = "";
  });
  window.addEventListener("voice:status", (event) => showKidsMic(event.detail || {}));
}
// 마이크는 [말하기] 창에서만 켜고 끈다. 켜져 있으면 창을 닫아도 [말하기] 단추에 보인다.
function showKidsMic({ enabled = false, pending = false, message = "", kind = "" }) {
  const button = $("kidsMic"), changed = kids.mic !== enabled;
  kids.mic = enabled;
  button.disabled = pending;
  button.setAttribute("aria-pressed", String(enabled));
  button.setAttribute("aria-label", pending ? "마이크 준비 중" : enabled ? "마이크 끄기" : "마이크 켜기");
  if (!kids.on) return;
  if (kind !== "error") kids.micNote = "";
  else if (window.OnlineGame?.connected && kids.micNote !== message) { kids.micNote = message; toast(message); }
  if (!changed) return;
  toast(enabled ? "마이크를 켰어요. 사람들이 내 목소리를 들어요." : "마이크를 껐어요.");
  renderKids();
}

/* ---------- 처음 온 사람에게 한 번만 묻기 ---------- */

async function askKidsOnce() {
  if (storeRead("blockout_kids", "") !== "" || /bot|crawl|spider|lighthouse|slurp|yeti|daum/i.test(navigator.userAgent)) return;
  try {
    const response = await fetch("/api/kids-mode", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok || (await response.json()).asked) return;
  } catch { return; }
  // 다른 창이 열려 있거나 첫 화면이 아니면 기다린다.
  const waiting = setInterval(() => {
    if (state.screen !== "homeScreen" || !$("modalBackdrop").classList.contains("hidden")) return;
    clearInterval(waiting);
    if (storeRead("blockout_kids", "") === "") showKidsQuestion();
  }, 400);
}
function showKidsQuestion() {
  const choose = (on) => {
    setKidsMode(on);
    void fetch("/api/kids-mode", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asked: true }) }).catch(() => {});
  };
  openModal({
    title: "어떤 화면으로 할까요?",
    body: `<div class="kids-ask"><button type="button" data-kids-choice="1"><span class="kids-ask-art is-kids" aria-hidden="true"><i></i><i></i><i></i></span><b>어린이 모드</b><span>큰 버튼으로 하나씩 알려 줍니다.</span></button>
      <button type="button" data-kids-choice="0"><span class="kids-ask-art is-basic" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>기본 화면</b><span>여러 창을 열어 놓고 합니다.</span></button></div><p>어린이 모드에서는 랭킹전을 할 수 없습니다. 설정에서 언제든 바꿀 수 있습니다.</p>`,
    hideCancel: true,
    onConfirm: () => choose(false),
    onCancel: () => choose(false),
  });
  for (const button of $("modalBody").querySelectorAll("[data-kids-choice]")) button.addEventListener("click", () => {
    $("modalBackdrop").classList.add("hidden");
    choose(button.dataset.kidsChoice === "1");
  });
}
function kidsSettings() {
  const on = kidsMode();
  return settingsChoices("kids-mode", [["1", "<b>켜짐</b>", on, "큰 버튼으로 하나씩 알려 줍니다. 랭킹전은 할 수 없습니다."], ["0", "<b>꺼짐</b>", !on, "여러 창을 열어 놓고 합니다."]]);
}

/* ---------- 보내기 ---------- */

function kidsSend(action, data = {}) {
  if (kids.lesson) return kidsLessonAction(action, data);
  // 직접 누른 동안에는 AUTO가 끼어들지 않는다.
  if (action !== "game.chat") takeFacilityControl();
  return onlineGameAction(action, data);
}
// AUTO는 원래 화면의 버튼을 대신 누르지만, 어린이 화면에는 그 버튼이 없어 요청을 바로 보낸다.
function runKidsAssistant(assistant) {
  const data = assistant.data || {};
  state.assistantUiExecution = assistant;
  const sent = assistant.action === "church.prayer.hold" ? kidsPray(Boolean(data.holding), false) : onlineGameAction(assistant.action, data);
  state.assistantUiExecution = null;
  return sent;
}
function kidsPray(holding, byUser = true) {
  const was = kids.prayer;
  clearInterval(was?.timer);
  kids.prayer = null;
  if (kids.lesson) return true;
  if (!holding) return (was || state.assistantUiExecution) && state.game && !state.game.ended ? onlineGameAction("church.prayer.hold", { holding: false, byUser: was ? was.byUser : byUser }) : true;
  const beat = () => onlineGameAction("church.prayer.hold", { holding: true, byUser });
  kids.prayer = { byUser, at: Date.now(), timer: setInterval(beat, 4_000) };
  return beat();
}
function kidsGo(point, label = "") {
  const game = state.game, me = currentPlayer();
  if (!point || !me?.alive || game.ended) return false;
  const stuck = secondsUntil(game.world?.frozenClientUntil), stopped = transitPauseSeconds(game);
  if (stuck) { toast(`지금은 움직일 수 없어요. ${formatTimer(stuck)} 남았어요.`); return false; }
  if (stopped) { toast(`버스가 멈췄어요. ${formatTimer(stopped)} 남았어요.`); return false; }
  if (kids.prayer) kidsPray(false);
  return kidsSend("transport.destination", { x: Math.round(point.x), y: Math.round(point.y), destinationLocation: label || worldLocationLabel(point) });
}
// 마피아가 암살한 뒤 첫 채팅은 글자 수가 정해져 있다. 준비된 말은 길이를 맞춰서 보낸다.
function fitKidsText(text, length) {
  const letters = Array.from(text);
  if (!length || letters.length === length) return text;
  const kept = letters.length > length ? letters.slice(0, length).join("").trimEnd() : text;
  return kept + { ko: "~", en: ".", ja: "…" }[LANG.code].repeat(length - Array.from(kept).length);
}
// 글자 수가 정해졌을 때 고를 말. 길이가 가장 가까운 것부터 셋을 보여 준다.
const KIDS_SHORT_LINES = ["네!", "왜?", "글쎄요", "아니요", "몰라요~", "아니에요", "전 몰라요", "저 아니에요", "누가 그랬지?", "저는 못 봤어요", "저는 시민이에요", "다들 어디 있어요?", "저는 계속 여기 있었어요"];
function kidsFitLines(length) {
  const lines = [...new Set(KIDS_SHORT_LINES.map((text) => LANG.t(text)))].filter((text) => Array.from(text).length === length || (Array.from(text).length < length && !/[?？]$/.test(text)));
  return lines.sort((first, second) => Array.from(second).length - Array.from(first).length).slice(0, 3).map((text) => fitKidsText(text, length));
}
function kidsSay(text) {
  const required = kids.lesson ? 0 : requiredChatLength();
  return kidsSend("game.chat", { text: fitKidsText(text, required) });
}

/* ---------- 알고 있는 것 정리 ---------- */

const kidsPlace = (location) => String(location || "").replace(/^강남구 /, "").replace(/ \d\d-\d\d$/, "");
const kidsCell = (location) => { const [, x, y] = /(\d\d)-(\d\d)$/.exec(location || "") || []; return x ? { x: x - 1, y: y - 1 } : null; };
const kidsGap = (first, second) => Math.hypot(Number(first.x) - Number(second.x), Number(first.y) - Number(second.y));
function kidsAgo(at) {
  const minutes = Math.floor(Math.max(0, Date.now() - at) / 60_000);
  return minutes ? `${minutes}분 전` : "방금";
}
function kidsPeople(game) {
  const places = new Map((game.nearbyCoordinates || []).map((place) => [place.id, place]));
  return game.players.filter((player) => player.id !== state.userId).map((player) => ({ player, place: places.get(player.id) || null }));
}
// 그 사람 곁(500m)에 있는 다른 사람 수. 나와 같은 편 마피아는 세지 않는다.
function kidsCrowd(game, id) {
  const spot = (game.nearbyCoordinates || []).find((place) => place.id === id), mates = new Set(game.mafiaIds || []);
  return spot ? (game.nearbyCoordinates || []).filter((place) => place.id !== id && place.id !== state.userId && !mates.has(place.id) && kidsGap(place, spot) <= 500).length : 0;
}
const kidsTargets = (game) => new Set((game.assassinationTargets || []).map((target) => target.id));
const kidsClose = (place) => Boolean(place && (place.reachable || place.distance <= 20));
// 사건 글과, 그때 가까이 있던 사람. 모두 참가자 창에 나오는 위치 기록으로만 찾는다.
function kidsIncidents(game) {
  return (game.socialFeed || []).filter((post) => ["witness", "blood"].includes(post.kind) && Number.isFinite(Number(post.x)) && Number.isFinite(Number(post.y)))
    .sort((first, second) => second.at - first.at).slice(0, 4).map((post) => {
      const cell = { x: Math.floor(post.x / 500), y: Math.floor(post.y / 500) };
      const near = game.players.filter((player) => player.id !== state.userId && player.alive).map((player) => {
        const record = [...(player.locationHistory || [])].sort((first, second) => Math.abs(first.at - post.at) - Math.abs(second.at - post.at))[0];
        const at = record && Math.abs(record.at - post.at) <= 100_000 ? kidsCell(record.location) : null;
        return { player, gap: at ? Math.max(Math.abs(at.x - cell.x), Math.abs(at.y - cell.y)) : 99 };
      }).filter((item) => item.gap <= 1).sort((first, second) => first.gap - second.gap).slice(0, 4).map((item) => item.player);
      return { post, near };
    });
}
const kidsUnseen = (game) => (game.socialFeed || []).filter((post) => ["witness", "blood"].includes(post.kind) && !kids.seen.has(post.id));
function kidsRestroom(game) {
  const own = game.world?.position || { x: 0, y: 0 };
  const known = [...(game.world?.restrooms || []), ...(game.world?.restroomMapPoints || [])];
  return known.map((room) => ({ ...room, gap: kidsGap(room, own) })).sort((first, second) => first.gap - second.gap || Number(Boolean(second.id)) - Number(Boolean(first.id)))[0] || null;
}
// 위험한 곳에서 멀어지는 자리. 지도 끝에 몰리면 옆으로 비켜 간다.
function kidsEscape(from, away, distance) {
  const base = Math.atan2(from.y - away.y, from.x - away.x), inside = (value) => Math.max(150, Math.min(5_850, value));
  return [0, .6, -.6, 1.2, -1.2].map((turn) => ({ x: Math.round(inside(from.x + Math.cos(base + turn) * distance)), y: Math.round(inside(from.y + Math.sin(base + turn) * distance)) }))
    .sort((first, second) => kidsGap(second, away) - kidsGap(first, away))[0];
}

/* ---------- 남은 시간 ---------- */

// 남은 시간은 문장에 섞지 않고 숫자 칸에 따로 적는다. 끝나는 시각은 처음 것을 그대로 써서, 서버 소식이 와도 숫자가 되돌아가거나 멈칫하지 않는다.
const kidsClockEnds = new Map();
const kidsClockText = (key) => formatTimer(Math.max(0, Math.ceil((kidsClockEnds.get(key) - Date.now()) / 1000)));
function kidsClock(key, seconds) {
  if (!(seconds > 0)) return "";
  const end = Date.now() + seconds * 1000, known = kidsClockEnds.get(key);
  if (!known || Math.abs(known - end) > 1_500) kidsClockEnds.set(key, end);
  return `<span class="kids-clock" data-kids-clock="${key}">${kidsClockText(key)}</span>`;
}
function tickKidsClocks() {
  for (const clock of $("kidsGame").querySelectorAll("[data-kids-clock]")) {
    const text = kidsClockText(clock.dataset.kidsClock);
    if (clock.firstChild.nodeValue !== text) clock.firstChild.nodeValue = text;
  }
}
// 버튼 설명에 적힌 남은 시간(예: 쿨타임 01:20)을 초로 바꾼다.
const kidsWait = (detail) => { const [, minutes, seconds] = /(\d+):(\d\d)/.exec(detail) || []; return seconds ? minutes * 60 + Number(seconds) : 0; };

/* ---------- 지금 할 일 하나 고르기 ---------- */

function kidsDanger(game, me) {
  const own = game.world?.position || { x: 0, y: 0 }, moving = Boolean(game.world?.transit);
  const bomb = (game.world?.bombs || []).find((item) => Math.floor(own.x / 500) === item.x && Math.floor(own.y / 500) === item.y);
  if (bomb) return { tone: "danger", title: "여기에 폭탄이 있어요!", text: "곧 터져요. 빨리 벗어나세요.", clock: ["bomb", secondsUntil(bomb.clientExplodesAt)], button: moving ? null : ["escape", "도망가기"], away: { x: bomb.x * 500 + 250, y: bomb.y * 500 + 250 }, far: 700 };
  const mafia = me.role === "citizen" && (game.nearbyPings || []).find((ping) => ping.kind === "mafia");
  if (mafia) return { tone: "danger", title: "마피아가 가까이 있어요!", text: moving ? "도망가는 중이에요." : "빨간 표시에서 멀어지세요.", button: moving ? null : ["escape", "도망가기"], away: mafia, far: 1_600 };
  return null;
}
function kidsTask(game, me) {
  if (kids.lesson) return kidsLessonTask();
  if (game.ended) return { title: "게임이 끝났어요" };
  if (!me.alive) return { title: "탈락했어요", text: "지도를 보면서 구경할 수 있어요." };
  if (state.jobPick) return { tone: "pick", title: LANG.t(ownJobAction(me)?.title || "스킬"), text: kidsPickHint(me), button: ["cancel", "그만두기"] };
  const danger = kidsDanger(game, me);
  if (danger) return danger;
  const vote = game.voteState || {};
  if (vote.status === "active" && !ballotDone(vote.ballots?.get(me.id))) return { title: "투표 시간이에요!", text: "[투표]를 눌러 마피아 같은 사람을 고르세요.", point: "vote" };
  if (vote.status === "proposal" && !vote.approvals.has(me.id)) return { title: `${findPlayer(vote.draft?.nominees?.[0])?.nickname || "참가자"}님을 투표하자고 해요`, text: "[투표]를 눌러 찬성할지 정하세요.", point: "vote" };
  const stuck = secondsUntil(game.world?.frozenClientUntil);
  if (stuck) return { title: "지금은 움직일 수 없어요", clock: ["stuck", stuck] };
  const hack = me.role === "mafia" && activeHackTask(game), busy = ownFacilityTask(game) || (hack && hack.own !== false ? hack : null);
  if (busy) return { title: { "restroom.clean": "피를 씻는 중이에요", "garage.tire": "타이어를 바꾸는 중이에요", "power.repair": "전기를 고치는 중이에요", "water.shut": "물을 끊는 중이에요", "power.hack": "정전을 일으키는 중이에요" }[busy.action] || "일하는 중이에요", text: busy === hack && me.jobId === "power_worker" ? "" : "자리를 벗어나면 취소돼요.", clock: ["busy", secondsUntil(busy.clientCompletesAt || busy.completesAt)] };
  if (Date.now() - kids.openedAt < 12_000) return me.role === "mafia" ? { title: "나는 마피아예요", text: "들키지 않고 시민을 줄이면 이겨요." } : { title: "나는 시민이에요", text: "마피아를 모두 찾아내면 이겨요." };
  return me.role === "mafia" ? kidsMafiaTask(game, me) : kidsCitizenTask(game, me);
}
// 피가 묻은 마피아에게는 다른 일을 하는 중에도 씻기 버튼을 함께 보여 준다.
function kidsWash(game, me) {
  const room = me.role === "mafia" && me.alive && !game.ended && game.myBloodRisk > 0 && kidsRestroom(game);
  if (!room || game.world?.facilities?.water?.active || secondsUntil(game.world?.buildingsOffClientUntil) || secondsUntil(game.world?.frozenClientUntil) || ownFacilityTask(game)) return null;
  if (room.gap <= 10 && room.id) return ["wash", "피 씻기", { room: room.id }];
  const goal = game.world?.transit?.destination;
  return goal && (game.world.restroomMapPoints || []).some((point) => kidsGap(point, goal) <= 10) ? null : ["wash", "씻으러 가기"];
}
function kidsMoving(game) {
  const transit = game.world?.transit;
  if (transit?.direction !== "route" || !transit.destination) return null;
  const stopped = transitPauseSeconds(game);
  return { title: "버스를 타고 가는 중이에요", text: stopped ? "버스가 멈췄어요." : LANG.t(kidsPlace(worldLocationLabel(transit.destination))), clock: stopped ? ["stopped", stopped] : ["bus", secondsUntil(game.world.clientTransitArrivalAt)] };
}
function kidsCitizenTask(game, me) {
  const own = game.world?.position || { x: 0, y: 0 }, places = game.world?.facilities || {}, off = secondsUntil(game.world?.buildingsOffClientUntil);
  const at = (id) => Boolean(places[id] && kidsGap(places[id], own) <= 10), blackout = Boolean(places.power?.active);
  if (kidsUnseen(game).length) return { title: "사건이 났어요!", text: "[단서]를 눌러 보세요.", point: "clue" };
  if (off && ["power", "water", "garage", "restaurant", "church"].some(at)) return { title: "모든 건물이 멈췄어요", clock: ["off", off] };
  if (blackout && me.jobId === "power_worker") return { title: "정전이에요!", text: "[스킬]을 누르면 바로 고쳐요.", point: "skill" };
  if (blackout) return at("power") ? { title: "정전이에요!", text: "여기서 고칠 수 있어요.", button: ["work", "전기 고치기", { work: "power.repair" }] }
    : kidsMoving(game) || { title: "정전이에요!", text: "전력 관리소에 가면 고칠 수 있어요.", button: ["place", "고치러 가기", { place: "power" }] };
  const moving = kidsMoving(game);
  if (moving) return moving;
  if (at("garage")) return { title: "정비소에 왔어요", text: "타이어를 바꾸면 버스가 빨라져요.", button: ["work", "타이어 바꾸기", { work: "garage.tire" }] };
  if (at("restaurant")) return { title: "식당에 왔어요", text: "순두부를 먹으면, 나를 암살한 마피아에게 피가 더 묻어요.", button: ["work", "순두부 먹기", { work: "restaurant.soup" }, kids.soupAt > Date.now()] };
  if (at("church")) return kids.prayer ? { title: "기도하는 중이에요", text: "30초마다 사람들의 위치가 더 자주 기록돼요.", button: ["pray", "그만하기"] } : { title: "교회에 왔어요", text: "기도하면 사람들의 위치가 더 자주 기록돼요.", button: ["pray", "기도하기"] };
  if (at("water") && !places.water.active && !secondsUntil(game.world.facilityClientTimes?.waterReadyAt)) return { title: "상수도 관리소에 왔어요", text: "물을 끊으면 마피아가 피를 못 씻어요.", button: ["work", "물 끊기", { work: "water.shut" }] };
  return kidsIdleTask(me);
}
function kidsIdleTask(me) {
  return me.controlMode === "manual" ? { title: "가고 싶은 곳을 누르세요", text: "지도를 누르면 버스로 가요." } : { title: "사람들과 이야기해 보세요", text: "움직이는 것은 AUTO가 도와줘요. 직접 가려면 지도를 누르세요." };
}
function kidsMafiaTask(game, me) {
  const own = game.world?.position || { x: 0, y: 0 }, wait = secondsUntil(game.assassinationClientReadyAt), targets = kidsTargets(game);
  const witness = (game.mafiaBystanders || [])[0];
  if (witness) return { tone: "danger", title: "지나가던 사람이 봤어요!", text: "글을 올리기 전에 막으세요.", button: ["kill", "막기", { player: witness.id }] };
  const beside = kidsPeople(game).filter(({ player, place }) => player.alive && targets.has(player.id) && kidsClose(place)).sort((first, second) => first.place.distance - second.place.distance)[0];
  if (beside && !wait) {
    const others = kidsCrowd(game, beside.player.id);
    return { tone: "danger", title: `${beside.player.nickname}님이 바로 옆에 있어요`, text: others ? `가까이에 ${others}명이 더 있어요. 들킬 수 있어요.` : "지금은 아무도 안 보여요.", button: ["kill", "암살하기", { player: beside.player.id }] };
  }
  const moving = kidsMoving(game);
  if (moving) return moving;
  if (game.myBloodRisk > 0) {
    const room = kidsRestroom(game), dry = game.world?.facilities?.water?.active, off = secondsUntil(game.world?.buildingsOffClientUntil);
    if (dry || off) return { title: "옷에 피가 묻었어요", text: "지금은 물이 안 나와요. 사람들에게서 떨어져 있으세요." };
    if (room) return room.gap <= 10 && room.id ? { title: "화장실에 왔어요", text: "피를 씻으면 의심받지 않아요.", button: ["wash", "피 씻기", { room: room.id }] } : { title: "옷에 피가 묻었어요", text: "화장실에서 씻으면 의심받지 않아요.", button: ["wash", "씻으러 가기"] };
  }
  if (wait) return { title: "암살은 조금 뒤에 할 수 있어요", text: "그동안 사람들과 이야기하세요. 조용하면 의심받아요." };
  const power = game.world?.facilities?.power;
  if (power && kidsGap(power, own) <= 10 && !power.active && !activeHackTask(game) && me.jobId !== "power_worker" && !secondsUntil(game.world.facilityClientTimes?.powerReadyAt)) return { title: "전력 관리소에 왔어요", text: "정전이 되면 시민의 지도가 어두워져요.", button: ["work", "정전 일으키기", { work: "power.hack" }] };
  const alone = kidsPeople(game).filter(({ player, place }) => player.alive && place && targets.has(player.id)).map((item) => ({ ...item, crowd: kidsCrowd(game, item.player.id) })).sort((first, second) => first.crowd - second.crowd || first.place.distance - second.place.distance)[0];
  if (!alone) return kidsIdleTask(me);
  return { title: alone.crowd ? "사람이 적은 곳으로 가세요" : "혼자 있는 사람에게 가세요", text: alone.crowd ? `${alone.player.nickname}님 곁에 ${alone.crowd}명이 있어요.` : `${alone.player.nickname}님이 혼자 있어요.`, button: ["visit", secondsUntil(game.teleportClientReadyAt) ? "버스로 가기" : "순간이동", { player: alone.player.id }] };
}

/* ---------- 그리기 ---------- */

const kidsWords = (text) => esc(LANG.t(text)).replace(/\[([^\]]+)\]/g, "<b>$1</b>");
function kidsButton(action, label, { className = "", disabled = false, ...data } = {}) {
  const extra = Object.entries(data).map(([key, value]) => ` data-${key}="${esc(value)}"`).join("");
  return `<button type="button" class="${className || "kids-go"}" data-kids="${action}"${extra}${disabled ? " disabled" : ""}>${label}</button>`;
}
function kidsFace(player, note = "", action = "person") {
  const color = playerUiColor(player.id, state.room?.members || state.game.players);
  return `<button type="button" class="kids-face${player.alive ? "" : " is-out"}" data-kids="${action}" data-player="${esc(player.id)}" data-ui-color="--player-color:${color}">${avatarMarkup(player.nickname, player.avatarUrl, "kids-avatar")}<b>${esc(player.nickname)}</b>${note ? `<small>${esc(note)}</small>` : ""}</button>`;
}
function renderKids() {
  syncKidsScreen();
  const game = state.game, me = currentPlayer();
  if (!kids.on || !me) return;
  if (kids.startedAt !== (game.startedAt || 0) && !kids.lesson) Object.assign(kids, { startedAt: game.startedAt || 0, openedAt: Date.now(), view: "", playerId: "", pick: null, seen: new Set(), held: "", soupAt: 0 });
  if (game.ended || !me.alive) { if (kids.prayer) kidsPray(false); if (!["", "talk", "result"].includes(kids.view)) kids.view = ""; }
  holdKidsVote(game, me);
  if (kids.view === "clue") for (const post of game.socialFeed || []) kids.seen.add(post.id);
  const task = kidsTask(game, me), screen = $("kidsGame"), wash = kids.lesson || state.jobPick ? null : kidsWash(game, me);
  if (wash && task.button?.[0] !== "wash") { if (task.button || task.point || task.tone) task.more = wash; else task.button = wash; }
  screen.dataset.view = kids.view || "home";
  screen.classList.toggle("is-picking", Boolean(state.jobPick));
  screen.classList.toggle("is-urgent", Boolean(kids.view && (task.tone === "danger" || kids.lesson)));
  renderKidsHead(game, me);
  patchMarkup($("kidsTask"), "task", `<div class="kids-task-card ${task.tone ? `is-${task.tone}` : ""}"><div><b>${kidsWords(task.title)}</b>${task.text ? `<p>${kidsWords(task.text)}</p>` : ""}</div>${task.clock ? kidsClock(...task.clock) : ""}${task.button ? kidsButton(task.button[0], esc(task.button[1]), { ...(task.button[2] || {}), disabled: Boolean(task.button[3]) }) : ""}${task.more ? kidsButton(task.more[0], esc(task.more[1]), { className: "kids-go is-soft", ...(task.more[2] || {}) }) : ""}</div>`);
  renderKidsDock(game, me, task.point);
  renderKidsSheet(game, me);
  for (const old of screen.querySelectorAll(".kids-glow")) old.classList.remove("kids-glow");
  if (kids.lesson && !kids.lesson.done) kidsLessonGlow()?.classList.add("kids-glow");
}
// 투표가 시작되거나 제안이 오면 잠시 AUTO를 멈춰 직접 고를 틈을 준다. 그대로 두면 AUTO가 이어서 한다.
function holdKidsVote(game, me) {
  const vote = game.voteState || {}, key = vote.status === "active" ? `vote-${vote.startedAt}` : vote.status === "proposal" ? `ask-${vote.proposalEndsAt}` : "";
  if (!key || kids.held === key || kids.lesson || !me.alive) return;
  kids.held = key;
  takeFacilityControl();
}
function renderKidsHead(game, me) {
  const mafia = me.role === "mafia", alive = game.players.filter((player) => player.alive).length;
  const auto = !kids.lesson && isOnlineRoom() && me.alive && !game.ended && state.room.autoAllowed !== false, on = (state.autoChoice?.mode || me.controlMode) !== "manual";
  patchMarkup($("kidsHead"), kids.lesson ? "lesson" : "play", `<span class="kids-role ${mafia ? "is-mafia" : "is-citizen"}"><img src="${JOB_ART.portrait(me.jobId)}" alt="" /><b>${mafia ? "마피아" : "시민"}</b>${me.jobId && me.jobId !== "civilian" ? `<small>${esc(jobLabel(me.jobId))}</small>` : ""}</span>
    ${kids.lesson ? "" : `<span class="kids-time"><b>${formatTimer(game.seconds)}</b><small>${alive}명 남음</small></span>`}
    <span class="kids-tools">${auto ? `<button type="button" class="kids-auto" data-kids="auto" aria-pressed="${on}">AUTO <b>${on ? "켜짐" : "꺼짐"}</b></button>` : ""}<button type="button" class="kids-sound volume-toggle" data-volume-toggle aria-label="소리 크기"></button><button type="button" class="kids-leave" data-kids="leave">나가기</button></span>`);
}
function renderKidsDock(game, me, point) {
  const mafia = me.role === "mafia", vote = game.voteState || {}, skill = ownSkill(game, me), active = vote.status === "active" || vote.status === "proposal", kill = mafia ? secondsUntil(game.assassinationClientReadyAt) : 0;
  const item = (view, icon, label, note = "", { dot = false, disabled = false, live = false } = {}) => `<button type="button" class="kids-dock-button is-${view}${point === view ? " is-asked" : ""}${live ? " is-live" : ""}" data-kids="${view === "skill" ? "skill" : "open"}" data-view="${view}" ${disabled ? 'aria-disabled="true"' : ""}><i>${icon}${dot ? '<em aria-label="새 소식"></em>' : ""}</i><b>${label}</b>${note ? `<small>${note}</small>` : ""}</button>`;
  const buttons = [item("talk", kids.mic ? KIDS_ICONS.mic : KIDS_ICONS.talk, "말하기", kids.mic ? "마이크 켜짐" : "", { dot: state.appUnread.chat, live: kids.mic })];
  if (me.alive) buttons.push(
    mafia ? item("people", KIDS_ICONS.people, "사람 찾기", kill ? `${{ ko: "암살", en: "Kill", ja: "暗殺" }[LANG.code]} ${kidsClock("kill", kill)}` : "") : item("clue", KIDS_ICONS.clue, "단서", "", { dot: Boolean(kidsUnseen(game).length) }),
    item("vote", KIDS_ICONS.vote, "투표", vote.status === "active" ? kidsClock("vote", vote.seconds) : "", { dot: active }));
  if (skill && skill.key !== "vote") {
    // 기다리는 동안에는 그림 자리에 남은 시간만 크게 보인다.
    const wait = skill.disabled ? kidsWait(skill.key === "job-use" ? jobBlockReason(game, me) : skill.detail) : 0;
    buttons.push(item("skill", kidsClock("skill", wait) || `<span class="kids-skill-icon">${QUICK_ACTION_ICONS[skill.icon] || ""}</span>`, "스킬", esc(skill.title), { disabled: Boolean(skill.disabled) }));
  }
  patchMarkup($("kidsDock"), "dock", buttons.join(""));
  // 창을 열지 않아도 마지막 말은 보인다.
  const last = [...(game.messages || [])].reverse().find((message) => message.text && !message.localUntil);
  $("kidsLast").classList.toggle("hidden", !last);
  if (last) patchMarkup($("kidsLast"), "last", last.system ? `<span>${esc(last.text)}</span>` : `<b>${esc(last.nickname)}</b> <span${writtenMark()}>${esc(last.text)}</span>`);
}
const KIDS_SHEETS = {
  talk: ["말하기", kidsTalkSheet], clue: ["단서", kidsClueSheet], people: ["사람 찾기", kidsPeopleSheet], person: ["", kidsPersonSheet], vote: ["투표", kidsVoteSheet], result: ["투표 결과", kidsResultSheet],
  pick: ["누구에게 쓸까요?", kidsPickSheet], facility: ["어느 시설을 옮길까요?", kidsFacilitySheet], menu: ["무엇을 할까요?", kidsMenuSheet], posts: ["어느 글을 지울까요?", kidsPostsSheet],
};
function renderKidsSheet(game, me) {
  const sheet = KIDS_SHEETS[kids.view];
  $("kidsSheet").classList.toggle("hidden", !sheet);
  $("kidsWrite").classList.toggle("hidden", kids.view !== "talk" || Boolean(kids.lesson));
  if (!sheet) return;
  if (kids.view === "talk" && state.appUnread.chat) { state.appUnread.chat = false; renderAppNotificationBadges(); }
  const body = $("kidsSheetBody"), atEnd = body.renderedView !== kids.view || body.scrollHeight - body.scrollTop - body.clientHeight < 90;
  const report = kids.view === "talk" && !kids.lesson && isOnlineRoom() ? '<button type="button" class="kids-plain" data-kids="report">신고</button>' : "";
  patchMarkup($("kidsSheetHead"), kids.view, `<h2>${sheet[0]}</h2>${report}<button type="button" class="kids-close" data-kids="${kids.view === "person" ? "back" : "close"}">${kids.view === "person" ? "뒤로" : "닫기"}</button>`);
  const changed = patchMarkup(body, kids.view, sheet[1](game, me));
  if (kids.view !== "talk") return;
  const feed = body.querySelector(".kids-feed");
  if (changed && atEnd && feed) feed.scrollTop = feed.scrollHeight;
}
function kidsTalkSheet(game, me) {
  const rows = (game.messages || []).filter((message) => message.text).slice(-40).map((message) => message.system ? `<li class="is-news"><p>${esc(message.text)}</p></li>`
    : `<li class="${message.own ? "is-mine" : ""}" data-ui-color="--player-color:${playerUiColor(message.authorId, state.room?.members || game.players)}">${message.own ? "" : avatarMarkup(message.nickname, message.avatarUrl, "kids-avatar")}<div>${message.own ? "" : `<b>${esc(message.nickname)}</b>`}<p${writtenMark()}>${esc(message.text)}</p></div></li>`).join("");
  const required = kids.lesson ? 0 : requiredChatLength(game, me);
  const chips = me.alive ? kidsPhrases(game, me).map((text) => `<button type="button" class="kids-chip" data-kids="say" data-text="${esc(text)}" data-raw>${esc(text)}</button>`).join("") : "";
  return `<ol class="kids-feed">${rows || '<li class="is-news"><p>아직 아무도 말하지 않았어요.</p></li>'}</ol>${required ? `<p class="kids-note">마피아는 암살한 뒤 첫 말이 ${required}글자예요.</p>` : ""}<div class="kids-chips">${chips}</div>`;
}
// 누르기만 하면 되는 말. 지금 상황에 맞는 것이 먼저 나온다.
function kidsPhrases(game, me) {
  if (kids.lesson?.phrases) return kids.lesson.phrases.map((text) => LANG.t(text));
  const required = kids.lesson ? 0 : requiredChatLength(game, me);
  if (required) return kidsFitLines(required);
  const vote = game.voteState || {}, nominee = ["active", "proposal"].includes(vote.status) && findPlayer(vote.draft?.nominees?.[0]);
  const near = me.role === "citizen" ? kidsIncidents(game)[0]?.near || [] : [];
  const texts = [];
  if (nominee && nominee.id !== me.id) texts.push(`${nominee.nickname}님이 수상해요.`, `${nominee.nickname}님은 아닌 것 같아요.`);
  else if (nominee) texts.push("저는 시민이에요. 믿어 주세요.");
  texts.push(...near.slice(0, 2).map((player) => `${player.nickname}님, 그때 어디 있었어요?`), "누가 수상해요?", "저는 시민이에요.");
  const place = kidsPlace(worldLocationLabel(game.world?.position));
  if (place) texts.push(`저는 ${place}에 있어요.`);
  texts.push("네!", "아니에요.");
  return [...new Set(texts)].slice(0, 7).map((text) => LANG.t(text));
}
function kidsClueSheet(game) {
  const cards = kidsIncidents(game).map(({ post, near }) => `<article class="kids-clue"><h3>${esc(kidsPlace(post.location))} · ${kidsAgo(post.at)}</h3><p>${post.kind === "blood" ? "피 묻은 사람을 봤대요." : "누가 암살당했대요."}</p>${near.length ? `<p class="kids-note">그때 근처에 있던 사람</p><div class="kids-faces">${near.map((player) => kidsFace(player)).join("")}</div>` : '<p class="kids-note">그때 근처에 있던 사람을 몰라요.</p>'}</article>`).join("");
  return `${cards || '<p class="kids-empty">아직 사건이 없어요. 사건이 나면 여기에 나와요.</p>'}<h3 class="kids-title">모든 사람</h3><div class="kids-faces">${kidsPeople(game).sort((first, second) => second.player.alive - first.player.alive).map(({ player }) => kidsFace(player, player.alive ? "" : "탈락")).join("")}</div>`;
}
function kidsPeopleSheet(game) {
  const mates = new Set(game.mafiaIds || []);
  const rows = kidsPeople(game).filter(({ player }) => player.alive).map(({ player, place }) => ({ player, crowd: place ? kidsCrowd(game, player.id) : 99, mate: mates.has(player.id) }))
    .sort((first, second) => first.mate - second.mate || first.crowd - second.crowd);
  return `<div class="kids-faces">${rows.map(({ player, crowd, mate }) => kidsFace(player, mate ? "같은 편" : crowd === 99 ? "안 보여요" : crowd ? `곁에 ${crowd}명` : "혼자 있어요")).join("")}</div>`;
}
function kidsPersonSheet(game, me) {
  const player = findPlayer(kids.playerId), place = (game.nearbyCoordinates || []).find((item) => item.id === kids.playerId);
  if (!player) return '<p class="kids-empty">찾을 수 없어요.</p>';
  const rows = [...(player.locationHistory || [])].slice(-4).reverse().map((record) => `<li><b>${esc(kidsPlace(record.location))}</b><span>${kidsAgo(record.at)}</span></li>`).join("");
  const mate = (game.mafiaIds || []).includes(player.id) || knownMafiaIds(game).has(player.id), vote = game.voteState || {}, rest = voteRestSeconds(game);
  const buttons = [];
  if (player.alive && me.alive && !game.ended) {
    if (me.role === "mafia" && kidsTargets(game).has(player.id)) {
      const wait = secondsUntil(game.assassinationClientReadyAt);
      if (kidsClose(place)) buttons.push(kidsButton("kill", `암살하기${kidsClock("kill", wait)}`, { className: "kids-go is-danger", player: player.id, disabled: Boolean(wait) }));
      else if (place) buttons.push(kidsButton("visit", secondsUntil(game.teleportClientReadyAt) ? "버스로 가기" : "순간이동", { player: player.id }));
    } else if (me.role === "citizen") {
      buttons.push(kidsButton("ask", "어디 있었는지 묻기", { player: player.id }));
      if (place) buttons.push(kidsButton("visit", "여기로 가기", { className: "kids-go is-soft", player: player.id }));
    }
    if (vote.status === "idle" && vote.attemptsUsed < (vote.maxAttempts || 2)) buttons.push(kidsButton("propose", `투표하자고 하기${kidsClock("rest", rest)}`, { className: "kids-go is-soft", player: player.id, disabled: Boolean(rest) }));
  }
  return `<div class="kids-person">${kidsFace(player, !player.alive ? "탈락" : mate ? "마피아" : "", "none")}<div><h3>지나간 곳</h3>${rows ? `<ul>${rows}</ul>` : '<p class="kids-note">아직 기록이 없어요.</p>'}</div></div><div class="kids-actions">${buttons.join("")}</div>`;
}
function kidsVoteSheet(game, me) {
  const vote = game.voteState || {}, name = (id) => esc(findPlayer(id)?.nickname || "참가자");
  if (vote.status === "active") {
    const ballot = vote.ballots.get(me.id), mine = ballotChoices(ballot), left = (me.jobId === "politician" ? 2 : 1) - mine.length, used = (id) => me.role === "mafia" && mine.includes(id);
    if (ballotDone(ballot) || left <= 0) return `<p class="kids-empty">투표했어요!<br>다른 사람을 기다리고 있어요.</p>`;
    const rows = vote.draft.nominees.filter((id) => findPlayer(id)?.alive && id !== me.id && !used(id)).map((id) => kidsFace(findPlayer(id), "", "ballot")).join("");
    return `<p class="kids-lead">${rows ? "마피아 같으면 얼굴을 누르세요." : mine.length ? "" : "내가 투표에 올랐어요. 건너뛸 수 있어요."}${me.jobId === "politician" ? ` 표가 ${left}개 남았어요.` : ""}</p><div class="kids-faces is-big">${rows}</div><div class="kids-actions">${used(SKIP_BALLOT) ? "" : kidsButton("ballot", "마피아가 아닌 것 같아요", { className: "kids-go is-soft", player: SKIP_BALLOT })}${mine.length ? kidsButton("finish", "한 표만 쓰고 끝내기", { className: "kids-plain" }) : ""}</div>`;
  }
  if (vote.status === "proposal") {
    const id = vote.draft?.nominees?.[0], waiting = `${vote.approvals.size}명 찬성 · ${voteThreshold()}명이 되면 시작해요`;
    return `<p class="kids-lead">${name(id)}님을 투표하자고 해요.</p><div class="kids-faces is-big">${findPlayer(id) ? kidsFace(findPlayer(id), "", "none") : ""}</div>${vote.draft?.evidenceText ? `<p class="kids-quote"${writtenMark()}>${esc(vote.draft.evidenceText)}</p>` : ""}<p class="kids-note">${waiting}</p><div class="kids-actions">${vote.approvals.has(me.id) ? '<p class="kids-empty">다른 사람을 기다리고 있어요.</p>' : id === me.id ? "" : kidsButton("approve", "찬성하기")}</div>`;
  }
  const left = Math.max(0, (vote.maxAttempts || 2) - vote.attemptsUsed), rest = voteRestSeconds(game);
  if (!left) return '<p class="kids-empty">이제 투표를 할 수 없어요.</p>';
  if (rest) return `<p class="kids-empty">조금 뒤에 투표하자고 할 수 있어요.<br>${kidsClock("rest", rest)}</p>`;
  return `<p class="kids-lead">누가 마피아 같아요? 얼굴을 누르면 투표하자고 말해요.</p><div class="kids-faces">${kidsPeople(game).filter(({ player }) => player.alive).map(({ player }) => kidsFace(player, "", "propose")).join("")}</div>`;
}
function kidsResultSheet(game) { return `<p class="kids-empty">${esc(game.voteState?.lastResult || "투표 결과를 기다리는 중입니다.")}</p>`; }

/* ---------- 스킬 ---------- */

function kidsPickHint(me) {
  const spec = ownJobAction(me);
  return `${LANG.t(spec?.detail || "")}. ${LANG.t(spec?.range ? "동그라미 안을 누르면 바로 써요." : "지도에서 한 곳을 누르면 바로 써요.")}`;
}
function kidsPickSheet(game, me) {
  const possess = kids.pick?.kind === "possess", wanted = possess ? new Set((game.impersonationTargets || []).map((target) => target.id)) : null;
  const rows = kidsPeople(game).filter(({ player }) => possess ? wanted.has(player.id) : player.alive === (me.jobId !== "doctor"));
  const back = possess && game.possessedBodyId ? `<div class="kids-actions">${kidsButton("target", "내 이름으로 돌아가기", { className: "kids-go is-soft", player: state.userId })}</div>` : "";
  return `<p class="kids-lead">${esc(possess ? "고른 사람의 이름으로 말해요." : LANG.t(ownJobAction(me)?.detail || ""))}</p>${rows.length ? `<div class="kids-faces">${rows.map(({ player }) => kidsFace(player, "", "target")).join("")}</div>` : '<p class="kids-empty">지금은 고를 사람이 없어요.</p>'}${back}`;
}
function kidsFacilitySheet(game) {
  return `<div class="kids-actions">${["power", "water", "garage", "restaurant", "church"].map((id) => game.world?.facilities?.[id]).filter(Boolean).map((place) => kidsButton("facility", esc(String(place.name || "").replace(/^가상\s*/, "")), { className: "kids-go is-soft", place: place.id })).join("")}</div>`;
}
function kidsMenuSheet(game, me) {
  const wait = me.jobId === "stage_fighter" && game.nextMoveClientAt ? Math.max(0, secondsUntil(game.nextMoveClientAt)) : -1;
  return `${wait < 0 ? "" : `<p class="kids-lead">다음 비급까지 ${kidsClock("scroll", wait) || "00:00"}</p>`}<div class="kids-actions">${skillMenuItems(game, me).map((item) => kidsButton("option", `${esc(item.title)}${kidsClock(`option-${item.option}`, item.disabled ? kidsWait(item.detail) : 0) || `<small>${esc(item.detail)}</small>`}`, { className: "kids-go is-soft", option: item.option, key: item.key || "", disabled: item.disabled })).join("")}</div>`;
}
function kidsPostsSheet(game) {
  return [...(game.socialFeed || [])].reverse().slice(0, 12).map((post) => `<article class="kids-clue"><h3>${esc(kidsPlace(post.location))} · ${kidsAgo(post.at)}</h3><p>${esc(post.text)}</p>${kidsButton("erase", "이 글 지우기", { post: post.id })}</article>`).join("") || '<p class="kids-empty">아직 글이 없어요.</p>';
}
function useKidsSkill() {
  const game = state.game, me = currentPlayer(), skill = ownSkill(game, me);
  if (state.jobPick) { cancelKidsPick(); return; }
  if (!skill || skill.disabled) return;
  const nearest = (list) => [...(list || [])].sort((first, second) => first.distance - second.distance)[0];
  if (skill.key === "possess") { kids.pick = { kind: "possess" }; openKidsView("pick"); }
  else if (skill.key === "social-delete") openKidsView("posts");
  else if (skill.key === "herb-collect") kidsSend("herb.collect", { herbId: skill.target });
  else if (skill.key === "herb-map" || skill.key === "move-map") { const spot = nearest(skill.key === "herb-map" ? game.world?.herbs : game.world?.moves); if (spot) kidsGo(spot, skill.key === "herb-map" ? "약초" : "비급"); else toast("아직 나타나지 않았어요."); }
  else if (skill.key === "power-hack") kidsSend("facility.action", { action: "power.hack" });
  else if (skill.key === "power-repair") kidsSend("facility.action", { action: "power.repair" });
  else if (skill.key === "bus-stop") kidsSend("transit.pause");
  else if (skill.key === "job-use") {
    const spec = ownJobAction(me);
    if (spec.how === "menu") openKidsView("menu");
    else if (spec.how === "now") kidsSend("job.use");
    else if (spec.how === "person" || spec.needsTarget) { kids.pick = { kind: "person" }; openKidsView("pick"); }
    else if (spec.needsFacility) openKidsView("facility");
    else startKidsMapPick();
  }
}
function startKidsMapPick(more = {}) {
  takeFacilityControl();
  state.jobPick = { targetId: "", facilityId: "", cells: [], point: null, ...more };
  openKidsView("");
  renderMapApp();
}
function cancelKidsPick() {
  state.jobPick = null;
  kids.pick = null;
  renderMapApp();
  renderKids();
}
// 여러 칸을 고르는 능력도 한 번만 누른다. 나머지 칸은 둘레에서 저절로 고른다.
function kidsCells(cell, spec, jobId) {
  const sealed = (state.game.world?.groundSeal?.cells || []), free = (item) => !sealed.some((other) => other.x === item.x && other.y === item.y);
  if (!free(cell)) return [];
  const most = spec.cells[1], block = (size) => { const left = Math.max(0, Math.min(12 - size, cell.x - (size > 2 ? 1 : 0))), top = Math.max(0, Math.min(12 - size, cell.y - (size > 2 ? 1 : 0))); return Array.from({ length: size * size }, (_, index) => ({ x: left + index % size, y: top + Math.floor(index / size) })).filter(free); };
  if (spec.column) return [0, 1].map((step) => ({ x: cell.x, y: Math.min(10, cell.y) + step }));
  if (jobId === "clown") {
    const others = Array.from({ length: 144 }, (_, index) => ({ x: index % 12, y: Math.floor(index / 12) })).filter((item) => free(item) && Math.max(Math.abs(item.x - cell.x), Math.abs(item.y - cell.y)) > 2);
    return [cell, ...shuffle(others).slice(0, most - 1)];
  }
  return most === 1 ? [cell] : block(Math.round(Math.sqrt(most)));
}
function tapKidsMap(event) {
  if (state.mapSuppressClickUntil > Date.now()) { state.mapSuppressClickUntil = 0; return; }
  const game = state.game, me = currentPlayer();
  if (!me?.alive || game.ended) return;
  // 이름 위를 누르면 그 사람이 아니라 그 자리를 고른 것이다.
  const pin = onMapPlayerName(event) ? null : nearestMapPin(event, 24), point = pin ? { x: Number(pin.dataset.mapPointX), y: Number(pin.dataset.mapPointY) } : mapWorldPoint(event);
  if (!point) return;
  if (!state.jobPick) {
    if (pin?.classList.contains("map-own-pin")) return;
    kidsGo(point, pin?.dataset.mapDestinationLabel || "");
    return;
  }
  const spec = ownJobAction(me), pick = state.jobPick;
  if (!spec) return;
  if (spec.how === "cells") pick.cells = kidsCells({ x: Math.min(11, Math.floor(point.x / 500)), y: Math.min(11, Math.floor(point.y / 500)) }, spec, me.jobId);
  else pick.point = { x: Math.round(point.x), y: Math.round(point.y) };
  if (!jobPickReady(pick, spec)) { toast(pickTooFar(pick, spec) ? "동그라미 안을 누르세요." : "그곳은 고를 수 없어요."); return; }
  const data = spec.how === "cells" ? { regions: pick.cells } : { ...(pick.option ? { skill: pick.option } : {}), ...(pick.targetId ? { targetId: pick.targetId } : {}), ...(pick.facilityId ? { facilityId: pick.facilityId } : {}), ...pick.point };
  if (kidsSend(spec.action || "job.use", data)) cancelKidsPick();
}

/* ---------- 누르기 ---------- */

function openKidsView(view) {
  if (view !== "pick") kids.pick = null;
  if (view) state.jobPick = null;
  kids.view = view;
  renderKids();
  if (view) { $("kidsSheetBody").scrollTop = 0; const feed = $("kidsSheetBody").querySelector(".kids-feed"); if (feed) feed.scrollTop = feed.scrollHeight; }
}
// 원래 화면에서 창을 여는 자리(투표 시작, 투표 결과)를 어린이 화면으로 잇는다.
function showKidsApp(app) {
  const view = { vote: "vote", voteResult: "result", chat: "talk" }[app];
  if (view) openKidsView(view);
}
function pressKids(data) {
  const game = state.game, me = currentPlayer(), player = data.player && findPlayer(data.player), place = (game.nearbyCoordinates || []).find((item) => item.id === data.player);
  const act = {
    open: () => openKidsView(kids.view === data.view ? "" : data.view),
    close: () => openKidsView(""),
    back: () => openKidsView(me.role === "mafia" ? "people" : "clue"),
    none: () => {},
    person: () => { kids.playerId = data.player; openKidsView("person"); },
    auto: () => $("gameControlModeToggle").click(),
    leave: () => kids.lesson ? openTutorialPicker() : exitGameToLobby(),
    report: openChatReport,
    mic: () => { kids.micNote = ""; void window.VoiceChat?.toggle(); },
    say: () => kidsSay(data.text),
    ask: () => { if (kidsSay(LANG.t(`${player?.nickname || ""}님, 그때 어디 있었어요?`))) openKidsView("talk"); },
    skill: useKidsSkill,
    cancel: cancelKidsPick,
    escape: () => { const danger = kidsDanger(game, me); if (danger) kidsGo(kidsEscape(game.world.position, danger.away, danger.far)); },
    place: () => kidsGo(game.world?.facilities?.[data.place], game.world?.facilities?.[data.place]?.name),
    work: () => { if (data.work === "restaurant.soup") kids.soupAt = Date.now() + 4_200; kidsSend("facility.action", { action: data.work }); },
    pray: () => { if (!kids.lesson) takeFacilityControl(); kidsPray(!kids.prayer); },
    wash: () => { if (data.room) kidsSend("restroom.clean", { restroomId: data.room }); else kidsGo(kidsRestroom(game), "화장실"); },
    kill: () => kidsSend("mafia.assassinate", { targetId: data.player }),
    visit: () => {
      const jump = me.role === "mafia" && !secondsUntil(game.teleportClientReadyAt) && !secondsUntil(game.world?.frozenClientUntil);
      if (place && (jump ? kidsSend("mafia.teleport", { x: place.x, y: place.y }) : kidsGo(place, player?.nickname))) openKidsView("");
    },
    propose: () => { if (kidsSend("vote.propose", { nominees: [data.player], evidenceText: LANG.t(KIDS_REASON) })) openKidsView("vote"); },
    approve: () => kidsSend("vote.approve"),
    ballot: () => kidsSend("vote.ballot", { playerId: data.player }),
    finish: () => kidsSend("vote.finish"),
    target: () => {
      if (kids.pick?.kind === "possess") { if (kidsSend(data.player === state.userId ? "impersonator.release" : "impersonator.possess", data.player === state.userId ? {} : { targetId: data.player })) openKidsView(""); }
      else if (ownJobAction(me)?.needsTarget) startKidsMapPick({ targetId: data.player });
      else if (kidsSend("job.use", { targetId: data.player })) openKidsView("");
    },
    facility: () => startKidsMapPick({ facilityId: data.place }),
    option: () => {
      if (JOB_ACTIONS[me.jobId]?.options?.[data.option]?.how === "point") startKidsMapPick({ option: data.option });
      else if (kidsSend("job.use", { skill: data.option, ...(data.key ? { key: data.key } : {}) })) openKidsView("");
    },
    erase: () => { if (kidsSend("social.delete", { postId: data.post })) openKidsView(""); },
    next: nextKidsLesson,
    again: () => startTutorial(tutorial.course),
    lesson: () => startTutorial(data.course),
    play: () => { leaveTutorial(); $("onlineMatchButton").click(); },
  }[data.kids];
  act?.();
  if (kids.on) renderKids();
}

/* ---------- 어린이 튜토리얼 ---------- */

// 실제 어린이 화면에서 한 단계에 한 가지만 해 본다. on 이 참을 돌려주면 다음으로 가고, 글을 돌려주면 그 글로 다시 알려 준다.
const KIDS_LESSONS = {
  citizen: [
    { scene: () => {}, glow: ["#kidsMap"], task: { title: "가고 싶은 곳을 누르세요", text: "지도를 누르면 버스로 가요." },
      on: (game, action, data) => action === "transport.destination" && (tutorialMoveMe(game, data), true), good: ["도착했어요!", "움직일 때는 이것만 하면 돼요."] },
    { scene: (game) => tutorialPing(game, "mafia", { x: 1680, y: 3930 }), glow: ["#kidsTask .kids-go"], task: { tone: "danger", title: "마피아가 가까이 있어요!", text: "빨간 표시가 마피아예요. 빨리 멀어지세요.", button: ["escape", "도망가기"] },
      on: (game, action, data) => action === "transport.destination" && (kidsGap(data, game.nearbyPings[0]) > 700 ? (citizenTutorialFlee(game, data), true) : "그쪽은 마피아와 가까워요. 더 멀리 가세요."), good: ["잘 도망갔어요!", "마피아가 바로 옆까지 오면 암살당할 수 있어요."] },
    { scene: citizenTutorialScene, glow: ['#kidsSheet:not(.hidden) [data-kids="ask"]', '#kidsSheet:not(.hidden) .kids-clue .kids-face', '#kidsDock .is-clue'], task: { title: "사건이 났어요!", text: "[단서]를 누르고, 근처에 있던 사람에게 물어보세요.", point: "clue" },
      on: (game, action) => action === "game.chat" && (kids.playerId === "이진우" ? (citizenTutorialAsk(game), true) : "사건 근처에 있던 사람에게 물어보세요."), good: ["거짓말이에요!", "역삼동에 있던 기록이 있는데, 대치동에 있었대요."] },
    { scene: citizenTutorialAsked, glow: ['#kidsSheet:not(.hidden) [data-kids="propose"][data-player="이진우"]', '#kidsDock .is-vote'], task: { title: "이진우님이 수상해요", text: "[투표]를 누르고 이진우님을 고르세요.", point: "vote" },
      on: (game, action, data) => action === "vote.propose" && (data.nominees[0] === "이진우" || "거짓말을 한 사람은 이진우님이에요.") },
    { scene: (game) => { citizenTutorialAsked(game); tutorialOpenVote(game, "이진우"); }, view: "vote", glow: ['[data-kids="ballot"][data-player="이진우"]'], task: { title: "모두 찬성했어요!", text: "이진우님의 얼굴을 눌러 투표하세요." },
      on: (game, action, data) => action === "vote.ballot" && (data.playerId === "이진우" ? (tutorialPerson(game, "이진우").alive = false, game.voteState.status = "idle", kids.view = "", true) : "거짓말을 한 사람은 이진우님이에요."), good: ["시민이 이겼어요!", "마피아를 모두 찾아내면 시민이 이겨요."] },
  ],
  mafia: [
    { scene: mafiaTutorialScene, glow: ["#kidsTask .kids-go"], task: { title: "혼자 있는 사람에게 가세요", text: "민준님이 혼자 있어요.", button: ["visit", "순간이동", { player: "민준" }] },
      on: (game, action, data) => ["mafia.teleport", "transport.destination"].includes(action) && (kidsGap(data, TUTORIAL_PLACE.삼성동) < 300 || "민준님이 혼자 있어요. 민준님에게 가세요.") },
    { scene: mafiaTutorialArrived, glow: ["#kidsTask .kids-go"], task: { tone: "danger", title: "민준님이 바로 옆에 있어요", text: "지금은 아무도 안 보여요.", button: ["kill", "암살하기", { player: "민준" }] },
      on: (game, action) => action === "mafia.assassinate" },
    { scene: mafiaTutorialKilled, glow: ["#kidsTask .kids-go"], task: { title: "옷에 피가 묻었어요", text: "화장실에서 씻으면 의심받지 않아요.", button: ["wash", "씻으러 가기"] },
      on: (game, action, data) => action === "transport.destination" && (kidsGap(data, game.world.restrooms[0]) < 300 || "초록 화장실 표시로 가세요.") },
    { scene: (game) => { mafiaTutorialKilled(game); tutorialMoveMe(game, game.world.restrooms[0]); }, glow: ["#kidsTask .kids-go"], task: { title: "화장실에 왔어요", text: "피를 씻으면 의심받지 않아요.", button: ["wash", "피 씻기", { room: "tutorial-restroom" }] },
      on: (game, action) => action === "restroom.clean" && (game.myBloodRisk = 0, true), good: ["깨끗해졌어요!", "이제 옷만 봐서는 아무도 몰라요."] },
    { scene: (game) => { mafiaTutorialAsked(game); game.ownedPersonas[0].pendingLengths = []; }, glow: ['#kidsSheet:not(.hidden) .kids-chip', '#kidsDock .is-talk'], phrases: ["저는 도곡동에 있었어요.", "저는 시민이에요.", "누가 수상해요?"], task: { title: "사람들이 물어봐요", text: "[말하기]를 누르고 하고 싶은 말을 고르세요.", point: "talk" },
      on: (game, action, data) => action === "game.chat" && (tutorialSay(game, "me", data.text), tutorialSay(game, "윤서", "그렇군요. 그럼 누굴까요?"), true), good: ["잘했어요!", "이야기를 하면 덜 의심받아요."] },
  ],
};
const KIDS_SKILL_ACTIONS = ["job.use", "agitator.boost", "social.delete", "impersonator.possess", "herb.collect", "transit.pause", "facility.action"];
// 스킬을 쓴 뒤 지도에서 달라지는 것
const KIDS_SKILL_RESULTS = {
  agitator: (game, data, until) => { game.world.agitatorZones = data.regions.map((cell) => ({ ...cell, effect: "boost", clientActiveUntil: until })); },
  influencer: (game, data) => { game.world.crowds = data.regions; },
  bomber: (game, data) => { game.world.bombs = [{ id: "tutorial-bomb", ...data.regions[0], clientExplodesAt: Date.now() + 18_000 }]; },
  doctor: (game, data) => { Object.assign(tutorialPerson(game, data.targetId), { alive: true, spectating: false }); },
  architect: (game, data) => { Object.assign(game.world.facilities[data.facilityId], { x: data.x, y: data.y }); },
  dimension_walker: (game, data) => tutorialMoveMe(game, data),
  dimension_exiler: (game, data) => tutorialLocate(game, data.targetId, data, true),
  dimension_swapper: (game, data) => { const place = game.nearbyCoordinates.find((item) => item.id === data.targetId), own = { ...game.world.position }; if (place) { tutorialMoveMe(game, { x: place.x, y: place.y }); tutorialLocate(game, data.targetId, own, true); } },
  earth_transcender: (game, data, until) => { game.world.groundSeal = { cells: data.regions, clientUntil: until }; },
  clown: (game, data, until) => { game.world.tileShuffle = { cells: data.regions, clientUntil: until }; },
  watcher: (game, data) => { game.world.watchedCells = data.regions; },
  illusionist: (game, data) => { game.world.illusion = { x: data.x, y: data.y }; },
  stage_fighter: (game, data) => { if (data.skill === "flash") tutorialMoveMe(game, data); },
  power_worker: (game) => { game.world.facilities.power.active = false; },
  social_admin: (game, data) => { game.socialFeed = game.socialFeed.filter((post) => post.id !== data.postId); },
};
function kidsJobScene(game) {
  const job = game.players[0].jobId;
  citizenTutorialScene(game);
  tutorialPing(game, "mafia", { x: 1450, y: 3820 });
  game.world.facilities = Object.fromEntries([["power", "전력 관리소", 3250, 4500], ["water", "상수도 관리소", 5000, 3300], ["garage", "정비소", 4600, 900], ["restaurant", "식당", 2300, 1200], ["church", "교회", 700, 5200]].map(([id, name, x, y]) => [id, { id, name, x, y, active: id === "power" && job === "power_worker" }]));
  game.world.herbs = job === "herbalist" ? [{ id: "tutorial-herb", x: 1260, y: 3760, distance: 12 }] : [];
  if (job === "stage_fighter") game.moveCounts = { flash: 1, kick: 1, stomp: 1 };
  if (job === "usermon_master") game.collection = [];
  if (job === "impersonator") game.impersonationTargets = game.players.slice(2).map((player) => ({ id: player.id, nickname: player.nickname }));
}
function kidsJobSteps(job) {
  const about = LANG.t(TUTORIAL_JOBS[job].about) + (LANG.code === "ja" ? "。" : ". "), title = TUTORIAL_JOBS[job].name;
  if (["civilian", "racer", "politician"].includes(job)) return [{ scene: kidsJobScene, task: { title, text: about + LANG.t("누를 것은 없어요. 저절로 돼요."), button: ["next", "알겠어요"] }, good: ["다 봤어요!", "다른 직업도 구경해 보세요."] }];
  return [{ scene: kidsJobScene, task: { title, text: about + LANG.t("[스킬]을 눌러 보세요."), point: "skill" },
    glow: ["#kidsSheet:not(.hidden) .kids-face", "#kidsSheet:not(.hidden) .kids-sheet-body .kids-go:not(:disabled)", "#kidsGame.is-picking #kidsMap", "#kidsDock .is-skill"],
    on: (game, action, data) => KIDS_SKILL_ACTIONS.includes(action) && (KIDS_SKILL_RESULTS[job]?.(game, data, Date.now() + 60_000), game.jobClientReadyAt = Date.now() + 240_000, true), good: ["잘 썼어요!", "한 번 쓰면 조금 기다렸다가 다시 쓸 수 있어요."] }];
}
function startKidsLesson(course) {
  const job = TUTORIAL_COURSES[course].job;
  kids.lesson = { steps: job ? kidsJobSteps(job) : KIDS_LESSONS[course], index: 0, done: false, hint: "", phrases: null };
  $("tutorialGuide").classList.add("hidden");
  enterKidsStep();
  showScreen("gameScreen");
  drawKidsLesson();
}
function enterKidsStep() {
  const step = kids.lesson.steps[kids.lesson.index], course = TUTORIAL_COURSES[tutorial.course];
  Object.assign(kids.lesson, { done: false, hint: "", phrases: step.phrases || null });
  Object.assign(kids, { view: step.view || "", playerId: "", pick: null });
  state.jobPick = null;
  state.game = createTutorialGame(course.role, course.names, course.own, course.job);
  step.scene(state.game);
}
function drawKidsLesson() { if (kids.on) { renderMapApp(); renderKids(); } }
function kidsLessonAction(action, data) {
  const lesson = kids.lesson, step = lesson.steps[lesson.index];
  if (lesson.done || !step.on) return false;
  const result = step.on(state.game, action, data);
  if (result !== true) { lesson.hint = typeof result === "string" ? result : ""; playSfx("error"); drawKidsLesson(); return false; }
  playSfx("turn");
  if (step.good) finishKidsStep(); else { lesson.index += 1; enterKidsStep(); }
  drawKidsLesson();
  return true;
}
function finishKidsStep() {
  const lesson = kids.lesson;
  lesson.done = true;
  if (lesson.index === lesson.steps.length - 1) markTutorialDone(tutorial.course);
}
function nextKidsLesson() {
  const lesson = kids.lesson;
  if (!lesson) return;
  if (!lesson.done) finishKidsStep();
  else if (lesson.index < lesson.steps.length - 1) { lesson.index += 1; enterKidsStep(); }
  drawKidsLesson();
}
function kidsLessonTask() {
  const lesson = kids.lesson, step = lesson.steps[lesson.index];
  if (!lesson.done) return lesson.hint ? { ...step.task, text: lesson.hint } : step.task;
  const task = { tone: "good", title: step.good[0], text: step.good[1] };
  if (lesson.index < lesson.steps.length - 1) return { ...task, button: ["next", "다음"] };
  if (TUTORIAL_COURSES[tutorial.course].job) return { ...task, button: ["leave", "직업 도감으로"], more: ["again", "다시 해 보기"] };
  return tutorial.course === "citizen" ? { ...task, button: ["lesson", "마피아도 해 보기", { course: "mafia" }], more: ["play", "게임하러 가기"] } : { ...task, button: ["play", "게임하러 가기"], more: ["again", "다시 해 보기"] };
}
function kidsLessonGlow() { return (kids.lesson.steps[kids.lesson.index].glow || []).map((selector) => document.querySelector(selector)).find((element) => element?.getClientRects().length) || null; }
