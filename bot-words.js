"use strict";

// 봇 채팅의 영어와 일본어. bot-brain.js의 LINES, EXACT_LINES와 순서와 개수가 같다.
// 한국어 문장을 하나 고르면 같은 자리의 문장이 함께 만들어져, 보는 사람마다 자기 언어로 보인다.
// 한국어 문장을 더하거나 빼면 여기도 같은 자리를 고쳐야 한다(bot-engine.test.js가 확인한다).
const LINES = Object.freeze({
  en: {
    greet: {
      c: ["hey", "heyy", "hi", "oh it started", "let's go", "gl all", "here we go"],
      p: ["Hello", "Hello everyone", "Good luck, all", "Nice to meet you", "Hi there", "And we're off"],
    },
    greetBack: { c: ["hey", "hey {n}", "oh hi", "hi hi"], p: ["Hello", "Hello {n}", "Nice to meet you", "Hi, hello"] },
    death: {
      c: ["omg", "omg {v} died", "wait {v} is dead", "already??", "rip {v}", "wow that was fast", "{v} is gone", "aw {v}…"],
      p: ["Oh no", "{v} is gone", "Wait, already?", "Poor {v}", "Yikes", "{v}…", "That scared me"],
    },
    deathAsk: {
      c: ["who was next to {v}?", "where was {v} last", "let's see if a post comes up", "who was near them, speak up"],
      p: ["Who was near {v}?", "Where was {v} last seen?", "I'll watch for a new post", "Did anyone see it?"],
    },
    tip: {
      c: ["new post, {p}", "someone saw it in {p}", "who was in {p}?", "it's {p}", "you see that {p} post?", "who's around {p}"],
      p: ["There's a new post about {p}", "Someone saw it in {p}", "Who was in {p}?", "It says {p}", "Did you see the {p} post just now?"],
    },
    tipBlood: {
      c: ["someone bloody in {p}", "they spotted blood in {p}", "blood post, {p}", "still not washed off huh, {p}"],
      p: ["Someone with blood was seen in {p}", "There's a blood post around {p}", "They haven't washed yet, it says {p}"],
    },
    suspectNear: {
      c: ["{n} was over in {q} then", "logs say {n} was closest", "isn't it {n}? was in {q}", "i think it's {n}", "check where {n} was", "{n} is kinda sus"],
      p: ["{n} was around {q} then", "By the logs, {n} was closest", "{n} bothers me a bit", "Take a look at {n}'s log", "{n} was in {q}"],
    },
    suspectPin: {
      c: ["{n} was in {q} when the mafia showed up in {p}", "{n} was closest when the red pin popped up", "that mafia just now, isn't it {n}?", "{n} you were in {q} right? close to the red pin"],
      p: ["{n} was around {q} when the Mafia showed up in {p}", "{n} was closest when the red pin appeared", "I think the Mafia who came close was {n}", "{n}, you were in {q}, right? That's close to the red pin"],
    },
    suspectKnown: {
      c: ["{n} died from the tic-tac-toe timer, that's the mafia", "{n} is mafia, game master here", "i was playing {n} at tic-tac-toe, mafia"],
      p: ["{n}, who ran out of time at tic-tac-toe, is the Mafia", "{n} is the Mafia. I'm the Game Master", "The Mafia I played tic-tac-toe with was {n}"],
    },
    bombNear: {
      c: ["bomb in {p}", "bomb at {p}, run", "bomb in my tile omg"],
      p: ["There's a bomb in {p}", "Bomb in {p}, get away", "There's a bomb in my tile"],
    },
    suspectJump: {
      c: ["{n}'s log is weird, no bus goes that far", "how did {n} get from {a} to {b}?", "didn't {n} just teleport?", "that far by bus? what's up {n}"],
      p: ["{n} moved strangely far", "{n}, how did you get from {a} to {b}?", "A bus can't cover that distance, {n}", "That looks like a teleport, {n}"],
    },
    suspectSeen: {
      c: ["i saw {n} in {p} back then", "{n} was there, i saw it", "{n} was in {p} tho"],
      p: ["I saw {n} in {p} back then", "{n} was there. I saw it", "{n} was in {p}, though"],
    },
    suspectAgain: {
      c: ["{n} is close every single time", "{n} is nearby again", "{n} was close both times"],
      p: ["{n} is nearby every time something happens", "{n} was close this time too", "{n} was near both times"],
    },
    unsure: {
      c: ["no idea yet", "dunno", "can't tell", "need one more post", "hmm hard to say", "nobody really, for now"],
      p: ["I'm not sure yet", "Hard to say", "Let me see one more post", "Hmm, it's unclear", "Nobody comes to mind yet"],
    },
    persuaded: { c: ["ok if we vote {n} im in", "yeah makes sense, vote {n}", "fair, voting {n}"], p: ["That makes sense. I'll vote {n} too", "You're right. Let's vote {n}", "I'll vote for {n} as well"] },
    needProof: { c: ["{n}? where were they when it happened", "not sure yet, what's in {n}'s record?", "was {n} close when it happened?"], p: ["Where was {n} when it happened?", "I'm not sure yet. What does {n}'s record show?", "Was {n} near the scene?"] },
    cleared: { c: ["not {n}, record says {q}", "{n} was in {q}, too far"], p: ["It's not {n}. The record shows {q}", "{n} was in {q} then. That's too far away"] },
    trueFact: { c: ["record checks out, {n} was close", "{n} really was near, one more thing?"], p: ["The record checks out. {n} was close by", "{n}'s record matches. Tell me a bit more"] },
    wrongFact: { c: ["record says otherwise, {n} was in {q}", "nope, {n} was in {q} then"], p: ["That doesn't match the record. {n} was in {q} then", "The record says something else. {n} was in {q}"] },
    lostTrust: { c: ["you were wrong last time, show the record", "again? proof on {n} first"], p: ["Last time was a citizen. Show me the record this time", "I'd like proof about {n} first"] },
    agree: { c: ["fr", "i had my eye on {n} too", "yeah {n} is sus", "{n} looks right", "oh same"], p: ["Me too", "I was watching {n} too", "Right, {n} seems off", "Agreed"] },
    disagree: { c: ["i don't think it's {n}", "nah not {n} imo", "{n}? was in {q} then", "that'd be unfair to {n}"], p: ["I don't think it's {n}", "{n} was in {q} then", "Hmm, I don't believe it's {n}"] },
    alibi: { c: ["{n} was near me then", "{n} was with me", "not {n}, i saw them"], p: ["{n} was near me at that time", "It's not {n}, I saw them"] },
    defend: {
      c: ["i was in {q} then, check the log", "wait why me", "not me, i was in {q}", "that's unfair", "look at the log first", "i'm a citizen tho"],
      p: ["I was in {q} then, please check the log", "It's not me", "Why me?", "I was in {q}", "Please look at my log"],
    },
    counter: { c: ["{n} was closer than me", "why's nobody checking {n}?", "what about {n}"], p: ["{n} was closer than I was", "Please check {n} too"] },
    deny: { c: ["nope", "i'm a citizen", "no no", "if i was mafia i'd have won by now", "why are you on me"], p: ["No, it's not me", "I'm a citizen", "It's really not me", "Why? What did I do?"] },
    here: { c: ["i'm in {q}", "{q}", "{q} rn", "over in {q}"], p: ["I'm in {q}", "{q} right now", "Around {q}"] },
    going: { c: ["heading to {g}", "going over to {g}", "about to go to {g}"], p: ["I'm on my way to {g}", "I'm heading to {g}", "I'm stopping by {g}"] },
    idle: { c: ["just walking around", "looking at the map", "nothing really"], p: ["Just walking around", "I'm looking at the map", "I was checking the logs"] },
    recordOf: { c: ["{n} was in {q} {t} ago", "log says {q}", "{n} shows up in {q}"], p: ["{n} was in {q} {t} ago", "The log says {q}", "{n} is in {q}"] },
    callVote: { c: ["let's vote {n}", "opening a vote on {n}", "vote {n}", "let's just vote {n}"], p: ["Shall we vote on {n}?", "I'll open a vote on {n}", "Let's have a vote on {n}"] },
    voteYes: { c: ["yep agree", "do it", "ok let's try", "agreed"], p: ["I agree", "Yes, let's do it", "Me too, agreed"] },
    voteNo: { c: ["i'm against it", "too soon", "not enough proof", "not {n} i think"], p: ["I'm against it", "It's a bit early", "The proof is weak"] },
    voteFor: { c: ["voted {n}", "{n} for me", "going {n}"], p: ["I'm voting for {n}", "I voted for {n}"] },
    voteSkip: { c: ["skipping", "pass this time", "not sure so i skipped"], p: ["I'll skip", "I'll pass this time", "I wasn't sure, so I skipped"] },
    voteWrong: { c: ["aw it wasn't {n}", "sorry {n}", "omg that was a citizen", "we messed up"], p: ["Oh, it wasn't {n}", "I'm sorry, {n}", "Oh no, a citizen"] },
    voteHit: { c: ["yes got one", "it was {n} lol", "nice", "knew it was {n}"], p: ["We got one", "It really was {n}", "Nice", "Good job, everyone"] },
    voteMiss: { c: ["votes got split", "so close", "let's try again later"], p: ["The votes were split", "That was close", "Let's try again next time"] },
    blackout: { c: ["ugh blackout", "can't see the map", "why's it dark", "who cut the power"], p: ["Oh, a blackout", "I can't see the map", "The power went out"] },
    water: { c: ["water's cut", "oh nice, water's off", "they can't wash now"], p: ["The water is cut", "Now they can't wash it off", "Oh, someone cut the water"] },
    busStop: { c: ["bus stopped?", "why isn't the bus moving", "buses are down"], p: ["The buses stopped", "Oh, my bus isn't moving", "When do the buses run again?"] },
    time: { c: ["{m} min left", "just hold on {m} min", "almost over"], p: ["{m} minutes left", "Just {m} more minutes", "Not much time left"] },
    quiet: {
      c: ["so quiet", "what's everyone doing", "why so quiet", "anyone alive?", "nobody's talking huh", "say something", "i'm bored", "i'm all alone rn", "wonder what the mafia's up to", "kinda scary", "the quiet ones are more sus", "this bus is slow"],
      p: ["It's quiet", "Where is everyone?", "It's too quiet", "Say something, anyone", "I'm bored", "I'm alone right now", "I wonder what the Mafia is doing", "This is a little scary", "The quiet ones are more suspicious", "The bus is slow"],
    },
    early: {
      c: ["nothing yet", "when does it start", "when's the first post", "let's not split up", "is it safer in a group?", "maybe change tires first"],
      p: ["Nothing has happened yet", "I wonder when the first post comes", "Shall we stay together?", "Shall we visit the places first?", "Don't walk around alone"],
    },
    recap: {
      c: ["going over the logs again", "click on people and check their logs", "let's match the post time with the logs", "gotta save our votes", "vote when we're sure", "we're all gonna die like this"],
      p: ["I'm going over the logs again", "Please check everyone's logs", "Let's match the post time with the logs", "We should save our votes", "Let's vote when we're sure", "We'll all die at this rate"],
    },
    askJobOf: { c: ["what's your job {n}?", "{n} what job are you"], p: ["What's your job, {n}?", "{n}, what job do you have?"] },
    askWhereOf: { c: ["where are you {n}?", "{n} where u at"], p: ["Where are you now, {n}?", "{n}, where are you?"] },
    come: { c: ["ok coming", "stay there", "omw", "yep on my way"], p: ["Okay, I'm coming", "Stay there, I'll come", "On my way now"] },
    comeNo: { c: ["i'm kinda far", "can't right now", "got something to do"], p: ["I'm a bit far away", "I can't right now"] },
    job: { c: ["i'm {j}", "{j} here", "my job's {j}"], p: ["My job is {j}", "I'm playing {j}"] },
    jobHide: { c: ["secret", "why do you ask", "not telling"], p: ["That's a secret", "Well, that's…", "I'll tell you later"] },
    howto: {
      c: ["open the map from a post, whoever was near it did it", "when a post comes up find who was close then", "click people to see their logs, then vote", "just follow the yellow bar"],
      p: ["Press 'Show on map' on a post to see who was near", "When a post comes up, find who was close at that time", "Just follow what the yellow bar says", "When you find someone suspicious, press Vote"],
    },
    thanks: { c: ["np", "all good", "sure"], p: ["You're welcome", "No problem", "Don't mention it"] },
    laugh: { c: ["lol", "lmao", "haha"], p: ["haha", "hehe", "lol"] },
    called: { c: ["hm?", "what", "yeah?", "me?"], p: ["Yes?", "Me?", "What is it?"] },
    offTopic: { c: ["what are you on about", "let's just find the mafia", "look at the clues instead", "why me", "let's survive first"], p: ["What do you mean?", "Let's find the Mafia first", "Let's look at the clues first", "Why are you saying that to me?", "Let's survive first"] },
    private: { c: ["why do you ask", "not telling", "can't say that"], p: ["That's a secret", "I can't tell you that", "Why ask that in a game?"] },
    calm: { c: ["chill", "why so mad", "hey don't fight"], p: ["Please calm down", "Let's not fight", "Come on, now"] },
    ack: { c: ["ohh", "oh", "hmm", "is it", "could be"], p: ["I see", "Oh", "Hmm…", "Is that so?", "Could be"] },
    why: { c: ["just from the logs", "they were the closest", "just a hunch"], p: ["I looked at the logs", "They were the closest", "I just have a feeling"] },
    mafiaNear: {
      c: ["i'm in {p}, mafia's nearby", "mafia over in {p}", "red pin's coming at me", "mafia near me, running", "don't come to {p}, mafia here"],
      p: ["The Mafia is near {p}", "The red pin is coming at me", "The Mafia is close, I'm leaving", "Be careful around {p}, the Mafia is there"],
    },
    facilityGo: { c: ["stopping by {f}", "off to {f}", "going to {f} brb"], p: ["I'll stop by {f}", "I'm going to {f}"] },
    facilityDone: { c: ["done with {f}", "back from {f}", "ok finished at {f}"], p: ["I'm back from {f}", "I'm done with {f}"] },
    facilityAsk: { c: ["{n} can you go to {f}?", "{n} hit {f} if you have time"], p: ["{n}, could you go to {f}?", "{n}, would you mind going to {f}?"] },
    facilityYes: { c: ["ok {n}, going to {f}", "yep {n}, off to {f}"], p: ["Okay {n}, I'll go to {f}", "{n}, I'll go to {f}"] },
    facilityNo: { c: ["can't do {f} right now {n}", "{f}? later {n}"], p: ["{n}, I can't do {f} right now"] },
    waterGo: { c: ["blood post is up, going to cut the water", "cutting the water so they can't wash"], p: ["I'll cut the water so they can't wash", "I'll cut the water to keep the blood on them"] },
    repair: { c: ["i fixed the power", "ok power's back"], p: ["I fixed the power", "I turned the power back on"] },
  },
  ja: {
    greet: {
      c: ["おっす", "やっほー", "はーい", "お、始まった", "いこう", "よろしく", "いくぞー"],
      p: ["こんにちは", "こんにちは〜", "よろしくお願いします", "はじめまして", "どうもです", "始まりましたね"],
    },
    greetBack: { c: ["おっす", "{n} やっほー", "お、どうも", "やっほー"], p: ["こんにちは", "{n}さん、こんにちは", "よろしくです〜", "はい、こんにちは"] },
    death: {
      c: ["うわ", "え、{v} 死んだ", "まじか {v} やられてる", "え、もう？", "{v} こわ…", "はやっ", "{v} いっちゃった", "あー {v}…"],
      p: ["うわ", "{v}さん、やられましたね", "え、もうですか？", "あらら {v}さん", "ひえっ", "{v}さん…", "びっくりした"],
    },
    deathAsk: {
      c: ["{v} の横にだれかいた？", "{v} 最後どこだっけ", "目撃情報くるか見よう", "近くにいた人だれ"],
      p: ["{v}さんの近くにだれかいました？", "{v}さん、最後どこにいましたっけ", "目撃情報が来るか見てますね", "見た人いますか？"],
    },
    tip: {
      c: ["{p} の目撃情報きた", "{p} で見たって", "{p} だれかいた？", "{p} か", "今の {p} の投稿見た？", "{p} の近くだれだよ"],
      p: ["{p}の目撃情報が来ました", "{p}で見たそうですよ", "{p}にだれかいました？", "{p}らしいです", "今の{p}の投稿、見ました？"],
    },
    tipBlood: {
      c: ["{p} に血の付いた人いるって", "血の付いた人 {p} で出た", "{p} の血の情報きた", "まだ洗ってないっぽい {p}"],
      p: ["{p}に血の付いた人がいるそうです", "{p}あたりで血の情報が出ました", "まだ洗ってないみたいです、{p}だそうです"],
    },
    suspectNear: {
      c: ["{n} あのとき {q} のほうだったよ", "記録だと {n} が一番近い", "{n} じゃない？ {q} だったし", "{n} あやしいと思う", "{n} どこにいたか見てみて", "{n} ちょっとあやしい"],
      p: ["{n}さん、あのとき{q}のほうでしたよ", "記録では{n}さんが一番近いです", "私は{n}さんが少し気になります", "{n}さんの記録、見てみてください", "{n}さん、{q}にいましたよね"],
    },
    suspectPin: {
      c: ["{p} にマフィア出たとき {n} は {q} にいた", "赤いピン出たとき一番近いの {n} だよ", "さっき来たマフィア {n} じゃない？", "{n} あのとき {q} だったよね？赤いピンと近い"],
      p: ["{p}にマフィアが出たとき、{n}さんは{q}のほうでした", "赤いピンが出たとき、{n}さんが一番近かったです", "さっき近づいたマフィア、{n}さんだと思います", "{n}さん、あのとき{q}でしたよね？赤いピンと近いです"],
    },
    suspectKnown: {
      c: ["さっき三目並べの時間切れで死んだの {n} だよね、マフィアだよ", "{n} マフィアだよ、ゲームマスターが言ってる", "三目並べしてたマフィア、{n} だった"],
      p: ["さっき三目並べの時間切れでやられた{n}さんがマフィアです", "{n}さんはマフィアです。私ゲームマスターです", "私と三目並べをしていたマフィアが{n}さんです"],
    },
    bombNear: {
      c: ["{p} に爆弾出た", "{p} 爆弾、逃げて", "自分のマスに爆弾こわ"],
      p: ["{p}に爆弾が出ました", "{p}に爆弾です、逃げてください", "私のマスに爆弾があります"],
    },
    suspectJump: {
      c: ["{n} の記録おかしい、バスであの距離はむり", "{n} {a} から {b} までどうやって行った？", "{n} 瞬間移動したんじゃない？", "あの距離をバスで？ {n} なんなの"],
      p: ["{n}さん、移動した距離がおかしいです", "{n}さん、{a}から{b}までどうやって行きました？", "バスであの距離は無理ですよ、{n}さん", "{n}さん、瞬間移動っぽいです"],
    },
    suspectSeen: {
      c: ["あのとき {p} で {n} 見たよ", "{n} あそこにいた、見たもん", "{p} に {n} いたけど"],
      p: ["あのとき{p}で{n}さんを見ました", "{n}さん、あそこにいました。見ましたよ", "{p}に{n}さんがいましたけど"],
    },
    suspectAgain: {
      c: ["{n} 事件のたびに近くにいる", "また {n} が近いじゃん", "{n} 2回とも近かった"],
      p: ["{n}さん、事件のたびに近くにいます", "今回も{n}さんが近かったです", "2回とも{n}さんの近くです"],
    },
    unsure: {
      c: ["まだわからん", "さあ", "ピンとこない", "もう1つ情報ほしい", "うーん微妙", "今のところいないかな"],
      p: ["まだよくわかりません", "どうでしょうね", "もう1つ情報を見てからで", "うーん、微妙です", "これという人はいませんね"],
    },
    persuaded: { c: ["おけ {n} に投票するなら乗る", "たしかに {n} だわ 投票しよ", "納得 {n} に入れる"], p: ["たしかにそうですね。{n}さんに投票します", "言われてみればそうです。{n}さんに投票しましょう", "私も{n}さんに入れます"] },
    needProof: { c: ["{n}？ 事件のときどこにいた？", "まだわからん {n} の記録に何かある？", "{n} は事件の近くにいた？"], p: ["{n}さんは事件のときどこにいましたか", "まだわかりません。{n}さんの記録に何がありますか", "{n}さんは事件の近くにいましたか"] },
    cleared: { c: ["{n} じゃない 事件のとき {q} の記録ある", "事件のとき {n} は {q} だった 行けない"], p: ["{n}さんではありません。事件のとき{q}の記録があります", "事件のとき{n}さんは{q}にいました。そこまで行けません"] },
    trueFact: { c: ["記録見たら本当だ {n} 近かった", "{n} ほんとに近い もう一つ何かある？"], p: ["記録を見たら合っています。{n}さんは近くにいました", "{n}さんの記録と合いますね。もう少し教えてください"] },
    wrongFact: { c: ["記録と違うよ 事件のとき {n} は {q}", "それ違う {n} は {q} にいた"], p: ["記録と違います。事件のとき{n}さんは{q}にいました", "その話は記録と合いません。{n}さんは{q}でした"] },
    lostTrust: { c: ["さっき外したじゃん 今度は記録見せて", "また？ {n} の証拠が先"], p: ["さっきは市民でしたよ。今度は記録を見せてください", "今度は{n}さんの証拠を先に聞きたいです"] },
    agree: { c: ["それな", "自分も {n} 見てた", "ほんと {n} あやしい", "{n} っぽいね", "お、自分も"], p: ["私もです", "私も{n}さんを見てました", "そうですね、{n}さんちょっと変です", "同感です"] },
    disagree: { c: ["{n} は違うと思うけど", "うーん {n} じゃないと思う", "{n}？ あのとき {q} だったよ", "{n} はかわいそうかも"], p: ["{n}さんは違うと思います", "{n}さん、あのとき{q}にいましたよ", "うーん、{n}さんではないと思います"] },
    alibi: { c: ["{n} あのとき近くにいたよ", "{n} は一緒にいた", "{n} じゃない、見てたから"], p: ["{n}さんはそのとき私の近くにいました", "{n}さんじゃないです、私が見ました"] },
    defend: {
      c: ["あのとき {q} にいた、記録見て", "え、なんで自分", "違う、{q} にいた", "言いがかりだって", "記録見てから言って", "市民なんだけど"],
      p: ["そのとき{q}にいました、記録を見てください", "私じゃないです", "なんで私なんですか", "{q}にいましたよ", "一度記録を見てください"],
    },
    counter: { c: ["自分より {n} のほうが近い", "{n} はなんで見ないの？", "そういう {n} は"], p: ["私より{n}さんのほうが近いですよ", "{n}さんも見てください"] },
    deny: { c: ["違うけど", "市民だよ", "ないない", "マフィアならもう勝ってるって", "なんで自分なの"], p: ["違います", "私は市民です", "本当に違います", "え、私何かしました？"] },
    here: { c: ["自分 {q}", "{q} だよ", "今 {q}", "{q} のほう"], p: ["私は{q}です", "今{q}です", "{q}のほうです"] },
    going: { c: ["{g} 行くとこ", "{g} のほう行ってる", "{g} 行こうかと"], p: ["{g}に向かっています", "{g}のほうへ行っています", "{g}に寄ろうかと"] },
    idle: { c: ["ぶらぶらしてる", "地図見てる", "なんもしてない"], p: ["ぶらぶらしてます", "地図を見てます", "記録を見てました"] },
    recordOf: { c: ["{n} {t}前に {q}", "記録だと {q}", "{n} {q} って出てる"], p: ["{n}さんは{t}前に{q}です", "記録では{q}と出てます", "{n}さんは{q}にいますね"] },
    callVote: { c: ["{n} 投票いこう", "投票開くね {n}", "{n} に入れよう", "とりあえず {n} 投票で"], p: ["{n}さんで投票してみます？", "{n}さんで投票を開きますね", "一度投票しましょう、{n}さんで"] },
    voteYes: { c: ["うん賛成", "いこう", "おけ、やってみよう", "賛成"], p: ["賛成です", "はい、やってみましょう", "私も賛成"] },
    voteNo: { c: ["自分は反対", "早すぎない？", "根拠が弱い", "{n} は違うっぽい"], p: ["私は反対です", "少し早いと思います", "根拠が少し弱いです"] },
    voteFor: { c: ["{n} に入れた", "自分は {n}", "{n} でいく"], p: ["私は{n}さんです", "{n}さんに入れました"] },
    voteSkip: { c: ["スキップした", "今回はパス", "自信ないからスキップ"], p: ["私はスキップします", "今回はパスで", "自信がないのでスキップしました"] },
    voteWrong: { c: ["あー {n} 違ったか", "ごめん {n}", "うわ市民だった", "あー失敗"], p: ["あ、{n}さん違いましたね", "{n}さん、ごめんなさい", "わ、市民でしたね"] },
    voteHit: { c: ["やった当たり", "{n} だったね笑", "ナイス", "やっぱ {n} か"], p: ["やりました、当たりです", "{n}さんでしたね", "ナイスです", "みなさんお見事です"] },
    voteMiss: { c: ["票割れたね", "おしい", "次またやろう"], p: ["票が割れましたね", "おしいですね", "次またやりましょう"] },
    blackout: { c: ["あ、停電", "地図見えん", "停電なに", "電気消したのだれ"], p: ["あ、停電です", "地図が見えません", "停電しましたね"] },
    water: { c: ["水道止まった", "お、水道止めたね", "もう洗えないな"], p: ["水道が止まりました", "もう洗えませんね", "お、水道を止めたんですね"] },
    busStop: { c: ["バス止まった？", "え、バス動かない", "バス止まってる"], p: ["バスが止まりました", "あれ、バスが動きません", "バスはいつ動きますか？"] },
    time: { c: ["あと{m}分", "あと{m}分だけ耐えよう", "もう少しだ"], p: ["あと{m}分です", "あと{m}分耐えましょう", "もう少しです"] },
    quiet: {
      c: ["静かだな", "みんな何してる", "なんでこんな静か", "生きてる人？", "だれもしゃべらないね", "なんか話して", "ひまだ", "今ひとりなんだけど", "マフィア何してるんだろ", "なんかこわい", "しゃべらない人のほうがあやしい", "バスおそい"],
      p: ["静かですね", "みなさんどこですか？", "静かすぎますね", "何か話しましょうよ", "ひまですね", "今ひとりです", "マフィアは何をしてるんでしょう", "なんだかこわいですね", "しゃべらない人のほうがあやしいです", "バスがおそいですね"],
    },
    early: {
      c: ["まだ何もないね", "いつ始まるんだ", "最初の情報いつくる", "とりあえず離れないでおこう", "固まってれば安全？", "先にタイヤ替えるか"],
      p: ["まだ何もないですね", "最初の情報はいつ来るでしょう", "とりあえず一緒にいましょうか", "先に施設に寄りましょうか", "ひとりで歩かないでくださいね"],
    },
    recap: {
      c: ["記録もう一回見てる", "みんなの記録押して見てみて", "投稿の時間と記録を合わせてみよう", "投票は大事にしないと", "確実なときに入れよう", "このままだと全滅だ"],
      p: ["記録をもう一度見てます", "みなさんの記録を一度見てください", "投稿の時間と記録を合わせてみましょう", "投票は大事に使いましょう", "確実なときに投票しましょう", "このままだと全滅ですよ"],
    },
    askJobOf: { c: ["{n} 職業なに？", "{n} の職業って何"], p: ["{n}さん、職業は何ですか？", "{n}さんの職業は何ですか？"] },
    askWhereOf: { c: ["{n} 今どこ？", "{n} どこにいる"], p: ["{n}さん、今どこですか？", "{n}さん、どこにいますか？"] },
    come: { c: ["おけ行く", "そこにいて", "今行く", "うん向かってる"], p: ["はい、行きます", "そこにいてください、行きます", "今向かいます"] },
    comeNo: { c: ["ちょっと遠い", "今はむり", "ちょっと用事ある"], p: ["ちょっと遠いです", "今は難しいです"] },
    job: { c: ["自分 {j}", "{j} だよ", "自分は {j} だ"], p: ["私は{j}です", "{j}ですよ"] },
    jobHide: { c: ["ひみつ", "なんで聞くの", "教えない"], p: ["ひみつです", "それはちょっと…", "あとで言いますね"] },
    howto: {
      c: ["目撃情報から地図押してみて、近くにいた人が犯人", "情報が出たら、そのとき近かった人を探せばいい", "人を押して記録見て、それから投票", "黄色い行のとおりにやればいい"],
      p: ["目撃情報の「地図に表示」を押すと、近くの人が見えます", "情報が出たら、そのとき近かった人を探せばいいです", "上の黄色い行のとおりにすれば大丈夫です", "あやしい人を見つけたら、投票を押してください"],
    },
    thanks: { c: ["うん", "いいよ", "いえいえ"], p: ["はいはい", "いえいえ", "どういたしまして"] },
    laugh: { c: ["www", "wwww", "笑"], p: ["ははは", "ふふ", "笑"] },
    called: { c: ["ん？", "なに", "お？", "自分？"], p: ["はい？", "私ですか？", "なんでしょう？"] },
    offTopic: { c: ["なんの話", "マフィア探そう", "それより手がかり見よう", "なんで自分に", "まずは生き残ろう"], p: ["なんのお話ですか", "まずマフィアを探しましょう", "先に手がかりを見ましょう", "どうして私に言うんですか", "まずは生き残りましょう"] },
    private: { c: ["なんで聞くの", "教えない", "それは言えない"], p: ["それはひみつです", "それは教えられません", "ゲームでどうしてそんなことを聞くんですか"] },
    calm: { c: ["落ち着いて", "なんで怒ってるの", "けんかしないで"], p: ["落ち着いてください", "けんかはやめましょう", "まあまあ、どうしたんですか"] },
    ack: { c: ["なるほど", "お", "うーん", "そうかな", "そうかも"], p: ["なるほど", "お", "うーん…", "そうなんですか", "そうかもですね"] },
    why: { c: ["記録見ただけ", "一番近かったし", "勘かな"], p: ["記録を見たからです", "一番近かったので", "なんとなくです"] },
    mafiaNear: {
      c: ["今 {p} だけど近くにマフィア出た", "{p} のほうにマフィアいる", "赤いピンこっち来る", "マフィア近い、逃げる", "{p} 来ないで、マフィアいる"],
      p: ["{p}の近くにマフィアが出ました", "赤いピンがこっちに来ます", "マフィアが近いみたいです、逃げますね", "{p}のほう気をつけてください、マフィアがいます"],
    },
    facilityGo: { c: ["{f} 寄ってくる", "{f} 行く", "{f} 行ってくるね"], p: ["{f}に寄ってきますね", "{f}に行ってきます"] },
    facilityDone: { c: ["{f} 終わり", "{f} 行ってきた", "おけ {f} 終わった"], p: ["{f}に行ってきました", "{f}終わりました"] },
    facilityAsk: { c: ["{n} {f} 行ける？", "{n} 時間あったら {f} お願い"], p: ["{n}さん、{f}に行ってもらえますか？", "{n}さん、よければ{f}お願いできますか？"] },
    facilityYes: { c: ["おけ {n}、{f} 行く", "{n} うん {f} 行ってくる"], p: ["はい{n}さん、{f}に行きます", "{n}さん、{f}に行ってきますね"] },
    facilityNo: { c: ["{n} 今は {f} むり", "{f}？あとでね {n}"], p: ["{n}さん、今{f}は難しいです"] },
    waterGo: { c: ["血の情報出た、水道止めに行く", "水道止めてくる、洗えないように"], p: ["洗えないように水道を止めに行きます", "血が付いたままになるよう、水道を止めます"] },
    repair: { c: ["電気直したよ", "おけ、電気ついた"], p: ["電気は私が直しました", "電気をつけ直しました"] },
  },
});

const EXACT_LINES = Object.freeze({
  en: {
    2: ["ya", "no", "hm", "eh", "oh", "ok"],
    3: ["yep", "nah", "huh", "idk", "why"],
    4: ["nope", "well", "dunno", "true", "not me"],
    5: ["no idea", "not yet", "can't tell", "it's not me"],
    6: ["let's wait", "checking logs", "didn't see"],
    7: ["wait for a post", "not sure yet", "i didn't see either"],
    8: ["let's wait a bit", "looking at logs", "i didn't see it"],
    9: ["i didn't see it tho", "no idea at that time"],
    10: ["check the post time first", "who was near there"],
  },
  ja: {
    2: ["うん", "いや", "なに", "さあ", "ほんと", "そう"],
    3: ["だよね", "違うよ", "そうね", "さあね", "なんで"],
    4: ["違うって", "それはちょっと", "わからん", "ですよね", "違います"],
    5: ["わからない", "まだわからん", "さあどうだろ", "自分じゃない"],
    6: ["もう少し見よう", "記録見てる", "見てないよ"],
    7: ["情報もっと見よう", "まだわからない", "自分も見てない"],
    8: ["もう少しだけ見よう", "記録を見てるよ", "自分は見てないけど"],
    9: ["私は見てないですけど", "その時間は知らない"],
    10: ["まず投稿の時間から見よう", "だれが近くにいたっけ"],
  },
});

// 의심하는 이유를 투표 제안에 적을 때
const REASONS = Object.freeze({
  en: {
    suspectKnown: "They were the Mafia who ran out of time at tic-tac-toe", suspectJump: "A bus cannot get from {a} to {b} that fast",
    suspectSeen: "I saw {n} in {p} myself", suspectAgain: "{n} was close every time something happened",
    suspectPin: "{n} was in {q} when the red pin showed up in {p}", other: "{n} was in {q} when it happened",
  },
  ja: {
    suspectKnown: "三目並べの時間切れで暗殺されたマフィアでした", suspectJump: "バスでは{a}から{b}までそんなに早く行けません",
    suspectSeen: "{p}で{n}さんを直接見ました", suspectAgain: "事件のたびに{n}さんが近くにいました",
    suspectPin: "{p}に赤いピンが出たとき、{n}さんは{q}にいました", other: "事件のとき、{n}さんは{q}にいました",
  },
});

// 문장 끝의 웃음
const LAUGHS = Object.freeze({ en: [" lol", " haha", " lmao"], ja: ["笑", "w", " ww"] });

/* ---------- 영어와 일본어로 한 말 알아듣기 ---------- */

// 위에서부터 먼저 맞는 것을 고른다. bot-brain.js의 understand와 같은 뜻으로 나눈다.
const UNDERSTAND = [
  ["laugh", /^(?:(?:lol|lmao|lmfao|rofl|haha|hehe|lul|xd)+[!. ]*)+$|^[wｗ]+$|^[(（]?笑[)）]?$|^(?:はは|ふふ|あはは|うける)+[!！]*$/i],
  ["greet", /^(?:hi+|hey+|hello+|yo+|sup|howdy|good (?:morning|evening|afternoon))\b|^(?:こんにちは|こんばんは|おはよ|やっほ|おっす|どうも|はじめまして|よろしく)/i],
  ["thanks", /\b(?:thanks?|thank you|thx|ty|tysm)\b|ありがと|感謝|サンキュー|あざす/i],
  ["insult", /\b(?:idiot|stupid|dumb|moron|trash|noob|shut up|stfu|fuck|loser)\b|ばか|バカ|馬鹿|アホ|あほ|うざ|黙れ|だまれ|消えろ/i],
  ["private", /\bphone number\b|\b(?:your|ur) (?:number|address|real name|age)\b|\bhow old\b|\binstagram\b|電話番号|住所|本名|何歳|インスタ/i],
  ["howto", /\bhow (?:do|to|can|does)\b.*\b(?:play|win|find|work|do|vote|use)\b|what (?:do|should|can) (?:i|we) do|first time|new here|\brules?\b|どうやって|どうすれば|やり方|遊び方|初めて|はじめてで|ルール|何すれば/i],
  ["askSuspect", /\bwho\b.*\b(?:sus|suspect|mafia|think|vote|killer|did it|is it)|any(?:one| ?body) (?:sus|suspicious)|(?:だれ|誰).*(?:怪し|あやし|マフィア|犯人|疑|投票|思)|(?:怪しい|あやしい|疑わしい)(?:人|の).*(?:だれ|誰|いる|は)|(?:マフィア|犯人).*(?:だれ|誰)/i],
  ["askWhy", /^(?:why|how come|reason|proof|evidence)\b|^(?:なんで|なぜ|どうして|理由|根拠|証拠)/i],
  ["askJob", /\b(?:what|which|ur|your)\b.*\b(?:job|role|class)\b|\bjobs?\?|職業|能力(?:は|って)?(?:何|なに)/i],
  ["help", /\bhelp\b|\bsave me\b|\bscared\b|come (?:here|to me|over)|stay with me|\bwith me\b|助けて|たすけて|怖い|こわい|来て|きて|一緒に(?:いて|行|い)/i],
  ["askWhere", /\bwhere\b|\bwya\b|\blocation\b|どこ|場所/i],
  ["askDoing", /\bwhat(?:'s| is| are|re)?\b.*\b(?:doing|up to)\b|\bwyd\b|(?:何|なに)(?:して|やって)/i],
  ["defend", /\bnot (?:me|him|her|them|the mafia)\b|\b(?:isn'?t|wasn'?t|ain'?t)\b|\binnocent\b|\btrust\b|違う|ちがう|違い|じゃない[^?？]*$|じゃないです|信じて|無実/i],
  ["accuse", /\bmafia\b|\bsus\b|\bsuspicious\b|\bsuspect\b|\bkiller\b|\bguilty\b|\bliar\b|\blying\b|\bkilled\b|マフィア|犯人|怪し|あやし|疑|おかしい|変だ|うそ|嘘|殺した/i],
  ["voteCall", /\bvote\b|\bvoting\b|投票/i],
];
function understandForeign(text) {
  const value = String(text || "").trim();
  return UNDERSTAND.find(([, pattern]) => pattern.test(value))?.[0] || "";
}
// 부탁하는 말, 듣는 사람을 바로 가리키는 말
const ASKS_FAVOR = /\b(?:please|pls|plz|can you|could you|would you|go to|need you|help|for me)\b|お願い|おねがい|行って|いって|もらえ|くれ|頼む|たのむ|手伝/i;
const SAYS_YOU = /\b(?:you|u|ur|your)\b|あなた|おまえ|お前|きみ|君|でしょ|だろ/i;
const FACILITIES = [
  ["garage", /\bgarage\b|\btires?\b|\btyres?\b|整備所|タイヤ/i],
  ["restaurant", /\bdiner\b|\btofu\b|\brestaurant\b|\bstew\b|食堂|スンドゥブ|豆腐/i],
  ["church", /\bchurch\b|\bpray|教会|祈/i],
];
function facilityIn(text) { return FACILITIES.find(([, pattern]) => pattern.test(String(text || "")))?.[0] || null; }

module.exports = { LINES, EXACT_LINES, REASONS, LAUGHS, ASKS_FAVOR, SAYS_YOU, understandForeign, facilityIn };
