"use strict";

/* 캐릭터 봇이 사는 이야기를 움직인다. 이 사람들은 게임인 줄 모르고, 한동네에 사는 이웃으로 하루를 시작한다(라이트사이드).
   늘 서로 이야기하고, 돕고, 이용하고, 다투고, 화해한다. 이웃이 떠날 때마다 마음이 무너져 다크사이드로 넘어간다.

   지킬 것
   · 이 파일은 정체를 모른다. 누가 마피아인지 보지 않으므로, 여기서 하는 말과 움직임은 단서가 되지 않는다. (bot-life.test.js 가 지킨다)
   · 다크사이드는 모두가 함께 본 일(떠난 이웃, 잘못 내보낸 투표)로만 넘어간다. 지목당한 일이나 가까이 있던 일은 넣지 않는다.
   · 사람이 말하면 하던 이야기를 멈추고 듣는다. 단서 이야기가 나온 바로 뒤에도 잠시 비켜 준다. */

const { SCENES, PROMISES, REAL, HUMAN } = require("./bot-life-words.js");
const { OWN, PAIRS, ECHO } = require("./bot-life-cast.js");
const { CLUES } = require("./bot-life-clues.js");
const BotMind = require("./bot-mind.js");
const BotBrain = require("./bot-brain.js");
const BotTrust = require("./bot-life-trust.js");

const PINK = /^pink-/;
const between = (low, high, random) => low + random() * (high - low);
const pick = (list, random) => list[Math.floor(random() * list.length)];
const shuffled = (list, random) => list.map((item) => [random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
const clamp = (value, low = -1, high = 1) => Math.max(low, Math.min(high, value));
const pairKey = (a, b) => `${a.id}>${b.id}`;
const worldOf = (bot) => String(bot.castId || "").split("-")[0];

const living = (game) => game.players.filter((player) => player.alive);
const bots = (game) => living(game).filter((player) => player.isBot);
const people = (game) => living(game).filter((player) => !player.isBot && !player.disconnected);
const fallen = (game) => game.players.filter((player) => !player.alive).length;
const isSnapped = (bot, now) => now < Number(bot.mind?.until || 0);
const isClosed = (bot, now) => isSnapped(bot, now) && BotBrain.playOf(bot).snap === "silent";
const phaseOf = (count) => count === 0 ? "day" : count === 1 ? "fear" : count < 4 ? "doubt" : "late";

/* ---------- 정 ---------- */
// a가 b를 어떻게 여기는지. 같은 이야기의 사람들은 처음부터 아는 사이다.
function bondOf(game, a, b) {
  const life = game.life, key = pairKey(a, b);
  if (!life) return 0;
  if (!life.bonds.has(key)) {
    const same = a.castId && worldOf(a) === worldOf(b) ? 0.35 : 0;
    life.bonds.set(key, clamp(between(-0.12, 0.22, life.random) + same + (a.mind?.dear === b.id ? 0.4 : 0)));
  }
  return life.bonds.get(key);
}
function warm(game, a, b, amount) { game.life.bonds.set(pairKey(a, b), clamp(bondOf(game, a, b) + amount)); }
function keep(game, a, b, name) {
  const kept = game.life.kept, key = pairKey(a, b);
  if (!kept.has(key)) kept.set(key, new Set());
  kept.get(key).add(name);
}
const hasKept = (game, a, b, name) => Boolean(game.life.kept.get(pairKey(a, b))?.has(name));

/* ---------- 라이트사이드와 다크사이드 ---------- */
function mindOf(game, bot) {
  const minds = game.life.minds;
  if (!minds.has(bot.id)) minds.set(bot.id, { weight: 0, edge: between(0.45, 0.8, game.life.random), dark: false, darkAt: 0, comfortAt: 0, said: false });
  return minds.get(bot.id);
}
// 핑크핑크의 사람들은 끝까지 밝게 웃다가 한꺼번에 무너진다. 그래서 완전히 무너진 동안에만 다크사이드다.
function isDark(game, bot, now = Date.now()) {
  if (!game?.life || !bot?.castId) return false;
  return isSnapped(bot, now) || !PINK.test(bot.castId) && mindOf(game, bot).dark;
}
// 지금의 모습. 캐릭터 봇이 사는 방이 아니면 없다.
const sideOf = (game, bot, now = Date.now()) => game?.life && bot?.isBot && bot.castId ? isDark(game, bot, now) ? "dark" : "light" : null;
// 핑크핑크의 사람들이 속으로 무너지는 것은 얼굴에도 소개에도 드러내지 않는다. 말과 움직임으로만 보인다.
const faceOf = (game, bot, now = Date.now()) => PINK.test(bot?.castId || "") ? null : sideOf(game, bot, now);
function weigh(game, bot, amount, now) {
  const mind = mindOf(game, bot), loss = Math.max(0.6, Math.min(1.5, BotMind.patternOf(bot).loss));
  mind.weight = Math.max(0, mind.weight + (amount > 0 ? amount * loss : amount));
  if (mind.dark && mind.weight < mind.edge - 0.2) Object.assign(mind, { dark: false, darkAt: 0 });
  if (!mind.dark && mind.weight >= mind.edge && !PINK.test(bot.castId || "") && bot.castId && !game.life.due.some((item) => item.kind === "dark" && item.a === bot.id)) {
    // 여럿이 한꺼번에 무너지지 않게 차례를 둔다. 얼굴은 그 말을 하는 순간에 바뀐다.
    const last = Math.max(now, ...game.life.due.filter((item) => item.kind === "dark").map((item) => item.at));
    game.life.due.push({ kind: "dark", at: last + between(11_000, 19_000, game.life.random), a: bot.id });
  }
}
// 이름을 불러 다정하게 말을 걸면 마음이 가벼워진다.
function called(game, bot, from, now = Date.now()) {
  if (!game.life || !bot?.isBot) return;
  weigh(game, bot, -0.35, now);
  warm(game, bot, from, 0.08);
  Heart.calm(game, bot, from, 0.06);
}
function treat(game, bot, from, amount) { if (game.life && bot?.isBot && from) { warm(game, bot, from, amount); Heart.calm(game, bot, from, 0.12); } }

/* ---------- 시작 ---------- */
// 캐릭터 봇이 한 명이라도 있는 방에서만 산다. 이야기 편의 싸움은 대본이 있으므로 하지 않는다.
function open(game, now, random = Math.random) {
  if (game.life || game.lifeOff) return game.life || null;
  const seated = bots(game);
  if (seated.length < 2 || !seated.some((bot) => OWN[bot.castId])) { game.lifeOff = true; return null; }
  game.life = {
    random, bonds: new Map(), kept: new Map(), minds: new Map(), told: [], said: [], talk: null, due: [],
    heart: Heart.open(), nextAt: now, holdUntil: 0, fallen: fallen(game), outcome: game.voteState?.lastOutcome || null, fightAt: 0, asked: null, nextAskAt: now + between(35_000, 60_000, random), victim: null,
  };
  Heart.begin(game, now);
  return game.life;
}

/* ---------- 장면 고르기 ---------- */
// 미움과 믿음(bot-life-heart.js). 사람이 품은 마음이므로 여기서 하는 모든 일에 스며든다.
const Heart = require("./bot-life-heart.js")({ bondOf, warm, weigh, bots, living, between, pick, shuffled, fresh, hasOwn: (bot) => Boolean(OWN[bot?.castId]), isClosed });
const isTold = (life, id) => life.told.includes(id);
function tell(life, id) { life.told.push(id); if (life.told.length > 60) life.told.shift(); }
function freeBots(game, now) {
  const busy = new Set((game.botSpeech || []).map((item) => item.botId));
  return bots(game).filter((bot) => !busy.has(bot.id) && !isClosed(bot, now));
}
function fits(game, scene, a, b, now) {
  const life = game.life, [low, high] = scene.bond || [-1, 1], bond = bondOf(game, a, b);
  if (bond < low || bond > high || fallen(game) < Number(scene.from || 0)) return false;
  // 미워하는 사람과는 다투기만 한다.
  if (scene.when !== "fight" && Heart.apart(game, a, b)) return false;
  if (scene.needs === "used" && !hasKept(game, b, a, "used")) return false;
  if (scene.needs && scene.needs !== "used" && !hasKept(game, a, b, scene.needs)) return false;
  if (scene.why === "accused" && now - Number(game.accusers?.get(a.id)?.get(b.id) || 0) > 180_000) return false;
  if (scene.why === "wrong" && now - Number(life.wrongAt || 0) > 180_000) return false;
  if (scene.act === "send" && !b.mind) return false;
  return true;
}
// 말을 거는 쪽은 캐릭터 봇이다. 상대는 되도록 캐릭터 봇, 없으면 이웃 봇이다.
function chooseCast(game, scene, now, { a = null, b = null } = {}) {
  const life = game.life, free = freeBots(game, now), third = scene.turns.some(([who]) => who === 2);
  const firsts = a ? [a] : shuffled(free.filter((bot) => OWN[bot.castId]), life.random);
  for (const first of firsts) {
    const seconds = b ? [b] : shuffled(free.filter((bot) => bot !== first), life.random).sort((x, y) => Number(Boolean(y.castId)) - Number(Boolean(x.castId)));
    const second = seconds.find((bot) => bot !== first && fits(game, scene, first, bot, now));
    if (!second) continue;
    const others = shuffled(free.filter((bot) => bot !== first && bot !== second), life.random);
    if (!others.length && (third || scene.turns.some(([, text]) => text.includes("{m")))) return null;
    return [first, second, others[0] || null];
  }
  return null;
}
function start(game, scene, cast, now, extra = {}) {
  const life = game.life;
  tell(life, scene.id);
  life.talk = { scene, cast, turn: 0, nextAt: now, facility: extra.facility || null, victim: extra.victim || life.victim, quiet: extra.quiet || 0 };
  return true;
}
function pairScene(game, now, phase) {
  const life = game.life, free = freeBots(game, now);
  for (const pair of shuffled(PAIRS.filter((item) => item.when === phase && !isTold(life, item.id)), life.random)) {
    const cast = pair.who.map((id) => free.find((bot) => bot.castId === id));
    if (cast.every(Boolean) && !Heart.apart(game, cast[0], cast[1])) return start(game, pair, [...cast, null], now);
  }
  return false;
}
// 혼자서도 하는 말과 그 말에 하는 대꾸
function ownScene(game, now) {
  const life = game.life, free = shuffled(freeBots(game, now).filter((bot) => OWN[bot.castId]), life.random);
  for (const bot of free) {
    if (isDark(game, bot, now)) continue;
    const index = [0, 1].find((order) => !isTold(life, `${bot.castId}:${order}`));
    const friend = shuffled(freeBots(game, now).filter((item) => item !== bot && !Heart.apart(game, item, bot)), life.random)[0];
    if (index === undefined || !friend) continue;
    const turns = [[0, OWN[bot.castId].light[index]]];
    if (life.random() < 0.75) turns.push([1, freshEcho(life, "light")]);
    return start(game, { id: `${bot.castId}:${index}`, turns, give: 0.04 }, [bot, friend, null], now);
  }
  return false;
}
// 짧은 말은 얼마 전에 한 것을 피해서 고른다.
function fresh(life, lines) {
  const left = lines.filter((line) => !life.said.includes(line)), line = pick(left.length ? left : lines, life.random);
  life.said.push(line);
  if (life.said.length > 40) life.said.shift();
  return line;
}
const freshEcho = (life, kind) => fresh(life, ECHO[kind]);
function sceneOf(game, kinds, now, casting = {}) {
  const life = game.life, pool = SCENES.filter((scene) => kinds.includes(scene.when));
  for (const scene of shuffled(pool.filter((item) => !isTold(life, item.id)), life.random)) {
    const cast = chooseCast(game, scene, now, casting);
    if (cast) return start(game, scene, cast, now, { ...casting, facility: pick(["restaurant", "church", "garage"], life.random) });
  }
  return false;
}
function daily(game, now) {
  const life = game.life, phase = phaseOf(fallen(game));
  // 떠난 사람이 생긴 뒤에는 한가한 이야기를 하지 않는다. 한 번 한 이야기도 되풀이하지 않는다.
  const kinds = { day: ["day"], fear: ["fear"], doubt: ["doubt", "fear"], late: ["late", "doubt"] }[phase], roll = life.random();
  if (roll < 0.3 && pairScene(game, now, phase)) return true;
  if (phase === "day" && roll < 0.65 && ownScene(game, now)) return true;
  if (sceneOf(game, kinds, now)) return true;
  return pairScene(game, now, phase) || phase === "day" && ownScene(game, now);
}

/* ---------- 다툼과 화해 ---------- */
function fight(game, now, casting = {}) {
  const life = game.life;
  if (now - life.fightAt < 55_000) return false;
  const pairs = casting.a ? [[casting.a, casting.b]] : bots(game).filter((a) => OWN[a.castId]).flatMap((a) => bots(game).filter((b) => b !== a).map((b) => [a, b]));
  // 내 이름을 말한 사람, 사이가 나빠진 사람과 다툰다.
  const cross = pairs.map(([a, b]) => ({ a, b, heat: -bondOf(game, a, b) + Heart.heatOf(game, a, b) * 0.8 + (now - Number(game.accusers?.get(a.id)?.get(b.id) || 0) < 120_000 ? 0.7 : 0) + life.random() * 0.25 })).sort((x, y) => y.heat - x.heat)[0];
  if (!cross || cross.heat < 0.3) return false;
  if (!sceneOf(game, ["fight"], now, cross)) return false;
  const { a, b } = cross, { scene } = life.talk;
  // 다툼 끝에 그 사람만의 말이 튀어나온다.
  if (!isTold(life, `${a.castId}:clash`) && life.random() < 0.6) {
    tell(life, `${a.castId}:clash`);
    life.talk.scene = { ...scene, turns: life.random() < 0.5 ? [[0, OWN[a.castId].clash], [1, freshEcho(life, "clash")]] : [...scene.turns.slice(0, 2), [0, OWN[a.castId].clash]] };
  }
  life.fightAt = now;
  for (const [x, y] of [[a, b], [b, a]]) {
    keep(game, x, y, "quarrel");
    // 의심 때문에 벌어진 다툼은 미움으로 남기지 않는다. 마피아가 더 자주 겪으므로 정체가 비친다.
    if (now - Math.max(Number(game.accusers?.get(a.id)?.get(b.id) || 0), Number(game.accusers?.get(b.id)?.get(a.id) || 0)) > 180_000) Heart.anger(game, x, y, 0.24, now);
  }
  if (life.random() < 0.75) life.due.push({ kind: "sorry", at: now + between(50_000, 100_000, life.random), a: a.id, b: b.id });
  return true;
}

/* ---------- 이웃이 떠났을 때 ---------- */
function afterFall(game, victim, now, wasVote) {
  const life = game.life, random = life.random;
  life.victim = victim;
  life.talk = null;
  life.asked = null;
  const later = (kind, from, to, more = {}) => life.due.push({ kind, at: now + between(from, to, random), v: victim.id, ...more });
  for (const bot of bots(game)) {
    const near = (bot.mind?.dear === victim.id ? 0.25 : 0) + Math.max(0, bondOf(game, bot, victim)) * 0.2;
    if (bot.castId) weigh(game, bot, 0.2 + near, now);
  }
  if (!wasVote) later("shock", 1_500, 3_500);
  // 그 사람과 한 약속, 마지막으로 한 말이 남는다.
  const owed = shuffled(bots(game).filter((bot) => OWN[bot.castId] && !Heart.hates(game, bot, victim)).flatMap((bot) => ["quarrel", "used", "secret", "meal", "photo", "birthday", "moving", "plant", "umbrella", "money"].filter((name) => hasKept(game, bot, victim, name)).slice(0, 1).map((name) => ({ bot, name }))), random)[0];
  if (owed) later("promise", 13_000, 19_000, { a: owed.bot.id, name: owed.name });
  const closest = bots(game).filter((bot) => OWN[bot.castId] && bot !== owed?.bot && !Heart.hates(game, bot, victim)).sort((x, y) => bondOf(game, y, victim) - bondOf(game, x, victim))[0];
  if (closest && bondOf(game, closest, victim) > 0.2) later("grief", 24_000, 34_000, { a: closest.id });
}
function noticeFalls(game, now) {
  const life = game.life, count = fallen(game), outcome = game.voteState?.lastOutcome || null;
  if (outcome && outcome !== life.outcome) {
    life.outcome = outcome;
    const target = game.players.find((player) => player.id === outcome.targetId);
    if (target && ["wrong", "mafia"].includes(outcome.kind)) {
      life.fallen = count;
      if (outcome.kind === "wrong") life.wrongAt = now;
      afterFall(game, target, now, true);
      if (outcome.kind === "mafia") { life.due = life.due.filter((item) => item.v !== target.id); for (const bot of bots(game)) if (bot.castId) weigh(game, bot, -0.45, now); }
      life.due.push({ kind: outcome.kind === "wrong" ? "guilt" : "caught", at: now + between(2_500, 4_500, life.random), v: target.id });
      Heart.fell(game, target, now, outcome.kind);
      if (outcome.kind === "wrong") life.due.push({ kind: "fight", at: now + between(26_000, 40_000, life.random) });
      return true;
    }
  }
  if (count < life.fallen) {
    // 의사가 되살렸다. 애도하던 말은 거두고 반긴다.
    const back = life.victim?.alive ? life.victim : null;
    if (back) Heart.revived(game, back, now);
    life.fallen = count;
    if (life.talk?.victim?.alive) life.talk = null;
    life.due = life.due.filter((item) => !item.v || !game.players.find((player) => player.id === item.v)?.alive);
    for (const bot of bots(game)) if (bot.castId) weigh(game, bot, -0.2, now);
    if (back) life.due.push({ kind: "back", at: now + between(1_500, 4_000, life.random), v: back.id });
    return true;
  }
  if (count > life.fallen) {
    life.fallen = count;
    const death = [...(game.deaths || [])].reverse().find((item) => item.targetKind !== "bystander");
    const victim = game.players.find((player) => player.id === death?.targetId && !player.alive);
    if (victim) { afterFall(game, victim, now, false); Heart.fell(game, victim, now, "killed"); }
    return true;
  }
  return false;
}
// 때가 된 일을 하나씩 꺼낸다. 오래 밀린 일은 버린다.
function runDue(game, now, api) {
  const life = game.life, find = (id) => game.players.find((player) => player.id === id), alive = (id) => { const bot = find(id); return bot?.alive ? bot : null; };
  life.due = life.due.filter((item) => now - item.at < (item.keep || 60_000) || item.kind === "dark");
  const item = life.due.filter((entry) => entry.at <= now).sort((a, b) => a.at - b.at)[0];
  if (!item) return false;
  life.due.splice(life.due.indexOf(item), 1);
  const a = item.a ? alive(item.a) : null, b = item.b ? alive(item.b) : null, victim = item.v ? find(item.v) : life.victim, speak = (bot, line, slots = {}) => { api.say(bot, line, { v: victim?.nickname || "", ...slots }); life.nextAt = now + between(7_000, 11_000, life.random); return true; };
  const felt = Heart.run(game, item, now, api, speak);
  if (felt !== undefined) return felt;
  if (item.kind === "dark") {
    if (!a || PINK.test(a.castId)) return false;
    const mind = mindOf(game, a);
    if (mind.weight < mind.edge) return false;
    Object.assign(mind, { dark: true, darkAt: now });
    if (mind.said || isSnapped(a, now)) return true;
    mind.said = true;
    return speak(a, OWN[a.castId].dark);
  }
  if (item.kind === "promise") return a ? speak(a, PROMISES[item.name]) : false;
  if (item.kind === "grief") return a && !isTold(life, `${a.castId}:grief`) ? (tell(life, `${a.castId}:grief`), speak(a, OWN[a.castId].grief)) : false;
  if (item.kind === "fight") return fight(game, now);
  if (item.kind === "sorry" && a && b) {
    // 미워하게 된 사람은 사과하지 않고, 크게 미움받는 사람의 사과는 물리쳐진다.
    if (Heart.hates(game, a, b)) return false;
    const refusal = Heart.refusal(game, a, b);
    if (refusal) return start(game, refusal, [a, b, null], now);
  }
  if (item.kind === "sorry" || item.kind === "comfort") return a && b ? sceneOf(game, [item.kind], now, { a, b }) : false;
  if (item.kind === "back" && !victim?.alive) return false;
  return sceneOf(game, [item.kind], now, { victim });
}
// 무너진 사람 곁에 정든 사람이 온다. 늘 오지는 않는다.
function sendComfort(game, now) {
  const life = game.life;
  for (const bot of bots(game)) {
    if (!bot.castId || !isDark(game, bot, now)) continue;
    const mind = mindOf(game, bot);
    if (now < mind.comfortAt) continue;
    mind.comfortAt = now + 150_000;
    const friend = bots(game).filter((item) => item !== bot && OWN[item.castId] && !isDark(game, item, now) && !Heart.apart(game, item, bot) && bondOf(game, item, bot) > 0.15).sort((x, y) => bondOf(game, y, bot) - bondOf(game, x, bot))[0];
    if (friend && life.random() < 0.55) life.due.push({ kind: "comfort", at: now + between(22_000, 45_000, life.random), a: friend.id, b: bot.id });
  }
}

/* ---------- 사람에게 말 걸기 ---------- */
const YES = /^(응|어+|네+|넵|예|엉|ㅇㅇ|ㅇㅋ|웅|그래|좋|당연|물론|오키|맞|믿|먹었|했|있|ok|yes|yeah|yep|yup|sure|of course|i do|i did|はい|うん|ええ|いいよ|いいね|もちろん|食べた|信じ|ある)/i;
const NO = /^(아니|아뇨|아닌|ㄴㄴ|노+$|싫|안 |안돼|못|없|별로|됐|no\b|nope|nah|not |i don'?t|i didn'?t|いいえ|いや|ううん|嫌|だめ|まだ|ない)/i;
function answerOf(text) { const said = String(text || "").trim(); return NO.test(said) ? "no" : YES.test(said) ? "yes" : "any"; }
function askHuman(game, now, api) {
  const life = game.life, human = pick(people(game), life.random);
  life.nextAskAt = now + between(75_000, 120_000, life.random);
  if (!human) return false;
  const bot = shuffled(freeBots(game, now).filter((item) => OWN[item.castId] && !Heart.hates(game, item, human)), life.random).sort((x, y) => bondOf(game, y, human) - bondOf(game, x, human))[0];
  const asks = HUMAN.map((item, index) => ({ ...item, id: `human:${index}` })).filter((item) => item.when === phaseOf(fallen(game)) && !isTold(life, item.id) && (!item.ask.includes("{v") || life.victim));
  const item = pick(asks, life.random);
  if (!bot || !item) return false;
  tell(life, item.id);
  life.asked = { item, botId: bot.id, humanId: human.id, until: now + 45_000 };
  life.nextAt = now + between(12_000, 18_000, life.random);
  api.say(bot, item.ask, { n: human.nickname, v: life.victim?.nickname || "" });
  return true;
}
// 사람의 말이 방금 한 질문의 대답이면 여기서 받는다. 받았으면 true.
function answer(game, human, text, now, api) {
  const life = game.life, asked = life?.asked;
  if (!asked || asked.humanId !== human.id || now > asked.until) return false;
  const bot = game.players.find((player) => player.id === asked.botId && player.alive);
  life.asked = null;
  if (!bot) return false;
  const kind = answerOf(text), line = asked.item[kind] || asked.item.any;
  if (!line) return false;
  warm(game, bot, human, kind === "yes" ? 0.22 : kind === "no" ? -0.04 : 0.1);
  weigh(game, bot, -0.25, now);
  api.say(bot, line, { n: human.nickname, v: life.victim?.nickname || "" });
  if (kind === "yes" && asked.item.act === "with") api.follow(bot, human);
  return true;
}
// 사람이 말하는 동안은 하던 이야기를 멈춘다.
function hold(game, now, ms = 7_000) { if (game.life) game.life.holdUntil = Math.max(game.life.holdUntil, now + ms); }

/* ---------- 한 걸음 ---------- */
function speakTurn(game, now, api) {
  const life = game.life, talk = life.talk, [who, line] = talk.scene.turns[talk.turn], speaker = talk.cast[who], listener = talk.cast[who === 0 ? 1 : 0];
  if (!speaker?.alive || !talk.cast[1]?.alive) { life.talk = null; return false; }
  // 앞사람이 말을 마쳐야 다음 사람이 말한다.
  if (now < talk.nextAt || (game.botSpeech || []).some((item) => talk.cast.some((bot) => bot?.id === item.botId))) return false;
  const third = talk.cast[2] || bots(game).find((bot) => !talk.cast.includes(bot));
  api.say(speaker, line, { n: listener.nickname, m: third?.nickname || "", v: talk.victim?.nickname || "", f: talk.facility ? game.facilities?.[talk.facility]?.name || "" : "" });
  talk.turn += 1;
  talk.nextAt = now + between(1_000, 2_400, life.random);
  if (talk.turn >= talk.scene.turns.length) finish(game, now, api);
  return true;
}
function finish(game, now, api) {
  const life = game.life, { scene, cast: [a, b] } = life.talk, [mine, yours] = Array.isArray(scene.give) ? scene.give : [scene.give || 0, scene.give || 0];
  warm(game, a, b, mine);
  warm(game, b, a, yours);
  // 마음이 상한 만큼, 심부름만 떠맡은 만큼 남는다.
  if (mine < 0) Heart.anger(game, a, b, -mine * 0.8, now);
  if (yours < 0 || scene.act === "send") Heart.anger(game, b, a, Math.max(0, -yours) * 0.8 + (scene.act === "send" ? 0.1 : 0), now);
  if (scene.keep) for (const [x, y] of [[a, b], [b, a]]) keep(game, x, y, scene.keep);
  if (scene.when === "sorry") for (const [x, y] of [[a, b], [b, a]]) { life.kept.get(pairKey(x, y))?.delete("quarrel"); Heart.calm(game, x, y, 0.35); }
  if (scene.act === "with") api.follow(b, a);
  if (scene.act === "send") { keep(game, a, b, "used"); api.send(b, life.talk.facility); }
  if (scene.act === "call") { if (b.mind && isSnapped(b, now)) b.mind.called = true; weigh(game, b, -0.4, now); }
  life.talk = null;
  life.nextAt = now + (phaseOf(fallen(game)) === "day" ? between(5_000, 9_000, life.random) : between(8_000, 14_000, life.random));
}
// api: say(bot, line, slots) · follow(bot, friend) · send(bot, facilityId) · use(bot, 할 수 있는 일, 상대)
function tick(game, now, api, random = Math.random) {
  const life = open(game, now, random);
  if (!life) return false;
  noticeFalls(game, now);
  Heart.watch(game, now);
  // 완전히 무너졌던 사람은 정신이 돌아와도 한동안 어두운 얼굴로 남는다.
  for (const bot of life.minds.keys()) { const mind = life.minds.get(bot), who = game.players.find((player) => player.id === bot); if (!mind.dark && who && isSnapped(who, now) && mind.weight >= mind.edge && !PINK.test(who.castId || "")) Object.assign(mind, { dark: true, darkAt: now }); }
  if (game.voteState?.status === "active" || now < life.holdUntil) return false;
  if (life.asked && now > life.asked.until) {
    const { item, botId } = life.asked, bot = game.players.find((player) => player.id === botId && player.alive), human = game.players.find((player) => player.id === life.asked.humanId);
    life.asked = null;
    if (bot && item.none && human && life.random() < 0.6) { api.say(bot, item.none, { n: human.nickname, v: life.victim?.nickname || "" }); return true; }
  }
  if (life.talk) return speakTurn(game, now, api);
  if (runDue(game, now, api)) return true;
  if (now < life.nextAt) return false;
  life.nextAt = now + 5_000;
  sendComfort(game, now);
  const phase = phaseOf(fallen(game));
  if (phase !== "day" && life.random() < 0.3 && fight(game, now)) return true;
  if (now >= life.nextAskAt && people(game).length && askHuman(game, now, api)) return true;
  return daily(game, now);
}

/* ---------- 게임을 가리키는 말 대신 ---------- */
// 예전 봇의 짧은 말(인사, 단서, 투표, 불이 나갔을 때 …)을 이 사람들이 할 법한 말로 바꾼다. 넣을 자리({n} {p} {q})가 비면 쓰지 않는다. 없으면 null.
function real(game, bot, intent, slots = {}) {
  if (!game?.life || !OWN[bot?.castId]) return null;
  const pool = REAL[intent], side = pool?.[isDark(game, bot) ? "dark" : "light"];
  const lines = (CLUES[intent] || (side?.length ? side : pool?.light) || []).filter((line) => [...line.matchAll(/\{(\w+)/g)].every(([, slot]) => slots[slot]) && !(slots.p === slots.q && line.includes("바로 옆")));
  return lines.length ? fresh(game.life, lines) : null;
}
// 험한 말을 들으면 정이 떨어지고 그 사람답게 받아친다.
function insulted(game, bot, from, now = Date.now()) {
  if (!game?.life || !OWN[bot?.castId]) return null;
  warm(game, bot, from, -0.1);
  Heart.anger(game, bot, from, 0.38, now);
  return OWN[bot.castId].clash;
}
// 투표에 찬성할 때만 쓰는 정. 정체와 상관없이 누구에게나 같다.
const fondness = (game, bot, target) => game?.life && OWN[bot?.castId] && target ? bondOf(game, bot, target) - Heart.heatOf(game, bot, target) * 0.6 : 0;

module.exports = { Heart, Trust: BotTrust, open, tick, answer, answerOf, hold, called, treat, insulted, fondness, real, sideOf, faceOf, isDark, bondOf, phaseOf };
