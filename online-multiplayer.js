"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { WebSocketServer, WebSocket } = require("ws");
const BotEngine = require("./bot-engine.js");
const TOPIC_INDEX = require("./assets/topic-words/index.json");
const TOPICS = new Map(TOPIC_INDEX.topics.map((topic) => [topic.id, topic]));
const TOPIC_WORD_CACHE = new Map();
const TOPIC_WORD_SET_CACHE = new Map();
const MIN_TOPIC_WORDS = 50;
const TOPIC_WORD_DEADLINE_MS = 30_000;

const SESSION_COOKIE = "raku_play";
const SESSION_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const MAX_FRAME_BYTES = 3 * 1024 * 1024;
const MAX_PLAYERS = 30;
const MAX_IMAGE_BYTES = 500_000;
const MAX_GAME_IMAGE_BYTES = 8 * 1024 * 1024;
const LOCATIONS = [
  { id: "general", type: "chat", value: "general", label: "공용 채팅" },
  { id: "station", type: "chat", value: "station", label: "역-앞 채팅" },
  { id: "photos", type: "chat", value: "photos", label: "사진-공유 채팅" },
];

function makeId(prefix) { return `${prefix}_${crypto.randomBytes(9).toString("base64url")}`; }
function cleanText(value, max) { return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : ""; }
function safeImage(value) {
  return typeof value === "string" && value.length <= 680_000 && /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+=*$/i.test(value) && imageByteSize(value) <= MAX_IMAGE_BYTES ? value : null;
}
function imageByteSize(value) {
  if (typeof value !== "string") return 0;
  const separator = value.indexOf(",");
  if (separator < 0) return 0;
  const payload = value.slice(separator + 1);
  return Math.max(0, Math.floor(payload.length * 3 / 4) - (payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0));
}
function loadTopicWords(topicId) {
  const topic = TOPICS.get(topicId);
  if (!topic || topic.count < MIN_TOPIC_WORDS) throw new Error("단어가 50개 이상인 대화 주제를 선택해 주세요.");
  if (TOPIC_WORD_CACHE.has(topicId)) return { topic, words: TOPIC_WORD_CACHE.get(topicId) };
  const filename = path.join(__dirname, "assets", "topic-words", `${topic.id}.json`);
  const data = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (!Array.isArray(data.words) || data.words.length < 3 || data.name !== topic.name) throw new Error("주제 단어 목록을 불러오지 못했습니다.");
  TOPIC_WORD_CACHE.set(topicId, data.words);
  return { topic, words: data.words };
}
function loadTopicWordSet(topicId) {
  if (TOPIC_WORD_SET_CACHE.has(topicId)) return TOPIC_WORD_SET_CACHE.get(topicId);
  const words = loadTopicWords(topicId).words;
  const set = new Set(words.map((word) => String(word).normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/[^\p{L}\p{N}]/gu, "")).filter((word) => word.length >= 2));
  TOPIC_WORD_SET_CACHE.set(topicId, set);
  return set;
}
function topicMissionCount(durationMinutes) { return Math.min(10, Math.max(1, Math.ceil(durationMinutes / 10))); }
function topicRerollLimit(durationMinutes) { return Math.min(5, Math.max(1, Math.ceil(durationMinutes / 10))); }
function maxMafiaCount(playerCount) { return Math.max(1, Math.min(5, Math.floor(playerCount / 6))); }
function containsTopicWord(words, text) {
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
function randomOf(values) { return values[Math.floor(Math.random() * values.length)]; }
function shuffle(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
function parseCookies(req) {
  const values = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0) values[part.slice(0, separator).trim()] = part.slice(separator + 1).trim();
  }
  return values;
}
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (typeof origin !== "string") return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol) && parsed.host === req.headers.host && !parsed.username && !parsed.password && parsed.pathname === "/" && !parsed.search && !parsed.hash;
  } catch { return false; }
}
function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(payload));
}
async function readBody(req, limit = 8 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error("요청이 너무 큽니다."), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("JSON 형식이 올바르지 않습니다."), { status: 400 }); }
}

function createOnlineMultiplayer({ secureCookies = false, getClientIp = () => "unknown", recordAudit = () => {} } = {}) {
  const sessions = new Map();
  const rooms = new Map();
  const sockets = new Map();
  const scores = new Map();
  const scoreProfiles = new Map();
  const rateWindows = new Map();
  const sessionRateWindows = new Map();
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: false });

  function activeSession(req) {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (!/^[a-f\d]{64}$/.test(token || "")) return null;
    const session = sessions.get(token);
    if (!session || session.expiresAt <= Date.now()) { sessions.delete(token); return null; }
    session.expiresAt = Date.now() + SESSION_LIFETIME;
    session.ip = getClientIp(req);
    return session;
  }

  async function handleHttp(req, res, url) {
    if (req.method !== "POST" || url.pathname !== "/api/play/session") return false;
    if (!sameOrigin(req)) { sendJson(res, 403, { error: "요청 출처를 확인할 수 없습니다." }); return true; }
    if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) { sendJson(res, 415, { error: "JSON 요청이 필요합니다." }); return true; }
    try {
      const ip = getClientIp(req);
      const now = Date.now();
      const recent = (sessionRateWindows.get(ip) || []).filter((stamp) => now - stamp < 60_000);
      if (recent.length >= 30) { sendJson(res, 429, { error: "잠시 뒤 다시 접속해 주세요." }); return true; }
      recent.push(now);
      sessionRateWindows.set(ip, recent);
      const body = await readBody(req);
      const nickname = cleanText(body.nickname, 18).replace(/[\r\n\t]/g, " ") || "게스트";
      const picture = typeof body.avatarUrl === "string" && /^https:\/\/[a-z\d.-]+\.googleusercontent\.com\//i.test(body.avatarUrl) ? body.avatarUrl.slice(0, 800) : null;
      let token = parseCookies(req)[SESSION_COOKIE];
      let session = /^[a-f\d]{64}$/.test(token || "") ? sessions.get(token) : null;
      if (!session || session.expiresAt <= Date.now()) {
        if (sessions.size >= 50_000) {
          for (const [key, value] of sessions) if (value.expiresAt <= now) sessions.delete(key);
          if (sessions.size >= 50_000) { sendJson(res, 503, { error: "온라인 접속이 많습니다. 잠시 뒤 다시 시도해 주세요." }); return true; }
        }
        token = crypto.randomBytes(32).toString("hex");
        session = { playerId: `p_${crypto.randomBytes(12).toString("hex")}`, nickname, avatarUrl: picture, expiresAt: Date.now() + SESSION_LIFETIME, ip: getClientIp(req) };
        sessions.set(token, session);
      } else {
        session.nickname = nickname;
        session.avatarUrl = picture;
        session.expiresAt = Date.now() + SESSION_LIFETIME;
        session.ip = getClientIp(req);
      }
      if (!scores.has(session.playerId)) scores.set(session.playerId, 0);
      scoreProfiles.set(session.playerId, { nickname: session.nickname, avatarUrl: session.avatarUrl });
      const secure = secureCookies || req.socket.encrypted || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
      res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_LIFETIME / 1000)}${secure ? "; Secure" : ""}`);
      sendJson(res, 200, { player: { id: session.playerId, nickname: session.nickname, avatarUrl: session.avatarUrl } });
    } catch (error) {
      sendJson(res, error.status || 500, { error: error.status ? error.message : "플레이어 세션을 만들 수 없습니다." });
    }
    return true;
  }

  function roomPlayers(room) { return [...room.members.values()]; }
  function currentRoom(playerId) { return [...rooms.values()].find((room) => room.members.has(playerId)) || null; }
  function publicRooms() {
    return [...rooms.values()].filter((room) => !room.game || room.game.ended).map((room) => ({
      id: room.id, name: room.name, hostId: room.hostId,
      topicIds: room.topicIds, topicNames: room.topicNames, topicName: room.topicNames.join(" → "), mafiaCount: room.mafiaCount,
      host: room.members.get(room.hostId)?.nickname || "참가자",
      memberCount: room.members.size,
      botCount: roomPlayers(room).filter((member) => member.isBot).length,
      capacity: MAX_PLAYERS,
    })).sort((a, b) => a.id.localeCompare(b.id));
  }
  function publicRanking() {
    return [...scoreProfiles.entries()]
      .map(([id, profile]) => ({ id, nickname: profile.nickname || "게스트", avatarUrl: profile.avatarUrl || null, score: scores.get(id) || 0 }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname, "ko"))
      .slice(0, 5);
  }
  function send(socket, value) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(toWire(value)));
  }
  function toWire(value) {
    if (value instanceof Set) return { __set: [...value].map(toWire) };
    if (value instanceof Map) return { __map: [...value.entries()].map(([key, item]) => [toWire(key), toWire(item)]) };
    if (Array.isArray(value)) return value.map(toWire);
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toWire(item)]));
    return value;
  }
  function sendError(socket, message, requestId) { send(socket, { type: "error", message, requestId: requestId || null }); }
  function broadcastRooms() {
    const message = { type: "rooms", rooms: publicRooms() };
    for (const socket of sockets.values()) send(socket, message);
    broadcastRanking();
  }
  function broadcastRanking() {
    const message = { type: "ranking", ranking: publicRanking() };
    for (const socket of sockets.values()) send(socket, message);
  }
  function maskedSet(values, viewerId) {
    const result = new Set();
    let index = 0;
    for (const value of values || []) {
      const key = value === viewerId ? viewerId : `member_${index++}`;
      result.add(key);
    }
    return result;
  }
  function maskedMap(values, viewerId) {
    const result = new Map();
    let index = 0;
    let ownValue;
    for (const [id, value] of values || []) {
      if (id === viewerId) ownValue = value;
      else result.set(`member_${index++}`, value);
    }
    if (ownValue !== undefined) result.set(viewerId, ownValue);
    return result;
  }
  function snapshotFor(room, viewerId) {
    const members = roomPlayers(room).map((member) => ({
      id: member.id, nickname: member.nickname, avatarUrl: member.avatarUrl || null,
      isBot: Boolean(member.isBot), style: member.style || "플레이어", connected: Boolean(member.connected),
    }));
    const snapshot = {
      type: "snapshot",
      room: {
        id: room.id, name: room.name, hostId: room.hostId, durationMinutes: room.durationMinutes,
        topicIds: room.topicIds, topicNames: room.topicNames, topicName: room.topicNames.join(" → "),
        mafiaCount: room.mafiaCount,
        mafiaMissionCount: room.mafiaMissionCount, mafiaRerollLimit: room.mafiaRerollLimit,
        members, chat: room.chat.slice(-80), gameActive: Boolean(room.game && !room.game.ended),
      },
      game: null,
      currentUser: { id: viewerId, nickname: room.members.get(viewerId)?.nickname || "게스트", avatarUrl: room.members.get(viewerId)?.avatarUrl || null },
    };
    const game = room.game;
    if (!game) return snapshot;
    const own = game.players.find((player) => player.id === viewerId);
    const ended = game.ended;
    const ownRevealed = game.revealedMafiaMissions.get(viewerId) || new Set();
    const visibleMafiaMissions = game.mafiaMissions.filter((mission) => (own?.role === "mafia" && mission.ownerId === viewerId) || ended || ownRevealed.has(mission.id)).map((mission) => {
      if (own?.role === "mafia" || ended) return structuredClone(mission);
      return { ...structuredClone(mission), words: [], word: null, selectedAt: 0 };
    });
    const citizenMissions = new Map();
    if (own && own.role === "citizen") citizenMissions.set(viewerId, structuredClone(game.citizenMissions.get(viewerId) || []));
    const vote = game.voteState;
    const safeVote = {
      ...structuredClone({ ...vote, ballots: undefined, approvals: undefined }),
      ballots: maskedMap(vote.ballots, viewerId),
      approvals: maskedSet(vote.approvals, viewerId),
      seconds: vote.status === "active" ? Math.max(0, Math.ceil((vote.endsAt - Date.now()) / 1000)) : 0,
    };
    const safePlayers = game.players.map((player) => ({
      id: player.id, nickname: player.nickname, avatarUrl: player.avatarUrl || null, isBot: player.isBot,
      style: player.style || "플레이어", role: ended || player.id === viewerId ? player.role : "unknown",
      blocks: new Set(player.id === viewerId ? player.blocks : []), score: player.score || 0, disconnected: Boolean(player.disconnected),
    }));
    snapshot.game = {
      players: safePlayers,
      mafiaId: own?.role === "mafia" || ended ? game.mafiaId : null,
      mafiaIds: own?.role === "mafia" || ended ? game.mafiaIds : [],
      mafiaCount: game.mafiaIds.length,
      mafiaMissions: visibleMafiaMissions,
      mafiaMissionTarget: game.mafiaMissionTarget,
      mafiaMissionCountPerMafia: game.mafiaMissionCountPerMafia,
      mafiaCompletedById: own?.role === "mafia" || ended ? game.mafiaCompletedById : new Map(),
      mafiaCompletedCount: game.mafiaCompletedCount,
      mafiaRerollLimit: game.mafiaRerollLimit,
      mafiaRerollsUsed: game.mafiaRerollsUsed,
      missionSignatures: new Set(), citizenMissions,
      revealedMafiaMissions: new Map([[viewerId, new Set(ownRevealed)]]),
      chatRooms: structuredClone(game.chatRooms), missionCycle: game.missionCycle,
      topicIds: game.topicIds, topicNames: game.topicNames, topicIndex: game.topicIndex,
      topicId: game.topicId, topicName: game.topicName,
      nextMissionAt: game.nextMissionAt,
      voteState: safeVote,
      startedAt: game.startedAt, duration: game.duration,
      seconds: Math.max(0, Math.ceil((game.endsAt - Date.now()) / 1000)),
      ended: game.ended, outcome: game.outcome, endReason: game.endReason || "",
      blocksByPlayer: new Map([[viewerId, new Set(own?.blocks || [])]]),
      suspicion: new Map(game.players.map((player) => [player.id, game.suspicion.get(player.id) || 0])),
      messages: game.messages.filter((message) => {
        if (message.voteAnnouncement || message.voteResult || ["general", "station", "photos"].includes(message.channel)) return true;
        return game.chatRooms.some((channel) => channel.id === message.channel && channel.memberIds.includes(viewerId));
      }).map((message) => ({ ...structuredClone({ ...message, likes: undefined }), likes: maskedSet(message.likes, viewerId) })),
      lastTextSignals: game.lastTextSignals || [],
    };
    return snapshot;
  }
  function sendSnapshot(room, playerId) {
    const socket = sockets.get(playerId);
    if (socket) send(socket, snapshotFor(room, playerId));
  }
  function broadcastRoom(room) {
    for (const member of room.members.values()) sendSnapshot(room, member.id);
    broadcastRooms();
  }
  function appendAudit(session, event, roomId) {
    try { recordAudit({ at: new Date().toISOString(), event, userId: session.playerId, nickname: session.nickname, roomId: roomId || null, ip: session.ip || "unknown" }); }
    catch { /* audit failure must not disrupt a game action */ }
  }
  function roomForSocket(socket) { return currentRoom(socket.session.playerId); }
  function requireRoom(socket) {
    const room = roomForSocket(socket);
    if (!room) throw new Error("현재 참가 중인 방이 없습니다.");
    return room;
  }
  function requireHost(socket, room) {
    if (room.hostId !== socket.session.playerId) throw new Error("방장만 할 수 있는 동작입니다.");
  }
  function rateAllowed(playerId) {
    const now = Date.now();
    const recent = (rateWindows.get(playerId) || []).filter((stamp) => now - stamp < 10_000);
    if (recent.length >= 35) return false;
    recent.push(now);
    rateWindows.set(playerId, recent);
    return true;
  }

  function makeMember(session) {
    return { id: session.playerId, nickname: session.nickname, avatarUrl: session.avatarUrl || null, isBot: false, style: "플레이어", connected: true };
  }
  function addSystemChat(room, text) {
    room.chat.push({ nickname: "진행 기록", text, at: Date.now(), system: true });
    if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
  }
  function leaveRoom(room, playerId, reason = "나갔습니다.") {
    const member = room.members.get(playerId);
    if (!member) return;
    room.members.delete(playerId);
    room.mafiaCount = Math.min(maxMafiaCount(room.members.size), Math.max(1, room.mafiaCount || 1));
    appendAudit({ playerId: member.id, nickname: member.nickname, ip: member.lastIp || "unknown" }, "room.leave", room.id);
    if (!room.members.size) { rooms.delete(room.id); broadcastRooms(); return; }
    if (room.hostId === playerId) {
      const nextHost = roomPlayers(room).find((item) => !item.isBot && item.connected) || roomPlayers(room).find((item) => !item.isBot);
      if (nextHost) room.hostId = nextHost.id;
    }
    if (room.game && room.game.players.some((player) => player.id === playerId)) {
      const player = room.game.players.find((item) => item.id === playerId);
      if (player) player.disconnected = true;
    }
    addSystemChat(room, `${member.nickname}님이 ${reason}`);
    broadcastRoom(room);
  }

  function disbandRoom(room, session = null) {
    rooms.delete(room.id);
    if (session) appendAudit(session, "room.disband", room.id);
    for (const member of room.members.values()) {
      const memberSocket = sockets.get(member.id);
      if (memberSocket) send(memberSocket, { type: "left", disbanded: true });
    }
    broadcastRooms();
  }

  function leaveActiveGame(room, actor, socket) {
    const game = room.game;
    const wasMafia = actor.role === "mafia";
    const member = room.members.get(actor.id);
    game.players = game.players.filter((player) => player.id !== actor.id);
    game.citizenMissions.delete(actor.id);
    game.revealedMafiaMissions.delete(actor.id);
    game.seenTopicSpeakers.delete(actor.id);
    if (game.lastTopicSpeakerId === actor.id) game.lastTopicSpeakerId = null;
    for (const player of game.players) player.blocks.delete(actor.id);
    for (const channel of game.chatRooms) channel.memberIds = channel.memberIds.filter((id) => id !== actor.id);
    for (const mission of [...game.mafiaMissions, ...[...game.citizenMissions.values()].flat()]) {
      if (mission.status === "active" && mission.targetId === actor.id) {
        game.missionSignatures.delete([mission.missionType, mission.location?.id || "", mission.targetId || "", [...mission.words].sort().join("|")].join("::"));
        const targets = game.players.filter((player) => player.id !== mission.ownerId);
        mission.targetId = targets.length ? randomOf(targets).id : null;
        if (mission.targetId) game.missionSignatures.add([mission.missionType, mission.location?.id || "", mission.targetId, [...mission.words].sort().join("|")].join("::"));
      }
    }

    const vote = game.voteState;
    vote.approvals.delete(actor.id);
    vote.ballots.delete(actor.id);
    if (vote.draft?.proposerId === actor.id) {
      if (vote.draft.imageUrl) game.imageBytes = Math.max(0, game.imageBytes - imageByteSize(vote.draft.imageUrl));
      vote.status = "idle";
      vote.draft = null;
      vote.approvals.clear();
      vote.ballots.clear();
    } else if (vote.draft) {
      vote.draft.nominees = vote.draft.nominees.filter((id) => id !== actor.id);
      for (const [voterId, nomineeId] of vote.ballots) if (nomineeId === actor.id) vote.ballots.delete(voterId);
      if (!vote.draft.nominees.length) {
        if (vote.draft.imageUrl) game.imageBytes = Math.max(0, game.imageBytes - imageByteSize(vote.draft.imageUrl));
        vote.status = "idle";
        vote.draft = null;
        vote.approvals.clear();
        vote.ballots.clear();
      }
    }

    room.members.delete(actor.id);
    if (game.seenTopicSpeakers.size >= game.players.length) {
      game.seenTopicSpeakers.clear();
      game.lastTopicSpeakerId = null;
    }
    appendAudit({ playerId: actor.id, nickname: actor.nickname, ip: member?.lastIp || socket.session.ip }, "room.leave", room.id);
    if (room.hostId === actor.id) {
      const nextHost = roomPlayers(room).find((player) => !player.isBot && player.connected) || roomPlayers(room).find((player) => !player.isBot);
      if (nextHost) room.hostId = nextHost.id;
    }
    send(socket, { type: "left", gameExit: true });

    if (wasMafia) {
      game.mafiaCompletedCount = Math.max(0, game.mafiaCompletedCount - (game.mafiaCompletedById.get(actor.id) || 0));
      game.mafiaIds = game.mafiaIds.filter((id) => id !== actor.id);
      game.mafiaId = game.mafiaIds[0] || null;
      game.mafiaCount = game.mafiaIds.length;
      game.mafiaMissionTarget = game.mafiaMissionCountPerMafia * game.mafiaCount;
      game.mafiaMissions = game.mafiaMissions.filter((mission) => mission.ownerId !== actor.id);
      game.mafiaCompletedById.delete(actor.id);
      game.voteState.maxAttempts = 2 + 2 * Math.max(0, game.mafiaCount - 1);
      room.mafiaCount = game.mafiaCount;
    }
    if (!room.members.size || game.players.length <= 3) {
      disbandRoom(room);
      return;
    }
    if (wasMafia && !game.mafiaIds.length) { endGame(room, "citizen", "마피아가 모두 게임에서 나가 시민 팀이 승리했습니다."); return; }
    if (wasMafia && game.mafiaCompletedCount >= game.mafiaMissionTarget) { endGame(room, "mafia", "남은 마피아 팀이 미션 목표를 모두 완료했습니다."); return; }
    if (wasMafia) addMafiaMission(game);
    addSystemChat(room, `${actor.nickname}님이 게임에서 나갔습니다.`);
    if (vote.status === "active" && vote.ballots.size >= game.players.length) resolveVote(room);
    broadcastRoom(room);
  }

  function makeMission(game, owner, kind, cycle) {
    const isBot = Boolean(owner.isBot);
    const missionType = isBot && Math.random() < .72 ? "sayWord" : (Math.random() < .5 ? "sayWord" : "induceWord");
    const targets = game.players.filter((player) => player.id !== owner.id);
    for (let attempt = 0; attempt < 240; attempt += 1) {
      const targetId = missionType === "induceWord" && targets.length ? randomOf(targets).id : null;
      const location = missionType === "sayWord" ? randomOf(LOCATIONS) : null;
      const words = shuffle(game.topicWords).slice(0, 3);
      const signature = [missionType, location?.id || "", targetId || "", [...words].sort().join("|")].join("::");
      if (game.missionSignatures.has(signature)) continue;
      game.missionSignatures.add(signature);
      return {
        id: makeId("mission"), ownerId: owner.id, topicId: game.topicId, targetId, location, words, word: null, selectedAt: 0,
        completed: false, status: "active", cycle, kind, missionType, promptCount: 0,
      };
    }
    throw new Error("선택한 주제에서 새 미션을 만들 단어 조합이 부족합니다.");
  }
  function activeMafiaMissions(game) { return game.mafiaMissions.filter((mission) => mission.status === "active"); }
  function addMafiaMission(game) {
    for (const mafia of game.players.filter((player) => player.role === "mafia")) {
      if ((game.mafiaCompletedById.get(mafia.id) || 0) >= game.mafiaMissionCountPerMafia) continue;
      if (game.mafiaMissions.some((mission) => mission.ownerId === mafia.id && mission.status === "active")) continue;
      game.mafiaMissions.push(makeMission(game, mafia, "mafia", game.missionCycle));
    }
  }
  function issueCitizenMissions(game) {
    game.missionCycle += 1;
    for (const player of game.players.filter((item) => item.role === "citizen")) {
      const list = game.citizenMissions.get(player.id) || [];
      list.push(makeMission(game, player, "citizen", game.missionCycle));
      game.citizenMissions.set(player.id, list);
    }
  }
  function endGame(room, winner, reason) {
    const game = room.game;
    if (!game || game.ended) return;
    game.ended = true;
    game.outcome = winner;
    game.endedAt = Date.now();
    game.endReason = reason;
    for (const player of game.players) {
      const won = (player.role === "mafia" && winner === "mafia") || (player.role === "citizen" && winner === "citizen");
      if (!player.isBot) {
        if (won) player.score = (player.score || 0) + (winner === "mafia" ? 100 : 20);
        scores.set(player.id, player.score || 0);
        scoreProfiles.set(player.id, { nickname: player.nickname, avatarUrl: player.avatarUrl || null });
      }
    }
    broadcastRanking();
    for (const member of room.members.values()) appendAudit({ playerId: member.id, nickname: member.nickname, ip: member.lastIp || "unknown" }, "game.finish", room.id);
    broadcastRoom(room);
  }
  function newGame(room) {
    const topicIds = room.topicIds.slice(0, 3);
    const topicNames = topicIds.map((topicId) => TOPICS.get(topicId).name);
    const topicData = loadTopicWords(topicIds[0]);
    const members = roomPlayers(room);
    const players = members.map((member) => ({
      ...member, role: "citizen", blocks: new Set(), score: scores.get(member.id) || 0,
      nextActionAt: Date.now() + (BotEngine.catalog.find((bot) => bot.id === member.id)?.pace || 18) * 1000,
      nextPostAt: 0, voteApprovalAt: 0, suspicion: 0.2 + Math.random() * 0.3,
    }));
    const mafiaCount = Math.min(maxMafiaCount(players.length), Math.max(1, room.mafiaCount || 1));
    const mafias = shuffle(players).slice(0, mafiaCount);
    const mafiaIds = mafias.map((mafia) => mafia.id);
    for (const mafia of mafias) mafia.role = "mafia";
    const now = Date.now();
    const duration = room.durationMinutes * 60;
    room.mafiaCount = mafiaCount;
    room.mafiaMissionCount = topicMissionCount(room.durationMinutes);
    room.mafiaRerollLimit = topicRerollLimit(room.durationMinutes);
    const game = {
      players, mafiaId: mafiaIds[0], mafiaIds, mafiaCount, mafiaMissions: [], mafiaMissionCountPerMafia: room.mafiaMissionCount,
      mafiaMissionTarget: room.mafiaMissionCount * mafiaCount, mafiaCompletedById: new Map(mafiaIds.map((id) => [id, 0])),
      mafiaCompletedCount: 0, mafiaRerollLimit: room.mafiaRerollLimit, mafiaRerollsUsed: 0,
      topicIds, topicNames, topicIndex: 0, topicId: topicIds[0], topicName: topicNames[0], topicWords: topicData.words,
      topicWordSet: loadTopicWordSet(topicIds[0]), lastTopicWordAt: now, lastTopicSpeakerId: null, seenTopicSpeakers: new Set(),
      missionSignatures: new Set(), botPeerReplies: new Map(players.filter((player) => player.isBot).map((player) => [player.id, new Set()])),
      citizenMissions: new Map(), revealedMafiaMissions: new Map(), chatRooms: [], missionCycle: 0,
      imageBytes: 0, suspicion: new Map(players.map((player) => [player.id, player.suspicion])),
      nextMissionAt: now + 7 * 60_000,
      voteState: { attemptsUsed: 0, maxAttempts: 2 + 2 * (mafiaCount - 1), status: "idle", draft: null, ballots: new Map(), approvals: new Set(), startedAt: 0, endsAt: 0, lastResult: null },
      startedAt: now, endsAt: now + duration * 1000, duration, ended: false, outcome: null,
      messages: [], lastTextSignals: [],
    };
    addMafiaMission(game);
    for (const player of players.filter((item) => item.role === "citizen")) game.citizenMissions.set(player.id, [makeMission(game, player, "citizen", 0)]);
    room.game = game;
    appendAudit({ ...room.members.get(room.hostId), ip: room.members.get(room.hostId)?.lastIp }, "game.start", room.id);
    broadcastRoom(room);
  }
  function missionLocationMatches(mission, location) { return mission.location?.type === location.type && mission.location?.value === location.value; }
  function recordActivity(room, authorId, text, location) {
    const game = room.game;
    if (!text || game.ended) return;
    if (location?.type === "chat" && location.value === "general" && authorId && !game.seenTopicSpeakers.has(authorId) && containsTopicWord(game.topicWordSet, text)) {
      game.seenTopicSpeakers.add(authorId);
      game.lastTopicSpeakerId = authorId;
      game.lastTopicWordAt = Date.now();
      if (game.seenTopicSpeakers.size >= game.players.length) {
        game.seenTopicSpeakers.clear();
        game.lastTopicSpeakerId = null;
      }
    }
    const normalized = text.normalize("NFKC").toLocaleLowerCase("ko-KR");
    const all = [...activeMafiaMissions(game), ...[...game.citizenMissions.values()].flat().filter((mission) => mission.status === "active")];
    const completed = [];
    for (const mission of all) {
      if (!mission.word || !normalized.includes(mission.word.normalize("NFKC").toLocaleLowerCase("ko-KR"))) continue;
      const success = mission.missionType === "sayWord"
        ? authorId === mission.ownerId && missionLocationMatches(mission, location)
        : authorId === mission.targetId;
      if (!success) continue;
      mission.status = "completed";
      mission.completed = true;
      mission.completedAt = Date.now();
      completed.push(mission);
      if (mission.kind === "mafia") {
        game.mafiaCompletedCount += 1;
        game.mafiaCompletedById.set(mission.ownerId, (game.mafiaCompletedById.get(mission.ownerId) || 0) + 1);
      }
    }
    if (!completed.length) return;
    addMafiaMission(game);
    for (const mission of completed.filter((item) => item.kind === "citizen")) {
      const available = activeMafiaMissions(game);
      if (!available.length) continue;
      const revealed = game.revealedMafiaMissions.get(mission.ownerId) || new Set();
      const candidates = available.filter((item) => !revealed.has(item.id));
      const pick = randomOf(candidates.length ? candidates : available);
      revealed.add(pick.id);
      game.revealedMafiaMissions.set(mission.ownerId, revealed);
    }
    if (game.mafiaCompletedCount >= game.mafiaMissionTarget) endGame(room, "mafia", "마피아 팀이 시간에 비례한 비공개 미션 목표를 모두 완료했습니다.");
  }
  function gamePlayer(game, playerId) { return game.players.find((player) => player.id === playerId); }
  function retainImage(game, value, replacing = null) {
    if (value === null || value === undefined || value === "") {
      if (replacing) game.imageBytes = Math.max(0, game.imageBytes - imageByteSize(replacing));
      return null;
    }
    const imageUrl = safeImage(value);
    if (!imageUrl) actionError("사진 형식이 올바르지 않거나 파일 크기가 제한을 넘었습니다.");
    const previousBytes = replacing ? imageByteSize(replacing) : 0;
    const nextBytes = game.imageBytes - previousBytes + imageByteSize(imageUrl);
    if (nextBytes > MAX_GAME_IMAGE_BYTES) actionError("게임에서 공유할 수 있는 사진 용량을 모두 사용했습니다.");
    game.imageBytes = nextBytes;
    return imageUrl;
  }
  function pushMessage(room, player, text, channel, imageUrl = null, systemNotice = false) {
    const game = room.game;
    if (player?.isBot) text = channel === "general" ? BotEngine.topicualize(text, game.topicWords) : BotEngine.polishText(text);
    imageUrl = retainImage(game, imageUrl);
    const analysis = player && text ? BotEngine.analyzeText(text, game.players.map((item) => item.nickname)) : null;
    if (analysis?.accusation) {
      for (const nickname of analysis.directTargets) {
        const target = game.players.find((item) => item.nickname.toLocaleLowerCase("ko-KR") === nickname.toLocaleLowerCase("ko-KR"));
        if (target && target.id !== player.id) game.suspicion.set(target.id, (game.suspicion.get(target.id) || 0) + (analysis.evidence ? 1.4 : .8));
      }
    }
    const message = { id: makeId("msg"), authorId: player?.id || "system", nickname: player?.nickname || "진행 기록", avatarUrl: player?.avatarUrl || null, text, channel, imageUrl, at: Date.now(), likes: new Set(), systemNotice, analysis };
    game.messages.push(message);
    if (game.messages.length > 500) {
      const removed = game.messages.splice(0, game.messages.length - 500);
      for (const item of removed) if (item.imageUrl) game.imageBytes = Math.max(0, game.imageBytes - imageByteSize(item.imageUrl));
    }
    if (!systemNotice) recordActivity(room, player.id, text, { type: "chat", value: channel });
    return message;
  }
  function resolveVote(room) {
    const game = room.game;
    const vote = game?.voteState;
    if (!vote || vote.status !== "active") return;
    const counts = new Map(vote.draft.nominees.map((id) => [id, 0]));
    for (const nominee of vote.ballots.values()) if (counts.has(nominee)) counts.set(nominee, counts.get(nominee) + 1);
    const total = vote.ballots.size;
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = ranked[0];
    const majority = top && top[1] > total / 2;
    const tied = top && ranked[1] && top[1] === ranked[1][1];
    if (!top || !top[1] || !majority || tied) {
      vote.status = "idle";
      vote.lastResult = "다수결로 선출된 사람이 없어 투표가 무효 처리되었습니다." + (vote.attemptsUsed < vote.maxAttempts ? " 다시 투표할 수 있습니다." : " 투표 기회를 모두 사용했습니다.");
      pushMessage(room, null, vote.lastResult, "general", null, true).voteResult = true;
      broadcastRoom(room);
      return;
    }
    const elected = gamePlayer(game, top[0]);
    vote.status = "resolved";
    vote.lastResult = `${elected?.nickname || "참가자"}님이 ${top[1]}표로 선출되었습니다.`;
    pushMessage(room, null, vote.lastResult, "general", null, true).voteResult = true;
    endGame(room, elected?.role === "mafia" ? "citizen" : "mafia", elected?.role === "mafia" ? "투표에서 마피아를 지목했습니다." : "투표에서 마피아를 찾지 못했습니다.");
  }
  function actionError(message) { throw new Error(message); }

  function createRoom(socket, payload) {
    const session = socket.session;
    if (currentRoom(session.playerId)) actionError("먼저 참가 중인 방에서 나가 주세요.");
    if (rooms.size >= 500) actionError("현재 열 수 있는 방이 가득 찼습니다.");
    const name = cleanText(payload.name, 28).replace(/[\r\n\t]/g, " ") || "새 사설방";
    let id;
    do { id = `B-${crypto.randomInt(1000, 10_000)}`; } while (rooms.has(id));
    const host = { ...makeMember(session), lastIp: session.ip };
    const topicIds = Array.isArray(payload.topicIds) ? payload.topicIds.slice(0, 3) : [];
    if (topicIds.length !== 3 || topicIds.some((topicId) => !TOPICS.has(topicId) || TOPICS.get(topicId).count < MIN_TOPIC_WORDS)) actionError("단어가 충분한 주제 3개를 선택해 주세요.");
    const topicNames = topicIds.map((topicId) => TOPICS.get(topicId).name);
    const durationMinutes = 20;
    const room = {
      id, name, topicIds, topicNames, durationMinutes, mafiaCount: 1,
      mafiaMissionCount: topicMissionCount(durationMinutes), mafiaRerollLimit: topicRerollLimit(durationMinutes),
      hostId: host.id, members: new Map([[host.id, host]]), chat: [], game: null, createdAt: Date.now(),
    };
    addSystemChat(room, "사설방이 열렸습니다. 친구를 초대하거나 봇을 추가하세요.");
    rooms.set(id, room);
    appendAudit(session, "room.create", id);
    broadcastRoom(room);
  }
  function joinRoom(socket, payload) {
    const session = socket.session;
    if (currentRoom(session.playerId)) actionError("이미 다른 방에 참가 중입니다.");
    const id = String(payload.roomId || "").toUpperCase();
    const room = rooms.get(id);
    if (!room || (room.game && !room.game.ended)) actionError("방을 찾을 수 없거나 이미 게임이 시작되었습니다.");
    if (room.members.size >= MAX_PLAYERS) actionError("방 인원이 가득 찼습니다.");
    if (room.game?.ended) room.game = null;
    const member = { ...makeMember(session), lastIp: session.ip };
    room.members.set(member.id, member);
    room.mafiaCount = Math.min(maxMafiaCount(room.members.size), Math.max(1, room.mafiaCount || 1));
    addSystemChat(room, `${member.nickname}님이 참가했습니다.`);
    appendAudit(session, "room.join", room.id);
    broadcastRoom(room);
  }
  function handleGameAction(socket, room, payload) {
    const game = room.game;
    if (!game) actionError("게임이 아직 시작되지 않았습니다.");
    if (game.ended) actionError("게임이 종료되었습니다.");
    const actor = gamePlayer(game, socket.session.playerId);
    if (!actor || actor.isBot) actionError("참가자 확인에 실패했습니다.");
    const action = payload.action;
    if (actor.disconnected && action !== "rejoin") actionError("게임에서 나간 상태입니다. 대기실에서 다시 들어와 주세요.");
    const data = payload.data && typeof payload.data === "object" ? payload.data : {};
    if (action === "profile") {
      const nickname = cleanText(data.nickname, 18).replace(/[\r\n\t]/g, " ");
      if (!nickname) actionError("닉네임을 입력해 주세요.");
      actor.nickname = nickname;
      actor.avatarUrl = safeAvatar(data.avatarUrl);
      const member = room.members.get(actor.id);
      if (member) { member.nickname = actor.nickname; member.avatarUrl = actor.avatarUrl; }
      appendAudit(socket.session, "profile.nickname_change", room.id);
    } else if (action === "chat") {
      const text = cleanText(data.text, 240);
      const imageUrl = data.imageUrl || null;
      if (!text && !imageUrl) actionError("메시지 내용을 입력해 주세요.");
      const channel = String(data.channel || "general");
      if (!["general", "station", "photos"].includes(channel) && !game.chatRooms.some((item) => item.id === channel && item.memberIds.includes(actor.id))) actionError("이 채팅방에 참가하지 않았습니다.");
      pushMessage(room, actor, text, channel, imageUrl);
    } else if (action === "like") {
      const list = game.messages;
      const item = list.find((candidate) => candidate.id === data.itemId);
      if (!item || item.authorId === actor.id) actionError("좋아요를 누를 수 없습니다.");
      if (item.likes.has(actor.id)) item.likes.delete(actor.id); else item.likes.add(actor.id);
    } else if (action === "block") {
      const target = gamePlayer(game, String(data.targetId || ""));
      if (!target || target.id === actor.id) actionError("차단할 참가자를 찾을 수 없습니다.");
      if (actor.blocks.has(target.id)) actor.blocks.delete(target.id); else actor.blocks.add(target.id);
    } else if (action === "leave") {
      leaveActiveGame(room, actor, socket);
      return;
    } else if (action === "rejoin") {
      actor.disconnected = false;
    } else if (action === "chatroom.create") {
      const name = cleanText(data.name, 18).replace(/[\r\n\t]/g, " ") || "새 대화";
      const inviteIds = Array.isArray(data.memberIds) ? data.memberIds.filter((id) => gamePlayer(game, id) && id !== actor.id).slice(0, 6) : [];
      const memberIds = [...new Set([actor.id, ...inviteIds])];
      if (game.chatRooms.length >= 16) actionError("채팅방을 더 만들 수 없습니다.");
      const channel = { id: makeId("chat"), name, createdBy: actor.id, memberIds, createdAt: Date.now() };
      game.chatRooms.push(channel);
      pushMessage(room, null, `${actor.nickname}님이 ${name} 채팅방을 만들고 초대했습니다.`, channel.id, null, true);
    } else if (action === "mission.choose") {
      const mission = findOwnedMission(game, actor.id, data.missionId);
      if (!mission || mission.status !== "active" || mission.word || !mission.words.includes(data.word)) actionError("미션 단어를 선택할 수 없습니다.");
      mission.word = data.word;
      mission.selectedAt = Date.now();
    } else if (action === "mission.reroll") {
      const mission = game.mafiaMissions.find((item) => item.id === data.missionId && item.ownerId === actor.id && item.status === "active");
      if (actor.role !== "mafia" || !mission || game.mafiaRerollsUsed >= game.mafiaRerollLimit) actionError("미션을 다시 뽑을 수 없습니다.");
      mission.status = "rerolled";
      game.mafiaRerollsUsed += 1;
      game.mafiaMissions.push(makeMission(game, actor, "mafia", game.missionCycle));
    } else if (action === "vote.propose") {
      const vote = game.voteState;
      if (vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts) actionError("지금은 투표를 제안할 수 없습니다.");
      const nominees = [...new Set(Array.isArray(data.nominees) ? data.nominees.filter((id) => gamePlayer(game, id)) : [])];
      if (!nominees.length) actionError("지목 대상을 선택해 주세요.");
      const imageUrl = retainImage(game, data.imageUrl || null, vote.draft?.imageUrl || null);
      vote.draft = { proposerId: actor.id, nominees, evidenceText: cleanText(data.evidenceText, 300), imageUrl };
      vote.status = "proposal";
      vote.approvals = new Set([actor.id]);
      vote.ballots = new Map();
      vote.botApprovalAt = Date.now() + 3_000;
    } else if (action === "vote.approve") {
      const vote = game.voteState;
      if (vote.status !== "proposal" || vote.approvals.has(actor.id)) actionError("투표 제안을 승인할 수 없습니다.");
      vote.approvals.add(actor.id);
      if (vote.approvals.size >= Math.ceil(game.players.length * .4)) beginVote(room);
    } else if (action === "vote.cancel") {
      const vote = game.voteState;
      if (!["draft", "proposal"].includes(vote.status) || vote.draft?.proposerId !== actor.id) actionError("투표 제안을 취소할 수 없습니다.");
      if (vote.draft?.imageUrl) game.imageBytes = Math.max(0, game.imageBytes - imageByteSize(vote.draft.imageUrl));
      vote.status = "idle"; vote.draft = null; vote.approvals.clear();
    } else if (action === "vote.ballot") {
      const vote = game.voteState;
      if (vote.status !== "active" || vote.ballots.has(actor.id) || !vote.draft.nominees.includes(data.playerId)) actionError("투표를 접수할 수 없습니다.");
      vote.ballots.set(actor.id, data.playerId);
      if (vote.ballots.size >= game.players.length) resolveVote(room);
    } else actionError("지원하지 않는 게임 동작입니다.");
    broadcastRoom(room);
  }

  function safeAvatar(value) {
    return typeof value === "string" && /^https:\/\/[a-z\d.-]+\.googleusercontent\.com\//i.test(value) ? value.slice(0, 800) : null;
  }
  function findOwnedMission(game, ownerId, missionId) {
    return [...game.mafiaMissions, ...(game.citizenMissions.get(ownerId) || [])].find((item) => item.id === missionId && item.ownerId === ownerId);
  }
  function beginVote(room) {
    const game = room.game;
    const vote = game.voteState;
    if (vote.status !== "proposal" || vote.approvals.size < Math.ceil(game.players.length * .4)) return;
    vote.status = "active";
    vote.attemptsUsed += 1;
    vote.startedAt = Date.now();
    vote.endsAt = Date.now() + 120_000;
    vote.ballots = new Map();
    pushMessage(room, null, "", "general", null, true).voteAnnouncement = true;
    broadcastRoom(room);
  }

  function botChat(room, bot, text, channel = "general") {
    if (!room.game || room.game.ended) return;
    return pushMessage(room, bot, text, channel);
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
  function botVoteChoice(game, bot, vote) {
    const mafiaTargets = new Set(game.players.filter((player) => player.role === "mafia").map((player) => player.id));
    let candidates = vote.draft.nominees.filter((id) => bot.role !== "mafia" || !mafiaTargets.has(id));
    if (!candidates.length) candidates = vote.draft.nominees;
    const best = [...candidates].sort((a, b) => (game.suspicion.get(b) || 0) - (game.suspicion.get(a) || 0))[0];
    return Math.random() < .78 ? best : randomOf(candidates);
  }
  function botTick(room, now) {
    const game = room.game;
    if (!game || game.ended) return false;
    let changed = false;
    if (now - game.lastTopicWordAt >= 20_000) {
      const topicBot = game.players.find((player) => player.isBot && !game.seenTopicSpeakers.has(player.id));
      if (topicBot) {
        const word = randomOf(game.topicWords.filter((item) => String(item).replace(/[^\p{L}\p{N}]/gu, "").length >= 2));
        if (word) {
          botChat(room, topicBot, `“${word}”에 대해 얘기해 볼까요? 지금 떠오르는 생각이 궁금해요.`);
          topicBot.nextActionAt = now + Math.max(8_000, (BotEngine.catalog.find((item) => item.id === topicBot.id)?.pace || 18) * 1000);
          changed = true;
        }
      }
    }
    const vote = game.voteState;
    if (vote.status === "proposal") {
      const botApprover = game.players.find((player) => player.isBot && !vote.approvals.has(player.id) && (!vote.botApprovalAt || now >= vote.botApprovalAt));
      if (botApprover) {
        vote.approvals.add(botApprover.id);
        vote.botApprovalAt = now + 2_500;
        if (vote.approvals.size >= Math.ceil(game.players.length * .4)) beginVote(room);
        changed = true;
      }
    }
    if (vote.status === "active") {
      const botVoter = game.players.find((player) => player.isBot && !vote.ballots.has(player.id) && player.nextActionAt <= now);
      if (botVoter) {
        vote.ballots.set(botVoter.id, botVoteChoice(game, botVoter, vote));
        botVoter.nextActionAt = now + 4_000;
        if (vote.ballots.size >= game.players.length) resolveVote(room);
        changed = true;
      }
    }
    for (const bot of game.players.filter((player) => player.isBot && player.nextActionAt <= now)) {
      bot.nextActionAt = now + Math.max(8_000, (BotEngine.catalog.find((item) => item.id === bot.id)?.pace || 18) * (0.8 + Math.random()) * 1000);
      const catalog = BotEngine.catalog.find((item) => item.id === bot.id);
      const peerMessage = Math.random() < .62 ? findBotPeerMessage(game, bot) : null;
      if (peerMessage && catalog) {
        const peerMention = peerMessage.analysis?.accusation ? (peerMessage.analysis.directTargets || [])
          .map((nickname) => game.players.find((player) => player.nickname === nickname))
          .find((player) => player && player.id !== bot.id && player.id !== peerMessage.authorId) : null;
        const suspect = peerMention || [...game.players]
          .filter((player) => player.id !== bot.id)
          .sort((a, b) => (game.suspicion.get(b.id) || 0) - (game.suspicion.get(a.id) || 0))[0];
        const opinion = BotEngine.decide({
          bot: catalog,
          role: bot.role,
          messages: game.messages,
          blockedAuthorIds: [],
          stress: 0,
          suspectId: suspect?.id || null,
          suspectNickname: suspect?.nickname || "그분",
          suspectScore: game.suspicion.get(suspect?.id) || 0,
          peerSuspectNickname: peerMention?.nickname || "",
          botPeerMessage: { id: peerMessage.id, authorId: peerMessage.authorId, nickname: peerMessage.nickname, at: peerMessage.at },
          elapsedSeconds: Math.floor((now - game.startedAt) / 1000),
          isLastTurn: now >= game.endsAt - 15_000,
        });
        if (opinion.botConversation) {
          botChat(room, bot, opinion.text, "general");
          rememberBotPeerReply(game, bot.id, opinion.replyToMessageId);
          changed = true;
          continue;
        }
      }
      const targetedMission = [...activeMafiaMissions(game), ...[...game.citizenMissions.values()].flat().filter((item) => item.status === "active")]
        .find((item) => item.targetId === bot.id && item.word);
      if (targetedMission && Math.random() < .5) {
        botChat(room, bot, `“${targetedMission.word}”에 관한 얘기군요. ${randomOf(catalog?.voice || ["조금 더 들어보고 싶어요."])}`);
        changed = true;
        continue;
      }
      const owned = bot.role === "mafia" ? activeMafiaMissions(game).filter((item) => item.ownerId === bot.id) : (game.citizenMissions.get(bot.id) || []).filter((item) => item.status === "active");
      const mission = owned.find((item) => !item.word) || owned[0];
      if (mission && !mission.word) mission.word = randomOf(mission.words);
      if (mission?.missionType === "sayWord" && mission.word && Math.random() < .55) {
        const text = BotEngine.topicualize(randomOf(catalog?.voice || [""]), [mission.word]);
        botChat(room, bot, text, mission.location?.value || "general");
      } else if (mission?.missionType === "induceWord" && mission.word) {
        const targetName = game.players.find((item) => item.id === mission.targetId)?.nickname || "";
        const text = targetName + " " + BotEngine.topicualize(randomOf(catalog?.voice || [""]), [mission.word]);
        botChat(room, bot, text);
      } else {
        botChat(room, bot, BotEngine.polishText(randomOf(catalog?.voice || [""])));
      }
      changed = true;
    }
    return changed;
  }

  function changeTopicChapter(room, nextIndex) {
    const game = room.game;
    if (!game || nextIndex === game.topicIndex) return;
    for (const mission of [...game.mafiaMissions, ...[...game.citizenMissions.values()].flat()]) {
      if (mission.status === "active") mission.status = "expired";
    }
    game.topicIndex = nextIndex;
    game.topicId = game.topicIds[nextIndex];
    game.topicName = game.topicNames[nextIndex];
    game.topicWords = loadTopicWords(game.topicId).words;
    game.topicWordSet = loadTopicWordSet(game.topicId);
    game.lastTopicWordAt = Date.now();
    game.lastTopicSpeakerId = null;
    game.seenTopicSpeakers.clear();
    game.missionCycle += 1;
    addMafiaMission(game);
    for (const player of game.players.filter((item) => item.role === "citizen")) {
      const missions = game.citizenMissions.get(player.id) || [];
      missions.push(makeMission(game, player, "citizen", game.missionCycle));
      game.citizenMissions.set(player.id, missions);
    }
    pushMessage(room, null, `대화 주제가 ${game.topicName}(으)로 바뀌었습니다.`, "general", null, true);
  }

  function tick() {
    const now = Date.now();
    if (rateWindows.size > 10_000) {
      for (const [id, stamps] of rateWindows) if (!stamps.some((stamp) => now - stamp < 10_000)) rateWindows.delete(id);
    }
    if (sessionRateWindows.size > 5_000) {
      for (const [id, stamps] of sessionRateWindows) if (!stamps.some((stamp) => now - stamp < 60_000)) sessionRateWindows.delete(id);
    }
    for (const room of rooms.values()) {
      const game = room.game;
      if (!game || game.ended) continue;
      let changed = false;
      if (now >= game.endsAt) { endGame(room, "citizen", "제한 시간이 끝나 시민 팀이 승리했습니다."); continue; }
      const chapterLength = Math.max(1, (game.endsAt - game.startedAt) / game.topicIds.length);
      const topicIndex = Math.min(game.topicIds.length - 1, Math.floor((now - game.startedAt) / chapterLength));
      if (topicIndex !== game.topicIndex) { changeTopicChapter(room, topicIndex); changed = true; }
      if (now - game.lastTopicWordAt >= TOPIC_WORD_DEADLINE_MS) { endGame(room, "draw", "게임 흐름이 종료되었습니다."); continue; }
      if (now >= game.nextMissionAt) {
        issueCitizenMissions(game);
        game.nextMissionAt += 7 * 60_000;
        changed = true;
      }
      if (game.voteState.status === "active" && now >= game.voteState.endsAt) { resolveVote(room); changed = true; }
      if (botTick(room, now)) changed = true;
      if (changed) broadcastRoom(room);
    }
  }
  const timer = setInterval(tick, 1000);
  timer.unref();

  function handleMessage(socket, input) {
    if (!input || typeof input !== "object" || typeof input.type !== "string") return;
    const session = socket.session;
    if (!rateAllowed(session.playerId)) { sendError(socket, "요청이 너무 빠릅니다.", input.requestId); return; }
    try {
      if (input.type === "heartbeat") { send(socket, { type: "pong", at: Date.now() }); return; }
      if (input.type === "rooms.list") {
        send(socket, { type: "rooms", rooms: publicRooms() });
        send(socket, { type: "ranking", ranking: publicRanking() });
        return;
      }
      if (input.type === "profile.update") {
        const nickname = cleanText(input.nickname, 18).replace(/[\r\n\t]/g, " ") || "게스트";
        session.nickname = nickname;
        session.avatarUrl = safeAvatar(input.avatarUrl);
        scoreProfiles.set(session.playerId, { nickname, avatarUrl: session.avatarUrl });
        const room = currentRoom(session.playerId);
        if (room) {
          const member = room.members.get(session.playerId);
          member.nickname = nickname; member.avatarUrl = session.avatarUrl;
          const player = room.game && gamePlayer(room.game, session.playerId);
          if (player) { player.nickname = nickname; player.avatarUrl = session.avatarUrl; }
          broadcastRoom(room);
        }
        broadcastRanking();
        return;
      }
      if (input.type === "room.create") { createRoom(socket, input); return; }
      if (input.type === "room.join") { joinRoom(socket, input); return; }
      if (input.type === "room.leave") {
        const room = requireRoom(socket);
        if (room.game && !room.game.ended) actionError("게임이 진행 중입니다. 게임 화면의 나가기 버튼으로 나와 주세요.");
        appendAudit(session, "room.leave", room.id);
        leaveRoom(room, session.playerId);
        send(socket, { type: "left" });
        return;
      }
      const room = requireRoom(socket);
      if (input.type === "room.chat") {
        const text = cleanText(input.text, 160);
        if (!text) return;
        room.chat.push({ nickname: room.members.get(session.playerId).nickname, text, at: Date.now() });
        if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
        broadcastRoom(room);
      } else if (input.type === "room.settings") {
        requireHost(socket, room);
        if (room.game) actionError("게임이 시작된 뒤에는 설정을 바꿀 수 없습니다.");
        room.durationMinutes = Math.min(60, Math.max(10, Number(input.durationMinutes) || 20));
        room.mafiaMissionCount = topicMissionCount(room.durationMinutes);
        room.mafiaRerollLimit = topicRerollLimit(room.durationMinutes);
        room.mafiaCount = Math.min(maxMafiaCount(room.members.size), Math.max(1, Number(input.mafiaCount) || 1));
        broadcastRoom(room);
      } else if (input.type === "room.bot.add") {
        requireHost(socket, room);
        if (room.game || room.members.size >= MAX_PLAYERS) actionError("봇을 추가할 수 없습니다.");
        const used = new Set(roomPlayers(room).filter((member) => member.isBot).map((member) => member.id));
        const available = BotEngine.catalog.filter((bot) => !used.has(bot.id));
        if (!available.length) actionError("추가할 봇이 없습니다.");
        const profile = randomOf(available);
        room.members.set(profile.id, { id: profile.id, nickname: profile.nickname, avatarUrl: null, isBot: true, style: profile.style, connected: true });
        addSystemChat(room, `${profile.nickname} 봇이 참가했습니다. (${profile.style})`);
        broadcastRoom(room);
      } else if (input.type === "room.host.transfer") {
        requireHost(socket, room);
        const nextHost = room.members.get(input.playerId);
        if (!nextHost || nextHost.isBot) actionError("온라인 플레이어에게만 방장을 넘길 수 있습니다.");
        room.hostId = nextHost.id;
        addSystemChat(room, `${nextHost.nickname}님이 방장이 되었습니다.`);
        appendAudit(session, "room.host_transfer", room.id);
        broadcastRoom(room);
      } else if (input.type === "room.disband") {
        requireHost(socket, room);
        disbandRoom(room, session);
      } else if (input.type === "game.start") {
        requireHost(socket, room);
        if (room.game && !room.game.ended) actionError("게임이 이미 진행 중입니다.");
        if (room.members.size < 3) actionError("게임을 시작하려면 참가자와 봇을 합쳐 3명 이상이어야 합니다.");
        newGame(room);
      } else if (input.type === "game.action") {
        handleGameAction(socket, room, input);
      } else actionError("지원하지 않는 요청입니다.");
    } catch (error) {
      sendError(socket, error.message || "요청을 처리하지 못했습니다.", input.requestId);
    }
  }

  function attach(server) {
    server.on("upgrade", (req, socket, head) => {
      let url;
      try { url = new URL(req.url, `http://${req.headers.host || "localhost"}`); }
      catch { socket.destroy(); return; }
      if (url.pathname !== "/ws") { socket.destroy(); return; }
      if (!sameOrigin(req)) { socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"); socket.destroy(); return; }
      const session = activeSession(req);
      if (!session) { socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n"); socket.destroy(); return; }
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.session = session;
        wss.emit("connection", ws, req);
      });
    });
    wss.on("connection", (socket) => {
      const playerId = socket.session.playerId;
      const previous = sockets.get(playerId);
      if (previous && previous !== socket) previous.close(4001, "replaced by another connection");
      sockets.set(playerId, socket);
      const room = currentRoom(playerId);
      appendAudit(socket.session, "session.join", room?.id || null);
      if (room) {
        const member = room.members.get(playerId);
        member.connected = true; member.lastIp = socket.session.ip;
        const currentHost = room.members.get(room.hostId);
        if (currentHost && !currentHost.connected && !member.isBot) room.hostId = member.id;
        broadcastRoom(room);
        sendSnapshot(room, playerId);
      }
      send(socket, { type: "ready", player: { id: playerId, nickname: socket.session.nickname, avatarUrl: socket.session.avatarUrl } });
      send(socket, { type: "rooms", rooms: publicRooms() });
      send(socket, { type: "ranking", ranking: publicRanking() });
      socket.on("message", (buffer) => {
        let input;
        try { input = JSON.parse(buffer.toString("utf8")); }
        catch { sendError(socket, "메시지 형식이 올바르지 않습니다."); return; }
        handleMessage(socket, input);
      });
      socket.on("close", () => {
        const wasCurrent = sockets.get(playerId) === socket;
        if (!wasCurrent) return;
        sockets.delete(playerId);
        const current = currentRoom(playerId);
        appendAudit(socket.session, "session.leave", current?.id || null);
        if (!current) return;
        const member = current.members.get(playerId);
        if (member) member.connected = false;
        if (current.hostId === playerId) {
          const nextHost = roomPlayers(current).find((item) => !item.isBot && item.connected);
          if (nextHost) {
            current.hostId = nextHost.id;
            addSystemChat(current, `${nextHost.nickname}님이 방장을 이어받았습니다.`);
          }
        }
        broadcastRoom(current);
        const capturedRoomId = current.id;
        setTimeout(() => {
          const stillRoom = rooms.get(capturedRoomId);
          if (!stillRoom || sockets.has(playerId) || stillRoom.game) return;
          leaveRoom(stillRoom, playerId, "연결이 끊어져 방을 나갔습니다.");
        }, 45_000).unref();
      });
      socket.on("error", () => {});
    });
  }

  return { handleHttp, attach };
}

module.exports = { createOnlineMultiplayer };
