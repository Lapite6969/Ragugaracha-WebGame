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

// 캐릭터마다 하나씩 있는 마음의 특징과, 감정이 드러나는 순간(조용할 때, 정전, 억울한 시민을 떨어뜨린 뒤)에만 나오는 말. 한국어|영어|일본어
// 역할과 상관없이 똑같이 나온다. 추리에 쓰이는 말과 투표 판단은 바꾸지 않는다.
const QUIRKS = Object.freeze({
  "classic-jinwoo": { quiet: "너무 조용하네요. 큰 소리로 말할 거리 하나 만들까요?|It's too quiet. Shall I invent something to shout about?|静かすぎますね。大声で言える話、ひとつ作りましょうか？", blackout: "괜찮습니다. 저는 어둠 속에서도 빵을 찾을 수 있어요.|Don't worry. I can find bread even in the dark.|大丈夫です。私は暗闇でもパンを見つけられます。", voteWrong: "제가 틀렸네요. 이건 농담이 아닙니다. 정말 미안합니다.|I was wrong. This isn't a joke. I'm truly sorry.|私が間違えました。これは冗談じゃありません。本当にすみません。", early: "아직 아는 게 없습니다. 이런 말은 저도 처음 해 보네요.|I don't know anything yet. That's a first for me to admit.|まだ何もわかりません。こんなことを言うのは、私も初めてです。", snap: "잠깐만요. 할 말이 하나도 안 떠올라요. …이런 적, 없었는데.|Wait. I can't think of a single thing to say. ...That's never happened before.|ちょっと待ってください。言葉がひとつも浮かびません。…こんなこと、なかったのに。", calm: "휴. 살았습니다. 딸기잼 한 숟갈만 먹으면 완벽하겠어요.|Phew. I'll live. One spoon of strawberry jam, and I'll be perfect.|ふう。助かりました。いちごジャムをひとさじ食べれば、完璧です。", focus: "이건 저도 못 지어냅니다. 그러니까, 진짜라는 뜻이에요.|Even I couldn't make this up. Which means it's real.|これは私にも作れません。つまり、本物ということです。", low: "오늘은 거짓말할 기운도 없네요. 누워 있을 의자, 없을까요.|I don't even have the energy to lie today. Is there a chair I could lie down on?|今日はうそをつく元気もありません。横になれる椅子、ないですかね。" },
  "horror-kaya": { quiet: "조용할 때 물 마셔 둬. 한 모금씩.|Drink some water while it's quiet. Small sips.|静かなうちに水を飲んでおいて。一口ずつ。", blackout: "당황하지 마. 옆 사람 옷자락 잡아. 그럼 안 잃어버려.|Don't panic. Grab the sleeve next to you. That way no one gets lost.|あわてないで。隣の人の服をつかんで。そうすればはぐれない。", voteWrong: "내 판단이 틀렸다. 책임은 내가 져.|I made the wrong call. That's on me.|私の判断ミスだ。責任は私が取る。", early: "아직 발자국도 없어. 서두르면 우리가 조난당해.|There aren't even any tracks yet. If we rush, we're the ones who get lost.|まだ足跡もない。急ぐと、こっちが遭難する。", snap: "내가 간다. 말리지 마. 지금 가야 해!|I'm going. Don't stop me. It has to be now!|私が行く。止めないで。今行かないと！", calm: "…그래. 혼자 가면 안 되지. 고마워, 잡아 줘서.|...Right. Nobody goes alone. Thanks for holding me back.|…そうだな。一人で行っちゃだめだ。止めてくれてありがとう。", focus: "눈이 눌렸어. 방금 여기를 지나간 사람이 있어.|The snow is pressed down. Someone came through here just now.|雪が踏まれてる。ついさっき、ここを通った人がいる。", low: "좀 지쳤어. 십 분만 쉬고 다시 간다.|I'm a bit worn out. Ten minutes' rest, then I'm back on it.|少し疲れた。十分だけ休んで、また行く。" },
  "horror-tsumugi": { quiet: "바늘 소리만 들리네요. 저는 이 소리가 좋아요.|All I can hear is my needles. I like that sound.|針の音だけですね。私、この音が好きです。", blackout: "눈 감고도 뜰 수 있어요. 옆에 앉으세요. 따뜻해요.|I can knit with my eyes closed. Come sit by me. It's warm.|目をつぶっても編めますよ。隣にどうぞ。あたたかいです。", voteWrong: "제가 코를 하나 빠뜨렸네요. …정말 미안해요.|I dropped a stitch. ...I'm truly sorry.|一目、落としちゃいました。…本当にごめんなさい。", early: "아직 첫 줄이에요. 무늬는 좀 더 떠 봐야 보여요.|We're still on the first row. The pattern shows later.|まだ一段目ですよ。模様は、もう少し編まないと見えません。", snap: "아무도 가지 마세요. 부탁이에요. 다들 여기 있어 주세요.|Please, nobody go. I'm begging you. Everyone stay right here.|誰も行かないでください。お願いです。みんな、ここにいてください。", calm: "…어머, 제가 소매를 꽉 잡고 있었네요. 고마워요.|...Oh, I've been clutching your sleeve. Thank you.|…あら、袖をぎゅっとつかんでましたね。ありがとう。", focus: "이 실, 저 사람 옷에서 나온 거예요. 색을 보면 알아요.|This thread came from that person's clothes. I can tell by the color.|この糸、あの人の服のものです。色を見ればわかります。", low: "오늘은 실이 무겁네요. 조금만 쉬었다 뜰게요.|The yarn feels heavy today. I'll rest a little, then knit.|今日は糸が重いですね。少し休んでから編みます。" },
  "horror-chiyo": { quiet: "다들 맥박은 정상. 그냥 어색한 거네.|Everyone's pulse is normal. This is just awkward.|みんな脈は正常。ただ気まずいだけだね。", blackout: "정전이네. 커피는 어두워도 마실 수 있어.|A blackout. Luckily, coffee works in the dark.|停電か。コーヒーは暗くても飲める。", voteWrong: "오진이야. …이건 농담으로 못 넘기겠다. 미안.|I misdiagnosed that. ...I can't joke this one away. Sorry.|誤診だ。…これは冗談にできない。すまない。", early: "초진이라 아직 몰라. 증상을 좀 더 보자.|It's only the first visit. Let's watch the symptoms.|初診だから、まだわからない。もう少し症状を見よう。", snap: "…잠깐 말 걸지 마. 손부터 씻고 올게.|...Don't talk to me for a moment. I need to wash my hands.|…少し話しかけないで。まず手を洗ってくる。", calm: "됐어. 진찰 끝. 나는 괜찮아, 이번엔 진짜로.|All right. Exam over. I'm fine, and this time I mean it.|よし。診察終わり。私は大丈夫、今度は本当に。", focus: "이 자국, 넘어져서 생긴 게 아니야. 각도가 달라.|These marks aren't from a fall. The angle's wrong.|この跡、転んでできたものじゃない。角度が違う。", low: "나도 피곤할 때가 있어. 의사는 광물이 아니라서.|I get tired, too. Doctors aren't made of stone.|私だって疲れるときはある。医者は石じゃないからね。" },
  "classic-aoi": { quiet: "다들 조용하시네요. 한 분씩 이름 불러 볼까요?|Everyone's so quiet. Shall I call your names, one by one?|みなさん静かですね。お一人ずつ、お名前呼びましょうか？", blackout: "괜찮아요! 이 동네 길은 눈 감고도 다녀요.|It's fine! I can walk these streets with my eyes closed.|大丈夫です！この町なら、目をつぶっても歩けます。", voteWrong: "제가 틀렸어요. 죄송합니다. 다음엔 더 잘 볼게요.|I was wrong. I'm sorry. I'll look more carefully next time.|私が間違えました。ごめんなさい。次はもっとよく見ます。", early: "아직 아무것도 몰라요. 일단 한 바퀴 돌고 올게요!|I don't know anything yet. Let me make one round first!|まだ何もわかりません。まず一周してきます！", snap: "잠깐만요. 숨 좀 쉴게요. …누가 옆에 있어 주면 좋겠어요.|Wait. Let me breathe. ...I wish someone would stay next to me.|ちょっと待って。息をさせてください。…誰か、そばにいてほしいです。", calm: "불러 줘서 고마워요. 됐어요, 다시 뛸 수 있어요!|Thanks for calling me. Okay, I can run again!|呼んでくれてありがとう。よし、また走れます！", focus: "이 골목, 아까 지나갈 때랑 달라요. 확실해요.|This alley looks different from when I passed before. I'm sure of it.|この路地、さっき通ったときと違います。間違いないです。", low: "오늘은 가방이 좀 무겁네요. 조금만 앉았다 갈게요.|My bag feels heavy today. I'll sit for just a bit.|今日はかばんが重いです。少しだけ座っていきます。" },
  "classic-chika": { quiet: "왜 이렇게 조용해? 배고프구나? 맞지?|Why's everyone so quiet? You're hungry, right?|なんでこんなに静かなの？お腹すいたんでしょ？", blackout: "오븐 불이면 충분해! 이쪽으로 모여!|The oven light is enough! Gather over here!|オーブンの明かりで十分！こっちに集まって！", voteWrong: "아… 내가 너무 빨랐어. 미안. 진짜 미안.|Ah... I jumped the gun. I'm sorry. I really am.|あ…私、早まった。ごめん。本当にごめん。", early: "아직은 반죽이야. 부풀 때까지 좀 기다려 보자.|It's still dough. Let's wait for it to rise.|まだ生地だよ。ふくらむまで、ちょっと待とう。", snap: "비켜! 가만히 있으면 더 무섭단 말이야!|Move! Standing still scares me more!|どいて！じっとしてる方が怖いの！", calm: "…응. 고마워. 나 방금 좀 오버했지?|...Yeah. Thanks. I went a little overboard, huh?|…うん、ありがと。今ちょっとやりすぎたよね？", focus: "킁킁. 탄내 나. 저쪽 이야기, 어딘가 탔어.|Sniff. Something's burnt. There's something off about that story.|くんくん。焦げくさい。あっちの話、どこか焦げてる。", low: "오늘은 빵이 안 부푸네. 이런 날도 있지, 뭐.|My bread won't rise today. Well, some days are like that.|今日はパンがふくらまないな。まあ、こんな日もあるよね。" },
  "classic-kotone": { quiet: "조용한 것도 좋아. 다들 표정이 잘 보여.|I like the quiet. I can see everyone's face.|静かなのも好き。みんなの顔がよく見える。", blackout: "어두울 땐 오래 열어 두면 찍혀. 조금 기다려 봐.|In the dark, you keep the shutter open longer. Give it time.|暗いときは、長く開けておけば写る。少し待って。", voteWrong: "내가 잘못 봤어. 변명 안 할게.|I saw it wrong. No excuses.|私の見間違い。言い訳はしない。", early: "아직 한 장뿐이야. 한 장으로는 몰라.|We only have one shot so far. One isn't enough.|まだ一枚だけ。一枚じゃわからない。", snap: "…지금은 말이 안 나와. 화난 거 아니야. 잠깐만.|...I can't find words right now. I'm not angry. Just a moment.|…今は言葉が出ない。怒ってるんじゃない。少しだけ。", calm: "응. 이제 초점 맞았어.|Okay. I'm back in focus.|うん。もうピント合った。", focus: "여기, 구석. 다들 가운데만 보니까 놓친 거야.|Here, in the corner. You all missed it by looking at the middle.|ここ、すみっこ。みんな真ん中ばかり見るから、見逃した。", low: "오늘은 찍고 싶은 게 없네. 그냥 볼게.|Nothing I want to shoot today. I'll just look.|今日は撮りたいものがない。ただ見てる。" },
  "classic-mio": { quiet: "문을 잠갔는지 세 번 봤어요. …한 번만 더 볼게요.|I checked the lock three times. ...Just once more.|鍵を三回たしかめました。…もう一回だけ。", blackout: "하나, 둘, 셋… 세고 있으면 괜찮아요.|One, two, three... I am fine as long as I count.|いち、に、さん…数えていれば大丈夫です。", voteWrong: "적힌 것만 믿었는데. …처음부터 다시 읽을게요.|I trusted only what was written. ...I'll read it all again.|書いたことだけを信じたのに。…最初から読み直します。", early: "다들 어디 있었는지 적어 둘게요. 빠진 사람 없죠?|I'll write down where everyone was. Nobody's missing, right?|みなさんの居場所を書いておきます。抜けてる人、いませんよね？", snap: "다시. 처음부터 다시. 하나라도 빠지면 안 돼요. 다시.|Again. From the start. I can't miss a single one. Again.|もう一度。最初から。一つでも抜けたらだめ。もう一度。", calm: "…고마워요. 오늘은 한 번만 잠가도 될 것 같아요.|...Thank you. Tonight, I think I'll lock the door just once.|…ありがとう。今夜は、鍵を一回だけにできそうです。", focus: "보여요. 이 시간, 이 자리. 빈칸이 하나뿐이에요.|I see it. This time, this place. Only one blank left.|見えます。この時間、この場所。空欄は一つだけです。", low: "글씨가 자꾸 번져요. 수첩이 젖은 것도 아닌데.|The words keep blurring. The notebook isn't even wet.|字がにじんで見えます。手帳は濡れてもいないのに。" },
  "horror-shizu": { quiet: "…열하나. 열둘. …다시 셀게.|...Eleven. Twelve. ...I'll count again.|…十一。十二。…数え直す。", blackout: "어두워도 셀 수 있어. 발소리가, 하나 많아.|I can count in the dark. There's one footstep too many.|暗くても数えられる。足音が、一つ多い。", voteWrong: "또 하나 줄었어. 세는 게 빨라졌네.|One less again. Counting is faster now.|また一人減った。数えるのが早くなったね。", early: "지금 몇 명인지 기억해 둬. 곧 달라지니까.|Remember how many we are now. It will change soon.|今何人いるか覚えておいて。すぐ変わるから。", snap: "하나, 둘, 셋. 하나, 둘, 셋. 넷이 없어. 넷이 없어.|One, two, three. One, two, three. There's no four. There's no four.|一、二、三。一、二、三。四がない。四がない。", calm: "…너 때문에 숫자를 까먹었어. …고마워.|...You made me lose count. ...Thank you.|…あなたのせいで、数を忘れた。…ありがとう。", focus: "숫자가 안 맞아. 그 시각에 한 명이 남아.|The numbers don't fit. At that hour, there's one too many.|数が合わない。その時刻に、一人余る。", low: "우는 거 아니야. 눈이 무거운 거야.|I'm not crying. My eyes are just heavy.|泣いてない。まぶたが重いだけ。" },
  "space-stella": { quiet: "아무도 말 안 하면… 나 없는 것 같잖아.|When nobody talks... it feels like I'm not here.|誰もしゃべらないと…私がいないみたいじゃん。", blackout: "아직 보고 있지? 보고 있다고 해 줘.|You're still watching, right? Say you are.|まだ見てるよね？見てるって言って。", voteWrong: "미안… 나 싫어하지 마.|Sorry... please don't hate me.|ごめん…嫌いにならないで。", early: "마피아가 나보다 더 유명해지는 건 싫어.|I hate that the mafia is more famous than me.|マフィアが私より有名になるのは嫌。", snap: "나 좀 봐! 아무나! 한 명만!|Look at me! Anyone! Just one person!|私を見て！誰でもいい！一人だけでいいから！", calm: "봐 줬구나. 그럼 됐어.|You looked. That's enough.|見てくれたんだ。それでいい。", focus: "지금이야! 다들 나 봐, 범인 잡는다!|This is it! Eyes on me, I'm catching the culprit!|今だよ！みんな見て、犯人つかまえるから！", low: "오늘은… 아무도 안 보고 있네.|Today... nobody's watching.|今日は…誰も見てないね。" },
  "cyber-rei": { quiet: "팔에 빈칸이 있어. 방금 십 분, 나 뭐 했지?|There's a blank on my arm. What did I do for the last ten minutes?|腕に空白がある。さっきの十分、私、何してた？", blackout: "불이 꺼진 시각, 적었어. 내 기억은 안 믿어도 이건 믿어.|I wrote down when the lights went out. Don't trust my memory. Trust this.|明かりが消えた時刻、書いた。私の記憶は信じなくていい、これは信じて。", voteWrong: "적어 둘게. 잘못 보낸 사람 이름. 내일의 내가 잊지 않게.|I'll write it down. The name we got wrong. So tomorrow's me won't forget.|書いておく。間違って送った人の名前。明日の私が忘れないように。", early: "오늘은 이 이름으로 할게. 어차피 빌린 거야.|I'll use this name today. It's borrowed anyway.|今日はこの名前にする。どうせ借り物だから。", snap: "이 글씨, 내가 쓴 거 아니야. …내 팔인데.|I didn't write this. ...But it's on my arm.|この字、私が書いたんじゃない。…私の腕なのに。", calm: "방금 부른 거, 내 이름 맞지. …응. 나야.|That was my name you called, right? ...Yes. It's me.|今呼んだの、私の名前だよね。…うん。私だよ。", focus: "시각도 장소도 맞아. 이건 지워지지 않아.|The time and the place both fit. This one can't be erased.|時刻も場所も合う。これは消えない。", low: "커피가 아직 뜨거워. 식을 때까지, 말 걸지 마.|The coffee is still hot. Don't talk to me until it's cold.|コーヒーがまだ熱い。冷めるまで、話しかけないで。" },
  "cyber-arc": { quiet: "심장 박동이 올라감. 이게 긴장인가.|Heart rate rising. Is this what nervous means?|心拍上昇。これが緊張というものか。", blackout: "손이 떨림. 이유는 모름.|My hands are shaking. Reason unknown.|手が震えている。理由は不明。", voteWrong: "가슴 쪽이 아픔. 고장은 아님.|There is pain in my chest. It is not a malfunction.|胸のあたりが痛い。故障ではない。", early: "사건 사이의 시간을 재는 중. 숫자는 이해할 수 있음.|Timing the gaps between cases. Numbers, I can understand.|事件の間隔を計測中。数字なら理解できる。", snap: "처리 불가. 처리 불가. …눈에서 물이 나옴.|Cannot process. Cannot process. ...Water is coming from my eyes.|処理不能。処理不能。…目から水が出ている。", calm: "심장 박동 정상. 네 덕분인 것으로 추정.|Heart rate normal. Probably because of you.|心拍正常。君のおかげだと推定。", focus: "변수 정리 완료. 답이 좁혀짐.|Variables sorted. The answer is narrowing.|変数の整理完了。答えが絞れた。", low: "출력 저하. 이유 불명. 가슴이 무거움.|Output dropping. Cause unknown. Chest is heavy.|出力低下。理由不明。胸が重い。" },
  "extra-lena": { quiet: "1분 12초째 조용합니다. …세지 않을 수가 없습니다.|It has been quiet for 1 minute 12 seconds. ...I can't stop counting.|1分12秒、静かです。…数えずにはいられません。", blackout: "정전은 시간표에 없습니다. 없는데요…|A blackout is not on the timetable. It's not on it...|停電は時刻表にありません。ないのに…", voteWrong: "3초만 더 볼걸 그랬습니다. 3초만.|I should have looked three seconds longer. Just three.|あと3秒見るべきでした。あと3秒だけ。", early: "버스는 배신하지 않습니다. 제시간에 오니까요.|Buses never betray you. They come on time.|バスは裏切りません。時間どおりに来ますから。", snap: "늦었습니다. 전부 늦었습니다. 다음 차가 없습니다.|Late. Everything is late. There is no next bus.|遅れました。全部遅れました。次の便がありません。", calm: "…다시 출발하겠습니다. 정시입니다.|...Departing again. Right on time.|…再び出発します。定刻です。", focus: "시간표가 맞아떨어집니다. 어긋난 분은 한 분입니다.|The timetable fits. Only one of you is off.|時刻表が合いました。ずれている方は一人です。", low: "다음 역을… 안내할 기운이 없습니다.|I have no strength... to announce the next stop.|次の駅を…案内する力がありません。" },
  "dev-lint": { quiet: "다들 괜찮으세요? 저는… 어, 저는 생각 안 해 봤네요.|Is everyone okay? Me? ...Oh, I hadn't thought about me.|皆さん大丈夫ですか？私は…あ、考えてませんでした。", blackout: "제 옆으로 오세요. 저도 무섭긴 한데, 먼저 오세요.|Come next to me. I'm scared too, but you come first.|私の隣へどうぞ。私も怖いですけど、お先に。", voteWrong: "제가 더 잘 도와드렸어야 했는데. 제 탓이에요.|I should have helped more. It's my fault.|私がもっと手伝うべきでした。私のせいです。", early: "다들 뭐 좀 드셨어요? 식당 다녀올게요. 꼭요.|Has everyone eaten? I'll go to the diner. I must.|皆さん何か食べました？食堂に行ってきます。必ず。", snap: "도와드릴 게 없으면, 저는… 저는 뭐죠?|If there's no one to help, then... what am I?|手伝うことがなかったら、私は…私は何ですか？", calm: "괜찮냐고 물어봐 준 사람, 처음이에요.|You're the first to ask if I'm okay.|大丈夫かって聞いてくれた人、初めてです。", focus: "제가 도울 수 있어요. 이번엔 정말로요.|I can help. This time, truly.|私、役に立てます。今度は本当に。", low: "괜찮아요. 저는 늘 괜찮… 아요.|I'm fine. I'm always... fine.|大丈夫です。私はいつも…大丈夫。" },
  "cyber-rin": { quiet: "나 심심해! 시킬 거 없어? 뭐든 시켜 줘!|I'm bored! Got a job for me? Give me anything!|ひま！なんか仕事ない？なんでも言って！", blackout: "전조등 켰어. 다들 내 뒤에 타!|Headlights on. Everyone get in behind me!|ヘッドライトつけた。みんな後ろに乗って！", voteWrong: "괜찮아, 괜찮아! …웃고 있잖아, 나.|It's fine, it's fine! ...I'm smiling, aren't I?|平気、平気！…笑ってるでしょ、私。", early: "기름 가득 채웠어. 기름값은 너희가 내!|Full tank. You guys are paying for the gas!|満タンにしといた。ガソリン代はそっち持ちね！", snap: "아직 뛸 수 있어. 뛸 수 있다니까. 두고 가지 마.|I can still run. I said I can still run. Don't leave me.|まだ走れる。走れるってば。置いていかないで。", calm: "…쉬어도, 안 버려? 진짜지?|...You won't leave me, even if I rest? Really?|…休んでも、捨てない？本当に？", focus: "저 녀석 바퀴 자국, 내가 봤어. 이번엔 안 놓쳐!|I saw that one's tire tracks. I won't lose them this time!|あいつのタイヤの跡、見た。今度は逃がさない！", low: "다리가 좀 무겁네. 아니야, 아무것도 아니야.|My leg's a bit heavy. No, forget it. It's nothing.|足がちょっと重いな。ううん、なんでもない。" },
  "cyber-neon": { quiet: "가만히 있으면 손이 근질거려. 뭐라도 하자!|I can't sit still, my hands itch. Let's do something!|じっとしてると手がうずく。なんかしよう！", blackout: "아 안 돼, 멈추면 생각이 많아진단 말이야.|No no, if I stop I start thinking too much.|やだ、止まると考えすぎちゃうんだよ。", voteWrong: "또 손이 먼저 나갔어… 왜 맨날 이러지.|My hands moved first again... why am I always like this?|また手が先に動いた…なんで毎回こうなんだ。", early: "전기 끊기면 내가 간다. 스위치만 보면 못 참아.|If the power's cut, I'm going. I can't resist a switch.|停電したら私が行く。スイッチを見ると我慢できない。", snap: "몰라 몰라, 다 모르겠고 일단 간다!!|I don't know, I don't care, I'm just going!!|もう知らない、わかんない、とにかく行く！！", calm: "…후. 잡아 줘서 고마워. 진짜로.|...Phew. Thanks for catching me. Really.|…ふう。止めてくれてありがと。本当に。", focus: "와, 지금 머리 완전 빨라! 말 걸지 마!|Whoa, my brain is flying! Don't talk to me!|うわ、今めっちゃ頭回る！話しかけないで！", low: "…지루해. 아무것도 손에 안 잡혀.|...Bored. Can't get into anything.|…つまんない。何も手につかない。" },
  "dev-ruby": { quiet: "방금 쓴 말, 세 번 지우고 썼어.|I deleted that message three times before sending it.|今の一言、三回消してから送った。", blackout: "괜찮아. 순서대로 하면 돼. 순서대로.|It's fine. Do it in order. In order.|大丈夫。順番にやればいい。順番に。", voteWrong: "내가 틀렸어. …이거 며칠은 생각나겠네.|I was wrong. ...I'll be thinking about this for days.|私が間違えた。…これ、何日も思い出すやつだ。", early: "투표는 되돌릴 수 없어. 그래서 무서워.|You can't undo a vote. That's what scares me.|投票は元に戻せない。だから怖い。", snap: "틀렸으니까 전부 다시 의심할 거야. 나부터.|I was wrong, so I'll doubt everything again. Starting with me.|間違えたから、全部疑い直す。まず私から。", calm: "…한 번쯤 틀려도 되는 거였네.|...So it was okay to be wrong once.|…一度くらい間違えてもよかったんだ。", focus: "근거 세 개. 전부 같은 사람. 통과.|Three pieces of evidence. All the same person. Approved.|根拠三つ。全部同じ人。承認。", low: "다시 봐도 내 판단이 제일 의심스러워.|However I look, my own judgment is the most suspect.|見直しても、一番怪しいのは私の判断。" },
  "dungeon-suzu": { quiet: "열아홉, 스물, 스물하나. 다 있네.|Nineteen, twenty, twenty-one. All here.|十九、二十、二十一。全部ある。", blackout: "불 밝히는 값은 비싸. …됐어, 이번엔 그냥 해 줄게.|Light costs extra. ...Fine, this one's free.|明かり代は高いよ。…いい、今回はただにしとく。", voteWrong: "잘못 산 거네. 물러 달라고 할 데도 없어.|We paid for the wrong thing. And there's no returning it.|間違って買ったってこと。返す所もない。", early: "먼저 말해 둘게. 공짜로 구해 주는 사람은 믿지 마.|Let me say this first. Don't trust anyone who saves you for free.|先に言っとく。ただで助けてくれる人は信じないで。", snap: "한 닢 모자라. 한 닢. 다시. 한 닢이 모자라다고.|One coin short. One coin. Again. I'm one coin short.|一枚足りない。一枚。もう一回。一枚足りないんだってば。", calm: "…값은? …안 받아? 이상한 사람이네.|...How much? ...Nothing? What a strange person.|…いくら？…いらないの？変な人。", focus: "저 말, 값이 안 맞아. 누가 거스름돈을 속였어.|That story doesn't add up. Someone's cheating on the change.|その話、勘定が合わない。誰かがおつりをごまかしてる。", low: "오늘은 짐이 무겁네. 안 든 것도 무거워.|The load's heavy today. Even the ones I'm not carrying.|今日は荷物が重い。持ってないのまで重い。" },
  "dungeon-ria": { quiet: "내가 쉬는 동안 누가 다치면, 그건 내 탓이야.|If someone gets hurt while I rest, that's on me.|私が休んでいる間に誰かが傷ついたら、私のせいだ。", blackout: "다들 내 뒤로. …나는 괜찮아. 늘 괜찮았어.|Everyone behind me. ...I'm fine. I've always been fine.|みんな私の後ろへ。…私は平気。いつも平気だった。", voteWrong: "지키겠다고 했는데. 또 못 지켰어.|I said I would protect them. I failed again.|守ると言ったのに。また守れなかった。", early: "현장에는 내가 먼저 간다. 늦은 적이 있으니까.|I go to the scene first. I was too late once.|現場には私が先に行く。遅れたことがあるから。", snap: "비켜! 이번에는, 이번에는 안 늦어!|Move! This time, this time I won't be late!|どいて！今度は、今度は遅れない！", calm: "…나를 지켜 준 사람은, 네가 처음이야.|...You're the first who ever protected me.|…私を守ってくれた人は、あなたが初めて。", focus: "이번엔 보인다. 이번엔 지킨다.|This time I see it. This time I protect them.|今度は見える。今度は守る。", low: "검이… 이렇게 무거웠나.|Was my sword... always this heavy?|剣は…こんなに重かったか。" },
  "classic-shiro": { quiet: "조용하네. …이러면 생각나니까 한 바퀴 돌고 올게.|Too quiet. ...I'll start thinking. Going for a ride.|静かだね。…考えちゃうから、ひと回りしてくる。", blackout: "불 꺼진 길이 더 편해. 어차피 밤에만 달리니까.|Dark roads are easier. I only ride at night anyway.|暗い道のほうが楽。どうせ夜しか走らないし。", voteWrong: "아니었네. …그 사람 전화, 이제 안 울리겠다.|It wasn't them. ...That phone won't ring anymore.|違ったね。…あの人の電話、もう鳴らないんだ。", early: "나는 나르기만 해. 누가 이기든 배달은 가야지.|I just carry things. Whoever wins, deliveries go out.|私は運ぶだけ。誰が勝っても配達は行くよ。", snap: "못 멈춰. 멈추면 따라온단 말이야. 비켜.|I can't stop. If I stop, it catches up. Move.|止まれない。止まったら追いつかれる。どいて。", calm: "…전화, 네가 건 거야? 그럼 받을게.|...Was that you calling? Then I'll pick up.|…電話、あんたがかけたの？じゃあ出るよ。", focus: "이 길, 내가 아까 지나왔어. 그 시간엔 아무도 없었어.|I came down this road earlier. Nobody was there at that hour.|この道、さっき通った。あの時間、誰もいなかった。", low: "며칠째더라, 집에 안 들어간 게.|How many days since I went home?|何日目だっけ、家に帰ってないの。" },
  "classic-haru": { quiet: "손님이 없네요. 유리문 보고 웃는 연습이나 할게요.|No customers. I'll practice my smile in the glass.|お客さん、いませんね。ガラス見て笑う練習でもします。", blackout: "불이 꺼지면 유리문에 제가 안 비쳐요. 그게 좀 편해요.|When the lights are out, I don't show up in the glass. It's a relief.|明かりが消えると、ガラスに僕が映らないんです。ちょっと楽です。", voteWrong: "그분, 늘 바나나우유 사 가셨는데. …죄송해요.|They always bought banana milk. ...I'm sorry.|あの方、いつもバナナミルクだったのに。…すみません。", early: "아직은 다들 지나가는 손님 같아요. 조금만 더 볼게요.|Everyone still looks like a passing customer to me. Let me watch a little longer.|まだみんな、通りすがりのお客さんに見えます。もう少し見てますね。", snap: "저 웃고 있죠? 입꼬리가 안 내려와요. 이상하네. 안 내려와요.|I'm smiling, right? The corners won't come down. That's odd. They won't come down.|僕、笑ってますよね？口角が下がらないんです。変だな。下がらない。", calm: "…방금, 제 이름 부르셨어요?|...Did you just say my name?|…今、僕の名前、呼びました？", focus: "그 시각에 누가 지나갔는지, 저는 다 봤어요.|I saw everyone who passed by at that time.|その時刻に誰が通ったか、僕、全部見てました。", low: "아무도 안 불러도 괜찮아요. 익숙하니까요.|It's fine if no one calls me. I'm used to it.|誰も呼ばなくても平気です。慣れてるので。" },
  "classic-yuzu": { quiet: "제가 뭐 잘못했습니까? …아무도 말이 없으셔서요. 죄송합니다.|Did I do something wrong? ...It's just so quiet. I'm sorry.|私、何かしましたか？…みなさん静かなので。すみません。", blackout: "죄송합니다! 불 제가 끈 거 아닙니다! 진짜입니다!|I'm sorry! I didn't turn off the lights! Really!|すみません！私が消したんじゃありません！本当です！", voteWrong: "죄송합니다. 죄송합니다. …몇 번을 해야 됩니까.|I'm sorry. I'm sorry. ...How many times do I have to say it?|すみません。すみません。…何回言えばいいですか。", early: "제가 제일 먼저 찾겠습니다! …그럼 잘했다고 해 주십니까?|I'll be the first to find it! ...Will you say well done then?|私が一番に見つけます！…そしたら、ほめてくれますか？", snap: "버리지 마십시오. 저 쓸모 있습니다. 쓸모 있게 하겠습니다!|Please don't throw me away. I'm useful. I'll make myself useful!|捨てないでください。私、役に立ちます。役に立ってみせます！", calm: "…방금 그거 칭찬입니까? 녹음하겠습니다.|...Was that praise? I'm going to record it.|…今の、ほめ言葉ですか？録音します。", focus: "보입니다! 이번엔 사과 안 해도 될 것 같습니다!|I see it! I don't think I'll have to apologize this time!|見えます！今回は謝らなくてよさそうです！", low: "오늘은… 죄송하다는 말밖에 안 나옵니다.|Today... sorry is the only word I have.|今日は…「すみません」しか出てきません。" },
  "space-luna": { quiet: "하암… 이 장면, 꿈에서 봤어요. 지금은 꿈 아니죠?|Yawn... I saw this in a dream. This isn't one, right?|ふぁ…この場面、夢で見ました。今は夢じゃないですよね？", blackout: "어두워졌네요. …제가 눈을 감은 건가요?|It got dark. ...Or did I close my eyes?|暗くなりましたね。…私が目を閉じたんですか？", voteWrong: "꿈이면 좋겠어요. 한 번만 깨워 주세요.|I wish this were a dream. Someone wake me up.|夢ならいいのに。一度だけ起こしてください。", early: "마피아는 꿈속 사람이라고 생각하기로 했어요.|I decided the mafia is only someone in my dream.|マフィアは夢の中の人だと思うことにしました。", snap: "깨고 싶어요. 꼬집어도 안 깨요.|I want to wake up. Pinching doesn't work.|起きたいです。つねっても起きません。", calm: "아… 손이 따뜻하네요. 꿈 아니네요.|Ah... your hand is warm. So it's not a dream.|あ…手があたたかい。夢じゃないんですね。", focus: "어라… 지금은 진짜 같아요. 전부 또렷해요.|Oh... it feels real now. Everything is clear.|あれ…今は本物みたい。全部はっきりしてます。", low: "여기가 관제실이었나요… 꿈이었나요…|Was this the control room... or a dream...|ここは管制室でしたっけ…夢でしたっけ…" },
  "pink-momo": { quiet: "왜 다들 조용하냥? 나 뭐 잘못했냥?|Why is everyone quiet, meow? Did I do something wrong, meow?|なんでみんな静かなのにゃ？私、何かしたにゃ？", blackout: "깜깜하면 내 얼굴이 안 보인다냥! 나 여기 있다냥!|You can't see my face in the dark, meow! I'm over here, meow!|真っ暗だと私の顔が見えないにゃ！ここにいるにゃ！", voteWrong: "나 때문 아니지냥? …나 미워하지 마라냥.|It wasn't my fault, right, meow? ...Don't hate me, meow.|私のせいじゃないにゃ？…嫌いにならないでにゃ。", early: "다들 안녕이다냥! 답장 안 하면 운다냥!|Hi everyone, meow! I'll cry if you don't answer, meow!|みんなおはようにゃ！お返事くれないと泣くにゃ！", snap: "…방금 웃은 거, 누구 목소리야?|...Who was that laughing just now?|…今笑ったの、誰の声？", calm: "…방금 냥 안 붙인 거, 비밀이다냥.|...I forgot to say meow just now. Keep it secret, meow.|…さっき、にゃって言わなかったの、内緒にゃ。", focus: "저 사람만 나를 안 쳐다봤다냥. 수상하다냥!|That one is the only one who didn't look at me, meow. Suspicious, meow!|あの人だけ私を見なかったにゃ。怪しいにゃ！", low: "오늘은 좋아요가 하나도 안 늘었다냥…|Not one new like today, meow...|今日は、いいねが一つも増えないにゃ…" },
  "pink-mochi": { quiet: "나 웃고 있다냥! 진짜로! …진짜로.|I'm smiling, meow! Really! ...Really.|笑ってるにゃ！本当に！…本当に。", blackout: "에헤헤, 하나도 안 무섭다냥. 하나도. 하나도…|Hehe, not scared at all, meow. Not at all. Not at all...|えへへ、ぜんぜん怖くないにゃ。ぜんぜん。ぜんぜん…", voteWrong: "에헤헤… 웃으면 안 되는데 자꾸 웃음이 나온다냥.|Hehe... I shouldn't laugh, but I can't stop, meow.|えへへ…笑っちゃだめなのに、止まらないにゃ。", early: "맛있는 거 먹으면 다 잊는다냥. 잊을 거다냥.|Eat something yummy and forget it all, meow. I will forget, meow.|おいしいもの食べたら全部忘れるにゃ。忘れるんだにゃ。", snap: "…방금 웃은 거, 누구 목소리야?|...Who was that laughing just now?|…今笑ったの、誰の声？", calm: "…방금 냥 안 붙인 거, 비밀이다냥.|...I forgot to say meow just now. Keep it secret, meow.|…さっき、にゃって言わなかったの、内緒にゃ。", focus: "킁, 생선 냄새보다 수상한 냄새다냥!|Sniff, that smells fishier than fish, meow!|くん、魚より怪しいにおいだにゃ！", low: "웃는 거 조금 쉬어도 되냥?|Can I rest from smiling a little, meow?|笑うの、ちょっと休んでもいいにゃ？" },
  "dungeon-nemu": { quiet: "…조용해서 좋다. 이대로 자도 돼?|...Nice and quiet. Can I sleep like this?|…静かでいい。このまま寝てもいい？", blackout: "불? …여기 촛대 네 개. 아까는 다섯이었어. 잊어버려.|Light? ...Four candlesticks here. There were five before. Forget I said that.|明かり？…燭台が四つ。さっきは五つだった。忘れて。", voteWrong: "…이름, 뭐였더라. 그 사람. …몰라. 잊었어.|...What was the name again? That person's. ...I don't know. I forgot.|…名前、なんだっけ。あの人。…知らない。忘れた。", early: "너희 이름? 안 외워. 귀찮아.|Your names? Not learning them. Too much trouble.|あなたたちの名前？覚えない。めんどくさい。", snap: "전부 들려. 어제 것도, 작년 것도. 좀 조용히 해 줘….|I can hear all of it. Yesterday's, last year's. Please, make it quiet...|全部聞こえる。昨日のも、去年のも。ちょっと静かにして…。", calm: "…고마워, 음…. 너. …이름은 알아.|...Thanks, um... you. ...I do know your name.|…ありがとう、えっと…あなた。…名前は、知ってる。", focus: "아까 그 말, 글자 하나까지 달라. …졸린데 귀찮게 하네.|That's not what you said before. One word is off. ...And I was so sleepy.|さっきの言葉と、一文字違う。…眠いのに、めんどくさいな。", low: "하암…. 잊어버리면 편한데. 왜 안 되지.|Yawn... It would be easier to forget. Why can't I?|ふぁ…。忘れたら楽なのに。なんでできないんだろ。" },
  "dungeon-serena": { quiet: "다 기억나. 잊고 싶은 것까지 전부.|I remember everything. Even what I'd rather forget.|全部覚えてる。忘れたいことまで、全部。", blackout: "어둠 속에서는 옛날 일이 더 또렷해져.|In the dark, old things get clearer.|暗闇だと、昔のことがもっとはっきりする。", voteWrong: "이 순간도 평생 기억하겠네. 할 수 없지.|I'll remember this moment forever too. Oh well.|この瞬間も一生覚えてるんだろうな。仕方ない。", early: "네가 3분 전에 어디 있었는지, 나는 평생 기억해.|Where you were three minutes ago, I'll remember all my life.|三分前にあなたがどこにいたか、一生覚えてる。", snap: "너무 많아. 너무 많이 남아 있어.|Too much. There's too much left in here.|多すぎる。残りすぎてる。", calm: "좋은 기억도 하나 남겼어. 방금 거.|I kept one good memory too. That one, just now.|いい記憶もひとつ残した。今のやつ。", focus: "일곱 분 전 네 자리와 지금 말이 달라.|Where you were seven minutes ago doesn't match what you say.|七分前のあなたの場所と、今の話が違う。", low: "전부 기억나. 그만 떠올리고 싶어.|I remember all of it. I want it to stop.|全部覚えてる。もう思い出したくない。" },
  "dungeon-kai": { quiet: "짐 드실 분 없어요? 제가 들게요! 두 개도 돼요!|Anyone need a hand with their bags? I'll carry them! Two is fine!|荷物ありませんか？僕が持ちます！二つでも平気です！", blackout: "괜찮아요! 이 길, 눈 감고도 그릴 수 있어요!|It's fine! I can draw this path with my eyes closed!|大丈夫です！この道、目をつぶっても描けます！", voteWrong: "…보고 있었는데. 분명히 봤는데, 뭔지 몰랐어요.|...I was watching. I saw it. I just didn't know what I saw.|…見てたのに。確かに見たのに、何なのかわかりませんでした。", early: "꼴찌라서 제일 먼저 왔어요! 지도는 벌써 그렸고요!|I'm last place, so I came first! The map's already drawn!|最下位なので一番に来ました！地図はもう描いてあります！", snap: "괜찮아요. 괜찮아요. 괜찮아요. 괜찮… 아니, 안….|I'm fine. I'm fine. I'm fine. I'm... no, I'm not...|大丈夫です。大丈夫です。大丈夫です。大丈…いや、だめ…。", calm: "…고마워요. 조금만, 앉아 있어도 돼요?|...Thank you. Can I sit down, just for a little?|…ありがとうございます。少しだけ、座っててもいいですか？", focus: "어, 이거 아까 그린 거랑 달라요. 여기, 이 사람 자리!|Huh, this doesn't match what I drew before. Here, where this one stood!|あれ、さっき描いたのと違います。ここ、この人の場所！", low: "오늘은 연필이 자꾸 부러지네요. 괜찮아요. 괜찮아요….|My pencil keeps breaking today. It's fine. It's fine...|今日は鉛筆がよく折れますね。大丈夫です。大丈夫…。" },
  "dungeon-miel": { quiet: "조용하면 제가 뭘 잘못했나 싶어요.|When it's quiet, I wonder what I did wrong.|静かだと、私が何か悪いことをしたのかなって。", blackout: "벌받는 건 아니겠죠. …아닐 거예요.|This isn't a punishment, is it? ...It can't be.|罰じゃないですよね。…違いますよね。", voteWrong: "기도가 아니라 제 욕심이었나 봐요. 미안해요.|Maybe it wasn't a prayer, just my own wish. I'm sorry.|祈りじゃなくて、私の欲だったみたいです。ごめんなさい。", early: "기도는 못 빼요. 빼면 누가 다치는 것 같아서요.|I can't skip prayer. It feels like someone gets hurt if I do.|お祈りは抜けません。抜くと誰かが傷つく気がして。", snap: "제가 기도를 빼먹어서예요. 제가, 제가…|It's because I skipped a prayer. It was me, me...|私がお祈りを抜いたからです。私が、私が…", calm: "제 탓이 아니라고… 한 번만 더 말해 주세요.|Tell me it's not my fault... just one more time.|私のせいじゃないって…もう一度だけ言ってください。", focus: "기도에 답이 왔어요. 이번엔 틀리지 않아요.|My prayer was answered. This time I'm not wrong.|祈りに答えが来ました。今度は間違えません。", low: "기도할 말이 떠오르지 않아요.|I can't think of any words to pray.|祈りの言葉が浮かびません。" },
  "pink-kurumi": { quiet: "조용한 날도 적어 둘게. 나중에 보면 귀엽거든.|I'll write down the quiet days, too. They're cute to look back on.|静かな日も書いておくね。後で見るとかわいいから。", blackout: "불 꺼진 시각, 적었어. 봉지 뒤에.|Wrote down when the lights went out. On the back of a wrapper.|明かりが消えた時刻、書いたよ。袋の裏に。", voteWrong: "보내면 안 되는 사람이었어. 날짜, 못 적겠어.|We shouldn't have sent that one away. I can't write the date.|行かせちゃいけない人だった。日付、書けないよ。", early: "오늘 날짜부터 적자. 첫날이잖아.|Let's write today's date first. It's day one.|まず今日の日付を書こう。一日目だもん。", snap: "여기, 원래 이런 색이었어? …나 여기 산 적 없는 것 같아.|Was it always this color here? ...I don't think I ever lived here.|ここ、前からこんな色だった？…私、ここに住んでた気がしない。", calm: "…지금 거, 적어 둘게. 불러 준 시각.|...I'll write that down. The time you called my name.|…今の、書いておくね。呼んでくれた時刻。", focus: "이 날짜랑 네 말이 안 맞아. 봉지는 거짓말 안 해.|This date doesn't match your story. Wrappers don't lie.|この日付、あなたの話と合わない。袋は嘘つかないよ。", low: "주머니가 가벼워. 뭘 두고 온 것 같아.|My pockets feel light. I think I left something behind.|ポケットが軽い。何か置いてきた気がする。" },
  "pink-latte": { quiet: "흥, 심심한 거 아니거든. …가지는 말고.|Hmph, I'm not lonely. ...But don't go.|ふん、寂しいんじゃないから。…行かないでよね。", blackout: "옆에 있어도 돼. 무서워서가 아니라, 네가 무서울까 봐.|You can stay close. Not because I'm scared. Because you are.|隣にいてもいいよ。私じゃなくて、あんたが怖いだろうから。", voteWrong: "정들면 이렇게 된다니까. 그래서 싫다고.|This is what happens when you care. That's why I hate it.|情がわくとこうなるの。だから嫌なんだってば。", early: "마피아보다 정든 사람이 더 무서워.|People I care about scare me more than the mafia.|マフィアより、情がわいた人のほうが怖い。", snap: "여기, 원래 이런 색이었어? …나 여기 산 적 없는 것 같아.|Was it always this color here? ...I don't think I ever lived here.|ここ、前からこんな色だった？…私、ここに住んでた気がしない。", calm: "…가지 말라고 한 적은 없어.|...I never said don't stay.|…いちゃだめなんて、言ってない。", focus: "흥, 네 거짓말 정도는 귀만 세워도 들려.|Hmph, I can hear a lie like yours with one ear up.|ふん、そんなうそ、耳を立てるだけで聞こえるわ。", low: "어차피 다 갈 거잖아. 먼저 가든가.|You'll all leave anyway. Go on, go first.|どうせみんな行くんでしょ。先に行けば。" },
  "pink-sora": { quiet: "부탁할 거 없어멍? 뭐든 할게멍!|Anything you need, woof? I'll do anything, woof!|頼みごとないわん？何でもするわん！", blackout: "손등이 안 보인다멍… 다음에 뭐 하기로 했지?|I can't read my hand, woof... What was I doing next?|手の甲が見えないわん…次、何するんだっけ？", voteWrong: "다들 그러자고 해서… 응이라고 해 버렸다멍.|Everyone said so, and I just said okay, woof...|みんながそう言うから…うんって言っちゃったわん。", early: "할 일 적어 왔다멍! 하나, 마피아 찾기!|I wrote a to-do list, woof! Number one: find the mafia!|やること書いてきたわん！一つ、マフィアを探す！", snap: "다들 유리 너머에 있는 것 같아. 부르는데 소리가 안 나가.|It's like everyone is behind glass. I call, but no sound comes out.|みんなガラスの向こうにいるみたい。呼んでるのに、声が出ない。", calm: "돌아왔다멍. 부탁, 다시 받는다멍!|I'm back, woof. Taking requests again, woof!|戻ったわん。頼みごと、また受けるわん！", focus: "냄새 찾았다멍! 이건 부탁 안 받아도 한다멍!|Found the scent, woof! I'm doing this one without being asked, woof!|においを見つけたわん！これは頼まれなくてもやるわん！", low: "오늘은 아무도 안 부른다멍…|No one is calling me today, woof...|今日は、誰も呼んでくれないわん…" },
  "pink-pudding": { quiet: "다들 어디야멍? 안 보이면 숨이 좀 막혀…|Where is everyone, woof? I can't breathe well alone...|みんなどこわん？見えないと、ちょっと息が苦しい…", blackout: "나 버리고 간 거 아니지멍? 그렇지?|You didn't leave me, right, woof? Right?|置いていったんじゃないわんよね？ね？", voteWrong: "한 명 줄었어… 또 한 명 줄었어멍.|One less... one less of us again, woof.|一人減った…また一人減ったわん。", early: "냄새로 안다멍. 우리 편 냄새.|I can tell by smell, woof. The smell of our side.|においで分かるわん。味方のにおい。", snap: "다들 유리 너머에 있는 것 같아. 부르는데 소리가 안 나가.|It's like everyone is behind glass. I call, but no sound comes out.|みんなガラスの向こうにいるみたい。呼んでるのに、声が出ない。", calm: "돌아왔다멍. 돌아왔다멍!|You came back, woof. You came back!|帰ってきたわん。帰ってきたわん！", focus: "냄새 찾았다멍! 이쪽이다멍!|Found the scent, woof! This way, woof!|においを見つけたわん！こっちだわん！", low: "꼬리가 안 흔들린다멍…|My tail won't wag, woof...|しっぽが動かないわん…" },
  "horror-sayo": { quiet: "좋은 아침입니다. …아, 대답은 안 하셔도 돼요.|Good morning. ...Oh, you don't have to answer.|おはようございます。…あ、お返事はなくても大丈夫です。", blackout: "발밑 조심하세요. 저는 어두운 데 익숙하니까, 먼저 걸을게요.|Mind your step. I'm used to the dark, so I'll walk ahead.|足もとに気をつけて。私は暗い所に慣れていますから、先に歩きますね。", voteWrong: "의자가 하나 남았네요. …찻잔은 그대로 둘게요.|One chair is left over. ...I'll leave the cup where it is.|椅子が一つ余りましたね。…カップはそのままにしておきます。", early: "모두 몇 분이시죠? 차를 내려면 세어 둬야 해서요.|How many are we? I need to know, for the tea.|みなさん、何名様ですか？お茶を出すのに、数えておかないと。", snap: "들리세요? 제 목소리, 들리세요? …아무나요.|Can you hear me? Can you hear my voice? ...Anyone.|聞こえますか？私の声、聞こえますか？…誰でもいいんです。", calm: "…방금, 대답해 주신 거죠? 저한테.|...You answered just now, didn't you? Me.|…今、返事してくださったんですよね？私に。", focus: "찻잔이 하나 식었네요. 그 자리에 있던 사람이에요.|One cup has gone cold. It's whoever was sitting there.|カップが一つ冷めていますね。その席にいた人です。", low: "오늘은 인사를, 속으로만 할게요.|Today I'll keep my greetings to myself.|今日は挨拶を、心の中だけにしますね。" },
  "dev-pi": { quiet: "커피 일곱 잔째. 이제 맛도 안 나 ㅋㅋ|Cup number seven. I can't even taste it lol|コーヒー七杯目。もう味しないｗ", blackout: "불 꺼지니까 갑자기 졸리네. 나 언제 잤더라.|Lights off and now I'm sleepy. When did I last sleep?|暗くなったら急に眠い。最後に寝たのいつだっけ。", voteWrong: "되돌리기가 안 되네… 이런 건 왜 안 되지.|There's no undo... why is there no undo for this?|元に戻せない…なんでこれは戻せないんだろ。", early: "마피아는 버그야. 버그는 잡을 때까지 못 자.|The mafia is a bug. I can't sleep until it's fixed.|マフィアはバグ。直すまで寝られない。", snap: "안 꺼져. 머리가 안 꺼져. 전원 어딨어.|It won't shut down. My head won't shut down. Where's the switch.|切れない。頭の電源が切れない。スイッチどこ。", calm: "…잠깐 눈 붙였다. 세상 조용하네.|...Closed my eyes for a second. So quiet.|…ちょっと目を閉じた。世界が静かだ。", focus: "떴다! 재현됐어! 이거 무조건 잡는다!|There! Reproduced it! I'm definitely catching this!|出た！再現した！これ絶対つかまえる！", low: "커피 여섯 잔째인데 아무 맛도 안 나.|Sixth coffee and I can't taste a thing.|コーヒー六杯目なのに、何の味もしない。" },
  "extra-mina": { quiet: "…음, 말하려고 했는데. 그림으로 그릴게.|...Mm, I was going to say it. I'll draw it instead.|…ん、言おうとしたけど。絵にする。", blackout: "…까만색만 남았어.|...Only black is left.|…黒だけ残った。", voteWrong: "…그 사람 색, 이제 못 쓰겠어.|...I can't use their color anymore.|…あの人の色、もう使えない。", early: "…본 건 그렸어. 말은 못 해도.|...I drew what I saw. Even if I can't say it.|…見たものは描いた。言えなくても。", snap: "…종이가 까매. 전부 까매.|...The paper is black. All black.|…紙が真っ黒。全部、真っ黒。", calm: "…고마워. …말했다, 나.|...Thank you. ...I said it. Me.|…ありがとう。…言えた、私。", focus: "…그림이 맞춰졌어. 이 사람.|...The picture came together. This person.|…絵がそろった。この人。", low: "…색이 안 보여.|...I can't see the colours.|…色が見えない。" },
  "space-nova": { quiet: "계속 움직여야 해. 멈추면 그 소리가 들려.|Gotta keep moving. When I stop, I hear that sound.|動き続けなきゃ。止まると、あの音が聞こえる。", blackout: "앗, 이 어둠 싫어. 그날이랑 똑같아.|Oops, I hate this dark. It's just like that day.|あっ、この暗さ嫌い。あの日と同じだ。", voteWrong: "브레이크를 밟았어야 했는데. 이번에도.|I should have hit the brakes. This time too.|ブレーキを踏むべきだった。今回も。", early: "남이 모는 건 못 믿어. 내가 몰던 건 떨어졌거든.|I can't trust other drivers. The one I flew went down.|人の運転は信じられない。私が操縦したのは落ちたから。", snap: "올라가, 올라가, 올라가라고! …아. 땅이네.|Pull up, pull up, pull up! ...Oh. I'm on the ground.|上がれ、上がれ、上がれって！…あ。地面だ。", calm: "착륙 완료. …잡아 줘서 고마워.|Landed. ...Thanks for holding on to me.|着陸完了。…つかまえてくれてありがとう。", focus: "계기판 정상, 시야 정상! 잡으러 간다!|Gauges fine, view clear! Going in!|計器よし、視界よし！つかまえに行く！", low: "고도가 자꾸 떨어져. 땅에 있는데도.|I keep losing altitude. Even on the ground.|高度がどんどん下がる。地面にいるのに。" },
  "cyber-mei": { quiet: "다들 괜찮아? 대답 안 한 사람, 셋이야.|Is everyone okay? Three of you haven't answered.|みんな大丈夫？返事してない人、三人いるよ。", blackout: "움직이지 마. 내가 갈게. 다친 사람 먼저 말해.|Don't move. I'll come to you. If you're hurt, speak first.|動かないで。私が行くから。けがした人から言って。", voteWrong: "사탕, 하나 남았어. 그 사람 주려던 건데.|I have one candy left. I was saving it for them.|飴、一つ残ってる。あの人にあげるつもりだったのに。", early: "아픈 데 있으면 숨기지 마. 다 보여.|Don't hide it if you're hurt. I can tell.|痛いところがあったら隠さないで。全部わかるから。", snap: "괜찮아? 괜찮아? 괜찮아? …아무도 나한텐 안 묻네.|Are you okay? Are you okay? Are you okay? ...No one ever asks me.|大丈夫？大丈夫？大丈夫？…誰も、私には聞かないんだね。", calm: "…물어봐 줘서 고마워. 조금, 안 괜찮았어.|...Thanks for asking. I wasn't quite okay.|…聞いてくれてありがとう。ちょっと、大丈夫じゃなかった。", focus: "손 씻은 냄새가 나. 피를 지운 거야.|I smell freshly washed hands. That's blood being cleaned off.|手を洗ったにおいがする。血を落としたんだ。", low: "오늘은 사탕이 빈 껍질뿐이야.|All I have today are empty wrappers.|今日は、飴の包み紙しかないや。" },
  "cyber-yuki": { quiet: "에, 그게… 아까 제 말투 이상했죠? 이상했죠…|Um... was I being weird earlier? I was, wasn't I...|え、えっと…さっきの私、変でしたよね？変でしたよね…", blackout: "안 보이니까 말하기가 좀 쉽네요…|It's a little easier to talk when no one can see me...|見えないと、少し話しやすいです…", voteWrong: "다들 저 때문이라고 생각하겠죠… 저도 그래요.|You all think it's my fault... so do I.|みんな私のせいだと思ってますよね…私もです。", early: "기계는 저를 안 쳐다봐서 좋아요…|I like machines. They don't look at me...|機械は私を見ないから好きです…", snap: "보지 마세요. 다들 저만 보고 있잖아요. 보지 마세요.|Don't look. Everyone is looking at me. Please don't look.|見ないでください。みんな私を見てる。見ないでください。", calm: "저, 저기… 말 걸어 줘서, 좋았어요.|U-um... I was happy you talked to me.|あ、あの…話しかけてくれて、うれしかったです。", focus: "이, 이거… 제가 고칠 수 있어요. 누군지 알겠어요.|I-I can fix this... I think I know who it is.|こ、これ…私、直せます。誰か分かりました。", low: "아까 그 말, 하지 말걸 그랬어요…|I shouldn't have said that earlier...|さっきの言葉、言わなきゃよかった…" },
  "extra-eri": { quiet: "우연이 세 번이면 우연이 아니야. 이건 네 번째고.|Three coincidences aren't a coincidence. This is the fourth.|偶然が三回なら偶然じゃない。これは四回目。", blackout: "이 정전, 이틀 전에 적어 둔 거랑 이어져.|This blackout connects to what I wrote two days ago.|この停電、二日前のメモとつながる。", voteWrong: "벽에 붙인 실, 전부 다시 이어야겠네.|I have to redo every thread on my wall.|壁の糸、全部つなぎ直しだ。", early: "제보는 조각이야. 맞추면 얼굴이 나와.|Tips are pieces. Put them together and a face appears.|目撃情報はかけら。合わせると顔が出る。", snap: "전부 이어져 있어. 정전도, 버스도, 너도. 너도!|It's all connected. The blackout, the bus, you. You too!|全部つながってる。停電も、バスも、君も。君も！", calm: "…실이 하나 끊어졌네. 시원하다.|...One thread snapped. That feels good.|…糸が一本切れた。すっきりした。", focus: "이어졌다. 전부 이어졌어. 특종이야.|It connects. It all connects. This is a scoop.|つながった。全部つながった。特ダネだ。", low: "빈 종이야. 쓸 이야기가 없어.|A blank page. There's no story to write.|白紙だ。書く話がない。" },
  "extra-karin": { quiet: "있잖아, 아무 말이나 해 줘. 조용하면 옛날 생각 나서.|Hey, say anything. When it's quiet I think of the past.|ねえ、何か話して。静かだと昔のこと思い出すから。", blackout: "나 계속 떠들게. 내 목소리 들리면 살아 있는 거다~?|I'll keep talking. If you hear me, I'm alive, okay~?|ずっとしゃべってるね。声が聞こえたら生きてるってことで〜", voteWrong: "…어쩌지. 할 말이 없네. 처음이야.|...Oh no. I have nothing to say. That's a first.|…どうしよう。言葉が出ない。初めてだ。", early: "있잖아, 마피아도 심심해서 그러는 거 아닐까~?|You know, maybe the mafia is just bored~?|ねえねえ、マフィアも退屈なだけじゃない〜？", snap: "말해! 아무 말이나! 조용히 하지 마!|Talk! Say anything! Don't go quiet!|しゃべって！何でもいいから！黙らないで！", calm: "응. 조용해도, 네가 있으니까 괜찮네.|Yeah. Even when it's quiet, it's okay with you here.|うん。静かでも、あなたがいるから平気。", focus: "잠깐, 나 방금 엄청난 거 알아 버렸어~!|Wait, I just figured out something huge~!|待って、私いますごいこと分かっちゃった〜！", low: "나 오늘 말 별로 없지? …이상하지?|I'm not talking much today, am I? ...Odd, right?|今日の私、あんまりしゃべらないよね？…変だよね？" },
  "horror-towa": { quiet: "조용한 객석은 질색이야. 누구라도 떠들어 봐.|I can't stand a silent audience. Somebody, say something.|静かな客席は大嫌い。誰でもいいから騒いでよ。", blackout: "조명이 꺼졌네. 다음 곡이 없으면, 나 먼저 갈게.|The lights are out. If there's no next song, I'm leaving first.|照明が落ちたね。次の曲がないなら、先に帰るから。", voteWrong: "내가 먼저 떠났어야 했는데. 이런 걸 보기 전에.|I should have left first. Before I had to see this.|先に去るべきだった。こんなの見る前に。", early: "나는 짐 안 풀어. 정들기 전에 끝내자.|I'm not unpacking. Let's finish before we get attached.|荷物は解かない。情がわく前に終わらせよう。", snap: "잡지 마. 나 먼저 갈 거야. …왜 아무도 안 잡아.|Don't stop me. I'm leaving first. ...Why is no one stopping me?|止めないで。先に行くから。…なんで誰も止めないの。", calm: "…한 곡만 더 부르고 갈게. 앙코르니까.|...One more song before I go. It's an encore.|…あと一曲だけ歌ってから行く。アンコールだから。", focus: "저 목소리, 반음 떨렸어. 거짓말은 음이 흔들리거든.|That voice slipped half a note. Lies never hold their pitch.|あの声、半音ずれた。嘘は音が揺れるの。", low: "마지막 소절이 안 나와. 늘 거기서 막혀.|The last line won't come. I always get stuck there.|最後の一節が出てこない。いつもそこで詰まる。" },
  "classic-hanbyeol": { quiet: "사흘째 못 잤어. 이것만 풀면 잘 수 있을 것 같은데.|Haven't slept in three days. I will, once I solve this.|三日寝てない。これさえ解けば眠れそうなんだけど。", blackout: "눈 감은 거랑 똑같네. 어차피 못 자지만.|Same as closing my eyes. Not that I can sleep.|目を閉じたのと同じだね。どうせ眠れないけど。", voteWrong: "아니었어… 오늘 밤도 못 자겠다.|Wrong one... no sleep tonight either.|違った…今夜も眠れないな。", early: "핏자국 하나면 사흘은 버텨.|One bloodstain keeps me going for three days.|血の跡ひとつで三日はもつ。", snap: "찾았어, 찾았어, 분명히 여기, 여기라니까!|Found it, found it, right here, it's here I'm telling you!|見つけた、見つけた、絶対ここ、ここだってば！", calm: "…나 몇 분 잤어? 잔 거 맞지?|...How long did I sleep? I slept, right?|…私、何分寝てた？寝てたよね？", focus: "왔다, 이 느낌! 머릿속이 번쩍해!|Here it comes, this feeling! My head just lit up!|来た、この感じ！頭の中がぱっと明るい！", low: "방금 내가 뭐라고 했지? 잠깐 끊겼어.|What did I just say? I blanked out.|今、私なんて言った？一瞬とんでた。" },
  "classic-seoyun": { quiet: "가스, 창문, 문. 가스, 창문, 문. …됐어요. 아마도요.|Gas, windows, door. Gas, windows, door. ...Done. I think.|ガス、窓、ドア。ガス、窓、ドア。…よし。たぶん。", blackout: "기록은 불이 꺼져도 남아요. 그것만 믿을래요.|Records stay even when the lights go. That's all I'll trust.|記録は明かりが消えても残ります。それだけ信じます。", voteWrong: "제가 틀렸어요. 처음부터 다시 읽을게요. 처음부터요.|I was wrong. I will read it all again. From the start.|私が間違えました。最初から読み直します。最初から。", early: "기록은 거짓말을 안 해요. 사람은 하지만요.|Records don't lie. People do.|記録はうそをつきません。人はつきますけど。", snap: "다시. 처음부터 다시. 하나라도 빠지면 안 돼요. 다시.|Again. From the start, again. I can't miss a single one. Again.|もう一度。最初からもう一度。一つでも抜けたらだめ。もう一度。", calm: "…고마워요. 이제 안 세어도 될 것 같아요.|...Thank you. I think I can stop counting now.|…ありがとう。もう数えなくてもよさそうです。", focus: "보여요. 이 시간, 이 자리. 빈칸이 하나뿐이에요.|I see it. This time, this place. Only one blank left.|見えます。この時間、この場所。空欄は一つだけです。", low: "세어 봐도 숫자가 눈에 안 들어와요.|I keep counting, but the numbers won't stick.|数えても、数字が頭に入りません。" },
  "classic-yuna": { quiet: "저는 듣는 게 편해요. 제 얘기는… 어떻게 하는 거였더라.|I like listening. Talking about me... how did that go again?|聞くほうが楽です。自分の話って…どうするんでしたっけ。", blackout: "무서우면 말해 주세요. 저도 말해 볼게요. …무서워요.|Tell me if you're scared. I'll try too. ...I'm scared.|怖かったら言ってください。私も言ってみます。…怖いです。", voteWrong: "그 사람 말, 끝까지 들어 줄걸.|I wish I had let them finish talking.|あの人の話、最後まで聞けばよかった。", early: "마피아도 누가 얘기를 들어 줬다면 달랐을까요.|If someone had listened to the mafia, would it be different?|マフィアも、誰かが話を聞いていたら違ったんでしょうか。", snap: "더는 못 듣겠어요. 귀가 꽉 찼어요.|I can't listen anymore. My ears are full.|もう聞けません。耳がいっぱいです。", calm: "제 얘기를 들어 줬네요. 이상한 기분이에요.|You listened to me. It's a strange feeling.|私の話を聞いてくれたんですね。不思議な気持ちです。", focus: "방금 그 말, 들렸어요. 숨긴 게 있는 목소리였어요.|I heard that just now. That voice was hiding something.|今の言葉、聞こえました。何か隠している声でした。", low: "미안해요. 오늘은 고개만 끄덕일게요.|I'm sorry. Today I'll only nod.|ごめんなさい。今日はうなずくだけにします。" },
  "horror-lea": { quiet: "저번에도 나만 살았어. 이번엔 아니야.|Last time only I survived. Not this time.|前も私だけ生き残った。今度は違う。", blackout: "쉿. 이 어둠, 내가 아는 어둠이야.|Shh. I know this kind of dark.|しっ。この暗さは、知ってる暗さだ。", voteWrong: "왜 늘 나 말고 다른 사람이야.|Why is it always someone else and not me?|なんでいつも、私じゃなくて他の人なの。", early: "마피아는 하나만 기억하겠지. 나는 전부 기억해.|The mafia remembers one. I remember all of them.|マフィアは一人しか覚えてない。私は全員覚えてる。", snap: "이번엔 나라고! 왜 맨날 나만 남겨!|It should be me this time! Why am I always left behind!|今度は私でしょ！なんでいつも私だけ残すの！", calm: "…살아 있으라고? 알았어. 부탁이라면.|...Stay alive, you say? Okay. If you're asking.|…生きてろって？わかった。頼まれたなら。", focus: "이 냄새 알아. 그날이랑 똑같아. 놓치지 않아.|I know this smell. Same as that day. I won't lose it.|このにおい知ってる。あの日と同じ。逃がさない。", low: "또 나만 멀쩡하네.|I'm the only one unhurt. Again.|また私だけ無事か。" },
  "horror-eve": { quiet: "…가끔, 내가 나를 뒤에서 보고 있는 것 같아.|...Sometimes it feels like I am watching myself from behind.|…ときどき、自分を後ろから見ている気がする。", blackout: "…어두우면 편해. 내가 안 보이니까.|...The dark is easy. I can't see myself.|…暗いと楽。自分が見えないから。", voteWrong: "…방금 그 말, 정말 내가 했어?|...Did I really say that just now?|…今の言葉、本当に私が言ったの？", early: "교회에 있으면 내 몸으로 돌아오는 것 같아.|In the church, I feel like I'm back in my own body.|教会にいると、自分の体に戻れる気がする。", snap: "…내 손이, 내 손 같지 않아.|...My hands don't feel like mine.|…私の手が、私の手じゃないみたい。", calm: "…네 목소리 들렸어. 나, 여기 있구나.|...I heard your voice. I'm here, aren't I.|…あなたの声が聞こえた。私、ここにいるんだね。", focus: "…이상해. 지금은 다 선명하게 보여.|...Strange. Everything looks sharp right now.|…変なの。今は全部はっきり見える。", low: "…누가 말하는데, 물속에서 듣는 것 같아.|...Someone's talking, but it sounds underwater.|…誰か話してるけど、水の中で聞いてるみたい。" },
  "horror-mori": { quiet: "저, 저기… 심장이 너무 빨라요. 금방 괜찮아져요.|U-um... my heart is racing. It passes soon.|あ、あの…心臓が速くて。すぐ収まります。", blackout: "넷 세고 들이쉬고… 넷 세고 내쉬고… 네, 할 수 있어요.|In for four... out for four... yes, I can do this.|四つ数えて吸って…四つ数えて吐いて…はい、できます。", voteWrong: "손이 차가워요… 잠깐만, 잠깐만 앉을게요.|My hands are cold... let me sit, just for a moment.|手が冷たい…ちょっとだけ、ちょっとだけ座ります。", early: "불만 켜져 있으면 저는 괜찮아요. 불만요.|As long as the lights are on, I'm okay. Only the lights.|明かりさえついていれば平気です。明かりさえ。", snap: "수, 숨이… 다, 다리가 안 움직여요…|I c-can't breathe... my l-legs won't move...|い、息が…あ、足が動きません…", calm: "같이 세 줘서 고마워요. 같이 세니까 되네요.|Thank you for counting with me. It works with two.|一緒に数えてくれてありがとう。二人だとできました。", focus: "이, 이상해요. 안 떨려요. 지금은 보여요.|S-strange. I'm not shaking. I can see now.|へ、変です。震えません。今は見えます。", low: "초가 자꾸 작아져요. 저도요.|The candle keeps shrinking. So do I.|ろうそくがどんどん小さくなります。私も。" },
  "pirate-marie": { quiet: "조용하면 재미없지! 누가 노래라도 불러 봐!|Quiet's no fun! Somebody sing something!|静かなのはつまらない！誰か歌でも歌って！", blackout: "불이 꺼져도 배는 간다! 앞은 안 보이지만!|Lights out, but the ship sails on! Can't see a thing, though!|明かりが消えても船は進む！前は見えないけど！", voteWrong: "…내 육감이 틀리다니. 하하. …하하하.|...My gut was wrong. Haha. ...Hahaha.|…私の勘が外れるなんて。ははっ。…はははっ。", early: "멈춰 서서 생각하면 무서워져. 그러니까 뛰자!|If I stop to think, I get scared. So let's run!|立ち止まって考えると怖くなる。だから走ろう！", snap: "전속력! 전속력이라니까! 멈추지 마! 멈추면 가라앉아!|Full speed! I said full speed! Don't stop! We sink if we stop!|全速力！全速力だってば！止まるな！止まったら沈む！", calm: "…닻 내렸다. 후, 잠깐 쉬자.|...Anchor's down. Phew, let's rest a bit.|…錨を下ろした。ふう、少し休もう。", focus: "이 냄새야. 보물이든 도둑이든, 이 앞에 있어!|That smell. Treasure or thief, it's right ahead!|このにおいだ。宝でも泥棒でも、この先にいる！", low: "바람이 안 부네. 돛이 다 늘어졌어.|No wind today. The sails are all slack.|風が吹かない。帆がすっかりたるんでる。" },
  "pirate-coral": { quiet: "지금 기분이요? …동풍, 약하게.|How do I feel? ...East wind, light.|今の気分ですか？…東風、弱め。", blackout: "별이 안 보이면, 시계로 갑니다.|When I can't see the stars, I go by the clock.|星が見えないなら、時計で進みます。", voteWrong: "항로를 잘못 읽었습니다. …비가 오네요.|I misread the course. ...It's raining.|航路を読み違えました。…雨ですね。", early: "화난 건지 슬픈 건지, 가끔 저도 모르겠습니다.|Angry or sad, sometimes even I can't tell.|怒っているのか悲しいのか、時々自分でもわかりません。", snap: "안개. 안개입니다. 아무것도, 말할 수 없습니다.|Fog. It's fog. I can't say anything.|霧。霧です。何も、言えません。", calm: "…개었습니다. 고맙습니다.|...It has cleared up. Thank you.|…晴れました。ありがとうございます。", focus: "시각이 어긋납니다. 이 사람만, 물때가 다릅니다.|The times don't fit. Only this one is on a different tide.|時刻がずれています。この人だけ、潮が違います。", low: "바람이 없습니다. 기분도, 아마 그렇습니다.|There is no wind. My mood is probably the same.|風がありません。気分も、たぶんそうです。" },
  "pirate-isla": { quiet: "할 일이 없네요? 그럼 밧줄이나 다시 감을게요!|Nothing to do? Then I'll coil the ropes again!|やることないですね？じゃあロープを巻き直します！", blackout: "초, 성냥, 여분의 초! 다 챙겨 뒀어요!|Candles, matches, spare candles! I packed them all!|ろうそく、マッチ、予備のろうそく！全部そろえてます！", voteWrong: "제가 점검을 빼먹어서 그래요. 목록에 넣을게요.|I skipped a check, that's why. I'll add it to the list.|私が点検を抜かしたせいです。リストに足します。", early: "구멍은 꼭 안 본 곳에서 나요. 다 봐야 해요!|Leaks always start where you didn't look. Check it all!|穴は必ず、見なかった所に開くんです。全部見ないと！", snap: "못, 망치, 못, 망치, 못… 하나가 모자라요. 하나가!|Nail, hammer, nail, hammer, nail... One's missing. One!|釘、金づち、釘、金づち、釘…一本足りない。一本！", calm: "…네네, 앉을게요. 앉아 있어도 배는 안 가라앉네요.|...Right, I'll sit. The ship floats even when I sit down.|…はいはい、座ります。座ってても船は沈みませんね。", focus: "여기예요! 물 새는 데를 찾았어요!|Here! I found the leak!|ここです！水もれを見つけました！", low: "할 일이 이렇게 많은데, 손이 안 움직여요.|There's so much to do, but my hands won't move.|やることはこんなに多いのに、手が動きません。" },
  "horror-ren": { quiet: "빈 의자에 담요를 덮어 뒀어. 추울까 봐.|I put a blanket on the empty chair. In case it's cold.|空いた椅子に毛布をかけておいた。寒いといけないから。", blackout: "불이 꺼지면, 다들 있는 것 같아서 좋아.|I like it when the lights go out. It feels like everyone's here.|明かりが消えると、みんないるみたいで好きだ。", voteWrong: "알고 있었는데. 말하는 게, 또 늦었어.|I knew. I was late to say it. Again.|わかってたのに。言うのが、また遅れた。", early: "말해 버리면 끝나는 일도 있어. 그래서 아직 안 했어.|Some things end once you say them. So I haven't yet.|言ってしまうと終わることもある。だからまだ言ってない。", snap: "조금만 더. 아직 말하지 마. 조금만 더 있게 해 줘.|A little longer. Don't say it yet. Let me stay a little longer.|もう少し。まだ言わないで。もう少しだけ、いさせて。", calm: "…차, 식었네. 다시 끓일게.|...The tea's gone cold. I'll make more.|…お茶、冷めたね。いれ直すよ。", focus: "이번에는 제때 말할게. 저 사람이야.|This time I'll say it in time. It's that one.|今度は間に合うように言うよ。あの人だ。", low: "대답할 말은 있는데, 목소리가 멀어.|I have an answer, but my voice feels far away.|返す言葉はあるのに、声が遠い。" },
  "pink-yume": { quiet: "조명 꺼진 것 같아. 누가 이름 좀 불러 줘!|It feels like the lights went off. Somebody call my name!|照明が消えたみたい。誰か名前呼んで！", blackout: "무대 뒤도 이래. 깜깜하고, 아무도 없고.|Backstage is like this, too. Dark, with no one around.|舞台裏もこんな感じ。真っ暗で、誰もいなくて。", voteWrong: "그 사람, 내 노래 들어 줬는데.|That one used to listen to my songs.|あの人、私の歌、聴いてくれてたのに。", early: "편지는 전부 읽어! 답장은… 음, 오면 할게!|I read every letter! And I'll reply... well, once one comes!|お手紙は全部読むよ！お返事は…うん、来たらするね！", snap: "…저기, 화면 밖에 있는 거 맞지? 나 말이야.|...Hey, I'm on this side of the screen, right? Me, I mean.|…ねえ、画面の外にいるんだよね？私のことだよ。", calm: "…지금 불러 준 이름, 한 번만 더.|...The name you just called. Say it once more.|…今呼んでくれた名前、もう一回だけ。", focus: "다들 웃는데 혼자 박자가 늦어. 저 사람이야☆|Everyone's smiling, but one is off the beat. That's the one☆|みんな笑ってるのに、一人だけ拍がずれてる。あの人だよ☆", low: "오늘 객석은, 텅 비었네.|The seats are all empty today.|今日の客席は、からっぽだね。" },
  "cyber-jin": { quiet: "하인. 사야카. 톰…. 아니, 혼잣말이다.|Hein. Sayaka. Tom... No, just talking to myself.|ハイン。サヤカ。トム…。いや、独り言だ。", blackout: "불이 꺼져도 이름은 안 지워져. 외우고 있으니까.|Names don't vanish in the dark. I've memorized them.|明かりが消えても名前は消えない。覚えているからな。", voteWrong: "또 하나 늘었군. 외워야 할 이름이.|One more, then. Another name to remember.|また一つ増えたな。覚える名前が。", early: "할 말이 있었는데. …아니다. 기록부터 보자.|There was something I meant to say. ...Never mind. Records first.|言うことがあったんだが。…いや、記録から見よう。", snap: "…말했어야 했다. 그때. 그때 말했어야 했어.|...I should have said it. Back then. I should have said it.|…言うべきだった。あの時。あの時、言うべきだった。", calm: "…괜찮다. 네 이름, 안 잊어버렸으니까.|...I'm all right. I haven't forgotten your name.|…大丈夫だ。お前の名前、忘れてないから。", focus: "하나 건너뛰었군. 그 시각에 있던 사람이, 하나 더 있다.|You skipped one. There was one more person there at that time.|一人飛ばしたな。その時刻にいた人間が、もう一人いる。", low: "계단이 오늘따라 길다.|The stairs feel long today.|今日はやけに階段が長い。" },
  "dungeon-saya": { quiet: "다들 웃고 있어? 그럼 됐어. 나도 웃을게.|Is everyone smiling? Good. Then I'll smile, too.|みんな笑ってる？ならいい。私も笑うね。", blackout: "내 뒤에 있어. …어두우면 얼굴이 안 보여서, 좋네.|Stay behind me. ...The dark hides faces. That's nice.|私の後ろにいて。…暗いと顔が見えなくて、いいね。", voteWrong: "1위라도 틀려. …틀릴 때는, 어떤 얼굴을 하더라.|Even number one gets it wrong. ...What face do people make then?|一位でも間違えるよ。…間違えた時って、どんな顔するんだっけ。", early: "처음 온 사람? 괜찮아. 나도 예전에는 꼴찌였어.|New here? It's all right. I used to be in last place, too.|はじめての人？大丈夫。私も昔は最下位だったよ。", snap: "잠깐. 지금 내 얼굴, 이상하지 않아? 이상하지 않지?|Wait. Is my face strange right now? It isn't strange, is it?|待って。今の私の顔、変じゃない？変じゃないよね？", calm: "…응. 이제 괜찮아. 이 얼굴, 맞지.|...Yes. I'm all right now. This is the right face, isn't it?|…うん。もう平気。この顔で、合ってるよね。", focus: "웃는 모양이 조금 달라. 그런 건, 내가 잘 알아.|That smile is shaped a little wrong. I know about such things.|笑い方が少し違う。そういうのは、私がよく知ってる。", low: "오늘은 거울을 못 봤어. 그래서 그래.|I haven't seen a mirror today. That's all it is.|今日は鏡を見てないの。それだけ。" },
  "extra-coco": { quiet: "띵동~ 별로 안 반가운 사람 왔습니다 ㅋㅋ|Ding dong~ it's the one nobody ordered lol|ピンポーン〜誰も頼んでない人でーすｗ", blackout: "나 원래 이래. 불도 나 보고 꺼졌나 봐 ㅋㅋ|That's me. Even the lights gave up on me lol|私っていつもこう。電気も私を見て消えたのかもｗ", voteWrong: "ㅋㅋ 역시 나 믿으면 안 된다니까. …미안.|lol told you not to trust me. ...Sorry.|ｗ だから私を信じちゃだめだって。…ごめん。", early: "마피아도 나는 안 노리더라. 인기 없어서 ㅋㅋ|Even the mafia won't pick me. Not popular enough lol|マフィアも私は狙わないんだよね。人気ないからｗ", snap: "ㅋㅋㅋㅋㅋ 안 웃겨. 하나도 안 웃겨.|lololol it's not funny. It's not funny at all.|ｗｗｗｗ 笑えない。ぜんぜん笑えない。", calm: "…나한테 고맙다고 한 거야? 잘못 온 배달 아니지?|...You're thanking me? Not the wrong delivery?|…私にありがとうって？配達まちがいじゃないよね？", focus: "어? 이거 진짜 나만 본 거야? 대박.|Huh? Am I really the only one who saw this? Wow.|え？これ見たの、ほんとに私だけ？やば。", low: "배달할 힘도 없어 ㅋㅋ… 진짜로.|No strength left to deliver lol... for real.|配達する力もないｗ…本当に。" },
  "pirate-shiori": { quiet: "조용하네요. 편지 쓰기 좋은 밤이에요.|It's quiet. A good night for writing letters.|静かですね。手紙を書くのにいい夜です。", blackout: "어두우면 글씨가 안 보여요. …다행이에요.|I can't see my writing in the dark. ...What a relief.|暗いと字が見えません。…よかった。", voteWrong: "미안합니다. 미안합니다로 시작해야 하는데, 받을 사람이 없네요.|I'm sorry. It should begin with that, but no one is left to read it.|ごめんなさい。そう書き出したいのに、受け取る人がいません。", early: "기록은 제가 할게요. 하나라도 빠지면… 또 제 잘못이니까요.|I'll keep the records. If one is missing... it's my fault again.|記録は私がします。一つでも抜けたら…また私のせいですから。", snap: "미안합니다. 미안합니다. 미안합니다. 미안합니다.|I'm sorry. I'm sorry. I'm sorry. I'm sorry.|ごめんなさい。ごめんなさい。ごめんなさい。ごめんなさい。", calm: "…처음으로, 받는 사람 이름을 썼어요.|...For the first time, I wrote down a name to send it to.|…初めて、宛名を書きました。", focus: "항로가 이어졌어요. 이 사람만 바다를 건넜네요.|The route connects. Only this person crossed the sea.|航路がつながりました。この人だけ海を渡っています。", low: "미안합니다. …누구한테 쓰는지도 모르겠어요.|I'm sorry. ...I don't even know whom I'm writing to.|ごめんなさい。…誰に書いているのかも分かりません。" },
  "pirate-nagi": { quiet: "하하, 평화롭군! …누가 말 좀 해 봐.|Haha, how peaceful! ...Somebody say something.|ははっ、平和だな！…誰か何か言ってくれ。", blackout: "등불. 등불 어딨어. 하나만 켜자. 딱 하나만.|A lamp. Where's a lamp. Just light one. Only one.|灯り。灯りはどこだ。一つだけつけよう。一つだけ。", voteWrong: "내가 봤다니까! …봤다고 했잖아. 봤다고…|I told you I saw it! ...I said I saw it. I said...|見たって言っただろ！…見たって。見たって…", early: "폭풍도 내 앞에선 비켜 가! 백 번쯤 겪어 봤지!|Even storms step aside for me! I've been through a hundred!|嵐だって俺の前ではよけていくさ！百回はくぐったからな！", snap: "오지 마. 보지 마. 나 선장 아니야. 아니라고.|Stay back. Don't look. I'm no captain. I'm not.|来るな。見るな。俺は船長じゃない。違うんだ。", calm: "…들었지? 그런데도 옆에 있네. 이상한 사람이야.|...You heard that? And you're still here. You're strange.|…聞いただろ？それでも隣にいるのか。変なやつだな。", focus: "바람이 멎었어. 이런 때는 전부 보이지.|The wind stopped. At times like this I see it all.|風が止んだ。こういう時は全部見えるんだ。", low: "선장이 이런 얼굴이면 안 되는데.|A captain shouldn't look like this.|船長がこんな顔してちゃだめなのに。" },
  "pirate-hanabi": { quiet: "왜 다들 조용해? 나 여기 있어. 있다니까?|Why's everyone quiet? I'm here. I said I'm here!|なんでみんな静かなの？私ここにいるよ。いるってば！", blackout: "펑! …안 터지네. 펑이라고 해 줘, 누가.|Boom! ...Nothing. Somebody say boom for me.|どーん！…鳴らないね。誰か、どーんって言って。", voteWrong: "또 봐, 라고 안 했는데. 안 했는데 가 버렸어.|They never said 'see you'. They left without saying it.|またねって言ってない。言わないまま行っちゃった。", early: "자, 따라 해! 또 봐! 한 번 더! 또 봐! 마지막! 또 봐!|Repeat after me! See you! Again! See you! Last one! See you!|はい、まねして！またね！もう一回！またね！最後！またね！", snap: "가지 마! 갈 거면 말하고 가! 세 번 말하고 가!!|Don't go! If you go, say it first! Say it three times!!|行かないで！行くなら言って！三回言ってから行って！！", calm: "또 봐, 했다? 방금 했어. 약속이야.|You said 'see you', right? Just now. It's a promise.|またねって言ったね？今言ったよ。約束だからね。", focus: "심지에 불붙었다! 이제 아무도 못 말려!|The fuse is lit! No one can stop me now!|導火線に火がついた！もう誰にも止められない！", low: "젖은 화약 같아. 불이 안 붙어.|Like wet powder. It won't light.|湿った火薬みたい。火がつかない。" },
});
module.exports = { QUIRKS, LINES, EXACT_LINES, REASONS, LAUGHS, ASKS_FAVOR, SAYS_YOU, understandForeign, facilityIn };
