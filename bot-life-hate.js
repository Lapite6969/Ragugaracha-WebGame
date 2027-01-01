"use strict";

/* 미움의 말. 화는 그 자리에서 터지고 끝나지만, 미움은 한 사람을 향해 쌓이고 저절로 풀리지 않는다.
   사람마다 미워하는 모양이 다르다.
     cold 없는 사람으로 친다 · burn 대놓고 터뜨린다 · smile 웃으면서 찌른다 · count 적어 두고 세어 본다 · cling 좋아했던 만큼 미워한다
   한 줄 = "반말|존댓말|영어|일본어 반말|일본어 존댓말"
   {n} 미워하는 사람 · {m} 다른 이웃 · {v} 떠난 사람

   seed 처음 마음이 돌아설 때 · vow 미워하기로 한 순간 · spite 그 사람이 말할 때 끼어드는 말 · gossip 다른 이웃에게 하는 말
   refuse 화해를 거절할 때 · after 미워하던 사람이 떠난 뒤 · curse 누군지 모르는 범인에게 · judged 잡힌 범인에게
   게임인 줄 모르는 사람들이므로 게임을 가리키는 말은 쓰지 않는다. (bot-life.test.js 가 지킨다) */

const HATE = Object.freeze({
  cold: {
    seed: [
      "{n}, 이제 너한테는 필요한 말만 할게.|{n} 씨께는 이제 필요한 말만 할게요.|From now on, {n}, you only get the words I have to say.|{n}、これからは必要なことしか言わない。|{n}さんには、これから必要なことしか言いません。",
      "방금 그 말, 기억해 둘게.|방금 그 말씀, 기억해 둘게요.|I'll remember what you just said.|今の言葉、覚えておく。|今のお言葉、覚えておきます。",
      "{n}, 거리를 좀 두자.|{n} 씨, 거리를 좀 둬요.|{n}, let's keep some distance.|{n}、少し距離を置こう。|{n}さん、少し距離を置きましょう。",
    ],
    vow: [
      "{n}. 화난 거 아니야. 너를 없는 사람으로 치기로 한 거야.|{n} 씨. 화난 거 아니에요. 없는 분으로 치기로 한 거예요.|I'm not angry, {n}. I've just decided you aren't there.|{n}。怒ってるんじゃない。いない人だと思うことにしただけ。|{n}さん。怒ってるんじゃありません。いない人だと思うことにしただけです。",
      "{n:을/를} 싫어하는 데에, 이제 이유도 필요 없어졌어.|{n} 씨를 싫어하는 데에, 이제 이유도 필요 없어졌어요.|I don't even need a reason to hate you anymore, {n}.|{n}を嫌うのに、もう理由もいらなくなった。|{n}さんを嫌うのに、もう理由もいらなくなりました。",
    ],
    spite: [
      "방금 누가 말했어? 아, {n}. 그럼 됐어.|방금 누가 말씀하셨어요? 아, {n} 씨. 그럼 됐어요.|Did someone speak? Oh, {n}. Never mind, then.|今、誰か話した？あ、{n}か。ならいい。|今、誰か話しました？あ、{n}さん。ならいいです。",
      "{n} 말은 빼고, 처음부터 다시 얘기하자.|{n} 씨 말은 빼고, 처음부터 다시 얘기해요.|Leave out whatever {n} said and start over.|{n}の話は抜きで、最初から話そう。|{n}さんの話は抜きで、最初から話しましょう。",
      "그 목소리, 아직도 들어야 해?|그 목소리, 아직도 들어야 하나요?|Do I still have to hear that voice?|その声、まだ聞かなきゃいけないの？|その声、まだ聞かないといけませんか？",
      "대답 기다리지 마, {n}. 안 할 거니까.|대답 기다리지 마세요, {n} 씨. 안 할 거니까요.|Don't wait for my answer, {n}. There won't be one.|返事は待たないで、{n}。しないから。|返事は待たないでください、{n}さん。しませんから。",
    ],
    gossip: [
      "{m}, {n} 옆자리는 비워 둬. 나는 거기 안 앉아.|{m} 씨, {n} 씨 옆자리는 비워 두세요. 저는 거기 안 앉아요.|Leave the seat next to {n} empty, {m}. I won't sit there.|{m}、{n}の隣の席は空けておいて。私はそこには座らない。|{m}さん、{n}さんの隣の席は空けておいてください。私はそこには座りません。",
      "{m}, 나는 {n} 얘기에는 대답 안 해. 미리 말해 두는 거야.|{m} 씨, 저는 {n} 씨 얘기에는 대답 안 해요. 미리 말씀드리는 거예요.|I don't answer anything about {n}, {m}. I'm telling you now.|{m}、私は{n}の話には答えない。先に言っておく。|{m}さん、私は{n}さんの話には答えません。先に言っておきます。",
    ],
    refuse: [
      "미안하다는 말, 나한테 하지 마. 받을 사람이 없어.|미안하다는 말, 저한테 하지 마세요. 받을 사람이 없어요.|Don't say sorry to me. There's no one here to take it.|ごめんなんて、私に言わないで。受け取る人がいない。|ごめんなさいなんて、私に言わないでください。受け取る人がいません。",
    ],
    after: [
      "{v} 자리가 비었네. …비었는데, 똑같이 차가워.|{v} 씨 자리가 비었네요. …비었는데, 똑같이 차가워요.|{v}'s seat is empty now. ...And it's just as cold as before.|{v}の席、空いたね。…空いたのに、同じくらい冷たい。|{v}さんの席、空きましたね。…空いたのに、同じくらい冷たいです。",
      "없는 사람으로 친다고 했지, 진짜 없어지라고는 안 했어.|없는 분으로 친다고 했지, 진짜 없어지시라고는 안 했어요.|I said I'd act like {v} wasn't there. I never said to really be gone.|いない人だと思うとは言った。本当にいなくなれとは言ってない。|いない人だと思うとは言いました。本当にいなくなれとは言ってません。",
    ],
    curse: [
      "누군지 몰라도 듣고 있지. 나는 소리 안 질러. 끝까지 찾을 뿐이야.|누군지 몰라도 듣고 계시죠. 저는 소리 안 질러요. 끝까지 찾을 뿐이에요.|Whoever you are, I know you can hear me. I won't shout. I'll just keep looking until I find you.|誰だか知らないけど、聞いてるでしょ。私は叫ばない。最後まで探すだけ。|誰だか知りませんが、聞いてますよね。私は叫びません。最後まで探すだけです。",
    ],
    judged: [
      "{v}. 변명은 안 들어. 네 목소리는 여기서 끝이야.|{v} 씨. 변명은 안 들어요. 그 목소리는 여기서 끝이에요.|No excuses, {v}. This is the last we hear of your voice.|{v}。言い訳は聞かない。あなたの声は、ここで終わり。|{v}さん。言い訳は聞きません。あなたの声は、ここで終わりです。",
    ],
  },
  burn: {
    seed: [
      "{n}, 지금 그거 나한테 한 말이지? 그래. 알았어.|{n} 씨, 지금 그거 저한테 하신 말이죠? 네. 알겠어요.|That was meant for me, wasn't it, {n}? Fine. Got it.|{n}、今の、私に言ったんだよね？そう。わかった。|{n}さん、今の、私に言ったんですよね？はい。わかりました。",
      "참는 거 이번이 마지막이야, {n}.|참는 거 이번이 마지막이에요, {n} 씨.|This is the last time I hold it in, {n}.|我慢するのは今回が最後だから、{n}。|我慢するのは今回が最後ですから、{n}さん。",
      "{n} 얼굴 보니까 또 화가 나네.|{n} 씨 얼굴 보니까 또 화가 나네요.|One look at you, {n}, and I'm angry all over again.|{n}の顔見たら、また腹が立ってきた。|{n}さんの顔を見たら、また腹が立ってきました。",
    ],
    vow: [
      "{n}! 너는 절대 용서 안 해! 내일도, 모레도, 십 년 뒤에도!|{n} 씨! 절대 용서 안 해요! 내일도, 모레도, 십 년 뒤에도!|{n}! I will never forgive you! Not tomorrow, not the day after, not in ten years!|{n}！絶対に許さない！明日も、あさっても、十年後も！|{n}さん！絶対に許しません！明日も、あさっても、十年後も！",
      "화내다 지칠 줄 알았지, {n}? 안 지쳐. 너한테는 안 지쳐.|화내다 지칠 줄 아셨죠, {n} 씨? 안 지쳐요. {n} 씨한테는 안 지쳐요.|You thought I'd get tired of being angry, {n}? I won't. Not with you.|怒り疲れると思ったでしょ、{n}？疲れない。あなたには疲れない。|怒り疲れると思いましたか、{n}さん？疲れません。あなたには疲れません。",
    ],
    spite: [
      "입 좀 다물어, {n}! 네가 말하면 다 거짓말로 들려!|입 좀 다무세요, {n} 씨! 그쪽이 말하면 다 거짓말로 들려요!|Shut up, {n}! Everything you say sounds like a lie!|黙って、{n}！あなたが話すと全部うそに聞こえる！|黙ってください、{n}さん！あなたが話すと全部うそに聞こえます！",
      "또 {n}이야? 또?|또 {n} 씨예요? 또요?|{n} again? Again?!|また{n}？また？|また{n}さんですか？またですか？",
      "그 말을 {n} 네가 해? 지금?|그 말을 {n} 씨가 하세요? 지금요?|You're the one saying that, {n}? Right now?|それを{n}が言う？今？|それを{n}さんが言いますか？今？",
      "{n}, 나 아직 안 끝났어. 아까 그거, 아직 안 끝났다고.|{n} 씨, 저 아직 안 끝났어요. 아까 그거, 아직 안 끝났다고요.|I'm not done, {n}. That thing from before? Not done.|{n}、まだ終わってない。さっきのあれ、まだ終わってないから。|{n}さん、まだ終わってません。さっきのあれ、まだ終わってませんから。",
    ],
    gossip: [
      "{m}! {n} 편들면 나 너한테도 화낼 거야!|{m} 씨! {n} 씨 편드시면 저 {m} 씨한테도 화낼 거예요!|{m}! Take {n}'s side and I'll be angry with you, too!|{m}！{n}の味方したら、あなたにも怒るから！|{m}さん！{n}さんの味方をしたら、あなたにも怒りますから！",
      "{m}, 너는 {n} 보면 아무렇지도 않아? 나는 손이 떨려.|{m} 씨는 {n} 씨 보면 아무렇지도 않으세요? 저는 손이 떨려요.|Doesn't seeing {n} bother you at all, {m}? My hands shake.|{m}は{n}を見て何ともないの？私は手が震える。|{m}さんは{n}さんを見て何ともないんですか？私は手が震えます。",
    ],
    refuse: [
      "이제 와서? 됐어! 미안하면 그날로 돌려놔!|이제 와서요? 됐어요! 미안하시면 그날로 돌려놓으세요!|Now you're sorry? Forget it! If you're sorry, put that day back!|今さら？いらない！悪いと思うなら、あの日に戻して！|今さらですか？いりません！悪いと思うなら、あの日に戻してください！",
    ],
    after: [
      "{v}! 아직 내 말 안 끝났는데 어디 가! …어디 가냐고.|{v} 씨! 아직 제 말 안 끝났는데 어디 가세요! …어디 가시냐고요.|{v}! I wasn't done talking, where are you going?! ...Where are you going?|{v}！まだ話終わってないのに、どこ行くの！…どこ行くのよ。|{v}さん！まだ話が終わってないのに、どこへ行くんですか！…どこへ行くんですか。",
      "미워할 사람이 없어졌어. 이 화는 이제 어디다 둬.|미워할 사람이 없어졌어요. 이 화는 이제 어디다 둬요.|The one I hated is gone. So where do I put all this anger?|憎む相手がいなくなった。この怒り、どこに置けばいいの。|憎む相手がいなくなりました。この怒り、どこに置けばいいんですか。",
    ],
    curse: [
      "어디 숨어 있어! 나와! {v:이/가} 너한테 뭘 했는데!|어디 숨어 있어요! 나와요! {v} 씨가 그쪽한테 뭘 했는데요!|Where are you hiding?! Come out! What did {v} ever do to you?!|どこに隠れてるの！出てきなさい！{v}があなたに何をしたの！|どこに隠れてるんですか！出てきてください！{v}さんがあなたに何をしたんですか！",
    ],
    judged: [
      "{v}! 웃었지! 어제 우리랑 같이 웃었잖아! 어떻게 웃어!|{v} 씨! 웃었잖아요! 어제 우리랑 같이 웃었잖아요! 어떻게 웃어요!|{v}! You laughed! You laughed with us yesterday! How could you laugh?!|{v}！笑ってたよね！昨日、一緒に笑ってたよね！どうして笑えたの！|{v}さん！笑ってましたよね！昨日、一緒に笑ってましたよね！どうして笑えたんですか！",
    ],
  },
  smile: {
    seed: [
      "괜찮아, {n}. 진짜 괜찮아. 나 잘 웃잖아.|괜찮아요, {n} 씨. 진짜 괜찮아요. 저 잘 웃잖아요.|It's fine, {n}. Really fine. I'm good at smiling, you know.|大丈夫だよ、{n}。本当に大丈夫。私、笑うの得意でしょ。|大丈夫ですよ、{n}さん。本当に大丈夫です。私、笑うの得意でしょう。",
      "{n:은/는} 참 솔직해서 좋겠다.|{n} 씨는 참 솔직해서 좋으시겠어요.|It must be nice to be so honest, {n}.|{n}は正直でいいね。|{n}さんは正直でいいですね。",
      "아하하. 방금 거, 나 말고 다들 들었을까?|아하하. 방금 거, 저 말고 다들 들으셨을까요?|Ahaha. I wonder if everyone else heard that, too.|あはは。今の、みんなも聞いたかな？|あはは。今の、みなさんも聞きましたかね？",
    ],
    vow: [
      "{n}, 나 너 보면 계속 웃을 거야. 좋아서가 아니라, 안 웃으면 무슨 말을 할지 몰라서.|{n} 씨, 저 {n} 씨 보면 계속 웃을 거예요. 좋아서가 아니라, 안 웃으면 무슨 말을 할지 몰라서요.|I'll keep smiling at you, {n}. Not because I like you. I don't know what I'd say if I stopped.|{n}、あなたを見たらずっと笑うから。好きだからじゃない。笑ってないと、何を言うかわからないから。|{n}さん、あなたを見たらずっと笑いますね。好きだからじゃありません。笑ってないと、何を言うかわからないので。",
      "용서했냐고? 그럼. …내가 거짓말을 얼마나 잘하는데.|용서했냐고요? 그럼요. …제가 거짓말을 얼마나 잘하는데요.|Did I forgive you? Of course. ...You have no idea how good a liar I am.|許したかって？もちろん。…私、うそがとても上手なんだよ。|許したかですか？もちろんです。…私、うそがとても上手なんですよ。",
    ],
    spite: [
      "와, {n} 말 잘한다. 연습했어?|와, {n} 씨 말씀 잘하시네요. 연습하셨어요?|Wow, {n}, what a lovely speech. Did you practice?|わあ、{n}、話すの上手。練習した？|わあ、{n}さん、お話が上手ですね。練習しました？",
      "{n}, 오늘따라 좋아 보이네. 잠은 잘 오나 봐.|{n} 씨, 오늘따라 좋아 보이시네요. 잠은 잘 오시나 봐요.|You look well today, {n}. You must be sleeping soundly.|{n}、今日は元気そう。よく眠れてるんだね。|{n}さん、今日はお元気そうですね。よく眠れてるんですね。",
      "응, 응. {n} 말이 다 맞아. 늘 그랬잖아.|네, 네. {n} 씨 말이 다 맞아요. 늘 그러셨잖아요.|Yes, yes. You're right, {n}. You always are.|うん、うん。{n}の言うとおり。いつもそうだったもんね。|はい、はい。{n}さんの言うとおりです。いつもそうでしたものね。",
      "고마워, {n}. 덕분에 누구를 안 믿을지는 알겠어.|고마워요, {n} 씨. 덕분에 누구를 안 믿을지는 알겠어요.|Thank you, {n}. Now I know exactly who not to trust.|ありがとう、{n}。おかげで誰を信じなければいいかわかった。|ありがとうございます、{n}さん。おかげで誰を信じなければいいかわかりました。",
    ],
    gossip: [
      "{m}, {n}한테 내가 웃었다고 전해 줘. 꼭.|{m} 씨, {n} 씨한테 제가 웃었다고 전해 주세요. 꼭이요.|Tell {n} I was smiling, {m}. Make sure you do.|{m}、{n}に私が笑ってたって伝えて。必ず。|{m}さん、{n}さんに私が笑ってたって伝えてください。必ず。",
      "{m}, 있지. 나 누구 미워해 본 거 처음이야. 생각보다 쉽더라.|{m} 씨, 있잖아요. 저 누구 미워해 본 거 처음이에요. 생각보다 쉽더라고요.|You know, {m}, I've never hated anyone before. It's easier than I thought.|{m}、あのね。誰かを憎むの、はじめてなんだ。思ったより簡単だった。|{m}さん、あのですね。誰かを憎むの、はじめてなんです。思ったより簡単でした。",
    ],
    refuse: [
      "응, 괜찮아. 사과는 받을게. 너는 안 받아.|네, 괜찮아요. 사과는 받을게요. {n} 씨는 안 받아요.|Sure, it's fine. I'll accept the apology. Just not you.|うん、大丈夫。謝罪は受け取る。あなたは受け取らない。|はい、大丈夫です。謝罪は受け取ります。あなたは受け取りません。",
    ],
    after: [
      "다들 우는데 나만 웃고 있네. …{v}, 이거 진짜 웃는 거 아니야. 진짜 아니야.|다들 우시는데 저만 웃고 있네요. …{v} 씨, 이거 진짜 웃는 거 아니에요. 진짜 아니에요.|Everyone's crying and I'm the only one smiling. ...This isn't a real smile, {v}. It really isn't.|みんな泣いてるのに、私だけ笑ってる。…{v}、これ、本当に笑ってるんじゃない。本当に違う。|みなさん泣いてるのに、私だけ笑ってます。…{v}さん、これ、本当に笑ってるんじゃありません。本当に違うんです。",
      "잘됐다고 생각했어. 방금. 아주 잠깐. …그게 제일 무서워.|잘됐다고 생각했어요. 방금. 아주 잠깐. …그게 제일 무서워요.|For a second, just now, I thought, “good.” ...That's what scares me most.|よかったって思った。今。ほんの一瞬。…それが一番怖い。|よかったって思いました。今。ほんの一瞬。…それが一番怖いです。",
    ],
    curse: [
      "누구야? 괜찮으니까 나와 봐. 화 안 낼게. …아마도.|누구세요? 괜찮으니까 나와 보세요. 화 안 낼게요. …아마도요.|Who is it? It's all right, come on out. I won't be angry. ...Probably.|誰？大丈夫だから出てきて。怒らないから。…たぶん。|誰ですか？大丈夫ですから出てきてください。怒りませんから。…たぶん。",
    ],
    judged: [
      "{v}였구나. 매일 웃어 줬는데. 그 웃음, 전부 돌려받고 싶어.|{v} 씨였군요. 매일 웃어 드렸는데. 그 웃음, 전부 돌려받고 싶어요.|So it was {v}. I smiled at you every day. I want every one of those smiles back.|{v}だったんだ。毎日笑ってあげたのに。あの笑顔、全部返してほしい。|{v}さんだったんですね。毎日笑ってあげたのに。あの笑顔、全部返してほしいです。",
    ],
  },
  count: {
    seed: [
      "하나. {n:이/가} 나한테 잘못한 거, 지금부터 셀게.|하나. {n} 씨가 저한테 잘못하신 거, 지금부터 셀게요.|One. I'm counting what you've done to me, {n}, starting now.|一つ。{n}が私にしたこと、今から数える。|一つ。{n}さんが私にしたこと、今から数えます。",
      "적어 뒀어, {n}. 몇 시였는지까지.|적어 뒀어요, {n} 씨. 몇 시였는지까지요.|I wrote it down, {n}. Even what time it was.|書いておいたよ、{n}。何時だったかまで。|書いておきました、{n}さん。何時だったかまで。",
      "{n}, 너는 잊겠지. 나는 못 잊어.|{n} 씨는 잊으시겠죠. 저는 못 잊어요.|You'll forget this, {n}. I won't.|{n}は忘れるだろうね。私は忘れられない。|{n}さんは忘れるでしょうね。私は忘れられません。",
    ],
    vow: [
      "{n}, 이제 다 못 적겠어. 종이보다 네가 한 짓이 더 많아.|{n} 씨, 이제 다 못 적겠어요. 종이보다 하신 일이 더 많아요.|I can't write it all down anymore, {n}. There's more of it than there is paper.|{n}、もう書ききれない。紙より、あなたがしたことの方が多い。|{n}さん、もう書ききれません。紙より、あなたがしたことの方が多いです。",
      "눈 감으면 네 얼굴이 먼저 떠올라, {n}. 보고 싶은 사람들은 안 떠오르는데.|눈 감으면 {n} 씨 얼굴이 먼저 떠올라요. 보고 싶은 사람들은 안 떠오르는데요.|When I close my eyes, {n}, yours is the first face I see. Not the people I miss. Yours.|目を閉じると、{n}の顔が先に浮かぶ。会いたい人たちは浮かばないのに。|目を閉じると、{n}さんの顔が先に浮かびます。会いたい人たちは浮かばないのに。",
    ],
    spite: [
      "{n}, 그 말 전에도 했어. 그때도 거짓말이었고.|{n} 씨, 그 말씀 전에도 하셨어요. 그때도 거짓말이었고요.|You've said that before, {n}. It was a lie then, too.|{n}、それ前にも言った。その時もうそだった。|{n}さん、それ前にも言いました。その時もうそでした。",
      "또 하나 늘었네.|또 하나 늘었네요.|That's one more.|また一つ増えた。|また一つ増えました。",
      "계속 말해, {n}. 다 적고 있으니까.|계속 말씀하세요, {n} 씨. 다 적고 있으니까요.|Keep talking, {n}. I'm writing it all down.|続けて、{n}。全部書いてるから。|続けてください、{n}さん。全部書いてますから。",
      "{n}, 아까랑 지금이랑 숨 쉬는 게 달라.|{n} 씨, 아까랑 지금이랑 숨 쉬는 게 달라요.|You're breathing differently than before, {n}.|{n}、さっきと今で、息の仕方が違う。|{n}さん、さっきと今で、息の仕方が違います。",
    ],
    gossip: [
      "{m}, {n:이/가} 한 말 중에 안 맞는 것만 모아 뒀어. 볼래?|{m} 씨, {n} 씨가 한 말 중에 안 맞는 것만 모아 뒀어요. 보실래요?|I've collected everything {n} said that doesn't add up, {m}. Want to see?|{m}、{n}の話で合わないところだけ集めてある。見る？|{m}さん、{n}さんの話で合わないところだけ集めてあります。見ますか？",
      "{m}, 나 요즘 {n} 발소리만 들어도 몇 걸음째인지 알아.|{m} 씨, 저 요즘 {n} 씨 발소리만 들어도 몇 걸음째인지 알아요.|Lately I can tell which step {n} is on just from the sound, {m}.|{m}、最近、{n}の足音だけで何歩目かわかる。|{m}さん、最近、{n}さんの足音だけで何歩目かわかるんです。",
    ],
    refuse: [
      "사과 한 번에 하나씩 지울게, {n}. 아직 많이 남았어.|사과 한 번에 하나씩 지울게요, {n} 씨. 아직 많이 남았어요.|I'll cross off one for each apology, {n}. There are plenty left.|謝るたびに一つずつ消すよ、{n}。まだたくさん残ってる。|謝るたびに一つずつ消しますね、{n}さん。まだたくさん残ってます。",
    ],
    after: [
      "{v} 이름 옆에 적은 것들, 이제 누구한테 읽어 줘.|{v} 씨 이름 옆에 적은 것들, 이제 누구한테 읽어 줘요.|Everything I wrote next to {v}'s name. Who do I read it to now?|{v}の名前の横に書いたこと、もう誰に読んであげればいいの。|{v}さんの名前の横に書いたこと、もう誰に読んであげればいいんですか。",
      "세던 게 멈췄어. 미운 걸 세던 거였는데. 왜 이렇게 허전해.|세던 게 멈췄어요. 미운 걸 세던 거였는데. 왜 이렇게 허전하죠.|The counting stopped. I was only counting reasons to hate. So why does it feel so empty?|数えるのが止まった。憎いことを数えてたのに。どうしてこんなに寂しいの。|数えるのが止まりました。憎いことを数えてたのに。どうしてこんなに寂しいんでしょう。",
    ],
    curse: [
      "네가 누군지 몰라도, 발소리는 기억해. {v} 것까지 세고 있을게.|그쪽이 누군지 몰라도, 발소리는 기억해요. {v} 씨 것까지 세고 있을게요.|I don't know who you are, but I remember your footsteps. I'm counting for {v}, too.|あなたが誰かは知らない。でも足音は覚えてる。{v}の分まで数えてるから。|あなたが誰かは知りません。でも足音は覚えてます。{v}さんの分まで数えてますから。",
    ],
    judged: [
      "{v}. 떠난 사람 이름, 내가 다 불러 줄게. 너도 들어.|{v} 씨. 떠난 분들 이름, 제가 다 불러 드릴게요. 들으세요.|{v}. I'm going to say the name of everyone who's gone. And you're going to listen.|{v}。いなくなった人の名前、全部呼ぶから。あなたも聞いて。|{v}さん。いなくなった人の名前、全部呼びます。あなたも聞いてください。",
    ],
  },
  cling: {
    seed: [
      "{n}, 다른 사람이면 괜찮았어. 너라서 안 괜찮은 거야.|{n} 씨, 다른 사람이면 괜찮았어요. {n} 씨라서 안 괜찮은 거예요.|I'd have been fine if it were anyone else, {n}. It's because it was you.|{n}、ほかの人なら平気だった。あなただから平気じゃないの。|{n}さん、ほかの人なら平気でした。あなただから平気じゃないんです。",
      "…나는 네 편이었는데.|…저는 {n} 씨 편이었는데요.|...I was on your side.|…私は、あなたの味方だったのに。|…私は、あなたの味方だったのに。",
      "{n}, 방금 그 말, 진심 아니라고 해 줘.|{n} 씨, 방금 그 말, 진심 아니라고 해 주세요.|Tell me you didn't mean that, {n}.|{n}、今の、本気じゃないって言って。|{n}さん、今の、本気じゃないって言ってください。",
    ],
    vow: [
      "{n:을/를} 좋아했던 만큼 미워할 거야. 그러니까 아주 오래 걸릴 거야.|{n} 씨를 좋아했던 만큼 미워할 거예요. 그러니까 아주 오래 걸릴 거예요.|I'm going to hate you as much as I liked you, {n}. So it's going to take a very long time.|{n}を好きだった分だけ憎む。だから、とても長くかかる。|{n}さんを好きだった分だけ憎みます。だから、とても長くかかります。",
      "떠나지도 말고 가까이 오지도 마, {n}. 거기 서서, 내가 미워하는 거 다 봐.|떠나지도 말고 가까이 오지도 마세요, {n} 씨. 거기 서서, 제가 미워하는 거 다 보세요.|Don't leave, and don't come closer, {n}. Stand right there and watch me hate you.|行かないで、近づきもしないで、{n}。そこに立って、私が憎むのを全部見てて。|行かないで、近づきもしないでください、{n}さん。そこに立って、私が憎むのを全部見ててください。",
    ],
    spite: [
      "나한테는 그렇게 다정하게 말한 적 없잖아, {n}.|저한테는 그렇게 다정하게 말씀하신 적 없잖아요, {n} 씨.|You never talked to me that kindly, {n}.|私にはそんなに優しく話したことないよね、{n}。|私にはそんなに優しく話したことないですよね、{n}さん。",
      "{n} 목소리 듣기 싫어. …그런데 안 들리면 더 싫어.|{n} 씨 목소리 듣기 싫어요. …그런데 안 들리면 더 싫어요.|I hate hearing your voice, {n}. ...I'd hate it more if I couldn't.|{n}の声、聞きたくない。…でも聞こえないのはもっと嫌。|{n}さんの声、聞きたくないです。…でも聞こえないのはもっと嫌です。",
      "또 그렇게 아무렇지도 않게 말하네.|또 그렇게 아무렇지도 않게 말씀하시네요.|There you go again, talking like nothing happened.|また何でもないみたいに話すんだね。|また何でもないみたいに話すんですね。",
      "{n}, 나는 안 보여? 나 여기 있는데.|{n} 씨, 저는 안 보이세요? 저 여기 있는데요.|Can't you see me, {n}? I'm right here.|{n}、私は見えないの？ここにいるのに。|{n}さん、私は見えないんですか？ここにいるのに。",
    ],
    gossip: [
      "{m:은/는} {n} 좋아하지 마. 좋아하면 나처럼 돼.|{m} 씨는 {n} 씨 좋아하지 마세요. 좋아하면 저처럼 돼요.|Don't get fond of {n}, {m}. You'll end up like me.|{m}は{n}を好きにならないで。好きになると私みたいになる。|{m}さんは{n}さんを好きにならないでください。好きになると私みたいになります。",
      "{m}, {n:이/가} 내 얘기 안 해? …한 번도?|{m} 씨, {n} 씨가 제 얘기 안 해요? …한 번도요?|{m}, doesn't {n} ever talk about me? ...Not even once?|{m}、{n}は私の話、しない？…一度も？|{m}さん、{n}さんは私の話、しませんか？…一度も？",
    ],
    refuse: [
      "그 말 기다렸어. 얼마나 기다렸는데. …그래서 못 받겠어.|그 말 기다렸어요. 얼마나 기다렸는데요. …그래서 못 받겠어요.|I waited for those words. You don't know how long. ...That's why I can't take them.|その言葉、待ってた。どれだけ待ったと思う。…だから、受け取れない。|その言葉、待ってました。どれだけ待ったと思いますか。…だから、受け取れません。",
    ],
    after: [
      "미워하지 말걸. {v:이/가} 듣는 마지막 말이 그거일 줄 알았으면.|미워하지 말걸. {v} 씨가 듣는 마지막 말이 그거일 줄 알았으면.|I shouldn't have hated {v}. Not if I'd known those would be the last words.|憎まなければよかった。{v}が聞く最後の言葉が、あれになるなら。|憎まなければよかったです。{v}さんが聞く最後の言葉が、あれになるなら。",
      "가까이 오지 말랬지, 가라고 안 했잖아, {v}.|가까이 오지 말라고 했지, 가라고는 안 했잖아요, {v} 씨.|I said don't come closer, {v}. I never said go.|近づかないでとは言った。行ってとは言ってないよ、{v}。|近づかないでとは言いました。行ってとは言ってませんよ、{v}さん。",
    ],
    curse: [
      "{v:을/를} 왜 데려갔어. 나한테 몇 명 없는데. 몇 명 없는데.|{v} 씨를 왜 데려갔어요. 저한테 몇 명 없는데. 몇 명 없는데요.|Why did you take {v}? I don't have many people. I don't have many.|どうして{v}を連れていったの。私には何人もいないのに。何人もいないのに。|どうして{v}さんを連れていったんですか。私には何人もいないのに。何人もいないのに。",
    ],
    judged: [
      "{v}. 너를 믿은 나까지 미워졌어. 그게 제일 용서가 안 돼.|{v} 씨. {v} 씨를 믿은 저까지 미워졌어요. 그게 제일 용서가 안 돼요.|{v}. You made me hate myself for trusting you. That's what I can't forgive.|{v}。あなたを信じた自分まで嫌いになった。それが一番許せない。|{v}さん。あなたを信じた自分まで嫌いになりました。それが一番許せません。",
    ],
  },
});

// 마음의 모양(bot-mind.js 의 PATTERNS)에 따라 미워하는 모양이 정해진다. 핑크핑크의 사람들은 끝까지 웃는다.
const SHAPES = Object.freeze({
  cold: ["checking", "perfection", "steady", "numb", "wordless", "patient", "mute", "burnout", "dreaming"],
  burn: ["adhd", "hypomania", "grandiose", "brave", "rescuer", "attention", "leaping"],
  smile: ["masked", "dry", "caring", "sunny"],
  count: ["vivid", "gaps", "regret", "sleepless", "scruples", "trauma"],
  cling: ["rejection", "separation", "abandoned", "worry", "panic", "shy", "overtry", "depression"],
});

// 미워하기로 한 순간에 하는 그 사람만의 말. 한 줄 = "한국어|영어|일본어". 없으면 위의 vow 를 쓴다.
const VOW = Object.freeze({
  "classic-mio": "{n} 씨 이름은 수첩에서 안 지울 거예요. 잊지 않으려고요. 미운 것까지 전부요.|I'm not crossing your name out of my notebook, {n}. I don't want to forget. Not even the hating.|{n}さんの名前は手帳から消しません。忘れないためです。憎いことまで、全部。",
  "classic-yuzu": "저, {n} 씨한테는 이제 죄송하다고 안 합니다. 처음입니다. 안 죄송한 사람이 생긴 거.|I won't say sorry to you anymore, {n}. This is a first. There's finally someone I'm not sorry to.|私、{n}さんにはもう謝りません。はじめてです。申し訳ないと思わない人ができたのは。",
  "classic-shiro": "{n}. 너한테 갈 택배 있어도 안 가. 세상에서 거기만 돌아서 갈 거야.|Even if I had a parcel for you, {n}, I wouldn't bring it. I'll ride around that one place for the rest of my life.|{n}。あんた宛ての荷物があっても行かない。世界でそこだけ、よけて走る。",
  "classic-haru": "{n} 씨. 어서 오세요, 는 이제 안 할게요. 안녕히 가세요, 만 남겨 둘게요.|I won't say “welcome” to you anymore, {n}. I'm keeping only “goodbye.”|{n}さん。いらっしゃいませ、はもう言いません。ありがとうございました、だけ残しておきます。",
  "classic-aoi": "{n} 씨 이름, 처음으로 잊고 싶어졌어요. 저 이름은 절대 안 잊는 사람인데요.|For the first time, there's a name I want to forget, {n}. And I never forget a name.|{n}さんの名前、はじめて忘れたいと思いました。私、名前は絶対に忘れないのに。",
  "classic-chika": "{n}, 너한테는 식은 빵도 안 줘. 나 그런 말 처음 해 봐. 진짜 처음이야.|You don't even get cold bread from me, {n}. I've never said that to anyone. Not once.|{n}、あんたには冷めたパンもあげない。こんなこと言うの、はじめて。本当にはじめて。",
  "classic-kotone": "{n} 나온 사진, 안 지울 거야. 대신 평생 초점은 안 맞춰 줘.|I won't delete the photos with you in them, {n}. But you'll never be in focus again.|{n}が写ってる写真は消さない。その代わり、もう一生ピントは合わせない。",
  "classic-jinwoo": "{n} 씨. 저는 거짓말로 먹고사는데, 이건 진짜예요. 당신이 싫습니다.|Lying is what I do, {n}, but this is true. I can't stand you.|{n}さん。私はうそが得意ですが、これは本当です。あなたが嫌いです。",
  "horror-sayo": "{n} 씨 찻잔은 이제 안 꺼낼게요. 여덟 개 중에, 처음으로 제가 뺐어요.|I won't set out your cup anymore, {n}. Out of eight, this is the first one I took away myself.|{n}さんのカップは、もう出しません。八つの中で、はじめて私が外しました。",
  "horror-towa": "가방 다 쌌어, {n}. 그런데 안 가. 네가 먼저 지칠 때까지, 여기서 노려볼 거야.|My bags are packed, {n}. But I'm not leaving. I'll stay and glare until you're the one who gets tired.|荷造りは済んだわ、{n}。でも行かない。あなたが先に疲れるまで、ここでにらんでる。",
  "horror-shizu": "{n:은/는} 안 셀래. 사람 셀 때, 너는 빼고 셀래.|I don't want to count you, {n}. When I count people, I'll leave you out.|{n}は数えない。人を数えるとき、{n}は抜いて数える。",
  "horror-ren": "{n}. 나는 늘 대답이 늦었는데, 이건 안 늦었어. 너는 용서 안 해.|I'm always late with my answers, {n}. Not this one. I don't forgive you.|{n}。俺はいつも返事が遅いけど、これは遅れない。お前は許さない。",
  "horror-kaya": "{n}. 나는 사람을 두고 온 적이 없어. 그런데 네 줄은, 지금 놓고 싶다.|I've never left anyone behind, {n}. But right now I want to let go of your rope.|{n}。人を置いてきたことは一度もない。でもあんたのロープは、今、離したい。",
  "horror-tsumugi": "{n} 씨 목도리, 풀었어요. 한 코씩 전부요. 그 실로는 아무것도 못 뜨겠더라고요.|I unraveled your scarf, {n}. Every stitch. I couldn't make anything else out of that yarn.|{n}さんのマフラー、ほどきました。一目ずつ、全部。その毛糸では、もう何も編めませんでした。",
  "horror-chiyo": "{n}, 진단 나왔어. 병명은 ‘너’. 약은 거리 두기. 평생 먹어야 한대.|The diagnosis is in, {n}. It's you. The cure is distance. I'm told it's for life.|{n}、診断が出た。病名は「あなた」。薬は距離を置くこと。一生飲むんだって。",
  "pink-momo": "{n}, 나 이제 네 답장 안 기다린다냥! 안 기다리는 거, 이렇게 웃으면서 하는 거다냥!|{n}, I'm not waiting for your reply anymore, meow! And I'm doing it with a big smile, meow!|{n}、もうあなたの返事は待たないにゃ！待たないって、こうやって笑いながらするんだにゃ！",
  "pink-sora": "{n}한테는 꼬리 안 흔든다멍! 기억 잘 못하는 내가, 이건 기억한다멍!|I won't wag my tail for you, {n}, woof! I forget everything, but I'll remember this, woof!|{n}にはしっぽ振らないわん！忘れっぽい俺が、これだけは覚えてるわん！",
  "pink-kurumi": "{n}. 오늘 날짜로 봉지 하나 만들었어. 미운 거 넣는 봉지. 너밖에 안 들어가.|{n}, I made a new bag with today's date. It's for things I hate. Only you are going in it.|{n}。今日の日付で袋を一つ作った。嫌いなものを入れる袋。あなたしか入らない。",
  "pink-yume": "{n}, 나 너한테 웃어 줄 때마다 별사탕 하나씩 버렸어. 이제 병이 비었어!|Every time I smiled at you, {n}, I threw away a candy star. And now the jar's empty!|{n}、あなたに笑ってあげるたびに、こんぺいとうを一つずつ捨ててた。もう瓶が空っぽ！",
  "cyber-rei": "{n}. 내일 내가 다 잊어도, 팔에 네 이름은 남아 있을 거야. 믿지 말 것, 이라고.|Even if I forget everything by tomorrow, {n}, your name will still be on my arm. “Do not trust.”|{n}。明日、私が全部忘れても、腕にあなたの名前は残る。「信じるな」って。",
  "cyber-rin": "{n}! 너 태울 자리 없어! 뒷자리, 트렁크, 지붕까지 다 찼어!|There's no seat for you, {n}! The back's full, the trunk's full, even the roof is full!|{n}！あんたを乗せる席はない！後ろも、トランクも、屋根まで満席！",
  "cyber-mei": "{n}. 아프면 나한테 와도 돼. 치료는 해 줄게. 그런데 아프냐고는 안 물을 거야.|If you're hurt, {n}, you can still come to me. I'll treat you. But I won't ask if it hurts.|{n}。けがしたら来ていい。手当てはする。でも、痛いかとは聞かない。",
  "cyber-jin": "{n}. 네 이름은 안 외울 거야. 나한테는 그게 제일 나쁜 말이야.|I'm not going to memorize your name, {n}. From me, that's the worst thing I can say.|{n}。お前の名前は覚えない。俺にとって、それが一番ひどい言葉だ。",
  "dungeon-kai": "{n} 씨. 저, 꼴찌라도 사람은 다 챙겼거든요. {n} 씨는… 안 챙길래요.|I may be in last place, {n}, but I've always looked after everyone. You... I don't want to.|{n}さん。僕、びりでも人のことは全員見てきました。{n}さんは…もう、見ません。",
  "dungeon-suzu": "{n}, 너한테 빚진 거 다 갚았어. 이제 남은 건 네가 나한테 진 빚뿐이야. 외상은 없어.|I've paid back everything I owed you, {n}. All that's left is what you owe me. And I don't do credit.|{n}、借りは全部返した。残ってるのは、あんたが私に作った借りだけ。つけは、きかない。",
  "dungeon-nemu": "{n}. 나는 아무것도 못 잊어. 그러니까 너를 미워하는 것도, 백 년은 갈 거야. …하암.|I can't forget anything, {n}. So hating you will last a hundred years, too. ...Yawn.|{n}。私は何も忘れられない。だからあなたを憎むのも、百年は続く。…ふわぁ。",
  "dungeon-saya": "{n}, 너한테 지을 표정은 연습 안 했어. 이게 내 진짜 얼굴인가 봐.|I never practiced a face for you, {n}. So I guess this one is real.|{n}、あなたに向ける表情は練習してない。これが、私の本当の顔みたい。",
  "pirate-nagi": "{n}! 내 모험담에서 너는 빼겠다! 적으로도 안 나온다! 그게 내가 줄 수 있는 제일 큰 벌이야!|{n}! I'm cutting you out of my tales! You won't even be the villain! That's the worst punishment I've got!|{n}！俺の冒険話からお前は外す！敵としても出さない！それが俺にできる一番重い罰だ！",
  "pirate-shiori": "{n} 씨께 쓴 편지, 오늘은 ‘미안합니다’로 시작하지 않았어요. ‘다시는’으로 시작했어요.|Today's letter to you didn't start with “I'm sorry,” {n}. It started with “Never again.”|{n}さんへの手紙、今日は「ごめんなさい」で始まりませんでした。「二度と」で始まりました。",
  "pirate-hanabi": "{n}, 너 줄 불꽃 하나 만들었어. 소리도 안 나고 빛도 안 나. 그냥 까매. 내 마음이야.|I made a firework just for you, {n}. No sound, no light. Just black. That's how I feel.|{n}、あんたのために花火を一つ作った。音もしない、光りもしない。ただ真っ黒。それが私の気持ち。",
  "space-toki": "{n}. 아침을 몇 번 다시 해도, 너는 안 깨울 거야.|No matter how many times I get to redo this morning, {n}, I won't wake you up.|{n}。朝を何度やり直しても、お前は起こさない。",
  "space-nana": "{n}, 나 너 앞에서는 조용히 있을 거야. 내가 조용하다는 게 무슨 뜻인지, 다들 알아.|I'm going to be quiet around you, {n}. Everyone here knows what it means when I'm quiet.|{n}、あなたの前では黙ってる。私が黙るのがどういう意味か、みんな知ってる。",
  "space-yuri": "{n}. 네 심장 소리, 이제 안 들을 거야. 뛰든 말든, 나는 몰라.|I'm done listening to your heart, {n}. Whether it beats or not, I won't know.|{n}。あなたの心臓の音、もう聞かない。動いていても、私は知らない。",
  "space-kyo": "{n}. 너한테는 문을 안 열어. 규칙이라서가 아니라, 내가 싫어서.|I won't open the door for you, {n}. Not because of the rules. Because I don't want to.|{n}。お前にはドアを開けない。規則だからじゃない。俺が嫌だから。",
  "dev-shin": "{n} 씨. 저 모르는 거 많은데요, 이건 알아요. 저, {n} 씨 싫어해요. 확실히 알아요.|There's a lot I don't know, {n}. But I know this. I don't like you. I'm sure of it.|{n}さん。知らないことだらけですけど、これは分かります。僕、{n}さんが嫌いです。はっきり分かります。",
  "dev-aya": "{n} 씨께. 이 말은 한 번도 고치지 않았습니다. 싫습니다.|To {n}. I did not revise this even once. I dislike you.|{n}さんへ。この言葉は一度も直していません。嫌いです。",
  "dev-nene": "{n} 님은 차단이에요! 네네 첫 번째 차단! …박수. 박수 안 치세요?|You're blocked, {n}! Nene's very first block! ...Applause. Why is no one clapping?|{n}さんはブロックです！ネネの初ブロック！…拍手。拍手、しないんですか？",
  "dev-sae": "{n}. 처음부터 너 안 믿었다고 말하고 싶은데. 믿었어. 그래서 이러는 거야.|I'd like to say I never trusted you, {n}. But I did. That's why I'm like this.|{n}。最初から信じてなかったって言いたい。信じてた。だからこうなってるの。",
});

const SHAPE_OF = Object.freeze(Object.fromEntries(Object.entries(SHAPES).flatMap(([shape, patterns]) => patterns.map((pattern) => [pattern, shape]))));
module.exports = { HATE, SHAPES, SHAPE_OF, VOW };
