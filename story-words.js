"use strict";

// 스토리 모드의 글. 화면(tutorial.js, story-mode.js)과 서버(보스와 친구의 이름)가 함께 쓴다.
// 글은 모두 "한국어|영어|일본어" 순서다. 마피아, 시민, 지도 같은 낱말은 원래 이름으로 적어 두면 화면에 나올 때
// 그 스타일의 이름으로 바뀐다(worlds.js). 말투는 여기 적은 그대로 나온다.
// 배우는 순서와 질문은 모든 스타일이 같고, 이야기·등장인물·보스는 스타일마다 다르다.
(function attach(root) {
  const STAGES = [
    { n: 1, title: "단서 찾기|Find the Clue|手がかりを探す", lessons: [["citizen",[0,1,2,3,4,5,6,7]]] },
    { n: 2, title: "첫 출동|First Case|初出動", fight: true, tier: "bronze", goal: "SNS에서 시각과 장소를 보고, [참가자]에서 그때 그곳에 있던 사람 찾기|Read the time and place on the Feed, then check [Players] for who was there|SNSで時刻と場所を見て、[参加者]からその時そこにいた人を探す" },
    { n: 3, title: "거짓말 찾기|Spot the Lie|うそを見抜く" },
    { n: 4, title: "첫 번째 보스|The First Boss|最初のボス", fight: true, boss: true, tier: "bronze", goal: "말과 기록이 다른 사람 찾기|Find the player whose words do not match the record|言葉と記録が違う人を探す" },
    { n: 5, title: "살아남기|Stay Alive|生き残る", lessons: [["job",[]]] },
    { n: 6, title: "빨간 핀 피하기|Dodge the Red Pin|赤いピンから逃げる", fight: true, tier: "bronze", goal: "빨간 핀이 보이면 버스로 멀리 가기|When a red pin appears, take a bus far away|赤いピンが見えたら、バスで遠くへ行く" },
    { n: 7, title: "시설 쓰기|Using Facilities|施設を使う", lessons: [["places",[]]] },
    { n: 8, title: "불 꺼진 밤|Lights Out|明かりの消えた夜", fight: true, boss: true, tier: "silver", goal: "정전이 되면 [전력 관리소]에 가서 고치기|When the power goes out, repair it at the [power station]|停電したら[電力管理所]で直す" },
    { n: 9, title: "반대편이 되어 보기|The Other Side|反対側になってみる", lessons: [["mafia",[0,1,2,3]]] },
    { n: 10, title: "오늘은 마피아|Mafia for a Day|今日はマフィア", fight: true, mafia: true, tier: "bronze", goal: "혼자 있는 시민을 고르고, 본 사람을 막고, 피 씻기|Pick a citizen who is alone, stop witnesses, wash the blood|1人でいる市民を選び、目撃者を止めて、血を洗う" },
    { n: 11, title: "의심 피하기|Avoid Suspicion|疑いを避ける", lessons: [["mafia",[4,5]]] },
    { n: 12, title: "끈질긴 추적자|The Relentless Hunter|しつこい追跡者", fight: true, boss: true, mafia: true, tier: "gold", goal: "물어보면 기록과 맞는 말로 대답하기|When asked, answer in line with your record|聞かれたら、記録と合う言葉で答える" },
    { n: 13, title: "시간 읽기|Reading Time|時間を読む", fact: "혼자 있던 사람을 암살한 마피아는 1분을 쉬어야 한다. 혼자 있던 두 사람이 30초 사이에 당했다면, 마피아는 둘이다.|After killing someone who was alone, the Mafia must wait one minute. If two people who were alone are killed within 30 seconds, there are two Mafia.|一人でいた人を暗殺したマフィアは、1分休まなければならない。一人でいた二人が30秒の間に襲われたなら、マフィアは二人だ。", lessons: [["job",[]]] },
    { n: 14, title: "보이지 않는 상대|The Unseen|見えない相手", fight: true, boss: true, tier: "platinum", goal: "사건 앞뒤의 기록을 비교해 범위 좁히기|Compare records before and after each incident|事件の前後の記録を比べて絞り込む" },
    { n: 15, title: "알림 걸어 두기|Set Alerts|通知をかけておく", lessons: [["alerts",[]]] },
    { n: 16, title: "두 명의 마피아|Two Mafia|2人のマフィア", fight: true, tier: "bronze", goal: "[참가자] 창 아래 [알림 설정]으로 지켜보며 두 명 모두 찾기|Use [Alerts] at the bottom of [Players] to keep watch and find both|[参加者]の下にある[通知設定]で見張りながら2人とも見つける" },
    { n: 17, title: "나만의 힘|A Power of Your Own|自分だけの力", lessons: [["job",[]]] },
    { n: 18, title: "째깍거리는 밤|The Ticking Night|時を刻む夜", fight: true, boss: true, tier: "diamond", goal: "내 직업 능력을 가장 필요한 때에 쓰기|Use your job ability when it matters most|自分の職業スキルを一番大事な時に使う" },
    { n: 19, title: "마피아의 눈으로|Through Mafia Eyes|マフィアの目で" },
    { n: 20, title: "마지막 싸움|The Final Fight|最後の戦い", fight: true, boss: true, tier: "master", goal: "배운 것을 모두 쓰기. 마피아는 두 명|Use everything you learned. There are two Mafia|習ったことを全部使う。マフィアは2人" },
    // 속이는 쪽이 주인공인 이야기의 실전
    { n: 22, title: "들키지 않기|Stay Hidden|見つからない", fight: true, mafia: true, tier: "bronze", goal: "혼자 있는 시민에게만 다가가기|Approach only citizens who are alone|1人でいる市民にだけ近づく" },
    { n: 24, title: "나를 아는 사람|The One Who Knows Me|私を知っている人", fight: true, boss: true, mafia: true, tier: "platinum", goal: "일이 끝나면 바로 자리를 떠나, 기록이 겹치지 않게 하기|Leave right after each kill so your record does not match|終えたらすぐに離れ、記録が重ならないようにする", trait: "한 칸을 골라 모두에게 보여 줍니다|Watches one area and shows it to everyone|1マスを選んで全員に見せます" },
    // 시민 편에서 만나는 인물 보스(기본 테마 아오이 편의 이진우)
    { n: 26, title: "가장 큰 거짓말|The Biggest Lie|いちばん大きなうそ", fight: true, boss: true, tier: "master", goal: "거짓 신고에 속지 말고, 소동이 나기 전의 기록으로 찾기|Ignore the false reports and go by the records from before the panic|うその通報にだまされず、騒ぎの前の記録で探す" },
    // 새 이웃의 이야기에 나오는 보스(뮤트, 오버타임, 라스트콜, 페이오프, 피스트, 블롯, 스태틱, 레거시)
    { n: 27, title: "끝나지 않는 밤|The Night That Won't End|終わらない夜", fight: true, boss: true, tier: "master", goal: "보스가 기술을 쓰면 시키는 일부터 하고, 기록은 그다음에 견주기|When the boss uses its technique, do what you are told first and compare records after that|ボスが技を使ったら、まず言われたことをして、記録を比べるのはその後" },
  ];
  // 친구의 질문: [질문, 좋은 답, 그 대답, 다른 답, 그 대답, 함께 볼 말과 기록]. 게임에서 이기는 데 꼭 필요한 생각만 묻는다.
  const ASKS = {
    3: [
      ["말과 기록을 나란히 놓았어. 뭐가 이상해?|Here are the words and the record. What is odd?|言葉と記録を並べたよ。何がおかしい？", "대치동이라는데 기록은 역삼동이야|They say Daechi, but the record says Yeoksam|テチ洞と言うのに記録はヨクサム洞", "맞아. 말한 곳과 기록이 다르면 거짓말이야.|Right. When the place and the record differ, it is a lie.|そう。言った場所と記録が違えば、うそだよ。", "대답이 너무 짧아|The answer is too short|答えが短すぎる", "짧은 건 괜찮아. 말한 곳과 기록된 곳이 달라. 그게 거짓말이야.|Short is fine. The place they say and the place on record differ. That is the lie.|短いのは平気。言った場所と記録の場所が違う。それがうそだよ。", ["메이벨|Mabel|メイベル", "저는 대치동에 있었어요.|I was in Daechi.|テチ洞にいました。", "역삼동|Yeoksam|ヨクサム洞"]],
      ["그럼 팔레는 어때?|Then what about Palle?|じゃあパレはどう？", "말과 기록이 같아. 먼저 빼 두자|Words and record match. Set Palle aside|言葉と記録が同じ。先に外そう", "응. 맞는 사람부터 빼면 볼 사람이 줄어들어.|Yes. Clear those who match, and fewer are left to check.|うん。合う人から外せば、見る人が減るよ。", "팔레도 수상해|Palle is suspicious too|パレも怪しい", "기록이 말과 똑같아. 맞는 사람은 빼고, 다른 사람을 보자.|The record matches the words. Set Palle aside and look at the others.|記録は言葉と同じ。合う人は外して、ほかの人を見よう。", ["팔레|Palle|パレ", "저는 삼성동에 있었어요.|I was in Samseong.|サムソン洞にいました。", "삼성동|Samseong|サムソン洞"]],
      ["이 말이 왜 중요할까?|Why does this matter?|この言葉がなぜ大事？", "메이벨이 대치동에 없었다는 뜻이야|It means Mabel was not in Daechi|メイベルがテチ洞にいなかったという意味", "그렇지! 이제 이 이유를 적어서 투표에 올리면 돼.|Exactly! Now write that reason and propose a vote.|そう！あとはこの理由を書いて投票を提案すればいい。", "헤디가 범인이라는 뜻이야|It means Hedy did it|ヘディが犯人という意味", "헤디는 말과 기록이 같아. 메이벨이 거기 없었다는 증거가 하나 더 생긴 거야.|Hedy's words match the record. It is one more proof that Mabel was not there.|ヘディは言葉と記録が同じ。メイベルがいなかった証拠がもう一つできたんだよ。", ["헤디|Hedy|ヘディ", "저 대치동인데 메이벨은 못 봤어요.|I was in Daechi and never saw Mabel.|テチ洞にいましたが、メイベルは見てません。", "대치동|Daechi|テチ洞"]],
    ],
    2: [
      ["그 근처에 두 명이 있었어. 누구부터 볼까?|Two people were around there. Who first?|近くに二人いたよ。誰から見る？", "사건이 난 그 시각에 있던 사람|Whoever was there at that very time|事件のその時刻にいた人", "맞아. 시각이랑 장소가 둘 다 맞아야 해.|Right. Both the time and the place must match.|そう。時刻と場所、両方合わないとね。", "조금 뒤에 지나간 사람|Whoever passed by a bit later|少し後に通った人", "나중에 온 사람은 그냥 지나간 걸 수도 있어. 시각부터 맞춰 보자.|Someone who came later may just be passing by. Match the time first.|後から来た人はただ通っただけかも。まず時刻を合わせよう。"],
    ],
    4: [
      ["채팅에서 한마디도 안 하는 사람은 어떻게 할까?|What about someone who never says a word?|チャットで一言も話さない人はどうする？", "어디 있었는지 물어본다|Ask where they were|どこにいたか聞く", "좋아. 대답이 나오면 기록이랑 맞춰 보면 돼.|Good. Then check the answer against the record.|いいね。答えが出たら記録と合わせればいい。", "바로 투표에 올린다|Put them up for a vote|すぐ投票にかける", "조용하다고 다 마피아는 아니야. 먼저 물어보자.|Quiet doesn't always mean Mafia. Let's ask first.|静かだからってマフィアとは限らない。まず聞いてみよう。"],
    ],
    6: [
      ["빨간 핀이 다가와. 어떻게 할까?|A red pin is coming closer. What do we do?|赤いピンが近づいてくる。どうする？", "버스를 타고 멀리 간다|Take a bus far away|バスで遠くへ行く", "그래. 멀어지면 쫓아오기 어려워.|Yes. The farther you are, the harder it is to follow.|そう。遠いほど追いにくい。", "사람들이 모인 곳에 숨는다|Hide where people gather|人が集まっている所に隠れる", "셋 이상 모이면 빨간 핀이 안 보여. 누가 마피아인지 모른 채로 있게 돼.|With three or more together, the red pin does not show. You would not know who is the Mafia.|3人以上集まると赤いピンが見えない。誰がマフィアか分からないままだよ。"],
    ],
    8: [
      ["불이 꺼졌는데, 의심스러운 사람이 생겼어. 뭐부터 할까?|It's dark, and someone looks suspicious. What first?|暗い中で、怪しい人が出た。何からする？", "불부터 고친다|Fix the lights first|まず明かりを直す", "맞아. 불이 켜져야 멀리 있는 사람의 기록도 다시 보여.|Right. We can't see faraway records again until the lights are on.|そう。明かりが戻らないと、遠くの人の記録も見えないからね。", "바로 투표를 연다|Open a vote right away|すぐ投票を開く", "지금은 기록이 안 보여서 확인할 수가 없어. 불부터 켜자.|We can't see the records now, so we can't check. Lights first.|今は記録が見えなくて確かめられない。まず明かりをつけよう。"],
    ],
    10: [
      ["암살한 다음에는 뭘 먼저 할까?|What comes first after an assassination?|暗殺した後、まず何をする？", "본 사람이 있는지 살핀다|Check for witnesses|見た人がいないか確かめる", "맞아. 본 행인을 막고, 그다음 피를 씻어.|Right. Stop the witness, then wash the blood.|そう。見た通行人を止めて、次に血を洗って。", "바로 다음 사람을 찾는다|Look for the next target|すぐ次の人を探す", "피가 묻은 채로 다니면 금방 들켜. 흔적부터 지우자.|With blood on you, you get caught fast. Clean up first.|血がついたままだとすぐばれる。まず跡を消そう。"],
    ],
    12: [
      ["상대가 한 칸을 계속 지켜보고 있어.|They keep watching one area.|相手が1マスをずっと見張ってる。", "다른 동네에서 움직인다|Move in another part of town|別の町で動く", "좋아. 안 보는 곳이 네 무대야.|Good. Your stage is where they are not looking.|いいね。見ていない場所があなたの舞台。", "그 칸에서 빨리 끝낸다|Finish quickly right there|そのマスで素早く終わらせる", "거기 있으면 모두에게 보여. 자리를 옮겨.|Everyone can see you there. Move somewhere else.|そこにいると全員に見える。場所を変えて。"],
    ],
    14: [
      ["사건 직전에는 가까이 있다가, 바로 멀리 가 버린 사람이 있어.|Someone was close just before it happened, then went far away at once.|事件の直前は近くにいて、すぐ遠くへ行った人がいる。", "왜 급히 떠났는지 물어본다|Ask why they left in a hurry|なぜ急いで離れたか聞く", "좋아. 대답이 기록과 다르면 그 사람이야.|Good. If the answer doesn't fit the record, that's the one.|いいね。答えが記録と違えば、その人だよ。", "지금은 멀리 있으니 괜찮다|They're far away now, so it's fine|今は遠くにいるから大丈夫", "떠나기 전에 거기 있었잖아. 이유는 물어보자.|They were there before leaving. Let's ask why.|離れる前はそこにいたんだよ。理由は聞いてみよう。"],
    ],
    16: [
      ["두 사람이 서로 같이 있었다고 말해. 믿어도 될까?|Two people say they were together. Can we trust that?|二人がお互いに一緒にいたって言ってる。信じていい？", "두 사람의 기록을 따로 본다|Check each record separately|二人の記録を別々に見る", "맞아. 말은 맞춰도 기록까지 맞추기는 어려워.|Right. Matching words is easy. Matching records isn't.|そう。言葉は合わせられても、記録まで合わせるのは難しい。", "둘이 말이 같으니 믿는다|Their stories match, so trust them|話が同じだから信じる", "둘 다 마피아라면 서로 감싸 줄 거야. 기록도 보자.|If both are Mafia, they'd cover for each other. Check the records too.|二人ともマフィアなら、かばい合うはず。記録も見よう。"],
    ],
    18: [
      ["폭탄을 피해서 나왔어. 그다음엔 어디로 갈까?|You got away from the bomb. Where to next?|爆弾から逃げられた。次はどこへ行く？", "사람이 몰리지 않은 곳|Somewhere not crowded|人が集まっていない所", "맞아. 도망친 사람들이 몰린 곳을 노릴 수도 있으니까.|Right. They may go for the place everyone ran to.|そう。みんなが逃げた先を狙うかもしれないから。", "모두가 도망친 곳|Where everyone ran|みんなが逃げた所", "셋 이상 모이면 마피아가 와도 알림이 없어. 흩어지자.|With three or more together, there is no alert when the Mafia comes. Let's split up.|3人以上集まると、マフィアが来ても知らせがない。散らばろう。"],
    ],
    19: [
      ["네가 마피아라면 투표 때 어떻게 할래?|If you were the Mafia, what would you do in a vote?|あなたがマフィアなら、投票でどうする？", "시민끼리 의심하게 둔다|Let citizens suspect each other|市民同士で疑わせておく", "그렇지. 그러니까 남을 몰아가는 사람도 살펴봐.|Exactly. So watch whoever pushes blame on others.|そうだね。だから人を追い込む人も見て。", "제일 먼저 나선다|Take the lead|真っ先に前に出る", "눈에 띄면 위험해. 불만 붙이고 물러날 거야.|Standing out is risky. They stir things up and step back.|目立つと危ない。火だけつけて下がるはず。"],
      ["누구를 먼저 노릴래?|Who would you go for first?|誰を先に狙う？", "추리를 잘하는 시민|The citizen who reasons well|推理がうまい市民", "맞아. 그러니 단서를 찾으면 바로 모두에게 알려.|Right. So share a clue the moment you find it.|そう。だから手がかりはすぐみんなに知らせて。", "가장 조용한 시민|The quietest citizen|一番静かな市民", "조용한 사람은 덜 급해. 추리를 잘하는 사람이 먼저야.|The quiet one can wait. The sharp one goes first.|静かな人は後回し。推理がうまい人が先。"],
      ["사건이 한참 없어. 왜일까?|No incident for a while. Why?|しばらく事件がない。なぜだろう？", "우리가 모이길 기다린다|They are waiting for us to gather|私たちが集まるのを待ってる", "맞아. 한곳에 모여 있으면 한꺼번에 당할 수 있어.|Right. If we are all in one place, they can get us all at once.|そう。一か所に集まると、まとめて狙われる。", "마피아가 포기했다|The Mafia gave up|マフィアがあきらめた", "포기는 없어. 우리가 모이기를 기다리는 거야.|They never give up. They are waiting for us to gather.|あきらめはしない。集まるのを待ってる。"],
    ],
    20: [
      ["이번 상대는 위치 기록까지 속인대. 뭘 더 봐야 할까?|This one can even fake location records. What else should we check?|今度の相手は位置記録までごまかすって。ほかに何を見る？", "목격 글과 사람들의 말|The witness posts and what people say|目撃の投稿とみんなの話", "맞아. 하나가 이상하면 다른 걸로 확인하자. 끝까지 같이 가.|Right. If one thing looks off, we check another. Together to the end.|そう。ひとつが変なら、ほかで確かめよう。最後まで一緒に。", "그래도 위치 기록만|Still just the location records|それでも位置記録だけ", "이번만은 하나로는 부족해. 목격 글이랑 사람들 말도 같이 보자.|This time one clue isn't enough. Check the posts and what people say too.|今回はひとつじゃ足りない。目撃の投稿とみんなの話も見よう。"],
    ],
  };
  const AFTER = {
    lose: { bold: "아깝다! 한 번만 더 해 보자!|So close! One more try!|惜しい！もう1回だけやろう！", calm: "괜찮아. 어디서 놓쳤는지는 알았잖아.|It is fine. Now you know where it slipped.|大丈夫。どこで逃したかは分かったよね。", kind: "괜찮아요. 저는 계속 같이 있을게요.|It is okay. I will stay with you.|大丈夫。私はずっと一緒にいます。" },
    end: { bold: "다음 사건도 나랑 가자. 약속!|Come with me on the next case too. Promise!|次の事件も一緒に行こう。約束！", calm: "너랑 있으면 조용한 날도 나쁘지 않아.|With you, even a quiet day is not bad.|あなたといると、静かな日も悪くない。", kind: "내일도, 모레도 곁에 있을게요.|I will be by your side tomorrow, and the day after.|明日も、あさっても、そばにいます。" },
  };
  const TYPES = { bold: "활발한 앞장이|The bold leader|元気な先頭役", calm: "차분한 분석가|The calm analyst|冷静な分析役", kind: "다정한 도우미|The kind helper|やさしい助け役" };
  // 주인공을 고를 때 하는 말
  const HELLO = {
    hanbyeol: "내 감을 믿어! …아, 기록도 볼게.|Trust my gut! ...Okay, I will check the records too.|私の勘を信じて！…あ、記録も見るね。",
    seoyun: "말보다 기록. 그게 내 방식이야.|Records over words. That is how I work.|言葉より記録。それが私のやり方。",
    yuna: "비 오는 날엔 제가 우산이 되어 드릴게요.|On rainy days, let me be your umbrella.|雨の日は、私が傘になりますね。",
    lea: "무서우면 내 뒤에 서. 불은 내가 들게.|If you are scared, stand behind me. I will hold the light.|怖いなら私の後ろに。明かりは私が持つ。",
    eve: "이 마을의 밤은 익숙해. 길을 알려 줄게.|I know the nights of this village. I will show you the way.|この村の夜には慣れてる。道を教えるよ。",
    mori: "발소리가 들리면… 제 손을 잡으세요.|If you hear footsteps... hold my hand.|足音が聞こえたら…私の手を握ってください。",
    mochi: "나쁜 냥이는 내가 혼내 줄 거다냥!|I will scold that naughty kitty, meow!|いじわるな子は私がしかるにゃ！",
    latte: "간식은 추리가 끝난 다음이야.|Snacks come after the case.|おやつは推理が終わってから。",
    pudding: "꼬리가 절로 흔들려요멍! 같이 가요멍!|My tail is wagging, woof! Let us go together, woof!|しっぽが勝手にふれちゃうわん！一緒に行こうわん！",
    neon: "신호 잡혔어. 달릴 준비 됐지?|Signal locked. Ready to run?|信号をつかんだ。走る準備はいい？",
    arc: "로그는 전부 읽었어. 이제 네 차례야.|I read every log. Your turn.|ログは全部読んだ。次はあなたの番。",
    yuki: "연결이 끊겨도 제가 다시 찾을게요.|Even if we disconnect, I will find you again.|接続が切れても、また見つけますね。",
    ria: "검은 내가 들게. 길은 네가 정해.|I carry the sword. You choose the path.|剣は私が持つ。道はあなたが決めて。",
    serena: "주문보다 중요한 건 관찰이야.|Observation matters more than spells.|呪文より大事なのは観察だよ。",
    miel: "다치면 언제든 저에게 오세요.|If you get hurt, come to me any time.|けがをしたら、いつでも私の所へ。",
    marie: "보물보다 먼저, 배신자부터 찾자!|Before the treasure, let us find the traitor!|宝より先に、裏切り者を見つけよう！",
    coral: "바다는 거짓말을 하지 않아. 사람이 하지.|The sea does not lie. People do.|海はうそをつかない。つくのは人。",
    isla: "밧줄은 튼튼해요. 저도 그렇고요!|The ropes are strong. So am I!|ロープは丈夫です。私もですよ！",
    nova: "엔진 뜨겁다! 어디부터 갈까?|Engines are hot! Where to first?|エンジン全開！どこから行く？",
    luna: "조용한 우주에서는 작은 소리도 들려.|In quiet space, you hear every small sound.|静かな宇宙では、小さな音も聞こえる。",
    stella: "길을 잃으면 저를 찾아요. 반짝이고 있을게요.|If you get lost, look for me. I will be shining.|迷ったら私を探して。光っていますから。",
    pi: "일단 돌려 보자! 안 되면 고치면 되지.|Just run it! If it breaks, we fix it.|とりあえず動かそう！だめなら直せばいい。",
    ruby: "버그는 거짓말을 안 해. 로그를 봐.|Bugs do not lie. Read the log.|バグはうそをつかない。ログを見て。",
    lint: "틀린 곳은 제가 밑줄 그어 둘게요.|I will underline the mistakes for you.|間違いには私が下線を引いておきますね。",
  };
  // 스타일별 이야기. citizen·mafia 의 clue 는 배우는 문제마다 나오는 말로, TUTORIAL_COURSES 의 steps 와 개수와 순서가 같다.
  // tale: 편마다 안내하는 이가 하는 말. boss: [이름, 싸우기 전 한마디, 졌을 때]
  const WORLDS = {
    classic: {
      guide: "라꾸|Raku|ラク",
      citizen: {
        clue: [
          "방금 피코가 암살당했습니다. 누가 그랬는지 아직 아무도 모릅니다.|Pico was just assassinated. Nobody knows who did it yet.|たった今、ピコが暗殺されました。犯人はまだ誰にも分かりません。",
          "지나가던 행인이 본 것을 글로 올렸습니다.|A passerby posted what they saw.|通りすがりの通行人が、見たことを投稿しました。",
          "참가자 창에는 모두가 언제 어디 있었는지 저절로 남습니다.|The players window automatically keeps when and where everyone was.|参加者の画面には、全員がいつどこにいたかが自動で残ります。",
          "그때 그곳에 있던 사람은 메이벨뿐입니다. 하지만 우연일 수도 있습니다.|Only Mabel was there at that time. But it could be a coincidence.|その時そこにいたのはメイベルだけです。でも偶然かもしれません。",
          "메이벨은 대치동에 있었다고 합니다. 그런데 기록에는 역삼동입니다.|Mabel claims to have been in Daechi. But the record says Yeoksam.|メイベルはテチ洞にいたと言います。でも記録ではヨクサム洞です。",
          "마피아가 다가옵니다! 지도의 [빨간 핀]이 마피아입니다. 250m 안에 들어오면 보입니다.|The Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|マフィアが近づいています！地図の[赤いピン]がマフィアです。250m以内に入ると見えます。",
          "이제 모두에게 이유를 알리고 투표를 제안할 차례입니다.|Now tell everyone your reason and propose a vote.|次はみんなに理由を伝えて、投票を提案する番です。",
          "투표가 열렸습니다. 2분 안에 절반이 넘는 표가 모이면 바로 끝납니다.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まりました。2分以内に過半数の票が集まれば、すぐ終わります。",
        ],
        end: "거리에 다시 조용한 밤이 왔습니다.|The streets are quiet again.|街に静かな夜が戻りました。",
      },
      mafia: {
        intro: "이번에는 반대편입니다. 당신이 마피아입니다. 시민인 척하면서 시민 수를 줄이세요. 시민과 마피아의 수가 같아지면 이깁니다.|Now the other side: you are the Mafia. Act like a citizen and reduce their number. You win when both sides are equal in number.|今度は反対側、あなたがマフィアです。市民のふりをして市民の数を減らしましょう。市民とマフィアの数が同じになれば勝ちです。",
        clue: [
          "지금은 시민 3명, 마피아 1명입니다. 혼자 있는 사람을 노려야 들키지 않습니다.|There are 3 citizens and 1 Mafia. Go for someone who is alone so nobody sees you.|今は市民3人、マフィア1人です。1人でいる人を狙わないと見つかります。",
          "피코가 바로 앞에 있습니다. 피코 화면에도 내가 보이니 서둘러야 합니다.|Pico is right in front of you. You show on Pico's screen too, so hurry.|ピコが目の前にいます。相手の画面にも自分が見えるので急ぎましょう。",
          "행인이 봤습니다! 몇 초 뒤면 SNS에 글이 올라가고, 내 옷에는 피가 묻어 있습니다.|A passerby saw it! In a few seconds they will post on the Feed, and there is blood on your clothes.|通行人に見られました！数秒後にはSNSに投稿され、服には血がついています。",
          "행인은 막았습니다. 이제 옷에 묻은 피를 지울 차례입니다. 지도에서 [화장실]을 찾으세요.|The passerby is dealt with. Now wash off the blood. Find a [restroom] on the map.|通行人は止めました。次は服の血を落とす番です。地図で[トイレ]を探しましょう。",
          "그때 어디 있었냐는 질문이 왔습니다. 내 기록은 [도곡동]입니다. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있습니다.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれました。自分の記録は[トゴク洞]です。暗殺した後の最初のチャットは、決まった文字数でしか送れません。",
          "클라라가 팔레를 의심해 투표가 열렸습니다. 지금은 시민 2명, 마피아 1명입니다.|Clara suspects Palle and a vote has opened. There are 2 citizens and 1 Mafia left.|クララがパレを疑い、投票が始まりました。今は市民2人、マフィア1人です。",
        ],
        end: "끝까지 아무도 당신을 의심하지 않았습니다.|Nobody suspected you to the very end.|最後まで誰もあなたを疑いませんでした。",
      },
      boss: {
        4: ["시그널|Signal|シグナル", "빨간불이야. 여기서부터는 아무도 못 지나가.|Red light. No one passes beyond this point.|赤信号よ。ここから先は誰も通さない。", "신호가… 바뀌었네.|The light… changed.|信号が…変わったのね。"],
        8: ["블라인드|Blind|ブラインド", "불을 끌게. 어두우면 아무도 나를 못 보니까.|I will turn off the lights. In the dark, no one can see me.|明かりを消すね。暗ければ、誰も私を見られないから。", "눈이… 부셔.|It is… too bright.|まぶしい…。"],
        12: ["하운드|Hound|ハウンド", "냄새로 다 알아. 너 지금, 무서워하고 있지.|I can smell it. You are scared right now.|匂いで全部わかる。今、怖がってるね。", "증거가… 없어. 이번만 놓아준다.|No… evidence. I will let you go this once.|証拠が…ない。今回だけは見逃す。"],
        14: ["네로|Nero|ネロ", "뒤를 봐. 아니, 이미 늦었어.|Look behind you. No, too late.|後ろを見て。いいえ、もう遅い。", "발소리를… 들켰네.|You heard… my steps.|足音を…聞かれたのね。"],
        18: ["해피|Happy|ハッピー", "와 줬구나! 선물은 두 개야. 셋을 세면 열려!|You came! There are two presents. They open on three!|来てくれたんだ！プレゼントは二つ。三つ数えたら開くよ！", "심지가… 꺼졌어. 재미없어.|The fuse… went out. How boring.|導火線が…消えちゃった。つまんない。"],
        20: ["검은 우산|Black Umbrella|黒い傘", "기록은 전부 형사님이 쓰신 거예요. 저는 커피만 드렸고요.|You wrote every record, Detective. I only served the coffee.|記録は全部、刑事さんが書いたものです。僕はコーヒーを出しただけ。", "…비가, 그쳤네요.|...The rain has stopped.|…雨が、やみましたね。"],
        24: ["수첩 든 형사|The Detective With the Notebook|手帳の刑事", "멈춰요. 이번에는, 그냥 지나치지 않아요.|Stop right there. This time, I won't walk past you.|止まって。今度は、通りすぎません。", "…커피 향. 늘, 여기 있었구나.|...The smell of coffee. You were here all along.|…コーヒーの香り。ずっと、ここにいたんだ。"],
        26: ["블러프|Bluff|ブラフ", "저는 여러분 편입니다. 정말로요.|I am on your side. Truly.|私は皆さんの味方です。本当に。", "…어. 왜, 안 속지?|...Huh. Why is nobody falling for it?|…あれ。どうして、だまされないんです？"],
        27: ["뮤트|Mute|ミュート", "(노란 쪽지) 시간이 다 됐습니다. 이제, 조용히 해 주세요.|(A yellow note) We are out of time. Now, please be quiet.|（黄色いメモ）お時間になりました。もう、静かにしてください。", "(노란 쪽지) …벨이, 아직 울려요. 누가 좀, 받아 주세요.|(A yellow note) ...It's still ringing. Please, somebody answer it.|（黄色いメモ）…ベルが、まだ鳴っています。誰か、出てください。"],
      },
    },
    horror: {
      guide: "촛불지기 할멈|The Candle Keeper|ろうそく守の老婆",
      citizen: {
        clue: [
          "비명이 들렸다. 피코가 암살당했다. 누구 짓인지 아무도 모른다.|A scream. Pico was assassinated. No one knows by whom.|悲鳴が聞こえた。ピコが暗殺された。誰の仕業か誰も知らない。",
          "겁에 질린 행인이 본 것을 적어 두었다.|A frightened passerby wrote down what they saw.|怯えた通行人が、見たことを書き残した。",
          "이곳은 발자국을 잊지 않는다. 참가자 창에 모두가 언제 어디 있었는지 저절로 남는다.|This place never forgets a footprint. The players window keeps when and where everyone was.|この地は足跡を忘れない。参加者の画面に、全員がいつどこにいたかが自動で残る。",
          "그 시각 그곳에 있던 자는 메이벨뿐이다. 하지만 우연히 지나갔을 수도 있다.|Only Mabel was there at that hour. But maybe it was just a passing visit.|その時そこにいたのはメイベルだけだ。だが偶然通っただけかもしれない。",
          "메이벨은 대치동에 있었다고 한다. 기록에는 역삼동이라고 적혀 있다.|Mabel claims to have been in Daechi. The record says Yeoksam.|メイベルはテチ洞にいたと言う。記録にはヨクサム洞と書かれている。",
          "뒤를 봐라. 마피아가 다가온다! 지도의 [빨간 핀]이 마피아다. 250m 안에 들어오면 보인다.|Look behind you. The Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|後ろを見ろ。マフィアが来る！地図の[赤いピン]がマフィアだ。250m以内に入ると見える。",
          "이제 모두에게 이유를 알리고 투표를 제안할 때다.|Now tell everyone your reason and propose a vote.|さあ、みんなに理由を伝えて投票を提案する時だ。",
          "투표가 열렸다. 2분 안에 절반이 넘는 표가 모이면 바로 끝난다.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まった。2分以内に過半数の票が集まれば、すぐ終わる。",
        ],
        end: "촛불이 다시 밝아졌다. 곧 아침이 온다.|The candles burn bright again. Morning is near.|ろうそくが再び明るくなった。もうすぐ朝だ。",
      },
      mafia: {
        intro: "이번에는 네가 마피아다. 평범한 척하며 시민을 하나씩 줄여라. 시민과 마피아의 수가 같아지면 이긴다.|This time you are the Mafia. Act normal and reduce the citizens one by one. You win when both sides are equal in number.|今度はお前がマフィアだ。普通のふりをして市民を1人ずつ減らせ。市民とマフィアの数が同じになれば勝ちだ。",
        clue: [
          "시민은 3명, 마피아는 너 하나다. 혼자 있는 자를 노려야 들키지 않는다.|3 citizens, and you alone. Hunt the one with no one around, or you will be seen.|市民は3人、マフィアはお前1人だ。1人でいる者を狙わないと見つかる。",
          "피코가 바로 앞에 있다. 저쪽에서도 네가 보이니 서둘러라.|Pico is right in front of you. Pico can see you too, so hurry.|ピコが目の前にいる。向こうからもお前が見える。急げ。",
          "행인이 보고 말았다! 몇 초 뒤면 SNS에 글이 올라가고, 네 옷에는 피가 묻어 있다.|A passerby saw it! In a few seconds they will post on the Feed, and your clothes are stained with blood.|通行人に見られた！数秒後にはSNSに投稿され、お前の服には血がついている。",
          "행인의 입은 막았다. 이제 옷에 묻은 피를 지워라. 지도에서 [화장실]을 찾아라.|The passerby is silenced. Now wash off the blood. Find a [restroom] on the map.|通行人の口は封じた。次は服の血を落とせ。地図で[トイレ]を探せ。",
          "그때 어디 있었냐고 묻는다. 네 기록은 [도곡동]이다. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있다.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれた。お前の記録は[トゴク洞]だ。暗殺した後の最初のチャットは、決まった文字数でしか送れない。",
          "클라라가 팔레를 의심해 투표가 열렸다. 남은 시민은 2명, 마피아는 1명이다.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia remain.|クララがパレを疑い、投票が始まった。残った市民は2人、マフィアは1人だ。",
        ],
        end: "안개가 더 짙어졌다. 이제 이곳은 네 것이다.|The fog grows thicker. This place is yours now.|霧がさらに濃くなった。ここはもうお前のものだ。",
      },
      boss: {
        4: ["헤드리스|Headless|ヘッドレス", "자리가 하나 비어 있소. 타시오. 머리는 두고.|One seat is empty. Get in. Leave your head.|席が一つ空いている。乗られよ。頭は置いて。", "바퀴가… 부서졌다.|The wheel… is broken.|車輪が…壊れた。"],
        8: ["글룸|Gloom|グルーム", "꺼지지 마라. 내 배 속에서, 언제까지나.|Do not go out. Burn in my belly, forever.|消えるな。私の腹の中で、いつまでも。", "뜨거워… 불이 뜨거워…|It burns… the fire burns…|熱い…火が熱い…。"],
        12: ["워치맨|Watchman|ウォッチマン", "나가지 마라. 안에 있으면 안전하다.|Do not go out. Inside, you are safe.|出ていくな。中にいれば安全だ。", "눈이… 흐려진다.|My eye… grows dim.|目が…かすむ。"],
        14: ["포그|Fog|フォグ", "눈을 깜빡이지 마. 그때마다 한 걸음씩 가까워지니까.|Do not blink. I come one step closer each time.|まばたきしないで。そのたびに一歩ずつ近づくから。", "안개가… 걷힌다.|The mist… is clearing.|霧が…晴れていく。"],
        18: ["피에로|Pierrot|ピエロ", "와 줬구나! 앉아, 앉아! 빈자리가 있으면 안 되거든!|You came! Sit, sit! There must be no empty seats!|来てくれたのね！座って、座って！空席があっちゃだめなの！", "…박수가, 그쳤어.|...The applause has stopped.|…拍手が、やんだ。"],
        20: ["블랭크|Blank|ブランク", "아무도 부르지 않는 사람은, 내 것이야.|Those no one calls for are mine.|誰にも呼ばれない人は、私のもの。", "…부르는 소리가, 들려.|...I can hear someone calling.|…呼ぶ声が、聞こえる。"],
        24: ["빨간 리본|Red Ribbon|赤いリボン", "여기 있죠. 숨소리, 들려요.|You are in there. I can hear you breathing.|いるんでしょう。息、聞こえますよ。", "…역시. 늦게라도, 대답해 주네요.|...I knew it. You do answer, even if it is late.|…やっぱり。遅くても、返事、してくれるんですね。"],
        27: ["오버타임|Overtime|オーバータイム", "아직. 안. 끝났어요. 한 명만 안에 있으면. 안 끝나요.|Not. Over. Yet. If just one stays inside. It won't end.|まだ。終わって。ません。一人だけ中にいれば。終わらない。", "…여섯 시. 여섯 시가, 되어도. 괜찮아요?|...Six. If it turns six. Will that be all right?|…六時。六時に、なっても。大丈夫ですか？"],
      },
    },
    pink: {
      guide: "나비 선생님|Miss Nabi|ナビ先生",
      citizen: {
        clue: [
          "큰일이다냥! 방금 피코가 암살당했다냥. 누가 그랬는지 아무도 모른다냥.|Oh no! Pico was just assassinated. Nobody knows who did it, meow.|大変だにゃ！たった今ピコが暗殺されたにゃ。誰がやったか誰も知らないにゃ。",
          "지나가던 행인이 본 것을 써 놓았다냥.|A passerby wrote down what they saw, meow.|通りすがりの通行人が、見たことを書いてくれたにゃ。",
          "참가자 창에는 모두가 언제 어디 있었는지 저절로 남는다냥.|The players window keeps when and where everyone was, meow.|参加者の画面には、みんながいつどこにいたか自動で残るにゃ。",
          "그때 그곳에 있던 건 메이벨뿐이다냥. 하지만 우연히 지나갔을 수도 있다냥.|Only Mabel was there at that time. But maybe it was just a passing visit, meow.|その時そこにいたのはメイベルだけだにゃ。でも偶然通っただけかもしれないにゃ。",
          "메이벨은 대치동에 있었다고 한다냥. 그런데 기록에는 역삼동이다냥!|Mabel claims to have been in Daechi. But the record says Yeoksam, meow!|メイベルはテチ洞にいたと言うにゃ。でも記録ではヨクサム洞だにゃ！",
          "조심해라냥! 마피아가 다가온다냥. 지도의 [빨간 핀]이 마피아다냥. 250m 안에 들어오면 보인다냥.|Careful! The Mafia is coming. The [red pin] on the map is the Mafia. It shows within 250m, meow.|気をつけるにゃ！マフィアが来るにゃ。地図の[赤いピン]がマフィアだにゃ。250m以内に入ると見えるにゃ。",
          "이제 모두에게 이유를 알리고 투표를 제안하자냥.|Now tell everyone your reason and propose a vote, meow.|次はみんなに理由を伝えて投票を提案するにゃ。",
          "투표가 열렸다냥. 2분 안에 절반이 넘는 표가 모이면 바로 끝난다냥.|The vote is open. It ends as soon as more than half agree within 2 minutes, meow.|投票が始まったにゃ。2分以内に過半数の票が集まれば、すぐ終わるにゃ。",
        ],
        end: "만세! 다 같이 딸기 케이크를 먹는다냥.|Hooray! Strawberry cake for everyone, meow.|やったにゃ！みんなでいちごケーキを食べるにゃ。",
      },
      mafia: {
        intro: "이번에는 네가 마피아다냥! 착한 척하면서 시민을 하나씩 줄여라냥. 시민과 마피아의 수가 같아지면 이긴다냥!|This time you are the Mafia, meow! Act nice and reduce the citizens one by one. You win when both sides are equal in number!|今度はきみがマフィアだにゃ！いい子のふりをして市民を1人ずつ減らすにゃ。市民とマフィアの数が同じになれば勝ちだにゃ！",
        clue: [
          "지금은 시민이 3명, 마피아는 너 하나다냥. 혼자 있는 친구를 노려야 안 들킨다냥.|There are 3 citizens, and just one of you. Go for someone who is alone so nobody sees, meow.|今は市民が3人、マフィアはきみ1人だにゃ。1人でいる子を狙わないと見つかるにゃ。",
          "피코가 바로 앞에 있다냥. 피코도 네가 보이니까 서둘러라냥.|Pico is right in front of you. Pico can see you too, so hurry, meow.|ピコが目の前にいるにゃ。向こうからも見えるから急ぐにゃ。",
          "앗, 행인이 봤다냥! 몇 초 뒤면 SNS에 글이 올라가고, 네 옷에는 피가 묻어 있다냥.|Oops, a passerby saw it! In a few seconds they will post on the Feed, and there is blood on your clothes, meow.|あっ、通行人に見られたにゃ！数秒後にはSNSに投稿されて、服には血がついてるにゃ。",
          "행인은 막았다냥. 이제 옷에 묻은 피를 지우자냥. 지도에서 [화장실]을 찾아라냥.|The passerby is taken care of. Now wash off the blood. Find a [restroom] on the map, meow.|通行人は止めたにゃ。次は服の血を落とすにゃ。地図で[トイレ]を探すにゃ。",
          "그때 어디 있었냐고 묻는다냥. 네 기록은 [도곡동]이다냥. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있다냥.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters, meow.|その時どこにいたか聞かれたにゃ。きみの記録は[トゴク洞]だにゃ。暗殺した後の最初のチャットは、決まった文字数でしか送れないにゃ。",
          "클라라가 팔레를 의심해 투표가 열렸다냥. 남은 시민은 2명, 마피아는 1명이다냥.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia are left, meow.|クララがパレを疑って、投票が始まったにゃ。残った市民は2人、マフィアは1人だにゃ。",
        ],
        end: "히히, 아무도 몰랐다냥. 간식은 다 네 거다냥!|Hehe, nobody knew. All the snacks are yours, meow!|ふふ、誰も気づかなかったにゃ。おやつは全部きみのだにゃ！",
      },
      boss: {
        4: ["퍼프|Puff|パフ", "가지 마. 안아 준다고 했잖아. 이번엔 안 놓을 거야.|Don't go. You said you'd hug me. I won't let go this time.|行かないで。抱っこするって言ったでしょ。今度は離さない。", "…따뜻해. 삼 년 만이야.|...Warm. After three whole years.|…あったかい。三年ぶりだ。"],
        8: ["슬리피|Sleepy|スリーピー", "쉬이… 다들 자자. 꿈에서는 아무도 안 가.|Shh... Everyone, sleep. In dreams, no one leaves.|しーっ…みんな寝よう。夢の中では、誰も行かないの。", "하암… 누가, 아침이래?|Yawn... Who says it's morning?|ふぁ…誰が、朝だって言ったの？"],
        12: ["폭스|Fox|フォックス", "네 말, 세 번 들었어. 세 번 다 조금씩 달랐어.|I heard your story three times. It was a little different each time.|あなたの話、三回聞いた。三回とも、少しずつ違った。", "…찾아냈네. 내가 숨긴 것까지.|...You found it. Even the one I was hiding.|…見つけたね。私が隠してたものまで。"],
        14: ["팁토|Tiptoe|ティプトー", "꼭꼭 숨겨 줄게. 찾으러 올 사람은 없지만.|I'll hide you well. Not that anyone will come looking.|ちゃんと隠してあげる。探しに来る人は、いないけど。", "…들켰다. 들켰다! 나, 들켰어!|...Found. I've been found! Someone found me!|…見つかった。見つかった！私、見つかった！"],
        18: ["팝|Pop|ポップ", "셋 셀 때까지 나만 봐! 하나, 둘…|Look only at me till I count to three! One, two...|三つ数えるまで私だけ見て！いち、に…", "…봤지? 지금, 다 같이 봤지?|...You looked, right? Just now, all of you looked?|…見たよね？今、みんなで見たよね？"],
        20: ["코튼|Cotton|コットン", "읽었으면 대답해. 대답할 때까지, 아무 데도 못 가.|If you read it, answer. Until you do, you're not going anywhere.|読んだなら答えて。答えるまで、どこにも行かせない。", "…실이, 다 풀렸네. 이제 다들 가겠지.|...The thread has all come loose. Now everyone will leave.|…糸が、全部ほどけちゃった。もう、みんな行くんでしょ。"],
        24: ["답장하러 온 고양이|The Cat Who Came to Reply|返事をしに来た猫", "도망쳐 봐라! 답장할 때까지 쫓아간다!|Go on, run! I will chase you until I have replied!|逃げてみなよ！お返事するまで追いかける！", "…찾았다. 늦어서, 미안.|...Found you. Sorry I am late.|…見つけた。遅くなって、ごめん。"],
        27: ["라스트콜|Last Call|ラストコール", "폐장합니다. 먼저 끝내면, 덜 아파요.|Closing time. If you end it first, it hurts less.|閉園です。先に終わらせれば、あまり痛くない。", "…한 장 더, 있나요. 표.|...Is there one more? A ticket.|…もう一枚、ありますか。切符。"],
      },
    },
    cyber: {
      guide: "오퍼레이터 제로|Operator Zero|オペレーター・ゼロ",
      citizen: {
        clue: [
          "경고. 피코의 신호가 끊겼어. 암살당한 거야. 누구 짓인지는 아직 몰라.|Warning. Pico's signal is gone. Assassinated. We do not know by whom yet.|警告。ピコの信号が途絶えた。暗殺された。誰の仕業かはまだ分からない。",
          "지나가던 행인이 본 걸 올렸어.|A passerby posted what they saw.|通りすがりの通行人が、見たことを投稿した。",
          "이 도시는 모든 걸 기록해. 참가자 창에 모두가 언제 어디 있었는지 저절로 남아.|This city logs everything. The players window keeps when and where everyone was.|この街は全てを記録する。参加者の画面に、全員がいつどこにいたかが自動で残る。",
          "그 시각 그곳에 있던 건 메이벨뿐이야. 하지만 우연일 수도 있어.|Only Mabel was there at that time. But it could be a coincidence.|その時そこにいたのはメイベルだけ。でも偶然かもしれない。",
          "메이벨은 대치동에 있었다고 해. 그런데 기록에는 역삼동이야.|Mabel claims to have been in Daechi. But the record says Yeoksam.|メイベルはテチ洞にいたと言う。でも記録ではヨクサム洞だ。",
          "조심해, 마피아가 다가오고 있어! 지도의 [빨간 핀]이 마피아야. 250m 안에 들어오면 보여.|Watch out, the Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|気をつけろ、マフィアが来る！地図の[赤いピン]がマフィアだ。250m以内に入ると見える。",
          "이제 모두에게 이유를 알리고 투표를 제안해.|Now tell everyone your reason and propose a vote.|次はみんなに理由を伝えて投票を提案しろ。",
          "투표가 열렸어. 2분 안에 절반이 넘는 표가 모이면 바로 끝나.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まった。2分以内に過半数の票が集まれば、すぐ終わる。",
        ],
        end: "차단 완료. 네온 불빛이 다시 켜졌어.|Connection cut. The neon is back on.|遮断完了。ネオンがまた灯った。",
      },
      mafia: {
        intro: "이번엔 네가 마피아야. 시민인 척하면서 시민 수를 줄여. 시민과 마피아의 수가 같아지면 이겨.|This time you are the Mafia. Act like a citizen and reduce their number. You win when both sides are equal in number.|今度はお前がマフィアだ。市民のふりをして市民の数を減らせ。市民とマフィアの数が同じになれば勝ちだ。",
        clue: [
          "시민은 3명, 마피아는 너 하나. 혼자 있는 사람을 노려야 안 들켜.|3 citizens, and just you. Go for someone who is alone so nobody sees.|市民は3人、マフィアはお前1人。1人でいるやつを狙わないと見つかる。",
          "피코가 바로 앞이야. 저쪽에도 네가 보이니까 서둘러.|Pico is right in front of you. Pico can see you too, so hurry.|ピコが目の前だ。向こうにもお前が見える。急げ。",
          "행인이 봤어! 몇 초 뒤면 SNS에 글이 올라가고, 네 옷에는 피가 묻어 있어.|A passerby saw it! In a few seconds they will post on the Feed, and there is blood on your clothes.|通行人に見られた！数秒後にはSNSに投稿され、服には血がついている。",
          "행인은 막았어. 이제 옷에 묻은 피를 지워. 지도에서 [화장실]을 찾아.|The passerby is handled. Now wash off the blood. Find a [restroom] on the map.|通行人は止めた。次は服の血を落とせ。地図で[トイレ]を探せ。",
          "그때 어디 있었냐고 물어. 네 기록은 [도곡동]이야. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있어.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれた。お前の記録は[トゴク洞]だ。暗殺した後の最初のチャットは、決まった文字数でしか送れない。",
          "클라라가 팔레를 의심해서 투표가 열렸어. 남은 시민은 2명, 마피아는 1명이야.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia are left.|クララがパレを疑い、投票が始まった。残った市民は2人、マフィアは1人だ。",
        ],
        end: "기록 정리 완료. 아무도 널 못 봤어.|All clear. Nobody saw you.|記録の整理完了。誰もお前を見ていない。",
      },
      boss: {
        4: ["잼|Jam|ジャム", "빨간불이야. 아무도 나를 두고 못 가.|It's red. No one leaves me behind.|赤信号だよ。誰も私を置いていけない。", "…초록불. 가도 돼. 나도, 가도 돼?|...Green light. You can go. Can I go, too?|…青信号。行っていいよ。私も、行っていい？"],
        8: ["블랙아웃|Blackout|ブラックアウト", "도시의 빛을 전부 줘. 그날 하나가 모자랐어.|Give me every light in the city. That day, one was missing.|街の光を全部ちょうだい。あの日、一つ足りなかったの。", "…켜졌어? 그 애 기계도, 켜졌어?|...Is it back on? Is that child's machine on, too?|…ついた？あの子の機械も、ついた？"],
        12: ["K-9|K-9|K-9", "침입자를 감시합니다. 명령은 하나. ‘지켜’.|Watching for intruders. There is only one order. “Guard.”|侵入者を監視します。命令は一つ。「守れ」。", "…명령을, 기다립니다.|...Awaiting orders.|…命令を、待っています。"],
        14: ["고스트|Ghost|ゴースト", "30초 뒤에 만나. 너는 거기 없겠지만.|See you in thirty seconds. Though you won't be there.|三十秒後に会おう。あんたは、いないだろうけど。", "…손, 잡았다. 30초만, 이대로.|...I've got your hand. Just thirty seconds, like this.|…手、つかまえた。三十秒だけ、このまま。"],
        18: ["버스트|Burst|バースト", "0이 될 때까지, 같이 있어 줘.|Stay with me until it hits zero.|0になるまで、一緒にいて。", "…안 터졌네. 그런데 왜, 아직 뛰어?|...It didn't go off. Then why is my heart still beating?|…爆発しなかった。なのに、なんでまだ動いてるの？"],
        20: ["널|Null|ヌル", "이름도, 얼굴도, 목소리도. 지우면, 깨끗해집니다.|The name, the face, the voice. Once erased, all is clean.|名前も、顔も、声も。消せば、きれいになります。", "…정리할 이름이, 없습니다.|...There are no names left to clean up.|…整理する名前が、ありません。"],
        24: ["팔에 적는 요원|The Agent With the Written Arm|腕に書く捜査員", "거기 서, 널. 이번엔 내가 깨어 있어.|Stop right there, Null. This time I'm the one who's awake.|止まれ、ヌル。今度は、私が起きてる。", "…식은 커피 냄새. 널한테서, 왜 그 냄새가 나.|...Cold coffee. Null, why do you smell like that?|…冷めたコーヒーの匂い。どうしてヌルから、その匂いがするの。"],
        27: ["페이오프|Payoff|ペイオフ", "미납이 한 건, 남아 있습니다. …당신입니다.|One account is still unpaid. ...Yours.|未払いが一件、残っています。…あなたです。", "…아무도 문을 안 두드리니까, 조용하더라. 너무.|...No one knocks anymore. It got quiet. Too quiet.|…誰もドアを叩かないと、静かだった。静かすぎた。"],
      },
    },
    dungeon: {
      guide: "길드장 바론|Guildmaster Baron|ギルド長バロン",
      citizen: {
        clue: [
          "급보요! 피코가 암살당했소. 누구의 짓인지 아직 아무도 모르오.|Dire news! Pico was assassinated. No one knows by whom yet.|急報じゃ！ピコが暗殺された。誰の仕業かまだ誰も知らぬ。",
          "지나가던 행인이 본 것을 적어 두었소.|A passerby wrote down what they saw.|通りすがりの通行人が、見たことを書き残した。",
          "마법 장부가 모두의 발자취를 적고 있소. 참가자 창에 언제 어디 있었는지 저절로 남소.|A magic ledger tracks every step. The players window keeps when and where everyone was.|魔法の帳簿が皆の足取りを記しておる。参加者の画面に、いつどこにいたかが自動で残る。",
          "그 시각 그곳에 있던 자는 메이벨뿐이오. 허나 우연일 수도 있소.|Only Mabel was there at that hour. Yet it may be a coincidence.|その時そこにいたのはメイベルだけじゃ。だが偶然かもしれぬ。",
          "메이벨은 대치동에 있었다고 하오. 그런데 기록에는 역삼동이오.|Mabel claims to have been in Daechi. But the record says Yeoksam.|メイベルはテチ洞にいたと言う。だが記録ではヨクサム洞じゃ。",
          "조심하시오, 마피아가 다가오고 있소! 지도의 [빨간 핀]이 마피아요. 250m 안에 들어오면 보이오.|Beware, the Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|気をつけよ、マフィアが近づいておる！地図の[赤いピン]がマフィアじゃ。250m以内に入ると見える。",
          "이제 모두에게 이유를 알리고 투표를 제안할 때요.|Now tell everyone your reason and propose a vote.|次は皆に理由を伝え、投票を提案する時じゃ。",
          "투표가 열렸소. 2분 안에 절반이 넘는 표가 모이면 바로 끝나오.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まった。2分以内に過半数の票が集まれば、すぐ終わる。",
        ],
        end: "변장이 벗겨졌소. 오늘 저녁은 길드가 사겠소!|The disguise is off. Dinner is on the guild tonight!|変装が解けた。今夜の夕食はギルドのおごりじゃ！",
      },
      mafia: {
        intro: "이번에는 그대가 마피아요. 동료인 척하며 시민을 하나씩 줄이시오. 시민과 마피아의 수가 같아지면 이기오.|This time you are the Mafia. Pose as a comrade and reduce the citizens one by one. You win when both sides are equal in number.|今度はそなたがマフィアじゃ。仲間のふりをして市民を1人ずつ減らすのじゃ。市民とマフィアの数が同じになれば勝ちじゃ。",
        clue: [
          "지금은 시민 3명, 마피아는 그대 하나요. 혼자 있는 자를 노려야 들키지 않소.|There are 3 citizens, and you alone. Go for the one with no one around, or you will be seen.|今は市民3人、マフィアはそなた1人じゃ。1人でいる者を狙わねば見つかる。",
          "피코가 바로 앞에 있소. 저쪽에서도 그대가 보이니 서두르시오.|Pico is right in front of you. Pico can see you too, so make haste.|ピコが目の前におる。向こうからもそなたが見える。急ぐのじゃ。",
          "행인이 보고 말았소! 몇 초 뒤면 SNS에 글이 올라가고, 그대 옷에는 피가 묻어 있소.|A passerby saw it! In a few seconds they will post on the Feed, and there is blood on your clothes.|通行人に見られた！数秒後にはSNSに投稿され、そなたの服には血がついておる。",
          "행인은 막았소. 이제 옷에 묻은 피를 지우시오. 지도에서 [화장실]을 찾으시오.|The passerby is dealt with. Now wash off the blood. Find a [restroom] on the map.|通行人は止めた。次は服の血を落とすのじゃ。地図で[トイレ]を探すがよい。",
          "그때 어디 있었냐고 묻소. 그대의 기록은 [도곡동]이오. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있소.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれた。そなたの記録は[トゴク洞]じゃ。暗殺した後の最初のチャットは、決まった文字数でしか送れぬ。",
          "클라라가 팔레를 의심해 투표가 열렸소. 남은 시민은 2명, 마피아는 1명이오.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia remain.|クララがパレを疑い、投票が始まった。残った市民は2人、マフィアは1人じゃ。",
        ],
        end: "끝내 아무도 가면 뒤를 보지 못했소.|No one ever saw behind the mask.|ついに誰も仮面の裏を見なかった。",
      },
      boss: {
        4: ["게이트|Gate|ゲート", "웃으며 부탁하지 마라. 그 얼굴이, 제일 무섭다.|Do not ask with a smile. That is the face I fear most.|笑って頼むな。その顔が、いちばん恐ろしい。", "…두 번째로, 열었다. 이번에는, 우는 자였다.|...I opened it a second time. This time, for one who wept.|…二度目を、開けた。今度は、泣く者だった。"],
        8: ["녹턴|Nocturne|ノクターン", "앉게. 마지막 곡이 끝날 때까지, 아무도 못 나가네.|Sit. No one leaves until the last piece is over.|座りたまえ。最後の曲が終わるまで、誰も出られない。", "…박수인가? 정말로, 박수인가?|...Is that applause? Is it truly applause?|…拍手か？本当に、拍手なのか？"],
        12: ["세인트|Saint|セイント", "빛 아래 서라. 숨긴 것을, 내가 읽겠다.|Stand beneath the light. I will read what you hide.|光の下に立て。隠したものを、私が読む。", "…눈을 감아도, 보이는군. 나의 거짓이.|...Even with my eyes shut, I see it. My own lie.|…目を閉じても、見える。私の嘘が。"],
        14: ["녹스|Nox|ノクス", "네 그림자, 한 번만 입어 볼게.|Let me try on your shadow. Just once.|あなたの影、一回だけ着てみるね。", "…내 그림자가, 어느 거였지?|...Which one was my shadow?|…私の影、どれだったっけ？"],
        18: ["플레어|Flare|フレア", "부러진 검은 전부 녹인다. 부러뜨린 자도.|I melt down every broken sword. And those who broke them.|折れた剣は全部溶かす。折ったやつもだ。", "…안 부러졌구나. 안, 부러졌어.|...It didn't break. It never broke.|…折れてなかったんだな。折れて、なかった。"],
        20: ["미러|Mirror|ミラー", "어느 얼굴이 좋아? 네가 안 떠날 얼굴로 할게.|Which face do you like? I'll wear the one that keeps you here.|どの顔が好き？あなたが行かない顔にするよ。", "…보지 마. 이건, 연습 안 한 얼굴이야.|...Don't look. I never practiced this one.|…見ないで。これは、練習してない顔なの。"],
        24: ["꼴찌의 등불|The Lantern of Last Place|びりの灯り", "거기 있죠. 발자국이, 왼쪽으로 기울어 있어요.|You're in there. Your footprints lean to the left.|そこにいますね。足あとが、左に傾いています。", "…찾았어요. 이번에는, 제가 찾으러 왔어요.|...Found you. This time, I'm the one who came looking.|…見つけました。今度は、僕が探しに来ました。"],
        27: ["피스트|Feast|フィースト", "앉아요. 국이 식어요. 어서, 앉아요.|Sit down. The soup is getting cold. Please, sit.|座って。スープが冷めるよ。さあ、座って。", "…의자, 하나만. 하나만 두고 가요.|...Just one chair. Leave just one behind.|…椅子を、ひとつだけ。ひとつだけ置いていって。"],
      },
    },
    pirate: {
      guide: "앵무새 코코|Coco the Parrot|オウムのココ",
      citizen: {
        clue: [
          "큰일 났네! 피코가 암살당했네. 누구 짓인지 아무도 모르네.|Trouble! Pico was assassinated. Nobody knows who did it.|大変だ！ピコが暗殺された。誰の仕業か誰も知らねえ。",
          "지나가던 행인이 본 것을 적어 두었네.|A passerby wrote down what they saw.|通りすがりの通行人が、見たことを書き残したぜ。",
          "항해 일지는 거짓말을 안 하네. 참가자 창에 모두가 언제 어디 있었는지 저절로 남네.|The ship's log never lies. The players window keeps when and where everyone was.|航海日誌は嘘をつかねえ。参加者の画面に、全員がいつどこにいたかが自動で残るぜ。",
          "그 시각 그곳에 있던 자는 메이벨뿐일세. 하지만 우연일 수도 있네.|Only Mabel was there at that time. But it could be a coincidence.|その時そこにいたのはメイベルだけだ。だが偶然かもしれねえ。",
          "메이벨은 대치동에 있었다고 하네. 그런데 기록에는 역삼동일세.|Mabel claims to have been in Daechi. But the record says Yeoksam.|メイベルはテチ洞にいたと言う。だが記録ではヨクサム洞だ。",
          "까악, 마피아가 다가오네! 지도의 [빨간 핀]이 마피아일세. 250m 안에 들어오면 보이네.|Squawk, the Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|カァー、マフィアが来るぞ！地図の[赤いピン]がマフィアだ。250m以内に入ると見えるぜ。",
          "이제 모두에게 이유를 알리고 투표를 제안하게.|Now tell everyone yer reason and propose a vote.|次はみんなに理由を伝えて投票を提案しな。",
          "투표가 열렸네. 2분 안에 절반이 넘는 표가 모이면 바로 끝나네.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まった。2分以内に過半数の票が集まれば、すぐ終わるぜ。",
        ],
        end: "숨어 탄 놈은 바다로! 오늘은 잔치일세.|Overboard with the stowaway! Tonight we feast.|もぐり込んだやつは海へ！今夜は宴だ。",
      },
      mafia: {
        intro: "이번에는 자네가 마피아일세. 충성스러운 척하며 시민을 하나씩 줄이게. 시민과 마피아의 수가 같아지면 이기네!|This time ye be the Mafia. Act loyal and reduce the citizens one by one. Ye win when both sides are equal in number!|今度はお前がマフィアだ。忠実なふりをして市民を1人ずつ減らしな。市民とマフィアの数が同じになれば勝ちだ！",
        clue: [
          "지금은 시민 3명, 마피아는 자네 하나일세. 혼자 있는 자를 노려야 들키지 않네.|There be 3 citizens, and ye alone. Go for the one with no one around, or ye will be seen.|今は市民3人、マフィアはお前1人だ。1人でいるやつを狙わねえと見つかるぜ。",
          "피코가 바로 앞에 있네. 저쪽에서도 자네가 보이니 서두르게.|Pico is right in front of ye. Pico can see ye too, so hurry.|ピコが目の前だ。向こうからもお前が見える。急ぎな。",
          "행인이 봤네! 몇 초 뒤면 SNS에 글이 올라가고, 자네 옷에는 피가 묻어 있네.|A passerby saw it! In a few seconds they will post on the Feed, and there be blood on yer clothes.|通行人に見られた！数秒後にはSNSに投稿され、お前の服には血がついてるぜ。",
          "행인은 막았네. 이제 옷에 묻은 피를 지우게. 지도에서 [화장실]을 찾게.|The passerby is dealt with. Now wash off the blood. Find a [restroom] on the map.|通行人は止めた。次は服の血を落としな。地図で[トイレ]を探すんだ。",
          "그때 어디 있었냐고 묻네. 자네 기록은 [도곡동]일세. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있네.|They ask where ye were. Yer record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれた。お前の記録は[トゴク洞]だ。暗殺した後の最初のチャットは、決まった文字数でしか送れねえ。",
          "클라라가 팔레를 의심해 투표가 열렸네. 남은 시민은 2명, 마피아는 1명일세.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia be left.|クララがパレを疑い、投票が始まった。残った市民は2人、マフィアは1人だ。",
        ],
        end: "이제 깃발을 바꿔 달게. 이 배는 자네 것일세!|Raise yer own flag now. The ship be yours!|さあ旗を替えな。この船はお前のものだ！",
      },
      boss: {
        4: ["앵커|Anchor|アンカー", "닻을 내렸다. 이 바다에서 움직이는 건 나뿐이다.|The anchor is down. Only I move on this sea.|錨を下ろした。この海で動けるのは私だけだ。", "닻줄이… 끊어졌군.|The chain… snapped.|錨の鎖が…切れたか。"],
        8: ["랜턴|Lantern|ランタン", "등대는 꺼졌다. 이제 내 불빛을 따라오렴.|The lighthouse is out. Now follow my light.|灯台は消えた。さあ、私の光についておいで。", "저 불빛은… 뭐야!|What is… that light!|あの光は…なんだ！"],
        12: ["그레이|Gray|グレイ", "해적에게 재판은 필요 없다. 조준.|Pirates need no trial. Take aim.|海賊に裁判は要らん。照準。", "빈 배였단… 말인가.|An empty ship… was it.|空の船…だったのか。"],
        14: ["미스트|Mist|ミスト", "내 노래가 들리면, 이미 배는 가라앉고 있어.|If you hear my song, your ship is already sinking.|私の歌が聞こえたら、船はもう沈んでいる。", "노 젓는 소리를… 들켰네.|You heard… my oars.|櫂の音で…ばれたのね。"],
        18: ["스파크|Spark|スパーク", "불꽃놀이를 시작하자. 네 배가 첫 번째다.|Let the fireworks begin. Your ship goes first.|花火を始めよう。お前の船が一番目だ。", "화약이… 젖었잖아!|The powder… is wet!|火薬が…湿ってるじゃないか！"],
        20: ["블랙코트|Blackcoat|ブラックコート", "네가 쫓은 것은 유령선이다. 이제 너도 내 선원이다.|What you chased was a ghost ship. Now you are my crew.|お前が追ったのは幽霊船だ。今からお前も私の船員だ。", "바다가… 나를 부르는군.|The sea… calls me.|海が…私を呼んでいる。"],
        24: ["폭풍 선장|Captain Storm|嵐の船長", "항해사! 어디 있어? 스튜 다 식는다!|First mate! Where are you? The stew is getting cold!|航海士！どこ？シチューが冷めちゃう！", "…귀가 빨개졌네. 너도.|...Your ears went red. Just like mine.|…耳、赤くなってる。君もだね。"],
        27: ["블롯|Blot|ブロット", "그 섬은 없다. 내가 그렇게 그렸다.|There is no such island. I drew it that way.|そんな島はない。私がそう描いた。", "…돌아오는 길은, 그려 둘 걸 그랬어.|...I should have drawn the way back.|…帰り道は、描いておけばよかった。"],
      },
    },
    space: {
      guide: "함선 AI 노바|NOVA, Ship AI|艦AIノヴァ",
      citizen: {
        clue: [
          "경보. 피코가 암살당했습니다. 누구의 짓인지 아직 알 수 없습니다.|Alert. Pico was assassinated. The culprit is still unknown.|警報。ピコが暗殺されました。誰の仕業かはまだ不明です。",
          "지나가던 행인이 본 것을 올렸습니다.|A passerby posted what they saw.|通りすがりの通行人が、見たことを投稿しました。",
          "함선은 모든 위치를 기록합니다. 참가자 창에 모두가 언제 어디 있었는지 저절로 남습니다.|The ship logs every location. The players window keeps when and where everyone was.|艦は全ての位置を記録します。参加者の画面に、全員がいつどこにいたかが自動で残ります。",
          "그 시각 그곳에 있던 사람은 메이벨뿐입니다. 다만 우연일 수도 있습니다.|Only Mabel was there at that time. It could be a coincidence.|その時そこにいたのはメイベルだけです。ただし偶然の可能性もあります。",
          "메이벨은 대치동에 있었다고 합니다. 기록에는 역삼동입니다.|Mabel claims to have been in Daechi. The record says Yeoksam.|メイベルはテチ洞にいたと言います。記録ではヨクサム洞です。",
          "경고. 마피아가 다가옵니다! 지도의 [빨간 핀]이 마피아입니다. 250m 안에 들어오면 보입니다.|Warning. The Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|警告。マフィアが接近中です！地図の[赤いピン]がマフィアです。250m以内に入ると見えます。",
          "이제 모두에게 이유를 알리고 투표를 제안하십시오.|Now tell everyone your reason and propose a vote.|次は全員に理由を伝えて、投票を提案してください。",
          "투표가 열렸습니다. 2분 안에 절반이 넘는 표가 모이면 바로 끝납니다.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まりました。2分以内に過半数の票が集まれば、すぐ終わります。",
        ],
        end: "함선이 안전해졌습니다. 항해를 계속합니다.|The ship is safe. Resuming course.|艦の安全を確認。航行を続けます。",
      },
      mafia: {
        intro: "모의 훈련입니다. 지금부터 당신이 마피아입니다. 시민인 척하며 시민 수를 줄이십시오. 시민과 마피아의 수가 같아지면 승리합니다.|This is a drill. From now on you are the Mafia. Act like a citizen and reduce their number. You win when both sides are equal in number.|模擬訓練です。今からあなたがマフィアです。市民のふりをして市民の数を減らしてください。市民とマフィアの数が同じになれば勝利です。",
        clue: [
          "현재 시민 3명, 마피아 1명입니다. 혼자 있는 사람을 노려야 들키지 않습니다.|There are 3 citizens and 1 Mafia. Go for someone who is alone so nobody sees you.|現在、市民3人、マフィア1人です。1人でいる人を狙わないと見つかります。",
          "피코가 바로 앞에 있습니다. 피코 화면에도 당신이 보이니 서두르십시오.|Pico is right in front of you. You show on Pico's screen too, so hurry.|ピコが目の前にいます。相手の画面にもあなたが見えます。急いでください。",
          "행인이 봤습니다! 몇 초 뒤면 SNS에 글이 올라가고, 당신 옷에는 피가 묻어 있습니다.|A passerby saw it! In a few seconds they will post on the Feed, and there is blood on your clothes.|通行人に見られました！数秒後にはSNSに投稿され、服には血がついています。",
          "행인은 막았습니다. 이제 옷에 묻은 피를 지우십시오. 지도에서 [화장실]을 찾으십시오.|The passerby is dealt with. Now wash off the blood. Find a [restroom] on the map.|通行人は止めました。次は服の血を落としてください。地図で[トイレ]を探してください。",
          "그때 어디 있었냐는 질문이 왔습니다. 당신의 기록은 [도곡동]입니다. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있습니다.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれました。あなたの記録は[トゴク洞]です。暗殺した後の最初のチャットは、決まった文字数でしか送れません。",
          "클라라가 팔레를 의심해 투표가 열렸습니다. 남은 시민은 2명, 마피아는 1명입니다.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia are left.|クララがパレを疑い、投票が始まりました。残った市民は2人、マフィアは1人です。",
        ],
        end: "훈련 종료. 함선의 주인이 바뀌었습니다.|Drill over. The ship has a new owner.|訓練終了。艦の主が替わりました。",
      },
      boss: {
        4: ["볼트|Bolt|ボルト", "17분! 17분만 빨랐으면! 비켜, 이번엔 안 늦어!|Seventeen minutes! If only I'd been seventeen minutes faster! Move, I won't be late this time!|十七分！十七分だけ早けりゃ！どけ、今度は遅れねえ！", "…신호 없이도, 출발해도 되는 거였어?|...I could have left without a signal, all along?|…信号なしで、出発してもよかったのか？"],
        8: ["이클립스|Eclipse|エクリプス", "보지 마. 보면 세게 돼. 내가 다 가려 줄게.|Don't look. If you look, you'll count. I'll cover them all for you.|見ないで。見たら数えちゃう。全部隠してあげる。", "…하나, 남았네. 저건 아직 안 꺼졌어.|...There's one left. That one hasn't gone out yet.|…一つ、残ってる。あれはまだ消えてない。"],
        12: ["오리온|Orion|オリオン", "도망자에게 고한다. 이번에는, 놓아주지 않는다.|Hear me, fugitive. This time, I will not let you go.|逃亡者に告ぐ。今度は、見逃さない。", "…또 놓쳤군. 이번에는, 일부러가 아니다.|...Got away again. This time, it was not on purpose.|…また逃げられたな。今度は、わざとではない。"],
        14: ["팬텀|Phantom|ファントム", "나 여기 있어. 아무도 안 물어봤지만.|I'm right here. Not that anyone asked.|私、ここにいるよ。誰も聞かなかったけど。", "…셌어? 지금, 나까지 셌어?|...Did you count? Did you count me, too, just now?|…数えた？今、私まで数えた？"],
        18: ["헬리오스|Helios|ヘリオス", "추워. 이리 와. 다 같이 있으면, 안 추워.|It's cold. Come here. If we're all together, it won't be cold.|寒いの。こっちに来て。みんなでいれば、寒くない。", "…아직, 따뜻하네. 이상하다.|...Still warm. How strange.|…まだ、あったかい。変なの。"],
        20: ["제로|Zero|ゼロ", "한 번 더, 하시겠습니까? 값은 별 하나입니다.|Once more? The price is a single star.|もう一度、いかがですか？お代は星ひとつです。", "…폐점, 하겠습니다.|...We are closed.|…閉店、いたします。"],
        24: ["열일곱 분의 추적자|Hunter of the Seventeen Minutes|十七分の追跡者", "이번에는 찾는다. 네가 지나는 길, 이백 번 봤어.|This time I'll find you. I've watched your path two hundred times.|今度は見つける。あなたの通る道、二百回見た。", "…손이, 떨리고 있네.|...Your hands are shaking.|…手が、震えてる。"],
        27: ["스태틱|Static|スタティック", "…들립니까. …들립니까. …들립니까.|...Do you hear me. ...Do you hear me. ...Do you hear me.|…聞こえますか。…聞こえますか。…聞こえますか。", "…들렸구나. 그럼, 이제 됐어.|...You heard me. Then that is enough.|…聞こえたんだ。なら、もういいよ。"],
      },
    },
    dev: {
      guide: "senior-bot|senior-bot|senior-bot",
      citizen: {
        clue: [
          "장애 발생. 피코가 암살당했음. 누구 짓인지 아직 모름.|Incident: Pico was assassinated. Cause unknown.|障害発生。ピコが暗殺されました。誰の仕業かは不明。",
          "지나가던 행인이 본 것을 남겼음.|A passerby left a note about what they saw.|通りすがりの通行人が、見たことを残しました。",
          "기록은 거짓말을 안 함. 참가자 창에 모두가 언제 어디 있었는지 저절로 남음.|Records never lie. The players window keeps when and where everyone was.|記録は嘘をつきません。参加者の画面に、全員がいつどこにいたかが自動で残ります。",
          "그 시각 그곳에 있던 건 메이벨뿐임. 우연일 수도 있음.|Only Mabel was there at that time. Could be a coincidence.|その時そこにいたのはメイベルだけ。偶然の可能性もあり。",
          "메이벨은 대치동에 있었다고 함. 그런데 기록에는 역삼동임.|Mabel claims to have been in Daechi. The record says Yeoksam.|メイベルはテチ洞にいたと言っています。記録ではヨクサム洞。",
          "경고: 마피아가 다가오는 중! 지도의 [빨간 핀]이 마피아임. 250m 안에 들어오면 보임.|WARN: the Mafia is coming! The [red pin] on the map is the Mafia. It shows within 250m.|警告：マフィアが接近中！地図の[赤いピン]がマフィアです。250m以内に入ると見えます。",
          "이제 모두에게 이유를 알리고 투표를 제안할 것.|Now tell everyone your reason and propose a vote.|次は全員に理由を伝えて投票を提案すること。",
          "투표가 열렸음. 2분 안에 절반이 넘는 표가 모이면 바로 끝남.|The vote is open. It ends as soon as more than half agree within 2 minutes.|投票が始まりました。2分以内に過半数の票が集まれば、すぐ終わります。",
        ],
        end: "정리 완료. 이제 배포해도 됨.|All clean. Ready to ship.|クリーン完了。デプロイ可能です。",
      },
      mafia: {
        intro: "이번에는 본인이 마피아임. 정상인 척하면서 시민을 하나씩 줄일 것. 시민과 마피아의 수가 같아지면 이김.|This time you are the Mafia. Look normal and reduce the citizens one by one. You win when both sides are equal in number.|今度はあなたがマフィアです。正常なふりをして市民を1つずつ減らすこと。市民とマフィアの数が同じになれば勝ち。",
        clue: [
          "지금은 시민 3명, 마피아 1명임. 혼자 있는 쪽을 노려야 안 들킴.|3 citizens, 1 Mafia. Go for the one that is alone so nobody sees.|今は市民3、マフィア1。1人でいる相手を狙わないと見つかります。",
          "피코가 바로 앞에 있음. 저쪽에서도 보이니 서두를 것.|Pico is right in front of you and can see you too. Hurry.|ピコが目の前にいます。向こうからも見えるので急ぐこと。",
          "행인이 봤음! 몇 초 뒤면 SNS에 글이 올라가고, 옷에는 피가 묻어 있음.|A passerby saw it! In a few seconds they will post on the Feed, and there is blood on your clothes.|通行人に見られました！数秒後にはSNSに投稿され、服には血がついています。",
          "행인은 막았음. 이제 옷에 묻은 피를 지울 것. 지도에서 [화장실]을 찾으면 됨.|The passerby is handled. Now wash off the blood. Find a [restroom] on the map.|通行人は止めました。次は服の血を落とすこと。地図で[トイレ]を探します。",
          "그때 어디 있었냐는 질문이 왔음. 본인 기록은 [도곡동]임. 암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있음.|They ask where you were. Your record says [Dogok]. The first chat after an assassination must have a set number of letters.|その時どこにいたか聞かれました。自分の記録は[トゴク洞]。暗殺した後の最初のチャットは、決まった文字数でしか送れません。",
          "클라라가 팔레를 의심해 투표가 열렸음. 남은 시민은 2명, 마피아는 1명임.|Clara suspects Palle and a vote has opened. 2 citizens and 1 Mafia are left.|クララがパレを疑い、投票が始まりました。残った市民は2、マフィアは1。",
        ],
        end: "테스트 전부 실패. 아무도 원인을 못 찾았음.|All tests failed. Nobody found the cause.|テスト全滅。誰も原因を見つけられませんでした。",
      },
      boss: {
        4: ["데드락|Deadlock|デッドロック", "움직이지 마. 먼저 움직이는 쪽이, 지는 거임.|Don't move. Whoever moves first loses.|動かないで。先に動いたほうが、負けです。", "…미안했음. 십 년 전부터, 그 말이 하고 싶었음.|...I'm sorry. I've wanted to say that for ten years.|…ごめんなさい。十年前から、それが言いたかった。"],
        8: ["블루스크린|Bluescreen|ブルースクリーン", "저장했음? 안 했으면, 어제는 없었던 거임.|Did you save? If not, yesterday never happened.|保存しましたか？してないなら、昨日はなかったことです。", "…누가 화 좀 내 줬으면. 조용한 건, 이제 싫음.|...I wish someone would yell at me. I'm tired of the silence.|…誰か、怒ってください。静かなのは、もう嫌です。"],
        12: ["디버거|Debugger|デバッガー", "틀린 곳에는 빨간 줄. 너도 예외 없음.|Every mistake gets a red line. You are no exception.|間違いには赤線。あなたも例外なしです。", "…한 줄, 놓쳤음. 그런데 왜, 아무도 안 없어짐?|...I missed a line. So why is no one gone?|…一行、見落とした。なのになぜ、誰もいなくならない？"],
        14: ["글리치|Glitch|グリッチ", "셋 중에 누가 나인지, 맞혀 봐.|Guess which of the three is me.|三人のうち誰が私か、当ててみて。", "…찾았음? 나도, 못 찾았는데.|...You found me? Even I couldn't.|…見つけた？私も、見つけられなかったのに。"],
        18: ["리크|Leak|リーク", "그거 줘. 그것도. 내가 할게. 전부 할게.|Give me that. That, too. I'll do it. I'll do it all.|それ、ください。それも。私がやります。全部やります。", "…오늘은, 못 하겠음. 와. 말했음.|...I can't do it today. Wow. I said it.|…今日は、できません。わあ。言えた。"],
        20: ["루트|Root|ルート", "전부 저에게 맡기고, ‘승인’만 눌러 주세요.|Leave everything to me, and just press “Approve.”|全部私に任せて、「承認」だけ押してください。", "…승인이, 취소되었습니다.|...Your approval has been withdrawn.|…承認が、取り消されました。"],
        24: ["전설의 신입|The Legendary Rookie|伝説の新人", "저, 저기요! 거기 계신 분! 죄송한데, 잡혀 주시면 안 될까요?!|U-Um! Whoever is in there! Sorry, but could you please let me catch you?!|あ、あの！そこにいる方！すみませんが、捕まってもらえませんか？！", "…어라. 이 참치 냄새, 알아요.|...Huh. I know that smell. Tuna.|…あれ。このツナの匂い、知ってます。"],
        27: ["레거시|Legacy|レガシー", "이 건은 제가 닫겠습니다. 그래야 그 애가 안 꺼집니다.|I will close this one myself. That keeps the kid from being shut down.|この件は私が閉じます。そうすれば、あの子は消されません。", "…모른다고 해도, 안 꺼지는군요.|...So you can say “I don't know,” and still be left on.|…わからないと言っても、消されないんですね。"],
      },
    },
  };
  // 직업을 다 배웠을 때 친구가 하는 말
  const DONE = "잘했어! 이것만 기억해!|Well done! Just remember these!|よくできた！これだけ覚えて！";
  // 핑크 세계에서 저마다 다르게 말하는 캐릭터: 묘미(고양이)는 냥체, 포멜(강아지)은 멍체. 라비타(토끼)는 토끼라서 보통 말로 한다.
  const PETS = { momo: ["냥", "meow", "にゃ"], sora: ["멍", "woof", "わん"], mochi: ["냥", "meow", "にゃ"], pudding: ["멍", "woof", "わん"], latte: ["", "", ""] };
  // 스타일마다 배우는 직업 세 개: [5편에서 배워 6·8편에, 13편에서 배워 14·16편에, 17편에서 배워 18·20편에 쓴다].
  // 뒤의 세 개는 그 스타일과 상관없는 직업으로, 함께 뛰는 봇이 맡는다.
  const JOBS = {
    classic: ["racer", "doctor", "watcher", "herbalist", "politician", "influencer"],
    horror: ["ninja", "doctor", "warden", "herbalist", "politician", "racer"],
    pink: ["influencer", "doctor", "usermon_master", "racer", "social_admin", "clown"],
    cyber: ["ninja", "power_worker", "streamer", "racer", "doctor", "watcher"],
    dungeon: ["herbalist", "warden", "dimension_walker", "doctor", "politician", "racer"],
    pirate: ["trader", "doctor", "pirate", "racer", "herbalist", "watcher"],
    space: ["dimension_walker", "watcher", "astronaut", "racer", "doctor", "politician"],
    dev: ["power_worker", "social_admin", "architect", "racer", "doctor", "influencer"],
  };
  const JOB_STAGES = { 5: 0, 6: 0, 8: 0, 13: 1, 14: 1, 16: 1, 17: 2, 18: 2, 20: 2, 26: 1, 27: 2 };
  // 그 편에서 내가 맡는 직업. 정해지지 않은 편은 일반인이다.
  const jobAt = (style, stage) => JOB_STAGES[stage] === undefined ? "civilian" : (JOBS[style] || JOBS.classic)[JOB_STAGES[stage]];
  // 직업을 배우기 전에 안내역이 하는 말
  const JOB_TALES = {
    classic: {
      5: "버스를 남보다 빨리 타는 법을 알려 드릴게요. 달아날 때도, 쫓을 때도 씁니다.|Let me show you how to ride faster than anyone. It helps you run and chase.|誰よりも速くバスに乗る方法を教えます。逃げる時も追う時も使えます。",
      13: "의사의 가방입니다. 탈락한 사람을 한 번 되살릴 수 있습니다.|This is a Doctor's bag. It can bring one person back, once.|医者のかばんです。脱落した人を一度だけ生き返らせます。",
      17: "조직이 드나드는 골목을 알아냈습니다. 감시자가 되어 한 칸을 지켜보세요.|We found the alley they use. Become a Watcher and keep an eye on one area.|組織が出入りする路地が分かりました。監視者になって1マスを見張りましょう。",
    },
    horror: {
      5: "숨을 멈춰라. 그것의 눈에서 사라지는 법을 알려 주마.|Hold your breath. I will teach you to vanish from its eyes.|息を止めろ。あれの目から消える術を教えてやろう。",
      13: "떠난 이를 딱 한 번 불러올 수 있다. 부르는 말을 외워라.|You may call back the dead, only once. Learn the words.|逝った者を一度だけ呼び戻せる。言葉を覚えよ。",
      17: "그것을 묶을 사슬이다. 누구에게 채울지는 네가 정해라.|A chain to bind it. You decide who wears it.|あれを縛る鎖だ。誰にかけるかはお前が決めろ。",
    },
    pink: {
      5: "친구를 잔뜩 부르는 법을 알려 주겠다냥. 보는 눈이 많으면 안전하다냥!|I will teach you to call lots of friends, nya. More eyes mean more safety!|友だちをたくさん呼ぶ方法を教えるにゃ。見る目が多いと安全にゃ！",
      13: "반짝이 반창고다냥. 쓰러진 친구를 한 번 일으킬 수 있다냥.|A sparkly bandage, nya. It can bring one friend back.|きらきらばんそうこうにゃ。倒れた友だちを1回だけ起こせるにゃ。",
      17: "친구 카드를 모으자냥! 모은 친구는 곁으로 부를 수 있다냥.|Let us collect friend cards, nya! You can call them to your side.|友だちカードを集めるにゃ！集めた友だちはそばに呼べるにゃ。",
    },
    cyber: {
      5: "은신 모듈을 깔아 줄게. 딱 한 번, 레이더에서 사라질 수 있어.|Installing a stealth module. Just once, you can drop off the radar.|ステルスモジュールを入れる。1回だけレーダーから消えられる。",
      13: "전력망 접속 권한이야. 이제 어디서든 불을 다시 켤 수 있어.|Grid access. Now you can bring the lights back from anywhere.|電力網の権限だ。これでどこからでも明かりを戻せる。",
      17: "이제 숨지 마. 방송을 켜면 도시 전체가 네 눈으로 봐.|No more hiding. Go live and the whole city sees through your eyes.|もう隠れるな。配信すれば街中があなたの目で見る。",
    },
    dungeon: {
      5: "이 숲의 약초를 알아 두시오. 먹어 두면 마피아에게 피가 더 묻소.|Learn the herbs of this wood. They leave more blood on the Mafia.|この森の薬草を覚えられよ。食べておけばマフィアに血が多くつく。",
      13: "감옥 열쇠를 맡기겠소. 수상한 자를 잠시 가둘 수 있소.|I entrust you with the jail key. You may lock up a suspect for a while.|牢の鍵を預けよう。怪しい者をしばらく閉じ込められる。",
      17: "마침내 문을 여는 주문이오. 지도 어디든 한 걸음이오.|At last, the gate spell. Anywhere on the map is one step away.|ついに門を開く呪文だ。地図のどこへでも一歩で行ける。",
    },
    pirate: {
      5: "장사부터 배우게. 골드를 주워 코인으로 바꾸고, 믿는 이에게 나눠 주는 걸세!|Learn trade first. Turn gold into coins and share them with those you trust!|まず商いを学べ。金を拾ってコインにし、信じる者に分けるのじゃ！",
      13: "배에는 의사가 있어야지. 바다에 빠진 이를 한 번 건져 올릴 수 있네.|Every ship needs a doctor. You can pull one soul from the sea.|船には医者が要る。海に落ちた者を1度だけ引き上げられるぞ。",
      17: "이제 진짜 해적이 될 때일세! 골드를 줍고, 남의 코인은 빼앗게!|Time to be a true Pirate! Grab the gold and plunder their coins!|いよいよ本物の海賊じゃ！金を拾い、人のコインは奪え！",
    },
    space: {
      5: "순간이동 장치를 켭니다. 지도에서 고른 곳으로 바로 갑니다.|Activating the warp device. It takes you anywhere you pick on the map.|ワープ装置を起動します。地図で選んだ場所へすぐ移動します。",
      13: "위성 하나를 맡깁니다. 한 칸을 골라 모두가 볼 수 있게 합니다.|I assign you a satellite. Pick one area for everyone to see.|衛星を1つ任せます。1マスを選んで全員に見せられます。",
      17: "우주정거장 출입을 허가합니다. 단 한 번, 최대 3분 동안 쉴 수 있습니다.|Space station access granted. Just once, you may rest up to 3 minutes.|宇宙ステーションへの入場を許可します。1回だけ、最大3分休めます。",
    },
    dev: {
      5: "전력 관리 권한을 줌. 정전은 원격으로 복구하면 됨.|Granting power rights. Fix blackouts remotely.|電力の権限を渡します。停電は遠隔で直せます。",
      13: "SNS 관리 권한임. 거짓 글은 지우고, 중요한 글은 고정할 것.|Feed admin rights. Delete false posts and pin what matters.|SNSの管理権限です。うその投稿は消し、大事な投稿は固定。",
      17: "맵 편집 권한임. 시설을 원하는 곳으로 옮길 수 있음. 두 번뿐임.|Map edit rights. You can move a facility anywhere. Only twice.|マップ編集の権限です。施設を好きな場所へ移せます。2回だけ。",
    },
  };
  // 보스가 바라는 것. 왜 보스가 되었는지가 이 한 줄에서 나오고, 기술도 여기서 나온다. 전체 표는 studio 의 BOSS_WHY.md
  const WANTS = {
    classic: {
      4: "모두가 멈춘 도시. 그러면 아무도 다시는 치이지 않는다.|A city where everyone stops, so no one is ever hit again.|みんなが止まった街。それなら、もう誰もはねられない。",
      8: "아무도 나를 볼 수 없는 밤.|A night when no one can see me.|誰も私を見ることのできない夜。",
      12: "끝나지 않는 사건. 끝나면 그 이름을 잊게 되니까.|A case that never ends. If it ends, I will forget that name.|終わらない事件。終われば、あの名前を忘れてしまうから。",
      14: "따뜻한 누군가의 자리.|Somebody else's warm place.|あたたかい、誰かの居場所。",
      18: "모두가 와 주는 생일.|A birthday that everyone comes to.|みんなが来てくれる誕生日。",
      20: "누가 나에게 이름을 물어봐 주는 것.|For someone to ask me my name.|誰かが私の名前を聞いてくれること。",
      26: "따뜻한 의자, 딸기잼 빵, 그리고 무슨 말이든 믿어 주는 얼굴들.|A warm chair, strawberry jam bread, and faces that believe every word.|あたたかい椅子と、いちごジャムのパンと、何でも信じてくれる顔。",
      27: "벨이 울리지 않는 하룻밤.|One night when the phone doesn't ring.|ベルの鳴らない、たった一晩。",
    },
    horror: {
      4: "그 밤에 두고 온 마지막 손님을 태우는 것.|To carry the last guest I left behind that night.|あの夜、置いてきた最後の客を乗せること。",
      8: "다시는 꺼지지 않는 불.|A flame that never goes out again.|二度と消えない火。",
      12: "아무도 나가지 않는 집. 안에 있으면 안전하니까.|A house no one leaves. Inside, everyone is safe.|誰も出ていかない家。中にいれば安全だから。",
      14: "눈을 감아도 사라지지 않는 사람.|Someone who stays even when I close my eyes.|目を閉じても、消えない人。",
      18: "빈자리 하나 없는 객석.|A full house, without one empty seat.|空席ひとつない客席。",
      20: "아무도 부르지 않는 사람을 모두 제 곁에 두는 것.|To keep everyone no one calls for close beside it.|誰にも呼ばれない人を、みんなそばに置くこと。",
      27: "아무도 떠나지 않아도 되는, 여섯 시가 오지 않는 하루.|A day that never reaches six, so that no one ever has to leave.|誰も行かなくていい、六時の来ない一日。",
    },
    pink: {
      4: "다시는 놓지 않는 포옹.|A hug that never lets go.|もう二度と離さない抱っこ。",
      8: "아침이 오지 않는 꿈.|A dream where morning never comes.|朝の来ない夢。",
      12: "거짓말이 하나도 없는 사랑.|A love without a single lie.|うそがひとつもない恋。",
      14: "누가 나를 찾아 주는 것.|For someone to come and find me.|誰かが私を見つけてくれること。",
      18: "나를 보고 놀라는 얼굴.|Faces that light up in surprise at me.|私を見て、びっくりする顔。",
      20: "답장 하나.|One reply.|返事をひとつ。",
      27: "끝나는 날을, 남이 아니라 내가 정하는 것.|To choose the last day myself, before anyone else does.|終わる日を、誰かじゃなく自分で決めること。",
    },
    cyber: {
      4: "아무도 떠나지 못하는 길.|A road no one can leave by.|誰も出ていけない道。",
      8: "이 도시의 빛 전부. 그날 하나가 모자랐다.|All the light in this city. That day, one was missing.|この街の光ぜんぶ。あの日、ひとつ足りなかった。",
      12: "“잘했어.” 그 한마디.|“Good job.” Just those words.|「よくやった」のひと言。",
      14: "지워지기 30초 전. 그 손을 잡으러 간다.|Thirty seconds before the erasure. I am going back to hold that hand.|消される30秒前。あの手を取りに行く。",
      18: "살아 있다는 느낌. 마지막 1초에만 온다.|The feeling of being alive. It only comes in the last second.|生きている感じ。最後の1秒にだけ来る。",
      20: "이름이 하나도 없는, 깨끗한 명단.|A clean list, without a single name on it.|名前がひとつもない、きれいな名簿。",
      27: "아무도 문을 두드리러 오지 않는 밤.|A night when no one comes knocking at the door.|誰もドアを叩きに来ない夜。",
    },
    dungeon: {
      4: "이번에는 끝까지 닫혀 있는 문.|A gate that stays shut this time.|今度こそ、最後まで閉じている門。",
      8: "끝나지 않는 연주회.|A concert that never ends.|終わらない演奏会。",
      12: "거짓이 한 줄도 없는 세상. 태워서라도.|A world without one lie, even if I must burn it.|うそのない世界。焼いてでも。",
      14: "내 것이 아닌 인생. 누구 것이든 좋다.|A life that is not mine. Anyone's will do.|自分のものじゃない人生。誰のでもいい。",
      18: "부러지지 않는 단 한 자루.|One blade that never breaks.|決して折れない一振り。",
      20: "아무도 등을 돌리지 않는 얼굴.|A face no one ever turns away from.|誰も背を向けない顔。",
      27: "빈 의자가 하나도 없는 저녁.|A supper without a single empty chair.|空いた椅子がひとつもない夕ごはん。",
    },
    pirate: {
      4: "나를 두고 떠나지 않는 배.|A ship that never leaves without me.|私を置いていかない船。",
      8: "불빛을 보고 와 주는 손님.|A guest who comes because they saw my light.|明かりを見て、来てくれるお客さん。",
      12: "무서운 이야기 하나로 조용해지는 바다.|A sea kept quiet by one frightening story.|怖い話ひとつで静かになる海。",
      14: "이 노래를 그만 부르는 것.|To stop singing this song.|この歌を、もう歌わないこと。",
      18: "둘이서 보던 불꽃을 한 번만 더.|Just once more, the fireworks we watched together.|ふたりで見た花火を、もう一度だけ。",
      20: "텅 빈 안을 채워 줄 이름 하나.|One name to fill the empty inside.|空っぽの中を満たす、名前ひとつ。",
      27: "아무도 찾아오지 못하는, 안전한 섬.|A safe island that no one can ever find.|誰にも見つけられない、安全な島。",
    },
    space: {
      4: "멈추지 않는 것. 멈추면 그날이 따라잡는다.|To never stop. If I stop, that day catches up.|止まらないこと。止まれば、あの日に追いつかれる。",
      8: "별이 하나도 없는 하늘. 그러면 잃을 별도 없다.|A sky with no stars, so there are none to lose.|星がひとつもない空。なら、失う星もない。",
      12: "달아나는 것이 없는 하늘.|A sky where nothing runs away.|何も逃げていかない空。",
      14: "누가 내 숨소리를 알아채 주는 것.|For someone to notice my breathing.|誰かが、私の息の音に気づいてくれること。",
      18: "아무도 식지 않게, 다 함께 빛이 되는 것.|To become light together, so no one ever goes cold.|誰も冷えないように、みんなで光になること。",
      20: "하늘에 남은 마지막 별까지, 전부 파는 것.|To sell every star, down to the last one in the sky.|空に残った最後の星まで、全部売ること。",
      27: "지워진 말을, 한 번만 들어 주는 것.|For someone to hear the erased words, just once.|消された言葉を、一度だけ聞いてもらうこと。",
    },
    dev: {
      4: "상대가 먼저 놓아주는 것.|For the other one to let go first.|相手が先に手を離すこと。",
      8: "아무 잘못도 하지 않은 어제.|Yesterday, before I did anything wrong.|何も間違えていない、昨日。",
      12: "틀린 것이 하나도 없는 세상.|A world with nothing wrong in it.|間違いがひとつもない世界。",
      14: "“네가 진짜야.” 그 말.|The words “You are the real one.”|「君が本物だよ」という言葉。",
      18: "맡은 일을 내려놓을 곳.|A place to put all this work down.|抱えた仕事を、下ろせる場所。",
      20: "모두가 읽지 않고 누르는 ‘승인’.|Everyone pressing “Approve” without reading.|みんなが、読まずに押す「承認」。",
      27: "“모르겠습니다”라고 말해도 꺼지지 않는 것.|To say “I don't know” and not be shut down for it.|「わかりません」と言っても、消されないこと。",
    },
  };
  // 보스마다 하나뿐인 기술: [원리, 이름, 하는 일]. 57명의 원리는 모두 다르고, boss-arts.js 가 맡는다.
  // HOLES 는 브론즈와 실버 보스에게만 있는 빈틈이다. 골드 보스부터는 빈틈이 없고, 되풀이할수록 세진다.
  const ARTS = {
    classic: {
      4: ["signals", "내 신호대로만|Only By My Signal|ぼくの信号どおりに", "신호가 켜지는 차례를 외워 똑같이 눌러야 합니다. 틀리면 사고가 납니다.|Memorize the order of the lights and repeat it. A mistake causes an accident.|信号がつく順番を覚えて同じように押します。間違えると事故になります。"],
      8: ["torch", "꺼져 가는 손전등|The Dying Flashlight|消えかけの懐中電灯", "온 도시의 불을 끕니다. 손전등을 비출 기회는 세 번뿐입니다.|Turns off the whole city. You get only three beams of light.|街中の明かりを消します。懐中電灯で照らせるのは3回だけです。"],
      12: ["alibi", "그 시간, 어디에 계셨습니까|Where Were You Then|その時間、どちらに", "예전에 내가 있던 곳을 캐묻습니다. 기록과 다르게 말하면 들킵니다.|Asks where you were before. If your answer differs from the records, you're caught.|以前いた場所を問いただします。記録と違うことを言うと見破られます。"],
      14: ["warmseat", "따뜻한 자리|The Warm Seat|あたたかい席", "내 능력 위에 올라앉습니다. 방금까지 사람이 있던 자리로 꾀어내야 합니다.|Sits on your ability. Lure it to a place where someone just was.|自分の能力の上に座り込みます。ついさっきまで人がいた場所へ誘い出してください。"],
      18: ["boxes", "선물은 하나, 폭죽은 나머지|One Present, the Rest Are Bangs|プレゼントは一つ、残りは爆竹", "선물이 든 상자를 섞습니다. 쓸수록 빠르고 많이 섞습니다.|Shuffles the box with the present. Each time it gets faster and longer.|プレゼントの箱を混ぜます。使うほど速く、多く混ぜます。"],
      20: ["forged", "커피만 드리던 사람|The One Who Only Served Coffee|コーヒーを出すだけの人", "위치 기록 한 줄을 몰래 고쳐 씁니다. 찾지 못하면 내가 범인이 됩니다.|Secretly rewrites one location record. Miss it, and you become the culprit.|位置記録を一行、こっそり書き換えます。見つけられないと自分が犯人にされます。"],
      26: ["trust", "정말로요|Honestly|本当ですよ", "참말과 거짓말을 섞어 말합니다. 속은 만큼 빼앗깁니다.|Mixes truth and lies. You lose as much as you believe.|本当と嘘を混ぜて話します。だまされた分だけ奪われます。"],
      27: ["battery", "배터리 두 칸|Two Bars Left|電池は残り二つ", "전화가 네 통 걸려 오는데 두 번만 받을 수 있습니다. 못 받은 친구는 표를 잃습니다.|Four calls come, but you can answer only two. Friends you miss lose their vote.|電話が4本かかりますが、出られるのは2回だけ。出られなかった友だちは票を失います。"],
    },
    horror: {
      4: ["carriage", "마지막 빈자리|The Last Empty Seat|最後の空席", "마차에 한 사람을 태워 갑니다. 누가 탈지는 내가 정해야 합니다.|Takes one person away in the coach. You must decide who rides.|馬車に一人を乗せて去ります。誰が乗るかは自分が決めます。"],
      8: ["embers", "배 속의 불|The Fire in His Belly|腹の中の火", "마을의 불을 모두 삼킵니다. 남은 불씨 하나를 꺼지기 전에 옮겨야 합니다.|Swallows all the fire in town. Carry the last ember before it dies.|町の火をすべて飲み込みます。残った火種を、消える前に運んでください。"],
      12: ["patrol", "등불 순찰|Lantern Rounds|灯りの見回り", "내 둘레의 네 칸을 차례로 돌며 등불로 비춥니다. 문밖으로 나가도 걸립니다.|Checks the four squares around you by lantern. Leaving them gets you caught too.|周りの4マスを順に回って灯りで照らします。外へ出ても見つかります。"],
      14: ["blink", "눈을 깜빡이지 마|Don't Blink|まばたきしないで", "내가 눈을 깜빡일 때마다 한 걸음씩 다가옵니다.|Takes one step closer every time you blink.|まばたきするたびに、一歩ずつ近づいてきます。"],
      18: ["reverse", "거꾸로 우는 광대|The Clown Who Cries Backward|さかさまに泣く道化", "웃을 때는 말한 대로, 울 때는 거꾸로 해야 합니다. 쓸수록 빨라집니다.|Obey the smile, disobey the tears. It gets faster each time.|笑ったら言うとおりに、泣いたら反対に。使うほど速くなります。"],
      20: ["callnames", "아무도 부르지 않는 이름|Names No One Calls|誰も呼ばない名前", "내가 부르지 않은 사람의 이름과 표를 지웁니다. 쓸수록 부를 수 있는 이름이 줄어듭니다.|Erases the names and votes of those you don't call. You can call fewer each time.|呼ばれなかった人の名前と票を消します。使うほど呼べる名前が減ります。"],
      27: ["timecards", "연장 근무|Overtime Shift|時間外労働", "시곗바늘을 거꾸로 돌립니다. 가장 오래 일한 사람을 찾아 집에 보내야 멈춥니다.|Turns the clock back. Find who worked longest and send them home to stop it.|時計の針を戻します。いちばん長く働いた人を家に帰すと止まります。"],
    },
    pink: {
      4: ["holdhand", "이번엔 안 놓아|Not Letting Go This Time|今度は離さない", "친구 한 명을 꼭 안고 놓아주지 않습니다. 곁으로 가서 손을 잡아 줘야 합니다.|Hugs a friend and won't let go. Go and take their hand.|友だちを一人抱きしめて離しません。そばへ行って手を握ってください。"],
      8: ["dream", "하나만 이상한 꿈|A Dream With One Thing Wrong|一つだけおかしな夢", "모두를 꿈속으로 데려갑니다. 사실이 아닌 것을 찾아야 깨어납니다.|Takes everyone into a dream. Find what isn't true to wake up.|みんなを夢の中へ連れていきます。本当ではないことを見つけると目が覚めます。"],
      12: ["thrice", "세 번 물어볼게|I'll Ask You Three Times|三回聞くね", "같은 것을 다시 묻습니다. 처음 한 말과 다르면 거짓말이 됩니다.|Asks the same thing again. If your answer changes, it becomes a lie.|同じことをもう一度聞きます。最初の答えと違えば、嘘になります。"],
      14: ["hotcold", "나 여기 있는데|I'm Right Here|ここにいるのに", "지도에 없는 자리에 숨습니다. 가까워질수록 따뜻하다고 말해 줍니다.|Hides where no map shows. It says “warmer” as you get closer.|地図にない場所に隠れます。近づくほど、あたたかいと教えてくれます。"],
      18: ["countdown", "셋 셀 때까지 나만 봐|Look at Me Till Three|三つ数えるまで見てて", "숫자를 세다가 도중에 숨깁니다. 정확히 0에 놀라 주지 않으면 삐집니다.|Counts down, then hides the numbers. Be surprised exactly at zero or it sulks.|数を数えて途中で隠します。ちょうど0で驚いてあげないと、すねます。"],
      20: ["replyto", "이름 없는 편지|A Letter With No Name|名前のない手紙", "채팅에서 누가 한 말을 편지로 보냅니다. 그 사람에게 답장하지 않으면 모두의 입을 꿰맵니다.|Sends you something someone said in chat. Reply to the wrong person and every mouth is sewn shut.|チャットで誰かが言った言葉を手紙で送ります。その人に返事をしないと、みんなの口を縫い閉じます。"],
      27: ["lastorder", "마지막으로 끌 불|The Last Light to Go Out|最後に消す明かり", "기록, 건물, 능력을 모두 끕니다. 무엇을 오래 끌지는 내가 정해야 합니다.|Shuts off records, buildings and abilities. You decide which stays off longest.|記録、建物、能力をすべて消します。どれを長く消すかは自分が決めます。"],
    },
    cyber: {
      4: ["giveway", "비켜 주지 않는 길|The Road That Won't Clear|退かない道", "구급차가 지나갈 길을 막아섭니다. 길을 비켜 줘야 지나갈 수 있습니다.|Blocks the road an ambulance needs. Move aside to let it through.|救急車の通る道をふさぎます。道を空けないと通れません。"],
      8: ["onelight", "하나가 모자란 전기|One Short of Enough|一つ足りない電気", "도시의 전기를 빨아들입니다. 불을 켤 수 있는 곳은 하나뿐입니다.|Drains the city's power. Only one place can be lit.|街の電気を吸い上げます。明かりをつけられるのは一か所だけです。"],
      12: ["command", "명령을 기다립니다|Awaiting Orders|命令を待っています", "드론을 띄워 한 사람을 쫓습니다. 듣고 싶은 말을 해 주지 않으면 나에게 돌아옵니다.|Launches a drone to follow someone. Without the words it longs for, it turns on you.|ドローンを飛ばして一人を追います。聞きたい言葉をかけないと、自分に向かってきます。"],
      14: ["echo", "조금 전의 나|Me, a Moment Ago|少し前の自分", "내가 걸은 길을 내 잔상이 그대로 따라옵니다. 쓸수록 바짝 쫓아옵니다.|Your own afterimage walks the path you took. It follows closer each time.|自分の残像が、歩いた道をそのまま追ってきます。使うほど間近に迫ります。"],
      18: ["chicken", "마지막 1초|The Last Second|最後の1秒", "폭탄을 함께 쥡니다. 일찍 놓아도, 늦게 놓아도 집니다.|Makes you hold a bomb together. Let go too early or too late and you lose.|いっしょに爆弾を握らせます。早く離しても、遅く離しても負けです。"],
      20: ["missing", "깨끗한 명단|The Clean List|きれいな名簿", "명단에서 이름을 지웁니다. 누가 있었는지 떠올리지 못하면 모두 지워집니다.|Erases names from the list. Forget who was there and everyone is erased.|名簿から名前を消します。誰がいたか思い出せないと、全員消されます。"],
      27: ["bills", "미납 안내|Payment Overdue|未納のお知らせ", "청구서를 차례로 보냅니다. 미룬 빚은 두 배가 됩니다.|Sends bills one after another. What you put off doubles.|請求書を次々に送ります。先延ばしにした借りは倍になります。"],
    },
    dungeon: {
      4: ["visitors", "웃으며 부탁하는 얼굴|The Face That Asks With a Smile|笑って頼む顔", "세 사람이 문을 열어 달라고 합니다. 한 사람은 거짓말을 하고 있습니다.|Three people ask you to open the gate. One of them is lying.|三人が門を開けてほしいと言います。一人は嘘をついています。"],
      8: ["finale", "끝난 척하는 음악|Music That Pretends to End|終わったふりの音楽", "연주를 멈추는 척합니다. 진짜로 끝난 뒤에만 박수를 쳐야 합니다.|Pretends the music has ended. Clap only when it truly has.|演奏が終わったふりをします。本当に終わってから拍手してください。"],
      12: ["confess", "빛 아래의 고백|Confession Under the Light|光の下の告白", "숨긴 것 하나를 내놓으라고 합니다. 거짓말이 들키면 모두 빼앗습니다.|Demands one thing you hide. If caught in a lie, you lose them all.|隠したものを一つ差し出せと迫ります。嘘が見破られると全部奪います。"],
      14: ["proveme", "내가 진짜야|I Am the Real One|俺が本物だ", "그림자가 내 행세를 합니다. 나에 대한 물음에 답해 내가 진짜임을 보여야 합니다.|A shadow pretends to be you. Prove you're real by answering about yourself.|影が自分のふりをします。自分についての質問に答え、本物だと示してください。"],
      18: ["forge", "부러지지 않는 온도|The Heat That Won't Break|折れない温度", "검을 불에 넣습니다. 온도를 맞추지 못하면 검도, 내 능력도 부러집니다.|Puts a sword in the fire. Miss the heat, and both the sword and your ability break.|剣を火に入れます。温度を合わせないと、剣も自分の能力も折れます。"],
      20: ["whichone", "빌린 얼굴|The Borrowed Face|借りた顔", "친구와 똑같은 사람이 나타납니다. 말투만이 다릅니다.|Someone identical to your friend appears. Only the way they talk is different.|友だちとそっくりな人が現れます。違うのは話し方だけです。"],
      27: ["setting", "식기 전에 앉아요|Sit Before It Gets Cold|冷めないうちに座って", "흩어진 그릇을 모아 상을 차리라고 합니다. 늦으면 모두를 식탁으로 끌어옵니다.|Asks you to gather dishes and set the table. If you're late, everyone is pulled to it.|散らばった器を集めて食卓を整えろと言います。遅れると全員を食卓へ引き寄せます。"],
    },
    pirate: {
      4: ["tug", "닻줄 당기기|Pulling the Anchor Chain|錨の綱引き", "닻줄로 내 배를 끌어당깁니다. 더 세게 당겨야 이깁니다.|Drags your boat down by the anchor chain. Pull harder to win.|錨の鎖で船を引っ張ります。もっと強く引けば勝ちです。"],
      8: ["flashcode", "가짜 등대|The False Lighthouse|偽の灯台", "가짜 불빛으로 배를 부릅니다. 진짜 등대와 똑같이 깜빡이는 불빛을 골라야 합니다.|Calls ships with false lights. Pick the one that blinks just like the real lighthouse.|偽の明かりで船を呼びます。本物の灯台と同じに光る明かりを選んでください。"],
      12: ["blame", "항구의 소문|Harbor Rumor|港のうわさ", "무서운 소문을 퍼뜨립니다. 그럴듯한 이름을 대지 못하면 내 이야기가 됩니다.|Spreads a frightening rumor. Without a believable name, it becomes about you.|怖いうわさを広めます。もっともらしい名前を出せないと、自分の話になります。"],
      14: ["contagion", "옮아가는 노래|The Song That Spreads|うつる歌", "노래가 사람에게서 사람으로 옮습니다. 들으면 나도 부르게 됩니다.|The song passes from person to person. If you hear it, you sing too.|歌が人から人へうつります。聞けば自分も歌い出します。"],
      18: ["fuse", "타들어 가는 심지|The Burning Fuse|燃える導火線", "누군가를 향해 심지에 불을 붙입니다. 달려가는 불똥을 앞질러야 합니다.|Lights a fuse toward someone. Get ahead of the running spark.|誰かに向けて導火線に火をつけます。走る火花を先回りしてください。"],
      20: ["nameone", "이름 하나만 주게|Just Give Me One Name|名前を一つくれ", "명부에 이름 하나를 적게 합니다. 적힌 사람은 한동안 유령선에 오릅니다.|Makes you write one name. That person boards the ghost ship for a while.|名簿に名前を一つ書かせます。書かれた人はしばらく幽霊船に乗ります。"],
      27: ["bearings", "지도에 없는 섬|The Island on No Map|地図にない島", "지도에서 섬을 지웁니다. 방향과 거리만으로 찾아가야 합니다.|Erases an island from the map. Find it by direction and distance alone.|地図から島を消します。方角と距離だけで探してください。"],
    },
    space: {
      4: ["race", "이번엔 안 늦어|Not Late This Time|今度は遅れない", "결승선까지 달리기 시합을 겁니다. 지면 바람처럼 지나갑니다.|Challenges you to a race. Lose, and it passes like the wind.|ゴールまでの競走を挑みます。負けると風のように去ります。"],
      8: ["shadowpull", "따라오는 그림자|The Shadow That Follows|ついてくる影", "커다란 그림자가 사람을 덮으러 갑니다. 가까이 가면 나를 따라옵니다.|A great shadow goes to cover someone. Get close and it follows you instead.|大きな影が人を覆いに行きます。近づくと自分についてきます。"],
      12: ["predict", "앞질러 쏘는 화살|The Arrow That Leads|先回りの矢", "내가 갈 자리로 화살을 쏩니다. 가던 대로 가면 맞습니다.|Shoots where you are about to be. Keep your course and you're hit.|これから行く場所へ矢を放ちます。そのまま進むと当たります。"],
      14: ["breaths", "한 명 더 있는 숨소리|One More Breath in the Room|一人多い息づかい", "어둠 속에서 불규칙하게 숨을 쉽니다. 몇 번인지 세지 못하면 기록에서 사라집니다.|Breathes unevenly in the dark. Miscount, and the records go silent.|暗闇で不規則に息をします。数え損ねると、記録が途絶えます。"],
      18: ["warmth", "다 같이 있으면 안 추워|Together We're Not Cold|みんなでいれば寒くない", "나를 차갑게 식힙니다. 혼자면 얼고, 여럿이 모이면 탑니다.|Chills you. Alone you freeze, in a crowd you burn.|体を冷やします。一人だと凍え、大勢だと焼けます。"],
      20: ["doubleup", "한 번 더, 하시겠습니까|Would You Like One More|もう一度、いかがですか", "더 큰 상품을 걸고 계속하라고 꾀어냅니다. 빗나가면 모두 가져갑니다.|Tempts you to go on for a bigger prize. One miss and it takes everything.|もっと大きな賞品で続けるよう誘います。外れると全部持っていきます。"],
      27: ["assemble", "지워진 말|The Erased Words|消された言葉", "문장을 잡음 속에 흩어 놓습니다. 차례대로 이어야 그 말이 들립니다.|Scatters a sentence in static. Put it in order to hear it.|文を雑音の中に散らします。順につなげると、その言葉が聞こえます。"],
    },
    dev: {
      4: ["letgo", "먼저 놓는 사람|Whoever Lets Go First|先に離す人", "내 능력을 붙잡고 내가 먼저 놓기를 기다립니다. 둘 다 버티면 둘 다 잃습니다.|Grabs your ability and waits for you to let go first. If both hold on, both lose.|自分の能力をつかんで、先に離すのを待ちます。二人とも離さないと、どちらも失います。"],
      8: ["savepoint", "저장했음?|Did You Save?|保存しました？", "곧 모든 것을 되돌립니다. 저장한 것만 남습니다.|Soon rolls everything back. Only what you saved remains.|もうすぐすべてを巻き戻します。保存したものだけが残ります。"],
      12: ["deleteline", "빨간 줄|The Red Line|赤い線", "내 기록을 모두에게 읽어 줍니다. 읽기 전에 지울 수 있는 줄은 정해져 있습니다.|Reads your log to everyone. You may delete only so many lines first.|自分の記録をみんなに読み上げます。その前に消せる行は決まっています。"],
      14: ["steps", "셋 중에 나|One of Three|三人のうちのぼく", "가짜 둘을 만듭니다. 사람이 걸을 수 있는 길을 걸은 하나가 진짜입니다.|Makes two fakes. The real one walked a path a person could walk.|偽物を二人作ります。人が歩ける道を歩いた一人が本物です。"],
      18: ["pipes", "새는 관|Leaking Pipes|漏れる管", "내 것이 여기저기서 새어 나갑니다. 새는 곳을 그때그때 막아야 합니다.|What's yours leaks out everywhere. Plug each leak as it starts.|自分のものがあちこちから漏れます。漏れるたびにふさいでください。"],
      20: ["consent", "읽지 않고 누르는 승인|Approved Without Reading|読まずに押す承認", "허락을 구하는 창을 띄웁니다. 나쁜 내용은 글 끝에 숨어 있습니다.|Pops up permission requests. The harm hides at the end of the text.|許可を求める画面を出します。悪い内容は文の終わりに隠れています。"],
      27: ["unknown", "모르겠습니다|I Don't Know|わかりません", "물음을 던집니다. 알 수 없는 것을 아는 척하면 불을 끕니다.|Asks questions. Pretend to know the unknowable and the lights go out.|質問を投げかけます。わからないことを知ったふりをすると、明かりを消します。"],
    },
  };
  const HOLES = {
    signals: "맞히면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|If you succeed, you get two names. One of them is always the boss.|成功すると二人の名前が出ます。一人は必ずボスです。",
    embers: "불씨를 끝까지 옮기면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|Carry the ember all the way and you get two names. One is always the boss.|火種を最後まで運ぶと二人の名前が出ます。一人は必ずボスです。",
    torch: "빛을 맞고 다른 쪽으로 달아나는 사람은 보스뿐입니다.|Only the boss runs away when the light hits.|光が当たって逃げるのはボスだけです。",
    carriage: "내가 마차에 타면 마부에게서 300m 안에 내립니다. 그때 가까이 있는 사람을 보세요.|If you ride, you get off within 300 m of the coachman. See who is nearby then.|自分が馬車に乗ると、御者から300m以内で降ります。そのとき近くにいる人を見てください。",
    holdhand: "친구를 구하면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|Save your friend and you get two names. One is always the boss.|友だちを助けると二人の名前が出ます。一人は必ずボスです。",
    dream: "꿈에서 깨면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|Wake up and you get two names. One is always the boss.|夢から覚めると二人の名前が出ます。一人は必ずボスです。",
    giveway: "구급차가 지나간 뒤에도 길 안에 있는 사람이 보스입니다.|Whoever is still on the road after the ambulance passes is the boss.|救急車が通った後も道の中にいる人がボスです。",
    onelight: "불을 켠 칸에 새로 나타나는 사람이 보스입니다.|The one who newly appears in the lit square is the boss.|明かりをつけたマスに新しく現れる人がボスです。",
    visitors: "지도의 마지막 기록과 다른 곳에서 왔다고 말하는 사람이 보스입니다.|The one who claims a place different from the last record on the map is the boss.|地図の最後の記録と違う場所から来たと言う人がボスです。",
    finale: "연주가 끝난 뒤에 박수를 치면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|Clap after the music ends and you get two names. One is always the boss.|演奏が終わってから拍手すると二人の名前が出ます。一人は必ずボスです。",
    tug: "줄을 다 끌어 올리면 표시가 나옵니다. 그 자리에서 가장 가까운 사람이 보스입니다.|Pull the chain all the way up and a mark appears. Whoever is closest to it is the boss.|鎖を引き上げると印が出ます。その場所にいちばん近い人がボスです。",
    flashcode: "두 번 다 맞히면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|Get both right and you get two names. One is always the boss.|2回とも当てると二人の名前が出ます。一人は必ずボスです。",
    race: "내가 먼저 도착하면, 뒤이어 결승선에 나타나는 사람이 보스입니다.|If you arrive first, the one who appears at the finish right after you is the boss.|自分が先に着くと、続いてゴールに現れる人がボスです。",
    shadowpull: "그림자를 빈 곳으로 끌고 가면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|Lead the shadow to an empty place and you get two names. One is always the boss.|影を誰もいない所へ連れていくと二人の名前が出ます。一人は必ずボスです。",
    letgo: "내가 먼저 놓으면 상대도 다음에 놓습니다.|If you let go first, the other lets go next.|自分が先に離すと、相手も次に離します。",
    savepoint: "저장한 코인이 있으면 두 사람의 이름이 나옵니다. 한 명은 반드시 보스입니다.|If you saved any coins, you get two names. One is always the boss.|保存したコインがあれば二人の名前が出ます。一人は必ずボスです。",
  };
  // 맨 처음 스토리모드를 시작하는 사람에게 안내역이 알려 주는 기본 규칙. 구글 계정마다, 로그인하지 않았으면 브라우저마다 한 번만 나온다(story-book.js 의 basicRules).
  const RULES = {
    classic: [
      "기본 규칙부터 알려 드리겠습니다. 이 가운데 마피아가 숨어 있습니다. 마피아를 찾아 투표로 모두 내보내면 시민이 이깁니다.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|まず基本のルールをご案内します。この中にマフィアが隠れています。マフィアを見つけて投票で全員追い出せば、市民の勝ちです。",
      "지도에서 가고 싶은 곳을 누르면 움직입니다. 빨간 핀이 마피아입니다. 보이면 버스로 멀리 피하십시오. 셋 이상 모여 있으면 보이지 않습니다.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押すと移動します。赤いピンがマフィアです。見えたらバスで遠くへ逃げてください。3人以上集まると見えません。",
      "사건이 나면 [SNS]에 시각과 장소가 올라옵니다. [참가자]에서 그때 그곳에 있던 사람을 찾으십시오.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きると[SNS]に時刻と場所が出ます。[参加者]で、その時そこにいた人を探してください。",
      "채팅에서 한 말과 위치 기록이 다르면, 그 사람을 의심하십시오.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違っていたら、その人を疑ってください。",
      "의심되는 사람을 [투표]에 올려 내보내면 됩니다. 그럼 이야기를 시작하겠습니다.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しい人を[投票]にかけて追い出せばいいのです。では、物語を始めます。",
    ],
    horror: [
      "규칙부터 들어라. 너희 가운데 마피아가 숨어 있다. 마피아를 찾아 투표로 모두 내보내면 시민이 이긴다.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|まず掟を聞け。お前たちの中にマフィアが隠れている。見つけ出し、投票で全員追い出せば市民の勝ちだ。",
      "지도에서 가고 싶은 곳을 누르면 움직인다. 빨간 핀이 마피아다. 보이면 버스로 멀리 달아나라. 셋 이상 모여 있으면 보이지 않는다.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押せば動く。赤いピンがマフィアだ。見えたらバスで遠くへ逃げろ。3人以上集まると見えない。",
      "사건이 나면 [SNS]에 시각과 장소가 적힌다. [참가자]에서 그때 그곳에 있던 자를 찾아라.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きれば[SNS]に時刻と場所が記される。[参加者]で、その時そこにいた者を探せ。",
      "채팅에서 한 말과 위치 기록이 다르면, 그 자를 의심해라.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違えば、その者を疑え。",
      "의심되는 자를 [투표]에 올려 내보내라. 이제 이야기가 시작된다.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しい者を[投票]にかけて追い出せ。さあ、物語が始まる。",
    ],
    pink: [
      "규칙부터 알려 준다냥! 이 중에 마피아가 숨어 있다냥. 마피아를 찾아서 투표로 모두 내보내면 시민이 이긴다냥!|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win, meow!|まずルールを教えるにゃ！この中にマフィアが隠れてるにゃ。見つけて投票で全員追い出せば、市民の勝ちだにゃ！",
      "지도에서 가고 싶은 곳을 누르면 움직인다냥. 빨간 핀이 마피아다냥. 보이면 버스로 멀리 도망가라냥! 셋 이상 모여 있으면 안 보인다냥.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together, meow!|地図で行きたい場所を押すと動くにゃ。赤いピンがマフィアにゃ。見えたらバスで遠くへ逃げるにゃ！3人以上集まると見えないにゃ。",
      "사건이 나면 [SNS]에 시각과 장소가 올라온다냥. [참가자]에서 그때 그곳에 있던 사람을 찾아라냥!|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time, meow!|事件が起きると[SNS]に時刻と場所が出るにゃ。[参加者]で、その時そこにいた人を探すにゃ！",
      "채팅에서 한 말과 위치 기록이 다르면 수상하다냥!|If what someone says in chat does not match their location record, suspect them, meow!|チャットの話と位置記録が違ったら、怪しいにゃ！",
      "수상한 사람을 [투표]에 올려서 내보내면 된다냥. 그럼 이야기 시작이다냥!|Put your suspect to a [vote] to send them out. Now, let the story begin, meow!|怪しい人を[投票]にかけて追い出せばいいにゃ。じゃあ、お話の始まりだにゃ！",
    ],
    cyber: [
      "규칙부터 알려 줄게. 이 중에 마피아가 숨어 있어. 마피아를 찾아 투표로 모두 내보내면 시민이 이겨.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|まずルールを教える。この中にマフィアが隠れてる。見つけて投票で全員追い出せば、市民の勝ち。",
      "지도에서 가고 싶은 곳을 누르면 움직여. 빨간 핀이 마피아야. 보이면 버스로 멀리 피해. 셋 이상 모여 있으면 안 보여.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押すと動く。赤いピンがマフィア。見えたらバスで遠くへ逃げて。3人以上集まると見えないよ。",
      "사건이 나면 [SNS]에 시각과 장소가 올라와. [참가자]에서 그때 그곳에 있던 사람을 찾아.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きると[SNS]に時刻と場所が出る。[参加者]で、その時そこにいた人を探して。",
      "채팅에서 한 말과 위치 기록이 다르면, 의심해.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違ったら、疑って。",
      "수상한 사람을 [투표]에 올려서 내보내. 그럼 시작할게.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しい人を[投票]にかけて追い出して。じゃあ、始めよう。",
    ],
    dungeon: [
      "규칙부터 알려 드리겠소. 그대들 가운데 마피아가 숨어 있소. 마피아를 찾아 투표로 모두 내보내면 시민이 이기오.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|まず掟を教えよう。そなたらの中にマフィアが隠れておる。見つけて投票で全員追い出せば、市民の勝ちじゃ。",
      "지도에서 가고 싶은 곳을 누르면 움직이오. 빨간 핀이 마피아요. 보이면 버스로 멀리 피하시오. 셋 이상 모여 있으면 보이지 않소.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押せば動くぞ。赤いピンがマフィアじゃ。見えたらバスで遠くへ逃げるのじゃ。3人以上集まると見えぬ。",
      "사건이 나면 [SNS]에 시각과 장소가 올라오오. [참가자]에서 그때 그곳에 있던 자를 찾으시오.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きれば[SNS]に時刻と場所が出る。[参加者]で、その時そこにいた者を探すのじゃ。",
      "채팅에서 한 말과 위치 기록이 다르면, 그자를 의심하시오.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違えば、その者を疑うのじゃ。",
      "의심되는 자를 [투표]에 올려 내보내시오. 그럼 이야기를 시작하겠소.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しい者を[投票]にかけて追い出すのじゃ。では、物語を始めよう。",
    ],
    pirate: [
      "규칙부터 알려 주겠네. 이 가운데 마피아가 숨어 있네. 마피아를 찾아 투표로 모두 내보내면 시민이 이기네.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|まず掟を教えてやろう。この中にマフィアが隠れている。見つけて投票で全員追い出せば、市民の勝ちだ。",
      "지도에서 가고 싶은 곳을 누르면 움직이네. 빨간 핀이 마피아일세. 보이면 버스로 멀리 피하게. 셋 이상 모여 있으면 보이지 않네.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押せば動く。赤いピンがマフィアだ。見えたらバスで遠くへ逃げな。3人以上集まると見えないぜ。",
      "사건이 나면 [SNS]에 시각과 장소가 올라오네. [참가자]에서 그때 그곳에 있던 사람을 찾게.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きると[SNS]に時刻と場所が出る。[参加者]で、その時そこにいたやつを探しな。",
      "채팅에서 한 말과 위치 기록이 다르면, 그 사람을 의심하게.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違ったら、そいつを疑いな。",
      "의심되는 사람을 [투표]에 올려 내보내면 되네. 그럼 이야기를 시작하지.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しいやつを[投票]にかけて追い出すんだ。じゃあ、物語を始めるぞ。",
    ],
    space: [
      "기본 규칙을 안내합니다. 이 가운데 마피아가 숨어 있습니다. 마피아를 찾아 투표로 모두 내보내면 시민이 이깁니다.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|基本のルールをご案内します。この中にマフィアが隠れています。見つけて投票で全員追い出せば、市民の勝ちです。",
      "지도에서 가고 싶은 곳을 누르면 움직입니다. 빨간 핀이 마피아입니다. 보이면 버스로 멀리 피하십시오. 셋 이상 모여 있으면 보이지 않습니다.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押すと移動します。赤いピンがマフィアです。見えたらバスで遠くへ逃げてください。3人以上集まると見えません。",
      "사건이 나면 [SNS]에 시각과 장소가 올라옵니다. [참가자]에서 그때 그곳에 있던 사람을 찾으십시오.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きると[SNS]に時刻と場所が出ます。[参加者]で、その時そこにいた人を探してください。",
      "채팅에서 한 말과 위치 기록이 다르면 의심하십시오.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違っていたら、その人を疑ってください。",
      "의심되는 사람을 [투표]에 올려 내보내십시오. 이야기를 시작합니다.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しい人を[投票]にかけて追い出してください。物語を開始します。",
    ],
    dev: [
      "규칙부터 알려 줌. 이 중에 마피아가 숨어 있음. 마피아를 찾아 투표로 모두 내보내면 시민이 이김.|First, the basic rules. The Mafia is hiding among you. Find them all and vote them out, and the citizens win.|まずルールの説明です。この中にマフィアが隠れています。見つけて投票で全員追い出せば、市民の勝ちです。",
      "지도에서 가고 싶은 곳을 누르면 움직임. 빨간 핀이 마피아임. 보이면 버스로 멀리 피하면 됨. 셋 이상 모여 있으면 안 보임.|Tap a place on the map to go there. The red pin is the Mafia. If you see it, take a bus far away. It does not show when three or more people are together.|地図で行きたい場所を押すと移動します。赤いピンがマフィアです。見えたらバスで遠くへ逃げてください。3人以上集まると見えません。",
      "사건이 나면 [SNS]에 시각과 장소가 올라옴. [참가자]에서 그때 그곳에 있던 사람을 찾으면 됨.|When something happens, the time and place appear on the [Feed]. Open [Players] and find who was there at that time.|事件が起きると[SNS]に時刻と場所が出ます。[参加者]で、その時そこにいた人を探してください。",
      "채팅에서 한 말과 위치 기록이 다르면 의심하면 됨.|If what someone says in chat does not match their location record, suspect them.|チャットの話と位置記録が違っていたら、その人を疑ってください。",
      "수상한 사람을 [투표]에 올려 내보내면 됨. 그럼 이야기 시작함.|Put your suspect to a [vote] to send them out. Now, let the story begin.|怪しい人を[投票]にかけて追い出せばOKです。では、物語を開始します。",
    ],
  };
  // 시설은 세계마다 다르다. 둘러볼 때(7편) 안내역이 자기 말투로 소개한다. 이름은 원래 이름으로 적으면 그 세계의 이름으로 바뀐다.
  const PLACES = {
    classic: {
      power: "거리의 불빛을 책임지는 [전력 관리소]입니다. 마피아가 여기서 작업하면 정전이 됩니다.|This is the [power station]. It lights every street. If the Mafia works here, there is a blackout.|街の明かりを支える[電力管理所]です。マフィアがここで作業すると停電になります。",
      water: "온 동네에 물을 보내는 [상수도 관리소]입니다. 시민이 여기서 작업하면 물이 끊깁니다.|This is the [water works]. If a citizen works here, the water is cut off.|町中に水を送る[水道管理所]です。市民がここで作業すると水が止まります。",
      garage: "기름 냄새 나는 [정비소]입니다. 시민은 여기서 타이어를 갈 수 있습니다.|This is the [garage]. It smells of oil. Citizens can change tires here.|油の匂いがする[整備所]です。市民はここでタイヤを替えられます。",
      restaurant: "김이 모락모락 나는 [식당]입니다. 시민은 여기서 순두부를 먹을 수 있습니다.|This is the [restaurant], warm and steamy. Citizens can eat soft tofu stew here.|湯気の立つ[食堂]です。市民はここでスンドゥブを食べられます。",
      church: "늘 문이 열려 있는 [교회]입니다. 여기서 기도하면 내 위치 기록이 더 자주 남습니다.|This is the [church]. Its door is always open. Pray here and your location is recorded more often.|いつも扉が開いている[教会]です。ここで祈ると自分の位置記録が増えます。",
    },
    horror: {
      power: "낡은 기계가 아직 숨을 쉬는 [전력 관리소]이다. 마피아가 손대면 온 마을이 어두워진다.|This is the [power station]. The old machine still breathes. If the Mafia touches it, the whole village goes dark.|古い機械がまだ息をしている[電力管理所]だ。マフィアが触れれば村中が暗くなる。",
      water: "붉은 녹물이 떨어지는 [상수도 관리소]이다. 시민이 잠그면 물이 끊긴다.|This is the [water works]. Red rust drips from it. If a citizen shuts it, the water stops.|赤い錆水が滴る[水道管理所]だ。市民が閉めれば水が止まる。",
      garage: "주인 없는 수레가 쌓인 [정비소]이다. 시민은 여기서 쓸 만한 바퀴를 골라 갈 수 있다.|This is the [garage], piled with carts nobody owns. Citizens can find a better wheel here.|持ち主のない車が積まれた[整備所]だ。市民はここでましな車輪に替えられる。",
      restaurant: "아무도 없는데 솥이 끓는 [식당]이다. 시민은 여기서 붉은 스튜를 먹을 수 있다.|This is the [restaurant]. Nobody is here, yet the pot boils. Citizens can eat red stew.|誰もいないのに鍋が煮える[食堂]だ。市民はここで赤いシチューを食べられる。",
      church: "지붕이 내려앉은 [교회]이다. 여기서 기도하면 네 위치 기록이 더 자주 남는다.|This is the [church]. Its roof has fallen. Pray here and your location is recorded more often.|屋根の落ちた[教会]だ。ここで祈ればお前の位置記録が増える。",
    },
    pink: {
      power: "밤마다 별빛을 만드는 [전력 관리소]이다냥! 마피아가 장난치면 별빛이 꺼진다냥.|This is the [power station], meow! It makes starlight every night. If the Mafia plays a trick here, the lights go out.|毎晩、星明かりを作る[電力管理所]だにゃ！マフィアがいたずらすると明かりが消えるにゃ。",
      water: "무지개가 뜨는 [상수도 관리소]이다냥. 시민이 잠그면 물이 안 나온다냥.|This is the [water works], meow. You can see rainbows here. If a citizen turns it off, the water stops.|虹がかかる[水道管理所]だにゃ。市民が閉めると水が出なくなるにゃ。",
      garage: "고소한 냄새가 나는 [정비소]이다냥. 시민은 여기서 쿠키 바퀴로 갈 수 있다냥.|This is the [garage], meow. It smells like baking. Citizens can put on cookie wheels here.|香ばしい匂いの[整備所]だにゃ。市民はここでクッキー車輪に替えられるにゃ。",
      restaurant: "제일 달콤한 [식당]다냥! 시민은 여기서 딸기 수프를 먹을 수 있다냥.|This is the [restaurant], the sweetest spot, meow! Citizens can eat strawberry soup here.|一番あまい[食堂]だにゃ！市民はここでいちごスープを食べられるにゃ。",
      church: "종이 딸랑딸랑 울리는 [교회]이다냥. 소원을 빌면 내 위치 기록이 더 자주 남는다냥.|This is the [church], meow. The bell goes ding-dong. Make a wish and your location is recorded more often.|鐘がちりんと鳴る[教会]だにゃ。お願いすると自分の位置記録が増えるにゃ。",
    },
    cyber: {
      power: "이 도시의 심장, [전력 관리소]야. 마피아가 건드리면 도시가 꺼져.|This is the [power station], the heart of the city. If the Mafia touches it, the city goes dark.|この街の心臓、[電力管理所]。マフィアが触ると街が落ちる。",
      water: "뜨거운 도시를 식히는 [상수도 관리소]이야. 시민이 잠그면 물이 끊겨.|This is the [water works]. It cools the whole city. If a citizen shuts it, the water stops.|熱い街を冷やす[水道管理所]。市民が閉めると水が止まる。",
      garage: "밤새 불꽃이 튀는 [정비소]야. 시민은 여기서 부양 링을 갈 수 있어.|This is the [garage]. Sparks fly all night. Citizens can swap hover rings here.|夜通し火花が散る[整備所]。市民はここで浮上リングを替えられる。",
      restaurant: "비 오는 밤에도 간판이 켜진 [식당]야. 시민은 여기서 네온 라멘을 먹을 수 있어.|This is the [restaurant]. Its sign glows even in the rain. Citizens can eat neon ramen here.|雨の夜も看板が光る[食堂]。市民はここでネオンラーメンを食べられる。",
      church: "도시에서 제일 조용한 [교회]이야. 여기서 명상하면 내 위치 기록이 더 자주 남아.|This is the [church], the quietest place in the city. Meditate here and your location is recorded more often.|街で一番静かな[教会]。ここで瞑想すると自分の位置記録が増える。",
    },
    dungeon: {
      power: "푸른 불길이 타는 [전력 관리소]요. 마피아가 봉인하면 던전이 캄캄해지오.|This is the [power station], where blue fire burns. If the Mafia seals it, the dungeon goes dark.|青い炎が燃える[電力管理所]じゃ。マフィアが封印すれば迷宮が闇に沈む。",
      water: "물소리가 발밑을 울리는 [상수도 관리소]이오. 시민이 닫으면 물이 끊기오.|This is the [water works]. Water roars beneath your feet. If a citizen closes it, the water stops.|足元に水音が響く[水道管理所]じゃ。市民が閉じれば水が止まる。",
      garage: "망치 소리가 멎지 않는 [정비소]이오. 시민은 여기서 수레바퀴를 갈 수 있소.|This is the [garage]. The hammers never rest. Citizens can change cart wheels here.|槌の音がやまぬ[整備所]じゃ。市民はここで荷車の輪を替えられる。",
      restaurant: "모험담이 끊이지 않는 [식당]이오. 시민은 여기서 드래곤 스튜를 먹을 수 있소.|This is the [restaurant], full of old tales. Citizens can eat dragon stew here.|冒険話の絶えぬ[食堂]じゃ。市民はここでドラゴンシチューを食べられる。",
      church: "지하에서 하나뿐인 햇빛이 드는 [교회]이오. 기도하면 그대의 위치 기록이 더 자주 남소.|This is the [church], the only place underground with sunlight. Pray here and your location is recorded more often.|地下でただ1つ日の差す[教会]じゃ。ここで祈れば、そなたの位置記録が増える。",
    },
    pirate: {
      power: "밤바다의 하나뿐인 불빛, [전력 관리소]일세. 마피아가 부수면 온 바다가 캄캄해지네.|This is the [power station], the one light on the night sea. If the Mafia wrecks it, the whole sea goes dark.|夜の海でただ1つの明かり、[電力管理所]だ。マフィアが壊すと海中が真っ暗になる。",
      water: "배에서는 금보다 귀한 [상수도 관리소]일세. 시민이 잠그면 물이 끊기네.|This is the [water works], worth more than gold at sea. If a citizen locks it, the water stops.|船では金より貴い[水道管理所]だ。市民が閉めると水が止まる。",
      garage: "톱밥이 눈처럼 날리는 [정비소]일세. 시민은 여기서 돛을 갈 수 있네.|This is the [garage]. Sawdust flies like snow. Citizens can change sails here.|おがくずが雪のように舞う[整備所]だ。市民はここで帆を替えられる。",
      restaurant: "뱃노래가 끊이지 않는 [식당]일세. 시민은 여기서 해물 스튜를 먹을 수 있네.|This is the [restaurant], where the songs never stop. Citizens can eat seafood stew here.|舟歌の絶えない[食堂]だ。市民はここで海鮮シチューを食べられる。",
      church: "파도가 깎아 만든 [교회]일세. 기도하면 자네의 위치 기록이 더 자주 남네.|This is the [church], carved by the waves. Pray here and your location is recorded more often.|波が削って作った[教会]だ。ここで祈るとお前さんの位置記録が増える。",
    },
    space: {
      power: "함선의 심장, [전력 관리소]입니다. 마피아가 차단하면 함선이 어두워집니다.|This is the [power station], the heart of the ship. If the Mafia cuts it, the ship goes dark.|船の心臓、[電力管理所]です。マフィアが遮断すると船内が暗くなります。",
      water: "마실 물을 다시 만드는 [상수도 관리소]입니다. 시민이 잠그면 물이 끊깁니다.|This is the [water works]. It recycles all our water. If a citizen shuts it, the water stops.|飲み水を再生する[水道管理所]です。市民が閉めると水が止まります。",
      garage: "별이 바로 내다보이는 [정비소]입니다. 시민은 여기서 추진기를 갈 수 있습니다.|This is the [garage], open to the stars. Citizens can swap thrusters here.|星がすぐそこに見える[整備所]です。市民はここで推進器を替えられます。",
      restaurant: "음식이 떠다니지 않게 조심해야 하는 [식당]입니다. 시민은 여기서 우주 수프를 먹을 수 있습니다.|This is the [restaurant]. Mind the floating food. Citizens can eat space soup here.|食べ物が浮かないよう注意が必要な[食堂]です。市民はここで宇宙スープを食べられます。",
      church: "엔진 소리가 들리지 않는 [교회]입니다. 여기서 명상하면 위치 기록이 더 자주 남습니다.|This is the [church], where you cannot hear the engines. Meditate here and your location is recorded more often.|エンジンの音が届かない[教会]です。ここで瞑想すると位置記録が増えます。",
    },
    dev: {
      power: "[전력 관리소]임. 아무도 건드리지 말라고 적혀 있음. 마피아가 건드리면 셧다운됨.|This is the [power station]. The sign says do not touch. If the Mafia does, everything shuts down.|[電力管理所]です。「触るな」と書いてあります。マフィアが触ると落ちます。",
      water: "팬 소리가 제일 큰 [상수도 관리소]임. 시민이 잠그면 냉각수가 끊김.|This is the [water works], the loudest fan here. If a citizen shuts it, the coolant stops.|ファンの音が一番大きい[水道管理所]です。市民が閉めると冷却水が止まります。",
      garage: "항상 뭔가 돌아가는 [정비소]임. 시민은 여기서 모듈을 갈 수 있음.|This is the [garage]. Something is always running. Citizens can swap modules here.|いつも何かが動いている[整備所]です。市民はここでモジュールを替えられます。",
      restaurant: "야근의 친구 [식당]임. 시민은 여기서 알파벳 수프를 먹을 수 있음. 오타는 서비스임.|This is the [restaurant], a friend to night shifts. Citizens can eat alphabet soup here. Typos are free.|残業の友、[食堂]です。市民はここでアルファベットスープを食べられます。誤字はサービス。",
      church: "고무 오리가 고민을 들어 주는 [교회]임. 털어놓으면 내 위치 기록이 더 자주 남음.|This is the [church], where a rubber duck listens. Talk to it and your location is recorded more often.|ゴムのアヒルが悩みを聞く[教会]です。話すと自分の位置記録が増えます。",
    },
  };
  // 보스마다 노리는 시설이 하나씩 있다. 보스의 능력과 맞는 곳이다.
  const SITES = { 4: "garage", 8: "power", 12: "water", 14: "church", 18: "restaurant" };
  const CHAPTERS = {citizen: [["단서", 2], ["기록", 1], ["대화", 2], ["피하기", 1], ["투표", 2]], mafia: [["암살", 2], ["목격자", 1], ["피 씻기", 1], ["대답", 1], ["투표", 1]]};
  const at = (text, lang = "ko") => { const values = String(text || "").split("|"); return values[Math.max(0, ["ko", "en", "ja"].indexOf(lang))] || values[0]; };
  const api = { STAGES, ASKS, AFTER, TYPES, HELLO, DONE, WORLDS, JOBS, jobAt, JOB_TALES, ARTS, WANTS, HOLES, RULES, CHAPTERS, PLACES, SITES, PETS, at };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.STORY = api;
}(typeof globalThis === "undefined" ? this : globalThis));
