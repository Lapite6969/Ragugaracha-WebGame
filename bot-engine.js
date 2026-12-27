"use strict";

const personalities = Object.freeze({
  observer: Object.freeze({ label: "차분한 관찰자" }),
  curious: Object.freeze({ label: "호기심 많은 질문가" }),
  quiet: Object.freeze({ label: "말수 적은 기록가" }),
  social: Object.freeze({ label: "사교적인 분위기꾼" }),
  skeptic: Object.freeze({ label: "의심 많은 검토자" }),
  helper: Object.freeze({ label: "협력적인 안내자" }),
  bold: Object.freeze({ label: "결단 빠른 행동가" }),
  cautious: Object.freeze({ label: "신중한 중재자" }),
  playful: Object.freeze({ label: "가벼운 농담꾼" }),
});

const catalog = Object.freeze([
  ["연두모자", "observer", "civilian"],
  ["새벽산책", "quiet", "ninja"],
  ["편의점야간", "social", "influencer"],
  ["빈칸연습", "skeptic", "impersonator"],
  ["정류장기록", "observer", "bus_union"],
  ["전력반장", "helper", "power_worker"],
  ["동네확성기", "bold", "agitator"],
  ["파란우산", "skeptic", "social_admin"],
  ["한표더", "bold", "politician"],
  ["창문너머", "cautious", "civilian"],
  ["막차수집", "curious", "civilian"],
  ["지도접기", "observer", "dimension_walker"],
  ["라디오고장", "playful", "civilian"],
  ["모퉁이기록", "quiet", "watcher"],
  ["초록불", "helper", "doctor"],
  ["손목시계", "skeptic", "civilian"],
  ["새벽편의점", "social", "civilian"],
  ["열두시공원", "cautious", "herbalist"],
  ["종이컵", "playful", "civilian"],
  ["조용한연필", "quiet", "civilian"],
  ["남쪽출구", "observer", "civilian"],
  ["낡은키", "curious", "warden"],
  ["택시정류장", "bold", "racer"],
  ["작은신호등", "helper", "architect"],
  ["물결무늬", "cautious", "civilian"],
  ["보도블록", "skeptic", "civilian"],
  ["유리창청소", "social", "civilian"],
  ["비상계단", "bold", "civilian"],
  ["유리병수집", "playful", "civilian"],
].map(([nickname, personality, jobId], index) => Object.freeze({
  id: `bot_${String(index + 1).padStart(2, "0")}`,
  nickname,
  personality,
  jobId,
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
    const priority = (personality[facilityId] || 0.6) + (job[facilityId] || 0);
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
  catalog, personalities, FACILITY_IDS, ticTacToeWinner, ticTacToeMove, chooseFacilityPlan, shouldRequestFacilityHelp,
  acceptsFacilityRequest, facilityRequestFromText,
};
