"use strict";

// 직업 캐릭터 그림과 움직임. 그림 파일 없이 작은 캔버스에 점을 찍어 그린다.
// 캐릭터 한 명은 58x58칸이고 발은 (24, 56)에 닿는다. 무대는 160x112칸이다.
const JOB_ART = (() => {
  const INK = "#17131f", WHITE = "#ffffff";
  const HERO_W = 58, HERO_H = 58, STAGE_W = 160, STAGE_H = 112, GROUND = 100, HERO_X = 56, HERO_Y = 44;

  const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const mix = (first, second, amount) => {
    const [a, b] = [channels(first), channels(second)];
    return `#${a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, "0")).join("")}`;
  };
  const dark = (color, amount = .3) => mix(color, "#000000", amount);
  const light = (color, amount = .35) => mix(color, "#ffffff", amount);
  // 같은 번호에는 늘 같은 값이 나오는 난수. 조각이 매번 같은 길로 흩어지게 한다.
  const noise = (seed) => { const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return value - Math.floor(value); };
  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const easeOut = (value) => 1 - (1 - clamp(value)) ** 3;

  /* ---------- 옷차림 ---------- */

  // color: 무대 색, hair/skin/top/bottom/shoe: 몸 색. 나머지는 함수가 덧그린다. r(x, y, 너비, 높이, 색)
  const LOOKS = {
    civilian: { color: "#6aa9c9", hair: "#5a3d2b", top: "#4f8fd0", bottom: "#3b4a66",
      body: (r) => { r(22, 33, 4, 3, WHITE); r(17, 40, 14, 2, light("#4f8fd0")); }, item: phone },
    impersonator: { color: "#8d6bd1", hair: "#2f2a3d", top: "#54407f", bottom: "#2c2540", cape: "#3b2d5e",
      face: (r) => { r(14, 21, 20, 6, WHITE); r(14, 26, 20, 1, "#cfc7dd"); r(17, 22, 5, 4, INK); r(26, 22, 5, 4, INK); r(18, 23, 2, 2, "#ff5d7a"); r(28, 23, 2, 2, "#ff5d7a"); }, item: mask },
    power_worker: { color: "#f2b51d", hair: "#4a2f1d", top: "#f28c28", bottom: "#38507a",
      hat: (r) => { hardHat(r, "#ffd23f"); r(22, 7, 4, 5, "#fff3b0"); }, body: (r) => { r(17, 38, 14, 2, "#fff06a"); r(20, 33, 2, 13, "#fff06a"); r(26, 33, 2, 13, "#fff06a"); }, item: bolt },
    agitator: { color: "#e0483e", hair: "#1f1a1a", top: "#b32d2d", bottom: "#2d2d38",
      hat: (r) => { r(14, 15, 20, 3, "#e8413a"); r(32, 17, 5, 2, "#e8413a"); r(34, 19, 4, 2, "#c02d2a"); }, body: (r) => { r(22, 33, 4, 13, "#e9e2d2"); }, item: megaphone },
    social_admin: { color: "#3aa7e0", hair: "#e0b23c", hairStyle: "long", top: "#ffffff", bottom: "#2c6fb0",
      face: (r) => { r(17, 22, 6, 1, INK); r(25, 22, 6, 1, INK); r(23, 24, 2, 1, INK); r(16, 22, 1, 5, INK); r(31, 22, 1, 5, INK); }, body: (r) => { r(21, 36, 6, 5, "#3aa7e0"); r(22, 37, 4, 1, WHITE); r(22, 39, 2, 1, WHITE); }, item: bubble },
    politician: { color: "#2f5fb3", hair: "#8d8f98", top: "#26345c", bottom: "#1c2645",
      body: (r) => { r(21, 33, 6, 8, WHITE); r(23, 34, 2, 8, "#d23b3b"); r(17, 36, 3, 2, "#ffd23f"); r(18, 38, 1, 2, "#ffd23f"); }, item: ballot },
    bus_union: { color: "#2f9e62", hair: "#33302e", top: "#2f7d57", bottom: "#23402f",
      hat: (r) => cap(r, "#2f7d57", "#ffd23f"), body: (r) => { r(17, 33, 14, 2, "#ffe58a"); r(23, 35, 2, 11, "#ffe58a"); }, item: stopSign },
    racer: { color: "#ef6a1a", hair: "#2b1e18", top: "#e8432f", bottom: "#f4f4f4",
      hat: (r) => { helmet(r, "#e8432f"); r(22, 8, 4, 11, WHITE); r(16, 20, 16, 7, "#4fd1ff"); r(17, 21, 6, 2, WHITE); }, faceless: true, body: (r) => { r(23, 33, 2, 13, WHITE); r(18, 36, 4, 4, WHITE); r(19, 37, 2, 2, INK); }, item: flag },
    influencer: { color: "#ff6fb1", hair: "#ff8ec2", hairStyle: "long", top: "#ffd1e8", bottom: "#8d5bd6",
      face: (r) => { r(16, 21, 7, 5, "#2a2140"); r(25, 21, 7, 5, "#2a2140"); r(23, 22, 2, 1, "#2a2140"); r(17, 22, 2, 1, "#ff9fd0"); r(26, 22, 2, 1, "#ff9fd0"); }, body: (r) => { r(21, 37, 6, 5, "#ff4f8f"); r(22, 36, 1, 1, "#ff4f8f"); r(25, 36, 1, 1, "#ff4f8f"); }, item: selfie },
    bomber: { color: "#e2572b", hair: "#1c1a1a", hairStyle: "spiky", top: "#4a4a4a", bottom: "#5c4632",
      face: (r) => { r(14, 21, 20, 2, "#7a4b2a"); r(16, 20, 7, 6, "#ffb347"); r(25, 20, 7, 6, "#ffb347"); r(17, 21, 5, 4, "#fff2c9"); r(26, 21, 5, 4, "#fff2c9"); r(19, 22, 2, 3, INK); r(28, 22, 2, 3, INK); }, body: (r) => { r(17, 34, 14, 2, "#c98a45"); r(19, 36, 3, 6, "#e23b2e"); r(23, 36, 3, 6, "#e23b2e"); r(27, 36, 3, 6, "#e23b2e"); }, item: bomb },
    doctor: { color: "#2fb98a", hair: "#4b3a63", hairStyle: "bun", top: "#ffffff", bottom: "#8fd6c0", coat: "#ffffff",
      hat: (r) => { r(17, 9, 14, 5, WHITE); r(22, 10, 4, 3, "#e8433f"); }, body: (r) => { r(22, 33, 4, 5, "#9fe0cb"); r(20, 35, 1, 6, "#49555e"); r(27, 35, 1, 4, "#49555e"); r(26, 39, 3, 2, "#49555e"); }, item: medkit },
    ninja: { color: "#4a5fc1", hair: "#22253a", top: "#2a2f4a", bottom: "#22263c", shoe: "#3c4468",
      hat: (r) => { r(13, 11, 22, 11, "#2a2f4a"); r(13, 27, 22, 6, "#2a2f4a"); r(12, 15, 24, 3, "#d63b4a"); r(9, 16, 4, 2, "#d63b4a"); r(6, 18, 4, 2, "#b22d3c"); }, body: (r) => { r(17, 42, 14, 2, "#d63b4a"); r(19, 33, 3, 9, "#3c4468"); }, item: kunai },
    warden: { color: "#3d6e9e", hair: "#3a2a20", top: "#345a85", bottom: "#22354f",
      hat: (r) => cap(r, "#29486d", "#ffd23f"), body: (r) => { r(23, 33, 2, 9, "#1d2f47"); r(18, 36, 3, 3, "#ffd23f"); r(17, 43, 14, 2, INK); r(23, 43, 3, 2, "#ffd23f"); }, item: keys },
    herbalist: { color: "#6bab3a", hair: "#8a4f24", hairStyle: "long", top: "#6f8f3f", bottom: "#6b4a2b",
      hat: (r) => { r(8, 13, 32, 3, "#d9b25f"); r(15, 7, 18, 6, "#e8c676"); r(15, 11, 18, 2, "#4f8a35"); r(30, 5, 3, 6, "#7fc74a"); }, body: (r) => { r(20, 35, 8, 11, "#e9dfb8"); r(22, 38, 4, 4, "#7fc74a"); }, item: herb },
    game_master: { color: "#c33fb5", hair: "#241a33", top: "#3a2459", bottom: "#241a3d", cape: "#7a2d8f",
      hat: (r) => { r(11, 13, 26, 3, "#2a1b40"); r(16, 1, 16, 12, "#2a1b40"); r(16, 10, 16, 2, "#e24fc6"); }, body: (r) => { r(22, 33, 4, 4, WHITE); r(20, 36, 3, 2, "#e24fc6"); r(25, 36, 3, 2, "#e24fc6"); r(20, 40, 2, 2, "#4fe0ff"); r(26, 40, 2, 2, "#ff6a6a"); }, item: board },
    architect: { color: "#c98a2b", hair: "#3d2b1f", top: "#f0ead8", bottom: "#57708f",
      hat: (r) => hardHat(r, "#f5f5f5"), body: (r) => { r(19, 33, 3, 13, "#57708f"); r(26, 33, 3, 13, "#57708f"); r(19, 41, 10, 5, "#57708f"); r(22, 42, 4, 3, "#ffd23f"); }, item: hammer },
    dimension_walker: { color: "#2f8fff", hair: "#cfe6ff", hairStyle: "spiky", top: "#1f4fa8", bottom: "#17305f", cape: "#2f7fe0",
      body: (r) => { r(21, 36, 6, 6, "#8fe3ff"); r(22, 37, 4, 4, WHITE); }, item: (r, x, y, pose) => staff(r, x, y, pose, "#4fd1ff") },
    dimension_exiler: { color: "#8a3fe0", hair: "#3a1f5c", hairStyle: "long", top: "#4a1f7a", bottom: "#2b1247", cape: "#6a2fb0",
      hat: (r) => { hood(r, "#4a1f7a"); }, body: (r) => { r(21, 36, 6, 6, "#d79bff"); r(23, 38, 2, 2, INK); }, item: (r, x, y, pose) => staff(r, x, y, pose, "#c06bff") },
    dimension_swapper: { color: "#17a89a", hair: "#f2f2f2", top: "#127d73", bottom: "#5a3110", half: "#e07a22",
      body: (r) => { r(24, 33, 7, 13, "#e07a22"); r(21, 37, 6, 5, WHITE); r(22, 38, 2, 3, "#127d73"); r(24, 38, 2, 3, "#e07a22"); }, item: orbs },
    earth_transcender: { color: "#a0672d", hair: "#6b4a2b", hairStyle: "beard", top: "#8a5a30", bottom: "#5a3d24", big: true,
      hat: (r) => { r(13, 13, 22, 4, "#7d7468"); r(16, 8, 4, 6, "#9a9184"); r(22, 6, 4, 8, "#b3aa9c"); r(28, 8, 4, 6, "#9a9184"); }, body: (r) => { r(17, 33, 14, 3, "#9a9184"); r(21, 38, 6, 5, "#ff9a3c"); r(22, 39, 4, 3, "#ffe08a"); }, item: rock },
    sky_transcender: { color: "#f0c33c", hair: "#fff2b0", hairStyle: "long", top: "#ffffff", bottom: "#e6dcb8", cape: "#8fc8ff",
      hat: (r) => { r(15, 4, 18, 2, "#ffd23f"); r(13, 5, 2, 2, "#ffd23f"); r(33, 5, 2, 2, "#ffd23f"); r(15, 7, 18, 1, "#fff0a8"); }, body: (r) => { r(17, 42, 14, 2, "#ffd23f"); r(22, 35, 4, 4, "#ffd23f"); }, item: (r, x, y, pose) => staff(r, x, y, pose, "#ffe15a") },
    clown: { color: "#e8479b", hair: "#ff8a2b", hairStyle: "curly", skin: "#fff3ea", top: "#3fa7e0", bottom: "#ffd23f", half: "#e8413a",
      hat: (r) => { r(11, 8, 12, 5, "#e8413a"); r(25, 8, 12, 5, "#3fa7e0"); r(8, 11, 4, 5, "#e8413a"); r(36, 11, 4, 5, "#3fa7e0"); r(7, 15, 3, 3, "#ffd23f"); r(38, 15, 3, 3, "#ffd23f"); }, face: (r) => { r(22, 25, 4, 3, "#ff3b3b"); r(17, 20, 3, 2, "#3fa7e0"); r(28, 20, 3, 2, "#3fa7e0"); r(20, 29, 8, 2, "#ff3b3b"); }, body: (r) => { r(24, 33, 7, 13, "#e8413a"); r(16, 32, 16, 2, WHITE); r(23, 37, 2, 2, "#ffd23f"); r(23, 41, 2, 2, "#ffd23f"); }, item: ball },
    martial_artist: { color: "#d63b2f", hair: "#17141c", hairStyle: "spiky", top: "#ffffff", bottom: "#ffffff", shoe: "#f0c9a0",
      hat: (r) => { r(14, 17, 20, 3, "#d62f2f"); r(33, 18, 5, 2, "#d62f2f"); r(35, 20, 5, 2, "#a82222"); }, body: (r) => { r(21, 33, 6, 4, "#f0c9a0"); r(20, 33, 2, 4, "#dcdcdc"); r(26, 33, 2, 4, "#dcdcdc"); r(17, 41, 14, 3, INK); r(27, 44, 2, 4, INK); }, item: fist },
    sniper: { color: "#5b7a3c", hair: "#3d3a2a", top: "#55683a", bottom: "#3d4a2c",
      hat: (r) => { r(13, 10, 22, 6, "#6b8147"); r(16, 11, 4, 3, "#4a5a30"); r(27, 12, 4, 2, "#4a5a30"); r(12, 15, 24, 3, "#55683a"); }, face: (r) => { r(25, 20, 8, 6, "#2a2f22"); r(27, 21, 4, 4, "#ff4d4d"); r(28, 22, 1, 1, WHITE); }, body: (r) => { r(18, 35, 5, 4, "#3d4a2c"); r(25, 38, 5, 4, "#3d4a2c"); }, item: rifle },
    watcher: { color: "#5f74d8", hair: "#b9c3ff", hairStyle: "bald", top: "#39406e", bottom: "#262b4d", cape: "#4a53a0",
      hat: (r) => { hood(r, "#39406e"); r(21, 12, 6, 5, WHITE); r(23, 13, 2, 3, "#5f74d8"); }, body: (r) => { r(21, 36, 6, 4, WHITE); r(23, 37, 2, 2, "#d63b4a"); }, item: scope },
    illusionist: { color: "#b057c9", hair: "#e9d7ff", hairStyle: "long", top: "#3b2a5e", bottom: "#251a3d", cape: "#7b3fa8",
      hat: (r) => { r(16, 1, 16, 10, "#3b2a5e"); r(16, 8, 16, 2, "#ff9ad1"); r(11, 11, 26, 3, "#2a1d45"); }, body: (r) => { r(22, 33, 4, 9, "#f4ecff"); r(21, 33, 6, 2, "#ff9ad1"); r(23, 37, 2, 1, INK); }, item: cards },
    usermon_master: { color: "#2f9fb8", hair: "#3a2a1c", hairStyle: "spiky", top: "#2b6fb5", bottom: "#4a4f5c",
      hat: (r) => { cap(r, "#f2b632", "#2f9fb8"); }, body: (r) => { r(17, 33, 3, 13, WHITE); r(28, 33, 3, 13, WHITE); r(17, 43, 14, 2, "#5a3a22"); for (const x of [18, 23, 28]) r(x, 44, 3, 3, "#f2b632"); }, item: capsule },
    stage_fighter: { color: "#d99a1e", hair: "#17141c", hairStyle: "bun", top: "#1f2430", bottom: "#1f2430", shoe: "#f2f2f2",
      hat: (r) => { r(20, 4, 8, 6, "#17141c"); r(19, 8, 10, 2, "#e8413a"); }, body: (r) => { r(23, 33, 2, 14, "#ffd23f"); for (const y of [35, 38, 41]) r(20, y, 8, 1, "#ffd23f"); r(17, 44, 14, 3, "#e8413a"); r(28, 46, 2, 5, "#e8413a"); }, item: scroll },
    pirate: { color: "#b8542f", hair: "#3a2216", hairStyle: "beard", top: "#7d2226", bottom: "#2f2a3a",
      hat: (r) => { r(15, 5, 18, 8, "#241c22"); r(9, 11, 30, 5, "#241c22"); r(7, 9, 5, 4, "#241c22"); r(36, 9, 5, 4, "#241c22"); r(10, 15, 28, 1, "#e0b040"); r(22, 8, 5, 5, "#ffd23f"); r(24, 9, 1, 3, "#a87a1e"); },
      face: (r) => { r(26, 21, 7, 6, INK); r(14, 20, 20, 1, INK); }, body: (r) => { r(21, 33, 7, 10, "#f1e6d0"); r(17, 43, 14, 3, "#4a2f1d"); r(22, 43, 4, 3, "#ffd23f"); r(18, 35, 1, 7, "#e0b040"); r(29, 35, 1, 7, "#e0b040"); }, item: purse },
    trader: { color: "#c9982f", hair: "#4a3020", top: "#24664b", bottom: "#4a3a2a", shoe: "#5a3a22",
      hat: (r) => { r(15, 5, 18, 10, "#6b4526"); r(17, 4, 14, 2, "#7f5531"); r(10, 14, 28, 3, "#54351c"); r(15, 12, 18, 2, "#ffd23f"); },
      face: (r) => { r(18, 28, 13, 2, "#4a3020"); r(17, 27, 3, 2, "#4a3020"); r(29, 27, 3, 2, "#4a3020"); }, body: (r) => { r(21, 32, 7, 14, "#fff4dc"); r(23, 33, 3, 9, "#b8322f"); for (const y of [37, 41]) { r(19, y, 1, 1, "#ffd23f"); r(29, y, 1, 1, "#ffd23f"); } r(17, 45, 14, 2, "#54351c"); }, item: coin },
    astronaut: { color: "#5f9fe8", hair: "#54422f", skin: "#ffd9b3", top: "#f4f7fb", bottom: "#dbe3ee", shoe: "#8fa0b8",
      hat: (r) => { r(12, 7, 24, 3, WHITE); r(9, 10, 4, 21, WHITE); r(35, 10, 4, 21, "#cfd9e6"); r(12, 31, 24, 2, "#cfd9e6"); r(13, 12, 3, 6, "#bfe6ff"); r(16, 11, 5, 2, "#e4f6ff"); r(7, 18, 3, 6, "#ff9a3c"); r(38, 18, 3, 6, "#ff9a3c"); r(36, 2, 1, 7, "#8fa0b8"); r(35, 1, 3, 2, "#ff5a5a"); },
      body: (r) => { r(19, 35, 10, 7, "#35507d"); r(20, 36, 3, 2, "#5ff0b8"); r(24, 36, 2, 2, "#ffd23f"); r(27, 36, 1, 2, "#ff5a5a"); r(20, 39, 7, 1, "#8fc8ff"); r(17, 44, 14, 2, "#ff9a3c"); }, item: rocket },
    streamer: { color: "#9458ea", hair: "#ff93c6", hairStyle: "long", top: "#4b328c", bottom: "#2b2f45", shoe: "#f2f2f2",
      hat: (r) => { r(13, 7, 22, 3, "#2b2f3a"); r(10, 10, 4, 6, "#2b2f3a"); r(34, 10, 4, 6, "#2b2f3a"); r(9, 16, 5, 10, "#3fe0d0"); r(34, 16, 5, 10, "#3fe0d0"); r(10, 18, 2, 6, WHITE); }, face: (r) => { r(12, 27, 1, 4, "#2b2f3a"); r(12, 30, 6, 1, "#2b2f3a"); r(17, 29, 3, 3, "#ff4f6a"); },
      body: (r) => { r(18, 36, 12, 6, "#ff3b4e"); r(20, 38, 2, 2, WHITE); r(23, 38, 5, 2, WHITE); r(17, 44, 14, 2, "#33225f"); }, item: camera },
    random: { color: "#7d8796", hair: "#3b3f4a", top: "#59606e", bottom: "#3b3f4a", item: dice },
  };

  function hardHat(r, color) { r(14, 9, 20, 7, color); r(17, 7, 14, 2, color); r(11, 15, 26, 2, dark(color, .18)); r(17, 9, 3, 5, light(color, .6)); }
  function cap(r, color, badge) { r(13, 9, 22, 6, color); r(15, 7, 18, 2, light(color, .15)); r(12, 15, 24, 2, INK); r(14, 17, 20, 1, "#3a3a44"); r(22, 10, 4, 4, badge); }
  function helmet(r, color) { r(13, 9, 22, 22, color); r(15, 7, 18, 2, color); r(15, 31, 18, 2, dark(color)); r(14, 18, 20, 11, INK); }
  function hood(r, color) { r(12, 9, 24, 8, color); r(15, 6, 18, 3, color); r(11, 14, 4, 19, color); r(33, 14, 4, 19, color); r(15, 9, 6, 2, light(color, .2)); }

  /* ---------- 손에 든 것 (x, y는 손의 위치) ---------- */

  function phone(r, x, y) { r(x - 1, y - 7, 6, 9, "#2b2f3a"); r(x, y - 6, 4, 6, "#8fe3ff"); }
  function mask(r, x, y) { r(x - 2, y - 8, 9, 8, "#fff2f2"); r(x, y - 6, 2, 2, INK); r(x + 3, y - 6, 2, 2, INK); r(x, y - 2, 5, 1, "#d63b4a"); r(x + 2, y, 1, 4, "#8a6a3a"); }
  function bolt(r, x, y) { r(x + 3, y - 14, 4, 5, "#ffe14a"); r(x + 1, y - 10, 5, 3, "#ffe14a"); r(x + 2, y - 7, 5, 3, "#ffe14a"); r(x, y - 5, 4, 5, "#fff3a0"); }
  function megaphone(r, x, y) { r(x, y - 5, 4, 5, "#d8d8d8"); r(x + 4, y - 7, 3, 9, "#f2f2f2"); r(x + 7, y - 9, 3, 13, "#e8413a"); r(x + 1, y, 2, 3, "#8a8a8a"); }
  function bubble(r, x, y) { r(x - 1, y - 12, 13, 9, WHITE); r(x + 1, y - 3, 3, 3, WHITE); r(x + 1, y - 9, 2, 2, "#3aa7e0"); r(x + 5, y - 9, 2, 2, "#3aa7e0"); r(x + 9, y - 9, 2, 2, "#3aa7e0"); }
  function ballot(r, x, y) { r(x - 1, y - 11, 9, 11, WHITE); r(x + 1, y - 9, 5, 1, "#8a93a8"); r(x + 1, y - 5, 2, 2, "#d23b3b"); r(x + 3, y - 4, 1, 2, "#d23b3b"); r(x + 4, y - 7, 2, 3, "#d23b3b"); }
  function stopSign(r, x, y) { r(x + 1, y - 6, 2, 9, "#b8b8b8"); r(x - 3, y - 14, 10, 8, "#e23b3b"); r(x - 2, y - 15, 8, 10, "#e23b3b"); r(x - 1, y - 11, 6, 2, WHITE); }
  function flag(r, x, y) { r(x, y - 15, 1, 18, "#cfcfcf"); for (let row = 0; row < 4; row += 1) for (let column = 0; column < 5; column += 1) r(x + 1 + column * 2, y - 15 + row * 2, 2, 2, (row + column) % 2 ? INK : WHITE); }
  function selfie(r, x, y) { r(x + 1, y - 7, 1, 8, "#5a5a68"); r(x - 2, y - 15, 7, 8, "#2b2f3a"); r(x - 1, y - 14, 5, 5, "#ffd1e8"); r(x, y - 13, 2, 2, "#ff4f8f"); }
  function bomb(r, x, y) { r(x - 1, y - 9, 9, 8, "#33333d"); r(x, y - 10, 7, 10, "#33333d"); r(x + 1, y - 8, 2, 2, "#8a8a98"); r(x + 4, y - 13, 2, 3, "#c98a45"); r(x + 5, y - 15, 3, 3, "#ffd23f"); }
  function medkit(r, x, y) { r(x - 2, y - 1, 11, 8, "#e8433f"); r(x + 1, y - 3, 5, 2, "#a82a28"); r(x + 2, y + 1, 3, 4, WHITE); r(x + 1, y + 2, 5, 2, WHITE); }
  function kunai(r, x, y) { r(x + 1, y - 12, 2, 7, "#d8dee8"); r(x, y - 9, 4, 3, "#aeb8c8"); r(x + 1, y - 5, 2, 5, "#6b3d2a"); r(x, y, 4, 2, "#d8dee8"); }
  function keys(r, x, y) { r(x, y - 1, 5, 5, "#ffd23f"); r(x + 1, y, 3, 3, INK); r(x, y + 4, 1, 6, "#ffd23f"); r(x + 1, y + 8, 2, 1, "#ffd23f"); r(x + 4, y + 4, 1, 5, "#e0b020"); r(x + 5, y + 7, 2, 1, "#e0b020"); }
  function herb(r, x, y) { r(x + 1, y - 7, 1, 9, "#3f7a24"); r(x - 2, y - 9, 4, 3, "#7fc74a"); r(x + 2, y - 11, 4, 3, "#8fdc57"); r(x + 2, y - 6, 4, 3, "#6bab3a"); r(x, y - 13, 3, 3, "#ffd6ec"); }
  function board(r, x, y) { r(x - 2, y - 13, 12, 12, "#fff8e6"); for (const at of [1, 5]) { r(x - 2 + at + 2, y - 13, 1, 12, "#8a7aa0"); r(x - 2, y - 13 + at + 2, 12, 1, "#8a7aa0"); } r(x - 1, y - 12, 2, 2, "#e23b3b"); r(x + 3, y - 8, 2, 2, "#e23b3b"); r(x + 7, y - 12, 2, 2, "#2f7fe0"); }
  function hammer(r, x, y) { r(x + 1, y - 9, 2, 12, "#a0703a"); r(x - 3, y - 13, 10, 5, "#8f9aa8"); r(x - 3, y - 13, 10, 1, "#d3dbe4"); }
  function staff(r, x, y, pose, color) { r(x + 1, y - 13, 2, pose === "cast" ? 20 : 23, "#8a6a4a"); r(x - 1, y - 18, 6, 6, color); r(x, y - 19, 4, 8, color); r(x, y - 17, 2, 2, WHITE); }
  function orbs(r, x, y) { r(x, y - 7, 6, 6, "#2fd1c0"); r(x + 1, y - 6, 2, 2, WHITE); r(9, y - 7, 6, 6, "#ff9a3c"); r(10, y - 6, 2, 2, WHITE); }
  function rock(r, x, y) { r(x - 3, y - 11, 13, 9, "#8d8478"); r(x - 1, y - 13, 9, 12, "#9d9487"); r(x + 1, y - 11, 3, 2, "#c4bcae"); r(x + 3, y - 6, 3, 1, "#ff9a3c"); r(x + 5, y - 8, 1, 3, "#ff9a3c"); }
  function ball(r, x, y) { r(x, y - 6, 6, 6, "#ffd23f"); r(x + 3, y - 6, 3, 6, "#e8413a"); r(x + 1, y - 5, 1, 1, WHITE); }
  function fist(r, x, y) { r(x - 1, y - 4, 6, 6, "#f0c9a0"); r(x - 1, y, 6, 2, WHITE); r(x + 1, y - 4, 1, 3, "#c99a70"); r(x + 3, y - 4, 1, 3, "#c99a70"); }
  function rifle(r, x, y, pose) { if (pose === "cast") { r(x - 9, y + 2, 21, 3, "#2f332a"); r(x + 12, y + 3, 5, 1, "#5a6150"); r(x - 2, y - 1, 7, 2, "#5a6150"); r(x - 10, y + 4, 5, 3, "#7a5230"); } else { r(x + 1, y - 22, 2, 28, "#2f332a"); r(x + 1, y - 26, 1, 4, "#5a6150"); r(x + 3, y - 12, 2, 6, "#5a6150"); r(x, y + 1, 4, 6, "#7a5230"); } }
  function scope(r, x, y) { r(x - 1, y - 6, 9, 5, "#8a6a3a"); r(x + 8, y - 7, 3, 7, "#d9b25f"); r(x + 10, y - 6, 1, 5, "#8fe3ff"); r(x - 3, y - 5, 2, 3, "#d9b25f"); }
  function cards(r, x, y) { r(x - 3, y - 11, 7, 10, "#ffd9ef"); r(x, y - 13, 7, 10, WHITE); r(x + 1, y - 12, 2, 2, "#d23b3b"); r(x + 3, y - 9, 2, 3, "#b057c9"); r(x + 5, y - 5, 1, 1, "#d23b3b"); }
  function capsule(r, x, y) { r(x, y - 9, 6, 9, "#f2b632"); r(x - 1, y - 8, 8, 7, "#f2b632"); r(x - 1, y - 5, 8, 4, "#2f9fb8"); r(x, y - 1, 6, 1, "#2f9fb8"); r(x + 1, y - 8, 2, 2, "#fff3c4"); }
  function scroll(r, x, y) { r(x - 2, y - 10, 10, 11, "#fff0c9"); r(x - 3, y - 12, 12, 3, "#c26a1e"); r(x - 3, y, 12, 3, "#c26a1e"); r(x, y - 7, 6, 1, INK); r(x, y - 5, 4, 1, INK); r(x, y - 3, 5, 1, INK); }
  function purse(r, x, y) { r(x - 2, y - 7, 10, 9, "#8a5a30"); r(x - 1, y - 9, 8, 2, "#8a5a30"); r(x, y - 10, 6, 1, "#ffd23f"); r(x + 1, y - 5, 4, 4, "#ffd23f"); r(x + 2, y - 4, 1, 2, "#a87a1e"); r(x + 1, y - 13, 4, 3, "#ffe14a"); }
  function coin(r, x, y) { r(x - 1, y - 11, 10, 10, "#ffd23f"); r(x, y - 12, 8, 12, "#ffd23f"); r(x + 1, y - 10, 6, 8, "#e0a81e"); r(x + 3, y - 9, 2, 6, "#fff3c4"); r(x + 1, y - 11, 3, 1, "#fff3c4"); }
  function rocket(r, x, y) { r(x + 1, y - 15, 3, 3, "#ff5a5a"); r(x, y - 12, 5, 9, WHITE); r(x + 1, y - 10, 3, 3, "#4fa8ff"); r(x - 2, y - 6, 2, 4, "#ff5a5a"); r(x + 5, y - 6, 2, 4, "#ff5a5a"); r(x + 1, y - 3, 3, 3, "#ffb03c"); }
  function camera(r, x, y) { r(x - 2, y - 11, 10, 8, "#2b2f3a"); r(x, y - 13, 4, 2, "#2b2f3a"); r(x + 1, y - 9, 5, 5, "#8fe3ff"); r(x + 2, y - 8, 2, 2, WHITE); r(x + 6, y - 11, 2, 2, "#ff3b4e"); r(x + 2, y - 3, 2, 6, "#5a6274"); }
  function dice(r, x, y) { r(x - 1, y - 10, 10, 10, WHITE); for (const [dx, dy] of [[1, 2], [6, 2], [3, 4], [1, 7], [6, 7]]) r(x - 1 + dx, y - 10 + dy, 2, 2, "#d23b3b"); }

  /* ---------- 캐릭터 한 장 ---------- */

  const sheets = new Map();
  function canvas(width, height) { const element = document.createElement("canvas"); element.width = width; element.height = height; return element; }
  // pose: idle(서 있기), blink(눈 감기), cast(능력 쓰기)
  function heroSheet(id, pose = "idle") {
    const key = `${id}:${pose}`;
    if (sheets.has(key)) return sheets.get(key);
    const look = LOOKS[id] || LOOKS.civilian;
    const sheet = canvas(HERO_W, HERO_H);
    const context = sheet.getContext("2d");
    const r = (x, y, width, height, color) => { context.fillStyle = color; context.fillRect(x, y + 2, width, height); };
    const skin = look.skin || "#ffd9b3", hair = look.hair, top = look.top, bottom = look.bottom, shoe = look.shoe || "#2a2530";
    const cast = pose === "cast";
    if (look.cape) { r(13, 32, 22, 16, look.cape); r(11, 38, 26, 13, look.cape); r(11, 38, 3, 13, dark(look.cape)); r(34, 38, 3, 13, dark(look.cape)); }
    if (look.hairStyle === "long") { r(11, 17, 5, 20, hair); r(32, 17, 5, 20, hair); r(12, 35, 4, 3, dark(hair, .2)); r(32, 35, 4, 3, dark(hair, .2)); }
    if (look.hairStyle === "bun") r(20, 5, 8, 7, hair);
    // 다리와 발
    r(19, 45, 5, 8, bottom); r(25, 45, 5, 8, look.half && id !== "clown" ? look.half : bottom); r(22, 45, 2, 8, dark(bottom, .2)); r(28, 45, 2, 8, dark(bottom, .2));
    r(17, 52, 7, 3, shoe); r(25, 52, 7, 3, shoe);
    // 몸통과 팔
    r(17, 32, 14, 14, top); r(28, 32, 3, 14, dark(top, .18)); r(17, 32, 2, 14, light(top, .18));
    look.body?.(r);
    if (look.coat) { r(15, 33, 4, 17, look.coat); r(29, 33, 4, 17, "#dfe8ea"); }
    r(13, 34, 4, 9, top); r(13, 34, 1, 9, light(top, .18)); r(13, 43, 4, 3, skin);
    const sleeve = look.half || top;
    if (cast) { r(31, 33, 4, 4, sleeve); r(33, 29, 4, 6, sleeve); r(35, 24, 4, 7, sleeve); r(38, 24, 1, 6, dark(sleeve, .18)); r(36, 20, 4, 4, skin); }
    else { r(31, 34, 4, 9, sleeve); r(34, 34, 1, 9, dark(sleeve, .18)); r(31, 43, 4, 3, skin); }
    // 머리
    r(15, 13, 18, 19, skin); r(14, 15, 20, 15, skin); r(31, 15, 3, 15, dark(skin, .1)); r(12, 22, 2, 4, skin); r(34, 22, 2, 4, dark(skin, .1));
    if (look.hairStyle !== "bald") {
      r(14, 11, 20, 6, hair); r(13, 13, 3, 9, hair); r(32, 13, 3, 9, hair); r(16, 10, 16, 2, hair); r(17, 17, 5, 2, hair); r(26, 17, 6, 2, hair); r(18, 12, 6, 1, light(hair, .3));
    }
    if (look.hairStyle === "spiky") for (const [x, y] of [[13, 8], [17, 6], [22, 5], [27, 6], [31, 8]]) { r(x, y, 4, 6, hair); r(x + 1, y - 2, 2, 2, hair); }
    if (look.hairStyle === "curly") for (const [x, y] of [[9, 13], [8, 19], [10, 24], [33, 13], [34, 19], [32, 24]]) { r(x, y, 6, 6, hair); r(x + 1, y + 1, 2, 2, light(hair, .35)); }
    if (look.hairStyle === "beard") { r(14, 27, 20, 7, hair); r(17, 34, 14, 3, hair); r(21, 28, 6, 1, dark(hair, .4)); }
    if (!look.faceless) {
      if (pose === "blink") { r(18, 24, 4, 1, INK); r(27, 24, 4, 1, INK); }
      else { r(18, 22, 3, 5, INK); r(27, 22, 3, 5, INK); r(18, 22, 1, 2, WHITE); r(27, 22, 1, 2, WHITE); }
      if (look.hairStyle !== "beard") { r(15, 27, 3, 2, "#ff9d8f"); r(30, 27, 3, 2, "#ff9d8f"); if (cast) { r(22, 28, 5, 3, "#7a2431"); r(23, 30, 3, 1, "#ff7a86"); } else r(22, 29, 4, 1, "#a8564a"); }
    }
    look.face?.(r);
    look.hat?.(r);
    look.item?.(r, cast ? 37 : 32, cast ? 21 : 44, pose);
    outline(context);
    sheets.set(key, sheet);
    return sheet;
  }
  // 그림 바깥 한 칸을 어두운 색으로 둘러 배경과 구분되게 한다.
  function outline(context) {
    const image = context.getImageData(0, 0, HERO_W, HERO_H), solid = (x, y) => x >= 0 && y >= 0 && x < HERO_W && y < HERO_H && image.data[(y * HERO_W + x) * 4 + 3] > 0;
    context.fillStyle = INK;
    for (let y = 0; y < HERO_H; y += 1) for (let x = 0; x < HERO_W; x += 1) if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) context.fillRect(x, y, 1, 1);
  }
  function tinted(id, pose, color) {
    const key = `${id}:${pose}:${color}`;
    if (sheets.has(key)) return sheets.get(key);
    const sheet = canvas(HERO_W, HERO_H), context = sheet.getContext("2d");
    context.drawImage(heroSheet(id, pose), 0, 0);
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(0, 0, HERO_W, HERO_H);
    sheets.set(key, sheet);
    return sheet;
  }

  /* ---------- 능력 효과. back은 캐릭터 뒤, front는 앞에 그린다. t는 능력을 쓴 뒤 흐른 시간(초) ---------- */

  const LOOP = 3.2;
  function painter(context, id) {
    const g = {
      cx: STAGE_W / 2, hand: [90, 66], id,
      box(x, y, width, height, color) { context.fillStyle = color; context.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height)); },
      disc(x, y, radius, color) { context.fillStyle = color; const size = Math.max(0, Math.round(radius)); for (let row = -size; row <= size; row += 1) { const half = Math.floor(Math.sqrt(size * size - row * row)); context.fillRect(Math.round(x) - half, Math.round(y) + row, half * 2 + 1, 1); } },
      ring(x, y, radius, color, thick = 2, flat = 1) { context.fillStyle = color; const steps = Math.max(12, Math.round(radius * 5)); for (let step = 0; step < steps; step += 1) { const angle = step / steps * Math.PI * 2; context.fillRect(Math.round(x + Math.cos(angle) * radius), Math.round(y + Math.sin(angle) * radius * flat), thick, thick); } },
      star(x, y, size, color) { g.box(x - size, y, size * 2 + 1, 1, color); g.box(x, y - size, 1, size * 2 + 1, color); if (size > 2) g.box(x - 1, y - 1, 3, 3, WHITE); },
      plus(x, y, size, color) { g.box(x - size, y - size / 3, size * 2, size / 1.5, color); g.box(x - size / 3, y - size, size / 1.5, size * 2, color); },
      line(x1, y1, x2, y2, color, thick = 1) { const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)))); context.fillStyle = color; for (let step = 0; step <= steps; step += 1) context.fillRect(Math.round(x1 + (x2 - x1) * step / steps), Math.round(y1 + (y2 - y1) * step / steps), thick, thick); },
      zigzag(x, top, bottom, seed, color, thick = 2) { let from = x; for (let y = top; y < bottom; y += 9) { const to = x + (noise(seed + y) - .5) * 18; g.line(from, y, to, Math.min(bottom, y + 9), color, thick); from = to; } },
      person(x, y, color, up = false) { g.box(x - 2, y - 11, 5, 5, "#ffd9b3"); g.box(x - 3, y - 6, 7, 6, color); if (up) { g.box(x - 5, y - 10, 2, 5, color); g.box(x + 4, y - 10, 2, 5, color); } g.box(x - 2, y, 2, 3, INK); g.box(x + 1, y, 2, 3, INK); },
      heart(x, y, color) { g.box(x - 3, y - 2, 3, 3, color); g.box(x + 1, y - 2, 3, 3, color); g.box(x - 3, y, 7, 2, color); g.box(x - 2, y + 2, 5, 1, color); g.box(x - 1, y + 3, 3, 1, color); },
      bus(x, y, color = "#3f7fd0") { g.box(x, y - 16, 40, 14, color); g.box(x + 2, y - 14, 30, 6, "#cfeeff"); for (let window = 0; window < 4; window += 1) g.box(x + 9 + window * 7, y - 14, 1, 6, color); g.box(x + 34, y - 14, 4, 9, "#cfeeff"); g.box(x, y - 5, 40, 2, WHITE); for (const wheel of [8, 31]) { g.disc(x + wheel, y - 1, 3, INK); g.disc(x + wheel, y - 1, 1, "#cfcfcf"); } },
      hero(dx, dy, alpha, color = null, pose = "cast") { context.globalAlpha = alpha; context.drawImage(color ? tinted(id, pose, color) : heroSheet(id, pose), HERO_X + Math.round(dx), HERO_Y + Math.round(dy)); context.globalAlpha = 1; },
      alpha(value) { context.globalAlpha = clamp(value); },
    };
    return g;
  }
  const portal = (g, x, y, size, t, color, flat = 1) => { if (size < 1) return; g.disc(x, y, size, dark(color, .65)); for (let ringIndex = 0; ringIndex < 4; ringIndex += 1) { const radius = ((ringIndex / 4 + t * .5) % 1) * size; g.ring(x, y, radius, mix(color, WHITE, ringIndex / 5), 2, flat); } g.ring(x, y, size, light(color, .5), 2, flat); };
  const EFFECTS = {
    civilian: { front(g, t) { for (let i = 0; i < 26; i += 1) { const fall = (t * (18 + noise(i) * 20) + noise(i + 40) * 112) % 112; g.box(noise(i + 9) * 160 + Math.sin(t * 3 + i) * 4, fall, 3, 2, ["#ffd23f", "#4fd1ff", "#ff6fb1", "#8fdc57"][i % 4]); } } },
    impersonator: {
      back(g, t) { const spread = Math.sin(clamp(t / 2.6) * Math.PI) * 38; for (const [side, color] of [[-1, "#ff5d7a"], [1, "#4fd1ff"]]) { g.hero(side * spread, 0, .75, color); g.hero(side * spread * .5, 0, .35, color); } },
      front(g, t) { for (let i = 0; i < 6; i += 1) { const angle = t * 2 + i * Math.PI / 3; const x = g.cx + Math.cos(angle) * 48, y = 60 + Math.sin(angle) * 16; g.box(x - 3, y - 3, 7, 6, WHITE); g.box(x - 2, y - 2, 2, 2, INK); g.box(x + 2, y - 2, 2, 2, INK); } } },
    power_worker: {
      back(g, t) { if (Math.floor(t * 14) % 3) for (const [x, seed] of [[24, 1], [50, 5], [114, 9], [138, 14]]) g.zigzag(x, 0, GROUND, seed + Math.floor(t * 14), seed % 2 ? "#fff6b0" : "#ffd23f", 3); },
      front(g, t) { const [x, y] = [97, 56]; for (let i = 0; i < 10; i += 1) { const angle = noise(i + Math.floor(t * 16)) * 6.28, far = 8 + noise(i + 3) * 14; g.line(x, y, x + Math.cos(angle) * far, y + Math.sin(angle) * far, i % 2 ? WHITE : "#ffe14a"); } } },
    agitator: {
      back(g, t) { for (let i = 0; i < 5; i += 1) { const radius = ((t * 34 + i * 16) % 80) + 4; g.alpha(1 - radius / 84); for (let step = -5; step <= 5; step += 1) { const angle = step * .13 - .25; g.box(102 + Math.cos(angle) * radius, 58 + Math.sin(angle) * radius, 3, 3, i % 2 ? "#ffd23f" : WHITE); } } g.alpha(1); },
      front(g, t) { for (let i = 0; i < 9; i += 1) { const x = 10 + i * 18; if (Math.abs(x - g.cx) < 20) continue; g.person(x, 108 - Math.abs(Math.sin(t * 6 + i * 1.3)) * 7, ["#4f8fd0", "#e07a22", "#6bab3a", "#8d6bd1"][i % 4], true); } } },
    social_admin: { back(g, t) { for (let i = 0; i < 7; i += 1) { const age = (t * .8 + i / 7) % 1; const x = 14 + (i * 47) % 134, y = 92 - age * 86; g.alpha(1 - age); g.box(x, y, 24, 14, i % 3 === 1 ? "#d6efff" : WHITE); g.box(x + 3, y + 14, 4, 3, WHITE); g.box(x + 4, y + 4, 15, 2, "#7f8fa8"); g.box(x + 4, y + 8, 10, 2, "#b3bed0"); if (i % 3 === 0 && age > .35) { g.line(x, y, x + 23, y + 13, "#e8413a", 3); g.line(x + 23, y, x, y + 13, "#e8413a", 3); } } g.alpha(1); } },
    politician: {
      back(g, t) { for (let i = 0; i < 16; i += 1) { const age = (t * .55 + i / 16) % 1; const x = noise(i) * 170 - 5 + Math.sin(age * 9 + i) * 7, y = age * 120 - 10; g.box(x, y, 11, 13, WHITE); g.box(x + 2, y + 3, 7, 1, "#a9b2c4"); g.line(x + 3, y + 8, x + 5, y + 10, "#d23b3b", 1); g.line(x + 5, y + 10, x + 8, y + 6, "#d23b3b", 1); } },
      front(g, t) { for (const [x, at] of [[22, .3], [126, .6]]) { const size = easeOut((t - at) * 4); if (size <= 0) continue; g.box(x - 9 * size, 88 - 9 * size, 24 * size, 24 * size, "#26345c"); if (size > .9) { g.box(x - 5, 80, 16, 3, WHITE); g.line(x - 2, 92, x + 2, 97, "#ffd23f", 3); g.line(x + 2, 97, x + 10, 87, "#ffd23f", 3); } } } },
    bus_union: {
      back(g, t) { const x = -50 + easeOut(t * 1.4) * 58 + (t < .9 ? 0 : Math.sin(t * 40) * Math.max(0, 1.2 - t)); g.bus(x, GROUND, "#2f9e62"); g.bus(124 - easeOut(t * 1.4) * 14 + 40 * (1 - easeOut(t * 1.4)), GROUND, "#e0a020"); },
      front(g, t) { const y = -30 + easeOut((t - .5) * 3) * 48; if (t > .5) for (const x of [26, 130]) { g.box(x - 9, y - 6, 19, 13, "#e23b3b"); g.box(x - 6, y - 9, 13, 19, "#e23b3b"); g.box(x - 6, y - 1, 13, 3, WHITE); } } },
    racer: {
      back(g, t) { for (let i = 0; i < 22; i += 1) { const x = 170 - ((t * (190 + noise(i) * 160) + noise(i + 7) * 220) % 220); g.box(x, 6 + i * 4.4, 14 + noise(i + 2) * 26, i % 4 ? 1 : 2, i % 3 ? "#ffd9a0" : WHITE); } g.bus(-60 + ((t * 170) % 260), GROUND, "#e8432f"); },
      front(g, t) { for (let i = 0; i < 8; i += 1) { const age = (t * 2 + i / 8) % 1; g.alpha(1 - age); g.disc(62 - age * 48, 98 - noise(i) * 5, 3 + age * 5, i % 2 ? "#e6e1da" : "#c9c2b8"); } g.alpha(1); } },
    influencer: {
      back(g, t) { for (let i = 0; i < 6; i += 1) { const age = (t * 1.6 + i * .37) % 1; if (age < .3) { const x = 14 + noise(i + Math.floor(t * 1.6 + i * .37)) * 132, y = 10 + noise(i * 3) * 60; g.disc(x, y, 9 * (1 - age * 3), WHITE); g.star(x, y, 14, WHITE); } } },
      front(g, t) { for (let i = 0; i < 12; i += 1) { const age = (t * .7 + i / 12) % 1; g.alpha(1.2 - age); g.heart(noise(i + 5) * 150 + 5 + Math.sin(age * 8 + i) * 5, 106 - age * 104, i % 2 ? "#ff4f8f" : "#ffd1e8"); } g.alpha(1); } },
    bomber: {
      back(g, t) { const age = clamp((t - .55) / 1.1); if (t > .55 && age < 1) { for (const [x, y, late] of [[34, 72, 0], [126, 66, .14], [80, 40, .28]]) { const own = clamp(age * 1.5 - late); if (!own || own >= 1) continue; const radius = easeOut(own) * 34; g.alpha(1.3 - own); g.disc(x, y, radius, "#c23a1a"); g.disc(x, y, radius * .78, "#ff8a2b"); g.disc(x, y, radius * .5, "#ffe14a"); if (own < .4) g.disc(x, y, radius * .3, WHITE); } g.alpha(1); } },
      front(g, t) { if (t < .55) { const x = 94 + t * 70, y = 56 - Math.sin(t / .55 * Math.PI) * 30; g.disc(x, y, 5, "#33333d"); g.star(x + 4, y - 7, 3, "#ffd23f"); } else for (let i = 0; i < 26; i += 1) { const age = clamp((t - .55) / 1.5), angle = noise(i) * 6.28, far = easeOut(age) * (46 + noise(i + 8) * 60); if (age < 1) g.box(80 + Math.cos(angle) * far, 62 + Math.sin(angle) * far * .7 + age * age * 26, 3, 3, ["#ffe14a", "#ff8a2b", "#4a4a4a"][i % 3]); } } },
    doctor: {
      back(g, t) { const beat = (t * 90) % 200; g.box(0, 34, 160, 1, "#1f8f69"); for (let x = 0; x < 160; x += 1) { const near = beat - x; if (near < 0 || near > 70) continue; const at = x % 54; const y = at === 24 ? 26 : at === 25 || at === 23 ? 20 : at === 26 ? 44 : at === 27 ? 50 : at === 28 ? 40 : 34; g.box(x, Math.min(y, 34), 2, Math.abs(y - 34) + 2, near < 8 ? WHITE : "#7dffcf"); } g.ring(g.cx, 74, 30 + (t * 20) % 26, "#7dffcf", 2); },
      front(g, t) { for (let i = 0; i < 12; i += 1) { const age = (t * .6 + i / 12) % 1; g.alpha(1.2 - age); g.plus(noise(i + 2) * 150 + 5, 104 - age * 96, 3 + noise(i) * 4, i % 3 ? "#5ff0b8" : WHITE); } g.alpha(1); } },
    ninja: {
      back(g, t) { for (let i = 1; i <= 4; i += 1) g.hero(-i * 13 * Math.sin(clamp(t / 1.2) * Math.PI), 0, .5 - i * .1, "#6f83e8", "idle"); for (let i = 0; i < 9; i += 1) { const age = clamp(t / 1.1 - noise(i) * .2); if (age <= 0 || age >= 1) continue; g.alpha(1 - age); g.disc(80 + (noise(i + 3) - .5) * 80 * (.5 + age), 92 - noise(i + 6) * 60 * age, 7 + age * 12, i % 2 ? "#c9cfe8" : "#8f98bd"); } g.alpha(1); },
      front(g, t) { for (let i = 0; i < 4; i += 1) { const angle = t * 5 + i * Math.PI / 2, x = g.cx + Math.cos(angle) * 52, y = 70 + Math.sin(angle) * 18; const flip = Math.floor(t * 20 + i) % 2; if (flip) { g.plus(x, y, 6, "#d8dee8"); } else { g.line(x - 5, y - 5, x + 5, y + 5, "#d8dee8", 3); g.line(x + 5, y - 5, x - 5, y + 5, "#d8dee8", 3); } g.box(x - 1, y - 1, 2, 2, INK); } } },
    warden: {
      back(g, t) { const swing = ((t * 40) % 220) - 30; g.alpha(.35); for (let y = 0; y < GROUND; y += 2) g.box(swing - y * .25, y, 26 + y * .5, 2, "#fff6c9"); g.alpha(1); },
      front(g, t) { const drop = t < 2.4 ? easeOut((t - .2) * 2.6) : 1 - easeOut((t - 2.4) * 2.4); for (let i = 0; i < 9; i += 1) { const x = 4 + i * 18.6; if (Math.abs(x - g.cx) < 26) continue; g.box(x, -110 + drop * 110, 5, 104, "#6d7a88"); g.box(x + 1, -110 + drop * 110, 1, 104, "#c3ced9"); } for (const [x, width] of [[0, 52], [108, 52]]) { g.box(x, -98 + drop * 110, width, 4, "#4c5866"); g.box(x, -24 + drop * 110, width, 4, "#4c5866"); } } },
    herbalist: {
      back(g, t) { for (const [x, late] of [[18, 0], [38, .2], [120, .1], [142, .3]]) { const grow = easeOut((t - late) * 1.5) * 40; g.box(x, GROUND - grow, 2, grow, "#8fdc57"); for (let leaf = 8; leaf < grow; leaf += 9) { g.box(x - 7, GROUND - leaf, 7, 3, "#7fc74a"); g.box(x + 2, GROUND - leaf - 4, 7, 3, "#8fdc57"); } if (grow > 34) { g.disc(x + 1, GROUND - grow, 4, "#ffd6ec"); g.disc(x + 1, GROUND - grow, 1, "#ffd23f"); } } },
      front(g, t) { for (let i = 0; i < 16; i += 1) { const angle = t * 1.8 + i * .39 * 2, far = 34 + (i % 4) * 9; const x = g.cx + Math.cos(angle) * far, y = 66 + Math.sin(angle) * far * .45 - (i % 3) * 8; g.box(x, y, 5, 2, i % 2 ? "#8fdc57" : "#5da32f"); g.box(x + 1, y - 1, 3, 4, i % 2 ? "#8fdc57" : "#5da32f"); } } },
    game_master: { back(g, t) { const size = 26, left = 41, top = 8; for (let i = 1; i < 3; i += 1) { g.box(left + i * size, top, 2, size * 3, "#f4c6ee"); g.box(left, top + i * size, size * 3, 2, "#f4c6ee"); }
      const moves = [[0, 0, "x"], [1, 0, "o"], [1, 1, "x"], [2, 0, "o"], [2, 2, "x"]]; const sides = [-1, 1];
      moves.forEach(([column, row, mark], index) => { if (t < .15 + index * .28) return; const x = left + column * size + 13, y = top + row * size + 13; if (mark === "o") g.ring(x, y, 7, "#4fe0ff", 3); else { g.line(x - 7, y - 7, x + 6, y + 6, "#ff6a6a", 3); g.line(x + 6, y - 7, x - 7, y + 6, "#ff6a6a", 3); } });
      if (t > 1.6) g.line(left + 4, top + 4, left + (size * 3 - 8) * easeOut((t - 1.6) * 3), top + (size * 3 - 8) * easeOut((t - 1.6) * 3), "#ffe14a", 4);
      for (const side of sides) for (let i = 0; i < 4; i += 1) { const y = (t * 30 + i * 28) % 112; g.box(g.cx + side * 68 - 5, y, 10, 13, WHITE); g.box(g.cx + side * 68 - 2, y + 4, 4, 5, i % 2 ? "#d23b3b" : INK); } } },
    architect: {
      back(g, t) { for (const [x, floors, late] of [[8, 5, 0], [34, 3, .2], [110, 4, .1], [134, 6, .25]]) for (let floor = 0; floor < floors; floor += 1) { const age = easeOut((t - late - floor * .16) * 5); if (!age) continue; const y = GROUND - (floor + 1) * 13 - (1 - age) * 60; g.box(x, y, 20, 13, floor % 2 ? "#d9b27a" : "#e8c998"); g.box(x, y + 12, 20, 1, "#8a6233"); for (const window of [3, 12]) { g.box(x + window, y + 3, 5, 6, "#5fa8d8"); g.box(x + window, y + 3, 2, 2, WHITE); } } },
      front(g, t) { for (let i = 0; i < 8; i += 1) { const age = (t * 2.2 + i / 8) % 1, angle = -noise(i) * Math.PI; g.box(94 + Math.cos(angle) * age * 26, 52 + Math.sin(angle) * age * 26, 2, 2, "#ffe14a"); } } },
    dimension_walker: {
      back(g, t) { portal(g, g.cx, 66, easeOut(t * 1.8) * 46, t, "#2f8fff"); for (let i = 0; i < 18; i += 1) { const age = 1 - (t * .9 + i / 18) % 1, angle = i * 2.4 + t; g.box(80 + Math.cos(angle) * age * 80, 66 + Math.sin(angle) * age * 56, 2, 2, i % 2 ? WHITE : "#8fe3ff"); } },
      front(g, t) { for (let i = 0; i < 7; i += 1) { const y = 100 - ((t * 60 + i * 16) % 60); g.box(58 + noise(i) * 44, y, 2, 7, "#8fe3ff"); } } },
    dimension_exiler: {
      back(g, t) { portal(g, 128, 34, easeOut(t * 1.8) * 26, t, "#8a3fe0"); const age = clamp((t - .4) / 1.4); if (age < 1) { const x = 24 + age * 104, y = 100 - Math.sin(age * 1.57) * 62, size = 1 - age * .5; g.person(x, y, "#e07a22", true); for (let i = 1; i < 5; i += 1) g.box(x - i * 7 * size, y - 4 + i, 5, 2, "#c06bff"); } else g.star(128, 34, 18 * (1 - clamp((t - 1.8) * 1.6)), "#f0d6ff"); },
      front(g, t) { for (let i = 0; i < 10; i += 1) { const age = (t + i / 10) % 1; g.box(96 + (128 - 96) * age + Math.sin(i * 3 + age * 8) * 5, 54 + (34 - 54) * age, 3, 3, i % 2 ? "#e6c2ff" : "#a050ff"); } } },
    dimension_swapper: { back(g, t) { const size = easeOut(t * 2) * 24; portal(g, 26, 62, size, t, "#17a89a"); portal(g, 134, 62, size, t, "#ff8a2b"); const age = clamp((t - .4) / 1.2), swing = age < .5 ? 2 * age * age : 1 - 2 * (1 - age) ** 2; g.person(26 + swing * 108, 70 - Math.sin(swing * Math.PI) * 56, "#17a89a", true); g.person(134 - swing * 108, 70 + Math.sin(swing * Math.PI) * 28, "#ff8a2b", true); for (let i = 0; i < 6; i += 1) { g.box(30 + ((t * 70 + i * 18) % 104), 12, 8, 3, "#8ff0e6"); g.box(126 - ((t * 70 + i * 18) % 104), 20, 8, 3, "#ffc48a"); } } },
    earth_transcender: {
      back(g, t) { for (let i = 0; i < 8; i += 1) { const x = 6 + i * 20, high = 20 + noise(i) * 46, up = easeOut((t - noise(i + 4) * .4) * 2.4) * high; g.box(x, GROUND + 6 - up, 15, up, "#8d6a45"); g.box(x + 2, GROUND + 3 - up, 10, 4, "#b08a5c"); g.box(x + 11, GROUND + 8 - up, 4, up, "#6b4d30"); g.box(x + 5, GROUND + 14 - up, 2, up * .4, "#ff9a3c"); } },
      front(g, t) { const shake = Math.floor(t * 18) % 2; for (let i = 0; i < 7; i += 1) g.line(80, 101, 80 + (i - 3) * 26, 111 + shake, i % 2 ? "#ffe08a" : "#ff9a3c", 2); for (let i = 0; i < 12; i += 1) { const age = (t * .8 + i / 12) % 1; g.box(noise(i) * 160, 104 - age * 74, 3 + noise(i + 2) * 3, 3 + noise(i + 5) * 3, i % 2 ? "#9d9487" : "#6b4d30"); } } },
    sky_transcender: {
      back(g, t) { const width = easeOut(t * 2) * 30; for (let step = 0; step < 5; step += 1) { g.alpha(.28); g.box(80 - width + step * 5, 0, (width - step * 5) * 2, GROUND, "#fff2b0"); } g.alpha(1); for (let i = 0; i < 12; i += 1) { const angle = t * .9 + i * Math.PI / 6; g.star(80 + Math.cos(angle) * 58, 46 + Math.sin(angle) * 34, i % 3 ? 3 : 5, i % 2 ? "#ffe15a" : WHITE); } },
      front(g, t) { for (const [x, y, speed] of [[6, 16, 5], [104, 10, -6], [52, 4, 4]]) { const at = x + Math.sin(t * .8) * speed; g.disc(at + 12, y + 4, 8, WHITE); g.disc(at + 24, y, 10, WHITE); g.disc(at + 38, y + 4, 8, WHITE); g.box(at + 8, y + 6, 36, 7, "#e3f1ff"); } } },
    clown: {
      back(g, t) { const colors = ["#e8413a", "#3fa7e0", "#ffd23f", "#8fdc57"]; for (let i = 0; i < 4; i += 1) { const place = (i + Math.floor(t * 2)) % 4, next = (place + 1) % 4, age = easeOut((t * 2 % 1) * 1.6); const spot = (index) => [[16, 14], [122, 14], [122, 70], [16, 70]][index]; const [x1, y1] = spot(place), [x2, y2] = spot(next); g.box(x1 + (x2 - x1) * age, y1 + (y2 - y1) * age, 22, 22, colors[i]); g.box(x1 + (x2 - x1) * age + 3, y1 + (y2 - y1) * age + 3, 16, 16, light(colors[i], .45)); } },
      front(g, t) { for (let i = 0; i < 6; i += 1) { const age = (t * .9 + i / 6) % 1; g.disc(48 + age * 64, 62 - Math.sin(age * Math.PI) * 50, 4, ["#ffd23f", "#e8413a", "#3fa7e0"][i % 3]); g.box(47 + age * 64, 60 - Math.sin(age * Math.PI) * 50, 2, 2, WHITE); } } },
    martial_artist: {
      back(g, t) { const age = (t * 1.6) % 1; for (let i = 0; i < 16; i += 1) { const angle = i * Math.PI / 8, near = 22 + age * 20, far = near + 34; g.line(80 + Math.cos(angle) * near, 66 + Math.sin(angle) * near, 80 + Math.cos(angle) * far, 66 + Math.sin(angle) * far, i % 2 ? "#ffd23f" : WHITE, i % 2 ? 1 : 2); } },
      front(g, t) { const hit = Math.floor(t * 3), age = (t * 3) % 1; const x = 112 + noise(hit) * 30, y = 34 + noise(hit + 3) * 44; g.alpha(1.2 - age); g.disc(x, y, 6 + age * 9, "#ffe14a"); g.disc(x, y, 3 + age * 5, WHITE); for (let i = 0; i < 8; i += 1) { const angle = i * Math.PI / 4 + hit; g.line(x, y, x + Math.cos(angle) * (10 + age * 16), y + Math.sin(angle) * (10 + age * 16), "#ff5a3c", 2); } g.alpha(1); } },
    sniper: { front(g, t) { const aim = easeOut(t * 1.1), x = 30 + aim * 104 + Math.sin(t * 5) * 5 * (1 - aim), y = 70 - aim * 34, size = 26 - aim * 11, color = t > 1.15 ? "#ff3b3b" : "#b8ff6a"; g.ring(x, y, size, color, 2); g.box(x - size - 5, y, size - 1, 1, color); g.box(x + 6, y, size - 1, 1, color); g.box(x, y - size - 5, 1, size - 1, color); g.box(x, y + 6, 1, size - 1, color); if (t > 1.3 && t < 1.75) { const age = (t - 1.3) / .45; g.alpha(1 - age); g.line(112, 67, x, y, WHITE, 3); g.disc(114, 67, 9 * (1 - age), "#ffe14a"); g.star(x, y, 22 * age + 4, "#ff8a2b"); g.disc(x, y, 7, WHITE); g.alpha(1); } } },
    watcher: {
      back(g, t) { const open = easeOut(t * 1.8), look = Math.sin(t * 1.7) * 14; g.alpha(.3); for (let y = 34; y < GROUND + 8; y += 2) { const half = (y - 28) * .55; g.box(80 + look * (y - 28) / 24 - half, y, half * 2, 2, "#cfe0ff"); } g.alpha(1); for (let column = -40; column <= 40; column += 1) { const half = Math.sqrt(Math.max(0, 1 - (column / 40) ** 2)) * 17 * open; g.box(80 + column, 24 - half, 1, half * 2, WHITE); g.box(80 + column, 23 - half, 1, 2, INK); g.box(80 + column, 24 + half, 1, 2, INK); } if (open > .5) { g.disc(80 + look, 24, 11 * open, "#5f74d8"); g.disc(80 + look, 24, 6 * open, INK); g.disc(76 + look, 20, 2, WHITE); } } },
    illusionist: {
      back(g, t) { for (const [side, late] of [[-1, 0], [1, .5]]) { const age = clamp((t - late) / 1.6), show = Math.sin(age * Math.PI); g.hero(side * 44, 0, show * .55, "#d9a6ff", "idle"); } for (let i = 0; i < 10; i += 1) { const age = (t * .6 + i / 10) % 1; g.alpha((1 - age) * .8); g.disc(20 + noise(i) * 120, 98 - age * 60, 5 + age * 8, i % 2 ? "#e4c6f2" : "#b98bd0"); } g.alpha(1); },
      front(g, t) { for (let i = 0; i < 8; i += 1) { const angle = t * 1.6 + i * Math.PI / 4, x = g.cx + Math.cos(angle) * 54, y = 64 + Math.sin(angle) * 18; g.box(x - 3, y - 5, 7, 10, i % 2 ? WHITE : "#ffd9ef"); g.box(x - 1, y - 2, 3, 4, i % 2 ? "#d23b3b" : "#7b3fa8"); } } },
    usermon_master: {
      back(g, t) { for (let i = 0; i < 4; i += 1) { const age = easeOut((t - i * .18) * 2), x = [22, 48, 112, 138][i], hop = Math.abs(Math.sin(t * 5 + i)) * 6; if (age > 0) { g.alpha(age); g.person(x, 104 - hop, ["#e0605a", "#6bab3a", "#8d6bd1", "#e07a22"][i], true); g.alpha(1); } } },
      front(g, t) { const age = (t * .9) % 1, x = 98 + age * 46, y = 58 - Math.sin(age * Math.PI) * 38; g.disc(x, y, 6, "#f2b632"); g.box(x - 6, y, 12, 6, "#2f9fb8"); g.box(x - 6, y - 1, 12, 1, WHITE); for (let i = 0; i < 6; i += 1) { const angle = i * Math.PI / 3, far = age * 14; g.box(x + Math.cos(angle) * far, y + Math.sin(angle) * far, 2, 2, "#fff3c4"); } } },
    stage_fighter: {
      back(g, t) { g.box(0, 0, 160, 8, "#a82222"); for (const side of [-1, 1]) for (let fold = 0; fold < 4; fold += 1) g.box(side < 0 ? fold * 6 : 154 - fold * 6, 8, 5, GROUND - 8, fold % 2 ? "#a82222" : "#c93030"); for (let i = 1; i <= 3; i += 1) g.hero(-i * 15 * Math.sin(clamp(t / 1.4) * Math.PI), 0, .45 - i * .1, "#ffd23f"); },
      front(g, t) { const at = clamp((t - .4) / .5), age = clamp((t - .5) / 1.2); if (at > 0) g.line(100, 78, 100 + at * 36, 78 - at * 20, "#ffd23f", 3); if (age > 0 && age < 1) { g.alpha(1 - age); g.person(136 + age * 26, 56 - age * 44, "#4f8fd0", true); g.ring(136, 58, 6 + age * 20, WHITE, 2); g.alpha(1); } for (let i = 0; i < 6; i += 1) g.box(12 + i * 27, 105 - Math.abs(Math.sin(t * 4 + i)) * 5, 9, 3, "#8a6233"); } },
    pirate: {
      back(g, t) { for (let i = 0; i < 5; i += 1) g.box(0, 78 + i * 6, 160, 6, ["#5fb6c9", "#3b97b0", "#2b7f9b", "#216a86", "#1a5872"][i]); for (let x = 0; x < 160; x += 8) g.box(x, 76 + Math.sin(t * 3 + x * .12) * 2, 8, 3, "#e4f8fb"); const x = -20 + easeOut(t * .8) * 34, y = 78 + Math.sin(t * 2.4) * 2; g.box(x - 14, y - 6, 30, 7, "#6b4526"); g.box(x - 10, y + 1, 22, 3, "#54351c"); g.box(x, y - 36, 2, 30, "#54351c"); g.box(x - 10, y - 33, 22, 11, "#f1e6d0"); g.box(x - 8, y - 19, 18, 9, "#dccdb0"); },
      front(g, t) { for (let i = 0; i < 9; i += 1) { const age = (t * .8 + i / 9) % 1, x = 146 - age * 48, y = 88 - Math.sin(age * Math.PI) * 44 - i % 3 * 5; g.disc(x, y, 4, "#ffd23f"); g.box(x - 1, y - 2, 2, 4, "#a87a1e"); g.box(x - 2, y - 3, 2, 1, WHITE); } g.person(148, 104, "#4f8fd0", true); } },
    trader: {
      back(g, t) { for (const [x, count, late] of [[14, 7, 0], [30, 4, .2], [130, 5, .1], [146, 8, .25]]) for (let i = 0; i < count; i += 1) { const age = easeOut((t - late - i * .07) * 5); if (!age) continue; const y = GROUND - 4 - i * 5 - (1 - age) * 70; g.box(x - 7, y, 14, 4, i % 2 ? "#ffd23f" : "#e8b52c"); g.box(x - 7, y + 3, 14, 1, "#a87a1e"); g.box(x - 5, y, 3, 1, "#fff3c4"); } },
      front(g, t) { const age = (t * .7) % 1, x = 100 + age * 40, y = 58 - Math.sin(age * Math.PI) * 34; g.disc(x, y, 6, "#ffd23f"); g.disc(x, y, 4, "#e0a81e"); g.box(x - 1, y - 3, 2, 6, "#fff3c4"); for (let i = 1; i < 6; i += 1) { const old = Math.max(0, age - i * .04); g.box(100 + old * 40, 58 - Math.sin(old * Math.PI) * 34, 2, 2, "#fff3c4"); } } },
    astronaut: {
      back(g, t) { for (let i = 0; i < 34; i += 1) g.box(noise(i) * 160, noise(i + 50) * 96, i % 5 ? 1 : 2, i % 5 ? 1 : 2, Math.sin(t * 3 + i * 2) > -.4 ? WHITE : "#7f9cc8"); g.disc(136, 22, 13, "#3f86d8"); g.disc(133, 19, 6, "#6fc27a"); g.disc(140, 27, 4, "#6fc27a"); g.ring(136, 22, 15, "#bfe6ff", 1); const x = 34 + Math.sin(t * .9) * 5, y = 30 + Math.cos(t * .7) * 3; g.box(x - 6, y - 5, 12, 10, "#dbe3ee"); g.box(x - 3, y - 2, 6, 4, "#4fa8ff"); for (const side of [-1, 1]) { g.box(x + side * 16 - 8, y - 6, 16, 12, "#2b5fa8"); for (let bar = 1; bar < 4; bar += 1) g.box(x + side * 16 - 8 + bar * 4, y - 6, 1, 12, "#8fc8ff"); } },
      front(g, t) { for (let i = 0; i < 10; i += 1) { const age = (t * 1.5 + i / 10) % 1; g.alpha(1 - age); g.disc(80 + (noise(i) - .5) * 34 * (.4 + age), 102 + age * 6, 3 + age * 6, i % 3 ? "#e4ecf6" : "#ffb03c"); } g.alpha(1); } },
    streamer: {
      back(g, t) { g.box(6, 8, 148, 74, "#2b2140"); g.box(8, 10, 144, 70, "#3c2c60"); for (let i = 0; i < 9; i += 1) { const high = 10 + Math.abs(Math.sin(t * 4 + i * 1.7)) * 34; g.box(12 + i * 16, 78 - high, 10, high, i % 2 ? "#6b49b8" : "#5a3d9e"); } if (Math.sin(t * 5) > -.5) g.disc(20, 19, 4, "#ff3b4e"); g.box(28, 16, 20, 2, WHITE); g.box(28, 20, 12, 2, "#cfc2ee"); },
      front(g, t) { for (let i = 0; i < 9; i += 1) { const age = (t * .55 + i / 9) % 1, right = i % 2, x = (right ? 118 : 8) + noise(i) * 12, y = 100 - age * 88; g.alpha(1.2 - age); if (i % 3 === 0) g.heart(x + 8, y, "#ff5fa2"); else { g.box(x, y, 26, 8, i % 3 === 1 ? WHITE : "#d9fbf6"); g.box(x + 3, y + 3, 14 + noise(i + 4) * 6, 2, "#6b5a94"); } } g.alpha(1); } },
    random: { front(g, t) { for (let i = 0; i < 8; i += 1) { const angle = t * 1.5 + i * Math.PI / 4, x = 80 + Math.cos(angle) * 56, y = 60 + Math.sin(angle) * 34; g.box(x - 4, y - 6, 8, 2, WHITE); g.box(x + 3, y - 5, 2, 5, WHITE); g.box(x - 1, y - 1, 5, 2, WHITE); g.box(x - 1, y, 2, 3, WHITE); g.box(x - 1, y + 5, 2, 2, WHITE); } } },
  };

  /* ---------- 무대 ---------- */

  const field = Array.from({ length: STAGE_W * STAGE_H }, (_, index) => { const x = index % STAGE_W - STAGE_W / 2, y = Math.floor(index / STAGE_W) - 66; return [Math.atan2(y, x), Math.hypot(x, y)]; });
  let backdrop = null;
  // 뒤에서 도는 빛줄기와 바닥
  function paintBackdrop(context, color, t, dim) {
    backdrop ||= context.createImageData(STAGE_W, STAGE_H);
    const base = channels(dark(color, dim ? .8 : .62)), ray = channels(dark(color, dim ? .74 : .38)), glow = channels(light(color, .55)), pixels = backdrop.data;
    for (let index = 0; index < field.length; index += 1) {
      const [angle, distance] = field[index];
      const lit = Math.floor((angle + t * .35) / (Math.PI / 9)) & 1;
      // 가운데로 갈수록 밝게, 두 칸씩 엇갈려 찍어 옛날 화면처럼 보이게 한다.
      const x = index % STAGE_W, y = (index - x) / STAGE_W;
      const near = dim ? 0 : clamp(1 - distance / 62) * 5, step = (Math.floor(near) + (near % 1 > ((x + y * 2) % 4) / 4 ? 1 : 0)) / 9;
      const from = lit ? ray : base, at = index * 4;
      for (let channel = 0; channel < 3; channel += 1) pixels[at + channel] = from[channel] + (glow[channel] - from[channel]) * step;
      pixels[at + 3] = 255;
    }
    context.putImageData(backdrop, 0, 0);
  }
  function stand(g, color) { g.disc(80, 101, 0, color); for (let row = 0; row < 9; row += 1) { const half = Math.sqrt(1 - ((row - 4) / 5) ** 2) * 34; g.box(80 - half, 97 + row, half * 2, 1, row < 2 ? light(color, .55) : row > 6 ? dark(color, .55) : dark(color, .15)); } }

  // 캔버스 하나에 캐릭터를 세우고 움직인다. play를 부르면 화려하게 등장한다.
  function createStage(element) {
    element.width = STAGE_W;
    element.height = STAGE_H;
    const screen = element.getContext("2d");
    screen.imageSmoothingEnabled = false;
    const scene = canvas(STAGE_W, STAGE_H), context = scene.getContext("2d");
    let current = null, startedAt = 0, frame = 0, drawnAt = 0;
    function draw(now) {
      frame = 0;
      if (!current || !element.isConnected) return;
      frame = requestAnimationFrame(draw);
      // 등장이 끝나면 옛날 게임처럼 1초에 12장만 그린다. 가려져 있으면 그리지 않는다.
      if ((now - startedAt > 1_600 && now - drawnAt < 80) || !element.getClientRects().length) return;
      drawnAt = now;
      // 화면 효과를 [은은하게]나 [끄기]로 두면 번쩍임, 흔들림, 확대를 뺀다.
      const id = current, calm = FX.calm;
      const look = LOOKS[id] || LOOKS.civilian, g = painter(context, id), effect = EFFECTS[id] || {};
      const age = (now - startedAt) / 1000;
      const landed = age - .42, t = landed > 0 ? landed % LOOP : 0;
      context.setTransform(1, 0, 0, 1, 0, 0);
      paintBackdrop(context, look.color, calm ? 0 : age);
      // 땅에 내려설 때 화면이 흔들린다.
      const shaking = !calm && landed > 0 && landed < .3 ? Math.round((1 - landed / .3) * 3) * (Math.floor(age * 40) % 2 ? 1 : -1) : 0;
      context.setTransform(1, 0, 0, 1, 0, shaking);
      if (landed > 0) effect.back?.(g, t);
      stand(g, look.color);
      const fall = landed < 0 ? -((landed / .42) ** 2) * 110 : 0;
      const bob = landed > .5 ? Math.round(Math.sin(age * 4)) * .5 + .5 : 0;
      const casting = landed > .1 && t < 1.9, pose = casting ? "cast" : age % 3.1 < .12 ? "blink" : "idle";
      if (landed < 0) for (let trail = 1; trail < 5; trail += 1) g.hero(0, fall - trail * 11, .3 - trail * .05, light(look.color, .5), "idle");
      const squash = landed > 0 && landed < .16 ? 4 : 0;
      context.drawImage(heroSheet(id, pose), HERO_X - squash, HERO_Y + fall + squash * 1.5 - bob, HERO_W + squash * 2, HERO_H - squash * 1.5);
      if (landed > 0) effect.front?.(g, t);
      if (landed > 0 && landed < .55) { const size = easeOut(landed / .55); g.alpha(1 - size); g.ring(80, 101, 12 + size * 74, WHITE, 3, .3); g.ring(80, 101, 6 + size * 52, light(look.color, .5), 2, .3); g.alpha(1); }
      context.setTransform(1, 0, 0, 1, 0, 0);
      if (!calm && (age < .16 || (landed > 0 && landed < .1))) { g.alpha(age < .16 ? 1 - age / .16 : .75 - landed * 7); g.box(0, 0, STAGE_W, STAGE_H, WHITE); g.alpha(1); }
      const zoom = calm ? 1.08 : 1.08 + .85 * (1 - easeOut((landed - .45) * 2.2)) + (landed > LOOP && t < .3 ? .06 * (1 - t / .3) : 0);
      const width = STAGE_W / zoom, height = STAGE_H / zoom;
      screen.drawImage(scene, (STAGE_W - width) / 2, clamp(74 - height * .62, 0, STAGE_H - height), width, height, 0, 0, STAGE_W, STAGE_H);
    }
    return {
      play(id, again = false) {
        if (!again && current === id) { if (!frame) frame = requestAnimationFrame(draw); return false; }
        current = id;
        startedAt = performance.now();
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(draw);
        return true;
      },
      stop() { cancelAnimationFrame(frame); frame = 0; current = null; },
    };
  }

  // 얼굴 그림. 모르는 직업은 일반인으로 그린다.
  function paint(target, id) {
    const context = target.getContext?.("2d"), job = LOOKS[id] ? id : "civilian";
    if (!context || target.dataset.job === job) return;
    target.dataset.job = job;
    context.fillStyle = light(LOOKS[job].color, .35);
    context.fillRect(0, 0, 36, 36);
    context.fillStyle = light(LOOKS[job].color, .6);
    for (let index = 0; index < 36; index += 6) context.fillRect(index, 0, 3, 36);
    context.drawImage(heroSheet(job), -6, -4);
  }

  // 목록에 쓰는 얼굴 그림
  const portraits = new Map();
  function portrait(id) {
    if (!portraits.has(id)) {
      const sheet = canvas(36, 36);
      paint(sheet, id);
      portraits.set(id, sheet.toDataURL());
    }
    return portraits.get(id);
  }

  return Object.freeze({ createStage, paint, portrait, color: (id) => (LOOKS[id] || LOOKS.civilian).color, ids: Object.keys(LOOKS) });
})();
