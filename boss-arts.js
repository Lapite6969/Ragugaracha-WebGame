"use strict";
// 보스 57명의 고유 기술. 이름과 설명은 story-words.js 의 ARTS 에 있다. 57명의 원리는 모두 다르다.
// 브론즈와 실버 보스(4편, 8편)의 기술에는 배우는 사람을 위한 빈틈이 있다. 글은 HOLES 에 있고, 거리와 시간이 늘 맞아야 한다.
// 골드 보스부터는 빈틈이 없다. 기술은 되풀이할수록 세지고, 피하지 못하면 붙잡힌다. 누가 썼는지는 기록으로 드러나지 않는다.
// bot-engine.test.js 가 빈틈의 글과 실제가 맞는지, 그리고 빈틈 없는 기술에서 보스가 도드라지지 않는지를 잰다.
//
// 기술은 { spots, names, link, zones, later } 를 돌려준다. 지금 쓸 수 없으면 null 을 돌려주고, 조금 뒤에 다시 해 본다.
// spots: 화면에 적고 지도에 표시할 자리, names: 화면에 적을 이름(배열 안의 배열은 한 묶음), link: 이름 사이에 넣을 글자,
// zones: 지도에 칠할 네모 { x, y, w, h }, later: [[몇 ms 뒤, (그때, show) => 할 일], …]. show 로 화면의 자리와 이름을 바꾼다.
module.exports = function makeBossArts(engine) {
  const { WORLD_SIZE, distanceBetween: far, livingPlayers, isHidden, isJailed, inStation, worldRegion, pointInRegion, pointInCells, cellCenter, clampToWorld, randomPointAround: around, randomInt, shuffle, relocate, stopTransit,
    sealGround, shiftTiles, storyDark, stopBuildings, lastScene, tellPlayer, sight, say, post, calledIn, snapshotIntervalMs, makeId, TILE_SHUFFLE_MS } = engine;
  const SAFE_MS = 12_000, CELLS = WORLD_SIZE / 500;

  const pick = (people) => shuffle(people)[0] || null;
  const nearest = (people, point) => [...people].sort((a, b) => far(a.position, point) - far(b.position, point));
  // 사람이 직접 하는 주인공은 되도록 끌고 다니지 않는다.
  const bots = (others, hero) => others.filter((player) => player !== hero);
  const called = (people) => people.filter(Boolean).map((player) => player.nickname);
  // 옮겨진 사람은 바로 옆에서 당하지 않게 잠깐 지켜 준다.
  function send(player, point, now, text = "", safe = SAFE_MS) {
    relocate(player, point, now);
    if (player.role === "citizen") player.safeUntil = Math.max(Number(player.safeUntil || 0), now + safe);
    if (text) tellPlayer(player, text, now);
  }
  function hold(game, player, until, now, text = "") {
    if (player.transit) stopTransit(game, player, now);
    player.rootedUntil = Math.max(Number(player.rootedUntil || 0), until);
    if (text) tellPlayer(player, text, now, true);
  }
  function recordOne(game, player, now, position = player.position) {
    const history = player.positionHistory ||= [], last = history[history.length - 1];
    if (player.illusion?.shown) player.illusion = null;
    history.push({ at: Math.max(now, Number(last?.at || 0) + 1), position: { ...position } });
    if (history.length > 32) history.splice(0, history.length - 32);
    player.nextLocationSnapshotAt = now + snapshotIntervalMs(game.players, player);
  }
  function record(game, now, places = new Map(), without = []) {
    for (const player of livingPlayers(game)) if (!isHidden(player, now) && !inStation(player, now) && !without.includes(player)) recordOne(game, player, now, places.get(player.id));
  }
  const every = (step, until, run) => Array.from({ length: Math.floor(until / step) }, (_, index) => [step * (index + 1), run]);
  const blow = (player) => around(player.position, 800, 1_300);
  // ----- 골드 보스부터 쓰는 기술의 도구. 이 기술들은 보스가 누구인지 드러내지 않는다. 보스도 모두와 똑같이 겪고, 기록은 함께 바뀌거나 함께 끊긴다. -----
  // power 는 이번이 몇 번째 쓰는 기술인지(1~3)다. 되풀이할수록 세진다.
  const again = (power, step, run, most = 3) => Array.from({ length: Math.min(most, power + 1) - 1 }, (_, index) => [step * (index + 1), run]);
  // 지도 맨 끝에 선 사람도 그 끝에 닿은 칸 안에 있는 것이다.
  const edge = (value) => Math.min(value, WORLD_SIZE - 1);
  const inZone = (point, zone) => point.x >= zone.x && edge(point.x) < zone.x + zone.w && point.y >= zone.y && edge(point.y) < zone.y + zone.h;
  function square(center, half) { const x = Math.max(0, center.x - half), y = Math.max(0, center.y - half); return { x, y, w: Math.min(WORLD_SIZE, center.x + half) - x, h: Math.min(WORLD_SIZE, center.y + half) - y }; }
  // 봇은 셋 가운데 둘쯤이 스스로 피한다. 사람은 피하지 않으면 반드시 걸린다.
  const struck = (people, hero, hit) => people.filter((player) => player.alive && hit(player) && (player === hero || Math.random() < 0.35));
  const shove = (boss, player, point, now, text = "") => player === boss ? relocate(boss, point, now) : send(player, point, now, text, 5_000);
  // 한동안 아무의 기록도 남지 않는다.
  function hush(game, now, lasts) { game.recordsOffUntil = Math.max(Number(game.recordsOffUntil || 0), now + lasts); }
  // 사람들이 흩어진 직후에는 새 자리가 기록에 남지 않는다. 옮겨진 자리를 바로 알려 주면 흩어 놓은 뜻이 없다.
  const blur = (game, now) => hush(game, now, 20_000);
  // 마피아인 보스는 쉬지 않고 바로 다시 암살할 수 있다.
  function strike(boss, now) { if (boss.role === "mafia") for (const key of ["assassinationReadyAt", "botNextAssassinationAt"]) boss[key] = Math.min(Number(boss[key] || 0), now); }
  // 터진 사람은 멀리 날아간다. 주인공은 잠깐 움직이지도 못한다.
  function burst(game, boss, hero, people, now, text, lasts) {
    for (const player of people) if (player.alive) { shove(boss, player, blow(player), now, text); if (player === hero) hold(game, hero, now + lasts, now); }
    if (people.length) blur(game, now);
  }
  // 칸 안의 아무 자리
  const within = (zone) => ({ x: Math.round(zone.x + 20 + Math.random() * (zone.w - 40)), y: Math.round(zone.y + 20 + Math.random() * (zone.h - 40)) });
  // 피하지 못한 주인공은 붙잡히고, 그 자리를 보스가 안다.
  function caught(game, boss, hero, now, power, text) { hold(game, hero, now + 6_000 + power * 2_000, now, text); sight(boss, hero, now); strike(boss, now); }
  const LIES = ["범인을 봤어요! 여기예요!|I saw the killer! Over here!|犯人を見ました！ここです！", "여기 사람이 쓰러져 있어요!|Someone is down over here!|ここに人が倒れています！", "방금 누가 칼을 들고 뛰어갔어요!|Someone just ran past with a knife!|今、誰かがナイフを持って走っていきました！", "도망쳐요! 바로 뒤에 있어요!|Run! They're right behind you!|逃げて！すぐ後ろにいます！"];
  const REPLIES = [
    "편지 받았어. 나 여기 있어.|Got your letter. I'm here.|手紙、受け取ったよ。ここにいるよ。", "답장이야. 잘 지내?|Here's my reply. How are you?|返事だよ。元気？", "읽었어. 고마워.|I read it. Thank you.|読んだよ。ありがとう。", "늦어서 미안. 답장할게.|Sorry I'm late. Here's my reply.|遅くなってごめん。返事するね。",
    "예쁜 편지네.|What a pretty letter.|きれいな手紙だね。", "답장 쓰는 거 오랜만이다.|It's been a while since I wrote back.|返事を書くの、久しぶり。", "나도 답장 보내.|Sending mine too.|私も返事を送るね。", "편지라니, 반갑다.|A letter! How nice.|手紙だなんて、うれしい。", "나한테도 왔어. 답장!|I got one too. Reply!|私にも届いた。返事！", "글씨가 예뻐서 세 번 읽었어.|The writing is so pretty I read it three times.|字がきれいで三回読んだ。", "이런 거 처음 받아 봐.|First time I've gotten one of these.|こういうの、初めてもらった。",
  ];

  const ARTS = {
    // ===== 클래식 =====
    // 신호가 빨간불인 동안 움직이는 사람은 보스와 무단횡단한 한 사람뿐이다.
    redlight({ game, boss, hero, others, now }) {
      const walker = pick(bots(others, hero)), stopped = others.filter((player) => player !== walker), starts = new Map(stopped.map((player) => [player, { ...player.position }]));
      if (!walker) return null;
      record(game, now);
      for (const player of stopped) hold(game, player, now + 15_000, now, "빨간불입니다. 15초 동안 움직일 수 없습니다.");
      return { later: [[14_500, (at) => {
        for (const [player, spot] of starts) if (player.alive && player !== hero && far(player.position, spot) > 1) relocate(player, spot, at);
        for (const player of [boss, walker]) if (player.alive) relocate(player, around(player.position, 700, 1_300), at);
        record(game, at);
      }]] };
    },
    // 불이 돌아오는 순간 보스 곁에서 사진이 찍힌다.
    photo({ room, game, boss, now }) {
      storyDark(game, 45_000, now);
      return { later: [[45_500, (at, show) => {
        const spot = around(boss.position, 60, 300);
        record(game, at);
        post(room, "불이 들어오는 순간 사진이 한 장 찍혔습니다.|A photo was taken the moment the lights came back.|明かりが戻った瞬間、写真が一枚撮られました。", spot, at);
        show({ spots: [spot] });
      }]] };
    },
    // 냄새가 나는 사람에게, 냄새가 없으면 마지막 사건 자리로 달려온다. 쓸 때마다 더 여러 번 달려온다.
    scent({ game, boss, hero, now, power }) {
      const rush = (at, show = null) => {
        const point = Number(hero.bloodRisk || 0) > 0 ? hero.position : lastScene(game);
        if (!point || !hero.alive) return null;
        const spot = { ...point };
        relocate(boss, around(spot, 60, 220), at);
        if (far(hero.position, spot) <= 500) { recordOne(game, hero, at); sight(boss, hero, at); tellPlayer(hero, "보스가 내 냄새를 맡았습니다. 지금 위치가 기록되었습니다.", at, true); }
        show?.({ spots: [spot] });
        return spot;
      };
      const spot = rush(now);
      return spot && { spots: [spot], later: again(power, 15_000, rush) };
    },
    // 살아 있는 모두의 자리가 한꺼번에 뒤섞인다. 쓸 때마다 더 여러 번 섞는다.
    swap({ game, boss, now, power }) {
      const mix = (at) => {
        const people = shuffle(livingPlayers(game).filter((player) => !isJailed(player, at) && !inStation(player, at))), spots = people.map((player) => ({ ...player.position }));
        if (people.length < 2) return null;
        people.forEach((player, index) => shove(boss, player, spots[(index + 1) % spots.length], at, "자리가 뒤섞여 다른 사람이 있던 곳으로 옮겨졌습니다."));
        blur(game, at);
        return {};
      };
      return mix(now) && { later: again(power, 12_000, mix) };
    },
    // 25초 안에 잔치에 오지 않으면 끌려가 붙잡힌다. 잔치에 온 사람은 촛불이 터지기 전에 나가야 한다.
    party({ game, boss, hero, others, now, power }) {
      const place = around(hero.position, 500, 950), zone = square(place, 400), people = [boss, ...others];
      tellPlayer(hero, "생일잔치에 초대받았습니다. 25초 안에 표시된 곳으로 가세요.", now, true);
      blur(game, now);
      return { spots: [place], later: [[25_000, (at, show) => {
        for (const player of people) if (player.alive && far(player.position, place) > 500) {
          if (player === hero) hold(game, hero, at + 6_000 + power * 2_000, at, "초대를 거절해 잔치에 끌려왔습니다. 잠시 움직일 수 없습니다.");
          shove(boss, player, around(place, 0, 300), at);
        }
        if (hero.alive) tellPlayer(hero, "케이크의 촛불이 곧 터집니다. 15초 안에 표시된 칸에서 나가세요.", at, true);
        show({ zones: [zone] });
      }], [40_000, (at) => {
        for (const player of people) if (player.alive && inZone(player.position, zone)) { shove(boss, player, blow(player), at, "촛불이 터져 멀리 날아갔습니다."); if (player === hero) hold(game, hero, at + 8_000, at, "촛불에 놀라 8초 동안 움직일 수 없습니다."); }
        blur(game, at);
      }]] };
    },
    // 모두의 기록이 같은 우산 아래에 남는다. 그 사이에 우산 쓴 사람은 암살을 바로 다시 할 수 있다.
    triple({ game, boss, hero, others, now, power }) {
      const umbrella = around(pick([boss, ...others]).position, 200, 1_500), places = () => new Map(livingPlayers(game).map((player) => [player.id, umbrella]));
      const rain = (at) => record(game, at, places());
      rain(now);
      strike(boss, now);
      tellPlayer(hero, "모두의 기록이 같은 우산 아래로 바뀝니다. 사람들 곁으로 가세요.", now, true);
      return { spots: [umbrella], later: every(9_000, 27_000 + power * 9_000, rain) };
    },
    // 한마디에 모두가 달아나고, 거짓 신고가 쏟아진다. 말한 사람도 함께 놀란 척한다.
    panic({ room, game, boss, others, now, power }) {
      const scare = (at) => {
        for (const player of [boss, ...others]) if (player.alive) shove(boss, player, blow(player), at, "“범인이 바로 옆에 있다!” 거짓말에 놀라 멀리 달아났습니다.");
        for (let count = 0; count < 2; count += 1) post(room, pick(LIES), { x: randomInt(200, WORLD_SIZE - 200), y: randomInt(200, WORLD_SIZE - 200) }, at);
        hush(game, at, 35_000);
      };
      scare(now);
      strike(boss, now);
      return { later: again(power, 15_000, scare) };
    },

    // 온 도시의 말소리와 기록이 사라진다. 표시된 전화를 받으면 돌아온다. 쓸수록 더 여러 번 걸려 온다.
    ring({ game, boss, hero, now, power }) {
      let booth = around(hero.position, 600, 1_000), left = power, limit = 30, rang = 0, over = false;
      const quiet = (at) => { const lasts = (limit - rang) * 1_000; game.mutedUntil = at + lasts; hush(game, at, lasts); };
      const miss = (at) => {
        if (over || !hero.alive) return;
        over = true;
        game.mutedUntil = 0;
    game.songAt = null;
        hold(game, hero, at + 6_000 + power * 2_000, at, "전화를 받지 못했습니다. 벨 소리에 잠시 움직일 수 없습니다.");
        sight(boss, hero, at);
        strike(boss, at);
      };
      const look = (at, show) => {
        if (over || !hero.alive || far(hero.position, booth) > 120) return;
        left -= 1;
        if (!left) { over = true; game.mutedUntil = 0; game.recordsOffUntil = Math.min(Number(game.recordsOffUntil || 0), at); tellPlayer(hero, "전화를 받았습니다. 소리와 기록이 돌아옵니다.", at, true); return show({ spots: [booth] }); }
        booth = around(hero.position, 500, 800);
        limit = 25; rang = 0;
        tellPlayer(hero, "전화를 받았지만, 다른 곳에서 또 울립니다. 25초 안에 받으세요.", at, true);
        show({ spots: [booth] });
      };
      quiet(now);
      tellPlayer(hero, "온 도시의 소리가 사라졌습니다. 30초 안에 표시된 전화를 받으세요.", now, true);
      return { spots: [booth], later: every(1_000, 30_000 + (power - 1) * 25_000, (at, show) => {
        if (over) return;
        rang += 1;
        look(at, show);
        if (over) return;
        if (rang >= limit) miss(at); else quiet(at);
      }) };
    },

    // ===== 호러 =====
    // 가장 외로운 사람을 태우고 사라졌다가, 보스가 있는 곳에 내려 준다.
    coach({ game, boss, others, now }) {
      const alone = (player) => Math.min(...others.filter((other) => other !== player).map((other) => far(other.position, player.position)), Infinity);
      const rider = others.filter((player) => !isJailed(player, now)).sort((a, b) => alone(b) - alone(a))[0];
      if (!rider) return null;
      const from = { ...rider.position };
      record(game, now);
      hold(game, rider, now + 15_000, now, "마지막 마차에 태워졌습니다. 15초 뒤에 내립니다.");
      rider.hiddenUntil = now + 15_000;
      return { spots: [from], names: called([rider]), later: [[15_000, (at, show) => {
        if (!rider.alive) return;
        rider.hiddenUntil = 0;
        send(rider, around(boss.position, 150, 480), at, "마차에서 내렸습니다. 보스가 500m 안에 있습니다.", 60_000);
        record(game, at);
        show({ spots: [rider.position], names: called([rider]) });
      }]] };
    },
    // 건물의 불씨를 삼킨다. 제일 먼저 꺼지는 건물은 보스가 가장 가까이 있는 건물이다.
    ember({ game, boss, others, now }) {
      const gap = (place) => Math.min(...others.map((player) => far(player.position, place)));
      const places = Object.values(game.facilities), near = places.filter((place) => far(boss.position, place) <= 1_200 && far(boss.position, place) + 60 < gap(place)).sort((a, b) => far(a, boss.position) - far(b, boss.position))[0];
      const place = near || pick(places.filter((item) => gap(item) > 400));
      if (!place) return null;
      if (!near) relocate(boss, around(place, 60, 300), now);
      stopBuildings(game, now + 45_000);
      record(game, now);
      return { spots: [place], names: [place.name] };
    },
    // 종이 울릴 때마다 더 넓은 곳이 막힌다. 20초마다 건물에서 더 멀리 떨어져야 한다.
    curfew({ game, boss, hero, others, now, power }) {
      const places = Object.values(game.facilities), gap = (player) => Math.min(...places.map((place) => far(player.position, place))), reach = [400, 600, 800].slice(0, power + 1);
      const ring = (index, at) => tellPlayer(hero, `종이 울립니다. 20초 안에 모든 건물에서 ${reach[index]}m 넘게 떨어지세요.`, at, true);
      ring(0, now);
      return { spots: nearest(places.map((place) => ({ position: place })), hero.position).slice(0, 1).map((item) => item.position), later: reach.map((limit, index) => [20_000 * (index + 1), (at) => {
        for (const player of struck(others, hero, (item) => gap(item) <= limit)) { hold(game, player, at + 12_000, at, "족쇄가 채워졌습니다. 12초 동안 움직일 수 없습니다."); recordOne(game, player, at); sight(boss, player, at); }
        if (reach[index + 1] && hero.alive) ring(index + 1, at);
      }]) };
    },
    // 나만 빼고 모두가 안개 속으로 사라진다. 쓸 때마다 안개가 길어진다.
    vanish({ game, boss, hero, others, now, power }) {
      const lasts = 15_000 + power * 5_000, gone = [boss, ...bots(others, hero)].filter((player) => !isJailed(player, now));
      for (const player of gone) player.hiddenUntil = now + lasts;
      record(game, now);
      tellPlayer(hero, "안개가 나만 남기고 모두를 지웠습니다. 걷힐 때까지 멈추지 말고 움직이세요.", now, true);
      return { later: [[lasts, (at) => { for (const player of gone) if (Number(player.hiddenUntil) <= at) player.hiddenUntil = 0; }]] };
    },
    // 내 둘레의 칸을 카드처럼 섞는다. 쓸 때마다 더 많은 칸이 섞인다.
    cards({ game, hero, now, power }) {
      if (game.tileShuffle) return null;
      const sealed = game.groundSeal?.cells || [], count = Math.min(9, 3 + power * 2);
      const cells = shuffle(nearest(Array.from({ length: CELLS * CELLS }, (_, index) => ({ x: index % CELLS, y: Math.floor(index / CELLS) })).filter((cell) => !pointInCells(cellCenter(cell), sealed)).map((cell) => ({ cell, position: cellCenter(cell) })), hero.position).slice(0, count).map((item) => item.cell));
      if (cells.length < 4) return null;
      const moves = cells.map((from, index) => ({ from, to: cells[(index + 1) % cells.length] }));
      game.tileShuffle = { cells, moves, until: now + TILE_SHUFFLE_MS };
      shiftTiles(game, moves, now, "내가 있던 칸이 카드처럼 섞여 다른 곳으로 옮겨졌습니다.");
      blur(game, now);
      return { spots: cells.map(cellCenter) };
    },
    // 가면은 보스도 쓸 수 있다. 쓰지 않은 사람을 빼 나가면 누구인지 알 수 있기 때문이다.
    // 가면 쓴 사람들이 30초 뒤 나를 둘러싼다. 채팅에 이름을 불러 주면 그 사람은 벗어난다. 둘러싸이면 보스가 내 자리를 안다.
    masks({ game, boss, hero, others, now, power }) {
      const lost = shuffle([boss, ...bots(others, hero)]).slice(0, 1 + power), heard = new Set(game.messages.map((message) => message.id));
      if (!lost.length) return null;
      const waiting = new Set(lost);
      const listen = (at, show) => {
        for (const message of game.messages) {
          if (heard.has(message.id)) continue;
          heard.add(message.id);
          if (message.controllerId === hero.id) for (const player of calledIn(message.text, [...waiting].filter((item) => item.alive))) {
            waiting.delete(player);
            say(game, player, "…내 이름이다. 이제 괜찮아.|...That's my name. I'm all right now.|…私の名前だ。もう大丈夫。", at);
            show({ names: called([...waiting]) });
          }
        }
      };
      tellPlayer(hero, "가면 쓴 사람들이 나를 찾습니다. 30초 안에 채팅에 이름을 불러 주세요.", now, true);
      return { names: called(lost), later: [...every(1_500, 28_500, listen), [30_000, (at) => {
        const left = [...waiting].filter((player) => player.alive);
        if (!left.length || !hero.alive) return;
        hush(game, at, 30_000);
        for (const player of left) shove(boss, player, around(hero.position, 120, 240), at);
        sight(boss, hero, at);
        strike(boss, at);
        hold(game, hero, at + 4_000 + power * 2_000, at, "가면 쓴 사람들에게 둘러싸였습니다. 잠시 움직일 수 없습니다.");
      }]] };
    },

    // 모두가 한 집에 갇힌다. 나가면 반대쪽으로 들어온다. 기록기까지 가서 퇴근 도장을 찍어야 나갈 수 있고, 쓸수록 기록기가 자리를 옮긴다.
    overtime({ game, boss, hero, others, now, power }) {
      const half = 700, home = { x: Math.max(half, Math.min(WORLD_SIZE - half, hero.position.x)), y: Math.max(half, Math.min(WORLD_SIZE - half, hero.position.y)) }, zone = square(home, half), inside = new Set([boss, ...others]);
      const somewhere = (point, from, to) => { for (let tries = 0; tries < 200; tries += 1) { const spot = around(point, from, to); if (inZone(spot, square(home, half - 120))) return spot; } return { ...home }; };
      const wrap = (value, from, size) => value < from ? value + size : value >= from + size ? value - size : value;
      let clock = somewhere(hero.position, 450, 800), moves = power - 1;
      for (const player of inside) if (player !== hero && player.alive) shove(boss, player, somewhere(home, 150, 900), now, "문을 열었더니 다시 입구였습니다. 집에 갇혔습니다.");
      blur(game, now);
      tellPlayer(hero, "집에 갇혔습니다. 30초 안에 표시된 기록기에서 퇴근 도장을 찍으세요.", now, true);
      const loop = (at, show) => {
        if (hero.alive && inside.has(hero) && far(hero.position, clock) <= 120) {
          if (moves > 0) { moves -= 1; clock = somewhere(hero.position, 400, 700); tellPlayer(hero, "기록기가 다른 방으로 옮겨 갔습니다.", at, true); show({ spots: [clock], zones: [zone] }); }
          else { inside.delete(hero); tellPlayer(hero, "퇴근 도장을 찍었습니다. 이제 나갈 수 있습니다.", at, true); show({ spots: [], zones: [zone] }); }
        }
        for (const player of inside) if (player.alive && !inZone(player.position, zone)) {
          relocate(player, { x: wrap(player.position.x, zone.x, zone.w), y: wrap(player.position.y, zone.y, zone.h) }, at);
          if (player === hero) tellPlayer(hero, "문을 열었더니 다시 입구였습니다.", at, true);
        }
      };
      return { spots: [clock], zones: [zone], later: [...every(1_000, 29_000, loop), [30_000, (at, show) => {
        const late = struck([...inside], hero, () => true);
        for (const player of late) { if (player !== hero) shove(boss, player, blow(player), at, "야근이 길어져 멀리 내보내졌습니다."); else { hold(game, hero, at + 6_000 + power * 2_000, at, "퇴근하지 못했습니다. 야근이 끝날 때까지 움직일 수 없습니다."); sight(boss, hero, at); } }
        blur(game, at);
        strike(boss, at);
        show({ zones: [] });
      }]] };
    },

    // ===== 핑크핑크 =====
    // 안긴 사람은 40초 동안 보스에게서 떨어지지 못한다.
    hug({ game, boss, hero, others, now }) {
      const held = nearest(bots(others, hero), boss.position)[0];
      if (!held) return null;
      const squeeze = (at) => { if (!held.alive) return; send(held, boss.position, at, "", 40_000); hold(game, held, at + 14_000, at); record(game, at); };
      squeeze(now);
      return { names: called([held]), later: [[15_000, squeeze], [30_000, squeeze]] };
    },
    // 가까이 있던 사람부터 차례로 잠든다.
    lullaby({ game, boss, others, now }) {
      const line = nearest(others, boss.position), sleepers = line.filter((player, index) => index === 0 || far(player.position, boss.position) <= 1_500).slice(0, 5);
      record(game, now);
      for (const player of sleepers) hold(game, player, now + 12_000, now, "잠이 들었습니다. 12초 뒤에 깨어납니다.");
      return { names: called(sleepers), link: "→" };
    },
    // 돋보기가 세 번까지 훑는다. 훑을 때마다 사람에게 더 바짝 붙어 있어야 한다.
    magnify({ game, boss, hero, others, now, power }) {
      const look = (reach) => (at, show = null) => {
        const people = livingPlayers(game), lonely = others.filter((player) => player.alive && !isHidden(player, at) && people.every((other) => other === player || far(other.position, player.position) > reach));
        for (const player of lonely) { recordOne(game, player, at); sight(boss, player, at); }
        if (lonely.includes(hero)) tellPlayer(hero, "혼자 있다가 돋보기에 잡혔습니다. 지금 있는 곳이 모두에게 기록되었습니다.", at, true);
        show?.({ spots: lonely.map((player) => ({ ...player.position })) });
        return lonely;
      };
      const lonely = look(1_000)(now);
      tellPlayer(hero, "돋보기가 15초마다 다시 훑습니다. 누군가의 곁에 바짝 붙어 있으세요.", now, true);
      return { spots: lonely.map((player) => ({ ...player.position })), later: [[15_000, look(700)], [30_000, look(450)]].slice(0, power) };
    },
    // 술래는 보스다. 모두가 숨는 25초 안에 처음 자리에서 멀리 달아나지 못하면 들킨다.
    seek({ game, boss, hero, others, now, power }) {
      const hiders = [boss, ...bots(others, hero)].filter((player) => !isJailed(player, now));
      const count = (at, show = null) => {
        const start = { ...hero.position }, zone = square(start, 700);
        for (const player of hiders) if (player.alive) player.hiddenUntil = at + 24_500;
        tellPlayer(hero, "술래가 숫자를 셉니다. 25초 안에 표시된 칸 밖으로 달아나세요.", at, true);
        show?.({ zones: [zone] });
        return zone;
      };
      let zone = count(now);
      const catchHero = (at) => {
        if (!hero.alive) return;
        if (!inZone(hero.position, zone)) { tellPlayer(hero, "술래가 나를 찾지 못했습니다.", at); return; }
        hold(game, hero, at + 12_000, at, "술래에게 들켰습니다. 12초 동안 움직일 수 없습니다.");
        recordOne(game, hero, at);
        sight(boss, hero, at);
        strike(boss, at);
      };
      return { zones: [zone], later: [[25_000, catchHero], ...(power > 1 ? [[30_000, (at, show) => { zone = count(at, show); }], [55_000, catchHero]] : [])] };
    },
    // 내 둘레에 선물 상자가 떨어진다. 제때 열지 못한 상자는 터진다. 쓸 때마다 상자가 늘어난다.
    gift({ game, boss, hero, others, now, power }) {
      const boxes = [], most = 2 + power;
      for (let tries = 0; tries < 400 && boxes.length < most; tries += 1) {
        const spot = around(hero.position, 200, 1_100);
        if (boxes.every((box) => far(box, spot) >= 400)) boxes.push(spot);
      }
      if (boxes.length < 2) return null;
      blur(game, now);
      const golds = boxes.map((spot) => ({ id: makeId("gold"), ownerId: boss.id, shared: true, art: true, ...spot }));
      (game.golds ||= []).push(...golds);
      tellPlayer(hero, "선물 상자가 곧 터집니다. 24초 안에 가서 열거나, 500m 넘게 떨어지세요.", now, true);
      return { spots: boxes, later: [[24_000, (at) => {
        const left = golds.filter((gold) => game.golds.includes(gold)), near = (player) => left.some((gold) => far(player.position, gold) <= 500);
        game.golds = game.golds.filter((gold) => !left.includes(gold));
        if (left.length) burst(game, boss, hero, [boss, ...others].filter((player) => player.alive && near(player)), at, "선물 상자가 터져 멀리 날아갔습니다.", 8_000);
      }]] };
    },
    // 첫 편지에는 답장해야 하고, 다음 편지에는 입을 다물어야 한다. 쓸 때마다 편지가 늘어난다.
    letter({ game, boss, hero, others, now, power }) {
      const people = shuffle([boss, ...bots(others, hero)]), lines = shuffle(REPLIES), mine = () => game.messages.filter((message) => message.controllerId === hero.id).length;
      let wrote = mine();
      const open = (text) => (at) => { wrote = mine(); if (hero.alive) tellPlayer(hero, text, at, true); };
      const judge = (reply) => (at) => {
        if (!hero.alive || (mine() > wrote) === reply) return;
        hold(game, hero, at + 12_000, at, reply ? "답장하지 않아 솜사탕 실에 묶였습니다. 12초 뒤에 풀립니다." : "조용히 하라는 편지를 어겨 실에 묶였습니다. 12초 뒤에 풀립니다.");
        recordOne(game, hero, at);
        sight(boss, hero, at);
        strike(boss, at);
      };
      const ask = open("편지가 왔습니다. 20초 안에 채팅으로 답장하세요."), quiet = open("두 번째 편지입니다. 지금부터 15초 동안 채팅을 보내지 마세요."), hurry = open("마지막 편지입니다. 10초 안에 채팅으로 답장하세요.");
      ask(now);
      people.forEach((player, index) => say(game, player, lines[index % lines.length], now, randomInt(3_000, 17_000)));
      return { later: [[20_000, judge(true)], [22_000, quiet], [37_000, judge(false)], ...(power > 1 ? [[39_000, hurry], [49_000, judge(true)]] : [])] };
    },
    // 문이 닫힐 때마다 안전한 칸이 좁아진다. 밖에 남으면 붙잡힌다. 두 번째 쓸 때부터는 다음 칸이 옆으로 옮겨 간다.
    closing({ game, boss, hero, others, now, power }) {
      const people = [boss, ...others], halves = power > 2 ? [500, 320, 200, 130] : [500, 320, 200];
      let gate = around(hero.position, 750, 1_000), zone = square(gate, halves[0]), turn = 0, over = false;
      const shut = (at, show) => {
        if (over) return;
        const late = struck(people, hero, (player) => !inZone(player.position, zone));
        for (const player of people) if (player !== hero && player.alive && !inZone(player.position, zone)) shove(boss, player, late.includes(player) ? blow(player) : within(zone), at, late.includes(player) ? "문이 닫혀 멀리 밀려났습니다." : "");
        blur(game, at);
        turn += 1;
        over = late.includes(hero) || turn === halves.length || !hero.alive;
        if (late.includes(hero)) caught(game, boss, hero, at, power, "문이 닫혔습니다. 밖에 남아 잠시 움직일 수 없습니다.");
        else if (over) tellPlayer(hero, "마지막 문이 닫힐 때까지 안에 남았습니다.", at, true);
        if (over) return show({ spots: [], zones: [] });
        if (power > 1) { const slide = halves[turn - 1] - halves[turn]; gate = clampToWorld({ x: gate.x + randomInt(-slide, slide), y: gate.y + randomInt(-slide, slide) }); }
        zone = square(gate, halves[turn]);
        tellPlayer(hero, "칸이 더 좁아졌습니다. 13초 안에 표시된 칸으로 들어가세요.", at, true);
        show({ spots: [gate], zones: [zone] });
      };
      blur(game, now);
      tellPlayer(hero, "문이 곧 닫힙니다. 20초 안에 표시된 칸으로 들어가세요.", now, true);
      return { spots: [gate], zones: [zone], later: halves.map((_, index) => [20_000 + index * 13_000, shut]) };
    },

    // ===== 사이버펑크 =====
    // 보스를 가운데에 두고 둘레의 사람들이 한꺼번에 막힌다.
    jam({ game, boss, hero, others, now }) {
      const stuck = nearest(bots(others, hero).length > 1 ? bots(others, hero) : others, boss.position).slice(0, 3);
      if (stuck.length < 2) return null;
      const middle = { x: Math.max(1_300, Math.min(WORLD_SIZE - 1_300, boss.position.x)), y: Math.max(1_300, Math.min(WORLD_SIZE - 1_300, boss.position.y)) }, turn = Math.random() * Math.PI * 2;
      if (far(middle, boss.position) > 1) relocate(boss, middle, now);
      stuck.forEach((player, index) => {
        const angle = turn + index * Math.PI * 2 / stuck.length, reach = randomInt(950, 1_200);
        send(player, clampToWorld({ x: Math.round(middle.x + Math.cos(angle) * reach), y: Math.round(middle.y + Math.sin(angle) * reach) }), now);
      });
      for (const player of [boss, ...stuck]) hold(game, player, now + 20_000, now, "길이 막혔습니다. 20초 동안 움직일 수 없습니다.");
      record(game, now);
      return { names: called(shuffle([boss, ...stuck])) };
    },
    still({ game, boss, now }) {
      const spot = { ...boss.position };
      storyDark(game, 45_000, now);
      hold(game, boss, now + 45_000, now);
      record(game, now);
      return { later: [[44_000, (at) => { if (far(boss.position, spot) > 1) relocate(boss, spot, at); record(game, at); }]] };
    },
    // 드론이 나를 따라온다. 15초마다 내가 있는 칸을 새로 비춘다. 먼저 비추던 칸은 꺼진다.
    eyes({ game, hero, now, power }) {
      const light = (at, show = null) => {
        const first = worldRegion(hero.position), second = worldRegion(around(cellCenter(first), 600, 900)), cells = [first, second];
        game.watchedCells = [...game.watchedCells.filter((cell) => !cell.art), ...cells.map((cell) => ({ ...cell, hides: false, art: true }))];
        if (hero.alive) tellPlayer(hero, "드론이 내가 있는 칸을 비춥니다. 어서 나가세요.", at, true);
        show?.({ spots: cells.map(cellCenter) });
        return cells;
      };
      return { spots: light(now).map(cellCenter), later: [...again(power, 15_000, light, 4), [15_000 * (power + 2), (at, show) => { game.watchedCells = game.watchedCells.filter((cell) => !cell.art); show({ spots: [] }); }]] };
    },
    // 내 둘레 네 곳에 잔상이 남는다. 20초 뒤 모두 터지며 사람들을 끌어오고, 보스는 그 가운데 한 곳에 나타난다.
    mark({ game, boss, hero, others, now, power }) {
      let doors = [];
      const place = (at, show = null) => {
        doors = [];
        for (let tries = 0; tries < 400 && doors.length < 4; tries += 1) { const spot = around(hero.position, 150, 1_000); if (doors.every((other) => far(other, spot) >= 500)) doors.push(spot); }
        tellPlayer(hero, "잔상이 20초 뒤에 터집니다. 표시된 곳에서 모두 350m 넘게 떨어지세요.", at, true);
        show?.({ spots: doors });
      };
      const pop = (at) => {
        hush(game, at, 30_000);
        for (const player of struck(others, hero, (item) => doors.some((door) => far(item.position, door) <= 350))) { hold(game, player, at + 10_000, at, "잔상이 터져 10초 동안 움직일 수 없습니다."); sight(boss, player, at); }
        // 모두가 잔상에 끌려온다. 보스만 잔상이 있던 자리에 선다.
        for (const player of bots(others, hero)) if (player.alive) send(player, around(hero.position, 350, 1_200), at, "잔상에 끌려 다른 곳으로 옮겨졌습니다.", 5_000);
        relocate(boss, around(pick(doors), 0, 180), at);
        strike(boss, at);
      };
      place(now);
      if (doors.length < 2) return null;
      return { spots: doors, later: [[20_000, pop], ...(power > 1 ? [[24_000, place], [44_000, pop]] : [])] };
    },
    // 시한장치가 나에게서 시작한다. 다른 사람의 250m 안에 가면 넘어간다. 마지막에 쥔 사람이 터진다.
    potato({ game, boss, hero, others, now, power }) {
      const lasts = 35_000 - power * 5_000, people = [boss, ...others];
      let holder = hero, before = null, since = now;
      tellPlayer(hero, `시한장치가 나에게 왔습니다. ${lasts / 1000}초 안에 다른 사람의 250m 안으로 가서 넘기세요.`, now, true);
      blur(game, now);
      const pass = (at, show) => {
        if (at - since < 4_000) return;
        const next = nearest(people.filter((player) => player.alive && player !== holder && player !== before && !isHidden(player, at)), holder.position)[0];
        if (!next || far(next.position, holder.position) > 250) return;
        [before, holder, since] = [holder, next, at];
        if (holder === hero) tellPlayer(hero, "시한장치가 다시 나에게 왔습니다. 어서 다른 사람에게 넘기세요.", at, true);
        else if (before === hero) tellPlayer(hero, "시한장치를 넘겼습니다. 이제 사람들에게서 떨어지세요.", at, true);
        show({ names: called([holder]) });
      };
      return { names: called([hero]), later: [...every(1_000, lasts - 1_000, pass), [lasts, (at) => burst(game, boss, hero, [holder], at, "시한장치가 터져 멀리 날아갔습니다.", 12_000)]] };
    },
    // 모두의 옛 기록을 지우고, 새 기록도 한동안 남지 않게 한다.
    wipe({ game, boss, hero, now, power }) {
      const lasts = 20_000 + power * 10_000;
      for (const player of livingPlayers(game)) player.positionHistory = (player.positionHistory || []).slice(-1);
      game.recordsOffUntil = now + lasts;
      strike(boss, now);
      tellPlayer(hero, `모두의 기록이 지워졌습니다. ${lasts / 1000}초 동안 새 기록도 남지 않습니다.`, now, true);
      return { later: [[lasts, (at) => record(game, at)]] };
    },
    // 정해진 시각에 칸 안의 사람 수가 딱 맞아야 한다. 주인공이 들어가거나 나와서 맞춘다. 쓸수록 남이 들락거려 답이 뒤집힌다.
    balance({ game, boss, hero, others, now, power }) {
      const free = (player, at) => player.alive && !isJailed(player, at) && !inStation(player, at), pool = shuffle([boss, ...bots(others, hero)].filter((player) => free(player, now)));
      if (!pool.length) return null;
      const place = Math.random() < 0.5 ? { ...hero.position } : around(hero.position, 350, 600), zone = square(place, 200), until = 20_000 + power * 4_000, inside = new Set();
      const enter = (player, at) => { inside.add(player); shove(boss, player, within(zone), at); hold(game, player, now + until, at); };
      const leave = (player, at) => { inside.delete(player); player.rootedUntil = at; shove(boss, player, around(place, 450, 900), at); };
      const ask = (at, text) => tellPlayer(hero, text.replace("{0}", need).replace("{1}", inside.size), at, true);
      for (const player of pool.slice(0, randomInt(1, Math.min(3, pool.length)))) enter(player, now);
      for (const player of pool) if (!inside.has(player) && inZone(player.position, zone)) leave(player, now);
      let need = inside.size + Number(!inZone(hero.position, zone));
      blur(game, now);
      ask(now, "표시된 칸에 {0}명이 있어야 합니다. 나를 빼면 지금 {1}명입니다. 들어가거나 나가서 맞추세요.");
      const flips = power > 2 ? [12_000, 21_000] : power > 1 ? [14_000] : [];
      const count = (at) => {
        const gone = [...inside].filter((player) => !free(player, at));
        for (const player of gone) inside.delete(player);
        need -= gone.length;
        for (const player of pool) if (!inside.has(player) && player.alive && inZone(player.position, zone)) leave(player, at);
        let turned = false;
        if (flips.length && at - now >= flips[0]) {
          flips.shift(); turned = true;
          const joins = need > inside.size, other = joins ? pool.find((player) => !inside.has(player) && free(player, at)) : [...inside][0];
          if (other) (joins ? enter : leave)(other, at); else need += joins ? -1 : 1;
        }
        if (gone.length || turned) ask(at, "사람이 바뀌었습니다. 칸에 {0}명이 있어야 하고, 나를 빼면 지금 {1}명입니다.");
      };
      return { spots: [place], zones: [zone], later: [...every(1_000, until - 1_000, count), [until, (at, show) => {
        for (const player of inside) player.rootedUntil = at;
        show({ spots: [], zones: [] });
        if (!hero.alive) return;
        if (inside.size + Number(inZone(hero.position, zone)) === need) { record(game, at); return tellPlayer(hero, "수가 맞았습니다. 지금 모두의 위치가 기록되었습니다.", at, true); }
        caught(game, boss, hero, at, power, "수가 맞지 않습니다. 정산이 끝날 때까지 움직일 수 없습니다.");
      }]] };
    },

    // ===== 던전 =====
    push({ game, boss, others, now }) {
      const ring = Math.max(1_200, far(nearest(others, boss.position)[0].position, boss.position) + 1), thrown = others.filter((player) => far(player.position, boss.position) <= ring);
      record(game, now - 1_000);
      for (const player of thrown) send(player, blow(player), now, "보스의 기술에 멀리 밀려났습니다.");
      record(game, now);
      return {};
    },
    // 숨은 악사의 연주. 1,200m 안에서는 들리는데, 보스는 들리지 않는다고 거짓말한다.
    encore({ game, boss, hero, others, now }) {
      const stage = around(boss.position, 100, 700), edge = (player) => Math.abs(far(player.position, stage) - 1_200) > 150;
      const asked = shuffle([boss, ...shuffle(bots(others, hero)).sort((a, b) => Number(edge(b)) - Number(edge(a))).slice(0, 4)]), deaf = (player) => player === boss || far(player.position, stage) > 1_200, denied = asked.filter(deaf);
      const yes = ["들려. 바이올린 소리야.|I hear it. A violin.|聞こえる。バイオリンの音だ。", "나도 들려.|I hear it too.|私も聞こえる。", "아까부터 계속 들려.|I've been hearing it for a while.|さっきからずっと聞こえてる。", "음악 소리, 가까워.|That music is close.|音楽、近いよ。"];
      const no = ["무슨 소리? 나는 안 들려.|What sound? I can't hear it.|何の音？私には聞こえない。", "여기는 조용해.|It's quiet here.|ここは静かだよ。", "안 들려.|I can't hear anything.|聞こえない。", "음악? 나는 못 들었어.|Music? I didn't hear any.|音楽？私は聞いてない。", "아무 소리도 없는데.|There's no sound at all.|何の音もしないけど。"];
      record(game, now);
      asked.forEach((player, index) => say(game, player, deaf(player) ? no[index % no.length] : yes[index % yes.length], now, 1_500 + index * 2_200));
      return { spots: [stage], later: [[14_000, (at, show) => show({ spots: [stage], names: called(denied.filter((player) => player.alive)) })]] };
    },
    // 세로 두 줄, 가로 두 줄, 마지막에는 십자로 빛기둥이 선다. 그때마다 내가 있는 줄을 노린다.
    pillar({ game, boss, hero, others, now, power }) {
      const beams = { column: () => { const left = Math.max(0, Math.min(CELLS - 2, worldRegion(hero.position).x - randomInt(0, 1))); return { x: left * 500, y: 0, w: 1_000, h: WORLD_SIZE }; }, row: () => { const top = Math.max(0, Math.min(CELLS - 2, worldRegion(hero.position).y - randomInt(0, 1))); return { x: 0, y: top * 500, w: WORLD_SIZE, h: 1_000 }; } };
      const waves = [["column"], ["row"], ["column", "row"]].slice(0, power + 1);
      let zones = [];
      const raise = (kinds, at, show = null) => { zones = kinds.map((kind) => beams[kind]()); if (hero.alive) tellPlayer(hero, "빛기둥이 내려옵니다. 15초 안에 표시된 줄에서 나가세요.", at, true); show?.({ zones }); };
      raise(waves[0], now);
      return { zones, later: waves.map((_, index) => [15_000 * (index + 1) + index * 1_000, (at, show) => {
        for (const player of struck(others, hero, (item) => zones.some((zone) => inZone(item.position, zone)))) { recordOne(game, player, at); sight(boss, player, at); hold(game, player, at + 10_000, at, "빛기둥에 드러났습니다. 10초 동안 움직일 수 없습니다."); }
        if (waves[index + 1]) raise(waves[index + 1], at, show);
      }]) };
    },
    // 모두의 그림자가 서로 바뀐다. 내 기록은 다른 사람의 자리에, 다른 사람의 기록은 또 다른 사람의 자리에 남는다.
    shadow({ game, hero, now, power }) {
      const change = (at) => { const people = shuffle(livingPlayers(game)); record(game, at, new Map(people.map((player, index) => [player.id, people[(index + 1) % people.length].position]))); };
      if (livingPlayers(game).length < 3) return null;
      change(now);
      tellPlayer(hero, "모두의 그림자가 뒤바뀌었습니다. 지금부터 남는 기록은 다른 사람의 자리입니다.", now, true);
      return { later: every(10_000, 20_000 + power * 10_000, change) };
    },
    // 내 발밑부터 끓어올라 둘레로 번진다. 쓸 때마다 더 여러 번 솟는다.
    lava({ game, boss, hero, others, now, power }) {
      let center = null, ring = [], count = 0;
      const zones = () => (count ? ring : [center]).map((cell) => ({ x: cell.x * 500, y: cell.y * 500, w: 500, h: 500 }));
      const boil = (at, show = null) => {
        center = worldRegion(hero.position); count = 0;
        ring = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x: center.x + x, y: center.y + y }))).filter((cell) => cell.x >= 0 && cell.y >= 0 && cell.x < CELLS && cell.y < CELLS);
        tellPlayer(hero, "발밑에서 용암이 끓습니다. 12초 안에 이 칸에서 나가고, 멈추지 말고 더 멀리 가세요.", at, true);
        show?.({ zones: zones() });
      };
      const erupt = (at, show) => {
        const hot = zones();
        burst(game, boss, hero, struck([boss, ...others], hero, (player) => hot.some((zone) => inZone(player.position, zone))), at, "용암이 솟아 멀리 날아갔습니다.", 6_000);
        count += 1;
        if (count === 1) show({ zones: zones() });
      };
      boil(now);
      return { zones: zones(), later: [[12_000, erupt], [24_000, erupt], ...(power > 1 ? [[28_000, boil], [40_000, erupt], [52_000, erupt]] : [])] };
    },
    // 기록이 좌우로, 다음에는 위아래로 뒤집힌다. 두 번째부터는 사람까지 거울 속으로 옮긴다.
    mirror({ game, boss, hero, now, power }) {
      const flip = (point, x, y) => ({ x: x ? Math.min(WORLD_SIZE - 1, WORLD_SIZE - point.x) : point.x, y: y ? Math.min(WORLD_SIZE - 1, WORLD_SIZE - point.y) : point.y });
      const reflect = (x, y) => (at) => record(game, at, new Map(livingPlayers(game).map((player) => [player.id, flip(player.position, x, y)])));
      if (power > 1) for (const player of livingPlayers(game)) if (!isJailed(player, now) && !inStation(player, now)) shove(boss, player, flip(player.position, true, false), now, "거울에 비친 자리로 옮겨졌습니다.");
      reflect(true, false)(now);
      strike(boss, now);
      tellPlayer(hero, "모두의 기록이 거울처럼 뒤집힙니다. 처음에는 좌우, 다음에는 위아래가 바뀝니다.", now, true);
      return { later: [[12_000, reflect(false, true)], [24_000, reflect(true, true)], [40_000, (at) => record(game, at)]] };
    },
    // 의자는 하나씩 찬다. 비어 있는 의자만 지도에 남고, 다 차기 전에 앉아 끝까지 지켜야 한다. 쓸수록 판이 늘고 의자가 준다.
    chairs({ game, boss, hero, others, now, power }) {
      const pool = (at) => shuffle([boss, ...bots(others, hero)].filter((player) => player.alive && !seated.has(player) && !isJailed(player, at) && !inStation(player, at))), seated = new Set();
      let round = 0, start = now, empty = [], over = false, sat = false;
      const lay = (at) => { round += 1; start = at; sat = false; seated.clear(); empty = Array.from({ length: 5 - round }, (_, index) => around(hero.position, 300 + index * 130, 480 + index * 130)); };
      const rise = (at) => { for (const player of seated) player.rootedUntil = at; };
      lay(now);
      blur(game, now);
      tellPlayer(hero, "의자가 하나씩 찹니다. 다 차기 전에 표시된 빈 의자에 앉으세요.", now, true);
      return { spots: empty, later: every(1_000, [28_000, 52_000, 71_000][Math.min(power, 3) - 1], (at, show) => {
        if (over) return;
        const passed = Math.round((at - start) / 1_000), mine = hero.alive ? empty.filter((spot) => far(hero.position, spot) <= 120).sort((one, two) => far(hero.position, one) - far(hero.position, two))[0] : null;
        if (mine && !sat) tellPlayer(hero, "의자에 앉았습니다. 모두 앉을 때까지 일어나지 마세요.", at, true);
        if (!mine && sat) tellPlayer(hero, "의자에서 일어났습니다. 다시 빈 의자에 앉으세요.", at, true);
        sat = Boolean(mine);
        const others = empty.filter((spot) => spot !== mine);
        if (passed >= 8 && (passed - 8) % 5 === 0 && others.length) {
          const spot = pick(others), [guest] = pool(at);
          empty = empty.filter((item) => item !== spot);
          if (guest) { seated.add(guest); shove(boss, guest, { ...spot }, at); hold(game, guest, at + 30_000, at); }
          show({ spots: empty });
        }
        // 마지막 의자까지 찼거나, 남은 의자가 내 것뿐이면 그 판은 끝난다.
        if (empty.length > Number(Boolean(mine))) return;
        rise(at);
        if (!mine) { over = true; for (const player of pool(at)) if (Math.random() < 0.35) shove(boss, player, blow(player), at, "앉을 자리가 없어 멀리 쫓겨났습니다."); blur(game, at); if (hero.alive) caught(game, boss, hero, at, power, "빈 의자가 없습니다. 식탁에 붙잡혀 잠시 움직일 수 없습니다."); return show({ spots: [] }); }
        if (round >= Math.min(power, 3)) { over = true; tellPlayer(hero, "모두 자리에 앉았습니다. 이제 일어나도 됩니다.", at, true); return show({ spots: [] }); }
        lay(at);
        tellPlayer(hero, "상을 다시 차립니다. 의자가 하나 줄었습니다. 빈 의자에 앉으세요.", at, true);
        show({ spots: empty });
      }) };
    },

    // ===== 해적 =====
    bind({ game, boss, others, now }) {
      if (game.groundSeal) return null;
      const target = nearest(others, boss.position)[0], point = target && far(target.position, boss.position) <= 1_000 ? { ...target.position } : around(boss.position, 500, 900);
      sealGround(game, boss, [worldRegion(point)], 20_000, "보스의 기술에 걸렸습니다. 20초 동안 움직일 수 없습니다.", now);
      record(game, now);
      return { spots: [point] };
    },
    // 불빛 셋은 모두 보스 가까이에 켜진다. 다가가면 코인을 얻지만 15초 동안 붙잡힌다.
    lure({ game, boss, others, now }) {
      const lights = [];
      for (let tries = 0; tries < 300 && lights.length < 3; tries += 1) {
        const spot = around(boss.position, 250, 900);
        if (lights.every((other) => far(other, spot) >= 400) && others.every((player) => far(player.position, spot) > 60)) lights.push(spot);
      }
      if (lights.length < 3) return null;
      const golds = lights.map((spot) => ({ id: makeId("gold"), ownerId: boss.id, shared: true, art: true, holds: 15_000, ...spot }));
      (game.golds ||= []).push(...golds);
      record(game, now);
      return { spots: lights, later: [[45_000, () => { game.golds = game.golds.filter((gold) => !golds.includes(gold)); }]] };
    },
    // 마지막 사건 자리를 포격한 다음, 내가 있는 칸을 차례로 쏜다.
    shell({ game, boss, hero, others, now, power }) {
      const scene = lastScene(game);
      if (!scene) return null;
      const aim = (point) => { const cell = worldRegion(point); return { x: cell.x * 500, y: cell.y * 500, w: 500, h: 500 }; };
      let zone = aim(scene);
      const fire = (next) => (at, show) => {
        for (const player of struck(others, hero, (item) => inZone(item.position, zone))) { hold(game, player, at + 12_000, at, "포격에 휘말렸습니다. 12초 동안 움직일 수 없습니다."); recordOne(game, player, at); sight(boss, player, at); }
        if (!next || !hero.alive) return;
        zone = aim(hero.position);
        tellPlayer(hero, "대포가 내가 있는 칸을 겨눕니다. 12초 안에 표시된 칸에서 나가세요.", at, true);
        show({ zones: [zone] });
      };
      const shots = Math.min(4, power + 2);
      return { spots: [{ ...scene }], zones: [zone], later: Array.from({ length: shots }, (_, index) => [15_000 + index * 13_000, fire(index + 1 < shots)]) };
    },
    // 노래가 모두를 소용돌이로 끌어당긴다. 계속 달아나지 않으면 빨려 든다. 쓸 때마다 더 세게 당긴다.
    siren({ game, boss, hero, others, now, power }) {
      const rock = around(hero.position, 900, 1_500), people = [boss, ...others], pull = 250 + power * 50;
      const sing = (at) => {
        for (const player of people) if (player.alive) {
          const gap = far(player.position, rock), step = Math.min(pull, gap - 60), { transit } = player;
          if (gap > 2_600 || step <= 0) continue;
          relocate(player, { x: Math.round(player.position.x + (rock.x - player.position.x) * step / gap), y: Math.round(player.position.y + (rock.y - player.position.y) * step / gap) }, at);
          // 이동하던 사람은 끌려가도 가던 길을 계속 간다.
          if (transit && player === hero) player.transit = { ...transit, lastProgressAt: at };
        }
        blur(game, at);
      };
      tellPlayer(hero, "노래가 모두를 소용돌이로 끌어당깁니다. 표시된 곳의 반대쪽으로 계속 달아나세요.", now, true);
      sing(now);
      return { spots: [rock], later: [[7_000, sing], [14_000, sing], [21_000, sing], [26_000, (at) => {
        for (const player of struck(others, hero, (item) => far(item.position, rock) <= 600)) { hold(game, player, at + 12_000, at, "소용돌이에 빨려 들어 12초 동안 움직일 수 없습니다."); sight(boss, player, at); }
        strike(boss, at);
      }]] };
    },
    // 첫 불꽃은 혼자 있는 사람을, 다음 불꽃은 모여 있는 사람을 날린다. 번갈아 터진다.
    fireworks({ game, boss, hero, others, now, power }) {
      const people = [boss, ...others], beside = (player, reach) => livingPlayers(game).some((other) => other !== player && far(other.position, player.position) <= reach);
      const shots = [false, true, false, true].slice(0, power + 1), notice = (crowd) => crowd ? "다음 불꽃은 모여 있는 사람을 노립니다. 20초 안에 모두에게서 400m 넘게 떨어지세요." : "불꽃은 혼자 있는 사람을 노립니다. 20초 안에 누군가의 700m 안으로 가세요.";
      blur(game, now);
      tellPlayer(hero, notice(shots[0]), now, true);
      return { later: shots.map((crowd, index) => [20_000 * (index + 1), (at) => {
        burst(game, boss, hero, struck(people, hero, (player) => crowd ? beside(player, 400) : !beside(player, 700)), at, crowd ? "모여 있다가 불꽃에 날아갔습니다." : "혼자 있다가 불꽃에 날아갔습니다.", 8_000);
        if (index + 1 < shots.length && hero.alive) tellPlayer(hero, notice(shots[index + 1]), at, true);
      }]) };
    },
    // 명부에 내 이름이 적힌다. 등불로 가서 지우지 못하면 30초 뒤 유령선에 끌려간다.
    roster({ game, boss, hero, others, now, power }) {
      const listed = shuffle([boss, ...bots(others, hero)]).slice(0, 2), lamps = [], most = Math.max(1, 4 - power);
      for (let tries = 0; tries < 300 && lamps.length < most; tries += 1) { const spot = around(hero.position, 500, 1_000); if (lamps.every((other) => far(other, spot) >= 500)) lamps.push(spot); }
      if (!lamps.length) return null;
      let free = false;
      blur(game, now);
      tellPlayer(hero, "명부에 내 이름이 적혔습니다. 30초 안에 표시된 등불로 가서 이름을 지우세요.", now, true);
      const look = (at, show) => { if (free || !hero.alive || lamps.every((lamp) => far(hero.position, lamp) > 120)) return; free = true; tellPlayer(hero, "등불로 내 이름을 지웠습니다.", at, true); show({ names: called(listed) }); };
      return { spots: lamps, names: called(shuffle([hero, ...listed])), later: [...every(1_000, 29_000, look), [30_000, (at) => {
        const ship = around(hero.position, 900, 1_800), taken = [...struck(listed, hero, () => true), ...(free ? [] : [hero])].filter((player) => player.alive);
        hush(game, at, 30_000);
        for (const player of taken) { shove(boss, player, around(ship, 0, 180), at, "유령선에 끌려왔습니다."); if (player !== boss) hold(game, player, at + 12_000, at, "유령선에 묶였습니다. 12초 동안 움직일 수 없습니다."); sight(boss, player, at); }
        strike(boss, at);
      }]] };
    },
    // 표시를 잠깐 보여 준 뒤 지도를 잉크로 덮는다. 외운 자리로 찾아가야 기록이 돌아온다. 쓸수록 외울 곳이 늘어난다.
    ink({ game, boss, hero, now, power }) {
      const marks = [], until = 20_000 + power * 15_000;
      for (let count = 0; count < Math.min(power, 3); count += 1) marks.push(count ? around(marks.at(-1), 350, 550) : around(hero.position, 450, 700));
      const all = [...marks];
      let covered = false, over = false;
      hush(game, now, until);
      tellPlayer(hero, "지도에 표시된 자리를 외우세요. 10초 뒤에 잉크가 덮습니다.", now, true);
      return { spots: all, later: every(1_000, until, (at, show) => {
        if (over || !hero.alive) return;
        const found = marks.findIndex((spot) => far(hero.position, spot) <= 170), cover = !covered && at - now >= 10_000;
        if (cover) covered = true;
        if (found >= 0) marks.splice(found, 1);
        if (!marks.length) { over = true; game.recordsOffUntil = Math.min(Number(game.recordsOffUntil || 0), at); record(game, at); tellPlayer(hero, "외운 자리를 모두 찾았습니다. 모두의 위치가 다시 기록됩니다.", at, true); return show({ spots: all }); }
        if (at - now >= until) { over = true; caught(game, boss, hero, at, power, "길을 잃었습니다. 잉크에 발이 묶여 잠시 움직일 수 없습니다."); return show({ spots: all }); }
        if (found >= 0) tellPlayer(hero, `맞게 찾았습니다. 외운 자리가 ${marks.length}곳 남았습니다.`, at, true);
        else if (cover) tellPlayer(hero, `잉크가 지도를 덮었습니다. 외운 자리 ${marks.length}곳으로 가세요.`, at, true);
        if (cover) show({ spots: [] });
      }) };
    },

    // ===== 우주 =====
    // 몇 초 사이에 세 곳을 스쳐 지나간다. 한 사람이 한 곳에 휩쓸린다.
    streak({ game, boss, hero, others, now }) {
      const swept = pick(bots(others, hero)), stops = [];
      for (let tries = 0; tries < 600 && stops.length < 3; tries += 1) {
        const spot = { x: randomInt(300, WORLD_SIZE - 300), y: randomInt(300, WORLD_SIZE - 300) };
        if (stops.every((other) => far(other, spot) >= 1_200) && (tries > 300 || others.every((player) => far(player.position, spot) >= 750))) stops.push(spot);
      }
      if (stops.length < 3) return null;
      const flash = (index) => (at) => {
        relocate(boss, stops[index], at);
        if (index === 1 && swept?.alive) send(swept, around(stops[1], 0, 60), at);
        record(game, at);
      };
      flash(0)(now);
      return { spots: stops, later: [[4_000, flash(1)], [8_000, flash(2)]] };
    },
    // 보스가 있는 쪽 절반의 기록이 멎는다. 쓸 때마다 가려지는 방향이 바뀌고, 한 번이라도 기록이 남은 사람은 빠진다.
    shade({ room, game, boss, hero, others, now }) {
      const past = room.storyShade ||= { count: 0, left: null }, across = past.count % 2 === 0, half = WORLD_SIZE / 2;
      const zone = across ? { x: boss.position.x < half ? 0 : half, y: 0, w: half, h: WORLD_SIZE } : { x: 0, y: boss.position.y < half ? 0 : half, w: WORLD_SIZE, h: half };
      const covered = livingPlayers(game).filter((player) => player.position.x >= zone.x && player.position.x < zone.x + zone.w + (zone.x ? 1 : 0) && player.position.y >= zone.y && player.position.y < zone.y + zone.h + (zone.y ? 1 : 0));
      record(game, now, new Map(), covered);
      for (const player of covered) player.nextLocationSnapshotAt = now + 35_000;
      past.count += 1;
      past.left = covered.filter((player) => player !== hero && (!past.left || past.left.includes(player.id))).map((player) => player.id);
      if (others.filter((player) => player !== hero).length < 1) return null;
      return { zones: [zone], names: called(shuffle(livingPlayers(game).filter((player) => past.left.includes(player.id)))) };
    },
    // 올가미가 돌면 멈춰야 하고, 올가미가 날아오면 달려야 한다. 번갈아 되풀이한다.
    lasso({ game, boss, hero, now, power }) {
      let from = null;
      const turns = ["stay", "run", "stay", "run"].slice(0, power + 1), call = (kind, at) => { from = null; if (hero.alive) tellPlayer(hero, kind === "stay" ? "올가미가 돕니다. 지금부터 12초 동안 움직이지 마세요." : "올가미가 날아옵니다. 12초 안에 300m 넘게 달아나세요.", at, true); };
      call(turns[0], now);
      return { later: turns.flatMap((kind, index) => [[index * 14_000 + 3_000, () => { from = { ...hero.position }; }], [index * 14_000 + 13_000, (at) => {
        const moved = from ? far(hero.position, from) : 0;
        if (hero.alive && (kind === "stay" ? moved > 25 : moved < 300)) { hold(game, hero, at + 8_000, at, kind === "stay" ? "움직이다가 올가미에 걸렸습니다. 8초 동안 움직일 수 없습니다." : "달아나지 못해 올가미에 걸렸습니다. 8초 동안 움직일 수 없습니다."); recordOne(game, hero, at); sight(boss, hero, at); }
        if (turns[index + 1]) call(turns[index + 1], at);
      }]]) };
    },
    // 인원을 세는 동안 모두 멈추고 보스만 걷는다. 그동안의 기록은 남지 않아서 누가 움직였는지 알 수 없다.
    headcount({ game, boss, hero, others, now, power }) {
      const lasts = 8_000 + power * 2_000;
      hush(game, now, 30_000);
      for (const player of others) hold(game, player, now + lasts, now, `인원을 세는 중입니다. ${lasts / 1000}초 동안 움직일 수 없습니다.`);
      return { later: [[lasts, (at) => { strike(boss, at); if (hero.alive) tellPlayer(hero, "인원 점검이 끝났습니다. 어서 사람들 곁으로 가세요.", at, true); }], [30_000, (at) => record(game, at)]] };
    },
    // 멈춰 있으면 뜨거워진다. 세 번 달아오르면 불에 덴다. 쓸 때마다 더 빨리 움직여야 한다.
    heat({ game, boss, hero, now, power }) {
      const need = 90 + power * 40, names = ["차갑다", "따뜻하다", "뜨겁다"];
      let from = { ...hero.position }, level = 1;
      tellPlayer(hero, "별이 달아오릅니다. 30초 동안 멈추지 말고 움직이세요.", now, true);
      blur(game, now);
      return { names: [names[1]], later: every(5_000, 30_000, (at, show) => {
        if (!hero.alive) return;
        level = far(hero.position, from) < need ? level + 1 : Math.max(0, level - 1);
        from = { ...hero.position };
        if (level > 2) { level = 1; hold(game, hero, at + 9_000, at, "불에 데어 9초 동안 움직일 수 없습니다."); recordOne(game, hero, at); sight(boss, hero, at); strike(boss, at); }
        show({ names: [names[level]] });
      }) };
    },
    // 보스까지 모두가 조금 전의 자리로 돌아가고, 그 사이의 기록은 없던 일이 된다.
    rewind({ game, boss, hero, now, power }) {
      const back = (at) => {
        for (const player of livingPlayers(game)) {
          if (isJailed(player, at) || inStation(player, at)) continue;
          const old = (player.positionHistory || []).filter((item) => at - item.at >= 25_000);
          shove(boss, player, old.at(-1)?.position || blow(player), at, "시간이 되감겨 조금 전의 자리로 돌아왔습니다.");
          player.positionHistory = old.slice(0, -1);
        }
        blur(game, at);
        strike(boss, at);
      };
      back(now);
      tellPlayer(hero, "시간이 되감겼습니다. 방금 본 기록은 사라졌으니 처음부터 다시 견주세요.", now, true);
      return { later: again(power, 20_000, back) };
    },
    // 노래가 난 자리는 지도에 나오지 않는다. 신호가 세지는지 약해지는지만 듣고 찾아가야 기록이 돌아온다. 쓸수록 노래가 자리를 옮긴다.
    signal({ game, boss, hero, now, power }) {
      const until = 45_000 + power * 25_000, ways = ["그대로입니다. 움직여 보세요.", "세지고 있습니다. 이쪽으로 계속 가세요.", "약해지고 있습니다. 다른 쪽으로 가세요."];
      const sides = ["오른쪽", "오른쪽 아래", "아래쪽", "왼쪽 아래", "왼쪽", "왼쪽 위", "위쪽", "오른쪽 위"];
      let moves = power - 1, was = 0, said = "", told = now, over = false, hidden = now;
      const place = (from, to, at = now) => { game.songAt = around(hero.position, from, to); was = far(hero.position, game.songAt); hidden = at; };
      const found = (text, at) => { over = true; game.recordsOffUntil = Math.min(Number(game.recordsOffUntil || 0), at); record(game, at); tellPlayer(hero, text, at, true); };
      place(700, 1_000);
      hush(game, now, until);
      tellPlayer(hero, `잡음 속에 노래가 숨었습니다. ${until / 1_000}초 안에 신호가 세지는 쪽으로 가서 찾으세요.`, now, true);
      return { later: every(1_000, until, (at, show) => {
        if (over || !hero.alive) return;
        const away = far(hero.position, game.songAt);
        if (away <= 200 && moves > 0) { moves -= 1; place(500, 700, at); said = ""; told = at; return tellPlayer(hero, "노래가 다른 곳으로 옮겨 갔습니다. 다시 찾으세요.", at, true); }
        if (away <= 200) { found("노래를 찾았습니다. 잡음이 걷히고 모두의 위치가 기록되었습니다.", at); return show({ spots: [game.songAt] }); }
        if (at - now >= until) { over = true; caught(game, boss, hero, at, power, "노래를 찾지 못했습니다. 잡음에 갇혀 잠시 움직일 수 없습니다."); return show({ spots: [game.songAt] }); }
        // 3초마다 견주고, 달라졌을 때와 오래 그대로일 때만 말한다.
        if (Math.round((at - now) / 1_000) % 3) return;
        // 한참 헤매면 지도에서 어느 쪽인지도 알려 준다.
        const way = Math.round(Math.atan2(game.songAt.y - hero.position.y, game.songAt.x - hero.position.x) / (Math.PI / 4)) & 7;
        const words = `신호 ${[1_000, 800, 600, 400, 250].filter((reach) => away <= reach).length}칸, ${at - hidden >= 20_000 ? `노래는 지도에서 ${sides[way]}에 있습니다.` : ways[Math.abs(away - was) < 10 ? 0 : away < was ? 1 : 2]}`;
        was = away;
        if (words !== said || at - told >= 15_000) { said = words; told = at; tellPlayer(hero, words, at, true); }
      }) };
    },

    // ===== 개발자 =====
    // 두 짝이 서로를 붙잡고 멈춘다. 보스가 있는 짝은 끝까지 놓지 않는다.
    deadlock({ game, boss, hero, others, now }) {
      const people = shuffle(bots(others, hero));
      if (!people.length) return null;
      const mine = shuffle([boss, people[0]]), other = people.length > 2 ? people.slice(1, 3) : people.length > 1 ? [people[1], hero] : [];
      record(game, now);
      for (const player of [...mine, ...other]) hold(game, player, now + 30_000, now, "서로 기다리느라 멈췄습니다. 한 사람이 먼저 놓아야 풀립니다.");
      return { names: shuffle([mine, other].filter((pair) => pair.length)).map(called), link: "↔", later: other.length ? [[12_000, (at, show) => {
        for (const player of other) if (player.alive) player.rootedUntil = 0;
        const first = other.find((player) => player.alive && player !== hero);
        if (first) say(game, first, "내가 먼저 놓을게. 미안해.|I'll let go first. I'm sorry.|私が先に離すね。ごめん。", at, 300);
        show({ names: [called(mine)] });
      }]] : [] };
    },
    // 건물이 모두 멈추고, 오류 기록에 가장 가까운 건물과 거리가 남는다.
    dump({ game, boss, now }) {
      const place = Object.values(game.facilities).sort((a, b) => far(a, boss.position) - far(b, boss.position))[0];
      stopBuildings(game, now + 45_000);
      record(game, now);
      return { spots: [place], names: [place.name, `${Math.round(far(place, boss.position) / 10) * 10}m`] };
    },
    // 사건 자리와 내 둘레의 화장실을 번갈아 지켜본다.
    breakpoint({ game, boss, hero, now, power }) {
      const near = (from, count) => [...game.restrooms].sort((a, b) => far(a, from) - far(b, from)).slice(0, count).map(({ x, y }) => ({ x, y }));
      let rooms = near(lastScene(game) || hero.position, 1 + power), restAt = 0;
      const look = (at) => {
        if (at < restAt || !hero.alive || rooms.every((spot) => far(hero.position, spot) > 60)) return;
        restAt = at + 20_000;
        hold(game, hero, at + 10_000, at, "지켜보던 화장실에서 걸렸습니다. 10초 동안 움직일 수 없습니다.");
        recordOne(game, hero, at);
        sight(boss, hero, at);
      };
      return { spots: rooms, later: [...every(2_000, 28_000, look), [30_000, (at, show) => { rooms = near(hero.position, 1 + power); tellPlayer(hero, "지켜보는 화장실이 바뀌었습니다. 표시되지 않은 곳에서 씻으세요.", at, true); show({ spots: rooms }); }], ...every(2_000, 28_000, look).map(([wait, run]) => [wait + 30_000, run])] };
    },
    // 나를 뺀 모두의 이름이 '복사본'이 된다. 투표하는 동안에는 본래 이름이 보인다. 쓸 때마다 길어진다.
    guise({ game, boss, hero, others, now, power }) {
      const lasts = 30_000 + power * 10_000;
      game.guises = { ids: [boss, ...bots(others, hero)].map((player) => player.id), until: now + lasts };
      hush(game, now, 30_000);
      tellPlayer(hero, `모두가 ‘복사본’이 되었습니다. ${lasts / 1000}초 동안 누가 누구인지 알 수 없습니다.`, now, true);
      return { later: [[lasts, () => { game.guises = null; }]] };
    },
    // 모두의 능력과 건물이 함께 멈춘다. 쓸 때마다 길어진다.
    steal({ game, boss, hero, others, now, power }) {
      const lasts = 30_000 + power * 15_000;
      for (const target of [boss, ...others]) for (const key of ["jobReadyAt", "agitatorReadyAt", "socialDeleteReadyAt", "powerWorkerHackReadyAt", "transitStopReadyAt", "collectReadyAt", "summonReadyAt"]) target[key] = Math.max(Number(target[key] || 0), now) + lasts;
      stopBuildings(game, now + lasts);
      blur(game, now);
      strike(boss, now);
      tellPlayer(hero, `모두의 직업 능력과 건물이 ${lasts / 1000}초 동안 멈춥니다.`, now, true);
      return {};
    },
    // 모든 건물의 자리를 서로 바꾸고 잠근다. 쓸 때마다 오래 잠긴다.
    admin({ game, boss, hero, now, power }) {
      const places = shuffle(Object.values(game.facilities)), spots = places.map(({ x, y }) => ({ x, y }));
      places.forEach((place, index) => Object.assign(place, spots[(index + 1) % spots.length]));
      game.mapPointsSentTo?.clear();
      stopBuildings(game, now + 20_000 + power * 10_000);
      hero.jobReadyAt = Math.max(Number(hero.jobReadyAt || 0), now + 20_000 + power * 10_000);
      hush(game, now, 30_000);
      strike(boss, now);
      tellPlayer(hero, "모든 건물의 자리가 바뀌고 잠겼습니다. 지도를 다시 확인하세요.", now, true);
      return { spots };
    },
    // 지도를 가로지르는 선이 한 줄씩 훑고 지나간다. 선이 뚫린 곳에 서 있어야 한다. 쓸수록 다른 쪽에서 선이 더 온다.
    scanline({ game, boss, hero, others, now, power }) {
      const people = [boss, ...others], sweeps = Math.min(power, 3), half = 270 - sweeps * 30, lines = [], THICK = 150, REACH = 900, PACE = 75;
      const clip = (from, to) => [Math.max(0, from), Math.min(WORLD_SIZE, to)];
      let down = Math.random() < 0.5;
      const begin = (at) => {
        const along = down ? "x" : "y", mine = hero.position[along], side = Math.random() < 0.5 ? 1 : -1, offset = randomInt(half + 70, half + 250);
        const gap = [mine + side * offset, mine - side * offset].find((spot) => spot > half + 20 && spot < WORLD_SIZE - half - 20);
        const from = hero.position[down ? "y" : "x"], way = shuffle([1, -1]).find((turn) => from - turn * REACH > 0 && from - turn * REACH < WORLD_SIZE);
        lines.push({ at, down, gap, from, way, met: new Set() });
        down = !down;
      };
      const bars = (line, at) => {
        const middle = line.from + line.way * (PACE * (at - line.at) / 1_000 - REACH), [from, to] = clip(middle - THICK / 2, middle + THICK / 2);
        if (to <= from || at - line.at >= REACH * 2_000 / PACE) return [];
        return [[0, line.gap - half], [line.gap + half, WORLD_SIZE]].map(([start, end]) => line.down ? { x: start, y: from, w: end - start, h: to - from } : { x: from, y: start, w: to - from, h: end - start });
      };
      begin(now);
      blur(game, now);
      tellPlayer(hero, "긴 선이 지도를 훑고 옵니다. 선이 뚫린 곳으로 가서 지나가게 하세요.", now, true);
      return { zones: bars(lines[0], now), later: every(1_000, 24_000 + (sweeps - 1) * 14_000, (at, show) => {
        if (lines.length < sweeps && at - now >= lines.length * 14_000) { begin(at); tellPlayer(hero, "다른 쪽에서 선이 하나 더 옵니다. 뚫린 곳을 찾으세요.", at, true); }
        for (const line of lines) {
          const zones = bars(line, at), met = people.filter((player) => player.alive && !line.met.has(player) && zones.some((zone) => inZone(player.position, zone)));
          for (const player of met) line.met.add(player);
          for (const player of struck(met, hero, () => true)) if (player === hero) caught(game, boss, hero, at, power, "선에 걸렸습니다. 읽히는 동안 움직일 수 없습니다."); else { shove(boss, player, blow(player), at, "선에 걸려 멀리 밀려났습니다."); blur(game, at); }
        }
        show({ zones: lines.flatMap((line) => bars(line, at)) });
      }) };
    },
  };
  // 보스가 쓰러지거나 판이 끝나면 남은 흔적을 치운다.
  function clear(game) {
    game.guises = null;
    game.recordsOffUntil = 0;
    game.mutedUntil = 0;
    game.watchedCells = (game.watchedCells || []).filter((cell) => !cell.art);
    game.golds = (game.golds || []).filter((gold) => !gold.art);
  }
  return { ARTS, clear };
};
