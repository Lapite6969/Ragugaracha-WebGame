"use strict";

/* 믿음의 말. 누가 무슨 일을 하는 사람인지는 본인만 안다. 그래서 들은 말이 참인지 거짓인지는 아무도 모르고, 믿을지 말지는 듣는 사람의 성격과 정에 달렸다.
   이 파일도 참인지 거짓인지 모른다. 말의 뜻만 알아듣는다.
   한 줄 = "반말|존댓말|영어|일본어 반말|일본어 존댓말"
   {n} 상대 · {m} 다른 이웃 · {v} 떠난 사람 · {f} 장소 */
const TRUST = Object.freeze({
  // 누가 제 일을 말했을 때
  believe: [
    "그렇구나. 네 말 믿을게, {n}.|그렇군요. 그 말씀 믿을게요, {n} 씨.|I see. I'll take your word for it, {n}.|そっか。{n}の言葉、信じるよ。|そうなんですね。{n}さんの言葉、信じます。",
    "{n}, 그 말 하기 쉽지 않았을 텐데. 말해 줘서 고마워.|{n} 씨, 그 말 하기 쉽지 않으셨을 텐데. 말해 주셔서 고마워요.|That can't have been easy to say, {n}. Thanks for telling us.|{n}、それ言うの、簡単じゃなかったよね。話してくれてありがとう。|{n}さん、言いにくかったですよね。話してくださってありがとうございます。",
    "그럼 무슨 일 생기면 {n}부터 찾을게.|그럼 무슨 일 생기면 {n} 씨부터 찾을게요.|Then if anything happens, I'll come find you first, {n}.|じゃあ、何かあったら最初に{n}を探すね。|では、何かあったら最初に{n}さんを探しますね。",
  ],
  doubt: [
    "말로는 누구나 그래, {n}. 보기 전까지는 모르겠어.|말로는 누구나 그래요, {n} 씨. 보기 전까지는 모르겠어요.|Anyone can say that, {n}. I won't know until I see it.|口では誰でもそう言えるよ、{n}。見るまでは分からない。|口では誰でもそう言えますよ、{n}さん。見るまでは分かりません。",
    "{n}, 그거 확인해 줄 사람 있어? 없으면 반만 들을게.|{n} 씨, 그거 확인해 줄 분 있어요? 없으면 반만 들을게요.|Can anyone back that up, {n}? If not, I'll believe half of it.|{n}、それ証明できる人いる？いないなら半分だけ聞いとく。|{n}さん、それを証明できる方はいますか？いないなら半分だけ聞いておきます。",
    "지금 그 말을 왜 하는 걸까. 난 그게 더 궁금해, {n}.|지금 그 말을 왜 하시는 걸까요. 저는 그게 더 궁금해요, {n} 씨.|Why tell us that now? That's what I'd like to know, {n}.|なんで今それを言うんだろう。そっちのほうが気になるよ、{n}。|どうして今それを言うんでしょう。そちらのほうが気になります、{n}さん。",
  ],
  // 믿는 사람에게 시킬 때
  revive: [
    "{n}, 아까 네가 한 말 아직 믿어. {v} 좀 살려 줘. 부탁이야.|{n} 씨, 아까 하신 말씀 아직 믿어요. {v} 씨 좀 살려 주세요. 부탁이에요.|{n}, I still believe what you told me. Please, bring {v} back.|{n}、さっきの言葉、まだ信じてる。お願い、{v}を助けて。|{n}さん、さっきの言葉、まだ信じています。お願いです、{v}さんを助けてください。",
    "지금이야, {n}. 네가 할 수 있다고 했잖아. {v} 아직 안 늦었어.|지금이에요, {n} 씨. 할 수 있다고 하셨잖아요. {v} 씨, 아직 안 늦었어요.|Now, {n}. You said you could do it. It's not too late for {v}.|今だよ、{n}。できるって言ったよね。{v}はまだ間に合う。|今です、{n}さん。できるって言いましたよね。{v}さんはまだ間に合います。",
  ],
  lock: [
    "{n}, 네가 할 수 있다며. {m} 좀 잠깐 붙잡아 줘. 불안해서 그래.|{n} 씨, 하실 수 있다면서요. {m} 씨 좀 잠깐 붙잡아 주세요. 불안해서 그래요.|{n}, you said you could. Hold {m} for a little while. I'm uneasy.|{n}、できるって言ってたよね。{m}をちょっと捕まえておいて。不安なの。|{n}さん、できるって言ってましたよね。{m}さんを少し捕まえておいてください。不安なんです。",
    "{m:을/를} 잠깐만 가둬 줘, {n}. 아니면 나중에 내가 사과할게.|{m} 씨를 잠깐만 가둬 주세요, {n} 씨. 아니면 나중에 제가 사과할게요.|Lock {m} up, just for a bit, {n}. If I'm wrong, I'll apologize.|{m}を少しだけ閉じ込めて、{n}。違ったら、あとで私が謝る。|{m}さんを少しだけ閉じ込めてください、{n}さん。違ったら、あとで私が謝ります。",
  ],
  light: [
    "{n}, 불 좀 켜 줘. 이럴 때 부탁할 사람이 너밖에 없어.|{n} 씨, 불 좀 켜 주세요. 이럴 때 부탁할 분이 {n} 씨밖에 없어요.|{n}, get the lights back on. You're the only one I can ask.|{n}、明かりをつけて。こんな時に頼めるの、{n}しかいない。|{n}さん、明かりをつけてください。こんな時に頼めるのは{n}さんしかいません。",
    "어두워. {n}, 네 일이라고 했지? 지금 가 줘.|어두워요. {n} 씨 일이라고 하셨죠? 지금 가 주세요.|It's dark. You said this was your line of work, {n}. Please go.|暗い。{n}の仕事だって言ってたよね？今行って。|暗いです。{n}さんのお仕事だって言ってましたよね？今行ってください。",
  ],
  any: [
    "{n}, 네가 할 수 있는 일이 있다고 했지. 지금이 그때 아니야?|{n} 씨, 하실 수 있는 일이 있다고 하셨죠. 지금이 그때 아니에요?|{n}, you said there's something you can do. Isn't this the time?|{n}、できることがあるって言ってたよね。今がその時じゃない？|{n}さん、できることがあるって言ってましたよね。今がその時じゃないですか？",
    "아껴 두지 마, {n}. 다음은 없을지도 몰라.|아껴 두지 마세요, {n} 씨. 다음은 없을지도 몰라요.|Don't save it, {n}. There might not be a next time.|取っておかないで、{n}。次はないかもしれない。|取っておかないでください、{n}さん。次はないかもしれません。",
  ],
  // 부탁을 받았을 때. 하겠다는 것은 마음이고, 정말 되는지는 아무도 모른다.
  yes: [
    "알았어, {n}. 해 볼게. 장담은 못 해.|알겠어요, {n} 씨. 해 볼게요. 장담은 못 해요.|Okay, {n}. I'll try. No promises.|わかった、{n}。やってみる。約束はできない。|わかりました、{n}さん。やってみます。約束はできません。",
    "{n} 부탁이면 해야지. 조금만 기다려.|{n} 씨 부탁이면 해야죠. 조금만 기다려 주세요.|If you're the one asking, {n}, I have to. Give me a moment.|{n}の頼みなら、やらなきゃね。少し待って。|{n}さんの頼みなら、やらないとですね。少し待ってください。",
  ],
  no: [
    "{n}, 미안. 지금은 못 하겠어. 이유는 묻지 말아 줘.|{n} 씨, 죄송해요. 지금은 못 하겠어요. 이유는 묻지 말아 주세요.|Sorry, {n}. I can't right now. Please don't ask why.|{n}、ごめん。今はできない。理由は聞かないで。|{n}さん、ごめんなさい。今はできません。理由は聞かないでください。",
    "아직은 아니야, {n}. 더 급할 때가 올 것 같아.|아직은 아니에요, {n} 씨. 더 급할 때가 올 것 같아요.|Not yet, {n}. I think a worse moment is coming.|まだだよ、{n}。もっと大変な時が来る気がする。|まだです、{n}さん。もっと大変な時が来る気がします。",
  ],
  hated: [
    "네 부탁은 안 들어, {n}.|{n} 씨 부탁은 안 들어요.|I don't do favors for you, {n}.|{n}の頼みは聞かない。|{n}さんの頼みは聞きません。",
    "다른 사람이 말했으면 했을 거야. {n}, 너라서 안 해.|다른 분이 말씀하셨으면 했을 거예요. {n} 씨라서 안 해요.|I'd have done it for anyone else. Not for you, {n}.|他の人なら、やってた。{n}だからやらない。|他の方なら、やってました。{n}さんだからやりません。",
  ],
  tired: [
    "{n}, 나 심부름하는 사람 아니야. 벌써 몇 번째야.|{n} 씨, 저 심부름하는 사람 아니에요. 벌써 몇 번째예요.|I'm not your errand runner, {n}. How many times is this?|{n}、私は使い走りじゃない。もう何回目？|{n}さん、私は使い走りじゃありません。もう何回目ですか。",
    "시키기만 하네, {n}. 너는 뭐 했는데?|시키기만 하시네요, {n} 씨. {n} 씨는 뭐 하셨는데요?|You only give orders, {n}. What have you done?|命令ばっかりだね、{n}。自分は何をしたの？|命令ばかりですね、{n}さん。ご自分は何をしたんですか？",
  ],
  // 시킨 일이 정말 일어났을 때, 끝내 일어나지 않았을 때
  kept: [
    "정말이었네. {n}, 너를 믿길 잘했어.|정말이었네요. {n} 씨를 믿길 잘했어요.|So it was true. I'm glad I trusted you, {n}.|本当だったんだ。{n}を信じてよかった。|本当だったんですね。{n}さんを信じてよかったです。",
    "{n}, 고마워. 이제 네 말은 두 번 안 물을게.|{n} 씨, 고마워요. 이제 그 말씀은 두 번 안 여쭐게요.|Thank you, {n}. I won't question you twice again.|{n}、ありがとう。もう{n}の言葉は二度聞きしない。|{n}さん、ありがとうございます。もう二度は聞きません。",
  ],
  broken: [
    "{n}. 할 수 있다고 했잖아. 기다렸는데.|{n} 씨. 할 수 있다고 하셨잖아요. 기다렸는데.|{n}. You said you could do it. I waited.|{n}。できるって言ったよね。待ってたのに。|{n}さん。できるって言いましたよね。待ってたのに。",
    "처음부터 거짓말이었던 거야, {n}? 믿은 내가 바보네.|처음부터 거짓말이었던 거예요, {n} 씨? 믿은 제가 바보네요.|Was it a lie from the start, {n}? I'm a fool for believing you.|最初から嘘だったの、{n}？信じた私が馬鹿みたい。|最初から嘘だったんですか、{n}さん？信じた私が馬鹿みたいです。",
  ],
  // 시키지 않았는데 믿던 사람이 해 준 것 같을 때. 정말 그 사람인지는 모른다.
  credit: [
    "{n}, 네가 한 거지? 말 안 해도 알아. 고마워.|{n} 씨가 하신 거죠? 말씀 안 하셔도 알아요. 고마워요.|That was you, wasn't it, {n}? You don't have to say it. Thank you.|{n}がやってくれたんでしょ？言わなくても分かる。ありがとう。|{n}さんがやってくれたんですよね？言わなくても分かります。ありがとうございます。",
  ],
  // 부탁한 곳에 다녀왔을 때, 간다고 하고 안 갔을 때
  done: [
    "{n}, 다녀와 줘서 고마워. 부탁하길 잘했다.|{n} 씨, 다녀와 주셔서 고마워요. 부탁드리길 잘했어요.|Thanks for going, {n}. I'm glad I asked you.|{n}、行ってきてくれてありがとう。頼んでよかった。|{n}さん、行ってきてくださってありがとうございます。頼んでよかったです。",
  ],
  undone: [
    "{n}, {f} 간다고 했잖아. 계속 기다렸어.|{n} 씨, {f} 가신다고 했잖아요. 계속 기다렸어요.|{n}, you said you'd go to {f}. I've been waiting.|{n}、{f}に行くって言ったよね。ずっと待ってた。|{n}さん、{f}に行くって言いましたよね。ずっと待ってました。",
  ],
  // 내 편을 들어 준 사람에게
  sided: [
    "{n}, 내 편 들어 준 거 안 잊을게.|{n} 씨, 제 편 들어 주신 거 안 잊을게요.|I won't forget that you stood up for me, {n}.|{n}、味方してくれたこと、忘れない。|{n}さん、味方してくださったこと、忘れません。",
  ],
  // 곁에 있던 사람이 한 짓이라고 믿을 때
  hurt: [
    "방금 그거, {n} 너지? 내 옆에 너밖에 없었어.|방금 그거, {n} 씨죠? 제 옆에 {n} 씨밖에 없었어요.|That just now was you, wasn't it, {n}? You were the only one near me.|今の、{n}でしょ？そばにいたの、{n}だけだった。|今の、{n}さんですよね？そばにいたのは{n}さんだけでした。",
  ],
  // 갇혔던 사람이 그렇게 만든 사람에게
  locked: [
    "{n}. 네가 나를 가두라고 했지. 그 안에서 네 이름만 생각했어.|{n} 씨. 저를 가두라고 하셨죠. 그 안에서 {n} 씨 이름만 생각했어요.|You told them to lock me up, {n}. In there, your name was all I thought about.|{n}。私を閉じ込めろって言ったよね。中で、{n}の名前だけ考えてた。|{n}さん。私を閉じ込めろって言いましたよね。中で、{n}さんの名前だけ考えてました。",
  ],
  // 사과할 때, 사과를 받아 줄 때
  sorry: [
    "{n}, 아까는 내가 심했어. 미안해.|{n} 씨, 아까는 제가 심했어요. 죄송해요.|I went too far earlier, {n}. I'm sorry.|{n}、さっきは言いすぎた。ごめん。|{n}さん、さっきは言いすぎました。ごめんなさい。",
  ],
  forgive: [
    "…알았어, {n}. 이번 한 번만이야.|…알겠어요, {n} 씨. 이번 한 번만이에요.|...All right, {n}. Just this once.|…わかった、{n}。今回だけだよ。|…わかりました、{n}さん。今回だけですよ。",
    "{n}, 사과해 줘서 고마워. 나도 좀 풀렸어.|{n} 씨, 사과해 주셔서 고마워요. 저도 좀 풀렸어요.|Thanks for apologizing, {n}. I feel a little better, too.|{n}、謝ってくれてありがとう。私も少し落ち着いた。|{n}さん、謝ってくださってありがとうございます。私も少し落ち着きました。",
  ],
});

/* 사람의 말 알아듣기. 세 언어 모두 */
// 할 수 있는 일의 갈래: revive 떠난 사람 살리기 · lock 붙잡아 두기 · light 불 켜기 · any 그 밖의 일
const KINDS = [
  ["revive", /의사|되살릴|살릴 ?수|부활|\bdoctor\b|\bdoc\b|\brevive|医者|生き返|蘇生/i],
  ["lock", /교도소장|가둘 ?수|붙잡을 ?수|\bwarden\b|\bjailer\b|刑務所長|閉じ込め/i],
  ["light", /전력 ?관리자|불 ?켤 ?수|전기 ?기사|\bpower (?:worker|manager)\b|\belectrician\b|電力/i],
  ["any", /사칭|선동가|SNS ?관리자|정치인|버스 ?노조|레이서|인플루언서|봄버|닌자|약초|게임 ?마스터|건축가|차원 ?(?:이동자|유폐자|교환자)|초월자|광대|무술|저격수|감시자|환술사|유저몬|해적|무역|우주인|스트리머|\b(?:impersonator|agitator|politician|racer|influencer|bomber|ninja|herbalist|architect|clown|sniper|watcher|illusionist|pirate|trader|astronaut|streamer)\b|忍者|狙撃|監視者|政治家|海賊|道化|建築家|宇宙|商人|格闘/i],
];
const kindOfWork = (name) => KINDS.find(([, pattern]) => pattern.test(String(name || "")))?.[0] || null;
const ABOUT_ME = /(?:^|[\s,.!])(?:나|난|나는|내가|저|전|저는|제가|제|내|사실)(?:[\s,]|$)|\b(?:i'?m|i am|im|my job|i can)\b|(?:私|俺|僕|自分|うち)(?:は|が|、|の)?/i;
const ONLY_WORK = /^[가-힣A-Za-z ]{2,9}(?:임|이야|야|입니다|이에요|예요|이예요|인데|이요|요)[\s.!~ㅎㅋ]*$/;
const NOT_CLAIM = /[?？]|아니|아닌|아님|않|누구|누가|있어요\?|\bnot\b|n't\b|\bwho\b|じゃない|ではない|違う|誰/i;
// "나 의사야"처럼 제 일을 말한 것인지. 남의 일을 묻거나 말한 것은 아니다.
// asked 는 방금 무슨 일을 하느냐는 물음을 받은 사람이라는 뜻이다. 그때는 "의사"라고만 해도 알아듣는다.
function claimIn(text, asked = false) {
  const value = String(text || "").trim();
  if (value.length > 60 || NOT_CLAIM.test(value)) return null;
  const kind = kindOfWork(value);
  return kind && (asked && value.length <= 16 || ABOUT_ME.test(value) || ONLY_WORK.test(value)) ? kind : null;
}
// "미오, 하루 살려 줘"처럼 할 수 있는 일을 시키는 말인지
const ORDERS = [
  ["light", /불 ?(?:좀 ?)?켜|전기 ?(?:좀 ?)?(?:켜|고쳐|살려|돌려)|정전 ?(?:좀 ?)?(?:풀|고쳐)|\b(?:lights?|power) (?:back )?on\b|turn on the (?:lights?|power)|fix the power|明かり.*(?:つけ|点け)|電気.*(?:つけ|直)|停電.*直/i],
  ["lock", /가둬|가두어|가두자|붙잡아 ?(?:줘|주)|감옥.*(?:보내|넣)|\b(?:jail|lock up|lock \w+ up|imprison)\b|閉じ込め(?:て|ろ)|捕まえ(?:て|ろ)/i],
  ["revive", /살려 ?(?:줘|주|라|내|봐)|되살려|부활시켜|\b(?:revive|bring \w+ back|save)\b|生き返らせ|助けて|蘇生(?:して|させ)/i],
  ["any", /(?:능력|스킬|직업) ?(?:좀 ?)?(?:을|를)? ?(?:써|사용|발동|쓰)|\buse (?:your|ur) (?:ability|skill|power|job)|(?:能力|スキル).*(?:使って|使え|頼む)/i],
];
const orderIn = (text) => ORDERS.find(([, pattern]) => pattern.test(String(text || "")))?.[0] || null;
const isSorry = (text) => /미안|죄송|잘못했|사과할게|\bsorry\b|my bad|\bapologi|ごめん|すみません|すまん|悪かった/i.test(String(text || ""));

module.exports = { TRUST, kindOfWork, claimIn, orderIn, isSorry };
