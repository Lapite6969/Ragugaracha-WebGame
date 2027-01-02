"use strict";

const personalities = Object.freeze({
  observer: Object.freeze({ label: "차분한 관찰자" }),
  curious: Object.freeze({ label: "호기심 많은 질문가" }),
  quiet: Object.freeze({ label: "말수 적은 기록가" }),
  social: Object.freeze({ label: "사교적인 분위기꾼" }),
  skeptic: Object.freeze({ label: "의심 많은 검토자" }),
  helper: Object.freeze({ label: "협력적인 안내자" }),
  bold: Object.freeze({ label: "결단이 빠른 해결사" }),
  cautious: Object.freeze({ label: "신중한 중재자" }),
  playful: Object.freeze({ label: "가벼운 농담꾼" }),
});

// 캐릭터마다 다른 말투와 습관. 성격(personality)은 판단의 바탕이고, 여기서 그 캐릭터다움을 얹는다.
//  polite 존댓말 · talk 말수 · msPerChar 타자 속도 · laugh 웃음 · typo 급하게 치는 버릇 · eye/nerves 눈썰미와 배짱의 작은 차이
//  open/close 입버릇(한국어|영어|일본어)과 그 버릇이 나오는 정도(habit) · favorite 자주 들르는 시설
const CHARACTERS = Object.freeze({
  "pink-hina": { label: "무엇에든 이름을 붙이는 꽃집 주인", polite: false, talk: 0.9, msPerChar: 90, laugh: 0.4, typo: 0.03, eye: 0.02, nerves: 0, open: ["있지, 있지!|Hey, guess what!|ねえ、ねえ！", "아, 이름 생각났다!|Oh, I thought of a name!|あ、名前思いついた！"], close: ["!|!|！"], habit: 0.45, favorite: "church" },
  "pink-anzu": { label: "칭찬을 받으면 빨개지는 제과사", polite: false, talk: 0.55, msPerChar: 115, laugh: 0.04, typo: 0, eye: 0.03, nerves: 0.02, open: ["…별로,|...It's not like,|…べつに、", "착각하지 마.|Don't get the wrong idea.|勘違いしないで。"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "pink-ruru": { label: "이상한 소리가 나게 고치는 정비사", polite: false, talk: 0.8, msPerChar: 95, laugh: 0.3, typo: 0.04, eye: 0.02, nerves: -0.01, open: ["으쌰!|Heave-ho!|よいしょ！", "끼익 소리 났지?|Did you hear a squeak?|今、キーッて鳴ったよね？"], close: ["!|!|！"], habit: 0.4, favorite: "garage" },
  "horror-nao": { label: "계단을 걱정하는 유령 안내원", polite: true, talk: 0.9, msPerChar: 85, laugh: 0.3, typo: 0.04, eye: 0, nerves: 0, open: ["우어어! …앗, 안녕하세요!|Woooo! ...Oh, hello!|うおおお！…あっ、こんにちは！", "조심하세요,|Watch out,|気をつけてください、"], close: ["!|!|！"], habit: 0.45, favorite: "church" },
  "horror-honoka": { label: "딸기잼을 끓이는 분장사", polite: false, talk: 0.45, msPerChar: 125, laugh: 0.04, typo: 0, eye: 0.04, nerves: 0, open: ["잘 봤는데,|I had a good look, and|よく見たけど、", "재료가 보여.|I can see what it's made of.|材料が見える。"], close: [".|.|。"], habit: 0.4, favorite: "restaurant" },
  "horror-mahiru": { label: "자기 그림자에도 놀라는 비명 담당", polite: true, talk: 0.8, msPerChar: 90, laugh: 0.05, typo: 0.08, eye: 0.15, nerves: 0.05, open: ["꺄악!|Eek!|きゃっ！", "저, 저기, 봤는데요,|U-Um, I saw it, and|あ、あの、見たんですけど、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "classic-natsu": { label: "먼저 끊지 않는 라디오 진행자", polite: true, talk: 0.95, msPerChar: 80, laugh: 0.35, typo: 0.06, eye: 0, nerves: 0, open: ["자, 첫 번째 사연!|All right, first message!|さあ、最初のおたより！", "잠깐 마이크 좀 빌릴게요,|Let me borrow the mic,|ちょっとマイク借りますね、"], close: ["!|!|！"], habit: 0.45, favorite: "church" },
  "classic-misaki": { label: "손으로 말하는 음향 기사", polite: false, talk: 0.35, msPerChar: 135, laugh: 0.02, typo: 0, eye: 0.01, nerves: 0, open: ["(손바닥을 편다)|(holds up a palm)|（手のひらを向ける）", "소리로는,|By the sound of it,|音だと、"], close: [".|.|。"], habit: 0.4, favorite: "garage" },
  "classic-akari": { label: "사연마다 우는 막내 작가", polite: true, talk: 0.7, msPerChar: 110, laugh: 0.1, typo: 0.03, eye: 0.25, nerves: 0.02, open: ["흐윽, 저기요,|Sniff, um,|ぐすっ、あの、", "제가 세어 봤는데요,|I counted, and|数えてみたんですけど、"], close: ["…|...|…"], habit: 0.45, favorite: "restaurant" },
  "classic-jinwoo": { label: "넥타이를 쥔 거짓말쟁이", polite: true, talk: 0.75, msPerChar: 90, laugh: 0.12, typo: 0.01, eye: 0, nerves: 0, open: ["저를 믿으세요.|Trust me.|私を信じてください。", "이건 비밀인데,|This is a secret, but|ここだけの話ですが、"], close: [". 정말로요.|. Truly.|。本当です。", ".|.|。"], habit: 0.4, favorite: "restaurant" },
  "horror-kaya": { label: "아무도 두고 오지 않는 구조대원", polite: false, talk: 0.7, msPerChar: 95, laugh: 0.1, typo: 0.01, eye: 0.01, nerves: -0.02, open: ["자, 움직이자.|All right, let's move.|よし、動こう。", "인원 확인.|Head count.|人数確認。"], close: ["!|!|！"], habit: 0.4, favorite: "garage" },
  "horror-tsumugi": { label: "목도리를 뜨는 재봉사", polite: true, talk: 0.6, msPerChar: 120, laugh: 0.12, typo: 0.01, eye: 0.02, nerves: 0.02, open: ["어머나,|Oh my,|あらまあ、", "한 코만 더 뜨고요.|Let me finish one more stitch.|あと一目だけ。"], close: ["~|~|〜"], habit: 0.45, favorite: "restaurant" },
  "horror-chiyo": { label: "농담하는 마을 의사", polite: false, talk: 0.55, msPerChar: 120, laugh: 0.12, typo: 0, eye: 0.02, nerves: 0, open: ["진찰 결과,|My diagnosis:|診断の結果、", "안 죽어.|You'll live.|死にはしない。"], close: [".|.|。"], habit: 0.45, favorite: "church" },
  "classic-aoi": { label: "이름을 외우는 배달부", polite: true, talk: 0.85, msPerChar: 95, laugh: 0.25, typo: 0.03, eye: 0.01, nerves: 0, open: ["배달 왔습니다!|Mail's here!|郵便でーす！", "지나가다 봤는데요,|I passed by earlier,|さっき通ったんですけど、"], close: ["!|!|！"], habit: 0.4, favorite: "garage" },
  "classic-chika": { label: "밀대 든 빵집 주인", polite: false, talk: 0.9, msPerChar: 85, laugh: 0.4, typo: 0.05, eye: 0, nerves: -0.02, open: ["자, 일단 먹어!|Here, eat first!|ほら、まず食べて！", "잠깐, 나도 갈래!|Wait, I'm coming, too!|待って、私も行く！"], close: ["!|!|！"], habit: 0.45, favorite: "restaurant" },
  "classic-kotone": { label: "우체통을 찍는 사진사", polite: false, talk: 0.4, msPerChar: 130, laugh: 0.03, typo: 0, eye: 0.03, nerves: 0, open: ["사진으로 보면,|In the photo,|写真で見ると、", "…확대해 봤어.|...I zoomed in.|…拡大してみた。"], close: [".|.|。"], habit: 0.45, favorite: "church" },
  "classic-yuzu": { label: "사과가 먼저인 신입", polite: true, talk: 0.85, msPerChar: 95, laugh: 0.2, typo: 0.05, eye: 0, nerves: 0.02, open: ["죄송합니다,|Sorry,|すみません、", "저기, 선배님들,|Um, everyone,|あの、先輩方、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "classic-mio": { label: "받아 적는 형사", polite: true, talk: 0.5, msPerChar: 135, laugh: 0.02, typo: 0, eye: 0.03, nerves: 0, open: ["잠깐만요,|One moment,|少し待って、", "적어 둔 걸 보면,|According to my notes,|メモを見ると、"], close: [".|.|。"], habit: 0.45, favorite: "church" },
  "classic-shiro": { label: "멈추지 않는 배달원", polite: false, talk: 0.45, msPerChar: 110, laugh: 0.05, typo: 0.02, eye: 0, nerves: -0.02, open: ["지나가다 봤는데,|I was passing by,|通りすがりだけど、"], close: [".|.|。"], habit: 0.45, favorite: "garage" },
  "classic-haru": { label: "웃는 연습을 하는 직원", polite: true, talk: 0.75, msPerChar: 105, laugh: 0.12, typo: 0, eye: 0.02, nerves: -0.02, open: ["어서 오세요.|Welcome in.|いらっしゃいませ。", "저기,|Um,|あの、"], close: [".|.|。"], habit: 0.4, favorite: "restaurant" },
  "horror-towa": { label: "먼저 떠나는 가수", polite: false, talk: 0.75, msPerChar: 95, laugh: 0.08, typo: 0.02, eye: 0, nerves: -0.03, open: ["잘 들어,|Listen well,|よく聞いて、", "앙코르,|Encore,|アンコール、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "horror-shizu": { label: "계단을 세는 손님", polite: false, talk: 0.22, msPerChar: 170, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["세어 봤는데,|I counted.|数えてみたけど、"], close: ["…|…|…"], habit: 0.6, favorite: "church" },
  "horror-sayo": { label: "대답을 기다리는 안주인", polite: true, talk: 0.5, msPerChar: 130, laugh: 0.02, typo: 0, eye: 0, nerves: 0.03, open: ["실례할게요,|Excuse me,|失礼します、", "차가 식기 전에,|Before the tea gets cold,|お茶が冷める前に、"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "pink-momo": { label: "사랑받고 싶은 고양이", polite: false, talk: 0.9, msPerChar: 80, laugh: 0.45, typo: 0.06, eye: 0, nerves: 0, open: ["있잖아,|You know,|あのね、", "여기 봐,|Look here,|見て見て、"], close: ["냥|, meow|にゃ", "냥!|, meow!|にゃ！"], habit: 0.8, favorite: "church" },
  "pink-mochi": { label: "장난꾸러기 고양이", polite: false, talk: 0.9, msPerChar: 80, laugh: 0.5, typo: 0.07, eye: 0, nerves: 0, open: ["에헤헤,|Hehe,|えへへ、"], close: ["냥|, meow|にゃ", "냥!|, meow!|にゃ！"], habit: 0.8, favorite: "garage" },
  "pink-kurumi": { label: "날짜를 적는 다람쥐", polite: false, talk: 0.55, msPerChar: 125, laugh: 0.03, typo: 0, eye: 0.02, nerves: 0, open: ["날짜 적어 뒀어.|I wrote down the date.|日付、書いておいた。", "버리지 마,|Don't throw it away,|捨てないで、"], close: [".|.|。"], habit: 0.45, favorite: "garage" },
  "pink-latte": { label: "도도한 토끼", polite: false, talk: 0.6, msPerChar: 118, laugh: 0.02, typo: 0.01, eye: 0.02, nerves: 0, open: ["흥,|Hmph,|ふん、", "귀가 쫑긋했어.|My ears perked up.|耳がぴんとした。"], close: [".|.|。"], habit: 0.5, favorite: "restaurant" },
  "pink-sora": { label: "거절 못 하는 강아지", polite: false, talk: 0.8, msPerChar: 115, laugh: 0.2, typo: 0.03, eye: 0, nerves: 0.02, open: ["알았어,|Okay,|わかった、", "킁킁,|Sniff sniff,|くんくん、"], close: ["멍|, woof|わん", "멍!|, woof!|わん！"], habit: 0.65, favorite: "restaurant" },
  "pink-pudding": { label: "느긋한 강아지", polite: false, talk: 0.8, msPerChar: 125, laugh: 0.25, typo: 0.03, eye: 0, nerves: 0.02, open: ["킁킁,|Sniff sniff,|くんくん、"], close: ["멍|, woof|わん", "멍!|, woof!|わん！"], habit: 0.65, favorite: "restaurant" },
  "cyber-rin": { label: "먼저 뛰는 운전수", polite: false, talk: 0.8, msPerChar: 78, laugh: 0.2, typo: 0.06, eye: 0, nerves: -0.04, open: ["시동 걸었어,|Engine's running,|エンジンかけた、", "꽉 잡아,|Hold on,|つかまって、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "cyber-neon": { label: "성질 급한 해커", polite: false, talk: 0.8, msPerChar: 75, laugh: 0.15, typo: 0.08, eye: 0, nerves: -0.04, open: ["로딩 끝,|Loaded,|読み込み完了、", "빨리,|Quick,|早く、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "cyber-rei": { label: "팔에 적는 잠입 요원", polite: false, talk: 0.55, msPerChar: 110, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["적어 뒀어.|I wrote it down.|書いてある。", "확인했어.|Checked.|確認した。"], close: [".|.|。"], habit: 0.5, favorite: "church" },
  "cyber-arc": { label: "숫자로 말하는 해커", polite: false, talk: 0.6, msPerChar: 110, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["확인.|Confirmed.|確認。", "계산 끝.|Calculated.|計算完了。"], close: [".|.|。"], habit: 0.5, favorite: "church" },
  "cyber-mei": { label: "모두를 돌보는 의무관", polite: false, talk: 0.5, msPerChar: 130, laugh: 0.06, typo: 0.02, eye: 0, nerves: 0.02, open: ["괜찮아?|Are you okay?|大丈夫？", "사탕 먹을래?|Want a candy?|飴食べる？"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "cyber-yuki": { label: "수줍은 정비사", polite: true, talk: 0.45, msPerChar: 140, laugh: 0.08, typo: 0.02, eye: 0, nerves: 0.02, open: ["에, 그게…|Um, well…|え、えっと…"], close: ["…|…|…"], habit: 0.5, favorite: "garage" },
  "dungeon-suzu": { label: "값을 받는 짐꾼", polite: false, talk: 0.5, msPerChar: 120, laugh: 0.03, typo: 0, eye: 0, nerves: -0.02, open: ["값은 받을게.|I'll charge for that.|代金はもらうよ。", "하나, 둘….|One, two...|一つ、二つ…。"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "dungeon-ria": { label: "정의로운 기사", polite: false, talk: 0.75, msPerChar: 100, laugh: 0.06, typo: 0.02, eye: 0, nerves: -0.02, open: ["맹세코,|I swear,|誓って、", "나를 따라와,|Follow me,|ついてきて、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "dungeon-nemu": { label: "잊은 척하는 마법사", polite: false, talk: 0.25, msPerChar: 170, laugh: 0, typo: 0, eye: 0.04, nerves: 0, open: ["…시끄러워.|...Too loud.|…うるさい。", "하암….|Yawn...|ふぁ…。"], close: ["…|...|…"], habit: 0.5, favorite: "church" },
  "dungeon-serena": { label: "책 읽는 마법사", polite: false, talk: 0.28, msPerChar: 165, laugh: 0, typo: 0, eye: 0.04, nerves: 0, open: ["흥미롭네.|Interesting.|興味深いね。"], close: [".|.|。"], habit: 0.5, favorite: "church" },
  "dungeon-kai": { label: "지도 그리는 꼴찌", polite: true, talk: 0.8, msPerChar: 100, laugh: 0.15, typo: 0.04, eye: 0.03, nerves: 0.02, open: ["괜찮아요!|I'm fine!|大丈夫です！", "지도를 보면,|On my map,|地図を見ると、"], close: ["!|!|！"], habit: 0.45, favorite: "church" },
  "dungeon-miel": { label: "기도하는 사제", polite: true, talk: 0.75, msPerChar: 115, laugh: 0.1, typo: 0.01, eye: 0, nerves: 0.02, open: ["빛이 함께하길.|May light be with you.|光とともに。"], close: ["~|~|〜"], habit: 0.4, favorite: "church" },
  "pirate-nagi": { label: "큰소리치는 선장", polite: false, talk: 0.85, msPerChar: 95, laugh: 0.4, typo: 0.05, eye: 0, nerves: -0.03, open: ["하하,|Haha,|ははっ、", "자, 다들,|All right, everyone,|さあ、みんな、"], close: ["!|!|！"], habit: 0.5, favorite: "restaurant" },
  "pirate-shiori": { label: "편지 쓰는 항해사", polite: true, talk: 0.4, msPerChar: 140, laugh: 0, typo: 0, eye: 0.03, nerves: 0.02, open: ["항해 일지에는,|The logbook says,|航海日誌では、", "저기,|Um,|あの、"], close: [".|.|。"], habit: 0.5, favorite: "church" },
  "pirate-hanabi": { label: "불꽃놀이 화약수", polite: false, talk: 0.9, msPerChar: 85, laugh: 0.35, typo: 0.06, eye: 0, nerves: -0.02, open: ["펑,|Boom,|どーん、", "있잖아,|Hey,|ねえ、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "space-kyo": { label: "문 앞에서 자는 경비", polite: false, talk: 0.3, msPerChar: 145, laugh: 0, typo: 0, eye: 0.02, nerves: -0.03, open: ["물러서.|Stand back.|下がれ。", "…들어.|...Listen.|…聞け。"], close: [".|.|。"], habit: 0.45, favorite: "garage" },
  "space-nova": { label: "덤벙대는 조종사", polite: false, talk: 0.8, msPerChar: 80, laugh: 0.3, typo: 0.1, eye: -0.02, nerves: -0.02, open: ["앗,|Oops,|あっ、", "출발,|Lift off,|発進、"], close: ["!|!|！"], habit: 0.5, favorite: "garage" },
  "space-toki": { label: "인사하지 않는 항해사", polite: false, talk: 0.4, msPerChar: 130, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["다음은,|Next,|次は、", "시간 됐어.|It's time.|時間だよ。"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "space-luna": { label: "졸린 관제사", polite: true, talk: 0.4, msPerChar: 155, laugh: 0, typo: 0.02, eye: 0.02, nerves: 0.02, open: ["하암…|Yawn…|ふぁ…"], close: ["…|…|…"], habit: 0.55, favorite: "church" },
  "space-nana": { label: "쉬지 않고 떠드는 통신사", polite: false, talk: 0.98, msPerChar: 75, laugh: 0.35, typo: 0.07, eye: 0, nerves: 0.02, open: ["있잖아, 들어 봐!|Hey, listen!|ねえ、聞いて！", "근데 말이야,|But you know,|でもさ、"], close: ["!|!|！"], habit: 0.45, favorite: "restaurant" },
  "space-stella": { label: "방송하는 별", polite: false, talk: 0.95, msPerChar: 85, laugh: 0.4, typo: 0.05, eye: 0, nerves: 0, open: ["여러분,|Everyone,|みんな、"], close: ["☆|☆|☆", "~|~|〜"], habit: 0.55, favorite: "restaurant" },
  "dev-nene": { label: "박수가 먼저인 팬", polite: true, talk: 0.95, msPerChar: 72, laugh: 0.3, typo: 0.04, eye: 0.01, nerves: 0, open: ["우와,|Wow,|わあ、", "역시!|I knew it!|さすが！"], close: ["!!|!!|！！", "!|!|！"], habit: 0.5, favorite: "garage" },
  "dev-pi": { label: "커피 마신 개발자", polite: false, talk: 0.9, msPerChar: 80, laugh: 0.45, typo: 0.08, eye: 0, nerves: 0, open: ["빌드 성공,|Build passed,|ビルド成功、", "커피 한 잔 하고,|After a coffee,|コーヒー飲んで、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "dev-sae": { label: "문을 등지지 않는 보안 담당", polite: false, talk: 0.45, msPerChar: 115, laugh: 0, typo: 0, eye: 0.03, nerves: -0.02, open: ["증거는?|Proof?|証拠は？", "수상한데.|Suspicious.|怪しいな。"], close: [".|.|。"], habit: 0.45, favorite: "garage" },
  "dev-ruby": { label: "깐깐한 리뷰어", polite: false, talk: 0.65, msPerChar: 110, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["근거부터,|Evidence first,|まず根拠、", "그래서,|So,|それで、"], close: [".|.|。"], habit: 0.5, favorite: "restaurant" },
  "dev-shin": { label: "모른다고 못 하는 신입", polite: true, talk: 0.55, msPerChar: 125, laugh: 0.05, typo: 0.06, eye: -0.02, nerves: 0.02, open: ["아, 네.|Oh, yes.|あ、はい。", "그, 그러니까,|I mean, um,|えっと、つまり、"], close: [".|.|。", "…|...|…"], habit: 0.5, favorite: "restaurant" },
  "dev-lint": { label: "친절한 도우미", polite: true, talk: 0.75, msPerChar: 110, laugh: 0.08, typo: 0, eye: 0, nerves: 0, open: ["참고로,|By the way,|ちなみに、"], close: [" :)| :)| :)"], habit: 0.45, favorite: "church" },
  "classic-hanbyeol": { label: "앞장서는 탐정", polite: false, talk: 0.85, msPerChar: 95, laugh: 0.2, typo: 0.05, eye: 0, nerves: -0.02, open: ["좋아,|Okay,|よし、", "잠깐,|Wait,|待って、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "classic-seoyun": { label: "메모하는 분석가", polite: true, talk: 0.5, msPerChar: 135, laugh: 0.02, typo: 0, eye: 0.03, nerves: 0, open: ["음,|Hmm,|うーん、", "정리하면,|To sum up,|まとめると、"], close: [".|.|。"], habit: 0.45, favorite: "church" },
  "classic-yuna": { label: "다독이는 상담가", polite: true, talk: 0.6, msPerChar: 125, laugh: 0.15, typo: 0.02, eye: 0, nerves: 0.02, open: ["저기요,|Excuse me,|あの、"], close: ["~|~|〜"], habit: 0.5, favorite: "church" },
  "horror-lea": { label: "겁 없는 생존자", polite: false, talk: 0.75, msPerChar: 95, laugh: 0.08, typo: 0.04, eye: 0, nerves: -0.03, open: ["쉿,|Shh,|しっ、", "가자,|Let's go,|行こう、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "horror-eve": { label: "속삭이는 소녀", polite: false, talk: 0.22, msPerChar: 175, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["……|……|……"], close: ["…|…|…"], habit: 0.7, favorite: "church" },
  "horror-mori": { label: "촛불 든 겁쟁이", polite: true, talk: 0.45, msPerChar: 145, laugh: 0, typo: 0.03, eye: 0, nerves: 0.03, open: ["저, 저기…|U-um…|あ、あの…", "후…|Phew…|ふう…"], close: ["…|…|…"], habit: 0.55, favorite: "church" },
  "pirate-marie": { label: "호탕한 선장", polite: false, talk: 0.85, msPerChar: 95, laugh: 0.4, typo: 0.05, eye: 0, nerves: -0.03, open: ["하하,|Haha,|ははっ、", "자, 다들,|All right, everyone,|さあ、みんな、"], close: ["!|!|！"], habit: 0.5, favorite: "restaurant" },
  "pirate-coral": { label: "과묵한 항해사", polite: true, talk: 0.36, msPerChar: 145, laugh: 0, typo: 0, eye: 0.03, nerves: 0, open: ["바람이 바뀌었네요.|The wind has changed.|風が変わりましたね。"], close: [".|.|。"], habit: 0.5, favorite: "church" },
  "pirate-isla": { label: "꼼꼼한 갑판원", polite: true, talk: 0.75, msPerChar: 110, laugh: 0.15, typo: 0.02, eye: 0, nerves: 0, open: ["네네,|Right, right,|はいはい、"], close: ["!|!|！"], habit: 0.45, favorite: "restaurant" },
  "horror-ren": { label: "늦게 대답하는 손님", polite: false, talk: 0.4, msPerChar: 150, laugh: 0.02, typo: 0, eye: 0.02, nerves: 0.02, open: ["…있잖아,|...Listen,|…ねえ、", "춥지 않아?|Aren't you cold?|寒くない？"], close: [".|.|。"], habit: 0.45, favorite: "church" },
  "pink-yume": { label: "모두에게 손 흔드는 아이돌", polite: false, talk: 0.8, msPerChar: 90, laugh: 0.3, typo: 0.02, eye: 0.01, nerves: 0, open: ["다들 안녕,|Hi, everyone,|みんなー、", "나 봤어?|Did you see me?|私のこと、見た？"], close: ["☆|☆|☆"], habit: 0.45, favorite: "church" },
  "cyber-jin": { label: "이름을 외우는 남자", polite: false, talk: 0.35, msPerChar: 140, laugh: 0, typo: 0, eye: 0.02, nerves: 0.02, open: ["기록상으로는,|On record,|記録では、", "커피 식는다.|Your coffee is getting cold.|コーヒーが冷めるぞ。"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "dungeon-saya": { label: "길드의 첫 번째 기사", polite: false, talk: 0.6, msPerChar: 110, laugh: 0.1, typo: 0, eye: 0.02, nerves: -0.02, open: ["걱정 마.|Don't worry.|心配しないで。", "잘하고 있어,|You're doing well,|よくやってるよ、"], close: [".|.|。"], habit: 0.45, favorite: "garage" },
  "space-yuri": { label: "심장 소리를 듣는 의사", polite: false, talk: 0.5, msPerChar: 130, laugh: 0.04, typo: 0, eye: 0.01, nerves: 0.02, open: ["심박은 정상.|Heart rate normal.|心拍は正常。", "숨 쉬어.|Breathe.|息をして。"], close: [".|.|。"], habit: 0.45, favorite: "church" },
  "dev-aya": { label: "답장을 열 번 고치는 팀장", polite: true, talk: 0.4, msPerChar: 160, laugh: 0, typo: 0, eye: 0.02, nerves: 0, open: ["확인했습니다.|Noted.|確認しました。", "검토 결과,|Upon review,|検討の結果、"], close: [".|.|。"], habit: 0.5, favorite: "church" },
  "extra-coco": { label: "까불거리는 배달부", polite: false, talk: 0.9, msPerChar: 85, laugh: 0.55, typo: 0.08, eye: 0, nerves: 0, open: ["띵동,|Ding dong,|ピンポーン、"], close: ["!|!|！"], habit: 0.45, favorite: "garage" },
  "extra-lena": { label: "시간 지키는 기관사", polite: true, talk: 0.5, msPerChar: 130, laugh: 0.02, typo: 0, eye: 0, nerves: 0, open: ["정시입니다.|Right on time.|定刻です。"], close: [".|.|。"], habit: 0.45, favorite: "garage" },
  "extra-mina": { label: "그림 그리는 아이", polite: false, talk: 0.22, msPerChar: 165, laugh: 0, typo: 0, eye: 0, nerves: 0.02, open: ["…음,|…Mm,|…ん、"], close: ["…|…|…"], habit: 0.55, favorite: "restaurant" },
  "extra-eri": { label: "메모광 기자", polite: false, talk: 0.65, msPerChar: 108, laugh: 0.03, typo: 0.02, eye: 0.02, nerves: 0, open: ["메모, 메모.|Noted, noted.|メモ、メモ。"], close: [".|.|。"], habit: 0.45, favorite: "restaurant" },
  "extra-karin": { label: "수다쟁이 이웃", polite: false, talk: 0.95, msPerChar: 85, laugh: 0.35, typo: 0.05, eye: 0, nerves: 0, open: ["있잖아,|You know,|ねえねえ、"], close: ["~|~|〜"], habit: 0.55, favorite: "restaurant" },
});

// 캐릭터의 마음에서 나온 게임 방식. 역할(시민·마피아)과 상관없이 똑같이 쓴다.
//  obsess 집착하는 게임 시스템 · view 마피아를 보는 눈 · snap 무너졌을 때의 모양(freeze 얼어붙음, rush 뛰쳐나감, cling 매달림, isolate 숨음, repeat 되풀이, silent 말을 잃음)
//  pace 쉬는 시간의 배수(작을수록 가만있지 못함) · near 사람 곁에 있으려는 마음(음수면 피함) · crowd 다수를 따르는 마음(음수면 거스름) · hold 능력을 쓰기 전에 망설이는 초
const PLAY = Object.freeze({
  "pink-hina": { obsess: "person", view: "personal", snap: "cling", pace: 0.7, near: 0.5, crowd: 0.15, hold: 0 },
  "pink-anzu": { obsess: "restaurant", view: "rival", snap: "isolate", pace: 1, near: 0.2, crowd: 0, hold: 3 },
  "pink-ruru": { obsess: "garage", view: "bug", snap: "rush", pace: 0.7, near: 0.4, crowd: 0, hold: 1 },
  "horror-nao": { obsess: "scene", view: "pity", snap: "rush", pace: 0.7, near: 0.6, crowd: 0.1, hold: 0 },
  "horror-honoka": { obsess: "blood", view: "pattern", snap: "isolate", pace: 1.2, near: 0, crowd: -0.1, hold: 6 },
  "horror-mahiru": { obsess: "scene", view: "fear", snap: "cling", pace: 0.8, near: 0.7, crowd: 0.05, hold: 0 },
  "classic-natsu": { obsess: "chat", view: "personal", snap: "repeat", pace: 0.7, near: 0.3, crowd: 0.1, hold: 2 },
  "classic-misaki": { obsess: "record", view: "mirror", snap: "silent", pace: 1.2, near: 0.1, crowd: -0.1, hold: 6 },
  "classic-akari": { obsess: "record", view: "pity", snap: "cling", pace: 1, near: 0.5, crowd: 0.1, hold: 4 },
  "classic-jinwoo": { obsess: "restaurant", view: "mirror", snap: "isolate", pace: 0.9, near: 0.3, crowd: 0.1, hold: 2 },
  "horror-kaya": { obsess: "scene", view: "hunter", snap: "rush", pace: 0.6, near: 0.5, crowd: 0, hold: 0 },
  "horror-tsumugi": { obsess: "person", view: "pity", snap: "cling", pace: 1.1, near: 0.6, crowd: 0.15, hold: 4 },
  "horror-chiyo": { obsess: "blood", view: "pattern", snap: "silent", pace: 1.1, near: 0.2, crowd: -0.1, hold: 6 },
  "classic-aoi": { obsess: "bus", view: "personal", snap: "cling", pace: 0.6, near: 0.4, crowd: 0.1, hold: 0 },
  "classic-chika": { obsess: "restaurant", view: "hunter", snap: "rush", pace: 0.6, near: 0.7, crowd: 0.1, hold: 0 },
  "classic-kotone": { obsess: "scene", view: "pattern", snap: "silent", pace: 1.2, near: 0, crowd: -0.1, hold: 6 },
  "classic-mio": { obsess: "record", view: "pattern", snap: "repeat", pace: 1.2, near: 0, crowd: -0.1, hold: 12 },
  "horror-shizu": { obsess: "clock", view: "mirror", snap: "freeze", pace: 1.6, near: -0.4, crowd: 0, hold: 15 },
  "space-nana": { obsess: "chat", view: "fear", snap: "cling", pace: 0.6, near: 0.6, crowd: 0.2, hold: 0 },
  "space-stella": { obsess: "chat", view: "rival", snap: "cling", pace: 0.8, near: 0.7, crowd: 0.25, hold: 0 },
  "cyber-rei": { obsess: "record", view: "mirror", snap: "freeze", pace: 1, near: -0.2, crowd: -0.15, hold: 0 },
  "cyber-arc": { obsess: "clock", view: "pattern", snap: "freeze", pace: 1, near: -0.2, crowd: -0.15, hold: 0 },
  "extra-lena": { obsess: "bus", view: "breaker", snap: "repeat", pace: 1, near: 0, crowd: 0.05, hold: 8 },
  "dev-shin": { obsess: "record", view: "fear", snap: "freeze", pace: 0.9, near: -0.2, crowd: 0.3, hold: 6 },
  "dev-lint": { obsess: "restaurant", view: "pity", snap: "cling", pace: 0.9, near: 0.8, crowd: 0.1, hold: 4 },
  "cyber-rin": { obsess: "scene", view: "hunter", snap: "rush", pace: 0.4, near: 0.3, crowd: 0.05, hold: 0 },
  "cyber-neon": { obsess: "power", view: "hunter", snap: "rush", pace: 0.4, near: 0, crowd: 0.05, hold: 0 },
  "dev-sae": { obsess: "record", view: "personal", snap: "isolate", pace: 1.1, near: -0.35, crowd: -0.3, hold: 8 },
  "dev-ruby": { obsess: "vote", view: "pattern", snap: "silent", pace: 1.3, near: -0.1, crowd: -0.2, hold: 18 },
  "dungeon-suzu": { obsess: "restaurant", view: "breaker", snap: "isolate", pace: 0.9, near: 0.1, crowd: -0.1, hold: 5 },
  "dungeon-ria": { obsess: "scene", view: "hunter", snap: "rush", pace: 0.7, near: 0.3, crowd: 0, hold: 0 },
  "classic-shiro": { obsess: "bus", view: "denial", snap: "rush", pace: 0.5, near: -0.2, crowd: -0.1, hold: 0 },
  "classic-haru": { obsess: "clock", view: "mirror", snap: "cling", pace: 1, near: 0.4, crowd: 0.1, hold: 8 },
  "classic-yuzu": { obsess: "blood", view: "hunter", snap: "cling", pace: 0.6, near: 0.5, crowd: 0.2, hold: 0 },
  "space-toki": { obsess: "clock", view: "denial", snap: "repeat", pace: 1, near: -0.1, crowd: -0.2, hold: 3 },
  "space-luna": { obsess: "clock", view: "denial", snap: "freeze", pace: 1.8, near: 0, crowd: 0.1, hold: 18 },
  "pink-momo": { obsess: "chat", view: "denial", snap: "drift", pace: 0.7, near: 0.7, crowd: 0.2, hold: 0 },
  "pink-mochi": { obsess: "restaurant", view: "denial", snap: "drift", pace: 0.7, near: 0.5, crowd: 0.15, hold: 0 },
  "dungeon-nemu": { obsess: "person", view: "denial", snap: "silent", pace: 1.6, near: 0.1, crowd: -0.15, hold: 12 },
  "dungeon-serena": { obsess: "record", view: "personal", snap: "isolate", pace: 1.5, near: -0.3, crowd: -0.15, hold: 12 },
  "dungeon-kai": { obsess: "record", view: "rival", snap: "rush", pace: 0.6, near: 0.4, crowd: 0.15, hold: 0 },
  "dungeon-miel": { obsess: "church", view: "pity", snap: "repeat", pace: 1.2, near: 0.4, crowd: 0.15, hold: 6 },
  "pink-kurumi": { obsess: "scene", view: "personal", snap: "drift", pace: 1.2, near: -0.1, crowd: -0.1, hold: 8 },
  "pink-latte": { obsess: "person", view: "personal", snap: "drift", pace: 0.9, near: -0.5, crowd: -0.1, hold: 4 },
  "pink-sora": { obsess: "restaurant", view: "pity", snap: "drift", pace: 0.7, near: 0.8, crowd: 0.25, hold: 0 },
  "pink-pudding": { obsess: "person", view: "fear", snap: "drift", pace: 0.8, near: 1, crowd: 0.25, hold: 0 },
  "horror-sayo": { obsess: "person", view: "denial", snap: "cling", pace: 1.1, near: 0.7, crowd: 0.2, hold: 8 },
  "dev-nene": { obsess: "chat", view: "mirror", snap: "cling", pace: 0.55, near: 0.5, crowd: 0.1, hold: 0 },
  "dev-pi": { obsess: "record", view: "bug", snap: "repeat", pace: 0.5, near: 0.1, crowd: 0.05, hold: 0 },
  "extra-mina": { obsess: "scene", view: "mirror", snap: "silent", pace: 1.4, near: -0.2, crowd: 0, hold: 10 },
  "pirate-shiori": { obsess: "record", view: "pity", snap: "repeat", pace: 1.2, near: -0.2, crowd: -0.1, hold: 8 },
  "pirate-nagi": { obsess: "power", view: "rival", snap: "isolate", pace: 0.7, near: 0.3, crowd: 0, hold: 0 },
  "pirate-hanabi": { obsess: "person", view: "breaker", snap: "rush", pace: 0.6, near: 0.8, crowd: 0.1, hold: 0 },
  "space-kyo": { obsess: "power", view: "personal", snap: "isolate", pace: 1.5, near: -0.3, crowd: -0.25, hold: 9 },
  "space-nova": { obsess: "bus", view: "fear", snap: "rush", pace: 0.4, near: 0, crowd: 0, hold: 0 },
  "cyber-mei": { obsess: "blood", view: "pity", snap: "silent", pace: 1.2, near: 0.6, crowd: 0.25, hold: 6 },
  "cyber-yuki": { obsess: "garage", view: "fear", snap: "isolate", pace: 1.3, near: -0.4, crowd: 0.3, hold: 12 },
  "extra-eri": { obsess: "tip", view: "pattern", snap: "repeat", pace: 0.8, near: 0, crowd: -0.25, hold: 0 },
  "extra-karin": { obsess: "chat", view: "denial", snap: "cling", pace: 0.8, near: 0.9, crowd: 0.2, hold: 0 },
  "horror-towa": { obsess: "bus", view: "personal", snap: "isolate", pace: 0.6, near: -0.1, crowd: 0, hold: 0 },
  "classic-hanbyeol": { obsess: "blood", view: "hunter", snap: "rush", pace: 0.5, near: 0, crowd: -0.1, hold: 0 },
  "classic-seoyun": { obsess: "record", view: "pattern", snap: "repeat", pace: 1.3, near: 0, crowd: -0.1, hold: 9 },
  "classic-yuna": { obsess: "person", view: "pity", snap: "silent", pace: 1.1, near: 0.5, crowd: 0.2, hold: 6 },
  "horror-lea": { obsess: "scene", view: "personal", snap: "rush", pace: 0.7, near: 0.4, crowd: 0, hold: 0 },
  "horror-eve": { obsess: "church", view: "mirror", snap: "silent", pace: 1.7, near: -0.4, crowd: 0, hold: 15 },
  "horror-mori": { obsess: "power", view: "fear", snap: "freeze", pace: 1.4, near: 0.7, crowd: 0.2, hold: 12 },
  "pirate-marie": { obsess: "scene", view: "hunter", snap: "rush", pace: 0.6, near: 0.3, crowd: -0.1, hold: 0 },
  "pirate-coral": { obsess: "clock", view: "pattern", snap: "silent", pace: 1.4, near: -0.2, crowd: -0.1, hold: 10 },
  "pirate-isla": { obsess: "garage", view: "breaker", snap: "repeat", pace: 0.8, near: 0.4, crowd: 0.2, hold: 4 },
  "horror-ren": { obsess: "person", view: "denial", snap: "freeze", pace: 1.3, near: 0.4, crowd: 0, hold: 10 },
  "pink-yume": { obsess: "chat", view: "rival", snap: "drift", pace: 0.9, near: 0.5, crowd: 0.1, hold: 0 },
  "cyber-jin": { obsess: "clock", view: "denial", snap: "silent", pace: 1.3, near: 0.2, crowd: -0.1, hold: 8 },
  "dungeon-saya": { obsess: "person", view: "mirror", snap: "freeze", pace: 0.9, near: 0.35, crowd: 0.15, hold: 4 },
  "space-yuri": { obsess: "person", view: "pity", snap: "repeat", pace: 1, near: 0.7, crowd: 0.2, hold: 5 },
  "dev-aya": { obsess: "vote", view: "breaker", snap: "silent", pace: 1.3, near: 0.05, crowd: 0.05, hold: 14 },
  "extra-coco": { obsess: "restaurant", view: "mirror", snap: "repeat", pace: 0.7, near: 0.3, crowd: 0.3, hold: 0 },
});
// 캐릭터를 산 사람이 없는 방에는 캐릭터 대신 이 이웃들이 앉는다. 순서는 아래 캐릭터와 같고, 성격과 능력도 같다. 이야기나 버릇은 없다.
const PLAIN = Object.freeze(["연두모자", "새벽산책", "편의점야간", "빈칸연습", "정류장기록", "전력반장", "동네확성기", "파란우산", "한표더", "창문너머", "막차수집", "지도접기", "라디오고장", "모퉁이기록", "초록불",
  "손목시계", "새벽편의점", "열두시공원", "종이컵", "조용한연필", "남쪽출구", "낡은키", "택시정류장", "작은신호등", "물결무늬", "보도블록", "유리창청소", "비상계단", "유리병수집"]);
// 이야기에 나오는 캐릭터. castId 는 cast.js 의 "스타일-캐릭터"이고, 성격은 그 캐릭터의 성격에 맞춘다.
const catalog = Object.freeze([
  ["미오", "observer", "civilian", "classic-mio"],
  ["시즈", "quiet", "ninja", "horror-shizu"],
  ["나나", "social", "influencer", "space-nana"],
  ["레이", "skeptic", "impersonator", "cyber-rei"],
  ["클라라", "observer", "bus_union", "extra-lena"],
  ["신", "helper", "power_worker", "dev-shin"],
  ["린", "bold", "agitator", "cyber-rin"],
  ["사에", "skeptic", "social_admin", "dev-sae"],
  ["스즈", "bold", "politician", "dungeon-suzu"],
  ["시로", "cautious", "civilian", "classic-shiro"],
  ["유즈", "curious", "civilian", "classic-yuzu"],
  ["토키", "observer", "dimension_walker", "space-toki"],
  ["모모", "playful", "civilian", "pink-momo"],
  ["네무", "quiet", "watcher", "dungeon-nemu"],
  ["카이", "helper", "doctor", "dungeon-kai"],
  ["쿠루미", "skeptic", "civilian", "pink-kurumi"],
  ["소라", "social", "civilian", "pink-sora"],
  ["사요", "cautious", "herbalist", "horror-sayo"],
  ["네네", "playful", "civilian", "dev-nene"],
  ["팔레", "quiet", "civilian", "extra-mina"],
  ["시오리", "observer", "civilian", "pirate-shiori"],
  ["나기", "curious", "warden", "pirate-nagi"],
  ["쿄", "bold", "racer", "space-kyo"],
  ["하나비", "helper", "architect", "pirate-hanabi"],
  ["메이", "cautious", "civilian", "cyber-mei"],
  ["헤디", "skeptic", "civilian", "extra-eri"],
  ["메이벨", "social", "civilian", "extra-karin"],
  ["토와", "bold", "civilian", "horror-towa"],
  ["피코", "playful", "civilian", "extra-coco"],
  // 여기부터는 노멀 봇의 짝이 없다. 산 사람이 있을 때만 온다.
  ["해솔", "curious", "civilian", "classic-hanbyeol"],
  ["이담", "observer", "civilian", "classic-seoyun"],
  ["다온", "cautious", "civilian", "classic-yuna"],
  ["로완", "bold", "civilian", "horror-lea"],
  ["오딜리", "quiet", "ninja", "horror-eve"],
  ["네티", "cautious", "herbalist", "horror-mori"],
  ["베로나", "bold", "civilian", "pirate-marie"],
  ["셀린", "observer", "civilian", "pirate-coral"],
  ["베키", "helper", "civilian", "pirate-isla"],
  ["렌", "helper", "civilian", "horror-ren"],
  ["하루", "observer", "civilian", "classic-haru"],
  ["묘미", "playful", "civilian", "pink-mochi"],
  ["라비타", "skeptic", "civilian", "pink-latte"],
  ["포멜", "social", "civilian", "pink-pudding"],
  ["유메", "social", "civilian", "pink-yume"],
  ["미르", "skeptic", "impersonator", "cyber-arc"],
  ["지안", "bold", "agitator", "cyber-neon"],
  ["루체", "cautious", "civilian", "cyber-yuki"],
  ["진", "observer", "civilian", "cyber-jin"],
  ["아넬", "helper", "doctor", "dungeon-miel"],
  ["에델린", "bold", "politician", "dungeon-ria"],
  ["윌로", "quiet", "watcher", "dungeon-serena"],
  ["사야", "social", "civilian", "dungeon-saya"],
  ["아오이", "helper", "civilian", "classic-aoi"],
  ["치카", "bold", "civilian", "classic-chika"],
  ["코토네", "observer", "civilian", "classic-kotone"],
  ["카야", "bold", "civilian", "horror-kaya"],
  ["츠무기", "helper", "civilian", "horror-tsumugi"],
  ["치요", "skeptic", "doctor", "horror-chiyo"],
  ["이진우", "bold", "civilian", "classic-jinwoo"],
  ["디오네", "observer", "dimension_walker", "space-luna"],
  ["라이라", "social", "influencer", "space-stella"],
  ["카시아", "bold", "racer", "space-nova"],
  ["유리", "helper", "civilian", "space-yuri"],
  ["헬렌", "helper", "power_worker", "dev-lint"],
  ["모카", "playful", "civilian", "dev-pi"],
  ["에이다", "skeptic", "social_admin", "dev-ruby"],
  ["아야", "observer", "civilian", "dev-aya"],
  ["나츠", "social", "civilian", "classic-natsu"],
  ["미사키", "quiet", "civilian", "classic-misaki"],
  ["아카리", "curious", "civilian", "classic-akari"],
  ["나오", "playful", "civilian", "horror-nao"],
  ["호노카", "skeptic", "civilian", "horror-honoka"],
  ["마히루", "cautious", "civilian", "horror-mahiru"],
  ["히나", "helper", "civilian", "pink-hina"],
  ["안즈", "skeptic", "civilian", "pink-anzu"],
  ["루루", "bold", "civilian", "pink-ruru"],
].map(([nickname, personality, jobId, castId], index) => Object.freeze({
  id: `bot_${String(index + 1).padStart(2, "0")}`,
  nickname,
  personality,
  jobId,
  castId,
  plain: PLAIN[index] || null,
})));

const FACILITY_IDS = Object.freeze(["garage", "restaurant", "church"]);
const PERSONALITY_FACILITY_BIAS = Object.freeze({
  observer: { garage: 0.8, restaurant: 1.2, church: 2.0 },
  curious: { garage: 1.0, restaurant: 2.0, church: 1.2 },
  quiet: { garage: 0.7, restaurant: 1.0, church: 2.2 },
  social: { garage: 1.1, restaurant: 1.8, church: 1.4 },
  skeptic: { garage: 0.9, restaurant: 2.0, church: 1.3 },
  helper: { garage: 0.9, restaurant: 1.5, church: 2.0 },
  bold: { garage: 1.8, restaurant: 1.0, church: 1.0 },
  cautious: { garage: 0.8, restaurant: 1.2, church: 2.0 },
  playful: { garage: 1.7, restaurant: 1.4, church: 0.9 },
});
const JOB_FACILITY_BIAS = Object.freeze({
  racer: { garage: 3.5 },
  bus_union: { garage: 1.2 },
  politician: { restaurant: 0.8 },
  power_worker: { church: 1.0 },
  social_admin: { restaurant: 0.8 },
  agitator: { church: 1.0 },
  impersonator: { restaurant: 0.5, church: 0.5 },
  architect: { garage: 0.6 },
  dimension_walker: { church: 0.8 },
  herbalist: { restaurant: 1.0 },
  watcher: { church: 0.8 },
});

const TIC_TAC_TOE_LINES = Object.freeze([[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]);
function ticTacToeWinner(board) {
  const line = TIC_TAC_TOE_LINES.find(([a, b, c]) => board[a] && board[a] === board[b] && board[a] === board[c]);
  return line ? board[line[0]] : board.every(Boolean) ? "draw" : null;
}
// 이길 수 있으면 이기고, 질 것 같으면 막는다. 사람처럼 가끔 막을 곳을 놓친다.
function ticTacToeMove(board, side, random = Math.random) {
  const empty = board.map((mark, index) => mark ? -1 : index).filter((index) => index >= 0);
  const completing = (mark) => empty.find((index) => TIC_TAC_TOE_LINES.some((line) => line.includes(index) && line.every((cell) => cell === index || board[cell] === mark)));
  const winning = completing(side);
  if (winning !== undefined) return winning;
  const rival = board.find((mark) => mark && mark !== side);
  const blocking = rival ? completing(rival) : undefined;
  if (blocking !== undefined && random() < 0.82) return blocking;
  if (!board[4] && random() < 0.7) return 4;
  return empty[Math.floor(random() * empty.length)];
}

function facilityProgressFactor(facilityId, context = {}) {
  if (facilityId === "garage") return 1 / (1 + Math.max(0, Number(context.tireChanges || 0)) / 5);
  if (facilityId === "restaurant") return Math.max(0, 1 - Math.max(0, Number(context.soupBloodBonus || 0)) / 100);
  if (facilityId === "church") return Math.max(0, (Number(context.locationSampleIntervalMs || 90_000) - 1_000) / 89_000);
  return 0;
}

function chooseFacilityPlan(bot, context = {}, random = Math.random) {
  if (!bot || bot.role !== "citizen" || context.remainingMs <= 20_000) return null;
  const personality = context.recorded || PERSONALITY_FACILITY_BIAS[bot.botPersonality] || PERSONALITY_FACILITY_BIAS.observer;
  const job = JOB_FACILITY_BIAS[bot.jobId] || {};
  const ranked = FACILITY_IDS.map((facilityId) => {
    const progress = facilityProgressFactor(facilityId, context);
    const distance = Math.max(0, Number(context.distances?.[facilityId] || 0));
    const priority = (personality[facilityId] || 0.6) + (job[facilityId] || 0) + (!context.recorded && CHARACTERS[bot.castId]?.favorite === facilityId ? 0.4 : 0);
    const bloodReports = Math.max(0, Number(context.recentBloodReports || 0));
    const witnessReports = Math.max(0, Number(context.recentWitnessReports || 0));
    const transitDemand = Math.max(0, Number(context.transitDemand || 0));
    const strategicBoost = facilityId === "restaurant"
      ? 1 + Math.min(0.8, bloodReports * 0.2)
      : facilityId === "church"
        ? 1 + Math.min(0.6, witnessReports * 0.12)
        : 1 + Math.min(0.7, transitDemand * 0.14);
    const score = priority * progress * strategicBoost / (1 + distance / 2_500);
    return { facilityId, score };
  }).filter((item) => item.score > 0.12).sort((a, b) => b.score - a.score);
  if (!ranked.length) return null;
  const top = ranked[0];
  const second = ranked[1];
  if (second && second.score >= top.score * 0.82 && random() < 0.36) return second.facilityId;
  return top.facilityId;
}

function shouldRequestFacilityHelp(bot, context = {}, random = Math.random) {
  if (!bot || bot.role !== "citizen" || context.recentlyAsked || context.remainingMs < 120_000) return false;
  const base = ({ social: 0.42, helper: 0.55, curious: 0.34, bold: 0.28, playful: 0.25 })[bot.botPersonality] || 0.08;
  const jobBonus = bot.jobId === "racer" || bot.jobId === "bus_union" ? 0.12 : 0;
  return random() < Math.min(0.72, base + jobBonus);
}

function acceptsFacilityRequest(bot, facilityId, context = {}, random = Math.random) {
  if (!bot || !bot.isBot || bot.role !== "citizen" || !FACILITY_IDS.includes(facilityId)) return false;
  if (context.busy || context.remainingMs < 45_000) return false;
  const willingness = ({ helper: 0.92, social: 0.82, curious: 0.72, playful: 0.62, observer: 0.48, bold: 0.52, cautious: 0.48, skeptic: 0.35, quiet: 0.28 })[bot.botPersonality] || 0.4;
  const jobBonus = bot.jobId === "racer" && facilityId === "garage" ? 0.18 : 0;
  return random() < Math.min(0.98, willingness + jobBonus);
}

function facilityRequestFromText(text) {
  const value = String(text || "");
  if (/\uC815\uBE44\uC18C|\uD0C0\uC774\uC5B4/.test(value)) return "garage";
  if (/\uC2DD\uB2F9|\uC21C\uB450\uBD80/.test(value)) return "restaurant";
  if (/\uAD50\uD68C|\uAE30\uB3C4/.test(value)) return "church";
  return require("./bot-words.js").facilityIn(value);
}

module.exports = {
  catalog, CHARACTERS, PLAY, personalities, FACILITY_IDS, ticTacToeWinner, ticTacToeMove, chooseFacilityPlan, shouldRequestFacilityHelp,
  acceptsFacilityRequest, facilityRequestFromText,
};
