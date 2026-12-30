"use strict";

// 2편부터 20편까지 이어지는 이야기. 편마다 [시작하기 전, 끝난 다음]의 대사가 있고, 끝난 다음의 말이 다음 편으로 이어진다.
// 한 줄은 [누가, 표정, "한국어|영어|일본어"]. 누가: n 이야기, g 안내역, h 나, f 친구, a 다른 친구. "*"는 그 편에서 알아낸 사실(STAGES 의 fact)이 들어갈 자리다.
// 시설과 마피아 같은 낱말은 원래 이름으로 적어 두면 그 세계의 이름으로 바뀐다.
(function (root) {
  const TALES = {
    classic: {
      2: [[
        ["n", "다음 날 저녁, 편의점 점장이 뛰어나왔다. “손님이 또 쓰러졌어요!”|The next evening, the store manager ran outside. “Another customer is down!”|次の日の夕方、コンビニの店長が飛び出してきた。「お客さんがまた倒れました！」"],
        ["f", "worry", "가게 앞에 젖은 검은 우산이 있어. 네 집 앞에 있던 거랑 똑같아.|There's a wet black umbrella by the door. Same as the one at your place.|店の前に濡れた黒い傘がある。あなたの家の前にあったのと同じ。"],
        ["h", "firm", "이번엔 내가 먼저 찾을게. 목격 글부터 보고, 그때 거기 있던 사람!|This time I'll find them first. Read the witness post, then see who was there!|今度は私が先に見つける。目撃の投稿を見て、その時そこにいた人！"],
      ], [
        ["f", "happy", "해냈어! 그런데 이상해. 범인도 우산 주인을 모른대.|You did it! But it's odd. Even the culprit doesn't know whose umbrella it is.|やったね！でも変だよ。犯人も傘の持ち主を知らないって。"],
        ["n", "그날 밤, 문틈으로 쪽지가 들어왔다. ‘메이벨의 거짓말을 다시 봐.’|That night a note slid under the door. ‘Look at Mabel's lie again.’|その夜、ドアの隙間からメモが入ってきた。「メイベルのうそをもう一度見て」"],
      ]],
      3: [[
        ["f", "normal", "메이벨이 그날 채팅에 남긴 말이야. 다시 읽어 보자.|This is what Mabel wrote in the chat that night. Let's read it again.|メイベルがあの日チャットに残した言葉だよ。もう一度読んでみよう。"],
        ["g", "그날 밤으로 돌아가 봅시다. 말과 기록을 나란히 놓으면 거짓말이 보입니다.|Let's go back to that night. Put the words next to the record and the lie shows.|あの夜に戻りましょう。言葉と記録を並べると、うそが見えます。"],
        ["h", "firm", "좋아. 어디서 거짓말을 했는지 찾아낼게.|All right. I'll find where the lie was.|うん。どこでうそをついたか見つける。"],
      ], [
        ["h", "happy", "말은 꾸며도 기록은 못 꾸며. 이제 누가 와도 잡겠어.|Words can be dressed up. Records can't. I can catch anyone now.|言葉は飾れても記録は飾れない。もう誰が来ても捕まえられる。"],
        ["n", "바로 그때, 거리의 신호등이 하나둘 빨갛게 바뀌었다.|Just then, the traffic lights turned red, one after another.|ちょうどその時、街の信号がひとつずつ赤に変わった。"],
      ]],
      4: [[
        ["f", "worry", "[정비소] 앞에 버스가 전부 섰어. 다들 집에 못 가고 있어.|Every bus is stuck in front of the [garage]. Nobody can get home.|[整備所]の前でバスが全部止まった。みんな家に帰れない。"],
        ["h", "firm", "루비는 시민인 척하고 있어. 말과 기록이 다른 사람을 찾자.|Ruby is acting like a citizen. Look for the one whose words don't match the record.|ルビーは市民のふりをしてる。言葉と記録が違う人を探そう。"],
      ], [
        ["n", "신호등이 파랗게 바뀌고 버스가 다시 달렸다. 루비는 끌려가며 웃었다.|The lights went green and the buses moved again. Ruby smiled while being led away.|信号が青に変わり、バスがまた走り出した。ルビーは連れて行かれながら笑った。"],
        ["n", "“난 시키는 대로 했을 뿐이야. 다음은 너래.”|“I only did as I was told. They say you're next.”|「私は言われた通りにしただけ。次はあなただって」"],
      ]],
      5: [[
        ["n", "깨어난 피코가 전화를 걸어 왔다. “우산은 천천히 줘도 돼. 너나 조심해.”|Pico woke up and called. “Keep the umbrella for now. Just look after yourself.”|目を覚ましたピコから電話が来た。「傘はゆっくりでいいよ。あなたこそ気をつけて」"],
        ["f", "firm", "널 노린다잖아. 오늘은 피하는 법부터 연습하자.|They're after you. Today we practice getting away.|狙われてるんだよ。今日は逃げ方から練習しよう。"],
        ["h", "normal", "그래. 잡으려면 먼저 살아남아야지.|Right. I have to stay alive to catch anyone.|そうだね。捕まえるには、まず生き残らないと。"],
      ], [
        ["f", "smile", "이제 누가 쫓아와도 따돌리겠네.|Now you can shake off anyone who follows you.|これで誰に追われても振り切れるね。"],
        ["n", "퇴근길, 내 발소리 뒤로 발소리가 하나 더 들렸다.|On the way home, I heard one more set of footsteps behind mine.|帰り道、私の足音の後ろに、足音がもうひとつ聞こえた。"],
      ]],
      6: [[
        ["f", "firm", "오늘은 셋이 붙어서 가자. 보는 사람이 있으면 함부로 못 해.|Let's stick together today, all three. They won't try anything with someone watching.|今日は三人で固まって帰ろう。見ている人がいれば手は出せない。"],
        ["h", "normal", "빨간 핀이 보이면 바로 사람 많은 곳으로. 기억하고 있어.|If I see a red pin, I go straight to where people are. I remember.|赤いピンが見えたら、すぐ人の多い所へ。覚えてる。"],
      ], [
        ["n", "뒤쫓던 사람이 지도 한 장을 떨어뜨렸다. 다섯 곳에 동그라미가 있었다.|The one following us dropped a map. Five places were circled.|後をつけていた人が地図を落とした。五か所に丸がついていた。"],
        ["f", "think", "여기를 노리는 걸까? 우리가 먼저 가 보자.|Is this what they're after? Let's get there first.|ここを狙ってるのかな？先に行ってみよう。"],
      ]],
      7: [[
        ["g", "동그라미가 있던 다섯 곳입니다. 무엇을 하는 곳인지 하나씩 둘러봅시다.|These are the five circled places. Let's see what each one does.|丸がついていた五か所です。何をする所か、ひとつずつ見て回りましょう。"],
        ["h", "normal", "적이 노리는 곳이면, 우리도 쓸 수 있다는 뜻이지.|If the enemy wants them, we can use them too.|敵が狙う所なら、私たちも使えるってことだよね。"],
      ], [
        ["f", "smile", "이제 어디가 멈춰도 어디로 가야 할지 알겠다.|Now, whatever stops working, we know where to go.|これでどこが止まっても、どこへ行けばいいか分かるね。"],
        ["n", "그 말이 끝나자마자, 멀리 보이던 건물의 불이 꺼졌다.|The moment those words were out, a building in the distance went dark.|そう言い終えた瞬間、遠くの建物の明かりが消えた。"],
      ]],
      8: [[
        ["f", "firm", "[전력 관리소]를 고치면 불은 다시 켜져. 같이 가자.|Repair the [power station] and the lights come back. Let's go together.|[電力管理所]を直せば明かりは戻る。一緒に行こう。"],
        ["h", "firm", "좋아. 베라가 끈 불, 전부 다시 켜 주자.|Good. Let's turn back on every light Vera put out.|うん。ベラが消した明かり、全部つけ直そう。"],
      ], [
        ["n", "불이 돌아왔다. 베라의 손에도 검은 우산이 들려 있었다.|The lights came back. Vera was holding a black umbrella too.|明かりが戻った。ベラの手にも黒い傘があった。"],
        ["a", "worry", "으으… 뒤에서 당했네. 마지막에 본 건… 검은 우산.|Ugh… they got me from behind. All I saw was an umbrella. I'm okay now.|うっ…後ろからやられた。目を開けたら傘しか見えなかった。もう大丈夫。"],
        ["f", "worry", "혼자 하는 일이 아니었어. 조직이 있는 거야.|They weren't acting alone. There's a whole gang.|一人の仕業じゃなかった。組織があるんだ。"],
        ["h", "firm", "밖에서는 안 보여. 안으로 들어가야겠어.|We can't see it from outside. I have to get in.|外からじゃ見えない。中に入るしかない。"],
      ]],
      9: [[
        ["g", "잠입하려면 마피아처럼 움직일 줄 알아야 합니다. 친구들과 역할을 바꿔 연습해 봅시다.|To go undercover, you must know how the Mafia moves. Let's swap roles with friends and practice.|潜入するには、マフィアのように動けないといけません。友達と役を替えて練習しましょう。"],
        ["f", "smile", "쓰러지는 역은 우리가 할게. 진짜가 아니니까 마음 놓고 해.|We'll play the ones who fall. It isn't real, so don't hold back.|倒れる役は私たちがやる。本物じゃないから、気にせずやって。"],
      ], [
        ["h", "think", "혼자 있는 사람부터 눈에 들어왔어. 마피아도 그렇겠지.|My eyes went to whoever was alone. The Mafia must do the same.|一人でいる人から目に入った。マフィアもきっとそうだ。"],
        ["n", "그날 밤, 조직에서 연락이 왔다. ‘솜씨를 보여 줘.’|That night the gang wrote to me. ‘Show us what you can do.’|その夜、組織から連絡が来た。「腕前を見せろ」"],
      ]],
      10: [[
        ["n", "조직의 시험날. 검은 우산을 든 사람들이 골목 끝에 서 있었다.|The day of the test. People with black umbrellas stood at the end of the alley.|組織の試験の日。黒い傘を持った人たちが路地の奥に立っていた。"],
        ["f", "normal", "당하는 척은 우리 편이 하기로 했어. 넌 들키지만 마.|Our side will pretend to be hit. Just don't get caught.|やられるふりは味方がする。あなたは見つからないようにだけして。"],
      ], [
        ["n", "시험에 통과했다. 조직은 나에게도 검은 우산을 건넸다.|I passed. The gang handed me a black umbrella of my own.|試験に受かった。組織は私にも黒い傘を渡した。"],
        ["n", "그런데 거리에서, 누군가 나를 계속 지켜보고 있었다.|But out on the street, someone kept watching me.|でも街で、誰かがずっと私を見ていた。"],
      ]],
      11: [[
        ["g", "의심을 받을 때는 말이 제일 중요합니다. 기록과 맞게 대답하는 연습을 해 봅시다.|When people suspect you, words matter most. Let's practice answers that match the record.|疑われた時は、言葉が一番大事です。記録に合う答え方を練習しましょう。"],
        ["f", "smile", "내가 물어볼게. 편하게 대답해 봐.|I'll ask the questions. Just answer naturally.|私が聞くね。気楽に答えてみて。"],
      ], [
        ["h", "smile", "이제 누가 물어봐도 안 흔들려.|Now I won't flinch, whoever asks.|もう誰に聞かれても動じない。"],
        ["n", "연습이 끝날 무렵, 비가 내리기 시작했다.|By the time we finished, it had started to rain.|練習が終わる頃、雨が降り始めた。"],
      ]],
      12: [[
        ["f", "worry", "오 형사님은 조직이 보는 앞이라 널 봐줄 수 없어. [상수도 관리소]에서 물부터 끊을 거야.|The gang is watching, so Detective Oh can't go easy on you. The [water works] will be shut first.|組織が見ているから、オ刑事は手加減できない。まず[水道管理所]で水を止めるはず。"],
        ["h", "firm", "언니라도… 오늘은 끝까지 숨길게.|Even from my own sister... today I hide it to the end.|お姉ちゃんでも…今日は最後まで隠し通す。"],
      ], [
        ["n", "오 형사는 수첩을 덮고 돌아섰다. “조심해, 동생.” 아주 작은 목소리였다.|Detective Oh closed the notebook and turned away. “Be careful, sis.” It was barely a whisper.|オ刑事は手帳を閉じて背を向けた。「気をつけて、妹」とても小さな声だった。"],
        ["n", "내 주머니에는 쪽지가 들어 있었다. ‘마피아도 1분은 쉰다.’|There was a note in my pocket. ‘Even the Mafia rests for a minute.’|私のポケットにはメモが入っていた。「マフィアも1分は休む」"],
      ]],
      13: [[
        ["f", "think", "1분을 쉰다고? 그럼 시각만 봐도 알 수 있는 게 있어.|They rest for a minute? Then the times alone can tell us something.|1分休む？それなら時刻を見るだけで分かることがある。"],
        "*",
        ["g", "다음 상대는 모습이 안 보입니다. 누가 쓰러질지 모르니, 의사의 일도 배워 둡시다.|You cannot see the next one coming. Anyone could fall, so let's learn the Doctor's work too.|次の相手は姿が見えません。誰が倒れるか分からないので、医者の仕事も覚えましょう。"],
      ], [
        ["f", "smile", "한 번뿐이니까 아껴 쓰자.|It only works once, so let's save it.|一度だけだから、大事に使おう。"],
        ["n", "그날 밤, 아무도 없는 [교회]의 종이 저절로 울렸다.|That night, the bell of the empty [church] rang by itself.|その夜、誰もいない[教会]の鐘がひとりでに鳴った。"],
      ]],
      14: [[
        ["f", "normal", "[교회]에서 사람이 사라졌는데, 본 사람이 아무도 없어.|Someone vanished at the [church], and nobody saw a thing.|[教会]で人が消えたのに、見た人が誰もいない。"],
        ["h", "firm", "모습은 잠깐만 숨길 수 있어. 사건 앞뒤의 기록을 보면 나와.|They can only hide for a moment. The records before and after will show them.|姿を隠せるのは少しの間だけ。事件の前後の記録を見れば分かる。"],
      ], [
        ["n", "고양이 가면이 떨어졌다. 안쪽에 글씨가 적혀 있었다. ‘메이벨이 나온다.’|The cat mask fell. Words were written inside. ‘Mabel is getting out.’|猫の仮面が落ちた。内側に字が書いてあった。「メイベルが出てくる」"],
        ["f", "worry", "메이벨이… 풀려났다고?|Mabel is... out?|メイベルが…出てきたの？"],
      ]],
      15: [[
        ["h", "think", "메이벨을 하루 종일 따라다닐 수는 없어.|I can't follow Mabel around all day.|メイベルを一日中つけ回すわけにはいかない。"],
        ["g", "알림을 걸어 두면 됩니다. 그 사람이 그곳에 나타날 때 저절로 알려 줍니다.|Set an alert. It tells you by itself when that person shows up there.|通知をかけておけば大丈夫。その人がそこに現れたら自動で知らせてくれます。"],
      ], [
        ["n", "새벽 2시, 알림이 두 번 울렸다. 서로 다른 곳에서, 거의 동시에.|At 2 a.m. the alert rang twice. From two different places, almost at once.|午前2時、通知が2回鳴った。別々の場所から、ほぼ同時に。"],
        ["f", "surprise", "두 명이야. 둘이 같이 움직이고 있어!|There are two of them. They're working together!|二人いる。二人で動いてるんだ！"],
      ]],
      16: [[
        ["f", "firm", "한 명을 잡아도 끝이 아니야. 그 사람을 감싸 주던 사람까지 찾자.|Catching one isn't the end. Find whoever was covering for them too.|一人捕まえても終わりじゃない。その人をかばっていた人まで探そう。"],
        ["h", "firm", "둘 다 오늘 밤에 끝낸다.|Both of them, tonight.|二人とも、今夜で終わらせる。"],
      ], [
        ["n", "잡힌 메이벨이 입을 열었다. “우산 주인은 골목으로 다녀. 큰길로는 절대 안 와.”|Caught again, Mabel talked. “The umbrella's owner uses the alley. Never the main road.”|捕まったメイベルが口を開いた。「傘の持ち主は路地を通る。大通りには絶対来ない」"],
        ["f", "think", "골목이라면, 지켜볼 수 있어.|An alley? That we can watch.|路地なら、見張れる。"],
      ]],
      17: [[
        ["h", "think", "골목은 하나인데, 우리 셋이 밤새 서 있을 수는 없어.|It's one alley, but the three of us can't stand there all night.|路地は一つでも、三人で一晩中立ってはいられない。"],
        ["g", "감시자는 한 칸을 골라 모두가 함께 보게 할 수 있습니다. 그 일을 배워 봅시다.|A Watcher can pick one area for everyone to see. Let's learn how.|監視者は1マスを選んで、全員で見られるようにできます。そのやり方を覚えましょう。"],
      ], [
        ["f", "surprise", "잠깐, 저 가방. 째깍거리지 않아?|Wait, that bag. Is it ticking?|待って、あのかばん。カチカチ鳴ってない？"],
        ["n", "지켜보던 골목에, 누가 상자 하나를 두고 갔다.|In the alley we were watching, someone had left a box.|見張っていた路地に、誰かが箱をひとつ置いていった。"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄이 있습니다! 지도에 폭탄이 보이면 18초 안에 그 칸을 벗어나야 합니다.|There is a bomb at the [restaurant]! If you see one on the map, leave that area within 18 seconds.|[食堂]に爆弾があります！地図に爆弾が見えたら、18秒以内にそのマスを出てください。"],
        ["h", "firm", "친구를 다치게 했어. 피나, 이번엔 네가 들킬 차례야.|You hurt my friend. Your turn to be found out, Pina.|友達を傷つけた。ピナ、今度はあなたが見つかる番。"],
      ], [
        ["n", "병실에서 친구가 눈을 떴다.|In the hospital room, my friend's eyes opened.|病室で、友達が目を開けた。"],
        ["f", "smile", "…이겼구나. 네 얼굴만 봐도 알아.|...You won. I can tell from your face.|…勝ったんだね。顔を見れば分かる。"],
        ["n", "피나의 상자 바닥에 초대장이 있었다. ‘비 오는 날, 끝에서 보자. 검은 우산.’|At the bottom of Pina's box lay an invitation. ‘On a rainy day, at the end. The Black Umbrella.’|ピナの箱の底に招待状があった。「雨の日に、果てで会おう。黒い傘」"],
      ]],
      19: [[
        ["g", "검은 우산을 잡으려면 그의 눈으로 봐야 합니다. 세 가지만 생각해 봅시다.|To catch the Black Umbrella, see through their eyes. Just three things to think about.|黒い傘を捕まえるには、その目で見る必要があります。三つだけ考えましょう。"],
        ["h", "think", "내가 검은 우산이라면….|If I were the Black Umbrella...|もし私が黒い傘だったら…。"],
      ], [
        ["h", "firm", "알겠다. 우리가 서로 의심하면서 흩어지기를 기다린 거야.|I get it. They've been waiting for us to doubt each other and split up.|分かった。私たちが疑い合って、ばらばらになるのを待ってたんだ。"],
        ["f", "smile", "그럼 반대로 하면 되겠네. 끝까지 붙어 있자.|Then we do the opposite. We stay together to the end.|じゃあ逆をやればいい。最後まで一緒にいよう。"],
      ]],
      20: [[
        ["f", "normal", "비가 제일 많이 오는 밤이네.|This is the heaviest rain yet.|一番雨の強い夜だね。"],
        ["h", "firm", "마피아는 둘이야. 우리가 배운 걸 전부 쓰자.|There are two Mafia. Let's use everything we learned.|マフィアは二人。習ったことを全部使おう。"],
      ], [
        ["n", "나는 드디어 피코에게 우산을 돌려줬다. 하늘은 맑았다.|At last I returned Pico's umbrella. The sky was clear.|私はやっとピコに傘を返した。空は晴れていた。"],
      ]],
    },
    horror: {
      2: [[
        ["n", "다음 날 밤, 아무도 켜지 않은 촛불이 식탁 위에서 타고 있었다.|The next night, a candle nobody had lit was burning on the table.|次の夜、誰も灯していないろうそくが食卓で燃えていた。"],
        ["n", "그리고 우물가에서 비명이 들렸다.|Then a scream came from the old well.|そして井戸の方から悲鳴が聞こえた。"],
        ["f", "firm", "손 놓지 마. 본 사람이 남긴 글부터 찾자.|Don't let go of my hand. Find what the witness wrote first.|手を離さないで。見た人が残した書き込みから探そう。"],
      ], [
        ["f", "worry", "붙잡았어. 그런데 저 사람, 자기가 한 말을 하나도 기억 못 해.|We got them. But they can't remember a word they said.|捕まえた。でもあの人、自分の言ったことを何も覚えてない。"],
        ["n", "벽에 손톱으로 긁은 글씨가 있었다. ‘그것은 사람의 목소리로 말한다.’|Someone had scratched words into the wall. ‘It speaks in human voices.’|壁に爪で引っかいた字があった。「あれは人の声で話す」"],
      ]],
      3: [[
        ["f", "normal", "메이벨이 끌려가기 전에 한 말, 내가 전부 적어 뒀어.|I wrote down everything Mabel said before being taken away.|メイベルが連れて行かれる前に言ったこと、全部書いておいた。"],
        ["g", "그것은 사람의 목소리로 거짓말을 한다. 그날 밤으로 돌아가 말과 기록을 맞춰 보아라.|It lies in a human voice. Go back to that night and set the words against the record.|あれは人の声でうそをつく。あの夜に戻り、言葉と記録を合わせてみよ。"],
      ], [
        ["h", "firm", "목소리는 속여도 발자국은 못 속여.|It can fake a voice, but not footprints.|声はごまかせても、足跡はごまかせない。"],
        ["n", "그때, 멀리서 말발굽 소리가 들렸다. 이 숲에는 말이 없는데.|Far away, hoofbeats. There are no horses in this forest.|その時、遠くでひづめの音がした。この森に馬はいないのに。"],
      ]],
      4: [[
        ["f", "worry", "[정비소] 앞에 마차가 서 있어. 태워 준다는 말, 절대 믿지 마.|A carriage is waiting at the [garage]. If anyone offers you a ride, don't believe it.|[整備所]の前に馬車が止まってる。乗せてやるって言葉、絶対信じないで。"],
        ["h", "firm", "마부는 우리 틈에 숨어 있어. 말과 기록이 다른 사람이야.|The Coachman is hiding among us. Look for words that don't match the record.|御者は私たちの中に隠れてる。言葉と記録が違う人だ。"],
      ], [
        ["n", "부서진 마차에서 낡은 명부가 나왔다. 사라진 사람들의 이름이 빼곡했다.|An old ledger fell from the broken carriage, packed with the names of the missing.|壊れた馬車から古い名簿が出てきた。消えた人たちの名前でびっしりだった。"],
        ["n", "맨 마지막 줄. 아직 마르지 않은 잉크로, 내 이름이 적혀 있었다.|On the last line, in ink that was still wet, was my name.|一番最後の行。まだ乾いていないインクで、私の名前が書かれていた。"],
      ]],
      5: [[
        ["g", "그것이 네 이름을 안다. 이제 너를 찾아올 것이다.|It knows your name. It will come for you now.|あれはお前の名を知っている。もうお前を探しに来る。"],
        ["h", "firm", "이름이 적혔다고 죽은 건 아니야. 살아남는 법을 알려 줘.|A name on a list doesn't make me dead. Teach me how to stay alive.|名前を書かれただけで死んだわけじゃない。生き残る方法を教えて。"],
      ], [
        ["f", "smile", "25초면 충분해. 그 사이에 사람들 곁으로 가면 돼.|Twenty-five seconds is enough. Just get back to the others.|25秒あれば十分。その間にみんなの所へ行けばいい。"],
        ["n", "그날 밤, 셋이 걷는데 발소리는 넷이었다.|That night, three of us walked. There were four sets of footsteps.|その夜、歩いているのは三人なのに、足音は四人分あった。"],
      ]],
      6: [[
        ["f", "firm", "발소리가 넷이면, 하나는 우리가 아니야. 꼭 붙어 가자.|If there are four footsteps, one isn't ours. Stay close.|足音が四つなら、ひとつは私たちじゃない。離れずに行こう。"],
        ["h", "normal", "빨간 핀이 보이면 사람들 곁으로. 알았어.|Red pin, go to people. Got it.|赤いピンが見えたら、みんなの所へ。分かった。"],
      ], [
        ["n", "쫓아오던 사람의 손에는 녹슨 열쇠 다섯 개가 있었다.|The one who followed us was holding five rusty keys.|追ってきた人の手には、錆びた鍵が五つあった。"],
        ["f", "think", "버려진 건물 열쇠야. 저 안에 뭐가 있는 거지?|Keys to the abandoned buildings. What's inside them?|捨てられた建物の鍵だ。中に何があるんだろう？"],
      ]],
      7: [[
        ["g", "버려진 건물이 다섯 채다. 열쇠가 생겼으니 들어가 보아라. 무엇에 쓰는 곳인지 알아야 산다.|Five abandoned buildings, and now you have the keys. Go in. Knowing their use will keep you alive.|捨てられた建物が五つ。鍵が手に入ったのだ、入ってみよ。使い道を知る者が生き残る。"],
        ["h", "normal", "하나씩 열어 보자.|Let's open them one by one.|ひとつずつ開けてみよう。"],
      ], [
        ["f", "normal", "이제 다 봤어. 쓸 수 있는 곳이 생각보다 많네.|That's all of them. More useful than I expected.|これで全部見た。使える所が思ったより多いね。"],
        ["n", "돌아오는 길, 창문의 불빛이 멀리서부터 하나씩 사라졌다.|On the way back, the lit windows vanished one by one, starting from far away.|帰り道、窓の明かりが遠くからひとつずつ消えていった。"],
      ]],
      8: [[
        ["f", "firm", "[전력 관리소]를 고치면 빛은 돌아와. 꼭 같이 가자.|Fix the [power station] and the light returns. We go together.|[電力管理所]を直せば光は戻る。必ず一緒に行こう。"],
        ["h", "firm", "불만 켜지면, 어디 숨었는지 보일 거야.|Once the light returns, we'll see where it's hiding.|明かりさえ戻れば、どこに隠れたか見えるはず。"],
      ], [
        ["n", "삼켜졌던 불빛이 돌아왔다. 벽 위로 하얀 가면의 그림자가 스쳐 갔다.|The swallowed lights came back. The shadow of a white mask slid across the wall.|飲み込まれた明かりが戻った。壁の上を、白い仮面の影がよぎった。"],
        ["a", "worry", "…춥다. 그 안은 정말 캄캄했는데. …살았다.|…So cold. It was pitch dark in its belly. Thank you for getting me out.|…寒い。お腹の中は本当に真っ暗だった。出してくれてありがとう。"],
        ["g", "저것의 곁에 가려면, 저들 틈에 섞이는 수밖에 없다.|To get near that thing, you must walk among its kind.|あれに近づくには、あれらの中に紛れるしかない。"],
      ]],
      9: [[
        ["f", "normal", "산장 사람들이 연습 상대를 해 주기로 했어. 진짜가 아니니까 겁내지 마.|The others agreed to practice with you. It isn't real, so don't be afraid.|山荘のみんなが練習相手をしてくれるって。本物じゃないから怖がらないで。"],
        ["h", "worry", "내가 괴물 쪽이라니… 해 볼게.|Me, on the monster's side... I'll try.|私が怪物の側なんて…やってみる。"],
      ], [
        ["h", "worry", "혼자 있는 사람이 제일 먼저 눈에 들어왔어. 무섭네.|The first one I noticed was the one alone. That scares me.|一人でいる人が一番先に目に入った。怖いね。"],
        ["f", "smile", "그걸 알았으니까, 이제 아무도 혼자 두지 말자.|Now that we know, let's never leave anyone alone.|それが分かったから、もう誰も一人にしないでおこう。"],
        ["n", "해가 지자, 숲속에서 그것들이 나를 불렀다.|When the sun went down, they called me from the forest.|日が沈むと、森の中からあれらが私を呼んだ。"],
      ]],
      10: [[
        ["n", "가면을 쓴 무리가 둥글게 모여 있었다. 새로 온 자를 시험한다고 했다.|A circle of masked figures was waiting. The newcomer had to be tested.|仮面の群れが輪になっていた。新しく来た者を試すという。"],
        ["f", "normal", "쓰러지는 척은 우리가 할게. 넌 들키지만 마.|We'll pretend to fall. Just don't be found out.|倒れるふりは私たちがする。あなたは見つからないで。"],
      ], [
        ["n", "무리가 길을 열어 주었다. 그 끝에 백면의 빈 의자가 보였다.|The crowd opened a path. At its end stood the White Mask's empty chair.|群れが道を開けた。その先に、白面の空いた椅子が見えた。"],
        ["n", "하지만 산장으로 돌아오자, 사람들이 나를 보고 한 걸음 물러섰다.|But when I returned to the lodge, people took a step back from me.|でも山荘に戻ると、みんなが私を見て一歩下がった。"],
      ]],
      11: [[
        ["g", "산 자들이 너를 의심한다. 말 한마디가 목숨이다. 기록과 어긋나지 않게 답해 보아라.|The living suspect you. One word can cost your life. Answer so that it fits the record.|生きた者たちがお前を疑っている。一言が命取りだ。記録と食い違わぬよう答えてみよ。"],
        ["f", "normal", "내가 물어볼게. 천천히 대답해.|I'll ask. Take your time.|私が聞く。ゆっくり答えて。"],
      ], [
        ["h", "normal", "거짓말도 아닌데, 의심받으니까 떨리더라.|I wasn't even lying, but being doubted made me shake.|うそでもないのに、疑われると震えた。"],
        ["n", "모두 잠든 뒤, 난로 앞에는 둘만 남았다.|After everyone fell asleep, only two of us remained by the fire.|みんなが眠った後、暖炉の前には二人だけが残った。"],
      ]],
      12: [[
        ["f", "worry", "저 눈은 [상수도 관리소] 위에서 전부 내려다봐. 들키면 오빠도 못 구해.|That eye watches everything from above the [water works]. If you're caught, we can't save your brother.|あの目は[水道管理所]の上から全部見下ろしてる。見つかったらお兄さんも救えない。"],
        ["h", "firm", "끝까지 숨을게. 그리고 오빠를 재워 줄 거야.|I'll hide to the end. And then I'll let my brother sleep.|最後まで隠れる。そしてお兄ちゃんを眠らせてあげる。"],
      ], [
        ["n", "외눈이 처음으로 감겼다. 잠든 얼굴은 기억 속 오빠 그대로였다.|The one eye closed for the first time. The sleeping face was just as I remembered.|隻眼が初めて閉じた。眠った顔は、記憶の中の兄のままだった。"],
        ["n", "오빠가 잠결에 중얼거렸다. “그것도… 숨을 고른다. 그때를 세어.”|My brother murmured in his sleep. “It too... must catch its breath. Count that time.”|兄が寝言でつぶやいた。「あれも…息を整える。その時を数えろ」"],
      ]],
      13: [[
        ["h", "firm", "오빠가 알려 줬어. 그것이 숨을 고르는 시간.|My brother told me. The time it needs to catch its breath.|お兄ちゃんが教えてくれた。あれが息を整える時間。"],
        "*",
        ["g", "다음 밤에는 누군가 쓰러질 게다. 떠난 이를 불러오는 말도 익혀 두어라.|Someone will fall on the next night. Learn the words that call them back.|次の夜は誰かが倒れるだろう。逝った者を呼び戻す言葉も覚えておけ。"],
      ], [
        ["f", "normal", "딱 한 번이니까, 정말 필요할 때 부르자.|Only once. Let's save it for when we truly need it.|一度きりだから、本当に必要な時に呼ぼう。"],
        ["n", "[교회] 쪽에서 안개가 왔다. 흘러온 게 아니라, 걸어왔다.|Fog came from the [church]. It did not drift. It walked.|[教会]の方から霧が来た。流れてきたのではなく、歩いてきた。"],
      ]],
      14: [[
        ["f", "firm", "[교회] 안에 있어. 안개에 숨으면 눈으로는 못 찾아.|It's inside the [church]. In the fog, your eyes won't find it.|[教会]の中にいる。霧に隠れたら目では見つけられない。"],
        ["h", "firm", "모습은 숨겨도 시간은 못 숨겨. 사건 앞뒤의 기록을 보자.|It can hide its shape, not the time. Check the records before and after.|姿は隠せても時間は隠せない。事件の前後の記録を見よう。"],
      ], [
        ["n", "안개가 걷힌 자리에 하얀 가면이 두 개 떨어져 있었다.|Where the fog cleared, two white masks lay on the floor.|霧が晴れた所に、白い仮面が二つ落ちていた。"],
        ["f", "worry", "메이벨을 가둬 둔 방이… 비었어.|The room where we locked up Mabel... it's empty.|メイベルを閉じ込めた部屋が…空っぽ。"],
      ]],
      15: [[
        ["f", "worry", "밤새 지킬 수는 없어. 우리도 자야 하니까.|We can't stand watch all night. We need sleep too.|一晩中見張るのは無理。私たちも眠らないと。"],
        ["g", "덫에 방울을 달아라. 메이벨이 지나가면 네 귀에 먼저 들릴 것이다.|Hang a bell on the trap. When Mabel passes, you will hear it first.|罠に鈴をつけよ。メイベルが通れば、お前の耳に真っ先に届く。"],
      ], [
        ["n", "새벽, 방울이 울렸다. 그리고 반대쪽에서도 하나 더.|Before dawn a bell rang. Then another, from the other side.|明け方、鈴が鳴った。そして反対側からも、もうひとつ。"],
        ["h", "surprise", "둘이야. 둘이 같이 움직이고 있어!|Two. There are two of them, moving together!|二人だ。二人で動いてる！"],
      ]],
      16: [[
        ["f", "firm", "하나를 잡으면 다른 하나가 감싸 줄 거야. 그 사람을 봐.|Catch one and the other will defend them. Watch for that one.|一人捕まえたら、もう一人がかばうはず。その人を見て。"],
        ["h", "firm", "오늘은 도망치지 않아.|Tonight, I'm not running.|今夜は逃げない。"],
      ], [
        ["n", "메이벨이 웃으며 말했다. “의자의 주인은 불 속에서 온다.”|Mabel laughed. “The owner of the chair comes out of the fire.”|メイベルが笑って言った。「椅子の主は火の中から来る」"],
        ["g", "그것이 오기 전에, 묶을 사슬을 준비해라.|Before it comes, prepare a chain to bind it.|あれが来る前に、縛る鎖を用意せよ。"],
      ]],
      17: [[
        ["g", "수상한 자를 그냥 두면 또 하나가 사라진다. 잠시 묶어 두는 법을 배워라.|Leave a suspect free and another will vanish. Learn to bind them for a while.|怪しい者を放っておけば、また一人消える。しばらく縛っておく術を覚えよ。"],
        ["h", "normal", "묶어 둔 동안은 아무도 안 다치겠네.|While they're bound, nobody gets hurt.|縛っている間は、誰も傷つかないね。"],
      ], [
        ["f", "think", "어디서 타는 냄새 안 나?|Do you smell something burning?|どこかで焦げた匂いがしない？"],
        ["n", "마루 밑에서, 누군가 작게 웃었다.|Under the floorboards, someone giggled.|床の下で、誰かが小さく笑った。"],
      ]],
      18: [[
        ["g", "[식당] 마루 밑에 불이 있다. 지도에 폭탄이 보이거든 18초 안에 그 칸을 떠나라.|Fire sleeps under the [restaurant] floor. If you see a bomb on the map, leave that area within 18 seconds.|[食堂]の床下に火がある。地図に爆弾が見えたら、18秒以内にそのマスを離れよ。"],
        ["h", "firm", "수상한 사람은 내가 묶어 둘게. 더는 아무도 안 다치게.|I'll bind the suspects. Nobody else gets hurt.|怪しい人は私が縛っておく。もう誰も傷つけさせない。"],
      ], [
        ["n", "동트기 전, 친구가 눈을 떴다.|Just before dawn, my friend's eyes opened.|夜明け前、友達が目を開けた。"],
        ["f", "smile", "…아직 아침이 아니네. 그럼 조금만 더 버티자.|...Not morning yet. Then let's hold on a little longer.|…まだ朝じゃないんだ。じゃあ、もう少しだけ頑張ろう。"],
        ["n", "재 속에 하얀 초대장이 남아 있었다. ‘여덟 번째 의자에서 기다린다.’|A white invitation lay in the ashes. ‘I wait in the eighth chair.’|灰の中に白い招待状が残っていた。「八つ目の椅子で待つ」"],
      ]],
      19: [[
        ["g", "백면을 부수려면 그 가면을 써 봐야 한다. 세 가지를 묻겠다.|To break the White Mask, you must wear it once. I have three questions.|白面を砕くには、その仮面をかぶってみねばならぬ。三つ問おう。"],
        ["h", "worry", "…써 볼게. 잠깐만이야.|...I'll wear it. Just for a moment.|…かぶってみる。少しだけだよ。"],
      ], [
        ["h", "firm", "저건 우리가 흩어지기를 기다려. 그러니까 절대 안 흩어져.|It waits for us to scatter. So we never will.|あれは私たちが離れるのを待ってる。だから絶対に離れない。"],
        ["f", "smile", "약속. 아침까지 손 잡고 있기.|Promise. We hold hands until morning.|約束。朝まで手をつないでいよう。"],
      ]],
      20: [[
        ["f", "normal", "마지막 밤이야. 같이 해 뜨는 거 보기로 했지?|The last night. We said we'd watch the sunrise together, right?|最後の夜だよ。一緒に日の出を見るって約束したよね？"],
        ["h", "firm", "마피아는 둘이야. 배운 걸 전부 써서 아침까지 간다.|There are two Mafia. We use everything we learned and make it to morning.|マフィアは二人。習ったことを全部使って、朝まで行く。"],
      ], [
        ["n", "여덟 번째 의자에는 오빠가 앉았다. 이제 빈자리는 없었다.|My brother sat down in the eighth chair. There were no empty seats now.|八つ目の椅子には兄が座った。もう空いた席はなかった。"],
      ]],
    },
    pink: {
      2: [[
        ["n", "사탕 가게 주인이 엉엉 울고 있었다냥. 사탕 단지가 텅 비었다냥!|The candy shop owner was crying, meow. The candy jar was empty, meow!|キャンディ屋さんがわんわん泣いていたにゃ。キャンディのびんが空っぽにゃ！"],
        ["f", "happy", "본 친구가 글을 남겼을 거다냥. 그것부터 찾자냥!|Some friend must have posted what they saw, meow. Find that first, meow!|見た友だちが書いてくれたはずにゃ。それから探すにゃ！"],
        ["h", "firm", "좋다냥! 그때 거기 있던 친구를 찾는다냥!|All right, meow! Let's find who was there back then, meow!|いいにゃ！その時そこにいた子を探すにゃ！"],
      ], [
        ["f", "happy", "사탕 단지를 찾았다냥! 첫 출동 성공이다냥!|We found the candy jar, meow! Our first case is a success, meow!|キャンディのびんを見つけたにゃ！初出動、大成功にゃ！"],
        ["n", "잡힌 마피아가 투덜거렸다냥. “메이벨처럼 시치미를 잘 떼야 했는데냥.”|The Mafia we caught grumbled, meow. “I should have played innocent like Mabel, meow.”|捕まったマフィアがぼやいたにゃ。「メイベルみたいに、うまくとぼければよかったにゃ」"],
      ]],
      3: [[
        ["f", "think", "메이벨은 그날 시치미를 뚝 뗐다냥. 어디서 들켰더라냥?|Mabel acted so innocent that day, meow. Where did it go wrong, meow?|メイベルはあの日、すっとぼけてたにゃ。どこでばれたんだっけにゃ？"],
        ["g", "그날 일을 다시 놀이로 해 보자냥. 말과 기록을 나란히 놓으면 보인다냥.|Let's play that day again, meow. Put the words next to the record and you'll see, meow.|あの日のことを、もう一度遊びでやってみるにゃ。言葉と記録を並べると見えるにゃ。"],
      ], [
        ["h", "happy", "말은 바뀌어도 기록은 안 바뀐다냥!|Words can change, but records don't, meow!|言葉は変わっても、記録は変わらないにゃ！"],
        ["n", "그때 땅이 쿵, 쿵 울렸다냥. 커다란 그림자가 다가왔다냥.|Then the ground went boom, boom, meow. A huge shadow was coming, meow.|その時、地面がドシン、ドシンと鳴ったにゃ。大きな影が近づいてきたにゃ。"],
      ]],
      4: [[
        ["f", "worry", "[정비소] 앞에 드러누워서 아무도 못 지나간다냥. 다들 집에 못 간다냥!|Someone's lying down in front of the [garage], meow. Nobody can go home, meow!|[整備所]の前で寝そべってて、誰も通れないにゃ。みんなおうちに帰れないにゃ！"],
        ["h", "happy", "착한 척하는 뭉치를 찾아서, 같이 놀자고 하자냥!|Let's find Moongchi, who's pretending to be good, and play together, meow!|いい子のふりをしてるムンチを見つけて、一緒に遊ぼうって言うにゃ！"],
      ], [
        ["n", "뭉치가 훌쩍였다냥. 사실은 같이 탈 친구가 없었다냥.|Moongchi sniffled, meow. There had been nobody to ride with, meow.|ムンチが鼻をすすったにゃ。本当は、一緒に乗る友だちがいなかったにゃ。"],
        ["n", "“까만 솜사탕이 시켰다냥. 다음은 네 간식이래냥.”|“The black cotton candy told me to, meow. Your snacks are next, meow.”|「黒い綿あめに言われたにゃ。次はあなたのおやつだってにゃ」"],
      ]],
      5: [[
        ["h", "surprise", "내 간식 가방에 쪽지가 붙어 있다냥! ‘다음은 너!’|There's a note on my snack bag, meow! ‘You're next!’|おやつ袋にメモがついてるにゃ！「次はあなた！」"],
        ["f", "firm", "마피아가 오면 친구들 곁으로 도망치면 된다냥. 같이 연습하자냥!|If the Mafia comes, run to your friends, meow. Let's practice together, meow!|マフィアが来たら、友だちの所へ逃げればいいにゃ。一緒に練習するにゃ！"],
      ], [
        ["f", "happy", "친구가 많으면 하나도 안 무섭다냥!|With lots of friends, nothing is scary, meow!|友だちがいっぱいなら、ちっとも怖くないにゃ！"],
        ["n", "집에 가는 길, 뒤에서 사뿐사뿐 발소리가 따라왔다냥.|On the way home, soft little steps followed us, meow.|おうちに帰る道、後ろからトコトコ足音がついてきたにゃ。"],
      ]],
      6: [[
        ["f", "normal", "셋이 손잡고 가자냥. 발소리가 나면 바로 말하자냥.|Let's hold hands, all three, meow. Say so if you hear steps, meow.|三人で手をつないで行くにゃ。足音がしたらすぐ言うにゃ。"],
        ["h", "happy", "빨간 핀이 보이면 친구들 곁으로 뛴다냥!|If I see a red pin, I run to my friends, meow!|赤いピンが見えたら、友だちの所へ走るにゃ！"],
      ], [
        ["n", "따라오던 친구가 그림을 떨어뜨렸다냥. 가게 다섯 곳에 별표가 있었다냥.|The one behind us dropped a drawing, meow. Five shops had stars on them, meow.|ついてきた子が絵を落としたにゃ。五つのお店に星がついていたにゃ。"],
        ["f", "happy", "여기가 다 어디냥? 구경 가자냥!|Where are all these, meow? Let's go and see, meow!|ここ、全部どこにゃ？見に行くにゃ！"],
      ]],
      7: [[
        ["g", "별표가 있던 가게 다섯 곳이다냥. 하나씩 눌러서 무슨 가게인지 알아보자냥.|These are the five shops with stars, meow. Tap each one to see what it does, meow.|星がついていた五つのお店にゃ。ひとつずつ押して、何のお店か見てみるにゃ。"],
        ["h", "happy", "구경이다냥! 제일 좋아하는 거다냥!|A tour, meow! My favorite thing, meow!|見学にゃ！一番好きなやつにゃ！"],
      ], [
        ["f", "happy", "전부 다 쓸모 있는 가게였다냥!|Every one of them was useful, meow!|全部、役に立つお店だったにゃ！"],
        ["n", "그런데 하늘의 별이 하나씩 꺼졌다냥. 하암, 갑자기 졸리다냥.|But the stars went out one by one, meow. Yawn. So sleepy all of a sudden, meow.|でも空の星がひとつずつ消えたにゃ。ふわぁ、急に眠いにゃ。"],
      ]],
      8: [[
        ["f", "worry", "[전력 관리소]에 가면 별빛을 다시 켤 수 있다냥. 졸려도 같이 가자냥.|We can light the stars again at the [power station], meow. Let's go, even if we're sleepy, meow.|[電力管理所]に行けば、星の光をまたつけられるにゃ。眠くても一緒に行くにゃ。"],
        ["h", "firm", "모르페를 찾아서, 반대로 재워 주자냥!|Let's find Morphe and put the owl to sleep instead, meow!|モルフェを見つけて、逆に寝かせてあげるにゃ！"],
      ], [
        ["n", "올빼미가 코를 골자 별빛이 돌아왔다냥. 그리고 잠꼬대를 했다냥.|The owl began to snore and the stars came back, meow. Then came the sleep talk, meow.|フクロウがいびきをかくと、星の光が戻ったにゃ。そして寝言を言ったにゃ。"],
        ["a", "worry", "하암… 얼마나 잔 거지? 꿈에서 내내 숨바꼭질을….|Yawn… how long was I asleep? I played hide-and-seek with an owl all dream long.|ふぁ…どれくらい寝てた？夢の中でずっとフクロウとかくれんぼしてたよ。"],
        ["n", "“비밀 모임은… 마피아만… 들어올 수 있다냥….”|“The secret club... only for... the Mafia, meow...”|「秘密の集まりは…マフィアだけ…入れるにゃ…」"],
      ]],
      9: [[
        ["f", "happy", "비밀 모임에 들어가려면 마피아 흉내를 내야 한다냥!|To join the secret club, you have to act like the Mafia, meow!|秘密の集まりに入るには、マフィアのまねをするにゃ！"],
        ["h", "happy", "내가 마피아냥? 헤헤, 재밌겠다냥!|Me, the Mafia, meow? Hehe, sounds fun, meow!|私がマフィアにゃ？えへへ、楽しそうにゃ！"],
      ], [
        ["h", "think", "혼자 있는 친구가 제일 먼저 보였다냥. 꼭 같이 다녀야겠다냥.|I noticed the one who was alone first, meow. We should always stay together, meow.|ひとりでいる子が一番先に見えたにゃ。絶対一緒にいないとにゃ。"],
        ["n", "며칠 뒤, 까만 초대장이 도착했다냥.|A few days later, a black invitation arrived, meow.|何日かして、黒い招待状が届いたにゃ。"],
      ]],
      10: [[
        ["n", "까만 모자를 쓴 친구들이 빙 둘러앉았다냥. 새 친구는 심술 시험을 봐야 한다냥!|Friends in black hats sat in a circle, meow. The new one must take the mischief test, meow!|黒い帽子の子たちが輪になって座っていたにゃ。新しい子は、いじわる試験を受けるにゃ！"],
        ["f", "normal", "우리가 속아 주는 척하겠다냥. 들키지만 말라냥.|We'll pretend to be fooled, meow. Just don't get caught, meow.|私たちがだまされたふりをするにゃ。見つからないようにだけするにゃ。"],
      ], [
        ["n", "합격이다냥! 까만 모자를 선물로 받았다냥.|I passed, meow! They gave me a black hat, meow.|合格にゃ！黒い帽子をもらったにゃ。"],
        ["n", "그런데 마을에 돌아오니, 다들 내 모자를 빤히 쳐다봤다냥.|But back in the village, everyone stared at my hat, meow.|でも村に戻ると、みんなが私の帽子をじーっと見たにゃ。"],
      ]],
      11: [[
        ["g", "의심받을 때는 기록이랑 똑같이 말하면 된다냥. 대답하는 연습을 하자냥.|When you're suspected, just say what the record says, meow. Let's practice answering, meow.|疑われた時は、記録と同じことを言えばいいにゃ。答える練習をするにゃ。"],
        ["f", "happy", "내가 물어본다냥. 그때 어디 있었냥?|I'll ask, meow. Where were you, meow?|私が聞くにゃ。その時どこにいたにゃ？"],
      ], [
        ["h", "smile", "휴, 말하기가 제일 어렵다냥.|Phew, talking is the hardest part, meow.|ふう、話すのが一番難しいにゃ。"],
        ["n", "연습이 끝나고, 둘이서 축제를 구경했다냥.|After practice, the two of us went to see the festival, meow.|練習が終わって、二人でお祭りを見て回ったにゃ。"],
      ]],
      12: [[
        ["f", "worry", "탐정이 [상수도 관리소]에서 킁킁거린다냥. 물이 끊기면 앞발도 못 씻는다냥!|The detective is sniffing around the [water works], meow. No water means no washing paws, meow!|探偵が[水道管理所]でくんくんしてるにゃ。水が止まったら、お手々も洗えないにゃ！"],
        ["h", "firm", "언니여도 오늘은 비밀이다냥. 끝까지 안 들킨다냥!|Even from my cousin, it's a secret today, meow. I won't get caught, meow!|お姉ちゃんでも今日は秘密にゃ。最後まで見つからないにゃ！"],
      ], [
        ["n", "탐정 언니가 딸기잼 병을 두고 갔다냥. 뚜껑 안쪽에 글씨가 있었다냥.|My cousin left a jar of strawberry jam, meow. There was writing inside the lid, meow.|探偵のお姉ちゃんが、いちごジャムのびんを置いていったにゃ。ふたの裏に字があったにゃ。"],
        ["n", "‘마피아도 1분은 쉬어야 한다냥.’|‘Even the Mafia needs a one-minute break, meow.’|「マフィアも1分は休まないとだめにゃ」"],
      ]],
      13: [[
        ["h", "happy", "언니가 준 힌트다냥! 시계만 봐도 알 수 있는 게 있다냥!|A hint from my cousin, meow! The clock alone can tell us things, meow!|お姉ちゃんのヒントにゃ！時計を見るだけで分かることがあるにゃ！"],
        "*",
        ["g", "다음 숨바꼭질은 넘어지는 친구가 많을 거다냥. 일으켜 주는 법도 배우자냥.|Many friends may trip in the next hide-and-seek, meow. Let's learn to help them up, meow.|次のかくれんぼは、転ぶ子が多そうにゃ。起こしてあげる方法も覚えるにゃ。"],
      ], [
        ["f", "happy", "한 번뿐이니까 아껴 두자냥.|It works only once, so let's save it, meow.|一回だけだから、取っておくにゃ。"],
        ["n", "댕! [교회] 종이 울렸는데, 종 옆에는 아무도 없었다냥.|Ding! The [church] bell rang, but nobody was there, meow.|カーン！[教会]の鐘が鳴ったのに、そばには誰もいなかったにゃ。"],
      ]],
      14: [[
        ["f", "think", "살금이는 [교회] 근처에 숨었다냥. 발자국만 남았다냥.|Salgum is hiding near the [church], meow. Only footprints are left, meow.|サルグムは[教会]の近くに隠れたにゃ。足跡だけ残ってるにゃ。"],
        ["h", "happy", "숨기 전이랑 숨은 뒤의 기록을 보면 된다냥!|Just check the records from before and after hiding, meow!|隠れる前と、隠れた後の記録を見ればいいにゃ！"],
      ], [
        ["n", "살금이가 꼬리를 내리고 말했다냥. “메이벨이 또 까만 모자를 썼다냥.”|Salgum lowered that fluffy tail, meow. “Mabel put on the black hat again, meow.”|サルグムがしっぽを下げて言ったにゃ。「メイベルがまた黒い帽子をかぶったにゃ」"],
        ["f", "surprise", "메이벨이냥? 사과한 지 얼마나 됐다고냥!|Mabel, meow? After that apology, meow?|メイベルがにゃ？この前あやまったばかりにゃ！"],
      ]],
      15: [[
        ["h", "worry", "하루 종일 따라다니면 간식 먹을 시간이 없다냥.|If I follow Mabel all day, there's no time for snacks, meow.|一日中ついて回ったら、おやつの時間がなくなるにゃ。"],
        ["g", "방울을 달아 두면 된다냥. 메이벨이 나타나면 딸랑, 알려 준다냥.|Just hang a bell, meow. When Mabel shows up, it goes jingle, meow.|鈴をつけておけばいいにゃ。メイベルが来たら、チリンと教えてくれるにゃ。"],
      ], [
        ["n", "딸랑! 방울이 울렸다냥. 딸랑! 반대쪽에서도 울렸다냥.|Jingle! The bell rang, meow. Jingle! Another one on the other side, meow.|チリン！鈴が鳴ったにゃ。チリン！反対側でも鳴ったにゃ。"],
        ["h", "surprise", "둘이다냥! 둘이서 몰래 온 거다냥!|Two of them, meow! They snuck in together, meow!|二人にゃ！二人でこっそり来たにゃ！"],
      ]],
      16: [[
        ["f", "firm", "하나를 찾아도 끝이 아니다냥. 편들어 준 친구도 잘 보자냥.|Finding one isn't the end, meow. Watch the one who took their side, meow.|一人見つけても終わりじゃないにゃ。かばった子もよく見るにゃ。"],
        ["h", "happy", "둘 다 간식 시간에 초대할 거다냥!|I'll invite them both to snack time, meow!|二人とも、おやつの時間に招待するにゃ！"],
      ], [
        ["n", "둘은 쿠키를 먹고 친구가 됐다냥. 그리고 비밀을 알려 줬다냥.|They ate cookies and became our friends, meow. Then they told us a secret, meow.|二人はクッキーを食べて友だちになったにゃ。そして秘密を教えてくれたにゃ。"],
        ["n", "“곧 무서운 파티가 열린다냥. 폭죽이 아주아주 많다냥.”|“A scary party is coming, meow. With lots and lots of poppers, meow.”|「もうすぐ怖いパーティーがあるにゃ。クラッカーがいっぱいにゃ」"],
      ]],
      17: [[
        ["f", "firm", "무서운 파티라면 친구가 많을수록 좋다냥.|For a scary party, the more friends the better, meow.|怖いパーティーなら、友だちは多いほどいいにゃ。"],
        ["g", "멀리 있는 친구를 곁으로 부르는 법이 있다냥. 배워 보자냥.|There's a way to call faraway friends to your side, meow. Let's learn it, meow.|遠くの友だちをそばに呼ぶ方法があるにゃ。覚えてみるにゃ。"],
      ], [
        ["h", "happy", "이제 언제든 친구를 부를 수 있다냥!|Now I can call friends any time, meow!|これでいつでも友だちを呼べるにゃ！"],
        ["n", "펑! 멀리서 색종이가 눈처럼 날렸다냥.|Bang! Far away, paper confetti fell like snow, meow.|ポン！遠くで紙吹雪が雪みたいに舞ったにゃ。"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄이 있다냥! 지도에 폭탄이 보이면 18초 안에 그 칸에서 나와야 한다냥.|There's a bomb at the [restaurant], meow! If you see one on the map, leave that area within 18 seconds, meow.|[食堂]に爆弾があるにゃ！地図に爆弾が見えたら、18秒以内にそのマスから出るにゃ。"],
        ["h", "firm", "친구를 색종이투성이로 만들었겠다냥? 팡팡이, 나와라냥!|You covered my friend in confetti, meow? Come out, Pang-Pang, meow!|友だちを紙吹雪だらけにしたにゃ？パンパン、出てくるにゃ！"],
      ], [
        ["f", "happy", "이겼으니까 딸기 우유 사 달라냥!|We won, so buy me strawberry milk, meow!|勝ったから、いちごミルクをおごるにゃ！"],
        ["n", "폭죽 상자 바닥에 까만 초대장이 있었다냥. ‘구름 위로 와라. 솜사탕 마왕.’|At the bottom of the popper box was a black invitation, meow. ‘Come above the clouds. The Cotton Candy Overlord.’|クラッカーの箱の底に、黒い招待状があったにゃ。「雲の上へ来い。綿あめの魔王」"],
      ]],
      19: [[
        ["g", "마왕의 마음을 알면 이길 수 있다냥. 세 가지만 생각해 보자냥.|Understand the Overlord's heart and you can win, meow. Just three things to think about, meow.|魔王の気持ちが分かれば勝てるにゃ。三つだけ考えてみるにゃ。"],
        ["h", "think", "마왕은 왜 심술을 부릴까냥?|Why is the Overlord so grumpy, meow?|魔王はどうして意地悪するのかにゃ？"],
      ], [
        ["h", "firm", "우리가 따로따로 있기를 기다리는 거다냥.|The Overlord is waiting for us to split up, meow.|私たちがばらばらになるのを待ってるにゃ。"],
        ["f", "happy", "그럼 다 같이 가자냥!|Then let's all go together, meow!|それなら、みんなで一緒に行くにゃ！"],
      ]],
      20: [[
        ["f", "happy", "솜사탕 구름 위다냥! 푹신푹신하다냥!|We're on a cotton candy cloud, meow! So fluffy, meow!|綿あめの雲の上にゃ！ふかふかにゃ！"],
        ["h", "firm", "마피아는 둘이다냥. 배운 걸 다 쓰자냥!|There are two Mafia, meow. Let's use everything we learned, meow!|マフィアは二人にゃ。習ったことを全部使うにゃ！"],
      ], [
        ["n", "다음 생일 초대장은, 솜사탕이 안 닿는 곳에 붙이기로 했다냥. 마왕의 이름도 맨 위에 적었다냥.|We'll put the next birthday invitation where no cotton candy can reach it, meow. The Overlord's name is at the top, meow.|次の誕生日の招待状は、綿あめが届かない所に貼ることにしたにゃ。魔王の名前も一番上に書いたにゃ。"],
      ]],
    },
    cyber: {
      2: [[
        ["n", "다음 날 밤, 뒷골목에서 신호가 또 하나 꺼졌다. 서명은 ∅.|The next night, another signal died in the back alley. Signed: ∅.|次の夜、裏路地で信号がまたひとつ消えた。署名は∅。"],
        ["f", "firm", "또 네 얼굴이 뜨기 전에, 우리가 먼저 찾자.|Let's find them before your face goes up on the screens again.|またあなたの顔が画面に出る前に、先に見つけよう。"],
        ["h", "firm", "목격 글에서 시각과 장소, 그다음 위치 기록. 순서는 기억해.|Time and place from the witness post, then the location records. I remember.|目撃の投稿で時刻と場所、次に位置記録。順番は覚えてる。"],
      ], [
        ["f", "think", "잡았어. 그런데 이 사람, 부탁을 받고 기록을 지워 줬대.|Got them. But they say someone asked them to erase the records.|捕まえた。でもこの人、頼まれて記録を消したらしい。"],
        ["n", "압수한 단말기에 파일이 하나 있었다. ‘메이벨_대화_원본’.|There was one file on the seized device. ‘Mabel_chat_original’.|押収した端末にファイルがひとつあった。「メイベル_会話_原本」"],
      ]],
      3: [[
        ["f", "normal", "메이벨이 그날 한 말이야. 거짓말이 어디 있는지 보자.|This is what Mabel said that night. Let's see where the lie is.|メイベルがあの夜に言ったこと。どこにうそがあるか見よう。"],
        ["g", "놈은 거짓말도 암호처럼 해. 그날로 되감아서, 말과 기록을 맞춰 봐.|They lie in code. Rewind to that night and match the words to the record.|やつらはうそも暗号みたいにつく。あの夜に巻き戻して、言葉と記録を合わせろ。"],
      ], [
        ["h", "firm", "말은 편집해도 위치 기록은 편집 못 해.|You can edit words, but not the location record.|言葉は編集できても、位置記録は編集できない。"],
        ["n", "그 순간, 도시의 신호등이 전부 같은 색으로 바뀌었다.|At that moment, every light in the city turned the same color.|その瞬間、街の信号が全部同じ色に変わった。"],
      ]],
      4: [[
        ["f", "worry", "[정비소] 앞 도로가 완전히 멈췄어. 잼이 신호를 쥐고 있어.|The road by the [garage] is frozen solid. Jam is holding the signals.|[整備所]の前の道路が完全に止まった。ジャムが信号を握ってる。"],
        ["h", "firm", "시민인 척하고 있겠지. 말과 기록이 다른 쪽이 잼이야.|Pretending to be a citizen, no doubt. Whoever's words don't match the record is Jam.|市民のふりをしてるはず。言葉と記録が違う方がジャムだ。"],
      ], [
        ["n", "차들이 다시 흘렀다. 잼의 장갑에서 칩이 하나 떨어졌다.|Traffic flowed again. A chip fell out of Jam's glove.|車がまた流れ出した。ジャムの手袋からチップがひとつ落ちた。"],
        ["f", "worry", "현상금 목록이야. 맨 위에… 네 이름이 있어.|It's a bounty list. At the top... it's your name.|懸賞金リストだ。一番上に…あなたの名前がある。"],
      ]],
      5: [[
        ["n", "깨어난 피코가 문자를 보냈다. ‘너까지 지워지면 월세는 누가 내?’|Pico woke up and sent a text. ‘If you get erased too, who pays the rent?’|目を覚ましたピコからメッセージが来た。「あなたまで消えたら家賃は誰が払うの？」"],
        ["f", "smile", "월세를 위해서라도 연습하자. 피하는 법, 사라지는 법.|For the rent, then, let's practice. How to dodge, how to disappear.|家賃のためにも練習しよう。かわし方と、消え方。"],
        ["h", "firm", "좋아. 이번엔 안 지워져.|Deal. I'm not getting erased this time.|いいよ。今度は消されない。"],
      ], [
        ["f", "smile", "25초 동안은 아무도 널 못 찾아.|For 25 seconds, nobody can find you.|25秒間は、誰もあなたを見つけられない。"],
        ["n", "밤 11시. 모르는 신호 하나가 천천히 가까워졌다.|11 p.m. An unknown signal was slowly getting closer.|夜11時。知らない信号がひとつ、ゆっくり近づいてきた。"],
      ]],
      6: [[
        ["f", "firm", "꼬리가 붙었어. 셋이 같이 다니면 함부로 손 못 대.|We've got a tail. If we move as three, they won't dare.|尾行がついた。三人で動けば手は出せない。"],
        ["h", "normal", "빨간 핀이 뜨면 사람 많은 쪽으로. 알고 있어.|Red pin, head for the crowd. I know.|赤いピンが出たら人の多い方へ。分かってる。"],
      ], [
        ["n", "추적자의 단말기에는 도시 설비 다섯 곳의 좌표가 찍혀 있었다.|On the tracker's device were the coordinates of five city facilities.|追跡者の端末には、街の設備五か所の座標が入っていた。"],
        ["f", "worry", "놈들, 도시를 통째로 끄려는 거야.|They want to shut down the whole city.|やつら、街ごと落とす気だ。"],
      ]],
      7: [[
        ["g", "좌표 다섯 개. 전부 도시를 움직이는 설비야. 놈들보다 먼저 알아 둬.|Five coordinates. Each one keeps the city running. Learn them before they do.|座標が五つ。全部、街を動かす設備だ。やつらより先に知っておけ。"],
        ["h", "normal", "하나씩 들어가 볼게.|I'll go in one at a time.|ひとつずつ入ってみる。"],
      ], [
        ["f", "smile", "다 외웠지? 이제 뭐가 꺼져도 어디로 갈지 알아.|Got them all? Now, whatever goes down, we know where to go.|全部覚えた？これで何が落ちても、行く場所が分かる。"],
        ["n", "대답하기도 전에, 발밑의 네온이 깜빡이기 시작했다.|Before I could answer, the neon under our feet began to flicker.|答える前に、足元のネオンがちらつき始めた。"],
      ]],
      8: [[
        ["f", "firm", "[전력 관리소]까지 뛰어. 고치면 도시가 다시 숨을 쉬어.|Run to the [power station]. Fix it and the city breathes again.|[電力管理所]まで走って。直せば街がまた息をする。"],
        ["h", "firm", "불부터 켜고, 베티의 접속을 끊어 주자.|Lights first. Then we take Betty offline.|まず明かりをつけて、ベティの接続を切ってやろう。"],
      ], [
        ["n", "전력이 돌아온 순간, 모든 화면에 1초 동안 글자가 떴다.|The second the power returned, words flashed on every screen.|電力が戻った瞬間、全部の画面に1秒だけ文字が出た。"],
        ["a", "worry", "재접속… 성공. 뒤에서 케이블이 뽑혔네. 백업해 두길 잘했다.|Reconnected. They pulled my cable from behind. Good thing I had a backup.|再接続…成功。後ろからケーブルを抜かれた。バックアップがあってよかった。"],
        ["n", "‘∅의 대화방에 오신 것을 환영합니다.’|‘Welcome to the channel of ∅.’|「∅のチャンネルへようこそ」"],
        ["h", "firm", "초대장이네. 위장해서 들어가자.|That's an invitation. Let's go in under cover.|招待状だ。偽装して入ろう。"],
      ]],
      9: [[
        ["g", "위장하려면 마피아의 움직임부터 익혀. 여기는 연습 공간이야.|To go under cover, learn how the Mafia moves first. This is a practice space.|偽装するなら、まずマフィアの動きを覚えろ。ここは練習用の空間だ。"],
        ["f", "smile", "상대는 내가 모아 뒀어. 진짜로 지워지는 사람은 없으니까 걱정 마.|I gathered some opponents. Nobody really gets erased, so don't worry.|相手は集めておいた。本当に消える人はいないから心配しないで。"],
      ], [
        ["h", "think", "혼자 있는 신호가 제일 잘 보이더라. 놈들은 그걸 노려.|A lone signal stands out most. That's what they hunt.|単独の信号が一番目立ってた。やつらはそれを狙う。"],
        ["n", "가짜 신분이 승인됐다. 접속 시각은 오늘 밤.|My fake ID was approved. Access time: tonight.|偽の身分が承認された。接続時刻は今夜。"],
      ]],
      10: [[
        ["n", "불 꺼진 대화방에 접속자가 하나씩 늘었다. 신입은 실력을 증명해야 한다.|In the dark channel, users came on one by one. The newcomer has to prove their skill.|暗いチャンネルに接続者がひとりずつ増えた。新入りは実力を証明しなければならない。"],
        ["f", "normal", "당하는 역은 우리 편이 할게. 넌 들키지만 마.|Our side will play the targets. Just don't get caught.|やられる役は味方がやる。あなたは見つからないで。"],
      ], [
        ["n", "대화방 맨 위층의 열쇠를 받았다. ∅까지 두 걸음 남았다.|I got the key to the top of the channel. Two steps left to ∅.|チャンネル最上階の鍵をもらった。∅まであと二歩。"],
        ["n", "그런데 누군가 내 기록을 한 줄씩 넘겨 보고 있었다.|But someone was going through my records, line by line.|でも誰かが、私の記録を一行ずつめくっていた。"],
      ]],
      11: [[
        ["g", "의심하는 눈이 늘었어. 대답은 짧게, 기록과 똑같이. 연습해 봐.|More eyes are on you. Keep answers short and equal to the record. Practice.|疑う目が増えた。答えは短く、記録とぴったり同じに。練習しろ。"],
        ["f", "smile", "내가 캐물을게. 준비됐지?|I'll grill you. Ready?|私が問い詰めるね。準備はいい？"],
      ], [
        ["h", "normal", "기록과 같은 말만 하면 되는구나.|So I just say what the record says.|記録と同じことだけ言えばいいんだ。"],
        ["n", "새벽. 옥상에는 우리 둘과, 작은 음악 소리뿐이었다.|Before dawn. On the rooftop there was only us, and quiet music.|明け方。屋上には私たち二人と、小さな音楽だけだった。"],
      ]],
      12: [[
        ["f", "worry", "K-9도 감시당하고 있어서 널 봐줄 수 없어. [상수도 관리소]에도 카메라를 깔았대.|K-9 is being watched too and can't let you go. There are cameras at the [water works] as well.|K-9も監視されてるから見逃せない。[水道管理所]にもカメラがある。"],
        ["h", "firm", "그럼 카메라까지 전부 속여 볼게.|Then I'll fool every camera there is.|じゃあ、カメラごと全部だましてみせる。"],
      ], [
        ["n", "카메라가 한 대씩 고개를 돌렸다. 12,480대 모두가.|One by one, the cameras turned away. All 12,480 of them.|カメラが一台ずつ顔をそむけた。12,480台すべてが。"],
        ["n", "K-9이 남긴 파일은 한 줄이었다. ‘놈들의 장비는 1분을 식혀야 한다.’|K-9 left a one-line file. ‘Their gear needs a minute to cool.’|K-9が残したファイルは一行だけだった。「やつらの装備は1分冷やす必要がある」"],
      ]],
      13: [[
        ["f", "think", "1분. 이걸 알면 시각만 보고도 몇 명인지 알 수 있어.|One minute. With that, the times alone tell us how many there are.|1分。これが分かれば、時刻だけで何人いるか分かる。"],
        "*",
        ["g", "다음 놈은 불을 끄고 숨는 걸 좋아해. 불을 켜는 법을 하나 더 배워 둬.|The next one likes to kill the lights and hide. Learn another way to turn them on.|次のやつは明かりを消して隠れるのが好きだ。つける方法をもうひとつ覚えておけ。"],
      ], [
        ["h", "firm", "이제 불이 꺼져도 어디서든 켤 수 있어.|Now I can bring the lights back from anywhere.|これで停電しても、どこからでもつけられる。"],
        ["n", "[교회] 서버에 접속 기록이 떴다. 그런데 사람은 없었다.|An access record appeared at the [church]. But nobody was there.|[教会]に接続記録が出た。でも人はいなかった。"],
      ]],
      14: [[
        ["f", "normal", "[교회]에 기록만 있고 사람이 없어. 고스트야.|At the [church] there's a record, but no person. It's Ghost.|[教会]に記録だけあって人がいない。ゴーストだ。"],
        ["h", "firm", "숨는 건 25초뿐이야. 앞뒤 기록은 그대로 남아.|It can hide for only 25 seconds. The records before and after stay.|隠れられるのは25秒だけ。前後の記録はそのまま残る。"],
      ], [
        ["n", "고스트의 잡음 속에 다른 목소리가 섞여 있었다. “메이벨, 다시 접속해.”|Another voice was hidden in Ghost's static. “Mabel, log back in.”|ゴーストの雑音に別の声が混じっていた。「メイベル、もう一度接続しろ」"],
        ["f", "worry", "메이벨이 돌아왔어.|Mabel is back.|メイベルが戻ってきた。"],
      ]],
      15: [[
        ["h", "think", "하루 종일 화면만 보고 있을 수는 없어.|I can't stare at a screen all day.|一日中画面を見てるわけにはいかない。"],
        ["g", "센서를 깔아. 메이벨이 그 구역에 뜨면 네 단말기가 울릴 거야.|Set a sensor. When Mabel shows up in that zone, your device will ring.|センサーを置け。メイベルがその区域に出たら、端末が鳴る。"],
      ], [
        ["n", "삑. 삑. 서로 다른 구역에서, 동시에 두 번.|Beep. Beep. Twice at once, from two different zones.|ピッ。ピッ。別々の区域から、同時に二回。"],
        ["f", "surprise", "신호가 둘이야!|There are two signals!|信号が二つある！"],
      ]],
      16: [[
        ["f", "firm", "하나를 끊으면 다른 하나가 감싸 줄 거야. 감싼 쪽을 봐.|Cut one and the other will cover for it. Watch the one who covers.|ひとつ切れば、もうひとつがかばう。かばった方を見て。"],
        ["h", "firm", "둘 다 오늘 접속을 끊어 준다.|Both of them go offline today.|二つとも、今日で切断する。"],
      ], [
        ["n", "끌려가던 메이벨이 말했다. “너희 말은 아무도 안 믿어. 증거가 지워지니까.”|Mabel spoke while being dragged off. “Nobody will believe you. The proof gets erased.”|連れて行かれるメイベルが言った。「誰もお前らを信じない。証拠は消えるからな」"],
        ["h", "think", "그럼 모두가 직접 보게 하면 되지.|Then let everyone see it for themselves.|じゃあ、みんなに直接見せればいい。"],
      ]],
      17: [[
        ["g", "방송을 켜. 네가 보는 걸 도시 전체가 보게 돼. 그건 아무도 못 지워.|Go live. The whole city sees what you see. Nobody can erase that.|配信をつけろ。お前の見るものを街じゅうが見る。それは誰にも消せない。"],
        ["f", "smile", "시청자 한 명은 벌써 여기 있어.|You've got your first viewer right here.|視聴者ひとり目は、もうここにいるよ。"],
      ], [
        ["f", "happy", "시청자 4만 명. 이제 널 함부로 못 지워.|Forty thousand viewers. They can't just erase you now.|視聴者4万人。もう簡単には消せない。"],
        ["n", "채팅창에 모르는 이름이 글을 남겼다. ‘선물 뒀어. 00:18.’|A stranger left a line in the chat. ‘Left you a gift. 00:18.’|チャットに知らない名前が書き込んだ。「プレゼントを置いた。00:18」"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄이야! 지도에 폭탄이 보이면 18초 안에 그 칸에서 나와.|Bomb at the [restaurant]! If you see one on the map, leave that area within 18 seconds.|[食堂]に爆弾だ！地図に爆弾が見えたら、18秒以内にそのマスから出ろ。"],
        ["h", "firm", "네가 쓴 전원, 헛되게 안 해. 전부 방송으로 내보낸다.|I won't waste the power you gave me. I'm streaming everything.|あなたが使った電源、無駄にしない。全部配信する。"],
      ], [
        ["n", "충전 표시가 초록색으로 바뀌었다.|The charging light turned green.|充電ランプが緑に変わった。"],
        ["f", "smile", "100%. …그래도 손은 계속 잡고 있어도 돼.|100%. ...You can keep holding my hand, though.|100%。…でも、手はそのまま握ってていいよ。"],
        ["n", "타이머 뒤에는 좌표가 새겨져 있었다. 도시의 가장 깊은 서버, ∅.|Coordinates were carved behind the timer. The deepest server in the city, ∅.|タイマーの裏に座標が刻まれていた。街の一番深いサーバー、∅。"],
      ]],
      19: [[
        ["g", "널을 잡으려면 널처럼 생각해야 해. 세 가지만 물을게.|To catch Null, think like Null. I'll ask you just three things.|ヌルを捕まえるには、ヌルのように考えろ。三つだけ聞く。"],
        ["h", "think", "지우는 쪽의 마음이라….|The mind of the one who erases...|消す側の気持ちか…。"],
      ], [
        ["h", "firm", "우리가 서로 의심하고 흩어지기를 기다리는 거야.|It's waiting for us to doubt each other and scatter.|私たちが疑い合って、ばらばらになるのを待ってるんだ。"],
        ["f", "smile", "그럼 난 끝까지 연결해 둘게.|Then I'll stay connected to the end.|じゃあ、私は最後までつないでおく。"],
      ]],
      20: [[
        ["f", "normal", "마지막 접속이야. 돌아올 때도 같이.|One last login. We come back together too.|最後の接続だよ。帰る時も一緒に。"],
        ["h", "firm", "마피아는 둘. 배운 걸 전부 쓰자.|Two Mafia. Let's use everything we learned.|マフィアは二人。習ったことを全部使おう。"],
      ], [
        ["n", "피코에게서 문자가 왔다. ‘월세 냈어. 오늘 저녁은 네가 사.’|A text came from Pico. ‘Rent's paid. Dinner's on you tonight.’|ピコからメッセージが来た。「家賃払ったよ。今日の夕飯はあなたのおごりね」"],
      ]],
    },
    dungeon: {
      2: [[
        ["n", "지하 1층. 보초가 쓰러진 자리에 횃불만 타고 있었다.|First floor down. Only a torch still burned where the guard had fallen.|地下1階。見張りが倒れた場所に、松明だけが燃えていた。"],
        ["f", "normal", "이번에도 누군가의 얼굴을 쓰고 있을 거야.|I bet it's wearing someone's face again.|今度も誰かの顔をかぶってるはず。"],
        ["h", "firm", "그럼 얼굴 말고 기록을 보자. 목격 글부터.|Then forget faces. We look at records. Witness post first.|じゃあ顔じゃなくて記録を見よう。目撃の投稿から。"],
      ], [
        ["f", "surprise", "잡았어! 그런데 이 녀석, 우리랑 사흘이나 같이 밥을 먹었대.|Got it! But this one ate with us for three whole days.|捕まえた！でもこいつ、私たちと三日も一緒にご飯を食べてたって。"],
        ["n", "놈의 짐에서 메이벨의 일지가 나왔다. ‘거짓말은 태연하게 할 것.’|In its bag was Mabel's journal. ‘Lie with a calm face.’|荷物からメイベルの日誌が出てきた。「うそは平気な顔でつくこと」"],
      ]],
      3: [[
        ["f", "normal", "메이벨이 재판에서 한 말들이야. 지금 보니 이상한 데가 있어.|This is what Mabel said at the trial. Something is off.|メイベルが裁判で言ったこと。今見ると変な所がある。"],
        ["g", "혀는 거짓을 말해도 장부는 그러지 못하오. 그날로 돌아가 둘을 맞춰 보시오.|The tongue may lie, the ledger cannot. Go back to that night and compare the two.|舌はうそをついても帳簿はつけぬ。あの夜に戻り、二つを照らし合わせられよ。"],
      ], [
        ["h", "firm", "얼굴도 말도 훔칠 수 있지만, 발자취는 못 훔쳐.|It can steal a face and a voice, but not a trail.|顔も言葉も盗めるけど、足跡は盗めない。"],
        ["n", "아래층으로 가는 길. 커다란 철문이 앞을 막았다.|On the way down, a huge iron door blocked the path.|下の階へ続く道。大きな鉄の扉が行く手をふさいだ。"],
      ]],
      4: [[
        ["f", "worry", "[정비소]로 가는 길도 저 문 하나뿐이야. 모두 발이 묶였어.|That door is the only way to the [garage]. Everyone is stuck.|[整備所]へ行く道もあの扉だけ。みんな足止めされてる。"],
        ["h", "firm", "브룬은 동료인 척 숨어 있어. 말과 기록이 다른 사람을 찾자.|Brun is hiding as one of us. Find the one whose words don't match the record.|ブルンは仲間のふりをして隠れてる。言葉と記録が違う人を探そう。"],
      ], [
        ["n", "철문 너머에는 초상화가 가득 걸려 있었다. 모두 사라진 사람들이었다.|Beyond the door hung rows of portraits. All of them were people who had vanished.|扉の向こうには肖像画がずらりと並んでいた。みんな消えた人たちだった。"],
        ["f", "worry", "마지막 액자에 네 이름이 있어. 그림은… 아직 비었고.|Your name is on the last frame. The picture is... still blank.|最後の額にあなたの名前がある。絵は…まだ空っぽ。"],
      ]],
      5: [[
        ["g", "그대의 얼굴을 노리는 자가 있소. 우선 살아남는 법부터 익히시오.|Someone wants your face. First, learn how to stay alive.|そなたの顔を狙う者がおる。まずは生き残る術を覚えられよ。"],
        ["h", "firm", "저 액자는 영영 비워 두게 해야겠네.|Then let's keep that frame empty forever.|あの額はずっと空のままにしてもらう。"],
      ], [
        ["f", "smile", "약초 냄새 난다. …싫다는 건 아니고.|You smell like herbs. ...Not that I mind.|薬草の匂いがする。…嫌だってわけじゃないよ。"],
        ["n", "횃불이 흔들렸다. 우리 뒤로 발소리가 하나 더 있었다.|The torch flickered. Behind us was one more set of footsteps.|松明が揺れた。私たちの後ろに、足音がもうひとつあった。"],
      ]],
      6: [[
        ["f", "firm", "횃불 하나에 셋이야. 절대 떨어지지 마.|One torch, three of us. Don't fall behind.|松明ひとつに三人。絶対に離れないで。"],
        ["h", "normal", "빨간 핀이 보이면 동료들 곁으로. 알고 있어.|Red pin, back to our companions. I know.|赤いピンが見えたら仲間の所へ。分かってる。"],
      ], [
        ["n", "뒤따르던 자가 달아나며 도면을 흘렸다. 방 다섯 개에 붉은 표시가 있었다.|The one following us fled and dropped a floor plan. Five rooms were marked in red.|後をつけていた者が逃げながら図面を落とした。五つの部屋に赤い印があった。"],
        ["g", "허허, 저 방들은 나도 오랜만이오. 함께 가 봅시다.|Ho ho, it has been a while since I saw those rooms. Let us go together.|ほっほ、あの部屋はわしも久しぶりじゃ。共に参ろう。"],
      ]],
      7: [[
        ["g", "붉은 표시가 있던 방 다섯 곳이오. 쓸모를 알면 그대의 무기가 되오.|These are the five marked rooms. Know their use and they become your weapons.|赤い印のあった五つの部屋だ。使い道を知れば、そなたの武器になる。"],
        ["h", "normal", "놈들이 노리기 전에 봐 두자.|Let's see them before the enemy gets there.|やつらに狙われる前に見ておこう。"],
      ], [
        ["f", "smile", "이제 눈 감고도 찾아가겠어.|I could find them with my eyes closed now.|もう目をつぶってても行けるよ。"],
        ["n", "그때 천장에서, 수천 개의 날갯소리가 쏟아져 내렸다.|Then, from the ceiling, came the sound of a thousand wings.|その時、天井から何千もの羽音が降ってきた。"],
      ]],
      8: [[
        ["f", "firm", "[전력 관리소]의 불씨만 살리면 돼. 같이 가자.|We only need to rekindle the [power station]. Let's go together.|[電力管理所]の火種を起こせばいい。一緒に行こう。"],
        ["h", "firm", "불이 돌아오면 여왕도 숨을 곳이 없어.|When the fire returns, the Queen has nowhere to hide.|火が戻れば、女王も隠れる場所がない。"],
      ], [
        ["n", "여왕이 재가 되며 속삭였다. “천 개의 얼굴은… 이미 너희 사이에….”|Turning to ash, the Queen whispered. “The Thousand Faces... already walks among you...”|女王は灰になりながらささやいた。「千の顔は…すでにお前たちの中に…」"],
        ["a", "worry", "부활석이 없었으면 큰일 날 뻔했네. …목덜미가 아직도 서늘하다.|I would be gone without the revival stone. My neck still feels cold.|復活の石がなかったら危なかった。首筋がまだひんやりする。"],
        ["h", "firm", "그들 무리에 들어가 봐야 누군지 알 수 있어.|I have to join their ranks to learn who it is.|あいつらの群れに入らないと、誰なのか分からない。"],
      ]],
      9: [[
        ["g", "숨어들려면 그들처럼 굴 줄 알아야 하오. 길드 사람들과 먼저 연습하시오.|To slip in, you must act like them. Practice with the guild first.|忍び込むには、やつらのように振る舞わねばならぬ。まずギルドの者と稽古されよ。"],
        ["f", "smile", "나도 연습 상대야. 봐주지 마.|I'm one of your targets too. Don't go easy on me.|私も練習相手だよ。手加減しないで。"],
      ], [
        ["f", "surprise", "방금 눈빛, 진짜인 줄 알았어.|That look in your eyes. I thought it was real.|今の目つき、本物かと思った。"],
        ["h", "think", "혼자 떨어진 사람이 제일 위험해. 이제 확실히 알았어.|Whoever strays alone is in the most danger. Now I'm sure of it.|一人で離れた人が一番危ない。はっきり分かった。"],
        ["n", "밤이 되자, 얼굴 없는 사자가 나를 데리러 왔다.|At nightfall, a faceless messenger came for me.|夜になると、顔のない使者が私を迎えに来た。"],
      ]],
      10: [[
        ["n", "가면들의 연회. 새로 온 자는 사냥 솜씨를 보여야 한다고 했다.|A feast of masks. The newcomer had to show their skill at the hunt.|仮面たちの宴。新しく来た者は狩りの腕を見せねばならないという。"],
        ["f", "normal", "쓰러지는 역은 길드 사람들이 맡았어. 들키지만 마.|The guild will play the fallen. Just don't get caught.|倒れる役はギルドの人たちが引き受けた。見つからないで。"],
      ], [
        ["n", "내 앞에 가면이 하나 놓였다. 천 개의 얼굴이 곧 만나겠다고 했다.|A mask was set before me. The Thousand Faces would see me soon.|私の前に仮面がひとつ置かれた。千の顔が、じきに会うという。"],
        ["n", "하지만 길드로 돌아오자, 떠들썩하던 방이 조용해졌다.|But when I returned to the guild, the noisy hall fell silent.|でもギルドに戻ると、にぎやかだった部屋が静まり返った。"],
      ]],
      11: [[
        ["g", "사람들이 그대를 수상히 여기오. 기록과 어긋나지 않게 답하는 법을 익히시오.|People find you suspicious. Learn to answer in line with the record.|皆がそなたを怪しんでおる。記録と食い違わぬ答え方を覚えられよ。"],
        ["f", "firm", "내가 재판관 할게. 그때 어디 있었어?|I'll be the judge. Where were you at the time?|私が裁判官をやる。その時どこにいた？"],
      ], [
        ["h", "normal", "사실만 말하는데도 떨리는구나.|I only told the truth, and still my voice shook.|本当のことだけ言うのに、震えるんだね。"],
        ["n", "돌아가는 갱도에서, 작은 빛이 하나둘 떠올랐다.|In the tunnel on the way back, tiny lights rose one by one.|帰りの坑道で、小さな光がひとつ、またひとつ浮かんだ。"],
      ]],
      12: [[
        ["f", "worry", "성기사는 맹세 때문에 봐줄 수 없대. [상수도 관리소]까지 지키고 섰어.|The Paladin's oath allows no mercy. Even the [water works] is guarded.|聖騎士は誓いのせいで見逃せないって。[水道管理所]まで見張ってる。"],
        ["h", "firm", "왕녀인 것도, 숨어든 것도 오늘은 비밀이야.|That I'm the princess, that I'm undercover. Both stay secret today.|王女なのも、忍び込んだのも、今日は秘密。"],
      ], [
        ["n", "로웬이 검을 거두고 고개를 숙였다. “다음에는 그대의 검이 되겠습니다.”|Rowen sheathed the sword and bowed. “Next time, I shall be your blade.”|ローウェンは剣を収めて頭を下げた。「次は、あなたの剣となりましょう」"],
        ["n", "그리고 낮게 덧붙였다. “마피아도 한 번 베면 1분은 숨을 고릅니다.”|Then, in a low voice: “After each strike, even the Mafia needs a minute.”|そして低く付け加えた。「マフィアも一度斬れば、1分は息を整えます」"],
      ]],
      13: [[
        ["h", "think", "1분이라…. 그걸 알면 셀 수 있어.|One minute... With that, I can count.|1分か…。それが分かれば数えられる。"],
        "*",
        ["g", "다음 상대는 붙잡아 두지 않으면 벽으로 스며든다 하오. 감옥 쓰는 법을 배워 두시오.|They say the next foe melts into the walls unless held. Learn to use the jail.|次の相手は、捕らえておかねば壁に溶け込むという。牢の使い方を覚えられよ。"],
      ], [
        ["f", "smile", "한 번 잠그면, 그동안은 안심이네.|Once it's locked, we're safe for a while.|一度閉めれば、その間は安心だね。"],
        ["n", "[교회]에서 횃불을 들자, 그림자 하나가 한 박자 늦게 따라왔다.|At the [church] I raised the torch. One shadow moved a beat too late.|[教会]で松明を掲げると、影がひとつ、一拍遅れてついてきた。"],
      ]],
      14: [[
        ["f", "firm", "[교회] 벽 속을 걸어 다녀. 눈으로는 못 찾아.|It walks inside the walls of the [church]. Eyes won't find it.|[教会]の壁の中を歩き回ってる。目では見つけられない。"],
        ["h", "firm", "모습은 잠깐만 숨길 수 있어. 사건 앞뒤의 기록을 보자.|It can hide only for a moment. Check the records before and after.|姿を隠せるのは少しの間だけ。事件の前後の記録を見よう。"],
      ], [
        ["n", "녹스가 사라진 자리에 열쇠가 떨어져 있었다. 메이벨의 감옥 열쇠였다.|A key lay where Nox had vanished. The key to Mabel's cell.|ノクスが消えた場所に鍵が落ちていた。メイベルの牢の鍵だった。"],
        ["f", "surprise", "메이벨이 탈옥했어!|Mabel broke out!|メイベルが脱獄した！"],
      ]],
      15: [[
        ["f", "worry", "이 넓은 던전을 하루 종일 따라다닐 수는 없어.|We can't follow someone through this whole dungeon all day.|この広いダンジョンを一日中つけ回すのは無理。"],
        ["g", "문마다 경보 마법을 거시오. 메이벨이 지나가면 그대에게 울릴 것이오.|Cast an alarm on the doors. When Mabel passes, it will ring for you.|扉ごとに警報の魔法をかけられよ。メイベルが通れば、そなたに鳴り響く。"],
      ], [
        ["n", "경보가 울렸다. 위층에서 한 번, 아래층에서 한 번. 거의 동시에.|The alarm rang. Once above, once below. Almost at once.|警報が鳴った。上の階で一度、下の階で一度。ほぼ同時に。"],
        ["h", "surprise", "둘이야. 변장한 자가 둘이었어!|Two. There were two of them in disguise!|二人だ。変装した者が二人いたんだ！"],
      ]],
      16: [[
        ["f", "firm", "둘은 서로를 감싸 줄 거야. 편드는 쪽을 봐.|They'll cover for each other. Watch who takes sides.|二人はかばい合うはず。肩を持つ方を見て。"],
        ["h", "firm", "길드 사람들 얼굴, 더는 못 훔치게 해.|They won't steal another face from this guild.|ギルドのみんなの顔、もう盗ませない。"],
      ], [
        ["n", "두 가면이 벗겨졌다. 안쪽에 같은 글이 있었다. ‘옥좌로 가는 길은 없다.’|Both masks came off. The same words were inside. ‘There is no road to the throne.’|二つの仮面が外れた。内側に同じ文字があった。「玉座へ続く道はない」"],
        ["g", "길이 없다면, 문을 열면 되오.|If there is no road, we open a door.|道がなければ、門を開けばよい。"],
      ]],
      17: [[
        ["g", "옛 왕가에 전해지던 주문이 있소. 이제 그대에게 돌려줄 때가 되었소.|There is a spell of the old royal house. It is time to return it to you.|古き王家に伝わる呪文がある。そなたに返す時が来たようだ。"],
        ["h", "surprise", "…길드장님, 언제부터 알고 있었어?|...Guildmaster, how long have you known?|…ギルド長、いつから知ってたの？"],
      ], [
        ["f", "smile", "이제 어디로든 갈 수 있네. …나도 데려갈 거지?|You can go anywhere now. ...You'll take me too, right?|もうどこへでも行けるね。…私も連れてってくれるよね？"],
        ["n", "대답하려는데, 마루 밑에서 심지 타는 소리가 났다.|I was about to answer when I heard a fuse burning under the floor.|答えようとした時、床下から導火線の燃える音がした。"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄이 있소! 지도에 폭탄이 보이면 18초 안에 그 칸을 벗어나시오!|A bomb in the [restaurant]! If you see one on the map, leave that area within 18 seconds!|[食堂]に爆弾だ！地図に爆弾が見えたら、18秒以内にそのマスを離れられよ！"],
        ["h", "firm", "내 기사를 다치게 했어. 그렘, 절대 용서 안 해.|You hurt my knight. I will never forgive you, Grem.|私の騎士を傷つけた。グレム、絶対に許さない。"],
      ], [
        ["n", "천막 안. 친구가 눈을 뜨자마자 방패부터 찾았다.|In the tent, my friend woke and reached for the shield first.|天幕の中。友達は目を開けるなり、盾を探した。"],
        ["f", "smile", "명령대로… 안 죽었어.|As ordered... I didn't die.|命令どおり…死ななかったよ。"],
        ["n", "재 속에서 왕가의 문이 드러났다. 그 너머가 마지막 층이었다.|The royal gate emerged from the ashes. Beyond it lay the last floor.|灰の中から王家の門が現れた。その先が最後の階だった。"],
      ]],
      19: [[
        ["g", "천 개의 얼굴을 벗기려면 그 얼굴이 되어 봐야 하오. 세 가지만 묻겠소.|To strip the Thousand Faces, you must become one. I shall ask three things.|千の顔をはがすには、その顔になってみねばならぬ。三つだけ問おう。"],
        ["h", "think", "좋아. 잠깐만 그자가 되어 볼게.|All right. I'll be that one for a moment.|うん。少しだけ、あいつになってみる。"],
      ], [
        ["h", "firm", "그자는 우리가 서로 못 믿게 되기를 기다려.|It's waiting for us to stop trusting each other.|あいつは、私たちが信じ合えなくなるのを待ってる。"],
        ["f", "smile", "난 네가 누구 얼굴을 하고 있어도 알아봐.|I'd know you behind any face.|私は、あなたが誰の顔をしてても分かるよ。"],
      ]],
      20: [[
        ["f", "normal", "암호를 정하자. 가짜가 섞이면 구별하게. ‘별 보러 가자.’|Let's have a password, in case of fakes. ‘Let's go see the stars.’|合言葉を決めよう。偽者が混じっても分かるように。「星を見に行こう」"],
        ["h", "firm", "좋아. 마피아는 둘, 배운 걸 전부 쓰자.|Good. Two Mafia. Let's use everything we learned.|いいね。マフィアは二人、習ったことを全部使おう。"],
      ], [
        ["n", "성문 앞에서 하린이 고개를 숙였다. “그날, 얼굴만 보고 의심해서 미안해.”|At the castle gate, Harin bowed. “I'm sorry I judged you by a face that night.”|城門の前でハリンが頭を下げた。「あの日、顔だけ見て疑ってごめん」"],
      ]],
    },
    pirate: {
      2: [[
        ["n", "선장이 되고 첫 항구. 술통 뒤에 선원 하나가 쓰러져 있었다.|Our first port with me as captain. A sailor lay behind the barrels.|船長になって最初の港。樽の陰に船乗りがひとり倒れていた。"],
        ["f", "firm", "선장, 첫 일거리야. 본 사람이 남긴 글부터 찾자.|Captain, your first job. Let's find what the witness wrote.|船長、最初の仕事だよ。見た人の書き込みから探そう。"],
        ["h", "firm", "뱃길은 거짓말을 안 하지. 그때 여기 있던 놈을 찾자!|Sea routes don't lie. Find who was here at the time!|航路はうそをつかない。その時ここにいたやつを探そう！"],
      ], [
        ["f", "happy", "이제 아무도 너보고 신참이라고 안 하겠는데?|Nobody's going to call you a rookie anymore.|もう誰も新入りなんて呼ばないね。"],
        ["n", "잡힌 놈이 이를 갈았다. “메이벨은 허풍을 떨다 들켰지. 난 운이 없었을 뿐이야.”|The culprit growled. “Mabel got caught bragging. I was just unlucky.”|捕まったやつが歯ぎしりした。「メイベルはほらを吹いてばれた。俺は運が悪かっただけだ」"],
      ]],
      3: [[
        ["h", "think", "메이벨이 뭐라고 허풍을 떨었더라?|What was it Mabel bragged about?|メイベルは何てほらを吹いたんだっけ？"],
        ["g", "뱃사람은 허풍이 심하지. 그날로 돌아가 말과 뱃길을 맞춰 보게.|Sailors love tall tales. Go back to that night and match the words to the routes.|船乗りはほら吹きじゃ。あの夜に戻って、言葉と航路を合わせてみよ。"],
      ], [
        ["h", "happy", "허풍은 물거품이 돼도 뱃길은 남는다!|Tall tales turn to foam, but the route stays!|ほらは泡になっても、航路は残る！"],
        ["n", "그때, 배 밑에서 쇠사슬 끄는 소리가 났다.|Just then, chains scraped beneath the ship.|その時、船の下で鎖を引きずる音がした。"],
      ]],
      4: [[
        ["f", "worry", "[정비소]로 가는 배까지 전부 묶였어. 헤엄쳐 갈 수도 없고.|Even the boats to the [garage] are chained. And we can't swim there.|[整備所]へ行く船まで全部つながれた。泳いで行くわけにもいかないし。"],
        ["h", "firm", "모르간은 선원인 척 숨어 있어. 말과 뱃길이 다른 놈을 찾자.|Morgan is hiding as a sailor. Find the one whose words don't match the route.|モルガンは船乗りのふりをしてる。言葉と航路が違うやつを探そう。"],
      ], [
        ["n", "닻줄이 끊어지자 종이 한 장이 떠올랐다. 현상금 벽보였다.|When the anchor line snapped, a sheet of paper floated up. A wanted poster.|錨の綱が切れると、紙が一枚浮かんできた。手配書だった。"],
        ["f", "worry", "선장, 이거… 네 얼굴인데?|Captain, this is... your face.|船長、これ…あなたの顔だよ？"],
      ]],
      5: [[
        ["h", "surprise", "내 목에 현상금이? …생각보다 싸네.|A bounty on my head? ...Cheaper than I thought.|私の首に懸賞金？…思ったより安いね。"],
        ["g", "웃을 일이 아닐세. 사냥꾼이 몰려올 테니 피하는 법부터 익히게.|This is no joke. Hunters will come, so learn to get away first.|笑い事ではない。賞金稼ぎが来るぞ。まず逃げ方を覚えよ。"],
      ], [
        ["f", "happy", "코인을 나눠 줬더니 다들 네 편이래!|You shared your coins, and now they're all on your side!|コインを分けたら、みんなあなたの味方だって！"],
        ["n", "물안개 속에, 불을 끈 배 한 척이 따라오고 있었다.|In the mist, a ship with no lights was following us.|もやの中を、明かりを消した船が一隻ついてきていた。"],
      ]],
      6: [[
        ["f", "firm", "혼자 떠다니면 잡혀. 셋이 붙어 가자.|Drift alone and you're caught. We sail as three.|一人で漂ってたら捕まる。三人で固まって行こう。"],
        ["h", "normal", "빨간 핀이 보이면, 사람 많은 섬으로 키를 돌린다!|If a red pin shows, I turn the wheel to a crowded island!|赤いピンが見えたら、人の多い島へ舵を切る！"],
      ], [
        ["n", "뒤쫓던 배에서 해도를 찾았다. 섬 다섯 곳에 해골 표시가 있었다.|On the ship behind us we found a chart. Five islands were marked with skulls.|追ってきた船で海図を見つけた。五つの島にどくろの印があった。"],
        ["f", "surprise", "블랙코트가 노리는 섬들이야!|These are the islands Blackcoat is after!|ブラックコートが狙ってる島だ！"],
      ]],
      7: [[
        ["g", "해골 표시가 있던 다섯 곳일세. 쓸 줄 아는 자가 임자지.|These are the five with skulls. They belong to whoever knows how to use them.|どくろの印があった五か所じゃ。使い方を知る者のものよ。"],
        ["h", "happy", "블랙코트보다 먼저 둘러보자!|Let's look around before Blackcoat does!|ブラックコートより先に見て回ろう！"],
      ], [
        ["f", "smile", "다 표시해 뒀어. 이제 어디로 갈지 헤매지 않겠네.|I marked them all. No more getting lost.|全部印をつけたよ。もう行き先に迷わないね。"],
        ["n", "마지막 섬을 떠날 때, 등 뒤의 불빛이 뚝 끊겼다.|As we left the last island, the light behind us went out.|最後の島を離れる時、背後の明かりがぷつりと消えた。"],
      ]],
      8: [[
        ["f", "firm", "저 불빛은 미끼야. [전력 관리소]를 고쳐야 진짜 등대가 켜져.|That light is bait. The real one comes back when we fix the [power station].|あの光はおとり。[電力管理所]を直せば本物の灯台がつく。"],
        ["h", "firm", "좋아, 진짜 불을 켜고 앙글라를 찾자!|Right, light the real one and find Angla!|よし、本物の明かりをつけてアングラを探そう！"],
      ], [
        ["n", "등대가 켜지자 수평선에 검은 돛이 보였다. 그리고 곧 사라졌다.|The lighthouse lit up, and black sails showed on the horizon. Then they were gone.|灯台がつくと、水平線に黒い帆が見えた。そしてすぐに消えた。"],
        ["a", "worry", "푸하! 따뜻한 불빛인 줄 알았는데… 이빨이었네.|Pwah! I followed a warm light underwater… and it was teeth.|ぷはっ！水の中で温かい明かりについて行ったら…牙だった。"],
        ["h", "think", "쫓아가면 도망간다 이거지. 그럼 놈들의 배에 타면 돼.|So it runs when chased. Then I'll board one of their ships.|追えば逃げるわけね。それなら、あいつらの船に乗ればいい。"],
      ]],
      9: [[
        ["g", "놈들의 배에 타려면 놈들처럼 굴 줄 알아야지. 갑판에서 연습해 보게.|To board their ship, you must act like them. Practice on deck first.|やつらの船に乗るなら、やつらのように振る舞わねばな。甲板で稽古してみよ。"],
        ["f", "happy", "쓰러지는 연기는 내가 제일 잘해. 걱정 마.|Nobody falls over better than I do. Don't worry.|倒れる演技は私が一番うまいから。心配しないで。"],
      ], [
        ["h", "think", "혼자 있는 선원부터 눈에 들어왔어. 앞으로 둘씩 다니게 하자.|I noticed the lone sailor first. From now on, everyone goes in pairs.|一人でいる船乗りから目に入った。これからは二人ずつで動かそう。"],
        ["n", "밤바다에 휘파람 소리가 들렸다. 놈들의 배가 왔다.|A whistle crossed the night sea. Their ship had come.|夜の海に口笛が響いた。やつらの船が来た。"],
      ]],
      10: [[
        ["n", "낯선 갑판. 새로 탄 사람은 실력을 보여야 한다고 했다.|A strange deck. Newcomers had to show what they could do.|見知らぬ甲板。新しく乗った者は腕を見せねばならないという。"],
        ["f", "normal", "당하는 척은 우리 선원들이 할게. 들키지만 마, 선장.|Our crew will pretend to be hit. Just don't get caught, Captain.|やられるふりはうちの船員がやる。見つからないでね、船長。"],
      ], [
        ["n", "놈들이 잔을 부딪쳤다. 블랙코트의 선실 열쇠가 눈앞에서 흔들렸다.|They raised their cups. The key to Blackcoat's cabin swung before my eyes.|やつらが杯を鳴らした。ブラックコートの船室の鍵が目の前で揺れた。"],
        ["n", "그런데 갑판 구석에서, 누군가 내 이야기를 수군거렸다.|But in a corner of the deck, someone was whispering about me.|でも甲板の隅で、誰かが私のうわさをしていた。"],
      ]],
      11: [[
        ["g", "의심을 받을수록 말은 뱃길과 맞아야 하네. 대답하는 연습을 해 보세.|The more they doubt you, the more your words must match the route. Let's practice.|疑われるほど、言葉は航路と合っていなければならん。答える稽古をしよう。"],
        ["f", "happy", "내가 제일 무서운 선원 할게. 야, 너 어디 있었어!|I'll be the scariest sailor. Hey, where were you!|私が一番怖い船乗りをやる。おい、どこにいた！"],
      ], [
        ["h", "smile", "허풍보다 사실이 더 어렵네.|The truth is harder than bragging.|ほらより本当のことの方が難しいね。"],
        ["n", "소란이 가라앉고, 바다에 별이 내려앉았다.|The noise died down, and stars settled on the sea.|騒ぎが静まり、海に星が降りてきた。"],
      ]],
      12: [[
        ["f", "worry", "제독은 부하들이 보고 있어서 널 봐줄 수 없어. 망원경이 [상수도 관리소]에 있대.|With the navy watching, the Admiral can't let you go. The spyglass is at the [water works].|部下が見ているから、提督は見逃せない。望遠鏡は[水道管理所]にあるって。"],
        ["h", "firm", "화내는 것도, 우는 것도 나중이야. 오늘은 끝까지 숨는다.|Anger and tears can wait. Today I hide to the end.|怒るのも泣くのも後。今日は最後まで隠れる。"],
      ], [
        ["n", "제독은 대포를 거두었다. 떠나는 배에서 병 하나가 던져졌다.|The Admiral drew back the cannons. A bottle was tossed from the leaving ship.|提督は大砲を引いた。去っていく船から瓶がひとつ投げられた。"],
        ["n", "병 속의 편지. ‘마피아도 1분은 쉰다. 살아라, 꼬마야.’|A letter inside. ‘Even the Mafia rests a minute. Live, little one.’|瓶の中の手紙。「マフィアも1分は休む。生きろ、ちび」"],
      ]],
      13: [[
        ["h", "smile", "제독이 준 편지, 이거 꽤 쓸 만한데?|The Admiral's letter. This is actually useful.|提督の手紙、これかなり使えるよ。"],
        "*",
        ["f", "worry", "다음 바다에는 안개가 낀대. 누가 빠져도 안 보일 거야.|They say there's fog ahead. If someone falls in, we won't see it.|次の海は霧だって。誰が落ちても見えないよ。"],
      ], [
        ["f", "normal", "건져 올리는 건 한 번뿐이야. 아껴 쓰자.|We can pull someone out only once. Let's save it.|引き上げられるのは一度だけ。大事に使おう。"],
        ["n", "안개 속에서 노랫소리가 들렸다. [교회] 쪽이었다.|A song came through the fog. From the [church].|霧の中から歌声が聞こえた。[教会]の方だった。"],
      ]],
      14: [[
        ["f", "worry", "언니는 [교회] 쪽 안개에 숨어 있어. …꼭 데려오고 싶어.|My sister is hiding in the fog by the [church]. ...I want to bring her back.|お姉ちゃんは[教会]の方の霧に隠れてる。…絶対連れて帰りたい。"],
        ["h", "firm", "숨는 건 25초뿐이야. 노래가 끊긴 때의 기록을 보자.|She can hide for only 25 seconds. Check the records from when the song stops.|隠れられるのは25秒だけ。歌が途切れた時の記録を見よう。"],
      ], [
        ["n", "미라는 동생을 한 번 꼭 안아 주었다. 그리고 떠나기 전에 말했다.|Mira held her sister tight. Then, before leaving, she spoke.|ミラは妹を一度ぎゅっと抱きしめた。そして去る前に言った。"],
        ["n", "“메이벨이 돌아왔어. 이번엔 블랙코트의 배를 타고.”|“Mabel is back. This time on Blackcoat's ship.”|「メイベルが戻ってきた。今度はブラックコートの船に乗って」"],
      ]],
      15: [[
        ["h", "firm", "날 상어 밥으로 만들려던 그 녀석이?|The one who tried to feed me to the sharks?|私をサメのエサにしようとしたあいつが？"],
        ["g", "돛대 위에 망보는 이를 세우게. 메이벨이 나타나면 바로 종이 울릴 걸세.|Put a lookout on the mast. The bell rings as soon as Mabel appears.|マストに見張りを立てよ。メイベルが現れたら、すぐに鐘が鳴る。"],
      ], [
        ["n", "땡! 왼쪽에서 종이 울렸다. 땡! 오른쪽에서도 울렸다.|Clang! A bell on the left. Clang! And one on the right.|カン！左で鐘が鳴った。カン！右でも鳴った。"],
        ["f", "surprise", "둘이야, 선장! 한패가 있었어!|Two of them, Captain! Mabel had a partner!|二人だよ、船長！仲間がいたんだ！"],
      ]],
      16: [[
        ["f", "firm", "한 놈을 던져도 다른 놈이 시치미를 뗄 거야. 편들던 놈을 봐.|Toss one overboard and the other will play dumb. Watch who took sides.|一人放り出しても、もう一人がとぼけるはず。肩を持ったやつを見て。"],
        ["h", "firm", "좋아, 둘 다 상대해 주지!|Fine, I'll take them both on!|いいよ、二人まとめて相手になる！"],
      ], [
        ["n", "묶인 메이벨이 웃었다. “착한 선장은 블랙코트를 못 이겨.”|Tied up, Mabel laughed. “A nice captain can't beat Blackcoat.”|縛られたメイベルが笑った。「お人よしの船長じゃ、ブラックコートには勝てない」"],
        ["h", "smile", "그럼 오늘부터 진짜 해적이 되지, 뭐.|Then I'll just become a real pirate today.|じゃあ今日から本物の海賊になるだけだよ。"],
      ]],
      17: [[
        ["f", "smile", "빼앗는 건 나쁜 놈들 것만이다? 약속.|We only take from the bad ones, okay? Promise.|奪うのは悪いやつからだけだよ？約束。"],
        ["h", "happy", "당연하지. 보물은 나누려고 모으는 거야!|Of course. Treasure is for sharing!|当たり前。宝は分けるために集めるの！"],
      ], [
        ["f", "happy", "선장, 이제 제법 해적 같은데?|You look like a proper pirate now, Captain.|船長、なかなか海賊らしくなったね。"],
        ["n", "잔치를 하려고 술통을 열었는데, 화약 냄새가 났다.|We opened a barrel for the feast. It smelled of gunpowder.|宴を開こうと樽を開けたら、火薬の匂いがした。"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄일세! 지도에 폭탄이 보이면 18초 안에 그 자리를 뜨게!|A bomb at the [restaurant]! If you see one on the map, clear out within 18 seconds!|[食堂]に爆弾じゃ！地図に爆弾が見えたら、18秒以内にそこを離れよ！"],
        ["h", "firm", "내 친구를 바다에 빠뜨렸겠다? 바바라, 각오해.|You knocked my friend into the sea? Get ready, Barbara.|私の友達を海に落としたね？バーバラ、覚悟して。"],
      ], [
        ["n", "흠뻑 젖은 친구가 담요 속에서 웃었다.|Soaked to the skin, my friend smiled from inside a blanket.|ずぶ濡れの友達が毛布の中で笑った。"],
        ["f", "smile", "거봐, 건져 줄 줄 알았다니까.|See? I knew you'd pull me out.|ほらね、引き上げてくれるって分かってた。"],
        ["n", "화약통 바닥에 뱃길이 그려져 있었다. 블랙코트에게 가는 길이었다.|A route was drawn at the bottom of the keg. The way to Blackcoat.|火薬樽の底に航路が描かれていた。ブラックコートへ続く道だった。"],
      ]],
      19: [[
        ["g", "블랙코트를 잡으려면 그자의 머릿속에 들어가 봐야 하네. 세 가지만 묻지.|To catch Blackcoat, you must get inside that head. Just three questions.|ブラックコートを捕まえるには、あやつの頭の中に入らねばな。三つだけ聞こう。"],
        ["h", "think", "좋아, 오늘만 블랙코트가 되어 볼게.|Fine, I'll be Blackcoat for today.|いいよ、今日だけブラックコートになってみる。"],
      ], [
        ["h", "firm", "놈은 우리가 서로 의심하다 흩어지기를 기다리는 거야.|Blackcoat is waiting for us to doubt each other and split up.|あいつは、私たちが疑い合ってばらばらになるのを待ってる。"],
        ["f", "smile", "그럼 밧줄로 묶을까? 너랑 나랑.|Then shall we tie a rope? You and me.|じゃあロープで結ぶ？あなたと私を。"],
      ]],
      20: [[
        ["f", "normal", "검은 돛이 보여! 어디까지든 같이 간다고 했지?|Black sails ahead! I said I'd follow you anywhere, didn't I?|黒い帆が見える！どこまでも一緒に行くって言ったよね？"],
        ["h", "firm", "마피아는 둘이야. 배운 걸 전부 써서 잡는다!|There are two Mafia. We use everything we learned and catch them!|マフィアは二人。習ったことを全部使って捕まえる！"],
      ], [
        ["n", "돌아온 항구에서 피코가 손을 흔들었다. “선장이 됐다며? 내가 사람 보는 눈은 있지!”|Back at port, Pico was waving. “I hear you're a captain! I knew I had a good eye!”|戻った港でピコが手を振っていた。「船長になったって？私、人を見る目はあるんだよね！」"],
      ]],
    },
    space: {
      2: [[
        ["n", "7번 통로에서 항해사가 쓰러졌다. 아홉 번째 심장이 움직이기 시작했다.|In corridor 7, the navigator went down. The ninth heart was on the move.|7番通路で航海士が倒れた。九つ目の心臓が動き始めた。"],
        ["f", "firm", "이번에는 우리가 쫓는 쪽이야. 목격 글부터 열자.|This time we're the ones chasing. Open the witness post first.|今度は私たちが追う番。目撃の投稿から開こう。"],
        ["h", "firm", "시각과 장소, 그다음 그때 거기 있던 사람. 순서대로 가자.|Time and place, then who was there. In that order.|時刻と場所、次にその時そこにいた人。順番に行こう。"],
      ], [
        ["f", "worry", "격리했어. 그런데 심장 신호는… 여전히 아홉이야.|Isolated. But the heart signals... still nine.|隔離した。でも心拍は…まだ九つ。"],
        ["g", "메이벨의 진술에서 이상한 점을 찾았습니다. 함께 확인해 주십시오.|I found something odd in Mabel's statement. Please check it with me.|メイベルの供述におかしな点を見つけました。一緒に確認してください。"],
      ]],
      3: [[
        ["h", "normal", "메이벨의 진술? 틀어 줘.|Mabel's statement? Play it.|メイベルの供述？再生して。"],
        ["g", "그날의 기록을 재생합니다. 말과 위치를 나란히 비교하면 거짓말이 드러납니다.|Replaying that night. Compare the words with the location and the lie appears.|あの日の記録を再生します。言葉と位置を並べて比べれば、うそが分かります。"],
      ], [
        ["h", "firm", "표정은 숨겨도 위치는 못 숨겨.|You can hide your face, but not your location.|表情は隠せても、位置は隠せない。"],
        ["n", "그때 바닥이 흔들렸다. 셔틀 하나가 떨어져 나가는 소리였다.|The floor shook. It was the sound of a shuttle breaking loose.|その時、床が揺れた。シャトルが一機、切り離される音だった。"],
      ]],
      4: [[
        ["f", "worry", "[정비소]가 잠겼어. 셔틀이 없으면 우리는 여기 갇혀.|The [garage] is locked. Without shuttles, we're trapped here.|[整備所]がロックされた。シャトルがないと、ここに閉じ込められる。"],
        ["h", "firm", "볼트는 승무원인 척하고 있어. 말과 기록이 다른 사람을 찾자.|Volt is posing as crew. Look for words that don't match the record.|ボルトは乗員のふりをしてる。言葉と記録が違う人を探そう。"],
      ], [
        ["n", "남은 셔틀의 운항 기록이 열렸다. 도착지는 전부 한곳이었다.|The flight logs opened. Every shuttle had the same destination.|残ったシャトルの運航記録が開いた。行き先は全部同じだった。"],
        ["f", "worry", "네 방이야. 처음부터 널 노린 거야.|It's your room. They were after you from the start.|あなたの部屋。最初からあなたを狙ってたんだ。"],
      ]],
      5: [[
        ["g", "당신을 노리는 신호가 확인되었습니다. 회피 훈련을 시작합니다.|A signal targeting you is confirmed. Starting evasion training.|あなたを狙う信号を確認しました。回避訓練を始めます。"],
        ["f", "smile", "회복한 피코가 순간이동 장치도 고쳐 줬어. 멀미는 조금 난대.|Pico has recovered and fixed the warp device too. It might make you a little dizzy.|回復したピコがワープ装置も直してくれた。少し酔うらしいけど。"],
      ], [
        ["h", "smile", "멀미만 빼면 완벽해.|Perfect, apart from the dizziness.|酔うこと以外は完璧。"],
        ["n", "복도를 걷는데, 뒤쪽 조명이 하나씩 켜졌다. 누가 따라오고 있었다.|As I walked, the lights behind me came on one by one. Someone was following.|廊下を歩くと、後ろの照明がひとつずつついた。誰かがついてきていた。"],
      ]],
      6: [[
        ["f", "firm", "모르는 발소리야. 셋이 같이 움직이자.|I don't know those steps. We move as three.|知らない足音だ。三人で一緒に動こう。"],
        ["h", "normal", "빨간 핀이 보이면 사람들이 있는 곳으로. 확인했어.|Red pin, go where people are. Understood.|赤いピンが見えたら、人のいる所へ。了解。"],
      ], [
        ["n", "추적자의 시계에 설비 다섯 곳의 좌표가 남아 있었다.|The tracker's watch held the coordinates of five facilities.|追跡者の時計に、設備五か所の座標が残っていた。"],
        ["g", "모두 승무원의 생명과 이어진 설비입니다. 점검을 권합니다.|All of them keep the crew alive. I recommend an inspection.|すべて乗員の命に関わる設備です。点検をお勧めします。"],
      ]],
      7: [[
        ["g", "표시된 설비 다섯 곳을 안내합니다. 궁금한 곳을 눌러 주십시오.|Here are the five marked facilities. Tap any you wish to know about.|印のあった五つの設備をご案内します。気になる所を押してください。"],
        ["h", "normal", "적보다 먼저 알아 두자.|Let's know them before the enemy does.|敵より先に知っておこう。"],
      ], [
        ["f", "happy", "이제 눈 감고도 고치겠다.|I could fix them with my eyes closed.|もう目をつぶってても直せそう。"],
        ["n", "그 말이 끝나기도 전에, 모든 조명이 꺼졌다.|Before the words were out, every light went off.|言い終わる前に、すべての照明が消えた。"],
      ]],
      8: [[
        ["f", "firm", "[전력 관리소]를 고치면 산소도 돌아와. 같이 가자.|Fix the [power station] and the air comes back too. Let's go together.|[電力管理所]を直せば酸素も戻る。一緒に行こう。"],
        ["h", "firm", "기관사는 우리 중에 있어. 불이 켜지면 숨을 곳이 없을 거야.|The Engineer is one of us. With the lights on, there's nowhere to hide.|機関士は私たちの中にいる。明かりがつけば隠れる場所はない。"],
      ], [
        ["n", "비상등 아래, 기관사의 목에 표식이 보였다. 메이벨에게도 있던 숫자, ‘0’.|Under the emergency light, a mark showed on the Engineer's neck. ‘0’, the same as Mabel's.|非常灯の下、機関士の首に印が見えた。メイベルにもあった数字、「0」。"],
        ["a", "worry", "의무실 천장이 이렇게 반가울 줄이야. 산소, 진짜 맛있다.|I never thought I'd be so happy to see the medbay ceiling. Oxygen tastes great.|医務室の天井がこんなにうれしいなんて。酸素、本当においしい。"],
        ["h", "think", "조직이 있는 거야. 안에서 알아보자.|There's an organization. Let's find out from the inside.|組織があるんだ。中から調べよう。"],
      ]],
      9: [[
        ["g", "잠입을 위한 훈련을 시작합니다. 참가자는 모두 동의했습니다.|Starting undercover training. All participants have agreed.|潜入のための訓練を始めます。参加者は全員同意しています。"],
        ["f", "smile", "살살 해 줘. 나 연기 잘 못해.|Go easy on me. I'm not much of an actor.|お手柔らかに。私、演技は苦手だから。"],
      ], [
        ["h", "think", "혼자 있으면 표적이 돼. 모두에게 알려야겠어.|Being alone makes you a target. Everyone should know.|一人でいると標的になる。みんなに知らせないと。"],
        ["n", "암호 통신이 도착했다. ‘신입, 실력을 보이라.’|A coded message came in. ‘Rookie, show us your skill.’|暗号通信が届いた。「新入り、腕を見せろ」"],
      ]],
      10: [[
        ["n", "불 꺼진 화물칸. ‘0’ 표식을 단 사람들이 기다리고 있었다.|A dark cargo bay. People with the ‘0’ mark were waiting.|明かりの消えた貨物室。「0」の印をつけた人たちが待っていた。"],
        ["f", "normal", "쓰러지는 역은 우리 승무원이 맡았어. 들키지만 마.|Our crew will play the fallen. Just don't get caught.|倒れる役はうちの乗員がやる。見つからないで。"],
      ], [
        ["n", "나도 표식을 받았다. 제로가 쓰는 주파수도 함께.|I received the mark too, along with the frequency Zero uses.|私も印をもらった。ゼロが使う周波数も一緒に。"],
        ["n", "그런데 함교로 돌아오자, 모두가 말을 멈췄다.|But when I returned to the bridge, everyone stopped talking.|でも艦橋に戻ると、みんなが話をやめた。"],
      ]],
      11: [[
        ["g", "승무원들이 당신을 의심합니다. 위치 기록과 같은 말로 대답하는 훈련을 하십시오.|The crew suspects you. Train to answer in line with your location record.|乗員があなたを疑っています。位置記録と同じ言葉で答える訓練をしてください。"],
        ["f", "firm", "내가 심문관이야. 안 봐준다?|I'm the interrogator. No mercy.|私が尋問官ね。手加減しないよ？"],
      ], [
        ["h", "smile", "우주보다 사람 눈이 더 무섭네.|People's eyes are scarier than space.|宇宙より人の目の方が怖いね。"],
        ["n", "훈련이 끝난 전망실. 창밖에 파란 점 하나가 떠 있었다.|The observation deck, after training. A blue dot hung outside the window.|訓練が終わった展望室。窓の外に青い点がひとつ浮かんでいた。"],
      ]],
      12: [[
        ["f", "worry", "보안관은 규정대로 움직여야 해. [상수도 관리소]에 추적기까지 켜 놨대.|The Marshal has to follow the rules. There's even a tracker at the [water works].|保安官は規則どおりに動くしかない。[水道管理所]に追跡機までつけたって。"],
        ["h", "firm", "동생한테 잡힐 수는 없지. 끝까지 숨을게.|I can't get caught by my little sister. I'll hide to the end.|妹に捕まるわけにはいかない。最後まで隠れる。"],
      ], [
        ["n", "오리온은 보고서에 ‘이상 없음’이라고 적었다. 그리고 그림 한 장을 건넸다.|Orion wrote ‘Nothing unusual’ in the report. Then she handed me a drawing.|オリオンは報告書に「異常なし」と書いた。そして絵を一枚渡してくれた。"],
        ["n", "그림 뒤에 글씨가 있었다. ‘마피아도 1분은 쉬어야 해.’|There were words on the back. ‘Even the Mafia must rest a minute.’|絵の裏に字があった。「マフィアも1分は休まないといけない」"],
      ]],
      13: [[
        ["h", "think", "1분이면, 시각만 봐도 몇 명인지 알 수 있어.|If it's one minute, the times alone tell us how many there are.|1分なら、時刻を見るだけで何人いるか分かる。"],
        "*",
        ["f", "think", "수상한 칸도 하나 있어. 계속 지켜볼 눈이 필요해.|There's one suspicious area too. We need an eye on it at all times.|怪しいマスもひとつある。ずっと見ている目が必要だよ。"],
      ], [
        ["g", "위성이 [교회]를 촬영했습니다. 아무도 없습니다. 하지만 숨소리가 녹음되었습니다.|The satellite filmed the [church]. Nobody is there. But breathing was recorded.|衛星が[教会]を撮影しました。誰もいません。ですが、呼吸音が録音されました。"],
        ["f", "worry", "…방금 거, 네 숨소리 아니지?|...That wasn't you breathing, was it?|…今の、あなたの息じゃないよね？"],
      ]],
      14: [[
        ["f", "firm", "[교회]에 있어. 센서로는 안 보여.|It's at the [church]. The sensors can't see it.|[教会]にいる。センサーには映らない。"],
        ["h", "firm", "모습은 숨겨도 앞뒤 기록은 남아. 찾아내자.|It can hide its body, but the records before and after stay. Let's find it.|姿は隠せても、前後の記録は残る。見つけ出そう。"],
      ], [
        ["n", "팬텀의 통신기에서 목소리가 나왔다. “메이벨, 탈출 성공. 계획대로 간다.”|A voice came from Phantom's radio. “Mabel is out. We go as planned.”|ファントムの通信機から声がした。「メイベル、脱出成功。計画どおり行く」"],
        ["f", "surprise", "격리실이 비었어!|The isolation room is empty!|隔離室が空っぽ！"],
      ]],
      15: [[
        ["h", "worry", "함선이 너무 넓어. 다 지켜볼 수는 없어.|The ship is too big. We can't watch it all.|艦が広すぎる。全部は見張れない。"],
        ["g", "감시 구역을 지정하면, 메이벨이 나타날 때 자동으로 알려 드립니다.|Set a watch zone, and I will alert you automatically when Mabel appears.|監視区域を指定すれば、メイベルが現れた時に自動でお知らせします。"],
      ], [
        ["n", "경보. 앞쪽 통로에 한 명. 경보. 뒤쪽 통로에 한 명.|Alert. One in the front corridor. Alert. One in the rear corridor.|警報。前方通路に1名。警報。後方通路に1名。"],
        ["h", "surprise", "두 명이야. 우리를 가운데로 모는 거야!|Two of them. They're closing in on us!|二人だ。私たちを挟み撃ちにする気だ！"],
      ]],
      16: [[
        ["f", "firm", "한 명을 잡으면 남은 쪽이 감싸 줄 거야. 놓치지 마.|Catch one and the other will cover. Don't miss it.|一人捕まえたら、残りがかばうはず。見逃さないで。"],
        ["h", "firm", "이 배에서 나갈 문은 없다고 했지.|I told you, there's no way off this ship.|この艦から出る扉はないって言ったよね。"],
      ], [
        ["n", "메이벨이 웃었다. “우리는 시간을 끈 것뿐이야. 곧 별이 터진다.”|Mabel laughed. “We were only buying time. Soon, a star will burst.”|メイベルが笑った。「俺たちは時間を稼いだだけだ。もうすぐ星が弾ける」"],
        ["g", "폭발 위험을 감지했습니다. 피할 곳을 먼저 마련해야 합니다.|Explosion risk detected. We must prepare a shelter first.|爆発の危険を検知しました。先に避難場所を用意する必要があります。"],
      ]],
      17: [[
        ["f", "think", "폭발이 나도 안전한 곳이 딱 하나 있대.|They say there's one place that's safe from any blast.|爆発しても安全な場所が、ひとつだけあるって。"],
        ["h", "happy", "우주정거장? 거기 꼭 가 보고 싶었어.|The space station? I've always wanted to go there.|宇宙ステーション？ずっと行ってみたかったんだ。"],
      ], [
        ["f", "smile", "3분 동안은 아무도 널 못 건드려.|For 3 minutes, nobody can touch you.|3分間は、誰もあなたに手を出せない。"],
        ["n", "돌아오는 길, 복도의 온도계가 빨갛게 올라갔다.|On the way back, the hallway thermometers climbed into the red.|帰り道、廊下の温度計が真っ赤に上がっていった。"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄이 있습니다. 지도에 폭탄이 보이면 18초 안에 그 칸을 떠나십시오.|There is a bomb at the [restaurant]. If you see one on the map, leave that area within 18 seconds.|[食堂]に爆弾があります。地図に爆弾が見えたら、18秒以内にそのマスを離れてください。"],
        ["h", "firm", "나눠 준 산소, 꼭 돌려줄게. 노바리스, 나와!|I'll repay the air you shared with me. Come out, Novaris!|分けてくれた酸素、必ず返す。ノヴァリス、出てきて！"],
      ], [
        ["n", "산소가 다시 차올랐다. 친구가 숨을 크게 들이쉬었다.|The air returned. My friend took a deep breath.|酸素がまた満ちてきた。友達が大きく息を吸った。"],
        ["f", "smile", "…공기가 이렇게 맛있었나?|...Did air always taste this good?|…空気ってこんなにおいしかったっけ？"],
        ["n", "노바리스의 마지막 신호는 함교를 가리켰다. 이 배의 중심이었다.|Novaris's last signal pointed to the bridge. The heart of this ship.|ノヴァリスの最後の信号は艦橋を指していた。この艦の中心だった。"],
      ]],
      19: [[
        ["g", "제로를 이해하지 못하면 잡을 수 없습니다. 세 가지를 묻겠습니다.|You cannot catch Zero without understanding it. I have three questions.|ゼロを理解しなければ捕まえられません。三つ質問します。"],
        ["h", "think", "노바, 너 오늘따라 목소리가 이상해.|NOVA, you sound strange today.|ノヴァ、今日はなんだか声が変だよ。"],
      ], [
        ["h", "firm", "제로는 우리가 서로 의심하고 흩어지기를 기다리는 거야.|Zero is waiting for us to doubt each other and scatter.|ゼロは、私たちが疑い合ってばらばらになるのを待ってる。"],
        ["f", "smile", "난 의심 안 해. 너도, 노바도.|I don't doubt anyone. Not you, not NOVA.|私は疑わない。あなたも、ノヴァも。"],
      ]],
      20: [[
        ["f", "normal", "이 싸움만 끝나면 집에 가자. 4.2광년쯤이야.|When this is over, let's go home. It's only 4.2 light-years.|この戦いが終わったら家に帰ろう。4.2光年くらい平気。"],
        ["h", "firm", "마피아는 둘. 배운 걸 전부 쓰자.|Two Mafia. Let's use everything we learned.|マフィアは二人。習ったことを全部使おう。"],
      ], [
        ["n", "승무원 명단은 아홉이 되었다. 아홉 번째 칸에는 ‘노바’라고 적었다.|The crew list now has nine names. On the ninth line we wrote ‘NOVA’.|乗員名簿は九人になった。九つ目の欄には「ノヴァ」と書いた。"],
      ]],
    },
    dev: {
      2: [[
        ["n", "09:05. 새 장애 알림이 떴다. 이번에는 로그인 서버에서 사람이 튕겼다.|09:05. A new outage alert. This time someone was kicked off the login server.|09:05。新しい障害通知。今度はログインサーバーから人が落とされた。"],
        ["f", "smile", "첫 티켓 축하해. 커피는 내가 살게.|Congrats on your first ticket. Coffee's on me.|初チケットおめでとう。コーヒーは私のおごりね。"],
        ["h", "firm", "순서는 어제와 같아. 목격 글에서 시각과 장소, 그다음 위치 기록.|Same steps as yesterday. Time and place from the witness post, then location records.|手順は昨日と同じ。目撃の投稿で時刻と場所、次に位置記録。"],
      ], [
        ["f", "think", "티켓 닫음! 그런데 범인이 자기도 속았다고 하네.|Ticket closed! But the culprit claims they were tricked too.|チケット完了！でも犯人は、自分もだまされたって言ってる。"],
        ["n", "첨부 파일이 하나 있었다. ‘메이벨_채팅_원본.log’|There was one attachment. ‘Mabel_chat_original.log’|添付ファイルがひとつあった。「メイベル_チャット_原本.log」"],
      ]],
      3: [[
        ["f", "normal", "메이벨이 그날 남긴 채팅 원본이야. 같이 읽어 보자.|The original chat Mabel left that day. Let's read it together.|メイベルがあの日残したチャットの原本だよ。一緒に読もう。"],
        ["g", "그날 상황을 다시 재생함. 말과 기록이 다르면 기록이 맞음.|Replaying that night. If words and records differ, the record is right.|あの日の状況を再生します。言葉と記録が違えば、記録が正しいです。"],
      ], [
        ["h", "smile", "사람 말은 주석이고, 기록이 진짜 코드네.|Words are just comments. The record is the real code.|人の言葉はコメントで、記録が本物のコードなんだね。"],
        ["n", "갑자기 모든 창이 멈췄다. 모래시계만 빙글빙글 돌았다.|Suddenly every window froze. Only the hourglass kept spinning.|急に全部のウィンドウが固まった。砂時計だけがくるくる回っていた。"],
      ]],
      4: [[
        ["f", "worry", "[정비소]에서 다들 기다리고만 있어. 누가 열쇠를 안 놓는 거야.|Everyone is just waiting at the [garage]. Someone won't let go of the lock.|[整備所]でみんな待ったまま。誰かが鍵を離さないんだ。"],
        ["h", "firm", "데드락은 평범한 척하고 있어. 말과 기록이 다른 쪽을 찾자.|Deadlock is acting normal. Find the one whose words don't match the record.|デッドロックは普通のふりをしてる。言葉と記録が違う方を探そう。"],
      ], [
        ["n", "잠금이 풀리자 밀린 메일이 쏟아졌다. 맨 위의 제목이 눈에 들어왔다.|The lock opened and delayed mail poured in. The top subject line caught my eye.|ロックが外れると、たまっていたメールが届いた。一番上の件名が目に入った。"],
        ["n", "‘다음 삭제 대상: 너.’|‘Next to be deleted: you.’|「次の削除対象：あなた」"],
      ]],
      5: [[
        ["f", "worry", "삭제 예정 목록에 진짜 네 계정이 있어.|Your account really is on the deletion list.|削除予定リストに、本当にあなたのアカウントがある。"],
        ["g", "피하는 법부터 테스트할 것. 통과할 때까지 퇴근 금지.|Test how to dodge first. Nobody goes home until it passes.|まず逃げ方をテストすること。通るまで帰れません。"],
      ], [
        ["f", "happy", "이제 정전이 나도 의자에 앉아서 고치겠네.|Now you can fix a blackout without leaving your chair.|これで停電しても、椅子に座ったまま直せるね。"],
        ["n", "퇴근 시간. 모르는 계정 하나가 내 뒤를 따라 접속했다.|Time to go home. An unknown account logged in right behind me.|退勤時間。知らないアカウントがひとつ、私に続いて接続した。"],
      ]],
      6: [[
        ["f", "firm", "혼자 남아서 야근하지 마. 셋이 같이 있자.|Don't stay late alone. The three of us stick together.|一人で残業しないで。三人で一緒にいよう。"],
        ["h", "normal", "빨간 핀이 보이면 사람 많은 곳으로. 알고 있어.|Red pin, go where people are. I know.|赤いピンが見えたら人の多い所へ。分かってる。"],
      ], [
        ["n", "따라오던 계정의 메모장에는 설비 다섯 곳의 주소가 있었다.|The account following me had a memo with five facility addresses.|ついてきたアカウントのメモ帳には、設備五か所のアドレスがあった。"],
        ["f", "worry", "하나라도 멈추면 큰일 나는 곳들이야.|If even one of these stops, we're in trouble.|ひとつでも止まったら大変な所ばかりだよ。"],
      ]],
      7: [[
        ["g", "메모에 있던 설비 다섯 곳의 문서임. 눌러서 읽을 것.|Docs for the five facilities in the memo. Tap to read.|メモにあった五つの設備の文書です。押して読むこと。"],
        ["h", "smile", "문서를 읽는 개발자라니, 나 좀 멋진데.|A developer who reads the docs. I'm kind of cool.|文書を読む開発者なんて、私ちょっとかっこいい。"],
      ], [
        ["f", "smile", "문서를 끝까지 읽은 사람, 네가 처음이야.|You're the first person to read them to the end.|文書を最後まで読んだ人、あなたが初めてだよ。"],
        ["n", "칭찬이 끝나기도 전에, 화면이 한 대씩 파랗게 변했다.|Before the praise was over, the screens turned blue one by one.|褒め終わる前に、画面が一台ずつ青くなった。"],
      ]],
      8: [[
        ["f", "firm", "[전력 관리소]부터 살리자. 고치면 화면도 돌아와.|Let's revive the [power station] first. Fix it and the screens come back.|まず[電力管理所]を直そう。直せば画面も戻る。"],
        ["h", "firm", "블루스크린은 우리 중에 있어. 전원만 들어오면 찾을 수 있어.|Bluescreen is among us. Once the power is back, we can find them.|ブルースクリーンは私たちの中にいる。電源さえ戻れば見つけられる。"],
      ], [
        ["n", "다시 켜진 화면에, 처음 보는 비밀 채널이 있었다. ‘#이제-내-거’|On the restarted screen was a secret channel I'd never seen. ‘#mine-now’|再起動した画面に、見たことのない秘密チャンネルがあった。「#もう俺のもの」"],
        ["a", "worry", "자동 복구 덕분에 살았다. 마지막 기억이… 파란 화면이네.|Auto-recovery saved me. The last thing I remember is a blue screen.|自動復旧のおかげで助かった。最後の記憶が青い画面だよ。"],
        ["h", "think", "공격자만 들어갈 수 있네. 그럼 공격자인 척해 보자.|Attackers only. Then let's pretend to be one.|攻撃者しか入れない。じゃあ攻撃者のふりをしよう。"],
      ]],
      9: [[
        ["g", "잠입 전에 테스트 환경에서 반대 역할을 해 볼 것. 실제 피해 없음.|Before going in, play the other role in a test environment. No real harm.|潜入の前に、テスト環境で反対の役をやってみること。実害はありません。"],
        ["f", "happy", "나 피해자 맡을게. 이름은 ‘테스트1’이야.|I'll be the victim. Call me ‘Test1’.|私が被害者をやる。名前は「テスト1」ね。"],
      ], [
        ["f", "smile", "테스트1, 사망. …연기 괜찮았어?|Test1, dead. ...How was my acting?|テスト1、死亡。…演技どうだった？"],
        ["h", "think", "혼자 있는 계정이 제일 쉽게 뚫려. 그게 약점이었어.|A lone account is the easiest to break. That was the weak spot.|一人でいるアカウントが一番破られやすい。それが弱点だったんだ。"],
        ["n", "채널에서 답이 왔다. ‘실력 보고 결정함.’|The channel replied. ‘Show skill first. Then we decide.’|チャンネルから返事が来た。「腕を見て決める」"],
      ]],
      10: [[
        ["n", "비밀 채널. 모두 이름 대신 숫자를 달고 있었다.|The secret channel. Everyone had a number instead of a name.|秘密チャンネル。みんな名前の代わりに番号をつけていた。"],
        ["f", "normal", "당하는 계정은 전부 우리 테스트 계정이야. 들키지만 마.|The targets are all our test accounts. Just don't get caught.|やられるアカウントは全部うちのテスト用。見つからないで。"],
      ], [
        ["n", "채널 등급이 올라갔다. 관리자는 아직 한 번도 나타나지 않았다.|My channel rank went up. The admin still hadn't shown up once.|チャンネルの等級が上がった。管理者はまだ一度も現れていない。"],
        ["n", "그런데 회사 게시판에, 내 이름이 자꾸 올라왔다.|But on the company board, my name kept coming up.|でも会社の掲示板に、私の名前が何度も出てきた。"],
      ]],
      11: [[
        ["g", "의심받는 중임. 대답은 기록과 똑같이 할 것. 연습 시작.|You are under suspicion. Answers must match the record. Starting practice.|疑われています。答えは記録と同じにすること。練習開始。"],
        ["f", "firm", "질문은 내가 할게. 그때 어디 있었어요?|I'll ask the questions. Where were you at the time?|質問は私がする。その時どこにいましたか？"],
      ], [
        ["h", "normal", "면접보다 더 떨렸어.|That was scarier than a job interview.|面接より緊張した。"],
        ["n", "사무실에 남은 건, 모니터 두 대의 불빛뿐이었다.|All that was left in the office was the glow of two monitors.|オフィスに残ったのは、モニター二台の明かりだけだった。"],
      ]],
      12: [[
        ["f", "worry", "팀장님은 [상수도 관리소] 기록까지 뒤질 거야. 지금 들키면 잠입도 끝나.|The QA Lead will search even the [water works] records. If you're caught now, it's over.|リーダーは[水道管理所]の記録まで調べるはず。今見つかったら潜入も終わり。"],
        ["h", "firm", "그 버그는 꼭 고칠게. 그 전에, 안 걸리기부터.|I'll fix that bug for sure. But first, not getting caught.|あのバグは必ず直す。でもその前に、見つからないこと。"],
      ], [
        ["n", "팀장은 서류에 ‘재현 안 됨’ 도장을 찍었다.|The QA Lead stamped the file: ‘Cannot reproduce’.|リーダーは書類に「再現せず」の判を押した。"],
        ["n", "그리고 지나가며 말했다. “참고로, 마피아도 1분은 쉬어야 함.”|Then, while passing by: “Note: even the Mafia needs a one-minute rest.”|そして通りすがりに言った。「参考までに、マフィアも1分は休む必要があります」"],
      ]],
      13: [[
        ["h", "think", "방금 그거, 힌트 맞지?|That was a hint, right?|今の、ヒントだよね？"],
        "*",
        ["f", "think", "채널에 가짜 글도 엄청 올라와. 지울 권한이 있으면 좋겠는데.|There are tons of fake posts too. I wish we had the right to delete them.|チャンネルに偽の投稿も山ほど来る。消す権限があればいいのに。"],
      ], [
        ["f", "smile", "가짜 글을 지우니까 진짜가 보이네.|With the fakes gone, the real one stands out.|偽物を消したら、本物が見えてきたね。"],
        ["n", "남은 글은 한 줄이었다. ‘[교회]에서 봤는데, 다시 보니 없음.’|One line remained. ‘Saw it at the [church]. Looked again, gone.’|残った投稿は一行だけ。「[教会]で見たのに、もう一度見たらいない」"],
      ]],
      14: [[
        ["f", "think", "[교회] 쪽 버그는, 보면 사라지고 안 보면 터져.|The bug at the [church] vanishes when watched and strikes when not.|[教会]の方のバグは、見ると消えて、見てないと起きる。"],
        ["h", "firm", "숨는 건 잠깐이야. 사건 앞뒤의 기록을 비교하자.|It hides only for a moment. Compare the records before and after.|隠れるのは少しの間だけ。事件の前後の記録を比べよう。"],
      ], [
        ["n", "잡힌 버그가 마지막 기록을 남겼다. ‘메이벨 권한 복구됨.’|The caught bug left one last record. ‘Mabel's rights restored.’|捕まったバグが最後の記録を残した。「メイベルの権限、復旧」"],
        ["f", "worry", "메이벨 권한, 우리가 분명히 지웠는데.|We definitely removed Mabel's rights.|メイベルの権限、確かに消したのに。"],
      ]],
      15: [[
        ["f", "worry", "기록을 하루 종일 보다가는 눈이 빠지겠어.|My eyes will fall out if I watch records all day.|一日中記録を見てたら目が疲れちゃう。"],
        ["g", "직접 보지 말고 알림을 걸 것. 메이벨이 나타나면 자동으로 옴.|Don't watch. Set an alert. It comes automatically when Mabel shows up.|自分で見ずに通知をかけること。メイベルが現れたら自動で届きます。"],
      ], [
        ["n", "띵. 띵. 같은 시각에, 다른 두 곳에서 알림이 왔다.|Ding. Ding. Two alerts at the same time, from two places.|ピン。ピン。同じ時刻に、別の二か所から通知が来た。"],
        ["h", "surprise", "둘이야. 서로 가려 주고 있었어!|There are two. They've been covering for each other!|二つだ。お互いを隠し合ってたんだ！"],
      ]],
      16: [[
        ["f", "firm", "하나를 고쳐도 다른 게 남아. 감싸 주던 쪽을 봐.|Fix one and the other remains. Watch the one that covered for it.|ひとつ直しても、もうひとつ残る。かばっていた方を見て。"],
        ["h", "firm", "오늘 안에 둘 다 닫는다.|Both get closed today.|今日中に両方片づける。"],
      ], [
        ["n", "메이벨이 말했다. “시설이 어디 있는지 다 아는데, 막을 수 있겠어?”|Mabel said, “I know where every facility is. Can you really stop us?”|メイベルが言った。「施設の場所は全部知ってる。止められると思う？」"],
        ["h", "smile", "그럼 자리를 바꾸면 되지.|Then we'll just move them.|じゃあ、場所を変えればいい。"],
      ]],
      17: [[
        ["f", "surprise", "설계도를 통째로 바꾸자고? 월요일까지?|Redraw the whole plan? By Monday?|設計図をまるごと変えるの？月曜までに？"],
        ["h", "smile", "두 군데만. 딱 두 군데만 옮기면 돼.|Just two places. Moving two is enough.|二か所だけ。二か所動かすだけでいい。"],
      ], [
        ["f", "smile", "지도가 달라졌으니까, 이제 놈들이 헤매겠다.|The map has changed, so they'll be the ones getting lost.|地図が変わったから、今度はあいつらが迷うね。"],
        ["n", "안심한 순간, 메모리 그래프가 멈추지 않고 올라가기 시작했다.|Just as we relaxed, the memory graph started climbing and didn't stop.|ほっとした瞬間、メモリのグラフが止まらずに上がり始めた。"],
      ]],
      18: [[
        ["g", "[식당]에 폭탄 있음. 지도에 폭탄이 보이면 18초 안에 그 칸에서 나올 것.|Bomb at the [restaurant]. If you see one on the map, leave that area within 18 seconds.|[食堂]に爆弾あり。地図に爆弾が見えたら、18秒以内にそのマスから出ること。"],
        ["h", "firm", "네가 비워 준 메모리, 절대 낭비 안 해.|I won't waste the memory you gave up for me.|あなたが空けてくれたメモリ、絶対に無駄にしない。"],
      ], [
        ["n", "복구율 100%. 친구의 이름 옆에 초록 불이 켜졌다.|Recovery 100%. A green light came on next to my friend's name.|復旧率100%。友達の名前の横に緑の明かりがついた。"],
        ["f", "smile", "다 기억나. 네 생일도, 네가 커피에 설탕 넣는 것도.|I remember it all. Your birthday, and that you take sugar in your coffee.|全部覚えてる。あなたの誕生日も、コーヒーに砂糖を入れることも。"],
        ["n", "새어 나간 메모리는 전부 한 계정으로 모이고 있었다. ‘root’.|All the leaked memory was flowing to a single account. ‘root’.|漏れたメモリは全部、ひとつのアカウントに集まっていた。「root」。"],
      ]],
      19: [[
        ["g", "루트킷을 찾으려면 루트킷처럼 생각할 것. 질문 세 개임.|To find Rootkit, think like Rootkit. Three questions.|ルートキットを見つけるには、ルートキットのように考えること。質問は三つです。"],
        ["h", "think", "잠깐만 나쁜 코드가 되어 볼게.|I'll be bad code for a minute.|少しだけ悪いコードになってみる。"],
      ], [
        ["h", "firm", "루트킷은 우리가 서로 탓하면서 흩어지기를 기다리는 거야.|Rootkit is waiting for us to blame each other and split up.|ルートキットは、私たちが責め合ってばらばらになるのを待ってる。"],
        ["f", "smile", "그럼 탓하지 말자. 장애는 다 같이 고치는 거니까.|Then no blaming. We fix outages together.|じゃあ責めるのはなし。障害はみんなで直すものだから。"],
      ]],
      20: [[
        ["f", "normal", "마지막 배포야. 커피 탔어. 설탕도 넣었고.|The last deploy. I made coffee. With sugar.|最後のデプロイだよ。コーヒーいれた。砂糖も入れて。"],
        ["h", "firm", "마피아는 둘. 배운 걸 전부 쓰자.|Two Mafia. Let's use everything we learned.|マフィアは二人。習ったことを全部使おう。"],
      ], [
        ["n", "피코가 옆자리로 돌아왔다. 모니터에 메모가 붙어 있었다. ‘내 자리 지켜 줘서 고마워.’|Pico came back to the next desk. A note was on my monitor. ‘Thanks for keeping my seat.’|ピコが隣の席に戻ってきた。モニターにメモが貼ってあった。「席を守ってくれてありがとう」"],
      ]],
    },
  };
  root.STORY_TALES = TALES;
  if (typeof module === "object") module.exports = TALES;
}(typeof globalThis === "object" ? globalThis : this));
