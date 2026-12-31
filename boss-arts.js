"use strict";
// 보스 49명의 고유 기술. 이름과 설명은 story-words.js 의 ARTS, 빈틈은 HOLES 에 있다.
// 49명의 원리는 모두 다르다. 한 세계 안에서는 보스를 찾는 방법도 모두 다르다.
// 여기 적힌 거리와 시간은 빈틈의 글과 늘 맞아야 한다. bot-engine.test.js 가 하나씩 맞춰 본다.
//
// 기술은 { spots, names, link, zones, later } 를 돌려준다. 지금 쓸 수 없으면 null 을 돌려주고, 조금 뒤에 다시 해 본다.
// spots: 화면에 적고 지도에 표시할 자리, names: 화면에 적을 이름(배열 안의 배열은 한 묶음), link: 이름 사이에 넣을 글자,
// zones: 지도에 칠할 네모 { x, y, w, h }, later: [[몇 ms 뒤, (그때, show) => 할 일], …]. show 로 화면의 자리와 이름을 바꾼다.
module.exports = function makeBossArts(engine) {
  const { WORLD_SIZE, distanceBetween: far, livingPlayers, isHidden, isJailed, inStation, worldRegion, pointInRegion, pointInCells, cellCenter, clampToWorld, randomPointAround: around, randomInt, shuffle, relocate, stopTransit,
    sealGround, shiftTiles, storyDark, stopBuildings, lastScene, tellPlayer, sight, watch, say, post, calledIn, snapshotIntervalMs, makeId, TILE_SHUFFLE_MS } = engine;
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
    // 잼 냄새가 나는 사람에게, 냄새가 없으면 마지막 사건 자리로 달려온다.
    scent({ game, boss, hero, now }) {
      const point = Number(hero.bloodRisk || 0) > 0 ? hero.position : lastScene(game);
      if (!point) return null;
      const spot = { ...point };
      relocate(boss, around(spot, 60, 220), now);
      return { spots: [spot] };
    },
    swap({ game, boss, hero, others, now }) {
      const other = nearest(bots(others, hero).length ? bots(others, hero) : others, boss.position)[0], [mine, theirs] = [{ ...boss.position }, { ...other.position }];
      record(game, now - 1_000);
      send(other, mine, now);
      relocate(boss, theirs, now);
      record(game, now);
      return { spots: [mine, theirs] };
    },
    // 잔칫집은 보스가 서 있는 곳이다. 초대장이 오기 전부터 거기 있던 사람 가운데 보스가 있다.
    party({ game, boss, hero, others, now }) {
      const place = around(boss.position, 200, 420), guest = pick(bots(others, hero));
      if (guest && others.every((player) => far(player.position, place) > 500)) send(guest, around(place, 100, 420), now);
      record(game, now);
      hold(game, boss, now + 25_000, now);
      return { spots: [place], later: [[25_000, (at) => {
        for (const player of others) if (player.alive && far(player.position, place) > 600) send(player, around(place, 0, 180), at, "초대장에 이끌려 잔칫집에 왔습니다.", 40_000);
        record(game, at);
      }]] };
    },
    triple({ game, boss, hero, others, now }) {
      const pair = shuffle(bots(others, hero)).slice(0, 2);
      if (!pair.length) return null;
      const point = around(boss.position, 800, 2_000);
      record(game, now, new Map([boss, ...pair].map((player) => [player.id, point])));
      return { spots: [point] };
    },
    // 큰 거짓말에 모두가 달아난다. 제자리에 남는 사람은 거짓말한 보스와, 속지 않은 한 사람뿐이다.
    panic({ game, hero, others, now }) {
      const calm = pick(bots(others, hero));
      if (!calm) return null;
      record(game, now - 1_000);
      for (const player of others) if (player !== calm) send(player, blow(player), now, "거짓말에 놀라 멀리 달아났습니다.");
      record(game, now);
      return {};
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
    // 종이 울리고 20초 뒤, 건물 가까이에 있는 사람의 발목에 족쇄를 채운다.
    curfew({ game, hero, others, now }) {
      const places = Object.values(game.facilities), beside = (player) => places.some((place) => far(player.position, place) <= 400);
      tellPlayer(hero, beside(hero) ? "종이 울립니다. 20초 안에 이 건물에서 400m 넘게 떨어지세요." : "종이 울립니다. 20초 동안 건물 가까이 가지 마세요.", now, true);
      return { spots: nearest(places.map((place) => ({ position: place })), hero.position).slice(0, 1).map((item) => item.position), later: [[20_000, (at) => {
        for (const player of others) if (player.alive && beside(player)) { hold(game, player, at + 15_000, at, "족쇄가 채워졌습니다. 15초 동안 움직일 수 없습니다."); recordOne(game, player, at); }
      }]] };
    },
    vanish({ game, boss, hero, others, now }) {
      const pair = shuffle(bots(others, hero).filter((player) => !isJailed(player, now))).slice(0, 2);
      if (!pair.length) return null;
      for (const player of [boss, ...pair]) player.hiddenUntil = now + 25_000;
      record(game, now);
      return {};
    },
    // 보스 둘레의 네 칸을 카드처럼 섞는다. 보스가 선 칸만은 섞지 않는다.
    cards({ game, boss, others, now }) {
      if (game.tileShuffle) return null;
      const own = worldRegion(boss.position), sealed = game.groundSeal?.cells || [];
      const near = Array.from({ length: CELLS * CELLS }, (_, index) => ({ x: index % CELLS, y: Math.floor(index / CELLS) }))
        .filter((cell) => !(cell.x === own.x && cell.y === own.y) && far(cellCenter(cell), boss.position) <= 1_500 && !pointInCells(cellCenter(cell), sealed));
      if (near.length < 4) return null;
      const sets = Array.from({ length: 60 }, () => shuffle(near).slice(0, 4));
      const watched = (cells) => others.filter((player) => !pointInCells(player.position, cells) && cells.every((cell) => far(cellCenter(cell), player.position) <= 1_500)).length;
      const cells = sets.find((set) => watched(set)) || sets[0], moves = cells.map((from, index) => ({ from, to: cells[(index + 1) % 4] }));
      record(game, now - 1_000);
      game.tileShuffle = { cells, moves, until: now + TILE_SHUFFLE_MS };
      shiftTiles(game, moves, now, "내가 있던 칸이 카드처럼 섞여 다른 곳으로 옮겨졌습니다.");
      record(game, now);
      return { spots: cells.map(cellCenter) };
    },
    // 두 사람의 얼굴에 가면을 씌운다. 채팅에 이름을 불러 주면 벗겨지고, 가면을 준 보스가 있던 곳을 알려 준다.
    masks({ game, boss, hero, others, now }) {
      const lost = shuffle(bots(others, hero)).slice(0, 2);
      if (!lost.length) return null;
      const waiting = new Set(lost), saved = [], heard = new Set(game.messages.map((message) => message.id));
      const reveal = (player, at, show) => { const spot = around(boss.position, 60, 300); waiting.delete(player); saved.push(player); recordOne(game, player, at); recordOne(game, boss, at); show({ spots: [spot], names: called([...waiting].length ? [...waiting] : saved) }); };
      const listen = (at, show) => {
        for (const message of game.messages) {
          if (heard.has(message.id)) continue;
          heard.add(message.id);
          if (message.controllerId === hero.id) for (const player of calledIn(message.text, [...waiting].filter((item) => item.alive))) {
            reveal(player, at, show);
            say(game, player, "…내 이름이다. 가면 준 사람, 표시된 곳에 있었어.|...That's my name. The one with the masks was at the marked spot.|…私の名前だ。仮面をくれた人は、印の場所にいたよ。", at);
          }
        }
      };
      return { names: called(lost), later: [...every(1_500, 28_500, listen), [30_000, (at, show) => {
        const left = [...waiting].filter((player) => player.alive);
        if (!left.length) return;
        for (const player of left) send(player, around(boss.position, 60, 280), at);
        record(game, at);
        show({ spots: [left[0].position], names: called(left) });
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
    // 혼자 있는 사람만 돋보기에 잡힌다.
    magnify({ game, boss, hero, others, now }) {
      const people = livingPlayers(game), lonely = others.filter((player) => !isHidden(player, now) && people.every((other) => other === player || far(other.position, player.position) > 1_000));
      for (const player of lonely) { recordOne(game, player, now); sight(boss, player, now); }
      if (lonely.includes(hero)) tellPlayer(hero, "혼자 있다가 돋보기에 잡혔습니다. 지금 있는 곳이 모두에게 기록되었습니다.", now, true);
      return { spots: lonely.map((player) => ({ ...player.position })) };
    },
    // 세 곳에 한 명씩 숨는다. 주인공이 다가가면 들키고, 보스만 멀리 달아난다.
    seek({ game, boss, hero, others, now }) {
      const hiders = shuffle([boss, ...shuffle(bots(others, hero).filter((player) => !isJailed(player, now))).slice(0, 2)]), spots = [];
      for (let tries = 0; tries < 400 && spots.length < hiders.length; tries += 1) {
        const spot = around(hero.position, 700, 1_500);
        if (spots.every((other) => far(other, spot) >= 800)) spots.push(spot);
      }
      if (hiders.length < 2 || spots.length < hiders.length) return null;
      record(game, now);
      hiders.forEach((player, index) => { send(player, spots[index], now); hold(game, player, now + 60_000, now); player.hiddenUntil = now + 60_000; });
      const free = (player) => { player.hiddenUntil = 0; player.rootedUntil = 0; };
      let over = false;
      const look = (at, show) => {
        if (over || !hero.alive) return;
        hiders.forEach((player, index) => {
          if (over || !player.alive || !player.hiddenUntil || far(hero.position, spots[index]) > 350) return;
          free(player);
          recordOne(game, player, at);
          over = player === boss;
          if (over) { relocate(boss, around(spots[index], 1_500, 3_000), at); recordOne(game, boss, at + 1); hiders.forEach(free); }
          tellPlayer(hero, over ? "찾았습니다! 숨어 있던 사람이 멀리 달아났습니다. 보스입니다." : "숨어 있던 사람을 찾았습니다. 달아나지 않았으니 보스가 아닙니다.", at, true);
          show({ spots: over ? [spots[index]] : spots.filter((_, order) => hiders[order].hiddenUntil), names: called([player]) });
        });
      };
      return { spots, later: [...every(1_000, 59_000, look), [60_000, () => hiders.forEach(free)]] };
    },
    // 선물 상자는 보스에게서 먼 곳에만 놓인다. 제때 열면 코인이 나오고, 늦으면 터진다.
    gift({ game, boss, hero, others, now }) {
      const boxes = [];
      for (let tries = 0; tries < 300 && boxes.length < 2; tries += 1) {
        const by = !boxes.length && tries < 60 && far(hero.position, boss.position) > 1_700 ? hero : pick(others), spot = tries < 200 ? around(by.position, 300, 850) : around(boss.position, 1_250, 4_000);
        if (far(spot, boss.position) > 1_200 && boxes.every((box) => far(box, spot) >= 900)) boxes.push(spot);
      }
      if (boxes.length < 2) return null;
      record(game, now);
      const golds = boxes.map((spot) => ({ id: makeId("gold"), ownerId: boss.id, shared: true, art: true, ...spot }));
      (game.golds ||= []).push(...golds);
      return { spots: boxes, later: [[18_000, (at) => {
        const left = golds.filter((gold) => game.golds.includes(gold));
        game.golds = game.golds.filter((gold) => !left.includes(gold));
        for (const player of others) if (player.alive && left.some((gold) => far(player.position, gold) <= 500)) send(player, blow(player), at, "선물 상자가 터져 멀리 날아갔습니다.");
        if (left.length) record(game, at);
      }]] };
    },
    // 모두에게 편지를 보낸다. 답장하지 않은 사람 가운데 보스가 있다.
    letter({ game, boss, hero, others, now }) {
      const people = shuffle(bots(others, hero)), shy = people[0], lines = shuffle([
        "편지 받았어. 나 여기 있어.|Got your letter. I'm here.|手紙、受け取ったよ。ここにいるよ。", "답장이야. 잘 지내?|Here's my reply. How are you?|返事だよ。元気？", "읽었어. 고마워.|I read it. Thank you.|読んだよ。ありがとう。", "늦어서 미안. 답장할게.|Sorry I'm late. Here's my reply.|遅くなってごめん。返事するね。",
        "예쁜 편지네.|What a pretty letter.|きれいな手紙だね。", "답장 쓰는 거 오랜만이다.|It's been a while since I wrote back.|返事を書くの、久しぶり。", "나도 답장 보내.|Sending mine too.|私も返事を送るね。", "편지라니, 반갑다.|A letter! How nice.|手紙だなんて、うれしい。", "나한테도 왔어. 답장!|I got one too. Reply!|私にも届いた。返事！",
      ]);
      if (!shy) return null;
      record(game, now);
      const heard = new Set(game.messages.map((message) => message.id));
      people.slice(1).forEach((player, index) => say(game, player, lines[index % lines.length], now, randomInt(3_000, 26_000)));
      tellPlayer(hero, "편지가 왔습니다. 40초 안에 채팅으로 답장하세요.", now, true);
      return { later: [[40_000, (at, show) => {
        if (hero.alive && !game.messages.some((message) => message.controllerId === hero.id && !heard.has(message.id))) hold(game, hero, at + 15_000, at, "답장하지 않아 솜사탕 실에 묶였습니다. 15초 뒤에 풀립니다.");
        show({ names: called(shuffle([boss, shy].filter((player) => player.alive))) });
      }]] };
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
    eyes({ hero, now, room, boss }) {
      const first = worldRegion(hero.position), second = worldRegion(around(cellCenter(first), 500, 900)), set = [first, second].filter((cell) => watch(room, boss, cell, now));
      return set.length ? { spots: [first, second].map(cellCenter) } : null;
    },
    mark({ game, boss, hero, others, now }) {
      const other = pick(bots(others, hero)), doors = shuffle([around(boss.position, 900, 2_200), around(boss.position, 900, 2_200)]);
      if (!other || far(...doors) < 800) return null;
      record(game, now);
      return { spots: doors, later: [[30_000, (at) => {
        [boss, other].forEach((player, index) => { if (player.alive) relocate(player, around(doors[index], 0, 180), at); });
        record(game, at);
      }]] };
    },
    // 시한장치는 늘 가장 가까운 사람에게 넘어간다. 보스만은 건너뛴다.
    potato({ game, boss, hero, others, now }) {
      const after = (first) => nearest(others.filter((player) => player !== first), first.position)[0];
      const line = shuffle(bots(others, hero)).map((first) => ({ first, second: after(first) })).filter(({ second }) => second).map((item) => ({ ...item, gap: far(item.first.position, item.second.position) }));
      let pass = line.find(({ first, gap }) => far(boss.position, first.position) < gap - 60);
      if (!pass) {
        pass = line.filter(({ gap }) => gap > 100).sort((a, b) => b.gap - a.gap)[0];
        if (!pass) return null;
        relocate(boss, around(pass.first.position, Math.min(120, pass.gap * 0.3), Math.min(pass.gap > 500 ? pass.gap - 150 : pass.gap * 0.6, 900)), now);
      }
      const { first, second } = pass;
      record(game, now);
      tellPlayer(first, "시한장치가 발밑에 놓였습니다. 곧 가까운 사람에게 넘어갑니다.", now, true);
      return { names: called([first, second]), link: "→", later: [
        [15_000, (at) => { if (second.alive) tellPlayer(second, "시한장치가 나에게 넘어왔습니다. 15초 뒤에 터집니다.", at, true); }],
        [30_000, (at) => { if (!second.alive) return; send(second, blow(second), at, "시한장치가 터져 멀리 날아갔습니다."); record(game, at); }],
      ] };
    },
    // 옛 기록을 지운다. 보스와 한 사람의 기록만 그대로 남는다.
    wipe({ game, boss, hero, others, now }) {
      const long = (player) => (player.positionHistory || []).length, kept = shuffle(bots(others, hero).filter((player) => long(player) >= 4))[0];
      if (!kept || long(boss) < 4) return null;
      record(game, now);
      for (const player of others) if (player !== kept) player.positionHistory = player.positionHistory.slice(-2);
      return {};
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
    // 세로 두 줄에 빛기둥이 선다. 15초 안에 나가지 않으면 드러난다.
    pillar({ game, boss, hero, others, now }) {
      const at = worldRegion(hero.position), left = Math.max(0, Math.min(CELLS - 2, at.x - randomInt(0, 1))), zone = { x: left * 500, y: 0, w: 1_000, h: WORLD_SIZE };
      tellPlayer(hero, "빛기둥이 내려옵니다. 15초 안에 표시된 두 줄에서 나가세요.", now, true);
      return { spots: [left, left + 1].map((x) => cellCenter({ x, y: at.y })), zones: [zone], later: [[15_000, (later) => {
        for (const player of others) if (player.alive && player.position.x >= zone.x && player.position.x < zone.x + zone.w) {
          recordOne(game, player, later); sight(boss, player, later);
          hold(game, player, later + 10_000, later, "빛기둥에 드러났습니다. 10초 동안 움직일 수 없습니다.");
        }
      }]] };
    },
    // 보스가 한 사람의 그림자를 입는다. 세 번 잇따라 기록이 똑같다.
    shadow({ game, boss, hero, others, now }) {
      const worn = nearest(bots(others, hero), boss.position).reverse()[0];
      if (!worn) return null;
      const copy = (at) => record(game, at, worn.alive ? new Map([[boss.id, worn.position]]) : new Map());
      copy(now);
      return { later: [[12_000, copy], [24_000, copy]] };
    },
    // 보스 둘레의 여덟 칸이 차례로 불탄다. 끝까지 타지 않는 가운데 칸에 보스가 있다.
    lava({ game, boss, others, now }) {
      const own = worldRegion(boss.position), ring = shuffle([-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x: own.x + x, y: own.y + y }))).filter((cell) => (cell.x !== own.x || cell.y !== own.y) && cell.x >= 0 && cell.y >= 0 && cell.x < CELLS && cell.y < CELLS));
      const zone = (count) => ring.slice(0, Math.ceil(ring.length * count)).map((cell) => ({ x: cell.x * 500, y: cell.y * 500, w: 500, h: 500 })), grow = (count) => (at, show) => show({ zones: zone(count) });
      record(game, now);
      hold(game, boss, now + 30_000, now);
      for (const player of others) if (pointInCells(player.position, ring)) tellPlayer(player, "발밑에서 용암이 끓습니다. 30초 안에 표시된 칸에서 나가세요.", now, true);
      return { zones: zone(1 / 3), later: [[10_000, grow(2 / 3)], [20_000, grow(1)], [30_000, (at) => {
        if (!pointInRegion(boss.position, own)) relocate(boss, cellCenter(own), at);
        for (const player of others) if (player.alive && pointInCells(player.position, ring)) send(player, around(boss.position, 1_300, 2_200), at, "용암이 솟아 멀리 날아갔습니다.");
        record(game, at);
      }]] };
    },
    // 모두의 기록이 거울처럼 좌우로 뒤집힌다. 거울을 든 보스만 그대로다.
    mirror({ game, others, now }) {
      record(game, now - 1_000);
      record(game, now, new Map(others.map((player) => [player.id, { x: Math.min(WORLD_SIZE - 1, WORLD_SIZE - player.position.x), y: player.position.y }])));
      return {};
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
    shell({ game, boss, now }) {
      const scene = lastScene(game);
      if (!scene) return null;
      const spot = { ...scene }, cell = worldRegion(spot);
      return { spots: [spot], zones: [{ x: cell.x * 500, y: cell.y * 500, w: 500, h: 500 }], later: [[20_000, (at) => { if (!game.groundSeal) sealGround(game, boss, [cell], 15_000, "포격에 휘말렸습니다. 15초 동안 움직일 수 없습니다.", at); }]] };
    },
    // 노래가 세 번 들린다. 그때마다 가까운 사람들이 노래하는 보스 쪽으로 걸어간다.
    siren({ game, boss, others, now }) {
      const pull = (at) => {
        for (const player of nearest(others.filter((item) => item.alive), boss.position).filter((item, index) => index < 2 || far(item.position, boss.position) <= 2_000)) {
          const gap = far(player.position, boss.position), step = Math.min(400, gap - 150);
          if (step > 0) send(player, { x: Math.round(player.position.x + (boss.position.x - player.position.x) * step / gap), y: Math.round(player.position.y + (boss.position.y - player.position.y) * step / gap) }, at, "노래에 이끌려 걸어갑니다.");
        }
        record(game, at);
      };
      record(game, now - 1_000);
      hold(game, boss, now + 18_000, now);
      pull(now);
      return { later: [[8_000, pull], [16_000, pull]] };
    },
    // 25초 뒤, 혼자 있는 사람은 모두 불꽃에 날아간다. 불꽃을 쏘는 보스만 혼자 있어도 남는다.
    fireworks({ game, boss, hero, others, now }) {
      const alone = (player) => livingPlayers(game).every((other) => other === player || far(other.position, player.position) > 700);
      record(game, now);
      tellPlayer(hero, "불꽃이 올라갑니다. 25초 안에 누군가의 700m 안으로 가세요.", now, true);
      return { later: [[25_000, (at) => {
        for (let tries = 0; tries < 200 && !alone(boss); tries += 1) relocate(boss, { x: randomInt(100, WORLD_SIZE - 100), y: randomInt(100, WORLD_SIZE - 100) }, at);
        const lonely = others.filter((player) => player.alive && alone(player));
        record(game, at - 1_000);
        for (const player of lonely) {
          let spot = blow(player);
          for (let tries = 0; tries < 60 && far(spot, boss.position) <= 750; tries += 1) spot = blow(player);
          send(player, spot, at, "혼자 있다가 불꽃에 날아갔습니다.");
        }
        record(game, at);
      }]] };
    },
    // 명부에 적힌 사람들이 유령선으로 걸어간다. 가지 않은 두 사람 가운데 하나가 보스다.
    roster({ game, boss, hero, others, now }) {
      const listed = shuffle(bots(others, hero)).slice(0, 3);
      if (listed.length < 2) return null;
      record(game, now);
      return { names: called(shuffle([boss, ...listed])), later: [[30_000, (at, show) => {
        // 배는 이때의 보스에게서 떨어진 곳에 나타나고, 배에서 가장 먼 사람이 남는다. 남은 사람이 우연히 배 곁에 있으면 단서가 어긋난다.
        const ship = around(boss.position, 1_200, 2_600), away = (player) => far(player.position, ship);
        const [stay, ...walkers] = listed.filter((player) => player.alive).sort((one, two) => away(two) - away(one));
        for (const player of walkers) send(player, around(ship, 0, 180), at);
        record(game, at);
        show({ spots: [ship], names: called(shuffle([boss, stay])) });
      }]] };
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
    // 올가미가 15초 동안 돈다. 그동안 움직인 사람이 걸린다.
    lasso({ game, hero, now }) {
      let from = null, caught = false;
      tellPlayer(hero, "올가미가 돕니다. 15초 동안 움직이지 마세요.", now, true);
      const check = (at) => {
        if (!from || caught || !hero.alive || far(hero.position, from) <= 25) return;
        caught = true;
        hold(game, hero, at + 15_000, at, "움직이다가 올가미에 걸렸습니다. 15초 동안 움직일 수 없습니다.");
        recordOne(game, hero, at);
      };
      return { later: [[4_000, () => { from = { ...hero.position }; }], ...every(1_000, 15_000, check).slice(4)] };
    },
    // 승객 명단에서 두 사람이 빠진다.
    headcount({ game, boss, hero, others, now }) {
      const missed = pick(bots(others, hero));
      if (!missed) return null;
      record(game, now);
      for (const player of others) hold(game, player, now + 10_000, now, "인원을 세는 중입니다. 10초 동안 움직일 수 없습니다.");
      return { names: called(shuffle(others.filter((player) => player !== missed))) };
    },
    // 주인공이 보스에게 얼마나 가까운지 온도로 세 번 알려 준다. 마지막에 가까이 있으면 열기에 묶인다.
    heat({ game, boss, hero, now }) {
      const felt = [], feel = (at, show = null) => {
        if (!hero.alive) return;
        const gap = far(hero.position, boss.position), level = gap <= 700 ? 0 : gap <= 1_500 ? 1 : 2;
        felt.push(["뜨겁다", "따뜻하다", "차갑다"][level]);
        tellPlayer(hero, ["지금 뜨겁습니다. 보스가 700m 안에 있습니다.", "지금 따뜻합니다. 보스가 1,500m 안에 있습니다.", "지금 차갑습니다. 보스는 1,500m 밖에 있습니다."][level], at);
        record(game, at);
        show?.({ names: [...felt] });
        if (felt.length === 3 && !level) hold(game, hero, at + 10_000, at, "열기에 붙잡혔습니다. 10초 동안 움직일 수 없습니다.");
      };
      feel(now);
      return { names: [...felt], link: "→", later: [[15_000, feel], [30_000, feel]] };
    },
    rewind({ game, hero, others, now }) {
      const back = others.map((player) => ({ player, spot: (player.positionHistory || []).filter((item) => now - item.at >= 20_000).at(-1)?.position })).filter(({ spot }) => spot);
      const stays = pick(back.filter(({ player }) => player !== hero));
      if (back.length < 2) return null;
      record(game, now - 1_000);
      for (const { player, spot } of back) if (player !== stays?.player) send(player, spot, now, "보스의 기술로 조금 전의 자리로 되돌아왔습니다.");
      record(game, now);
      return {};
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
    // 마지막 사건 자리에서 가장 가까운 화장실 두 곳을 지켜본다.
    breakpoint({ game, boss, hero, now }) {
      const from = lastScene(game) || hero.position, rooms = [...game.restrooms].sort((a, b) => far(a, from) - far(b, from)).slice(0, 2).map(({ x, y }) => ({ x, y }));
      let caught = false;
      return { spots: rooms, later: every(2_000, 60_000, (at) => {
        if (caught || !hero.alive || rooms.every((spot) => far(hero.position, spot) > 60)) return;
        caught = true;
        hold(game, hero, at + 10_000, at, "지켜보던 화장실에서 걸렸습니다. 10초 동안 움직일 수 없습니다.");
        recordOne(game, hero, at);
        sight(boss, hero, at);
      }) };
    },
    // 두 사람의 이름이 40초 동안 '복사본'으로 바뀐다. 투표하는 동안에는 본래 이름이 보인다.
    guise({ game, boss, hero, others, now }) {
      const other = pick(bots(others, hero));
      if (!other) return null;
      game.guises = { ids: [boss.id, other.id], until: now + 40_000 };
      record(game, now);
      return { later: [[40_000, () => { game.guises = null; }]] };
    },
    steal({ game, boss, others, now }) {
      const target = nearest(others, boss.position)[0];
      for (const key of ["jobReadyAt", "agitatorReadyAt", "socialDeleteReadyAt", "powerWorkerHackReadyAt", "transitStopReadyAt", "collectReadyAt", "summonReadyAt"]) target[key] = Math.max(Number(target[key] || 0), now) + 60_000;
      tellPlayer(target, "보스가 내 직업 능력을 60초 동안 빼앗았습니다. 보스는 그때 나와 가장 가까운 곳에 있었습니다.", now, true);
      record(game, now);
      return { spots: [{ ...target.position }], names: called([target]) };
    },
    // 건물 하나를 자기 곁으로 옮긴다.
    admin({ game, boss, now }) {
      const places = Object.values(game.facilities), place = [...places].sort((a, b) => far(b, boss.position) - far(a, boss.position))[0], others = places.filter((item) => item !== place);
      let spot = null;
      for (let tries = 0; tries < 200 && !spot; tries += 1) { const point = around(boss.position, 150, 600); if (others.every((item) => far(item, point) >= 260)) spot = point; }
      if (!spot || far(place, boss.position) < 800) return null;
      Object.assign(place, spot);
      record(game, now);
      return { spots: [spot], names: [place.name] };
    },
  };
  // 보스가 쓰러지거나 판이 끝나면 남은 흔적을 치운다.
  function clear(game) {
    game.guises = null;
    game.golds = (game.golds || []).filter((gold) => !gold.art);
  }
  return { ARTS, clear };
};
