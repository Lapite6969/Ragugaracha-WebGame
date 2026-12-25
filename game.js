"use strict";

/* 라꾸까라차 화면.
   상태(state)를 바꾸고 render()를 부르면 화면 전체를 다시 계산해 바뀐 곳만 고친다.
   누를 수 있는 것은 모두 data-act="이름"을 갖고, 아래 ACTS에서 처리한다. */
(() => {
  /* ---------- 작은 도구 ---------- */
  const WORLD = 6000;
  const LIVE_RANGE = 500;
  const TOUCH = 20;
  const SKIP = "__skip__";

  const read = (key, fallback) => { try { const value = localStorage.getItem(key); return value === null ? fallback : value; } catch { return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 비공개 창에서는 이번 접속 동안만 기억한다 */ } };
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const gap = (a, b) => Math.hypot(Number(a?.x) - Number(b?.x), Number(a?.y) - Number(b?.y));
  const attrs = (data) => Object.entries(data).map(([key, value]) => ` data-${key}="${esc(value)}"`).join("");
  function josa(word, pair) {
    const [closed, open] = pair.split("/");
    const code = String(word).trim().charCodeAt(String(word).trim().length - 1);
    if (!(code >= 0xac00 && code <= 0xd7a3)) return word + open;
    const tail = (code - 0xac00) % 28;
    return word + (tail && !(pair === "으로/로" && tail === 8) ? closed : open);
  }
  function left(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    if (seconds < 60) return `${seconds}초`;
    const rest = seconds % 60;
    return `${Math.floor(seconds / 60)}분${rest ? ` ${String(rest).padStart(2, "0")}초` : ""}`;
  }
  function ago(at) {
    const seconds = Math.floor((now() - Number(at || 0)) / 1000);
    if (seconds < 10) return "방금";
    if (seconds < 60) return `${Math.floor(seconds / 10) * 10}초 전`;
    return `${Math.floor(seconds / 60)}분 전`;
  }
  const meters = (value) => value < 1000 ? `${Math.max(10, Math.round(value / 10) * 10)}m` : `${(value / 1000).toFixed(1)}km`;
  const place = (label) => String(label || "").replace(/^강남구 /, "").replace(/\b0(\d)/g, "$1");
  const dongOf = (label) => place(label).split(" ")[0];

  const JOBS = {
    civilian: ["일반인", "특별한 능력은 없어요"],
    impersonator: ["사칭", "시민이면, 탈락한 시민인 척할 수 있어요"],
    power_worker: ["전력관리자", "시민이면 전기를 바로 켜고, 마피아면 멀리서 정전을 내요"],
    agitator: ["선동가", "고른 곳의 행인이 더 멀리까지 보게 해요"],
    social_admin: ["SNS관리자", "제보 하나를 지우거나 채팅에 공지를 띄워요"],
    politician: ["정치인", "투표를 두 번 할 수 있어요"],
    bus_union: ["버스노조", "버스를 2분 30초 동안 멈출 수 있어요"],
    racer: ["레이서", "버스가 두 배로 빨라요"],
  };
  const jobName = (id) => (JOBS[id] || JOBS.civilian)[0];
  const PLACES = {
    power: { icon: "bolt", citizen: "정전되면 여기서 전기를 켜요", mafia: "여기서 정전을 낼 수 있어요" },
    water: { icon: "drop", citizen: "여기서 수도를 끊을 수 있어요", mafia: "시민이 여기서 수도를 끊어요" },
    garage: { icon: "wheel", citizen: "바퀴를 갈면 버스가 빨라져요", mafia: "시민만 쓸 수 있어요" },
    restaurant: { icon: "bowl", citizen: "순두부를 먹을 수 있어요", mafia: "시민만 쓸 수 있어요" },
    church: { icon: "church", citizen: "기도하면 의심을 덜 받아요", mafia: "시민만 쓸 수 있어요" },
  };

  const ICONS = {
    people: '<circle cx="9.5" cy="8" r="3.5"/><path d="M3 19.5c.4-4 3-6 6.500-6s6.100 2 6.500 6"/><path d="M15 4.800a3.300 3.300 0 0 1 0 6.400M18 14.200c2 .9 3.100 2.700 3.400 5.300"/>',
    map: '<path d="M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20z"/><path d="M9 4v13.500M15 6.500V20"/>',
    reports: '<path d="M3 10v4h4l7 5V5l-7 5z"/><path d="M17.500 9.500c1 1.500 1 3.500 0 5"/>',
    chat: '<path d="M3 4h18v13h-9l-5 4v-4H3z"/><path d="M8 9h8M8 12.500h5"/>',
    travel: '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 11h16M7.500 17v3M16.500 17v3"/>',
    vote: '<path d="M4 4h16v16H4z"/><path d="m8.500 12 2.500 2.500 4.500-5"/>',
    alerts: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4z"/><path d="M10 20.500h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.600 2.200c-.8.400-1.100.900-1.100 1.800M12 16.800v.2"/>',
    x: '<path d="m7 7 10 10M17 7 7 17"/>',
    bolt: '<path d="M13 3 6 13h5l-1 8 8-11h-5z"/>',
    drop: '<path d="M12 3.500c4 4.800 6 7.600 6 10.500a6 6 0 0 1-12 0c0-2.900 2-5.700 6-10.500z"/>',
    wheel: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3"/><path d="M12 3.500V9M12 15v5.500M3.500 12H9M15 12h5.500"/>',
    bowl: '<path d="M3.500 12h17c0 4.500-3 8-8.500 8s-8.500-3.500-8.500-8zM9 8.500c-1-1.500 1-2.500 0-4.500M14 8.500c-1-1.500 1-2.500 0-4.500"/>',
    church: '<path d="M12 2.500v6M9.500 5h5M5 20.500v-7l7-5 7 5v7zM10 20.500v-4h4v4"/>',
    toilet: '<path d="M7 3v9M7 12h11c0 3.500-2.300 5.500-5 5.500h-1.500L10 21h7M7 12c0 3 1.500 5 3.500 5.500"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    all: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  };
  const icon = (name, size = 28) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${ICONS[name] || ""}</svg>`;

  /* ---------- 상태 ---------- */
  const state = {
    screen: "home",
    connected: false,
    ready: false,
    nickname: read("blockout_nickname", "") || `게스트${100 + Math.floor(Math.random() * 900)}`,
    google: null, googleClientId: "", googleReady: false, googleStarted: false,
    rooms: [], ranking: [],
    snap: null, offset: 0, practice: null,
    win: "map", person: null,
    map: { zoom: 1, x: WORLD / 2, y: WORLD / 2, w: 696, h: 440, incident: null, person: null, pick: null, smooth: true },
    form: { nickname: "", chat: "", lobbyChat: "", reason: "", watch: "", roomName: "", password: "", secret: false, joinPassword: "" },
    cells: [], voteChoice: null, reasonTouched: false,
    seen: { reports: 0, chat: 0, alerts: 0, incidents: new Set() },
    follow: null, silence: [], praying: false, assistantId: 0,
    dialog: null, pendingJoin: null, leavingEnd: 0, introFor: 0,
    voice: { enabled: false, pending: false, message: "" },
    sound: read("ragugaracha_sound", "on") !== "off",
  };
  state.form.nickname = state.nickname;

  const now = () => Date.now() + state.offset;
  const game = () => state.practice ? state.practice.game() : state.snap?.game || null;
  const room = () => state.snap?.room || null;
  const myId = () => state.practice ? "me" : state.snap?.currentUser?.id;
  const me = () => game()?.players.find((player) => player.id === myId()) || null;
  const alivePlayers = () => (game()?.players || []).filter((player) => player.alive);
  const player = (id) => game()?.players.find((item) => item.id === id) || null;
  const isMafia = () => me()?.role === "mafia";
  const isAlly = (id) => isMafia() && (game()?.mafiaIds || []).includes(id);
  const here = () => game()?.world.position || { x: WORLD / 2, y: WORLD / 2 };
  const spot = (id) => (game()?.nearbyCoordinates || []).find((item) => item.id === id) || null;
  const powerOut = () => Number(game()?.world.facilities.powerActiveUntil || 0) > now();
  const waterOut = () => Number(game()?.world.facilities.waterActiveUntil || 0) > now();
  const busStopped = () => Number(game()?.world.transitPausedUntil || 0) > now();
  const atPlace = (id) => gap(here(), game()?.world.facilities[id]) <= 10;
  const vote = () => game()?.voteState || { status: "idle" };
  const votesLeft = () => Math.max(0, Number(vote().maxAttempts || 0) - Number(vote().attemptsUsed || 0));

  /* ---------- 화면 고치기 ---------- */
  const keyOf = (node) => node.nodeType === 1 ? node.getAttribute("data-key") || node.id || null : null;
  const alike = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);
  function dress(node) {
    if (node.nodeType !== 1) return;
    if (node.dataset?.style !== undefined) node.style.cssText = node.dataset.style;
    for (const child of node.querySelectorAll?.("[data-style]") || []) child.style.cssText = child.dataset.style;
  }
  function patch(from, to) {
    if (from.nodeType === 3) { if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue; return; }
    if (from.nodeType !== 1) return;
    for (const { name } of [...from.attributes]) if (name !== "style" && !to.hasAttribute(name)) from.removeAttribute(name);
    for (const { name, value } of [...to.attributes]) {
      if (from.getAttribute(name) === value) continue;
      from.setAttribute(name, value);
      if (name === "data-style") from.style.cssText = value;
    }
    if (from.hasAttribute("data-static")) return;
    if (from.nodeName === "INPUT") {
      if (from.type === "checkbox") from.checked = to.hasAttribute("checked");
      else if (from.value !== to.value) from.value = to.value;
      return;
    }
    patchChildren(from, to);
    if (from.nodeName === "SELECT") {
      const wanted = [...to.options].find((option) => option.hasAttribute("selected"))?.value ?? to.options[0]?.value;
      if (from.value !== wanted) from.value = wanted;
    }
  }
  function patchChildren(from, to) {
    const keyed = new Map();
    for (const child of from.childNodes) { const key = keyOf(child); if (key) keyed.set(key, child); }
    let cursor = from.firstChild;
    for (const next of [...to.childNodes]) {
      const key = keyOf(next);
      let match = key ? keyed.get(key) : cursor && !keyOf(cursor) ? cursor : null;
      if (match && !alike(match, next)) match = null;
      if (match) {
        if (match === cursor) cursor = cursor.nextSibling;
        else from.insertBefore(match, cursor);
        patch(match, next);
      } else {
        const fresh = document.importNode(next, true);
        from.insertBefore(fresh, cursor);
        dress(fresh);
      }
    }
    while (cursor) { const after = cursor.nextSibling; cursor.remove(); cursor = after; }
  }

  const app = document.getElementById("app");
  const watcher = window.ResizeObserver ? new ResizeObserver(() => measureMap()) : null;
  let watched = null;
  let scheduled = 0;
  function render() {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => { scheduled = 0; paint(); });
    // 창이 뒤에 있으면 화면 갱신이 멈추므로 시간으로도 한 번 더 부른다.
    if (document.hidden) { cancelAnimationFrame(scheduled); scheduled = 0; paint(); }
  }
  function paint() {
    const bottoms = [...app.querySelectorAll("[data-stick]")].filter((node) => node.scrollHeight - node.scrollTop - node.clientHeight < 60).map((node) => node.dataset.stick);
    const known = new Set([...app.querySelectorAll("[data-stick]")].map((node) => node.dataset.stick));
    const template = document.createElement("template");
    template.innerHTML = `${SCREENS[state.screen]()}${dialogView()}`;
    patchChildren(app, template.content);
    for (const node of app.querySelectorAll("[data-stick]")) {
      if (!known.has(node.dataset.stick) || bottoms.includes(node.dataset.stick)) node.scrollTop = node.scrollHeight;
    }
    const map = document.getElementById("map");
    if (map !== watched) {
      if (watched) watcher?.unobserve(watched);
      watched = map;
      if (map) { watcher?.observe(map); measureMap(); }
    }
    renderGoogleButton();
  }
  function measureMap() {
    const box = document.getElementById("map")?.getBoundingClientRect();
    if (!box || !box.width || (Math.abs(box.width - state.map.w) < 1 && Math.abs(box.height - state.map.h) < 1)) return;
    state.map.w = box.width;
    state.map.h = box.height;
    render();
  }
  function toast(text, bad = false) {
    const holder = document.getElementById("toasts");
    if (!text || [...holder.children].some((item) => item.textContent === text)) return;
    const item = document.createElement("div");
    item.className = `toast${bad ? " bad" : ""}`;
    item.textContent = text;
    holder.append(item);
    while (holder.children.length > 3) holder.firstChild.remove();
    setTimeout(() => item.remove(), Math.max(2_600, text.length * 110));
  }

  /* ---------- 소리 ---------- */
  const SOUNDS = { click: "ui-click.wav", key: "typing-key.wav", start: "game-start.ogg", win: "game-win.ogg", lose: "game-over.ogg", sayStart: "tts/game-started.wav", sayVote: "tts/vote-start.wav", sayDeath: "tts/assassinated.wav", sayMafia: "tts/mafia-victory.wav", sayCitizen: "tts/citizen-victory.wav" };
  const players = new Map();
  function play(name, volume = 0.5) {
    if (!state.sound) return;
    let audio = players.get(name);
    if (!audio) { audio = new Audio(`./assets/sfx/${SOUNDS[name]}`); players.set(name, audio); }
    audio.volume = volume;
    audio.currentTime = 0;
    audio.play().catch(() => { /* 화면을 누르기 전에는 소리가 막혀 있다 */ });
  }

  /* ---------- 서버로 보내기 ---------- */
  function send(type, payload = {}) {
    if (window.OnlineGame?.send(type, payload)) return true;
    toast("서버에 다시 연결하고 있어요. 잠깐만 기다려 주세요.", true);
    return false;
  }
  function act(action, data = {}, extra = {}) {
    if (state.practice) { state.practice.action(action, data); return true; }
    return send("game.action", { action, data, ...extra });
  }
  function goTo(point) {
    act("transport.destination", { x: Math.round(clamp(point.x, 0, WORLD)), y: Math.round(clamp(point.y, 0, WORLD)) });
  }

  /* ---------- 게임에서 알아낼 것 ---------- */
  // 비슷한 때, 비슷한 곳에서 올라온 제보를 사건 하나로 묶는다.
  function incidents() {
    const list = [];
    for (const post of game()?.socialFeed || []) {
      if (!["witness", "blood"].includes(post.kind) || post.x === null || post.y === null) continue;
      const at = Number(post.seenAt || post.at);
      const same = list.find((item) => Math.abs(item.at - at) <= 30_000 && gap(item, post) <= 300 && item.kind === post.kind);
      if (same) { same.count += 1; same.posts.push(post.id); same.last = Math.max(same.last, post.at); }
      else list.push({ id: post.id, at, last: post.at, x: post.x, y: post.y, kind: post.kind, text: post.text, location: post.location, count: 1, posts: [post.id] });
    }
    return list.sort((a, b) => b.last - a.last);
  }
  const incident = (id) => incidents().find((item) => item.id === id || item.posts.includes(id)) || null;
  function recordAt(target, at) {
    let best = null;
    for (const record of target.locationHistory || []) {
      const off = Math.abs(record.at - at);
      if (off <= 110_000 && Number.isFinite(record.x) && (!best || off < best.off)) best = { ...record, off };
    }
    return best;
  }
  // 사건 때 가까이 있던 순서
  function closest(event) {
    return alivePlayers().filter((item) => item.id !== myId()).map((item) => {
      const record = recordAt(item, event.at);
      return record ? { player: item, record, distance: gap(record, event) } : null;
    }).filter(Boolean).sort((a, b) => a.distance - b.distance);
  }
  function suggestReason(target) {
    const event = state.map.incident ? incident(state.map.incident) : incidents()[0];
    const record = event && target ? recordAt(target, event.at) : null;
    return record ? `사건 때 ${josa(target.nickname, "이/가")} ${dongOf(record.location)}에 있었어요` : "";
  }
  const nearestRestroom = () => game()?.world.restrooms?.[0] || null;
  function prey() {
    const spots = (game()?.nearbyCoordinates || []).filter((item) => item.alive && item.id !== myId() && !isAlly(item.id));
    return spots.map((item) => ({ ...item, crowd: spots.filter((other) => other.id !== item.id && gap(other, item) <= 300).length }))
      .sort((a, b) => a.distance + a.crowd * 900 - (b.distance + b.crowd * 900));
  }
  const inReach = () => isMafia() ? prey().filter((item) => item.distance <= TOUCH).sort((a, b) => a.distance - b.distance)[0] || null : null;
  const tripMs = (point) => gap(here(), point) / 1000 * Number(game()?.world.transitStepMs || 20_000);
  function tripTarget() {
    const target = game()?.world.transit?.destination;
    if (!target) return "";
    const world = game().world;
    const known = Object.keys(PLACES).find((id) => world.facilities[id] && gap(world.facilities[id], target) <= 10);
    if (known) return world.facilities[known].name;
    if ((world.restrooms || []).some((item) => gap(item, target) <= 10) && isMafia()) return "화장실";
    const followed = state.follow && player(state.follow);
    return followed ? followed.nickname : dongOf(world.transit.destinationLocation) || "고른 곳";
  }
  const canVote = () => Boolean(me()?.alive);
  const needsApproval = () => vote().status === "proposal" && canVote() && vote().draft?.accusedId !== myId() && !vote().approvals.has(myId());
  const myBallot = () => vote().ballots?.get?.(myId()) || null;
  const needsBallot = () => vote().status === "active" && canVote() && !myBallot()?.done;
  const unreadReports = () => (game()?.socialFeed || []).filter((post) => ["witness", "blood"].includes(post.kind) && post.at > state.seen.reports).length;
  const visibleMessages = () => (game()?.messages || []).filter((message) => message.system || !me()?.blocks?.has?.(message.authorId));
  const unreadChat = () => visibleMessages().filter((message) => !message.system && !message.own && message.at > state.seen.chat).length;

  /* ---------- 노란 줄: 지금 할 일 ---------- */
  const button = (label, action, data = {}) => ({ label, act: action, data });
  function coach() {
    if (!state.practice && !state.connected) return { text: "연결이 끊겼어요. 다시 연결하는 중이에요." };
    const own = me();
    if (!own) return { text: "게임을 불러오는 중이에요." };
    const script = state.practice?.coach?.(state);
    if (script) return script;
    if (own.controlMode === "beginner" && own.alive) return { text: `AI가 대신 하고 있어요. ${String(own.assistantStatus || "").replace(/ · UI 조작 중/, "")}`, button: button("내가 하기", "auto") };
    const box = vote();
    if (!own.alive) {
      const alone = !(room()?.members || []).some((member) => !member.isBot && member.id !== own.id);
      return alone
        ? { text: "탈락했어요. 끝까지 지켜보거나 새로 시작하세요.", button: button("새로 하기", "quick") }
        : { text: "탈락했어요. 탈락한 사람끼리는 채팅할 수 있어요.", button: state.win === "chat" ? null : button("채팅 열기", "open", { win: "chat" }) };
    }
    if (box.status === "active") {
      if (needsBallot()) {
        if (state.win === "vote") return { text: "의심 가는 사람을 고르고 투표하세요." };
        return { text: "투표가 열렸어요. 누가 마피아인지 고르세요.", button: button("투표하기", "open", { win: "vote" }) };
      }
      return { text: `투표했어요. ${box.voterCount - box.voterDoneCount}명을 더 기다리고 있어요.` };
    }
    if (box.status === "proposal") {
      if (box.draft?.accusedId === own.id) return { text: "내가 의심받고 있어요. 채팅으로 아니라고 말하세요.", button: state.win === "chat" ? null : button("채팅 열기", "open", { win: "chat" }) };
      if (needsApproval()) {
        const name = player(box.draft?.accusedId)?.nickname || "그 사람";
        return state.win === "vote" ? { text: `${josa(name, "을/를")} 투표에 부칠지 정하세요.` } : { text: `누가 ${josa(name, "을/를")} 투표에 올렸어요. 이유를 보세요.`, button: button("이유 보기", "open", { win: "vote" }) };
      }
    }
    return isMafia() ? coachMafia() : coachCitizen();
  }
  function coachMafia() {
    const data = game();
    const world = data.world;
    const task = world.facilityTask;
    if (task?.own && task.action === "restroom.clean") return { text: `피를 씻는 중이에요. ${left(task.completesAt - now())} 남았어요. 움직이지 마세요.` };
    if (task?.own && task.action === "power.hack") return { text: `정전을 내는 중이에요. ${left(task.completesAt - now())} 남았어요.` };
    if (data.mafiaBystanders.length && !state.silence.length) return { text: `목격자가 ${data.mafiaBystanders.length}명 있어요. 제보하기 전에 막으세요.`, button: button("목격자 막기", "silence") };
    if (data.myBloodRisk) {
      const toilet = nearestRestroom();
      if (waterOut()) return { text: `수도가 끊겼어요. ${left(world.facilities.waterActiveUntil - now())} 뒤에 씻을 수 있어요.` };
      if (toilet && gap(here(), toilet) <= 10) return { text: "화장실에 왔어요. 피를 씻으세요.", button: button("피 씻기", "clean") };
      if (world.transit && tripTarget() === "화장실") return { text: `화장실로 가는 중이에요. ${left(world.transit.arrivesAt - now())} 남았어요.` };
      return { text: "옷에 피가 묻었어요. 화장실에서 씻으세요.", button: button("화장실 가기", "toilet") };
    }
    const target = inReach();
    if (target) return { text: `${josa(target.nickname, "이/가")} 바로 옆에 있어요. 주변에 사람이 없으면 지금이에요.`, button: button(`${target.nickname} 암살하기`, "kill", { id: target.id }) };
    if (state.win === "travel" && state.map.pick) return { text: `${josa(state.map.pick.name, "으로/로")} 가려면 ‘가기’를 누르세요.` };
    if (world.transit) return { text: `${state.follow ? `${tripTarget()}에게` : josa(tripTarget(), "으로/로")} 가는 중이에요. ${left(world.transit.arrivesAt - now())} 남았어요.` };
    if (busStopped()) return { text: `버스가 멈췄어요. ${left(world.transitPausedUntil - now())} 뒤에 움직일 수 있어요.` };
    const next = prey()[0];
    if (next) return { text: "혼자 있는 시민을 찾아가세요.", button: button(`${next.nickname}에게 가기`, "follow", { id: next.id }) };
    return { text: "들키지 않게 돌아다니세요." };
  }
  function coachCitizen() {
    const world = game().world;
    const task = world.facilityTask;
    if (task?.own) return { text: `${TASKS[task.action]?.doing || "일하는 중이에요."} ${left(task.completesAt - now())} 남았어요.` };
    if (state.praying) return { text: "기도하는 중이에요. 30초마다 내 위치가 더 자주 기록돼요." };
    if (state.win === "travel" && state.map.pick) return { text: `${josa(state.map.pick.name, "으로/로")} 가려면 ‘가기’를 누르세요.` };
    const latest = incidents()[0];
    if (state.win === "reports" && latest && !state.seen.incidents.has(latest.id)) return { text: "사건이 난 곳을 지도에서 보세요." };
    if (unreadReports() && state.win !== "reports") return { text: "새 제보가 왔어요. 어디서 일어났는지 보세요.", button: button("제보 보기", "open", { win: "reports" }) };
    if (state.win === "map" && state.map.incident && incident(state.map.incident)) {
      if (!state.map.person) return { text: "사건 때 가까이 있던 사람의 이름을 누르세요." };
      const name = player(state.map.person)?.nickname || "";
      return votesLeft() && vote().status === "idle"
        ? { text: `의심되면 ${josa(name, "을/를")} 투표에 올리세요. 아니면 다른 사람을 눌러 보세요.` }
        : { text: "수상하면 채팅으로 알려 주세요.", button: button("채팅 열기", "open", { win: "chat" }) };
    }
    if (state.win === "vote" && vote().status === "idle" && votesLeft()) return { text: state.voteChoice ? "이유를 확인하고 투표에 올리세요." : "의심 가는 사람을 고르세요." };
    if (powerOut()) {
      if (atPlace("power")) return { text: "전기 관리소에 왔어요. 전기를 켜세요.", button: button("전기 켜기 · 6초", "facility", { do: "power.repair" }) };
      if (!world.transit && !busStopped()) return { text: "정전이라 먼 곳이 안 보여요. 전기를 켤 수 있어요.", button: button("전기 관리소 가기", "goplace", { id: "power" }) };
    }
    const blood = latest?.kind === "blood" && now() - latest.last < 90_000;
    if (blood && !waterOut() && Number(world.facilities.water.readyAt || 0) <= now()) {
      if (atPlace("water")) return { text: "수도 관리소에 왔어요. 수도를 끊으세요.", button: button("수도 끊기 · 9초", "facility", { do: "water.shut" }) };
      if (!world.transit && !busStopped()) return { text: "마피아 옷에 피가 묻었어요. 수도를 끊으면 못 씻어요.", button: button("수도 관리소 가기", "goplace", { id: "water" }) };
    }
    if (world.transit) return { text: `${josa(tripTarget(), "으로/로")} 가는 중이에요. ${left(world.transit.arrivesAt - now())} 남았어요.` };
    if (!latest) return state.win === "map"
      ? { text: "아직 사건이 없어요. 누가 어디에 있는지 봐 두세요." }
      : { text: "아직 사건이 없어요. 누가 어디에 있는지 봐 두세요.", button: button("지도 보기", "nowmap") };
    if (now() - latest.last < 120_000) return { text: "누가 가까이 있었는지 이야기해 보세요.", button: state.win === "chat" ? null : button("채팅 열기", "open", { win: "chat" }) };
    return { text: "여러 사건에 겹치는 사람을 찾아보세요.", button: button("사건 다시 보기", "showevent", { id: latest.id }) };
  }

  /* ---------- 할 수 있는 일 ---------- */
  const TASKS = {
    "power.hack": { name: "정전 내는 중", doing: "정전을 내는 중이에요.", ms: 9_000 },
    "power.repair": { name: "전기 켜는 중", doing: "전기를 켜는 중이에요.", ms: 6_000 },
    "water.shut": { name: "수도 끊는 중", doing: "수도를 끊는 중이에요.", ms: 9_000 },
    "garage.tire": { name: "바퀴 가는 중", doing: "바퀴를 가는 중이에요.", ms: 4_000 },
    "restroom.clean": { name: "피 씻는 중", doing: "피를 씻는 중이에요.", ms: 60_000 },
  };
  function actionCard({ title, why, tone = "", action, data = {}, off = false, key }) {
    return `<button class="card ${off ? "off" : tone}" data-key="a-${esc(key || action)}" data-act="${action}"${attrs(data)}${off ? " disabled" : ""}><b>${esc(title)}</b><span>${esc(why)}</span></button>`;
  }
  function actionList() {
    const data = game();
    const own = me();
    const world = data.world;
    const list = [];
    if (!own?.alive) {
      list.push(actionCard({ title: "모두의 위치 보기", why: "누가 마피아인지 맞혀 보세요", action: "nowmap" }));
      list.push(actionCard({ title: "채팅 보기", why: "탈락한 사람끼리 이야기해요", action: "open", data: { win: "chat" }, key: "chat" }));
      return list;
    }
    const task = world.facilityTask;
    if (task?.own) {
      const total = task.action === "restroom.clean" ? data.cleanSeconds * 1000 : TASKS[task.action]?.ms || 9_000;
      const done = clamp(100 - (task.completesAt - now()) / total * 100, 4, 100);
      list.push(`<div class="card" data-key="task"><b>${esc(TASKS[task.action]?.name || "일하는 중")} · ${left(task.completesAt - now())}</b><span>끝날 때까지 움직이지 마세요</span><div class="progress"><i data-style="width:${done.toFixed(0)}%"></i></div></div>`);
    }
    if (isMafia()) {
      const target = inReach();
      if (target) list.push(actionCard({ title: `${target.nickname} 암살하기`, why: "바로 옆에 있어요", tone: "red", action: "kill", data: { id: target.id } }));
      if (data.mafiaBystanders.length) list.push(actionCard({ title: `목격자 ${data.mafiaBystanders.length}명 막기`, why: "제보하기 전에 암살해요", action: "silence" }));
      if (!target) {
        const next = prey()[0];
        if (next) list.push(actionCard({ title: `${next.nickname}에게 가기`, why: `버스로 ${left(tripMs(next))} 걸려요`, action: "follow", data: { id: next.id } }));
      }
      if (data.myBloodRisk && !(task?.own && task.action === "restroom.clean")) {
        const toilet = nearestRestroom();
        const inside = toilet && gap(here(), toilet) <= 10;
        list.push(actionCard({
          title: `피 씻기 · ${left(data.cleanSeconds * 1000)}`, action: "clean", off: !inside || waterOut(),
          why: waterOut() ? `수도가 ${left(world.facilities.waterActiveUntil - now())} 뒤에 돌아와요` : inside ? "씻는 동안 움직이지 마세요" : "화장실에 가면 할 수 있어요",
        }));
      }
      const jump = Number(data.teleportReadyAt || 0) - now();
      list.push(actionCard({ title: jump > 0 ? `순간이동 · ${left(jump)} 뒤` : "순간이동", why: "고른 사람 옆으로 바로 가요", action: "open", data: { win: "teleport" }, off: jump > 0, key: "teleport" }));
      if (atPlace("power") && own.jobId !== "power_worker") {
        const wait = Number(world.facilities.power.readyAt || 0) - now();
        list.push(actionCard({ title: wait > 0 ? `정전 내기 · ${left(wait)} 뒤` : "정전 내기 · 9초", why: "시민의 지도를 1분 30초 가려요", action: "facility", data: { do: "power.hack" }, off: wait > 0 || Boolean(task), key: "hack" }));
      }
    } else {
      if (atPlace("water")) {
        const wait = Number(world.facilities.water.readyAt || 0) - now();
        list.push(actionCard({ title: wait > 0 ? `수도 끊기 · ${left(wait)} 뒤` : "수도 끊기 · 9초", why: "마피아가 피를 못 씻게 막아요", action: "facility", data: { do: "water.shut" }, off: wait > 0 || Boolean(task), key: "water" }));
      }
      if (atPlace("power") && own.jobId !== "power_worker") list.push(actionCard({ title: "전기 켜기 · 6초", why: powerOut() ? "모두의 지도가 다시 보여요" : "정전되면 할 수 있어요", action: "facility", data: { do: "power.repair" }, off: !powerOut() || Boolean(task), key: "repair" }));
      if (atPlace("garage")) list.push(actionCard({ title: "바퀴 갈기 · 4초", why: `버스가 빨라져요 · ${data.tireChanges}번 했어요`, action: "facility", data: { do: "garage.tire" }, off: Boolean(task), key: "tire" }));
      if (atPlace("restaurant")) {
        const wait = Number(data.soupReadyAt || 0) - now();
        list.push(actionCard({ title: wait > 0 ? `순두부 먹기 · ${left(wait)} 뒤` : "순두부 먹기", why: `암살당하면 마피아에게 피가 더 묻어요 · ${data.soupBonus}그릇`, action: "facility", data: { do: "restaurant.soup" }, off: wait > 0, key: "soup" }));
      }
      if (atPlace("church")) list.push(actionCard({ title: state.praying ? "기도 그만하기" : "기도하기 · 30초", why: `내 위치가 ${data.recordSeconds}초마다 기록돼요`, action: "pray", tone: state.praying ? "pick" : "" }));
      list.push(actionCard({ title: "사람들 위치 보기", why: "누가 어디 있었는지 알려줘요", action: "open", data: { win: "people" }, key: "people" }));
    }
    list.push(...jobCards(own, data));
    if (world.transit) list.push(actionCard({ title: "버스에서 내리기", why: `${tripTarget()}까지 ${left(world.transit.arrivesAt - now())} 남았어요`, action: "stop" }));
    else list.push(actionCard({ title: "다른 곳으로 가기", why: busStopped() ? `버스가 ${left(world.transitPausedUntil - now())} 뒤에 다녀요` : "지도에서 갈 곳을 눌러요", action: "open", data: { win: "travel" }, off: busStopped(), key: "travel" }));
    if (own.jobId && own.jobId !== "civilian") list.push(`<p class="soft" data-key="job">내 직업 · <b>${esc(jobName(own.jobId))}</b><br>${esc(JOBS[own.jobId][1])}</p>`);
    return list;
  }
  function jobCards(own, data) {
    const cards = [];
    const timed = (readyAt, title, rest) => {
      const wait = Number(readyAt || 0) - now();
      return actionCard({ ...rest, title: wait > 0 ? `${title} · ${left(wait)} 뒤` : title, off: wait > 0 || Boolean(rest.off) });
    };
    if (own.jobId === "impersonator" && own.role === "citizen") {
      if (data.possessedBodyId) cards.push(actionCard({ title: "내 모습으로 돌아가기", why: `지금은 ${data.possessedBodyNickname}인 척하고 있어요`, action: "release" }));
      else cards.push(actionCard({ title: "사칭하기", why: data.impersonationTargets.length ? "탈락한 사람인 척해요" : "탈락한 시민이 생기면 할 수 있어요", action: "open", data: { win: "impersonate" }, off: !data.impersonationTargets.length, key: "impersonate" }));
    }
    if (own.jobId === "power_worker") {
      if (own.role === "mafia") cards.push(timed(data.powerWorkerHackReadyAt, "멀리서 정전 내기", { why: "시민의 지도를 1분 30초 가려요", action: "facility", data: { do: "power.hack" }, off: powerOut(), key: "job" }));
      else {
        const hacking = data.world.facilityTask?.action === "power.hack";
        cards.push(actionCard({ title: hacking ? "정전 막기" : "전기 바로 켜기", why: hacking || powerOut() ? "어디서든 할 수 있어요" : "정전되면 할 수 있어요", action: "facility", data: { do: "power.repair" }, off: !hacking && !powerOut(), key: "job" }));
      }
    }
    if (own.jobId === "agitator") cards.push(timed(data.agitatorReadyAt, "행인 눈 밝히기", { why: "고른 칸의 행인이 더 멀리 봐요", action: "open", data: { win: "agitate" }, key: "job" }));
    if (own.jobId === "social_admin") cards.push(timed(data.socialDeleteReadyAt, "제보 지우기", { why: "제보 하나를 없애요", action: "open", data: { win: "reports" }, key: "job" }));
    if (own.jobId === "bus_union") cards.push(timed(data.transitStopReadyAt, "버스 멈추기", { why: "2분 30초 동안 아무도 못 타요", action: "pausebus", off: busStopped(), key: "job" }));
    return cards;
  }

  /* ---------- 지도 ---------- */
  const textWidth = (text, size) => [...String(text)].reduce((sum, c) => sum + (/[\u3131-\uD79D]/.test(c) ? size * 0.93 : c === " " ? size * 0.3 : size * 0.6), 0);
  function project(point) {
    const { zoom, x, y, w, h } = state.map;
    const pad = 26;
    return { left: w / 2 + (point.x - x) * (w - pad * 2) / WORLD * zoom, top: h / 2 + (point.y - y) * (h - pad * 2) / WORLD * zoom };
  }
  function unproject(px, py) {
    const { zoom, x, y, w, h } = state.map;
    const pad = 26;
    return { x: clamp(Math.round(x + (px - w / 2) * WORLD / ((w - pad * 2) * zoom)), 0, WORLD), y: clamp(Math.round(y + (py - h / 2) * WORLD / ((h - pad * 2) * zoom)), 0, WORLD) };
  }
  function holdMap() {
    const half = WORLD / 2 / state.map.zoom;
    state.map.x = clamp(state.map.x, half, WORLD - half);
    state.map.y = clamp(state.map.y, half, WORLD - half);
  }
  // 이름표가 겹치지 않게 자리를 고른다. 자리가 없으면 동그라미만 남긴다.
  function layout(pins, reserved) {
    const { w, h } = state.map;
    for (let round = 0; round < 6; round += 1) {
      for (let i = 0; i < pins.length; i += 1) for (let j = i + 1; j < pins.length; j += 1) {
        const a = pins[i];
        const b = pins[j];
        const need = (a.r + b.r) + 3;
        const dx = b.left - a.left || 0.1 * (j - i);
        const dy = b.top - a.top;
        const distance = Math.hypot(dx, dy);
        if (distance >= need) continue;
        const push = (need - distance) / 2;
        const share = a.fixed ? 0 : b.fixed ? 2 : 1;
        a.left -= dx / distance * push * share; a.top -= dy / distance * push * share;
        const back = b.fixed ? 0 : a.fixed ? 2 : 1;
        b.left += dx / distance * push * back; b.top += dy / distance * push * back;
      }
    }
    const taken = [...reserved, ...pins.map((pin) => ({ l: pin.left - pin.r, t: pin.top - pin.r, r: pin.left + pin.r, b: pin.top + pin.r, own: pin }))];
    const clash = (box, pin) => box.l < 4 || box.t < 2 || box.r > w - 4 || box.b > h - 2 || taken.some((other) => other.own !== pin && box.l < other.r && box.r > other.l && box.t < other.b && box.b > other.t);
    for (const pin of [...pins].sort((a, b) => b.rank - a.rank)) {
      if (!pin.name) continue;
      const wide = Math.ceil(Math.max(textWidth(pin.name, pin.small ? 17 : 20), textWidth(pin.note || "", 17))) + 6;
      const tall = (pin.small ? 22 : 26) + (pin.note ? 22 : 0);
      const spots = [
        { x: pin.r + 7, y: -tall / 2 }, { x: -pin.r - 7 - wide, y: -tall / 2, right: true },
        { x: -wide / 2, y: pin.r + 2, center: true }, { x: -wide / 2, y: -pin.r - 2 - tall, center: true },
        { x: pin.r + 2, y: 4 }, { x: pin.r + 2, y: -tall - 2 }, { x: -pin.r - 2 - wide, y: 4, right: true }, { x: -pin.r - 2 - wide, y: -tall - 2, right: true },
      ];
      const spotFound = spots.find((item) => !clash({ l: pin.left + item.x, t: pin.top + item.y, r: pin.left + item.x + wide, b: pin.top + item.y + tall }, pin))
        || (pin.must ? spots.find((item) => pin.left + item.x > 0 && pin.left + item.x + wide < w) || spots[0] : null);
      if (!spotFound) continue;
      pin.label = { ...spotFound, wide };
      taken.push({ l: pin.left + spotFound.x, t: pin.top + spotFound.y, r: pin.left + spotFound.x + wide, b: pin.top + spotFound.y + tall, own: pin });
    }
    return taken;
  }
  function mapView(mode) {
    const data = game();
    const world = data.world;
    const { w, h, zoom } = state.map;
    const travel = mode === "travel";
    const event = !travel && state.map.incident ? incident(state.map.incident) : null;
    const dark = !isMafia() && me()?.alive && powerOut();
    const pins = [];
    const add = (pin) => { const at = project(pin.point); if (at.left < -30 || at.top < -30 || at.left > w + 30 || at.top > h + 30) return; pins.push({ r: 18, rank: 1, ...pin, ...at }); };

    // 나
    add({ key: "me", kind: "me", point: here(), name: data.possessedBodyId ? `나 (${data.possessedBodyNickname})` : "나", note: "", rank: 9, must: true, fixed: true, id: myId() });
    // 사람들
    const nearest = event ? closest(event)[0]?.distance : null;
    for (const item of data.nearbyCoordinates) {
      const target = player(item.id);
      if (item.id === myId() || !item.alive || !target) continue;
      let point = item;
      let note = item.live ? (item.distance <= TOUCH ? "바로 옆" : "지금 여기") : ago(item.updatedAt);
      let rank = item.live ? 4 : 3;
      if (event) {
        const record = recordAt(target, event.at);
        if (!record) continue;
        point = record;
        const distance = gap(record, event);
        note = `사건에서 ${meters(distance)}`;
        rank = 6 - distance / 3_000 + (distance === nearest ? 1 : 0);
      }
      add({ key: `p-${item.id}`, kind: "person", id: item.id, point, face: [...item.nickname][0] || "?", name: item.nickname, note: isAlly(item.id) ? "우리 편" : note, rank: state.map.person === item.id ? 8 : rank, must: state.map.person === item.id, hint: state.practice?.hint?.(state) === item.id });
    }
    // 시설과 화장실
    if (!event) for (const [id, info] of Object.entries(PLACES)) {
      const facility = world.facilities[id];
      if (!facility || (dark && id !== "power")) continue;
      add({ key: `f-${id}`, kind: `place ${id}`, id, point: facility, icon: info.icon, name: facility.name, rank: travel ? 5 : 0.5, small: true, must: travel });
    }
    if (isMafia() && !event) (world.restrooms || []).slice(0, zoom > 1.6 ? 10 : travel ? 4 : 1).forEach((item, index) => add({ key: `w-${item.id}`, kind: "place", id: item.id, point: item, icon: "toilet", name: "화장실", rank: index ? 0.3 : 5, small: true }));
    // 사건
    const events = event ? [event] : travel ? [] : incidents().filter((item) => now() - item.last < 180_000).slice(0, 4);
    events.forEach((item, index) => add({ key: `e-${item.id}`, kind: "event", id: item.id, point: item, r: 14, face: "!", name: item.kind === "blood" ? "피 묻은 사람" : "사건", note: ago(item.at), rank: index ? 5 : 7, must: !index, fixed: true, small: true }));
    if (travel && state.map.pick && !state.map.pick.known) add({ key: "target", kind: "target", point: state.map.pick, r: 9, rank: 0, fixed: true });

    const card = travel ? travelCard() : personCard(event);
    const reserved = [{ l: w - 64, t: 0, r: w, b: 160 }];
    if (card) reserved.push({ l: 0, t: h - 112, r: w, b: h });
    else if (!travel && incidents().length) reserved.push({ l: 0, t: h - 62, r: 250, b: h });
    const taken = layout(pins, reserved);

    const dongs = dongCenters(world).map(({ name, x, y }) => {
      const at = project({ x, y });
      const half = textWidth(name, 17) / 2 + 3;
      const box = { l: at.left - half, t: at.top - 12, r: at.left + half, b: at.top + 12 };
      if (box.l < 0 || box.r > w || box.t < 0 || box.b > h || taken.some((other) => box.l < other.r && box.r > other.l && box.t < other.b && box.b > other.t)) return "";
      taken.push(box);
      return `<span class="dong" data-key="d-${name}" data-style="left:${at.left.toFixed(1)}px;top:${at.top.toFixed(1)}px">${name}</span>`;
    }).join("");

    return `<div class="map${travel ? " picking" : ""}" id="map" data-map="${mode}">
      ${groundView(world, events, travel, event)}${dongs}${pins.map(pinView).join("")}
      ${dark ? `<div class="blackout" data-key="dark">정전이라 500m 안만 보여요 · ${left(world.facilities.powerActiveUntil - now())}</div>` : ""}
      <div class="map-tools" data-key="tools">
        <button class="btn" data-act="zoom" data-by="1.6" aria-label="지도 크게">${icon("plus", 24)}</button>
        <button class="btn" data-act="zoom" data-by="0.625" aria-label="지도 작게"${zoom <= 1 ? " disabled" : ""}>${icon("minus", 24)}</button>
      </div>
      ${!travel && !card && incidents().length ? `<div class="map-modes" data-key="modes">
        <button class="btn${event ? "" : " on"}" data-act="nowmap">지금 위치</button>
        <button class="btn${event ? " on" : ""}" data-act="showevent" data-id="${esc((event || incidents()[0]).id)}">사건 때 위치</button>
      </div>` : ""}
      ${card}
    </div>`;
  }
  const dongCache = new Map();
  function dongCenters(world) {
    if (dongCache.size) return [...dongCache.values()];
    (world.dongGrid || []).forEach((cells, y) => cells.forEach((index, x) => {
      const name = world.legalDongs[index];
      const item = dongCache.get(name) || { name, sx: 0, sy: 0, n: 0 };
      item.sx += x * 500 + 250; item.sy += y * 500 + 250; item.n += 1;
      item.x = item.sx / item.n; item.y = item.sy / item.n;
      dongCache.set(name, item);
    }));
    return [...dongCache.values()];
  }
  function groundView(world, events, travel, event) {
    const { w, h } = state.map;
    const line = (a, b, more) => { const p = project(a); const q = project(b); return `<line x1="${p.left.toFixed(1)}" y1="${p.top.toFixed(1)}" x2="${q.left.toFixed(1)}" y2="${q.top.toFixed(1)}" ${more}/>`; };
    const far = 900;
    let lines = "";
    for (let at = 0; at <= WORLD; at += 1000) lines += line({ x: at, y: -far }, { x: at, y: WORLD + far }, 'stroke="#ddd8c5" stroke-width="2"') + line({ x: -far, y: at }, { x: WORLD + far, y: at }, 'stroke="#ddd8c5" stroke-width="2"');
    const areas = (event ? [event] : events.slice(0, 1)).map((item) => {
      const x = Math.min(5, Math.floor(item.x / 1000)) * 1000;
      const y = Math.min(5, Math.floor(item.y / 1000)) * 1000;
      const p = project({ x, y });
      const q = project({ x: x + 1000, y: y + 1000 });
      return `<rect x="${(p.left + 1).toFixed(1)}" y="${(p.top + 1).toFixed(1)}" width="${(q.left - p.left - 2).toFixed(1)}" height="${(q.top - p.top - 2).toFixed(1)}" fill="#f6c9c4"/>`;
    }).join("");
    const zones = (world.agitatorZones || []).map((zone) => {
      const p = project({ x: zone.x * 500, y: zone.y * 500 });
      const q = project({ x: zone.x * 500 + 500, y: zone.y * 500 + 500 });
      return `<rect x="${p.left.toFixed(1)}" y="${p.top.toFixed(1)}" width="${(q.left - p.left).toFixed(1)}" height="${(q.top - p.top).toFixed(1)}" fill="#cfe0ff"/>`;
    }).join("");
    const roads = line({ x: 3500, y: -far }, { x: 3500, y: WORLD + far }, 'stroke="#fff" stroke-width="12"') + line({ x: -far, y: 2000 }, { x: WORLD + far, y: 2000 }, 'stroke="#fff" stroke-width="12"');
    let extra = "";
    const goal = travel && state.map.pick ? state.map.pick : world.transit?.destination;
    const color = isMafia() ? "#b3261e" : "#1d4fb8";
    if (goal) extra += line(here(), goal, `stroke="${color}" stroke-width="5" stroke-dasharray="11 9"`);
    const watching = !travel && state.map.person ? player(state.map.person) : null;
    if (watching && !event) {
      const trail = (watching.locationHistory || []).slice(-6).filter((item) => Number.isFinite(item.x));
      for (let i = 1; i < trail.length; i += 1) extra += line(trail[i - 1], trail[i], 'stroke="#11202d" stroke-width="3" stroke-dasharray="3 7"');
      for (const item of trail) { const p = project(item); extra += `<circle cx="${p.left.toFixed(1)}" cy="${p.top.toFixed(1)}" r="5" fill="#11202d"/>`; }
    }
    return `<svg class="ground" data-key="ground" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${areas}${zones}${lines}${roads}${extra}</svg>`;
  }
  function pinView(pin) {
    const label = pin.label;
    const face = pin.icon ? icon(pin.icon, 24) : esc(pin.face || "");
    const kind = `${pin.kind}${pin.kind === "person" && state.map.person === pin.id ? " sel" : ""}${pin.hint ? " hint" : ""}`;
    const text = [pin.name, pin.note].filter(Boolean).join(", ");
    const align = label?.right ? "text-align:right;" : label?.center ? "text-align:center;" : "";
    const inner = `<span class="dot">${face}</span>${label ? `<span class="label" data-style="left:${label.x.toFixed(0)}px;top:${label.y.toFixed(0)}px;width:${label.wide}px;${align}"><b>${esc(pin.name)}</b>${pin.note ? `<span>${esc(pin.note)}</span>` : ""}</span>` : ""}`;
    const position = `data-style="left:${pin.left.toFixed(1)}px;top:${pin.top.toFixed(1)}px"`;
    return pin.kind === "me" || pin.kind === "target"
      ? `<div class="pin ${kind}" data-key="${esc(pin.key)}" ${position}>${inner}</div>`
      : `<button class="pin ${kind}" data-key="${esc(pin.key)}" data-act="pin" data-kind="${pin.kind.split(" ")[0]}" data-id="${esc(pin.id)}" aria-label="${esc(text)}" ${position}>${inner}</button>`;
  }
  function travelCard() {
    const world = game().world;
    const pick = state.map.pick;
    if (pick) {
      return `<div class="map-card" data-key="card"><div class="grow"><h3 class="big">${esc(josa(pick.name, "으로/로"))} 갈까요?</h3><p>${busStopped() ? `버스가 ${left(world.transitPausedUntil - now())} 뒤에 다시 다녀요` : `버스로 ${left(tripMs(pick))} 걸려요`}${pick.why ? ` · ${esc(pick.why)}` : ""}</p></div>
        <button class="btn" data-act="unpick">취소</button><button class="black" data-act="depart"${busStopped() ? " disabled" : ""}>가기</button></div>`;
    }
    if (world.transit) {
      return `<div class="map-card" data-key="card"><div class="grow"><h3 class="mid">${esc(josa(tripTarget(), "으로/로"))} 가는 중이에요</h3><p>${left(world.transit.arrivesAt - now())} 뒤에 도착해요</p></div><button class="btn" data-act="stop">내리기</button></div>`;
    }
    return "";
  }
  function personCard(event) {
    const target = state.map.person ? player(state.map.person) : null;
    if (!target?.alive) return "";
    const point = spot(target.id);
    let line = point ? `${point.live ? "지금" : ago(point.updatedAt)} ${place(point.location)}` : "정전이라 안 보여요";
    const record = event ? recordAt(target, event.at) : null;
    if (record) line = `사건 때 ${place(record.location)}, 여기서 ${meters(gap(record, event))}`;
    const canOpen = me()?.alive && vote().status === "idle" && votesLeft() > 0 && !isAlly(target.id);
    return `<div class="map-card" data-key="card"><div class="grow"><h3 class="mid">${esc(target.nickname)}</h3><p>${esc(line)}</p></div>
      <button class="btn" data-act="person" data-id="${esc(target.id)}">기록 보기</button>
      ${isMafia() && me()?.alive && !isAlly(target.id) ? `<button class="btn" data-act="follow" data-id="${esc(target.id)}">가기</button>` : ""}
      ${canOpen ? `<button class="${event ? "black" : "btn"}" data-act="accuse" data-id="${esc(target.id)}">투표에 올리기</button>` : ""}</div>`;
  }

  /* ---------- 창 ---------- */
  const TILES = [["people", "사람들"], ["map", "지도"], ["reports", "제보"], ["chat", "채팅"], ["travel", "이동"], ["vote", "투표"], ["alerts", "알림"], ["help", "도움말"]];
  const avatar = (item) => item.avatarUrl ? `<span class="avatar"><img src="${esc(item.avatarUrl)}" alt="" referrerpolicy="no-referrer"></span>` : `<span class="avatar" aria-hidden="true">${esc([...String(item.nickname || "?")][0])}</span>`;
  function windowFrame(title, note, body, { flush = false, column = false, time = "" } = {}) {
    return `<section class="window main" data-key="window-${esc(state.win)}" aria-label="${esc(title)}"><header class="titlebar"><h2>${esc(title)}</h2><p>${esc(note)}</p>${time ? `<time>${esc(time)}</time>` : ""}<button class="close" data-act="close" aria-label="창 닫기">${icon("x", 20)}</button></header>
      <div class="window-body${flush ? " flush" : ""}${column ? " column" : ""}">${body}</div></section>`;
  }
  const WINDOWS = {
    map: () => windowFrame("지도", state.map.incident ? "사건이 났을 때 모두의 위치예요" : isMafia() || !me()?.alive ? "모두의 지금 위치가 보여요" : "이름을 누르면 어디에 있었는지 보여요", mapView("map"), { flush: true }),
    travel: () => windowFrame("이동", "가고 싶은 곳을 누르세요", mapView("travel"), { flush: true }),
    reports: () => {
      const events = incidents();
      const deleting = me()?.alive && me()?.jobId === "social_admin" && Number(game().socialDeleteReadyAt || 0) <= now();
      const rows = events.map((item) => ({ at: item.last, html: () => {
        const first = item.id === events[0].id && !state.seen.incidents.has(item.id);
        return `<article class="report" data-key="r-${esc(item.id)}"><div class="grow"><h3>${esc(place(item.location))} <small>${ago(item.last)}</small></h3><p>${esc(item.text)}</p><span class="soft">${item.count}명이 봤어요</span></div>
          ${deleting ? `<button class="btn danger" data-act="erase" data-id="${esc(item.posts[item.posts.length - 1])}">지우기</button>` : ""}
          <button class="${first ? "black" : "btn"}" data-act="showevent" data-id="${esc(item.id)}">지도에서 보기</button></article>`;
      } }));
      for (const post of game().socialFeed) {
        if (["witness", "blood"].includes(post.kind)) continue;
        rows.push({ at: post.at, html: () => `<div class="notice" data-key="n-${esc(post.id)}"><b>알림</b> · ${ago(post.at)} · ${esc(post.text)}</div>` });
      }
      const list = rows.sort((a, b) => b.at - a.at).slice(0, 60).map((row) => row.html()).join("");
      return windowFrame("제보", "지나가던 사람이 본 것만 올라와요", `<div class="stack">${list || `<div class="notice">아직 제보가 없어요. 사건이 나면 여기에 올라와요.</div>`}</div>`);
    },
    people: () => state.person && player(state.person) ? personView(player(state.person)) : peopleView(),
    chat: chatView,
    vote: voteView,
    alerts: alertsView,
    help: helpView,
    teleport: () => windowFrame("순간이동", "고른 사람 옆으로 바로 가요", `<div class="stack">${prey().map((item) => `<button class="card person" data-key="t-${esc(item.id)}" data-act="teleport" data-id="${esc(item.id)}">${avatar(player(item.id) || item)}<span class="info"><b>${esc(item.nickname)}</b><br>${esc(place(item.location))} · ${item.crowd ? `가까이에 ${item.crowd}명 있어요` : "혼자 있어요"}</span></button>`).join("")}</div>`),
    impersonate: () => windowFrame("사칭", "누구인 척할까요? 그 사람이 있던 곳으로 가요", `<div class="stack">${game().impersonationTargets.map((item) => `<button class="card" data-key="i-${esc(item.id)}" data-act="possess" data-id="${esc(item.id)}"><b>${esc(item.nickname)}</b><span>${esc(place(item.location))}에서 탈락했어요</span></button>`).join("") || `<div class="notice">아직 탈락한 시민이 없어요.</div>`}</div>`),
    agitate: () => windowFrame("행인 눈 밝히기", "칸을 1~4개 고르세요", `<div class="stack">${cellsView()}<button class="black" data-act="agitate"${state.cells.length && state.cells.length <= 4 ? "" : " disabled"}>${state.cells.length > 4 ? "4칸까지만 고를 수 있어요" : `${state.cells.length}칸에 쓰기`}</button></div>`),
  };
  function peopleView() {
    const event = incidents()[0];
    const rank = new Map((event ? closest(event) : []).map((item) => [item.player.id, item]));
    const list = alivePlayers().filter((item) => item.id !== myId()).sort((a, b) => (rank.get(a.id)?.distance ?? 1e9) - (rank.get(b.id)?.distance ?? 1e9) || (spot(a.id)?.distance ?? 1e9) - (spot(b.id)?.distance ?? 1e9));
    const gone = game().players.length - alivePlayers().length;
    return windowFrame("사람들", event ? "지난 사건 때 가까웠던 순서예요" : "누르면 어디에 있었는지 보여요", `<div class="stack">
      ${list.map((item) => {
        const point = spot(item.id);
        const near = rank.get(item.id);
        return `<button class="card person" data-key="p-${esc(item.id)}" data-act="person" data-id="${esc(item.id)}">${avatar(item)}<span class="info"><b>${esc(item.nickname)}</b>${isAlly(item.id) ? ' <span class="tag">우리 편</span>' : ""}<br>${point ? `${point.live ? "지금" : ago(point.updatedAt)} ${esc(place(point.location))}` : "정전이라 안 보여요"}</span>${near ? `<span class="soft">사건에서 ${meters(near.distance)}</span>` : ""}</button>`;
      }).join("")}
      ${gone ? `<div class="notice" data-key="gone">탈락한 사람 ${gone}명</div>` : ""}</div>`);
  }
  function personView(target) {
    const events = incidents();
    const records = [...(target.locationHistory || [])].reverse().slice(0, 24);
    const canOpen = me()?.alive && vote().status === "idle" && votesLeft() > 0 && target.alive && !isAlly(target.id) && target.id !== myId();
    const blocked = me()?.blocks?.has?.(target.id);
    return windowFrame(target.nickname, "1분 30초마다 남은 위치 기록이에요", `<div class="stack">
      <div class="row wrap"><button class="btn" data-act="person" data-id="">사람들</button><button class="btn" data-act="look" data-id="${esc(target.id)}">지도에서 보기</button>
      ${canOpen ? `<button class="btn" data-act="accuse" data-id="${esc(target.id)}">투표에 올리기</button>` : ""}
      ${!state.practice && target.id !== myId() ? `<button class="btn plain" data-act="block" data-id="${esc(target.id)}">${blocked ? "채팅 다시 보기" : "채팅 안 보기"}</button>` : ""}</div>
      ${records.length ? `<ul class="records">${records.map((item) => {
        const event = events.find((other) => Math.abs(other.at - item.at) <= 90_000 && Number.isFinite(item.x) && gap(other, item) <= 700);
        return `<li class="${event ? "hot" : ""}"><b>${esc(place(item.location))}</b><span>${event ? "사건 근처 · " : ""}${ago(item.at)}</span></li>`;
      }).join("")}</ul>` : `<div class="notice">정전이라 기록이 안 보여요.</div>`}</div>`);
  }
  const PHRASES = ["안녕하세요", "누가 수상해요?", "지금 어디 계세요?", "저는 아니에요", "투표해요", "도와주세요"];
  function chatView() {
    const data = game();
    const own = me();
    const mafia = own?.role === "mafia" && own.alive;
    const persona = mafia ? data.ownedPersonas.find((item) => item.active) : null;
    const exact = persona?.pendingLengths?.[0] || 0;
    const length = [...state.form.chat.trim()].length;
    const others = (room()?.members || []).some((member) => !member.isBot && member.id !== own?.id);
    const list = visibleMessages().slice(-120).map((message) => {
      if (message.system) return `<div class="msg sys${message.kind === "death" ? " dead" : ""}" data-key="${esc(message.id)}">${esc(message.text)}</div>`;
      return `<div class="msg${message.own ? " mine" : ""}" data-key="${esc(message.id)}"><div class="who"><b>${esc(message.own && message.nickname === own?.nickname ? "나" : message.nickname)}</b>${message.spectatorOnly ? "<span>탈락한 사람만 봐요</span>" : ""}<span>${ago(message.at)}</span></div><p>${esc(message.text)}</p></div>`;
    }).join("");
    const typing = (data.typing || []).filter((name) => name !== own?.nickname);
    return windowFrame("채팅", typing.length ? `${typing.map((name) => `${name}님`).join(", ")}이 쓰고 있어요` : own?.alive ? "모두가 함께 봐요" : "탈락한 사람끼리만 보여요", `
      ${data.pinnedChatMessage ? `<div class="notice"><b>${esc(data.pinnedChatMessage.nickname)}의 공지</b> · ${esc(data.pinnedChatMessage.text)}</div>` : ""}
      ${others && own?.alive ? `<div class="row"><button class="btn plain" data-act="mic"${state.voice.pending ? " disabled" : ""}>${state.voice.enabled ? "마이크 끄기" : "마이크 켜기"}</button><span class="soft one-line">${esc(state.voice.message)}</span></div>` : ""}
      <div class="scroll chat-list" data-stick="chat">${list || `<div class="notice">먼저 인사해 보세요.</div>`}</div>
      ${mafia && data.ownedPersonas.length > 1 ? `<label class="row"><span class="soft">누구로 말할까요?</span><select class="field grow" data-change="persona">${data.ownedPersonas.map((item) => `<option value="${esc(item.id)}"${item.active ? " selected" : ""}>${esc(item.id === own.id ? "나" : item.nickname)}</option>`).join("")}</select></label>` : ""}
      ${exact ? `<div class="notice">암살한 뒤 첫마디는 띄어쓰기까지 딱 <b>${exact}자</b>여야 해요. 지금 ${length}자예요.</div>` : `<div class="chips">${PHRASES.map((text) => `<button class="btn" data-act="say" data-text="${text}">${text}</button>`).join("")}</div>`}
      <form class="write" data-submit="chat"><input data-model="chat" value="${esc(state.form.chat)}" maxlength="240" placeholder="하고 싶은 말을 쓰세요" aria-label="채팅" autocomplete="off" enterkeyhint="send">
        ${own?.alive && own.jobId === "social_admin" ? '<button class="btn" type="button" data-act="pinchat">공지</button>' : ""}
        <button class="btn" type="submit"${exact && exact !== length ? " disabled" : ""}>보내기</button></form>`, { column: true });
  }
  function voteView() {
    const box = vote();
    const own = me();
    const draft = box.draft;
    const accused = player(draft?.accusedId);
    const proposer = player(draft?.proposerId);
    const reason = draft?.evidenceText ? `<p class="soft">${esc(proposer?.id === own?.id ? "내" : `${proposer?.nickname || "누군가"}의`)} 이유: “${esc(draft.evidenceText)}”</p>` : "";
    const others = alivePlayers().filter((item) => item.id !== own?.id);
    if (box.status === "active") {
      const ballot = myBallot();
      const picked = ballot?.choices || [];
      const open = needsBallot();
      const choice = open ? (others.some((item) => item.id === state.voteChoice) ? state.voteChoice : accused && accused.id !== own?.id ? accused.id : null) : null;
      const count = (id) => Number(box.tally?.[id] || 0);
      const rows = [...others].sort((a, b) => count(b.id) - count(a.id) || (b.id === accused?.id) - (a.id === accused?.id));
      const mine = count(own?.id);
      return windowFrame("투표", `${box.voterCount}명 중 ${box.voterDoneCount}명이 투표했어요`, `<div class="scroll stack">
        <div><h3 class="big">누가 마피아일까요?</h3>${reason}</div>
        ${rows.map((item) => `<button class="card ballot${choice === item.id || (!open && picked.includes(item.id)) ? " pick" : ""}" data-key="b-${esc(item.id)}" data-act="choose" data-id="${esc(item.id)}"${open ? "" : " disabled"}><b>${esc(item.nickname)}${isAlly(item.id) ? " (우리 편)" : ""}</b><span>${count(item.id)}표</span></button>`).join("")}
        ${mine ? `<div class="notice">나에게 ${mine}표가 왔어요.</div>` : ""}
        ${count(SKIP) ? `<div class="notice">넘어가기 ${count(SKIP)}표</div>` : ""}</div>
        ${open ? `<div class="row"><button class="black grow" data-act="ballot" data-id="${esc(choice || "")}"${choice ? "" : " disabled"}>${choice ? `${esc(player(choice).nickname)}에게 ${picked.length ? "한 번 더 " : ""}투표하기` : "사람을 먼저 고르세요"}</button><button class="btn" data-act="ballot" data-id="${SKIP}">이번엔 넘어가기</button></div>`
          : `<div class="notice">${own?.alive ? "투표했어요. 절반을 넘게 받은 사람이 탈락해요." : "탈락해서 투표할 수 없어요."}</div>`}`, { column: true, time: `${left(box.endsAt - now())} 남음` });
    }
    if (box.status === "proposal") {
      const need = Math.max(0, game().voteQuorum - box.approvals.size);
      const mine = accused?.id === own?.id;
      return windowFrame("투표", "찬성이 모이면 투표가 열려요", `<div class="stack">
        <div><h3 class="big">${mine ? "내가 투표에 올랐어요" : `${esc(josa(accused?.nickname || "이 사람", "을/를"))} 투표에 부칠까요?`}</h3>${reason}</div>
        <div class="notice">지금 ${box.approvals.size}명이 찬성했어요. ${need ? `${need}명이 더 찬성하면 투표가 열려요.` : box.draft.botInitiated ? "사람이 한 명은 찬성해야 열려요." : ""}</div>
        ${needsApproval() ? `<div class="row"><button class="black grow" data-act="approve">찬성하기</button><button class="btn" data-act="look" data-id="${esc(accused.id)}">기록 확인하기</button></div><p class="soft">찬성하지 않으려면 그냥 두면 돼요.</p>` : `<div class="notice">${mine ? "채팅으로 아니라고 말해 보세요." : own?.alive ? "찬성했어요. 다른 사람을 기다리고 있어요." : "탈락해서 투표할 수 없어요."}</div>`}</div>`, { time: `${left(box.proposalEndsAt - now())} 남음` });
    }
    const chances = votesLeft();
    const choice = others.some((item) => item.id === state.voteChoice) ? state.voteChoice : null;
    const last = box.lastResult ? `<div class="notice">지난 투표 · ${esc(box.lastResult)}</div>` : "";
    if (!own?.alive || !chances) return windowFrame("투표", "", `<div class="stack">${last}<div class="notice">${own?.alive ? "투표 기회를 모두 썼어요. 끝까지 살아남으면 시민이 이겨요." : "탈락해서 투표할 수 없어요."}</div></div>`);
    return windowFrame("투표", `한 판에 ${box.maxAttempts}번 할 수 있어요`, `<div class="scroll stack">
      <div class="row"><h3 class="big grow">누구를 투표에 올릴까요?</h3><span class="tag">${chances}번 남음</span></div>${last}
      <div class="two">${others.filter((item) => !isAlly(item.id)).map((item) => `<button class="card ballot${choice === item.id ? " pick" : ""}" data-key="b-${esc(item.id)}" data-act="choose" data-id="${esc(item.id)}"><b>${esc(item.nickname)}</b></button>`).join("")}</div></div>
      ${choice ? `<label class="lab"><span class="soft">이유를 한 줄 적으면 찬성을 얻기 쉬워요</span><input class="field" data-model="reason" value="${esc(state.form.reason)}" maxlength="100" placeholder="예: 사건 때 가까이 있었어요" autocomplete="off"></label>` : ""}
      <button class="black" data-act="propose"${choice ? "" : " disabled"}>${choice ? `${esc(josa(player(choice).nickname, "을/를"))} 투표에 올리기` : "사람을 먼저 고르세요"}</button>`, { column: true });
  }
  function cellsView() {
    const spotHere = here();
    let cells = "";
    for (let y = 0; y < 12; y += 1) for (let x = 0; x < 12; x += 1) {
      const world = game().world;
      const name = `${world.legalDongs[world.dongGrid[y][x]]} ${x + 1}-${y + 1}`;
      const on = state.cells.includes(`${x}:${y}`);
      cells += `<button type="button" class="${on ? "on" : ""}${Math.floor(spotHere.x / 500) === x && Math.floor(spotHere.y / 500) === y ? " here" : ""}" data-act="cell" data-cell="${x}:${y}" aria-pressed="${on}" aria-label="${name}" title="${name}"></button>`;
    }
    const world = game().world;
    const names = state.cells.map((cell) => { const [x, y] = cell.split(":").map(Number); return `${world.legalDongs[world.dongGrid[y][x]]} ${x + 1}-${y + 1}`; });
    return `<div class="cells">${cells}</div><p class="soft">${names.length ? esc(names.join(", ")) : "칸을 눌러 고르세요. 빨간 테두리가 지금 내 자리예요."}</p>`;
  }
  function alertsView() {
    const data = game();
    const rules = data.subscriptions || [];
    const log = [
      ...(data.subscriptionAlerts || []).map((item) => ({ id: item.id, at: item.at, text: item.text, mine: true })),
      ...(data.messages || []).filter((item) => item.system).map((item) => ({ id: item.id, at: item.at, text: item.text, dead: item.kind === "death" })),
      ...(data.socialFeed || []).filter((item) => !["witness", "blood"].includes(item.kind)).map((item) => ({ id: item.id, at: item.at, text: item.text })),
    ].sort((a, b) => b.at - a.at).slice(0, 40);
    const making = state.form.watch !== "";
    const maker = making ? `<div class="stack"><label class="lab"><span>누가 오면 알려 줄까요?</span><select class="field" data-change="watch">${alivePlayers().filter((item) => item.id !== myId()).map((item) => `<option value="${esc(item.id)}"${state.form.watch === item.id ? " selected" : ""}>${esc(item.nickname)}</option>`).join("")}</select></label>
      <p>어디에 오면 알려 줄까요?</p>${cellsView()}<div class="row"><button class="black grow" data-act="savewatch"${state.cells.length ? "" : " disabled"}>알림 만들기</button><button class="btn" data-act="cancelwatch">취소</button></div></div>` : "";
    return windowFrame("알림", "지금까지 있었던 일이에요", `<div class="stack">${maker || `
      ${me()?.alive && !state.practice ? `<button class="card" data-act="newwatch"><b>위치 알림 만들기</b><span>고른 사람이 고른 곳에 오면 알려 줘요</span></button>` : ""}
      ${rules.map((rule) => `<div class="report" data-key="s-${esc(rule.id)}"><div class="grow"><h3>${esc(player(rule.targetId)?.nickname || "나간 사람")}</h3><span class="soft">${rule.cells.length}칸을 지켜보고 있어요</span></div><button class="btn plain" data-act="dropwatch" data-id="${esc(rule.id)}">지우기</button></div>`).join("")}
      ${log.map((item) => `<div class="msg sys${item.dead ? " dead" : ""}" data-key="${esc(item.id)}">${item.mine ? "<b>내 알림</b> · " : ""}${ago(item.at)} · ${esc(item.text)}</div>`).join("") || '<div class="notice">아직 아무 일도 없었어요.</div>'}`}</div>`);
  }
  const STEPS = {
    citizen: [["제보를 봐요", "사건이 나면 지나가던 사람이 제보를 올려요"], ["그때 가까웠던 사람을 찾아요", "‘지도에서 보기’를 누르면 사건 때 위치가 나와요"], ["투표해요", "절반 넘게 표를 받은 사람이 탈락해요"]],
    mafia: [["혼자 있는 시민에게 가요", "바로 옆까지 가면 암살할 수 있어요"], ["목격자를 막고 피를 씻어요", "안 그러면 제보가 올라와요"], ["시민 수가 마피아와 같아지면 이겨요", "투표로 들키지 않게 말도 잘해야 해요"]],
  };
  const stepsView = (role) => `<ol class="steps">${STEPS[role].map(([title, why], index) => `<li><i>${index + 1}</i><div><b>${title}</b><span class="soft">${why}</span></div></li>`).join("")}</ol>`;
  function helpView() {
    const own = me();
    return windowFrame("도움말", isMafia() ? "나는 마피아예요. 들키지 마세요" : "나는 시민이에요. 마피아를 찾으세요", `<div class="stack">${stepsView(isMafia() ? "mafia" : "citizen")}
      ${own?.jobId ? `<div class="notice"><b>내 직업 · ${esc(jobName(own.jobId))}</b><br>${esc(JOBS[own.jobId][1])}</div>` : ""}
      <div class="row wrap"><button class="btn" data-act="rulesdialog">규칙 더 보기</button><button class="btn" data-act="sound">소리 ${state.sound ? "끄기" : "켜기"}</button>
      ${state.practice ? "" : `<button class="btn" data-act="auto">AI가 대신 하기 ${own?.controlMode === "beginner" ? "끄기" : "켜기"}</button>`}<button class="btn danger" data-act="quit">게임 나가기</button></div></div>`);
  }

  /* ---------- 화면들 ---------- */
  const rulesBody = () => `
    <div class="two"><div class="side"><h3 class="mid">시민은 이렇게 이겨요</h3><p>마피아를 투표로 잡거나, 시간이 끝날 때까지 버티면 이겨요. 20점을 받아요.</p></div>
      <div class="side red"><h3 class="mid">마피아는 이렇게 이겨요</h3><p>들키지 않고 시민을 암살해, 시민 수가 마피아 수와 같아지면 이겨요. 100점을 받아요.</p></div></div>
    <div class="two"><div class="stack"><h3 class="big">시민이라면</h3>${stepsView("citizen")}</div><div class="stack"><h3 class="big">마피아라면</h3>${stepsView("mafia")}</div></div>
    <details><summary>직업 8가지</summary><p class="soft">직업은 나만 알아요. 일반인 말고는 한 판에 한 명씩만 있어요.</p><dl>${Object.values(JOBS).map(([name, why]) => `<div><dt>${name}</dt><dd>${why}</dd></div>`).join("")}</dl></details>
    <details><summary>시설 5곳</summary><dl>
      <div><dt>전기 관리소</dt><dd>마피아는 9초 만에 정전을 내요. 1분 30초 동안 시민은 500m 안만 볼 수 있어요. 시민은 6초 만에 전기를 켜요.</dd></div>
      <div><dt>수도 관리소</dt><dd>시민이 9초 만에 수도를 끊어요. 1분 30초 동안 마피아가 피를 못 씻어요.</dd></div>
      <div><dt>정비소</dt><dd>바퀴를 갈 때마다 버스가 1km에 0.2초씩 빨라져요.</dd></div>
      <div><dt>식당</dt><dd>순두부를 먹으면, 내가 암살당했을 때 마피아 옷에 피가 1%씩 더 묻어요.</dd></div>
      <div><dt>교회</dt><dd>30초 기도할 때마다 내 위치가 5초씩 더 자주 기록돼요.</dd></div></dl></details>
    <details><summary>숫자로 보는 규칙</summary><dl>
      <div><dt>위치 기록</dt><dd>모두의 위치가 1분 30초마다 기록돼요. 500m 안에 있는 사람은 지금 위치가 보여요. 마피아는 모두의 지금 위치를 봐요.</dd></div>
      <div><dt>버스</dt><dd>1km를 20초에 가요. 지도는 가로세로 6km예요.</dd></div>
      <div><dt>암살</dt><dd>20m 안에 있어야 해요. 옷에 피가 5~50% 묻고, 묻은 만큼 씻는 시간이 길어져요. 암살한 뒤 첫 채팅은 정해진 글자 수에 딱 맞춰야 해요.</dd></div>
      <div><dt>제보</dt><dd>10~30m 안에 있던 행인이 봤으면 8~18초 뒤에 올려요. 그 전에 막으면 제보가 안 올라와요.</dd></div>
      <div><dt>순간이동</dt><dd>마피아는 시작 6분 뒤부터 6분마다 한 번 쓸 수 있어요.</dd></div>
      <div><dt>투표</dt><dd>전체 인원의 40%가 찬성하면 2분 동안 열려요. 살아 있는 사람의 절반을 넘게 표를 받으면 탈락해요. 마피아 1명당 2번 할 수 있어요.</dd></div></dl></details>
    <details><summary>글꼴과 소리 출처</summary><p>글꼴은 IBM Plex Sans KR(IBM, SIL Open Font License 1.1)이에요. 버튼 소리와 시작·끝 음악은 Kenney의 <a href="https://kenney.nl/assets/ui-audio" target="_blank" rel="noopener noreferrer">UI Audio</a>와 <a href="https://kenney.nl/assets/music-jingles" target="_blank" rel="noopener noreferrer">Music Jingles</a>(CC0 1.0)예요. 안내 음성은 <a href="https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice" target="_blank" rel="noopener noreferrer">Qwen3-TTS</a>(Apache 2.0)로 만들었고, 실제 사람 목소리를 베끼지 않았어요. 벌레 그림은 직접 그렸어요.</p></details>`;

  const head = (title, more = "") => `<header class="page-head"><button class="btn" data-act="back">처음으로</button><h1 class="big grow">${title}</h1>${more}</header>`;
  const nowBar = ({ text, button: item }) => `<div class="now" data-key="now"><small>지금 할 일</small><strong>${esc(text)}</strong>${item ? `<button class="black" data-act="${item.act}"${attrs(item.data)}>${esc(item.label)}</button>` : ""}</div>`;
  const googleRow = () => state.google
    ? `<div class="row">${avatar({ nickname: state.google.name, avatarUrl: state.google.picture })}<div class="grow"><b>${esc(state.google.name)}</b><br><span class="soft one-line">${esc(state.google.email)}</span></div><button class="btn plain" data-act="signout">연결 끊기</button></div>`
    : state.googleClientId ? `<div><p class="soft">구글을 연결하면 다른 기기에서도 점수가 이어져요.</p><div id="gsi" data-static></div></div>` : "";

  const SCREENS = {
    home: () => `<div class="home"><main class="home-main">
      <div><img class="home-art" src="./assets/pixel-roach.svg" alt=""><h1>라꾸까라차</h1><p class="home-line">강남 어딘가에 마피아가 숨어 있어요</p></div>
      <nav class="choices"><button class="choice yellow tall" data-act="play"><b>게임하기</b><span>친구나 봇과 한 판 해요</span></button>
        <button class="choice" data-act="practice" data-role="citizen"><b>연습하기</b><span>처음이면 여기부터 해 보세요</span></button>
        <button class="choice" data-act="rules"><b>규칙 보기</b><span>어떻게 이기는지 알려줘요</span></button></nav></main>
      <footer class="footer-bar"><p class="grow">다툼이 생기면 확인하려고 접속 시간·닉네임·방·IP를 30일 동안 비공개로 보관해요. 채팅은 저장하지 않아요.</p></footer></div>`,

    rules: () => `<div class="page">${head("규칙 보기")}${nowBar({ text: "읽는 것보다 한 번 해 보는 게 빨라요.", button: button("연습하기", "practice", { role: "citizen" }) })}
      <main class="window page-body"><div class="window-body"><div class="stack">${rulesBody()}</div></div></main><div></div></div>`,

    play: () => `<div class="page">${head("게임하기", `<span class="alive">${state.connected ? "" : "서버에 연결하는 중이에요"}</span>`)}
      <div class="lab"><button class="choice yellow" data-act="quick"${state.ready ? "" : " disabled"}><b>바로 하기</b><span>${state.ready ? "봇 6명과 15분 판을 바로 시작해요" : "서버에 연결되면 누를 수 있어요"}</span></button></div>
      <main class="page-body play-body">
        <section class="window"><header class="titlebar"><h2>열린 방</h2><p>들어가면 방장이 시작할 때까지 기다려요</p></header><div class="window-body column">
          <button class="card" data-act="newroom"><b>방 만들기</b><span>친구를 부르고 봇도 넣을 수 있어요</span></button>
          <div class="scroll stack">${state.rooms.map((item) => `<div class="report" data-key="${esc(item.id)}"><div class="grow"><h3 class="one-line">${esc(item.name)}</h3><span class="soft">${esc(item.host)}의 방 · ${item.memberCount}/${item.capacity}명 · 마피아 ${item.mafiaCount}명</span></div><button class="btn" data-act="join" data-id="${esc(item.id)}"${item.memberCount >= item.capacity ? " disabled" : ""}>${item.memberCount >= item.capacity ? "꽉 찼어요" : "들어가기"}</button></div>`).join("") || '<div class="notice">지금은 열린 방이 없어요. 직접 만들거나 봇과 바로 해 보세요.</div>'}</div></div></section>
        <section class="window"><header class="titlebar"><h2>내 정보</h2></header><div class="window-body"><div class="stack">
          <form class="lab" data-submit="nickname"><span class="soft">게임에서 쓸 이름</span><div class="write"><input data-model="nickname" value="${esc(state.form.nickname)}" maxlength="18" aria-label="게임에서 쓸 이름" autocomplete="off"><button class="btn" type="submit"${state.form.nickname.trim() && state.form.nickname.trim() !== state.nickname ? "" : " disabled"}>바꾸기</button></div></form>
          ${googleRow()}
          <h3 class="mid">점수 순위</h3>${state.ranking.length ? `<ol class="stack">${state.ranking.map((item, index) => `<li class="row"><b>${index + 1}위</b><span class="grow one-line">${esc(item.nickname)}${item.isSelf ? " (나)" : ""}</span><b>${item.score}점</b></li>`).join("")}</ol>` : '<p class="soft">아직 점수를 얻은 사람이 없어요.</p>'}</div></div></section>
      </main><div></div></div>`,

    lobby: lobbyScreen,
    game: gameScreen,
    end: endScreen,
  };

  function lobbyScreen() {
    const info = room();
    if (!info) return SCREENS.play();
    const host = info.hostId === myId();
    const mine = info.members.find((member) => member.id === myId());
    const need = Math.max(3, info.mafiaCount > 1 ? info.mafiaCount * 5 : 3) - info.members.length;
    const hostName = info.members.find((member) => member.id === info.hostId)?.nickname || "방장";
    const guide = !host ? { text: `${josa(hostName, "이/가")} 시작하면 게임이 열려요.` }
      : need > 0 ? { text: `${info.mafiaCount > 1 ? `마피아가 ${info.mafiaCount}명이면 ${info.mafiaCount * 5}명부터` : "3명부터"} 시작할 수 있어요. ${need}명이 더 필요해요.`, button: button(`봇 ${need}명 넣기`, "bots", { count: need }) }
        : { text: "준비됐으면 시작하세요.", button: button("게임 시작", "start") };
    const settings = (more) => attrs({ settings: JSON.stringify(more) });
    const step = (label, value, unit, down, up) => `<div class="stepper"><span class="grow">${label}</span><button class="btn" data-act="settings"${settings(down || {})}${down ? "" : " disabled"} aria-label="${label} 줄이기">−</button><output>${value}${unit}</output><button class="btn" data-act="settings"${settings(up || {})}${up ? "" : " disabled"} aria-label="${label} 늘리기">+</button></div>`;
    const maxMafia = Math.max(1, Math.min(5, Math.floor(info.maxPlayers / 5)));
    return `<div class="page"><header class="page-head"><h1 class="big grow one-line">${esc(info.name)}</h1><span class="alive">${info.members.length}/${info.maxPlayers}명${info.secret ? " · 비밀방" : ""}</span><button class="btn" data-act="invite">초대 링크 복사</button></header>
      ${nowBar(guide)}
      <main class="page-body lobby-body">
        <section class="window"><header class="titlebar"><h2>사람들</h2><p>${host ? "봇도 사람처럼 이야기하고 투표해요" : ""}</p></header><div class="window-body"><div class="stack">
          ${host ? `<div class="row wrap"><button class="btn" data-act="bots" data-count="1"${info.availableBotCount && info.members.length < info.maxPlayers ? "" : " disabled"}>봇 넣기</button><button class="btn" data-act="bots" data-count="${Math.min(5, info.maxPlayers - info.members.length)}"${info.maxPlayers - info.members.length > 1 ? "" : " disabled"}>봇 ${Math.max(2, Math.min(5, info.maxPlayers - info.members.length))}명 넣기</button></div>` : ""}
          <div class="people">${info.members.map((member) => `<div class="report person" data-key="${esc(member.id)}">${avatar(member)}<div class="info"><b class="one-line">${esc(member.nickname)}${member.id === myId() ? " (나)" : ""}</b><br><span class="soft">${member.id === info.hostId ? "방장" : member.isBot ? `봇 · ${esc(member.botStyle || "")}` : member.connected ? "들어와 있어요" : "연결이 끊겼어요"}</span></div>
            ${host && member.id !== myId() ? `${member.isBot ? "" : `<button class="btn plain" data-act="transfer" data-id="${esc(member.id)}">방장 넘기기</button>`}<button class="btn plain" data-act="kick" data-id="${esc(member.id)}" data-bot="${member.isBot ? 1 : ""}">빼기</button>` : ""}</div>`).join("")}</div></div></div></section>
        <div class="lobby-side"><section class="window"><header class="titlebar"><h2>방 설정</h2><p>${host ? "" : "방장만 바꿀 수 있어요"}</p></header><div class="window-body"><div class="stack">
          ${host ? `<div class="two"><button class="btn${info.durationMinutes === 15 && info.mafiaCount === 1 ? " on" : ""}" data-act="settings"${settings({ durationMinutes: 15, mafiaCount: 1 })}>짧게 15분</button><button class="btn${info.durationMinutes === 25 && info.mafiaCount === 2 ? " on" : ""}" data-act="settings"${settings({ durationMinutes: 25, mafiaCount: 2, maxPlayers: Math.max(12, info.maxPlayers) })}>길게 25분</button></div>
            ${step("시간", info.durationMinutes, "분", info.durationMinutes > 10 && { durationMinutes: info.durationMinutes - 5 }, info.durationMinutes < 60 && { durationMinutes: info.durationMinutes + 5 })}
            ${step("마피아", info.mafiaCount, "명", info.mafiaCount > 1 && { mafiaCount: info.mafiaCount - 1 }, info.mafiaCount < maxMafia && { mafiaCount: info.mafiaCount + 1 })}
            ${step("최대 인원", info.maxPlayers, "명", info.maxPlayers > Math.max(3, info.members.length) && { maxPlayers: info.maxPlayers - 1 }, info.maxPlayers < 30 && { maxPlayers: info.maxPlayers + 1 })}
            <label class="line"><input type="checkbox" data-change="random"${info.randomJobs ? " checked" : ""}> 직업을 무작위로 나누기</label>`
            : `<p>${info.durationMinutes}분 · 마피아 ${info.mafiaCount}명 · 최대 ${info.maxPlayers}명${info.randomJobs ? " · 직업 무작위" : ""}</p>`}
          ${info.randomJobs ? "" : `<label class="lab"><span class="soft">내 직업 · ${esc((JOBS[mine?.jobId] || JOBS.civilian)[1])}</span><select class="field" data-change="job">${Object.keys(JOBS).filter((id) => !info.bannedJobs.includes(id)).map((id) => `<option value="${id}"${(mine?.jobId || "civilian") === id ? " selected" : ""}>${jobName(id)}</option>`).join("")}</select></label>`}
          ${host ? `<details><summary>쓰지 않을 직업 고르기</summary><div class="two">${Object.keys(JOBS).filter((id) => id !== "civilian").map((id) => `<label class="line"><input type="checkbox" data-change="ban" data-id="${id}"${info.bannedJobs.includes(id) ? " checked" : ""}> ${jobName(id)} 빼기</label>`).join("")}</div></details>` : ""}</div></div></section>
        <section class="window lobby-chat"><header class="titlebar"><h2>이야기</h2></header><div class="window-body column"><div class="scroll chat-list" data-stick="lobby">${info.chat.map((message, index) => `<div class="msg${message.system ? " sys" : ""}" data-key="c-${message.at}-${index}">${message.system ? esc(message.text) : `<b>${esc(message.nickname)}</b> ${esc(message.text)}`}</div>`).join("")}</div>
          <form class="write" data-submit="lobbyChat"><input data-model="lobbyChat" value="${esc(state.form.lobbyChat)}" maxlength="160" placeholder="할 말을 쓰세요" aria-label="대기실 채팅" autocomplete="off"><button class="btn" type="submit">보내기</button></form></div></section></div>
      </main>
      <footer class="taskbar"><button class="btn" data-act="leaveroom">방 나가기</button>${host ? '<button class="btn" data-act="disband">방 없애기</button>' : ""}<span class="grow"></span><button class="btn" data-act="rulesdialog">규칙 보기</button></footer></div>`;
  }

  function gameScreen() {
    const data = game();
    const own = me();
    if (!data || !own) return `<div class="page"><header class="page-head"><h1 class="big">게임을 불러오는 중이에요</h1></header></div>`;
    const living = alivePlayers().length;
    const mafiaAlive = isMafia() ? (data.mafiaIds || []).filter((id) => player(id)?.alive).length : 0;
    const need = Math.max(1, living - mafiaAlive * 2);
    const goal = !own.alive ? (isMafia() ? "투표로 들켰어요" : "남은 시민을 지켜보세요")
      : isMafia() ? `들키지 말고 시민 ${need}명을 더 암살하세요` : `숨은 마피아 ${data.mafiaCount}명을 찾아 투표하세요`;
    const badges = { reports: unreadReports(), chat: unreadChat(), vote: needsApproval() || needsBallot() ? "!" : 0, alerts: (data.subscriptionAlerts || []).filter((item) => item.at > state.seen.alerts).length };
    const lastMessage = [...visibleMessages()].reverse().find((message) => !message.system);
    const open = WINDOWS[state.win];
    return `<div class="page game-page${isMafia() ? " red-role" : ""}">
      <header class="page-head"><div class="role${!own.alive ? " grey" : isMafia() ? " red" : ""}">${!own.alive ? "탈락" : isMafia() ? "나는 마피아" : "나는 시민"}</div><h1 class="goal">${esc(goal)}</h1><span class="alive">${living}명 살아 있음</span><time>${left(data.phaseEndsAt - now())} 남음</time></header>
      ${nowBar(coach())}
      <main class="game-body page-body">
        <nav class="tiles" aria-label="창">${TILES.map(([id, label]) => `<button class="tile${state.win === id ? " on" : ""}" data-key="tile-${id}" data-act="open" data-win="${id}" aria-pressed="${state.win === id}">${icon(id)}<span>${label}${badges[id] ? ` <i class="badge">${badges[id] > 99 ? "99+" : badges[id]}</i>` : ""}</span></button>`).join("")}</nav>
        ${open ? open() : `<div class="desk main" data-key="desk"><p class="mid">왼쪽 버튼을 누르면 창이 열려요</p></div>`}
        <section class="window actions" aria-label="할 수 있는 일"><header class="titlebar"><h2>할 수 있는 일</h2></header><div class="window-body"><div class="stack">${actionList().join("")}</div></div></section>
      </main>
      <footer class="taskbar"><button class="btn" data-act="quit">게임 나가기</button><button class="btn" data-act="close">창 모두 닫기</button>
        ${state.win !== "chat" && lastMessage ? `<button class="last-chat" data-act="open" data-win="chat"><b>${esc(lastMessage.nickname)}</b> ${esc(lastMessage.text)}</button>` : '<span class="grow"></span>'}
        ${state.practice ? '<span class="tag blue">연습 중</span>' : `<button class="btn" data-act="auto">AI가 대신 하기 <b class="${own.controlMode === "beginner" ? "on-text" : ""}">${own.controlMode === "beginner" ? "켜짐" : "꺼짐"}</b></button>`}</footer></div>`;
  }

  function endScreen() {
    const data = game();
    const own = me();
    if (!data) return SCREENS.home();
    const won = own && (own.role === "mafia") === (data.outcome === "mafia");
    const mafias = data.players.filter((item) => item.role === "mafia").map((item) => item.nickname);
    const told = mafias.length === 1 && String(data.endReason).includes(mafias[0]);
    const host = room()?.hostId === myId();
    const alone = !(room()?.members || []).some((member) => !member.isBot && member.id !== myId());
    const buttons = state.practice
      ? `<div class="row wrap">${state.practice.role === "citizen" ? '<button class="black" data-act="practice" data-role="mafia">마피아도 연습하기</button><button class="btn" data-act="endpractice" data-to="play">게임하기</button>' : '<button class="black" data-act="endpractice" data-to="play">게임하기</button><button class="btn" data-act="practice" data-role="citizen">시민 다시 연습하기</button>'}<button class="btn" data-act="endpractice" data-to="home">나가기</button></div>`
      : `<div class="row wrap"><button class="black" data-act="again">${alone && host ? "한 판 더" : "대기실로"}</button>${alone && host ? '<button class="btn" data-act="tolobby">방 바꾸기</button>' : ""}<button class="btn" data-act="leaveroom">나가기</button></div>`;
    return `<div class="end"><section class="window"><header class="titlebar"><h2>${state.practice ? "연습 끝" : "게임 끝"}</h2></header><div class="window-body">
      <h1 class="${data.outcome === "mafia" ? "lose" : ""}">${data.outcome === "mafia" ? "마피아가 이겼어요!" : "시민이 이겼어요!"}</h1>
      <p class="reason">${esc(data.endReason)}${told ? "" : `<br>마피아는 ${esc(josa(mafias.join(", "), "이었/였"))}어요`}</p>
      <div class="score">${state.practice ? (won ? "이제 진짜로 할 수 있어요" : "다시 해 봐요") : `내 점수 +${won ? (own.role === "mafia" ? 100 : 20) : 0}점`}</div>${buttons}</div></section></div>`;
  }

  /* ---------- 알림 상자 ---------- */
  function ask(dialog) { state.dialog = dialog; render(); requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(".dialog input, .dialog .black")?.focus())); }
  function dialogView() {
    const box = state.dialog;
    if (!box) return "";
    return `<div class="veil" data-key="veil"><section class="window dialog" role="dialog" aria-modal="true" aria-label="${esc(box.title)}"><header class="titlebar"><h2 class="grow">${esc(box.title)}</h2>${box.locked ? "" : `<button class="close" data-act="dismiss" aria-label="닫기">${icon("x", 20)}</button>`}</header>
      <form class="window-body" data-submit="dialog">${typeof box.body === "function" ? box.body() : box.body}<div class="row">${(box.buttons || []).map((item, index) => `<button class="${item.black ? "black" : "btn"}" type="${item.black ? "submit" : "button"}"${item.black ? "" : ` data-act="dialog" data-index="${index}"`}>${esc(item.label)}</button>`).join("")}</div></form></section></div>`;
  }
  const dismiss = { label: "취소", run: () => {} };
  function runDialog(index) {
    const box = state.dialog;
    if (!box) return;
    const item = index === undefined ? box.buttons?.find((candidate) => candidate.black) : box.buttons?.[index];
    if (!item) return;
    state.dialog = null;
    item.run?.();
    render();
  }

  /* ---------- 동의·접속 ---------- */
  async function saveConsent() {
    write("blockout_participation_consent_v1", "true");
    try { await fetch("/api/consent", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepted: true }) }); }
    catch { /* 서버에 못 적어도 이 브라우저는 기억한다 */ }
  }
  let consented = false;
  async function withConsent(next) {
    if (consented) { next(); return; }
    let status = null;
    try {
      const response = await fetch("/api/consent/status", { cache: "no-store", credentials: "same-origin" });
      if (response.ok) status = await response.json();
    } catch { /* 아래에서 직접 묻는다 */ }
    const proceed = () => { consented = true; next(); render(); };
    if (status?.consented) {
      if ((state.google && !status.matches?.google) || !status.matches?.ip) saveConsent();
      proceed();
      return;
    }
    if (read("blockout_participation_consent_v1", "false") === "true") { saveConsent(); proceed(); return; }
    ask({
      title: "시작하기 전에", body: "<p>함께 하는 게임이라 다툼이 생기면 확인할 기록이 필요해요. <b>접속 시간, 닉네임, 방, IP</b>를 30일 동안 비공개로 보관하고 그 뒤에 지워요.</p><p>채팅은 저장하지 않아요. 동의한 사실은 IP와 구글 계정을 알아볼 수 없게 바꿔서 기억해요.</p>",
      buttons: [{ label: "그만두기", run: () => {} }, { label: "동의하고 계속", black: true, run: () => { saveConsent(); proceed(); } }],
    });
  }
  function setNickname(value) {
    const name = String(value || "").replace(/\s+/g, " ").trim().slice(0, 18);
    if (!name) return;
    state.nickname = name;
    state.form.nickname = name;
    write("blockout_nickname", name);
    if (state.connected) window.OnlineGame.updateProfile({ nickname: name, avatarUrl: state.google?.picture || null });
  }
  function joinRoom(id, password) { state.pendingJoin = id; send("room.join", { roomId: id, ...(password ? { password } : {}) }); }
  function askPassword(id, wrong = false) {
    state.form.joinPassword = "";
    ask({
      title: "비밀방이에요", body: () => `<label class="lab"><span>${wrong ? "비밀번호가 달라요. 다시 넣어 주세요." : "방을 만든 친구에게 비밀번호를 물어보세요."}</span><input class="field" data-model="joinPassword" value="${esc(state.form.joinPassword)}" maxlength="40" autocomplete="off" aria-label="비밀번호"></label>`,
      buttons: [dismiss, { label: "들어가기", black: true, run: () => joinRoom(id, state.form.joinPassword) }],
    });
  }

  /* ---------- 구글 로그인 ---------- */
  async function loadGoogle() {
    try {
      const [configResponse, meResponse] = await Promise.all([fetch("/api/auth/config", { cache: "no-store" }), fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" })]);
      const config = await configResponse.json();
      state.googleClientId = config.enabled && typeof config.clientId === "string" ? config.clientId : "";
      if (meResponse.ok) applyGoogle((await meResponse.json()).user);
    } catch { state.googleClientId = ""; }
    render();
  }
  function applyGoogle(user) {
    state.google = user && typeof user.name === "string" ? { name: user.name.slice(0, 80), email: String(user.email || "").slice(0, 254), picture: /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(user.picture || "") ? user.picture : null } : null;
    if (state.google && /^게스트\d*$/.test(state.nickname)) setNickname(state.google.name);
    else if (state.connected) window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.google?.picture || null });
    render();
  }
  function renderGoogleButton() {
    const host = document.getElementById("gsi");
    const google = window.google?.accounts?.id;
    if (!host || host.childElementCount || !state.googleClientId || !google) return;
    if (!state.googleStarted) {
      google.initialize({ client_id: state.googleClientId, callback: async ({ credential }) => {
        try {
          const response = await fetch("/api/auth/google", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential }) });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error);
          await window.OnlineGame.refreshIdentity().catch(() => null);
          applyGoogle(result.user);
          toast("구글 계정을 연결했어요.");
        } catch { toast("구글 계정을 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.", true); }
      } });
      state.googleStarted = true;
    }
    google.renderButton(host, { type: "standard", theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: 280, locale: "ko" });
  }

  /* ---------- 누르면 하는 일 ---------- */
  function openWindow(id) {
    state.win = id;
    state.person = null;
    if (id !== "alerts") { state.form.watch = ""; state.cells = []; }
    if (id !== "travel") state.map.pick = null;
    if (id === "reports") markSeen();
    if (id === "vote" && vote().status === "idle" && state.voteChoice) prepareReason(state.voteChoice);
    state.practice?.opened?.(id);
    markSeen();
  }
  function markSeen() {
    const data = game();
    if (!data) return;
    if (state.win === "reports") state.seen.reports = Math.max(0, ...data.socialFeed.map((post) => post.at));
    if (state.win === "chat") state.seen.chat = Math.max(0, ...data.messages.map((message) => message.at));
    if (state.win === "alerts") state.seen.alerts = now();
  }
  function prepareReason(id) {
    const text = suggestReason(player(id));
    if (!state.reasonTouched || !state.form.reason) { state.form.reason = text; state.reasonTouched = false; }
  }
  function pickPlace(point, name, why = "", known = true) { state.map.pick = { x: point.x, y: point.y, name, why, known }; }
  function follow(id) {
    const target = spot(id);
    if (!target) return;
    state.follow = id;
    state.map.pick = null;
    // 바로 옆에 서기 위해 조금 비켜선 자리로 간다.
    goTo({ x: target.x + 6, y: target.y + 6 });
  }
  function home(screen = "home") {
    state.practice?.stop();
    state.practice = null;
    state.screen = screen;
    state.dialog = null;
  }
  function resetForGame() {
    state.win = "map";
    state.person = null;
    Object.assign(state.map, { zoom: 1, x: WORLD / 2, y: WORLD / 2, incident: null, person: null, pick: null });
    state.seen = { reports: 0, chat: 0, alerts: 0, incidents: new Set() };
    state.voteChoice = null; state.form.reason = ""; state.form.chat = ""; state.form.watch = ""; state.reasonTouched = false;
    state.follow = null; state.silence = []; state.praying = false; state.cells = []; state.assistantId = 0;
  }
  function startPractice(role) {
    state.practice?.stop();
    resetForGame();
    state.offset = 0;
    state.practice = window.createPractice({ role, nickname: state.nickname, changed: () => { afterUpdate(); render(); }, toast });
    state.screen = "game";
    play("start", 0.35);
  }

  const ACTS = {
    play: () => withConsent(() => { state.screen = "play"; send("rooms.list"); }),
    rules: () => { state.screen = "rules"; },
    back: () => home(),
    practice: ({ role }) => startPractice(role),
    endpractice: ({ to }) => { home(); if (to === "play") ACTS.play(); },
    quick: () => { if (state.practice) home(); withConsent(() => send("play.quick", { bots: 6 })); },
    join: ({ id }) => joinRoom(id),
    newroom: () => {
      state.form.roomName = `${state.nickname}의 방`; state.form.password = ""; state.form.secret = false;
      ask({
        title: "방 만들기",
        body: () => `<label class="lab"><span>방 이름</span><input class="field" data-model="roomName" value="${esc(state.form.roomName)}" maxlength="24" autocomplete="off"></label><label class="line"><input type="checkbox" data-change="secret"${state.form.secret ? " checked" : ""}> 비밀번호를 아는 사람만 들어오기</label>${state.form.secret ? `<label class="lab"><span>비밀번호</span><input class="field" data-model="password" value="${esc(state.form.password)}" maxlength="40" autocomplete="off"></label>` : ""}`,
        buttons: [dismiss, { label: "만들기", black: true, run: () => {
          if (state.form.secret && !state.form.password.trim()) { toast("비밀번호를 정해 주세요.", true); return; }
          send("room.create", { name: state.form.roomName.trim() || `${state.nickname}의 방`, secret: state.form.secret, password: state.form.secret ? state.form.password.trim() : "" });
        } }],
      });
    },
    signout: async () => { try { await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}" }); } catch { /* 화면에서는 끊는다 */ } applyGoogle(null); },
    // 대기실
    bots: ({ count }) => { for (let i = 0; i < Math.min(10, Number(count) || 1); i += 1) send("room.bot.add"); },
    start: () => send("game.start"),
    settings: ({ settings }) => saveSettings(JSON.parse(settings)),
    kick: ({ id, bot }) => {
      if (bot) { send("room.kick", { playerId: id }); return; }
      const name = room().members.find((member) => member.id === id)?.nickname || "이 사람";
      ask({ title: "방에서 빼기", body: `<p>${esc(josa(name, "을/를"))} 뺄까요? 이 방에는 다시 못 들어와요.</p>`, buttons: [dismiss, { label: "빼기", black: true, run: () => send("room.kick", { playerId: id }) }] });
    },
    transfer: ({ id }) => send("room.host.transfer", { playerId: id }),
    leaveroom: () => send("room.leave"),
    disband: () => ask({ title: "방 없애기", body: "<p>방에 있는 모두가 나가게 돼요. 없앨까요?</p>", buttons: [dismiss, { label: "없애기", black: true, run: () => send("room.disband") }] }),
    invite: async () => {
      const link = `${location.origin}${location.pathname}?room=${encodeURIComponent(room().id)}${room().secret ? "&secret=1" : ""}`;
      try { await navigator.clipboard.writeText(link); toast("초대 링크를 복사했어요. 친구에게 보내세요."); }
      catch { ask({ title: "초대 링크", body: `<p>이 주소를 친구에게 보내세요.</p><input class="field" value="${esc(link)}" readonly aria-label="초대 링크">`, buttons: [{ label: "닫기", black: true }] }); }
    },
    // 끝
    again: () => { state.leavingEnd = game()?.startedAt || 0; const alone = !room()?.members.some((member) => !member.isBot && member.id !== myId()); if (alone && room()?.hostId === myId()) send("game.start"); else state.screen = "lobby"; },
    tolobby: () => { state.leavingEnd = game()?.startedAt || 0; state.screen = "lobby"; },
    quit: () => {
      if (state.practice) { home(); return; }
      ask({ title: "게임 나가기", body: "<p>지금 나가면 이 판에 다시 들어올 수 없어요. 나갈까요?</p>", buttons: [{ label: "계속하기", run: () => {} }, { label: "나가기", black: true, run: () => act("leave") }] });
    },
    // 창
    open: ({ win }) => { if (win === "map" && state.win === "map") { ACTS.nowmap(); return; } openWindow(win); if (win === "map") state.map.person = null; },
    close: () => { state.win = null; },
    dismiss: () => { state.dialog = null; },
    dialog: ({ index }) => runDialog(Number(index)),
    rulesdialog: () => ask({ title: "규칙", body: `<div class="stack">${rulesBody()}</div>`, buttons: [{ label: "닫기", black: true }] }),
    sound: () => { state.sound = !state.sound; write("ragugaracha_sound", state.sound ? "on" : "off"); toast(state.sound ? "소리를 켰어요." : "소리를 껐어요."); },
    auto: () => send("room.control.mode", { mode: me()?.controlMode === "beginner" ? "manual" : "beginner" }),
    mic: () => window.VoiceChat?.toggle(),
    // 지도
    nowmap: () => { openWindow("map"); Object.assign(state.map, { incident: null, person: null, zoom: 1 }); holdMap(); },
    showevent: ({ id }) => {
      const event = incident(id);
      if (!event) return;
      state.seen.incidents.add(event.id);
      openWindow("map");
      Object.assign(state.map, { incident: event.id, person: null, zoom: 1 });
      holdMap();
      state.practice?.event?.();
    },
    zoom: ({ by }) => { state.map.zoom = clamp(state.map.zoom * Number(by), 1, 12); if (state.map.zoom < 1.05) state.map.zoom = 1; holdMap(); },
    pin: ({ kind, id }) => {
      const world = game().world;
      if (state.win === "travel") {
        if (kind === "place") { const info = PLACES[id]; const target = info ? world.facilities[id] : world.restrooms.find((item) => item.id === id); if (target) pickPlace(target, info ? target.name : "화장실", info ? info[isMafia() ? "mafia" : "citizen"] : "피를 씻을 수 있어요"); }
        else { const target = spot(id); if (target) pickPlace(target, `${target.nickname} 있는 곳`, target.live ? "" : `${ago(target.updatedAt)} 위치예요`); }
        return;
      }
      if (kind === "event") { ACTS.showevent({ id }); return; }
      if (kind === "place") { openWindow("travel"); ACTS.pin({ kind, id }); return; }
      if (state.practice?.picked && !state.practice.picked(id, state)) return;
      state.map.person = state.map.person === id ? null : id;
    },
    unpick: () => { state.map.pick = null; },
    depart: () => { state.follow = null; goTo(state.map.pick); state.map.pick = null; },
    stop: () => { state.follow = null; act("transport.direction", { direction: "stop" }); },
    goplace: ({ id }) => { state.follow = null; goTo(game().world.facilities[id]); },
    look: ({ id }) => { openWindow("map"); Object.assign(state.map, { person: id, incident: incidents()[0]?.id || null }); if (state.map.incident) state.seen.incidents.add(state.map.incident); },
    person: ({ id }) => { state.win = "people"; state.person = id || null; },
    accuse: ({ id }) => { state.voteChoice = id; state.reasonTouched = false; openWindow("vote"); prepareReason(id); state.practice?.accused?.(id); },
    // 투표
    choose: ({ id }) => { state.voteChoice = id; if (vote().status === "idle") { state.reasonTouched = false; state.form.reason = ""; prepareReason(id); } },
    propose: () => { act("vote.propose", { nominees: [state.voteChoice], evidenceText: state.form.reason.trim() }); state.form.reason = ""; state.reasonTouched = false; },
    approve: () => act("vote.approve"),
    ballot: ({ id }) => { if (id) act("vote.ballot", { playerId: id }); state.voteChoice = null; },
    // 채팅
    say: ({ text }) => { act("game.chat", { text }); },
    pinchat: () => { if (!state.form.chat.trim()) { toast("공지로 띄울 말을 먼저 쓰세요."); return; } act("game.chat.pin", { text: state.form.chat.trim() }); state.form.chat = ""; },
    block: ({ id }) => act("block", { targetId: id }),
    // 마피아
    kill: ({ id }) => { state.follow = null; act("mafia.assassinate", { targetId: id }); },
    silence: () => { state.silence = game().mafiaBystanders.map((item) => item.id); silenceNext(); },
    toilet: () => { const target = nearestRestroom(); state.follow = null; if (target) goTo(target); },
    clean: () => { const target = nearestRestroom(); if (target) act("restroom.clean", { restroomId: target.id }); },
    follow: ({ id }) => { follow(id); state.map.person = null; },
    teleport: ({ id }) => {
      const target = spot(id);
      if (!target) return;
      const angle = Math.random() * Math.PI * 2;
      act("mafia.teleport", { x: Math.round(clamp(target.x + Math.cos(angle) * 9, 0, WORLD)), y: Math.round(clamp(target.y + Math.sin(angle) * 9, 0, WORLD)) });
      openWindow("map");
    },
    // 시설과 직업
    facility: (data) => act("facility.action", { action: data.do }),
    pray: () => { state.praying = !state.praying; act("church.prayer.hold", { holding: state.praying }); },
    possess: ({ id }) => { act("impersonator.possess", { targetId: id }); openWindow("map"); },
    release: () => act("impersonator.release"),
    pausebus: () => act("transit.pause"),
    erase: ({ id }) => act("social.delete", { postId: id }),
    cell: ({ cell }) => { state.cells = state.cells.includes(cell) ? state.cells.filter((item) => item !== cell) : [...state.cells, cell]; },
    agitate: () => { act("agitator.boost", { regions: cellList() }); openWindow("map"); },
    newwatch: () => { state.form.watch = alivePlayers().find((item) => item.id !== myId())?.id || ""; state.cells = []; },
    cancelwatch: () => { state.form.watch = ""; state.cells = []; },
    savewatch: () => { act("subscriptions.set", { rules: [...watchRules(), { targetId: state.form.watch, cells: cellList() }] }); ACTS.cancelwatch(); toast("알림을 만들었어요."); },
    dropwatch: ({ id }) => act("subscriptions.set", { rules: watchRules(id) }),
  };
  const cellList = () => state.cells.map((cell) => { const [x, y] = cell.split(":").map(Number); return { x, y }; });
  const watchRules = (without) => (game().subscriptions || []).filter((rule) => rule.id !== without).map((rule) => ({ targetId: rule.targetId, cells: rule.cells }));
  function saveSettings(more) {
    const info = room();
    if (!info) return;
    send("room.settings", { maxPlayers: info.maxPlayers, bannedJobs: info.bannedJobs, randomJobs: info.randomJobs, durationMinutes: info.durationMinutes, mafiaCount: info.mafiaCount, ...more });
  }
  let silenceTimer = 0;
  function silenceNext() {
    clearTimeout(silenceTimer);
    const alive = new Set((game()?.mafiaBystanders || []).map((item) => item.id));
    state.silence = state.silence.filter((id) => alive.has(id));
    const id = state.silence.shift();
    if (!id) return;
    act("mafia.assassinate", { targetId: id });
    // 암살은 1초에 한 번만 할 수 있다.
    silenceTimer = setTimeout(silenceNext, 1_250);
  }

  const CHANGES = {
    persona: (value) => act("mafia.persona.select", { personaId: value }),
    watch: (value) => { state.form.watch = value; },
    random: (value) => saveSettings({ randomJobs: value }),
    secret: (value) => { state.form.secret = value; },
    job: (value) => send("room.job.select", { jobId: value }),
    ban: (value, { id }) => saveSettings({ bannedJobs: value ? [...room().bannedJobs, id] : room().bannedJobs.filter((item) => item !== id) }),
  };
  const SUBMITS = {
    chat: () => { const text = state.form.chat.trim(); if (text && act("game.chat", { text })) state.form.chat = ""; },
    lobbyChat: () => { const text = state.form.lobbyChat.trim(); if (text && send("room.chat", { text })) state.form.lobbyChat = ""; },
    nickname: () => { setNickname(state.form.nickname); toast("이름을 바꿨어요."); },
    dialog: () => runDialog(),
  };

  let dragged = false;
  document.addEventListener("click", (event) => {
    if (dragged) { dragged = false; event.preventDefault(); return; }
    const target = event.target.closest("[data-act]");
    if (target && !target.disabled) {
      play("click", 0.3);
      ACTS[target.dataset.act]?.({ ...target.dataset }, target);
      render();
      return;
    }
    // 이동 창에서는 지도의 아무 곳이나 고를 수 있다.
    const map = event.target.closest("#map");
    if (map?.dataset.map === "travel" && !event.target.closest(".map-card, .map-tools")) {
      const box = map.getBoundingClientRect();
      const point = unproject(event.clientX - box.left, event.clientY - box.top);
      const world = game().world;
      pickPlace(point, world.legalDongs[world.dongGrid[Math.min(11, Math.floor(point.y / 500))][Math.min(11, Math.floor(point.x / 500))]], "", false);
      render();
    } else if (map && state.map.person && !event.target.closest(".map-card, .map-tools, .map-modes")) { state.map.person = null; render(); }
  });
  document.addEventListener("input", (event) => {
    const { model } = event.target.dataset || {};
    if (!model) return;
    state.form[model] = event.target.value;
    if (model === "reason") state.reasonTouched = true;
    if (model === "chat" || model === "lobbyChat") play("key", 0.15);
    render();
  });
  document.addEventListener("change", (event) => {
    const { change } = event.target.dataset || {};
    if (!change) return;
    CHANGES[change]?.(event.target.type === "checkbox" ? event.target.checked : event.target.value, event.target.dataset);
    render();
  });
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.submitter?.disabled) return;
    SUBMITS[event.target.dataset.submit]?.();
    render();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.dialog) { if (!state.dialog.locked) state.dialog = null; } else if (state.map.pick) state.map.pick = null; else if (state.screen === "game") state.win = null; else return;
    render();
  });

  // 지도 끌기, 두 손가락, 바퀴
  const touches = new Map();
  let grab = null;
  document.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (!event.target.closest?.("#map") || event.target.closest(".map-card, .map-tools, .map-modes")) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    grab = { x: event.clientX, y: event.clientY, mapX: state.map.x, mapY: state.map.y, zoom: state.map.zoom, spread: spread() };
  });
  document.addEventListener("pointermove", (event) => {
    if (!touches.has(event.pointerId) || !grab) return;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size >= 2) {
      if (grab.spread) state.map.zoom = clamp(grab.zoom * spread() / grab.spread, 1, 12); else grab = { ...grab, spread: spread(), zoom: state.map.zoom };
      dragged = true;
    } else {
      const dx = event.clientX - grab.x;
      const dy = event.clientY - grab.y;
      if (!dragged && Math.hypot(dx, dy) < 8) return;
      if (state.map.zoom <= 1) return;
      dragged = true;
      state.map.x = grab.mapX - dx * WORLD / (state.map.w * state.map.zoom);
      state.map.y = grab.mapY - dy * WORLD / (state.map.h * state.map.zoom);
    }
    holdMap();
    render();
  });
  const spread = () => { const [a, b] = [...touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const letGo = (event) => { touches.delete(event.pointerId); if (!touches.size) { grab = null; if (dragged) setTimeout(() => { dragged = false; }, 50); } };
  document.addEventListener("pointerup", letGo);
  document.addEventListener("pointercancel", letGo);
  document.addEventListener("wheel", (event) => {
    const map = event.target.closest?.("#map");
    if (!map) return;
    event.preventDefault();
    const box = map.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    const before = unproject(px, py);
    state.map.zoom = clamp(state.map.zoom * (event.deltaY < 0 ? 1.25 : 0.8), 1, 12);
    const after = unproject(px, py);
    state.map.x += before.x - after.x;
    state.map.y += before.y - after.y;
    holdMap();
    render();
  }, { passive: false });

  /* ---------- 게임 소식 받기 ---------- */
  const last = { key: "", messages: new Set(), vote: "idle", ended: false, posts: 0 };
  function afterUpdate() {
    const data = game();
    if (!data) return;
    const key = `${state.practice ? "practice" : room()?.id}:${data.startedAt}`;
    const fresh = key !== last.key;
    if (fresh) {
      if (!state.practice) resetForGame();
      Object.assign(last, { key, messages: new Set(data.messages.map((message) => message.id)), vote: data.voteState.status, ended: data.ended });
      if (!state.practice && !data.ended && now() - data.startedAt < 20_000) { play("start", 0.4); play("sayStart", 0.7); introduce(); }
    }
    for (const message of data.messages) {
      if (last.messages.has(message.id)) continue;
      last.messages.add(message.id);
      if (message.kind === "death") { toast(message.text, true); play("sayDeath", 0.7); }
      if (message.kind === "vote-ended") toast(message.text);
    }
    if (data.voteState.status !== last.vote) {
      if (data.voteState.status === "active") {
        play("sayVote", 0.7);
        state.voteChoice = null;
        // 글을 쓰는 중이 아니면 투표 창을 바로 열어 준다.
        if (me()?.alive && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) openWindow("vote");
      }
      if (data.voteState.status === "idle") state.voteChoice = null;
      last.vote = data.voteState.status;
    }
    if (data.ended && !last.ended) {
      last.ended = true;
      const won = (me()?.role === "mafia") === (data.outcome === "mafia");
      play(won ? "win" : "lose", 0.45);
      play(data.outcome === "mafia" ? "sayMafia" : "sayCitizen", 0.7);
      state.dialog = null;
    }
    if (data.ended) state.screen = state.leavingEnd === data.startedAt && !state.practice ? "lobby" : "end";
    else state.screen = "game";
    if (state.map.person && !player(state.map.person)?.alive) state.map.person = null;
    if (state.person && !player(state.person)) state.person = null;
    if (state.map.incident && !incident(state.map.incident)) state.map.incident = null;
    if (state.praying && !atPlace("church")) state.praying = false;
    markSeen();
    keepFollowing();
  }
  function introduce() {
    const own = me();
    const mafia = own?.role === "mafia";
    ask({
      title: mafia ? "나는 마피아예요" : "나는 시민이에요",
      body: `<p class="big ${mafia ? "red-text" : "blue-text"}">${mafia ? "들키지 말고 시민을 암살하세요" : "숨은 마피아를 찾아 투표하세요"}</p>${stepsView(mafia ? "mafia" : "citizen")}
        ${mafia && game().mafiaIds.length > 1 ? `<div class="notice">우리 편 · ${esc(game().mafiaIds.filter((id) => id !== own.id).map((id) => player(id)?.nickname).join(", "))}</div>` : ""}
        ${own?.jobId && own.jobId !== "civilian" ? `<div class="notice"><b>내 직업 · ${esc(jobName(own.jobId))}</b><br>${esc(JOBS[own.jobId][1])}</div>` : ""}<p class="soft">위쪽 노란 줄이 지금 할 일을 알려 줘요.</p>`,
      buttons: [{ label: "시작하기", black: true }],
    });
  }
  let followAt = 0;
  function keepFollowing() {
    // 마피아가 따라가는 사람이 움직이면 버스 방향도 바꾼다.
    if (!state.follow || !isMafia() || !me()?.alive) return;
    const target = spot(state.follow);
    if (!target?.alive) { state.follow = null; return; }
    if (target.distance <= 14) { state.follow = null; return; }
    const goal = game().world.transit?.destination;
    if (Date.now() - followAt < 2_000 || busStopped() || (goal && gap(goal, target) <= 15)) return;
    followAt = Date.now();
    goTo({ x: target.x + 6, y: target.y + 6 });
  }
  // AI가 대신 하기: 서버가 정한 행동을 화면에서 한 박자 쉬고 실행한다.
  function runAssistant() {
    const task = me()?.assistantAction;
    if (!task || task.id === state.assistantId || state.practice) return;
    state.assistantId = task.id;
    setTimeout(() => {
      if (me()?.controlMode !== "beginner" || me()?.assistantAction?.id !== task.id) return;
      if (task.action === "church.prayer.hold") state.praying = Boolean(task.data.holding);
      if (!act(task.action, task.data, { assistantActionId: task.id })) send("game.assistant.action.failed", { id: task.id });
    }, 900);
  }

  window.addEventListener("online:status", (event) => { state.connected = Boolean(event.detail?.connected); if (!state.connected) state.ready = false; render(); });
  window.addEventListener("online:ready", () => {
    const first = !state.ready;
    state.connected = true;
    state.ready = true;
    window.OnlineGame.updateProfile({ nickname: state.nickname, avatarUrl: state.google?.picture || null });
    const invite = new URLSearchParams(location.search);
    const id = invite.get("room");
    if (first && id && !state.snap && !state.invited) {
      state.invited = true;
      withConsent(() => { state.screen = "play"; if (invite.get("secret") === "1") askPassword(id); else joinRoom(id); });
    }
    render();
  });
  window.addEventListener("online:rooms", (event) => { state.rooms = Array.isArray(event.detail) ? event.detail : []; if (state.screen === "play") render(); });
  window.addEventListener("online:ranking", (event) => { state.ranking = Array.isArray(event.detail) ? event.detail : []; if (state.screen === "play") render(); });
  window.addEventListener("online:snapshot", (event) => {
    state.snap = event.detail;
    state.pendingJoin = null;
    window.VoiceChat?.updateRoom(state.snap.room, state.snap.game, state.snap.currentUser?.id);
    if (state.practice) return;
    state.offset = Number(state.snap.serverNow) - Date.now();
    if (state.snap.game) { afterUpdate(); runAssistant(); } else state.screen = "lobby";
    render();
  });
  window.addEventListener("online:left", (event) => {
    state.snap = null;
    if (!state.practice) { state.screen = "play"; state.dialog = null; }
    if (event.detail?.kicked) toast("방장이 방에서 뺐어요. 이 방에는 다시 못 들어가요.", true);
    else if (event.detail?.disbanded) toast("방이 없어졌어요.");
    if (location.search) history.replaceState(null, "", location.pathname);
    send("rooms.list");
    render();
  });
  window.addEventListener("online:error", (event) => {
    const text = String(event.detail?.message || "안 됐어요. 다시 해 주세요.");
    if (state.pendingJoin && /비밀번호/.test(text) && !/여러 번/.test(text)) { askPassword(state.pendingJoin, /올바르지|틀/.test(text)); return; }
    state.pendingJoin = null;
    toast(text, true);
    render();
  });
  window.addEventListener("voice:status", (event) => { state.voice = { ...event.detail }; if (state.win === "chat") render(); });

  let beat = 0;
  setInterval(() => {
    beat += 1;
    if (state.screen !== "game") return;
    if (state.praying && beat % 3 === 0) act("church.prayer.hold", { holding: true });
    keepFollowing();
    render();
  }, 1_000);

  function boot() {
    if (location.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) { location.replace(location.href.replace(/^http:/, "https:")); return; }
    render();
    loadGoogle();
    window.OnlineGame?.connect({ nickname: state.nickname, avatarUrl: null }).catch(() => { /* online-client.js가 알아서 다시 연결한다 */ });
  }
  boot();
})();
