"use strict";
// 보스 57명의 고유 기술. 이름과 설명은 story-words.js 의 ARTS 에 있고, 판을 벌이는 도구는 boss-round.js 에 있다.
// 57개는 놀이부터 모두 다르다. 그 보스가 무엇을 바라는지가 곧 규칙이다. 사람을 멈춰 세우는 기술은 하나도 없다.
// 브론즈와 실버 보스(4편, 8편)는 이기면 보스가 누구인지에 바짝 다가선다(HOLES 에 적힌 그대로다).
// 골드 보스부터는 이겨도 보스가 누구인지 드러나지 않는다. 쓸 때마다(power 1~3) 어려워진다.
module.exports = function makeBossArts(engine) {
  const { Round, clear, words, name, place, word, pick, far, around, shuffle, randomInt, inZone, square, lastSpot, inStation, S } = require("./boss-round.js")(engine);
  const { WORLD_SIZE, worldRegion, pointInRegion, lastScene, voiceLine, jobName, chatOf, stopBuildings } = engine;
  const SIDES = [words("북서쪽|Northwest|北西"), words("북동쪽|Northeast|北東"), words("남서쪽|Southwest|南西"), words("남동쪽|Southeast|南東")];
  const sideOf = (point) => (point.y >= WORLD_SIZE / 2 ? 2 : 0) + (point.x >= WORLD_SIZE / 2 ? 1 : 0);
  const middleOf = (side) => ({ x: side % 2 ? 4_500 : 1_500, y: side > 1 ? 4_500 : 1_500 });
  const YES = words("맞아요|That's right|そうです"), NO = words("아니에요|That's not right|ちがいます");
  const list = (people) => words(people.map((_, index) => `{${index}}`).join(", ") || "아무도 없음|nobody|誰もいない", ...people.map(name));
  const near = (people, point) => [...people].sort((a, b) => far(a.position, point) - far(b.position, point));
  // 정답 하나와 오답 여럿을 섞어 [보기, 정답 번호] 로 만든다.
  const mixed = (right, wrong) => { const all = shuffle([right, ...wrong]); return [all, all.indexOf(right)]; };
  // 서로 다른 칸 이름. 헷갈리지 않게 서로 1km 넘게 떨어진 곳만 고른다.
  function otherPlaces(taken, count) {
    const made = [...taken], found = [];
    for (let tries = 0; found.length < count && tries < 400; tries += 1) {
      const spot = { x: randomInt(150, WORLD_SIZE - 150), y: randomInt(150, WORLD_SIZE - 150) };
      if (made.every((one) => far(one, spot) > 1_000)) { made.push(spot); found.push(spot); }
    }
    return found;
  }
  // 지금 게임에서 눈으로 확인할 수 있는 사실. [참말, 거짓말]
  function facts(r) {
    const living = r.game.players.filter((player) => player.alive).length, buildings = Object.values(r.game.facilities), building = pick(buildings), someone = pick(r.bots), made = [
      [words("지금 살아 있는 사람은 {0}명이다.|{0} people are alive right now.|今、生きている人は{0}人だ。", living), words("지금 살아 있는 사람은 {0}명이다.|{0} people are alive right now.|今、生きている人は{0}人だ。", living + pick([-1, 1]))],
      [words("{0} 자리는 지도의 {1}이다.|{0} is in the {1} of the map.|{0}は地図の{1}にある。", word(building.name), SIDES[sideOf(building)]), words("{0} 자리는 지도의 {1}이다.|{0} is in the {1} of the map.|{0}は地図の{1}にある。", word(building.name), SIDES[3 - sideOf(building)])],
      [words("내가 가진 코인은 {0}개다.|I have {0} coins.|自分のコインは{0}枚だ。", Number(r.hero.coins || 0)), words("내가 가진 코인은 {0}개다.|I have {0} coins.|自分のコインは{0}枚だ。", Number(r.hero.coins || 0) + randomInt(1, 3))],
    ];
    if (someone) { const spot = lastSpot(someone); made.push([words("{0}님의 마지막 기록은 {1}이다.|The last record of {0} is {1}.|{0}さんの最後の記録は{1}だ。", name(someone), place(spot)), words("{0}님의 마지막 기록은 {1}이다.|The last record of {0} is {1}.|{0}さんの最後の記録は{1}だ。", name(someone), place(otherPlaces([spot], 1)[0]))]); }
    return shuffle(made);
  }
  // 차례로 묻는다. each(번호, 다음) 이 묻고, 맞고 틀림을 next 에 넘긴다. 다 물으면 done(맞힌 수).
  function rounds(count, each, done) {
    let right = 0;
    const go = (index) => index >= count ? done(right) : each(index, (good) => { if (good) right += 1; go(index + 1); });
    go(0);
  }

  const ARTS = {
    // ===== 클래식 =====
    // 시그널: 모두가 내 신호대로만 움직이는 도시. 켜진 차례를 외워 그대로 누른다.
    signals(r) {
      const count = 2 + r.power, steps = [];
      while (steps.length < count) { const next = randomInt(0, 3); if (steps.slice(-2).some((one) => one !== next) || steps.length < 2) steps.push(next); }
      r.order("신호가 켜지는 차례를 외웠다가, 같은 차례로 누르세요.|Remember the order of the lights, then press them in the same order.|信号がつく順番を覚えて、同じ順番で押してください。");
      r.ask(words("신호가 켜진 차례대로 누르세요.|Press the lights in the order they lit up.|信号がついた順に押してください。"), [words("빨간불|Red|赤"), words("노란불|Yellow|黄"), words("초록불|Green|青")], 12 + count * 2,
        (given) => given && given.every((one, index) => one === steps[index]) ? r.win("신호를 먼저 읽어 냈습니다. 교차로 사진에 두 사람이 찍혔습니다.|You read the signals first. Two people were caught on the crossing camera.|信号を先に読み切りました。交差点の写真に二人が写っています。", "two")
          : r.lose("신호를 잘못 읽어 교차로에서 부딪힐 뻔했습니다.|You misread the signals and nearly had an accident.|信号を読み違え、交差点でぶつかりそうになりました。", "coin", "hunt"),
        { right: steps, many: count, repeat: true, scene: { kind: "lights", steps } });
    },
    // 블라인드: 아무도 나를 볼 수 없는 밤. 손전등은 세 번뿐이고, 빛을 맞은 보스만 다른 쪽으로 달아난다.
    torch(r) {
      r.harm("dark", 36);
      let caught = null;
      r.order("손전등을 세 번 켤 수 있습니다. 비출 쪽을 고르세요.|You can use your flashlight three times. Choose where to point it.|懐中電灯を3回使えます。照らす方向を選んでください。");
      rounds(3, (index, next) => r.ask(words("어느 쪽을 비출까요? 남은 불빛 {0}번|Where do you shine the light? {0} left|どちらを照らしますか？残り{0}回", 3 - index), SIDES, 12, (given) => {
        const side = given ?? randomInt(0, 4), there = r.people.filter((player) => player.alive && player !== r.hero && !inStation(player, r.now) && sideOf(player.position) === side), fled = there.includes(r.boss);
        if (fled) { caught = there; r.send(r.boss, around(middleOf(pick([0, 1, 2, 3].filter((one) => one !== side))), 0, 1_200)); }
        r.note(fled ? "{0}: {1}. 누군가 빛을 피해 달아났습니다!|{0}: {1}. Someone fled from the light!|{0}：{1}。誰かが光から逃げました！" : "{0}: {1}. 달아나는 사람은 없었습니다.|{0}: {1}. Nobody ran away.|{0}：{1}。逃げた人はいません。", SIDES[side], list(there));
        next(fled);
      }, { right: sideOf(r.boss.position) }), () => caught ? r.win(words("빛을 피해 달아난 사람은 이 가운데 있습니다: {0}|The one who fled is among these: {0}|光から逃げた人はこの中にいます：{0}", list(caught)), ["shield", 20])
        : r.lose("불빛이 꺼졌습니다. 어둠 속에서 숨소리가 가까워집니다.|The light went out. Something is breathing closer in the dark.|明かりが消えました。暗闇の中で息づかいが近づきます。", "hunt"));
    },
    // 하운드: 끝나지 않는 사건. 그때 어디 있었는지 캐묻는다. 기록과 다르게 말하면 걸린다.
    alibi(r) {
      const seen = (r.hero.positionHistory || []).filter((item) => r.now - item.at > 15 * S && r.now - item.at < 260 * S), count = Math.min(seen.length, r.power > 1 ? 2 : 1);
      if (!count) return false;
      r.order("내 위치 기록과 똑같이 대답하세요. 기록은 지도에서 볼 수 있습니다.|Answer exactly as your location records say. You can check them on the map.|自分の位置記録と同じように答えてください。記録は地図で確かめられます。");
      rounds(count, (index, next) => {
        const item = index ? pick(seen) : seen[Math.floor(seen.length / 2)], [options, right] = mixed(item.position, otherPlaces([item.position], 2));
        r.ask(words("“{0}초 전에는, 어디에 계셨습니까?”|“Where were you {0} seconds ago?”|「{0}秒前は、どちらに？」", Math.round((r.now - item.at) / 1_000)), options.map(place), 24 - r.power * 2, (given) => next(given === right), { right });
      }, (right) => right === count ? r.win("“…기록과 맞는군요.” 냄새를 놓친 개가 수첩을 덮습니다.|“...That matches the records.” The hound loses the scent and closes his notebook.|「…記録と合いますね」においを見失った猟犬が、手帳を閉じます。", "quick", ["clean", 15])
        : r.lose("“지금, 거짓말하셨습니다.” 수첩에 내 이름이 적혔습니다.|“You just lied.” Your name goes into the notebook.|「今、嘘をつきましたね」手帳に自分の名前が書かれました。", "seen", ["doubt", 60]));
    },
    // 네로: 따뜻한 누군가의 자리. 방금까지 사람이 있던 자리를 기록에서 찾아 고양이를 꾀어낸다.
    warmseat(r) {
      const fresh = r.people.filter((player) => player !== r.hero && player.alive && player.positionHistory?.length).sort((a, b) => b.positionHistory.at(-1).at - a.positionHistory.at(-1).at)[0];
      if (!fresh) return false;
      const everyone = r.game.players.flatMap((player) => (player.positionHistory || []).slice(-6).map((item) => item.position)), warm = lastSpot(fresh);
      const cold = otherPlaces([warm], 30).filter((spot) => everyone.every((one) => far(one, spot) > 700)).slice(0, r.power > 1 ? 3 : 2);
      if (cold.length < 2) return false;
      const [options, right] = mixed(warm, cold);
      r.order("고양이가 내 능력 위에 앉았습니다. 방금까지 사람이 있던 자리로 꾀어내세요.|A cat is sitting on your ability. Lure it to a place where someone just was.|猫が自分の能力の上に座りました。ついさっきまで人がいた場所へ誘い出してください。");
      r.ask(words("따뜻한 자리는 어디일까요? 지도의 기록에서 찾아보세요.|Which place is still warm? Look at the records on the map.|まだ温かい場所はどこ？地図の記録を見てください。"), options.map(place), 24 - r.power * 2,
        (given) => given === right ? r.win("“…여기, 아직 따뜻하네.” 고양이가 그 자리에서 몸을 말고 잠듭니다.|“...It's still warm here.” The cat curls up and falls asleep.|「…ここ、まだ温かい」猫がそこで丸くなって眠ります。", "ready")
          : r.lose("“차가워. 그럼 네 자리로 할래.”|“It's cold. Then I'll take yours.”|「冷たい。じゃあ、きみの席にする」", ["drain", 60 + r.power * 15], "hunt"), { right });
    },
    // 해피: 모두가 와 주는 생일. 선물이 든 상자를 눈으로 쫓는다. 나머지는 폭죽이다.
    boxes(r) {
      const count = r.power > 2 ? 4 : 3, prize = randomInt(0, count), swaps = [];
      let at = prize;
      while (swaps.length < 2 + r.power * 2) { const [a, b] = shuffle(Array.from({ length: count }, (_, index) => index)); swaps.push([a, b]); at = at === a ? b : at === b ? a : at; }
      r.order("선물이 든 상자를 눈으로 쫓아가세요. 나머지 상자에는 폭죽이 들어 있습니다.|Keep your eyes on the box with the present. The others are full of firecrackers.|プレゼントの入った箱を目で追ってください。ほかの箱は爆竹です。");
      r.ask(words("선물이 든 상자는 어느 것일까요?|Which box has the present?|プレゼントが入っているのはどの箱？"), Array.from({ length: count }, (_, index) => words("{0}번 상자|Box {0}|{0}番の箱", index + 1)), 14 + swaps.length, (given) => given === at
        ? r.win("“맞혔어! 생일인데, 선물 주는 게 제일 좋더라.”|“You got it! Giving is my favorite part of a birthday.”|「当たり！誕生日って、あげるのがいちばん楽しいんだ」", "coin", ["shield", 20])
        : r.lose("펑! 상자에서 폭죽이 터졌습니다. “왜 아무도 선물을 안 받아 줘?”|Bang! The box was full of firecrackers. “Why won't anyone take my present?”|パン！箱から爆竹が。「どうして誰も受け取ってくれないの？」", "scatter", ["hush", 20 + r.power * 5]), { right: at, scene: { kind: "boxes", count, prize, swaps } });
    },
    // 검은 우산: 커피만 드리던 사람이 쓰던 기록. 진짜 기록 사이에 끼워 넣은 가짜 한 줄을 찾는다.
    forged(r) {
      const people = shuffle(r.people.filter((player) => player !== r.hero && player.alive && player.positionHistory?.length)).slice(0, 2 + Math.min(2, r.power)), fake = pick(people);
      if (people.length < 3) return false;
      const rows = people.map((player) => words("{0} · {1}", name(player), place(player === fake ? otherPlaces([lastSpot(player)], 1)[0] : lastSpot(player))));
      r.order("마지막 위치 기록 가운데 하나가 고쳐졌습니다. 지도와 견줘 가짜를 찾으세요.|One of these last records was rewritten. Compare them with the map and find the fake.|最後の位置記録のうち一つが書き換えられました。地図と見比べて偽物を見つけてください。");
      r.ask(words("“기록은 전부 제가 쓴 거예요. 어느 것이 거짓일까요?”|“I wrote every record. Which one is false?”|「記録は全部わたしが書いたものです。どれが嘘でしょう？」"), rows, 26 - r.power * 3, (given) => given === people.indexOf(fake)
        ? r.win("“…제 글씨를, 알아보시네요.” 고친 기록이 지워졌습니다.|“...You recognized my handwriting.” The false record is gone.|「…わたしの字が、わかるんですね」書き換えた記録が消えました。", ["shield", 40], "ready")
        : r.lose("가짜 기록이 진짜가 되었습니다. 거기에는 내가 범인이라고 적혀 있습니다.|The false record became the truth. It says you did it.|偽の記録が本物になりました。そこには自分が犯人だと書かれています。", ["doubt", 60 + r.power * 20], "novote"), { right: people.indexOf(fake) });
    },
    // 블러프: 무슨 말이든 믿어 주는 얼굴들. 눈으로 확인할 수 있는 말만 믿는다. 거짓말할 때만 나오는 버릇이 있다.
    trust(r) {
      const talk = facts(r), count = Math.min(talk.length, 2 + Math.min(2, r.power));
      r.order("진우의 말이 참말인지 거짓말인지 가려내세요. 거짓말할 때만 하는 말버릇이 있습니다.|Decide whether Jinwoo is telling the truth. He has a habit that only shows when he lies.|ジヌの言葉が本当か嘘か見分けてください。嘘をつくときだけ出る口癖があります。");
      rounds(count, (index, next) => {
        const lie = Math.random() < 0.5;
        r.ask(words(lie ? "“{0} 정말로요.”|“{0} Honestly.”|「{0}本当ですよ」" : "“{0}”", talk[index][Number(lie)]), [words("믿는다|Believe him|信じる"), words("안 믿는다|Don't believe him|信じない")], 15 - r.power, (given) => next(given === Number(lie)), { right: Number(lie) });
      }, (right) => right >= count - Number(count > 3) ? r.win("넥타이를 잡은 손이 미끄러집니다. “어. 왜, 안 속지?”|His hand slips off his tie. “Huh. Why aren't you fooled?”|ネクタイを握る手がすべります。「あれ。どうして、だまされない？」", "coin", ["shield", 30])
        : r.lose("“고맙습니다. 믿어 줘서.” 주머니가 가벼워졌습니다.|“Thank you for believing me.” Your pocket feels lighter.|「ありがとうございます。信じてくれて」ポケットが軽くなりました。", "coin", ["doubt", 60]));
    },
    // 뮤트: 벨이 울리지 않는 하룻밤. 배터리는 두 칸, 전화는 네 통. 말없는 전화는 친구가 아니다.
    battery(r) {
      const friends = shuffle(r.bots).slice(0, 3), calls = shuffle([...friends.map((player) => ({ player })), { player: pick(friends), mute: true }]);
      if (friends.length < 2) return false;
      let left = 2, saved = [], drained = false;
      r.order("배터리가 두 칸 남았습니다. 친구의 전화를 받으세요. 말이 없는 전화는 친구가 아닙니다.|Your battery has two bars left. Answer your friends. A silent call is not a friend.|電池は残り2つ。友だちの電話に出てください。無言の電話は友だちではありません。");
      const done = () => {
        const lost = friends.filter((player) => !saved.includes(player));
        r.harm("novote", lost.map((player) => player.id));
        const tail = lost.length ? words("받지 못한 사람은 다음 투표에서 표가 세지지 않습니다: {0}|Those you missed can't vote next time: {0}|出られなかった人は次の投票で数えられません：{0}", list(lost)) : null;
        return saved.length >= Math.min(2, friends.length) && !drained ? r.win("수화기 너머에서, 누군가 처음으로 숨을 내쉽니다.|On the other end, someone breathes out for the first time.|受話器の向こうで、誰かが初めて息をつきました。", "coin", tail) : r.lose("(노란 쪽지) 조용해졌네요. 이제, 아무도 안 불러요.|(A yellow note) It's quiet now. Nobody is calling anymore.|（黄色いメモ）静かになりました。もう、誰も呼びません。", ["mute", 20 + r.power * 10], tail);
      };
      const ring = (index) => {
        r.meter(left, 2);
        if (!left || index >= calls.length) return done();
        const { player, mute } = calls[index];
        r.ask(words(mute ? r.power > 1 ? "{0} 이름으로 전화가 왔습니다. “…여보세요. …여보세요.”|A call from {0}. “...Hello. ...Hello.”|{0}の名前で着信。「…もしもし。…もしもし」" : "{0} 이름으로 전화가 왔습니다. “……”|A call from {0}. “......”|{0}の名前で着信。「……」" : "{0} 이름으로 전화가 왔습니다. “{1}”|A call from {0}. “{1}”|{0}の名前で着信。「{1}」", name(player), words(voiceLine(r.room, player, "idle") || "지금 어디야? 나랑 같이 있자.|Where are you? Let's stick together.|今どこ？いっしょにいよう。")),
          [words("받는다|Answer|出る"), words("안 받는다|Don't answer|出ない")], 11, (given) => {
            if (given === 0) { left -= 1; if (mute) { left = 0; drained = true; } else saved.push(player); }
            ring(index + 1);
          }, { right: mute ? 1 : 0 });
      };
      ring(0);
    },

    // ===== 호러 =====
    // 헤드리스: 두고 온 마지막 손님. 빈자리에 누가 탈지 내가 정한다. 내가 타면 마부 곁에서 내린다.
    carriage(r) {
      const two = shuffle(r.bots.filter((player) => player !== r.boss)).slice(0, 2);
      r.order("마차에 누구를 태울지 고르세요. 내가 타면 마부 가까이에서 내립니다.|Choose who rides the coach. If you ride, you get off near the coachman.|馬車に誰を乗せるか選んでください。自分が乗ると御者の近くで降ります。");
      r.ask(words("“자리가 하나 비어 있소. 누가 타겠소?”|“There is one empty seat. Who will ride?”|「席が一つ空いている。誰が乗る？」"), [words("내가 탄다|I will|自分が乗る"), ...two.map(name)], 18, (given) => {
        const rider = given ? two[given - 1] : given === 0 ? r.hero : two[0];
        if (rider === r.hero) {
          r.send(r.hero, around(r.boss.position, 120, 290), 20); r.record();
          r.mark(r.hero.position);
          return r.win("마차에서 내렸습니다. 300m 안에 마부가 있습니다.|You got off the coach. The coachman is within 300 m.|馬車を降りました。300m以内に御者がいます。", ["shield", 30]);
        }
        rider.hiddenUntil = r.now + 40 * S; r.send(rider, around(rider.position, 1_500, 2_500), 45);
        r.harm("novote", [rider.id]);
        r.lose(words("{0}님이 마차에 올랐습니다. 창밖으로 손을 흔들다가, 사라졌습니다.|{0} got on, waved from the window, and was gone.|{0}さんが乗りました。窓から手を振って、消えました。", name(rider)), "hunt");
      }, { right: 0 });
    },
    // 글룸: 다시는 꺼지지 않는 불. 켜진 건물에서 불씨를 들고 꺼진 건물까지 달린다.
    embers(r) {
      const places = near(Object.values(r.game.facilities).map((spot) => ({ position: { x: spot.x, y: spot.y }, name: spot.name })), r.hero.position), from = around(r.hero.position, 350, 700), to = places.map((one) => one.position).sort((a, b) => far(a, from) - far(b, from))[0], lost = () => r.lose("불씨가 손안에서 꺼졌습니다. 배 속에서, 마을의 불이 모두 타고 있습니다.|The ember died in your hands. All the town's fire burns in his belly.|火種が手の中で消えました。町の火は、すべて腹の中で燃えています。", ["close", 45], ["dark", 30]);
      r.harm("close", 60);
      r.order("남은 불씨를 가지러 가세요. 표시된 곳에 있습니다.|Go and get the last ember. It is at the marked spot.|残った火種を取りに行ってください。印の場所にあります。");
      r.reach(from, 150, r.pace(far(r.hero.position, from), 14), () => {
        r.order("불씨가 꺼지기 전에 표시된 건물까지 옮기세요.|Carry the ember to the marked building before it dies.|火種が消える前に、印の建物まで運んでください。");
        r.reach(to, 180, r.pace(far(r.hero.position, to), 12), () => { r.game.buildingsOffUntil = 0; r.win("건물에 다시 불이 켜졌습니다. 그을린 발자국이 두 갈래로 나 있습니다.|The buildings are lit again. Two trails of sooty footprints lead away.|建物に火が戻りました。すすけた足跡が二つ、続いています。", "two"); }, lost);
      }, lost);
    },
    // 워치맨: 아무도 나가지 않는 집. 네 방을 정해진 차례로 도는 등불의 뒤를 밟는다.
    patrol(r) {
      const corner = worldRegion(r.hero.position), x = Math.min(corner.x, 10) * 500, y = Math.min(corner.y, 10) * 500, rooms = [0, 1, 2, 3].map((index) => ({ x: x + (index % 2) * 500, y: y + (index > 1) * 500, w: 500, h: 500 })), count = 3 + r.power, order = [];
      while (order.length < count) { const next = pick([0, 1, 2, 3].filter((one) => one !== order.at(-1))); order.push(next); }
      const names = [words("왼쪽 위|top left|左上"), words("오른쪽 위|top right|右上"), words("왼쪽 아래|bottom left|左下"), words("오른쪽 아래|bottom right|右下")], whole = { x, y, w: 1_000, h: 1_000 };
      r.order("등불이 네 칸을 차례로 비춥니다. 네 칸을 벗어나지 말고, 비추는 칸만 비켜 다니세요.|The lantern checks four squares in turn. Stay inside the four, but out of the one it lights.|灯りが4つのマスを順に照らします。4マスの外へ出ず、照らすマスだけを避けてください。");
      r.note(order.map((_, index) => `{${index}}`).join(" → "), ...order.map((index) => names[index]));
      const visit = (index) => {
        if (index >= count) return r.win("“…이상 없음.” 야경꾼이 문고리를 한 번 만지고 돌아섭니다.|“...All clear.” The watchman touches the doorknob once and turns away.|「…異常なし」夜番が、ドアノブに一度だけ触れて背を向けます。", "quick", ["clean", 20]);
        r.show({ zones: [rooms[order[index]]] }); r.turn();
        r.aim = () => { const safe = rooms[order[index + 1] === undefined ? [0, 1, 2, 3].find((one) => one !== order[index]) : [0, 1, 2, 3].find((one) => one !== order[index] && one !== order[index + 1])]; return inZone(r.hero.position, safe) ? null : { x: safe.x + 250, y: safe.y + 250 }; };
        r.meter(index + 1, count);
        r.after(index ? 11 : 15, () => inZone(r.hero.position, rooms[order[index]]) || !inZone(r.hero.position, whole) ? r.lose("“밖은 위험하다고 했지.” 등불이 내 얼굴을 비춥니다.|“I told you it isn't safe out there.” The lantern lights up your face.|「外は危ないと言っただろう」灯りが顔を照らします。", "seen", ["blood", 15], ["slow", 20]) : visit(index + 1));
      };
      visit(0);
    },
    // 포그: 눈을 감아도 사라지지 않는 사람. 눈을 깜빡일 때마다 한 걸음씩 온다. 언제 깜빡일지 고른다.
    blink(r) {
      const turns = 5 + r.power;
      let eyes = 3, steps = 4;
      r.order("눈을 깜빡이면 한 걸음 다가옵니다. 눈물이 다 마르면 두 걸음 다가옵니다.|Each blink brings it one step closer. If your eyes dry out, it takes two.|まばたきするたびに一歩近づきます。目が乾ききると二歩近づきます。");
      const over = () => steps <= 0 ? r.lose("눈을 떴을 때, 그 얼굴이 코앞에 있었습니다.|When you opened your eyes, the face was right in front of you.|目を開けたとき、その顔は目の前にありました。", "hunt", ["dark", 25 + r.power * 5])
        : r.win("끝까지 눈을 떼지 않았습니다. “…보고 있었구나. 계속.”|You never looked away. “...You were watching. The whole time.”|最後まで目をそらしませんでした。「…見ていてくれたんだ。ずっと」", ["shield", 40], "ready");
      const go = (left) => {
        if (!left || steps <= 0) return over();
        const wind = left < turns && Math.random() < 0.3, dry = wind ? 2 : 1;
        r.meter(steps, 4);
        r.ask(words(wind ? "바람이 붑니다. 눈을 뜨고 있으면 눈물이 두 배로 마릅니다. 남은 눈물 {0} · 남은 거리 {1}걸음|The wind blows. Keeping your eyes open dries them twice as fast. Tears {0} · Distance {1} steps|風が吹きます。目を開けていると倍の速さで乾きます。涙 {0} · 距離 {1}歩" : "안개 속에 누가 서 있습니다. 남은 눈물 {0} · 남은 거리 {1}걸음|Someone stands in the fog. Tears {0} · Distance {1} steps|霧の中に誰かが立っています。涙 {0} · 距離 {1}歩", eyes, steps),
          [words("눈을 뜨고 버틴다|Keep your eyes open|目を開けたまま耐える"), words("눈을 깜빡인다|Blink|まばたきする")], 9, (given) => {
            if (given === 1) { eyes = 3; steps -= 1; } else { eyes -= dry; if (eyes <= 0) { eyes = 3; steps -= 2; } }
            go(left - 1);
          }, { right: eyes > dry ? 0 : 1 });
      };
      go(turns);
    },
    // 피에로: 빈자리 하나 없는 객석. 웃을 때는 말 그대로, 울 때는 거꾸로 해야 한다.
    reverse(r) {
      const count = 4 + r.power;
      let miss = 0;
      r.order("광대가 웃으면 시키는 대로, 울면 시키는 것과 반대로 하세요.|If the clown smiles, do as told. If the clown cries, do the opposite.|道化が笑っていたら言われたとおりに、泣いていたら反対にしてください。");
      rounds(count, (index, next) => {
        const left = Math.random() < 0.5, sad = Math.random() < 0.5, right = Number(left === sad);
        r.meter(index + 1, count);
        r.ask(words(sad ? left ? "(울면서) “왼쪽!”|(crying) “Left!”|（泣きながら）「左！」" : "(울면서) “오른쪽!”|(crying) “Right!”|（泣きながら）「右！」" : left ? "(웃으면서) “왼쪽!”|(smiling) “Left!”|（笑いながら）「左！」" : "(웃으면서) “오른쪽!”|(smiling) “Right!”|（笑いながら）「右！」"), [words("왼쪽|Left|左"), words("오른쪽|Right|右")], 7 - r.power, (given) => { if (given !== right) miss += 1; next(given === right); }, { right, scene: { kind: "face", sad } });
      }, () => miss <= 1 ? r.win("객석에서 단 한 사람, 내가 박수를 쳤습니다. 광대가 처음으로 고개를 숙입니다.|In the whole audience, only you clapped. For the first time, the clown bows.|客席でただ一人、自分だけが拍手しました。道化が初めて頭を下げます。", "coin", ["shield", 25])
        : r.lose("“재미없어? 그럼 더 세게!” 무대가 통째로 뒤집혔습니다.|“Not funny? Then harder!” The whole stage flips over.|「つまらない？じゃあもっと！」舞台ごとひっくり返りました。", "scatter", ["mask", 25 + r.power * 5]));
    },
    // 블랭크: 아무도 부르지 않는 사람을 데려간다. 부를 수 있는 이름의 수가 정해져 있다.
    callnames(r) {
      const people = shuffle(r.people.filter((player) => player !== r.hero && player.alive)).slice(0, 5), count = Math.max(1, Math.min(people.length - 1, 4 - r.power));
      if (people.length < 3) return false;
      r.order("이름을 불러 준 사람만 남습니다. 부르지 않은 사람은 이름과 다음 표를 빼앗깁니다.|Only those you call will stay. The others lose their names and their next vote.|名前を呼んだ人だけが残ります。呼ばれなかった人は名前と次の票を奪われます。");
      r.ask(words("부를 이름을 {0}개 고르세요. 보스일 것 같은 사람은 부르지 않아도 됩니다.|Call {0} names. You don't have to call the one you think is the boss.|呼ぶ名前を{0}つ選んでください。ボスだと思う人は呼ばなくてもかまいません。", count), people.map(name), 22 - r.power * 2, (given) => {
        const called = given === null ? [] : [].concat(given), lost = people.filter((_, index) => !called.includes(index));
        r.game.guises = { ids: lost.map((player) => player.id), until: r.now + 90 * S };
        r.harm("novote", lost.map((player) => player.id));
        r.settleWith(given ? "부른 사람들이 뒤를 돌아봅니다. 부르지 않은 이름은 하얗게 지워졌습니다.|The ones you called turn around. The names you didn't call fade to white.|呼んだ人たちが振り返ります。呼ばなかった名前は、白く消えました。" : "아무 이름도 부르지 못했습니다. 모두가 하얗게 지워졌습니다.|You called no one. Every name faded to white.|誰の名前も呼べませんでした。全員の名前が、白く消えました。",
          words("90초 동안 이름이 지워지고 다음 표를 잃은 사람: {0}명|People without a name for 90 seconds and without their next vote: {0}|90秒間名前が消え、次の票を失った人：{0}人", lost.length), given ? null : r.harm("hunt"));
      }, { many: count, right: ((best) => count > 1 ? best : best[0])(people.map((player, index) => [player === r.boss, index]).filter(([bad]) => !bad).slice(0, count).map(([, index]) => index)) });
    },
    // 오버타임: 여섯 시가 오지 않는 하루. 근무표를 읽고 가장 오래 일한 사람을 집에 보낸다.
    timecards(r) {
      const people = shuffle(r.people.filter((player) => player.alive)).slice(0, 2 + Math.min(2, r.power)), worked = shuffle(Array.from({ length: 12 }, (_, index) => 420 + index * (r.power > 1 ? 35 : 60))).slice(0, people.length), longest = worked.indexOf(Math.max(...worked));
      const clock = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      r.order("근무표를 보고 가장 오래 일한 사람을 찾으세요. 밤 12시를 넘긴 사람도 있습니다.|Read the time cards and find who worked the longest. Some worked past midnight.|タイムカードを見て、いちばん長く働いた人を探してください。夜中の12時を過ぎた人もいます。");
      r.ask(words("누구를 먼저 집에 보내야 할까요?|Who should go home first?|先に家へ帰すべき人は誰でしょう？"), people.map((player, index) => { const from = randomInt(13, 30) * 30; return words("{0} · {1} → {2}", name(player), clock(from), clock(from + worked[index])); }), 26 - r.power * 2, (given) => given === longest
        ? r.win("퇴근 도장이 찍혔습니다. “…그럼. 저도. 가도 돼요?”|The card was stamped. “...Then. May I. Go home too?”|退勤の判が押されました。「…じゃあ。私も。帰って、いいですか」", ["shorter", 40], "coin")
        : r.lose("“아직. 안. 끝났어요.” 시곗바늘이 거꾸로 돕니다.|“It's. Not. Over.” The hands of the clock turn back.|「まだ。終わって。いません」時計の針が逆に回ります。", ["longer", 40 + r.power * 15], ["close", 30]), { right: longest });
    },

    // ===== 핑크핑크 =====
    // 퍼프: 다시는 놓지 않는 포옹. 안긴 친구 곁으로 가서 손을 잡아 준다.
    holdhand(r) {
      const friend = near(r.bots.filter((player) => player !== r.boss), r.hero.position).find((player) => far(player.position, r.hero.position) > 250) || near(r.bots.filter((player) => player !== r.boss), r.hero.position)[0];
      if (!friend) return false;
      if (far(friend.position, r.hero.position) > 1_500 || far(friend.position, r.hero.position) < 400) r.send(friend, around(r.hero.position, 600, 1_000), 60);
      const spot = { ...friend.position }, keep = () => { friend.position = { ...spot }; friend.transit = null; };
      r.show({ names: [friend.nickname] });
      r.order("퍼프가 친구를 꼭 안고 놓아주지 않습니다. 곁으로 가서 손을 잡아 주세요.|Puff is hugging your friend and won't let go. Go to them and hold their hand.|パフが友だちを抱きしめて離しません。そばへ行って手をつないでください。");
      r.reach(spot, 220, r.pace(far(r.hero.position, spot), 14), () => r.win(words("{0}님의 손을 잡았습니다. 폭신한 팔이 스르르 풀립니다.|You took {0}'s hand. The fluffy arms slowly let go.|{0}さんの手を握りました。ふわふわの腕が、するりとほどけます。", name(friend)), "two"),
        () => { r.send(friend, around(r.boss.position, 60, 240), 20); r.harm("novote", [friend.id]); r.lose(words("“얘는 안 가. 얘는, 안 간대.” {0}님이 품에 안긴 채 끌려갔습니다.|“This one isn't leaving.” {0} was carried off in its arms.|「この子は行かない。行かないって」{0}さんは抱かれたまま連れて行かれました。", name(friend)), "hunt"); });
      const walk = r.watch;
      r.watch = (passed) => { keep(); walk(passed); };
    },
    // 슬리피: 아침이 오지 않는 꿈. 꿈에서는 하나가 이상하다. 사실이 아닌 말을 찾으면 깬다.
    dream(r) {
      const talk = facts(r).slice(0, 3), odd = randomInt(0, talk.length);
      r.order("여기는 꿈속입니다. 사실이 아닌 말을 찾아야 깨어납니다.|You are dreaming. Find the one thing that isn't true to wake up.|ここは夢の中です。本当ではない言葉を見つけると目が覚めます。");
      r.ask(words("“쉬이… 이 가운데 하나는 꿈이야. 어느 걸까?”|“Shh... One of these is a dream. Which one?”|「しーっ…この中の一つは夢だよ。どれかな？」"), talk.map((pair, index) => pair[Number(index === odd)]), 26 - r.power * 2, (given) => given === odd
        ? r.win("눈이 번쩍 떠졌습니다. 아직 자는 척하는 사람이 둘 있습니다.|Your eyes snap open. Two people are still pretending to sleep.|ぱっと目が覚めました。まだ寝たふりをしている人が二人います。", "two")
        : r.lose("“그래, 그래. 더 자자.” 꿈속에서는 모두가 똑같은 얼굴입니다.|“There, there. Sleep some more.” In the dream everyone has the same face.|「よしよし。もっと寝よう」夢の中では、みんな同じ顔です。", ["mask", 40], ["dark", 25]), { right: odd });
    },
    // 폭스: 거짓말이 하나도 없는 사랑. 조금 뒤에 똑같은 것을 다시 묻는다. 처음 한 말을 기억해야 한다.
    thrice(r) {
      const people = shuffle(r.bots).slice(0, 3), spots = otherPlaces([], 3), snack = [words("딸기 우유|strawberry milk|いちごミルク"), words("붕어빵|a fish-shaped bun|たい焼き"), words("젤리|jelly|ゼリー")];
      const asks = [[people.length > 1 ? "“아까 누구랑 있었어?”|“Who were you with before?”|「さっき、誰といた？」" : null, "“…그래서, 같이 있던 사람이 누구라고?”|“...So who did you say was with you?”|「…それで、いっしょにいたのは誰だって？」", people.map(name)], ["“어디에 갔었어?”|“Where did you go?”|「どこへ行ってたの？」", "“한 번만 더. 어디였더라?”|“One more time. Where was it?”|「もう一回だけ。どこだっけ？」", spots.map(place)], ["“뭐 먹었어?”|“What did you eat?”|「何を食べた？」", "“입에서 무슨 냄새가 나는데. 뭐 먹었다고?”|“I smell something. What did you eat?”|「何かにおうよ。何を食べたって？」", snack]].filter(([first]) => first).slice(0, 1 + Math.min(2, r.power)), said = [];
      r.order("아무렇게나 대답해도 됩니다. 대신 내가 한 말을 잊지 마세요. 다시 묻습니다.|Say anything you like. Just don't forget what you said. She will ask again.|何と答えてもかまいません。ただ、自分の言葉を忘れないでください。もう一度聞かれます。");
      rounds(asks.length, (index, next) => r.ask(words(asks[index][0]), asks[index][2], 12, (given) => { said.push(given ?? 0); r.note(null); next(true); }), () => {
        r.note("여우가 수첩에 무언가를 적으며 콧노래를 부릅니다.|The fox hums as she writes something down.|きつねが鼻歌まじりに何かを書いています。"); r.turn();
        r.after(6 + r.power * 2, () => { r.note(null); rounds(asks.length, (index, next) => {
          const order = shuffle(asks[index][2].map((_, at) => at));
          r.ask(words(asks[index][1]), order.map((at) => asks[index][2][at]), 13 - r.power, (given) => next(given !== null && order[given] === said[index]), { right: order.indexOf(said[index]) });
        }, (right) => right === asks.length ? r.win("“…똑같네. 세 번 다.” 여우가 처음으로 마음 놓고 웃습니다.|“...The same. Every time.” For the first time, the fox smiles without worry.|「…同じだね。何回聞いても」きつねが初めて、安心して笑いました。", "quick", ["clean", 15])
          : r.lose("“아까랑 달라. 왜 달라?” 여우의 꼬리가 천천히 부풉니다.|“That's different from before. Why?” The fox's tail slowly bristles.|「さっきと違う。どうして？」きつねのしっぽが、ゆっくりふくらみます。", ["blood", 20], ["doubt", 60])); });
      });
    },
    // 팁토: 누가 나를 찾아 주는 것. 가까워질수록 따뜻해진다는 말만 듣고 숨은 자리를 찾는다.
    hotcold(r) {
      const spot = around(r.hero.position, 600, 900 + r.power * 100), lasts = 62 - r.power * 4, until = r.now + lasts * S;
      const heat = (meters) => meters < 250 ? "뜨거워! 바로 옆이야!|Hot! Right here!|あつい！すぐそば！" : meters < 500 ? "따뜻해, 따뜻해.|Warm, warm.|あったかい、あったかい。" : meters < 800 ? "미지근해.|Lukewarm.|ぬるいなあ。" : "차가워. 아무도 안 오네.|Cold. Nobody's coming.|つめたい。誰も来ないね。";
      let before = far(r.hero.position, spot);
      r.order("숨은 자리를 찾아가세요. 가까워질수록 따뜻하다고 말해 줍니다.|Find the hiding place. It gets warmer as you get closer.|隠れている場所を探してください。近づくほどあたたかいと教えてくれます。");
      r.aim = () => spot; r.turn();
      r.watch = () => {
        const meters = far(r.hero.position, spot);
        r.note(meters < before - 20 ? "{0} (가까워지는 중)|{0} (getting closer)|{0}（近づいている）" : meters > before + 20 ? "{0} (멀어지는 중)|{0} (getting farther)|{0}（遠ざかっている）" : "{0}", words(heat(meters)));
        before = meters; r.meter((until - r.now) / S, lasts, "time");
        if (meters <= 130) r.win("“찾았다!” “…들켰다. 들켰다! 나, 들켰어!”|“Found you!” “...You found me. You found me! You really did!”|「みーつけた！」「…見つかった。見つかった！わたし、見つかったよ！」", "coin", "ready");
        else if (r.now >= until) r.lose("“역시, 안 오는구나.” 발소리가 내 뒤로 옮겨 왔습니다.|“I knew it. Nobody came.” The footsteps move behind you.|「やっぱり、来ないんだ」足音が、背後へ回りました。", "hunt", ["hush", 25 + r.power * 5]);
      };
    },
    // 팝: 나를 보고 놀라는 얼굴. 숫자가 사라진 뒤에도 속으로 세어, 딱 그때 놀라 준다.
    countdown(r) {
      const count = 2 + r.power, slack = [0, 900, 750, 600][r.power];
      r.order("숫자는 도중에 사라집니다. 속으로 계속 세다가 0이 되는 순간에 누르세요.|The numbers will vanish. Keep counting in your head and press exactly at zero.|数字は途中で消えます。心の中で数え続けて、0になる瞬間に押してください。");
      rounds(2, (index, next) => r.ask(words("“{0}부터 셀게! 0에서 나만 봐!”|“Counting from {0}! Look at me at zero!”|「{0}から数えるよ！0でわたしを見て！」", count + index), [words("와! 놀랐어!|Wow! You got me!|わあ！びっくりした！")], count + index + 9, (given) => next(given !== null && Math.abs(given) <= slack), { right: 0, value: true, scene: { kind: "drop", from: count + index, hide: Math.max(1, count + index - 2) } }),
        (right) => right === 2 ? r.win("“봤지? 지금, 진짜로 놀랐지?” 색종이가 천천히 내려앉습니다.|“You saw that? You were really surprised?” Confetti drifts down.|「見た？今、本当に驚いた？」紙ふぶきが、ゆっくり舞い降ります。", "coin", ["shield", 25])
          : right ? r.win("“한 번은 봐 줬으니까, 봐줄게.”|“You looked at me once, so I'll let it go.”|「一回は見てくれたから、許してあげる」", ["shield", 15])
            : r.lose("“…아무도 안 봤어.” 펑 소리와 함께 온 동네가 나를 돌아봅니다.|“...Nobody looked.” With a pop, the whole town turns to you.|「…誰も見てなかった」ポンという音とともに、町中が自分を振り返ります。", "seen", "scatter"));
    },
    // 코튼: 답장 하나. 채팅에서 실제로 오간 말을 쓴 사람에게 답장한다.
    replyto(r) {
      const talk = chatOf(r.room, r.people.filter((player) => player !== r.hero && player.alive)), letter = talk.length ? pick(talk.slice(-12)) : null;
      const writer = letter ? letter.player : pick(r.bots), text = letter ? letter.text : voiceLine(r.room, writer, "idle") || "오늘은 누가 먼저 말을 걸어 줄까.|I wonder who will talk to me first today.|今日は誰が先に話しかけてくれるかな。", rest = shuffle(r.people.filter((player) => player !== r.hero && player !== writer && player.alive)).slice(0, 2 + Math.min(1, r.power - 1));
      if (!writer || rest.length < 2) return false;
      const [options, right] = mixed(writer, rest);
      r.order("이름이 지워진 편지가 왔습니다. 이 말을 한 사람을 찾아 답장하세요. 채팅을 봐도 됩니다.|A letter came with the name rubbed out. Find who said this and write back. You may check the chat.|名前の消えた手紙が届きました。この言葉を言った人を見つけて返事をしてください。チャットを見てもかまいません。");
      r.ask(words("“{0}” 누구에게 답장할까요?|“{0}” Who do you reply to?|「{0}」誰に返事をしますか？", words(text)), options.map(name), 26 - r.power * 2, (given) => given === right
        ? r.win("답장이 도착했습니다. 인형이 그 편지를 몇 번이고 다시 접었다 폅니다.|Your reply arrived. The doll folds and unfolds the letter again and again.|返事が届きました。人形がその手紙を、何度も折っては開きます。", ["shield", 40], "ready")
        : r.lose("“그거, 나한테 쓴 거 아니잖아.” 실이 모두의 입을 꿰맵니다.|“That wasn't written to me.” Thread sews every mouth shut.|「それ、わたし宛てじゃないよね」糸がみんなの口を縫い閉じます。", ["mute", 30 + r.power * 10], ["doubt", 40]), { right });
    },
    // 라스트콜: 끝나는 날은 내가 정한다. 셋 다 닫히지만, 무엇을 오래 닫을지는 내가 고른다.
    lastorder(r) {
      const long = 30 + r.power * 15, kinds = [["hush", words("위치 기록|Location records|位置記録")], ["close", words("건물|Buildings|建物")], ["drain", words("내 직업 능력|Your job ability|自分の職業能力")]];
      r.order("셋 다 문을 닫습니다. 먼저 고른 것이 가장 오래 닫힙니다. 가장 덜 아쉬운 것부터 고르세요.|All three will close. The first you pick stays closed longest. Start with what you need least.|3つとも閉まります。先に選んだものほど長く閉まります。いちばん困らないものから選んでください。");
      r.ask(words("“어느 불부터 끌까요?” {0}초, {1}초, {2}초 동안 닫힙니다.|“Which light goes out first?” Closed for {0}, {1} and {2} seconds.|「どの明かりから消しましょう？」{0}秒、{1}秒、{2}秒閉まります。", long, Math.round(long * 0.6), Math.round(long * 0.3)), kinds.map(([, label]) => label), 20, (given) => {
        const order = given || shuffle([0, 1, 2]), lasts = [long, Math.round(long * 0.6), Math.round(long * 0.3)].map((seconds) => given ? seconds : Math.round(seconds * 1.5));
        r.settleWith(given ? "놀이기구의 불이 내가 정한 차례로 꺼집니다. “…고마워요. 먼저 정해 줘서.”|The rides go dark in the order you chose. “...Thank you. For deciding first.”|乗り物の明かりが、自分の決めた順に消えます。「…ありがとう。先に決めてくれて」" : "아무도 정하지 않아서, 불이 한꺼번에 꺼졌습니다.|Nobody decided, so every light went out at once.|誰も決めなかったので、明かりが一度に消えました。", ...order.map((index, at) => r.harm(kinds[index][0], lasts[at])));
      }, { many: 3, right: [2, 1, 0] });
    },

    // ===== 사이버펑크 =====
    // 잼: 아무도 떠나지 못하는 길. 구급차가 지나갈 길을 비켜 준다. 끝까지 길에 남는 것은 보스뿐이다.
    giveway(r) {
      const down = Math.random() < 0.5, cell = worldRegion(r.hero.position), road = down ? { x: cell.x * 500, y: 0, w: 500, h: WORLD_SIZE } : { x: 0, y: cell.y * 500, w: WORLD_SIZE, h: 500 };
      const aside = (point) => { const side = (down ? point.x : point.y) - (down ? road.x : road.y) < 250 ? -1 : 1, start = down ? road.x : road.y, to = start + (side < 0 ? -randomInt(40, 260) : 500 + randomInt(40, 260)), fixed = to < 0 ? start + 500 + randomInt(40, 260) : to > WORLD_SIZE ? start - randomInt(40, 260) : to; return down ? { x: fixed, y: point.y } : { x: point.x, y: fixed }; };
      const goal = aside(r.hero.position);
      r.kept = { spots: [], zones: [road] }; r.show({ zones: [road] });
      r.order("구급차가 지나갑니다. 표시된 길에서 비켜 주세요.|An ambulance is coming. Get off the marked road.|救急車が通ります。印の道から退いてください。");
      r.aim = () => goal; r.turn();
      r.after(20, () => {
        for (const player of r.bots) if (player !== r.boss && inZone(player.position, road)) r.send(player, aside(player.position));
        if (!inZone(r.boss.position, road)) r.send(r.boss, down ? { x: road.x + 250, y: r.boss.position.y } : { x: r.boss.position.x, y: road.y + 250 });
        r.record();
        if (inZone(r.hero.position, road)) return r.lose("구급차가 멈춰 섰습니다. “…너도, 안 비켜 주는구나.”|The ambulance had to stop. “...So you won't move either.”|救急車が止まりました。「…きみも、退いてくれないんだ」", "coin", "hunt");
        r.win("구급차가 지나갔습니다. 아직 길 안에 서 있는 사람이 보스입니다.|The ambulance got through. Whoever still stands on the road is the boss.|救急車が通り抜けました。まだ道の中に立っている人がボスです。", ["shield", 20]);
      });
    },
    // 블랙아웃: 도시의 빛 전부. 그날 하나가 모자랐다. 전기를 줄 곳은 하나뿐이고, 보스는 그 불빛으로 온다.
    onelight(r) {
      const places = near(Object.values(r.game.facilities).map((spot) => ({ position: { x: spot.x, y: spot.y }, name: spot.name })), r.hero.position).slice(0, 3);
      r.harm("dark", 50);
      r.order("전기가 한 곳에 줄 만큼만 남았습니다. 불을 켤 곳을 고르세요.|There is power left for only one place. Choose where to turn on the light.|電気は一か所分しか残っていません。明かりをつける場所を選んでください。");
      r.ask(words("“그날도, 하나가 모자랐어. 어디를 켤래?”|“That night too, we were one short. Which one do you light?”|「あの日も、一つ足りなかった。どこをつける？」"), places.map((one) => word(one.name)), 16, (given) => {
        if (given === null) return r.lose("아무 데도 켜지 않았습니다. 도시가 끝까지 어두워집니다.|You lit nothing. The city goes completely dark.|どこもつけませんでした。街が真っ暗になります。", ["dark", 60], "hunt");
        const lit = places[given].position, cell = { ...worldRegion(lit), hides: false, art: true };
        r.game.watchedCells.push(cell);
        r.mark(lit); r.show({ spots: [lit] });
        r.order("불을 켠 칸이 환하게 보입니다. 곧 그 칸에 새로 나타나는 사람을 보세요.|The lit square is now clearly visible. Watch who appears there next.|明かりのついたマスがはっきり見えます。次にそこへ現れる人を見てください。"); r.turn();
        for (const player of r.bots) if (player !== r.boss && pointInRegion(player.position, cell)) r.send(player, around(player.position, 900, 1_500));
        r.after(7, () => {
          const spot = { x: Math.max(cell.x * 500 + 30, Math.min(cell.x * 500 + 470, lit.x + randomInt(-80, 81))), y: Math.max(cell.y * 500 + 30, Math.min(cell.y * 500 + 470, lit.y + randomInt(-80, 81))) };
          r.send(r.boss, spot); r.recordOne(r.boss);
          r.after(6, () => {
            const people = shuffle([r.boss, ...shuffle(r.bots.filter((player) => player !== r.boss)).slice(0, 3)]);
            r.ask(words("불빛 아래로 걸어 들어온 사람은 누구였나요?|Who walked into the light?|明かりの下へ歩いてきたのは誰でしたか？"), people.map(name), 12, (seen) => {
              r.game.watchedCells = r.game.watchedCells.filter((one) => one !== cell);
              if (people[seen] === r.boss) return r.win("“…켜졌어?” 불빛 아래로 걸어 들어온 그 사람이 보스입니다.|“...Is it on?” The one who walked into the light is the boss.|「…ついた？」明かりの下へ歩いてきたその人がボスです。", ["shield", 20], "coin");
              r.lose("불이 다시 꺼졌습니다. 그 사람은 어둠 속으로 돌아갔습니다.|The light went out again. Whoever it was went back into the dark.|明かりがまた消えました。その人は闇の中へ戻っていきました。", ["dark", 40], "hunt");
            }, { right: people.indexOf(r.boss) });
          });
        });
      }, { right: 0 });
    },
    // K-9: “잘했어.” 그 한마디. 누구를 지켜보게 할지 명령하고, 돌아볼 때마다 칭찬해 준다.
    command(r) {
      const people = shuffle(r.bots.filter((player) => player !== r.boss)).slice(0, 3);
      if (!people.length) return false;
      let target = null;
      const praise = words("“잘했어.”|“Good job.”|「よくやった」"), cold = [words("“더 찾아.”|“Keep looking.”|「もっと探せ」"), words("“돌아가.”|“Go away.”|「帰れ」"), words("“조용히 해.”|“Be quiet.”|「静かにしろ」")];
      const turnBack = () => r.lose("“…명령을, 따를 수 없습니다.” 드론이 나를 비추기 시작했습니다.|“...I cannot follow that order.” The drone turns its light on you.|「…その命令には、従えません」ドローンが自分を照らし始めました。", "seen", ["doubt", 60], ["blood", 10]);
      const look = (left) => {
        r.recordOne(target);
        if (!left) return r.win(words("드론이 꼬리를 흔들 듯 불빛을 깜빡입니다. 모두가 {0}님만 보고 있습니다.|The drone blinks its light like a wagging tail. Everyone is watching {0}.|ドローンがしっぽを振るように光ります。みんな{0}さんばかり見ています。", name(target)), ["doubt", 90, target], "quick");
        const [options, right] = mixed(praise, shuffle(cold).slice(0, 2));
        r.ask(words("드론이 나를 돌아봅니다. 무언가 말해 주기를 기다리는 것 같습니다.|The drone looks back at you. It seems to be waiting for you to say something.|ドローンがこちらを振り返ります。何か言ってほしそうです。"), options, 12 - r.power, (given) => given === right ? r.after(7, () => look(left - 1)) : turnBack(), { right });
      };
      r.order("드론이 명령을 기다립니다. 모두가 지켜보게 만들 사람을 고르세요.|The drone awaits an order. Choose who everyone should watch.|ドローンが命令を待っています。みんなに見張らせる人を選んでください。");
      r.ask(words("“지켜볼 사람을, 말씀해 주십시오.”|“Please tell me who to watch.”|「見張る相手を、お申しつけください」"), people.map(name), 16, (given) => { if (given === null) return turnBack(); target = people[given]; r.order("드론이 돌아볼 때마다, 이 드론이 듣고 싶어 하는 말을 해 주세요.|Each time the drone looks back, say what it longs to hear.|ドローンが振り返るたびに、いちばん聞きたがっている言葉をかけてください。"); r.after(5, () => look(r.power)); }, { right: 0 });
    },
    // 고스트: 지워지기 30초 전. 조금 전의 내가 나를 뒤쫓는다. 지나온 길로 되돌아가면 잡힌다.
    echo(r) {
      const delay = 18 - r.power * 3, lasts = 46, path = [], until = r.now + lasts * S;
      let ghost = null;
      r.order("{0}초 전의 내가 내가 걸은 길을 그대로 따라옵니다. 계속 움직이고, 왔던 길로 돌아가지 마세요.|You from {0} seconds ago is walking your path. Keep moving and don't turn back.|{0}秒前の自分が、歩いた道をそのまま追ってきます。動き続けて、来た道へ戻らないでください。", delay);
      let goal = around(r.hero.position, 1_200, 2_000);
      r.aim = () => { if (far(r.hero.position, goal) < 150) goal = around(r.hero.position, 1_200, 2_000); return goal; };
      r.turn();
      r.watch = () => {
        path.push({ ...r.hero.position });
        r.meter((until - r.now) / S, lasts, "time");
        if (path.length > delay) { ghost = path[path.length - 1 - delay]; r.show({ spots: [ghost] }); }
        if (ghost && path.length > delay + 4 && far(ghost, r.hero.position) < 110) { const back = path[0]; r.show({ spots: [] }); r.send(r.hero, back); return r.lose("잔상이 내 손목을 잡았습니다. 눈을 떠 보니, 처음 그 자리입니다.|The afterimage caught your wrist. You are back where you began.|残像が手首をつかみました。気がつくと、最初の場所でした。", "coin", "hunt", ["hush", 20]); }
        if (r.now >= until) { r.show({ spots: [] }); r.win("“…손, 잡았다.” 잔상이 내 그림자를 한 번 쥐었다가, 놓아주었습니다.|“...Got your hand.” The afterimage held your shadow once, then let go.|「…手、つかんだ」残像が自分の影を一度だけ握って、離しました。", "ready", ["shield", 25]); }
      };
    },
    // 버스트: 살아 있다는 느낌은 마지막 1초에만 온다. 터지기 직전까지 쥐고 있다가 놓는다.
    chicken(r) {
      const least = 6 + r.power * 2, boom = least + 2 + Math.random() * 7;
      r.order("폭탄을 함께 쥐었습니다. {0}초는 버티되, 터지기 전에 놓으세요. 심장 소리가 빨라지면 곧 터집니다.|You both hold the bomb. Hold at least {0} seconds, but let go before it blows. A faster heartbeat means it's close.|二人で爆弾を握りました。{0}秒は耐えて、爆発する前に離してください。鼓動が速くなったら、もうすぐです。", least);
      r.ask(words("“0이 될 때까지, 같이 있어 줘.”|“Stay with me until zero.”|「0になるまで、いっしょにいて」"), [words("놓는다|Let go|離す")], Math.ceil(boom) + 2, (given) => {
        const held = given === null ? Infinity : given;
        if (held >= boom) return r.lose("쾅! 마지막 1초에, 버스트는 웃고 있었습니다.|Boom! In the last second, Burst was smiling.|ドン！最後の1秒、バーストは笑っていました。", "scatter", "coin", ["hush", 25]);
        if (held < least) return r.lose("“벌써? …아직, 안 뛰는데.” 너무 일찍 놓았습니다.|“Already? ...My heart isn't even racing yet.” You let go too early.|「もう？…まだ、どきどきしてないのに」早く離しすぎました。", ["drain", 45]);
        r.win("“…안 터졌네. 그런데 왜, 아직 뛰어?” 버스트가 제 가슴에 손을 얹습니다.|“...It didn't blow. So why is it still pounding?” Burst puts a hand on his chest.|「…爆発しなかった。なのにどうして、まだ鳴ってる？」バーストが自分の胸に手を当てます。", "coin", held > boom - 2 ? "ready" : ["shield", 20]);
      }, { right: (least + boom) / 2, value: true, scene: { kind: "hold", least, boom } });
    },
    // 널: 이름이 하나도 없는 깨끗한 명단. 명단에서 지워진 이름이 누구인지 떠올린다.
    missing(r) {
      const count = Math.min(3, r.power + 1);
      r.game.guises = { ids: r.people.filter((player) => player !== r.hero).map((player) => player.id), until: r.now + 90 * S };
      r.order("명단에서 이름이 지워지고 있습니다. 빈칸에 있던 사람을 떠올리세요.|Names are being erased from the list. Remember who was in the blank.|名簿から名前が消えていきます。空欄にいた人を思い出してください。");
      const gone = shuffle(r.people.filter((player) => player.alive && player !== r.hero)), dead = r.game.players.filter((player) => !player.alive), strangers = shuffle(engine.outsiders(r.room));
      rounds(count, (index, next) => {
        const lost = gone[index % gone.length], shown = shuffle(r.people.filter((player) => player.alive && player !== lost)), [options, right] = mixed(name(lost), [...shuffle(dead).slice(0, 1).map(name), ...strangers.slice(index * 3, index * 3 + 3).map((called) => ({ n: called }))].slice(0, 3));
        r.ask(words(`${shown.map((_, at) => `{${at}}`).join(", ")}, ■■■ · 지워진 사람은?|${shown.map((_, at) => `{${at}}`).join(", ")}, ■■■ · Who was erased?|${shown.map((_, at) => `{${at}}`).join("、")}、■■■ · 消えたのは誰？`, ...shown.map(name)), options, 16 - r.power, (given) => next(given === right), { right });
      }, (right) => {
        r.game.guises = null;
        return right === count ? r.win("“…정리할 이름이, 없습니다.” 지워진 이름들이 하나씩 돌아옵니다.|“...There are no names left to clear.” One by one, the names return.|「…整理する名前が、ありません」消えた名前が一つずつ戻ってきます。", ["shield", 40], "coin")
          : r.lose("“지우면, 깨끗해집니다.” 아무도 서로의 이름을 부르지 못합니다.|“Once erased, it is clean.” No one can call anyone's name.|「消せば、きれいになります」誰もお互いの名前を呼べません。", ["mask", 45 + r.power * 15], ["hush", 30]);
      });
    },
    // 페이오프: 아무도 문을 두드리러 오지 않는 밤. 미룬 빚은 두 배가 된다. 가진 돈으로 무엇부터 갚을지 정한다.
    bills(r) {
      const count = 4 + Math.min(1, r.power - 1), debts = shuffle([1, 2, 3, 4, 5]).slice(0, count), best = [...debts].sort((a, b) => b - a), budget = best[0] + best[1] + (r.power < 3 ? 1 : 0), least = debts.reduce((sum, one) => sum + one, 0) - budget;
      let money = budget, unpaid = 0;
      r.order("청구서 {0}장이 옵니다. 미룬 돈은 두 배가 됩니다. 큰 것을 갚을 돈을 남겨 두세요.|{0} bills are coming. What you put off doubles. Save money for the big ones.|請求書が{0}枚届きます。先延ばしにした分は倍になります。大きい分を払うお金を残してください。", count);
      rounds(count, (index, next) => {
        const amount = debts[index];
        r.meter(money, budget);
        r.ask(words("{0}번째 청구서: {1}원. 가진 돈 {2}원 · 아직 오지 않은 청구서 {3}장|Bill {0}: {1}. You have {2} · {3} more to come|{0}枚目の請求書：{1}円。手持ち{2}円 · 残り{3}枚", index + 1, amount, money, count - index - 1), money >= amount ? [words("갚는다|Pay|払う"), words("미룬다|Put it off|先延ばし")] : [words("돈이 모자란다. 미룬다|Not enough. Put it off|お金が足りない。先延ばし")], 13 - r.power, (given) => {
          const paid = given === 0 && money >= amount;
          if (paid) money -= amount; else unpaid += amount;
          next(paid);
        }, { right: money >= amount && amount >= 3 ? 0 : money >= amount ? 1 : 0 });
      }, () => unpaid <= least + 2 ? r.win(words("남은 빚은 {0}원. 문을 두드리는 소리가, 처음으로 멎었습니다.|Only {0} left to owe. For the first time, the knocking stops.|残りの借りは{0}円。扉を叩く音が、初めてやみました。", unpaid * 2), "coin", ["shield", 30])
        : r.lose(words("미룬 빚이 두 배, {0}원이 되었습니다. “미납이 한 건, 남아 있습니다. …당신입니다.”|What you put off doubled to {0}. “One payment is overdue. ...It's you.”|先延ばしの借りが倍の{0}円になりました。「未納が一件、残っています。…あなたです」", unpaid * 2), "coin", ["drain", Math.min(120, unpaid * 10)], "hunt"));
    },

    // ===== 던전 =====
    // 게이트: 웃으며 부탁하는 얼굴이 제일 무섭다. 온 곳을 거짓으로 말하는 한 사람을 막는다.
    visitors(r) {
      const two = shuffle(r.bots.filter((player) => player !== r.boss && player.positionHistory?.length)).slice(0, 2);
      if (two.length < 2 || !r.boss.positionHistory?.length) return false;
      const people = shuffle([r.boss, ...two]), rows = people.map((player) => words("{0}: “{1}에서 왔어요.”|{0}: “I came from {1}.”|{0}：「{1}から来ました」", name(player), place(player === r.boss ? otherPlaces([lastSpot(player)], 1)[0] : lastSpot(player))));
      r.order("세 사람이 문을 열어 달라고 합니다. 지도의 마지막 기록과 다른 곳을 말하는 사람을 막으세요.|Three people ask you to open the gate. Stop the one whose words don't match the last record on the map.|三人が門を開けてほしいと言います。地図の最後の記録と違う場所を言う人を止めてください。");
      r.ask(words("“웃으며 부탁하는 얼굴이, 제일 무섭다. 누구를 막겠나?”|“A smiling face that asks a favor is what I fear most. Whom will you stop?”|「笑って頼む顔が、いちばん怖い。誰を止める？」"), rows, 30, (given) => given === people.indexOf(r.boss)
        ? r.win(words("문이 닫혔습니다. 거짓말을 한 {0}님이 문 앞에 혼자 남았습니다. 보스입니다.|The gate closed. {0}, who lied, is left alone outside. That is the boss.|門が閉まりました。嘘をついた{0}さんが、門の前に一人残りました。ボスです。", name(r.boss)), ["shield", 20])
        : r.lose("문이 열렸습니다. 웃는 얼굴 하나가, 고맙다며 안으로 들어왔습니다.|The gate opened. One smiling face thanked you and walked in.|門が開きました。笑顔がひとつ、お礼を言って中へ入ってきました。", "hunt", ["close", 40]), { right: people.indexOf(r.boss) });
    },
    // 녹턴: 끝나지 않는 연주회. 멈춘 척하는 음에 속지 않고, 진짜 마지막 음 뒤에만 박수를 친다.
    finale(r) {
      const parts = Array.from({ length: 2 + Math.min(2, r.power) }, () => [2_200 + randomInt(0, 2_200), 900 + randomInt(0, 700)]), end = parts.reduce((sum, [play, rest]) => sum + play + rest, 0) - parts.at(-1)[1];
      r.order("연주가 완전히 끝난 뒤에 박수를 치세요. 지휘자가 고개를 숙이면 끝난 것입니다. 잠깐 멈추는 것에 속지 마세요.|Clap only when the music is truly over: when the conductor bows. Don't be fooled by pauses.|演奏が完全に終わってから拍手してください。指揮者が頭を下げたら終わりです。短い休みにだまされないでください。");
      r.ask(words("“마지막 곡이네. 끝까지 들어 주게.”|“This is the last piece. Please, listen to the end.”|「最後の曲だ。終わりまで聴いてくれ」"), [words("박수를 친다|Clap|拍手する")], Math.ceil(end / 1_000) + 8, (given) => given !== null && given >= end
        ? r.win("박수가 퍼집니다. 그런데 두 사람은 손을 들지 않았습니다.|Applause spreads through the hall. But two people did not raise their hands.|拍手が広がります。けれど二人だけ、手を上げませんでした。", "two")
        : r.lose(given === null ? "아무도 박수를 치지 않았습니다. “…그럼, 처음부터 다시.”|No one clapped. “...Then, once more from the beginning.”|誰も拍手しませんでした。「…では、初めからもう一度」" : "연주 도중에 박수가 터졌습니다. “아직, 끝나지 않았네.”|You clapped in the middle. “It is not over yet.”|演奏の途中で拍手してしまいました。「まだ、終わっていない」", ["hush", 35], ["mute", 25]), { right: end + 700, value: true, scene: { kind: "concert", parts } });
    },
    // 세인트: 거짓이 한 줄도 없는 세상. 숨긴 것 가운데 무엇을 내놓을지 스스로 고른다.
    confess(r) {
      const options = [words("내가 지금 있는 자리를 밝힌다|Reveal where you are now|今いる場所を明かす"), words("암살을 40초 미룬다|Delay your assassination by 40 seconds|暗殺を40秒遅らせる"), words("옷의 혈흔을 20% 늘린다|Add 20% blood to your clothes|服の血痕を20%増やす"), words("숨긴 것이 없다고 말한다|Say you have nothing to hide|隠し事はないと言う")];
      r.order("빛 앞에서 하나를 내놓아야 합니다. 숨긴 것이 없다고 하면, 들켰을 때 모두 빼앗깁니다.|You must offer one thing to the light. If you deny everything and are caught, you lose them all.|光の前に一つを差し出さなければなりません。隠し事はないと言って見破られると、全部奪われます。");
      r.ask(words("“빛 아래 서라. 무엇을 숨겼나? 거짓을 알아챌 확률은 {0}%다.”|“Stand in the light. What did you hide? I see through a lie {0}% of the time.”|「光の下に立て。何を隠した？嘘を見破る確率は{0}%だ」", 30 + r.power * 15), options, 18 - r.power * 2, (given) => {
        if (given === 3 && Math.random() * 100 >= 30 + r.power * 15) return r.win("빛이 나를 지나쳤습니다. 눈을 감은 세인트의 손이 떨리고 있습니다.|The light passed over you. The Saint's closed eyes are trembling.|光が自分を通り過ぎました。目を閉じたセイントの手が、震えています。", "quick", ["clean", 20]);
        if (given === 3 || given === null) return r.lose("“거짓이다.” 빛이 숨긴 것을 모두 읽어 내려갑니다.|“A lie.” The light reads out everything you hid.|「偽りだ」光が、隠したものをすべて読み上げます。", "seen", ["slow", 40], ["blood", 20]);
        const cost = [["seen"], ["slow", 40], ["blood", 20]][given];
        r.settleWith("“하나를 말했군. 나머지는, 네 몫이다.” 빛이 한 걸음 물러섭니다.|“You told me one. The rest is yours to carry.” The light steps back.|「一つは言ったな。残りは、お前が背負え」光が一歩退きます。", r.harm(...cost), r.gift("clean", given === 2 ? 0 : 10));
      }, { right: 1 });
    },
    // 녹스: 내 것이 아닌 인생. 그림자가 내 행세를 한다. 나만 아는 것을 대답해 내가 진짜임을 보인다.
    proveme(r) {
      const jobs = shuffle(Object.keys(engine.JOB_LABELS).filter((id) => id !== r.hero.jobId)).slice(0, 2).map((id) => word(jobName(id))), spot = lastSpot(r.hero), coins = Number(r.hero.coins || 0), deaths = r.game.players.filter((player) => !player.alive).length;
      const asks = shuffle([["“내 직업이 뭐지?”|“What is my job?”|「俺の職業は？」", word(jobName(r.hero.jobId)), jobs], ["“내가 마지막으로 기록된 곳은?”|“Where was I last recorded?”|「俺が最後に記録された場所は？」", place(spot), otherPlaces([spot], 2).map(place)], ["“내가 가진 코인은 몇 개지?”|“How many coins do I have?”|「俺が持っているコインは何枚だ？」", words("{0}개|{0}|{0}枚", coins), [words("{0}개|{0}|{0}枚", coins + 1), words("{0}개|{0}|{0}枚", coins + 2)]], ["“지금까지 쓰러진 사람은 몇 명이지?”|“How many people have fallen so far?”|「今まで倒れた人は何人だ？」", words("{0}명|{0}|{0}人", deaths), [words("{0}명|{0}|{0}人", deaths + 1), words("{0}명|{0}|{0}人", deaths + 2)]]]).slice(0, 1 + r.power);
      r.order("그림자가 내 행세를 합니다. 나에 대한 물음에 모두 맞게 대답해 내가 진짜임을 보이세요.|A shadow pretends to be you. Answer every question about yourself to prove you are real.|影が自分のふりをしています。自分についての質問に全部正しく答えて、本物だと示してください。");
      rounds(asks.length, (index, next) => { const [text, answer, wrong] = asks[index], [options, right] = mixed(answer, wrong); r.ask(words(text), options, 15 - r.power, (given) => next(given === right), { right }); }, (right) => right === asks.length
        ? r.win("“…부럽네. 물으면 바로 나오는 게.” 그림자가 내 발밑으로 돌아왔습니다.|“...I envy you. It all comes so easily.” The shadow returns to your feet.|「…うらやましいな。聞けばすぐ答えられるのが」影が足もとに戻りました。", "ready", ["shield", 25])
        : r.lose("“이제 내가 너야.” 그림자가 내 이름으로 웃으며 손을 흔듭니다.|“Now I am you.” The shadow smiles and waves with your name.|「もう俺がお前だ」影が自分の名前で、笑って手を振ります。", "novote", ["doubt", 60 + r.power * 15], ["drain", 40]));
    },
    // 플레어: 부러지지 않는 단 한 자루. 검의 온도를 맞춰 끝까지 부러뜨리지 않는다.
    forge(r) {
      const turns = 4 + r.power, low = 700, high = 840 - r.power * 20;
      let heat = pick([400, 1_000, 500]);
      r.order("마지막 차례가 끝났을 때 검의 온도가 {0}~{1}도여야 합니다. 1,200도를 넘거나 200도 아래면 부러집니다.|After the last turn the sword must be {0} to {1} degrees. Above 1,200 or below 200, it breaks.|最後の番が終わったとき、剣の温度が{0}〜{1}度でなければなりません。1,200度を超えるか200度を下回ると折れます。", low, high);
      const broken = () => r.lose("검이 부러지는 소리. 플레어의 등이 굳었습니다. “…또, 부러졌네.”|The sound of a breaking sword. Flare's back stiffens. “...It broke. Again.”|剣が折れる音。フレアの背中がこわばります。「…また、折れた」", ["drain", 60 + r.power * 20], ["dark", 30]);
      const go = (left) => {
        if (heat > 1_200 || heat < 200) return broken();
        if (!left) return heat >= low && heat <= high ? r.win("검이 맑은 소리를 냅니다. “안 부러졌구나. 안, 부러졌어.”|The sword rings clear. “It didn't break. It... didn't break.”|剣が澄んだ音を立てます。「折れなかった。折れ、なかった」", "ready", "coin") : broken();
        const moves = [300, 100, 0, -100, -250], after = heat - 60;
        r.meter(heat, 1_200, "heat", low, high);
        r.ask(words("지금 {0}도. 남은 차례 {1}번. 차례마다 저절로 60도씩 식습니다.|Now {0} degrees. {1} turns left. It cools by 60 each turn on its own.|今{0}度。残り{1}回。毎回ひとりでに60度ずつ冷めます。", heat, left), [words("풀무를 세게 (+300)|Bellows hard (+300)|ふいごを強く (+300)"), words("풀무를 살살 (+100)|Bellows soft (+100)|ふいごを弱く (+100)"), words("그대로 둔다|Leave it|そのままにする"), words("모래에 묻는다 (-100)|Into the sand (-100)|砂に埋める (-100)"), words("물에 담근다 (-250)|Into the water (-250)|水につける (-250)")], 13 - r.power, (given) => { heat = after + moves[given ?? 2]; go(left - 1); },
          { right: moves.map((move, index) => [Math.abs(after + move - (left > 1 ? 840 : 770)), index]).sort((a, b) => a[0] - b[0])[0][1] });
      };
      go(turns);
    },
    // 미러: 아무도 등을 돌리지 않는 얼굴. 같은 이름의 두 사람이 대답한다. 말투로 진짜를 찾는다.
    whichone(r) {
      const talkers = shuffle(r.bots.filter((player) => voiceLine(r.room, player, "idle"))), real = talkers[0], others = talkers.slice(1, 2 + Math.min(1, r.power - 1));
      if (!real || others.length < 1) return false;
      const said = chatOf(r.room, [real]).at(-1)?.text || voiceLine(r.room, real, "calm") || voiceLine(r.room, real, "idle"), line = (player) => voiceLine(r.room, player, pick(["thanks", "laugh", "quiet", "idle"])) || voiceLine(r.room, player, "idle");
      const lines = new Map([[line(real), real]]);
      for (const player of others) for (let tries = 0; tries < 12 && ![...lines.values()].includes(player); tries += 1) { const text = line(player); if (!lines.has(text)) lines.set(text, player); }
      if (lines.size < 2) return false;
      const [truth, ...fakes] = [...lines.keys()].map((text) => words("“{0}”", words(text))), [options, right] = mixed(truth, fakes);
      r.order("{0}님이 여럿입니다. 말투를 보고 진짜를 고르세요.|There is more than one {0}. Pick the real one by how they talk.|{0}さんが何人もいます。話し方を見て本物を選んでください。", name(real));
      r.note("{0}님이 아까 한 말: “{1}”|What {0} said before: “{1}”|{0}さんがさっき言った言葉：「{1}」", name(real), words(said));
      r.ask(words("“어느 얼굴이 좋아? 네가 안 떠날 얼굴로 할게.”|“Which face do you like? I'll wear the one you won't leave.”|「どの顔が好き？きみが離れない顔にするよ」"), options, 22 - r.power * 2, (given) => given === right
        ? r.win(words("{0}님의 손을 잡았습니다. 뒤에서 거울이 금 가는 소리가 났습니다.|You took {0}'s hand. Behind you, a mirror cracked.|{0}さんの手を取りました。後ろで、鏡にひびの入る音がしました。", name(real)), ["shield", 40], "ready")
        : r.lose("“기뻐. 나를 골랐네.” 내가 잡은 손은, 차갑고 매끄러웠습니다.|“I'm so glad. You chose me.” The hand you held was cold and smooth.|「うれしい。わたしを選んだね」握った手は、冷たくて、つるりとしていました。", "hunt", ["mask", 30 + r.power * 10], ["doubt", 40]), { right });
    },
    // 피스트: 빈 의자가 하나도 없는 저녁. 흩어진 그릇을 모아 상을 차린다.
    setting(r) {
      const table = around(r.hero.position, 150, 400), dishes = Array.from({ length: 2 + Math.min(2, r.power) }, () => around(table, 180, 430)), way = [...dishes, table].reduce(([sum, from], spot) => [sum + far(from, spot), spot], [0, r.hero.position])[0], lasts = r.pace(way, 26 - r.power * 2), until = r.now + lasts * S, total = dishes.length + 1;
      let left = [...dishes];
      const draw = () => { r.show({ spots: left.length ? left : [table], zones: [square(table, 90)] }); r.turn(); };
      r.order("표시된 그릇을 모두 모은 뒤, 네모로 표시된 식탁으로 가져가세요.|Gather every marked dish, then carry them to the table marked with a square.|印の器を全部集めてから、四角い印の食卓へ運んでください。");
      r.aim = () => near(left.map((position) => ({ position })), r.hero.position)[0]?.position || table;
      draw();
      r.watch = () => {
        const before = left.length;
        left = left.filter((spot) => far(spot, r.hero.position) > 120);
        if (left.length !== before) { if (!left.length) r.order("그릇을 다 모았습니다. 표시된 식탁으로 가져가세요.|You have every dish. Carry them to the marked table.|器が揃いました。印の食卓へ運んでください。"); draw(); }
        r.note("모은 그릇 {0}/{1}|Dishes {0}/{1}|集めた器 {0}/{1}", dishes.length - left.length, dishes.length); r.meter((until - r.now) / S, lasts, "time");
        if (!left.length && far(r.hero.position, table) <= 120) return r.win("따뜻한 김이 오릅니다. 피스트가 처음으로, 자기 그릇에도 국을 떴습니다.|Warm steam rises. For the first time, Feast fills her own bowl too.|温かい湯気が立ちます。フィーストが初めて、自分の器にも汁をよそいました。", "coin", ["shield", 40]);
        if (r.now < until) return;
        for (const player of r.people) if (player.alive && !inStation(player, r.now)) r.send(player, around(table, 20, 300));
        r.lose("“앉아요. 국이 식어요.” 모두가 어느새 한 식탁에 둘러앉아 있습니다.|“Sit down. The soup is getting cold.” Everyone is suddenly seated around one table.|「座って。お汁が冷めるわ」いつの間にか、みんなが一つの食卓を囲んでいます。", ["hush", 40], "hunt");
      };
    },

    // ===== 해적 =====
    // 앵커: 나를 두고 떠나지 않는 배. 바다 밑 닻과 줄다리기를 한다.
    tug(r) {
      const need = 12 + r.power * 3;
      r.order("닻줄이 배를 끌어당깁니다. 단추를 빠르게 눌러 줄을 끌어 올리세요.|The anchor chain is dragging your boat down. Tap the button fast to pull it up.|錨の鎖が船を引っ張っています。ボタンを連打して鎖を引き上げてください。");
      r.ask(words("“이 배는, 아무 데도 안 간다.”|“This ship goes nowhere.”|「この船は、どこへも行かん」"), [words("줄을 당긴다|Pull|鎖を引く")], 13, (given) => {
        if (Number(given) >= need) { r.mark(around(r.boss.position, 0, 120)); return r.win("닻이 물 위로 올라왔습니다. 닻이 있던 자리에서 가장 가까운 사람이 보스입니다.|The anchor broke the surface. Whoever is closest to where it lay is the boss.|錨が水面に上がりました。錨のあった場所にいちばん近い人がボスです。", ["shield", 20]); }
        r.send(r.hero, around(r.boss.position, 260, 420));
        r.lose("배가 통째로 끌려갔습니다. “…가지 말라니까.”|Your whole boat was dragged away. “...I told you not to leave.”|船ごと引きずられました。「…行くなと言ったろう」", "hunt", "coin");
      }, { right: need, value: true, scene: { kind: "mash", need, lasts: 10_000 } });
    },
    // 랜턴: 불빛을 보고 와 주는 손님. 진짜 등대의 신호와 똑같이 깜빡이는 불빛을 고른다.
    flashcode(r) {
      const code = () => Array.from({ length: 3 + Math.min(2, r.power) }, () => Math.random() < 0.5 ? "━" : "•").join(" "), count = 2;
      r.order("진짜 등대와 똑같이 깜빡이는 불빛을 고르세요. ━ 는 길게, • 는 짧게입니다.|Pick the light that blinks exactly like the real lighthouse. ━ is long, • is short.|本物の灯台とまったく同じに光る明かりを選んでください。━は長く、•は短くです。");
      rounds(count, (index, next) => {
        const real = code(), fakes = new Set();
        while (fakes.size < 3) { const fake = code(); if (fake !== real) fakes.add(fake); }
        const [options, right] = mixed({ t: real, v: [] }, [...fakes].map((t) => ({ t, v: [] })));
        r.ask(words("진짜 등대: {0}|The real lighthouse: {0}|本物の灯台：{0}", { t: real, v: [] }), options, 15 - r.power * 2, (given) => next(given === right), { right });
      }, (right) => right === count ? r.win("등대의 불빛을 따라 항구로 돌아왔습니다. 초롱불을 든 그림자가 둘 보입니다.|You followed the true light home. You can see two shadows holding lanterns.|灯台の光をたどって港へ戻りました。提灯を持った影が二つ見えます。", "two")
        : r.lose("쿵. 암초입니다. “어서 와. 손님은, 정말 오랜만이야.”|Crash. Rocks. “Welcome. It has been so long since I had a guest.”|ドン。岩礁です。「いらっしゃい。お客さんは、本当に久しぶり」", "coin", "scatter"));
    },
    // 그레이: 무서운 이야기 하나로 조용해지는 바다. 소문의 주인공으로 누구를 적을지, 그럴듯한 사람을 고른다.
    blame(r) {
      const people = shuffle(r.bots.filter((player) => player !== r.boss)).slice(0, 3), scene = lastScene(r.game) || r.hero.position;
      if (!people.length) return false;
      const best = people.indexOf(near(people.map((player) => ({ position: lastSpot(player), player })), scene)[0].player);
      r.order("소문에 이름을 적으세요. 마지막 사건 자리에서 가장 가까운 기록을 가진 사람이어야 모두가 믿습니다.|Put a name in the rumor. People only believe it about whoever was recorded closest to the last incident.|うわさに名前を書いてください。最後の事件現場にいちばん近い記録を持つ人でないと、誰も信じません。");
      r.ask(words("“이 바다는 무서운 이야기를 좋아하지. 이번엔, 누구 이야기냐?”|“This sea loves a frightening story. Who is it about this time?”|「この海は怖い話が好きでな。今度は、誰の話だ？」"), [...people.map(name), ...(people.length < 3 ? [words("이름 모를 뱃사람|A sailor nobody knows|名も知らない船乗り")] : [])], 22 - r.power * 2, (given) => given === best
        ? r.win(words("밤새 {0}님의 이야기가 항구를 돌았습니다. 아무도 나를 보지 않습니다.|All night the story of {0} went around the harbor. Nobody looks at you.|一晩中、{0}さんの話が港を巡りました。誰も自分を見ません。", name(people[best])), ["doubt", 100, people[best]], "quick")
        : r.lose("“그 이야기는, 앞뒤가 안 맞는군.” 포신이 천천히 내 쪽으로 돌아갑니다.|“That story does not add up.” The cannon slowly turns toward you.|「その話は、つじつまが合わんな」砲身が、ゆっくりこちらを向きます。", ["doubt", 80], "seen", ["slow", 20]), { right: best });
    },
    // 미스트: 이 노래를 그만 부르는 것. 노래는 옮는다. 노래하는 사람과 거리를 두며 버틴다.
    contagion(r) {
      const lasts = 42, until = r.now + lasts * S, singers = new Set(shuffle(r.people.filter((player) => player !== r.hero && player.alive)).slice(0, Math.min(2, r.power)));
      const draw = () => r.show({ spots: [...singers].map((player) => player.position) });
      for (const player of singers) if (far(player.position, r.hero.position) < 700) r.send(player, around(r.hero.position, 900, 1_400));
      r.order("노래가 사람에게서 사람으로 옮습니다. 표시된 사람과 250m 넘게 떨어져 있으세요.|The song spreads from person to person. Stay more than 250 m from the marked people.|歌が人から人へうつります。印の人から250m以上離れていてください。");
      r.aim = () => { const close = near([...singers], r.hero.position)[0]; if (!close || far(close.position, r.hero.position) > 700) return null; const gap = Math.max(1, far(close.position, r.hero.position)); return { x: Math.max(50, Math.min(WORLD_SIZE - 50, r.hero.position.x + (r.hero.position.x - close.position.x) / gap * 900)), y: Math.max(50, Math.min(WORLD_SIZE - 50, r.hero.position.y + (r.hero.position.y - close.position.y) / gap * 900)) }; };
      draw(); r.turn();
      let beat = 0;
      r.watch = () => {
        beat += 1;
        // 노래하는 사람 하나가 나를 향해 걸어온다.
        if (beat % 6 === 1) { const walker = near([...singers].filter((player) => player.alive), r.hero.position)[0]; if (walker) engine.routeTo(r.game, walker, r.hero.position, r.now); }
        for (const player of r.people) if (player.alive && player !== r.hero && !singers.has(player) && [...singers].some((one) => one.alive && far(one.position, player.position) <= 250)) singers.add(player);
        draw(); r.meter((until - r.now) / S, lasts, "time");
        if ([...singers].some((player) => player.alive && far(player.position, r.hero.position) <= 250)) { r.show({ spots: [] }); return r.lose("어느새 나도 그 노래를 흥얼거리고 있습니다. “…이제, 네가 불러 줘.”|Before you know it, you are humming it too. “...Now, you sing it for me.”|気づけば自分もその歌を口ずさんでいます。「…これからは、あなたが歌って」", "seen", "hunt", ["mute", 20]); }
        if (r.now >= until) { r.show({ spots: [] }); r.win("노래가 끝났습니다. 안개 속에서 누가 울음을 그치고, 길게 숨을 쉽니다.|The song is over. In the fog someone stops crying and lets out a long breath.|歌が終わりました。霧の中で誰かが泣きやみ、長く息をつきます。", "ready", ["shield", 25]); }
      };
    },
    // 스파크: 둘이서 보던 불꽃을 한 번만 더. 타들어 가는 심지를 앞질러 밟아 끈다.
    fuse(r) {
      const count = r.power > 1 ? 2 : 1;
      let stopped = 0;
      r.order("불똥이 심지를 따라 누군가에게 달려갑니다. 움직이는 불똥에 다가가 밟아 끄세요.|A spark is racing along a fuse toward someone. Catch up with it and stamp it out.|火花が導火線を伝って誰かへ走っています。動く火花に近づいて、踏み消してください。");
      const light = (index) => {
        if (index >= count) return stopped === count ? r.win("마지막 불똥이 발밑에서 꺼졌습니다. 어둠 속에서 누가 “예뻤는데” 하고 중얼거립니다.|The last spark died under your foot. In the dark someone murmurs, “It was pretty, though.”|最後の火花が足もとで消えました。暗闇で誰かが「きれいだったのに」とつぶやきます。", "coin", ["shield", 30]) : r.lose("밤하늘이 환해졌습니다. 불꽃이 터진 자리에는 아무도 없습니다.|The night sky lit up. There is no one where the firework went off.|夜空が明るくなりました。花火の上がった場所には、誰もいません。", ["hush", 40], "hunt");
        const target = pick(r.people.filter((player) => player.alive && player !== r.hero)), middle = around(r.hero.position, 250, 450), angle = Math.random() * Math.PI, reach = 750, clip = (value) => Math.max(40, Math.min(WORLD_SIZE - 40, value));
        const from = { x: clip(middle.x + Math.cos(angle) * reach), y: clip(middle.y + Math.sin(angle) * reach) }, to = { x: clip(middle.x - Math.cos(angle) * reach), y: clip(middle.y - Math.sin(angle) * reach) }, length = far(from, to), speed = 42 + r.power * 6, began = r.now;
        const at = (now) => { const part = Math.min(1, (now - began) / S * speed / length); return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part, part }; };
        r.show({ names: [target.nickname] });
        r.aim = () => { for (let ahead = 1; ahead < 40; ahead += 1) { const spot = at(r.now + ahead * S); if (far(spot, r.hero.position) <= ahead * 48) return spot; } return at(r.now + 8 * S); };
        r.show({ spots: [from, to] }); r.turn();
        r.watch = () => {
          const spark = at(r.now);
          r.show({ spots: [spark, to] }); r.meter((1 - spark.part) * length / speed, length / speed, "time");
          if (far(spark, r.hero.position) <= 130) { stopped += 1; r.calm(); r.show({ spots: [] }); return r.after(2, () => light(index + 1)); }
          if (spark.part < 1) return;
          r.calm(); r.show({ spots: [] });
          r.send(target, around(target.position, 1_200, 2_200), 20); r.harm("hush", 20);
          r.after(1, () => light(index + 1));
        };
      };
      light(0);
    },
    // 블랙코트: 텅 빈 안을 채워 줄 이름 하나. 이름을 적힌 사람은 잠시 유령선에 오른다.
    nameone(r) {
      const people = shuffle(r.people.filter((player) => player.alive && player !== r.hero)).slice(0, 4);
      if (people.length < 2) return false;
      const lasts = 40 + r.power * 10;
      r.order("명부에 이름 하나를 적으세요. 적힌 사람은 {0}초 동안 유령선에 올라 아무것도 할 수 없습니다.|Write one name on the roster. That person spends {0} seconds aboard the ghost ship and can do nothing.|名簿に名前を一つ書いてください。書かれた人は{0}秒間幽霊船に乗り、何もできません。", lasts);
      r.ask(words("“이름 하나만 주게. 안이, 텅 비어서 그래.” 보스일 것 같은 사람을 적어도 됩니다.|“Give me one name. It is so empty inside.” You may write the one you think is the boss.|「名前を一つくれ。中が、空っぽなんだ」ボスだと思う人を書いてもかまいません。"), [...people.map(name), words("내 이름을 적는다|Write my own name|自分の名前を書く")], 22 - r.power * 2, (given) => {
        if (given === people.length) { r.hero.hiddenUntil = r.now + lasts * S; return r.settleWith(words("젖은 글씨로 내 이름이 적혔습니다. {0}초 동안 나는 지도에서 사라집니다.|Your name is written in wet ink. For {0} seconds you vanish from the map.|濡れた字で自分の名前が書かれました。{0}秒間、地図から消えます。", lasts), r.harm("novote")); }
        const taken = people[given ?? 0];
        Object.assign(taken, { stationUntil: r.now + lasts * S, artAway: true, transit: null });
        r.settleWith(words(given === null ? "펜이 저절로 움직여 {0}님의 이름을 적었습니다.|The pen moved on its own and wrote {0}.|ペンがひとりでに動き、{0}さんの名前を書きました。" : "“고맙네. 좋은 이름이야.” {0}님이 젖은 갑판 위에서 나를 돌아봅니다.|“Thank you. It is a good name.” {0} looks back at you from the wet deck.|「礼を言う。いい名前だ」{0}さんが、濡れた甲板からこちらを振り返ります。", name(taken)), words("{0}초 동안 그 사람은 움직이거나 누구를 해칠 수 없습니다.|For {0} seconds that person can't move or harm anyone.|{0}秒間、その人は動くことも誰かを襲うこともできません。", lasts), given === null ? r.harm("hunt") : null);
      }, { right: Math.max(0, people.indexOf(r.boss)) });
    },
    // 블롯: 아무도 찾아오지 못하는 섬. 지도에는 없다. 방향과 거리만 듣고 찾아간다.
    bearings(r) {
      const legs = Math.min(2, r.power);
      r.order("그 섬은 지도에 없습니다. 적힌 방향과 거리대로 찾아가세요. 한 칸은 500m입니다.|That island is not on any map. Follow the directions and distances. One square is 500 m.|その島は地図にありません。書かれた方角と距離のとおりに探してください。1マスは500mです。");
      const go = (left) => {
        const spot = { x: 0, y: 0 }, here = worldRegion(r.hero.position);
        let cell;
        do cell = { x: here.x + randomInt(-2, 3), y: here.y + randomInt(-2, 3) }; while (cell.x < 0 || cell.y < 0 || cell.x > 11 || cell.y > 11 || Math.abs(cell.x - here.x) + Math.abs(cell.y - here.y) < 2);
        const building = near(Object.values(r.game.facilities).map((one) => ({ position: { x: one.x, y: one.y }, name: one.name })), { x: cell.x * 500 + 250, y: cell.y * 500 + 250 })[0], base = worldRegion(building.position), dx = cell.x - base.x, dy = cell.y - base.y;
        Object.assign(spot, { x: cell.x * 500 + 250, y: cell.y * 500 + 250 });
        const zone = { x: cell.x * 500, y: cell.y * 500, w: 500, h: 500 }, lasts = r.pace(far(spot, r.hero.position), 26 - r.power * 2), until = r.now + lasts * S;
        const across = dx ? words(dx > 0 ? "동쪽으로 {0}칸|{0} squares east|東へ{0}マス" : "서쪽으로 {0}칸|{0} squares west|西へ{0}マス", Math.abs(dx)) : null, down = dy ? words(dy > 0 ? "남쪽으로 {0}칸|{0} squares south|南へ{0}マス" : "북쪽으로 {0}칸|{0} squares north|北へ{0}マス", Math.abs(dy)) : null, steps = [across, down].filter(Boolean);
        r.note(steps.length ? `{0} → ${steps.map((_, index) => `{${index + 1}}`).join(" → ")}` : "{0}", word(building.name), ...steps);
        r.aim = () => spot; r.turn();
        r.watch = () => {
          r.meter((until - r.now) / S, lasts, "time");
          if (inZone(r.hero.position, zone)) { if (left > 1) return go(left - 1); return r.win("“…여기까지, 어떻게 왔어?” 지도에 없는 섬에, 처음으로 발자국이 찍혔습니다.|“...How did you get here?” The first footprints appear on an island no map shows.|「…どうやって、ここまで来たの？」地図にない島に、初めて足跡がつきました。", "coin", ["shield", 35]); }
          if (r.now >= until) r.lose("“그 섬은 없다니까.” 잉크가 번져, 돌아갈 길까지 지워졌습니다.|“I told you, there is no such island.” The ink spreads and wipes out the way back too.|「その島はないと言ったでしょ」インクがにじんで、帰り道まで消えました。", ["close", 40], ["dark", 30], "hunt");
        };
      };
      go(legs);
    },

    // ===== 우주 =====
    // 볼트: 17분만 빨랐으면. 결승선까지 달리기 시합을 한다. 뒤이어 뛰어드는 사람이 보스다.
    race(r) {
      const goal = around(r.hero.position, 750, 1_100);
      r.mark(goal);
      r.order("결승선까지 달리기 시합입니다. 표시된 곳에 먼저 도착하세요.|It's a race. Get to the marked finish line first.|ゴールまで競走です。印の場所へ先に着いてください。");
      const arrive = () => { r.send(r.boss, around(goal, 20, 160)); r.recordOne(r.boss); };
      r.reach(goal, 150, r.pace(far(goal, r.hero.position), 9), () => { r.after(2, () => { arrive(); r.win("내가 먼저 도착했습니다. 뒤이어 결승선으로 뛰어든 사람이 보스입니다.|You got there first. The one who dives across the line right after you is the boss.|自分が先に着きました。すぐ後からゴールに飛び込んだ人がボスです。", ["shield", 30]); }); r.turn(); },
        () => { r.harm("hush", 20); r.send(r.boss, around(goal, 20, 160)); r.lose("바람이 먼저 지나갔습니다. “이번엔, 안 늦었다!”|The wind got there before you. “This time, I wasn't late!”|風が先に駆け抜けました。「今度は、遅れなかった！」", "coin", "hunt"); });
    },
    // 이클립스: 별이 하나도 없는 하늘. 그림자가 나를 따라온다. 사람이 없는 곳으로 끌고 간다.
    shadowpull(r) {
      const half = 400, lasts = 38, until = r.now + lasts * S, friend = pick(r.bots.filter((player) => player !== r.boss)), spot = around(r.hero.position, 450, 750);
      if (friend) r.send(friend, around(spot, 500, 800), lasts + 5);
      r.order("그림자가 사람에게 다가갑니다. 600m 안으로 가면 나를 따라옵니다. 아무도 없는 곳으로 끌고 가세요.|The shadow is creeping toward people. Within 600 m it follows you instead. Lead it somewhere empty.|影が人に近づいています。600m以内に入ると自分についてきます。誰もいない所へ連れていってください。");
      const around_ = () => r.people.filter((player) => player.alive && player !== r.hero && !inStation(player, r.now)), inside = () => around_().filter((player) => far(player.position, spot) <= half);
      const empty = () => { const crowd = around_().map((player) => player.position); return Array.from({ length: 24 }, () => around(r.hero.position, 600, 1_500)).sort((a, b) => Math.min(...crowd.map((one) => far(one, b))) - Math.min(...crowd.map((one) => far(one, a))))[0]; };
      let aim = null;
      r.aim = () => far(r.hero.position, spot) > 450 ? spot : aim && far(r.hero.position, aim) > 80 ? aim : aim = empty();
      r.turn();
      r.watch = (passed) => {
        const mine = far(spot, r.hero.position) <= 600, goal = mine ? r.hero.position : near(around_(), spot)[0]?.position || r.hero.position, gap = far(spot, goal), step = Math.min(gap, (mine ? 42 : 24) * passed);
        if (gap > 1) { spot.x += (goal.x - spot.x) / gap * step; spot.y += (goal.y - spot.y) / gap * step; }
        const here = inside();
        r.show({ zones: [square(spot, half * 0.89)] }); r.meter((until - r.now) / S, lasts, "time");
        r.note(here.length ? "그림자 안에 있는 사람: {0}|Inside the shadow: {0}|影の中にいる人：{0}" : mine ? "그림자가 나를 따라옵니다.|The shadow is following you.|影が自分についてきます。" : "그림자가 사람에게 다가가고 있습니다.|The shadow is heading for someone.|影が人に近づいています。", list(here));
        if (r.now < until) return;
        r.show({ zones: [] });
        if (!here.length) return r.win("그림자가 빈 땅 위에서 걷혔습니다. “…하나, 남았네. 저건 아직 안 꺼졌어.”|The shadow lifted over empty ground. “...One is left. That one hasn't gone out yet.”|影は誰もいない地面の上で晴れました。「…一つ、残ったね。あれはまだ消えてない」", "two");
        for (const player of here) player.hiddenUntil = r.now + 40 * S;
        r.lose(words("그림자가 {0}님을 삼켰습니다. 별이 또 하나, 꺼졌습니다.|The shadow swallowed {0}. Another star went out.|影が{0}さんを飲み込みました。星がまた一つ、消えました。", list(here)), ["dark", 30], "hunt");
      };
    },
    // 오리온: 달아나는 것이 없는 하늘. 내가 가던 대로 가면 맞는다. 화살이 그려진 뒤에 방향을 바꾼다.
    predict(r) {
      const shots = 4 + r.power;
      let hits = 0, last = { ...r.hero.position };
      r.order("화살은 5초 뒤 내가 있을 자리로 날아옵니다. 표시가 나오면 바로 방향을 바꾸세요.|The arrow lands where you will be in 5 seconds. Change direction as soon as the mark appears.|矢は5秒後に自分がいる場所へ飛んできます。印が出たらすぐに向きを変えてください。");
      r.watch = () => { r.speed = { x: r.hero.position.x - last.x, y: r.hero.position.y - last.y }; last = { ...r.hero.position }; };
      const shoot = (index) => {
        if (index >= shots) { const allowed = 1; return hits <= allowed ? r.win("“…또 놓쳤군.” 활시위를 내리는 소리가, 어쩐지 홀가분합니다.|“...You got away again.” The sound of the lowered bow is almost one of relief.|「…また逃したか」弓を下ろす音が、なぜかほっとして聞こえます。", "quick", ["clean", 15]) : r.lose("“이번에는, 놓아주지 않는다.” 화살 끝이 내 그림자를 꿰뚫었습니다.|“This time I will not let you go.” The arrow pins your shadow.|「今度は、逃がさない」矢の先が自分の影を射抜きました。", "seen", ["blood", 15], ["slow", 25]); }
        const speed = r.speed || { x: 0, y: 0 }, spot = { x: Math.max(0, Math.min(WORLD_SIZE, r.hero.position.x + speed.x * 5)), y: Math.max(0, Math.min(WORLD_SIZE, r.hero.position.y + speed.y * 5)) }, zone = square(spot, 160);
        r.show({ zones: [zone] }); r.note("화살 {0}/{1} · 맞은 화살 {2}|Arrow {0}/{1} · Hits {2}|矢 {0}/{1} · 当たった矢 {2}", index + 1, shots, hits); r.turn();
        // 화살이 떨어질 자리에서 가장 멀어지는 쪽
        const turnTo = Array.from({ length: 12 }, () => around(r.hero.position, 500, 800)).sort((a, b) => far(b, spot) - far(a, spot))[0];
        r.aim = () => turnTo;
        r.after(5, () => { if (inZone(r.hero.position, zone)) hits += 1; r.show({ zones: [] }); r.after(2, () => shoot(index + 1)); });
      };
      r.after(3, () => shoot(0));
    },
    // 팬텀: 누가 내 숨소리를 알아채 주는 것. 불규칙하게 들리는 숨소리를 끝까지 센다.
    breaths(r) {
      const count = 5 + r.power + randomInt(0, 4), pulses = [];
      let at = 900;
      while (pulses.length < count) { pulses.push(at); at += 380 + randomInt(0, 1_100 - r.power * 150); }
      const [options, right] = mixed(count, shuffle([count - 2, count - 1, count + 1, count + 2]).slice(0, 3));
      r.order("불빛이 한 번 흔들릴 때마다 숨소리가 한 번 들린 것입니다. 모두 몇 번인지 세세요.|Each flicker of light is one breath. Count them all.|光が一度ゆれるたびに、息が一度聞こえています。全部で何回か数えてください。");
      r.ask(words("숨소리는 모두 몇 번이었나요?|How many breaths did you hear?|息は全部で何回でしたか？"), options.map((value) => words("{0}번|{0}|{0}回", value)), Math.ceil(at / 1_000) + 9, (given) => given === right
        ? r.win("“…셌어? 지금, 나까지 셌어?” 빈 의자가 아주 조금 삐걱거렸습니다.|“...You counted? You counted me too?” The empty chair creaked, just a little.|「…数えた？今、ぼくまで数えた？」空いた椅子が、ほんの少しきしみました。", ["shield", 40], "coin")
        : r.lose("“괜찮아. 원래 아무도 몰라.” 숨소리가 바로 귀 옆에서 들립니다.|“It's okay. No one ever notices.” The breathing is right beside your ear.|「いいよ。いつも誰も気づかないから」息づかいが、すぐ耳もとで聞こえます。", "hunt", ["hush", 35 + r.power * 5]), { right, scene: { kind: "breaths", pulses } });
    },
    // 헬리오스: 아무도 식지 않게. 혼자면 얼고 여럿이면 탄다. 한두 사람 곁을 오가며 온도를 지킨다.
    warmth(r) {
      const lasts = 44, until = r.now + lasts * S;
      let heat = 50;
      r.order("500m 안에 아무도 없으면 얼고, 셋 이상이면 탑니다. 한두 사람 곁에서 온도를 지키세요.|With nobody within 500 m you freeze. With three or more you burn. Stay near one or two people.|500m以内に誰もいないと凍え、3人以上いると焼けます。1〜2人のそばで温度を保ってください。");
      const close = () => r.people.filter((player) => player.alive && player !== r.hero && !inStation(player, r.now) && far(player.position, r.hero.position) <= 500).length;
      // 처음에는 걸어갈 만한 곳에 한 사람이 있게 한다.
      const friend = near(r.bots, r.hero.position)[0];
      if (friend && (far(friend.position, r.hero.position) > 900 || far(friend.position, r.hero.position) < 500)) r.send(friend, around(r.hero.position, 550, 800), 50);
      let away = null;
      r.aim = () => { const people = close(); if (people < 3) away = null; return people === 1 || people === 2 ? null : people ? away ||= around(r.hero.position, 500, 800) : near(r.people.filter((player) => player.alive && player !== r.hero), r.hero.position)[0]?.position; };
      r.turn();
      r.watch = (passed) => {
        const people = close();
        heat += (people === 0 ? -(1.1 + r.power * 0.35) : people >= 3 ? 1.6 + r.power * 0.4 : (50 - heat) * 0.06) * passed;
        r.meter(heat, 100, "heat", 20, 80);
        r.note(people === 0 ? "점점 추워집니다. 사람 곁으로 가세요. ({0}초 남음)|It's getting cold. Go to someone. ({0} s left)|だんだん寒くなります。人のそばへ。（残り{0}秒）" : people >= 3 ? "너무 뜨겁습니다. 사람들에게서 떨어지세요. ({0}초 남음)|Too hot. Move away from the crowd. ({0} s left)|熱すぎます。人から離れてください。（残り{0}秒）" : "딱 좋습니다. 이대로 버티세요. ({0}초 남음)|Just right. Stay like this. ({0} s left)|ちょうどいいです。このまま耐えてください。（残り{0}秒）", Math.max(0, Math.round((until - r.now) / S)));
        if (heat <= 0 || heat >= 100) return r.lose(heat <= 0 ? "손끝이 하얗게 얼었습니다. “그러게, 이리 오라니까.”|Your fingertips froze white. “I told you to come closer.”|指先が白く凍りました。「だから、おいでって言ったのに」" : "너무 밝아서 아무것도 보이지 않습니다. “이제, 안 춥지?”|It's so bright you can't see a thing. “Not cold anymore, right?”|まぶしくて何も見えません。「もう、寒くないでしょう？」", ["drain", 60 + r.power * 15], ["dark", 30], "hunt");
        if (r.now >= until) r.win("“…아직, 따뜻하네. 이상하다.” 별이 처음으로, 타지 않고 빛납니다.|“...Still warm. How strange.” For the first time the star shines without burning.|「…まだ、あたたかい。変だな」星が初めて、燃えずに光っています。", "ready", ["shield", 30]);
      };
    },
    // 제로: 마지막 별까지 파는 것. 한 번 더 할 때마다 상품은 커지고 확률은 떨어진다.
    doubleup(r) {
      const odds = [[85, 70, 55, 40], [80, 62, 45, 30], [72, 52, 36, 22]][r.power - 1], prizes = [words("코인 1개|1 coin|コイン1枚"), words("코인 1개 + 능력 회복|1 coin + ability ready|コイン1枚＋能力回復"), words("코인 2개 + 능력 회복|2 coins + ability ready|コイン2枚＋能力回復"), words("코인 2개 + 능력 회복 + 60초 보호|2 coins + ability ready + 60 s of safety|コイン2枚＋能力回復＋60秒保護")];
      const pay = (won) => r.win("“…폐점, 하겠습니다.” 마지막 별 하나가, 팔리지 않고 남았습니다.|“...We are closing now.” One last star remains unsold.|「…閉店、いたします」最後の星が一つ、売れずに残りました。", "coin", ...(won > 2 ? ["coin"] : []), ...(won > 1 ? ["ready"] : []), ...(won > 3 ? [["shield", 60]] : []));
      r.order("멈추면 지금까지 딴 것을 받습니다. 한 번 더 해서 빗나가면 모두 잃습니다.|Stop and keep what you've won. Go again and miss, and you lose everything.|やめれば今までの賞品をもらえます。もう一度やって外れると、すべて失います。");
      const spin = (won) => {
        if (won >= 4) return pay(won);
        r.ask(won ? words("지금 상품: {0}. 한 번 더 하면 {1}. 맞을 확률 {2}%|Your prize: {0}. Go again for {1}. Chance {2}%|今の賞品：{0}。もう一度で{1}。当たる確率{2}%", prizes[won - 1], prizes[won], odds[won]) : words("“한 번, 하시겠습니까?” 상품은 {0}. 맞을 확률 {1}%|“Would you like to try?” The prize is {0}. Chance {1}%|「一回、いかがですか？」賞品は{0}。当たる確率{1}%", prizes[0], odds[0]), [words("한 번 더|Go again|もう一度"), words("여기서 멈춘다|Stop here|ここでやめる")], 14, (given) => {
          if (given !== 0) return won ? pay(won) : r.lose("“손님은, 늘 그렇게 구경만 하시네요.” 진열장의 불이 꺼졌습니다.|“You always just look, don't you.” The lights in the display go out.|「お客様は、いつも見ているだけですね」陳列棚の明かりが消えました。", ["dark", 25]);
          if (Math.random() * 100 < odds[won]) return spin(won + 1);
          r.lose("별이 하나 꺼졌습니다. “아깝네요. 한 번만 더, 하시겠습니까?”|A star went out. “So close. Would you like just one more?”|星が一つ消えました。「惜しい。もう一度だけ、いかがですか？」", "coin", ["drain", 45], "hunt");
        }, { right: won < 1 || odds[won] >= 60 ? 0 : 1 });
      };
      spin(0);
    },
    // 스태틱: 지워진 말을 한 번만 들어 주는 것. 잡음에 흩어진 낱말을 이어 그 말을 되살린다.
    assemble(r) {
      const lines = [["나 아직 여기 있어|I am still here|私は まだ ここに いる"], ["그날 문을 닫은 건 나야|It was me who closed the door|あの日 扉を 閉めたのは 私だ"], ["누가 내 말 듣고 있어|Is someone listening to me|誰か 私の 声を 聞いて いる"], ["구조 신호를 지운 건 나였어|I was the one who erased the signal|救助 信号を 消したのは 私 だった"], ["돌아가면 따뜻한 국 먹자|Let us eat warm soup when we return|帰ったら 温かい スープを 飲もう"]].map(([line]) => line), at = Math.max(0, ["ko", "en", "ja"].indexOf(r.room.storyLang));
      const tokens = pick(lines).split("|")[at].split(" "), noise = ["치직 삐 쉬익|bzzt beep hiss|ザザッ ピー シャー"][0].split("|")[at].split(" ");
      let miss = 0;
      r.order("잡음에 흩어진 낱말을 차례대로 골라 한 문장으로 이으세요.|Pick the scattered words in order to rebuild the sentence.|雑音で散らばった言葉を順番に選んで、一つの文につなげてください。");
      rounds(tokens.length, (index, next) => {
        const rest = tokens.filter((one, place) => place > index && one !== tokens[index]), [options, right] = mixed(tokens[index], [...new Set([...shuffle(rest).slice(0, 2), ...shuffle(noise)])].slice(0, 2 + Math.min(1, r.power - 1)));
        r.ask({ t: "{0} …", v: [{ t: index ? tokens.slice(0, index).join(" ") : "…", v: [] }] }, options.map((t) => ({ t, v: [] })), 11 - r.power, (given) => { if (given !== right) miss += 1; next(given === right); }, { right });
      }, () => miss <= 1 ? r.win({ t: "“{0}” …들렸습니다.|“{0}” ...You heard it.|「{0}」…聞こえました。", v: [{ t: tokens.join(" "), v: [] }] }, "coin", ["shield", 35])
        : r.lose("말이 되려다 만 소리가 잡음 속으로 돌아갑니다. “…들립니까. …들립니까.”|What was almost a sentence sinks back into noise. “...Can you hear me. ...Can you hear me.”|言葉になりかけた音が雑音へ戻っていきます。「…聞こえますか。…聞こえますか」", ["mute", 35 + r.power * 5], ["hush", 30], "hunt"));
    },

    // ===== 개발자 =====
    // 데드락: 상대가 먼저 놓아주는 것. 내가 놓으면 상대도 다음에 놓는다. 둘 다 버티면 둘 다 잃는다.
    letgo(r) {
      let mine = null, waste = 0, peace = false;
      r.order("둘 다 버티면 둘 다 잃습니다. 세 번 안에 둘이 함께 놓아야 풀립니다.|If you both hold on, you both lose. Let go together within three rounds to break free.|二人とも握ったままだと、どちらも失います。3回以内に二人いっしょに離すと解けます。");
      rounds(3, (index, next) => {
        if (peace) return next(true);
        r.meter(index + 1, 3);
        r.ask(words(index === 0 ? "상대는 내 능력을, 나는 상대의 열쇠를 쥐고 있습니다. “먼저 놓는 쪽이, 지는 거임.”|He holds your ability, you hold his key. “Whoever lets go first loses.”|相手は自分の能力を、自分は相手の鍵を握っています。「先に離したほうが、負けです」" : mine ? "내가 먼저 놓자, 상대의 손이 머뭇거립니다.|You let go first, and his grip hesitates.|自分が先に離すと、相手の手がためらいます。" : "둘 다 버텼습니다. 둘 다 손이 저립니다. 상대가 내 손을 보고 있습니다.|You both held on. Both hands ache. He is watching your hand.|二人とも離しませんでした。どちらの手もしびれています。相手が自分の手を見ています。"), [words("놓는다|Let go|離す"), words("버틴다|Hold on|離さない")], 13, (given) => {
          const theirs = mine === true, open = given === 0;
          if (open && theirs) peace = true;
          if (!open && !theirs) waste += 1;
          mine = open;
          next(open);
        }, { right: 0 });
      }, () => {
        if (!peace) return r.lose("아무도 놓지 않았습니다. 십 년 전에도, 이랬습니다.|Nobody let go. It was the same ten years ago.|誰も離しませんでした。十年前も、こうでした。", ["drain", 60 + waste * 20], ["close", 30]);
        r.mark(around(r.boss.position, 0, 140));
        r.win("“…미안했음.” 상대가 손을 놓고 돌아섰습니다. 표시된 자리에서 가장 가까운 사람이 보스입니다.|“...I'm sorry.” He let go and turned away. Whoever is closest to the mark is the boss.|「…すみませんでした」相手が手を離して背を向けました。印の場所にいちばん近い人がボスです。", ["shield", 20]);
      });
    },
    // 블루스크린: 아무 잘못도 하지 않은 어제. 저장은 한 번뿐이고, 멈추는 때는 아무도 모른다.
    savepoint(r) {
      const coins = Array.from({ length: 3 }, (_, index) => around(r.hero.position, 200 + index * 200, 420 + index * 260)), start = { position: { ...r.hero.position }, got: 0 }, crash = 24 + Math.random() * 16, began = r.now;
      let left = [...coins], got = 0, saved = null;
      r.order("표시된 코인을 모으고 저장하세요. 저장은 한 번뿐입니다. 곧 화면이 멈추고, 저장하지 않은 것은 사라집니다.|Collect the marked coins, then save. You can save only once. A crash is coming, and anything unsaved is lost.|印のコインを集めて保存してください。保存は一度だけ。もうすぐ画面が止まり、保存していないものは消えます。");
      r.show({ spots: left });
      r.aim = () => left[0] || null;
      r.ask(words("“저장했음? 안 했으면, 어제는 없었던 거임.”|“Did you save? If not, yesterday never happened.”|「保存しました？してないなら、昨日はなかったことになります」"), [words("지금 저장한다|Save now|今すぐ保存する")], 41, (given) => { if (given === 0) { saved = { position: { ...r.hero.position }, got }; r.note("저장했습니다. 모은 코인 {0}개|Saved with {0} coins|保存しました。コイン{0}枚", got); } }, { right: 0, patient: true, scene: { kind: "save" } });
      r.watch = () => {
        left = left.filter((spot) => { const near_ = far(spot, r.hero.position) <= 110; if (near_) got += 1; return !near_; });
        r.show({ spots: left });
        if (!saved) r.note("모은 코인 {0}개 · 아직 저장하지 않았습니다.|{0} coins · Not saved yet|コイン{0}枚 · まだ保存していません", got);
        if (r.onAuto && !saved && got >= 2 && r.question) r.settle(0);
        if (r.now < began + crash * S) return;
        const back = saved || start;
        r.question = null; r.show({ ask: null, spots: [] });
        r.send(r.hero, back.position);
        if (!back.got) return r.lose("파란 화면. 모은 것이 모두, 없었던 일이 되었습니다.|Blue screen. Everything you gathered never happened.|青い画面。集めたものはすべて、なかったことになりました。", ["close", 40], "hunt");
        for (let index = 1; index < back.got; index += 1) r.gift("coin");
        r.win(words("파란 화면. 하지만 저장한 코인 {0}개는 남았습니다. “…누가, 기억해 줬네.”|Blue screen. But the {0} coins you saved remain. “...Someone remembered.”|青い画面。でも保存したコイン{0}枚は残りました。「…誰かが、覚えていてくれた」", back.got), "coin", "two");
      };
    },
    // 디버거: 틀린 것이 하나도 없는 세상. 내 기록 세 줄이 읽히기 전에, 지울 한 줄을 고른다.
    deleteline(r) {
      const scene = lastScene(r.game), rows = shuffle([
        [3, words("사건이 난 자리 {0} 근처에 내가 있었다.|You were near the scene at {0}.|事件現場の{0}の近くに自分がいた。", place(scene || r.hero.position))], [2, words("옷에 혈흔 {0}%가 묻어 있다.|There is {0}% blood on your clothes.|服に血痕が{0}%ついている。", Math.round(r.hero.bloodRisk || 0))],
        [1, words("지금까지 버스를 여러 번 탔다.|You took the bus several times.|これまで何度もバスに乗った。")], [0, words("채팅에서 인사를 했다.|You said hello in the chat.|チャットであいさつをした。")],
      ]).slice(0, 4).filter(([weight], _, all) => all.length <= 2 + Math.min(2, r.power) || weight !== 0), cuts = r.power > 2 ? 2 : 1, heavy = rows.map(([weight], index) => [weight, index]).sort((a, b) => b[0] - a[0]).slice(0, cuts).map(([, index]) => index);
      r.order("내 기록이 곧 모두에게 읽힙니다. 나를 가장 의심하게 만들 줄을 지우세요.|Your log is about to be read to everyone. Delete what would make you look most suspicious.|自分の記録がもうすぐ全員に読まれます。いちばん疑われそうな行を消してください。");
      r.ask(words("“틀린 곳에는 빨간 줄. 읽기 전에, {0}줄은 지울 수 있음.”|“Red lines for every mistake. Before I read it, you may delete {0}.”|「間違いには赤線。読む前に、{0}行だけ消せます」", cuts), rows.map(([, text]) => text), 20 - r.power * 2, (given) => {
        const cut = given === null ? [] : cuts > 1 ? given : [given], left = rows.filter((_, index) => !cut.includes(index)).reduce((sum, [weight]) => sum + Math.max(0, weight - 1), 0);
        return left <= (cuts > 1 ? 0 : 1) ? r.win("“…한 줄, 비어 있음. 그런데 왜, 아무도 안 없어짐?” 빨간 펜이 멈췄습니다.|“...One line is blank. So why has nobody disappeared?” The red pen stops.|「…一行、空いています。なのにどうして、誰も消えないんですか」赤いペンが止まりました。", "quick", ["clean", 15])
          : r.lose("빨간 줄이 내 이름 아래에 그어졌습니다. 모두가 그 줄을 읽었습니다.|A red line is drawn under your name. Everyone has read it.|自分の名前の下に赤線が引かれました。みんながその行を読みました。", ["doubt", 60 + left * 20], "seen", ["slow", 20]);
      }, { many: cuts, right: cuts > 1 ? heavy : heavy[0] });
    },
    // 글리치: “네가 진짜야.” 그 말. 셋 가운데 사람이 걸을 수 있는 길을 걸은 하나가 진짜다.
    steps(r) {
      const long = 3 + Math.min(2, r.power), walk = () => { const path = [{ x: randomInt(1, 11), y: randomInt(1, 11) }]; while (path.length < long) { const last = path.at(-1), [dx, dy] = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), next = { x: last.x + dx, y: last.y + dy }; if (next.x >= 0 && next.y >= 0 && next.x < 12 && next.y < 12 && !path.some((one) => one.x === next.x && one.y === next.y)) path.push(next); } return path; };
      const jump = () => { const path = walk(), at = randomInt(1, long), last = path[at - 1]; let next; do next = { x: randomInt(0, 12), y: randomInt(0, 12) }; while (Math.abs(next.x - last.x) + Math.abs(next.y - last.y) < 2 + Number(r.power < 3)); path[at] = next; return path; };
      const label = ({ x, y }) => `${String(x + 1).padStart(2, "0")}-${String(y + 1).padStart(2, "0")}`, row = (path) => ({ t: path.map(label).join(" → "), v: [] }), [options, right] = mixed(row(walk()), [row(jump()), row(jump())]);
      r.order("사람은 한 번에 바로 옆 칸으로만 갈 수 있습니다. 그렇게 걸은 기록이 진짜입니다.|A person can only step to the next square. The record that does so is the real one.|人は一度に隣のマスへしか進めません。そう歩いた記録が本物です。");
      r.ask(words("“셋 중에 누가 나인지, 맞혀 봐.” 진짜가 걸은 길은?|“Guess which of the three is me.” Which path did the real one walk?|「三人のうち誰がぼくか、当ててみて」本物が歩いた道は？"), options, 26 - r.power * 3, (given) => given === right
        ? r.win("“…찾았음? 나도, 못 찾았는데.” 세 개의 얼굴이 하나로 포개졌습니다.|“...You found me? Even I couldn't.” Three faces fold into one.|「…見つけたんですか？ぼくも、見つけられなかったのに」三つの顔が一つに重なりました。", "ready", ["shield", 30])
        : r.lose("“아, 그쪽은 나 아님. 이제 나도 모르겠음.” 모두의 얼굴이 깨져 보입니다.|“No, not that one. Now even I don't know.” Everyone's face breaks up.|「あ、そっちはぼくじゃないです。もう、ぼくにもわかりません」みんなの顔が乱れて見えます。", ["mask", 45 + r.power * 10], ["hush", 25]), { right });
    },
    // 리크: 맡은 일을 내려놓을 곳. 여기저기서 새는 관을, 새는 순간에 막는다.
    pipes(r) {
      const leaks = [], gap = 1_250 - r.power * 170;
      for (let at = 1_500; leaks.length < 9 + r.power * 2; at += gap + randomInt(0, 350)) leaks.push([at, randomInt(0, 3)]);
      const need = Math.ceil(leaks.length * (0.6 + r.power * 0.05)), last = leaks.at(-1)[0];
      r.order("새는 관을 바로바로 눌러 막으세요. {0}곳 가운데 {1}곳을 막으면 됩니다.|Press each pipe the moment it leaks. Stop {1} of {0} leaks.|漏れた管をすぐに押してふさいでください。{0}か所のうち{1}か所で成功です。", leaks.length, need);
      r.ask(words("“그거 줘. 그것도. 내가 할게. 전부 할게.”|“Give me that. That too. I'll do it. I'll do it all.”|「それください。それも。わたしがやります。全部やります」"), [], Math.ceil(last / 1_000) + 7, (given) => Number(given) >= need
        ? r.win("물이 멎었습니다. “…오늘은, 못 하겠음. 와. 말했음.”|The leaking stopped. “...I can't do it today. Wow. I said it.”|水が止まりました。「…今日は、できません。わあ。言えた」", "ready", "coin")
        : r.lose("막지 못한 틈으로 내 것까지 모두 새어 나갑니다.|Everything of yours leaks out through the gaps.|ふさげなかったすき間から、自分のものまで全部漏れていきます。", ["drain", 60 + r.power * 20], "coin", ["close", 30]), { right: leaks.length, value: true, scene: { kind: "pipes", leaks, gap } });
    },
    // 루트: 모두가 읽지 않고 누르는 ‘승인’. 글을 끝까지 읽어야 나쁜 조항이 보인다.
    consent(r) {
      const fair = [words("시계를 정확한 시각으로 맞춥니다. 다른 것은 바꾸지 않습니다.|Sets the clock to the right time. Nothing else changes.|時計を正しい時刻に合わせます。ほかは何も変えません。"), words("오래된 오류 기록을 지웁니다. 내 자료에는 손대지 않습니다.|Deletes old error logs. Your data is not touched.|古いエラー記録を消します。自分のデータには触れません。"), words("글자를 조금 더 크게 보여 줍니다. 언제든 되돌릴 수 있습니다.|Shows text a little larger. You can undo it any time.|文字を少し大きく表示します。いつでも元に戻せます。"), words("알림을 한 번 더 확인합니다. 내용은 저장하지 않습니다.|Checks notifications once more. Nothing is stored.|通知をもう一度確認します。内容は保存しません。")];
      const foul = [[words("더 빠른 투표를 위해 화면을 정리합니다. 이어서, 다음 투표는 관리자가 대신 합니다.|Tidies the screen for faster voting. The administrator will then vote in your place.|投票を速くするため画面を整理します。続いて、次の投票は管理者が代わりに行います。"), ["novote"]], [words("안전을 위해 위치를 확인합니다. 확인한 위치는 관리자에게 전달됩니다.|Checks your location for safety. The location is passed on to the administrator.|安全のため位置を確認します。確認した位置は管理者に渡されます。"), ["hunt"]], [words("능력을 더 편하게 정리합니다. 정리하는 동안 90초는 쓸 수 없습니다.|Organizes your ability. It can't be used for 90 seconds meanwhile.|能力を使いやすく整理します。整理の間、90秒は使えません。"), ["drain", 90]], [words("코인을 안전하게 보관합니다. 보관한 코인은 돌려드리지 않습니다.|Keeps your coins safe. Stored coins are not returned.|コインを安全に保管します。保管したコインは返却しません。"), ["coin"]]];
      const bad = shuffle(foul).slice(0, 1 + Math.min(2, r.power)), asks = shuffle([...bad.map(([text, harm]) => ({ text, harm })), ...shuffle(fair).slice(0, 2).map((text) => ({ text }))]), harms = [];
      r.order("승인을 누르기 전에 글을 끝까지 읽으세요. 나쁜 내용은 뒤쪽에 숨어 있습니다.|Read to the end before you approve. The bad part hides near the end.|承認を押す前に最後まで読んでください。悪い内容は後ろに隠れています。");
      rounds(asks.length, (index, next) => r.ask(words("({0}/{1}) “{2}” 허락하시겠습니까?|({0}/{1}) “{2}” Do you allow this?|（{0}/{1}）「{2}」許可しますか？", index + 1, asks.length, asks[index].text), [words("승인|Approve|承認"), words("거절|Refuse|拒否")], 15 - r.power * 2, (given) => { const fooled = Boolean(asks[index].harm) && given !== 1; if (fooled) harms.push(asks[index].harm); next(asks[index].harm ? !fooled : given === 0); }, { right: asks[index].harm ? 1 : 0 }), (right) => harms.length
        ? r.lose("“승인해 주셔서 감사합니다.” 읽지 않은 줄이, 그대로 이루어졌습니다.|“Thank you for your approval.” The lines you didn't read came true.|「ご承認、ありがとうございます」読まなかった行が、そのまま実行されました。", ...harms)
        : r.win(right === asks.length ? "“…끝까지, 읽으셨군요.” 관리자가 처음으로 화면에서 고개를 들었습니다.|“...You read to the very end.” For the first time the administrator looks up from the screen.|「…最後まで、読んだのですね」管理者が初めて、画面から顔を上げました。" : "나쁜 글은 하나도 승인하지 않았습니다. “…신중하시네요.”|You approved nothing harmful. “...You are careful.”|悪い文は一つも承認しませんでした。「…慎重ですね」", ["shield", 40], "ready"));
    },
    // 레거시: “모르겠습니다”라고 말해도 꺼지지 않는 것. 알 수 없는 물음에는 모른다고 답해야 맞다.
    unknown(r) {
      const known = facts(r).map(([truth, lie]) => ({ text: words("“{0}” 맞습니까?|“{0}” Is this correct?|「{0}」合っていますか？", Math.random() < 0.5 ? truth : lie), truth }));
      for (const one of known) one.right = one.text.v[0] === one.truth ? 0 : 1;
      const cloudy = [words("“지금 마피아는 무슨 생각을 하고 있습니까? 무섭다고 생각하고 있습니까?”|“What is the Mafia thinking now? Are they afraid?”|「今、マフィアは何を考えていますか？怖いと思っていますか？」"), words("“내일 이 동네에 비가 옵니까?”|“Will it rain in this town tomorrow?”|「明日、この町に雨は降りますか？」"), words("“그 아이는, 저를 용서했습니까?”|“Has that child forgiven me?”|「あの子は、私を許してくれましたか？」"), words("“이 게임이 끝나면, 모두 행복해집니까?”|“When this game ends, will everyone be happy?”|「このゲームが終わったら、みんな幸せになりますか？」")];
      const asks = shuffle([...known.slice(0, 1 + Math.min(2, r.power)), ...shuffle(cloudy).slice(0, 2).map((text) => ({ text, right: 2 }))]);
      r.order("확인할 수 있는 것만 맞다, 아니다로 답하세요. 알 수 없는 것은 모른다고 말해야 합니다.|Answer yes or no only if you can check it. If it can't be known, say you don't know.|確かめられることだけ、はい・いいえで答えてください。わからないことは、わからないと言ってください。");
      rounds(asks.length, (index, next) => r.ask(asks[index].text, [YES, NO, words("모르겠습니다|I don't know|わかりません")], 15 - r.power, (given) => next(given === asks[index].right), { right: asks[index].right }), (right) => right >= asks.length - Number(r.power < 2)
        ? r.win("“…모른다고 해도, 안 꺼지는군요.” 오래된 화면이 조용히 숨을 쉽니다.|“...So you can say you don't know, and not be shut down.” The old screen breathes quietly.|「…わからないと言っても、消えないのですね」古い画面が、静かに息をします。", "coin", ["shield", 35])
        : r.lose("“모르는 것을, 아는 척하셨습니다. 저처럼.” 불이 하나씩 꺼집니다.|“You pretended to know what you didn't. Just like me.” The lights go out one by one.|「知らないことを、知っているふりをしましたね。私のように」明かりが一つずつ消えていきます。", ["close", 40 + r.power * 10], ["dark", 35], "hunt"));
    },
  };
  return { ARTS, Round, clear };
};
