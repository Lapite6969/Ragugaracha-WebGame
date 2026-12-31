"use strict";

// 구글 계정별 게임 포인트와 프로필 테두리. Supabase가 있으면 거기에, 없으면 파일에 저장한다.
const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");

const FRAMES = Object.freeze(["window", "brick", "vine", "gear", "star", "wave", "chain", "roach"]);
// 1~7단계는 쌓은 포인트로 오른다. 한 판 평균이 16점쯤이라, 7단계는 하루 세 판씩 1년쯤 걸린다.
const STAGE_POINTS = Object.freeze([0, 100, 500, 1_500, 4_000, 8_000, 15_000]);
// 8~10단계는 7단계를 채운 사람 가운데 지금 순위로 정한다.
const RANK_STAGES = Object.freeze([[1, 10], [20, 9], [30, 8]]);
const RANK_LIMIT = 30;
const REFRESH_MS = 5 * 60_000;
const RETRY_MS = 30_000;

function accountId(subject) {
  return `google_${crypto.createHash("sha256").update(String(subject)).digest("hex").slice(0, 32)}`;
}
// 로그인 쿠키. 누구인지를 암호로 잠가 담아 두므로 서버가 다시 켜져도 로그인이 이어진다. 브라우저에서는 읽거나 고칠 수 없다.
const loginKey = (secret) => crypto.createHmac("sha256", secret).update("google-login").digest();
function sealLogin(secret, login) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", loginKey(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(login), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}
function openLogin(secret, text, lifetimeMs, now = Date.now()) {
  if (!secret || !/^[\w-]{40,3800}$/.test(text || "")) return null;
  try {
    const data = Buffer.from(text, "base64url"), decipher = crypto.createDecipheriv("aes-256-gcm", loginKey(secret), data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    const login = JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8"));
    return login?.subject && now - Number(login.at) < lifetimeMs ? login : null;
  } catch { return null; }
}
function frameStage(points, rank = null) {
  const stage = STAGE_POINTS.filter((needed) => points >= needed).length;
  if (stage < STAGE_POINTS.length || !rank) return stage;
  return RANK_STAGES.find(([limit]) => rank <= limit)?.[1] || stage;
}

function supabaseStore({ url, headers }) {
  async function call(target, { method = "GET", query = {}, body, prefer = "" } = {}) {
    const address = new URL(`/rest/v1/${target}`, url);
    for (const [name, value] of Object.entries(query)) address.searchParams.set(name, value);
    const response = await fetch(address, { method, headers: headers(prefer), body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(6_000) });
    // 저장만 하는 요청은 성공해도 답이 비어 있다.
    if (response.ok) return JSON.parse(await response.text() || "null");
    const problem = await response.json().catch(() => ({}));
    throw Object.assign(new Error(`Supabase ${target} ${response.status} ${problem.code || ""}`.trim()), { code: problem.code, duplicate: problem.code === "23505" });
  }
  return {
    async read(id) {
      const [account] = await call("game_accounts", { query: { select: "points,frame", account_id: `eq.${id}` } });
      let frames = [];
      try {
        const inventory = await call("profile_frame_inventory", { query: { select: "frame", account_id: `eq.${id}` } });
        frames = inventory.map((row) => row.frame);
      } catch (error) {
        if (!["PGRST205", "42P01"].includes(error.code)) throw error;
      }
      return { points: Number(account?.points || 0), frame: account?.frame || null, frames };
    },
    async addPoints({ entry, id, nickname, points }) {
      return Number(await call("rpc/add_game_points", { method: "POST", body: { p_entry: entry, p_account: id, p_nickname: nickname, p_points: points } }));
    },
    // 점수를 깎는다. 그사이 점수가 바뀌었으면 쓰지 않고 다음에 다시 한다. 저장은 됐는데 답을 못 받았으면 두 번 깎지 않는다.
    async takePoints({ id, points, item }) {
      const [row] = await call("game_accounts", { query: { select: "points", account_id: `eq.${id}` } });
      const now = Number(row?.points || 0);
      const next = Math.max(0, now - points);
      if (now === next || item.after === now) return now;
      item.after = next;
      const saved = await call("game_accounts", { method: "PATCH", query: { account_id: `eq.${id}`, points: `eq.${now}` }, prefer: "return=representation", body: { points: next } });
      if (!saved.length) throw new Error("점수가 그사이 바뀌었습니다.");
      return next;
    },
    async setFrame(id, frame) {
      await call("game_accounts", { method: "POST", query: { on_conflict: "account_id" }, prefer: "resolution=merge-duplicates,return=minimal", body: { account_id: id, frame } });
    },
    async top(limit) {
      const rows = await call("game_accounts", { query: { select: "account_id,nickname,points,frame", points: "gt.0", order: "points.desc,account_id.asc", limit: String(limit) } });
      return rows.map((row) => ({ id: row.account_id, nickname: row.nickname, points: Number(row.points), frame: row.frame }));
    },
  };
}

function fileStore(file) {
  let data = null;
  let writing = Promise.resolve();
  async function open() {
    if (data) return data;
    let saved = {};
    try { saved = JSON.parse(await fs.readFile(file, "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    return data ||= { accounts: saved.accounts || {}, entries: saved.entries || {} };
  }
  async function save() {
    writing = writing.catch(() => {}).then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await fs.writeFile(temporary, `${JSON.stringify(data)}\n`, { encoding: "utf8", mode: 0o600 });
      await fs.rename(temporary, file);
    });
    await writing;
  }
  const account = (id) => data.accounts[id] ||= { nickname: "게스트", points: 0, frame: null, frames: [] };
  return {
    async read(id) {
      await open();
      const saved = data.accounts[id];
      return { points: saved?.points || 0, frame: saved?.frame || null, frames: Array.isArray(saved?.frames) ? saved.frames : [] };
    },
    async addPoints({ entry, id, nickname, points }) {
      await open();
      if (!Object.hasOwn(data.entries, entry)) {
        data.entries[entry] = points;
        account(id).points += points;
      }
      account(id).nickname = nickname;
      await save();
      return account(id).points;
    },
    async takePoints({ id, points }) { await open(); account(id).points = Math.max(0, account(id).points - points); await save(); return account(id).points; },
    async setFrame(id, frame) { await open(); account(id).frame = frame; await save(); },
    async top(limit) {
      await open();
      return Object.entries(data.accounts).map(([id, saved]) => ({ id, ...saved })).filter((item) => item.points > 0)
        .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id)).slice(0, limit);
    },
  };
}

function createAccounts({ store, durable = false }) {
  const cache = new Map();
  const listeners = new Set();
  let leaders = [];
  let ready = false;
  let saving = null;

  const entryOf = (id) => {
    if (!cache.has(id)) cache.set(id, { points: 0, frame: null, frames: [], loadedAt: 0, loading: null, pending: new Map() });
    return cache.get(id);
  };
  const changed = () => { for (const listener of listeners) listener(); };
  // 아직 저장하지 못한 점수까지 더한 값
  function points(id) {
    const entry = cache.get(id);
    const saved = Math.max(entry?.points || 0, leaders.find((leader) => leader.id === id)?.points || 0);
    return Math.max(0, saved + [...(entry?.pending.values() || [])].reduce((sum, item) => sum + item.points, 0));
  }
  function rank(id) {
    const index = leaders.findIndex((leader) => leader.id === id);
    return index < 0 ? null : index + 1;
  }
  // 운영자 계정은 테두리를 모두 가지고, 단계도 끝까지 오른 것으로 보인다.
  const masters = new Set();
  function stage(id) { return masters.has(id) ? RANK_STAGES[0][1] : frameStage(points(id), rank(id)); }
  function frame(id) {
    const entry = cache.get(id);
    const name = entry?.loadedAt ? entry.frame : leaders.find((leader) => leader.id === id)?.frame;
    return name ? { id: name, stage: stage(id) } : null;
  }
  function apply(id, saved) {
    const entry = entryOf(id);
    // 읽는 사이에 저장된 점수를 옛 값으로 덮지 않는다.
    entry.points = Math.max(entry.points, saved.points);
    entry.frames = FRAMES.filter((name) => masters.has(id) || saved.frames.includes(name));
    entry.frame = entry.frames.includes(saved.frame) ? saved.frame : null;
    entry.loadedAt = Date.now();
    return entry;
  }
  async function load(id, { fresh = false } = {}) {
    const entry = entryOf(id);
    if (!fresh && entry.loadedAt && Date.now() - entry.loadedAt < REFRESH_MS) return entry;
    entry.loading ||= store.read(id).then((saved) => { apply(id, saved); changed(); }).finally(() => { entry.loading = null; });
    await entry.loading;
    return entry;
  }
  // 저장이 늦거나 실패해도 게임은 그대로 진행한다. 실패한 점수는 남겨 두었다가 다시 저장한다. amount가 0보다 작으면 깎는다.
  function addPoints(id, nickname, amount, key) {
    if (amount) entryOf(id).pending.set(key, { nickname, points: amount });
    flush();
  }
  function flush() {
    saving ||= (async () => {
      let saved = false;
      try {
        for (const [id, entry] of cache) for (const [key, item] of entry.pending) {
          entry.points = item.points > 0
            ? await store.addPoints({ entry: key, id, nickname: item.nickname, points: item.points })
            : await store.takePoints({ id, points: -item.points, item });
          entry.pending.delete(key);
          saved = true;
        }
      } catch (error) { process.stderr.write(`포인트 저장 실패: ${error.message}\n`); }
      if (saved) await refreshLeaders();
    })().finally(() => { saving = null; });
    return saving;
  }
  async function refreshLeaders() {
    try { leaders = await store.top(RANK_LIMIT); ready = true; changed(); }
    catch (error) { ready = false; process.stderr.write(`순위 읽기 실패: ${error.message}\n`); }
  }
  async function setFrame(id, name) {
    const entry = await load(id);
    if (name !== null && !entry.frames.includes(name)) throw Object.assign(new Error("가지고 있지 않은 테두리입니다."), { status: 400 });
    await store.setFrame(id, name);
    entry.frame = name;
    changed();
  }
  // 상점 창에 보일 내 계정. 저장소를 아직 읽지 못했으면 지금 아는 값으로 보여 준다.
  async function summary(id) {
    const entry = await load(id, { fresh: true }).catch((error) => { if (ready) throw error; return entryOf(id); });
    return { points: points(id), rank: rank(id), stage: stage(id), frame: entry.frame, frames: entry.frames };
  }
  function start() {
    refreshLeaders();
    setInterval(refreshLeaders, REFRESH_MS).unref();
    setInterval(() => { if ([...cache.values()].some((entry) => entry.pending.size)) flush(); }, RETRY_MS).unref();
  }
  return {
    store, durable, start, load, addPoints, flush, refreshLeaders, setFrame, summary, points, rank, stage, frame,
    unlockAll(id) { if (masters.has(id)) return; masters.add(id); entryOf(id).loadedAt = 0; changed(); },
    isReady: () => ready,
    leaders: () => leaders,
    onChange: (listener) => { listeners.add(listener); },
  };
}

module.exports = { FRAMES, STAGE_POINTS, accountId, createAccounts, fileStore, frameStage, openLogin, sealLogin, supabaseStore };
