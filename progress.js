"use strict";

// 계정별 진행 기록: 랭킹전 MMR과 티어, 미션과 패스, 얻은 직업, 화면 스킨.
// 구글 계정은 저장소에 남기고, 게스트는 서버가 켜져 있는 동안만 기억한다.
const crypto = require("crypto");
const fs = require("fs/promises");
const path = require("path");
const SKIN_SHOP = require("./skins.js");
const BOSS_CARDS = require("./skin-shop.js").bossCards();

// loss: 그 티어에서 진 편이 잃는 점수. 브론즈와 실버는 져도 깎이지 않는다.
const TIERS = Object.freeze([
  { id: "bronze", name: "브론즈", from: 0, loss: 0 }, { id: "silver", name: "실버", from: 1080, loss: 0 }, { id: "gold", name: "골드", from: 1160, loss: 10 },
  { id: "platinum", name: "플래티넘", from: 1240, loss: 20 }, { id: "diamond", name: "다이아", from: 1340, loss: 30 }, { id: "master", name: "마스터", from: 1460, loss: 40 },
]);
const START_MMR = 1000;
const MIN_MMR = 800;
const MMR_STEP = 40;
// 이기기 어려운 편이 이기면 더 많이 준다. 값은 봇의 수준(브론즈~마스터)마다 연습 게임에서 시민이 이긴 비율로 정했고,
// 0보다 크면 마피아가, 작으면 시민이 더 받는다. 졌을 때 잃는 점수는 편과 상관없이 티어로만 정한다.
const MAFIA_HANDICAP = Object.freeze([20, 60, 55, 45, -15, 145]);
const FINISH_BONUS = 2;
// 중간에 나가면 진 것보다 이만큼 더 깎인다.
const LEAVE_MMR = 20;
const RANK_LIMIT = 30;

const SKINS = Object.freeze({
  classic: "클래식", rose: "장미", forest: "숲", night: "밤하늘", sunset: "노을", ocean: "바다", hotdog: "핫도그", gold: "황금",
});
const PASS_STARS = 5;
// 별 5개마다 한 단계. ticket은 원하는 직업 하나를 여는 직업 선택권이다.
const PASS_LEVELS = Object.freeze(["rose", "ticket", "forest", "ticket", "night", "ticket", "sunset", "ticket", "ocean", "ticket", "hotdog", "gold"]);

const mission = (id, event, need, text) => Object.freeze({ id, event, need, text });
// 칸마다 날짜(주)에 따라 하나씩 돌아가며 나온다. 칸의 개수가 서로 달라 조합이 매번 바뀐다.
const DAILY = Object.freeze([
  [mission("play1", "play", 1, "게임 한 판 하기"), mission("win1", "win", 1, "한 판 이기기"), mission("play2", "play", 2, "게임 2판 하기")],
  [mission("ride3", "ride", 3, "버스 3번 타기"), mission("soup3", "soup", 3, "순두부 3그릇 먹기"), mission("tire2", "tire", 2, "타이어 2번 갈기"), mission("pray1", "pray", 1, "교회에서 기도하기")],
  [mission("chat5", "chat", 5, "게임에서 채팅 5번 하기"), mission("vote1", "vote", 1, "투표하기"), mission("survive1", "survive", 1, "시민으로 끝까지 살아남기"), mission("ranked1", "ranked_play", 1, "랭킹전 한 판 하기"), mission("job2", "job_use", 2, "직업 능력 2번 쓰기")],
]);
const WEEKLY = Object.freeze([
  [mission("play7", "play", 7, "게임 7판 하기"), mission("win3", "win", 3, "3번 이기기")],
  [mission("ranked3", "ranked_play", 3, "랭킹전 3판 하기"), mission("ride15", "ride", 15, "버스 15번 타기"), mission("job10", "job_use", 10, "직업 능력 10번 쓰기")],
  [mission("hit1", "vote_hit", 1, "투표로 마피아 맞히기"), mission("survive3", "survive", 3, "시민으로 3번 살아남기"), mission("vote5", "vote", 5, "투표 5번 하기"), mission("soup10", "soup", 10, "순두부 10그릇 먹기")],
]);
const DAILY_STARS = 1;
const WEEKLY_STARS = 3;
// 여기 없는 직업은 처음부터 열려 있다.
const JOB_MISSIONS = Object.freeze({
  social_admin: mission("", "chat", 20, "게임에서 채팅 20번 하기"),
  dimension_walker: mission("", "ride", 10, "버스 10번 타기"),
  game_master: mission("", "play", 5, "게임 5판 하기"),
  doctor: mission("", "soup", 10, "순두부 10그릇 먹기"),
  architect: mission("", "tire", 10, "타이어 10번 갈기"),
  clown: mission("", "job_use", 10, "직업 능력 10번 쓰기"),
  dimension_exiler: mission("", "vote", 10, "투표 10번 하기"),
  impersonator: mission("", "win_citizen", 3, "시민으로 3번 이기기"),
  ninja: mission("", "survive", 3, "시민으로 3번 살아남기"),
  warden: mission("", "vote_hit", 1, "투표로 마피아 맞히기"),
  dimension_swapper: mission("", "ride", 25, "버스 25번 타기"),
  bomber: mission("", "kill", 3, "마피아로 3명 암살하기"),
  martial_artist: mission("", "win_mafia", 1, "마피아로 이기기"),
  watcher: mission("", "vote_hit", 3, "투표로 마피아 3번 맞히기"),
  sniper: mission("", "kill", 10, "마피아로 10명 암살하기"),
  earth_transcender: mission("", "win", 10, "10번 이기기"),
  sky_transcender: mission("", "ranked_play", 10, "랭킹전 10판 하기"),
  illusionist: mission("", "survive", 5, "시민으로 5번 살아남기"),
  usermon_master: mission("", "play", 10, "게임 10판 하기"),
  stage_fighter: mission("", "job_use", 20, "직업 능력 20번 쓰기"),
});

const DAY_MS = 86_400_000;
const REFRESH_MS = 5 * 60_000;
const SAVE_DELAY_MS = 3_000;
const RETRY_MS = 30_000;

const problem = (message, status = 400) => Object.assign(new Error(message), { status });
// 한국 시각 자정과 월요일에 바뀐다.
const dayOf = (now) => Math.floor((now + 9 * 3_600_000) / DAY_MS);
const weekOf = (now) => Math.floor((dayOf(now) + 3) / 7);
// 게스트는 랭킹전을 할 수 없으므로 랭킹전 미션을 빼고 준다.
const missionsOf = (pools, turn, ranked) => pools.map((pool) => ranked ? pool : pool.filter((item) => item.event !== "ranked_play")).map((pool) => pool[turn % pool.length]);
function tierOf(mmr) { return TIERS.filter((tier) => mmr >= tier.from).at(-1); }

function fresh() {
  return { mmr: START_MMR, games: 0, wins: 0, counts: {}, jobs: [], tickets: 0, stars: 0, levels: [], skins: [], skin: "classic",
    day: { turn: 0, counts: {}, got: [] }, week: { turn: 0, counts: {}, got: [] }, done: [] };
}
function readable(saved) { return { ...fresh(), ...(saved && typeof saved === "object" ? structuredClone(saved) : {}) }; }
// 날이나 주가 바뀌면 미션을 새로 준다. 다 해 놓고 받지 않은 별은 이때 넣어 준다.
function roll(data, now, ranked) {
  for (const [slot, pools, turn, stars] of [["day", DAILY, dayOf(now), DAILY_STARS], ["week", WEEKLY, weekOf(now), WEEKLY_STARS]]) {
    const old = data[slot];
    if (old.turn >= turn) continue;
    if (old.turn) for (const item of missionsOf(pools, old.turn, ranked)) if (!old.got.includes(item.id) && (old.counts[item.event] || 0) >= item.need) data.stars += stars;
    data[slot] = { turn, counts: {}, got: [] };
  }
}
function openJobsByMission(data) {
  for (const [jobId, item] of Object.entries(JOB_MISSIONS)) if (!data.jobs.includes(jobId) && (data.counts[item.event] || 0) >= item.need) data.jobs.push(jobId);
}

function supabaseProgressStore({ url, headers }) {
  async function call({ method = "GET", query = {}, body, prefer = "" }) {
    const address = new URL("/rest/v1/game_progress", url);
    for (const [name, value] of Object.entries(query)) address.searchParams.set(name, value);
    const response = await fetch(address, { method, headers: headers(prefer), body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(6_000) });
    if (response.ok) return JSON.parse(await response.text() || "null");
    const detail = await response.json().catch(() => ({}));
    throw new Error(`Supabase game_progress ${response.status} ${detail.code || ""}`.trim());
  }
  return {
    async read(id) {
      const [row] = await call({ query: { select: "version,data", account_id: `eq.${id}` } });
      return row ? { version: Number(row.version), data: row.data } : { version: 0, data: null };
    },
    // 그사이 다른 서버가 저장했으면(version이 다르면) 쓰지 않고 false를 돌려준다.
    async write(id, version, { nickname, data }) {
      const body = { version: version + 1, nickname, mmr: data.mmr, ranked_games: data.games, data, updated_at: new Date().toISOString() };
      const rows = version
        ? await call({ method: "PATCH", query: { account_id: `eq.${id}`, version: `eq.${version}` }, prefer: "return=representation", body })
        : await call({ method: "POST", query: { on_conflict: "account_id" }, prefer: "resolution=ignore-duplicates,return=representation", body: { account_id: id, ...body } });
      return rows.length > 0;
    },
    async top(limit) {
      const rows = await call({ query: { select: "account_id,nickname,mmr", ranked_games: "gt.0", order: "mmr.desc,account_id.asc", limit: String(limit) } });
      return rows.map((row) => ({ id: row.account_id, nickname: row.nickname, mmr: Number(row.mmr) }));
    },
  };
}

function fileProgressStore(file) {
  let rows = null;
  let writing = Promise.resolve();
  async function open() {
    if (rows) return;
    try { rows = JSON.parse(await fs.readFile(file, "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; rows = {}; }
  }
  return {
    async read(id) { await open(); return Object.hasOwn(rows, id) ? { version: rows[id].version, data: structuredClone(rows[id].data) } : { version: 0, data: null }; },
    async write(id, version, { nickname, data }) {
      await open();
      if ((rows[id]?.version || 0) !== version) return false;
      rows[id] = { version: version + 1, nickname, data: structuredClone(data) };
      writing = writing.catch(() => {}).then(async () => {
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(`${file}.${process.pid}.tmp`, `${JSON.stringify(rows)}\n`, { encoding: "utf8", mode: 0o600 });
        await fs.rename(`${file}.${process.pid}.tmp`, file);
      });
      await writing;
      return true;
    },
    async top(limit) {
      await open();
      return Object.entries(rows).filter(([, row]) => row.data.games > 0).map(([id, row]) => ({ id, nickname: row.nickname, mmr: row.data.mmr }))
        .sort((a, b) => b.mmr - a.mmr || a.id.localeCompare(b.id)).slice(0, limit);
    },
  };
}

function createProgress({ store, now = () => Date.now() }) {
  const cache = new Map();
  const listeners = new Set();
  let leaders = [];
  let ready = false;
  let saveTimer = null;
  const isSaved = (id) => String(id).startsWith("google_");

  function entryOf(id) {
    // data는 저장된 값(saved)에 아직 저장하지 못한 변경(waiting)을 차례로 더한 것이다.
    if (!cache.has(id)) cache.set(id, { nickname: "게스트", version: 0, saved: fresh(), data: fresh(), waiting: [], loadedAt: 0, loading: null, saving: null });
    return cache.get(id);
  }
  function rebuild(entry) {
    entry.data = structuredClone(entry.saved);
    entry.waiting = entry.waiting.filter((change) => !entry.saved.done.includes(change.key));
    for (const change of entry.waiting) change.apply(entry.data);
  }
  const changed = (id) => { for (const listener of listeners) listener(id); };
  function change(id, apply) {
    const entry = entryOf(id);
    const at = now();
    const item = { key: crypto.randomBytes(6).toString("base64url"), apply: (data) => { roll(data, at, isSaved(id)); apply(data); openJobsByMission(data); } };
    item.apply(entry.data);
    if (isSaved(id)) {
      entry.waiting.push(item);
      saveTimer ||= setTimeout(() => { saveTimer = null; flush(); }, SAVE_DELAY_MS);
      saveTimer.unref?.();
    }
    changed(id);
  }
  async function load(id, { again = false } = {}) {
    const entry = entryOf(id);
    if (!isSaved(id) || (!again && entry.loadedAt && now() - entry.loadedAt < REFRESH_MS)) return entry;
    entry.loading ||= store.read(id).then((row) => {
      entry.version = row.version;
      entry.saved = readable(row.data);
      entry.loadedAt = now();
      rebuild(entry);
      changed(id);
    }).finally(() => { entry.loading = null; });
    await entry.loading;
    return entry;
  }
  async function save(id, entry) {
    for (let attempt = 0; entry.waiting.length && attempt < 4; attempt += 1) {
      if (!entry.loadedAt || attempt) await load(id, { again: true });
      if (!entry.waiting.length) return;
      const included = [...entry.waiting];
      const data = structuredClone(entry.saved);
      for (const item of included) item.apply(data);
      // 저장은 됐는데 답을 못 받은 경우, 다시 읽었을 때 같은 변경을 두 번 더하지 않게 표시를 남긴다.
      data.done = [...data.done, ...included.map((item) => item.key)].slice(-Math.max(60, included.length));
      if (!await store.write(id, entry.version, { nickname: entry.nickname, data })) continue;
      entry.version += 1;
      entry.waiting = entry.waiting.filter((item) => !included.includes(item));
      entry.saved = data;
      entry.loadedAt = now();
      rebuild(entry);
    }
  }
  async function flush() {
    let saved = false;
    await Promise.all([...cache].filter(([, entry]) => entry.waiting.length).map(([id, entry]) => {
      entry.saving ||= save(id, entry).then(() => { saved = true; }).catch((error) => process.stderr.write(`진행 기록 저장 실패: ${error.message}\n`)).finally(() => { entry.saving = null; });
      return entry.saving;
    }));
    if (saved) await refreshLeaders();
  }
  async function refreshLeaders() {
    try { leaders = await store.top(RANK_LIMIT); ready = true; changed(null); }
    catch (error) { ready = false; process.stderr.write(`랭킹 읽기 실패: ${error.message}\n`); }
  }
  // 보기만 할 때는 기록을 새로 만들지 않는다.
  function peek(id) {
    const data = structuredClone(cache.get(id)?.data || fresh());
    roll(data, now(), isSaved(id));
    return data;
  }

  // 기본 규칙 안내를 본 계정인가(server.js 의 /api/story-rules).
  async function seenRules(id) { return Boolean((await load(id)).data.rules); }
  function keepRules(id) { if (!cache.get(id)?.data.rules) change(id, (data) => { data.rules = true; }); }

  // 계정에서 쓰는 닉네임. 어느 기기에서 들어와도 같은 이름이 나온다. 정한 적이 없으면 null.
  async function nameOf(id) { return (await load(id)).data.name || null; }
  function keepName(id, name) {
    if (!isSaved(id) || !name || cache.get(id)?.data.name === name) return;
    change(id, (data) => { data.name = name; });
    cache.get(id).nickname = name;
  }

  /* ---------- 산 스킨 ---------- */

  // looks: { orders: { 주문 번호: { item, price, gives, at, status, paidAt } }, use: { plate, who, fx } }
  // 가진 스킨은 따로 적지 않고 결제된 주문에서 셈한다. 환불되면 저절로 빠진다.
  // 두 번째 주인공은 처음에 첫 주인공의 이야기를 함께 열어 주었다. 자기 이야기가 생긴 뒤에도 그때 산 사람이 보던 이야기가 사라지지 않게, 첫 주인공까지 함께 준다.
  const EARLY = { until: Date.parse("2026-12-31T12:00:00+09:00"), gives: { "who-horror-ren": "who-horror-sayo", "who-pink-yume": "who-pink-momo" } };
  const givesOf = (order) => order.paidAt < EARLY.until ? order.gives.flatMap((id) => EARLY.gives[id] ? [id, EARLY.gives[id]] : [id]) : order.gives;
  // 운영자 계정(server.js 의 MASTER_LOGIN)은 산 것이 없어도 모두 가진 것으로 친다. 저장하지는 않는다.
  const masters = new Set(), EVERYTHING = Object.keys(SKIN_SHOP.WORLDS).flatMap((world) => [...SKIN_SHOP.partsOf(world), ...SKIN_SHOP.bossesOf(world)]);
  const looksIn = (data, id) => {
    const orders = data.looks?.orders || {}, all = masters.has(id), bought = all ? [...EVERYTHING] : [...new Set(Object.values(orders).filter((order) => order.status === "paid").flatMap(givesOf))];
    const owned = all ? bought : SKIN_SHOP.withGift(bought, now()); // 지금 쓸 수 있는 것. 무료 기간에는 산 것보다 많다.
    const use = Object.fromEntries(["plate", "who", "fx"].map((slot) => { const item = data.looks?.use?.[slot]; return [slot, owned.includes(item) && (all || SKIN_SHOP.contains(item).length) ? item : null]; }));
    return { orders, bought, owned, use };
  };
  // 새 버전을 올릴 때는 서버 두 대가 잠깐 함께 돈다. 결제는 늘 저장된 최신 기록을 보고 처리한다.
  async function looks(id) { await load(id, { again: true }); return structuredClone(looksIn(cache.get(id)?.data || fresh(), id)); }
  // 돈이 걸린 변경이라 바로 저장하고, 저장된 것을 확인하지 못하면 알린다.
  async function keepLooks(id, apply) {
    await load(id);
    change(id, (data) => { data.looks ||= { orders: {}, use: {} }; data.looks.orders ||= {}; data.looks.use ||= {}; apply(data.looks); });
    const entry = entryOf(id), mine = entry.waiting.at(-1);
    for (let attempt = 0; attempt < 3 && entry.waiting.includes(mine); attempt += 1) await flush();
    if (!isSaved(id) || entry.waiting.includes(mine)) throw problem("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", 503);
  }
  // 이미 불러온 기록에서 쓸 수 있는 것만 바로 본다. 아직 불러오지 않았으면 산 것이 없는 것으로 친다.
  const ownedNow = (id) => { const data = cache.get(id)?.data; return masters.has(id) ? [...EVERYTHING] : data?.looks ? looksIn(data, id).owned : SKIN_SHOP.withGift([], now()); };
  // 다른 사람에게 보일 내 모습. 아직 불러오지 않았으면 아무것도 보이지 않는다.
  function look(id) {
    const data = cache.get(id)?.data;
    if (!data?.looks) return null;
    const { use } = looksIn(data, id);
    return use.plate || use.who || use.fx ? { plate: use.plate?.slice(6) || null, who: use.who ? SKIN_SHOP.pictureOf(use.who) : null, fx: use.fx?.slice(3) || null } : null;
  }

  /* ---------- 미션과 패스 ---------- */

  function count(id, event, amount = 1) {
    if (!id || amount <= 0) return;
    change(id, (data) => { for (const counts of [data.counts, data.day.counts, data.week.counts]) counts[event] = (counts[event] || 0) + amount; });
  }
  function findMission(id, data, slot, missionId) {
    const item = missionsOf(slot === "day" ? DAILY : WEEKLY, data[slot].turn, isSaved(id)).find((candidate) => candidate.id === missionId);
    if (!item) throw problem("이미 바뀐 미션입니다.");
    if (data[slot].got.includes(item.id)) throw problem("이미 받았습니다.");
    if ((data[slot].counts[item.event] || 0) < item.need) throw problem("아직 다 하지 않은 미션입니다.");
    return item;
  }
  const slotOf = (value) => value === "week" ? "week" : "day";
  function claimMission(id, kind, missionId) {
    const slot = slotOf(kind);
    const item = findMission(id, peek(id), slot, String(missionId));
    const stars = slot === "week" ? WEEKLY_STARS : DAILY_STARS;
    change(id, (data) => { if (!data[slot].got.includes(item.id)) { data[slot].got.push(item.id); data.stars += stars; } });
    return stars;
  }
  function claimLevel(id, value) {
    const level = Number(value);
    const reward = PASS_LEVELS[level - 1];
    const data = peek(id);
    if (!reward || data.stars < level * PASS_STARS) throw problem("아직 열리지 않은 단계입니다.");
    if (data.levels.includes(level)) throw problem("이미 받았습니다.");
    change(id, (target) => {
      if (target.levels.includes(level)) return;
      target.levels.push(level);
      if (reward === "ticket") target.tickets += 1;
      else if (!target.skins.includes(reward)) target.skins.push(reward);
    });
    return reward;
  }
  function useSkin(id, skin) {
    if (!Object.hasOwn(SKINS, skin) || (skin !== "classic" && !masters.has(id) && !peek(id).skins.includes(skin))) throw problem("가지고 있지 않은 스킨입니다.");
    change(id, (data) => { data.skin = skin; });
  }

  /* ---------- 직업 ---------- */

  function hasJob(id, jobId) { return !Object.hasOwn(JOB_MISSIONS, jobId) || masters.has(id) || peek(id).jobs.includes(jobId); }
  function openJob(id, jobId) {
    if (hasJob(id, jobId)) throw problem("이미 얻은 직업입니다.");
    if (peek(id).tickets < 1) throw problem("직업 선택권이 없습니다.");
    change(id, (data) => { if (data.tickets > 0 && !data.jobs.includes(jobId)) { data.tickets -= 1; data.jobs.push(jobId); } });
  }

  /* ---------- 랭킹전 ---------- */

  function mmr(id) { return cache.get(id)?.data.mmr ?? leaders.find((leader) => leader.id === id)?.mmr ?? START_MMR; }
  // players: { key, nickname, role, mmr, isBot }. 이기면 상대 편의 평균과 견주어 점수를 받고, 지면 자기 티어에 정해진 만큼 잃는다.
  function rankDelta(player, players, won, level) {
    if (!won) return -tierOf(mmr(player.key)).loss;
    const enemies = players.filter((other) => other.role !== player.role);
    const average = enemies.length ? enemies.reduce((sum, other) => sum + other.mmr, 0) / enemies.length : player.mmr;
    const handicap = MAFIA_HANDICAP[level] ?? MAFIA_HANDICAP[0];
    const gap = average - player.mmr + (player.role === "mafia" ? handicap : -handicap);
    const alone = !players.some((other) => other !== player && !other.isBot);
    return Math.round(MMR_STEP * (1 - 1 / (1 + 10 ** (gap / 400))) * (alone ? 0.5 : 1)) + FINISH_BONUS;
  }
  function recordRanked(player, players, won, { left = false, level = 0 } = {}) {
    // players가 비어 있으면 시작하기 전에 나간 것이라 판 수에는 넣지 않는다.
    const lost = left && players.length ? rankDelta(player, players, false, level) : 0;
    const delta = left ? lost - LEAVE_MMR : rankDelta(player, players, won, level);
    const before = mmr(player.key);
    entryOf(player.key).nickname = player.nickname;
    change(player.key, (data) => {
      data.mmr = Math.max(MIN_MMR, data.mmr + delta);
      if (players.length) data.games += 1;
      if (won) data.wins += 1;
      if (!left) for (const counts of [data.counts, data.day.counts, data.week.counts]) counts.ranked_play = (counts.ranked_play || 0) + 1;
    });
    const after = mmr(player.key);
    changed(null);
    return { won, before, after, delta: after - before, tier: tierOf(after).id, tierName: tierOf(after).name, tierUp: tierOf(after).from > tierOf(before).from };
  }
  function ranking(limit) {
    const rows = new Map(leaders.map((leader) => [leader.id, { ...leader }]));
    for (const [id, entry] of cache) if (entry.data.games > 0) rows.set(id, { id, nickname: entry.nickname, mmr: entry.data.mmr });
    return [...rows.values()].sort((a, b) => b.mmr - a.mmr || a.id.localeCompare(b.id)).slice(0, limit)
      .map((row) => ({ ...row, tier: tierOf(row.mmr).id, tierName: tierOf(row.mmr).name }));
  }

  // 게스트로 하던 기록을 구글 계정으로 옮긴다. 이미 있는 기록은 줄이지 않는다.
  function moveGuest(from, to) {
    const guest = cache.get(from);
    if (!guest || isSaved(from)) return;
    cache.delete(from);
    const old = guest.data;
    const most = (a, b) => { for (const [event, value] of Object.entries(b)) a[event] = Math.max(a[event] || 0, value); };
    change(to, (data) => {
      if (!data.games && old.games) Object.assign(data, { mmr: old.mmr, games: old.games, wins: old.wins });
      most(data.counts, old.counts);
      for (const slot of ["day", "week"]) if (data[slot].turn === old[slot].turn) { most(data[slot].counts, old[slot].counts); data[slot].got = [...new Set([...data[slot].got, ...old[slot].got])]; }
      data.stars = Math.max(data.stars, old.stars);
      data.tickets = Math.max(data.tickets, old.tickets);
      for (const list of ["jobs", "levels", "skins"]) data[list] = [...new Set([...data[list], ...old[list]])];
    });
  }

  // 화면에 보일 내 기록
  function view(id) {
    const data = peek(id);
    const at = now();
    const tier = tierOf(data.mmr);
    const next = TIERS[TIERS.indexOf(tier) + 1] || null;
    const list = (slot, pools, stars) => missionsOf(pools, data[slot].turn, isSaved(id)).map((item) => ({
      id: item.id, text: item.text, need: item.need, count: Math.min(item.need, data[slot].counts[item.event] || 0), stars, got: data[slot].got.includes(item.id),
    }));
    return {
      saved: isSaved(id),
      rank: { mmr: data.mmr, games: data.games, wins: data.wins, tier: tier.id, tierName: tier.name, from: tier.from || MIN_MMR, to: next?.from || null, nextName: next?.name || null },
      day: list("day", DAILY, DAILY_STARS), week: list("week", WEEKLY, WEEKLY_STARS),
      dayEndsAt: (dayOf(at) + 1) * DAY_MS - 9 * 3_600_000, weekEndsAt: ((weekOf(at) + 1) * 7 - 3) * DAY_MS - 9 * 3_600_000,
      stars: data.stars, levelStars: PASS_STARS,
      levels: PASS_LEVELS.map((reward, index) => ({ level: index + 1, reward, name: reward === "ticket" ? "직업 선택권" : `${SKINS[reward]} 스킨`, open: data.stars >= (index + 1) * PASS_STARS, got: data.levels.includes(index + 1) })),
      tickets: data.tickets,
      jobs: Object.fromEntries(Object.entries(JOB_MISSIONS).map(([jobId, item]) => [jobId, { text: item.text, need: item.need, count: Math.min(item.need, data.counts[item.event] || 0), open: masters.has(id) || data.jobs.includes(jobId) }])),
      skins: Object.entries(SKINS).map(([skin, name]) => ({ id: skin, name, open: skin === "classic" || masters.has(id) || data.skins.includes(skin) })), skin: data.skin,
      master: masters.has(id), looks: { owned: looksIn(data, id).bought, use: looksIn(data, id).use, bossSale: SKIN_SHOP.bossSale(), bosses: BOSS_CARDS },
    };
  }

  function start() {
    refreshLeaders();
    setInterval(refreshLeaders, REFRESH_MS).unref();
    setInterval(flush, RETRY_MS).unref();
  }
  return {
    start, load, flush, seenRules, keepRules, nameOf, keepName, refreshLeaders, isReady: () => ready, isLoaded: (id) => !isSaved(id) || Boolean(cache.get(id)?.loadedAt), count, claimMission, claimLevel, useSkin, hasJob, openJob, looks, keepLooks, look, ownedNow, mmr, recordRanked, ranking, moveGuest, view,
    unlockAll: (id) => { if (!masters.has(id)) { masters.add(id); changed(id); } },
    rename: (id, nickname) => { if (cache.has(id)) cache.get(id).nickname = nickname; },
    onChange: (listener) => { listeners.add(listener); },
  };
}

module.exports = { DAILY, JOB_MISSIONS, PASS_LEVELS, PASS_STARS, SKINS, START_MMR, TIERS, WEEKLY, createProgress, fileProgressStore, supabaseProgressStore, tierOf };
