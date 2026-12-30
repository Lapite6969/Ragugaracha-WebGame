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

function createTutorialGame(role, names, own, jobId = "civilian") {
  const now = Date.now();
  const person = (id, nickname, position) => ({
    id, nickname, avatarUrl: null, role: "citizen", jobId: "civilian", alive: true, spectating: false,
    blocks: new Set(), position, locationVisible: true, locationHistory: [], transit: null,
  });
  const players = [person(state.userId, userNickname(), { ...own }), ...names.map((name) => person(name, name, { ...own }))];
  players[0].role = role;
  players[0].jobId = jobId;
  return {
    phase: "live", ended: false, seconds: 1_080, players, mafiaCount: 1,
    world: {
      size: 6000, position: { ...own }, transit: null, vehicles: [], facilities: {}, restrooms: [], restroomMapPoints: [],
      dongGrid: TUTORIAL_DONG_GRID, legalDongs: TUTORIAL_DONGS, transitPausedClientUntil: 0, clientTransitArrivalAt: 0,
    },
    voteState: { status: "idle", attemptsUsed: 0, maxAttempts: 2, draft: null, approvals: new Set(), ballots: new Map(), eligibleVoterIds: [], seconds: 0, proposalSeconds: 0, lastResult: null },
    voteChat: [], messages: [], socialFeed: [], assassinationTargets: [], nearbyCoordinates: [], nearbyPings: [], mafiaBystanders: [], myBloodRisk: 0,
    ownedPersonas: [{ id: state.userId, nickname: userNickname(), pendingLengths: [] }], activePersonaId: state.userId,
    teleportClientReadyAt: 0, assassinationClientReadyAt: 0, socialDeleteClientReadyAt: 0, transitStopClientReadyAt: 0,
    jobClientReadyAt: 0, jobUsesLeft: { doctor: 1, ninja: 1, game_master: 1, architect: 2, martial_artist: 1, sniper: 1, astronaut: 1 }[jobId] ?? null, unmaskedMafiaIds: [], ticTacToe: null,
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
// 250m 안의 사람은 이름 없이 보인다. 빨간 핀만 마피아다.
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
  tutorialPing(game, "mafia", { x: 1680, y: 3930 });
}
function citizenTutorialFlee(game, point) {
  game.nearbyPings = [];
  tutorialMoveMe(game, point);
}
function tutorialOpenVote(game, nominee, ballots = {}) {
  const living = game.players.filter((player) => player.alive).map((player) => player.id);
  Object.assign(game.voteState, { status: "active", seconds: 120, eligibleVoterIds: living, ballots: new Map(Object.entries(ballots)) });
  game.voteState.draft = { ...(game.voteState.draft || {}), nominees: [nominee] };
}
function tutorialWrongVictim(game, id) {
  tutorialPerson(game, id).alive = false;
  Object.assign(game.voteState, { status: "idle", attemptsUsed: 1, draft: null, lastResult: `${id}님이 과반 표를 받아 탈락했습니다.` });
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
  game.myBloodRisk = 20;
  if (witness) game.mafiaBystanders = [{ id: "tutorial-witness", kind: "crime", x: 3764, y: 1756, distance: 13, location: tutorialPlaceLabel(TUTORIAL_PLACE.삼성동) }];
  game.world.restrooms = [{ id: "tutorial-restroom", x: 4350, y: 2350, distance: 850 }];
}
function mafiaTutorialAsked(game) {
  mafiaTutorialKilled(game);
  tutorialMoveMe(game, game.world.restrooms[0]);
  game.myBloodRisk = 0;
  game.ownedPersonas[0].pendingLengths = [LANG.t("도곡동이요").length];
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
// 직업 편: 시민 쪽은 시민 편과 같은 사건, 마피아 쪽은 마피아 편과 같은 상황에서 능력을 써 본다.
// 능력을 쓰면 실제 게임처럼 SNS에 쓴 장소가 올라온다. 이름은 나오지 않는다. 금방 다시 쓸 수 있는 능력은 올라오지 않는다.
function tutorialSkillPost(game, text, point = game.world.position, kind = "skill") {
  tutorialPost(game, "시스템", text, point, kind);
  Object.assign(game.socialFeed.at(-1), { id: "tutorial-skill", at: Date.now() });
}
function politicianTutorialScene(game, choices = [], done = false) {
  citizenTutorialDraft(game, "이진우");
  tutorialOpenVote(game, "이진우", { 하린: ["이진우"], 재민: [SKIP_BALLOT], 이진우: [SKIP_BALLOT], ...(choices.length ? { [state.userId]: { choices, done } } : {}) });
}
function racerTutorialScene(game) {
  citizenTutorialScene(game);
  game.world.facilities.power = { id: "power", name: "전력 관리소", x: 1750, y: 4600, active: false };
  tutorialPing(game, "mafia", { x: 1450, y: 3450 });
}
function busUnionTutorialPaused(game) {
  citizenTutorialScene(game);
  game.world.transitPausedClientUntil = Date.now() + 60_000;
  game.transitStopClientReadyAt = Date.now() + 420_000;
  tutorialSkillPost(game, "버스노조의 행동으로 대중교통 운행이 일시 중단되었습니다.", game.world.position, "transit");
}
function socialAdminTutorialMafia(game) {
  mafiaTutorialScene(game);
  tutorialKill(game, "민준");
  tutorialPost(game, "시스템", "전력관리자가 전력 시설을 즉시 복구했습니다.", { x: 3250, y: 4500 }, "facility");
  tutorialPost(game, "행인 0001", TUTORIAL_KILL_TEXT, TUTORIAL_PLACE.삼성동);
}
function socialAdminTutorialDelete(game, id) {
  state.skillPick = "";
  game.socialFeed = game.socialFeed.filter((post) => post.id !== id);
  game.socialDeleteClientReadyAt = Date.now() + 240_000;
}
function agitatorTutorialScene(game) {
  tutorialLocate(game, "하린", TUTORIAL_PLACE.대치동, false);
  tutorialLocate(game, "재민", { x: 4250, y: 1250 }, false);
  tutorialLocate(game, "이진우", { x: 4280, y: 1290 }, false);
}
function agitatorTutorialApplied(game) {
  agitatorTutorialScene(game);
  game.world.agitatorZones = [{ x: 5, y: 5, effect: "boost", clientActiveUntil: Date.now() + 300_000 }];
  game.agitatorClientReadyAt = Date.now() + 300_000;
  tutorialSkillPost(game, "선동가가 지역 행인의 시야를 바꿨습니다.");
}
// 지도에서 능력을 쓸 칸이나 위치를 고르고 있는 모습
function tutorialPickCells(...cells) { state.skillPick = ""; state.jobPick = { targetId: "", cells: cells.map(([x, y]) => ({ x, y })), point: null }; }
function tutorialPickPoint(targetId = "", facilityId = "") { state.skillPick = ""; state.jobPick = { targetId, facilityId, cells: [], point: null }; }
// 능력을 쓴 뒤: 쿨타임이 돌고 남은 횟수가 줄며, 이름 없이 SNS에 글이 남는다.
function tutorialUseJob(game, cooldownSeconds, notice = "", point = game.world.position) {
  state.jobPick = null;
  state.skillPick = "";
  game.jobClientReadyAt = Date.now() + cooldownSeconds * 1_000;
  if (game.jobUsesLeft) game.jobUsesLeft -= 1;
  if (notice) tutorialSkillPost(game, notice, point);
}
function tutorialBomb(game, x, y) { game.world.bombs = [{ id: "tutorial-bomb", x, y, clientExplodesAt: Date.now() + 18_000 }]; }
function tutorialSeal(game, ...cells) { game.world.groundSeal = { cells: cells.map(([x, y]) => ({ x, y })), clientUntil: Date.now() + 90_000 }; }
function herbalistTutorialScene(game) {
  agitatorTutorialScene(game);
  game.world.herbs = [{ id: "herb-near", x: 1600, y: 3350, distance: 530 }, { id: "herb-far", x: 2900, y: 4650, distance: 1_880 }];
}
function illusionTutorialScene(game) {
  citizenTutorialScene(game);
  game.world.facilities = {
    power: { id: "power", name: "전력 관리소", x: 4600, y: 900, active: false },
    water: { id: "water", name: "상수도 관리소", x: 1650, y: 4350, active: false },
  };
}
function illusionTutorialUsed(game, id) {
  tutorialUseJob(game, 360);
  const { x, y } = game.world.facilities[id];
  game.world.illusion = { x, y };
}
function usermonTutorialScene(game) {
  mafiaTutorialScene(game);
  game.collection = [
    { key: "민준", place: tutorialPlaceLabel(TUTORIAL_PLACE.도곡동), nickname: "민준" },
    { key: "윤서", place: tutorialPlaceLabel(TUTORIAL_PLACE.도곡동), nickname: "윤서" },
  ];
}
function usermonTutorialSummon(game, id) {
  state.skillMenuOpen = false;
  tutorialLocate(game, id, { x: 1480, y: 3880 }, true);
  game.collection = game.collection.filter((item) => item.key !== id);
  game.summonClientReadyAt = Date.now() + 240_000;
}
function stageTutorialScene(game) {
  agitatorTutorialScene(game);
  game.moveCounts = { flash: 0, kick: 0, stomp: 0 };
  game.world.moves = [{ id: "move-near", kind: "flash", name: "산셴부", x: 1600, y: 3350, distance: 530 }, { id: "move-far", kind: "stomp", name: "룽둥쾅", x: 2900, y: 4650, distance: 1_880 }];
}
function goldTutorialScene(game) {
  agitatorTutorialScene(game);
  game.world.golds = [{ id: "gold-near", x: 1600, y: 3350, distance: 530 }, { id: "gold-far", x: 2900, y: 4650, distance: 1_880 }];
}
// 코인을 쓸 시설을 지도에서 고르는 모습
function coinTutorialScene(game) {
  citizenTutorialScene(game);
  tutorialPlacesScene(game);
  game.coins = 1;
  tutorialPickPoint();
  state.jobPick.coin = true;
}
function coinTutorialUsed(game, changes) {
  state.jobPick = null;
  game.coins = 0;
  game.upgrades = { tires: 0, stepMs: 5_000, baseStepMs: 5_000, soup: 0, recordMs: 60_000, baseRecordMs: 60_000, ...changes };
}
function gameMasterTutorialBoard(game, board, myTurn = true) {
  game.ticTacToe = { id: "tutorial-ttt", side: "master", board, myTurn, clientTurnEndsAt: Date.now() + 35_000, result: null };
  game.jobUsesLeft = 0;
}
function architectTutorialScene(game, scene, facilityId = "") {
  scene(game);
  game.world.facilities = {
    power: { id: "power", name: "전력 관리소", x: 4850, y: 850, active: false },
    water: { id: "water", name: "상수도 관리소", x: 4650, y: 4350, active: false },
    garage: { id: "garage", name: "정비소", x: 650, y: 850 },
    restaurant: { id: "restaurant", name: "식당", x: 2900, y: 5300 },
    church: { id: "church", name: "교회", x: 3000, y: 650 },
  };
  tutorialPickPoint("", facilityId);
}
function architectTutorialMove(game, id, { x, y }) {
  const facility = Object.assign(game.world.facilities[id], { x, y });
  tutorialUseJob(game, 0, `건축가가 ${facility.name}${id === "restaurant" ? "을" : "를"} 옮겼습니다.`, { x, y });
}
function exilerTutorialScene(game) {
  tutorialPerson(game, "이진우").role = "mafia";
  tutorialLocate(game, "재민", TUTORIAL_PLACE.삼성동, false);
  tutorialLocate(game, "하린", TUTORIAL_PLACE.대치동, false);
  tutorialLocate(game, "이진우", { x: 2850, y: 3150 }, false);
  game.world.facilities.water = { id: "water", name: "상수도 관리소", x: 650, y: 5250, active: false };
}
function swapperTutorialScene(game) {
  citizenTutorialApproach(game);
  tutorialLocate(game, "하린", { x: 1750, y: 4100 }, false);
}
function martialTutorialScene(game) {
  citizenTutorialAsked(game);
  tutorialPing(game, "mafia", { x: 1400, y: 3600 });
}
function powerTutorialBlackout(game) {
  citizenTutorialScene(game);
  game.world.facilities.power = { id: "power", name: "전력 관리소", x: 3250, y: 4500, active: true };
}
function powerTutorialMafia(game) {
  mafiaTutorialScene(game);
  game.world.facilities.power = { id: "power", name: "전력 관리소", x: 3250, y: 4500, active: false };
}
function impersonatorTutorialScene(game) {
  citizenTutorialScene(game);
  game.impersonationTargets = ["재민", "하린", "이진우"].map((name) => ({ id: name, nickname: name }));
}
function impersonatorTutorialPossessed(game) {
  state.skillPick = "";
  impersonatorTutorialScene(game);
  game.impersonationTargets = game.impersonationTargets.filter((target) => target.id !== "하린");
  game.possessedBodyId = "하린";
  game.possessedBodyNickname = "하린";
}
// 사칭하고 쓴 글은 채팅에 그 사람 이름으로 보인다.
function impersonatorTutorialAsk(game, name) {
  tutorialSay(game, "me", "이진우님, 그때 역삼동에 있었죠?");
  game.messages[game.messages.length - 1].nickname = name;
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
        say: "마피아가 접근하고 있습니다! 지도의 [빨간 핀이 마피아]입니다. 250m 안에 들어오면 보입니다.",
        ask: "버스를 타고 어디로 갈까요?",
        picks: [
          { on: '.map-player-pin[data-player-id="하린"]', name: "하린이 있는 곳", ok: true, after: (game) => { citizenTutorialFlee(game, { x: 2500, y: 2950 }); tutorialPing(game, "player", TUTORIAL_PLACE.대치동); }, result: "하린 곁으로 피했습니다. 보는 사람이 있으면 마피아가 나서기 어렵습니다. 실제 게임에서는 핀을 누른 뒤 [이동]을 누르면 출발합니다." },
          { on: ".map-nearby-pin.is-mafia", name: "마피아가 있는 곳", after: (game) => { game.nearbyPings = []; tutorialMoveMe(game, { x: 1450, y: 3600 }); tutorialPing(game, "mafia", { x: 1600, y: 3500 }); }, result: "마피아 앞으로 갔습니다. 바로 앞까지 다가가면 암살당합니다. 마피아가 보이면 멀어지세요." },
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
          { on: '[data-vote-nominee="이진우"]', name: "이진우", ok: true, after: (game) => tutorialOpenVote(game, "이진우"), result: "재민도 찬성해 투표가 열렸습니다. 지금은 살아 있는 4명 중 2명이 찬성하면 열립니다." },
        ],
      },
      {
        app: "vote", scene: (game) => { citizenTutorialDraft(game, "이진우"); tutorialOpenVote(game, "이진우"); },
        say: "투표 시간은 2분입니다. 살아 있는 사람의 절반이 넘는 표가 모이면 바로 끝납니다.",
        ask: "어디에 투표할까요?",
        picks: [
          { on: '[data-vote-ballot="이진우"]', name: "이진우", ok: true, app: "home", after: (game) => { tutorialPerson(game, "이진우").alive = false; game.ended = true; }, result: "4명 중 3명이 이진우를 골랐습니다. 이진우는 마피아였습니다. 시민이 이겼습니다!" },
          { on: '.vote-skip-button', name: "투표 건너뛰기", after: (game) => Object.assign(game.voteState, { status: "idle", draft: null, lastResult: "생존자 과반이 건너뛰기를 선택했습니다. 재투표할 수 있습니다." }), result: "과반이 건너뛰어 이진우가 살아남았습니다. 탈락한 사람이 없어서 투표 기회는 줄지 않습니다." },
        ],
      },
    ],
    done: { title: "시민 팀 승리!", points: ["SNS에서 사건의 시각과 장소를 봅니다.", "참가자 기록에서 그때 그곳에 있던 사람을 찾습니다.", "말과 기록이 다르면 이유를 적어 투표합니다.", "마피아가 가까이 오면 사람이 있는 곳으로 피합니다."], note: "마피아가 여러 명이면 모두 찾아야 이깁니다. 못 찾아도 시간이 끝날 때까지 버티면 시민이 이깁니다." },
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
        say: "민준이 바로 앞에 있습니다. 민준에게도 마피아가 가까이 왔다고 보이니 서둘러야 합니다.",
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
        say: "암살한 뒤 첫 채팅은 정해진 글자 수로만 보낼 수 있습니다. 사건 때 내 위치 기록은 [도곡동]입니다.",
        ask: "뭐라고 답할까요?",
        picks: [
          { text: "“집에 있었어요”", result: "글자 수가 맞지 않아 보낼 수 없습니다. 대답을 못 하고 있으면 의심받습니다." },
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
          { on: ".vote-skip-button", name: "투표 건너뛰기", after: (game) => Object.assign(game.voteState, { status: "idle", draft: null, lastResult: "과반 표를 받은 사람이 없어 투표가 무효가 되었습니다. 재투표할 수 있습니다." }), result: "재민이 살아남아 시민은 그대로 2명입니다. 시민끼리 서로 의심할 때가 마피아에게는 기회입니다." },
        ],
      },
    ],
    done: { title: "마피아 팀 승리!", points: ["혼자 있는 시민을 고릅니다.", "목격한 행인을 막고, 피를 씻습니다.", "위치 기록과 맞는 말을 합니다.", "시민끼리 서로 의심하게 둡니다."], note: "마피아가 모두 잡히거나 시간이 끝나면 시민이 이깁니다." },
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
    done: { title: "알림 설정 끝!", points: ["지켜볼 사람과 지도 칸을 고릅니다.", "그 칸에 누군가 스킬을 써도 알려 줍니다.", "알림이 오면 눌러서 자리를 확인합니다."], note: "몰라도 게임을 하는 데 문제가 없습니다. 지도를 계속 보기 힘들 때 쓰면 편합니다." },
  },
};

// 직업 편. on 의 skill 은 작업 표시줄의 스킬 버튼, quick: 은 빠른 행동 창의 단추다.
const TUTORIAL_CITIZEN_JOB = { role: "citizen", names: ["수빈", "재민", "하린", "이진우"], own: TUTORIAL_PLACE.도곡동 };
const TUTORIAL_MAFIA_STEP = { role: "mafia", names: ["민준", "윤서", "재민"] };
const TUTORIAL_JOBS = {
  civilian: {
    name: "일반인", about: "특별한 능력이 없습니다",
    steps: [
      {
        app: "chat", scene: (game) => { citizenTutorialScene(game); tutorialSay(game, "하린", "다들 직업이 뭐예요?"); },
        say: "일반인은 특별한 능력이 없습니다. 하린이 채팅에서 직업을 물어봅니다.",
        ask: "대답하지 않으면 하린이 내 직업을 알 수 있을까요?",
        picks: [
          { text: "알 수 없다", ok: true, result: "직업은 게임이 끝날 때까지 나만 볼 수 있습니다. 말할지 말지는 내가 정합니다." },
          { text: "참가자 창에 나온다", app: "players", result: "참가자 창에는 이름과 위치만 나옵니다. 직업은 나오지 않습니다." },
        ],
      },
      {
        app: "home", scene: citizenTutorialScene,
        say: "능력이 없어도 게임을 하는 데 문제가 없습니다.",
        ask: "일반인은 무엇을 할 수 있을까요?",
        picks: [
          { text: "투표만 할 수 있다", result: "투표만 하는 것이 아닙니다. 버스도 타고, 단서도 찾고, 시설도 쓸 수 있습니다." },
          { text: "단서 찾기, 이동, 투표 모두", ok: true, result: "특별한 능력만 없을 뿐, 나머지는 다른 직업과 똑같이 할 수 있습니다." },
        ],
      },
    ],
    done: { points: ["능력은 없지만 할 수 있는 일은 모두 같습니다.", "내 직업은 게임이 끝날 때까지 나만 봅니다."], note: "일반인은 여러 명이 고를 수 있습니다. 다른 직업은 방마다 한 명만 고를 수 있습니다." },
  },
  politician: {
    name: "정치인", about: "투표할 때 2표를 씁니다",
    steps: [
      {
        app: "vote", scene: (game) => politicianTutorialScene(game),
        say: "정치인은 투표할 때 [2표]를 씁니다. 지금은 이진우 1표, 건너뛰기 2표입니다. 이진우가 마피아로 의심됩니다.",
        ask: "첫 번째 표를 어디에 쓸까요?",
        picks: [
          { on: '[data-vote-ballot="이진우"]', name: "이진우", ok: true, after: (game) => politicianTutorialScene(game, ["이진우"]), result: "이진우가 2표가 됐습니다. 그리고 내 표가 아직 하나 남았습니다." },
          { on: ".vote-skip-button", name: "투표 건너뛰기", after: (game) => Object.assign(game.voteState, { status: "idle", draft: null, lastResult: "생존자 과반이 건너뛰기를 선택했습니다. 재투표할 수 있습니다." }), result: "건너뛰기가 절반을 넘어 투표가 끝났습니다. 이진우가 살아남았습니다." },
        ],
      },
      {
        app: "vote", scene: (game) => politicianTutorialScene(game, ["이진우"]),
        say: "이진우와 건너뛰기가 2표씩 같습니다. 살아 있는 사람은 4명이라 3표가 모여야 합니다.",
        ask: "남은 한 표를 어떻게 할까요?",
        picks: [
          { on: "[data-vote-finish]", name: "선택 완료", after: (game) => Object.assign(game.voteState, { status: "idle", draft: null, lastResult: "표가 같아서 아무도 탈락하지 않았습니다. 재투표할 수 있습니다." }), result: "표가 같아서 이진우가 살아남았습니다. [선택 완료]는 남은 표를 쓰지 않을 때 누릅니다." },
          { on: '[data-vote-ballot="이진우"]', name: "이진우", ok: true, app: "home", after: (game) => { tutorialPerson(game, "이진우").alive = false; game.ended = true; }, result: "두 표를 몰아 주어 3표가 됐습니다. 이진우는 마피아였습니다. 시민이 이겼습니다!" },
        ],
      },
    ],
    done: { points: ["한 사람에게 2표를 몰아 줄 수 있습니다.", "표를 둘로 나누거나 한 표만 써도 됩니다."], note: "누가 정치인인지는 아무에게도 나오지 않습니다." },
  },
  racer: {
    name: "레이서", about: "버스가 2배 빠릅니다",
    steps: [
      {
        app: "home", scene: citizenTutorialScene,
        say: "레이서가 타는 버스는 [2배] 빠릅니다. 따로 켜지 않아도 늘 빠릅니다.",
        ask: "버스를 타려면 무엇을 열까요?",
        picks: [
          { on: "#openPlayers", name: "참가자", app: "players", result: "참가자 창에서는 사람들의 위치 기록을 봅니다. 버스는 다른 곳에서 탑니다." },
          { on: "#openMap", name: "지도", ok: true, app: "map", result: "지도가 열렸습니다. 실제 게임에서는 가고 싶은 곳을 누르고 [이동]을 누르면 버스가 출발합니다." },
        ],
      },
      {
        app: "map", scene: racerTutorialScene,
        say: "마피아가 가까이 왔습니다. 전력 관리소는 가깝고, 하린은 멀리 있습니다.",
        ask: "어디로 달아날까요?",
        picks: [
          { on: '.map-facility-marker[data-facility-id="power"]', name: "전력 관리소", after: (game) => citizenTutorialFlee(game, game.world.facilities.power), result: "가깝지만 아무도 없는 곳입니다. 버스가 빠르니 멀어도 사람이 있는 곳으로 가세요." },
          { on: '.map-player-pin[data-player-id="하린"]', name: "하린이 있는 곳", ok: true, after: (game) => { citizenTutorialFlee(game, { x: 2500, y: 2950 }); tutorialPing(game, "player", TUTORIAL_PLACE.대치동); }, result: "멀리 있는 하린 곁까지 금방 갔습니다. 다른 사람보다 2배 빨리 도착합니다." },
        ],
      },
    ],
    done: { points: ["버스가 늘 2배 빠릅니다. 아끼지 말고 타세요.", "멀리 달아나거나 사건 장소를 보러 갈 때 좋습니다."], note: "마피아일 때도 빠릅니다. 순간이동을 기다리는 동안 버스로 움직이세요." },
  },
  bus_union: {
    name: "버스노조", about: "모든 버스를 잠시 멈춥니다",
    steps: [
      {
        app: "home", scene: citizenTutorialScene,
        say: "방금 수빈이 역삼동에서 암살당했습니다. 마피아가 버스를 타고 달아나려고 합니다.",
        ask: "마피아를 잡아 두려면 무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "버스로 역삼동까지 가는 사이에 마피아가 달아납니다. 먼저 버스를 멈춰 보세요." },
          { on: "skill", name: "버스 운행 중단", ok: true, app: "players", after: busUnionTutorialPaused, result: "모든 버스가 멈췄습니다. 마피아가 멀리 가지 못합니다. 이제 역삼동에 있는 사람을 찾으면 됩니다." },
        ],
      },
      {
        app: "map", scene: (game) => { busUnionTutorialPaused(game); tutorialPing(game, "mafia", { x: 1600, y: 3500 }); },
        say: "버스가 멈춰 있는데, 마피아가 나에게 다가왔습니다.",
        ask: "나는 버스를 타고 달아날 수 있을까요?",
        picks: [
          { text: "나는 탈 수 있다", result: "버스노조도 탈 수 없습니다. 모든 버스가 멈춥니다." },
          { text: "나도 탈 수 없다", ok: true, result: "내 버스도 멈춥니다. 마피아는 그동안에도 순간이동을 할 수 있습니다. 곁에 사람이 있을 때 쓰세요." },
        ],
      },
    ],
    done: { points: ["모든 버스를 잠시 멈춥니다. 내 버스도 멈춥니다.", "사건이 난 직후에 쓰면 마피아가 멀리 가지 못합니다."], note: "쓰면 SNS에 내가 있던 장소가 올라옵니다. 마피아일 때는 시민이 달아나지 못하게 할 수 있습니다." },
  },
  social_admin: {
    name: "SNS관리자", about: "목격 글을 지우고, 채팅에 글을 고정합니다",
    steps: [
      {
        app: "chat", scene: citizenTutorialScene,
        say: "사건은 {time}, 역삼동에서 났습니다. 채팅에 쓰면 다른 말에 밀려 금방 올라가 버립니다.",
        ask: "모두가 계속 볼 수 있게 하려면 무엇을 누를까요?",
        picks: [
          { on: "skill", name: "SNS 글 삭제", app: "social", after: () => { state.skillPick = "post"; }, result: "스킬 버튼은 목격 글을 지울 때 씁니다. 시민이 글을 지우면 단서만 사라집니다." },
          { on: "#chatPinForm button", name: "고정하기", ok: true, app: "chat", after: (game) => { game.pinnedChatMessage = { nickname: game.players[0].nickname, text: "사건은 역삼동에서 났습니다. 그때 어디 있었는지 말해 주세요." }; tutorialSay(game, "하린", "저는 대치동이요."); tutorialSay(game, "재민", "저는 삼성동에 있었어요."); }, result: "고정한 글은 채팅 맨 위에 계속 남습니다. 언제든 바꿀 수 있습니다. 글 옆에 내 이름도 보입니다." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "social", scene: socialAdminTutorialMafia,
        say: "이번에는 [마피아]입니다. 내가 삼성동에서 민준을 암살한 것을 행인이 보고 글을 올렸습니다.",
        ask: "어느 글을 지울까요?",
        picks: [
          { on: '[data-delete-social-post="tutorial-post-1"]', name: "암살을 목격한 글", ok: true, after: (game) => socialAdminTutorialDelete(game, "tutorial-post-1"), result: "이제 사건이 어디서 났는지 알기 어렵습니다. 이미 읽은 사람은 기억하니 빨리 지울수록 좋습니다." },
          { on: '[data-delete-social-post="tutorial-post-0"]', name: "전력 시설을 복구한 글", after: (game) => socialAdminTutorialDelete(game, "tutorial-post-0"), result: "나와 상관없는 글입니다. 한 번 지우면 한동안 다시 지울 수 없으니 나에게 불리한 글을 고르세요." },
        ],
      },
    ],
    done: { points: ["시민: 채팅 창의 고정하기로 중요한 내용을 맨 위에 둡니다.", "마피아: 스킬 버튼을 눌러 나에게 불리한 글을 지웁니다."], note: "시민이라면 행인의 글이 조금 더 빨리 올라옵니다. 글을 지워도 남에게 알려지지 않습니다." },
  },
  agitator: {
    name: "선동가", about: "고른 곳의 행인이 더 멀리 보게 합니다",
    steps: [
      {
        app: "map", scene: (game) => { agitatorTutorialScene(game); tutorialPickCells(); },
        say: "선동가가 지도 칸을 고르면 그곳의 행인이 [더 멀리] 봅니다. 사건을 볼 가능성이 커집니다. 하린은 대치동에 혼자 있습니다.",
        ask: "어느 칸을 고를까요?",
        picks: [
          { on: "region:5-5", name: "하린이 있는 칸", ok: true, after: () => tutorialPickCells([5, 5]), result: "마피아는 혼자 있는 사람을 노립니다. 사건이 날 만한 곳을 잘 골랐습니다. 칸은 4개까지 고를 수 있습니다." },
          { on: "region:9-9", name: "아무도 없는 칸", after: () => tutorialPickCells([9, 9]), result: "아무도 없는 곳에서는 사건이 나지 않습니다. 사람이 있는 칸을 고르세요." },
        ],
      },
      {
        app: "map", scene: (game) => { agitatorTutorialScene(game); tutorialPickCells([5, 5]); },
        say: "칸을 고르기만 하면 아직 아무 일도 일어나지 않습니다.",
        ask: "지도 아래의 [적용]을 눌러 볼까요?",
        picks: [
          { on: "#applyJobPick", name: "적용", ok: true, after: (game) => { agitatorTutorialApplied(game); state.jobPick = null; }, result: "한동안 이 칸의 행인이 더 멀리 봅니다. 여기서 사건이 나면 목격 글이 올라올 가능성이 큽니다." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "map", scene: (game) => { mafiaTutorialScene(game); tutorialPickCells(); },
        say: "이번에는 [마피아]입니다. 마피아 선동가가 고른 칸에서는 행인이 [가까운 곳만] 봅니다. 곧 혼자 있는 민준을 암살하려고 합니다.",
        ask: "어느 칸을 고를까요?",
        picks: [
          { on: "region:2-7", name: "내가 있는 칸", after: () => tutorialPickCells([2, 7]), result: "암살은 여기가 아니라 민준이 있는 곳에서 합니다. 암살할 곳의 행인을 막으세요." },
          { on: "region:7-3", name: "민준이 있는 칸", ok: true, after: () => tutorialPickCells([7, 3]), result: "[적용]을 누르고 가면 민준 주변의 행인이 멀리 보지 못합니다. 들킬 위험이 줄어듭니다." },
        ],
      },
    ],
    done: { points: ["시민: 사건이 날 만한 곳의 행인이 더 멀리 보게 합니다.", "마피아: 암살할 곳의 행인이 가까운 곳만 보게 합니다."], note: "쓰면 SNS에 내가 있던 장소가 올라옵니다. 시민인지 마피아인지는 나오지 않습니다." },
  },
  power_worker: {
    name: "전력관리자", about: "정전을 멀리서 바로 고칩니다",
    steps: [
      {
        app: "home", scene: powerTutorialBlackout,
        say: "정전입니다. 시민은 멀리 있는 사람을 볼 수 없습니다. 전력 관리소는 여기서 멉니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "전력 관리소까지 가는 동안 지도가 계속 어둡습니다. 전력관리자는 가지 않아도 고칠 수 있습니다." },
          { on: "skill", name: "전력 복구", ok: true, app: "map", after: (game) => { game.world.facilities.power.active = false; tutorialSkillPost(game, "전력관리자가 전력 시설을 즉시 복구했습니다.", game.world.facilities.power, "facility"); }, result: "어디에 있든 바로 고쳐집니다. 지도에 사람들이 다시 보입니다. 정전이 될 때마다 쓸 수 있습니다." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "actions", scene: powerTutorialMafia,
        say: "이번에는 [마피아]입니다. 혼자 있는 민준을 암살하러 가려고 합니다.",
        ask: "가기 전에 무엇부터 할까요?",
        picks: [
          { on: "quick:players", name: "참가자 확인", app: "players", result: "바로 가도 되지만 행인에게 들키기 쉽습니다. 먼저 정전을 일으키면 더 안전합니다." },
          { on: "skill", name: "전력 해킹", ok: true, app: "map", after: (game) => { game.world.facilities.power.active = true; }, result: "잠시 뒤 정전이 됩니다. 시민은 멀리 보지 못하고, 행인도 바로 앞만 봅니다. 마피아의 지도는 그대로입니다." },
        ],
      },
    ],
    done: { points: ["시민: 정전을 어디서든 바로 고칩니다.", "마피아: 암살하러 가기 전에 정전을 일으킵니다."], note: "멀리서 일으키는 정전은 게임 중반부터 쓸 수 있습니다. 전력 관리소에 직접 가면 그전에도 됩니다." },
  },
  impersonator: {
    name: "사칭", about: "살아 있는 다른 사람인 척 채팅합니다",
    steps: [
      {
        app: "home", scene: impersonatorTutorialScene,
        say: "사칭은 살아 있는 다른 사람의 이름과 사진으로 채팅하는 능력입니다.",
        ask: "화면 아래의 [스킬 버튼]을 눌러 볼까요?",
        picks: [
          { on: "skill", name: "사칭하기", ok: true, app: "players", after: () => { state.skillPick = "possess"; }, result: "고르는 창이 열렸습니다. 이제 사람 옆의 [사칭]을 누르면 됩니다." },
        ],
      },
      {
        app: "players", scene: impersonatorTutorialScene,
        say: "마피아로 의심되는 사람은 이진우입니다. 내가 묻는다는 것을 숨기고 싶습니다.",
        ask: "누구의 [사칭]을 누를까요?",
        picks: [
          { on: '[data-possess-body="이진우"]', name: "이진우 사칭", result: "이진우에게 이진우 이름으로 물으면 가짜인 것이 바로 드러납니다. 다른 사람을 골라 보세요." },
          { on: '[data-possess-body="하린"]', name: "하린 사칭", ok: true, after: impersonatorTutorialPossessed, result: "이제 내가 쓰는 채팅은 하린의 이름과 사진으로 보입니다. 내 위치는 그대로입니다." },
        ],
      },
      {
        app: "chat", scene: impersonatorTutorialPossessed,
        say: "이진우가 의심됩니다. 누가 의심하는지 알게 되면 이진우가 다음에 그 사람을 노릴 수 있습니다.",
        ask: "누구 이름으로 말할까요?",
        picks: [
          { text: "내 이름으로 말한다", after: (game) => { Object.assign(game, { possessedBodyId: null, possessedBodyNickname: "" }); impersonatorTutorialAsk(game, userNickname()); }, result: "이진우가 나를 바로 알아봤습니다. 다음에 나를 노릴 수 있습니다." },
          { text: "하린의 이름으로 말한다", ok: true, after: (game) => impersonatorTutorialAsk(game, "하린"), result: "채팅에 하린으로 나옵니다. 누가 쓴 글인지 바로 알기 어렵습니다. 스킬 버튼을 다시 눌러 [되돌리기]를 누르면 내 이름으로 돌아옵니다." },
        ],
      },
    ],
    done: { points: ["살아 있는 다른 사람의 이름과 사진으로 채팅합니다.", "참가자 목록과 지도에는 내 이름이 그대로 나옵니다."], note: "시민일 때만 쓸 수 있습니다. 쓰면 사칭당한 사람에게만 알림이 갑니다. 사칭하던 사람이 탈락하면 저절로 풀립니다." },
  },
  influencer: {
    name: "인플루언서", about: "고른 곳에 행인을 불러 모읍니다",
    steps: [
      {
        app: "home", scene: agitatorTutorialScene,
        say: "하린이 대치동에 혼자 있습니다. 마피아가 노리기 쉽습니다. 인플루언서는 고른 곳에 [행인을 불러 모읍니다].",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "버스를 타고 가는 사이에 마피아가 먼저 갈 수 있습니다. 능력은 멀리서도 쓸 수 있습니다." },
          { on: "skill", name: "행인 부르기", ok: true, app: "map", after: () => tutorialPickCells(), result: "지도가 열렸습니다. 이제 행인을 부를 칸을 고르면 됩니다." },
        ],
      },
      {
        app: "map", scene: (game) => { agitatorTutorialScene(game); tutorialPickCells(); },
        say: "행인이 많은 곳에서 사건이 나면 [목격될 가능성]이 큽니다.",
        ask: "어느 칸에 부를까요?",
        picks: [
          { on: "region:5-5", name: "하린이 있는 칸", ok: true, after: (game) => { game.world.crowds = [{ x: 5, y: 5 }]; tutorialUseJob(game, 360, "인플루언서가 행인을 불러 모았습니다."); }, result: "하린 주변에 행인이 많아졌습니다. 마피아가 하린을 노리면 누군가 볼 것입니다. 게임에서는 칸을 고른 뒤 [적용]을 누르세요." },
          { on: "region:9-9", name: "아무도 없는 칸", after: () => tutorialPickCells([9, 9]), result: "아무도 없는 곳에서는 사건이 나지 않습니다. 사람이 있는 칸을 고르세요." },
        ],
      },
    ],
    done: { points: ["고른 칸에 행인이 많아집니다. 게임이 끝날 때까지 남습니다.", "4칸까지 고를 수 있고, 행인은 고른 칸에 나뉩니다."], note: "마피아라면 내가 암살할 곳에는 부르지 마세요. 쓰면 SNS에 내가 있던 장소가 올라옵니다." },
  },
  bomber: {
    name: "봄버", about: "고른 칸에 폭탄을 놓습니다",
    steps: [
      {
        app: "map", scene: (game) => { citizenTutorialApproach(game); tutorialPickCells(); },
        say: "마피아가 다가옵니다. 봄버의 폭탄은 [18초] 뒤에 터지고, 그 칸에 있는 사람은 [누구든] 죽을 수 있습니다.",
        ask: "어느 칸에 놓을까요?",
        picks: [
          { on: "region:3-7", name: "마피아가 있는 칸", ok: true, after: (game) => { tutorialBomb(game, 3, 7); tutorialUseJob(game, 240); }, result: "마피아가 있는 칸에 폭탄을 놓았습니다. 터지기 전에 벗어나지 못하면 죽을 수 있습니다." },
          { on: "region:2-7", name: "내가 있는 칸", after: (game) => { tutorialBomb(game, 2, 7); tutorialUseJob(game, 240); }, result: "내가 놓은 폭탄에 나도 죽을 수 있습니다. 내가 있는 칸에는 놓지 마세요." },
        ],
      },
      {
        app: "map", scene: (game) => { agitatorTutorialScene(game); tutorialBomb(game, 2, 7); game.jobClientReadyAt = Date.now() + 240_000; },
        say: "이번에는 누군가 내가 있는 칸에 폭탄을 놓았습니다. 폭탄은 모두에게 보입니다.",
        ask: "어떻게 할까요?",
        picks: [
          { text: "그대로 있는다", result: "터질 때 그 칸에 있으면 둘 중 한 번은 죽습니다. 얼른 벗어나세요." },
          { text: "다른 칸으로 간다", ok: true, after: (game) => tutorialMoveMe(game, { x: 850, y: 3750 }), result: "칸 밖으로만 나가면 안전합니다. 멀리 갈 필요는 없습니다." },
        ],
      },
    ],
    done: { points: ["고른 칸에서 18초 뒤에 터집니다. 나도 죽을 수 있습니다.", "폭탄이 보이면 그 칸에서 벗어나세요."], note: "마피아 봄버의 폭탄은 터지기 전에 들어온 시민도 암살할 수 있습니다. 알림은 폭탄이 있는 칸의 사람에게만 갑니다." },
  },
  doctor: {
    name: "의사", about: "탈락한 사람을 한 번 되살립니다",
    steps: [
      {
        app: "players", scene: citizenTutorialScene,
        say: "수빈이 암살당했습니다. 의사는 탈락한 사람을 [한 번] 되살릴 수 있습니다.",
        ask: "수빈을 되살려 볼까요?",
        picks: [
          { on: '[data-job-target="수빈"]', name: "수빈 되살리기", ok: true, after: (game) => { Object.assign(tutorialPerson(game, "수빈"), { alive: true, spectating: false }); tutorialUseJob(game, 0); }, result: "수빈이 다시 게임을 합니다. 마지막에 누가 곁에 있었는지 물어보세요. 모두에게 되살렸다는 안내가 나옵니다." },
        ],
      },
      {
        app: "home", scene: agitatorTutorialScene,
        say: "되살리기는 게임에서 단 한 번만 쓸 수 있습니다.",
        ask: "언제 쓰면 좋을까요?",
        picks: [
          { text: "게임을 시작하자마자", result: "그때는 되살릴 사람이 없습니다. 탈락한 사람이 생길 때까지 기다리세요." },
          { text: "믿을 만한 시민이 탈락했을 때", ok: true, result: "살아 있는 시민이 늘면 투표에서도 유리합니다. 마피아에게 질 것 같을 때 쓰기에도 좋습니다." },
        ],
      },
    ],
    done: { points: ["탈락한 사람을 고르면 바로 되살아납니다.", "한 번만 쓸 수 있으니 아껴 두세요."], note: "내가 의사라는 것은 나오지 않습니다. 마피아를 되살리면 마피아라는 것이 모두에게 알려집니다." },
  },
  ninja: {
    name: "닌자", about: "25초 동안 지도에서 사라집니다",
    steps: [
      {
        app: "home", scene: citizenTutorialApproach,
        say: "마피아가 다가옵니다. 닌자는 [25초 동안] 모습을 숨길 수 있습니다. 게임에서 한 번만 됩니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "버스를 타도 마피아에게는 내가 보입니다. 먼저 숨은 다음 떠나면 더 안전합니다." },
          { on: "skill", name: "모습 숨기기", ok: true, app: "map", after: (game) => { game.world.hiddenClientUntil = Date.now() + 25_000; tutorialUseJob(game, 0); }, result: "이제 마피아에게도 내가 보이지 않습니다. 나를 암살할 수도 없습니다. 이 틈에 버스를 타고 멀리 가세요." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "map", scene: mafiaTutorialScene,
        say: "이번에는 [마피아]입니다. 내가 가까이 가면 시민에게 마피아가 왔다고 뜹니다. 혼자 있는 민준에게 가려고 합니다.",
        ask: "언제 숨을까요?",
        picks: [
          { text: "민준에게 가기 직전", ok: true, after: (game) => { mafiaTutorialArrived(game); game.world.hiddenClientUntil = Date.now() + 25_000; tutorialUseJob(game, 0); }, result: "민준에게는 마피아가 왔다고 뜨지 않습니다. 25초 안에 암살하고 떠나세요." },
          { text: "암살하고 나서 한참 뒤", result: "그때는 이미 들켰을 수 있습니다. 다가갈 때 숨으면 민준이 눈치채지 못합니다." },
        ],
      },
    ],
    done: { points: ["25초 동안 아무에게도 보이지 않습니다. 한 번만 쓸 수 있습니다.", "시민은 달아날 때, 마피아는 다가갈 때 씁니다."], note: "숨어도 폭탄에는 죽을 수 있습니다. 교도소장에게 갇히면 숨어 있어도 보입니다." },
  },
  warden: {
    name: "교도소장", about: "고른 사람을 2분 동안 가둡니다",
    steps: [
      {
        app: "players", scene: citizenTutorialAsked,
        say: "사건은 역삼동에서 났고, 그때 이진우가 그곳에 있었습니다. 교도소장은 고른 사람을 [2분 동안] 움직이지 못하게 합니다.",
        ask: "누구를 가둘까요?",
        picks: [
          { on: '[data-job-target="하린"]', name: "하린 가두기", result: "하린은 사건 장소에 없었습니다. 의심스러운 사람을 가두세요." },
          { on: '[data-job-target="이진우"]', name: "이진우 가두기", ok: true, after: (game) => { tutorialLocate(game, "이진우", TUTORIAL_PLACE.역삼동, true); game.nearbyCoordinates.at(-1).jailedUntil = Date.now() + 120_000; tutorialUseJob(game, 420, "교도소장이 참가자 한 명을 가뒀습니다.", TUTORIAL_PLACE.역삼동); }, result: "이진우는 움직일 수 없고, 어디 있는지 모두에게 보입니다. 이 사이에 투표를 제안해 보세요." },
        ],
      },
      {
        app: "home", scene: citizenTutorialAsked,
        say: "갇힌 사람이 마피아일 수도 있습니다.",
        ask: "갇힌 마피아는 순간이동으로 빠져나갈 수 있을까요?",
        picks: [
          { text: "빠져나갈 수 있다", result: "버스도 순간이동도 할 수 없습니다. 풀려날 때까지 그 자리에 있습니다." },
          { text: "빠져나갈 수 없다", ok: true, result: "다만 바로 옆에 있는 시민은 암살할 수 있습니다. 갇힌 사람 곁으로 가지 마세요." },
        ],
      },
    ],
    done: { points: ["고른 사람은 2분 동안 움직일 수 없습니다.", "그동안 그 사람의 위치가 모두에게 보입니다."], note: "마피아라면 의심받을 사람을 가두어 눈길을 돌릴 수 있습니다. 쓰면 SNS에 가둔 장소가 올라옵니다." },
  },
  herbalist: {
    name: "약초 수집가", about: "나에게만 보이는 약초를 캡니다",
    steps: [
      {
        app: "map", scene: herbalistTutorialScene,
        say: "초록 잎은 [약초]입니다. 나에게만 보입니다. 약초를 캐면, 나를 암살한 마피아에게 피가 더 많이 묻습니다.",
        ask: "어느 약초부터 캘까요?",
        picks: [
          { on: '.map-herb-pin[data-herb-id="herb-near"]', name: "가까운 약초", ok: true, after: (game) => tutorialMoveMe(game, { x: 1600, y: 3350 }), result: "버스를 타고 약초 옆까지 왔습니다. 가까이 가면 약초를 캘 수 있습니다." },
          { on: '.map-herb-pin[data-herb-id="herb-far"]', name: "먼 약초", result: "멀리 다녀오는 동안 마피아를 만날 수 있습니다. 가까운 것부터 캐세요." },
        ],
      },
      {
        app: "home", scene: (game) => { herbalistTutorialScene(game); tutorialMoveMe(game, { x: 1600, y: 3350 }); game.world.herbs[0].distance = 0; },
        say: "약초 바로 옆입니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "이미 약초 옆이라 더 갈 필요가 없습니다. 스킬 버튼으로 캐세요." },
          { on: "skill", name: "약초 캐기", ok: true, app: "map", after: (game) => { game.world.herbs.shift(); }, result: "약초를 캤습니다. 이제 마피아가 나를 암살하면 피를 씻는 데 더 오래 걸립니다. 약초는 시간이 지나면 또 자랍니다." },
        ],
      },
    ],
    done: { points: ["지도의 초록 잎을 눌러 약초 옆으로 갑니다.", "화면 아래의 스킬 버튼으로 캡니다. 많이 캘수록 좋습니다."], note: "식당의 순두부와 효과가 같고, 함께 쌓입니다. 약초는 시민일 때만 자랍니다." },
  },
  game_master: {
    name: "게임 마스터", about: "마피아와 틱택토를 한 번 둡니다",
    steps: [
      {
        app: "actions", scene: citizenTutorialAsked,
        say: "게임 마스터는 마피아에게 [틱택토]를 신청합니다. 지면 암살되고, 이기면 아무 일도 없습니다. 한 번만 쓸 수 있습니다.",
        ask: "신청해 볼까요?",
        picks: [
          { on: "skill", name: "틱택토 신청", ok: true, app: "home", after: (game) => { gameMasterTutorialBoard(game, ["", "", "", "", "", "", "", "", ""]); }, result: "틱택토 창이 열렸습니다. 35초 안에 두지 않는 사람은 암살됩니다. 상대가 누구인지는 알 수 없습니다." },
        ],
      },
      {
        app: "home", scene: (game) => { citizenTutorialAsked(game); gameMasterTutorialBoard(game, ["me", "me", "", "other", "other", "", "", "", ""]); },
        say: "번갈아 한 칸씩 둡니다. 가로, 세로, 대각선 중 한 줄을 먼저 채우면 이깁니다. 내 표시는 [○]입니다.",
        ask: "어디에 둘까요?",
        picks: [
          { on: '#ticTacToeBoard [data-ttt-cell="2"]', name: "맨 윗줄 끝", ok: true, after: (game) => { gameMasterTutorialBoard(game, ["me", "me", "me", "other", "other", "", "", "", ""]); Object.assign(game.ticTacToe, { result: "win", myTurn: false }); }, result: "한 줄을 채워 이겼습니다. 암살되지 않고 무사히 끝났습니다." },
          { on: '#ticTacToeBoard [data-ttt-cell="5"]', name: "가운뎃줄 끝", after: (game) => gameMasterTutorialBoard(game, ["me", "me", "", "other", "other", "me", "", "", ""], false), result: "상대를 막았지만, 바로 이길 수 있는 자리가 있었습니다." },
        ],
      },
    ],
    done: { points: ["시민: 마피아와 둡니다. 지면 암살되고, 이기면 아무 일도 없습니다.", "마피아: 시민과 둡니다. 지는 사람이 암살됩니다."], note: "35초 안에 두지 않은 사람은 누구든 암살됩니다. 비기면 아무 일도 없습니다." },
  },
  architect: {
    name: "건축가", about: "시설 한 곳을 원하는 곳으로 옮깁니다",
    steps: [
      {
        app: "map", scene: (game) => architectTutorialScene(game, citizenTutorialScene),
        say: "건축가는 지도에 있는 시설 [한 곳]을 원하는 곳으로 옮깁니다. 아무리 멀리 있어도 됩니다. 버스를 빠르게 하는 정비소를 가까이 두려고 합니다.",
        ask: "어느 시설을 옮길까요?",
        picks: [
          { on: '.map-facility-marker[data-facility-id="garage"]', name: "정비소", ok: true, after: () => tutorialPickPoint("", "garage"), result: "정비소를 골랐습니다. 이제 옮길 곳을 고르면 됩니다." },
          { on: '.map-facility-marker[data-facility-id="restaurant"]', name: "식당", result: "식당은 순두부를 먹는 곳입니다. 타이어를 가는 곳은 정비소입니다." },
        ],
      },
      {
        app: "map", scene: (game) => architectTutorialScene(game, citizenTutorialScene, "garage"),
        say: "정비소를 골랐습니다. 지도에서 누른 곳으로 옮겨집니다.",
        ask: "어디로 옮길까요?",
        picks: [
          { on: ".map-own-pin", name: "내가 있는 곳", ok: true, after: (game) => architectTutorialMove(game, "garage", game.world.position), result: "정비소가 내 곁으로 왔습니다. 멀리 가지 않고 바로 쓸 수 있습니다. 다른 시설은 그대로 있습니다. 이제 한 번 더 옮길 수 있습니다." },
          { on: '.map-player-pin[data-player-id="이진우"]', name: "이진우가 있는 곳", after: (game) => architectTutorialMove(game, "garage", TUTORIAL_PLACE.역삼동), result: "의심스러운 사람 곁으로 가야 쓸 수 있게 됐습니다. 내가 쓰기 편한 곳으로 옮기세요." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "map", scene: (game) => architectTutorialScene(game, mafiaTutorialScene, "power"),
        say: "이번에는 [마피아]입니다. 정전을 일으키려고 멀리 있는 전력 관리소를 골랐습니다.",
        ask: "어디로 옮길까요?",
        picks: [
          { on: ".map-own-pin", name: "내가 있는 곳", ok: true, after: (game) => architectTutorialMove(game, "power", game.world.position), result: "전력 관리소가 내 곁으로 왔습니다. 바로 정전을 일으킬 수 있습니다. 시민은 고치러 여기까지 와야 합니다." },
          { on: '.map-player-pin[data-player-id="민준"]', name: "민준이 있는 곳", after: (game) => architectTutorialMove(game, "power", TUTORIAL_PLACE.삼성동), result: "민준이 바로 앞에서 정전을 고칠 수 있게 됐습니다. 시민에게서 먼 곳이 좋습니다." },
        ],
      },
    ],
    done: { points: ["지도 어디에 있는 시설이든 한 곳을 골라 옮깁니다.", "게임에서 두 번 쓸 수 있습니다."], note: "옮긴 시설은 모두에게 그 자리에 보입니다. 쓰면 SNS에 옮긴 장소가 올라옵니다." },
  },
  dimension_walker: {
    name: "차원 이동자", about: "지도에서 고른 곳으로 순간이동합니다",
    steps: [
      {
        app: "map", scene: (game) => { citizenTutorialApproach(game); tutorialPickPoint(); },
        say: "마피아가 다가옵니다. 차원 이동자는 지도에서 고른 곳으로 [바로] 갈 수 있습니다.",
        ask: "어디로 갈까요?",
        picks: [
          { on: '.map-player-pin[data-player-id="하린"]', name: "하린이 있는 곳", ok: true, after: (game) => { citizenTutorialFlee(game, { x: 2600, y: 2900 }); tutorialPing(game, "player", TUTORIAL_PLACE.대치동); tutorialUseJob(game, 360, "차원 이동자가 다른 곳으로 이동했습니다.", TUTORIAL_PLACE.도곡동); }, result: "눈 깜짝할 사이에 하린 곁으로 왔습니다. 둘이 있으면 마피아가 노리기 어렵습니다." },
          { on: '.map-facility-marker[data-facility-id="power"]', name: "전력 관리소", after: (game) => { citizenTutorialFlee(game, game.world.facilities.power); tutorialUseJob(game, 360); }, result: "마피아에게서는 멀어졌지만 아무도 없는 곳입니다. 사람이 있는 곳으로 가세요." },
        ],
      },
      {
        app: "home", scene: citizenTutorialAsked,
        say: "교도소장에게 갇히거나, 땅이 봉쇄될 때가 있습니다.",
        ask: "그때 순간이동으로 빠져나올 수 있을까요?",
        picks: [
          { text: "빠져나올 수 있다", result: "움직일 수 없는 동안에는 순간이동도 할 수 없습니다. 풀릴 때까지 기다려야 합니다." },
          { text: "빠져나올 수 없다", ok: true, result: "그래서 위험해 보이면 늦기 전에 써야 합니다. 한 번 쓰면 6분 뒤에 다시 쓸 수 있습니다." },
        ],
      },
    ],
    done: { points: ["지도에서 고른 곳으로 바로 갑니다.", "6분마다 쓸 수 있습니다."], note: "마피아라면 암살할 사람 곁으로 갈 때 쓰세요. 쓰면 SNS에 떠난 장소가 올라옵니다." },
  },
  dimension_exiler: {
    name: "차원 유폐자", about: "다른 사람을 원하는 곳으로 보냅니다",
    steps: [
      {
        app: "players", scene: exilerTutorialScene,
        say: "의심스러운 이진우가 하린과 함께 대치동에 있습니다. 차원 유폐자는 고른 사람을 [원하는 곳]으로 보냅니다.",
        ask: "누구를 보낼까요?",
        picks: [
          { on: '[data-job-target="하린"]', name: "하린 보내기", result: "하린이 다른 곳에 혼자 남게 됩니다. 의심스러운 사람을 멀리 보내세요." },
          { on: '[data-job-target="이진우"]', name: "이진우 보내기", ok: true, app: "map", after: () => tutorialPickPoint("이진우"), result: "지도가 열렸습니다. 이제 이진우를 보낼 곳을 고르면 됩니다." },
        ],
      },
      {
        app: "map", scene: (game) => { exilerTutorialScene(game); tutorialPickPoint("이진우"); },
        say: "이진우를 시민들에게서 떼어 놓으려고 합니다.",
        ask: "어디로 보낼까요?",
        picks: [
          { on: '.map-player-pin[data-player-id="재민"]', name: "재민이 있는 곳", after: (game) => { tutorialLocate(game, "이진우", { x: 3800, y: 1800 }, false); tutorialUseJob(game, 540); }, result: "이번에는 재민이 위험해졌습니다. 아무도 없는 먼 곳을 고르세요." },
          { on: '.map-facility-marker[data-facility-id="water"]', name: "상수도 관리소", ok: true, after: (game) => { tutorialLocate(game, "이진우", { x: 700, y: 5300 }, false); tutorialUseJob(game, 540, "차원 유폐자가 참가자 한 명을 다른 곳으로 보냈습니다."); }, result: "아무도 없는 먼 곳으로 보냈습니다. 이진우가 돌아오는 동안 모두가 안전합니다." },
        ],
      },
    ],
    done: { points: ["사람을 고르고, 보낼 곳을 고릅니다.", "마피아를 시민에게서 멀리 떼어 놓을 수 있습니다."], note: "마피아라면 시민을 혼자 있게 만들 수 있습니다. 쓰면 SNS에 내가 있던 장소가 올라옵니다. 9분마다 쓸 수 있습니다." },
  },
  dimension_swapper: {
    name: "차원 교환자", about: "다른 사람과 자리를 바꿉니다",
    steps: [
      {
        app: "players", scene: swapperTutorialScene,
        say: "마피아가 다가옵니다. 차원 교환자는 고른 사람과 [자리를 바꿉니다]. 하린은 바로 옆 동네에, 재민은 멀리 삼성동에 있습니다.",
        ask: "누구와 바꿀까요?",
        picks: [
          { on: '[data-job-target="하린"]', name: "하린과 자리 바꾸기", result: "하린은 가까이 있어서 자리를 바꿔도 마피아 근처입니다. 멀리 있는 사람을 고르세요." },
          { on: '[data-job-target="재민"]', name: "재민과 자리 바꾸기", ok: true, app: "map", after: (game) => { citizenTutorialFlee(game, TUTORIAL_PLACE.삼성동); tutorialLocate(game, "재민", TUTORIAL_PLACE.도곡동, false); tutorialUseJob(game, 180); }, result: "단번에 멀리 왔습니다. 대신 재민이 마피아 가까이에 있습니다. 채팅으로 얼른 알려 주세요." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "map", scene: (game) => { mafiaTutorialScene(game); game.teleportClientReadyAt = Date.now() + 200_000; },
        say: "이번에는 [마피아]입니다. 재민을 노리는데 윤서가 곁에 있습니다. 순간이동은 아직 쓸 수 없습니다.",
        ask: "누구와 자리를 바꾸면 좋을까요?",
        picks: [
          { text: "재민과 함께 있는 윤서", ok: true, after: (game) => { tutorialMoveMe(game, TUTORIAL_PLACE.대치동); tutorialLocate(game, "윤서", TUTORIAL_PLACE.도곡동, true); tutorialUseJob(game, 180); }, result: "재민과 단둘이 남았습니다. 윤서는 멀리 떨어져서 암살을 볼 수 없습니다." },
          { text: "혼자 있는 민준", result: "민준과 자리만 바뀌고, 곁에 암살할 사람이 없습니다. 노리는 사람 곁에 있는 사람을 고르세요." },
        ],
      },
    ],
    done: { points: ["고른 사람과 내 위치가 서로 바뀝니다.", "3분마다 쓸 수 있습니다."], note: "마피아는 암살하고 1분 동안 쓸 수 없습니다. 알림은 자리가 바뀐 사람에게만 갑니다." },
  },
  earth_transcender: {
    name: "대지의 초월자", about: "고른 칸의 사람을 모두 멈춥니다",
    steps: [
      {
        app: "map", scene: (game) => { citizenTutorialScene(game); tutorialPickCells(); },
        say: "방금 역삼동에서 사건이 났습니다. 대지의 초월자가 땅을 봉쇄하면 그곳의 사람은 [1분 30초 동안] 움직이지 못합니다.",
        ask: "어디를 봉쇄할까요?",
        picks: [
          { on: "region:3-3", name: "사건이 난 칸", ok: true, after: (game) => { tutorialSeal(game, [3, 3], [2, 3], [4, 3], [3, 2], [3, 4], [2, 2], [4, 2], [2, 4], [4, 4]); tutorialUseJob(game, 900, "대지의 초월자가 땅을 봉쇄했습니다.", TUTORIAL_PLACE.역삼동); }, result: "주변 칸까지 봉쇄했습니다. 마피아가 그곳에 있다면 달아날 수 없습니다. 9칸까지 고를 수 있습니다." },
          { on: "region:2-7", name: "내가 있는 칸", after: (game) => { tutorialSeal(game, [2, 7]); tutorialUseJob(game, 900); }, result: "사건은 여기서 나지 않았습니다. 마피아가 있을 만한 곳을 고르세요." },
        ],
      },
      {
        app: "map", scene: (game) => { agitatorTutorialScene(game); tutorialBomb(game, 2, 7); tutorialPickCells(); },
        say: "내가 있는 칸에 폭탄이 놓였습니다. 땅을 봉쇄하면 그 칸에 걸린 [다른 효과가 사라집니다].",
        ask: "어느 칸을 봉쇄할까요?",
        picks: [
          { on: "region:2-7", name: "폭탄이 있는 칸", ok: true, after: (game) => { game.world.bombs = []; tutorialSeal(game, [2, 7]); tutorialUseJob(game, 900, "대지의 초월자가 땅을 봉쇄했습니다."); }, result: "폭탄이 사라졌습니다. 봉쇄된 땅에서도 나는 자유롭게 움직일 수 있습니다." },
          { on: "region:5-5", name: "하린이 있는 칸", after: (game) => { tutorialSeal(game, [5, 5]); tutorialUseJob(game, 900); }, result: "하린만 움직이지 못하게 됐고, 폭탄은 그대로 있습니다." },
        ],
      },
    ],
    done: { points: ["고른 칸의 사람은 나 말고 모두 멈춥니다.", "폭탄처럼 그 칸에 걸린 효과도 없앱니다."], note: "마피아라면 혼자 있는 시민을 붙잡아 둘 수 있습니다. 15분마다 쓸 수 있습니다." },
  },
  sky_transcender: {
    name: "천공의 초월자", about: "모든 건물을 잠시 멈춥니다",
    steps: [
      {
        app: "home", scene: citizenTutorialScene,
        say: "방금 수빈이 암살당했습니다. 마피아는 화장실에서 피를 씻으려고 합니다. 천공의 초월자는 [모든 건물]을 멈춥니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "버스로 찾아가는 사이에 마피아가 피를 다 씻습니다. 먼저 건물을 멈춰 보세요." },
          { on: "skill", name: "모든 건물 멈추기", ok: true, app: "actions", after: (game) => { game.world.buildingsOffClientUntil = Date.now() + 90_000; tutorialUseJob(game, 900, "천공의 초월자가 모든 건물을 멈췄습니다."); }, result: "1분 30초 동안 화장실과 시설을 아무도 쓸 수 없습니다. 마피아는 옷에 피가 묻은 채로 있어야 합니다." },
        ],
      },
      {
        app: "home", scene: (game) => { citizenTutorialScene(game); game.world.buildingsOffClientUntil = Date.now() + 90_000; game.jobClientReadyAt = Date.now() + 900_000; },
        say: "건물이 모두 멈춰 있습니다.",
        ask: "시민은 이때도 정비소나 식당을 쓸 수 있을까요?",
        picks: [
          { text: "쓸 수 있다", result: "시민도 쓸 수 없습니다. 전력 관리소도 멈춰서 정전을 고칠 수도 없습니다." },
          { text: "쓸 수 없다", ok: true, result: "모두에게 똑같이 멈춥니다. 버스와 채팅, 투표는 그대로 할 수 있습니다." },
        ],
      },
    ],
    done: { points: ["모든 시설과 화장실이 1분 30초 동안 멈춥니다.", "사건이 난 직후에 쓰면 마피아가 피를 씻지 못합니다."], note: "마피아라면 정전 중에 쓰세요. 시민이 전력을 고치지 못합니다. 쓰면 SNS에 내가 있던 장소가 올라옵니다. 15분마다 쓸 수 있습니다." },
  },
  clown: {
    name: "광대", about: "지도 4칸을 사람과 함께 뒤섞습니다",
    steps: [
      {
        app: "map", scene: (game) => { citizenTutorialApproach(game); tutorialPickCells([7, 3], [9, 9], [5, 5]); },
        say: "마피아가 다가옵니다. 광대는 [4칸]을 1분 동안 뒤섞습니다. 그곳의 사람도 함께 옮겨집니다. 3칸은 이미 골랐습니다.",
        ask: "마지막 한 칸은 어디를 고를까요?",
        picks: [
          { on: "region:2-7", name: "내가 있는 칸", ok: true, after: (game) => { game.world.tileShuffle = { cells: [[2, 7], [7, 3], [9, 9], [5, 5]].map(([x, y]) => ({ x, y })), clientUntil: Date.now() + 60_000 }; citizenTutorialFlee(game, { x: 4750, y: 4750 }); tutorialUseJob(game, 420, "광대가 지도 네 칸을 뒤섞었습니다.", TUTORIAL_PLACE.도곡동); }, result: "내 칸이 멀리 옮겨져서 마피아에게서 벗어났습니다. 어디로 옮겨질지는 고를 수 없습니다." },
          { on: "region:0-0", name: "아무도 없는 칸", after: () => tutorialPickCells([7, 3], [9, 9], [5, 5], [0, 0]), result: "나는 그대로 마피아 옆에 남습니다. 옮기고 싶은 사람이 있는 칸을 넣으세요." },
        ],
      },
      {
        app: "home", scene: citizenTutorialAsked,
        say: "뒤섞인 칸은 1분 동안 그대로 있습니다.",
        ask: "1분이 지나면 어떻게 될까요?",
        picks: [
          { text: "그대로 남는다", result: "칸은 1분 뒤 제자리로 돌아갑니다. 그 칸에 남아 있던 사람도 함께 돌아갑니다." },
          { text: "제자리로 돌아간다", ok: true, result: "그 칸에 계속 있으면 나도 처음 자리로 돌아갑니다. 돌아가기 싫으면 그 전에 다른 칸으로 가세요." },
        ],
      },
    ],
    done: { points: ["고른 4칸이 사람, 시설과 함께 뒤섞입니다.", "1분 뒤 제자리로 돌아갑니다."], note: "달아나거나, 사건 장소에서 빠져나갈 때 좋습니다. 쓰면 SNS에 내가 있던 장소가 올라옵니다. 7분마다 쓸 수 있습니다." },
  },
  martial_artist: {
    name: "무술가", about: "가까이 있는 한 사람을 암살합니다",
    steps: [
      {
        app: "map", scene: (game) => { martialTutorialScene(game); tutorialPing(game, "player", { x: 1150, y: 3900 }); },
        say: "무술가는 [250m 안]에 있는 한 사람을 암살합니다. 여러 명이면 누가 될지 모릅니다. 지금 근처에 마피아와 다른 시민이 있습니다.",
        ask: "지금 쓸까요?",
        picks: [
          { text: "바로 쓴다", result: "시민이 암살될 수도 있습니다. 한 번뿐이니 마피아만 가까이 있을 때까지 기다리세요." },
          { text: "조금 기다린다", ok: true, after: (game) => { game.nearbyPings.pop(); }, result: "시민이 떠나고 마피아만 남았습니다. 이제 써도 됩니다." },
        ],
      },
      {
        app: "home", scene: martialTutorialScene,
        say: "가까이에 마피아만 있습니다. 더 다가오면 내가 당합니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "버스로 달아나도 됩니다. 하지만 마피아만 가까이 있는 지금이 좋은 기회입니다." },
          { on: "skill", name: "가까운 사람 암살", ok: true, app: "home", after: (game) => { tutorialPerson(game, "이진우").alive = false; game.ended = true; }, result: "이진우가 암살됐습니다. 마피아가 모두 사라져 시민이 이겼습니다!" },
        ],
      },
    ],
    done: { points: ["250m 안의 한 사람을 암살합니다. 고를 수는 없습니다.", "한 번만 쓸 수 있습니다. 시민이 맞을 수도 있습니다."], note: "행인이 보면 SNS에 목격 글이 올라옵니다. 마피아라면 20m까지 다가가지 않아도 암살할 수 있습니다." },
  },
  sniper: {
    name: "저격수", about: "세로 2칸에 있는 사람을 모두 암살합니다",
    steps: [
      {
        app: "map", scene: (game) => { citizenTutorialApproach(game); tutorialPickCells(); },
        say: "마피아가 가까이 있습니다. 저격수는 고른 [세로 2칸]에 있는 사람을 모두 암살합니다. 시민도 암살됩니다.",
        ask: "어느 칸을 누를까요?",
        picks: [
          { on: "region:5-5", name: "하린이 있는 칸", after: () => tutorialPickCells([5, 5], [5, 6]), result: "하린은 시민일 수 있습니다. 마피아가 있는 칸을 노리세요." },
          { on: "region:3-7", name: "마피아가 있는 칸", ok: true, after: () => tutorialPickCells([3, 7], [3, 8]), result: "누른 칸과 그 아래 칸이 골라졌습니다. 아직 쏘지는 않았습니다." },
        ],
      },
      {
        app: "map", scene: (game) => { citizenTutorialApproach(game); tutorialPickCells([3, 7], [3, 8]); },
        say: "마피아가 다른 칸으로 가면 맞지 않습니다.",
        ask: "지도 아래의 [적용]을 눌러 볼까요?",
        picks: [
          { on: "#applyJobPick", name: "적용", ok: true, app: "home", after: (game) => { tutorialPerson(game, "이진우").alive = false; game.ended = true; }, result: "이진우가 맞았습니다. 마피아가 모두 사라져 시민이 이겼습니다!" },
        ],
      },
    ],
    done: { points: ["시민: 누른 칸과 그 아래 칸, 세로 2칸을 쏩니다.", "마피아: 칸을 고를 수 없고, 지도 어딘가에 무작위로 맞습니다."], note: "한 번만 쏠 수 있고, 나는 맞지 않습니다. 쏘면 SNS에 쏜 장소가 올라옵니다." },
  },
  watcher: {
    name: "감시자", about: "고른 칸을 모두에게 계속 보여 줍니다",
    steps: [
      {
        app: "map", scene: (game) => { citizenTutorialScene(game); tutorialPickCells(); },
        say: "감시자가 칸을 고르면 그 칸에 누가 있는지 [모두에게] 이름까지 보입니다. 게임이 끝날 때까지 보입니다.",
        ask: "어느 칸을 감시할까요?",
        picks: [
          { on: "region:3-3", name: "사건이 난 칸", ok: true, after: (game) => { game.world.watchedCells = [{ x: 3, y: 3 }]; tutorialLocate(game, "이진우", { x: 1780, y: 1820 }, true); tutorialUseJob(game, 480, "감시자가 감시할 칸을 늘렸습니다."); }, result: "이진우가 아직 사건 장소에 있는 것이 모두에게 보입니다. 다음부터는 누가 드나드는지 바로 알 수 있습니다." },
          { on: "region:2-7", name: "내가 있는 칸", after: (game) => { game.world.watchedCells = [{ x: 2, y: 7 }]; tutorialUseJob(game, 480); }, result: "내 주변은 원래 지도에 보입니다. 내가 가지 않을 곳을 고르세요." },
        ],
      },
      {
        app: "home", scene: (game) => { citizenTutorialScene(game); game.world.watchedCells = [{ x: 3, y: 3 }]; game.jobClientReadyAt = Date.now() + 480_000; },
        say: "감시하던 칸에서 사건이 났습니다. 그때 그 칸에는 이진우만 있었습니다.",
        ask: "이제 무엇을 할까요?",
        picks: [
          { text: "채팅으로 알리고 투표를 제안한다", ok: true, result: "다른 사람도 지도에서 함께 본 단서라 믿기 쉽습니다. 언제 어디였는지 말해 주세요." },
          { text: "다른 칸도 감시하며 기다린다", result: "기다리는 동안 다른 사람이 당할 수 있습니다. 알아낸 것은 바로 알리세요." },
        ],
      },
    ],
    done: { points: ["시민: 고른 칸에 있는 사람이 모두에게 계속 보입니다.", "마피아: 고른 칸에 있는 사람의 위치가 시민에게 안 보입니다."], note: "8분마다 한 칸씩 늘릴 수 있습니다. 정전 중에는 볼 수 없습니다. 쓰면 SNS에 내가 있던 장소가 올라옵니다." },
  },
  illusionist: {
    name: "환술사", about: "다른 곳에 있는 것처럼 보이게 합니다",
    steps: [
      {
        app: "map", scene: (game) => { illusionTutorialScene(game); tutorialPickPoint(); },
        say: "마피아는 위치 기록을 보고 시민을 찾아옵니다. 환술사는 다음 위치 기록에 [가짜 위치]를 남깁니다.",
        ask: "가짜 위치를 어디에 남길까요?",
        picks: [
          { on: '.map-facility-marker[data-facility-id="power"]', name: "먼 전력 관리소", ok: true, after: (game) => illusionTutorialUsed(game, "power"), result: "다음 위치 기록에는 내가 전력 관리소에 있는 것으로 보입니다. 마피아는 엉뚱한 곳으로 갑니다." },
          { on: '.map-facility-marker[data-facility-id="water"]', name: "가까운 상수도 관리소", after: (game) => illusionTutorialUsed(game, "water"), result: "내 자리와 가까워서 마피아가 오면 바로 들킵니다. 먼 곳을 고르세요." },
        ],
      },
      {
        app: "home", scene: (game) => { illusionTutorialScene(game); illusionTutorialUsed(game, "power"); },
        say: "가짜 위치가 한 번 기록됐습니다.",
        ask: "그다음 기록에는 어디에 있는 것으로 보일까요?",
        picks: [
          { text: "계속 가짜 위치", result: "가짜는 한 번만 보입니다. 다음 기록부터는 진짜 위치가 다시 보입니다." },
          { text: "내가 있는 진짜 위치", ok: true, result: "그래서 가짜가 보이는 동안 다른 곳으로 옮겨 두면 좋습니다." },
        ],
      },
    ],
    done: { points: ["다음 위치 기록 한 번만 가짜 위치가 보입니다.", "가까이 있는 사람은 속지 않습니다."], note: "마피아라면 사건 장소에서 먼 곳을 고르세요. 6분마다 쓸 수 있고, SNS에는 아무것도 올라오지 않습니다." },
  },
  usermon_master: {
    name: "유저몬 마스터", about: "사람을 모아 두었다가 곁으로 부릅니다",
    steps: [
      {
        app: "home", scene: (game) => { citizenTutorialScene(game); tutorialPing(game, "player", { x: 1500, y: 3900 }); state.skillMenuOpen = true; },
        say: "스킬 버튼을 눌러 목록을 열었습니다. 유저몬 마스터는 500m 안의 사람을 [모을] 수 있습니다.",
        ask: "근처의 사람을 모아 볼까요?",
        picks: [
          { on: '#skillMenu [data-skill-option="collect"]', name: "가까운 사람 모으기", ok: true, after: (game) => { game.collection = [{ key: "first", place: "강남구 도곡동 04-08", nickname: "하린" }]; game.collectClientReadyAt = Date.now() + 90_000; }, result: "하린이 목록에 생겼습니다. 이름을 누르면 언제든 내 근처로 부를 수 있습니다." },
        ],
      },
      {
        ...TUTORIAL_MAFIA_STEP, app: "home", scene: (game) => { usermonTutorialScene(game); state.skillMenuOpen = true; },
        say: "이번에는 [마피아]입니다. 윤서는 재민과 함께 있고, 민준은 혼자 있습니다. 모은 사람을 [내 곁으로] 부를 수 있습니다.",
        ask: "누구를 부를까요?",
        picks: [
          { on: '#skillMenu [data-skill-key="민준"]', name: "혼자 있는 민준", ok: true, app: "players", after: (game) => usermonTutorialSummon(game, "민준"), result: "민준이 내 근처로 왔습니다. 옆에 아무도 없어서 사라진 것을 본 사람도 없습니다." },
          { on: '#skillMenu [data-skill-key="윤서"]', name: "재민과 함께 있는 윤서", after: (game) => usermonTutorialSummon(game, "윤서"), result: "옆에 있던 재민이 윤서가 갑자기 사라진 것을 바로 알아챕니다. 혼자 있는 사람을 부르세요." },
        ],
      },
    ],
    done: { points: ["사람 모으기: 500m 안의 사람을 모두 모읍니다. 1분 30초마다 할 수 있습니다.", "곁으로 부르기: 모은 사람 한 명이 내 근처로 옵니다. 4분마다 할 수 있습니다."], note: "시민이라면 의심스러운 사람을 다른 시민에게서 떼어 놓을 때 쓰세요. 알림은 불려 온 사람에게만 갑니다." },
  },
  stage_fighter: {
    name: "공연무술 달인", about: "비급을 모아 세 가지 무술을 씁니다",
    steps: [
      {
        app: "map", scene: stageTutorialScene,
        say: "주황색 책은 [비급]입니다. 나에게만 보입니다. 그 자리에 가면 저절로 얻습니다.",
        ask: "어느 비급부터 얻을까요?",
        picks: [
          { on: '.map-move-pin[data-move-id="move-near"]', name: "가까운 비급", ok: true, after: (game) => { tutorialMoveMe(game, { x: 1600, y: 3350 }); game.world.moves.shift(); game.moveCounts.flash = 1; }, result: "산셴부를 얻었습니다. 바로 쓰지 않고 모아 두었다가 원할 때 쓸 수 있습니다." },
          { on: '.map-move-pin[data-move-id="move-far"]', name: "먼 비급", result: "멀리 다녀오는 동안 마피아를 만날 수 있습니다. 가까운 것부터 얻으세요." },
        ],
      },
      {
        app: "home", scene: (game) => { citizenTutorialApproach(game); game.moveCounts = { flash: 1, kick: 0, stomp: 1 }; state.skillMenuOpen = true; },
        say: "마피아가 다가옵니다. 산셴부와 룽둥쾅을 하나씩 가지고 있습니다.",
        ask: "무엇을 쓸까요?",
        picks: [
          { on: '#skillMenu [data-skill-option="flash"]', name: "산셴부", ok: true, app: "map", after: () => { state.skillMenuOpen = false; state.jobPick = { option: "flash", targetId: "", facilityId: "", cells: [], point: null }; }, result: "지도가 열렸습니다. 원 안에서 먼 곳을 누르고 [적용]을 누르면 바로 그곳으로 갑니다." },
          { on: '#skillMenu [data-skill-option="stomp"]', name: "룽둥쾅", after: (game) => { tutorialSeal(game, [1, 6], [4, 8]); game.moveCounts.stomp = 0; }, result: "어느 칸이 봉쇄될지는 알 수 없습니다. 이번에는 마피아가 있는 칸을 비껴갔습니다. 급할 때는 확실한 것을 쓰세요." },
        ],
      },
    ],
    done: { points: ["산셴부: 원 안에서 고른 곳으로 순간이동합니다.", "랑쓰티치오: 가까운 한 사람을 멀리 날려 보냅니다.", "룽둥쾅: 가까운 2칸을 30초 동안 봉쇄합니다."], note: "비급은 6분마다 하나씩 나타납니다. 쓰면 SNS에 내가 있던 장소가 올라옵니다." },
  },
  pirate: {
    name: "해적", about: "골드를 줍고 남의 코인을 빼앗습니다",
    steps: [
      {
        app: "map", scene: goldTutorialScene,
        say: "노란 동전은 [골드]입니다. 해적이 있는 판에는 모두에게 보이는 골드가 4개 떨어져 있습니다. 가면 저절로 코인이 됩니다.",
        ask: "어느 골드부터 주울까요?",
        picks: [
          { on: '.map-gold-pin[data-gold-id="gold-near"]', name: "가까운 골드", ok: true, after: (game) => { tutorialMoveMe(game, { x: 1600, y: 3350 }); game.world.golds.shift(); game.coins = 1; }, result: "코인 1개를 얻었습니다. 다른 사람도 골드를 노리므로 가까운 것부터 빨리 주우세요." },
          { on: '.map-gold-pin[data-gold-id="gold-far"]', name: "먼 골드", result: "멀리 다녀오는 동안 다른 사람이 먼저 주울 수 있습니다. 가까운 것부터 주우세요." },
        ],
      },
      {
        app: "home", scene: (game) => { citizenTutorialScene(game); tutorialPing(game, "player", { x: 1400, y: 3850 }); },
        say: "골드를 주운 사람이 곁을 지나갑니다. 해적은 [250m 안]에 있는 한 사람의 코인을 빼앗을 수 있습니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "#openMap", name: "지도", app: "map", result: "그 골드는 이미 없습니다. 지금은 스킬 버튼으로 코인을 빼앗으세요." },
          { on: "skill", name: "코인 빼앗기", ok: true, after: (game) => { game.coins = 1; tutorialUseJob(game, 60, "해적이 코인을 빼앗았습니다."); }, result: "코인 1개를 빼앗았습니다. 누구의 코인인지는 나오지 않습니다." },
        ],
      },
      {
        app: "map", scene: coinTutorialScene,
        say: "코인 1개는 시설 한 곳의 성장을 [5번] 한 것과 같습니다. 빠른 행동의 [코인 쓰기]를 누르면 이렇게 지도가 열립니다.",
        ask: "어디에 쓸까요?",
        picks: [
          { on: '.map-facility-marker[data-facility-id="garage"]', name: "정비소", ok: true, after: (game) => coinTutorialUsed(game, { tires: 5 }), result: "버스가 훨씬 빨라졌습니다. 달아나거나 쫓아갈 때 좋습니다." },
          { on: '.map-facility-marker[data-facility-id="church"]', name: "교회", ok: true, after: (game) => coinTutorialUsed(game, { recordMs: 35_000 }), result: "내 위치 기록이 훨씬 자주 남습니다. 의심받을 때 결백을 보여 주기 좋습니다." },
          { on: '.map-facility-marker[data-facility-id="restaurant"]', name: "식당", ok: true, after: (game) => coinTutorialUsed(game, { soup: 5 }), result: "나를 암살한 마피아에게 피가 더 많이 묻습니다. 친구들이 범인을 찾기 쉬워집니다." },
        ],
      },
    ],
    done: { points: ["골드가 있는 곳에 가면 코인이 됩니다.", "250m 안에 있는 사람의 코인을 빼앗습니다.", "코인은 정비소, 식당, 교회 가운데 한 곳에 씁니다."], note: "빼앗기는 1분마다 할 수 있습니다. 쓰면 SNS에 내가 있던 장소가 올라옵니다." },
  },
  trader: {
    name: "무역 사장", about: "골드를 모아 믿는 사람에게 코인을 보냅니다",
    steps: [
      {
        app: "map", scene: goldTutorialScene,
        say: "노란 동전은 [골드]입니다. 무역 사장에게는 나만 보이는 골드가 12개 있습니다. 가면 저절로 코인이 됩니다.",
        ask: "어느 골드부터 주울까요?",
        picks: [
          { on: '.map-gold-pin[data-gold-id="gold-near"]', name: "가까운 골드", ok: true, after: (game) => { tutorialMoveMe(game, { x: 1600, y: 3350 }); game.world.golds.shift(); game.coins = 1; }, result: "코인 1개를 얻었습니다. 코인이 생기면 스킬 버튼이 [코인 보내기]로 바뀝니다." },
          { on: '.map-gold-pin[data-gold-id="gold-far"]', name: "먼 골드", result: "멀리 다녀오는 동안 마피아를 만날 수 있습니다. 가까운 것부터 주우세요." },
        ],
      },
      {
        app: "players", scene: (game) => { citizenTutorialAsked(game); game.coins = 1; },
        say: "코인을 받은 사람은 시설 한 곳을 크게 키웁니다. 사건 때 이진우는 역삼동에 있었는데 대치동에 있었다고 말했습니다.",
        ask: "누구에게 코인을 보낼까요?",
        picks: [
          { on: '[data-job-target="하린"]', name: "하린", ok: true, after: (game) => { game.coins = 0; tutorialUseJob(game, 120); }, result: "기록이 깨끗한 하린이 강해졌습니다. 믿을 수 있는 시민이 많아질수록 이기기 쉽습니다." },
          { on: '[data-job-target="이진우"]', name: "이진우", result: "거짓말을 한 사람에게 주면 마피아를 도와주게 됩니다. 기록과 말이 맞는 사람에게 보내세요." },
        ],
      },
      {
        app: "map", scene: coinTutorialScene,
        say: "코인 1개는 시설 한 곳의 성장을 [5번] 한 것과 같습니다. 빠른 행동의 [코인 쓰기]를 누르면 이렇게 지도가 열립니다.",
        ask: "어디에 쓸까요?",
        picks: [
          { on: '.map-facility-marker[data-facility-id="garage"]', name: "정비소", ok: true, after: (game) => coinTutorialUsed(game, { tires: 5 }), result: "버스가 훨씬 빨라졌습니다. 달아나거나 쫓아갈 때 좋습니다." },
          { on: '.map-facility-marker[data-facility-id="church"]', name: "교회", ok: true, after: (game) => coinTutorialUsed(game, { recordMs: 35_000 }), result: "내 위치 기록이 훨씬 자주 남습니다. 의심받을 때 결백을 보여 주기 좋습니다." },
          { on: '.map-facility-marker[data-facility-id="restaurant"]', name: "식당", ok: true, after: (game) => coinTutorialUsed(game, { soup: 5 }), result: "나를 암살한 마피아에게 피가 더 많이 묻습니다. 친구들이 범인을 찾기 쉬워집니다." },
        ],
      },
    ],
    done: { points: ["나만 보이는 골드를 주워 코인을 모읍니다.", "2분마다 한 사람에게 코인을 보냅니다.", "내가 가진 코인은 직접 쓸 수도 있습니다."], note: "마피아라면 시민에게 코인을 주고 믿음을 살 수 있습니다. 마피아는 코인을 정비소에만 쓸 수 있습니다." },
  },
  astronaut: {
    name: "우주인", about: "우주정거장에서 잠시 쉽니다",
    steps: [
      {
        app: "home", scene: citizenTutorialApproach,
        say: "마피아가 다가옵니다. 우주인은 한 게임에 [딱 한 번] 지도를 벗어나 우주정거장으로 갈 수 있습니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "skill", name: "우주정거장으로", ok: true, after: (game) => { game.nearbyPings = []; game.stationClientUntil = Date.now() + 180_000; tutorialUseJob(game, 0); }, result: "우주정거장에 왔습니다. 최대 3분 동안 아무도 나를 찾거나 암살할 수 없습니다." },
          { on: "#openMap", name: "지도", app: "map", result: "버스를 타기에는 마피아가 너무 가깝습니다. 이럴 때 쓰려고 아껴 둔 능력입니다." },
        ],
      },
      {
        app: "chat", scene: (game) => { citizenTutorialAsked(game); game.stationClientUntil = Date.now() + 160_000; },
        say: "우주정거장에서는 [채팅과 투표]만 할 수 있습니다. 스킬 버튼을 다시 누르면 일찍 돌아옵니다.",
        ask: "돌아오면 어디에 있을까요?",
        picks: [
          { text: "떠났던 그 자리", ok: true, result: "그래서 마피아가 떠났을 때쯤 돌아오는 것이 좋습니다. 돌아오면 바로 사람들 곁으로 가세요." },
          { text: "가고 싶은 곳 어디든", result: "순간이동은 아닙니다. 떠났던 자리로 돌아오니, 돌아온 다음에 어디로 갈지 생각해 두세요." },
        ],
      },
    ],
    done: { points: ["한 게임에 한 번, 최대 3분 동안 숨을 수 있습니다.", "그동안 채팅과 투표만 할 수 있습니다.", "떠났던 자리로 돌아옵니다."], note: "마피아라면 암살한 뒤 의심을 피할 때 쓸 수 있습니다. 하지만 사라진 것을 누군가 알아챌 수 있습니다." },
  },
  streamer: {
    name: "스트리머", about: "내 주위를 모두에게 보여 줍니다",
    steps: [
      {
        app: "home", scene: citizenTutorialScene,
        say: "스트리머는 2분 동안 방송합니다. 그동안 내 위치와 내 주위 250m에 보이는 핀을 [모두가] 봅니다.",
        ask: "언제 켜면 가장 좋을까요?",
        picks: [
          { text: "마피아가 다가왔을 때", ok: true, result: "모두의 지도에 빨간 핀이 보입니다. 마피아는 암살하기 어려워집니다." },
          { text: "멀리 혼자 있을 때", result: "보여 줄 것이 없고, 내가 혼자 있다는 것만 알려 주게 됩니다." },
        ],
      },
      {
        app: "home", scene: citizenTutorialApproach,
        say: "마피아가 다가왔습니다. 지금입니다.",
        ask: "무엇을 누를까요?",
        picks: [
          { on: "skill", name: "방송 시작", ok: true, app: "chat", after: (game) => { game.broadcastClientUntil = Date.now() + 120_000; tutorialUseJob(game, 420, "스트리머가 방송을 시작했습니다."); tutorialSay(game, "하린", "방송에 빨간 핀이 보여요!"); tutorialSay(game, "재민", "그 옆 기록은 이진우님인데요?"); }, result: "모두가 함께 봅니다. 그때 위치 기록이 빨간 핀과 가까운 사람이 마피아입니다." },
          { on: "#openMap", name: "지도", app: "map", result: "달아나도 되지만, 방송을 켜면 마피아가 누구인지 모두가 함께 찾을 수 있습니다." },
        ],
      },
    ],
    done: { points: ["2분 동안 내 위치와 주위의 핀을 모두가 봅니다.", "7분마다 쓸 수 있습니다."], note: "정전이면 방송도 보이지 않습니다. 마피아라면 결백한 척할 때 쓸 수 있습니다." },
  },
};
for (const [job, course] of Object.entries(TUTORIAL_JOBS)) {
  TUTORIAL_COURSES[`job-${job}`] = { ...TUTORIAL_CITIZEN_JOB, ...course, job, title: `직업 · ${course.name}`, done: { title: `${course.name} 배우기 끝!`, ...course.done } };
}

/* ---------- 진행 ---------- */

// 배우는 화면은 어디서 열든 인물이 말로 설명한다. 글과 꾸밈은 처음 열 때 받고(story-mode.js 의 loadStory), 못 받으면 글만 보인다.
const storyWorld = () => kidsMode() ? null : globalThis.STORY?.WORLDS[uiStyle()] || null;
const lessonSteps = (course = TUTORIAL_COURSES[tutorial.course]) => tutorial.story?.steps ? tutorial.story.steps.map((index) => course.steps[index]) : course.steps;
// 이야기 글은 말투까지 맞춰 써 두었으므로 이름만 그 세계의 것으로 바꾼다.
function storyText(text) {
  const values = String(text || "").split("|"), value = values[Math.max(0, ["ko", "en", "ja"].indexOf(LANG.code))] || values[0];
  return value.split(/(\[[^\]]+\])/).map((part, index) => index % 2 ? `<b>${esc(WORLD.names(part.slice(1, -1)))}</b>` : esc(WORLD.names(part))).join("");
}

function openTutorialPicker() {
  // 직업 연습은 직업 도감에서 시작하므로 도감의 그 직업으로 돌아간다.
  const job = state.tutorialMode && TUTORIAL_COURSES[tutorial.course].job;
  if (state.tutorialMode) stopTutorialRun();
  closeGameActionPicker();
  if (job) { showScreen("homeScreen"); openCodex(job); return; }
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
    const mark = button.querySelector(".tutorial-course-mark");
    if (mark) mark.textContent = done.has(course) ? "✓ 해 봤어요" : course === "citizen" ? "처음이면 여기부터" : "";
  }
}
// story 는 스토리 모드에서 열었을 때 넘어온다: { steps: 배울 문제의 번호, done: 다 배운 뒤 할 일 }
function startTutorial(course, story = null) {
  if (!TUTORIAL_COURSES[course]) return;
  if (!kidsMode() && !globalThis.STORY) loadStory().then(() => { if (state.tutorialMode && !kids.lesson && tutorial.pick < 0) renderTutorial(); }).catch(() => {});
  if (!state.tutorialMode) tutorial.previous = { room: state.room, game: state.game, selectedPlayerId: state.selectedPlayerId, jobPick: state.jobPick, skillPick: state.skillPick, skillMenuOpen: false, mapCamera: state.mapCamera, socialMapPins: state.socialMapPins, hiddenPlayerLocationIds: state.hiddenPlayerLocationIds, quickActionsOpen: state.quickActionsOpen };
  Object.assign(tutorial, { course, story, index: 0, pick: -1, place: "", told: "", tried: new Set(), visited: new Set(), incidentAt: Math.floor(Date.now() / 60_000) * 60_000 - 60_000 });
  state.tutorialMode = true;
  clearInterval(tutorial.clock);
  tutorial.clock = setInterval(tickTutorial, 250);
  state.room = { id: "PRACTICE", name: "튜토리얼", hostId: state.userId, online: true, gameActive: true };
  state.gameActionNavigation = null;
  state.selectedMapTransitDestination = null;
  state.mapCamera = { scale: 1, x: 0, y: 0 };
  state.socialMapPins = new Set();
  state.hiddenPlayerLocationIds = new Set();
  if (kidsMode()) { startKidsLesson(course); return; }
  document.body.classList.add("tutorial-active");
  $("tutorialGuide").classList.remove("hidden");
  renderTutorial();
  showScreen("gameScreen");
  layoutTutorial();
}
// 연습에서는 화면이 멈춰 있지만 틱택토의 남은 시간은 줄어든다. 다 지나면 처음부터 다시 센다.
function tickTutorial() {
  const match = state.game?.ticTacToe;
  if (!match || match.result) return;
  if (match.clientTurnEndsAt <= Date.now()) match.clientTurnEndsAt = Date.now() + 35_000;
  renderTicTacToe();
}
function stopTutorialRun() {
  state.tutorialMode = false;
  kids.lesson = null;
  clearInterval(tutorial.clock);
  clearTimeout(tutorial.tellTimer);
  document.body.classList.remove("tutorial-active", "tutorial-actions", "tutorial-slim");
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
// 온라인 방에 들어간 채 연습할 때: 방 소식은 연습이 끝난 뒤 반영하고, 게임이 시작되거나 랭킹전이 잡히면 연습을 끝내고 들어간다.
function holdTutorialSnapshot(snapshot) {
  if (snapshot.room?.prep || (snapshot.game && !snapshot.game.ended)) {
    tutorial.heldSnapshot = null;
    leaveTutorial();
    return false;
  }
  tutorial.heldSnapshot = snapshot;
  return true;
}

function currentTutorialStep() {
  const course = TUTORIAL_COURSES[tutorial.course];
  if (!course.places) return lessonSteps(course)[tutorial.index] || null;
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
    playSfx(pick.ok ? "turn" : "error");
  }
  renderTutorial();
}
function finishStoryLesson() {
  const { done } = tutorial.story;
  leaveTutorial();
  done();
}
// 스토리에서 배우던 중에 닫으면 이야기 지도로 돌아간다.
function closeTutorialLesson() {
  if (!tutorial.story) { openTutorialPicker(); return; }
  leaveTutorial();
  void openStoryMode();
}
function moveTutorial(action) {
  const course = TUTORIAL_COURSES[tutorial.course];
  if (action === "retry") tutorial.pick = -1;
  else if (action === "hear") tutorial.told = "";
  else if (action === "next" || action === "back") {
    if (course.places) tutorial.place = "";
    else tutorial.index = Math.max(0, Math.min(lessonSteps(course).length, tutorial.index + (action === "next" ? 1 : -1)));
    tutorial.pick = -1;
    tutorial.tried = new Set();
    if (action === "next" && (course.places ? tutorial.visited.size === Object.keys(course.places).length : tutorial.index === lessonSteps(course).length)) markTutorialDone(tutorial.course);
    // 이야기에서 문제 몇 개만 배우러 왔으면 정리 없이 바로 이야기로 돌아간다.
    if (tutorial.story?.steps && tutorial.index === lessonSteps(course).length) { finishStoryLesson(); return; }
  } else if (action === "story") { finishStoryLesson(); return; }
  else if (action === "list") { openTutorialPicker(); return; }
  else if (action === "play") { leaveTutorial(); $("onlineMatchButton").click(); return; }
  else if (TUTORIAL_COURSES[action]) { startTutorial(action); return; }
  renderTutorial();
}

/* ---------- 그리기 ---------- */

function tutorialText(text) {
  const time = new Date(tutorial.incidentAt).toLocaleTimeString(LANG.locale, { hour: "2-digit", minute: "2-digit" });
  return esc(LANG.t(text).replaceAll("{time}", time)).replace(/\[([^\]]+)\]/g, "<b>$1</b>");
}
// 이야기 화면에서 하는 말. 안내역은 그 세계의 말투로, 친구는 자기 성격대로 말한다.
const tellHtml = (words) => esc(words.replaceAll("{time}", new Date(tutorial.incidentAt).toLocaleTimeString(LANG.locale, { hour: "2-digit", minute: "2-digit" }))).replace(/\[([^\]]+)\]/g, "<b>$1</b>");
const friendSays = (text, person) => tellHtml(WORLD.say(LANG.t(text), person.type === "kind" ? "kind" : "casual"));
function renderTutorial() {
  const course = TUTORIAL_COURSES[tutorial.course];
  const finished = Boolean(course.steps && tutorial.index >= lessonSteps(course).length);
  const step = finished ? lessonSteps(course).at(-1) : currentTutorialStep();
  const pick = finished ? step.picks.find((item) => item.ok) : step.picks[tutorial.pick];
  state.selectedPlayerId = null;
  state.jobPick = null;
  state.skillMenuOpen = false;
  // 사람이나 글을 고르는 문제는 스킬 버튼을 이미 누른 모습으로 시작한다.
  const targets = step.picks.map((item) => item.on || "").join();
  state.skillPick = targets.includes("data-job-target") ? "person" : targets.includes("data-possess-body") ? "possess" : targets.includes("data-delete-social-post") ? "post" : "";
  state.game = createTutorialGame(step.role || course.role, step.names || course.names, step.own || course.own, course.job);
  step.scene(state.game);
  pick?.after?.(state.game);
  minimizePhoneAppWindows();
  const app = pick?.app || step.app;
  // actions 는 바탕 화면에 빠른 행동 창만 열린 모습이다. 다른 문제에서는 안내창과 겹치지 않게 닫아 둔다.
  state.quickActionsOpen = app === "actions";
  document.body.classList.toggle("tutorial-actions", state.quickActionsOpen);
  if (!["home", "actions"].includes(app) && !state.game.ended) setPhoneView(app);
  renderGame();
  renderTutorialGuide(course, step, finished ? null : pick, finished);
  layoutTutorial();
  tellTutorial(course, step, finished ? null : pick, finished);
}
// 설명과 대화는 게임 화면 위에 띄우지 않고 전용 이야기 화면(story-mode.js 의 playScene)에서 한다. 게임 화면에는 할 일 한 줄만 남는다.
const tellsLesson = () => Boolean(storyWorld()) && !kids.lesson;
function tellTutorial(course, step, pick, finished) {
  clearTimeout(tutorial.tellTimer);
  if (!tellsLesson()) return;
  const world = uiStyle(), [friend] = storyFriends(world), lines = [];
  const key = finished ? "end" : pick ? `pick-${tutorial.index}-${tutorial.place}-${tutorial.pick}` : step.tour && tutorial.visited.size !== Object.keys(course.places).length ? "tour" : `step-${tutorial.index}-${tutorial.place}`;
  if (!pick && tutorial.told === key) return;
  if (!pick) tutorial.told = key;
  if (pick) wayBeat(pick.ok, tutorialFilled(course, pick) - 1);
  let after = null;
  if (finished) {
    const points = [...(TUTORIAL_NO_SKILL_BUTTON.includes(course.job || "") ? [] : ["화면 아래의 스킬 버튼을 누르면 능력을 씁니다."]), ...course.done.points];
    lines.push({ who: friend.id, mood: "happy", html: lessonWord("done"), note: "♪", card: `<ol class="lesson-points">${points.map((point) => `<li>${esc(point)}</li>`).join("")}</ol>` });
    if (course.done.note) lines.push({ who: "guide", html: tellHtml(WORLD.t(LANG.t(course.done.note))) });
    if (tutorial.story) after = finishStoryLesson;
  } else if (pick) {
    if (pick.text) lines.push({ who: storyHero(world).id, mood: pick.ok ? "firm" : "normal", html: tellHtml(WORLD.names(LANG.t(pick.text))) });
    lines.push({ who: friend.id, mood: pick.ok ? "happy" : "worry", note: pick.ok ? "♪" : "…", html: `${step.picks.length === 1 ? "" : `${lessonWord(pick.ok ? "ok" : "no")} `}${friendSays(pick.result, friend)}` });
    after = () => moveTutorial(pick.ok ? "next" : "retry");
  } else {
    const told = tutorialTold(course, step);
    lines.push({ who: "guide", html: told ? storyText(told) : tellHtml(WORLD.t(LANG.t(step.say))), card: tutorial.place ? placeCard(tutorial.place) : "" }, { who: friend.id, mood: "think", note: "?", html: friendSays(step.ask, friend) });
  }
  // 고른 결과는 바뀐 게임 화면을 잠깐 보여 준 다음 이야기한다.
  tutorial.tellTimer = setTimeout(() => {
    if (!state.tutorialMode) return;
    story.world = world;
    playScene(lines, () => { closeScene(); if (after) after(); else layoutTutorial(); });
  }, pick ? FX.still ? 900 : pick.ok ? 1_650 : 1_250 : 0);
}
// 스킬 버튼이 없거나, 버튼 설명을 따로 적은 직업. 빈 글은 직업 편이 아닌 연습이다.
const TUTORIAL_NO_SKILL_BUTTON = ["", "civilian", "racer", "politician", "social_admin", "herbalist"];
// 말 한마디. 안내역과 친구는 왼쪽, 나는 오른쪽에 얼굴과 함께 나온다. 이야기를 아직 못 받았으면 글만 보인다.
function lessonLine(who, html, { raw = false, mood = "normal" } = {}) {
  const world = storyWorld(), style = uiStyle();
  if (!world) return who === "me" ? "" : `<p class="tutorial-say">${html}</p>`;
  const person = who === "guide" ? null : who === "me" ? storyHero(style) : storyFriends(style)[0];
  const face = person ? CAST.portrait(person.name[0], style, mood) : `./assets/themes/${style}-guide.svg`;
  return `<div class="lesson-line is-${who}"><img src="${face}" alt="" width="56" height="56" /><div><b data-raw>${person ? esc(person.name[storyLang()]) : storyText(world.guide)}</b><p${raw ? " data-raw" : ""}>${html}</p></div></div>`;
}
const lessonWord = (key) => storyWorld() ? storyText(STORY.REACT[key][storyFriends(uiStyle())[0].type]) : "";
// 그 세계의 안내역이 하는 말. 시설은 세계마다 다른 곳이라 소개도 다르다.
const tutorialTold = (course, step) => !storyWorld() ? "" : tutorial.place ? STORY.PLACES[uiStyle()][tutorial.place] : storyWorld()[tutorial.course]?.clue?.[course.steps?.indexOf(step)];
const tutorialFilled = (course, pick) => course.places ? tutorial.visited.size : tutorial.index + (pick?.ok ? 1 : 0);
function renderTutorialGuide(course, step, pick, finished) {
  const steps = lessonSteps(course), total = course.places ? Object.keys(course.places).length : steps.length;
  const filled = tutorialFilled(course, pick), inStory = Boolean(tutorial.story);
  $("tutorialGuide").classList.toggle("finished", finished);
  const slim = tellsLesson();
  $("tutorialGuide").classList.toggle("is-slim", slim);
  document.body.classList.toggle("tutorial-slim", slim);
  $("tutorialGuideTitle").textContent = course.title;
  $("tutorialProgress").classList.toggle("way", slim);
  if (slim) [$("tutorialProgress"), $("talkWay")].forEach((track) => drawWay(track, total, filled));
  else { delete $("tutorialProgress").dataset.way; $("tutorialProgress").innerHTML = Array.from({ length: total }, (_, index) => `<i class="${index < filled ? "on" : ""}"></i>`).join(""); }
  $("tutorialProgress").setAttribute("aria-label", `${total}개 중 ${Math.min(filled, total)}개 마침`);
  const actions = [];
  const action = (id, label, primary = false) => actions.push(`<button type="button" class="${primary ? "primary-button" : "secondary-button"}" data-tutorial-move="${id}">${label}</button>`);
  let body;
  if (slim) {
    const choices = step.picks.map((item, index) => `<button type="button" class="tutorial-choice" data-tutorial-pick="${index}">${esc(item.text)}</button>`).join("");
    body = finished ? `<p class="tutorial-ask">${esc(course.done.title)}</p>` : pick ? `<p class="tutorial-ask tutorial-stamp ${pick.ok ? "ok" : "no"}">${esc(pick.text || pick.name)}</p>`
      : `<p class="tutorial-ask">${tutorialText(step.ask)}</p>${step.picks.some((item) => item.on) ? '<p class="tutorial-tap" id="tutorialTap">빛나는 곳을 눌러 보세요.</p>' : `<div class="tutorial-choices">${choices}</div>`}`;
    if (finished) {
      const jobs = Object.keys(TUTORIAL_JOBS), nextJob = course.job && jobs[jobs.indexOf(course.job) + 1];
      if (!inStory) { action("list", course.job ? "직업 도감으로" : "목록으로", !nextJob); if (nextJob) action(`job-${nextJob}`, `다음 직업: ${TUTORIAL_JOBS[nextJob].name}`, true); }
    } else if (!pick) {
      action("hear", "설명 다시 듣기");
      if (step.tour && (tutorial.visited.size || inStory)) action(inStory ? "story" : "list", tutorial.visited.size === total ? "마치기" : "그만 보기", tutorial.visited.size === total);
    }
  } else if (finished) {
    const points = [...(TUTORIAL_NO_SKILL_BUTTON.includes(course.job || "") ? [] : ["화면 아래의 스킬 버튼을 누르면 능력을 씁니다."]), ...course.done.points];
    body = `${lessonLine("friend", lessonWord("done") || esc(course.done.title), { raw: true, mood: "happy" })}<ol class="tutorial-points">${points.map((point) => `<li>${esc(point)}</li>`).join("")}</ol>${course.done.note ? lessonLine("guide", esc(course.done.note)) : ""}`;
    if (inStory) action("story", "다음", true);
    else {
      const jobs = Object.keys(TUTORIAL_JOBS), nextJob = course.job && jobs[jobs.indexOf(course.job) + 1];
      action("list", course.job ? "직업 도감으로" : "목록으로", !nextJob);
      if (nextJob) action(`job-${nextJob}`, `다음 직업: ${TUTORIAL_JOBS[nextJob].name}`, true);
    }
  } else if (pick) {
    // 내가 고른 것은 내 말이 되고, 친구가 그 결과를 말해 준다.
    body = `${lessonLine("me", esc(pick.text || pick.name))}<div class="tutorial-result ${pick.ok ? "ok" : "no"}">${lessonLine("friend", `${step.picks.length === 1 ? "" : `<em data-raw>${lessonWord(pick.ok ? "ok" : "no") || (pick.ok ? "잘 골랐습니다" : "아쉽습니다")}</em> `}${tutorialText(pick.result)}`, { mood: pick.ok ? "smile" : "worry" })}</div>`;
    if (!pick.ok) action("retry", "다시 고르기", true);
    else {
      if (tutorial.tried.size < step.picks.length) action("retry", "다른 것도 골라 보기");
      action("next", course.places ? "지도로" : tutorial.index === total - 1 ? "마치기" : "다음", true);
    }
  } else {
    const onScreen = step.picks.some((item) => item.on);
    const choices = step.picks.map((item, index) => `<button type="button" class="tutorial-choice" data-tutorial-pick="${index}">${esc(item.text)}${tutorial.tried.has(index) ? "<small>골라 봄</small>" : ""}</button>`).join("");
    const told = tutorialTold(course, step);
    body = `${lessonLine("guide", told ? storyText(told) : tutorialText(step.say), { raw: Boolean(told) })}${lessonLine("friend", tutorialText(step.ask), { mood: "think" })}${onScreen
      ? `<p class="tutorial-tap" id="tutorialTap">${step.picks.length === 1 ? "초록 테두리를 눌러 보세요." : "초록 테두리 중 하나를 눌러 보세요."}</p>`
      : `<div class="tutorial-choices">${choices}</div>`}`;
    if (step.tour) action(inStory ? "story" : "list", tutorial.visited.size === total ? "마치기" : tutorial.visited.size || inStory ? "그만 보기" : "목록으로", tutorial.visited.size === total);
    else if (tutorial.place || tutorial.index > 0) action("back", course.places ? "지도로" : "이전");
  }
  $("tutorialGuideBody").innerHTML = body;
  $("tutorialGuideActions").innerHTML = actions.join("");
  $("tutorialGuideBody").scrollTop = 0;
  $("tutorialGuide").focus({ preventScroll: true });
}

// 안내창이 차지한 높이만큼 게임 창을 비켜 준다(좁은 화면에서는 안내창이 아래에 붙는다).
function layoutTutorial() {
  if (!state.tutorialMode || kids.lesson) return;
  document.documentElement.style.setProperty("--tutorial-guide-height", `${Math.ceil($("tutorialGuide").getBoundingClientRect().height)}px`);
  document.querySelectorAll("#gameScreen .phone-app:not(.hidden)").forEach((app) => {
    // 안내 줄의 높이가 정해진 다음에 창을 그 아래로 다시 맞춘다.
    if (document.body.classList.contains("tutorial-slim") && window.innerWidth >= 900) { delete app.dataset.windowPlaced; placePhoneAppWindow(app, state.phoneView); }
    updatePhoneAppWindowScale(app);
  });
  $("gameChatFeed").scrollTop = $("gameChatFeed").scrollHeight;
  renderSkillButton();
  markTutorialTargets();
}
function tutorialPickElement(pick) {
  if (pick.on === "skill") return $("skillButton");
  const [, kind, name] = /^(row|teleport|quick|region):(.+)$/.exec(pick.on || "") || [];
  if (!kind) return pick.on ? document.querySelector(pick.on) : null;
  if (kind === "quick") return document.querySelector(`#gameQuickActionButtons [data-game-quick-action="${name}"]`);
  if (kind === "region") {
    const [x, y] = name.split("-");
    return document.querySelector(`#gangnamMap [data-map-region-x="${x}"][data-map-region-y="${y}"]`);
  }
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
// 이야기 화면에서 설명하는 동안에는 게임 화면을 누를 수 없다.
const tutorialTelling = () => Boolean(tellsLesson() && story.scene?.done);
function markTutorialTargets() {
  clearTutorialTargets();
  if (!state.tutorialMode) return;
  if (tutorial.place) document.querySelector(`.map-facility-marker[data-facility-id="${tutorial.place}"]`)?.classList.add("tutorial-spot");
  if (tutorial.pick >= 0 || tutorialTelling()) return;
  const elements = (currentTutorialStep()?.picks || []).map(tutorialPickElement).filter(Boolean);
  for (const element of elements) {
    element.classList.add("tutorial-target");
    if (!element.matches("button, label")) { element.dataset.tutorialTab = "true"; element.setAttribute("tabindex", "0"); element.setAttribute("role", "button"); }
  }
  if (elements.length && !elements[0].closest("svg")) elements[0].scrollIntoView({ block: "nearest" });
}

/* ---------- 입력 ---------- */

function tutorialPickAt(event) {
  const picks = tutorial.pick >= 0 || tutorialTelling() ? [] : currentTutorialStep()?.picks || [];
  const elements = picks.map(tutorialPickElement);
  const direct = elements.findIndex((element) => element?.contains(event.target));
  if (direct >= 0 || !event.target.closest("#gangnamMap") || !event.detail) return direct;
  // 지도의 핀은 작으므로 손가락이 조금 빗나가도 가장 가까운 핀으로 받아 준다.
  let best = -1, bestDistance = 34;
  elements.forEach((element, index) => {
    const box = (element?.matches("rect") ? element : element?.querySelector(".map-destination-hit"))?.getBoundingClientRect();
    if (!box) return;
    const distance = Math.hypot(event.clientX - box.x - box.width / 2, event.clientY - box.y - box.height / 2);
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  });
  return best;
}
function captureTutorialPointer(event) {
  if (!state.tutorialMode || kids.lesson || event.target?.closest?.("#tutorialGuide, #storyTalk")) return;
  // 연습 중에는 실제 게임 동작이 일어나지 않게 막고, 고른 것만 처리한다. 스크롤은 그대로 된다.
  event.stopImmediatePropagation();
  if (event.type === "mousedown" && event.target.closest("input, textarea, select")) event.preventDefault();
  if (event.type !== "click") return;
  event.preventDefault();
  if (event.target.closest("#exitGameButton")) { closeTutorialLesson(); return; }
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
  if (!state.tutorialMode || !$("storyTalk").classList.contains("hidden")) return;
  if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); closeTutorialLesson(); return; }
  if ((event.key === "Enter" || event.key === " ") && event.target?.dataset?.tutorialTab) { event.preventDefault(); chooseTutorial(tutorialPickAt(event)); }
}
function setupTutorial() {
  for (const type of ["pointerdown", "pointerup", "mousedown", "click", "dblclick", "wheel"]) window.addEventListener(type, captureTutorialPointer, { capture: true, passive: type === "wheel" });
  window.addEventListener("keydown", captureTutorialKeydown, true);
  window.addEventListener("resize", layoutTutorial);
  // 글꼴이 늦게 와서 줄이 늘어나도 게임 창이 안내창에 가리지 않게 다시 맞춘다.
  new ResizeObserver(layoutTutorial).observe($("tutorialGuide"));
  $("tutorialPickerClose").addEventListener("click", closeTutorialPicker);
  $("tutorialGuideClose").addEventListener("click", closeTutorialLesson);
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
