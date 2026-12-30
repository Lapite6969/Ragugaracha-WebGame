"use strict";

/* 캐릭터 봇이 사는 이야기. 이 사람들은 게임인 줄 모른다. 한동네에 사는 이웃이고, 여기서 일어난 일을 실제로 겪는다.
   그래서 이 파일에는 게임을 가리키는 말(게임, 시작, 이겼다, 직업 이름, 남은 시간)을 쓰지 않는다. (bot-life.test.js 가 지킨다)

   장면(SCENES) 한 줄 = [말하는 사람, "반말|존댓말|영어|일본어 반말|일본어 존댓말"]
   말하는 사람 0은 말을 건 쪽, 1은 상대, 2는 끼어드는 이웃.
   {n} 듣는 사람 · {m} 다른 이웃 · {v} 떠난 사람 · {f} 시설

   when  day 아무 일도 없을 때 · fear 한 명이라도 떠난 뒤 · doubt 두 명 넘게 떠난 뒤 · late 네 명 넘게 떠난 뒤
         그 밖의 이름은 일이 생겼을 때 바로 나온다: shock 떠난 직후 · back 되살아났을 때 · guilt 잘못 내보낸 뒤 · caught 범인을 잡은 뒤 · comfort 무너진 사람 곁에서
   bond  [가장 낮은 정, 가장 높은 정]. 이 사이일 때만 나온다.
   give  장면이 끝나면 두 사람 사이의 정이 이만큼 바뀐다.
   act   with 함께 다닌다 · send 상대를 {f} 에 보낸다(이용) · call 이름을 불러 데려온다
   keep  약속의 이름. 약속한 사람이 떠나면 PROMISES 의 말이 나온다. */

const SCENES = [
  /* ---------- 아무 일도 없던 날 ---------- */
  { id: "lunch", when: "day", bond: [-0.1, 1], give: 0.12, act: "with", keep: "meal", turns: [
    [0, "{n:아/야} 점심 먹었어? 식당 국물 오늘 진하대.|{n} 씨, 점심 드셨어요? 식당 국물이 오늘 진하대요.|{n}, had lunch yet? They say the soup is extra rich today.|{n}、昼食べた？食堂のスープ、今日は濃いって。|{n}さん、お昼食べました？食堂のスープ、今日は濃いそうですよ。"],
    [1, "아직. 혼자 먹으면 맛없어서 미루는 중이었어.|아직요. 혼자 먹으면 맛이 없어서 미루고 있었어요.|Not yet. It never tastes good alone, so I kept putting it off.|まだ。一人で食べてもおいしくないから、後回しにしてた。|まだです。一人だとおいしくなくて、後回しにしてました。"],
    [0, "그럼 같이 가. 내가 자리 맡아 둘게.|그럼 같이 가요. 제가 자리 맡아 둘게요.|Then let's go together. I'll save you a seat.|じゃあ一緒に行こう。席、取っとくから。|じゃあ一緒に行きましょう。席、取っておきますね。"] ] },
  { id: "umbrella", when: "day", bond: [-0.3, 1], give: 0, keep: "umbrella", turns: [
    [0, "{n}, 저번에 빌려 간 우산 말이야.|{n} 씨, 저번에 빌려 가신 우산이요.|{n}, about that umbrella you borrowed.|{n}、この前貸した傘のことだけど。|{n}さん、この前お貸しした傘なんですけど。"],
    [1, "아. …내일 꼭 돌려줄게.|아. …내일 꼭 돌려드릴게요.|Ah. ...I'll give it back tomorrow. Promise.|あ。…明日、絶対返す。|あ。…明日、必ずお返しします。"],
    [0, "그 말 세 번째야. 괜찮아, 비 오기 전에만 줘.|그 말씀 세 번째예요. 괜찮아요, 비 오기 전에만 주세요.|That's the third time you've said that. It's fine, just before it rains.|それ、三回目。いいよ、雨が降る前なら。|それ、三回目ですよ。いいです、雨が降る前なら。"] ] },
  { id: "cat", when: "day", bond: [-0.2, 1], give: 0.08, turns: [
    [0, "골목에 오는 고양이, 이름 지었어.|골목에 오는 고양이요, 이름 지어 줬어요.|I named that cat in the alley.|路地に来る猫、名前つけた。|路地に来る猫、名前をつけたんです。"],
    [1, "뭔데?|뭔데요?|What is it?|なんて？|なんですか？"],
    [0, "월세. 매달 찾아오거든.|월세요. 매달 찾아오거든요.|Rent. It shows up every month.|家賃。毎月来るから。|家賃です。毎月来るので。"],
    [1, "…고양이 말고 네가 불쌍해.|…고양이 말고 {n} 씨가 안됐네요.|...I feel bad for you, not the cat.|…猫じゃなくて、{n}がかわいそう。|…猫じゃなくて、{n}さんがお気の毒です。"] ] },
  { id: "bus", when: "day", bond: [-0.5, 1], give: 0.05, turns: [
    [0, "버스 또 늦어. 꼭 내 인생 같아.|버스가 또 늦네요. 꼭 제 인생 같아요.|The bus is late again. Just like my life.|バス、また遅れてる。私の人生みたい。|バス、また遅れてます。まるで私の人生です。"],
    [1, "그래도 오긴 오잖아.|그래도 오긴 오잖아요.|At least it does come.|でも、来ることは来るじゃん。|でも、来ることは来ますよ。"],
    [0, "…위로야, 욕이야?|…위로예요, 욕이에요?|...Was that comfort or an insult?|…慰め？悪口？|…慰めですか、悪口ですか。"] ] },
  { id: "noise", when: "day", bond: [-0.6, 0.4], give: -0.08, turns: [
    [0, "어젯밤에 쿵쿵거린 거 {n}지?|어젯밤에 쿵쿵거리신 거 {n} 씨죠?|{n}, that was you stomping around last night, wasn't it?|昨日の夜、ドンドンしてたの{n}でしょ。|昨日の夜、ドンドンしてたの{n}さんですよね。"],
    [1, "춤 연습했어. 조용히 춘 건데.|춤 연습했어요. 조용히 춘 건데요.|I was practicing a dance. Quietly.|踊りの練習。静かに踊ったつもり。|踊りの練習です。静かに踊ったつもりですが。"],
    [0, "천장에서 접시가 떨어졌어.|천장에서 접시가 떨어졌어요.|A plate fell off my shelf.|うちの棚から皿が落ちた。|うちの棚からお皿が落ちました。"] ] },
  { id: "birthday", when: "day", bond: [0, 1], give: 0.1, keep: "birthday", turns: [
    [0, "{n}, {m} 생일이 모레래. 우리 뭐 해 줄까?|{n} 씨, {m} 씨 생일이 모레래요. 우리 뭐 해 드릴까요?|{n}, it's {m}'s birthday the day after tomorrow. What should we do?|{n}、{m}の誕生日、あさってだって。何かしない？|{n}さん、{m}さんの誕生日、あさってだそうです。何かしませんか？"],
    [1, "케이크. 큰 거. 근데 이거 {m:도/도} 읽는 방 아니야?|케이크요. 큰 거로요. 그런데 이거 {m} 씨도 보는 방 아니에요?|Cake. A big one. Wait, can't {m} read this chat?|ケーキ。大きいの。…ここ、{m}も見てるんじゃ？|ケーキですね。大きいの。…ここ、{m}さんも見てますよね？"],
    [0, "……못 본 걸로 해 줘, {m}.|……못 본 걸로 해 주세요, {m} 씨.|......{m}, please pretend you didn't see that.|……{m}、見なかったことにして。|……{m}さん、見なかったことにしてください。"] ] },
  { id: "laundry", when: "day", bond: [-0.5, 1], give: 0.04, turns: [
    [0, "오늘 비 온대? 빨래 널었는데.|오늘 비 온대요? 빨래 널었는데.|Is it going to rain? I just hung up my laundry.|今日、雨降る？洗濯物干しちゃった。|今日、雨降りますか？洗濯物を干しちゃって。"],
    [1, "하늘은 멀쩡한데 내 무릎이 온대.|하늘은 멀쩡한데 제 무릎이 온대요.|The sky looks fine, but my knee says yes.|空は平気そうだけど、私のひざが降るって。|空は平気そうですけど、私のひざが降るって言ってます。"],
    [0, "믿을게. 저번에도 맞았어, 네 무릎.|믿을게요. 저번에도 맞았잖아요, 그 무릎.|I'll trust the knee. It was right last time.|信じる。前も当たったし、そのひざ。|信じます。前も当たりましたよね、そのひざ。"] ] },
  { id: "work", when: "day", bond: [-0.5, 1], give: 0.05, turns: [
    [0, "오늘 일 가기 싫다.|오늘 일 가기 싫네요.|I don't want to go to work today.|今日、仕事行きたくない。|今日、仕事に行きたくないです。"],
    [1, "어제도 그 말 했어.|어제도 그 말씀 하셨어요.|You said that yesterday.|昨日も言ってた。|昨日もおっしゃってました。"],
    [0, "어제는 연습이었고, 오늘이 진짜야.|어제는 연습이었고, 오늘이 진짜예요.|That was practice. Today is the real one.|昨日のは練習。今日が本番。|昨日のは練習です。今日が本番です。"] ] },
  { id: "dream", when: "day", bond: [-0.3, 1], give: 0.05, turns: [
    [0, "이상한 꿈 꿨어. 우리가 다 같이 누굴 찾고 있었어.|이상한 꿈을 꿨어요. 우리가 다 같이 누굴 찾고 있었어요.|I had a strange dream. We were all looking for somebody.|変な夢見た。みんなで誰かを探してた。|変な夢を見ました。みんなで誰かを探してたんです。"],
    [1, "찾았어?|찾았어요?|Did we find them?|見つかった？|見つかりましたか？"],
    [0, "아니. 깼는데, 아직도 찾는 기분이야.|아뇨. 깼는데, 아직도 찾는 기분이에요.|No. I woke up, and it still feels like I'm looking.|ううん。起きたのに、まだ探してる気分。|いいえ。起きたのに、まだ探してる気分です。"] ] },
  { id: "photo", when: "day", bond: [0, 1], give: 0.1, keep: "photo", turns: [
    [0, "우리 사진 한 장 찍자. 다 모인 김에.|우리 사진 한 장 찍어요. 다 모인 김에.|Let's take a photo, since everyone's around.|写真撮ろうよ。みんないるうちに。|写真を撮りませんか。みんないるうちに。"],
    [1, "갑자기 왜?|갑자기 왜요?|Why so suddenly?|急にどうしたの？|急にどうしたんですか？"],
    [0, "그냥. 나중에 보려고. 저녁에 교회 앞에서 찍어.|그냥요. 나중에 보려고요. 저녁에 교회 앞에서 찍어요.|No reason. To look at it later. Tonight, in front of the church.|なんとなく。あとで見たいから。夕方、教会の前で。|なんとなくです。あとで見たくて。夕方、教会の前で。"] ] },
  { id: "door", when: "day", bond: [-0.4, 1], give: 0.02, turns: [
    [0, "어제 현관문이 열려 있었어. 분명히 잠갔는데.|어제 현관문이 열려 있었어요. 분명히 잠갔는데요.|My front door was open yesterday. I know I locked it.|昨日、玄関が開いてた。絶対閉めたのに。|昨日、玄関が開いてたんです。絶対閉めたのに。"],
    [1, "바람이겠지.|바람이겠죠.|Probably the wind.|風でしょ。|風じゃないですか。"],
    [0, "바람이 신발을 가지런히 놓고 가?|바람이 신발을 가지런히 놓고 가요?|Does the wind line up your shoes?|風が靴をそろえて帰る？|風が靴をそろえて帰りますか？"],
    [1, "……오늘은 문고리에 의자 받쳐 놔.|……오늘은 문고리에 의자를 받쳐 두세요.|......Put a chair against the door tonight.|……今夜はドアに椅子立てかけときな。|……今夜はドアに椅子を立てかけてください。"] ] },
  { id: "money", when: "day", bond: [-0.6, 0.6], give: -0.06, keep: "money", turns: [
    [0, "{n}, 오천 원만 빌려줘.|{n} 씨, 오천 원만 빌려주세요.|{n}, lend me five bucks.|{n}、五百円貸して。|{n}さん、五百円貸してください。"],
    [1, "저번에 빌린 것부터 갚아.|저번에 빌리신 것부터 갚으세요.|Pay back the last one first.|この前のを先に返して。|この前の分を先に返してください。"],
    [0, "그걸 갚으려고 빌리는 거야.|그걸 갚으려고 빌리는 거예요.|I'm borrowing it to pay that back.|それを返すために借りるの。|それを返すために借りるんです。"] ] },
  { id: "candle", when: "day", bond: [-0.5, 1], give: 0.03, turns: [
    [0, "교회 촛불 봤어? 하나가 꼭 먼저 꺼진대.|교회 촛불 보셨어요? 하나가 꼭 먼저 꺼진대요.|Seen the church candles? One always goes out first.|教会のろうそく見た？一本だけ、いつも先に消えるって。|教会のろうそく見ました？一本だけ、いつも先に消えるそうです。"],
    [1, "바람 드는 자리겠지.|바람 드는 자리겠죠.|Must be a drafty spot.|風の通り道なんでしょ。|風の通り道なんでしょうね。"],
    [0, "다들 그렇게 말하더라. 그래도 난 그 앞에 못 앉겠어.|다들 그렇게 말씀하세요. 그래도 저는 그 앞에 못 앉겠어요.|That's what everyone says. I still can't sit in front of it.|みんなそう言う。でも私、その前には座れない。|みんなそう言います。でも私、その前には座れなくて。"] ] },
  { id: "sleep", when: "day", bond: [-0.2, 1], give: 0.07, turns: [
    [0, "{n}, 눈 밑이 왜 그래.|{n} 씨, 눈 밑이 왜 그러세요.|{n}, what happened under your eyes?|{n}、目の下どうしたの。|{n}さん、目の下どうしたんですか。"],
    [1, "세 시간 잤어.|세 시간 잤어요.|I slept three hours.|三時間寝た。|三時間寝ました。"],
    [0, "어제?|어제요?|Last night?|昨日？|昨日ですか？"],
    [1, "이번 주.|이번 주요.|This week.|今週。|今週です。"] ] },
  { id: "song", when: "day", bond: [-0.2, 1], give: 0.06, turns: [
    [0, "아까부터 노래 하나가 머리에서 안 나가.|아까부터 노래 하나가 머리에서 안 나가요.|A song's been stuck in my head all day.|さっきから曲が一つ、頭から出ていかない。|さっきから曲が一つ、頭から出ていきません。"],
    [1, "뭔데. 불러 봐.|뭔데요. 불러 보세요.|Which one? Sing it.|何の曲。歌ってみて。|何の曲ですか。歌ってみてください。"],
    [0, "부르면 너한테 옮아.|부르면 옮아요.|If I sing it, you'll catch it.|歌ったら{n}にうつる。|歌ったらうつりますよ。"] ] },
  { id: "moving", when: "day", bond: [0, 1], give: 0.05, keep: "moving", turns: [
    [0, "나 다음 달에 이사 가.|저 다음 달에 이사 가요.|I'm moving next month.|私、来月引っ越すんだ。|私、来月引っ越すんです。"],
    [1, "어디로?|어디로요?|Where to?|どこに？|どちらに？"],
    [0, "바다 보이는 데. 놀러 와. 진짜로.|바다 보이는 데요. 놀러 오세요. 진짜로요.|Somewhere with a view of the sea. Come visit. I mean it.|海の見える所。遊びに来て。本当に。|海の見える所です。遊びに来てください。本当に。"] ] },
  { id: "plant", when: "day", bond: [0, 1], give: 0.1, keep: "plant", turns: [
    [0, "{n}, 화분 좀 봐 줄래? 이틀만.|{n} 씨, 화분 좀 봐 주실래요? 이틀만요.|{n}, could you look after my plant? Just two days.|{n}、鉢植え見ててくれない？二日だけ。|{n}さん、鉢植えを見ててもらえますか？二日だけ。"],
    [1, "물은 얼마나 줘?|물은 얼마나 줘요?|How much water?|水はどのくらい？|お水はどのくらい？"],
    [0, "물은 됐고, 말을 걸어 줘.|물은 됐고요, 말을 걸어 주세요.|Skip the water. Just talk to it.|水はいいから、話しかけてあげて。|お水はいいので、話しかけてあげてください。"] ] },
  { id: "secret", when: "day", bond: [0.2, 1], give: 0.14, keep: "secret", turns: [
    [0, "{n}, 나 사실 할 말 있어.|{n} 씨, 저 사실 할 말 있어요.|{n}, there's something I want to tell you.|{n}、実は話があるんだけど。|{n}さん、実はお話があるんですけど。"],
    [1, "여기 다 보는 방이야.|여기 다 보는 방이에요.|Everybody can read this chat.|ここ、みんな見てるよ。|ここ、みんな見てますよ。"],
    [0, "……그럼 이따 만나서 할게.|……그럼 이따 만나서 할게요.|......Then I'll tell you in person later.|……じゃあ、あとで会って話す。|……じゃあ、あとで会って話します。"] ] },
  { id: "name", when: "day", bond: [-0.6, 0.2], give: 0.05, turns: [
    [0, "{n:은/는} 이 동네 산 지 얼마나 됐어?|{n} 씨는 이 동네 사신 지 얼마나 됐어요?|{n}, how long have you lived here?|{n}って、この町どのくらい？|{n}さん、この町は長いんですか？"],
    [1, "모르겠어. 그냥 계속 있었던 것 같아.|모르겠어요. 그냥 계속 있었던 것 같아요.|I don't know. It feels like always.|わかんない。ずっといた気がする。|わかりません。ずっといた気がします。"],
    [0, "나도. 이사 온 날이 기억 안 나.|저도요. 이사 온 날이 기억 안 나요.|Same. I can't remember the day I moved in.|私も。越してきた日を覚えてない。|私もです。越してきた日を覚えてなくて。"] ] },
  { id: "taste", when: "day", bond: [-0.6, 1], give: 0.02, turns: [
    [0, "국물에 밥 말아, 따로 먹어?|국물에 밥 마세요, 따로 드세요?|Rice in the soup, or on the side?|スープにご飯入れる派？別派？|スープにご飯入れます？別ですか？"],
    [1, "따로.|따로요.|On the side.|別。|別です。"],
    [2, "말아야지. 따로 먹을 거면 왜 같이 시켜.|말아야죠. 따로 드실 거면 왜 같이 시켜요.|In the soup! Why order them together, then?|入れるでしょ。別なら何で一緒に頼むの。|入れますよ。別ならなぜ一緒に頼むんですか。"],
    [0, "이 동네, 오늘 싸움 나겠다.|이 동네, 오늘 싸움 나겠어요.|There's going to be a fight in this town today.|この町、今日けんかになるな。|この町、今日けんかになりますね。"] ] },
  { id: "walk", when: "day", bond: [0.1, 1], give: 0.12, act: "with", turns: [
    [0, "{n}, 산책 안 갈래? 바람 좋다.|{n} 씨, 산책 안 가실래요? 바람 좋아요.|{n}, want to take a walk? The breeze is nice.|{n}、散歩しない？風が気持ちいい。|{n}さん、散歩しませんか？風が気持ちいいです。"],
    [1, "신발 신고 있어. 먼저 가지 마.|신발 신고 있어요. 먼저 가지 마세요.|Putting on my shoes. Don't leave without me.|靴はいてる。先に行かないで。|靴はいてます。先に行かないでください。"],
    [0, "안 가. 여기 있을게.|안 가요. 여기 있을게요.|I won't. I'll be right here.|行かないよ。ここにいる。|行きませんよ。ここにいます。"] ] },
  { id: "light", when: "day", bond: [-0.4, 1], give: 0.05, turns: [
    [0, "밤에 창문으로 불 켜진 집 보면 마음 놓이지 않아?|밤에 불 켜진 집 보면 마음이 놓이지 않아요?|Isn't it comforting to see lit windows at night?|夜、明かりのついた家見ると安心しない？|夜、明かりのついた家を見ると安心しませんか？"],
    [1, "{n:이네/네} 집 불은 늘 새벽까지 켜져 있더라.|{n} 씨 댁 불은 늘 새벽까지 켜져 있던데요.|Your light's always on until dawn.|{n}の家、いつも明け方までついてるよね。|{n}さんのお宅、いつも明け方までついてますよね。"],
    [0, "…보고 있었어?|…보고 계셨어요?|...You've been watching?|…見てたの？|…見てたんですか？"] ] },

  /* ---------- 방금 누가 떠났다 ---------- */
  { id: "shock-call", when: "shock", give: 0.03, turns: [
    [0, "방금… {v} 맞아? 장난이지?|방금… {v} 씨 맞아요? 장난이죠?|Just now... was that {v}? This is a joke, right?|今の…{v}？冗談だよね？|今の…{v}さんですか？冗談ですよね？"],
    [1, "아까까지 여기서 말했잖아.|아까까지 여기서 말씀하셨잖아요.|We were all talking here a minute ago.|さっきまでここで話してたのに。|さっきまでここで話してたじゃないですか。"],
    [0, "신고했어? 누가 신고 좀 해.|신고하셨어요? 누가 신고 좀 해 주세요.|Did anyone call the police? Somebody, call!|通報した？誰か通報して。|通報しました？誰か通報してください。"],
    [1, "했어. 오고 있대.|했어요. 오고 있대요.|I did. They said they're coming.|した。向かってるって。|しました。向かってるそうです。"] ] },
  { id: "shock-face", when: "shock", give: 0.03, turns: [
    [0, "나 아까 {v:이랑/랑} 눈 마주쳤어. 손도 흔들었어.|저 아까 {v} 씨랑 눈 마주쳤어요. 손도 흔들었어요.|I saw {v} earlier. We even waved.|さっき{v}と目が合った。手も振った。|さっき{v}さんと目が合ったんです。手も振って。"],
    [1, "나는 인사도 안 했어. 바빠서.|저는 인사도 안 했어요. 바빠서.|I didn't even say hi. I was busy.|私、挨拶もしなかった。忙しくて。|私、挨拶もしませんでした。忙しくて。"],
    [0, "…다들 그렇게 말해. 이런 날에는.|…다들 그렇게 말하더라고요. 이런 날에는.|...Everyone says that. On days like this.|…みんなそう言うんだ。こういう日は。|…みんなそう言うんです。こういう日は。"] ] },
  { id: "shock-family", when: "shock", give: -0.02, turns: [
    [0, "{v:이네/네} 집에는 누가 말해.|{v} 씨 댁에는 누가 말씀드려요.|Who's going to tell {v}'s family?|{v}の家には、誰が言うの。|{v}さんのご家族には、誰が伝えるんですか。"],
    [1, "그런 말 지금 하지 마.|그런 말씀 지금 하지 마세요.|Don't. Not now.|今そんなこと言わないで。|今そういうこと言わないでください。"],
    [0, "누군가는 해야 하잖아.|누군가는 해야 하잖아요.|Somebody has to.|誰かが言わなきゃ。|誰かが言わないと。"] ] },
  { id: "shock-no", when: "shock", give: 0, turns: [
    [0, "아니야. 아니야. 그럴 리 없어.|아니에요. 아니에요. 그럴 리 없어요.|No. No. It can't be.|違う。違う。そんなはずない。|違います。違います。そんなはずないです。"],
    [1, "{n}, 앉아. 일단 앉아.|{n} 씨, 앉으세요. 일단 앉으세요.|{n}, sit down. Just sit down first.|{n}、座って。とにかく座って。|{n}さん、座って。とにかく座ってください。"],
    [0, "방금까지 웃었다고. {v:이/가}.|방금까지 웃고 있었다고요. {v} 씨가.|{v} was laughing. Just a moment ago.|さっきまで笑ってたんだよ。{v}が。|さっきまで笑ってたんですよ。{v}さんが。"] ] },
  { id: "shock-again", when: "shock", from: 2, give: 0, turns: [
    [0, "또야. 이번엔 {v:이야/야}.|또예요. 이번엔 {v} 씨예요.|Again. It's {v} this time.|まただ。今度は{v}。|またです。今度は{v}さんです。"],
    [1, "경찰은? 오고 있다며.|경찰은요? 오고 있다면서요.|What about the police? You said they were coming.|警察は？向かってるって言ったよね。|警察は？向かってるって言ってましたよね。"],
    [0, "한 시간 전에도 그렇게 말했어.|한 시간 전에도 그렇게 말했어요.|They said that an hour ago, too.|一時間前もそう言ってた。|一時間前もそう言ってました。"] ] },
  { id: "shock-list", when: "shock", from: 3, give: -0.02, turns: [
    [0, "방금 {v} 이름을 부르려다가 말았어.|방금 {v} 씨 이름을 부르려다가 말았어요.|I almost called {v}'s name just now.|今、{v}の名前を呼びそうになった。|今、{v}さんの名前を呼びそうになりました。"],
    [1, "나는 이제 안 놀라. 그게 제일 무서워.|저는 이제 안 놀라요. 그게 제일 무서워요.|I'm not even surprised anymore. That scares me the most.|もう驚かないんだ。それがいちばん怖い。|もう驚かないんです。それがいちばん怖いです。"] ] },
  { id: "shock-chair", when: "shock", from: 2, give: 0.02, turns: [
    [0, "{v} 자리에 아직 컵이 있어. 따뜻해.|{v} 씨 자리에 아직 컵이 있어요. 따뜻해요.|{v}'s cup is still on the table. It's warm.|{v}の席に、まだカップがある。あったかい。|{v}さんの席に、まだカップがあります。あったかいです。"],
    [1, "치우지 마. 아직은.|치우지 마세요. 아직은요.|Don't clear it. Not yet.|片づけないで。まだ。|片づけないでください。まだ。"] ] },

  /* ---------- 한 명이 떠난 뒤: 무섭다, 붙어 있자, 나가자 ---------- */
  { id: "together", when: "fear", bond: [-0.1, 1], give: 0.16, act: "with", turns: [
    [0, "{n}, 혼자 있기 싫어. 같이 다니자.|{n} 씨, 혼자 있기 싫어요. 같이 다녀요.|{n}, I don't want to be alone. Let's stick together.|{n}、一人は嫌だ。一緒にいよう。|{n}さん、一人は嫌です。一緒にいましょう。"],
    [1, "그래. 대신 나 두고 먼저 뛰지 마.|그래요. 대신 저 두고 먼저 뛰지 마세요.|Okay. But don't run off without me.|いいよ。でも、私を置いて先に走らないで。|いいですよ。でも、私を置いて先に走らないで。"],
    [0, "안 뛰어. 약속.|안 뛰어요. 약속해요.|I won't. Promise.|走らない。約束。|走りません。約束です。"] ] },
  { id: "leave", when: "fear", bond: [-0.5, 1], give: 0.02, turns: [
    [0, "이 동네에서 나가야 해. 지금.|이 동네에서 나가야 해요. 지금요.|We have to get out of this town. Now.|この町から出ないと。今すぐ。|この町から出ないと。今すぐに。"],
    [1, "나도 버스 탔어. 한 바퀴 돌아서 여기로 왔어.|저도 버스 탔어요. 한 바퀴 돌아서 여기로 왔어요.|I took the bus. It went in a circle and came right back here.|私もバス乗ったよ。一周して、ここに戻ってきた。|私もバスに乗りました。一周して、ここに戻ってきたんです。"],
    [0, "……그런 노선이 어디 있어.|……그런 노선이 어디 있어요.|......What kind of route is that?|……そんな路線、ある？|……そんな路線、ありますか。"] ] },
  { id: "hands", when: "fear", bond: [-0.6, 0.6], give: -0.03, turns: [
    [0, "사람을 그렇게 했으면 손이라도 떨 거 아냐. 근데 아무도 안 떨어.|사람을 그렇게 했으면 손이라도 떨 거 아니에요. 그런데 아무도 안 떨어요.|If you did that to someone, your hands would shake. But nobody's are.|人にあんなことしたら、手くらい震えるはず。でも誰も震えてない。|人にあんなことをしたら、手くらい震えるはずです。でも誰も震えてません。"],
    [1, "나 떨고 있는데.|저 떨고 있는데요.|Mine are.|私、震えてるけど。|私、震えてますけど。"],
    [0, "…미안. 너 말고.|…죄송해요. {n} 씨 말고요.|...Sorry. Not you.|…ごめん。{n}じゃなくて。|…すみません。{n}さんじゃなくて。"] ] },
  { id: "smile", when: "fear", bond: [-0.8, 0.5], give: -0.1, turns: [
    [0, "방금 누가 웃었어.|방금 누가 웃었어요.|Somebody just laughed.|今、誰か笑った。|今、誰か笑いました。"],
    [1, "나야. 무서우면 웃음이 나와.|저예요. 무서우면 웃음이 나와요.|It was me. I laugh when I'm scared.|私。怖いと笑っちゃうんだ。|私です。怖いと笑っちゃうんです。"],
    [0, "그만 웃어. 부탁이야.|그만 웃으세요. 부탁이에요.|Stop it. Please.|やめて。お願い。|やめてください。お願いです。"] ] },
  { id: "lock", when: "fear", bond: [-0.2, 1], give: 0.08, turns: [
    [0, "{n}, 문 잠갔어?|{n} 씨, 문 잠그셨어요?|{n}, did you lock your door?|{n}、鍵かけた？|{n}さん、鍵かけました？"],
    [1, "세 번 확인했어. 근데 누가 두드려.|세 번 확인했어요. 그런데 누가 두드려요.|I checked three times. But someone's knocking.|三回確認した。でも、誰かノックしてる。|三回確認しました。でも、誰かノックしてます。"],
    [0, "열지 마. 나라도 열지 마.|열지 마세요. 저라도 열지 마세요.|Don't open it. Not even if it's me.|開けないで。私でも、開けないで。|開けないでください。私でも、開けないで。"] ] },
  { id: "tell-all", when: "fear", bond: [0, 1], give: 0.15, turns: [
    [0, "우리끼리는 숨기지 말자. 본 거 다 말하기.|우리끼리는 숨기지 말아요. 본 거 다 말하기로 해요.|Let's not hide anything from each other. We tell what we saw.|私たちだけは隠し事なしにしよう。見たことは全部言う。|私たちだけは隠し事なしにしましょう。見たことは全部言う。"],
    [1, "다 말하면, 믿어 줄 거야?|다 말하면, 믿어 주실 거예요?|If I tell you everything, will you believe me?|全部言ったら、信じてくれる？|全部言ったら、信じてくれますか？"],
    [0, "…노력할게.|…노력할게요.|...I'll try.|…努力する。|…努力します。"] ] },
  { id: "soup-cold", when: "fear", bond: [-0.4, 1], give: 0.05, turns: [
    [0, "뭐라도 먹어. 안 먹으면 쓰러져.|뭐라도 드세요. 안 드시면 쓰러져요.|Eat something, or you'll collapse.|何か食べて。食べないと倒れるよ。|何か食べてください。食べないと倒れますよ。"],
    [1, "숟가락 들었는데, {v} 생각나서 내려놨어.|숟가락 들었는데, {v} 씨 생각나서 내려놨어요.|I picked up a spoon, thought of {v}, and put it down.|スプーン持ったけど、{v}のこと思い出して置いた。|スプーンを持ったけど、{v}さんを思い出して置きました。"] ] },
  { id: "use-look", when: "fear", bond: [-0.3, 1], give: [0.02, -0.16], act: "send", turns: [
    [0, "{n}, {f} 좀 보고 와 줄래? 나는 여기서 지켜볼게.|{n} 씨, {f} 좀 보고 와 주실래요? 저는 여기서 지켜볼게요.|{n}, could you go check {f}? I'll keep watch from here.|{n}、{f}見てきてくれない？私はここで見張ってる。|{n}さん、{f}を見てきてもらえますか？私はここで見張ってます。"],
    [1, "왜 맨날 내가 가.|왜 매번 제가 가요.|Why is it always me?|何でいつも私が行くの。|どうしていつも私なんですか。"],
    [0, "네가 제일 빠르잖아. 부탁해.|{n} 씨가 제일 빠르시잖아요. 부탁드려요.|You're the fastest. Please.|{n}がいちばん速いから。頼む。|{n}さんがいちばん速いですから。お願いします。"],
    [1, "……알았어.|……알았어요.|......Fine.|……わかった。|……わかりました。"] ] },
  { id: "use-say", when: "fear", bond: [-0.4, 0.6], give: [0, -0.14], turns: [
    [0, "{n:이/가} 먼저 말해 줘. 다들 네 말은 믿잖아.|{n} 씨가 먼저 말씀해 주세요. 다들 {n} 씨 말은 믿잖아요.|{n}, you say it first. Everyone believes you.|{n}が先に言って。みんな{n}の言うことは信じるから。|{n}さんが先に言ってください。みんな{n}さんの言うことは信じるので。"],
    [1, "네 생각을 왜 내 입으로 말해.|{n} 씨 생각을 왜 제 입으로 말해요.|Why should your idea come out of my mouth?|{n}の考えを、何で私の口から言うの。|{n}さんの考えを、どうして私の口から言うんですか。"],
    [0, "…틀리면 무서우니까.|…틀리면 무서우니까요.|...Because I'm afraid of being wrong.|…間違えたら怖いから。|…間違えたら怖いので。"] ] },
  { id: "wait-police", when: "fear", bond: [-0.6, 1], give: 0, turns: [
    [0, "사이렌 소리 안 들려?|사이렌 소리 안 들려요?|Can anyone hear sirens?|サイレン、聞こえない？|サイレン、聞こえませんか？"],
    [1, "냉장고 소리야.|냉장고 소리예요.|That's the fridge.|冷蔵庫の音だよ。|冷蔵庫の音です。"],
    [0, "……그러네.|……그러네요.|......So it is.|……ほんとだ。|……ほんとですね。"] ] },
  { id: "phone", when: "fear", bond: [-0.6, 1], give: 0.03, turns: [
    [0, "엄마한테 전화하려는데, 뭐라고 해야 할지 모르겠어.|엄마한테 전화하려는데, 뭐라고 해야 할지 모르겠어요.|I want to call my mom, but I don't know what to say.|母さんに電話したいけど、何て言えばいいかわからない。|母に電話したいんですけど、何て言えばいいのか。"],
    [1, "밥 먹었냐고 물어봐. 그거면 돼.|밥 드셨냐고 물어보세요. 그거면 돼요.|Ask if she's eaten. That's enough.|ご飯食べた？って聞いて。それでいい。|ご飯食べた？って聞いてください。それで十分です。"] ] },

  /* ---------- 우리 가운데 있다 ---------- */
  { id: "among", when: "doubt", bond: [-0.3, 1], give: -0.05, turns: [
    [0, "우리 중에 있대. 그 말이 제일 싫어.|우리 중에 있대요. 그 말이 제일 싫어요.|They say it's one of us. I hate that most of all.|この中にいるって。その言葉がいちばん嫌だ。|この中にいるそうです。その言葉がいちばん嫌です。"],
    [1, "나는 {n} 아니라고 믿어.|저는 {n} 씨 아니라고 믿어요.|I believe it's not you, {n}.|私は{n}じゃないって信じてる。|私は{n}さんじゃないって信じてます。"],
    [0, "‘믿어’라고 말하는 건, 의심해 봤다는 거잖아.|‘믿어요’라고 하는 건, 의심해 보셨다는 거잖아요.|If you have to say you believe me, you've doubted me.|「信じてる」って言うのは、疑ったってことでしょ。|「信じてます」って言うのは、疑ったってことですよね。"] ] },
  { id: "footsteps", when: "doubt", bond: [-0.1, 1], give: 0.05, turns: [
    [0, "{n} 발소리 외웠어. 이제 오면 알아.|{n} 씨 발소리 외웠어요. 이제 오시면 알아요.|{n}, I memorized your footsteps. I'll know when it's you.|{n}の足音、覚えた。来たらわかる。|{n}さんの足音、覚えました。来たらわかります。"],
    [1, "다정한 말이야, 무서운 말이야?|다정한 말이에요, 무서운 말이에요?|Is that sweet or scary?|優しい話？怖い話？|優しい話ですか、怖い話ですか？"],
    [0, "나도 모르겠어.|저도 모르겠어요.|I don't know, either.|私にもわからない。|私にもわかりません。"] ] },
  { id: "no-tears", when: "doubt", bond: [-0.8, 0.5], give: -0.15, turns: [
    [0, "{n:은/는} 왜 하나도 안 울어?|{n} 씨는 왜 하나도 안 우세요?|{n}, why haven't you cried at all?|{n}は、何で全然泣かないの？|{n}さんは、どうして全然泣かないんですか？"],
    [1, "울면 {v:이/가} 돌아와?|울면 {v} 씨가 돌아와요?|Will crying bring {v} back?|泣いたら{v}が帰ってくるの？|泣いたら{v}さんが帰ってくるんですか？"],
    [0, "돌아오라고 우는 거 아니야.|돌아오라고 우는 거 아니에요.|That's not why people cry.|帰ってきてほしくて泣くんじゃない。|帰ってきてほしくて泣くんじゃありません。"] ] },
  { id: "used-found", when: "doubt", bond: [-1, 0.3], needs: "used", give: -0.22, turns: [
    [0, "생각해 보니까, 위험한 데는 늘 나만 보냈네.|생각해 보니까, 위험한 데는 늘 저만 보내셨네요.|Come to think of it, you always send me to the dangerous places.|考えてみたら、危ない所はいつも私だけ行かせたよね。|考えてみたら、危ない所はいつも私だけでしたね。"],
    [1, "그런 뜻 아니었어.|그런 뜻 아니었어요.|I didn't mean it like that.|そういう意味じゃなかった。|そういう意味じゃなかったんです。"],
    [0, "무슨 뜻이었는데.|무슨 뜻이었는데요.|Then how did you mean it?|じゃあ、どういう意味。|じゃあ、どういう意味ですか。"],
    [1, "…무서웠어. 내가 가기 싫었어.|…무서웠어요. 제가 가기 싫었어요.|...I was scared. I didn't want to go myself.|…怖かった。自分が行きたくなかった。|…怖かったんです。自分が行きたくなくて。"] ] },
  { id: "ally-two", when: "doubt", bond: [0.25, 1], give: 0.12, act: "with", turns: [
    [0, "{n}, 이제 너 말고는 아무 말도 안 믿을래.|{n} 씨, 이제 {n} 씨 말고는 아무 말도 안 믿을래요.|{n}, from now on I'm not believing anyone but you.|{n}、もう{n}以外の言葉は信じない。|{n}さん、もう{n}さん以外の言葉は信じません。"],
    [1, "그럼 내가 틀리면?|그럼 제가 틀리면요?|And if I'm wrong?|じゃあ、私が間違ってたら？|じゃあ、私が間違ってたら？"],
    [0, "같이 틀리지 뭐.|같이 틀리죠 뭐.|Then we'll be wrong together.|一緒に間違えるよ。|一緒に間違えます。"] ] },
  { id: "overheard", when: "doubt", bond: [-0.7, 0.4], give: -0.12, turns: [
    [0, "아까 {m:이랑/랑} 무슨 얘기 했어?|아까 {m} 씨랑 무슨 얘기 하셨어요?|What were you and {m} talking about earlier?|さっき{m}と何話してた？|さっき{m}さんと何を話してたんですか？"],
    [1, "아무 얘기도.|아무 얘기도요.|Nothing.|何も。|何も。"],
    [0, "내가 오니까 둘 다 조용해졌잖아.|제가 오니까 두 분 다 조용해지셨잖아요.|You both went quiet when I walked in.|私が来たら、二人とも黙ったよね。|私が来たら、お二人とも黙りましたよね。"],
    [2, "네 얘기 했어. 걱정된다고.|{n} 씨 얘기 했어요. 걱정된다고요.|We were talking about you. We're worried.|{n}の話してたんだよ。心配だって。|{n}さんの話をしてたんです。心配だって。"] ] },
  { id: "rule", when: "doubt", bond: [-0.5, 1], give: 0.02, turns: [
    [0, "이렇게 하자. 나갈 때는 어디 가는지 꼭 말하고 가기.|이렇게 해요. 나갈 때는 어디 가는지 꼭 말하고 가기.|Let's make a rule. Always say where you're going.|決めよう。出かける時は、行き先を必ず言う。|決めましょう。出かける時は、行き先を必ず言う。"],
    [1, "{v:도/도} 말하고 갔어.|{v} 씨도 말하고 갔어요.|{v} told us, too.|{v}も言って行ったよ。|{v}さんも言って行きました。"] ] },

  /* ---------- 싸움: 정이 많이 깎인 두 사람 ---------- */
  { id: "fight-accused", when: "fight", why: "accused", give: -0.18, turns: [
    [0, "아까 내 이름 말했지. 다 봤어.|아까 제 이름 말씀하셨죠. 다 봤어요.|You said my name earlier. I saw it.|さっき、私の名前出したよね。見てたよ。|さっき、私の名前を出しましたよね。見てました。"],
    [1, "기록이 그렇게 나왔어.|기록이 그렇게 나왔어요.|That's what the records showed.|記録がそうなってた。|記録がそうなってたので。"],
    [0, "기록 말고 나를 봐. 우리가 알고 지낸 게 얼만데.|기록 말고 저를 보세요. 우리가 알고 지낸 게 얼만데요.|Look at me, not the records. After all this time?|記録じゃなくて私を見て。どれだけの付き合いだと思ってるの。|記録じゃなくて私を見てください。どれだけの付き合いだと思ってるんですか。"],
    [1, "…그래서 더 무서운 거야.|…그래서 더 무서운 거예요.|...That's exactly why I'm scared.|…だから余計に怖いんだよ。|…だから余計に怖いんです。"] ] },
  { id: "fight-noise", when: "fight", give: -0.1, turns: [
    [0, "조용히 좀 해! 네 말소리 때문에 발소리가 안 들려!|조용히 좀 하세요! 말소리 때문에 발소리가 안 들려요!|Be quiet! I can't hear footsteps over your voice!|静かにして！声で足音が聞こえない！|静かにしてください！声で足音が聞こえません！"],
    [1, "그럼 무서운 걸 어떡해!|그럼 무서운 걸 어떡해요!|What am I supposed to do? I'm scared!|だって怖いんだもん！|だって怖いんです！"],
    [0, "……미안.|……미안해요.|......Sorry.|……ごめん。|……すみません。"] ] },
  { id: "fight-run", when: "fight", give: -0.16, turns: [
    [0, "처음에 나가자고 했을 때 나갔어야 했어.|처음에 나가자고 했을 때 나갔어야 했어요.|We should've left when I first said so.|最初に出ようって言った時、出るべきだった。|最初に出ようと言った時、出るべきでした。"],
    [1, "나갈 데가 어디 있다고!|나갈 데가 어디 있다고요!|And go where?!|出てどこに行くの！|出てどこに行くんですか！"],
    [0, "여기보단 낫지!|여기보단 낫죠!|Anywhere but here!|ここよりはまし！|ここよりはましです！"],
    [1, "그럼 혼자 가!|그럼 혼자 가세요!|Then go by yourself!|じゃあ一人で行けば！|じゃあ一人で行ってください！"],
    [0, "……혼자는 싫어.|……혼자는 싫어요.|......I don't want to be alone.|……一人は、嫌だ。|……一人は、嫌です。"] ] },
  { id: "fight-vote", when: "fight", why: "wrong", give: -0.2, turns: [
    [0, "{n:은/는} 왜 아무 말도 안 했어. 정하기 전에.|{n} 씨는 왜 아무 말도 안 하셨어요. 정하기 전에.|{n}, why didn't you say anything? Before we decided.|{n}は何で何も言わなかったの。決める前に。|{n}さんは、どうして何も言わなかったんですか。決める前に。"],
    [1, "너도 안 했어.|{n} 씨도 안 하셨어요.|Neither did you.|そっちだって言わなかった。|{n}さんも、言いませんでした。"],
    [0, "네가 할 줄 알았지!|{n} 씨가 하실 줄 알았죠!|I thought you would!|{n}が言うと思ってた！|{n}さんが言うと思ってたんです！"],
    [1, "…그럼 우리 둘 다 한 거네.|…그럼 우리 둘 다 한 거네요.|...Then we both did it.|…じゃあ、二人でやったんだね。|…じゃあ、二人でやったんですね。"] ] },
  { id: "fight-umbrella", when: "fight", needs: "umbrella", give: -0.12, turns: [
    [0, "우산 하나 안 돌려주더니, 이제 믿어 달라고?|우산 하나 안 돌려주시더니, 이제 믿어 달라고요?|You can't even return an umbrella, and now I should trust you?|傘一本返さないのに、信じろって？|傘一本返さないのに、信じろって言うんですか？"],
    [1, "지금 우산 얘기가 나와?|지금 우산 얘기가 나와요?|Are we seriously talking about the umbrella?|今、傘の話する？|今、傘の話ですか？"],
    [0, "작은 거 보면 알아. 사람은.|작은 거 보면 알아요. 사람은.|Small things tell you who a person is.|小さいことでわかるんだよ。人は。|小さいことでわかるんです。人は。"] ] },
  { id: "fight-cold", when: "fight", give: -0.14, turns: [
    [0, "{n:은/는} {v} 얘기를 남 얘기처럼 해.|{n} 씨는 {v} 씨 얘기를 남 얘기처럼 하시네요.|{n}, you talk about {v} like a stranger.|{n}は{v}のこと、他人みたいに話すよね。|{n}さんは{v}さんのこと、他人みたいに話しますね。"],
    [1, "남 얘기여야 말이 나와. 아니면 못 해.|남 얘기여야 말이 나와요. 아니면 못 해요.|It has to be a stranger. Otherwise I can't say it.|他人の話じゃないと、口に出せないんだ。|他人の話じゃないと、口に出せないんです。"] ] },
  { id: "fight-stop", when: "fight", give: -0.06, turns: [
    [0, "너 지금 나 의심하지.|지금 저 의심하시죠.|You suspect me, don't you?|今、私のこと疑ってるでしょ。|今、私のこと疑ってますよね。"],
    [1, "너도 나 의심하잖아.|{n} 씨도 저 의심하시잖아요.|You suspect me, too.|{n}も疑ってるでしょ。|{n}さんも疑ってますよね。"],
    [2, "둘 다 그만해. 이러다 진짜 우리끼리 끝나.|두 분 다 그만하세요. 이러다 진짜 우리끼리 끝나요.|Stop it, both of you. We'll destroy each other before anyone else does.|二人ともやめて。このままじゃ、自分たちで終わっちゃう。|お二人ともやめてください。このままじゃ、自分たちで終わっちゃいます。"] ] },

  /* ---------- 화해 ---------- */
  { id: "sorry", when: "sorry", give: 0.4, act: "with", turns: [
    [0, "{n}, 아까는 내가 심했어.|{n} 씨, 아까는 제가 심했어요.|{n}, I went too far earlier.|{n}、さっきは言い過ぎた。|{n}さん、さっきは言い過ぎました。"],
    [1, "…나도.|…저도요.|...Me, too.|…私も。|…私もです。"],
    [0, "다 끝나면 국물 먹으러 가자. 내가 살게.|다 끝나면 국물 먹으러 가요. 제가 살게요.|When this is over, let's get soup. My treat.|全部終わったら、スープ食べに行こう。おごる。|全部終わったら、スープを食べに行きましょう。おごります。"] ] },
  { id: "sorry-still", when: "sorry", give: 0.3, act: "with", turns: [
    [0, "아직 화났어?|아직 화나셨어요?|Still mad?|まだ怒ってる？|まだ怒ってますか？"],
    [1, "응.|네.|Yes.|うん。|はい。"],
    [0, "그럼 화난 채로 옆에만 있어.|그럼 화난 채로 옆에만 있어 주세요.|Then stay mad, but stay close.|じゃあ、怒ったままでいいから、そばにいて。|じゃあ、怒ったままでいいので、そばにいてください。"],
    [1, "…그건 할 수 있어.|…그건 할 수 있어요.|...I can do that.|…それなら、できる。|…それなら、できます。"] ] },
  { id: "sorry-name", when: "sorry", give: 0.34, turns: [
    [0, "너 의심한 거, 미안해.|의심한 거, 미안해요.|I'm sorry I suspected you.|疑って、ごめん。|疑って、すみませんでした。"],
    [1, "나도 했어. 그러니까 비긴 거야.|저도 했어요. 그러니까 비긴 거예요.|I did, too. So we're even.|私も疑った。だから、おあいこ。|私も疑いました。だから、おあいこです。"] ] },

  /* ---------- 무너진 사람 곁에서 ---------- */
  { id: "breathe", when: "comfort", give: 0.2, act: "call", turns: [
    [0, "{n}, 여기 봐. 숨부터 쉬어.|{n} 씨, 여기 보세요. 숨부터 쉬세요.|{n}, look here. Breathe first.|{n}、こっち見て。まず息して。|{n}さん、こっち見て。まず息をして。"],
    [1, "……못 하겠어.|……못 하겠어요.|......I can't.|……できない。|……できません。"],
    [0, "같이 하자. 하나, 둘.|같이 해요. 하나, 둘.|Do it with me. One, two.|一緒にやろう。いち、に。|一緒にやりましょう。いち、に。"] ] },
  { id: "hand", when: "comfort", give: 0.2, act: "call", turns: [
    [0, "{n}, 나 여기 있어. 안 가.|{n} 씨, 저 여기 있어요. 안 가요.|{n}, I'm here. I'm not going anywhere.|{n}、ここにいるよ。どこにも行かない。|{n}さん、ここにいますよ。どこにも行きません。"],
    [1, "다들 그렇게 말하고 갔어.|다들 그렇게 말하고 갔어요.|Everyone said that before they left.|みんなそう言って、いなくなった。|みんなそう言って、いなくなりました。"],
    [0, "그럼 말 안 할게. 그냥 있을게.|그럼 말 안 할게요. 그냥 있을게요.|Then I won't say it. I'll just stay.|じゃあ、言わない。ただいる。|じゃあ、言いません。ただ、います。"] ] },
  { id: "daily-back", when: "comfort", give: 0.16, act: "call", turns: [
    [0, "{n}, 내일 아침에 뭐 먹을래?|{n} 씨, 내일 아침에 뭐 드실래요?|{n}, what do you want for breakfast tomorrow?|{n}、明日の朝、何食べたい？|{n}さん、明日の朝、何が食べたいですか？"],
    [1, "……내일?|……내일이요?|......Tomorrow?|……明日？|……明日？"],
    [0, "응. 내일. 있을 거야, 내일.|네. 내일이요. 있을 거예요, 내일.|Yes. Tomorrow. There's going to be one.|うん。明日。あるよ、明日は。|はい。明日です。ありますよ、明日は。"] ] },

  /* ---------- 많이 떠난 뒤 ---------- */
  { id: "count", when: "late", bond: [-0.6, 1], give: 0.02, turns: [
    [0, "우리 처음에 몇 명이었지.|우리 처음에 몇 명이었죠.|How many of us were there at first?|最初、何人いたっけ。|最初、何人いましたっけ。"],
    [1, "세지 마.|세지 마세요.|Don't count.|数えないで。|数えないでください。"],
    [0, "너도 세고 있었구나.|{n} 씨도 세고 계셨군요.|So you were counting, too.|{n}も数えてたんだ。|{n}さんも数えてたんですね。"] ] },
  { id: "last-word", when: "late", bond: [0, 1], give: 0.1, turns: [
    [0, "혹시 몰라서 말해 두는데, 재미있었어. 너랑 사는 거.|혹시 몰라서 말해 두는데요, 재미있었어요. 같이 사는 거.|Just in case, let me say it: I liked living here with you.|念のため言っとくけど、楽しかった。{n}と暮らすの。|念のため言っておきますけど、楽しかったです。一緒に暮らすの。"],
    [1, "그런 말 하지 마. 내일 해.|그런 말 하지 마세요. 내일 하세요.|Don't say that. Say it tomorrow.|そんなこと言わないで。明日言って。|そんなこと言わないで。明日言ってください。"] ] },
  { id: "empty", when: "late", bond: [-0.8, 1], give: 0, turns: [
    [0, "동네가 너무 넓어졌어.|동네가 너무 넓어졌어요.|This town got too big.|町が、広くなりすぎた。|町が、広くなりすぎました。"],
    [1, "사람이 줄어서 그래.|사람이 줄어서 그래요.|It's because there are fewer of us.|人が減ったからだよ。|人が減ったからです。"] ] },
  { id: "blame-self", when: "late", bond: [-0.4, 1], give: 0.08, turns: [
    [0, "내가 조금만 빨리 말했으면 {v:은/는} 살았을까.|제가 조금만 빨리 말했으면 {v} 씨는 살았을까요.|If I'd spoken up sooner, would {v} still be here?|もう少し早く言ってたら、{v}は助かったかな。|もう少し早く言ってたら、{v}さんは助かったでしょうか。"],
    [1, "그 생각, 나도 매번 해.|그 생각, 저도 매번 해요.|I think that every time, too.|それ、私も毎回思う。|それ、私も毎回思います。"] ] },
  { id: "morning", when: "late", bond: [-0.2, 1], give: 0.05, turns: [
    [0, "해 뜨면 다 끝나 있을까.|해 뜨면 다 끝나 있을까요.|Do you think it'll be over by sunrise?|日が昇ったら、全部終わってるかな。|日が昇ったら、全部終わってるでしょうか。"],
    [1, "끝나 있을 거야. 끝나게 만들 거야.|끝나 있을 거예요. 끝나게 만들 거예요.|It will be. I'll make sure of it.|終わってる。終わらせる。|終わってます。終わらせます。"] ] },

  /* ---------- 투표가 끝난 뒤 ---------- */
  { id: "back-hand", when: "back", give: 0.08, turns: [
    [0, "{v}…? 진짜 {v:이야/야}?|{v} 씨…? 진짜 {v} 씨예요?|{v}...? Is it really you?|{v}…？本当に{v}？|{v}さん…？本当に{v}さんですか？"],
    [1, "손 잡아 봐. 따뜻해. 진짜야.|손 잡아 보세요. 따뜻해요. 진짜예요.|Hold this hand. It's warm. It's real.|手、握ってみて。あったかい。本物だよ。|手を握ってみてください。あたたかいです。本物ですよ。"],
    [0, "……다행이다. 다행이야.|……다행이다. 다행이에요.|......Thank goodness. Thank goodness.|……よかった。よかった。|……よかった。よかったです。"] ] },
  { id: "back-never", when: "back", give: 0.08, turns: [
    [0, "다시는 그러지 마, {v}. 다시는.|다시는 그러지 마세요, {v} 씨. 다시는요.|Don't you ever do that again, {v}. Ever.|もう二度としないで、{v}。二度と。|もう二度としないでください、{v}さん。二度と。"],
    [1, "울면서 웃고 있어, 너.|울면서 웃고 계세요, 지금.|You're crying and smiling at the same time.|泣きながら笑ってるよ。|泣きながら笑ってますよ、今。"] ] },
  { id: "guilt", when: "guilt", give: -0.08, turns: [
    [0, "아니었어. {v:은/는} 아니었어.|아니었어요. {v} 씨는 아니었어요.|It wasn't {v}. We were wrong.|違った。{v}じゃなかった。|違いました。{v}さんじゃなかったです。"],
    [1, "끝까지 아니라고 했잖아. 우리가 안 들었어.|끝까지 아니라고 하셨잖아요. 우리가 안 들었어요.|We were told that to the very end. We didn't listen.|最後まで違うって言ってた。私たちが聞かなかった。|最後まで違うって言ってました。私たちが聞かなかったんです。"],
    [0, "……나 방금 뭘 한 거야.|……저 방금 뭘 한 거예요.|......What did I just do?|……私、今、何したの。|……私、今、何をしたんですか。"] ] },
  { id: "guilt-hand", when: "guilt", give: -0.05, turns: [
    [0, "{v:이/가} 마지막에 나를 봤어.|{v} 씨가 마지막에 저를 봤어요.|{v} looked at me, right at the end.|{v}、最後に私を見た。|{v}さん、最後に私を見ました。"],
    [1, "그 눈을 어떻게 잊어.|그 눈을 어떻게 잊어요.|How do we forget those eyes?|あの目、忘れられない。|あの目、忘れられません。"] ] },
  { id: "caught", when: "caught", give: 0.12, turns: [
    [0, "{v:이었/였}어. 매일 아침 인사했는데.|{v} 씨였어요. 매일 아침 인사했는데.|It was {v}. We said good morning every single day.|{v}だった。毎朝挨拶してたのに。|{v}さんでした。毎朝挨拶してたのに。"],
    [1, "나한테 우산도 씌워 줬어. 지난주에.|저한테 우산도 씌워 줬어요. 지난주에.|{v} held an umbrella over me. Just last week.|先週、傘に入れてくれたんだよ。|先週、傘に入れてくれたんです。"],
    [0, "…그건 진짜였을까.|…그건 진짜였을까요.|...Was that part real?|…あれは、本物だったのかな。|…あれは、本物だったんでしょうか。"] ] },
  { id: "caught-quiet", when: "caught", give: 0.1, turns: [
    [0, "잡았는데 하나도 안 기뻐.|잡았는데 하나도 안 기뻐요.|We caught them, and I don't feel happy at all.|捕まえたのに、全然うれしくない。|捕まえたのに、全然うれしくないです。"],
    [1, "기쁘면 이상한 거지. 우리 이웃이었는데.|기쁘면 이상한 거죠. 우리 이웃이었는데.|It'd be strange if you did. That was our neighbor.|うれしかったら変だよ。隣に住んでたんだから。|うれしかったら変ですよ。隣に住んでたんですから。"] ] },
];

// 약속한 사람이 떠난 뒤에 남은 사람이 하는 말. 마지막에 싸운 사이라면 약속보다 quarrel 이 먼저다.
const PROMISES = {
  quarrel: "마지막으로 한 말이, 화낸 거였어. {v}한테.|마지막으로 한 말이, 화낸 거였어요. {v} 씨한테.|The last thing I said to {v} was in anger.|最後に言った言葉が、怒った言葉だった。{v}に。|最後に言った言葉が、怒った言葉でした。{v}さんに。",
  used: "내가 가 달라고 했어. {v:은/는} 가기 싫다고 했는데.|제가 가 달라고 했어요. {v} 씨는 가기 싫다고 하셨는데.|I asked {v} to go there. {v} didn't want to.|私が行ってって頼んだ。{v}は嫌だって言ったのに。|私が行ってほしいと頼んだんです。{v}さんは嫌だって言ったのに。",
  meal: "{v:이랑/랑} 밥 먹기로 했는데. 자리도 맡아 뒀는데.|{v} 씨랑 밥 먹기로 했는데요. 자리도 맡아 뒀는데.|{v} and I were going to have lunch. I'd saved a seat.|{v}とご飯食べるはずだった。席も取ってたのに。|{v}さんとご飯を食べるはずでした。席も取ってたのに。",
  umbrella: "우산… 아직 {v} 집에 있어.|우산이요… 아직 {v} 씨 집에 있어요.|The umbrella... it's still at {v}'s place.|傘…まだ{v}の家にある。|傘…まだ{v}さんの家にあります。",
  birthday: "생일 케이크, 큰 거로 시켰는데. {v:이랑/랑} 같이.|생일 케이크, 큰 거로 시켰는데요. {v} 씨랑 같이.|We ordered the big birthday cake. {v} and I.|誕生日ケーキ、大きいの頼んだんだよ。{v}と一緒に。|誕生日ケーキ、大きいのを頼んだんです。{v}さんと一緒に。",
  photo: "사진, 오늘 저녁에 찍기로 했잖아. {v}.|사진, 오늘 저녁에 찍기로 했잖아요. {v} 씨.|We were going to take that photo tonight, {v}.|写真、今日の夕方って約束したじゃん。{v}。|写真、今日の夕方って約束したじゃないですか。{v}さん。",
  moving: "바다 보이는 집, 놀러 오라며. {v}.|바다 보이는 집, 놀러 오라면서요. {v} 씨.|You told me to come see the sea, {v}.|海の見える家、遊びに来いって言ったじゃん。{v}。|海の見える家、遊びに来てって言ったじゃないですか。{v}さん。",
  plant: "화분은 어떡해. {v} 화분, 아직 말도 안 걸어 줬는데.|화분은 어떡해요. {v} 씨 화분, 아직 말도 안 걸어 줬는데.|What about the plant? I haven't even talked to it yet, {v}.|鉢植え、どうするの。まだ話しかけてもないのに。{v}。|鉢植え、どうすればいいんですか。まだ話しかけてもないのに。{v}さん。",
  secret: "{v:이/가} 할 말 있다고 했어. 이따 만나서 하겠다고.|{v} 씨가 할 말 있다고 했어요. 이따 만나서 하겠다고.|{v} had something to tell me. In person, later.|{v}、話があるって言ってた。あとで会って話すって。|{v}さん、話があるって言ってました。あとで会って話すって。",
  money: "그 오천 원, 이제 안 갚아도 돼. {v}, 안 갚아도 되니까.|그 오천 원, 이제 안 갚으셔도 돼요. {v} 씨, 안 갚으셔도 되니까.|Forget the five bucks, {v}. You don't have to pay it back. Just...|あの五百円、もう返さなくていい。{v}、返さなくていいから。|あの五百円、もう返さなくていいです。{v}さん、返さなくていいですから。",
  dear: "{v} 없으면, 나 여기 왜 있어.|{v} 씨 없으면, 저 여기 왜 있어요.|Without {v}, why am I even here?|{v}がいないなら、私、何でここにいるの。|{v}さんがいないなら、私、どうしてここにいるんですか。",
};

/* 혼잣말처럼 나오는 말. 기존의 짧은 말(잘 부탁, 조용하네, 5분 남음)을 이 사람들이 할 법한 말로 바꾼다.
   light 는 아직 괜찮을 때, dark 는 무너지기 시작한 뒤. */
const REAL = {
  greet: { light: ["좋은 아침. 다들 일어났어?|좋은 아침이에요. 다들 일어나셨어요?|Morning. Is everyone up?|おはよう。みんな起きてる？|おはようございます。みなさん起きてますか？", "오늘 날씨 좋다. 창문 다 열어 놨어.|오늘 날씨 좋네요. 창문 다 열어 놨어요.|Nice weather today. I've got all my windows open.|今日いい天気。窓全部開けた。|今日はいい天気ですね。窓を全部開けました。", "빵 냄새 나지 않아? 누가 굽나 봐.|빵 냄새 나지 않아요? 누가 굽나 봐요.|Do you smell bread? Somebody must be baking.|パンの匂いしない？誰か焼いてるのかな。|パンの匂いがしませんか？誰か焼いてるんでしょうか。"], dark: [] },
  greetBack: { light: ["어, {n}. 잘 잤어?|아, {n} 씨. 잘 주무셨어요?|Oh, {n}. Sleep well?|あ、{n}。よく寝た？|あ、{n}さん。よく眠れました？", "{n:이다/다}. 오늘 일찍 나왔네.|{n} 씨네요. 오늘 일찍 나오셨네요.|It's {n}. You're out early.|{n}だ。今日早いね。|{n}さん。今日は早いですね。"], dark: ["…{n}. 살아 있었구나.|…{n} 씨. 살아 계셨군요.|...{n}. You're alive.|…{n}。生きてたんだ。|…{n}さん。生きてたんですね。"] },
  early: { light: ["오늘은 왠지 좋은 일이 있을 것 같아.|오늘은 왠지 좋은 일이 있을 것 같아요.|I have a feeling something good will happen today.|今日は何かいいことありそう。|今日は何かいいことがありそうです。", "정비소 앞 꽃 핀 거 봤어?|정비소 앞에 꽃 핀 거 보셨어요?|Did you see the flowers by the garage?|整備所の前、花咲いたの見た？|整備所の前、花が咲いたの見ました？", "누구 심심한 사람. 나랑 놀자.|심심하신 분. 저랑 놀아요.|Anyone bored? Come hang out.|暇な人。遊ぼうよ。|お暇な方。遊びましょう。"], dark: [] },
  quiet: { light: ["다들 뭐 해? 나 심심한데.|다들 뭐 하세요? 저 심심한데.|What's everyone up to? I'm bored.|みんな何してる？暇なんだけど。|みなさん何してますか？暇で。"], dark: ["대답 좀 해 줘. 한 명이라도.|대답 좀 해 주세요. 한 분이라도.|Somebody answer. Anybody.|誰か返事して。一人でいいから。|誰か返事してください。一人でいいので。", "조용하면, 또 누가 없어진 것 같아.|조용하면, 또 누가 없어진 것 같아요.|When it's quiet, it feels like someone else is gone.|静かだと、また誰かいなくなった気がする。|静かだと、また誰かいなくなった気がします。"] },
  recap: { light: ["그 시간에 어디 있었는지, 다들 한 번씩만 떠올려 봐.|그 시간에 어디 계셨는지, 다들 한 번씩만 떠올려 봐 주세요.|Everyone, try to remember where you were at that time.|その時どこにいたか、みんな一度思い出してみて。|その時どこにいたか、みなさん一度思い出してみてください。", "기록이라도 보자. 뭐라도 해야 숨이 쉬어져.|기록이라도 봐요. 뭐라도 해야 숨이 쉬어져요.|Let's at least check the records. I need to do something, or I can't breathe.|記録だけでも見よう。何かしてないと息ができない。|記録だけでも見ましょう。何かしてないと息ができません。"], dark: ["기록을 봐도 봐도, 아는 이름밖에 없어.|기록을 봐도 봐도, 아는 이름밖에 없어요.|I keep reading the records, and every name is someone I know.|記録を何度見ても、知ってる名前しかない。|記録を何度見ても、知ってる名前しかありません。"] },
  deathAsk: { light: ["{v} 마지막으로 본 사람 누구야? 제발 말해 줘.|{v} 씨 마지막으로 보신 분 누구예요? 제발 말해 주세요.|Who saw {v} last? Please, say something.|{v}を最後に見たの誰？お願い、言って。|{v}さんを最後に見たのは誰ですか？お願い、言ってください。", "{v} 옆에 누구 있었어? 혼자 있던 건 아니지?|{v} 씨 옆에 누구 있었어요? 혼자 계셨던 건 아니죠?|Was anyone with {v}? Tell me {v} wasn't alone.|{v}のそばに誰かいた？一人じゃなかったよね？|{v}さんのそばに誰かいましたか？一人じゃなかったですよね？"], dark: ["{v} 옆에 있던 사람. 숨지 말고 나와.|{v} 씨 옆에 계셨던 분. 숨지 말고 나오세요.|Whoever was next to {v}, stop hiding.|{v}のそばにいた人。隠れないで出てきて。|{v}さんのそばにいた人。隠れないで出てきてください。"] },
  blackout: { light: ["어, 불 나갔다. 다들 괜찮아? 움직이지 마.|어, 불 나갔어요. 다들 괜찮으세요? 움직이지 마세요.|The lights are out. Is everyone okay? Don't move.|あ、停電。みんな大丈夫？動かないで。|あ、停電です。みなさん大丈夫ですか？動かないで。"], dark: ["깜깜해. 누가 내 옆에서 숨 쉬는데, 누구야?|깜깜해요. 누가 제 옆에서 숨 쉬는데, 누구세요?|It's pitch black. Someone's breathing next to me. Who is it?|真っ暗。隣で誰か息してる。誰？|真っ暗です。隣で誰か息してます。誰ですか？"] },
  voteMiss: { light: ["아무도 못 정했네. 정하기 싫었던 거겠지.|아무도 못 정했네요. 정하기 싫었던 거겠죠.|We couldn't decide. Maybe nobody wanted to.|決められなかったね。決めたくなかったんだよ。|決められませんでしたね。決めたくなかったんですよ。"], dark: ["이러는 동안 또 한 명 없어져.|이러는 동안 또 한 명 없어져요.|While we do this, someone else will disappear.|こうしてる間に、また一人いなくなる。|こうしてる間に、また一人いなくなります。"] },
  deny: { light: ["나 아니야. 나를 그렇게 봤어?|저 아니에요. 저를 그렇게 보셨어요?|It's not me. Is that how you see me?|私じゃない。そんなふうに見てたの？|私じゃありません。そんなふうに見てたんですか？", "아니야. 내가 어떻게 그런 짓을 해.|아니에요. 제가 어떻게 그런 짓을 해요.|No. How could I do something like that?|違う。私にそんなことできるわけない。|違います。私にそんなことできるわけないです。"], dark: ["그래. 다음은 나구나.|그래요. 다음은 저군요.|I see. I'm next, then.|そう。次は私なんだ。|そうですか。次は私なんですね。"] },
  offTopic: { light: ["응? 갑자기 무슨 얘기야?|네? 갑자기 무슨 말씀이세요?|Huh? Where did that come from?|え？急に何の話？|え？急に何のお話ですか？", "{n:은/는} 가끔 재미있는 말을 하더라.|{n} 씨는 가끔 재미있는 말씀을 하세요.|You say funny things sometimes, {n}.|{n}って、たまに面白いこと言うよね。|{n}さんって、たまに面白いことを言いますよね。"], dark: ["지금 그런 얘기 할 기분 아니야.|지금 그런 얘기 할 기분 아니에요.|I'm not in the mood for that right now.|今、そんな気分じゃない。|今、そんな気分じゃないです。"] },
  private: { light: ["그런 건 좀 더 친해지면 말해 줄게.|그런 건 좀 더 친해지면 말씀드릴게요.|I'll tell you when we're closer.|そういうのは、もっと仲良くなったらね。|そういうことは、もっと仲良くなったら。"], dark: ["그걸 지금 왜 물어. 무섭게.|그걸 지금 왜 물어보세요. 무섭게.|Why would you ask that now? You're scaring me.|何で今それを聞くの。怖いよ。|どうして今それを聞くんですか。怖いです。"] },
};

/* 사람에게 말을 거는 장면. 이 이웃들은 사람을 새로 이사 온 이웃으로 안다.
   ask 물음, yes 고개를 끄덕이거나 다정하게 답했을 때, no 싫다거나 차갑게 답했을 때, any 그 밖의 답, none 답이 없을 때(가끔만) */
const HUMAN = [
  { when: "day", act: "with", ask: "{n}, 새로 이사 왔지? 동네 구경시켜 줄까?|{n} 씨, 새로 이사 오셨죠? 동네 구경시켜 드릴까요?|{n}, you just moved in, right? Want me to show you around?|{n}、引っ越してきたばかりでしょ？町、案内しようか？|{n}さん、引っ越してきたばかりですよね？町をご案内しましょうか？",
    yes: "좋아. 거기 있어, 내가 갈게.|좋아요. 거기 계세요, 제가 갈게요.|Great. Stay there, I'll come to you.|いいね。そこにいて、迎えに行く。|いいですね。そこにいてください、迎えに行きます。", no: "그래, 바쁘구나. 나중에 봐.|그래요, 바쁘시구나. 나중에 봬요.|Okay, you're busy. Later, then.|そっか、忙しいんだ。またあとで。|そうですか、お忙しいんですね。またあとで。",
    any: "후후, 재미있는 사람이네. 잘 지내자.|후후, 재미있는 분이시네요. 잘 지내요.|Haha, you're funny. Let's get along.|ふふ、面白い人。仲良くしよう。|ふふ、面白い方ですね。仲良くしましょう。", none: "…부끄럼 타는구나.|…부끄럼 타시는구나.|...Shy, I see.|…恥ずかしがり屋なんだ。|…恥ずかしがり屋なんですね。" },
  { when: "day", ask: "{n:은/는} 밥 먹었어?|{n} 씨는 식사하셨어요?|{n}, have you eaten?|{n}、ご飯食べた？|{n}さん、ご飯食べました？",
    yes: "다행이다. 밥은 먹고 다녀야지.|다행이네요. 식사는 하고 다니셔야죠.|Good. You have to eat.|よかった。ご飯は食べないとね。|よかった。ご飯は食べないといけませんよ。", no: "그럼 식당 가 봐. 국물이 진해.|그럼 식당 가 보세요. 국물이 진해요.|Then try the diner. The soup is great.|じゃあ食堂行ってみて。スープ濃いよ。|じゃあ食堂に行ってみてください。スープが濃いですよ。",
    any: "하하, 그게 대답이야?|하하, 그게 대답이에요?|Haha, is that an answer?|はは、それ返事？|はは、それ、お返事ですか？", none: "바쁜가 보네.|바쁘신가 보네요.|Must be busy.|忙しいのかな。|お忙しいのかな。" },
  { when: "fear", act: "with", ask: "{n}, 지금 혼자야? 괜찮아?|{n} 씨, 지금 혼자세요? 괜찮으세요?|{n}, are you alone? Are you okay?|{n}、今一人？大丈夫？|{n}さん、今お一人ですか？大丈夫ですか？",
    yes: "거기 있어. 내가 그쪽으로 갈게.|거기 계세요. 제가 그쪽으로 갈게요.|Stay there. I'm coming to you.|そこにいて。そっちに行く。|そこにいてください。そちらに行きます。", no: "알았어. 무슨 일 있으면 내 이름 불러.|알겠어요. 무슨 일 있으면 제 이름 부르세요.|Okay. If anything happens, call my name.|わかった。何かあったら、私の名前呼んで。|わかりました。何かあったら、私の名前を呼んでください。",
    any: "목소리 들으니까 좀 낫다.|목소리 들으니까 좀 낫네요.|It helps just to hear you.|声が聞けて、少しほっとした。|お声が聞けて、少しほっとしました。", none: "{n}? 대답해 줘. 제발.|{n} 씨? 대답해 주세요. 제발.|{n}? Answer me. Please.|{n}？返事して。お願い。|{n}さん？返事してください。お願いです。" },
  { when: "fear", ask: "{n}, {v:이랑/랑} 얘기해 본 적 있어?|{n} 씨, {v} 씨랑 얘기해 보신 적 있어요?|{n}, did you ever talk with {v}?|{n}、{v}と話したことある？|{n}さん、{v}さんと話したことありますか？",
    yes: "그랬구나. 좋은 사람이었지.|그랬군요. 좋은 분이었죠.|I see. {v} was a good person.|そっか。いい人だったよね。|そうですか。いい人でしたよね。", no: "그래. 만났으면 좋아했을 거야.|그래요. 만났으면 좋아하셨을 거예요.|I see. You would have liked {v}.|そっか。会ってたら、きっと好きになったよ。|そうですか。会ってたら、きっと好きになりましたよ。",
    any: "…응. 기억해 줘. 그거면 돼.|…네. 기억해 주세요. 그거면 돼요.|...Yeah. Just remember {v}. That's enough.|…うん。覚えててあげて。それだけでいい。|…はい。覚えていてあげてください。それだけで。", none: "" },
  { when: "doubt", ask: "{n}, 나 믿어? 솔직하게 말해도 돼.|{n} 씨, 저 믿으세요? 솔직하게 말씀하셔도 돼요.|{n}, do you trust me? You can be honest.|{n}、私のこと信じてる？正直に言っていいよ。|{n}さん、私のこと信じてますか？正直に言っていいですよ。",
    yes: "……고마워. 오늘 들은 말 중에 제일 좋다.|……고마워요. 오늘 들은 말 중에 제일 좋네요.|......Thank you. That's the best thing I've heard today.|……ありがとう。今日聞いた中でいちばんうれしい。|……ありがとうございます。今日聞いた中でいちばんうれしいです。", no: "그래. 나라도 그랬을 거야.|그래요. 저라도 그랬을 거예요.|That's fair. I'd say the same.|そっか。私でもそう言う。|そうですよね。私でもそう言います。",
    any: "대답을 돌리네. 괜찮아, 이해해.|대답을 돌리시네요. 괜찮아요, 이해해요.|You dodged that. It's okay. I get it.|はぐらかしたね。いいよ、わかる。|はぐらかしましたね。いいですよ、わかります。", none: "…대답 안 하는 것도 대답이지.|…대답 안 하시는 것도 대답이죠.|...No answer is an answer, too.|…答えないのも、答えだよね。|…答えないのも、答えですよね。" },
  { when: "late", ask: "{n}, 이거 끝나면 제일 먼저 뭐 할 거야?|{n} 씨, 이거 끝나면 제일 먼저 뭐 하실 거예요?|{n}, what's the first thing you'll do when this is over?|{n}、これが終わったら、最初に何する？|{n}さん、これが終わったら、最初に何をしますか？",
    yes: "좋네. 나도 끼워 줘.|좋네요. 저도 끼워 주세요.|Sounds good. Count me in.|いいね。私も入れて。|いいですね。私も入れてください。", no: "나도 생각이 안 나. 같이 생각하자, 나중에.|저도 생각이 안 나요. 같이 생각해요, 나중에.|I can't think of anything, either. Let's figure it out later, together.|私も思いつかない。あとで一緒に考えよう。|私も思いつきません。あとで一緒に考えましょう。",
    any: "좋네. 나도 끼워 줘.|좋네요. 저도 끼워 주세요.|Sounds good. Count me in.|いいね。私も入れて。|いいですね。私も入れてください。", none: "" },
];

module.exports = { SCENES, PROMISES, REAL, HUMAN };
