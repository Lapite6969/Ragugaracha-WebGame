"use strict";

// 봇의 머리. 두 가지 일을 한다.
//  1) 의심하기: 사람 참가자가 화면에서 볼 수 있는 정보(제보, 위치 기록, 250m 안의 실시간 위치, 채팅)만 쓴다.
//  2) 말하기: 성격마다 말투·타자 속도·말수가 다르고, 같은 말을 되풀이하지 않는다.
// 게임 상태를 바꾸는 일은 online-multiplayer.js가 한다. 여기는 판단과 문장만 만든다.

const { createTranslator } = require("./lang.js");
const LANG_WORDS = require("./lang-words.js");
const BotWords = require("./bot-words.js");
const { CHARACTERS, PLAY } = require("./bot-engine.js");
const BotMind = require("./bot-mind.js");
const { SELF_JA } = require("./bot-life-cast.js");
// 티어 한 단계만큼의 실력. TIERS 에서 마스터와 처음을 뺀 수로 나눈다.
const TIER_STEP = 1 / (require("./progress.js").TIERS.length - 2);
// 지금 마음의 상태까지 더한 실력. 빠져들면 한 단계 위, 무너지거나 가라앉으면 한 단계 아래.
function skillOf(bot, now = Date.now()) {
  return bot?.skill === undefined ? undefined : Math.max(0, Math.min(1, bot.skill + BotMind.shift(bot, now) * TIER_STEP));
}

const FOREIGN = Object.freeze({ en: createTranslator(LANG_WORDS, "en"), ja: createTranslator(LANG_WORDS, "ja") });
const VOICES = Object.freeze({
  observer: { polite: true, talk: 0.5, msPerChar: 135, laugh: 0.05, typo: 0.02, sharp: 0.85, nerve: 0.75 },
  curious: { polite: true, talk: 0.8, msPerChar: 105, laugh: 0.15, typo: 0.05, sharp: 0.6, nerve: 0.7 },
  quiet: { polite: false, talk: 0.22, msPerChar: 170, laugh: 0, typo: 0, sharp: 0.8, nerve: 0.9 },
  social: { polite: false, talk: 0.9, msPerChar: 90, laugh: 0.4, typo: 0.06, sharp: 0.45, nerve: 0.7 },
  skeptic: { polite: false, talk: 0.65, msPerChar: 115, laugh: 0.05, typo: 0.02, sharp: 0.95, nerve: 0.65 },
  helper: { polite: true, talk: 0.75, msPerChar: 110, laugh: 0.1, typo: 0.02, sharp: 0.7, nerve: 0.75 },
  bold: { polite: false, talk: 0.75, msPerChar: 95, laugh: 0.15, typo: 0.05, sharp: 0.55, nerve: 0.48 },
  cautious: { polite: true, talk: 0.45, msPerChar: 140, laugh: 0.05, typo: 0.01, sharp: 0.75, nerve: 1.0 },
  playful: { polite: false, talk: 0.9, msPerChar: 85, laugh: 0.55, typo: 0.08, sharp: 0.5, nerve: 0.65 },
});

// p: 존댓말, c: 반말. {이름:조사} 꼴은 받침에 맞춰 바뀐다.
const LINES = Object.freeze({
  greet: {
    c: ["ㅎㅇ", "ㅎㅇㅎㅇ", "하이", "오 시작했다", "ㄱㄱ", "잘 부탁", "가보자"],
    p: ["안녕하세요", "안녕하세요~", "잘 부탁드려요", "반가워요", "ㅎㅇ요", "시작했네요"],
  },
  greetBack: { c: ["ㅎㅇ", "{n} ㅎㅇ", "오 하이", "하이하이"], p: ["안녕하세요", "{n}님 안녕하세요", "반가워요~", "네 안녕하세요"] },
  death: {
    c: ["헐", "헐 {v} 죽음", "뭐야 {v} 죽었네", "아 벌써?", "{v} ㄷㄷ", "와 빠르다", "{v} 갔네", "아 {v}…"],
    p: ["헐", "{v}님 돌아가셨네요", "어 벌써요?", "아이고 {v}님", "헉", "{v}님…", "아 깜짝이야"],
  },
  deathAsk: {
    c: ["{v} 옆에 누구 있었음?", "{v} 마지막에 어디였지", "제보 뜨나 보자", "근처였던 사람 손"],
    p: ["{v}님 근처에 누구 있었어요?", "{v}님 마지막에 어디 계셨죠", "제보 올라오는지 볼게요", "혹시 본 사람 있어요?"],
  },
  tip: {
    c: ["{p} 제보 떴다", "{p}에서 봤대", "{p} 누구 있었음?", "{p}이네", "방금 {p} 제보 봄?", "{p} 근처 누구냐"],
    p: ["{p} 제보 올라왔어요", "{p}에서 봤다는데요", "{p}에 누구 계셨어요?", "{p}이래요", "방금 {p} 제보 보셨어요?"],
  },
  tipBlood: {
    c: ["{p}에 피 묻은 사람 있대", "피 묻은 사람 {p}에서 나옴", "{p} 피 제보 뜸", "아직 못 씻었나 보네 {p}"],
    p: ["{p}에 피 묻은 사람이 있대요", "{p} 쪽 피 제보 떴어요", "아직 안 씻었나 봐요 {p}래요"],
  },
  suspectNear: {
    c: ["{n} 그때 {q} 쪽이던데", "기록 보니까 {n:이/가} 제일 가까움", "{n} 아님? {q:이었/였}는데", "난 {n} 의심됨", "{n} 어디 있었는지 봐봐", "{n:이/가} 좀 수상한데"],
    p: ["{n}님 그때 {q} 쪽이었어요", "기록상으론 {n}님이 제일 가까워요", "저는 {n}님이 좀 걸려요", "{n}님 기록 한번 보세요", "{n}님 {q}에 계셨던데요"],
  },
  suspectPin: {
    c: ["{p}에 마피아 떴을 때 {n:이/가} {q:이었/였}음", "마피아 핀 뜰 때 제일 가까운 게 {n}인데", "방금 온 마피아 {n} 아님?", "{n} 그때 {q:이었/였}지? 마피아 핀이랑 가깝네"],
    p: ["{p}에 마피아 떴을 때 {n}님이 {q} 쪽이었어요", "마피아 핀 뜰 때 {n}님이 제일 가까웠어요", "방금 다가온 마피아 {n}님 같아요", "{n}님 그때 {q:이었/였}죠? 마피아 핀이랑 가까워요"],
  },
  suspectKnown: {
    c: ["아까 틱택토 시간 넘겨서 죽은 게 {n:이잖아/잖아} 마피아야", "{n} 마피아임 게임 마스터가 하는 말임", "나랑 틱택토 하던 마피아 {n}"],
    p: ["아까 틱택토 시간 넘겨서 죽은 {n}님이 마피아예요", "{n}님 마피아예요 저 게임 마스터예요", "저랑 틱택토 하던 마피아가 {n}님이에요"],
  },
  bombNear: {
    c: ["{p}에 폭탄 떴다", "{p} 폭탄 튀어", "내 칸에 폭탄 ㄷㄷ"],
    p: ["{p}에 폭탄 떴어요", "{p} 폭탄이에요 피하세요", "제 칸에 폭탄이 있어요"],
  },
  suspectJump: {
    c: ["{n} 기록 이상함 버스로 저 거리 못 감", "{n} {a}에서 {b}까지 어떻게 감?", "{n} 순간이동한 거 아냐?", "저 거리를 버스로? {n} 뭐임"],
    p: ["{n}님 이동 거리가 이상해요", "{n}님 {a}에서 {b}까지 어떻게 가셨어요?", "버스로는 저 거리 안 나오는데요 {n}님", "{n}님 순간이동 같은데요"],
  },
  suspectSeen: {
    c: ["나 그때 {n} {p}에서 봤어", "{n} 거기 있었음 내가 봄", "{p}에 {n} 있었는데"],
    p: ["저 그때 {p}에서 {n}님 봤어요", "{n}님 거기 계셨어요 제가 봤어요", "{p}에 {n}님 있었는데요"],
  },
  suspectAgain: {
    c: ["{n} 사건 날 때마다 근처임", "또 {n} 근처네", "{n:이/가} 두 번 다 가까웠어"],
    p: ["{n}님은 사건 때마다 근처예요", "이번에도 {n}님이 가까웠어요", "두 번 다 {n}님 근처예요"],
  },
  unsure: {
    c: ["아직 모르겠음", "글쎄", "감이 안 옴", "제보 하나 더 봐야 될 듯", "음 애매한데", "딱히 없음 아직"],
    p: ["아직 잘 모르겠어요", "글쎄요", "제보 하나만 더 보고요", "음 애매해요", "딱 떠오르는 사람이 없네요"],
  },
  agree: { c: ["ㅇㅈ", "나도 {n} 보고 있었음", "ㄹㅇ {n} 수상함", "{n} 맞는 듯", "오 나도"], p: ["저도요", "저도 {n}님 보고 있었어요", "맞아요 {n}님 좀 그래요", "인정이요"] },
  disagree: { c: ["{n:은/는} 아닌 것 같은데", "음 난 {n} 아니라고 봄", "{n}? 그때 {q:이었/였}는데", "{n:은/는} 좀 억울할 듯"], p: ["{n}님은 아닌 것 같아요", "{n}님 그때 {q}에 계셨어요", "음 저는 {n}님은 아니라고 봐요"] },
  alibi: { c: ["{n} 그때 내 근처였음", "{n:은/는} 나랑 있었어", "{n} 아님 내가 봤음"], p: ["{n}님은 그때 제 근처에 계셨어요", "{n}님은 아니에요 제가 봤어요"] },
  // 사람이 누군가를 의심한다고 말했을 때: 함께 투표하겠다, 증거가 더 필요하다, 기록을 보니 아니다, 지난번에 틀려서 못 믿겠다
  persuaded: { c: ["ㅇㅋ {n} 투표하면 나도 찍음", "듣고 보니 {n} 맞네 투표 ㄱㄱ", "인정 {n} 찍을게"], p: ["맞는 말 같아요. {n}님 투표하면 저도 찍을게요", "듣고 보니 그래요. {n}님 투표해요", "저도 {n}님 찍을게요"] },
  needProof: { c: ["{n}? 사건 때 어디 있었는지 말해 줘", "아직 모르겠음 {n} 기록에 뭐 있어?", "{n:이/가} 사건 때 근처였어?"], p: ["{n}님이 사건 때 어디 있었는지 말해 주세요", "아직 모르겠어요. {n}님 기록에 뭐가 있어요?", "{n}님이 사건 때 근처였나요?"] },
  cleared: { c: ["{n} 아님 사건 때 {q} 기록 있음", "사건 때 {n} {q:이었/였}어 못 감"], p: ["{n}님은 아니에요. 사건 때 {q} 기록이 있어요", "사건 때 {n}님은 {q}에 있었어요. 거기까지 못 가요"] },
  // 말한 근거를 기록과 맞춰 보니 맞을 때, 다를 때
  trueFact: { c: ["기록 보니 맞네 {n} 근처였음", "{n} 진짜 가까웠네 하나만 더"], p: ["기록을 보니 맞아요. {n}님이 가까이 있었어요", "{n}님 기록이 맞네요. 조금만 더 말해 주세요"] },
  wrongFact: { c: ["기록이랑 다른데? 사건 때 {n} {q:이었/였}어", "그 말 틀림 {n} {q}에 있었음"], p: ["기록과 달라요. 사건 때 {n}님은 {q}에 있었어요", "그 말은 기록과 안 맞아요. {n}님은 {q:이었/였}어요"] },
  lostTrust: { c: ["아까 틀렸잖아 이번엔 기록 보여 줘", "또? {n} 증거부터"], p: ["아까는 시민이었잖아요. 이번엔 기록을 보여 주세요", "이번엔 {n}님 증거부터 듣고 싶어요"] },
  defend: {
    c: ["나 그때 {q:이었/였}음 기록 봐", "아니 왜 나야", "나 아님 {q} 있었어", "억까 ㄴㄴ", "기록 보고 말해", "나 시민인데"],
    p: ["저 그때 {q}에 있었어요 기록 보세요", "저 아니에요", "왜 저예요 ㅠ", "저 {q:이었/였}어요", "기록 한번만 봐 주세요"],
  },
  counter: { c: ["나보다 {n:이/가} 더 가까운데", "{n:은/는} 왜 안 봄?", "그러는 {n:은/는}"], p: ["저보다 {n}님이 더 가까운데요", "{n}님도 봐 주세요"] },
  deny: { c: ["아닌데", "나 시민임", "ㄴㄴ", "내가 마피아면 벌써 이겼지", "왜 나한테 그래"], p: ["아니에요", "저 시민이에요", "저 진짜 아니에요", "왜요 저 뭐 했어요?"] },
  here: { c: ["나 {q}", "{q}임", "지금 {q}", "{q} 쪽"], p: ["저 {q}요", "지금 {q:이에요/예요}", "{q} 쪽이에요"] },
  going: { c: ["{g} 가는 중", "{g} 쪽으로 감", "나 {g} 가려고"], p: ["{g} 가는 중이에요", "{g} 쪽으로 가고 있어요", "{g} 들르려고요"] },
  idle: { c: ["걍 돌아다니는 중", "지도 보는 중", "아무것도 안 함"], p: ["그냥 돌아다니고 있어요", "지도 보고 있어요", "기록 보고 있었어요"] },
  recordOf: { c: ["{n} {t} 전에 {q}", "기록엔 {q}", "{n} {q:이라고/라고} 나옴"], p: ["{n}님 {t} 전에 {q}요", "기록엔 {q:으로/로} 나와요", "{n}님은 {q}에 계시네요"] },
  callVote: { c: ["{n} 투표 가자", "투표 열게 {n}", "{n} 찍자", "일단 {n} 투표 ㄱ"], p: ["{n}님 투표해 볼까요", "{n}님으로 투표 열게요", "투표 한번 가요 {n}님"] },
  voteYes: { c: ["ㅇㅇ 찬성", "ㄱㄱ", "ㅇㅋ 해보자", "찬성"], p: ["찬성이요", "네 해 봐요", "저도 찬성"] },
  voteNo: { c: ["난 반대", "너무 빠른데", "근거가 약한데", "{n:은/는} 아닌 듯"], p: ["저는 반대요", "조금 이른 것 같아요", "근거가 좀 약해요"] },
  voteFor: { c: ["{n} 찍음", "난 {n}", "{n} 감"], p: ["저는 {n}님이요", "{n}님 찍었어요"] },
  voteSkip: { c: ["난 넘김", "이번엔 패스", "확신이 없어서 넘김"], p: ["저는 넘길게요", "이번엔 패스요", "확신이 없어서 넘겼어요"] },
  voteWrong: { c: ["아 {n} 아니었네", "미안 {n}", "헐 시민이었어", "아 망했다"], p: ["아 {n}님 아니었네요", "{n}님 미안해요", "헉 시민이었네요"] },
  voteHit: { c: ["와 잡았다", "{n} 맞았네 ㅋㅋ", "나이스", "역시 {n:이었/였}어"], p: ["와 잡았네요", "{n}님이 맞았네요", "나이스", "다들 잘했어요"] },
  voteMiss: { c: ["표 갈렸네", "아깝다", "다음에 다시 하자"], p: ["표가 갈렸네요", "아깝네요", "다음에 다시 해요"] },
  blackout: { c: ["아 정전", "지도 안 보임", "정전 뭐야", "전기 누가 껐냐"], p: ["어 정전이에요", "지도가 안 보여요", "정전됐네요"] },
  water: { c: ["수도 끊겼다", "오 수도 끊음", "이제 못 씻겠네"], p: ["수도 끊겼어요", "이제 못 씻겠네요", "오 수도 끊으셨네요"] },
  busStop: { c: ["버스 멈춤?", "아 버스 왜 안 가", "버스 멈췄네"], p: ["버스가 멈췄어요", "어 버스 안 가요", "버스 언제 다시 가요?"] },
  time: { c: ["{m}분 남음", "{m}분만 버티자", "얼마 안 남았다"], p: ["{m}분 남았어요", "{m}분만 버텨요", "얼마 안 남았어요"] },
  quiet: {
    c: ["조용하네", "다들 뭐함", "왤케 조용함", "살아 있는 사람?", "아무도 말 안 하네", "말 좀 해 봐", "심심하다", "나 지금 혼자임", "마피아 뭐 하고 있을까", "괜히 무섭네", "말 없는 사람이 더 수상함", "버스 느리다"],
    p: ["조용하네요", "다들 어디 계세요?", "너무 조용한데요", "뭐라도 말해 봐요", "심심하네요", "저 지금 혼자예요", "마피아는 뭐 하고 있을까요", "괜히 무섭네요", "말 없는 분이 더 수상해요", "버스가 느리네요"],
  },
  // 아직 아무 일도 없을 때
  early: {
    c: ["아직 아무 일 없네", "언제 시작하려나", "첫 제보 언제 뜨냐", "너무 모이진 말자", "몰려다니면 안전함?", "바퀴부터 갈까"],
    p: ["아직 아무 일도 없네요", "첫 제보가 언제 뜰까요", "너무 모이진 말까요", "시설부터 들를까요", "빨간 핀 보이면 바로 피하세요"],
  },
  // 사건이 난 뒤 함께 정리하는 말
  recap: {
    c: ["기록 다시 보는 중", "사람들 기록 한 번씩 눌러 봐", "제보 시간이랑 기록 맞춰 보자", "투표 아껴야 됨", "확실할 때 찍자", "이러다 다 죽겠다"],
    p: ["기록 다시 보고 있어요", "다들 기록 한 번씩 봐 주세요", "제보 시간이랑 기록을 맞춰 봐요", "투표는 아껴야 해요", "확실할 때 투표해요", "이러다 다 죽겠어요"],
  },
  askJobOf: { c: ["{n} 직업 뭐임?", "{n:은/는} 직업 뭐야"], p: ["{n}님 직업 뭐예요?", "{n}님은 직업이 뭐예요?"] },
  askWhereOf: { c: ["{n} 지금 어디임?", "{n} 어디야"], p: ["{n}님 지금 어디세요?", "{n}님 어디 계세요?"] },
  come: { c: ["ㅇㅋ 갈게", "거기 있어 봐", "지금 감", "ㅇㅇ 가는 중"], p: ["네 갈게요", "거기 계세요 갈게요", "지금 가요"] },
  comeNo: { c: ["나 좀 멀어", "지금은 무리", "난 좀 볼일 있음"], p: ["제가 좀 멀어요", "지금은 어려워요"] },
  job: { c: ["나 {j}", "{j}임", "난 {j:이야/야}"], p: ["저 {j:이에요/예요}", "저는 {j}요"] },
  jobHide: { c: ["비밀", "그걸 왜 물어봄", "안 알려줌"], p: ["비밀이에요", "그건 좀…", "나중에 말할게요"] },
  howto: {
    c: ["제보에서 지도 눌러봐 근처 있던 사람이 범인임", "제보 뜨면 그때 가까웠던 사람 찾으면 됨", "사람들 눌러서 기록 봐 그다음 투표", "노란 줄에 나오는 대로 하면 됨"],
    p: ["제보에서 '지도에 표시' 누르면 근처 사람이 보여요", "제보 뜨면 그때 가까웠던 사람을 찾으면 돼요", "위쪽 노란 줄에 나오는 대로 하시면 돼요", "수상한 사람 찾으면 투표 누르면 돼요"],
  },
  thanks: { c: ["ㅇㅇ", "ㄱㅊ", "뭘"], p: ["네네", "아니에요", "뭘요"] },
  laugh: { c: ["ㅋㅋㅋ", "ㅋㅋㅋㅋ", "ㅋㅋ"], p: ["ㅋㅋㅋ", "ㅎㅎ", "ㅋㅋ"] },
  called: { c: ["응?", "왜", "ㅇ?", "나?"], p: ["네?", "저요?", "왜요?"] },
  // 게임과 상관없는 말을 들었을 때
  offTopic: { c: ["뭔 소리야", "마피아나 찾자", "그럴 시간에 단서나 보자", "나한테 왜 그래", "일단 살아남고 보자"], p: ["무슨 말씀이세요", "마피아부터 찾아요", "우리 단서부터 봐요", "저한테 왜 그러세요", "일단 살아남고 봐요"] },
  private: { c: ["그걸 왜 물어봄", "안 알려줌", "그런 건 말 못 해"], p: ["그건 비밀이에요", "그런 건 못 알려드려요", "게임에서 그런 걸 왜 물어보세요"] },
  calm: { c: ["진정해", "왜 화냄", "ㄴㄴ 싸우지 마"], p: ["진정하세요", "싸우지 말아요", "에이 왜 그러세요"] },
  ack: { c: ["ㅇㅎ", "오", "음", "그런가", "그럴 수도"], p: ["아하", "오", "음…", "그런가요", "그럴 수도요"] },
  why: { c: ["그냥 기록 보니까", "제일 가까웠잖아", "감이지 뭐"], p: ["기록 보니까요", "제일 가까웠거든요", "느낌이 좀 그래요"] },
  mafiaNear: {
    c: ["나 {p}인데 근처에 마피아 떴어", "{p} 쪽에 마피아 있다", "빨간 핀 나한테 온다", "마피아 내 근처임 튄다", "{p} 오지 마 마피아 있음"],
    p: ["{p} 근처에 마피아 떴어요", "빨간 핀이 저한테 와요", "마피아가 근처래요 피할게요", "{p} 쪽 조심하세요 마피아 있어요"],
  },
  facilityGo: { c: ["나 {f} 들렀다 옴", "{f} 감", "{f} 갔다 올게"], p: ["저 {f} 들렀다 올게요", "{f} 다녀올게요"] },
  facilityDone: { c: ["{f} 끝", "{f} 갔다 옴", "ㅇㅋ {f} 끝남"], p: ["{f} 다녀왔어요", "{f} 끝났어요"] },
  facilityAsk: { c: ["{n} {f} 갈 수 있음?", "{n} 시간 되면 {f} 좀"], p: ["{n}님 {f} 가 주실 수 있어요?", "{n}님 혹시 {f} 가능하세요?"] },
  facilityYes: { c: ["ㅇㅋ {n} {f} 갈게", "{n} ㅇㅇ {f} 감"], p: ["네 {n}님 {f} 갈게요", "{n}님 {f} 다녀올게요"] },
  facilityNo: { c: ["{n} 지금은 {f} 못 감", "{f}? 나중에 {n}"], p: ["{n}님 지금 {f:은/는} 어려워요"] },
  waterGo: { c: ["피 제보 떴다 수도 끊으러 감", "수도 끊고 올게 못 씻게"], p: ["수도 끊으러 갈게요 못 씻게요", "피 묻은 채로 있게 수도 끊을게요"] },
  repair: { c: ["전기 내가 고침", "ㅇㅋ 전기 켰다"], p: ["전기 제가 고쳤어요", "전기 다시 켰어요"] },
});

// 암살 뒤 마피아 프로필은 다음 채팅 글자 수가 정해진다. 그 길이에 딱 맞는 자연스러운 말.
const EXACT_LINES = Object.freeze({
  2: ["ㅇㅇ", "ㄴㄴ", "뭐지", "글쎄", "진짜", "그래"],
  3: ["그러게", "아니야", "그렇네", "몰라요", "왜그래"],
  4: ["나 아님", "그건 좀", "잘 몰라", "그러게요", "아닌데요"],
  5: ["나도 몰라", "아직 몰라", "모르겠는데", "난 아니야"],
  6: ["좀 더 보자", "기록 보는중", "난 못 봤어"],
  7: ["제보 더 보자", "아직 모르겠어", "나도 못 봤어"],
  8: ["조금만 더 보자", "기록 보고 있어", "나는 못 봤는데"],
  9: ["저는 못 봤는데요", "그 시간엔 몰랐어"],
  10: ["제보 시간부터 보자", "누가 근처에 있었지"],
});

// 마피아 버스는 1000m에 16초다. 그보다 빨라야 순간이동으로 본다. 기준이 낮으면 버스만 타도 마피아인 것이 드러난다.
const FASTEST_BUS = 1_000 / 16;
const LIVE_RANGE = 250;
// 빨간 핀은 의심은 부르지만 그것만으로 투표할 만큼 확실한 근거는 아니다.
const PIN_WEIGHT = 0.1;
const OWN_PIN_WEIGHT = 0.2;

function voiceOf(bot) {
  const mind = VOICES[bot?.botPersonality || bot?.personality] || VOICES.observer, own = CHARACTERS[bot?.castId];
  const base = own ? { ...mind, ...own, sharp: Math.max(0, Math.min(1, mind.sharp + own.eye)), nerve: Math.max(0.3, Math.min(1, mind.nerve + own.nerves)) } : mind;
  const seed = hash(String(bot?.id || "")) % 100 / 100;
  // 랭킹전 봇은 티어에 맞춘 실력(skill)만큼 기록을 꼼꼼히 본다.
  const skill = skillOf(bot), sharp = skill === undefined ? base.sharp : Math.min(1, 0.15 + base.sharp * 0.35 + skill * 0.6);
  const said = { ...base, sharp, msPerChar: base.msPerChar * (0.85 + seed * 0.35), laugh: base.laugh * (0.6 + seed * 0.8) };
  // 밝던 사람이 무너지면 입버릇과 웃음이 사라지고 말이 느려진다.
  return Date.now() < Number(bot?.mind?.until || 0) && BotMind.hides(bot) ? { ...said, habit: 0, laugh: 0, typo: 0, msPerChar: said.msPerChar * 1.5 } : said;
}

// 캐릭터의 마음에서 나온 게임 방식. 실력이 높은 봇일수록 마음보다 기록을 따른다.
const PLAIN = Object.freeze({ obsess: "", view: "", snap: "", pace: 1, near: 0, crowd: 0, hold: 0 });
function playOf(bot) {
  const own = PLAY[bot?.castId];
  if (!own) return PLAIN;
  const ease = bot.skill === undefined ? 1 : 1 - bot.skill * 0.6;
  return { ...own, pace: 1 + (own.pace - 1) * ease, near: own.near * ease, crowd: own.crowd * ease, hold: own.hold * ease };
}
// 집착하는 시스템에서 나온 단서를 먼저 입에 올린다. 단서의 점수는 바꾸지 않는다.
const LEAN = Object.freeze({ record: ["suspectJump"], bus: ["suspectJump"], clock: ["suspectAgain"], blood: ["suspectNear", "suspectAgain"], scene: ["suspectNear", "suspectAgain"], tip: ["suspectNear"], power: ["suspectPin"], person: ["suspectSeen"], chat: ["suspectSeen"] });
function leaning(bot, ranked) {
  const kinds = LEAN[playOf(bot).obsess];
  return kinds ? [...ranked].sort((a, b) => b.score * (kinds.includes(b.why?.kind) ? 1.12 : 1) - a.score * (kinds.includes(a.why?.kind) ? 1.12 : 1)) : ranked;
}
function hash(text) {
  let value = 2166136261;
  for (const character of String(text)) value = Math.imul(value ^ character.charCodeAt(0), 16777619);
  return value >>> 0;
}
function pick(values, random = Math.random) { return values[Math.floor(random() * values.length)]; }
function distance(a, b) { return Math.hypot(Number(a?.x) - Number(b?.x), Number(a?.y) - Number(b?.y)); }

function josa(word, pair) {
  const [closed, open] = String(pair).split("/");
  // 숫자는 읽는 소리(1 일, 3 삼 …)로, 영어는 끝소리로 고른다.
  const text = String(word).trim().toLowerCase();
  const code = text.charCodeAt(text.length - 1);
  const hangul = code >= 0xac00 && code <= 0xd7a3;
  const rieul = hangul ? (code - 0xac00) % 28 === 8 : /[178l]$/.test(text);
  const tail = hangul ? (code - 0xac00) % 28 > 0 : rieul || /([036mn]|ng)$/.test(text);
  return `${word}${tail && !(pair === "으로/로" && rieul) ? closed : open}`;
}
function fill(template, slots = {}) {
  return template.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, key, pair) => {
    const value = slots[key] ?? "";
    return pair ? josa(value, pair) : String(value);
  });
}
function normalize(text) { return String(text).replace(/[\s~.!?…ㅋㅎㅠ;]+/g, ""); }

// 말투에 맞는 문장 하나를 세 언어로 만든다. recent에 있는 말은 피한다.
function lineIn(bot, intent, slots = {}, recent = [], random = Math.random) {
  const bank = LINES[intent];
  if (!bank) return { ko: "" };
  const voice = voiceOf(bot), tone = voice.polite ? "p" : "c";
  const options = bank[tone].map((template, index) => ({ template, index }))
    .filter(({ template }) => [...template.matchAll(/\{(\w+)/g)].every((match) => slots[match[1]]))
    .map(({ template, index }) => ({ text: fill(template, slots), index }));
  if (!options.length) return { ko: "" };
  const said = new Set(recent.map(normalize));
  const fresh = options.filter((option) => !said.has(normalize(option.text)));
  const { text, index } = pick(fresh.length ? fresh : options, random);
  const ko = decorate(text, voice, random);
  const laughs = /[ㅋㅎ]$/.test(ko) && !/[ㅋㅎ]$/.test(text);
  const words = { ko };
  for (const lang of Object.keys(FOREIGN)) words[lang] = fill(BotWords.LINES[lang][intent][tone][index], foreignSlots(slots, lang)) + (laughs ? pick(BotWords.LAUGHS[lang], random) : "");
  return withHabit(words, voice, random);
}
// 미리 써 둔 한 줄을 그 사람의 말투로 옮긴다. "반말|존댓말|영어|일본어 반말|일본어 존댓말" 또는 그 사람만의 말 "한국어|영어|일본어"
function voiced(bot, text, slots = {}, { habit = true, random = Math.random } = {}) {
  const parts = text.split("|"), own = parts.length === 3, voice = voiceOf(bot), at = voice.polite ? 1 : 0;
  const ja = own ? parts[2] : parts[3 + at].replace(/私/g, SELF_JA[bot?.castId] || "私");
  const words = { ko: fill(own ? parts[0] : parts[at], slots), en: fill(own ? parts[1] : parts[2], foreignSlots(slots, "en")), ja: fill(ja, foreignSlots(slots, "ja")) };
  // 앞에 붙는 버릇("있잖아,")은 주고받는 대화에서 어색하므로 말끝만 지킨다.
  return own || !habit ? words : withHabit(words, { ...voice, open: null }, random);
}
// 캐릭터의 입버릇을 세 언어에 똑같이 붙인다. 앞에 붙이는 말은 가끔만, 짧은 대답에는 쓰지 않는다.
function withHabit(words, voice, random = Math.random) {
  if (!voice.habit) return words;
  const said = { ...words };
  const lead = voice.open && words.ko.length >= 6 && random() < voice.habit * 0.45 ? pick(voice.open, random).split("|") : null;
  const tail = random() < voice.habit ? pick(voice.close, random).split("|") : null;
  Object.keys(words).forEach((lang) => {
    const at = ["ko", "en", "ja"].indexOf(lang);
    // 물음표, 웃음, 말줄임표처럼 이미 끝맺은 말에는 "냥" 같은 말만 그 앞에 넣는다.
    const [, body, end] = /^([\s\S]*?)((?: ?(?:[ㅋㅎㅠwｗ]+|笑|lol|haha|lmao)|[.!?~…。！？〜])*)$/.exec(words[lang]);
    if (tail && (!end || /[가-힣ぁ-んa-z]/.test(tail[at]))) said[lang] = body && end ? `${body}${tail[at].replace(/[!！~〜]+$/, "")}${end}` : `${words[lang]}${tail[at]}`;
    if (lead) said[lang] = `${lead[at]}${lang === "ja" ? "" : " "}${said[lang]}`;
  });
  return said;
}
// 첫인상과 속마음의 격차. 처음에는 첫인상대로 말하다가, 사람이 쓰러질수록 그 사람만의 마음이 새어 나온다. 같은 말은 한 판에 한 번만 한다.
// 봇의 역할은 보지 않는다. 역할에 따라 달라지면 이 말이 정체를 알려 주는 단서가 되어 버린다.
function quirkIn(bot, intent, fallen = 0, random = Math.random) {
  const line = BotWords.QUIRKS[bot?.castId]?.[intent];
  // 무너지고 돌아오는 말은 늘 하고, 빠져들거나 가라앉은 말은 한 판에 한 번만 한다.
  const forced = intent === "snap" || intent === "calm" || ["focus", "low"].includes(intent) && !bot.quirksSaid?.includes(intent);
  if (!line || !forced && (bot.quirksSaid?.includes(intent) || random() >= Math.min(0.7, 0.1 + fallen * 0.2))) return null;
  (bot.quirksSaid ||= []).push(intent);
  const [ko, en, ja] = line.split("|");
  return { ko, en, ja };
}
function line(...args) { return lineIn(...args).ko; }
// 이름·장소·시설·직업을 보는 사람의 언어로 바꾼다. 영어로 시설을 말할 때는 the를 붙인다.
const FACILITY_NAMES = new Set(["정비소", "식당", "교회", "전력 관리소", "상수도 관리소"]);
function foreignSlots(slots, lang) {
  return Object.fromEntries(Object.entries(slots).map(([key, value]) => {
    const word = FOREIGN[lang](value);
    return [key, lang === "en" && FACILITY_NAMES.has(value) ? `the ${word.toLowerCase()}` : word];
  }));
}
// 봇이 투표를 제안할 때 적는 이유
function reasonIn({ kind, slots }) {
  const name = slots.n;
  const ko = kind === "suspectKnown" ? "틱택토 시간을 넘겨 암살된 마피아였어요"
    : kind === "suspectJump" ? `버스로는 ${slots.a}에서 ${slots.b}까지 그렇게 빨리 못 가요`
      : kind === "suspectSeen" ? `${slots.p}에서 ${josa(name, "을/를")} 직접 봤어요`
        : kind === "suspectAgain" ? `사건이 날 때마다 ${josa(name, "이/가")} 가까이 있었어요`
          : kind === "suspectPin" ? `${slots.p}에 마피아 핀이 떴을 때 ${josa(name, "이/가")} ${slots.q}에 있었어요`
            : `사건 때 ${josa(name, "이/가")} ${slots.q}에 있었어요`;
  const words = { ko };
  for (const lang of Object.keys(FOREIGN)) words[lang] = fill(BotWords.REASONS[lang][kind] || BotWords.REASONS[lang].other, foreignSlots(slots, lang));
  return words;
}
// 길이가 정해진 말의 번역
function exactIn(text, lang) {
  for (const [length, lines] of Object.entries(EXACT_LINES)) {
    const index = lines.indexOf(text);
    if (index >= 0) return BotWords.EXACT_LINES[lang][length][index];
  }
  return null;
}
// 봇이 한 말(text)을 lang으로. made에는 말을 만들 때 함께 만든 번역이 들어 있다.
function spokenIn(text, lang, made) {
  if (!FOREIGN[lang]) return text;
  return made?.get(text)?.[lang] || exactIn(text, lang) || FOREIGN[lang](text);
}
function decorate(text, voice, random = Math.random) {
  let result = text;
  if (!/[ㅋㅎㅠ]/.test(result) && result.length > 3 && random() < voice.laugh) result += pick([" ㅋㅋ", " ㅋㅋㅋ", "ㅋㅋ"], random);
  // 급하게 치다 띄어쓰기를 빼먹는 정도의 실수만 낸다.
  if (random() < voice.typo) result = result.replace(" ", "");
  return result;
}
function exactLine(length, recent = [], random = Math.random) {
  const options = EXACT_LINES[Math.max(2, Math.min(10, length))];
  const fresh = options.filter((option) => !recent.includes(option));
  return pick(fresh.length ? fresh : options, random);
}

function typingMs(bot, text, random = Math.random) {
  const voice = voiceOf(bot);
  return Math.round(Math.max(700, Math.min(8_000, Array.from(text).length * voice.msPerChar * (0.8 + random() * 0.5))));
}
function readingMs(bot, text = "", random = Math.random) {
  return Math.round(900 + Array.from(String(text)).length * 35 + random() * 2_200);
}

/* ---------- 의심하기 ---------- */

// 가까운 시각·장소의 제보를 사건 하나로 묶는다.
// 올라온 지 조금 지난 제보는 이미 읽은 것으로 친다. 그 뒤에 지워져도 기억한다.
const READ_POST_MS = 15_000;
function readPosts(game, now) {
  game.botReadPosts ||= new Map();
  for (const post of game.socialFeed || []) {
    if (["witness", "blood"].includes(post.kind) && now - Number(post.at || 0) >= READ_POST_MS) game.botReadPosts.set(post.id, post);
  }
  for (const [id, post] of game.botReadPosts) if (now - Number(post.at || 0) > 600_000) game.botReadPosts.delete(id);
}
function incidentsOf(game, now, maxAge = 600_000) {
  const incidents = [];
  const feed = game.socialFeed || [];
  const shown = new Set(feed.map((post) => post.id));
  const posts = [...feed, ...[...(game.botReadPosts?.values() || [])].filter((post) => !shown.has(post.id))].sort((a, b) => a.at - b.at).filter((post) => ["witness", "blood"].includes(post.kind)
    && Number.isFinite(post.x) && Number.isFinite(post.y) && now - Number(post.at || 0) <= maxAge && Number(post.at || 0) <= now);
  for (const post of posts) {
    const same = incidents.find((item) => Math.abs(item.at - post.at) <= 45_000 && distance(item, post) <= 400);
    if (same) { same.count += 1; if (post.kind === "witness") same.kind = "witness"; }
    else incidents.push({ id: post.id, at: Number(post.seenAt || post.at), x: post.x, y: post.y, kind: post.kind, count: 1, location: post.location || "" });
  }
  return incidents;
}
function recordNear(player, at, limit = 110_000) {
  let best = null;
  for (const record of player.positionHistory || []) {
    const gap = Math.abs(Number(record.at || 0) - at);
    if (gap <= limit && (!best || gap < best.gap)) best = { gap, position: record.position, at: record.at };
  }
  return best;
}

function remember(bot, players, now, range = LIVE_RANGE) {
  const brain = bot.brain || (bot.brain = { sightings: new Map(), influence: new Map(), lastClaim: null });
  for (const other of players) {
    if (other.id === bot.id || !other.alive || distance(bot.position, other.position) > range) continue;
    const list = brain.sightings.get(other.id) || [];
    if (!list.length || now - list[list.length - 1].at >= 5_000) list.push({ at: now, x: other.position.x, y: other.position.y });
    while (list.length > 40 || (list.length && now - list[0].at > 360_000)) list.shift();
    brain.sightings.set(other.id, list);
  }
  return brain;
}
// 빨간 핀(누구인지 모르는 마피아)을 본 시각과 장소. 채팅으로 알린 것은 모두가, 혼자 본 것은 본인만 안다.
function rememberMafiaPin(bot, point, now) {
  const brain = remember(bot, [], now);
  brain.pins ||= [];
  if (brain.pins.length && now - brain.pins[brain.pins.length - 1].at < 30_000) return null;
  const pin = { id: `pin_${bot.id}_${now}`, at: now, x: point.x, y: point.y, kind: "pin" };
  brain.pins.push(pin);
  if (brain.pins.length > 12) brain.pins.shift();
  return pin;
}
// 다가온 마피아가 누구인지 짐작한다. 그 무렵 공개 기록이 핀에 가까웠던 사람을 고르는데, 기록이 띄엄띄엄 남아 틀릴 때도 많다.
function guessMafiaPin(game, bot, now) {
  const pin = bot.brain?.pins?.[bot.brain.pins.length - 1];
  if (!pin || now - pin.at > 90_000) return null;
  const guesses = game.players.filter((player) => player.alive && player.id !== bot.id).map((player) => {
    const record = recordNear(player, pin.at);
    const gap = record ? distance(record.position, pin) + record.gap / 1000 * 12 : Infinity;
    return { player, record, gap: gap * (0.4 + hash(`${pin.id}:${player.id}`) % 1000 / 1000 * 1.2) };
  }).filter((guess) => guess.gap <= 2_400).sort((a, b) => a.gap - b.gap);
  // 가끔은 두 번째로 가까운 사람을 잘못 짚는다.
  const guess = guesses[1] && hash(`${bot.id}:${pin.id}`) % 100 < 35 ? guesses[1] : guesses[0];
  return guess ? { player: guess.player, why: { kind: "suspectPin", incident: pin, record: guess.record } } : null;
}
function pinsKnownTo(game, bot, now) {
  const known = new Map([...(game.mafiaPinReports || []), ...(bot.brain?.pins || [])].map((pin) => [pin.id, pin]));
  return [...known.values()].filter((pin) => now - pin.at <= 600_000 && pin.at <= now);
}
function nudge(bot, playerId, amount) {
  const brain = bot.brain || (bot.brain = { sightings: new Map(), influence: new Map(), lastClaim: null });
  const next = Number(brain.influence.get(playerId) || 0) + amount;
  brain.influence.set(playerId, Math.max(-0.5, Math.min(0.5, next)));
}

// 틱택토 시간을 넘겨 암살되면서 정체가 드러난 마피아. 의사가 되살려도 기억한다.
function learnMafia(bot, playerId) {
  const brain = remember(bot, [], 0);
  (brain.known ||= new Set()).add(playerId);
}

// 두 사람의 기록이 같은 무렵 서로의 자리로 뒤바뀌었으면 자리를 바꾸는 능력으로 본다. SNS에는 나오지 않지만 기록을 보면 알 수 있다.
function tradedPlaces(game, player, from, to) {
  return game.players.some((other) => other !== player && (other.positionHistory || []).some((record, index, list) => {
    const before = list[index - 1];
    return before && Math.abs(record.at - to.at) <= 90_000 && distance(before.position, to.position) <= 1_500 && distance(record.position, from.position) <= 1_500;
  }));
}

// 후보별 의심 점수와 그렇게 생각한 이유. 점수가 높은 순서로 돌려준다.
function suspicions(game, bot, now = Date.now()) {
  const voice = voiceOf(bot);
  const candidates = game.players.filter((player) => player.alive && player.id !== bot.id);
  const incidents = [...incidentsOf(game, now), ...pinsKnownTo(game, bot, now)];
  const board = new Map(candidates.map((player) => [player.id, { player, score: 0, reasons: [], near: 0 }]));

  // 사람은 제보를 전부 꼼꼼히 보지 않는다. 놓치는 제보도 있고, 기록을 대충 읽기도 한다.
  const luck = (key) => hash(`${bot.id}:${key}`) % 1000 / 1000;
  const publicView = bot.id === "public";
  for (const incident of incidents) {
    const ownPin = incident.kind === "pin" && (bot.brain?.pins || []).some((pin) => pin.id === incident.id);
    if (!publicView && !ownPin && luck(incident.id) > 0.45 + voice.sharp * 0.4 + BotMind.patternOf(bot).gather) continue;
    const age = Math.max(0.4, 1 - (now - incident.at) / 900_000);
    const weight = (incident.kind === "witness" ? 1.7 : incident.kind === "pin" ? (ownPin ? OWN_PIN_WEIGHT : PIN_WEIGHT) : 1.15) * age;
    const closeness = candidates.map((player) => {
      const record = recordNear(player, incident.at);
      if (!record) return { player, value: 0, record: null };
      return { player, record, value: Math.exp(-(distance(record.position, incident) + record.gap / 1000 * 12) / 1_000) };
    });
    const average = closeness.reduce((sum, item) => sum + item.value, 0) / Math.max(1, closeness.length);
    for (const item of closeness) {
      const entry = board.get(item.player.id);
      const seen = (bot.brain?.sightings.get(item.player.id) || []).find((sight) => Math.abs(sight.at - incident.at) <= 12_000);
      if (seen) {
        const gap = distance(seen, incident);
        if (gap <= 150) { entry.score += 1.3 * age; entry.reasons.push({ kind: "suspectSeen", value: 1.3 * age, incident }); continue; }
        if (gap >= 600) { entry.score -= 1.2 * age; entry.alibi = incident; continue; }
      }
      const value = (item.value - average) * weight * (publicView ? 1 : 0.55 + luck(`${incident.id}:${item.player.id}`) * 0.75);
      entry.score += value;
      if (value > 0.18) {
        if (incident.kind === "pin") { entry.reasons.push({ kind: "suspectPin", value, incident, record: item.record }); continue; }
        entry.near += 1;
        entry.reasons.push({ kind: entry.near >= 2 ? "suspectAgain" : "suspectNear", value: value + (entry.near >= 2 ? 0.1 : 0), incident, record: item.record });
      }
    }
  }
  for (const entry of board.values()) {
    const history = entry.player.positionHistory || [];
    for (let index = 1; index < history.length; index += 1) {
      const from = history[index - 1];
      const to = history[index];
      if (now - to.at > 300_000) continue;
      // 그사이에 자리를 옮기는 능력이 쓰였다면(SNS에 나온다) 순간이동으로 몰지 않는다.
      if ((game.forcedMoves || []).some((at) => at >= from.at && at <= to.at)) continue;
      const seconds = Math.max(1, (to.at - from.at) / 1000);
      if (distance(from.position, to.position) > seconds * FASTEST_BUS * 1.08 && !tradedPlaces(game, entry.player, from, to)) {
        const value = 0.95 * voice.sharp;
        entry.score += value;
        entry.reasons.push({ kind: "suspectJump", value, from: from.position, to: to.position });
      }
    }
    if (bot.brain?.known?.has(entry.player.id)) {
      entry.score += 3;
      entry.reasons.push({ kind: "suspectKnown", value: 9 });
    }
    entry.score += Number(bot.brain?.influence.get(entry.player.id) || 0);
    // 사람마다 다른 "느낌". 2분마다 조금씩 바뀐다.
    const feeling = hash(`${bot.id}:${entry.player.id}:${Math.floor(now / 120_000)}`) % 1000 / 1000;
    entry.score += feeling * 0.3 * (1.25 - voice.sharp);
    // 처음부터 괜히 미덥지 않은 사람도 있다.
    if (incidents.length && !publicView) entry.score += (luck(`${game.startedAt}:${entry.player.id}`) - 0.5) * 0.7;
    // 실력이 낮을수록 엉뚱한 사람을 의심하고, 옆 사람 말에 함께 휩쓸린다.
    const skill = skillOf(bot, now);
    if (skill !== undefined) {
      const mistake = (key) => hash(`${key}:${entry.player.id}:${Math.floor(now / 200_000)}:착각`) % 1000 / 1000 - 0.5;
      entry.score += (mistake(bot.id) * 1.6 + mistake(game.startedAt) * 1.4) * (1 - skill);
    }
    entry.why = entry.reasons.sort((a, b) => b.value - a.value)[0] || null;
  }
  return [...board.values()].sort((a, b) => b.score - a.score);
}

/* ---------- 말 알아듣기 ---------- */

// 봇 캐릭터를 줄여 부르거나 귀엽게 부르는 말. 봇은 헷갈리지 않게 늘 제 이름을 쓰고, 사람이 이렇게 불러도 알아듣기만 한다.
const CALL_NAMES = Object.freeze({
  "히나": ["히낭"], "안즈": ["앙쥬"], "루루": ["루룽"],
  "나오": ["나옹", "나오링"], "호노카": ["호노", "노카"], "마히루": ["마히", "히루"],
  "나츠": ["나츙", "낫짱"], "미사키": ["미사"], "아카리": ["아카링", "카리"],
  "이진우": ["진우"],
  "카야": ["카얏"], "츠무기": ["츠무", "츠뭉"], "치요": ["치용"],
  "아오이": ["아오잉"], "치카": ["치캉"], "코토네": ["코토", "토네"],
  "미오": ["미옹"], "유즈": ["유쥬"], "시로": ["시롱"], "토와": ["토왕"], "시즈": ["시쥬"], "사요": ["사욤"], "하루": ["하룽"],
  "묘미": ["묘묘", "Myo-chan"], "라비타": ["비타", "라비"], "포멜": ["멜멜", "Pome"], "모모": ["모몽"], "쿠루미": ["루미", "Kuru"], "소라": ["솔아"], "지안": ["지앙"], "미르": ["미르링"], "루체": ["체체"], "레이": ["레잉"], "린": ["리니"], "메이": ["메잉"],
  "에델린": ["에델", "델린", "Edel"], "윌로": ["윌윌"], "아넬": ["넬넬"], "카이": ["카잉"], "스즈": ["스쥬"], "네무": ["네뭉"], "나기": ["나깅"], "시오리": ["시오", "Shio"], "하나비": ["하나빙", "Hana"],
  "카시아": ["카시", "시아", "Cass"], "디오네": ["디오"], "라이라": ["라잉", "ライラン"], "모카": ["모캉"], "에이다": ["에다"], "헬렌": ["렌렌"],
  "해솔": ["솔이", "Sol"], "이담": ["담담"], "다온": ["온이"], "로완": ["로로"], "오딜리": ["딜리", "Odi"], "네티": ["티티"], "렌": ["렌렝"], "베로나": ["베로", "로나", "Vero"], "셀린": ["셀셀"], "베키": ["벡키"],
  "피코": ["피콩"], "아야": ["아얌"], "사에": ["사엥"], "네네": ["네넹"], "신": ["시니"], "유리": ["유링"], "쿄": ["쿄쿄"], "나나": ["나낭"], "토키": ["토킹"], "사야": ["사양"], "진": ["지잉"], "유메": ["유멩"], "클라라": ["클라"], "팔레": ["레레"], "헤디": ["디디"], "메이벨": ["메벨", "벨벨"],
});
// 그 말이 다른 낱말의 일부가 아니라 따로 떨어져 있는지 본다(모카포트, 라디오네, 제이담당).
const AFTER_NAME = "야|아|님|씨|쨩|짱|이|가|은|는|을|를|도|랑|의|만|한테|에게|하고|부터|말고|네|거|좀|보다|처럼|죽|찍|뭐|어디|왜";
// 이름이면서 자주 쓰는 말이기도 한 것. "하루 종일", "하루만 더"는 사람을 부르는 말이 아니다.
const DAILY_WORDS = { "하루": /하루\s?(?:종일|이틀|하루|한\s?번|두\s?번|동안|정도|전|뒤|후|빨리|더|남)|하루(?:만|에(?!게)|치|살이|가\s?(?:다|길|짧|지나|멀)|는\s?(?:길|짧|더))/g };
function standsAlone(text, word) {
  if (Object.hasOwn(DAILY_WORDS, word)) text = text.replace(DAILY_WORDS[word], " ");
  if (/^[가-힣]+$/.test(word)) return new RegExp(`(?<![가-힣]|(?:^|[^가-힣])(?:한|두|세|네|몇|[0-9])\\s?)${word}(?=$|[^가-힣]|(?:${AFTER_NAME})(?![가-힣]{4}))`).test(text);
  if (/^[ァ-ヶー]+$/.test(word)) return new RegExp(`(?<![ァ-ヶー])${word}(?![ァ-ヶー])`).test(text);
  return /^[a-z]/i.test(word) ? new RegExp(`\\b${word}\\b`, "i").test(text) : text.includes(word);
}
// 다른 언어로 보는 사람은 봇을 번역된 이름으로 부른다.
function calledInForeign(value, player) {
  const name = String(player.nickname || ""), names = [FOREIGN.en(name), FOREIGN.ja(name)].filter((word) => word !== name);
  return names.some((word) => standsAlone(value, word));
}
// 네 글자 넘는 이름은 앞 두 글자로도 부른다. 게임에서 자주 쓰는 말이면 세 글자까지 본다.
const COMMON_PREFIX = new Set(["지도", "전력", "정비", "식당", "교회", "버스", "투표", "동네", "조용", "작은", "택시", "새벽", "비상", "우리", "진짜", "그냥", "나는", "마피", "시민"]);
// 사람이 쓰는 긴 이름은 확성기야, 산책아처럼 한 부분으로도 부른다. 그 말이 이름에 들어 있는 사람이 한 명뿐일 때만 그 사람으로 본다.
function calledByPart(value, players) {
  return [...value.matchAll(/(?:^|[\s,.!?~])([가-힣A-Za-z0-9]{2,}?)(?:아|야|님|씨)(?=[\s,.!?~ㅋㅎ]|$)/g)].map(([, part]) => players.filter((player) => String(player.nickname || "").includes(part)))
    .filter((found) => found.length === 1).map(([player]) => player);
}
function mentionedPlayers(text, players) {
  const value = String(text || ""), called = calledByPart(value, players);
  return players.filter((player) => {
    const name = String(player.nickname || "");
    if (name.length < 2 && !/^[가-힣]$/.test(name)) return false;
    if (called.includes(player)) return true;
    // 캐릭터 이름은 짧아서 다른 말 속에 들어 있기 쉽다. 따로 떨어져 있을 때만 이름으로 본다. 줄임 호칭은 같은 이름의 사람이 없을 때만 듣는다.
    const calls = CALL_NAMES[name] || [];
    if (calls.some((word) => standsAlone(value, word) && !players.some((other) => other !== player && String(other.nickname || "").includes(word)))) return true;
    if (!/[가-힣]/.test(value) && calledInForeign(value, player)) return true;
    if (/^[가-힣]{1,3}$/.test(name)) return standsAlone(value, name);
    if (value.includes(name)) return true;
    const characters = Array.from(name);
    if (characters.length < 4) return false;
    const short = characters.slice(0, 2).join("");
    if (COMMON_PREFIX.has(short)) return value.includes(characters.slice(0, 3).join(""));
    if (players.some((other) => other !== player && String(other.nickname || "").startsWith(short))) return false;
    return value.includes(short);
  });
}
// 누군가의 이름을 부르며 그 사람이 마피아라고 하거나, 사건 때의 기록을 들어 몰아가는 말. "왜 안 믿어요", "사건 때 근처에 있었어요" 같은 말이 섞여도 놓치지 않는다.
const BLAMES = /마피아|범인|의심|수상|이상(해|한|함)|찍(자|어|으)|잡(자|아)|내보내|쫓아내|처형|죽였|죽인|거짓말|(사건|암살|제보|혈흔|현장).{0,14}(근처|옆|가까|같|겹|맞|있었)|(기록|위치).{0,14}(같|맞|겹|근처|가까|수상)|\b(?:mafia|sus|suspicious|guilty|killer|liar|lied|killed|vote (?:for|out))\b|マフィア|犯人|あやしい|怪しい|疑|嘘|殺した|近くにいた/i;
const CLEARS = /(마피아|범인|의심|수상)[^.!?]{0,6}(아니야|아니에요|아닙|아님|아닌|아냐|안 ?되|안 ?돼)|(?:not|isn'?t|innocent|trust)\b.{0,12}(?:mafia|sus|guilty|killer)|innocent|(?:マフィア|犯人)じゃない|無実/i;
const ASKS_WHO = /누구|누가|누굴|누군|\bwho\b|誰|だれ/i;
// 기록으로 맞는지 가려낼 수 있는 말: 사건 때 가까이 있었다, 순간이동했다
const SAYS_NEAR = /(사건|암살|제보|혈흔|현장).{0,14}(근처|옆|가까|같|겹|있었)|(기록|위치).{0,14}(같|겹|근처|가까)|근처에 (있|계)|\b(?:near|close|at the scene|there when)\b|近く|現場/i;
const SAYS_JUMP = /순간 ?이동|기록이 튀|너무 빨|갑자기 (먼|멀)|teleport|too fast|jumped|瞬間移動|ワープ|速すぎ/i;
function blames(text) { const value = String(text || ""); return BLAMES.test(value) && !CLEARS.test(value) && !ASKS_WHO.test(value); }
function claimsIn(text) { const value = String(text || ""); return { near: SAYS_NEAR.test(value), jump: SAYS_JUMP.test(value) }; }

function understand(text) {
  const value = String(text || "").trim();
  if (!/[ㄱ-ㅎ가-힣]/.test(value)) return BotWords.understandForeign(value) || "other";
  if (/^[ㅋㅎ]+$/.test(value)) return "laugh";
  if (/^(ㅎㅇ|하이|안녕|반가|방가)/.test(value)) return "greet";
  if (/고마|감사|ㄱㅅ|땡큐/.test(value)) return "thanks";
  if (/바보|멍청|꺼져|트롤|ㅅㅂ|ㅂㅅ|ㅈㄴ|[시씨][발바]|병신|새끼|존나|미친 ?놈|묘비|닥[쳐치]/.test(value)) return "insult";
  if (/전번|(전화|폰|핸드폰) ?번호|주소|계좌|본명|실명|카톡|인스타|몇 ?살|나이가/.test(value)) return "private";
  if (/어떻게 (해|하|찾|이기|플레이)|뭐 ?(해야|하면)|하는 ?(법|방법)|처음(이|인|해)|방법|규칙/.test(value)) return "howto";
  if (/(누구|누가|누굴|누군).*(의심|마피아|범인|수상|같|찍|투표)|(의심|수상).*(누구|사람|있)|(마피아|범인).*(누구|누굴)|누구 ?같/.test(value)) return "askSuspect";
  if (/^(왜|왜요|이유|근거|어째서)([?？]|$|\s)/.test(value)) return "askWhy";
  if (/직업|능력이? 뭐/.test(value)) return "askJob";
  if (/살려|도와|무서|와 ?줘|와 ?주세요|같이 (다|가|있)|이리 와/.test(value)) return "help";
  if (/어디|위치|어딨/.test(value)) return "askWhere";
  if (/뭐 ?(해|함|하는|하세요)/.test(value)) return "askDoing";
  if (/아니야|아님|아니에요|아닌 ?(것|거|듯)|아냐|믿어|억울/.test(value)) return "defend";
  if (/마피아|범인|의심|수상|이상(해|한|함)|찍자|잡자|죽였|맞지|맞는/.test(value)) return "accuse";
  if (/투표/.test(value)) return "voteCall";
  return "other";
}

module.exports = { quirkIn, playOf, leaning, skillOf,
  rememberMafiaPin, guessMafiaPin, readPosts,
  CALL_NAMES, VOICES, LINES, EXACT_LINES, LIVE_RANGE,
  voiceOf, voiced, josa, fill, line, lineIn, reasonIn, spokenIn, exactLine, typingMs, readingMs, hash, distance,
  incidentsOf, recordNear, remember, nudge, learnMafia, suspicions, mentionedPlayers, understand, blames, claimsIn,
};
