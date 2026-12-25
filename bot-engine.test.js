"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.NODE_ENV = "test";

const BotEngine = require("./bot-engine.js");
const { createOnlineMultiplayer } = require("./online-multiplayer.js");

function makeHarness() {
  let internals;
  createOnlineMultiplayer({ testHooks: (value) => { internals = value; } });
  const host = { id: "human_host", nickname: "테스트유저", connected: true, isBot: false, jobId: "civilian", rankingKey: "human_host" };
  const members = new Map([[host.id, host]]);
  for (const bot of BotEngine.catalog) {
    members.set(bot.id, { ...bot, botPersonality: bot.personality, isBot: true, connected: true, rankingKey: bot.id });
  }
  const room = { id: "test-room", name: "전략 테스트", hostId: host.id, members, durationMinutes: 20, mafiaCount: 1 };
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
  const jobs = ["civilian", "impersonator", "power_worker", "agitator", "social_admin", "politician", "bus_union", "racer"];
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
  assert.equal(checked, 72);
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
  const victim = game.players.find((player) => player.id !== impersonator.id && player.isBot);
  victim.alive = false;
  assert.equal(internals.botUseJobAbility(room, impersonator, now), true);
  assert.equal(impersonator.possessedBodyId, victim.id);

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
