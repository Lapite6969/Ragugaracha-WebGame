"use strict";

/* 미움과 믿음. 둘 다 따로 있는 장치가 아니라 사람이 품고 있는 마음이다. 화면에도, 숫자로도 보이지 않고 말과 움직임으로만 드러난다.

   미움  화는 터지고 끝나지만 미움은 한 사람을 향해 쌓이고 저절로 풀리지 않는다.
         묵은 앙금, 아끼던 사람을 몰아 내보낸 일, 이용당한 일, 험한 말, 깨진 약속, 갇히고 빼앗긴 일에서 온다. 사과와 다정한 말, 지킨 약속으로만 풀린다.
         의심받은 일은 넣지 않는다. 마피아가 더 자주 의심받으므로, 미워하는 모습이 정체의 단서가 되어 버린다.
   믿음  무슨 일을 하는 사람인지는 본인만 안다. 들은 말이 참인지는 아무도 모르므로, 믿을지는 듣는 사람의 성격(bot-mind.js 의 faith)과 정에 달렸다.
         믿으면 그 일을 시키고, 정말 일어나면 더 믿고, 끝내 일어나지 않으면 속았다고 여긴다. 거짓말한 사람이 고마움을 받을 수도, 참말한 사람이 미움을 받을 수도 있다.

   지킬 것: 모두가 본 일과 제가 겪은 일만 쓴다. 정체도, 남이 정말 무슨 일을 하는지도 보지 않는다. 누가 투표를 제안했는지는 숨겨진 일이므로 쓰지 않는다. */

const { HATE, SHAPE_OF, VOW } = require("./bot-life-hate.js");
const { TRUST, kindOfWork } = require("./bot-life-trust.js");
const { CLUES } = require("./bot-life-clues.js");
const BotMind = require("./bot-mind.js");

const ASK_WORK = CLUES.askJobOf;
const SEED_AT = 0.35, VOW_AT = 0.75, ASK_MS = 75_000, PROMISE_MS = 240_000;
const unit = (value) => Math.max(0, Math.min(1, value));
const keyOf = (a, b) => `${a.id}>${b.id}`;

module.exports = ({ bondOf, warm, weigh, bots, living, between, pick, shuffled, fresh, hasOwn, isClosed }) => {
  const open = () => ({ hates: new Map(), trusts: new Map(), claims: new Map(), asked: new Map(), sides: new Map(), orders: [], calls: [], favors: new Map(), promises: [], wrath: new Map(), cursed: new Set(), jailed: new Set(), voiced: 0, lastAt: 0, spiteAt: 0, dark: false, dry: false });
  const shapeOf = (bot) => HATE[SHAPE_OF[BotMind.OF[bot.castId]] || "cold"];
  const find = (game, id) => game.players.find((player) => player.id === id) || null;
  const feels = (game, bot) => Boolean(game?.life?.heart && bot?.isBot && hasOwn(bot));
  const feeling = (game) => bots(game).filter((bot) => hasOwn(bot));
  // 마음속 말이 한꺼번에 쏟아지지 않게 차례를 둔다. 늦어져도 되는 말은 keep 으로 오래 남긴다.
  function later(game, kind, now, from, to, more = {}) {
    const { life } = game, { heart } = life, at = Math.max(now + between(from, to, life.random), heart.lastAt + 8_000);
    if (!["do", "spite"].includes(kind)) heart.lastAt = at;
    life.due.push({ kind, at, ...more });
  }

  // 한동네 이웃이라 처음부터 묵은 앙금이 있는 사이도 있고, 서로 무슨 일을 하는지 묻기도 한다.
  function begin(game, now) {
    const { life } = game, grudges = shuffled(feeling(game), life.random).slice(0, 3);
    for (const bot of grudges) {
      const other = pick(living(game).filter((player) => player !== bot && player.isBot && player.id !== bot.mind?.dear), life.random);
      if (other) hateOf(game, bot, other).heat = between(0.18, 0.34, life.random);
    }
    for (const [from, to] of [[40_000, 70_000], [110_000, 160_000], [220_000, 300_000]]) life.due.push({ kind: "askwork", at: now + between(from, to, life.random), keep: 90_000 });
  }

  /* ---------- 미움 ---------- */
  function hateOf(game, a, b) {
    const { hates } = game.life.heart, key = keyOf(a, b);
    if (!hates.has(key)) hates.set(key, { heat: 0, seed: false, vow: false, refused: false, spiteAt: 0 });
    return hates.get(key);
  }
  const heatOf = (game, a, b) => a && b && game?.life?.heart?.hates.get(keyOf(a, b))?.heat || 0;
  const hates = (game, a, b) => heatOf(game, a, b) >= SEED_AT;
  const apart = (game, a, b) => hates(game, a, b) || hates(game, b, a);
  function anger(game, a, b, amount, now) {
    if (!feels(game, a) || !a.alive || !b || a === b) return;
    const hate = hateOf(game, a, b), before = hate.heat, { heart } = game.life;
    hate.heat = unit(before + amount * Math.max(0.6, Math.min(1.4, BotMind.patternOf(a).loss)));
    warm(game, a, b, -amount * 0.5);
    // 말로 드러내는 사람은 한 판에 몇 명뿐이다. 나머지는 말없이 미워한다.
    if (hate.heat >= VOW_AT && !hate.vow) {
      hate.vow = hate.seed = true;
      if (heart.voiced < 6) { heart.voiced += 1; later(game, "vow", now, 9_000, 16_000, { a: a.id, b: b.id, keep: 150_000 }); }
    } else if (before < SEED_AT && hate.heat >= SEED_AT && !hate.seed) {
      hate.seed = true;
      if (heart.voiced < 6) { heart.voiced += 1; later(game, "seed", now, 4_000, 8_000, { a: a.id, b: b.id, keep: 90_000 }); }
    }
  }
  function calm(game, a, b, amount) { if (heatOf(game, a, b)) { const hate = hateOf(game, a, b); hate.heat = unit(hate.heat - amount); if (hate.heat < SEED_AT) hate.vow = false; } }
  // 미워하는 사람이 말하면 끼어든다.
  function overheard(game, speaker, now) {
    const heart = game.life?.heart;
    if (!heart || !speaker?.alive || now < heart.spiteAt) return;
    const hater = shuffled(feeling(game).filter((bot) => bot !== speaker && hates(game, bot, speaker) && hateOf(game, bot, speaker).vow && now >= hateOf(game, bot, speaker).spiteAt && !isClosed(bot, now)), game.life.random)[0];
    if (!hater || game.life.random() > 0.35) return;
    heart.spiteAt = now + 30_000;
    hateOf(game, hater, speaker).spiteAt = now + 70_000;
    later(game, "spite", now, 2_000, 5_000, { a: hater.id, b: speaker.id, keep: 20_000 });
  }
  // 투표에 찬성한다고 모두 앞에서 말했다.
  function backed(game, speaker, target, now) {
    const sides = game.life?.heart?.sides;
    if (!sides) return;
    if (!sides.has(target.id)) sides.set(target.id, new Map());
    sides.get(target.id).set(speaker.id, now);
  }
  function sided(game, bot, by, now) {
    if (!feels(game, bot) || !by || bot === by) return;
    calm(game, bot, by, 0.2);
    warm(game, bot, by, 0.18);
    const trust = trustOf(game, bot, by);
    trust.proof = Math.min(0.6, trust.proof + 0.1);
    if (!trust.thanked) { trust.thanked = true; later(game, "sided", now, 3_000, 6_000, { a: bot.id, b: by.id }); }
  }
  // 이웃이 떠났다. 아끼던 사람을 몰아 내보낸 이를 미워하고, 누군지 모르는 범인에게 화가 쌓인다.
  function fell(game, victim, now, how) {
    const { life } = game, { heart, random } = life, loved = (bot) => bondOf(game, bot, victim) + (bot.mind?.dear === victim.id ? 0.35 : 0);
    const grieving = feeling(game).filter((bot) => bot !== victim).sort((x, y) => loved(y) - loved(x));
    if (how === "wrong") {
      const spoke = new Map([...(game.accusers?.get(victim.id) || []), ...(heart.sides.get(victim.id) || [])].filter(([, at]) => now - at < 300_000));
      const blame = living(game).filter((player) => spoke.has(player.id)).sort((x, y) => Number(Boolean(heart.sides.get(victim.id)?.has(y.id))) - Number(Boolean(heart.sides.get(victim.id)?.has(x.id))));
      for (const bot of grieving.filter((item) => loved(item) > 0.15)) {
        const first = blame.find((player) => player !== bot);
        for (const player of blame) if (player !== bot) anger(game, bot, player, player === first ? 0.22 + loved(bot) * 0.5 : 0.06, now);
      }
    }
    if (how === "mafia") {
      const sore = grieving.filter((bot) => Number(heart.wrath.get(bot.id) || 0) >= 0.5).sort((x, y) => heart.wrath.get(y.id) - heart.wrath.get(x.id))[0];
      if (sore) later(game, "judged", now, 11_000, 16_000, { a: sore.id, v: victim.id, keep: 90_000 });
      heart.wrath.clear();
    }
    if (how === "killed") {
      for (const bot of grieving) heart.wrath.set(bot.id, Number(heart.wrath.get(bot.id) || 0) + 0.25 + Math.max(0, loved(bot)) * 0.5);
      const sore = grieving.find((bot) => heart.wrath.get(bot.id) >= 0.8 && !heart.cursed.has(bot.id) && !hates(game, bot, victim));
      if (sore && heart.cursed.size < 2) { heart.cursed.add(sore.id); later(game, "curse", now, 36_000, 50_000, { a: sore.id, v: victim.id, keep: 90_000 }); }
      // 살릴 수 있다고 말한 사람을 믿는 이가 부탁한다.
      if (!askFor(game, "revive", now, 11_000, 17_000, { v: victim.id }, loved) && random() < 0.4) askFor(game, "any", now, 20_000, 30_000, { v: victim.id });
    }
    // 미워하던 사람이 떠났다. 개운할 줄 알았는데 그렇지 않다.
    const hater = how === "mafia" ? null : grieving.filter((bot) => hates(game, bot, victim)).sort((x, y) => heatOf(game, y, victim) - heatOf(game, x, victim))[0];
    if (hater) later(game, "after", now, 22_000, 32_000, { a: hater.id, v: victim.id, keep: 90_000 });
  }

  /* ---------- 믿음 ---------- */
  function trustOf(game, a, b) {
    const { trusts } = game.life.heart, key = keyOf(a, b);
    // bar 는 그 사람의 첫인상이다. 같은 말을 들어도 누구 말이냐에 따라 다르게 들린다.
    if (!trusts.has(key)) trusts.set(key, { bar: between(0.3, 0.75, game.life.random), proof: 0, thanked: false });
    return trusts.get(key);
  }
  // 확인할 수 없는 말을 얼마나 믿는지. 0보다 크면 믿는다.
  function belief(game, bot, speaker) {
    if (!feels(game, bot) || !speaker || bot === speaker) return 0;
    const trust = trustOf(game, bot, speaker);
    return BotMind.patternOf(bot).faith + bondOf(game, bot, speaker) * 0.35 - heatOf(game, bot, speaker) * 0.6 + trust.proof - trust.bar;
  }
  function prove(game, a, b, amount) { const trust = trustOf(game, a, b); trust.proof = Math.max(-0.7, Math.min(0.6, trust.proof + amount)); }
  // 누가 제 일을 모두 앞에서 말했다. 한 사람이 그 자리에서 믿거나 의심한다.
  function claimed(game, speaker, kind, now) {
    const heart = game.life?.heart;
    if (!heart || !kind || !speaker?.alive) return;
    const before = heart.claims.get(speaker.id);
    if (before?.kind === kind) return;
    heart.claims.set(speaker.id, { kind, at: now });
    const listeners = shuffled(feeling(game).filter((bot) => bot !== speaker && !isClosed(bot, now)), game.life.random);
    // 전에 한 말과 다르면 누구에게나 덜 미더워진다.
    if (before) for (const bot of listeners) prove(game, bot, speaker, -0.35);
    if (listeners[0] && (!speaker.isBot || game.life.random() < 0.7)) later(game, "heard", now, 2_500, 5_000, { a: listeners[0].id, b: speaker.id, keep: 30_000 });
  }
  const claimants = (game, kind) => living(game).filter((player) => game.life.heart.claims.get(player.id)?.kind === kind);
  // 그 일을 한다고 말한 사람 가운데, 믿는 이가 있으면 가서 시킨다. 한 사람에게 같은 부탁은 한 번만 한다.
  function askFor(game, kind, now, from, to, more = {}, worth = () => 0) {
    const { heart } = game.life;
    for (const doer of shuffled(claimants(game, kind), game.life.random)) {
      if (heart.orders.some((order) => order.to === doer.id && order.what === kind && now - order.at < 600_000)) continue;
      const asker = feeling(game).filter((bot) => bot !== doer && bot.id !== more.m && !isClosed(bot, now) && belief(game, bot, doer) >= 0 && !hates(game, bot, doer)).sort((x, y) => worth(y) - worth(x) || belief(game, y, doer) - belief(game, x, doer))[0];
      if (!asker) continue;
      heart.orders.push({ what: kind, by: asker.id, to: doer.id, v: more.v || null, m: more.m || null, at: now, until: 0, state: "wait" });
      later(game, "order", now, from, to, { a: asker.id, b: doer.id, what: kind, keep: 40_000, ...more });
      return true;
    }
    return false;
  }
  const orderOf = (game, item) => game.life.heart.orders.find((order) => order.by === item.a && order.to === item.b && order.what === item.what);
  // 부탁을 들어줄 마음이 있는지. 정말 할 수 있는지와는 상관없이 정한다.
  function favor(game, bot, from, now) {
    if (!feels(game, bot) || !from) return null;
    if (hates(game, bot, from)) return "hated";
    const { favors } = game.life.heart, key = keyOf(bot, from), times = (favors.get(key) || []).filter((at) => now - at < 200_000);
    favors.set(key, [...times, now]);
    if (times.length < 2 || game.life.random() < bondOf(game, bot, from) * 0.6) return null;
    anger(game, bot, from, 0.12, now);
    return "tired";
  }
  function willing(game, bot, from) {
    const chance = 0.3 + BotMind.patternOf(bot).heed * 0.3 + bondOf(game, bot, from) * 0.4 + belief(game, bot, from) * 0.2;
    return game.life.random() < Math.max(0.1, Math.min(0.95, chance));
  }
  // 사람이 봇에게 할 수 있는 일을 시켰다. 대답을 돌려준다. 누구에게나 같은 말로 답하므로 대답만으로는 정체도 하는 일도 알 수 없다.
  function command(game, bot, from, what, target, now) {
    if (!feels(game, bot)) return null;
    const mood = favor(game, bot, from, now);
    if (mood) return { line: fresh(game.life, TRUST[mood]), yes: false };
    // 곁에 둔 사람을 가두라는 말은 듣지 않는다.
    const yes = willing(game, bot, from) && !(what === "lock" && (!target || bondOf(game, bot, target) > 0.3));
    if (yes) later(game, "do", now, 6_000, 11_000, { a: bot.id, what, target: target?.id || null, keep: 60_000 });
    return { line: fresh(game.life, yes ? TRUST.yes : TRUST.no), yes };
  }
  // 사람이 누구를 가두라고 모두 앞에서 말한 일. 갇힌 사람은 그 말을 기억한다.
  function called(game, from, what, target, now) { if (game.life?.heart && target) game.life.heart.calls.push({ by: from.id, what, target: target.id, at: now }); }
  // 사과. 크게 미워하면 한 번은 물리친다. 대답할 말이 없으면 null.
  function apology(game, bot, from) {
    if (!feels(game, bot) || heatOf(game, bot, from) < 0.15) return null;
    const hate = hateOf(game, bot, from);
    if (hate.heat >= VOW_AT && !hate.refused) { hate.refused = true; calm(game, bot, from, 0.15); return fresh(game.life, shapeOf(bot).refuse); }
    calm(game, bot, from, 0.45);
    warm(game, bot, from, 0.15);
    return fresh(game.life, TRUST.forgive);
  }

  /* ---------- 부탁한 곳에 다녀오기 ---------- */
  function promised(game, helper, requester, facility, now) { game.life?.heart?.promises.push({ by: helper.id, to: requester.id, facility, until: now + PROMISE_MS }); }
  function refusedFavor(game, requester, helper, now) { anger(game, requester, helper, 0.1, now); }
  function went(game, helper, facility, now) {
    const heart = game?.life?.heart, promise = heart?.promises.find((item) => item.by === helper.id && item.facility === facility), asker = promise && find(game, promise.to);
    if (!promise) return;
    heart.promises.splice(heart.promises.indexOf(promise), 1);
    if (!feels(game, asker) || !asker.alive) return;
    warm(game, asker, helper, 0.14);
    calm(game, asker, helper, 0.15);
    prove(game, asker, helper, 0.15);
    if (game.life.random() < 0.6) later(game, "done", now, 3_000, 6_000, { a: asker.id, b: helper.id });
  }

  /* ---------- 겪은 일 ---------- */
  // 능력에 당했다. 누가 했는지는 모르므로 곁에 보이던 사람을 탓한다. 여럿이면 가장 정이 없는 사람이라고 믿어 버린다.
  function harmed(game, bot, near, now) {
    if (!feels(game, bot) || !near.length) return;
    const culprit = [...near].sort((x, y) => bondOf(game, bot, x) - bondOf(game, bot, y))[0];
    anger(game, bot, culprit, near.length === 1 ? 0.22 : 0.12, now);
    if (near.length === 1) later(game, "hurt", now, 2_000, 4_000, { a: bot.id, b: culprit.id, keep: 30_000 });
  }
  // 모두가 볼 수 있는 것(살아 돌아온 사람, 갇힌 사람, 꺼졌다 켜진 불)만 보고 부탁이 지켜졌는지 안다.
  function watch(game, now) {
    const { life } = game, { heart } = life, dark = Number(game.powerActiveUntil || 0) > now, dry = Number(game.waterActiveUntil || 0) > now;
    if (dark !== heart.dark) {
      heart.dark = dark;
      for (const bot of feeling(game)) { weigh(game, bot, dark ? 0.05 : -0.05, now); if (dark) heart.wrath.set(bot.id, Number(heart.wrath.get(bot.id) || 0) + 0.05); }
      if (dark) askFor(game, "light", now, 4_000, 7_000);
      else deed(game, "light", null, now);
    }
    if (dry !== heart.dry) { heart.dry = dry; if (dry) for (const bot of feeling(game)) heart.wrath.set(bot.id, Number(heart.wrath.get(bot.id) || 0) + 0.05); }
    for (const player of game.players) {
      const locked = player.alive && Number(player.jailedUntil || 0) > now;
      if (locked && !heart.jailed.has(player.id)) { heart.jailed.add(player.id); deed(game, "lock", player, now); lockedUp(game, player, now); }
      if (!locked) heart.jailed.delete(player.id);
    }
    // 여럿이 한 사람을 의심하면, 붙잡아 둘 수 있다던 사람을 떠올린다.
    for (const [id, said] of game.accusers || []) {
      const target = find(game, id), lately = [...said].filter(([, at]) => now - at < 100_000);
      if (target?.alive && lately.length >= 2 && claimants(game, "lock").length) askFor(game, "lock", now, 4_000, 8_000, { m: id }, (bot) => Number(said.has(bot.id)));
    }
    for (const order of heart.orders) {
      if (order.state !== "asked" || now < order.until) continue;
      order.state = "over";
      const asker = find(game, order.by), doer = find(game, order.to);
      if (order.what === "any" || !asker?.alive || !doer?.alive) continue;
      // 기다렸지만 일어나지 않았다. 정말 못 했는지, 안 했는지, 거짓이었는지는 모른다.
      prove(game, asker, doer, -0.5);
      for (const bot of feeling(game)) if (bot !== asker && bot !== doer) prove(game, bot, doer, -0.12);
      anger(game, asker, doer, order.what === "revive" ? 0.32 : 0.18, now);
      later(game, "broken", now, 1_000, 3_000, { a: asker.id, b: doer.id, keep: 60_000 });
    }
    for (const promise of [...heart.promises]) {
      if (now < promise.until) continue;
      heart.promises.splice(heart.promises.indexOf(promise), 1);
      const asker = find(game, promise.to), helper = find(game, promise.by);
      if (!feels(game, asker) || !asker.alive || !helper?.alive) continue;
      anger(game, asker, helper, 0.18, now);
      later(game, "undone", now, 1_000, 3_000, { a: asker.id, b: helper.id, f: promise.facility, keep: 60_000 });
    }
  }
  function deed(game, kind, target, now) {
    const { heart } = game.life, order = heart.orders.find((item) => item.what === kind && ["wait", "asked"].includes(item.state) && (kind === "light" || item.v === target?.id || item.m === target?.id));
    for (const doer of claimants(game, kind)) for (const bot of feeling(game)) if (bot !== doer && belief(game, bot, doer) >= 0) { prove(game, bot, doer, 0.2); warm(game, bot, doer, 0.1); }
    if (order) {
      const asked = order.state === "asked", asker = find(game, order.by), doer = find(game, order.to);
      order.state = "over";
      if (asked && asker?.alive && doer?.alive) { prove(game, asker, doer, 0.4); warm(game, asker, doer, 0.25); calm(game, asker, doer, 0.4); later(game, "kept", now, 5_000, 9_000, { a: asker.id, b: doer.id, keep: 60_000 }); return; }
    }
    // 시킨 적이 없어도, 그 일을 한다던 사람이 해 준 것이라고 믿는다.
    if (kind === "lock") return;
    const doer = claimants(game, kind)[0], friend = doer && feeling(game).filter((bot) => bot !== doer && belief(game, bot, doer) >= 0).sort((x, y) => (target ? bondOf(game, y, target) - bondOf(game, x, target) : 0))[0];
    if (friend && game.life.random() < (kind === "revive" ? 0.9 : 0.5)) later(game, "credit", now, 6_000, 10_000, { a: friend.id, b: doer.id });
  }
  const revived = (game, back, now) => deed(game, "revive", back, now);
  function lockedUp(game, player, now) {
    if (!feels(game, player)) return;
    const { heart } = game.life, call = [...heart.calls.filter((item) => item.what === "lock" && item.target === player.id && now - item.at < 120_000).map((item) => item.by), ...heart.orders.filter((item) => item.what === "lock" && item.m === player.id).map((item) => item.by)][0];
    const by = call && find(game, call);
    if (!by?.alive || by === player) return;
    anger(game, player, by, 0.34, now); later(game, "locked", now, player.jailedUntil - now + 2_000, player.jailedUntil - now + 5_000, { a: player.id, b: by.id, keep: 90_000 });
  }

  /* ---------- 때가 된 말 ---------- */
  // 이 파일이 맡은 일이면 true/false, 아니면 undefined.
  function run(game, item, now, api, speak) {
    const { life } = game, { heart } = life, a = find(game, item.a), b = item.b ? find(game, item.b) : null, v = item.v ? find(game, item.v) : null;
    const say = (bot, lines, slots = {}) => speak(bot, Array.isArray(lines) ? fresh(life, lines) : lines, slots);
    const pair = a?.alive && b?.alive && !isClosed(a, now);
    switch (item.kind) {
      // 무슨 일을 하는지 묻는다. 대답이 참인지는 아무도 모른다.
      case "askwork": {
        const asker = shuffled(feeling(game).filter((bot) => !isClosed(bot, now)), life.random)[0];
        const other = asker && shuffled(living(game).filter((player) => player !== asker && !player.disconnected && !heart.claims.has(player.id) && !heart.asked.has(player.id) && !hates(game, asker, player)), life.random).sort((x, y) => Number(Boolean(x.isBot)) - Number(Boolean(y.isBot)) || 0)[life.random() < 0.3 ? 0 : 1];
        if (!other) return false;
        heart.asked.set(other.id, now);
        if (other.isBot) later(game, "tellwork", now, 3_500, 6_000, { a: other.id, keep: 30_000 });
        return say(asker, ASK_WORK, { n: other.nickname });
      }
      case "tellwork": if (a?.alive && api.work) api.work(a); return false;
      case "seed": return pair && hates(game, a, b) ? say(a, shapeOf(a).seed, { n: b.nickname }) : false;
      case "vow": {
        if (!pair || heatOf(game, a, b) < VOW_AT) return false;
        later(game, "gossip", now, 25_000, 50_000, { a: a.id, b: b.id, keep: 90_000 });
        return say(a, VOW[a.castId] || shapeOf(a).vow, { n: b.nickname });
      }
      case "spite": return pair && hates(game, a, b) ? say(a, shapeOf(a).spite, { n: b.nickname }) : false;
      case "gossip": {
        const friend = pair && hates(game, a, b) ? shuffled(bots(game).filter((bot) => bot !== a && bot !== b && !hates(game, a, bot)), life.random).sort((x, y) => bondOf(game, a, y) - bondOf(game, a, x))[0] : null;
        if (!friend) return false;
        // 확인할 수 없는 험담이다. 말한 사람을 믿는 만큼만 번진다.
        if (feels(game, friend) && belief(game, friend, a) >= 0) { anger(game, friend, b, 0.1, now); warm(game, friend, a, 0.05); } else warm(game, friend, a, -0.05);
        return say(a, shapeOf(a).gossip, { n: b.nickname, m: friend.nickname });
      }
      case "after": return a?.alive && v && !v.alive ? say(a, shapeOf(a).after, { v: v.nickname }) : false;
      case "curse": return a?.alive ? say(a, shapeOf(a).curse, { v: v?.nickname || "" }) : false;
      case "judged": return a?.alive ? say(a, shapeOf(a).judged, { v: v?.nickname || "" }) : false;
      case "heard": {
        if (!pair) return false;
        const sure = belief(game, a, b) >= 0;
        if (sure) warm(game, a, b, 0.05);
        return say(a, sure ? TRUST.believe : TRUST.doubt, { n: b.nickname });
      }
      case "order": {
        const order = orderOf(game, item), m = item.m ? find(game, item.m) : null;
        if (!order || order.state !== "wait") return false;
        if (!pair || v?.alive || m && !m.alive || item.what === "light" && !heart.dark) { order.state = "over"; return false; }
        Object.assign(order, { state: "asked", until: now + ASK_MS });
        if (b.isBot) later(game, "reply", now, 4_000, 7_000, { a: b.id, b: a.id, what: item.what, v: item.v, m: item.m, keep: 40_000 });
        return say(a, TRUST[item.what], { n: b.nickname, v: v?.nickname || "", m: m?.nickname || "" });
      }
      case "reply": {
        if (!a?.alive || !b || isClosed(a, now)) return false;
        const order = heart.orders.find((entry) => entry.by === b.id && entry.to === a.id && entry.what === item.what && entry.state === "asked"), hated = hates(game, a, b), yes = !hated && (!hasOwn(a) || willing(game, a, b));
        if (yes) later(game, "do", now, 5_000, 9_000, { a: a.id, what: item.what, target: item.v || item.m || null, keep: 60_000 });
        else { if (order) order.state = "over"; anger(game, b, a, 0.12, now); }
        return say(a, hated ? TRUST.hated : yes ? TRUST.yes : TRUST.no, { n: b.nickname });
      }
      case "do": if (a?.alive && api.use) api.use(a, item.what, item.target ? find(game, item.target) : null); return false;
      case "hurt": case "locked": case "broken": case "kept": case "credit": case "done": case "sided":
        return pair ? say(a, TRUST[item.kind], { n: b.nickname }) : false;
      case "undone": return pair ? say(a, TRUST.undone, { n: b.nickname, f: game.facilities?.[item.f]?.name || "" }) : false;
      default: return undefined;
    }
  }
  // 크게 미워하는 사람에게 하는 사과는 물리친다.
  function refusal(game, a, b) {
    if (heatOf(game, b, a) < VOW_AT || !hasOwn(b)) return null;
    hateOf(game, b, a).refused = true;
    calm(game, b, a, 0.1);
    return { id: `refusal:${a.id}:${b.id}`, when: "refusal", turns: [[0, pick(TRUST.sorry, game.life.random)], [1, fresh(game.life, shapeOf(b).refuse)]], give: 0 };
  }

  return { open, heatOf, hates, apart, anger, calm, overheard, begin, backed, sided, fell, belief, claimed, favor, command, called, apology, promised, refusedFavor, went, harmed, revived, watch, run, refusal, kindOfWork };
};
