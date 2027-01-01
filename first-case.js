"use strict";

// 1편의 시작. 처음 온 사람이 "내가 왜 이 일을 하는지"부터 겪는다.
// 내가 범인으로 몰리고 → 기록이 나를 살려 주고 → 그때 그곳에 있던 진짜 범인을 찾으러 간다.
// 기록을 찾아보는 방법은 스타일마다 다른 놀이다. 틀리는 답은 없고, 만지면 앞으로 나아간다.
// 글은 "한국어|영어|일본어" 순서다. 역삼동 같은 이름은 화면에 나올 때 그 세계의 이름으로 바뀐다(worlds.js).
(function attach(root) {
  // [누가, 표정, 말]. n 은 이야기, h 는 나, f 는 친구.
  const OPENING = {
    classic: {
      before: [
        ["n", "밤 9시, 비 오는 편의점 앞. 점원이 우산을 건네며 웃었다. “내일 돌려주세요.”|9 p.m., rain outside the corner store. The clerk handed me an umbrella and smiled. “Give it back tomorrow.”|夜9時、雨のコンビニ前。店員が傘を差し出して笑った。「明日返してください」"],
        ["n", "그날 밤, 편의점 손님 피코가 쓰러진 채 발견됐다. 그리고 모두가 나를 돌아봤다.|That night, Pico, a customer from the store, was found on the ground. And everyone turned to look at me.|その夜、コンビニの客のピコが倒れているのが見つかった。そして全員が私を見た。"],
        ["n", "“그 시간에 비를 맞고 돌아다닌 사람, 저 형사잖아요.”|“That detective was the one out in the rain at that hour.”|「あの時間に雨の中を歩いてたの、あの刑事さんですよね」"],
        ["h", "firm", "아니요. 저는 그때 도곡동에 있었어요. 적어 뒀거든요.|No. I was in Dogok at that time. I wrote it down.|いいえ。私はその時、トゴク洞にいました。書いてあります。"],
        ["f", "worry", "죄송합니다! 신입 형사 유즈입니다! 버스 카드에는 언제 어디서 내렸는지 다 남습니다!|I'm so sorry! I'm Yuzu, the new detective! Bus cards record when and where you got off!|すみません！新人刑事のユズです！バスのカードには、いつどこで降りたか全部残ります！"],
      ],
      goal: "카드를 뒤집어, 9시에 누가 어디 있었는지 보세요|Flip the cards to see who was where at 9|カードをめくって、9時に誰がどこにいたか見てください",
      after: [
        ["f", "happy", "보십시오! 선배는 도곡동이었습니다! …죄송합니다. 너무 크게 말했습니다.|Look! You were in Dogok! ...Sorry. That was too loud.|見てください！先輩はトゴク洞でした！…すみません。声が大きすぎました。"],
        ["f", "firm", "그런데 메이벨 씨는… 피코 씨가 쓰러진 역삼동에 있었습니다.|But Mabel... was in Yeoksam, right where Pico fell.|でもメイベルさんは…ピコさんが倒れたヨクサム洞にいました。"],
        ["h", "firm", "21시, 역삼동, 메이벨. 적었어. 이제 직접 확인하러 가자.|9 p.m., Yeoksam, Mabel. Written down. Now let's go check it ourselves.|21時、ヨクサム洞、メイベル。書いた。じゃあ、直接たしかめに行こう。"],
      ],
      end: [
        ["n", "빌린 우산은 현관 우산꽂이에 꽂아 두었다. 내일 돌려주면 된다.|I put the borrowed umbrella in the stand by the door. I could return it tomorrow.|借りた傘は玄関の傘立てに立てておいた。明日返せばいい。"],
        ["f", "worry", "선배… 본 사람들이 다 같은 말을 합니다. ‘검은 우산을 봤다’고요.|Everyone who saw it says the same thing. “I saw a black umbrella.”|先輩…見た人がみんな同じことを言うんです。「黒い傘を見た」って。"],
      ],
    },
    horror: {
      before: [
        ["n", "산장에 모인 손님은 일곱. 종이 아홉 번 울리고, 촛불이 모두 꺼졌다.|Seven guests at the lodge. The bell rang nine times, and every candle went out.|山荘に集まったお客は七人。鐘が九回鳴り、ろうそくが全部消えた。"],
        ["n", "다시 불을 켰을 때, 아랫마을의 피코가 문 앞에 쓰러져 있었다. 그리고 내 손에는 흙이 묻어 있었다.|When the light returned, Pico from the village lay at the door. And there was dirt on my hands.|明かりが戻ると、ふもとの村のピコが扉の前に倒れていた。そして私の手には、土がついていた。"],
        ["n", "손님들은 문을 잠갔다. 아무도 내 손을 보지 않았다. 내 얼굴도 보지 않았다.|The guests locked the door. No one looked at my hands. No one looked at my face, either.|お客たちは扉に鍵をかけた。誰も私の手を見なかった。顔も、見なかった。"],
        ["h", "worry", "저는 도곡동에 있었어요. 발자국을 보면 알 거예요.|I was in Dogok. The footprints will show it.|私はトゴク洞にいました。足あとを見れば、わかるはずです。"],
        ["a", "normal", "손전등 여기 있어. 바닥은 거짓말을 안 해.|Here's a flashlight. The floor doesn't lie.|懐中電灯だよ。床は、嘘をつかない。"],
      ],
      goal: "빛을 움직여 발자국을 찾으세요|Move the light to find the footprints|光を動かして足あとを探してください",
      after: [
        ["a", "smile", "봐, 네 발자국은 도곡동에서 왔어. 네가 한 일이 아니야.|See? Your footprints came from Dogok. You didn't do it.|ほら、君の足あとはトゴク洞から来てる。君がやったんじゃない。"],
        ["a", "worry", "저 붉은 흙은 역삼동 흙이야. 피코가 쓰러진 곳. 신발 주인은… 메이벨.|That red dirt is from Yeoksam, where Pico fell. The shoes are... Mabel's.|あの赤い土はヨクサム洞の土。ピコが倒れた所だ。靴の主は…メイベル。"],
        ["h", "firm", "촛불이 다 타기 전에 찾아요.|Let's find Mabel before the candles burn out.|ろうそくが燃え尽きる前に、見つけましょう。"],
      ],
      end: [
        ["n", "메이벨은 붙잡혔다. 손님들은 말없이 방으로 올라갔다.|Mabel was caught. The guests went up to their rooms without a word.|メイベルは捕まった。お客たちは黙って部屋へ上がっていった。"],
        ["n", "식탁에는 찻잔이 여덟 개 남았다. 손님은 일곱 명인데.|Eight teacups were left on the table. There were only seven guests.|テーブルにはカップが八つ残った。お客は七人なのに。"],
      ],
    },
    pink: {
      before: [
        ["n", "오늘은 피코의 생일. 삼 단 딸기 케이크가 역삼동에 놓였다. 나는 사진을 마흔 장 찍었다.|Today is Pico's birthday. A three-layer strawberry cake waited in Yeoksam. I took forty photos.|今日はピコの誕生日。三段のいちごケーキがヨクサム洞に置かれた。私は写真を四十枚撮った。"],
        ["n", "종이 아홉 번 울리자, 케이크도 왕관도 사라졌다. 피코는 엉엉 울었다.|The bell rang nine times, and the cake and the crown were gone. Pico burst into tears.|鐘が九回鳴ると、ケーキも冠も消えた。ピコはわんわん泣いた。"],
        ["n", "그런데 내 볼에 크림이 묻어 있었다. 모두가 나를 빤히 봤다. 아무도 웃지 않았다.|And there was cream on my cheek. Everyone stared at me. No one was smiling.|なのに私のほっぺに、クリームがついていた。みんながじっと見た。誰も笑っていなかった。"],
        ["h", "worry", "이건 도곡동에서 먹은 간식이다! 미워하지 마라!|This is from my snack in Dogok! Please don't hate me!|これはトゴク洞で食べたおやつだ！嫌いにならないで！"],
        ["f", "happy", "쿠키 부스러기가 떨어져 있다! 따라가 보자!|There are cookie crumbs here! Let's follow them!|クッキーのかけらが落ちてる！たどってみよう！"],
      ],
      goal: "부스러기를 하나씩 눌러 따라가 보세요|Tap the crumbs one by one and follow them|かけらを一つずつ押してたどってください",
      after: [
        ["f", "happy", "네 자리는 도곡동 간식뿐이다. 모모는 아니다!|Your seat only has snacks from Dogok. It wasn't Momo!|モモの席はトゴク洞のおやつだけだ。モモじゃない！"],
        ["f", "firm", "부스러기는 메이벨 자리에서 끝났다! 역삼동에 있던 사람이다!|The trail ends with Mabel, who was in Yeoksam!|かけらはメイベルの席で終わってる！ヨクサム洞にいた人だ！"],
        ["h", "firm", "피코의 왕관, 내가 꼭 찾아 준다!|I'll get Pico's crown back!|ピコの冠、私が必ず取り返す！"],
      ],
      end: [
        ["n", "왕관을 돌려주자 피코가 활짝 웃었다. 모두가 손뼉을 쳤다. 나는 그제야 숨을 쉬었다.|Pico beamed when the crown came back. Everyone clapped. Only then could I breathe.|冠を返すと、ピコがにっこり笑った。みんなが拍手した。私はやっと、息ができた。"],
        ["n", "그런데 창밖에, 까만 솜사탕이 하나 떠 있었다. 실 한 가닥이 누군가를 찾는 것처럼 흔들렸다.|But outside the window, a single black cotton candy was floating. One thread swayed, as if searching for someone.|でも窓の外に、黒いわたあめが一つ浮かんでいた。糸が一本、誰かを探すみたいに揺れていた。"],
      ],
    },
    cyber: {
      before: [
        ["n", "21시 정각. 옆방에 사는 피코의 신호가 역삼동에서 끊겼다.|21:00 sharp. The signal of Pico, who lives next door, went dead in Yeoksam.|21時ちょうど。隣の部屋のピコの信号が、ヨクサム洞で途切れた。"],
        ["n", "3초 뒤, 도시의 모든 화면에 내 얼굴이 떴다. ‘용의자’. 10분 뒤 내 신분이 지워진다.|Three seconds later, my face was on every screen in the city. SUSPECT. In ten minutes my identity gets wiped.|3秒後、街じゅうの画面に私の顔が映った。「容疑者」。10分後、私の身分は消される。"],
        ["n", "지워지면, 나는 처음부터 없던 사람이 된다.|Once wiped, I will be someone who never existed.|消えれば、私は最初からいなかった人になる。"],
        ["h", "firm", "나는 도곡동에 있었어. 팔에 적어 뒀으니까, 확실해.|I was in Dogok. I wrote it on my arm, so I'm sure.|私はトゴク洞にいた。腕に書いておいたから、確かだ。"],
        ["f", "firm", "기억 말고 로그를 보자! 21시에 멈춰!|Forget memory, check the log! Stop at 21:00!|記憶じゃなくてログを見よう！21時で止めて！"],
      ],
      goal: "막대를 끌어 21:00으로 되감으세요|Drag the bar back to 21:00|バーを動かして21:00まで巻き戻してください",
      after: [
        ["f", "happy", "21시, 레이는 도곡동! 용의자 해제, 삭제 취소!|21:00, Rei was in Dogok! Suspect status cleared, wipe cancelled!|21時、レイはトゴク洞！容疑者解除、消去は中止！"],
        ["a", "firm", "그 시각 역삼동에 있던 신호는 하나뿐이다. 메이벨.|Only one other signal was in Yeoksam at that moment. Mabel.|その時刻、ヨクサム洞にいた信号は一つだけ。メイベルだ。"],
        ["h", "firm", "내 이름을 쓴 값, 받으러 가자.|Let's go collect for the use of my name.|私の名前を使った代金、もらいに行こう。"],
      ],
      end: [
        ["n", "메이벨의 접속이 끊기고, 거리의 화면에서 내 얼굴이 사라졌다.|Mabel's connection dropped, and my face vanished from the streets.|メイベルの接続が切れ、街の画面から私の顔が消えた。"],
        ["n", "마지막 로그에 한 글자가 남아 있었다. ∅. 새벽 두 시. 내가 자고 있던 시각이다.|One character remained in the last log. ∅. Two in the morning. I was asleep then.|最後のログに一文字だけ残っていた。∅。午前二時。私が眠っていた時刻だ。"],
      ],
    },
    dungeon: {
      before: [
        ["n", "아홉 번째 종이 울린 직후, 짐꾼 피코가 역삼동 층계에서 쓰러졌다.|Right after the ninth bell, Pico the porter fell on the stairs of Yeoksam.|九つ目の鐘が鳴った直後、荷運びのピコがヨクサム洞の階段で倒れた。"],
        ["n", "“봤어. 카이였어. 왼손으로 문을 열고 들어갔어.” 헤디가 나를 가리켰다.|“I saw it. It was Kai. He opened the door with his left hand and went in.” Hedy pointed at me.|「見たの。カイだった。左手で扉を開けて入っていった」ヘディが私を指した。"],
        ["h", "worry", "저는 도곡동에서 지도를 그리고 있었어요! …괜찮아요, 믿기 어려우시죠!|I was in Dogok, drawing my map! ...It's fine, I know it's hard to believe!|トゴク洞で地図を描いてました！…大丈夫です、信じにくいですよね！"],
        ["f", "think", "저 녀석, 문은 늘 오른손으로 열어. …발자취를 보자. 얼굴은 훔쳐도, 그건 못 훔쳐.|That one always opens doors with the right hand. ...Check the footprints. You can steal a face, but not those.|あいつ、扉はいつも右手で開ける。…足あとを見よう。顔は盗めても、それは盗めない。"],
      ],
      goal: "문을 열어, 종이 울릴 때 누가 있었는지 보세요|Open the doors to see who was there when the bell rang|扉を開けて、鐘が鳴った時に誰がいたか見てください",
      after: [
        ["f", "normal", "종이 울릴 때 네 발자취는 도곡동. 이제 됐어, 꼴찌.|When the bell rang, your footprints were in Dogok. You're clear, last place.|鐘が鳴った時、あんたの足あとはトゴク洞。もういいよ、最下位。"],
        ["f", "firm", "역삼동에 있던 건 메이벨뿐이야.|Only Mabel was in Yeoksam.|ヨクサム洞にいたのはメイベルだけ。"],
        ["h", "firm", "제 얼굴, 돌려받으러 가요!|Let's go get my face back!|私の顔、返してもらいに行きましょう！"],
      ],
      end: [
        ["n", "메이벨의 얼굴이 촛농처럼 흘러내렸다. 그 아래에는, 아무 얼굴도 없었다.|Mabel's face ran down like candle wax. Beneath it, there was no face at all.|メイベルの顔がろうのように流れ落ちた。その下には、何の顔もなかった。"],
        ["n", "나는 그날 본 것을 전부 지도 뒤에 그려 두었다. 문고리에 묻은, 왼손의 자국까지.|I drew everything I saw that day on the back of my map. Even the mark of a left hand on the door handle.|その日見たものを、全部地図の裏に描いておいた。取っ手についた、左手のあとまで。"],
      ],
    },
    pirate: {
      before: [
        ["n", "첫 항해 사흘째. 나를 배에 태워 준 피코가 역삼동 앞에서 사라졌다.|Day three of my first voyage. Pico, who got me aboard, vanished off Yeoksam.|初航海の3日目。私を船に乗せてくれたピコが、ヨクサム洞の沖で消えた。"],
        ["n", "모두가 제일 만만한 신참을 골랐다. 나는 지금 널빤지 끝에 서 있다.|They picked the easiest target, the rookie. Now I'm standing at the end of the plank.|みんなは一番弱い新入りを選んだ。私は今、板の先に立っている。"],
        ["n", "발밑에서 상어가 돈다. “마지막으로 할 말 있나?”|Sharks circle below. “Any last words?”|足元でサメが回る。「最後に言うことは？」"],
        ["h", "worry", "아홉 번째 종이 칠 때 난 도곡동에 있었어!|When the ninth bell rang, I was at Dogok!|9つ目の鐘の時、私はトゴク洞にいた！"],
        ["f", "firm", "잠깐, 밀지 마! 해도에 뱃길이 다 남아 있어!|Wait, don't push! Every route is on the chart!|待って、押さないで！海図に航路が全部残ってる！"],
      ],
      goal: "배를 눌러 뱃길을 따라가 보세요|Tap a ship to follow its route|船を押して航路をたどってください",
      after: [
        ["f", "happy", "봐, 도곡동이잖아! 얼른 내려와, 떨어지겠어!|Look, Dogok! Now get down before you fall!|ほら、トゴク洞！早く降りて、落ちちゃう！"],
        ["f", "firm", "그때 역삼동으로 간 배는 하나뿐이야. 메이벨.|Only one ship went to Yeoksam then. Mabel's.|その時ヨクサム洞へ行った船は一隻だけ。メイベル。"],
        ["h", "firm", "날 상어 밥으로 만들 뻔했겠다? 잡으러 가자!|So he nearly made me shark food? Let's get him!|危うくサメのエサだったじゃない？捕まえに行こう！"],
      ],
      end: [
        ["n", "메이벨의 주머니에서 검은 천 조각이 나왔다. 돛을 찢은 조각이었다.|A scrap of black cloth fell from Mabel's pocket. A piece of a sail.|メイベルのポケットから黒い布切れが出てきた。帆の切れ端だった。"],
        ["n", "겁먹은 선장은 그날 밤 작은 배로 달아났다. 선원들은 남은 모자를 내 머리에 씌웠다.|That night the scared captain fled in a rowboat. The crew put the hat left behind on my head.|怖くなった船長はその夜、小舟で逃げた。船員たちは残された帽子を私の頭にかぶせた。"],
        ["f", "firm", "검은 돛… 전설이 아니었네. 어때, 새 선장. 끝까지 쫓아가 볼래?|Black sails... so the legend is real. Well, new captain? Shall we chase it to the end?|黒い帆…伝説じゃなかったのね。どう、新しい船長。最後まで追ってみる？"],
      ],
    },
    space: {
      before: [
        ["n", "21시. 기관사 피코의 심장 신호가 역삼동에서 멈췄다.|21:00. The heartbeat of Pico, the engineer, stopped in Yeoksam.|21時。機関士ピコの心拍が、ヨクサム洞で止まった。"],
        ["n", "함선이 나를 ‘위험’으로 표시했다. 5분 뒤, 내 방의 산소가 끊긴다.|The ship marked me as DANGER. In five minutes, the oxygen in my room will be cut.|艦が私を「危険」と表示した。5分後、私の部屋の酸素が切れる。"],
        ["h", "think", "또 이 순서구나. …이번에는, 스캐너부터 돌린다.|This order again. ...This time, I start with the scanner.|またこの順番か。…今度は、スキャナーから動かす。"],
        ["f", "worry", "토키! 단추 꾹 누르고 있어! 꾹! 나 조용히 할게! …못 하겠어!|Toki! Hold the button down! Keep holding! I'll be quiet! ...I can't do it!|トキ！ボタン、ぎゅーっと押してて！ぎゅーっと！私、静かにする！…無理！"],
      ],
      goal: "[스캔]을 누르고 있으세요|Hold down [Scan]|[スキャン]を押し続けてください",
      after: [
        ["f", "happy", "도곡동에 토키 심장! 뛴다! 산소 안 끊겨!|Toki's heart is in Dogok! It's beating! No one's cutting the oxygen!|トゴク洞にトキの心臓！動いてる！酸素、切れないよ！"],
        ["a", "firm", "피코가 멈춘 역삼동에, 심장 소리가 하나 더 있었어. 메이벨이야.|There was one more heartbeat in Yeoksam where Pico stopped. It's Mabel.|ピコが止まったヨクサム洞に、心臓の音がもう一つあった。メイベルだよ。"],
        ["h", "firm", "알았어. …순서가, 하나 바뀌었네.|Got it. ...The order has changed by one.|わかった。…順番が、一つ変わったね。"],
      ],
      end: [
        ["n", "메이벨이 격리실로 들어가자 경보가 꺼졌다.|When Mabel entered the isolation room, the alarm went quiet.|メイベルが隔離室に入ると、警報が消えた。"],
        ["n", "나는 식탁으로 돌아왔다. 수프는 아직 따뜻했다. 시계는, 07시 43분이었다.|I went back to the table. The soup was still warm. The clock read 07:43.|私はテーブルに戻った。スープはまだ温かかった。時計は、07時43分だった。"],
      ],
    },
    dev: {
      before: [
        ["n", "21:00. 서비스가 죽었다. 옆자리 피코의 계정도 역삼동에서 끊겼다.|21:00. The service died. Pico, at the next desk, was cut off in Yeoksam.|21:00。サービスが落ちた。隣の席のピコのアカウントも、ヨクサム洞で切れた。"],
        ["n", "로그에 남은 이름은 나. 내일 아침이면, 입사 3주 만에 내 자리가 없어진다.|The name in the log is mine. By tomorrow morning, three weeks into the job, my desk will be gone.|ログに残った名前は僕。明日の朝には、入社三週間で席がなくなる。"],
        ["h", "worry", "(여기서 뭐라고 해야 하지.) …일단, 기록부터 볼까요?|(What am I supposed to say here?) ...Shall we start with the records?|（ここ、何て言えばいいんだ。）…とりあえず、記録から見ますか？"],
        ["f", "surprise", "기록부터! 역시 신 님! 저도 그 말 하려고 했어요! 명령어 네 줄이에요!|The records! Shin, you're brilliant! I was about to say the same! Just four commands!|記録から！さすがシンさん！私もそう言おうとしてました！コマンド四行です！"],
      ],
      goal: "명령어를 눌러 21:00의 기록을 확인할 것|Tap the commands to check the 21:00 records|コマンドを押して21:00の記録を確認すること",
      after: [
        ["f", "happy", "신 님은 도곡동! 무죄! 전설은 무죄!|Shin was in Dogok! Not guilty! The legend is not guilty!|シンさんはトゴク洞！無罪！伝説は無罪！"],
        ["a", "normal", "피코 씨가 끊긴 역삼동에 있던 사람은, 메이벨 씨 한 명입니다.|The only person in Yeoksam where Pico was cut off is Mabel.|ピコさんが切れたヨクサム洞にいたのは、メイベルさん一人です。"],
        ["h", "normal", "…제가 하려던 말입니다.|...Exactly what I was going to say.|…僕が言おうとしてたことです。"],
      ],
      end: [
        ["n", "메이벨의 권한이 사라지자 서비스가 다시 살아났다. 모두가 나에게 박수를 쳤다. 나는 아무것도 하지 않았다.|Mabel's access was revoked and the service came back. Everyone applauded me. I hadn't done a thing.|メイベルの権限が消えると、サービスが復活した。みんなが僕に拍手をした。僕は何もしていなかった。"],
        ["n", "기록 맨 아래에, 새 줄이 하나 올라왔다. ‘수고하셨어요 ★’|One new line appeared at the bottom of the log. “Great work ★”|記録のいちばん下に、新しい行が一つ増えた。「お疲れさまでした★」"],
      ],
    },
  };
  // 그 시각에 있던 곳. 배우기(tutorial.js)의 기록과 같다. 마지막 사람이 사건이 난 곳에 있었다.
  const PEOPLE = [["", "도곡동|Dogok|トゴク洞"], ["팔레|Palle|パレ", "삼성동|Samseong|サムソン洞"], ["헤디|Hedy|ヘディ", "대치동|Daechi|テチ洞"], ["메이벨|Mabel|メイベル", "역삼동|Yeoksam|ヨクサム洞"]];
  const WORDS = { me: "나|Me|私", next: "계속|Continue|続ける", scan: "스캔|Scan|スキャン", card: "버스 카드|Bus card|バスカード", here: "사건이 난 곳|Where it happened|事件の場所" };
  root.FIRST_CASE = { OPENING, PEOPLE, WORDS };
  if (typeof document === "undefined") { if (typeof module === "object") module.exports = root.FIRST_CASE; return; }

  /* ---------- 놀이 여덟 가지 ---------- */

  const make = (tag, name, html = "") => Object.assign(document.createElement(tag), { className: name, innerHTML: html });
  const button = (name, html) => Object.assign(make("button", name, html), { type: "button" });
  const PLAYS = {
    // 버스 카드 네 장을 뒤집는다.
    classic({ stage, people, found, word }) {
      stage.append(...people.map((person, index) => {
        const card = button("case-card", `<span class="case-card-front"><i></i>${word("card")}<b>${person.name}</b></span><span class="case-card-back"><b>${person.name}</b><time>21:00</time><strong>${person.place}</strong></span>`);
        card.addEventListener("click", () => { card.classList.add("is-open"); found(index); });
        return card;
      }));
    },
    // 어두운 방에서 빛이 닿은 발자국만 보인다.
    horror({ stage, people, found }) {
      const SPOTS = [[24, 66], [47, 28], [63, 72], [82, 36]], dark = make("div", "case-dark"), marks = people.map((person, index) => {
        const mark = button("case-foot", `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M14 26c-4-10 1-20 8-20s9 11 6 21-1 8-6 8-6-3-8-9zM17 39c5 2 9 1 11-1 1 7-1 12-6 12s-6-5-5-11zM35 32c-3-10-1-21 6-21s12 10 8 20-3 9-8 9-5-3-6-8zM35 43c2 2 7 3 11 1 1 6 0 11-5 11s-6-6-6-12z"/></svg><b>${person.name}</b><strong>${person.place}</strong>`);
        mark.style.left = `${SPOTS[index][0]}%`; mark.style.top = `${SPOTS[index][1]}%`;
        return mark;
      });
      stage.append(...marks, dark);
      const see = (index) => { marks[index].classList.add("is-open"); found(index); };
      const light = (x, y) => { dark.style.setProperty("--x", `${x}%`); dark.style.setProperty("--y", `${y}%`); SPOTS.forEach(([left, top], index) => { const box = stage.getBoundingClientRect(); if (Math.hypot((left - x) * box.width, (top - y) * box.height) < 7_500) see(index); }); };
      const move = (event) => { const box = stage.getBoundingClientRect(); light((event.clientX - box.left) / box.width * 100, (event.clientY - box.top) / box.height * 100); };
      stage.addEventListener("pointermove", move); stage.addEventListener("pointerdown", move);
      marks.forEach((mark, index) => mark.addEventListener("focus", () => { if (mark.matches(":focus-visible")) light(...SPOTS[index]); }));
      marks.forEach((mark, index) => mark.addEventListener("click", () => light(...SPOTS[index])));
      light(6, 12);
    },
    // 부스러기를 하나씩 따라가면 친구들 자리를 지난다.
    pink({ stage, people, found }) {
      const TRAIL = [[9, 60], [20, 38], [31, 62], [42, 36], [54, 60], [65, 36], [76, 60], [88, 40]];
      stage.append(make("span", "case-cake", '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 34h48v22H8z" fill="#fff"/><path d="M8 34h48v7q-4 6-8 0-4 6-8 0-4 6-8 0-4 6-8 0-4 6-8 0-4 6-8 0z" fill="#ff7db0"/><path d="M17 20h30v14H17z" fill="#ffd9e8"/><path d="M32 6q8 1 6 8-2 6-6 6t-6-6q-2-7 6-8z" fill="#f0305f"/><path d="M4 56h56v4H4z" fill="#e7b7cc"/></svg>'));
      const crumbs = TRAIL.map(([x, y], step) => {
        const crumb = button("case-crumb", '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 14q6-9 14-6t9 12-7 13-15-3-1-16z" fill="#d99a55" stroke="#9a5f2a" stroke-width="2"/><circle cx="17" cy="17" r="2.500" fill="#6b3d17"/><circle cx="24" cy="24" r="2.500" fill="#6b3d17"/></svg>');
        crumb.setAttribute("aria-label", `${step + 1} / ${TRAIL.length}`);
        crumb.style.left = `${x}%`; crumb.style.top = `${y}%`;
        crumb.addEventListener("click", () => {
          if (crumb.classList.contains("is-eaten")) return;
          crumb.classList.add("is-eaten");
          const index = step % 2 ? (step - 1) / 2 : -1;
          if (index >= 0) { const seat = make("span", `case-seat${index === 3 ? " is-end" : ""}`, `<b>${people[index].name}</b><strong>${people[index].place}</strong>`); seat.style.left = `${x}%`; seat.style.top = `${y}%`; stage.append(seat); found(index); }
          if (crumbs[step + 1]) { stage.append(crumbs[step + 1]); crumbs[step + 1].focus({ preventScroll: true }); }
        });
        return crumb;
      });
      stage.append(crumbs[0]);
    },
    // 시간을 되감으면 사람들이 그때 있던 곳으로 돌아간다.
    cyber({ stage, people, found, word }) {
      const AWAY = [[70, 26], [22, 74], [48, 82], [30, 24]], HOME = [[18, 36], [42, 62], [62, 34], [84, 62]];
      const map = make("div", "case-city"), clock = make("time", "case-clock"), dots = people.map((person, index) => make("span", `case-dot${index ? "" : " is-me"}`, `<i></i><b>${person.name}</b>`));
      map.append(...people.map((person, index) => { const block = make("span", `case-block${index === 3 ? " is-scene" : ""}`, `<strong>${person.place}</strong>${index === 3 ? `<small>${word("here")}</small>` : ""}`); block.style.left = `${HOME[index][0]}%`; block.style.top = `${HOME[index][1]}%`; return block; }), ...dots);
      const bar = Object.assign(make("input", "case-bar"), { type: "range", min: "0", max: "20", value: "20", step: "1" });
      let done = false;
      const draw = () => {
        const left = Number(bar.value), minutes = 21 * 60 + left;
        clock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
        bar.setAttribute("aria-valuetext", clock.textContent);
        dots.forEach((dot, index) => { const part = left / 20, sway = Math.sin(left * 0.9 + index * 2) * 7 * part; dot.style.left = `${HOME[index][0] + (AWAY[index][0] - HOME[index][0]) * part + sway}%`; dot.style.top = `${HOME[index][1] + (AWAY[index][1] - HOME[index][1]) * part}%`; });
        if (left || done) return;
        done = true; bar.disabled = true; stage.classList.add("is-locked");
        people.forEach((_, index) => found(index));
      };
      bar.addEventListener("input", draw);
      stage.append(map, clock, bar);
      draw();
    },
    // 문마다 다른 방. 연 문 안에 그때 있던 사람의 흔적이 있다.
    dungeon({ stage, people, found }) {
      stage.append(...[1, 0, 3, 2].map((index) => {
        const person = people[index], door = button("case-door", `<span class="case-room"><i></i><b>${person.name}</b></span><span class="case-leaf"></span><strong>${person.place}</strong>`);
        door.addEventListener("click", () => { door.classList.add("is-open"); found(index); });
        return door;
      }));
    },
    // 해도의 배를 누르면 지나간 뱃길이 그려진다.
    pirate({ stage, people, found, word }) {
      const ROUTES = ["M60 60C150 40 150 150 250 130S330 60 400 82", "M60 140C140 170 170 60 280 70S420 190 520 208", "M60 220C160 240 200 170 300 210S360 300 250 306", "M60 300C170 320 240 260 360 290S560 150 690 118"];
      const ISLES = [[400, 82], [520, 208], [250, 306], [690, 118]];
      stage.innerHTML = `<svg class="case-chart" viewBox="0 0 780 360" role="group">${ISLES.map(([x, y], index) => `<g class="case-isle${index === 3 ? " is-scene" : ""}" transform="translate(${x} ${y})"><path d="M-34 8q-6-22 16-24 8-14 24-6 22-4 26 14 10 14-10 20-30 10-50 2-8-2-6-6z"/>${index === 3 ? '<path class="case-cross" d="M-11-11l22 22m0-22l-22 22"/>' : ""}<text y="42">${people[index].place}</text>${index === 3 ? `<text class="case-small" y="64">${word("here")}</text>` : ""}</g>`).join("")}${ROUTES.map((d, index) => `<path class="case-route" d="${d}"/><g class="case-ship" role="button" tabindex="0" aria-label="${people[index].name}" transform="translate(60 ${60 + index * 80})"><circle r="30"/><path d="M-20 5h40l-7 13h-26zM-2 1v-24l17 20zM-5 1v-19L-18-1z"/><text y="36">${people[index].name}</text></g>`).join("")}</svg>`;
      const lines = [...stage.querySelectorAll(".case-route")], ships = [...stage.querySelectorAll(".case-ship")];
      ships.forEach((ship, index) => {
        const line = lines[index], long = line.getTotalLength();
        line.style.strokeDasharray = `0 ${long}`;
        const sail = () => {
          if (ship.classList.contains("is-gone")) return;
          ship.classList.add("is-gone");
          const from = performance.now(), time = FX.still ? 1 : 1_300, step = (now) => {
            const part = Math.min(1, (now - from) / time), spot = line.getPointAtLength(long * part), marks = [];
            for (let at = 0; at < long * part; at += 14) marks.push(8, 6);
            line.style.strokeDasharray = `${marks.join(" ")} 0 ${long}`;
            ship.setAttribute("transform", `translate(${spot.x} ${spot.y})`);
            if (part < 1) { if (stage.isConnected) requestAnimationFrame(step); return; }
            ship.classList.add("is-there"); found(index);
          };
          requestAnimationFrame(step);
        };
        ship.addEventListener("click", sail);
        ship.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); sail(); } });
      });
    },
    // 누르고 있는 동안 빛줄기가 층을 훑는다. 톡톡 눌러도 한 층씩 내려간다.
    space({ stage, people, found, word }) {
      const decks = [2, 0, 1, 3].map((index) => { const person = people[index], deck = make("div", `case-deck${index === 3 ? " is-scene" : ""}`, `<strong>${person.place}</strong><span><svg viewBox="0 0 120 30" aria-hidden="true"><path d="M0 16h34l6-10 9 22 8-18 5 6h58"/></svg><b>${person.name}</b></span>${index === 3 ? '<span class="is-lost"><svg viewBox="0 0 120 30" aria-hidden="true"><path d="M0 16h120"/></svg><b></b></span>' : ""}`); deck.dataset.who = index; return deck; });
      decks.at(-1).querySelector(".is-lost b").textContent = people.lost;
      const hull = make("div", "case-hull"), beam = make("i", "case-beam"), scan = button("case-scan", word("scan"));
      hull.append(...decks, beam);
      stage.append(hull, scan);
      let part = 0, held = false, last = 0;
      const show = () => { beam.style.top = `${part * 100}%`; decks.forEach((deck, order) => { if (part >= (order + .8) / decks.length && !deck.classList.contains("is-open")) { deck.classList.add("is-open"); found(Number(deck.dataset.who)); } }); if (part >= 1) { scan.disabled = true; beam.hidden = true; } };
      const run = (now) => { if (!held || part >= 1 || !stage.isConnected) return; part = Math.min(1, part + (now - last) / 2_600); last = now; show(); requestAnimationFrame(run); };
      const press = () => { if (held || part >= 1) return; held = true; last = performance.now(); scan.classList.add("is-on"); requestAnimationFrame(run); };
      const release = () => { held = false; scan.classList.remove("is-on"); };
      scan.addEventListener("pointerdown", press);
      for (const name of ["pointerup", "pointercancel", "pointerleave", "blur"]) scan.addEventListener(name, release);
      scan.addEventListener("click", () => { part = Math.min(1, Math.ceil(part * decks.length + .01) / decks.length); show(); });
    },
    // 명령어를 누르면 한 줄씩 결과가 찍힌다.
    dev({ stage, people, found }) {
      const screen = make("pre", "case-screen"), row = make("div", "case-commands");
      screen.append(make("span", "is-dim", "$ incident --time 21:00\n"), make("span", "is-hot", `  ${people.lost} · ${people[3].place} · LOST\n`));
      row.append(...people.map((person, index) => {
        const command = button("case-command", `whereis ${person.name}`);
        command.addEventListener("click", () => {
          command.disabled = true;
          screen.append(make("span", "is-dim", `$ whereis ${person.name} --time 21:00\n`), make("span", index === 3 ? "is-hot" : "", `  ${person.place}${index === 3 ? "  ◀ MATCH" : ""}\n`));
          screen.scrollTop = screen.scrollHeight;
          found(index);
        });
        return command;
      }));
      stage.append(screen, row);
    },
  };

  let layer = null;
  // 놀이를 한 번 한다. 나와 범인의 기록을 모두 보면 [계속]이 나온다.
  root.FIRST_CASE.stop = () => { layer?.remove(); layer = null; };
  root.FIRST_CASE.play = (world, text, done) => {
    root.FIRST_CASE.stop();
    const seen = new Set(), word = (key) => text(WORDS[key]);
    layer = make("div", "first-case");
    layer.dataset.world = world;
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.hidden = true;
    layer.classList.toggle("is-still", FX.still);
    const inside = layer.attachShadow({ mode: "open" });
    inside.innerHTML = `<link rel="stylesheet" href="${fileUrl("first-case.css")}" /><h2 class="case-goal" data-raw tabindex="-1">${text(OPENING[world].goal)}</h2><div class="case-stage is-${world}" data-raw></div><div class="case-end"><button type="button" class="case-next" data-raw disabled>${word("next")}</button></div>`;
    const people = PEOPLE.map(([name, place], index) => ({ name: index ? text(name) : word("me"), place: text(place) })), next = inside.querySelector(".case-next");
    const show = () => { if (layer) layer.hidden = false; };
    inside.querySelector("link").addEventListener("load", show);
    inside.querySelector("link").addEventListener("error", show);
    people.lost = text("피코|Pico|ピコ");
    const leave = () => { root.FIRST_CASE.stop(); done(); };
    next.addEventListener("click", leave);
    document.body.append(layer);
    PLAYS[world]({
      stage: inside.querySelector(".case-stage"), people, word,
      found(index) {
        if (seen.has(index)) return;
        seen.add(index);
        playSfx("turn");
        if (!seen.has(0) || !seen.has(3) || !next.disabled) return;
        next.disabled = false;
        layer.classList.add("is-solved");
      },
    });
  };
})(typeof globalThis === "undefined" ? this : globalThis);
