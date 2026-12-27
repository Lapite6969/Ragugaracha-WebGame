"use strict";

// 마스터 티어 AI를 봇끼리 두는 연습 판으로 가르쳐 ai-model.json을 만든다.
//   node tools/train-ai.js <세대 수> <세대마다 둘 판 수> [이어서 배울 모델]
//   node tools/train-ai.js prep <묶음 수> <묶음마다 둘 판 수>   준비 시간(금지, 직업, 시작 위치)과 기록만 배운다. 게임 중의 판단은 그대로 둔다
//   node tools/train-ai.js test <판 수> [모델] [티어 번호 0~5]   그 티어 봇끼리 둘 때의 승률만 잰다
const { fork } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const root = path.join(__dirname, "..");
const Ai = require("../ai-commander.js");
const STUDY = .5;

function playGames({ model, games, study, picks, level = 5 }) {
  process.env.NODE_ENV = "test";
  let clock = 1.8e12;
  Date.now = () => clock;
  const Engine = require("../bot-engine.js");
  const { createOnlineMultiplayer } = require("../online-multiplayer.js");
  const ai = { open: (world) => Ai.createCommander(world, model, { study }), plan: () => Ai.createPlanner(model), recall: () => Ai.createRecall(model), finish() {} };
  let hooks;
  createOnlineMultiplayer({ ai, testHooks: (value) => { hooks = value; } });
  const results = [];
  for (let index = 0; index < games; index += 1) {
    const members = new Map([["watcher", { id: "watcher", nickname: "구경꾼", connected: true, isBot: false, jobId: "civilian", rankingKey: "watcher", controlMode: "manual", ready: true }]]);
    for (const bot of [...Engine.catalog].sort(() => Math.random() - .5).slice(0, 12)) members.set(bot.id, { ...bot, botPersonality: bot.personality, isBot: true, connected: true, rankingKey: bot.id, jobId: "civilian", randomJob: true });
    const room = { id: `T${index}`, name: "연습", hostId: "watcher", members, durationMinutes: 30, mafiaCount: 2, botLevel: level, randomJobs: false, bannedJobs: new Set(), maxPlayers: 30, chat: [] };
    // 준비 시간도 실제와 같이 보낸다. 사람 자리는 비워 두고 봇끼리 둔다.
    hooks.openPrep(room, [...members.keys()].filter((id) => id !== "watcher"), clock);
    while (!room.game) { clock += 500; hooks.tickRoom(room, clock); }
    while (room.game.players.find((player) => player.id === "watcher").role === "mafia") hooks.newGame(room);
    const game = room.game;
    if (level < 5) for (const player of game.players) player.skill = Math.min(1, level / 4);
    game.players = game.players.filter((player) => player.id !== "watcher");
    const from = clock;
    while (!game.ended && clock - from < 32 * 60_000) { clock += 1000; hooks.tickRoom(room, clock); }
    const lesson = game.commander?.lesson(game);
    results.push({ ...(lesson ? { samples: lesson.samples.sort(() => Math.random() - .5).slice(0, picks), tried: lesson.tried, reward: lesson.reward, prep: Ai.prepLesson(game) } : {}), citizen: game.outcome === "citizen", minutes: (clock - from) / 60_000, votes: game.voteState.attemptsUsed, dead: game.deaths.length });
  }
  return results;
}

// 컴퓨터를 쓰는 데 방해되지 않게 낮은 순위로 돈다.
if (process.send) os.setPriority(10);
if (process.send) process.on("disconnect", () => process.exit());
if (process.send) process.on("message", (job) => process.send(playGames(job)));
else main();

async function main() {
  const [mode, count = "400", from, level = "5"] = process.argv.slice(2);
  const file = process.env.AI_MODEL || path.join(root, "ai-model.json");
  const start = (mode !== "prep" && from) || (fs.existsSync(file) ? file : null);
  const model = start ? Ai.withPrep(JSON.parse(fs.readFileSync(start, "utf8"))) : Ai.freshModel();
  if (!start) model.net = model.net.map((value) => value * .4);
  const workers = Array.from({ length: Math.max(1, os.cpus().length - 1) }, () => fork(__filename));
  const save = () => {
    const short = (value) => Array.isArray(value) ? value.map(short) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, short(item)])) : typeof value === "number" ? Number(value.toFixed(4)) : value;
    fs.writeFileSync(file, `${JSON.stringify({ ...model, prep: short(model.prep), records: short(model.records) })}\n`);
  };
  const play = (games, study, picks) => Promise.all(workers.map((worker) => new Promise((resolve, reject) => {
    worker.once("message", resolve);
    worker.removeAllListeners("exit");
    worker.once("exit", () => reject(new Error("연습 프로그램이 멈췄습니다.")));
    worker.send({ model, games: Math.ceil(games / workers.length), study, picks, level: Number(level) });
  }))).then((lists) => lists.flat());
  const mean = (list, pick) => list.reduce((sum, item) => sum + Number(pick(item)), 0) / Math.max(1, list.length);
  const line = (list) => `시민 승률 ${(mean(list, (item) => item.citizen) * 100).toFixed(0)}% 평균 ${mean(list, (item) => item.minutes).toFixed(1)}분 투표 ${mean(list, (item) => item.votes).toFixed(1)}번 암살 ${mean(list, (item) => item.dead).toFixed(1)}명`;
  if (mode === "test") console.log(line(await play(Number(count), 0, 0)));
  else if (mode === "prep") {
    Object.assign(model, Ai.withPrep({}));
    for (let round = 1; round <= Number(count); round += 1) {
      const games = await play(Number(from), 0, 0);
      for (const game of games) Ai.learnPrep(model, game.prep, .05, Infinity);
      console.log(`${round}묶음`, line(games));
    }
    // 연습 기록은 평균만 남기고 가볍게 줄여, 실제 사람들이 둔 판이 빨리 반영되게 한다.
    for (const name of ["ban", "job", "zone", "play"]) for (const row of Object.values(model.records[name])) {
      const scale = Math.min(1, 80 / Math.max(1, row[0]));
      row[0] *= scale;
      row[1] *= scale;
    }
    save();
  }
  else {
    const adam = (size) => ({ first: new Float64Array(size), second: new Float64Array(size), step: 0 });
    const move = (values, slope, memory, rate, limit) => {
      memory.step += 1;
      for (let index = 0; index < values.length; index += 1) {
        memory.first[index] = memory.first[index] * .9 + slope[index] * .1;
        memory.second[index] = memory.second[index] * .99 + slope[index] ** 2 * .01;
        const change = rate * (memory.first[index] / (1 - .9 ** memory.step)) / (Math.sqrt(memory.second[index] / (1 - .99 ** memory.step)) + 1e-8);
        values[index] = Math.max(-limit, Math.min(limit, values[index] - change));
      }
    };
    const memories = { net: adam(Ai.NET_SIZE), citizen: adam(model.genes.citizen.length), mafia: adam(model.genes.mafia.length) };
    let shelf = [];
    for (let generation = 1; generation <= Number(mode); generation += 1) {
      const games = await play(Number(count), STUDY, 14);
      shelf = [...shelf, ...games.flatMap((game) => game.samples)].slice(-60_000);
      let loss = 0, rounds = 0;
      for (let step = 0; step < 260; step += 1) {
        const slope = new Float64Array(Ai.NET_SIZE);
        for (let index = 0; index < 64; index += 1) loss += Ai.gradient(model.net, shelf[Math.floor(Math.random() * shelf.length)], slope);
        rounds += 64;
        for (let index = 0; index < slope.length; index += 1) slope[index] = slope[index] / 64 + model.net[index] * 1e-4;
        move(model.net, slope, memories.net, .004, 8);
      }
      for (const role of ["citizen", "mafia"]) {
        const average = mean(games, (game) => game.reward[role]);
        const slope = model.genes[role].map((_, index) => -mean(games, (game) => (game.reward[role] - average) * game.tried[role][index]) / STUDY);
        move(model.genes[role], slope, memories[role], .2, 5);
        model.average[role] = average;
      }
      for (const game of games) Ai.learnPrep(model, game.prep, .05);
      model.games += games.length;
      model.base = `practice-${model.games}`;
      model.net = model.net.map((value) => Number(value.toFixed(4)));
      for (const role of ["citizen", "mafia"]) model.genes[role] = model.genes[role].map((value) => Number(value.toFixed(3)));
      save();
      console.log(`${generation}세대`, line(games), `오차 ${(loss / rounds).toFixed(3)}`);
    }
    for (const role of ["citizen", "mafia"]) console.log(role, JSON.stringify(Object.fromEntries(Object.entries(Ai.geneValues(role, model.genes[role])).map(([name, value]) => [name, Number(value.toFixed(2))]))));
  }
  for (const worker of workers) { worker.removeAllListeners("exit"); worker.kill(); }
}
