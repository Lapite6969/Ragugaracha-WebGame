"use strict";

const personalities = Object.freeze({
  observer: Object.freeze({ label: "차분한 관찰자", chat: ["조금 더 지켜보고 판단할게요.", "방금 올라온 기록부터 확인해 볼게요.", "지금은 단정하지 않는 게 좋겠습니다."], posts: ["지나가는 길에 주변을 살펴보고 있습니다.", "오늘은 눈에 띄는 일이 많네요.", "시간이랑 위치를 같이 적어둡니다."] }),
  curious: Object.freeze({ label: "호기심 많은 질문가", chat: ["그때 어디쯤 있었는지 기억나요?", "이 글이 올라온 시간도 확인해 봐요.", "다른 분은 어떻게 보셨나요?"], posts: ["방금 본 장면이 조금 신경 쓰이네요.", "시간대가 맞는지 다시 확인 중입니다.", "이 근처 상황을 더 알아보고 싶어요."] }),
  quiet: Object.freeze({ label: "말수 적은 기록가", chat: ["기록해 두겠습니다.", "시간은 확인했습니다.", "저는 조금 더 살펴볼게요."], posts: ["현재 위치와 시간을 적어 둡니다.", "주변은 조용합니다.", "확인한 내용만 남깁니다."] }),
  social: Object.freeze({ label: "사교적인 분위기꾼", chat: ["다들 너무 급하게 결론 내리진 말아요.", "저도 같이 확인해 볼게요.", "방금 이야기 흥미롭네요."], posts: ["오늘은 동네가 평소보다 북적이네요.", "잠깐 들렀다가 가는 중입니다.", "다들 무사히 다니세요."] }),
  skeptic: Object.freeze({ label: "의심 많은 검토자", chat: ["시간 순서가 맞는지 봐야겠어요.", "그 말만으로는 확정하기 어렵습니다.", "앞뒤 기록을 비교해 보죠."], posts: ["올라온 기록의 시간대를 비교하고 있습니다.", "한 가지 단서만으로는 판단하지 않으려 합니다.", "엇갈리는 내용을 다시 확인 중입니다."] }),
  helper: Object.freeze({ label: "협력적인 안내자", chat: ["기억나는 내용을 차분히 나눠 주세요.", "제가 본 것도 정리해서 올릴게요.", "다 같이 시간대를 맞춰 보면 좋겠어요."], posts: ["필요한 분이 있을까 봐 주변 정보를 남깁니다.", "확인한 위치를 기록해 둡니다.", "서로 본 내용을 맞춰 보면 좋겠습니다."] }),
  bold: Object.freeze({ label: "결단 빠른 행동가", chat: ["지금 나온 정황부터 확인하죠.", "이대로면 투표를 열어도 될 것 같아요.", "저는 우선 한 명을 확인하고 싶습니다."], posts: ["의심되는 시간대를 확인하고 있습니다.", "현장 쪽 기록을 살펴보는 중입니다.", "이상한 점이 있으면 바로 공유할게요."] }),
  cautious: Object.freeze({ label: "신중한 중재자", chat: ["확실한 부분과 추측을 나눠서 봅시다.", "다른 가능성도 남겨두면 좋겠어요.", "서로의 위치를 먼저 맞춰 볼까요?"], posts: ["확인된 사실과 추측을 구분해 적습니다.", "조용히 주변을 살펴보고 있습니다.", "지나간 시간을 다시 떠올리는 중입니다."] }),
  playful: Object.freeze({ label: "가벼운 농담꾼", chat: ["추리 시작이네요. 일단 기록부터 볼게요.", "범인은 아직 모르지만 시간은 확인했어요.", "분위기는 가볍게, 판단은 신중하게요."], posts: ["오늘 동네 탐방 중입니다.", "방금 지나온 길을 기록해 둬요.", "별일 없으면 그게 제일 좋죠."] }),
});

const catalog = Object.freeze([
  ["연두모자", "observer", "civilian"],
  ["새벽산책", "quiet", "civilian"],
  ["편의점야간", "social", "civilian"],
  ["빈칸연습", "skeptic", "impersonator"],
  ["정류장기록", "observer", "bus_union"],
  ["전력반장", "helper", "power_worker"],
  ["동네확성기", "bold", "agitator"],
  ["파란우산", "skeptic", "social_admin"],
  ["한표더", "bold", "politician"],
  ["창문너머", "cautious", "civilian"],
  ["막차수집", "curious", "civilian"],
  ["지도접기", "observer", "civilian"],
  ["라디오고장", "playful", "civilian"],
  ["모퉁이기록", "quiet", "civilian"],
  ["초록불", "helper", "civilian"],
  ["손목시계", "skeptic", "civilian"],
  ["새벽편의점", "social", "civilian"],
  ["열두시공원", "cautious", "civilian"],
  ["종이컵", "playful", "civilian"],
  ["조용한연필", "quiet", "civilian"],
  ["남쪽출구", "observer", "civilian"],
  ["낡은키", "curious", "civilian"],
  ["택시정류장", "bold", "civilian"],
  ["작은신호등", "helper", "civilian"],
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

module.exports = { catalog, personalities };
