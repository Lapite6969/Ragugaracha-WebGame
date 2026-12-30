"use strict";

// 스토리 모드 실전의 난이도를 잰다. 사람 대신 정한 티어의 봇이 주인공 자리에 앉는다.
//   node tools/story-odds.js <판 수> [주인공 봇의 티어 0~5] [편 번호,편 번호] [스타일]
// 스타일을 적지 않으면 판마다 돌아가며 쓴다(스타일마다 내 직업이 다르다).
const path = require("node:path");
process.env.NODE_ENV = "test";
let clock = 1.8e12;
Date.now = () => clock;
const Engine = require("../bot-engine.js");
const STYLES = Object.keys(require("../story-words.js").JOBS);
const { createOnlineMultiplayer, STORY_STAGES } = require(path.join(__dirname, "..", "online-multiplayer.js"));

const [count = "40", level = "1", only = "", onlyStyle = ""] = process.argv.slice(2);
let hooks;
createOnlineMultiplayer({ testHooks: (value) => { hooks = value; } });
for (const [number, stage] of Object.entries(STORY_STAGES)) {
  if (only && !only.split(",").includes(number)) continue;
  let wins = 0, minutes = 0, alive = 0;
  for (let index = 0; index < Number(count); index += 1) {
    const socket = { readyState: 0, send() {}, session: { playerId: `hero-${number}-${index}`, nickname: "주인공", ip: "test", adultOrGuardian: true } };
    const room = hooks.openStory(socket.session, Number(number), { style: onlyStyle || STYLES[index % STYLES.length] });
    const hero = room.game.players.find((player) => !player.isBot), member = room.members.get(hero.id);
    const personality = Object.keys(Engine.personalities)[index % Object.keys(Engine.personalities).length];
    // 방이 비었다고 닫히지 않도록 구경꾼을 한 명 둔다.
    room.members.set("watcher", { id: "watcher", nickname: "구경꾼", connected: true, isBot: false });
    const seat = { isBot: true, botPersonality: personality, skill: Math.min(1, Number(level) / 4), botNextActionAt: clock + 8_000, botNextAssassinationAt: hero.role === "mafia" ? clock + 60_000 + Math.random() * 60_000 : 0, botNextSabotageAt: clock + 480_000, botNextChatAt: clock + 30_000, botNextProposalAt: clock + 180_000, botNextVoteChatAt: clock + 20_000, botUpgradeNextAt: clock + 120_000, botUpgradeHelpNextAt: clock + 200_000 };
    Object.assign(hero, seat); Object.assign(member, { isBot: true });
    const from = clock;
    while (!room.game.ended && clock - from < 40 * 60_000) { clock += 1_000; hooks.tickRoom(room, clock); }
    hooks.rooms.delete(room.id);
    if (room.game.outcome === stage.role) wins += 1;
    if (hero.alive) alive += 1;
    minutes += (clock - from) / 60_000;
  }
  process.stdout.write(`${number}편 ${stage.role} · 이긴 비율 ${Math.round(wins / count * 100)}% · 끝까지 생존 ${Math.round(alive / count * 100)}% · 평균 ${(minutes / count).toFixed(1)}분\n`);
}
process.exit(0);
