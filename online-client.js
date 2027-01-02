"use strict";

(() => {
  let socket = null;
  let player = null;
  let sessionPromise = null;
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let connectionPromise = null;
  let closedByUser = false;
  let replaced = false; // 다른 창이 이 연결을 넘겨받았다
  let reconnectAttempts = 0;
  let lastMessageAt = 0;
  const HEARTBEAT_MS = 15_000;
  const SILENCE_LIMIT_MS = 40_000;

  function dispatch(name, detail) {
    window.dispatchEvent(new CustomEvent(`online:${name}`, { detail }));
  }

  function scheduleReconnect() {
    if (closedByUser || replaced) return;
    clearTimeout(reconnectTimer);
    // 처음에는 바로, 계속 실패하면 조금씩 천천히 다시 연결한다.
    const delay = Math.min(8_000, 300 * 2 ** reconnectAttempts) + Math.random() * 300;
    reconnectAttempts += 1;
    reconnectTimer = setTimeout(reconnect, delay);
  }

  function reconnect() {
    clearTimeout(reconnectTimer);
    connect({ nickname: player?.nickname || "게스트", avatarUrl: player?.avatarUrl || null }).catch(() => {});
  }

  // 서버가 조용하면 연결이 죽은 것이다. 브라우저가 알아챌 때까지 기다리지 않고 새로 연결한다.
  function dropSocket(dead) {
    if (!dead || socket !== dead) return;
    socket = null;
    connectionPromise = null;
    clearInterval(heartbeatTimer);
    try { dead.close(); } catch { /* 이미 닫힌 연결 */ }
    dispatch("status", { connected: false, code: 0 });
    sessionPromise = null;
    reconnect();
  }

  // 화면으로 돌아왔거나 인터넷이 다시 연결되면 곧바로 확인한다.
  function checkConnection() {
    if (closedByUser || replaced || !player) return;
    if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) { reconnectAttempts = 0; reconnect(); return; }
    if (socket.readyState !== WebSocket.OPEN) return;
    const checked = socket;
    const askedAt = Date.now();
    send("heartbeat");
    setTimeout(() => { if (socket === checked && lastMessageAt < askedAt) dropSocket(checked); }, 4_000);
  }

  function revive(value) {
    if (Array.isArray(value)) return value.map(revive);
    if (!value || typeof value !== "object") return value;
    if (Array.isArray(value.__set)) return new Set(value.__set.map(revive));
    if (Array.isArray(value.__map)) return new Map(value.__map.map(([key, item]) => [revive(key), revive(item)]));
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, revive(item)]));
  }

  async function ensureSession(profile = {}) {
    if (!sessionPromise) {
      sessionPromise = fetch("/api/play/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname: profile.nickname || "게스트", avatarUrl: profile.avatarUrl || null }),
        signal: AbortSignal.timeout(20_000),
      }).then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.player?.id) throw new Error(payload.error || "온라인 세션을 만들 수 없습니다.");
        player = payload.player;
        return player;
      }).catch((error) => { sessionPromise = null; throw error; });
    }
    return sessionPromise;
  }

  function openSocket() {
    if (socket?.readyState === WebSocket.OPEN && player) return Promise.resolve(player);
    if (socket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(socket.readyState) && connectionPromise) return connectionPromise;
    clearTimeout(reconnectTimer);
    closedByUser = false;
    replaced = false;
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const next = new WebSocket(`${protocol}//${location.host}/ws?lang=${LANG.code}`);
    socket = next;
    let settled = false;
    let readyTimer = null;
    const pending = new Promise((resolve, reject) => {
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(readyTimer);
        if (socket === next) connectionPromise = null;
        if (error) reject(error); else resolve(value);
      };
      next.addEventListener("open", () => {
        if (socket !== next) return;
        lastMessageAt = Date.now();
        dispatch("status", { connected: true });
        clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => {
          if (Date.now() - lastMessageAt > SILENCE_LIMIT_MS) dropSocket(next);
          else send("heartbeat");
        }, HEARTBEAT_MS);
      });
      next.addEventListener("message", (event) => {
        if (socket !== next) return;
        lastMessageAt = Date.now();
        let message;
        try { message = revive(JSON.parse(event.data)); } catch { return; }
        if (message.type === "ready") {
          player = message.player;
          reconnectAttempts = 0;
          dispatch("ready", { ...message.player, roomId: message.roomId, closing: message.closing });
          finish(null, player);
        } else if (message.type === "rooms") dispatch("rooms", message.rooms || []);
        else if (message.type === "ranking") dispatch("ranking", message.ranking || []);
        else if (["ranks", "progress", "match", "reward", "closing", "reported"].includes(message.type)) dispatch(message.type, message);
        else if (message.type === "snapshot") dispatch("snapshot", message);
        else if (message.type === "left") dispatch("left", message);
        else if (message.type === "error") dispatch("error", message);
        else if (message.type.startsWith("voice.")) dispatch("voice", message);
      });
      next.addEventListener("error", () => {
        finish(new Error("온라인 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."));
        next.close();
      });
      next.addEventListener("close", (event) => {
        // 이미 새 연결로 바뀌었으면 옛 연결이 닫힌 것은 무시한다.
        if (socket !== next) { finish(new Error("온라인 연결이 바뀌었습니다.")); return; }
        clearInterval(heartbeatTimer);
        replaced = event.code === 4001;
        dispatch("status", { connected: false, code: event.code });
        finish(new Error(event.code === 4001 ? "이 계정은 다른 창에서 접속 중입니다." : "온라인 연결이 끊어졌습니다. 잠시 후 다시 시도해 주세요."));
        if (!closedByUser && event.code !== 4001) {
          sessionPromise = null;
          scheduleReconnect();
        }
      });
      readyTimer = setTimeout(() => {
        finish(new Error("온라인 서버 응답이 늦습니다. 잠시 후 다시 시도해 주세요."));
        next.close();
      }, 25_000);
    });
    connectionPromise = pending;
    return pending;
  }

  async function connect(profile = {}) {
    try {
      await ensureSession(profile);
      return await openSocket();
    } catch (error) {
      if (!closedByUser) scheduleReconnect();
      throw error;
    }
  }

  async function refreshIdentity() {
    if (sessionPromise) await sessionPromise.catch(() => null);
    sessionPromise = null;
    return ensureSession({ nickname: player?.nickname || "게스트", avatarUrl: player?.avatarUrl || null });
  }

  function send(type, payload = {}) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify({ type, ...payload }));
    return true;
  }

  function updateProfile(profile = {}) {
    if (profile.nickname) player = { ...player, nickname: profile.nickname, avatarUrl: profile.avatarUrl || null };
    return send("profile.update", { nickname: profile.nickname || player?.nickname || "게스트", avatarUrl: (profile.nickname ? profile.avatarUrl : player?.avatarUrl) || null, ...(profile.keep ? { keep: true } : {}) });
  }

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkConnection(); });
  window.addEventListener("online", checkConnection);
  window.addEventListener("pageshow", (event) => { if (event.persisted) checkConnection(); });

  window.OnlineGame = Object.freeze({ connect, send, check: checkConnection, updateProfile, refreshIdentity, get player() { return player; }, get connected() { return socket?.readyState === WebSocket.OPEN; } });
})();
