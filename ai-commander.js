"use strict";

// 마스터 티어의 AI. 한 판에 하나만 만들어지고, 그 판의 모든 봇에게 1초마다 명령을 내린다.
//  - 신경망: 그 봇이 볼 수 있는 기록을 모아 누가 마피아일지 확률을 낸다.
//  - 성향값: 언제 투표하고, 언제 피하고, 누구를 노릴지 정하는 값이다. 판마다 조금씩 바꿔 보고 결과가 좋은 쪽으로 옮긴다.
//  - 준비 시간: 직업 금지, 직업 고르기, 시작 위치, 준비 완료까지 정한다. 그 판의 사람과 봇이 고른 것과 결과를 보고 배운다.
//  - 기록: 무엇을 골랐을 때 성적이 어땠는지, 이긴 쪽이 언제 무엇을 했는지 쌓아 둔 것. 바로 아래 티어의 봇은 배우지 않고 이것만 보고 움직인다.
// 봇이 모르는 것(다른 사람의 직업, 누가 마피아인지)은 판단에 쓰지 않는다. 봇끼리는 채팅에 적은 기록으로만 정보를 나눈다.
const fs = require("node:fs/promises");
const path = require("node:path");
const BotBrain = require("./bot-brain.js");

const { distance } = BotBrain;
const FEATURES = 12;
const HIDDEN = 12;
const NET_SIZE = FEATURES * HIDDEN + HIDDEN + HIDDEN;
// 사람이 지도에서 핀을 보는 만큼만 본다. 잠깐 뒤에 알아채고, 대강의 자리를 알고, 한동안은 다시 알리지 않는다.
// 이 제한이 없으면 위치 기록과 핀을 초 단위로 맞춰 2~3분 만에 마피아를 찾아내 게임이 되지 않는다.
const PIN_BLUR = 1_500;
const LOOK_MS = 90_000;
const NOTICE_MS = 8_000;
const REACT_MS = 3_000;
const TALK_GAP_MS = 18_000;
// 사람은 채팅과 제보를 다 읽지 못하고, 열두 명의 기록을 하나하나 맞춰 보지 못하고, 금방 잊고, 누르는 데 시간이 걸린다.
const HUMAN = Object.freeze({
  thinkMs: 25_000, // 생각을 다시 하는 간격
  missedPins: 62, missedPosts: 31, misreadRecords: 55, // 못 보고 지나치는 비율(%)
  kept: 4, memoryMs: 240_000, // 기억하는 핀과 제보의 수, 기억하는 시간
  handMs: 6_000, // 다음 행동까지 걸리는 시간
});
const ROOM_TALK_GAP_MS = 2_000;
const BUS_SPEED = 62;
const ACKS = Object.freeze({ 2: "확인", 3: "수신함", 4: "확인완료", 5: "기록 확인", 6: "기록 확인함", 7: "제보 기록 봄", 8: "제보 기록 확인", 9: "제보 기록 확인함", 10: "제보 기록 확인완료" });

// [이름, 기본값, 한 번에 바꿔 보는 폭, 최소, 최대]
const GENES = Object.freeze({
  citizen: [
    ["vote", .62, .1, .5, .97], ["lastVote", .8, .08, .3, .99], ["approve", .3, .08, .05, .9], ["ballot", .3, .08, .05, .9], ["voteFrom", 260, 25, 240, 600],
    ["flee", 300, 60, 0, 500], ["run", 900, 200, 300, 2600], ["garage", .4, .4, -4, 4], ["restaurant", .2, .4, -4, 4], ["church", .8, .4, -4, 4],
    ["group", .4, .4, -4, 4], ["scene", .2, .4, -4, 4], ["roam", .4, .4, -4, 4], ["rest", 15, 5, 1, 90], ["near", 260, 50, 30, 480], ["trust", 1, .2, 0, 3],
  ],
  mafia: [
    ["pace", 70, 15, 20, 260], ["first", 80, 15, 30, 300], ["watch", 1.8, .4, 0, 8], ["travel", 1, .25, 0, 5], ["record", 1, .3, 0, 5], ["threat", .8, .25, 0, 5],
    ["jump", -.5, .4, -4, 6], ["wait", 80, 20, 0, 300], ["bar", -1.5, .5, -8, 4], ["still", 1.2, .3, 0, 5], ["path", 1, .3, 0, 5], ["away", 1400, 250, 200, 3500], ["calm", .5, .1, .1, 1], ["calmPace", 40, 15, 0, 240],
    ["blame", .35, .08, .05, .95], ["fake", .5, .12, 0, 1], ["power", 420, 60, 60, 1500], ["approve", .5, .1, 0, 1],
  ],
});

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
function gaussian() { return Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()); }

/* ---------- 신경망 ---------- */

// 사람마다 기록에서 뽑은 숫자 12개를 넣으면 의심 점수가 나온다.
function forward(net, input, hidden = new Float64Array(HIDDEN)) {
  let score = 0;
  for (let unit = 0; unit < HIDDEN; unit += 1) {
    let sum = net[FEATURES * HIDDEN + unit];
    for (let index = 0; index < FEATURES; index += 1) sum += net[unit * FEATURES + index] * input[index];
    hidden[unit] = Math.tanh(sum);
    score += net[FEATURES * HIDDEN + HIDDEN + unit] * hidden[unit];
  }
  return score;
}
function softmax(scores) {
  const top = Math.max(...scores);
  const raised = scores.map((score) => Math.exp(score - top));
  const total = raised.reduce((sum, value) => sum + value, 0);
  return raised.map((value) => value / total);
}
// 판이 끝나 마피아가 밝혀지면, 그때의 기록으로 정답 확률이 올라가게 고친다. sample: { rows: [입력…], answer: 몇 번째가 마피아인지 }
function gradient(net, sample, into) {
  const hidden = sample.rows.map(() => new Float64Array(HIDDEN));
  const chance = softmax(sample.rows.map((row, index) => forward(net, row, hidden[index])));
  sample.rows.forEach((row, index) => {
    const error = chance[index] - (index === sample.answer ? 1 : 0);
    for (let unit = 0; unit < HIDDEN; unit += 1) {
      const out = FEATURES * HIDDEN + HIDDEN + unit;
      const back = error * net[out] * (1 - hidden[index][unit] ** 2);
      into[out] += error * hidden[index][unit];
      into[FEATURES * HIDDEN + unit] += back;
      for (let feature = 0; feature < FEATURES; feature += 1) into[unit * FEATURES + feature] += back * row[feature];
    }
  });
  return -Math.log(Math.max(1e-9, chance[sample.answer]));
}
function teach(net, samples, rate) {
  const slope = new Float64Array(NET_SIZE);
  let loss = 0;
  for (const sample of samples) loss += gradient(net, sample, slope);
  const scale = rate / Math.max(1, samples.length);
  for (let index = 0; index < NET_SIZE; index += 1) net[index] = clamp(net[index] - clamp(slope[index] * scale, -.05, .05), -8, 8);
  return loss / Math.max(1, samples.length);
}
function freshNet() { return Array.from({ length: NET_SIZE }, () => gaussian() * .25); }
function freshModel() {
  return { base: "new", games: 0, prep: freshPrep(), records: freshRecords(), net: freshNet(), genes: { citizen: GENES.citizen.map(() => 0), mafia: GENES.mafia.map(() => 0) }, average: { citizen: .5, mafia: .5 } };
}
function geneValues(role, genes) {
  return Object.fromEntries(GENES[role].map(([name, base, step, low, high], index) => [name, clamp(base + step * genes[index], low, high)]));
}
function isModel(model) {
  const numbers = (list, length) => Array.isArray(list) && list.length === length && list.every(Number.isFinite);
  return Boolean(model && numbers(model.net, NET_SIZE) && numbers(model.genes?.citizen, GENES.citizen.length) && numbers(model.genes?.mafia, GENES.mafia.length));
}

/* ---------- 게임 전 준비 ---------- */

const PLACE_IDS = Object.freeze(["garage", "restaurant", "church", "power", "water"]);
const START_FEATURES = PLACE_IDS.length + 1;
const MAP_METERS = 6_000;
const ZONE_METERS = 1_000;
// 고르는 데 걸리는 시간(초): [사람 기록이 없을 때, 가장 짧게, 가장 길게]. 모두 더해도 제한 시간을 넘지 않는다.
const PREP_SECONDS = Object.freeze({ ban: [4, 1.5, 8], job: [8, 2, 16], start: [7, 2, 12], ready: [2.5, .8, 6] });
const FACILITY_DEEDS = Object.freeze({ garage: "tire", restaurant: "soup", church: "pray" });
const RECORD_LIMIT = 600;
const GRADE_AVERAGE = Object.freeze({ citizen: .85, mafia: .2 });

function freshPrep() { return { ban: {}, job: {}, start: new Array(START_FEATURES).fill(0), average: { ...GRADE_AVERAGE } }; }
// 기록은 모두 [번 수, 합]이다. 누구의 것인지는 남기지 않는다.
function freshRecords() {
  const none = (names) => Object.fromEntries(names.map((name) => [name, [0, 0]]));
  return { games: 0, ban: {}, job: {}, zone: {}, seconds: none(Object.keys(PREP_SECONDS)), play: none(["kill", "gap", "propose", ...PLACE_IDS.slice(0, 3)]) };
}
// 준비 시간을 배우기 전에 저장된 모델에는 이 부분이 없다. 그럴 때는 함께 나온 모델의 것을 쓴다.
function withPrep(model, from) {
  const pair = (value) => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && value[0] >= 0;
  const all = (table, check) => Boolean(table && typeof table === "object" && !Array.isArray(table) && Object.values(table).every(check));
  const { prep, records } = model, blank = freshRecords();
  const goodPrep = all(prep?.ban, Number.isFinite) && all(prep.job, Number.isFinite) && Array.isArray(prep.start) && prep.start.length === START_FEATURES && prep.start.every(Number.isFinite)
    && ["citizen", "mafia"].every((role) => Number.isFinite(prep.average?.[role]));
  const goodRecords = Number.isFinite(records?.games) && ["ban", "job", "zone", "seconds", "play"].every((name) => all(records[name], pair))
    && ["seconds", "play"].every((name) => Object.keys(blank[name]).every((key) => records[name][key]));
  return { ...model, prep: goodPrep ? prep : structuredClone(from?.prep || freshPrep()), records: goodRecords ? records : structuredClone(from?.records || blank) };
}
function startRow(point, places) {
  const gap = (place) => place ? distance(point, place) / 2_000 - 1 : 0;
  return [...PLACE_IDS.map((id) => gap(places[id])), gap({ x: MAP_METERS / 2, y: MAP_METERS / 2 })];
}
const startScore = (weights, row) => weights.reduce((sum, weight, index) => sum + weight * row[index], 0);
const anyPoint = () => ({ x: Math.floor(Math.random() * MAP_METERS), y: Math.floor(Math.random() * MAP_METERS) });
const anyPoints = (count) => Array.from({ length: count }, anyPoint);
const zoneOf = (point) => `${Math.min(5, Math.floor(point.x / ZONE_METERS))},${Math.min(5, Math.floor(point.y / ZONE_METERS))}`;
const ZONES = Object.freeze(Array.from({ length: 36 }, (_, index) => `${index % 6},${Math.floor(index / 6)}`));
function draw(options, scores) {
  const chance = softmax(scores);
  let dice = Math.random();
  return options.find((_, index) => (dice -= chance[index]) < 0) ?? options[0];
}
// 사람이 걸린 시간의 평균에 맞춰 뜸을 들인다.
function prepWait(records, kind) {
  const [usual, least, most] = PREP_SECONDS[kind], [count, sum] = records.seconds[kind];
  return clamp((count >= 5 ? sum / count : usual) * (.55 + Math.random() * .9), least, most) * 1000;
}
// 마스터: 배운 값대로 고른다. 봇을 모두 지휘하므로 이미 맡긴 직업은 덜 고른다. 무엇이 금지되었는지는 모두에게 보이는 것만 안다.
function createPlanner({ prep, records }) {
  const given = new Map();
  return {
    learns: true,
    choose(kind, options) {
      const choice = draw(options, options.map((option) => (prep[kind][option] || 0) - (kind === "job" ? given.get(option) || 0 : 0)));
      if (kind === "job") given.set(choice, (given.get(choice) || 0) + 1);
      return choice;
    },
    start(places) { const points = anyPoints(40); return draw(points, points.map((point) => startScore(prep.start, startRow(point, places)))); },
    wait: (kind) => prepWait(records, kind),
  };
}
// 바로 아래 티어: 마스터 판의 기록에서 성적이 좋았던 것을 고른다. 스스로 배우거나 새로 시도하지 않는다.
const RECORD_TRUST = 30, RECORD_LEAST = 5, RECORD_SHARP = 200;
function createRecall({ records }) {
  const rate = (row) => row ? row[1] / (row[0] + RECORD_TRUST) : 0;
  const pick = (table, options) => draw(options, options.map((option) => rate(table[option]) * RECORD_SHARP));
  const mean = (name) => { const [count, sum] = records.play[name]; return count >= RECORD_LEAST ? sum / count : 0; };
  return {
    learns: false,
    choose: (kind, options) => pick(records[kind], options),
    // 지도를 1km 칸 36개로 나눈 기록에서 칸을 고르고, 그 안의 아무 데나 선다.
    start() { const [x, y] = pick(records.zone, ZONES).split(","); return { x: (Number(x) + Math.random()) * ZONE_METERS | 0, y: (Number(y) + Math.random()) * ZONE_METERS | 0 }; },
    wait: (kind) => prepWait(records, kind),
    // 이긴 쪽이 첫 암살, 다음 암살, 첫 투표 제안까지 걸린 시간(초)과 시설을 쓴 비율
    play: { kill: mean("kill"), gap: mean("gap"), propose: mean("propose"), facilities: Object.fromEntries(PLACE_IDS.slice(0, 3).map((id) => [id, mean(id)])) },
  };
}
// 판이 끝나면 준비 시간의 선택마다 결과를 붙인다. game.prepLog에는 사람과 봇이 고른 것이 모두 들어 있다.
function prepLesson(game) {
  if (!game.prepLog?.length) return null;
  const citizens = game.players.filter((player) => player.role === "citizen");
  const alive = citizens.filter((player) => player.alive).length / Math.max(1, citizens.length);
  const players = new Map(game.players.map((player) => [player.id, {
    role: player.role, jobId: player.jobId, grade: (game.outcome === player.role ? .7 : 0) + .3 * (player.role === "citizen" ? Number(player.alive) : 1 - alive),
  }]));
  const lesson = { choices: [], jobs: [], zones: [], seconds: [], play: [], grades: { citizen: [], mafia: [] } };
  for (const { role, grade } of players.values()) lesson.grades[role].push(grade);
  for (const item of game.prepLog) {
    const player = players.get(item.id);
    if (!player) continue;
    const { role, grade } = player;
    if (item.human && item.seconds >= 0 && item.seconds <= 40) lesson.seconds.push([item.kind, item.seconds]);
    if (item.kind === "job") lesson.jobs.push([player.jobId, role, grade]);
    if (item.kind === "start") lesson.zones.push([zoneOf(item.point), role, grade]);
    if (!item.chosen || item.kind === "ready") continue;
    if (item.kind === "start") lesson.choices.push({ kind: "start", role, grade, rows: [item.point, ...anyPoints(12)].map((point) => startRow(point, item.places)) });
    else lesson.choices.push({ kind: item.kind, role, grade, choice: item.choice, options: item.options });
  }
  const from = Number(game.liveStartedAt || game.startedAt), after = (at) => (at - from) / 1000;
  for (const player of game.players) {
    if (player.role !== game.outcome) continue;
    const deeds = game.deeds?.get(player.id) || {};
    if (player.role === "mafia") {
      if (deeds.kill) lesson.play.push(["kill", after(deeds.kill.first)]);
      if (deeds.kill?.count > 1) lesson.play.push(["gap", (deeds.kill.last - deeds.kill.first) / 1000 / (deeds.kill.count - 1)]);
    } else {
      if (deeds.propose) lesson.play.push(["propose", after(deeds.propose.first)]);
      for (const [id, deed] of Object.entries(FACILITY_DEEDS)) lesson.play.push([id, deeds[deed] ? 1 : 0]);
    }
  }
  return lesson;
}
function note(table, key, value, limit) {
  const row = table[key] ||= [0, 0];
  // 오래된 기록은 조금씩 잊는다.
  if (row[0] >= limit) { row[0] /= 2; row[1] /= 2; }
  row[0] += 1;
  row[1] += value;
}
function learnPrep(model, lesson, rate, limit = RECORD_LIMIT) {
  const { prep, records } = model;
  const gain = ({ role, grade }) => grade - prep.average[role];
  const steps = lesson.choices.map((item) => ({ item, gain: gain(item) }));
  for (const { item, gain: better } of steps) {
    if (item.kind === "start") {
      const chance = softmax(item.rows.map((row) => startScore(prep.start, row)));
      prep.start = prep.start.map((weight, index) => clamp(weight + rate * better * (item.rows[0][index] - item.rows.reduce((sum, row, place) => sum + chance[place] * row[index], 0)), -3, 3));
      continue;
    }
    const table = prep[item.kind], chance = softmax(item.options.map((option) => table[option] || 0));
    item.options.forEach((option, index) => { table[option] = clamp((table[option] || 0) + rate * better * (Number(option === item.choice) - chance[index]), -3, 3); });
  }
  records.games += 1;
  for (const { item, gain: better } of steps) if (item.kind === "ban") note(records.ban, item.choice, better, limit);
  for (const [name, list] of [["job", lesson.jobs], ["zone", lesson.zones]]) for (const [key, role, grade] of list) note(records[name], key, gain({ role, grade }), limit);
  for (const [kind, seconds] of lesson.seconds) note(records.seconds, kind, seconds, limit);
  for (const [name, value] of lesson.play) note(records.play, name, value, limit);
  for (const [role, grades] of Object.entries(lesson.grades)) if (grades.length) prep.average[role] = prep.average[role] * .98 + .02 * grades.reduce((sum, grade) => sum + grade, 0) / grades.length;
}

/* ---------- 기록 살피기 ---------- */

// 사건이 난 때와 곳에 그 사람이 있었을 법한지. 0보다 크면 의심스럽고 작으면 알리바이가 된다.
function likelihood(gapMs, gapMeters) {
  const spread = 130 + 24 * gapMs / 1000;
  return clamp(2 * Math.log(2_400 / spread) - (gapMeters / spread) ** 2 / 2, -3, 3.5);
}

function createCommander(world, model, { study = 0 } = {}) {
  // 이번 판에만 조금 다르게 해 본다.
  const tried = Object.fromEntries(Object.keys(GENES).map((role) => [role, GENES[role].map(() => study * gaussian())]));
  const genes = Object.fromEntries(Object.keys(GENES).map((role) => [role, geneValues(role, model.genes[role].map((value, index) => value + tried[role][index]))]));
  const net = model.net;
  const pins = []; // 채팅에 올라온 핀
  const claims = new Map(); // 봇이 채팅에 적은 의심: 말한 사람 → Map(지목한 사람 → 확률)
  const accused = new Map(); // 사람이 채팅에서 의심한 횟수
  const heard = new Set();
  const minds = new Map();
  const samples = [];
  let lastTalkAt = 0, ackAt = 0;

  const mindOf = (bot) => {
    if (!minds.has(bot.id)) minds.set(bot.id, { pins: [], records: new Map(), beliefs: [], thoughtAt: 0, talkAt: 0, seenAt: 0, goal: null, sent: new Map(), sampleAt: 0 });
    return minds.get(bot.id);
  };

  // 시민은 정전 중에 먼 곳의 기록을 볼 수 없다. 마지막으로 본 기록을 기억해 두고 쓴다.
  function recordsFor(game, bot, mind, now) {
    if (bot.role === "mafia" || Number(game.powerActiveUntil || 0) <= now) {
      for (const player of game.players) mind.records.set(player.id, player.positionHistory || []);
      mind.dark = false;
    } else if (!mind.dark) {
      mind.dark = true;
      for (const [id, list] of mind.records) mind.records.set(id, [...list]);
    }
    return mind.records;
  }
  function nearRecord(list, at) {
    let best = null;
    for (const record of list) {
      const gap = Math.abs(record.at - at);
      if (gap <= 100_000 && (!best || gap < best.gap)) best = { gap, position: record.position };
    }
    return best;
  }
  function evidenceFor(game, bot, now, { known = [], open = false } = {}) {
    const mind = mindOf(bot);
    const records = recordsFor(game, bot, mind, now);
    // 같은 것은 다시 보아도 똑같이 놓친다. 마피아가 남의 눈에 어떻게 보이는지 살필 때(open)는 놓치는 것 없이 센다.
    const missed = (key, percent) => !open && BotBrain.hash(`${bot.id}:${key}`) % 100 < percent;
    const incidents = BotBrain.incidentsOf(game, now).filter((incident) => !missed(incident.id, HUMAN.missedPosts)).slice(-HUMAN.kept);
    const seen = [...(open ? [] : mind.pins), ...pins.filter((pin) => open || (pin.byId !== bot.id && !missed(pin.at + pin.byId, HUMAN.missedPins)))]
      .filter((pin) => now - pin.at <= HUMAN.memoryMs).sort((first, second) => first.at - second.at).slice(-HUMAN.kept);
    const suspects = game.players.filter((player) => player.alive && (open || player.id !== bot.id));
    const rows = suspects.map((suspect) => {
      const list = records.get(suspect.id) || [];
      const row = new Array(FEATURES).fill(0);
      let best = 0, worst = 0;
      for (const pin of seen) {
        if (pin.byId === suspect.id) continue;
        const record = nearRecord(list, pin.at);
        if (!record || missed(`${pin.at}${suspect.id}`, HUMAN.misreadRecords)) continue;
        const value = likelihood(record.gap, distance(record.position, pin)) * (pin.byId && pin.byId !== bot.id ? genes.citizen.trust : 1);
        row[record.gap <= 8_000 ? 0 : record.gap <= 40_000 ? 1 : 2] += value;
        if (record.gap <= 20_000) { best = Math.max(best, value); worst = Math.min(worst, value); }
      }
      for (const incident of incidents) {
        const record = nearRecord(list, incident.at);
        if (!record || missed(`${incident.id}${suspect.id}`, HUMAN.misreadRecords)) continue;
        const value = likelihood(record.gap, distance(record.position, incident));
        if (incident.kind === "witness") row[record.gap <= 25_000 ? 3 : 4] += value;
        else row[5] += value;
        if (value > 1) row[6] += 1;
      }
      for (let index = 1; index < list.length; index += 1) {
        const from = list[index - 1], to = list[index];
        if ((game.forcedMoves || []).some((at) => at >= from.at && at <= to.at)) continue;
        if (distance(from.position, to.position) > Math.max(1, (to.at - from.at) / 1000) * BUS_SPEED * 1.15 + 60) row[7] += 1;
      }
      // 남이 적은 확률을 모아 계산하는 것은 사람이 할 수 없으므로, 시민 봇은 자기가 본 것으로만 생각한다.
      let told = 0, voices = 0;
      if (open) for (const [byId, saidBy] of claims) if (byId !== bot.id && byId !== suspect.id && saidBy.has(suspect.id)) { told += saidBy.get(suspect.id); voices += 1; }
      row[8] = voices ? told / voices : 0;
      row[9] = Math.min(3, accused.get(suspect.id) || 0);
      row[10] = best;
      row[11] = worst;
      for (const index of [0, 1, 2, 3, 4, 5]) row[index] = clamp(row[index], -12, 12) / 4;
      row[6] /= 2; row[7] = Math.min(3, row[7]); row[10] /= 3; row[11] /= 3;
      return row;
    });
    const sure = suspects.findIndex((suspect) => known.includes(suspect.id) || bot.brain?.known?.has(suspect.id));
    // 신경망은 한 명을 고르는 비율을 낸다. 마피아 수만큼 늘리면 그 사람이 마피아일 확률이 된다.
    // 제보에 적힌 이름은 배운 점수에 그대로 더한다.
    const named = new Map(BotBrain.tipWeights(game, suspects).map((item) => [item.player.id, item.value]));
    const share = suspects.length ? softmax(rows.map((row, index) => index === sure ? -1e9 : forward(net, row) + (named.get(suspects[index].id) || 0))) : [];
    const found = game.players.filter((player) => !player.alive && game.revealedMafiaIds.has(player.id)).length;
    const count = Math.max(0, game.mafiaIds.length - found - (sure >= 0 ? 1 : 0));
    const chance = share.map((value, index) => index === sure ? 1 : Math.min(1, value * count));
    return { suspects, rows, beliefs: suspects.map((player, index) => ({ player, chance: chance[index] })).sort((first, second) => second.chance - first.chance) };
  }
  function think(game, bot, now) {
    const mind = mindOf(bot);
    if (now - mind.thoughtAt < HUMAN.thinkMs && mind.beliefs.every((belief) => belief.player.alive)) return mind.beliefs;
    mind.thoughtAt = now;
    // 마피아 봇은 자기가 다른 사람 눈에 얼마나 의심스러워 보이는지를 살핀다.
    const result = evidenceFor(game, bot, now, { open: bot.role === "mafia" });
    mind.beliefs = result.beliefs;
    if (bot.role === "citizen" && now - mind.sampleAt >= 40_000 && samples.length < 240 && (pins.length || mind.pins.length || BotBrain.incidentsOf(game, now).length)) {
      mind.sampleAt = now;
      samples.push({ ids: result.suspects.map((player) => player.id), rows: result.rows });
    }
    return mind.beliefs;
  }
  const chanceOf = (beliefs, id) => beliefs.find((belief) => belief.player.id === id)?.chance || 0;

  /* ---------- 채팅 규약 ---------- */

  // 핀|x,y|몇 초 전  의심|이름 확률|이름 확률  투표|이름 확률  위치|x,y|할 일
  function say(room, bot, text, now, { urgent = false, inVote = false } = {}) {
    const mind = mindOf(bot);
    if (!urgent && (now - mind.talkAt < TALK_GAP_MS || now - lastTalkAt < ROOM_TALK_GAP_MS)) return false;
    mind.talkAt = lastTalkAt = now;
    world.speak(room.game, bot, text, now, inVote);
    return true;
  }
  const percent = (value) => Math.round(value * 100);
  function hear(game, now) {
    const lines = [...game.messages.slice(-40), ...(game.voteChat || []).slice(-20)];
    for (const message of lines) {
      if (!message.id || heard.has(message.id)) continue;
      heard.add(message.id);
      const sender = message.controllerId && game.players.find((player) => player.id === message.controllerId);
      if (!sender) continue;
      // 화면에 보이는 이름으로 듣는다. 사칭한 말은 그 사람의 말로 안다.
      const byId = message.displayPersonaId || message.authorId || sender.id;
      const text = String(message.text || "");
      const pin = /^핀\|(\d+),(\d+)\|(\d+)초/.exec(text);
      if (pin) { pins.push({ x: Number(pin[1]), y: Number(pin[2]), at: Number(message.at) - Number(pin[3]) * 1000, byId }); if (pins.length > 80) pins.shift(); continue; }
      if (/^(의심|투표)\|/.test(text)) {
        const list = new Map();
        for (const part of text.split("|").slice(1)) {
          const found = /^(.+) (\d+)%$/.exec(part);
          const target = found && game.players.find((player) => player.nickname === found[1]);
          if (target && !list.size) list.set(target.id, .5);
        }
        if (list.size) claims.set(byId, list);
        continue;
      }
      if (sender.isBot) continue;
      const intent = BotBrain.understand(text);
      const named = BotBrain.mentionedPlayers(text, game.players.filter((player) => player.id !== sender.id));
      if (["accuse", "voteCall"].includes(intent)) for (const player of named) accused.set(player.id, (accused.get(player.id) || 0) + 1);
      if (["askSuspect", "askWhy", "askWhere", "askDoing"].includes(intent) || named.some((player) => player.isBot)) {
        const bot = named.find((player) => player.isBot && player.alive) || game.players.find((player) => player.isBot && player.alive);
        if (bot) mindOf(bot).answer = /Where|Doing/.test(intent) ? "where" : "suspect";
      }
    }
  }
  function report(room, bot, beliefs, now) {
    const mind = mindOf(bot);
    const place = `${Math.round(bot.position.x)},${Math.round(bot.position.y)}`;
    if (mind.answer) {
      const text = mind.answer === "where" ? `위치|${place}|${mind.goal?.label || "대기"}` : beliefs.length ? `의심|${beliefs.slice(0, 3).map((belief) => `${belief.player.nickname} ${percent(belief.chance)}%`).join("|")}` : "";
      if (text && say(room, bot, text, now)) mind.answer = "";
      return;
    }
    if (bot.role === "citizen") {
      const pin = mind.pins.find((item) => !item.told && now - item.at >= REACT_MS);
      if (pin) { if (say(room, bot, `핀|${pin.x},${pin.y}|${Math.round((now - pin.at) / 1000)}초`, now)) pin.told = true; return; }
      // 암살한 사람은 글자 수가 정해진 말을 해야 한다. 시민도 가끔 같은 말을 해서 그것만으로는 티가 나지 않는다.
      if (now >= ackAt) { ackAt = now + 25_000 + Math.random() * 50_000; say(room, bot, ACKS[2 + Math.floor(Math.random() * 9)], now); return; }
      const top = beliefs[0];
      if (!top || top.chance < .3 || Math.abs(top.chance - (mind.sent.get(top.player.id) || 0)) < .15) return;
      // 이미 채팅에 나온 것과 같은 생각이면 되풀이하지 않는다.
      const told = [...claims.values()].map((list) => list.get(top.player.id) || 0);
      if (told.length >= 3 && told.filter((chance) => Math.abs(chance - top.chance) < .15).length >= 3) return;
      if (say(room, bot, `의심|${beliefs.slice(0, 3).filter((belief) => belief.chance >= .05).map((belief) => `${belief.player.nickname} ${percent(belief.chance)}%`).join("|")}`, now)) mind.sent = new Map([[top.player.id, top.chance]]);
      return;
    }
    // 마피아 봇도 같은 규약으로 말한다. 다른 핀이 올라온 뒤에, 가까이 있는 시민 곁에서 본 것처럼 가짜 핀을 올린다.
    if (now < Number(mind.fakeAt || 0) || !pins.some((pin) => pin.byId !== bot.id && now - pin.at < 120_000)) return;
    mind.fakeAt = now + 50_000 + Math.random() * 90_000;
    if (Math.random() > genes.mafia.fake) return;
    const target = beliefs.map((belief) => belief.player).filter((player) => player.role === "citizen" && !world.isHidden(player, now) && distance(player.position, bot.position) < 1_500)[0];
    if (!target) return;
    const angle = Math.random() * Math.PI * 2, gap = Math.random() * PIN_BLUR;
    const spot = world.clampToWorld({ x: target.position.x + Math.cos(angle) * gap, y: target.position.y + Math.sin(angle) * gap });
    say(room, bot, `핀|${Math.round(spot.x)},${Math.round(spot.y)}|${3 + Math.floor(Math.random() * 6)}초`, now);
  }
  const startOf = (room) => Number(room.game.liveStartedAt || room.game.startedAt);

  /* ---------- 투표 ---------- */

  // 한 명만 더 암살당하면 지는 때에는 확률이 낮아도 가장 의심스러운 사람을 고른다. 마피아 수만큼 위에서부터 센다.
  function standsOut(game, beliefs, id) {
    const found = game.players.filter((player) => !player.alive && game.revealedMafiaIds.has(player.id)).length;
    return beliefs.slice(0, Math.max(1, game.mafiaIds.length - found)).some((belief) => belief.player.id === id);
  }
  function voteOrders(room, now) {
    const game = room.game, vote = game.voteState, desperate = world.isLastStand(game);
    let changed = false;
    if (vote.status === "proposal") {
      const accusedId = vote.draft?.accusedId || vote.draft?.nominees?.[0], openedAt = vote.proposalEndsAt - world.PROPOSAL_MS;
      for (const bot of game.players) {
        if (!bot.isBot || !bot.alive || vote.approvals.has(bot.id) || bot.id === accusedId || !bot.botNextApprovalAt || now < openedAt + 2_500 + BotBrain.hash(bot.id) % 5_500) continue;
        // 시민 봇은 제안이 열려 있는 동안 새 기록이 나오면 마음을 바꾼다. 마피아 봇은 한 번만 정한다.
        if (bot.role === "mafia") bot.botNextApprovalAt = 0;
        const yes = bot.role === "mafia" ? gamePlayerOf(game, accusedId)?.role === "citizen" && Math.random() < genes.mafia.approve : desperate ? standsOut(game, think(game, bot, now), accusedId) : chanceOf(think(game, bot, now), accusedId) >= genes.citizen.approve;
        if (!yes) continue;
        vote.approvals.add(bot.id);
        changed = true;
        if (vote.approvals.size >= world.voteQuorum(game)) { world.beginVote(room); return true; }
      }
    } else if (vote.status === "active") {
      const counts = world.voteTally(vote);
      for (const bot of game.players) {
        if (!bot.isBot || !bot.alive || !bot.botNextBallotAt || vote.ballots.has(bot.id) || !vote.eligibleVoterIds.includes(bot.id)) continue;
        // 마피아 봇은 표가 어디로 가는지 보고 나중에 던진다.
        if (now < vote.startedAt + (bot.role === "mafia" ? 26_000 : 6_000 + BotBrain.hash(`${bot.id}${vote.startedAt}`) % 14_000)) continue;
        bot.botNextBallotAt = 0;
        const everyone = think(game, bot, now), beliefs = everyone.filter((belief) => vote.draft.nominees.includes(belief.player.id));
        const best = bot.role === "mafia"
          ? beliefs.filter((belief) => belief.player.role === "citizen").map((belief) => ({ ...belief, chance: (counts.get(belief.player.id) || 0) * 2 + belief.chance + .5 })).sort((first, second) => second.chance - first.chance)[0]
          : beliefs[0];
        const choice = best && (desperate && bot.role === "citizen" ? standsOut(game, everyone, best.player.id) : best.chance >= (bot.role === "mafia" ? 0 : genes.citizen.ballot)) ? best.player.id : world.SKIP_BALLOT;
        vote.ballots.set(bot.id, { choices: Array(bot.jobId === "politician" ? 2 : 1).fill(choice), done: true });
        changed = true;
        world.resolveVote(room);
        if (game.ended || game.voteState.status !== "active") return true;
      }
    }
    return changed;
  }
  function propose(room, bot, beliefs, now) {
    const game = room.game, vote = game.voteState;
    if (vote.status !== "idle" || vote.attemptsUsed >= vote.maxAttempts || now - startOf(room) < genes.citizen.voteFrom * 1000 || now < Math.max(Number(mindOf(bot).proposeAt || 0), Number(bot.proposeReadyAt || 0))
      || now - Number(vote.lastStartedAt || 0) < 60_000) return false;
    const last = vote.attemptsUsed === vote.maxAttempts - 1;
    const target = bot.role === "mafia" ? beliefs.find((belief) => belief.player.role === "citizen") : beliefs[0];
    const needed = bot.role === "mafia" ? genes.mafia.blame : last ? genes.citizen.lastVote : genes.citizen.vote;
    if (!target || (target.chance < needed && !(bot.role === "citizen" && world.isLastStand(game)))) return false;
    mindOf(bot).proposeAt = now + 120_000;
    world.openVoteProposal(game, bot, target.player, `의심 ${percent(target.chance)}%`, true, now);
    say(room, bot, `투표|${target.player.nickname} ${percent(target.chance)}%`, now, { urgent: true });
    return true;
  }

  /* ---------- 시민 봇 ---------- */

  function citizenOrders(room, bot, now) {
    const game = room.game, mind = mindOf(bot), want = genes.citizen;
    // 250m 안의 이름 없는 빨간 핀을 본다.
    const hunter = world.nearestMafiaPosition(game, bot);
    if (!hunter) mind.alarmAt = 0;
    else mind.alarmAt ||= now + NOTICE_MS;
    if (hunter && now >= mind.alarmAt && now - mind.seenAt >= LOOK_MS) {
      mind.seenAt = now;
      const angle = Math.random() * Math.PI * 2, blur = Math.random() * PIN_BLUR;
      const spot = world.clampToWorld({ x: hunter.x + Math.cos(angle) * blur, y: hunter.y + Math.sin(angle) * blur });
      mind.pins.push({ x: Math.round(spot.x), y: Math.round(spot.y), at: now });
      if (mind.pins.length > 40) mind.pins.shift();
    }
    const beliefs = think(game, bot, now);
    report(room, bot, beliefs, now);
    if (propose(room, bot, beliefs, now)) return true;
    if (bot.prayerHoldStartedAt || game.civicFacilityTasks.has(bot.id) || world.ownFacilityTask(game, bot.id)) {
      // 마피아가 다가오면 하던 일을 멈춘다.
      if (!(mind.alarmAt && now >= mind.alarmAt && bot.prayerHoldStartedAt && hunter && distance(hunter, bot.position) < want.flee)) return false;
      world.stopPrayer(game, bot, now);
    }
    bot.botHunterNoticeAt = mind.alarmAt || 0;
    if (world.useAbility(room, bot, now)) return true;
    if (hunter && mind.alarmAt && now >= mind.alarmAt && distance(hunter, bot.position) < want.flee && now >= Number(mind.fleeAt || 0)) {
      mind.fleeAt = now + 9_000;
      mind.goal = { kind: "flee", label: "피하는 중" };
      const angle = Math.atan2(bot.position.y - hunter.y, bot.position.x - hunter.x) + (Math.random() - .5) * .6;
      return world.routeTo(game, bot, world.clampToWorld({ x: Math.round(bot.position.x + Math.cos(angle) * want.run), y: Math.round(bot.position.y + Math.sin(angle) * want.run) }), now);
    }
    if (world.shutWater(room, bot, now) || world.pickHerb(room, bot, now)) return true;
    return pursueGoal(room, bot, now);
  }
  function pursueGoal(room, bot, now) {
    const game = room.game, mind = mindOf(bot), want = genes.citizen;
    if (bot.transit) return false;
    if (!mind.goal || mind.goal.kind === "flee") mind.goal = chooseGoal(game, bot, now);
    const goal = mind.goal;
    if (goal.facilityId) {
      const facility = game.facilities[goal.facilityId];
      if (distance(bot.position, facility) > 10) return world.routeTo(game, bot, facility, now);
      const done = goal.count >= goal.need || world.buildingsOff(game, now);
      if (!done) {
        if (goal.facilityId === "church") { if (!world.startPrayer(game, bot, now)) return false; goal.count += 1; return true; }
        if (goal.facilityId === "restaurant" && Number(bot.soupReadyAt || 0) > now) return false;
        world.beginCitizenFacilityTask(room, bot, goal.facilityId === "garage" ? "garage.tire" : "restaurant.soup", now);
        goal.count += 1;
        return true;
      }
      mind.goal = null;
      return false;
    }
    if (!goal.point) { mind.goal = null; return false; }
    if (distance(bot.position, goal.point) > 40) return world.routeTo(game, bot, goal.point, now, 30);
    goal.until ||= now + want.rest * 1000 * (.6 + Math.random() * .8);
    if (now >= goal.until) mind.goal = null;
    return false;
  }
  function chooseGoal(game, bot, now) {
    const want = genes.citizen;
    const others = game.players.filter((player) => player.alive && player.id !== bot.id && player.positionHistory?.length);
    const trusted = others.map((player) => ({ player, chance: chanceOf(mindOf(bot).beliefs, player.id) })).sort((first, second) => first.chance - second.chance).slice(0, 5);
    const incident = BotBrain.incidentsOf(game, now, 120_000).at(-1);
    const near = (point, gap) => { const angle = Math.random() * Math.PI * 2; return world.clampToWorld({ x: Math.round(point.x + Math.cos(angle) * gap), y: Math.round(point.y + Math.sin(angle) * gap) }); };
    const options = [["roam", want.roam, () => ({ point: near(bot.position, 500 + Math.random() * 1_500), label: "순찰" })]];
    if (trusted.length) options.push(["group", want.group, () => { const friend = trusted[Math.floor(Math.random() * trusted.length)].player; return { point: near(friend.positionHistory.at(-1).position, want.near), label: "합류" }; }]);
    if (incident) options.push(["scene", want.scene, () => ({ point: near(incident, 150 + Math.random() * 200), label: "현장 확인" })]);
    if (!world.buildingsOff(game, now)) {
      if (bot.tireChanges < 40) options.push(["garage", want.garage, () => ({ facilityId: "garage", count: 0, need: 3, label: "정비소" })]);
      if (bot.soupBloodBonus < 60) options.push(["restaurant", want.restaurant, () => ({ facilityId: "restaurant", count: 0, need: 4, label: "식당" })]);
      if (bot.locationSampleIntervalMs > 25_000) options.push(["church", want.church, () => ({ facilityId: "church", count: 0, need: 1, label: "교회" })]);
    }
    const chance = softmax(options.map(([, weight]) => weight * 1.5));
    let dice = Math.random();
    const pick = options.find((_, index) => (dice -= chance[index]) < 0) || options[0];
    return { kind: pick[0], ...pick[2]() };
  }

  /* ---------- 마피아 봇 ---------- */

  function mafiaOrders(room, bot, now) {
    const game = room.game, mind = mindOf(bot), want = genes.mafia;
    const beliefs = think(game, bot, now);
    const danger = chanceOf(beliefs, bot.id);
    report(room, bot, beliefs, now);
    if (propose(room, bot, beliefs, now)) return true;
    mind.nextKillAt ||= startOf(room) + want.first * 1000;
    bot.botNextAssassinationAt = mind.nextKillAt;
    if (world.respondToCrimeRisk(room, bot, now)) return true;
    const citizens = game.players.filter((player) => player.alive && player.role === "citizen");
    // 환술사가 만든 가짜 자리에는 마피아 봇도 속는다.
    const spotOf = (player) => world.seenPosition(bot, player, now);
    const targets = citizens.filter((player) => !world.isHidden(player, now));
    if (!targets.length) return false;
    const speed = 1_000_000 / world.transitInterval(bot);
    const canJump = now >= Number(bot.teleportReadyAt || 0) && !world.frozen(game, bot, now);
    const lastRecord = bot.positionHistory?.at(-1);
    // 그곳에서 암살하면 앞뒤로 남는 위치 기록이 나를 얼마나 의심하게 만드는지 미리 셈한다.
    const exposure = (point, arrive) => {
      const at = now + arrive * 1000;
      const every = Number(bot.locationSampleIntervalMs || 90_000);
      let next = Number(bot.nextLocationSnapshotAt || now);
      while (next < at) next += every;
      const passed = Number(bot.nextLocationSnapshotAt || now) < at;
      const before = passed ? Infinity : lastRecord ? at - lastRecord.at : Infinity;
      const after = next - at;
      return before < after ? likelihood(before, distance(lastRecord.position, point)) : likelihood(after, Math.min(2_600, Math.max(0, after / 1000 - 4) * speed));
    };
    const rate = (target) => {
      const spot = spotOf(target), gap = distance(bot.position, spot);
      const watchers = citizens.filter((player) => player.id !== target.id && distance(spotOf(player), spot) <= 500).length;
      const ride = gap / speed;
      const jump = canJump && ride > 6;
      const arrive = jump ? 0 : ride;
      // 가는 길에 내 핀을 볼 시민
      const passed = jump ? 0 : citizens.filter((player) => player.id !== target.id && [.2, .4, .6, .8].some((part) => distance(spotOf(player), { x: bot.position.x + (spot.x - bot.position.x) * part, y: bot.position.y + (spot.y - bot.position.y) * part }) <= 500)).length;
      const taken = game.players.some((player) => player !== bot && player.role === "mafia" && player.alive && minds.get(player.id)?.targetId === target.id);
      return { target, jump, watchers, value: (taken ? -2 : 0) + want.threat * 6 * (claims.get(target.id)?.get(bot.id) || 0) + (target.jailedUntil > now ? 1 : 0) - (target.transit ? want.still : 0) - want.path * passed
        - want.watch * watchers - want.travel * arrive / 30 - want.record * .7 * exposure(spot, arrive) - (jump ? want.jump : 0) };
    };
    const ready = now >= mind.nextKillAt + (danger > want.calm ? want.calmPace * 1000 : 0) && now >= Number(bot.assassinationReadyAt || 0);
    if (world.useAbility(room, bot, now)) return true;
    if (!ready && mind.nextKillAt - now > 25_000) {
      if (world.sabotage(room, bot, now, want.power) || world.pickHerb(room, bot, now)) return true;
      return keepAway(game, bot, citizens, now, want.away);
    }
    let plan = rate(gamePlayerOf(game, mind.targetId) && targets.includes(gamePlayerOf(game, mind.targetId)) ? gamePlayerOf(game, mind.targetId) : targets[0]);
    if (!mind.planAt || now - mind.planAt >= 4_000 || !targets.includes(plan.target)) {
      mind.planAt = now;
      const best = targets.map(rate).sort((first, second) => second.value - first.value)[0];
      if (best.value > plan.value + .3 || !targets.some((target) => target.id === mind.targetId)) plan = best;
      mind.targetId = plan.target.id;
      bot.botTargetId = plan.target.id;
      bot.botTargetPlanExpiresAt = now + 60_000;
    }
    if (!ready) return distance(bot.position, spotOf(plan.target)) > 1_600 ? world.routeTo(game, bot, spotOf(plan.target), now, 40) : keepAway(game, bot, citizens, now, want.away);
    // 들키지 않을 만한 때를 기다린다. 너무 오래 기다렸으면 그냥 나선다.
    mind.waitUntil ||= now + want.wait * 1000;
    if (mind.goingTo !== plan.target.id) {
      if (plan.value < want.bar && now < mind.waitUntil) return keepAway(game, bot, citizens, now, want.away);
      mind.goingTo = plan.target.id;
    }
    const safe = plan.watchers === 0 || plan.watchers <= Math.max(0, citizens.length - 9) || now >= mind.waitUntil + 15_000;
    const strike = () => {
      if (!world.applyAssassination(room, bot, plan.target, bot.activePersonaId || bot.id, now)) return false;
      mind.nextKillAt = now + want.pace * 1000 * (.8 + Math.random() * .4);
      bot.botNextAssassinationAt = mind.nextKillAt;
      mind.targetId = null;
      mind.waitUntil = 0;
      mind.goingTo = null;
      mind.awayAt = 0;
      return true;
    };
    if (world.killGap(bot, plan.target, now) <= world.KILL_RANGE) return safe ? strike() : false;
    if (plan.jump && safe) { world.jumpNextTo(game, bot, plan.target, now); return strike(); }
    return world.routeTo(game, bot, spotOf(plan.target), now, 12);
  }
  const gamePlayerOf = (game, id) => game.players.find((player) => player.id === id);
  // 때가 아니면 시민 500m 안에 핀이 보이지 않게 비켜 다닌다. 지나가는 길까지 살핀다.
  function keepAway(game, bot, citizens, now, away) {
    const mind = mindOf(bot);
    const nearest = (point) => Math.min(1_000, ...citizens.map((player) => distance(world.seenPosition(bot, player, now), point)));
    const along = (from, to) => [.25, .5, .75, 1].map((part) => nearest({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }));
    const here = nearest(bot.position);
    const ahead = bot.transit?.destination ? Math.min(...along(bot.position, bot.transit.destination)) : here;
    if (now < Number(mind.dodgeAt || 0) || (Math.min(here, ahead) > 620 && (bot.transit || now < Number(mind.awayAt || 0)))) return false;
    mind.dodgeAt = now + 2_000;
    mind.awayAt = now + 20_000 + Math.random() * 25_000;
    let best = { point: bot.position, value: here * 2 };
    for (let index = 0; index < 26; index += 1) {
      const angle = Math.random() * Math.PI * 2, gap = 250 + Math.random() * away;
      const point = world.clampToWorld({ x: Math.round(bot.position.x + Math.cos(angle) * gap), y: Math.round(bot.position.y + Math.sin(angle) * gap) });
      const path = along(bot.position, point);
      const value = path[3] + Math.min(...path) - gap * .05;
      if (value > best.value) best = { point, value };
    }
    if (best.point === bot.position) { if (bot.transit) bot.transit = null; return true; }
    return world.routeTo(game, bot, best.point, now);
  }

  /* ---------- 명령 내리기 ---------- */

  function tick(room, now) {
    const game = room.game;
    hear(game, now);
    let changed = voteOrders(room, now);
    if (game.ended) return true;
    for (const bot of game.players) {
      if (!bot.isBot || !bot.alive) continue;
      if (world.escapeBomb(game, bot, now)) { changed = true; continue; }
      // 노리던 사람 앞에 이른 마피아만 기다리지 않는다.
      const mind = mindOf(bot);
      if (now < Number(mind.handAt || 0) && !(bot.role === "mafia" && mind.goingTo)) continue;
      if ((bot.role === "mafia" ? mafiaOrders : citizenOrders)(room, bot, now)) { changed = true; mind.handAt = now + HUMAN.handMs * (.6 + Math.random() * .8); }
      if (game.ended) return true;
    }
    return changed;
  }
  // 판이 끝나면 배운 것을 돌려준다. 신경망에는 그때그때의 기록과 정답을, 성향값에는 이번에 바꿔 본 값과 결과를 쓴다.
  function lesson(game) {
    const minutes = (Number(game.endedAt || game.endsAt) - Number(game.liveStartedAt)) / 60_000;
    const whole = Math.max(1, Number(game.duration || 1800) / 60);
    const everyone = game.players.filter((player) => player.role === "citizen");
    const alive = everyone.filter((player) => player.alive).length / Math.max(1, everyone.length);
    const won = game.outcome === "citizen" ? 1 : 0;
    return {
      samples: samples.flatMap((sample) => game.mafiaIds.map((id) => ({ rows: sample.rows, answer: sample.ids.indexOf(id) }))).filter((sample) => sample.answer >= 0),
      tried,
      reward: { citizen: won * .7 + alive * .2 + won * (1 - minutes / whole) * .1, mafia: (1 - won) * .7 + (1 - alive) * .3 },
      played: { citizen: game.players.some((player) => player.isBot && player.role === "citizen"), mafia: game.players.some((player) => player.isBot && player.role === "mafia") },
    };
  }
  const ack = (length) => ACKS[clamp(length, 2, 10)];
  // 다른 곳에서 쓰는 의심 순위 꼴로 바꾼다.
  function rank(game, bot, now) {
    return think(game, bot, now).filter((belief) => belief.player.id !== bot.id).map(({ player, chance }) => ({ player, chance, score: chance * 1.6, why: null, reasons: [] }));
  }
  return { tick, lesson, ack, rank, think, genes };
}

// 실제 판 하나에서 배운다. 한 판에 휘둘리지 않게 조금씩만 옮긴다.
function learn(model, lesson, { rate = .02, netRate = .05, prepRate = .08, study = .25 } = {}) {
  if (lesson.prep) learnPrep(model, lesson.prep, prepRate);
  if (lesson.samples.length) for (let round = 0; round < 3; round += 1) teach(model.net, lesson.samples, netRate);
  for (const role of Object.keys(GENES)) {
    if (!lesson.played[role]) continue;
    const better = lesson.reward[role] - model.average[role];
    model.genes[role] = model.genes[role].map((value, index) => clamp(value + rate * better * lesson.tried[role][index] / (study * study), -6, 6));
    model.average[role] = model.average[role] * .95 + lesson.reward[role] * .05;
  }
  model.games += 1;
  return model;
}

/* ---------- 배운 것 보관 ---------- */

// store: read() → { version, model }, write(version, model) → 다른 서버가 먼저 저장했으면 false
function createAi({ store = null, shipped, study = .25 }) {
  let model = isModel(shipped) ? withPrep(structuredClone(shipped)) : freshModel();
  let version = 0;
  let saving = Promise.resolve();
  const copyOf = (value) => structuredClone(value);
  // 저장된 것이 지금 게임과 함께 나온 모델에서 이어서 배운 것일 때만 쓴다.
  async function load() {
    const saved = await store.read();
    version = saved.version;
    if (isModel(saved.model) && saved.model.base === model.base && saved.model.games >= model.games) model = withPrep(copyOf(saved.model), model);
  }
  async function save(lesson) {
    // 다른 서버가 먼저 배워 저장했으면 그 모델에 이번 판을 더해 다시 저장한다.
    for (let turn = 0; turn < 5; turn += 1) {
      if (await store.write(version, model)) { version += 1; return; }
      await load();
      learn(model, lesson, { study });
    }
  }
  const quietly = (work) => work.catch((error) => process.stderr.write(`AI 모델 저장 실패: ${error.message}\n`));
  return {
    start() { if (store) quietly(load()); },
    open: (world) => createCommander(world, copyOf(model), { study }),
    // 준비 시간에 마스터 봇이 쓸 것과, 바로 아래 티어의 봇이 볼 기록
    plan: () => createPlanner(copyOf(model)),
    recall: () => createRecall(copyOf(model)),
    finish(commander, game) {
      const lesson = { ...commander.lesson(game), prep: prepLesson(game) };
      learn(model, lesson, { study });
      if (store) saving = saving.then(() => quietly(save(lesson)));
      return saving;
    },
    // 저장하던 것이 끝날 때까지 기다린다.
    flush: () => saving,
    get games() { return model.games; },
    get model() { return model; },
  };
}
function supabaseAiStore({ url, headers }) {
  const id = "commander";
  async function call(method, query, body, prefer = "") {
    const address = new URL("/rest/v1/game_ai", url);
    for (const [name, value] of Object.entries(query)) address.searchParams.set(name, value);
    const response = await fetch(address, { method, headers: headers(prefer), body: body && JSON.stringify(body), signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error(`Supabase game_ai ${response.status}`);
    return JSON.parse(await response.text() || "null");
  }
  return {
    async read() { const [row] = await call("GET", { select: "version,model", id: `eq.${id}` }); return row ? { version: Number(row.version), model: row.model } : { version: 0, model: null }; },
    async write(version, model) {
      const body = { version: version + 1, model, updated_at: new Date().toISOString() };
      const rows = version
        ? await call("PATCH", { id: `eq.${id}`, version: `eq.${version}` }, body, "return=representation")
        : await call("POST", { on_conflict: "id" }, { id, ...body }, "resolution=ignore-duplicates,return=representation");
      return rows.length > 0;
    },
  };
}
function fileAiStore(file) {
  let version = 0;
  return {
    async read() {
      try { const saved = JSON.parse(await fs.readFile(file, "utf8")); version = Number(saved.version); return saved; }
      catch (error) { if (error.code !== "ENOENT") throw error; return { version: 0, model: null }; }
    },
    async write(expected, model) {
      if (version !== expected) return false;
      version += 1;
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(`${file}.tmp`, JSON.stringify({ version, model }), { mode: 0o600 });
      await fs.rename(`${file}.tmp`, file);
      return true;
    },
  };
}

module.exports = { createAi, fileAiStore, supabaseAiStore, gradient, FEATURES, GENES, NET_SIZE, createCommander, createPlanner, createRecall, forward, freshModel, freshPrep, freshRecords, geneValues, isModel, learn, learnPrep, prepLesson, softmax, teach, withPrep };
