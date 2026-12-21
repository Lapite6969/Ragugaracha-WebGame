"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { WebSocketServer, WebSocket } = require("ws");
const BotEngine = require("./bot-engine.js");

const SESSION_COOKIE = "raku_play";
const SESSION_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const MAX_FRAME_BYTES = 3 * 1024 * 1024;
const MAX_PLAYERS = 30;
const SKIP_BALLOT = "__skip__";
const TOPIC_WORDS_DIR = path.join(__dirname, "assets", "topic-words");
const DEFAULT_TOPIC_IDS = ["topic-015"];
const TOPIC_CATALOG = (() => {
  try {
    const catalog = JSON.parse(fs.readFileSync(path.join(TOPIC_WORDS_DIR, "index.json"), "utf8"));
    return (Array.isArray(catalog.topics) ? catalog.topics : []).filter((topic) => topic && /^topic-\d{3}$/.test(topic.id) && Number(topic.count) > 0);
  } catch { return []; }
})();
const TOPIC_BY_ID = new Map(TOPIC_CATALOG.map((topic) => [topic.id, topic]));

function makeId(prefix) { return `${prefix}_${crypto.randomBytes(9).toString("base64url")}`; }
function cleanText(value, max) { return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : ""; }
function maxMafiaCount(playerCount) { return Math.max(1, Math.min(5, Math.floor(playerCount / 5))); }
function randomOf(values) { return values[Math.floor(Math.random() * values.length)]; }
function normalizeTopicIds(values) {
  const selected = Array.isArray(values) ? [...new Set(values.filter((id) => typeof id === "string" && TOPIC_BY_ID.has(id)))] : [];
  return selected.length ? selected : [...DEFAULT_TOPIC_IDS];
}
function topicNamesFor(ids) { return normalizeTopicIds(ids).map((id) => TOPIC_BY_ID.get(id)?.name).filter(Boolean); }
function topicSummaryFor(ids) {
  const names = topicNamesFor(ids);
  return `${names.slice(0, 2).join(" · ")}${names.length > 2 ? ` 외 ${names.length - 2}개` : ""}`;
}
function topicWordsFor(ids) {
  const words = new Set();
  for (const id of normalizeTopicIds(ids)) {
    try {
      const topic = JSON.parse(fs.readFileSync(path.join(TOPIC_WORDS_DIR, `${id}.json`), "utf8"));
      if (topic.id !== id || !Array.isArray(topic.words)) continue;
      for (const word of topic.words) if (typeof word === "string" && word.trim()) words.add(word.trim());
    } catch { /* an unavailable selected topic does not interrupt game startup */ }
  }
  return words.size ? [...words] : ["영수증", "막차", "유리병", "분실물", "라디오"];
}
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
      topicName: topicSummaryFor(room.topicIds), topicNames: topicNamesFor(room.topicIds), mafiaCount: room.mafiaCount,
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
  function postsVisibleTo(game, viewerId) {
    return game.phase === "prep" ? game.posts.filter((post) => post.authorId === viewerId) : game.posts;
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
        topicIds: [...room.topicIds], topicNames: topicNamesFor(room.topicIds), topicName: topicSummaryFor(room.topicIds), mafiaCount: room.mafiaCount,
        members, chat: room.chat.slice(-80), gameActive: Boolean(room.game && !room.game.ended),
      },
      game: null,
      currentUser: { id: viewerId, nickname: room.members.get(viewerId)?.nickname || "게스트", avatarUrl: room.members.get(viewerId)?.avatarUrl || null },
    };
    const game = room.game;
    if (!game) return snapshot;
    const own = game.players.find((player) => player.id === viewerId);
    const ended = game.ended;
    const vote = game.voteState;
    const safeVote = {
      ...structuredClone({ ...vote, ballots: undefined, approvals: undefined, eligibleVoterIds: undefined }),
      ballots: maskedMap(vote.ballots, viewerId),
      approvals: maskedSet(vote.approvals, viewerId),
      voterCount: (vote.eligibleVoterIds || []).filter((id) => gamePlayer(game, id)?.alive).length,
      seconds: vote.status === "active" ? Math.max(0, Math.ceil((vote.endsAt - Date.now()) / 1000)) : 0,
    };
    const safePlayers = game.players.map((player) => ({
      id: player.id, nickname: player.nickname, avatarUrl: player.avatarUrl || null, isBot: player.isBot,
      style: player.style || "플레이어", role: ended || player.id === viewerId ? player.role : "unknown",
      alive: Boolean(player.alive), spectating: Boolean(player.spectating || !player.alive), blocks: new Set(player.id === viewerId ? player.blocks : []), score: player.score || 0, disconnected: Boolean(player.disconnected),
    }));
    const now = Date.now();
    const pageIndex = game.postPageByViewer.get(viewerId) || 0;
    const visiblePosts = postsVisibleTo(game, viewerId);
    const pageEnd = Math.max(0, visiblePosts.length - pageIndex * 100);
    const pageStart = Math.max(0, pageEnd - 100);
    const posts = visiblePosts.slice(pageStart, pageEnd).map((post) => {
      const viewers = [...post.views.entries()].filter(([id, at]) => {
        const viewer = gamePlayer(game, id);
        return now - at <= 180_000 && viewer?.alive && viewer.role === "citizen";
      }).map(([id, at]) => ({ id, nickname: gamePlayer(game, id)?.nickname || "참가자", secondsAgo: Math.max(0, Math.floor((now - at) / 1000)) }));
      return { id: post.id, authorId: post.authorId, nickname: post.nickname, avatarUrl: post.avatarUrl || null, text: post.text,
        at: post.at, autoGenerated: Boolean(post.autoGenerated), viewCount: viewers.length, viewers: own?.role === "mafia" && post.authorId === viewerId ? viewers : undefined,
        opened: post.views.has(viewerId) };
    });
    const ownCounts = new Map(game.inquiryCounts.get(viewerId) || []);
    const assassinationTargets = own?.role === "mafia" ? [...new Map(game.posts.flatMap((post) => {
      if (post.authorId !== viewerId) return [];
      return [...post.views.entries()].flatMap(([id, viewedAt]) => {
        const reader = gamePlayer(game, id);
        return now - viewedAt <= 180_000 && reader?.alive && reader.role === "citizen" ? [[id, { id, nickname: reader.nickname, secondsAgo: Math.max(0, Math.floor((now - viewedAt) / 1000)) }]] : [];
      });
    })).values()] : [];
    snapshot.game = {
      players: safePlayers,
      mafiaId: own?.role === "mafia" || ended ? game.mafiaId : null,
      mafiaIds: own?.role === "mafia" || ended ? game.mafiaIds : [],
      mafiaCount: game.mafiaIds.length,
      phase: game.phase, prepSeconds: game.phase === "prep" ? Math.max(0, Math.ceil((game.prepEndsAt - now) / 1000)) : 0,
      assassinationReadyAt: game.liveStartedAt ? game.liveStartedAt + 60_000 : 0,
      assassinationCooldownSeconds: game.phase === "live" && game.liveStartedAt ? Math.max(0, Math.ceil((game.liveStartedAt + 60_000 - now) / 1000)) : 0,
      topicIds: [...game.topicIds], topicNames: [...game.topicNames],
      mafiaKeyword: own?.role === "mafia" ? own.mafiaKeyword : null,
      posts, postCount: visiblePosts.length, postPageIndex: pageIndex, postHasOlder: pageStart > 0,
      deaths: game.deaths.map(({ id, nickname, at, clue }) => ({ id, nickname, at, clue: clue ? structuredClone(clue) : null })),
      pendingAssassination: own?.role === "mafia" ? game.pendingAssassinations.filter((kill) => kill.mafiaId === viewerId).map((kill) => ({ targetId: kill.targetId, nickname: gamePlayer(game, kill.targetId)?.nickname || "참가자", seconds: Math.max(0, Math.ceil((kill.dueAt - now) / 1000)) })) : [],
      assassinationTargets,
      inquiryCounts: ownCounts,
      inquiries: structuredClone(game.inquiries.get(viewerId) || []),
      identityCheck: structuredClone(game.identityChecks.get(viewerId) || null),
      identityCheckUsed: game.identityChecks.has(viewerId),
      systemMessages: structuredClone((game.privateSystemMessages.get(viewerId) || []).slice(-12)),
      voteChat: vote.status === "active" ? structuredClone(game.voteChat.slice(-80)) : [],
      voteQuorum: game.voteQuorum, voteState: safeVote,
      startedAt: game.startedAt, liveStartedAt: game.liveStartedAt, duration: game.duration,
      seconds: game.phase === "live" ? Math.max(0, Math.ceil((game.endsAt - now) / 1000)) : Math.max(0, Math.ceil((game.prepEndsAt - now) / 1000)),
      ended: game.ended, outcome: game.outcome, endReason: game.endReason || "",
      blocksByPlayer: new Map([[viewerId, new Set(own?.blocks || [])]]),
      suspicion: new Map(), messages: [], lastTextSignals: [],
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
    for (const player of game.players) player.blocks.delete(actor.id);

    const vote = game.voteState;
    vote.approvals.delete(actor.id);
    vote.ballots.delete(actor.id);
    vote.eligibleVoterIds = (vote.eligibleVoterIds || []).filter((id) => id !== actor.id);
    if (vote.draft?.nominees) {
      vote.draft.nominees = vote.draft.nominees.filter((id) => id !== actor.id);
      for (const [voterId, nomineeId] of vote.ballots) if (nomineeId === actor.id) vote.ballots.delete(voterId);
    }

    room.members.delete(actor.id);
    appendAudit({ playerId: actor.id, nickname: actor.nickname, ip: member?.lastIp || socket.session.ip }, "room.leave", room.id);
    if (room.hostId === actor.id) {
      const nextHost = roomPlayers(room).find((player) => !player.isBot && player.connected) || roomPlayers(room).find((player) => !player.isBot);
      if (nextHost) room.hostId = nextHost.id;
    }
    send(socket, { type: "left", gameExit: true });

    if (wasMafia) {
      game.mafiaIds = game.mafiaIds.filter((id) => id !== actor.id);
      game.mafiaId = game.mafiaIds[0] || null;
      game.mafiaCount = game.mafiaIds.length;
      game.voteState.maxAttempts = 2 + 2 * Math.max(0, game.mafiaCount - 1);
      room.mafiaCount = game.mafiaCount;
    }
    if (vote.status === "proposal" && vote.approvals.size >= game.voteQuorum) beginVote(room);
    if (!room.members.size || game.players.length <= 3) {
      disbandRoom(room);
      return;
    }
    if (wasMafia && !game.mafiaIds.length) { endGame(room, "citizen", "마피아가 모두 게임에서 나가 시민 팀이 승리했습니다."); return; }
    if (game.phase === "live" && livingPlayers(game).length < game.voteQuorum) { endGame(room, "mafia", "생존 인원이 투표 개시 기준보다 적어졌습니다."); return; }
    addSystemChat(room, `${actor.nickname}님이 게임에서 나갔습니다.`);
    if (vote.status === "active" && vote.ballots.size >= livingPlayers(game).length) resolveVote(room);
    broadcastRoom(room);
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
  function checkTeamVictory(room, trigger) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "live") return false;
    const living = livingPlayers(game);
    const mafiaCount = living.filter((player) => player.role === "mafia").length;
    const citizenCount = living.length - mafiaCount;
    if (!mafiaCount) {
      endGame(room, "citizen", trigger || "모든 마피아가 탈락해 시민 팀이 승리했습니다.");
      return true;
    }
    if (mafiaCount >= citizenCount) {
      endGame(room, "mafia", trigger || "생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.");
      return true;
    }
    if (living.length < game.voteQuorum) {
      endGame(room, "mafia", "생존 인원이 투표 개시 기준보다 적어졌습니다.");
      return true;
    }
    return false;
  }
  function newGame(room) {
    const members = roomPlayers(room);
    const now = Date.now();
    const botPostScale = Math.max(1, members.length / 5);
    const players = members.map((member) => ({
      ...member, role: "citizen", alive: true, spectating: false, blocks: new Set(), score: scores.get(member.id) || 0,
      nextActionAt: member.isBot ? now + crypto.randomInt(2_000, 18_000) : Number.MAX_SAFE_INTEGER,
      nextPostAt: member.isBot ? now + Math.round(crypto.randomInt(2_000, 18_000) * botPostScale) : 0,
    }));
    const mafiaCount = Math.min(maxMafiaCount(players.length), Math.max(1, room.mafiaCount || 1));
    const mafias = shuffle(players).slice(0, mafiaCount);
    const mafiaIds = mafias.map((mafia) => mafia.id);
    for (const mafia of mafias) mafia.role = "mafia";
    const totalDuration = room.durationMinutes * 60;
    const prepDuration = Math.round(totalDuration * .15);
    const duration = totalDuration - prepDuration;
    room.mafiaCount = mafiaCount;
    const keywords = shuffle(topicWordsFor(room.topicIds));
    mafias.forEach((mafia, index) => { mafia.mafiaKeyword = keywords[index] || randomOf(keywords); });
    const prepEndsAt = now + prepDuration * 1000;
    const game = {
      players, mafiaId: mafiaIds[0], mafiaIds, mafiaCount,
      phase: "prep", startedAt: now, prepEndsAt, prepDuration, liveStartedAt: 0, endsAt: now + totalDuration * 1000, duration,
      topicIds: [...room.topicIds], topicNames: topicNamesFor(room.topicIds), topicWordSample: keywords.slice(0, 256),
      posts: [], postPageByViewer: new Map(), viewEvents: new Map(), deaths: [], pendingAssassinations: [], victimViewedPosts: new Map(),
      inquiryCounts: new Map(), inquiries: new Map(), identityChecks: new Map(), privateSystemMessages: new Map(), voteChat: [],
      voteQuorum: Math.ceil(players.length * .4),
      voteState: { attemptsUsed: 0, maxAttempts: 2 + 2 * (mafiaCount - 1), status: "idle", draft: null, ballots: new Map(), approvals: new Set(), eligibleVoterIds: [], startedAt: 0, endsAt: 0, lastResult: null },
      ended: false, outcome: null,
    };
    room.game = game;
    appendAudit({ ...room.members.get(room.hostId), ip: room.members.get(room.hostId)?.lastIp }, "game.start", room.id);
    broadcastRoom(room);
  }

  function livingPlayers(game) { return game.players.filter((player) => player.alive); }
  function beginLive(room) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "prep") return;
    game.phase = "live";
    game.liveStartedAt = Date.now();
    game.endsAt = game.liveStartedAt + game.duration * 1000;
  }
  function createPost(game, player, text, autoGenerated = false) {
    if (player.isBot) {
      const sameAuthorPosts = game.posts.filter((post) => post.authorId === player.id);
      if (sameAuthorPosts.some((post) => post.text === text)) {
        const suffixes = [
          "나중에 다시 확인할 수 있도록 적어 둔다.", "오늘의 기록으로 남겨 둔다.",
          "생각이 나서 짧게 메모했다.", "다음에 참고하려고 저장해 두었다.",
          "잠깐 떠올라서 기록해 두었다.", "시간이 날 때 다시 읽어 보려고 한다.",
          "오늘 있었던 일에 덧붙여 적었다.", "잊기 전에 한 번 더 정리해 둔다.",
        ];
        const existing = new Set(sameAuthorPosts.map((post) => post.text));
        const suffix = suffixes.find((item) => !existing.has(`${text} ${item}`)) || `기록 ${sameAuthorPosts.length + 1}번째로 남긴다.`;
        text = `${text} ${suffix}`;
      }
    }
    for (const id of game.postPageByViewer.keys()) game.postPageByViewer.set(id, 0);
    const post = { id: makeId("post"), authorId: player.id, nickname: player.nickname, avatarUrl: player.avatarUrl || null, text, at: Date.now(), autoGenerated, views: new Map(), likes: new Set() };
    game.posts.push(post);
    return post;
  }
  const fillerPostLines = [
    "오늘은 평소보다 조금 일찍 나와서 천천히 걸어 다녔다.", "저녁 먹고 나서 미뤄 둔 정리를 조금 했다.",
    "아침에 본 장면이 생각보다 오래 기억에 남는다.", "잠깐 쉬려고 앉았는데 시간이 꽤 지나 있었다.",
    "필요한 걸 적어 두고 하나씩 확인해 보기로 했다.", "오늘 날씨가 괜찮아서 집까지 걸어왔다.",
    "오래 찾던 물건을 서랍 안에서 겨우 발견했다.", "저녁에는 조용한 곳에서 잠깐 생각을 정리했다.",
    "별일 없는 하루였지만 기록해 두면 나중에 기억나겠지.", "점심시간에 들은 이야기가 재미있어서 메모해 둔다.",
    "할 일이 많아 보여도 하나씩 하면 금방 끝날 것 같다.", "평소와 다른 길로 돌아왔더니 새로운 가게가 보였다.",
    "오늘은 알림을 잠깐 꺼 두고 할 일에 집중했다.", "나중에 다시 볼 만한 내용을 따로 정리해 놓았다.",
    "약속 시간을 다시 확인하고 조금 여유 있게 출발했다.", "집에 와서 물 한 잔 마시고 잠깐 쉬었다.",
    "기억이 흐려지기 전에 오늘 있었던 일을 짧게 적어 둔다.", "오랜만에 연락 온 사람과 이런저런 얘기를 나눴다.",
    "생각보다 시간이 빨리 지나가서 일정을 다시 확인했다.", "오늘은 작은 일 하나를 끝내고 나니 마음이 놓였다.",
  ];
  function createPrepFillerPost(game, player, includeMafiaKeyword = false) {
    const profile = player.isBot ? BotEngine.catalog.find((bot) => bot.id === player.id) : null;
    const options = [...(profile?.postVoice || []), ...fillerPostLines].filter((candidate) => !game.posts.some((post) => post.authorId === player.id && post.text === candidate));
    let text = randomOf(options.length ? options : fillerPostLines);
    if (includeMafiaKeyword && player.mafiaKeyword) {
      const keywordLine = randomOf([
        `메모에 ${player.mafiaKeyword}라고 적혀 있어 무슨 내용인지 다시 확인했다.`,
        `오늘은 ${player.mafiaKeyword} 이야기가 계속 생각나서 짧게 남긴다.`,
        `아까 본 ${player.mafiaKeyword} 관련 문구를 잊기 전에 적어 둔다.`,
      ]);
      text = `${text} ${keywordLine}`;
    }
    return createPost(game, player, player.isBot ? BotEngine.topicualize(text, game.topicWordSample) : text, true);
  }
  function completePrepPosts(game) {
    const countPosts = (player) => game.posts.filter((post) => post.authorId === player.id).length;
    const shouldFillToFive = game.players.some((player) => countPosts(player) < 3);
    for (const player of game.players) {
      let count = countPosts(player);
      const targetCount = shouldFillToFive ? Math.max(5, count) : count;
      let hasKeyword = player.role !== "mafia" || game.posts.some((post) => post.authorId === player.id && post.text.includes(player.mafiaKeyword));
      while (count < targetCount) {
        const addKeyword = player.role === "mafia" && !hasKeyword;
        const post = createPrepFillerPost(game, player, addKeyword);
        hasKeyword ||= player.role === "mafia" && post.text.includes(player.mafiaKeyword);
        count += 1;
      }
      if (player.role === "mafia" && !hasKeyword) createPrepFillerPost(game, player, true);
    }
  }
  function prepPostsReady(game) {
    if (!game.players.length) return false;
    const counts = new Map(game.players.map((player) => [player.id, 0]));
    for (const post of game.posts) if (counts.has(post.authorId)) counts.set(post.authorId, counts.get(post.authorId) + 1);
    return game.players.every((player) => counts.get(player.id) >= 3);
  }
  function advancePrepIfReady(room) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "prep" || !prepPostsReady(game)) return false;
    completePrepPosts(game);
    beginLive(room);
    return true;
  }
  function openPost(game, viewer, post) {
    if (post.authorId === viewer.id || post.views.has(viewer.id)) return;
    const at = Date.now();
    post.views.set(viewer.id, at);
    const history = game.viewEvents.get(viewer.id) || [];
    history.push({ postId: post.id, at });
    game.viewEvents.set(viewer.id, history.slice(-120));
  }
  function createDeathClue(game, victim, deathAt) {
    const windowStart = deathAt - 9 * 60_000;
    const windowEnd = deathAt - 6 * 60_000;
    const candidates = [];
    const inWindow = (at) => Number.isFinite(at) && at >= windowStart && at <= windowEnd;

    for (const inquiry of game.inquiries.get(victim.id) || []) {
      if (!inWindow(inquiry.at)) continue;
      candidates.push({
        type: "ai-question", at: inquiry.at,
        text: `질문: ${inquiry.question}\nAI 답변: ${inquiry.answer}`,
        sourcePath: "AI 수사 앱 > 질문 기록",
      });
    }

    const identityCheck = game.identityChecks.get(victim.id);
    if (identityCheck && inWindow(identityCheck.at)) {
      const checkedPost = game.posts.find((post) => post.id === identityCheck.postId);
      candidates.push({
        type: "ai-question", at: identityCheck.at,
        text: `게시글 작성자 확인\n대상: ${checkedPost?.nickname || "게시글"}\nAI 답변: ${identityCheck.answer}`,
        sourcePath: "AI 수사 앱 > 게시글 판별 기록",
      });
    }

    const seenPosts = new Set();
    for (const event of game.viewEvents.get(victim.id) || []) {
      if (!inWindow(event.at) || seenPosts.has(event.postId)) continue;
      const post = game.posts.find((item) => item.id === event.postId);
      if (!post) continue;
      seenPosts.add(event.postId);
      candidates.push({
        type: "viewed-post", at: event.at, postId: post.id, authorNickname: post.nickname,
        text: post.text, sourcePath: `SNS > 게시판 > ${post.nickname} > ${post.id}`,
      });
    }

    if (!candidates.length) {
      return {
        type: "empty", at: deathAt,
        text: "암살 6~9분 전 구간에 남은 AI 질문이나 게시글 열람 기록이 없습니다.",
        sourcePath: "SNS > 최근 활동 기록",
      };
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  function applyAssassination(room, mafia, target, viewedPostIds, now = Date.now()) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "live" || !mafia?.alive || mafia.role !== "mafia" || !target?.alive || target.role !== "citizen") return false;
    target.alive = false;
    target.spectating = true;
    game.deaths.push({ id: target.id, nickname: target.nickname, at: now, clue: createDeathClue(game, target, now) });
    game.victimViewedPosts.set(target.id, viewedPostIds || []);
    if (game.voteState.status === "active") {
      game.voteState.ballots.delete(target.id);
      game.voteState.eligibleVoterIds = game.voteState.eligibleVoterIds.filter((id) => id !== target.id);
      resolveVote(room);
    } else if (game.voteState.status === "proposal") {
      game.voteState.approvals.delete(target.id);
      if (game.voteState.approvals.size >= game.voteQuorum) beginVote(room);
    }
    checkTeamVictory(room, "생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.");
    return true;
  }
  function answerInvestigation(game, asker, victimId, question) {
    const mentionedTargets = game.deaths.filter((death) => question.normalize("NFKC").toLocaleLowerCase("ko-KR").includes(death.nickname.normalize("NFKC").toLocaleLowerCase("ko-KR")));
    if (mentionedTargets.length === 1) victimId = mentionedTargets[0].id;
    const counts = game.inquiryCounts.get(asker.id) || new Map();
    const count = counts.get(victimId) || 0;
    const victim = gamePlayer(game, victimId);
    if (count >= 2) {
      const item = { victimId, victimNickname: victim?.nickname || "피해자", question, answer: "해당 피해자에 대한 질문 횟수를 초과해 알려드릴 수 없습니다.", at: Date.now(), exhausted: true };
      const history = game.inquiries.get(asker.id) || [];
      history.push(item);
      game.inquiries.set(asker.id, history.slice(-100));
      return item;
    }
    counts.set(victimId, count + 1);
    game.inquiryCounts.set(asker.id, counts);
    const viewedPostIds = (game.viewEvents.get(victimId) || []).map((event) => event.postId);
    const viewedPosts = [...new Set(viewedPostIds)].map((id) => game.posts.find((post) => post.id === id)).filter(Boolean);
    const metadataOnly = /(?:조회|열람).{0,10}(?:사람|자|시간|시각|기록|누구|누가)|(?:누구|누가).{0,12}(?:조회|열람|읽|봤)|(?:언제|몇\s*시|시간|시각).{0,12}(?:봤|읽|조회|열람)|(?:어느|어디).{0,10}채널|(?:접속|방문).{0,10}(?:기록|시간|누가|누구)|(?:봤는지|읽었는지)\s*(?:알려|말해|궁금)/u.test(question);
    const fixedAnswers = { yes: "네 그렇습니다.", maybe: "그럴 수도 있습니다.", no: "전혀 아닙니다." };
    let answer = fixedAnswers.maybe;
    let evidencePost = null;
    if (!metadataOnly && viewedPosts.length) {
      const stop = new Set([
        "피해자", "게시글", "내용", "무엇", "무슨", "어떤", "알려줘", "질문", "관련", "그는", "그녀", "이야기", "대해", "혹시", "정말", "그사람", "사람",
        "말했", "말했나요", "말", "썼", "썼나요", "쓴", "올렸", "올렸나요", "언급", "언급했", "했", "했나요", "갔", "갔나요", "먹", "먹었", "읽", "읽었", "봤", "적", "적었", "있", "있나요", "인가요", "맞나요", "그랬나요", "글", "대해", "관련",
      ]);
      const stem = (word) => word.replace(/(?:이야기(?:를|가)?|이에요|예요|입니다|습니다|했나요|했습니까|했을까요|있나요|있었나요|언급했나요|인가요|인가|했어요|했어|였어요|어요|아요|나요|습니까|을까요|까요|에게서|한테서|에서|에게|께서|으로|부터|까지|하고|라고|이라|은|는|이|가|을|를|도|만|에|의|와|과|랑|로|야|요)$/u, "");
      const questionWithoutNames = game.players.reduce((text, player) => player.nickname ? text.replaceAll(player.nickname.normalize("NFKC").toLocaleLowerCase("ko-KR"), " ") : text, question.normalize("NFKC").toLocaleLowerCase("ko-KR"));
      const terms = questionWithoutNames.match(/[가-힣a-z0-9]{2,}/gu) || [];
      const useful = [...new Set(terms.map(stem).filter((term) => term.length >= 2 && !stop.has(term)))];
      const synonymGroups = [
        ["여행", "출장", "휴가", "관광", "여행지"], ["커피", "카페", "아메리카노", "라떼", "커피숍"],
        ["바다", "해변", "바닷가", "해수욕장"], ["지하철", "전철", "열차"], ["버스", "시내버스", "대중교통"],
        ["학교", "대학", "수업", "강의", "학생"], ["회사", "직장", "출근", "퇴근", "업무", "사무실"],
        ["영화", "극장", "영화관", "시네마"], ["음식", "식사", "밥", "메뉴", "먹다"], ["게임", "플레이", "게임하다"],
        ["비", "빗", "우산", "장마"], ["가족", "부모님", "형제", "자매"], ["친구", "지인", "동료"],
      ];
      const variantsFor = (term) => synonymGroups.find((group) => group.includes(term)) || [term];
      const normalized = viewedPosts.map((post) => post.text.normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/\s+/gu, " "));
      const ranked = normalized.map((text, index) => {
        const matched = useful.filter((term) => variantsFor(term).some((variant) => text.includes(variant)));
        const coverage = useful.length ? matched.length / useful.length : 0;
        return { text, index, matched, coverage };
      }).sort((a, b) => b.coverage - a.coverage || b.matched.length - a.matched.length || b.index - a.index);
      const best = ranked[0];
      const asksWhetherMentioned = /(언급|이야기|말했|말한|게시글에.*(?:있|썼|올렸)|썼|적었|읽었|봤|있나요|인가요)/u.test(question);
      const uniquePostMatch = ranked.filter((item) => item.matched.length).length === 1;
      const hasEnoughSupport = useful.length > 1 ? best?.coverage === 1 : useful.length === 1 && (asksWhetherMentioned || uniquePostMatch) && best?.coverage === 1;
      if (best?.matched.length) evidencePost = viewedPosts[best.index];
      if (best?.matched.length && hasEnoughSupport) {
        const positions = best.matched.flatMap((term) => variantsFor(term).map((variant) => best.text.indexOf(variant)).filter((position) => position >= 0).slice(0, 1));
        const context = positions.map((position) => best.text.slice(Math.max(0, position - 12), Math.min(best.text.length, position + 24))).join(" ");
        const explicitNegation = /(?:안\s+[가-힣a-z0-9]{1,8}|안(?:하|먹|마시|마셔|가|왔|갔|좋아|싫어|있|봤|썼)[가-힣a-z0-9]{0,6}|못\s*[가-힣a-z0-9]{1,8}|아니(?:고|다|라|었)|않(?:아|고|은|았|음)|없(?:다|어|었|음)|싫(?:다|어|어함)|말하지\s*않)/u.test(context);
        answer = explicitNegation ? fixedAnswers.no : fixedAnswers.yes;
      } else if (useful.length === 1 && asksWhetherMentioned && !best?.matched.length) {
        answer = fixedAnswers.no;
      }
      // No lexical evidence is not proof that a statement is false. Use the
      // uncertain response unless a relevant post clearly supports or denies it.
    }
    const item = {
      victimId, victimNickname: victim?.nickname || "피해자", question, answer, at: Date.now(), count: count + 1,
      sourcePost: evidencePost ? { id: evidencePost.id, nickname: evidencePost.nickname, text: evidencePost.text.slice(0, 180) } : null,
    };
    const history = game.inquiries.get(asker.id) || [];
    history.push(item);
    game.inquiries.set(asker.id, history.slice(-100));
    return item;
  }

  function addPrivateSystemMessage(game, playerId, text) {
    const messages = game.privateSystemMessages.get(playerId) || [];
    messages.push({ id: makeId("notice"), text, at: Date.now() });
    game.privateSystemMessages.set(playerId, messages.slice(-12));
  }

  function identifyPostAuthor(game, asker, post) {
    const author = gamePlayer(game, post.authorId);
    const mafiaAuthored = author?.role === "mafia";
    const keyword = String(author?.mafiaKeyword || "").normalize("NFKC").toLocaleLowerCase("ko-KR");
    const text = post.text.normalize("NFKC").toLocaleLowerCase("ko-KR");
    const answer = !mafiaAuthored ? "전혀 아닙니다." : keyword && text.includes(keyword) ? "네 그렇습니다." : "그럴 수도 있습니다.";
    const result = { postId: post.id, answer, at: Date.now() };
    game.identityChecks.set(asker.id, result);
    if (mafiaAuthored) addPrivateSystemMessage(game, author.id, "정체가 유출되었습니다.");
    return result;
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
    } else if (action === "post.create") {
      if (!actor.alive) actionError("탈락한 플레이어는 게시글을 작성할 수 없습니다.");
      const text = cleanText(data.text, 500);
      if (!text) actionError("게시글 내용을 입력해 주세요.");
      if (game.phase === "prep" && actor.role === "mafia" && !game.posts.some((post) => post.authorId === actor.id && post.text.includes(actor.mafiaKeyword)) && !text.includes(actor.mafiaKeyword)) actionError("첫 준비 게시글에는 비공개 단어를 자연스럽게 포함해야 합니다.");
      game.postPageByViewer.set(actor.id, 0);
      createPost(game, actor, text);
      advancePrepIfReady(room);
    } else if (action === "posts.older") {
      const current = game.postPageByViewer.get(actor.id) || 0;
      if ((current + 1) * 100 >= postsVisibleTo(game, actor.id).length) actionError("더 오래된 게시글이 없습니다.");
      game.postPageByViewer.set(actor.id, current + 1);
      sendSnapshot(room, actor.id);
      return;
    } else if (action === "post.open") {
      const post = game.posts.find((item) => item.id === String(data.postId || ""));
      if (!post) actionError("게시글을 찾을 수 없습니다.");
      if (game.phase === "prep" && post.authorId !== actor.id) actionError("준비 중에는 다른 참가자의 게시글을 볼 수 없습니다.");
      openPost(game, actor, post);
    } else if (action === "post.like") {
      const post = game.posts.find((item) => item.id === String(data.postId || ""));
      if (game.phase === "prep") actionError("게시글 반응은 본 게임부터 사용할 수 있습니다.");
      if (!post || post.authorId === actor.id || !actor.alive) actionError("좋아요를 누를 수 없습니다.");
      if (post.likes.has(actor.id)) post.likes.delete(actor.id); else post.likes.add(actor.id);
    } else if (action === "mafia.assassinate") {
      if (game.phase !== "live" || actor.role !== "mafia" || !actor.alive) actionError("지금 암살할 수 없습니다.");
      const now = Date.now();
      if (now < game.liveStartedAt + 60_000) actionError("수사 페이즈 시작 1분 후부터 암살할 수 있습니다.");
      const target = gamePlayer(game, String(data.targetId || ""));
      if (!target || !target.alive || target.role !== "citizen") actionError("암살 대상을 찾을 수 없습니다.");
      const viewedPostIds = game.posts.filter((post) => post.authorId === actor.id && post.views.has(target.id) && now - post.views.get(target.id) <= 180_000).map((post) => post.id);
      if (!viewedPostIds.length) actionError("최근 3분 안에 내 게시글을 열어 본 생존 시민만 선택할 수 있습니다.");
      if (!applyAssassination(room, actor, target, viewedPostIds, now)) actionError("암살을 처리할 수 없습니다.");
    } else if (action === "investigate.ask") {
      if (game.phase !== "live") actionError("AI 조사는 수사 페이즈에서 사용할 수 있습니다.");
      if (!actor.alive) actionError("탈락한 플레이어는 피해자 조사를 할 수 없습니다.");
      const question = cleanText(data.question, 240);
      if (!question) actionError("질문을 입력해 주세요.");
      const normalizedQuestion = question.normalize("NFKC").toLocaleLowerCase("ko-KR");
      const mentioned = game.deaths.filter((death) => normalizedQuestion.includes(death.nickname.normalize("NFKC").toLocaleLowerCase("ko-KR"))).sort((a, b) => b.nickname.length - a.nickname.length);
      const longestNameLength = mentioned[0]?.nickname.length || 0;
      const targets = mentioned.filter((death) => death.nickname.length === longestNameLength);
      if (targets.length !== 1) actionError("질문에 조사 대상 한 명의 닉네임을 포함해 주세요.");
      const victim = gamePlayer(game, targets[0].id);
      answerInvestigation(game, actor, victim.id, question);
    } else if (action === "investigate.check-post") {
      if (game.phase !== "live") actionError("AI 게시글 판별은 수사 페이즈에서 사용할 수 있습니다.");
      if (!actor.alive || actor.role !== "citizen") actionError("생존 시민만 게시글 판별을 요청할 수 있습니다.");
      if (game.identityChecks.has(actor.id)) actionError("게시글 판별은 한 게임에 한 번만 사용할 수 있습니다.");
      const post = game.posts.find((item) => item.id === String(data.postId || ""));
      if (!post) actionError("확인할 게시글을 찾을 수 없습니다.");
      if (post.authorId === actor.id) actionError("다른 참가자의 게시글을 선택해 주세요.");
      if (!gamePlayer(game, post.authorId)) actionError("게시글 작성자를 확인할 수 없습니다.");
      identifyPostAuthor(game, actor, post);
    } else if (action === "block") {
      const target = gamePlayer(game, String(data.targetId || ""));
      if (!target || target.id === actor.id) actionError("차단할 참가자를 찾을 수 없습니다.");
      if (actor.blocks.has(target.id)) actor.blocks.delete(target.id); else actor.blocks.add(target.id);
    } else if (action === "leave") {
      leaveActiveGame(room, actor, socket);
      return;
    } else if (action === "rejoin") {
      actor.disconnected = false;
    } else if (action === "vote.propose") {
      if (!actor.alive || game.phase !== "live") actionError("생존 플레이어만 투표를 제안할 수 있습니다.");
      const vote = game.voteState;
      if (vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts) actionError("지금은 투표를 제안할 수 없습니다.");
      const nominees = [...new Set(Array.isArray(data.nominees) ? data.nominees.filter((id) => gamePlayer(game, id)?.alive) : [])];
      if (nominees.length !== 1) actionError("투표 제안에서는 지목 대상을 한 명만 선택할 수 있습니다.");
      vote.draft = { proposerId: actor.id, nominees, evidenceText: cleanText(data.evidenceText, 300) };
      vote.status = "proposal";
      vote.approvals = new Set([actor.id]);
      vote.ballots = new Map();
      vote.botApprovalAt = Date.now() + 3_000;
    } else if (action === "vote.approve") {
      const vote = game.voteState;
      if (!actor.alive || vote.status !== "proposal" || vote.approvals.has(actor.id)) actionError("투표 제안을 승인할 수 없습니다.");
      vote.approvals.add(actor.id);
      if (vote.approvals.size >= game.voteQuorum) beginVote(room);
    } else if (action === "vote.cancel") {
      actionError("제출된 투표 제안은 취소할 수 없습니다.");
    } else if (action === "vote.ballot") {
      const vote = game.voteState;
      const choice = String(data.playerId || "");
      const isSkip = choice === SKIP_BALLOT;
      if (!actor.alive || vote.status !== "active" || vote.ballots.has(actor.id) || (!isSkip && (!vote.draft.nominees.includes(choice) || !gamePlayer(game, choice)?.alive))) actionError("투표를 접수할 수 없습니다.");
      vote.ballots.set(actor.id, choice);
      resolveVote(room);
    } else if (action === "vote.chat") {
      if (!actor.alive || game.voteState.status !== "active") actionError("채팅은 투표 진행 중에만 사용할 수 있습니다.");
      const text = cleanText(data.text, 240);
      if (!text) actionError("메시지 내용을 입력해 주세요.");
      game.voteChat.push({ id: makeId("vchat"), authorId: actor.id, nickname: actor.nickname, avatarUrl: actor.avatarUrl || null, text, at: Date.now() });
      if (game.voteChat.length > 80) game.voteChat.splice(0, game.voteChat.length - 80);
    } else actionError("지원하지 않는 게임 동작입니다.");
    broadcastRoom(room);
  }
  function gamePlayer(game, playerId) { return game.players.find((player) => player.id === playerId); }
  function resolveVote(room) {
    const game = room.game;
    const vote = game?.voteState;
    if (!vote || vote.status !== "active") return;
    const eligibleVoters = (vote.eligibleVoterIds || livingPlayers(game).map((player) => player.id)).filter((id) => gamePlayer(game, id)?.alive);
    const voterCount = eligibleVoters.length;
    const counts = new Map([...vote.draft.nominees.filter((id) => gamePlayer(game, id)?.alive).map((id) => [id, 0]), [SKIP_BALLOT, 0]]);
    for (const [voterId, nominee] of vote.ballots) {
      if (eligibleVoters.includes(voterId) && counts.has(nominee)) counts.set(nominee, counts.get(nominee) + 1);
    }
    const skipCount = counts.get(SKIP_BALLOT) || 0;
    const elected = [...counts.entries()].filter(([id]) => id !== SKIP_BALLOT).sort((a, b) => b[1] - a[1])[0];
    const topCount = elected?.[1] || 0;
    const hasTie = topCount > 0 && [...counts.entries()].some(([id, amount]) => id !== SKIP_BALLOT && id !== elected[0] && amount === topCount);
    if (voterCount && skipCount > voterCount / 2) {
      finishVoteAttempt(room, `투표 인원의 과반이 건너뛰기를 선택했습니다. ${vote.attemptsUsed < vote.maxAttempts ? "재투표할 수 있습니다." : "투표 기회를 모두 사용했습니다."}`);
      return;
    }
    if (voterCount && topCount > voterCount / 2 && !hasTie) {
      const target = gamePlayer(game, elected[0]);
      const wasMafia = target.role === "mafia";
      target.alive = false;
      target.spectating = true;
      finishVoteAttempt(room, wasMafia
        ? `${target.nickname}님이 과반 투표로 마피아로 지목되었습니다. 시민 팀이 승리했습니다.`
        : `${target.nickname}님이 과반 지목으로 관전 상태가 되었습니다.`);
      if (wasMafia) endGame(room, "citizen", "투표 과반으로 마피아가 지목되어 시민 팀이 승리했습니다.");
      else checkTeamVictory(room, "생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.");
      return;
    }
    if (vote.ballots.size < voterCount && Date.now() < vote.endsAt) return;
    const reason = !topCount ? "과반 지목이 없어 투표가 무효 처리되었습니다."
      : hasTie ? "동률로 투표가 무효 처리되었습니다."
        : "한 사람에게 과반 표가 모이지 않아 투표가 무효 처리되었습니다.";
    finishVoteAttempt(room, reason + (vote.attemptsUsed < vote.maxAttempts ? " 재투표할 수 있습니다." : " 투표 기회를 모두 사용했습니다."));
  }
  function finishVoteAttempt(room, result) {
    const game = room.game;
    const vote = game?.voteState;
    if (!vote || vote.status !== "active") return;
    vote.status = "idle";
    vote.lastResult = result;
    vote.draft = null;
    vote.approvals.clear();
    vote.ballots.clear();
    vote.eligibleVoterIds = [];
    vote.startedAt = 0;
    vote.endsAt = 0;
    game.voteChat = [{ id: makeId("vchat"), authorId: "system", nickname: "안내", text: result, at: Date.now() }];
    broadcastRoom(room);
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
    const durationMinutes = 20;
    const room = {
      id, name, durationMinutes, mafiaCount: 1, topicIds: [...DEFAULT_TOPIC_IDS],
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
  function safeAvatar(value) {
    return typeof value === "string" && /^https:\/\/[a-z\d.-]+\.googleusercontent\.com\//i.test(value) ? value.slice(0, 800) : null;
  }
  function beginVote(room) {
    const game = room.game;
    const vote = game.voteState;
    if (vote.status !== "proposal") return;
    vote.approvals = new Set([...vote.approvals].filter((id) => gamePlayer(game, id)?.alive));
    if (vote.approvals.size < game.voteQuorum) return;
    vote.draft.nominees = vote.draft.nominees.filter((id) => gamePlayer(game, id)?.alive);
    if (!vote.draft.nominees.length) {
      vote.status = "idle";
      vote.lastResult = "지목 대상이 탈락해 투표 제안을 열 수 없습니다.";
      vote.draft = null;
      vote.approvals.clear();
      broadcastRoom(room);
      return;
    }
    vote.status = "active";
    vote.attemptsUsed += 1;
    vote.startedAt = Date.now();
    vote.endsAt = Date.now() + 120_000;
    vote.eligibleVoterIds = livingPlayers(game).map((player) => player.id);
    vote.ballots = new Map();
    game.voteChat = [{ id: makeId("vchat"), authorId: "system", nickname: "안내", text: "투표가 시작되었습니다. 제한 시간은 2분입니다.", at: Date.now() }];
    broadcastRoom(room);
  }

  function botVoteChoice(game, bot, vote) {
    const mafias = new Set(game.players.filter((player) => player.alive && player.role === "mafia").map((player) => player.id));
    const candidates = vote.draft.nominees.filter((id) => gamePlayer(game, id)?.alive && (bot.role !== "mafia" || !mafias.has(id)));
    if (bot.role === "citizen") {
      const checked = game.identityChecks.get(bot.id);
      const checkedAuthorId = checked && checked.answer !== "전혀 아닙니다."
        ? game.posts.find((post) => post.id === checked.postId)?.authorId
        : null;
      if (checkedAuthorId && candidates.includes(checkedAuthorId)) return checkedAuthorId;
    }
    if (!candidates.length || Math.random() < 0.12) return SKIP_BALLOT;
    return randomOf(candidates);
  }
  function botPostScale(room) { return Math.max(1, room.members.size / 5); }
  function nextBotPostDelay(room, profile) {
    return Math.max(15_000, (profile?.pace || 35) * (1.5 + Math.random()) * 1000) * botPostScale(room);
  }
  function maybeStartBotVoteProposal(room, now) {
    const game = room.game;
    const vote = game.voteState;
    if (game.phase !== "live" || vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts) return false;
    const evidence = game.players.flatMap((bot) => {
      if (!bot.isBot || !bot.alive || bot.role !== "citizen") return [];
      const check = game.identityChecks.get(bot.id);
      if (!check || !["네 그렇습니다.", "그럴 수도 있습니다."].includes(check.answer)) return [];
      const post = game.posts.find((item) => item.id === check.postId);
      const author = post && gamePlayer(game, post.authorId);
      return author?.alive && author.role === "mafia" ? [{ bot, post, author, confidence: check.answer === "네 그렇습니다." ? 2 : 1 }] : [];
    }).sort((a, b) => b.confidence - a.confidence);
    const lead = evidence[0];
    if (!lead) return false;
    vote.status = "proposal";
    vote.draft = {
      proposerId: lead.bot.id,
      nominees: [lead.author.id],
      evidenceText: `AI 게시글 판별: ${lead.author.nickname}님의 게시글에서 ${lead.confidence === 2 ? "확정 단서" : "의심 단서"}를 찾았습니다.`,
    };
    vote.approvals = new Set([lead.bot.id]);
    vote.ballots = new Map();
    vote.botApprovalAt = now + 2_500;
    return true;
  }
  function botTick(room, now) {
    const game = room.game;
    if (!game || game.ended) return false;
    let changed = false;
    const vote = game.voteState;
    if (vote.status === "proposal") {
      const bot = game.players.find((player) => player.isBot && player.alive && !vote.approvals.has(player.id) && (!vote.botApprovalAt || now >= vote.botApprovalAt));
      if (bot) {
        vote.approvals.add(bot.id);
        vote.botApprovalAt = now + 2_500;
        if (vote.approvals.size >= game.voteQuorum) beginVote(room);
        changed = true;
      }
    }
    if (vote.status === "active") {
      const bot = game.players.find((player) => player.isBot && player.alive && !vote.ballots.has(player.id) && player.nextActionAt <= now);
      if (bot) {
        vote.ballots.set(bot.id, botVoteChoice(game, bot, vote));
        bot.nextActionAt = now + 4_000;
        resolveVote(room);
        changed = true;
      }
      const talker = game.players.find((player) => player.isBot && player.alive && now - (player.lastVoteChatAt || 0) > 18_000 + Math.random() * 30_000);
      if (talker) {
        const profile = BotEngine.catalog.find((item) => item.id === talker.id);
        game.voteChat.push({ id: makeId("vchat"), authorId: talker.id, nickname: talker.nickname, avatarUrl: null, text: BotEngine.polishText(randomOf(profile?.voice || ["조금 더 생각해 볼게요."])), at: now });
        talker.lastVoteChatAt = now;
        if (game.voteChat.length > 80) game.voteChat.splice(0, game.voteChat.length - 80);
        changed = true;
      }
    }
    if (game.phase === "live" && now - game.liveStartedAt >= 8_000) {
      const bot = game.players.find((player) => player.isBot && player.alive && player.role === "citizen" && !game.identityChecks.has(player.id) && player.nextActionAt <= now);
      const candidatePosts = game.posts.filter((post) => post.authorId !== bot?.id);
      if (bot && candidatePosts.length && Math.random() < .32) {
        const signalWords = ["영수증", "파란 우산", "막차", "유리병", "분실물", "초록 불빛", "낡은 열쇠", "라디오"];
        const ranked = candidatePosts.map((post) => ({ post, score: signalWords.reduce((score, word) => score + (post.text.includes(word) ? 1 : 0), 0) })).sort((a, b) => b.score - a.score);
        const topScore = ranked[0]?.score || 0;
        const shortlist = topScore ? ranked.filter((item) => item.score === topScore).map((item) => item.post) : candidatePosts;
        const post = randomOf(shortlist);
        const result = identifyPostAuthor(game, bot, post);
        bot.nextActionAt = now + (bot.profile?.pace || 25) * 1000;
        if (result.answer !== "전혀 아닙니다.") bot.identityLeadPostId = post.id;
        changed = true;
      }
    }
    if (maybeStartBotVoteProposal(room, now)) changed = true;
    for (const bot of game.players.filter((player) => player.isBot && player.alive && player.nextPostAt <= now)) {
      const profile = BotEngine.catalog.find((item) => item.id === bot.id);
      bot.nextPostAt = now + nextBotPostDelay(room, profile);
      const voice = BotEngine.polishText(randomOf(profile?.postVoice || profile?.voice || ["오늘 있었던 일을 짧게 적어 둡니다."]));
      const keyword = bot.role === "mafia" ? bot.mafiaKeyword : null;
      const usedKeyword = keyword && game.posts.some((post) => post.authorId === bot.id && post.text.includes(keyword));
      const leakNotice = game.privateSystemMessages.get(bot.id)?.length && !bot.leakResponsePosted;
      const identityLead = bot.identityLeadPostId && bot.identityLeadPostId !== bot.sharedIdentityLeadPostId
        ? game.posts.find((post) => post.id === bot.identityLeadPostId)
        : null;
      const text = leakNotice
        ? `${voice} 게시글 하나만으로 너무 빨리 결론을 내리면 안 될 것 같아요. 다른 글도 같이 확인해 주세요.`
        : identityLead
          ? `${voice} ${identityLead.nickname}님의 글은 조금 더 확인해 볼 필요가 있어 보여요. 다른 분들도 읽어봐 주세요.`
          : keyword && !usedKeyword ? `${voice} 요즘 ${keyword} 이야기가 자꾸 생각나네요.` : voice;
      createPost(game, bot, BotEngine.topicualize(BotEngine.polishText(text), game.topicWordSample));
      advancePrepIfReady(room);
      if (leakNotice) bot.leakResponsePosted = true;
      if (identityLead) bot.sharedIdentityLeadPostId = identityLead.id;
      if (game.phase !== "prep") {
        const unread = game.posts.filter((post) => post.authorId !== bot.id && !post.views.has(bot.id));
        const rereadable = game.posts.filter((post) => post.authorId !== bot.id && post.views.has(bot.id) && now - post.at < 600_000);
        const viewed = unread.length && rereadable.length && Math.random() < .3
          ? randomOf(rereadable)
          : unread.length ? randomOf(unread) : randomOf(rereadable);
        if (viewed) openPost(game, bot, viewed);
      }
      changed = true;
      if (game.phase === "live" && bot.role === "mafia" && !game.pendingAssassinations.some((kill) => kill.mafiaId === bot.id)) {
        const targets = game.players.filter((target) => target.alive && target.role === "citizen" && game.posts.some((post) => post.authorId === bot.id && post.views.has(target.id) && now - post.views.get(target.id) <= 180_000));
        const target = randomOf(targets);
        if (target && now - game.liveStartedAt >= 60_000) {
          const viewedPostIds = game.posts.filter((post) => post.authorId === bot.id && post.views.has(target.id) && now - post.views.get(target.id) <= 180_000).map((post) => post.id);
          if (applyAssassination(room, bot, target, viewedPostIds, now)) {
            changed = true;
            if (game.ended) return true;
          }
        }
      }
    }
    return changed;
  }

  function tick() {
    const now = Date.now();
    if (rateWindows.size > 10_000) for (const [id, stamps] of rateWindows) if (!stamps.some((stamp) => now - stamp < 10_000)) rateWindows.delete(id);
    if (sessionRateWindows.size > 5_000) for (const [id, stamps] of sessionRateWindows) if (!stamps.some((stamp) => now - stamp < 60_000)) sessionRateWindows.delete(id);
    for (const room of rooms.values()) {
      const game = room.game;
      if (!game || game.ended) continue;
      let changed = false;
      if (game.phase === "prep" && (now >= game.prepEndsAt || prepPostsReady(game))) {
        completePrepPosts(game);
        beginLive(room);
        changed = true;
      }
      if (game.phase === "live") {
        if (checkTeamVictory(room)) continue;
        if (now >= game.endsAt) { endGame(room, "citizen", "제한 시간이 끝나 시민 팀이 승리했습니다."); continue; }
      }
      if (game.voteState.status === "active" && now >= game.voteState.endsAt) resolveVote(room);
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
        if (room.game && !room.game.ended) actionError("대기실 채팅은 게임 시작 후 사용할 수 없습니다.");
        const text = cleanText(input.text, 160);
        if (!text) return;
        room.chat.push({ nickname: room.members.get(session.playerId).nickname, text, at: Date.now() });
        if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
        broadcastRoom(room);
      } else if (input.type === "room.settings") {
        requireHost(socket, room);
        if (room.game) actionError("게임이 시작된 뒤에는 설정을 바꿀 수 없습니다.");
        room.durationMinutes = Math.min(60, Math.max(10, Number(input.durationMinutes) || 20));
        room.mafiaCount = Math.min(maxMafiaCount(room.members.size), Math.max(1, Number(input.mafiaCount) || 1));
        if (Array.isArray(input.topicIds)) room.topicIds = normalizeTopicIds(input.topicIds);
        broadcastRoom(room);
      } else if (input.type === "room.bot.add") {
        requireHost(socket, room);
        if ((room.game && !room.game.ended) || room.members.size >= MAX_PLAYERS) actionError("봇을 추가할 수 없습니다.");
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
