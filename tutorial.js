"use strict";

// 튜토리얼: 실제 게임 창 위에서 "고른다 → 어떻게 되는지 본다 → 이유를 안다"를 되풀이한다.
// 서버에는 아무것도 보내지 않는다. 문제마다 state.game 을 처음부터 새로 만들므로 순서를 오가도 상태가 꼬이지 않는다.
// game.js 의 state, $, esc, renderGame 등을 함께 쓰며, game.js 보다 먼저 불러온다.

const TUTORIAL_PLACE = Object.freeze({
  역삼동: { x: 1750, y: 1750 }, 도곡동: { x: 1250, y: 3750 }, 삼성동: { x: 3750, y: 1750 }, 대치동: { x: 2750, y: 2750 },
});
// 서버의 강남 지도와 같은 동 배치. 같은 좌표가 실제 게임과 같은 이름으로 보이게 한다.
const TUTORIAL_DONGS = ["신사동", "논현동", "압구정동", "청담동", "삼성동", "역삼동", "대치동", "도곡동", "개포동", "일원동", "수서동", "세곡동", "자곡동", "율현동"];
const TUTORIAL_DONG_GRID = [
  [0, 0, 0, 2, 2, 3, 3, 3, 3, 3, 3, 3], [0, 1, 1, 2, 2, 3, 3, 3, 3, 3, 3, 3],
  [1, 1, 1, 5, 5, 4, 4, 4, 3, 3, 3, 3], [1, 1, 5, 5, 5, 4, 4, 4, 4, 3, 3, 3],
  [1, 5, 5, 5, 6, 6, 4, 4, 4, 3, 3, 3], [5, 5, 5, 6, 6, 6, 6, 4, 4, 4, 3, 3],
  [5, 5, 7, 7, 6, 6, 6, 6, 4, 4, 4, 4], [7, 7, 7, 7, 8, 8, 6, 6, 9, 9, 4, 4],
  [7, 7, 7, 8, 8, 8, 8, 9, 9, 10, 10, 4], [7, 8, 8, 8, 8, 8, 9, 9, 10, 10, 10, 11],
  [8, 8, 8, 8, 8, 9, 9, 10, 10, 11, 12, 13], [8, 8, 8, 8, 9, 9, 10, 10, 11, 11, 12, 13],
];

const tutorial = { course: "", index: 0, pick: -1, tried: new Set(), visited: new Set(), place: "", incidentAt: 0, previous: null, heldSnapshot: null };

/* ---------- 연습용 게임 상태 ---------- */

function createTutorialGame(role, names, own) {
  const now = Date.now();
  const person = (id, nickname, position) => ({
    id, nickname, avatarUrl: null, role: "citizen", jobId: "civilian", alive: true, spectating: false,
    blocks: new Set(), position, locationVisible: true, locationHistory: [], transit: null,
  });
  const players = [person(state.userId, userNickname(), { ...own }), ...names.map((name) => person(name, name, { ...own }))];
  players[0].role = role;
  return {
    phase: "live", ended: false, seconds: 1_080, players, mafiaCount: 1, voteQuorum: Math.ceil(players.length * 0.4),
    world: {
      size: 6000, position: { ...own }, transit: null, vehicles: [], facilities: {}, restrooms: [], restroomMapPoints: [],
      dongGrid: TUTORIAL_DONG_GRID, legalDongs: TUTORIAL_DONGS, transitPausedClientUntil: 0, clientTransitArrivalAt: 0,
    },
    voteState: { status: "idle", attemptsUsed: 0, maxAttempts: 2, draft: null, approvals: new Set(), ballots: new Map(), eligibleVoterIds: [], seconds: 0, proposalSeconds: 0, lastResult: null },
    voteChat: [], messages: [], socialFeed: [], assassinationTargets: [], nearbyCoordinates: [], nearbyPings: [], mafiaBystanders: [], myBloodRisk: 0,
    ownedPersonas: [{ id: state.userId, nickname: userNickname(), pendingLengths: [] }], activePersonaId: state.userId,
    teleportClientReadyAt: 0, assassinationClientReadyAt: 0, socialDeleteClientReadyAt: 0, transitStopClientReadyAt: 0,
    facilityTask: null, currentApp: "home", createdAt: now,
  };
}
function tutorialPerson(game, id) { return game.players.find((player) => player.id === id); }
function tutorialPlaceLabel(point) {
  const x = Math.floor(point.x / 500), y = Math.floor(point.y / 500);
  return `강남구 ${TUTORIAL_DONGS[TUTORIAL_DONG_GRID[y][x]]} ${String(x + 1).padStart(2, "0")}-${String(y + 1).padStart(2, "0")}`;
}
// 지도와 참가자 창에 보일 위치. live 는 실시간, 아니면 1분 30초마다 남는 기록이다.
function tutorialLocate(game, id, point, live) {
  const player = tutorialPerson(game, id), own = game.world.position, at = tutorial.incidentAt;
  player.position = { ...point };
  player.locationHistory = [{ at: at - 90_000, location: tutorialPlaceLabel({ x: point.x, y: point.y + 500 }) }, { at, location: tutorialPlaceLabel(point) }];
  const place = {
    id, nickname: player.nickname, x: point.x, y: point.y, location: tutorialPlaceLabel(point), live, alive: player.alive,
    distance: Math.round(Math.hypot(point.x - own.x, point.y - own.y)), updatedAt: live ? Date.now() : at,
  };
  game.nearbyCoordinates = [...game.nearbyCoordinates.filter((item) => item.id !== id), place];
}
// 500m 안의 사람은 이름 없이 보인다. 빨간 핀만 마피아다.
function tutorialPing(game, kind, point) {
  const own = game.world.position;
  game.nearbyPings = [...game.nearbyPings, { kind, x: point.x, y: point.y, distance: Math.round(Math.hypot(point.x - own.x, point.y - own.y)) }];
}
function tutorialMoveMe(game, point) {
  game.world.position = { ...point };
  game.players[0].position = { ...point };
  for (const item of game.nearbyCoordinates) item.distance = Math.round(Math.hypot(item.x - point.x, item.y - point.y));
}
function tutorialKill(game, id) {
  const player = tutorialPerson(game, id);
  player.alive = false;
  player.spectating = true;
  game.nearbyCoordinates = game.nearbyCoordinates.filter((item) => item.id !== id);
  game.assassinationTargets = game.assassinationTargets.filter((item) => item.id !== id);
  tutorialSay(game, "", `${player.nickname}님이 암살당했습니다.`);
}
function tutorialSay(game, id, text) {
  const player = id === "me" ? game.players[0] : tutorialPerson(game, id);
  game.messages.push({ id: `tutorial-${game.messages.length}`, at: tutorial.incidentAt + 1_000 + game.messages.length * 9_000, text, ...(player ? { authorId: player.id, nickname: player.nickname, own: id === "me" } : { system: true, kind: "death" }) });
}
function tutorialPost(game, author, text, point, kind = "witness") {
  game.socialFeed.push({ id: `tutorial-post-${game.socialFeed.length}`, author, avatarUrl: null, text, x: point.x, y: point.y, location: tutorialPlaceLabel(point), kind, at: tutorial.incidentAt + 12_000 + game.socialFeed.length * 9_000 });
}
const TUTORIAL_KILL_TEXT = "이 근처에서 참가자 한 명이 암살당하는 장면을 목격했습니다.";

// 시민 편: 수빈이 역삼동에서 당했고, 이진우가 마피아다.
function citizenTutorialScene(game) {
  tutorialPerson(game, "이진우").role = "mafia";
  tutorialLocate(game, "재민", TUTORIAL_PLACE.삼성동, false);
  tutorialLocate(game, "하린", TUTORIAL_PLACE.대치동, false);
  tutorialLocate(game, "이진우", TUTORIAL_PLACE.역삼동, false);
  tutorialKill(game, "수빈");
  tutorialPost(game, "행인 0001", TUTORIAL_KILL_TEXT, TUTORIAL_PLACE.역삼동);
}
function citizenTutorialAsk(game) {
  tutorialSay(game, "me", "이진우님, 그때 어디 있었어요?");
  tutorialSay(game, "이진우", "저는 대치동에 있었어요.");
}
function citizenTutorialAsked(game) {
  citizenTutorialScene(game);
  citizenTutorialAsk(game);
}
function citizenTutorialDraft(game, nominee = "") {
  citizenTutorialAsked(game);
  tutorialSay(game, "하린", "저 대치동인데 이진우님 못 봤어요.");
  game.voteState.status = "draft";
  game.voteState.draft = { proposerId: state.userId, nominees: nominee ? [nominee] : [], evidenceText: "기록은 역삼동인데 대치동에 있었다고 말했습니다." };
}
function citizenTutorialApproach(game) {
  citizenTutorialAsked(game);
  game.world.facilities.power = { id: "power", name: "전력 관리소", x: 3250, y: 4500, active: false };
  tutorialPing(game, "mafia", { x: 1600, y: 3500 });
}
function citizenTutorialFlee(game, point) {
  game.nearbyPings = [];
  tutorialMoveMe(game, point);
}
function tutorialOpenVote(game, nominee, ballots = {}) {
  const living = game.players.filter((player) => player.alive).map((player) => player.id);
  Object.assign(game.voteState, { status: "active", attemptsUsed: 1, seconds: 120, eligibleVoterIds: living, ballots: new Map(Object.entries(ballots)) });
  game.voteState.draft = { ...(game.voteState.draft || {}), nominees: [nominee] };
}
function tutorialWrongVictim(game, id) {
  tutorialPerson(game, id).alive = false;
  Object.assign(game.voteState, { status: "idle", attemptsUsed: 1, draft: null, lastResult: `${id}님이 과반 지목으로 관전 상태가 되었습니다.` });
}

// 마피아 편: 민준은 혼자, 윤서와 재민은 함께 있다.
function mafiaTutorialScene(game) {
  game.assassinationTargets = game.players.slice(1).map((player) => ({ id: player.id, nickname: player.nickname, avatarUrl: null }));
  tutorialLocate(game, "민준", TUTORIAL_PLACE.삼성동, true);
  tutorialLocate(game, "윤서", TUTORIAL_PLACE.대치동, true);
  tutorialLocate(game, "재민", { x: TUTORIAL_PLACE.대치동.x + 6, y: TUTORIAL_PLACE.대치동.y + 5 }, true);
}
function mafiaTutorialArrived(game) {
  mafiaTutorialScene(game);
  tutorialMoveMe(game, { x: TUTORIAL_PLACE.삼성동.x + 2, y: TUTORIAL_PLACE.삼성동.y });
  game.teleportClientReadyAt = Date.now() + 360_000;
}
function mafiaTutorialKilled(game, witness = false) {
  mafiaTutorialArrived(game);
  tutorialKill(game, "민준");
  game.myBloodRisk = 1;
  if (witness) game.mafiaBystanders = [{ id: "tutorial-witness", kind: "crime", x: 3764, y: 1756, distance: 13, location: tutorialPlaceLabel(TUTORIAL_PLACE.삼성동) }];
  game.world.restrooms = [{ id: "tutorial-restroom", x: 4350, y: 2350, distance: 850 }];
}
function mafiaTutorialAsked(game) {
  mafiaTutorialKilled(game);
  tutorialMoveMe(game, game.world.restrooms[0]);
  game.myBloodRisk = 0;
  game.ownedPersonas[0].pendingLengths = [5];
  tutorialSay(game, "윤서", "민준님이 당했을 때 다들 어디 있었어요?");
}
function mafiaTutorialBetrayed(game, id, other) {
  mafiaTutorialScene(game);
  tutorialKill(game, id);
  tutorialPost(game, other, "이 좌표에서 참가자 한 명이 암살당하는 장면을 목격했습니다.", TUTORIAL_PLACE.대치동);
}
// 알림 설정: 이진우가 역삼동 04-04에 나타나면 알려 달라고 해 둔다.
const TUTORIAL_ALERT_CELL = { x: 3, y: 3 };
function alertTutorialScene(game) {
  tutorialLocate(game, "하린", TUTORIAL_PLACE.대치동, false);
  tutorialLocate(game, "이진우", TUTORIAL_PLACE.도곡동, false);
}
function alertTutorialSaved(game) {
  alertTutorialScene(game);
  game.subscriptions = [{ id: "tutorial-rule", targetId: "이진우", cells: [TUTORIAL_ALERT_CELL] }];
}
function alertTutorialArrived(game) {
  alertTutorialSaved(game);
  tutorialLocate(game, "이진우", TUTORIAL_PLACE.역삼동, false);
  game.subscriptionAlerts = [{ id: "tutorial-alert", kind: "location", targetId: "이진우", at: tutorial.incidentAt, text: "이진우님이 관심 구역 4-4에 들어왔습니다.", ...TUTORIAL_PLACE.역삼동, cellX: TUTORIAL_ALERT_CELL.x, cellY: TUTORIAL_ALERT_CELL.y }];
}
function tutorialPlacesScene(game) {
  game.world.facilities = {
    power: { id: "power", name: "전력 관리소", x: 1500, y: 1400, active: false }, water: { id: "water", name: "상수도 관리소", x: 4300, y: 1300, active: false },
    garage: { id: "garage", name: "정비소", x: 900, y: 3000 }, restaurant: { id: "restaurant", name: "식당", x: 1500, y: 4700 }, church: { id: "church", name: "교회", x: 4400, y: 4600 },
  };
}

/* ---------- 문제 ----------
   say 상황, ask 질문, picks 고를 것. on 이 있으면 실제 게임 화면에서 누르고, 없으면 안내창의 단추로 고른다.
   scene 은 문제를 낼 때의 상태, after 는 고른 뒤 달라진 상태, app 은 그때 보일 창이다. {time} 은 사건 시각으로 바뀐다. */

const TUTORIAL_COURSES = {
  citizen: {
    title: "시민으로 해 보기", role: "citizen", names: ["수빈", "재민", "하린", "이진우"], own: TUTORIAL_PLACE.도곡동,
    steps: [
      {
        app: "home", scene: citizenTutorialScene,
        say: "당신은 시민입니다. 마피아를 투표로 찾아내면 이깁니다. 방금 수빈이 암살당했습니다.",
        ask: "무엇부터 열어 볼까요?",
        picks: [
          { on: "#openSNS", name: "SNS", ok: true, app: "social", result: "지나가던 행인이 사건을 보면 SNS에 글을 올립니다. 사건이 나면 SNS부터 보세요." },
          { on: "#openMap", name: "지도", app: "map", result: "지도에는 사람들의 위치만 나옵니다. 사건이 어디서 났는지 아직 몰라서 누가 수상한지 알 수 없습니다." },
          { on: "#openVote", name: "투표", app: "vote", after: (game) => tutorialWrongVictim(game, "재민"), result: "단서 없이 재민을 찍어 탈락시켰습니다. 재민은 시민이었습니다. 시민이 한 명 더 줄었습니다." },
        ],
      },
      {
        app: "social", scene: citizenTutorialScene,
        say: "행인이 글을 올렸습니다.",
        ask: "이 글에서 무엇을 알 수 있을까요?",
        picks: [
          { text: "사건이 난 시각과 장소", ok: true, result: "사건은 {time}, 역삼동 04-04에서 났습니다. 이제 그때 그곳에 있던 사람을 찾으면 됩니다." },
          { text: "마피아의 이름", result: "글에 이름은 없습니다. 행인은 누가 했는지 모릅니다. 행인 이름 아래의 작은 글씨를 보세요." },
        ],
      },
      {
        app: "players", scene: citizenTutorialScene,
        say: "참가자 창에는 사람들의 위치 기록이 있습니다. 기록은 저절로 남습니다.",
        ask: "{time}에 역삼동 04-04에 있던 사람은 누구일까요?",
        picks: [
          { on: "row:재민", name: "재민", result: "재민은 그때 삼성동에 있었습니다. 사건은 역삼동에서 났습니다." },
          { on: "row:하린", name: "하린", result: "하린은 그때 대치동에 있었습니다. 사건은 역삼동에서 났습니다." },
          { on: "row:이진우", name: "이진우", ok: true, after: () => { state.selectedPlayerId = "이진우"; }, result: "이진우가 그 시각에 사건 장소에 있었습니다. 이름을 누르면 지난 기록도 볼 수 있습니다." },
        ],
      },
      {
        app: "chat", scene: citizenTutorialScene,
        say: "이진우가 수상합니다. 하지만 우연히 지나가던 길이었을 수도 있습니다.",
        ask: "채팅에 뭐라고 쓸까요?",
        picks: [
          { text: "“이진우가 마피아다!”", after: (game) => { tutorialSay(game, "me", "이진우가 마피아다!"); tutorialSay(game, "이진우", "증거 있어요?"); tutorialSay(game, "하린", "이유를 말해 줘야 믿죠."); }, result: "이유 없이 몰아붙이면 아무도 믿어 주지 않습니다. 먼저 물어보세요." },
          { text: "“이진우님, 그때 어디 있었어요?”", ok: true, after: citizenTutorialAsk, result: "이진우는 대치동에 있었다고 답했습니다." },
        ],
      },
      {
        app: "chat", scene: citizenTutorialAsked,
        say: "기록에는 역삼동인데, 이진우는 대치동에 있었다고 합니다.",
        ask: "왜 서로 다를까요?",
        picks: [
          { text: "이진우가 거짓말을 했다", ok: true, after: (game) => tutorialSay(game, "하린", "저 대치동인데 이진우님 못 봤어요."), result: "위치 기록은 아무도 고칠 수 없습니다. 말과 기록이 다르면 의심하세요." },
          { text: "위치 기록이 틀렸다", result: "위치 기록은 저절로 남고, 아무도 고칠 수 없습니다. 말보다 기록을 믿으세요." },
        ],
      },
      {
        app: "map", scene: citizenTutorialApproach,
        say: "마피아가 접근하고 있습니다! 지도에 빨간 핀이 나타났습니다. 마피아가 500m 안에 들어왔다는 뜻입니다.",
        ask: "버스를 타고 어디로 갈까요?",
        picks: [
          { on: '.map-player-pin[data-player-id="하린"]', name: "하린이 있는 곳", ok: true, after: (game) => { citizenTutorialFlee(game, { x: 2500, y: 2950 }); tutorialPing(game, "player", TUTORIAL_PLACE.대치동); }, result: "하린 곁으로 피했습니다. 보는 사람이 있으면 마피아가 나서기 어렵습니다. 실제 게임에서는 핀을 누른 뒤 [이동]을 누르면 출발합니다." },
          { on: ".map-nearby-pin.is-mafia", name: "빨간 핀", after: (game) => { game.nearbyPings = []; tutorialMoveMe(game, { x: 1450, y: 3600 }); tutorialPing(game, "mafia", { x: 1600, y: 3500 }); }, result: "마피아 앞으로 갔습니다. 바로 앞까지 다가가면 암살당합니다. 빨간 핀이 보이면 멀어지세요." },
          { on: '.map-facility-marker[data-facility-id="power"]', name: "전력 관리소", after: (game) => citizenTutorialFlee(game, game.world.facilities.power), result: "멀리 피했지만 주변에 아무도 없습니다. 마피아는 혼자 있는 사람을 노립니다." },
        ],
      },
      {
        app: "vote", scene: (game) => citizenTutorialDraft(game),
        say: "무사히 피했습니다. 이제 투표를 제안합니다. 이유를 적으면 다른 사람도 믿기 쉽습니다.",
        ask: "누구를 지목할까요?",
        picks: [
          { on: '[data-vote-nominee="재민"]', name: "재민", after: (game) => tutorialWrongVictim(game, "재민"), result: "재민이 탈락했습니다. 하지만 재민은 시민이었습니다. 시민이 줄수록 마피아가 이기기 쉽습니다." },
          { on: '[data-vote-nominee="하린"]', name: "하린", after: (game) => tutorialWrongVictim(game, "하린"), result: "하린이 탈락했습니다. 하지만 하린은 시민이었습니다. 시민이 줄수록 마피아가 이기기 쉽습니다." },
          { on: '[data-vote-nominee="이진우"]', name: "이진우", ok: true, after: (game) => tutorialOpenVote(game, "이진우"), result: "재민도 찬성해 투표가 열렸습니다. 이 게임에서는 5명 중 2명이 찬성하면 투표가 열립니다." },
        ],
      },
      {
        app: "vote", scene: (game) => { citizenTutorialDraft(game, "이진우"); tutorialOpenVote(game, "이진우"); },
        say: "투표 시간은 2분입니다. 살아 있는 사람의 절반이 넘는 표가 모이면 바로 끝납니다.",
        ask: "어디에 투표할까요?",
        picks: [
          { on: '[data-vote-ballot="이진우"]', name: "이진우", ok: true, app: "home", after: (game) => { tutorialPerson(game, "이진우").alive = false; game.ended = true; }, result: "4명 중 3명이 이진우를 골랐습니다. 이진우는 마피아였습니다. 시민이 이겼습니다!" },
          { on: '.vote-skip-button', name: "투표 건너뛰기", after: (game) => Object.assign(game.voteState, { status: "idle", draft: null, lastResult: "생존자 과반이 건너뛰기를 선택했습니다. 재투표할 수 있습니다." }), result: "과반이 건너뛰어 이진우가 살아남았습니다. 투표 기회는 마피아 1명당 2번뿐이니 아껴 쓰세요." },
        ],
      },
    ],
    done: { title: "시민 팀 승리!", points: ["SNS에서 사건의 시각과 장소를 봅니다.", "참가자 기록에서 그때 그곳에 있던 사람을 찾습니다.", "말과 기록이 다르면 이유를 적어 투표합니다.", "빨간 핀이 보이면 사람이 있는 곳으로 피합니다."], note: "마피아를 못 찾아도, 시간이 끝날 때까지 버티면 시민이 이깁니다." },
  },
  mafia: {
    title: "마피아로 해 보기", role: "mafia", names: ["민준", "윤서", "재민"], own: TUTORIAL_PLACE.도곡동,
    steps: [
      {
        app: "players", scene: mafiaTutorialScene,
        say: "당신은 마피아입니다. 시민 수가 마피아 수와 같아지면 이깁니다. 지금은 시민 3명, 마피아 1명입니다.",
        ask: "누구 곁으로 순간이동할까요? 각자 있는 곳을 보고 고르세요.",
        picks: [
          { on: "teleport:민준", name: "민준", ok: true, after: mafiaTutorialArrived, result: "민준은 삼성동에 혼자 있었습니다. 순간이동은 6분마다 한 번 쓸 수 있습니다." },
          { on: "teleport:윤서", name: "윤서", app: "social", after: (game) => mafiaTutorialBetrayed(game, "윤서", "재민"), result: "윤서를 암살했는데 재민이 바로 옆에 있었습니다. 가까이 있던 사람이 보면 목격 글이 저절로 올라갑니다." },
          { on: "teleport:재민", name: "재민", app: "social", after: (game) => mafiaTutorialBetrayed(game, "재민", "윤서"), result: "재민을 암살했는데 윤서가 바로 옆에 있었습니다. 가까이 있던 사람이 보면 목격 글이 저절로 올라갑니다." },
        ],
      },
      {
        app: "players", scene: mafiaTutorialArrived,
        say: "민준이 바로 앞에 있습니다. 민준의 지도에는 내가 빨간 핀으로 보이니 서둘러야 합니다.",
        ask: "[암살하기]를 누르면 어떻게 될까요?",
        picks: [
          { on: '[data-assassinate-target="민준"]', name: "암살하기", ok: true, after: (game) => mafiaTutorialKilled(game, true), result: "20m 안에 있어서 암살했습니다. 그런데 옷에 피가 묻었고, 지나가던 행인이 그 장면을 봤습니다." },
        ],
      },
      {
        app: "players", scene: (game) => mafiaTutorialKilled(game, true),
        say: "행인은 몇 초 뒤 SNS에 글을 올립니다. 옷에는 피가 묻어 있습니다.",
        ask: "무엇부터 할까요?",
        picks: [
          { text: "목격한 행인부터 막는다", ok: true, app: "social", after: (game) => { game.mafiaBystanders = []; }, result: "글이 올라오기 전에 막았습니다. 실제 게임에서는 참가자 창 맨 위의 ‘목격 행인’에서 [암살하기]를 누릅니다." },
          { text: "피부터 씻는다", app: "social", after: (game) => { game.myBloodRisk = 0; tutorialPost(game, "행인 0001", TUTORIAL_KILL_TEXT, TUTORIAL_PLACE.삼성동); }, result: "씻는 동안 글이 올라왔습니다. 이제 모두가 사건 장소를 압니다." },
          { text: "멀리 달아난다", app: "social", after: (game) => { tutorialPost(game, "행인 0001", TUTORIAL_KILL_TEXT, TUTORIAL_PLACE.삼성동); tutorialPost(game, "행인 0002", "대중교통 BUS-01에서 옷에 혈흔이 묻은 사람을 봤습니다.", TUTORIAL_PLACE.역삼동, "blood"); }, result: "사건 글이 올라왔고, 버스에서는 다른 행인이 옷에 묻은 피를 봤습니다." },
        ],
      },
      {
        app: "map", scene: (game) => mafiaTutorialKilled(game),
        say: "행인은 막았지만 옷에 아직 피가 묻어 있습니다. 지도의 집 모양은 화장실입니다.",
        ask: "이제 어디로 갈까요?",
        picks: [
          { on: ".map-restroom-marker", name: "화장실", ok: true, after: (game) => { tutorialMoveMe(game, game.world.restrooms[0]); game.myBloodRisk = 0; }, result: "피를 말끔히 씻었습니다. 피가 많이 묻을수록 오래 걸립니다. 시민이 상수도를 막으면 씻을 수 없습니다." },
          { on: '.map-player-pin[data-player-id="윤서"]', name: "윤서와 재민이 있는 곳", app: "social", after: (game) => { tutorialMoveMe(game, TUTORIAL_PLACE.대치동); tutorialPost(game, "행인 0002", `${tutorialPlaceLabel(TUTORIAL_PLACE.대치동)}에서 옷에 혈흔이 묻은 사람을 봤습니다.`, TUTORIAL_PLACE.대치동, "blood"); }, result: "지나가던 행인이 피를 보고 글을 올렸습니다. 대치동에 마피아가 있다는 것이 알려졌습니다." },
        ],
      },
      {
        app: "chat", scene: mafiaTutorialAsked,
        say: "암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있습니다. 이번에는 [5글자]입니다. 사건 때 내 위치 기록은 [도곡동]입니다.",
        ask: "뭐라고 답할까요?",
        picks: [
          { text: "“집에 있었어요”", result: "띄어쓰기까지 7글자라서 보낼 수 없습니다. 대답을 못 하고 있으면 의심받습니다." },
          { text: "“대치동이요”", after: (game) => { game.ownedPersonas[0].pendingLengths = []; tutorialSay(game, "me", "대치동이요"); tutorialSay(game, "재민", "기록에는 도곡동인데요?"); }, result: "글자 수는 맞지만 기록과 다릅니다. 재민이 거짓말을 알아챘습니다." },
          { text: "“도곡동이요”", ok: true, after: (game) => { game.ownedPersonas[0].pendingLengths = []; tutorialSay(game, "me", "도곡동이요"); tutorialSay(game, "윤서", "기록이랑 맞네요."); }, result: "글자 수도 맞고 기록과도 맞습니다. 아무도 의심하지 않습니다." },
        ],
      },
      {
        app: "vote", scene: (game) => { mafiaTutorialAsked(game); game.voteState.draft = { proposerId: "윤서", nominees: [], evidenceText: "재민님 말이 자꾸 바뀌어요." }; tutorialOpenVote(game, "재민", { 윤서: ["재민"] }); },
        say: "윤서가 재민을 의심해 투표가 열렸습니다. 지금은 시민 2명, 마피아 1명입니다.",
        ask: "어디에 투표할까요?",
        picks: [
          { on: '[data-vote-ballot="재민"]', name: "재민", ok: true, app: "home", after: (game) => { tutorialPerson(game, "재민").alive = false; game.ended = true; }, result: "재민이 탈락해 시민 1명, 마피아 1명이 됐습니다. 수가 같아졌으니 마피아가 이겼습니다!" },
          { on: ".vote-skip-button", name: "투표 건너뛰기", after: (game) => Object.assign(game.voteState, { status: "idle", draft: null, lastResult: "과반 지목이 없어 투표가 무효 처리되었습니다. 재투표할 수 있습니다." }), result: "재민이 살아남아 시민은 그대로 2명입니다. 시민끼리 서로 의심할 때가 마피아에게는 기회입니다." },
        ],
      },
    ],
    done: { title: "마피아 팀 승리!", points: ["혼자 있는 시민을 고릅니다.", "목격한 행인을 막고, 피를 씻습니다.", "위치 기록과 맞는 말을 합니다.", "시민끼리 서로 의심하게 둡니다."], note: "투표로 마피아를 맞히거나 시간이 끝나면 시민이 이깁니다." },
  },
  places: {
    title: "시설 둘러보기", role: "citizen", names: [], own: { x: 2900, y: 3000 },
    places: {
      power: {
        name: "전력 관리소", say: "[전력 관리소]입니다. 마피아가 여기서 작업하면 정전이 됩니다.", ask: "정전이 되면 무엇이 달라질까요?",
        picks: [
          { text: "시민의 지도가 어두워진다", ok: true, after: (game) => { game.world.facilities.power.active = true; }, result: "정전 동안 시민은 멀리 있는 사람을 볼 수 없습니다. 시민이 여기서 작업하면 다시 켜집니다." },
          { text: "버스가 멈춘다", result: "버스는 그대로 다닙니다. 정전은 시민의 눈을 가립니다." },
        ],
      },
      water: {
        name: "상수도 관리소", say: "[상수도 관리소]입니다. 시민이 여기서 작업하면 물이 끊깁니다.", ask: "누가 곤란해질까요?",
        picks: [
          { text: "마피아", ok: true, result: "한동안 마피아가 옷에 묻은 피를 씻지 못합니다. 피가 묻은 채 다니면 행인 눈에 띕니다." },
          { text: "시민", result: "시민은 물을 쓸 일이 없습니다. 피를 씻어야 하는 쪽은 누구일까요?" },
        ],
      },
      garage: {
        name: "정비소", say: "[정비소]입니다. 시민은 여기서 타이어를 갈 수 있습니다.", ask: "무엇이 좋아질까요?",
        picks: [
          { text: "내 버스가 빨라진다", ok: true, result: "타이어를 갈 때마다 버스가 조금씩 빨라집니다." },
          { text: "지도가 넓어진다", result: "지도는 그대로입니다. 타이어는 버스에 다는 것입니다." },
        ],
      },
      restaurant: {
        name: "식당", say: "[식당]입니다. 시민은 여기서 순두부를 먹을 수 있습니다.", ask: "언제 도움이 될까요?",
        picks: [
          { text: "내가 암살당했을 때", ok: true, result: "나를 암살한 마피아에게 피가 더 많이 묻습니다. 많이 먹어 둘수록 다른 시민이 마피아를 찾기 쉬워집니다." },
          { text: "투표할 때", result: "투표에는 영향이 없습니다. 순두부는 마피아의 옷에 흔적을 남깁니다." },
        ],
      },
      church: {
        name: "교회", say: "[교회]입니다. 시민이 여기서 기도하면 내 위치 기록이 더 자주 남습니다.", ask: "왜 좋을까요?",
        picks: [
          { text: "내가 범인이 아니라고 보여 주기 쉽다", ok: true, result: "기록이 촘촘하면 사건 때 다른 곳에 있었다는 것을 보여 줄 수 있습니다. 오래 기도할수록 더 자주 기록됩니다." },
          { text: "마피아가 나를 못 본다", result: "마피아는 언제나 모두의 위치를 봅니다. 기도는 의심받을 때 도움이 됩니다." },
        ],
      },
    },
  },
  alerts: {
    title: "알림 설정 써 보기", role: "citizen", names: ["하린", "이진우"], own: { x: 2900, y: 3000 },
    steps: [
      {
        app: "subscriptions", scene: alertTutorialScene,
        say: "[알림 설정]에서는 사람 한 명과 지도 칸을 골라 둡니다. 그 사람이 그 칸에 나타나면 알려 줍니다. 역삼동에서 사건이 났고, 이진우가 의심됩니다.",
        ask: "무엇을 골라 둘까요?",
        picks: [
          { text: "이진우와 역삼동 칸", ok: true, after: alertTutorialSaved, result: "‘내 구독’에 저장됐습니다. 이제 지도를 계속 보고 있지 않아도 됩니다." },
          { text: "나와 내가 있는 칸", after: (game) => { game.subscriptions = [{ id: "tutorial-rule", targetId: state.userId, cells: [{ x: 5, y: 6 }] }]; }, result: "내가 어디 있는지는 이미 압니다. 지켜보고 싶은 사람을 고르세요." },
        ],
      },
      {
        app: "subscriptions", scene: alertTutorialArrived,
        say: "잠시 뒤 이진우가 역삼동에 나타나 알림이 왔습니다.",
        ask: "알림을 누르면 어떻게 될까요?",
        picks: [
          { on: "[data-subscription-alert]", name: "알림", ok: true, app: "map", result: "지도가 열리고 그 자리에 핀이 보입니다. 이제 채팅에서 왜 그곳에 갔는지 물어보면 됩니다." },
        ],
      },
    ],
    done: { title: "알림 설정 끝!", points: ["지켜볼 사람과 지도 칸을 고릅니다.", "알림이 오면 눌러서 자리를 확인합니다."], note: "몰라도 게임을 하는 데 문제가 없습니다. 지도를 계속 보기 힘들 때 쓰면 편합니다." },
  },
};

/* ---------- 진행 ---------- */

function openTutorialPicker() {
  if (state.tutorialMode) stopTutorialRun();
  closeGameActionPicker();
  renderTutorialPicker();
  showScreen("tutorialPicker");
  $("tutorialPickerClose").focus();
}
function closeTutorialPicker() {
  showScreen("homeScreen");
  $("tutorialButton").focus();
}
function tutorialDoneCourses() {
  try { return new Set(JSON.parse(storeRead("blockout_tutorial_done", "[]"))); } catch { return new Set(); }
}
function markTutorialDone(course) {
  storeWrite("blockout_tutorial_done", JSON.stringify([...tutorialDoneCourses().add(course)]));
}
function renderTutorialPicker() {
  const done = tutorialDoneCourses();
  for (const button of $("tutorialPicker").querySelectorAll("[data-tutorial-course]")) {
    const course = button.dataset.tutorialCourse;
    button.querySelector(".tutorial-course-mark").textContent = done.has(course) ? "✓ 해 봤어요" : course === "citizen" ? "처음이면 여기부터" : "";
  }
}
function startTutorial(course) {
  if (!TUTORIAL_COURSES[course]) return;
  if (!state.tutorialMode) tutorial.previous = { room: state.room, game: state.game, selectedPlayerId: state.selectedPlayerId, mapCamera: state.mapCamera, socialMapPins: state.socialMapPins, hiddenPlayerLocationIds: state.hiddenPlayerLocationIds, quickActionsOpen: state.quickActionsOpen };
  Object.assign(tutorial, { course, index: 0, pick: -1, place: "", tried: new Set(), visited: new Set(), incidentAt: Math.floor(Date.now() / 60_000) * 60_000 - 60_000 });
  state.tutorialMode = true;
  state.room = { id: "PRACTICE", name: "튜토리얼", hostId: state.userId, online: true, gameActive: true };
  state.gameActionNavigation = null;
  state.selectedMapTransitDestination = null;
  state.transitDestinationPickMode = false;
  state.mapCamera = { scale: 1, x: 0, y: 0 };
  state.socialMapPins = new Set();
  state.hiddenPlayerLocationIds = new Set();
  document.body.classList.add("tutorial-active");
  $("tutorialGuide").classList.remove("hidden");
  renderTutorial();
  showScreen("gameScreen");
  layoutTutorial();
}
function stopTutorialRun() {
  state.tutorialMode = false;
  document.body.classList.remove("tutorial-active");
  $("tutorialGuide").classList.add("hidden");
  clearTutorialTargets();
  minimizePhoneAppWindows();
  Object.assign(state, tutorial.previous);
  tutorial.previous = null;
  const held = tutorial.heldSnapshot;
  tutorial.heldSnapshot = null;
  if (held) applyOnlineSnapshot(held);
}
function leaveTutorial() {
  stopTutorialRun();
  if (state.screen === "gameScreen") showScreen("homeScreen");
}
// 온라인 방에 들어간 채 연습할 때: 방 소식은 연습이 끝난 뒤 반영하고, 게임이 시작되면 연습을 끝내고 들어간다.
function holdTutorialSnapshot(snapshot) {
  if (snapshot.game && !snapshot.game.ended) {
    tutorial.heldSnapshot = null;
    leaveTutorial();
    return false;
  }
  tutorial.heldSnapshot = snapshot;
  return true;
}

function currentTutorialStep() {
  const course = TUTORIAL_COURSES[tutorial.course];
  if (!course.places) return course.steps[tutorial.index] || null;
  if (tutorial.place) return { app: "map", scene: tutorialPlacesScene, ...course.places[tutorial.place] };
  const total = Object.keys(course.places).length, seen = tutorial.visited.size;
  return {
    app: "map", scene: tutorialPlacesScene, tour: true,
    say: seen === total ? "시설 다섯 곳을 모두 봤습니다." : seen ? `시설 ${total}곳 중 ${seen}곳을 봤습니다.` : "지도에는 시설이 다섯 곳 있습니다. 시설마다 할 수 있는 일이 다릅니다.",
    ask: seen === total ? "다시 보고 싶은 곳이 있나요?" : seen ? "또 어디가 궁금한가요?" : "어디가 궁금한가요?",
    picks: Object.entries(course.places).map(([id, place]) => ({ on: `.map-facility-marker[data-facility-id="${id}"]`, name: place.name, place: id })),
  };
}
function chooseTutorial(index) {
  const pick = currentTutorialStep()?.picks[index];
  if (!pick || tutorial.pick >= 0) return;
  if (pick.place) {
    tutorial.place = pick.place;
    tutorial.tried = new Set();
  } else {
    tutorial.pick = index;
    tutorial.tried.add(index);
    if (pick.ok && tutorial.place) tutorial.visited.add(tutorial.place);
  }
  renderTutorial();
}
function moveTutorial(action) {
  const course = TUTORIAL_COURSES[tutorial.course];
  if (action === "retry") tutorial.pick = -1;
  else if (action === "next" || action === "back") {
    if (course.places) tutorial.place = "";
    else tutorial.index = Math.max(0, Math.min(course.steps.length, tutorial.index + (action === "next" ? 1 : -1)));
    tutorial.pick = -1;
    tutorial.tried = new Set();
    if (action === "next" && (course.places ? tutorial.visited.size === Object.keys(course.places).length : tutorial.index === course.steps.length)) markTutorialDone(tutorial.course);
  } else if (action === "list") { openTutorialPicker(); return; }
  else if (action === "play") { leaveTutorial(); $("onlineMatchButton").click(); return; }
  else if (TUTORIAL_COURSES[action]) { startTutorial(action); return; }
  renderTutorial();
}

/* ---------- 그리기 ---------- */

function tutorialText(text) {
  const time = new Date(tutorial.incidentAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  return esc(text.replaceAll("{time}", time)).replace(/\[([^\]]+)\]/g, "<b>$1</b>");
}
function renderTutorial() {
  const course = TUTORIAL_COURSES[tutorial.course];
  const finished = Boolean(course.steps && tutorial.index >= course.steps.length);
  const step = finished ? course.steps[course.steps.length - 1] : currentTutorialStep();
  const pick = finished ? step.picks.find((item) => item.ok) : step.picks[tutorial.pick];
  state.selectedPlayerId = null;
  state.game = createTutorialGame(course.role, course.names, course.own);
  step.scene(state.game);
  pick?.after?.(state.game);
  minimizePhoneAppWindows();
  const app = pick?.app || step.app;
  if (app !== "home" && !state.game.ended) setPhoneView(app);
  renderGame();
  renderTutorialGuide(course, step, finished ? null : pick, finished);
  layoutTutorial();
}
function renderTutorialGuide(course, step, pick, finished) {
  const total = course.places ? Object.keys(course.places).length : course.steps.length;
  const filled = course.places ? tutorial.visited.size : tutorial.index + (pick?.ok ? 1 : 0);
  $("tutorialGuide").classList.toggle("finished", finished);
  $("tutorialGuideTitle").textContent = course.title;
  $("tutorialProgress").innerHTML = Array.from({ length: total }, (_, index) => `<i class="${index < filled ? "on" : ""}"></i>`).join("");
  $("tutorialProgress").setAttribute("aria-label", `${total}개 중 ${Math.min(filled, total)}개 마침`);
  const actions = [];
  const action = (id, label, primary = false) => actions.push(`<button type="button" class="${primary ? "primary-button" : "secondary-button"}" data-tutorial-move="${id}">${label}</button>`);
  let body;
  if (finished) {
    body = `<h2 class="tutorial-ask">${esc(course.done.title)}</h2><p class="tutorial-say">이것만 기억하세요.</p><ol class="tutorial-points">${course.done.points.map((point) => `<li>${esc(point)}</li>`).join("")}</ol><p class="tutorial-say">${esc(course.done.note)}</p>`;
    action("list", "목록으로", tutorial.course === "alerts");
    if (tutorial.course === "citizen") action("mafia", "마피아로 해 보기", true);
    else if (tutorial.course === "mafia") action("play", "온라인 대전 하러 가기", true);
  } else if (pick) {
    const single = step.picks.length === 1;
    body = `<p class="tutorial-picked">내 선택: ${esc(pick.text || pick.name)}</p><div class="tutorial-result ${pick.ok ? "ok" : "no"}"><b>${single ? "이렇게 됐습니다" : pick.ok ? "잘 골랐습니다" : "아쉽습니다"}</b><p>${tutorialText(pick.result)}</p></div>`;
    if (!pick.ok) action("retry", "다시 고르기", true);
    else {
      if (tutorial.tried.size < step.picks.length) action("retry", "다른 것도 골라 보기");
      action("next", course.places ? "지도로" : tutorial.index === course.steps.length - 1 ? "마치기" : "다음", true);
    }
  } else {
    const onScreen = step.picks.some((item) => item.on);
    const choices = step.picks.map((item, index) => `<button type="button" class="tutorial-choice" data-tutorial-pick="${index}">${esc(item.text)}${tutorial.tried.has(index) ? "<small>골라 봄</small>" : ""}</button>`).join("");
    body = `<p class="tutorial-say">${tutorialText(step.say)}</p><h2 class="tutorial-ask">${tutorialText(step.ask)}</h2>${onScreen
      ? `<p class="tutorial-tap" id="tutorialTap">${step.picks.length === 1 ? "초록 테두리를 눌러 보세요." : "초록 테두리 중 하나를 눌러 보세요."}</p>`
      : `<div class="tutorial-choices">${choices}</div>`}`;
    if (step.tour) action("list", tutorial.visited.size === total ? "마치기" : tutorial.visited.size ? "그만 보기" : "목록으로", tutorial.visited.size === total);
    else if (tutorial.place || tutorial.index > 0) action("back", course.places ? "지도로" : "이전");
  }
  $("tutorialGuideBody").innerHTML = body;
  $("tutorialGuideActions").innerHTML = actions.join("");
  $("tutorialGuideBody").scrollTop = 0;
  $("tutorialGuide").focus({ preventScroll: true });
}

// 안내창이 차지한 높이만큼 게임 창을 비켜 준다(좁은 화면에서는 안내창이 아래에 붙는다).
function layoutTutorial() {
  if (!state.tutorialMode) return;
  document.documentElement.style.setProperty("--tutorial-guide-height", `${Math.ceil($("tutorialGuide").getBoundingClientRect().height)}px`);
  document.querySelectorAll("#gameScreen .phone-app:not(.hidden)").forEach(updatePhoneAppWindowScale);
  $("gameChatFeed").scrollTop = $("gameChatFeed").scrollHeight;
  markTutorialTargets();
}
function tutorialPickElement(pick) {
  const [, kind, name] = /^(row|teleport):(.+)$/.exec(pick.on || "") || [];
  if (!kind) return pick.on ? document.querySelector(pick.on) : null;
  const row = document.querySelector(`#gamePlayersAppList [data-open-player-detail="${name}"]`)?.closest(".game-player-app-row") || null;
  return kind === "row" ? row : row?.querySelector("[data-teleport-x]") || null;
}
function clearTutorialTargets() {
  document.querySelectorAll(".tutorial-spot").forEach((element) => element.classList.remove("tutorial-spot"));
  document.querySelectorAll(".tutorial-target").forEach((element) => {
    element.classList.remove("tutorial-target");
    if (element.dataset.tutorialTab) { element.removeAttribute("tabindex"); element.removeAttribute("role"); delete element.dataset.tutorialTab; }
  });
}
function markTutorialTargets() {
  clearTutorialTargets();
  if (!state.tutorialMode) return;
  if (tutorial.place) document.querySelector(`.map-facility-marker[data-facility-id="${tutorial.place}"]`)?.classList.add("tutorial-spot");
  if (tutorial.pick >= 0) return;
  const elements = (currentTutorialStep()?.picks || []).map(tutorialPickElement).filter(Boolean);
  for (const element of elements) {
    element.classList.add("tutorial-target");
    if (!element.matches("button, label")) { element.dataset.tutorialTab = "true"; element.setAttribute("tabindex", "0"); element.setAttribute("role", "button"); }
  }
  if (elements.length && !elements[0].closest("svg")) elements[0].scrollIntoView({ block: "nearest" });
}

/* ---------- 입력 ---------- */

function tutorialPickAt(event) {
  const picks = tutorial.pick >= 0 ? [] : currentTutorialStep()?.picks || [];
  const elements = picks.map(tutorialPickElement);
  const direct = elements.findIndex((element) => element?.contains(event.target));
  if (direct >= 0 || !event.target.closest("#gangnamMap") || !event.detail) return direct;
  // 지도의 핀은 작으므로 손가락이 조금 빗나가도 가장 가까운 핀으로 받아 준다.
  let best = -1, bestDistance = 34;
  elements.forEach((element, index) => {
    const box = element?.querySelector(".map-destination-hit")?.getBoundingClientRect();
    if (!box) return;
    const distance = Math.hypot(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2);
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  });
  return best;
}
function captureTutorialPointer(event) {
  if (!state.tutorialMode || event.target?.closest?.("#tutorialGuide")) return;
  // 연습 중에는 실제 게임 동작이 일어나지 않게 막고, 고른 것만 처리한다. 스크롤은 그대로 된다.
  event.stopImmediatePropagation();
  if (event.type === "mousedown" && event.target.closest("input, textarea, select")) event.preventDefault();
  if (event.type !== "click") return;
  event.preventDefault();
  if (event.target.closest("#exitGameButton")) { openTutorialPicker(); return; }
  const index = tutorialPickAt(event);
  if (index >= 0) {
    unlockGameAudio();
    playSfx("click");
    chooseTutorial(index);
    return;
  }
  const guide = $("tutorialGuide");
  guide.classList.remove("nudge");
  void guide.offsetWidth;
  guide.classList.add("nudge");
}
function captureTutorialKeydown(event) {
  if (event.key === "Escape" && state.screen === "tutorialPicker") { event.preventDefault(); closeTutorialPicker(); return; }
  if (!state.tutorialMode) return;
  if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); openTutorialPicker(); return; }
  if ((event.key === "Enter" || event.key === " ") && event.target?.dataset?.tutorialTab) { event.preventDefault(); chooseTutorial(tutorialPickAt(event)); }
}
function setupTutorial() {
  for (const type of ["pointerdown", "pointerup", "mousedown", "click", "dblclick", "wheel"]) window.addEventListener(type, captureTutorialPointer, { capture: true, passive: type === "wheel" });
  window.addEventListener("keydown", captureTutorialKeydown, true);
  window.addEventListener("resize", layoutTutorial);
  $("tutorialPickerClose").addEventListener("click", closeTutorialPicker);
  $("tutorialGuideClose").addEventListener("click", openTutorialPicker);
  $("tutorialPicker").addEventListener("click", (event) => {
    const button = event.target.closest("[data-tutorial-course]");
    if (button) startTutorial(button.dataset.tutorialCourse);
  });
  $("tutorialGuide").addEventListener("click", (event) => {
    const choice = event.target.closest("[data-tutorial-pick]"), move = event.target.closest("[data-tutorial-move]");
    if (choice) chooseTutorial(Number(choice.dataset.tutorialPick));
    else if (move) moveTutorial(move.dataset.tutorialMove);
  });
}
