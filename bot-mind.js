// 봇의 마음. 도파민(의욕과 흥분)·우울(가라앉음)·목표(지금 하려는 일)가 게임 중 일어난 일에 따라 오르내리고, 판단과 움직임을 바꾼다.
// 연구에서 보고된 심리 특징을 사람이 게임하는 모습으로 옮긴 것이며, 진단이 아니다. 근거가 엇갈리는 특징은 효과를 작게 둔다.
// 지킬 것: 시민과 마피아가 똑같이 겪는다(마음으로 정체를 알 수 없다) · 봇이 모르는 정보를 알려 주지 않는다 · 마음의 병을 의심할 이유로 쓰지 않는다.

/* 특징 값의 뜻
   base 도파민의 평소 높이 · gain 좋은 일에 들뜨는 정도 · loss 나쁜 일에 가라앉는 정도 · heal 회복하는 빠르기
   focus 빠져드는 정도 · effort 가라앉을수록 쉬는 시간이 늘어나는 정도 · need 투표를 열 때 더 필요한 확신 · learn 틀린 뒤 조심스러워지는 정도
   recheck 다시 볼수록 확신이 줄어드는 정도 · gather 단서를 모으는 양 · heed 남의 의견을 받아들이는 정도 · vigil 위협을 알아채는 정도
   faith 확인할 수 없는 말(무슨 일을 하는 사람인지, 무엇을 봤는지)을 믿는 정도 · lie 제 일을 물었을 때 꾸며 말하는 정도
   goals 목표를 고르는 비율(watch 의심하는 사람 지켜보기, place 집착하는 곳 가기, guard 곁을 지키기, hide 혼자 있기) */
const NORMAL = Object.freeze({ base: 0.5, gain: 1, loss: 1, heal: 1, focus: 1, effort: 0.6, need: 0, learn: 1, recheck: 0, gather: 0, heed: 1, vigil: 0, faith: 0.5, lie: 0.07, goals: { watch: 2, place: 2, guard: 1, hide: 1 } });
const type = (note, own) => Object.freeze({ ...NORMAL, note, ...own });
const PATTERNS = Object.freeze({
  // 확인을 되풀이할수록 기억에 대한 확신이 줄고, 결론을 내리는 문턱이 높다.
  checking: type("강박(확인)", { faith: 0.28, need: 0.1, learn: 1.6, recheck: 1, gather: 0.12, goals: { watch: 3, place: 4, guard: 0, hide: 1 } }),
  perfection: type("완벽주의", { faith: 0.35, lie: 0.03, loss: 1.3, need: 0.15, learn: 1.8, recheck: 0.4, gather: 0.1, goals: { watch: 3, place: 2, guard: 0, hide: 1 } }),
  scruples: type("지나친 죄책감", { faith: 0.72, lie: 0, loss: 1.5, heal: 0.8, need: 0.1, learn: 1.6, goals: { watch: 1, place: 4, guard: 3, hide: 0 } }),
  // 기다림을 못 견디고 관심 있는 일에는 깊이 빠져든다. 평소에는 자극이 모자라 자리를 자주 옮긴다.
  adhd: type("주의력결핍·과잉행동", { faith: 0.68, base: 0.38, gain: 1.4, focus: 2.2, effort: 0.3, need: -0.12, learn: 0.7, gather: -0.06, goals: { watch: 2, place: 5, guard: 1, hide: 0 } }),
  // 보상이 커도 힘을 들이려 하지 않는다. 즐거움이 없어서라기보다 나설 힘이 없다.
  depression: type("우울", { faith: 0.42, base: 0.34, gain: 0.55, loss: 1.3, heal: 0.6, focus: 0.5, effort: 1.3, need: 0.05, goals: { watch: 1, place: 2, guard: 1, hide: 3 } }),
  masked: type("웃는 얼굴의 우울", { faith: 0.6, lie: 0.15, base: 0.42, gain: 0.7, loss: 1.3, heal: 0.6, focus: 0.7, effort: 0.8, goals: { watch: 1, place: 3, guard: 3, hide: 0 } }),
  burnout: type("소진", { faith: 0.4, base: 0.4, gain: 0.7, loss: 0.8, heal: 0.6, focus: 0.7, effort: 1.1, goals: { watch: 1, place: 1, guard: 3, hide: 2 } }),
  // 목표에 다가갈수록 더 매달리고, 막히면 크게 꺾인다.
  hypomania: type("경조증", { faith: 0.66, lie: 0.2, base: 0.6, gain: 1.6, loss: 0.9, heal: 1.2, focus: 1.6, effort: 0.4, need: -0.12, learn: 0.5, heed: 0.8, goals: { watch: 4, place: 3, guard: 0, hide: 0 } }),
  // 자신감은 크지만 더 정확하지는 않고, 다른 사람의 의견을 덜 듣는다.
  grandiose: type("허세 뒤의 불안", { faith: 0.45, lie: 0.45, base: 0.55, gain: 1.3, loss: 1.3, need: -0.12, learn: 0.3, gather: -0.05, heed: 0.45, goals: { watch: 4, place: 1, guard: 1, hide: 0 } }),
  attention: type("관심을 바라는 마음", { faith: 0.74, lie: 0.3, gain: 1.5, loss: 0.8, need: -0.05, heed: 1.3, goals: { watch: 2, place: 1, guard: 4, hide: 0 } }),
  // 적은 단서로 결론을 내리고, 떨어진 일들을 하나로 잇는다.
  leaping: type("성급한 결론", { faith: 0.2, lie: 0.1, base: 0.56, gain: 1.3, focus: 1.3, need: -0.18, learn: 0.5, gather: -0.14, heed: 0.6, vigil: 0.1, goals: { watch: 4, place: 3, guard: 0, hide: 1 } }),
  // 불확실한 것을 견디기 어렵고 위험을 크게 본다. 틀린 일에서 너무 빨리 배운다.
  worry: type("불안", { faith: 0.36, loss: 1.4, heal: 0.8, need: 0.08, learn: 1.6, heed: 1.2, vigil: 0.12, goals: { watch: 1, place: 1, guard: 4, hide: 1 } }),
  panic: type("공황", { faith: 0.5, loss: 1.4, need: 0.08, learn: 1.3, heed: 1.2, vigil: 0.18, goals: { watch: 0, place: 3, guard: 4, hide: 1 } }),
  separation: type("분리불안", { faith: 0.8, gain: 1.2, loss: 1.5, heal: 1.4, heed: 1.4, vigil: 0.08, goals: { watch: 0, place: 1, guard: 7, hide: 0 } }),
  // 남의 눈이 두렵고, 말하고 난 뒤 그 장면을 되씹는다. 다수를 거스르기 어렵다.
  shy: type("사회불안", { faith: 0.52, loss: 1.2, need: 0.15, learn: 1.6, recheck: 0.3, heed: 1.45, vigil: 0.05, goals: { watch: 1, place: 4, guard: 0, hide: 4 } }),
  mute: type("선택적 함구", { faith: 0.38, lie: 0, loss: 1.1, need: 0.15, gather: 0.08, heed: 0.9, goals: { watch: 3, place: 3, guard: 0, hide: 2 } }),
  // 위협에 주의가 묶이거나 오히려 피한다. 사람마다 달라서 효과를 작게 둔다.
  trauma: type("외상 뒤 스트레스", { faith: 0.24, loss: 1.3, heal: 0.7, learn: 1.2, vigil: 0.12, goals: { watch: 2, place: 3, guard: 2, hide: 1 } }),
  rescuer: type("구하지 못한 죄책감", { faith: 0.66, gain: 1.2, loss: 1.5, heal: 0.8, focus: 1.3, vigil: 0.1, goals: { watch: 2, place: 4, guard: 4, hide: 0 } }),
  // 기억이 비는 시간이 있다. 자기를 믿지 못해 적어 둔 것에 매달리고 여러 번 다시 본다.
  gaps: type("기억의 빈틈", { faith: 0.3, base: 0.47, gain: 0.9, need: 0.05, learn: 1.2, recheck: 0.4, gather: 0.08, heed: 0.8, goals: { watch: 3, place: 3, guard: 0, hide: 1 } }),
  // 모자란 만큼 더 움직이려 한다. 인정받으면 들뜨고, 틀리면 자기 탓을 오래 한다. 근거가 엇갈려 효과를 작게 둔다.
  overtry: type("열등감", { faith: 0.62, base: 0.48, gain: 1.3, loss: 1.25, effort: 0.3, need: 0.05, learn: 1.4, gather: 0.08, heed: 1.2, goals: { watch: 2, place: 4, guard: 3, hide: 0 } }),
  // 감정이 무뎌져 좋은 일에도 나쁜 일에도 덜 흔들린다.
  numb: type("이인증", { faith: 0.44, base: 0.45, gain: 0.5, loss: 0.45, effort: 0.8, heed: 0.7, goals: { watch: 1, place: 3, guard: 0, hide: 3 } }),
  dreaming: type("비현실감", { faith: 0.58, base: 0.45, gain: 0.7, loss: 0.7, effort: 0.8, gather: -0.05, heed: 0.9, goals: { watch: 1, place: 2, guard: 2, hide: 2 } }),
  wordless: type("감정을 읽기 어려움", { faith: 0.4, lie: 0, gain: 0.6, loss: 0.7, gather: 0.08, heed: 0.6, goals: { watch: 3, place: 3, guard: 0, hide: 1 } }),
  // 말의 겉모양에 덜 흔들리고 앞뒤가 맞는지를 본다. 정해진 순서가 깨지면 힘들어한다. 병이 아니라 타고난 방식이다.
  steady: type("자폐 스펙트럼의 특성", { faith: 0.5, lie: 0, focus: 1.5, need: 0.05, gather: 0.12, heed: 0.55, goals: { watch: 2, place: 6, guard: 0, hide: 1 } }),
  // 틀렸다는 신호가 잘 들어오지 않고 깜빡 놓친다.
  sleepless: type("불면", { faith: 0.6, base: 0.46, gain: 1.1, loss: 0.7, heal: 0.6, focus: 1.4, need: -0.08, learn: 0.15, gather: -0.08, goals: { watch: 3, place: 5, guard: 0, hide: 0 } }),
  // 빨리 마음을 주고, 거절에 크게 무너진다.
  rejection: type("거절에 예민함", { faith: 0.76, gain: 1.5, loss: 1.7, heal: 1.2, heed: 1.1, vigil: 0.05, goals: { watch: 2, place: 1, guard: 3, hide: 3 } }),
  caring: type("지나친 돌봄", { faith: 0.78, lie: 0.03, gain: 1.2, loss: 1.2, effort: 0.3, need: 0.08, heed: 1.35, goals: { watch: 0, place: 4, guard: 5, hide: 0 } }),
  // 지난 일이 바래지 않는다. 단서를 거의 놓치지 않지만 나쁜 일도 오래 남는다.
  vivid: type("잊지 못하는 기억", { faith: 0.34, loss: 1.2, heal: 0.4, gather: 0.16, heed: 0.7, goals: { watch: 4, place: 2, guard: 0, hide: 2 } }),
  // 지난 잘못을 되풀이해 떠올린다. 나쁜 기분이 천천히 풀린다.
  regret: type("되풀이되는 후회", { faith: 0.5, loss: 1.4, heal: 0.5, need: 0.1, learn: 1.6, gather: 0.1, goals: { watch: 3, place: 2, guard: 1, hide: 2 } }),
  // 마음이 건강한 이웃들. 흔들리면 흔들린다고 말하고, 남에게 기대고, 쉬면 제자리로 돌아온다.
  sunny: type("금세 밝아지는 마음", { faith: 0.74, base: 0.53, gain: 1.15, loss: 0.85, heal: 1.6, goals: { watch: 1, place: 3, guard: 3, hide: 0 } }),
  brave: type("앞장서는 마음", { faith: 0.6, base: 0.54, gain: 1.1, loss: 0.85, heal: 1.4, effort: 0.35, goals: { watch: 2, place: 3, guard: 3, hide: 0 } }),
  patient: type("차분히 보는 마음", { faith: 0.44, gain: 0.9, loss: 0.8, heal: 1.3, focus: 1.2, need: 0.03, gather: 0.05, goals: { watch: 4, place: 2, guard: 1, hide: 1 } }),
  dry: type("농담으로 넘기는 마음", { faith: 0.32, lie: 0.2, gain: 0.9, loss: 0.8, heal: 1.4, heed: 0.9, goals: { watch: 3, place: 3, guard: 2, hide: 0 } }),
  // 버려질까 두려워 감정이 크게 오르내린다. 누가 답해 주면 금방 풀린다.
  abandoned: type("버려질까 하는 두려움", { faith: 0.64, lie: 0.15, base: 0.55, gain: 1.6, loss: 1.6, heal: 1.4, need: -0.06, heed: 1.2, goals: { watch: 2, place: 1, guard: 6, hide: 0 } }),
});
const OF = Object.freeze({
  "pink-hina": "sunny", "pink-anzu": "dry", "pink-ruru": "brave",
  "horror-nao": "brave", "horror-honoka": "dry", "horror-mahiru": "sunny",
  "classic-natsu": "sunny", "classic-misaki": "patient", "classic-akari": "sunny",
  "classic-jinwoo": "dry",
  "horror-kaya": "brave", "horror-tsumugi": "sunny", "horror-chiyo": "dry",
  "classic-aoi": "sunny", "classic-chika": "brave", "classic-kotone": "patient",
  "classic-mio": "checking", "horror-shizu": "numb", "space-stella": "attention", "cyber-arc": "wordless", "cyber-rei": "gaps", "extra-lena": "steady", "dev-lint": "caring", "cyber-neon": "adhd", "cyber-rin": "masked", "dev-ruby": "perfection",
  "dungeon-ria": "rescuer", "dungeon-suzu": "checking", "classic-yuzu": "rejection", "classic-shiro": "sleepless", "space-luna": "dreaming", "pink-mochi": "masked", "pink-momo": "attention", "dungeon-serena": "vivid", "dungeon-nemu": "vivid", "dungeon-miel": "scruples", "dungeon-kai": "overtry", "pink-latte": "rejection", "pink-kurumi": "vivid",
  "pink-pudding": "separation", "pink-sora": "adhd", "horror-sayo": "separation", "dev-pi": "hypomania", "extra-mina": "mute", "pirate-shiori": "regret", "pirate-nagi": "grandiose", "space-nova": "trauma", "pirate-hanabi": "abandoned",
  "cyber-yuki": "shy", "cyber-mei": "burnout", "extra-eri": "leaping", "extra-karin": "worry", "horror-towa": "abandoned", "extra-coco": "depression", "dev-aya": "perfection", "dev-sae": "trauma", "dev-nene": "attention", "dev-shin": "shy", "space-yuri": "caring", "space-kyo": "trauma", "space-nana": "worry", "space-toki": "numb", "dungeon-saya": "perfection", "cyber-jin": "regret", "pink-yume": "masked",
  "classic-haru": "masked", "classic-hanbyeol": "sleepless", "classic-seoyun": "checking", "classic-yuna": "burnout", "horror-lea": "trauma", "horror-eve": "numb", "horror-mori": "panic", "horror-ren": "regret",
  "pirate-marie": "hypomania", "pirate-coral": "wordless", "pirate-isla": "worry",
});
const patternOf = (bot) => PATTERNS[OF[bot?.castId]] || NORMAL;

const clamp = (value) => Math.max(0, Math.min(1, value));
// 핑크핑크의 사람들은 겉으로 늘 밝다. 흔들려도 티를 내지 않고 속으로만 쌓다가 한꺼번에 무너진다.
// 모두가 똑같이 겪는 일에만 쌓인다. 혼자 있던 시간이나 지목당한 일을 넣으면 마피아가 더 자주 무너져 정체가 드러난다.
const hides = (bot) => /^pink-/.test(bot?.castId || "");
function drift(bot, amount) { if (bot.mind && hides(bot)) bot.mind.far = clamp(bot.mind.far + amount); }
const isBroken = (bot) => hides(bot) ? bot.mind.far >= bot.mind.edge : bot.mind.stress >= 1;
function open(bot, now) {
  return bot.mind ||= { drive: patternOf(bot).base, low: 0, stress: 0, far: 0, edge: 0.7 + Math.random() * 0.3, flow: 0, focusUntil: 0, wrongs: 0, looks: 0, goal: null, at: now, deaths: 0, snaps: 0, until: 0, restUntil: 0, near: 0, called: false, vote: null, outcome: null };
}
// 좋은 일은 도파민을 올리고, 나쁜 일은 도파민을 내리고 우울을 쌓는다.
function cheer(bot, amount, relief = true) {
  if (!bot.mind) return;
  bot.mind.drive = clamp(bot.mind.drive + amount * patternOf(bot).gain);
  if (relief) bot.mind.low = clamp(bot.mind.low - amount * 0.3);
}
function hurt(bot, amount, stress = amount) {
  if (!bot.mind) return;
  // 같은 일을 겪어도 무뎌진 사람은 거의 흔들리지 않고, 예민한 사람은 크게 흔들린다.
  bot.mind.stress += stress * (0.1 + 0.68 * patternOf(bot).loss);
  bot.mind.drive = clamp(bot.mind.drive - amount * 0.6);
  bot.mind.low = clamp(bot.mind.low + amount * patternOf(bot).loss);
}
// 상태가 바뀌면 그 이름(focus, low)을 돌려준다. 시간이 지나면 도파민은 평소 높이로, 우울은 0으로 돌아간다. 목표를 좇으며 알맞게 들떠 있으면 빠져든다.
function pass(bot, now, seconds) {
  const mind = bot.mind, own = patternOf(bot);
  mind.drive += (own.base - mind.drive) * Math.min(1, seconds / 100);
  mind.low = clamp(mind.low - seconds * own.heal * 0.0017);
  if (now < mind.focusUntil) return "";
  if (mind.focusUntil) { mind.focusUntil = 0; mind.flow = 0; mind.drive = clamp(mind.drive - 0.15); }
  const ready = mind.goal && mind.drive >= 0.52 && mind.drive <= 0.9 && mind.low < 0.5;
  mind.flow = ready ? mind.flow + seconds * own.focus : Math.max(0, mind.flow - seconds * 0.5);
  if (mind.flow >= 45) { mind.focusUntil = now + 75_000; return "focus"; }
  if (mind.low > 0.6 && !mind.sunk) { mind.sunk = true; return hides(bot) ? "" : "low"; }
  if (mind.low < 0.3) mind.sunk = false;
  return "";
}
// 빠져들면 자기 티어보다 한 단계 위의 판단을, 너무 가라앉거나 너무 들뜨면 한 단계 아래의 판단을 한다.
function shift(bot, now) {
  const mind = bot?.mind;
  if (!mind) return 0;
  if (now < mind.until) return -1;
  if (now < mind.focusUntil) return 1;
  return mind.low > 0.6 || mind.drive > 0.92 ? -1 : 0;
}
// 가라앉으면 오래 쉬고, 들뜨면 가만있지 못한다.
function restless(bot) {
  const mind = bot?.mind;
  return mind ? Math.max(0.5, Math.min(2.2, 1 + mind.low * patternOf(bot).effort - (mind.drive - 0.5) * 0.5)) : 1;
}
// 투표를 열기까지 더 필요한 확신.
function caution(bot) {
  const mind = bot?.mind, own = patternOf(bot);
  return mind ? own.need + Math.min(0.3, mind.wrongs * 0.1 * own.learn) + Math.min(0.15, mind.looks * 0.02) * own.recheck + mind.low * 0.12 - Math.max(0, mind.drive - 0.6) * 0.4 : 0;
}
function chooseGoal(bot, random = Math.random) {
  const goals = Object.entries(patternOf(bot).goals), mind = bot.mind;
  // 가라앉으면 목표를 세우지 못할 때가 많다.
  if (mind.low > 0.45 && random() < mind.low * 0.7) return null;
  let left = random() * goals.reduce((sum, [, weight]) => sum + weight, 0);
  return goals.find(([, weight]) => (left -= weight) < 0)?.[0] || "watch";
}

module.exports = { PATTERNS, OF, NORMAL, patternOf, open, cheer, hurt, pass, shift, restless, caution, chooseGoal, hides, drift, isBroken };
