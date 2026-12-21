"use strict";

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const storeRead = (key, fallback) => { try { const value = localStorage.getItem(key); return value === null ? fallback : value; } catch { return fallback; } };
const storeWrite = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode: keep this session in memory */ } };
const makeId = (prefix = "id") => `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
const BOT_CATALOG = window.BotEngine.catalog;
const MISSION_INTERVAL_SECONDS = 7 * 60;
const MIN_TOPIC_WORDS = 50;
const SKIP_BALLOT = "__skip__";
const mafiaMissionCountFor = (minutes) => Math.min(10, Math.max(1, Math.ceil(minutes / 10)));
const mafiaRerollLimitFor = (minutes) => Math.min(5, Math.max(1, Math.ceil(minutes / 10)));
const maxMafiaCountFor = (players) => Math.max(1, Math.min(5, Math.floor(players / 5)));
const MISSION_LOCATIONS = [
  { id: "general", type: "chat", value: "general", label: "공용 채팅" },
  { id: "station", type: "chat", value: "station", label: "역-앞 채팅" },
  { id: "photos", type: "chat", value: "photos", label: "사진-공유 채팅" },
];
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
  aiYes: "./assets/sfx/tts/ai-yes.wav",
  aiMaybe: "./assets/sfx/tts/ai-maybe.wav",
  aiNo: "./assets/sfx/tts/ai-no.wav",
  aiLimit: "./assets/sfx/tts/ai-limit.wav",
  gameStarted: "./assets/sfx/tts/game-started.wav",
  investigationStarted: "./assets/sfx/tts/investigation-start.wav",
  voteStarted: "./assets/sfx/tts/vote-start.wav",
  assassinated: "./assets/sfx/tts/assassinated.wav",
  identityLeaked: "./assets/sfx/tts/identity-leaked.wav",
  mafiaVictory: "./assets/sfx/tts/mafia-victory.wav",
  citizenVictory: "./assets/sfx/tts/citizen-victory.wav",
});
const sfxPlayers = new Map();
let voiceQueueTail = Promise.resolve();
let lastTypingSfxAt = 0;

const state = {
  userId: storeRead("blockout_user_id", makeId("guest")),
  nickname: storeRead("blockout_nickname", "게스트"),
  lastPostedNickname: "",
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
  pendingVotePhoto: null,
  photoMode: "chat",
  photoUrlToRevoke: null,
  toastTimer: null,
  onlineReady: false,
  onlineConnected: false,
  onlineRanking: [],
  onlineLastStartedAt: 0,
  onlineShownEndAt: 0,
  onlineShownLiveAt: 0,
  onlineShownVoteKey: "",
  identityPostSelectionId: "",
  identityPostSelectionLabel: "",
  onlinePrepStartedAt: 0,
  onlineStartCutinPending: false,
  onlineGameAbandoned: false,
  onlineTickerId: null,
  onlineSettingsTimer: null,
  topicCatalog: [],
  topicCatalogLoading: false,
  topicSearch: "",
  pendingVoteFile: null,
  pendingChatFile: null,
  openPostId: null,
  snsProfileId: null,
  observedPostIds: new Set(),
  seenPrivateNoticeIds: new Set(),
  lastDeathCount: 0,
  voteChatDraft: "",
  localVoteDraft: null,
  rooms: [],
};
storeWrite("blockout_user_id", state.userId);

function isOnlineRoom() { return Boolean(state.room?.online); }
function onlineSend(type, payload = {}) {
  if (!window.OnlineGame?.connected) { toast("온라인 서버에 연결하는 중입니다."); return false; }
  return window.OnlineGame.send(type, payload);
}
function onlineGameAction(action, data = {}) {
  if (!isOnlineRoom()) return false;
  return onlineSend("game.action", { action, data });
}
function fileAsDataUrl(file) {
  if (!file) return Promise.resolve(null);
  const maxUploadBytes = 500_000;
  const encode = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
    reader.onerror = () => reject(new Error("Could not read image data."));
    reader.readAsDataURL(blob);
  });
  if (typeof createImageBitmap !== "function") {
    if (file.size > maxUploadBytes) return Promise.reject(new Error("Photo is too large. Please choose a smaller image."));
    return encode(file);
  }
  return createImageBitmap(file, { imageOrientation: "from-image" }).then(async (bitmap) => {
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d", { alpha: false })?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    for (const quality of [.72, .54, .38]) {
      const compressed = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
      if (compressed && compressed.size <= maxUploadBytes) return encode(compressed);
    }
    throw new Error("Photo is too large after compression. Please choose a simpler image.");
  });
}
function syncOnlineRoomSettings() {
  if (!isOnlineRoom() || state.room.hostId !== state.userId) return;
  clearTimeout(state.onlineSettingsTimer);
  state.onlineSettingsTimer = setTimeout(() => onlineSend("room.settings", {
    durationMinutes: state.room.durationMinutes,
    mafiaCount: state.room.mafiaCount,
    topicIds: state.room.topicIds,
  }), 180);
}

function loadRoomTopicCatalog() {
  if (state.topicCatalog.length || state.topicCatalogLoading) return;
  state.topicCatalogLoading = true;
  fetch("./assets/topic-words/index.json", { cache: "force-cache" }).then((response) => {
    if (!response.ok) throw new Error("주제 목록을 불러오지 못했습니다.");
    return response.json();
  }).then((catalog) => {
    state.topicCatalog = (Array.isArray(catalog.topics) ? catalog.topics : []).filter((topic) => topic?.id && Number(topic.count) > 0);
    if (state.room && state.screen === "lobbyScreen") renderLobby();
  }).catch(() => {
    $("roomTopicOptions").innerHTML = '<small class="room-topic-load-error">주제 목록을 불러오지 못했습니다. 새로고침해 주세요.</small>';
    $("roomTopicCount").textContent = "불러오기 실패";
  }).finally(() => { state.topicCatalogLoading = false; });
}

function renderRoomTopicPicker(isHost) {
  const room = state.room;
  if (!room) return;
  room.topicIds = Array.isArray(room.topicIds) && room.topicIds.length ? [...new Set(room.topicIds)] : ["topic-015"];
  $("roomTopicSearch").disabled = !isHost;
  if ($("roomTopicSearch").value !== state.topicSearch) $("roomTopicSearch").value = state.topicSearch;
  if (!state.topicCatalog.length) {
    $("roomTopicCount").textContent = state.topicCatalogLoading ? "주제 불러오는 중" : "주제를 불러오지 못했습니다";
    $("roomTopicOptions").innerHTML = state.topicCatalogLoading ? '<small>주제 목록을 불러오는 중입니다.</small>' : '<small class="room-topic-load-error">주제 목록을 불러오지 못했습니다.</small>';
    $("roomTopicSelection").textContent = "";
    loadRoomTopicCatalog();
    return;
  }
  const query = state.topicSearch.trim().toLocaleLowerCase("ko-KR");
  const matches = state.topicCatalog.filter((topic) => !query || `${topic.name} ${topic.pageTitle || ""}`.toLocaleLowerCase("ko-KR").includes(query));
  $("roomTopicCount").textContent = `${room.topicIds.length}개 선택 · ${matches.length}개 주제`;
  $("roomTopicOptions").innerHTML = matches.length ? matches.map((topic) => `<label class="room-topic-option ${room.topicIds.includes(topic.id) ? "selected" : ""}"><input type="checkbox" data-room-topic="${esc(topic.id)}" ${room.topicIds.includes(topic.id) ? "checked" : ""} ${isHost ? "" : "disabled"} /><span>${esc(topic.name)}</span><small>${Number(topic.count).toLocaleString()}개</small></label>`).join("") : '<small class="room-topic-empty">검색 결과가 없습니다.</small>';
  const selectedNames = room.topicIds.map((id) => state.topicCatalog.find((topic) => topic.id === id)?.name).filter(Boolean);
  $("roomTopicSelection").textContent = selectedNames.length ? `선택됨: ${selectedNames.slice(0, 5).join(" · ")}${selectedNames.length > 5 ? ` 외 ${selectedNames.length - 5}개` : ""}` : "주제를 하나 이상 선택해 주세요.";
}
function setMafiaCount(value) {
  if (!state.room || state.room.hostId !== state.userId) return;
  const maximum = maxMafiaCountFor(state.room.members.length);
  state.room.mafiaCount = Math.min(maximum, Math.max(1, Number(value) || 1));
  $("mafiaCountRange").max = String(maximum);
  $("mafiaCountRange").value = String(state.room.mafiaCount);
  $("mafiaCountOutput").textContent = `${state.room.mafiaCount}명`;
  $("mafiaCountHelp").textContent = `현재 인원 기준 최대 ${maximum}명 · 추가 마피아마다 투표 기회 +2`;
  $("mafiaCountDown").disabled = state.room.mafiaCount <= 1;
  $("mafiaCountUp").disabled = state.room.mafiaCount >= maximum;
  syncOnlineRoomSettings();
}

function avatarLetter(name) { return Array.from(String(name || "게스트"))[0] || "?"; }
function avatarMarkup(name, picture = null, className = "post-avatar") {
  const safePicture = typeof picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(picture) ? picture : "";
  return '<span class="' + className + '">' + (safePicture ? '<img src="' + esc(safePicture) + '" alt="" referrerpolicy="no-referrer" />' : esc(avatarLetter(name))) + '</span>';
}
function durationLabel(minutes) { return minutes === 60 ? "1시간" : `${minutes}분`; }
function userNickname() { return state.nickname || "게스트"; }
function currentPlayer() { return state.game?.players.find((player) => player.id === state.userId); }
function findPlayer(playerId) { return state.game?.players.find((player) => player.id === playerId); }
function isBlockedByUser(playerId) { return currentPlayer()?.blocks.has(playerId) || false; }
function activeBots() { return state.room?.members.filter((member) => member.isBot) || []; }
function getBotProfile(botId) { return BOT_CATALOG.find((bot) => bot.id === botId); }
function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
function normalizeMissionWord(value) { return String(value || "").normalize("NFKC").toLocaleLowerCase("ko-KR").trim(); }
function missionSignature(mission) {
  return [mission.missionType, mission.location?.id || "", mission.targetId || "", [...mission.words].sort().join("|")].join("::");
}

function topicWordSet(words) {
  return new Set((words || []).map((word) => String(word).normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[^\p{L}\p{N}]/gu, "")).filter((word) => word.length >= 2));
}

function hasTopicWord(words, text) {
  const tokens = String(text || "").normalize("NFKC").toLocaleLowerCase("ko-KR").match(/[\p{L}\p{N}]+/gu) || [];
  const particles = ["에게서", "으로", "에서", "에게", "부터", "까지", "처럼", "보다", "은", "는", "이", "가", "을", "를", "의", "에", "와", "과", "로", "도", "만"];
  for (let start = 0; start < tokens.length; start += 1) {
    let phrase = "";
    for (let end = start; end < Math.min(tokens.length, start + 6); end += 1) {
      phrase += tokens[end];
      if (words.has(phrase)) return true;
      for (const particle of particles) if (phrase.endsWith(particle) && phrase.length - particle.length >= 2 && words.has(phrase.slice(0, -particle.length))) return true;
    }
  }
  return false;
}

function makeUniqueMission(game, owner, kind, cycle) {
  const wordPool = Array.isArray(game.topicWords) ? game.topicWords : [];
  if (wordPool.length < 3) throw new Error("이 방의 주제 단어를 불러오지 못했습니다.");
  const targets = game.players.filter((player) => player.id !== owner.id);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const missionType = Math.random() < .5 ? "sayWord" : "induceWord";
    const words = shuffle(wordPool).slice(0, 3);
    const mission = {
      id: makeId("mission"),
      ownerId: owner.id,
      topicId: game.topicId,
      targetId: missionType === "induceWord" ? targets[Math.floor(Math.random() * targets.length)]?.id : null,
      location: missionType === "sayWord" ? MISSION_LOCATIONS[Math.floor(Math.random() * MISSION_LOCATIONS.length)] : null,
      words,
      word: null,
      selectedAt: 0,
      completed: false,
      status: "active",
      cycle,
      kind,
      missionType,
      promptCount: 0,
    };
    const signature = missionSignature(mission);
    if (game.missionSignatures.has(signature)) continue;
    game.missionSignatures.add(signature);
    return mission;
  }
  for (let first = 0; first < wordPool.length - 2; first += 1) {
    for (let second = first + 1; second < wordPool.length - 1; second += 1) {
      for (let third = second + 1; third < wordPool.length; third += 1) {
        const words = [wordPool[first], wordPool[second], wordPool[third]];
        for (const location of shuffle(MISSION_LOCATIONS)) {
          const mission = { id: makeId("mission"), ownerId: owner.id, topicId: game.topicId, targetId: null, location, words: shuffle(words), word: null, selectedAt: 0, completed: false, status: "active", cycle, kind, missionType: "sayWord", promptCount: 0 };
          const signature = missionSignature(mission);
          if (!game.missionSignatures.has(signature)) { game.missionSignatures.add(signature); return mission; }
        }
        for (const target of shuffle(targets)) {
          const mission = { id: makeId("mission"), ownerId: owner.id, topicId: game.topicId, targetId: target.id, location: null, words: shuffle(words), word: null, selectedAt: 0, completed: false, status: "active", cycle, kind, missionType: "induceWord", promptCount: 0 };
          const signature = missionSignature(mission);
          if (!game.missionSignatures.has(signature)) { game.missionSignatures.add(signature); return mission; }
        }
      }
    }
  }
  throw new Error("No unique mission combinations remain for this match.");
}

function activeMafiaMissions(game = state.game) {
  return game?.mafiaMissions.filter((mission) => mission.status === "active") || [];
}

function allWordMissions(game) {
  return [...activeMafiaMissions(game), ...[...game.citizenMissions.values()].flat().filter((mission) => mission.status === "active")];
}

function ensureActiveMafiaMissionSlots(game) {
  if (!game || game.ended || game.mafiaCompletedCount >= game.mafiaMissionTarget) return;
  for (const mafia of game.players.filter((player) => player.role === "mafia")) {
    if ((game.mafiaCompletedById?.get(mafia.id) || 0) >= game.mafiaMissionCountPerMafia) continue;
    if (activeMafiaMissions(game).some((mission) => mission.ownerId === mafia.id)) continue;
    game.mafiaMissions.push(makeUniqueMission(game, mafia, "mafia", game.missionCycle));
  }
}

function issueMissionCycle(game) {
  if (!game || game.ended) return;
  game.missionCycle += 1;
  const citizens = game.players.filter((player) => player.role === "citizen");
  citizens.forEach((citizen) => {
    const missions = game.citizenMissions.get(citizen.id) || [];
    missions.push(makeUniqueMission(game, citizen, "citizen", game.missionCycle));
    game.citizenMissions.set(citizen.id, missions);
  });
  renderMissionApp();
}

function playSfx(name) {
  const url = SFX[name];
  if (!url) return;
  let audio = sfxPlayers.get(name);
  if (!audio) {
    audio = new Audio(url);
    audio.preload = "auto";
    audio.volume = name === "key" ? .12 : name === "click" ? .2 : .36;
    sfxPlayers.set(name, audio);
  }
  audio.pause();
  try { audio.currentTime = 0; } catch { /* audio metadata may still be loading */ }
  const playback = audio.play();
  if (name === "key" || name === "click") {
    playback?.then(() => setTimeout(() => { audio.pause(); try { audio.currentTime = 0; } catch { /* ignore an unloaded audio source */ } }, name === "key" ? 105 : 125)).catch(() => {});
  } else playback?.catch(() => {});
}

function playAudioToEnd(url, volume = .86) {
  if (!url) return Promise.resolve();
  return new Promise((resolve) => {
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.volume = volume;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    audio.addEventListener("ended", finish, { once: true });
    audio.addEventListener("error", finish, { once: true });
    audio.play().catch(finish);
  });
}

function playSfxToEnd(name) {
  return playAudioToEnd(SFX[name], name === "start" ? .5 : .42);
}

function playVoice(name) {
  const url = VOICE[name];
  if (!url) return Promise.resolve();
  const playback = voiceQueueTail.then(() => playAudioToEnd(url));
  voiceQueueTail = playback.catch(() => {});
  return playback;
}

let gameAudioUnlocked = false;
function unlockGameAudio() {
  if (gameAudioUnlocked) return;
  gameAudioUnlocked = true;
  // Prime a real media element during a user gesture so later WebSocket-driven
  // voice replies are allowed to play by the browser's autoplay policy.
  const audio = new Audio(VOICE.aiYes);
  audio.preload = "auto";
  audio.muted = true;
  const started = audio.play();
  started?.then(() => {
    audio.pause();
    audio.currentTime = 0;
    audio.muted = false;
  }).catch(() => { gameAudioUnlocked = false; });
}

function voiceForInvestigationAnswer(answer) {
  if (answer === "네 그렇습니다.") return "aiYes";
  if (answer === "그럴 수도 있습니다.") return "aiMaybe";
  if (answer === "전혀 아닙니다.") return "aiNo";
  if (answer === "해당 피해자에 대한 질문 횟수를 초과해 알려드릴 수 없습니다.") return "aiLimit";
  return null;
}

function toast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  const gameNotice = $("gameTaskbarNotice");
  if (gameNotice) gameNotice.textContent = message;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("visible"), 2400);
}

function speechToast(message, voiceName) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
  const gameNotice = $("gameTaskbarNotice");
  if (gameNotice) gameNotice.textContent = message;
  clearTimeout(state.toastTimer);
  playVoice(voiceName).then(() => {
    state.toastTimer = setTimeout(() => element.classList.remove("visible"), 250);
  });
}

function showScreen(id) {
  const keepDesktop = id === "roomsScreen" || id === "lobbyScreen";
  document.querySelectorAll(".screen").forEach((screen) => {
    const keepHome = keepDesktop && screen.id === "homeScreen";
    screen.classList.toggle("hidden", screen.id !== id && !keepHome);
  });
  state.screen = id;
  document.body.classList.toggle("game-immersive", id === "gameScreen");
  document.body.classList.toggle("home-active", id === "homeScreen" || keepDesktop);
  if (id !== "gameScreen") document.body.classList.remove("game-starting");
  $("profileMenu").classList.add("hidden");
  $("profileButton").setAttribute("aria-expanded", "false");
  const activeWindow = $("taskbarActiveWindow");
  if (activeWindow) activeWindow.textContent = id === "roomsScreen" ? "온라인 대전" : id === "lobbyScreen" ? (state.room?.name || "대기실") : id === "gameScreen" ? "게임" : "라꾸까라차";
  window.scrollTo({ top: 0, behavior: id === "gameScreen" ? "auto" : "smooth" });
}

function openModal({ title, body, kicker = "라꾸까라차 / 안내", confirmText = "확인", cancelText = "취소", hideCancel = false, onConfirm = null, onCancel = null }) {
  $("modalTitle").textContent = title;
  $("modalWindowTitle").textContent = title;
  $("modalKicker").textContent = kicker;
  $("modalBody").innerHTML = body;
  $("modalBackdrop").classList.toggle("rules-modal-open", body.includes("rules-grid"));
  $("modalConfirm").textContent = confirmText;
  $("modalCancel").textContent = cancelText;
  $("modalActions").classList.toggle("single-action", hideCancel);
  $("modalBackdrop").classList.remove("hidden");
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
  $("modalConfirm").focus();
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
  $("headerNickname").textContent = userNickname();
  $("headerAvatarInitial").textContent = avatarLetter(userNickname());
  $("headerAvatarInitial").hidden = Boolean(state.googleProfile?.picture);
  $("headerAvatarImage").hidden = !state.googleProfile?.picture;
  if (state.googleProfile?.picture) $("headerAvatarImage").src = state.googleProfile.picture;
  else $("headerAvatarImage").removeAttribute("src");
  $("phoneProfileName").textContent = userNickname();
  $("phoneProfileInitial").textContent = avatarLetter(userNickname());
  $("phoneProfileInitial").hidden = Boolean(state.googleProfile?.picture);
  $("phoneProfileImage").hidden = !state.googleProfile?.picture;
  if (state.googleProfile?.picture) $("phoneProfileImage").src = state.googleProfile.picture;
  else $("phoneProfileImage").removeAttribute("src");
  $("profileMenuStatus").textContent = state.googleProfile
    ? "Google 연결 · " + state.googleProfile.email
    : "Google 계정을 연결하면 프로필 사진을 사용할 수 있어요.";
  $("phoneProfileStatus").textContent = state.googleProfile
    ? "Google 연결됨 · " + state.googleProfile.email
    : "Google 계정을 연결해 프로필 사진을 가져올 수 있어요.";
  const connectState = state.googleProfile ? "연결됨" : state.googleClientId ? "연결하기" : state.googleConfigReady ? "서버 설정 필요" : "설정 확인 중";
  $("googleHeaderConnectState").textContent = connectState;
  $("googlePhoneConnectState").textContent = state.googleProfile ? "연결 상태와 해제 관리" : state.googleClientId ? "프로필 사진과 이름 연결" : "서버 Google 설정 필요";
  $("googleProfileConnect").querySelector("b").textContent = state.googleProfile ? "Google 연결 관리" : "Google 계정 연결";
  $("profileNicknameInput").value = userNickname();
  const postNickname = $("postNickname");
  if (postNickname && !postNickname.value) postNickname.value = userNickname();
}

function setNickname(nextName, fromPost = false) {
  const safeName = String(nextName || "").trim().replace(/[\r\n\t]/g, " ").slice(0, 18);
  if (!safeName) { toast("닉네임을 입력해 주세요."); return false; }
  if (fromPost) {
    if (state.lastPostedNickname && safeName !== state.lastPostedNickname) audit("profile.nickname_change", state.room?.id, safeName);
    state.lastPostedNickname = safeName;
    return true;
  }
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

function renderRanking() {
  if (state.onlineReady) {
    const ranking = state.onlineRanking.slice(0, 5);
    if (!ranking.length) {
      $("rankingList").innerHTML = '<div class="ranking-empty">온라인 승리 점수를 기록한 유저가 아직 없습니다.</div>';
      return;
    }
    $("rankingList").innerHTML = ranking.map((item, index) => `<div class="rank-row"><span class="rank-no">${String(index + 1).padStart(2, "0")}</span><span class="rank-avatar">${esc(avatarLetter(item.nickname))}</span><span class="rank-name">${esc(item.nickname)}${item.id === state.userId ? " · 나" : ""}</span><span class="rank-score">${Number(item.score || 0).toLocaleString()} P</span></div>`).join("");
    return;
  }
  const stored = (() => { try { return JSON.parse(storeRead("blockout_scores", "{}")); } catch { return {}; } })();
  const ownScore = Number(stored[state.userId] || 0);
  const base = ownScore > 0 ? [{ id: state.userId, nickname: userNickname(), score: ownScore }] : [];
  if (!base.length) {
    $("rankingList").innerHTML = '<div class="ranking-empty">아직 기록된 순위 점수가 없습니다.</div>';
    return;
  }
  $("rankingList").innerHTML = base.slice(0, 5).map((item, index) => `<div class="rank-row"><span class="rank-no">${String(index + 1).padStart(2, "0")}</span><span class="rank-avatar">${esc(avatarLetter(item.nickname))}</span><span class="rank-name">${esc(item.nickname)}${item.id === state.userId ? " · 나" : ""}</span><span class="rank-score">${item.score.toLocaleString()} P</span></div>`).join("");
}

function showRankingWindow() {
  const rows = $("rankingList").innerHTML || '<div class="ranking-empty">아직 기록된 순위 점수가 없습니다.</div>';
  openModal({
    title: "이번 시즌 랭킹",
    kicker: "TOP 5",
    body: `<div class="ranking-window-list">${rows}</div><div class="rank-note">마피아 팀 승리 <b>+100</b><br />시민 팀 승리 <b>+20</b></div>`,
    confirmText: "닫기",
    hideCancel: true,
  });
}

function renderRoomList() {
  if (!state.rooms.length) {
    $("roomList").innerHTML = '<div class="room-list-empty"><b>열린 사설방이 없습니다.</b><span>새 방을 만들거나 초대 링크로 참가하세요.</span></div>';
    return;
  }
  $("roomList").innerHTML = state.rooms.map((room) => {
    const botCount = Number.isFinite(room.botCount) ? room.botCount : room.botIds.length;
    const count = Number.isFinite(room.memberCount) ? room.memberCount : botCount + 1;
    return `<article class="room-row"><div class="room-row-info"><b>${esc(room.name)}</b><span>방장 ${esc(room.host)} · ${count} / 30명 · 코드 ${esc(room.id)}</span><div class="room-row-tags"><i>${esc(room.topicName || "일반")}</i>${botCount ? `<i>봇 ${botCount}</i>` : ""}</div></div><button class="secondary-button compact-button" data-join-room="${esc(room.id)}" ${count >= 30 ? "disabled" : ""}>참가</button></article>`;
  }).join("");
}

function createMemberFromBot(profile) {
  return { id: profile.id, nickname: profile.nickname, isBot: true, style: profile.style, avatar: avatarLetter(profile.nickname), blocks: new Set(), nextPostAt: 0, profile };
}

function createUserMember() {
  return { id: state.userId, nickname: userNickname(), isBot: false, style: "플레이어", avatar: avatarLetter(userNickname()), avatarUrl: state.googleProfile?.picture || null, blocks: new Set() };
}

function joinRoom(seed) {
  if (seed?.online && window.OnlineGame) { onlineSend("room.join", { roomId: seed.id }); return; }
  toast("온라인 서버에서 만든 방만 참가할 수 있습니다.");
}

async function newRoom(name) {
  if (!window.OnlineGame) { toast("온라인 서버 설정을 확인해 주세요."); return; }
  if (state.roomCreating) return;
  state.roomCreating = true;
  try {
    if (!window.OnlineGame.connected) {
      toast("온라인 서버에 연결 중입니다. 잠시만 기다려 주세요.");
      await window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    if (!window.OnlineGame.send("room.create", { name })) throw new Error("방을 만들지 못했습니다. 서버 연결을 확인해 주세요.");
  } catch (error) {
    if (!window.OnlineGame.connected) setOnlineConnectionStatus("온라인 서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    toast(error?.message || "온라인 방을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.");
  } finally {
    state.roomCreating = false;
  }
}

function renderLobby() {
  if (!state.room) return;
  const room = state.room;
  const isHost = room.hostId === state.userId;
  $("roomCodeLabel").textContent = room.id;
  $("lobbyRoomName").textContent = room.name;
  $("lobbyHostName").textContent = room.members.find((member) => member.id === room.hostId)?.nickname || "참가자";
  $("lobbyPlayerCount").textContent = `${room.members.length} / 30`;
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
  const mafiaMaximum = maxMafiaCountFor(room.members.length);
  room.mafiaCount = Math.min(mafiaMaximum, Math.max(1, Number(editingMafiaCount ? mafiaRange.value : room.mafiaCount) || 1));
  mafiaRange.max = String(mafiaMaximum);
  if (!editingMafiaCount) mafiaRange.value = String(room.mafiaCount);
  mafiaRange.disabled = !isHost;
  $("mafiaCountOutput").textContent = `${room.mafiaCount}명`;
  $("mafiaCountHelp").textContent = `현재 인원 기준 최대 ${mafiaMaximum}명 · 추가 마피아마다 투표 기회 +2`;
  $("mafiaCountDown").disabled = !isHost || room.mafiaCount <= 1;
  $("mafiaCountUp").disabled = !isHost || room.mafiaCount >= mafiaMaximum;
  renderRoomTopicPicker(isHost);
  $("lobbyPlayerList").innerHTML = room.members.map((member) => `<div class="lobby-player-row">${avatarMarkup(member.nickname, member.avatarUrl, "avatar-block")}<span class="lobby-person"><b>${esc(member.nickname)}${member.id === state.userId ? " · 나" : ""}</b><small>${member.isBot ? `준비된 봇 · ${esc(member.style)}` : "온라인 플레이어"}</small></span>${member.id === room.hostId ? "<i class=\"host-chip\">HOST</i>" : ""}${member.isBot ? "<i class=\"bot-chip\">BOT</i>" : ""}</div>`).join("");
  const hostSelect = $("hostSelect");
  const previousHostSelection = hostSelect.value;
  const hostCandidates = room.members.filter((member) => member.id !== state.userId && !member.isBot && (!room.online || member.connected));
  hostSelect.innerHTML = hostCandidates.length
    ? hostCandidates.map((member) => `<option value="${esc(member.id)}">${esc(member.nickname)}</option>`).join("")
    : "<option value=\"\">다른 접속 중인 플레이어 없음</option>";
  if (hostCandidates.some((member) => member.id === previousHostSelection)) hostSelect.value = previousHostSelection;
  hostSelect.disabled = !isHost || !hostCandidates.length;
  $("transferHost").disabled = !isHost || !hostCandidates.length;
  $("disbandRoom").classList.toggle("hidden", !isHost);
  $("addBotButton").disabled = !isHost || room.members.length >= 30 || BOT_CATALOG.every((bot) => room.members.some((member) => member.id === bot.id));
  $("addBotButton").textContent = `＋ 봇 추가 · ${BOT_CATALOG.length}종`;
  $("startMatchButton").disabled = room.online && room.gameActive ? false : !isHost || room.members.length < (room.online ? 3 : 2);
  $("startMatchButton").textContent = room.online && room.gameActive ? "게임으로 돌아가기 →" : isHost ? "게임 시작 →" : "방장 시작 대기";
  $("lobbyChatFeed").innerHTML = room.chat.slice(-45).map((message) => `<div class="lobby-chat-message"><b>${esc(message.nickname)}</b><small>${new Date(message.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</small><p>${esc(message.text)}</p></div>`).join("");
  $("lobbyChatFeed").scrollTop = $("lobbyChatFeed").scrollHeight;
}

function availableBots() {
  const used = new Set(state.room?.members.filter((member) => member.isBot).map((member) => member.id));
  return BOT_CATALOG.filter((bot) => !used.has(bot.id));
}

function addRandomBot() {
  if (isOnlineRoom()) { onlineSend("room.bot.add"); return; }
  if (!state.room || state.room.hostId !== state.userId) { toast("봇은 방장만 추가할 수 있어요."); return; }
  const available = availableBots();
  if (!available.length || state.room.members.length >= 30) { toast("추가할 수 있는 봇이 없거나 방이 가득 찼어요."); return; }
  const profile = available[Math.floor(Math.random() * available.length)];
  state.room.members.push(createMemberFromBot(profile));
  state.room.chat.push({ nickname: "진행 기록", text: `${profile.nickname} 봇이 참가했습니다. (${profile.style})`, at: Date.now(), system: true });
  renderLobby();
  toast(`${profile.nickname} 봇이 참가했어요.`);
}

function transferHost() {
  const nextHost = $("hostSelect").value;
  if (!state.room || !nextHost) return;
  const member = state.room.members.find((item) => item.id === nextHost);
  if (!member) return;
  if (isOnlineRoom()) {
    openModal({ title: "HOST TRANSFER", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p>`, confirmText: "위임", onConfirm: () => onlineSend("room.host.transfer", { playerId: member.id }) });
    return;
  }
  openModal({ title: "방장 위임", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p><p>다시 방장 권한을 받으려면 새 방장이 위임해야 합니다.</p>`, confirmText: "위임", onConfirm: () => { state.room.hostId = member.id; audit("room.host_transfer"); renderLobby(); toast(`${member.nickname}님에게 방장을 위임했습니다.`); } });
}

function disbandRoom() {
  if (!state.room || state.room.hostId !== state.userId) return;
  if (isOnlineRoom()) {
    openModal({ title: "사설방 해산", body: "방을 닫고 모든 참가자를 내보낼까요?", confirmText: "방 해산", onConfirm: () => onlineSend("room.disband") });
    return;
  }
  openModal({ title: "사설방 해산", body: "이 방을 닫고 모든 참가자를 목록으로 돌려보낼까요?", confirmText: "방 해산", onConfirm: () => { audit("room.disband"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function leaveLobby() {
  if (!state.room) { showScreen("roomsScreen"); return; }
  if (isOnlineRoom()) {
    openModal({ title: "대기실 나가기", body: "현재 사설방에서 나올까요?", confirmText: "나가기", onConfirm: () => onlineSend("room.leave") });
    return;
  }
  if (state.room.hostId === state.userId && state.room.members.length > 1) {
    toast("방장이라면 먼저 방장을 위임하거나 방을 해산해 주세요.");
    return;
  }
  openModal({ title: "대기실 나가기", body: "현재 대기실에서 나와 사설방 목록으로 돌아갈까요?", confirmText: "나가기", onConfirm: () => { audit("room.leave"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

async function copyInvite() {
  if (!state.room) return;
  const invite = `${location.origin}${location.pathname}?room=${encodeURIComponent(state.room.id)}`;
  try {
    await navigator.clipboard.writeText(invite);
    toast("초대 링크를 복사했습니다.");
  } catch {
    openModal({ title: "초대 링크", body: `<p>이 링크를 공유하면 같은 방을 찾을 수 있습니다.</p><input class="modal-input" value="${esc(invite)}" readonly aria-label="초대 링크" />`, confirmText: "닫기", hideCancel: true });
  }
}

function addLobbyChat(text) {
  const clean = String(text || "").trim().slice(0, 160);
  if (!clean || !state.room) return;
  if (isOnlineRoom()) { onlineSend("room.chat", { text: clean }); return; }
  state.room.chat.push({ nickname: userNickname(), text: clean, at: Date.now() });
  const bot = activeBots()[Math.floor(Math.random() * Math.max(1, activeBots().length))];
  renderLobby();
  if (bot) setTimeout(() => {
    if (!state.room) return;
    state.room.chat.push({ nickname: bot.nickname, text: ["게임 시작하면 제가 먼저 글 하나 써볼게요.", "방 규칙 확인했어요. 봇도 중복 없이 들어와 있네요.", "저는 일단 다른 사람 말부터 잘 들어볼게요."][Math.floor(Math.random() * 3)], at: Date.now() });
    if (state.screen === "lobbyScreen") renderLobby();
  }, 650);
}

function startMatch() {
  if (isOnlineRoom() && state.room.gameActive && state.game) {
    state.onlineGameAbandoned = false;
    onlineGameAction("rejoin");
    showScreen("gameScreen");
    setPhoneView("home");
    renderGame();
    return;
  }
  if (!state.room || state.room.hostId !== state.userId) { toast("방장만 게임을 시작할 수 있어요."); return; }
  if (!isOnlineRoom()) { toast("새 SNS 수사 게임은 온라인 서버가 필요합니다."); return; }
  state.onlineStartCutinPending = true;
  clearTimeout(state.onlineSettingsTimer);
  onlineSend("room.settings", {
    durationMinutes: state.room.durationMinutes,
    mafiaCount: state.room.mafiaCount,
    topicIds: [...state.room.topicIds],
  });
  if (!onlineSend("game.start")) state.onlineStartCutinPending = false;
}

function preparePixelCurtain() {
  const curtain = $("pixelCurtain");
  if (!curtain || curtain.childElementCount) return;
  const columns = 18;
  const rows = 10;
  const centerX = (columns - 1) / 2;
  const centerY = (rows - 1) / 2;
  const waves = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const wave = Math.round(Math.abs(x - centerX) + Math.abs(y - centerY));
      waves.push(wave);
      const pixel = document.createElement("i");
      pixel.className = "pixel-curtain-cell";
      pixel.style.setProperty("--pixel-wave", String(wave));
      curtain.append(pixel);
    }
  }
  curtain.style.setProperty("--pixel-columns", String(columns));
  curtain.style.setProperty("--pixel-waves", String(Math.max(...waves)));
}

function animatePixelCurtain(reveal) {
  const curtain = $("pixelCurtain");
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const maxWave = Number(curtain.style.getPropertyValue("--pixel-waves")) || 12;
  curtain.classList.remove("is-covering", "is-revealing");
  for (const pixel of curtain.children) {
    const wave = Number(pixel.style.getPropertyValue("--pixel-wave")) || 0;
    const sequence = reveal ? maxWave - wave : wave;
    pixel.style.setProperty("--pixel-delay", `${reduceMotion ? 0 : sequence * 28}ms`);
  }
  void curtain.offsetWidth;
  curtain.classList.add(reveal ? "is-revealing" : "is-covering");
  const duration = reduceMotion ? 60 : maxWave * 28 + 380;
  return new Promise((resolve) => setTimeout(resolve, duration));
}

let gameCutinQueue = Promise.resolve();
function queueGameCutin(kind, detail, after, resultSound = "win") {
  const queued = gameCutinQueue.then(() => showGameCutin(kind, detail, after, resultSound));
  gameCutinQueue = queued.catch(() => {});
  return queued;
}

async function showGameCutin(kind, detail, after, resultSound = "win") {
  const ending = kind === "end";
  const title = kind === "live" ? "\uC218\uC0AC \uD398\uC774\uC988 \uC2DC\uC791" : kind === "vote" ? "\uD22C\uD45C \uC2DC\uC791" : ending ? "\uAC8C\uC784 \uC885\uB8CC" : "\uAC8C\uC784 \uC2DC\uC791";
  const overlay = $("gameCutin");
  document.body.classList.toggle("game-starting", kind === "prep" || kind === "start" || kind === "live");
  preparePixelCurtain();
  $("cutinEyebrow").textContent = "\uB77C\uAFB8\uAE4C\uB77C\uCC28";
  $("cutinTitle").textContent = title;
  $("cutinSubtitle").textContent = detail;
  overlay.classList.remove("hidden", "message-visible");
  await animatePixelCurtain(false);
  overlay.classList.add("message-visible");
  const voiceName = ending
    ? detail.includes("\uB9C8\uD53C\uC544") ? "mafiaVictory" : detail.includes("\uC2DC\uBBFC") ? "citizenVictory" : null
    : kind === "live" ? "investigationStarted"
      : kind === "vote" ? "voteStarted"
        : kind === "prep" || kind === "start" ? "gameStarted" : null;
  const messageVisibleAt = performance.now();
  await Promise.all([playVoice(voiceName), playSfxToEnd(ending ? resultSound : "start")]);
  const minimumMessageTime = 2_000;
  const remainingMessageTime = minimumMessageTime - (performance.now() - messageVisibleAt);
  if (remainingMessageTime > 0) await new Promise((resolve) => setTimeout(resolve, remainingMessageTime));
  overlay.classList.remove("message-visible");
  await animatePixelCurtain(true);
  overlay.classList.add("hidden");
  overlay.classList.remove("cutin-start", "cutin-end");
  document.body.classList.remove("game-starting");
  after?.();
}

function setPhoneView(view) {
  const views = { players: "playersApp", sns: "chatApp", paint: "paintApp", notepad: "notepadApp", blocked: "blockedApp", profile: "phoneProfileApp", investigation: "investigationApp", vote: "voteApp" };
  $("phoneHome").classList.remove("hidden");
  Object.entries(views).forEach(([key, id]) => $(id).classList.toggle("hidden", key !== view));
  document.body.classList.toggle("game-app-open", view !== "home");
  if (state.game) state.game.currentApp = view;
  const labels = { home: "바탕 화면", players: "참가자", sns: "인터넷 · SNS", paint: "그림판", notepad: "메모장", blocked: "차단 관리", investigation: "AI 조사", vote: "투표 채팅", profile: "내 프로필" };
  $("phoneAppName").textContent = labels[view] || "바탕 화면";
  if (view === "sns") renderPostBoard();
  if (view === "players") renderPlayersApp();
  if (view === "paint") loadPaintCanvas();
  if (view === "notepad") loadGameNotes();
  if (view === "blocked") renderBlockList();
  if (view === "profile") updateProfileUI();
  if (view === "investigation") renderInvestigationApp();
  if (view === "vote") renderVoteApp();
}

function renderPlayersApp() {
  const game = state.game;
  if (!game) return;
  const alive = game.players.filter((player) => player.alive).length;
  const me = currentPlayer();
  const pendingAssassination = game.pendingAssassination?.length > 0;
  const readers = new Map((me?.role === "mafia" ? game.assassinationTargets || [] : []).map((reader) => [reader.id, reader]));
  const cooldown = Math.max(0, Number(game.assassinationCooldownSeconds) || 0);
  const canAssassinate = me?.role === "mafia" && me.alive && game.phase === "live" && !game.ended && cooldown === 0;
  const availableTargets = [...readers.keys()].filter((id) => game.players.some((player) => player.id === id && player.alive));
  $("playersAppSummary").innerHTML = `<b>${alive} / ${game.players.length}명 생존</b><span>내 역할: ${me?.role === "mafia" ? "마피아" : "시민"}</span>`;
  const executionDelay = Math.max(0, Number(game.assassinationDelaySeconds) || 0);
  const repeatWait = Math.max(0, Number(game.assassinationRepeatWaitSeconds) || 0);
  const assassinationNote = me?.role === "mafia" ? `<div class="mafia-assassination-note"><b>암살</b><span>${pendingAssassination ? `암살 예약 · ${esc(game.pendingAssassination[0].nickname)} · 실행까지 ${formatTimer(game.pendingAssassination[0].seconds)}` : game.phase !== "live" ? "수사 페이즈가 시작되면 인원수와 판 길이에 따른 대기 후 사용할 수 있습니다." : cooldown ? `다음 암살 가능까지 ${formatTimer(cooldown)}` : availableTargets.length ? `내 글을 최근에 읽은 생존 시민을 선택하세요. ${executionDelay}초 뒤 처리되며 이후 ${repeatWait}초 대기합니다.` : "최근 3분 안에 내 게시글을 읽은 생존 시민이 없습니다."}</span></div>` : "";
  $("gamePlayersAppList").innerHTML = game.players.map((player) => {
    const self = player.id === state.userId;
    const eligible = !self && player.alive && availableTargets.includes(player.id) && me?.role === "mafia" && me.alive && game.phase === "live" && !game.ended;
    return `<article class="game-player-app-row ${player.alive ? "alive" : "dead"}"><span class="player-app-avatar">${esc(avatarLetter(player.nickname))}</span><div><button type="button" class="game-player-name" data-sns-profile="${esc(player.id)}">${esc(player.nickname)}${self ? " · 나" : ""}</button><small>${player.alive ? "생존" : "관전 중"}${player.isBot ? " · 봇" : ""}</small></div>${self ? "" : `<div class="player-app-actions">${eligible ? `<button class="mafia-assassinate-button" data-assassinate-target="${esc(player.id)}" ${!canAssassinate || pendingAssassination ? "disabled" : ""}>${pendingAssassination ? "예약 중" : cooldown ? `대기 ${formatTimer(cooldown)}` : "암살 예약"}</button>` : ""}<button data-block-user="${esc(player.id)}">차단</button></div>`}</article>`;
  }).join("");
  if (assassinationNote) $("gamePlayersAppList").insertAdjacentHTML("afterbegin", assassinationNote);
}

function notesStorageKey() {
  return `ragugaracha_notes_${state.userId}`;
}

function paintStorageKey() {
  return `ragugaracha_paint_${state.userId}`;
}

function loadGameNotes() {
  const notes = $("gameNotes");
  if (!notes) return;
  const ownerKey = notesStorageKey();
  if (notes.dataset.owner !== ownerKey) {
    notes.value = storeRead(ownerKey, "");
    notes.dataset.owner = ownerKey;
  }
  $("notesSaveState").textContent = "자동 저장 · 내 기기에만 보관";
}

function loadPaintCanvas() {
  const canvas = $("gamePaintCanvas");
  if (!canvas) return;
  const ownerKey = paintStorageKey();
  if (canvas.dataset.owner === ownerKey) return;
  canvas.dataset.owner = ownerKey;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const saved = storeRead(ownerKey, "");
  if (!saved.startsWith("data:image/")) return;
  const image = new Image();
  image.onload = () => context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.src = saved;
}

function savePaintCanvas() {
  const canvas = $("gamePaintCanvas");
  if (!canvas) return;
  try { storeWrite(paintStorageKey(), canvas.toDataURL("image/png")); } catch { /* keep the drawing for this page session */ }
}

function setupPaintBoard() {
  const canvas = $("gamePaintCanvas");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  let drawing = false;
  let previous = null;
  const pointFor = (event) => {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) * canvas.width / box.width, y: (event.clientY - box.top) * canvas.height / box.height };
  };
  canvas.addEventListener("pointerdown", (event) => {
    drawing = true;
    previous = pointFor(event);
    canvas.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(previous.x, previous.y);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drawing) return;
    const point = pointFor(event);
    context.strokeStyle = $("paintColor").value;
    context.lineWidth = Math.max(3, canvas.width / canvas.getBoundingClientRect().width * 2.4);
    context.lineCap = "square";
    context.lineJoin = "miter";
    context.beginPath();
    context.moveTo(previous.x, previous.y);
    context.lineTo(point.x, point.y);
    context.stroke();
    previous = point;
  });
  const stopDrawing = () => { if (!drawing) return; drawing = false; previous = null; savePaintCanvas(); };
  canvas.addEventListener("pointerup", stopDrawing);
  canvas.addEventListener("pointercancel", stopDrawing);
}

function missionTypeDescription(mission) {
  return mission.missionType === "sayWord"
    ? "지정 장소 " + (mission.location?.label || "장소") + "에서 선택 단어를 직접 이야기하세요."
    : "<strong>" + esc(findPlayer(mission.targetId)?.nickname || "지정 대상") + "</strong>이 선택 단어를 어디서든 말하게 하세요.";
}

function renderMissionCard(mission, index, ownerName, isMafia = false) {
  const completed = mission.status === "completed";
  const rerolled = mission.status === "rerolled";
  const expired = mission.status === "expired";
  const words = mission.words.map((word) => {
    const selected = mission.word === word;
    return '<button type="button" class="mission-word-button ' + (selected ? "selected" : "") + '" data-mission-id="' + esc(mission.id) + '" data-mission-word="' + esc(word) + '" aria-pressed="' + selected + '"' + (mission.status !== "active" || mission.word || state.game.ended ? " disabled" : "") + '>' + esc(word) + '</button>';
  }).join("");
  const status = completed ? "✓ 완료" : rerolled ? "교체됨" : expired ? "주제 종료" : mission.word ? "진행 중" : "단어 선택";
  const reroll = isMafia && mission.status === "active" && state.game.mafiaRerollsUsed < state.game.mafiaRerollLimit
    ? '<button type="button" class="mission-reroll-button" data-reroll-mission="' + esc(mission.id) + '">리롤권 사용</button>'
    : "";
  return '<article class="mafia-mission-card ' + (completed ? "mission-card-done" : "") + (rerolled ? " mission-card-rerolled" : "") + (expired ? " mission-card-rerolled" : "") + '"><div class="mafia-mission-head"><b>' + ownerName + ' 미션 ' + (index + 1) + '</b><span class="mission-status ' + (completed ? "mission-done" : "") + '">' + status + '</span></div><p>' + missionTypeDescription(mission) + (mission.missionType === "induceWord" ? " · 대상 " + esc(findPlayer(mission.targetId)?.nickname || "참가자") : "") + '</p><div class="mission-word-choices" aria-label="미션 단어 선택">' + words + '</div><div class="mission-checks"><span class="' + (mission.word ? "checked" : "") + '">' + (mission.word ? "✓" : "①") + ' 세 단어 중 하나 선택</span><span class="' + (completed ? "checked" : "") + '">' + (completed ? "✓ 임무 완료" : mission.missionType === "sayWord" ? "② 지정 장소에서 직접 언급" : "② 대상 참가자가 어디서든 언급") + '</span></div>' + reroll + '</article>';
}

function missionRevealText(mission) {
  const task = mission.missionType === "sayWord"
    ? "지정 장소 " + (mission.location?.label || "장소") + "에서 마피아 본인이 단어 하나를 말해야 합니다."
    : "대상 " + (findPlayer(mission.targetId)?.nickname || "참가자") + "가 어느 공간에서든 단어 하나를 말하도록 유도해야 합니다.";
  return task + " (단어 후보는 비공개)";
}

function renderMissionApp() {
  const game = state.game;
  const me = currentPlayer();
  if (!game || !me) return;
  const isMafia = me.role === "mafia";
  $("missionAppRole").classList.toggle("role-mafia", isMafia);
  $("missionAppRole").classList.toggle("role-citizen", !isMafia);
  $("missionRoleBadge").textContent = isMafia ? "M" : "C";
  $("missionRoleName").textContent = isMafia ? "마피아" : "시민";
  if (isMafia) {
    const missions = game.mafiaMissions.filter((mission) => mission.ownerId === me.id);
    const ownCompleted = game.mafiaCompletedById?.get(me.id) || 0;
    const activeCount = missions.filter((mission) => mission.status === "active").length;
    $("missionObjective").textContent = `내 미션 ${ownCompleted} / ${game.mafiaMissionCountPerMafia} 완료 · 팀 ${game.mafiaCompletedCount} / ${game.mafiaMissionTarget} · 활성 ${activeCount}개 · 리롤 ${game.mafiaRerollLimit - game.mafiaRerollsUsed} / ${game.mafiaRerollLimit}`;
    $("mafiaMissionList").innerHTML = missions.map((mission, index) => renderMissionCard(mission, index, "마피아", true)).join("");
    return;
  }
  const missions = game.citizenMissions.get(me.id) || [];
  const completed = missions.filter((mission) => mission.status === "completed").length;
  $("missionObjective").textContent = `완료한 시민 미션 ${completed}개`;
  const ownCards = missions.map((mission, index) => renderMissionCard(mission, index, "시민")).join("");
  const revealedIds = game.revealedMafiaMissions.get(me.id) || new Set();
  const revealed = [...revealedIds].map((id) => game.mafiaMissions.find((mission) => mission.id === id)).filter(Boolean);
  const intel = revealed.length
    ? '<section class="mafia-intel-card"><b>공개된 마피아 미션</b><small>단어 후보와 선택 단어는 숨겨져 있습니다.</small>' + revealed.map((mission, index) => '<p><strong>공개 ' + (index + 1) + '</strong> · ' + esc(missionRevealText(mission)) + ' · ' + (mission.status === "completed" ? "완료" : "진행 중") + '</p>').join("") + '</section>'
    : "";
  $("mafiaMissionList").innerHTML = ownCards + intel;
}

function selectMissionWord(missionId, word) {
  if (!state.game) return;
  if (isOnlineRoom()) { onlineGameAction("mission.choose", { missionId, word }); return; }
  const me = currentPlayer();
  const mission = allWordMissions(state.game).find((item) => item.id === missionId);
  if (state.game.ended || !mission || mission.ownerId !== me?.id || mission.word || !mission.words.includes(word)) return;
  mission.word = word;
  mission.selectedAt = Date.now();
  renderMissionApp();
  toast(`미션 단어를 선택했습니다: ${word}`);
}

function voteThreshold() {
  return state.game?.voteQuorum || Math.ceil((state.game?.players.filter((player) => player.alive).length || 0) * 0.4);
}

function renderVoteApp() {
  const game = state.game;
  if (!game) return;
  const vote = game.voteState;
  const me = currentPlayer();
  const clock = $("voteAppClock");
  const body = $("voteAppBody");
  document.querySelector(".phone")?.classList.toggle("phone-voting-active", vote.status === "active" && !game.ended);
  clock.textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
  if (game.ended) {
    body.innerHTML = '<div class="vote-empty-card"><b>투표가 종료되었습니다</b><p>이번 게임은 끝났습니다.</p></div>';
    return;
  }
  if (vote.status === "draft") {
    const candidates = game.players.filter((player) => player.alive).map((player) => '<label class="vote-nominee-option"><input type="radio" name="voteNominee" value="' + esc(player.id) + '"' + (vote.draft.nominees.includes(player.id) ? " checked" : "") + ' /><span>' + esc(player.nickname) + (player.id === me.id ? " · 나" : "") + '</span></label>').join("");
    body.innerHTML = '<div class="vote-intro"><b>투표 개시 제안</b><p>지목할 사람 한 명을 고르고, 알리바이 자료를 첨부해 주세요. 제안자도 참가 인원 40% 승인 기준에 포함됩니다.</p></div><div class="vote-nominee-list">' + candidates + '</div><label class="vote-evidence-label" for="voteEvidenceText">알리바이 설명</label><textarea id="voteEvidenceText" maxlength="300" placeholder="시간과 장소 등 확인할 내용을 적어 주세요.">' + esc(vote.draft.evidenceText || "") + '</textarea><div class="vote-evidence-actions"><button type="button" class="vote-secondary-button" id="votePhotoButton">사진 첨부</button><span id="votePhotoName">' + (state.pendingVotePhoto ? "사진 첨부됨" : "선택 안 함") + '</span></div>' + (state.pendingVotePhoto ? '<img class="vote-evidence-image" src="' + esc(state.pendingVotePhoto) + '" alt="투표 알리바이 첨부 사진" />' : "") + '<button type="button" class="vote-primary-button" data-vote-submit>투표 개시 제안</button><button type="button" class="vote-secondary-button vote-cancel-button" data-vote-cancel>취소</button>';
    return;
  }
  if (vote.status === "proposal") {
    const nominees = vote.draft.nominees.map((id) => findPlayer(id)?.nickname || "참가자").join(" · ");
    const photo = vote.draft.imageUrl ? '<img class="vote-evidence-image" src="' + esc(vote.draft.imageUrl) + '" alt="투표 알리바이 첨부 사진" />' : "";
    body.innerHTML = '<div class="vote-intro"><b>투표 제안 승인 대기</b><p>승인 ' + vote.approvals.size + ' / ' + voteThreshold() + '명 · 참가 인원의 40%가 승인하면 시작합니다.</p></div><div class="vote-evidence-card"><b>지목 대상</b><p>' + esc(nominees) + '</p><b>알리바이</b><p>' + esc(vote.draft.evidenceText || "첨부된 설명이 없습니다.") + '</p>' + photo + '</div>' + (vote.approvals.has(me.id) ? '<div class="vote-approved-note">내 승인이 반영되었습니다.</div>' : me.alive ? '<button type="button" class="vote-primary-button" data-vote-approve>제안에 동의</button>' : '<div class="vote-empty-card">관전 중에는 투표 제안을 승인할 수 없습니다.</div>');
    return;
  }
  if (vote.status === "active") {
    const nominees = vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => {
      const player = findPlayer(id);
      const tally = [...vote.ballots.values()].filter((ballot) => ballot === id).length;
      const voted = vote.ballots.get(me.id);
      return '<button type="button" class="vote-candidate-button ' + (voted === id ? "selected" : "") + '" data-vote-ballot="' + esc(id) + '"' + (voted !== undefined || game.ended || !me.alive ? " disabled" : "") + '><span>' + esc(player?.nickname || "참가자") + '</span><b>' + tally + '표</b></button>';
    }).join("");
    const skipTally = [...vote.ballots.values()].filter((ballot) => ballot === SKIP_BALLOT).length;
    const voted = vote.ballots.get(me.id);
    const skipButton = '<button type="button" class="vote-candidate-button vote-skip-button ' + (voted === SKIP_BALLOT ? "selected" : "") + '" data-vote-ballot="' + SKIP_BALLOT + '"' + (voted !== undefined || game.ended || !me.alive ? " disabled" : "") + '><span>투표 건너뛰기</span><b>' + skipTally + '표</b></button>';
    const photo = vote.draft.imageUrl ? '<img class="vote-evidence-image" src="' + esc(vote.draft.imageUrl) + '" alt="투표 알리바이 첨부 사진" />' : "";
    body.innerHTML = '<div class="vote-intro vote-active-intro"><b>투표 진행 중</b><p>남은 시간 ' + formatTimer(vote.seconds) + ' · ' + vote.ballots.size + ' / ' + (vote.voterCount || game.players.filter((player) => player.alive).length) + '명 투표</p><small>한 사람 지목 또는 건너뛰기가 과반이면 즉시 종료됩니다.</small></div><div class="vote-evidence-card"><b>지목 대상</b><p>' + esc(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => findPlayer(id)?.nickname || "참가자").join(" · ") || "없음") + '</p>' + (vote.draft.evidenceText ? '<p>' + esc(vote.draft.evidenceText) + '</p>' : "") + photo + '</div><div class="vote-candidate-list">' + nominees + skipButton + '</div>' + (voted !== undefined ? '<div class="vote-approved-note">내 투표가 접수되었습니다.</div>' : me.alive ? '<small class="vote-hint">한 사람을 지목하거나 투표를 건너뛰세요.</small>' : '<div class="vote-empty-card">관전 중입니다. 투표 결과를 지켜보세요.</div>');
    return;
  }
  const maxAttempts = vote.maxAttempts || 2;
  const retry = vote.attemptsUsed < maxAttempts;
  const result = vote.lastResult ? '<div class="vote-result-note">' + esc(vote.lastResult) + '</div>' : "";
  body.innerHTML = '<div class="vote-intro"><b>투표 기회 ' + maxAttempts + '회 · 무효표는 재시도 가능</b><p>마피아 한 명 추가 시 투표 기회가 2회 늘어납니다. 투표 개시 제안은 참가 인원의 40%가 승인하면 2분간 진행됩니다.</p></div>' + result + (retry ? '<button type="button" class="vote-primary-button" data-vote-open>투표 개시 (' + (maxAttempts - vote.attemptsUsed) + '회 남음)</button>' : '<div class="vote-empty-card"><b>투표 기회를 모두 사용했습니다</b><p>이번 게임에서는 추가 투표를 열 수 없습니다.</p></div>');
}

function openVoteDraft() {
  const vote = state.game?.voteState;
  if (!vote || state.game.ended || state.game.phase !== "live" || !currentPlayer()?.alive || vote.status !== "idle" || vote.attemptsUsed >= (vote.maxAttempts || 2)) return;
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
    onlineGameAction("vote.propose", { nominees, evidenceText: $("voteEvidenceText").value.trim().slice(0, 300) });
    return;
  }
  const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value).slice(0, 1);
  if (nominees.length !== 1) { toast("지목할 사람을 한 명 선택해 주세요."); return; }
  vote.draft.nominees = nominees;
  vote.draft.evidenceText = $("voteEvidenceText").value.trim().slice(0, 300);
  vote.approvals = new Set([state.userId]);
  vote.status = "proposal";
  const bots = shuffle(state.game.players.filter((player) => player.isBot));
  bots.forEach((bot, index) => { bot.voteApprovalAt = Date.now() + 2_000 + index * 2_800; });
  renderVoteApp();
}

function beginActiveVote() {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "proposal" || vote.approvals.size < voteThreshold()) return;
  vote.status = "active";
  vote.attemptsUsed += 1;
  vote.seconds = 120;
  vote.ballots = new Map();
  vote.eligibleVoterIds = state.game.players.filter((player) => player.alive).map((player) => player.id);
  vote.startedAt = Date.now();
  const voteId = makeId("vote");
  vote.id = voteId;
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: "", channel: "general", at: Date.now(), likes: new Set(), voteAnnouncement: true, voteId, countdown: 120 });
  renderMessages();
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
  if (!vote || game.ended || !currentPlayer()?.alive || vote.status !== "active" || vote.ballots.has(state.userId) || (playerId !== SKIP_BALLOT && (!vote.draft.nominees.includes(playerId) || !findPlayer(playerId)?.alive))) return;
  if (isOnlineRoom()) { onlineGameAction("vote.ballot", { playerId }); return; }
  vote.ballots.set(state.userId, playerId);
  resolveActiveVote();
  renderVoteApp();
}

function resolveActiveVote(force = false) {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "active") return;
  const eligibleVoters = (vote.eligibleVoterIds || game.players.filter((player) => player.alive).map((player) => player.id)).filter((id) => findPlayer(id)?.alive);
  const voterCount = eligibleVoters.length;
  const counts = new Map(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => [id, 0]));
  counts.set(SKIP_BALLOT, 0);
  for (const [voterId, candidateId] of vote.ballots) if (eligibleVoters.includes(voterId) && counts.has(candidateId)) counts.set(candidateId, counts.get(candidateId) + 1);
  const skipCount = counts.get(SKIP_BALLOT) || 0;
  const ranked = [...counts.entries()].filter(([id]) => id !== SKIP_BALLOT).sort((a, b) => b[1] - a[1]);
  const selected = ranked[0];
  const tied = selected && ranked[1] && selected[1] === ranked[1][1];
  if (voterCount && skipCount > voterCount / 2) {
    vote.status = "idle";
    vote.draft = null;
    vote.eligibleVoterIds = [];
    vote.lastResult = "투표 인원의 과반이 건너뛰기를 선택했습니다. " + (vote.attemptsUsed < (vote.maxAttempts || 2) ? "재투표할 수 있습니다." : "투표 기회를 모두 사용했습니다.");
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderMessages();
    renderVoteApp();
    return;
  }
  if (voterCount && selected?.[1] > voterCount / 2 && !tied) {
    const elected = findPlayer(selected[0]);
    elected.alive = false;
    elected.spectating = true;
    vote.status = "idle";
    vote.draft = null;
    vote.eligibleVoterIds = [];
    vote.lastResult = `${elected.nickname}님이 과반 지목으로 관전 상태가 되었습니다.`;
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderMessages();
    renderGame();
    return;
  }
  if (!force && vote.ballots.size < voterCount) return;
  const reason = !selected || !selected[1]
    ? "과반 지목이 없어 투표가 무효 처리되었습니다."
    : tied ? "동률로 투표가 무효 처리되었습니다."
      : "한 사람에게 과반 표가 모이지 않아 투표가 무효 처리되었습니다.";
  vote.status = "idle";
  vote.draft = null;
  vote.eligibleVoterIds = [];
  vote.lastResult = reason + (vote.attemptsUsed < (vote.maxAttempts || 2) ? " 재투표할 수 있습니다." : " 투표 기회를 모두 사용했습니다.");
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
  renderMessages();
  renderVoteApp();
}

function missionLocationMatches(mission, location) {
  return mission.location.type === location.type && mission.location.value === location.value;
}

function revealRandomMafiaMissionFor(playerId) {
  const game = state.game;
  if (!game) return null;
  const already = game.revealedMafiaMissions.get(playerId) || new Set();
  const available = activeMafiaMissions(game);
  const unrevealed = available.filter((mission) => !already.has(mission.id));
  const pool = unrevealed.length ? unrevealed : available;
  if (!pool.length) return null;
  const mission = pool[Math.floor(Math.random() * pool.length)];
  already.add(mission.id);
  game.revealedMafiaMissions.set(playerId, already);
  return mission;
}

function showMissionCompletionPopup(mission, revealedMission = null) {
  if (mission.ownerId !== state.userId) return;
  let body = '<div class="mission-completion-popup"><b class="mission-completion-mark">✓ 미션 완료</b><p>' + missionTypeDescription(mission) + '</p>';
  if (revealedMission) {
    body += '<section class="mission-reveal-popup"><span>랜덤 공개</span><b>마피아 미션 하나가 공개되었습니다</b><p>' + esc(missionRevealText(revealedMission)) + '</p><small>단어 후보와 선택 단어는 공개되지 않습니다.</small></section>';
  } else if (mission.kind === "mafia") {
    body += '<p>완료한 마피아 미션은 새 임무로 교체되었습니다.</p>';
  }
  body += '</div>';
  openModal({ title: "미션 완료", kicker: "MISSION / COMPLETE", body, confirmText: "닫기", hideCancel: true });
}

function recordMissionActivity(authorId, text, location) {
  if (!state.game || state.game.ended || !text) return;
  const game = state.game;
  if (location?.type === "chat" && location.value === "general" && authorId && !game.seenTopicSpeakers.has(authorId) && hasTopicWord(game.topicWordSet, text)) {
    game.seenTopicSpeakers.add(authorId);
    game.lastTopicSpeakerId = authorId;
    game.lastTopicWordAt = Date.now();
    if (game.seenTopicSpeakers.size >= game.players.length) game.seenTopicSpeakers = new Set([authorId]);
  }
  const normalizedText = normalizeMissionWord(text);
  const completedNow = [];
  for (const mission of allWordMissions(game)) {
    if (!mission.word || !normalizedText.includes(normalizeMissionWord(mission.word))) continue;
    const completed = mission.missionType === "sayWord"
      ? authorId === mission.ownerId && missionLocationMatches(mission, location)
      : authorId === mission.targetId;
    if (!completed) continue;
    mission.completed = true;
    mission.status = "completed";
    mission.completedAt = Date.now();
    completedNow.push(mission);
    if (mission.kind === "mafia") {
      game.mafiaCompletedCount += 1;
      game.mafiaCompletedById.set(mission.ownerId, (game.mafiaCompletedById.get(mission.ownerId) || 0) + 1);
    }
  }
  if (!completedNow.length) return;
  ensureActiveMafiaMissionSlots(game);
  renderMissionApp();
  const citizenCompletions = completedNow.filter((mission) => mission.kind === "citizen");
  const reveals = new Map(citizenCompletions.map((mission) => [mission.ownerId, revealRandomMafiaMissionFor(mission.ownerId)]));
  const revealForUser = reveals.get(state.userId) || null;
  if (revealForUser) renderMissionApp();
  const userMission = completedNow.find((mission) => mission.ownerId === state.userId);
  if (userMission && (userMission.kind !== "mafia" || state.game.mafiaCompletedCount < state.game.mafiaMissionTarget)) {
    showMissionCompletionPopup(userMission, userMission.kind === "citizen" ? revealForUser : null);
  }
  if (game.mafiaCompletedCount >= game.mafiaMissionTarget) {
    endGame("mafia", "마피아가 방장이 설정한 미션 목표를 모두 완료했습니다.");
  }
}

function rerollMafiaMission(missionId) {
  const game = state.game;
  const me = currentPlayer();
  if (isOnlineRoom()) { onlineGameAction("mission.reroll", { missionId }); return; }
  const mission = game?.mafiaMissions.find((item) => item.id === missionId && item.status === "active");
  if (!game || game.ended || me?.role !== "mafia" || !mission || game.mafiaRerollsUsed >= game.mafiaRerollLimit) return;
  mission.status = "rerolled";
  game.mafiaRerollsUsed += 1;
  const replacement = makeUniqueMission(game, me, "mafia", game.missionCycle);
  game.mafiaMissions.push(replacement);
  renderMissionApp();
  toast("미션을 리롤하고 새 임무를 받았습니다.");
}

function toggleLike(kind, itemId, playerId = state.userId) {
  if (isOnlineRoom()) {
    if (playerId === state.userId) onlineGameAction("like", { kind: "message", itemId });
    return;
  }
  if (!state.game || state.game.ended) return;
  const item = state.game.messages.find((message) => message.id === itemId);
  if (!item || item.authorId === playerId) return;
  item.likes ||= new Set();
  if (item.likes.has(playerId)) item.likes.delete(playerId); else item.likes.add(playerId);
  renderMessages();
}

function renderGame() {
  if (!state.game) return;
  const game = state.game;
  const me = currentPlayer();
  if (!me) return;
  const mafia = me.role === "mafia";
  const phaseText = game.phase === "prep" ? `글 준비 ${formatTimer(game.prepSeconds)}` : game.ended ? "게임 종료" : "수사 진행 중";
  $("phoneCurrentTopic").textContent = game.phase === "prep" ? "SNS 준비 페이즈" : "SNS 수사";
  $("phoneParticipantCount").textContent = `생존 ${game.players.filter((player) => player.alive).length} / ${game.players.length}명`;
  $("phoneRoleBadge").textContent = game.ended ? (mafia ? "마피아" : "시민") : (mafia ? "마피아" : "시민");
  $("phoneRoleBadge").classList.toggle("role-mafia", mafia);
  $("phoneRoleBadge").classList.toggle("role-citizen", !mafia);
  $("gameRoomCode").textContent = state.room?.id || "B-0000";
  $("gamePhase").textContent = game.ended ? "CLOSED" : game.phase === "prep" ? "PREPARATION" : "INVESTIGATION";
  $("gameTimer").textContent = formatTimer(game.phase === "prep" ? game.prepSeconds : game.seconds);
  $("gameFooterMessage").textContent = game.ended ? "게임 종료" : `${game.phase === "prep" ? "게시글 준비" : "수사 종료"} · ${formatTimer(game.phase === "prep" ? game.prepSeconds : game.seconds)}`;
  renderPostBoard();
  renderBlockList();
  renderInvestigationApp();
  renderVoteApp();
  renderPlayersApp();
  $("phoneBlockedCount").textContent = `${me.blocks.size}명 차단`;
}

function renderPostBoard() {
  const game = state.game;
  if (!game) return;
  const me = currentPlayer();
  if (!me) return;
  const prep = game.phase === "prep";
  $("postPhaseLabel").textContent = prep ? `준비 페이즈 · ${formatTimer(game.prepSeconds)}` : game.ended ? "게임 종료" : "수사 진행 중";
  $("postCountLabel").textContent = `${game.postCount ?? game.posts?.length ?? 0} posts`;
  const form = $("postForm");
  const input = $("postInput");
  form.classList.toggle("hidden", game.ended || !me.alive);
  input.disabled = game.ended || !me.alive;
  const mafiaPanel = $("mafiaReaderPanel");
  if (me.role === "mafia") {
    mafiaPanel.classList.remove("hidden");
    const pending = game.pendingAssassination?.[0];
    mafiaPanel.innerHTML = `<b>마피아 비공개</b><span>준비 게시글 단어: <strong>${esc(game.mafiaKeyword || "—")}</strong></span>${pending ? `<small>암살 진행 중 · ${esc(pending.nickname)} · ${formatTimer(pending.seconds)}</small>` : "<small>암살 대상은 참가자 앱에서 선택할 수 있습니다.</small>"}`;
  } else mafiaPanel.classList.add("hidden");
  const feed = $("postFeed");
  if (!feed) return;
  const saved = input.value;
  const focused = document.activeElement === input;
  const start = focused ? input.selectionStart : null;
  const end = focused ? input.selectionEnd : null;
  const allPosts = [...(game.posts || [])].filter((post) => post.authorId === me.id || !me.blocks.has(post.authorId)).sort((a, b) => b.at - a.at);
  const profile = state.snsProfileId ? game.players.find((player) => player.id === state.snsProfileId) : null;
  const posts = profile ? allPosts.filter((post) => post.authorId === profile.id) : allPosts;
  const deathClues = (game.deaths || []).filter((death) => death.clue).map((death) => {
    const clue = death.clue;
    const label = clue.type === "viewed-post" ? "피해자가 본 게시글" : clue.type === "ai-question" ? "피해자의 AI 질문" : "활동 기록";
    const recordedAt = new Date(clue.at || death.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
    return `<article class="death-clue-card"><header><span class="death-clue-icon">!</span><div><b>${esc(death.nickname)}의 암살 단서</b><small>암살 6~9분 전 · ${label} · ${recordedAt}</small></div></header><blockquote>${esc(clue.text)}</blockquote><footer><span>경로: ${esc(clue.sourcePath || "SNS > 최근 활동 기록")}</span></footer></article>`;
  }).join("");
  const profileBanner = profile ? `<div class="sns-profile-banner"><b>${esc(profile.nickname)}님의 개인 SNS</b><button type="button" data-profile-back>전체 게시글</button></div>` : "";
  feed.innerHTML = profileBanner + (!profile ? deathClues : "") + (posts.length ? posts.map((post) => {
     const privateReaders = me.role === "mafia" && post.authorId === me.id
       ? `<div class="mafia-reader-list"><b>내 글을 읽은 플레이어</b>${post.viewers?.length ? post.viewers.map((reader) => `<div><span>${esc(reader.nickname)} · ${reader.secondsAgo < 60 ? `${reader.secondsAgo}초 전` : `${Math.floor(reader.secondsAgo / 60)}분 전`}</span><button type="button" data-assassinate-target="${esc(reader.id)}" ${!game.players.find((player) => player.id === reader.id)?.alive || game.phase !== "live" || Number(game.assassinationCooldownSeconds) > 0 || game.pendingAssassination?.length ? "disabled" : ""}>${game.pendingAssassination?.length ? "예약 중" : Number(game.assassinationCooldownSeconds) > 0 ? `대기 ${formatTimer(game.assassinationCooldownSeconds)}` : "암살 예약"}</button></div>`).join("") : '<small>아직 최근 열람 기록이 없습니다.</small>'}</div>` : "";
    const blocked = me.blocks.has(post.authorId);
    if (post.opened) state.observedPostIds.add(post.id);
    return `<article class="sns-post-card" data-sns-post="${esc(post.id)}"><header><span class="sns-avatar">${esc((post.nickname || "게스트").slice(0, 1))}</span><div><button type="button" class="sns-author-button" data-sns-profile="${esc(post.authorId)}">${esc(post.nickname)}</button><small>${new Date(post.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</small></div>${post.authorId !== me.id ? `<button type="button" class="sns-block-button" data-block-user="${esc(post.authorId)}">${blocked ? "차단 해제" : "차단"}</button>` : ""}</header><p class="sns-post-text">${esc(post.text)}</p>${privateReaders}<footer><span>조회 ${post.viewCount || 0}</span>${post.autoGenerated ? `<small class="sns-generated-label">자동 보충 글</small>` : ""}${post.authorId === me.id ? "· 내 게시글" : ""}</footer></article>`;
  }).join("") : deathClues && !profile ? "" : `<div class="sns-empty"><b>${profile ? `${esc(profile.nickname)}님의 게시글이 없습니다.` : "아직 게시글이 없습니다."}</b><p>${profile ? "전체 게시글로 돌아가 다른 사람의 글을 살펴보세요." : "게시글이 화면에 보이면 조회로 기록됩니다."}</p></div>`);
  if (game.postHasOlder) feed.insertAdjacentHTML("beforeend", '<button type="button" class="sns-older-button" data-posts-older>이전 게시글 100개 보기</button>');
  if (isOnlineRoom() && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if ($("chatApp").classList.contains("hidden") || document.visibilityState !== "visible") return;
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < .2) continue;
        const postId = entry.target.dataset.snsPost;
        const post = game.posts.find((item) => item.id === postId);
        if (!post || post.authorId === me.id || post.opened || state.observedPostIds.has(postId)) continue;
        if (onlineGameAction("post.open", { postId })) state.observedPostIds.add(postId);
        observer.unobserve(entry.target);
      }
    }, { root: feed, threshold: [.2, .5] });
    feed.querySelectorAll("[data-sns-post]").forEach((card) => observer.observe(card));
  }
  if (focused) { input.value = saved; input.focus({ preventScroll: true }); input.setSelectionRange(start, end); }
}

function renderInvestigationApp() {
  const game = state.game;
  if (!game || !$("investigationQuestion")) return;
  const me = currentPlayer();
  const checkPanel = $("postIdentityCheck");
  if (checkPanel) {
    if (me?.role !== "citizen" || !me.alive || game.ended) {
      checkPanel.classList.add("hidden");
    } else {
      checkPanel.classList.remove("hidden");
      if (game.identityCheckUsed) {
        state.identityPostSelectionId = "";
        state.identityPostSelectionLabel = "";
        const checkedPost = game.posts.find((post) => post.id === game.identityCheck?.postId);
        checkPanel.innerHTML = `<div class="post-identity-result"><small>AI 게시글 판별 · 1회 사용 완료</small><b>${esc(checkedPost?.nickname || "게시글")}의 작성자 확인</b><strong>${esc(game.identityCheck?.answer || "판별 결과를 받는 중입니다.")}</strong></div>`;
      } else {
        const activeElement = document.activeElement;
        const existingSelect = $("identityPostSelect");
        const panelHasFocus = Boolean(existingSelect && checkPanel.contains(activeElement));
        const previousSelection = existingSelect?.value || state.identityPostSelectionId || "";
        if (panelHasFocus) {
          // A new snapshot must not replace the focused selector while the player is choosing a post.
        } else {
          const choices = [...(game.posts || [])].filter((post) => post.authorId !== me.id).sort((a, b) => b.at - a.at);
          const selectedPostStillAvailable = previousSelection && !choices.some((post) => post.id === previousSelection);
          const retainedOption = selectedPostStillAvailable && state.identityPostSelectionLabel
            ? `<option value="${esc(previousSelection)}">${esc(state.identityPostSelectionLabel)}</option>` : "";
          const canCheckPost = (choices.length > 0 || Boolean(selectedPostStillAvailable)) && game.phase === "live";
          checkPanel.innerHTML = `<form id="identityCheckForm" class="identity-check-form"><label for="identityPostSelect">게시글 작성자 확인 · 한 판에 1회</label><select id="identityPostSelect" required ${canCheckPost ? "" : "disabled"}><option value="">확인할 게시글을 고르세요</option>${retainedOption}${choices.map((post) => `<option value="${esc(post.id)}">${esc(post.nickname)} · ${new Date(post.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} · ${esc(post.text.slice(0, 48))}</option>`).join("")}</select><button type="submit" ${canCheckPost ? "" : "disabled"}>AI에게 확인</button><small>${game.phase !== "live" ? "수사 페이즈가 시작되면 사용할 수 있습니다." : choices.length ? "AI 답이 긍정적이면 글쓴이에게 정체 유출 알림이 갑니다." : "확인할 게시글이 없습니다."}</small></form>`;
          const refreshedSelect = $("identityPostSelect");
          if (refreshedSelect && (choices.some((post) => post.id === previousSelection) || selectedPostStillAvailable)) refreshedSelect.value = previousSelection;
        }
      }
    }
  }
  const deaths = game.deaths || [];
  const activeInvestigation = game.phase === "live" && deaths.length > 0 && Boolean(me?.alive) && !game.ended;
  $("investigationQuestion").disabled = !activeInvestigation;
  $("investigationForm").querySelector('button[type="submit"]').disabled = !activeInvestigation;
  const remainingByTarget = deaths.map((death) => `${death.nickname} ${Math.max(0, 2 - (game.inquiryCounts?.get(death.id) || 0))}회`).join(" · ");
  $("investigationStatus").textContent = game.ended ? "게임이 끝나 AI 조사를 사용할 수 없습니다." : !me?.alive ? "탈락한 플레이어는 AI 조사를 사용할 수 없습니다." : game.phase !== "live" ? "AI 조사는 수사 페이즈에서 사용할 수 있습니다." : !deaths.length ? "아직 조사할 대상이 없습니다." : `질문에 대상 닉네임과 키워드를 넣으세요. 남은 횟수: ${remainingByTarget}`;
  $("investigationStatus").classList.toggle("is-ready", activeInvestigation);
  const history = game.inquiries || [];
  const messages = game.systemMessages || [];
  const alerts = messages.map((item) => `<article class="investigation-system-message"><small>비공개 시스템 메시지</small><b>${esc(item.text)}</b></article>`).join("");
  $("investigationHistory").innerHTML = alerts + (history.length ? [...history].reverse().map((item) => `<article class="investigation-answer"><small>${esc(item.victimNickname)}에게 한 AI 질문</small><p>${esc(item.question)}</p><b>${esc(item.answer)}</b>${item.sourcePost ? `<div class="investigation-source"><small>근거 게시글 · ${esc(item.sourcePost.nickname)}</small><p>${esc(item.sourcePost.text)}</p></div>` : ""}</article>`).join("") : `<div class="sns-empty"><b>AI 답변이 없습니다.</b><p>대상의 조회 기록에서 질문에 맞는 게시글을 찾아 답합니다.</p></div>`);
}

function renderVoteApp() {
  const game = state.game;
  if (!game) return;
  const vote = game.voteState;
  const me = currentPlayer();
  const body = $("voteAppBody");
  const clock = $("voteAppClock");
  document.querySelector(".phone")?.classList.toggle("phone-voting-active", vote.status === "active" && !game.ended);
  clock.textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
  if (game.ended) { body.innerHTML = '<div class="vote-empty-card"><b>투표가 종료되었습니다</b><p>이번 게임은 끝났습니다.</p></div>'; return; }
  if (game.phase !== "live") { body.innerHTML = '<div class="vote-empty-card"><b>투표는 수사 페이즈에 열립니다</b><p>준비 글을 작성하고 다른 사람의 게시글을 살펴보세요.</p></div>'; return; }
  if (vote.status === "draft") {
    const candidates = game.players.filter((player) => player.alive).map((player) => `<label class="vote-nominee-option"><input type="radio" name="voteNominee" value="${esc(player.id)}" ${vote.draft.nominees.includes(player.id) ? "checked" : ""} /><span>${esc(player.nickname)}${player.id === me.id ? " · 나" : ""}</span></label>`).join("");
    body.innerHTML = `<div class="vote-intro"><b>투표 개시 제안</b><p>확인할 사람 한 명을 선택하고 근거를 적어 주세요. 생존 인원의 40%가 승인하면 2분간 투표합니다.</p></div><div class="vote-nominee-list">${candidates}</div><label class="vote-evidence-label" for="voteEvidenceText">확인할 내용</label><textarea id="voteEvidenceText" maxlength="300" placeholder="게시글에서 찾은 정황">${esc(vote.draft.evidenceText || "")}</textarea><button type="button" class="vote-primary-button" data-vote-submit>투표 제안</button><button type="button" class="vote-secondary-button vote-cancel-button" data-vote-cancel>취소</button>`;
    return;
  }
  if (vote.status === "proposal") {
    const nominees = vote.draft.nominees.map((id) => findPlayer(id)?.nickname || "참가자").join(" · ");
    body.innerHTML = `<div class="vote-intro"><b>투표 제안 승인 대기</b><p>승인 ${vote.approvals.size} / ${game.voteQuorum || voteThreshold()}명</p></div><div class="vote-evidence-card"><b>지목 대상</b><p>${esc(nominees)}</p>${vote.draft.evidenceText ? `<p>${esc(vote.draft.evidenceText)}</p>` : ""}</div>${vote.approvals.has(me.id) ? '<div class="vote-approved-note">내 승인이 반영되었습니다.</div>' : me.alive ? '<button type="button" class="vote-primary-button" data-vote-approve>제안 승인</button>' : '<div class="vote-empty-card">관전 중에는 투표 제안을 승인할 수 없습니다.</div>'}`;
    return;
  }
  if (vote.status === "active") {
    const candidates = vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => {
      const player = findPlayer(id);
      const tally = [...vote.ballots.values()].filter((ballot) => ballot === id).length;
      const voted = vote.ballots.get(me.id);
      return `<button type="button" class="vote-candidate-button ${voted === id ? "selected" : ""}" data-vote-ballot="${esc(id)}" ${voted !== undefined || !me.alive || game.ended ? "disabled" : ""}><span>${esc(player?.nickname || "참가자")}</span><b>${tally}표</b></button>`;
    }).join("");
    const skipTally = [...vote.ballots.values()].filter((ballot) => ballot === SKIP_BALLOT).length;
    const voted = vote.ballots.get(me.id);
    const skipButton = `<button type="button" class="vote-candidate-button vote-skip-button ${voted === SKIP_BALLOT ? "selected" : ""}" data-vote-ballot="${SKIP_BALLOT}" ${voted !== undefined || !me.alive || game.ended ? "disabled" : ""}><span>투표 건너뛰기</span><b>${skipTally}표</b></button>`;
    const messages = (game.voteChat || []).map((message) => `<article class="vote-chat-message"><b>${esc(message.nickname)}</b><p>${esc(message.text)}</p></article>`).join("");
    body.innerHTML = `<div class="vote-intro vote-active-intro"><b>투표 진행 중</b><p>남은 시간 ${formatTimer(vote.seconds)} · ${vote.ballots.size} / ${(vote.voterCount || game.players.filter((player) => player.alive).length)}명 투표</p><small>한 사람 지목 또는 건너뛰기가 과반이면 즉시 종료됩니다.</small></div><div class="vote-evidence-card"><b>지목 대상</b><p>${esc(vote.draft.nominees.filter((id) => findPlayer(id)?.alive).map((id) => findPlayer(id)?.nickname || "참가자").join(" · ") || "없음")}</p>${vote.draft.evidenceText ? `<p>${esc(vote.draft.evidenceText)}</p>` : ""}</div><div class="vote-candidate-list">${candidates}${skipButton}</div><div class="vote-chat-box"><b>투표 토론</b><div class="vote-chat-feed">${messages || '<small>아직 메시지가 없습니다.</small>'}</div>${me.alive ? `<form id="voteChatForm"><input id="voteChatInput" maxlength="240" placeholder="투표 중에만 대화할 수 있어요" value="${esc(state.voteChatDraft)}" /><button type="submit">전송</button></form>` : '<small>관전 중에는 투표 채팅에 참여할 수 없습니다.</small>'}</div>${voted !== undefined ? '<div class="vote-approved-note">내 투표가 접수되었습니다.</div>' : me.alive ? '<small class="vote-hint">한 사람을 지목하거나 투표를 건너뛰세요.</small>' : '<div class="vote-empty-card">관전 중입니다. 투표 결과를 지켜보세요.</div>'}`;
    return;
  }
  const retry = vote.attemptsUsed < (vote.maxAttempts || 2);
  body.innerHTML = `<div class="vote-intro"><b>투표 ${vote.attemptsUsed} / ${vote.maxAttempts || 2}</b><p>투표 개시 제안은 생존 인원의 40%가 승인해야 시작됩니다. 무효표는 남은 기회로 다시 진행할 수 있습니다.</p></div>${vote.lastResult ? `<div class="vote-result-note">${esc(vote.lastResult)}</div>` : ""}${retry && me.alive ? `<button type="button" class="vote-primary-button" data-vote-open>투표 제안하기 · ${vote.maxAttempts - vote.attemptsUsed}회 남음</button>` : '<div class="vote-empty-card"><b>지금은 투표를 열 수 없습니다</b></div>'}`;
}

function formatTimer(seconds) { return `${String(Math.max(0, Math.floor(seconds / 60))).padStart(2, "0")}:${String(Math.max(0, seconds % 60)).padStart(2, "0")}`; }
function changeLocalTopicChapter(nextIndex) {
  const game = state.game;
  if (!game || nextIndex === game.topicIndex) return;
  for (const mission of allWordMissions(game)) mission.status = "expired";
  game.topicIndex = nextIndex;
  game.topicId = game.topicIds[nextIndex];
  game.topicName = game.topicNames[nextIndex];
  game.topicWords = game.topicBooks[game.topicId] || game.topicWords;
  game.topicWordSet = topicWordSet(game.topicWords);
  game.lastTopicWordAt = Date.now();
  game.lastTopicSpeakerId = null;
  game.seenTopicSpeakers.clear();
  ensureActiveMafiaMissionSlots(game);
  issueMissionCycle(game);
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: `대화 주제가 ${game.topicName}(으)로 바뀌었습니다.`, channel: "general", at: Date.now(), likes: new Set(), systemNotice: true });
  $("phoneCurrentTopic").textContent = game.topicName;
  renderMessages();
  renderMissionApp();
}

function startGameTimer() {
  clearInterval(state.game.timerId);
  state.game.timerId = setInterval(() => {
    if (!state.game || state.game.ended) return;
    state.game.seconds = Math.max(0, state.game.seconds - 1);
    const now = Date.now();
    const chapterLength = state.game.duration * 1000 / state.game.topicIds.length;
    const topicIndex = Math.min(state.game.topicIds.length - 1, Math.floor((now - state.game.startedAt) / chapterLength));
    if (topicIndex !== state.game.topicIndex) changeLocalTopicChapter(topicIndex);
    while (now >= state.game.nextMissionAt && !state.game.ended) {
      issueMissionCycle(state.game);
      state.game.nextMissionAt += MISSION_INTERVAL_SECONDS * 1000;
    }
    const vote = state.game.voteState;
    if (vote.status === "active") {
      vote.seconds = Math.max(0, vote.seconds - 1);
      const announcement = state.game.messages.find((message) => message.voteAnnouncement && message.voteId === vote.id);
      if (announcement) announcement.countdown = vote.seconds;
      $("voteAppClock").textContent = formatTimer(vote.seconds);
      document.querySelectorAll(".vote-chat-countdown").forEach((clock) => {
        if (clock.dataset.voteAnnouncement === vote.id) clock.textContent = formatTimer(vote.seconds);
      });
      document.querySelectorAll(".vote-active-intro p").forEach((line) => {
        line.textContent = "남은 시간 " + formatTimer(vote.seconds) + " · " + vote.ballots.size + " / " + state.game.players.length + "명 투표";
      });
      if (vote.seconds <= 0) resolveActiveVote(true);
    }
    $("gameTimer").textContent = formatTimer(state.game.seconds);
    $("gameFooterMessage").textContent = `수사 종료 · ${formatTimer(state.game.seconds)}`;
    if (now - state.game.lastTopicWordAt >= 30_000) { endGame("draw", "게임 흐름이 종료되었습니다."); return; }
    if (state.game.seconds <= 0) endGame("citizen", "제한 시간이 끝날 때까지 마피아가 모든 비공개 미션을 완료하지 못했습니다.");
  }, 1000);
}

function renderMessages() {
  if (!state.game) return;
  renderChatRoomTabs();
  document.querySelectorAll(".channel-pill").forEach((pill) => pill.classList.toggle("active", pill.dataset.channel === state.currentChannel));
  $("gameChatForm").classList.toggle("hidden", state.currentChannel === "players" || state.game.ended);
  if (state.currentChannel === "players") {
    const me = currentPlayer();
    $("messageList").innerHTML = `<div class="chat-member-heading"><b>이 방 참가자</b><small>${state.game.players.length}명</small></div><div class="chat-member-list">${state.game.players.map((player) => {
      const blocked = me.blocks.has(player.id);
      return `<div class="chat-member-row ${blocked ? "chat-member-blocked" : ""}">${avatarMarkup(player.nickname, player.avatarUrl)}<span class="chat-member-name"><b>${esc(player.nickname)}${player.id === state.userId ? " · 나" : ""}</b><small>${player.isBot ? "준비된 봇" : "플레이어"}${blocked ? " · 차단 중" : ""}</small></span>${player.id === state.userId ? "" : `<button type="button" data-block-user="${esc(player.id)}" ${state.game.ended ? "disabled" : ""}>${blocked ? "차단 해제" : "차단"}</button>`}</div>`;
    }).join("")}</div>`;
    return;
  }
  const visible = state.game.messages.filter((message) => {
    if (message.voteAnnouncement || message.voteResult) return true;
    if (message.channel !== state.currentChannel) return false;
    const room = state.game.chatRooms.find((item) => item.id === message.channel);
    return !room || room.memberIds.includes(state.userId);
  }).filter((message) => !isBlockedByUser(message.authorId));
  visible.forEach((message) => { message.likes ||= new Set(); });
  $("messageList").innerHTML = `<div class="chat-date">금요일 · 공개 모임</div>` + visible.map((message) => {
    const own = message.authorId === state.userId;
    if (message.voteResult) return '<div class="vote-chat-announcement vote-chat-result"><b>' + esc(message.text) + '</b></div>';
    if (message.voteAnnouncement) return `<div class="vote-chat-announcement"><b>투표가 시작되었습니다</b><span>투표 제한 <strong class="vote-chat-countdown" data-vote-announcement="${esc(message.voteId)}">${formatTimer(message.countdown)}</strong></span></div>`;
    return `<article class="chat-message ${own ? "own-message" : ""}">${avatarMarkup(message.nickname, message.avatarUrl)}<div class="chat-message-content"><div class="chat-message-head"><b>${esc(message.nickname)}</b><small>${new Date(message.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</small>${!own ? `<button data-block-user="${esc(message.authorId)}">차단</button>` : ""}</div><div class="chat-bubble">${message.text ? esc(message.text) : ""}${message.imageUrl ? `<img src="${esc(message.imageUrl)}" alt="채팅 첨부 사진" />` : ""}</div><button class="like-button" data-like-type="message" data-like-id="${esc(message.id)}" aria-pressed="${message.likes.has(state.userId)}" ${own || state.game.ended ? "disabled" : ""}>♡ ${message.likes.size}</button></div></article>`;
  }).join("");
  $("messageList").scrollTop = $("messageList").scrollHeight;
}

function renderBlockList() {
  if (!state.game) return;
  const me = currentPlayer();
  const entries = [...me.blocks].map((id) => findPlayer(id)).filter(Boolean);
  $("blockList").innerHTML = entries.length ? entries.map((player) => `<div class="block-list-row"><span class="post-avatar">${esc(avatarLetter(player.nickname))}</span><span>${esc(player.nickname)}</span><button data-unblock-user="${esc(player.id)}">차단 해제</button></div>`).join("") : `<div class="empty-block-list">아직 차단한 사람이 없습니다.</div>`;
}

function renderChatRoomTabs() {
  if (!state.game) return;
  const strip = $("chatRoomStrip");
  const defaults = [
    ["general", "# 지금-이야기"],
    ["station", "# 역-앞"],
    ["photos", "# 사진-공유"],
  ];
  const base = defaults.map(([id, label]) => '<button class="channel-pill ' + (state.currentChannel === id ? "active" : "") + '" data-channel="' + id + '">' + label + '</button>').join("");
  const personalRooms = state.game.chatRooms
    .filter((room) => room.memberIds.includes(state.userId))
    .map((room) => '<button class="channel-pill custom-room-pill ' + (state.currentChannel === room.id ? "active" : "") + '" data-channel="' + esc(room.id) + '"># ' + esc(room.name) + '</button>')
    .join("");
  strip.innerHTML = base + personalRooms + '<button class="channel-pill create-chat-room-button" data-create-chat-room aria-label="채팅방 만들기">＋ 방</button><button class="channel-pill people-tab ' + (state.currentChannel === "players" ? "active" : "") + '" data-channel="players">참가자</button>';
  const room = state.game.chatRooms.find((item) => item.id === state.currentChannel && item.memberIds.includes(state.userId));
  $("chatRoomTitle").textContent = room?.name || "막차 후 모임";
}

function createGameChatRoom(name, memberIds) {
  const game = state.game;
  if (!game || game.ended) return;
  if (isOnlineRoom()) { onlineGameAction("chatroom.create", { name, memberIds }); return; }
  const cleanName = String(name || "").trim().replace(/[\r\n\t]/g, " ").slice(0, 18) || "새 대화";
  const validIds = [...new Set([state.userId, ...memberIds])].filter((id) => game.players.some((player) => player.id === id));
  const room = { id: makeId("chat"), name: cleanName, createdBy: state.userId, memberIds: validIds, createdAt: Date.now() };
  game.chatRooms.push(room);
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: userNickname() + "님이 " + cleanName + " 채팅방을 만들었습니다. 초대한 참가자는 자동으로 입장했습니다.", channel: room.id, at: Date.now(), systemNotice: true });
  state.currentChannel = room.id;
  renderMessages();
  toast("채팅방을 만들고 초대한 참가자를 입장시켰습니다.");
}

function openCreateChatRoomModal() {
  if (!state.game || state.game.ended) return;
  const choices = state.game.players.filter((player) => player.id !== state.userId).map((player) =>
    '<label class="chat-room-invite-choice"><input type="checkbox" name="chatRoomInvite" value="' + esc(player.id) + '" /><span>' + esc(player.nickname) + '</span><small>' + (player.isBot ? "봇 참가자" : "플레이어") + '</small></label>'
  ).join("");
  openModal({
    title: "채팅방 만들기",
    kicker: "MESSENGER / NEW ROOM",
    body: '<p>초대한 참가자는 방을 만들면 바로 입장합니다.</p><label class="section-kicker" for="chatRoomNameInput">방 이름</label><input class="modal-input" id="chatRoomNameInput" maxlength="18" value="새 대화" autocomplete="off" /><div class="chat-room-invite-list">' + choices + '</div>',
    confirmText: "방 만들기",
    onConfirm: () => {
      const name = $("chatRoomNameInput")?.value;
      const memberIds = [...document.querySelectorAll('input[name="chatRoomInvite"]:checked')].map((input) => input.value);
      createGameChatRoom(name, memberIds);
    },
  });
  $("chatRoomNameInput")?.focus();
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

function updateTextSignals(text, authorId) {
  const nicknames = state.game.players.map((player) => player.nickname);
  const analysis = window.BotEngine.analyzeText(text, nicknames);
  state.game.lastTextSignals = analysis.signals;
  applyTextSignals(analysis, authorId);
  $("textAnalysis").textContent = analysis.signals.length ? `텍스트 감식: ${analysis.signals.join(" · ")}` : "텍스트 감식: 확인 가능한 신호 없음";
  return analysis;
}

function applyTextSignals(analysis, authorId) {
  if (analysis.blockTalk) state.game.suspicion.set(authorId, (state.game.suspicion.get(authorId) || 0) + .4);
  if (analysis.directTargets.length) {
    analysis.directTargets.forEach((nickname) => {
      const target = state.game.players.find((player) => player.nickname.toLocaleLowerCase("ko-KR") === nickname.toLocaleLowerCase("ko-KR"));
      if (!target || target.id === authorId) return;
      if (analysis.accusation) state.game.suspicion.set(target.id, (state.game.suspicion.get(target.id) || 0) + (analysis.evidence ? 1.4 : .8));
      if (target.isBot && (analysis.personalAttack || analysis.accusation || analysis.repeatedPressure)) {
        target.stress += (analysis.personalAttack ? 2.2 : 1.2) + (analysis.repeatedPressure ? .8 : 0);
        target.pressureFromId = authorId;
      }
    });
  }
}

function normalizeChatChannel(channel, playerId) {
  if (["general", "station", "photos"].includes(channel)) return channel;
  const room = state.game?.chatRooms.find((item) => item.id === channel && item.memberIds.includes(playerId));
  return room ? room.id : "general";
}

function chatChannelsForPlayer(playerId) {
  return ["general", "station", "photos", ...(state.game?.chatRooms.filter((room) => room.memberIds.includes(playerId)).map((room) => room.id) || [])];
}

function sendGameMessage(text, channel = state.currentChannel, imageUrl = null, author = currentPlayer()) {
  let clean = String(text || "").trim().slice(0, 240);
  if ((!clean && !imageUrl) || !state.game || state.game.ended || !author) return;
  if (isOnlineRoom()) {
    if (author.id !== state.userId) return;
    const file = state.photoMode === "chat" ? state.pendingChatFile : null;
    if (imageUrl && file) fileAsDataUrl(file).then((dataUrl) => { onlineGameAction("chat", { text: clean, channel, imageUrl: dataUrl }); state.pendingChatFile = null; if (imageUrl.startsWith("blob:")) URL.revokeObjectURL(imageUrl); }).catch(() => toast("Could not read the photo."));
    else onlineGameAction("chat", { text: clean, channel, imageUrl: imageUrl?.startsWith("data:") ? imageUrl : null });
    return;
  }
  const messageChannel = normalizeChatChannel(channel, author.id);
  if (author.isBot) clean = messageChannel === "general" ? window.BotEngine.topicualize(clean, state.game.topicWords) : window.BotEngine.polishText(clean);
  const analysis = window.BotEngine.analyzeText(clean, state.game.players.map((player) => player.nickname));
  if (author.id === state.userId) {
    state.game.lastTextSignals = analysis.signals;
    $("textAnalysis").textContent = analysis.signals.length ? `텍스트 감식: ${analysis.signals.join(" · ")}` : "텍스트 감식: 확인 가능한 신호 없음";
  }
  applyTextSignals(analysis, author.id);
  const message = { id: makeId("msg"), authorId: author.id, nickname: author.nickname, avatarUrl: author.avatarUrl || null, text: clean, imageUrl, channel: messageChannel, at: Date.now(), analysis, likes: new Set() };
  state.game.messages.push(message);
  recordMissionActivity(author.id, clean, { type: "chat", value: messageChannel });
  renderMessages();
}

function endGame(winner, detail) {
  if (!state.game || state.game.ended) return;
  state.game.ended = true;
  state.game.outcome = winner;
  clearInterval(state.game.timerId);
  clearInterval(state.game.botTimerId);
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
  renderRanking();
  const roleRows = state.game.players.map((item) => `<div class="modal-choice"><span>${esc(item.nickname)}</span><strong>${item.role === "mafia" ? "마피아" : "시민"}</strong></div>`).join("");
  const winnerText = winner === "mafia" ? "마피아 팀 승리" : winner === "citizen" ? "시민 팀 승리" : "무승부 · 게임 종료";
  const showResult = () => openModal({ title: winnerText, kicker: "MATCH RESULT / ROLE REVEAL", body: `<p>${esc(detail)}</p><p>${playerWon ? `내 점수 <strong>+${points}</strong>` : "이번 판 점수는 오르지 않았습니다."}</p><div class="modal-list">${roleRows}</div>`, confirmText: "대기실로", hideCancel: true, onConfirm: () => { showScreen("lobbyScreen"); renderLobby(); } });
  if (state.screen === "gameScreen") queueGameCutin("end", winnerText, showResult, playerWon ? "win" : "lose");
  else showResult();
}

function castBotBallot(bot, vote) {
  if (!bot || vote.ballots.has(bot.id) || vote.status !== "active") return;
  const eligibleNominees = vote.draft.nominees.filter((id) => findPlayer(id)?.alive);
  const civilians = eligibleNominees.filter((id) => findPlayer(id)?.role !== "mafia");
  const candidates = bot.role === "mafia" && civilians.length ? civilians : eligibleNominees;
  if (!candidates.length || Math.random() < 0.12) {
    vote.ballots.set(bot.id, SKIP_BALLOT);
    resolveActiveVote();
    if (vote.status === "active") renderVoteApp();
    return;
  }
  const suspicionLeader = [...candidates].sort((a, b) => (state.game.suspicion.get(b) || 0) - (state.game.suspicion.get(a) || 0))[0];
  let choice = suspicionLeader;
  if (bot.role === "mafia" && suspicionLeader === bot.id) choice = candidates.find((id) => id !== bot.id) || suspicionLeader;
  if (Math.random() > 0.62) choice = candidates[Math.floor(Math.random() * candidates.length)];
  vote.ballots.set(bot.id, choice);
  resolveActiveVote();
  if (vote.status === "active") renderVoteApp();
}

function botActionChannel(game, bot, preferred = null, targetId = null) {
  const channels = chatChannelsForPlayer(bot.id);
  if (preferred && channels.includes(preferred)) return preferred;
  if (targetId) {
    const shared = game.chatRooms.filter((room) => room.memberIds.includes(bot.id) && room.memberIds.includes(targetId));
    if (shared.length) return shared[Math.floor(Math.random() * shared.length)].id;
  }
  return channels[Math.floor(Math.random() * channels.length)] || "general";
}

function chooseBotWord(mission) {
  if (!mission.word) {
    mission.word = mission.words[Math.floor(Math.random() * mission.words.length)];
    mission.selectedAt = Date.now();
  }
}

function botMissionSay(bot, mission, now) {
  const word = mission.word;
  const voice = bot.profile.voice[Math.floor(Math.random() * bot.profile.voice.length)];
  const text = window.BotEngine.polishText([
    `“${word}” 이야기가 나와서 그런데, ${voice}`,
    `${voice} 저는 “${word}”에 관한 이야기도 궁금해요.`,
    `“${word}”에 대해 어떻게 생각하세요? ${voice}`,
  ][Math.floor(Math.random() * 3)]);
  sendGameMessage(text, mission.location.value, null, bot);
  bot.lastSpeechAt = now;
  return true;
}

function tryBotMissionAction(bot, now) {
  const game = state.game;
  const own = allWordMissions(game).filter((mission) => mission.ownerId === bot.id && mission.status === "active");
  own.forEach(chooseBotWord);
  const direct = own.find((mission) => mission.missionType === "sayWord" && mission.word);
  if (direct && botMissionSay(bot, direct, now)) return true;

  const target = allWordMissions(game).find((mission) =>
    mission.missionType === "induceWord" && mission.targetId === bot.id && mission.word && mission.status === "active"
  );
  if (target && Math.random() < (bot.style.includes("조용한") ? .55 : .82)) {
    const word = target.word;
    const text = window.BotEngine.polishText([
      `${bot.profile.voice[0]} 그래서 “${word}” 얘기도 떠오르네요.`,
      `저는 “${word}”에 관한 이야기도 궁금해요. ${bot.profile.voice[1]}`,
      `“${word}”에 대해 들어본 분 있어요?`,
    ][Math.floor(Math.random() * 3)]);
    sendGameMessage(text, botActionChannel(game, bot), null, bot);
    bot.lastSpeechAt = now;
    return true;
  }

  const pending = own.find((mission) => mission.missionType === "induceWord" && mission.word && mission.status === "active");
  if (pending && now - (pending.lastPromptAt || 0) > 45_000 && pending.promptCount < 3) {
    const targetPlayer = findPlayer(pending.targetId);
    const targetName = targetPlayer?.nickname || "다른 분";
    const directStyle = bot.style.includes("직설") || bot.style.includes("빠른 반응");
    const carefulStyle = bot.style.includes("기록형") || bot.style.includes("신중형") || bot.style.includes("관찰형");
    const prompt = directStyle
      ? `${targetName}님, “${pending.word}”에 대해 이야기해 줄 수 있어요?`
      : carefulStyle
        ? `${targetName}님은 “${pending.word}”와 관련해 직접 확인한 내용이 있나요?`
        : `문득 궁금해졌어요. “${pending.word}”에 관해 들어본 적 있으세요, ${targetName}님?`;
    const channel = botActionChannel(game, bot, null, pending.targetId);
    sendGameMessage(prompt, channel, null, bot);
    pending.promptCount += 1;
    pending.lastPromptAt = now;
    bot.lastSpeechAt = now;
    return true;
  }
  return false;
}

function maybeBotCreateChatRoom(bot, now) {
  const game = state.game;
  if (game.chatRooms.length >= 8 || now < bot.nextRoomAt) return false;
  bot.nextRoomAt = now + (150 + Math.random() * 180) * 1000;
  if (Math.random() > .34) return false;
  const others = shuffle(game.players.filter((player) => player.id !== bot.id));
  const inviteCount = Math.min(3, Math.max(1, Math.ceil(Math.random() * 2)));
  const invitees = others.slice(0, inviteCount);
  const names = ["시간 맞추기", "조용히 확인", "사진 얘기", "잠깐 이야기", "기록 같이 보기"];
  const room = { id: makeId("chat"), name: names[Math.floor(Math.random() * names.length)], createdBy: bot.id, memberIds: [bot.id, ...invitees.map((player) => player.id)], createdAt: now };
  game.chatRooms.push(room);
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: bot.nickname + "님이 " + room.name + " 채팅방을 만들고 " + invitees.map((player) => player.nickname).join(", ") + "님을 초대했습니다.", channel: room.id, at: now, systemNotice: true });
  sendGameMessage(bot.profile.voice[Math.floor(Math.random() * bot.profile.voice.length)], room.id, null, bot);
  renderChatRoomTabs();
  if (state.currentChannel === room.id) renderMessages();
  return true;
}

function findBotPeerMessage(game, bot) {
  const botIds = new Set(game.players.filter((player) => player.isBot).map((player) => player.id));
  const repliedTo = game.botPeerReplies.get(bot.id) || new Set();
  const now = Date.now();
  return game.messages.slice(-60).reverse().find((message) =>
    message.channel === "general" && message.text && message.authorId !== bot.id && botIds.has(message.authorId)
    && now - message.at < 120_000 && !repliedTo.has(message.id)
  ) || null;
}

function rememberBotPeerReply(game, botId, messageId) {
  const repliedTo = game.botPeerReplies.get(botId) || new Set();
  repliedTo.add(messageId);
  while (repliedTo.size > 60) repliedTo.delete(repliedTo.values().next().value);
  game.botPeerReplies.set(botId, repliedTo);
}

function botActivityText(game, bot, suspect, peerMessage = null) {
  const knownIds = game.revealedMafiaMissions.get(bot.id) || new Set();
  const knownMission = [...knownIds]
    .map((id) => game.mafiaMissions.find((mission) => mission.id === id))
    .filter(Boolean)
    .at(-1);
  const peerMention = peerMessage?.analysis?.accusation ? (peerMessage.analysis.directTargets || [])
    .map((nickname) => game.players.find((player) => player.nickname === nickname))
    .find((player) => player && player.id !== bot.id && player.id !== peerMessage.authorId) : null;
  const direct = window.BotEngine.decide({
    bot: bot.profile,
    role: bot.role,
    messages: game.messages,
    blockedAuthorIds: [...bot.blocks],
    stress: bot.stress,
    pressureFromId: bot.pressureFromId,
    suspectId: suspect?.id,
    suspectNickname: suspect?.nickname,
    suspectScore: game.suspicion.get(suspect?.id) || 0,
    knownMafiaMission: knownMission ? {
      missionType: knownMission.missionType,
      targetNickname: findPlayer(knownMission.targetId)?.nickname || "",
      locationLabel: knownMission.location?.label || "",
      status: knownMission.status,
    } : null,
    botPeerMessage: peerMessage ? { id: peerMessage.id, authorId: peerMessage.authorId, nickname: peerMessage.nickname, at: peerMessage.at } : null,
    peerSuspectNickname: peerMention?.nickname || "",
    elapsedSeconds: Math.floor((Date.now() - game.startedAt) / 1000),
    isLastTurn: game.seconds < 15,
  });
  return direct;
}

function botTickWithMissionsAndVotes() {
  if (!state.game || state.game.ended) return;
  const game = state.game;
  const now = Date.now();
  const vote = game.voteState;
  if (vote.status === "proposal") {
    const approver = game.players.find((player) => player.isBot && player.alive && !vote.approvals.has(player.id) && player.voteApprovalAt <= now);
    if (approver) {
      vote.approvals.add(approver.id);
      approver.voteApprovalAt = Infinity;
      if (vote.approvals.size >= voteThreshold()) beginActiveVote();
      else renderVoteApp();
    }
  } else if (vote.status === "active") {
    const voter = game.players.find((player) => player.isBot && player.alive && !vote.ballots.has(player.id) && player.nextActionAt <= now);
    if (voter) {
      castBotBallot(voter, vote);
      voter.nextActionAt = now + (voter.profile.pace + 5) * 1000;
    }
  }
  if (game.ended) return;
  if (now - game.lastTopicWordAt >= 20_000) {
    const topicBot = game.players.find((player) => player.isBot && !game.seenTopicSpeakers.has(player.id));
    const topicWords = game.topicWords.filter((word) => String(word).replace(/[^\p{L}\p{N}]/gu, "").length >= 2);
    const topicWord = topicBot && topicWords[Math.floor(Math.random() * topicWords.length)];
    if (topicBot && topicWord) {
      const voice = topicBot.profile.voice[Math.floor(Math.random() * topicBot.profile.voice.length)];
      sendGameMessage(window.BotEngine.topicualize(voice, [topicWord]), "general", null, topicBot);
      topicBot.lastSpeechAt = now;
      topicBot.nextActionAt = now + (topicBot.profile.pace + 4) * 1000;
      return;
    }
  }
  const ready = game.players.filter((player) => player.isBot && player.nextActionAt <= now);
  if (!ready.length) return;
  const bot = ready.find((player) => game.messages.slice(-6).some((message) => message.authorId === state.userId && message.analysis?.directTargets?.includes(player.nickname))) || ready[Math.floor(Math.random() * ready.length)];
  const suspect = game.players.filter((player) => player.id !== bot.id)
    .sort((a, b) => (game.suspicion.get(b.id) || 0) - (game.suspicion.get(a.id) || 0))[0];
  const peerMessage = Math.random() < .62 ? findBotPeerMessage(game, bot) : null;
  if (peerMessage) {
    const opinion = botActivityText(game, bot, suspect, peerMessage);
    if (opinion.botConversation) {
      sendGameMessage(opinion.text, "general", null, bot);
      rememberBotPeerReply(game, bot.id, opinion.replyToMessageId);
      bot.lastSpeechAt = now;
      bot.nextActionAt = now + bot.profile.pace * (0.8 + Math.random() * .85) * 1000;
      return;
    }
  }

  if (tryBotMissionAction(bot, now)) {
    bot.nextActionAt = now + (bot.profile.pace + Math.random() * 7) * 1000;
    return;
  }
  if (maybeBotCreateChatRoom(bot, now)) {
    bot.nextActionAt = now + (bot.profile.pace + Math.random() * 8) * 1000;
    return;
  }

  const action = botActivityText(game, bot, suspect);
  bot.lastActionAt = now;
  bot.nextActionAt = now + bot.profile.pace * (0.8 + Math.random() * .85) * 1000;
  if (action.type === "block" && bot.role !== "mafia") {
    const target = findPlayer(action.targetId);
    if (target && !bot.blocks.has(target.id)) { bot.blocks.add(target.id); renderGame(); }
  } else if (action.type === "chat") {
    const channel = action.botConversation ? "general" : botActionChannel(game, bot, null, action.replyTo || action.targetId || null);
    sendGameMessage(action.text, channel, null, bot);
    if (action.botConversation && action.replyToMessageId) rememberBotPeerReply(game, bot.id, action.replyToMessageId);
    bot.lastSpeechAt = now;
  }
}

async function startNewRoomModal() {
  openModal({ title: "사설방 만들기", kicker: "CREATE PRIVATE ROOM", body: '<p>방 이름을 정하고 사람과 봇을 초대하세요.</p><label class="section-kicker" for="newRoomName">방 이름</label><input class="modal-input" id="newRoomName" maxlength="28" value="막차 뒤 모임" autocomplete="off" />', confirmText: "방 만들고 대기실로", onConfirm: () => {
    const input = $("newRoomName");
    const name = input?.value.trim();
    if (!name) { toast("방 이름을 입력해 주세요."); return; }
    newRoom(name);
  } });
  $("newRoomName")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); $("modalConfirm").click(); }
  });
  $("newRoomName")?.focus();
}

function continueToMatchmaking() {
  renderRanking();
  renderRoomList();
  showScreen("roomsScreen");
  audit("session.join", null);
}

async function saveParticipationConsent() {
  try {
    const response = await fetch("/api/consent", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepted: true }) });
    if (!response.ok) throw new Error("consent endpoint unavailable");
    storeWrite("blockout_participation_consent_v1", "true");
    const result = await response.json();
    if (result.storage !== "supabase") toast("서버 로컬에 저장했습니다. Render Free에서는 재시작 후 초기화될 수 있어요.");
    return result.storage === "supabase";
  } catch {
    storeWrite("blockout_participation_consent_v1", "true");
    toast("저장 서버에 연결하지 못해 이 브라우저에서만 기억합니다.");
    return false;
  }
}

async function enterMatchmaking() {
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
      continueToMatchmaking();
      return;
    }
    if (storeRead("blockout_participation_consent_v1", "false") === "true") {
      await saveParticipationConsent();
      continueToMatchmaking();
      return;
    }
    openModal({
      title: "참여 기록 안내",
      kicker: "ONLINE PLAY / PARTICIPATION LOG",
      body: `<p>온라인 대전 운영과 사후 분쟁 확인을 위해 참여 시각·방 코드·닉네임·접속 IP를 기록합니다. 참여 기록은 기본 30일 뒤 삭제되며, 채팅과 사진 내용은 이 로그에 포함하지 않습니다.</p><p>동의 여부는 접속 IP와 연결된 Google 계정 기준으로 기억해 같은 IP 또는 같은 Google 계정에서는 다시 묻지 않습니다. 식별 값은 서버에서 해시해 저장합니다.</p><label class="modal-choice"><input id="auditNoticeCheck" type="checkbox" /> 내용을 확인했습니다.</label>`,
      confirmText: "확인하고 계속",
      onConfirm: async () => {
        if (!$('auditNoticeCheck')?.checked) { toast("참여 기록 안내 확인을 선택해 주세요."); return; }
        await saveParticipationConsent();
        continueToMatchmaking();
      },
    });
  } finally {
    state.matchmakingPending = false;
  }
}

function showRules() {
  const body = `
    <div class="rules-lead"><b>SNS 게시글을 읽고 단서를 찾아 마피아를 추리하세요.</b></div>
    <ol class="rules-simple">
      <li><b>준비</b><span>SNS 글을 씁니다. 마피아는 비밀 단어를 글에 숨깁니다.</span></li>
      <li><b>수사</b><span>게시글을 읽고 AI에게 질문해 단서를 찾습니다.</span></li>
      <li><b>암살</b><span>마피아는 자신의 글을 읽은 시민을 암살합니다.</span></li>
      <li><b>투표</b><span>한 사람 지목 또는 건너뛰기가 과반이면 즉시 끝납니다. 지목된 사람은 관전하며, 게임은 계속됩니다.</span></li>
      <li><b>승리</b><span>투표를 열 수 없게 되면 마피아 승리, 제한 시간이 끝나면 시민 승리입니다.</span></li>
    </ol>
    <p class="rules-points">마피아 승리 +100점 · 시민 승리 +20점</p>`;
  openModal({ title: "게임 규칙", kicker: "간단 진행 안내", body, confirmText: "확인", hideCancel: true });
}

function showCredits() {
  openModal({ title: "에셋과 외부 자료 출처", kicker: "CREDITS / ATTRIBUTION", body: `<p><strong>픽셀 표시 글꼴:</strong> Neo둥근모 (NeoDunggeunmo), Dalgona (Eunbin Jeong), SIL Open Font License 1.1. 제목과 짧은 화면 이름에 사용하며, 라이선스 전문은 assets/fonts/LICENSE-NeoDunggeunmo.txt에 있습니다.</p><p><strong>픽셀 SVG:</strong> 이 프로젝트 안에서 직접 만든 임시 벡터 에셋입니다. Gemini 웹에서 생성한 이미지는 아직 포함되지 않았습니다.</p><p><strong>버튼 클릭·키 입력음:</strong> Kenney, <a href="https://kenney.nl/assets/ui-audio" target="_blank" rel="noopener noreferrer">UI Audio</a> (CC0 1.0). 클릭음은 click1.wav, 키 입력음은 click3.wav를 사용합니다.</p><p><strong>게임 시작·종료음:</strong> Kenney, <a href="https://kenney.nl/assets/music-jingles" target="_blank" rel="noopener noreferrer">Music Jingles</a> (CC0 1.0). 시작에는 jingles_NES07, 승리에는 jingles_NES03, 패배에는 jingles_NES00을 사용합니다.</p><p><strong>한국어 남성 음성 안내:</strong> Qwen3-TTS 12Hz 0.6B CustomVoice의 기본 Uncle_Fu 음색으로 생성했습니다. Qwen3-TTS는 <a href="https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice" target="_blank" rel="noopener noreferrer">모델 카드</a>에 Apache 2.0 라이선스로 표시되어 있으며, 사람 음성 녹음의 복제 없이 생성했습니다.</p>`, confirmText: "닫기", hideCancel: true });
}

function applyGoogleProfile(user) {
  state.googleProfile = user && typeof user.name === "string"
    ? { name: user.name.slice(0, 80), email: String(user.email || "").slice(0, 254), picture: typeof user.picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.picture) ? user.picture : null }
    : null;
  if (window.OnlineGame?.connected) window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
  if (state.googleProfile && state.nickname === "게스트") setNickname(state.googleProfile.name);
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
    if (session.user) applyGoogleProfile(session.user);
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
  window.google.accounts.id.renderButton(host, { type: "standard", theme: "outline", size: buttonSize, text: "continue_with", shape: "rectangular", width: buttonWidth, locale: "ko" });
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
    applyGoogleProfile(payload.user);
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
    body: '<p>Google 이름과 프로필 사진을 게임 프로필에 연결합니다.</p><div class="google-signin-holder" id="googleSignInButton"></div><small class="google-privacy-note">이메일은 표시용으로만 세션에 두고, Google 인증 토큰은 서버 검증 후 폐기합니다.</small>',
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
  openModal({ title: "Google 연결 해제", kicker: "PROFILE / DISCONNECTED", body: "Google 프로필 사진과 계정 연결을 해제했습니다.", confirmText: "닫기", hideCancel: true });
}

function showProviderInfo(provider) {
  if (provider === "Google") { openGoogleConnectModal(); return; }
  const body = `<p>X 계정 연결은 X 개발자 앱과 Callback URL 설정이 필요합니다. 새 앱은 OAuth 2.0 Authorization Code Flow with PKCE 사용자 인증을 사용해야 합니다.</p><p>현재는 연결 설정 안내만 표시합니다.</p>`;
  openModal({ title: `${provider} 계정 연결`, kicker: "PROVIDER SETUP / NOT CONNECTED", body, confirmText: "확인", hideCancel: true });
}

function connectGoogleProfile() { openGoogleConnectModal(); }

function showSkinShop() {
  openModal({ title: "도트 프로필 스킨", kicker: "WEB STORE / PREVIEW", body: `<p>프로필 사진 스킨은 게임 안 채팅에 적용할 수 있도록 별도 상품으로 구성합니다.</p><p>현재는 결제 기능이 연결되지 않았습니다. 실제 구매를 열기 전에는 결제 사업자, 환불·미성년자 안내, 주문 내역 보안이 필요합니다.</p><div class="modal-choice"><span class="skin-swatch skin-default">B</span><span>기본 세이지 픽셀</span><strong>무료 미리보기</strong></div>`, confirmText: "닫기", hideCancel: true });
}

function showPhotoPicker(mode) {
  if (!state.game || state.game.ended) return;
  state.photoMode = mode;
  $("photoInput").value = "";
  $("photoInput").click();
}

function handlePhotoSelection(file) {
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { toast("JPEG, PNG, WebP 사진만 첨부할 수 있어요."); return; }
  if (file.size > 2 * 1024 * 1024) { toast("사진은 2MB 이하로 골라 주세요."); return; }
  if (state.photoMode === "vote") state.pendingVoteFile = file;
  else state.pendingChatFile = file;
  const url = URL.createObjectURL(file);
  if (state.photoMode === "vote") {
    if (state.pendingVotePhoto) URL.revokeObjectURL(state.pendingVotePhoto);
    state.pendingVotePhoto = url;
    renderVoteApp();
  } else {
    sendGameMessage("", normalizeChatChannel(state.currentChannel, state.userId), url, currentPlayer());
    toast("사진을 채팅방에 올렸습니다.");
  }
}

function exitGameToLobby() {
  if (!state.game || state.game.ended) { showScreen("lobbyScreen"); renderLobby(); return; }
  if (isOnlineRoom()) {
    openModal({ title: "온라인 대전에서 나가기", body: "이번 게임에서 나와 온라인 대전 방 목록으로 이동합니다.", confirmText: "온라인 대전으로", onConfirm: () => {
      state.onlineGameAbandoned = true;
      onlineGameAction("leave");
      stopOnlineTicker();
      showScreen("roomsScreen");
      renderRoomList();
    } });
    return;
  }
  openModal({ title: "게임에서 나가기", body: `<p>이번 판에서 나와 온라인 대전 방 목록으로 이동합니다.</p>`, confirmText: "온라인 대전으로", onConfirm: () => { clearInterval(state.game.timerId); clearInterval(state.game.botTimerId); audit("session.leave"); state.game.ended = true; state.game = null; state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function onlineOwnMissions(game) {
  const player = game?.players.find((item) => item.id === state.userId);
  if (!player) return [];
  return player.role === "mafia" ? game.mafiaMissions.filter((mission) => mission.ownerId === state.userId) : (game.citizenMissions.get(state.userId) || []);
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
    if (state.game.phase === "prep") state.game.prepSeconds = remainingSeconds;
    else state.game.seconds = remainingSeconds;
    const vote = state.game.voteState;
    if (vote.status === "active") {
      vote.seconds = Math.max(0, Math.ceil((vote.clientEndsAt - Date.now()) / 1000));
      document.querySelectorAll(".vote-chat-countdown").forEach((clock) => {
        if (clock.dataset.voteAnnouncement === vote.id) clock.textContent = formatTimer(vote.seconds);
      });
      document.querySelectorAll(".vote-active-intro p").forEach((line) => {
        line.textContent = `남은 시간 ${formatTimer(vote.seconds)} · ${vote.ballots.size} / ${state.game.players.filter((player) => player.alive).length}명 투표`;
      });
    }
    for (const pending of state.game.pendingAssassination || []) pending.seconds = Math.max(0, Math.ceil((pending.clientDueAt - Date.now()) / 1000));
    if (state.game.assassinationClientReadyAt) state.game.assassinationCooldownSeconds = Math.max(0, Math.ceil((state.game.assassinationClientReadyAt - Date.now()) / 1000));
    if (state.currentApp === "players" && currentPlayer()?.role === "mafia") renderPlayersApp();
    if (currentPlayer()?.role === "mafia") {
      const cooldown = Math.max(0, Number(state.game.assassinationCooldownSeconds) || 0);
      const pendingAssassination = state.game.pendingAssassination?.length > 0;
      document.querySelectorAll("#postFeed [data-assassinate-target]").forEach((button) => {
        const target = state.game.players.find((player) => player.id === button.dataset.assassinateTarget);
        button.disabled = !target?.alive || state.game.phase !== "live" || cooldown > 0 || pendingAssassination;
        button.textContent = pendingAssassination ? "예약 중" : cooldown ? `대기 ${formatTimer(cooldown)}` : "암살 예약";
      });
    }
    const remaining = state.game.phase === "prep" ? state.game.prepSeconds : state.game.seconds;
    $("gameTimer").textContent = formatTimer(remaining);
    $("gamePhase").textContent = state.game.phase === "prep" ? "PREPARATION" : "INVESTIGATION";
    $("gameFooterMessage").textContent = `${state.game.phase === "prep" ? "게시글 준비" : "수사 종료"} · ${formatTimer(remaining)}`;
    $("postPhaseLabel").textContent = state.game.phase === "prep" ? `준비 페이즈 · ${formatTimer(remaining)}` : "수사 진행 중";
    $("voteAppClock").textContent = vote.status === "active" ? formatTimer(vote.seconds) : "";
    const pending = state.game.pendingAssassination?.[0];
    if (pending) $("mafiaReaderPanel").querySelector("small")?.replaceChildren(document.createTextNode(`암살 대기 · ${pending.nickname} · ${formatTimer(pending.seconds)}`));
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
    renderRanking();
  }
  const resultRows = [...game.players].sort((a, b) => Number(b.score || 0) - Number(a.score || 0)).map((item, index) => {
    const itemWon = (item.role === "mafia" && game.outcome === "mafia") || (item.role === "citizen" && game.outcome === "citizen");
    const earned = itemWon ? (game.outcome === "mafia" ? 100 : 20) : 0;
    const role = item.role === "mafia" ? "\uB9C8\uD53C\uC544" : "\uC2DC\uBBFC";
    return "<div class=\"modal-choice result-score-row\"><span>" + String(index + 1).padStart(2, "0") + " \u00B7 " + esc(item.nickname) + " \u00B7 " + role + "</span><strong>+" + earned + " \u00B7 " + Number(item.score || 0).toLocaleString() + " P</strong></div>";
  }).join("");
  const title = game.outcome === "mafia" ? "\uB9C8\uD53C\uC544 \uD300 \uC2B9\uB9AC" : game.outcome === "citizen" ? "\uC2DC\uBBFC \uD300 \uC2B9\uB9AC" : "\uBB34\uC2B9\uBD80 \u00B7 \uAC8C\uC784 \uC885\uB8CC";
  const showResult = () => openModal({
    title,
    kicker: "MATCH RESULT / SCORE",
    body: "<p>" + esc(game.endReason || "\uAC8C\uC784\uC774 \uC885\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4.") + "</p><p>\uB0B4 \uD68D\uB4DD \uC810\uC218 <strong>+" + points + " P</strong></p><div class=\"modal-list result-score-list\">" + resultRows + "</div>",
    confirmText: "\uB300\uAE30\uC2E4\uB85C",
    hideCancel: true,
    onConfirm: () => { showScreen("lobbyScreen"); renderLobby(); },
  });
  queueGameCutin("end", title, showResult, won ? "win" : "lose");
}

function applyOnlineSnapshot(snapshot) {
  if (!snapshot?.room || !snapshot.currentUser?.id) return;
  const previousRoomId = state.room?.id || null;
  const previousGame = state.game;
  const nextGame = snapshot.game;
  const nextRoom = { ...snapshot.room, online: true };
  const isNewGame = Boolean(nextGame && nextGame.startedAt !== state.onlineLastStartedAt);
  const gameStarting = Boolean(nextGame && !nextGame.ended && (isNewGame || state.onlineStartCutinPending));
  const wasEnded = Boolean(previousGame?.ended);
  const previousDeathIds = new Set((previousGame?.deaths || []).map((death) => death.id));
  state.userId = snapshot.currentUser.id;
  storeWrite("blockout_user_id", state.userId);
  state.nickname = snapshot.currentUser.nickname || state.nickname;
  nextRoom.online = true;
  state.room = nextRoom;
  if (nextGame) {
    const voteStartedAt = Number(nextGame.voteState?.lastStartedAt || (nextGame.voteState?.status === "active" ? nextGame.voteState.startedAt : 0));
    if (!gameStarting && voteStartedAt && !state.onlineGameAbandoned) {
      const voteKey = `${nextGame.startedAt}:${voteStartedAt}`;
      if (state.onlineShownVoteKey !== voteKey) {
        state.onlineShownVoteKey = voteKey;
        queueGameCutin("vote", "투표가 시작되었습니다. 제한 시간은 2분입니다.", null, "start");
      }
    }
  }
  if (nextGame) {
    nextGame.timerId = null;
    nextGame.botTimerId = null;
    const serverNow = Number(snapshot.serverNow) || Date.now();
    const reportedPhaseDeadline = Date.now() + Math.max(0, Number(nextGame.phaseEndsAt) - serverNow);
    nextGame.clientEndsAt = previousGame?.startedAt === nextGame.startedAt && previousGame.phase === nextGame.phase && Number.isFinite(previousGame.clientEndsAt)
      ? Math.min(previousGame.clientEndsAt, reportedPhaseDeadline)
      : reportedPhaseDeadline;
    const displayedPhaseSeconds = Math.max(0, Math.ceil((nextGame.clientEndsAt - Date.now()) / 1000));
    if (nextGame.phase === "prep") nextGame.prepSeconds = displayedPhaseSeconds;
    else nextGame.seconds = displayedPhaseSeconds;
    if (nextGame.voteState?.status === "active") {
      const reportedVoteDeadline = Date.now() + Math.max(0, Number(nextGame.voteState.endsAt) - serverNow);
      nextGame.voteState.clientEndsAt = previousGame?.voteState?.id === nextGame.voteState.id && Number.isFinite(previousGame.voteState.clientEndsAt)
        ? Math.min(previousGame.voteState.clientEndsAt, reportedVoteDeadline)
        : reportedVoteDeadline;
      nextGame.voteState.seconds = Math.max(0, Math.ceil((nextGame.voteState.clientEndsAt - Date.now()) / 1000));
    }
    nextGame.assassinationClientReadyAt = Date.now() + Math.max(0, Number(nextGame.assassinationReadyAt) - serverNow);
    const previousPending = new Map((previousGame?.pendingAssassination || []).map((pending) => [pending.targetId, pending]));
    for (const pending of nextGame.pendingAssassination || []) {
      const previous = previousPending.get(pending.targetId);
      const reportedDueAt = Date.now() + Math.max(0, Number(pending.dueAt) - serverNow);
      pending.clientDueAt = previous && Number.isFinite(previous.clientDueAt) ? Math.min(previous.clientDueAt, reportedDueAt) : reportedDueAt;
      pending.seconds = Math.max(0, Math.ceil((pending.clientDueAt - Date.now()) / 1000));
    }
    if (isNewGame) state.localVoteDraft = null;
    if (nextGame.voteState?.status === "idle" && state.localVoteDraft) {
      nextGame.voteState.status = "draft";
      nextGame.voteState.draft = state.localVoteDraft;
    } else if (nextGame.voteState?.status !== "idle") state.localVoteDraft = null;
    state.game = nextGame;
    if (isNewGame) state.seenPrivateNoticeIds.clear();
    for (const notice of nextGame.systemMessages || []) {
      if (state.seenPrivateNoticeIds.has(notice.id)) continue;
      state.seenPrivateNoticeIds.add(notice.id);
      if (notice.text === "정체가 유출되었습니다.") speechToast(notice.text, "identityLeaked");
      else toast(notice.text);
    }
    if (isNewGame) state.onlineLastStartedAt = nextGame.startedAt;
    if (gameStarting) {
      stopOnlineTicker();
      state.currentApp = "home";
      state.onlineLastStartedAt = nextGame.startedAt;
      state.onlineShownEndAt = 0;
      state.onlineShownLiveAt = 0;
      state.onlineShownVoteKey = "";
      state.onlinePrepStartedAt = nextGame.startedAt;
      state.onlineStartCutinPending = false;
      state.onlineGameAbandoned = false;
      state.openPostId = null;
      state.snsProfileId = null;
      state.identityPostSelectionId = "";
      state.identityPostSelectionLabel = "";
      state.observedPostIds.clear();
      state.localVoteDraft = null;
      state.lastDeathCount = 0;
      showScreen("gameScreen");
      setPhoneView("home");
      renderGame();
      startOnlineTicker();
      queueGameCutin("prep", "SNS 준비 페이즈가 시작됩니다.", () => {
        if (state.game?.startedAt === nextGame.startedAt && state.game.phase === "live" && state.onlineShownLiveAt !== nextGame.startedAt) {
          state.onlineShownLiveAt = nextGame.startedAt;
          queueGameCutin("live", "SNS 준비가 끝났습니다. 본 게임을 시작합니다.");
        }
      });
    } else {
      if (previousGame?.startedAt === nextGame.startedAt) {
        const previousInquiryKeys = new Set((previousGame.inquiries || []).map((inquiry) => `${inquiry.at}|${inquiry.victimId}|${inquiry.question}`));
        for (const inquiry of nextGame.inquiries || []) {
          const inquiryKey = `${inquiry.at}|${inquiry.victimId}|${inquiry.question}`;
          if (previousInquiryKeys.has(inquiryKey)) continue;
          const voice = voiceForInvestigationAnswer(inquiry.answer);
          if (voice) playVoice(voice);
        }
        if (nextGame.identityCheck && !previousGame.identityCheck) {
          const voice = voiceForInvestigationAnswer(nextGame.identityCheck.answer);
          if (voice) playVoice(voice);
        }
      }
      const newDeath = (nextGame.deaths || []).find((death) => !previousDeathIds.has(death.id));
      if (newDeath) {
        speechToast(`${newDeath.nickname}님이 암살당했습니다.`, "assassinated");
      }
      if (!nextGame.ended && !state.onlineGameAbandoned && (state.screen === "roomsScreen" || state.screen === "lobbyScreen")) showScreen("gameScreen");
      if (!state.onlineGameAbandoned || nextGame.ended) renderGame();
      const hadPrepPhase = state.onlinePrepStartedAt === nextGame.startedAt || (previousGame?.startedAt === nextGame.startedAt && previousGame.phase === "prep");
      if (nextGame.phase === "prep") state.onlinePrepStartedAt = nextGame.startedAt;
      const prepEnded = nextGame.phase === "live" && hadPrepPhase;
      if (prepEnded && state.onlineShownLiveAt !== nextGame.startedAt && !state.onlineGameAbandoned) {
        state.onlineShownLiveAt = nextGame.startedAt;
        queueGameCutin("live", "SNS 준비가 끝났습니다. 본 게임을 시작합니다.");
      } else if (!nextGame.ended && !state.onlineGameAbandoned) startOnlineTicker();
      if (nextGame.ended && state.screen === "lobbyScreen") renderLobby();
      if (nextGame.ended && !wasEnded && !state.onlineGameAbandoned) showOnlineGameEnd(nextGame);
    }
  } else {
    state.game = null;
    state.onlineStartCutinPending = false;
    if (previousRoomId !== nextRoom.id || state.screen === "roomsScreen") {
      showScreen("lobbyScreen");
      renderLobby();
    } else if (state.screen === "lobbyScreen") renderLobby();
  }
}

function initializeOnlinePlay() {
  state.rooms = [];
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
    setOnlineConnectionStatus(state.onlineConnected ? "온라인 서버 연결됨" : "온라인 서버 재연결 중");
    if (state.onlineConnected) window.OnlineGame.send("rooms.list");
  });
  window.addEventListener("online:ready", (event) => {
    state.onlineReady = true;
    setOnlineConnectionStatus("온라인 서버 연결됨");
    const player = event.detail;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    const invite = new URLSearchParams(location.search).get("room");
    if (invite && !state.room) window.OnlineGame.send("room.join", { roomId: invite });
    else window.OnlineGame.send("rooms.list");
  });
  window.addEventListener("online:rooms", (event) => {
    state.rooms = (Array.isArray(event.detail) ? event.detail : []).map((room) => ({ ...room, online: true, botIds: Array.from({ length: Number(room.botCount) || 0 }, () => "online-bot") }));
    renderRoomList();
  });
  window.addEventListener("online:ranking", (event) => {
    state.onlineRanking = Array.isArray(event.detail) ? event.detail : [];
    renderRanking();
  });
  window.addEventListener("online:snapshot", (event) => applyOnlineSnapshot(event.detail));
  window.addEventListener("online:left", () => {
    state.room = null;
    state.game = null;
    state.onlineLastStartedAt = 0;
    state.onlineShownEndAt = 0;
    state.onlineShownLiveAt = 0;
    state.onlineShownVoteKey = "";
    state.onlinePrepStartedAt = 0;
    state.onlineStartCutinPending = false;
    stopOnlineTicker();
    showScreen("roomsScreen");
    renderRoomList();
  });
  window.addEventListener("online:error", (event) => {
    state.onlineStartCutinPending = false;
    toast(event.detail?.message || "온라인 요청을 처리하지 못했습니다.");
  });
  window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null }).then((player) => {
    state.onlineReady = true;
    state.onlineConnected = true;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    window.OnlineGame.send("rooms.list");
  }).catch((error) => {
    state.onlineReady = false;
    state.onlineConnected = false;
    setOnlineConnectionStatus(`연결 실패: ${error?.message || "서버 응답이 없습니다."}`, true);
  });
}

function setOnlineConnectionStatus(message, failed = false) {
  const element = $("onlineConnectionStatus");
  if (element) element.textContent = message;
  const retry = $("retryOnlineConnection");
  if (retry) retry.classList.toggle("hidden", !failed);
  const notice = $("taskbarNotice");
  if (notice) notice.textContent = message;
}

async function retryOnlineConnection() {
  const button = $("retryOnlineConnection");
  if (button) button.disabled = true;
  setOnlineConnectionStatus("온라인 서버 연결 다시 시도 중");
  try {
    const player = await window.OnlineGame.connect({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    state.onlineReady = true;
    state.onlineConnected = true;
    if (player?.id) { state.userId = player.id; storeWrite("blockout_user_id", player.id); }
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.googleProfile?.picture || null });
    window.OnlineGame.send("rooms.list");
    setOnlineConnectionStatus("온라인 서버 연결됨");
  } catch (error) {
    state.onlineReady = false;
    state.onlineConnected = false;
    setOnlineConnectionStatus(`연결 실패: ${error?.message || "서버 응답이 없습니다."}`, true);
  } finally {
    if (button) button.disabled = false;
  }
}

function setupEvents() {
  document.addEventListener("pointerdown", unlockGameAudio, true);
  document.addEventListener("keydown", unlockGameAudio, true);
  $("homeBrand").addEventListener("click", (event) => {
    event.preventDefault();
    if (state.screen === "gameScreen" && state.game && !state.game.ended) exitGameToLobby();
    else if (state.screen === "lobbyScreen" && state.room) leaveLobby();
    else showScreen("homeScreen");
  });
  $("closeMainMenu").addEventListener("click", () => $("startMenuWindow").classList.add("hidden"));
  $("taskbarStartButton").addEventListener("click", () => {
    if (state.screen !== "homeScreen") showScreen("homeScreen");
    $("startMenuWindow").classList.remove("hidden");
  });
  $("taskbarActiveWindow").addEventListener("click", () => {
    if (state.screen === "roomsScreen" || state.screen === "lobbyScreen") showScreen(state.screen);
    else { showScreen("homeScreen"); $("startMenuWindow").classList.remove("hidden"); }
  });
  $("shortcutComputer").addEventListener("click", () => $("profileButton").click());
  $("shortcutInternet").addEventListener("click", enterMatchmaking);
  $("shortcutRules").addEventListener("click", showRules);
  $("onlineMatchButton").addEventListener("click", enterMatchmaking);
  $("rulesButton").addEventListener("click", showRules);
  $("creditsButton").addEventListener("click", showCredits);
  $("createRoomButton").addEventListener("click", startNewRoomModal);
  $("refreshRooms").addEventListener("click", () => { if (window.OnlineGame?.connected) window.OnlineGame.send("rooms.list"); });
  $("refreshRooms").addEventListener("click", () => { renderRoomList(); toast("사설방 목록을 새로고침했습니다."); });
  $("retryOnlineConnection").addEventListener("click", retryOnlineConnection);
  $("roomsWindowClose").addEventListener("click", () => showScreen("homeScreen"));
  $("lobbyWindowClose").addEventListener("click", leaveLobby);
  $("showRankingButton").addEventListener("click", showRankingWindow);
  $("roomList").addEventListener("click", (event) => { const button = event.target.closest("[data-join-room]"); if (!button) return; const seed = state.rooms.find((room) => room.id === button.dataset.joinRoom); if (seed) joinRoom(seed); });
  document.querySelectorAll("[data-go=home]").forEach((button) => button.addEventListener("click", () => showScreen("homeScreen")));
  $("leaveLobbyTop").addEventListener("click", leaveLobby);
  $("exitLobby").addEventListener("click", leaveLobby);
  $("disbandRoom").addEventListener("click", disbandRoom);
  $("transferHost").addEventListener("click", transferHost);
  $("addBotButton").addEventListener("click", addRandomBot);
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
  $("roomTopicSearch").addEventListener("input", (event) => {
    state.topicSearch = event.target.value;
    renderRoomTopicPicker(Boolean(state.room && state.room.hostId === state.userId));
  });
  $("roomTopicOptions").addEventListener("change", (event) => {
    const input = event.target.closest("[data-room-topic]");
    if (!input || !state.room || state.room.hostId !== state.userId) return;
    const selected = new Set(state.room.topicIds || []);
    if (input.checked) selected.add(input.dataset.roomTopic);
    else selected.delete(input.dataset.roomTopic);
    if (!selected.size) {
      input.checked = true;
      toast("게시글 주제는 하나 이상 선택해야 합니다.");
      return;
    }
    state.room.topicIds = [...selected];
    syncOnlineRoomSettings();
    renderRoomTopicPicker(true);
  });
  $("copyInvite").addEventListener("click", copyInvite);
  $("lobbyChatForm").addEventListener("submit", (event) => { event.preventDefault(); addLobbyChat($("lobbyChatInput").value); $("lobbyChatInput").value = ""; });
  $("profileButton").addEventListener("click", () => { const open = $("profileMenu").classList.toggle("hidden") === false; $("profileButton").setAttribute("aria-expanded", String(open)); });
  document.querySelectorAll(".provider-option").forEach((button) => button.addEventListener("click", () => showProviderInfo(button.dataset.provider)));
  $("openSkinShop").addEventListener("click", showSkinShop);
  $("phoneSkinShop").addEventListener("click", showSkinShop);
  $("saveNickname").addEventListener("click", () => setNickname($("profileNicknameInput").value));
  $("googleProfileConnect").addEventListener("click", connectGoogleProfile);
  $("openPhoneProfile")?.addEventListener("click", () => setPhoneView("profile"));
  $("openInvestigation").addEventListener("click", () => setPhoneView("investigation"));
  $("openVote").addEventListener("click", () => setPhoneView("vote"));
  $("openPlayers").addEventListener("click", () => setPhoneView("players"));
  $("openPaint").addEventListener("click", () => setPhoneView("paint"));
  $("openNotepad").addEventListener("click", () => setPhoneView("notepad"));
  $("openInvestigationFromInternet").addEventListener("click", () => setPhoneView("investigation"));
  $("openBlockedFromPlayers").addEventListener("click", () => setPhoneView("blocked"));
  $("gamePlayersAppList").addEventListener("click", (event) => {
    const profile = event.target.closest("[data-sns-profile]");
    if (profile) { state.snsProfileId = profile.dataset.snsProfile; setPhoneView("sns"); return; }
    const button = event.target.closest("[data-block-user]");
    if (button) blockPlayer(button.dataset.blockUser);
  });
  $("onlineMatchButton").addEventListener("focus", () => $("profileMenu").classList.add("hidden"));
  $("exitGameButton").addEventListener("click", exitGameToLobby);
  $("gameRoomLink").addEventListener("click", exitGameToLobby);
  $("openMessenger").addEventListener("click", () => setPhoneView("sns"));
  document.querySelectorAll("[data-phone-home]").forEach((button) => button.addEventListener("click", () => setPhoneView("home")));
  $("gameNotes").addEventListener("input", () => {
    storeWrite(notesStorageKey(), $("gameNotes").value);
    $("notesSaveState").textContent = "저장됨 · 내 기기에만 보관";
  });
  $("clearPaint").addEventListener("click", () => {
    const canvas = $("gamePaintCanvas");
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    savePaintCanvas();
  });
  setupPaintBoard();
  $("postForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = $("postInput").value.trim();
    if (!text) return;
    if (isOnlineRoom()) onlineGameAction("post.create", { text });
    $("postInput").value = "";
  });
  $("postFeed").addEventListener("click", (event) => {
    const profile = event.target.closest("[data-sns-profile]");
    if (profile) { state.snsProfileId = profile.dataset.snsProfile; state.openPostId = null; renderPostBoard(); return; }
    if (event.target.closest("[data-profile-back]")) { state.snsProfileId = null; renderPostBoard(); return; }
    const older = event.target.closest("[data-posts-older]");
    if (older) { state.openPostId = null; onlineGameAction("posts.older"); return; }
    const block = event.target.closest("[data-block-user]");
    if (block) { blockPlayer(block.dataset.blockUser); return; }
    const assassination = event.target.closest("[data-assassinate-target]");
    if (assassination && !assassination.disabled) {
      const target = findPlayer(assassination.dataset.assassinateTarget);
      if (confirm(`정말 ${target?.nickname || "이 플레이어"}님을 암살 대상으로 선택할까요?`)) onlineGameAction("mafia.assassinate", { targetId: assassination.dataset.assassinateTarget });
      return;
    }
  });
  $("gamePlayersAppList").addEventListener("click", (event) => {
    const assassination = event.target.closest("[data-assassinate-target]");
    if (!assassination || assassination.disabled) return;
    const target = findPlayer(assassination.dataset.assassinateTarget);
    if (confirm(`정말 ${target?.nickname || "이 플레이어"}님을 암살 대상으로 선택할까요?`)) onlineGameAction("mafia.assassinate", { targetId: assassination.dataset.assassinateTarget });
  });
  $("investigationForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (state.game?.phase !== "live" || !currentPlayer()?.alive || !(state.game.deaths || []).length) return;
    const question = $("investigationQuestion").value.trim();
    if (!question) return;
    if (isOnlineRoom()) onlineGameAction("investigate.ask", { question });
    $("investigationQuestion").value = "";
  });
  $("postIdentityCheck").addEventListener("submit", (event) => {
    if (event.target.id !== "identityCheckForm") return;
    event.preventDefault();
    if (state.game?.phase !== "live" || !currentPlayer()?.alive || currentPlayer()?.role !== "citizen") return;
    const postId = $("identityPostSelect")?.value;
    if (!postId) return;
    const button = event.target.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    onlineGameAction("investigate.check-post", { postId });
  });
  $("postIdentityCheck").addEventListener("change", (event) => {
    if (!event.target.matches("#identityPostSelect")) return;
    state.identityPostSelectionId = event.target.value;
    state.identityPostSelectionLabel = event.target.selectedOptions[0]?.textContent || "";
  });
  $("voteAppBody").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.matches("[data-vote-open]")) openVoteDraft();
    else if (button.matches("[data-vote-submit]")) submitVoteProposal();
    else if (button.matches("[data-vote-approve]")) approveVoteProposal();
    else if (button.matches("[data-vote-cancel]")) cancelVoteProposal();
    else if (button.matches("[data-vote-ballot]")) castVote(button.dataset.voteBallot);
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
    if (text) { state.voteChatDraft = ""; onlineGameAction("vote.chat", { text }); }
  });
  $("voteAppBody").addEventListener("input", (event) => {
    if (event.target.id === "voteChatInput") state.voteChatDraft = event.target.value;
  });
  $("blockList").addEventListener("click", (event) => { const button = event.target.closest("[data-unblock-user]"); if (button) blockPlayer(button.dataset.unblockUser); });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    playSfx("click");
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
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") $("modalBackdrop").classList.add("hidden"); });
}

function updateClock() {
  const now = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
  $("phoneClock").textContent = now;
  $("desktopClock").textContent = now;
  $("gameClock").textContent = now;
}

setupEvents();
updateProfileUI();
loadGoogleAuthState();
renderRanking();
renderRoomList();
initializeOnlinePlay();
updateClock();
setInterval(updateClock, 30_000);
