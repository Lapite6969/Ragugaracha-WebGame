"use strict";
// 보스와의 한 판. 기술 하나가 한 판이고, 판마다 주인공이 고르거나, 외우거나, 달리거나, 참는다.
// 사람을 멈춰 세우는 일은 하지 않는다. 이기면 얻는 것이 있고, 지면 잃는 것이 있다. 판의 내용은 boss-arts.js 에 있다.
//
// 글은 모두 { t: "한국어|English|日本語", v: [값, …] } 이고, t 안의 {0} 자리에 값이 들어간다.
// 값은 숫자나 { n: 이름 }, { p: 칸 이름 }, { w: 게임 낱말 }, 또 다른 글이다. 화면이 스타일에 맞는 말로 바꿔 적는다.
module.exports = function makeBossRound(engine) {
  const { WORLD_SIZE, distanceBetween: far, livingPlayers, isHidden, isJailed, inStation, clampToWorld, randomPointAround: around, shuffle, relocate, stopBuildings, storyDark, sight, post, say, snapshotIntervalMs,
    makeId, locationLabel, routeTo, gainCoin } = engine;
  // 아래 끝은 들어가고 위 끝은 들어가지 않는 아무 정수
  const randomInt = (from, to) => from + Math.floor(Math.random() * (to - from));
  const S = 1_000, READY_KEYS = ["jobReadyAt", "agitatorReadyAt", "socialDeleteReadyAt", "powerWorkerHackReadyAt", "transitStopReadyAt", "collectReadyAt", "summonReadyAt"];
  const words = (t, ...v) => ({ t, v });
  const name = (player) => ({ n: player.nickname }), place = (point) => ({ p: locationLabel(point) }), word = (w) => ({ w });
  const pick = (list) => shuffle(list)[0];
  const edge = (value) => Math.min(value, WORLD_SIZE - 1);
  const inZone = (point, zone) => point.x >= zone.x && edge(point.x) < zone.x + zone.w && point.y >= zone.y && edge(point.y) < zone.y + zone.h;
  const square = (center, half) => { const x = Math.max(0, center.x - half), y = Math.max(0, center.y - half); return { x, y, w: Math.min(WORLD_SIZE, center.x + half) - x, h: Math.min(WORLD_SIZE, center.y + half) - y }; };
  const lastSpot = (player) => player.positionHistory?.at(-1)?.position || player.position;
  const DOUBTS = ["{0}님, 아까부터 조금 이상하지 않아요?|Isn't {0} acting a little strange?|{0}さん、さっきから少し変じゃない？", "저는 {0}님이 마음에 걸려요.|Something about {0} bothers me.|私は{0}さんが気になる。", "{0}님 말이 자꾸 달라지는 것 같아요.|{0}'s story keeps changing.|{0}さんの話、少しずつ変わってる気がする。"];

  // 지면 잃는 것. 돌려주는 글이 결과에 함께 적힌다.
  const HARMS = {
    coin(r) {
      if (!Number(r.hero.coins || 0)) return HARMS.drain(r, 30);
      r.hero.coins -= 1;
      return words("코인 1개를 잃었습니다.|You lost 1 coin.|コインを1枚失いました。");
    },
    drain(r, seconds) {
      for (const key of READY_KEYS) r.hero[key] = Math.max(Number(r.hero[key] || 0), r.now) + seconds * S;
      return words("내 직업 능력을 {0}초 동안 쓸 수 없습니다.|You can't use your job ability for {0} seconds.|自分の職業能力を{0}秒間使えません。", seconds);
    },
    hunt(r) {
      sight(r.boss, r.hero, r.now);
      if (r.boss.role === "mafia") for (const key of ["assassinationReadyAt", "botNextAssassinationAt"]) r.boss[key] = Math.min(Number(r.boss[key] || 0), r.now);
      return words("보스가 내 위치를 알아냈습니다. 다른 사람 곁으로 가세요.|The boss knows where you are. Get close to other people.|ボスに居場所を知られました。ほかの人のそばへ行ってください。");
    },
    hush(r, seconds) {
      r.game.recordsOffUntil = Math.max(Number(r.game.recordsOffUntil || 0), r.now + seconds * S);
      return words("{0}초 동안 아무의 위치 기록도 남지 않습니다.|Nobody's location is recorded for {0} seconds.|{0}秒間、誰の位置記録も残りません。", seconds);
    },
    dark(r, seconds) {
      storyDark(r.game, seconds * S, r.now);
      return words("{0}초 동안 멀리 있는 사람이 보이지 않습니다.|You can't see people far away for {0} seconds.|{0}秒間、遠くの人が見えません。", seconds);
    },
    close(r, seconds) {
      stopBuildings(r.game, r.now + seconds * S);
      return words("{0}초 동안 모든 건물이 문을 닫습니다.|Every building is closed for {0} seconds.|{0}秒間、すべての建物が閉まります。", seconds);
    },
    mask(r, seconds) {
      r.game.guises = { ids: r.people.filter((player) => player !== r.hero).map((player) => player.id), until: r.now + seconds * S };
      return words("{0}초 동안 모두의 이름이 가려집니다.|Everyone's name is hidden for {0} seconds.|{0}秒間、全員の名前が隠れます。", seconds);
    },
    mute(r, seconds) {
      r.game.mutedUntil = Math.max(Number(r.game.mutedUntil || 0), r.now + seconds * S);
      return words("{0}초 동안 아무도 채팅을 할 수 없습니다.|Nobody can chat for {0} seconds.|{0}秒間、誰もチャットできません。", seconds);
    },
    longer(r, seconds) {
      r.game.endsAt += seconds * S;
      return words("버텨야 하는 시간이 {0}초 늘었습니다.|You must hold out {0} seconds longer.|耐える時間が{0}秒延びました。", seconds);
    },
    doubt(r, seconds, who = r.hero) {
      (r.game.artDoubts ||= new Map()).set(who.id, r.now + seconds * S);
      const talker = pick(r.people.filter((player) => player.isBot && player !== who && player !== r.boss && player.alive));
      if (talker) say(r.game, talker, pick(DOUBTS).replaceAll("{0}", who.nickname), r.now);
      return who === r.hero ? words("{0}초 동안 모두가 나를 의심합니다.|Everyone suspects you for {0} seconds.|{0}秒間、みんなが自分を疑います。", seconds)
        : words("{1}초 동안 모두가 {0}님을 의심합니다.|Everyone suspects {0} for {1} seconds.|{1}秒間、みんなが{0}さんを疑います。", name(who), seconds);
    },
    novote(r, ids = [r.hero.id]) {
      r.game.lostVotes = new Set([...(r.game.lostVotes || []), ...ids]);
      return ids.includes(r.hero.id) ? words("다음 투표에서 내 표는 세지 않습니다.|Your vote won't count in the next vote.|次の投票で自分の票は数えられません。") : null;
    },
    scatter(r) {
      relocate(r.hero, around(r.hero.position, 900, 1_400), r.now);
      r.hero.safeUntil = Math.max(Number(r.hero.safeUntil || 0), r.now + 6 * S);
      return words("멀리 날아가 {0} 쪽에 떨어졌습니다.|You were thrown far away, to {0}.|遠くへ飛ばされ、{0}のほうに落ちました。", place(r.hero.position));
    },
    seen(r) {
      r.recordOne(r.hero);
      post(r.room, "이 자리에 누가 있습니다.|Someone is right here.|この場所に誰かがいます。", r.hero.position, r.now);
      return words("내 자리가 모두에게 알려졌습니다.|Everyone was told where you are.|自分の居場所がみんなに知らされました。");
    },
    blood(r, amount) {
      r.hero.bloodRisk = Math.min(100, Number(r.hero.bloodRisk || 0) + amount);
      return words("옷의 혈흔이 {0}% 늘었습니다. 화장실에서 씻으세요.|The blood on your clothes went up by {0}%. Wash it off in a restroom.|服の血痕が{0}%増えました。お手洗いで洗ってください。", amount);
    },
    slow(r, seconds) {
      r.hero.assassinationReadyAt = Math.max(Number(r.hero.assassinationReadyAt || 0), r.now) + seconds * S;
      return words("암살을 {0}초 더 기다려야 합니다.|You must wait {0} more seconds to assassinate.|暗殺まであと{0}秒待たなければなりません。", seconds);
    },
  };
  // 이기면 얻는 것
  const GIFTS = {
    coin(r) { gainCoin(r.hero, null, r.now); return words("코인 1개를 얻었습니다.|You got 1 coin.|コインを1枚得ました。"); },
    ready(r) {
      for (const key of READY_KEYS) if (Number(r.hero[key] || 0) > r.now) r.hero[key] = r.now;
      return r.hero.jobId === "civilian" ? GIFTS.coin(r) : words("내 직업 능력을 바로 다시 쓸 수 있습니다.|Your job ability is ready again.|自分の職業能力をすぐにまた使えます。");
    },
    shield(r, seconds) {
      r.hero.safeUntil = Math.max(Number(r.hero.safeUntil || 0), r.now + seconds * S);
      return words("{0}초 동안 아무도 나를 해치지 못합니다.|Nobody can harm you for {0} seconds.|{0}秒間、誰にも襲われません。", seconds);
    },
    shorter(r, seconds) {
      r.game.endsAt = Math.max(r.now + 60 * S, r.game.endsAt - seconds * S);
      return words("버텨야 하는 시간이 {0}초 줄었습니다.|You need to hold out {0} seconds less.|耐える時間が{0}秒縮みました。", seconds);
    },
    // 브론즈와 실버 보스만 준다. 둘 가운데 한 명은 반드시 보스다.
    two(r) {
      const other = pick(r.people.filter((player) => player.alive && player !== r.boss && player !== r.hero));
      if (!other) return GIFTS.coin(r);
      const pair = shuffle([r.boss, other]);
      r.found = pair.map((player) => player.id);
      return words("두 사람 가운데 한 명이 보스입니다: {0}, {1}|One of these two is the boss: {0}, {1}|次の二人のどちらかがボスです：{0}、{1}", ...pair.map(name));
    },
    quick(r) { r.hero.assassinationReadyAt = Math.min(Number(r.hero.assassinationReadyAt || 0), r.now); return words("바로 암살할 수 있습니다.|You can assassinate right away.|すぐに暗殺できます。"); },
    clean(r, amount) { r.hero.bloodRisk = Math.max(0, Number(r.hero.bloodRisk || 0) - amount); return words("옷의 혈흔이 {0}% 줄었습니다.|The blood on your clothes went down by {0}%.|服の血痕が{0}%減りました。", amount); },
    doubt: HARMS.doubt,
  };

  class Round {
    constructor({ room, game, boss, hero, others, now, power, hard = false }) {
      Object.assign(this, { room, game, boss, hero, others, now, power, hard, people: [boss, ...others], steps: [], watch: null, question: null, aim: null, over: false, found: null, from: now });
      this.view = { id: makeId("art"), at: now, from: now, turn: 0, spots: [], names: [], zones: [], order: null, note: null, ask: null, meter: null, result: null };
    }
    // 나를 뺀 모두. 보스도 들어 있다.
    get bots() { return this.people.filter((player) => player !== this.hero && player.alive); }
    get onAuto() { return this.hero.isBot || this.hero.controlMode === "beginner"; }
    show(patch) {
      if (patch.spots) patch = { ...patch, spots: patch.spots.map((point) => ({ x: Math.round(point.x), y: Math.round(point.y), location: locationLabel(point) })) };
      Object.assign(this.view, patch);
    }
    turn() { this.view.turn += 1; this.view.at = this.now; }
    order(t, ...v) { this.show({ order: words(t, ...v) }); }
    note(t, ...v) { this.show({ note: t ? words(t, ...v) : null }); }
    // 막대. kind: time 남은 시간, heat 온도(low~high 가 알맞은 데), 없으면 그냥 남은 것
    meter(now, of, kind = "", low = 0, high = 0) { this.show({ meter: of ? { now: Math.max(0, Math.round(now)), of, kind, ...(high ? { low, high } : {}) } : null }); }
    // 판이 끝난 뒤에도 지도에 남길 자리
    mark(point) { this.kept = { spots: [point], zones: [] }; }
    after(seconds, run) { this.steps.push({ at: this.now + seconds * S, run }); this.steps.sort((a, b) => a.at - b.at); }
    // 물음. 고른 것을 done 에 넘긴다. 시간이 지나면 null 을 넘긴다. right 는 AUTO 가 참고하는 좋은 답이다.
    // many: 여러 개를 고르는 물음, scene: 화면에서 움직이는 그림(고르는 대신 누른 때를 재기도 한다)
    ask(text, options, seconds, done, { right = 0, many = 1, repeat = false, scene = null, value = false, patient = false } = {}) {
      // 처음 보는 기술의 첫 물음은 읽을 시간을 더 준다.
      const until = this.now + (seconds + (this.power === 1 && !this.asked && !patient ? 6 : 0)) * S;
      this.asked = true;
      this.question = { id: makeId("ask"), at: this.now, until, right, many, repeat, value, patient, count: options.length, done };
      this.show({ ask: { id: this.question.id, text, options, at: this.now, until, many, repeat, value, scene } });
      // 물음에 답하는 동안에는 지도를 볼 수 없으므로 아무도 해치지 못하게 한다.
      if (this.hero.role === "citizen") this.hero.safeUntil = Math.max(Number(this.hero.safeUntil || 0), until + 2 * S);
      this.turn();
    }
    answer(id, given, at) {
      const q = this.question;
      if (!q || q.id !== id || this.over) return false;
      const whole = (value) => Number.isInteger(value) && value >= 0 && value < q.count;
      if (q.value ? !(typeof given === "number" && Number.isFinite(given)) : q.many > 1 ? !(Array.isArray(given) && given.length === q.many && given.every(whole) && (q.repeat || new Set(given).size === given.length)) : !whole(given)) return false;
      this.now = at;
      this.settle(given);
      return true;
    }
    settle(given) {
      const { done } = this.question;
      this.question = null;
      this.show({ ask: null });
      done(given);
    }
    // 가야 할 곳. 제때 가까이 가면 pass, 늦으면 fail.
    reach(point, radius, seconds, pass, fail, { mark = true } = {}) {
      const until = this.now + seconds * S;
      this.aim = () => point;
      if (mark) this.show({ spots: [point] });
      this.turn();
      this.watch = () => {
        this.meter((until - this.now) / S, seconds, "time");
        if (far(this.hero.position, point) <= radius) { this.calm(); pass(); }
        else if (this.now >= until) { this.calm(); fail(); }
      };
    }
    calm() { this.watch = null; this.aim = null; this.meter(0, 0); }
    // 그 거리를 걸어갈 수 있는 넉넉한 시간(초). 버스는 1초에 50m 를 간다.
    pace(meters, spare = 12) { return Math.ceil(spare + meters / 50 * 1.3); }
    recordOne(player, position = player.position) {
      const history = player.positionHistory ||= [], last = history[history.length - 1];
      if (player.illusion?.shown) player.illusion = null;
      history.push({ at: Math.max(this.now, Number(last?.at || 0) + 1), position: { ...position } });
      if (history.length > 32) history.splice(0, history.length - 32);
      player.nextLocationSnapshotAt = this.now + snapshotIntervalMs(this.game.players, player);
    }
    record(people = livingPlayers(this.game)) { for (const player of people) if (!isHidden(player, this.now) && !inStation(player, this.now)) this.recordOne(player); }
    // 남을 옮긴다. 옮겨진 사람은 바로 옆에서 당하지 않게 잠깐 지켜 준다.
    send(player, point, safe = 8) {
      relocate(player, clampToWorld(point), this.now);
      if (player.role === "citizen") player.safeUntil = Math.max(Number(player.safeUntil || 0), this.now + safe * S);
    }
    // 골드부터는 잃는 것이 더 크고 얻는 것이 더 작다.
    scaled(rest, times) { return this.hard && typeof rest[0] === "number" ? [Math.max(5, Math.round(rest[0] * times / 5) * 5), ...rest.slice(1)] : rest; }
    harm(kind, ...rest) { return HARMS[kind](this, ...this.scaled(rest, 1.5)); }
    gift(kind, ...rest) { return GIFTS[kind](this, ...(["shield", "shorter"].includes(kind) ? this.scaled(rest, .5) : rest)); }
    // 골드부터는 지면 보스가 바로 다시 움직인다.
    rush() {
      if (!this.hard || this.boss.role !== "mafia" || this.hero.role !== "citizen") return null;
      for (const key of ["assassinationReadyAt", "botNextAssassinationAt"]) this.boss[key] = Math.min(Number(this.boss[key] || 0), this.now);
      return words("보스가 바로 다시 암살할 수 있습니다.|The boss can assassinate again right away.|ボスがすぐにまた暗殺できます。");
    }
    // 판을 끝낸다. 결과 글 아래에 얻거나 잃은 것을 한 줄씩 적는다.
    end(good, text, lines) {
      if (this.over) return;
      this.calm();
      Object.assign(this, { over: true, steps: [], question: null });
      this.show({ spots: [], zones: [], ...(this.kept || {}), names: [], ask: null, order: null, note: null, result: { good, text, lines: lines.filter(Boolean).slice(0, 3) } });
      this.turn();
    }
    win(text, ...gifts) { this.end(true, typeof text === "string" ? words(text) : text, gifts.map((gift) => typeof gift === "string" ? this.gift(gift) : Array.isArray(gift) ? this.gift(...gift) : gift)); }
    lose(text, ...harms) { this.end(false, typeof text === "string" ? words(text) : text, [...harms.map((harm) => typeof harm === "string" ? this.harm(harm) : Array.isArray(harm) ? this.harm(...harm) : harm), this.rush()]); }
    // 이기고 지는 것이 아니라 내가 고른 대로 되는 기술의 끝
    settleWith(text, ...lines) { this.end(null, typeof text === "string" ? words(text) : text, lines); }
    // 투표하는 동안 멈췄던 만큼 미룬다.
    hold(ms) {
      for (const step of this.steps) step.at += ms;
      if (this.question) { this.question.until += ms; this.question.at += ms; this.view.ask.until += ms; }
    }
    tick(at) {
      if (this.over) return false;
      const before = this.now;
      this.now = at;
      if (!this.hero.alive) { this.end(false, words("보스의 기술이 지나갔습니다.|The boss's move has passed.|ボスの技が過ぎ去りました。"), []); return true; }
      let ran = false;
      if (this.question && this.onAuto && !this.question.patient && at - this.question.at >= 3 * S) { this.settle(this.guess()); ran = true; }
      else if (this.question && at >= this.question.until) { this.settle(null); ran = true; }
      while (!this.over && this.steps.length && this.steps[0].at <= at) { this.steps.shift().run(); ran = true; }
      if (!this.over && this.watch) { this.watch((at - before) / S); ran = true; }
      if (!this.over && this.hero.isBot && this.aim) { const goal = this.aim(); if (goal) routeTo(this.game, this.hero, goal, at); }
      return ran;
    }
    // AUTO 는 브론즈만큼만 맞힌다.
    guess() {
      const q = this.question, lucky = Math.random() < 0.6;
      if (q.value || lucky) return q.value && !lucky ? q.right * 0.4 : q.right;
      return q.many > 1 ? Array.from({ length: q.many }, (_, index) => q.repeat ? randomInt(0, q.count) : index) : randomInt(0, q.count);
    }
  }
  // 판이 끝나거나 보스가 쓰러지면 남은 흔적을 치운다.
  function clear(game) {
    Object.assign(game, { guises: null, recordsOffUntil: 0, mutedUntil: 0 });
    game.artDoubts?.clear();
    game.watchedCells = (game.watchedCells || []).filter((cell) => !cell.art);
    game.golds = (game.golds || []).filter((gold) => !gold.art);
    for (const player of game.players) if (player.artAway) { player.artAway = false; player.stationUntil = 0; }
  }
  return { Round, clear, words, name, place, word, pick, far, around, shuffle, randomInt, inZone, square, lastSpot, isJailed, inStation, livingPlayers, S };
};
