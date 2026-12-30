"use strict";

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const storeRead = (key, fallback) => { try { const value = localStorage.getItem(key); return value === null ? fallback : value; } catch { return fallback; } };
const storeWrite = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode: keep this session in memory */ } };
const makeId = (prefix = "id") => `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
const SKIP_BALLOT = "__skip__";
const pointerFirstActivatedButtons = new WeakSet();
const pendingPointerFirstActions = new Map();
let pendingPointerClick = null;
let pointerFirstActionDispatcherInstalled = false;
const JOB_OPTIONS = Object.freeze([
  ["civilian", "일반인", false], ["impersonator", "사칭", true], ["power_worker", "전력관리자", true],
  ["agitator", "선동가", true], ["social_admin", "SNS관리자", true], ["politician", "정치인", true], ["bus_union", "버스노조", true], ["racer", "레이서", true],
  ["influencer", "인플루언서", true], ["bomber", "봄버", true], ["doctor", "의사", true], ["ninja", "닌자", true], ["warden", "교도소장", true],
  ["herbalist", "약초 수집가", true], ["game_master", "게임 마스터", true], ["architect", "건축가", true],
  ["dimension_walker", "차원 이동자", true], ["dimension_exiler", "차원 유폐자", true], ["dimension_swapper", "차원 교환자", true],
  ["earth_transcender", "대지의 초월자", true], ["sky_transcender", "천공의 초월자", true], ["clown", "광대", true],
  ["martial_artist", "무술가", true], ["sniper", "저격수", true], ["watcher", "감시자", true],
  ["illusionist", "환술사", true], ["usermon_master", "유저몬 마스터", true], ["stage_fighter", "공연무술 달인", true],
  ["pirate", "해적", true], ["trader", "무역 사장", true], ["astronaut", "우주인", true], ["streamer", "스트리머", true],
]);
// 직업 능력을 쓰는 방법. cells는 지도에서 칸을, point는 위치를, person은 참가자를 고른다. now는 누르면 바로 쓴다.
// menu는 스킬 버튼 위에 뜨는 목록에서 하나를 고른다. options는 목록에 있는 능력마다 쓰는 방법이다.
const JOB_ACTIONS = Object.freeze({
  agitator: { how: "cells", cells: [1, 4], icon: "eye", action: "agitator.boost", title: "행인 시야 넓히기", detail: "고른 칸의 행인이 더 멀리 봅니다", mafia: { title: "행인 시야 좁히기", detail: "고른 칸의 행인이 가까운 곳만 봅니다" } },
  influencer: { how: "cells", cells: [1, 4], icon: "players", title: "행인 부르기", detail: "고른 칸에 행인이 많아집니다" },
  bomber: { how: "cells", cells: [1, 1], icon: "bomb", title: "폭탄 설치", detail: "고른 칸에서 18초 뒤 터집니다" },
  doctor: { how: "person", icon: "heal", title: "되살리기", button: "되살리기", detail: "탈락한 사람을 되살립니다" },
  ninja: { how: "now", icon: "hide", title: "모습 숨기기", detail: "25초 동안 아무도 나를 볼 수 없습니다" },
  warden: { how: "person", icon: "lock", title: "가두기", button: "가두기", detail: "2분 동안 움직이지 못하게 합니다" },
  game_master: { how: "now", icon: "board", title: "틱택토 신청", detail: "마피아와 둡니다. 지면 암살됩니다", mafia: { detail: "시민과 둡니다. 지는 사람이 암살됩니다" } },
  architect: { how: "point", needsFacility: true, icon: "wrench", title: "시설 옮기기", detail: "고른 시설 한 곳을 옮깁니다" },
  dimension_walker: { how: "point", icon: "teleport", title: "순간이동", detail: "지도에서 고른 곳으로 바로 갑니다" },
  dimension_exiler: { how: "point", needsTarget: true, icon: "teleport", title: "다른 곳으로 보내기", button: "보내기", detail: "고른 사람을 원하는 곳으로 보냅니다" },
  dimension_swapper: { how: "person", icon: "teleport", title: "자리 바꾸기", button: "자리 바꾸기", detail: "고른 사람과 내 위치를 바꿉니다" },
  earth_transcender: { how: "cells", cells: [1, 9], icon: "lock", title: "땅 봉쇄", detail: "고른 칸의 사람은 나 말고 모두 멈춥니다" },
  sky_transcender: { how: "now", icon: "power", title: "모든 건물 멈추기", detail: "1분 30초 동안 시설과 화장실을 못 씁니다" },
  clown: { how: "cells", cells: [4, 4], icon: "shuffle", title: "칸 뒤섞기", detail: "고른 4칸이 사람과 함께 뒤섞입니다" },
  martial_artist: { how: "now", icon: "fist", title: "가까운 사람 암살", detail: "250m 안의 한 사람을 암살합니다" },
  sniper: { how: "cells", cells: [2, 2], column: true, icon: "aim", title: "저격", detail: "세로 2칸에 있는 사람을 모두 암살합니다",
    mafia: { how: "now", title: "무작위 저격", detail: "지도 어딘가 2칸을 무작위로 쏩니다" } },
  watcher: { how: "cells", cells: [1, 1], icon: "eye", title: "감시할 칸 고르기", detail: "고른 칸에 있는 사람이 모두에게 계속 보입니다",
    mafia: { title: "위치 가릴 칸 고르기", detail: "고른 칸에 있는 사람이 시민에게 안 보입니다" } },
  illusionist: { how: "point", icon: "hide", title: "가짜 위치 남기기", detail: "다음 위치 기록에 고른 곳이 남습니다" },
  usermon_master: { how: "menu", icon: "players", title: "유저몬", detail: "가까운 사람을 모으고 곁으로 부릅니다" },
  stage_fighter: { how: "menu", icon: "fist", title: "비급 쓰기", detail: "얻은 비급 하나를 골라 씁니다", options: {
    flash: { how: "point", range: 1500, title: "산셴부", detail: "1500m 안에서 고른 곳으로 순간이동합니다" },
    kick: { how: "now", title: "랑쓰티치오", detail: "500m 안의 한 사람을 멀리 날려 보냅니다" },
    stomp: { how: "now", title: "룽둥쾅", detail: "가까운 2칸을 30초 동안 봉쇄합니다" },
  } },
  pirate: { how: "now", icon: "coin", title: "코인 빼앗기", detail: "250m 안의 한 사람에게서 코인을 빼앗습니다" },
  trader: { how: "person", icon: "coin", title: "코인 보내기", button: "코인 보내기", detail: "믿는 사람에게 코인 1개를 보냅니다" },
  astronaut: { how: "now", icon: "rocket", title: "우주정거장으로", detail: "최대 3분 동안 아무도 나를 찾을 수 없습니다" },
  streamer: { how: "now", icon: "live", title: "방송 시작", detail: "2분 동안 내 주위를 모두에게 보여 줍니다" },
});
// 코인은 직업이 없어도 쓴다. 지도에서 시설을 고르면 그 시설의 성장을 5번 한 것과 같다.
const COIN_ACTION = Object.freeze({ how: "facility", action: "coin.use", icon: "coin", title: "코인 쓰기", facilities: ["garage", "restaurant", "church"] });
const BUILTIN_ROOM_PRESETS = Object.freeze([
  { id: "quick", name: "찍먹", durationMinutes: 15, maxPlayers: 7, mafiaCount: 1, bannedJobs: [] },
  { id: "middle", name: "중간", durationMinutes: 25, maxPlayers: 12, mafiaCount: 2, bannedJobs: [] },
]);
const jobLabel = (jobId) => JOB_OPTIONS.find(([id]) => id === jobId)?.[1] || "일반인";
const maxMafiaCountFor = (players) => Math.max(1, Math.min(5, Math.floor(players / 5)));
const SFX = Object.freeze({
  start: "./assets/sfx/game-start.ogg",
  win: "./assets/sfx/game-win.ogg",
  lose: "./assets/sfx/game-over.ogg",
  click: "./assets/sfx/ui-click.wav",
  key: "./assets/sfx/typing-key.wav",
});
const RANKING_RESET_VERSION = "2026-12-21-win95";
if (storeRead("blockout_ranking_reset_version", "") !== RANKING_RESET_VERSION) {
  storeWrite("blockout_scores", "{}");
  storeWrite("blockout_ranking_reset_version", RANKING_RESET_VERSION);
}
const VOICE = Object.freeze({
  gameStarted: "./assets/voice/classic/ko-start.mp3",
  voteStarted: "./assets/voice/classic/ko-vote.mp3",
  voteEnded: "./assets/voice/classic/ko-voteEnd.mp3",
  assassinated: "./assets/sfx/tts/assassinated.wav",
  mafiaVictory: "./assets/voice/classic/ko-mafiaWin.mp3",
  citizenVictory: "./assets/voice/classic/ko-citizenWin.mp3",
});
const VOICE_TEXT = Object.freeze({
  gameStarted: "게임이 시작되었습니다.", voteStarted: "투표가 시작되었습니다.", voteEnded: "투표가 종료되었습니다.", mafiaVictory: "마피아 팀 승리", citizenVictory: "시민 팀 승리", assassinated: "참가자 한 명이 암살당했습니다.",
});
// 화면 스타일마다 다른 캐릭터가 연기한 음성(assets/voice/<스타일>/ko-<이름>.mp3). 모든 스타일에 있는 것만 적는다.
const STYLE_VOICES = Object.freeze(["start", "vote", "voteEnd", "mafiaWin", "citizenWin"]);
const STYLE_VOICE_OF = Object.freeze({
  gameStarted: "start", voteStarted: "vote", voteEnded: "voteEnd", assassinated: "kill", mafiaVictory: "mafiaWin", citizenVictory: "citizenWin",
  "마피아가 접근하고 있습니다.": "near",
});
function playStyleVoice(name) {
  const clip = STYLE_VOICE_OF[name];
  // 녹음은 한국어뿐이다. 다른 언어로 볼 때는 글자로만 알린다.
  if (LANG.code !== "ko" || !STYLE_VOICES.includes(clip)) return Promise.resolve();
  const job = newAnnouncement();
  const playback = voiceQueueTail.then(() => announcementIsCurrent(job) ? playAudioToEnd(`./assets/voice/${uiStyle()}/ko-${clip}.mp3?v=4`, `voice/${uiStyle()}/${clip}`, true) : undefined);
  voiceQueueTail = playback.catch(() => {});
  return playback;
}
const sfxPlayers = new Map();
let voiceQueueTail = Promise.resolve();
let playingVoice = null;
let lastTypingSfxAt = 0;

// 처음 온 사람에게 지어 주는 이름. 모두 같은 이름이면 채팅에서 누구를 말하는지 알 수 없다. 프로필에서 바꿀 수 있다.
const GUEST_WORDS = {
  ko: ["졸린 씩씩한 배고픈 수줍은 재빠른 엉뚱한 느긋한 반짝이는 용감한 궁금한 신난 꼼꼼한 멋쟁이 새침한", "수달 참새 고슴도치 너구리 펭귄 다람쥐 고래 부엉이 햄스터 여우 토끼 거북이 판다 오리 알파카 돌고래"],
  en: ["Sleepy Bold Hungry Shy Quick Silly Easygoing Sparkly Brave Curious Cheery Careful Dapper Witty", "Otter Sparrow Hedgehog Raccoon Penguin Squirrel Whale Owl Hamster Fox Rabbit Turtle Panda Duck Alpaca Dolphin"],
  ja: ["ねむい 元気な はらぺこ 照れ屋の すばやい おかしな のんびり きらきら 勇敢な 気になる ごきげん まめな おしゃれ つんとした", "カワウソ スズメ ハリネズミ タヌキ ペンギン リス クジラ フクロウ ハムスター キツネ ウサギ カメ パンダ アヒル アルパカ イルカ"],
};
function nameGuest() {
  const [first, last] = (GUEST_WORDS[LANG.code] || GUEST_WORDS.en).map((words) => words.split(" ")), pick = (words) => words[Math.floor(Math.random() * words.length)];
  const name = `${pick(first)} ${pick(last)}`;
  storeWrite("blockout_nickname", name);
  storeWrite("blockout_nickname_given", name);
  return name;
}

const state = {
  userId: storeRead("blockout_user_id", makeId("guest")),
  accountId: storeRead("blockout_account_id", storeRead("blockout_user_id", "guest")),
  nickname: storeRead("blockout_nickname", "") || nameGuest(),
  screen: "homeScreen",
  room: null,
  game: null,
  currentChannel: "general",
  googleClientId: "",
  googleProfile: null,
  googleInitialized: false,
  googleConfigLoaded: false,
  googleConfigReady: false,
  googleRenderTimer: null,
  toastTimer: null,
  onlineReady: false,
  onlineConnected: false,
  onlineLostAt: 0,
  mafiaLastNearAt: 0,
  mafiaVoiceAt: 0,
  roomListConnectionFailed: false,
  onlineRanking: [],
  onlineLastStartedAt: 0,
  onlineShownEndAt: 0,
  onlineShownLiveAt: 0,
  onlineShownVoteKey: "",
  onlineShownVoteEndKey: "",
  onlineStartCutinPending: false,
  leavingRoom: null,
  onlineTickerId: null,
  onlineSettingsTimer: null,
  voteChatDraft: "",
  localVoteDraft: null,
  selectedMapTransitDestination: null,
  playerColorAssignments: new Map(),
  jobPick: null,
  autoChoice: null,
  skillPick: "",
  skillPickWindow: null,
  skillMenuOpen: false,
  closedTicTacToeId: "",
  warnedBombId: "",
  mapCamera: { scale: 1, x: 0, y: 0 },
  mapGesture: null,
  mapPress: null,
  mapSuppressClickUntil: 0,
  selectedPlayerId: null,
  playerListScrollTop: 0,
  socialMapPins: new Set(),
  hiddenPlayerLocationIds: new Set(),
  subscriptionGridPickMode: false,
  selectedSubscriptionCells: [],
  pendingSubscriptionSave: null,
  appUnread: { chat: false, social: false, vote: false, subscriptions: false },
  appWindowZIndex: 12,
  appWindowGesture: null,
  quickActionsOpen: true,
  gameTaskbarQuestEnabled: true,
  gameTaskbarRecommendation: "",
  gameTaskbarRecommendationUntil: 0,
  gameTaskbarRecommendationPool: [],
  gameTaskbarCompletedRecommendations: [],
  gameTaskbarMatchKey: 0,
  assistantUiExecution: null,
  assistantUiRunningKey: "",
  lastAssistantUiActionKey: "",
  assistantUiChurchPointerId: 0,
  gameActionNavigation: null,
  gameActionPickerOpen: false,
  lastSystemGuideEventId: "",
  lastObservedPowerActive: null,
  lastObservedPowerTaskKey: "",
  lastObservedVoteGuideKey: "",
  prayerUiOpen: false,
  prayerLocalHolding: false,
  prayerByUser: false,
  soupReadyAt: 0,
  prayerLocalHeldAt: 0,
  prayerHeartbeatId: null,
  prayerUiTickerId: null,
  prayerDragPointerId: null,
  pendingSecretRoomId: null,
  rooms: [],
  tutorialMode: false,
  facilityPuzzles: { garage: null, restaurant: null },
  facilityPuzzlePending: null,
  facilityPuzzleRefreshTimers: { garage: null, restaurant: null },
  restaurantSoupIdleTimer: null,
};
storeWrite("blockout_user_id", state.userId);

function isOnlineRoom() { return Boolean(state.room?.online); }
// 튜토리얼의 연습용 방은 서버에 없는 방이다. 서버와 맞춰 볼 때는 연습 전에 있던 진짜 방을 본다.
function isInServerRoom() { return state.tutorialMode ? Boolean(tutorial.previous?.room?.online) : isOnlineRoom(); }
function onlineSend(type, payload = {}) {
  if (!window.OnlineGame?.connected) { toast("온라인 서버에 연결하는 중입니다."); return false; }
  return window.OnlineGame.send(type, payload);
}
function onlineGameAction(action, data = {}) {
  if (state.tutorialMode) return false;
  if (!isOnlineRoom()) return false;
  const assistant = state.assistantUiExecution;
  const assistantActionId = assistant && assistantPayloadMatches(assistant, action, data) ? assistant.id : undefined;
  const sent = onlineSend("game.action", { action, data, ...(assistantActionId ? { assistantActionId } : {}) });
  if (sent && assistantActionId) state.assistantUiExecution = null;
  return sent;
}
function syncOnlineRoomSettings(immediate = false) {
  if (!isOnlineRoom() || state.room.hostId !== state.userId) return;
  clearTimeout(state.onlineSettingsTimer);
  const settings = {
    durationMinutes: state.room.durationMinutes,
    mafiaCount: state.room.mafiaCount,
    maxPlayers: state.room.maxPlayers,
    bannedJobs: [...(state.room.bannedJobs || [])],
    randomJobs: Boolean(state.room.randomJobs),
  };
  if (immediate) { onlineSend("room.settings", settings); return; }
  state.onlineSettingsTimer = setTimeout(() => onlineSend("room.settings", settings), 180);
}

function setMafiaCount(value) {
  if (!state.room || state.room.hostId !== state.userId) return;
  const maximum = maxMafiaCountFor(state.room.maxPlayers || 30);
  state.room.mafiaCount = Math.min(maximum, Math.max(1, Number(value) || 1));
  $("mafiaCountRange").max = String(maximum);
  $("mafiaCountRange").value = String(state.room.mafiaCount);
  $("mafiaCountOutput").textContent = `${state.room.mafiaCount}명`;
  $("mafiaCountHelp").textContent = `지금 인원에서는 ${maximum}명까지 둘 수 있습니다. 마피아가 늘면 투표 기회도 늘어납니다.`;
  $("mafiaCountDown").disabled = state.room.mafiaCount <= 1;
  $("mafiaCountUp").disabled = state.room.mafiaCount >= maximum;
  syncOnlineRoomSettings();
}

function roomPresetStorageKey() { return `raku_room_presets_${state.accountId || state.userId}`; }
function readSavedRoomPresets() {
  try {
    const parsed = JSON.parse(storeRead(roomPresetStorageKey(), "[]"));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((preset) => preset && typeof preset.id === "string" && typeof preset.name === "string")
      .map((preset) => ({
        id: preset.id.slice(0, 40), name: preset.name.slice(0, 24),
        durationMinutes: Math.min(60, Math.max(10, Number(preset.durationMinutes) || 20)),
        maxPlayers: Math.min(30, Math.max(3, Number(preset.maxPlayers) || 30)),
        mafiaCount: Math.min(5, Math.max(1, Number(preset.mafiaCount) || 1)),
        bannedJobs: Array.isArray(preset.bannedJobs) ? preset.bannedJobs.filter((id) => JOB_OPTIONS.some(([jobId, , unique]) => unique && jobId === id)) : [],
        randomJobs: Boolean(preset.randomJobs),
      })).slice(0, 12);
  } catch { return []; }
}
function ensureRoomPresetControls() {
  if ($("roomPresetControls")) return;
  const slot = $("roomPresetSlot") || $("lobbyAdvancedSettings") || $("startMatchButton");
  if (!slot) return;
  const markup = `<section class="room-preset-setting" id="roomPresetControls">
    <div class="room-preset-heading"><label for="roomPresetSelect">방 프리셋</label></div>
    <div class="room-preset-actions"><select id="roomPresetSelect" aria-label="불러올 방 프리셋"></select><button type="button" class="secondary-button compact-button" id="loadRoomPresetButton">불러오기</button><button type="button" class="secondary-button compact-button" id="saveRoomPresetButton">현재 설정 저장</button></div>
  </section>`;
  if (slot.id === "roomPresetSlot") slot.insertAdjacentHTML("afterbegin", markup);
  else slot.insertAdjacentHTML("beforebegin", markup);
}

// 빨간 핀은 마피아뿐이다. 헷갈리지 않게 참가자 색에는 빨간 계열을 넣지 않는다.
const PLAYER_UI_COLORS = Object.freeze([
  "#353575", "#286fb4", "#2b8a62", "#a64d9e", "#d07a24", "#397f9a", "#7e6ab0", "#687f25",
  "#1f4d61", "#246b78", "#9a6d20", "#5467b8", "#6d2675", "#3d8050", "#3b3bb8", "#4f758f",
  "#584475", "#547431", "#644da0", "#287c8b", "#863bb8", "#6a7130", "#8c2d8c", "#3e67a0",
  "#7a4e7b", "#37725f", "#a47723", "#475e8c", "#1f611f", "#4f7662",
]);
function playerUiColor(playerId, roster = state.room?.members || state.game?.players || []) {
  const roomId = state.room?.id || "current";
  const members = [...new Map((roster || []).filter((player) => player?.id).map((player) => [player.id, player])).values()]
    .sort((first, second) => String(first.id).localeCompare(String(second.id)));
  const used = new Set();
  for (const member of members) {
    let hash = 2166136261;
    const identity = `${roomId}:${member.id}`;
    for (let index = 0; index < identity.length; index += 1) {
      hash ^= identity.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    const start = (hash >>> 0) % PLAYER_UI_COLORS.length;
    let color = PLAYER_UI_COLORS[start];
    for (let offset = 0; offset < PLAYER_UI_COLORS.length && used.has(color); offset += 1) {
      color = PLAYER_UI_COLORS[(start + offset + 1) % PLAYER_UI_COLORS.length];
    }
    used.add(color);
    state.playerColorAssignments.set(`${roomId}:${member.id}`, color);
  }
  const cacheKey = `${roomId}:${playerId}`;
  return state.playerColorAssignments.get(cacheKey) || PLAYER_UI_COLORS[0];
}
function renderRoomPresetControls(room, isHost) {
  ensureRoomPresetControls();
  const controls = $("roomPresetControls");
  const banSettings = $("roomJobBanSettings");
  if (!controls || !banSettings) return;
  // 방장이 아니면 누를 수 없는 것은 보이지 않게 한다.
  controls.classList.toggle("hidden", !isHost || !isOnlineRoom() || room.gameActive);
  banSettings.classList.toggle("hidden", !isOnlineRoom());
  const presetSelect = $("roomPresetSelect");
  const previousValue = presetSelect.value;
  const saved = readSavedRoomPresets();
  presetSelect.innerHTML = `<optgroup label="기본 프리셋">${BUILTIN_ROOM_PRESETS.map((preset) => `<option value="builtin:${preset.id}">${preset.name} · ${preset.durationMinutes}분 · ${preset.maxPlayers}명 · 마피아 ${preset.mafiaCount}명</option>`).join("")}</optgroup>${saved.length ? `<optgroup label="계정 저장 프리셋">${saved.map((preset) => `<option value="saved:${esc(preset.id)}">${esc(preset.name)} · ${preset.durationMinutes}분 · ${preset.maxPlayers}명 · 마피아 ${preset.mafiaCount}명</option>`).join("")}</optgroup>` : ""}`;
  if ([...presetSelect.options].some((option) => option.value === previousValue)) presetSelect.value = previousValue;
  presetSelect.disabled = !isHost || room.gameActive;
  $("loadRoomPresetButton").disabled = !isHost || room.gameActive;
  $("saveRoomPresetButton").disabled = !isHost || room.gameActive;
  const banned = new Set(room.bannedJobs || []);
  const randomizeAllDisabled = !isHost || room.gameActive || !isOnlineRoom() || !room.members.length;
  const randomizeAllOption = `<label class="room-job-ban-option room-job-randomize-option"><input type="checkbox" data-randomize-all-jobs ${room.randomJobs ? "checked" : ""} ${randomizeAllDisabled ? "disabled" : ""}><span>전원 랜덤 배정</span></label>`;
  $("roomJobBanList").innerHTML = `${randomizeAllOption}${JOB_OPTIONS.filter(([, , unique]) => unique).map(([id, label]) => `<label class="room-job-ban-option"><input type="checkbox" data-banned-job="${id}" ${banned.has(id) ? "checked" : ""} ${!isHost || room.gameActive ? "disabled" : ""}><span>${label}</span></label>`).join("")}`;
}
function selectedRoomPreset() {
  const value = $("roomPresetSelect")?.value || "";
  if (value.startsWith("builtin:")) return BUILTIN_ROOM_PRESETS.find((preset) => preset.id === value.slice(8)) || null;
  if (value.startsWith("saved:")) return readSavedRoomPresets().find((preset) => preset.id === value.slice(6)) || null;
  return null;
}
function applyRoomPreset() {
  const room = state.room;
  const preset = selectedRoomPreset();
  if (!room || !preset || room.hostId !== state.userId) return;
  if (room.members.length > preset.maxPlayers) { toast(`현재 ${room.members.length}명이 참가 중이라 ${preset.maxPlayers}명 프리셋을 적용할 수 없습니다.`); return; }
  const currentBotCount = room.members.filter((member) => member.isBot).length;
  const neededBots = Math.max(0, preset.maxPlayers - room.members.length);
  const availableBots = Math.max(0, Number(room.availableBotCount ?? (29 - currentBotCount)) || 0);
  const botsToAdd = Math.min(neededBots, availableBots, Math.max(0, 29 - currentBotCount));
  room.durationMinutes = preset.durationMinutes;
  room.maxPlayers = preset.maxPlayers;
  room.mafiaCount = Math.min(maxMafiaCountFor(preset.maxPlayers), preset.mafiaCount);
  room.bannedJobs = [...preset.bannedJobs];
  room.randomJobs = Boolean(preset.randomJobs);
  clearTimeout(state.onlineSettingsTimer);
  const settingsSent = onlineSend("room.settings", {
    durationMinutes: room.durationMinutes,
    mafiaCount: room.mafiaCount,
    maxPlayers: room.maxPlayers,
    bannedJobs: [...room.bannedJobs],
    randomJobs: room.randomJobs,
  });
  if (settingsSent) {
    for (let index = 0; index < botsToAdd; index += 1) {
      if (!onlineSend("room.bot.add")) break;
    }
  }
  renderLobby();
  toast(botsToAdd
    ? `${preset.name} 프리셋 적용 · 봇 ${botsToAdd}명을 채웁니다.`
    : `${preset.name} 프리셋을 적용했습니다.`);
}
function saveCurrentRoomPreset() {
  const room = state.room;
  if (!room || room.hostId !== state.userId) return;
  const body = `<label class="modal-field">프리셋 이름<input class="modal-input" id="roomPresetNameInput" maxlength="24" value="내 프리셋" autocomplete="off"></label>`;
  openModal({ title: "방 프리셋 저장", body, confirmText: "저장", onConfirm: () => {
    const name = $("roomPresetNameInput")?.value.trim().slice(0, 24) || "내 프리셋";
    const presets = readSavedRoomPresets();
    const preset = { id: makeId("preset"), name, durationMinutes: room.durationMinutes, maxPlayers: room.maxPlayers || 30, mafiaCount: room.mafiaCount, bannedJobs: [...(room.bannedJobs || [])], randomJobs: Boolean(room.randomJobs) };
    const existingIndex = presets.findIndex((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (existingIndex >= 0) { preset.id = presets[existingIndex].id; presets[existingIndex] = preset; }
    else presets.unshift(preset);
    storeWrite(roomPresetStorageKey(), JSON.stringify(presets.slice(0, 12)));
    renderRoomPresetControls(room, true);
    $("roomPresetSelect").value = `saved:${preset.id}`;
    toast(`“${name}” 프리셋을 계정에 저장했습니다.`);
  } });
  $("roomPresetNameInput")?.select();
}

// 내가 아는 마피아: 정체가 드러난 사람과, 내가 마피아일 때의 동료
function knownMafiaIds(game) { return new Set([...(game.unmaskedMafiaIds || []), ...(game.mafiaIds || [])].filter((id) => id !== state.userId)); }
function avatarLetter(name) { return Array.from(LANG.t(name || "게스트"))[0] || "?"; }
// 랭킹전에 난입한 보스는 어디서나 보스의 얼굴로 보인다.
function bossPicture(name, small = true) {
  const boss = state.room?.boss;
  return boss && state.game?.players?.some((player) => player.id === boss.id && player.nickname === name) ? CAST.boss(uiStyle(), Number(boss.stage), small) : "";
}
// frame이 있으면 테두리를 함께 그린다. color는 둘레에 플레이어 색이 정해져 있지 않은 곳(채팅)에서만 넣는다.
// look: 산 스킨으로 바꾼 모습 { plate: 스타일, who: "스타일-캐릭터", fx: 스타일 }. 서버가 이름 옆에 함께 보낸다.
// 숫자로 끝나는 것은 보스라서 폴더가 다르다(assets/boss).
const skinFile = (who, size) => !/^[a-z]+-[a-z0-9-]+$/.test(who || "") ? "" : /^[a-z]+-\d+$/.test(who) ? `./assets/boss/${size === "face" ? "face/" : ""}${who}.webp` : `./assets/cast/${size}/${who}.webp`;
const skinFace = (look) => skinFile(look?.who, "face");
function myLook() {
  const use = typeof progressUi === "object" ? progressUi.data?.looks?.use : null;
  return use ? { plate: use.plate?.slice(6) || null, who: use.who?.split("-").slice(1).join("-") || null, fx: use.fx?.slice(3) || null } : null;
}
// 이름표를 산 사람의 이름은 그 바탕 위에 쓴다.
function nameMark(name, look) { return /^[a-z]+$/.test(look?.plate || "") ? `<mark class="name-plate" data-plate="${look.plate}">${esc(name)}</mark>` : esc(name); }
function avatarMarkup(name, picture = null, className = "post-avatar", frame = null, color = "", look = null, side = null) {
  // 쓰러진 사람의 이름에는 관전 표시가 붙는다. 얼굴은 원래 이름으로 찾는다.
  if (typeof name === "string") name = name.replace(/ - 관전$/, "");
  const skin = skinFace(look);
  const safePicture = typeof picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(picture) ? picture : "";
  // 캐릭터와 보스만 그림 얼굴로 보인다. 다른 사람과 이웃 봇은 이름 첫 글자라서 산 캐릭터와 헷갈리지 않는다.
  const drawn = bossPicture(name) || (CAST.IDS.has(name) || CAST.byName(String(name || ""), uiStyle()) ? CAST.portrait(String(name), uiStyle(), side === "light" ? "light" : "normal") : "");
  const border = profileFrameMarkup(frame);
  return '<span class="' + className + (side && drawn ? ` side-${side}` : "") + (border ? ' has-frame"' + (color ? ' data-ui-color="--player-color:' + color + '"' : "") : '"') + '>' + (skin ? '<img class="cast-face-icon" src="' + skin + '" alt="" />' : safePicture ? '<img src="' + esc(safePicture) + '" alt="" referrerpolicy="no-referrer" />' : drawn ? '<img class="cast-face-icon" src="' + drawn + '" alt="" />' : esc(avatarLetter(name))) + border + '</span>';
}
// 봇의 소개. 사칭하는 사람도 똑같이 보이도록, 지금 보이는 이름의 주인이 봇인지를 본다.
function botNote(name) { return state.room?.members?.some((member) => member.isBot && member.nickname === name) ? CAST.note(name, LANG.code) : null; }
function durationLabel(minutes) { return minutes === 60 ? "1시간" : `${minutes}분`; }
function userNickname() { return state.nickname || "게스트"; }
function currentPlayer() { return state.game?.players.find((player) => player.id === state.userId); }
function findPlayer(playerId) { return state.game?.players.find((player) => player.id === playerId); }
function isBlockedByUser(playerId) { return currentPlayer()?.blocks.has(playerId) || false; }
function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
// 사람 귀에 들리는 크기를 재서 맞춘 값이다. 처음 설정에서 음성 -18, 컷인 소리 -22, 브금 -27, 단추 소리 -38 (LUFS).
const SOUND_LEVEL = Object.freeze({ start: 0.35, win: 0.34, lose: 0.36, click: 0.37, key: 0.32, made: 1, assassinated: 1.15, speech: .6 });
// 녹음한 음성은 파일마다 크기가 달라 하나씩 맞춘다.
const VOICE_LEVEL = Object.freeze({
  classic: { start: .71, vote: .44, voteEnd: .61, mafiaWin: .83, citizenWin: .41 },
  horror: { start: .48, vote: .56, voteEnd: .64, mafiaWin: .60, citizenWin: .51 },
  pink: { start: .50, vote: .55, voteEnd: .66, mafiaWin: .46, citizenWin: .45 },
  cyber: { start: .62, vote: .55, voteEnd: .56, mafiaWin: .58, citizenWin: .54 },
  dungeon: { start: .52, vote: .50, voteEnd: .44, mafiaWin: .57, citizenWin: .56 },
  pirate: { start: .60, vote: .48, voteEnd: .45, mafiaWin: .49, citizenWin: .53 },
  space: { start: .51, vote: .50, voteEnd: .52, mafiaWin: .48, citizenWin: .60 },
  dev: { start: .73, vote: .70, voteEnd: .59, mafiaWin: .56, citizenWin: .62 },
});
const DEFAULT_VOLUME = Object.freeze({ game: 70, music: 45, voice: 100 });
const volume = (() => {
  try {
    const saved = JSON.parse(storeRead("blockout_volume", "{}"));
    const level = (key) => Number.isFinite(saved[key]) ? Math.max(0, Math.min(100, saved[key])) : DEFAULT_VOLUME[key];
    return { game: level("game"), music: level("music"), voice: level("voice") };
  } catch { return { ...DEFAULT_VOLUME }; }
})();
// 음성 채팅을 하는 동안에는 게임 소리를 절반으로 낮춰 말소리가 묻히지 않게 한다.
function gameSoundVolume(name) {
  const [, style, clip] = String(name).split("/");
  return Math.max(0, Math.min(1, (VOICE_LEVEL[style]?.[clip] ?? SOUND_LEVEL[name] ?? .3) * volume.game / 100 * (window.VoiceChat?.live ? .5 : 1)));
}
function setVolume(kind, value) {
  volume[kind] = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  storeWrite("blockout_volume", JSON.stringify(volume));
  if (kind === "voice") window.VoiceChat?.setVolume(volume.voice / 100);
  if (kind === "music") void MUSIC.update();
  renderVolumePanel();
}
function renderVolumePanel() {
  for (const kind of ["game", "music", "voice"]) {
    const slider = $(`${kind}VolumeSlider`);
    if (slider && Number(slider.value) !== volume[kind]) slider.value = String(volume[kind]);
    const label = $(`${kind}VolumeValue`);
    if (label) label.textContent = volume[kind] ? String(volume[kind]) : "끔";
  }
  document.querySelectorAll("[data-volume-toggle]").forEach((button) => button.classList.toggle("is-muted", !volume.game && !volume.music && !volume.voice));
}
function toggleVolumePanel(show = $("volumePanel").classList.contains("hidden")) {
  $("volumePanel").classList.toggle("hidden", !show);
  document.querySelectorAll("[data-volume-toggle]").forEach((button) => button.setAttribute("aria-expanded", String(show)));
  if (show) MUSIC.render();
}
// 소리 크기와 화면 효과. 설정에 있고, 게임 중에는 설정 화면으로 갈 수 없어 작은 창으로 연다.
function soundSettings() {
  const bar = (kind, name) => `<label for="${kind}VolumeSlider"><span>${name}</span><output id="${kind}VolumeValue" for="${kind}VolumeSlider"></output></label><input type="range" id="${kind}VolumeSlider" data-volume-slider="${kind}" min="0" max="100" step="5" />`;
  return `<div class="sound-settings">${bar("game", "게임 소리")}${bar("music", "브금")}${bar("voice", "마이크(다른 사람 목소리)")}<p>마이크로 대화하는 동안에는 게임 소리와 브금이 저절로 작아집니다.</p>
    <fieldset class="fx-levels"><legend>화면 효과</legend><button type="button" data-fx-level="full">화려하게</button><button type="button" data-fx-level="calm">은은하게</button><button type="button" data-fx-level="off">끄기</button></fieldset></div>`;
}
function openSoundSettings() {
  toggleVolumePanel(false);
  if (state.screen === "gameScreen" || state.room) openModal({ title: "소리와 효과", body: soundSettings(), hideCancel: true });
  else { openSettingsScreen(); openSettingsPage("sound"); }
  renderVolumePanel();
  renderFxLevels();
}
function playSfx(name) {
  // 화면 스타일마다 다른 소리. 울리는 때는 어디서나 같다.
  if (SOUND.has(name)) { SOUND.play(name, gameSoundVolume(SFX[name] ? name : "made")); return; }
  const url = SFX[name];
  // 다른 스타일의 소리를 아직 못 받았으면 기본 화면의 소리로 대신하지 않고 조용히 넘어간다.
  if (!url || uiStyle() !== "classic") return;
  let audio = sfxPlayers.get(name);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = "auto";
    sfxPlayers.set(name, audio);
  }
  audio.volume = gameSoundVolume(name);
  audio.pause();
  try { audio.currentTime = 0; } catch { /* audio metadata may still be loading */ }
  const playback = audio.play();
  if (name === "key" || name === "click") {
    playback?.then(() => setTimeout(() => { audio.pause(); try { audio.currentTime = 0; } catch { /* ignore an unloaded audio source */ } }, name === "key" ? 105 : 125)).catch(() => {});
  } else playback?.catch(() => {});
}

function playAudioToEnd(url, name, voice = false) {
  if (!url) return Promise.resolve();
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.volume = gameSoundVolume(name);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (playingVoice?.audio === audio) { playingVoice = null; MUSIC.duck(false); }
      resolve();
    };
    // 음성이 나오는 동안에는 브금을 작게 한다.
    if (voice) { playingVoice = { audio, stop: () => { audio.pause(); finish(); } }; MUSIC.duck(true); }
    audio.addEventListener("ended", finish, { once: true });
    audio.addEventListener("error", finish, { once: true });
    audio.play().catch(finish);
  });
}

function playSfxToEnd(name) {
  if (SOUND.has(name)) { playSfx(name); return new Promise((resolve) => setTimeout(resolve, 2_000)); }
  return uiStyle() !== "classic" ? Promise.resolve() : playAudioToEnd(SFX[name], name);
}

// 제때 나오지 못한 안내는 버린다. 화면이 꺼졌거나 다른 탭에 있는 동안 밀린 안내가 나중에 몰아서 나오지 않게 한다.
const ANNOUNCEMENT_FRESH_MS = 8_000;
let announcementEpoch = 0;
function newAnnouncement() { return { epoch: announcementEpoch, at: Date.now() }; }
function announcementIsCurrent(job, freshMs = ANNOUNCEMENT_FRESH_MS) { return job.epoch === announcementEpoch && Date.now() - job.at <= freshMs; }
// 게임에서 나가면 읽던 안내와 기다리던 안내를 모두 멈춘다.
function stopAnnouncements() {
  announcementEpoch += 1;
  playingVoice?.stop();
  try { window.speechSynthesis?.cancel(); } catch { /* 음성 합성이 없는 브라우저 */ }
  voiceQueueTail = Promise.resolve();
  gameCutinQueue = Promise.resolve();
  $("gameCutin")?.classList.add("hidden");
  $("gameCutin")?.classList.remove("is-visible", "message-visible");
  $("toast")?.classList.remove("visible");
  document.body.classList.remove("game-starting");
}

function playVoice(name) {
  if (uiStyle() !== "classic") return playStyleVoice(name);
  const url = VOICE[name];
  if (!url) return Promise.resolve();
  // 녹음된 음성은 한국어뿐이라, 다른 언어로 볼 때는 브라우저 음성으로 읽는다.
  if (LANG.code !== "ko") return speakSystemText(VOICE_TEXT[name]);
  const job = newAnnouncement();
  const playback = voiceQueueTail.then(() => announcementIsCurrent(job) ? playAudioToEnd(url, STYLE_VOICES.includes(STYLE_VOICE_OF[name]) ? `voice/classic/${STYLE_VOICE_OF[name]}` : name, true) : undefined);
  voiceQueueTail = playback.catch(() => {});
  return playback;
}

let gameAudioUnlocked = false;
function unlockGameAudio() {
  if (gameAudioUnlocked) return;
  gameAudioUnlocked = true;
  // Prime a real media element during a user gesture so later WebSocket-driven
  // voice replies are allowed to play by the browser's autoplay policy.
  const audio = new Audio(VOICE.gameStarted);
  audio.preload = "auto";
  audio.muted = true;
  const started = audio.play();
  started?.then(() => {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
  }).catch(() => { gameAudioUnlocked = false; });
}

function speakSystemText(text) {
  if (!window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") return Promise.resolve();
  const job = newAnnouncement();
  const playback = voiceQueueTail.then(() => announcementIsCurrent(job) ? new Promise((done) => {
    let spoken = false;
    let finished = false;
    const resolve = () => { finished = true; done(); };
    const startSpeaking = () => {
      if (spoken || finished) return;
      spoken = true;
      window.speechSynthesis.removeEventListener?.("voiceschanged", startSpeaking);
      clearTimeout(voiceLoadTimeout);
      try {
        const utterance = new SpeechSynthesisUtterance(WORLD.t(LANG.t(text)));
        utterance.lang = LANG.locale;
        utterance.rate = 0.92;
        utterance.pitch = 0.88;
        utterance.volume = gameSoundVolume("speech");
        const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith(LANG.code));
        const preferredVoice = voices.find((voice) => /injoon|\bmale|masculine|\bman\b/i.test(voice.name)) || voices[0];
        if (preferredVoice) utterance.voice = preferredVoice;
        utterance.onstart = () => { if (!announcementIsCurrent(job)) window.speechSynthesis.cancel(); };
        utterance.onend = resolve;
        utterance.onerror = resolve;
        // 앞 문장은 이미 끝났어야 한다. 브라우저 안에 남아 있으면 지난 안내이므로 지운다.
        if (window.speechSynthesis.pending || window.speechSynthesis.speaking) window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      } catch { resolve(); }
    };
    const voiceLoadTimeout = setTimeout(startSpeaking, 600);
    try {
      if (window.speechSynthesis.getVoices().some((voice) => voice.lang.toLowerCase().startsWith(LANG.code))) startSpeaking();
      else window.speechSynthesis.addEventListener?.("voiceschanged", startSpeaking, { once: true });
      setTimeout(() => {
        if (finished) return;
        window.speechSynthesis.cancel();
        resolve();
      }, 6000);
    } catch { clearTimeout(voiceLoadTimeout); resolve(); }
  }) : undefined);
  voiceQueueTail = playback.catch(() => {});
  return playback;
}

function toast(message, duration = 2400) {
  if (state.tutorialMode) return;
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("visible"), duration);
}

function speechToast(message, voiceName, useBrowserSpeech = false) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("visible"), 4000);
  if (uiStyle() !== "classic") { if (voiceName || useBrowserSpeech) void playStyleVoice(voiceName || message); }
  else if (LANG.code !== "ko" && (voiceName || useBrowserSpeech)) void speakSystemText(message);
  else if (voiceName && VOICE[voiceName]) void playVoice(voiceName);
  else if (useBrowserSpeech) void speakSystemText(message);
}

// 바탕 화면(메인 메뉴) 위에 창으로 뜨는 화면
const DESK_WINDOWS = Object.freeze({ roomsScreen: "온라인 대전", lobbyScreen: "대기실", rankScreen: "랭킹전", missionScreen: "미션", settingsScreen: "설정" });
function showScreen(id) {
  const keepDesktop = Object.hasOwn(DESK_WINDOWS, id);
  if (id !== "lobbyScreen") closeJobPicker();
  setTimeout(renderPromo, 0);
  if (id !== "gameScreen") {
    closeGameActionPicker();
    $("gameControlModeToggle")?.classList.add("hidden");
    $("phoneAppName")?.classList.remove("hidden");
  }
  document.querySelectorAll(".screen").forEach((screen) => {
    const keepHome = keepDesktop && screen.id === "homeScreen";
    screen.classList.toggle("hidden", screen.id !== id && !keepHome);
  });
  state.screen = id;
  document.dispatchEvent(new CustomEvent("screenchange", { detail: id }));
  renderMatchStatus();
  if (id === "lobbyScreen") {
    const lobby = $("lobbyScreen");
    if (lobby) {
      lobby.scrollTop = 0;
      lobby.scrollLeft = 0;
      window.requestAnimationFrame(() => {
        if (state.screen === "lobbyScreen") {
          lobby.scrollTop = 0;
          lobby.scrollLeft = 0;
        }
      });
    }
  }
  document.body.classList.toggle("game-immersive", id === "gameScreen");
  document.body.dataset.screen = id;
  document.body.classList.toggle("home-active", id === "homeScreen" || keepDesktop);
  if (id !== "gameScreen") document.body.classList.remove("game-starting");
  $("profileMenu").classList.add("hidden");
  $("profileButton").setAttribute("aria-expanded", "false");
  const activeWindow = $("taskbarActiveWindow");
  if (activeWindow) activeWindow.textContent = id === "lobbyScreen" && state.room?.name ? state.room.name : DESK_WINDOWS[id] ? DESK_WINDOWS[id] : id === "gameScreen" ? "게임" : id === "tutorialPicker" ? "튜토리얼" : id === "storyScreen" ? "스토리 모드" : "라꾸까라차";
  updateClock();
  window.scrollTo({ top: 0, behavior: id === "gameScreen" ? "auto" : "smooth" });
}

function openModal({ title, body, kicker = "라꾸까라차 / 안내", confirmText = "확인", cancelText = "취소", hideCancel = false, onConfirm = null, onCancel = null }) {
  $("modalTitle").textContent = title;
  $("modalWindowTitle").textContent = title;
  $("modalKicker").textContent = kicker;
  $("modalBody").innerHTML = body;
  $("modalBackdrop").classList.toggle("rules-modal-open", body.includes("howto-sides"));
  $("modalConfirm").textContent = confirmText;
  $("modalCancel").textContent = cancelText;
  $("modalActions").classList.toggle("single-action", hideCancel);
  $("modalBackdrop").classList.remove("hidden");
  const modalCard = $("modalBackdrop").querySelector(".modal-card");
  if (modalCard) { modalCard.scrollTop = 0; modalCard.scrollLeft = 0; }
  $("modalBody").scrollTop = 0;
  $("modalBody").scrollLeft = 0;
  const finish = (accepted) => {
    $("modalBackdrop").classList.add("hidden");
    if (accepted) onConfirm?.(); else onCancel?.();
  };
  $("modalConfirm").onclick = () => finish(true);
  $("modalCancel").onclick = () => finish(false);
  $("modalClose").onclick = () => finish(false);
  let backdropPointerStarted = false;
  $("modalBackdrop").onpointerdown = (event) => { backdropPointerStarted = event.target === $("modalBackdrop"); };
  $("modalBackdrop").onclick = (event) => {
    const dismiss = event.target === $("modalBackdrop") && backdropPointerStarted;
    backdropPointerStarted = false;
    if (dismiss) finish(false);
  };
  $("modalConfirm").focus({ preventScroll: true });
}

// 처음 온 사람이 어디까지 놀다 가는지 센다. 이름과 계정은 보내지 않는다.
function countStep(name, details = {}) {
  if (typeof gtag !== "function") return;
  gtag("event", name, { style: uiStyle(), ...details });
}
function audit(event, roomId = state.room?.id || null, nickname = userNickname()) {
  fetch("/api/audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, roomId, userId: state.userId, nickname }),
    keepalive: true,
  }).catch(() => { /* static-file preview has no audit server */ });
}

function updateProfileUI() {
  const profileLocked = Boolean(state.game && !state.game.ended);
  const self = currentPlayer();
  const possessedBodyId = state.game?.possessedBodyId || self?.possessedBodyId;
  const possessedBody = possessedBodyId ? state.game?.players.find((player) => player.id === possessedBodyId) : null;
  const gameIdentityName = state.game?.possessedBodyNickname || possessedBody?.nickname || userNickname();
  const gameIdentityPicture = (possessedBody ? possessedBody.avatarUrl : state.googleProfile?.picture) || null;
  $("headerNickname").textContent = userNickname();
  $("headerAvatarInitial").textContent = avatarLetter(userNickname());
  const headerPicture = skinFace(myLook()) || state.googleProfile?.picture;
  $("headerAvatarInitial").hidden = Boolean(headerPicture);
  $("headerAvatarImage").hidden = !headerPicture;
  if (headerPicture) $("headerAvatarImage").src = headerPicture;
  else $("headerAvatarImage").removeAttribute("src");
  $("phoneProfileName").textContent = gameIdentityName;
  $("phoneProfileInitial").textContent = avatarLetter(gameIdentityName);
  $("phoneProfileInitial").hidden = Boolean(gameIdentityPicture);
  $("phoneProfileImage").hidden = !gameIdentityPicture;
  if (gameIdentityPicture) $("phoneProfileImage").src = gameIdentityPicture;
  else $("phoneProfileImage").removeAttribute("src");
  $("profileMenuStatus").textContent = state.googleProfile
    ? "Google 연결 · " + state.googleProfile.email
    : "Google 계정을 연결하면 프로필 사진을 사용할 수 있어요.";
  $("phoneProfileStatus").textContent = possessedBody
    ? "사칭 중 · 채팅에 이 이름과 사진으로 보입니다. Google 계정은 그대로입니다."
    : state.googleProfile
    ? "Google 연결됨 · " + state.googleProfile.email
    : "Google 계정을 연결해 프로필 사진을 가져올 수 있어요.";
  const connectState = state.googleProfile ? "연결됨" : state.googleClientId ? "연결하기" : state.googleConfigReady ? "서버 설정 필요" : "설정 확인 중";
  $("googleHeaderConnectState").textContent = connectState;
  $("googleHeaderConnectState").classList.toggle("is-on", Boolean(state.googleProfile));
  $("googlePhoneConnectState").textContent = state.googleProfile ? "연결 상태와 해제 관리" : state.googleClientId ? "프로필 사진과 이름 연결" : "서버 Google 설정 필요";
  $("googleProfileConnect").querySelector("b").textContent = state.googleProfile ? "Google 연결 관리" : "Google 계정 연결";
  $("profileNicknameInput").value = userNickname();
  $("profileNicknameInput").disabled = profileLocked;
  $("saveNickname").disabled = profileLocked;
  $("googleProfileConnect").disabled = profileLocked;
  renderRankButton();
  $("gameProfileLockNotice").classList.toggle("hidden", !profileLocked);
  $("phoneProfileApp").classList.toggle("is-game-locked", profileLocked);
}

function setNickname(nextName) {
  if (state.game && !state.game.ended) {
    updateProfileUI();
    toast("게임 중에는 프로필을 수정할 수 없습니다. 사칭은 대상의 게임 내 정체성을 자동으로 이어받습니다.");
    return false;
  }
  const safeName = String(nextName || "").trim().replace(/[\r\n\t]/g, " ").slice(0, 18);
  if (!safeName) { toast("닉네임을 입력해 주세요."); return false; }
  const changed = safeName !== state.nickname;
  state.nickname = safeName;
  storeWrite("blockout_nickname", safeName);
  if (window.OnlineGame?.connected) window.OnlineGame.updateProfile({ nickname: safeName, avatarUrl: state.googleProfile?.picture || null });
  updateProfileUI();
  if (state.room) {
    const member = state.room.members.find((item) => item.id === state.userId);
    if (member) { member.nickname = safeName; member.avatarUrl = state.googleProfile?.picture || null; }
    renderLobby();
  }
  const player = currentPlayer();
  if (player) {
    player.nickname = safeName;
    player.avatar = avatarLetter(safeName);
    player.avatarUrl = state.googleProfile?.picture || null;
    state.game.messages.forEach((message) => { if (message.authorId === state.userId) { message.nickname = safeName; message.avatarUrl = player.avatarUrl; } });
    renderGame();
  }
  if (changed) audit("profile.nickname_change", state.room?.id, safeName);
  toast("기본 닉네임을 저장했습니다.");
  return true;
}

function captureNavigationClick(event) {
  if (!event.target?.closest) return;
  if (pendingPointerClick && event.detail > 0 && Date.now() - pendingPointerClick.at < 10_000
    && (!Number.isFinite(event.pointerId) || event.pointerId === pendingPointerClick.pointerId)) {
    // 손을 떼는 순간 창이 닫히면 뒤이은 클릭이 창 아래의 버튼에 들어간다. 그 클릭은 버린다.
    const strayClick = event.isTrusted && !pendingPointerClick.button.contains(event.target);
    pendingPointerClick = null;
    if (strayClick) { event.preventDefault(); event.stopImmediatePropagation(); }
    return;
  }
  const pointerActivatedButton = event.target.closest("button");
  if (pointerActivatedButton && pointerFirstActivatedButtons.has(pointerActivatedButton)) {
    pointerFirstActivatedButtons.delete(pointerActivatedButton);
    return;
  }
  if (event.target.closest("#gameTaskbarNotice")) return;
  advanceActionNavigationFromClick(event.target);
}
function captureGameEscape(event) {
  if (event.key !== "Escape" || !state.gameActionPickerOpen) return;
  event.preventDefault();
  closeGameActionPicker();
}

function bindPointerFirstAction(container, selector, actionKey, handler) {
  if (!container) return;
  const pointerActivations = new Map();
  const resolveButton = (target) => target?.closest?.(selector) || null;
  if (!pointerFirstActionDispatcherInstalled) {
    document.addEventListener("pointerdown", () => { pendingPointerClick = null; }, true);
    document.addEventListener("pointerup", (event) => {
      const pending = pendingPointerFirstActions.get(event.pointerId);
      if (!pending) return;
      pendingPointerFirstActions.delete(event.pointerId);
      if (Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY) > 12) return;
      const button = resolvePointerActionAtPoint(pending, event.clientX, event.clientY);
      if (!button || button.disabled) return;
      const pendingClick = { pointerId: event.pointerId, at: Date.now(), button };
      pendingPointerClick = pendingClick;
      setTimeout(() => { if (pendingPointerClick === pendingClick) pendingPointerClick = null; }, 1_500);
      pointerFirstActivatedButtons.add(button);
      setTimeout(() => pointerFirstActivatedButtons.delete(button), 1_500);
      pending.pointerActivations.set(pending.key, Date.now());
      pending.handler(button, event);
      advanceActionNavigationFromClick(button);
    });
    document.addEventListener("pointercancel", (event) => pendingPointerFirstActions.delete(event.pointerId));
    pointerFirstActionDispatcherInstalled = true;
  }
  container.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    const button = resolveButton(event.target);
    if (!button || button.disabled) return;
    pendingPointerFirstActions.set(event.pointerId, {
      container, selector, actionKey, key: actionKey(button), handler,
      pointerActivations, startX: event.clientX, startY: event.clientY,
    });
  });
  container.addEventListener("click", (event) => {
    const button = resolveButton(event.target);
    if (!button || button.disabled) return;
    const key = actionKey(button);
    const pointerAt = pointerActivations.get(key);
    if (event.isTrusted && pointerAt && Date.now() - pointerAt < 1_500) {
      pointerActivations.delete(key);
      return;
    }
    pointerActivations.delete(key);
    handler(button, event);
  });
}

function resolvePointerActionAtPoint(pending, x, y) {
  const element = document.elementFromPoint(x, y);
  const button = element?.closest?.(pending.selector) || null;
  if (!button || !pending.container.contains(button) || pending.actionKey(button) !== pending.key) return null;
  return button;
}

function renderRoomList() {
  if (state.roomListConnectionFailed) {
    setMarkup($("roomList"), '<div class="room-list-empty"><b>서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.</b></div>');
    return;
  }
  if (!state.onlineReady && !state.onlineConnected) {
    setMarkup($("roomList"), '<div class="room-list-empty"><b>방 목록을 불러오는 중입니다.</b></div>');
    return;
  }
  if (!state.rooms.length) {
    setMarkup($("roomList"), '<div class="room-list-empty"><b>열려 있는 방이 없습니다.</b></div>');
    return;
  }
  setMarkup($("roomList"), state.rooms.map((room) => {
    const count = Number.isFinite(room.memberCount) ? room.memberCount : 0;
    const capacity = Number(room.capacity) || 30;
    return `<article class="room-row"><div class="room-row-info"><b>${room.secret ? '<i class="room-row-secret">비밀방</i> ' : ""}${esc(room.name)}</b><span>방장 ${esc(room.host)} · ${count} / ${capacity}명 · 코드 ${esc(room.id)}</span></div><button class="secondary-button compact-button" data-join-room="${esc(room.id)}" ${count >= capacity ? "disabled" : ""}>참가</button></article>`;
  }).join(""));
}

function createUserMember() {
  return { id: state.userId, nickname: userNickname(), avatar: avatarLetter(userNickname()), avatarUrl: state.googleProfile?.picture || null, blocks: new Set() };
}

function joinRoom(seed, password = null) {
  if (seed?.secret && password === null) { promptSecretRoomPassword(seed.id); return; }
  if (seed?.online && window.OnlineGame) { askLeaveQueue(() => onlineSend("room.join", { roomId: seed.id, ...(password === null ? {} : { password }) })); return; }
  toast("온라인 서버에서 만든 방만 참가할 수 있습니다.");
}

// 비밀방 비밀번호는 친구에게 알려 주는 방 암호다. type="password"로 두면 브라우저가 비밀번호를 추천하고 저장할지 물어보므로 글자 칸을 쓴다.
const ROOM_CODE_INPUT = 'type="text" maxlength="32" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"';
function promptSecretRoomPassword(roomId) {
  const normalizedRoomId = String(roomId || "").toUpperCase();
  state.pendingSecretRoomId = normalizedRoomId;
  openModal({
    title: "비밀방 참가",
    kicker: "비밀방",
    body: `<p>방장이 설정한 비밀번호를 입력하세요.</p><label class="section-kicker" for="joinRoomCode">참가 비밀번호</label><input class="modal-input" id="joinRoomCode" ${ROOM_CODE_INPUT} />`,
    confirmText: "참가",
    onConfirm: () => {
      const password = $("joinRoomCode")?.value || "";
      if (password.length < 4 || password.length > 32) {
        toast("비밀번호는 4~32자로 입력해 주세요.");
        promptSecretRoomPassword(normalizedRoomId);
        return;
      }
      askLeaveQueue(() => onlineSend("room.join", { roomId: normalizedRoomId, password }));
    },
    onCancel: () => {
      if (state.pendingSecretRoomId === normalizedRoomId) state.pendingSecretRoomId = null;
    },
  });
  $("joinRoomCode")?.focus();
}

async function newRoom(name, options = {}) {
  if (!window.OnlineGame) { toast("온라인 서버 설정을 확인해 주세요."); return; }
  if (state.roomCreating) return;
  state.roomCreating = true;
  try {
    if (!window.OnlineGame.connected) {
      toast("온라인 서버에 연결 중입니다. 잠시만 기다려 주세요.");
      await window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    if (!window.OnlineGame.send("room.create", { name, secret: Boolean(options.secret), password: options.password || "" })) throw new Error("방을 만들지 못했습니다. 서버 연결을 확인해 주세요.");
  } catch (error) {
    if (!window.OnlineGame.connected) setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
    toast(error?.message || "온라인 방을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    state.roomCreating = false;
  }
}

function renderLobby() {
  closeGameActionPicker();
  if (!state.room) return;
  const textInputs = captureTextInputState($("lobbyScreen"));
  const room = state.room;
  room.maxPlayers = Math.min(30, Math.max(3, Number(room.maxPlayers) || 30));
  room.bannedJobs = Array.isArray(room.bannedJobs) ? room.bannedJobs : [];
  room.randomJobs = Boolean(room.randomJobs);
  const isHost = room.hostId === state.userId;
  $("roomCodeLabel").textContent = room.id;
  $("lobbyRoomTypeLabel").textContent = room.secret ? "비밀방" : "공개방";
  $("lobbyRoomName").textContent = room.name;
  $("lobbyHostName").textContent = room.members.find((member) => member.id === room.hostId)?.nickname || "참가자";
  $("lobbyPlayerCount").textContent = `${room.members.length} / ${room.maxPlayers}`;
  $("phoneParticipantCount").textContent = `방 참가자 ${room.members.length}명`;
  const durationControl = $("gameDurationRange");
  const editingDuration = isHost && document.activeElement === durationControl;
  const durationMinutes = Math.min(60, Math.max(10, Number(editingDuration ? durationControl.value : room.durationMinutes) || 20));
  room.durationMinutes = durationMinutes;
  $("lobbyDurationDisplay").textContent = durationLabel(durationMinutes);
  if (!editingDuration) durationControl.value = String(durationMinutes);
  durationControl.disabled = !isHost;
  $("gameDurationOutput").textContent = durationLabel(durationMinutes);
  const mafiaRange = $("mafiaCountRange");
  const editingMafiaCount = isHost && document.activeElement === mafiaRange;
  const mafiaMaximum = maxMafiaCountFor(room.maxPlayers);
  room.mafiaCount = Math.min(mafiaMaximum, Math.max(1, Number(editingMafiaCount ? mafiaRange.value : room.mafiaCount) || 1));
  mafiaRange.max = String(mafiaMaximum);
  if (!editingMafiaCount) mafiaRange.value = String(room.mafiaCount);
  mafiaRange.disabled = !isHost;
  $("mafiaCountOutput").textContent = `${room.mafiaCount}명`;
  $("mafiaCountHelp").textContent = `지금 인원에서는 ${mafiaMaximum}명까지 둘 수 있습니다. 마피아가 늘면 투표 기회도 늘어납니다.`;
  $("mafiaCountDown").disabled = !isHost || room.mafiaCount <= 1;
  $("mafiaCountUp").disabled = !isHost || room.mafiaCount >= mafiaMaximum;
  const botCount = room.members.filter((member) => member.isBot).length;
  const botButton = $("addBotButton");
  botButton.textContent = `봇 추가 (${botCount}/29)`;
  botButton.title = `봇을 ${room.availableBotCount ?? Math.max(0, 29 - botCount)}명 더 추가할 수 있습니다.`;
  botButton.disabled = !isHost || !isOnlineRoom() || room.gameActive || room.members.length >= room.maxPlayers || botCount >= 29 || room.availableBotCount === 0;
  botButton.classList.toggle("hidden", !isHost || !isOnlineRoom());
  renderRoomPresetControls(room, isHost);
  setMarkup($("lobbyPlayerList"), room.members.map((member) => {
    const canEditJob = member.id === state.userId || (isHost && member.isBot);
    const drawsAtStart = !room.gameActive && (room.randomJobs || member.randomJob);
    const status = member.isBot ? `봇 · ${member.botStyle || "참가자"}` : member.connected === false ? "오프라인" : "";
    const jobControl = canEditJob
      ? `<div class="lobby-job-picker"><span>${member.id === state.userId ? "내 직업" : "봇 직업"}</span><button type="button" data-open-job-picker="${esc(member.id)}" aria-haspopup="dialog" ${canChooseJob(member, room) ? "" : "disabled"}><b>${drawsAtStart ? "랜덤" : jobLabel(member.jobId)}</b>${canChooseJob(member, room) ? "<small>바꾸기</small>" : ""}</button></div>`
      : '<span class="lobby-job-private">직업 선택 · 비공개</span>';
    const kickButton = isHost && member.id !== state.userId && !room.gameActive
      ? `<button type="button" class="lobby-kick-button" data-kick-player="${esc(member.id)}">강퇴</button>`
      : "";
    const playerColor = playerUiColor(member.id, room.members);
    return `<div class="lobby-player-row" data-ui-color="--player-color:${playerColor}">${avatarMarkup(member.nickname, member.avatarUrl, "avatar-block", member.frame, "", member.look)}<span class="lobby-person"><b>${nameMark(member.nickname, member.look)}${member.id === state.userId ? " · 나" : ""}</b>${status ? `<small>${esc(status)}</small>` : ""}</span>${jobControl}${member.id === room.hostId ? "<i class=\"host-chip\">방장</i>" : ""}${kickButton}</div>`;
  }).join(""));
  applyUiColors($("lobbyPlayerList"));
  renderJobPicker();
  const hostSelect = $("hostSelect");
  $("hostTools").classList.toggle("hidden", !isHost);
  $("hostMore").classList.toggle("hidden", !isHost);
  const previousHostSelection = hostSelect.value;
  const hostCandidates = room.members.filter((member) => !member.isBot && member.id !== state.userId && (!room.online || member.connected));
  hostSelect.innerHTML = hostCandidates.length
    ? hostCandidates.map((member) => `<option value="${esc(member.id)}" data-ui-color="color:${playerUiColor(member.id, room.members)}">● ${esc(member.nickname)}</option>`).join("")
    : "<option value=\"\">다른 접속 중인 플레이어 없음</option>";
  applyUiColors(hostSelect);
  if (hostCandidates.some((member) => member.id === previousHostSelection)) hostSelect.value = previousHostSelection;
  hostSelect.disabled = !isHost || !hostCandidates.length;
  $("transferHost").disabled = !isHost || !hostCandidates.length;
  $("disbandRoom").classList.toggle("hidden", !isHost);
  const minimumForMafiaCount = room.mafiaCount > 1 ? room.mafiaCount * 5 : 3;
  const missingPlayers = Math.max(0, minimumForMafiaCount - room.members.length);
  const rejoining = Boolean(room.online && room.gameActive);
  $("startMatchButton").classList.toggle("hidden", !isHost && !rejoining);
  $("startMatchButton").disabled = !rejoining && !isHost;
  $("startMatchButton").textContent = rejoining ? "게임으로 돌아가기 →" : missingPlayers > 0 ? "봇과 함께 시작 →" : "게임 시작 →";
  $("startMatchRequirement").textContent = room.online && room.gameActive
    ? "진행 중인 게임으로 돌아갑니다."
    : missingPlayers > 0
      ? isHost ? "친구를 기다리거나, 모자란 자리를 봇으로 채워 바로 시작하세요." : `${missingPlayers}명이 더 오면 시작할 수 있습니다.`
      : isHost ? "시작 인원을 채웠습니다. 게임을 시작할 수 있습니다." : "방장이 게임을 시작할 때까지 기다려 주세요.";
  $("startMatchButton").title = "";
  const lobbyChatFeed = $("lobbyChatFeed");
  const lobbyChatViewport = captureFeedViewport(lobbyChatFeed);
  setMarkup(lobbyChatFeed, room.chat.slice(-45).map((message) => `<div class="lobby-chat-message" data-feed-scroll-key="${esc(String(message.id || `${message.at || 0}-${message.nickname || ""}-${message.text || ""}`))}"><b>${esc(message.nickname)}</b><small>${new Date(message.at).toLocaleTimeString(LANG.locale, { hour: "2-digit", minute: "2-digit" })}</small><p${message.system ? "" : " data-raw data-talk"}>${esc(message.text)}</p></div>`).join(""));
  restoreFeedViewport(lobbyChatFeed, lobbyChatViewport, "bottom", "bottom");
  restoreTextInputState($("lobbyScreen"), textInputs);
}

function transferHost() {
  const nextHost = $("hostSelect").value;
  if (!state.room || !nextHost) return;
  const member = state.room.members.find((item) => item.id === nextHost);
  if (!member) return;
  if (isOnlineRoom()) {
    openModal({ title: "방장 넘기기", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p>`, confirmText: "방장 넘기기", onConfirm: () => onlineSend("room.host.transfer", { playerId: member.id }) });
    return;
  }
  openModal({ title: "방장 넘기기", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p><p>새 방장이 다시 넘기면 방장 권한을 돌려받을 수 있습니다.</p>`, confirmText: "방장 넘기기", onConfirm: () => { state.room.hostId = member.id; audit("room.host_transfer"); renderLobby(); toast(`${member.nickname}님에게 방장을 넘겼습니다.`); } });
}

function disbandRoom() {
  if (!state.room || state.room.hostId !== state.userId) return;
  if (isOnlineRoom()) {
    openModal({ title: "방 해산", body: "방을 닫고 모든 참가자를 내보낼까요?", confirmText: "방 해산", onConfirm: () => onlineSend("room.disband") });
    return;
  }
  openModal({ title: "방 해산", body: "이 방을 닫고 모든 참가자를 목록으로 돌려보낼까요?", confirmText: "방 해산", onConfirm: () => { audit("room.disband"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function leaveLobby() {
  if (!state.room) { showScreen("roomsScreen"); return; }
  if (isOnlineRoom()) {
    // 다시 들어올 수 있으므로 묻지 않고 나간다. 방장이 나가면 다른 사람이 방장이 된다.
    sendLeaveRoom(state.room.id);
    resetToRoomList();
    return;
  }
  if (state.room.hostId === state.userId && state.room.members.length > 1) {
    toast("방장이라면 먼저 방장을 넘기거나 방을 해산해 주세요.");
    return;
  }
  openModal({ title: "대기실 나가기", body: "현재 대기실에서 나와 방 목록으로 돌아갈까요?", confirmText: "나가기", onConfirm: () => { audit("room.leave"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

// 친구도 같은 스타일과 언어로 열리도록 주소에 적어 둔다. 휴대폰에서는 보낼 앱을 바로 고르고, 컴퓨터에서는 링크를 복사한다.
async function copyInvite() {
  if (!state.room) return;
  const invite = `${location.origin}${location.pathname}?room=${encodeURIComponent(state.room.id)}${state.room.secret ? "&secret=1" : ""}&style=${uiStyle()}${LANG.code === "ko" ? "" : `&lang=${LANG.code}`}`;
  countStep("invite_send");
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title: "라꾸까라차", text: LANG.t(state.lastResult || "마피아 게임 한 판 같이 해요! 누르면 바로 들어와요."), url: invite }); return; }
    catch (error) { if (error.name === "AbortError") return; }
  }
  try {
    await navigator.clipboard.writeText(invite);
    toast("초대 링크를 복사했습니다. 친구에게 붙여 넣으세요.");
  } catch {
    openModal({ title: "초대 링크", body: `<p>이 링크를 공유하면 같은 방을 찾을 수 있습니다.</p><input class="modal-input" value="${esc(invite)}" readonly aria-label="초대 링크" />`, confirmText: "닫기", hideCancel: true });
  }
}

// 채팅 창의 [신고] 단추. 남이 한 말 가운데 하나를 골라 보낸다.
function openChatReport() {
  const game = state.game && !state.game.ended ? state.game : null;
  const messages = game ? [...(game.messages || []), ...(game.voteChat || [])] : state.room?.chat || [];
  const others = messages.filter((message) => message.id && !message.system && !message.own && !["system", state.userId].includes(message.authorId))
    .sort((a, b) => b.at - a.at).slice(0, 30);
  if (!others.length) { toast("신고할 채팅이 없습니다."); return; }
  openModal({
    title: "채팅 신고",
    body: `<div class="report-list">${others.map((message) => `<label><input type="radio" name="reportMessage" value="${esc(message.id)}" /><b data-raw>${esc(message.nickname)}</b><span data-raw data-talk>${esc(message.text)}</span></label>`).join("")}</div>`,
    confirmText: "신고",
    onConfirm: () => {
      const messageId = document.querySelector('[name="reportMessage"]:checked')?.value;
      if (messageId) onlineSend("chat.report", { messageId });
      else toast("신고할 말을 골라 주세요.");
    },
  });
}

function addLobbyChat(text) {
  const clean = String(text || "").trim().slice(0, 160);
  if (!clean || !state.room) return;
  if (isOnlineRoom()) { onlineSend("room.chat", { text: clean }); return; }
  state.room.chat.push({ nickname: userNickname(), text: clean, at: Date.now() });
  renderLobby();
}

function startMatch() {
  if (isOnlineRoom() && state.room.gameActive && state.game) {
    onlineGameAction("rejoin");
    showScreen("gameScreen");
    setPhoneView("map");
    renderGame();
    return;
  }
  if (!state.room || state.room.hostId !== state.userId) { toast("방장만 게임을 시작할 수 있어요."); return; }
  if (!isOnlineRoom()) { toast("온라인 서버에 연결해 주세요."); return; }
  state.onlineStartCutinPending = true;
  clearTimeout(state.onlineSettingsTimer);
  onlineSend("room.settings", {
    durationMinutes: state.room.durationMinutes,
    mafiaCount: state.room.mafiaCount,
    maxPlayers: state.room.maxPlayers,
    bannedJobs: [...(state.room.bannedJobs || [])],
    randomJobs: Boolean(state.room.randomJobs),
  });
  // 사람이 모자라면 서버가 봇을 넣어 바로 시작한다.
  if (!onlineSend("game.start", { fill: state.room.members.length < (state.room.mafiaCount > 1 ? state.room.mafiaCount * 5 : 3) })) state.onlineStartCutinPending = false;
}

let gameCutinQueue = Promise.resolve();
function queueGameCutin(kind, detail, after, resultSound = "win") {
  const job = newAnnouncement();
  const queued = gameCutinQueue.then(() => {
    if (job.epoch !== announcementEpoch) return undefined;
    // 투표가 이미 끝났거나 너무 늦었으면 연출은 건너뛰고 뒤에 할 일(결과 창)만 한다.
    const late = kind !== "end" && !announcementIsCurrent(job, 12_000);
    if (late || (kind === "vote" && state.game?.voteState?.status !== "active")) return after?.();
    return showGameCutin(kind, detail, after, resultSound, job);
  });
  gameCutinQueue = queued.catch(() => {});
  return queued;
}

// 컷인 바탕: 어두운 픽셀이 가운데에서 바깥으로 한 번 퍼져 화면을 덮고, 끝나면 거꾸로 걷힌다.
// 눈이 부시지 않게 밝은 색, 번쩍임, 되풀이되는 움직임은 쓰지 않는다.
const CUTIN_TITLES = { start: "게임 시작!", boss: "보스 난입!", vote: "투표 시작!", end: "게임 종료" };
const CUTIN_BASE = [8, 12, 28];
const CUTIN_EDGES = { start: [24, 50, 102], boss: [92, 24, 42], vote: [62, 38, 96], win: [16, 72, 60], lose: [92, 24, 42] };
// 색이 바뀌는 곳을 바둑판처럼 섞어 주는 옛 게임의 점 무늬
const CUTIN_DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const CUTIN_CURTAIN_MS = 560, CUTIN_FADE_MS = 200;
function cutinCurtainPainter(look) {
  const canvas = $("cutinCurtain"), cell = Math.max(window.innerWidth, window.innerHeight) / 60;
  const columns = canvas.width = Math.ceil(window.innerWidth / cell), rows = canvas.height = Math.ceil(window.innerHeight / cell);
  const paint = canvas.getContext("2d"), edge = CUTIN_EDGES[look];
  const cells = [];
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < columns; x += 1) {
    const far = Math.hypot((x + .5) / columns - .5, (y + .5) / rows - .5) / Math.SQRT1_2;
    const grain = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
    // 가장자리로 갈수록 색이 조금씩 밝아진다.
    const tone = Math.max(0, Math.min(4, Math.floor(far * 5 - 1.4 + (CUTIN_DITHER[(y % 4) * 4 + x % 4] + .5) / 16))) / 4;
    cells.push({ x, y, at: far * .78 + grain * .22, color: `rgb(${CUTIN_BASE.map((value, index) => Math.round(value + (edge[index] - value) * tone))})` });
  }
  return (amount) => {
    paint.clearRect(0, 0, columns, rows);
    for (const item of cells) if (item.at <= amount) { paint.fillStyle = item.color; paint.fillRect(item.x, item.y, 1, 1); }
  };
}
function moveCutinCurtain(paint, opening, time = CUTIN_CURTAIN_MS) {
  return new Promise((resolve) => {
    const startedAt = performance.now();
    let done = false;
    const finish = () => { if (done) return; done = true; paint(opening ? 0 : 1, opening); resolve(); };
    const step = () => {
      if (done || document.hidden) return;
      const progress = (performance.now() - startedAt) / time;
      if (progress >= 1) return finish();
      paint(opening ? 1 - progress : progress, opening);
      requestAnimationFrame(step);
    };
    step();
    // 다른 탭을 보고 있으면 화면이 그려지지 않으므로 시간으로도 끝낸다.
    setTimeout(finish, time + 80);
  });
}

// 게임 시작, 투표, 게임 종료를 전체 화면 컷인으로 알린다.
function winnersWithSkins(game) {
  const won = game?.players.some((player) => player.role === "mafia") && ["citizen", "mafia"].includes(game.outcome) ? game.players.filter((player) => player.role === game.outcome && player.look) : [];
  return won.sort((one, two) => (two.id === state.userId) - (one.id === state.userId));
}
async function showGameCutin(kind, detail, after, resultSound = "win", job = newAnnouncement()) {
  const ending = kind === "end", overlay = $("gameCutin");
  const still = FX.level === "off";
  // 화면 스타일을 골랐으면 그 스타일의 장면(피, 하트, 성문, 파도 …)을 쓴다.
  // 이긴 사람 가운데 스킨을 쓰는 사람이 있으면 그 캐릭터들이 함께 서고, 연출 스킨이 있으면 그 장면으로 끝난다.
  const winners = ending ? winnersWithSkins(state.game) : [];
  const look = ending ? resultSound : kind;
  let scene = null, spare = null;
  try { scene = THEME_FX.curtain($("cutinCurtain"), look, winners.find((player) => player.look.fx)?.look.fx); } catch { /* 장면을 못 만들면 기본 커튼을 쓴다 */ }
  // 장면을 그리다 실패해도(그림을 못 받았을 때 등) 컷인은 반드시 나오고, 다음 컷인의 줄도 막히지 않는다.
  const paint = (...frame) => {
    if (!spare && scene) try { scene.paint(...frame); return; } catch { scene.stop(); }
    spare ||= cutinCurtainPainter(look);
    spare(frame[0]);
  };
  document.body.classList.toggle("game-starting", kind === "start");
  overlay.dataset.look = look;
  $("cutinTitle").textContent = CUTIN_TITLES[kind];
  $("cutinSubtitle").textContent = detail;
  // 난입한 보스의 모습은 보는 사람의 화면 스타일로 그린다.
  const boss = kind === "boss" && state.room?.boss, portrait = $("cutinBoss");
  portrait.classList.toggle("hidden", !boss);
  if (boss) portrait.src = bossPicture(state.game?.players.find((player) => player.id === boss.id)?.nickname, false);
  const crew = winners.filter((player) => skinFace(player.look)).slice(0, 4);
  $("cutinCrew").innerHTML = crew.map((player) => `<figure class="cutin-one"><img src="${skinFile(player.look.who, "m")}" alt="" /><figcaption>${nameMark(player.nickname, player.look)}</figcaption></figure>`).join("");
  overlay.classList.toggle("has-crew", crew.length > 0);
  paint(still ? 1 : 0);
  overlay.classList.toggle("is-still", still);
  overlay.classList.toggle("is-themed", Boolean(scene));
  overlay.classList.remove("hidden", "message-visible");
  void overlay.offsetWidth;
  overlay.classList.add("is-visible");
  try {
    if (!still) await moveCutinCurtain(paint, false, scene?.time);
    if (job.epoch !== announcementEpoch) return;
    overlay.classList.add("message-visible");
    if (scene && !spare && FX.level === "full") scene.idle();
    const voiceName = ending
      ? detail.includes("마피아") ? "mafiaVictory" : detail.includes("시민") ? "citizenVictory" : null
      : kind === "vote" ? "voteStarted" : "gameStarted";
    const shownAt = performance.now();
    const audioPlayback = Promise.all([
      Promise.resolve().then(() => playVoice(voiceName)).catch(() => {}),
      playSfxToEnd(ending ? resultSound : kind === "vote" ? "gavel" : kind === "boss" ? "matched" : "start").catch(() => {}),
    ]);
    let audioTimeout;
    try {
      await Promise.race([audioPlayback, new Promise((resolve) => { audioTimeout = setTimeout(resolve, scene ? 3_600 : 12_000); })]);
    } finally {
      clearTimeout(audioTimeout);
    }
    const remaining = 2_000 - (performance.now() - shownAt);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
  } finally {
    scene?.stop();
    // 그 사이 게임에서 나갔으면 화면은 이미 정리됐다. 다음 게임의 안내를 건드리지 않는다.
    if (job.epoch === announcementEpoch) {
      document.body.classList.remove("game-starting");
      overlay.classList.remove("message-visible");
      if (still) overlay.classList.remove("is-visible");
      await new Promise((resolve) => setTimeout(resolve, CUTIN_FADE_MS));
    }
    if (job.epoch === announcementEpoch && !still) await moveCutinCurtain(paint, true, scene?.time);
    if (job.epoch === announcementEpoch) { overlay.classList.add("hidden"); overlay.classList.remove("is-visible"); }
    if (job.epoch === announcementEpoch || ending) after?.();
  }
}

const GAME_APP_WINDOWS = Object.freeze({
  players: { id: "playersApp", label: "참가자" }, map: { id: "mapApp", label: "강남 지도" },
  chat: { id: "chatApp", label: "전체 채팅" }, social: { id: "socialApp", label: "SNS" },
  subscriptions: { id: "subscriptionApp", label: "알림 설정" },
  blocked: { id: "blockedApp", label: "차단 관리" },
  profile: { id: "phoneProfileApp", label: "내 프로필" }, vote: { id: "voteApp", label: "투표 채팅" },
  voteResult: { id: "voteResultApp", label: "투표 결과" }, rules: { id: "rulesApp", label: "게임 규칙" },
  garage: { id: "garageApp", label: "정비소" }, restaurant: { id: "restaurantApp", label: "식당" }, church: { id: "churchApp", label: "교회" },
});
function appWindowIsOpen(view) {
  const spec = GAME_APP_WINDOWS[view];
  return Boolean(spec && !$(spec.id)?.classList.contains("hidden"));
}
function updatePhoneAppWindowScale(app) {
  if (!app) return;
  if (!app.clientWidth || !app.clientHeight) return;
  // Keep the 900×600 app design proportional and fit it to the tighter viewport dimension.
  const scale = Math.min(1.8, Math.max(.55, Math.min(app.clientWidth / 900, app.clientHeight / 600)));
  app.style.setProperty("--app-window-scale", scale.toFixed(2));
  app.style.setProperty("--app-font-size", `${Math.max(14, 14 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-small-size", `${Math.max(13, 12 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-title-size", `${Math.max(15, 20 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-heading-size", `${Math.max(15, 18 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-control-height", `${Math.max(32, 38 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-space", `${Math.max(5, 8 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-padding", `${Math.max(8, 12 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-row-gap", `${Math.max(7, 10 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-row-padding", `${Math.max(8, 12 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-avatar-size", `${Math.max(30, 38 * scale).toFixed(1)}px`);
  app.style.setProperty("--app-block-width", `${Math.max(64, 72 * scale).toFixed(1)}px`);
}
function renderAppWindowTaskbar() {
  const quickActionButton = $("toggleQuickActions");
  const quickActionsVisible = Boolean(state.game && !state.game.ended && state.quickActionsOpen);
  if (quickActionButton) {
    quickActionButton.classList.toggle("active", quickActionsVisible);
    quickActionButton.setAttribute("aria-pressed", String(quickActionsVisible));
    quickActionButton.disabled = !state.game || state.game.ended;
  }
}
const FACILITY_APP_CONFIG = Object.freeze({
  garage: { facility: "garage", icon: "openGarageApp", action: "garage.tire", label: "정비소" },
  restaurant: { facility: "restaurant", icon: "openRestaurantApp", action: "restaurant.soup", label: "식당" },
  church: { facility: "church", icon: "openChurchApp", action: "church.prayer.hold", label: "교회" },
});
function facilityAppAvailable(view) {
  const config = FACILITY_APP_CONFIG[view];
  const game = state.game;
  const me = currentPlayer();
  const facility = config && game?.world?.facilities?.[config.facility];
  const position = game?.world?.position;
  return Boolean(config && !game?.ended && me?.alive && me.role === "citizen" && facility && position && !secondsUntil(game.world.buildingsOffClientUntil)
    && Math.hypot(Number(position.x) - Number(facility.x), Number(position.y) - Number(facility.y)) <= 10);
}
function syncFacilityAppShortcuts() {
  const wrapper = $("facilityAppIcons");
  if (!wrapper) return;
  if (state.game && !state.game.ended) prepareFacilityArt();
  let visible = 0;
  for (const view of Object.keys(FACILITY_APP_CONFIG)) {
    const config = FACILITY_APP_CONFIG[view];
    const button = $(config.icon);
    const available = facilityAppAvailable(view);
    button?.classList.toggle("facility-shortcut-unavailable", !available);
    if (button) {
      button.disabled = !available;
      button.setAttribute("aria-hidden", String(!available));
    }
    if (available) visible += 1;
    else {
      cancelFacilityPuzzle(view);
      if (appWindowIsOpen(view)) closePhoneAppWindow($(GAME_APP_WINDOWS[view].id));
    }
  }
  wrapper.classList.toggle("hidden", visible === 0);
  if (visible) placeFacilityShortcuts(wrapper);
}
// 휴대폰은 자리가 좁아 안내 창과 겹치기 쉽다. 비어 있는 가장 넓은 높이를 찾아 그 가운데에 시설 단추를 놓는다.
function placeFacilityShortcuts(wrapper) {
  if (innerWidth > 760) { wrapper.style.removeProperty("top"); return; }
  const home = wrapper.offsetParent?.getBoundingClientRect();
  if (!home) return;
  const taken = [...document.querySelectorAll("#phoneHome .phone-app-icon:not(.facility-shortcut), #phoneHome .phone-home-heading, #gameActionPanel")]
    .filter((item) => item.offsetParent !== null || getComputedStyle(item).position === "fixed").map((item) => item.getBoundingClientRect()).filter((box) => box.height > 0 && box.width > 0 && getComputedStyle(wrapper).visibility !== "hidden");
  const own = wrapper.getBoundingClientRect(), side = taken.filter((box) => box.right > own.left && box.left < own.right).sort((a, b) => a.top - b.top);
  let from = home.top, best = [home.top, 0];
  for (const box of [...side, { top: home.bottom, bottom: home.bottom }]) { if (box.top - from > best[1]) best = [from, box.top - from]; from = Math.max(from, box.bottom); }
  wrapper.style.setProperty("top", `${Math.round(best[0] - home.top + Math.max(4, (best[1] - own.height) / 2))}px`, "important");
}
// 시설을 벗어나거나 암살당하면 하던 미션을 버린다. 남겨 두면 돌아왔을 때 새로 시작할 수 없다.
function cancelFacilityPuzzle(view) {
  if (!Object.hasOwn(state.facilityPuzzleRefreshTimers, view)) return;
  if (state.facilityPuzzlePending?.action === FACILITY_APP_CONFIG[view].action) state.facilityPuzzlePending = null;
  if (state.facilityPuzzleRefreshTimers[view]) clearInterval(state.facilityPuzzleRefreshTimers[view]);
  state.facilityPuzzleRefreshTimers[view] = null;
  state.facilityPuzzles[view] = null;
}
function clearFacilityPuzzleRefreshTimers() {
  for (const view of ["garage", "restaurant"]) {
    const timer = state.facilityPuzzleRefreshTimers?.[view];
    if (timer) clearInterval(timer);
    if (state.facilityPuzzleRefreshTimers) state.facilityPuzzleRefreshTimers[view] = null;
  }
  if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
  state.restaurantSoupIdleTimer = null;
  updateRestaurantRefillCountdown(0);
}
function initializeGaragePuzzle() {
  const scene = $("garageScene");
  const slot = $("garageTargetSlot");
  const tire = $("garageTirePiece");
  if (!scene || !slot || !tire) return;
  const existing = state.facilityPuzzles.garage;
  if (existing?.complete && Number(existing.refreshAt || 0) > Date.now()) return;
  if (existing && !existing.complete) return;
  const world = uiStyle(), spots = GARAGE_SPOT[world].map(([left, top, width, height]) => ({ x: left + width / 2, y: top + height / 2, width, height }));
  const targetIndex = Math.floor(Math.random() * spots.length);
  // 타이어는 자동차를 가리지 않는 곳(왼쪽 벽, 오른쪽 벽, 두 바퀴 사이 바닥)에 놓인다.
  // 큰 부품은 바닥에 두면 자리와 겹치므로 벽 쪽에만, 돛은 배 아래쪽 양옆에, 냉각 팬은 먼 쪽 책상 위에 둔다.
  const places = world === "dev" ? [targetIndex ? [16, 17, 74, 75] : [83, 84, 74, 75]] : world === "pirate" ? [[12, 14, 80, 82], [86, 88, 80, 82]] : world === "space" || spots[targetIndex].height > 30 ? [[9, 21, 15, 32], [74, 91, 15, 32]] : [[9, 21, 15, 32], [74, 91, 15, 32], [43, 58, 87, 87]];
  const [left, right, top, bottom] = places[Math.floor(Math.random() * places.length)];
  const inside = (value, size) => Math.max(size / 2 + 1, Math.min(99 - size / 2, value)), { width: partWidth, height: partHeight } = spots[targetIndex];
  const initial = { x: inside(left + Math.random() * (right - left), partWidth), y: inside(top + Math.random() * (bottom - top), partHeight) };
  state.facilityPuzzles.garage = { targetIndex, initial, complete: false, dragging: false };
  const target = spots[targetIndex];
  prepareFacilityArt(world);
  // 테마가 깔아 둔 예전 그림은 치운다.
  scene.style.setProperty("background-image", "none", "important");
  tire.style.setProperty("background", "none", "important");
  scene.dataset.world = world;
  showPicture($("garageCar"), `./assets/garage/${world}.webp`);
  showPicture($("garageGap"), `./assets/garage/${world}-gap${targetIndex}.webp`);
  showPicture($("garagePart"), `./assets/garage/${world}-part${targetIndex}.webp`);
  $("garageGap").classList.remove("hidden");
  for (const part of [$("garageGap"), slot, tire]) { part.style.width = `${target.width}%`; part.style.height = `${target.height}%`; }
  $("garageGap").style.left = `${target.x}%`;
  $("garageGap").style.top = `${target.y}%`;
  slot.classList.remove("hidden");
  slot.style.left = `${target.x}%`;
  slot.style.top = `${target.y}%`;
  tire.style.left = `${initial.x}%`;
  tire.style.top = `${initial.y}%`;
  tire.disabled = false;
  $("garageFacilityStatus").textContent = "타이어를 초록 표시가 있는 바퀴 자리에 끌어다 놓으세요.";
}
// 음식과 차 그림. 자리는 그림 크기에 대한 퍼센트 [왼쪽, 위, 너비, 높이]이고, studio/draw 의 food.py 와 garage.py 가 알려 준다.
const FOOD_SPOT = {/*음식 시작*/ classic: [20.91, 19.53, 57.93, 47.27], horror: [20.31, 32.23, 56.25, 31.25], pink: [23.32, 12.5, 53.61, 41.8], cyber: [23.56, 31.25, 53.12, 31.64], dungeon: [18.99, 21.68, 61.78, 41.41], pirate: [12.98, 15.04, 73.56, 57.42], space: [19.59, 23.05, 64.42, 34.38], dev: [20.91, 30.86, 58.65, 34.38] /*음식 끝*/};
const GARAGE_SPOT = {/*차 시작*/ classic: [[10.7, 63.26, 15.99, 25.19], [74.04, 63.07, 16.23, 25.57]], horror: [[12.98, 58.33, 14.3, 22.54], [71.88, 58.33, 14.3, 22.54]], pink: [[2.16, 57.95, 22.24, 39.2], [68.27, 53.41, 28.97, 45.64]], cyber: [[18.63, 44.13, 13.1, 20.64], [72.48, 44.13, 13.1, 20.64]], dungeon: [[26.8, 54.36, 22.96, 41.48], [65.87, 55.11, 18.63, 36.93]], pirate: [[16.95, 32.39, 23.2, 30.49], [43.27, 26.33, 25.48, 34.47]], space: [[36.42, 58.33, 14.54, 22.92], [50.12, 58.33, 14.54, 22.92]], dev: [[17.07, 19.51, 30.65, 48.3], [52.04, 19.51, 30.65, 48.3]] /*차 끝*/};
const facilityPictures = new Map();
// 게임이 시작되면 시설 그림을 미리 받아 풀어 둔다. 누르는 순간에 받으면 잠깐 비어 보인다.
function prepareFacilityArt(world = uiStyle()) {
  if (facilityPictures.has(world)) return;
  facilityPictures.set(world, [`food/${world}`, `food/${world}-soup`, `garage/${world}`, ...[0, 1].flatMap((index) => [`garage/${world}-part${index}`, `garage/${world}-gap${index}`])].map((name) => {
    const image = new Image();
    image.fetchPriority = "low";
    image.src = `./assets/${name}.webp`;
    image.decode?.().catch(() => { /* 화면에 낼 때 다시 받는다 */ });
    return image;
  }));
}
// 창이 낮아도 그림이 잘리지 않게, 글을 뺀 나머지 높이에 맞춰 그림 너비를 정한다.
function fitFacilityScene(body) {
  const scene = body.querySelector("#garageScene, #restaurantSoupCanvas");
  if (!scene || !body.clientHeight) return;
  const css = getComputedStyle(body), gap = Number.parseFloat(css.rowGap) || 0;
  const rest = [...body.children].reduce((sum, item) => item === scene || !item.offsetHeight ? sum : sum + item.offsetHeight + gap, Number.parseFloat(css.paddingTop) + Number.parseFloat(css.paddingBottom) + 8);
  body.style.setProperty("--scene-room", `${Math.max(220, Math.floor((body.clientHeight - rest) * (scene.id === "garageScene" ? 832 / 528 : 832 / 512)))}px`);
}
const facilitySceneWatch = typeof ResizeObserver === "function" ? new ResizeObserver((list) => { for (const { target } of list) fitFacilityScene(target); }) : null;
for (const body of document.querySelectorAll("#garageApp .facility-app-body, #restaurantApp .facility-app-body")) facilitySceneWatch?.observe(body);
// 같은 그림이면 건드리지 않고, 받지 못했으면 잠시 뒤 몇 번 더 받아 본다.
function showPicture(image, url) {
  if (image.dataset.url === url) return;
  image.dataset.url = url;
  let left = 4;
  image.onerror = () => { if (left-- > 0) setTimeout(() => { if (image.dataset.url === url) image.src = `${url}?again=${left}`; }, 1_200); };
  image.src = url;
}
function placeInScene(element, [left, top, width, height]) {
  Object.assign(element.style, { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` });
}
// 그릇은 그대로 두고 국물만 줄인다. 누를 때마다 그림을 바꾸지 않으므로 비어 보이는 때가 없다.
function renderRestaurantSoupStage(level) {
  const soup = $("restaurantSoupStageImage"), world = uiStyle();
  if (!soup) return;
  const stage = Math.max(0, Math.min(15, Math.floor(Number(level) || 0)));
  prepareFacilityArt(world);
  showPicture($("restaurantSoupBowl"), `./assets/food/${world}.webp`);
  showPicture(soup, `./assets/food/${world}-soup.webp`);
  placeInScene(soup, FOOD_SPOT[world]);
  soup.style.transform = `translateY(${(1 - stage / 15) * 9}%) scale(${stage ? .5 + .5 * (stage / 15) ** .8 : .42})`;
  soup.style.opacity = stage ? "1" : "0";
  soup.alt = stage === 0 ? "국물이 비워진 그릇" : `국물이 ${stage}단계 남은 순두부찌개`;
}
function randomRestaurantSoupLevel() {
  return 5 + Math.floor(Math.random() * 11);
}
function updateRestaurantRefillCountdown(seconds = 0) {
  const countdown = $("restaurantSoupRefillCountdown");
  if (!countdown) return;
  const remaining = Math.max(0, Math.ceil(Number(seconds) || 0));
  countdown.textContent = remaining > 0 ? `${remaining}초` : "";
  countdown.classList.toggle("hidden", remaining <= 0);
  setSoupHint(remaining > 0);
  if (remaining > 0) $("restaurantSoupStopText").textContent = `${remaining}초 뒤 새 그릇`;
}
// 다 비우면 그림 한가운데에 그만 누르라는 표시를 띄운다. 표시가 있는 동안에는 눌러도 아무 일이 없다.
function setSoupHint(empty) {
  $("restaurantSoupStop").classList.toggle("hidden", !empty);
  if (empty) $("restaurantSoupStopText").textContent = "다 비웠습니다";
  const hint = $("restaurantSoupHint");
  if (hint) hint.textContent = empty ? "다 비웠습니다! 다시 찰 때까지 누르지 마세요." : "빠르게 눌러 국물을 비우세요. 다 비우면 그만 누르세요.";
}
function scheduleRestaurantSoupIdleReset(puzzle) {
  if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
  state.restaurantSoupIdleTimer = null;
  if (!puzzle || puzzle.phase !== "eating") return;
  const roundId = puzzle.roundId;
  state.restaurantSoupIdleTimer = setTimeout(() => {
    state.restaurantSoupIdleTimer = null;
    if (state.facilityPuzzles.restaurant !== puzzle || puzzle.phase !== "eating" || puzzle.roundId !== roundId) return;
    const next = randomRestaurantSoupLevel();
    puzzle.initial = next;
    puzzle.remaining = next;
    puzzle.lastClickAt = 0;
    renderRestaurantSoupStage(next);
    $("restaurantFacilityStatus").textContent = "";
  }, 700);
}
function initializeRestaurantPuzzle(force = false, reason = "") {
  const container = $("restaurantSoupTargets");
  const clickSurface = $("restaurantSoupClick");
  if (!container || !clickSurface) return;
  const existing = state.facilityPuzzles.restaurant;
  if (state.facilityPuzzlePending?.action === "restaurant.soup") return;
  if (!force && existing?.complete && Number(existing.refreshAt || 0) > Date.now()) return;
  if (!force && existing && !existing.complete && existing.layoutVersion === 16) return;
  if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
  state.restaurantSoupIdleTimer = null;
  updateRestaurantRefillCountdown(0);
  const initial = randomRestaurantSoupLevel();
  const puzzle = { remaining: initial, initial, complete: false, phase: "eating", roundId: (existing?.roundId || 0) + 1, lastClickAt: 0, layoutVersion: 16 };
  state.facilityPuzzles.restaurant = puzzle;
  clickSurface.disabled = false;
  renderRestaurantSoupStage(initial);
  $("restaurantFacilityStatus").textContent = "";
}
function scheduleFacilityPuzzleRefresh(view) {
  const timers = state.facilityPuzzleRefreshTimers;
  if (timers?.[view]) clearInterval(timers[view]);
  const refillMs = view === "restaurant" ? 2_000 + Math.floor(Math.random() * 1_001) : 5_000;
  let seconds = Math.ceil(refillMs / 1_000);
  const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
  const puzzle = state.facilityPuzzles[view];
  if (puzzle) {
    puzzle.refreshAt = Date.now() + refillMs;
    if (view === "restaurant") puzzle.phase = "refill";
  }
  if (view === "restaurant") updateRestaurantRefillCountdown(seconds);
  if (view === "restaurant") $("restaurantSoupClick").disabled = false;
  if (status) status.textContent = view === "restaurant"
    ? "\uAC15\uD654 \uC644\uB8CC \u00B7 \uB9AC\uD544 \uB300\uAE30 " + seconds + "\uCD08"
    : "\uAC15\uD654 \uC644\uB8CC \u00B7 " + seconds + "\uCD08 \uB4A4 \uB2E4\uC2DC \uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.";
  timers[view] = setInterval(() => {
    const remainingMs = Number(state.facilityPuzzles[view]?.refreshAt || 0) - Date.now();
    seconds = Math.max(0, Math.ceil(remainingMs / 1_000));
    if (view === "restaurant") updateRestaurantRefillCountdown(seconds);
    if (seconds > 0) {
      if (status) status.textContent = view === "restaurant"
        ? "\uAC15\uD654 \uC644\uB8CC \u00B7 \uB9AC\uD544 \uB300\uAE30 " + seconds + "\uCD08"
        : "\uAC15\uD654 \uC644\uB8CC \u00B7 " + seconds + "\uCD08 \uB4A4 \uB2E4\uC2DC \uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4.";
      return;
    }
    clearInterval(timers[view]);
    timers[view] = null;
    state.facilityPuzzles[view] = null;
    if (view === "restaurant" && facilityAppAvailable(view)) initializeRestaurantPuzzle();
    else if (view === "garage" && appWindowIsOpen(view) && facilityAppAvailable(view)) initializeGaragePuzzle();
  }, view === "restaurant" ? 200 : 1_000);
}
function facilityPuzzleActionComplete(action) {
  const view = action === "garage.tire" ? "garage" : action === "restaurant.soup" ? "restaurant" : null;
  if (!view) return;
  const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
  const puzzle = state.facilityPuzzles[view];
  if (puzzle) puzzle.complete = true;
  state.facilityPuzzlePending = null;
  if (view === "restaurant") state.soupReadyAt = Date.now() + 4_000;
  if (view === "garage") {
    const refreshTimer = state.facilityPuzzleRefreshTimers.garage;
    if (refreshTimer) clearInterval(refreshTimer);
    state.facilityPuzzleRefreshTimers.garage = null;
    state.facilityPuzzles.garage = null;
    const tire = $("garageTirePiece");
    if (tire) tire.disabled = false;
    if (appWindowIsOpen("garage") && facilityAppAvailable("garage")) initializeGaragePuzzle();
    if (status) status.textContent = "버스가 조금 빨라졌습니다. 다음 타이어를 놓으세요.";
    return;
  }
  if (status) status.textContent = view === "garage" ? `타이어 교체 완료! 강화가 적용되었습니다. 잠시 뒤 다시 할 수 있습니다.` : `한 그릇 완료! 강화가 적용되었습니다. 잠시 뒤 다시 할 수 있습니다.`;
  if (view === "garage") $("garageTirePiece").disabled = true;
  scheduleFacilityPuzzleRefresh(view);
}
function scheduleGaragePuzzleRetry(delayMs = 1_200) {
  const timers = state.facilityPuzzleRefreshTimers;
  if (timers.garage) clearInterval(timers.garage);
  timers.garage = setTimeout(() => {
    timers.garage = null;
    state.facilityPuzzles.garage = null;
    if (appWindowIsOpen("garage") && facilityAppAvailable("garage")) initializeGaragePuzzle();
  }, delayMs);
}
function submitFacilityPuzzle(action) {
  if (state.facilityPuzzlePending) return;
  state.facilityPuzzlePending = {
    action,
    since: Date.now(),
    previousCompletionAt: Number(state.game?.world?.facilityCompletion?.at || 0),
  };
  const view = action === "garage.tire" ? "garage" : "restaurant";
  const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
  if (status) status.textContent = "작업을 등록했습니다. 잠시 기다려 주세요.";
  if (view === "garage") $("garageTirePiece").disabled = true;
  if (view === "restaurant") $("restaurantSoupClick").disabled = false;
  // 서버는 순두부를 4초에 한 그릇만 받는다. 더 빨리 비웠으면 거절되지 않게 남은 만큼 기다렸다가 등록한다.
  const wait = view === "restaurant" ? state.soupReadyAt - Date.now() : 0;
  if (wait > 0) {
    const pending = state.facilityPuzzlePending;
    setTimeout(() => { if (state.facilityPuzzlePending === pending) sendFacilityPuzzle(action, view, status); }, wait);
  } else sendFacilityPuzzle(action, view, status);
}
function sendFacilityPuzzle(action, view, status) {
  if (!onlineGameAction("facility.action", { action })) {
    state.facilityPuzzlePending = null;
    const puzzle = state.facilityPuzzles[view];
    if (puzzle) puzzle.complete = false;
    if (view === "garage") $("garageTirePiece").disabled = false;
    if (view === "restaurant") $("restaurantSoupClick").disabled = true;
    if (status) status.textContent = view === "garage" ? "등록하지 못했습니다. 잠시 뒤 새 타이어가 나옵니다." : "등록하지 못했습니다. 새 그릇으로 다시 시작합니다.";
    if (view === "garage") scheduleGaragePuzzleRetry();
    if (view === "restaurant") initializeRestaurantPuzzle(true);
  }
}
// 내가 하는 시설 작업과, 내가 알 수 있는 전력 해킹. 둘은 동시에 진행될 수 있다.
function ownFacilityTask(game = state.game) {
  const task = game?.world?.facilityTask || game?.facilityTask;
  return task && task.own !== false && task.action !== "power.hack" ? task : null;
}
function activeHackTask(game = state.game) {
  const task = game?.world?.hackTask || game?.world?.facilityTask || game?.facilityTask;
  return task?.action === "power.hack" ? task : null;
}
function syncFacilityPuzzleProgress(game) {
  const pending = state.facilityPuzzlePending;
  if (!pending) return;
  const task = ownFacilityTask(game);
  if (task?.action === pending.action) {
    pending.started = true;
    const deadline = Number(task.clientCompletesAt || task.completesAt || 0);
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const status = $(pending.action === "garage.tire" ? "garageFacilityStatus" : "restaurantFacilityStatus");
    if (status) status.textContent = `${pending.action === "garage.tire" ? "타이어 교체" : "순두부 먹기"} 중 · ${formatTimer(seconds)}`;
  }
  const completion = game.world?.facilityCompletion;
  if (completion?.action === pending.action && Number(completion.at) > pending.previousCompletionAt) {
    facilityPuzzleActionComplete(pending.action);
    return;
  }
  if (Date.now() - pending.since > 20_000 && (!pending.started || task?.action !== pending.action)) {
    const action = pending.action;
    state.facilityPuzzlePending = null;
    const view = action === "garage.tire" ? "garage" : "restaurant";
    if (state.facilityPuzzles[view]) state.facilityPuzzles[view].complete = false;
    const status = $(view === "garage" ? "garageFacilityStatus" : "restaurantFacilityStatus");
    if (view === "restaurant") {
      initializeRestaurantPuzzle(true, "응답이 없습니다. 새 그릇으로 다시 시작합니다.");
      return;
    }
    if (status) status.textContent = "\uC791\uC5C5\uC774 \uC811\uC218\uB418\uC9C0 \uC54A\uC558\uC2B5\uB2C8\uB2E4. \uB2E4\uC2DC \uC2DC\uB3C4\uD574 \uC8FC\uC138\uC694.";
    $("garageTirePiece").disabled = false;
    scheduleGaragePuzzleRetry();
  }
}
function setupFacilityPuzzleInteractions() {
  setupFacilityControl();
  const tire = $("garageTirePiece");
  const scene = $("garageScene");
  if (tire && scene) {
    tire.addEventListener("pointerdown", (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle || puzzle.complete || state.facilityPuzzlePending || !facilityAppAvailable("garage")) return;
      event.preventDefault();
      event.stopPropagation();
      puzzle.dragging = true;
      const tireBounds = tire.getBoundingClientRect();
      // Recenter the dragged tire under the pointer instead of preserving the grabbed corner.
      puzzle.grabOffsetX = tireBounds.width / 2;
      puzzle.grabOffsetY = tireBounds.height / 2;
      puzzle.pointerId = event.pointerId;
      const sceneBounds = scene.getBoundingClientRect();
      const halfWidth = tireBounds.width / 2;
      const halfHeight = tireBounds.height / 2;
      const centerX = Math.max(halfWidth, Math.min(sceneBounds.width - halfWidth, event.clientX - sceneBounds.left));
      const centerY = Math.max(halfHeight, Math.min(sceneBounds.height - halfHeight, event.clientY - sceneBounds.top));
      tire.style.left = `${centerX / Math.max(1, sceneBounds.width) * 100}%`;
      tire.style.top = `${centerY / Math.max(1, sceneBounds.height) * 100}%`;
      try { tire.setPointerCapture(event.pointerId); } catch { /* synthetic assistant drags bubble through the same scene handlers */ }
      $("garageFacilityStatus").textContent = "타이어를 초록 표시가 있는 바퀴 자리로 끌어다 놓으세요.";
    });
    const moveTireWithPointer = (event, puzzle) => {
      if (puzzle.pointerId != null && event.pointerId !== puzzle.pointerId) return;
      const bounds = scene.getBoundingClientRect();
      const tireBounds = tire.getBoundingClientRect();
      const halfWidth = tireBounds.width / 2;
      const halfHeight = tireBounds.height / 2;
      const centerX = Math.max(halfWidth, Math.min(bounds.width - halfWidth, event.clientX - bounds.left - puzzle.grabOffsetX + halfWidth));
      const centerY = Math.max(halfHeight, Math.min(bounds.height - halfHeight, event.clientY - bounds.top - puzzle.grabOffsetY + halfHeight));
      tire.style.left = `${centerX / Math.max(1, bounds.width) * 100}%`;
      tire.style.top = `${centerY / Math.max(1, bounds.height) * 100}%`;
    };
    scene.addEventListener("pointermove", (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle?.dragging) return;
      moveTireWithPointer(event, puzzle);
    });
    const finishDrag = (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle?.dragging) return;
      if (puzzle.pointerId != null && event.pointerId !== puzzle.pointerId) return;
      moveTireWithPointer(event, puzzle);
      puzzle.dragging = false;
      puzzle.pointerId = null;
      try { if (tire.hasPointerCapture(event.pointerId)) tire.releasePointerCapture(event.pointerId); } catch { /* capture may not exist for synthetic input */ }
      const target = $("garageTargetSlot").getBoundingClientRect();
      const tireBounds = tire.getBoundingClientRect();
      const tireCenterX = tireBounds.left + tireBounds.width / 2;
      const tireCenterY = tireBounds.top + tireBounds.height / 2;
      const accepted = tireCenterX >= target.left && tireCenterX <= target.right
        && tireCenterY >= target.top && tireCenterY <= target.bottom;
      if (accepted) {
        tire.style.left = $("garageTargetSlot").style.left;
        tire.style.top = $("garageTargetSlot").style.top;
        $("garageTargetSlot").classList.add("hidden");
        submitFacilityPuzzle("garage.tire");
      } else {
        tire.style.left = `${puzzle.initial.x}%`;
        tire.style.top = `${puzzle.initial.y}%`;
        $("garageFacilityStatus").textContent = "그 자리가 아닙니다. 초록 표시된 바퀴에 놓아 주세요.";
      }
    };
    scene.addEventListener("pointerup", finishDrag);
    scene.addEventListener("pointercancel", (event) => {
      const puzzle = state.facilityPuzzles.garage;
      if (!puzzle?.dragging) return;
      if (puzzle.pointerId != null && event.pointerId !== puzzle.pointerId) return;
      puzzle.dragging = false;
      puzzle.pointerId = null;
      tire.style.left = `${puzzle.initial.x}%`;
      tire.style.top = `${puzzle.initial.y}%`;
    });
  }
  const soupClick = $("restaurantSoupClick");
  soupClick?.addEventListener("click", () => {
    let puzzle = state.facilityPuzzles.restaurant;
    if (!puzzle || !facilityAppAvailable("restaurant")) return;
    if (state.facilityPuzzlePending || puzzle.complete || puzzle.phase !== "eating") return;
    const now = Date.now();
    if (puzzle.lastClickAt && now - Number(puzzle.lastClickAt) > 700) {
      initializeRestaurantPuzzle(true);
      puzzle = state.facilityPuzzles.restaurant;
      if (!puzzle || puzzle.phase !== "eating") return;
    }
    puzzle.lastClickAt = now;
    scheduleRestaurantSoupIdleReset(puzzle);
    puzzle.remaining = Math.max(0, puzzle.remaining - 1);
    renderRestaurantSoupStage(puzzle.remaining);
    if (puzzle.remaining > 0) {
      $("restaurantFacilityStatus").textContent = "국물 " + puzzle.remaining + "/" + puzzle.initial;
      return;
    }
    if (state.restaurantSoupIdleTimer) clearTimeout(state.restaurantSoupIdleTimer);
    state.restaurantSoupIdleTimer = null;
    puzzle.complete = true;
    puzzle.phase = "submitting";
    setSoupHint(true);
    $("restaurantFacilityStatus").textContent = "\uADF8\uB987\uC744 \uBE44\uC6E0\uC2B5\uB2C8\uB2E4. \uAC15\uD654 \uC791\uC5C5\uC744 \uB4F1\uB85D\uD569\uB2C8\uB2E4.";
    submitFacilityPuzzle("restaurant.soup");
  });
}
// 스타일이 비워 둔 자리. 좁은 화면이나 기본 스타일처럼 따로 정하지 않았으면 null 이다.
function styleWorkArea(width, height) {
  const css = getComputedStyle(document.documentElement), [l, t, r, b] = ["l", "t", "r", "b"].map((side) => Number.parseFloat(css.getPropertyValue("--work-" + side)));
  // 배우는 동안에는 안내하는 사람의 칸을 비켜서 창을 연다. 칸이 위에 있으면 그 아래에, 아래에 있으면 그 위에 연다.
  const slim = state.tutorialMode && $("tutorialGuide").classList.contains("is-slim") ? $("tutorialGuide") : null;
  const guide = slim ? slim.offsetHeight + 10 : 0, low = guide > 0 && slim.offsetTop + slim.offsetHeight / 2 > height / 2;
  if (low && width >= 900) {
    const from = Number.isFinite(t) ? t : 12;
    return { left: Number.isFinite(l) ? l : 326, top: from, width: Math.max(320, width - (Number.isFinite(l) && Number.isFinite(r) ? l + r : 346)), height: Math.max(220, slim.offsetTop - 14 - from) };
  }
  if ([l, t, r, b].every(Number.isFinite)) return { left: l, top: t + guide, width: Math.max(320, width - l - r), height: Math.max(220, height - t - guide - (guide ? 8 : b)) };
  return guide && width >= 900 ? { left: 326, top: 12 + guide, width: width - 346, height: height - 24 - guide } : null;
}
// 사용자가 직접 옮기거나 크기를 바꾼 창의 자리
const appWindowBoxes = new Map();
function placePhoneAppWindow(app, view) {
  if (!app) return;
  const layoutVersion = "win97-shortcuts-window-drag-20261222-d";
  if (app.dataset.windowLayoutVersion !== layoutVersion) {
    delete app.dataset.windowPlaced;
    for (const property of ["left", "top", "right", "bottom", "width", "height", "inset", "transform"]) app.style.removeProperty(property);
    app.dataset.windowLayoutVersion = layoutVersion;
  }
  const parent = app.closest(".phone-screen");
  const width = parent?.clientWidth || window.innerWidth;
  const height = parent?.clientHeight || window.innerHeight;
  const taskbar = app.closest(".phone-frame")?.querySelector(".phone-bottom");
  const parentBounds = parent?.getBoundingClientRect();
  const workspaceHeight = taskbar?.offsetHeight && parentBounds
    ? Math.max(0, Math.round(taskbar.getBoundingClientRect().top - parentBounds.top))
    : height;
  // 화면 크기가 그대로면 창도 그대로 둔다. 달라졌으면 다시 맞춰, 작을 때 연 창이 계속 작게 남지 않게 한다.
  const screenSize = `${width}x${workspaceHeight}`;
  if (app.dataset.windowPlaced === screenSize) return;
  const own = appWindowBoxes.get(view) || {};
  const smallScreen = width <= 760;
  const visibleCount = Object.values(GAME_APP_WINDOWS).filter((spec) => !$(spec.id).classList.contains("hidden")).length;
  const phoneScreen = width <= 520;
  const desiredWidth = phoneScreen ? width - 54 : Math.min(smallScreen ? 520 : 820, width * (smallScreen ? .54 : width <= 1200 ? .55 : .58));
  const maxWindowHeight = Math.max(160, workspaceHeight - 8);
  const desiredHeight = phoneScreen ? Math.min(620, workspaceHeight - 66) : Math.min(smallScreen ? 470 : 560, maxWindowHeight, height * (smallScreen ? .72 : .68));
  let windowWidth = own.width ? Math.min(width - 16, own.width) : Math.max(Math.min(300, width - 16), Math.min(width - (smallScreen ? 16 : 500), desiredWidth));
  let windowHeight = Math.max(Math.min(220, maxWindowHeight), Math.min(maxWindowHeight, own.height || desiredHeight));
  // 투표 결과는 몇 줄뿐이라 창도 그만큼만 연다. 크게 열면 할 일을 가리고 아래가 빈다.
  const tallest = view === "voteResult" ? 290 : 620;
  if (view === "voteResult" && !phoneScreen && !own.width) windowWidth = Math.min(windowWidth, 560);
  windowHeight = own.height ? windowHeight : Math.min(windowHeight, tallest);
  app.dataset.windowOrder ||= String(Math.max(0, visibleCount - 1) % 5);
  // 휴대폰에서는 창이 같은 자리에 포개진다. 조금씩 밀어 열면 테두리만 겹겹이 보이고 앱 단추까지 가린다.
  const cascade = phoneScreen ? 0 : Number(app.dataset.windowOrder) * (smallScreen ? 17 : 38);
  // 스타일마다 메뉴와 행동 창의 자리가 다르다. themes.css 가 --work-* 로 알려 준 빈 자리 안에서만 창을 연다.
  const work = phoneScreen ? null : styleWorkArea(width, workspaceHeight);
  if (work) {
    windowWidth = Math.max(320, Math.min(work.width, own.width || Math.min(view === "voteResult" ? 560 : 860, work.width)));
    windowHeight = Math.max(220, Math.min(work.height, own.height || Math.min(600, tallest, work.height)));
    // 지도는 정사각형이라, 양옆이 비지 않게 창도 정사각형에 가깝게 연다.
    if (view === "map" && !own.width && !own.height) { windowHeight = Math.max(220, Math.min(work.height, 760)); windowWidth = Math.max(320, Math.min(work.width, windowHeight - 34)); windowHeight = Math.min(windowHeight, windowWidth + 60); }
  }
  else if (view === "map" && !own.width && !own.height && !phoneScreen) windowWidth = Math.max(300, Math.min(windowWidth, windowHeight - 20));
  let left = own.left !== undefined ? Math.max(0, Math.min(width - windowWidth, own.left)) : smallScreen
    ? Math.max(8, Math.min(width - windowWidth - 8, phoneScreen ? width : (width - windowWidth) / 2 + cascade))
    : Math.max(205, Math.min((width - windowWidth - 360) / 2 + cascade, width - windowWidth - 300));
  let top = own.top !== undefined ? Math.max(0, Math.min(workspaceHeight - windowHeight, own.top)) : smallScreen
    ? Math.max(0, Math.min(58 + cascade, workspaceHeight - windowHeight - 8))
    : Math.max(0, Math.min(156 + cascade, workspaceHeight - windowHeight - 8));
  // 빠른 행동을 닫지 않고 창이 비켜서 열린다. 옆에 자리가 없는 휴대폰에서는 빠른 행동 바로 위까지만 열린다.
  if (work) {
    const step = Number(app.dataset.windowOrder) * 26;
    if (own.left === undefined) left = Math.max(work.left, Math.min(work.left + (work.width - windowWidth) / 2 + step, work.left + work.width - windowWidth));
    if (own.top === undefined) top = Math.max(work.top, Math.min(work.top + (work.height - windowHeight) / 2 + step, work.top + work.height - windowHeight));
  }
  if (phoneScreen && parentBounds && uiStyle() !== "classic") {
    const free = phoneFreeArea(parentBounds, width, workspaceHeight);
    if (own.left === undefined && !own.width) { left = free.left; windowWidth = free.right - free.left; }
    if (own.top === undefined) top = free.top;
    if (!own.height) windowHeight = Math.min(tallest, free.bottom - top);
  }
  // 기본 스타일: 창이 앱 단추를 덮지 않게 단추 오른쪽부터 연다.
  const icons = !work && !smallScreen && !state.tutorialMode && document.querySelector("#phoneHome .phone-app-grid")?.getBoundingClientRect();
  const free = icons?.width && parentBounds ? icons.right - parentBounds.left + 10 : 0;
  if (free && own.left === undefined) left = Math.max(left, free);
  const panel = state.tutorialMode || work ? null : $("gameActionPanel")?.getBoundingClientRect();
  if (panel?.width && parentBounds) {
    const side = panel.left - parentBounds.left - 8, above = panel.top - parentBounds.top - 8;
    if (left + windowWidth > side && top + windowHeight > above) {
      if (side >= 300) { windowWidth = Math.min(windowWidth, own.width ? side : Math.max(300, side - free)); left = Math.min(left, side - windowWidth); }
      else if (above - top >= (phoneScreen ? 420 : 260)) windowHeight = above - top; // 휴대폰에서 반쪽 창은 지도도 표도 못 보여 준다.
    }
  }
  app.style.inset = "auto";
  app.style.transform = "none";
  app.style.left = `${left}px`;
  app.style.top = `${top}px`;
  app.style.right = "auto";
  app.style.bottom = "auto";
  app.style.width = `${windowWidth}px`;
  app.style.height = `${windowHeight}px`;
  app.dataset.windowPlaced = screenSize;
  app.dataset.appView = view;
  updatePhoneAppWindowScale(app);
}
// 휴대폰에서 이름표와 앱 단추를 뺀 빈 자리. 단추는 스타일에 따라 위나 아래 한 줄, 또는 옆 한 칸에 놓인다.
function phoneFreeArea(area, width, height) {
  const head = document.querySelector("#phoneHome .phone-home-heading")?.getBoundingClientRect();
  const free = { left: 8, right: width - 8, top: Math.max(8, Math.min(80, head?.height ? head.bottom - area.top + 6 : 58)), bottom: height - 8 };
  const boxes = [...document.querySelectorAll("#phoneHome .phone-app-icon")].filter((icon) => icon.offsetParent).map((icon) => icon.getBoundingClientRect());
  if (!boxes.length) return free;
  const top = Math.min(...boxes.map((box) => box.top)) - area.top, bottom = Math.max(...boxes.map((box) => box.bottom)) - area.top;
  const left = Math.min(...boxes.map((box) => box.left)) - area.left, right = Math.max(...boxes.map((box) => box.right)) - area.left;
  if (bottom - top <= height * .3) { if (bottom < height / 2) free.top = bottom + 6; else free.bottom = top - 6; }
  else if (right - left <= width * .3) { if (left > width / 2) free.right = left - 4; else free.left = right + 4; }
  return free;
}
// 열려 있는 창을 지금 화면에 맞춘다. 닫혀 있는 창은 다시 열 때 맞춘다.
function refitPhoneAppWindows() {
  for (const [view, { id }] of Object.entries(GAME_APP_WINDOWS)) if (!$(id).classList.contains("hidden")) placePhoneAppWindow($(id), view);
}
function raisePhoneAppWindow(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec) return;
  const app = $(spec.id);
  const openApps = Object.values(GAME_APP_WINDOWS).map((item) => $(item.id))
    .filter((item) => !item.classList.contains("hidden"))
    .sort((first, second) => Number(first.style.zIndex || 0) - Number(second.style.zIndex || 0));
  const orderedApps = [...openApps.filter((item) => item !== app), app];
  orderedApps.forEach((item, index) => { item.style.zIndex = String(12 + index); });
  state.appWindowZIndex = 11 + orderedApps.length;
  if (state.game) state.game.currentApp = view;
  $("phoneAppName").textContent = spec.label;
  updateRelevantAppIcons();
  renderAppWindowTaskbar();
}
function focusPhoneAppWindow(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec) return;
  if (view === "chat" || view === "social" || view === "vote" || view === "subscriptions") {
    state.appUnread[view] = false;
    renderAppNotificationBadges();
  }
  if (view === "subscriptions") state.subscriptionSeenAlertIds = new Set((state.game?.subscriptionAlerts || []).map((alert) => alert.id));
  const app = $(spec.id);
  if (["garage", "restaurant", "church"].includes(view) && !facilityAppAvailable(view)) {
    toast("시설에 더 가까이 가야 이 앱을 열 수 있습니다.");
    return;
  }
  const wasHidden = app.classList.contains("hidden");
  app.classList.remove("hidden");
  if (wasHidden) delete app.dataset.windowPlaced;
  placePhoneAppWindow(app, view);
  if (wasHidden && ["garage", "restaurant", "church"].includes(view)) {
    const body = app.querySelector(".facility-app-body");
    if (body) body.scrollTop = 0;
  }
  raisePhoneAppWindow(view);
  document.body.classList.add("game-app-open");
  if (view === "garage") initializeGaragePuzzle();
  if (view === "restaurant") initializeRestaurantPuzzle();
  if (view === "church") {
    state.prayerUiOpen = true;
  }
  if (view === "chat") renderLiveChatApp();
  if (view === "players") renderPlayersApp();
  if (view === "map") renderMapApp();
  if (view === "social") renderSocialApp();
  if (view === "subscriptions") renderSubscriptionsApp();
  if (view === "blocked") renderBlockList();
  if (view === "profile") updateProfileUI();
  if (view === "vote") renderVoteApp();
  if (view === "voteResult") renderVoteResultApp();
  if (view === "rules") renderRulesApp();
  if (["garage", "restaurant", "church"].includes(view)) renderGameActionPanel();
  if (state.screen === "gameScreen" && state.game && !state.game.ended) {
    renderGameTaskbarNotice(state.game, currentPlayer());
  }
}
// 식당·정비소·교회에서 사용자가 직접 조작하면 AUTO는 손을 뗀다. 마지막 조작 뒤 잠시 기다렸다가 다시 움직인다.
const FACILITY_CONTROL_MS = 45_000;
const facilityControl = { until: 0, sentAt: 0, pointers: new Set() };
function userControlsFacility() {
  return Date.now() < facilityControl.until
    || (facilityControl.pointers.size > 0 && ["garage", "restaurant", "church"].some(appWindowIsOpen));
}
function takeFacilityControl() {
  const me = currentPlayer();
  if (state.tutorialMode || !isOnlineRoom() || !state.game || state.game.ended || !me?.alive || me.controlMode === "manual") return;
  const now = Date.now();
  facilityControl.until = now + FACILITY_CONTROL_MS;
  state.assistantUiExecution = null;
  if (now - facilityControl.sentAt < 3_000) return;
  facilityControl.sentAt = now;
  onlineSend("game.assistant.hold");
}
function watchFacilityControl(event) {
  // AUTO가 만든 가짜 클릭과 끌기는 isTrusted가 아니므로 사람의 조작만 남는다.
  if (!event.isTrusted) return;
  if (event.type === "pointerup" || event.type === "pointercancel") {
    if (facilityControl.pointers.delete(event.pointerId)) takeFacilityControl();
    return;
  }
  if (event.type === "pointermove") {
    if (facilityControl.pointers.has(event.pointerId)) takeFacilityControl();
    return;
  }
  // 능력을 직접 고르는 동안에도 AUTO가 끼어들어 취소하지 않게 한다.
  if (event.target?.closest?.(skillPicking() ? "#skillButton, #skillMenu, #jobMapPanel, #gangnamMap, #playersPickBar, #gamePlayersAppList" : "#skillButton")) { if (event.type !== "keydown") takeFacilityControl(); return; }
  if (!event.target?.closest?.("#garageApp, #restaurantApp, #churchApp, #openGarageApp, #openRestaurantApp, #openChurchApp") || event.target.closest(".phone-back")) return;
  if (event.type === "pointerdown") facilityControl.pointers.add(event.pointerId);
  takeFacilityControl();
}
function setupFacilityControl() {
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "keydown"]) document.addEventListener(type, watchFacilityControl, { capture: true, passive: true });
  window.addEventListener("blur", () => facilityControl.pointers.clear());
}
function assistantPayloadMatches(assistantAction, action, data = {}) {
  if (!assistantAction || String(assistantAction.action) !== String(action)) return false;
  const expected = assistantAction.data || {};
  if (["transport.destination", "mafia.teleport"].includes(String(action))) {
    return Math.trunc(Number(expected.x)) === Math.trunc(Number(data.x))
      && Math.trunc(Number(expected.y)) === Math.trunc(Number(data.y));
  }
  return Object.keys(expected).every((key) => JSON.stringify(expected[key]) === JSON.stringify(data?.[key]));
}
function assistantWait(ms = 100) { return new Promise((resolve) => setTimeout(resolve, ms)); }
// 화면은 매초 새로 그려진다. 누르려던 단추가 그 사이 바뀌었으면 같은 단추를 다시 찾는다.
function assistantLiveControl(control) {
  if (control.isConnected) return control;
  if (control.id) return $(control.id);
  const key = (element) => JSON.stringify([element.dataset, element.value || ""]);
  const wanted = key(control);
  if (wanted === key(document.createElement(control.tagName))) return null;
  return [...document.getElementsByTagName(control.tagName)].find((element) => key(element) === wanted) || null;
}
async function pressAssistantControl(control, delay = 130) {
  if (!control || control.disabled || control.closest?.(".hidden") || userControlsFacility()) return false;
  control.scrollIntoView?.({ block: "center", inline: "center" });
  control.classList.add("assistant-ui-pressing");
  await assistantWait(85);
  control.classList.remove("assistant-ui-pressing");
  control = assistantLiveControl(control);
  if (!control || control.disabled || userControlsFacility()) return false;
  control.classList.add("assistant-ui-pressing");
  control.click();
  await assistantWait(delay);
  control.classList.remove("assistant-ui-pressing");
  return true;
}
async function assistantOpenApp(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec || !state.game || state.game.ended || userControlsFacility()) return false;
  const app = $(spec.id);
  const openerIds = {
    vote: "openVote", rules: "openRulesApp", players: "openPlayers", map: "openMap", social: "openSNS",
    subscriptions: "openSubscriptions", garage: "openGarageApp",
    restaurant: "openRestaurantApp", church: "openChurchApp", chat: "openMessenger",
  };
  const opener = $(openerIds[view]);
  if (appWindowIsOpen(view)) {
    if (state.game.currentApp === view) return true;
    if (!await pressAssistantControl(opener, 80)) return false;
    await assistantWait(100);
    return state.game.currentApp === view;
  }
  if (!await pressAssistantControl(opener)) return false;
  await assistantWait(150);
  return appWindowIsOpen(view);
}
async function assistantOpenQuickActions() {
  if (!state.quickActionsOpen || $("gameActionPanel")?.classList.contains("hidden")) {
    if (!await pressAssistantControl($("toggleQuickActions"))) return false;
    await assistantWait(100);
  }
  return !$("gameActionPanel")?.classList.contains("hidden");
}
function assistantQuickAction(key, target = "") {
  return [...document.querySelectorAll("#skillButton:not(.hidden), #gameQuickActionButtons [data-game-quick-action]")]
    .find((button) => button.dataset.gameQuickAction === key
      && (!target || button.dataset.gameQuickTarget === target));
}
async function assistantPressQuickAction(key, target = "") {
  // 내 직업 스킬은 작업 표시줄에 늘 보이므로 빠른 행동 창을 열지 않아도 된다.
  if (ownSkill()?.key !== key && !await assistantOpenQuickActions()) return false;
  renderGameActionPanel();
  await assistantWait(60);
  // 누르는 사이 1초 시계가 버튼을 새로 그릴 수 있어서, 그때는 새 버튼을 다시 누른다.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const button = assistantQuickAction(key, target);
    if (await pressAssistantControl(button)) return state.assistantUiExecution === null;
    if (!button || button.isConnected) return false;
  }
  return false;
}
function assistantFindMapPin(x, y) {
  const candidates = [...document.querySelectorAll("#gangnamMap [data-transit-destination='true'][data-map-point-x][data-map-point-y]")];
  return candidates.filter((pin) => Math.trunc(Number(pin.dataset.mapPointX)) === Math.trunc(Number(x))
    && Math.trunc(Number(pin.dataset.mapPointY)) === Math.trunc(Number(y)))
    .sort((a, b) => Math.hypot(Number(a.dataset.mapPointX) - Number(x), Number(a.dataset.mapPointY) - Number(y))
      - Math.hypot(Number(b.dataset.mapPointX) - Number(x), Number(b.dataset.mapPointY) - Number(y)))[0] || null;
}
async function assistantSelectMapPin(x, y) {
  let pin = assistantFindMapPin(x, y);
  if (!pin) return false;
  pin.scrollIntoView?.({ block: "center", inline: "center" });
  pin.classList.add("assistant-ui-pressing");
  await assistantWait(100);
  pin.classList.remove("assistant-ui-pressing");
  if (!pin.isConnected) pin = assistantFindMapPin(x, y);
  if (!pin || userControlsFacility()) return false;
  pin.classList.add("assistant-ui-pressing");
  const bounds = pin.getBoundingClientRect();
  pin.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 }));
  await assistantWait(140);
  if (state.selectedMapTransitDestination) {
    const confirm = $("confirmMapTransit");
    if (confirm && !confirm.disabled && !userControlsFacility()) {
      confirm.click();
      await assistantWait(140);
    }
  }
  pin.classList.remove("assistant-ui-pressing");
  return state.assistantUiExecution === null;
}
async function assistantClickPlayerAction(selector, actionData, coordinate = false) {
  if (!await assistantOpenApp("players")) return false;
  renderPlayersApp();
  await assistantWait(60);
  const button = [...document.querySelectorAll(selector)].find((candidate) => {
    if (coordinate) return Math.trunc(Number(candidate.dataset.teleportX)) === Math.trunc(Number(actionData.x))
      && Math.trunc(Number(candidate.dataset.teleportY)) === Math.trunc(Number(actionData.y));
    return [candidate.dataset.assassinateTarget, candidate.dataset.possessBody, candidate.dataset.jobTarget].includes(actionData.targetId);
  });
  const clicked = await pressAssistantControl(button);
  return clicked && state.assistantUiExecution === null;
}
async function assistantDragGarageTire() {
  if (!await assistantOpenApp("garage")) return false;
  initializeGaragePuzzle();
  const tire = $("garageTirePiece");
  const slot = $("garageTargetSlot");
  if (!tire || !slot || tire.disabled || !tire.isConnected || userControlsFacility()) return false;
  const from = tire.getBoundingClientRect();
  const to = slot.getBoundingClientRect();
  const pointerId = (Date.now() % 100_000) + 1;
  const eventAt = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y });
  tire.dispatchEvent(eventAt("pointerdown", from.left + from.width / 2, from.top + from.height / 2));
  await assistantWait(100);
  if (!userControlsFacility()) tire.dispatchEvent(eventAt("pointermove", to.left + to.width / 2, to.top + to.height / 2));
  await assistantWait(100);
  if (userControlsFacility()) {
    tire.dispatchEvent(eventAt("pointercancel", from.left, from.top));
    return false;
  }
  tire.dispatchEvent(eventAt("pointerup", to.left + to.width / 2, to.top + to.height / 2));
  return Boolean(state.facilityPuzzlePending?.action === "garage.tire");
}
async function assistantEatRestaurantSoup() {
  if (!await assistantOpenApp("restaurant")) return false;
  initializeRestaurantPuzzle();
  const puzzle = state.facilityPuzzles.restaurant;
  const soup = $("restaurantSoupClick");
  if (!puzzle || !soup || soup.disabled) return false;
  let remainingClicks = 18;
  while (remainingClicks-- > 0 && !state.facilityPuzzlePending && !state.game?.ended) {
    const current = state.facilityPuzzles.restaurant;
    if (!current || current.phase !== "eating") break;
    if (!await pressAssistantControl(soup, 85)) return false;
    if (state.facilityPuzzlePending?.action === "restaurant.soup" || current.complete) return true;
    await assistantWait(110);
  }
  return Boolean(state.facilityPuzzlePending?.action === "restaurant.soup" || state.facilityPuzzles.restaurant?.complete);
}
// 스킬 버튼을 눌러 고르기를 시작한다. 이미 고르는 중이면 처음부터 다시 고른다.
async function assistantStartSkill(key) {
  cancelSkillPick();
  await assistantPressQuickAction(key);
  await assistantWait(120);
  return skillPicking();
}
// 사람이 하듯 스킬 버튼을 누르고, 사람이나 지도의 칸을 고른 다음 적용한다.
async function assistantUseJob(data) {
  const spec = ownJobAction();
  if (!spec) return false;
  if (spec.how === "now") return await assistantPressQuickAction("job-use");
  if (!await assistantStartSkill("job-use")) return false;
  if (spec.how === "menu") {
    const option = [...document.querySelectorAll("#skillMenu [data-skill-option]")].find((button) => button.dataset.skillOption === data.skill && button.dataset.skillKey === String(data.key || ""));
    if (!await pressAssistantControl(option)) return false;
    if (spec.options?.[data.skill]?.how !== "point") return state.assistantUiExecution === null;
    await assistantWait(120);
  }
  if (spec.button) {
    const clicked = await assistantClickPlayerAction("#gamePlayersAppList [data-job-target]", data);
    if (!spec.needsTarget) return clicked;
    await assistantWait(120);
  }
  if (!state.jobPick || !appWindowIsOpen("map")) return false;
  if (spec.needsFacility) {
    const pin = document.querySelector(`#gangnamMap [data-facility-id="${CSS.escape(String(data.facilityId))}"]`);
    if (!pin) return false;
    pin.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await assistantWait(160);
  }
  const cells = spec.how !== "cells" ? [null] : spec.column ? [data.regions[0]] : data.regions;
  for (const cell of cells) {
    const spot = document.querySelector(cell ? `#gangnamMap [data-map-region-x="${cell.x}"][data-map-region-y="${cell.y}"]` : "#gangnamMap .map-assistant-target");
    if (!spot) return false;
    spot.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    await assistantWait(cells.length > 4 ? 60 : 110);
  }
  return await pressAssistantControl($("applyJobPick")) && state.assistantUiExecution === null;
}
async function assistantStartOrStopPrayer(holding) {
  if (!await assistantOpenApp("church")) return false;
  const hand = $("churchPrayerHand");
  const track = $("churchPrayerTrack");
  if (!hand || !track || userControlsFacility()) return false;
  if (holding) {
    const bounds = track.getBoundingClientRect();
    const handBounds = hand.getBoundingClientRect();
    const pointerId = (Date.now() % 100_000) + 1;
    state.assistantUiChurchPointerId = pointerId;
    hand.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, clientX: handBounds.left + handBounds.width / 2, clientY: handBounds.top + handBounds.height / 2 }));
    hand.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 1, clientX: bounds.left + bounds.width / 2, clientY: bounds.top + handBounds.height / 2 }));
    await assistantWait(120);
    return Boolean(state.prayerLocalHolding) && state.assistantUiExecution === null;
  }
  const pointerId = state.assistantUiChurchPointerId;
  if (pointerId) hand.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId, pointerType: "mouse", isPrimary: true, button: 0, buttons: 0 }));
  state.assistantUiChurchPointerId = 0;
  if (state.prayerLocalHolding) stopChurchPrayerHold();
  return state.assistantUiExecution === null;
}
async function runAssistantUiAction(assistantAction) {
  const action = String(assistantAction?.action || "");
  const data = assistantAction?.data || {};
  if (!action || !state.game || state.game.ended || !isOnlineRoom()) return false;
  // 아래의 return await는 꼭 필요하다. await가 없으면 버튼을 누르기 전에 finally가 실행되어, 서버가 AUTO의 조작을 사용자의 조작으로 본다.
  state.assistantUiExecution = assistantAction;
  try {
    if (action === "transport.destination") {
      // 사용자가 알림 칸을 고르는 중이면 지도를 건드리지 않고 다음에 다시 한다.
      if (state.subscriptionGridPickMode || !await assistantOpenApp("map")) return false;
      state.jobPick = null;
      state.selectedMapTransitDestination = null;
      renderMapApp();
      return await assistantSelectMapPin(data.x, data.y);
    }
    if (action === "mafia.teleport") return await assistantClickPlayerAction("#gamePlayersAppList [data-teleport-x]", data, true);
    if (action === "mafia.assassinate") return await assistantClickPlayerAction("#gamePlayersAppList [data-assassinate-target], #mafiaBystanderList [data-assassinate-target]", data);
    if (action === "impersonator.possess") return await assistantStartSkill("possess") && await assistantClickPlayerAction("#gamePlayersAppList [data-possess-body]", data);
    if (action === "impersonator.release") return await assistantStartSkill("possess") && await assistantClickPlayerAction("#gamePlayersAppList [data-possess-body]", { targetId: state.userId });
    if (action === "vote.propose") {
      if (!await assistantOpenApp("vote")) return false;
      const open = document.querySelector("#voteAppBody [data-vote-open]");
      if (open && !await pressAssistantControl(open)) return false;
      await assistantWait(80);
      const nominee = [...document.querySelectorAll('#voteAppBody input[name="voteNominee"]')].find((input) => input.value === data.nominees?.[0]);
      if (!nominee || !await pressAssistantControl(nominee, 80)) return false;
      const evidence = $("voteEvidenceText");
      if (evidence) {
        evidence.value = WORLD.talk(LANG.t(data.evidenceText));
        evidence.dispatchEvent(new Event("input", { bubbles: true }));
      }
    const submitted = await pressAssistantControl(document.querySelector("#voteAppBody [data-vote-submit]"));
    return submitted && state.assistantUiExecution === null;
    }
    if (action === "vote.approve") {
      if (!await assistantOpenApp("vote")) return false;
      const clicked = await pressAssistantControl(document.querySelector("#voteAppBody [data-vote-approve]"));
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "vote.ballot") {
      if (!await assistantOpenApp("vote")) return false;
      const button = [...document.querySelectorAll("#voteAppBody [data-vote-ballot]")]
        .find((candidate) => candidate.dataset.voteBallot === String(data.playerId));
      const clicked = await pressAssistantControl(button);
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "vote.finish") {
      if (!await assistantOpenApp("vote")) return false;
      const clicked = await pressAssistantControl(document.querySelector("#voteAppBody [data-vote-finish]"));
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "social.delete") {
      if (!await assistantStartSkill("social-delete")) return false;
      const search = $("socialSearchInput");
      if (search && search.value) { search.value = ""; renderSocialApp(); }
      const clicked = await pressAssistantControl([...document.querySelectorAll("#socialFeed [data-delete-social-post]")]
        .find((button) => button.dataset.deleteSocialPost === data.postId));
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "transit.pause") return await assistantPressQuickAction("bus-stop");
    if (action === "restroom.clean") return await assistantPressQuickAction("restroom-clean", String(data.restroomId || ""));
    if (action === "agitator.boost" || action === "job.use") return await assistantUseJob(data);
    if (action === "herb.collect") return await assistantPressQuickAction("herb-collect", String(data.herbId || ""));
    if (action === "gamemaster.play") {
      const clicked = await pressAssistantControl(document.querySelector(`#ticTacToeBoard [data-ttt-cell="${Number(data.cell)}"]`));
      return clicked && state.assistantUiExecution === null;
    }
    if (action === "church.prayer.hold") return await assistantStartOrStopPrayer(Boolean(data.holding));
    if (action === "facility.action") {
      const facilityAction = String(data.action || "");
      if (facilityAction === "garage.tire") return await assistantDragGarageTire();
      if (facilityAction === "restaurant.soup") return await assistantEatRestaurantSoup();
      const quickKey = { "power.hack": "power-hack", "power.repair": "power-repair", "water.shut": "water-shut" }[facilityAction];
      return quickKey ? await assistantPressQuickAction(quickKey) : false;
    }
    return false;
  } catch (error) {
    console.warn("Beginner mode UI action failed", error);
    return false;
  } finally {
    if (state.assistantUiExecution?.id === assistantAction.id) state.assistantUiExecution = null;
  }
}
function reflectAssistantGameAction(assistantAction) {
  const actionKey = `${state.game?.startedAt || 0}:${assistantAction?.id || 0}`;
  if (!assistantAction?.id || actionKey === state.assistantUiRunningKey || actionKey === state.lastAssistantUiActionKey) return;
  if (userControlsFacility()) { takeFacilityControl(); return; }
  state.assistantUiRunningKey = actionKey;
  void runAssistantUiAction(assistantAction).then((succeeded) => {
    state.assistantUiRunningKey = "";
    state.lastAssistantUiActionKey = actionKey;
    if (!succeeded && isOnlineRoom() && window.OnlineGame?.connected) {
      onlineSend("game.assistant.action.failed", { id: assistantAction.id, reason: "필요한 조작 버튼을 찾지 못했습니다." });
    }
  });
}
function renderAppNotificationBadges() {
  $("chatNotificationDot")?.classList.toggle("hidden", !state.appUnread.chat);
  $("socialNotificationDot")?.classList.toggle("hidden", !state.appUnread.social);
  $("voteNotificationDot")?.classList.toggle("hidden", !state.appUnread.vote);
  $("subscriptionNotificationDot")?.classList.toggle("hidden", !state.appUnread.subscriptions);
}
function minimizePhoneAppWindows() {
  if (state.prayerLocalHolding) stopChurchPrayerHold();
  state.prayerUiOpen = false;
  Object.values(GAME_APP_WINDOWS).forEach(({ id }) => $(id).classList.add("hidden"));
  if (!state.tutorialMode) { state.jobPick = null; state.skillPick = ""; state.skillMenuOpen = false; }
  state.skillPickWindow = null;
  setQuickActionsOpen(true);
  if (state.game) state.game.currentApp = "home";
  $("phoneAppName").textContent = "바탕 화면";
  document.body.classList.remove("game-app-open");
  updateRelevantAppIcons();
  renderAppWindowTaskbar();
}
function closePhoneAppWindow(app) {
  if (!app) return;
  if (app.id === "churchApp") {
    state.prayerUiOpen = false;
    if (state.prayerLocalHolding) stopChurchPrayerHold();
  }
  if (app.id === "mapApp") state.jobPick = null;
  if (app.id === (state.skillPick === "post" ? "socialApp" : "playersApp")) { state.skillPick = ""; state.skillPickWindow = null; }
  if (app.id === "mapApp" && state.subscriptionGridPickMode) {
    state.subscriptionGridPickMode = false;
    renderMapApp();
  }
  app.classList.add("hidden");
  const next = Object.entries(GAME_APP_WINDOWS).filter(([, spec]) => !$(spec.id).classList.contains("hidden"))
    .sort((first, second) => Number($(second[1].id).style.zIndex || 0) - Number($(first[1].id).style.zIndex || 0))[0];
  if (next) focusPhoneAppWindow(next[0]);
  else {
    if (state.game) state.game.currentApp = "home";
    $("phoneAppName").textContent = "바탕 화면";
    document.body.classList.remove("game-app-open");
    renderAppWindowTaskbar();
    updateRelevantAppIcons();
  }
  if (state.screen === "gameScreen" && state.game && !state.game.ended) {
    renderGameTaskbarNotice(state.game, currentPlayer());
  }
}
function togglePhoneAppWindow(view) {
  const spec = GAME_APP_WINDOWS[view];
  if (!spec) return;
  const app = $(spec.id);
  if (!app.classList.contains("hidden")) {
    if (state.game?.currentApp !== view) focusPhoneAppWindow(view);
    else closePhoneAppWindow(app);
  } else focusPhoneAppWindow(view);
}
function setQuickActionsOpen(open) {
  state.quickActionsOpen = Boolean(open);
  const panel = $("gameActionPanel");
  const canShow = Boolean(state.game && !state.game.ended && currentPlayer());
  const hidden = !canShow || !state.quickActionsOpen;
  panel?.classList.toggle("hidden", hidden);
  panel?.setAttribute("aria-hidden", String(hidden));
  // 할 일 문장은 창이 열려 있으면 창 안에만, 닫혀 있으면 아래 줄에만 보인다.
  document.body.classList.toggle("task-panel-open", !hidden);
  renderAppWindowTaskbar();
}
function quickActionsOverlap(app) {
  const panel = $("gameActionPanel")?.getBoundingClientRect(), frame = app?.offsetParent?.getBoundingClientRect();
  if (!panel?.width || !frame) return false;
  // 창이 움직이는 도중에 재지 않게, 정해 둔 자리와 크기로 셈한다.
  const [left, top, width, height] = ["left", "top", "width", "height"].map((key) => parseFloat(app.style[key]) || 0);
  return frame.left + left + width > panel.left && frame.left + left < panel.right && frame.top + top + height > panel.top && frame.top + top < panel.bottom;
}
// 창 뒤에 가려져 있을 때 누르면 닫지 않고 다시 보이게 한다.
function toggleQuickActions() {
  if (!state.game || state.game.ended) return;
  const windows = Object.entries(GAME_APP_WINDOWS).map(([view, { id }]) => [$(id), view]).filter(([app]) => !app.classList.contains("hidden"));
  const covered = state.quickActionsOpen && windows.some(([app]) => quickActionsOverlap(app));
  setQuickActionsOpen(covered || !state.quickActionsOpen);
  for (const [app, view] of windows) {
    delete app.dataset.windowPlaced;
    placePhoneAppWindow(app, view);
    if (quickActionsOverlap(app)) closePhoneAppWindow(app);
  }
}
function ensureGameAppWindows() {
  const exitButton = $("exitGameButton");
  $("gameWindowTaskbar")?.remove();
  if (!$("toggleQuickActions")) exitButton.insertAdjacentHTML("afterend", '<button class="phone-desktop-button quick-action-taskbar-button" id="toggleQuickActions" type="button" aria-controls="gameActionPanel" aria-pressed="true">빠른 행동</button>');
  if (!$("minimizeGameApps")) $("toggleQuickActions").insertAdjacentHTML("afterend", '<button class="phone-desktop-button" id="minimizeGameApps" type="button">바탕 화면</button>');
  Object.entries(GAME_APP_WINDOWS).forEach(([view, spec]) => {
    const app = $(spec.id);
    app.dataset.appView = view;
    app.querySelectorAll(".phone-back").forEach((button) => button.setAttribute("aria-label", "창 닫기"));
    if (!app.querySelector("[data-app-window-resize]")) app.insertAdjacentHTML("beforeend", '<button type="button" class="app-window-resize-handle" data-app-window-resize aria-label="창 크기 조절"></button>');
  });
}
function setPhoneView(view) {
  if (view === "home") { minimizePhoneAppWindows(); return; }
  focusPhoneAppWindow(view);
}
function setupGameAppWindowInteractions() {
  ensureGameAppWindows();
  if (state.appWindowInteractionsReady) return;
  state.appWindowInteractionsReady = true;
  const apps = Object.values(GAME_APP_WINDOWS).map((spec) => $(spec.id));
  for (const app of apps) {
    const header = app.querySelector(".phone-app-header");
    const handle = app.querySelector("[data-app-window-resize]");
    const beginGesture = (event, type, captureTarget) => {
      if (event.isPrimary === false || (event.pointerType === "mouse" && event.button !== 0) || (type === "move" && event.target.closest("button, input, select, textarea, a"))) return;
      if (type === "resize" && event.target !== handle) return;
      const view = app.dataset.appView;
      raisePhoneAppWindow(view);
      const bounds = app.getBoundingClientRect();
      const parentBounds = app.parentElement.getBoundingClientRect();
      state.appWindowGesture = type === "move"
        ? { type, app, captureTarget, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: bounds.left - parentBounds.left, top: bounds.top - parentBounds.top }
        : { type, app, captureTarget, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: bounds.left - parentBounds.left, top: bounds.top - parentBounds.top, width: bounds.width, height: bounds.height };
      try { captureTarget.setPointerCapture(event.pointerId); } catch { /* document listeners still track the gesture */ }
      event.stopPropagation();
      event.preventDefault();
    };
    header?.addEventListener("pointerdown", (event) => beginGesture(event, "move", header));
    handle?.addEventListener("pointerdown", (event) => beginGesture(event, "resize", handle));
    app.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".phone-app-header, [data-app-window-resize]")) return;
      if (Number(app.style.zIndex || 0) < Number(state.appWindowZIndex || 0)) raisePhoneAppWindow(app.dataset.appView);
    });
  }
  document.addEventListener("pointermove", (event) => {
    const gesture = state.appWindowGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const parent = gesture.app.parentElement.getBoundingClientRect();
    if (gesture.type === "move") {
      const appWidth = Math.min(gesture.app.offsetWidth, parent.width);
      const taskbar = gesture.app.closest(".phone-frame")?.querySelector(".phone-bottom");
      const taskbarTop = taskbar ? Math.max(0, taskbar.getBoundingClientRect().top - parent.top) : parent.height;
      const appHeight = Math.min(gesture.app.offsetHeight, taskbarTop);
      const left = Math.max(0, Math.min(parent.width - appWidth, gesture.left + event.clientX - gesture.startX));
      const top = Math.max(0, Math.min(taskbarTop - appHeight, gesture.top + event.clientY - gesture.startY));
      gesture.app.style.left = `${left}px`;
      gesture.app.style.top = `${top}px`;
      appWindowBoxes.set(gesture.app.dataset.appView, { ...appWindowBoxes.get(gesture.app.dataset.appView), left, top });
    } else {
      const taskbar = gesture.app.closest(".phone-frame")?.querySelector(".phone-bottom");
      const taskbarTop = taskbar ? Math.max(0, taskbar.getBoundingClientRect().top - parent.top) : parent.height;
      const maximumWidth = Math.max(160, parent.width - 16);
      const maximumHeight = Math.max(0, taskbarTop - gesture.top - 8);
      const minimumWidth = Math.min(330, maximumWidth);
      const minimumHeight = Math.min(250, maximumHeight);
      const nextWidth = Math.max(minimumWidth, Math.min(maximumWidth, gesture.width + event.clientX - gesture.startX));
      const nextHeight = Math.max(minimumHeight, Math.min(maximumHeight, gesture.height + event.clientY - gesture.startY));
      const nextLeft = Math.max(8, Math.min(gesture.left, parent.width - nextWidth - 8));
      gesture.app.style.left = `${nextLeft}px`;
      gesture.app.style.width = `${nextWidth}px`;
      gesture.app.style.height = `${nextHeight}px`;
      appWindowBoxes.set(gesture.app.dataset.appView, { left: nextLeft, top: gesture.top, width: nextWidth, height: nextHeight });
      updatePhoneAppWindowScale(gesture.app);
    }
  }, true);
  const finishGesture = (event) => {
    const gesture = state.appWindowGesture;
    if (gesture?.pointerId !== event.pointerId) return;
    try { if (gesture.captureTarget.hasPointerCapture(event.pointerId)) gesture.captureTarget.releasePointerCapture(event.pointerId); } catch { /* capture may already have ended */ }
    state.appWindowGesture = null;
  };
  document.addEventListener("pointerup", finishGesture, true);
  document.addEventListener("pointercancel", finishGesture, true);
  document.addEventListener("lostpointercapture", finishGesture, true);
  window.addEventListener("blur", () => { state.appWindowGesture = null; });
  const observer = new ResizeObserver((entries) => entries.forEach((entry) => updatePhoneAppWindowScale(entry.target)));
  apps.forEach((app) => observer.observe(app));
  // 브라우저의 resize 알림은 게임 화면 크기가 바뀌기 전에 올 수 있어, 게임 화면과 작업 표시줄의 크기를 직접 지켜본다.
  const screenObserver = new ResizeObserver(refitPhoneAppWindows);
  for (const element of [document.querySelector("#gameScreen .phone-screen"), document.querySelector("#gameScreen .phone-bottom")]) screenObserver.observe(element);
}

/* ---------- 최근 사건과 위치 기록 ---------- */

const plainPlace = (location) => String(location || "").replace(/^강남구 /, "");
const dongName = (location) => plainPlace(location).replace(/ \d\d-\d\d$/, "");
const locationCell = (location) => { const [, x, y] = /(\d\d)-(\d\d)$/.exec(location || "") || []; return x ? { x: x - 1, y: y - 1 } : null; };
// 시각을 적는 도구는 만드는 데 오래 걸려 언어마다 하나만 만들어 둔다.
const clockPens = {};
const clockPen = (more = {}) => (clockPens[LANG.locale + Object.keys(more)] ||= new Intl.DateTimeFormat(LANG.locale, { hour: "2-digit", minute: "2-digit", ...more }));
const clockLabel = (at) => clockPen().format(new Date(at));
const secondLabel = (at) => clockPen({ second: "2-digit" }).format(new Date(at));
// 영어처럼 직업 이름이 길면 얼굴 그림을 가리거나 판자 밖으로 나간다. 들어갈 때까지 글자를 줄인다.
let badgeKey = "";
function fitRoleBadge(text) {
  const key = [text, uiStyle(), LANG.code, innerWidth].join("|");
  if (key === badgeKey) return;
  badgeKey = key;
  // 글이 다른 언어로 바뀐 다음에 잰다.
  requestAnimationFrame(() => {
    const badge = $("phoneRoleBadge"), head = badge.parentElement, picture = $("phoneJobPicture").offsetWidth;
    // 크기가 바뀌는 움직임이 있으면 바뀌기 전의 폭이 재어진다.
    badge.style.setProperty("transition", "none", "important");
    badge.style.removeProperty("font-size");
    const box = getComputedStyle(head), room = head.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight) - (picture ? picture + (parseFloat(box.columnGap) || 0) : 0);
    if (!head.clientWidth) { badgeKey = ""; return; }
    if (badge.offsetWidth > room + 1) badge.style.setProperty("font-size", `${Math.max(12, Math.floor(parseFloat(getComputedStyle(badge).fontSize) * room / badge.offsetWidth))}px`, "important");
  });
}
// 서버가 적은 시각이 얼마나 지났는지. 기기의 시계가 틀려도 맞게 센다.
function agoLabel(at) {
  const minutes = Math.floor(Math.max(0, Date.now() + Number(state.game?.clockGap || 0) - Number(at)) / 60_000);
  return minutes ? `${minutes}분 전` : "방금";
}
// 위치 기록이 사건과 때와 곳이 맞는지 본다. 맞으면 몇 칸 떨어졌는지, 아니면 99를 돌려준다.
function recordGap(record, spot) {
  const at = record && Math.abs(record.at - spot.at) <= 100_000 ? locationCell(record.location) : null;
  return at ? Math.max(Math.abs(at.x - Math.floor(spot.x / 500)), Math.abs(at.y - Math.floor(spot.y / 500))) : 99;
}
// 지금 알릴 사건. 서버가 다음 소식을 보내기 전이라도 2분이 지나면 바로 내린다.
const freshIncidents = (game) => (game?.recentIncidents || []).filter((item) => Date.now() + Number(game.clockGap || 0) - Number(item.at) < 120_000);
// 사건이 난 때 가까이 있던 사람. 누구나 참가자 창에서 볼 수 있는 기록으로만 찾는다.
function peopleNearSpot(game, spot) {
  return game.players.filter((player) => player.id !== state.userId && player.alive).map((player) => {
    const record = [...(player.locationHistory || [])].sort((first, second) => Math.abs(first.at - spot.at) - Math.abs(second.at - spot.at))[0];
    return { player, gap: recordGap(record, spot) };
  }).filter((item) => item.gap <= 1).sort((first, second) => first.gap - second.gap).slice(0, 4).map((item) => item.player);
}
const incidentName = (incident) => incident.kind === "blood" ? "혈흔 발견" : "암살 사건";
// 빠른 행동 창의 최근 사건 한 건. 누르면 지도에서 그곳을 보여 주고, 이름을 누르면 그 사람의 기록이 열린다.
function renderRecentIncidents(game, me) {
  const box = $("gameIncidents"), incidents = game?.recentIncidents && freshIncidents(game);
  box.classList.toggle("hidden", !incidents);
  if (!incidents) return;
  const blackout = me.role === "citizen" && me.alive && Boolean(game.world?.facilities?.power?.active)
  const cards = incidents.map((incident) => {
    const near = blackout ? [] : peopleNearSpot(game, incident);
    const head = `<button type="button" class="incident-place" data-incident-map="${esc(incident.id)}"><b>${incidentName(incident)}</b><span>${esc(dongName(incident.location))} · ${agoLabel(incident.at)}</span></button>`;
    return `<article class="incident-card is-${incident.kind}">${head}
      ${near.length ? `<div class="incident-people"><span>그때 근처</span>${near.map((player) => `<button type="button" data-incident-player="${esc(player.id)}">${esc(player.nickname)}</button>`).join("")}</div>` : `<p>${blackout ? "정전 중에는 기록이 안 보입니다." : "그때 근처에 기록된 사람이 없습니다."}</p>`}</article>`;
  }).join("");
  setMarkup(box, `<h3>최근 사건</h3>${cards || "<p>지금은 새 사건이 없습니다.</p>"}`);
}
function openIncidentOnMap(id) {
  const incident = state.game?.recentIncidents?.find((item) => item.id === id);
  if (!incident) return;
  setPhoneView("map");
  const scale = Math.max(2, state.mapCamera.scale), size = 600 / scale;
  setMapCamera({ scale, x: incident.x / 10 - size / 2, y: incident.y / 10 - size / 2 });
}
function openPlayerRecord(id) {
  state.selectedPlayerId = id;
  setPhoneView("players");
  renderPlayersApp();
}

function renderPlayersApp() {
  const game = state.game;
  if (!game) return;
  const me = currentPlayer();
  const targets = new Map((me?.role === "mafia" ? game.assassinationTargets || [] : []).map((target) => [target.id, target]));
  const impersonationTargets = new Map((me?.role === "citizen" && me?.jobId === "impersonator" ? game.impersonationTargets || [] : []).map((target) => [target.id, target]));
  const hiddenPlayerLocationIds = state.hiddenPlayerLocationIds instanceof Set ? state.hiddenPlayerLocationIds : new Set();
  const positions = new Map((game.nearbyCoordinates || game.mafiaCoordinates || [])
    .filter((target) => target.id === state.userId || !hiddenPlayerLocationIds.has(target.id))
    .map((target) => [target.id, target]));
  const teleportCooldown = Math.max(0, Math.ceil(((game.teleportClientReadyAt || Date.now()) - Date.now()) / 1000));
  const assassinationCooldown = Math.max(0, Math.ceil(((game.assassinationClientReadyAt || 0) - Date.now()) / 1000));
  const canAssassinate = me?.role === "mafia" && me.alive && !game.ended;
  const frozenLeft = secondsUntil(game.world?.frozenClientUntil);
  // 스킬 버튼을 누른 뒤에만 고를 수 있는 사람과 고르기 버튼이 나온다.
  const picking = me?.alive && !game.ended && ["person", "possess"].includes(state.skillPick) ? state.skillPick : "";
  const jobAction = picking === "person" ? ownJobAction(me) : null;
  // 사칭하는 동안에는 나도 목록에 나온다. 나를 고르면 내 이름으로 돌아온다.
  const canPick = (player) => picking === "possess" ? impersonationTargets.has(player.id) || Boolean(game.possessedBodyId && player.id === state.userId) : player.id !== state.userId && player.alive === (me.jobId !== "doctor");
  const unmaskedMafiaIds = knownMafiaIds(game);
  const listedPlayers = [...game.players].sort((first, second) => picking && Number(second.id === state.userId) - Number(first.id === state.userId) ||
    Number(positions.get(first.id)?.distance ?? Infinity) - Number(positions.get(second.id)?.distance ?? Infinity));
  const detailMode = !picking && Boolean(state.selectedPlayerId && game.players.some((player) => player.id === state.selectedPlayerId));
  const playersToRender = picking ? listedPlayers.filter(canPick) : detailMode ? listedPlayers.filter((player) => player.id === state.selectedPlayerId) : listedPlayers;
  const playerList = $("gamePlayersAppList");
  // 1초마다 다시 그리므로 바뀐 글자만 고친다. 통째로 새로 만들면 읽던 기록이 맨 위로 튀어 오른다.
  const listView = picking ? `pick-${picking}` : detailMode ? `one-${state.selectedPlayerId}` : "list", sameView = playerList.renderedView === listView, previousScrollTop = sameView ? playerList.scrollTop : detailMode ? 0 : state.playerListScrollTop;
  const previousHeight = playerList.scrollHeight;
  const listMarkup = listedPlayers.map((player) => {
    if (!playersToRender.some((item) => item.id === player.id)) return "";
    const self = player.id === state.userId;
    const location = positions.get(player.id);
    const hiddenByViewer = !self && hiddenPlayerLocationIds.has(player.id);
    const locationHistory = hiddenByViewer ? [] : player.locationHistory || [];
    const historyRows = [...locationHistory].reverse().map((record) => {
      const incident = freshIncidents(game).find((item) => recordGap(record, item) <= 1);
      return `<li${incident ? ' class="is-near-incident"' : ""}><time>${esc(clockLabel(record.at))}</time><span>${esc(plainPlace(record.location))}</span>${incident ? `<i>${incident.kind === "blood" ? "혈흔 근처" : "암살 근처"}</i>` : ""}</li>`;
    }).join("");
    // 버스를 탄 사람은 방금 지나온 길까지 서버가 재서 알려 준다.
    const closeEnough = location && (location.reachable || location.distance <= 20);
    const eligible = !picking && !self && !hiddenByViewer && player.alive && targets.has(player.id) && me?.role === "mafia" && me.alive && !game.ended;
    const canViewHistory = !hiddenByViewer && Boolean(player.locationVisible || location || self || locationHistory.length);
    const historyContents = hiddenByViewer
      ? `<small>\uC774 \uCC38\uAC00\uC790\uC758 \uC704\uCE58\uC640 \uAE30\uB85D\uC744 \uB0B4 \uD654\uBA74\uC5D0\uC11C \uAC00\uB838\uC2B5\uB2C8\uB2E4.</small>`
      : locationHistory.length
        ? `<b>지난 위치 기록 &middot; ${locationHistory.length}\uAC74</b><ol>${historyRows}</ol>`
        : `<small>${canViewHistory ? "\uAC8C\uC784 \uC2DC\uC791 \uD6C4 \uC704\uCE58 \uAE30\uB85D\uC744 \uBAA8\uC73C\uACE0 \uC788\uC2B5\uB2C8\uB2E4." : "지금은 너무 멀어 위치와 기록을 볼 수 없습니다."}</small>`;
    const historyDetails = `<section class="player-location-history" data-location-history="${esc(player.id)}">${historyContents}</section>`;
    const moveButton = eligible && location
      ? frozenLeft ? `<button class="player-teleport-button" type="button" disabled>이동 불가 ${formatTimer(frozenLeft)}</button>` : teleportCooldown
      ? "" // 남은 시간은 [지금 할 일] 창에 한 번만 보인다.
        : `<button class="player-teleport-button" type="button" data-teleport-x="${location.x}" data-teleport-y="${location.y}" ${game.ended ? "disabled" : ""}>이 위치로 순간이동</button>`
      : "";
    const assassinationButton = eligible && !assassinationCooldown
      ? `<button class="mafia-assassinate-button" data-assassinate-target="${esc(player.id)}" ${!canAssassinate || !closeEnough ? "disabled" : ""}>${closeEnough ? "암살하기" : "20m 밖"}</button>`
      : "";
    const pickButton = picking === "possess" ? `<button class="player-possess-button" type="button" data-possess-body="${esc(player.id)}">${self ? "되돌리기" : "사칭"}</button>`
      : jobAction?.button ? `<button class="player-job-button" type="button" data-job-target="${esc(player.id)}">${jobAction.button}</button>` : "";
    const condition = `${player.alive ? "생존" : "탈락"}${location?.jailedUntil ? " · 갇힘" : ""}${unmaskedMafiaIds.has(player.id) ? " · 마피아" : ""}`;
    const blockButton = self ? "" : `<button class="player-block-button" data-block-user="${esc(player.id)}" ${game.ended ? "disabled" : ""}>${me?.blocks.has(player.id) ? "차단 해제" : "차단"}</button>`;
    const actionButtons = moveButton || assassinationButton || pickButton
      ? `<div class="player-app-actions">${moveButton}${assassinationButton}${pickButton}</div>`
      : "";
    const blockControl = blockButton ? `<div class="player-app-block-slot">${blockButton}</div>` : "";
    const lastRecord = locationHistory[locationHistory.length - 1];
    const riderVehicle = (game.world?.vehicles || []).find((vehicle) => vehicle.playerId === player.id);
    const routeLabel = me?.role === "mafia" && !self && !hiddenByViewer && riderVehicle?.destinationLocation ? ` · 버스 목적지 ${dongName(riderVehicle.destinationLocation)}` : "";
    // 지금 보이는 사람은 거리, 아니면 마지막 기록이 얼마나 지났는지만 보여 준다. 탈락한 사람도 마지막 기록이 남는다.
    const locationLabel = hiddenByViewer ? "지도에서 숨긴 참가자입니다."
      : !player.alive ? lastRecord ? `마지막 위치 ${dongName(lastRecord.location)} · ${agoLabel(lastRecord.at)}` : ""
        : (location ? location.live ? `지금 ${dongName(location.location) || "강남구"}${self ? "" : ` · ${Math.round(location.distance)}m`}` : `${dongName(location.location) || "강남구"} · ${agoLabel(location.updatedAt)}` : self ? "내 현재 위치" : "아직 기록 없음") + routeLabel;
    const locationLine = locationLabel ? `<small class="player-location-latest">${esc(locationLabel)}</small>` : "";
    const locationVisibilityButton = !picking && !self && (player.alive || hiddenByViewer)
      ? `<button type="button" class="player-location-visibility-button" data-hide-player-location="${esc(player.id)}" aria-pressed="${hiddenByViewer}">${hiddenByViewer ? "지도에 표시" : "지도에서 숨기기"}</button>`
      : "";
    const utilityButtons = locationVisibilityButton
      ? `<div class="player-location-tools">${locationVisibilityButton}</div>`
      : "";
    const playerColor = playerUiColor(player.id, state.room?.members || game.players);
    const note = detailMode ? botNote(player.nickname) : null, noteLine = note ? `<p class="player-note"><b>${esc(note.from)}${player.side ? `<i>${player.side === "dark" ? "다크사이드" : "라이트사이드"}</i>` : ""}</b>${esc(note.habit)}</p>` : "";
    if (detailMode) return `<button type="button" class="player-detail-back" data-player-list-back>← 참가자 목록</button><article data-row="${esc(player.id)}" class="game-player-app-row player-detail-card ${player.alive ? "alive" : "dead"}" data-ui-color="--player-color:${playerColor}">${avatarMarkup(player.nickname, player.avatarUrl, "player-app-avatar", player.frame, "", player.look, player.side)}<div class="player-app-copy"><b>${nameMark(player.nickname, player.look)}${self ? " · 나" : ""}</b><small>${condition}</small>${locationLine}${noteLine}</div><div class="player-detail-actions">${utilityButtons}${actionButtons}${blockControl}</div>${historyDetails}</article>`;
    // 목록에는 지금 쓸 버튼만 둔다. 지도에서 숨기기와 차단은 이름을 누르면 나온다.
    const profileActions = actionButtons ? `<div class="player-list-actions">${actionButtons}</div>` : "";
    return `<article data-row="${esc(player.id)}" class="game-player-app-row ${player.alive ? "alive" : "dead"}" data-ui-color="--player-color:${playerColor}">${avatarMarkup(player.nickname, player.avatarUrl, "player-app-avatar", player.frame, "", player.look, player.side)}<div class="player-app-copy"><button type="button" class="game-player-name" data-open-player-detail="${esc(player.id)}">${nameMark(player.nickname, player.look)}${self ? " · 나" : ""}</button><small>${condition}</small>${locationLine}</div>${profileActions}</article>`;
  }).join("");
  patchMarkup(playerList, listView, picking && !playersToRender.length ? '<p class="skill-pick-empty">지금 고를 수 있는 사람이 없습니다.</p>' : listMarkup);
  $("playersApp").classList.toggle("is-picking", Boolean(picking));
  $("playersPickBar").classList.toggle("hidden", !picking);
  if (picking) {
    $("playersPickTitle").textContent = picking === "possess" ? "누구를 사칭할까요?" : `${jobAction.title} · 누구를 고를까요?`;
    $("playersPickDetail").textContent = picking !== "possess" ? jobAction.detail : game.possessedBodyId ? `지금 ${game.possessedBodyNickname || "참가자"} 이름으로 채팅 중` : "고른 사람의 이름으로 채팅합니다";
  }
  // 새 기록은 맨 위에 붙는다. 읽던 줄이 밀려나지 않게 늘어난 만큼 함께 내린다.
  const grown = sameView && detailMode && previousScrollTop > 4 ? playerList.scrollHeight - previousHeight : 0;
  const keptScrollTop = Math.min(previousScrollTop + Math.max(0, grown), Math.max(0, playerList.scrollHeight - playerList.clientHeight));
  if (Math.abs(playerList.scrollTop - keptScrollTop) > 1) playerList.scrollTop = keptScrollTop;
  if (!detailMode) state.playerListScrollTop = playerList.scrollTop;
  const mafiaTargetPanel = $("mafiaTargetPanel");
  const bystanders = me?.role === "mafia" ? game.mafiaBystanders || [] : [];
  mafiaTargetPanel.classList.toggle("hidden", !bystanders.length);
  $("playersListHeading").classList.toggle("hidden", !bystanders.length || detailMode);
  if (me?.role === "mafia" && bystanders.length) {
    setMarkup($("mafiaBystanderList"), bystanders.map((target) => {
      const closeEnough = Number(target.distance) <= 20;
      const transitPaused = Number(game.world?.transitPausedClientUntil || 0) > Date.now();
      const onRouteToTarget = game.world?.transit?.direction === "route" && game.world.transit.destination
        && Math.hypot(Number(game.world.transit.destination.x) - Number(target.x), Number(game.world.transit.destination.y) - Number(target.y)) <= 3;
      const witnessLabel = target.kind === "blood" ? "혈흔 목격 행인" : "암살 목격 행인";
      const approachButton = closeEnough ? "" : `<button class="secondary-button bystander-approach-button" type="button" data-bystander-approach data-target-x="${Number(target.x)}" data-target-y="${Number(target.y)}" ${!canAssassinate || transitPaused || onRouteToTarget ? "disabled" : ""}>${onRouteToTarget ? "행인 위치로 이동 중" : transitPaused ? "운행 중단" : "버스로 접근"}</button>`;
      return `<article class="mafia-bystander-row"><div><b>${witnessLabel}</b><small>${esc(target.location)} · ${target.distance}m</small></div><div class="player-app-actions">${approachButton}<button class="mafia-assassinate-button" type="button" data-assassinate-target="${esc(target.id)}" ${!canAssassinate || !closeEnough ? "disabled" : ""}>${closeEnough ? "암살하기" : "20m 밖"}</button></div></article>`;
    }).join(""));
  } else $("mafiaBystanderList").innerHTML = "";
  $("openBlockedFromPlayers").classList.toggle("hidden", detailMode);
  $("openAlertsFromPlayers").classList.toggle("hidden", detailMode);
}

function gamePhaseLabel(game, me) {
  if (game.ended) return "게임 종료";
  if (me?.alive === false) return "관전 중";
  return game.voteState?.status === "active" ? "투표 중" : "";
}
// 특별한 일이 없을 때는 아무것도 적지 않는다.
function showGamePhase(game, me) {
  const label = gamePhaseLabel(game, me);
  $("gamePhase").textContent = label;
  // 생존 인원과 한 줄에 적는다. 줄이 늘어나면 좁은 화면에서 역할 이름과 겹친다.
  setMarkup($("phoneParticipantCount"), `${label ? `<b>${label}</b> ` : ""}<span>생존 ${game.players.filter((player) => player.alive).length} / ${game.players.length}명</span>`);
}
function voteThreshold() {
  return state.game?.voteQuorum || Math.ceil((state.game?.players.filter((player) => player.alive).length || 0) * 0.4);
}
function ballotChoices(ballot) {
  if (Array.isArray(ballot)) return ballot.filter((choice) => typeof choice === "string");
  if (Array.isArray(ballot?.choices)) return ballot.choices.filter((choice) => typeof choice === "string");
  if (typeof ballot === "string") return [ballot];
  if (typeof ballot?.choice === "string") return Array(Math.max(1, Math.min(3, Number(ballot.weight) || 1))).fill(ballot.choice);
  return [];
}
function ballotDone(ballot) {
  if (typeof ballot?.done === "boolean") return ballot.done;
  return ballotChoices(ballot).length > 0;
}
function ballotTally(ballots, choice) {
  let total = 0;
  for (const ballot of ballots.values()) total += ballotChoices(ballot).filter((selected) => selected === choice).length;
  return total;
}
function ballotDoneCount(vote, eligibleVoters) {
  return eligibleVoters.filter((id) => ballotDone(vote.ballots.get(id))).length;
}

function canProposeVote(game) {
  const vote = game?.voteState;
  return Boolean(vote && !game.ended && game.phase === "live" && currentPlayer()?.alive && currentPlayer().role !== "mafia" && vote.status === "idle" && vote.attemptsUsed < (vote.maxAttempts || 2) && !voteRestSeconds(game));
}
function openVoteDraft() {
  if (!canProposeVote(state.game)) return;
  const vote = state.game.voteState;
  vote.status = "draft";
  state.localVoteDraft = { proposerId: state.userId, nominees: [], evidenceText: "" };
  vote.draft = state.localVoteDraft;
  renderVoteApp();
}

function submitVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "draft" || state.game.ended) return;
  if (isOnlineRoom()) {
    const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
    if (nominees.length !== 1) { toast("지목 대상을 한 명 선택해 주세요."); return; }
    onlineGameAction("vote.propose", { nominees, evidenceText: WORLD.plain($("voteEvidenceText").value.trim()).slice(0, 300) });
    return;
  }
  const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
  if (nominees.length !== 1) { toast("지목할 사람을 한 명 선택해 주세요."); return; }
  vote.draft.nominees = nominees;
  vote.draft.evidenceText = $("voteEvidenceText").value.trim().slice(0, 300);
  vote.approvals = new Set([state.userId]);
  vote.status = "proposal";
  renderVoteApp();
}

function beginActiveVote() {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "proposal" || vote.approvals.size < voteThreshold()) return;
  vote.status = "active";
  vote.seconds = 120;
  vote.ballots = new Map();
  vote.eligibleVoterIds = state.game.players.filter((player) => player.alive).map((player) => player.id);
  vote.startedAt = Date.now();
  const voteId = makeId("vote");
  vote.id = voteId;
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: "", channel: "general", at: Date.now(), likes: new Set(), voteAnnouncement: true, voteId, countdown: 120 });
  renderLiveChatApp();
  renderVoteApp();
  toast("투표가 시작되었습니다. 제한 시간은 2분입니다.");
}

function approveVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "proposal" || vote.approvals.has(state.userId)) return;
  if (isOnlineRoom()) { onlineGameAction("vote.approve"); return; }
  vote.approvals.add(state.userId);
  if (vote.approvals.size >= voteThreshold()) beginActiveVote();
  else renderVoteApp();
}

function cancelVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "draft") return;
  if (isOnlineRoom() && vote.status === "draft") { state.localVoteDraft = null; vote.status = "idle"; vote.draft = null; renderVoteApp(); return; }
  vote.status = "idle";
  vote.draft = null;
  state.localVoteDraft = null;
  vote.approvals.clear();
  renderVoteApp();
}

function castVote(playerId) {
  const game = state.game;
  const vote = game?.voteState;
  const me = currentPlayer();
  const existing = vote?.ballots.get(state.userId);
  const choices = ballotChoices(existing);
  const maxBallots = me?.jobId === "politician" ? 2 : 1;
  if (!vote || game.ended || !me?.alive || vote.status !== "active" || ballotDone(existing) || choices.length >= maxBallots || (playerId !== SKIP_BALLOT && (!vote.draft.nominees.includes(playerId) || !findPlayer(playerId)?.alive))) return;
  if (isOnlineRoom()) { onlineGameAction("vote.ballot", { playerId }); return; }
  choices.push(playerId);
  vote.ballots.set(state.userId, { choices, done: me.jobId !== "politician" || choices.length >= maxBallots });
  resolveActiveVote();
  renderVoteApp();
}

function finishVoteBallot() {
  const game = state.game;
  const vote = game?.voteState;
  const me = currentPlayer();
  const existing = vote?.ballots.get(state.userId);
  if (!vote || game.ended || !me?.alive || me.jobId !== "politician" || vote.status !== "active" || ballotDone(existing) || !ballotChoices(existing).length) return;
  if (isOnlineRoom()) { onlineGameAction("vote.finish"); return; }
  vote.ballots.set(state.userId, { choices: ballotChoices(existing), done: true });
  resolveActiveVote();
  renderVoteApp();
}

function resolveActiveVote(force = false) {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "active") return;
  const eligibleVoters = (vote.eligibleVoterIds || game.players.filter((player) => player.alive).map((player) => player.id)).filter((id) => findPlayer(id)?.alive);
  const livingCount = game.players.filter((player) => player.alive).length;
  const counts = new Map(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => [id, 0]));
  counts.set(SKIP_BALLOT, 0);
  for (const [voterId, ballot] of vote.ballots) {
    if (!eligibleVoters.includes(voterId)) continue;
    for (const candidateId of ballotChoices(ballot)) if (counts.has(candidateId)) counts.set(candidateId, counts.get(candidateId) + 1);
  }
  const skipCount = counts.get(SKIP_BALLOT) || 0;
  const ranked = [...counts.entries()].filter(([id]) => id !== SKIP_BALLOT).sort((a, b) => b[1] - a[1]);
  const selected = ranked[0];
  const topCount = Math.max(0, ...counts.values());
  const tied = topCount > 0 && [...counts.values()].filter((count) => count === topCount).length > 1;
  if (livingCount && skipCount > livingCount / 2) {
    vote.status = "idle";
    vote.draft = null;
    vote.eligibleVoterIds = [];
    vote.lastResult = "생존자 과반이 건너뛰기를 선택했습니다. 재투표할 수 있습니다.";
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderLiveChatApp();
    renderVoteApp();
    return;
  }
  if (livingCount && selected?.[1] > livingCount / 2 && !tied) {
    const elected = findPlayer(selected[0]);
    elected.alive = false;
    elected.spectating = true;
    vote.attemptsUsed += 1;
    vote.status = "idle";
    vote.draft = null;
    vote.eligibleVoterIds = [];
    vote.lastResult = `${elected.nickname}님이 과반 표를 받아 탈락했습니다.`;
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderLiveChatApp();
    renderGame();
    return;
  }
  const doneCount = ballotDoneCount(vote, eligibleVoters);
  if (!force && doneCount < eligibleVoters.length) return;
  const reason = tied ? "표가 같아서 아무도 탈락하지 않았습니다." : "과반 표를 받은 사람이 없어 투표가 무효가 되었습니다.";
  vote.status = "idle";
  vote.draft = null;
  vote.eligibleVoterIds = [];
  vote.lastResult = `${reason} 재투표할 수 있습니다.`;
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
  renderLiveChatApp();
  renderVoteApp();
}

function messageLength(text) {
  if (typeof Intl.Segmenter === "function") return [...new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text)].length;
  return Array.from(text).length;
}

function latestGameSystemNotice(game) {
  const messages = [
    ...(game.messages || []),
    ...(game.voteChat || []),
  ].filter((message) => message && (message.system || message.authorId === "system"));
  const normalized = messages.map((message) => ({
    id: message.id || `${message.at || 0}:${message.text || "vote"}`,
    at: Number(message.at || 0),
    text: String(message.text || (message.voteAnnouncement ? "투표가 시작되었습니다." : "")).trim(),
  })).filter((message) => message.text);
  return normalized.sort((first, second) => second.at - first.at)[0] || null;
}

// 할 일 안내가 가리킬 버튼. 내 직업 스킬이면 작업 표시줄의 스킬 버튼이고, 아니면 빠른 행동 창에 있다.
function actionSelector(key) {
  return ownSkill()?.key === key ? "#skillButton" : `#gameQuickActionButtons [data-game-quick-action='${key}']`;
}
const SKILL_BUTTON_HINT = "화면 아래의 스킬 버튼을 누르세요.";
function recommendationTargetSelector(action) {
  const text = String(action || "");
  if (text.includes("직업 능력")) return "#skillButton";
  if (text.includes("\uAD00\uC804")) return "#openChat";
  if (text.includes("\uD22C\uD45C")) return "#openVote";
  if (text.includes("SNS") || text.includes("\uAC8C\uC2DC\uAE00")) return "#openSNS";
  if (text.includes("\uC2DC\uC57C") || text.includes("\uC9C0\uC5ED")) return "#openMap";
  if (text.includes("\uC0AC\uCE6D")) return "#openPlayers";
  if (text.includes("\uC21C\uAC04\uC774\uB3D9")) return "#openPlayers";
  if (text.includes("\uBC84\uC2A4 \uC6B4\uD589")) return "#skillButton";
  if (text.includes("\uC2DC\uC124 \uC791\uC5C5")) return "#gameActionClocks";
  if (text.includes("\uC774\uB3D9")) return "#openMap";
  if (text.includes("\uC9C0\uB3C4") || text.includes("\uC704\uCE58")) return "#openPlayers";
  if (text.includes("\uC804\uB825") && text.includes("\uBCF5\uAD6C")) return actionSelector("power-repair");
  if (text.includes("\uC804\uB825") && text.includes("\uD574\uD0B9")) return actionSelector("power-hack");
  if (text.includes("\uC0C1\uC218\uB3C4")) return "#gameQuickActionButtons [data-game-quick-action='water-shut']";
  if (text.includes("\uD608\uD754") || text.includes("\uD654\uC7A5\uC2E4")) return "#gameQuickActionButtons [data-game-quick-action='restroom-clean']";
  if (text.includes("\uC815\uBE44\uC18C")) return "#openGarageApp";
  if (text.includes("\uC2DD\uB2F9")) return "#openRestaurantApp";
  if (text.includes("\uAD50\uD68C")) return "#openChurchApp";
  if (text.includes("\uBC84\uC2A4") || text.includes("\uB300\uC911\uAD50\uD1B5") || text.includes("\uC774\uB3D9")) return "#openMap";
  return "#openPlayers";
}

const URGENT_TASKS = ["투표하세요.", "투표 제안에 답하세요.", "새 SNS 제보를 확인하세요.", "전력 시설로 이동해 복구하세요.", "전력 시설에서 전력을 복구하세요.", "가까운 화장실로 이동하세요.", "혈흔을 세척하세요."];
// 할 일을 왜 하는지 한 줄로 알려 준다.
const TASK_REASONS = [
  ["투표하세요", "마피아라고 생각하는 사람을 고르세요."], ["투표 제안", "찬성이 모이면 투표가 시작됩니다."], ["SNS 제보", "언제 어디서 사건이 났는지 나옵니다."],
  ["복구하세요", "불이 켜져야 위치와 기록이 보입니다."], ["복구", "불이 켜져야 위치와 기록이 보입니다."], ["위치와 기록", "사건 때 근처에 있던 사람을 찾으세요."],
  ["상수도", "물이 끊기면 마피아가 혈흔을 못 씻습니다."], ["화장실", "혈흔이 남아 있으면 들킵니다."], ["혈흔을 세척", "혈흔이 남아 있으면 들킵니다."],
  ["전력 시설", "정전이 되면 시민이 위치를 못 봅니다."], ["순간이동", "시민 가까이로 바로 갑니다."], ["시민을 암살", "시민을 모두 줄이면 이깁니다."], ["목격 행인", "막지 않으면 SNS에 제보가 올라옵니다."],
  ["정비소", "버스가 빨라집니다."], ["식당", "나를 암살한 마피아에게 피가 더 묻습니다."], ["교회", "내 기록이 자주 남아 의심을 벗기 쉽습니다."],
];
const taskReason = (label) => TASK_REASONS.find(([part]) => String(label || "").includes(part))?.[1] || "";
function chooseNextGameRecommendation(actions, avoid = "") {
  let pool = state.gameTaskbarRecommendationPool.filter((action) => actions.includes(action));
  if (!pool.length) {
    state.gameTaskbarCompletedRecommendations = [];
    pool = [...actions];
  }
  // 앞에 있는 것이 더 급하다. 아무거나 고르면 왜 하는지 알 수 없다.
  const choices = pool.length > 1 ? pool.filter((action) => action !== avoid) : pool;
  return actions.find((action) => choices.includes(action)) || "";
}

function syncGameRecommendationPool(actions) {
  const valid = new Set(actions);
  if (state.gameActionNavigation?.type === "recommendation" && !valid.has(state.gameActionNavigation.label)) {
    state.gameActionNavigation = null;
  }
  state.gameTaskbarRecommendationPool = state.gameTaskbarRecommendationPool.filter((action) => valid.has(action));
  state.gameTaskbarCompletedRecommendations = state.gameTaskbarCompletedRecommendations.filter((action) => valid.has(action));
  for (const action of actions) {
    if (!state.gameTaskbarCompletedRecommendations.includes(action) && !state.gameTaskbarRecommendationPool.includes(action)) {
      state.gameTaskbarRecommendationPool.push(action);
    }
  }
  if (!valid.has(state.gameTaskbarRecommendation) || state.gameTaskbarCompletedRecommendations.includes(state.gameTaskbarRecommendation)) {
    state.gameTaskbarRecommendation = "";
  }
  // 급한 일이 생기면 하던 안내를 멈추고 바꾼다.
  const urgent = actions.find((action) => URGENT_TASKS.includes(action) && !state.gameTaskbarCompletedRecommendations.includes(action));
  if (urgent && state.gameTaskbarRecommendation && state.gameTaskbarRecommendation !== urgent && !URGENT_TASKS.includes(state.gameTaskbarRecommendation)) {
    state.gameTaskbarRecommendation = urgent;
    if (state.gameActionNavigation?.type === "recommendation") state.gameActionNavigation = null;
  }
  if (!state.gameTaskbarQuestEnabled) state.gameTaskbarRecommendation = "";
  else if (!state.gameTaskbarRecommendation) state.gameTaskbarRecommendation = chooseNextGameRecommendation(actions);
}

function completeGameRecommendation(label) {
  if (!label) return;
  const actions = recommendedGameActions(state.game, currentPlayer());
  state.gameTaskbarRecommendationPool = state.gameTaskbarRecommendationPool.filter((action) => action !== label);
  if (!state.gameTaskbarCompletedRecommendations.includes(label)) state.gameTaskbarCompletedRecommendations.push(label);
  state.gameTaskbarRecommendation = chooseNextGameRecommendation(actions, label);
}

function recommendedGameActions(game, me) {
  if (!game || !me || game.ended || game.phase !== "live") return [];
  const now = Date.now();
  const world = game.world || {};
  const facilities = world.facilities || {};
  const position = world.position || { x: 0, y: 0 };
  const distanceTo = (facility) => facility
    ? Math.hypot(Number(position.x) - Number(facility.x), Number(position.y) - Number(facility.y))
    : Infinity;
  const near = (facility) => distanceTo(facility) <= 10;
  const actions = [];
  const add = (label) => { if (!actions.includes(label)) actions.push(label); };
  const task = ownFacilityTask(game);
  const hack = activeHackTask(game);
  const waterActive = Boolean(facilities.water?.active || Number(facilities.waterActiveUntil || 0) > now);
  const waterReady = Number(facilities.water?.readyAt || 0) <= now;
  const powerReady = Number(facilities.power?.readyAt || 0) <= now;
  const vote = game.voteState;

  if (!me.alive) {
    if (game.players?.some((player) => player.alive)) add("\uAD00\uC804 \uCC44\uD305\uC744 \uD655\uC778\uD558\uC138\uC694.");
    return actions;
  }
  if (vote?.status === "active") {
    const ballot = vote.ballots?.get?.(me.id);
    const choices = Array.isArray(ballot?.choices) ? ballot.choices : [];
    const maxChoices = me.jobId === "politician" ? 2 : 1;
    const submitted = Boolean(ballot?.done || choices.length >= maxChoices);
    if (!submitted) add("\uD22C\uD45C\uD558\uC138\uC694.");
    else add("\uD22C\uD45C \uACB0\uACFC\uB97C \uD655\uC778\uD558\uC138\uC694.");
    return actions;
  }
  if (vote?.status === "proposal" && !vote.approvals?.has?.(me.id) && !game.possessedBodyId) add("투표 제안에 답하세요.");
  // 사람이 죽을 수 있거나 때를 기다려야 하는 능력은 할 일로 권하지 않는다.
  const jobIsUseful = Boolean(ownJobAction(me)) && !["bomber", "ninja", "game_master", "martial_artist", "sniper"].includes(me.jobId) && !jobBlockReason(game, me);
  if (me.role === "mafia") {
    if (Number(game.myBloodRisk || 0) > 0) {
      const restroomNearby = (world.restrooms || []).some((restroom) => Number(restroom.distance) <= 10);
      if (waterActive) add("수도 공급이 되돌아오면 혈흔을 세척하세요.");
      else if (task?.action === "restroom.clean") add("혈흔 세척 완료를 기다리세요.");
      else if (task) add("진행 중인 작업이 끝나기를 기다리세요.");
      else if (restroomNearby) add("혈흔을 세척하세요.");
      else add("가까운 화장실로 이동하세요.");
      return actions;
    }
    if (!task && !hack && !facilities.power?.active && powerReady) {
      add(near(facilities.power)
        ? "\uC804\uB825 \uC2DC\uC124\uC744 \uD574\uD0B9\uD558\uC138\uC694."
        : "\uC804\uB825 \uC2DC\uC124\uB85C \uC774\uB3D9\uD558\uC138\uC694.");
    }
    if (me.jobId === "power_worker" && (facilities.power?.active || hack)) {
      add("\uC6D0\uAC70\uB9AC\uC5D0\uC11C \uC804\uB825\uC744 \uBCF5\uAD6C\uD558\uC138\uC694.");
    }
    if (jobIsUseful) add("직업 능력을 써 보세요.");
    if (me.jobId === "social_admin" && game.socialFeed?.length) {
      add(Number(game.socialDeleteReadyAt || 0) <= now
        ? "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uACE0 \uD544\uC694\uD558\uBA74 \uC0AD\uC81C\uD558\uC138\uC694."
        : "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uC138\uC694.");
    }
    if (me.jobId === "bus_union" && Number(game.transitStopReadyAt || 0) <= now
      && Number(world.transitPausedUntil || 0) <= now
      && (world.vehicles?.length || 0) > 0) {
      add("\uBC84\uC2A4 \uC6B4\uD589\uC744 \uC911\uB2E8\uD558\uC138\uC694.");
    }
    const coordinates = new Map((game.nearbyCoordinates || []).map((player) => [player.id, player]));
    const closeCitizen = (game.assassinationTargets || []).some((target) => {
      const point = coordinates.get(target.id);
      return point?.alive && (point.reachable || Number(point.distance) <= 20);
    });
    const closeWitness = (game.mafiaBystanders || []).some((target) => Number(target.distance) <= 20);
    const teleportReady = Number(game.teleportReadyAt || game.teleportClientReadyAt || 0) <= now;
    const assassinationReady = Number(game.assassinationReadyAt || game.assassinationClientReadyAt || 0) <= now;
    if (closeWitness) add("\uC778\uADFC \uBAA9\uACA9 \uD589\uC778\uC744 \uC554\uC0B4\uD558\uC138\uC694.");
    else if (closeCitizen && assassinationReady) add("\uAC00\uAE4C\uC6B4 \uC2DC\uBBFC\uC744 \uC554\uC0B4\uD558\uC138\uC694.");
    else if (!closeCitizen && !closeWitness && teleportReady) add("\uC2DC\uBBFC \uC704\uCE58\uB85C \uC21C\uAC04\uC774\uB3D9\uD558\uC138\uC694.");
    if (state.appUnread.social) add("\uC0C8 SNS \uC81C\uBCF4\uB97C \uD655\uC778\uD558\uC138\uC694.");
    add("\uCC38\uAC00\uC790 \uC704\uCE58\uC640 \uAE30\uB85D\uC744 \uD655\uC778\uD558\uC138\uC694.");
  } else {
    const powerRepairNeeded = Boolean(facilities.power?.active || hack);
    if (me.jobId === "power_worker" && powerRepairNeeded) {
      add("\uC6D0\uAC70\uB9AC\uC5D0\uC11C \uC804\uB825\uC744 \uBCF5\uAD6C\uD558\uC138\uC694.");
    } else if (!task && powerRepairNeeded) {
      add(near(facilities.power)
        ? "\uC804\uB825 \uC2DC\uC124\uC5D0\uC11C \uC804\uB825\uC744 \uBCF5\uAD6C\uD558\uC138\uC694."
        : "\uC804\uB825 \uC2DC\uC124\uB85C \uC774\uB3D9\uD574 \uBCF5\uAD6C\uD558\uC138\uC694.");
    }
    // 사건이 나면 시설보다 단서를 먼저 보게 한다. 마피아를 찾는 길은 여기서 시작한다.
    if (state.appUnread.social) add("새 SNS 제보를 확인하세요.");
    if (freshIncidents(game).length) add("참가자 위치와 기록을 확인하세요.");
    if (!task && !waterActive && waterReady) {
      add(near(facilities.water)
        ? "\uC0C1\uC218\uB3C4 \uC2DC\uC124\uC5D0\uC11C \uC218\uB3C4\uB97C \uCC28\uB2E8\uD558\uC138\uC694."
        : "\uC0C1\uC218\uB3C4 \uC2DC\uC124\uB85C \uC774\uB3D9\uD558\uC138\uC694.");
    }
    if (me.jobId === "impersonator" && !game.possessedBodyId && game.impersonationTargets?.length) {
      add("\uC0AC\uCE6D\uD560 \uB300\uC0C1\uC744 \uC120\uD0DD\uD558\uC138\uC694.");
    }
    if (jobIsUseful) add("직업 능력을 써 보세요.");
    if (me.jobId === "social_admin" && game.socialFeed?.length) {
      add(Number(game.socialDeleteReadyAt || 0) <= now
        ? "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uACE0 \uD544\uC694\uD558\uBA74 \uC0AD\uC81C\uD558\uC138\uC694."
        : "SNS \uAC8C\uC2DC\uAE00\uC744 \uAC80\uC0C9\uD558\uC138\uC694.");
    }
    if (me.jobId === "bus_union" && Number(game.transitStopReadyAt || 0) <= now
      && Number(world.transitPausedUntil || 0) <= now
      && (world.vehicles?.length || 0) > 0) {
      add("\uBC84\uC2A4 \uC6B4\uD589\uC744 \uC911\uB2E8\uD558\uC138\uC694.");
    }
    for (const [facilityId, label] of [["garage", "\uC815\uBE44\uC18C"], ["restaurant", "\uC2DD\uB2F9"], ["church", "\uAD50\uD68C"]]) {
      if (!task && near(facilities[facilityId])) {
        const action = facilityId === "garage" ? "garage.tire" : facilityId === "restaurant" ? "restaurant.soup" : "church.prayer.hold";
        const puzzle = state.facilityPuzzles?.[facilityId];
        const pending = state.facilityPuzzlePending?.action === action;
        const waitingRefresh = puzzle?.complete && Number(puzzle.refreshAt || 0) > now;
        if (!pending && !waitingRefresh && !(facilityId === "church" && state.prayerLocalHolding)) add(label + "\uC5D0\uC11C \uAC15\uD654\uD558\uC138\uC694.");
      }
    }
    if (state.appUnread.social) add("\uC0C8 SNS \uC81C\uBCF4\uB97C \uD655\uC778\uD558\uC138\uC694.");
    add("\uCC38\uAC00\uC790 \uC704\uCE58\uC640 \uAE30\uB85D\uC744 \uD655\uC778\uD558\uC138\uC694.");
  }

  if (task || hack) add("\uC9C4\uD589 \uC911\uC778 \uC2DC\uC124 \uC791\uC5C5\uC744 \uD655\uC778\uD558\uC138\uC694.");
  if (world.transit?.direction === "route") add("\uB300\uC911\uAD50\uD1B5 \uB3C4\uCC29 \uC2DC\uAC04\uC744 \uD655\uC778\uD558\uC138\uC694.");
  return actions;
}

function gameQuestStep(selector, title, hint, extra = {}) {
  return { selector, title, hint, enteredAt: 0, ...extra };
}

function gameQuestAppStep(view, selector, title, hint) {
  const openers = {
    players: "#openPlayers", map: "#openMap", social: "#openSNS", chat: "#openMessenger",
    vote: "#openVote", garage: "#openGarageApp", restaurant: "#openRestaurantApp", church: "#openChurchApp",
  };
  if (!appWindowIsOpen(view) && openers[view]) {
    const names = { players: "참가자", map: "지도", social: "SNS", chat: "채팅", vote: "투표", garage: "정비소", restaurant: "식당", church: "교회" };
    return [gameQuestStep(openers[view], `${names[view]} 앱 열기`, "표시된 앱 아이콘을 누르세요.")];
  }
  if (appWindowIsOpen(view) && state.game?.currentApp !== view) {
    const names = { players: "참가자", map: "지도", social: "SNS", chat: "채팅", vote: "투표", garage: "정비소", restaurant: "식당", church: "교회" };
    const openers = { players: "#openPlayers", map: "#openMap", social: "#openSNS", chat: "#openMessenger", vote: "#openVote", garage: "#openGarageApp", restaurant: "#openRestaurantApp", church: "#openChurchApp" };
    return [gameQuestStep(openers[view], `${names[view]} 창 앞으로 가져오기`, "앱 아이콘을 누르세요.")];
  }
  return [];
}

function buildGameRecommendationSteps(label, game, me) {
  const steps = [];
  const world = game?.world || {};
  const facilities = world.facilities || {};
  const position = world.position || { x: 0, y: 0 };
  const near = (facility) => facility && Math.hypot(Number(position.x) - Number(facility.x), Number(position.y) - Number(facility.y)) <= 10;
  const add = (selector, title, hint, extra = {}) => steps.push(gameQuestStep(selector, title, hint, extra));
  const addApp = (view, selector, title, hint, extra = {}) => {
    steps.push(...gameQuestAppStep(view, selector, title, hint));
    add(selector, title, hint, { ...extra, app: view });
  };
  const readApp = (view, selector, title, hint) => {
    steps.push(...gameQuestAppStep(view, selector, title, hint));
    add(selector, title, hint, { app: view });
  };
  const waitForArrival = () => add("#gangnamMap .map-vehicle-marker", "목적지 도착 확인", "목적지에 도착하면 다음 행동을 안내합니다.", { waitFor: "location", app: "map" });
  const pressMove = () => add("#confirmMapTransit:not(:disabled)", "이동 누르기", "지도 아래의 [이동]을 누르면 버스가 출발합니다.");
  const waitForTask = (action, title) => add("#gameActionClocks", `${title} 완료 기다리기`, "작업 시간이 끝나면 다음 행동으로 넘어갑니다.", { waitFor: "task", action });
  const trip = (facilityId, facilityName, actionKey, actionName) => {
    if (near(facilities[facilityId])) {
      add(`${actionSelector(actionKey)}:not(:disabled)`, actionName, ownSkill()?.key === actionKey ? SKILL_BUTTON_HINT : "빠른 행동의 표시된 버튼을 누르세요.");
    } else if (world.transit?.direction === "route") waitForArrival();
    else {
      addApp("map", "#gangnamMap .map-facility-marker[data-facility-id='" + facilityId + "'][data-transit-destination='true']", `${facilityName} 핀 선택`, "지도에서 시설 핀을 누르세요.");
      pressMove();
      waitForArrival();
      add(`${actionSelector(actionKey)}:not(:disabled)`, actionName, ownSkill()?.key === actionKey ? SKILL_BUTTON_HINT : "도착하면 빠른 행동 버튼이 나타납니다.");
    }
    const action = actionKey === "power-hack" ? "power.hack" : actionKey === "power-repair" ? "power.repair" : "water.shut";
    waitForTask(action, actionName);
  };

  if (label.includes("혈흔 세척 완료를 기다리세요") || label.includes("진행 중인 작업이 끝나기를 기다리세요")) {
    add("#gameActionClocks", "진행 중인 작업 기다리기", "빠른 행동 창의 남은 시간을 확인하세요.", { waitFor: "task", action: "*" });
    return steps;
  }
  if (label.includes("수도 공급이 되돌아오면")) {
    add("#gameActionClocks", "수도 공급 복구 기다리기", "수도가 복구되면 화장실에서 혈흔을 씻으세요.", { waitFor: "water" });
    return steps;
  }
  if (label.includes("투표 제안 결과")) {
    readApp("vote", "#voteAppBody", "투표 제안 결과 확인", "승인 진행 상태를 확인하세요.");
    return steps;
  }
  if (label.includes("투표 제안") || label.includes("제안을 확인")) {
    addApp("vote", "#voteAppBody [data-vote-approve]:not(:disabled)", "투표 제안 확인", "제안 내용을 읽고 승인 버튼을 누르세요.");
    return steps;
  }
  if (label === "투표하세요.") {
    addApp("vote", "#voteAppBody [data-vote-ballot]:not(:disabled)", "투표 대상 선택", "의심하는 참가자 또는 건너뛰기를 고르세요.", { waitFor: "ballot" });
    return steps;
  }
  if (label.includes("투표 결과")) {
    readApp("vote", "#voteAppBody", "투표 결과 확인", "현재 투표 진행 상황과 결과를 확인하세요.");
    return steps;
  }
  if (label.includes("전력 시설로 이동")) {
    trip("power", "전력 관리소", me.role === "mafia" ? "power-hack" : "power-repair", me.role === "mafia" ? "전력 해킹" : "전력 복구");
    return steps;
  }
  if (label.includes("상수도 시설로 이동")) {
    trip("water", "상수도 관리소", "water-shut", "상수도 차단");
    return steps;
  }
  if (label.includes("전력 시설을 해킹")) {
    add(`${actionSelector("power-hack")}:not(:disabled)`, "전력 해킹", me.jobId === "power_worker" ? SKILL_BUTTON_HINT : "빠른 행동의 번개 버튼을 누르세요.");
    waitForTask("power.hack", "전력 해킹");
    return steps;
  }
  if (label.includes("전력 시설에서 전력 복구") || label.includes("원거리에서 전력을 복구")) {
    add(`${actionSelector("power-repair")}:not(:disabled)`, "전력 복구", me.jobId === "power_worker" ? SKILL_BUTTON_HINT : "빠른 행동의 번개 버튼을 누르세요.");
    if (me.jobId !== "power_worker") waitForTask("power.repair", "전력 복구");
    return steps;
  }
  if (label.includes("상수도 시설에서 수도를 차단")) {
    add("#gameQuickActionButtons [data-game-quick-action='water-shut']:not(:disabled)", "상수도 차단", "빠른 행동의 물방울 버튼을 누르세요.");
    waitForTask("water.shut", "상수도 차단");
    return steps;
  }
  if (label.includes("화장실로 이동")) {
    if (world.transit?.direction === "route") waitForArrival();
    else {
      addApp("map", "#gangnamMap .map-restroom-marker[data-transit-destination='true']", "화장실 핀 선택", "지도에서 가까운 화장실 핀을 누르세요.");
      pressMove();
      waitForArrival();
    }
    add("#gameQuickActionButtons [data-game-quick-action='restroom-clean']:not(:disabled)", "혈흔 세척", "도착하면 화장실 버튼으로 혈흔을 지우세요.", { waitFor: "task", action: "restroom.clean" });
    return steps;
  }
  if (label.includes("혈흔을 지우세요") || label.includes("혈흔을 세척하세요")) {
    add("#gameQuickActionButtons [data-game-quick-action='restroom-clean']:not(:disabled)", "혈흔 세척", "화장실 버튼을 누르고 세척이 끝날 때까지 기다리세요.", { waitFor: "task", action: "restroom.clean" });
    return steps;
  }
  if (label.includes("정비소에서 강화")) {
    addApp("garage", "#garageTirePiece:not(:disabled)", "타이어 교체", "타이어를 표시된 바퀴 자리로 끌어 옮기세요.", { waitForPuzzle: "garage" });
    return steps;
  }
  if (label.includes("식당에서 강화")) {
    addApp("restaurant", "#restaurantSoupClick:not(:disabled)", "순두부찌개 먹기", "그릇이 빌 때까지 빠르게 누르고, 비면 그만 누르세요.", { waitForPuzzle: "restaurant" });
    return steps;
  }
  if (label.includes("교회에서 강화")) {
    addApp("church", "#churchPrayerHand", "십자가 유지", "십자가를 초록 표시까지 끌어 올리고 30초 동안 누르고 계세요.", { waitForPrayer: true });
    return steps;
  }
  if (label.includes("순간이동")) {
    addApp("players", "#gamePlayersAppList [data-teleport-x]:not(:disabled)", "시민 위치 선택", "표시된 시민 위치를 누르면 순간이동합니다.");
    return steps;
  }
  if (label.includes("목격 행인")) {
    addApp("players", "#mafiaBystanderList [data-assassinate-target]:not(:disabled)", "인근 목격 행인 암살", "현장이나 혈흔을 본 행인을 선택해 제보를 막으세요.");
    return steps;
  }
  if (label.includes("암살")) {
    addApp("players", "#gamePlayersAppList [data-assassinate-target]:not(:disabled), #mafiaBystanderList [data-assassinate-target]:not(:disabled)", "암살 대상 선택", "20m 안의 대상에서 암살 버튼을 누르세요.");
    return steps;
  }
  if (label.includes("사칭할 대상")) {
    add("#skillButton:not(:disabled)", "사칭하기", SKILL_BUTTON_HINT);
    add("#gamePlayersAppList [data-possess-body]", "사칭할 사람 고르기", "이름을 빌릴 사람의 사칭 버튼을 누르세요.");
    return steps;
  }
  if (label.includes("직업 능력")) {
    const spec = ownJobAction(me);
    if (spec) add("#skillButton:not(:disabled)", spec.title, SKILL_BUTTON_HINT);
    if (spec?.how === "menu") add("#skillMenu [data-skill-option]:not(:disabled)", "능력 고르기", "목록에서 쓸 능력을 누르세요.");
    if (spec?.button) add("#gamePlayersAppList [data-job-target]", "사람 고르기", `[${spec.button}] 버튼을 누르세요.`);
    if (["cells", "point"].includes(spec?.how)) {
      add("#gangnamMap", "지도에서 고르기", "원하는 곳을 누르세요.");
      add("#applyJobPick:not(:disabled)", "적용", "고른 곳에 능력을 씁니다.");
    }
    return steps;
  }
  if (label.includes("버스 운행을 중단")) {
    add("#skillButton:not(:disabled)", "버스 운행 중단", SKILL_BUTTON_HINT);
    return steps;
  }
  if (label.includes("SNS 검색") || label.includes("SNS 게시글") || label.includes("목격 글") || label.includes("SNS 제보")) {
    if (label.includes("삭제")) {
      add("#skillButton:not(:disabled)", "SNS 글 삭제", SKILL_BUTTON_HINT);
      add("#socialFeed [data-delete-social-post]", "지울 글 고르기", "나에게 불리한 글의 삭제 버튼을 누르세요.");
    } else readApp("social", "#socialFeed", "새 제보 확인", "새 목격 글의 내용과 위치를 확인하세요.");
    return steps;
  }
  if (label.includes("버스 도착까지") || label.includes("대중교통 도착 시간")) {
    add("#gameActionClocks", "도착 시간 확인", "빠른 행동 창에서 남은 시간을 확인하세요.");
    return steps;
  }
  if (label.includes("지도") || label.includes("시야") || label.includes("위치")) {
    readApp("players", "#gamePlayersAppList", "참가자 위치 확인", "위치 기록과 주변 참가자를 확인하세요.");
    return steps;
  }
  if (label.includes("관전 채팅")) {
    readApp("chat", "#chatApp", "관전자 채팅 확인", "관전자끼리 나눈 대화를 확인하세요.");
    return steps;
  }
  const fallback = recommendationTargetSelector(label);
  const view = fallback.includes("openSNS") ? "social" : fallback.includes("openVote") ? "vote" : fallback.includes("openMap") ? "map" : "players";
  const target = fallback.startsWith("#open") ? (view === "social" ? "#socialFeed" : view === "vote" ? "#voteAppBody" : view === "map" ? "#gangnamMap" : "#gamePlayersAppList") : fallback;
  addApp(view, target, label, "표시된 버튼을 누르면 이 행동을 확인할 수 있습니다.");
  return steps;
}

function startGameRecommendation(label) {
  if (!label || !state.game || state.game.ended || state.tutorialMode) return;
  const steps = buildGameRecommendationSteps(label, state.game, currentPlayer());
  if (!steps.length) return;
  state.gameTaskbarRecommendation = label;
  steps[0].enteredAt = Date.now();
  state.gameActionNavigation = { type: "recommendation", event: false, label, steps, index: 0, selector: steps[0].selector };
  refreshActionNavigation();
  renderGameQuestCard();
}

function finishGameRecommendation(navigation = state.gameActionNavigation) {
  if (!navigation || navigation.type !== "recommendation" || state.gameActionNavigation !== navigation) return;
  const label = navigation.label;
  state.gameActionNavigation = null;
  completeGameRecommendation(label);
  renderGameTaskbarNotice(state.game, currentPlayer());
}

function advanceGameRecommendationStep(navigation = state.gameActionNavigation) {
  if (!navigation || navigation.type !== "recommendation" || state.gameActionNavigation !== navigation) return;
  navigation.index += 1;
  if (navigation.index >= navigation.steps.length) {
    finishGameRecommendation(navigation);
    return;
  }
  navigation.steps[navigation.index].enteredAt = Date.now();
  navigation.selector = navigation.steps[navigation.index].selector;
  refreshActionNavigation();
  renderGameQuestCard();
}

function updateGameRecommendationProgress(game, me) {
  const navigation = state.gameActionNavigation;
  if (!navigation) return;
  if (navigation.type === "vote" && navigation.event) {
    const ballot = game?.voteState?.ballots?.get?.(me?.id);
    if (game?.voteState?.status !== "active" || ballotDone(ballot)) state.gameActionNavigation = null;
    return;
  }
  if (navigation.type !== "recommendation") return;
  const step = navigation.steps[navigation.index];
  if (!step) return;
  const world = game?.world || {};
  if (step.waitFor === "location") {
    if (world.transit?.direction === "route" && world.transit.destination) {
      const currentTarget = step.destination;
      if (!currentTarget || Math.hypot(Number(currentTarget.x) - Number(world.transit.destination.x), Number(currentTarget.y) - Number(world.transit.destination.y)) > 1) step.destination = { ...world.transit.destination };
    }
    const destination = step.destination || (world.transit?.direction === "route" ? world.transit.destination : null);
    const position = world.position || me?.position;
    if (destination && position && Math.hypot(Number(position.x) - Number(destination.x), Number(position.y) - Number(destination.y)) <= 10) {
      renderGameActionPanel();
      advanceGameRecommendationStep(navigation);
    }
  } else if (step.waitFor === "task") {
    if ([ownFacilityTask(game), activeHackTask(game)].some((task) => task && (step.action === "*" ? task.own !== false : task.action === step.action))) step.observed = true;
    else if (step.observed) advanceGameRecommendationStep(navigation);
  } else if (step.waitFor === "ballot") {
    const ballot = game.voteState?.ballots?.get?.(me?.id);
    if (ballotChoices(ballot).length) step.observed = true;
    if (step.observed && ballotDone(ballot)) finishGameRecommendation(navigation);
  } else if (step.waitForPuzzle && state.facilityPuzzles?.[step.waitForPuzzle]?.complete) {
    finishGameRecommendation(navigation);
  } else if (step.waitForPrayer && state.prayerLocalHolding && Date.now() - Number(state.prayerLocalHeldAt || 0) >= 30_000) {
    finishGameRecommendation(navigation);
  } else if (step.waitForInput) {
    const input = document.querySelector(step.selector);
    if (input && input.value.trim() && Date.now() > Number(step.enteredAt || 0)) advanceGameRecommendationStep(navigation);
  } else if (step.waitFor === "water") {
    const active = Boolean(world.facilities?.water?.active || Number(world.facilities?.waterActiveUntil || 0) > Date.now());
    if (!active) advanceGameRecommendationStep(navigation);
  }
}

// 스토리 실전은 무엇을 이루면 끝나는지를 늘 한 줄로 보여 준다. 쓰러졌을 때는 언제 다시 일어나는지를 알려 준다.
function renderStoryGoal(game, me) {
  const line = $("storyGoal"), tale = state.room?.story;
  line.classList.toggle("hidden", !tale || !me || game.ended || state.tutorialMode);
  if (line.classList.contains("hidden")) return;
  const living = game.players.filter((player) => player.alive).length, wait = secondsUntil(tale.raiseClientAt);
  const [title, detail] = !me.alive ? tale.raiseClientAt ? tale.wronged ? ["투표로 나갔습니다", `${wait}초 뒤에 친구가 누명을 벗겨 줍니다. 남은 기회 ${tale.raisesLeft}번`] : ["쓰러졌습니다", `${wait}초 뒤에 친구가 일으켜 줍니다. 남은 기회 ${tale.raisesLeft}번`] : ["쓰러졌습니다", "이번 실전은 여기까지입니다."]
    : me.role === "mafia" ? ["승리까지", `시민 ${Math.max(1, living - tale.mafias * 2)}명을 더 줄이세요`]
      : ["승리까지", `마피아 ${tale.mafias}명을 투표로 내보내세요`];
  // 보스가 기술을 쓰면 잠깐 알리고, 한동안은 이 줄에 그 기술의 빈틈을 적어 둔다.
  const weak = me.alive && tale.art && typeof showBossArt === "function" ? showBossArt(tale) : null;
  line.classList.toggle("is-weak", Boolean(weak));
  if (weak) { setMarkup(line, weak); return; }
  line.classList.toggle("is-down", !me.alive);
  setMarkup(line, `<b>${title}</b><span>${detail}</span>`);
}
function renderGameQuestCard() {
  const card = $("gameQuestCard");
  if (!card) return;
  card.classList.toggle("hidden", Boolean(state.tutorialMode || state.game?.ended));
  if (state.tutorialMode || state.game?.ended) return;
  $("gameQuestTime").textContent = formatTimer(state.game?.seconds || 0);
  const navigation = state.gameActionNavigation;
  const title = $("gameQuestTitle");
  const stepText = $("gameQuestStep");
  const progress = $("gameQuestProgress");
  if (navigation?.event) {
    card.classList.add("is-event");
    title.textContent = actionNavigationLabel();
    const eventStep = navigation.steps?.[navigation.index];
    stepText.textContent = `${eventStep?.title || "표시된 행동"} · ${eventStep?.hint || "현재 단계에서 필요한 버튼입니다."}`;
    progress.textContent = "긴급";
  } else if (navigation?.type === "recommendation") {
    card.classList.remove("is-event");
    const step = navigation.steps[navigation.index];
    title.textContent = step?.title || navigation.label;
    stepText.textContent = step?.hint || "아래 실행 버튼을 누르면 필요한 앱을 엽니다.";
    progress.textContent = `${navigation.index + 1} / ${navigation.steps.length}`;
  } else {
    card.classList.remove("is-event");
    title.textContent = state.gameTaskbarQuestEnabled
      ? state.gameTaskbarRecommendation || "지금 할 수 있는 행동이 없습니다"
      : "할 일 안내 꺼짐";
    stepText.textContent = state.gameTaskbarQuestEnabled
      ? "현재 상황에 맞는 행동을 선택해 시작하세요."
      : "할 일 안내를 껐습니다. 필요하면 다시 고르세요.";
    progress.textContent = state.gameTaskbarQuestEnabled ? "대기" : "꺼짐";
  }
  const choose = $("gameQuestChooseButton");
  if (choose) choose.textContent = navigation ? "실행" : "행동 선택";
}

function updateRelevantAppIcons() {
  const navigation = state.gameActionNavigation;
  const step = navigation?.steps?.[navigation.index];
  const selector = String(navigation?.selector || step?.selector || "");
  const selectorView = selector.includes("openPlayers") || selector.includes("gamePlayersAppList") ? "players"
    : /openMap|gangnamMap|apTransit/.test(selector) ? "map"
      : selector.includes("openSNS") || selector.includes("socialFeed") ? "social"
        : selector.includes("openVote") || selector.includes("voteAppBody") ? "vote"
          : selector.includes("openMessenger") ? "chat" : "";
  const currentView = state.game?.currentApp && state.game.currentApp !== "home" ? state.game.currentApp : "";
  const fallbackView = state.game?.voteState?.status === "active" ? "vote" : currentView || (currentPlayer()?.role === "mafia" ? "players" : "map");
  const relevant = step?.app || selectorView || currentView || fallbackView;
  document.querySelectorAll("#phoneHome .phone-app-grid [data-game-app]").forEach((button) => {
    const active = button.dataset.gameApp === relevant || button.dataset.gameApp === state.game?.currentApp;
    button.classList.toggle("is-relevant", active);
    button.classList.toggle("is-dimmed", !active);
  });
}

function executeGameQuestCardAction() {
  const navigation = state.gameActionNavigation;
  if (!navigation || navigation.type !== "recommendation" && !navigation.event) {
    openGameActionPicker();
    return;
  }
  const step = navigation.steps?.[navigation.index];
  const view = step?.app;
  if (view && !appWindowIsOpen(view)) {
    const opener = ({ players: "openPlayers", map: "openMap", social: "openSNS", chat: "openMessenger", vote: "openVote", garage: "openGarageApp", restaurant: "openRestaurantApp", church: "openChurchApp" })[view];
    if (opener) $(opener)?.click();
    return;
  }
  let target = null;
  try { target = document.querySelector(navigation.selector || step?.selector || ""); } catch { target = null; }
  if (target && !target.disabled) target.click();
  else if (view) {
    const opener = ({ players: "openPlayers", map: "openMap", social: "openSNS", chat: "openMessenger", vote: "openVote", garage: "openGarageApp", restaurant: "openRestaurantApp", church: "openChurchApp" })[view];
    if (opener) $(opener)?.click();
  } else openGameActionPicker();
}

function renderGameActionPicker() {
  const list = $("gameActionPickerList");
  if (!list) return;
  $("gameActionPickerTitle").textContent = "할 일 고르기";
  $("gameActionPickerHint").textContent = "\uC6D0\uD558\uB294 \uD589\uB3D9\uC744 \uACE0\uB974\uBA74 \uD544\uC694\uD55C \uC571\uACFC \uBC84\uD2BC\uC744 \uC54C\uB824\uC90D\uB2C8\uB2E4.";
  const rows = recommendedGameActions(state.game, currentPlayer()).map((label) => ({
    label, selector: recommendationTargetSelector(label), urgent: false,
    recommended: label === state.gameTaskbarRecommendation,
  }));
  rows.unshift({ label: "할 일 안내 끄기", selector: "", urgent: false, recommended: !state.gameTaskbarQuestEnabled, none: true });
  if (state.gameActionNavigation?.event) rows.unshift({ label: actionNavigationLabel(), selector: state.gameActionNavigation.selector || "#openPlayers", urgent: true });
  setMarkup(list, rows.length ? rows.map((row, index) => {
    const classes = "game-action-choice" + (row.urgent ? " urgent" : "") + (row.recommended ? " recommended" : "") + (row.none ? " no-quest-choice" : "");
    return "<button type=\"button\" class=\"" + classes + "\" data-game-action-index=\"" + index + "\" data-game-action-selector=\"" + esc(row.selector) + "\"" + (row.none ? " data-game-quest-none=\"true\"" : "") + "><b>" + esc(row.label) + "</b></button>";
  }).join("") : "<p class=\"game-action-empty\">\uD604\uC7AC \uC120\uD0DD\uD560 \uC218 \uC788\uB294 \uD589\uB3D9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.</p>");
}

function openGameActionPicker() {
  const picker = $("gameActionPicker");
  if (!picker || state.screen !== "gameScreen" || !state.game || state.game.ended) return;
  state.gameActionPickerOpen = true;
  renderGameActionPicker();
  picker.classList.remove("hidden");
  $("gameTaskbarNotice")?.setAttribute("aria-expanded", "true");
  $("gameTaskbarNotice")?.setAttribute("aria-label", "할 일 목록 닫기");
  picker.querySelector("[data-game-action-index]")?.focus();
}

function closeGameActionPicker() {
  state.gameActionPickerOpen = false;
  $("gameActionPicker")?.classList.add("hidden");
  $("gameTaskbarNotice")?.setAttribute("aria-expanded", "false");
  $("gameTaskbarNotice")?.setAttribute("aria-label", "할 일 목록 열기");
}

function actionNavigationLabel() {
  const navigation = state.gameActionNavigation;
  if (!navigation) return "";
  if (navigation.type === "assassination") return navigation.steps?.[navigation.index]?.title || "\uC0AC\uAC74 \uC815\uBCF4\uB97C \uD655\uC778\uD558\uC138\uC694";
  if (navigation.type === "vote") return navigation.steps?.[navigation.index]?.title || "\uD22C\uD45C \uC911: \uD22C\uD45C\uD558\uC138\uC694";
  if (navigation.type === "power") {
    if (navigation.stage === "pin") return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30: \uC804\uB825 \uAD00\uB9AC\uC18C \uD551\uC744 \uB204\uB974\uC138\uC694";
    if (navigation.stage === "await") return "\uC804\uB825 \uAD00\uB9AC\uC18C\uB85C \uC774\uB3D9 \uC911. \uB3C4\uCC29\uD558\uBA74 \uBCF5\uAD6C\uD558\uC138\uC694";
    if (navigation.stage === "repair") return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30";
    return "\uC804\uB825 \uBCF5\uAD6C\uD558\uAE30: \uC804\uB825 \uAD00\uB9AC\uC18C\uB85C \uC774\uB3D9\uD558\uC138\uC694";
  }
  return navigation.label || "할 일";
}

function setEventNavigation(type, key) {
  if (type === "power" && currentPlayer()?.role !== "citizen") return;
  if (type === "assassination") {
    const steps = [
      ...gameQuestAppStep("social", "#socialFeed", "SNS 제보 확인", "사건 시간과 위치를 읽으세요."),
      gameQuestStep("#socialFeed", "SNS 제보 확인", "사건 시간과 위치를 읽으세요."),
      ...gameQuestAppStep("map", "#gangnamMap", "지도에서 위치 대조", "SNS 제보 위치와 플레이어 기록을 비교하세요."),
      gameQuestStep("#gangnamMap", "지도에서 위치 대조", "SNS 제보 위치와 플레이어 기록을 비교하세요."),
    ];
    state.gameActionNavigation = { type, event: true, key, index: 0, steps, selector: steps[0]?.selector || "#socialFeed" };
  }
  else if (type === "vote") {
    const game = state.game;
    const me = currentPlayer();
    const vote = game?.voteState;
    const ownBallot = vote?.ballots?.get?.(me?.id);
    if (vote?.status !== "active" || !me?.alive || ballotDone(ownBallot)) return;
    const selector = "#voteAppBody [data-vote-ballot]:not(:disabled)";
    const steps = gameQuestAppStep("vote", selector, "투표 대상 선택", "생존자 한 명을 지목하거나 투표를 건너뛰세요.");
    steps.push(gameQuestStep(selector, "투표 대상 선택", "생존자 한 명을 지목하거나 투표를 건너뛰세요.", { waitForBallot: true }));
    state.gameActionNavigation = { type, event: true, key, index: 0, steps, selector: steps[0]?.selector || selector };
  }
  else if (type === "power") state.gameActionNavigation = { type, event: true, key, stage: "start" };
  refreshActionNavigation();
}

function detectGameNavigationEvents(game, me) {
  if (!game || !me) return;
  const matchKey = Number(game.startedAt || game.liveStartedAt || 0);
  if (matchKey && state.gameTaskbarMatchKey !== matchKey) {
    state.gameTaskbarMatchKey = matchKey;
    state.gameTaskbarRecommendation = "";
    state.gameTaskbarQuestEnabled = true;
    state.gameTaskbarRecommendationUntil = 0;
    state.gameTaskbarRecommendationPool = [];
    state.gameTaskbarCompletedRecommendations = [];
    state.gameActionNavigation = null;
    state.lastSystemGuideEventId = "";
    state.lastObservedPowerActive = null;
    state.lastObservedPowerTaskKey = "";
    state.lastObservedVoteGuideKey = "";
  }
  const notice = latestGameSystemNotice(game);
  if (notice && notice.id !== state.lastSystemGuideEventId) {
    state.lastSystemGuideEventId = notice.id;
    const text = notice.text;
    if (text.includes("\uC554\uC0B4") || text.includes("\uC0AC\uB9DD")) setEventNavigation("assassination", notice.id);
    else if (text.includes("\uC804\uB825") && (text.includes("\uD574\uD0B9") || text.includes("\uC815\uC804"))) setEventNavigation("power", notice.id);
  }
  const powerTask = activeHackTask(game);
  const powerTaskKey = powerTask ? `${powerTask.actorId || "mafia"}:${powerTask.completesAt || "pending"}` : "";
  if (powerTaskKey && powerTaskKey !== state.lastObservedPowerTaskKey) setEventNavigation("power", `${matchKey}:power-task:${powerTaskKey}`);
  if (!powerTaskKey && !game.world?.facilities?.power?.active) state.lastObservedPowerTaskKey = "";
  else if (powerTaskKey) state.lastObservedPowerTaskKey = powerTaskKey;
  const powerActive = Boolean(game.world?.facilities?.power?.active);
  if (state.lastObservedPowerActive === null) {
    state.lastObservedPowerActive = powerActive;
    if (powerActive) setEventNavigation("power", `${matchKey}:power-active`);
  }
  else if (!state.lastObservedPowerActive && powerActive && !state.lastObservedPowerTaskKey) setEventNavigation("power", `${matchKey}:power:${Date.now()}`);
  state.lastObservedPowerActive = powerActive;
  const vote = game.voteState;
  const voteStatus = vote?.status;
  const voteKey = voteStatus === "active" && me.alive && !ballotDone(vote.ballots?.get?.(me.id))
    ? `${vote.id || vote.startedAt || voteStatus}:active`
    : "";
  if (!voteKey && state.gameActionNavigation?.type === "vote") state.gameActionNavigation = null;
  if (voteKey && voteKey !== state.lastObservedVoteGuideKey) {
    state.lastObservedVoteGuideKey = voteKey;
    setEventNavigation("vote", voteKey);
  }
}

function refreshActionNavigation() {
  document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => element.classList.remove("event-navigation-target", "recommended-navigation-target"));
  const notice = $("gameTaskbarNotice");
  const navigation = state.gameActionNavigation;
  if (!navigation) return;
  let selector = navigation.selector;
  if (navigation.type === "assassination") selector = navigation.steps[navigation.index]?.selector || navigation.steps[navigation.index] || "";
  if (navigation.type === "recommendation") {
    const step = navigation.steps[navigation.index];
    selector = step?.selector || "";
    if (step?.app) {
      const gate = gameQuestAppStep(step.app, selector, step.title, step.hint)[0];
      if (gate) selector = gate.selector;
    }
  }
  if (navigation.type === "vote") selector = navigation.steps[navigation.index]?.selector || "";
  if (navigation.type === "power") {
    if (currentPlayer()?.role !== "citizen" || !currentPlayer()?.alive) {
      state.gameActionNavigation = null;
      notice?.classList.remove("event-navigation-target");
      return;
    }
    const repairButton = document.querySelector(actionSelector("power-repair"));
    if (repairButton) {
      navigation.stage = "repair";
      selector = actionSelector("power-repair");
    } else if (state.game?.world?.transit?.direction === "route") {
      navigation.stage = "await";
      selector = "#gangnamMap .map-vehicle-marker";
    } else {
      const openStep = gameQuestAppStep("map")[0];
      navigation.stage = openStep ? "start" : "pin";
      selector = openStep ? openStep.selector : state.selectedMapTransitDestination ? "#confirmMapTransit" : "#gangnamMap .map-facility-marker[data-facility-id='power']";
    }
  }
  // 할 일을 바로 하는 단추가 있으면 그 단추 하나만 빛나게 한다.
  if (state.quickActionsOpen && document.querySelector("#gameQuickActionButtons .is-task")) selector = "#gameQuickActionButtons .is-task";
  navigation.selector = selector;
  if (!selector) return;
  if (selector.includes("gameQuickActionButtons") && !state.quickActionsOpen) setQuickActionsOpen(true);
  let target = null;
  try { target = document.querySelector(selector); } catch { target = null; }
  if (!target && navigation.type === "recommendation") {
    const fallback = navigation.steps[navigation.index]?.fallbackSelector;
    if (fallback) {
      try { target = document.querySelector(fallback); } catch { target = null; }
    }
  }
  // The central task card is the sole action guide. Do not paint a second navigation outline over ordinary game controls.
}

function advanceActionNavigationFromClick(target) {
  const navigation = state.gameActionNavigation;
  if (!navigation || !target?.closest || !navigation.selector) return;
  let matched = false;
  try { matched = Boolean(target.closest(navigation.selector)); } catch { matched = false; }
  if (!matched) return;
  if (navigation.type === "recommendation") {
    const step = navigation.steps[navigation.index];
    if (!step || step.waitFor || step.waitForPuzzle || step.waitForPrayer || step.waitForInput) return;
    if (step.app && gameQuestAppStep(step.app, step.selector, step.title, step.hint).length) return;
    const expectedNavigation = navigation;
    const expectedIndex = navigation.index;
    setTimeout(() => {
      if (state.gameActionNavigation !== expectedNavigation || expectedNavigation.index !== expectedIndex) return;
      advanceGameRecommendationStep(expectedNavigation);
      renderGameTaskbarNotice(state.game, currentPlayer());
    }, 0);
    return;
  }
  if (navigation.type === "vote") {
    const step = navigation.steps[navigation.index];
    if (step?.waitForBallot) return;
    navigation.index += 1;
    if (navigation.index >= navigation.steps.length) state.gameActionNavigation = null;
  } else if (navigation.type === "assassination") {
    navigation.index += 1;
    if (navigation.index >= navigation.steps.length) state.gameActionNavigation = null;
  } else if (navigation.type === "power") {
    if (navigation.stage === "repair") state.gameActionNavigation = null;
  } else {
    if (navigation.type === "recommendation") completeGameRecommendation(navigation.label);
    state.gameActionNavigation = null;
  }
  setTimeout(() => {
    renderGameTaskbarNotice(state.game, currentPlayer());
    refreshActionNavigation();
  }, 0);
}

function renderGameControlModeToggle(game, me) {
  const toggle = $("gameControlModeToggle");
  const appName = $("phoneAppName");
  const available = Boolean(toggle && game && me && state.room?.online && state.room.autoAllowed !== false && !game.ended && !state.tutorialMode);
  toggle?.classList.toggle("hidden", !available);
  appName?.classList.toggle("hidden", available);
  if (!available) return;
  const beginner = (state.autoChoice?.mode || me.controlMode) !== "manual";
  toggle.classList.toggle("is-beginner", beginner);
  toggle.classList.toggle("is-manual", !beginner);
  toggle.setAttribute("aria-pressed", String(beginner));
  toggle.setAttribute("aria-label", `AUTO 모드 ${beginner ? "켜짐" : "꺼짐"}`);
  setMarkup(toggle, `<span class="mode-button-label">AUTO 모드</span><span class="mode-button-state ${beginner ? "is-on" : "is-off"}">${beginner ? "켜짐" : "꺼짐"}</span>`);
  toggle.title = beginner
    ? `켜짐 · 채팅을 제외한 게임 조작을 AI가 대신합니다. 현재: ${me.assistantStatus || "상황을 살피는 중"}`
    : "꺼짐 · 게임 조작을 직접 합니다. 누르면 AUTO 모드를 켭니다.";
}

function renderGameTaskbarNotice(game, me) {
  renderGameControlModeToggle(game, me);
  const notice = $("gameTaskbarNotice");
  if (!notice) return;
  if (!game || !me) {
    notice.classList.remove("is-beginner", "is-manual");
    notice.removeAttribute("aria-pressed");
    notice.textContent = "\uAC8C\uC784 \uC548\uB0B4\uB97C \uD655\uC778\uD558\uB824\uBA74 \uB204\uB974\uC138\uC694";
    refreshActionNavigation();
    return;
  }
  if (state.tutorialMode) {
    notice.classList.remove("is-beginner", "is-manual");
    notice.removeAttribute("aria-pressed");
    notice.textContent = "튜토리얼 진행 중";
    state.gameActionNavigation = null;
    document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => element.classList.remove("event-navigation-target", "recommended-navigation-target"));
    refreshActionNavigation();
    renderGameQuestCard();
    return;
  }
  const assisted = me.controlMode !== "manual" && Boolean(state.room?.online) && !game.ended;
  if (!assisted) detectGameNavigationEvents(game, me);
  else {
    state.gameActionNavigation = null;
    document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => element.classList.remove("event-navigation-target", "recommended-navigation-target"));
  }
  const now = Date.now();
  const systemNotice = latestGameSystemNotice(game);
  const actions = recommendedGameActions(game, me);
  syncGameRecommendationPool(actions);
  updateGameRecommendationProgress(game, me);
  if (!state.gameActionNavigation?.event && !state.gameActionNavigation?.type && state.gameTaskbarRecommendation) {
    startGameRecommendation(state.gameTaskbarRecommendation);
  }
  let taskbarMessage = "";
  if (!state.onlineConnected && isOnlineRoom()) taskbarMessage = "연결이 끊겼습니다 · 다시 연결하는 중";
  else if (state.gameActionNavigation?.event) taskbarMessage = `\uAE34\uAE09 \uD589\uB3D9 \u00B7 ${actionNavigationLabel()}`;
  else if (state.gameActionNavigation?.type === "recommendation") {
    const step = state.gameActionNavigation.steps[state.gameActionNavigation.index];
    // 다음에 누를 버튼은 화면에서 빛나므로, 여기에는 무엇을 하려는지만 적는다.
    taskbarMessage = `할 일 · ${state.gameTaskbarRecommendation || step?.title}`;
  } else if (systemNotice && now - systemNotice.at < 90_000) taskbarMessage = `\uC54C\uB9BC \u00B7 ${systemNotice.text}`;
  else if (!state.gameTaskbarQuestEnabled) taskbarMessage = "할 일 안내 꺼짐";
  else taskbarMessage = "할 일 · " + (state.gameTaskbarRecommendation || "\uD604\uC7AC \uD560 \uC218 \uC788\uB294 \uD589\uB3D9\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.");
  notice.textContent = taskbarMessage;
  const taskLine = $("gameTaskLine"), taskText = taskbarMessage.replace(/^할 일 · /, "");
  if (taskLine && taskLine.dataset.line !== taskText) { taskLine.dataset.line = taskText; taskLine.textContent = taskText; }
  taskLine?.classList.toggle("hidden", !taskText);
  renderStoryGoal(game, me);
  const why = $("gameTaskWhy"), reason = taskText === state.gameTaskbarRecommendation ? taskReason(taskText) : "";
  if (why && why.textContent !== reason) why.textContent = reason;
  why?.classList.toggle("hidden", !reason);
  notice.title = assisted
    ? `AUTO 모드 켜짐 · ${taskbarMessage}`
    : taskbarMessage;
  refreshActionNavigation();
  renderGameQuestCard();
  if (state.gameActionPickerOpen) renderGameActionPicker();
}

function renderGame() {
  const game = state.game;
  const me = currentPlayer();
  if (!game || !me) return;
  const textInputs = captureTextInputState($("gameScreen"));
  if (game.ended) {
    closeGameActionPicker();
    state.gameActionNavigation = null;
    minimizePhoneAppWindows();
    $("gameQuestCard")?.classList.add("hidden");
    document.querySelectorAll(".event-navigation-target, .recommended-navigation-target").forEach((element) => {
      element.classList.remove("event-navigation-target", "recommended-navigation-target");
    });
  }
  updateProfileUI();
  const mafia = me.role === "mafia";
  showGamePhase(game, me);
  const jobName = jobLabel(me.jobId);
  $("phoneRoleBadge").textContent = `${mafia ? "마피아" : "시민"} · ${jobName}`;
  $("phoneRoleBadge").classList.toggle("role-mafia", mafia);
  $("phoneRoleBadge").classList.toggle("role-citizen", !mafia);
  fitRoleBadge(`${mafia}${jobName}`);
  JOB_ART.paint?.($("phoneJobPicture"), me.jobId);
  $("gameRoomCode").textContent = state.room?.id || "B-0000";
  $("gameTimer").textContent = formatTimer(game.seconds);
  $("gameQuestTime").textContent = formatTimer(game.seconds);
  $("gameFooterMessage").textContent = game.ended ? "게임 종료" : "남은 시간 " + formatTimer(game.seconds);
  renderGameTaskbarNotice(game, me);
  updateRelevantAppIcons();
  renderLiveChatApp();
  if (appWindowIsOpen("map")) renderMapApp();
  if (appWindowIsOpen("social")) renderSocialApp();
  if (appWindowIsOpen("subscriptions")) renderSubscriptionsApp();
  renderFacilityUpgrades(game);
  renderVoteApp();
  renderPlayersApp();
  renderBlockList();
  syncFacilityAppShortcuts();
  syncFacilityPuzzleProgress(game);
  renderGameActionPanel();
  refreshActionNavigation();
  restoreTextInputState($("gameScreen"), textInputs);
  MUSIC.follow();
}

function stopChurchPrayerHold(sendRelease = true, resetPosition = true) {
  const wasHolding = state.prayerLocalHolding;
  if (state.prayerHeartbeatId !== null) clearInterval(state.prayerHeartbeatId);
  if (state.prayerUiTickerId !== null) clearInterval(state.prayerUiTickerId);
  state.prayerHeartbeatId = null;
  state.prayerUiTickerId = null;
  state.prayerLocalHolding = false;
  state.prayerLocalHeldAt = 0;
  const hand = $("churchPrayerHand");
  const fill = $("churchPrayerProgressFill");
  const timer = $("churchPrayerTimer");
  if (hand && resetPosition) {
    hand.style.left = "50%";
    hand.style.top = "78%";
  }
  if (fill) fill.style.width = "0%";
  if (timer) timer.textContent = "십자가를 끌어 올려 유지하면 시작됩니다.";
  if (wasHolding && sendRelease && state.game && !state.game.ended) {
    onlineGameAction("church.prayer.hold", { holding: false, byUser: state.prayerByUser });
  }
}

function startChurchPrayerHold() {
  if (state.prayerLocalHolding || !state.game || state.game.ended) return;
  state.prayerLocalHolding = true;
  state.prayerLocalHeldAt = Date.now();
  onlineGameAction("church.prayer.hold", { holding: true, byUser: state.prayerByUser });
  state.prayerHeartbeatId = setInterval(() => {
    if (!state.prayerLocalHolding) return;
    onlineGameAction("church.prayer.hold", { holding: true, byUser: state.prayerByUser });
  }, 4_000);
  state.prayerUiTickerId = setInterval(() => {
    if (!state.prayerLocalHolding || !state.prayerUiOpen) { stopChurchPrayerHold(); return; }
    const tickNow = Date.now();
    const elapsed = tickNow - state.prayerLocalHeldAt;
    const period = 30_000;
    const progress = (elapsed % period) / period;
    const fill = $("churchPrayerProgressFill");
    const timer = $("churchPrayerTimer");
    if (fill) fill.style.width = `${Math.round(progress * 100)}%`;
    if (timer) timer.textContent = `유지 중 · 다음 주기까지 ${formatTimer(Math.ceil((period - (elapsed % period)) / 1000))}`;
  }, 150);
}

const QUICK_ACTION_ICONS = {
  bus: '<svg viewBox="0 0 24 24"><path d="M5 3h14a2 2 0 0 1 2 2v12h-2v3h-3v-3H8v3H5v-3H3V5a2 2 0 0 1 2-2zm0 3v5h14V6H5zm1.500 7a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm11 0a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z"/></svg>',
  vote: '<svg viewBox="0 0 24 24"><path d="M9 2h6l1 7h-2.200l-.500-4.800h-2.600L10.200 9H8zM3 11h18v11H3zm4 3v2h10v-2z"/></svg>',
  sns: '<svg viewBox="0 0 24 24"><path d="M3 4h18v13H9l-5 4v-4H3zm4 4v2h10V8zm0 4v2h7v-2z"/></svg>',
  coin: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 2v1.6c-1.8.3-3 1.4-3 2.9 0 3.6 5.6 2.2 5.6 3.9 0 .7-.7 1.1-1.7 1.1-1.1 0-2-.4-2.7-1l-1 1.6c.7.6 1.7 1 2.8 1.2V19h2v-1.7c1.9-.3 3-1.5 3-3 0-3.7-5.6-2.3-5.6-3.9 0-.6.6-1 1.6-1 .9 0 1.6.3 2.3.8l.9-1.6a5 5 0 0 0-2.2-1V6z"/></svg>',
  rocket: '<svg viewBox="0 0 24 24"><path d="M12 1c4 3 5.500 7 5 12l3 3v5l-4-2H8l-4 2v-5l3-3C6.500 8 8 4 12 1zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 20h4l-2 3z"/></svg>',
  live: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.500"/><path d="m6.300 6.300 1.500 1.500a6 6 0 0 0 0 8.400l-1.500 1.500a8 8 0 0 1 0-11.400zm11.400 0a8 8 0 0 1 0 11.400l-1.500-1.500a6 6 0 0 0 0-8.400zM3.500 3.500 5 5a10 10 0 0 0 0 14l-1.500 1.500a12 12 0 0 1 0-17zm17 0a12 12 0 0 1 0 17L19 19a10 10 0 0 0 0-14z"/></svg>',
  restroom: '<svg viewBox="0 0 24 24"><path d="M5 3h6v7H5z"/><path d="M5 10h15v2c0 3.4-2.3 5.5-6 6v3H9v-3c-2-.8-4-2.8-4-6z"/></svg>',
  power: '<svg viewBox="0 0 24 24"><path d="M13.4 2 5 13h5l-.8 9L19 10h-5.1z"/></svg>',
  water: '<svg viewBox="0 0 24 24"><path d="M12 2C9.2 6.5 5 10.3 5 15a7 7 0 0 0 14 0c0-4.7-4.2-8.5-7-13z"/></svg>',
  bus: '<svg viewBox="0 0 24 24"><path d="M5 3h14a2 2 0 0 1 2 2v13h-2v3h-3v-3H8v3H5v-3H3V5a2 2 0 0 1 2-2zm0 3v6h14V6zm1 9v2h3v-2zm9 0v2h3v-2z"/></svg>',
  teleport: '<svg viewBox="0 0 24 24"><path d="M3 4h7v2H5v12h5v2H3zm11 0h7v16h-7v-2h5V6h-5zm-3 4 5 4-5 4v-3H8v-2h3z"/></svg>',
  players: '<svg viewBox="0 0 24 24"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm7-1a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20v-2c0-3 3-5 7-5s7 2 7 5v2zm14-6c3 0 6 1.5 6 4v2h-4v-2c0-1.7-.7-3-2-4z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M3 4h18v13H9l-6 4zm3 4v2h12V8zm0 4v2h8v-2z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M10 3a7 7 0 1 0 4.5 12.4L20 21l1-1-5.5-5.5A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/></svg>',
  vote: '<svg viewBox="0 0 24 24"><path d="M4 3h16v18H4zm3 3v2h10V6zm0 5v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2zm-8 4v2h2v-2zm4 0v2h2v-2zm4 0v2h2v-2z"/></svg>',
  impersonate: '<svg viewBox="0 0 24 24"><path d="M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM3 21v-2c0-4 4-6 9-6s9 2 9 6v2zm9-6c-3.8 0-7 1.3-7 4h14c0-2.7-3.2-4-7-4z"/></svg>',
  kill: '<svg viewBox="0 0 24 24"><path d="M21 2 9.500 12.200l2.300 2.300L22 3zM8.200 11.600l4.200 4.200-1.400 1.400-1.500-1.500L5 20.200 6 21.200 4.600 22.600 1.400 19.400 2.800 18l1 1 4.500-4.500-1.500-1.500z"/></svg>',
  wrench: '<svg viewBox="0 0 24 24"><path d="M21 5.5a7 7 0 0 1-9.7 6.5l-6.8 6.8a2 2 0 0 1-2.8-2.8l6.8-6.8A7 7 0 0 1 17 2l-4 4 1 3 3 1 4-4z"/><circle cx="5" cy="18" r="1.4"/></svg>',
  soup: '<svg viewBox="0 0 24 24"><path d="M3 11h18v2a7 7 0 0 1-7 7h-4a7 7 0 0 1-7-7zm2 0a7 7 0 0 1 14 0zM7 3h2v5H7zm5-1h2v6h-2zm5 2h2v4h-2z"/><path d="M5 21h14v2H5z"/></svg>',
  church: '<svg viewBox="0 0 24 24"><path d="M10 2h4v4h4v2h-4v2l7 4v8h-6v-5h-6v5H3v-8l7-4V8H6V6h4zm-4 13v5h3v-5zm9 0v5h3v-5z"/></svg>',
  heal: '<svg viewBox="0 0 24 24"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg>',
  bomb: '<svg viewBox="0 0 24 24"><circle cx="10" cy="14.5" r="7.5"/><path d="m14.5 7.5 3-3 2 2-3 3zM19 2h2v3h-2zm1 4h3v2h-3z"/></svg>',
  hide: '<svg viewBox="0 0 24 24"><path d="M12 5C6 5 2 12 2 12s1.3 2.3 3.5 4.3L16.3 5.9A9 9 0 0 0 12 5zm6.7 2.5L8.1 18.1A10 10 0 0 0 12 19c6 0 10-7 10-7a17 17 0 0 0-3.3-4.5z"/><path d="M3 20.5 20.5 3 22 4.5 4.5 22z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z"/></svg>',
  board: '<svg viewBox="0 0 24 24"><path d="M8 3h2v5h4V3h2v5h5v2h-5v4h5v2h-5v5h-2v-5h-4v5H8v-5H3v-2h5v-4H3V8h5zm2 7v4h4v-4z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M3 3h8v8H3zm10 10h8v8h-8zM14 4h5v4h2.5L18 12l-3.5-4H17V6h-3zM10 20H5v-4H2.5L6 12l3.5 4H7v2h3z"/></svg>',
  fist: '<svg viewBox="0 0 24 24"><path d="M5 7h3v4h1V5h3v6h1V5h3v6h1V7h3v8c0 3-2 5-4 6H9c-3-1-4-3-4-6z"/></svg>',
  aim: '<svg viewBox="0 0 24 24"><path d="M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z"/></svg>',
  leaf: '<svg viewBox="0 0 24 24"><path d="M21 3C9 3 4 8 4 14c0 1.5.3 2.8.9 4L3 21h2.6l1.3-1.7C14 21 21 16 21 3zM7.5 16C9 11.5 12.5 9 16 7.5 13 10 10 12.5 9 16.5z"/></svg>',
};
// 지금 할 일을 단추 하나로 바로 한다. 지도에서 핀을 찾아 고르거나 어느 앱을 열지 생각하지 않아도 된다.
function taskShortcut(game, me) {
  if (state.tutorialMode || !me.alive || game.phase !== "live" || me.controlMode !== "manual") return null;
  const navigation = state.gameActionNavigation, world = game.world || {};
  const task = navigation?.event ? { vote: "투표하세요.", power: "전력 시설로 이동해 복구하세요.", assassination: "새 SNS 제보를 확인하세요." }[navigation.type] || "" : state.gameTaskbarRecommendation || "";
  const open = (view, title, icon) => appWindowIsOpen(view) ? null : { key: "task-open", title, detail: "", icon, target: view };
  if (task === "투표하세요.") return open("vote", "투표하기", "vote");
  if (task.includes("투표 제안")) return open("vote", "제안 보기", "vote");
  if (task.includes("SNS 제보")) return open("social", "제보 보기", "sns");
  if (!task.includes("이동") || task.includes("순간이동") || world.transit?.direction === "route" || secondsUntil(world.frozenClientUntil) || transitPauseSeconds(game)) return null;
  const from = world.position || { x: 0, y: 0 }, away = (place) => Math.hypot(Number(place.x) - Number(from.x), Number(place.y) - Number(from.y));
  const places = task.includes("전력") ? [world.facilities?.power] : task.includes("상수도") ? [world.facilities?.water] : task.includes("화장실") ? world.restrooms || [] : [];
  const place = places.filter((item) => Number.isFinite(Number(item?.x))).sort((one, two) => away(one) - away(two))[0];
  if (!place || away(place) <= 10) return null;
  return { key: "task-go", title: "바로 출발", detail: `버스로 ${formatTimer(Math.ceil(away(place) / 1000 * currentTransitStepMs(game, me) / 1000))}`, icon: "bus", target: `${Number(place.x)},${Number(place.y)},${task.includes("화장실") ? "화장실" : place.name || ""}` };
}

// 지금 암살할 수 있는 거리의 시민 가운데 가장 가까운 사람. 배우기에서는 참가자 창에서 고르는 법을 배우므로 없다.
function nearestVictim(game, me) {
  if (state.tutorialMode || me?.role !== "mafia" || !me.alive || game.ended) return null;
  const spots = new Map((game.nearbyCoordinates || game.mafiaCoordinates || []).map((player) => [player.id, player]));
  return (game.assassinationTargets || []).filter((target) => { const spot = spots.get(target.id); return spot && (spot.reachable || Number(spot.distance) <= 20) && game.players.some((player) => player.id === target.id && player.alive); })
    .sort((one, two) => spots.get(one.id).distance - spots.get(two.id).distance)[0] || null;
}

function renderGameActionPanel() {
  const game = state.game;
  const me = currentPlayer();
  const panel = $("gameActionPanel");
  if (!panel) return;
  const hidden = !game || !me || game.ended || !state.quickActionsOpen;
  panel.classList.toggle("hidden", hidden);
  panel.setAttribute("aria-hidden", String(hidden));
  renderAppWindowTaskbar();
  renderSkillButton(game, me);
  renderTicTacToe(game);
  if (!game || !me || game.ended) {
    $("churchPrayerGame")?.classList.add("hidden");
    if (state.prayerLocalHolding) stopChurchPrayerHold();
    return;
  }
  syncFacilityAppShortcuts();
  syncFacilityPuzzleProgress(game);
  renderRecentIncidents(game, me);
  const remaining = (deadline) => Math.max(0, Math.ceil((Number(deadline || 0) - Date.now()) / 1000));
  const clocks = [];
  const transit = game.world?.transit;
  const frozenSeconds = remaining(game.world?.frozenClientUntil);
  const hiddenSeconds = remaining(game.world?.hiddenClientUntil);
  const buildingsOffSeconds = remaining(game.world?.buildingsOffClientUntil);
  const stationSeconds = remaining(game.stationClientUntil);
  if (stationSeconds) clocks.push(["우주정거장", formatTimer(stationSeconds)]);
  else if (frozenSeconds) clocks.push(["움직일 수 없음", formatTimer(frozenSeconds)]);
  if (hiddenSeconds && !stationSeconds) clocks.push(["숨어 있는 시간", formatTimer(hiddenSeconds)]);
  if (buildingsOffSeconds) clocks.push(["모든 건물 멈춤", formatTimer(buildingsOffSeconds)]);
  // 비급을 이미 가지고 있어도 다음 비급이 언제 나타나는지 보인다.
  if (me.jobId === "stage_fighter" && remaining(game.nextMoveClientAt)) clocks.push(["다음 비급까지", formatTimer(remaining(game.nextMoveClientAt))]);
  if (me.role === "mafia") {
    const teleportSeconds = remaining(game.teleportClientReadyAt);
    const assassinationSeconds = remaining(game.assassinationClientReadyAt);
    clocks.push(["순간이동 쿨타임", teleportSeconds ? formatTimer(teleportSeconds) : "사용 가능"]);
    clocks.push(["암살 쿨타임", assassinationSeconds ? formatTimer(assassinationSeconds) : "사용 가능"]);
    if (game.myBloodRisk > 0) clocks.push(["묻은 혈흔", `${game.myBloodRisk}%`]);
  }
  if (transit?.direction === "route" && game.world?.clientTransitArrivalAt) {
    const pausedSeconds = transitPauseSeconds(game);
    if (pausedSeconds) clocks.push(["버스 운행 중단", formatTimer(pausedSeconds)]);
    else clocks.push(["버스 도착까지", formatTimer(remaining(game.world.clientTransitArrivalAt))]);
    if (transit.destination) clocks.push(["남은 거리", `${Math.round(Math.hypot(transit.destination.x - game.world.position.x, transit.destination.y - game.world.position.y))}m`]);
  } else if (transit) clocks.push(["버스", "탑승 중 · 목적지 미정"]);

  const quickButtons = [];
  const addButton = (key, title, detail, disabled = false, icon = "", target = "", main = false) => {
    if (buildingsOffSeconds && ["power-hack", "power-repair", "water-shut", "restroom-clean"].includes(key)) {
      disabled = true;
      detail = `모든 건물이 멈췄습니다 · ${formatTimer(buildingsOffSeconds)}`;
    }
    const iconMarkup = icon ? `<span class="quick-action-icon quick-action-icon-${icon}" aria-hidden="true">${QUICK_ACTION_ICONS[icon] || ""}</span>` : "";
    const targetAttribute = target ? ` data-game-quick-target="${esc(target)}"` : "";
    quickButtons.push(`<button type="button" class="game-quick-action ${icon ? "has-icon" : ""}${main ? " is-task" : ""}" data-game-quick-action="${key}"${targetAttribute} ${disabled ? "disabled" : ""}>${iconMarkup}<span class="game-quick-action-copy"><b>${title}</b><small>${detail}</small></span></button>`);
  };
  // 20m 안에 들어온 시민과 목격 행인은 참가자 창을 열지 않고 여기서 바로 암살한다. 배우기에서는 참가자 창에서 고르는 법을 배우므로 두지 않는다.
  const victim = nearestVictim(game, me), waitSeconds = remaining(game.assassinationClientReadyAt);
  const witness = me.role === "mafia" && me.alive && !state.tutorialMode ? (game.mafiaBystanders || [])[0] : null; // 서버가 20m 안의 목격자만 가까운 차례로 보낸다.
  const canKill = Boolean((victim && !waitSeconds) || witness);
  if (victim && !waitSeconds) addButton("kill-player", "암살하기", esc(victim.nickname), false, "kill", victim.id, true);
  if (witness) addButton("kill-bystander", "행인 암살하기", witness.kind === "blood" ? "혈흔 목격 행인" : "암살 목격 행인", false, "kill", witness.id, !victim || waitSeconds > 0);
  const killKey = canKill ? `${waitSeconds ? "" : victim?.id || ""}/${witness?.id || ""}` : "";
  // 기회는 금방 지나간다. 암살할 수 있는 동안에는 다른 할 일을 접어 단추가 맨 위에 보이게 한다.
  panel.classList.toggle("has-kill", canKill);
  const shortcut = canKill ? null : taskShortcut(game, me);
  if (shortcut) addButton(shortcut.key, shortcut.title, shortcut.detail, false, shortcut.icon, shortcut.target, true);
  if (victim && waitSeconds) addButton("kill-player", "암살하기", `쿨타임 ${formatTimer(waitSeconds)}`, true, "kill", victim.id);
  if (me.role === "mafia") {
    const nearbyWitnessCount = (game.mafiaBystanders || []).length;
    addButton("players", nearbyWitnessCount && !witness ? `목격 행인 ${nearbyWitnessCount}명 확인` : "참가자 확인", victim || witness ? "" : "순간이동과 암살은 여기서", !me.alive, "players");
    const witnessHeading = $("mafiaTargetPanelHeading");
    if (witnessHeading) witnessHeading.textContent = `근처 목격 행인 ${nearbyWitnessCount}명`;
  } else {
    // 사건이 나면 카드의 이름을 누르면 되므로 같은 일을 하는 단추를 두지 않는다.
    if (!freshIncidents(game).length && !shortcut) addButton("players", "참가자 확인", "", !me.alive, "players");
  }
  const position = game.world?.position || { x: 0, y: 0 };
  const distanceToFacility = (facility) => facility ? Math.hypot(position.x - Number(facility.x), position.y - Number(facility.y)) : Infinity;
  const facilities = game.world?.facilities || {};
  const powerFacility = facilities.power;
  const waterFacility = facilities.water;
  const facilityTask = ownFacilityTask(game);
  const hackTask = activeHackTask(game);
  const powerDistance = distanceToFacility(powerFacility);
  const waterDistance = distanceToFacility(waterFacility);
  const nearPower = powerDistance <= 10;
  const nearWater = waterDistance <= 10;
  const powerCooldown = remaining(game.world?.facilityClientTimes?.powerReadyAt);
  const waterCooldown = remaining(game.world?.facilityClientTimes?.waterReadyAt);
  const taskSeconds = (task) => remaining(task?.clientCompletesAt || task?.completesAt);
  const facilityTaskSeconds = taskSeconds(facilityTask);
  const hackSeconds = taskSeconds(hackTask);
  const facilityTaskLabel = facilityTask?.action === "restroom.clean" ? "혈흔 씻기 작업"
    : facilityTask?.action === "garage.tire" ? "타이어 교체 작업"
      : facilityTask?.action === "restaurant.soup" ? "순두부 먹기 작업"
    : facilityTask?.action === "power.repair" ? "전력 복구 작업"
      : facilityTask?.action === "water.shut" ? "상수도 차단 작업" : "시설 작업";
  if (facilityTask) clocks.push([facilityTaskLabel, formatTimer(facilityTaskSeconds), facilityTask.action]);
  if (hackTask) clocks.push(["전력 해킹 작업", formatTimer(hackSeconds), hackTask.action]);
  if (me.alive && game.coins > 0) addButton("coin-use", "코인 쓰기", state.jobPick?.coin ? "고르는 중 · 다시 누르면 취소" : `코인 ${game.coins}개 · 시설 한 곳을 크게 키웁니다`, false, "coin");
  const isPowerWorker = me.jobId === "power_worker";
  if (me.alive && me.role === "mafia" && !isPowerWorker && nearPower && !powerFacility?.active) {
    const powerBusy = hackTask || facilityTask || powerCooldown > 0;
    const detail = powerBusy
      ? hackTask ? `전력 해킹 중 · ${formatTimer(hackSeconds)} 남음`
        : facilityTask ? `하던 작업부터 마치세요 · ${formatTimer(facilityTaskSeconds)} 남음` : `쿨타임 ${formatTimer(powerCooldown)}`
      : "정전으로 시민의 지도를 가립니다";
    addButton("power-hack", "전력 해킹", detail, Boolean(powerBusy), "power");
  } else if (me.alive && me.role === "mafia" && !isPowerWorker && nearPower && powerFacility?.active) {
    addButton("power-status", "전력 관리소", "정전이 진행 중입니다", true, "power");
  }
  if (me.alive && me.role === "citizen" && nearWater && !waterFacility?.active) {
    const waterBusy = facilityTask || waterCooldown > 0;
    const ownWaterTask = facilityTask?.action === "water.shut";
    const detail = ownWaterTask ? `차단 작업 중 · ${formatTimer(facilityTaskSeconds)} 남음`
      : waterBusy ? facilityTask ? `하던 작업부터 마치세요 · ${formatTimer(facilityTaskSeconds)} 남음` : `쿨타임 ${formatTimer(waterCooldown)}`
      : "마피아가 혈흔을 씻지 못하게 합니다";
    addButton("water-shut", ownWaterTask ? "상수도 차단 중" : "상수도 차단", detail, Boolean(waterBusy), "water");
  } else if (me.alive && me.role === "citizen" && nearWater && waterFacility?.active) {
    addButton("water-status", "상수도 관리소", "공급 차단이 진행 중입니다", true, "water");
  }
  if (me.alive && me.role === "citizen" && me.jobId !== "power_worker" && nearPower && powerFacility?.active) {
    const ownRepairTask = facilityTask?.action === "power.repair";
    const repairBusy = Boolean(facilityTask);
    const detail = ownRepairTask ? `복구 작업 중 · ${formatTimer(facilityTaskSeconds)} 남음`
      : repairBusy ? `하던 작업부터 마치세요 · ${formatTimer(facilityTaskSeconds)} 남음`
        : "정전을 끝냅니다";
    addButton("power-repair", ownRepairTask ? "전력 복구 중" : repairBusy ? "전력 복구 대기" : "전력 복구", detail, repairBusy, "power");
  }
  if (me.alive && me.role === "mafia" && game.myBloodRisk > 0) {
    const restroom = (game.world?.restrooms || []).find((item) => Number(item.distance) <= 10);
    if (restroom) {
      const cleanBusy = Boolean(waterFacility?.active || facilityTask);
      const ownCleanTask = facilityTask?.action === "restroom.clean";
      const detail = waterFacility?.active ? "수도 복구 후 혈흔 씻기 가능"
        : ownCleanTask ? `혈흔 씻는 중 · ${formatTimer(facilityTaskSeconds)} 남음`
          : facilityTask ? `하던 작업부터 마치세요 · ${formatTimer(facilityTaskSeconds)} 남음`
            : "피가 많이 묻을수록 오래 걸립니다";
      addButton("restroom-clean", ownCleanTask ? "혈흔 씻는 중" : "혈흔 씻기", detail, cleanBusy, "restroom", restroom.id);
    }
  }
  const churchEligible = facilityAppAvailable("church") && appWindowIsOpen("church");
  const prayerGame = $("churchPrayerGame");
  if (prayerGame) prayerGame.classList.toggle("hidden", !churchEligible);
  if (!churchEligible && state.prayerLocalHolding) stopChurchPrayerHold();
  if (!me.alive) clocks.length = quickButtons.length = 0;
  setMarkup($("gameActionClocks"), clocks.map(([label, value, key]) => `<div class="game-action-clock"${key ? ` data-action-clock="${esc(key)}"` : ""}><span>${label}</span><b>${value}</b></div>`).join(""));
  // 단추가 막 나타난 순간에 누르려던 다른 단추 대신 눌리지 않게, 나타난 때를 적어 둔다.
  if (state.killShown?.key !== killKey) state.killShown = { key: killKey, at: Date.now() };
  setMarkup($("gameQuickActionButtons"), quickButtons.join(""));
  const hint = document.querySelector(".game-action-hint");
  if (hint) hint.textContent = me.alive || state.room?.story ? "" : "탈락했습니다. 지도와 채팅을 보며 관전할 수 있습니다.";
  renderGameQuestCard();
}

function captureTextInputState(root) {
  if (!root) return [];
  return [...root.querySelectorAll("input, textarea")]
    .filter((field) => field.tagName === "TEXTAREA" || ["text", "search", "password"].includes(field.type))
    .map((field) => ({
    element: field,
    id: field.id,
    value: field.value,
    focused: field === document.activeElement,
    selectionStart: typeof field.selectionStart === "number" ? field.selectionStart : null,
    selectionEnd: typeof field.selectionEnd === "number" ? field.selectionEnd : null,
    selectionDirection: field.selectionDirection || "none",
    }));
}

function restoreTextInputState(root, savedInputs) {
  if (!root || !savedInputs?.length) return;
  for (const saved of savedInputs) {
    const field = saved.id ? document.getElementById(saved.id) : null;
    if (!field || !root.contains(field)) continue;
    if (field.value !== saved.value) field.value = saved.value;
    if (!saved.focused || field === saved.element || field.disabled || field.readOnly || !field.getClientRects().length) continue;
    field.focus({ preventScroll: true });
    if (saved.selectionStart !== null && typeof field.setSelectionRange === "function") {
      try { field.setSelectionRange(saved.selectionStart, saved.selectionEnd, saved.selectionDirection); } catch { /* some input types do not expose a selection */ }
    }
  }
}

function captureFeedViewport(feed) {
  const feedRect = feed.getBoundingClientRect();
  const visibleItem = [...feed.querySelectorAll("[data-feed-scroll-key]")].find((item) => {
    const rect = item.getBoundingClientRect();
    return rect.bottom > feedRect.top && rect.top < feedRect.bottom;
  });
  const visibleRect = visibleItem?.getBoundingClientRect();
  return {
    initialized: feed.dataset.scrollInitialized === "true",
    scrollTop: feed.scrollTop,
    atTop: feed.scrollTop <= 2,
    atBottom: feed.scrollHeight - feed.scrollTop - feed.clientHeight <= 2,
    anchorKey: visibleItem?.dataset.feedScrollKey || "",
    anchorOffset: visibleRect ? visibleRect.top - feedRect.top : 0,
  };
}

function restoreFeedViewport(feed, viewport, firstRenderPosition = "top", followEdge = "") {
  if (!viewport.initialized) {
    feed.scrollTop = firstRenderPosition === "bottom" ? feed.scrollHeight : 0;
    feed.dataset.scrollInitialized = "true";
    return;
  }
  if (followEdge === "top" && viewport.atTop) {
    feed.scrollTop = 0;
    return;
  }
  if (followEdge === "bottom" && viewport.atBottom) {
    feed.scrollTop = feed.scrollHeight;
    return;
  }
  const anchor = viewport.anchorKey
    ? [...feed.querySelectorAll("[data-feed-scroll-key]")].find((item) => item.dataset.feedScrollKey === viewport.anchorKey)
    : null;
  if (anchor) {
    const feedRect = feed.getBoundingClientRect();
    const nextRect = anchor.getBoundingClientRect();
    const nextAnchorAbsoluteTop = feed.scrollTop + nextRect.top - feedRect.top;
    feed.scrollTop = Math.max(0, nextAnchorAbsoluteTop - viewport.anchorOffset);
  } else {
    feed.scrollTop = Math.min(viewport.scrollTop, Math.max(0, feed.scrollHeight - feed.clientHeight));
  }
  feed.dataset.scrollInitialized = "true";
}

// 암살한 뒤 마피아의 첫 채팅은 정해진 글자 수로만 보낼 수 있다. 제한이 없으면 0이다.
function requiredChatLength(game = state.game, me = currentPlayer()) {
  if (me?.role !== "mafia" || !me.alive) return 0;
  return Number((game.ownedPersonas || []).find((persona) => persona.id === me.id)?.pendingLengths?.[0] || 0);
}
function updateChatLengthButton() {
  const required = requiredChatLength();
  const submit = $("gameChatForm").querySelector("button[type=submit]");
  const text = required ? `${messageLength($("gameChatInput").value.trim())} / ${required}자` : "보내기";
  if (submit.textContent !== text) submit.textContent = text;
}
// 채팅처럼 사람이 쓴 글은 번역하지 않는다. 봇의 말은 서버가 보는 사람의 언어로 보낸다. 튜토리얼의 대화는 사전으로 번역한다.
// 장소와 물건의 이름(data-talk)만 보는 사람의 세계에 맞춘다.
function writtenMark() { return state.tutorialMode ? " data-talk" : " data-raw data-talk"; }
// 보낼 글은 원래 이름으로 되돌린다. 글자 수가 정해진 말은 길이가 달라지면 그대로 보낸다.
function chatToSend(text, required = 0) {
  const plain = WORLD.plain(text).slice(0, 240);
  return required && messageLength(plain) !== required ? text : plain;
}
function renderLiveChatApp() {
  const game = state.game;
  const me = currentPlayer();
  if (!game || !me) return;
  const input = $("gameChatInput");
  const submit = $("gameChatForm").querySelector("button[type=submit]");
  $("chatApp").querySelector("[data-chat-report]").classList.toggle("hidden", !isOnlineRoom());
  const required = requiredChatLength(game, me);
  const spectatorChat = !me.alive && Boolean(me.spectating);
  input.disabled = game.ended || (!me.alive && !spectatorChat);
  submit.disabled = game.ended || (!me.alive && !spectatorChat);
  input.placeholder = spectatorChat ? "\uad00\uc804\uc790 \uc804\uc6a9 \ucc44\ud305" : required ? "\ub2e4\uc74c \uba54\uc2dc\uc9c0\uc5d0 \uacf5\ubc31 \ud3ec\ud568 " + required + "\uc790" : game.possessedBodyNickname ? `${game.possessedBodyNickname} 이름으로 말하기` : "\uba54\uc2dc\uc9c0 \uc785\ub825";
  updateChatLengthButton();
  const canPinChat = me.alive && me.jobId === "social_admin" && !game.ended;
  const pinForm = $("chatPinForm");
  pinForm.classList.toggle("hidden", !canPinChat);
  const pinned = game.pinnedChatMessage;
  const pinnedNotice = $("gameChatPinnedNotice");
  pinnedNotice.classList.toggle("hidden", !pinned?.text);
  setMarkup(pinnedNotice, pinned?.text
    ? `<b>상단 고정 · ${esc(pinned.nickname || "SNS 관리자")}</b><span${writtenMark()}>${esc(pinned.text)}</span>`
    : "");
  if (canPinChat) {
    $("chatPinStatus").textContent = pinned?.text ? "고정 메시지를 새 내용으로 바꿀 수 있습니다." : "원하는 안내를 입력해 전체 채팅 맨 위에 고정하세요.";
    $("chatPinInput").disabled = false;
    pinForm.querySelector("button[type=submit]").disabled = false;
  }
  const feed = $("gameChatFeed");
  const viewport = captureFeedViewport(feed);
  setMarkup(feed, (game.messages || []).map((message) => {
    const time = secondLabel(message.at);
    const scrollKey = String(message.id || `${message.at || 0}-${message.nickname || ""}-${message.text || ""}`);
    if (message.system) return '<div class="live-chat-system" data-feed-scroll-key="' + esc(scrollKey) + '"><time>' + time + "</time><b>" + esc(message.text) + "</b></div>";
    const own = Boolean(message.own);
    const name = nameMark(message.nickname, message.look);
    return '<article class="live-chat-message ' + (own ? "own-message" : message.life ? "is-life" : "") + '" data-feed-scroll-key="' + esc(scrollKey) + '">' +
      avatarMarkup(message.nickname, message.avatarUrl, "live-chat-avatar", message.frame, playerUiColor(message.authorId), message.look, message.side) +
      '<div class="live-chat-message-copy"><header><b>' + name + "</b><time>" + time + "</time></header><p" + writtenMark() + ">" + esc(message.text) + "</p></div></article>";
  }).join("") || '<div class="live-chat-empty">아직 대화가 없습니다.</div>');
  applyUiColors(feed);
  restoreFeedViewport(feed, viewport, "bottom", "bottom");
}
// 창이 정사각형이 아니면 긴 쪽은 그만큼 더 넓게 보인다. 확대했을 때 지도 밖의 빈 곳이 보이지 않게 맞춘다.
function normalizeMapCamera(camera = state.mapCamera, { width = 1, height = 1 } = {}) {
  const scale = Math.max(1, Math.min(5, Number(camera?.scale) || 1));
  const visibleSize = 600 / scale;
  const clampAxis = (value, ratio) => {
    const extra = Math.max(0, visibleSize * (ratio - 1) / 2);
    const max = 600 - visibleSize - extra;
    return extra > max ? (600 - visibleSize) / 2 : Math.max(extra, Math.min(max, Number(value) || 0));
  };
  return { scale, x: clampAxis(camera?.x, width / height), y: clampAxis(camera?.y, height / width) };
}
function applyMapCamera() {
  const svg = $("gangnamMap")?.querySelector(".gangnam-map-svg");
  if (!svg) return;
  const { width, height } = svg.getBoundingClientRect();
  state.mapCamera = normalizeMapCamera(state.mapCamera, width && height ? { width, height } : undefined);
  const { x, y, scale } = state.mapCamera;
  const visibleSize = 600 / scale;
  svg.setAttribute("viewBox", `${x} ${y} ${visibleSize} ${visibleSize}`);
  if (width && height) {
    svg.style.setProperty("--map-text", `${mapTextSize(scale, visibleSize / Math.min(width, height)).toFixed(1)}px`);
    svg.classList.toggle("is-far", scale < MAP_CLOSE);
    tidyMap(svg);
  }
}
/* 지도는 게임에 필요한 것만 크게 보여 준다.
   크게: 나, 지금 할 일이 있는 시설, 지금 보이는 사람, 최근 사건. 작게: 예전에 기록된 위치(이름은 지도를 키우거나 누르면 나온다).
   이름이 겹치면 덜 중요한 쪽을 옆으로 옮기고, 자리가 없으면 감춘다. */
const MAP_CLOSE = 1.8;
const MAP_MARKS = ".map-player-pin, .map-vehicle-marker, .map-facility-marker, .map-route-pin, .map-nearby-pin, .map-incident-pin, .map-herb-pin, .map-restroom-marker, .map-bystander-pin";
// 한글과 일본어 글자는 영어 글자보다 두 배쯤 넓다.
const mapNameWidth = (name) => Array.from(name).reduce((sum, letter) => sum + (letter > "\u2e80" ? 1 : .6), 0);
// 할 일 글에 나오는 시설 이름. 지도에서 가야 할 곳 하나만 노란 테와 이름으로 짚어 준다.
const TASK_PLACE = { power: "전력", water: "상수도", garage: "정비소", restaurant: "식당", church: "교회" };
function mapMarkRank(group) {
  const id = group.dataset.playerId, world = state.game?.world, me = currentPlayer(), chosen = state.selectedMapTransitDestination;
  const picked = chosen && Math.hypot(Number(group.dataset.mapPointX) - Number(chosen.x), Number(group.dataset.mapPointY) - Number(chosen.y)) < 1;
  const rank = (order, size, reach, extra = {}) => ({ order: picked ? Math.min(order, 1) : order, size, reach, picked, ...extra });
  if (group.matches(".map-own-pin")) return rank(0, 1.35, 9, { key: true });
  if (group.matches(".map-vehicle-marker")) return id === state.userId ? rank(0, 1.2, 15, { key: true, quiet: true }) : rank(4, 1, 15, { quiet: true });
  if (group.matches(".map-nearby-pin.is-mafia")) return rank(1, 1.25, 10, { key: true });
  if (group.matches(".map-incident-pin")) return rank(1, 1.15, 12, { key: true });
  if (group.matches(".map-facility-marker")) {
    const facility = world?.facilities?.[group.dataset.facilityId], name = String(facility?.name || "").replace(/^가상\s*/, "");
    const wanted = group.classList.contains("is-chosen") || group.classList.contains("recommended-navigation-target") || Boolean(state.gameTaskbarQuestEnabled && state.gameTaskbarRecommendation && (state.gameTaskbarRecommendation.includes(TASK_PLACE[facility?.id]) || (name && state.gameTaskbarRecommendation.includes(name)))) || (facility?.active && me?.alive);
    return wanted ? rank(2, 1.3, 16, { key: true, wanted: true }) : rank(4, 1, 16, { quiet: true });
  }
  if (group.matches(".map-player-pin")) {
    const player = (state.game?.nearbyCoordinates || state.game?.mafiaCoordinates || []).find((entry) => entry.id === id);
    if (knownMafiaIds(state.game).has(id)) return rank(1, 1.3, 9, { key: true });
    return player?.live === false ? rank(6, .85, 9, { old: true }) : rank(3, 1.2, 9);
  }
  if (group.matches(".map-restroom-marker")) return rank(5, .9, 13);
  return rank(3, 1.05, 10);
}
function tidyMap(svg) {
  const layer = svg.querySelector("#mapDynamicLayer"), text = parseFloat(svg.style.getPropertyValue("--map-text"));
  if (!layer?.firstChild || !text) return;
  const unit = Math.max(.4, Math.min(1.7, text / 17)), far = svg.classList.contains("is-far"), taken = [];
  const free = (box) => box[0] >= 4 && box[1] >= 4 && box[2] <= 596 && box[3] <= 596 && taken.every((other) => box[2] <= other[0] || box[0] >= other[2] || box[3] <= other[1] || box[1] >= other[3]);
  const marks = [...layer.querySelectorAll(MAP_MARKS)].map((group) => {
    let art = group.querySelector(":scope > .map-mark");
    if (!art) {
      art = document.createElementNS("http://www.w3.org/2000/svg", "g");
      art.setAttribute("class", "map-mark");
      art.append(...[...group.children].filter((child) => child.tagName !== "title" && !(child.tagName === "text" && !child.matches(".map-facility-symbol"))));
      group.prepend(art);
    }
    const x = Math.max(0, Math.min(600, Number(group.dataset.mapPointX) / 10)), y = Math.max(0, Math.min(600, Number(group.dataset.mapPointY) / 10));
    return { group, art, x, y, ...mapMarkRank(group) };
  }).sort((first, second) => first.order - second.order);
  for (const mark of marks) {
    const { group, art, x, y } = mark, scale = mark.size * unit;
    art.style.transformOrigin = `${x}px ${y}px`;
    art.style.transform = `scale(${scale.toFixed(3)})`;
    group.classList.toggle("is-old", Boolean(mark.old));
    group.classList.toggle("is-wanted", Boolean(mark.wanted));
    mark.gap = mark.reach * scale;
    if (mark.order <= 4) taken.push([x - mark.gap * .8, y - mark.gap * .8, x + mark.gap * .8, y + mark.gap * .8]);
  }
  // 시설은 그림만으로 알 수 있으므로 이름은 지금 갈 곳이거나, 고르는 중이거나, 지도를 키웠을 때만 쓴다.
  const close = state.mapCamera.scale >= 1.6 || Boolean(svg.closest(".is-facility-picking"));
  for (const { group, x, y, gap, order, key, old, picked, quiet } of marks) {
    const name = group.querySelector(":scope > text");
    if (!name) continue;
    if ((group.matches(".map-own-pin") && name.textContent.includes("·")) || (group.matches(".map-vehicle-marker") && group.dataset.playerId === state.userId && name.textContent !== "나")) name.textContent = "나";
    const size = text * (key ? 1.1 : 1), wide = mapNameWidth(name.textContent) * size, tall = size * 1.1;
    name.style.setProperty("--name-scale", key ? 1.1 : 1);
    const spots = [
      ["start", x + gap + 3, y + size * .36, [x + gap + 3, y - tall / 2, x + gap + 3 + wide, y + tall / 2]],
      ["end", x - gap - 3, y + size * .36, [x - gap - 3 - wide, y - tall / 2, x - gap - 3, y + tall / 2]],
      ["middle", x, y + gap + size, [x - wide / 2, y + gap + 1, x + wide / 2, y + gap + 1 + tall]],
      ["middle", x, y - gap - size * .3, [x - wide / 2, y - gap - 1 - tall, x + wide / 2, y - gap - 1]],
    ];
    const inside = ([, , , box]) => box[0] >= 0 && box[1] >= 0 && box[2] <= 600 && box[3] <= 600;
    const spot = (old && far || quiet && !close) && !picked ? null : spots.find((entry) => free(entry[3])) || (order <= 2 || picked ? spots.find(inside) || spots[0] : null);
    name.classList.toggle("is-tucked", !spot);
    if (!spot) continue;
    name.setAttribute("text-anchor", spot[0]);
    name.setAttribute("x", spot[1].toFixed(1));
    name.setAttribute("y", spot[2].toFixed(1));
    taken.push(spot[3]);
  }
}
// 지도 글자는 창 크기가 달라도 화면에서 늘 읽을 수 있는 크기로 맞추고, 지도를 키우면 조금 더 커진다.
const smallScreen = () => window.innerWidth <= 760 || window.innerHeight < 480;
function mapTextSize(scale, unit) {
  return Math.min(smallScreen() ? 15 : 18, (smallScreen() ? 11 : 13) * Math.sqrt(scale)) * unit;
}
function setMapCamera(camera) {
  state.mapCamera = camera;
  applyMapCamera();
}
// 지도의 한 점(anchor)이 화면의 그 자리에 그대로 있게 키우거나 줄인다.
function zoomMapAt(scale, clientX, clientY, anchor) {
  const svg = $("gangnamMap")?.querySelector(".gangnam-map-svg");
  if (!svg) return;
  const point = anchor || mapPointFromClient(svg, clientX, clientY);
  setMapCamera({ ...state.mapCamera, scale });
  const moved = mapPointFromClient(svg, clientX, clientY);
  setMapCamera({ ...state.mapCamera, x: state.mapCamera.x + point.x - moved.x, y: state.mapCamera.y + point.y - moved.y });
}
function mapPointFromClient(svg, clientX, clientY) {
  const screenMatrix = svg?.getScreenCTM();
  if (!screenMatrix) return { x: 0, y: 0 };
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  return point.matrixTransform(screenMatrix.inverse());
}
// 화면에서 누른 자리를 실제 위치(m)로 바꾼다. 지도 밖이면 null.
function mapWorldPoint(event) {
  const matrix = $("mapDynamicLayer")?.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  return point.x < 0 || point.x > 600 || point.y < 0 || point.y > 600 ? null : { x: point.x * 10, y: point.y * 10 };
}
function nearestMapPin(event, radius, kind = "") {
  return [...$("gangnamMap").querySelectorAll(`[data-map-point-x][data-map-point-y]${kind} .map-destination-hit`)].map((circle) => {
    const bounds = circle.getBoundingClientRect();
    return { circle, distance: Math.hypot(event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2) };
  }).filter((item) => item.distance <= radius).sort((first, second) => first.distance - second.distance)[0]?.circle.closest("[data-map-point-x]") || null;
}
// 사람 이름은 누르는 곳이 아니다. 아이콘을 벗어난 이름 위를 눌렀는지 본다.
function onMapPlayerName(event) {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  if (under?.closest("[data-map-point-x]") && !under.matches(".map-destination-hit")) return false;
  return [...$("gangnamMap").querySelectorAll(".map-player-pin text, .map-vehicle-marker text, .map-route-pin text")].some((name) => {
    const bounds = name.getBoundingClientRect();
    return event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
  });
}
// 그림 한 장에 모아 둔 시설 그림의 차례
const WORLD_THINGS = ["power", "water", "garage", "restaurant", "church", "restroom", "passerby"];
// 시설 그림은 글꼴이나 그림 파일이 없어도 늘 보이도록 선으로 직접 그린다. 뜻이 바로 통하게 모든 스타일이 같은 그림을 쓴다.
const MAP_SIGNS = { power: "M27 4L11 27h10l-4 17 19-25H25z", water: "M24 5q14 18 14 26a14 13 0 0 1-28 0q0-8 14-26z", garage: "M31 6a10 10 0 0 0-9 14L7 35l6 6 15-15a10 10 0 0 0 13-12l-6 6-6-2-2-6 6-6q-1 0-2 0z", restaurant: "M5 22h38q0 14-11 18v3H16v-3Q5 36 5 22zM15 6h3v11h-3zM23 4h3v13h-3zM31 6h3v11h-3z", church: "M20 5h8v9h9v8h-9v21h-8V22h-9v-8h9z", restroom: "M24 6L4 24h6v18h11V30h6v12h11V24h6z" };
const mapSign = (id, x, y, size = 21) => `<path class="map-sign" d="${MAP_SIGNS[id] || MAP_SIGNS.church}" transform="translate(${Number(x) - size / 2} ${Number(y) - size / 2}) scale(${size / 48})"/>`;
const worldThing = (id, x, y, size = 34) => `<use class="map-world-thing" href="#world-${id}" x="${Number(x) - 17}" y="${Number(y) - 17}"${size === 34 ? "" : ` transform="translate(${x} ${y}) scale(${size / 34}) translate(${-x} ${-y})"`}/>`;
function mapDongLabels(world) {
  return (world.legalDongs || []).map((name, dongIndex) => {
    const cells = [];
    (world.dongGrid || []).forEach((row, rowIndex) => row.forEach((value, columnIndex) => {
      if (value === dongIndex) cells.push({ x: columnIndex * 50 + 25, y: rowIndex * 50 + 25 });
    }));
    if (!cells.length) return "";
    const center = cells.reduce((sum, cell) => ({ x: sum.x + cell.x / cells.length, y: sum.y + cell.y / cells.length }), { x: 0, y: 0 });
    return `<text class="map-dong-label" x="${center.x}" y="${center.y}">${esc(name)}</text>`;
  }).join("");
}
// 동네와 길만 있는 바탕 지도. 랭킹전에서 시작 위치를 고를 때도 쓴다.
function mapBaseMarkup(world, inside = "") {
  // 화면 스타일마다 다른 세계의 지도(바다와 섬, 던전의 방, 별자리 …). 칸과 동네의 자리는 같다.
  const style = uiStyle(), dongLabels = mapDongLabels(world);
  if (style !== "classic") {
    const kind = ["horror", "pirate", "dungeon"].includes(style) ? "webp" : "svg", art = `./assets/themes/${style}-`, things = WORLD_THINGS.map((id, index) => `<svg id="world-${id}" viewBox="${index * 48} 0 48 48" width="34" height="34"><image href="${art}things.svg" width="336" height="48"/></svg>`).join("");
    return `<defs>${things}</defs><rect width="600" height="600" class="map-land"/><image class="map-style-art" href="${art}map.${kind}" width="600" height="600" preserveAspectRatio="none"/><g class="map-safe-margin" transform="translate(0 12) scale(1 .96)"><image class="map-style-art" href="${art}map.${kind}" width="600" height="600" preserveAspectRatio="none"/>${dongLabels}${inside}</g>`;
  }
  const roads = [];
  for (let index = 1; index < 12; index += 1) {
    const position = index * 50;
    const roadColor = index % 3 === 0 ? "#707070" : "#a9a9a9";
    roads.push(`<path d="M${position} 0V600 M0 ${position}H600" stroke="${roadColor}" stroke-width="${index % 3 === 0 ? 4 : 2}" />`);
  }
  const dongGrid = world.dongGrid || [];
  const dongColors = ["#dbe4d4", "#e3dfcc", "#d7e2d8", "#e8ddca", "#d7dfeb", "#e5dfd0", "#d8e5df", "#e5d8d0", "#dce3d0", "#d8e0e7", "#e4dfd3", "#d5e0d8", "#e6e0ca", "#d8e3dc"];
  const dongTiles = dongGrid.flatMap((row, rowIndex) => row.map((dongIndex, columnIndex) =>
    `<rect class="map-dong-tile" x="${columnIndex * 50}" y="${rowIndex * 50}" width="50" height="50" fill="${dongColors[dongIndex] || "#e8e8d5"}" />`
  )).join("");
  return `<rect width="600" height="600" class="map-land"/><g class="map-safe-margin" transform="translate(0 12) scale(1 .96)">${dongTiles}<path d="M0 110H600 M0 310H600 M0 500H600 M110 0V600 M310 0V600 M500 0V600" class="map-main-roads"/>${roads.join("")}<path d="M40 40L560 560 M570 30L30 570" class="map-cross-streets"/>${dongLabels}${inside}</g>`;
}
function renderMapApp() {
  const game = state.game;
  if (!game?.world) return;
  // 핀을 누르고 있는 동안에는 다시 그리지 않는다. 누르던 핀이 새것으로 바뀌면 눌러도 아무 일이 없다.
  if (state.mapPress && Date.now() - state.mapPress.at < 1_000) { state.mapPress.redraw = true; return; }
  const world = game.world;
  const me = currentPlayer();
  const blackout = me?.role === "citizen" && Boolean(world.facilities?.power?.active);
  const coordinate = world.position || { x: 0, y: 0 };
  const point = (x, y) => `${Math.max(0, Math.min(600, Number(x) / 10))},${Math.max(0, Math.min(600, Number(y) / 10))}`;
  // 지도 오른쪽 끝에서는 이름이 잘리므로 핀 왼쪽에 쓴다.
  // 한글과 일본어 글자는 영어 글자보다 두 배쯤 넓다.
  const nameWidth = (name) => Array.from(WORLD.t(LANG.t(name))).reduce((sum, letter) => sum + (letter > "\u2e80" ? 1 : .6), 0);
  const labelSize = parseFloat($("gangnamMap").querySelector(".gangnam-map-svg")?.style.getPropertyValue("--map-text")) || 18;
  const labelX = (x, gap, name) => Number(x) + gap + nameWidth(name) * labelSize > 600 ? `text-anchor="end" x="${Number(x) - gap}"` : `x="${Number(x) + gap}"`;
  const selectedSubscriptionCells = Array.isArray(state.selectedSubscriptionCells) ? state.selectedSubscriptionCells : [];
  const mapCellHoverTargets = Array.from({ length: 144 }, (_, index) => {
    const cellX = index % 12;
    const cellY = Math.floor(index / 12);
    const selected = selectedSubscriptionCells.some((cell) => cell.x === cellX && cell.y === cellY);
    return `<rect class="map-cell-hover ${selected ? "selected" : ""}" data-subscription-grid-x="${cellX}" data-subscription-grid-y="${cellY}" x="${cellX * 50}" y="${cellY * 50}" width="50" height="50"/>`;
  }).join("");
  // 세계마다 다른 탈것과 사람 표시. 비어 있으면 원래 그림을 쓴다.
  const rideArt = WORLD.ride(), personArt = WORLD.person();
  const personShape = (x, y, kind, usual) => personArt ? `<path class="map-world-person is-${kind}" transform="translate(${x} ${Number(y) + 1})" d="${personArt}"/>` : usual;
  const transitPaused = Number(world.transitPausedClientUntil || 0) > Date.now();
  if (state.subscriptionGridPickMode || !me?.alive || game.ended) state.jobPick = null;
  const jobPick = ownJobAction(me) ? state.jobPick : null;
  const mapRoot = $("gangnamMap");
  let mapSvg = mapRoot.querySelector(".gangnam-map-svg");
  // 바탕 그림은 한 번만 그린다. 화면 스타일이 바뀌었을 때만 새로 그린다.
  const land = !WORLD.ready ? "classic" : uiStyle();
  if (mapSvg?.dataset.land !== land) {
    mapRoot.innerHTML = `<svg class="gangnam-map-svg" data-land="${land}" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid meet" role="presentation">${mapBaseMarkup(world, '<g id="mapDynamicLayer"></g>')}</svg>`;
    mapSvg = mapRoot.querySelector(".gangnam-map-svg");
  }
  const activeAgitatorRegions = (world.agitatorZones || (world.agitatorZone ? [world.agitatorZone] : []))
    .filter((region) => Number(region?.clientActiveUntil || region?.activeUntil || 0) > Date.now());
  const activeRegionMarker = blackout ? "" : activeAgitatorRegions.map((region) =>
    `<rect class="map-agitator-active${region.effect === "dim" ? " is-dim" : ""}" x="${region.x * 50}" y="${region.y * 50}" width="50" height="50"><title>${region.effect === "dim" ? "행인 시야가 좁아진 지역" : region.effect === "boost" ? "행인 시야가 넓어진 지역" : "행인 시야가 바뀐 지역"}</title></rect>`
  ).join("");
  const regionHitTargets = jobPick && ownJobAction(me).how === "cells"
    ? Array.from({ length: 144 }, (_, index) => {
      const regionX = index % 12;
      const regionY = Math.floor(index / 12);
      const selected = jobPick.cells.some((region) => region.x === regionX && region.y === regionY);
      return `<rect class="map-region-selectable ${selected ? "selected" : ""}" data-map-region-x="${regionX}" data-map-region-y="${regionY}" x="${regionX * 50}" y="${regionY * 50}" width="50" height="50"><title>강남 칸 ${regionX + 1}-${regionY + 1}</title></rect>`;
    }).join("")
    : "";
  // 직업 능력으로 달라진 칸. 폭탄과 봉쇄는 위험하므로 정전 중에도 보인다.
  const jobCell = (cell, kind, label, title) => `<g class="map-job-cell is-${kind}"><rect x="${cell.x * 50 + 1}" y="${cell.y * 50 + 1}" width="48" height="48"/>${label ? `<text x="${cell.x * 50 + 25}" y="${cell.y * 50 + 45}">${label}</text>` : ""}<title>${title}</title></g>`;
  const timed = (cells, until, name) => cells.map((cell, index) => ({ cell, label: index ? "" : `${name} ${formatTimer(secondsUntil(until))}` }));
  const seal = world.groundSeal;
  const jobCells = [
    ...(blackout ? [] : world.crowds || []).map((cell) => jobCell(cell, "crowd", "행인 많음", "행인이 많아진 칸")),
    ...(blackout ? [] : world.watchedCells || []).map((cell) => cell.hides ? jobCell(cell, "watched is-hiding", "위치 가림", "시민에게 위치가 안 보이는 칸") : jobCell(cell, "watched", "감시 중", "감시하는 칸")),
    ...(blackout || !secondsUntil(world.tileShuffle?.clientUntil) ? [] : timed(world.tileShuffle.cells, world.tileShuffle.clientUntil, "섞임")).map(({ cell, label }) => jobCell(cell, "shuffled", label, "뒤섞인 칸")),
    ...(secondsUntil(seal?.clientUntil) ? timed(seal.cells, seal.clientUntil, "봉쇄") : []).map(({ cell, label }) => jobCell(cell, "sealed", label, "봉쇄된 칸 · 움직일 수 없습니다")),
    ...(world.bombs || []).map((bomb) => `${jobCell(bomb, "bomb", `${secondsUntil(bomb.clientExplodesAt)}초`, "폭탄 · 터지기 전에 벗어나세요")}<g class="map-bomb-icon" transform="translate(${bomb.x * 50 + 25} ${bomb.y * 50 + 20})"><circle r="9"/><path d="M5 -7l5 -5"/><circle class="map-bomb-spark" cx="11" cy="-13" r="2.6"/></g>`),
  ].join("");
  const herbMarkers = (world.herbs || []).map((herb) => {
    const [x, y] = point(herb.x, herb.y).split(",").map(Number);
    return `<g class="map-herb-pin" data-transit-destination="true" data-map-destination-label="약초" data-herb-id="${esc(herb.id)}" data-map-point-x="${herb.x}" data-map-point-y="${herb.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="15"/><circle class="map-herb-halo" cx="${x}" cy="${y}" r="9"/><path d="M${x - 5} ${y + 5}C${x - 6} ${y - 3} ${x} ${y - 6} ${x + 6} ${y - 6}C${x + 6} ${y + 1} ${x + 2} ${y + 6} ${x - 5} ${y + 5}ZM${x - 5} ${y + 5}L${x + 2} ${y - 2}"/><text ${labelX(x, 12, "약초")} y="${y + 4}">약초</text><title>약초 · ${herb.distance}m</title></g>`;
  }).join("");
  // 공연무술 달인에게만 보이는 비급과, 환술사가 고른 가짜 자리, 능력이 닿는 거리
  const moveMarkers = (world.moves || []).map((spot) => {
    const [x, y] = point(spot.x, spot.y).split(",").map(Number);
    return `<g class="map-herb-pin map-move-pin" data-transit-destination="true" data-map-destination-label="비급" data-move-id="${esc(spot.id)}" data-map-point-x="${spot.x}" data-map-point-y="${spot.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="15"/><circle class="map-herb-halo" cx="${x}" cy="${y}" r="9"/><path d="M${x - 5} ${y - 5}h10v10h-10zM${x - 2} ${y - 2}h4M${x - 2} ${y + 1}h4"/><text ${labelX(x, 12, spot.name)} y="${y + 4}">${esc(spot.name)}</text><title>${esc(spot.name)} · ${spot.distance}m</title></g>`;
  }).join("");
  // 해적의 골드는 모두에게, 무역 사장의 골드는 본인에게만 보인다.
  const goldMarkers = (world.golds || []).map((spot) => {
    const [x, y] = point(spot.x, spot.y).split(",").map(Number);
    return `<g class="map-herb-pin map-gold-pin" data-transit-destination="true" data-map-destination-label="골드" data-gold-id="${esc(spot.id)}" data-map-point-x="${spot.x}" data-map-point-y="${spot.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="15"/><circle class="map-herb-halo" cx="${x}" cy="${y}" r="9"/><circle class="map-gold-coin" cx="${x}" cy="${y}" r="6"/><path d="M${x} ${y - 3}v6M${x - 2} ${y - 1.5}h4M${x - 2} ${y + 1.5}h4"/><title>골드 · 가면 코인이 됩니다</title></g>`;
  }).join("");
  const illusionMarker = world.illusion ? (() => {
    const [x, y] = point(world.illusion.x, world.illusion.y).split(",").map(Number);
    return `<g class="map-illusion-pin"><circle cx="${x}" cy="${y}" r="8"/><text ${labelX(x, 12, "가짜 위치")} y="${y + 4}">가짜 위치</text></g>`;
  })() : "";
  const jobRange = jobPick && ownJobAction(me).range;
  const jobRangeMarker = jobRange ? (() => {
    const [x, y] = point(world.position.x, world.position.y).split(",").map(Number);
    return `<circle class="map-job-range" cx="${x}" cy="${y}" r="${jobRange / 10}"/>`;
  })() : "";
  const jobPointMarker = jobPick?.point ? (() => {
    const [x, y] = point(jobPick.point.x, jobPick.point.y).split(",").map(Number);
    return `<g class="map-job-point"><circle cx="${x}" cy="${y}" r="13"/><path d="M${x - 18} ${y}h12M${x + 6} ${y}h12M${x} ${y - 18}v12M${x} ${y + 6}v12"/><circle class="map-job-point-center" cx="${x}" cy="${y}" r="2.5"/></g>`;
  })() : "";
  const unmaskedMafiaIds = knownMafiaIds(game);
  const hiddenPlayerLocationIds = state.hiddenPlayerLocationIds instanceof Set ? state.hiddenPlayerLocationIds : new Set();
  const allTracked = game.nearbyCoordinates || game.mafiaCoordinates || [];
  const tracked = allTracked.filter((player) => player.alive !== false && !hiddenPlayerLocationIds.has(player.id) && (!blackout || player.live));
  const trackedById = new Map(tracked.map((player) => [player.id, player]));
  const playerColor = (playerId) => playerUiColor(playerId, state.room?.members || game.players);
  const visibleVehicles = (blackout
    ? (world.vehicles || []).filter((vehicle) => !vehicle.playerId || vehicle.playerId === state.userId || trackedById.has(vehicle.playerId))
    : world.vehicles || []).filter((vehicle) => vehicle.playerId === state.userId || !hiddenPlayerLocationIds.has(vehicle.playerId));
  const riders = new Set(visibleVehicles.map((vehicle) => vehicle.playerId).filter(Boolean));
  const routeVehicles = visibleVehicles.filter((vehicle) => vehicle.direction === "route" && vehicle.destination);
  const readableMapName = (playerId, nickname) => nickname === "게스트"
    ? playerId === state.userId ? "나" : "참가자"
    : nickname;
  const routeLines = routeVehicles.map((vehicle) => {
    const [x, y] = point(vehicle.x, vehicle.y).split(",");
    const [destinationX, destinationY] = point(vehicle.destination.x, vehicle.destination.y).split(",");
    const color = playerColor(vehicle.playerId);
    const riderName = readableMapName(vehicle.playerId, trackedById.get(vehicle.playerId)?.nickname || vehicle.driver || "플레이어");
    return `<path class="map-route-line-underlay" d="M${x} ${y} L${destinationX} ${destinationY}"/><path class="map-route-line" data-ui-color="--player-pin-color:${color}" d="M${x} ${y} L${destinationX} ${destinationY}"><title>${esc(riderName)} · ${esc(vehicle.destinationLocation || "목적지")}</title></path>`;
  }).join("");
  const routePins = routeVehicles.map((vehicle) => {
    const [x, y] = point(vehicle.destination.x, vehicle.destination.y).split(",");
    const color = playerColor(vehicle.playerId);
    const riderName = readableMapName(vehicle.playerId, trackedById.get(vehicle.playerId)?.nickname || vehicle.driver || "플레이어");
    const destinationLabel = String(vehicle.destinationLocation || "목적지").replace(/^강남구\s*/, "");
    return `<g class="map-route-pin" data-ui-color="--player-pin-color:${color}" data-transit-destination="true" data-map-destination-label="${esc(vehicle.destinationLocation || destinationLabel)}" data-player-id="${esc(vehicle.playerId || "")}" data-map-point-x="${vehicle.destination.x}" data-map-point-y="${vehicle.destination.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="17"/><path class="map-route-pin-shape" d="M${x} ${Number(y) + 9} C${Number(x) - 1.5} ${Number(y) + 6} ${Number(x) - 8} ${Number(y) - 1} ${Number(x) - 8} ${Number(y) - 7} A8 8 0 1 1 ${Number(x) + 8} ${Number(y) - 7} C${Number(x) + 8} ${Number(y) - 1} ${Number(x) + 1.5} ${Number(y) + 6} ${x} ${Number(y) + 9} Z"/><circle class="map-route-pin-center" cx="${x}" cy="${Number(y) - 7}" r="2.5"/><text ${labelX(x, 10, destinationLabel)} y="${Number(y) - 5}">${esc(destinationLabel)}</text><title>${esc(riderName)} · 목적지 ${esc(vehicle.destinationLocation || "")}</title></g>`;
  }).join("");
  const vehicleMarkers = visibleVehicles.map((vehicle) => {
    const [x, y] = point(vehicle.x, vehicle.y).split(",");
    const color = playerColor(vehicle.playerId);
    const riderName = readableMapName(vehicle.playerId, trackedById.get(vehicle.playerId)?.nickname || vehicle.driver || "버스");
    return `<g class="map-vehicle-marker" data-ui-color="--player-pin-color:${color}" data-transit-destination="true" data-map-destination-label="버스 · ${esc(riderName)}" data-player-id="${esc(vehicle.playerId || "")}" data-map-point-x="${vehicle.x}" data-map-point-y="${vehicle.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="19"/>${rideArt ? `<g class="map-world-ride" transform="translate(${x} ${y})">${rideArt}</g>` : `<rect class="map-bus-body" x="${Number(x) - 13}" y="${Number(y) - 9}" width="26" height="18" rx="3"/><rect class="map-bus-window" x="${Number(x) - 10}" y="${Number(y) - 6}" width="20" height="6"/><path class="map-bus-lower-window" d="M${Number(x) - 10} ${Number(y) + 2}h20"/><circle class="map-bus-wheel" cx="${Number(x) - 8}" cy="${Number(y) + 9}" r="2.3"/><circle class="map-bus-wheel" cx="${Number(x) + 8}" cy="${Number(y) + 9}" r="2.3"/>`}<text ${labelX(x, rideArt ? 18 : 14, riderName)} y="${Number(y) - 4}">${esc(riderName)}</text>${transitPaused ? `<text class="map-bus-paused" x="${x}" y="${Number(y) + 24}">운행 중단</text>` : ""}<title>${esc(riderName)} · 버스 ${esc(vehicle.id)}${vehicle.destinationLocation ? ` · 목적지 ${esc(vehicle.destinationLocation)}` : ""}</title></g>`;
  }).join("");
  const playerMarkers = tracked.filter((player) => player.id !== state.userId && !riders.has(player.id)).map((player) => {
    const [x, y] = point(player.x, player.y).split(",");
    const color = playerColor(player.id);
    const mapName = `${readableMapName(player.id, player.nickname)}${player.jailedUntil ? " · 갇힘" : ""}${player.broadcastUntil ? " · 방송 중" : ""}${unmaskedMafiaIds.has(player.id) ? " · 마피아" : ""}`;
    return `<g class="map-player-pin ${player.alive ? "" : "dead"}" data-ui-color="--player-pin-color:${color}" data-transit-destination="true" data-map-destination-label="${esc(mapName)}" data-player-id="${esc(player.id)}" data-map-point-x="${player.x}" data-map-point-y="${player.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="14"/><circle class="map-person-halo" cx="${x}" cy="${Number(y) + 1}" r="8"/>${personShape(x, y, "player", `<circle class="map-person-head" cx="${x}" cy="${Number(y) - 4}" r="3.2"/><path class="map-person-body" d="M${Number(x) - 4} ${Number(y) + 5} L${Number(x) - 3} ${Number(y) - 1} Q${x} ${Number(y) - 4} ${Number(x) + 3} ${Number(y) - 1} L${Number(x) + 4} ${Number(y) + 5} L${Number(x) + 1.5} ${Number(y) + 5} L${x} ${Number(y) + 1} L${Number(x) - 1.5} ${Number(y) + 5} Z"/>`)}<text ${labelX(x, 7, mapName)} y="${Number(y) - 4}">${esc(mapName)}</text><title>${esc(mapName)}</title></g>`;
  }).join("");
  // 250m 안의 사람은 이름 없이 보인다. 빨간 핀만 마피아다. 방송에 비친 사람도 똑같이 보인다.
  const nearbyMarkers = [...(game.nearbyPings || []), ...(game.streamPings || [])].map((ping) => {
    const [x, y] = point(ping.x, ping.y).split(",").map(Number);
    const mafia = ping.kind === "mafia";
    const label = mafia ? "마피아" : "근처 사람";
    return `<g class="map-nearby-pin ${mafia ? "is-mafia" : ""}" data-transit-destination="true" data-map-destination-label="${label}" data-map-point-x="${ping.x}" data-map-point-y="${ping.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="14"/><circle class="map-nearby-halo" cx="${x}" cy="${y + 1}" r="${mafia ? 10 : 8}"/>${personShape(x, y, "nearby", `<circle class="map-nearby-head" cx="${x}" cy="${y - 4}" r="3.2"/><path class="map-nearby-body" d="M${x - 4} ${y + 5} L${x - 3} ${y - 1} Q${x} ${y - 4} ${x + 3} ${y - 1} L${x + 4} ${y + 5} L${x + 1.5} ${y + 5} L${x} ${y + 1} L${x - 1.5} ${y + 5} Z"/>`)}<text x="${x + 11}" y="${y - 5}">${label}</text><title>${label} · ${ping.distance}m</title></g>`;
  }).join("");
  const bystanderMarkers = me?.role === "mafia" ? (game.mafiaBystanders || []).map((target) => {
    const [x, y] = point(target.x, target.y).split(",");
    const clueType = target.kind === "blood" ? "혈흔 목격 행인" : "암살 목격 행인";
    return `<g class="map-bystander-pin" data-transit-destination="true" data-map-destination-label="목격 행인" data-map-point-x="${target.x}" data-map-point-y="${target.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="14"/>${rideArt ? `<circle class="map-world-spot" cx="${x}" cy="${y}" r="11"/>${worldThing("passerby", x, y, 22)}` : `<path d="M${x} ${Number(y) - 8} C${Number(x) - 7} ${Number(y) - 8}, ${Number(x) - 8} ${Number(y)}, ${x} ${Number(y) + 9} C${Number(x) + 8} ${Number(y)}, ${Number(x) + 7} ${Number(y) - 8}, ${x} ${Number(y) - 8} Z" /><circle cx="${x}" cy="${Number(y) - 2}" r="2.5" />`}<title>${clueType} · ${target.distance}m</title></g>`;
  }).join("") : "";
  // 지도에 추가한 SNS 글. 꼬리 끝이 글이 가리키는 곳이고, 가까이 모인 글은 이름을 한 번만 쓴다. 정전 중에도 그대로 보인다.
  const reportLabels = [];
  const socialPinMarkers = (game.socialFeed || []).filter((post) => state.socialMapPins.has(post.id) && post.x !== null && post.x !== undefined && post.y !== null && post.y !== undefined && Number.isFinite(Number(post.x)) && Number.isFinite(Number(post.y))).map((post) => {
    const [x, y] = point(post.x, post.y).split(",").map(Number);
    const up = y < 40 ? 1 : -1;
    const middle = y + up * 14;
    const labelled = reportLabels.every((label) => Math.abs(label.x - x) > 60 || Math.abs(label.y - middle) > 16);
    if (labelled) reportLabels.push({ x, y: middle });
    return `<g class="map-social-pin" data-transit-destination="true" data-map-destination-label="제보글" data-map-point-x="${Number(post.x)}" data-map-point-y="${Number(post.y)}"><circle class="map-destination-hit" cx="${x}" cy="${middle}" r="13"/><path d="M${x} ${y}l-4 ${up * 6}h-7v${up * 16}h22v${up * -16}h-7z"/><path class="map-social-mark" d="M${x} ${middle - 5}v6M${x} ${middle + 5}v.1"/>${labelled ? `<text x="${Math.max(24, Math.min(576, x))}" y="${y + (up < 0 ? -26 : 37)}">제보글</text>` : ""}<title>제보글</title></g>`;
  }).join("");
  // 최근 사건 한 건. SNS에서 직접 올린 핀과 따로 늘 보인다. 핀은 위쪽, 사건은 아래쪽에 이름을 써서 겹치지 않는다.
  const incidentMarkers = freshIncidents(game).map((incident, index, all) => {
    const [x, y] = point(incident.x, incident.y).split(",").map(Number);
    const label = `${incidentName(incident)} · ${agoLabel(incident.at)}`;
    const above = y > 560 || all.slice(0, index).some((other) => Math.abs(other.x - incident.x) < 900 && Math.abs(other.y - incident.y) < 260);
    const art = incident.kind === "blood" ? `M${x} ${y - 8}C${x + 2} ${y - 3} ${x + 6} ${y} ${x + 6} ${y + 3}A6 6 0 0 1 ${x - 6} ${y + 3}C${x - 6} ${y} ${x - 2} ${y - 3} ${x} ${y - 8}Z` : `M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10`;
    return `<g class="map-incident-pin is-${incident.kind}" data-transit-destination="true" data-map-destination-label="${incident.kind === "blood" ? "혈흔 장소" : "암살 장소"}" data-map-point-x="${incident.x}" data-map-point-y="${incident.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="16"/><circle class="map-incident-base" cx="${x}" cy="${y}" r="12"/><path d="${art}"/><text x="${Math.max(labelSize * 4.2, Math.min(600 - labelSize * 4.2, x))}" y="${above ? y - 18 : y + 14 + labelSize * .85}">${label}</text><title>${label}</title></g>`;
  }).join("");
  const subscriptionPinMarkers = (blackout ? [] : game.subscriptionAlerts || []).filter((alert) => alert.kind === "location" && !hiddenPlayerLocationIds.has(alert.targetId) && Number.isFinite(Number(alert.x)) && Number.isFinite(Number(alert.y))).slice(-32).map((alert) => {
    const [x, y] = point(alert.x, alert.y).split(",");
    const pinColor = alert.kind === "social" ? "#e8a828" : "#2684f4";
    const pinLabel = alert.kind === "social" ? "구독 SNS" : "구독 위치";
    return `<g class="map-watch-pin" data-ui-color="--watch-pin-color:${pinColor}" data-transit-destination="true" data-map-destination-label="${esc(alert.location || pinLabel)}" data-map-point-x="${Number(alert.x)}" data-map-point-y="${Number(alert.y)}"><circle class="map-watch-pin-halo" cx="${x}" cy="${y}" r="13"/><path d="M${x} ${Number(y) + 9} C${Number(x) - 8} ${Number(y) + 4} ${Number(x) - 8} ${Number(y) - 8} ${x} ${Number(y) - 8} C${Number(x) + 8} ${Number(y) - 8} ${Number(x) + 8} ${Number(y) + 4} ${x} ${Number(y) + 9} Z"/><circle cx="${x}" cy="${Number(y) - 2}" r="2.5"/><text x="${Number(x) + 10}" y="${Number(y) - 5}">${pinLabel}</text><title>${esc(alert.text || pinLabel)}</title></g>`;
  }).join("");
  const restroomSource = world.restroomMapPoints?.length ? world.restroomMapPoints : world.restrooms || [];
  const restroomPoints = me?.role === "mafia"
    ? restroomSource.filter((restroom) => Math.hypot(Number(restroom.x) - Number(coordinate.x), Number(restroom.y) - Number(coordinate.y)) <= 1_500)
    : [];
  const restroomMarkers = restroomPoints.map((restroom) => {
    const [x, y] = point(restroom.x, restroom.y).split(",");
    return `<g class="map-restroom-marker" role="button" aria-label="목적지" data-transit-destination="true" data-map-destination-label="목적지" data-map-point-x="${restroom.x}" data-map-point-y="${restroom.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="20"/>${rideArt ? `<circle class="map-restroom-base" cx="${x}" cy="${y}" r="13"/>${mapSign("restroom", x, y, 18)}` : `<path d="M${Number(x) - 8} ${Number(y) - 3} L${x} ${Number(y) - 11} L${Number(x) + 8} ${Number(y) - 3} Z"/><rect x="${Number(x) - 7}" y="${Number(y) - 3}" width="14" height="12" rx="1"/><rect class="map-restroom-door" x="${Number(x) - 2}" y="${Number(y) + 2}" width="4" height="7"/>`}</g>`;
  }).join("");
  const [ownX, ownY] = point(coordinate.x, coordinate.y).split(",");
  const power = world.facilities?.power;
  const water = world.facilities?.water;
  const facilities = [power, water, world.facilities?.garage, world.facilities?.restaurant, world.facilities?.church].filter((facility) => facility && (!blackout || facility === power)).map((facility) => {
    const [x, y] = point(facility.x, facility.y).split(",");
    const name = String(facility.name || "시설").replace(/^가상\s*/, "");
    // 이름은 아이콘 바로 오른쪽에, 지도 끝에서 잘리면 왼쪽에 붙인다.
    const labelGap = 18, atEdge = Number(x) + labelGap + nameWidth(name) * Math.max(14, labelSize) > 600;
    return `<g class="map-facility-marker map-facility-marker-${esc(facility.id)}${jobPick?.facilityId === facility.id ? " is-chosen" : ""}" data-facility-id="${esc(facility.id)}" data-transit-destination="true" data-map-destination-label="${esc(name)}" data-map-point-x="${facility.x}" data-map-point-y="${facility.y}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="20"/><circle class="map-facility-marker-base" cx="${x}" cy="${y}" r="16"/>${mapSign(facility.id, x, y)}<text text-anchor="${atEdge ? "end" : "start"}" x="${Number(x) + (atEdge ? -labelGap : labelGap)}" y="${Number(y) + 4}">${esc(name)}</text></g>`;
  }).join("");
  const ownColor = playerColor(state.userId);
  const ownMapName = `${me?.nickname || "나"} · 나`;
  const ownMarker = riders.has(state.userId) || me?.alive === false ? ""
      : `<g class="map-player-pin map-own-pin" data-ui-color="--player-pin-color:${ownColor}" data-transit-destination="true" data-map-destination-label="나" data-player-id="${esc(state.userId)}" data-map-point-x="${Number(coordinate.x)}" data-map-point-y="${Number(coordinate.y)}"><circle class="map-destination-hit" cx="${ownX}" cy="${ownY}" r="14"/><circle class="map-person-halo" cx="${ownX}" cy="${Number(ownY) + 1}" r="8"/>${personShape(ownX, ownY, "player", `<circle class="map-person-head" cx="${ownX}" cy="${Number(ownY) - 4}" r="3.2"/><path class="map-person-body" d="M${Number(ownX) - 4} ${Number(ownY) + 5} L${Number(ownX) - 3} ${Number(ownY) - 1} Q${ownX} ${Number(ownY) - 4} ${Number(ownX) + 3} ${Number(ownY) - 1} L${Number(ownX) + 4} ${Number(ownY) + 5} L${Number(ownX) + 1.5} ${Number(ownY) + 5} L${ownX} ${Number(ownY) + 1} L${Number(ownX) - 1.5} ${Number(ownY) + 5} Z"/>`)}<text ${labelX(ownX, 7, ownMapName)} y="${Number(ownY) - 4}">${esc(ownMapName)}</text><title>${esc(ownMapName)}</title></g>`;
  const assistantPoints = state.assistantUiExecution?.action === "transport.destination" ? state.assistantUiExecution
    : jobPick && me?.assistantAction?.action === "job.use" && me.assistantAction.data?.x !== undefined ? me.assistantAction : null;
  const queuedAssistantDestination = assistantPoints?.data || null;
  const assistantDestinationMarker = queuedAssistantDestination
    ? (() => {
      const [x, y] = point(queuedAssistantDestination.x, queuedAssistantDestination.y).split(",");
      return `<g class="map-assistant-target" data-transit-destination="true" data-map-destination-label="AI 목적지" data-map-point-x="${Number(queuedAssistantDestination.x)}" data-map-point-y="${Number(queuedAssistantDestination.y)}"><circle class="map-destination-hit" cx="${x}" cy="${y}" r="19"/><circle cx="${x}" cy="${y}" r="9"/><path d="M${Number(x) - 5} ${Number(y)}h10M${x} ${Number(y) - 5}v10"/><title>AI가 고른 목적지</title></g>`;
    })()
    : "";
  const wave = (at, kind = "") => { const [x, y] = point(at.x, at.y).split(","); return ["", " is-second"].map((order) => `<circle class="fx-wave${kind}${order}" cx="${x}" cy="${y}" r="11"/>`).join(""); };
  const mapWaves = () => (me?.alive === false ? "" : `<g data-ui-color="--wave-color:${ownColor}">${wave(coordinate, " is-own")}</g>`)
    + (game.nearbyPings || []).filter((ping) => ping.kind === "mafia").map((ping) => wave(ping, " is-danger")).join("")
    + [me?.role === "mafia" ? water : power].filter((facility) => me?.alive && facility?.active).map((facility) => wave(facility, " is-trouble")).join("");
  const dynamicLayer = mapSvg.querySelector("#mapDynamicLayer");
  // 물결은 지도를 다시 그려도 끊기지 않게 시각에 맞춘다.
  patchPins(dynamicLayer, `<g class="map-interaction-layer">${mapCellHoverTargets}${activeRegionMarker}${regionHitTargets}${jobCells}</g>${mapWaves()}${routeLines}${restroomMarkers}${jobRangeMarker}${facilities}${incidentMarkers}${herbMarkers}${moveMarkers}${goldMarkers}${vehicleMarkers}${playerMarkers}${nearbyMarkers}${bystanderMarkers}${socialPinMarkers}${subscriptionPinMarkers}${ownMarker}${assistantDestinationMarker}${routePins}${illusionMarker}${jobPointMarker}`);
  applyUiColors(dynamicLayer);
  mapRoot.classList.toggle("is-job-picking", Boolean(jobPick));
  mapRoot.classList.toggle("is-facility-picking", Boolean(jobPick && (ownJobAction(me).how === "facility" || (ownJobAction(me).needsFacility && !jobPick.facilityId))));
  applyMapCamera();
  // 목적지로 고른 사람이 탈락하면 그 좌표도 지운다.
  if (findPlayer(state.selectedMapTransitDestination?.playerId)?.alive === false) state.selectedMapTransitDestination = null;
  const selectedDestination = state.selectedMapTransitDestination;
  const transitCard = $("mapTransitActionCard");
  // 목적지를 골랐을 때만 [이동]을 보여 준다. 남은 시간은 빠른 행동 창에 나온다.
  transitCard.classList.toggle("hidden", !selectedDestination);
  if (selectedDestination) {
    $("mapTransitDestinationName").textContent = selectedDestination.label;
    $("mapTransitTravelTime").textContent = `버스로 이동 · ${formatTimer(selectedDestination.travelSeconds)}`;
    // 못 가는 동안에는 [이동] 자리에 까닭과 남은 시간을 보여 준다.
    const paused = transitPauseSeconds(game), frozen = secondsUntil(world.frozenClientUntil), wait = Math.max(paused, frozen);
    $("confirmMapTransit").disabled = !me?.alive || game.ended || wait > 0;
    setMarkup($("confirmMapTransit"), wait > 0 ? `<span>${paused >= frozen ? "운행 중단" : "이동 불가"}</span><b>${formatTimer(wait)}</b>` : "이동");
  }
  $("subscriptionMapPicker").classList.toggle("hidden", !state.subscriptionGridPickMode);
  renderJobMapPanel(game, me);
}

// 시설에서 강화한 결과를 그 시설 창에 바로 보여 준다.
function shortDuration(ms) {
  const seconds = Math.round(ms / 100) / 10;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round((seconds - minutes * 60) * 10) / 10;
  return minutes ? `${minutes}분${rest ? ` ${rest}초` : ""}` : `${rest}초`;
}
function renderFacilityUpgrades(game = state.game) {
  const upgrades = game?.upgrades;
  const show = (id, count, effect, start) => {
    const element = $(id);
    element.classList.toggle("hidden", !upgrades);
    if (upgrades) setMarkup(element, `<b>${esc(count)}</b><span>${esc(effect)}${start ? ` <small>(${esc(start)})</small>` : ""}</span>`);
  };
  show("garageUpgrade", `${upgrades?.tires || 0}번 교체`, `버스 1km에 ${shortDuration(upgrades?.stepMs || 0)}`, upgrades?.tires ? `처음 ${shortDuration(upgrades.baseStepMs)}` : "");
  show("restaurantUpgrade", currentPlayer()?.jobId === "herbalist" ? "순두부와 약초" : `${upgrades?.soup || 0}그릇`, upgrades?.soup ? `내가 암살당하면 마피아에게 피가 ${upgrades.soup}% 더 묻음` : "먹을수록 나를 암살한 마피아에게 피가 더 묻음", "");
  show("churchUpgrade", "위치 기록", `${shortDuration(upgrades?.recordMs || 0)}마다 기록`, upgrades && upgrades.recordMs < upgrades.baseRecordMs ? `처음 ${shortDuration(upgrades.baseRecordMs)}` : "");
}

/* ---------- 직업 능력 ---------- */

function secondsUntil(deadline) { return Math.max(0, Math.ceil((Number(deadline || 0) - Date.now()) / 1000)); }
function ownJobAction(me = currentPlayer()) {
  if (state.jobPick?.coin) return me?.role === "mafia" ? { ...COIN_ACTION, facilities: ["garage"] } : COIN_ACTION;
  const spec = JOB_ACTIONS[me?.jobId];
  if (!spec) return null;
  const option = spec.options?.[state.jobPick?.option];
  if (option) return { ...spec, ...option };
  return me.role === "mafia" && spec.mafia ? { ...spec, ...spec.mafia } : spec;
}
// 내 화면에 지금 보이는 사람 가운데 가까이 있는 사람 수
function peopleNearMe(game, meters) {
  const position = game.world?.position || { x: 0, y: 0 };
  const close = (item) => Math.hypot(Number(item.x) - position.x, Number(item.y) - position.y) <= meters;
  const named = (game.nearbyCoordinates || []).filter((player) => player.id !== state.userId && player.alive && player.live && close(player)).length;
  const riding = currentPlayer()?.role === "mafia" ? 0 : (game.world?.vehicles || []).filter((vehicle) => vehicle.id !== game.world.transit?.id && close(vehicle)).length;
  return named + riding + (game.nearbyPings || []).filter(close).length;
}
// 지금 능력을 쓸 수 없는 까닭. 쓸 수 있으면 빈 글이다.
function jobBlockReason(game, me = currentPlayer()) {
  const wait = secondsUntil(me.jobId === "agitator" ? game.agitatorClientReadyAt : game.jobClientReadyAt);
  if (game.jobUsesLeft === 0) return "이번 게임에서 모두 썼습니다";
  if (wait) return `쿨타임 ${formatTimer(wait)}`;
  if (me.jobId === "doctor" && game.players.every((player) => player.alive)) return "아직 탈락한 사람이 없습니다";
  if (me.jobId === "martial_artist" && !peopleNearMe(game, 250)) return "250m 안에 아무도 없습니다";
  if (["dimension_walker", "dimension_swapper"].includes(me.jobId) && secondsUntil(game.world?.frozenClientUntil)) return "지금은 움직일 수 없습니다";
  return "";
}
// 내 직업의 스킬. 화면 아래 작업 표시줄의 버튼 하나로만 쓴다. 어떤 창을 열어도 보이고, 다른 것을 가리지 않는 자리다.
function ownSkill(game = state.game, me = currentPlayer()) {
  if (!game || !me?.alive || game.ended) return null;
  const spec = ownJobAction(me);
  if (me.jobId === "usermon_master") {
    const count = game.collection?.length || 0;
    return { key: "job-use", title: spec.title, detail: count ? `모은 사람 ${count}명` : spec.detail, icon: spec.icon };
  }
  if (me.jobId === "stage_fighter") {
    const owned = Object.keys(spec.options || JOB_ACTIONS.stage_fighter.options).filter((id) => game.moveCounts?.[id]);
    const names = JOB_ACTIONS.stage_fighter.options;
    if (owned.length) return { key: "job-use", title: "비급 쓰기", detail: owned.map((id) => `${LANG.t(names[id].title)} ${game.moveCounts[id]}`).join(" · "), icon: "fist" };
    const spot = [...(game.world?.moves || [])].sort((first, second) => first.distance - second.distance)[0];
    return { key: "move-map", title: "비급 찾기", detail: spot ? `가장 가까운 비급 ${spot.distance}m` : "비급이 나타나기를 기다립니다", icon: "fist" };
  }
  if (me.jobId === "astronaut" && secondsUntil(game.stationClientUntil)) return { key: "station-leave", title: "지도로 돌아가기", detail: `우주정거장 · ${formatTimer(secondsUntil(game.stationClientUntil))} 남음`, icon: "rocket" };
  // 무역 사장은 나눠 줄 코인이 있어야 하므로, 없으면 골드 자리를 알려 준다.
  if (me.jobId === "trader" && !game.coins) {
    const spot = nearestOwnGold(game);
    return { key: "gold-map", title: "골드 찾기", detail: spot ? `가장 가까운 골드 ${spot.distance}m` : "남은 골드가 없습니다", icon: "coin", disabled: !spot };
  }
  if (spec) {
    const blocked = jobBlockReason(game, me);
    const zones = me.jobId === "agitator" ? (game.world?.agitatorZones || []).filter((zone) => Number(zone.clientActiveUntil) > Date.now()) : [];
    const usesLeft = Number(game.jobUsesLeft || 0);
    const onAir = secondsUntil(game.broadcastClientUntil);
    const detail = onAir ? `방송 중 · ${formatTimer(onAir)} 남음` : zones.length ? `${zones.length}칸 적용 중 · ${formatTimer(secondsUntil(zones[0].clientActiveUntil))} 남음` : blocked || spec.detail;
    return { key: "job-use", title: `${spec.title}${usesLeft ? ` · ${usesLeft}번 남음` : ""}`, detail, icon: spec.icon, disabled: Boolean(blocked) };
  }
  const cooldown = (deadline) => { const seconds = secondsUntil(deadline); return seconds ? `쿨타임 ${formatTimer(seconds)}` : ""; };
  if (me.jobId === "impersonator" && me.role === "citizen") {
    const nobody = !game.possessedBodyId && !game.impersonationTargets?.length;
    const detail = game.possessedBodyId ? `${game.possessedBodyNickname || "참가자"} 이름으로 채팅 중` : nobody ? "사칭할 사람이 없습니다" : "다른 사람 이름으로 채팅합니다";
    return { key: "possess", title: "사칭하기", detail, icon: "impersonate", disabled: nobody };
  }
  if (me.jobId === "herbalist" && me.role === "citizen") {
    const herb = [...(game.world?.herbs || [])].sort((first, second) => first.distance - second.distance)[0];
    if (herb && herb.distance <= 20) return { key: "herb-collect", target: herb.id, title: "약초 캐기", detail: "마피아에게 묻는 피가 늘어납니다", icon: "leaf" };
    return { key: "herb-map", title: "약초 찾기", detail: herb ? `가장 가까운 약초 ${herb.distance}m` : "약초가 자라기를 기다립니다", icon: "leaf" };
  }
  if (me.jobId === "social_admin") {
    const blocked = cooldown(game.socialDeleteClientReadyAt) || (game.socialFeed?.length ? "" : "아직 올라온 글이 없습니다");
    return { key: "social-delete", title: "SNS 글 삭제", detail: blocked || "고른 글 하나를 지웁니다", icon: "search", disabled: Boolean(blocked) };
  }
  if (me.jobId === "politician") {
    const ballot = game.voteState?.status === "active" ? game.voteState.ballots?.get?.(me.id) : null;
    const detail = game.voteState?.status !== "active" ? "투표할 때 두 표를 씁니다" : ballotDone(ballot) ? "투표를 마쳤습니다" : `남은 표 ${Math.max(0, 2 - ballotChoices(ballot).length)}`;
    return { key: "vote", title: "정치인 투표", detail, icon: "vote" };
  }
  if (me.jobId === "bus_union") {
    const paused = secondsUntil(game.world?.transitPausedClientUntil);
    const blocked = paused ? `중단 종료까지 ${formatTimer(paused)}` : cooldown(game.transitStopClientReadyAt);
    return { key: "bus-stop", title: "버스 운행 중단", detail: blocked || "모든 버스를 잠시 멈춥니다", icon: "bus", disabled: Boolean(blocked) };
  }
  if (me.jobId === "power_worker") {
    const power = game.world?.facilities?.power;
    const hack = activeHackTask(game);
    const stopped = secondsUntil(game.world?.buildingsOffClientUntil);
    const position = game.world?.position || { x: 0, y: 0 };
    const canHackHere = power && Math.hypot(position.x - power.x, position.y - power.y) <= 10 && !secondsUntil(game.world?.facilityClientTimes?.powerReadyAt);
    const off = stopped ? `모든 건물이 멈췄습니다 · ${formatTimer(stopped)}` : "";
    if (me.role === "mafia" && !power?.active) {
      const blocked = off || (hack ? `해킹 중 · ${formatTimer(secondsUntil(hack.clientCompletesAt || hack.completesAt))} 남음` : canHackHere ? "" : cooldown(game.powerWorkerHackClientReadyAt));
      return { key: "power-hack", title: "전력 해킹", detail: blocked || "멀리서도 정전을 일으킵니다", icon: "power", disabled: Boolean(blocked) };
    }
    const blocked = off || (power?.active || hack ? "" : "지금은 고칠 고장이 없습니다");
    return { key: "power-repair", title: "전력 복구", detail: blocked || "멀리서도 바로 고칩니다", icon: "power", disabled: Boolean(blocked) };
  }
  return null;
}
function nearestOwnGold(game) { return [...(game.world?.golds || [])].sort((first, second) => first.distance - second.distance)[0] || null; }
// 지금 사람, 지도, 글 가운데 무엇인가를 고르는 중인가
function skillPicking() { return Boolean(state.jobPick || state.skillPick || state.skillMenuOpen); }
// 스킬 버튼 위에 뜨는 목록. 능력이 둘 이상인 직업만 쓴다.
function skillMenuItems(game, me) {
  const wait = (deadline) => { const seconds = secondsUntil(deadline); return seconds ? `쿨타임 ${formatTimer(seconds)}` : ""; };
  if (me.jobId === "usermon_master") {
    const near = peopleNearMe(game, 500), collectWait = wait(game.collectClientReadyAt), summonWait = wait(game.summonClientReadyAt);
    return [
      { option: "collect", title: "가까운 사람 모으기", detail: collectWait || (near ? "500m 안의 사람을 모읍니다" : "500m 안에 아무도 없습니다"), disabled: Boolean(collectWait || !near) },
      ...(game.collection || []).map((item) => ({ option: "summon", key: item.key, title: item.nickname || "유저몬", detail: summonWait || `${LANG.t(item.place)} · 곁으로 부르기`, disabled: Boolean(summonWait) })),
    ];
  }
  if (me.jobId === "stage_fighter") return Object.entries(JOB_ACTIONS.stage_fighter.options).map(([id, spec]) => {
    const count = game.moveCounts?.[id] || 0;
    const blocked = !count ? "아직 없습니다" : id === "kick" && !peopleNearMe(game, 500) ? "500m 안에 아무도 없습니다" : id === "stomp" && secondsUntil(game.world?.groundSeal?.clientUntil) ? "아직 봉쇄된 땅이 있습니다" : id === "flash" && secondsUntil(game.world?.frozenClientUntil) ? "지금은 움직일 수 없습니다" : "";
    return { option: id, title: `${LANG.t(spec.title)}${count ? ` × ${count}` : ""}`, detail: blocked || spec.detail, disabled: Boolean(blocked) };
  });
  return [];
}
function renderSkillMenu(game, me) {
  const menu = $("skillMenu");
  const items = state.skillMenuOpen && game && me?.alive && !game.ended ? skillMenuItems(game, me) : [];
  if (!items.length) state.skillMenuOpen = false;
  menu.classList.toggle("hidden", !items.length);
  if (!items.length) return;
  setMarkup(menu, items.map((item) => `<button type="button" data-skill-option="${item.option}" data-skill-key="${esc(item.key || "")}" ${item.disabled ? "disabled" : ""}><b>${esc(item.title)}</b><small>${esc(item.detail)}</small></button>`).join(""));
  const button = $("skillButton").getBoundingClientRect(), width = Math.min(360, window.innerWidth - 12);
  // 휴대폰 연습에서는 스킬 버튼 바로 위에 안내창이 있어 그 위로 올린다.
  const guide = $("tutorialGuide").getBoundingClientRect(), floor = state.tutorialMode && guide.left < button.left + width && guide.top < button.top ? guide.top : button.top;
  Object.assign(menu.style, { width: `${width}px`, left: `${Math.max(6, Math.min(button.left, window.innerWidth - width - 6))}px`, bottom: `${window.innerHeight - floor + 3}px`, maxHeight: `${Math.max(120, floor - 12)}px` });
  // 알림은 목록을 가리지 않게 그 위로 올린다.
  document.body.style.setProperty("--skill-menu-top", `${window.innerHeight - menu.getBoundingClientRect().top + 6}px`);
}
function chooseSkillOption(button) {
  const option = button.dataset.skillOption;
  if (JOB_ACTIONS[currentPlayer()?.jobId]?.options?.[option]?.how === "point") { startJobPick("", option); return; }
  if (onlineGameAction("job.use", { skill: option, ...(button.dataset.skillKey ? { key: button.dataset.skillKey } : {}) })) cancelSkillPick();
}
function startSkillPick(kind, view) {
  state.jobPick = null;
  state.skillPick = kind;
  state.skillPickWindow = { view, opened: !appWindowIsOpen(view), previous: state.game?.currentApp };
  state.selectedPlayerId = null;
  setPhoneView(view);
  if (view === "players") $("gamePlayersAppList").scrollTop = 0;
}
// 스킬 버튼이 연 창은 고르기가 끝나면 함께 닫는다. 미리 열어 둔 창은 남기고, 앞에 있던 창을 다시 앞으로 보낸다.
function closeSkillPickWindow() {
  const pick = state.skillPickWindow;
  state.skillPickWindow = null;
  if (!pick || !appWindowIsOpen(pick.view)) return;
  if (pick.opened) closePhoneAppWindow($(GAME_APP_WINDOWS[pick.view].id));
  else if (pick.previous !== pick.view && state.game?.currentApp === pick.view && appWindowIsOpen(pick.previous)) raisePhoneAppWindow(pick.previous);
}
function cancelSkillPick() {
  if (!skillPicking()) return;
  state.jobPick = null;
  state.skillPick = "";
  state.skillMenuOpen = false;
  closeSkillPickWindow();
  if (appWindowIsOpen("map")) renderMapApp();
  if (appWindowIsOpen("players")) renderPlayersApp();
  if (appWindowIsOpen("social")) renderSocialApp();
  renderSkillButton();
}
function renderSkillButton(game = state.game, me = currentPlayer()) {
  const button = $("skillButton");
  const skill = ownSkill(game, me);
  if (!skill) cancelSkillPick();
  button.classList.toggle("hidden", !skill);
  document.body.classList.toggle("has-skill", Boolean(skill));
  renderSkillMenu(game, me);
  if (!skill) return;
  const picking = skillPicking();
  const detail = picking ? "고르는 중 · 다시 누르면 취소" : skill.detail;
  button.dataset.gameQuickAction = skill.key;
  button.dataset.gameQuickTarget = skill.target || "";
  button.disabled = Boolean(skill.disabled) && !picking;
  button.title = `${skill.title} · ${detail}`;
  button.setAttribute("aria-pressed", String(picking));
  setMarkup(button, `<span class="quick-action-icon quick-action-icon-${skill.icon}" aria-hidden="true">${QUICK_ACTION_ICONS[skill.icon] || ""}</span><span class="skill-button-copy"><b>${esc(skill.title)}</b><small>${esc(detail)}</small></span>`);
}
const COIN_GAINS = { garage: "버스가 훨씬 빨라집니다", restaurant: "나를 암살한 마피아에게 피가 더 묻습니다", church: "내 위치 기록이 더 자주 남습니다" };
function startCoinPick() {
  if (state.jobPick?.coin) { cancelSkillPick(); return; }
  startJobPick();
  state.jobPick.coin = true;
  renderMapApp();
  renderSkillButton();
}
// 지도에서 칸이나 위치를 고르기 시작한다.
function startJobPick(targetId = "", option = "") {
  state.jobPick = { targetId, facilityId: "", cells: [], point: null, ...(option ? { option } : {}) };
  state.skillPick = "";
  state.skillMenuOpen = false;
  closeSkillPickWindow();
  state.selectedMapTransitDestination = null;
  state.subscriptionGridPickMode = false;
  setPhoneView("map");
  renderMapApp();
  renderSkillButton();
}
// 고른 곳이 능력이 닿는 거리 밖인가
function pickTooFar(pick, spec) {
  const own = state.game?.world?.position;
  return Boolean(spec?.range && pick?.point && own && Math.hypot(pick.point.x - own.x, pick.point.y - own.y) > spec.range);
}
function jobPickReady(pick, spec) {
  if (spec?.how === "facility") return Boolean(pick?.facilityId);
  return Boolean(!pickTooFar(pick, spec) && pick && spec && (spec.how === "cells" ? pick.cells.length >= spec.cells[0] : pick.point && (!spec.needsTarget || pick.targetId) && (!spec.needsFacility || pick.facilityId)));
}
function pickJobCell(cell) {
  const pick = state.jobPick;
  const spec = ownJobAction();
  if ((state.game.world?.groundSeal?.cells || []).some((sealed) => sealed.x === cell.x && sealed.y === cell.y)) { toast("봉쇄된 칸은 고를 수 없습니다."); return; }
  const chosen = pick.cells.findIndex((item) => item.x === cell.x && item.y === cell.y);
  // 저격수는 누른 칸과 바로 아래 칸이 한꺼번에 골라진다. 맨 아랫줄을 누르면 바로 위 칸이 함께 골라진다.
  if (spec.column) pick.cells = [0, 1].map((step) => ({ x: cell.x, y: Math.min(10, cell.y) + step }));
  else if (chosen >= 0) pick.cells.splice(chosen, 1);
  else if (spec.cells[1] === 1) pick.cells = [cell];
  else if (pick.cells.length < spec.cells[1]) pick.cells.push(cell);
  else toast(`${spec.cells[1]}칸까지 고를 수 있습니다.`);
  renderMapApp();
}
function pickJobPlace(event) {
  const spec = ownJobAction();
  if (!spec) return;
  if (spec.how === "cells") {
    const region = event.target.closest("[data-map-region-x]");
    const point = region ? null : mapWorldPoint(event);
    if (region) pickJobCell({ x: Number(region.dataset.mapRegionX), y: Number(region.dataset.mapRegionY) });
    else if (point) pickJobCell({ x: Math.min(11, Math.floor(point.x / 500)), y: Math.min(11, Math.floor(point.y / 500)) });
    return;
  }
  if (spec.how === "facility") {
    const facility = event.isTrusted ? nearestMapPin(event, 40, "[data-facility-id]") : event.target.closest("[data-facility-id]");
    if (!facility) return;
    if (!spec.facilities.includes(facility.dataset.facilityId)) { toast("코인을 쓸 수 없는 곳입니다."); return; }
    state.jobPick.facilityId = facility.dataset.facilityId;
    renderMapApp();
    return;
  }
  // 건축가는 시설을 먼저 누르고 옮길 곳을 누른다. 다른 시설을 누르면 옮길 시설이 바뀐다.
  if (spec.needsFacility) {
    const pick = state.jobPick;
    // 시설 앞에 서 있는 사람을 누르면 그 사람이 있는 곳으로 본다.
    const person = pick.facilityId && event.isTrusted ? nearestMapPin(event, 12, "[data-player-id]") : null;
    const facility = person ? null : event.isTrusted ? nearestMapPin(event, pick.facilityId ? 12 : 30, "[data-facility-id]") : event.target.closest("[data-facility-id]");
    if (facility) { pick.facilityId = facility.dataset.facilityId; pick.point = null; }
    if (facility || !pick.facilityId) { renderMapApp(); return; }
  }
  // 핀을 바로 누르면 그 핀의 자리로 맞춘다. AUTO는 갈 자리를 핀으로 직접 짚는다.
  const pin = event.isTrusted ? nearestMapPin(event, 12) : event.target.closest("[data-map-point-x]");
  const point = pin ? { x: Number(pin.dataset.mapPointX), y: Number(pin.dataset.mapPointY) } : mapWorldPoint(event);
  if (!point) return;
  state.jobPick.point = { x: Math.round(point.x), y: Math.round(point.y) };
  state.jobPick.label = pin?.dataset.mapDestinationLabel || worldLocationLabel(point);
  renderMapApp();
}
function applyJobPick() {
  const pick = state.jobPick;
  const spec = ownJobAction();
  if (!jobPickReady(pick, spec)) return;
  const data = spec.how === "facility" ? { facilityId: pick.facilityId } : spec.how === "cells" ? { regions: pick.cells } : { ...(pick.option ? { skill: pick.option } : {}), ...(pick.targetId ? { targetId: pick.targetId } : {}), ...(pick.facilityId ? { facilityId: pick.facilityId } : {}), ...pick.point };
  if (!onlineGameAction(spec.action || "job.use", data)) return;
  cancelSkillPick();
}
function useJobSkill() {
  const spec = ownJobAction();
  if (!spec) return;
  if (spec.how === "menu") { state.skillMenuOpen = true; renderSkillButton(); }
  else if (spec.how === "now") onlineGameAction("job.use");
  else if (spec.button) startSkillPick("person", "players");
  else startJobPick();
}
function useJobOnPlayer(targetId) {
  if (ownJobAction()?.needsTarget) startJobPick(targetId);
  else if (onlineGameAction("job.use", { targetId })) cancelSkillPick();
}
// 지도에서 고르는 동안에만 지도 아래에 붙는 안내 줄
function renderJobMapPanel(game, me) {
  const spec = ownJobAction(me);
  const panel = $("jobMapPanel");
  const pick = spec && me.alive && !game.ended ? state.jobPick : null;
  panel.classList.toggle("hidden", !pick);
  if (!pick) return;
  const target = pick.targetId ? game.players.find((player) => player.id === pick.targetId) : null;
  const [least, most] = spec.cells || [0, 0];
  const count = pick.cells.length;
  const facility = pick.facilityId ? game.world?.facilities?.[pick.facilityId]?.name : "";
  const status = spec.how === "facility" ? facility ? `${facility} · ${COIN_GAINS[pick.facilityId]}` : spec.facilities.length === 1 ? "정비소를 누르세요" : "정비소, 식당, 교회 가운데 한 곳을 누르세요" : spec.needsFacility ? !facility ? "옮길 시설을 누르세요" : pick.point ? `${facility} → ${pick.label}` : `${facility} · 옮길 곳을 누르세요`
    : pickTooFar(pick, spec) || (spec.range && !pick.point) ? "원 안을 누르세요"
    : spec.how === "point" ? pick.point ? `고른 곳: ${pick.label}` : target ? `${target.nickname}님을 보낼 곳을 누르세요` : "지도에서 원하는 곳을 누르세요"
      : count ? `${count}칸 고름${least === 1 && most > 1 ? ` · ${most}칸까지` : count < least ? ` · ${least - count}칸 더 고르세요` : ""}`
        : spec.column ? "누른 칸과 그 아래까지 세로 2칸이 골라집니다" : least === most ? `지도에서 ${least}칸을 누르세요` : `지도에서 칸을 누르세요 · ${most}칸까지`;
  $("jobMapPanelTitle").textContent = spec.title;
  $("jobMapPanelStatus").textContent = status;
  $("applyJobPick").disabled = !jobPickReady(pick, spec);
}

/* ---------- 틱택토(게임 마스터) ---------- */

function renderTicTacToe(game = state.game) {
  const match = game && !game.ended ? game.ticTacToe : null;
  const open = Boolean(match && match.id !== state.closedTicTacToeId);
  $("ticTacToeWindow").classList.toggle("hidden", !open);
  if (!open) return;
  const master = match.side === "master";
  const signs = { me: master ? "○" : "×", other: master ? "×" : "○" };
  const drawings = { "○": '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>', "×": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>' };
  const late = Boolean(match.timedOut);
  const loser = game.players.find((player) => player.id === match.loserId)?.nickname || "상대";
  const results = {
    win: late ? `상대가 35초를 넘겨 암살됐습니다.${master && !match.loserDies ? ` ${loser}님이 마피아였습니다.` : ""}`
      : !master ? "이겼습니다! 게임 마스터가 암살됐습니다." : match.loserDies ? "이겼습니다! 상대가 암살됐습니다." : "이겼습니다! 아무 일도 일어나지 않습니다.",
    lose: late ? "35초를 넘겨 암살됐습니다." : master || match.loserDies ? "져서 암살됐습니다." : "졌습니다. 아무 일도 일어나지 않습니다.",
    draw: "비겼습니다. 아무 일도 일어나지 않습니다.", void: "상대가 없어 끝났습니다.",
  };
  $("ticTacToeStakes").textContent = `${match.loserDies ? "지는 사람이 암살됩니다." : master ? "지면 암살됩니다." : "이기면 게임 마스터를 암살하고, 져도 아무 일도 없습니다."} 35초 안에 두지 않으면 암살됩니다.`;
  $("ticTacToeStatus").textContent = match.result ? results[match.result]
    : `${match.myTurn ? `내 차례(${signs.me})` : "상대 차례"} · ${secondsUntil(match.clientTurnEndsAt)}초`;
  $("ticTacToeStatus").classList.toggle("is-mine", match.myTurn);
  setMarkup($("ticTacToeBoard"), match.board.map((mark, cell) => `<button type="button" class="${mark ? `is-${mark}` : ""}" data-ttt-cell="${cell}" aria-label="${Math.floor(cell / 3) + 1}번째 줄 ${cell % 3 + 1}번째 칸${mark ? mark === "me" ? ", 내 표시" : ", 상대 표시" : ""}" ${mark || !match.myTurn ? "disabled" : ""}>${drawings[signs[mark]] || ""}</button>`).join(""));
  $("ticTacToeClose").classList.toggle("hidden", !match.result);
}

function currentTransitStepMs(game, player = currentPlayer()) {
  const serverValue = Number(game?.world?.transitStepMs);
  if (Number.isFinite(serverValue) && serverValue > 0) return Math.max(1_000, serverValue);
  const base = (player?.jobId === "racer" ? 10_000 : 20_000) - (player?.role === "mafia" ? 4_000 : 0);
  return Math.max(1_000, base - Math.max(0, Number(player?.tireChanges || 0)) * 200);
}

function stageMapTransitDestination(pin) {
  const game = state.game;
  const me = currentPlayer();
  const world = game?.world;
  if (!game || !world || !pin || !me?.alive || game.ended) return false;
  const x = Number(pin.dataset.mapPointX);
  const y = Number(pin.dataset.mapPointY);
  const mapSize = Number(world.size) || 6000;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > mapSize || y > mapSize) {
    toast("선택한 핀의 위치를 읽지 못했습니다.");
    return false;
  }
  const facility = world.facilities?.[pin.dataset.facilityId];
  const player = game.players?.find((candidate) => candidate.id === pin.dataset.playerId);
  const restroom = pin.matches(".map-restroom-marker");
  const label = pin.dataset.mapDestinationLabel
    || (restroom ? "화장실" : facility?.name || player?.nickname || pin.querySelector("text")?.textContent?.trim() || "선택한 위치");
  const vehicle = (world.vehicles || []).find((candidate) => candidate.playerId === state.userId);
  const origin = vehicle || world.position || { x: 0, y: 0 };
  const originX = Number.isFinite(Number(origin.x)) ? Number(origin.x) : 0;
  const originY = Number.isFinite(Number(origin.y)) ? Number(origin.y) : 0;
  const distance = Math.hypot(x - originX, y - originY);
  const metersPerStep = 1000;
  const secondsPerStep = currentTransitStepMs(game, me) / 1000;
  const travelSeconds = distance < 1 ? 0 : Math.ceil(distance / metersPerStep * secondsPerStep);
  state.selectedMapTransitDestination = { x, y, label, travelSeconds, playerId: pin.dataset.playerId || "" };
  renderMapApp();
  return true;
}

function confirmMapTransitDestination() {
  const destination = state.selectedMapTransitDestination;
  if (!destination) return;
  const accepted = onlineGameAction("transport.destination", {
    x: destination.x,
    y: destination.y,
    destinationLocation: destination.label,
  });
  if (!accepted) return;
  state.selectedMapTransitDestination = null;
  renderMapApp();
}

function transitPauseSeconds(game = state.game) {
  return Math.max(0, Math.ceil((Number(game?.world?.transitPausedClientUntil || 0) - Date.now()) / 1000));
}
// 서버 소식이 늦어도 지도의 버스가 도착 시간과 똑같이 움직이게 한다.
function syncOwnTransitPosition(game = state.game) {
  const world = game?.world;
  const transit = world?.transit;
  if (!isOnlineRoom() || transit?.direction !== "route" || !transit.destination || !world.clientTransitArrivalAt) return;
  const movingMs = Math.max(0, world.clientTransitArrivalAt - Math.max(Date.now(), Number(world.transitPausedClientUntil || 0)));
  const metersLeft = movingMs / currentTransitStepMs(game) * 1000;
  const gapX = Number(world.position.x) - Number(transit.destination.x);
  const gapY = Number(world.position.y) - Number(transit.destination.y);
  const distance = Math.hypot(gapX, gapY);
  if (!(distance > 0) || metersLeft >= distance) return;
  const ratio = metersLeft / distance;
  world.position = { x: Number(transit.destination.x) + gapX * ratio, y: Number(transit.destination.y) + gapY * ratio };
  const vehicle = (world.vehicles || []).find((item) => item.playerId === state.userId);
  if (vehicle) Object.assign(vehicle, world.position);
}

function worldLocationLabel(point) {
  const world = state.game?.world || {};
  const cellX = Math.max(0, Math.min(11, Math.floor(Number(point?.x || 0) / 500)));
  const cellY = Math.max(0, Math.min(11, Math.floor(Number(point?.y || 0) / 500)));
  const dongIndex = world.dongGrid?.[cellY]?.[cellX] ?? 0;
  const dong = world.legalDongs?.[dongIndex] || world.legalDongs?.[0] || "강남구";
  return `${dong} ${String(cellX + 1).padStart(2, "0")}-${String(cellY + 1).padStart(2, "0")}`;
}

function renderSocialApp() {
  const game = state.game;
  if (!game) return;
  const me = currentPlayer();
  const isSocialAdmin = me?.jobId === "social_admin";
  $("socialAdminTools").classList.toggle("hidden", !isSocialAdmin);
  const picking = isSocialAdmin && state.skillPick === "post" && me.alive && !game.ended;
  $("socialAdminStatus").textContent = picking ? "지울 글의 [삭제]를 누르세요." : "";
  const query = isSocialAdmin ? $("socialSearchInput").value.trim().toLocaleLowerCase(LANG.code) : "";
  const feed = $("socialFeed");
  const viewport = captureFeedViewport(feed);
  const posts = game.socialFeed || [];
  const visiblePosts = [...posts].reverse().filter((post) => !query || `${LANG.t(post.author || "행인")} ${LANG.t(post.text)} ${LANG.t(post.location)} ${WORLD.t(`${LANG.t(post.author || "행인")} ${LANG.t(post.text)} ${LANG.t(post.location)}`)}`.toLocaleLowerCase(LANG.code).includes(query));
  setMarkup(feed, visiblePosts.map((post) => {
    const hasMapPoint = post.x !== null && post.x !== undefined && post.y !== null && post.y !== undefined && Number.isFinite(Number(post.x)) && Number.isFinite(Number(post.y));
    const pinned = state.socialMapPins.has(post.id);
    const pinButton = hasMapPoint ? `<button type="button" class="social-post-pin ${pinned ? "is-pinned" : ""}" data-social-pin="${esc(post.id)}" aria-pressed="${pinned}">${pinned ? "지도에 표시됨" : "지도에 표시"}</button>` : "";
    const scrollKey = String(post.id || `${post.at || 0}-${post.author || ""}-${post.text || ""}`);
    return `<article class="social-post-card ${esc(post.kind || "post")}" data-feed-scroll-key="${esc(scrollKey)}"><header>${avatarMarkup(post.author, post.avatarUrl, "social-avatar")}<div><b>${esc(post.author || "행인")}</b><small>${esc(clockLabel(post.at))} · ${esc(plainPlace(post.location) || "강남구")}</small></div><div class="social-post-actions">${pinButton}${picking ? `<button type="button" class="social-post-delete" data-delete-social-post="${esc(post.id)}">삭제</button>` : ""}</div></header><p>${esc(post.text)}</p></article>`;
  }).join("") || `<div class="social-empty">${query ? "검색 결과가 없습니다." : "아직 목격 글이 없습니다."}</div>`);
  restoreFeedViewport(feed, viewport, "top", "top");
}

function renderSubscriptionsApp() {
  const game = state.game;
  if (!game) return;
  const targetSelect = $("subscriptionTarget");
  const currentTarget = targetSelect.value;
  targetSelect.innerHTML = game.players.map((player) => `<option value="${esc(player.id)}">${esc(player.nickname)}${player.id === state.userId ? " · 나" : ""}</option>`).join("");
  if (game.players.some((player) => player.id === currentTarget)) targetSelect.value = currentTarget;
  $("subscriptionSelectedCellLabel").textContent = state.selectedSubscriptionCells.length
    ? state.selectedSubscriptionCells.map((cell) => `${cell.x + 1}-${cell.y + 1}`).join(" · ")
    : "아직 고른 칸이 없습니다.";
  const playerById = new Map(game.players.map((player) => [player.id, player]));
  const rules = game.subscriptions || [];
  setMarkup($("subscriptionRulesList"), rules.map((rule) => {
    const target = playerById.get(rule.targetId);
    const cells = (rule.cells || []).map((cell) => `${Number(cell.x) + 1}-${Number(cell.y) + 1}`).join(" · ");
    return `<article class="subscription-rule-row"><div><b>${esc(target?.nickname || "참가자")}</b><small>${esc(cells)}칸</small></div><button type="button" data-remove-subscription="${esc(rule.id)}">삭제</button></article>`;
  }).join("") || '<p class="subscription-empty">아직 구독한 참가자와 칸이 없습니다.</p>');
  const alerts = [...(game.subscriptionAlerts || [])].reverse();
  setMarkup($("subscriptionAlertsList"), alerts.slice(0, 30).map((alert) => {
    const stamp = Number(alert.at) ? secondLabel(alert.at) : "";
    return `<button type="button" class="subscription-alert-row ${alert.kind === "social" ? "is-social" : "is-location"}" data-subscription-alert="${esc(alert.id)}" data-subscription-post="${esc(alert.postId || "")}"><b>${esc(alert.text || "알림")}</b><small>${stamp} · ${Number(alert.cellX) + 1}-${Number(alert.cellY) + 1}칸</small></button>`;
  }).join("") || '<p class="subscription-empty">구독 알림이 여기에 표시됩니다.</p>');
}

// 남은 시간 문구는 한 곳에서만 만든다. 서버 갱신과 1초 시계가 서로 다른 문구를 번갈아 쓰면 깜빡인다.
function voteStatusText(game = state.game) {
  const vote = game.voteState;
  if (vote.status === "proposal") {
    return `찬성 ${vote.approvals.size}명 · ${game.voteQuorum || voteThreshold()}명이 되면 시작 · ${formatTimer(vote.proposalSeconds || 0)} 남음`;
  }
  const living = game.players.filter((player) => player.alive);
  const done = Number.isFinite(vote.voterDoneCount)
    ? vote.voterDoneCount
    : ballotDoneCount(vote, (vote.eligibleVoterIds || living.map((player) => player.id)).filter((id) => findPlayer(id)?.alive));
  if (vote.status === "active" && vote.seconds <= 0) return "표를 세고 있습니다.";
  return `투표 완료 ${done} / ${living.length}명`;
}
// 한 번 제안한 사람이 다시 제안할 수 있을 때까지 남은 초
function voteRestSeconds(game = state.game) { return Math.max(0, Math.ceil((Number(game?.proposeClientReadyAt || 0) - Date.now()) / 1000)); }
function updateVoteStatusLine() {
  document.querySelectorAll("#voteAppBody [data-vote-status]").forEach((line) => {
    const text = voteStatusText();
    if (line.textContent !== text) line.textContent = text;
  });
}
// 보안 설정(CSP)이 HTML 안의 style 속성을 막으므로, 참가자 색은 그린 뒤에 스크립트로 넣는다.
function applyUiColors(root) {
  root?.querySelectorAll("[data-ui-color]").forEach((element) => {
    const separator = element.dataset.uiColor.indexOf(":");
    element.style.setProperty(element.dataset.uiColor.slice(0, separator), element.dataset.uiColor.slice(separator + 1));
  });
}
// 내용이 그대로면 다시 그리지 않는다. 누르던 버튼이 바뀌거나 화면이 깜빡이지 않게 한다.
function setMarkup(element, markup) {
  if (!element || (element.renderedMarkup === markup && element.childNodes.length)) return false;
  element.innerHTML = markup;
  element.renderedMarkup = markup;
  LANG.apply(element);
  applyUiColors(element);
  return true;
}
// 바뀐 곳만 고쳐 그린다. 입력칸을 새로 만들면 치던 한글이 끊겨 초성만 남으므로, 같은 자리의 요소는 그대로 둔다.
function patchChildren(current, next) {
  // append와 replaceWith는 노드를 옮겨 오므로 next의 개수가 줄어든다. 처음 개수를 따로 둔다.
  const nodes = [...next.childNodes];
  nodes.forEach((node, index) => {
    // 순서만 바뀐 줄은 옮긴다. 새로 만들면 얼굴 그림이 깜빡인다.
    const row = node.dataset?.row, moved = row && current.childNodes[index]?.dataset?.row !== row && [...current.children].find((child, place) => place > index && child.dataset.row === row);
    if (moved) current.insertBefore(moved, current.childNodes[index]);
    const old = current.childNodes[index];
    if (!old) current.append(node);
    // 사람마다 다른 줄(data-row)은 고쳐 쓰지 않고 통째로 바꾼다. 누르는 사이에 다른 사람의 단추로 바뀌지 않게 한다.
    else if (old.nodeName !== node.nodeName || old.id !== node.id || old.dataset?.row !== node.dataset?.row) old.replaceWith(node);
    else if (node.nodeType !== Node.ELEMENT_NODE) { if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue; }
    else {
      for (const { name } of [...old.attributes]) if (name !== "style" && !name.startsWith("data-scroll") && !node.hasAttribute(name)) old.removeAttribute(name);
      for (const { name, value } of node.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
      patchChildren(old, node);
    }
  });
  while (current.childNodes.length > nodes.length) current.lastChild.remove();
}
// 지도의 핀은 달라진 것만 새로 그린다. 1초에 두 번씩 통째로 만들면 그림이 깜빡이고 물결이 끊긴다.
function patchPins(layer, markup) {
  const holder = document.createElementNS("http://www.w3.org/2000/svg", "g"), kept = new Map();
  holder.innerHTML = markup;
  for (const node of [...layer.children]) if (node.pinMarkup) kept.set(node.pinMarkup, [...(kept.get(node.pinMarkup) || []), node]); else node.remove();
  const list = [...holder.children].map((node) => {
    const raw = node.outerHTML, old = kept.get(raw)?.shift();
    if (old) return old;
    node.pinMarkup = raw;
    node.style.setProperty("--fx-phase", `${-Math.round(performance.now() % 2_400)}ms`);
    node.style.setProperty("--fx-phase-route", `${-Math.round(performance.now() % 1_200)}ms`);
    return node;
  });
  for (const rest of kept.values()) for (const node of rest) node.remove();
  let next = layer.firstChild;
  for (const node of list) if (node === next) next = next.nextSibling; else layer.insertBefore(node, next);
}
function patchMarkup(element, view, markup) {
  if (element.renderedView !== view) { element.renderedView = view; return setMarkup(element, markup); }
  if (element.renderedMarkup === markup && element.childNodes.length) return false;
  const template = document.createElement("template");
  template.innerHTML = markup;
  LANG.apply(template.content);
  patchChildren(element, template.content);
  element.renderedMarkup = markup;
  applyUiColors(element);
  return true;
}
// 쓰던 글은 그림에 넣지 않고 입력칸에 따로 넣는다.
function keepFieldText(id, text) {
  const field = $(id);
  if (field && field.value !== text) field.value = text;
}
function renderVoteApp() {
  const game = state.game;
  if (!game) return;
  const vote = game.voteState;
  const me = currentPlayer();
  const body = $("voteAppBody");
  const clock = $("voteAppClock");
  const bodyViewport = captureFeedViewport(body);
  const previousVoteChatFeed = body.querySelector(".vote-chat-feed");
  const voteChatViewport = previousVoteChatFeed ? captureFeedViewport(previousVoteChatFeed) : null;
  document.querySelector(".phone")?.classList.toggle("phone-voting-active", vote.status === "active" && !game.ended);
  clock.textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
  if (game.ended) { patchMarkup(body, "ended", '<div class="vote-empty-card"><b>투표가 종료되었습니다</b><p>이번 게임은 끝났습니다.</p></div>'); return; }
  if (game.phase !== "live") { patchMarkup(body, "waiting", '<div class="vote-empty-card"><b>게임 중에 투표할 수 있습니다</b></div>'); return; }
  if (vote.status === "draft") {
    // 나를 잘못 지목하지 않게 내 이름은 목록에서 뺀다.
    const candidates = game.players.filter((player) => player.alive && player.id !== state.userId).map((player) => `<label class="vote-nominee-option" data-vote-nominee="${esc(player.id)}"><input type="radio" name="voteNominee" value="${esc(player.id)}" ${vote.draft.nominees.includes(player.id) ? "checked" : ""} /><span>${esc(player.nickname)}</span></label>`).join("");
    patchMarkup(body, "draft", `<div class="vote-intro"><b>투표 제안</b><p>마피아로 의심되는 사람을 고르고 이유를 적어 주세요.</p></div><div class="vote-nominee-list">${candidates}</div><label class="vote-evidence-label" for="voteEvidenceText">의심하는 이유</label><textarea id="voteEvidenceText" maxlength="300" placeholder="예: 사건 시각에 현장 근처에 있었음"></textarea><button type="button" class="vote-primary-button" data-vote-submit>투표 제안</button><button type="button" class="vote-secondary-button vote-cancel-button" data-vote-cancel>취소</button>`);
    keepFieldText("voteEvidenceText", vote.draft.evidenceText || "");
    return;
  }
  if (vote.status === "proposal") {
    const nominees = vote.draft.nominees.map((id) => findPlayer(id)?.nickname || "참가자").join(" · ");
    patchMarkup(body, "proposal", `<div class="vote-intro vote-proposal-intro"><b>투표 제안</b><p data-vote-status></p></div><div class="vote-evidence-card"><b>지목 대상</b><p>${esc(nominees)}</p>${vote.draft.evidenceText ? `<p${writtenMark()}>${esc(vote.draft.evidenceText)}</p>` : ""}</div>${vote.approvals.has(me.id) ? '<div class="vote-approved-note">찬성했습니다.</div>' : me.alive ? '<button type="button" class="vote-primary-button" data-vote-approve>찬성하기</button>' : '<div class="vote-empty-card">탈락한 참가자는 투표 제안에 찬성할 수 없습니다.</div>'}`);
    updateVoteStatusLine();
    return;
  }
  if (vote.status === "active") {
    const isPolitician = me.jobId === "politician";
    const maxBallots = isPolitician ? 2 : 1;
    const ownBallot = vote.ballots.get(me.id);
    const ownChoices = ballotChoices(ownBallot);
    const ownDone = ballotDone(ownBallot);
    const remainingBallots = Math.max(0, maxBallots - ownChoices.length);
    const politicianControls = isPolitician
      ? `<div class="politician-vote-power" data-feed-scroll-key="vote-politician"><b>정치인 투표권</b><span>${ownChoices.length} / ${maxBallots}표 사용 · ${ownDone ? "투표 완료" : `남은 ${remainingBallots}표`}</span>${!ownDone && ownChoices.length > 0 ? '<button type="button" class="vote-secondary-button" data-vote-finish>선택 완료</button>' : ""}</div>`
      : "";
    const candidates = vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => {
      const player = findPlayer(id);
      const tally = ballotTally(vote.ballots, id);
      const mine = ownChoices.filter((choice) => choice === id).length;
      const canChoose = me.alive && !ownDone && remainingBallots > 0 && !game.ended;
      const candidateColor = player ? playerUiColor(player.id, state.room?.members || game.players) : "#286fb4";
      return `<button type="button" class="vote-candidate-button ${mine ? "selected" : ""}" data-ui-color="--player-color:${candidateColor}" data-vote-ballot="${esc(id)}" ${canChoose ? "" : "disabled"}><span>${esc(player?.nickname || "참가자")}${mine ? ` · 내 표 ${mine}` : ""}</span><b>${tally}표</b></button>`;
    }).join("");
    const skipTally = ballotTally(vote.ballots, SKIP_BALLOT);
    const mySkipCount = ownChoices.filter((choice) => choice === SKIP_BALLOT).length;
    const canChoose = me.alive && !ownDone && remainingBallots > 0 && !game.ended;
    const skipButton = `<button type="button" class="vote-candidate-button vote-skip-button ${mySkipCount ? "selected" : ""}" data-vote-ballot="${SKIP_BALLOT}" ${canChoose ? "" : "disabled"}><span>투표 건너뛰기${mySkipCount ? ` · 내 표 ${mySkipCount}` : ""}</span><b>${skipTally}표</b></button>`;
    const messages = (game.voteChat || []).map((message) => {
      const identity = message.authorId === "system" ? "" : avatarMarkup(message.nickname, message.avatarUrl, "vote-chat-avatar", message.frame, playerUiColor(message.authorId), message.look);
      const scrollKey = String(message.id || `${message.at || 0}-${message.authorId || message.nickname || ""}-${message.text || ""}`);
      return `<article class="vote-chat-message" data-feed-scroll-key="${esc(scrollKey)}">${identity}<div class="vote-chat-message-copy"><b>${nameMark(message.nickname, message.look)}</b><p${message.authorId === "system" ? "" : writtenMark()}>${esc(message.text)}</p></div></article>`;
    }).join("");
    const redrawn = patchMarkup(body, "active", `<div class="vote-intro vote-active-intro" data-feed-scroll-key="vote-intro"><b>${canChoose ? isPolitician ? "두 표를 나눠 투표할 수 있습니다" : "지목하거나 건너뛰세요" : "투표 진행 중"}</b><p data-vote-status></p><small>한쪽에 과반 표가 모이면 바로 끝납니다.</small></div><div class="vote-evidence-card" data-feed-scroll-key="vote-evidence"><b>지목 대상</b><p>${esc(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => findPlayer(id)?.nickname || "참가자").join(" · ") || "없음")}</p>${vote.draft.evidenceText ? `<p${writtenMark()}>${esc(vote.draft.evidenceText)}</p>` : ""}</div>${politicianControls}<div class="vote-candidate-list" data-feed-scroll-key="vote-candidates">${candidates}${skipButton}</div><div class="vote-chat-box" data-feed-scroll-key="vote-chat-box"><b>투표 토론</b><div class="vote-chat-feed">${messages || '<small>아직 메시지가 없습니다.</small>'}</div>${me.alive ? `<form id="voteChatForm"><input id="voteChatInput" maxlength="240" placeholder="의견을 입력하세요" autocomplete="off" /><button type="submit">보내기</button></form>` : '<small>탈락해서 투표와 토론에는 참여할 수 없습니다.</small>'}</div>${ownDone ? `<div class="vote-approved-note" data-feed-scroll-key="vote-approved">내 투표 ${ownChoices.length}표가 반영되었습니다.</div>` : ""}`);
    keepFieldText("voteChatInput", state.voteChatDraft);
    updateVoteStatusLine();
    if (!redrawn) return;
    restoreFeedViewport(body, bodyViewport, "top");
    const nextVoteChatFeed = body.querySelector(".vote-chat-feed");
    restoreFeedViewport(nextVoteChatFeed, voteChatViewport || captureFeedViewport(nextVoteChatFeed), "bottom", "bottom");
    return;
  }
  const retry = vote.attemptsUsed < (vote.maxAttempts || 2);
  const remainingAttempts = Math.max(0, (vote.maxAttempts || 2) - vote.attemptsUsed), rest = voteRestSeconds(game);
  patchMarkup(body, "idle", `<div class="vote-intro"><b>투표 기회 ${remainingAttempts}번 남음</b><p>${voteThreshold()}명이 찬성하면 투표가 시작됩니다. 탈락한 사람이 없으면 기회는 줄지 않습니다.</p></div>${vote.lastResult ? `<div class="vote-result-note">${esc(vote.lastResult)}</div>` : ""}${me.alive && me.role === "mafia" ? '<div class="vote-empty-card"><b>마피아는 투표를 제안할 수 없습니다</b><p>시민이 투표를 열면 표를 던질 수 있습니다.</p></div>' : retry && me.alive ? rest ? `<div class="vote-empty-card"><b>${formatTimer(rest)} 뒤에 다시 제안할 수 있습니다</b></div>` : `<button type="button" class="vote-primary-button" data-vote-open>투표 제안하기 · ${remainingAttempts}번 남음</button>` : '<div class="vote-empty-card"><b>지금은 투표를 열 수 없습니다</b></div>'}`);
}

function renderVoteResultApp() {
  const vote = state.game?.voteState, target = findPlayer(vote?.lastOutcome?.targetId), kind = target ? vote.lastOutcome.kind : "";
  const left = Math.max(0, (vote?.maxAttempts || 2) - (vote?.attemptsUsed || 0)), note = vote?.lastResult || "투표 결과를 기다리는 중입니다.";
  // 누구였는지를 가장 크게, 다음에 무엇을 하는지를 그 아래에 적는다.
  setMarkup($("voteResultWindowText"), target
    ? `<span class="vote-verdict is-${kind}">${avatarMarkup(target.nickname, target.avatarUrl, "vote-verdict-face", target.frame, playerUiColor(target.id), target.look, target.side)}<span><b>${esc(target.nickname)}</b><strong>${kind === "mafia" ? "마피아였습니다" : "시민이었습니다"}</strong></span></span><span class="vote-verdict-next"><b>${kind === "mafia" ? "마피아를 찾아냈습니다." : "마피아는 아직 남아 있습니다."}</b><small>투표 기회 ${left}번 남음</small></span>`
    : `<span class="vote-verdict-next"><b>${esc(note)}</b><small>투표 기회 ${left}번 남음</small></span>`);
}

function renderRulesApp() {
  const body = $("rulesAppBody");
  if (body) {
    body.innerHTML = buildRulesMarkup();
    body.scrollTop = 0;
    body.scrollLeft = 0;
  }
}

function formatTimer(seconds) { return `${String(Math.max(0, Math.floor(seconds / 60))).padStart(2, "0")}:${String(Math.max(0, seconds % 60)).padStart(2, "0")}`; }
function renderBlockList() {
  if (!state.game) return;
  const me = currentPlayer();
  const entries = [...me.blocks].map((id) => findPlayer(id)).filter(Boolean);
  $("blockList").innerHTML = entries.length ? entries.map((player) => `<div class="block-list-row"><span class="post-avatar">${esc(avatarLetter(player.nickname))}</span><span>${esc(player.nickname)}</span><button data-unblock-user="${esc(player.id)}">차단 해제</button></div>`).join("") : `<div class="empty-block-list">아직 차단한 사람이 없습니다.</div>`;
}

function blockPlayer(playerId) {
  const me = currentPlayer();
  const target = findPlayer(playerId);
  if (!state.game || state.game.ended || !me || !target || target.id === me.id) return;
  if (isOnlineRoom()) { onlineGameAction("block", { targetId: playerId }); return; }
  if (me.blocks.has(playerId)) {
    me.blocks.delete(playerId);
    toast(`${target.nickname}님의 차단을 해제했습니다.`);
  } else {
    me.blocks.add(playerId);
    toast(`${target.nickname}님을 차단했습니다.`);
  }
  renderGame();
}

function endGame(winner, detail) {
  if (!state.game || state.game.ended) return;
  state.game.ended = true;
  state.game.outcome = winner;
  clearInterval(state.game.timerId);
  const player = currentPlayer();
  const playerWon = (player.role === "mafia" && winner === "mafia") || (player.role === "citizen" && winner === "citizen");
  const points = playerWon ? (winner === "mafia" ? 100 : 20) : 0;
  if (points) {
    let scores = {};
    try { scores = JSON.parse(storeRead("blockout_scores", "{}")); } catch { scores = {}; }
    scores[state.userId] = Number(scores[state.userId] || 0) + points;
    storeWrite("blockout_scores", JSON.stringify(scores));
  }
  audit("game.finish");
  renderGame();
  const roleRows = state.game.players.map((item) => `<div class="modal-choice"><span>${esc(item.nickname)}</span><strong>${item.role === "mafia" ? "마피아" : "시민"}</strong></div>`).join("");
  const winnerText = winner === "mafia" ? "마피아 팀 승리" : winner === "citizen" ? "시민 팀 승리" : "무승부 · 게임 종료";
  const showResult = () => {
    showScreen("lobbyScreen");
    renderLobby();
    openModal({ title: winnerText, kicker: "MATCH RESULT / ROLE REVEAL", body: `<p>${esc(detail)}</p><p>${playerWon ? `내 점수 <strong>+${points}</strong>` : "이번 판 점수는 오르지 않았습니다."}</p><div class="modal-list">${roleRows}</div>`, confirmText: "대기실로", hideCancel: true, onConfirm: () => { showScreen("lobbyScreen"); renderLobby(); } });
  };
  if (state.screen === "gameScreen") queueGameCutin("end", winnerText, showResult, playerWon ? "win" : "lose");
  else showResult();
}

// 방 이름을 정하지 않아도 되도록 그 스타일에 어울리는 이름을 적어 둔다.
const ROOM_NAMES = {
  classic: "막차 뒤 모임|After the Last Bus|終バスのあと", horror: "산장의 밤|Night at the Lodge|山荘の夜", pink: "간식 시간|Snack Time|おやつの時間", cyber: "네온 골목|Neon Alley|ネオン横丁",
  dungeon: "횃불 원정대|Torch Party|たいまつ遠征隊", pirate: "난파선 항구|Shipwreck Harbor|難破船の港", space: "긴급 회의실|Emergency Deck|緊急会議室", dev: "새벽 배포|Midnight Deploy|深夜デプロイ",
};
async function startNewRoomModal(values = {}) {
  const initialName = values.name || ROOM_NAMES[uiStyle()].split("|")[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))];
  const isSecretInitially = Boolean(values.secret);
  openModal({
    title: "방 만들기",
    kicker: "방 설정",
    body: `<p>방 이름을 정하고 친구를 초대하세요.</p><label class="section-kicker" for="newRoomName">방 이름</label><input class="modal-input" id="newRoomName" maxlength="28" value="${esc(initialName)}" autocomplete="off" /><label class="room-secret-toggle"><input type="checkbox" id="newRoomSecret" ${isSecretInitially ? "checked" : ""} /><span><b>비밀방</b><small>방 목록에 보이지만, 비밀번호를 아는 사람만 들어올 수 있습니다.</small></span></label><div id="newRoomPasswordField" class="room-secret-password ${isSecretInitially ? "" : "hidden"}"><label class="section-kicker" for="newRoomCode">참가 비밀번호</label><input class="modal-input" id="newRoomCode" ${ROOM_CODE_INPUT} ${isSecretInitially ? "" : "disabled"} /><small>비밀방 링크를 받은 참가자에게 비밀번호를 알려주세요.</small></div>`,
    confirmText: "방 만들기",
    onConfirm: () => {
      const name = $("newRoomName")?.value.trim();
      const secret = Boolean($("newRoomSecret")?.checked);
      const password = $("newRoomCode")?.value || "";
      if (!name) { toast("방 이름을 입력해 주세요."); startNewRoomModal({ name: initialName, secret }); return; }
      if (secret && (password.length < 4 || password.length > 32)) {
        toast("비밀방 비밀번호는 4~32자로 입력해 주세요.");
        startNewRoomModal({ name, secret });
        return;
      }
      newRoom(name, { secret, password });
    },
  });
  $("newRoomSecret")?.addEventListener("change", (event) => {
    const enabled = event.currentTarget.checked;
    $("newRoomPasswordField")?.classList.toggle("hidden", !enabled);
    const password = $("newRoomCode");
    if (password) {
      password.disabled = !enabled;
      if (!enabled) password.value = "";
      else password.focus();
    }
  });
  $("newRoomName")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); $("modalConfirm").click(); }
  });
  $("newRoomName")?.focus();
}

function continueToMatchmaking() {
  renderRoomList();
  if (isOnlineRoom()) { showScreen("lobbyScreen"); renderLobby(); return; }
  showScreen("roomsScreen");
  audit("session.join", null);
}

async function saveParticipationConsent() {
  try {
    const response = await fetch("/api/consent", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepted: true }) });
    if (!response.ok) throw new Error("consent endpoint unavailable");
    storeWrite("blockout_participation_consent_v1", "true");
    const result = await response.json();
    if (result.storage !== "supabase") toast("저장했습니다. 서버가 다시 켜지면 지워질 수 있습니다.");
    return result.storage === "supabase";
  } catch {
    storeWrite("blockout_participation_consent_v1", "true");
    toast("저장 서버에 연결하지 못해 이 브라우저에서만 기억합니다.");
    return false;
  }
}

// 참여 기록 안내에 동의한 사람만 next로 넘어간다.
async function enterMatchmaking(next = continueToMatchmaking) {
  if (state.matchmakingPending) return;
  state.matchmakingPending = true;
  try {
    let status = null;
    try {
      const response = await fetch("/api/consent/status", { cache: "no-store", credentials: "same-origin" });
      if (response.ok) status = await response.json();
    } catch { /* static preview fallback */ }
    if (status?.consented) {
      if (state.googleProfile && !status.matches?.google) await saveParticipationConsent();
      else if (!status.matches?.ip && status.matches?.google) await saveParticipationConsent();
      next();
      return;
    }
    if (storeRead("blockout_participation_consent_v1", "false") === "true") {
      await saveParticipationConsent();
      next();
      return;
    }
    openModal({
      title: "참여 기록 안내",
      kicker: "ONLINE PLAY / PARTICIPATION LOG",
      body: `<p>온라인 대전 운영과 사후 분쟁 확인을 위해 참여 시각·방 코드·닉네임·접속 IP를 기록합니다. 참여 기록은 기본 30일 뒤 삭제됩니다. 채팅은 신고된 말만 90일 보관합니다.</p><p>동의 여부는 접속 IP와 연결된 Google 계정 기준으로 기억해 같은 IP 또는 같은 Google 계정에서는 다시 묻지 않습니다. 식별 값은 서버에서 해시해 저장합니다.</p><p>Google 계정을 연결하면 닉네임, 게임 포인트, 티어, 미션과 얻은 직업, 프로필 테두리를 계정별로 저장합니다.</p><p>방문 통계를 보려고 Google 태그(쿠키)를 사용합니다.</p><p><a href="./privacy.html#${LANG.code}" target="_blank" rel="noopener">개인정보 처리방침</a></p><label class="modal-choice"><input id="auditNoticeCheck" type="checkbox" /> 내용을 확인했습니다.</label>`,
      confirmText: "확인하고 계속",
      onConfirm: async () => {
        if (!$('auditNoticeCheck')?.checked) { toast("‘내용을 확인했습니다’에 체크해 주세요."); return; }
        await saveParticipationConsent();
        next();
      },
    });
  } finally {
    state.matchmakingPending = false;
  }
}

// 규칙은 핵심 네 단계만 먼저 보여 주고, 나머지는 궁금한 질문을 눌러 펼쳐 본다.
const RULE_QUESTIONS = [
  ["사건이 나면 무엇부터 하나요?", ["[SNS]를 엽니다. 행인이 쓴 글에 사건이 난 시각과 장소가 있습니다.", "[참가자]에서 그때 그곳에 있던 사람을 찾습니다. 위치는 저절로 기록됩니다.", "250m 안에 있는 사람은 지도에 지금 위치가 보입니다. 누구인지는 나오지 않습니다.", "지도에는 2분 안에 일어난 가장 최근 사건 하나가 표시됩니다. 멀리 있는 사람의 기록은 최대 3분마다 새로 남고, 탈락한 사람의 기록도 볼 수 있습니다."], "alarm"],
  ["투표는 어떻게 하나요?", ["[투표]에서 한 사람을 지목하고 이유를 적어 제안합니다.", "살아 있는 사람 5명 중 2명꼴로 찬성하면 투표가 열립니다. 몇 명이 필요한지는 투표 창에 나옵니다.", "살아 있는 사람의 절반이 넘는 표를 받으면 탈락합니다. 그 사람이 마피아였다면 모두에게 알려 줍니다.", "투표 기회는 한 판에 마피아 1명당 2번입니다. 탈락한 사람이 없으면 기회는 줄지 않습니다.", "투표는 시민만 제안할 수 있습니다. 누가 제안했는지는 나오지 않습니다.", "한 번 제안한 사람은 5분 뒤에 다시 제안할 수 있습니다. 누가 암살당하면 바로 제안할 수 있습니다."], "vote"],
  ["다른 곳으로 어떻게 가나요?", ["[지도]에서 가고 싶은 곳을 누르고 [이동]을 누르면 버스가 출발합니다.", "멀수록 오래 걸립니다. 걸리는 시간은 출발하기 전에 보입니다.", "가는 동안에는 지도 아래에 남은 시간이 나옵니다."], "bus"],
  ["마피아는 무엇을 할 수 있나요?", ["모두의 위치를 실시간으로 보고, 버스도 조금 더 빠릅니다. 대신 250m 안의 시민에게는 자신이 빨간 핀으로 보입니다. 이름은 보이지 않습니다.", "20m 안에 있는 시민을 암살합니다. 버스를 타고 지나가는 시민도 암살할 수 있습니다. 한 번 암살하면 1분을 기다려야 합니다.", "다른 참가자 곁으로 순간이동합니다. 6분마다 한 번 쓸 수 있습니다."], "knife"],
  ["마피아는 왜 들키나요?", ["가까이 있던 사람이 암살을 보면 SNS에 글이 올라갑니다. 행인은 글이 올라오기 전에 막을 수 있고, 행인을 암살한 일은 목격되지 않습니다.", "암살할 때마다 옷에 피가 쌓입니다. 많이 묻을수록 눈에 잘 띄니 화장실에서 씻으세요.", "암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있습니다."], "eye"],
  ["시설에서는 무엇을 하나요?", ["전력 관리소: 마피아가 정전을 일으킵니다. 정전 동안 시민은 멀리 있는 사람을 볼 수 없습니다. 시민은 여기서 고칠 수 있습니다.", "상수도 관리소: 시민이 물을 끊습니다. 그동안 마피아는 피를 씻지 못합니다.", "정비소: 시민이 타이어를 갈 때마다 버스가 조금씩 빨라집니다.", "식당: 시민이 순두부를 먹으면, 자신을 암살한 마피아에게 피가 더 많이 묻습니다.", "교회: 시민이 기도하면 자신의 위치가 더 자주 기록됩니다.", "코인: 지도의 골드가 있는 곳에 가면 얻습니다. 1개를 쓰면 정비소, 식당, 교회 가운데 한 곳에서 5번 한 만큼 강해집니다.", "해킹, 수리, 물 끊기, 씻기는 끝나기 전에 자리를 떠나면 취소됩니다."], "place"],
  ["직업은 어떻게 얻나요?", ["12개는 처음부터 고를 수 있습니다. 나머지는 [직업 도감]에 적힌 미션을 끝내면 얻습니다.", "직업을 [랜덤]으로 두면 아직 얻지 못한 직업도 나올 수 있습니다.", "[직업 도감]에서 모든 직업의 모습과 능력을 볼 수 있습니다."], "job"],
  ["랭킹전은 무엇인가요?", ["[빠른 매치]를 누르면 12명이 모여 30분 동안 합니다. 마피아는 2명이고, 자리가 남으면 티어에 맞는 봇이 들어옵니다.", "시작하기 전에 돌아가며 직업을 하나씩 금지하고, 각자 직업과 시작 위치를 고릅니다. 한 직업은 한 명만 할 수 있고, 누가 골랐는지는 보이지 않습니다.", "이기면 점수가 오릅니다. 골드부터는 지면 점수가 깎이고, 티어가 높을수록 많이 깎입니다.", "티어는 브론즈, 실버, 골드, 플래티넘, 다이아, 마스터 순서입니다.", "실버부터는 가끔 봇 대신 보스 한 명이 들어옵니다. 다른 봇보다 한 티어 더 똑똑합니다.", "살아 있을 때 나가면 진 것보다 점수가 더 깎입니다."], "trophy"],
  ["AUTO 모드는 무엇인가요?", ["켜져 있으면 채팅을 뺀 나머지 조작을 AI가 대신합니다. 처음에는 켜져 있고, [설정]에서 끌 수 있습니다.", "식당, 정비소, 교회에서 직접 조작하는 동안에는 AI가 멈춥니다.", "게임 중에는 화면 맨 아래의 [AUTO 모드]를 눌러 켜고 끕니다. 그 판에만 적용됩니다.", "랭킹전에서는 브론즈 티어만 쓸 수 있습니다."], "auto"],
  ["이기는 조건을 정확히 알고 싶어요", ["시민: 투표로 마피아를 모두 찾아내거나, 시간이 끝날 때까지 버티면 이깁니다.", "마피아: 시민 수가 마피아 수와 같아지거나 더 적어지면 이깁니다."], "win"],
];
// 질문 앞의 작은 그림: 바탕색과 12×12 점 그림
const RULE_ICONS = {
  alarm: ["#b3261e", "M5 0h2v1h-2zM2 1h1v1h-1zM5 1h2v1h-2zM9 1h1v1h-1zM3 2h1v1h-1zM8 2h1v1h-1zM4 4h4v1h-4zM3 5h6v1h-6zM0 6h1v1h-1zM3 6h6v1h-6zM11 6h1v1h-1zM3 7h6v1h-6zM3 8h6v1h-6zM1 10h10v1h-10zM1 11h10v1h-10z"],
  vote: ["#6d44b8", "M10 1h2v1h-2zM9 2h2v1h-2zM8 3h2v1h-2zM0 4h2v1h-2zM7 4h2v1h-2zM1 5h2v1h-2zM6 5h2v1h-2zM2 6h2v1h-2zM5 6h2v1h-2zM3 7h3v1h-3zM4 8h1v1h-1zM0 10h12v1h-12zM0 11h12v1h-12z"],
  bus: ["#1c6fb8", "M1 1h10v1h-10zM1 2h1v1h-1zM4 2h1v1h-1zM7 2h1v1h-1zM10 2h1v1h-1zM1 3h1v1h-1zM4 3h1v1h-1zM7 3h1v1h-1zM10 3h1v1h-1zM1 4h1v1h-1zM4 4h1v1h-1zM7 4h1v1h-1zM10 4h1v1h-1zM1 5h10v1h-10zM1 6h10v1h-10zM1 7h1v1h-1zM3 7h6v1h-6zM10 7h1v1h-1zM1 8h10v1h-10zM2 9h2v1h-2zM8 9h2v1h-2zM2 10h2v1h-2zM8 10h2v1h-2z"],
  knife: ["#7a1f1f", "M10 0h2v1h-2zM9 1h3v1h-3zM8 2h3v1h-3zM7 3h3v1h-3zM6 4h3v1h-3zM5 5h3v1h-3zM0 6h1v1h-1zM4 6h3v1h-3zM0 7h2v1h-2zM3 7h3v1h-3zM1 8h4v1h-4zM2 9h3v1h-3zM1 10h2v1h-2zM4 10h2v1h-2zM0 11h2v1h-2zM5 11h1v1h-1z"],
  eye: ["#b4531a", "M3 2h6v1h-6zM2 3h1v1h-1zM9 3h1v1h-1zM1 4h1v1h-1zM4 4h4v1h-4zM10 4h1v1h-1zM0 5h1v1h-1zM3 5h2v1h-2zM7 5h2v1h-2zM11 5h1v1h-1zM0 6h1v1h-1zM3 6h2v1h-2zM7 6h2v1h-2zM11 6h1v1h-1zM1 7h1v1h-1zM4 7h4v1h-4zM10 7h1v1h-1zM2 8h1v1h-1zM9 8h1v1h-1zM3 9h6v1h-6z"],
  place: ["#2f7d46", "M5 0h2v1h-2zM4 1h4v1h-4zM3 2h6v1h-6zM2 3h8v1h-8zM1 4h10v1h-10zM0 5h12v1h-12zM1 6h10v1h-10zM1 7h2v1h-2zM5 7h2v1h-2zM9 7h2v1h-2zM1 8h2v1h-2zM5 8h2v1h-2zM9 8h2v1h-2zM1 9h10v1h-10zM1 10h4v1h-4zM7 10h4v1h-4zM1 11h4v1h-4zM7 11h4v1h-4z"],
  job: ["#1d5fa0", "M4 0h4v1h-4zM3 1h6v1h-6zM3 2h6v1h-6zM3 3h6v1h-6zM4 4h4v1h-4zM2 6h8v1h-8zM1 7h10v1h-10zM1 8h10v1h-10zM1 9h2v1h-2zM4 9h4v1h-4zM9 9h2v1h-2zM1 10h2v1h-2zM4 10h4v1h-4zM9 10h2v1h-2z"],
  trophy: ["#97690a", "M2 0h8v1h-8zM0 1h12v1h-12zM0 2h1v1h-1zM2 2h8v1h-8zM11 2h1v1h-1zM0 3h1v1h-1zM2 3h8v1h-8zM11 3h1v1h-1zM1 4h10v1h-10zM3 5h6v1h-6zM4 6h4v1h-4zM5 7h2v1h-2zM5 8h2v1h-2zM4 9h4v1h-4zM3 10h6v1h-6zM3 11h6v1h-6z"],
  auto: ["#4a5a68", "M5 0h2v1h-2zM5 1h2v1h-2zM2 2h8v1h-8zM1 3h10v1h-10zM1 4h2v1h-2zM5 4h2v1h-2zM9 4h2v1h-2zM1 5h2v1h-2zM5 5h2v1h-2zM9 5h2v1h-2zM1 6h10v1h-10zM1 7h3v1h-3zM8 7h3v1h-3zM2 8h8v1h-8zM4 9h4v1h-4zM1 10h10v1h-10zM1 11h10v1h-10z"],
  win: ["#0f5a28", "M1 0h2v1h-2zM1 1h8v1h-8zM1 2h10v1h-10zM1 3h10v1h-10zM1 4h10v1h-10zM1 5h8v1h-8zM1 6h2v1h-2zM1 7h2v1h-2zM1 8h2v1h-2zM1 9h2v1h-2zM0 10h4v1h-4zM0 11h4v1h-4z"],
};
function buildRulesMarkup() {
  const icon = ([color, path]) => `<svg class="howto-icon" viewBox="-2 -2 16 16" shape-rendering="crispEdges" aria-hidden="true"><path fill="${color}" d="M-2-2h16v16H-2z"/><path fill="#fff" d="${path}"/></svg>`;
  // [버튼 이름]은 단추 모양으로 보여 준다.
  const words = (text) => esc(text).replace(/\[([^\]]+)\]/g, "<b>$1</b>");
  // "정비소: 설명"은 앞의 이름을 이름표로 떼어 보여 준다.
  const line = (text) => {
    const [, name, rest] = /^([^:：]{1,24}?)\s?[:：]\s?(.+)$/s.exec(LANG.t(text)) || [];
    if (!name) return `<li><p>${words(LANG.t(text))}</p></li>`;
    const side = text.startsWith("시민:") ? " citizen" : text.startsWith("마피아:") ? " mafia" : "";
    return `<li class="named"><strong class="howto-name${side}">${esc(name)}</strong><p>${words(rest[0].toUpperCase() + rest.slice(1))}</p></li>`;
  };
  return `<div class="howto-sides"><section class="howto-citizen"><h3>시민</h3><p>마피아를 모두 찾아 투표로 맞히세요.</p></section><section class="howto-mafia"><h3>마피아</h3><p>들키지 않고 시민을 줄이세요.</p></section></div>
    <h3 class="howto-heading">한 판은 이렇게 흘러갑니다</h3>
    <ol class="howto-flow"><li><b>사건</b><p>마피아가 시민을 암살합니다.</p></li><li><b>단서</b><p>SNS에서 시각과 장소를 보고, 참가자 기록에서 그때 그곳에 있던 사람을 찾습니다.</p></li><li><b>대화</b><p>채팅으로 물어보고, 말이 기록과 맞는지 봅니다.</p></li><li><b>투표</b><p>이유를 적어 지목하고 투표합니다.</p></li></ol>
    <h3 class="howto-heading">궁금한 것을 눌러 보세요</h3>
    <div class="howto-questions">${RULE_QUESTIONS.map(([question, answers, art]) => `<details name="howto-question"><summary>${icon(RULE_ICONS[art])}<span>${esc(question)}</span></summary><ul>${answers.map(line).join("")}</ul></details>`).join("")}</div>`;
}

function showRules() {
  openModal({ title: "게임 규칙", kicker: "한눈에 보기", body: buildRulesMarkup(), confirmText: "직접 해 보기", cancelText: "닫기", onConfirm: openTutorialPicker });
}

function showCredits() {
  openModal({ title: "에셋과 외부 자료 출처", kicker: "CREDITS / ATTRIBUTION", body: `<div data-plain><p><strong>픽셀 표시 글꼴:</strong> Neo둥근모 (NeoDunggeunmo), Dalgona (Eunbin Jeong), SIL Open Font License 1.1. 제목과 짧은 화면 이름에 사용하며, 라이선스 전문은 assets/fonts/LICENSE-NeoDunggeunmo.txt에 있습니다.</p><p><strong>일본어 글꼴:</strong> DotGothic16 (Fontworks), SIL Open Font License 1.1. 게임에 나오는 글자만 담았으며, 라이선스 전문은 assets/fonts/LICENSE-DotGothic16.txt에 있습니다.</p><p><strong>화면 스타일 글꼴:</strong> Black Han Sans, Do Hyeon, Dokdo, Gugi, Jua, Nanum Gothic Coding, Pretendard, Song Myung, Hahmlet. 모두 SIL Open Font License 1.1이며, 라이선스 전문은 assets/fonts 폴더에 있습니다.</p><p><strong>픽셀 그림:</strong> 직업과 지도 그림은 이 게임을 위해 직접 만들었습니다.</p><p><strong>캐릭터, 보스, 음식, 자동차 그림:</strong> AI 그림 도구 <a href="https://huggingface.co/circlestone-labs/Anima" target="_blank" rel="noopener noreferrer">Anima</a> (CircleStone Labs)로 그리고 다듬었습니다. 만든 그림은 상업적으로도 쓸 수 있습니다. 실제 인물이나 다른 작품의 캐릭터가 아닙니다.</p><p><strong>배경과 재질:</strong> <a href="https://polyhaven.com" target="_blank" rel="noopener noreferrer">Poly Haven</a>의 사진, 재질, 배 모형 (CC0 1.0)을 고쳐서 사용합니다.</p><p><strong>아이콘:</strong> Delapouite, Lorc, Skoll의 그림입니다. <a href="https://game-icons.net" target="_blank" rel="noopener noreferrer">game-icons.net</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>). 색을 바꾸어 사용합니다.</p><p><strong>배경 음악:</strong> 이 게임을 위해 직접 만든 곡입니다. 악기 소리는 <a href="https://musescore.org/en/handbook/2/soundfonts-and-sfz-files" target="_blank" rel="noopener noreferrer">MuseScore General SoundFont</a> (MIT)이며, Frank Wen, Michael Cowgill, S. Christian Collins, Ethan Winer, Michael Schorsch의 작업입니다.</p><p><strong>버튼 클릭·키 입력음:</strong> Kenney, <a href="https://kenney.nl/assets/ui-audio" target="_blank" rel="noopener noreferrer">UI Audio</a> (CC0 1.0). 클릭음은 click1.wav, 키 입력음은 click3.wav를 사용합니다.</p><p><strong>게임 시작·종료음:</strong> Kenney, <a href="https://kenney.nl/assets/music-jingles" target="_blank" rel="noopener noreferrer">Music Jingles</a> (CC0 1.0). 시작에는 jingles_NES07, 승리에는 jingles_NES03, 패배에는 jingles_NES00을 사용합니다. 그 밖의 효과음은 게임이 직접 만들어 냅니다.</p><p><strong>음성:</strong> 캐릭터와 안내 음성은 AI 음성 도구 Qwen3-TTS로 만들었고, 기본 스타일의 그 밖의 안내는 브라우저 음성으로 읽습니다. Qwen3-TTS는 <a href="https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice" target="_blank" rel="noopener noreferrer">모델 카드</a>에 Apache 2.0 라이선스로 표시되어 있으며, 사람 음성 녹음의 복제 없이 생성했습니다.</p></div>`, confirmText: "닫기", hideCancel: true });
}

async function applyGoogleProfile(user) {
  if (user && window.OnlineGame?.refreshIdentity) {
    try {
      const player = await window.OnlineGame.refreshIdentity();
      state.accountId = player?.rankingId || player?.id || state.userId;
      storeWrite("blockout_account_id", state.accountId);
    } catch { /* Google profile may still be used if ranking refresh is temporarily offline. */ }
  }
  if (!user) {
    state.accountId = state.userId;
    storeWrite("blockout_account_id", state.accountId);
  }
  state.googleProfile = user && typeof user.name === "string"
    ? { name: user.name.slice(0, 80), email: String(user.email || "").slice(0, 254), picture: typeof user.picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.picture) ? user.picture : null }
    : null;
  if (window.OnlineGame?.connected) window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
  if (state.googleProfile && [storeRead("blockout_nickname_given", ""), "게스트"].includes(state.nickname)) setNickname(state.googleProfile.name);
  if (state.room) {
    const member = state.room.members.find((item) => item.id === state.userId);
    if (member) member.avatarUrl = state.googleProfile?.picture || null;
    renderLobby();
  }
  if (state.game) {
    const player = currentPlayer();
    if (player) player.avatarUrl = state.googleProfile?.picture || null;
    state.game.messages.forEach((message) => { if (message.authorId === state.userId) message.avatarUrl = state.googleProfile?.picture || null; });
    renderGame();
  }
  updateProfileUI();
}

async function loadGoogleAuthState() {
  if (state.googleConfigLoaded) return;
  state.googleConfigLoaded = true;
  try {
    const [configResponse, sessionResponse] = await Promise.all([
      fetch("/api/auth/config", { cache: "no-store", credentials: "same-origin" }),
      fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" }),
    ]);
    const config = configResponse.ok ? await configResponse.json() : { enabled: false };
    const session = sessionResponse.ok ? await sessionResponse.json() : { user: null };
    state.googleClientId = config.enabled && typeof config.clientId === "string" ? config.clientId : "";
    state.googleConfigReady = true;
    if (session.user) await applyGoogleProfile(session.user);
    else updateProfileUI();
  } catch {
    state.googleClientId = "";
    state.googleConfigReady = true;
    updateProfileUI();
  }
  if (!$('modalBackdrop').classList.contains("hidden") && $("googleSignInButton")) renderGoogleSignInButton();
}

function renderGoogleSignInButton(attempt = 0) {
  const host = $("googleSignInButton");
  if (!host || state.googleProfile) return;
  if (!state.googleClientId) {
    host.innerHTML = '<div class="google-setup-note"><b>Google 연결 설정이 필요합니다</b><span>서버의 GOOGLE_CLIENT_ID와 Google Cloud 허용 출처를 설정하면 연결할 수 있어요.</span></div>';
    return;
  }
  if (!window.google?.accounts?.id) {
    // 로그인 단추를 볼 때 처음 받는다. 게임을 여는 데에는 필요 없다.
    if (!attempt && !document.querySelector("script[data-google-sign-in]")) {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client"; script.async = true; script.dataset.googleSignIn = "";
      script.addEventListener("load", () => renderGoogleSignInButton(1)); script.addEventListener("error", () => script.remove());
      document.head.append(script);
    }
    if (attempt >= 24) {
      host.innerHTML = '<div class="google-setup-note"><b>Google 로그인에 연결할 수 없습니다</b><span>Google Identity Services를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.</span></div>';
      return;
    }
    clearTimeout(state.googleRenderTimer);
    state.googleRenderTimer = setTimeout(() => renderGoogleSignInButton(attempt + 1), 350);
    return;
  }
  if (!state.googleInitialized) {
    window.google.accounts.id.initialize({ client_id: state.googleClientId, callback: handleGoogleCredential });
    state.googleInitialized = true;
  }
  host.replaceChildren();
  const buttonWidth = Math.min(330, Math.max(120, Math.floor(host.getBoundingClientRect().width || 330)));
  const buttonSize = buttonWidth < 220 ? "medium" : "large";
  window.google.accounts.id.renderButton(host, { type: "standard", theme: "outline", size: buttonSize, text: "continue_with", shape: "rectangular", width: buttonWidth, locale: LANG.code });
}

async function handleGoogleCredential(response) {
  const credential = response?.credential;
  if (typeof credential !== "string" || credential.length > 8192) { toast("Google 인증 정보를 받지 못했습니다."); return; }
  try {
    const result = await fetch("/api/auth/google", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });
    const payload = await result.json();
    if (!result.ok || !payload.user) { toast(payload.error || "Google 연결에 실패했습니다."); return; }
    await applyGoogleProfile(payload.user);
    toast("Google 프로필을 연결했습니다.");
    openGoogleConnectModal();
  } catch {
    toast("Google 연결 서버에 접근하지 못했습니다.");
  }
}

function openGoogleConnectModal() {
  if (state.googleProfile) {
    openModal({
      title: "Google 프로필 연결됨",
      kicker: "ACCOUNT / CONNECTED",
      body: '<div class="google-linked-card">' + avatarMarkup(state.googleProfile.name, state.googleProfile.picture, "google-linked-avatar") + '<span><b>' + esc(state.googleProfile.name) + '</b><small>' + esc(state.googleProfile.email) + '</small></span></div><p>Google 프로필 사진과 계정 이름을 게임 프로필에 사용합니다. 인증 토큰은 브라우저 저장소에 보관하지 않습니다.</p><button type="button" class="google-disconnect-button" id="googleDisconnectButton">Google 연결 해제</button>',
      confirmText: "닫기",
      hideCancel: true,
    });
    $("googleDisconnectButton").addEventListener("click", disconnectGoogleProfile);
    return;
  }
  openModal({
    title: "Google 계정 연결",
    kicker: "PROFILE / GOOGLE",
    body: '<p>Google 이름과 프로필 사진을 게임 프로필에 연결합니다.</p><div class="google-signin-holder" id="googleSignInButton"></div><small class="google-privacy-note">다음에 접속하면 자동으로 로그인됩니다. 이메일은 표시에만 쓰고, Google 인증 토큰은 확인한 뒤 버립니다.</small>',
    confirmText: "닫기",
    hideCancel: true,
  });
  if (state.googleConfigLoaded) renderGoogleSignInButton();
  else loadGoogleAuthState();
}

async function disconnectGoogleProfile() {
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" });
  } catch { /* clear local display even if the local server is offline */ }
  applyGoogleProfile(null);
  $("modalBackdrop").classList.add("hidden");
  toast("Google 연결을 해제했습니다.");
}

function showProviderInfo(provider) {
  if (provider === "Google") { openGoogleConnectModal(); return; }
  const body = `<p>X 계정 연결은 X 개발자 앱과 Callback URL 설정이 필요합니다. 새 앱은 OAuth 2.0 Authorization Code Flow with PKCE 사용자 인증을 사용해야 합니다.</p><p>현재는 연결 설정 안내만 표시합니다.</p>`;
  openModal({ title: `${provider} 계정 연결`, kicker: "PROVIDER SETUP / NOT CONNECTED", body, confirmText: "확인", hideCancel: true });
}

function connectGoogleProfile() { openGoogleConnectModal(); }

// 프로필 테두리 상점. 가진 테두리를 고른다. 뽑기는 아직 열지 않았다.
let frameShop = null;
const FRAME_STAGE_GOALS = { 8: "30등", 9: "20등", 10: "1등" };
async function showFrameShop() {
  openModal({ title: "프로필 테두리 상점", kicker: "PROFILE / FRAME", body: '<div id="frameShop" class="frame-shop"><p>불러오는 중입니다.</p></div>', confirmText: "닫기", hideCancel: true });
  try {
    const response = await fetch("/api/shop", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error((await response.json()).error);
    frameShop = await response.json();
    frameShop.pick = frameShop.account?.frame || frameShop.account?.frames[0] || null;
  } catch { frameShop = null; }
  renderFrameShop();
  if (frameShop?.account) warmPayment();
}
// 스킨 상점은 처음 열 때만 파일을 받는다. world 에 "mine" 을 넣으면 가진 스킨부터 보인다.
let skinStoreReady = null;
async function showSkinStore(world = "", pick = "") {
  $("profileMenu").classList.add("hidden");
  $("profileButton").setAttribute("aria-expanded", "false");
  skinStoreReady ||= new Promise((done, fail) => { document.head.append(Object.assign(document.createElement("script"), { src: fileUrl("skin-store.js"), onload: done, onerror: fail })); });
  try { await skinStoreReady; await openSkinStore(world, pick); }
  catch { skinStoreReady = null; toast("상점을 열지 못했습니다. 잠시 뒤 다시 열어 주세요."); }
}
// 상점을 여는 동안 결제 화면이 쓸 파일을 미리 받아 둔다.
let paymentWarm = false;
function warmPayment() {
  if (paymentWarm) return;
  paymentWarm = true;
  for (const [rel, href, as] of [["preconnect", "https://checkout-service.prod.iamport.co"], ["preload", "https://cdn.portone.io/v2/browser-sdk.js", "script"], ["preload", fileUrl("pay.js"), "script"], ["preload", fileUrl("pay.css"), "style"]]) {
    document.head.append(Object.assign(document.createElement("link"), { rel, href, ...(as ? { as } : {}) }));
  }
}
function renderFrameShop() {
  const root = $("frameShop");
  if (!root) return;
  if (!frameShop) { root.innerHTML = "<p>상점을 열지 못했습니다. 잠시 뒤 다시 열어 주세요.</p>"; return; }
  const { account, stagePoints, pick } = frameShop;
  const owned = account?.frames || [], stage = account?.stage || 1;
  const picture = (id) => avatarMarkup(userNickname(), state.googleProfile?.picture, "frame-sample", id ? { id, stage } : null);
  const goal = !account ? "뽑기는 준비 중입니다. Google 계정을 연결하면 점수가 쌓입니다."
    : stage < 7 ? `다음 단계까지 ${(stagePoints[stage] - account.points).toLocaleString()}P`
      : stage < 10 ? `다음 단계는 순위 ${FRAME_STAGE_GOALS[stage + 1]}` : "가장 높은 단계입니다.";
  const drawButton = !account ? '<button type="button" class="frame-draw-button" data-frame-login>Google 계정 연결</button>'
    : '<button type="button" class="frame-draw-button" data-frame-draw>뽑기 · 5,000원</button>';
  const refundLink = account ? '<a href="#" class="frame-refund-link" data-frame-refund>환불 규정</a>' : "";
  root.innerHTML = `<div class="frame-shop-head"><span class="frame-shop-big">${picture(pick)}</span><div><b>${account ? `내 프로필 ${stage}단계` : "프로필 테두리"}</b><span>${goal}</span>${drawButton}${refundLink}</div></div>
    ${owned.length ? `<div class="frame-shop-list">${owned.map((id) => `<button type="button" data-frame-pick="${id}" aria-pressed="${id === pick}">${picture(id)}<b>${PROFILE_FRAMES[id].name}</b>${id === account.frame ? "<i>사용 중</i>" : ""}</button>`).join("")}</div>` : ""}
    ${owned.includes(pick) ? `<button type="button" class="frame-use-button" data-frame-use="${pick === account.frame ? "" : pick}">${pick === account.frame ? "테두리 빼기" : "이 테두리 쓰기"}</button>` : ""}
    <p>게임을 할수록 프로필이 진화합니다.</p>`;
}
function showRefundRules() {
  openModal({ title: "환불 규정", body: "<p>청약철회와 환급은 관련 법령에 따릅니다. 계약내용 서면을 받은 날부터 7일 이내 신청할 수 있습니다. 디지털 콘텐츠 제공이 시작된 경우에는 청약철회 제한 사실을 결제 전에 명확히 알리고 법령상 필요한 조치를 갖춘 경우에만 청약철회가 제한될 수 있습니다. 표시·광고 또는 계약 내용과 다르게 제공된 경우에는 공급받은 날부터 3개월 이내 또는 그 사실을 안 날부터 30일 이내 신청할 수 있습니다. 환급 대상은 전자상거래법 제18조 제2항에 따라 법정 기준일부터 3영업일 이내 처리합니다. 취소·환불 신청: <a href='mailto:mfakecan002@gmail.com'>mfakecan002@gmail.com</a></p>", confirmText: "닫기", hideCancel: true });
}
async function handleFrameShopClick(event) {
  const button = event.target.closest("#frameShop button, #frameShop [data-frame-refund]");
  if (!button || !frameShop) return;
  if (button.hasAttribute("data-frame-refund")) {
    event.preventDefault();
    showRefundRules();
    return;
  }
  if (button.dataset.framePick) { frameShop.pick = button.dataset.framePick; renderFrameShop(); return; }
  if (button.hasAttribute("data-frame-login")) { openGoogleConnectModal(); return; }
  if (button.hasAttribute("data-frame-draw")) {
    // 결제 화면이 같은 내용을 기다리지 않고 바로 보여 준다.
    try { sessionStorage.setItem("blockout_shop", JSON.stringify({ at: Date.now(), shop: frameShop })); } catch { /* 없으면 결제 화면이 서버에 묻는다. */ }
    location.assign("/pay.html");
    return;
  }
  if (button.dataset.frameUse === undefined) return;
  const frame = button.dataset.frameUse || null;
  button.disabled = true;
  try {
    const response = await fetch("/api/shop/frame", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ frame }) });
    if (!response.ok) throw new Error((await response.json()).error);
    frameShop.account.frame = frame;
  } catch (error) { toast(error.message || "테두리를 바꾸지 못했습니다."); }
  renderFrameShop();
}

function gameIsOnScreen() { return state.screen === "gameScreen" && !state.tutorialMode; }
function sendLeaveRoom(roomId) {
  state.leavingRoom = { id: roomId, at: Date.now() };
  onlineSend("room.leave");
}
function exitGameToLobby() {
  if (state.room?.ranked) {
    if (!state.game || state.game.ended) { leaveRankedRoom(); return; }
    openModal({ title: "랭킹전에서 나가기", body: currentPlayer()?.alive ? "<p>지금 나가면 진 것보다 20점 더 깎입니다. 자리는 봇이 이어받습니다.</p>" : "<p>이미 탈락했으므로 지금 나가도 됩니다. 점수는 게임이 끝나면 정해집니다. 남은 사람이 없으면 바로 패배로 끝납니다.</p>", confirmText: "나가기", onConfirm: () => { window.VoiceChat?.disable(); leaveRankedRoom(); } });
    return;
  }
  if (state.room?.story) {
    openModal({ title: "실전에서 나가기", body: "<p>지금 나가도 점수는 깎이지 않습니다. 이 실전은 언제든 다시 할 수 있습니다.</p>", confirmText: "이야기로 돌아가기", onConfirm: () => { sendLeaveRoom(state.room.id); resetToRoomList(); void openStoryMode(); } });
    return;
  }
  if (!state.game || state.game.ended) { showScreen("lobbyScreen"); renderLobby(); return; }
  if (isOnlineRoom()) {
    openModal({ title: "온라인 대전에서 나가기", body: currentPlayer()?.alive ? "<p>지금 나가면 20P가 깎입니다. 자리는 봇이 이어받습니다.</p>" : "<p>이미 탈락했으므로 지금 나가도 됩니다.</p>", confirmText: "온라인 대전으로", onConfirm: () => {
      window.VoiceChat?.disable();
      if (state.room) sendLeaveRoom(state.room.id);
      resetToRoomList();
    } });
    return;
  }
  openModal({ title: "게임에서 나가기", body: "이번 판에서 나와 온라인 대전 방 목록으로 이동합니다.", confirmText: "온라인 대전으로", onConfirm: () => { audit("session.leave"); state.game.ended = true; state.game = null; state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function stopOnlineTicker() {
  if (state.onlineTickerId !== null) clearInterval(state.onlineTickerId);
  state.onlineTickerId = null;
}

function startOnlineTicker() {
  if (state.onlineTickerId !== null) return;
  state.onlineTickerId = setInterval(() => {
    if (!isOnlineRoom() || !state.game || state.game.ended) {
      clearInterval(state.onlineTickerId);
      state.onlineTickerId = null;
      return;
    }
    const remainingSeconds = Math.max(0, Math.ceil((state.game.clientEndsAt - Date.now()) / 1000));
    state.game.seconds = remainingSeconds;
    updateClock();
    const vote = state.game.voteState;
    if (vote.status === "active") {
      vote.seconds = Math.max(0, Math.ceil((vote.clientEndsAt - Date.now()) / 1000));
      updateVoteStatusLine();
      // 시간이 다 됐는데 결과가 오지 않으면 연결이 끊긴 것일 수 있다. 바로 확인하고 다시 이어 결과를 받는다.
      if (Date.now() - vote.clientEndsAt > 2_500 && !vote.askedResult) { vote.askedResult = true; window.OnlineGame?.check?.(); }
    } else if (vote.status === "proposal" && Number.isFinite(vote.proposalClientEndsAt)) {
      vote.proposalSeconds = Math.max(0, Math.ceil((vote.proposalClientEndsAt - Date.now()) / 1000));
      updateVoteStatusLine();
    } else if (vote.status === "idle" && state.game.proposeClientReadyAt && appWindowIsOpen("vote")) renderVoteApp();
    const currentApp = state.game.currentApp;
    if (currentApp === "players") renderPlayersApp();
    syncOwnTransitPosition(state.game);
    if (appWindowIsOpen("map")) renderMapApp();
    renderGameActionPanel();
    refreshActionNavigation();
    gameTicks(state.game);
    const remaining = state.game.seconds;
    $("gameTimer").textContent = formatTimer(remaining);
    showGamePhase(state.game, currentPlayer());
    $("gameFooterMessage").textContent = "남은 시간 " + formatTimer(remaining);
    renderGameTaskbarNotice(state.game, currentPlayer());
    $("voteAppClock").textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
  }, 1000);
}

function showOnlineGameEnd(game) {
  if (!game || state.onlineShownEndAt === game.startedAt) return;
  state.onlineShownEndAt = game.startedAt;
  stopOnlineTicker();
  const player = currentPlayer();
  const won = Boolean(player && ((player.role === "mafia" && game.outcome === "mafia") || (player.role === "citizen" && game.outcome === "citizen")));
  const points = won ? (game.outcome === "mafia" ? 100 : 20) : 0;
  if (player) {
    let scores = {};
    try { scores = JSON.parse(storeRead("blockout_scores", "{}")); } catch { scores = {}; }
    scores[state.userId] = Number(player.score || 0);
    storeWrite("blockout_scores", JSON.stringify(scores));
  }
  const resultRows = [...game.players].sort((a, b) => Number(b.score || 0) - Number(a.score || 0)).map((item, index) => {
    const itemWon = (item.role === "mafia" && game.outcome === "mafia") || (item.role === "citizen" && game.outcome === "citizen");
    const earned = itemWon ? (game.outcome === "mafia" ? 100 : 20) : 0;
    const role = item.role === "mafia" ? "\uB9C8\uD53C\uC544" : "\uC2DC\uBBFC";
    return "<div class=\"modal-choice result-score-row\"><span>" + String(index + 1).padStart(2, "0") + " \u00B7 " + esc(item.nickname) + " \u00B7 " + role + (item.isBot && CAST.note(item.nickname) ? "<small class=\"result-mind\">" + esc(CAST.note(item.nickname, LANG.code).mind) + "</small>" : "") + "</span><strong>+" + earned + " \u00B7 " + Number(item.score || 0).toLocaleString() + " P</strong></div>";
  }).join("");
  const title = game.outcome === "mafia" ? "\uB9C8\uD53C\uC544 \uD300 \uC2B9\uB9AC" : game.outcome === "citizen" ? "\uC2DC\uBBFC \uD300 \uC2B9\uB9AC" : "\uBB34\uC2B9\uBD80 \u00B7 \uAC8C\uC784 \uC885\uB8CC";
  // 승리 연출이 나오는 사이에 방이 없어졌으면(서버 재시작 등) 결과만 보여 주고 방 목록에 남는다.
  const ranked = game.rankResult || null;
  const backToLobby = () => {
    if (!state.room) return;
    if (state.room.ranked) { leaveRankedRoom(); return; }
    showScreen("lobbyScreen");
    renderLobby();
  };
  const showResult = () => {
    backToLobby();
    openModal({
      title,
      kicker: "MATCH RESULT / SCORE",
      body: (ranked ? rankResultMarkup(ranked) : "") + "<p>" + esc(game.endReason || "\uAC8C\uC784\uC774 \uC885\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4.") + "</p><p>\uB0B4 \uD68D\uB4DD \uC810\uC218 <strong>+" + points + " P</strong></p><div class=\"modal-list result-score-list\">" + resultRows + "</div>",
      confirmText: state.room ? "\uB300\uAE30\uC2E4\uB85C" : "\uD655\uC778",
      hideCancel: true,
      onConfirm: () => { backToLobby(); celebrateNewJobs(); },
      onCancel: celebrateNewJobs,
    });
  };
  const tale = state.room?.story;
  countStep("game_end", { kind: tale ? "story" : state.room?.ranked ? "ranked" : "room", won });
  if (!tale) state.lastResult = !won ? "방금 한 판 졌어요. 이번엔 같이 이겨요!" : player.role === "mafia" ? "방금 마피아로 끝까지 안 들키고 이겼어요. 나를 잡아 볼래요?" : "방금 숨은 마피아를 찾아냈어요. 다음 판은 같이 해요!";
  // 끝을 알리는 장면이 어떤 까닭으로든 멈추어도 이야기는 반드시 이어진다.
  let told = false;
  const tellEnd = () => { if (told) return; told = true; void storyFightEnd(game, tale.stage, tale.boss); };
  if (tale) setTimeout(() => { if (state.screen === "gameScreen" && state.game?.startedAt === game.startedAt) tellEnd(); }, 14_000);
  queueGameCutin("end", title, tale ? tellEnd : showResult, won ? "win" : "lose");
}

// 게임은 설정에서 고른 AUTO 모드로 시작한다. 게임 중에 누른 것은 그 판에만 쓴다.
function autoModeOn() { return storeRead("blockout_auto_mode", "1") !== "0"; }
// 연결이 끊긴 동안 눌렀어도 잃지 않도록, 서버의 상태가 같아질 때까지 다시 보낸다.
function syncAutoMode(room, game, serverNow) {
  const live = Boolean(game && !game.ended);
  if (state.autoChoice?.startedAt !== (live ? game.startedAt : 0)) state.autoChoice = null;
  // 스토리는 직접 해 보는 연습이라 AUTO 모드로 시작하지 않는다.
  if (room.autoAllowed === false || (room.story && !state.autoChoice)) return;
  const now = (live ? game.players : room.members).find((item) => item.id === state.userId)?.controlMode;
  const starting = !live || serverNow - game.startedAt < 10_000;
  const mode = state.autoChoice?.mode || (starting ? autoModeOn() ? "beginner" : "manual" : now);
  if (now && now !== mode) onlineSend("room.control.mode", { mode });
}
function applyOnlineSnapshot(snapshot) {
  if (!snapshot?.room || !snapshot.currentUser?.id) return;
  // 나가기를 누른 방의 소식은 받지 않는다. 계속 오면 나가기가 전해지지 않은 것이므로 다시 보낸다.
  if (state.leavingRoom?.id === snapshot.room.id) {
    if (Date.now() - state.leavingRoom.at > 2_000) sendLeaveRoom(snapshot.room.id);
    return;
  }
  if (state.tutorialMode && holdTutorialSnapshot(snapshot)) return;
  const previousRoomId = state.room?.id || null;
  const previousGame = state.game;
  const nextGame = snapshot.game;
  const pendingSubscriptionSave = state.pendingSubscriptionSave;
  if (nextGame && pendingSubscriptionSave && (nextGame.subscriptions || []).some((rule) =>
    rule.targetId === pendingSubscriptionSave.targetId && JSON.stringify(rule.cells) === JSON.stringify(pendingSubscriptionSave.cells))) {
    state.selectedSubscriptionCells = [];
    state.pendingSubscriptionSave = null;
  }
  const nextRoom = { ...snapshot.room, online: true };
  if (nextRoom.prep) nextRoom.prep.clientEndsAt = Date.now() + Math.max(0, Number(nextRoom.prep.endsAt) - (Number(snapshot.serverNow) || Date.now()));
  syncAutoMode(nextRoom, nextGame, Number(snapshot.serverNow) || Date.now());
  const isNewGame = Boolean(nextGame && nextGame.startedAt !== state.onlineLastStartedAt);
  const gameStarting = Boolean(nextGame && !nextGame.ended && (isNewGame || state.onlineStartCutinPending));
  const wasEnded = Boolean(previousGame?.ended);
  if (nextGame && isNewGame) {
    state.appUnread.chat = false;
    state.appUnread.social = false;
    state.appUnread.vote = false;
    state.appUnread.subscriptions = false;
    state.selectedSubscriptionCells = [];
    state.subscriptionGridPickMode = false;
    state.hiddenPlayerLocationIds.clear();
  } else if (nextGame && previousGame?.startedAt === nextGame.startedAt) {
    const previousMessageIds = new Set((previousGame.messages || []).map((message) => message.id));
    const hasNewMessage = (nextGame.messages || []).some((message) => message.id && !message.own && !previousMessageIds.has(message.id));
    if (hasNewMessage && !appWindowIsOpen("chat")) state.appUnread.chat = true;
    const previousPostIds = new Set((previousGame.socialFeed || []).map((post) => post.id));
    const hasNewPost = (nextGame.socialFeed || []).some((post) => post.id && !previousPostIds.has(post.id));
    if (hasNewPost && !appWindowIsOpen("social")) state.appUnread.social = true;
    const previousAlertIds = new Set((previousGame.subscriptionAlerts || []).map((alert) => alert.id));
    const newSubscriptionAlerts = (nextGame.subscriptionAlerts || []).filter((alert) => alert.id && !previousAlertIds.has(alert.id));
    for (const alert of newSubscriptionAlerts) {
      if (alert.kind === "social" && alert.postId) state.socialMapPins.add(alert.postId);
    }
    if (newSubscriptionAlerts.length && !appWindowIsOpen("subscriptions")) state.appUnread.subscriptions = true;
    const currentVote = nextGame.voteState;
    const priorVote = previousGame.voteState;
    const newProposal = currentVote?.status === "proposal"
      && (priorVote?.status !== "proposal" || priorVote?.proposalEndsAt !== currentVote.proposalEndsAt);
    if (newProposal && !appWindowIsOpen("vote")) state.appUnread.vote = true;
  }
  renderAppNotificationBadges();
  state.userId = snapshot.currentUser.id;
  storeWrite("blockout_user_id", state.userId);
  state.accountId = snapshot.currentUser.rankingId || state.userId;
  storeWrite("blockout_account_id", state.accountId);
  // 스토리에서는 고른 주인공의 이름으로 참가하므로 내 닉네임은 그대로 둔다.
  if (snapshot.room.story) snapshot.room.story.raiseClientAt = snapshot.room.story.raiseAt ? Date.now() + Math.max(0, snapshot.room.story.raiseAt - (Number(snapshot.serverNow) || Date.now())) : 0;
  if (!snapshot.room.story) state.nickname = snapshot.currentUser.nickname || state.nickname;
  nextRoom.online = true;
  state.room = nextRoom;
  if (state.pendingSecretRoomId === nextRoom.id) state.pendingSecretRoomId = null;
  let voteJustStarted = false;
  if (nextGame) {
    const voteStartedAt = Number(nextGame.voteState?.lastStartedAt || (nextGame.voteState?.status === "active" ? nextGame.voteState.startedAt : 0));
    if (!gameStarting && voteStartedAt) {
      const voteKey = `${nextGame.startedAt}:${voteStartedAt}`;
      if (state.onlineShownVoteKey !== voteKey) {
        state.onlineShownVoteKey = voteKey;
        voteJustStarted = nextGame.voteState.status === "active";
        if (gameIsOnScreen()) queueGameCutin("vote", "투표가 시작되었습니다. 제한 시간은 2분입니다.", null, "start");
      }
    }
    const voteEndedNow = !gameStarting && previousGame?.voteState?.status === "active"
      && nextGame.voteState?.status === "idle" && Boolean(nextGame.voteState?.lastResult);
    if (voteEndedNow) {
      const voteEndKey = `${nextGame.startedAt}:${nextGame.voteState.lastStartedAt || previousGame.voteState.startedAt}:${nextGame.voteState.lastResult}`;
      if (state.onlineShownVoteEndKey !== voteEndKey) {
        state.onlineShownVoteEndKey = voteEndKey;
        // 전체 화면으로 가리지 않고 결과 창 하나로만 알린다. 게임이 끝나는 투표면 끝나는 장면이 바로 나온다.
        if (gameIsOnScreen() && !nextGame.ended) {
          if (appWindowIsOpen("vote")) closePhoneAppWindow($("voteApp"));
          state.showVoteResult = true;
        }
      }
    }
  }
  if (nextGame) {
    nextGame.timerId = null;
    const serverNow = Number(snapshot.serverNow) || Date.now();
    nextGame.clockGap = serverNow - Date.now();
    const reportedPhaseDeadline = Date.now() + Math.max(0, Number(nextGame.phaseEndsAt) - serverNow);
    nextGame.clientEndsAt = previousGame?.startedAt === nextGame.startedAt && previousGame.phase === nextGame.phase && Number.isFinite(previousGame.clientEndsAt)
      ? Math.min(previousGame.clientEndsAt, reportedPhaseDeadline)
      : reportedPhaseDeadline;
    const displayedPhaseSeconds = Math.max(0, Math.ceil((nextGame.clientEndsAt - Date.now()) / 1000));
    nextGame.seconds = displayedPhaseSeconds;
    if (nextGame.voteState?.status === "active") {
      const reportedVoteDeadline = Date.now() + Math.max(0, Number(nextGame.voteState.endsAt) - serverNow);
      nextGame.voteState.clientEndsAt = previousGame?.voteState?.startedAt === nextGame.voteState.startedAt && Number.isFinite(previousGame.voteState.clientEndsAt)
        ? Math.min(previousGame.voteState.clientEndsAt, reportedVoteDeadline)
        : reportedVoteDeadline;
      nextGame.voteState.seconds = Math.max(0, Math.ceil((nextGame.voteState.clientEndsAt - Date.now()) / 1000));
    } else if (nextGame.voteState?.status === "proposal") {
      const reportedProposalDeadline = Date.now() + Math.max(0, Number(nextGame.voteState.proposalEndsAt) - serverNow);
      const sameProposal = previousGame?.startedAt === nextGame.startedAt
        && previousGame.voteState?.status === "proposal"
        && previousGame.voteState?.proposalEndsAt === nextGame.voteState.proposalEndsAt;
      nextGame.voteState.proposalClientEndsAt = sameProposal && Number.isFinite(previousGame.voteState.proposalClientEndsAt)
        ? Math.min(previousGame.voteState.proposalClientEndsAt, reportedProposalDeadline)
        : reportedProposalDeadline;
      nextGame.voteState.proposalSeconds = Math.max(0, Math.ceil((nextGame.voteState.proposalClientEndsAt - Date.now()) / 1000));
    }
    nextGame.teleportClientReadyAt = Date.now() + Math.max(0, Number(nextGame.teleportReadyAt) - serverNow);
    nextGame.assassinationClientReadyAt = Date.now() + Math.max(0, Number(nextGame.assassinationReadyAt) - serverNow);
    nextGame.agitatorClientReadyAt = Date.now() + Math.max(0, Number(nextGame.agitatorReadyAt) - serverNow);
    nextGame.socialDeleteClientReadyAt = Date.now() + Math.max(0, Number(nextGame.socialDeleteReadyAt) - serverNow);
    nextGame.powerWorkerHackClientReadyAt = Date.now() + Math.max(0, Number(nextGame.powerWorkerHackReadyAt) - serverNow);
    nextGame.transitStopClientReadyAt = Date.now() + Math.max(0, Number(nextGame.transitStopReadyAt) - serverNow);
    const localTime = (serverTime) => Number(serverTime) > serverNow ? Date.now() + Number(serverTime) - serverNow : 0;
    nextGame.jobClientReadyAt = localTime(nextGame.jobReadyAt);
    nextGame.stationClientUntil = localTime(nextGame.stationUntil);
    nextGame.broadcastClientUntil = localTime(nextGame.broadcastUntil);
    nextGame.proposeClientReadyAt = localTime(nextGame.proposeReadyAt);
    nextGame.collectClientReadyAt = localTime(nextGame.collectReadyAt);
    nextGame.summonClientReadyAt = localTime(nextGame.summonReadyAt);
    nextGame.nextMoveClientAt = localTime(nextGame.nextMoveAt);
    if (nextGame.ticTacToe) nextGame.ticTacToe.clientTurnEndsAt = localTime(nextGame.ticTacToe.turnEndsAt);
    if (nextGame.facilityTask?.completesAt) {
      nextGame.facilityTask.clientCompletesAt = Date.now() + Math.max(0, Number(nextGame.facilityTask.completesAt) - serverNow);
    }
    if (nextGame.world) {
      const restroomCacheKey = `blockout_map_restrooms_${nextGame.startedAt}`;
      if (Array.isArray(nextGame.world.restroomMapPoints)) storeWrite(restroomCacheKey, JSON.stringify(nextGame.world.restroomMapPoints));
      else {
        try {
          const cachedMapPoints = JSON.parse(storeRead(restroomCacheKey, "[]"));
          nextGame.world.restroomMapPoints = Array.isArray(cachedMapPoints) ? cachedMapPoints : [];
        } catch { nextGame.world.restroomMapPoints = []; }
      }
      nextGame.world.clientTransitNextMoveAt = Date.now() + Math.max(0, Number(nextGame.world.transit?.nextMoveAt) - serverNow);
      nextGame.world.clientTransitArrivalAt = Number.isFinite(Number(nextGame.world.transit?.arrivesAt)) && Number(nextGame.world.transit?.arrivesAt) > 0
        ? Date.now() + Math.max(0, Number(nextGame.world.transit.arrivesAt) - serverNow)
        : 0;
      nextGame.world.transitPausedClientUntil = Date.now() + Math.max(0, Number(nextGame.world.transitPausedUntil) - serverNow);
      for (const key of ["buildingsOff", "frozen", "hidden"]) nextGame.world[`${key}ClientUntil`] = localTime(nextGame.world[`${key}Until`]);
      for (const effect of [nextGame.world.groundSeal, nextGame.world.tileShuffle]) if (effect) effect.clientUntil = localTime(effect.until);
      for (const bomb of nextGame.world.bombs || []) bomb.clientExplodesAt = localTime(bomb.explodesAt);
      nextGame.world.agitatorZones = (nextGame.world.agitatorZones || (nextGame.world.agitatorZone ? [nextGame.world.agitatorZone] : []))
        .map((region) => ({ ...region, clientActiveUntil: Date.now() + Math.max(0, Number(region.activeUntil) - serverNow) }));
      nextGame.world.agitatorZone = nextGame.world.agitatorZones[0] || null;
      nextGame.world.agitatorZoneClientUntil = nextGame.world.agitatorZone?.clientActiveUntil || 0;
      nextGame.world.facilityClientTimes = {
        powerActiveUntil: Date.now() + Math.max(0, Number(nextGame.world.facilities?.powerActiveUntil) - serverNow),
        waterActiveUntil: Date.now() + Math.max(0, Number(nextGame.world.facilities?.waterActiveUntil) - serverNow),
        powerReadyAt: Date.now() + Math.max(0, Number(nextGame.world.facilities?.power?.readyAt || 0) - serverNow),
        waterReadyAt: Date.now() + Math.max(0, Number(nextGame.world.facilities?.water?.readyAt || 0) - serverNow),
      };
      for (const task of [nextGame.world.facilityTask, nextGame.world.hackTask]) {
        if (task?.completesAt) task.clientCompletesAt = Date.now() + Math.max(0, Number(task.completesAt) - serverNow);
      }
    }
    if (isNewGame) {
      state.localVoteDraft = null;
      state.mafiaLastNearAt = 0;
      state.mafiaVoiceAt = 0;
      state.jobPick = null;
      state.skillPick = "";
      state.skillPickWindow = null;
      state.skillMenuOpen = false;
      state.closedTicTacToeId = "";
      state.warnedBombId = "";
      state.quickActionsOpen = true;
      state.subscriptionSeenAlertIds = new Set();
      state.lastAssistantUiActionKey = "";
      state.assistantUiRunningKey = "";
      state.assistantUiExecution = null;
      state.assistantUiChurchPointerId = 0;
    }
    if (nextGame.voteState?.status === "idle" && state.localVoteDraft) {
      nextGame.voteState.status = "draft";
      nextGame.voteState.draft = state.localVoteDraft;
    } else if (nextGame.voteState?.status !== "idle") state.localVoteDraft = null;
    nextGame.currentApp = previousGame?.currentApp || "home";
    state.game = nextGame;
    const ownAssistantAction = nextGame.players.find((player) => player.id === snapshot.currentUser.id)?.assistantAction;
    if (!gameStarting && !nextGame.ended && ownAssistantAction?.id
      && currentPlayer()?.controlMode === "beginner") reflectAssistantGameAction(ownAssistantAction);
    else if (!ownAssistantAction?.id || nextGame.ended || currentPlayer()?.controlMode === "manual") {
      state.assistantUiExecution = null;
      state.assistantUiRunningKey = "";
      state.lastAssistantUiActionKey = "";
      // 기도는 끝났을 때와, AUTO가 하던 기도인데 AUTO를 껐을 때만 멈춘다. 사용자가 직접 하는 기도는 끊지 않는다.
      if (state.prayerLocalHolding) {
        if (nextGame.ended) stopChurchPrayerHold(false);
        else if (currentPlayer()?.controlMode === "manual" && !state.prayerByUser) stopChurchPrayerHold();
      }
      state.assistantUiChurchPointerId = 0;
    }
    updateClock();
    if (isNewGame) state.onlineLastStartedAt = nextGame.startedAt;
    closePrep();
    if (gameStarting) {
      stopOnlineTicker();
      state.currentApp = "home";
      state.onlineLastStartedAt = nextGame.startedAt;
      state.onlineShownEndAt = 0;
      state.onlineShownLiveAt = 0;
      state.onlineShownVoteKey = "";
      state.onlineShownVoteEndKey = "";
      state.onlineStartCutinPending = false;
      state.localVoteDraft = null;
      showScreen("gameScreen");
      setPhoneView("home");
      state.quickActionsOpen = true;
      renderGame();
      startOnlineTicker();
      // 시작을 알리는 전체 화면은 어느 판에서나 하나씩 나온다.
      const boss = nextGame.players.find((player) => player.id === state.room?.boss?.id);
      countStep("game_start", { kind: state.room?.story ? "story" : state.room?.ranked ? "ranked" : "room", people: nextGame.players.filter((player) => !player.isBot).length });
      if (!boss || state.room?.story) queueGameCutin("start", "게임이 시작되었습니다.", null, "start");
      if (boss && !state.room?.story) queueGameCutin("boss", `${boss.nickname} 등장. 어느 편인지는 아직 모릅니다.`, null, "start");
    } else {
      const priorSystemMessages = new Set((previousGame?.messages || []).filter((message) => message.system).map((message) => message.id));
      const newAssassinationNotice = (nextGame.messages || []).find((message) => message.system && !priorSystemMessages.has(message.id) && String(message.text || "").endsWith("님이 암살당했습니다."));
      if (newAssassinationNotice && previousGame && gameIsOnScreen()) speechToast(newAssassinationNotice.text, newAssassinationNotice.quiet ? null : "assassinated");
      // 내 화면에만 뜨는 안내(마피아 접근, 나에게 쓴 능력)는 90초 동안 채팅에 남긴다.
      // 음성은 바로 움직이지 않으면 죽는 일(마피아 접근, 내 칸의 폭탄, 틱택토 신청)에만 쓰고, 나머지는 글자로만 알린다.
      const localNotices = (previousGame?.messages || []).filter((message) => message.localUntil > Date.now());
      const addLocalNotice = (kind, text, at, voice) => {
        localNotices.push({ id: `local-${kind}-${at}`, system: true, kind, localUntil: Date.now() + 90_000, text, at });
        if (gameIsOnScreen()) speechToast(text, null, voice);
      };
      if (mafiaJustApproached(nextGame)) {
        const voiced = Date.now() - state.mafiaVoiceAt > 60_000;
        if (voiced) state.mafiaVoiceAt = Date.now();
        // 음성이 나올 때는 소리를 겹치지 않는다.
        if (!voiced && gameIsOnScreen()) playSfx("danger");
        addLocalNotice("mafia-near", "마피아가 접근하고 있습니다.", Number(snapshot.serverNow) || Date.now(), voiced);
      }
      if (previousGame?.possessedBodyId && nextGame.players.some((player) => player.id === previousGame.possessedBodyId && !player.alive)
        && currentPlayer()?.alive) addLocalNotice("disguise-off", "사칭하던 사람이 탈락해 사칭이 풀렸습니다.", Number(snapshot.serverNow) || Date.now(), false);
      const reviveNotice = previousGame && (nextGame.messages || []).find((message) => message.kind === "revive" && !priorSystemMessages.has(message.id));
      if (reviveNotice && gameIsOnScreen()) speechToast(reviveNotice.text);
      // 서버가 나에게만 보낸 스킬 알림
      const knownNotices = new Set((previousGame?.privateNotices || []).map((notice) => notice.id));
      for (const notice of previousGame ? nextGame.privateNotices || [] : []) {
        if (!knownNotices.has(notice.id)) addLocalNotice(`job-${notice.id}`, notice.text, Number(notice.at), Boolean(notice.urgent));
      }
      const position = nextGame.world?.position;
      const bomb = currentPlayer()?.alive && position && (nextGame.world.bombs || []).find((item) => Math.floor(position.x / 500) === item.x && Math.floor(position.y / 500) === item.y);
      if (bomb && state.warnedBombId !== bomb.id) {
        state.warnedBombId = bomb.id;
        addLocalNotice("bomb", "여기에 폭탄이 있습니다. 터지기 전에 이 칸에서 벗어나세요.", Number(snapshot.serverNow) || Date.now(), true);
      }
      // 버스 도착은 지도와 할 일 줄에 바로 보이므로 따로 알리지 않는다.
      if (localNotices.length) nextGame.messages = [...(nextGame.messages || []), ...localNotices].sort((first, second) => Number(first.at || 0) - Number(second.at || 0));
      if (!nextGame.ended && Object.hasOwn(DESK_WINDOWS, state.screen)) showScreen("gameScreen");
      // 새 투표가 열리면 지난 투표의 결과 창은 닫는다. 남아 있으면 지난 결과를 이번 결과로 잘못 읽는다.
      if (["proposal", "active"].includes(nextGame.voteState?.status) && appWindowIsOpen("voteResult")) closePhoneAppWindow($("voteResultApp"));
      // 투표가 시작되면 투표 창을 바로 띄운다.
      if (voteJustStarted && gameIsOnScreen() && currentPlayer()?.alive) focusPhoneAppWindow("vote");
      renderGame();
      if (state.showVoteResult) { state.showVoteResult = false; renderVoteResultApp(); focusPhoneAppWindow("voteResult"); void playVoice("voteEnded"); }
      gameEffects(previousGame, nextGame);
      if (!nextGame.ended) startOnlineTicker();
      if (nextGame.ended && state.screen === "lobbyScreen") renderLobby();
      if (nextGame.ended && (!wasEnded || state.room?.story)) showOnlineGameEnd(nextGame);
    }
  } else {
    state.game = null;
    state.onlineStartCutinPending = false;
    if (nextRoom.ranked) {
      // 랭킹전은 대기실 없이 준비 화면에서 고르고 바로 시작한다.
      progressUi.match = null;
      renderMatchStatus();
      // 다른 화면에서 기다리고 있었으면 열어 둔 창을 닫고 준비 화면으로 바로 간다.
      if (previousRoomId !== nextRoom.id && !$("modalBackdrop").classList.contains("hidden")) $("modalClose").click();
      if (state.screen !== "rankScreen") showScreen("rankScreen");
      renderRankScreen();
      renderPrep();
    } else if (previousRoomId !== nextRoom.id || state.screen === "roomsScreen") {
      showScreen("lobbyScreen");
      renderLobby();
    } else if (state.screen === "lobbyScreen") renderLobby();
  }
  window.VoiceChat?.updateRoom(state.room, state.game, state.userId);
}

// 250m 안에 마피아가 새로 들어왔을 때만 true. 경계를 들락거려도 되풀이해서 알리지 않는다.
function mafiaJustApproached(game) {
  const me = game.players.find((player) => player.id === state.userId);
  if (game.ended || !me?.alive || me.role !== "citizen" || !(game.mafiaNearUnseen || (game.nearbyPings || []).some((ping) => ping.kind === "mafia"))) return false;
  const now = Date.now();
  const fresh = now - state.mafiaLastNearAt > 20_000;
  state.mafiaLastNearAt = now;
  return fresh;
}

function resetToRoomList() {
  if (state.tutorialMode) leaveTutorial();
  const ranked = Boolean(state.room?.ranked);
  closeJobPicker();
  state.room = null;
  state.game = null;
  state.onlineLastStartedAt = 0;
  state.onlineShownEndAt = 0;
  state.onlineShownLiveAt = 0;
  state.onlineShownVoteKey = "";
  state.onlinePrepStartedAt = 0;
  state.onlineShownVoteEndKey = "";
  state.onlineStartCutinPending = false;
  stopOnlineTicker();
  stopAnnouncements();
  // 끝난 게임의 소식이 첫 화면 아래 줄에 남지 않게 한다.
  $("taskbarNotice").textContent = "";
  // 이미 메인 메뉴로 나와 있으면 그대로 둔다.
  if (["gameScreen", "lobbyScreen"].includes(state.screen)) showScreen(ranked ? "rankScreen" : "roomsScreen");
  renderRoomList();
}

// 게임, 대기실, 랭킹전 매칭 중에 창을 닫으면 브라우저가 한 번 묻는다. 나가면 게임과 방에서도 나간다.
function setupLeavePrompt() {
  window.addEventListener("beforeunload", (event) => {
    if (!(isInServerRoom() || isMatching()) || !window.OnlineGame?.connected) return;
    event.preventDefault();
    event.returnValue = "";
  });
  window.addEventListener("pagehide", () => {
    if (isInServerRoom() && window.OnlineGame?.connected) navigator.sendBeacon?.("/api/play/leave");
  });
}

function initializeOnlinePlay() {
  state.rooms = [];
  state.roomListConnectionFailed = false;
  setOnlineConnectionStatus("온라인 서버 연결 확인 중");
  renderRoomList();
  if (location.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
    const secure = new URL(location.href);
    secure.protocol = "https:";
    location.replace(secure.href);
    return;
  }
  window.addEventListener("online:status", (event) => {
    state.onlineConnected = Boolean(event.detail?.connected);
    state.roomListConnectionFailed = !state.onlineConnected;
    const elsewhere = event.detail?.code === 4001;
    const lostMessage = elsewhere ? "다른 창에서 접속해 이 창의 연결을 끊었습니다." : "연결이 끊겨 다시 연결하는 중입니다.";
    setOnlineConnectionStatus(state.onlineConnected ? connectedText() : lostMessage, !state.onlineConnected);
    if (isOnlineRoom() && !state.onlineConnected && !state.onlineLostAt) toast(lostMessage);
    state.onlineLostAt = state.onlineConnected ? 0 : state.onlineLostAt || Date.now();
    renderRoomList();
    if (state.onlineConnected) window.OnlineGame.send("rooms.list");
  });
  window.addEventListener("online:ready", (event) => {
    state.onlineReady = true;
    state.roomListConnectionFailed = false;
    setOnlineConnectionStatus(connectedText());
    noteServerClosing(event.detail?.closing);
    const player = event.detail;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    state.accountId = player?.rankingId || player?.id || state.userId;
    storeWrite("blockout_account_id", state.accountId);
    if (isInServerRoom() && player?.roomId === null) {
      // 화면에는 방이 남아 있는데 서버에는 없다. 멈춘 화면에 붙잡아 두지 않고 방 목록으로 돌려보낸다.
      resetToRoomList();
      openModal({ title: "방에서 나왔습니다", body: "<p>연결이 오래 끊겼거나 서버가 다시 시작되어 방이 없어졌습니다. 방을 새로 만들거나 다른 방에 참가해 주세요.</p>", confirmText: "확인", hideCancel: true });
    }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    const inviteParams = new URLSearchParams(location.search);
    const invite = inviteParams.get("room");
    if (invite && !state.room && !progressUi.rejoinSince) {
      countStep("invite_open");
      if (inviteParams.get("secret") === "1") promptSecretRoomPassword(invite);
      else window.OnlineGame.send("room.join", { roomId: invite });
    } else window.OnlineGame.send("rooms.list");
  });
  window.addEventListener("online:rooms", (event) => {
    state.rooms = (Array.isArray(event.detail) ? event.detail : []).map((room) => ({ ...room, online: true }));
    renderRoomList();
  });
  window.addEventListener("online:ranking", (event) => {
    state.onlineRanking = Array.isArray(event.detail) ? event.detail : [];
    renderRankScreen();
  });
  window.addEventListener("online:snapshot", (event) => applyOnlineSnapshot(event.detail));
  window.addEventListener("online:closing", () => noteServerClosing(true));
  window.addEventListener("online:reported", () => toast("신고했습니다."));
  window.addEventListener("online:left", (event) => {
    const wasKicked = Boolean(event.detail?.kicked);
    state.leavingRoom = null;
    resetToRoomList();
    if (wasKicked) toast("방에서 강퇴되었습니다. 해당 방에는 다시 참가할 수 없습니다.");
  });
  window.addEventListener("online:error", (event) => {
    state.onlineStartCutinPending = false;
    if (state.pendingSubscriptionSave) {
      state.pendingSubscriptionSave = null;
      if (appWindowIsOpen("subscriptions")) renderSubscriptionsApp();
    }
    const message = String(event.detail?.message || "");
    playSfx("error");
    if (!state.pendingSecretRoomId && message.includes("비밀방 비밀번호를 입력해 주세요.")) {
      const inviteRoomId = new URLSearchParams(location.search).get("room");
      if (inviteRoomId) {
        promptSecretRoomPassword(inviteRoomId);
        return;
      }
    }
    if (state.pendingSecretRoomId && message.includes("비밀번호가 올바르지 않습니다.")) {
      toast(message);
      promptSecretRoomPassword(state.pendingSecretRoomId);
      return;
    }
    if (state.screen === "lobbyScreen") renderLobby();
    toast(event.detail?.message || "온라인 요청을 처리하지 못했습니다.");
  });
  window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null }).then((player) => {
    state.onlineReady = true;
    state.onlineConnected = true;
    state.roomListConnectionFailed = false;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    state.accountId = player?.rankingId || player?.id || state.userId;
    storeWrite("blockout_account_id", state.accountId);
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    window.OnlineGame.send("rooms.list");
  }).catch((error) => {
    state.onlineReady = false;
    state.onlineConnected = false;
    state.roomListConnectionFailed = true;
    setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
    renderRoomList();
  });
}

// 새 버전으로 바뀌기 전에 한 번 알리고, 바뀔 때까지 작업 표시줄에 남겨 둔다.
function noteServerClosing(closing) {
  const first = closing && !state.serverClosing;
  state.serverClosing = Boolean(closing);
  if (first) toast("업데이트가 있어 10분 안에 서버가 다시 켜집니다.", 7000);
  if (state.onlineConnected) setOnlineConnectionStatus(connectedText());
}
function connectedText() { return state.serverClosing ? "곧 서버가 다시 켜집니다" : "온라인 서버 연결됨"; }

function setOnlineConnectionStatus(message, failed = false) {
  state.roomListConnectionFailed = Boolean(failed);
  const element = $("onlineConnectionStatus");
  if (element) element.textContent = message;
  const retry = $("retryOnlineConnection");
  if (retry) retry.classList.toggle("hidden", !failed);
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  if ($("roomList")) renderRoomList();
}

async function retryOnlineConnection() {
  const button = $("retryOnlineConnection");
  if (button) button.disabled = true;
  state.roomListConnectionFailed = false;
  renderRoomList();
  setOnlineConnectionStatus("온라인 서버 연결 다시 시도 중");
  try {
    const player = await window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    state.onlineReady = true;
    state.onlineConnected = true;
    state.roomListConnectionFailed = false;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    state.accountId = player?.rankingId || player?.id || state.userId;
    storeWrite("blockout_account_id", state.accountId);
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    window.OnlineGame.send("rooms.list");
    setOnlineConnectionStatus(connectedText());
  } catch (error) {
    state.onlineReady = false;
    state.onlineConnected = false;
    state.roomListConnectionFailed = true;
    setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
    renderRoomList();
  } finally {
    if (button) button.disabled = false;
  }
}

function setupEvents() {
  ensureRoomPresetControls();
  setupGameAppWindowInteractions();
  setupFacilityPuzzleInteractions();
  setupTutorial();
  setupStory();
  setupGameFx();
  document.addEventListener("pointerdown", unlockGameAudio, true);
  document.addEventListener("keydown", unlockGameAudio, true);
  $("homeBrand").addEventListener("click", (event) => {
    event.preventDefault();
    if (state.screen === "gameScreen" && state.game && !state.game.ended) exitGameToLobby();
    else if (state.screen === "lobbyScreen" && state.room) leaveLobby();
    else showScreen("homeScreen");
  });
  $("taskbarStartButton").addEventListener("click", () => {
    if (state.screen === "lobbyScreen" && state.room) { leaveLobby(); return; }
    if (state.screen !== "homeScreen") showScreen("homeScreen");
    $("startMenuWindow").classList.remove("hidden");
  });
  $("taskbarActiveWindow").addEventListener("click", () => {
    if (Object.hasOwn(DESK_WINDOWS, state.screen)) showScreen(state.screen);
    else { showScreen("homeScreen"); $("startMenuWindow").classList.remove("hidden"); }
  });
  $("onlineMatchButton").addEventListener("click", () => enterMatchmaking());
  setupProgress();
  $("rulesButton").addEventListener("click", showRules);
  $("creditsButton").addEventListener("click", (event) => { event.preventDefault(); showCredits(); });
  $("gameTaskbarNotice").addEventListener("click", () => {
    if (state.gameActionPickerOpen) {
      closeGameActionPicker();
      return;
    }
    // 창이 닫혀 있을 때 할 일을 누르면 [지금 할 일] 창이 다시 열린다.
    if (!state.quickActionsOpen && !state.tutorialMode) { toggleQuickActions(); return; }
    renderGameTaskbarNotice(state.game, currentPlayer());
    openGameActionPicker();
  });
  $("gameTaskLine").addEventListener("click", () => {
    if (state.gameActionPickerOpen) { closeGameActionPicker(); return; }
    renderGameTaskbarNotice(state.game, currentPlayer());
    openGameActionPicker();
  });
  $("openRulesFromPanel").addEventListener("click", () => setPhoneView("rules"));
  $("gameControlModeToggle").addEventListener("click", () => {
    const me = currentPlayer();
    if (state.tutorialMode || !isOnlineRoom() || !me || !state.game || state.game.ended) return;
    const nextMode = (state.autoChoice?.mode || me.controlMode) === "manual" ? "beginner" : "manual";
    state.autoChoice = { startedAt: state.game.startedAt, mode: nextMode };
    if (window.OnlineGame?.connected) onlineSend("room.control.mode", { mode: nextMode });
    renderGameControlModeToggle(state.game, me);
  });
  $("gameQuestChooseButton")?.addEventListener("click", executeGameQuestCardAction);
  $("gameActionPickerClose").addEventListener("click", closeGameActionPicker);
  $("gameActionPickerList").addEventListener("click", (event) => {
    const actionChoice = event.target.closest("[data-game-action-index]");
    if (!actionChoice) return;
    if (actionChoice.dataset.gameQuestNone === "true") {
      state.gameTaskbarQuestEnabled = false;
      state.gameTaskbarRecommendation = "";
      if (state.gameActionNavigation?.type === "recommendation") state.gameActionNavigation = null;
      closeGameActionPicker();
      refreshActionNavigation();
      renderGameTaskbarNotice(state.game, currentPlayer());
      return;
    }
    const selector = actionChoice.dataset.gameActionSelector || "#openPlayers";
    const urgent = actionChoice.classList.contains("urgent");
    const label = actionChoice.querySelector("b")?.textContent || "";
    if (urgent && state.gameActionNavigation) {
      state.gameActionNavigation.selector = selector;
    } else {
      state.gameTaskbarQuestEnabled = true;
      state.gameTaskbarCompletedRecommendations = state.gameTaskbarCompletedRecommendations.filter((action) => action !== label);
      if (!state.gameTaskbarRecommendationPool.includes(label)) state.gameTaskbarRecommendationPool.push(label);
      startGameRecommendation(label);
    }
    closeGameActionPicker();
    refreshActionNavigation();
    renderGameTaskbarNotice(state.game, currentPlayer());
  });
  document.addEventListener("click", captureNavigationClick, true);
  document.addEventListener("keydown", captureGameEscape, true);
  $("createRoomButton").addEventListener("click", () => askLeaveQueue(startNewRoomModal));
  $("refreshRooms").addEventListener("click", () => {
    if (!window.OnlineGame?.connected) {
      setOnlineConnectionStatus("서버에 연결하지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.", true);
      toast("서버 연결을 확인한 뒤 다시 시도해 주세요.");
      return;
    }
    window.OnlineGame.send("rooms.list");
    toast("방 목록을 불러오는 중입니다.");
  });
  $("retryOnlineConnection").addEventListener("click", retryOnlineConnection);
  $("roomsWindowClose").addEventListener("click", () => showScreen("homeScreen"));
  $("lobbyWindowClose").addEventListener("click", leaveLobby);
  $("roomList").addEventListener("click", (event) => { const button = event.target.closest("[data-join-room]"); if (!button) return; const seed = state.rooms.find((room) => room.id === button.dataset.joinRoom); if (seed) joinRoom(seed); });
  document.querySelectorAll("[data-go=home]").forEach((button) => button.addEventListener("click", () => showScreen("homeScreen")));
  $("leaveLobbyTop").addEventListener("click", leaveLobby);
  $("disbandRoom").addEventListener("click", disbandRoom);
  $("transferHost").addEventListener("click", transferHost);
  $("startMatchButton").addEventListener("click", startMatch);
  $("gameDurationRange").addEventListener("input", (event) => {
    if (!state.room || state.room.hostId !== state.userId) return;
    state.room.durationMinutes = Math.min(60, Math.max(10, Number(event.target.value) || 20));
    $("gameDurationOutput").textContent = durationLabel(state.room.durationMinutes);
    $("lobbyDurationDisplay").textContent = durationLabel(state.room.durationMinutes);
    syncOnlineRoomSettings();
  });
  $("mafiaCountRange").addEventListener("input", (event) => {
    setMafiaCount(event.target.value);
  });
  $("mafiaCountDown").addEventListener("click", () => setMafiaCount(Number($("mafiaCountRange").value) - 1));
  $("mafiaCountUp").addEventListener("click", () => setMafiaCount(Number($("mafiaCountRange").value) + 1));
  $("loadRoomPresetButton").addEventListener("click", applyRoomPreset);
  $("saveRoomPresetButton").addEventListener("click", saveCurrentRoomPreset);
  $("roomJobBanList").addEventListener("change", (event) => {
    const randomizeAll = event.target.closest("[data-randomize-all-jobs]");
    if (randomizeAll) {
      if (!state.room || !isOnlineRoom() || state.room.hostId !== state.userId || state.room.gameActive || !state.room.members.length) {
        renderLobby();
        return;
      }
      state.room.randomJobs = randomizeAll.checked;
      syncOnlineRoomSettings(true);
      renderLobby();
      return;
    }
    const checkbox = event.target.closest("[data-banned-job]");
    if (!checkbox || !state.room || state.room.hostId !== state.userId) return;
    const banned = new Set(state.room.bannedJobs || []);
    if (checkbox.checked) banned.add(checkbox.dataset.bannedJob);
    else banned.delete(checkbox.dataset.bannedJob);
    state.room.bannedJobs = [...banned];
    renderLobby();
    syncOnlineRoomSettings(true);
  });
  $("copyInvite").addEventListener("click", copyInvite);
  $("lobbyChatForm").addEventListener("submit", (event) => { event.preventDefault(); addLobbyChat($("lobbyChatInput").value); $("lobbyChatInput").value = ""; });
  $("profileButton").addEventListener("click", () => { const open = $("profileMenu").classList.toggle("hidden") === false; $("profileButton").setAttribute("aria-expanded", String(open)); });
  document.querySelectorAll(".provider-option").forEach((button) => button.addEventListener("click", () => showProviderInfo(button.dataset.provider)));
  $("openSkinShop").addEventListener("click", () => showSkinStore());
  $("phoneSkinShop").addEventListener("click", () => showSkinStore());
  $("modalBody").addEventListener("click", handleFrameShopClick);
  $("saveNickname").addEventListener("click", () => setNickname($("profileNicknameInput").value));
  $("googleProfileConnect").addEventListener("click", connectGoogleProfile);
  for (const [id, view] of [
    ["openVote", "vote"], ["openRulesApp", "rules"], ["openPlayers", "players"], ["openMap", "map"],
    ["openSNS", "social"], ["openSubscriptions", "subscriptions"], ["openGarageApp", "garage"],
    ["openRestaurantApp", "restaurant"], ["openChurchApp", "church"],
  ]) {
    bindPointerFirstAction($(id), "button", () => `app:${view}`, () => togglePhoneAppWindow(view));
  }
  const runQuickAction = (button) => {
    if (!button || button.disabled) return;
    if (button.id === "skillButton" && skillPicking()) { cancelSkillPick(); return; }
    const action = button.dataset.gameQuickAction;
    if (action === "players") setPhoneView("players");
    else if (action === "vote") setPhoneView("vote");
    else if (action === "task-open") setPhoneView(button.dataset.gameQuickTarget);
    else if (action === "task-go") {
      const [x, y, destinationLocation] = button.dataset.gameQuickTarget.split(",");
      if (onlineGameAction("transport.destination", { x: Number(x), y: Number(y), destinationLocation })) { state.gameActionNavigation = null; button.disabled = true; }
    } else if (action === "job-use") useJobSkill();
    else if (action === "possess") startSkillPick("possess", "players");
    else if (action === "social-delete") startSkillPick("post", "social");
    else if (action === "herb-collect") onlineGameAction("herb.collect", { herbId: button.dataset.gameQuickTarget });
    else if (action === "station-leave") onlineGameAction("station.leave");
    else if (action === "coin-use") startCoinPick();
    else if (action === "move-map") {
      setPhoneView("map");
      toast("지도의 비급을 누르면 버스로 갈 수 있습니다. 도착하면 저절로 얻습니다.");
    } else if (action === "gold-map") {
      setPhoneView("map");
      toast("지도의 골드를 누르면 버스로 갈 수 있습니다. 도착하면 저절로 코인이 됩니다.");
    } else if (action === "herb-map") {
      setPhoneView("map");
      toast("지도의 약초를 누르면 버스로 갈 수 있습니다.");
    } else if (action === "power-repair") onlineGameAction("facility.action", { action: "power.repair" });
    else if (action === "power-hack") onlineGameAction("facility.action", { action: "power.hack" });
    else if (action === "water-shut") onlineGameAction("facility.action", { action: "water.shut" });
    else if (action === "restroom-clean") onlineGameAction("restroom.clean", { restroomId: button.dataset.gameQuickTarget });
    else if ((action === "kill-player" || action === "kill-bystander") && Date.now() - state.killShown.at > 400) onlineGameAction("mafia.assassinate", { targetId: button.dataset.gameQuickTarget });
    else if (action === "bus-stop") onlineGameAction("transit.pause");
  };
  $("gameIncidents").addEventListener("click", (event) => {
    const { incidentMap, incidentPlayer } = event.target.closest("button")?.dataset || {};
    if (incidentMap) openIncidentOnMap(incidentMap);
    if (incidentPlayer) openPlayerRecord(incidentPlayer);
  });
  bindPointerFirstAction($("gameQuickActionButtons"), "[data-game-quick-action]", (button) => `quick:${button.dataset.gameQuickAction}`, runQuickAction);
  bindPointerFirstAction($("skillButton"), "button", () => "skill", runQuickAction);
  bindPointerFirstAction($("skillMenu"), "[data-skill-option]", (button) => `skill:${button.dataset.skillOption}:${button.dataset.skillKey}`, chooseSkillOption);
  document.addEventListener("pointerdown", (event) => { if (event.isTrusted && state.skillMenuOpen && !state.tutorialMode && !event.target.closest("#skillMenu, #skillButton")) cancelSkillPick(); });
  $("cancelPlayerPick").addEventListener("click", cancelSkillPick);
  const prayerHand = $("churchPrayerHand");
  const prayerTrack = $("churchPrayerTrack");
  prayerHand.addEventListener("pointerdown", (event) => {
    if (!state.prayerUiOpen || !state.game || state.game.ended) return;
    event.preventDefault();
    if (state.prayerLocalHolding) stopChurchPrayerHold(true, false);
    state.prayerByUser = event.isTrusted;
    const handBounds = prayerHand.getBoundingClientRect();
    state.prayerDragOffsetX = event.clientX - (handBounds.left + handBounds.width / 2);
    state.prayerDragOffsetY = event.clientY - (handBounds.top + handBounds.height / 2);
    state.prayerDragPointerId = event.pointerId;
    try { prayerHand.setPointerCapture(event.pointerId); } catch { /* synthetic assistant prayer hold does not own a native pointer */ }
  });
  prayerHand.addEventListener("pointermove", (event) => {
    if (state.prayerDragPointerId !== event.pointerId) return;
    const bounds = prayerTrack.getBoundingClientRect();
    const handBounds = prayerHand.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);
    const halfWidth = handBounds.width / 2;
    const halfHeight = handBounds.height / 2;
    const centerX = Math.max(halfWidth, Math.min(width - halfWidth, event.clientX - bounds.left - state.prayerDragOffsetX));
    const centerY = Math.max(halfHeight, Math.min(height - halfHeight, event.clientY - bounds.top - state.prayerDragOffsetY));
    const ratio = centerY / height;
    // 십자가의 가운데가 초록 칸에 들어오면 된다. 십자가가 통째로 들어와야 하면 낮은 화면에서는 아무리 올려도 닿지 않는다.
    const safeBoundary = height * 0.46;
    prayerHand.style.left = `${Math.round(centerX / width * 100)}%`;
    prayerHand.style.top = `${Math.round(ratio * 100)}%`;
    if (centerY <= safeBoundary) startChurchPrayerHold();
    else stopChurchPrayerHold(true, false);
  });
  const finishPrayerDrag = (event) => {
    if (state.prayerDragPointerId !== event.pointerId) return;
    state.prayerDragPointerId = null;
    // Prayer only counts while the pointer is held in the green zone.
    // Releasing anywhere resets both the timer and the draggable immediately.
    stopChurchPrayerHold(true, true);
  };
  prayerHand.addEventListener("pointerup", finishPrayerDrag);
  prayerHand.addEventListener("pointercancel", finishPrayerDrag);
  prayerHand.addEventListener("lostpointercapture", finishPrayerDrag);
  $("openBlockedFromPlayers").addEventListener("click", () => setPhoneView("blocked"));
  $("openAlertsFromPlayers").addEventListener("click", () => setPhoneView("subscriptions"));
  const runPlayerAction = (button) => {
    const assassination = button.matches("[data-assassinate-target]") ? button : null;
    if (assassination) { onlineGameAction("mafia.assassinate", { targetId: assassination.dataset.assassinateTarget }); return; }
    const bodyButton = button.matches("[data-possess-body]") ? button : null;
    if (bodyButton) {
      const targetId = bodyButton.dataset.possessBody;
      if (targetId === state.userId ? onlineGameAction("impersonator.release") : onlineGameAction("impersonator.possess", { targetId })) cancelSkillPick();
      return;
    }
    if (button.matches("[data-job-target]")) { useJobOnPlayer(button.dataset.jobTarget); return; }
    const teleport = button.matches("[data-teleport-x]") ? button : null;
    if (teleport) onlineGameAction("mafia.teleport", { x: Number(teleport.dataset.teleportX), y: Number(teleport.dataset.teleportY) });
  };
  bindPointerFirstAction($("gamePlayersAppList"), "[data-assassinate-target], [data-possess-body], [data-teleport-x], [data-job-target]",
    (button) => {
      if (button.dataset.jobTarget) return `player:job:${button.dataset.jobTarget}`;
      const targetId = button.dataset.assassinateTarget || button.dataset.possessBody;
      if (targetId) return `player:${targetId}`;
      return `player:teleport:${button.dataset.teleportX}:${button.dataset.teleportY}`;
    }, runPlayerAction);
  $("gamePlayersAppList").addEventListener("click", (event) => {
    const backToPlayers = event.target.closest("[data-player-list-back]");
    if (backToPlayers) {
      state.selectedPlayerId = null;
      renderPlayersApp();
      return;
    }
    const openPlayerDetail = event.target.closest("[data-open-player-detail]")
      || (!event.target.closest("button") && event.target.closest(".game-player-app-row")?.querySelector("[data-open-player-detail]"));
    if (openPlayerDetail) {
      if (state.skillPick) return;
      state.playerListScrollTop = $("gamePlayersAppList").scrollTop;
      state.selectedPlayerId = openPlayerDetail.dataset.openPlayerDetail;
      renderPlayersApp();
      return;
    }
    const button = event.target.closest("[data-block-user]");
    if (button) blockPlayer(button.dataset.blockUser);
    const locationToggle = event.target.closest("[data-hide-player-location]");
    if (locationToggle) {
      const playerId = locationToggle.dataset.hidePlayerLocation;
      if (state.hiddenPlayerLocationIds.has(playerId)) state.hiddenPlayerLocationIds.delete(playerId);
      else state.hiddenPlayerLocationIds.add(playerId);
      if (appWindowIsOpen("map")) renderMapApp();
      renderPlayersApp();
      return;
    }
  });
  const runBystanderAction = (button) => {
    const approach = button.matches("[data-bystander-approach]") ? button : null;
    if (approach) {
      const accepted = onlineGameAction("transport.destination", {
        x: Number(approach.dataset.targetX), y: Number(approach.dataset.targetY),
      });
      if (accepted) toast("행인 위치로 이동합니다. 20m 안에 도착하면 암살할 수 있습니다.");
      return;
    }
    const assassination = button.matches("[data-assassinate-target]") ? button : null;
    if (assassination) onlineGameAction("mafia.assassinate", { targetId: assassination.dataset.assassinateTarget });
  };
  bindPointerFirstAction($("mafiaBystanderList"), "[data-bystander-approach], [data-assassinate-target]",
    (button) => button.dataset.assassinateTarget ? `bystander:${button.dataset.assassinateTarget}` : `bystander:approach:${button.dataset.targetX}:${button.dataset.targetY}`, runBystanderAction);
  $("onlineMatchButton").addEventListener("focus", () => $("profileMenu").classList.add("hidden"));
  $("exitGameButton").addEventListener("click", exitGameToLobby);
  bindPointerFirstAction($("openMessenger"), "button", () => "app:chat", () => togglePhoneAppWindow("chat"));
  for (const button of document.querySelectorAll("[data-chat-report]")) button.addEventListener("click", openChatReport);
  for (const link of document.querySelectorAll("[data-policy]")) link.href = `./privacy.html#${LANG.code}`;
  document.querySelector("[data-about]").href = LANG.code === "ko" ? "./about.html" : `./about-${LANG.code}.html`;
  $("chatMicToggle").addEventListener("click", () => { void window.VoiceChat?.toggle(); });
  document.querySelectorAll("[data-phone-home]").forEach((button) => bindPointerFirstAction(button, "button",
    () => `app-home:${button.closest(".phone-app")?.id || "window"}`, () => closePhoneAppWindow(button.closest(".phone-app"))));
  bindPointerFirstAction($("minimizeGameApps"), "button", () => "desktop:minimize", minimizePhoneAppWindows);
  bindPointerFirstAction($("toggleQuickActions"), "button", () => "desktop:quick-actions", toggleQuickActions);
  bindPointerFirstAction($("closeGameActionPanel"), "button", () => "desktop:close-quick-actions", () => setQuickActionsOpen(false));
  $("lobbyPlayerList").addEventListener("click", (event) => {
    const jobButton = event.target.closest("[data-open-job-picker]");
    if (jobButton) { openJobPicker(jobButton.dataset.openJobPicker); return; }
    const room = state.room;
    const button = event.target.closest("[data-kick-player]");
    if (!button || !room || room.hostId !== state.userId || room.gameActive) return;
    const member = room.members.find((candidate) => candidate.id === button.dataset.kickPlayer);
    if (!member || member.id === state.userId) return;
    openModal({
      title: "참가자 강퇴",
      body: `${esc(member.nickname)}${member.isBot ? " 봇을" : "님을"} 방에서 강퇴할까요?<p>강퇴된 참가자는 이 방이 유지되는 동안 다시 참가할 수 없습니다.</p>`,
      confirmText: "강퇴",
      onConfirm: () => onlineSend("room.kick", { playerId: member.id }),
    });
  });
  $("addBotButton").addEventListener("click", () => {
    if (state.room?.hostId === state.userId && !state.room.gameActive) onlineSend("room.bot.add");
  });
  const gangnamMap = $("gangnamMap");
  // 휴대폰에서는 두 손가락으로 지도를 키우고 줄인다.
  const mapFingers = new Map();
  let mapPinch = null;
  const fingerShape = () => {
    const [first, second] = [...mapFingers.values()];
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2, distance: Math.max(24, Math.hypot(first.x - second.x, first.y - second.y)) };
  };
  gangnamMap.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    if (event.isPrimary) mapFingers.clear();
    mapFingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const svg = gangnamMap.querySelector(".gangnam-map-svg");
    if (mapFingers.size !== 2 || !svg) return;
    const shape = fingerShape();
    mapPinch = { scale: state.mapCamera.scale, distance: shape.distance, anchor: mapPointFromClient(svg, shape.x, shape.y) };
    state.mapGesture = null;
    gangnamMap.classList.remove("is-panning");
    for (const id of mapFingers.keys()) try { gangnamMap.setPointerCapture(id); } catch { /* the finger may already be up */ }
  }, true);
  gangnamMap.addEventListener("pointermove", (event) => {
    if (!mapFingers.has(event.pointerId)) return;
    mapFingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!mapPinch || mapFingers.size !== 2) return;
    const shape = fingerShape();
    zoomMapAt(mapPinch.scale * shape.distance / mapPinch.distance, shape.x, shape.y, mapPinch.anchor);
  });
  const liftMapFinger = (event) => {
    if (!mapFingers.delete(event.pointerId) || !mapPinch) return;
    // 손가락을 뗄 때 핀이 눌리지 않게 한다.
    state.mapSuppressClickUntil = Date.now() + 300;
    if (!mapFingers.size) mapPinch = null;
  };
  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, liftMapFinger, true);
  // 뗀 다음에 오는 클릭까지 처리한 뒤에, 미뤄 둔 그림을 그린다.
  const releaseMapPin = (event) => {
    const press = state.mapPress;
    if (press?.pointerId !== event.pointerId) return;
    setTimeout(() => {
      if (state.mapPress !== press) return;
      state.mapPress = null;
      if (press.redraw) renderMapApp();
    }, 0);
  };
  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, releaseMapPin, true);
  gangnamMap.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || state.mapGesture || mapPinch) return;
    const interactivePin = event.target.closest?.('[data-transit-destination="true"]');
    if (interactivePin && gangnamMap.contains(interactivePin)) { state.mapPress = { pointerId: event.pointerId, at: Date.now(), redraw: false }; return; }
    state.mapGesture = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      moved: false,
    };
    try { gangnamMap.setPointerCapture(event.pointerId); } catch { /* the map still works without pointer capture */ }
  });
  gangnamMap.addEventListener("pointermove", (event) => {
    const gesture = state.mapGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const deltaFromStart = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY);
    if (!gesture.moved && deltaFromStart < 4) return;
    gesture.moved = true;
    gangnamMap.classList.add("is-panning");
    const svg = gangnamMap.querySelector(".gangnam-map-svg");
    const bounds = svg?.getBoundingClientRect();
    if (!svg || !bounds?.width || !bounds?.height) return;
    const visibleSize = 600 / state.mapCamera.scale;
    const unit = visibleSize / Math.min(bounds.width, bounds.height);
    const deltaX = (event.clientX - gesture.lastX) * unit;
    const deltaY = (event.clientY - gesture.lastY) * unit;
    gesture.lastX = event.clientX;
    gesture.lastY = event.clientY;
    setMapCamera({ ...state.mapCamera, x: state.mapCamera.x - deltaX, y: state.mapCamera.y - deltaY });
    event.preventDefault();
  });
  bindPointerFirstAction($("ticTacToeBoard"), "[data-ttt-cell]", (button) => `ttt:${button.dataset.tttCell}`,
    (button) => onlineGameAction("gamemaster.play", { cell: Number(button.dataset.tttCell) }));
  $("ticTacToeClose").addEventListener("click", () => {
    state.closedTicTacToeId = state.game?.ticTacToe?.id || "";
    renderTicTacToe();
  });
  const finishMapGesture = (event) => {
    const gesture = state.mapGesture;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    state.mapGesture = null;
    gangnamMap.classList.remove("is-panning");
    if (gesture.moved) {
      const expiresAt = Date.now() + 300;
      state.mapSuppressClickUntil = expiresAt;
      setTimeout(() => {
        if (state.mapSuppressClickUntil === expiresAt) state.mapSuppressClickUntil = 0;
      }, 320);
    }
    try { if (gangnamMap.hasPointerCapture(event.pointerId)) gangnamMap.releasePointerCapture(event.pointerId); } catch { /* capture may already be released */ }
  };
  gangnamMap.addEventListener("pointerup", finishMapGesture);
  gangnamMap.addEventListener("pointercancel", finishMapGesture);
  gangnamMap.addEventListener("lostpointercapture", finishMapGesture);
  gangnamMap.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomMapAt(state.mapCamera.scale * (event.deltaY < 0 ? 1.16 : 1 / 1.16), event.clientX, event.clientY);
  }, { passive: false });
  $("mapApp").addEventListener("click", (event) => {
    if (event.target.closest("#gangnamMap") && state.mapSuppressClickUntil > Date.now()) {
      state.mapSuppressClickUntil = 0;
      return;
    }
    if (event.target.closest("#confirmMapTransit")) {
      confirmMapTransitDestination();
      return;
    }
    if (event.target.closest("#cancelMapTransit")) {
      state.selectedMapTransitDestination = null;
      renderMapApp();
      return;
    }
    if (event.target.closest("#finishSubscriptionMapPick")) {
      state.subscriptionGridPickMode = false;
      setPhoneView("subscriptions");
      return;
    }
    if (event.target.closest("#cancelSubscriptionMapPick")) {
      state.subscriptionGridPickMode = false;
      setPhoneView("subscriptions");
      return;
    }
    if (event.target.closest("#applyJobPick")) { applyJobPick(); return; }
    if (event.target.closest("#cancelJobPick")) { cancelSkillPick(); return; }
    if (state.jobPick && event.target.closest("#gangnamMap")) { pickJobPlace(event); return; }
    if (state.subscriptionGridPickMode && event.target.closest("#gangnamMap")) {
      const mapPoint = mapWorldPoint(event);
      if (!mapPoint) return;
      const nextCell = { x: Math.min(11, Math.floor(mapPoint.x / 500)), y: Math.min(11, Math.floor(mapPoint.y / 500)) };
      const selected = [...state.selectedSubscriptionCells];
      const existingIndex = selected.findIndex((cell) => cell.x === nextCell.x && cell.y === nextCell.y);
      if (existingIndex >= 0) selected.splice(existingIndex, 1);
      else if (selected.length < 24) selected.push(nextCell);
      else toast("구독은 최대 24칸까지 고를 수 있습니다.");
      state.selectedSubscriptionCells = selected;
      $("subscriptionMapPickerText").textContent = selected.length
        ? `${selected.length}칸 선택 · 다시 누르면 해제됩니다.`
        : "관심 칸을 지도에서 선택하세요. 선택한 칸은 노란색으로 표시됩니다.";
      renderMapApp();
      return;
    }
    if (event.target.closest("#gangnamMap")) {
      const map = $("gangnamMap");
      // 핀이 겹쳐 있으면 누른 자리에서 가장 가까운 핀을 고른다.
      const hit = [...map.querySelectorAll("[data-map-point-x][data-map-point-y] .map-destination-hit")].map((circle) => {
        const bounds = circle.getBoundingClientRect();
        const near = event.clientX >= bounds.left - 5 && event.clientX <= bounds.right + 5
          && event.clientY >= bounds.top - 5 && event.clientY <= bounds.bottom + 5;
        return near ? { circle, distance: Math.hypot(event.clientX - (bounds.left + bounds.width / 2), event.clientY - (bounds.top + bounds.height / 2)) } : null;
      }).filter(Boolean).sort((a, b) => a.distance - b.distance)[0]?.circle;
      const targetPin = event.target.closest("[data-map-point-x][data-map-point-y]");
      const nearestPin = hit?.closest("[data-map-point-x][data-map-point-y]");
      // AUTO는 갈 핀을 직접 지정해서 누르므로 그 핀을 그대로 쓴다.
      // 시설은 이름을 눌러도 그 시설로 간다.
      const facilityName = document.elementFromPoint(event.clientX, event.clientY)?.closest(".map-facility-marker > text")?.closest("[data-map-point-x]");
      const selectedPin = !event.isTrusted ? targetPin || nearestPin : facilityName || (onMapPlayerName(event) ? null : nearestPin || targetPin);
      if (selectedPin) stageMapTransitDestination(selectedPin);
      else {
        const destination = mapWorldPoint(event);
        if (destination) {
          stageMapTransitDestination({
            dataset: { mapPointX: String(destination.x), mapPointY: String(destination.y), mapDestinationLabel: worldLocationLabel(destination) },
            matches: () => false,
            querySelector: () => null,
          });
        }
      }
      return;
    }
  });
  $("socialSearchInput").addEventListener("input", renderSocialApp);
  $("socialApp").addEventListener("click", (event) => {
    const pinButton = event.target.closest("[data-social-pin]");
    if (pinButton) {
      const postId = pinButton.dataset.socialPin;
      if (state.socialMapPins.has(postId)) state.socialMapPins.delete(postId);
      else state.socialMapPins.add(postId);
      if (appWindowIsOpen("map")) renderMapApp();
      renderSocialApp();
      return;
    }
    const deleteButton = event.target.closest("[data-delete-social-post]");
    if (deleteButton && onlineGameAction("social.delete", { postId: deleteButton.dataset.deleteSocialPost })) cancelSkillPick();
  });
  $("subscriptionApp").addEventListener("click", (event) => {
    if (event.target.closest("#pickSubscriptionCells")) {
      if (!$("subscriptionTarget").value) return;
      state.subscriptionGridPickMode = true;
      setPhoneView("map");
      return;
    }
    if (event.target.closest("#saveSubscription")) {
      const targetId = $("subscriptionTarget").value;
      const cells = state.selectedSubscriptionCells.map((cell) => ({ x: Number(cell.x), y: Number(cell.y) }));
      if (!targetId || !cells.length) { toast("참가자와 지도 칸을 먼저 고르세요."); return; }
      const saved = (state.game?.subscriptions || []).filter((rule) => !(rule.targetId === targetId
        && JSON.stringify(rule.cells) === JSON.stringify(cells)));
      saved.push({ targetId, cells });
      state.pendingSubscriptionSave = { targetId, cells };
      if (!onlineGameAction("subscriptions.set", { rules: saved })) state.pendingSubscriptionSave = null;
      return;
    }
    const removeRule = event.target.closest("[data-remove-subscription]");
    if (removeRule) {
      const rules = (state.game?.subscriptions || []).filter((rule) => rule.id !== removeRule.dataset.removeSubscription);
      onlineGameAction("subscriptions.set", { rules });
      return;
    }
    const alertButton = event.target.closest("[data-subscription-alert]");
    if (alertButton) {
      const postId = alertButton.dataset.subscriptionPost;
      if (postId) {
        state.socialMapPins.add(postId);
        setPhoneView("social");
      } else setPhoneView("map");
    }
  });
  $("gameChatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("gameChatInput");
    const text = input.value.trim();
    const me = currentPlayer();
    if (!text || (!me?.alive && !me?.spectating) || state.game?.ended) return;
    const required = requiredChatLength();
    if (required && messageLength(text) !== required) { toast("이번 메시지는 공백까지 " + required + "자여야 합니다."); return; }
    if (onlineGameAction("game.chat", { text: chatToSend(text, required) })) input.value = "";
  });
  $("chatPinForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const me = currentPlayer();
    const input = $("chatPinInput");
    const text = input.value.trim();
    if (!me?.alive || me.jobId !== "social_admin" || !text || state.game?.ended) return;
    if (onlineGameAction("game.chat.pin", { text })) input.value = "";
  });
  $("gameChatInput").addEventListener("input", updateChatLengthButton);
  $("voteAppBody").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.matches("[data-vote-open]")) openVoteDraft();
    else if (button.matches("[data-vote-submit]")) submitVoteProposal();
    else if (button.matches("[data-vote-approve]")) approveVoteProposal();
    else if (button.matches("[data-vote-cancel]")) cancelVoteProposal();
    else if (button.matches("[data-vote-ballot]")) castVote(button.dataset.voteBallot);
    else if (button.matches("[data-vote-finish]")) finishVoteBallot();
  });
  $("voteAppBody").addEventListener("change", (event) => {
    if (event.target.matches('input[name="voteNominee"]') && state.game?.voteState.status === "draft") {
      const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
      state.game.voteState.draft.nominees = nominees;
      if (state.localVoteDraft) state.localVoteDraft.nominees = nominees;
    }
  });
  $("voteAppBody").addEventListener("input", (event) => {
    if (event.target.id === "voteEvidenceText" && state.game?.voteState.status === "draft") {
      state.game.voteState.draft.evidenceText = event.target.value;
      if (state.localVoteDraft) state.localVoteDraft.evidenceText = event.target.value;
    }
  });
  $("voteAppBody").addEventListener("submit", (event) => {
    if (event.target.id !== "voteChatForm") return;
    event.preventDefault();
    const text = $("voteChatInput").value.trim();
    if (text) { state.voteChatDraft = ""; $("voteChatInput").value = ""; onlineGameAction("vote.chat", { text }); }
  });
  $("voteAppBody").addEventListener("input", (event) => {
    if (event.target.id === "voteChatInput") state.voteChatDraft = event.target.value;
  });
  $("blockList").addEventListener("click", (event) => { const button = event.target.closest("[data-unblock-user]"); if (button) blockPlayer(button.dataset.unblockUser); });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") return;
    // AUTO가 누른 것은 소리를 내지 않는다.
    if (event.isTrusted) playSfx("click");
    button.classList.remove("button-tap");
    void button.offsetWidth;
    button.classList.add("button-tap");
    setTimeout(() => button.classList.remove("button-tap"), 180);
  }, true);
  document.addEventListener("input", (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return;
    if (field instanceof HTMLInputElement && ["range", "checkbox", "radio", "file", "button", "submit"].includes(field.type)) return;
    if (!field.value || Date.now() - lastTypingSfxAt < 75) return;
    lastTypingSfxAt = Date.now();
    playSfx("key");
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".header-profile-wrap")) { $("profileMenu").classList.add("hidden"); $("profileButton").setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("keydown", (event) => { if (event.key !== "Escape") return;
    $("modalBackdrop").classList.add("hidden");
    // 랭킹전 준비 화면은 [나가기]로만 닫는다.
    if (jobPicker.mode !== "ranked") closeJobPicker();
  });
  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-volume-toggle]")) toggleVolumePanel();
    else if (event.target.closest("#volumePanelClose") || !event.target.closest("#volumePanel")) toggleVolumePanel(false);
  });
  document.addEventListener("input", (event) => { const { volumeSlider: kind } = event.target.dataset; if (kind) setVolume(kind, event.target.value); });
  document.addEventListener("change", (event) => { if (event.target.dataset.volumeSlider === "game") playSfx("coin"); });
  $("soundSettingsButton").addEventListener("click", openSoundSettings);
  $("musicList").addEventListener("click", (event) => { const { music } = event.target.closest("[data-music]")?.dataset || {}; if (music) MUSIC.choose(music); });
}

function updateClock() {
  const now = new Date().toLocaleTimeString(LANG.locale, { hour: "2-digit", minute: "2-digit", hour12: false });
  $("phoneClock").textContent = now;
  const activeGame = state.screen === "gameScreen" && state.game && !state.tutorialMode;
  const gameSeconds = state.game?.ended ? 0 : Number.isFinite(state.game?.clientEndsAt)
    ? Math.max(0, Math.ceil((state.game.clientEndsAt - Date.now()) / 1000))
    : Math.max(0, Number(state.game?.seconds || 0));
  const visibleClock = activeGame ? formatTimer(gameSeconds) : now;
  $("desktopClock").textContent = visibleClock;
  $("gameClock").textContent = visibleClock;
}

setupEvents();
updateProfileUI();
loadGoogleAuthState();
renderRoomList();
initializeOnlinePlay();
setupLeavePrompt();
window.VoiceChat?.setVolume(volume.voice / 100);
renderVolumePanel();
updateClock();
setInterval(updateClock, 30_000);
