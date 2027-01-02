"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.NODE_ENV = "test";

const BotBrain = require("./bot-brain.js");
const BotEngine = require("./bot-engine.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");

function makeHarness() {
  let internals;
  createOnlineMultiplayer({ testHooks: (value) => { internals = value; } });
  const host = { id: "human_host", nickname: "테스트유저", connected: true, isBot: false, jobId: "civilian", rankingKey: "human_host" };
  const members = new Map([[host.id, host]]);
  for (const bot of BotEngine.catalog.filter((one) => one.plain)) {
    members.set(bot.id, { ...bot, botPersonality: bot.personality, isBot: true, connected: true, rankingKey: bot.id });
  }
  const room = { id: "test-room", name: "전략 테스트", hostId: host.id, members, durationMinutes: 20, mafiaCount: 1, chat: [] };
  internals.newGame(room);
  for (const player of room.game.players) player.role = "citizen";
  return { room, host, internals };
}

test("대기실에서 AUTO를 끈 참가자는 게임 시작 뒤에도 수동 조작 상태를 유지한다", () => {
  let internals;
  createOnlineMultiplayer({ testHooks: (value) => { internals = value; } });
  const host = { id: "manual_host", nickname: "수동 참가자", connected: true, isBot: false, jobId: "civilian", controlMode: "manual", rankingKey: "manual_host" };
  const bots = BotEngine.catalog.slice(0, 2).map((bot) => ({ ...bot, isBot: true, connected: true, rankingKey: bot.id }));
  const members = new Map([[host.id, host], ...bots.map((bot) => [bot.id, bot])]);
  const room = { id: "manual-mode-test", name: "수동 모드 확인", hostId: host.id, members, durationMinutes: 20, mafiaCount: 1 };

  internals.newGame(room);

  const player = room.game.players.find((item) => item.id === host.id);
  assert.equal(player.controlMode, "manual");
  assert.equal(player.assistantStatus, "직접 조작 중");
  assert.equal(player.assistantNextActionAt, 0);
  assert.equal(player.assistantPendingAction, null);
});

test("모든 성격·직업 조합이 유효한 시민 강화 계획을 만들고 마피아는 강화 대상이 아니다", () => {
  const personalities = Object.keys(BotEngine.personalities);
  const jobs = ["civilian", "impersonator", "power_worker", "agitator", "social_admin", "politician", "bus_union", "racer", "architect", "dimension_walker", "herbalist", "watcher"];
  const context = {
    remainingMs: 900_000,
    distances: { garage: 600, restaurant: 900, church: 300 },
    tireChanges: 0,
    soupBloodBonus: 4,
    locationSampleIntervalMs: 90_000,
  };
  let checked = 0;
  for (const botPersonality of personalities) {
    for (const jobId of jobs) {
      const bot = { role: "citizen", botPersonality, jobId };
      assert.ok(BotEngine.FACILITY_IDS.includes(BotEngine.chooseFacilityPlan(bot, context, () => 0.99)));
      checked += 1;
    }
  }
  assert.equal(checked, personalities.length * jobs.length);
  assert.equal(BotEngine.chooseFacilityPlan({ role: "mafia", botPersonality: "bold", jobId: "racer" }, context), null);
});

test("마피아 봇은 순간이동으로 20m 안에 들어오면 즉시 암살한다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  const mafia = game.players.find((player) => player.isBot);
  const now = Date.now();
  for (const player of game.players) {
    player.role = "citizen";
    player.alive = true;
    if (player.id !== mafia.id) player.botNextActionAt = now + 600_000;
  }
  mafia.role = "mafia";
  mafia.jobId = "civilian";
  mafia.position = { x: 500, y: 500 };
  mafia.botNextActionAt = now;
  mafia.botNextAssassinationAt = now;
  mafia.botNextSabotageAt = now + 600_000;
  mafia.teleportReadyAt = now;
  mafia.botTargetId = host.id;
  mafia.botTargetPlanExpiresAt = now + 300_000;
  const target = game.players.find((player) => player.id === host.id);
  target.position = { x: 4_500, y: 4_500 };
  game.mafiaId = mafia.id;
  game.mafiaIds = [mafia.id];

  internals.botTick(room, now);

  assert.equal(target.alive, false);
  assert.equal(mafia.teleportReadyAt, now + 360_000);
  assert.ok(game.messages.some((message) => message.system && message.text.includes(`${target.nickname}님이 암살당했습니다.`)));
});

test("레이서는 가까운 정비소를 선택하고 실제 바퀴 강화가 완료된다", () => {
  const { room, internals } = makeHarness();
  const game = room.game;
  game.facilities.garage = { id: "garage", name: "정비소", x: 100, y: 100 };
  game.facilities.restaurant = { id: "restaurant", name: "식당", x: 5_000, y: 5_000 };
  game.facilities.church = { id: "church", name: "교회", x: 5_500, y: 5_500 };
  const racer = game.players.find((player) => player.jobId === "racer");
  const now = Date.now();
  racer.position = { x: 100, y: 100 };
  racer.botUpgradeNextAt = now;
  assert.equal(internals.botFacilityPlanTick(room, racer, now), true);
  assert.equal(racer.botUpgradeTargetId, "garage");
  assert.equal(game.civicFacilityTasks.has(racer.id), true);
  internals.advanceWorld(room, now + 5_000);
  assert.equal(racer.tireChanges, 1);
  assert.equal(racer.botUpgradeTargetId, null);

  const diner = game.players.find((player) => player.isBot && player.botPersonality === "curious");
  game.facilities.restaurant = { id: "restaurant", name: "식당", x: 300, y: 300 };
  diner.position = { x: 300, y: 300 };
  diner.botUpgradeTargetId = "restaurant";
  assert.equal(internals.botFacilityPlanTick(room, diner, now + 6_000), true);
  assert.equal(diner.soupBloodBonus, 1);
  assert.equal(diner.botUpgradeTargetId, null);
});

test("봇끼리 시설 도움을 공개 채팅으로 요청하고 상대가 맡아 시설 목표를 받는다", () => {
  const { room, internals } = makeHarness();
  const game = room.game;
  const requester = game.players.find((player) => player.isBot && player.botPersonality === "helper");
  const now = Date.now();
  requester.botUpgradeHelpNextAt = now - 1;
  game.botNextFacilityRequestAt = now;
  const originalRandom = Math.random;
  Math.random = () => 0.01;
  try {
    assert.equal(internals.botAskForFacilityHelp(room, requester, now), true);
    const request = [...game.botFacilityRequests.values()][0];
    assert.ok(request);
    const helper = game.players.find((player) => player.id === request.helperId);
    assert.ok(game.messages.some((message) => message.controllerId === requester.id && message.text.includes(helper.nickname)));
    assert.equal(internals.botProcessFacilityRequests(room, request.replyAt + 1), true);
    assert.equal(helper.botUpgradeTargetId, request.facilityId);
    const facility = game.facilities[request.facilityId];
    helper.position = { x: Math.min(5_900, facility.x + 1_000), y: facility.y };
    internals.botFacilityPlanTick(room, helper, request.replyAt + 2);
    assert.equal(helper.transit.direction, "route");
    assert.equal(helper.transit.destination.x, facility.x);
    assert.equal(helper.transit.destination.y, facility.y);
    assert.ok(game.messages.some((message) => message.controllerId === helper.id && message.text.includes(requester.nickname)));
  } finally {
    Math.random = originalRandom;
  }
});

test("교회 전략은 위치 기록 주기를 줄이고 시민의 시설 요청도 봇이 수행한다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  const helper = game.players.find((player) => player.isBot && player.botPersonality === "helper");
  const now = Date.now();
  game.facilities.church = { id: "church", name: "교회", x: 200, y: 200 };
  helper.position = { x: 200, y: 200 };
  helper.botUpgradeTargetId = "church";
  helper.botPrayerTargetCycles = 2;
  assert.equal(internals.botFacilityPlanTick(room, helper, now), true);
  internals.advanceWorld(room, now + 30_000);
  internals.advanceWorld(room, now + 60_000);
  assert.equal(helper.locationSampleIntervalMs, 80_000);
  assert.equal(helper.botUpgradeTargetId, null);

  const target = game.players.find((player) => player.isBot && player.id !== helper.id && player.role === "citizen");
  target.botUpgradeTargetId = null;
  game.botNextInteractionAt = 0;
  game.messages.push({ id: "human-facility-request", controllerId: host.id, text: `${target.nickname}, 정비소 가 주세요.`, at: now });
  const originalRandom = Math.random;
  Math.random = () => 0.01;
  try {
    internals.botInteractionTick(room, now + 15_000);
    internals.botInteractionTick(room, now + 30_000);
    assert.equal(target.botUpgradeTargetId, "garage");
    assert.ok(game.messages.some((message) => message.controllerId === target.id && message.text.includes("정비소")));
  } finally {
    Math.random = originalRandom;
  }
});

test("시민만 시설 도움을 맡고 성격에 따라 수락률이 다르다", () => {
  assert.equal(BotEngine.acceptsFacilityRequest({ isBot: true, role: "citizen", botPersonality: "helper" }, "garage", { remainingMs: 300_000 }, () => 0.5), true);
  assert.equal(BotEngine.acceptsFacilityRequest({ isBot: true, role: "citizen", botPersonality: "quiet" }, "garage", { remainingMs: 300_000 }, () => 0.5), false);
  assert.equal(BotEngine.acceptsFacilityRequest({ isBot: true, role: "mafia", botPersonality: "helper" }, "garage", { remainingMs: 300_000 }, () => 0), false);
  assert.equal(BotEngine.shouldRequestFacilityHelp({ role: "citizen", botPersonality: "helper" }, { remainingMs: 300_000 }, () => 0.2), true);
  assert.equal(BotEngine.facilityRequestFromText("정비소에 가주세요"), "garage");
  assert.equal(BotEngine.facilityRequestFromText("순두부를 먹어 주세요"), "restaurant");
  assert.equal(BotEngine.facilityRequestFromText("교회에서 기도할게요"), "church");
});

test("성격과 직업이 강화 선택에 반영되고 기존 직업 능력도 동작한다", () => {
  const context = {
    remainingMs: 900_000,
    distances: { garage: 1_000, restaurant: 1_000, church: 1_000 },
    tireChanges: 0,
    soupBloodBonus: 0,
    locationSampleIntervalMs: 90_000,
  };
  assert.equal(BotEngine.chooseFacilityPlan({ role: "citizen", botPersonality: "bold", jobId: "civilian" }, context, () => 0.99), "garage");
  assert.equal(BotEngine.chooseFacilityPlan({ role: "citizen", botPersonality: "quiet", jobId: "civilian" }, context, () => 0.99), "church");
  assert.equal(BotEngine.chooseFacilityPlan({ role: "citizen", botPersonality: "curious", jobId: "civilian" }, context, () => 0.99), "restaurant");

  const { room, internals } = makeHarness();
  const game = room.game;
  const now = Date.now();
  for (const player of game.players) player.role = "citizen";
  const byJob = (jobId) => game.players.find((player) => player.isBot && player.jobId === jobId);

  const impersonator = byJob("impersonator");
  const spot = { ...impersonator.position };
  assert.equal(internals.botUseJobAbility(room, impersonator, now), false);
  impersonator.botDisguiseNextAt = now;
  assert.equal(internals.botUseJobAbility(room, impersonator, now), true);
  const borrowed = game.players.find((player) => player.id === impersonator.possessedBodyId);
  assert.ok(borrowed.alive && borrowed.id !== impersonator.id);
  assert.deepEqual(impersonator.position, spot);
  assert.equal(internals.botUseJobAbility(room, impersonator, impersonator.botDisguiseUntil), true);
  assert.equal(impersonator.possessedBodyId, null);

  const powerWorker = byJob("power_worker");
  game.powerActiveUntil = now + 60_000;
  assert.equal(internals.botUseJobAbility(room, powerWorker, now), true);
  assert.equal(game.powerActiveUntil, 0);

  const agitator = byJob("agitator");
  game.socialFeed = [{ id: "clue", kind: "witness", x: 900, y: 1_200 }];
  assert.equal(internals.botUseJobAbility(room, agitator, now), true);
  assert.equal(game.agitatorZones.length, 1);

  const admin = byJob("social_admin");
  admin.socialDeleteReadyAt = now;
  game.socialFeed = [{ id: "replaceable", kind: "player", text: "일반 게시글" }];
  assert.equal(internals.botUseJobAbility(room, admin, now), true);
  assert.equal(game.socialFeed.length, 0);

  const busUnion = byJob("bus_union");
  game.liveStartedAt = now - 100_000;
  game.players.slice(0, 10).forEach((player) => { player.transit = { id: `test-${player.id}`, direction: "route", destination: { x: 500, y: 500 } }; });
  assert.equal(internals.botUseJobAbility(room, busUnion, now), true);
  assert.ok(game.transitPausedUntil > now);

  const racer = byJob("racer");
  racer.tireChanges = 3;
  assert.equal(internals.transitInterval(racer), 9_400);

  const politician = byJob("politician");
  const nominee = game.players.find((player) => player.id !== politician.id && player.isBot && player.alive);
  for (const player of game.players) player.position = { x: 5_000, y: 5_000 };
  nominee.position = { x: 100, y: 100 };
  game.botIncidentLocations = [{ at: now, position: { ...nominee.position }, playerPositions: [{ id: nominee.id, x: nominee.position.x, y: nominee.position.y }] }];
  game.voteState = {
    status: "active", draft: { nominees: [nominee.id] }, ballots: new Map(),
    eligibleVoterIds: game.players.filter((player) => player.alive).map((player) => player.id),
    endsAt: now + 120_000, startedAt: now, attemptsUsed: 1, maxAttempts: 1,
    approvals: new Set(), proposalEndsAt: 0,
  };
  for (const player of game.players) if (player.isBot && player.id !== politician.id) player.botNextActionAt = now + 60_000;
  politician.botNextActionAt = now;
  politician.botNextBallotAt = now;
  internals.botTick(room, now + 1);
  assert.equal(game.voteState.ballots.get(politician.id).choices.length, 2);

  const ordinary = byJob("civilian");
  assert.equal(internals.botUseJobAbility(room, ordinary, now), false);
});

/* ---------- 규칙 ---------- */

function actAs(player) { return { session: { playerId: player.id, nickname: player.nickname } }; }
function makeMafia(game, player) {
  player.role = "mafia";
  game.mafiaId = player.id;
  game.mafiaIds = [player.id];
  player.assassinationReadyAt = 0;
  return player;
}

test("시작 위치는 서로 500m보다 멀어서 시작하자마자 마피아 접근 알림이 뜨지 않는다", () => {
  const { room, internals } = makeHarness();
  assert.equal(room.game.players.length, 30);
  for (let round = 0; round < 20; round += 1) {
    const points = internals.spreadStartPoints(30);
    for (let first = 0; first < points.length; first += 1) {
      for (let second = first + 1; second < points.length; second += 1) {
        assert.ok(Math.hypot(points[first].x - points[second].x, points[first].y - points[second].y) > 500);
      }
    }
  }
  const [citizen] = room.game.players;
  makeMafia(room.game, room.game.players[1]);
  assert.equal(internals.snapshotFor(room, citizen.id).game.nearbyPings.length, 0);
});

test("직접 만든 방의 봇은 실버 티어 봇만큼, AUTO 모드는 브론즈 봇만큼 한다", () => {
  const { room, host } = makeHarness();
  const bots = room.game.players.filter((player) => player.isBot);
  assert.ok(bots.length && bots.every((bot) => bot.skill === 0.25));
  assert.equal(room.game.players.find((player) => player.id === host.id).skill, 0);
});

test("방에 추가한 봇의 직업은 모두 일반인이다", () => {
  let internals;
  createOnlineMultiplayer({ testHooks: (value) => { internals = value; } });
  const host = { id: "human_host", nickname: "방장", connected: true, isBot: false, jobId: "civilian" };
  const room = { id: "bot-job-test", name: "봇 추가", hostId: host.id, members: new Map([[host.id, host]]), durationMinutes: 20, mafiaCount: 1, chat: [] };
  for (let count = 0; count < 29; count += 1) internals.addBot(room);
  assert.equal(room.members.size, 30);
  assert.ok([...room.members.values()].every((member) => member.jobId === "civilian" && !member.randomJob));
});

test("타이어를 바꾸다 정비소를 벗어나면 바로 중단되고, 돌아오면 새로 할 수 있다", () => {
  const { game, internals, room, actor, act } = makeJobGame("civilian");
  const garage = { x: game.facilities.garage.x, y: game.facilities.garage.y };
  const away = { x: garage.x > 3_000 ? garage.x - 1_000 : garage.x + 1_000, y: garage.y };
  const now = Date.now();
  actor.position = { ...garage };
  act("facility.action", { action: "garage.tire" });
  internals.advanceWorld(room, now + 1_000);
  assert.ok(game.civicFacilityTasks.has(actor.id), "정비소에 있으면 이어진다");
  actor.position = away;
  internals.advanceWorld(room, now + 2_000);
  assert.equal(game.civicFacilityTasks.has(actor.id), false);
  actor.position = { ...garage };
  internals.advanceWorld(room, now + 5_000);
  assert.equal(actor.tireChanges || 0, 0, "중단된 일은 돌아와도 완료되지 않는다");
  act("facility.action", { action: "garage.tire" });
  internals.advanceWorld(room, Date.now() + 5_000);
  assert.equal(actor.tireChanges, 1);
});

test("비밀방도 방 목록에 비밀방이라고 표시되어 나온다", () => {
  const { room, internals } = makeHarness();
  room.game = null;
  room.secret = true;
  internals.rooms.set(room.id, room);
  const [listed] = internals.publicRooms();
  assert.equal(listed.secret, true);
  assert.equal(Object.keys(listed).some((key) => /password/i.test(key)), false);
});

test("투표에 필요한 찬성 수는 지금 살아 있는 사람을 기준으로 줄어든다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  assert.equal(internals.voteQuorum(game), 12);
  game.players.filter((player) => player.id !== host.id).slice(5).forEach((player) => { player.alive = false; });
  assert.equal(internals.voteQuorum(game), 3);
  assert.equal(internals.snapshotFor(room, host.id).game.voteQuorum, 3);
  const [proposer, second, third, accused] = game.players.filter((player) => player.alive && player.id !== host.id);
  internals.handleGameAction(actAs(proposer), room, { action: "vote.propose", data: { nominees: [accused.id], evidenceText: "근거" } }, { broadcast: false });
  game.voteState.draft.botInitiated = true;
  internals.handleGameAction(actAs(second), room, { action: "vote.approve", data: {} }, { broadcast: false });
  assert.equal(game.voteState.status, "proposal");
  internals.handleGameAction(actAs(third), room, { action: "vote.approve", data: {} }, { broadcast: false });
  assert.equal(game.voteState.status, "active");
});

test("탈락한 사람이 없는 투표는 기회를 쓰지 않고, 한 번 제안한 사람은 5분 동안 다시 제안하지 못한다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, [me, second, target] = game.players, vote = game.voteState;
  game.players.forEach((player) => { player.role = "citizen"; });
  const mafia = game.players[3];
  makeMafia(game, mafia);
  const propose = (player) => internals.handleGameAction(actAs(player), room, { action: "vote.propose", data: { nominees: [target.id], evidenceText: "" } }, { broadcast: false });
  const finish = (choice) => {
    vote.approvals = new Set(game.players.filter((player) => player.alive).map((player) => player.id));
    internals.beginVote(room);
    assert.equal(vote.status, "active");
    for (const player of game.players) if (player.alive) vote.ballots.set(player.id, { choices: [choice], done: true });
    internals.resolveVote(room);
  };
  propose(second);
  finish("__skip__");
  assert.equal(vote.lastOutcome.kind, "skip");
  assert.equal(vote.attemptsUsed, 0);
  assert.throws(() => propose(second), /초 뒤에 다시 제안할 수 있습니다/);
  assert.throws(() => propose(mafia), /마피아는 투표를 제안할 수 없습니다/);
  assert.ok(internals.snapshotFor(room, second.id).game.proposeReadyAt > Date.now());
  assert.equal(internals.snapshotFor(room, me.id).game.proposeReadyAt, 0);
  propose(me);
  finish(target.id);
  assert.equal(target.alive, false);
  assert.equal(vote.attemptsUsed, 1);
});

test("봇마다 캐릭터의 말투와 입버릇이 있고, 세 언어에서 같은 버릇이 나온다", () => {
  const { CHARACTERS, catalog } = BotEngine;
  assert.deepEqual(catalog.map((bot) => bot.castId).sort(), Object.keys(CHARACTERS).sort());
  assert.equal(new Set(Object.values(CHARACTERS).map((one) => one.label)).size, catalog.length, "소개말은 모두 다르다");
  for (const bot of catalog) {
    const own = CHARACTERS[bot.castId], voice = BotBrain.voiceOf({ ...bot, botPersonality: bot.personality });
    assert.ok([...own.open, ...own.close].every((word) => word.split("|").length === 3), bot.nickname);
    assert.ok(BotEngine.FACILITY_IDS.includes(own.favorite) && voice.nerve >= 0.3 && voice.sharp <= 1, bot.nickname);
    let habits = 0;
    for (let turn = 0; turn < 120; turn += 1) {
      const words = BotBrain.lineIn({ ...bot, botPersonality: bot.personality }, "facilityGo", { f: "식당" });
      assert.ok(words.ko.length <= 60 && words.ko.includes("식당") && words.en.includes("diner") && words.ja.includes("食堂"), words.ko);
      const heard = own.close.map((word) => word.split("|")).filter(([ko]) => /[가-힣☆]/.test(ko) && words.ko.includes(ko.replace(/[!~]+$/, "")));
      for (const [, en, ja] of heard) assert.ok(words.en.includes(en.replace(/[!~]+$/, "")) && words.ja.includes(ja.replace(/[！〜]+$/, "")), `${words.ko} / ${words.en} / ${words.ja}`);
      if ([...own.open, ...own.close].some((word) => words.ko.includes(word.split("|")[0].trim()))) habits += 1;
    }
    assert.ok(habits > 20 && habits < 118, `${bot.nickname} ${habits}`);
  }
});
test("봇은 이름을 줄여 불러도, 이름 없이 이어 말해도 자기에게 하는 말인 줄 안다", () => {
  const players = ["동네확성기", "새벽산책", "새벽편의점", "초록불"].map((nickname, index) => ({ id: `p${index}`, nickname }));
  const called = (text) => BotBrain.mentionedPlayers(text, players).map((player) => player.nickname);
  assert.deepEqual(called("확성기야 너가 마피아인거 아니까 조용히 있고"), ["동네확성기"]);
  assert.deepEqual(called("산책아 전번까라"), ["새벽산책"]);
  assert.deepEqual(called("새벽아 어디야"), [], "둘 이상이면 누구인지 정하지 않는다");
  assert.deepEqual(called("아니야 거기야 뭐야"), []);
  const heroes = BotEngine.catalog.map(({ id, nickname }) => ({ id, nickname }));
  const heard = (text) => BotBrain.mentionedPlayers(text, heroes).map((player) => player.nickname);
  for (const { nickname } of heroes) for (const text of [`${nickname} 어디야`, `${nickname}님 도와줘`, `내 생각엔 ${nickname}가 마피아야`, `${nickname}?`]) assert.deepEqual(heard(text), [nickname], text);
  assert.deepEqual(heard("유즈야 토와 봤어?"), ["유즈", "토와"]);
  for (const text of ["모카포트 샀어", "라디오네 집", "제이담당 어디", "택시로 갔어"]) assert.deepEqual(heard(text), [], text);
  // 줄임 호칭과 다른 언어 이름
  for (const { nickname } of heroes) for (const word of BotBrain.CALL_NAMES[nickname]) assert.deepEqual(heard(`${word} ${/[가-힣]/.test(word) ? "어디야" : "?"}`), [nickname], word);
  assert.deepEqual(heard("미옹아 도와줘"), ["미오"]);
  assert.deepEqual(heard("델린은 마피아야"), ["에델린"]);
  assert.deepEqual(heard("where is towa?"), ["토와"]);
  assert.deepEqual(heard("クララはどこ"), ["클라라"]);
  for (const text of ["please search every canada store", "カシアンはミルクを飲む"]) assert.deepEqual(heard(text), [], text);
  assert.equal(new Set(heroes.map((player) => player.nickname)).size, heroes.length);
  assert.deepEqual(BotBrain.mentionedPlayers("렌아 어디야", heroes).map((player) => player.nickname), ["렌"]);
  assert.deepEqual(BotBrain.mentionedPlayers("렌즈 닦고 트렌드 봤어", heroes), []);
  for (const text of ["하루 종일 어디 있었어", "하루만 더 버티자", "하루가 다 갔네", "하루에 세 번"]) assert.deepEqual(BotBrain.mentionedPlayers(text, heroes), [], text);
  for (const text of ["하루야 하루 종일 어디 있었어", "하루에게 물어보자", "하루의 위치가 이상해"]) assert.deepEqual(BotBrain.mentionedPlayers(text, heroes).map((player) => player.nickname), ["하루"], text);
  assert.equal(BotBrain.understand("주소 불러라"), "private");
  assert.equal(BotBrain.understand("확성기야 너가 마피아인거 아니까 조용히 있고"), "accuse");
  const { room, host, internals } = makeHarness();
  const { game } = room, me = game.players.find((player) => player.id === host.id), bot = game.players.find((player) => player.isBot);
  game.voteState.status = "idle";
  me.role = "citizen";
  internals.botInteractionTick(room, Date.now());
  const speak = (text) => {
    game.botSpeech = [];
    internals.handleGameAction(actAs(me), room, { action: "game.chat", data: { text } }, { broadcast: false });
    const said = game.messages.at(-1);
    internals.botInteractionTick(room, Date.now());
    return game.botSpeech.filter((item) => item.replyToId === said.id).map((item) => item.botId);
  };
  const mine = { id: "내말", controllerId: me.id, text: "안녕", at: Date.now() - 6_000 };
  game.messages.push(mine, { id: "답", controllerId: bot.id, text: "네?", at: Date.now() - 3_000, replyToId: mine.id });
  assert.deepEqual(speak("너 마피아지").slice(0, 1), [bot.id]);
  game.messages.push({ id: "답2", controllerId: bot.id, text: "아닌데요", at: Date.now(), replyToId: mine.id });
  assert.deepEqual(speak("거기가 네가 탈 곳이니까"), [bot.id]);
});

test("시민 봇은 의심할 근거가 없는 사람에게 남을 따라 표를 던지지 않는다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, [me, target] = game.players, now = Date.now(), random = Math.random;
  game.players.forEach((player) => { player.role = "citizen"; player.position = { x: 3_000, y: 3_000 }; });
  makeMafia(game, me);
  internals.openVoteProposal(game, me, target, "느낌", false, now);
  game.voteState.approvals = new Set(game.players.map((player) => player.id));
  internals.beginVote(room);
  // 단서는 없고, 남들이 그 사람을 의심한다는 말만 들은 상태
  for (const player of game.players) Object.assign(player, { botNextBallotAt: player.isBot && player !== target ? 1 : 0, brain: { sightings: new Map(), influence: new Map([[target.id, 0.5]]), lastClaim: null } });
  Math.random = () => 0.5;
  try { internals.botVoteTick(room, now); } finally { Math.random = random; }
  const ballots = [...game.voteState.ballots.values()].flatMap((ballot) => ballot.choices);
  assert.ok(game.voteState.status === "idle" || ballots.length > 0);
  assert.ok(ballots.every((choice) => choice !== target.id));
  assert.equal(target.alive, true);
});

test("행인을 암살해도 누구에게도 알림이 가지 않는다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, [mafia, citizen] = game.players;
  game.players.forEach((player) => { player.role = "citizen"; });
  makeMafia(game, mafia);
  const told = () => [game.messages.length, game.socialFeed.length, game.socialPending.length, ...game.players.map((player) => (player.privateNotices || []).length)];
  const [bystander] = internals.nearbyBystanders(game, mafia.position, 500, 1);
  mafia.position = { ...bystander.position };
  internals.snapshotFor(room, citizen.id);
  const before = told(), view = JSON.stringify(internals.snapshotFor(room, citizen.id).game.messages);
  assert.ok(internals.applyBystanderAssassination(room, mafia, { ...bystander, isBystander: true }, mafia.id));
  assert.deepEqual(told(), before);
  assert.equal(JSON.stringify(internals.snapshotFor(room, citizen.id).game.messages), view);
  // 암살한 마피아 화면의 이펙트는 이 시각이 바뀌는 것을 보고 나온다.
  assert.ok(internals.snapshotFor(room, mafia.id).game.bystanderKillReadyAt > Date.now());
});

test("마피아가 둘이면 둘 다 찾아야 시민이 이기고, 찾아낸 마피아는 모두에게 드러난다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, [me, first, second, ...rest] = game.players;
  for (const player of [first, second]) player.role = "mafia";
  Object.assign(game, { mafiaId: first.id, mafiaIds: [first.id, second.id] });
  const voteOut = (target) => {
    internals.openVoteProposal(game, me, target, "이유", false, Date.now());
    game.voteState.approvals = new Set(game.players.filter((player) => player.alive).map((player) => player.id));
    internals.beginVote(room);
    for (const player of game.players) if (player.alive) game.voteState.ballots.set(player.id, { choices: [target.id], done: true });
    internals.resolveVote(room);
  };
  const seen = () => internals.snapshotFor(room, me.id).game;
  assert.deepEqual(seen().unmaskedMafiaIds, []);
  voteOut(first);
  assert.equal(game.ended, false);
  assert.match(game.voteState.lastResult, /남은 마피아는 1명입니다/);
  assert.deepEqual(seen().unmaskedMafiaIds, [first.id]);
  assert.ok(!JSON.stringify(seen()).includes(`"id":"${second.id}","role":"mafia"`), "남은 마피아는 드러나지 않는다");
  assert.ok(rest.filter((player) => player.isBot).every((bot) => bot.brain.known.has(first.id)));
  voteOut(second);
  assert.deepEqual([game.ended, game.outcome], [true, "citizen"]);
});

test("의사가 되살린 마피아는 정체가 드러난 채 돌아온다", () => {
  const { game, actor, others, mafia, view, use } = makeJobGame("doctor", "mafia");
  const partner = others[0];
  Object.assign(partner, { role: "mafia", alive: false, spectating: true, assassinatedAt: Date.now() });
  Object.assign(game, { mafiaIds: [mafia.id, partner.id] });
  use({ targetId: partner.id });
  assert.equal(partner.alive, true);
  assert.deepEqual(view(others[1]).unmaskedMafiaIds, [partner.id], "시민도 안다");
  assert.match(view(others[1]).messages.at(-1).text, /마피아 .+되살렸습니다/);
  assert.ok(!view(others[1]).unmaskedMafiaIds.includes(actor.id), "되살린 사람은 드러나지 않는다");
  const kind = makeJobGame("doctor");
  Object.assign(kind.others[0], { alive: false, spectating: true, assassinatedAt: Date.now() });
  kind.use({ targetId: kind.others[0].id });
  assert.deepEqual(kind.view(kind.others[1]).unmaskedMafiaIds, []);
});

test("차원 교환자는 암살하고 1분 동안 자리를 바꿀 수 없다", () => {
  const { room, internals, actor, others, use } = makeJobGame("dimension_swapper", "mafia");
  others[0].position = { x: actor.position.x + 5, y: actor.position.y };
  const now = Date.now();
  assert.equal(internals.applyAssassination(room, actor, others[0], actor.id, now), true);
  assert.throws(() => use({ targetId: others[1].id }), /뒤에 다시/);
  assert.ok(actor.jobReadyAt >= now + 59_000 && actor.jobReadyAt <= now + 61_000);
  actor.jobReadyAt = 0;
  use({ targetId: others[1].id });
  assert.ok(actor.jobReadyAt > now + 170_000, "쓴 뒤에는 원래대로 3분을 기다린다");
});

test("전력 해킹과 상수도 차단과 혈흔 씻기는 서로 막지 않는다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  const now = Date.now();
  const mafia = makeMafia(game, game.players.find((player) => player.isBot));
  const citizen = game.players.find((player) => player.id === host.id);
  mafia.jobId = "civilian";
  mafia.position = { ...game.facilities.power };
  citizen.position = { ...game.facilities.water };
  internals.handleGameAction(actAs(mafia), room, { action: "facility.action", data: { action: "power.hack" } }, { broadcast: false });
  internals.handleGameAction(actAs(citizen), room, { action: "facility.action", data: { action: "water.shut" } }, { broadcast: false });
  assert.deepEqual(game.facilityTasks.map((task) => task.action), ["power.hack", "water.shut"]);
  assert.equal(internals.snapshotFor(room, citizen.id).game.world.facilityTask.action, "water.shut");
  assert.equal(internals.snapshotFor(room, citizen.id).game.world.hackTask, null);
  internals.advanceWorld(room, now + 10_000);
  assert.ok(game.powerActiveUntil > now && game.waterActiveUntil > now);

  // 씻는 도중에 물이 끊기면 피가 남는다.
  game.waterActiveUntil = 0;
  game.waterReadyAt = 0;
  mafia.bloodRisk = 80;
  mafia.position = { x: game.restrooms[0].x, y: game.restrooms[0].y };
  internals.handleGameAction(actAs(mafia), room, { action: "restroom.clean", data: { restroomId: game.restrooms[0].id } }, { broadcast: false });
  // 씻는 시간은 1%에 0.1초다.
  assert.ok(Math.abs(game.facilityTasks[0].completesAt - Date.now() - 8_000) < 200);
  internals.handleGameAction(actAs(citizen), room, { action: "facility.action", data: { action: "water.shut" } }, { broadcast: false });
  // 시민이 먼저 와서 막고 있었다면 씻기보다 일찍 끝난다.
  game.facilityTasks.find((task) => task.action === "water.shut").completesAt -= 5_000;
  internals.advanceWorld(room, now + 6_000);
  assert.equal(game.facilityTasks.length, 0);
  internals.advanceWorld(room, now + 90_000);
  assert.equal(mafia.bloodRisk, 80);
});

test("해킹, 복구, 차단, 씻기는 끝나기 전에 자리를 벗어나면 바로 취소된다", () => {
  const { room, host, internals } = makeHarness();
  const { game } = room, now = Date.now(), { power, water } = game.facilities, away = { x: 3_000, y: 60 };
  const mafia = makeMafia(game, game.players.find((player) => player.isBot)), citizen = game.players.find((player) => player.id === host.id);
  mafia.jobId = citizen.jobId = "civilian";
  const restroom = game.restrooms[0];
  const act = (player, action, data) => internals.handleGameAction(actAs(player), room, { action, data }, { broadcast: false });
  const leave = (player, spot, start, notice) => {
    player.position = { x: spot.x, y: spot.y };
    start();
    assert.equal(game.facilityTasks.length, 1);
    internals.advanceWorld(room, Date.now() + 1_000);
    assert.equal(game.facilityTasks.length, 1, "자리를 지키면 이어진다");
    player.position = { ...away };
    internals.advanceWorld(room, Date.now() + 2_000);
    assert.equal(game.facilityTasks.length, 0);
    assert.match(internals.snapshotFor(room, player.id).game.privateNotices.at(-1).text, notice);
    // 끝날 때 돌아와 있어도 이루어지지 않는다.
    player.position = { x: spot.x, y: spot.y };
    internals.advanceWorld(room, Date.now() + 60_000);
  };
  leave(mafia, power, () => act(mafia, "facility.action", { action: "power.hack" }), /전력 해킹이 취소/);
  assert.equal(game.powerActiveUntil, 0);
  assert.ok(game.powerReadyAt <= now + 5_000, "취소되면 바로 다시 할 수 있다");
  leave(citizen, water, () => act(citizen, "facility.action", { action: "water.shut" }), /상수도 차단이 취소/);
  assert.equal(game.waterActiveUntil, 0);
  assert.ok(game.waterReadyAt <= now + 5_000);
  mafia.bloodRisk = 80;
  leave(mafia, restroom, () => act(mafia, "restroom.clean", { restroomId: restroom.id }), /혈흔 씻기가 취소/);
  assert.equal(mafia.bloodRisk, 80);
  game.powerActiveUntil = now + 80_000;
  leave(citizen, power, () => act(citizen, "facility.action", { action: "power.repair" }), /전력 복구가 취소/);
  // 전력관리자의 원거리 해킹은 움직여도 이어진다.
  game.powerActiveUntil = 0;
  Object.assign(mafia, { jobId: "power_worker", powerWorkerHackReadyAt: 0, position: { ...away } });
  act(mafia, "facility.action", { action: "power.hack" });
  mafia.position = { x: 200, y: 200 };
  internals.advanceWorld(room, Date.now() + 2_000);
  assert.equal(game.facilityTasks.length, 1);
});

test("한 명만 더 암살당하면 지는 때에는 시민 봇이 건너뛰지 않고 가장 의심스러운 사람을 고른다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, now = Date.now();
  const bots = game.players.filter((player) => player.isBot).slice(0, 4), [mafia, ...citizens] = bots;
  game.players = bots;
  for (const bot of bots) Object.assign(bot, { role: "citizen", jobId: "civilian", alive: true, skill: 1, positionHistory: [], brain: { sightings: new Map(), influence: new Map(), lastClaim: null } });
  mafia.role = "mafia";
  game.mafiaId = mafia.id;
  game.mafiaIds = [mafia.id];
  for (const bot of citizens) for (const other of bots) bot.brain.influence.set(other.id, other === mafia ? .1 : -.5);
  // 한 사람씩 따로 투표를 열어 무엇을 골랐는지 본다.
  const ballots = () => citizens.filter((player) => player.alive).map((bot) => {
    internals.openVoteProposal(game, citizens[0], mafia, "느낌", false, now);
    game.voteState.approvals = new Set(bots.map((player) => player.id));
    internals.beginVote(room);
    for (const other of bots) other.botNextBallotAt = other === bot ? 1 : 0;
    withRandom(.5, () => internals.botVoteTick(room, now));
    const choice = game.voteState.ballots.get(bot.id)?.choices[0];
    game.voteState.status = "idle";
    return choice;
  });
  assert.deepEqual(ballots(), ["__skip__", "__skip__", "__skip__"], "아직 여유가 있으면 근거 없이 찍지 않는다");
  citizens[2].alive = false;
  assert.deepEqual(ballots(), [mafia.id, mafia.id]);
  // 지목된 사람보다 다른 사람이 더 의심스러우면 따라 찍지 않는다.
  for (const bot of citizens) bot.brain.influence = new Map(bots.map((other) => [other.id, other === mafia ? -.5 : .1]));
  assert.deepEqual(ballots(), ["__skip__", "__skip__"]);
});

test("버스를 타고 지나가는 사람도 가까우면 암살할 수 있고, 탈락하면 버스에서 내린다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  const now = Date.now();
  const mafia = makeMafia(game, game.players.find((player) => player.isBot));
  const rider = game.players.find((player) => player.id === host.id);
  mafia.position = { x: 3_000, y: 3_010 };
  rider.position = { x: 2_900, y: 3_000 };
  rider.transit = { id: "BUS-01", direction: "route", destination: { x: 5_900, y: 3_000 }, nextMoveAt: now + 20_000, lastProgressAt: now };
  internals.advanceWorld(room, now);
  assert.ok(internals.killGap(mafia, rider, now) > 20);
  assert.throws(() => internals.handleGameAction(actAs(mafia), room, { action: "mafia.assassinate", data: { targetId: rider.id } }, { broadcast: false }), /20m/);
  for (const seconds of [1, 2, 3]) internals.advanceWorld(room, now + seconds * 1_000);
  assert.ok(rider.position.x > 3_040);
  assert.ok(internals.killGap(mafia, rider, now + 3_000) <= 20);
  assert.equal(internals.applyAssassination(room, mafia, rider, mafia.id, now + 3_000), true);
  assert.equal(rider.transit, null);
  const place = { ...rider.position };
  internals.advanceWorld(room, now + 10_000);
  assert.deepEqual(rider.position, place);
  assert.equal(internals.snapshotFor(room, rider.id).game.world.transit, null);
});

test("멀리 지나간 지 오래된 버스는 암살할 수 없다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  const now = Date.now();
  const mafia = makeMafia(game, game.players.find((player) => player.isBot));
  const rider = game.players.find((player) => player.id === host.id);
  mafia.position = { x: 3_000, y: 3_010 };
  rider.position = { x: 3_000, y: 3_000 };
  rider.transit = { id: "BUS-01", direction: "route", destination: { x: 5_900, y: 3_000 }, nextMoveAt: now + 20_000, lastProgressAt: now };
  for (let seconds = 0; seconds <= 6; seconds += 1) internals.advanceWorld(room, now + seconds * 1_000);
  assert.equal(internals.applyAssassination(room, mafia, rider, mafia.id, now + 6_000), false);
  assert.equal(rider.alive, true);
});

test("마피아 버스는 1km에 4초 빠르고, 버스노조는 1분 동안 버스를 멈춘다", () => {
  const { room, internals } = makeHarness();
  const game = room.game;
  assert.equal(internals.transitInterval({ jobId: "civilian", role: "citizen" }), 20_000);
  assert.equal(internals.transitInterval({ jobId: "civilian", role: "mafia" }), 16_000);
  assert.equal(internals.transitInterval({ jobId: "racer", role: "mafia" }), 6_000);
  const union = game.players.find((player) => player.jobId === "bus_union");
  const before = Date.now();
  internals.handleGameAction(actAs(union), room, { action: "transit.pause", data: {} }, { broadcast: false });
  assert.ok(game.transitPausedUntil - before >= 60_000 && game.transitPausedUntil - before < 61_000);
});

test("행인을 암살한 일은 목격되지 않는다", () => {
  const { room, internals } = makeHarness();
  const game = room.game;
  const mafia = makeMafia(game, game.players.find((player) => player.isBot));
  for (const player of game.players) player.position = { ...mafia.position };
  const bystander = { id: "npc_test", position: { ...mafia.position } };
  game.bystanderWitnesses.set(bystander.id, { ...bystander, kind: "witness", witnessedAt: Date.now(), expiresAt: Date.now() + 60_000 });
  const { x, y } = mafia.position;
  internals.applyBystanderAssassination(room, mafia, { ...bystander, position: { x, y }, isBystander: true }, mafia.id, Date.now());
  assert.equal(game.bystanderDeaths.has("npc_test"), true);
  assert.equal(game.socialPending.filter((item) => item.post.kind === "witness").length, 0);
});

test("사칭은 살아 있는 사람의 이름으로 채팅하고, 그 사람이 탈락하면 풀린다", () => {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  const actor = game.players.find((player) => player.id === host.id);
  game.players.find((player) => player.jobId === "impersonator").jobId = "civilian";
  actor.jobId = "impersonator";
  const [target, watcher, dead] = game.players.filter((player) => player.isBot);
  const mafia = makeMafia(game, game.players.filter((player) => player.isBot)[3]);
  dead.alive = false;
  const act = (action, data = {}) => internals.handleGameAction(actAs(actor), room, { action, data }, { broadcast: false });
  const choices = internals.snapshotFor(room, actor.id).game.impersonationTargets.map((item) => item.id);
  assert.ok(choices.includes(target.id) && choices.includes(mafia.id) && !choices.includes(dead.id) && !choices.includes(actor.id));
  assert.throws(() => act("impersonator.possess", { targetId: dead.id }), /살아 있는/);
  const place = { ...actor.position };
  act("impersonator.possess", { targetId: target.id });
  act("game.chat", { text: "저 역삼동이었어요" });
  assert.deepEqual(actor.position, place);
  const seen = internals.snapshotFor(room, watcher.id).game;
  const message = seen.messages.find((item) => item.text === "저 역삼동이었어요");
  assert.equal(message.nickname, target.nickname);
  assert.equal(message.authorId, target.id);
  assert.equal(message.own, false);
  assert.equal(seen.players.find((player) => player.id === actor.id).nickname, actor.nickname);
  assert.equal(JSON.stringify(seen).includes("possessedById"), false);
  assert.equal(internals.snapshotFor(room, actor.id).game.messages.find((item) => item.text === "저 역삼동이었어요").own, true);
  mafia.position = { ...target.position };
  internals.applyAssassination(room, mafia, target, mafia.id, Date.now());
  assert.equal(actor.possessedBodyId, null);
});

test("시민 봇은 다가온 마피아를 알아채고 공개 기록으로 짐작해 의심한다", () => {
  const { room, internals } = makeHarness();
  const game = room.game;
  const now = Date.now();
  const bots = game.players.filter((player) => player.isBot);
  const mafia = makeMafia(game, bots[0]);
  const watcher = bots[1];
  for (const player of game.players) { player.position = { x: 5_800, y: 5_800 }; player.positionHistory = [{ at: now, position: { x: 5_800, y: 5_800 } }]; }
  watcher.position = { x: 1_000, y: 1_000 };
  mafia.position = { x: 1_200, y: 1_000 };
  mafia.positionHistory = [{ at: now, position: { x: 1_300, y: 1_000 } }];
  const originalRandom = Math.random;
  Math.random = () => 0.01;
  try {
    internals.botWatchMafiaPin(game, watcher, now);
    internals.botWatchMafiaPin(game, watcher, now + 10_000);
    assert.equal(watcher.brain.pins.length, 1);
    internals.botWatchMafiaPin(game, watcher, now + 45_000);
  } finally {
    Math.random = originalRandom;
  }
  assert.equal(watcher.brain.lastClaim.targetId, mafia.id);
  assert.equal(watcher.brain.lastClaim.kind, "suspectPin");
});

/* ---------- 능력을 골라 쓰는 직업들 ---------- */

// 배우 한 명과 시민 다섯, 마피아 한 명이 서로 멀리 떨어진 작은 게임. 필요한 사람만 옮겨 쓴다.
function makeJobGame(jobId, role = "citizen") {
  const { room, host, internals } = makeHarness();
  const game = room.game;
  game.players = game.players.slice(0, 7);
  const [actor, ...others] = game.players;
  game.players.forEach((player, index) => {
    Object.assign(player, { role: "citizen", jobId: "civilian", jobUsesLeft: null, controlMode: "manual", position: { x: 250 + index * 500, y: 5_250 } });
    player.botNextActionAt = Infinity;
    player.positionHistory = [{ at: Date.now(), position: { ...player.position } }];
  });
  const mafia = role === "mafia" ? actor : others[5];
  mafia.role = "mafia";
  game.mafiaId = mafia.id;
  game.mafiaIds = [mafia.id];
  const uses = { doctor: 1, ninja: 1, game_master: 1, architect: 2, martial_artist: 1, sniper: 1, astronaut: 1 };
  Object.assign(actor, { jobId, jobUsesLeft: uses[jobId] ?? null });
  const act = (action, data = {}, player = actor) => internals.handleGameAction({ session: { playerId: player.id } }, room, { action, data }, { broadcast: false });
  const view = (player) => internals.snapshotFor(room, player.id).game;
  return { room, host, internals, game, actor, others, mafia, act, view, use: (data) => act("job.use", data) };
}
function withRandom(value, run) {
  const original = Math.random;
  Math.random = () => value;
  try { return run(); } finally { Math.random = original; }
}

test("인플루언서는 고른 칸에 행인을 나누어 더하고, 기다려야 다시 쓸 수 있다", () => {
  const { game, use, internals, actor } = makeJobGame("influencer");
  const count = (point) => internals.nearbyBystanders(game, point, 25, 999).length;
  const before = count({ x: 1_250, y: 1_250 });
  use({ regions: [{ x: 2, y: 2 }, { x: 7, y: 7 }] });
  assert.deepEqual(game.crowds.map((crowd) => crowd.count), [1_000, 1_000]);
  assert.ok(count({ x: 1_250, y: 1_250 }) > before);
  assert.throws(() => use({ regions: [{ x: 3, y: 3 }] }), /다시 쓸 수 있습니다/);
  assert.ok(actor.jobReadyAt - Date.now() > 355_000);
});

test("봄버의 폭탄은 18초 뒤 역할과 관계없이 터지고, 마피아의 폭탄은 들어온 시민도 노린다", () => {
  const { game, use, internals, room, others, mafia, view } = makeJobGame("bomber");
  const now = Date.now();
  others[0].position = { x: 1_100, y: 1_100 };
  mafia.position = { x: 1_200, y: 1_200 };
  use({ regions: [{ x: 2, y: 2 }] });
  assert.equal(view(others[2]).world.bombs.length, 1);
  withRandom(0, () => internals.jobEffectsTick(room, now + 10_000));
  assert.ok(others[0].alive, "시민이 놓은 폭탄은 터지기 전에는 해가 없다");
  withRandom(0, () => internals.jobEffectsTick(room, now + 19_000));
  assert.equal(others[0].alive, false);
  assert.equal(mafia.alive, false);
  assert.equal(game.bombs.length, 0);

  const trap = makeJobGame("bomber", "mafia");
  trap.others[0].position = { x: 1_100, y: 1_100 };
  trap.use({ regions: [{ x: 2, y: 2 }] });
  trap.others[1].position = { x: 1_300, y: 1_100 };
  withRandom(0, () => trap.internals.jobEffectsTick(trap.room, Date.now() + 1_000));
  assert.ok(trap.others[0].alive, "놓기 전부터 있던 사람은 터질 때만 위험하다");
  assert.equal(trap.others[1].alive, false);
});

test("의사는 관전 중인 사람을 한 번만 되살린다", () => {
  const { use, others, view, actor } = makeJobGame("doctor");
  assert.throws(() => use({ targetId: others[0].id }), /관전 중인/);
  assert.equal(actor.jobUsesLeft, 1, "잘못 고르면 횟수가 줄지 않는다");
  Object.assign(others[0], { alive: false, spectating: true });
  use({ targetId: others[0].id });
  assert.equal(others[0].alive, true);
  assert.equal(others[0].spectating, false);
  assert.match(view(others[0]).privateNotices.at(-1).text, /나를 되살렸습니다/);
  assert.ok(view(others[1]).messages.some((message) => message.kind === "revive"), "되살아난 일은 모두에게 알린다");
  Object.assign(others[1], { alive: false, spectating: true });
  assert.throws(() => use({ targetId: others[1].id }), /모두 썼습니다/);
});

test("탈락한 사람의 좌표는 지도에서 사라지고, 탈락한 시민은 마피아를 실시간으로 볼 수 없다", () => {
  const { room, internals, game, others, mafia, act, view } = makeJobGame("civilian");
  const [victim, watcher] = others;
  const now = Date.now();
  const pin = (viewer) => view(viewer).nearbyCoordinates.find((item) => item.id === victim.id);
  const watchPins = () => view(watcher).subscriptionAlerts.filter((alert) => alert.kind === "location" && Number.isFinite(Number(alert.x)));
  watcher.position = { x: 5_800, y: 300 };
  act("subscriptions.set", { rules: [{ targetId: victim.id, cells: [{ x: Math.floor(victim.position.x / 500), y: Math.floor(victim.position.y / 500) }] }] }, watcher);
  assert.equal(watchPins().length, 1);
  mafia.position = { ...victim.position };
  assert.equal(view(victim).nearbyPings.filter((ping) => ping.kind === "mafia").length, 1, "살아 있을 때는 다가온 마피아가 보인다");

  assert.equal(internals.applyAssassination(room, mafia, victim, mafia.id, now), true);
  for (const viewer of [watcher, mafia, victim]) assert.equal(pin(viewer), undefined);
  assert.equal(watchPins().length, 0, "구독해서 찍힌 핀도 사라진다");
  assert.ok(view(watcher).subscriptionAlerts.some((alert) => alert.kind === "location"), "알림 글은 남는다");
  mafia.position = { x: mafia.position.x + 100, y: mafia.position.y };
  assert.deepEqual(view(victim).nearbyPings, []);
  assert.equal(view(victim).nearbyCoordinates.find((item) => item.id === mafia.id).live, false);
  assert.deepEqual(view(victim).world.vehicles, []);

  const records = victim.positionHistory.length;
  internals.advanceWorld(room, now + 10 * 60_000);
  assert.equal(victim.positionHistory.length, records, "탈락한 뒤에는 위치를 기록하지 않는다");
  Object.assign(victim, { alive: true, spectating: false });
  assert.ok(pin(watcher), "되살아나면 다시 보인다");
});

test("탈락한 사람의 위치 기록은 남은 사람이 볼 수 있고, 정전 중인 시민에게는 가려진다", () => {
  const { room, internals, game, others, mafia, view } = makeJobGame("civilian");
  const [victim, watcher] = others;
  const now = Date.now();
  victim.positionHistory = [{ at: now - 120_000, position: { x: 250, y: 250 } }, { at: now - 30_000, position: { ...victim.position } }];
  mafia.position = { ...victim.position };
  assert.equal(internals.applyAssassination(room, mafia, victim, mafia.id, now), true);
  const records = (viewer) => view(viewer).players.find((player) => player.id === victim.id).locationHistory;
  for (const viewer of [watcher, mafia, victim]) assert.deepEqual(records(viewer).map((record) => record.at), [now - 120_000, now - 30_000]);
  assert.match(records(watcher)[0].location, /01-01$/);
  game.powerActiveUntil = now + 60_000;
  assert.deepEqual(records(watcher), []);
  assert.equal(records(mafia).length, 2, "마피아는 정전에 막히지 않는다");
});

test("지도에는 참가자 암살과 혈흔을 합쳐 가장 최근 한 건만 보내고, 행인 암살은 알리지 않는다", () => {
  const { room, internals, game, others, mafia, view } = makeJobGame("civilian");
  const now = Date.now(), watcher = others[0];
  const seen = () => view(watcher).recentIncidents.map((item) => [item.kind, item.x]);
  const blood = (at, x, y = 300) => game.socialFeed.push({ id: `blood_${at}`, author: "행인", kind: "blood", text: "혈흔", at, x, y, location: "" });
  const kill = (target, x, at) => {
    target.position = { x, y: 300 };
    mafia.position = { x, y: 300 };
    assert.equal(internals.applyAssassination(room, mafia, target, mafia.id, at), true);
  };
  assert.deepEqual(seen(), []);
  blood(now - 119_000, 5_000);
  kill(others[1], 1_000, now - 100_000);
  assert.deepEqual(seen(), [["kill", 1_000]]);
  blood(now - 90_000, 1_100);
  assert.deepEqual(seen(), [["kill", 1_000]], "암살 바로 뒤 그 자리의 혈흔은 같은 사건이다");
  blood(now - 70_000, 3_000);
  blood(now - 60_000, 3_100);
  assert.deepEqual(seen(), [["blood", 3_000]], "가까운 때와 곳의 혈흔은 한 건으로 묶는다");
  internals.applyBystanderAssassination(room, mafia, { id: "bystander_x", isBystander: true, position: { ...mafia.position } }, mafia.id, now - 50_000);
  assert.deepEqual(seen(), [["blood", 3_000]], "행인 암살은 나오지 않는다");
  kill(others[2], 4_000, now);
  assert.deepEqual(seen(), [["kill", 4_000]]);
  assert.ok(!JSON.stringify(view(watcher).recentIncidents).includes(mafia.id), "누가 했는지는 알리지 않는다");
  // 2분이 지난 사건은 내린다.
  for (const spot of game.killSpots) spot.at -= 120_000;
  assert.deepEqual(seen(), [["blood", 3_000]]);
  for (const post of game.socialFeed) post.at -= 120_000;
  assert.deepEqual(seen(), []);
});

test("시민 봇도 사람처럼 250m 안의 마피아만 알아챈다", () => {
  const { internals, game, others, mafia, view } = makeJobGame("civilian");
  const bot = others.find((player) => player.isBot && player !== mafia);
  bot.position = { x: 3_000, y: 3_000 };
  for (const [gap, near] of [[240, true], [260, false]]) {
    mafia.position = { x: 3_000 + gap, y: 3_000 };
    bot.botHunterNoticeAt = 0;
    internals.botWatchMafiaPin(game, bot, Date.now());
    assert.equal(Boolean(bot.botHunterNoticeAt), near, `${gap}m 봇`);
    assert.equal(view(bot).nearbyPings.some((ping) => ping.kind === "mafia"), near, `${gap}m 사람`);
  }
});

test("닌자가 숨으면 지도·접근 표시·기록·알림에 나오지 않고 암살도 당하지 않는다", () => {
  const { use, actor, others, view, internals, room, game } = makeJobGame("ninja", "mafia");
  const citizen = others[0];
  citizen.position = { x: actor.position.x + 100, y: actor.position.y };
  assert.equal(view(citizen).nearbyPings.filter((ping) => ping.kind === "mafia").length, 1);
  use();
  assert.equal(view(citizen).nearbyPings.filter((ping) => ping.kind === "mafia").length, 0);
  assert.ok(view(actor).world.hiddenUntil > Date.now());
  const records = actor.positionHistory.length;
  actor.nextLocationSnapshotAt = 0;
  internals.advanceWorld(room, Date.now() + 1_000);
  assert.equal(actor.positionHistory.length, records);
  internals.advanceWorld(room, Date.now() + 26_000);
  assert.equal(view(citizen).nearbyPings.filter((ping) => ping.kind === "mafia").length, 1);

  const hidden = makeJobGame("ninja");
  hidden.mafia.position = { x: hidden.actor.position.x + 5, y: hidden.actor.position.y };
  hidden.use();
  const shown = hidden.view(hidden.mafia).nearbyCoordinates.find((item) => item.id === hidden.actor.id);
  assert.equal(shown.live, false);
  assert.equal(shown.reachable, undefined);
  assert.throws(() => hidden.act("mafia.assassinate", { targetId: hidden.actor.id }, hidden.mafia), /찾을 수 없습니다/);
  assert.ok(game.players.includes(actor));
});

test("교도소장이 가둔 사람은 움직이지 못하고 모두에게 이름과 함께 보인다. 마피아인지는 드러나지 않는다", () => {
  const { use, actor, others, mafia, act, view, internals, room } = makeJobGame("warden");
  act("transport.destination", { x: 10, y: 10 }, mafia);
  others[0].position = { x: mafia.position.x - 100, y: mafia.position.y };
  use({ targetId: mafia.id });
  assert.equal(mafia.transit, null);
  assert.throws(() => act("transport.destination", { x: 10, y: 10 }, mafia), /움직일 수 없습니다/);
  assert.throws(() => act("mafia.teleport", { x: 10, y: 10 }, mafia), /움직일 수 없습니다/);
  for (const viewer of [actor, others[0], others[3]]) {
    const pin = view(viewer).nearbyCoordinates.find((item) => item.id === mafia.id);
    assert.equal(pin.live, true);
    assert.ok(pin.jailedUntil > Date.now());
  }
  assert.equal(view(others[0]).nearbyPings.some((ping) => ping.kind === "mafia"), false);
  assert.ok(view(mafia).privateNotices.some((notice) => notice.text.includes("교도소장")));
  internals.advanceWorld(room, Date.now() + 121_000);
  assert.equal(internals.frozenUntil(room.game, mafia, Date.now() + 121_000), 0);
});

test("약초는 수집가에게만 보이고, 가까이에서 캐면 출혈량이 오른다", () => {
  const { actor, others, act, view, internals, room } = makeJobGame("herbalist");
  actor.nextHerbAt = 0;
  internals.jobEffectsTick(room, Date.now());
  assert.equal(actor.herbs.length, 1);
  const herb = actor.herbs[0];
  assert.ok(Math.hypot(herb.x - actor.position.x, herb.y - actor.position.y) <= 2_001);
  assert.equal(view(actor).world.herbs.length, 1);
  assert.equal(view(others[0]).world.herbs.length, 0);
  assert.throws(() => act("herb.collect", { herbId: herb.id }), /가까이/);
  actor.position = { x: herb.x, y: herb.y };
  act("herb.collect", { herbId: herb.id });
  assert.equal(actor.soupBloodBonus, 5);
  assert.equal(actor.herbs.length, 0);
});

test("틱택토는 게임 마스터가 이기면 아무 일도 없고, 마피아가 이기면 게임 마스터가, 시간을 넘기면 넘긴 사람이 암살된다", () => {
  const play = (cells) => {
    const context = makeJobGame("game_master");
    context.use();
    const { game, act, actor, mafia } = context;
    for (const cell of cells) act("gamemaster.play", { cell }, game.ticTacToe.turn === "master" ? actor : mafia);
    return context;
  };
  const won = play([0, 3, 1, 4, 2]);
  assert.deepEqual(won.view(won.actor).unmaskedMafiaIds, []);
  assert.equal(won.view(won.actor).ticTacToe.result, "win");
  assert.equal(won.view(won.mafia).ticTacToe.result, "lose");
  assert.ok(won.mafia.alive && won.actor.alive);
  assert.equal(won.actor.brain?.known?.size || 0, 0);
  for (const player of [won.actor, won.mafia]) assert.ok(!player.privateNotices.some((notice) => /이겼|졌/.test(notice.text)));
  assert.equal(won.view(won.others[0]).ticTacToe, null);
  assert.throws(() => won.act("gamemaster.play", { cell: 8 }), /진행 중인/);

  const lost = play([0, 3, 1, 4, 8, 5]);
  assert.equal(lost.actor.alive, false);
  assert.equal(lost.view(lost.mafia).ticTacToe.result, "win");

  const drawn = play([0, 4, 8, 2, 6, 3, 5, 7, 1]);
  assert.equal(drawn.view(drawn.actor).ticTacToe.result, "draw");
  assert.ok(drawn.actor.alive);

  const late = play([]);
  assert.throws(() => late.act("gamemaster.play", { cell: 0 }, late.mafia), /상대의 차례/);
  late.internals.jobEffectsTick(late.room, Date.now() + 34_000);
  assert.ok(late.actor.alive);
  late.internals.jobEffectsTick(late.room, Date.now() + 36_000);
  assert.equal(late.actor.alive, false);
  assert.ok(late.mafia.alive);

  const lateMafia = play([0]);
  lateMafia.internals.jobEffectsTick(lateMafia.room, Date.now() + 36_000);
  assert.equal(lateMafia.mafia.alive, false);
  assert.deepEqual(lateMafia.view(lateMafia.actor).unmaskedMafiaIds, [lateMafia.mafia.id]);
  assert.ok(lateMafia.actor.alive);
});

test("마피아 게임 마스터는 시민과 틱택토를 두고, 지는 사람이 암살된다", () => {
  const play = (cells) => {
    const context = makeJobGame("game_master", "mafia");
    context.game.players[6].role = "mafia";
    context.game.mafiaIds.push(context.game.players[6].id);
    context.use();
    const { game, act, actor } = context;
    const rival = game.players.find((player) => player.id === game.ticTacToe.rivalId);
    assert.equal(rival.role, "citizen");
    assert.equal(context.view(rival).ticTacToe.loserDies, true);
    assert.ok(game.messages.every((message) => !/시민|마피아/.test(message.text)), "모두가 보는 안내에 역할이 드러나지 않는다");
    for (const cell of cells) act("gamemaster.play", { cell }, game.ticTacToe.turn === "master" ? actor : rival);
    return { ...context, rival };
  };
  const won = play([0, 3, 1, 4, 2]);
  assert.deepEqual([won.actor.alive, won.rival.alive], [true, false]);
  assert.deepEqual(won.view(won.actor).unmaskedMafiaIds, []);

  const lost = play([0, 3, 1, 4, 8, 5]);
  assert.deepEqual([lost.actor.alive, lost.rival.alive], [false, true]);

  const drawn = play([0, 4, 8, 2, 6, 3, 5, 7, 1]);
  assert.deepEqual([drawn.actor.alive, drawn.rival.alive], [true, true]);

  const late = play([0]);
  late.internals.jobEffectsTick(late.room, Date.now() + 36_000);
  assert.deepEqual([late.actor.alive, late.rival.alive], [true, false]);

  const busy = play([0]);
  const other = busy.others[0] === busy.rival ? busy.others[1] : busy.others[0];
  Object.assign(other, { jobId: "game_master", jobUsesLeft: 1 });
  assert.throws(() => busy.act("job.use", {}, other), /다른 틱택토/);
  assert.equal(other.jobUsesLeft, 1);
});

test("건축가는 거리와 관계없이 고른 시설 한 곳만 두 번 옮긴다", () => {
  const { game, use } = makeJobGame("architect");
  // 식당과 교회는 자리가 그때그때 달라, 옮길 자리에 우연히 겹치지 않게 떨어뜨려 둔다.
  Object.assign(game.facilities.restaurant, { x: 1_500, y: 4_500 }); Object.assign(game.facilities.church, { x: 3_000, y: 3_000 });
  const places = () => Object.fromEntries(Object.entries(game.facilities).map(([id, { x, y }]) => [id, [x, y]]));
  const before = places();
  for (const bad of [{}, { facilityId: "" }, { facilityId: "constructor" }, { facilityId: "restroom" }]) assert.throws(() => use({ ...bad, x: 100, y: 100 }), /시설을 골라/);
  assert.throws(() => use({ facilityId: "garage", x: -1, y: 0 }), /위치를 골라/);
  assert.deepEqual(places(), before);

  use({ facilityId: "garage", x: 5_990, y: 10 });
  assert.deepEqual(places(), { ...before, garage: [5_990, 10] });
  // 다른 시설과 겹치는 곳을 고르면 그 옆에 놓는다. 다른 시설은 움직이지 않는다.
  use({ facilityId: "power", x: 5_990, y: 10 });
  const after = places();
  assert.deepEqual({ ...after, power: before.power }, { ...before, garage: [5_990, 10] });
  const gap = Math.hypot(after.power[0] - 5_990, after.power[1] - 10);
  assert.ok(gap >= 250 && gap <= 600 && after.power.every((value) => value >= 0 && value <= 6_000));
  assert.throws(() => use({ facilityId: "church", x: 200, y: 200 }), /모두 썼습니다/);
});

test("차원 직업은 나를, 남을 옮기고, 남과 자리를 바꾼다", () => {
  const walker = makeJobGame("dimension_walker");
  walker.use({ x: 3_000, y: 3_000 });
  assert.deepEqual(walker.actor.position, { x: 3_000, y: 3_000 });

  const exiler = makeJobGame("dimension_exiler");
  exiler.act("transport.destination", { x: 10, y: 10 }, exiler.others[0]);
  exiler.use({ targetId: exiler.others[0].id, x: 100, y: 200 });
  assert.deepEqual(exiler.others[0].position, { x: 100, y: 200 });
  assert.equal(exiler.others[0].transit, null);
  assert.throws(() => makeJobGame("dimension_exiler").use({ x: 100, y: 200 }), /다른 참가자/);

  const swapper = makeJobGame("dimension_swapper");
  const [mine, theirs] = [{ ...swapper.actor.position }, { ...swapper.others[1].position }];
  swapper.use({ targetId: swapper.others[1].id });
  assert.deepEqual(swapper.actor.position, theirs);
  assert.deepEqual(swapper.others[1].position, mine);
});

test("스킬로 옮긴 사람의 새 위치는 쓴 사람의 지도에만 바로 보이고, 새 기록이 나오면 기록을 따른다", () => {
  for (const [jobId, data, where] of [["dimension_exiler", { x: 5_100, y: 1_200 }, () => ({ x: 5_100, y: 1_200 })], ["dimension_swapper", {}, (actor) => ({ ...actor.position })]]) {
    const { actor, others, use, view, game, internals, room } = makeJobGame(jobId);
    const [target, viewer] = [others[4], others[0]];
    const seen = (player) => view(player).nearbyCoordinates.find((item) => item.id === target.id);
    const old = { ...target.position }, spot = where(actor);
    target.positionHistory[0].at = Date.now() - 60_000;
    assert.deepEqual([seen(actor).x, seen(actor).y], [old.x, old.y]);
    use({ targetId: target.id, ...data });
    assert.deepEqual([seen(actor).x, seen(actor).y, seen(actor).live], [spot.x, spot.y, false], `${jobId}: 쓴 사람은 안다`);
    assert.ok(Date.now() - seen(actor).updatedAt < 5_000);
    assert.equal(view(actor).players.find((player) => player.id === target.id).locationHistory.length, 2);
    assert.deepEqual([seen(viewer).x, seen(viewer).y], [old.x, old.y], `${jobId}: 다른 사람은 모른다`);
    assert.equal(view(viewer).players.find((player) => player.id === target.id).locationHistory.length, 1);
    // 정전 중에는 다른 위치와 똑같이 가려진다.
    game.powerActiveUntil = Date.now() + 60_000;
    assert.equal(seen(actor), undefined);
    game.powerActiveUntil = 0;
    target.position = { x: 3_000, y: 3_000 };
    target.positionHistory.push({ at: Date.now() + 1, position: { ...target.position } });
    assert.deepEqual([seen(actor).x, seen(actor).y], [3_000, 3_000], "새 기록이 나오면 기록을 따른다");
  }
});

test("감시하던 칸을 벗어난 사람은 마지막으로 본 자리에 남는다. 마피아 감시자가 가린 칸에서 본 것은 지워진다", () => {
  const { actor, others, mafia, act, use, view, game } = makeJobGame("watcher");
  const [target, near] = [others[4], others[1]];
  const seen = (viewer) => { const pin = view(viewer).nearbyCoordinates.find((item) => item.id === target.id); return [pin.live, pin.x]; };
  target.positionHistory = [{ at: Date.now() - 60_000, position: { x: 4_100, y: 600 } }];
  target.position = { x: 5_100, y: 600 };
  near.position = { x: 5_100, y: 800 };
  use({ regions: [{ x: 10, y: 1 }] });
  assert.deepEqual([seen(actor), seen(near)], [[true, 5_100], [false, 4_100]]);
  target.position = { x: 5_600, y: 600 };
  assert.deepEqual(seen(actor), [false, 5_100], "마지막으로 본 자리");
  assert.deepEqual(seen(near), [false, 4_100], "이름 없는 핀으로만 본 사람에게는 이름이 남지 않는다");
  Object.assign(mafia, { jobId: "watcher", jobReadyAt: 0 });
  game.watchedCells = [];
  act("job.use", { regions: [{ x: 10, y: 1 }] }, mafia);
  assert.deepEqual(seen(actor), [false, 4_100], "가린 칸에서 본 자리는 지워진다");
});

test("대지의 초월자는 고른 칸의 사람을 붙잡고 그 칸의 다른 효과를 지운다. 자신은 움직일 수 있다", () => {
  const { game, actor, others, use, act, internals, room } = makeJobGame("earth_transcender");
  const cells = [0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => ({ x, y })));
  others[0].position = { x: 700, y: 700 };
  actor.position = { x: 800, y: 800 };
  game.bombs.push({ id: "bomb", x: 1, y: 1, insideIds: new Set(), explodesAt: Date.now() + 9_000 });
  game.crowds.push({ x: 1, y: 1, count: 500 }, { x: 9, y: 9, count: 500 });
  game.agitatorZones = [{ x: 2, y: 2, activeUntil: Date.now() + 90_000 }];
  game.watchedCells = [{ x: 0, y: 0 }];
  use({ regions: cells });
  assert.equal(game.bombs.length, 0);
  assert.equal(game.crowds.length, 1);
  assert.equal(game.agitatorZones.length, 0);
  assert.equal(game.watchedCells.length, 0);
  assert.throws(() => act("transport.destination", { x: 5_000, y: 5_000 }, others[0]), /움직일 수 없습니다/);
  act("transport.destination", { x: 5_000, y: 5_000 });
  // 밖에서 버스를 타고 들어온 사람도 멈춘다.
  act("transport.destination", { x: 100, y: 700 }, others[2]);
  others[2].position = { x: 1_400, y: 700 };
  internals.advanceWorld(room, Date.now() + 1_000);
  assert.equal(others[2].transit, null);
  internals.advanceWorld(room, Date.now() + 91_000);
  act("transport.destination", { x: 5_000, y: 5_000 }, others[0]);
});

test("천공의 초월자가 쓰면 한동안 아무도 건물을 쓸 수 없다", () => {
  const { game, others, mafia, use, act, internals, room } = makeJobGame("sky_transcender");
  others[0].position = { ...game.facilities.garage };
  act("facility.action", { action: "garage.tire" }, others[0]);
  use();
  assert.equal(game.civicFacilityTasks.size, 0);
  assert.throws(() => act("facility.action", { action: "garage.tire" }, others[0]), /멈췄습니다/);
  Object.assign(mafia, { position: { x: game.restrooms[0].x, y: game.restrooms[0].y }, bloodRisk: 30 });
  assert.throws(() => act("restroom.clean", { restroomId: game.restrooms[0].id }, mafia), /멈췄습니다/);
  internals.jobEffectsTick(room, Date.now() + 91_000);
  act("facility.action", { action: "garage.tire" }, others[0]);
});

test("광대는 네 칸을 섞어 사람과 시설을 함께 옮기고, 1분 뒤 되돌린다", () => {
  const { game, others, use, internals, room } = makeJobGame("clown");
  const cells = [{ x: 0, y: 0 }, { x: 3, y: 3 }, { x: 8, y: 2 }, { x: 11, y: 11 }];
  others[0].position = { x: 120, y: 340 };
  others[1].position = { x: 6_000, y: 6_000 };
  others[2].position = { x: 3_000, y: 3_000 };
  Object.assign(game.facilities.garage, { x: 1_600, y: 1_700 });
  assert.throws(() => use({ regions: cells.slice(0, 3) }), /4칸/);
  use({ regions: cells });
  const moved = others[0].position;
  assert.notDeepEqual(moved, { x: 120, y: 340 });
  assert.deepEqual([moved.x % 500, moved.y % 500], [120, 340]);
  assert.ok(cells.some((cell) => cell.x === Math.floor(moved.x / 500) && cell.y === Math.floor(moved.y / 500)));
  assert.deepEqual(others[2].position, { x: 3_000, y: 3_000 });
  assert.notEqual(Math.floor(game.facilities.garage.x / 500) * 100 + Math.floor(game.facilities.garage.y / 500), 303);
  internals.jobEffectsTick(room, Date.now() + 61_000);
  assert.deepEqual(others[0].position, { x: 120, y: 340 });
  assert.deepEqual([game.facilities.garage.x, game.facilities.garage.y], [1_600, 1_700]);
  assert.ok(others[1].position.x >= 5_999 && others[1].position.y >= 5_999);
});

test("무술가는 250m 안의 한 명을, 저격수는 세로 2칸의 모두를 역할과 관계없이 암살한다", () => {
  const martial = makeJobGame("martial_artist");
  assert.throws(() => martial.use(), /아무도 없습니다/);
  martial.mafia.position = { x: martial.actor.position.x + 240, y: martial.actor.position.y };
  martial.use();
  assert.equal(martial.mafia.alive, false);
  assert.equal(martial.game.outcome, "citizen", "마지막 마피아가 쓰러지면 시민이 이긴다");

  const sniper = makeJobGame("sniper");
  sniper.actor.position = { x: 1_100, y: 1_100 };
  sniper.others[0].position = { x: 1_200, y: 600 };
  sniper.others[1].position = { x: 1_300, y: 1_400 };
  sniper.others[2].position = { x: 1_600, y: 1_100 };
  assert.throws(() => sniper.use({ regions: [{ x: 2, y: 1 }, { x: 3, y: 1 }] }), /세로/);
  assert.throws(() => sniper.use({ regions: [{ x: 2, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 3 }] }), /2칸/);
  sniper.use({ regions: [{ x: 2, y: 2 }, { x: 2, y: 1 }] });
  assert.deepEqual(sniper.others.map((player) => player.alive), [false, false, true, true, true, true]);
  assert.ok(sniper.actor.alive);
});

test("마피아 저격수는 칸을 고를 수 없고 지도 어딘가의 세로 2칸을 무작위로 쏜다", () => {
  const spots = new Set();
  let hits = 0;
  for (let attempt = 0; attempt < 600; attempt += 1) {
    const { game, use, actor, others } = makeJobGame("sniper", "mafia");
    game.groundSeal = { cells: [{ x: 5, y: 5 }], until: Date.now() + 60_000 };
    for (const player of game.players) player.position = { x: 1_200, y: 1_200 };
    // 화면을 고쳐 칸을 보내도 따르지 않는다.
    use({ regions: [{ x: 2, y: 2 }, { x: 2, y: 3 }] });
    const { post: shot } = game.socialPending.find(({ post }) => /저격수/.test(post.text));
    const [x, y] = [Math.floor(shot.x / 500), Math.floor(shot.y / 500)];
    spots.add(`${x}:${y}`);
    assert.ok(y <= 10 && !(x === 5 && (y === 5 || y === 4)), "봉쇄된 칸에는 맞지 않는다");
    const hit = x === 2 && (y === 1 || y === 2);
    assert.ok(others.every((player) => player.alive === !hit));
    assert.ok(actor.alive);
    if (hit) hits += 1;
  }
  assert.ok(spots.size > 100 && hits < 60, `${spots.size}곳, ${hits}번 명중`);

  const { game, actor, internals } = makeJobGame("sniper", "mafia");
  game.liveStartedAt = Date.now() - 600_000;
  let planned = null;
  for (let attempt = 0; attempt < 300 && !planned; attempt += 1) planned = internals.planJobAbility(game, actor, Date.now());
  assert.deepEqual(planned?.data, {}, "봇과 AUTO도 칸을 고르지 않는다");
});

test("마피아의 피는 암살할 때마다 새 난수만큼 쌓이고 100에서 멈추며, 본인에게만 보인다", () => {
  const { room, internals, game, others, mafia: killer, view } = makeJobGame("civilian", "mafia");
  const added = [];
  let before = 0;
  for (const target of others.slice(0, 2)) {
    target.position = { ...killer.position };
    target.positionHistory = [];
    assert.ok(internals.applyAssassination(room, killer, target, killer.id));
    added.push(killer.bloodRisk - before);
    before = killer.bloodRisk;
  }
  assert.ok(added.every((amount) => amount >= 5 && amount <= 25), added.join(", "));
  assert.equal(view(killer).myBloodRisk, killer.bloodRisk);
  assert.equal(view(others[2]).myBloodRisk, 0);

  killer.bloodRisk = 30;
  const [bystander] = internals.nearbyBystanders(game, killer.position, 200, 1);
  assert.ok(internals.applyBystanderAssassination(room, killer, { ...bystander, position: { ...killer.position }, isBystander: true }, killer.id));
  assert.ok(killer.bloodRisk >= 35 && killer.bloodRisk <= 55, String(killer.bloodRisk));

  killer.bloodRisk = 10;
  Object.assign(others[2], { position: { ...killer.position }, positionHistory: [], soupBloodBonus: 20 });
  internals.applyAssassination(room, killer, others[2], killer.id);
  assert.ok(killer.bloodRisk >= 35 && killer.bloodRisk <= 55, "순두부를 먹은 만큼 더 묻는다");
  killer.bloodRisk = 98;
  Object.assign(others[3], { position: { ...killer.position }, positionHistory: [] });
  game.ended = false;
  internals.applyAssassination(room, killer, others[3], killer.id);
  assert.equal(killer.bloodRisk, 100);
});

test("저격수, 무술가, 폭탄, 틱택토로 암살해도 마피아에게만 피가 묻는다", () => {
  const between = (value, low, high, label) => assert.ok(value >= low && value <= high, `${label}: ${value}`);
  for (const role of ["mafia", "citizen"]) {
    const [low, high] = role === "mafia" ? [5, 25] : [0, 0];

    const martial = makeJobGame("martial_artist", role);
    martial.others[0].position = { ...martial.actor.position };
    martial.use();
    assert.equal(martial.others[0].alive, false);
    between(martial.actor.bloodRisk, low, high, "무술가");

    const bomb = makeJobGame("bomber", role);
    bomb.others[0].position = { x: 1_100, y: 1_100 };
    bomb.others[1].position = { x: 1_100, y: 1_100 };
    bomb.use({ regions: [{ x: 2, y: 2 }] });
    assert.ok(!("ownerId" in bomb.view(bomb.others[0]).world.bombs[0]), "누가 놓았는지는 보내지 않는다");
    withRandom(0, () => bomb.internals.jobEffectsTick(bomb.room, Date.now() + 19_000));
    assert.deepEqual(bomb.others.slice(0, 2).map((player) => player.alive), [false, false]);
    between(bomb.actor.bloodRisk, low * 2, high * 2, "폭탄으로 두 명");

    const master = makeJobGame("game_master", role);
    master.use();
    const rival = master.game.players.find((player) => player.id === master.game.ticTacToe.rivalId);
    master.act("gamemaster.play", { cell: 0 });
    master.internals.jobEffectsTick(master.room, Date.now() + 36_000);
    assert.equal(rival.alive, false);
    between(master.actor.bloodRisk, low, high, "틱택토");
  }

  // 마피아가 상대로 불려 나와 이겨도 피가 묻는다.
  const rival = makeJobGame("game_master");
  rival.use();
  rival.internals.jobEffectsTick(rival.room, Date.now() + 36_000);
  assert.equal(rival.actor.alive, false);
  between(rival.mafia.bloodRisk, 5, 25, "틱택토 상대");

  // 폭탄을 놓고 죽은 마피아에게는 묻지 않는다.
  const dead = makeJobGame("bomber", "mafia");
  dead.others[0].position = { x: 1_100, y: 1_100 };
  dead.use({ regions: [{ x: 2, y: 2 }] });
  dead.actor.alive = false;
  withRandom(0, () => dead.internals.jobEffectsTick(dead.room, Date.now() + 19_000));
  assert.equal(dead.others[0].alive, false);
  assert.equal(dead.actor.bloodRisk, 0);

  // 저격은 마피아면 어디에 맞을지 알 수 없으므로 여러 번 쏘아 맞았을 때만 본다.
  let hits = 0;
  for (let attempt = 0; attempt < 2_000 && hits < 3; attempt += 1) {
    const sniper = makeJobGame("sniper", "mafia");
    sniper.others[0].position = { x: 1_200, y: 1_200 };
    sniper.others.slice(1).forEach((player) => { player.position = { ...sniper.actor.position }; });
    sniper.use();
    const killed = sniper.others.filter((player) => !player.alive).length;
    if (killed) hits += 1;
    between(sniper.actor.bloodRisk, killed ? Math.min(100, killed * 5) : 0, Math.min(100, killed * 25), "저격수");
  }
  assert.ok(hits, "한 번은 맞아야 한다");
  const shooter = makeJobGame("sniper");
  shooter.others[0].position = { x: 1_100, y: 1_100 };
  shooter.use({ regions: [{ x: 2, y: 2 }, { x: 2, y: 1 }] });
  assert.equal(shooter.others[0].alive, false);
  assert.equal(shooter.actor.bloodRisk, 0);
});

test("시민 감시자가 고른 칸의 사람은 모두에게 실시간으로 보인다", () => {
  const { actor, others, use, view, game } = makeJobGame("watcher");
  const seen = (viewer) => view(viewer).nearbyCoordinates.find((item) => item.id === others[4].id);
  others[4].position = { x: 5_100, y: 600 };
  assert.equal(seen(actor).live, false);
  use({ regions: [{ x: 10, y: 1 }] });
  assert.deepEqual([seen(actor).live, seen(actor).x], [true, 5_100]);
  assert.deepEqual([seen(others[0]).live, seen(others[0]).x], [true, 5_100]);
  assert.deepEqual(view(others[0]).world.watchedCells, [{ x: 10, y: 1 }]);
  assert.match(view(others[4]).privateNotices.at(-1).text, /감시하기 시작/);
  actor.position = { x: 5_200, y: 700 };
  assert.equal(seen(actor).live, false, "500m 안에서는 이름 없는 핀으로만 보인다");
  game.powerActiveUntil = Date.now() + 60_000;
  assert.equal(seen(actor), undefined);
});

test("마피아 감시자가 고른 칸에 있는 사람의 위치는 마피아에게만 보이고, 접근 알림은 그대로 간다", () => {
  const { actor, mafia, others, use, view, game, internals, room } = makeJobGame("watcher");
  Object.assign(actor, { role: "mafia" });
  Object.assign(mafia, { role: "citizen" });
  Object.assign(game, { mafiaId: actor.id, mafiaIds: [actor.id] });
  const [target, viewer, near] = others;
  target.position = { x: 5_100, y: 600 };
  target.positionHistory = [{ at: Date.now() - 100_000, position: { x: 4_100, y: 600 } }, { at: Date.now() - 10_000, position: { x: 5_100, y: 600 } }];
  use({ regions: [{ x: 10, y: 1 }] });
  const seen = (player) => view(player).nearbyCoordinates.find((item) => item.id === target.id);
  assert.deepEqual([seen(viewer).live, seen(viewer).x], [false, 4_100], "가린 칸의 기록은 지워지고 그 전 기록만 남는다");
  assert.deepEqual([seen(actor).live, seen(actor).x], [true, 5_100]);
  assert.deepEqual(view(viewer).world.watchedCells, [{ x: 10, y: 1 }], "마피아가 가렸다는 것은 알 수 없다");
  assert.equal(view(actor).world.watchedCells[0].hides, true);
  // 가린 칸에 있는 동안에는 새 기록이 남지 않는다.
  const count = target.positionHistory.length;
  target.nextLocationSnapshotAt = Date.now() - 1;
  internals.advanceWorld(room, Date.now());
  assert.equal(target.positionHistory.length, count);
  // 가린 칸의 마피아는 빨간 핀이 뜨지 않지만 다가왔다는 것은 알린다.
  near.position = { x: 5_100, y: 1_050 };
  actor.position = { x: 5_200, y: 900 };
  assert.equal(view(near).nearbyPings.filter((ping) => ping.kind === "mafia").length, 0);
  assert.equal(view(near).mafiaNearUnseen, true);
  assert.equal(view(viewer).mafiaNearUnseen, false);
  actor.position = { x: 5_200, y: 1_100 };
  assert.equal(view(near).nearbyPings.filter((ping) => ping.kind === "mafia").length, 1);
  assert.equal(view(near).mafiaNearUnseen, false);
});

test("환술사의 가짜 위치는 다음 위치 기록 한 번에만 남고, 가까이 있는 사람은 속지 않는다", () => {
  const { room, internals, game, actor, mafia, others, view, use } = makeJobGame("illusionist");
  const now = Date.now(), real = { x: 3_000, y: 3_000 }, fake = { x: 700, y: 900 };
  Object.assign(actor, { position: { ...real }, nextLocationSnapshotAt: now });
  mafia.position = { x: 5_800, y: 300 };
  assert.throws(() => use({ x: "a", y: 1 }), "지도에서 고른 자리여야 한다");
  use(fake);
  assert.deepEqual(view(actor).world.illusion, fake);
  assert.equal(view(mafia).world.illusion, null, "가짜라는 것은 나만 안다");
  assert.equal([...game.socialPending, ...game.socialFeed].length, 0, "아무에게도 알리지 않는다");
  assert.throws(() => use(fake), /뒤에 다시/);
  const spot = (viewer) => { const found = view(viewer).nearbyCoordinates.find((item) => item.id === actor.id); return [found.x, found.y]; };
  assert.deepEqual(spot(mafia), [real.x, real.y], "기록이 남기 전에는 진짜 자리가 보인다");
  internals.advanceWorld(room, now);
  assert.deepEqual(actor.positionHistory.at(-1).position, fake);
  assert.deepEqual(spot(others[0]), [fake.x, fake.y], "시민이 보는 기록");
  assert.deepEqual(spot(mafia), [fake.x, fake.y], "마피아가 보는 지도");
  mafia.position = { x: real.x + 300, y: real.y };
  assert.deepEqual(spot(mafia), [real.x, real.y], "가까이 온 마피아는 속지 않는다");
  mafia.position = { x: 5_800, y: 300 };
  actor.nextLocationSnapshotAt = now + 1;
  internals.advanceWorld(room, now + 1);
  assert.deepEqual(actor.positionHistory.at(-1).position, real, "다음 기록에는 진짜 자리가 남는다");
  assert.equal(actor.illusion, null);
});

test("유저몬 마스터는 500m 안의 사람을 모아 두었다가 한 명을 곁으로 부른다", () => {
  const { actor, others, mafia, view, use, game } = makeJobGame("usermon_master");
  actor.position = { x: 3_000, y: 3_000 };
  others.forEach((player, index) => { player.position = { x: 300 + index * 700, y: 300 }; });
  assert.throws(() => use({ skill: "collect" }), /새로 모을 사람이 없습니다/);
  others[0].position = { x: 3_300, y: 3_000 };
  mafia.position = { x: 3_000, y: 3_400 };
  use({ skill: "collect" });
  const mine = view(actor).collection;
  assert.equal(mine.length, 2);
  assert.deepEqual(mine.map((item) => item.nickname).sort(), [others[0].nickname, mafia.nickname].sort(), "모은 사람은 이름으로 보인다");
  assert.ok(!JSON.stringify(mine).includes(mafia.id) && !JSON.stringify(mine).includes("mafia"), "누가 마피아인지는 알리지 않는다");
  assert.equal(view(others[1]).collection.length, 0);
  assert.throws(() => use({ skill: "collect" }), /뒤에 다시/);
  others[0].position = { x: 300, y: 300 };
  const key = actor.collection.find((item) => item.targetId === others[0].id).key;
  assert.throws(() => use({ skill: "summon", key: "없음" }), /골라 주세요/);
  use({ skill: "summon", key });
  assert.ok(Math.hypot(others[0].position.x - 3_000, others[0].position.y - 3_000) <= 500, "모으기를 기다리는 동안에도 부를 수 있다");
  assert.match(view(others[0]).privateNotices.at(-1).text, /곁으로 불렀습니다/);
  assert.throws(() => use({ skill: "summon", key }), /뒤에 다시/);
  assert.equal(game.socialPending.length, 0);
});

test("공연무술 달인은 비급이 있는 곳에 가서 얻고, 하나씩 쓴다", () => {
  const { room, internals, game, actor, others, view, use } = makeJobGame("stage_fighter");
  const now = Date.now();
  actor.position = { x: 3_000, y: 3_000 };
  others.forEach((player, index) => { player.position = { x: 300 + index * 700, y: 300 }; });
  assert.throws(() => use({ skill: "flash", x: 3_100, y: 3_000 }), /아직 얻지 못한/);
  internals.jobEffectsTick(room, now + 30_000);
  assert.equal(actor.moveSpots.length, 1);
  const [spot] = actor.moveSpots;
  assert.ok(Math.hypot(spot.x - 3_000, spot.y - 3_000) <= 2_000);
  assert.equal(view(actor).world.moves.length, 1);
  assert.equal(view(others[0]).world.moves.length, 0, "나에게만 보인다");
  internals.jobEffectsTick(room, now + 60_000);
  assert.equal(actor.moveSpots.length, 1, "6분마다 하나씩 나타난다");
  actor.position = { x: spot.x, y: spot.y };
  internals.jobEffectsTick(room, now + 61_000);
  assert.equal(actor.moveCounts[spot.kind], 1);
  assert.equal(actor.moveSpots.length, 0);
  assert.match(view(actor).privateNotices.at(-1).text, /비급 \[.+\]을 얻었습니다/);

  Object.assign(actor, { position: { x: 3_000, y: 3_000 }, moveCounts: { flash: 1, kick: 2, stomp: 1 } });
  assert.throws(() => use({ skill: "flash", x: 4_600, y: 3_000 }), /1500m/);
  use({ skill: "flash", x: 4_400, y: 3_000 });
  assert.deepEqual([actor.position.x, actor.moveCounts.flash], [4_400, 0]);
  assert.throws(() => use({ skill: "kick" }), /아무도 없습니다/);
  others[0].position = { x: 4_500, y: 3_000 };
  use({ skill: "kick" });
  const flown = Math.hypot(others[0].position.x - 4_500, others[0].position.y - 3_000);
  assert.ok(flown >= 499 && flown <= 1_501, `날아간 거리 ${flown}`);
  assert.match(view(others[0]).privateNotices.at(-1).text, /날아갔습니다/);
  assert.ok(!view(actor).privateNotices.at(-1).text.includes(others[0].nickname), "누구를 맞혔는지는 알 수 없다");
  use({ skill: "stomp" });
  assert.equal(game.groundSeal.cells.length, 2);
  for (const cell of game.groundSeal.cells) assert.ok(Math.hypot(cell.x * 500 + 250 - 4_400, cell.y * 500 + 250 - 3_000) <= 1_000);
  assert.ok(game.groundSeal.until - Date.now() <= 30_000);
  const [cell] = game.groundSeal.cells;
  others[1].position = { x: cell.x * 500 + 250, y: cell.y * 500 + 250 };
  assert.ok(internals.frozenUntil(game, others[1], Date.now()));
  assert.equal(internals.frozenUntil(game, actor, Date.now()) || 0, 0);
  assert.equal(actor.moveCounts.stomp, 0);
});

test("5분도 안 되어 다시 쓸 수 있는 능력은 SNS에 나오지 않고 당한 사람에게만 알린다", () => {
  const skillPosts = (game) => [...game.socialPending.map((item) => item.post), ...game.socialFeed].filter((post) => post.kind === "skill");
  const swap = makeJobGame("dimension_swapper");
  swap.use({ targetId: swap.others[0].id });
  assert.equal(skillPosts(swap.game).length, 0);
  assert.match(swap.view(swap.others[0]).privateNotices.at(-1).text, /자리를 바꿨습니다/);
  assert.equal(swap.view(swap.others[1]).privateNotices.length, 0);

  const bomb = makeJobGame("bomber");
  bomb.others[0].position = { x: 250, y: 250 };
  bomb.use({ regions: [{ x: 0, y: 0 }] });
  const random = Math.random;
  Math.random = () => 0;
  try { bomb.internals.jobEffectsTick(bomb.room, Date.now() + 19_000); } finally { Math.random = random; }
  assert.equal(skillPosts(bomb.game).length, 0);
  assert.equal(bomb.others[0].alive, false);
  const death = (viewer) => bomb.view(viewer).messages.find((message) => message.kind === "death");
  assert.equal(death(bomb.others[0]).quiet, undefined, "당한 사람에게는 음성이 나온다");
  assert.equal(death(bomb.others[1]).quiet, true);

  const shared = makeJobGame("influencer");
  shared.use({ regions: [{ x: 5, y: 5 }] });
  assert.equal(skillPosts(shared.game).length, 1);
});

test("스킬 알림은 당한 사람과 알림 설정에 그 칸을 넣은 사람에게만 가고, 큰 필드 스킬은 모두에게 간다", () => {
  const texts = (scene, player) => scene.view(player).privateNotices.map((notice) => notice.text);
  const watch = (scene, player, target, cells) => scene.act("subscriptions.set", { rules: [{ targetId: target.id, cells }] }, player);
  const skillAlerts = (scene, player) => scene.view(player).subscriptionAlerts.filter((alert) => alert.kind === "skill");

  const master = makeJobGame("game_master");
  master.use({});
  assert.equal(texts(master, master.mafia).length, 1);
  assert.equal(texts(master, master.others[0]).length, 0);
  assert.ok(!master.view(master.others[0]).messages.some((message) => /틱택토/.test(message.text)));

  // others[0]은 봉쇄한 칸 안에, 나머지는 밖에 있다.
  const seal = makeJobGame("earth_transcender");
  seal.others[0].position = { x: 1_100, y: 1_100 };
  seal.use({ regions: [{ x: 2, y: 2 }, { x: 3, y: 2 }] });
  assert.deepEqual(texts(seal, seal.others[0]).map((text) => /움직일 수 없습니다/.test(text)), [true]);
  assert.deepEqual(texts(seal, seal.others[1]), ["대지의 초월자가 땅을 봉쇄했습니다."]);
  assert.equal(texts(seal, seal.actor).length, 0);
  for (const [job, data] of [["sky_transcender", {}], ["architect", { facilityId: "church", x: 3_000, y: 3_000 }], ["clown", { regions: [0, 1, 2, 3].map((x) => ({ x, y: 0 })) }]]) {
    const scene = makeJobGame(job);
    scene.use(data);
    assert.equal(texts(scene, scene.others[1]).length, 1, job);
  }

  // 함께 고른 참가자가 멀리 있어도 칸만 맞으면 알린다.
  for (const [job, data] of [["influencer", { regions: [{ x: 7, y: 7 }] }], ["bomber", { regions: [{ x: 7, y: 7 }] }], ["watcher", { regions: [{ x: 7, y: 7 }] }]]) {
    const scene = makeJobGame(job);
    watch(scene, scene.others[0], scene.others[3], [{ x: 6, y: 6 }, { x: 7, y: 7 }]);
    watch(scene, scene.others[1], scene.others[3], [{ x: 1, y: 1 }]);
    scene.use(data);
    assert.equal(texts(scene, scene.others[0]).length, 1, job);
    assert.match(texts(scene, scene.others[0])[0], /^알림 설정한 8-8칸: /);
    assert.equal(skillAlerts(scene, scene.others[0]).length, 1, job);
    assert.equal(texts(scene, scene.others[1]).length, 0, job);
    assert.equal(texts(scene, scene.others[2]).length, 0, job);
  }
  const agitator = makeJobGame("agitator");
  watch(agitator, agitator.others[0], agitator.others[3], [{ x: 7, y: 7 }]);
  agitator.act("agitator.boost", { regions: [{ x: 7, y: 7 }] });
  assert.equal(texts(agitator, agitator.others[0]).length, 1);
  assert.equal(texts(agitator, agitator.others[1]).length, 0);
  const warden = makeJobGame("warden");
  warden.others[3].position = { x: 3_600, y: 3_600 };
  watch(warden, warden.others[0], warden.others[2], [{ x: 7, y: 7 }]);
  warden.use({ targetId: warden.others[3].id });
  assert.equal(texts(warden, warden.others[0]).length, 1);
  assert.equal(texts(warden, warden.others[1]).length, 0);
  // SNS 글이 같은 칸에 올라와도 알림은 하나뿐이다.
  warden.internals.jobEffectsTick(warden.room, Date.now());
  warden.game.socialFeed.push(...warden.game.socialPending.splice(0).map((item) => item.post));
  assert.equal(warden.view(warden.others[0]).subscriptionAlerts.length, 1);

  // 지도에 보이지 않는 스킬과, 정전 때문에 지도에서 안 보이는 스킬은 알리지 않는다. 폭탄은 정전 중에도 보인다.
  const walker = makeJobGame("dimension_walker");
  watch(walker, walker.others[0], walker.others[3], [{ x: 7, y: 7 }]);
  walker.use({ x: 3_600, y: 3_600 });
  assert.equal(texts(walker, walker.others[0]).length, 0);
  for (const [job, count] of [["watcher", 0], ["bomber", 1]]) {
    const scene = makeJobGame(job);
    scene.game.powerActiveUntil = Date.now() + 60_000;
    watch(scene, scene.others[0], scene.others[3], [{ x: 7, y: 7 }]);
    scene.use({ regions: [{ x: 7, y: 7 }] });
    assert.equal(texts(scene, scene.others[0]).length, count, job);
  }
});

test("봇과 AUTO는 새 직업 능력을 규칙에 맞게 쓴다", () => {
  const Now = Date.now();
  const scenes = {
    influencer: ({ others }) => { others[0].positionHistory = [{ at: Now, position: { x: 5_000, y: 500 } }]; }, watcher: () => {},
    bomber: ({ actor, mafia }) => { actor.position = { x: 1_400, y: 1_250 }; mafia.position = { x: 1_600, y: 1_250 }; },
    ninja: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    martial_artist: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    sniper: ({ actor, mafia }) => { actor.position = { x: 1_400, y: 1_250 }; mafia.position = { x: 1_600, y: 1_250 }; },
    dimension_walker: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    dimension_swapper: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    clown: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    doctor: ({ others }) => Object.assign(others[0], { alive: false, spectating: true, assassinatedAt: Now - 60_000 }),
    warden: ({ actor, others }) => { actor.brain = { sightings: new Map(), influence: new Map(), known: new Set([others[2].id]) }; },
    dimension_exiler: ({ actor, others }) => { actor.brain = { sightings: new Map(), influence: new Map(), known: new Set([others[2].id]) }; },
    earth_transcender: ({ game }) => game.socialFeed.push({ id: "w", kind: "witness", at: Now - 5_000, x: 2_600, y: 2_600, text: "" }),
    sky_transcender: ({ game }) => game.socialFeed.push({ id: "b", kind: "blood", at: Now - 5_000, x: 2_600, y: 2_600, text: "" }),
    architect: ({ actor, game }) => { actor.assistantGoalId = "garage"; Object.assign(game.facilities.garage, { x: actor.position.x, y: actor.position.y - 3_000 }); },
    game_master: () => {}, illusionist: () => {},
    pirate: ({ actor, others }) => { others[0].coins = 1; others[0].position = { x: actor.position.x + 100, y: actor.position.y }; },
    trader: ({ actor }) => { actor.coins = 1; },
    astronaut: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    streamer: ({ actor, mafia }) => { mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
    usermon_master: ({ actor, others }) => { actor.collectReadyAt = 0; others[0].position = { x: actor.position.x + 200, y: actor.position.y }; },
    stage_fighter: ({ actor, mafia }) => { actor.moveCounts = { flash: 1, kick: 1, stomp: 1 }; mafia.position = { x: actor.position.x + 200, y: actor.position.y }; },
  };
  for (const [jobId, setUp] of Object.entries(scenes)) {
    const context = makeJobGame(jobId);
    Object.assign(context.game, { liveStartedAt: Now - 600_000 });
    Object.assign(context.actor, { jobReadyAt: 0, botHunterNoticeAt: Now }); // 가까이 온 마피아를 이미 알아챘다
    setUp(context);
    let planned = null;
    for (let attempt = 0; attempt < 300 && !planned; attempt += 1) planned = context.internals.planJobAbility(context.game, context.actor, Now);
    assert.ok(planned, `${jobId}: 쓸 때를 찾지 못했다`);
    assert.doesNotThrow(() => context.use(planned.data), `${jobId}: 고른 내용이 규칙에 맞지 않는다`);
  }
});

test("해적의 골드는 모두가 줍고, 무역 사장의 골드는 본인만 보고 줍는다", () => {
  const Now = Date.now();
  const pirate = makeJobGame("pirate");
  pirate.game.golds = [];
  pirate.actor.goldRefillAt = undefined;
  pirate.internals.goldTick(pirate.game, Now);
  assert.equal(pirate.game.golds.length, 4);
  const [spot] = pirate.game.golds, [thief] = pirate.others;
  assert.equal(pirate.view(thief).world.golds.length, 4);
  thief.position = { x: spot.x, y: spot.y };
  pirate.internals.goldTick(pirate.game, Now);
  assert.equal(thief.coins, 1);
  assert.equal(pirate.game.golds.length, 3);
  pirate.internals.goldTick(pirate.game, Now + 179_000);
  assert.equal(pirate.game.golds.length, 3, "3분이 지나야 다시 떨어진다");
  thief.position = { x: 10, y: 10 };
  pirate.internals.goldTick(pirate.game, Now + 181_000);
  assert.equal(pirate.game.golds.length, 4);
  // 코인을 가진 사람이 250m 안에 있어야 빼앗는다.
  pirate.actor.position = { x: 3_000, y: 3_000 };
  thief.position = { x: 4_000, y: 3_000 };
  assert.throws(() => pirate.use({}), /코인을 가진 사람이 없습니다/);
  thief.position = { x: 3_200, y: 3_000 };
  pirate.use({});
  assert.deepEqual([pirate.actor.coins, thief.coins], [1, 0]);
  assert.ok(!pirate.actor.privateNotices.some((notice) => notice.text.includes(thief.nickname)), "누구에게서 빼앗았는지 알리지 않는다");

  const trader = makeJobGame("trader");
  trader.game.golds = [];
  trader.internals.goldTick(trader.game, Now);
  assert.equal(trader.view(trader.actor).world.golds.length, 12);
  assert.equal(trader.view(trader.others[0]).world.golds.length, 0);
  assert.throws(() => trader.use({ targetId: trader.others[0].id }), /골드를 주워/);
  trader.actor.coins = 1;
  trader.use({ targetId: trader.others[0].id });
  assert.deepEqual([trader.actor.coins, trader.others[0].coins], [0, 1]);
});

test("코인 1개는 고른 시설의 성장 5번과 같고, 마피아는 정비소에만 쓴다", () => {
  const Now = Date.now();
  const { room, internals, actor, others, mafia } = makeJobGame("trader");
  Object.assign(actor, { coins: 3, tireChanges: 0, soupBloodBonus: 0, locationSampleIntervalMs: 60_000 });
  for (const place of ["garage", "restaurant", "church"]) internals.useCoin(room, actor, place, Now);
  assert.deepEqual([actor.coins, actor.tireChanges, actor.soupBloodBonus, actor.locationSampleIntervalMs], [0, 5, 5, 35_000]);
  assert.throws(() => internals.useCoin(room, others[0], "garage", Now), /코인이 없습니다/);
  mafia.coins = 1;
  assert.throws(() => internals.useCoin(room, mafia, "church", Now), /정비소에만/);
  internals.useCoin(room, mafia, "garage", Now);
  assert.equal(mafia.tireChanges, 5);
});

test("우주정거장에 있는 동안에는 안 보이고 암살당하지 않지만, 채팅과 투표 말고는 아무것도 못 한다", () => {
  const Now = Date.now();
  const { room, internals, actor, mafia, view, use, game } = makeJobGame("astronaut");
  mafia.position = { ...actor.position };
  use({});
  assert.ok(internals.inStation(actor, Now) && internals.isHidden(actor, Now));
  assert.equal(internals.applyAssassination(room, mafia, actor, mafia.id, Now), false);
  const seen = view(mafia).nearbyCoordinates.find((item) => item.id === actor.id);
  assert.ok(!seen || !seen.live);
  assert.ok(view(actor).stationUntil > Now);
  const act = (action, data = {}) => internals.handleGameAction({ session: { playerId: actor.id } }, room, { action, data }, { broadcast: false });
  assert.throws(() => act("transport.destination", { x: 100, y: 100 }), /우주정거장/);
  assert.doesNotThrow(() => act("game.chat", { text: "여기는 정거장" }));
  act("station.leave");
  assert.equal(internals.inStation(actor, Now), false);
  assert.throws(() => use({}), /횟수를 모두/);
  assert.equal(game.ended, false);
});

test("스트리머가 방송하면 모두가 스트리머와 그 주위의 핀을 보고, 정전이면 못 본다", () => {
  const Now = Date.now();
  const { actor, others, mafia, view, use, game } = makeJobGame("streamer");
  const [far] = others;
  far.position = { x: 5_500, y: 5_500 };
  actor.position = { x: 1_000, y: 1_000 };
  mafia.position = { x: 1_100, y: 1_000 };
  assert.deepEqual(view(far).streamPings, []);
  use({});
  const shown = view(far);
  const caster = shown.nearbyCoordinates.find((item) => item.id === actor.id);
  assert.deepEqual([caster.live, caster.x, Boolean(caster.broadcastUntil)], [true, 1_000, true]);
  assert.deepEqual(shown.streamPings.filter((pin) => pin.kind === "mafia"), [{ kind: "mafia", x: 1_100, y: 1_000 }]);
  assert.ok(!JSON.stringify(shown.streamPings).includes(mafia.nickname));
  game.powerActiveUntil = Now + 60_000;
  assert.deepEqual(view(far).streamPings, []);
});

test("틱택토를 두는 봇은 이길 자리에 두고 질 자리를 막는다", () => {
  assert.equal(BotEngine.ticTacToeMove(["a", "a", "", "b", "b", "", "", "", ""], "a"), 2);
  assert.equal(BotEngine.ticTacToeMove(["a", "a", "", "b", "", "", "", "", ""], "b", () => 0), 2);
  assert.equal(BotEngine.ticTacToeWinner(["a", "b", "a", "a", "b", "b", "b", "a", "a"]), "draw");
});

test("게임 중에 나간 사람의 자리는 봇이 그대로 이어받고, 사람이 없으면 게임이 끝난다", () => {
  const { room, internals } = makeHarness();
  const { game } = room;
  internals.rooms.set(room.id, room);
  const friend = { id: "friend", nickname: "친구", connected: true, isBot: false, jobId: "civilian", rankingKey: "friend" };
  const spare = game.players.find((player) => player.isBot);
  room.members.delete(spare.id);
  room.members.set(friend.id, friend);
  Object.assign(spare, friend, { controlMode: "manual" });
  const me = game.players.find((player) => player.id === "human_host");
  me.role = "mafia";
  Object.assign(game, { mafiaId: me.id, mafiaIds: [me.id] });
  const before = { position: { ...me.position }, count: game.players.length, history: me.positionHistory };
  game.ticTacToe = null;
  internals.leaveActiveGame(room, me);
  assert.ok(internals.rooms.has(room.id) && !game.ended, "마피아가 나가도 게임은 이어진다");
  assert.equal(game.players.length, before.count);
  assert.deepEqual([me.isBot, me.role, me.nickname, me.position, me.positionHistory], [true, "mafia", "테스트유저", before.position, before.history]);
  assert.equal(room.hostId, friend.id);
  assert.match(game.messages.at(-1).text, /봇이 이어받았습니다/);
  const seen = internals.snapshotFor(room, friend.id);
  assert.ok(!JSON.stringify(seen).includes('"role":"mafia"'), "이어받은 봇의 역할이 드러나지 않는다");
  // 이어받은 봇이 실제로 움직인다.
  const start = { ...me.position };
  let moved = false;
  for (let at = Date.now(), step = 0; step < 240 && !moved && !game.ended; step += 1) { internals.tickRoom(room, at += 1_000); moved = me.position.x !== start.x || me.position.y !== start.y; }
  assert.ok(moved || game.ended);
  if (game.ended) return;
  internals.leaveActiveGame(room, spare);
  assert.equal(internals.rooms.has(room.id), false);
});

test("연결이 끊긴 채 돌아오지 않으면 나간 것으로 보고, 판이 끝나면 이어받은 봇은 방에서 나간다", () => {
  const { room, internals } = makeHarness();
  const { game } = room;
  internals.rooms.set(room.id, room);
  const friend = { id: "friend", nickname: "친구", connected: true, isBot: false, jobId: "civilian", rankingKey: "friend" };
  const spare = game.players.find((player) => player.isBot);
  room.members.delete(spare.id);
  room.members.set(friend.id, friend);
  Object.assign(spare, friend, { controlMode: "manual" });
  game.players.find((player) => player.isBot).role = "mafia";
  const now = Date.now();
  Object.assign(friend, { connected: false, disconnectedAt: now });
  internals.tickRoom(room, now + 60_000);
  assert.equal(spare.isBot, false, "잠깐 끊긴 사람은 기다린다");
  internals.tickRoom(room, now + 91_000);
  assert.equal(spare.isBot, true);
  assert.equal(room.members.get("friend").isBot, true);
  if (!game.ended) internals.endGame(room, "citizen", "시험");
  assert.equal(room.members.has("friend"), false);
  assert.ok(room.members.has("human_host"));
});

test("셋 이상 모이면 마피아가 와도 빨간 핀과 알림이 없고, 암살한 마피아는 기다리지 않는다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, [mafia, first, second, far] = game.players;
  game.players.forEach((player) => { player.role = "citizen"; player.position = { x: 5_500, y: 5_500 }; player.transit = null; });
  makeMafia(game, mafia);
  const view = (player) => internals.snapshotFor(room, player.id).game;
  const kill = (targetId) => internals.handleGameAction(actAs(mafia), room, { action: "mafia.assassinate", data: { targetId } }, { broadcast: false });
  mafia.position = { x: 1_000, y: 1_000 };
  first.position = { x: 1_010, y: 1_000 };
  // 단둘이면 빨간 핀이 보인다.
  assert.deepEqual(view(first).nearbyPings.map((ping) => ping.kind), ["mafia"]);
  // 한 명이 더 오면 누가 마피아인지 알 수 없다. 버스를 타고 지나가도 다른 사람처럼 버스로만 보인다.
  second.position = { x: 1_000, y: 1_015 };
  assert.deepEqual(view(first).nearbyPings.map((ping) => ping.kind), ["player", "player"]);
  assert.equal(view(first).mafiaNearUnseen, false);
  mafia.transit = { id: "bus", startedAt: Date.now(), nextMoveAt: Date.now() + 9e5, destination: { x: 1_000, y: 1_000 }, direction: 0 };
  assert.equal(view(first).nearbyPings.length, 1);
  assert.ok(view(first).world.vehicles.some((vehicle) => vehicle.id === "bus" && vehicle.driverId === null));
  mafia.transit = null;
  // 숨은 사람은 세지 않는다. 그러지 않으면 누가 숨어 있는지 드러난다.
  second.hiddenUntil = Date.now() + 60_000;
  assert.deepEqual(view(first).nearbyPings.map((ping) => ping.kind), ["mafia"]);
  second.hiddenUntil = 0;
  // 곁에 시민이 더 있으면 바로 또 암살할 수 있고, 아무도 남지 않으면 1분을 기다린다.
  kill(first.id);
  assert.ok(mafia.assassinationReadyAt <= Date.now());
  kill(second.id);
  assert.equal(second.alive, false);
  assert.ok(mafia.assassinationReadyAt > Date.now() + 55_000);
  far.position = { ...mafia.position };
  assert.throws(() => kill(far.id), /암살 대기 시간/);
});

test("사람을 암살하면 1분을 기다리고, 목격한 행인은 그동안에도 막을 수 있다", () => {
  const { room, internals } = makeHarness();
  const { game } = room, [mafia, first, second] = game.players;
  game.players.forEach((player) => { player.role = "citizen"; });
  makeMafia(game, mafia);
  const kill = (targetId) => internals.handleGameAction(actAs(mafia), room, { action: "mafia.assassinate", data: { targetId } }, { broadcast: false });
  // 나머지는 멀리 둔다. 곁에 다른 시민이 있으면 기다리지 않기 때문이다.
  for (const player of game.players) player.position = { x: 5_500, y: 5_500 };
  mafia.position = { x: 500, y: 500 };
  first.position = { ...mafia.position };
  kill(first.id);
  second.position = { ...mafia.position };
  assert.equal(first.alive, false);
  const readyAt = mafia.assassinationReadyAt;
  assert.ok(Math.abs(readyAt - Date.now() - 60_000) < 1_000);
  assert.throws(() => kill(second.id), /암살 대기 시간/);
  assert.equal(second.alive, true);
  // 행인을 막아도 사람을 암살하는 대기 시간은 그대로다.
  const [bystander] = internals.nearbyBystanders(game, mafia.position, 500, 1);
  mafia.position = { ...bystander.position };
  kill(bystander.id);
  assert.ok(game.bystanderDeaths.has(bystander.id));
  assert.equal(mafia.assassinationReadyAt, readyAt);
  second.position = { ...mafia.position };
  assert.throws(() => kill(second.id), /암살 대기 시간/);
  mafia.assassinationReadyAt = Date.now() - 1;
  kill(second.id);
  assert.equal(second.alive, false);
});

test("스토리 실전에서 주인공은 두 번 다시 일어나고, 세 번째에는 바로 끝난다", () => {
  const { internals } = makeHarness();
  const room = internals.openStory({ playerId: "hero", nickname: "주인공", ip: "test", adultOrGuardian: true }, 2, { style: "classic" });
  const { game } = room, hero = game.players.find((player) => player.id === "hero"), mafia = game.players.find((player) => player.role === "mafia");
  let now = Date.now() + 10_000;
  game.phase = "live"; game.endsAt = now + 600_000;
  for (const player of game.players) player.botNextActionAt = player.botNextAssassinationAt = now + 9e6;
  for (const left of [1, 0]) {
    hero.position = { ...mafia.position }; mafia.transit = hero.transit = null;
    assert.equal(internals.applyAssassination(room, mafia, hero, mafia.id, now), true);
    internals.tickRoom(room, now);
    assert.equal(game.ended, false, "주인공이 쓰러져도 바로 지지 않는다");
    internals.tickRoom(room, now += 6_500);
    assert.equal(hero.alive, true);
    assert.equal(room.storyRaises, left);
    hero.position = { ...mafia.position };
    assert.equal(internals.applyAssassination(room, mafia, hero, mafia.id, now), false, "일어난 뒤 1분은 노리지 못한다");
    hero.safeUntil = 0;
  }
  hero.position = { ...mafia.position };
  internals.applyAssassination(room, mafia, hero, mafia.id, now);
  internals.tickRoom(room, now); internals.tickRoom(room, now += 6_500);
  assert.equal(game.ended, true);
  assert.equal(game.outcome, "mafia");
  internals.rooms.delete(room.id);
  // 진 판을 다시 하면 기회가 늘어난다.
  const again = internals.openStory({ playerId: "hero2", nickname: "주인공", ip: "test", adultOrGuardian: true }, 2, { style: "classic", tries: 9 });
  assert.equal(again.storyRaises, 5);
  internals.rooms.delete(again.id);
});

test("보스는 저마다 바라는 것이 하나씩 있고, 세 언어로 적혀 있으며 서로 겹치지 않는다", () => {
  const STORY = require("./story-words.js"), wants = [];
  for (const [world, arts] of Object.entries(STORY.ARTS)) for (const number of Object.keys(arts)) {
    const words = STORY.WANTS[world]?.[number]?.split("|") || [];
    assert.equal(words.filter((text) => text.trim()).length, 3, `${world}-${number}`);
    assert.ok(!/[가-힣]/.test(words[1] + words[2]), `${world}-${number}`);
    wants.push(words[0]);
  }
  assert.equal(new Set(wants).size, wants.length);
});

// 기술을 한 번 쓴 실전을 만든다. run(ms) 은 기술을 쓴 뒤로 그만큼 시간을 흘려보낸다.
function artFight(internals, world, stage, kind, { round = 0, lonely = false, prepare = null } = {}) {
  const room = internals.openStory({ playerId: `hero-${world}-${stage}-${round}-${lonely}`, nickname: "주인공", ip: "test", adultOrGuardian: true }, Number(stage), { style: world, lang: "en" });
  const { game } = room, hero = game.players.find((player) => player.id === room.hostId), boss = game.players.find((player) => player.storyBoss), others = game.players.filter((player) => player !== boss);
  let now = Date.now() + 90_000;
  game.phase = "live"; game.liveStartedAt = now - 60_000; game.endsAt = now + 600_000;
  const spot = () => ({ x: 500 + Math.round(Math.random() * 5_000), y: 500 + Math.round(Math.random() * 5_000) });
  for (const player of game.players) Object.assign(player, { transit: null, position: spot(), positionHistory: Array.from({ length: 6 }, (_, index) => ({ at: now - 180_000 + index * 25_000, position: spot() })) });
  if (["scent", "shell", "breakpoint"].includes(kind)) Object.assign(others.find((player) => player !== hero), { alive: false, assassinatedAt: now - 5_000 });
  if (lonely) for (const player of others.filter((item) => item !== hero && item.alive).slice(1)) Object.assign(player, { alive: false, assassinatedAt: now - 9_000 });
  prepare?.({ room, game, hero, boss, others, now });
  const before = new Map(game.players.map((player) => [player.id, { ...player.position }]));
  room.storyPhase = 2; room.storyArtAt = now;
  for (let tries = 0; tries < 40 && !room.storyArt; tries += 1) internals.storyArtTick(room, boss, now = Math.max(now, room.storyArtAt));
  const at = now, living = others.filter((player) => player.alive);
  return { room, game, hero, boss, others, living, before, at, bots: living.filter((player) => player !== hero), art: room.storyArt, named: () => room.storyArt.names.flat().map((name) => game.players.find((player) => player.nickname === name)),
    run(ms) { while (now < at + ms) { now += 500; room.storyArtAt = Infinity; internals.storyArtTick(room, boss, now); } return now; } };
}

test("보스의 고유 기술은 모두 쓸 수 있고, 빈틈의 설명과 피하는 방법이 실제와 늘 맞는다", () => {
  const STORY = require("./story-words.js"), { internals } = makeHarness();
  const far = (one, two) => Math.hypot(one.x - two.x, one.y - two.y), cell = (point) => `${Math.floor(point.x / 500)}:${Math.floor(point.y / 500)}`;
  const last = (player) => player.positionHistory.at(-1), near = (people, point) => [...people].sort((one, two) => far(one.position, point) - far(two.position, point));
  const inZone = (point, zone) => point.x >= zone.x && Math.min(point.x, 5_999) < zone.x + zone.w && point.y >= zone.y && Math.min(point.y, 5_999) < zone.y + zone.h, rooted = (player, now) => Number(player.rootedUntil || 0) > now;
  // 기록을 일부러 끊거나 늦게 남기는 기술
  const LATE = ["photo", "shade", "coach", "scent", "swap", "party", "panic", "curfew", "vanish", "cards", "masks", "magnify", "seek", "gift", "letter", "eyes", "mark", "potato", "wipe", "pillar", "lava", "shell", "siren", "fireworks", "roster", "lasso", "headcount", "heat", "rewind", "breakpoint", "guise", "steal", "admin", "ring", "overtime", "closing", "balance", "chairs", "ink", "signal", "scanline"];
  // 빈틈의 글이 말하는 그대로인지 하나씩 본다.
  const checks = {
    redlight({ boss, hero, living, before, run }) { const now = run(14_500), moved = [boss, ...living].filter((player) => far(last(player).position, before.get(player.id)) > 300); assert.ok(moved.includes(boss) && moved.length === 2 && !moved.includes(hero)); assert.ok(last(boss).at >= now - 500); },
    photo({ room, game, boss, at, run }) { assert.ok(game.powerActiveUntil > at); run(45_500); assert.ok(room.storyArt.spots.length === 1 && far(room.storyArt.spots[0], last(boss).position) <= 301); },
    coach({ room, boss, named, at, run }) { const [rider] = named(); assert.ok(rider.hiddenUntil > at && rider !== boss); run(15_000); assert.ok(far(rider.position, boss.position) <= 481 && far(room.storyArt.spots[0], rider.position) <= 1 && !rider.hiddenUntil); },
    ember({ game, boss, living, art, at }) { assert.ok(game.buildingsOffUntil > at); assert.equal(near([boss, ...living], art.spots[0])[0], boss); },
    hug({ boss, living, named, run }) { run(30_500); const [held] = named(), same = (player) => player.positionHistory.filter((item) => boss.positionHistory.some((mine) => mine.at === item.at && far(mine.position, item.position) < 1)).length; assert.equal(same(held), 3); assert.ok(living.every((player) => player === held || same(player) === 0)); },
    lullaby({ boss, living, named, at }) { assert.equal(named()[0], near(living, boss.position)[0]); assert.ok(named().every((player) => rooted(player, at))); },
    jam({ boss, named, at }) { const sum = (player) => named().reduce((total, other) => total + far(player.position, other.position), 0); assert.ok(named().includes(boss) && named().length >= 3); assert.ok(named().every((player) => player === boss || sum(player) > sum(boss) + 100)); assert.ok(named().every((player) => rooted(player, at))); },
    still({ game, boss, before, at, run }) { assert.ok(boss.rootedUntil > at + 40_000 && game.powerActiveUntil > at); run(44_000); assert.deepEqual(last(boss).position, before.get(boss.id)); assert.ok(last(boss).at > at); },
    push({ boss, living, before }) { assert.ok(far(boss.position, before.get(boss.id)) <= 1); for (const player of living) if (far(before.get(player.id), boss.position) <= 1_200) assert.ok(far(player.position, before.get(player.id)) >= 700); },
    encore({ game, boss, art, named, run }) { const [stage] = art.spots; run(14_500); assert.ok(named().includes(boss) && far(boss.position, stage) <= 701); for (const player of named()) if (player !== boss) assert.ok(far(player.position, stage) > 1_199); assert.ok(new Set(game.botSpeech.map((item) => item.botId)).has(boss.id)); },
    bind({ boss, art }) { assert.ok(far(art.spots[0], boss.position) <= 1_000); },
    lure({ room, game, hero, boss, art, at, run }) { for (const spot of art.spots) assert.ok(far(spot, boss.position) <= 901); hero.position = { x: art.spots[0].x, y: art.spots[0].y }; internals.goldTick(game, at); assert.ok(hero.coins === 1 && rooted(hero, at + 14_000)); run(45_500); assert.ok(!game.golds.some((gold) => gold.art)); assert.ok(room); },
    streak({ boss, living, art, run }) { run(8_500); const seen = (player) => art.spots.filter((spot) => player.positionHistory.slice(-3).some((item) => cell(item.position) === cell(spot))).length; assert.ok(seen(boss) >= 2); for (const player of living) assert.ok(seen(player) < 2); },
    shade({ room, boss, living, art, at, named }) {
      assert.ok(named().includes(boss) && inZone(boss.position, art.zones[0])); for (const player of [boss, ...living]) assert.equal(last(player).at < at, inZone(player.position, art.zones[0]));
      const first = named(); room.storyArtAt = at + 95_000; internals.storyArtTick(room, boss, at + 95_000);
      assert.ok(room.storyArt.id !== art.id && named().includes(boss) && named().every((player) => first.includes(player))); assert.notEqual(room.storyArt.zones[0].w, art.zones[0].w);
    },
    deadlock({ room, boss, named, run }) { const all = named(); assert.ok(room.storyArt.names.length === 2 && all.length === 4 && all.includes(boss)); const now = run(12_500); assert.ok(named().length === 2 && named().includes(boss)); for (const player of all) assert.equal(rooted(player, now), named().includes(player)); },
    dump({ game, boss, art, at }) { assert.ok(game.buildingsOffUntil > at && Math.abs(parseInt(art.names[1], 10) - far(art.spots[0], boss.position)) <= 6); assert.equal(near(Object.values(game.facilities).map((place) => ({ position: place, name: place.name })), boss.position)[0].name, art.names[0]); },
    // ----- 여기부터는 빈틈 없는 기술이다. 제때 피하면 벗어나고, 피하지 못하면 걸리는지를 본다. 홀수 판에는 피하고 짝수 판에는 가만히 있는다. -----
    scent({ hero, boss, others }, round) { const scene = others.find((player) => !player.alive).position; assert.ok(far(boss.position, round % 2 ? hero.position : scene) <= 221); },
    swap({ game, living, boss, before }) { for (const player of [boss, ...living]) assert.ok(far(player.position, before.get(player.id)) > 1 && [...before.values()].some((spot) => far(spot, player.position) <= 1)); assert.ok(game.recordsOffUntil > 0); },
    party({ hero, boss, living, art, run }, round) {
      const [place] = art.spots; if (round % 2) hero.position = { ...place };
      let now = run(25_500); assert.ok([boss, ...living].every((player) => far(player.position, place) <= 501)); assert.equal(rooted(hero, now), round % 2 === 0);
      if (round % 2) hero.position = { x: place.x > 3_000 ? place.x - 900 : place.x + 900, y: place.y }; now = run(40_500); assert.equal(rooted(hero, now), round % 2 === 0);
    },
    triple({ boss, living, art, run }) { run(28_000); for (const player of [boss, ...living]) assert.ok(player.positionHistory.slice(-4).every((item) => far(item.position, art.spots[0]) <= 1)); },
    panic({ game, boss, living, before }) { for (const player of [boss, ...living]) assert.ok(far(player.position, before.get(player.id)) > 300); assert.ok(game.socialPending.filter((item) => item.post.kind === "skill").length >= 3); },
    // 전화를 받기 전에는 아무도 말할 수 없고, 받으면 바로 돌아온다.
    ring({ room, game, hero, art, at, run }, round) {
      assert.ok(game.mutedUntil > at + 29_000 && game.recordsOffUntil > at + 29_000 && far(hero.position, art.spots[0]) >= 590);
      if (round % 2) { hero.position = { ...art.spots[0] }; run(1_500); assert.ok(game.mutedUntil === 0 && game.recordsOffUntil <= at + 1_500); }
      const now = run(30_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.ok(game.mutedUntil === 0 && room.storyArt.spots.length === 1);
    },
    // 집 밖으로 나가면 반대쪽으로 들어오고, 도장을 찍은 사람만 나간다.
    overtime({ hero, boss, living, art, run }, round) {
      const [zone] = art.zones, [clock] = art.spots, [friend] = living.filter((player) => player !== hero); assert.ok([boss, ...living].every((player) => inZone(player.position, zone)) && inZone(clock, zone) && far(hero.position, clock) >= 300);
      friend.position = { x: zone.x > 3_000 ? zone.x - 40 : zone.x + zone.w + 40, y: friend.position.y }; run(1_000); assert.ok(inZone(friend.position, zone));
      if (round % 2) { hero.position = { x: clock.x, y: clock.y }; run(2_500); hero.position = { x: zone.x > 3_000 ? zone.x - 200 : zone.x + zone.w + 200, y: hero.position.y }; run(5_000); assert.ok(!inZone(hero.position, zone)); }
      const now = run(30_500); assert.equal(rooted(hero, now), round % 2 === 0);
    },
    // 문이 닫힐 때마다 칸이 좁아지고, 끝까지 안에 있어야 벗어난다.
    closing({ room, boss, hero, bots, art, run }, round) {
      assert.ok(!inZone(hero.position, art.zones[0])); let wide = Infinity, now = 0;
      for (const at of [20_500, 33_500, 46_500]) { const [zone] = room.storyArt.zones || []; if (round % 2) { assert.ok(zone.w < wide); wide = zone.w; hero.position = { ...room.storyArt.spots[0] }; } const was = [boss, ...bots].map((player) => ({ ...player.position })); now = run(at); [boss, ...bots].forEach((player, index) => assert.ok(!player.alive || inZone(player.position, zone) || far(player.position, was[index]) > 100)); if (round % 2 === 0) break; }
      assert.equal(rooted(hero, now), round % 2 === 0); assert.equal(room.storyArt.zones.length, 0);
    },
    // 안내에 적힌 수가 실제와 맞고, 딱 맞추면 모두의 위치가 기록된다.
    balance({ boss, hero, living, bots, art, at, run }, round) {
      const [zone] = art.zones, told = hero.privateNotices.at(-1).text.match(/\d+/g).map(Number), count = () => [boss, ...bots].filter((player) => player.alive && inZone(player.position, zone)).length;
      assert.equal(count(), told[1]); assert.notEqual(count() + Number(inZone(hero.position, zone)), told[0]);
      if (round % 2) hero.position = told[0] > told[1] ? { ...art.spots[0] } : { x: zone.x > 3_000 ? zone.x - 100 : zone.x + zone.w + 100, y: hero.position.y };
      const now = run(24_500); assert.equal(rooted(hero, now), round % 2 === 0); if (round % 2) assert.ok([boss, ...living].every((player) => last(player).at > at));
    },
    // 빈 의자는 하나씩 줄고, 남이 앉은 의자는 지도에서 사라진다.
    chairs({ room, hero, art, run }, round) {
      assert.equal(art.spots.length, 4); if (round % 2) hero.position = { ...art.spots[round % 4] };
      run(8_500); assert.equal(room.storyArt.spots.length, 3); if (round % 2) assert.ok(room.storyArt.spots.some((spot) => far(spot, hero.position) <= 1));
      const now = run(28_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.equal(room.storyArt.spots.length, 0);
    },
    // 표시는 10초 뒤에 사라지고, 외운 자리에 가면 기록이 돌아온다.
    ink({ room, game, hero, boss, living, art, at, run }, round) {
      const [mark] = art.spots; assert.ok(far(mark, hero.position) >= 440 && game.recordsOffUntil > at + 30_000);
      run(10_500); assert.equal(room.storyArt.spots.length, 0); if (round % 2) { hero.position = { x: mark.x, y: mark.y }; run(12_500); assert.ok(game.recordsOffUntil <= at + 12_500 && [boss, ...living].every((player) => last(player).at > at)); }
      const now = run(35_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.ok(far(room.storyArt.spots[0], mark) <= 1);
    },
    // 숨은 자리는 화면에 나오지 않고, 다가가면 세지고 멀어지면 약해진다고 알려 준다.
    signal({ room, game, hero, art, at, run }, round) {
      const song = { ...game.songAt }, side = song.x > 3_000 ? -1 : 1, told = () => hero.privateNotices.at(-1).text; assert.equal(art.spots.length, 0);
      for (const [away, when, bars, way] of [[1_500, 3_500, 0, "약해"], [700, 6_500, 2, "세지고"], [300, 9_500, 4, "세지고"], [500, 12_500, 3, "약해"]]) { hero.position = { x: song.x + side * away, y: song.y }; run(when); assert.ok(told().startsWith(`신호 ${bars}칸`) && told().includes(way), told()); }
      if (round % 2) { hero.position = song; run(14_500); assert.ok(game.recordsOffUntil <= at + 14_500); }
      // 헤맨 지 20초가 지나면 지도에서 어느 쪽인지 말해 준다.
      else { run(24_500); assert.ok(told().endsWith(`지도에서 ${side > 0 ? "왼쪽" : "오른쪽"}에 있습니다.`), told()); }
      const now = run(70_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.equal(room.storyArt.spots.length, 1);
    },
    // 선은 1초마다 나아가고, 뚫린 곳에 서 있으면 걸리지 않는다.
    scanline({ room, hero, art, run }, round) {
      assert.equal(art.zones.length, 2); let ever = false; const [one, two] = art.zones, down = one.x === 0 && two.x + two.w === 6_000;
      if (round % 2) hero.position = down ? { x: (one.w + two.x) / 2, y: hero.position.y } : { x: hero.position.x, y: (one.h + two.y) / 2 };
      for (let step = 1; step <= 24; step += 1) { const now = run(step * 1_000 + 100); ever ||= rooted(hero, now); }
      assert.equal(ever, round % 2 === 0); run(25_500); assert.equal((room.storyArt.zones || []).length, 0);
    },
    curfew({ game, hero, run }, round) { const now = run(20_500); assert.equal(rooted(hero, now), round % 2 === 1); assert.ok(Object.values(game.facilities).some((place) => far(place, hero.position) <= 400) === (round % 2 === 1)); },
    vanish({ hero, boss, living, at }) { assert.ok([boss, ...living].every((player) => (player.hiddenUntil > at) === (player !== hero))); assert.ok(last(hero).at >= at); },
    cards({ game, hero, art, before }) { assert.ok(art.spots.length >= 5 && game.tileShuffle && far(hero.position, before.get(hero.id)) > 1); assert.ok(art.spots.some((spot) => cell(spot) === cell(before.get(hero.id)))); },
    masks({ game, hero, named, run }, round) {
      const lost = named(); assert.equal(lost.length, 2);
      if (round % 2) { for (const player of lost) game.messages.push({ id: `call-${player.id}`, controllerId: hero.id, text: `${player.nickname}!` }); run(2_000); assert.equal(named().length, 0); }
      const was = lost.map((player) => ({ ...player.position })), now = run(30_500); assert.equal(rooted(hero, now), round % 2 === 0); lost.forEach((player, index) => assert.ok(round % 2 ? far(player.position, was[index]) <= 1 : far(player.position, hero.position) <= 241));
    },
    magnify({ boss, living, at }) { for (const player of living) assert.equal(last(player).at >= at, [boss, ...living].every((other) => other === player || far(other.position, player.position) > 1_000)); },
    seek({ hero, boss, living, at, art, run }, round) { assert.ok([boss, ...living].every((player) => (player.hiddenUntil > at) === (player !== hero))); if (round % 2) hero.position = { x: art.zones[0].x > 1_000 ? art.zones[0].x - 100 : art.zones[0].x + art.zones[0].w + 100, y: hero.position.y }; const now = run(25_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.ok([boss, ...living].every((player) => Number(player.hiddenUntil || 0) <= now)); },
    gift({ game, hero, art, run }, round) { assert.ok(art.spots.length >= 3); hero.position = round % 2 ? { x: art.spots[0].x > 3_000 ? 50 : 5_950, y: art.spots[0].y > 3_000 ? 50 : 5_950 } : { ...art.spots[0] }; const now = run(24_500); assert.ok(!game.golds.some((gold) => gold.art)); assert.equal(rooted(hero, now), round % 2 === 0); },
    letter({ game, hero, boss, bots, run }, round) {
      const wrote = new Set(game.botSpeech.map((item) => item.botId)); assert.ok([boss, ...bots].every((player) => wrote.has(player.id)));
      const write = (id) => game.messages.push({ id, controllerId: hero.id, text: "답장" });
      if (round % 2) write("reply"); let now = run(20_500); assert.equal(rooted(hero, now), round % 2 === 0);
      hero.rootedUntil = 0; run(23_000); if (round % 3 === 0) write("talk"); now = run(37_500); assert.equal(rooted(hero, now), round % 3 === 0);
    },
    eyes({ game, hero, run }) { const lit = () => game.watchedCells.filter((spot) => spot.art).some((spot) => `${spot.x}:${spot.y}` === cell(hero.position)); assert.ok(lit()); hero.position = { x: 5_999 - hero.position.x, y: 5_999 - hero.position.y }; run(15_500); assert.ok(lit()); run(45_500); assert.ok(!game.watchedCells.some((spot) => spot.art)); },
    mark({ hero, boss, art, run }, round) { assert.ok(art.spots.length >= 3); hero.position = round % 2 ? { x: art.spots[0].x > 3_000 ? 50 : 5_950, y: art.spots[0].y > 3_000 ? 50 : 5_950 } : { ...art.spots[0] }; const now = run(20_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.ok(art.spots.some((spot) => far(spot, boss.position) <= 181)); },
    potato({ hero, boss, living, named, run }, round) {
      assert.deepEqual(named(), [hero]); const [away, friend] = [{ x: 100, y: 100 }, living.find((player) => player !== hero)];
      for (const player of [boss, ...living]) if (player !== hero) player.position = { x: 5_000 - Math.round(Math.random() * 500), y: 5_500 };
      hero.position = round % 2 ? { x: friend.position.x + 200, y: friend.position.y } : away; run(6_000); assert.equal(named()[0] === hero, round % 2 === 0);
      hero.position = away; const now = run(30_500); assert.equal(rooted(hero, now), round % 2 === 0);
    },
    wipe({ game, boss, living, at }) { for (const player of [boss, ...living]) assert.ok(player.positionHistory.length <= 1); assert.ok(game.recordsOffUntil >= at + 29_000); },
    pillar({ hero, art, run }, round) { const [zone] = art.zones; if (round % 2) hero.position = { x: zone.x >= 1_000 ? zone.x - 50 : zone.x + zone.w + 50, y: hero.position.y }; const now = run(15_500); assert.equal(rooted(hero, now), round % 2 === 0); },
    shadow({ boss, living, before, run }) { run(30_500); const people = [boss, ...living]; for (const player of people) assert.ok(far(last(player).position, player.position) > 1 && people.some((other) => other !== player && far(other.position, last(player).position) <= 1)); assert.ok(before.size); },
    lava({ room, hero, art, run }, round) { assert.equal(art.zones.length, 1); if (round % 2) hero.position = { x: art.zones[0].x >= 1_200 ? art.zones[0].x - 1_100 : art.zones[0].x + 1_600, y: hero.position.y }; let now = run(12_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.ok(room.storyArt.zones.length >= 4); now = run(24_500); if (round % 2) assert.equal(rooted(hero, now), false); },
    mirror({ boss, living, before, run }) { for (const player of [boss, ...living]) assert.ok(Math.abs(last(player).position.x - (6_000 - before.get(player.id).x)) <= 1 && last(player).position.y === before.get(player.id).y); run(12_500); for (const player of [boss, ...living]) assert.ok(Math.abs(last(player).position.y - (6_000 - player.position.y)) <= 1); },
    shell({ room, hero, art, run }, round) { const [zone] = art.zones; hero.position = round % 2 ? { x: zone.x > 3_000 ? 100 : 5_900, y: 100 } : { x: zone.x + 100, y: zone.y + 100 }; const now = run(15_500); assert.equal(rooted(hero, now), round % 2 === 0); assert.ok(inZone(hero.position, room.storyArt.zones[0])); },
    siren({ hero, art, run }, round) { const [rock] = art.spots; run(21_500); if (round % 2) hero.position = { x: rock.x > 3_000 ? rock.x - 900 : rock.x + 900, y: rock.y }; else hero.position = { ...rock }; const now = run(26_500); assert.equal(rooted(hero, now), round % 2 === 0); },
    fireworks({ hero, boss, living, run }, round) { const [friend] = living.filter((player) => player !== hero); for (const player of [boss, ...living]) if (player !== hero) player.position = { x: 5_500, y: 5_500 }; hero.position = round % 2 ? { x: friend.position.x - 600, y: friend.position.y } : { x: 300, y: 300 }; const now = run(20_500); assert.equal(rooted(hero, now), round % 2 === 0); },
    roster({ hero, named, art, run }, round) { assert.ok(named().includes(hero) && named().length >= 2); if (round % 2) hero.position = { ...art.spots[0] }; run(3_000); assert.equal(named().includes(hero), round % 2 === 0); const now = run(30_500); assert.equal(rooted(hero, now), round % 2 === 0); },
    lasso({ hero, run }, round) { run(4_000); if (round % 2) hero.position = { x: hero.position.x + 200, y: hero.position.y }; let now = run(13_500); assert.equal(rooted(hero, now), round % 2 === 1); hero.rootedUntil = 0; run(18_000); if (round % 3) hero.position = { x: hero.position.x > 3_000 ? hero.position.x - 400 : hero.position.x + 400, y: hero.position.y }; now = run(27_500); assert.equal(rooted(hero, now), round % 3 === 0); },
    headcount({ game, boss, living, before, at, run }) { assert.ok(living.every((player) => rooted(player, at)) && !rooted(boss, at) && game.recordsOffUntil >= at + 29_000); assert.ok(far(boss.position, before.get(boss.id)) <= 1); const now = run(10_500); assert.ok(living.every((player) => !rooted(player, now))); },
    heat({ hero, run }, round) { let burned = false; for (let step = 1; step <= 6; step += 1) { if (round % 2) hero.position = { x: hero.position.x > 3_000 ? hero.position.x - 200 : hero.position.x + 200, y: hero.position.y }; burned ||= rooted(hero, run(step * 5_000 + 500)); } assert.equal(burned, round % 2 === 0); },
    rewind({ boss, living, before, at }) { for (const player of [boss, ...living]) assert.ok(far(player.position, before.get(player.id)) > 1 && player.positionHistory.every((item) => at - item.at >= 25_000)); },
    breakpoint({ room, game, hero, others, art, run }, round) { const scene = others.find((player) => !player.alive).position, rooms = near(game.restrooms.map((item) => ({ position: item })), scene).slice(0, 2); art.spots.forEach((spot, index) => assert.ok(far(spot, rooms[index].position) <= 1)); hero.position = round % 2 ? { x: art.spots[1].x, y: art.spots[1].y } : { x: scene.x > 3_000 ? 100 : 5_900, y: scene.y > 3_000 ? 100 : 5_900 }; assert.equal(rooted(hero, run(4_000)), round % 2 === 1); run(30_500); const closest = near(game.restrooms.map((item) => ({ position: item })), hero.position)[0].position; assert.ok(far(room.storyArt.spots[0], closest) <= 1); },
    guise({ game, hero, boss, bots, run }) { assert.deepEqual([...game.guises.ids].sort(), [boss, ...bots].map((player) => player.id).sort()); assert.ok(!game.guises.ids.includes(hero.id)); run(40_500); assert.equal(game.guises, null); },
    steal({ game, boss, living, at }) { assert.ok([boss, ...living].every((player) => player.jobReadyAt >= at + 44_000) && game.buildingsOffUntil >= at + 44_000); },
    admin({ game, hero, art, at }) { const places = Object.values(game.facilities); assert.equal(new Set(places.map((place) => `${place.x}:${place.y}`)).size, places.length); assert.ok(places.every((place) => art.spots.some((spot) => far(spot, place) <= 1)) && game.buildingsOffUntil > at && hero.jobReadyAt > at); },
  };
  const used = new Set();
  for (const [world, arts] of Object.entries(STORY.ARTS)) {
    assert.ok(Object.keys(arts).length >= 6, world);
    for (const [stage, [kind]] of Object.entries(arts)) {
      assert.ok(!used.has(kind), `${kind}: 두 보스가 같은 기술을 쓴다`); used.add(kind);
      for (let round = 0; round < 6; round += 1) {
        const fight = artFight(internals, world, stage, kind, { round, prepare({ game, hero }) {
          if (kind === "scent" && round % 2) hero.bloodRisk = 30;
          if (kind === "curfew") hero.position = round % 2 ? { x: game.facilities.power.x + 100, y: game.facilities.power.y } : Array.from({ length: 144 }, (_, index) => ({ x: index % 12 * 500 + 250, y: Math.floor(index / 12) * 500 + 250 })).find((spot) => Object.values(game.facilities).every((place) => far(spot, place) > 900));
        } });
        const label = `${world} ${stage} ${kind}`;
        assert.ok(fight.art, `${label}: 기술을 쓰지 못함`);
        if (!LATE.includes(kind)) assert.ok(fight.game.players.filter((player) => player.alive).every((player) => last(player).at >= fight.at), `${label}: 기록이 빠짐`);
        try { checks[kind](fight, round); } catch (error) { error.message = `${label}: ${error.message}`; throw error; }
        assert.ok(fight.game.socialPending.some((item) => item.post.kind === "skill"), label);
        assert.ok(fight.game.socialPending.filter((item) => item.post.kind === "skill" && item.post.author !== "시스템").every((item) => !/[가-힣]/.test(item.post.text)), `${label}: 영어로 하는 사람에게 한국어가 나옴`);
        internals.rooms.delete(fight.room.id);
      }
      // 사람이 거의 남지 않았을 때도 멈추지 않는다.
      for (let round = 0; round < 3; round += 1) { const fight = artFight(internals, world, stage, kind, { round, lonely: true }); fight.run(61_000); internals.rooms.delete(fight.room.id); }
    }
  }
  assert.deepEqual([...used].sort(), Object.keys(internals.BOSS_ARTS).sort());
  // 빈틈은 브론즈와 실버 보스에게만 있다.
  assert.deepEqual(Object.keys(STORY.HOLES).sort(), Object.values(STORY.ARTS).flatMap((arts) => [arts[4][0], arts[8][0]]).sort());
});

test("골드 보스부터는 기술을 아무리 써도 보스만 도드라지지 않는다", () => {
  const STORY = require("./story-words.js"), { internals } = makeHarness(), far = (one, two) => Math.hypot(one.x - two.x, one.y - two.y), rounds = 60;
  // 화면에 남는 것으로만 잰다. 어느 하나라도 보스와 다른 봇의 비율이 크게 다르면 그것이 빈틈이 된다.
  const signs = {
    "새 기록이 남음": (player, { at }) => player.positionHistory.some((item) => item.at >= at),
    "기록의 자리가 바뀜": (player, { at, start }) => { const fresh = player.positionHistory.filter((item) => item.at >= at); return fresh.length > 0 && far(fresh.at(-1).position, start.get(player)) > 300; },
    "다른 사람과 같은 자리": (player, { people }) => people.some((other) => other !== player && other.positionHistory.length && player.positionHistory.length && far(other.positionHistory.at(-1).position, player.positionHistory.at(-1).position) <= 1),
    "옛 기록이 많이 남음": (player) => player.positionHistory.filter((item) => item.old).length >= 4,
    "이름이 적힘": (player, { seen }) => seen.has(player.nickname),
    "멀리 옮겨짐": (player, { start }) => far(player.position, start.get(player)) > 1_300,
  };
  for (const [world, arts] of Object.entries(STORY.ARTS)) for (const [stage, [kind]] of Object.entries(arts)) {
    // 내가 마피아인 실전(12편)에서는 쫓아오는 보스가 처음부터 누구인지 보인다.
    if (STORY.HOLES[kind] || Number(stage) === 12) continue;
    const boss = {}, rest = {}, count = { boss: 0, rest: 0 };
    for (let round = 0; round < rounds; round += 1) {
      const fight = artFight(internals, world, stage, kind, { round, prepare({ room, game }) { room.storyArtCount = round % 3; for (const player of game.players) for (const item of player.positionHistory) item.old = true; } });
      const start = new Map(fight.game.players.map((player) => [player, fight.before.get(player.id)])), seen = new Set(fight.room.storyArt.names.flat());
      for (let step = 1; step <= 12; step += 1) { fight.run(step * 5_000); for (const name of fight.room.storyArt.names.flat()) seen.add(name); }
      const people = [fight.boss, ...fight.living].filter((player) => player !== fight.hero);
      for (const player of people) { const side = player === fight.boss ? boss : rest; count[player === fight.boss ? "boss" : "rest"] += 1; for (const [name, sign] of Object.entries(signs)) side[name] = (side[name] || 0) + Number(sign(player, { at: fight.at, start, people, seen })); }
      internals.rooms.delete(fight.room.id);
    }
    for (const name of Object.keys(signs)) { const gap = Math.abs(boss[name] / count.boss - rest[name] / count.rest); assert.ok(gap < 0.3, `${world} ${stage} ${kind}: ${name} ${Math.round(boss[name] / count.boss * 100)}% 대 ${Math.round(rest[name] / count.rest * 100)}%`); }
  }
});

test("투표하는 동안에는 보스의 기술이 멈췄다가 이어지고, 보스가 쓰러지면 남은 일은 일어나지 않는다", () => {
  const { internals } = makeHarness();
  const fight = artFight(internals, "classic", 8, "photo");
  fight.run(20_000);
  fight.game.voteState.status = "active"; fight.run(60_000); assert.equal(fight.room.storyArt.spots.length, 0);
  fight.game.voteState.status = "idle"; fight.run(80_000); assert.equal(fight.room.storyArt.spots.length, 0);
  fight.run(87_000); assert.equal(fight.room.storyArt.spots.length, 1);
  const other = artFight(internals, "dev", 14, "guise");
  other.boss.alive = false; other.run(1_000); assert.equal(other.game.guises, null); assert.equal(other.room.storySteps.length, 0);
  for (const { room } of [fight, other]) internals.rooms.delete(room.id);
});

test("봇은 사람이 말한 근거를 기록과 맞춰 보고, 사실이면 따라 투표하고 거짓이면 믿지 않는다", () => {
  const { room, internals } = makeHarness(), { game } = room, now = Date.now(), me = game.players[0], bots = game.players.filter((player) => player.isBot);
  const spot = { x: 3_000, y: 3_000 }, [near, away, ...rest] = bots;
  for (const player of game.players) Object.assign(player, { role: "citizen", jobId: "civilian", alive: true, skill: 0, position: { ...spot }, positionHistory: [{ at: now - 60_000, position: { x: 5_800, y: 5_800 } }], brain: { sightings: new Map(), influence: new Map(), lastClaim: null } });
  near.positionHistory = [{ at: now - 60_000, position: { x: 3_100, y: 3_050 } }];
  makeMafia(game, near);
  game.phase = "live";
  game.socialFeed = [{ id: "사건", kind: "witness", at: now - 60_000, seenAt: now - 60_000, ...spot, text: "" }];
  const ask = (target) => {
    game.botSpeech = [];
    internals.handleGameAction(actAs(me), room, { action: "game.chat", data: { text: `${target.nickname} 의심돼요 사건 때 근처에 있었어요 왜 안 믿어요` } }, { broadcast: false });
    internals.botInteractionTick(room, Date.now());
    internals.openVoteProposal(game, me, target, "사건 때 근처에 있었어요", false, Date.now());
    game.voteState.approvals = new Set(game.players.map((player) => player.id));
    internals.beginVote(room);
    for (const player of game.players) player.botNextBallotAt = player.isBot && player !== target && player.role === "citizen" ? 1 : 0;
    const votes = [], set = game.voteState.ballots.set.bind(game.voteState.ballots);
    game.voteState.ballots.set = (id, ballot) => { votes.push(ballot.choices[0]); return set(id, ballot); };
    withRandom(.5, () => internals.botVoteTick(room, Date.now()));
    const answers = game.botSpeech.map((item) => item.text).join(" ");
    game.voteState.status = "idle";
    return { yes: votes.filter((choice) => choice === target.id).length, no: votes.filter((choice) => choice !== target.id).length, answers };
  };
  const lie = ask(away);
  assert.equal(lie.yes, 0, "기록과 다른 말로는 아무도 따라 찍지 않는다");
  assert.ok(lie.answers.length > 0, "기록과 다르다고 대답한다");
  game.leadRecord = new Map();
  const truth = ask(near);
  assert.ok(truth.yes > truth.no, "기록과 맞는 말이면 따라 찍는다");
  assert.ok(rest.length > 0);
});

test("봇마다 하나뿐인 마음의 특징이 세 언어로 있고, 사람이 쓰러질수록 드러나며, 역할로는 달라지지 않는다", () => {
  const { QUIRKS } = require("./bot-words.js"), { quirkIn } = require("./bot-brain.js"), { catalog } = require("./bot-engine.js");
  assert.equal(new Set(catalog.map((bot) => require("./cast.js").note(bot.nickname).mind)).size, catalog.length);
  for (const { castId } of catalog) for (const intent of ["quiet", "blackout", "voteWrong"]) {
    const words = QUIRKS[castId][intent].split("|");
    assert.equal(words.length, 3, castId);
    for (const text of words) assert.ok(text.length > 3 && text.length < 90, `${castId}: ${text}`);
  }
  const castId = catalog[0].castId, always = () => 0, shy = () => 0.3;
  assert.equal(quirkIn({ castId }, "quiet", 0, shy), null);
  assert.ok(quirkIn({ castId }, "quiet", 2, shy).ja);
  assert.deepEqual(quirkIn({ castId, role: "mafia" }, "quiet", 1, always), quirkIn({ castId, role: "citizen" }, "quiet", 1, always));
  const bot = { castId };
  assert.ok(quirkIn(bot, "quiet", 1, always));
  assert.equal(quirkIn(bot, "quiet", 1, always), null);
  assert.equal(quirkIn(bot, "suspectSeen", 5, always), null);
});

test("봇은 저마다 이야기의 인물이고, 게임 버릇·속마음·마음의 특징이 모두 다르게 있다", () => {
  const CAST = require("./cast.js"), BotMind = require("./bot-mind.js"), { QUIRKS } = require("./bot-words.js"), { catalog, PLAY } = require("./bot-engine.js");
  const ways = new Set();
  for (const bot of catalog) {
    const [world, id] = bot.castId.split("-");
    assert.equal(CAST.IDS.get(bot.nickname), bot.castId, bot.nickname);
    if (world !== "extra") assert.ok(CAST.heroOf(world, id), bot.castId);
    for (const lang of ["ko", "en", "ja"]) { const note = CAST.note(bot.nickname, lang); assert.ok(note.from && note.habit && note.mind, `${bot.castId} ${lang}`); }
    assert.ok(BotMind.PATTERNS[BotMind.OF[bot.castId]], bot.castId);
    for (const intent of ["early", "focus", "low", "snap", "calm"]) assert.equal(QUIRKS[bot.castId][intent].split("|").length, 3, `${bot.castId} ${intent}`);
    ways.add(JSON.stringify([BotMind.OF[bot.castId], PLAY[bot.castId]]));
  }
  assert.equal(ways.size, catalog.length);
});

test("봇이 빠져들면 티어 한 단계 위, 가라앉거나 무너지면 한 단계 아래의 판단을 한다", () => {
  const BotMind = require("./bot-mind.js"), { TIERS } = require("./progress.js"), step = 1 / (TIERS.length - 2), now = 1_000_000;
  const bot = { castId: "cyber-neon", skill: step * 2 };
  assert.equal(BotBrain.skillOf(bot, now), bot.skill);
  const mind = BotMind.open(bot, now);
  mind.goal = { kind: "place" };
  let entered = 0;
  for (let second = 0; second < 60 && !entered; second += 1) { mind.drive = 0.7; if (BotMind.pass(bot, now + second * 1000, 1) === "focus") entered = second; }
  assert.ok(entered > 0 && Math.abs(BotBrain.skillOf(bot, now + entered * 1000 + 1) - step * 3) < 1e-9);
  Object.assign(mind, { focusUntil: 0, low: 0.8 });
  assert.ok(Math.abs(BotBrain.skillOf(bot, now) - step) < 1e-9);
  // 우울한 사람은 같은 일에도 덜 들뜨고 더 오래 쉰다.
  const sad = { castId: "extra-coco" }, wild = { castId: "dev-pi" };
  for (const one of [sad, wild]) { BotMind.open(one, now); BotMind.cheer(one, 0.2); BotMind.hurt(one, 0.4); }
  assert.ok(wild.mind.drive > sad.mind.drive && BotMind.restless(sad) > BotMind.restless(wild));
  // 확인을 되풀이하는 사람은 볼수록 확신이 줄고, 성급한 사람은 적은 확신으로도 나선다.
  const checker = { castId: "classic-mio" }, leaper = { castId: "extra-eri" };
  for (const one of [checker, leaper]) { BotMind.open(one, now); one.mind.drive = 0.5; }
  const before = BotMind.caution(checker); checker.mind.looks = 6;
  assert.ok(BotMind.caution(checker) > before && BotMind.caution(leaper) < 0);
});

test("핑크핑크의 봇은 겉으로 티를 내지 않다가 한꺼번에 무너지고, 그동안 입버릇이 사라진다", () => {
  const BotMind = require("./bot-mind.js"), now = Date.now(), pink = BotEngine.catalog.filter((bot) => bot.castId.startsWith("pink-"));
  assert.ok(pink.length >= 3);
  for (const { castId, personality } of pink) {
    const bot = { id: castId, castId, botPersonality: personality };
    BotMind.open(bot, now);
    // 스트레스와 우울이 가득해도 겉으로는 드러나지 않는다.
    Object.assign(bot.mind, { stress: 5, low: 0.9 });
    assert.equal(BotMind.pass(bot, now, 1), ""); assert.equal(BotMind.isBroken(bot), false);
    BotMind.drift(bot, 1);
    assert.equal(BotMind.isBroken(bot), true);
    const before = BotBrain.voiceOf(bot).habit;
    bot.mind.until = Date.now() + 60_000;
    assert.ok(before > 0 && BotBrain.voiceOf(bot).habit === 0 && BotBrain.voiceOf(bot).laugh === 0);
  }
  const other = { castId: "dev-pi" };
  BotMind.open(other, now); BotMind.drift(other, 1);
  assert.equal(other.mind.far, 0);
});
