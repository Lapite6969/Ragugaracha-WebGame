"use strict";

const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const storeRead = (key, fallback) => { try { const value = localStorage.getItem(key); return value === null ? fallback : value; } catch { return fallback; } };
const storeWrite = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode: keep this session in memory */ } };
const makeId = (prefix = "id") => `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;
const BOT_CATALOG = window.BotEngine.catalog;
const MISSION_INTERVAL_SECONDS = 7 * 60;
const MISSION_WORD_POOL = ["우산", "붕어빵", "새벽", "영수증", "라디오", "정류장", "레몬", "택배", "운동화", "도서관", "열쇠", "장갑", "분식", "충전기", "달력", "자전거", "고양이", "비밀번호", "노을", "편의점", "이어폰", "버스", "커피", "사진", "계단", "우체국", "지도", "손전등", "빵집", "시계"];
const MISSION_LOCATIONS = [
  { id: "daily", type: "board", value: "daily", label: "일상 게시판" },
  { id: "game", type: "board", value: "game", label: "게임 게시판" },
  { id: "general", type: "chat", value: "general", label: "지금-이야기 채팅" },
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
const sfxPlayers = new Map();
let lastTypingSfxAt = 0;

const state = {
  userId: storeRead("blockout_user_id", makeId("guest")),
  nickname: storeRead("blockout_nickname", "게스트"),
  lastPostedNickname: "",
  screen: "homeScreen",
  room: null,
  game: null,
  newsItems: [],
  newsLastIndex: -1,
  newsInterval: null,
  currentBoard: "daily",
  postSearchQuery: "",
  currentChannel: "general",
  postCooldownUntil: 0,
  googleClientId: "",
  googleProfile: null,
  googleInitialized: false,
  googleConfigLoaded: false,
  googleConfigReady: false,
  googleRenderTimer: null,
  pendingPostPhoto: null,
  pendingVotePhoto: null,
  photoMode: "post",
  photoUrlToRevoke: null,
  toastTimer: null,
  rooms: [
    { id: "B-0714", name: "막차 뒤 우리들", host: "연두모자", botIds: ["bot-mint", "bot-offset", "bot-nightowl"] },
    { id: "B-0926", name: "천천히 추리하는 방", host: "조용한점", botIds: ["bot-listener", "bot-lens"] },
    { id: "B-1203", name: "글 먼저 보고 시작", host: "오후한시", botIds: ["bot-blue", "bot-mint", "bot-lens", "bot-offset"] },
  ],
};
storeWrite("blockout_user_id", state.userId);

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

function makeUniqueMission(game, owner, kind, cycle) {
  const targets = game.players.filter((player) => player.id !== owner.id);
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const missionType = Math.random() < .5 ? "sayWord" : "induceWord";
    const words = shuffle(MISSION_WORD_POOL).slice(0, 3);
    const mission = {
      id: makeId("mission"),
      ownerId: owner.id,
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
  for (let first = 0; first < MISSION_WORD_POOL.length - 2; first += 1) {
    for (let second = first + 1; second < MISSION_WORD_POOL.length - 1; second += 1) {
      for (let third = second + 1; third < MISSION_WORD_POOL.length; third += 1) {
        const words = [MISSION_WORD_POOL[first], MISSION_WORD_POOL[second], MISSION_WORD_POOL[third]];
        for (const location of shuffle(MISSION_LOCATIONS)) {
          const mission = { id: makeId("mission"), ownerId: owner.id, targetId: null, location, words: shuffle(words), word: null, selectedAt: 0, completed: false, status: "active", cycle, kind, missionType: "sayWord", promptCount: 0 };
          const signature = missionSignature(mission);
          if (!game.missionSignatures.has(signature)) { game.missionSignatures.add(signature); return mission; }
        }
        for (const target of shuffle(targets)) {
          const mission = { id: makeId("mission"), ownerId: owner.id, targetId: target.id, location: null, words: shuffle(words), word: null, selectedAt: 0, completed: false, status: "active", cycle, kind, missionType: "induceWord", promptCount: 0 };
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
  const mafia = game.players.find((player) => player.id === game.mafiaId);
  while (activeMafiaMissions(game).length < 1 && game.mafiaCompletedCount < game.mafiaMissionTarget) {
    game.mafiaMissions.push(makeUniqueMission(game, mafia, "mafia", game.missionCycle));
  }
}

function issueMissionCycle(game) {
  if (!game || game.ended) return;
  game.missionCycle += 1;
  const citizens = game.players.filter((player) => player.id !== game.mafiaId);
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

function toast(message) {
  const element = $("toast");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove("visible"), 2400);
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((screen) => screen.classList.toggle("hidden", screen.id !== id));
  state.screen = id;
  document.body.classList.toggle("game-immersive", id === "gameScreen");
  document.body.classList.toggle("home-active", id === "homeScreen");
  if (id !== "gameScreen") document.body.classList.remove("game-starting");
  $("profileMenu").classList.add("hidden");
  $("profileButton").setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: id === "gameScreen" ? "auto" : "smooth" });
}

function openModal({ title, body, kicker = "라꾸까라차 / 안내", confirmText = "확인", cancelText = "취소", hideCancel = false, onConfirm = null, onCancel = null }) {
  $("modalTitle").textContent = title;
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
  $("modalBackdrop").onclick = (event) => { if (event.target === $("modalBackdrop")) finish(false); };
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
  if (!$("postNickname").value) $("postNickname").value = userNickname();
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

function showNewsItem(linkId, timeId, avoidLast = true) {
  const link = $(linkId);
  if (!link || !state.newsItems.length) return;
  let index = Math.floor(Math.random() * state.newsItems.length);
  if (avoidLast && state.newsItems.length > 1 && index === state.newsLastIndex) index = (index + 1) % state.newsItems.length;
  state.newsLastIndex = index;
  const item = state.newsItems[index];
  link.textContent = item.title;
  link.href = item.link;
  if ($(timeId)) $(timeId).textContent = item.published ? new Date(item.published).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }) : "LATEST";
}

async function loadGameMecaNews() {
  try {
    const response = await fetch("/api/news", { cache: "no-store" });
    if (!response.ok) throw new Error("news unavailable");
    const data = await response.json();
    state.newsItems = Array.isArray(data.items) ? data.items.filter((item) => typeof item.title === "string" && /^https:\/\/www\.gamemeca\.com\//.test(item.link)) : [];
    if (state.newsItems.length) showNewsItem("boardNewsHeadline", "boardNewsTime", false);
    else {
      $("boardNewsHeadline").textContent = "게임메카에서 새 소식을 찾지 못했습니다.";
      $("boardNewsTime").textContent = "뉴스 없음";
    }
  } catch {
    const headline = $("boardNewsHeadline");
    const time = $("boardNewsTime");
    if (headline) headline.textContent = "게임 뉴스를 불러오지 못했습니다. 로컬 서버 연결을 확인해 주세요.";
    if (time) time.textContent = "연결 대기";
  }
}

function rotateNews() {
  showNewsItem("boardNewsHeadline", "boardNewsTime", true);
}

function renderRanking() {
  const stored = (() => { try { return JSON.parse(storeRead("blockout_scores", "{}")); } catch { return {}; } })();
  const base = [
    { id: "rank-a", nickname: "연두모자", score: 1280 },
    { id: "rank-b", nickname: "새벽산책", score: 1160 },
    { id: "rank-c", nickname: "조용한점", score: 940 },
    { id: "rank-d", nickname: "유리창너머", score: 820 },
  ];
  const ownScore = Number(stored[state.userId] || 0);
  if (ownScore > 0) base.push({ id: state.userId, nickname: userNickname(), score: ownScore });
  base.sort((a, b) => b.score - a.score);
  $("rankingList").innerHTML = base.slice(0, 5).map((item, index) => `<div class="rank-row"><span class="rank-no">${String(index + 1).padStart(2, "0")}</span><span class="rank-avatar">${esc(avatarLetter(item.nickname))}</span><span class="rank-name">${esc(item.nickname)}${item.id === state.userId ? " · 나" : ""}</span><span class="rank-score">${item.score.toLocaleString()} P</span></div>`).join("");
}

function renderRoomList() {
  $("roomList").innerHTML = state.rooms.map((room, index) => {
    const count = room.botIds.length + 1;
    return `<article class="room-row"><div class="room-row-info"><b>${esc(room.name)}</b><span>방장 ${esc(room.host)} · ${count} / 7명 · 코드 ${esc(room.id)}</span><div class="room-row-tags"><i>${index === 0 ? "대화 중" : index === 1 ? "초보 환영" : "자유 토론"}</i><i>봇 ${room.botIds.length}</i></div></div><button class="secondary-button compact-button" data-join-room="${esc(room.id)}" ${count >= 7 ? "disabled" : ""}>참가</button></article>`;
  }).join("");
}

function createMemberFromBot(profile) {
  return { id: profile.id, nickname: profile.nickname, isBot: true, style: profile.style, avatar: avatarLetter(profile.nickname), blocks: new Set(), nextPostAt: 0, profile };
}

function createUserMember() {
  return { id: state.userId, nickname: userNickname(), isBot: false, style: "플레이어", avatar: avatarLetter(userNickname()), avatarUrl: state.googleProfile?.picture || null, blocks: new Set() };
}

function joinRoom(seed) {
  const members = [createUserMember(), ...seed.botIds.map(getBotProfile).filter(Boolean).map(createMemberFromBot)];
  state.room = { id: seed.id, name: seed.name, durationMinutes: seed.durationMinutes || 20, mafiaMissionCount: seed.mafiaMissionCount || 2, mafiaRerollLimit: seed.mafiaRerollLimit || 1, hostId: state.userId, members, chat: [] };
  members.slice(1, 3).forEach((member, index) => state.room.chat.push({ nickname: member.nickname, text: index ? "봇이랑 먼저 한 판 해도 괜찮겠네요." : "어서 와요. 자리는 있어요!", at: Date.now() }));
  audit("room.join", state.room.id);
  renderLobby();
  showScreen("lobbyScreen");
}

function newRoom(name) {
  const cleanName = String(name || "").trim().replace(/[\r\n\t]/g, " ").slice(0, 28) || "새로운 사설방";
  const id = `B-${Math.floor(1000 + Math.random() * 8999)}`;
  state.room = { id, name: cleanName, durationMinutes: 20, mafiaMissionCount: 2, mafiaRerollLimit: 1, hostId: state.userId, members: [createUserMember()], chat: [{ nickname: "진행 기록", text: "사설방이 열렸습니다. 봇을 추가하거나 초대 링크를 공유하세요.", at: Date.now(), system: true }] };
  audit("room.create", id);
  showScreen("lobbyScreen");
  renderLobby();
  toast("사설방을 만들었습니다.");
}

function renderLobby() {
  if (!state.room) return;
  const room = state.room;
  const isHost = room.hostId === state.userId;
  $("roomCodeLabel").textContent = room.id;
  $("lobbyRoomName").textContent = room.name;
  $("lobbyHostName").textContent = room.members.find((member) => member.id === room.hostId)?.nickname || "참가자";
  $("lobbyPlayerCount").textContent = String(room.members.length);
  const durationMinutes = Math.min(60, Math.max(10, Number(room.durationMinutes) || 20));
  room.durationMinutes = durationMinutes;
  $("lobbyDurationDisplay").textContent = durationLabel(durationMinutes);
  $("gameDurationRange").value = String(durationMinutes);
  $("gameDurationRange").disabled = !isHost;
  $("gameDurationOutput").textContent = durationLabel(durationMinutes);
  room.mafiaMissionCount = Math.min(10, Math.max(1, Number(room.mafiaMissionCount) || 2));
  room.mafiaRerollLimit = Math.min(5, Math.max(1, Number(room.mafiaRerollLimit) || 1));
  $("mafiaMissionCountRange").value = String(room.mafiaMissionCount);
  $("mafiaMissionCountRange").disabled = !isHost;
  $("mafiaMissionCountOutput").textContent = room.mafiaMissionCount + "개";
  $("mafiaRerollRange").value = String(room.mafiaRerollLimit);
  $("mafiaRerollRange").disabled = !isHost;
  $("mafiaRerollOutput").textContent = room.mafiaRerollLimit + "개";
  $("lobbyPlayerList").innerHTML = room.members.map((member) => `<div class="lobby-player-row">${avatarMarkup(member.nickname, member.avatarUrl, "avatar-block")}<span class="lobby-person"><b>${esc(member.nickname)}${member.id === state.userId ? " · 나" : ""}</b><small>${member.isBot ? `준비된 봇 · ${esc(member.style)}` : "온라인 플레이어"}</small></span>${member.id === room.hostId ? "<i class=\"host-chip\">HOST</i>" : ""}${member.isBot ? "<i class=\"bot-chip\">BOT</i>" : ""}</div>`).join("");
  const options = room.members.filter((member) => member.id !== state.userId).map((member) => `<option value="${esc(member.id)}">${esc(member.nickname)}</option>`).join("");
  $("hostSelect").innerHTML = options || "<option value=\"\">위임할 참가자 없음</option>";
  $("hostSelect").disabled = !isHost || !options;
  $("transferHost").disabled = !isHost || !options;
  $("disbandRoom").classList.toggle("hidden", !isHost);
  $("addBotButton").disabled = !isHost || room.members.length >= 7 || BOT_CATALOG.every((bot) => room.members.some((member) => member.id === bot.id));
  $("startMatchButton").disabled = !isHost || room.members.length < 2;
  $("startMatchButton").textContent = isHost ? "게임 시작 →" : "방장 시작 대기";
  $("lobbyChatFeed").innerHTML = room.chat.slice(-45).map((message) => `<div class="lobby-chat-message"><b>${esc(message.nickname)}</b><small>${new Date(message.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</small><p>${esc(message.text)}</p></div>`).join("");
  $("lobbyChatFeed").scrollTop = $("lobbyChatFeed").scrollHeight;
}

function availableBots() {
  const used = new Set(state.room?.members.filter((member) => member.isBot).map((member) => member.id));
  return BOT_CATALOG.filter((bot) => !used.has(bot.id));
}

function addRandomBot() {
  if (!state.room || state.room.hostId !== state.userId) { toast("봇은 방장만 추가할 수 있어요."); return; }
  const available = availableBots();
  if (!available.length || state.room.members.length >= 7) { toast("추가할 수 있는 봇이 없거나 방이 가득 찼어요."); return; }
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
  openModal({ title: "방장 위임", body: `<p><strong>${esc(member.nickname)}</strong>에게 방장 권한을 넘길까요?</p><p>다시 방장 권한을 받으려면 새 방장이 위임해야 합니다.</p>`, confirmText: "위임", onConfirm: () => { state.room.hostId = member.id; audit("room.host_transfer"); renderLobby(); toast(`${member.nickname}님에게 방장을 위임했습니다.`); } });
}

function disbandRoom() {
  if (!state.room || state.room.hostId !== state.userId) return;
  openModal({ title: "사설방 해산", body: "이 방을 닫고 모든 참가자를 목록으로 돌려보낼까요?", confirmText: "방 해산", onConfirm: () => { audit("room.disband"); state.room = null; showScreen("roomsScreen"); renderRoomList(); } });
}

function leaveLobby() {
  if (!state.room) { showScreen("roomsScreen"); return; }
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
  if (!state.room || state.room.hostId !== state.userId) { toast("방장만 게임을 시작할 수 있어요."); return; }
  const pool = availableBots();
  while (state.room.members.length < 7 && pool.length) {
    const index = Math.floor(Math.random() * pool.length);
    state.room.members.push(createMemberFromBot(pool.splice(index, 1)[0]));
  }
  if (state.room.members.length < 3) { toast("게임을 시작하려면 참가자가 3명 이상이어야 해요."); return; }
  const players = state.room.members.map((member) => ({ ...member, blocks: new Set(), role: "citizen", score: 0, nextActionAt: Date.now() + (member.profile?.pace || 18) * 1000, nextRoomAt: Date.now() + (75 + Math.random() * 120) * 1000, lastActionAt: 0, lastSpeechAt: 0, stress: 0, pressureFromId: null }));
  const mafia = players[Math.floor(Math.random() * players.length)];
  mafia.role = "mafia";
  const now = Date.now();
  const durationSeconds = Math.min(60, Math.max(10, Number(state.room.durationMinutes) || 20)) * 60;
  state.game = {
    players,
    mafiaId: mafia.id,
    mafiaMissions: [],
    mafiaMissionTarget: Math.min(10, Math.max(1, Number(state.room.mafiaMissionCount) || 2)),
    mafiaCompletedCount: 0,
    mafiaRerollLimit: Math.min(5, Math.max(1, Number(state.room.mafiaRerollLimit) || 1)),
    mafiaRerollsUsed: 0,
    missionSignatures: new Set(),
    citizenMissions: new Map(players.filter((player) => player.id !== mafia.id).map((player) => [player.id, []])),
    revealedMafiaMissions: new Map(players.filter((player) => player.id !== mafia.id).map((player) => [player.id, new Set()])),
    chatRooms: [],
    missionCycle: 0,
    nextMissionAt: now + MISSION_INTERVAL_SECONDS * 1000,
    voteState: { attemptsUsed: 0, status: "idle", draft: null, ballots: new Map(), approvals: new Set(), seconds: 0, lastResult: null },
    startedAt: now,
    duration: durationSeconds,
    seconds: durationSeconds,
    ended: false,
    outcome: null,
    blocksByPlayer: new Map(players.map((player) => [player.id, player.blocks])),
    suspicion: new Map(players.map((player) => [player.id, .2 + Math.random() * .3])),
    posts: [],
    messages: [],
    timerId: null,
    botTimerId: null,
    lastTextSignals: [],
    currentApp: "home",
  };
  state.postCooldownUntil = 0;
  state.pendingPostPhoto = null;
  state.pendingVotePhoto = null;
  state.currentBoard = "daily";
  state.postSearchQuery = "";
  $("boardSearchInput").value = "";
  state.currentChannel = "general";
  ensureActiveMafiaMissionSlots(state.game);
  issueMissionCycle(state.game);
  state.game.posts = [
    { id: makeId("post"), authorId: players.find((player) => player.id !== state.userId)?.id, nickname: players.find((player) => player.id !== state.userId)?.nickname || "민트우유", board: "daily", text: "막차 시간대에 역 앞이 조용했는지 기억나는 사람 있나요? 직접 본 건지 들은 건지도 같이 적어주세요.", at: now - 110_000, comments: [{ authorId: players.find((player) => player.id !== state.userId)?.id, nickname: players.find((player) => player.id !== state.userId)?.nickname || "민트우유", text: "시간은 사람마다 다르게 기억할 수 있어요." }] },
    { id: makeId("post"), authorId: players.find((player) => player.id !== state.userId)?.id, nickname: players.find((player) => player.id !== state.userId)?.nickname || "오프셋", board: "game", text: "게시글이 올라온 시각과 사진을 찍은 시각이 같다는 뜻은 아니겠죠. 각자 확인한 범위를 구분해 봅시다.", at: now - 68_000, comments: [] },
  ];
  state.game.messages = [
    { id: makeId("msg"), authorId: players.find((player) => player.id !== state.userId)?.id, nickname: players.find((player) => player.id !== state.userId)?.nickname || "새벽둘", text: "아까 게시글 본 사람? 설명만으로 어디인지 단정하긴 어렵더라.", channel: "general", at: now - 58_000 },
    { id: makeId("msg"), authorId: players.find((player) => player.id !== state.userId)?.id, nickname: players.find((player) => player.id !== state.userId)?.nickname || "렌즈빼고", text: "누가 직접 본 얘기고 누가 전해 들은 말인지 나눠 봐요.", channel: "general", at: now - 39_000 },
  ];
  players.forEach((player) => { if (player.isBot) player.nextActionAt = now + (player.profile.pace + Math.floor(Math.random() * 11)) * 1000; });
  audit("game.start");
  document.body.classList.add("game-starting");
  showScreen("gameScreen");
  setPhoneView("home");
  renderGame();
  showGameCutin("start", "개인 미션이 배정되었습니다", () => {
    document.body.classList.remove("game-starting");
    startGameTimer();
    state.game.botTimerId = setInterval(botTickWithMissionsAndVotes, 5_500);
    if (!state.newsInterval) state.newsInterval = setInterval(rotateNews, 60_000);
  });
}

function showGameCutin(kind, detail, after, resultSound = "win") {
  const ending = kind === "end";
  const overlay = $("gameCutin");
  $("cutinEyebrow").textContent = ending ? "LOCAL NET / SESSION CLOSED" : "LOCAL NET / ALERT";
  $("cutinTitle").textContent = ending ? "한 판이 끝났다!" : "새로운 인물이 나타났다!";
  $("cutinSubtitle").textContent = detail;
  overlay.classList.remove("hidden", "cutin-start", "cutin-end");
  void overlay.offsetWidth;
  overlay.classList.add(ending ? "cutin-end" : "cutin-start");
  playSfx(ending ? resultSound : "start");
  const delay = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 450 : 1700;
  setTimeout(() => {
    overlay.classList.add("hidden");
    overlay.classList.remove("cutin-start", "cutin-end");
    after?.();
  }, delay);
}

function setPhoneView(view) {
  const views = { home: "phoneHome", community: "communityApp", chat: "chatApp", blocked: "blockedApp", profile: "phoneProfileApp", mission: "missionApp", vote: "voteApp" };
  Object.entries(views).forEach(([key, id]) => $(id).classList.toggle("hidden", key !== view));
  if (state.game) state.game.currentApp = view;
  $("phoneAppName").textContent = view === "home" ? "홈" : view === "community" ? "게시판" : view === "chat" ? "채팅" : view === "blocked" ? "차단" : view === "mission" ? "미션" : view === "vote" ? "투표" : "프로필";
  if (view === "community") renderPosts();
  if (view === "chat") renderMessages();
  if (view === "blocked") renderBlockList();
  if (view === "profile") updateProfileUI();
  if (view === "mission") renderMissionApp();
  if (view === "vote") renderVoteApp();
}

function missionTypeDescription(mission) {
  return mission.missionType === "sayWord"
    ? "지정 장소 " + (mission.location?.label || "장소") + "에서 선택 단어를 직접 이야기하세요."
    : "<strong>" + esc(findPlayer(mission.targetId)?.nickname || "지정 대상") + "</strong>에게 선택 단어를 어느 채팅방에서든 이야기하게 하세요.";
}

function renderMissionCard(mission, index, ownerName, isMafia = false) {
  const completed = mission.status === "completed";
  const rerolled = mission.status === "rerolled";
  const words = mission.words.map((word) => {
    const selected = mission.word === word;
    return '<button type="button" class="mission-word-button ' + (selected ? "selected" : "") + '" data-mission-id="' + esc(mission.id) + '" data-mission-word="' + esc(word) + '" aria-pressed="' + selected + '"' + (mission.status !== "active" || mission.word || state.game.ended ? " disabled" : "") + '>' + esc(word) + '</button>';
  }).join("");
  const status = completed ? "✓ 완료" : rerolled ? "교체됨" : mission.word ? "진행 중" : "단어 선택";
  const reroll = isMafia && mission.status === "active" && state.game.mafiaRerollsUsed < state.game.mafiaRerollLimit
    ? '<button type="button" class="mission-reroll-button" data-reroll-mission="' + esc(mission.id) + '">리롤권 사용</button>'
    : "";
  return '<article class="mafia-mission-card ' + (completed ? "mission-card-done" : "") + (rerolled ? " mission-card-rerolled" : "") + '"><div class="mafia-mission-head"><b>' + ownerName + ' 미션 ' + (index + 1) + '</b><span class="mission-status ' + (completed ? "mission-done" : "") + '">' + status + '</span></div><p>' + missionTypeDescription(mission) + (mission.missionType === "induceWord" ? " · 대상 " + esc(findPlayer(mission.targetId)?.nickname || "참가자") : "") + '</p><div class="mission-word-choices" aria-label="미션 단어 선택">' + words + '</div><div class="mission-checks"><span class="' + (mission.word ? "checked" : "") + '">' + (mission.word ? "✓" : "①") + ' 세 단어 중 하나 선택</span><span class="' + (completed ? "checked" : "") + '">' + (completed ? "✓ 임무 완료" : mission.missionType === "sayWord" ? "② 지정 장소에서 직접 언급" : "② 대상 참가자가 어디서든 언급") + '</span></div>' + reroll + '</article>';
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
    const missions = game.mafiaMissions;
    const activeCount = activeMafiaMissions(game).length;
    $("missionObjective").textContent = "미션 완료 " + game.mafiaCompletedCount + " / " + game.mafiaMissionTarget + " · 활성 미션 " + activeCount + "개 · 리롤권 " + (game.mafiaRerollLimit - game.mafiaRerollsUsed) + " / " + game.mafiaRerollLimit;
    $("mafiaMissionList").innerHTML = missions.map((mission, index) => renderMissionCard(mission, index, "마피아", true)).join("");
    return;
  }
  const missions = game.citizenMissions.get(me.id) || [];
  const completed = missions.filter((mission) => mission.status === "completed").length;
  $("missionObjective").textContent = "시민 미션 " + completed + " / " + missions.length + "개 완료 · 다음 배정은 게임 7분 주기";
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
  const me = currentPlayer();
  const mission = allWordMissions(state.game).find((item) => item.id === missionId);
  if (state.game.ended || !mission || mission.ownerId !== me?.id || mission.word || !mission.words.includes(word)) return;
  mission.word = word;
  mission.selectedAt = Date.now();
  renderMissionApp();
  toast(`미션 단어를 선택했습니다: ${word}`);
}

function voteThreshold() {
  return Math.ceil((state.game?.players.length || 0) * 0.4);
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
    const candidates = game.players.map((player) => '<label class="vote-nominee-option"><input type="checkbox" name="voteNominee" value="' + esc(player.id) + '"' + (vote.draft.nominees.includes(player.id) ? " checked" : "") + ' /><span>' + esc(player.nickname) + (player.id === me.id ? " · 나" : "") + '</span></label>').join("");
    body.innerHTML = '<div class="vote-intro"><b>투표 개시 제안</b><p>지목할 사람을 원하는 만큼 고르고, 알리바이 자료를 첨부해 주세요. 제안자도 참가 인원 40% 승인 기준에 포함됩니다.</p></div><div class="vote-nominee-list">' + candidates + '</div><label class="vote-evidence-label" for="voteEvidenceText">알리바이 설명</label><textarea id="voteEvidenceText" maxlength="300" placeholder="시간과 장소 등 확인할 내용을 적어 주세요.">' + esc(vote.draft.evidenceText || "") + '</textarea><div class="vote-evidence-actions"><button type="button" class="vote-secondary-button" id="votePhotoButton">사진 첨부</button><span id="votePhotoName">' + (state.pendingVotePhoto ? "사진 첨부됨" : "선택 안 함") + '</span></div>' + (state.pendingVotePhoto ? '<img class="vote-evidence-image" src="' + esc(state.pendingVotePhoto) + '" alt="투표 알리바이 첨부 사진" />' : "") + '<button type="button" class="vote-primary-button" data-vote-submit>투표 개시 제안</button><button type="button" class="vote-secondary-button vote-cancel-button" data-vote-cancel>취소</button>';
    return;
  }
  if (vote.status === "proposal") {
    const nominees = vote.draft.nominees.map((id) => findPlayer(id)?.nickname || "참가자").join(" · ");
    const photo = vote.draft.imageUrl ? '<img class="vote-evidence-image" src="' + esc(vote.draft.imageUrl) + '" alt="투표 알리바이 첨부 사진" />' : "";
    body.innerHTML = '<div class="vote-intro"><b>투표 제안 승인 대기</b><p>승인 ' + vote.approvals.size + ' / ' + voteThreshold() + '명 · 참가 인원의 40%에 도달하면 시작합니다.</p></div><div class="vote-evidence-card"><b>지목 대상</b><p>' + esc(nominees) + '</p><b>알리바이</b><p>' + esc(vote.draft.evidenceText || "첨부된 설명이 없습니다.") + '</p>' + photo + '</div>' + (vote.approvals.has(me.id) ? '<div class="vote-approved-note">내 승인이 반영되었습니다.</div>' : '<button type="button" class="vote-primary-button" data-vote-approve>제안에 동의</button>') + (vote.draft.proposerId === me.id ? '<button type="button" class="vote-secondary-button vote-cancel-button" data-vote-cancel>제안 취소</button>' : "");
    return;
  }
  if (vote.status === "active") {
    const nominees = vote.draft.nominees.map((id) => {
      const player = findPlayer(id);
      const tally = [...vote.ballots.values()].filter((ballot) => ballot === id).length;
      const voted = vote.ballots.get(me.id);
      return '<button type="button" class="vote-candidate-button ' + (voted === id ? "selected" : "") + '" data-vote-ballot="' + esc(id) + '"' + (voted || game.ended ? " disabled" : "") + '><span>' + esc(player?.nickname || "참가자") + '</span><b>' + tally + '표</b></button>';
    }).join("");
    const photo = vote.draft.imageUrl ? '<img class="vote-evidence-image" src="' + esc(vote.draft.imageUrl) + '" alt="투표 알리바이 첨부 사진" />' : "";
    body.innerHTML = '<div class="vote-intro vote-active-intro"><b>투표 진행 중</b><p>남은 시간 ' + formatTimer(vote.seconds) + ' · ' + vote.ballots.size + ' / ' + game.players.length + '명 투표</p></div><div class="vote-evidence-card"><b>지목 대상</b><p>' + esc(vote.draft.nominees.map((id) => findPlayer(id)?.nickname || "참가자").join(" · ")) + '</p>' + (vote.draft.evidenceText ? '<p>' + esc(vote.draft.evidenceText) + '</p>' : "") + photo + '</div><div class="vote-candidate-list">' + nominees + '</div>' + (vote.ballots.has(me.id) ? '<div class="vote-approved-note">내 투표가 접수되었습니다.</div>' : '<small class="vote-hint">한 명을 선택하면 투표가 접수됩니다.</small>');
    return;
  }
  const retry = vote.attemptsUsed < 2;
  const result = vote.lastResult ? '<div class="vote-result-note">' + esc(vote.lastResult) + '</div>' : "";
  body.innerHTML = '<div class="vote-intro"><b>한 게임 최대 1회 · 무효 시 1회 재시도</b><p>투표 개시 제안은 참가 인원의 40%가 승인하면 2분간 진행됩니다. 다수결로 후보를 결정합니다.</p></div>' + result + (retry ? '<button type="button" class="vote-primary-button" data-vote-open>투표 개시</button>' : '<div class="vote-empty-card"><b>투표 기회를 모두 사용했습니다</b><p>이번 게임에서는 추가 투표를 열 수 없습니다.</p></div>');
}

function openVoteDraft() {
  const vote = state.game?.voteState;
  if (!vote || state.game.ended || vote.status !== "idle" || vote.attemptsUsed >= 2) return;
  if (vote.draft?.imageUrl) URL.revokeObjectURL(vote.draft.imageUrl);
  state.pendingVotePhoto = null;
  vote.status = "draft";
  vote.draft = { proposerId: state.userId, nominees: [], evidenceText: "", imageUrl: null };
  renderVoteApp();
}

function submitVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || vote.status !== "draft" || state.game.ended) return;
  const nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value);
  if (!nominees.length) { toast("지목할 사람을 한 명 이상 선택해 주세요."); return; }
  vote.draft.nominees = nominees;
  vote.draft.evidenceText = $("voteEvidenceText").value.trim().slice(0, 300);
  vote.draft.imageUrl = state.pendingVotePhoto;
  vote.approvals = new Set([state.userId]);
  vote.status = "proposal";
  state.pendingVotePhoto = null;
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
  vote.approvals.add(state.userId);
  if (vote.approvals.size >= voteThreshold()) beginActiveVote();
  else renderVoteApp();
}

function cancelVoteProposal() {
  const vote = state.game?.voteState;
  if (!vote || !["draft", "proposal"].includes(vote.status)) return;
  if (state.pendingVotePhoto) URL.revokeObjectURL(state.pendingVotePhoto);
  if (vote.draft?.imageUrl) URL.revokeObjectURL(vote.draft.imageUrl);
  state.pendingVotePhoto = null;
  vote.status = "idle";
  vote.draft = null;
  vote.approvals.clear();
  renderVoteApp();
}

function castVote(playerId) {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || game.ended || vote.status !== "active" || vote.ballots.has(state.userId) || !vote.draft.nominees.includes(playerId)) return;
  vote.ballots.set(state.userId, playerId);
  renderVoteApp();
  if (vote.ballots.size >= game.players.length) resolveActiveVote();
}

function resolveActiveVote() {
  const game = state.game;
  const vote = game?.voteState;
  if (!vote || vote.status !== "active") return;
  const counts = new Map(vote.draft.nominees.map((id) => [id, 0]));
  vote.ballots.forEach((candidateId) => counts.set(candidateId, (counts.get(candidateId) || 0) + 1));
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const selected = sorted[0];
  const tied = selected && sorted[1] && selected[1] === sorted[1][1];
  if (!selected || selected[1] === 0 || tied) {
    const reason = !selected || selected[1] === 0 ? "투표가 무효 처리되었습니다. 선출된 사람이 없습니다." : "투표가 무효 처리되었습니다. 동률로 선출되지 않았습니다.";
    vote.status = "idle";
    vote.lastResult = reason + (vote.attemptsUsed < 2 ? " 한 번 더 투표할 수 있습니다." : " 재시도 기회를 모두 사용했습니다.");
    game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
    renderMessages();
    renderVoteApp();
    return;
  }
  const elected = findPlayer(selected[0]);
  const citizenWin = elected?.role === "mafia";
  vote.status = "resolved";
  vote.lastResult = (elected?.nickname || "참가자") + "님이 " + selected[1] + "표로 선출되었습니다.";
  game.messages.push({ id: makeId("msg"), authorId: "system", nickname: "SYSTEM", text: vote.lastResult, channel: "general", at: Date.now(), likes: new Set(), voteResult: true });
  renderMessages();
  if (citizenWin) endGame("citizen", "투표에서 마피아를 찾아냈습니다.");
  else endGame("mafia", "투표에서 마피아를 찾아내지 못했습니다.");
}

function missionLocationMatches(mission, location) {
  return mission.location.type === location.type && mission.location.value === location.value;
}

function findMissionItem(itemId, kind) {
  if (!state.game) return null;
  return kind === "post"
    ? state.game.posts.find((post) => post.id === itemId)
    : state.game.messages.find((message) => message.id === itemId);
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
  const normalizedText = normalizeMissionWord(text);
  const completedNow = [];
  for (const mission of allWordMissions(state.game)) {
    if (!mission.word || !normalizedText.includes(normalizeMissionWord(mission.word))) continue;
    const completed = mission.missionType === "sayWord"
      ? authorId === mission.ownerId && missionLocationMatches(mission, location)
      : authorId === mission.targetId;
    if (!completed) continue;
    mission.completed = true;
    mission.status = "completed";
    mission.completedAt = Date.now();
    completedNow.push(mission);
    if (mission.kind === "mafia") state.game.mafiaCompletedCount += 1;
  }
  if (!completedNow.length) return;
  ensureActiveMafiaMissionSlots(state.game);
  renderMissionApp();
  const citizenCompletions = completedNow.filter((mission) => mission.kind === "citizen");
  const reveals = new Map(citizenCompletions.map((mission) => [mission.ownerId, revealRandomMafiaMissionFor(mission.ownerId)]));
  const revealForUser = reveals.get(state.userId) || null;
  if (revealForUser) renderMissionApp();
  const userMission = completedNow.find((mission) => mission.ownerId === state.userId);
  if (userMission && (userMission.kind !== "mafia" || state.game.mafiaCompletedCount < state.game.mafiaMissionTarget)) {
    showMissionCompletionPopup(userMission, userMission.kind === "citizen" ? revealForUser : null);
  }
  if (state.game.mafiaCompletedCount >= state.game.mafiaMissionTarget) {
    endGame("mafia", "마피아가 방장이 설정한 미션 목표를 모두 완료했습니다.");
  }
}

function rerollMafiaMission(missionId) {
  const game = state.game;
  const me = currentPlayer();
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
  if (!state.game || state.game.ended) return;
  const item = findMissionItem(itemId, kind);
  if (!item || item.authorId === playerId) return;
  item.likes ||= new Set();
  if (item.likes.has(playerId)) item.likes.delete(playerId); else item.likes.add(playerId);
  if (kind === "post") renderPosts(); else renderMessages();
}

function renderGame() {
  if (!state.game) return;
  const game = state.game;
  const me = currentPlayer();
  if (!me) return;
  const mafia = me.role === "mafia";
  $("gameRoomCode").textContent = state.room?.id || "B-0000";
  $("gamePhase").textContent = game.ended ? "CLOSED" : "DISCUSSION";
  const suspects = [...game.suspicion.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => findPlayer(id)?.nickname).filter(Boolean);
  $("textAnalysis").textContent = game.lastTextSignals.length ? `텍스트 감식: ${game.lastTextSignals.join(" · ")}` : `대화 신호: ${suspects.length ? suspects.join(" · ") : "아직 단서 없음"}`;
  $("gameTimer").textContent = formatTimer(game.seconds);
  $("gameFooterMessage").textContent = game.ended ? "게임 종료" : `토론 종료까지 ${Math.ceil(game.seconds / 60)}분`;
  renderPosts();
  renderMessages();
  renderBlockList();
  renderMissionApp();
  renderVoteApp();
  updatePostCooldown();
  $("phoneBlockedCount").textContent = `${me.blocks.size}명 차단`;
}

function formatTimer(seconds) { return `${String(Math.max(0, Math.floor(seconds / 60))).padStart(2, "0")}:${String(Math.max(0, seconds % 60)).padStart(2, "0")}`; }
function startGameTimer() {
  clearInterval(state.game.timerId);
  state.game.timerId = setInterval(() => {
    if (!state.game || state.game.ended) return;
    state.game.seconds = Math.max(0, state.game.seconds - 1);
    const now = Date.now();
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
      if (vote.seconds <= 0) resolveActiveVote();
    }
    $("gameTimer").textContent = formatTimer(state.game.seconds);
    $("gameFooterMessage").textContent = `토론 종료까지 ${Math.ceil(state.game.seconds / 60)}분`;
    updatePostCooldown();
    if (state.game.seconds <= 0) endGame("citizen", "제한 시간이 끝날 때까지 마피아가 모든 비공개 미션을 완료하지 못했습니다.");
  }, 1000);
}

function updatePostCooldown() {
  if (!state.game) return;
  const remaining = Math.max(0, state.postCooldownUntil - Date.now());
  const submit = $("postSubmit");
  if (!submit) return;
  submit.disabled = remaining > 0 || state.game.ended;
  $("postCooldown").textContent = remaining > 0 ? `다음 글 ${Math.ceil(remaining / 1000)}초` : "1분에 1개";
}

function postCard(post) {
  if (isBlockedByUser(post.authorId)) return "";
  const comments = post.comments.filter((comment) => !isBlockedByUser(comment.authorId)).map((comment) => `<div class="comment-row"><b>${esc(comment.nickname)}</b><span>${esc(comment.text)}</span>${comment.authorId !== state.userId ? `<button data-block-user="${esc(comment.authorId)}">차단</button>` : ""}</div>`).join("");
  post.likes ||= new Set();
  return `<article class="post-card" data-post-id="${esc(post.id)}"><div class="post-card-head">${avatarMarkup(post.nickname, post.avatarUrl)}<span class="post-author"><b>${esc(post.nickname)}</b><small>${new Date(post.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} · ${post.board === "daily" ? "일상" : "게임"}</small></span>${post.authorId !== state.userId ? `<button data-block-user="${esc(post.authorId)}">차단</button>` : ""}</div><p>${esc(post.text)}</p>${post.imageUrl ? `<img class="post-image" src="${esc(post.imageUrl)}" alt="첨부 사진" />` : ""}<div class="post-actions"><button data-focus-comment="${esc(post.id)}">댓글 ${post.comments.length}</button><button data-like-type="post" data-like-id="${esc(post.id)}" aria-pressed="${post.likes.has(state.userId)}" ${post.authorId === state.userId || state.game.ended ? "disabled" : ""}>♡ ${post.likes.size}</button><button data-report-post="${esc(post.id)}">기록 확인</button></div><div class="comment-list">${comments}</div><form class="comment-form" data-comment-post="${esc(post.id)}"><input name="comment" maxlength="180" placeholder="댓글 쓰기" autocomplete="off" /><button type="submit">등록</button></form></article>`;
}

function renderPosts() {
  if (!state.game) return;
  const query = state.postSearchQuery.normalize("NFKC").toLocaleLowerCase("ko-KR").trim();
  const posts = [...state.game.posts].sort((a, b) => b.at - a.at).filter((post) => {
    if (post.authorId !== state.userId && isBlockedByUser(post.authorId)) return false;
    if (post.board !== state.currentBoard) return false;
    if (!query) return true;
    const haystack = [post.nickname, post.text, ...post.comments.map((comment) => `${comment.nickname} ${comment.text}`)].join(" ").normalize("NFKC").toLocaleLowerCase("ko-KR");
    return haystack.includes(query);
  });
  posts.forEach((post) => { post.likes ||= new Set(); });
  $("postList").innerHTML = posts.map(postCard).join("") || `<div class="empty-block-list">표시할 글이 없습니다.</div>`;
  document.querySelectorAll(".board-tabs button").forEach((button) => button.classList.toggle("active", button.dataset.board === state.currentBoard));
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
  const clean = String(text || "").trim().slice(0, 240);
  if ((!clean && !imageUrl) || !state.game || state.game.ended || !author) return;
  const analysis = window.BotEngine.analyzeText(clean, state.game.players.map((player) => player.nickname));
  if (author.id === state.userId) {
    state.game.lastTextSignals = analysis.signals;
    $("textAnalysis").textContent = analysis.signals.length ? `텍스트 감식: ${analysis.signals.join(" · ")}` : "텍스트 감식: 확인 가능한 신호 없음";
  }
  applyTextSignals(analysis, author.id);
  const messageChannel = normalizeChatChannel(channel, author.id);
  const message = { id: makeId("msg"), authorId: author.id, nickname: author.nickname, avatarUrl: author.avatarUrl || null, text: clean, imageUrl, channel: messageChannel, at: Date.now(), analysis, likes: new Set() };
  state.game.messages.push(message);
  recordMissionActivity(author.id, clean, { type: "chat", value: messageChannel });
  renderMessages();
}

function submitPost(event) {
  event.preventDefault();
  if (!state.game || state.game.ended) return;
  if (Date.now() < state.postCooldownUntil) { toast("게시글은 1분에 한 개만 올릴 수 있어요."); updatePostCooldown(); return; }
  const text = $("postText").value.trim();
  const nickname = String($("postNickname").value || userNickname()).trim().replace(/[\r\n\t]/g, " ").slice(0, 18) || userNickname();
  if (!text && !state.pendingPostPhoto) { toast("글이나 사진을 추가해 주세요."); return; }
  setNickname(nickname, true);
  const post = { id: makeId("post"), authorId: state.userId, nickname, avatarUrl: state.googleProfile?.picture || null, board: state.currentBoard, text, imageUrl: state.pendingPostPhoto, at: Date.now(), comments: [], likes: new Set() };
  state.game.posts.unshift(post);
  recordMissionActivity(state.userId, text, { type: "board", value: post.board });
  state.postCooldownUntil = Date.now() + 60_000;
  $("postText").value = "";
  $("photoName").textContent = "선택 안 함";
  state.pendingPostPhoto = null;
  renderPosts();
  updatePostCooldown();
  toast("게시글을 올렸습니다.");
}

function addComment(postId, text) {
  const post = state.game?.posts.find((item) => item.id === postId);
  const clean = String(text || "").trim().slice(0, 180);
  if (!post || !clean || state.game.ended) return;
  post.comments.push({ authorId: state.userId, nickname: userNickname(), text: clean, at: Date.now() });
  recordMissionActivity(state.userId, clean, { type: "board", value: post.board });
  updateTextSignals(clean, state.userId);
  renderPosts();
  const reply = activeBots()[Math.floor(Math.random() * Math.max(1, activeBots().length))];
  if (reply) setTimeout(() => {
    if (!state.game || state.game.ended || isBlockedByUser(reply.id)) return;
    const text = reply.profile.voice[Math.floor(Math.random() * reply.profile.voice.length)];
    post.comments.push({ authorId: reply.id, nickname: reply.nickname, text, at: Date.now() });
    recordMissionActivity(reply.id, text, { type: "board", value: post.board });
    renderPosts();
  }, 700);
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
  const winnerText = winner === "mafia" ? "마피아 팀 승리" : "시민 팀 승리";
  const showResult = () => openModal({ title: winnerText, kicker: "MATCH RESULT / ROLE REVEAL", body: `<p>${esc(detail)}</p><p>${playerWon ? `내 점수 <strong>+${points}</strong>` : "이번 판 점수는 오르지 않았습니다."}</p><div class="modal-list">${roleRows}</div>`, confirmText: "대기실로", hideCancel: true, onConfirm: () => { showScreen("lobbyScreen"); renderLobby(); } });
  if (state.screen === "gameScreen") showGameCutin("end", winnerText, showResult, playerWon ? "win" : "lose");
  else showResult();
}

function castBotBallot(bot, vote) {
  if (!bot || vote.ballots.has(bot.id) || vote.status !== "active") return;
  const candidates = vote.draft.nominees;
  const suspicionLeader = [...candidates].sort((a, b) => (state.game.suspicion.get(b) || 0) - (state.game.suspicion.get(a) || 0))[0];
  let choice = suspicionLeader;
  if (bot.role === "mafia" && suspicionLeader === bot.id) choice = candidates.find((id) => id !== bot.id) || suspicionLeader;
  if (Math.random() > 0.62) choice = candidates[Math.floor(Math.random() * candidates.length)];
  vote.ballots.set(bot.id, choice);
  renderVoteApp();
  if (vote.ballots.size >= state.game.players.length) resolveActiveVote();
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
  const text = [word + " 얘기가 나와서 그런데, " + voice, voice + " 아까 " + word + " 생각도 했어요.", "그런데 " + word + "은 어떻게 생각하세요? " + voice][Math.floor(Math.random() * 3)];
  if (mission.location.type === "board") {
    if (now < (bot.nextPostAt || 0)) return false;
    const post = { id: makeId("post"), authorId: bot.id, nickname: bot.nickname, board: mission.location.value, text, at: now, comments: [], likes: new Set() };
    state.game.posts.push(post);
    bot.nextPostAt = now + 60_000;
    recordMissionActivity(bot.id, text, { type: "board", value: mission.location.value });
    renderPosts();
  } else {
    sendGameMessage(text, mission.location.value, null, bot);
  }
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
    const text = [bot.profile.voice[0] + " 그래서 " + word + " 얘기도 떠오르네요.", "저는 " + word + " 쪽도 궁금해요. " + bot.profile.voice[1], "아까 " + word + " 이야기 보신 분 있어요?"][Math.floor(Math.random() * 3)];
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
      ? targetName + "님, " + pending.word + " 이야기를 잠깐 해줄 수 있어요?"
      : carefulStyle
        ? targetName + "님은 " + pending.word + " 관련해서 직접 확인한 게 있어요?"
        : "문득 궁금해졌는데, " + targetName + "님은 " + pending.word + " 들어본 적 있으세요?";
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

function botActivityText(game, bot, suspect) {
  const knownIds = game.revealedMafiaMissions.get(bot.id) || new Set();
  const knownMission = [...knownIds]
    .map((id) => game.mafiaMissions.find((mission) => mission.id === id))
    .filter(Boolean)
    .at(-1);
  const direct = window.BotEngine.decide({
    bot: bot.profile,
    role: bot.role,
    messages: game.messages,
    posts: game.posts,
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
    const approver = game.players.find((player) => player.isBot && !vote.approvals.has(player.id) && player.voteApprovalAt <= now);
    if (approver) {
      vote.approvals.add(approver.id);
      approver.voteApprovalAt = Infinity;
      if (vote.approvals.size >= voteThreshold()) beginActiveVote();
      else renderVoteApp();
    }
  } else if (vote.status === "active") {
    const voter = game.players.find((player) => player.isBot && !vote.ballots.has(player.id) && player.nextActionAt <= now);
    if (voter) {
      castBotBallot(voter, vote);
      voter.nextActionAt = now + (voter.profile.pace + 5) * 1000;
    }
  }
  if (game.ended) return;
  const ready = game.players.filter((player) => player.isBot && player.nextActionAt <= now);
  if (!ready.length) return;
  const bot = ready.find((player) => game.messages.slice(-6).some((message) => message.authorId === state.userId && message.analysis?.directTargets?.includes(player.nickname))) || ready[Math.floor(Math.random() * ready.length)];

  if (tryBotMissionAction(bot, now)) {
    bot.nextActionAt = now + (bot.profile.pace + Math.random() * 7) * 1000;
    return;
  }
  if (maybeBotCreateChatRoom(bot, now)) {
    bot.nextActionAt = now + (bot.profile.pace + Math.random() * 8) * 1000;
    return;
  }

  const suspect = game.players.filter((player) => player.id !== bot.id)
    .sort((a, b) => (game.suspicion.get(b.id) || 0) - (game.suspicion.get(a.id) || 0))[0];
  const action = botActivityText(game, bot, suspect);
  bot.lastActionAt = now;
  bot.nextActionAt = now + bot.profile.pace * (0.8 + Math.random() * .85) * 1000;
  if (action.type === "block" && bot.role !== "mafia") {
    const target = findPlayer(action.targetId);
    if (target && !bot.blocks.has(target.id)) { bot.blocks.add(target.id); renderGame(); }
  } else if (action.type === "post") {
    const latest = game.posts.filter((post) => post.authorId === bot.id).at(-1);
    if (now >= (bot.nextPostAt || 0) && (!latest || now - latest.at >= 60_000)) {
      const board = action.board || "game";
      const post = { id: makeId("post"), authorId: bot.id, nickname: bot.nickname, board, text: action.text, at: now, comments: [], likes: new Set() };
      game.posts.push(post);
      bot.nextPostAt = now + 60_000;
      recordMissionActivity(bot.id, action.text, { type: "board", value: board });
      renderPosts();
    }
  } else if (action.type === "chat") {
    const channel = botActionChannel(game, bot, null, action.replyTo || action.targetId || null);
    sendGameMessage(action.text, channel, null, bot);
    bot.lastSpeechAt = now;
  } else if (action.type === "comment") {
    const post = game.posts.find((item) => item.id === action.targetId);
    if (post && !post.comments.some((comment) => comment.authorId === bot.id)) {
      post.comments.push({ authorId: bot.id, nickname: bot.nickname, text: action.text, at: now });
      recordMissionActivity(bot.id, action.text, { type: "board", value: post.board });
      renderPosts();
      bot.lastSpeechAt = now;
    }
  } else if (action.type === "like") {
    toggleLike("post", action.targetId, bot.id);
  }
}

function startNewRoomModal() {
  openModal({ title: "사설방 만들기", kicker: "CREATE PRIVATE ROOM", body: `<p>방 이름을 정하면 바로 대기실을 엽니다.</p><label class="section-kicker" for="newRoomName">방 이름</label><input class="modal-input" id="newRoomName" maxlength="28" value="막차 뒤 모임" autocomplete="off" />`, confirmText: "방 만들고 대기실로", onConfirm: () => {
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

function enterMatchmaking() {
  openModal({
    title: "참여 기록 안내",
    kicker: "LOCAL DEMO / AUDIT NOTICE",
    body: `<p>방 운영 보안과 사후 분쟁 확인을 위해 사설방 참여 시각·방 코드·닉네임·접속 IP를 별도 파일에 기록합니다. 로그는 기본 30일 후 삭제되며 게시글·댓글·채팅·사진은 기록하지 않습니다.</p><p>현재는 같은 컴퓨터에서만 실행하므로 기록되는 IP는 보통 로컬 주소입니다. 이 기록은 실제 신원이나 법적 증거를 보장하지 않습니다.</p><label class="modal-choice"><input id="auditNoticeCheck" type="checkbox" /> 내용을 확인했습니다.</label>`,
    confirmText: "확인하고 계속",
    onConfirm: () => {
      if (!$("auditNoticeCheck")?.checked) { toast("참여 기록 안내 확인을 선택해 주세요."); return; }
      renderRanking();
      renderRoomList();
      showScreen("roomsScreen");
      audit("session.join", null);
    },
  });
}

function showRules() {
  const body = `
    <div class="rules-lead"><b>목표는 두 가지</b><span>휴대폰 앱에서 미션을 확인하고, 게시판과 채팅에서 수상한 행동을 찾아보세요.</span></div>
    <div class="rules-grid">
      <section class="rule-card rule-mafia"><span class="rule-number">01 · 마피아</span><h3>미션 목표를 채우면 승리</h3><p>한 번에 미션 하나를 수행합니다. 완료하면 다음 미션으로 바뀌며, 방장이 정한 목표 수를 먼저 채우면 이깁니다.</p></section>
      <section class="rule-card rule-citizen"><span class="rule-number">02 · 시민</span><h3>한 번의 투표로 마피아 찾기</h3><p>마피아를 지목하면 시민 승리, 다른 사람을 지목하면 마피아 승리입니다. 제한 시간이 끝나도 마피아를 찾지 못하면 시민이 이깁니다.</p></section>
      <section class="rule-card"><span class="rule-number">03 · 미션 종류</span><h3>세 단어 중 하나를 고르세요</h3><p>① 지정 장소에서 내가 단어를 말하기 ② 지정된 참가자가 어디서든 단어를 말하게 하기. 시민은 시작 시와 7분마다 새 미션을 받습니다.</p></section>
      <section class="rule-card"><span class="rule-number">04 · 시민 보상</span><h3>완료하면 단서 공개</h3><p>완료 표시가 뜨고 마피아 미션 하나가 단어 후보 없이 팝업으로 공개됩니다. 공개된 단서는 미션 앱에서도 다시 볼 수 있습니다.</p></section>
      <section class="rule-card"><span class="rule-number">05 · 투표</span><h3>참가자 40% 승인 · 2분 제한</h3><p>투표를 연 사람이 후보와 알리바이를 올립니다. 다수결로 결정하고, 선출이 없거나 동률이면 한 번 더 열 수 있습니다.</p></section>
      <section class="rule-card"><span class="rule-number">06 · 방 설정과 점수</span><h3>방장이 한 판의 기준을 정합니다</h3><p>시간 10~60분(기본 20), 마피아 미션 1~10개(기본 2), 리롤 1~5회(기본 1). 마피아 승리 +100점, 시민 승리 +20점입니다.</p></section>
    </div>
    <p class="rules-footnote">게시글은 1분에 1개 작성할 수 있고 사진·댓글·좋아요를 지원합니다. 누구나 채팅방을 만들고 참가자를 초대할 수 있습니다.</p>`;
  openModal({ title: "게임 규칙", kicker: "한 판 진행 방법", body, confirmText: "확인", hideCancel: true });
}

function showCredits() {
  openModal({ title: "에셋과 외부 자료 출처", kicker: "CREDITS / ATTRIBUTION", body: `<p><strong>픽셀 표시 글꼴:</strong> Neo둥근모 (NeoDunggeunmo), Dalgona (Eunbin Jeong), SIL Open Font License 1.1. 제목과 짧은 화면 이름에 사용하며, 라이선스 전문은 assets/fonts/LICENSE-NeoDunggeunmo.txt에 있습니다.</p><p><strong>픽셀 SVG:</strong> 이 프로젝트 안에서 직접 만든 임시 벡터 에셋입니다. Gemini 웹에서 생성한 이미지는 아직 포함되지 않았습니다.</p><p><strong>버튼 클릭·키 입력음:</strong> Kenney, <a href="https://kenney.nl/assets/ui-audio" target="_blank" rel="noopener noreferrer">UI Audio</a> (CC0 1.0). 클릭음은 click1.wav, 키 입력음은 click3.wav를 사용합니다.</p><p><strong>게임 시작·종료음:</strong> Kenney, <a href="https://kenney.nl/assets/music-jingles" target="_blank" rel="noopener noreferrer">Music Jingles</a> (CC0 1.0). 시작에는 jingles_NES07, 승리에는 jingles_NES03, 패배에는 jingles_NES00을 사용합니다.</p><p><strong>게임 뉴스:</strong> GameMeca RSS 제목과 링크를 서버에서 읽어 무작위로 표시합니다. 원문을 열면 게임메카 사이트로 이동합니다.</p>`, confirmText: "닫기", hideCancel: true });
}

function applyGoogleProfile(user) {
  state.googleProfile = user && typeof user.name === "string"
    ? { name: user.name.slice(0, 80), email: String(user.email || "").slice(0, 254), picture: typeof user.picture === "string" && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.picture) ? user.picture : null }
    : null;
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
    state.game.posts.forEach((post) => { if (post.authorId === state.userId) post.avatarUrl = state.googleProfile?.picture || null; });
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
  const url = URL.createObjectURL(file);
  if (state.photoMode === "post") {
    if (state.pendingPostPhoto) URL.revokeObjectURL(state.pendingPostPhoto);
    state.pendingPostPhoto = url;
    $("photoName").textContent = file.name.slice(0, 16);
  } else if (state.photoMode === "vote") {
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
  openModal({ title: "게임에서 나가기", body: `<p>지금 나가면 이번 판은 기권 처리되고 진행 중인 선택과 임시 사진은 끝납니다.</p><p>이 대기실로 돌아갈까요?</p>`, confirmText: "대기실로 나가기", onConfirm: () => { clearInterval(state.game.timerId); clearInterval(state.game.botTimerId); audit("session.leave"); state.game.ended = true; showScreen("lobbyScreen"); renderLobby(); } });
}

function setupEvents() {
  $("homeBrand").addEventListener("click", (event) => {
    event.preventDefault();
    if (state.screen === "gameScreen" && state.game && !state.game.ended) exitGameToLobby();
    else if (state.screen === "lobbyScreen" && state.room) leaveLobby();
    else showScreen("homeScreen");
  });
  $("onlineMatchButton").addEventListener("click", enterMatchmaking);
  $("rulesButton").addEventListener("click", showRules);
  $("creditsButton").addEventListener("click", showCredits);
  $("createRoomButton").addEventListener("click", startNewRoomModal);
  $("refreshRooms").addEventListener("click", () => { renderRoomList(); toast("사설방 목록을 새로고침했습니다."); });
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
  });
  $("mafiaMissionCountRange").addEventListener("input", (event) => {
    if (!state.room || state.room.hostId !== state.userId) return;
    state.room.mafiaMissionCount = Math.min(10, Math.max(1, Number(event.target.value) || 2));
    $("mafiaMissionCountOutput").textContent = state.room.mafiaMissionCount + "개";
  });
  $("mafiaRerollRange").addEventListener("input", (event) => {
    if (!state.room || state.room.hostId !== state.userId) return;
    state.room.mafiaRerollLimit = Math.min(5, Math.max(1, Number(event.target.value) || 1));
    $("mafiaRerollOutput").textContent = state.room.mafiaRerollLimit + "개";
  });
  $("copyInvite").addEventListener("click", copyInvite);
  $("lobbyChatForm").addEventListener("submit", (event) => { event.preventDefault(); addLobbyChat($("lobbyChatInput").value); $("lobbyChatInput").value = ""; });
  $("profileButton").addEventListener("click", () => { const open = $("profileMenu").classList.toggle("hidden") === false; $("profileButton").setAttribute("aria-expanded", String(open)); });
  document.querySelectorAll(".provider-option").forEach((button) => button.addEventListener("click", () => showProviderInfo(button.dataset.provider)));
  $("openSkinShop").addEventListener("click", showSkinShop);
  $("phoneSkinShop").addEventListener("click", showSkinShop);
  $("saveNickname").addEventListener("click", () => setNickname($("profileNicknameInput").value));
  $("googleProfileConnect").addEventListener("click", connectGoogleProfile);
  $("openPhoneProfile").addEventListener("click", () => setPhoneView("profile"));
  $("openMission").addEventListener("click", () => setPhoneView("mission"));
  $("openVote").addEventListener("click", () => setPhoneView("vote"));
  $("onlineMatchButton").addEventListener("focus", () => $("profileMenu").classList.add("hidden"));
  $("exitGameButton").addEventListener("click", exitGameToLobby);
  $("gameRoomLink").addEventListener("click", exitGameToLobby);
  $("openCommunity").addEventListener("click", () => setPhoneView("community"));
  $("openMessenger").addEventListener("click", () => setPhoneView("chat"));
  $("openBlocked").addEventListener("click", () => setPhoneView("blocked"));
  document.querySelectorAll("[data-phone-home]").forEach((button) => button.addEventListener("click", () => setPhoneView("home")));
  $("phoneBottomHome").addEventListener("click", () => setPhoneView("home"));
  $("phoneBottomBack").addEventListener("click", () => setPhoneView("home"));
  $("postForm").addEventListener("submit", submitPost);
  $("photoInput").addEventListener("change", (event) => handlePhotoSelection(event.target.files?.[0]));
  $("chatAttachButton").addEventListener("click", () => showPhotoPicker("chat"));
  $("gameChatForm").addEventListener("submit", (event) => { event.preventDefault(); sendGameMessage($("gameChatInput").value); $("gameChatInput").value = ""; });
  $("communityOptions").addEventListener("click", () => setPhoneView("blocked"));
  $("chatOptions").addEventListener("click", () => setPhoneView("blocked"));
  $("postList").addEventListener("click", (event) => {
    const like = event.target.closest("[data-like-type][data-like-id]");
    if (like) { toggleLike(like.dataset.likeType, like.dataset.likeId); return; }
    const block = event.target.closest("[data-block-user]");
    if (block) { blockPlayer(block.dataset.blockUser); return; }
    const focus = event.target.closest("[data-focus-comment]");
    if (focus) $("postList").querySelector(`[data-comment-post="${CSS.escape(focus.dataset.focusComment)}"] input`)?.focus();
    const report = event.target.closest("[data-report-post]");
    if (report) toast("이 글의 출처와 댓글 맥락을 확인해 보세요.");
  });
  $("postList").addEventListener("submit", (event) => {
    const form = event.target.closest(".comment-form");
    if (!form) return;
    event.preventDefault();
    addComment(form.dataset.commentPost, new FormData(form).get("comment"));
  });
  document.querySelectorAll(".board-tabs button").forEach((button) => button.addEventListener("click", () => { state.currentBoard = button.dataset.board; renderPosts(); }));
  $("boardSearchInput").addEventListener("input", (event) => { state.postSearchQuery = event.currentTarget.value; renderPosts(); });
  $("chatRoomStrip").addEventListener("click", (event) => {
    const create = event.target.closest("[data-create-chat-room]");
    if (create) { openCreateChatRoomModal(); return; }
    const pill = event.target.closest("[data-channel]");
    if (!pill) return;
    state.currentChannel = pill.dataset.channel;
    renderMessages();
  });
  $("messageList").addEventListener("click", (event) => {
    const like = event.target.closest("[data-like-type][data-like-id]");
    if (like) { toggleLike(like.dataset.likeType, like.dataset.likeId); return; }
    const button = event.target.closest("[data-block-user]");
    if (button && !button.disabled) blockPlayer(button.dataset.blockUser);
  });
  $("mafiaMissionList").addEventListener("click", (event) => {
    const reroll = event.target.closest("[data-reroll-mission]");
    if (reroll) { rerollMafiaMission(reroll.dataset.rerollMission); return; }
    const button = event.target.closest("[data-mission-id][data-mission-word]");
    if (button) selectMissionWord(button.dataset.missionId, button.dataset.missionWord);
  });
  $("voteAppBody").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.matches("[data-vote-open]")) openVoteDraft();
    else if (button.matches("[data-vote-submit]")) submitVoteProposal();
    else if (button.matches("[data-vote-approve]")) approveVoteProposal();
    else if (button.matches("[data-vote-cancel]")) cancelVoteProposal();
    else if (button.matches("[data-vote-ballot]")) castVote(button.dataset.voteBallot);
    else if (button.id === "votePhotoButton") showPhotoPicker("vote");
  });
  $("voteAppBody").addEventListener("change", (event) => {
    if (event.target.matches('input[name="voteNominee"]') && state.game?.voteState.status === "draft") {
      state.game.voteState.draft.nominees = [...document.querySelectorAll('input[name="voteNominee"]:checked')].map((input) => input.value);
    }
  });
  $("voteAppBody").addEventListener("input", (event) => {
    if (event.target.id === "voteEvidenceText" && state.game?.voteState.status === "draft") state.game.voteState.draft.evidenceText = event.target.value;
  });
  $("blockList").addEventListener("click", (event) => { const button = event.target.closest("[data-unblock-user]"); if (button) blockPlayer(button.dataset.unblockUser); });
  $("boardNewsRefresh").addEventListener("click", rotateNews);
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
  $("phoneClock").textContent = new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

setupEvents();
updateProfileUI();
loadGoogleAuthState();
renderRanking();
renderRoomList();
loadGameMecaNews();
updateClock();
setInterval(updateClock, 30_000);
