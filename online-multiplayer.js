"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { WebSocketServer, WebSocket } = require("ws");
const BotEngine = require("./bot-engine.js");
const BotBrain = require("./bot-brain.js");
const BotMind = require("./bot-mind.js");
const BotWords = require("./bot-words.js");
const BotLife = require("./bot-life.js");
const CAST = require("./cast.js");
const STORY = require("./story-words.js");
const STORY_BOOKS = require("./story-tales.js");
const SKINS = require("./skins.js");
const makeBossArts = require("./boss-arts.js");

// AUTO 모드가 투표를 제안할 때 적는 이유. 화면에는 보는 사람의 언어로 적히므로 받을 때 한국어로 되돌린다.
const ASSISTANT_REASON = "최근 목격 글과 같은 시간대의 위치 기록을 함께 확인해 보자는 제안입니다.";
function assistantReasonIn(text) { return ["en", "ja"].some((lang) => BotBrain.spokenIn(ASSISTANT_REASON, lang) === text) ? ASSISTANT_REASON : text; }
const { accountId } = require("./accounts.js");
const { TIERS, tierOf } = require("./progress.js");

const SESSION_COOKIE = "raku_play";
const SESSION_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const MAX_FRAME_BYTES = 3 * 1024 * 1024;
const MAX_PLAYERS = 30;
const START_PLAYERS = 7;
const SKIP_BALLOT = "__skip__";
const WORLD_SIZE = 6000;
const TRANSIT_STEP_METERS = 1000;
const TRANSIT_STEP_MS = 20_000;
const RACER_TRANSIT_STEP_MS = 10_000;
const MAFIA_TRANSIT_BONUS_MS = 4_000;
const TRANSIT_PAUSE_MS = 60_000;
const LOCATION_SAMPLE_INTERVAL_MS = 90_000;
const LOCATION_LIVE_RANGE = 250;
// 나를 포함해 이만큼 모이면 마피아가 다가와도 알림이 없고 핀도 모두 같은 색이다. 처음부터 모여서 빨간 핀만 기다리는 것을 막는다.
const GATHER_SIZE = 3;
const LOCATION_MIN_SAMPLE_INTERVAL_MS = 30_000;
const LOCATION_MAX_SAMPLE_INTERVAL_MS = 180_000;
// 사건은 일어난 뒤 2분 동안 가장 최근 것 하나만 알린다.
const RECENT_INCIDENTS = 1, RECENT_INCIDENT_MS = 120_000;
const TELEPORT_COOLDOWN_MS = 360_000;
// 사람을 암살한 뒤 다음 사람까지 기다리는 시간. 목격한 행인을 막는 일은 따로 센다.
const ASSASSINATION_COOLDOWN_MS = 60_000;
const BYSTANDER_KILL_COOLDOWN_MS = 1_000;
const SWAP_AFTER_KILL_MS = 60_000;
// 글을 지운 일은 5분이 넘는 능력이어도 알리지 않는다. 알리면 지운 뜻이 없다.
// 직접 만든 방의 봇은 실버 티어 봇만큼 한다.
const ROOM_BOT_LEVEL = 1;
// AUTO 모드는 브론즈 봇만큼 한다. 알아채는 시간, 단서를 읽는 눈, 투표, 암살하는 간격이 모두 브론즈 봇과 같다.
const AUTO_SKILL = 0;
const onAuto = (player) => !player.isBot && player.controlMode === "beginner";
// 스토리 모드의 실전. 규칙은 온라인 대전과 같고, 편마다 인원과 봇의 실력만 다르다.
// rival: 상대편 봇의 티어, ally: 우리 편 봇의 티어, boss: 상대편에서 가장 센 봇의 티어와 직업, jobs: 직업을 맡는 봇의 수.
// 내 직업과 봇의 직업은 스타일마다 정해져 있다(story-words.js 의 JOBS).
// 값은 tools/story-odds.js 로 실버 티어 봇이 대신 뒀을 때의 승률을 재서 정했다.
const STORY_STAGES = Object.freeze({
  2: { role: "citizen", bots: 4, mafias: 1, minutes: 10, friends: 1 },
  4: { role: "citizen", bots: 4, mafias: 1, minutes: 10, boss: 0 },
  6: { role: "citizen", bots: 5, mafias: 1, minutes: 10, friends: 1 },
  8: { role: "citizen", bots: 5, mafias: 1, minutes: 12, boss: 1 },
  10: { role: "mafia", bots: 3, mafias: 1, minutes: 12 },
  12: { role: "mafia", bots: 3, mafias: 1, minutes: 15, boss: 2 },
  14: { role: "citizen", bots: 6, mafias: 1, minutes: 12, boss: 3 },
  16: { role: "citizen", bots: 10, mafias: 2, minutes: 15, friends: 2 },
  18: { role: "citizen", bots: 5, mafias: 1, minutes: 12, boss: 4 },
  20: { role: "citizen", bots: 10, mafias: 2, minutes: 15, friends: 2, boss: 4 },
  // 속이는 쪽이 주인공인 이야기의 실전. 24편의 추적자는 다른 이야기의 주인공이다.
  22: { role: "mafia", bots: 3, mafias: 1, minutes: 12 },
  24: { role: "mafia", bots: 4, mafias: 1, minutes: 15, boss: 3 },
  // 시민 편에서 만나는 인물 보스
  26: { role: "citizen", bots: 5, mafias: 1, minutes: 12, friends: 2, boss: 4 },
  27: { role: "citizen", bots: 6, mafias: 1, minutes: 12, friends: 2, boss: 4 },
});
// 주인공이 쓰러졌을 때 친구가 일으켜 주는 횟수
const STORY_RAISES = 2;
// 스토리에서 함께 뛰는 친구의 말투. 주인공으로 고르지 않은 두 사람이 봇이 되어 들어온다.
const STORY_FRIEND_STYLE = Object.freeze({ bold: "bold", calm: "observer", kind: "helper" });
const BOT_MIN_VOTE_AGE_MS = 180_000;
const BOT_PROPOSAL_WINDOW_MS = 60_000;
// 한 번 제안한 사람이 다시 제안할 수 있을 때까지. 누가 암살당하면 모두 바로 다시 제안할 수 있다.
const PROPOSAL_REST_MS = 300_000;
// 모두에게 보이는 단서만으로 의심을 재는 눈
const PUBLIC_JUDGE = Object.freeze({ id: "public", nickname: "", role: "citizen", botPersonality: "skeptic", position: Object.freeze({ x: -9_999, y: -9_999 }) });
// 찬성을 못 얻은 제안 뒤에 봇이 쉬는 시간. 길면 헛된 제안 하나로 시민 봇의 투표가 막힌다.
const BOT_FAILED_PROPOSAL_WAIT_MS = 30_000;
const BOT_VOTE_BALLOT_DELAY_MIN_MS = 10_000;
const BOT_VOTE_BALLOT_DELAY_MAX_MS = 60_000;
const SOUP_REFILL_MS = 4_000;
// 기도하는 화면은 4초마다 알려 온다. 휴대폰 연결이 잠깐 늦어도 기도가 처음부터 다시 시작되지 않게 넉넉히 기다린다.
const PRAYER_SILENCE_MS = 11_000;
const WITNESS_REPORT_MIN_MS = 8_000;
const WITNESS_REPORT_MAX_MS = 18_000;
const ABANDONED_ROOM_MS = 120_000;
const AGITATOR_ZONE_MS = 300_000;
const AGITATOR_COOLDOWN_MS = 300_000;
// 스킬이 닿는 거리와 시작 자리 간격에 쓴다. 지도에 실시간으로 보이는 거리는 LOCATION_LIVE_RANGE다.
const NEARBY_RANGE = 500;
const LEFT_TASK_NOTICES = Object.freeze({
  "power.hack": "자리를 벗어나 전력 해킹이 취소되었습니다.",
  "power.repair": "자리를 벗어나 전력 복구가 취소되었습니다.",
  "water.shut": "자리를 벗어나 상수도 차단이 취소되었습니다.",
  "restroom.clean": "자리를 벗어나 혈흔 씻기가 취소되었습니다.",
});
const KILL_RANGE = 20;
const MOVED_FACILITY_GAP = 260;
// 버스는 1초에 50m 넘게 움직인다. 화면을 보고 누르는 사이에 지나가 버리지 않게, 방금 지나온 길까지 닿은 것으로 본다.
const KILL_TRAIL_MS = 3_000;
const KILL_CLICK_GRACE_MS = 1_500;
// 잠깐 끊긴 사람은 대기실 자리를 이만큼 남겨 둔다. 창을 닫은 사람은 더 짧게 기다렸다가 내보낸다(새로고침이면 그 안에 돌아온다).
const LOBBY_RECONNECT_MS = 45_000;
const HOST_RECONNECT_MS = 15_000;
const TAB_CLOSED_MS = 8_000;
const SOCKET_PING_MS = 15_000;
const SOCKET_BACKLOG_BYTES = 512 * 1024;
// 랭킹전: 기다린 사람끼리 묶고, 모자란 자리는 봇으로 채워 바로 시작한다.
const RANKED_PLAYERS = 12;
const RANKED_MINUTES = 30;
const RANKED_MAFIAS = 2;
const RANKED_WAIT_MS = 30_000;
// 만날 수 있는 점수 차이. 처음에는 좁고 기다릴수록 넓어지지만, 30초를 다 기다려도 150점 넘게 차이 나면 만나지 못한다.
const MATCH_GAP = 30;
// 실버 판부터는 랭킹전에 가끔 보스가 한 명 난입한다. 직업과 편은 다른 봇처럼 정해지고, 지능만 그 판의 봇보다 한 티어 높다.
const BOSS_CHANCE = 0.25;
const BOSS_LEAST_LEVEL = 1;
// 봇의 티어(브론즈 0 ~ 마스터 5)마다 스토리의 어느 보스가 나오는지
const BOSS_STAGES = Object.freeze([4, 8, 12, 14, 18, 20]);
const MATCH_GAP_PER_SECOND = 4;
// 준비 단계: 매칭 알림 → 네 방향이 돌아가며 직업 금지(10초씩) → 각자 직업과 시작 위치 고르기(40초)
const PREP_INTRO_MS = 5_000;
const PREP_BAN_MS = 10_000;
const PREP_PICK_MS = 40_000;
const PREP_SIDES = 4;
// 게임 중에 연결이 끊긴 채 이만큼 돌아오지 않으면 나간 것으로 본다.
const ABSENT_MS = 90_000;
// 게임 중에 나가면 깎이는 점수(랭킹전이 아닌 게임)
const LEAVE_POINTS = 20;
// 미션은 이 인원 이상으로 시작한 판에서만 센다. 봇 두 명을 두고 순식간에 끝내는 판은 세지 않는다.
const MISSION_LEAST_PLAYERS = 5;
const JOB_SKILL_ACTIONS = new Set(["job.use", "agitator.boost", "transit.pause", "impersonator.possess", "social.delete", "herb.collect", "coin.use"]);
// 우주정거장에서도 할 수 있는 일
const STATION_ACTIONS = new Set(["game.chat", "game.chat.pin", "vote.propose", "vote.approve", "vote.ballot", "vote.cancel", "vote.chat", "vote.finish", "subscriptions.set", "block", "gamemaster.play", "coin.use", "station.leave", "leave", "rejoin", "profile"]);
const JOBS = Object.freeze({
  civilian: "일반인",
  impersonator: "사칭",
  power_worker: "전력관리자",
  agitator: "선동가",
  social_admin: "SNS관리자",
  politician: "정치인",
  bus_union: "버스노조",
  racer: "레이서",
  influencer: "인플루언서",
  bomber: "봄버",
  doctor: "의사",
  ninja: "닌자",
  warden: "교도소장",
  herbalist: "약초 수집가",
  game_master: "게임 마스터",
  architect: "건축가",
  dimension_walker: "차원 이동자",
  dimension_exiler: "차원 유폐자",
  dimension_swapper: "차원 교환자",
  earth_transcender: "대지의 초월자",
  sky_transcender: "천공의 초월자",
  clown: "광대",
  martial_artist: "무술가",
  sniper: "저격수",
  watcher: "감시자",
  illusionist: "환술사",
  usermon_master: "유저몬 마스터",
  stage_fighter: "공연무술 달인",
  pirate: "해적",
  trader: "무역 사장",
  astronaut: "우주인",
  streamer: "스트리머",
});
// 직업 능력(job.use)을 다시 쓸 때까지 걸리는 시간과, 한 게임에 쓸 수 있는 횟수.
const JOB_COOLDOWN_MS = Object.freeze({
  influencer: 360_000, bomber: 240_000, warden: 420_000, dimension_walker: 360_000, dimension_exiler: 540_000, dimension_swapper: 180_000,
  earth_transcender: 900_000, sky_transcender: 900_000, clown: 420_000, watcher: 480_000, illusionist: 360_000,
  pirate: 60_000, trader: 120_000, streamer: 420_000,
});
const JOB_USES = Object.freeze({ doctor: 1, ninja: 1, game_master: 1, architect: 2, martial_artist: 1, sniper: 1, astronaut: 1 });
const CROWD_SIZE = 2_000;
const BOMB_FUSE_MS = 18_000;
const BOMB_KILL_CHANCE = 0.5;
const NINJA_HIDE_MS = 25_000;
const JAIL_MS = 120_000;
const HERB_RANGE = 2_000;
const HERB_LIMIT = 5;
const HERB_BLOOD_BONUS = 5;
const GROUND_SEAL_MS = 90_000;
const BUILDINGS_OFF_MS = 90_000;
const TILE_SHUFFLE_MS = 60_000;
const MARTIAL_RANGE = 250;
// 유저몬 마스터: 가까운 사람을 모으고, 모은 사람을 곁으로 부른다. 두 가지를 다시 쓸 때까지 걸리는 시간이 따로 돈다.
const COLLECT_WAIT_MS = 90_000;
const SUMMON_WAIT_MS = 240_000;
const COLLECT_RANGE = 500;
// 공연무술 달인: 비급이 하나씩 나타난다. 그 자리에 가면 얻고, 원할 때 쓴다.
const MOVE_WAIT_MS = 360_000;
const MOVE_SPAWN_RANGE = 2_000;
const MOVE_LIMIT = 5;
const FLASH_RANGE = 1_500;
const KICK_RANGE = 500;
const STOMP_RANGE = 1_000;
const STOMP_SEAL_MS = 30_000;
// 골드. 해적이 있는 판에는 모두에게 보이는 골드 4개가, 무역 사장에게는 본인만 보이는 골드 12개가 떨어진다. 골드 자리에 가면 코인이 된다.
// 코인 1개는 정비소·식당·교회 가운데 한 곳의 성장을 5번 한 것과 같다.
const GOLD_GAP = 1_000;
const PIRATE_GOLD = 4;
const PIRATE_GOLD_REFILL_MS = 180_000;
const TRADER_GOLD = 12;
const PLUNDER_RANGE = 250;
const COIN_GROWTH = 5;
// 우주인: 한 게임에 한 번, 지도 밖 우주정거장에서 최대 3분 쉰다.
const STATION_MS = 180_000;
// 스트리머: 2분 동안 내 위치와 내 주위 250m에서 보이는 핀을 모두에게 보여 준다.
const BROADCAST_MS = 120_000;
const MOVES = Object.freeze({ flash: "산셴부", kick: "랑쓰티치오", stomp: "룽둥쾅" });
const TIC_TAC_TOE_TURN_MS = 35_000;
const TIC_TAC_TOE_RESULT_MS = 12_000;
const UNIQUE_JOB_IDS = new Set(Object.keys(JOBS).filter((jobId) => jobId !== "civilian"));
const BANNABLE_JOB_IDS = new Set(Object.keys(JOBS).filter((jobId) => jobId !== "civilian"));
const GANGNAM_LEGAL_DONGS = Object.freeze(["신사동", "논현동", "압구정동", "청담동", "삼성동", "역삼동", "대치동", "도곡동", "개포동", "일원동", "수서동", "세곡동", "자곡동", "율현동"]);
const GANGNAM_DONG_GRID = Object.freeze([
  [0,0,0,2,2,3,3,3,3,3,3,3], [0,1,1,2,2,3,3,3,3,3,3,3],
  [1,1,1,5,5,4,4,4,3,3,3,3], [1,1,5,5,5,4,4,4,4,3,3,3],
  [1,5,5,5,6,6,4,4,4,3,3,3], [5,5,5,6,6,6,6,4,4,4,3,3],
  [5,5,7,7,6,6,6,6,4,4,4,4], [7,7,7,7,8,8,6,6,9,9,4,4],
  [7,7,7,8,8,8,8,9,9,10,10,4], [7,8,8,8,8,8,9,9,10,10,10,11],
  [8,8,8,8,8,9,9,10,10,11,12,13], [8,8,8,8,9,9,10,10,11,11,12,13],
]);

function makeId(prefix) { return `${prefix}_${crypto.randomBytes(9).toString("base64url")}`; }
function cleanText(value, max) { return typeof value === "string" ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : ""; }
function maxMafiaCount(playerCount) { return Math.max(1, Math.min(5, Math.floor(playerCount / 5))); }
function randomOf(values) { return values[Math.floor(Math.random() * values.length)]; }
function randomInt(minimum, maximum) { return crypto.randomInt(minimum, maximum + 1); }
function transitInterval(player) {
  const base = (player?.jobId === "racer" ? RACER_TRANSIT_STEP_MS : TRANSIT_STEP_MS) - (player?.role === "mafia" ? MAFIA_TRANSIT_BONUS_MS : 0);
  return Math.max(1_000, base - Math.max(0, Number(player?.tireChanges || 0)) * 200);
}
function nextTransitMoveAt(game, player, now = Date.now()) {
  const interval = transitInterval(player);
  return Math.max(now + interval, Number(game.transitPausedUntil || 0) + interval);
}
function distanceBetween(first, second) { return Math.hypot(Number(first?.x) - Number(second?.x), Number(first?.y) - Number(second?.y)); }
function locationSnapshotBaseIntervalMs(players, player) {
  const nearestDistance = (players || []).reduce((nearest, other) => {
    if (other === player || !other.alive) return nearest;
    return Math.min(nearest, distanceBetween(player.position, other.position));
  }, Infinity);
  const maxDistance = Math.hypot(WORLD_SIZE, WORLD_SIZE);
  const startDistance = LOCATION_LIVE_RANGE + 1;
  const progress = Number.isFinite(nearestDistance)
    ? Math.max(0, Math.min(1, (nearestDistance - startDistance) / (maxDistance - startDistance)))
    : 1;
  return Math.round(LOCATION_MIN_SAMPLE_INTERVAL_MS
    + (LOCATION_MAX_SAMPLE_INTERVAL_MS - LOCATION_MIN_SAMPLE_INTERVAL_MS) * progress);
}
function locationSnapshotIntervalMs(players, player) {
  const baseInterval = locationSnapshotBaseIntervalMs(players, player);
  const savedInterval = Number(player?.locationSampleIntervalMs || LOCATION_SAMPLE_INTERVAL_MS);
  const churchReduction = Math.max(0, LOCATION_SAMPLE_INTERVAL_MS - savedInterval);
  return Math.max(LOCATION_MIN_SAMPLE_INTERVAL_MS, baseInterval - churchReduction);
}
function expectedSquaredVisionRadius(minimum, maximum) {
  let total = 0;
  for (let radius = minimum; radius <= maximum; radius += 1) total += radius * radius;
  return total / (maximum - minimum + 1);
}
function randomWorldPoint(used = new Set()) {
  for (let attempt = 0; attempt < 5000; attempt += 1) {
    const x = randomInt(0, WORLD_SIZE);
    const y = randomInt(0, WORLD_SIZE);
    const key = `${x},${y}`;
    if (used.has(key)) continue;
    used.add(key);
    return { x, y };
  }
  throw new Error("가상 좌표를 배정하지 못했습니다.");
}
// 시작하자마자 마피아 접근 알림이 뜨면 가까이 있던 사람이 바로 의심받는다. 그래서 모두를 서로 500m보다 멀리 떨어뜨려 세운다.
function spreadStartPoints(count, used = new Set()) {
  for (const gap of [1_000, 850, 700, 600, NEARBY_RANGE + 20]) {
    const points = [];
    for (let attempt = 0; attempt < 3_000 && points.length < count; attempt += 1) {
      const point = randomWorldPoint();
      if (points.every((other) => distanceBetween(other, point) >= gap)) points.push(point);
    }
    if (points.length < count) continue;
    for (const point of points) used.add(`${point.x},${point.y}`);
    return points;
  }
  return Array.from({ length: count }, () => randomWorldPoint(used));
}
// 점과 선분 사이의 거리
function gapToSegment(point, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const ratio = length ? Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / length)) : 0;
  return Math.hypot(point.x - from.x - dx * ratio, point.y - from.y - dy * ratio);
}
function rememberTrail(player, now) {
  const trail = player.trail ||= [];
  trail.push({ at: now, x: player.position.x, y: player.position.y });
  while (trail.length > 2 && now - trail[1].at > KILL_TRAIL_MS + KILL_CLICK_GRACE_MS) trail.shift();
}
// 암살할 수 있는 거리인지 잰다. 버스를 탄 사람은 방금 지나온 길로 재고, 마피아가 버스를 탔으면 서로 스쳐 간 순간도 센다.
function killGap(mafia, target, now = Date.now(), windowMs = KILL_TRAIL_MS) {
  let gap = distanceBetween(mafia.position, target.position);
  const recent = (player) => (player.trail || []).filter((spot) => now - spot.at <= windowMs);
  const path = recent(target);
  for (let index = 1; index < path.length; index += 1) gap = Math.min(gap, gapToSegment(mafia.position, path[index - 1], path[index]));
  const own = new Map(recent(mafia).map((spot) => [spot.at, spot]));
  for (let index = 1; index < path.length; index += 1) {
    const before = own.get(path[index - 1].at);
    const after = own.get(path[index].at);
    if (!before || !after) continue;
    const between = (first, second) => ({ x: first.x - second.x, y: first.y - second.y });
    gap = Math.min(gap, gapToSegment({ x: 0, y: 0 }, between(before, path[index - 1]), between(after, path[index])));
  }
  return gap;
}
function hash32(text) {
  let value = 2166136261;
  for (const character of String(text)) value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  return value >>> 0;
}
function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 0x1_0000_0000;
  };
}
function worldRegion(point) {
  return {
    x: Math.max(0, Math.min(11, Math.floor(Number(point?.x || 0) / 500))),
    y: Math.max(0, Math.min(11, Math.floor(Number(point?.y || 0) / 500))),
  };
}
// region은 지도 칸 번호(0~11)이고 point는 m 단위 좌표다.
function pointInRegion(point, region) {
  const cell = worldRegion(point);
  return cell.x === region.x && cell.y === region.y;
}
function pointInCells(point, cells) {
  const cell = worldRegion(point);
  return (cells || []).some((region) => region.x === cell.x && region.y === cell.y);
}
function cellCenter(cell) { return { x: cell.x * 500 + 250, y: cell.y * 500 + 250 }; }
const FIXED_FACILITIES = Object.freeze({ power: { id: "power", name: "전력 관리소", x: 1350, y: 1650 }, water: { id: "water", name: "상수도 관리소", x: 4650, y: 4350 } });
function makeCivicPlaces(used) {
  return Object.fromEntries([["garage", "정비소"], ["restaurant", "식당"], ["church", "교회"]].map(([id, name]) => [id, { id, name, ...randomWorldPoint(used) }]));
}
function clampToWorld(point) {
  return { x: Math.max(0, Math.min(WORLD_SIZE, point.x)), y: Math.max(0, Math.min(WORLD_SIZE, point.y)) };
}
// 갇혔거나 봉쇄된 칸에 있으면 언제까지 못 움직이는지 돌려준다. 자유로우면 0이다.
function frozenUntil(game, player, now = Date.now()) {
  const jailed = Number(player?.jailedUntil || 0);
  const seal = game?.groundSeal;
  const sealed = seal && seal.until > now && seal.ownerId !== player?.id && pointInCells(player?.position, seal.cells) ? seal.until : 0;
  const until = Math.max(jailed, sealed, Number(player?.stationUntil || 0));
  return until > now ? until : 0;
}
// 우주정거장에 있는 사람은 지도에 없다. 아무도 볼 수도, 건드릴 수도 없고, 본인도 채팅과 투표만 할 수 있다.
function inStation(player, now = Date.now()) { return Number(player?.stationUntil || 0) > now; }
// 스트리머가 방송하는 동안에는 모두가 스트리머와 그 주위를 실시간으로 본다. 정전이면 방송도 안 보인다.
// 이 사람의 실시간 범위 안에 있는 다른 사람들. 숨은 사람과 갇힌 사람은 세지 않는다.
function peopleAround(game, player, now = Date.now()) {
  return game.players.filter((other) => other.alive && other.id !== player.id && !isHidden(other, now) && !isJailed(other, now) && distanceBetween(player.position, other.position) <= LOCATION_LIVE_RANGE);
}
function isGathered(game, player, now = Date.now()) { return player.alive && peopleAround(game, player, now).length >= GATHER_SIZE - 1; }
function isBroadcasting(player, now = Date.now()) { return Boolean(player?.alive) && Number(player.broadcastUntil || 0) > now && !isHidden(player, now); }
function isJailed(player, now = Date.now()) { return Number(player?.jailedUntil || 0) > now; }
// 닌자가 숨은 동안에는 지도·접근 표시·알림 어디에도 나오지 않는다. 갇힌 사람은 모두에게 보이므로 숨을 수 없다.
function isHidden(player, now = Date.now()) { return Number(player?.hiddenUntil || 0) > now && !isJailed(player, now); }
// 감시자가 고른 칸. 시민이 고르면 그 칸에 있는 사람이 모두에게 실시간으로 보이고, 마피아가 고르면(hides) 마피아가 아닌 사람에게 보이지 않는다.
function isWatched(game, player, now = Date.now()) { return pointInCells(player.position, (game?.watchedCells || []).filter((cell) => !cell.hides)) && !isHidden(player, now); }
function isCloaked(game, player, now = Date.now()) { return Boolean(player?.alive) && !isJailed(player, now) && pointInCells(player.position, (game?.watchedCells || []).filter((cell) => cell.hides)); }
function buildingsOff(game, now = Date.now()) { return Number(game?.buildingsOffUntil || 0) > now; }
// 1㎡에 행인이 몇 명인지. 인플루언서가 불러 모은 칸은 그만큼 많다.
function bystanderDensity(game, point) {
  const crowd = (game.crowds || []).find((item) => pointInRegion(point, item));
  return game.bystanderCount / (WORLD_SIZE * WORLD_SIZE) + (crowd?.count || 0) / (500 * 500);
}
// 자리만 옮긴다. 타고 있던 버스에서는 내리고, 지나온 길로 잇지 않는다.
function relocate(player, point, now) {
  player.position = clampToWorld(point);
  player.trail = [];
  player.lastMovedAt = now;
  player.transit = null;
}
// 환술사의 가짜 자리. 위치 기록에 남는 때부터 다음 기록까지, 이름으로 위치를 보는 사람에게는 그 자리로 보인다.
// 진짜 자리나 가짜 자리에 500m까지 다가온 사람은 속지 않는다. 갇힌 사람은 모두에게 보이므로 속일 수 없다.
function seenPosition(viewer, player, now = Date.now()) {
  const fake = player?.illusion?.shown ? player.illusion : null;
  if (!fake || !player.alive || viewer === player || isJailed(player, now)) return player.position;
  return [player.position, fake].every((spot) => distanceBetween(viewer.position, spot) > NEARBY_RANGE) ? { x: fake.x, y: fake.y } : player.position;
}
// 스킬로 남의 위치를 알게 되면 알게 된 사람의 지도에만 남긴다. 그 뒤에 새 기록이 나오면 새 기록이 보인다.
function sight(viewer, target, now) { (viewer.sightings ||= new Map()).set(target.id, { at: now, position: { ...target.position } }); }
function lastKnown(viewer, player) {
  const record = player.positionHistory?.[player.positionHistory.length - 1] || null, seen = viewer?.sightings?.get(player.id);
  return seen && seen.at >= Number(record?.at || 0) ? seen : record;
}
function activeAgitatorZones(game, now = Date.now()) {
  const zones = Array.isArray(game?.agitatorZones) ? game.agitatorZones : game?.agitatorZone ? [game.agitatorZone] : [];
  return zones.filter((zone) => Number(zone?.activeUntil || 0) > now);
}
// 행인의 시야(m). 시민 선동가는 최솟값을 10m 올리고, 마피아 선동가는 최댓값을 10m 줄인다. 정전이면 모두 5m다.
function bystanderSight(game, point, now) {
  if (game.powerActiveUntil > now) return [5, 5];
  const zone = activeAgitatorZones(game, now).find((region) => pointInRegion(point, region));
  if (!zone) return [10, 30];
  return zone.effect === "dim" ? [10, 20] : [20, 30];
}
// 다른 선동가가 고른 칸은 남겨 두고, 겹치는 칸은 나중에 쓴 쪽을 따른다.
function agitatorZonesFor(game, actor, regions, now) {
  const effect = actor.role === "mafia" ? "dim" : "boost";
  const zones = regions.map((region) => ({ x: region.x, y: region.y, ownerId: actor.id, effect, activeUntil: now + AGITATOR_ZONE_MS }));
  const others = activeAgitatorZones(game, now).filter((zone) => zone.ownerId !== actor.id && !zones.some((own) => own.x === zone.x && own.y === zone.y));
  return [...zones, ...others];
}
function poissonSample(lambda) {
  if (!(lambda > 0)) return 0;
  const limit = Math.exp(-Math.min(lambda, 30));
  let product = 1;
  let count = 0;
  do { count += 1; product *= Math.random(); } while (product > limit && count < 40);
  return count - 1;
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

function createOnlineMultiplayer({ secureCookies = false, getClientIp = () => "unknown", getGoogleSubject = () => null, accounts = null, progress = null, ai = null, reports = null, recordAudit = () => {}, testHooks = null } = {}) {
  const sessions = new Map();
  const rooms = new Map();
  const sockets = new Map();
  const scores = new Map();
  const scoreProfiles = new Map();
  const rateWindows = new Map();
  const sessionRateWindows = new Map();
  const matchQueue = new Map();
  let lastRoomsKey = "";
  let closing = false; // 새 버전으로 바꾸려고 곧 꺼진다
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: {
    threshold: 2048, concurrencyLimit: 4, serverNoContextTakeover: true, clientNoContextTakeover: true, zlibDeflateOptions: { level: 3, memLevel: 7 },
  } });

  function rankingIdentity(session) {
    if (session?.googleSubject) {
      return accountId(session.googleSubject);
    }
    return session.playerId;
  }
  // 구글 계정의 점수와 테두리는 계정 저장소에, 게스트 점수는 서버가 켜져 있는 동안만 여기에 둔다.
  const isSavedAccount = (id) => Boolean(accounts) && String(id).startsWith("google_");
  function scoreOf(id) { return isSavedAccount(id) ? accounts.points(id) : scores.get(id) || 0; }
  function addScore(id, nickname, points, key) {
    if (isSavedAccount(id)) accounts.addPoints(id, nickname, points, key);
    else scores.set(id, Math.max(0, scoreOf(id) + points));
  }
  function frameOf(player) { return player && !player.isBot && isSavedAccount(player.rankingKey) ? accounts.frame(player.rankingKey) : null; }

  // 산 스킨으로 바꾼 모습. 프로필 테두리처럼 누구에게나 보인다.
  function lookOf(player) { return player && !player.isBot && progress && isSavedAccount(player.rankingKey) ? progress.look(player.rankingKey) : null; }

  function refreshRankingIdentity(session, req) {
    // 로그아웃했거나 다른 계정으로 바꿨으면 그대로 따라간다.
    session.googleSubject = getGoogleSubject(req) || null;
    return followAccount(session);
  }
  function followAccount(session) {
    const previousKey = session.rankingKey || session.playerId;
    const nextKey = rankingIdentity(session);
    if (previousKey !== nextKey && !previousKey.startsWith("google_")) {
      const guestScore = scores.get(previousKey) || 0;
      if (guestScore) addScore(nextKey, session.nickname, guestScore, makeId("guest"));
      scores.delete(previousKey);
      scoreProfiles.delete(previousKey);
      progress?.moveGuest(previousKey, nextKey);
    }
    session.rankingKey = nextKey;
    progress?.rename(nextKey, session.nickname);
    if (isSavedAccount(nextKey)) accounts.load(nextKey).catch(() => {});
    else if (!scores.has(nextKey)) scores.set(nextKey, 0);
    scoreProfiles.set(nextKey, { nickname: session.nickname, avatarUrl: session.avatarUrl || null });
    return nextKey;
  }

  // 구글 로그아웃. 하던 게임의 기록은 그 계정에 남고, 그다음부터는 게스트다.
  function signOut(req) {
    const session = sessions.get(parseCookies(req)[SESSION_COOKIE] || "");
    if (!session?.googleSubject) return;
    Object.assign(session, { googleSubject: null, avatarUrl: null });
    followAccount(session);
  }

  function activeSession(req) {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (!/^[a-f\d]{64}$/.test(token || "")) return null;
    const session = sessions.get(token);
    if (!session || session.expiresAt <= Date.now()) { sessions.delete(token); return null; }
    session.expiresAt = Date.now() + SESSION_LIFETIME;
    refreshRankingIdentity(session, req);
    return session;
  }

  async function handleHttp(req, res, url) {
    if (req.method !== "POST" || !["/api/play/session", "/api/play/leave"].includes(url.pathname)) return false;
    if (!sameOrigin(req)) { sendJson(res, 403, { error: "요청 출처를 확인할 수 없습니다." }); return true; }
    if (url.pathname === "/api/play/leave") {
      // 창을 닫을 때 브라우저가 보낸다. 새로고침도 같은 신호를 보내므로 잠깐 기다렸다가 내보낸다(tickRoom).
      req.resume();
      const session = activeSession(req);
      const member = session && currentRoom(session.playerId)?.members.get(session.playerId);
      if (member) member.leavingAt = Date.now() + TAB_CLOSED_MS;
      sendJson(res, 200, { ok: true });
      return true;
    }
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
        session = { playerId: `p_${crypto.randomBytes(12).toString("hex")}`, nickname, avatarUrl: picture, expiresAt: Date.now() + SESSION_LIFETIME };
        sessions.set(token, session);
      } else {
        session.nickname = nickname;
        session.avatarUrl = picture;
        session.expiresAt = Date.now() + SESSION_LIFETIME;
      }
      refreshRankingIdentity(session, req);
      const secure = secureCookies || req.socket.encrypted || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
      res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_LIFETIME / 1000)}${secure ? "; Secure" : ""}`);
      sendJson(res, 200, { player: { id: session.playerId, rankingId: session.rankingKey || session.playerId, nickname: session.nickname, avatarUrl: session.avatarUrl } });
    } catch (error) {
      sendJson(res, error.status || 500, { error: error.status ? error.message : "플레이어 세션을 만들 수 없습니다." });
    }
    return true;
  }

  function roomPlayers(room) { return [...room.members.values()]; }
  // 나간 사람의 자리를 봇이 이어받으면 아이디는 남지만, 그 사람은 이제 그 방에 없다.
  function currentRoom(playerId) { return [...rooms.values()].find((room) => room.members.has(playerId) && !room.members.get(playerId).isBot) || null; }
  function publicRooms() {
    return [...rooms.values()].filter((room) => !room.ranked && !room.story && (!room.game || room.game.ended)).map((room) => ({
      id: room.id, name: room.name, hostId: room.hostId, secret: Boolean(room.secret),
      mafiaCount: room.mafiaCount,
      host: room.members.get(room.hostId)?.nickname || "참가자",
      memberCount: room.members.size,
      capacity: room.maxPlayers || MAX_PLAYERS,
    })).sort((a, b) => a.id.localeCompare(b.id));
  }
  function publicRanking() {
    const profiles = new Map((accounts?.leaders() || []).map((leader) => [leader.id, leader]));
    for (const [id, profile] of scoreProfiles) profiles.set(id, profile);
    return [...profiles.entries()]
      .map(([id, profile]) => ({ id, nickname: profile.nickname || "게스트", avatarUrl: profile.avatarUrl || null, score: scoreOf(id), frame: frameOf({ rankingKey: id }), look: lookOf({ rankingKey: id }) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname, "ko"))
      .slice(0, 5);
  }
  function rankingFor(session) {
    const selfKey = session.rankingKey || rankingIdentity(session);
    return publicRanking().map((item) => ({ ...item, isSelf: item.id === selfKey }));
  }
  function send(socket, value) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(toWire(value)), () => {});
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
    const key = JSON.stringify(message.rooms);
    if (key === lastRoomsKey) return;
    lastRoomsKey = key;
    for (const socket of sockets.values()) send(socket, message);
  }
  function broadcastRanking() {
    const ranking = publicRanking();
    for (const socket of sockets.values()) {
      const selfKey = socket.session.rankingKey || rankingIdentity(socket.session);
      send(socket, { type: "ranking", ranking: ranking.map((item) => ({ ...item, isSelf: item.id === selfKey })) });
    }
  }

  /* ---------- 진행 기록(티어, 미션, 얻은 직업) ---------- */

  const progressKey = (session) => session.rankingKey || session.playerId;
  function sendRanks(socket) {
    if (!progress) return;
    const ranks = progress.ranking(10).map((row) => ({ ...row, nickname: scoreProfiles.get(row.id)?.nickname || row.nickname, frame: frameOf({ rankingKey: row.id }), look: lookOf({ rankingKey: row.id }), isSelf: row.id === progressKey(socket.session) }));
    send(socket, { type: "ranks", ranks });
  }
  // 저장된 기록을 불러오기 전에는 보내지 않는다. 빈 기록을 먼저 보내면 화면이 이미 얻은 직업을 방금 얻은 것으로 안다.
  function sendProgress(socket) {
    const owner = progressKey(socket.session);
    if (progress?.isLoaded(owner)) send(socket, { type: "progress", progress: { ...progress.view(owner), owner } });
  }
  function loadProgress(socket) {
    progress?.load(progressKey(socket.session)).catch(() => {
      setTimeout(() => { if (sockets.get(socket.session.playerId) === socket) loadProgress(socket); }, 15_000).unref();
    });
  }
  // 게임 중에는 자주 바뀌므로 모아서 보낸다. null은 전체 순위가 바뀌었다는 뜻이다.
  const progressChanged = new Set();
  let progressTimer = null;
  progress?.onChange((id) => {
    progressChanged.add(id);
    progressTimer ||= setTimeout(() => {
      progressTimer = null;
      for (const socket of sockets.values()) {
        if (progressChanged.has(progressKey(socket.session))) sendProgress(socket);
        if (progressChanged.has(null)) sendRanks(socket);
      }
      // 스킨을 바꾼 사람이 있는 방은 다시 그린다.
      for (const room of rooms.values()) {
        const looks = JSON.stringify(roomPlayers(room).map(lookOf));
        if (room.shownLooks !== undefined && room.shownLooks !== looks) broadcastRoom(room);
        room.shownLooks = looks;
      }
      progressChanged.clear();
    }, 300);
    progressTimer.unref?.();
  });
  // 미션에 쓰는 횟수를 센다.
  function tally(game, player, event, amount = 1) {
    noteDeed(game, player, event);
    if (progress && game?.counted && player && !player.isBot) progress.count(player.rankingKey || player.id, event, amount);
  }
  // AI가 지휘하는 판에서만 누가 언제 무엇을 했는지 세어 둔다. 판이 끝나면 AI가 이긴 쪽의 기록만 남긴다.
  function noteDeed(game, player, event) {
    if (!game?.commander || !player) return;
    if (!game.deeds.has(player.id)) game.deeds.set(player.id, {});
    const now = Date.now(), deed = game.deeds.get(player.id)[event] ||= { count: 0, first: now, last: now };
    deed.count += 1;
    deed.last = now;
  }
  async function handleProgress(socket, input) {
    const key = progressKey(socket.session);
    await progress.load(key).catch(() => {});
    if (input.type === "progress.get") { sendProgress(socket); sendRanks(socket); return; }
    if (input.type === "mission.claim") { send(socket, { type: "reward", stars: progress.claimMission(key, input.slot, input.id) }); return; }
    if (input.type === "pass.claim") { send(socket, { type: "reward", item: progress.claimLevel(key, input.level) }); return; }
    if (input.type === "skin.use") { progress.useSkin(key, String(input.skin || "")); return; }
    if (input.type === "job.open") {
      const jobId = String(input.jobId || "");
      progress.openJob(key, jobId);
      send(socket, { type: "reward", jobId });
    }
  }

  /* ---------- 랭킹전 ---------- */

  // 새로 시작하는 것만 막는다. 이미 하던 게임은 그대로 이어진다.
  function requireOpen(session) {
    if (closing) actionError("곧 서버가 다시 켜집니다. 잠시 뒤에 시작해 주세요.");
    reports?.check(session, "play");
  }
  function joinQueue(socket) {
    const session = socket.session;
    requireOpen(session);
    if (!progress) actionError("랭킹전을 준비하는 중입니다.");
    if (!progressKey(session).startsWith("google_")) actionError("랭킹전은 Google 계정을 연결해야 할 수 있습니다.");
    if (currentRoom(session.playerId)) actionError("먼저 참가 중인 방에서 나가 주세요.");
    if (rooms.size >= 500) actionError("현재 열 수 있는 방이 가득 찼습니다.");
    if (!matchQueue.has(session.playerId)) matchQueue.set(session.playerId, { session, at: Date.now() });
    progress.load(progressKey(session)).catch(() => {});
    sendQueue(Date.now());
  }
  // 점수가 가까운 순서로 세워 두고, 가까운 사람부터 묶는다. 묶인 사람끼리는 모두 서로 만날 수 있는 차이여야 한다.
  function queueLine() {
    for (const entry of matchQueue.values()) entry.mmr = progress.mmr(progressKey(entry.session));
    return [...matchQueue.values()].sort((first, second) => first.mmr - second.mmr || first.at - second.at);
  }
  function canMeet(first, second, now) {
    const waited = Math.min(RANKED_WAIT_MS, now - first.at, now - second.at) / 1000;
    return Math.abs(first.mmr - second.mmr) <= MATCH_GAP + MATCH_GAP_PER_SECOND * waited;
  }
  function matchGroup(line, entry, now) {
    const place = line.indexOf(entry), group = [entry];
    const others = line.slice(Math.max(0, place - RANKED_PLAYERS * 2), place + RANKED_PLAYERS * 2 + 1).filter((other) => other !== entry)
      .sort((first, second) => Math.abs(first.mmr - entry.mmr) - Math.abs(second.mmr - entry.mmr) || first.at - second.at);
    for (const other of others) if (group.length < RANKED_PLAYERS && group.every((member) => canMeet(member, other, now))) group.push(other);
    return group;
  }
  function sendQueue(now, line = queueLine()) {
    for (const entry of line) {
      const socket = sockets.get(entry.session.playerId);
      if (socket) send(socket, { type: "match", waiting: true, count: matchGroup(line, entry, now).length, players: RANKED_PLAYERS, seconds: Math.max(0, Math.ceil((entry.at + RANKED_WAIT_MS - now) / 1000)) });
    }
  }
  function queueTick(now) {
    for (const playerId of matchQueue.keys()) if (!sockets.has(playerId) || currentRoom(playerId)) matchQueue.delete(playerId);
    let line = queueLine();
    // 오래 기다린 사람부터 본다. 12명이 모였거나 30초가 지났으면 지금 만날 수 있는 사람끼리 시작한다.
    for (const entry of [...line].sort((first, second) => first.at - second.at)) {
      if (!line.includes(entry)) continue;
      const group = matchGroup(line, entry, now);
      if (group.length < RANKED_PLAYERS && now - entry.at < RANKED_WAIT_MS) continue;
      for (const member of group) matchQueue.delete(member.session.playerId);
      line = line.filter((other) => !group.includes(other));
      openRankedRoom(group.map((member) => member.session), now);
    }
    if (line.length) sendQueue(now, line);
  }
  function openRankedRoom(players, now) {
    let id;
    do { id = `R-${crypto.randomInt(1000, 10_000)}`; } while (rooms.has(id));
    // AUTO 모드는 가장 낮은 티어만 쓸 수 있다.
    const members = new Map(shuffle(players).map((session) => {
      const autoAllowed = tierOf(progress.mmr(progressKey(session))) === TIERS[0];
      return [session.playerId, { ...makeMember(session), autoAllowed, ...(autoAllowed ? {} : { controlMode: "manual" }) }];
    }));
    const room = {
      id, name: "랭킹전", ranked: true, durationMinutes: RANKED_MINUTES, mafiaCount: RANKED_MAFIAS, maxPlayers: RANKED_PLAYERS, bannedJobs: new Set(), randomJobs: false,
      hostId: "", members, bannedPlayerIds: new Set(), voiceEnabled: new Set(), secret: false, passwordFailures: new Map(), chat: [], game: null, createdAt: now,
    };
    rooms.set(id, room);
    for (const member of members.values()) member.nickname = nameIn(room, member.nickname, member.id);
    const average = players.reduce((sum, session) => sum + progress.mmr(progressKey(session)), 0) / players.length;
    room.botLevel = TIERS.indexOf(tierOf(average));
    while (room.members.size < RANKED_PLAYERS) seatBot(room, true);
    openPrep(room, [...room.members.keys()], now);
    for (const session of players) appendAudit(session, "room.join", id);
    broadcastRoom(room);
  }
  function openPrep(room, seats, now) {
    // 마스터 봇은 배운 대로, 바로 아래 티어의 봇은 마스터 판의 기록대로 준비한다. 그 아래는 아무거나 고른다.
    const below = TIERS.length - 1 - room.botLevel;
    room.planner = (below <= 0 ? ai?.plan?.() : below === 1 ? ai?.recall?.() : null) || null;
    room.prep = { step: "intro", turn: 0, endsAt: now + PREP_INTRO_MS, stepAt: now, seats: shuffle(seats), places: makeCivicPlaces(new Set()), log: [] };
  }
  // 자리 순서대로 세 명씩 위, 오른쪽, 아래, 왼쪽에 앉는다.
  function prepSide(prep, playerId) { return Math.floor(prep.seats.indexOf(playerId) / (RANKED_PLAYERS / PREP_SIDES)); }
  const openBans = (room) => [...BANNABLE_JOB_IDS].filter((jobId) => !room.bannedJobs.has(jobId));
  // 일반인 말고는 한 직업을 한 명만 할 수 있다. 다른 사람이 이미 고른 직업
  const takenJobs = (room, memberId) => [...new Set(roomPlayers(room).filter((other) => other.id !== memberId && UNIQUE_JOB_IDS.has(other.jobId)).map((other) => other.jobId))];
  // 준비 시간에 고를 수 있는 직업. 사람은 얻은 직업만 고를 수 있다.
  const openPicks = (room, member) => ["civilian", "random", ...openBans(room).filter((jobId) => !takenJobs(room, member.id).includes(jobId)).filter((jobId) => member.isBot || !progress || progress.hasJob(member.rankingKey || member.id, jobId))];
  // 봇도 사람처럼 직업, 시작 위치, 준비 완료를 차례로 한다. 고른 것은 사람과 마찬가지로 남에게 보이지 않는다.
  const BOT_PREP_STEPS = ["job", "start", "ready"];
  function notePrep(room, member, kind, now) { (member.prepSeconds ||= {})[kind] = (now - room.prep.stepAt) / 1000; }
  function botPrepare(room, bot, now, hurry = false) {
    bot.prepStep ||= 0;
    bot.prepNextAt ||= now + room.planner.wait("job");
    while (bot.prepStep < BOT_PREP_STEPS.length && (hurry || now >= bot.prepNextAt)) {
      const kind = BOT_PREP_STEPS[bot.prepStep];
      if (kind === "job") {
        const choice = room.planner.choose("job", openPicks(room, bot));
        Object.assign(bot, { jobId: choice === "random" ? "civilian" : choice, randomJob: choice === "random" });
      } else if (kind === "start") bot.start = room.planner.start(PREP_PLACES);
      else bot.ready = true;
      notePrep(room, bot, kind, now);
      bot.prepStep += 1;
      if (bot.prepStep < BOT_PREP_STEPS.length) bot.prepNextAt = now + room.planner.wait(BOT_PREP_STEPS[bot.prepStep]);
    }
  }
  // 정비소, 식당, 교회의 자리는 게임이 시작된 뒤에 알 수 있다. 사람에게도 봇에게도 알리지 않는다.
  const PREP_PLACES = FIXED_FACILITIES;
  // 준비 시간에 모두가 한 일. AI가 판이 끝난 뒤에 보고 배운다.
  function prepLogOf(room, members, startPoints) {
    const places = structuredClone(PREP_PLACES);
    return [...room.prep.log, ...members.flatMap((member, index) => {
      const own = { id: member.id, human: !member.isBot }, seconds = member.prepSeconds || {};
      return [
        { ...own, kind: "job", choice: member.randomJob ? "random" : member.jobId, options: openPicks(room, member), chosen: seconds.job !== undefined, seconds: seconds.job },
        { ...own, kind: "start", point: { ...startPoints[index] }, places, chosen: Boolean(member.start), seconds: seconds.start },
        { ...own, kind: "ready", chosen: seconds.ready !== undefined, seconds: seconds.ready },
      ];
    })];
  }
  function banJob(room, member, jobId, now) {
    const prep = room.prep;
    if (prep?.step !== "ban" || prepSide(prep, member.id) !== prep.turn) actionError("지금은 금지할 차례가 아닙니다.");
    if (member.ban !== undefined) actionError("이미 골랐습니다.");
    if (jobId && !BANNABLE_JOB_IDS.has(jobId)) actionError("금지할 수 없는 직업입니다.");
    if (jobId && room.bannedJobs.has(jobId)) actionError("이미 금지된 직업입니다.");
    prep.log.push({ id: member.id, human: !member.isBot, kind: "ban", choice: jobId || "none", options: ["none", ...openBans(room)], chosen: true, seconds: (now - prep.stepAt) / 1000 });
    member.ban = jobId;
    if (jobId) room.bannedJobs.add(jobId);
  }
  function prepTick(room, now) {
    const prep = room.prep;
    const turnMembers = prep.seats.map((id) => room.members.get(id)).filter((member) => member && prepSide(prep, member.id) === prep.turn);
    let changed = false;
    if (prep.step === "ban") for (const bot of turnMembers) if (bot.isBot && bot.ban === undefined && now >= bot.banAt) {
      const jobId = room.planner ? room.planner.choose("ban", ["none", ...openBans(room)]) : Math.random() < 0.15 ? "none" : randomOf(openBans(room));
      banJob(room, bot, jobId === "none" ? "" : jobId, now);
      changed = true;
    }
    const pickDone = prep.step === "pick" && roomPlayers(room).every((member) => member.isBot || member.ready);
    // 사람이 모두 준비했거나 시간이 다 되면 봇도 바로 마친다.
    if (prep.step === "pick" && room.planner) for (const bot of roomPlayers(room)) if (bot.isBot) botPrepare(room, bot, now, pickDone || now >= prep.endsAt);
    // 이번 차례가 모두 골랐으면 잠깐 보여 주고 넘어간다.
    if (prep.step === "ban" && turnMembers.every((member) => member.ban !== undefined)) prep.endsAt = Math.min(prep.endsAt, now + 1_200);
    if (now >= prep.endsAt || pickDone) {
      if (prep.step === "pick") { newGame(room); return; }
      if (prep.step === "intro") prep.step = "ban";
      else prep.turn += 1;
      prep.stepAt = now;
      if (prep.turn >= PREP_SIDES) Object.assign(prep, { step: "pick", endsAt: now + PREP_PICK_MS });
      else {
        prep.endsAt = now + PREP_BAN_MS;
        for (const member of roomPlayers(room)) if (member.isBot && prepSide(prep, member.id) === prep.turn) member.banAt = now + (room.planner ? room.planner.wait("ban") : randomInt(1_500, 6_500));
      }
      changed = true;
    }
    if (changed) broadcastRoom(room);
  }
  // 금지는 모두에게 보이고, 고른 직업과 시작 위치는 본인에게만 보인다.
  function prepFor(room, viewerId) {
    const { step, turn, endsAt, seats } = room.prep;
    const own = room.members.get(viewerId);
    return {
      step, turn, endsAt, sides: PREP_SIDES, dongGrid: GANGNAM_DONG_GRID, legalDongs: GANGNAM_LEGAL_DONGS, start: own?.start || null, ready: Boolean(own?.ready), takenJobs: step === "pick" ? takenJobs(room, viewerId) : [],
      seats: seats.map((id) => ({ id, ban: room.members.get(id)?.ban ?? null })),
      places: Object.values(PREP_PLACES).map(({ id, name, x, y }) => ({ id, name, x, y })),
    };
  }
  function rankedMmr(room, member) {
    if (!member.isBot) return progress.mmr(member.rankingKey || member.id);
    // 봇은 함께하는 사람들의 평균 실력으로 본다.
    const humans = roomPlayers(room).filter((other) => !other.isBot);
    return Math.round(humans.reduce((sum, other) => sum + progress.mmr(other.rankingKey || other.id), 0) / Math.max(1, humans.length));
  }
  // 게임 중이나 랭킹전 준비 중에 나간 사람의 점수를 깎는다. 랭킹전에서는 진 것보다 더 깎인다.
  function penalizeLeaver(room, member) {
    const key = member.rankingKey || member.id;
    if (room.ranked) {
      const rows = room.game ? [...room.game.players, ...(room.game.absentees || [])].map(rankedRow) : [];
      progress.recordRanked(rows.find((row) => row.id === member.id) || { key, nickname: member.nickname }, rows, false, { left: true, level: room.botLevel });
      return;
    }
    addScore(key, member.nickname, -LEAVE_POINTS, `${makeId("leave")}:${key}`);
    broadcastRanking();
  }
  function rankedRow(player) { return { id: player.id, key: player.rankingKey || player.id, nickname: player.nickname, role: player.role, mmr: player.mmr, isBot: Boolean(player.isBot) }; }
  function settleRanked(room, winner) {
    const game = room.game;
    const absentees = game.absentees || [];
    const rows = [...game.players.filter((player) => !absentees.some((item) => item.id === player.id)), ...absentees].map(rankedRow);
    game.rankResults = new Map(rows.filter((row) => !row.isBot).map((row) => [row.id, progress.recordRanked(row, rows, row.role === winner, { level: room.botLevel })]));
    // 탈락한 뒤 먼저 나간 사람에게도 결과를 알린다.
    for (const player of game.absentees || []) if (sockets.has(player.id)) send(sockets.get(player.id), { type: "match", result: game.rankResults.get(player.id) });
  }
  // 저장소에서 점수나 테두리를 읽어 오면 순위와 방 화면을 고친다. 한꺼번에 여러 번 바뀌면 한 번만 보낸다.
  let accountsChanged = null;
  accounts?.onChange(() => {
    accountsChanged ||= setTimeout(() => {
      accountsChanged = null;
      broadcastRanking();
      for (const room of rooms.values()) if (roomPlayers(room).some((member) => isSavedAccount(member.rankingKey))) broadcastRoom(room);
    }, 200);
    accountsChanged.unref?.();
  });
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
  // 지도에 늘 띄우는 최근 사건. 참가자 암살과 혈흔 목격을 합쳐 가장 새로운 한 건만 보낸다.
  // 혈흔은 SNS에 올라온 글로만 안다. 암살 바로 뒤 그 자리에서 본 혈흔은 같은 사건으로 친다. 행인 암살은 알리지 않는다.
  function recentIncidents(game, now) {
    const kills = (game.killSpots || []).map((spot) => ({ id: spot.id, kind: "kill", at: spot.at, x: spot.x, y: spot.y }));
    const blood = BotBrain.incidentsOf({ socialFeed: game.socialFeed }, now, Infinity).filter((item) => item.kind === "blood"
      && !kills.some((kill) => Math.abs(kill.at - item.at) <= 45_000 && distanceBetween(kill, item) <= 400))
      .map((item) => ({ id: item.id, kind: "blood", at: item.at, x: item.x, y: item.y }));
    return [...kills, ...blood].filter((item) => now - item.at < RECENT_INCIDENT_MS).sort((first, second) => second.at - first.at).slice(0, RECENT_INCIDENTS)
      .map((item) => ({ ...item, x: Math.round(item.x), y: Math.round(item.y), location: locationLabel(item) }));
  }
  function snapshotFor(room, viewerId) {
    // 참가자 목록과 지도에는 본래 이름을 쓴다. 같은 이름이 둘이면 누가 사칭하는지 바로 드러나므로, 사칭한 이름은 채팅에만 보인다.
    // 보스의 기술로 복사본이 된 두 사람은 잠깐 이름과 얼굴이 가려진다. 투표하는 동안에는 가리지 않는다.
    const copied = (player) => Boolean(player && game?.guises && game.guises.until > Date.now() && !game.ended && game.voteState.status === "idle" && player.id !== viewerId && game.guises.ids.includes(player.id));
    const presentNickname = (player, fallback = "참가자") => copied(player) ? "복사본" : player?.nickname || fallback;
    const presentAvatar = (player, fallback = null) => copied(player) ? null : player?.avatarUrl || fallback;
    const game = room.game;
    const own = game?.players.find((player) => player.id === viewerId);
    const viewerPosition = own?.position || { x: 3000, y: 3000 };
    // 정전이면 살아 있는 시민은 250m 밖 위치와 기록을 볼 수 없다. 화면이 아니라 서버에서 가린다.
    const inBlackout = Boolean(game && !game.ended && own?.alive && own.role === "citizen" && Number(game.powerActiveUntil || 0) > Date.now());
    const canSeePlayerLocation = (player) => player.id === viewerId || Boolean(game?.ended || (own && !inBlackout));
    // 시민에게는 가까운 사람의 이름을 숨긴다. 시민만 이름이 보이면 이름 없는 빨간 핀이 누구인지 바로 드러난다.
    const seesEveryone = Boolean(game && (game.ended || own?.role === "mafia"));
    // 탈락한 사람은 주변을 느끼지 못한다. 그렇지 않으면 죽은 자리에서 마피아를 실시간으로 볼 수 있다.
    const isNearViewer = (player) => Boolean(own?.alive) && distanceBetween(viewerPosition, player.position) <= LOCATION_LIVE_RANGE;
    // 갇힌 사람과 감시하는 칸에 있는 사람은 모두에게 실시간으로 보인다. 감시 중이라도 250m 안은 이름 없는 핀으로 남긴다.
    const gathered = Boolean(own?.role === "citizen" && isGathered(game, own));
    const isShownLive = (player) => player.alive && !game.ended && (isJailed(player)
      || (!inBlackout && (isWatched(game, player) || isBroadcasting(player)) && !isNearViewer(player)));
    const isUnseen = (player) => player.id !== viewerId && !game.ended && (isHidden(player) || (own?.role !== "mafia" && isCloaked(game, player)));
    // 실시간으로 보이던 사람이 안 보이게 되면 마지막으로 본 자리가 지도에 남는다. 마피아는 본래 모두를 보므로 남기지 않는다.
    if (own?.role === "citizen") for (const player of game.players) if (player.id !== viewerId && isShownLive(player) && !isUnseen(player)) sight(own, player, Date.now());
    const historyFor = (player) => {
      const records = player.positionHistory || [], seen = own?.sightings?.get(player.id);
      return seen && !game.ended && !isShownLive(player) ? [...records, seen].sort((first, second) => first.at - second.at) : records;
    };
    const members = roomPlayers(room).map((member) => {
      const gamePlayer = room.game?.players.find((player) => player.id === member.id);
      const maySeeJob = member.id === viewerId || (member.isBot && room.hostId === viewerId);
      const visibleJobId = game && !game.ended
        ? gamePlayer?.jobId || member.jobId || "civilian"
        : member.jobId || gamePlayer?.jobId || "civilian";
      return {
        id: member.id, nickname: presentNickname(gamePlayer, member.nickname), avatarUrl: presentAvatar(gamePlayer, member.avatarUrl || null), frame: frameOf(member), look: lookOf(member),
        jobId: maySeeJob ? visibleJobId : null,
        randomJob: maySeeJob && Boolean(member.randomJob),
        controlMode: member.id === viewerId ? member.controlMode || "beginner" : null,
        isBot: Boolean(member.isBot), botStyle: member.botStyle || null,
        connected: Boolean(member.connected),
        ...(room.ranked ? { tier: tierOf(rankedMmr(room, member)).id } : {}),
      };
    });
    const snapshot = {
      type: "snapshot",
      serverNow: Date.now(),
      room: {
        id: room.id, name: room.name, hostId: room.hostId, durationMinutes: room.durationMinutes,
        mafiaCount: room.mafiaCount, maxPlayers: room.maxPlayers || MAX_PLAYERS, bannedJobs: [...(room.bannedJobs || [])], randomJobs: Boolean(room.randomJobs), secret: Boolean(room.secret),
        ranked: Boolean(room.ranked), boss: ((boss) => boss ? { id: boss.id, stage: boss.bossStage } : null)(game && [...room.members.values()].find((member) => member.bossStage)), story: room.story ? storyFor(room) : null, autoAllowed: !room.ranked || Boolean(room.members.get(viewerId)?.autoAllowed), prep: room.prep && !game ? prepFor(room, viewerId) : null,
        availableBotCount: BotEngine.catalog.filter((bot) => bot.plain && !room.members.has(bot.id) && !room.bannedPlayerIds?.has(bot.id)).length,
        members, chat: room.chat.slice(-80), gameActive: Boolean(room.game && !room.game.ended),
      },
      game: null,
      currentUser: { id: viewerId, rankingId: room.members.get(viewerId)?.rankingKey || viewerId, nickname: room.members.get(viewerId)?.nickname || "게스트", avatarUrl: room.members.get(viewerId)?.avatarUrl || null },
    };
    if (!game) return snapshot;
    const ended = game.ended;
    const vote = game.voteState;
    const lang = languageOf(viewerId);
    // 봇이 한 말만 바꾼다. 사람이 쓴 글은 쓴 그대로 보인다.
    const heard = (speakerId, text) => lang !== "ko" && (gamePlayer(game, speakerId)?.isBot || text === ASSISTANT_REASON) ? BotBrain.spokenIn(text, lang, game.botWords) : text;
    const safeVote = {
      ...structuredClone({ ...vote, ballots: undefined, approvals: undefined, eligibleVoterIds: undefined }),
      // 시민만 제안할 수 있으므로, 누가 제안했는지 보이면 그 사람이 시민인 것이 드러난다. 제안한 본인에게만 보낸다.
      ...(vote.draft ? { draft: { ...structuredClone(vote.draft), proposerId: vote.draft.proposerId === viewerId ? viewerId : null, evidenceText: heard(vote.draft.proposerId, vote.draft.evidenceText || "") } } : {}),
      ballots: maskedMap(vote.ballots, viewerId),
      approvals: maskedSet(vote.approvals, viewerId),
      voterCount: (vote.eligibleVoterIds || []).filter((id) => gamePlayer(game, id)?.alive).length,
      voterDoneCount: (vote.eligibleVoterIds || []).filter((id) => gamePlayer(game, id)?.alive && voteBallotDone(vote.ballots.get(id))).length,
      seconds: vote.status === "active" ? Math.max(0, Math.ceil((vote.endsAt - Date.now()) / 1000)) : 0,
      proposalSeconds: vote.status === "proposal" ? Math.max(0, Math.ceil((vote.proposalEndsAt - Date.now()) / 1000)) : 0,
    };
    const safePlayers = game.players.map((player) => ({
      id: player.id, nickname: presentNickname(player), avatarUrl: presentAvatar(player), frame: frameOf(player), look: lookOf(player),
      jobId: ended || player.id === viewerId ? player.jobId || "civilian" : null,
      locationHistory: canSeePlayerLocation(player)
        ? historyFor(player).map((record) => ({ at: record.at, location: locationLabel(record.position) }))
        : [],
      locationVisible: canSeePlayerLocation(player),
      isBot: Boolean(player.isBot), botStyle: player.botStyle || null, side: BotLife.faceOf(game, player),
      role: ended || player.id === viewerId ? player.role : "unknown",
      controlMode: player.id === viewerId ? player.controlMode || "beginner" : null,
      assistantStatus: player.id === viewerId ? player.assistantStatus || "" : null,
      assistantAction: player.id === viewerId ? structuredClone(player.assistantPendingAction || null) : null,
      alive: Boolean(player.alive), spectating: Boolean(player.spectating || !player.alive), blocks: new Set(player.id === viewerId ? player.blocks : []), score: player.score || 0, disconnected: Boolean(player.disconnected),
    }));
    const now = Date.now();
    updateLocationSubscriptions(game, viewerId, now, presentNickname);
    const visibleMessages = game.messages.filter((message) => !message.spectatorOnly || !own?.alive).slice(-250).map((message) => {
      if (message.system) return { id: message.id, authorId: "system", nickname: "안내", avatarUrl: null, text: message.text, at: message.at, system: true, kind: message.kind || null, own: false, ...(message.voiceOnlyFor && message.voiceOnlyFor !== viewerId ? { quiet: true } : {}) };
      const mine = message.controllerId === viewerId;
      const persona = gamePlayer(game, message.displayPersonaId || message.personaId);
      const nickname = persona?.nickname || message.displayNickname || "참가자";
      return {
        id: message.id, authorId: mine ? message.personaId : message.displayPersonaId || message.personaId,
        nickname: persona && !persona.alive ? `${nickname} - 관전` : nickname,
        avatarUrl: persona?.avatarUrl || message.displayAvatarUrl || null, frame: frameOf(persona), look: lookOf(persona), text: heard(message.controllerId, message.text), at: message.at,
        side: message.side || null, life: message.meta?.intent === "life",
        own: mine,
        spectatorOnly: Boolean(message.spectatorOnly),
      };
    });
    const assassinationTargets = own?.role === "mafia"
      ? game.players.filter((player) => player.alive && player.role === "citizen").map((player) => ({ id: player.id, nickname: player.nickname, avatarUrl: player.avatarUrl || null }))
      : [];
    const ownedPersonas = own?.role === "mafia"
      ? own.ownedPersonaIds.map((id) => {
        const persona = gamePlayer(game, id);
        return persona ? {
          id, nickname: persona.nickname, avatarUrl: persona.avatarUrl || null,
          active: own.activePersonaId === id, pendingLengths: [...(game.profileChatConstraints.get(id) || [])],
        } : null;
      }).filter(Boolean)
      : [];
    const safeSocialFeed = game.socialFeed.slice(own?.jobId === "social_admin" ? -500 : -100).map((post) => {
      const authorPlayer = post.authorId ? gamePlayer(game, post.authorId) : null;
      return {
        id: post.id,
        author: post.displayAuthor || authorPlayer?.nickname || post.author || "행인",
        avatarUrl: post.displayAvatarUrl || authorPlayer?.avatarUrl || null,
        text: post.text, location: post.location, kind: post.kind, at: post.at,
        x: Number.isFinite(Number(post.x)) ? Number(post.x) : null,
        y: Number.isFinite(Number(post.y)) ? Number(post.y) : null,
      };
    });
    const ownTransit = own?.alive ? own.transit || null : null;
    const transitDistanceToDestination = ownTransit?.destination ? distanceBetween(viewerPosition, ownTransit.destination) : null;
    const transitPauseRemaining = Math.max(0, Number(game.transitPausedUntil || 0) - now);
    const transitArrivalAt = ownTransit?.destination
      ? now + transitPauseRemaining + Math.ceil(transitDistanceToDestination / TRANSIT_STEP_METERS * transitInterval(own))
      : null;
    const includeRestroomMapPoints = !game.mapPointsSentTo?.has(viewerId);
    if (includeRestroomMapPoints) game.mapPointsSentTo?.add(viewerId);
    const world = {
      size: WORLD_SIZE,
      legalDongs: GANGNAM_LEGAL_DONGS,
      dongGrid: GANGNAM_DONG_GRID,
      position: { ...viewerPosition },
      visionRange: own?.visionRange || 20,
      transit: ownTransit ? {
        ...ownTransit,
        destinationLocation: ownTransit.destination ? locationLabel(ownTransit.destination) : null,
        secondsToMove: Math.max(0, Math.ceil((ownTransit.nextMoveAt - now) / 1000)),
        arrivesAt: transitArrivalAt,
        secondsToDestination: transitArrivalAt === null ? null : Math.max(0, Math.ceil((transitArrivalAt - now) / 1000)),
      } : null,
      lastTransitArrival: own?.lastTransitArrival || null,
      transitStepMs: transitInterval(own),
      vehicles: game.players.filter((player) => player.alive && player.transit && !isUnseen(player) && (ended || !own || seenPosition(own, player) === player.position) && (
        player.id === viewerId || seesEveryone || ((player.role !== "mafia" || gathered) && isNearViewer(player))
      )).map((player) => {
        const canSeeRoute = own?.role === "mafia" || player.id === viewerId;
        return {
          id: player.transit.id,
          playerId: canSeeRoute || seesEveryone ? player.id : null,
          x: player.position.x,
          y: player.position.y,
          driverId: own?.role === "mafia" ? player.id : null,
          driver: own?.role === "mafia" ? presentNickname(player) : "대중교통",
          direction: player.transit.direction,
          destination: canSeeRoute && player.transit.destination ? { ...player.transit.destination } : null,
          destinationLocation: canSeeRoute && player.transit.destination ? locationLabel(player.transit.destination) : null,
        };
      }),
      restroomMapPoints: includeRestroomMapPoints ? game.restrooms.map((restroom) => ({ x: restroom.x, y: restroom.y })) : null,
      restrooms: [...game.restrooms].sort((a, b) => distanceBetween(viewerPosition, a) - distanceBetween(viewerPosition, b)).slice(0, 24).map((restroom) => ({ ...restroom, distance: Math.ceil(distanceBetween(viewerPosition, restroom)) })),
      facilities: {
        power: { ...game.facilities.power, active: game.powerActiveUntil > now, readyAt: game.powerReadyAt, cooldownSeconds: Math.max(0, Math.ceil((game.powerReadyAt - now) / 1000)) },
        water: { ...game.facilities.water, active: game.waterActiveUntil > now, readyAt: game.waterReadyAt, cooldownSeconds: Math.max(0, Math.ceil((game.waterReadyAt - now) / 1000)) },
        garage: { ...game.facilities.garage },
        restaurant: { ...game.facilities.restaurant },
        church: { ...game.facilities.church },
        powerActiveUntil: game.powerActiveUntil,
        waterActiveUntil: game.waterActiveUntil,
      },
      ...(() => {
        // 남의 작업은 숨긴다. 단, 정전을 막을 수 있는 전력관리자와 마피아는 해킹 중인 것을 안다.
        const seen = (task) => task ? { action: task.action, facilityId: task.facilityId, own: !task.actorId || task.actorId === viewerId, completesAt: task.completesAt, seconds: Math.max(0, Math.ceil((task.completesAt - now) / 1000)) } : null;
        const hack = pendingHack(game);
        const hackTask = seen(hack && (hack.actorId === viewerId || own?.jobId === "power_worker" || own?.role === "mafia") ? hack : null);
        return { facilityTask: seen(game.civicFacilityTasks?.get(viewerId) || ownFacilityTask(game, viewerId)) || hackTask, hackTask };
      })(),
      facilityCompletion: own?.lastCivicFacilityCompletion ? { ...own.lastCivicFacilityCompletion } : null,
      transitPausedUntil: game.transitPausedUntil,
      // 시야를 넓혔는지 좁혔는지는 쓴 사람과 마피아만 안다. 남에게 보이면 선동가의 편이 드러난다.
      agitatorZones: activeAgitatorZones(game, now).map((zone) => ({
        x: zone.x, y: zone.y, activeUntil: zone.activeUntil,
        effect: zone.ownerId === viewerId || own?.role === "mafia" || ended ? zone.effect : null,
      })),
      crowds: (game.crowds || []).map((crowd) => ({ ...crowd })),
      // 폭탄은 모두에게 보인다. 놓은 사람의 편은 알리지 않는다.
      bombs: (game.bombs || []).map((bomb) => ({ id: bomb.id, x: bomb.x, y: bomb.y, explodesAt: bomb.explodesAt })),
      groundSeal: game.groundSeal?.until > now ? { cells: game.groundSeal.cells.map((cell) => ({ ...cell })), until: game.groundSeal.until, own: game.groundSeal.ownerId === viewerId } : null,
      tileShuffle: game.tileShuffle?.until > now ? { cells: game.tileShuffle.cells.map((cell) => ({ ...cell })), until: game.tileShuffle.until } : null,
      buildingsOffUntil: buildingsOff(game, now) ? game.buildingsOffUntil : 0,
      frozenUntil: own?.alive ? frozenUntil(game, own, now) : 0,
      hiddenUntil: own && isHidden(own, now) ? own.hiddenUntil : 0,
      // 어느 칸이 가려졌는지는 마피아만 안다. 다른 사람에게는 똑같이 감시 중인 칸으로 보인다.
      watchedCells: (game.watchedCells || []).map((cell) => ({ x: cell.x, y: cell.y, ...(cell.hides && (own?.role === "mafia" || ended) ? { hides: true } : {}) })),
      // 환술사 본인에게만 자기가 고른 가짜 자리를 보여 준다.
      illusion: own?.alive && own.illusion ? { x: own.illusion.x, y: own.illusion.y } : null,
      moves: own?.alive ? (own.moveSpots || []).map((spot) => ({ ...spot, name: MOVES[spot.kind], distance: Math.round(distanceBetween(viewerPosition, spot)) })) : [],
      // 해적의 골드는 모두에게, 무역 사장의 골드는 본인에게만 보인다.
      golds: own?.alive ? goldsFor(game, own).map((spot) => ({ id: spot.id, x: spot.x, y: spot.y, own: spot.ownerId === viewerId, distance: Math.round(distanceBetween(viewerPosition, spot)) })) : [],
      herbs: own?.alive ? (own.herbs || []).map((herb) => ({ ...herb, distance: Math.round(distanceBetween(viewerPosition, herb)) })) : [],
      population: game.bystanderCount + (game.crowds || []).reduce((sum, crowd) => sum + crowd.count, 0),
    };
    // 탈락한 사람은 지도에 핀으로 보내지 않는다. 탈락하기 전까지의 위치 기록은 참가자 창에서 볼 수 있다(locationHistory).
    const nearbyCoordinates = game.players.filter((player) => player.alive).map((player) => {
      const latestSnapshot = lastKnown(own, player);
      const isRealtime = !isUnseen(player) && (seesEveryone || player.id === viewerId || isShownLive(player));
      const position = isRealtime ? ended || !own ? player.position : seenPosition(own, player) : latestSnapshot?.position;
      if (!position || (inBlackout && !isRealtime)) return null;
      const snapshotAt = isRealtime ? now : Number(latestSnapshot?.at || 0);
      return {
        id: player.id, nickname: presentNickname(player),
        x: position.x, y: position.y, alive: Boolean(player.alive),
        distance: Math.round(distanceBetween(viewerPosition, position) * 10) / 10,
        location: locationLabel(position),
        live: isRealtime,
        ...(player.alive && isJailed(player, now) ? { jailedUntil: player.jailedUntil } : {}),
        ...(isBroadcasting(player, now) && !inBlackout ? { broadcastUntil: player.broadcastUntil } : {}),
        ...(own?.role === "mafia" && own.alive && player.alive && player.id !== viewerId && !isUnseen(player) ? { reachable: killGap(own, player, now) <= KILL_RANGE } : {}),
        updatedAt: snapshotAt,
        lastMovedAt: isRealtime ? player.lastMovedAt : snapshotAt,
      };
    }).filter(Boolean);
    // 실시간 범위 안의 살아 있는 사람. 누구인지는 알리지 않고 마피아인지만 구분한다. 버스를 탄 시민은 버스로 보인다.
    const nearbyPings = seesEveryone || !own ? [] : game.players
      .filter((player) => player.alive && player.id !== viewerId && isNearViewer(player) && !isUnseen(player) && !isJailed(player, now) && ((player.role === "mafia" && !gathered) || !player.transit))
      .map((player) => ({
        kind: player.role === "mafia" && !gathered ? "mafia" : "player", x: Math.round(player.position.x), y: Math.round(player.position.y),
        distance: Math.round(distanceBetween(viewerPosition, player.position)),
      })).sort((first, second) => first.distance - second.distance);
    // 방송하는 스트리머의 눈에 보이는 핀. 내 곁의 핀과 겹치는 것은 뺀다. 스트리머가 마피아여도 본인은 이름만 나온다.
    const casters = game.players.filter((player) => player.id !== viewerId && isBroadcasting(player, now));
    const showsRed = (player) => player.role === "mafia" && casters.some((caster) => distanceBetween(caster.position, player.position) <= LOCATION_LIVE_RANGE && !isGathered(game, caster, now));
    const streamPings = seesEveryone || !own || inBlackout || !casters.length ? [] : game.players
      .filter((player) => player.alive && player.id !== viewerId && !casters.includes(player) && !(own.alive && isNearViewer(player)) && !isUnseen(player) && !isJailed(player, now)
        && casters.some((caster) => distanceBetween(caster.position, player.position) <= LOCATION_LIVE_RANGE))
      .map((player) => ({ kind: showsRed(player) ? "mafia" : "player", x: Math.round(player.position.x), y: Math.round(player.position.y) }));
    // 가려진 칸의 마피아는 핀이 뜨지 않는다. 위치만 가리는 것이므로 다가왔다는 알림은 그대로 보낸다.
    const mafiaNearUnseen = Boolean(!ended && own?.alive && own.role === "citizen" && unseenMafiaSpot(game, own));
    const mafiaBystanders = own?.role === "mafia"
      ? [...(game.bystanderWitnesses?.values() || [])]
        .filter((witness) => witness.expiresAt > now && !game.bystanderDeaths.has(witness.id))
        .map((witness) => ({
          id: witness.id, nickname: "행인", kind: witness.kind, witnessedAt: witness.witnessedAt,
          x: witness.position.x, y: witness.position.y,
          distance: Math.round(distanceBetween(viewerPosition, witness.position) * 10) / 10,
          location: locationLabel(witness.position),
        }))
        .filter((witness) => witness.distance <= 20)
        .sort((first, second) => first.distance - second.distance)
        .slice(0, 24)
      : [];
    snapshot.game = {
      players: safePlayers,
      mafiaId: own?.role === "mafia" || ended ? game.mafiaId : null,
      mafiaIds: own?.role === "mafia" || ended ? game.mafiaIds : [],
      mafiaCount: game.mafiaIds.length,
      phase: "live", phaseEndsAt: game.endsAt,
      ownedPersonas, activePersonaId: own?.role === "mafia" ? own.activePersonaId : own?.id,
      impersonationTargets: own?.alive && own.jobId === "impersonator" && own.role === "citizen"
        ? game.players.filter((player) => player.alive && player.id !== own.id && player.id !== own.possessedBodyId)
          .map((player) => ({ id: player.id, nickname: player.nickname }))
        : [],
      possessedBodyId: own?.possessedBodyId || null,
      possessedBodyNickname: own?.possessedBodyId ? gamePlayer(game, own.possessedBodyId)?.nickname || "" : "",
      world, nearbyCoordinates, nearbyPings, streamPings, mafiaNearUnseen, mafiaBystanders,
      coins: Number(own?.coins || 0), stationUntil: own && inStation(own, now) ? own.stationUntil : 0, broadcastUntil: own && isBroadcasting(own, now) ? own.broadcastUntil : 0,
      subscriptions: (game.locationSubscriptions.get(viewerId) || []).map((subscription) => ({
        id: subscription.id, targetId: subscription.targetId, cells: subscription.cells.map((cell) => ({ ...cell })),
      })),
      subscriptionAlerts: (game.subscriptionAlerts.get(viewerId) || []).slice(-80).map((alert) => ({ ...alert })),
      socialFeed: safeSocialFeed, recentIncidents: recentIncidents(game, now),
      pinnedChatMessage: game.pinnedChatMessage ? { ...game.pinnedChatMessage, text: heard(game.pinnedChatMessage.authorId, game.pinnedChatMessage.text) } : null,
      teleportReadyAt: own?.role === "mafia" ? Number(own.teleportReadyAt || 0) : 0,
      proposeReadyAt: Number(own?.proposeReadyAt || 0),
      assassinationReadyAt: own?.role === "mafia" ? Number(own.assassinationReadyAt || 0) : 0,
      bystanderKillReadyAt: own?.role === "mafia" ? Number(own.bystanderKillReadyAt || 0) : 0,
      agitatorReadyAt: own?.jobId === "agitator" ? Number(own.agitatorReadyAt || 0) : 0,
      socialDeleteReadyAt: own?.jobId === "social_admin" ? Number(own.socialDeleteReadyAt || 0) : 0,
      powerWorkerHackReadyAt: own?.jobId === "power_worker" ? Number(own.powerWorkerHackReadyAt || 0) : 0,
      transitStopReadyAt: own?.jobId === "bus_union" ? Number(own.transitStopReadyAt || 0) : 0,
      jobReadyAt: Number(own?.jobReadyAt || 0), jobUsesLeft: own?.jobUsesLeft ?? null,
      collectReadyAt: Number(own?.collectReadyAt || 0), summonReadyAt: Number(own?.summonReadyAt || 0),
      nextMoveAt: own?.alive && own.jobId === "stage_fighter" ? Number(own.nextMoveSpotAt || 0) : 0,
      collection: own?.alive ? collectionFor(game, own) : [], moveCounts: own?.jobId === "stage_fighter" ? { ...own.moveCounts } : null,
      privateNotices: (own?.privateNotices || []).map((notice) => ({ ...notice })),
      unmaskedMafiaIds: [...new Set([...game.revealedMafiaIds, ...(own?.unmaskedMafiaIds || [])])],
      ticTacToe: ended ? null : ticTacToeFor(game, viewerId),
      myBloodRisk: own?.role === "mafia" ? Math.round(Number(own.bloodRisk) || 0) : 0,
      upgrades: own?.role === "citizen" ? {
        tires: Number(own.tireChanges || 0), stepMs: transitInterval(own), baseStepMs: transitInterval({ jobId: own.jobId }),
        soup: Number(own.soupBloodBonus || 0), recordCutMs: Math.max(0, LOCATION_SAMPLE_INTERVAL_MS - Number(own.locationSampleIntervalMs || LOCATION_SAMPLE_INTERVAL_MS)), // 기도로 당긴 시간만. 가까운 사람과의 거리에 따라 바뀌는 값을 보내면 아무것도 안 해도 오른 것처럼 보인다
      } : null,
      assassinationTargets,
      messages: visibleMessages,
      voteChat: vote.status === "active" ? game.voteChat.slice(-80).map(({ controllerId, ...item }) => ({ ...item, text: heard(controllerId, item.text), frame: frameOf(gamePlayer(game, item.authorId)), look: lookOf(gamePlayer(game, item.authorId)), own: controllerId === viewerId })) : [],
      voteQuorum: voteQuorum(game), voteState: safeVote,
      startedAt: game.startedAt, liveStartedAt: game.liveStartedAt, duration: game.duration,
      seconds: Math.max(0, Math.ceil((game.endsAt - now) / 1000)),
      ended: game.ended, outcome: game.outcome, endReason: game.endReason || "", rankResult: game.rankResults?.get(viewerId) || null,
      blocksByPlayer: new Map([[viewerId, new Set(own?.blocks || [])]]),
      suspicion: new Map(), lastTextSignals: [],
    };
    return snapshot;
  }
  function addWatchAlert(alerts, alert, now) {
    alerts.push({ id: makeId("watch"), at: now, ...alert });
    if (alerts.length > 80) alerts.splice(0, alerts.length - 80);
  }
  function updateLocationSubscriptions(game, viewerId, now, presentNickname) {
    const subscriptions = game.locationSubscriptions?.get(viewerId) || [];
    if (!subscriptions.length) return;
    const viewer = gamePlayer(game, viewerId);
    const alerts = game.subscriptionAlerts.get(viewerId) || [];
    const alreadyAlertedPosts = new Set(alerts.filter((alert) => alert.postId).map((alert) => alert.postId));
    const addAlert = (alert) => addWatchAlert(alerts, alert, now);
    for (const subscription of subscriptions) {
      const target = game.players.find((player) => player.id === subscription.targetId);
      if (!target) {
        subscription.lastLocationCell = "hidden";
        continue;
      }
      if (!game.ended && target.id !== viewerId && (isHidden(target, now) || (viewer?.role !== "mafia" && isCloaked(game, target, now)))) continue;
      const cellX = Math.max(0, Math.min(11, Math.floor(Number(target.position.x) / 500)));
      const cellY = Math.max(0, Math.min(11, Math.floor(Number(target.position.y) / 500)));
      const locationCell = `${cellX}:${cellY}`;
      const watchesCurrentCell = subscription.cells.some((cell) => cell.x === cellX && cell.y === cellY);
      // 실시간으로 보이는 범위 안에서는 이름 없는 핀으로만 보이므로 알림도 울리지 않는다.
      const hiddenNearby = !game.ended && viewer?.role === "citizen" && target.id !== viewerId && target.alive
        && distanceBetween(viewer.position, target.position) <= LOCATION_LIVE_RANGE;
      if (target.alive && watchesCurrentCell && !hiddenNearby && subscription.lastLocationCell !== locationCell) {
        addAlert({
          kind: "location", targetId: target.id, nickname: presentNickname(target), cellX, cellY,
          x: target.position.x, y: target.position.y,
          text: `${presentNickname(target)}님이 관심 구역 ${cellX + 1}-${cellY + 1}에 들어왔습니다.`,
        });
      }
      subscription.lastLocationCell = locationCell;
      for (const post of game.socialFeed) {
        if (!Number.isFinite(Number(post.x)) || !Number.isFinite(Number(post.y)) || subscription.seenPostIds.has(post.id)) continue;
        const postCellX = Math.max(0, Math.min(11, Math.floor(Number(post.x) / 500)));
        const postCellY = Math.max(0, Math.min(11, Math.floor(Number(post.y) / 500)));
        if (!subscription.cells.some((cell) => cell.x === postCellX && cell.y === postCellY)) continue;
        subscription.seenPostIds.add(post.id);
        if (subscription.seenPostIds.size > 500) subscription.seenPostIds.delete(subscription.seenPostIds.values().next().value);
        if (alreadyAlertedPosts.has(post.id)) continue;
        // 같은 칸의 스킬로 이미 알린 일은 SNS 글로 한 번 더 알리지 않는다.
        if (alerts.some((alert) => alert.kind === "skill" && alert.at === post.seenAt && alert.cellX === postCellX && alert.cellY === postCellY)) continue;
        const postAuthor = post.displayAuthor || (post.authorId ? presentNickname(game.players.find((player) => player.id === post.authorId)) : post.author) || "SNS";
        addAlert({
          kind: "social", targetId: target.id, nickname: postAuthor, postId: post.id,
          cellX: postCellX, cellY: postCellY, x: Number(post.x), y: Number(post.y),
          text: `SNS · ${postAuthor}: ${String(post.text || "게시글").slice(0, 100)}`,
        });
        alreadyAlertedPosts.add(post.id);
      }
    }
    game.subscriptionAlerts.set(viewerId, alerts);
  }
  function sendSnapshot(room, playerId) {
    if (room.members.get(playerId)?.isBot) return;
    const socket = sockets.get(playerId);
    // 받는 쪽이 밀려 있으면 이번 화면은 건너뛴다. 다음 틱에 최신 상태를 통째로 다시 보낸다.
    if (socket && socket.readyState === WebSocket.OPEN && socket.bufferedAmount < SOCKET_BACKLOG_BYTES) send(socket, snapshotFor(room, playerId));
  }
  function broadcastVoice(room, message) {
    for (const member of room.members.values()) {
      if (member.isBot) continue;
      const memberSocket = sockets.get(member.id);
      if (memberSocket) send(memberSocket, message);
    }
  }
  function clearVoiceMember(room, playerId) {
    if (!room?.voiceEnabled?.delete(playerId)) return;
    broadcastVoice(room, { type: "voice.peer", playerId, enabled: false });
  }
  function notifyVoiceLeft(room, playerId) {
    if (!room) return;
    clearVoiceMember(room, playerId);
    broadcastVoice(room, { type: "voice.left", playerId });
  }
  function broadcastRoom(room) {
    if (room.game?.ended && room.voiceEnabled?.size) {
      const voiceMembers = [...room.voiceEnabled];
      room.voiceEnabled.clear();
      for (const playerId of voiceMembers) broadcastVoice(room, { type: "voice.peer", playerId, enabled: false });
    }
    for (const member of room.members.values()) sendSnapshot(room, member.id);
    broadcastRooms();
  }
  // 누구였는지는 구글 계정을 알아볼 수 없게 바꾼 값으로만 남긴다. 접속 주소는 적지 않는다.
  function appendAudit(session, event, roomId) {
    const account = String(session.rankingKey).startsWith("google_") ? session.rankingKey : null;
    try { recordAudit({ at: new Date().toISOString(), event, userId: session.playerId, nickname: session.nickname, roomId: roomId || null, account }); }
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
  function rateAllowed(playerId, limit = 35) {
    const now = Date.now();
    const recent = (rateWindows.get(playerId) || []).filter((stamp) => now - stamp < 10_000);
    if (recent.length >= limit) return false;
    recent.push(now);
    rateWindows.set(playerId, recent);
    return true;
  }

  // 한 방에 같은 이름이 둘이면 누구를 말하는지 알 수 없으므로, 나중에 온 사람 이름 뒤에 숫자를 붙인다.
  function nameIn(room, nickname, ownId) {
    const taken = new Set([...(room?.members.values() || [])].filter((member) => member.id !== ownId).map((member) => member.nickname));
    let name = nickname;
    for (let number = 2; taken.has(name); number += 1) name = `${Array.from(nickname).slice(0, 15).join("")} ${number}`;
    return name;
  }
  function makeMember(session) {
    return { id: session.playerId, nickname: session.nickname, avatarUrl: session.avatarUrl || null, connected: true, jobId: "civilian", controlMode: "beginner", rankingKey: session.rankingKey || session.playerId };
  }
  function addBot(room) {
    if (room.game && !room.game.ended) actionError("게임이 진행 중일 때는 봇을 추가할 수 없습니다.");
    if (room.members.size >= (room.maxPlayers || MAX_PLAYERS)) actionError("방 인원이 가득 찼습니다.");
    const bot = seatBot(room);
    const known = room.randomJobs || Math.random() >= LEARNED_JOB_CHANCE ? [] : learnedJobs(room).filter((jobId) => !room.bannedJobs.has(jobId) && !takenJobs(room, bot.id).includes(jobId));
    if (known.length) bot.jobId = randomOf(known);
    broadcastRoom(room);
  }
  // 봇의 실력(0~1). 티어가 높을수록 빨리 움직이고, 제보를 덜 놓치고, 덜 틀린다.
  function botSkill(room, member = null) { return Math.min(1, (room.ranked ? room.botLevel + (member?.bossStage ? 1 : 0) : member?.storyLevel ?? ROOM_BOT_LEVEL) / (TIERS.length - 2)); }
  // 방에 있는 사람들이 산 스킨 모두. 캐릭터 봇은 여기 있는 캐릭터만 온다.
  function ownedIn(room) { return roomPlayers(room).filter((member) => !member.isBot).flatMap((member) => progress?.ownedNow?.(member.rankingKey) || []); }
  // 산 캐릭터가 먼저 앉고, 남는 자리는 이야기 없는 이웃이 앉는다. 이야기 모드에는 늘 그 세계의 인물이 나온다.
  function seatBot(room, randomJob = false, taken = []) {
    const usedIds = new Set(roomPlayers(room).filter((member) => member.isBot).map((member) => member.id));
    for (const id of room.bannedPlayerIds || []) usedIds.add(id);
    const available = BotEngine.catalog.filter((bot) => !usedIds.has(bot.id) && !taken.includes(bot.castId));
    if (!available.some((bot) => bot.plain)) actionError("이 방에는 봇 29명이 모두 참가했습니다.");
    const owned = ownedIn(room), friends = room.story ? available : available.filter((bot) => SKINS.hasBot(bot.castId, owned));
    const profile = randomOf(friends.length ? friends : available.filter((bot) => bot.plain)), isCast = friends.length > 0;
    const member = {
      id: profile.id, nickname: isCast ? profile.nickname : profile.plain, castId: isCast ? profile.castId : null, avatarUrl: null, connected: true, isBot: true,
      botPersonality: profile.personality, botStyle: isCast ? BotEngine.CHARACTERS[profile.castId].label : BotEngine.personalities[profile.personality].label,
      jobId: "civilian", randomJob,
    };
    room.members.set(member.id, member);
    room.mafiaCount = Math.min(maxMafiaCount(room.maxPlayers || MAX_PLAYERS), Math.max(1, room.mafiaCount || 1));
    addSystemChat(room, `${member.nickname} 봇이 참가했습니다. (${member.botStyle})`);
    return member;
  }
  function addSystemChat(room, text) {
    room.chat.push({ nickname: "진행 기록", text, at: Date.now(), system: true });
    if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
  }
  function leaveRoom(room, playerId, reason = "나갔습니다.") {
    const member = room.members.get(playerId);
    if (!member) return;
    notifyVoiceLeft(room, playerId);
    room.members.delete(playerId);
    room.mafiaCount = Math.min(maxMafiaCount(room.members.size), Math.max(1, room.mafiaCount || 1));
    appendAudit({ playerId: member.id, nickname: member.nickname, rankingKey: member.rankingKey }, "room.leave", room.id);
    if (room.prep && !room.game) penalizeLeaver(room, member);
    if (!room.members.size) { rooms.delete(room.id); broadcastRooms(); return; }
    if (!roomPlayers(room).some((remaining) => !remaining.isBot)) { disbandRoom(room); return; }
    if (room.hostId === playerId) {
      const nextHost = roomPlayers(room).find((item) => !item.isBot && item.connected) || roomPlayers(room).find((item) => !item.isBot);
      if (nextHost) room.hostId = nextHost.id;
    }
    if (room.game && room.game.players.some((player) => player.id === playerId)) {
      const player = room.game.players.find((item) => item.id === playerId);
      if (player) player.disconnected = true;
    }
    if (room.prep && !room.game) {
      // 빈자리는 봇이 이어받는다. 이미 고른 금지는 그대로 둔다.
      const bot = seatBot(room, true);
      if (member.ban !== undefined) bot.ban = member.ban;
      bot.banAt = Date.now() + randomInt(500, 2_000);
      room.prep.seats[room.prep.seats.indexOf(playerId)] = bot.id;
      for (const item of room.prep.log) if (item.id === playerId) item.id = bot.id;
    }
    addSystemChat(room, `${member.nickname}님이 ${reason}`);
    broadcastRoom(room);
  }

  function disbandRoom(room, session = null) {
    rooms.delete(room.id);
    if (session) appendAudit(session, "room.disband", room.id);
    for (const member of room.members.values()) {
      const memberSocket = member.isBot ? null : sockets.get(member.id);
      if (memberSocket) send(memberSocket, { type: "left", disbanded: true });
    }
    broadcastRooms();
  }

  // 나간 사람의 이름, 역할, 직업, 위치, 기록은 그대로 두고 조작만 봇이 이어받는다.
  function handOverToBot(room, actor, now) {
    const game = room.game;
    const member = room.members.get(actor.id);
    const botPersonality = randomOf(Object.keys(BotEngine.personalities));
    const seat = { avatarUrl: null, rankingKey: null, connected: true, isBot: true, botPersonality, botStyle: BotEngine.personalities[botPersonality].label };
    room.members.set(actor.id, { id: actor.id, nickname: actor.nickname, jobId: member?.jobId || actor.jobId, ...seat, standIn: true });
    notifyVoiceLeft(room, actor.id);
    stopImpersonation(game, actor);
    const later = (at, from, to) => Math.max(Number(at || 0), now + randomInt(from, to));
    Object.assign(actor, seat, {
      controlMode: "manual", assistantStatus: "", assistantPendingAction: null, assistantNextActionAt: 0, assistantGoalId: null, prayerHoldStartedAt: 0,
      blocks: new Set(), brain: null, botSearchResults: [],
      botFacilityTargetId: null, botUpgradeTargetId: null, botUpgradeRequestedBy: null, botUpgradeHelpPending: false, botPrayerTargetCycles: 0,
      botNextActionAt: now + randomInt(4_000, 10_000),
      botNextAssassinationAt: later(actor.botNextAssassinationAt, 30_000, 90_000), botNextSabotageAt: later(actor.botNextSabotageAt, 120_000, 300_000),
      botUpgradeNextAt: now + randomInt(60_000, 150_000), botUpgradeHelpNextAt: now + randomInt(150_000, 300_000),
      botNextChatAt: now + randomInt(24_000, 48_000), botNextProposalAt: now + randomInt(90_000, 240_000), botNextVoteChatAt: now + randomInt(18_000, 36_000),
      botNextApprovalAt: game.voteState.status === "proposal" ? now + randomInt(4_000, 12_000) : 0,
      botNextBallotAt: game.voteState.status === "active" ? now + randomInt(6_000, 25_000) : 0,
      skill: botSkill(room),
    });
    game.messages.push({ id: makeId("msg"), system: true, text: `${actor.nickname}님이 나가서 봇이 이어받았습니다.`, at: now });
  }
  function leaveActiveGame(room, actor, socket = null) {
    const game = room.game;
    const member = room.members.get(actor.id);
    // 살아 있을 때 나가면 점수가 깎인다. 탈락한 뒤에는 나가도 되고, 랭킹전이면 판이 끝날 때 결과를 받는다.
    const wasAlive = actor.alive;
    if (wasAlive) penalizeLeaver(room, actor);
    else if (room.ranked) (game.absentees ||= []).push({ ...actor });
    const own = game.absentees?.at(-1);
    appendAudit({ playerId: actor.id, nickname: actor.nickname, rankingKey: actor.rankingKey }, "room.leave", room.id);
    handOverToBot(room, actor, Date.now());
    if (room.hostId === actor.id) {
      const nextHost = roomPlayers(room).find((player) => !player.isBot && player.connected) || roomPlayers(room).find((player) => !player.isBot);
      if (nextHost) room.hostId = nextHost.id;
    }
    if (socket) send(socket, { type: "left", gameExit: true });
    // 남은 사람이 없으면 판을 바로 끝낸다. 탈락한 뒤 마지막으로 나간 사람은 진 것으로 기록한다.
    if (!roomPlayers(room).some((remaining) => !remaining.isBot)) {
      if (room.ranked && !wasAlive) {
        const rows = game.players.map((player) => rankedRow(player.id === own.id ? own : player));
        const result = progress.recordRanked(rows.find((row) => row.id === own.id), rows, false, { level: room.botLevel });
        if (sockets.has(own.id)) send(sockets.get(own.id), { type: "match", result });
      }
      disbandRoom(room);
      return;
    }
    broadcastRoom(room);
  }

  function endGame(room, winner, reason) {
    const game = room.game;
    if (!game || game.ended) return;
    game.ended = true;
    game.outcome = winner;
    game.endedAt = Date.now();
    game.endReason = reason;
    const endKey = makeId("end");
    if (room.ranked) settleRanked(room, winner);
    if (game.commander) ai.finish(game.commander, game);
    for (const player of [...game.players, ...(game.absentees || [])]) {
      const won = (player.role === "mafia" && winner === "mafia") || (player.role === "citizen" && winner === "citizen");
      const identity = player.rankingKey || player.id;
      const earned = won ? (winner === "mafia" ? 100 : 20) : 0;
      if (player.isBot) { player.score = (player.score || 0) + earned; continue; }
      if (room.story) continue;
      addScore(identity, player.nickname, earned, `${endKey}:${identity}`);
      player.score = scoreOf(identity);
      scoreProfiles.set(identity, { nickname: player.nickname, avatarUrl: player.avatarUrl || null });
      tally(game, player, "play");
      if (won) for (const event of ["win", `win_${winner}`]) tally(game, player, event);
      if (won && winner === "citizen" && player.alive) tally(game, player, "survive");
    }
    broadcastRanking();
    // 자리를 이어받았던 봇은 판이 끝나면 방에서 나간다.
    for (const member of [...room.members.values()]) if (member.standIn) room.members.delete(member.id);
    for (const member of room.members.values()) if (!member.isBot) appendAudit({ playerId: member.id, nickname: member.nickname, rankingKey: member.rankingKey }, "game.finish", room.id);
    broadcastRoom(room);
  }
  function checkTeamVictory(room, trigger) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "live") return false;
    const living = livingPlayers(game);
    const mafiaCount = living.filter((player) => player.role === "mafia").length;
    // 스토리에서 곧 다시 일어날 주인공은 아직 살아 있는 것으로 센다.
    const citizenCount = living.length - mafiaCount + Number(storyHeroRising(room));
    if (!mafiaCount) {
      endGame(room, "citizen", trigger || "모든 마피아가 탈락해 시민 팀이 승리했습니다.");
      return true;
    }
    if (mafiaCount >= citizenCount) {
      endGame(room, "mafia", trigger || "생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.");
      return true;
    }
    return false;
  }
  // 랜덤 직업은 게임이 시작될 때만 뽑는다. 대기실의 선택은 그대로 두어 다음 판에도 다시 섞인다.
  // 스토리 모드에서 배운 직업. 실버까지의 봇은 이 직업을 주로 골라서, 배운 것을 실전에서 바로 만나게 한다.
  const LEARNED_JOB_CHANCE = 0.7;
  function learnedJobs(room) {
    if ((room.ranked ? room.botLevel : ROOM_BOT_LEVEL) > 1) return [];
    return [...new Set(roomPlayers(room).filter((member) => !member.isBot).flatMap((member) => sockets.get(member.id)?.session?.learnedJobs || []))];
  }
  function drawRandomJobs(room) {
    const members = roomPlayers(room);
    const drawing = members.filter((member) => room.randomJobs || member.randomJob);
    const chosen = new Set(members.filter((member) => !drawing.includes(member)).map((member) => member.jobId));
    const openJobs = new Set([...UNIQUE_JOB_IDS].filter((jobId) => !room.bannedJobs?.has(jobId) && !chosen.has(jobId)));
    const drawn = new Map();
    const learned = learnedJobs(room);
    for (const member of shuffle(drawing)) {
      const known = member.isBot && Math.random() < LEARNED_JOB_CHANCE ? learned.filter((jobId) => openJobs.has(jobId)) : [];
      const jobId = known.length ? randomOf(known) : randomOf(["civilian", ...openJobs]);
      drawn.set(member.id, jobId);
      if (jobId !== "civilian") openJobs.delete(jobId);
    }
    return drawn;
  }
  // 가장 높은 티어의 판에는 더 똑똑한 봇이 없으므로 난입하지 않는다.
  function inviteBoss(room, members) {
    const bots = members.filter((member) => member.isBot && !member.bossStage);
    if (room.botLevel < BOSS_LEAST_LEVEL || room.botLevel >= TIERS.length - 1 || !bots.length || members.some((member) => member.bossStage) || Math.random() >= BOSS_CHANCE) return;
    const boss = randomOf(bots);
    boss.bossStage = BOSS_STAGES[room.botLevel + 1];
    boss.nickname = STORY.at(STORY.WORLDS.classic.boss[boss.bossStage][0]);
  }
  function newGame(room) {
    const members = roomPlayers(room);
    if (members.length < 3 || !members.some((member) => !member.isBot)) actionError("게임을 시작하려면 사람 1명을 포함해 3명 이상이 필요합니다.");
    const minimumPlayersForMafiaCount = room.mafiaCount > 1 ? room.mafiaCount * 5 : 3;
    if (members.length < minimumPlayersForMafiaCount) actionError(`마피아 ${room.mafiaCount}명 설정은 참가자 ${minimumPlayersForMafiaCount}명부터 시작할 수 있습니다.`);
    if (room.ranked) inviteBoss(room, members);
    const randomJobs = drawRandomJobs(room);
    const now = Date.now();
    const occupiedCoordinates = new Set();
    const startPoints = spreadStartPoints(members.length, occupiedCoordinates);
    // 랭킹전에서 고른 시작 위치. 고르지 않은 사람은 아무 데서나 시작한다.
    members.forEach((member, index) => { if (member.start) startPoints[index] = { ...member.start }; });
    const players = members.map((member, index) => {
      const controlMode = member.isBot ? "manual" : member.controlMode === "manual" ? "manual" : "beginner";
      return {
        ...member, jobId: randomJobs.get(member.id) || member.jobId, role: "citizen", alive: true, spectating: false,
        controlMode,
        assistantPersonality: member.isBot ? null : randomOf(Object.keys(BotEngine.personalities)),
        assistantStatus: member.isBot ? "" : controlMode === "beginner" ? "상황을 살피는 중" : "직접 조작 중",
        assistantActionSeq: 0,
        assistantPendingAction: null,
        assistantNextActionAt: member.isBot || controlMode === "manual" ? 0 : now + randomInt(9_000, 16_000),
      assistantManualOverrideUntil: 0,
      assistantGoalId: null,
      assistantGoalStartedAt: 0,
      assistantRestaurantTargetBonus: 0,
      assistantPrayerTargetCycles: 0,
      assistantLastPrayerAt: 0,
      assistantTargetId: null,
      assistantAttackAt: 0,
      assistantNextAssassinationAt: 0,
      assistantNextSabotageAt: 0,
      assistantWitnessIds: [],
      blocks: new Set(), score: scoreOf(member.rankingKey || member.id), rankingKey: member.rankingKey || member.id, activePersonaId: member.id, ownedPersonaIds: [member.id],
      position: startPoints[index], visionRange: randomInt(10, 30), facing: randomOf(["north", "east", "south", "west"]),
      transit: null, lastMovedAt: now, teleportReadyAt: now + TELEPORT_COOLDOWN_MS,
      tireChanges: 0, soupBloodBonus: 0, locationSampleIntervalMs: LOCATION_SAMPLE_INTERVAL_MS,
      nextLocationSnapshotAt: now + LOCATION_SAMPLE_INTERVAL_MS, prayerHoldStartedAt: 0, prayerLastHeartbeatAt: 0, prayerLastRewardAt: 0, prayerRewardCycles: 0,
      lastCivicFacilityCompletion: null,
      agitatorReadyAt: now, socialDeleteReadyAt: now, transitStopReadyAt: now,
      powerWorkerHackReadyAt: now + 600_000,
      jobReadyAt: now, jobUsesLeft: JOB_USES[randomJobs.get(member.id) || member.jobId] ?? null,
      jailedUntil: 0, hiddenUntil: 0, herbs: [], nextHerbAt: now + randomInt(8_000, 20_000),
      illusion: null, collection: [], collectReadyAt: now, summonReadyAt: now, moveSpots: [], moveCounts: { flash: 0, kick: 0, stomp: 0 }, nextMoveSpotAt: now + randomInt(8_000, 20_000), coins: 0, coinUseAt: 0, stationUntil: 0, broadcastUntil: 0, privateNotices: [], unmaskedMafiaIds: [],
      botNextActionAt: member.isBot ? now + randomInt(12_000, 24_000) : 0,
      botNextAssassinationAt: 0,
      botNextSabotageAt: 0,
      botDisguiseNextAt: now + randomInt(120_000, 240_000),
      botFacilityTargetId: null,
      botUpgradeTargetId: null,
      botUpgradeRequestedBy: null,
      botUpgradeNextAt: member.isBot ? now + randomInt(90_000, 180_000) : 0,
      botUpgradeHelpNextAt: member.isBot ? now + randomInt(150_000, 300_000) : 0,
      botUpgradeHelpPending: false,
      botPrayerTargetCycles: 0,
      botNextChatAt: member.isBot ? now + randomInt(24_000, 48_000) : 0,
      botNextProposalAt: member.isBot ? now + randomInt(150_000, 300_000) : 0,
      botNextVoteChatAt: member.isBot ? now + randomInt(18_000, 36_000) : 0,
      botSearchResults: [],
      positionHistory: [],
      bloodRisk: 0, lastCrimePosition: null, lastBloodPostAt: 0,
      skill: member.isBot ? botSkill(room, member) : AUTO_SKILL,
      };
    });
    for (const player of players) {
      player.positionHistory.push({ at: now, position: { ...player.position } });
      player.nextLocationSnapshotAt = now + locationSnapshotIntervalMs(players, player);
    }
    const mafiaCount = Math.min(maxMafiaCount(players.length), Math.max(1, room.mafiaCount || 1));
    const mafias = room.story ? players.filter((player) => player.storyMafia) : shuffle(players).slice(0, mafiaCount);
    const mafiaIds = mafias.map((mafia) => mafia.id);
    for (const mafia of mafias) {
      mafia.role = "mafia";
      if (mafia.isBot) mafia.botNextActionAt = now + randomInt(5_000, 10_000);
      if (mafia.isBot || mafia.controlMode === "beginner") {
        mafia.botNextAssassinationAt = now + randomInt(75_000, 150_000);
        mafia.botNextSabotageAt = now + randomInt(420_000, 540_000);
        mafia.assistantNextAssassinationAt = mafia.botNextAssassinationAt;
        mafia.assistantNextSabotageAt = mafia.botNextSabotageAt;
      }
    }
    const totalDuration = room.durationMinutes * 60;
    const duration = totalDuration;
    const restroomCoordinates = new Set(occupiedCoordinates);
    const restrooms = Array.from({ length: 30 }, (_, index) => ({ id: `WC-${String(index + 1).padStart(2, "0")}`, ...randomWorldPoint(restroomCoordinates) }));
    const civicFacilityCoordinates = new Set(restroomCoordinates);
    const civicFacilities = structuredClone(room.prep?.places) || makeCivicPlaces(civicFacilityCoordinates);
    room.mafiaCount = mafiaCount;
    if (room.ranked) for (const player of players) player.mmr = rankedMmr(room, player);
    const game = {
      counted: !room.story && players.length >= MISSION_LEAST_PLAYERS,
      players, mafiaId: mafiaIds[0], mafiaIds, mafiaCount,
      bystanderCount: 150_000, bystanderSeed: hash32(`${room.id}:${now}`), bystanderDeaths: new Set(), restrooms, mapPointsSentTo: new Set(),
      facilities: { ...structuredClone(FIXED_FACILITIES), ...civicFacilities },
      revealedMafiaIds: new Set(),
      powerActiveUntil: 0, powerReadyAt: now, waterActiveUntil: 0, waterReadyAt: now,
      pinnedChatMessage: null,
      facilityTasks: [], civicFacilityTasks: new Map(), socialFeed: [], socialPending: [], locationSubscriptions: new Map(), subscriptionAlerts: new Map(), witnessSequence: 0, nextVehicleId: 0,
      botIncidentLocations: [], bystanderWitnesses: new Map(), botNextVoteProposalAt: now + BOT_MIN_VOTE_AGE_MS,
      botNextAmbientChatAt: now + randomInt(24_000, 42_000), botNextVoteChatAt: now + randomInt(18_000, 36_000),
      botInteractionSeenIds: new Set(), botInteractionQueue: [], botNextInteractionAt: now + randomInt(8_000, 14_000),
      assistantNextProposalAt: now + randomInt(150_000, 240_000),
      botFacilityRequests: new Map(),
      botNextFacilityRequestAt: now + randomInt(45_000, 90_000),
      lastHumanChatAt: 0, humanChatCount: 0,
      nextLocationSnapshotAt: now + LOCATION_SAMPLE_INTERVAL_MS,
      agitatorZone: null, agitatorZones: [], transitPausedUntil: 0,
      crowds: [], bombs: [], watchedCells: [], groundSeal: null, tileShuffle: null, buildingsOffUntil: 0, ticTacToe: null,
      phase: "live", startedAt: now, liveStartedAt: now, endsAt: now + totalDuration * 1000, duration,
      messages: [{ id: makeId("msg"), system: true, text: "게임이 시작되었습니다.", at: now }],
      deaths: [], profileChatConstraints: new Map(), voteChat: [],
      voteState: { attemptsUsed: 0, maxAttempts: 2 + 2 * (mafiaCount - 1), status: "idle", draft: null, ballots: new Map(), approvals: new Set(), eligibleVoterIds: [], startedAt: 0, lastStartedAt: 0, endsAt: 0, proposalEndsAt: 0, lastResult: null },
      ended: false, outcome: null,
    };
    // 마스터 티어 판에는 AI 하나가 들어와 모든 봇을 지휘한다.
    if (ai && room.botLevel >= TIERS.length - 1) Object.assign(game, { commander: ai.open(aiWorld), deeds: new Map(), prepLog: room.prep ? prepLogOf(room, members, startPoints) : [] });
    if (room.planner?.play) followRecords(game, room.planner.play, now);
    room.game = game;
    const host = room.members.get(room.hostId);
    appendAudit({ playerId: host?.id, nickname: host?.nickname, rankingKey: host?.rankingKey }, "game.start", room.id);
    broadcastRoom(room);
  }

  // 마스터 바로 아래 티어의 봇은 마스터 판에서 이긴 쪽의 기록을 따라 암살과 투표 제안의 때, 들를 시설을 정한다.
  function followRecords(game, play, now) {
    game.recorded = play;
    const about = (seconds) => Math.round(seconds * 1000 * (0.8 + Math.random() * 0.4));
    for (const bot of game.players) {
      if (!bot.isBot) continue;
      if (bot.role === "mafia") { if (play.kill) bot.botNextAssassinationAt = now + about(play.kill); }
      else if (play.propose) bot.botNextProposalAt = now + about(play.propose);
    }
  }

  function livingPlayers(game) { return game.players.filter((player) => player.alive); }
  // 투표를 여는 데 필요한 찬성 수. 시작한 인원이 아니라 지금 살아 있는 사람 5명 중 2명꼴이다.
  function voteQuorum(game) { return Math.max(1, Math.ceil(livingPlayers(game).length * 2 / 5)); }
  function textLength(text) {
    if (typeof Intl.Segmenter === "function") return [...new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text)].length;
    return Array.from(text).length;
  }
  function locationLabel(point) {
    const region = worldRegion(point);
    const dongIndex = GANGNAM_DONG_GRID[region.y]?.[region.x] ?? 0;
    const dong = GANGNAM_LEGAL_DONGS[dongIndex] || GANGNAM_LEGAL_DONGS[0];
    return `강남구 ${dong} ${String(region.x + 1).padStart(2, "0")}-${String(region.y + 1).padStart(2, "0")}`;
  }
  function nearbyBystanders(game, point, radius = 20, limit = 24) {
    const cellSize = 50;
    const minimumCellX = Math.max(0, Math.floor((point.x - radius) / cellSize));
    const maximumCellX = Math.min(WORLD_SIZE / cellSize - 1, Math.floor((point.x + radius) / cellSize));
    const minimumCellY = Math.max(0, Math.floor((point.y - radius) / cellSize));
    const maximumCellY = Math.min(WORLD_SIZE / cellSize - 1, Math.floor((point.y + radius) / cellSize));
    const results = [];
    for (let cellY = minimumCellY; cellY <= maximumCellY; cellY += 1) {
      for (let cellX = minimumCellX; cellX <= maximumCellX; cellX += 1) {
        const random = seededRandom((game.bystanderSeed ^ Math.imul(cellX + 1, 0x9e3779b1) ^ Math.imul(cellY + 1, 0x85ebca77)) >>> 0);
        const crowd = (game.crowds || []).find((item) => item.x === Math.floor(cellX / 10) && item.y === Math.floor(cellY / 10));
        const count = 10 + (random() < .4167 ? 1 : 0) + Math.round((crowd?.count || 0) / 100);
        for (let index = 0; index < count; index += 1) {
          // Seeded by match/cell, so each bystander keeps this spawn coordinate for the whole match.
          const position = {
            x: cellX * cellSize + 1 + random() * (cellSize - 2),
            y: cellY * cellSize + 1 + random() * (cellSize - 2),
          };
          const id = `npc_${game.startedAt}_${cellX}_${cellY}_${index}`;
          if (game.bystanderDeaths.has(id)) continue;
          const distance = distanceBetween(point, position);
          if (distance <= radius) results.push({ id, nickname: "행인", position, distance: Math.round(distance * 10) / 10 });
        }
      }
    }
    return results.sort((a, b) => a.distance - b.distance).slice(0, limit);
  }
  function findBystander(game, id, point, radius = 20) {
    return nearbyBystanders(game, point, radius, 64).find((bystander) => bystander.id === id) || null;
  }
  function rememberBystanderWitness(game, bystander, kind, now) {
    game.bystanderWitnesses ||= new Map();
    const existing = game.bystanderWitnesses.get(bystander.id);
    if (existing && now - existing.witnessedAt < 20_000) return false;
    game.bystanderWitnesses.set(bystander.id, {
      id: bystander.id, position: { ...bystander.position }, kind, witnessedAt: now, expiresAt: now + 180_000,
    });
    if (game.bystanderWitnesses.size > 500) {
      const oldestId = [...game.bystanderWitnesses.values()].sort((a, b) => a.witnessedAt - b.witnessedAt)[0]?.id;
      if (oldestId) game.bystanderWitnesses.delete(oldestId);
    }
    return true;
  }
  function queueSocialPost(game, { authorId = null, controllerId = null, personaId = authorId, bystanderId = null, author = "행인", displayAuthor = null, displayAvatarUrl = null, text, x, y, kind = "post" }, now = Date.now()) {
    // 행인은 휴대폰을 꺼내 글을 쓴다. 그 사이에 목격자를 막으면 제보가 올라오지 않는다.
    // 살아 있는 시민 SNS관리자가 있으면 행인의 제보가 1초 빨리 올라온다.
    const hurried = game.players.some((player) => player.alive && player.role === "citizen" && player.jobId === "social_admin") ? 1_000 : 0;
    const delay = bystanderId ? randomInt(WITNESS_REPORT_MIN_MS, WITNESS_REPORT_MAX_MS) - hurried : randomInt(200, 1_000);
    game.socialPending.push({
      dueAt: now + delay,
      post: { id: makeId("social"), authorId, controllerId, personaId, bystanderId, author, displayAuthor, displayAvatarUrl, text: cleanText(text, 240), x, y, location: locationLabel({ x, y }), kind, at: now + delay, seenAt: now },
    });
  }
  // 능력을 쓴 일은 SNS에 이름 없이 올라온다. 5분도 안 되어 다시 쓸 수 있는 능력(사칭, 정치인, SNS관리자, 봄버, 차원 교환자)은 올리지 않고 당한 사람에게만 알린다.
  function queueSkillNotice(game, text, point, now = Date.now()) {
    queueSocialPost(game, { author: "시스템", text, ...point, kind: "skill" }, now);
  }
  // 스킬 알림은 상관있는 사람에게만 뜬다. 스킬에 당한 사람(told)에게는 각 능력이 따로 알리고, 여기서는 나머지를 맡는다.
  // everyone: 지도에 공개되고 오래 기다려야 쓰는 큰 필드 스킬이라 살아 있는 모두에게 알린다.
  // 지도에 보이는 다른 스킬은 알림 설정에 그 칸을 넣어 둔 사람에게만 알린다. 함께 고른 참가자가 누구인지는 따지지 않는다.
  // inDark: 정전 중에도 시민의 지도에 보이는 스킬
  function alertFieldSkill(game, actor, text, cells, now, { told = () => false, everyone = false, inDark = false } = {}) {
    const dark = game.powerActiveUntil > now && !inDark;
    for (const player of livingPlayers(game)) {
      if (player.id === actor.id || told(player)) continue;
      const rules = dark && player.role === "citizen" ? [] : game.locationSubscriptions?.get(player.id) || [];
      const cell = cells.find((item) => rules.some((rule) => rule.cells.some((watched) => watched.x === item.x && watched.y === item.y)));
      if (cell) {
        const alerts = game.subscriptionAlerts.get(player.id) || [];
        addWatchAlert(alerts, { kind: "skill", cellX: cell.x, cellY: cell.y, ...cellCenter(cell), text }, now);
        game.subscriptionAlerts.set(player.id, alerts);
      }
      if (everyone) tellPlayer(player, text, now);
      else if (cell) tellPlayer(player, `알림 설정한 ${cell.x + 1}-${cell.y + 1}칸: ${text}`, now);
    }
  }
  function playerCanSee(observer, point, game, now = Date.now()) {
    if (!observer?.alive || distanceBetween(observer.position, point) > (game.powerActiveUntil > now ? 5 : observer.visionRange)) return false;
    const dx = point.x - observer.position.x;
    const dy = point.y - observer.position.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return true;
    const facing = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }[observer.facing] || [0, 1];
    return (dx * facing[0] + dy * facing[1]) / distance >= .5;
  }
  function queueAssassinationWitnesses(game, mafia, target, now) {
    const point = { ...target.position };
    for (const observer of game.players) {
      if (observer.id === mafia.id || observer.id === target.id || !playerCanSee(observer, point, game, now)) continue;
      queueSocialPost(game, { authorId: observer.id, personaId: observer.id, author: observer.nickname, text: "이 좌표에서 참가자 한 명이 암살당하는 장면을 목격했습니다.", ...point, kind: "witness" }, now);
    }
    const density = bystanderDensity(game, point);
    const [minimumSight, maximumSight] = bystanderSight(game, point, now);
    const expectedWitnesses = density * Math.PI * expectedSquaredVisionRadius(minimumSight, maximumSight) / 3;
    const witnessCount = Math.min(8, poissonSample(expectedWitnesses));
    const visibleBystanders = nearbyBystanders(game, point, maximumSight, 64)
      .filter((bystander) => bystander.distance <= randomInt(minimumSight, maximumSight));
    for (const bystander of shuffle(visibleBystanders).slice(0, witnessCount)) {
      if (!rememberBystanderWitness(game, bystander, "witness", now)) continue;
      game.witnessSequence += 1;
      queueSocialPost(game, {
        bystanderId: bystander.id,
        author: `행인 ${String(game.witnessSequence).padStart(4, "0")}`,
        text: "이 근처에서 참가자 한 명이 암살당하는 장면을 목격했습니다.",
        ...bystander.position, kind: "witness",
      }, now);
    }
  }
  function captureBotWitnessPursuit(game, mafia, crimePosition, now) {
    if (!mafia || !(mafia.isBot || mafia.controlMode === "beginner")) return;
    mafia.botWitnessPursuitIds = [...(game.bystanderWitnesses?.values() || [])]
      .filter((witness) => witness.kind === "witness" && witness.witnessedAt === now
        && !game.bystanderDeaths.has(witness.id) && distanceBetween(witness.position, crimePosition) <= 120)
      .sort((first, second) => distanceBetween(first.position, crimePosition) - distanceBetween(second.position, crimePosition))
      .map((witness) => witness.id);
    if (!mafia.isBot) mafia.assistantWitnessIds = [...mafia.botWitnessPursuitIds];
  }
  function queueBloodSightings(game, mafia, now) {
    if (!mafia.bloodRisk || isHidden(mafia, now)) return;
    const sightingText = mafia.transit
      ? `대중교통 ${mafia.transit.id}에서 옷에 혈흔이 묻은 사람을 봤습니다.`
      : `${locationLabel(mafia.position)}에서 옷에 혈흔이 묻은 사람을 봤습니다.`;
    for (const observer of game.players) {
      if (!observer.alive || observer.role === "mafia" || observer.id === mafia.id) continue;
      if (!playerCanSee(observer, mafia.position, game, now)) continue;
      observer.lastBloodNoticeByMafia ||= Object.create(null);
      if (now - Number(observer.lastBloodNoticeByMafia[mafia.id] || 0) < 20_000) continue;
      observer.lastBloodNoticeByMafia[mafia.id] = now;
      if (randomInt(1, 100) > mafia.bloodRisk) continue;
      queueSocialPost(game, {
        authorId: observer.id, author: observer.nickname,
        text: sightingText,
        ...mafia.position, kind: "blood",
      }, now);
    }
    if (now - Number(mafia.lastBystanderBloodNoticeAt || 0) < 20_000) return;
    mafia.lastBystanderBloodNoticeAt = now;
    const density = bystanderDensity(game, mafia.position);
    const [minimumSight, maximumSight] = bystanderSight(game, mafia.position, now);
    const expectedSightings = density * Math.PI * expectedSquaredVisionRadius(minimumSight, maximumSight) / 3;
    const sightings = Math.min(8, poissonSample(expectedSightings));
    const visibleBystanders = nearbyBystanders(game, mafia.position, maximumSight, 64)
      .filter((bystander) => bystander.distance <= randomInt(minimumSight, maximumSight) && randomInt(1, 100) <= mafia.bloodRisk);
    for (const bystander of shuffle(visibleBystanders).slice(0, sightings)) {
      if (!rememberBystanderWitness(game, bystander, "blood", now)) continue;
      game.witnessSequence += 1;
      queueSocialPost(game, {
        bystanderId: bystander.id,
        author: `행인 ${String(game.witnessSequence).padStart(4, "0")}`,
        text: sightingText,
        ...bystander.position, kind: "blood",
      }, now);
    }
  }
  function stopTransitAtCurrentPosition(game, player, now = Date.now()) {
    const transit = player.transit;
    if (!transit) return false;
    let reachedDestination = false;
    if (transit.direction === "route" && transit.destination) {
      const pausedUntil = Number(game.transitPausedUntil || 0);
      if (now >= pausedUntil) {
        const lastProgressAt = Number(transit.lastProgressAt || now);
        const elapsed = Math.max(0, now - lastProgressAt);
        const dx = Number(transit.destination.x) - Number(player.position.x);
        const dy = Number(transit.destination.y) - Number(player.position.y);
        const distance = Math.hypot(dx, dy);
        const travelDistance = elapsed * TRANSIT_STEP_METERS / transitInterval(player);
        if (distance <= travelDistance) {
          player.position = { ...transit.destination };
          reachedDestination = true;
        } else if (elapsed > 0 && distance > 0) {
          player.position = {
            x: Math.min(WORLD_SIZE, Math.max(0, player.position.x + dx / distance * travelDistance)),
            y: Math.min(WORLD_SIZE, Math.max(0, player.position.y + dy / distance * travelDistance)),
          };
          player.facing = Math.abs(dx) > Math.abs(dy) ? (dx >= 0 ? "east" : "west") : (dy >= 0 ? "south" : "north");
        }
      }
    }
    player.transit = null;
    player.lastMovedAt = now;
    player.lastTransitArrival = { at: now, position: { ...player.position }, earlyExit: !reachedDestination };
    if (player.role === "mafia") queueBloodSightings(game, player, now);
    return true;
  }
  function assignTransitDirection(game, player, direction, now = Date.now()) {
    const vectors = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
    if (!vectors[direction] || frozenUntil(game, player, now)) { player.transit = null; return; }
    if (player.transit?.direction === direction) return;
    const nextMoveAt = nextTransitMoveAt(game, player, now);
    player.transit = { id: player.transit?.id || `BUS-${String(++game.nextVehicleId).padStart(2, "0")}`, direction, nextMoveAt };
  }
  function assignBotTransitDestination(game, player, now = Date.now()) {
    if (frozenUntil(game, player, now)) return;
    const angle = Math.random() * Math.PI * 2;
    const distance = randomInt(500, 2_000);
    const destination = {
      x: Math.round(Math.max(0, Math.min(WORLD_SIZE, player.position.x + Math.cos(angle) * distance))),
      y: Math.round(Math.max(0, Math.min(WORLD_SIZE, player.position.y + Math.sin(angle) * distance))),
    };
    player.transit = {
      id: player.transit?.id || `BUS-${String(++game.nextVehicleId).padStart(2, "0")}`,
      direction: "route", destination,
      nextMoveAt: player.transit?.direction === "route" ? player.transit.nextMoveAt : nextTransitMoveAt(game, player, now),
      lastProgressAt: now,
    };
  }
  // 사칭은 살아 있는 사람의 이름과 사진만 빌려 채팅한다. 위치는 바뀌지 않고, 상대가 탈락하면 풀린다.
  function startImpersonation(game, actor, target, now) {
    stopImpersonation(game, actor);
    actor.possessedBodyId = target.id;
    target.possessedById = actor.id;
    tellPlayer(target, "누군가 내 이름과 사진으로 채팅하기 시작했습니다.", now);
  }
  function stopImpersonation(game, actor) {
    const target = actor?.possessedBodyId ? gamePlayer(game, actor.possessedBodyId) : null;
    if (target?.possessedById === actor.id) target.possessedById = null;
    if (actor) actor.possessedBodyId = null;
  }
  function clearPossession(game, player) {
    stopImpersonation(game, player);
    if (player?.possessedById) stopImpersonation(game, gamePlayer(game, player.possessedById));
    if (player) player.possessedById = null;
  }
  function impersonatedBy(game, actor) {
    return actor?.alive && actor.possessedBodyId ? gamePlayer(game, actor.possessedBodyId) || null : null;
  }
  // 탈락하면 타고 있던 버스와 하던 일도 끝난다.
  function eliminate(game, player) {
    clearPossession(game, player);
    player.alive = false;
    player.spectating = true;
    player.transit = null;
    player.lastTransitArrival = null;
    player.prayerHoldStartedAt = 0;
    game.civicFacilityTasks?.delete(player.id);
    game.facilityTasks = game.facilityTasks.filter((task) => task.actorId !== player.id);
    // 이 사람을 구독해서 지도에 찍힌 핀도 지운다. 알림 글은 남는다.
    for (const alerts of game.subscriptionAlerts?.values() || []) for (const alert of alerts) {
      if (alert.kind !== "location" || alert.targetId !== player.id) continue;
      delete alert.x;
      delete alert.y;
    }
  }
  // 전력·상수도·화장실 작업은 서로 막지 않는다. 다만 한 사람은 한 번에 한 가지만 한다(원거리 해킹은 몸이 묶이지 않는다).
  function facilityTaskAt(game, facilityId) { return game.facilityTasks.find((task) => task.facilityId === facilityId) || null; }
  function ownFacilityTask(game, playerId) { return game.facilityTasks.find((task) => task.actorId === playerId && !task.remote) || null; }
  function taskPlace(game, task) { return game.facilities[task.facilityId] || game.restrooms.find((item) => item.id === task.facilityId); }
  // 작업을 마치기 전에 자리를 벗어나면 바로 취소한다. 시설은 다시 쓸 수 있게 돌려놓는다. 멀리서 하는 해킹은 자리가 없다.
  function cancelLeftTasks(game, now) {
    const left = game.facilityTasks.filter((task) => {
      const actor = gamePlayer(game, task.actorId);
      return !task.remote && !(actor?.alive && distanceBetween(actor.position, taskPlace(game, task)) <= 10);
    });
    if (!left.length) return false;
    game.facilityTasks = game.facilityTasks.filter((task) => !left.includes(task));
    for (const task of left) {
      if (task.action === "power.hack") game.powerReadyAt = now;
      if (task.action === "water.shut") game.waterReadyAt = now;
      const actor = gamePlayer(game, task.actorId);
      if (actor?.alive) tellPlayer(actor, LEFT_TASK_NOTICES[task.action], now);
    }
    return true;
  }
  function pendingHack(game) { return game.facilityTasks.find((task) => task.action === "power.hack") || null; }
  function requireBuildings(game, now = Date.now()) {
    if (buildingsOff(game, now)) actionError(`천공의 초월자가 모든 건물을 멈췄습니다. ${Math.ceil((game.buildingsOffUntil - now) / 1000)}초 뒤에 쓸 수 있습니다.`);
  }
  // 씻기 전까지는 암살할 때마다 피가 쌓인다. 순두부와 약초를 먹은 사람을 암살하면 더 묻는다.
  function addBlood(mafia, target = null) {
    mafia.bloodRisk = Math.min(100, Number(mafia.bloodRisk || 0) + randomInt(5, 25) + Math.max(0, Number(target?.soupBloodBonus || 0)));
  }
  // 1%에 0.1초. 가득 묻어도 10초면 씻는다.
  function bloodCleaningDurationMs(bloodRisk) {
    const percent = Math.max(0, Math.min(100, Number(bloodRisk) || 0));
    return Math.round(percent * 100);
  }
  function beginCitizenFacilityTask(room, actor, action, now = Date.now()) {
    const game = room.game;
    if (!actor?.alive || actor.role !== "citizen") actionError("시민만 시설 강화를 사용할 수 있습니다.");
    const facilityId = action === "garage.tire" ? "garage" : action === "restaurant.soup" ? "restaurant" : null;
    const facility = facilityId ? game.facilities[facilityId] : null;
    if (!facility) actionError("시설을 확인할 수 없습니다.");
    requireBuildings(game, now);
    if (distanceBetween(actor.position, facility) > 10) actionError("시설에 더 가까이 가 주세요.");
    const tasks = game.civicFacilityTasks || (game.civicFacilityTasks = new Map());
    if (tasks.has(actor.id)) actionError("진행 중인 작업을 마친 뒤 다시 시도해 주세요.");
    actor.transit = null;
    if (action === "restaurant.soup") {
      if (Number(actor.soupReadyAt || 0) > now) actionError(`${Math.ceil((actor.soupReadyAt - now) / 1000)}초 뒤에 다시 먹을 수 있습니다.`);
      actor.soupReadyAt = now + SOUP_REFILL_MS;
      actor.soupBloodBonus = Math.min(100, Math.max(0, Number(actor.soupBloodBonus || 0)) + 1);
      actor.lastCivicFacilityCompletion = { action, at: now };
      tally(game, actor, "soup");
      return;
    }
    tasks.set(actor.id, { action, facilityId, completesAt: now + 4_000 });
  }
  function beginFacilityTask(room, actor, action, now = Date.now()) {
    const game = room.game;
    requireBuildings(game, now);
    const isMafia = actor.role === "mafia";
    const atPowerFacility = distanceBetween(actor.position, game.facilities.power) <= 10 && game.powerReadyAt <= now;
    const remotePowerManagerHack = action === "power.hack" && actor.jobId === "power_worker" && isMafia && !atPowerFacility;
    if (action === "power.repair" && actor.jobId === "power_worker") {
      const hack = pendingHack(game);
      if (game.powerActiveUntil <= now && !hack) actionError("복구할 전력 장애가 없습니다.");
      game.powerActiveUntil = 0;
      game.facilityTasks = game.facilityTasks.filter((task) => task !== hack);
      queueSocialPost(game, { author: "시스템", text: hack ? "전력관리자가 전력 해킹을 중단했습니다." : "전력관리자가 전력 시설을 즉시 복구했습니다.", ...game.facilities.power, kind: "facility" }, now);
      return;
    }
    if (action === "power.hack") {
      if (!isMafia) actionError("마피아만 전력 해킹을 시작할 수 있습니다.");
    } else if (action === "water.shut") {
      if (isMafia) actionError("시민만 상수도 차단을 시작할 수 있습니다.");
    } else if (action === "power.repair") {
      if (isMafia) actionError("시민 또는 전력관리자만 전력 시설을 복구할 수 있습니다.");
    } else actionError("시설 행동을 확인할 수 없습니다.");
    const facility = action.startsWith("water") ? game.facilities.water : game.facilities.power;
    if (distanceBetween(actor.position, facility) > 10 && !remotePowerManagerHack) actionError("시설에 더 가까이 가 주세요.");
    if (action === "power.hack" && game.powerActiveUntil > now) actionError("전력 시설이 이미 해킹되었습니다.");
    if (action === "power.hack" && remotePowerManagerHack && Number(actor.powerWorkerHackReadyAt || 0) > now) actionError("전력관리자 원거리 해킹 대기 중입니다.");
    if (action === "power.hack" && !remotePowerManagerHack && game.powerReadyAt > now) actionError("전력 시설 해킹 대기 중입니다.");
    if (action === "power.repair" && game.powerActiveUntil <= now) actionError("복구할 전력 장애가 없습니다.");
    if (action === "water.shut" && (game.waterActiveUntil > now || game.waterReadyAt > now)) actionError("상수도 시설을 다시 사용할 수 없습니다.");
    if (!remotePowerManagerHack && ownFacilityTask(game, actor.id)) actionError("진행 중인 작업을 마친 뒤 다시 시도해 주세요.");
    if (facilityTaskAt(game, facility.id)) actionError("다른 사람이 이 시설에서 작업하고 있습니다.");
    if (!remotePowerManagerHack) actor.transit = null;
    game.facilityTasks.push({ actorId: actor.id, action, facilityId: facility.id, completesAt: now + (action === "power.repair" ? 6000 : 9000), remote: remotePowerManagerHack });
    if (action === "power.hack" && remotePowerManagerHack) actor.powerWorkerHackReadyAt = now + 600_000;
    else if (action === "power.hack") game.powerReadyAt = now + 180_000;
    if (action === "water.shut") game.waterReadyAt = now + 180_000;
  }
  // 남은 시간 안에 이기려면 얼마나 자주 움직여야 하는지 계산한다. 시간이 넉넉하면 천천히, 급하면 서두른다.
  function botKillPace(game, now, mafia = null) {
    if (mafia?.isBot && game.recorded?.gap) return Math.round(game.recorded.gap * 1000 * (0.8 + Math.random() * 0.4));
    const mafiaCount = livingPlayers(game).filter((player) => player.role === "mafia").length || 1;
    const needed = Math.max(1, livingPlayers(game).length - mafiaCount * 2);
    const window = Math.max(0, Number(game.endsAt || now) - now - 60_000);
    const pace = window * mafiaCount / needed * 0.62;
    return Math.round(Math.max(45_000, Math.min(200_000, pace)) * (0.8 + Math.random() * 0.4) * (mafia?.skill === undefined ? 1 : 1.8 - mafia.skill * 1.2));
  }
  // 암살하자마자 다른 사람과 자리를 바꾸거나 가짜 위치를 남기면 누구 짓인지 알 길이 없으므로, 차원 교환자와 환술사는 잠깐 기다려야 한다.
  function holdEscape(mafia, now) {
    if (mafia.jobId === "dimension_swapper") mafia.jobReadyAt = Math.max(Number(mafia.jobReadyAt || 0), now + SWAP_AFTER_KILL_MS);
  }
  function applyAssassination(room, mafia, target, personaId, now = Date.now()) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "live" || !mafia?.alive || mafia.role !== "mafia" || !target?.alive || target.role !== "citizen" || inStation(mafia, now)) return false;
    if (Number(target.safeUntil || 0) > now) return false;
    if (isHidden(target, now) || killGap(mafia, target, now, KILL_TRAIL_MS + KILL_CLICK_GRACE_MS) > KILL_RANGE) return false;
    eliminate(game, target);
    tally(game, mafia, "kill");
    holdEscape(mafia, now);
    // 곁에 다른 시민이 더 있으면 기다리지 않고 바로 또 암살할 수 있다. 모여 있는 편이 안전해지지 않게 한다.
    const more = peopleAround(game, mafia, now).filter((player) => player.role === "citizen");
    mafia.assassinationReadyAt = more.length ? now : now + ASSASSINATION_COOLDOWN_MS;
    if (mafia.isBot || mafia.controlMode === "beginner") {
      const nextAttack = now + botKillPace(game, now, mafia);
      mafia.botNextAssassinationAt = nextAttack;
      if (!mafia.isBot) mafia.assistantNextAssassinationAt = nextAttack;
      // 잘하는 봇은 바로 옆에 남은 사람도 노린다.
      else if (Number(mafia.skill || 0) >= 0.5 && Math.random() < mafia.skill * 0.6 && more.some((player) => distanceBetween(mafia.position, player.position) <= 60)) mafia.botNextAssassinationAt = now + randomInt(4_000, 12_000);
    }
    recordDeath(game, target.position, now, { targetId: target.id });
    const constraints = game.profileChatConstraints.get(personaId) || [];
    // 영어는 같은 말도 글자 수가 많아 두 배로 준다.
    constraints.push(crypto.randomInt(2, 11) * (languageOf(mafia.id) === "en" ? 2 : 1));
    game.profileChatConstraints.set(personaId, constraints);
    addBlood(mafia, target);
    mafia.lastCrimePosition = { ...target.position };
    queueAssassinationWitnesses(game, mafia, target, now);
    captureBotWitnessPursuit(game, mafia, target.position, now);
    announceDeath(room, target, now);
    checkTeamVictory(room, "생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.");
    return true;
  }
  // 투표로 밝혀진 마피아와 의사가 되살린 마피아는 누구인지 모두가 안다. 시민 봇도 기억한다.
  function revealMafia(game, target) {
    game.revealedMafiaIds.add(target.id);
    for (const bot of game.players) if (bot.isBot && bot.role === "citizen") BotBrain.learnMafia(bot, target.id);
  }
  function recordDeath(game, position, now, extra = {}) {
    game.deaths.push({ at: now, ...extra });
    game.botIncidentLocations.push({
      at: now, position: { ...position },
      playerPositions: game.players.map((player) => ({ id: player.id, x: player.position.x, y: player.position.y })),
    });
    if (game.botIncidentLocations.length > 30) game.botIncidentLocations.splice(0, game.botIncidentLocations.length - 30);
  }
  // 암살 소식을 채팅에 알리고, 진행 중인 투표에서 뺀다.
  function announceDeath(room, target, now, quiet = false) {
    const game = room.game;
    target.assassinatedAt = now;
    (game.killSpots ||= []).push({ id: makeId("kill"), at: now, x: target.position.x, y: target.position.y });
    game.messages.push({ id: makeId("msg"), system: true, kind: "death", victimName: target.nickname, text: `${target.nickname}님이 암살당했습니다.`, at: now, ...(quiet ? { voiceOnlyFor: target.id } : {}) });
    // 새 사건이 나면 기다리던 사람도 바로 투표를 제안할 수 있다.
    for (const player of game.players) player.proposeReadyAt = 0;
    game.botNextVoteProposalAt = Math.min(Number(game.botNextVoteProposalAt || 0), now + randomInt(20_000, 45_000));
    if (game.voteState.status === "active") {
      game.voteState.ballots.delete(target.id);
      game.voteState.eligibleVoterIds = game.voteState.eligibleVoterIds.filter((id) => id !== target.id);
      removeNomineeBallots(game.voteState, target.id);
      resolveVote(room);
    } else if (game.voteState.status === "proposal") {
      game.voteState.approvals.delete(target.id);
      if (game.voteState.approvals.size >= voteQuorum(game)) beginVote(room);
    }
  }
  function applyBystanderAssassination(room, mafia, target, personaId, now = Date.now()) {
    const game = room.game;
    if (!game || game.ended || game.phase !== "live" || !mafia?.alive || mafia.role !== "mafia" || !target?.isBystander) return false;
    if (game.bystanderDeaths.has(target.id) || distanceBetween(mafia.position, target.position) > 20) return false;
    game.bystanderDeaths.add(target.id);
    game.bystanderWitnesses?.delete(target.id);
    game.socialPending = game.socialPending.filter((item) => item.post.bystanderId !== target.id);
    holdEscape(mafia, now);
    mafia.bystanderKillReadyAt = now + BYSTANDER_KILL_COOLDOWN_MS;
    recordDeath(game, target.position, now, { targetKind: "bystander" });
    const constraints = game.profileChatConstraints.get(personaId) || [];
    // 영어는 같은 말도 글자 수가 많아 두 배로 준다.
    constraints.push(crypto.randomInt(2, 11) * (languageOf(mafia.id) === "en" ? 2 : 1));
    game.profileChatConstraints.set(personaId, constraints);
    addBlood(mafia);
    mafia.lastCrimePosition = { ...target.position };
    // 목격한 행인을 없앤 일이 다시 목격되면 끝없이 이어진다. 그래서 행인 암살은 목격 글을 남기지 않는다.
    return true;
  }
  /* ---------- 직업 능력(job.use) ---------- */

  // urgent: 바로 손쓰지 않으면 탈락하는 일이라 음성으로도 알린다.
  function tellPlayer(player, text, now = Date.now(), urgent = false) {
    if (!player) return;
    const notices = player.privateNotices ||= [];
    notices.push({ id: makeId("notice"), at: now, text, ...(urgent ? { urgent } : {}) });
    if (notices.length > 10) notices.splice(0, notices.length - 10);
  }
  function readCells(game, data, minimum, maximum, now) {
    const raw = Array.isArray(data.regions) ? data.regions : [];
    const cells = raw.map((cell) => ({ x: Number(cell?.x), y: Number(cell?.y) }))
      .filter((cell) => Number.isInteger(cell.x) && Number.isInteger(cell.y) && cell.x >= 0 && cell.x <= 11 && cell.y >= 0 && cell.y <= 11);
    const unique = [...new Map(cells.map((cell) => [`${cell.x}:${cell.y}`, cell])).values()];
    if (unique.length !== raw.length || unique.length < minimum || unique.length > maximum) {
      actionError(minimum === maximum ? `지도에서 ${minimum}칸을 골라 주세요.` : `지도에서 서로 다른 칸을 ${minimum}~${maximum}개 골라 주세요.`);
    }
    if (game.groundSeal?.until > now && unique.some((cell) => pointInCells(cellCenter(cell), game.groundSeal.cells))) actionError("봉쇄된 칸은 고를 수 없습니다.");
    return unique;
  }
  // 봉쇄되지 않은 세로 2칸 전부
  function openColumns(game, now) {
    const sealed = game.groundSeal?.until > now ? game.groundSeal.cells : [];
    return Array.from({ length: 132 }, (_, index) => [0, 1].map((step) => ({ x: index % 12, y: Math.floor(index / 12) + step })))
      .filter((cells) => !cells.some((cell) => pointInCells(cellCenter(cell), sealed)));
  }
  function readPoint(data) {
    const x = Math.trunc(Number(data.x));
    const y = Math.trunc(Number(data.y));
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > WORLD_SIZE || y < 0 || y > WORLD_SIZE) actionError("지도에서 위치를 골라 주세요.");
    return { x, y };
  }
  function readOther(game, actor, data) {
    const target = gamePlayer(game, String(data.targetId || ""));
    if (!target?.alive || target.id === actor.id) actionError("살아 있는 다른 참가자를 골라 주세요.");
    if (inStation(target)) actionError("지금 지도에 없는 사람입니다.");
    return target;
  }
  function requireFreeToMove(game, player, now) {
    const until = frozenUntil(game, player, now);
    if (until) actionError(`지금은 움직일 수 없습니다. ${Math.ceil((until - now) / 1000)}초 뒤에 풀립니다.`);
  }
  // 역할을 가리지 않는 직업 암살. 암살한 사람이 마피아면 피가 묻는다. 채팅 글자 수 제한은 남지 않는다. 승패는 부른 쪽이 한꺼번에 확인한다.
  // witnessed: 가까이 있던 사람이 목격 글을 올린다. quiet: 암살 음성을 당한 사람에게만 들려준다. 채팅 안내는 모두에게 나간다.
  function jobKill(room, target, now, killer, { witnessed = false, quiet = false } = {}) {
    const game = room.game;
    if (!target?.alive || game.ended || Number(target.safeUntil || 0) > now) return false;
    eliminate(game, target);
    recordDeath(game, target.position, now, { targetId: target.id });
    if (killer?.alive && killer.role === "mafia") addBlood(killer, target);
    if (witnessed) queueAssassinationWitnesses(game, killer, target, now);
    announceDeath(room, target, now, quiet);
    return true;
  }
  // 내가 옮긴 사람이 지금 어디 있는지는 나만 안다.
  function noticePosition(actor, target, now) {
    sight(actor, target, now);
    if (actor.isBot) BotBrain.remember(actor, [target], now, Infinity);
  }
  // 칸에 있던 사람과 시설, 화장실을 칸과 함께 옮긴다.
  function shiftTiles(game, moves, now, notice) {
    const shifted = (point) => {
      const move = moves.find(({ from }) => pointInRegion(point, from));
      return move ? { x: move.to.x * 500 + Math.min(499, point.x - move.from.x * 500), y: move.to.y * 500 + Math.min(499, point.y - move.from.y * 500) } : null;
    };
    for (const player of game.players) {
      const point = shifted(player.position);
      if (!point) continue;
      Object.assign(player, { position: point, trail: [], lastMovedAt: now });
      if (player.transit?.direction === "route") player.transit.lastProgressAt = now;
      if (player.alive) tellPlayer(player, notice, now);
    }
    for (const place of [...Object.values(game.facilities), ...game.restrooms]) Object.assign(place, shifted(place));
    game.mapPointsSentTo?.clear();
    (game.forcedMoves ||= []).push(now);
  }
  function endTileShuffle(game, now) {
    const shuffleState = game.tileShuffle;
    game.tileShuffle = null;
    if (shuffleState) shiftTiles(game, shuffleState.moves.map(({ from, to }) => ({ from: to, to: from })), now, "뒤섞인 칸이 제자리로 돌아가 나도 함께 옮겨졌습니다.");
  }
  // 칸에 걸린 다른 효과를 지우고, 그 칸의 사람을 쓴 사람만 빼고 모두 멈춘다.
  function sealGround(game, actor, cells, lasts, notice, now) {
    const outside = (item) => !pointInCells(cellCenter(item), cells);
    if (game.tileShuffle?.cells.some((cell) => !outside(cell))) endTileShuffle(game, now);
    game.agitatorZones = game.agitatorZones.filter(outside);
    game.agitatorZone = game.agitatorZones[0] || null;
    game.bombs = game.bombs.filter(outside);
    game.crowds = game.crowds.filter(outside);
    game.watchedCells = game.watchedCells.filter(outside);
    game.groundSeal = { ownerId: actor.id, cells, until: now + lasts };
    for (const player of livingPlayers(game)) {
      if (player.id === actor.id || inStation(player, now) || !pointInCells(player.position, cells)) continue;
      stopTransitAtCurrentPosition(game, player, now);
      tellPlayer(player, notice, now);
    }
  }
  // 지도를 벗어나지 않는 무작위 자리
  function randomPointAround(center, least, most) {
    for (;;) {
      const angle = Math.random() * Math.PI * 2;
      const distance = Math.sqrt(least ** 2 + Math.random() * (most ** 2 - least ** 2));
      const point = { x: Math.round(center.x + Math.cos(angle) * distance), y: Math.round(center.y + Math.sin(angle) * distance) };
      if (point.x >= 0 && point.x <= WORLD_SIZE && point.y >= 0 && point.y <= WORLD_SIZE) return point;
    }
  }
  function othersWithin(game, actor, range, now) {
    return livingPlayers(game).filter((player) => player.id !== actor.id && !isHidden(player, now) && distanceBetween(actor.position, player.position) <= range);
  }
  // 그 사람의 눈에 보이던 사람들. 누가 했는지 모르는 일을 당하면 곁에 있던 사람을 떠올린다.
  const seenNear = (game, player, now) => othersWithin(game, player, BotBrain.LIVE_RANGE, now);
  function collectionFor(game, actor) {
    return (actor.collection || []).map((item) => ({ item, player: gamePlayer(game, item.targetId) })).filter(({ player }) => player?.alive)
      .map(({ item, player }) => ({ key: item.key, place: item.place, nickname: player.nickname }));
  }
  // 이 사람이 주울 수 있는 골드. 해적의 골드는 누구나, 무역 사장의 골드는 본인만 줍는다.
  function goldsFor(game, player) { return (game.golds || []).filter((spot) => spot.shared || spot.ownerId === player.id); }
  // 정해진 사람들에게서 1000m 넘게 떨어진 자리. 사람이 너무 흩어져 있으면 가장 멀리 떨어진 자리를 쓴다.
  function goldPoint(awayFrom) {
    let best = null;
    for (let turn = 0; turn < 60; turn += 1) {
      const point = { x: randomInt(100, WORLD_SIZE - 100), y: randomInt(100, WORLD_SIZE - 100) };
      const gap = Math.min(Infinity, ...awayFrom.map((player) => distanceBetween(player.position, point)));
      if (gap > GOLD_GAP) return point;
      if (!best || gap > best.gap) best = { ...point, gap };
    }
    return { x: best.x, y: best.y };
  }
  function goldTick(game, now) {
    game.golds ||= [];
    let changed = false;
    const alive = livingPlayers(game);
    for (const owner of alive) {
      if (owner.jobId === "trader" && !owner.goldDropped) {
        owner.goldDropped = true;
        for (let count = 0; count < TRADER_GOLD; count += 1) game.golds.push({ id: makeId("gold"), ownerId: owner.id, ...goldPoint([owner]) });
        changed = true;
      }
      if (owner.jobId === "pirate" && now >= Number(owner.goldRefillAt || 0)) {
        const missing = PIRATE_GOLD - game.golds.filter((spot) => spot.shared && spot.ownerId === owner.id).length;
        // 처음에는 4개를 한꺼번에, 그 뒤로는 줍고 나서 3분마다 하나씩 다시 떨어진다.
        for (let count = 0; count < (owner.goldRefillAt === undefined ? missing : Math.min(1, missing)); count += 1) game.golds.push({ id: makeId("gold"), ownerId: owner.id, shared: true, ...goldPoint(alive) });
        if (missing > 0) changed = true;
        owner.goldRefillAt = now + PIRATE_GOLD_REFILL_MS;
      }
    }
    for (const player of alive) {
      if (isHidden(player, now)) continue;
      for (const spot of goldsFor(game, player).filter((item) => !(item.art && item.ownerId === player.id) && distanceBetween(player.position, item) <= KILL_RANGE)) {
        game.golds = game.golds.filter((item) => item !== spot);
        const owner = spot.shared && !spot.art ? gamePlayer(game, spot.ownerId) : null;
        if (owner) owner.goldRefillAt = now + PIRATE_GOLD_REFILL_MS;
        gainCoin(player, "골드를 주워 코인 1개를 얻었습니다.", now);
        changed = true;
      }
    }
    return changed;
  }
  function gainCoin(player, text, now) {
    player.coins = Number(player.coins || 0) + 1;
    player.coinUseAt = now + randomInt(6_000, 25_000);
    if (text) tellPlayer(player, text, now);
  }
  // 코인 1개로 정비소·식당·교회 가운데 한 곳의 성장을 5번 한 만큼 한꺼번에 얻는다. 마피아는 버스만 빨라진다.
  function useCoin(room, player, facilityId, now = Date.now()) {
    if (!player.alive || !Number(player.coins || 0)) actionError("가진 코인이 없습니다.");
    if (!["garage", "restaurant", "church"].includes(facilityId)) actionError("정비소, 식당, 교회 가운데 한 곳을 골라 주세요.");
    if (player.role === "mafia" && facilityId !== "garage") actionError("마피아는 정비소에만 코인을 쓸 수 있습니다.");
    player.coins -= 1;
    if (facilityId === "garage") player.tireChanges = Math.max(0, Number(player.tireChanges || 0)) + COIN_GROWTH;
    else if (facilityId === "restaurant") player.soupBloodBonus = Math.min(100, Math.max(0, Number(player.soupBloodBonus || 0)) + COIN_GROWTH);
    else {
      player.locationSampleIntervalMs = Math.max(1_000, Number(player.locationSampleIntervalMs || LOCATION_SAMPLE_INTERVAL_MS) - 5_000 * COIN_GROWTH);
      player.nextLocationSnapshotAt = Math.min(Number(player.nextLocationSnapshotAt || Infinity), now + locationSnapshotIntervalMs(room.game.players, player));
    }
    tellPlayer(player, facilityId === "garage" ? "코인을 써서 버스가 빨라졌습니다." : facilityId === "restaurant" ? "코인을 써서 마피아에게 피가 더 많이 묻습니다." : "코인을 써서 내 위치 기록이 더 자주 남습니다.", now);
  }
  function leaveStation(player, now) {
    player.stationUntil = 0;
    player.hiddenUntil = 0;
    tellPlayer(player, "우주정거장에서 떠난 자리로 돌아왔습니다.", now);
  }
  const JOB_ABILITIES = {
    pirate(room, actor, data, now) {
      const target = randomOf(othersWithin(room.game, actor, PLUNDER_RANGE, now).filter((player) => Number(player.coins || 0) > 0));
      if (!target) actionError("250m 안에 코인을 가진 사람이 없습니다.");
      target.coins -= 1;
      actor.coins = Number(actor.coins || 0) + 1;
      actor.coinUseAt = now + randomInt(6_000, 25_000);
      // 누구에게서 빼앗았는지는 알리지 않는다. 이름이 나오면 핀이 누구인지 바로 드러난다.
      tellPlayer(actor, "가까운 사람의 코인 1개를 빼앗았습니다.", now);
      tellPlayer(target, "해적이 내 코인 1개를 빼앗았습니다.", now);
      BotLife.Heart.harmed(room.game, target, seenNear(room.game, target, now), now);
      queueSkillNotice(room.game, "해적이 코인을 빼앗았습니다.", actor.position, now);
    },
    trader(room, actor, data, now) {
      if (!Number(actor.coins || 0)) actionError("먼저 골드를 주워 코인을 모아 주세요.");
      const target = gamePlayer(room.game, String(data.targetId || ""));
      if (!target?.alive || target.id === actor.id) actionError("살아 있는 다른 참가자를 골라 주세요.");
      actor.coins -= 1;
      gainCoin(target, "무역 사장이 코인 1개를 보냈습니다.", now);
      tellPlayer(actor, `${target.nickname}님에게 코인을 보냈습니다.`, now);
    },
    // 떠난 자리로 돌아온다. 몰래 쓰는 능력이라 아무에게도 알리지 않는다.
    astronaut(room, actor, data, now) {
      if (isJailed(actor, now)) actionError("지금은 움직일 수 없습니다.");
      stopTransitAtCurrentPosition(room.game, actor, now);
      actor.stationUntil = now + STATION_MS;
      actor.hiddenUntil = actor.stationUntil;
      actor.prayerHoldStartedAt = 0;
      room.game.civicFacilityTasks.delete(actor.id);
      room.game.facilityTasks = room.game.facilityTasks.filter((task) => task.actorId !== actor.id);
    },
    streamer(room, actor, data, now) {
      actor.broadcastUntil = now + BROADCAST_MS;
      const text = "스트리머가 방송을 시작했습니다.";
      queueSkillNotice(room.game, text, actor.position, now);
      alertFieldSkill(room.game, actor, text, [worldRegion(actor.position)], now, { everyone: true });
    },
    // 다음 위치 기록에 고른 자리가 남는다. 닌자처럼 몰래 쓰는 능력이라 아무에게도 알리지 않는다.
    illusionist(room, actor, data, now) {
      actor.illusion = { ...readPoint(data), shown: false };
    },
    usermon_master(room, actor, data, now) {
      const { game } = room;
      const waitFor = (deadline) => { if (Number(deadline || 0) > now) actionError(`직업 능력은 ${Math.ceil((deadline - now) / 1000)}초 뒤에 다시 쓸 수 있습니다.`); };
      if (data.skill === "collect") {
        waitFor(actor.collectReadyAt);
        const found = othersWithin(game, actor, COLLECT_RANGE, now).filter((player) => !actor.collection.some((item) => item.targetId === player.id));
        if (!found.length) actionError("500m 안에 새로 모을 사람이 없습니다.");
        for (const target of shuffle(found)) {
          actor.collection.push({ key: makeId("mon"), targetId: target.id, place: locationLabel(target.position) });
          tellPlayer(target, "유저몬 마스터가 나를 수집했습니다.", now);
        }
        actor.collectReadyAt = now + COLLECT_WAIT_MS;
        return;
      }
      waitFor(actor.summonReadyAt);
      const target = gamePlayer(game, actor.collection.find((item) => item.key === String(data.key || ""))?.targetId);
      if (!target?.alive) actionError("수집한 사람을 골라 주세요.");
      if (inStation(target, now)) actionError("지금 지도에 없는 사람입니다.");
      relocate(target, randomPointAround(actor.position, 0, COLLECT_RANGE), now);
      tellPlayer(target, "유저몬 마스터가 나를 곁으로 불렀습니다.", now);
      actor.summonReadyAt = now + SUMMON_WAIT_MS;
    },
    stage_fighter(room, actor, data, now) {
      const { game } = room;
      const move = String(data.skill || "");
      if (!Object.hasOwn(MOVES, move) || !actor.moveCounts[move]) actionError("아직 얻지 못한 비급입니다.");
      if (move === "flash") {
        const point = readPoint(data);
        if (distanceBetween(actor.position, point) > FLASH_RANGE) actionError("1500m 안에서 골라 주세요.");
        requireFreeToMove(game, actor, now);
        queueSkillNotice(game, "공연무술 달인이 산셴부로 이동했습니다.", actor.position, now);
        relocate(actor, point, now);
        (game.forcedMoves ||= []).push(now);
      } else if (move === "kick") {
        const target = randomOf(othersWithin(game, actor, KICK_RANGE, now));
        if (!target) actionError("500m 안에 아무도 없습니다.");
        const near = seenNear(game, target, now);
        relocate(target, randomPointAround(target.position, 500, 1_500), now);
        BotLife.Heart.harmed(game, target, near, now);
        tellPlayer(target, "공연무술 달인의 랑쓰티치오에 맞아 날아갔습니다.", now);
        // 누구를 맞혔는지는 알리지 않는다. 이름이 나오면 빨간 핀이 누구인지 바로 드러난다.
        tellPlayer(actor, "한 사람을 날려 보냈습니다.", now);
        queueSkillNotice(game, "공연무술 달인이 랑쓰티치오를 썼습니다.", actor.position, now);
        (game.forcedMoves ||= []).push(now);
      } else {
        if (game.groundSeal?.until > now) actionError("아직 봉쇄된 땅이 있습니다.");
        const cells = shuffle(Array.from({ length: 144 }, (_, index) => ({ x: index % 12, y: Math.floor(index / 12) })).filter((cell) => distanceBetween(actor.position, cellCenter(cell)) <= STOMP_RANGE)).slice(0, 2);
        sealGround(game, actor, cells, STOMP_SEAL_MS, "공연무술 달인이 이곳을 봉쇄했습니다. 30초 동안 움직일 수 없습니다.", now);
        const text = "공연무술 달인이 룽둥쾅으로 땅을 봉쇄했습니다.";
        queueSkillNotice(game, text, cellCenter(cells[0]), now);
        alertFieldSkill(game, actor, text, cells, now, { told: (player) => pointInCells(player.position, cells), inDark: true });
      }
      actor.moveCounts[move] -= 1;
    },
    influencer(room, actor, data, now) {
      const { game } = room;
      const cells = readCells(game, data, 1, 4, now);
      for (const cell of cells) {
        const crowd = game.crowds.find((item) => item.x === cell.x && item.y === cell.y) || cell;
        if (crowd === cell) game.crowds.push(crowd);
        crowd.count = Number(crowd.count || 0) + Math.round(CROWD_SIZE / cells.length);
      }
      const text = "인플루언서가 행인을 불러 모았습니다.";
      queueSkillNotice(game, text, actor.position, now);
      alertFieldSkill(game, actor, text, cells, now);
    },
    bomber(room, actor, data, now) {
      const { game } = room;
      const [cell] = readCells(game, data, 1, 1, now);
      const insideIds = new Set(livingPlayers(game).filter((player) => !inStation(player, now) && pointInRegion(player.position, cell)).map((player) => player.id));
      // 마피아가 놓은 폭탄은 터지기 전에 들어온 시민도 노린다.
      game.bombs.push({ id: makeId("bomb"), ...cell, ownerId: actor.id, trap: actor.role === "mafia", insideIds, explodesAt: now + BOMB_FUSE_MS });
      // 그 칸에 있던 사람은 자기 화면에서 따로 경고를 받는다.
      alertFieldSkill(game, actor, "봄버가 폭탄을 놓았습니다.", [cell], now, { told: (player) => insideIds.has(player.id), inDark: true });
    },
    doctor(room, actor, data, now) {
      const { game } = room;
      const target = gamePlayer(game, String(data.targetId || ""));
      if (!target || target.alive || target.disconnected) actionError("관전 중인 참가자만 되살릴 수 있습니다.");
      Object.assign(target, {
        alive: true, spectating: false, transit: null, trail: [], lastMovedAt: now, assassinatedAt: 0,
        botNextActionAt: target.isBot ? now + randomInt(8_000, 16_000) : 0, assistantPendingAction: null, assistantNextActionAt: now + 8_000,
      });
      tellPlayer(target, "의사가 나를 되살렸습니다. 다시 게임을 할 수 있습니다.", now);
      // 탈락한 사람이 돌아온 일은 암살처럼 모두에게 알린다. 마피아라면 정체도 알린다.
      if (target.role === "mafia") revealMafia(game, target);
      game.messages.push({ id: makeId("msg"), system: true, kind: "revive", text: target.role === "mafia" ? `의사가 마피아 ${target.nickname}님을 되살렸습니다.` : `의사가 ${target.nickname}님을 되살렸습니다.`, at: now });
    },
    ninja(room, actor, data, now) {
      actor.hiddenUntil = now + NINJA_HIDE_MS;
    },
    warden(room, actor, data, now) {
      const { game } = room;
      const target = readOther(game, actor, data);
      stopTransitAtCurrentPosition(game, target, now);
      target.jailedUntil = now + JAIL_MS;
      tellPlayer(target, "교도소장이 나를 가뒀습니다. 2분 동안 움직일 수 없고 내 위치가 모두에게 보입니다.", now);
      const text = "교도소장이 참가자 한 명을 가뒀습니다.";
      queueSkillNotice(game, text, target.position, now);
      alertFieldSkill(game, actor, text, [worldRegion(target.position)], now, { told: (player) => player === target });
    },
    // 시민이면 마피아 한 명과, 마피아면 시민 한 명과 둔다. 상대는 무작위로 정해진다.
    game_master(room, actor, data, now) {
      const { game } = room;
      const loserDies = actor.role === "mafia";
      const rival = randomOf(livingPlayers(game).filter((player) => loserDies ? player.role === "citizen" && !player.disconnected : player.role === "mafia"));
      if (!rival) actionError("신청할 상대가 없습니다.");
      if (game.ticTacToe) actionError("다른 틱택토가 끝난 뒤에 신청해 주세요.");
      game.ticTacToe = { id: makeId("ttt"), masterId: actor.id, rivalId: rival.id, loserDies, board: Array(9).fill(""), turn: "master", turnEndsAt: now + TIC_TAC_TOE_TURN_MS, botMoveAt: now + randomInt(3_000, 9_000), result: null };
      tellPlayer(rival, loserDies ? "게임 마스터가 틱택토를 신청했습니다. 지거나 35초 안에 두지 않으면 암살됩니다." : "게임 마스터가 틱택토를 신청했습니다. 35초 안에 두지 않으면 암살됩니다.", now, true);
    },
    // 지도 어디에 있는 시설이든 한 곳을 골라 옮긴다. 거리는 상관없다.
    architect(room, actor, data, now) {
      const { game } = room;
      const id = String(data.facilityId || "");
      const facility = Object.hasOwn(game.facilities, id) ? game.facilities[id] : actionError("옮길 시설을 골라 주세요.");
      const point = readPoint(data);
      const others = Object.values(game.facilities).filter((item) => item !== facility);
      // 다른 시설과 겹치면 지도에서 누를 수 없으므로 그 옆에 놓는다.
      const spot = [[0, 0], [0, -1], [0, 1], [0, 2], [0, -2], [-1, -1], [-1, 1], [1, -1], [1, 1], [-1, -2], [-1, 2], [1, -2], [1, 2]]
        .map(([x, y]) => ({ x: point.x + x * MOVED_FACILITY_GAP, y: point.y + y * MOVED_FACILITY_GAP }))
        .find((item) => item.x >= 0 && item.x <= WORLD_SIZE && item.y >= 0 && item.y <= WORLD_SIZE && others.every((other) => distanceBetween(item, other) >= MOVED_FACILITY_GAP - 10)) || point;
      Object.assign(facility, spot);
      const text = `건축가가 ${BotBrain.josa(facility.name, "을/를")} 옮겼습니다.`;
      queueSkillNotice(game, text, facility, now);
      alertFieldSkill(game, actor, text, [worldRegion(facility)], now, { everyone: true });
    },
    dimension_walker(room, actor, data, now) {
      const { game } = room;
      const point = readPoint(data);
      requireFreeToMove(game, actor, now);
      queueSkillNotice(game, "차원 이동자가 다른 곳으로 이동했습니다.", actor.position, now);
      relocate(actor, point, now);
      (game.forcedMoves ||= []).push(now);
    },
    dimension_exiler(room, actor, data, now) {
      const { game } = room;
      const target = readOther(game, actor, data);
      relocate(target, readPoint(data), now);
      noticePosition(actor, target, now);
      tellPlayer(target, "차원 유폐자가 나를 다른 곳으로 보냈습니다.", now);
      queueSkillNotice(game, "차원 유폐자가 참가자 한 명을 다른 곳으로 보냈습니다.", actor.position, now);
      (game.forcedMoves ||= []).push(now);
    },
    dimension_swapper(room, actor, data, now) {
      const { game } = room;
      const target = readOther(game, actor, data);
      requireFreeToMove(game, actor, now);
      const own = { ...actor.position };
      relocate(actor, target.position, now);
      relocate(target, own, now);
      noticePosition(actor, target, now);
      tellPlayer(target, "차원 교환자가 나와 자리를 바꿨습니다.", now);
    },
    earth_transcender(room, actor, data, now) {
      if (room.game.groundSeal?.until > now) actionError("아직 봉쇄된 땅이 있습니다.");
      const { game } = room;
      const cells = readCells(game, data, 1, 9, now);
      sealGround(game, actor, cells, GROUND_SEAL_MS, "대지의 초월자가 이곳을 봉쇄했습니다. 1분 30초 동안 움직일 수 없습니다.", now);
      const text = "대지의 초월자가 땅을 봉쇄했습니다.";
      queueSkillNotice(game, text, cellCenter(cells[0]), now);
      alertFieldSkill(game, actor, text, cells, now, { told: (player) => pointInCells(player.position, cells), everyone: true, inDark: true });
    },
    sky_transcender(room, actor, data, now) {
      const { game } = room;
      game.buildingsOffUntil = now + BUILDINGS_OFF_MS;
      game.facilityTasks = [];
      game.civicFacilityTasks.clear();
      for (const player of game.players) player.prayerHoldStartedAt = 0;
      const text = "천공의 초월자가 모든 건물을 멈췄습니다.";
      queueSkillNotice(game, text, actor.position, now);
      alertFieldSkill(game, actor, text, [], now, { everyone: true });
    },
    clown(room, actor, data, now) {
      const { game } = room;
      if (game.tileShuffle) actionError("아직 뒤섞인 칸이 있습니다.");
      const cells = readCells(game, data, 4, 4, now);
      // 제자리에 남는 칸이 없게 한 칸 이상 돌려 섞는다.
      const order = shuffle(cells);
      const moves = order.map((from, index) => ({ from, to: order[(index + 1) % order.length] }));
      game.tileShuffle = { cells, moves, until: now + TILE_SHUFFLE_MS };
      shiftTiles(game, moves, now, "광대가 칸을 뒤섞어 다른 곳으로 옮겨졌습니다.");
      const text = "광대가 지도 네 칸을 뒤섞었습니다.";
      queueSkillNotice(game, text, actor.position, now);
      alertFieldSkill(game, actor, text, cells, now, { told: (player) => pointInCells(player.position, cells), everyone: true });
    },
    martial_artist(room, actor, data, now) {
      const target = randomOf(martialTargets(room.game, actor, now));
      if (!target) actionError(`${MARTIAL_RANGE}m 안에 아무도 없습니다.`);
      jobKill(room, target, now, actor, { witnessed: true });
      tellPlayer(actor, `${target.nickname}님을 암살했습니다.`, now);
    },
    // 마피아가 쏘면 칸을 고를 수 없다. 봉쇄된 칸을 뺀 지도 어딘가의 세로 2칸에 무작위로 맞는다.
    sniper(room, actor, data, now) {
      const { game } = room;
      const cells = actor.role === "mafia" ? randomOf(openColumns(game, now)) : readCells(game, data, 2, 2, now).sort((first, second) => first.y - second.y);
      if (cells.some((cell, index) => cell.x !== cells[0].x || cell.y !== cells[0].y + index)) actionError("세로로 이어진 2칸을 골라 주세요.");
      queueSkillNotice(game, "저격수가 총을 쐈습니다.", cellCenter(cells[0]), now);
      const targets = livingPlayers(game).filter((player) => player.id !== actor.id && !inStation(player, now) && pointInCells(player.position, cells));
      for (const target of targets) jobKill(room, target, now, actor);
      tellPlayer(actor, targets.length ? `${targets.map((target) => target.nickname).join(", ")}님을 저격했습니다.` : "저격한 곳에 아무도 없었습니다.", now);
    },
    watcher(room, actor, data, now) {
      const { game } = room;
      const [cell] = readCells(game, data, 1, 1, now);
      if (pointInCells(cellCenter(cell), game.watchedCells)) actionError("이미 감시하고 있는 칸입니다.");
      const hides = actor.role === "mafia";
      game.watchedCells.push({ ...cell, hides });
      for (const player of game.players) {
        // 가린 칸에서 남긴 기록도 지운다.
        if (hides) player.positionHistory = (player.positionHistory || []).filter((record) => !pointInRegion(record.position, cell));
        if (hides) for (const [id, seen] of player.sightings || []) if (pointInRegion(seen.position, cell)) player.sightings.delete(id);
        if (player.alive && player.id !== actor.id && pointInRegion(player.position, cell)) tellPlayer(player, "감시자가 내가 있는 칸을 감시하기 시작했습니다.", now);
      }
      const text = "감시자가 감시할 칸을 늘렸습니다.";
      queueSkillNotice(game, text, actor.position, now);
      alertFieldSkill(game, actor, text, [cell], now, { told: (player) => pointInRegion(player.position, cell) });
    },
  };
  function martialTargets(game, actor, now) {
    return livingPlayers(game).filter((player) => player.id !== actor.id && !isHidden(player, now) && distanceBetween(actor.position, player.position) <= MARTIAL_RANGE);
  }
  function announceAgitation(game, actor, now) {
    const text = "선동가가 지역 행인의 시야를 바꿨습니다.";
    queueSkillNotice(game, text, actor.position, now);
    alertFieldSkill(game, actor, text, game.agitatorZones.filter((zone) => zone.ownerId === actor.id), now);
  }
  function useJobAbility(room, actor, data, now = Date.now()) {
    const ability = JOB_ABILITIES[actor.jobId];
    if (!actor.alive || !ability) actionError("지금은 직업 능력을 쓸 수 없습니다.");
    if (actor.jobUsesLeft === 0) actionError("이번 게임에서 쓸 수 있는 횟수를 모두 썼습니다.");
    if (Number(actor.jobReadyAt || 0) > now) actionError(`직업 능력은 ${Math.ceil((actor.jobReadyAt - now) / 1000)}초 뒤에 다시 쓸 수 있습니다.`);
    ability(room, actor, data, now);
    if (actor.jobUsesLeft > 0) actor.jobUsesLeft -= 1;
    actor.jobReadyAt = now + (JOB_COOLDOWN_MS[actor.jobId] || 0);
    checkTeamVictory(room);
  }
  function collectHerb(game, actor, herbId, now = Date.now()) {
    const herb = (actor.herbs || []).find((item) => item.id === herbId);
    if (!actor.alive || !herb) actionError("약초를 찾을 수 없습니다.");
    if (distanceBetween(actor.position, herb) > KILL_RANGE) actionError("약초에 더 가까이 가 주세요.");
    actor.herbs = actor.herbs.filter((item) => item !== herb);
    actor.soupBloodBonus = Math.min(100, Math.max(0, Number(actor.soupBloodBonus || 0)) + HERB_BLOOD_BONUS);
  }

  /* ---------- 틱택토(게임 마스터) ---------- */

  function ticTacToeSide(match, playerId) { return match?.masterId === playerId ? "master" : match?.rivalId === playerId ? "rival" : null; }
  function ticTacToeFor(game, viewerId) {
    const match = game.ticTacToe;
    const side = ticTacToeSide(match, viewerId);
    if (!side) return null;
    return {
      id: match.id, side, board: match.board.map((mark) => mark ? mark === side ? "me" : "other" : ""),
      myTurn: !match.result && match.turn === side, turnEndsAt: match.turnEndsAt,
      result: !match.result ? null : match.result === side ? "win" : ["master", "rival"].includes(match.result) ? "lose" : match.result,
      timedOut: Boolean(match.timedOut), loserDies: match.loserDies,
      // 시간을 넘겨 암살된 마피아가 누구인지는 게임 마스터만 안다.
      ...(match.result === "master" && match.timedOut && side === "master" ? { loserId: match.rivalId } : {}),
    };
  }
  function playTicTacToe(room, player, cell, now = Date.now()) {
    const match = room.game.ticTacToe;
    const side = ticTacToeSide(match, player.id);
    if (!side || match.result) actionError("진행 중인 틱택토가 없습니다.");
    if (match.turn !== side) actionError("상대의 차례입니다.");
    if (!Number.isInteger(cell) || cell < 0 || cell > 8 || match.board[cell]) actionError("빈칸을 골라 주세요.");
    match.board[cell] = side;
    const winner = BotEngine.ticTacToeWinner(match.board);
    if (winner) { finishTicTacToe(room, winner, now); return; }
    match.turn = side === "master" ? "rival" : "master";
    match.turnEndsAt = now + TIC_TAC_TOE_TURN_MS;
    match.botMoveAt = now + randomInt(3_000, 11_000);
  }
  // 시민인 게임 마스터와 둘 때는 게임 마스터만 져서 암살된다. 마피아인 게임 마스터와 둘 때는 지는 사람이 암살된다. 시간을 넘긴 사람은 언제나 암살된다.
  function finishTicTacToe(room, result, now, timedOut = false) {
    const game = room.game;
    const match = game.ticTacToe;
    Object.assign(match, { result, timedOut, clearsAt: now + TIC_TAC_TOE_RESULT_MS });
    if (!["master", "rival"].includes(result)) return;
    const master = gamePlayer(game, match.masterId);
    const rival = gamePlayer(game, match.rivalId);
    const [winner, loser] = result === "master" ? [master, rival] : [rival, master];
    if (loser === rival && !match.loserDies && !timedOut) return;
    if (loser === rival && rival.role === "mafia") {
      master.unmaskedMafiaIds.push(rival.id);
      BotBrain.learnMafia(master, rival.id);
    }
    const who = loser === master ? "게임 마스터가" : `${loser.role === "mafia" ? "마피아 " : ""}${loser.nickname}님이`;
    tellPlayer(winner, timedOut ? `${who} 틱택토 시간을 넘겨 암살됐습니다.` : `틱택토에서 이겼습니다. ${who} 암살됐습니다.`, now);
    if (timedOut) tellPlayer(loser, "틱택토 시간을 넘겨 암살됐습니다.", now);
    jobKill(room, loser, now, winner);
    checkTeamVictory(room);
  }
  function ticTacToeTick(room, now) {
    const game = room.game;
    const match = game.ticTacToe;
    if (!match) return false;
    if (match.result) {
      if (now < match.clearsAt) return false;
      game.ticTacToe = null;
      return true;
    }
    const player = gamePlayer(game, match.turn === "master" ? match.masterId : match.rivalId);
    if (![match.masterId, match.rivalId].every((id) => gamePlayer(game, id)?.alive)) finishTicTacToe(room, "void", now);
    else if (now >= match.turnEndsAt) finishTicTacToe(room, match.turn === "master" ? "rival" : "master", now, true);
    else if (player.isBot && now >= match.botMoveAt) playTicTacToe(room, player, BotEngine.ticTacToeMove(match.board, match.turn), now);
    else return false;
    return true;
  }

  /* ---------- 시간이 지나면 일어나는 직업 효과 ---------- */

  function randomHerbPoint(position) { return randomPointAround(position, 60, HERB_RANGE); }
  // 비급은 6분마다 하나씩 나타나고, 그 자리에 가면 저절로 얻는다.
  function stageFighterTick(player, now) {
    let changed = false;
    if (now >= player.nextMoveSpotAt) {
      player.nextMoveSpotAt = now + MOVE_WAIT_MS;
      player.moveSpots.push({ id: makeId("move"), kind: randomOf(Object.keys(MOVES)), ...randomPointAround(player.position, 60, MOVE_SPAWN_RANGE) });
      if (player.moveSpots.length > MOVE_LIMIT) player.moveSpots.shift();
      changed = true;
    }
    for (const spot of player.moveSpots.filter((item) => distanceBetween(player.position, item) <= KILL_RANGE)) {
      player.moveSpots = player.moveSpots.filter((item) => item !== spot);
      player.moveCounts[spot.kind] += 1;
      tellPlayer(player, `비급 [${MOVES[spot.kind]}]을 얻었습니다.`, now);
      changed = true;
    }
    return changed;
  }
  function jobEffectsTick(room, now) {
    const game = room.game;
    let changed = ticTacToeTick(room, now);
    for (const bomb of [...game.bombs]) {
      const inside = livingPlayers(game).filter((player) => !inStation(player, now) && pointInRegion(player.position, bomb));
      const exploded = now >= bomb.explodesAt;
      const caught = exploded ? inside : bomb.trap ? inside.filter((player) => player.role === "citizen" && !bomb.insideIds.has(player.id)) : [];
      bomb.insideIds = new Set(inside.map((player) => player.id));
      if (exploded) {
        game.bombs = game.bombs.filter((item) => item !== bomb);
        changed = true;
      }
      for (const player of caught) {
        if (Math.random() < BOMB_KILL_CHANCE) { if (jobKill(room, player, now, gamePlayer(game, bomb.ownerId), { quiet: true })) changed = true; }
        else if (exploded) tellPlayer(player, "폭탄이 터졌지만 살아남았습니다.", now);
      }
    }
    if (game.groundSeal && game.groundSeal.until <= now) { game.groundSeal = null; changed = true; }
    if (game.tileShuffle && game.tileShuffle.until <= now) { endTileShuffle(game, now); changed = true; }
    if (game.buildingsOffUntil && game.buildingsOffUntil <= now) { game.buildingsOffUntil = 0; changed = true; }
    if (goldTick(game, now)) changed = true;
    for (const player of game.players) {
      if (player.stationUntil && player.stationUntil <= now) { leaveStation(player, now); changed = true; }
      if (player.broadcastUntil && player.broadcastUntil <= now) { player.broadcastUntil = 0; changed = true; }
      // 봇과 AUTO는 코인을 얻고 조금 뒤에 쓴다. 무역 사장은 나눠 줄 몫을 하나 남긴다.
      if (player.alive && player.coins > (player.jobId === "trader" ? 1 : 0) && now >= player.coinUseAt && (player.isBot || player.controlMode === "beginner")) {
        useCoin(room, player, player.role === "mafia" ? "garage" : player.locationSampleIntervalMs > 40_000 ? "church" : randomOf(["garage", "restaurant", "church"]), now);
        player.coinUseAt = now + randomInt(8_000, 30_000);
        changed = true;
      }
      if (player.jailedUntil && player.jailedUntil <= now) { player.jailedUntil = 0; changed = true; }
      if (player.hiddenUntil && player.hiddenUntil <= now) { player.hiddenUntil = 0; changed = true; }
      if (player.jobId === "stage_fighter" && player.alive && stageFighterTick(player, now)) changed = true;
      if (player.jobId !== "herbalist" || player.role !== "citizen" || !player.alive || now < player.nextHerbAt) continue;
      player.nextHerbAt = now + randomInt(45_000, 75_000);
      player.herbs.push({ id: makeId("herb"), ...randomHerbPoint(player.position) });
      if (player.herbs.length > HERB_LIMIT) player.herbs.shift();
      changed = true;
    }
    return changed;
  }
  function bombAt(game, point) { return game.bombs.find((bomb) => pointInRegion(point, bomb)) || null; }
  // 폭탄이 있는 칸에서 가장 가까운 바깥
  function bombEscapePoint(position, bomb) {
    const left = bomb.x * 500;
    const top = bomb.y * 500;
    return [{ x: left - 70, y: position.y }, { x: left + 570, y: position.y }, { x: position.x, y: top - 70 }, { x: position.x, y: top + 570 }]
      .filter((point) => point.x >= 0 && point.x <= WORLD_SIZE && point.y >= 0 && point.y <= WORLD_SIZE)
      .sort((first, second) => distanceBetween(position, first) - distanceBetween(position, second))
      .map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) }))[0];
  }

  /* ---------- 봇과 AUTO가 직업 능력을 쓰는 때 ---------- */

  // 사람에게도 보이는 것(위치 기록, SNS, 이름 없는 빨간 핀)만 보고 고른다. 마피아는 본래 모두의 위치를 본다.
  function planJobAbility(game, actor, now) {
    if (!JOB_ABILITIES[actor.jobId] || !actor.alive || actor.jobUsesLeft === 0 || now < Number(actor.jobReadyAt || 0)) return null;
    const mafia = actor.role === "mafia";
    const elapsed = now - Number(game.liveStartedAt || now);
    const others = livingPlayers(game).filter((player) => player.id !== actor.id && !inStation(player, now));
    const seen = (player) => mafia && !isHidden(player, now) ? seenPosition(actor, player, now) : lastKnown(actor, player)?.position || null;
    const seenIn = (cells) => others.filter((player) => seen(player) && pointInCells(seen(player), cells));
    const far = (point, least) => others.filter((player) => seen(player) && distanceBetween(seen(player), point) >= least);
    const home = worldRegion(actor.position);
    const sameCell = (first, second) => first.x === second.x && first.y === second.y;
    const allCells = Array.from({ length: 144 }, (_, index) => ({ x: index % 12, y: Math.floor(index / 12) }));
    const open = (cell) => !(game.groundSeal && pointInCells(cellCenter(cell), game.groundSeal.cells));
    const hunter = mafia ? null : nearestMafiaPosition(game, actor);
    const alarmed = Boolean(hunter) && Boolean(actor.botHunterNoticeAt) && now >= actor.botHunterNoticeAt;
    const suspect = (least) => { const top = botSuspicions(game, actor, now).find((entry) => !inStation(entry.player, now)); return top && top.score >= least ? top.player : null; };
    const incident = BotBrain.incidentsOf(game, now, 90_000).sort((first, second) => second.at - first.at)[0] || null;
    const strikeAt = Number((actor.isBot ? actor.botNextAssassinationAt : actor.assistantNextAssassinationAt) || 0);
    const chosen = mafia ? gamePlayer(game, actor.isBot ? actor.botTargetId : actor.assistantTargetId) : null;
    const prey = chosen?.alive && !isHidden(chosen, now) && strikeAt - now <= 8_000 ? chosen : null;
    const atCrimeScene = mafia && actor.lastCrimePosition && now - Number(game.deaths[game.deaths.length - 1]?.at || 0) <= 45_000
      && distanceBetween(actor.position, actor.lastCrimePosition) <= 500;
    // 되돌릴 수 없는 한 방이라 봇과 AUTO 는 사람처럼 망설이다가 기회를 자주 놓친다.
    const steady = Math.random() < 0.12;
    // 한 번뿐이지만 살기 위해 쓰는 능력이라 조금만 망설인다.
    const steadyEnough = Math.random() < 0.6;
    const plan = (status, data = {}) => ({ status, data });
    const near = (point, least, most) => {
      const angle = Math.random() * Math.PI * 2;
      const spot = clampToWorld({ x: point.x + Math.cos(angle) * randomInt(least, most), y: point.y + Math.sin(angle) * randomInt(least, most) });
      return { x: Math.round(spot.x), y: Math.round(spot.y) };
    };
    const withHome = () => [home, ...shuffle(allCells.filter((cell) => open(cell) && !sameCell(cell, home))).slice(0, 3)];
    switch (actor.jobId) {
      // 버스로 갈 수 있을 만한 거리에 가짜 자리를 만든다. 너무 멀면 거짓인 것이 드러난다.
      case "illusionist":
        return (mafia ? prey || atCrimeScene : elapsed >= 60_000 && Math.random() < 0.3) ? plan("가짜 위치를 남기고 있어요", randomPointAround(actor.position, 1_100, 2_200)) : null;
      case "usermon_master": {
        const kept = actor.collection.filter((item) => gamePlayer(game, item.targetId)?.alive);
        if (now >= actor.collectReadyAt && othersWithin(game, actor, COLLECT_RANGE, now).some((player) => !kept.some((item) => item.targetId === player.id))) return plan("가까운 사람을 모으고 있어요", { skill: "collect" });
        if (now < actor.summonReadyAt || !kept.length) return null;
        // 마피아는 순간이동을 못 쓸 때 멀리 있는 표적을 부른다. 시민은 곁에 보는 눈이 있고 안전할 때만 불러서 누구인지 살핀다. 마피아가 가까울 때 부르면 불려 온 시민이 위험하다.
        const wanted = mafia ? prey && now < Number(actor.teleportReadyAt || 0) && distanceBetween(actor.position, seen(prey)) > 700 ? kept.find((item) => item.targetId === prey.id) : null
          : !alarmed && othersWithin(game, actor, COLLECT_RANGE, now).length >= 2 ? randomOf(kept) : null;
        return wanted ? plan("모은 사람을 부르고 있어요", { skill: "summon", key: wanted.key }) : null;
      }
      case "stage_fighter": {
        const { flash, kick, stomp } = actor.moveCounts;
        const close = othersWithin(game, actor, KICK_RANGE, now).length;
        if (flash && !frozenUntil(game, actor, now)) {
          if (alarmed) return plan("산셴부로 마피아를 피해요", { skill: "flash", ...(({ x, y }) => { const gap = distanceBetween(actor.position, { x, y }), part = Math.min(1, 1_400 / Math.max(1, gap)); return { x: Math.round(actor.position.x + (x - actor.position.x) * part), y: Math.round(actor.position.y + (y - actor.position.y) * part) }; })(fleePoint(actor.position, hunter)) });
          if (prey && now < Number(actor.teleportReadyAt || 0) && distanceBetween(actor.position, seen(prey)) > 300 && distanceBetween(actor.position, seen(prey)) <= 1_400) return plan("산셴부로 표적에게 가요", { skill: "flash", ...near(seen(prey), 5, 12) });
        }
        // 누가 날아갈지는 고를 수 없다. 시민은 빨간 핀만 있을 때, 마피아는 사건 장소에서 사람을 떼어 놓을 때 쓴다.
        if (kick && (alarmed ? close === 1 && distanceBetween(actor.position, hunter) <= KICK_RANGE : atCrimeScene && close)) return plan("랑쓰티치오를 쓰고 있어요", { skill: "kick" });
        if (stomp && !game.groundSeal && (alarmed || (prey && distanceBetween(actor.position, seen(prey)) <= STOMP_RANGE))) return plan("룽둥쾅으로 땅을 봉쇄하고 있어요", { skill: "stomp" });
        return null;
      }
      case "influencer": {
        if (elapsed < 45_000) return null;
        const lonely = others.filter((player) => seen(player) && !others.some((other) => other !== player && seen(other) && distanceBetween(seen(other), seen(player)) <= 700));
        const wanted = mafia ? shuffle(allCells.filter((cell) => !sameCell(cell, home) && !seenIn([cell]).length))
          : [...(incident ? [worldRegion(incident)] : []), ...shuffle(lonely).map((player) => worldRegion(seen(player)))];
        const regions = [...new Map(wanted.filter(open).map((cell) => [`${cell.x}:${cell.y}`, cell])).values()].slice(0, 3);
        return regions.length ? plan("행인을 불러 모으고 있어요", { regions }) : null;
      }
      case "bomber": {
        let cell = null;
        if (mafia) cell = elapsed < 60_000 ? null : shuffle(others.filter((player) => player.role === "citizen").map((player) => worldRegion(seenPosition(actor, player, now))))
          .filter((item) => !sameCell(item, home) && !seenIn([item]).some((player) => player.role === "mafia"))
          .sort((first, second) => seenIn([second]).length - seenIn([first]).length)[0];
        else if (alarmed && !sameCell(worldRegion(hunter), home)) cell = worldRegion(hunter);
        return cell && open(cell) && (mafia || seenIn([cell]).length <= 1) ? plan("폭탄을 설치하고 있어요", { regions: [cell] }) : null;
      }
      case "doctor": {
        const patients = game.players.filter((player) => !player.alive && !player.disconnected && (mafia ? player.role === "mafia" : player.assassinatedAt && now - player.assassinatedAt >= 20_000))
          .sort((first, second) => Number(second.assassinatedAt || 0) - Number(first.assassinatedAt || 0));
        return patients.length ? plan(`${patients[0].nickname}님을 되살리고 있어요`, { targetId: patients[0].id }) : null;
      }
      case "pirate":
        return othersWithin(game, actor, PLUNDER_RANGE, now).some((player) => Number(player.coins || 0) > 0) ? plan("가까운 사람의 코인을 빼앗고 있어요") : null;
      // 시민은 가장 덜 의심스러운 사람에게, 마피아는 아무에게나 주어 믿음을 산다.
      case "trader": {
        if (!Number(actor.coins || 0)) return null;
        const doubts = botSuspicions(game, actor, now).map((entry) => entry.player);
        const friend = mafia ? randomOf(others) : [...others].sort((first, second) => doubts.indexOf(second) - doubts.indexOf(first)).slice(0, 3).sort(() => Math.random() - 0.5)[0];
        return friend ? plan(`${friend.nickname}님에게 코인을 보내고 있어요`, { targetId: friend.id }) : null;
      }
      case "astronaut":
        return (alarmed && steadyEnough) || (atCrimeScene && steadyEnough) ? plan("우주정거장으로 떠나요") : null;
      // 마피아는 한동안 암살하지 않을 때 방송해서 결백한 척한다.
      case "streamer":
        return (mafia ? strikeAt - now > BROADCAST_MS && elapsed >= 60_000 : alarmed || (elapsed >= 60_000 && othersWithin(game, actor, LOCATION_LIVE_RANGE, now).length)) ? plan("방송을 시작하고 있어요") : null;
      case "ninja":
        return alarmed || prey ? plan("모습을 숨기고 있어요") : null;
      case "warden": {
        const target = suspect(mafia ? 0.6 : 0.85);
        return target ? plan(`${target.nickname}님을 가두고 있어요`, { targetId: target.id }) : null;
      }
      case "game_master":
        return !game.ticTacToe && elapsed >= 240_000 && Math.random() < 0.1 ? plan(`${mafia ? "시민" : "마피아"}에게 틱택토를 신청하고 있어요`) : null;
      case "architect": {
        const facilityId = mafia ? "power" : actor.isBot ? actor.botUpgradeTargetId : actor.assistantGoalId;
        const facility = game.facilities[facilityId];
        // 정전 동안 시민의 지도에는 전력 관리소만 보인다.
        if (!mafia && facilityId !== "power" && game.powerActiveUntil > now) return null;
        const due = !mafia || (game.powerActiveUntil <= now && game.powerReadyAt <= now && now >= Number((actor.isBot ? actor.botNextSabotageAt : actor.assistantNextSabotageAt) || 0));
        const gap = facility ? distanceBetween(actor.position, facility) : 0;
        // 두 번뿐이라 멀리 가야 할 때만 쓴다.
        return due && steady && gap > 1_000 ? plan("시설을 가까이 옮기고 있어요", { facilityId, x: Math.round(actor.position.x), y: Math.round(actor.position.y) }) : null;
      }
      case "dimension_walker": {
        if (frozenUntil(game, actor, now)) return null;
        if (prey) return now < Number(actor.teleportReadyAt || 0) && distanceBetween(actor.position, prey.position) > 300 ? plan("표적에게 순간이동해요", near(prey.position, 5, 12)) : null;
        if (!alarmed) return null;
        const shelter = randomOf(far(hunter, 1_500));
        return plan("마피아를 피해 순간이동해요", shelter ? near(seen(shelter), 40, 160) : fleePoint(actor.position, hunter));
      }
      case "dimension_exiler": {
        const crowded = prey && others.some((other) => other !== prey && other.role === "citizen" && distanceBetween(other.position, prey.position) <= 120);
        const target = mafia ? crowded ? prey : null : suspect(0.9);
        if (!target) return null;
        const corner = { x: actor.position.x < 3_000 ? 5_400 : 600, y: actor.position.y < 3_000 ? 5_400 : 600 };
        return plan(`${target.nickname}님을 멀리 보내고 있어요`, { targetId: target.id, ...near(corner, 50, 500) });
      }
      case "dimension_swapper": {
        if (frozenUntil(game, actor, now)) return null;
        // 마피아는 순간이동을 못 쓸 때, 멀리 있는 표적과 함께 있는 사람과 자리를 바꾼다. 표적은 혼자 남는다.
        const beside = mafia && prey && now < Number(actor.teleportReadyAt || 0) && distanceBetween(actor.position, seen(prey)) > 900
          ? others.filter((player) => player !== prey && player.role === "citizen" && seen(player) && distanceBetween(seen(player), seen(prey)) <= 400) : [];
        if (!alarmed && !beside.length) return null;
        const target = randomOf(alarmed ? far(hunter, 1_300) : beside);
        return target ? plan(`${target.nickname}님과 자리를 바꾸고 있어요`, { targetId: target.id }) : null;
      }
      case "earth_transcender": {
        const center = mafia ? prey && worldRegion(prey.position) : incident && now - incident.at <= 45_000 && worldRegion(incident);
        if (!center || game.groundSeal) return null;
        return plan("땅을 봉쇄하고 있어요", { regions: allCells.filter((cell) => Math.abs(cell.x - center.x) <= 1 && Math.abs(cell.y - center.y) <= 1) });
      }
      case "sky_transcender": {
        const bloody = game.socialFeed.some((post) => post.kind === "blood" && now - Number(post.at || 0) <= 60_000);
        return (mafia ? game.powerActiveUntil - now >= 40_000 : bloody) ? plan("모든 건물을 멈추고 있어요") : null;
      }
      case "clown": {
        if (game.tileShuffle || !open(home)) return null;
        if (alarmed || atCrimeScene) return plan("내가 있는 칸을 섞고 있어요", { regions: withHome() });
        const regions = [...new Map(shuffle(others).filter(seen).map((player) => worldRegion(seen(player))).filter(open).map((cell) => [`${cell.x}:${cell.y}`, cell])).values()].slice(0, 4);
        return elapsed >= 300_000 && regions.length === 4 && Math.random() < 0.1 ? plan("지도의 칸을 섞고 있어요", { regions }) : null;
      }
      case "martial_artist": {
        const targets = martialTargets(game, actor, now);
        const safe = mafia ? elapsed >= 90_000 && targets.length && targets.every((player) => player.role === "citizen")
          : alarmed && steady && targets.length === 1 && distanceBetween(actor.position, hunter) <= MARTIAL_RANGE;
        return safe ? plan("가까이 있는 사람을 암살하고 있어요") : null;
      }
      case "sniper": {
        if (mafia) return steady && elapsed >= 180_000 ? plan("무작위로 저격하고 있어요") : null;
        if (!alarmed || !steady) return null;
        const aimed = shuffle(openColumns(game, now).filter((cells) => pointInCells(hunter, cells))).sort((first, second) => seenIn(first).length - seenIn(second).length)[0];
        return aimed && seenIn(aimed).length <= 1 ? plan("마피아가 있는 곳을 저격하고 있어요", { regions: aimed }) : null;
      }
      case "watcher": {
        const unwatched = (cell) => open(cell) && !pointInCells(cellCenter(cell), game.watchedCells);
        if (mafia) {
          const spot = prey ? worldRegion(prey.position) : atCrimeScene ? home : null;
          return spot && unwatched(spot) ? plan("위치를 가릴 칸을 정하고 있어요", { regions: [spot] }) : null;
        }
        if (elapsed < 30_000) return null;
        const wanted = [...(incident ? [worldRegion(incident)] : []), ...shuffle(others).filter(seen).map((player) => worldRegion(seen(player)))]
          .filter((cell) => unwatched(cell) && !sameCell(cell, home));
        return wanted.length ? plan("감시할 칸을 정하고 있어요", { regions: [wanted[0]] }) : null;
      }
      default: return null;
    }
  }
  function botUsePlannedAbility(room, bot, now) {
    const planned = planJobAbility(room.game, bot, now), hold = BotBrain.playOf(bot).hold;
    if (!planned) { bot.botHoldAt = 0; return false; }
    // 망설이는 사람은 쓸 때가 와도 잠시 능력을 쥐고 있는다. 마피아는 기회가 짧으므로 짧게.
    if (hold) { bot.botHoldAt ||= now + hold * 1000 * (bot.role === "mafia" ? 0.3 : 0.6 + Math.random() * 0.6); if (now < bot.botHoldAt) return false; bot.botHoldAt = 0; }
    // 고른 사람이 그사이 지도에서 사라지는 것처럼 쓸 수 없게 되면 이번에는 쓰지 않는다. 여기서 멈추면 뒤의 봇들까지 함께 멈춘다.
    try { useJobAbility(room, bot, planned.data, now); } catch { return false; }
    return true;
  }
  // 약초 수집가 봇은 할 일이 없으면 가까운 약초를 캐러 간다. 공연무술 달인 봇은 비급을 주우러 간다.
  function botHerbTick(room, bot, now) {
    const game = room.game;
    const busy = bot.botUpgradeTargetId || bot.prayerHoldStartedAt || game.civicFacilityTasks.has(bot.id);
    if (bot.jobId === "stage_fighter") return !busy && bot.moveSpots.length ? routeTo(game, bot, nearestMove(bot), now) : false;
    const gold = !busy && nearestGold(game, bot);
    // 남의 골드는 가까이 있을 때만 주우러 간다.
    if (gold && (["pirate", "trader"].includes(bot.jobId) || distanceBetween(bot.position, gold) <= 1_200)) return routeTo(game, bot, gold, now);
    if (bot.jobId !== "herbalist" || !bot.herbs?.length || bot.botUpgradeTargetId || bot.prayerHoldStartedAt || game.civicFacilityTasks.has(bot.id)) return false;
    const herb = nearestHerb(bot);
    if (distanceBetween(bot.position, herb) <= KILL_RANGE) { collectHerb(game, bot, herb.id, now); return true; }
    return routeTo(game, bot, herb, now);
  }
  function nearestGold(game, player) {
    return goldsFor(game, player).sort((first, second) => distanceBetween(player.position, first) - distanceBetween(player.position, second))[0] || null;
  }
  function nearestMove(player) {
    return [...(player.moveSpots || [])].sort((first, second) => distanceBetween(player.position, first) - distanceBetween(player.position, second))[0] || null;
  }
  function nearestHerb(player) {
    return [...(player.herbs || [])].sort((first, second) => distanceBetween(player.position, first) - distanceBetween(player.position, second))[0] || null;
  }
  // 봇은 폭탄을 조금 늦게 알아채고 칸 밖으로 달아난다. 못 볼 때도 있다.
  function botBombTick(game, bot, now) {
    const bomb = bombAt(game, bot.position);
    if (!bomb) return false;
    if (bot.botBombId !== bomb.id) {
      bot.botBombId = bomb.id;
      bot.botBombFleeAt = Math.random() < 0.85 ? now + randomInt(2_000, 9_000) : 0;
    }
    if (!bot.botBombFleeAt || now < bot.botBombFleeAt) return false;
    bot.botBombFleeAt = 0;
    if (!routeTo(game, bot, bombEscapePoint(bot.position, bomb), now)) return false;
    if (now >= Number(game.botBombTalkAt || 0) && Math.random() < BotBrain.voiceOf(bot).talk) {
      game.botBombTalkAt = now + 15_000;
      botSay(game, bot, botLine(game, bot, "bombNear", { p: shortPlace(bot.position) }), { now, readMs: 300 });
    }
    bot.botNextActionAt = Math.max(Number(bot.botNextActionAt || 0), now + 7_000);
    return true;
  }
  function handleGameAction(socket, room, payload, { broadcast = true } = {}) {
    const game = room.game;
    if (!game) actionError("게임이 아직 시작되지 않았습니다.");
    if (game.ended) actionError("게임이 종료되었습니다.");
    const actor = gamePlayer(game, socket.session.playerId);
    if (!actor) actionError("참가자 확인에 실패했습니다.");
    const action = payload.action;
    if (actor.disconnected && action !== "rejoin") actionError("게임에서 나간 상태입니다. 대기실에서 다시 들어와 주세요.");
    const data = payload.data && typeof payload.data === "object" ? payload.data : {};
    if (inStation(actor) && !STATION_ACTIONS.has(action)) actionError("우주정거장에서는 채팅과 투표만 할 수 있습니다.");
    if (action === "profile") {
      actionError("게임 중에는 닉네임을 변경할 수 없습니다.");
    } else if (action === "game.chat") {
      const spectatorOnly = !actor.alive && Boolean(actor.spectating);
      if (!actor.alive && !spectatorOnly) actionError("관전 중에는 채팅을 보낼 수 없습니다.");
      const text = cleanText(data.text, 240);
      if (!text) actionError("메시지를 입력해 주세요.");
      if (soundless(game)) actionError("지금은 소리가 나지 않습니다. 표시된 전화를 먼저 받으세요.");
      const personaId = spectatorOnly ? actor.id : actor.role === "mafia" ? actor.activePersonaId : actor.id;
      if (!personaId || (!spectatorOnly && actor.role === "mafia" && !actor.ownedPersonaIds.includes(personaId))) actionError("사용할 프로필을 확인할 수 없습니다.");
      const constraints = spectatorOnly ? [] : game.profileChatConstraints.get(personaId) || [];
      reports?.check(socket.session);
      if (constraints.length) {
        const length = textLength(text);
        if (length !== constraints[0]) actionError("이번 메시지는 공백 포함 " + constraints[0] + "자여야 합니다. 현재 " + length + "자입니다.");
        constraints.shift();
        if (constraints.length) game.profileChatConstraints.set(personaId, constraints);
        else game.profileChatConstraints.delete(personaId);
      }
      const shownAs = spectatorOnly ? null : impersonatedBy(game, actor);
      const now = Date.now();
      if (!spectatorOnly) {
        game.lastHumanChatAt = now;
        game.humanChatCount = Number(game.humanChatCount || 0) + 1;
        tally(game, actor, "chat");
      }
      const message = { id: makeId("msg"), controllerId: actor.id, personaId, displayPersonaId: shownAs?.id || null, displayNickname: shownAs?.nickname || null, displayAvatarUrl: shownAs?.avatarUrl || null, text, at: now, spectatorOnly };
      game.messages.push(message);
      reports?.sign(message, socket.session);
      if (game.messages.length > 500) game.messages.splice(0, game.messages.length - 500);
    } else if (action === "game.chat.pin") {
      if (!actor.alive || actor.jobId !== "social_admin") actionError("생존한 SNS관리자만 전체 채팅 메시지를 고정할 수 있습니다.");
      const text = cleanText(data.text, 160);
      if (!text) actionError("고정할 메시지를 입력해 주세요.");
      reports?.check(socket.session);
      game.pinnedChatMessage = { text, nickname: actor.nickname, authorId: actor.id, at: Date.now() };
    } else if (action === "social.post") {
      actionError("플레이어는 SNS에 글을 작성할 수 없습니다.");
    } else if (action === "social.delete") {
      if (!actor.alive || actor.jobId !== "social_admin") actionError("SNS관리자만 게시물을 삭제할 수 있습니다.");
      const now = Date.now();
      if (now < Number(actor.socialDeleteReadyAt || 0)) actionError("게시물 삭제 대기 시간이 " + Math.ceil((actor.socialDeleteReadyAt - now) / 1000) + "초 남았습니다.");
      const postId = String(data.postId || "");
      const postIndex = game.socialFeed.findIndex((post) => post.id === postId);
      if (postIndex < 0) actionError("삭제할 게시물을 찾을 수 없습니다.");
      game.socialFeed.splice(postIndex, 1);
      for (const [viewerId, alerts] of game.subscriptionAlerts) {
        const remaining = alerts.filter((alert) => alert.postId !== postId);
        if (remaining.length !== alerts.length) game.subscriptionAlerts.set(viewerId, remaining);
      }
      actor.socialDeleteReadyAt = now + 240_000;
    } else if (action === "subscriptions.set") {
      if (!actor.alive) actionError("관전 중에는 구독을 설정할 수 없습니다.");
      const requested = Array.isArray(data.rules) ? data.rules : [];
      if (requested.length > 12) actionError("구독은 최대 12개까지 저장할 수 있습니다.");
      const previous = game.locationSubscriptions.get(actor.id) || [];
      const recentPostIds = new Set(game.socialFeed.map((post) => post.id));
      const normalized = requested.map((entry) => {
        const targetId = String(entry?.targetId || "");
        if (!game.players.some((player) => player.id === targetId)) actionError("관심 참가자를 찾을 수 없습니다.");
        const rawCells = Array.isArray(entry?.cells) ? entry.cells : [];
        const cells = rawCells.map((cell) => ({ x: Number(cell?.x), y: Number(cell?.y) }))
          .filter((cell) => Number.isInteger(cell.x) && Number.isInteger(cell.y) && cell.x >= 0 && cell.x <= 11 && cell.y >= 0 && cell.y <= 11);
        const uniqueCells = [...new Map(cells.map((cell) => [`${cell.x}:${cell.y}`, cell])).values()];
        if (!uniqueCells.length || uniqueCells.length !== rawCells.length) actionError("구독할 지도 칸을 하나 이상 선택해 주세요.");
        const same = previous.find((subscription) => subscription.targetId === targetId
          && JSON.stringify(subscription.cells) === JSON.stringify(uniqueCells));
        return {
          id: same?.id || makeId("watch-rule"), targetId, cells: uniqueCells,
          lastLocationCell: same?.lastLocationCell ?? null,
          seenPostIds: same?.seenPostIds || new Set(recentPostIds),
        };
      });
      game.locationSubscriptions.set(actor.id, normalized);
    } else if (action === "agitator.boost") {
      if (!actor.alive || actor.jobId !== "agitator") actionError("선동가만 지역 시야를 바꿀 수 있습니다.");
      const now = Date.now();
      if (now < Number(actor.agitatorReadyAt || 0)) actionError("지역 지정 대기 시간이 " + Math.ceil((actor.agitatorReadyAt - now) / 1000) + "초 남았습니다.");
      game.agitatorZones = agitatorZonesFor(game, actor, readCells(game, data, 1, 4, now), now);
      game.agitatorZone = game.agitatorZones[0];
      actor.agitatorReadyAt = now + AGITATOR_COOLDOWN_MS;
      announceAgitation(game, actor, now);
    } else if (action === "job.use") {
      useJobAbility(room, actor, data);
    } else if (action === "boss.answer") {
      answerBoss(room, actor, data);
    } else if (action === "coin.use") {
      useCoin(room, actor, String(data.facilityId || ""));
    } else if (action === "station.leave") {
      if (!inStation(actor)) actionError("지금 우주정거장에 있지 않습니다.");
      leaveStation(actor, Date.now());
    } else if (action === "herb.collect") {
      collectHerb(game, actor, String(data.herbId || ""));
    } else if (action === "gamemaster.play") {
      playTicTacToe(room, actor, Number(data.cell));
    } else if (action === "transit.pause") {
      if (!actor.alive || actor.jobId !== "bus_union") actionError("버스노조만 대중교통 운행을 멈출 수 있습니다.");
      const now = Date.now();
      if (now < Number(actor.transitStopReadyAt || 0)) actionError("운행 중단 대기 시간이 " + Math.ceil((actor.transitStopReadyAt - now) / 1000) + "초 남았습니다.");
      pauseTransit(game, actor, now);
    } else if (action === "impersonator.possess") {
      if (!actor.alive || actor.role !== "citizen" || actor.jobId !== "impersonator") actionError("직업이 사칭인 시민만 다른 사람을 사칭할 수 있습니다.");
      const target = gamePlayer(game, String(data.targetId || ""));
      if (!target?.alive || target.id === actor.id) actionError("살아 있는 다른 참가자만 사칭할 수 있습니다.");
      if (target.possessedById && target.possessedById !== actor.id) actionError("이미 다른 사칭자가 사칭하고 있습니다.");
      if (actor.possessedBodyId === target.id) return;
      startImpersonation(game, actor, target, Date.now());
    } else if (action === "impersonator.release") {
      if (!actor.alive || actor.role !== "citizen" || actor.jobId !== "impersonator" || !actor.possessedBodyId) actionError("사칭 중인 사람이 없습니다.");
      stopImpersonation(game, actor);
    } else if (action === "mafia.teleport") {
      if (actor.role !== "mafia" || !actor.alive) actionError("마피아만 순간이동할 수 있습니다.");
      const now = Date.now();
      requireFreeToMove(game, actor, now);
      if (now < Number(actor.teleportReadyAt || 0)) actionError("순간이동 대기 시간이 " + Math.ceil((actor.teleportReadyAt - now) / 1000) + "초 남았습니다.");
      relocate(actor, readPoint(data), now);
      actor.teleportReadyAt = now + TELEPORT_COOLDOWN_MS;
    } else if (action === "transport.direction") {
      if (!actor.alive) actionError("관전 중에는 대중교통을 이용할 수 없습니다.");
      const direction = String(data.direction || "stop");
      if (direction !== "stop" && !["north", "east", "south", "west"].includes(direction)) actionError("이동 방향을 확인할 수 없습니다.");
      if (direction !== "stop") requireFreeToMove(game, actor, Date.now());
      if (direction !== "stop" && Number(game.transitPausedUntil || 0) > Date.now()) actionError("대중교통 운행이 중단되어 있습니다.");
      if (direction === "stop") {
        if (!actor.transit) actionError("현재 대중교통에 탑승 중이 아닙니다.");
        stopTransitAtCurrentPosition(game, actor, Date.now());
      } else assignTransitDirection(game, actor, direction);
    } else if (action === "transport.destination") {
      if (!actor.alive) actionError("관전 중에는 대중교통을 이용할 수 없습니다.");
      const now = Date.now();
      requireFreeToMove(game, actor, now);
      if (Number(game.transitPausedUntil || 0) > now) actionError("대중교통 운행 중단이 끝난 뒤 이용할 수 있습니다.");
      const destination = readPoint(data);
      actor.transit = {
        id: actor.transit?.id || `BUS-${String(++game.nextVehicleId).padStart(2, "0")}`,
        direction: "route", destination,
        nextMoveAt: now + transitInterval(actor),
        lastProgressAt: now,
      };
      actor.lastTransitArrival = null;
    } else if (action === "church.prayer.hold") {
      if (!actor.alive || actor.role !== "citizen") actionError("시민만 기도할 수 있습니다.");
      const church = game.facilities.church;
      if (!church || (data.holding && distanceBetween(actor.position, church) > 10)) actionError("교회 안에서만 기도할 수 있습니다.");
      const now = Date.now();
      if (data.holding) requireBuildings(game, now);
      if (data.holding) {
        if (actor.prayerLastHeartbeatAt && now - Number(actor.prayerLastHeartbeatAt) < 2_500) return;
        if (!actor.prayerHoldStartedAt || now - Number(actor.prayerLastHeartbeatAt || 0) > PRAYER_SILENCE_MS) {
          actor.prayerHoldStartedAt = now;
          actor.prayerLastRewardAt = now;
          actor.prayerRewardCycles = 0;
        }
        actor.prayerLastHeartbeatAt = now;
      } else {
        actor.prayerHoldStartedAt = 0;
        actor.prayerLastHeartbeatAt = 0;
        actor.prayerLastRewardAt = 0;
        actor.prayerRewardCycles = 0;
      }
    } else if (action === "facility.action") {
      if (!actor.alive) actionError("관전 중에는 시설을 사용할 수 없습니다.");
      const facilityAction = String(data.action || "");
      if (facilityAction === "garage.tire" || facilityAction === "restaurant.soup") beginCitizenFacilityTask(room, actor, facilityAction);
      else beginFacilityTask(room, actor, facilityAction);
    } else if (action === "restroom.clean") {
      if (!actor.alive || actor.role !== "mafia" || !actor.bloodRisk) actionError("혈흔을 제거할 수 없습니다.");
      requireBuildings(game);
      if (game.waterActiveUntil > Date.now()) actionError("수도 공급이 중단되어 혈흔을 지울 수 없습니다.");
      if (ownFacilityTask(game, actor.id)) actionError("진행 중인 작업을 마친 뒤 다시 시도해 주세요.");
      const restroom = game.restrooms.find((item) => item.id === String(data.restroomId || ""));
      if (!restroom || distanceBetween(actor.position, restroom) > 10) actionError("화장실에 더 가까이 가 주세요.");
      actor.transit = null;
      const now = Date.now();
      game.facilityTasks.push({ actorId: actor.id, action: "restroom.clean", facilityId: restroom.id, completesAt: now + bloodCleaningDurationMs(actor.bloodRisk) });
    } else if (action === "mafia.assassinate") {
      if (actor.role !== "mafia" || !actor.alive) actionError("지금 암살할 수 없습니다.");
      const now = Date.now(), targetId = String(data.targetId || ""), onBystander = targetId.startsWith("npc_");
      const readyAt = Number((onBystander ? actor.bystanderKillReadyAt : actor.assassinationReadyAt) || 0);
      if (readyAt > now) actionError(`암살 대기 시간이 ${Math.ceil((readyAt - now) / 1000)}초 남았습니다.`);
      if (onBystander) {
        const bystander = findBystander(game, targetId, actor.position, 20);
        if (!bystander || !applyBystanderAssassination(room, actor, { ...bystander, isBystander: true }, actor.activePersonaId || actor.id, now)) actionError("행인이 20m 안에 없거나 이미 현장을 떠났습니다.");
        return;
      }
      const target = gamePlayer(game, targetId);
      if (!target || !target.alive || target.role !== "citizen" || isHidden(target, now)) actionError("암살 대상을 찾을 수 없습니다.");
      if (killGap(actor, target, now, KILL_TRAIL_MS + KILL_CLICK_GRACE_MS) > KILL_RANGE) actionError("대상과 20m 안에 있어야 암살할 수 있습니다. 현재 " + Math.round(distanceBetween(actor.position, target.position)) + "m 떨어져 있습니다.");
      const activePersonaId = actor.activePersonaId || actor.id;
      if (!applyAssassination(room, actor, target, activePersonaId, now)) actionError("암살 조건을 확인할 수 없습니다.");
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
      if (!actor.alive || game.phase !== "live" || (actor.role === "mafia" && actor.activePersonaId !== actor.id)) actionError("살아 있을 때 본인 이름으로만 투표할 수 있습니다.");
      if (actor.role === "mafia") actionError("마피아는 투표를 제안할 수 없습니다.");
      const vote = game.voteState;
      if (vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts) actionError("지금은 투표를 제안할 수 없습니다.");
      const rest = Math.ceil((Number(actor.proposeReadyAt || 0) - Date.now()) / 1000);
      if (rest > 0) actionError(`투표는 ${rest}초 뒤에 다시 제안할 수 있습니다.`);
      const nominees = [...new Set(Array.isArray(data.nominees) ? data.nominees.filter((id) => gamePlayer(game, id)?.alive) : [])];
      if (nominees.length !== 1) actionError("투표 제안에서는 지목 대상을 한 명만 선택할 수 있습니다.");
      const evidence = cleanText(data.evidenceText, 300);
      openVoteProposal(game, actor, gamePlayer(game, nominees[0]), assistantReasonIn(evidence), false, Date.now());
      if (!actor.isBot && nominees[0] !== actor.id) notePersuasion(game, nominees[0], actor.id, evidence, Date.now());
      if (vote.approvals.size >= voteQuorum(game)) beginVote(room);
    } else if (action === "vote.approve") {
      const vote = game.voteState;
      if (!actor.alive || (actor.role === "mafia" && actor.activePersonaId !== actor.id) || vote.status !== "proposal" || vote.approvals.has(actor.id)) actionError("본인 프로필로만 투표 제안을 승인할 수 있습니다.");
      vote.approvals.add(actor.id);
      if (vote.approvals.size >= voteQuorum(game)) beginVote(room);
    } else if (action === "vote.cancel") {
      actionError("제출된 투표 제안은 취소할 수 없습니다.");
    } else if (action === "vote.ballot") {
      const vote = game.voteState;
      const choice = String(data.playerId || "");
      const isSkip = choice === SKIP_BALLOT;
      const existing = vote.ballots.get(actor.id);
      const choices = voteBallotChoices(existing);
      const maxBallots = actor.jobId === "politician" ? 2 : 1;
      if (!actor.alive || (actor.role === "mafia" && actor.activePersonaId !== actor.id) || vote.status !== "active" || voteBallotDone(existing) || choices.length >= maxBallots || (!isSkip && (!vote.draft.nominees.includes(choice) || !gamePlayer(game, choice)?.alive))) actionError("남은 투표권이 없거나 선택할 수 없는 대상입니다.");
      choices.push(choice);
      vote.ballots.set(actor.id, { choices, done: actor.jobId !== "politician" || choices.length >= maxBallots });
      if (choices.length === 1) tally(game, actor, "vote");
      resolveVote(room);
    } else if (action === "vote.finish") {
      const vote = game.voteState;
      const existing = vote.ballots.get(actor.id);
      if (!actor.alive || actor.jobId !== "politician" || (actor.role === "mafia" && actor.activePersonaId !== actor.id) || vote.status !== "active" || voteBallotDone(existing) || !voteBallotChoices(existing).length) actionError("정치인의 남은 투표권이 있을 때만 선택을 마칠 수 있습니다.");
      vote.ballots.set(actor.id, { choices: voteBallotChoices(existing), done: true });
      resolveVote(room);
    } else if (action === "vote.chat") {
      if (!actor.alive || (actor.role === "mafia" && actor.activePersonaId !== actor.id) || game.voteState.status !== "active") actionError("본인 프로필로 투표 채팅을 사용할 수 있습니다.");
      const text = cleanText(data.text, 240);
      if (!text) actionError("메시지 내용을 입력해 주세요.");
      reports?.check(socket.session);
      const shown = impersonatedBy(game, actor) || actor;
      const message = { id: makeId("vchat"), controllerId: actor.id, authorId: shown.id, nickname: shown.nickname, avatarUrl: shown.avatarUrl || null, text, at: Date.now() };
      game.voteChat.push(message);
      reports?.sign(message, socket.session);
      if (game.voteChat.length > 80) game.voteChat.splice(0, game.voteChat.length - 80);
      if (!actor.isBot) botAnswerHuman(room, { text, inVote: true, displayPersonaId: shown === actor ? null : shown.id }, actor, Date.now());
    } else actionError("지원하지 않는 게임 동작입니다.");
    if (JOB_SKILL_ACTIONS.has(action) || (action === "facility.action" && actor.jobId === "power_worker" && ["power.repair", "power.hack"].includes(data.action))) tally(game, actor, "job_use");
    if (broadcast) broadcastRoom(room);
  }
  function gamePlayer(game, playerId) { return game.players.find((player) => player.id === playerId); }
  function voteBallotChoices(ballot) {
    if (Array.isArray(ballot)) return ballot.filter((choice) => typeof choice === "string");
    if (Array.isArray(ballot?.choices)) return ballot.choices.filter((choice) => typeof choice === "string");
    if (typeof ballot === "string") return [ballot];
    if (typeof ballot?.choice === "string") return Array(Math.max(1, Math.min(3, Number(ballot.weight) || 1))).fill(ballot.choice);
    return [];
  }
  function voteBallotDone(ballot) {
    if (typeof ballot?.done === "boolean") return ballot.done;
    return voteBallotChoices(ballot).length > 0;
  }
  function removeNomineeBallots(vote, nomineeId) {
    for (const [voterId, ballot] of vote.ballots) {
      const choices = voteBallotChoices(ballot).filter((choice) => choice !== nomineeId);
      if (choices.length !== voteBallotChoices(ballot).length) vote.ballots.set(voterId, { choices, done: voteBallotDone(ballot) });
    }
  }
  function resolveVote(room) {
    const game = room.game;
    const vote = game?.voteState;
    if (!vote || vote.status !== "active") return;
    const eligibleVoters = (vote.eligibleVoterIds || livingPlayers(game).map((player) => player.id)).filter((id) => gamePlayer(game, id)?.alive);
    const livingCount = livingPlayers(game).length;
    const counts = new Map([...vote.draft.nominees.filter((id) => gamePlayer(game, id)?.alive).map((id) => [id, 0]), [SKIP_BALLOT, 0]]);
    for (const [voterId, ballot] of vote.ballots) {
      // 보스의 기술로 빼앗긴 표는 세지 않는다.
      if (!eligibleVoters.includes(voterId) || game.lostVotes?.has(voterId)) continue;
      for (const nominee of voteBallotChoices(ballot)) if (counts.has(nominee)) counts.set(nominee, counts.get(nominee) + 1);
    }
    const skipCount = counts.get(SKIP_BALLOT) || 0;
    const elected = [...counts.entries()].filter(([id]) => id !== SKIP_BALLOT).sort((a, b) => b[1] - a[1])[0];
    const topCount = elected?.[1] || 0;
    const highestCount = Math.max(0, ...counts.values());
    const hasTie = highestCount > 0 && [...counts.values()].filter((amount) => amount === highestCount).length > 1;
    const humanHasVoted = eligibleVoters.some((id) => !gamePlayer(game, id)?.isBot && voteBallotChoices(vote.ballots.get(id)).length > 0);
    if (vote.draft?.botInitiated && !humanHasVoted && livingHumans(game).length) {
      if (Date.now() >= vote.endsAt) finishVoteAttempt(room, "사람 참가자가 투표하지 않아 이번 투표는 무효가 되었습니다.");
      return;
    }
    if (livingCount && skipCount > livingCount / 2) {
      finishVoteAttempt(room, livingPlayers(game).some((player) => player.isBot)
        ? "생존자 과반이 건너뛰기를 선택했습니다. 채팅에서 그 사람이 사건 때 어디 있었는지 말하면 봇이 더 잘 믿습니다."
        : "생존자 과반이 건너뛰기를 선택했습니다. 재투표할 수 있습니다.", { kind: "skip" });
      return;
    }
    if (livingCount && topCount > livingCount / 2 && !hasTie) {
      const target = gamePlayer(game, elected[0]);
      const wasMafia = target.role === "mafia";
      // 누군가 탈락한 투표만 기회를 쓴다. 마피아가 헛된 투표로 기회를 없애지 못하게 한다.
      vote.attemptsUsed += 1;
      eliminate(game, target);
      noteLeads(game, target.id, wasMafia);
      const mafiaLeft = livingPlayers(game).filter((player) => player.role === "mafia").length;
      if (wasMafia) revealMafia(game, target);
      finishVoteAttempt(room, wasMafia
        ? `투표로 마피아 ${target.nickname}님을 찾아냈습니다. ${mafiaLeft ? `남은 마피아는 ${mafiaLeft}명입니다.` : "시민 팀이 승리했습니다."}`
        : `${target.nickname}님이 과반 표를 받아 탈락했습니다.`, { kind: wasMafia ? "mafia" : "wrong", targetId: target.id });
      if (wasMafia) for (const [voterId, ballot] of vote.ballots) if (voteBallotChoices(ballot).includes(target.id)) tally(game, gamePlayer(game, voterId), "vote_hit");
      if (!mafiaLeft) endGame(room, "citizen", "투표로 마피아를 모두 찾아내 시민 팀이 승리했습니다.");
      else checkTeamVictory(room, "생존 마피아 수가 시민 수 이상이 되어 마피아 팀이 승리했습니다.");
      return;
    }
    const completedVoters = eligibleVoters.filter((id) => voteBallotDone(vote.ballots.get(id))).length;
    if (completedVoters < eligibleVoters.length && Date.now() < vote.endsAt) return;
    const reason = hasTie ? "표가 같아서 아무도 탈락하지 않았습니다." : "과반 표를 받은 사람이 없어 투표가 무효가 되었습니다.";
    finishVoteAttempt(room, `${reason} 재투표할 수 있습니다.`, { kind: "miss" });
  }
  function finishVoteAttempt(room, result, outcome = { kind: "miss" }) {
    const game = room.game;
    const vote = game?.voteState;
    if (!vote || vote.status !== "active") return;
    vote.status = "idle";
    vote.lastResult = result;
    vote.lastOutcome = outcome;
    vote.draft = null;
    vote.proposalEndsAt = 0;
    vote.approvals.clear();
    vote.ballots.clear();
    vote.eligibleVoterIds = [];
    vote.startedAt = 0;
    vote.endsAt = 0;
    game.lostVotes = null;
    game.voteChat = [{ id: makeId("vchat"), authorId: "system", nickname: "안내", text: result, at: Date.now() }];
    game.messages.push({ id: makeId("msg"), system: true, kind: "vote-ended", nickname: "SYSTEM", text: "투표가 종료되었습니다.", at: Date.now() });
    if (game.messages.length > 500) game.messages.splice(0, game.messages.length - 500);
    broadcastRoom(room);
  }
  function shortPlace(point) { return locationLabel(point).split(" ")[1] || "강남"; }
  // 사람이 마피아만 남았다면 시민 봇끼리 투표할 수 있어야 한다. 그래서 시민인 사람만 센다.
  function livingHumans(game) { return game.players.filter((player) => player.alive && !player.isBot && !player.disconnected && player.role === "citizen"); }
  function routeTo(game, player, point, now, tolerance = 10) {
    if (!point || Number(game.transitPausedUntil || 0) > now || frozenUntil(game, player, now)) return false;
    if (player.transit?.direction === "route" && distanceBetween(player.transit.destination, point) <= tolerance) return true;
    player.transit = {
      id: player.transit?.id || `BUS-${String(++game.nextVehicleId).padStart(2, "0")}`,
      direction: "route", destination: { x: point.x, y: point.y },
      nextMoveAt: player.transit?.direction === "route" ? player.transit.nextMoveAt : nextTransitMoveAt(game, player, now),
      lastProgressAt: now,
    };
    return true;
  }
  // 사칭 중인 봇은 먼저 꺼낸 말만 그 사람인 척한다. 대답까지 그러면 누가 답했는지 헷갈린다.
  function botDisguise(game, bot, text, isReply) {
    const target = isReply ? null : impersonatedBy(game, bot);
    return target && !text.includes(target.nickname) ? target : null;
  }
  // 기본 테마 27편 보스의 기술. 온 도시의 소리가 사라진 동안에는 아무도 말할 수 없다. 투표가 열리면 말할 수 있다.
  const soundless = (game, now = Date.now()) => now < Number(game.mutedUntil || 0) && game.voteState?.status !== "active";
  function botChat(game, bot, text, now = Date.now(), replyToId = null, meta = null) {
    if (soundless(game, now)) return;
    const personaId = bot.role === "mafia" ? (bot.activePersonaId || bot.id) : bot.id;
    const shownAs = botDisguise(game, bot, text, Boolean(replyToId) || meta?.intent === "life");
    const constraints = game.profileChatConstraints.get(personaId) || [];
    if (constraints.length) {
      const length = constraints.shift();
      text = game.commander ? game.commander.ack(length) : BotBrain.exactLine(length, game.botSaid || []);
      if (!constraints.length) game.profileChatConstraints.delete(personaId);
      meta = null;
    }
    const message = { id: makeId("msg"), controllerId: bot.id, personaId, displayPersonaId: shownAs?.id || null, displayNickname: shownAs?.nickname || null, displayAvatarUrl: shownAs?.avatarUrl || null, text: cleanText(text, 240), at: now, botConversationReply: Boolean(replyToId), replyToId, meta, side: BotLife.faceOf(game, shownAs || bot, now) };
    game.messages.push(message);
    if (game.messages.length > 500) game.messages.splice(0, game.messages.length - 500);
    bot.botLastSpokeAt = now;
    return message.id;
  }
  // 봇의 말은 세 언어로 함께 만든다. 게임 안에서는 한국어로 다루고, 보낼 때 보는 사람의 언어로 바꾼다.
  function botWords(game, words) {
    if (!words.ko) return "";
    const made = game.botWords ||= new Map();
    if (made.size > 1_500) made.delete(made.keys().next().value);
    made.set(cleanText(words.ko, 300), words);
    return words.ko;
  }
  function languageOf(playerId) { return sockets.get(playerId)?.lang || "ko"; }
  function botLine(game, bot, intent, slots = {}) {
    const quirk = BotBrain.quirkIn(bot, intent, game.players.filter((player) => !player.alive).length), real = quirk ? null : BotLife.real(game, bot, intent, slots);
    return botWords(game, quirk || (real ? lifeWords(game, bot, real, slots) : BotBrain.lineIn(bot, intent, slots, game.botSaid || [])));
  }
  // 이웃이 떠난 뒤에는 입버릇을 붙이지 않는다. 핑크핑크의 사람들만 끝까지 밝은 척하며 말끝을 지킨다.
  function lifeWords(game, bot, text, slots) { return BotBrain.voiced(bot, text, slots, { habit: game.players.every((player) => player.alive) || BotMind.hides(bot) }); }
  const lifeSaid = (game, bot, text, slots) => botWords(game, lifeWords(game, bot, text, slots));
  // 무슨 일을 하느냐는 물음에 하는 대답. 한 번 한 말은 끝까지 지킨다. 숨길지 꾸밀지는 성격이 정하고 정체와는 상관없다.
  const TOLD_JOBS = ["doctor", "warden", "power_worker", "racer", "bus_union", "trader", "herbalist", "watcher"];
  function botJobAnswer(game, bot, open, now) {
    if (!game.life || !BotLife.Heart || !bot.castId) return Math.random() < open ? botLine(game, bot, "job", { j: JOBS[bot.jobId] || JOBS.civilian }) : botLine(game, bot, "jobHide");
    bot.botToldJob ||= Math.random() >= open ? "hide" : Math.random() < (bot.castId === "classic-jinwoo" ? 0.75 : BotMind.patternOf(bot).lie) ? randomOf(TOLD_JOBS) : bot.jobId || "civilian";
    if (bot.botToldJob === "hide") return botLine(game, bot, "jobHide");
    BotLife.Heart.claimed(game, bot, BotLife.Heart.kindOfWork(JOBS[bot.botToldJob]), now);
    return botLine(game, bot, "job", { j: JOBS[bot.botToldJob] });
  }
  // 부탁받은 일을 정말 할 수 있으면 한다. 하겠다는 말은 누구나 똑같이 하고, 되는지는 본인만 안다.
  function botDoAsked(room, bot, kind, target, now) {
    const { game } = room;
    if (!bot.alive || game.ended || !JOB_ABILITIES[bot.jobId] || bot.jobUsesLeft === 0 || now < Number(bot.jobReadyAt || 0)) return;
    const citizen = bot.role === "citizen", aimed = target && target.id !== bot.id && !target.disconnected ? { targetId: target.id } : null;
    try {
      if (kind === "revive" && bot.jobId === "doctor" && citizen && aimed && !target.alive && !game.revealedMafiaIds.has(target.id)) return useJobAbility(room, bot, aimed, now);
      if (kind === "lock" && bot.jobId === "warden" && citizen && aimed && target.alive) return useJobAbility(room, bot, aimed, now);
      const planned = planJobAbility(game, bot, now);
      if (planned) useJobAbility(room, bot, planned.data, now);
    } catch { /* 지금은 쓸 수 없는 때다 */ }
  }
  // 캐릭터 봇이 사는 이야기(bot-life.js)가 게임에서 할 수 있는 일. 정체는 알려 주지 않는다.
  function lifeApi(room, now) {
    const { game } = room;
    return {
      work: (bot) => botSay(game, bot, botJobAnswer(game, bot, 0.75, now), { now, meta: { intent: "life" } }),
      use: (bot, kind, target) => botDoAsked(room, bot, kind, target, now),
      say: (bot, text, slots) => botSay(game, bot, botWords(game, lifeWords(game, bot, text, slots)), { now, readMs: randomInt(300, 1_000), meta: { intent: "life" }, haste: 0.6 }),
      follow: (bot, friend) => Object.assign(bot, { botFollowId: friend.id, botFollowUntil: now + randomInt(40_000, 80_000) }),
      send: (bot, facilityId) => { const spot = game.facilities[facilityId]; if (bot.mind && spot) bot.mind.goal = { kind: "place", until: now + randomInt(90_000, 150_000), point: { x: spot.x, y: spot.y } }; },
    };
  }
  // 바로 보내지 않고, 읽는 시간과 타자 치는 시간을 둔다.
  // ---------- 캐릭터의 마음 ----------
  // 죽음, 억울한 투표, 정전, 의심이 마음에 쌓이면 무너진다. 누가 곁에 있어 주거나 이름을 불러 말을 걸면 돌아온다.
  // 시민과 마피아가 똑같이 무너지므로 정체를 알려 주지 않고, 투표의 근거도 바꾸지 않는다.
  const isSnapped = (bot, now) => now < Number(bot.mind?.until || 0);
  function knownSpot(player) { return player.positionHistory?.[player.positionHistory.length - 1]?.position || null; }
  function nearestKnown(game, bot) {
    return livingPlayers(game).filter((player) => player !== bot && knownSpot(player)).map((player) => ({ player, spot: knownSpot(player), gap: distanceBetween(bot.position, knownSpot(player)) })).sort((a, b) => a.gap - b.gap)[0] || null;
  }
  function botMindTick(game, bot, now) {
    const play = BotBrain.playOf(bot);
    if (!play.snap) return;
    const mind = BotMind.open(bot, now);
    // 저마다 마음 쓰는 사람이 한 명 있다. 역할과 상관없이 처음에 정해지고, 그 사람을 잃으면 크게 흔들린다.
    mind.dear ||= randomOf(game.players.filter((player) => player !== bot)).id;
    const seconds = Math.max(0, Math.min(5, (now - mind.at) / 1000)), vote = game.voteState, falls = game.deaths.filter((death) => death.targetKind !== "bystander");
    mind.at = now;
    for (const death of falls.slice(mind.deaths)) {
      // 암살 자리에 가까웠는지는 넣지 않는다. 가까이 있던 사람만 흔들리면 그것이 단서가 되어 버린다.
      const close = death.targetId === mind.dear ? 0.3 : 0;
      BotMind.hurt(bot, 0.16 + close * 0.5, 0.42 + close), BotMind.drift(bot, 0.22);
      // 매달리던 것에서 새 단서가 나오면 의욕이 솟는다.
      if (["record", "clock", "blood", "scene", "tip"].includes(play.obsess)) BotMind.cheer(bot, 0.16);
    }
    mind.deaths = falls.length;
    if (vote.lastOutcome && mind.outcome !== vote.lastOutcome) {
      mind.outcome = vote.lastOutcome;
      // 모두에게 보이는 투표 결과에만 반응한다. 마피아도 겉으로는 똑같이 기뻐하고 괴로워한다.
      if (vote.lastOutcome.kind === "wrong") { mind.wrongs += 1; BotMind.hurt(bot, play.obsess === "vote" ? 0.24 : 0.16, play.obsess === "vote" ? 0.45 : 0.3); BotMind.drift(bot, 0.2); }
      if (vote.lastOutcome.kind === "mafia") BotMind.cheer(bot, play.obsess === "vote" ? 0.4 : 0.3), BotMind.drift(bot, -0.4);
    }
    // 지목당한 일은 넣지 않는다. 마피아가 더 자주 지목당하므로, 무너진 얼굴이 정체의 단서가 되어 버린다.
    if (game.powerActiveUntil > now) mind.stress += seconds * (play.obsess === "power" || play.view === "fear" ? 0.006 : 0.002), BotMind.drift(bot, seconds * 0.003);
    const beside = livingPlayers(game).some((player) => player !== bot && distanceBetween(bot.position, player.position) <= 120);
    BotMind.drift(bot, seconds * 0.0004);
    // 빠져들거나 가라앉은 것이 말로 드러난다. 말이 없는 사람은 속으로만 겪는다.
    const change = BotMind.pass(bot, now, seconds);
    if (change && !isSnapped(bot, now) && !bot.quirksSaid?.includes(change) && Math.random() < BotBrain.voiceOf(bot).talk + 0.2) botSay(game, bot, botLine(game, bot, change), { now, readMs: 900 });
    if (isSnapped(bot, now)) {
      mind.near += beside ? seconds : 0;
      if (mind.called || mind.near >= 15) {
        Object.assign(mind, { until: 0, stress: 0.2, far: 0, low: mind.low * 0.4, near: 0, called: false, restUntil: now + 240_000 });
        botSay(game, bot, botLine(game, bot, "calm"), { now, readMs: 1_200 });
      }
      return;
    }
    if (mind.until) Object.assign(mind, { until: 0, stress: 0.4, far: 0.3, restUntil: now + 240_000 });
    mind.stress = Math.max(0, mind.stress - seconds * 0.0018);
    // 실력이 아주 높은 봇은 흔들려도 무너지지는 않는다.
    if (!BotMind.isBroken(bot) || mind.snaps >= 2 || now < mind.restUntil || bot.skill > 0.7) return;
    Object.assign(mind, { until: now + randomInt(60_000, 90_000), snaps: mind.snaps + 1, near: 0, called: false });
    botSay(game, bot, botLine(game, bot, "snap"), { now, readMs: 600 });
  }
  function botSnapMove(game, bot, now) {
    const shape = BotBrain.playOf(bot).snap, other = nearestKnown(game, bot);
    if (shape === "freeze" || shape === "silent" || bot.transit && shape !== "rush") return false;
    if (shape === "cling") return other && other.gap > 60 ? routeTo(game, bot, other.spot, now, 40) : false;
    if (shape === "isolate") return other && other.gap < 1_200 ? routeTo(game, bot, fleePoint(bot.position, other.spot), now) : false;
    if (shape === "rush") {
      const incident = BotBrain.incidentsOf(game, now, 300_000).sort((a, b) => b.at - a.at)[0];
      if (bot.transit) return false;
      return incident && distanceBetween(bot.position, incident) > 60 ? routeTo(game, bot, { x: incident.x, y: incident.y }, now, 30) : (assignBotTransitDestination(game, bot, now), true);
    }
    // drift: 아무도 알아보지 못한 채 멈춰 있거나 정처 없이 걷는다.
    if (shape === "drift") return Math.random() < 0.5 ? false : routeTo(game, bot, clampToWorld({ x: bot.position.x + randomInt(-500, 500), y: bot.position.y + randomInt(-500, 500) }), now, 30);
    // repeat: 같은 자리를 왔다 갔다 한다.
    bot.botPaceSide = !bot.botPaceSide;
    return routeTo(game, bot, clampToWorld({ x: bot.position.x + (bot.botPaceSide ? 70 : -70), y: bot.position.y }), now, 5);
  }
  // 사람 곁에 있으려 하거나 피하는 마음. 따라가기로 했으면 다음 차례부터 그 사람의 마지막 위치로 간다.
  function botCompany(game, bot, play, now) {
    if (play.near > 0 && Math.random() < play.near * 0.4) {
      const dear = gamePlayer(game, bot.mind?.dear), friend = dear?.alive && knownSpot(dear) && Math.random() < 0.5 ? { player: dear } : nearestKnown(game, bot);
      if (friend) Object.assign(bot, { botFollowId: friend.player.id, botFollowUntil: now + randomInt(30_000, 70_000) });
      return false;
    }
    if (play.near < 0 && Math.random() < -play.near * 0.6) {
      const spots = livingPlayers(game).filter((player) => player !== bot).map(knownSpot).filter(Boolean);
      const places = Array.from({ length: 5 }, () => ({ x: randomInt(300, WORLD_SIZE - 300), y: randomInt(300, WORLD_SIZE - 300) }));
      const lonely = places.map((place) => ({ place, gap: Math.min(9_999, ...spots.map((spot) => distanceBetween(place, spot))) })).sort((a, b) => b.gap - a.gap)[0];
      return routeTo(game, bot, lonely.place, now);
    }
    return false;
  }
  // 지금 하려는 일. 정처 없이 다니는 대신 마음이 향하는 곳으로 간다. 닿으면 의욕이 오르고 다음 목표를 세운다.
  const PLACE_OF = { church: "church", restaurant: "restaurant", power: "power", water: "water", garage: "garage", bus: "garage" };
  function botGoalMove(game, bot, now) {
    const mind = bot.mind;
    if (!mind) return false;
    if (mind.goal && distanceBetween(bot.position, mind.goal.point) <= 400) { BotMind.cheer(bot, 0.18, false); mind.goal = null; }
    if (mind.goal && now < mind.goal.until) return routeTo(game, bot, mind.goal.point, now, 60);
    mind.goal = null;
    const kind = BotMind.chooseGoal(bot), play = BotBrain.playOf(bot);
    let spot = null;
    if (kind === "place") {
      const facility = game.facilities[PLACE_OF[play.obsess]], incident = facility ? null : BotBrain.incidentsOf(game, now, 300_000).sort((a, b) => b.at - a.at)[0];
      spot = facility || incident || null;
    }
    if (kind === "guard") spot = nearestKnown(game, bot)?.spot || null;
    if (kind === "watch" || kind === "place" && !spot) { const top = botSuspicions(game, bot, now)[0]; mind.looks += 1; spot = top?.why ? knownSpot(top.player) : null; }
    if (kind === "hide") { const near = nearestKnown(game, bot); spot = near && fleePoint(bot.position, near.spot); }
    if (!spot) return false;
    const angle = Math.random() * Math.PI * 2, gap = randomInt(60, 260);
    mind.goal = { kind, until: now + randomInt(90_000, 150_000), point: clampToWorld({ x: Math.round(spot.x + Math.cos(angle) * gap), y: Math.round(spot.y + Math.sin(angle) * gap) }) };
    return routeTo(game, bot, mind.goal.point, now, 60);
  }
  function botFollowMove(game, bot, now) {
    const friend = now < Number(bot.botFollowUntil || 0) ? gamePlayer(game, bot.botFollowId) : null;
    if (!friend?.alive) return null;
    const known = knownSpot(friend);
    return known && distanceBetween(bot.position, known) > 60 ? routeTo(game, bot, known, now, 50) : false;
  }
  function botSay(game, bot, lines, { now = Date.now(), readMs = null, meta = null, replyToId = null, inVote = false, haste = 1 } = {}) {
    const texts = (Array.isArray(lines) ? lines : [lines]).filter(Boolean);
    if (!texts.length || !bot?.alive) return false;
    const queue = game.botSpeech ||= [];
    const said = game.botSaid ||= [];
    let at = Math.max(now + (readMs ?? BotBrain.readingMs(bot)), ...queue.filter((item) => item.botId === bot.id).map((item) => item.dueAt + 500));
    texts.forEach((text, index) => {
      const typing = BotBrain.typingMs(bot, text) * haste;
      queue.push({ botId: bot.id, text, dueAt: at + typing, replyToId, inVote, meta: index === texts.length - 1 ? meta : null });
      at += typing + randomInt(400, 1_300);
      said.push(text);
    });
    if (said.length > 45) said.splice(0, said.length - 45);
    return true;
  }
  function botSpeechTick(game, now) {
    const queue = game.botSpeech ||= [];
    let changed = false;
    game.botSpeech = queue.filter((item) => {
      const bot = gamePlayer(game, item.botId);
      if (!bot?.alive || now - item.dueAt > 25_000) return false;
      if (item.dueAt > now) return true;
      if (item.inVote) {
        // 투표 창의 토론 칸에 쓰는 말. 그사이 투표가 끝났으면 하지 않는다.
        if (game.voteState.status !== "active") return false;
        const shown = botDisguise(game, bot, item.text, Boolean(item.replyToId)) || bot;
        game.voteChat.push({ id: makeId("vchat"), controllerId: bot.id, authorId: shown.id, nickname: shown.nickname, avatarUrl: shown.avatarUrl || null, text: item.text, at: now });
        if (game.voteChat.length > 80) game.voteChat.splice(0, game.voteChat.length - 80);
      } else botChat(game, bot, item.text, now, item.replyToId, item.meta);
      changed = true;
      return false;
    });
    return changed;
  }
  function botSuspicions(game, bot, now = Date.now()) {
    const ranked = game.commander ? game.commander.rank(game, bot, now) : BotBrain.suspicions(game, bot, now);
    return bot.role === "mafia" ? ranked.filter((entry) => entry.player.role === "citizen") : ranked;
  }
  // 한 명만 더 암살당하면 지는 때. 건너뛰어도 시민에게 다음 기회가 없으므로, 확신이 없어도 남은 사람 가운데 가장 의심스러운 사람을 고른다.
  function isLastStand(game) {
    const alive = livingPlayers(game), mafia = alive.filter((player) => player.role === "mafia").length;
    return mafia > 0 && alive.length - mafia <= mafia + 1;
  }
  function lastStandSuspects(game, bot, now = Date.now()) {
    if (bot.role !== "citizen" || !isLastStand(game)) return null;
    return botSuspicions(game, bot, now).slice(0, livingPlayers(game).filter((player) => player.role === "mafia").length).map((entry) => entry.player.id);
  }
  // 이 봇이 지금 가장 의심하는 사람과 그 이유를 말로 만든다.
  function botOpinion(game, bot, now, targetId = null, least = 0.45) {
    const ranked = botSuspicions(game, bot, now);
    const top = targetId ? ranked.find((entry) => entry.player.id === targetId) : BotBrain.leaning(bot, ranked)[0];
    return top?.why && top.score >= least ? botOpinionOf(game, bot, top) : null;
  }
  function botOpinionOf(game, bot, { player, score = 0, why }) {
    const slots = {
      n: player.nickname,
      p: why.incident ? shortPlace(why.incident) : "",
      q: why.record ? shortPlace(why.record.position) : "",
      a: why.from ? shortPlace(why.from) : "",
      b: why.to ? shortPlace(why.to) : "",
    };
    return { target: player, score, kind: why.kind, text: botLine(game, bot, why.kind, slots), slots };
  }
  function botClaim(game, bot, opinion, now) {
    const brain = BotBrain.remember(bot, [], now);
    brain.lastClaim = { targetId: opinion.target.id, kind: opinion.kind, slots: opinion.slots, at: now };
    game.botClaims ||= new Map();
    game.botClaims.set(opinion.target.id, now);
    noteAccuser(game, opinion.target.id, bot.id, now);
  }
  // 누가 누구를 의심한다고 말했는지 적어 둔다. 여럿이 같은 사람을 가리키면 봇도 함께 의심한다.
  function noteAccuser(game, targetId, speakerId, now) {
    const said = (game.accusers ||= new Map()).get(targetId) || new Map();
    said.set(speakerId, now);
    game.accusers.set(targetId, said);
  }
  // 모두가 볼 수 있는 단서와 남들의 말로 본 의심. 제 눈으로 못 본 봇도 이만큼은 함께 의심한다.
  function sharedDoubt(game, bot, target, now) {
    const board = BotBrain.suspicions(game, PUBLIC_JUDGE, now), place = board.findIndex((entry) => entry.player.id === target.id);
    if (place < 0) return 0;
    const left = Math.max(1, livingPlayers(game).filter((player) => player.role === "mafia").length), next = board[left]?.score ?? 0;
    const clear = place < left && board[place].why ? Math.max(0, Math.min(0.8, 0.1 + (board[place].score - next) * 0.6)) : 0;
    const others = livingPlayers(game).filter((player) => player.id !== bot.id && player.id !== target.id), said = game.accusers?.get(target.id);
    const backers = others.filter((player) => game.voteState.approvals.has(player.id) || now - Number(said?.get(player.id) || 0) < 240_000);
    // 사람이 앞장선 의심은 그대로 믿고 따라간다. 봇끼리만 몰아가면 게임이 금방 끝나므로 조금만 따라간다.
    // 보스의 기술로 누명을 쓴 사람은 한동안 모두가 더 의심한다.
    const framed = now < Number(game.artDoubts?.get(target.id) || 0) ? 0.45 : 0;
    return framed + (clear + backers.length / Math.max(1, others.length) * (clear ? 0.6 : 0.2)) * (backers.some((player) => !player.isBot && !onAuto(player)) ? 1 : 0.15);
  }
  /* 사람의 설득. 봇은 말한 근거를 공개된 기록과 맞춰 본다. 맞으면 더 믿고, 다르면 오히려 덜 믿으며 어디가 다른지 말한다.
     여러 번 말할수록 믿지만, 기록으로 보아 사건 자리에 갈 수 없던 사람은 아무리 말해도 믿지 않는다. 앞장서서 시민을 내보낸 사람의 말도 덜 믿는다. */
  function notePersuasion(game, targetId, speakerId, text, now) {
    const said = (game.persuasion ||= new Map()).get(targetId) || new Map(), mine = said.get(speakerId) || { count: 0, truth: 0, lies: 0, at: 0 }, checked = checkClaims(game, gamePlayer(game, targetId), text, now);
    if (now - mine.at > 300_000) mine.count = 0;
    if (!mine.count || now - mine.at > 5_000) mine.count = Math.min(4, mine.count + 1);
    if (checked > 0) mine.truth = 1;
    if (checked < 0) { mine.lies = Math.min(3, mine.lies + 1); (game.leadRecord ||= new Map()).set(speakerId, Number(game.leadRecord.get(speakerId) || 0) - 0.4); }
    mine.checked = checked;
    mine.at = now;
    said.set(speakerId, mine);
    game.persuasion.set(targetId, said);
  }
  // 근거가 사실인지 기록과 맞춰 본다. 1 맞음, -1 다름, 0 기록으로는 알 수 없음(직접 봤다, 능력으로 알았다)
  function checkClaims(game, target, text, now) {
    if (!target) return 0;
    const claims = BotBrain.claimsIn(text), fit = recordFit(game, target, now), marks = [], dongOf = (point) => locationLabel(point).split(" ")[1];
    const places = GANGNAM_LEGAL_DONGS.filter((name) => String(text).includes(name));
    for (const place of places) {
      const there = BotBrain.incidentsOf(game, now).filter((incident) => dongOf(incident) === place), records = (target.positionHistory || []).filter((record) => now - record.at < 600_000);
      const beside = there.some((incident) => { const record = BotBrain.recordNear(target, incident.at); return record && distanceBetween(record.position, incident) <= 900; });
      if (beside || records.some((record) => dongOf(record.position) === place)) marks.push(1); else if (records.length) marks.push(-1);
    }
    if (claims.near && !places.length) marks.push(fit.near ? 1 : fit.far ? -1 : 0);
    if (claims.jump) marks.push(BotBrain.suspicions(game, PUBLIC_JUDGE, now).find((entry) => entry.player.id === target.id)?.reasons.some((reason) => reason.kind === "suspectJump") ? 1 : -1);
    return marks.some((mark) => mark < 0) ? -1 : marks.some((mark) => mark > 0) ? 1 : 0;
  }
  // 공개된 기록만 본다: 사건 때 가까이 있던 횟수와, 가장 빠른 버스로도 그 자리에 갈 수 없던 사건
  function recordFit(game, target, now) {
    let near = 0, far = 0, proof = null;
    for (const incident of BotBrain.incidentsOf(game, now)) {
      const record = BotBrain.recordNear(target, incident.at);
      if (!record) continue;
      const away = distanceBetween(record.position, incident);
      if (away > 700 + record.gap / 1000 * 70) { far += 1; proof = record; } else if (away <= 900) near += 1;
    }
    // 마피아가 여럿이면 한 사건의 알리바이로는 풀려나지 못한다.
    const alone = livingPlayers(game).filter((player) => player.role === "mafia").length === 1;
    return { near, far, proof, innocent: alone && far > near, away: far > 0 && near === 0 };
  }
  function persuasionOf(game, bot, target, now) {
    if (bot.role !== "citizen" || bot.id === target.id) return null;
    const speakers = [...(game.persuasion?.get(target.id) || [])].filter(([id, mine]) => id !== target.id && now - mine.at < 300_000);
    if (!speakers.length) return null;
    const fit = recordFit(game, target, now), place = BotBrain.suspicions(game, PUBLIC_JUDGE, now).findIndex((entry) => entry.player.id === target.id);
    const values = speakers.map(([id, mine]) => mine.count * 0.25 + (mine.truth ? 0.3 : 0)
      // 기록으로 확인할 수 없는 말은 그 사람을 얼마나 믿느냐에 달렸다.
      + (mine.truth || mine.lies ? 0 : Math.max(-0.18, Math.min(0.18, BotLife.Heart.belief(game, bot, gamePlayer(game, id)) * 0.35))) - mine.lies * 0.3 - (fit.away ? 0.3 : 0) + Math.max(-0.7, Math.min(0.35, Number(game.leadRecord?.get(id) || 0) * 0.35)));
    const value = Math.max(...values) + (speakers.length - 1) * 0.15 + ([0.35, 0.2, 0.1][place] || 0);
    return { checked: speakers.sort((first, second) => second[1].at - first[1].at)[0][1].checked, value: fit.innocent ? 0 : value, innocent: fit.innocent, away: fit.away, proof: fit.proof, doubted: speakers.every(([id]) => Number(game.leadRecord?.get(id) || 0) < 0), follow: fit.innocent ? 0 : Math.max(0.05, Math.min(0.97, (value - 0.5) / 0.3)) };
  }
  // 투표가 끝나면 앞장선 사람의 말이 맞았는지 봇도 기억한다.
  function noteLeads(game, targetId, hit) {
    for (const [id] of game.persuasion?.get(targetId) || []) (game.leadRecord ||= new Map()).set(id, Number(game.leadRecord.get(id) || 0) + (hit ? 1 : -1));
  }
  // 마피아 봇은 공개된 기록과 맞는 말만 한다. 시민 봇은 지금 있는 곳을 말한다.
  function botPlaceNow(bot) {
    const latest = bot.positionHistory?.[bot.positionHistory.length - 1];
    return shortPlace(bot.role === "mafia" && latest ? latest.position : bot.position);
  }
  function botAlibiPlace(game, bot, now) {
    const incident = BotBrain.incidentsOf(game, now).sort((a, b) => b.at - a.at)[0];
    const record = incident ? BotBrain.recordNear(bot, incident.at) : null;
    return record ? shortPlace(record.position) : botPlaceNow(bot);
  }
  function botDestinationName(game, bot) {
    if (bot.role === "mafia") return "";
    const destination = bot.transit?.destination;
    if (!destination) return "";
    const facility = Object.values(game.facilities).find((item) => item?.name && distanceBetween(item, destination) <= 10);
    return facility?.name || shortPlace(destination);
  }
  function talkativeBots(game, { exclude = [], count = 1, talk = 1, now = Date.now(), gapMs = 7_000 } = {}) {
    const busy = new Set((game.botSpeech || []).map((item) => item.botId));
    return livingPlayers(game)
      .filter((player) => player.isBot && !(isSnapped(player, now) && BotBrain.playOf(player).snap === "silent") && !exclude.includes(player.id) && !busy.has(player.id) && now - Number(player.botLastSpokeAt || 0) >= gapMs)
      .map((bot) => ({ bot, order: Math.random() / Math.max(0.05, BotBrain.voiceOf(bot).talk * talk) }))
      .sort((a, b) => a.order - b.order)
      .slice(0, count).map((item) => item.bot);
  }
  // 이름을 부르지 않아도, 방금 내 말에 답한 봇에게 이어서 하는 말로 본다.
  function botTalkingWith(game, sender, now) {
    for (const said of [...game.messages].reverse()) {
      if (now - Number(said.at || 0) > 25_000) return null;
      const bot = said.replyToId ? gamePlayer(game, said.controllerId) : null;
      if (bot?.isBot && bot.alive && game.messages.find((item) => item.id === said.replyToId)?.controllerId === sender.id) return bot;
    }
    return null;
  }
  function botAnswerHuman(room, message, sender, now) {
    const game = room.game;
    const text = String(message.text || "");
    // 봇도 화면에 보이는 이름만 안다. 사칭한 말에는 그 이름의 사람에게 하듯 답한다.
    const speaker = gamePlayer(game, message.displayPersonaId) || sender;
    const mentioned = BotBrain.mentionedPlayers(text, game.players.filter((player) => player.id !== sender.id && player.id !== speaker.id));
    // 이름을 부르며 몰아가는 말이면, 다른 말이 섞여 있어도 의심으로 듣는다.
    const intent = mentioned.some((player) => player.alive) && BotBrain.blames(text) ? "accuse" : BotBrain.understand(text), toYou = /너|니가|네가/.test(text) || BotWords.SAYS_YOU.test(text);
    const partner = mentioned.length || message.inVote || !(["other", "insult", "private", "askWhy", "askDoing"].includes(intent) || (intent === "accuse" && toYou)) ? null : botTalkingWith(game, sender, now);
    if (partner) mentioned.push(partner);
    const addressed = mentioned.filter((player) => player.isBot && player.alive);
    // 무너진 사람의 이름을 불러 말을 걸면 돌아온다.
    for (const bot of addressed) { if (isSnapped(bot, now)) bot.mind.called = true; BotMind.cheer(bot, BotMind.OF[bot.castId] === "attention" ? 0.25 : 0.12); if (!["accuse", "insult", "voteCall"].includes(intent)) BotLife.called(game, bot, speaker, now); }
    const reply = (bot, lines, options = {}) => botSay(game, bot, lines, {
      now, readMs: BotBrain.readingMs(bot, text) + Number(options.after || 0), replyToId: message.inVote ? null : message.id, meta: message.inVote ? null : options.meta || null, inVote: Boolean(message.inVote),
    });
    const others = (count, talk = 1, exclude = []) => talkativeBots(game, { count, talk, now, gapMs: 2_500, exclude: [sender.id, speaker.id, ...exclude] });
    const answerers = (count) => (addressed.length ? addressed.slice(0, 3) : others(count));

    // 제 일을 말했다. 참인지는 아무도 모르고, 믿을지는 듣는 사람에게 달렸다.
    const wasAsked = now - Number(game.life?.heart.asked.get(speaker.id) || 0) < 60_000, work = game.life && !message.inVote ? BotLife.Trust.claimIn(text, wasAsked) : null;
    if (work) { BotLife.Heart.claimed(game, speaker, work, now); if (!addressed.length) return; }
    if (game.life && addressed.length && BotLife.Trust.isSorry(text)) {
      const said = addressed.slice(0, 2).map((bot) => [bot, BotLife.Heart.apology(game, bot, speaker)]).filter(([, line]) => line);
      said.forEach(([bot, line]) => reply(bot, lifeSaid(game, bot, line, { n: speaker.nickname })));
      if (said.length) return;
    }
    const order = game.life && !message.inVote ? BotLife.Trust.orderIn(text) : null;
    if (order) {
      // 떠난 사람 이름이 있어야 살리라는 말이고, 산 사람 이름이 둘이면 뒤엣사람을 가두라는 말이다.
      const gone = mentioned.find((player) => !player.alive), asked = (addressed.length ? addressed : livingPlayers(game).filter((bot) => bot.isBot && bot.id !== speaker.id && game.life.heart.claims.get(bot.id)?.kind === order)).slice(0, 1);
      const target = order === "revive" ? gone : order === "lock" ? mentioned.filter((player) => player.alive && player !== asked[0]).sort((a, b) => text.indexOf(b.nickname) - text.indexOf(a.nickname))[0] : null;
      if (order === "lock" && target) BotLife.Heart.called(game, speaker, order, target, now);
      if (asked.length && (order === "light" || order === "any" || target)) {
        const said = BotLife.Heart.command(game, asked[0], speaker, order, target, now);
        if (said) { reply(asked[0], lifeSaid(game, asked[0], said.line, { n: speaker.nickname })); return; }
      }
    }
    const facilityId = BotEngine.facilityRequestFromText(text);
    if (facilityId && addressed.length && (/부탁|가 ?주|가 ?줘|해 ?주|해 ?줘|도와|대신|가 ?봐|가 ?자|갈래/.test(text) || BotWords.ASKS_FAVOR.test(text))) {
      for (const bot of addressed.slice(0, 2)) {
        const slots = { n: speaker.nickname, f: game.facilities[facilityId].name };
        const mood = BotLife.Heart.favor(game, bot, speaker, now);
        if (mood) { reply(bot, lifeSaid(game, bot, randomOf(BotLife.Trust.TRUST[mood]), slots)); continue; }
        const accepted = bot.role === "citizen" && !bot.botUpgradeTargetId
          && BotEngine.acceptsFacilityRequest(bot, facilityId, { remainingMs: game.endsAt - now }, Math.random);
        if (accepted) {
          bot.botUpgradeTargetId = facilityId;
          bot.botUpgradeRequestedBy = speaker.id;
          bot.botUpgradeNextAt = 0;
        }
        reply(bot, botLine(game, bot, accepted ? "facilityYes" : "facilityNo", slots));
      }
      return;
    }
    if (intent === "greet") {
      others(randomInt(1, 3)).forEach((bot, index) => reply(bot, botLine(game, bot, "greetBack", { n: speaker.nickname }), { after: index * 900 }));
    } else if (intent === "laugh") {
      if (Math.random() < 0.35) others(1).forEach((bot) => reply(bot, botLine(game, bot, "laugh")));
    } else if (intent === "thanks") {
      const last = [...game.messages].reverse().map((item) => gamePlayer(game, item.controllerId)).find((player) => player?.isBot && player.alive);
      const bot = addressed[0] || last;
      if (bot) { BotLife.treat(game, bot, speaker, 0.15); reply(bot, botLine(game, bot, "thanks")); }
    } else if (intent === "insult") {
      answerers(1).slice(0, 1).forEach((bot) => {
        // 캐릭터 봇에게 험한 말을 하면 정이 떨어지고, 그 사람답게 받아친다.
        const clash = BotLife.insulted(game, bot, speaker, now);
        reply(bot, clash ? lifeSaid(game, bot, clash, { n: speaker.nickname }) : botLine(game, bot, "calm"));
      });
    } else if (intent === "private") {
      answerers(1).slice(0, 1).forEach((bot) => reply(bot, botLine(game, bot, "private")));
    } else if (intent === "howto") {
      const guide = addressed[0] || livingPlayers(game).find((bot) => bot.isBot && bot.botPersonality === "helper") || others(1)[0];
      if (guide) reply(guide, botLine(game, guide, "howto"));
    } else if (intent === "askSuspect") {
      answerers(randomInt(1, 3)).forEach((bot, index) => {
        const opinion = botOpinion(game, bot, now);
        if (opinion) botClaim(game, bot, opinion, now);
        reply(bot, opinion?.text || botLine(game, bot, "unsure"), { after: index * 2_200, meta: opinion ? { intent: "accuse", targetId: opinion.target.id, depth: 1 } : null });
      });
    } else if (intent === "askWhy") {
      const speaker = addressed[0] || [...game.messages].reverse().map((item) => gamePlayer(game, item.controllerId))
        .find((player) => player?.isBot && player.alive && player.brain?.lastClaim && now - player.brain.lastClaim.at < 120_000);
      if (speaker) {
        const claim = speaker.brain?.lastClaim;
        const reason = claim ? botOpinion(game, speaker, now, claim.targetId) : null;
        reply(speaker, reason?.text || botLine(game, speaker, "why"));
      }
    } else if (intent === "askJob") {
      answerers(1).forEach((bot) => reply(bot, botJobAnswer(game, bot, 0.65, now)));
    } else if (intent === "help") {
      const nearest = (addressed.length ? addressed : livingPlayers(game).filter((player) => player.isBot && player.id !== speaker.id))
        .filter((bot) => !bot.botUpgradeTargetId).sort((a, b) => distanceBetween(a.position, speaker.position) - distanceBetween(b.position, speaker.position));
      nearest.slice(0, 2).forEach((bot, index) => {
        // 미워하는 사람이 부르면 가지 않는다.
        const hated = BotLife.Heart.hates(game, bot, speaker), willCome = !hated && distanceBetween(bot.position, speaker.position) < 3_200 && !bot.bloodRisk && (index === 0 || Math.random() < 0.5);
        if (willCome) { bot.botFollowId = speaker.id; bot.botFollowUntil = now + randomInt(60_000, 110_000); }
        if (index === 0 || willCome) reply(bot, hated ? lifeSaid(game, bot, randomOf(BotLife.Trust.TRUST.hated), { n: speaker.nickname }) : botLine(game, bot, willCome ? "come" : "comeNo"), { after: index * 1_800 });
      });
    } else if (intent === "askWhere") {
      const third = mentioned.find((player) => !player.isBot && player.alive);
      if (third && !addressed.length) {
        const record = third.positionHistory?.[third.positionHistory.length - 1];
        const bot = others(1)[0];
        if (bot && record) {
          const seconds = Math.max(1, Math.round((now - record.at) / 1000));
          reply(bot, botLine(game, bot, "recordOf", { n: third.nickname, q: shortPlace(record.position), t: seconds >= 60 ? `${Math.round(seconds / 60)}분` : `${seconds}초` }));
        }
      } else answerers(randomInt(2, 3)).forEach((bot, index) => {
        const going = botDestinationName(game, bot);
        reply(bot, going && Math.random() < 0.4 ? botLine(game, bot, "going", { g: going }) : botLine(game, bot, "here", { q: botPlaceNow(bot) }), { after: index * 1_300 });
      });
    } else if (intent === "askDoing") {
      answerers(1).forEach((bot) => {
        const going = botDestinationName(game, bot);
        reply(bot, going ? botLine(game, bot, "going", { g: going }) : botLine(game, bot, "idle"));
      });
    } else if (intent === "accuse" || (intent === "voteCall" && mentioned.length)) {
      const suspects = mentioned.filter((player) => player.alive).slice(0, 2);
      for (const suspect of suspects) {
        if (suspect.id !== speaker.id) { noteAccuser(game, suspect.id, speaker.id, now); notePersuasion(game, suspect.id, speaker.id, text, now); }
        for (const bot of livingPlayers(game)) {
          if (bot.isBot && bot.id !== suspect.id && bot.role === "citizen") BotBrain.nudge(bot, suspect.id, 0.1 + Math.random() * 0.12);
        }
        if (suspect.isBot) reply(suspect, botLine(game, suspect, toYou || /지\?|지$/.test(text) ? "deny" : "defend", { q: botAlibiPlace(game, suspect, now) }));
      }
      const target = suspects[0];
      const commenter = target ? others(1, 1, suspects.map((player) => player.id))[0] : null;
      // 설득이 얼마나 통했는지, 무엇이 더 필요한지 한 명이 꼭 대답한다.
      if (commenter) reply(commenter, botVerdict(game, commenter, target, now), { after: 2_500 });
      if (!target && Math.random() < 0.5) others(1).forEach((bot) => reply(bot, botLine(game, bot, "ack")));
    } else if (intent === "voteCall") {
      const ready = livingPlayers(game).filter((bot) => bot.isBot).map((bot) => ({ bot, opinion: botOpinion(game, bot, now) }))
        .filter((item) => item.opinion).sort((a, b) => b.opinion.score - a.opinion.score)[0];
      if (ready) {
        ready.bot.botNextProposalAt = 0;
        ready.bot.botVoteUrged = true;
        reply(ready.bot, botLine(game, ready.bot, "callVote", { n: ready.opinion.target.nickname }));
      } else others(1).forEach((bot) => reply(bot, botLine(game, bot, "unsure")));
    } else if (intent === "defend") {
      for (const player of mentioned) {
        BotLife.Heart.sided(game, player, speaker, now);
        // 편드는 말도 그 사람을 믿는 만큼만 통한다.
        for (const bot of livingPlayers(game)) if (bot.isBot) BotBrain.nudge(bot, player.id, -0.1 - Math.max(-0.06, Math.min(0.06, BotLife.Heart.belief(game, bot, speaker) * 0.1)));
      }
      if (Math.random() < 0.6) answerers(1).slice(0, 1).forEach((bot) => reply(bot, botLine(game, bot, "ack")));
    } else if (addressed.length) {
      // 이름만 불렀으면 대답하고, 다른 말까지 했으면 그 말에 맞받는다.
      const onlyName = !partner && Array.from(text.replace(/[\s.,!?~]/g, "")).length <= 7;
      addressed.slice(0, 2).forEach((bot) => reply(bot, botLine(game, bot, onlyName ? "called" : "offTopic")));
    } else if (/[?？]$/.test(text) || Math.random() < 0.3) {
      others(1).forEach((bot) => reply(bot, botLine(game, bot, /[?？]$/.test(text) ? "unsure" : "ack")));
    }
  }
  function botVerdict(game, bot, target, now) {
    const lead = persuasionOf(game, bot, target, now);
    if (!lead) return botAgreement(game, bot, target, now);
    const slots = { n: target.nickname, q: lead.proof ? shortPlace(lead.proof.position) : "" };
    if (lead.checked < 0 && lead.proof) return botLine(game, bot, "wrongFact", slots);
    if (lead.checked > 0 && lead.follow < 0.75 && !lead.innocent) return botLine(game, bot, "trueFact", slots);
    return botLine(game, bot, lead.innocent || (lead.away && lead.follow < 0.5) ? "cleared" : lead.follow >= 0.75 ? "persuaded" : lead.doubted ? "lostTrust" : "needProof", slots);
  }
  function botAgreement(game, bot, target, now) {
    const entry = botSuspicions(game, bot, now).find((item) => item.player.id === target.id);
    if (!entry) return botLine(game, bot, "disagree", { n: target.nickname });
    if (entry.alibi && entry.score < 0) return botLine(game, bot, "alibi", { n: target.nickname });
    if (entry.score >= 0.45) return botLine(game, bot, "agree", { n: target.nickname });
    const incident = BotBrain.incidentsOf(game, now).sort((a, b) => b.at - a.at)[0];
    const record = incident ? BotBrain.recordNear(target, incident.at) : null;
    return entry.score < 0.1
      ? botLine(game, bot, "disagree", { n: target.nickname, q: record ? shortPlace(record.position) : "" })
      : botLine(game, bot, "unsure");
  }
  function botAnswerBot(room, message, sender, now) {
    const game = room.game;
    const meta = message.meta;
    if (!meta || Number(meta.depth || 0) > 2) return;
    const depth = Number(meta.depth || 0) + 1;
    if (meta.intent === "accuse") {
      const target = gamePlayer(game, meta.targetId);
      if (!target?.alive) return;
      if (target.isBot && Math.random() < 0.8) {
        const rival = Math.random() < 0.35 ? botOpinion(game, target, now) : null;
        const lines = [botLine(game, target, "defend", { q: botAlibiPlace(game, target, now) })];
        if (rival && rival.target.id !== target.id) lines.push(botLine(game, target, "counter", { n: rival.target.nickname }));
        botSay(game, target, lines, { now, replyToId: message.id });
      }
      if (Math.random() < 0.45) {
        const commenter = talkativeBots(game, { now, exclude: [sender.id, target.id] })[0];
        if (commenter) botSay(game, commenter, botAgreement(game, commenter, target, now), { now, readMs: randomInt(3_000, 7_000), replyToId: message.id });
      }
    } else if (meta.intent === "ask" && Math.random() < 0.7) {
      const bot = talkativeBots(game, { now, exclude: [sender.id] })[0];
      const opinion = bot ? botOpinion(game, bot, now) : null;
      if (!bot) return;
      if (opinion) botClaim(game, bot, opinion, now);
      if (opinion || Math.random() < 0.4) {
        botSay(game, bot, opinion?.text || botLine(game, bot, "unsure"), { now, readMs: randomInt(2_500, 6_500), replyToId: message.id, meta: opinion ? { intent: "accuse", targetId: opinion.target.id, depth } : null });
      }
    } else if (meta.intent === "askJobOf" || meta.intent === "askWhereOf") {
      const friend = gamePlayer(game, meta.targetId);
      if (!friend?.alive || Math.random() < 0.1) return;
      const text = meta.intent === "askWhereOf" ? botLine(game, friend, "here", { q: botPlaceNow(friend) })
        : botJobAnswer(game, friend, 0.75, now);
      botSay(game, friend, text, { now, replyToId: message.id });
    } else if (meta.intent === "chat" && Math.random() < 0.4) {
      const bot = talkativeBots(game, { now, exclude: [sender.id] })[0];
      if (bot) {
        const going = botDestinationName(game, bot);
        botSay(game, bot, botLine(game, bot, going ? "going" : "idle", { g: going }), { now, replyToId: message.id });
      }
    }
  }
  function botInteractionTick(room, now) {
    const game = room.game;
    if (!game || game.ended || game.commander) return false;
    const seen = game.botInteractionSeenIds || (game.botInteractionSeenIds = new Set());
    const talk = game.botTalk || (game.botTalk = {
      seenPosts: new Set(game.socialFeed.map((post) => post.id)), lastTipAt: 0, power: false, water: false, bus: false,
      vote: game.voteState.status, minutes: new Set(), greeted: false, nextAmbientAt: now + randomInt(30_000, 50_000),
    });
    const say = (intent, slots = {}, options = {}) => {
      const bot = options.bot || talkativeBots(game, { now, exclude: options.exclude || [], gapMs: options.gapMs ?? 7_000 })[0];
      if (!bot) return null;
      botSay(game, bot, botLine(game, bot, intent, slots), { now, readMs: options.readMs ?? randomInt(1_200, 4_500), meta: options.inVote ? null : options.meta || null, inVote: Boolean(options.inVote) });
      return bot;
    };
    // 캐릭터 봇은 인사 대신 자기들의 하루를 산다. 이야기 편의 싸움에는 대본이 있으므로 하지 않는다.
    if (!room.story || game.lifeOn) BotLife.tick(game, now, lifeApi(room, now));
    if (!talk.greeted) {
      talk.greeted = true;
      if (!game.life && now - game.startedAt < 20_000) talkativeBots(game, { now, count: randomInt(2, 3) }).forEach((bot, index) => say("greet", {}, { bot, readMs: 1_800 + index * 2_600 + randomInt(0, 2_000) }));
    }

    for (const message of game.messages.slice(-60)) {
      if (!message.id || seen.has(message.id)) continue;
      seen.add(message.id);
      if (now - Number(message.at || now) > 30_000 || message.spectatorOnly) continue;
      if (message.kind === "death") {
        const victim = message.victimName;
        const crowd = game.life ? [] : talkativeBots(game, { now, count: randomInt(1, 3), gapMs: 1_500 });
        crowd.forEach((bot, index) => say("death", { v: victim }, { bot, readMs: 1_500 + index * 1_900 + randomInt(0, 2_600) }));
        if (Math.random() < 0.6) say("deathAsk", { v: victim }, { exclude: crowd.map((bot) => bot.id), gapMs: 1_500, readMs: randomInt(6_000, 11_000), meta: { intent: "ask", depth: 0 } });
        continue;
      }
      // 미워하는 사람의 목소리가 들리면 끼어든다. 봇도 화면에 보이는 이름만 안다.
      if (!message.system && !message.inVote && message.controllerId) BotLife.Heart.overheard(game, gamePlayer(game, message.displayPersonaId) || gamePlayer(game, message.controllerId), now);
      if (message.system || !message.controllerId || message.meta?.intent === "life") continue;
      talk.nextAmbientAt = Math.max(talk.nextAmbientAt, now + randomInt(16_000, 34_000));
      if (game.botFacilityRequests?.has(message.id)) continue;
      const sender = gamePlayer(game, message.controllerId);
      if (!sender?.alive) continue;
      BotLife.hold(game, now, sender.isBot ? 3_500 : 7_000);
      if (!sender.isBot && !BotBrain.blames(message.text) && BotLife.answer(game, sender, message.text, now, lifeApi(room, now))) continue;
      if (sender.isBot) botAnswerBot(room, message, sender, now);
      else botAnswerHuman(room, message, sender, now);
    }
    if (seen.size > 1_000) {
      const recentIds = new Set(game.messages.slice(-250).map((message) => message.id));
      game.botInteractionSeenIds = new Set([...seen].filter((id) => recentIds.has(id)));
    }

    const fresh = game.socialFeed.filter((post) => !talk.seenPosts.has(post.id));
    for (const post of fresh) talk.seenPosts.add(post.id);
    const tip = fresh.find((post) => post.kind === "witness") || fresh.find((post) => post.kind === "blood");
    if (tip && now - talk.lastTipAt > 18_000) {
      talk.lastTipAt = now;
      if (Math.random() < 0.85) say(tip.kind === "witness" ? "tip" : "tipBlood", { p: shortPlace(tip) }, { gapMs: 2_000, readMs: randomInt(2_000, 5_500), meta: { intent: "ask", depth: 0 } });
    }
    const power = game.powerActiveUntil > now;
    if (power && !talk.power) say("blackout", {}, { readMs: randomInt(800, 2_500) });
    talk.power = power;
    const water = game.waterActiveUntil > now;
    if (water && !talk.water && Math.random() < 0.7) say("water");
    talk.water = water;
    const bus = Number(game.transitPausedUntil || 0) > now;
    if (bus && !talk.bus) say("busStop");
    talk.bus = bus;

    const vote = game.voteState;
    if (vote.status !== talk.vote) {
      if (vote.status === "idle" && talk.vote === "active" && vote.lastOutcome) {
        const target = gamePlayer(game, vote.lastOutcome.targetId);
        if (game.life && target) { /* 이 사람들의 이야기에서 말한다 */ }
        else if (vote.lastOutcome.kind === "mafia" && target) say("voteHit", { n: target.nickname }, { gapMs: 1_000 });
        else if (vote.lastOutcome.kind === "wrong" && target) say("voteWrong", { n: target.nickname }, { gapMs: 1_000 });
        else if (Math.random() < 0.7) say("voteMiss", {}, { gapMs: 1_000 });
      }
      talk.vote = vote.status;
    }
    const minutes = Math.ceil((game.endsAt - now) / 60_000);
    if (!game.life && [5, 1].includes(minutes) && !talk.minutes.has(minutes)) { talk.minutes.add(minutes); say("time", { m: String(minutes) }); }

    if (now >= talk.nextAmbientAt) {
      talk.nextAmbientAt = now + randomInt(20_000, 46_000);
      const bot = talkativeBots(game, { now, gapMs: game.life ? 6_000 : 25_000 })[0];
      if (bot && vote.status === "active") {
        // 투표 중에는 투표 창에서 지목된 사람 이야기를 한다.
        const accused = gamePlayer(game, vote.draft?.accusedId || vote.draft?.nominees?.[0]);
        if (accused?.id === bot.id) say("defend", { q: botAlibiPlace(game, bot, now) }, { bot, inVote: true });
        else if (accused) {
          const opinion = botOpinion(game, bot, now, accused.id);
          if (opinion || Math.random() < 0.3) botSay(game, bot, opinion?.text || botLine(game, bot, "unsure"), { now, inVote: true });
        }
      } else if (bot) {
        const opinion = botOpinion(game, bot, now);
        const going = botDestinationName(game, bot);
        const spoken = opinion && now - Number(game.botClaims?.get(opinion.target.id) || 0) < 75_000;
        if (opinion && !spoken && opinion.score >= BotBrain.voiceOf(bot).nerve * 0.8) {
          botClaim(game, bot, opinion, now);
          botSay(game, bot, opinion.text, { now, meta: { intent: "accuse", targetId: opinion.target.id, depth: 1 } });
        } else if (going && Math.random() < 0.45) say("going", { g: going }, { bot });
        else {
          const friend = Math.random() < 0.4 ? randomOf(livingPlayers(game).filter((player) => player.isBot && player.id !== bot.id)) : null;
          const ask = friend ? randomOf(["askJobOf", "askWhereOf"]) : null;
          if (ask) say(ask, { n: friend.nickname }, { bot, meta: { intent: ask, targetId: friend.id, depth: 0 } });
          else {
            // 행인 암살은 아무에게도 알리지 않으므로 봇도 모른다.
            if (game.life) return botSpeechTick(game, now);
            const mood = game.deaths.some((death) => death.targetKind !== "bystander") ? (Math.random() < 0.55 ? "recap" : "quiet") : (Math.random() < 0.5 ? "early" : "quiet");
            say(mood, {}, { bot, meta: { intent: "chat", depth: 0 } });
          }
        }
      }
    }
    return botSpeechTick(game, now);
  }
  function botFacilityContext(game, bot, now) {
    const recentClues = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind) && now - Number(post.at || 0) <= 180_000);
    return {
      remainingMs: Math.max(0, Number(game.endsAt || now) - now),
      distances: Object.fromEntries(["garage", "restaurant", "church"].map((id) => [id, distanceBetween(bot.position, game.facilities[id])])),
      tireChanges: bot.tireChanges,
      soupBloodBonus: bot.soupBloodBonus,
      locationSampleIntervalMs: bot.locationSampleIntervalMs,
      recentBloodReports: recentClues.filter((post) => post.kind === "blood").length,
      recentWitnessReports: recentClues.filter((post) => post.kind === "witness").length,
      transitDemand: game.players.filter((player) => player.alive && player.transit).length,
      ...(bot.isBot && recordedBias(game) ? { recorded: recordedBias(game) } : {}),
    };
  }
  // 이긴 시민이 시설을 쓴 비율을 봇의 취향(0.6~1.2쯤)과 같은 크기로 바꾼다.
  function recordedBias(game) {
    const used = game.recorded?.facilities, most = used ? Math.max(...Object.values(used)) : 0;
    return most ? Object.fromEntries(Object.entries(used).map(([id, share]) => [id, 0.4 + share / most * 0.8])) : null;
  }
  function botFacilityPlanMessage(game, bot, facilityId, finished = false) {
    return botLine(game, bot, finished ? "facilityDone" : "facilityGo", { f: game.facilities[facilityId].name });
  }
  function botFacilityTaskFinish(game, bot, facilityId, now) {
    if (game && bot?.isBot && facilityId) BotLife.Heart.went(game, bot, facilityId, now);
    if (game && bot?.isBot && facilityId && Math.random() < BotBrain.voiceOf(bot).talk * 0.5) botSay(game, bot, botFacilityPlanMessage(game, bot, facilityId, true), { now });
    bot.botUpgradeTargetId = null;
    bot.botUpgradeRequestedBy = null;
    bot.botUpgradeHelpPending = false;
    bot.botUpgradeNextAt = now + randomInt(120_000, 240_000);
    if (facilityId === "church") {
      bot.prayerHoldStartedAt = 0;
      bot.prayerLastHeartbeatAt = 0;
      bot.prayerLastRewardAt = 0;
      bot.prayerRewardCycles = 0;
      bot.botPrayerTargetCycles = 0;
    }
  }
  function botAskForFacilityHelp(room, requester, now) {
    const game = room.game;
    if (requester.role !== "citizen" || requester.botUpgradeTargetId || now < Number(requester.botUpgradeHelpNextAt || 0)
      || now < Number(game.botNextFacilityRequestAt || 0)) return false;
    const context = botFacilityContext(game, requester, now);
    if (!BotEngine.shouldRequestFacilityHelp(requester, { ...context, recentlyAsked: false }, Math.random)) return false;
    const facilityId = BotEngine.chooseFacilityPlan(requester, context, Math.random);
    if (!facilityId) return false;
    const helper = game.players.filter((player) => player.isBot && player.id !== requester.id && player.alive
      && player.role === "citizen" && !player.botUpgradeTargetId && !player.botUpgradeHelpPending && !game.civicFacilityTasks.has(player.id)
      && BotEngine.acceptsFacilityRequest(player, facilityId, context, Math.random))
      .sort((a, b) => distanceBetween(a.position, game.facilities[facilityId]) - distanceBetween(b.position, game.facilities[facilityId]))[0];
    if (!helper) return false;
    const messageId = botChat(game, requester, botLine(game, requester, "facilityAsk", { n: helper.nickname, f: game.facilities[facilityId].name }), now);
    const requests = game.botFacilityRequests || (game.botFacilityRequests = new Map());
    requests.set(messageId, { requesterId: requester.id, helperId: helper.id, facilityId, replyAt: now + randomInt(4_000, 9_000), expiresAt: now + 45_000 });
    requester.botUpgradeHelpNextAt = now + randomInt(360_000, 540_000);
    requester.botUpgradeNextAt = Math.max(Number(requester.botUpgradeNextAt || 0), now + 180_000);
    helper.botUpgradeHelpPending = true;
    game.botNextFacilityRequestAt = now + randomInt(180_000, 300_000);
    return true;
  }
  function botProcessFacilityRequests(room, now) {
    const game = room.game;
    const requests = game.botFacilityRequests;
    if (!requests?.size) return false;
    let changed = false;
    for (const [messageId, request] of requests) {
      if (now < request.replyAt && now < request.expiresAt) continue;
      const requester = gamePlayer(game, request.requesterId);
      const helper = gamePlayer(game, request.helperId);
      const slots = { n: requester?.nickname || "", f: game.facilities[request.facilityId].name };
      const hated = Boolean(helper && requester) && BotLife.Heart.hates(game, helper, requester);
      const accepted = !hated && now <= request.expiresAt && requester?.alive && helper?.alive && helper.role === "citizen"
        && !helper.botUpgradeTargetId && !game.civicFacilityTasks.has(helper.id);
      if (accepted) {
        helper.botUpgradeTargetId = request.facilityId;
        helper.botUpgradeRequestedBy = requester.id;
        helper.botUpgradeNextAt = 0;
        BotLife.Heart.promised(game, helper, requester, request.facilityId, now);
      } else if (helper) { helper.botUpgradeHelpPending = false; if (requester?.alive && helper.alive) BotLife.Heart.refusedFavor(game, requester, helper, now); }
      if (helper?.alive) botChat(game, helper, hated ? lifeSaid(game, helper, randomOf(BotLife.Trust.TRUST.hated), slots) : botLine(game, helper, accepted ? "facilityYes" : "facilityNo", slots), now, messageId);
      requests.delete(messageId);
      changed = true;
    }
    return changed;
  }
  function botFacilityPlanTick(room, bot, now) {
    const game = room.game;
    if (bot.role !== "citizen" || !bot.isBot || game.ended) return false;
    if (!bot.botUpgradeTargetId && now >= Number(bot.botUpgradeNextAt || 0)) {
      const target = BotEngine.chooseFacilityPlan(bot, botFacilityContext(game, bot, now), Math.random);
      if (target) {
        bot.botUpgradeTargetId = target;
        if (now >= Number(bot.botNextPlanChatAt || 0) && Math.random() < BotBrain.voiceOf(bot).talk * 0.5) {
          botSay(game, bot, botFacilityPlanMessage(game, bot, target), { now });
          bot.botNextPlanChatAt = now + randomInt(200_000, 320_000);
        }
      }
    }
    const facilityId = bot.botUpgradeTargetId;
    if (!facilityId || !game.facilities[facilityId]) return false;
    if (facilityId === "church" && bot.prayerHoldStartedAt) return true;
    const facility = game.facilities[facilityId];
    if (distanceBetween(bot.position, facility) > 10) {
      routeTo(game, bot, facility, now);
      return true;
    }
    if (buildingsOff(game, now)) return true;
    if (facilityId === "church") {
      bot.transit = null;
      bot.prayerHoldStartedAt = now;
      bot.prayerLastHeartbeatAt = now;
      bot.prayerLastRewardAt = now;
      bot.prayerRewardCycles = 0;
      bot.botPrayerTargetCycles = bot.botPersonality === "helper" || bot.botPersonality === "cautious" ? 2 : 1;
      return true;
    }
    if (game.civicFacilityTasks.has(bot.id)) return true;
    if (facilityId === "restaurant" && Number(bot.soupReadyAt || 0) > now) return true;
    beginCitizenFacilityTask(room, bot, facilityId === "garage" ? "garage.tire" : "restaurant.soup", now);
    if (facilityId === "restaurant") botFacilityTaskFinish(game, bot, facilityId, now);
    return true;
  }
  function botUseJobAbility(room, bot, now) {
    const game = room.game;
    if (!bot.alive || game.ended) return false;
    if (JOB_ABILITIES[bot.jobId]) return botUsePlannedAbility(room, bot, now);
    if (bot.role === "citizen" && bot.jobId === "impersonator") {
      // 잠깐 남인 척하다가 다시 제 이름으로 돌아온다.
      if (bot.possessedBodyId && now >= Number(bot.botDisguiseUntil || 0)) {
        stopImpersonation(game, bot);
        bot.botDisguiseNextAt = now + randomInt(180_000, 300_000);
        return true;
      }
      const target = !bot.possessedBodyId && now >= Number(bot.botDisguiseNextAt || 0)
        ? randomOf(livingPlayers(game).filter((player) => player.id !== bot.id && !player.possessedById)) : null;
      if (target) {
        startImpersonation(game, bot, target, now);
        bot.botDisguiseUntil = now + randomInt(60_000, 120_000);
        return true;
      }
    }
    if (bot.jobId === "power_worker" && buildingsOff(game, now)) return false;
    if (bot.jobId === "power_worker" && bot.role === "mafia" && game.powerActiveUntil <= now
      && now >= Number(bot.powerWorkerHackReadyAt || 0) && !facilityTaskAt(game, "power")) {
      beginFacilityTask(room, bot, "power.hack", now);
      return true;
    }
    if (bot.jobId === "power_worker" && bot.role === "citizen" && (game.powerActiveUntil > now || pendingHack(game))) {
      // 정전을 알아채고 고치기까지 잠깐 걸린다.
      if (!pendingHack(game)) {
        bot.botRepairAt ||= now + (process.env.NODE_ENV === "test" ? 0 : randomInt(6_000, 18_000));
        if (now < bot.botRepairAt) return false;
      }
      bot.botRepairAt = 0;
      beginFacilityTask(room, bot, "power.repair", now);
      if (Math.random() < 0.6) botSay(game, bot, botLine(game, bot, "repair"), { now });
      return true;
    }
    if (bot.jobId === "agitator" && now >= Number(bot.agitatorReadyAt || 0)) {
      const regions = [];
      for (const clue of game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind) && Number.isFinite(post.x) && Number.isFinite(post.y)).slice(-30).reverse()) {
        const region = worldRegion(clue);
        if (!regions.some((item) => item.x === region.x && item.y === region.y)) regions.push(region);
        if (regions.length >= 4) break;
      }
      if (!regions.length) regions.push(worldRegion(bot.position));
      game.agitatorZones = agitatorZonesFor(game, bot, regions, now);
      game.agitatorZone = game.agitatorZones[0];
      bot.agitatorReadyAt = now + AGITATOR_COOLDOWN_MS;
      announceAgitation(game, bot, now);
      return true;
    }
    if (bot.jobId === "social_admin") {
      if (!game.pinnedChatMessage && now - Number(game.liveStartedAt || now) >= 45_000) {
        game.pinnedChatMessage = {
          text: botWords(game, randomOf([
            { ko: "제보 뜨면 그때 근처였던 사람부터 보기", en: "When a tip shows up, check who was nearby first", ja: "目撃情報が出たら、そのとき近くにいた人から見る" },
            { ko: "투표 전에 사람들 기록 한 번씩 확인", en: "Check everyone's logs before voting", ja: "投票の前に、みんなの記録を一度確認" },
            { ko: "같은 사람이 두 번 근처면 의심하기", en: "Same person nearby twice? Be suspicious", ja: "同じ人が2回近くにいたら疑う" },
          ])),
          nickname: bot.nickname, authorId: bot.id, at: now,
        };
        return true;
      }
      if (now >= Number(bot.socialDeleteReadyAt || 0)) {
        const recent = game.socialFeed.filter((post) => now - Number(post.at || 0) <= 180_000);
        const selected = bot.role === "mafia"
          ? recent.filter((post) => ["witness", "blood"].includes(post.kind) && now - Number(post.at || 0) >= 5_000).sort((a, b) => Number(b.at || 0) - Number(a.at || 0))[0]
          : game.socialFeed.find((post) => ["player", "facility", "transit"].includes(post.kind) && now - Number(post.at || 0) > 120_000);
        if (!selected) return false;
        game.socialFeed = game.socialFeed.filter((post) => post.id !== selected.id);
        bot.socialDeleteReadyAt = now + 240_000;
        return true;
      }
    }
    if (bot.jobId === "bus_union" && now >= Number(bot.transitStopReadyAt || 0) && now - game.liveStartedAt >= 90_000) {
      const activeTransitCount = game.players.filter((player) => player.alive && player.transit).length;
      // 마피아는 자기 버스까지 세우지 않는다. 순간이동으로 바로 덮칠 수 있을 때만 버스를 멈춘다.
      const readyToStrike = bot.role !== "mafia" || (!bot.transit && now >= Number(bot.teleportReadyAt || 0) && Number(bot.botNextAssassinationAt || 0) - now <= 20_000);
      if (readyToStrike && activeTransitCount >= Math.max(2, Math.ceil(livingPlayers(game).length * .3))) {
        pauseTransit(game, bot, now);
        return true;
      }
    }
    return false;
  }
  function pauseTransit(game, actor, now) {
    game.transitPausedUntil = now + TRANSIT_PAUSE_MS;
    actor.transitStopReadyAt = now + 420_000;
    for (const player of game.players) {
      if (!player.transit) continue;
      player.transit.nextMoveAt = Math.max(Number(player.transit.nextMoveAt || 0), game.transitPausedUntil);
      if (player.transit.direction === "route") player.transit.lastProgressAt = Math.max(Number(player.transit.lastProgressAt || now), game.transitPausedUntil);
    }
    queueSocialPost(game, { author: "시스템", text: "버스노조의 행동으로 대중교통 운행이 일시 중단되었습니다.", ...actor.position, kind: "transit" }, now);
  }
  function botRespondToCrimeRisk(room, mafia, now) {
    const game = room.game;
    if (mafia.role !== "mafia" || !mafia.isBot) return false;
    const pendingWitnesses = (mafia.botWitnessPursuitIds || [])
      .map((id) => game.bystanderWitnesses?.get(id))
      .filter((witness) => witness && witness.expiresAt > now && !game.bystanderDeaths.has(witness.id)
        // 이미 제보했다면 쫓아가 봐야 소용없다.
        && game.socialPending.some((item) => item.post.bystanderId === witness.id));
    mafia.botWitnessPursuitIds = pendingWitnesses.map((witness) => witness.id);
    const witness = pendingWitnesses.filter((item) => distanceBetween(mafia.position, item.position) <= 20)
      .sort((first, second) => distanceBetween(mafia.position, first.position) - distanceBetween(mafia.position, second.position))[0];
    if (witness) {
      if (mafia.botWitnessStageId !== witness.id) {
        mafia.botWitnessStageId = witness.id;
        mafia.botWitnessAttackAt = now + (game.commander ? 1_500 : randomInt(3_000, 9_000));
        mafia.botNextActionAt = mafia.botWitnessAttackAt;
        return true;
      }
      if (now < Number(mafia.botWitnessAttackAt || 0)) return true;
      applyBystanderAssassination(room, mafia, { ...witness, isBystander: true }, mafia.activePersonaId || mafia.id, now);
      mafia.botWitnessPursuitIds = mafia.botWitnessPursuitIds.filter((id) => id !== witness.id);
      mafia.botWitnessStageId = null;
      return true;
    }
    if (!mafia.bloodRisk) return false;
    const restroom = [...game.restrooms].sort((first, second) => distanceBetween(mafia.position, first) - distanceBetween(mafia.position, second))[0];
    if (!restroom) return false;
    if (distanceBetween(mafia.position, restroom) > 10) { routeTo(game, mafia, restroom, now); return true; }
    if (game.waterActiveUntil > now || buildingsOff(game, now) || ownFacilityTask(game, mafia.id)) return true;
    mafia.transit = null;
    game.facilityTasks.push({ actorId: mafia.id, action: "restroom.clean", facilityId: restroom.id, completesAt: now + bloodCleaningDurationMs(mafia.bloodRisk) });
    return true;
  }
  function botMafiaTargetScore(game, mafia, target, now) {
    const point = seenPosition(mafia, target, now);
    const distance = distanceBetween(mafia.position, point);
    const nearbyCitizens = livingPlayers(game).filter((player) => player.id !== target.id && player.role === "citizen"
      && distanceBetween(player.position, point) <= 120).length;
    const reports = game.socialFeed.filter((post) => post.authorId === target.id && ["witness", "blood"].includes(post.kind)
      && now - Number(post.at || 0) <= 240_000).length;
    const localHeat = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind)
      && Number.isFinite(post.x) && now - Number(post.at || 0) <= 90_000 && distanceBetween(point, post) <= 300).length;
    // 나를 의심한다고 말한 사람부터 없애고 싶어진다.
    const grudge = target.brain?.lastClaim?.targetId === mafia.id && now - target.brain.lastClaim.at < 240_000 ? 1.8 : 0;
    // 봇과 혼자 하는 사람이 시작하자마자 탈락하면 배울 틈이 없다.
    const beginnerGrace = !target.isBot && livingHumans(game).length === 1 && now - game.liveStartedAt < 300_000 ? 4 : 0;
    // 방송하는 사람 곁에서는 모두가 빨간 핀을 본다.
    const onAir = game.players.some((player) => player !== mafia && isBroadcasting(player, now) && distanceBetween(player.position, point) <= LOCATION_LIVE_RANGE) ? 3 : 0;
    // 마피아가 된 뒤에도 마음은 그대로다. 곁에 있던 사람, 말이 많은 사람, 말이 없는 사람처럼 저마다 노리는 사람이 다르다.
    const play = BotBrain.playOf(mafia), said = game.messages.slice(-60).filter((message) => message.controllerId === target.id && now - Number(message.at || 0) < 180_000).length;
    const taste = ["pattern", "breaker", "bug"].includes(play.view) ? reports * 0.6 : play.view === "personal" ? grudge * 0.5 : play.view === "rival" ? Math.min(1, said * 0.25)
      : play.view === "fear" ? -nearbyCitizens * 0.4 : play.view === "hunter" ? Math.max(0, 1 - distance / 3_000) * 0.8 : play.view === "mirror" ? (said ? 0 : 0.7) : target.id === mafia.botFollowId ? 1 : 0;
    return reports * 2.4 + grudge + taste - onAir - nearbyCitizens * 1.25 - localHeat * 0.35 - beginnerGrace
      - Math.min(5, distance / 1_400) + Math.random() * (mafia.skill === undefined ? 0.9 : 0.4 + (1 - BotBrain.skillOf(mafia, now)) * 4);
  }
  function chooseBotMafiaTarget(game, mafia, now) {
    const targets = livingPlayers(game).filter((player) => player.role === "citizen" && !isHidden(player, now));
    if (!targets.length) return null;
    return targets.map((player) => ({ player, score: botMafiaTargetScore(game, mafia, player, now) }))
      .sort((first, second) => second.score - first.score)[0].player;
  }
  function botMafiaDowntimeRoute(game, mafia, now) {
    if (Number(game.transitPausedUntil || 0) > now || mafia.transit) return false;
    if (isSnapped(mafia, now)) return botSnapMove(game, mafia, now);
    const play = BotBrain.playOf(mafia), following = botFollowMove(game, mafia, now);
    if (following !== null) return following;
    if (!mafia.botResting) {
      mafia.botResting = true;
      mafia.botRestUntil = now + randomInt(5_000, 24_000) * play.pace * BotMind.restless(mafia);
      return false;
    }
    if (now < Number(mafia.botRestUntil || 0)) return false;
    mafia.botResting = false;
    if (botCompany(game, mafia, play, now)) return true;
    if (now < Number(mafia.botFollowUntil || 0)) return false;
    if (botGoalMove(game, mafia, now)) return true;
    assignBotTransitDestination(game, mafia, now);
    return true;
  }
  function botTryMafiaAttack(room, mafia, now) {
    const game = room.game;
    let target = gamePlayer(game, mafia.botTargetId);
    if (!target?.alive || target.role !== "citizen" || isHidden(target, now) || now >= Number(mafia.botTargetPlanExpiresAt || 0)) {
      target = chooseBotMafiaTarget(game, mafia, now);
      mafia.botTargetId = target?.id || null;
      mafia.botTargetPlanExpiresAt = now + randomInt(90_000, 180_000);
      mafia.botPatienceUntil = 0;
    }
    if (!target) return botMafiaDowntimeRoute(game, mafia, now);
    const canAttack = now >= Number(mafia.assassinationReadyAt || 0) && now >= Number(mafia.botNextAssassinationAt || 0);
    const spot = seenPosition(mafia, target, now);
    if (!canAttack && Number(mafia.botNextAssassinationAt || 0) - now > 40_000 && botHerbTick(room, mafia, now)) return true;
    // 때가 아닐 때는 표적 곁에 붙어 있지 않고 다른 사람처럼 돌아다닌다.
    if (!canAttack && Number(mafia.botNextAssassinationAt || 0) - now > 70_000) return botMafiaDowntimeRoute(game, mafia, now);
    const strike = () => {
      const completed = applyAssassination(room, mafia, target, mafia.activePersonaId || mafia.id, now);
      mafia.botTargetId = null;
      mafia.botTargetPlanExpiresAt = 0;
      mafia.botPatienceUntil = 0;
      return completed;
    };
    const crowded = livingPlayers(game).some((player) => player.id !== target.id && player.role === "citizen"
      && distanceBetween(player.position, spot) <= 60);
    if (canAttack && crowded && (mafia.skill === undefined || mafia.skill > 0.2)) {
      mafia.botPatienceUntil ||= now + randomInt(30_000, 60_000);
      if (now < mafia.botPatienceUntil) {
        const lonely = chooseBotMafiaTarget(game, mafia, now);
        if (lonely && lonely.id !== target.id) { mafia.botTargetId = lonely.id; mafia.botPatienceUntil = 0; }
        return true;
      }
    }
    if (killGap(mafia, target, now) <= KILL_RANGE) return canAttack ? strike() : true;
    if (canAttack && now >= Number(mafia.teleportReadyAt || 0) && !frozenUntil(game, mafia, now)) {
      const angle = Math.random() * Math.PI * 2;
      const offset = randomInt(6, 14);
      mafia.position = {
        x: Math.max(0, Math.min(WORLD_SIZE, spot.x + Math.cos(angle) * offset)),
        y: Math.max(0, Math.min(WORLD_SIZE, spot.y + Math.sin(angle) * offset)),
      };
      mafia.trail = [];
      mafia.lastMovedAt = now;
      mafia.transit = null;
      mafia.teleportReadyAt = now + TELEPORT_COOLDOWN_MS;
      return strike();
    }
    return routeTo(game, mafia, spot, now, 15);
  }
  function botTryMafiaFacility(room, mafia, now) {
    const game = room.game;
    if (mafia.role !== "mafia" || !mafia.isBot || now < Number(mafia.botNextSabotageAt || 0) || facilityTaskAt(game, "power")) return false;
    // 전력관리자는 관리소에 가지 않고 직업 능력으로 해킹한다.
    if (mafia.jobId === "power_worker" || buildingsOff(game, now)) return false;
    if (Number(game.powerReadyAt || 0) > now || Number(game.powerActiveUntil || 0) > now) return false;
    const power = game.facilities.power;
    if (distanceBetween(mafia.position, power) <= 10) {
      beginFacilityTask(room, mafia, "power.hack", now);
      mafia.botNextSabotageAt = now + randomInt(420_000, 600_000);
      return true;
    }
    return routeTo(game, mafia, power, now);
  }
  function botTryCitizenWaterFacility(room, bot, now) {
    const game = room.game;
    if (bot.role !== "citizen" || !bot.isBot || buildingsOff(game, now) || facilityTaskAt(game, "water") || ownFacilityTask(game, bot.id) || game.waterActiveUntil > now || game.waterReadyAt > now) return false;
    const water = game.facilities.water;
    if (!game.socialFeed.some((post) => post.kind === "blood" && now - Number(post.at || 0) <= 150_000)) {
      if (game.waterDefenseBotId === bot.id) game.waterDefenseBotId = null;
      return false;
    }
    let defender = gamePlayer(game, game.waterDefenseBotId);
    if (!defender?.alive || defender.role !== "citizen" || !defender.isBot) {
      defender = game.players.filter((player) => player.alive && player.role === "citizen" && player.isBot)
        .sort((first, second) => distanceBetween(first.position, water) - distanceBetween(second.position, water))[0] || null;
      game.waterDefenseBotId = defender?.id || null;
      if (defender && Math.random() < 0.8) botSay(game, defender, botLine(game, defender, "waterGo"), { now });
    }
    if (!defender || defender.id !== bot.id) return false;
    if (distanceBetween(bot.position, water) <= 10) {
      beginFacilityTask(room, bot, "water.shut", now);
      game.waterDefenseBotId = null;
      return true;
    }
    return routeTo(game, bot, water, now);
  }
  // 가려진 칸의 마피아는 다가왔다는 것만 알 수 있다. 사람처럼 가려진 칸 어딘가에 있다고만 짐작한다.
  function unseenMafiaSpot(game, player) {
    if (isGathered(game, player)) return null;
    const other = livingPlayers(game).find((item) => item.role === "mafia" && !isHidden(item) && isCloaked(game, item) && distanceBetween(player.position, item.position) <= LOCATION_LIVE_RANGE);
    return other ? cellCenter(worldRegion(other.position)) : null;
  }
  function nearestMafiaPosition(game, player) {
    if (isGathered(game, player)) return null;
    return livingPlayers(game).filter((other) => other.role === "mafia" && !isHidden(other) && !isJailed(other) && !isCloaked(game, other) && distanceBetween(player.position, other.position) <= LOCATION_LIVE_RANGE)
      .sort((first, second) => distanceBetween(player.position, first.position) - distanceBetween(player.position, second.position))[0]?.position || null;
  }
  function fleePoint(position, danger) {
    const angle = Math.atan2(position.y - danger.y, position.x - danger.x) + (Math.random() - 0.5) * 0.9;
    const run = randomInt(1_100, 2_200);
    return {
      x: Math.round(Math.max(0, Math.min(WORLD_SIZE, position.x + Math.cos(angle) * run))),
      y: Math.round(Math.max(0, Math.min(WORLD_SIZE, position.y + Math.sin(angle) * run))),
    };
  }
  // 시민 봇도 사람과 똑같이 250m 안의 이름 없는 빨간 핀만 본다. 누구인지는 모르고, 그때의 공개 위치 기록을 살펴 의심한다.
  function botWatchMafiaPin(game, bot, now) {
    const voice = BotBrain.voiceOf(bot);
    if (bot.botPinThoughtAt && now >= bot.botPinThoughtAt) {
      bot.botPinThoughtAt = 0;
      const guess = BotBrain.guessMafiaPin(game, bot, now);
      if (guess) BotBrain.nudge(bot, guess.player.id, 0.1);
      if (guess && now >= Number(game.botPinClaimAt || 0) && Math.random() < voice.talk + 0.25) {
        game.botPinClaimAt = now + 25_000;
        const opinion = botOpinionOf(game, bot, guess);
        botClaim(game, bot, opinion, now);
        botSay(game, bot, opinion.text, { now, meta: { intent: "accuse", targetId: opinion.target.id, depth: 1 } });
        return true;
      }
    }
    const hunter = nearestMafiaPosition(game, bot);
    // 방송에 비친 빨간 핀도 사람처럼 본다. 멀리 있으니 달아나지는 않는다.
    if (!hunter && game.powerActiveUntil <= now && Math.random() < voice.sharp * 0.5) {
      const caster = game.players.find((player) => player !== bot && isBroadcasting(player, now)), seen = caster && nearestMafiaPosition(game, caster);
      if (seen && BotBrain.rememberMafiaPin(bot, seen, now)) bot.botPinThoughtAt ||= now + randomInt(12_000, 30_000);
    }
    if (!noticeHunter(bot, hunter || unseenMafiaSpot(game, bot), now)) return false;
    const pin = hunter && now >= bot.botHunterNoticeAt ? BotBrain.rememberMafiaPin(bot, hunter, now) : null;
    if (!pin) return false;
    bot.botPinThoughtAt ||= now + randomInt(12_000, 30_000);
    if (now < Number(game.botPinTalkAt || 0) || Math.random() >= voice.talk) return false;
    game.botPinTalkAt = now + 15_000;
    (game.mafiaPinReports ||= []).push(pin);
    botSay(game, bot, botLine(game, bot, "mafiaNear", { p: shortPlace(bot.position) }), { now });
    return true;
  }
  // 마피아가 가까이 온 것을 알아채는 데 시간이 걸리고, 한동안 못 볼 때도 있다. 이미 알아챌 때가 정해져 있으면 true.
  function noticeHunter(player, hunter, now) {
    if (!hunter) { player.botHunterNoticeAt = 0; return false; }
    if (player.botHunterNoticeAt) return true;
    player.botHunterNoticeAt = now + (Math.random() < 0.55 + BotBrain.voiceOf(player).sharp * 0.35 + BotMind.patternOf(player).vigil ? randomInt(3_000, 9_000) : 45_000);
    return false;
  }
  // 볼일이 없을 때 시민 봇이 움직이는 방식: 위험하면 피하고, 부르면 가고, 사건 난 곳을 둘러보고, 가끔은 가만히 있는다.
  function botCitizenMove(room, bot, now) {
    const game = room.game;
    if (Number(game.transitPausedUntil || 0) > now || bot.prayerHoldStartedAt || game.civicFacilityTasks.has(bot.id) || ownFacilityTask(game, bot.id)) return false;
    const voice = BotBrain.voiceOf(bot);
    const hunter = nearestMafiaPosition(game, bot) || unseenMafiaSpot(game, bot);
    const play = BotBrain.playOf(bot);
    if (hunter && bot.botHunterNoticeAt && now >= bot.botHunterNoticeAt && now >= Number(bot.botFleeNextAt || 0)) {
      // 마피아를 쫓아야 할 상대로 보는 사람은 가끔 도망치지 않고 버틴다.
      if (["hunter", "personal", "rival"].includes(play.view) && Math.random() < 0.25) { bot.botFleeNextAt = now + 25_000; return false; }
      bot.botFleeNextAt = now + randomInt(50_000, 90_000);
      return routeTo(game, bot, fleePoint(bot.position, hunter), now);
    }
    const following = botFollowMove(game, bot, now);
    if (following !== null) return following;
    if (bot.transit) return false;
    if (!bot.botResting) {
      bot.botResting = true;
      bot.botRestUntil = now + randomInt(6_000, 34_000) * play.pace * BotMind.restless(bot);
      return false;
    }
    if (now < Number(bot.botRestUntil || 0)) return false;
    bot.botResting = false;
    const incident = BotBrain.incidentsOf(game, now, 150_000).sort((a, b) => b.at - a.at)[0];
    const drawn = ["scene", "blood"].includes(play.obsess) ? 1.6 : play.obsess === "tip" ? 1.4 : play.view === "fear" ? 0.4 : 0.9;
    // 현장과 핏자국에 매달리는 사람은 이미 다녀온 자리에도 한 번 더 간다.
    if (incident && drawn > 1 && bot.botVisitedIncidentId === incident.id && bot.botRevisitedIncidentId !== incident.id && Math.random() < 0.25) { bot.botRevisitedIncidentId = incident.id; bot.botVisitedIncidentId = null; }
    if (incident && bot.botVisitedIncidentId !== incident.id && Math.random() < Math.min(0.95, voice.talk * 0.7 * drawn)) {
      bot.botVisitedIncidentId = incident.id;
      const angle = Math.random() * Math.PI * 2;
      const gap = randomInt(80, 280);
      return routeTo(game, bot, {
        x: Math.round(Math.max(0, Math.min(WORLD_SIZE, incident.x + Math.cos(angle) * gap))),
        y: Math.round(Math.max(0, Math.min(WORLD_SIZE, incident.y + Math.sin(angle) * gap))),
      }, now);
    }
    if (botCompany(game, bot, play, now)) return true;
    if (now < Number(bot.botFollowUntil || 0)) return false;
    if (botGoalMove(game, bot, now)) return true;
    assignBotTransitDestination(game, bot, now);
    return true;
  }
  function botTryPropose(room, bot, now) {
    const game = room.game;
    const vote = game.voteState;
    if (bot.role === "mafia" || vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts || now - game.liveStartedAt < BOT_MIN_VOTE_AGE_MS
      || now < Number(bot.proposeReadyAt || 0)) return false;
    // 마지막 고비에서는 잠시 생각한 뒤 바로 투표를 연다.
    const desperate = Boolean(lastStandSuspects(game, bot, now));
    if (desperate) bot.botLastStandAt ||= now + randomInt(20_000, 50_000);
    if (desperate ? now < bot.botLastStandAt : now < Number(bot.botNextProposalAt || 0) || (!bot.botVoteUrged && now < Number(game.botNextVoteProposalAt || 0))) return false;
    const voice = BotBrain.voiceOf(bot);
    const opinion = botOpinion(game, bot, now, null, desperate ? -Infinity : undefined);
    // 살아 있는 사람이 있으면 먼저 생각할 시간을 준다. 두 번째 사건 전에는 확실한 것만 투표에 부친다.
    const murders = game.deaths.filter((death) => death.targetKind !== "bystander").length;
    const early = murders < 2 && livingHumans(game).length ? 0.5 : 0;
    // 마피아를 보는 눈에 따라 얼마나 확실해야 투표를 여는지가 다르다. 없다고 믿고 싶은 사람은 두 번째 죽음 뒤에야 서두른다.
    const view = { pity: 0.15, denial: murders < 2 ? 0.2 : -0.1, rival: -0.1, hunter: -0.08 }[BotBrain.playOf(bot).view] || 0;
    const needed = bot.botVoteUrged ? 0.55 : 1 + voice.nerve * 0.6 + early + view + BotMind.caution(bot);
    if (!opinion || (!desperate && opinion.score < needed)) return false;
    // 먼저 채팅으로 의심을 말한 다음에 투표를 연다.
    if (!bot.botVoteUrged && !desperate && bot.brain?.lastClaim?.targetId !== opinion.target.id) {
      botClaim(game, bot, opinion, now);
      botSay(game, bot, opinion.text, { now, meta: { intent: "accuse", targetId: opinion.target.id, depth: 1 } });
      bot.botNextProposalAt = now + randomInt(12_000, 28_000);
      return true;
    }
    bot.botVoteUrged = false;
    bot.botNextProposalAt = now + randomInt(180_000, 300_000);
    game.botNextVoteProposalAt = now + randomInt(70_000, 100_000);
    openVoteProposal(game, bot, opinion.target, botWords(game, BotBrain.reasonIn(opinion)), true, now);
    // 제안한 봇이 직접 말하면 시민인 것이 드러난다. 찬성할 만한 아무 봇이나 투표하자고 말한다.
    const caller = randomOf(livingPlayers(game).filter((player) => player.isBot && player.id !== opinion.target.id && (player.role !== "mafia" || opinion.target.role === "citizen")));
    if (caller && Math.random() < 0.7) botSay(game, caller, botLine(game, caller, "callVote", { n: opinion.target.nickname }), { now, readMs: 700 });
    return true;
  }
  function openVoteProposal(game, proposer, target, evidenceText, botInitiated, now) {
    const vote = game.voteState;
    noteDeed(game, proposer, "propose");
    proposer.proposeReadyAt = now + PROPOSAL_REST_MS;
    vote.draft = { proposerId: proposer.id, nominees: [target.id], accusedId: target.id, evidenceText, botInitiated };
    vote.status = "proposal";
    vote.proposalEndsAt = now + BOT_PROPOSAL_WINDOW_MS;
    vote.approvals = new Set([proposer.id]);
    vote.ballots = new Map();
    for (const voter of game.players) if ((voter.isBot || onAuto(voter)) && voter.id !== proposer.id) voter.botNextApprovalAt = now + randomInt(4_000, 26_000);
  }
  // 제안된 투표에 찬성할지
  function botApproves(game, bot, accused, now) {
    const vote = game.voteState;
    // 시민 봇은 그 사람을 의심할 근거가 있을 때 더 찬성한다.
    const own = botSuspicions(game, bot, now).find((entry) => entry.player.id === accused.id), last = lastStandSuspects(game, bot, now);
    const score = !own ? -1 : own.why ? own.score : Math.min(0, own.score);
    const willing = bot.role === "mafia"
      ? (accused.role === "mafia" ? 0.05 : 0.8)
      : last ? Number(last.includes(accused.id)) : Math.max(0.05, Math.min(0.97, 0.35 + (score + sharedDoubt(game, bot, accused, now) * BotMind.patternOf(bot).heed) * 0.7 + (0.8 - BotBrain.voiceOf(bot).nerve) * 0.4 + BotBrain.playOf(bot).crowd * (vote.approvals.size - 1) * 0.1 - BotLife.fondness(game, bot, accused) * 0.08));
    // 사람이 설득한 투표는 그 설득이 통한 만큼 찬성한다.
    const lead = persuasionOf(game, bot, accused, now);
    return Math.random() < (!lead ? willing : lead.innocent ? Math.min(0.1, willing) : last ? Math.max(0.9, willing) : Math.max(lead.follow, willing));
  }
  // 누구에게 투표할지. 확신이 없으면 건너뛴다.
  function botBallot(game, bot, now) {
    const vote = game.voteState;
    const counts = voteTally(vote);
    const options = botSuspicions(game, bot, now).filter((entry) => vote.draft.nominees.includes(entry.player.id)).map((entry) => ({
      player: entry.player,
      // 이미 표가 몰린 사람에게 조금 끌린다. 제 눈으로 본 근거가 없어도, 모두의 단서가 그 사람을 가리키면 함께 찍는다.
      score: bot.role === "mafia" ? entry.score + 0.3 + (counts.get(entry.player.id) || 0) * 0.5
        : (entry.why ? entry.score : Math.min(-0.5, entry.score)) + 0.35 + sharedDoubt(game, bot, entry.player, now) * BotMind.patternOf(bot).heed + (counts.get(entry.player.id) || 0) * Math.max(0, 0.12 + BotBrain.playOf(bot).crowd * 0.25),
    })).sort((a, b) => b.score - a.score);
    const best = options[0];
    const sure = bot.role === "mafia" ? 0.1 : 0.2 + BotBrain.voiceOf(bot).nerve * 0.2;
    const last = lastStandSuspects(game, bot, now);
    const led = vote.draft.nominees.map((id) => gamePlayer(game, id)).filter((player) => player?.alive).map((player) => ({ player, lead: persuasionOf(game, bot, player, now) })).filter((entry) => entry.lead).sort((a, b) => b.lead.value - a.lead.value)[0];
    return led && !led.lead.innocent && Math.random() < (last ? Math.max(0.9, led.lead.follow) : led.lead.follow) ? led.player.id : best && (last ? last.includes(best.player.id) : best.score >= sure || Math.random() < (bot.role === "mafia" ? 0.2 : 0.02)) ? best.player.id : SKIP_BALLOT;
  }
  function botVoteTick(room, now) {
    const game = room.game;
    const vote = game.voteState;
    let changed = false;
    if (vote.status === "proposal") {
      const accused = gamePlayer(game, vote.draft?.accusedId || vote.draft?.nominees?.[0]);
      for (const bot of livingPlayers(game)) {
        if (!bot.isBot || vote.approvals.has(bot.id) || !bot.botNextApprovalAt || now < bot.botNextApprovalAt) continue;
        bot.botNextApprovalAt = 0;
        if (!accused || accused.id === bot.id) continue;
        const yes = botApproves(game, bot, accused, now);
        if (yes) { vote.approvals.add(bot.id); changed = true; }
        if (Math.random() < BotBrain.voiceOf(bot).talk * 0.4) {
          botSay(game, bot, botLine(game, bot, yes ? "voteYes" : "voteNo", { n: accused.nickname }), { now, readMs: 500 });
          // 소리 내어 한 말만 남는다. 말없이 찬성한 사람은 아무도 모른다.
          if (yes) BotLife.Heart.backed(game, bot, accused, now);
        }
        if (vote.approvals.size >= voteQuorum(game)) { beginVote(room); if (game.voteState.status === "active") return true; }
      }
    } else if (vote.status === "active") {
      for (const bot of livingPlayers(game)) {
        if (!bot.isBot || !bot.botNextBallotAt || now < bot.botNextBallotAt || vote.ballots.has(bot.id) || !vote.eligibleVoterIds.includes(bot.id)) continue;
        bot.botNextBallotAt = 0;
        const choice = botBallot(game, bot, now);
        const weight = bot.jobId === "politician" ? 2 : 1;
        vote.ballots.set(bot.id, { choices: Array(weight).fill(choice), done: true });
        if (Math.random() < BotBrain.voiceOf(bot).talk * 0.35) botSay(game, bot, choice === SKIP_BALLOT ? botLine(game, bot, "voteSkip") : botLine(game, bot, "voteFor", { n: gamePlayer(game, choice).nickname }), { now, readMs: 500, inVote: true });
        changed = true;
        resolveVote(room);
        if (game.ended || game.voteState.status !== "active") return true;
      }
    }
    return changed;
  }
  function voteTally(vote) {
    const counts = new Map();
    for (const ballot of vote.ballots.values()) for (const choice of voteBallotChoices(ballot)) counts.set(choice, (counts.get(choice) || 0) + 1);
    return counts;
  }
  function botTick(room, now) {
    const game = room.game;
    if (!game || game.ended) return false;
    let changed = botProcessFacilityRequests(room, now);
    BotBrain.readPosts(game, now);
    if (game.commander) return game.commander.tick(room, now) || changed;
    if (botVoteTick(room, now)) changed = true;
    if (game.ended) return true;
    for (const bot of game.players.filter((player) => player.isBot && player.alive)) {
      if (!bot.alive) continue;
      if (now >= Number(bot.botNextLookAt || 0)) {
        bot.botNextLookAt = now + randomInt(4_000, 7_000);
        // 시민은 가까운 사람의 이름을 볼 수 없으므로 마피아 봇만 본 것을 기억한다. 감시하는 칸에 있는 사람은 시민도 이름까지 본다.
        BotBrain.remember(bot, bot.role === "mafia" ? game.players.filter((player) => !isHidden(player, now) && seenPosition(bot, player, now) === player.position) : [], now);
        if (bot.role === "citizen" && game.powerActiveUntil <= now) {
          BotBrain.remember(bot, game.players.filter((player) => (isWatched(game, player, now) || isBroadcasting(player, now)) && player !== bot && distanceBetween(bot.position, player.position) > LOCATION_LIVE_RANGE), now, Infinity);
        }
        if (bot.role === "citizen" && botWatchMafiaPin(game, bot, now)) changed = true;
      }
      botMindTick(game, bot, now);
      if (botBombTick(game, bot, now)) changed = true;
      if (bot.botNextActionAt > now) continue;
      bot.botNextActionAt = now + (bot.role === "mafia" ? randomInt(3_000, 9_000) : randomInt(5_000, 19_000)) * (bot.skill === undefined ? 1 : 1.6 - BotBrain.skillOf(bot, now) * 1.2);
      if (botUseJobAbility(room, bot, now)) changed = true;
      if (game.ended) return true;
      // 자기 능력에 휘말려 탈락했을 수 있다.
      if (!bot.alive) continue;
      if (game.voteState.status === "idle" && botTryPropose(room, bot, now)) changed = true;
      if (bot.role === "mafia") {
        if (botRespondToCrimeRisk(room, bot, now) || botTryMafiaFacility(room, bot, now) || botTryMafiaAttack(room, bot, now)) changed = true;
        if (game.ended) return true;
        continue;
      }
      if (isSnapped(bot, now) && !bot.prayerHoldStartedAt && !game.civicFacilityTasks.has(bot.id) && !ownFacilityTask(game, bot.id)) { if (Number(game.transitPausedUntil || 0) <= now && botSnapMove(game, bot, now)) changed = true; continue; }
      if (botTryCitizenWaterFacility(room, bot, now) || botHerbTick(room, bot, now)) { changed = true; continue; }
      if (!bot.botUpgradeTargetId && now >= Number(bot.botUpgradeNextAt || 0) && botAskForFacilityHelp(room, bot, now)) changed = true;
      if (botFacilityPlanTick(room, bot, now) || botCitizenMove(room, bot, now)) changed = true;
    }
    return changed;
  }
  // AI가 명령을 내릴 때 쓰는 손발. 사람이 할 수 있는 일만 들어 있다.
  const aiWorld = Object.freeze({
    KILL_RANGE, SKIP_BALLOT, isLastStand, PROPOSAL_MS: BOT_PROPOSAL_WINDOW_MS, clampToWorld, routeTo, killGap, isHidden, seenPosition, buildingsOff, transitInterval, nearestMafiaPosition, ownFacilityTask,
    voteQuorum, voteTally, beginVote, resolveVote, openVoteProposal, applyAssassination, beginCitizenFacilityTask,
    frozen: frozenUntil, escapeBomb: botBombTick, useAbility: botUseJobAbility, shutWater: botTryCitizenWaterFacility, pickHerb: botHerbTick, respondToCrimeRisk: botRespondToCrimeRisk,
    speak(game, bot, text, now, inVote) {
      if (inVote) game.voteChat.push({ id: makeId("vchat"), controllerId: bot.id, authorId: bot.id, nickname: bot.nickname, avatarUrl: null, text: cleanText(text, 160), at: now });
      else botChat(game, bot, text, now);
    },
    startPrayer(game, bot, now) {
      if (buildingsOff(game, now)) return false;
      Object.assign(bot, { transit: null, prayerHoldStartedAt: now, prayerLastHeartbeatAt: now, prayerLastRewardAt: now, prayerRewardCycles: 0, botPrayerTargetCycles: 1 });
      return true;
    },
    stopPrayer(game, bot, now) { botFacilityTaskFinish(null, bot, "church", now); },
    sabotage(room, bot, now, gapSeconds) {
      bot.aiSabotageAt ||= room.game.liveStartedAt + gapSeconds * 1000;
      bot.botNextSabotageAt = bot.aiSabotageAt;
      const started = botTryMafiaFacility(room, bot, now);
      if (bot.botNextSabotageAt !== bot.aiSabotageAt) bot.aiSabotageAt = now + gapSeconds * 1000;
      return started;
    },
    jumpNextTo(game, bot, target, now) {
      const angle = Math.random() * Math.PI * 2, gap = randomInt(6, 14), spot = seenPosition(bot, target, now);
      Object.assign(bot, { position: clampToWorld({ x: spot.x + Math.cos(angle) * gap, y: spot.y + Math.sin(angle) * gap }), trail: [], lastMovedAt: now, transit: null, teleportReadyAt: now + TELEPORT_COOLDOWN_MS });
    },
  });
  function assistantSetStatus(player, status) {
    if (!player || player.assistantStatus === status) return false;
    player.assistantStatus = status;
    return true;
  }
  // 사용자가 직접 조작하면 AUTO는 하려던 일을 거두고 잠시 물러난다.
  function assistantYield(player, now = Date.now()) {
    const changed = Boolean(player.assistantPendingAction);
    player.assistantPendingAction = null;
    player.assistantManualOverrideUntil = now + 45_000;
    return assistantSetStatus(player, "직접 조작 중 · 잠시 뒤 AUTO가 이어서 합니다") || changed;
  }
  function assistantDispatch(room, player, action, data, status, now = Date.now()) {
    if (player.assistantPendingAction) return false;
    player.assistantActionSeq = Number(player.assistantActionSeq || 0) + 1;
    player.assistantPendingAction = {
      id: player.assistantActionSeq,
      at: now,
      expiresAt: now + 30_000,
      action: String(action),
      data: structuredClone(data || {}),
    };
    player.assistantNextActionAt = now + 30_000;
    player.assistantStatus = status;
    return true;
  }
  function assistantActionMatches(pending, input) {
    if (!pending || String(pending.action) !== String(input.action)) return false;
    const expected = pending.data || {};
    const actual = input.data || {};
    if (["transport.destination", "mafia.teleport"].includes(String(input.action))) {
      return Math.trunc(Number(expected.x)) === Math.trunc(Number(actual.x))
        && Math.trunc(Number(expected.y)) === Math.trunc(Number(actual.y));
    }
    return Object.keys(expected).every((key) => JSON.stringify(expected[key]) === JSON.stringify(actual[key]));
  }
  function assistantRoute(room, player, point, label, now) {
    const game = room.game;
    if (!point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return false;
    if (distanceBetween(player.position, point) <= 10) return false;
    if (Number(game.transitPausedUntil || 0) > now) {
      player.assistantNextActionAt = now + 8_000;
      return assistantSetStatus(player, "대중교통 운행 재개를 기다리는 중");
    }
    if (frozenUntil(game, player, now)) {
      player.assistantNextActionAt = now + 5_000;
      return assistantSetStatus(player, "움직일 수 있을 때까지 기다리는 중");
    }
    if (player.transit?.direction === "route" && distanceBetween(player.transit.destination, point) <= 90) {
      player.assistantNextActionAt = now + 12_000;
      return assistantSetStatus(player, `${BotBrain.josa(label, "으로/로")} 이동 중`);
    }
    return assistantDispatch(room, player, "transport.destination", { x: Math.round(point.x), y: Math.round(point.y) }, `${BotBrain.josa(label, "으로/로")} 이동 중`, now);
  }
  function assistantNearestRestroom(game, player) {
    return [...game.restrooms].sort((first, second) => distanceBetween(player.position, first) - distanceBetween(player.position, second))[0] || null;
  }
  function assistantFacilityContext(game, player, now) {
    const context = botFacilityContext(game, player, now);
    return { ...context, remainingMs: Math.max(0, game.endsAt - now) };
  }
  function assistantRegionChoices(game, player) {
    const clues = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind)
      && Number.isFinite(post.x) && Number.isFinite(post.y) && Date.now() - Number(post.at || 0) < 240_000);
    const regions = [];
    const seen = new Set();
    for (const clue of clues) {
      const region = worldRegion(clue);
      const key = `${region.x}:${region.y}`;
      if (!seen.has(key)) { seen.add(key); regions.push(region); }
      if (regions.length === 4) break;
    }
    if (!regions.length) regions.push(worldRegion(player.position));
    return regions;
  }
  function assistantVoteAction(room, player, now) {
    const game = room.game;
    const vote = game.voteState;
    if (vote.status === "proposal" && player.botNextApprovalAt && now >= player.botNextApprovalAt) {
      player.botNextApprovalAt = 0;
      const accused = gamePlayer(game, vote.draft?.accusedId);
      if (accused && accused.id !== player.id && !vote.approvals.has(player.id) && botApproves(game, player, accused, now)) return assistantDispatch(room, player, "vote.approve", {}, "투표 제안을 확인하는 중", now);
    }
    if (vote.status !== "active" || !vote.eligibleVoterIds.includes(player.id)) return false;
    const existing = vote.ballots.get(player.id);
    const choices = voteBallotChoices(existing);
    if (voteBallotDone(existing)) return false;
    const choice = botBallot(game, player, now);
    const planned = player.assistantVoteTargetId;
    if (player.jobId === "politician" && choices.length && (planned === SKIP_BALLOT || vote.draft?.nominees.includes(planned))) {
      return assistantDispatch(room, player, "vote.ballot", { playerId: planned }, "남은 표를 던지는 중", now);
    }
    player.assistantVoteTargetId = choice;
    if (player.jobId === "politician" && choices.length < 2) {
      return assistantDispatch(room, player, "vote.ballot", { playerId: choice }, "단서를 비교해 첫 표를 던지는 중", now);
    }
    const result = assistantDispatch(room, player, "vote.ballot", { playerId: choice }, choice === SKIP_BALLOT ? "근거가 부족해 건너뛰는 중" : "가장 의심되는 사람에게 투표하는 중", now);
    player.assistantVoteTargetId = null;
    return result;
  }
  function assistantTryPropose(room, player, now) {
    const game = room.game;
    const vote = game.voteState;
    if (!player.alive || player.role === "mafia" || vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts
      || now - Number(game.liveStartedAt || now) < BOT_MIN_VOTE_AGE_MS
      || now < Math.max(Number(game.assistantNextProposalAt || 0), Number(player.proposeReadyAt || 0))) return false;
    const top = botSuspicions(game, player, now)[0], target = top?.player;
    if (!top?.why || top.score < .7) return false;
    game.assistantNextProposalAt = now + randomInt(180_000, 300_000);
    return assistantDispatch(room, player, "vote.propose", {
      nominees: [target.id], evidenceText: ASSISTANT_REASON,
    }, "위치 기록을 근거로 투표를 제안하는 중", now);
  }
  function assistantMafiaAction(room, player, now) {
    const game = room.game;
    if (ownFacilityTask(game, player.id)) {
      player.assistantNextActionAt = now + 10_000;
      return assistantSetStatus(player, "시설 작업을 마치는 중");
    }
    const planned = planJobAbility(game, player, now);
    if (planned) return assistantDispatch(room, player, "job.use", planned.data, planned.status, now);
    if (player.jobId === "agitator" && now >= Number(player.agitatorReadyAt || 0)) {
      const clues = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind) && Number.isFinite(post.x) && Number.isFinite(post.y)
        && now - Number(post.at || 0) < 240_000);
      if (clues.length) return assistantDispatch(room, player, "agitator.boost", { regions: assistantRegionChoices(game, player) }, "단서가 모인 지역의 행인 시야를 좁혔어요", now);
    }
    if (player.jobId === "bus_union" && now >= Number(player.transitStopReadyAt || 0)
      && !player.transit && now >= Number(player.teleportReadyAt || 0) && Number(player.assistantNextAssassinationAt || 0) - now <= 20_000
      && game.players.filter((candidate) => candidate.alive && candidate.transit).length >= 3) {
      return assistantDispatch(room, player, "transit.pause", {}, "버스를 잠시 멈추는 중", now);
    }
    if (player.jobId === "social_admin" && now >= Number(player.socialDeleteReadyAt || 0)) {
      const clue = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind)
        && post.authorId !== player.id && now - Number(post.at || 0) < 180_000)
        .sort((a, b) => Number(b.at || 0) - Number(a.at || 0))[0];
      if (clue) return assistantDispatch(room, player, "social.delete", { postId: clue.id }, "불리한 글을 지우는 중", now);
    }
    if (player.bloodRisk > 0 && game.waterActiveUntil <= now && !buildingsOff(game, now)) {
      const restroom = assistantNearestRestroom(game, player);
      if (restroom && distanceBetween(player.position, restroom) > 10) return assistantRoute(room, player, restroom, "가까운 화장실", now);
      if (restroom) return assistantDispatch(room, player, "restroom.clean", { restroomId: restroom.id }, "혈흔을 씻는 중", now);
    }
    if (player.jobId === "power_worker" && player.role === "mafia" && !buildingsOff(game, now) && now >= Number(player.powerWorkerHackReadyAt || 0) && game.powerActiveUntil <= now && !facilityTaskAt(game, "power")) {
      return assistantDispatch(room, player, "facility.action", { action: "power.hack" }, "멀리서 전력을 해킹하는 중", now);
    }
    const witnesses = (player.assistantWitnessIds || []).map((id) => game.bystanderWitnesses?.get(id))
      .filter((witness) => witness && witness.expiresAt > now && !game.bystanderDeaths.has(witness.id));
    if (witnesses.length) {
      const witness = witnesses.sort((a, b) => distanceBetween(player.position, a.position) - distanceBetween(player.position, b.position))[0];
      if (distanceBetween(player.position, witness.position) <= 20 && now >= Number(player.bystanderKillReadyAt || 0)) {
        return assistantDispatch(room, player, "mafia.assassinate", { targetId: witness.id }, "현장을 본 행인을 막는 중", now);
      }
      return assistantRoute(room, player, witness.position, "목격 현장", now);
    }
    if (now >= Number(player.assistantNextSabotageAt || 0) && !buildingsOff(game, now) && now >= Number(game.powerReadyAt || 0) && game.powerActiveUntil <= now && !facilityTaskAt(game, "power")) {
      const power = game.facilities.power;
      if (distanceBetween(player.position, power) > 10) return assistantRoute(room, player, power, "전력 관리소", now);
      const result = assistantDispatch(room, player, "facility.action", { action: "power.hack" }, "전력 시설을 해킹하는 중", now);
      player.assistantNextSabotageAt = now + randomInt(420_000, 600_000);
      return result;
    }
    // 암살할 때까지 시간이 남았으면 비급부터 줍는다.
    const move = Number(player.assistantNextAssassinationAt || 0) - now > 40_000 ? nearestMove(player) : null;
    if (move) return assistantRoute(room, player, move, "가까운 비급", now);
    const gold = Number(player.assistantNextAssassinationAt || 0) - now > 40_000 && ["pirate", "trader"].includes(player.jobId) ? nearestGold(game, player) : null;
    if (gold) return assistantRoute(room, player, gold, "가까운 골드", now);
    let target = gamePlayer(game, player.assistantTargetId);
    if (!target?.alive || target.role !== "citizen" || isHidden(target, now) || now - Number(player.assistantTargetChosenAt || 0) > 150_000) {
      target = chooseBotMafiaTarget(game, player, now);
      player.assistantTargetId = target?.id || null;
      player.assistantTargetChosenAt = now;
      player.assistantAttackAt = 0;
    }
    if (!target) return false;
    // 때가 아닐 때는 봇처럼 표적 곁에 붙어 있지 않고 다른 사람처럼 돌아다닌다.
    if (Number(player.assistantNextAssassinationAt || 0) - now > 70_000) {
      if (player.transit) { player.assistantNextActionAt = now + 8_000; return false; }
      const cover = game.facilities[player.assistantCoverId];
      if (cover && distanceBetween(player.position, cover) > 10) return assistantRoute(room, player, cover, cover.name, now);
      player.assistantCoverId = randomOf(["garage", "restaurant", "church"].filter((id) => id !== player.assistantCoverId));
      player.assistantNextActionAt = now + randomInt(8_000, 30_000);
      return assistantSetStatus(player, "공개 기록과 주변 위치를 살피는 중");
    }
    const attackReady = now >= Number(player.assistantNextAssassinationAt || 0)
      && now >= Number(player.assassinationReadyAt || 0);
    if (killGap(player, target, now) <= KILL_RANGE) {
      if (!attackReady) {
        player.assistantNextActionAt = now + 15_000;
        return assistantSetStatus(player, "표적 주변을 살피며 암살 대기 중");
      }
      // 버스를 탄 사람은 금방 지나가므로 살필 틈이 없다.
      if (!player.assistantAttackAt && !target.transit) {
        player.assistantAttackAt = now + randomInt(7_000, 14_000);
        player.assistantNextActionAt = player.assistantAttackAt;
        return assistantSetStatus(player, "주변 목격 위험을 확인 중");
      }
      if (now < player.assistantAttackAt) return false;
      player.assistantAttackAt = 0;
      return assistantDispatch(room, player, "mafia.assassinate", { targetId: target.id }, "시민을 암살하는 중", now);
    }
    player.assistantAttackAt = 0;
    const spot = seenPosition(player, target, now);
    if (attackReady && now >= Number(player.teleportReadyAt || 0) && !frozenUntil(game, player, now)) {
      return assistantDispatch(room, player, "mafia.teleport", {
        x: Math.max(0, Math.min(WORLD_SIZE, Math.round(spot.x))),
        y: Math.max(0, Math.min(WORLD_SIZE, Math.round(spot.y))),
      }, "참가자 위치 버튼으로 표적에게 순간이동해요", now);
    }
    return assistantRoute(room, player, spot, "표적 위치", now);
  }
  function assistantCitizenAction(room, player, now) {
    const game = room.game;
    if (ownFacilityTask(game, player.id) || game.civicFacilityTasks?.has(player.id)) {
      player.assistantNextActionAt = now + 8_000;
      return assistantSetStatus(player, "진행 중인 작업을 마치는 중");
    }
    const planned = planJobAbility(game, player, now);
    if (planned) return assistantDispatch(room, player, "job.use", planned.data, planned.status, now);
    const herb = player.assistantGoalId || player.assistantFleeing ? null : nearestHerb(player);
    if (herb) {
      if (distanceBetween(player.position, herb) > KILL_RANGE - 10) return assistantRoute(room, player, herb, "가까운 약초", now);
      return assistantDispatch(room, player, "herb.collect", { herbId: herb.id }, "약초를 캐는 중", now);
    }
    const move = player.assistantGoalId || player.assistantFleeing ? null : nearestMove(player);
    if (move) return assistantRoute(room, player, move, "가까운 비급", now);
    const gold = player.assistantGoalId || player.assistantFleeing ? null : nearestGold(game, player);
    if (gold && (["pirate", "trader"].includes(player.jobId) || distanceBetween(player.position, gold) <= 1_200)) return assistantRoute(room, player, gold, "가까운 골드", now);
    if (player.jobId === "impersonator" && !player.possessedBodyId && now - Number(game.liveStartedAt || now) >= 60_000) {
      const target = randomOf(livingPlayers(game).filter((candidate) => candidate.id !== player.id && !candidate.possessedById));
      if (target) return assistantDispatch(room, player, "impersonator.possess", { targetId: target.id }, `${target.nickname}님을 사칭하는 중`, now);
    }
    if (player.jobId === "power_worker" && !buildingsOff(game, now) && (game.powerActiveUntil > now || pendingHack(game))) {
      return assistantDispatch(room, player, "facility.action", { action: "power.repair" }, "전력을 복구하는 중", now);
    }
    if (player.jobId === "agitator" && now >= Number(player.agitatorReadyAt || 0)) {
      const clues = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind) && Number.isFinite(post.x) && Number.isFinite(post.y)
        && now - Number(post.at || 0) < 240_000);
      if (clues.length) return assistantDispatch(room, player, "agitator.boost", { regions: assistantRegionChoices(game, player) }, "단서가 모인 지역의 시야를 넓혔어요", now);
    }
    if (player.jobId === "bus_union" && now >= Number(player.transitStopReadyAt || 0)
      && game.players.filter((candidate) => candidate.alive && candidate.transit).length >= 3) {
      return assistantDispatch(room, player, "transit.pause", {}, "버스를 잠시 멈추는 중", now);
    }
    const recentBlood = game.socialFeed.filter((post) => post.kind === "blood" && now - Number(post.at || 0) <= 150_000)
      .sort((a, b) => Number(b.at || 0) - Number(a.at || 0))[0];
    if (recentBlood && !buildingsOff(game, now) && !facilityTaskAt(game, "water") && game.waterActiveUntil <= now && game.waterReadyAt <= now) {
      const water = game.facilities.water;
      if (distanceBetween(player.position, water) > 10) return assistantRoute(room, player, water, "상수도 관리소", now);
      return assistantDispatch(room, player, "facility.action", { action: "water.shut" }, "상수도를 차단하는 중", now);
    }
    const hunter = nearestMafiaPosition(game, player) || unseenMafiaSpot(game, player);
    if (hunter && player.botHunterNoticeAt && now >= player.botHunterNoticeAt && !player.prayerHoldStartedAt && now >= Number(player.assistantFleeNextAt || 0) && Number(game.transitPausedUntil || 0) <= now && !frozenUntil(game, player, now)) {
      player.assistantFleeNextAt = now + randomInt(50_000, 90_000);
      player.assistantFleeing = true;
      return assistantDispatch(room, player, "transport.destination", fleePoint(player.position, hunter), "가까이 온 마피아를 피해 이동하고 있어요", now);
    }
    if (player.assistantFleeing) {
      // 달아나는 동안에는 다른 곳으로 방향을 돌리지 않는다.
      if (player.transit) { player.assistantNextActionAt = now + 5_000; return assistantSetStatus(player, "마피아를 피해 이동하는 중"); }
      player.assistantFleeing = false;
    }
    if (player.assistantGoalId) {
      const goal = player.assistantGoalId;
      const facility = game.facilities[goal];
      if (!facility) player.assistantGoalId = null;
      else if (distanceBetween(player.position, facility) > 10) return assistantRoute(room, player, facility, facility.name, now);
      else if (buildingsOff(game, now)) {
        player.assistantNextActionAt = now + 6_000;
        return assistantSetStatus(player, "건물이 다시 움직이기를 기다리는 중");
      }
      else if (goal === "church") {
        const targetCycles = Number(player.assistantPrayerTargetCycles || 1);
        if (player.prayerRewardCycles >= targetCycles) {
          const result = assistantDispatch(room, player, "church.prayer.hold", { holding: false }, "기도를 마치는 중", now);
          player.assistantGoalId = null;
          player.assistantPrayerTargetCycles = 0;
          return result;
        }
        if (!player.prayerHoldStartedAt) {
          player.assistantPrayerTargetCycles = randomInt(1, 2);
          return assistantDispatch(room, player, "church.prayer.hold", { holding: true }, "교회에서 기도하는 중", now);
        }
        player.assistantNextActionAt = now + 10_000;
        return assistantSetStatus(player, "교회에서 기도하는 중");
      } else if (goal === "garage") {
        if (Number(player.lastCivicFacilityCompletion?.at || 0) > Number(player.assistantGoalStartedAt || 0)) {
          player.assistantGoalId = null;
          player.assistantNextActionAt = now + randomInt(45_000, 75_000);
          return assistantSetStatus(player, "정비를 마치고 주변 기록을 확인 중");
        }
        if (!game.civicFacilityTasks?.has(player.id)) {
          player.assistantGoalStartedAt = now;
          return assistantDispatch(room, player, "facility.action", { action: "garage.tire" }, "정비소에서 타이어를 가는 중", now);
        }
      } else if (goal === "restaurant") {
        if (!Number(player.assistantRestaurantTargetBonus)) {
          player.assistantRestaurantTargetBonus = Math.min(100, Number(player.soupBloodBonus || 0) + randomInt(4, 8));
        }
        if (Number(player.soupBloodBonus || 0) >= player.assistantRestaurantTargetBonus) {
          player.assistantGoalId = null;
          player.assistantRestaurantTargetBonus = 0;
          player.assistantNextActionAt = now + randomInt(45_000, 75_000);
          return assistantSetStatus(player, "식사를 마치고 주변 기록을 확인 중");
        }
        return assistantDispatch(room, player, "facility.action", { action: "restaurant.soup" }, "식당에서 순두부를 먹는 중", now);
      }
    }
    const proxy = { ...player, botPersonality: player.assistantPersonality || "observer" };
    const plan = BotEngine.chooseFacilityPlan(proxy, assistantFacilityContext(game, player, now), Math.random);
    if (plan) {
      player.assistantGoalId = plan;
      player.assistantGoalStartedAt = now;
      if (plan === "restaurant") player.assistantRestaurantTargetBonus = Math.min(100, Number(player.soupBloodBonus || 0) + randomInt(4, 8));
      if (plan === "church") player.assistantPrayerTargetCycles = randomInt(1, 2);
      return assistantRoute(room, player, game.facilities[plan], game.facilities[plan].name, now);
    }
    const clue = game.socialFeed.filter((post) => ["witness", "blood"].includes(post.kind)
      && Number.isFinite(post.x) && Number.isFinite(post.y) && now - Number(post.at || 0) <= 180_000)
      .sort((a, b) => Number(b.at || 0) - Number(a.at || 0))[0];
    if (clue && distanceBetween(player.position, clue) > 120) return assistantRoute(room, player, clue, "최근 단서 위치", now);
    player.assistantNextActionAt = now + randomInt(18_000, 30_000);
    return assistantSetStatus(player, "공개 기록과 주변 위치를 살피는 중");
  }
  // 기다릴 수 없는 일: 폭탄이 있는 칸에서 벗어나기, 내 차례인 틱택토. 사용자가 먼저 할 틈을 조금 준다.
  function assistantUrgentAction(room, player, now) {
    const game = room.game;
    const match = game.ticTacToe;
    if (match && !match.result && ticTacToeSide(match, player.id) === match.turn && match.turnEndsAt - now <= 22_000) {
      return assistantDispatch(room, player, "gamemaster.play", { cell: BotEngine.ticTacToeMove(match.board, match.turn) }, "틱택토를 두고 있어요", now);
    }
    // 보스의 기술이 가라고 하는 곳으로 먼저 간다. 물음에는 boss-round.js 가 대신 답한다.
    const round = room.storyRound, goal = round && !round.over && round.hero === player ? round.aim?.() : null;
    if (goal) { assistantRoute(room, player, goal, "보스가 표시한 곳", now); return true; }
    const bomb = bombAt(game, player.position);
    if (!bomb || player.assistantBombId === bomb.id || bomb.explodesAt - now > BOMB_FUSE_MS - 3_000
      || Number(game.transitPausedUntil || 0) > now || frozenUntil(game, player, now)) return false;
    player.assistantBombId = bomb.id;
    return assistantDispatch(room, player, "transport.destination", bombEscapePoint(player.position, bomb), "폭탄이 있는 칸에서 벗어나고 있어요", now);
  }
  function assistantTick(room, now) {
    const game = room.game;
    if (!game || game.ended) return false;
    let changed = false;
    for (const player of game.players) {
      if (player.isBot || player.controlMode !== "beginner") continue;
      if (!player.alive || player.spectating) {
        changed = assistantSetStatus(player, "관전 중 · 자동 조작 종료") || changed;
        continue;
      }
      if (player.assistantPendingAction) {
        if (now < Number(player.assistantPendingAction.expiresAt || 0)) continue;
        player.assistantPendingAction = null;
        player.assistantNextActionAt = now + 1_000;
        player.assistantStatus = "상황을 살피는 중";
        changed = true;
        continue;
      }
      if (Number(player.assistantManualOverrideUntil || 0) > now) continue;
      if (player.assistantManualOverrideUntil) {
        player.assistantManualOverrideUntil = 0;
        player.assistantNextActionAt = now + 1_000;
        player.assistantStatus = "상황을 살피는 중";
        changed = true;
      }
      if (player.role === "citizen") noticeHunter(player, nearestMafiaPosition(game, player) || unseenMafiaSpot(game, player), now);
      if (assistantUrgentAction(room, player, now)) { changed = true; continue; }
      if (now < Number(player.assistantNextActionAt || 0)) continue;
      if (game.voteState.status === "proposal" || game.voteState.status === "active") {
        const acted = assistantVoteAction(room, player, now);
        if (acted) { changed = true; continue; }
      }
      if (assistantTryPropose(room, player, now)) { changed = true; continue; }
      const acted = player.role === "mafia" ? assistantMafiaAction(room, player, now) : assistantCitizenAction(room, player, now);
      if (acted) changed = true;
    }
    return changed;
  }
  function actionError(message) { throw new Error(message); }
  function advanceWorld(room, now) {
    const game = room.game;
    let changed = false;
    const directions = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
    for (const player of game.players) {
      const transit = player.transit;
      if (!player.alive || !transit) continue;
      if (frozenUntil(game, player, now)) { player.transit = null; changed = true; continue; }
      if (transit.direction === "route" && transit.destination) {
        const interval = transitInterval(player);
        const pausedUntil = Number(game.transitPausedUntil || 0);
        if (now < pausedUntil) {
          transit.lastProgressAt = Math.max(Number(transit.lastProgressAt || now), pausedUntil);
          transit.nextMoveAt = Math.max(Number(transit.nextMoveAt || 0), pausedUntil);
          continue;
        }
        const lastProgressAt = Number(transit.lastProgressAt || now);
        const elapsed = Math.max(0, now - lastProgressAt);
        if (!elapsed) continue;
        const dx = transit.destination.x - player.position.x;
        const dy = transit.destination.y - player.position.y;
        const distance = Math.hypot(dx, dy);
        const travelDistance = elapsed * TRANSIT_STEP_METERS / interval;
        if (distance <= travelDistance) {
          player.position = { ...transit.destination };
          player.lastTransitArrival = { at: now };
          player.transit = null;
          tally(game, player, "ride");
        } else {
          player.position = {
            x: Math.min(WORLD_SIZE, Math.max(0, player.position.x + dx / distance * travelDistance)),
            y: Math.min(WORLD_SIZE, Math.max(0, player.position.y + dy / distance * travelDistance)),
          };
          player.facing = Math.abs(dx) > Math.abs(dy) ? (dx >= 0 ? "east" : "west") : (dy >= 0 ? "south" : "north");
          transit.lastProgressAt = now;
          const nextMoveAt = Number(transit.nextMoveAt || now + interval);
          transit.nextMoveAt = nextMoveAt > now ? nextMoveAt : now + interval;
        }
      } else {
        if (transit.nextMoveAt > now) continue;
        const [dx, dy] = directions[transit.direction] || [0, 0];
        player.position = {
          x: Math.min(WORLD_SIZE, Math.max(0, player.position.x + dx * TRANSIT_STEP_METERS)),
          y: Math.min(WORLD_SIZE, Math.max(0, player.position.y + dy * TRANSIT_STEP_METERS)),
        };
        player.facing = transit.direction;
        transit.nextMoveAt = now + transitInterval(player);
      }
      player.lastMovedAt = now;
      if (player.role === "mafia") queueBloodSightings(game, player, now);
      changed = true;
    }
    for (const player of game.players) if (player.alive) rememberTrail(player, now);
    for (const player of game.players) {
      if (player.prayerHoldStartedAt) {
        if (player.isBot && player.botUpgradeTargetId === "church"
          && distanceBetween(player.position, game.facilities.church) <= 10) player.prayerLastHeartbeatAt = now;
        const holdingIsFresh = now - Number(player.prayerLastHeartbeatAt || 0) <= PRAYER_SILENCE_MS;
        const atChurch = distanceBetween(player.position, game.facilities.church) <= 10;
        if (!player.alive || player.role !== "citizen" || !holdingIsFresh || !atChurch) {
          player.prayerHoldStartedAt = 0;
          player.prayerLastHeartbeatAt = 0;
          player.prayerLastRewardAt = 0;
          player.prayerRewardCycles = 0;
          changed = true;
        } else {
          const elapsedCycles = Math.floor((now - Number(player.prayerHoldStartedAt)) / 30_000);
          const completedCycles = Math.max(0, elapsedCycles - Number(player.prayerRewardCycles || 0));
          if (completedCycles > 0) {
            tally(game, player, "pray", completedCycles);
            const interval = Math.max(1_000, Number(player.locationSampleIntervalMs || LOCATION_SAMPLE_INTERVAL_MS) - 5_000 * completedCycles);
            player.locationSampleIntervalMs = interval;
            const nextInterval = locationSnapshotIntervalMs(game.players, player);
            player.nextLocationSnapshotAt = Math.min(Number(player.nextLocationSnapshotAt || now + nextInterval), now + nextInterval);
            player.prayerRewardCycles = elapsedCycles;
            player.prayerLastRewardAt = Number(player.prayerHoldStartedAt) + elapsedCycles * 30_000;
            changed = true;
            if (player.isBot && Number(player.botPrayerTargetCycles || 0) > 0
              && player.prayerRewardCycles >= player.botPrayerTargetCycles) {
              botFacilityTaskFinish(game, player, "church", now);
              changed = true;
            }
          }
        }
      }
      if (!player.alive) continue;
      const interval = locationSnapshotIntervalMs(game.players, player);
      if (!player.nextLocationSnapshotAt) player.nextLocationSnapshotAt = now + interval;
      else player.nextLocationSnapshotAt = Math.min(Number(player.nextLocationSnapshotAt), now + interval);
      if (now < player.nextLocationSnapshotAt) continue;
      // 보스의 기술로 기록이 끊긴 동안에는 아무의 기록도 남지 않는다.
      if (now < Number(game.recordsOffUntil || 0)) continue;
      // 닌자가 숨은 동안과 마피아 감시자가 가린 칸에 있는 동안의 위치는 기록에도 남지 않는다.
      if (isHidden(player, now) || isCloaked(game, player, now)) { player.nextLocationSnapshotAt = now + interval; continue; }
      player.positionHistory ||= [];
      // 환술사가 고른 자리는 한 번만 남고, 다음 기록부터는 진짜 자리가 남는다.
      if (player.illusion?.shown) player.illusion = null;
      if (player.illusion) player.illusion.shown = true;
      player.positionHistory.push({ at: now, position: player.illusion ? { x: player.illusion.x, y: player.illusion.y } : { ...player.position } });
      if (player.positionHistory.length > 32) player.positionHistory.splice(0, player.positionHistory.length - 32);
      player.nextLocationSnapshotAt = now + interval;
      changed = true;
    }
    if (cancelLeftTasks(game, now)) changed = true;
    const finishedTasks = game.facilityTasks.filter((task) => task.completesAt <= now);
    if (finishedTasks.length) {
      game.facilityTasks = game.facilityTasks.filter((task) => task.completesAt > now);
      changed = true;
    }
    for (const task of finishedTasks) {
      const actor = gamePlayer(game, task.actorId), facility = taskPlace(game, task);
      if (actor?.alive) {
        if (task.action === "power.hack") {
          game.powerActiveUntil = now + 90_000;
          queueSocialPost(game, { author: "시스템", text: "전력 관리소에서 장애가 발생했습니다. 주변 시야가 제한됩니다.", ...facility, kind: "facility" }, now);
        } else if (task.action === "power.repair") {
          game.powerActiveUntil = 0;
          queueSocialPost(game, { author: "시스템", text: "전력 관리소가 복구되었습니다.", ...facility, kind: "facility" }, now);
        } else if (task.action === "water.shut") {
          game.waterActiveUntil = now + 90_000;
          // 물이 끊기면 씻던 것도 멈춘다.
          game.facilityTasks = game.facilityTasks.filter((other) => other.action !== "restroom.clean");
          queueSocialPost(game, { author: "시스템", text: "상수도 공급이 일시 중단되었습니다.", ...facility, kind: "facility" }, now);
        } else if (task.action === "restroom.clean" && game.waterActiveUntil <= now) {
          actor.bloodRisk = 0;
        }
      }
    }
    for (const [playerId, task] of game.civicFacilityTasks || []) {
      const actor = gamePlayer(game, playerId);
      const facility = game.facilities[task.facilityId];
      const working = actor?.alive && actor.role === "citizen" && facility && distanceBetween(actor.position, facility) <= 10;
      // 도중에 시설을 벗어나면 바로 중단한다.
      if (working && task.completesAt > now) continue;
      if (working) {
        if (task.action === "garage.tire") {
          actor.tireChanges = Math.max(0, Number(actor.tireChanges || 0)) + 1;
          tally(game, actor, "tire");
        }
        else if (task.action === "restaurant.soup") actor.soupBloodBonus = Math.min(100, Math.max(0, Number(actor.soupBloodBonus || 0)) + 1);
        actor.lastCivicFacilityCompletion = { action: task.action, at: now };
        if (actor.isBot && actor.botUpgradeTargetId === task.facilityId) botFacilityTaskFinish(game, actor, task.facilityId, now);
      }
      game.civicFacilityTasks.delete(playerId);
      changed = true;
    }
    if (jobEffectsTick(room, now)) changed = true;
    if (game.powerActiveUntil && game.powerActiveUntil <= now) { game.powerActiveUntil = 0; changed = true; }
    if (game.waterActiveUntil && game.waterActiveUntil <= now) { game.waterActiveUntil = 0; changed = true; }
    if (Array.isArray(game.agitatorZones)) {
      const activeZones = activeAgitatorZones(game, now);
      if (activeZones.length !== game.agitatorZones.length) {
        game.agitatorZones = activeZones;
        game.agitatorZone = activeZones[0] || null;
        changed = true;
      }
    } else if (game.agitatorZone && game.agitatorZone.activeUntil <= now) { game.agitatorZone = null; changed = true; }
    for (const [id, witness] of game.bystanderWitnesses || []) {
      if (witness.expiresAt <= now) { game.bystanderWitnesses.delete(id); changed = true; }
    }
    const duePosts = [];
    game.socialPending = game.socialPending.filter((item) => {
      if (item.dueAt > now) return true;
      duePosts.push(item.post);
      return false;
    });
    if (duePosts.length) {
      game.socialFeed.push(...duePosts);
      if (game.socialFeed.length > 500) game.socialFeed.splice(0, game.socialFeed.length - 500);
      changed = true;
    }
    return changed;
  }

  function createRoom(socket, payload) {
    const session = socket.session;
    requireOpen(session);
    if (currentRoom(session.playerId)) actionError("먼저 참가 중인 방에서 나가 주세요.");
    if (rooms.size >= 500) actionError("현재 열 수 있는 방이 가득 찼습니다.");
    matchQueue.delete(session.playerId);
    const name = cleanText(payload.name, 28).replace(/[\r\n\t]/g, " ") || "새 방";
    const secret = Boolean(payload.secret);
    const password = typeof payload.password === "string" ? payload.password : "";
    if (secret && (password.length < 4 || password.length > 32)) actionError("비밀방 비밀번호는 4~32자로 입력해 주세요.");
    const passwordSalt = secret ? crypto.randomBytes(16) : null;
    const passwordHash = secret ? crypto.scryptSync(password, passwordSalt, 32) : null;
    let id;
    do { id = `B-${crypto.randomInt(1000, 10_000)}`; } while (rooms.has(id));
    const host = makeMember(session);
    const durationMinutes = 20;
    const room = {
      id, name, durationMinutes, mafiaCount: 1, maxPlayers: MAX_PLAYERS, bannedJobs: new Set(), randomJobs: false,
      hostId: host.id, members: new Map([[host.id, host]]), bannedPlayerIds: new Set(), voiceEnabled: new Set(), secret, passwordSalt, passwordHash, passwordFailures: new Map(), chat: [], game: null, createdAt: Date.now(),
    };
    addSystemChat(room, "방이 열렸습니다. 친구를 초대하세요.");
    rooms.set(id, room);
    appendAudit(session, "room.create", id);
    broadcastRoom(room);
  }
  // 스토리 모드의 실전은 혼자 하는 방이다. 목록에 나오지 않고, 순위와 미션에도 넣지 않는다.
  function startStory(socket, payload) {
    const session = socket.session, number = Math.floor(Number(payload.stage));
    if (!Object.hasOwn(STORY_STAGES, number)) actionError("없는 이야기입니다.");
    requireOpen(session);
    const before = currentRoom(session.playerId);
    if (before && !(before.story && (!before.game || before.game.ended))) actionError("먼저 참가 중인 방에서 나가 주세요.");
    if (before) rooms.delete(before.id);
    if (rooms.size >= 500) actionError("현재 열 수 있는 방이 가득 찼습니다.");
    matchQueue.delete(session.playerId);
    openStory(session, number, { style: String(payload.style || ""), hero: String(payload.hero || ""), lang: languageOf(session.playerId), tries: Number(payload.tries) || 0 });
  }
  // 보스가 누구인지는 게임이 끝난 뒤에만 알려 준다. 내가 마피아인 편의 보스는 쫓는 시민이라 처음부터 보여 준다.
  function storyFor(room) {
    const boss = [...room.members.values()].find((member) => member.storyBoss);
    const raising = room.heroDownAt && storyHeroRising(room);
    return { stage: room.story, mafias: room.game ? livingPlayers(room.game).filter((player) => player.role === "mafia").length : 0, raisesLeft: room.storyRaises, wronged: Boolean(raising && !gamePlayer(room.game, room.hostId).assassinatedAt), raiseAt: raising ? room.heroDownAt + STORY_RAISE_MS : 0, friends: [...room.members.values()].filter((member) => member.storyFriend).map((member) => member.id), ...(boss ? { phase: room.storyPhase || 1 } : {}), world: room.storyWorld, ...(room.storyArt ? { art: room.storyArt } : {}), boss: boss && (room.game?.ended || STORY_STAGES[room.story].role === "mafia") ? boss.id : null };
  }
  // 보스전은 세 단계로 나아간다: 단서 → 추적 → 결전. 단계가 바뀌면 보스가 고유 기술을 바로 쓰고, 그 뒤로도 되풀이한다. 마지막 단계에서는 더 자주 쓴다.
  // 누가 썼는지는 평소처럼 알리지 않으므로 보스가 누구인지는 여전히 찾아야 한다.
  function storyPhaseTick(room, now) {
    const game = room.game, boss = game.players.find((player) => player.storyBoss);
    if (!boss) return false;
    if (room.storyPhase === 3) return storyArtTick(room, boss, now);
    const elapsed = (now - game.liveStartedAt) / Math.max(1, game.endsAt - game.liveStartedAt), people = game.players.filter((player) => player.role === "citizen");
    const lost = people.filter((player) => !player.alive).length;
    const last = STORY_STAGES[room.story].role === "mafia" ? lost >= people.length / 2 : lost >= 2 || game.voteState.status === "active";
    const phase = (last && lost) || elapsed >= 0.65 ? 3 : lost || elapsed >= 0.3 ? 2 : 1;
    if (phase <= (room.storyPhase || 1)) return storyArtTick(room, boss, now);
    // 한 단계씩만 넘어간다.
    room.storyPhase = (room.storyPhase || 1) + 1;
    if (room.storyPhase === 3) boss.skill = Math.min(1, Number(boss.skill || 0) + 0.2);
    if (!room.storyRound || room.storyRound.over) room.storyArtAt = now;
    storyArtTick(room, boss, now);
    return true;
  }
  // 스토리 실전에서 주인공이 쓰러지면 친구가 두 번까지 일으켜 준다. 세 번째에는 오래 구경시키지 않고 바로 끝내 다시 하게 한다.
  const STORY_RAISE_MS = 6_000, STORY_SAFE_MS = 60_000;
  function storyHeroRising(room) {
    const hero = room.story && gamePlayer(room.game, room.hostId);
    return Boolean(hero && !hero.alive && hero.role === "citizen" && room.storyRaises > 0);
  }
  function storyHeroTick(room, now) {
    const game = room.game, hero = gamePlayer(game, room.hostId);
    if (!hero || hero.alive || game.phase !== "live") { room.heroDownAt = 0; return false; }
    if (!room.heroDownAt) { room.heroDownAt = now; return true; }
    if (now - room.heroDownAt < STORY_RAISE_MS) return false;
    room.heroDownAt = 0;
    if (!storyHeroRising(room)) { endGame(room, hero.role === "mafia" ? "citizen" : "mafia", "주인공이 쓰러져 이번 실전은 졌습니다."); return false; }
    room.storyRaises -= 1;
    const mafias = game.players.filter((player) => player.alive && player.role === "mafia");
    // 마피아에게서 가장 먼 자리에서 일어나고, 1분 동안은 다시 노리지 않는다.
    const spots = Array.from({ length: 24 }, () => ({ x: randomInt(400, WORLD_SIZE - 400), y: randomInt(400, WORLD_SIZE - 400) }));
    const wronged = !hero.assassinatedAt;
    const position = spots.map((spot) => ({ spot, far: Math.min(...mafias.map((mafia) => distanceBetween(mafia.position, spot)), Infinity) })).sort((a, b) => b.far - a.far)[0].spot;
    Object.assign(hero, { alive: true, spectating: false, transit: null, trail: [], position, lastMovedAt: now, assassinatedAt: 0, assistantPendingAction: null, safeUntil: now + STORY_SAFE_MS });
    game.messages.push({ id: makeId("msg"), system: true, kind: "revive", text: wronged ? `친구가 ${hero.nickname}님의 누명을 벗겨 주었습니다. 다시 함께합니다.` : `친구가 ${hero.nickname}님을 일으켜 세웠습니다. 안전한 곳에서 다시 시작합니다.`, at: now });
    return true;
  }
  // ===== 보스의 고유 기술 =====
  // 57명의 기술은 boss-arts.js 에 있고, 한 판을 벌이는 도구는 boss-round.js 에 있다. 여기서는 언제 쓰는지만 맡는다.
  // 한 판이 끝난 뒤에 쉬는 시간. 빈틈이 있는 브론즈·실버 보스는 천천히, 골드 보스부터는 더 자주 쓴다.
  const ART_REST_MS = Object.freeze({ easy: { 2: 70_000, 3: 50_000 }, hard: { 2: 55_000, 3: 35_000 } });
  const lastScene = (game) => game.players.filter((player) => !player.alive && player.assassinatedAt).sort((a, b) => b.assassinatedAt - a.assassinatedAt)[0]?.position || null;
  function storyDark(game, lasts, now) {
    if (game.powerActiveUntil > now) return;
    game.powerActiveUntil = now + lasts;
    queueSocialPost(game, { author: "시스템", text: "전력 관리소에서 장애가 발생했습니다. 주변 시야가 제한됩니다.", ...game.facilities.power, kind: "facility" }, now);
  }
  // 모든 건물을 멈춘다. 하던 일은 모두 끊긴다.
  function stopBuildings(game, until) {
    game.buildingsOffUntil = Math.max(Number(game.buildingsOffUntil || 0), until);
    game.facilityTasks = [];
    game.civicFacilityTasks.clear();
    for (const player of game.players) player.prayerHoldStartedAt = 0;
  }
  // 이야기 방의 말로 바꾼 글
  const inTale = (room, text) => { const made = room.game.botWords?.get(cleanText(text, 300)); return made?.[room.storyLang] || text; };
  const { ARTS: BOSS_ARTS, Round: BossRound, clear: clearBossArt } = makeBossArts({
    WORLD_SIZE, distanceBetween, livingPlayers, isHidden, isJailed, inStation, worldRegion, pointInRegion, clampToWorld, randomPointAround, randomInt, shuffle, relocate, routeTo, gainCoin, locationLabel, JOB_LABELS: JOBS,
    storyDark, stopBuildings, lastScene, sight, makeId, snapshotIntervalMs: locationSnapshotIntervalMs, jobName: (id) => JOBS[id] || "일반인",
    say: (game, bot, words, now) => { const [ko, en, ja] = words.split("|"); return bot.isBot && botSay(game, bot, botWords(game, { ko, en, ja }), { now, haste: 0.6 }); },
    post: (room, words, point, now) => queueSocialPost(room.game, { text: STORY.at(words, room.storyLang), ...point, kind: "skill" }, now),
    // 그 사람의 말투로 하는 한마디. 빈자리가 남은 말은 쓰지 않는다.
    voiceLine: (room, bot, intent) => { for (let tries = 0; bot?.isBot && tries < 6; tries += 1) { const text = inTale(room, botLine(room.game, bot, intent)); if (text && !/[{}|]/.test(text)) return text; } return ""; },
    // 채팅에서 실제로 오간 말
    chatOf: (room, people) => room.game.messages.filter((message) => !message.system && !message.spectatorOnly && !message.displayPersonaId && String(message.text || "").length > 3).map((message) => ({ player: people.find((player) => player.id === message.controllerId), text: inTale(room, message.text).replaceAll("|", " ") })).filter((item) => item.player),
    // 이번 판에 없는 사람들의 이름
    outsiders: (room) => Object.values(CAST.CREW).flat().map((person) => (person.alias || person.name)[Math.max(0, ["ko", "en", "ja"].indexOf(room.storyLang))]).filter((called) => !room.game.players.some((player) => player.nickname === called)),
  });
  // 주인공이 보스의 물음에 답한다.
  function answerBoss(room, actor, data, now = Date.now()) {
    const round = room.story && room.storyRound;
    if (!round || round.hero !== actor || room.game.voteState.status === "active") return;
    round.answer(String(data.ask || ""), data.pick, now);
  }
  function storyArtTick(room, boss, now) {
    const { game } = room, round = room.storyRound;
    if (!boss.alive || game.ended) { if (round) { room.storyRound = null; room.storyArt = null; clearBossArt(game); return true; } return false; }
    // 투표하는 동안에는 멈췄다가, 멈춘 만큼 미뤄서 잇는다.
    if (game.voteState.status === "active") { if (round && !round.over) room.storyHeldAt ||= now; return false; }
    if (room.storyHeldAt) { round?.hold(now - room.storyHeldAt); if (round) round.now = now; room.storyHeldAt = 0; }
    if (round && !round.over) {
      const ran = round.tick(now);
      if (round.over) room.storyArtAt = now + ART_REST_MS[STORY.HOLES[round.id] ? "easy" : "hard"][room.storyPhase === 3 ? 3 : 2];
      return ran;
    }
    if (now < Number(room.storyArtAt || Infinity)) return false;
    const hero = gamePlayer(game, room.hostId), art = STORY.ARTS[room.storyWorld]?.[room.story], others = livingPlayers(game).filter((player) => player !== boss && !inStation(player, now));
    if (!art || others.length < 2 || !hero?.alive || isJailed(boss, now) || isJailed(hero, now) || inStation(hero, now) || inStation(boss, now)) return false;
    const next = new BossRound({ room, game, boss, hero, others, now, power: Math.min(3, Number(room.storyArtCount || 0) + 1), hard: !STORY.HOLES[art[0]] });
    next.id = art[0];
    // 지금은 쓸 수 없는 기술이면 조금 뒤에 다시 해 본다.
    if (BOSS_ARTS[art[0]](next) === false) { room.storyArtAt = now + 8_000; return false; }
    Object.assign(room, { storyRound: next, storyArt: next.view, storyArtCount: Number(room.storyArtCount || 0) + 1, storyArtAt: Infinity });
    queueSocialPost(game, { author: STORY.at(STORY.WORLDS[room.storyWorld].boss[room.story][0], room.storyLang), text: `${STORY.at(art[1], room.storyLang)}. ${STORY.at(art[2], room.storyLang)}`, ...cellCenter({ x: 5, y: 5 }), kind: "skill" }, now);
    return true;
  }
  // 그 주인공의 이야기에서 이 실전 앞까지 나온 직업
  function storyJobs(style, route, number) {
    const books = STORY_BOOKS[style] || STORY_BOOKS.classic, order = (books[route] || books.all || Object.values(books)[0]).list.flatMap((part) => part.s || []), at = order.indexOf(number);
    return [...new Set((at < 0 ? [] : order.slice(0, at)).map((stage) => STORY.jobAt(style, stage)).filter((jobId) => jobId !== "civilian"))];
  }
  function openStory(session, number, { style = "", hero: route = "", lang = "ko", tries = 0 } = {}) {
    // 진 판을 다시 하면 상대가 한 단계씩 약해지고, 다시 일어날 기회가 한 번씩 늘어난다.
    const easier = Math.max(0, Math.min(3, Math.floor(tries)));
    const stage = STORY_STAGES[number], boss = stage.boss !== undefined, world = Object.hasOwn(CAST.CREW, style) ? style : "classic";
    const chosen = CAST.crewOf(world, "h", route), called = (person) => (person.alias || person.name)[Math.max(0, ["ko", "en", "ja"].indexOf(lang))];
    // 한 명만 들어올 때는 늘 곁에 있는 사람이 들어온다(story-mode.js 의 storyFriends 와 같은 순서).
    const partners = ["f", "a"].map((role) => CAST.crewOf(world, role, route)), friends = partners.slice(0, stage.friends || 0);
    let id;
    do { id = `S-${crypto.randomInt(1000, 10_000)}`; } while (rooms.has(id));
    const hero = { ...makeMember(session), nickname: called(chosen), avatarUrl: null, controlMode: "manual", jobId: STORY.jobAt(style, number), storyMafia: stage.role === "mafia" };
    const room = {
      id, name: "스토리 모드", story: number, storyWorld: Object.hasOwn(STORY.WORLDS, style) ? style : "classic", storyLang: lang, storyArt: null, storyArtAt: 0, storyRound: null, storyHeldAt: 0, storyRaises: STORY_RAISES + easier, durationMinutes: stage.minutes, mafiaCount: stage.mafias, maxPlayers: stage.bots + 1, bannedJobs: new Set(), randomJobs: false,
      hostId: hero.id, members: new Map([[hero.id, hero]]), bannedPlayerIds: new Set(), voiceEnabled: new Set(), secret: true, passwordFailures: new Map(), chat: [], game: null, createdAt: Date.now(),
    };
    // 이야기의 세 사람은 주인공과 친구로만 나온다. 다른 자리에 같은 이름이 앉지 않게 한다.
    const crew = Array.from({ length: stage.bots }, () => seatBot(room, false, [chosen, ...partners].map((person) => `${world}-${person.id}`)));
    room.mafiaCount = stage.mafias;
    const rivals = stage.role === "mafia" ? crew : crew.slice(0, stage.mafias);
    for (const bot of crew) Object.assign(bot, { storyLevel: 0, storyMafia: stage.role === "citizen" && rivals.includes(bot) });
    crew.slice(-friends.length || crew.length).forEach((bot, index) => {
      const botPersonality = STORY_FRIEND_STYLE[friends[index].type];
      Object.assign(bot, { nickname: called(friends[index]), castId: `${world}-${friends[index].id}`, storyFriend: true, botPersonality, botStyle: BotEngine.CHARACTERS[`${world}-${friends[index].id}`]?.label || BotEngine.personalities[botPersonality].label });
    });
    if (boss && stage.role === "mafia") rivals[0].nickname = STORY.at((STORY.WORLDS[style] || STORY.WORLDS.classic).boss[number][0], lang);
    if (boss) Object.assign(rivals[0], { storyLevel: Math.max(0, stage.boss - easier), storyBoss: true });
    // 나머지 사람의 직업은 이 이야기에서 지금까지 나온 직업만 쓴다. 누가 맡는지는 섞고, 남는 사람은 일반인이다.
    const jobs = storyJobs(style, route, number).filter((jobId) => jobId !== hero.jobId), seats = shuffle([...crew]);
    seats.forEach((bot, index) => { bot.jobId = jobs[index] || "civilian"; });
    // 자리 순서로 정체를 알 수 없게 섞는다.
    room.members = new Map([[hero.id, hero], ...shuffle(crew).map((bot) => [bot.id, bot])]);
    rooms.set(id, room);
    newGame(room);
    return room;
  }
  function joinRoom(socket, payload) {
    const session = socket.session;
    reports?.check(session, "play");
    if (currentRoom(session.playerId)) actionError("이미 다른 방에 참가 중입니다.");
    const id = String(payload.roomId || "").toUpperCase();
    const room = rooms.get(id);
    if (!room || room.ranked || room.story) actionError("방을 찾을 수 없습니다.");
    if (room.bannedPlayerIds?.has(session.playerId) || room.bannedPlayerIds?.has(session.rankingKey || session.playerId)) actionError("이 방에서 강퇴되어 다시 참가할 수 없습니다.");
    if (room.game && !room.game.ended) actionError("방을 찾을 수 없거나 이미 게임이 시작되었습니다.");
    if (room.members.size >= (room.maxPlayers || MAX_PLAYERS)) actionError("방 인원이 가득 찼습니다.");
    if (room.game?.ended) room.game = null;
    if (room.secret) {
      const now = Date.now();
      room.passwordFailures ||= new Map();
      const failure = room.passwordFailures.get(session.playerId);
      if (failure?.lockUntil > now) actionError("비밀번호를 여러 번 틀렸습니다. 잠시 후 다시 시도해 주세요.");
      if (typeof payload.password !== "string" || !payload.password) actionError("비밀방 비밀번호를 입력해 주세요.");
      const suppliedHash = crypto.scryptSync(payload.password, room.passwordSalt, 32);
      if (!crypto.timingSafeEqual(suppliedHash, room.passwordHash)) {
        const count = Number(failure?.count || 0) + 1;
        room.passwordFailures.set(session.playerId, count >= 5 ? { count: 0, lockUntil: now + 30_000 } : { count, lockUntil: 0 });
        actionError("비밀번호가 올바르지 않습니다.");
      }
      room.passwordFailures.delete(session.playerId);
    }
    const member = { ...makeMember(session), nickname: nameIn(room, session.nickname, session.playerId) };
    matchQueue.delete(session.playerId);
    room.members.set(member.id, member);
    room.mafiaCount = Math.min(maxMafiaCount(room.maxPlayers || MAX_PLAYERS), Math.max(1, room.mafiaCount || 1));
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
    if (vote.approvals.size < voteQuorum(game)) return;
    vote.draft.nominees = vote.draft.nominees.filter((id) => gamePlayer(game, id)?.alive);
    if (!vote.draft.nominees.length) {
      vote.status = "idle";
      vote.lastResult = "지목 대상이 탈락해 투표 제안을 열 수 없습니다.";
      vote.draft = null;
      vote.approvals.clear();
      vote.proposalEndsAt = 0;
      broadcastRoom(room);
      return;
    }
    vote.draft.accusedId = vote.draft.nominees[0];
    vote.status = "active";
    vote.startedAt = Date.now();
    vote.lastStartedAt = vote.startedAt;
    vote.endsAt = Date.now() + 120_000;
    vote.proposalEndsAt = 0;
    vote.eligibleVoterIds = livingPlayers(game).map((player) => player.id);
    vote.ballots = new Map();
    for (const player of game.players) {
      if (!player.isBot && game.lostVotes?.has(player.id)) tellPlayer(player, "보스에게 표를 빼앗겨 이번 투표에서는 내 표가 세지지 않습니다.", vote.startedAt);
      if (player.isBot) player.botNextBallotAt = vote.startedAt + randomInt(BOT_VOTE_BALLOT_DELAY_MIN_MS, BOT_VOTE_BALLOT_DELAY_MAX_MS);
    }
    game.voteChat = [{ id: makeId("vchat"), authorId: "system", nickname: "안내", text: "투표가 시작되었습니다. 제한 시간은 2분입니다.", at: Date.now() }];
    broadcastRoom(room);
  }

  function tick() {
    const now = Date.now();
    if (rateWindows.size > 10_000) for (const [id, stamps] of rateWindows) if (!stamps.some((stamp) => now - stamp < 10_000)) rateWindows.delete(id);
    // 접속이 쏟아지는지 보려고 잠깐 본 주소는 1분이 지나면 지운다.
    for (const [id, stamps] of sessionRateWindows) if (!stamps.some((stamp) => now - stamp < 60_000)) sessionRateWindows.delete(id);
    for (const room of [...rooms.values()]) {
      try { tickRoom(room, now); }
      catch (error) { process.stderr.write(`Room ${room.id} tick failed: ${error.stack || error.message}\n`); }
    }
    if (matchQueue.size) queueTick(now);
  }
  // 잠깐 끊긴 사람은 기다리고, 창을 닫은 사람과 오래 돌아오지 않는 대기실 참가자는 내보낸다. 방이 없어졌으면 true.
  function removeAbsentMembers(room, now) {
    for (const member of roomPlayers(room)) {
      if (member.isBot) continue;
      const player = room.game && !room.game.ended ? gamePlayer(room.game, member.id) : null;
      // 이미 다시 연결했다면 새로고침이었던 것이다.
      if (member.leavingAt && member.connected && now >= member.leavingAt) member.leavingAt = 0;
      const closedTab = (Number(member.leavingAt || 0) > 0 && now >= member.leavingAt)
        || Boolean(player && !member.connected && now - Number(member.disconnectedAt || now) >= ABSENT_MS);
      if (closedTab && player) leaveActiveGame(room, player, sockets.get(member.id) || null);
      else if (closedTab || (!player && !member.connected && now - Number(member.disconnectedAt || now) >= LOBBY_RECONNECT_MS)) {
        leaveRoom(room, member.id, closedTab ? "나갔습니다." : "연결이 끊겨 대기실에서 나갔습니다.");
      } else {
        if (room.hostId === member.id && !member.connected && now - Number(member.disconnectedAt || now) >= HOST_RECONNECT_MS) {
          const nextHost = roomPlayers(room).find((item) => !item.isBot && item.connected);
          if (nextHost) {
            room.hostId = nextHost.id;
            addSystemChat(room, `${nextHost.nickname}님이 방장을 이어받았습니다.`);
            broadcastRoom(room);
          }
        }
        continue;
      }
      if (!rooms.has(room.id)) return true;
    }
    return false;
  }
  function tickRoom(room, now) {
    if (removeAbsentMembers(room, now)) return;
    const occupied = roomPlayers(room).some((member) => !member.isBot && member.connected);
    if (occupied) room.emptySince = 0;
    else {
      room.emptySince ||= now;
      if (now - room.emptySince >= ABANDONED_ROOM_MS) { rooms.delete(room.id); broadcastRooms(); return; }
    }
    if (room.prep && !room.game) { prepTick(room, now); return; }
    const game = room.game;
    if (!game || game.ended) return;
    let changed = advanceWorld(room, now);
    if (room.story && storyPhaseTick(room, now)) changed = true;
    if (room.story && storyHeroTick(room, now)) changed = true;
    if (game.ended) return;
    if (game.phase === "live") {
      if (checkTeamVictory(room)) return;
      if (now >= game.endsAt) { endGame(room, "citizen", "제한 시간이 끝나 시민 팀이 승리했습니다."); return; }
    }
    const vote = game.voteState;
    if (vote.status === "proposal" && vote.proposalEndsAt > 0 && now >= vote.proposalEndsAt) {
      vote.status = "idle";
      vote.lastResult = "승인 시간이 지나 투표 제안이 종료되었습니다. 투표 기회는 사용되지 않았습니다.";
      vote.lastOutcome = null;
      vote.draft = null;
      vote.approvals.clear();
      vote.ballots.clear();
      vote.startedAt = 0;
      vote.proposalEndsAt = 0;
      game.botNextVoteProposalAt = Math.max(Number(game.botNextVoteProposalAt || 0), now + BOT_FAILED_PROPOSAL_WAIT_MS);
      for (const player of game.players) if (player.isBot) player.botNextApprovalAt = 0;
      changed = true;
    }
    if (vote.status === "active" && now >= vote.endsAt) resolveVote(room);
    for (const step of [botTick, assistantTick, botInteractionTick]) {
      if (game.ended) return;
      if (step(room, now)) changed = true;
    }
    if (changed && !game.ended) broadcastRoom(room);
  }
  const timer = setInterval(tick, 1000);
  timer.unref();
  // 응답이 없는 연결은 닫아서 화면이 곧바로 다시 연결하게 한다. 중간 장비가 조용한 연결을 끊는 것도 막는다.
  const pingTimer = setInterval(() => {
    for (const socket of wss.clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (socket.isAlive === false && Date.now() - Number(socket.missedAt || 0) >= SOCKET_PING_MS * 2) { socket.terminate(); continue; }
      if (socket.isAlive !== false) socket.missedAt = Date.now();
      socket.isAlive = false;
      try { socket.ping(); } catch { /* 닫히는 중인 연결 */ }
    }
  }, SOCKET_PING_MS);
  pingTimer.unref();
  if (process.env.NODE_ENV === "test" && typeof testHooks === "function") {
    testHooks({ openStory, inviteBoss, useCoin, goldTick, inStation, isBroadcasting, storyPhaseTick, storyArtTick, BOSS_ARTS, drawRandomJobs, announceClosing, isPlaying, isEmpty, rooms, matchQueue, queueTick, leaveActiveGame, handleMessage, sockets, addBot, useJobAbility, planJobAbility, playTicTacToe, collectHerb, frozenUntil, isHidden, nearbyBystanders, jobEffectsTick, spreadStartPoints, applyBystanderAssassination, killGap, voteQuorum, publicRooms, rooms, botWatchMafiaPin, newGame, tickRoom, applyAssassination, snapshotFor, handleGameAction, botVoteTick, botTick, assistantTick, advanceWorld, botInteractionTick, botUseJobAbility, transitInterval, botFacilityPlanTick, botAskForFacilityHelp, botProcessFacilityRequests, endGame, openPrep, openVoteProposal, beginVote, resolveVote });
  }

  function handleMessage(socket, input) {
    if (!input || typeof input !== "object" || typeof input.type !== "string") return;
    const session = socket.session;
    const rateKey = input.type === "voice.signal" ? `voice:${session.playerId}` : session.playerId;
    if (!rateAllowed(rateKey, input.type === "voice.signal" ? 260 : 35) && input.type !== "room.leave") { sendError(socket, "요청이 너무 빠릅니다.", input.requestId); return; }
    try {
      if (input.type === "heartbeat") { send(socket, { type: "pong", at: Date.now() }); return; }
      if (input.type === "rooms.list") {
        send(socket, { type: "rooms", rooms: publicRooms() });
        send(socket, { type: "ranking", ranking: rankingFor(session) });
        return;
      }
      if (progress && ["progress.get", "mission.claim", "pass.claim", "skin.use", "job.open"].includes(input.type)) {
        handleProgress(socket, input).catch((error) => sendError(socket, error.status ? error.message : "기록을 불러오지 못했습니다.", input.requestId));
        return;
      }
      if (input.type === "profile.jobs") {
        session.learnedJobs = (Array.isArray(input.jobs) ? input.jobs : []).filter((jobId) => UNIQUE_JOB_IDS.has(jobId)).slice(0, 24);
        return;
      }
      if (input.type === "match.join") { joinQueue(socket); return; }
      if (input.type === "match.leave") { matchQueue.delete(session.playerId); send(socket, { type: "match", waiting: false }); return; }
      if (input.type === "profile.update") {
        const nickname = cleanText(input.nickname, 18).replace(/[\r\n\t]/g, " ") || "게스트";
        session.nickname = nickname;
        session.avatarUrl = safeAvatar(input.avatarUrl);
        progress?.rename(session.rankingKey || "", nickname);
        if (input.keep === true) progress?.keepName(session.rankingKey || "", nickname); // 본인이 정한 이름은 계정을 따라다닌다.
        scoreProfiles.set(session.rankingKey || session.playerId, { nickname, avatarUrl: session.avatarUrl });
        const room = currentRoom(session.playerId);
        if (room) {
          const gameInProgress = Boolean(room.game && !room.game.ended);
          const member = room.members.get(session.playerId);
          const player = room.game && gamePlayer(room.game, session.playerId);
          if (member) {
            if (!gameInProgress) {
              member.nickname = nameIn(room, nickname, member.id);
              member.avatarUrl = session.avatarUrl;
            }
            if (!gameInProgress) member.rankingKey = session.rankingKey || session.playerId;
          }
          if (player) {
            if (!gameInProgress) {
              player.nickname = nameIn(room, nickname, player.id);
              player.avatarUrl = session.avatarUrl;
            }
            // 하던 게임의 결과는 시작할 때의 계정에 남는다. 게스트로 들어와 도중에 연결한 사람만 그 계정으로 바뀐다.
            if (!gameInProgress || !String(player.rankingKey).startsWith("google_")) {
              player.rankingKey = session.rankingKey || session.playerId;
              if (member) member.rankingKey = player.rankingKey;
            }
          }
          broadcastRoom(room);
        }
        broadcastRanking();
        return;
      }
      if (input.type === "room.create") { createRoom(socket, input); return; }
      if (input.type === "room.join") { joinRoom(socket, input); return; }
      if (input.type === "story.start") { startStory(socket, input); return; }
      if (input.type === "room.leave") {
        const room = roomForSocket(socket);
        if (!room) { send(socket, { type: "left" }); return; }
        const actor = room.game && !room.game.ended ? gamePlayer(room.game, session.playerId) : null;
        if (actor) { leaveActiveGame(room, actor, socket); return; }
        appendAudit(session, "room.leave", room.id);
        leaveRoom(room, session.playerId);
        send(socket, { type: "left" });
        return;
      }
      const room = requireRoom(socket);
      if (input.type === "voice.join") {
        if (!room.game || room.game.ended) actionError("게임 중에만 음성 채팅을 사용할 수 있습니다.");
        const member = room.members.get(session.playerId);
        if (!member || member.isBot) actionError("참가자만 음성 채팅에 연결할 수 있습니다.");
        room.voiceEnabled ||= new Set();
        send(socket, {
          type: "voice.peers",
          roomId: room.id,
          playerIds: [...room.voiceEnabled].filter((playerId) => playerId !== session.playerId
            && room.members.get(playerId)?.connected && sockets.has(playerId)),
        });
      } else if (input.type === "voice.state") {
        const member = room.members.get(session.playerId);
        if (!member || member.isBot) actionError("참가자만 음성 채팅을 사용할 수 있습니다.");
        const enabled = Boolean(input.enabled);
        if (enabled && (!room.game || room.game.ended)) actionError("게임 중에만 마이크를 켤 수 있습니다.");
        if (enabled) reports?.check(session);
        room.voiceEnabled ||= new Set();
        const changed = enabled ? !room.voiceEnabled.has(session.playerId) : room.voiceEnabled.has(session.playerId);
        if (enabled) room.voiceEnabled.add(session.playerId);
        else room.voiceEnabled.delete(session.playerId);
        if (changed) broadcastVoice(room, { type: "voice.peer", playerId: session.playerId, enabled });
      } else if (input.type === "voice.signal") {
        if (!room.game || room.game.ended) actionError("게임 중에만 음성 채팅을 연결할 수 있습니다.");
        const targetId = typeof input.targetId === "string" ? input.targetId.slice(0, 96) : "";
        const target = room.members.get(targetId);
        const targetSocket = sockets.get(targetId);
        const signal = input.signal;
        if (!target || target.isBot || !targetSocket || targetId === session.playerId) actionError("음성 참가자를 찾을 수 없습니다.");
        if (!room.voiceEnabled?.has(session.playerId) && !room.voiceEnabled?.has(targetId)) actionError("마이크가 켜진 참가자와만 음성을 연결할 수 있습니다.");
        if (!signal || typeof signal !== "object" || !["offer", "answer", "candidate"].includes(signal.type)) actionError("음성 연결 정보가 올바르지 않습니다.");
        let signalSize = 0;
        try { signalSize = Buffer.byteLength(JSON.stringify(signal)); } catch { actionError("음성 연결 정보가 올바르지 않습니다."); }
        if (signalSize > 64 * 1024) actionError("음성 연결 정보가 너무 큽니다.");
        send(targetSocket, { type: "voice.signal", fromId: session.playerId, signal });
      } else if (input.type === "room.chat") {
        if (room.game && !room.game.ended) actionError("대기실 채팅은 게임 시작 후 사용할 수 없습니다.");
        const text = cleanText(input.text, 160);
        if (!text) return;
        reports?.check(session);
        const message = { id: makeId("chat"), authorId: session.playerId, nickname: room.members.get(session.playerId).nickname, text, at: Date.now() };
        room.chat.push(message);
        reports?.sign(message, session);
        if (room.chat.length > 80) room.chat.splice(0, room.chat.length - 80);
        broadcastRoom(room);
      } else if (input.type === "chat.report") {
        const message = [...room.chat, ...(room.game?.messages || []), ...(room.game?.voteChat || [])].find((item) => item.id && item.id === input.messageId);
        if (!message) actionError("이미 지나간 말이라 신고할 수 없습니다.");
        reports?.report(session, message, room.id);
        send(socket, { type: "reported" });
      } else if (input.type === "room.jobs.randomize") {
        requireHost(socket, room);
        if (room.game && !room.game.ended) actionError("게임이 시작된 뒤에는 직업을 바꿀 수 없습니다.");
        room.randomJobs = true;
        appendAudit(session, "room.jobs.randomize", room.id);
        broadcastRoom(room);
      } else if (input.type === "room.job.select") {
        if (room.game && !room.game.ended) actionError("게임이 시작된 뒤에는 직업을 바꿀 수 없습니다.");
        if (room.prep && room.prep.step !== "pick") actionError("아직 직업을 고를 차례가 아닙니다.");
        const randomJob = input.jobId === "random";
        const jobId = randomJob ? "civilian" : String(input.jobId || "");
        if (!Object.hasOwn(JOBS, jobId)) actionError("선택할 수 없는 직업입니다.");
        if (room.bannedJobs?.has(jobId)) actionError(room.ranked ? "금지된 직업입니다." : "방장이 금지한 직업입니다.");
        const targetId = String(input.playerId || session.playerId);
        if (targetId === session.playerId && !randomJob && progress && !progress.hasJob(progressKey(session), jobId)) actionError("아직 얻지 못한 직업입니다.");
        const member = room.members.get(targetId);
        if (!member || (targetId !== session.playerId && !(room.hostId === session.playerId && member.isBot))) actionError("본인 직업 또는 방장 권한으로 봇 직업만 바꿀 수 있습니다.");
        if (takenJobs(room, member.id).includes(jobId)) {
          actionError("이 직업은 이미 다른 참가자가 선택했습니다.");
        }
        if (room.ranked && member.ready) actionError("이미 준비를 마쳤습니다.");
        member.jobId = jobId;
        member.randomJob = randomJob;
        if (room.prep) notePrep(room, member, "job", Date.now());
        broadcastRoom(room);
      } else if (input.type === "room.ban") {
        if (!room.prep || room.game) actionError("지금은 금지할 수 없습니다.");
        banJob(room, room.members.get(session.playerId), String(input.jobId || ""), Date.now());
        broadcastRoom(room);
      } else if (input.type === "room.start.point") {
        const member = room.members.get(session.playerId);
        const x = Math.round(Number(input.x)), y = Math.round(Number(input.y));
        if (room.prep?.step !== "pick" || room.game || member.ready) actionError("지금은 시작 위치를 고를 수 없습니다.");
        if (!(x >= 0 && x <= WORLD_SIZE && y >= 0 && y <= WORLD_SIZE)) actionError("지도 안에서 골라 주세요.");
        member.start = { x, y };
        notePrep(room, member, "start", Date.now());
        broadcastRoom(room);
      } else if (input.type === "room.ready") {
        const member = room.members.get(session.playerId);
        if (room.prep?.step !== "pick" || room.game) actionError("지금은 준비할 수 없습니다.");
        member.ready = true;
        notePrep(room, member, "ready", Date.now());
        broadcastRoom(room);
      } else if (input.type === "room.control.mode") {
        const member = room.members.get(session.playerId);
        if (!member || member.isBot) actionError("본인 조작 모드만 바꿀 수 있습니다.");
        if (room.ranked && !member.autoAllowed && input.mode !== "manual") actionError("실버 티어부터 랭킹전에서 AUTO 모드를 쓸 수 없습니다.");
        const mode = input.mode === "manual" ? "manual" : input.mode === "beginner" ? "beginner" : null;
        if (!mode) actionError("조작 모드를 확인해 주세요.");
        member.controlMode = mode;
        const player = room.game && gamePlayer(room.game, member.id);
        if (player) {
          player.controlMode = mode;
          player.assistantStatus = mode === "beginner" ? "상황을 살피는 중" : "직접 조작 중";
          player.assistantPendingAction = null;
          player.assistantManualOverrideUntil = 0;
          player.assistantNextActionAt = Date.now() + (mode === "beginner" ? randomInt(5_000, 10_000) : 0);
        }
        broadcastRoom(room);
      } else if (input.type === "room.bot.add") {
        requireHost(socket, room);
        addBot(room);
      } else if (input.type === "room.kick") {
        requireHost(socket, room);
        if (room.game && !room.game.ended) actionError("게임 중에는 참가자를 강퇴할 수 없습니다.");
        const targetId = String(input.playerId || "");
        const member = room.members.get(targetId);
        if (!member) actionError("강퇴할 참가자를 찾을 수 없습니다.");
        if (targetId === room.hostId || targetId === session.playerId) actionError("방장은 강퇴할 수 없습니다.");
        room.bannedPlayerIds ||= new Set();
        room.bannedPlayerIds.add(targetId);
        if (!member.isBot) room.bannedPlayerIds.add(member.rankingKey || member.id);
        room.members.delete(targetId);
        room.mafiaCount = Math.min(maxMafiaCount(room.maxPlayers || MAX_PLAYERS), Math.max(1, room.mafiaCount || 1));
        addSystemChat(room, `${member.nickname}님이 방에서 강퇴되었습니다.`);
        appendAudit(session, "room.kick", room.id);
        const targetSocket = sockets.get(targetId);
        if (targetSocket) send(targetSocket, { type: "left", kicked: true, roomId: room.id });
        broadcastRoom(room);
      } else if (input.type === "room.settings") {
        requireHost(socket, room);
        if (room.game && !room.game.ended) actionError("게임이 시작된 뒤에는 설정을 바꿀 수 없습니다.");
        const maxPlayers = Math.min(MAX_PLAYERS, Math.max(3, Number(input.maxPlayers) || room.maxPlayers || MAX_PLAYERS));
        if (maxPlayers < room.members.size) actionError("방 정원은 현재 참가자 수보다 적게 설정할 수 없습니다.");
        const nextBans = Array.isArray(input.bannedJobs)
          ? new Set(input.bannedJobs.map((id) => String(id)).filter((id) => BANNABLE_JOB_IDS.has(id)))
          : new Set(room.bannedJobs || []);
        for (const member of room.members.values()) {
          if (nextBans.has(member.jobId)) member.jobId = "civilian";
        }
        room.maxPlayers = maxPlayers;
        room.bannedJobs = nextBans;
        if (typeof input.randomJobs === "boolean") room.randomJobs = input.randomJobs;
        room.durationMinutes = Math.min(60, Math.max(10, Number(input.durationMinutes) || 20));
        room.mafiaCount = Math.min(maxMafiaCount(maxPlayers), Math.max(1, Number(input.mafiaCount) || 1));
        broadcastRoom(room);
      } else if (input.type === "room.host.transfer") {
        requireHost(socket, room);
        const nextHost = room.members.get(input.playerId);
        if (!nextHost || nextHost.isBot) actionError("봇이 아닌 참가자에게만 방장을 넘길 수 있습니다.");
        room.hostId = nextHost.id;
        addSystemChat(room, `${nextHost.nickname}님이 방장이 되었습니다.`);
        appendAudit(session, "room.host_transfer", room.id);
        broadcastRoom(room);
      } else if (input.type === "room.disband") {
        requireHost(socket, room);
        disbandRoom(room, session);
      } else if (input.type === "game.start") {
        requireHost(socket, room);
        requireOpen(session);
        if (room.game && !room.game.ended) actionError("게임이 이미 진행 중입니다.");
        // 사람이 모자라면 봇을 넣어 한 판에 알맞은 인원으로 바로 시작한다.
        if (input.fill === true) while (room.members.size < Math.min(room.maxPlayers || MAX_PLAYERS, Math.max(START_PLAYERS, (room.mafiaCount || 1) * 5))) addBot(room);
        if (room.members.size < 3) actionError("게임을 시작하려면 참가자가 3명 이상 필요합니다. 봇도 추가할 수 있습니다.");
        newGame(room);
      } else if (input.type === "game.assistant.hold") {
        const player = room.game && !room.game.ended && gamePlayer(room.game, session.playerId);
        if (player?.alive && player.controlMode === "beginner" && assistantYield(player)) broadcastRoom(room);
      } else if (input.type === "game.assistant.action.failed") {
        const player = room.game && gamePlayer(room.game, session.playerId);
        const pending = player?.assistantPendingAction;
        if (pending && Number(input.id) === Number(pending.id)) {
          player.assistantPendingAction = null;
          player.assistantNextActionAt = Date.now() + 1_500;
          player.assistantStatus = "상황을 살피는 중";
          broadcastRoom(room);
        }
      } else if (input.type === "game.action") {
        const player = room.game && gamePlayer(room.game, session.playerId);
        const pending = player?.assistantPendingAction;
        const suppliedAssistantId = Number(input.assistantActionId || 0);
        const isAssistantAction = Boolean(suppliedAssistantId && pending
          && Number(pending.id) === suppliedAssistantId && assistantActionMatches(pending, input));
        if (suppliedAssistantId && !isAssistantAction) actionError("자동 조작 요청이 만료되었습니다. 다시 시도해 주세요.");
        handleGameAction(socket, room, input, { broadcast: false });
        if (player && isAssistantAction) {
          player.assistantPendingAction = null;
          player.assistantManualOverrideUntil = 0;
          player.assistantNextActionAt = Date.now() + randomInt(8_000, 13_000);
        } else if (player && player.controlMode === "beginner" && !["game.chat", "vote.chat"].includes(input.action)
          && (input.action !== "church.prayer.hold" || input.data?.byUser === true)) {
          assistantYield(player);
        }
        broadcastRoom(room);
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
        ws.lang = ["en", "ja"].includes(url.searchParams.get("lang")) ? url.searchParams.get("lang") : "ko";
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
        member.connected = true;
        member.disconnectedAt = 0;
        member.leavingAt = 0;
        member.rankingKey = socket.session.rankingKey || socket.session.playerId;
        const player = room.game && gamePlayer(room.game, playerId);
        if (player) player.rankingKey = member.rankingKey;
        const currentHost = room.members.get(room.hostId);
        if (currentHost && !currentHost.connected && Date.now() - Number(currentHost.disconnectedAt || 0) >= HOST_RECONNECT_MS) room.hostId = member.id;
        broadcastRoom(room);
      }
      // roomId가 비어 있으면 화면에 남은 방이 이미 사라진 것이다(서버 재시작 등).
      send(socket, { type: "ready", roomId: room?.id || null, closing, player: { id: playerId, rankingId: socket.session.rankingKey || playerId, nickname: socket.session.nickname, avatarUrl: socket.session.avatarUrl } });
      send(socket, { type: "rooms", rooms: publicRooms() });
      send(socket, { type: "ranking", ranking: rankingFor(socket.session) });
      sendRanks(socket);
      sendProgress(socket);
      loadProgress(socket);
      socket.isAlive = true;
      socket.on("pong", () => { socket.isAlive = true; });
      socket.on("message", (buffer) => {
        socket.isAlive = true;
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
        notifyVoiceLeft(current, playerId);
        appendAudit(socket.session, "session.leave", current?.id || null);
        if (!current) return;
        const member = current.members.get(playerId);
        if (member) {
          member.connected = false;
          member.disconnectedAt = Date.now();
        }
        broadcastRoom(current);
      });
      socket.on("error", () => {});
    });
  }

  // 신고가 쌓여 제한되면 켜 둔 마이크도 끈다.
  reports?.onLimit((key, text) => {
    for (const socket of sockets.values()) {
      if (reports.keyOf(socket.session) !== key) continue;
      const room = currentRoom(socket.session.playerId);
      if (room) clearVoiceMember(room, socket.session.playerId);
      send(socket, { type: "voice.off" });
      sendError(socket, text);
    }
  });

  // 곧 서버를 다시 켠다고 모두에게 알린다. 하던 게임은 두고, 새 게임과 아직 시작하지 않은 랭킹전은 막는다.
  function announceClosing() {
    if (closing) return;
    closing = true;
    for (const socket of sockets.values()) {
      if (matchQueue.has(socket.session.playerId)) send(socket, { type: "match", waiting: false });
      send(socket, { type: "closing" });
    }
    matchQueue.clear();
    const text = "업데이트가 있어 10분 안에 서버가 다시 켜집니다.";
    for (const room of [...rooms.values()]) {
      if (room.prep && !room.game) {
        rooms.delete(room.id);
        for (const member of roomPlayers(room)) if (sockets.has(member.id)) send(sockets.get(member.id), { type: "left", roomId: room.id });
        continue;
      }
      if (room.game && !room.game.ended) room.game.messages.push({ id: makeId("msg"), system: true, text, at: Date.now() });
      else addSystemChat(room, text);
      broadcastRoom(room);
    }
    broadcastRooms();
  }
  // 새 버전이 올라가는 순간에는 모두의 연결이 잠깐 끊기므로, 접속 여부가 아니라 방에 사람이 남아 있는지로 본다.
  function isPlaying() { return [...rooms.values()].some((room) => room.game && !room.game.ended && roomPlayers(room).some((member) => !member.isBot)); }
  function isEmpty() { return !rooms.size && !wss.clients.size; }

  return { handleHttp, attach, signOut, announceClosing, isPlaying, isEmpty, onlineCount: () => wss.clients.size };
}

module.exports = { createOnlineMultiplayer, STORY_STAGES };
