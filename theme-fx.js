"use strict";

// 화면 스타일마다 다른 이펙트와 컷인. 언제 나오는지는 fx.js, game-fx.js, game.js 가 정하고, 여기서는 어떤 모양인지만 정한다.
// 색은 부르는 쪽에서 준 색(위험은 빨강, 얼음은 하늘색)을 그대로 쓰므로 뜻은 어느 스타일에서나 같다.
// 어린이 화면에서는 스타일과 상관없이 원래 이펙트를 쓴다.
const THEME_FX = (() => {
  const TAU = Math.PI * 2;
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const easeOut = (value) => 1 - (1 - clamp(value)) ** 3;
  const easeInOut = (value) => { const v = clamp(value); return v < .5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2; };
  // 매번 같은 값이 나오는 흩어짐
  const seeded = (seed) => { let value = seed * 7919 + 13; return () => { value = (value * 16807) % 2147483647; return value / 2147483647; }; };
  const FONT = '"D2Coding", Consolas, "Cascadia Mono", monospace';
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  /* ---------- 작은 알갱이 모양. 가운데가 (0, 0), 크기는 s ---------- */
  const heartPath = (g, s) => { g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(-s * 1.7, -s * .1, -s * .9, -s * 1.3, 0, -s * .45); g.bezierCurveTo(s * .9, -s * 1.3, s * 1.7, -s * .1, 0, s); g.closePath(); };
  const starPath = (g, s, points = 4, inner = .3) => { g.beginPath(); for (let k = 0; k < points * 2; k += 1) { const a = k * Math.PI / points - Math.PI / 2, far = k % 2 ? s * inner : s; g.lineTo(Math.cos(a) * far, Math.sin(a) * far); } g.closePath(); };
  // 해적 화면의 판자와 밧줄 그림. 처음 쓸 때 한 번만 받아 온다.
  const woods = {};
  const pirateWood = (name) => { const one = woods[name] ||= Object.assign(new Image(), { src: `./assets/forge/pirate-${name}.webp?v=4` }); return one.complete && one.naturalWidth ? one : null; };
  const BITS = {
    drop(g, s) { g.beginPath(); g.moveTo(0, -s * 1.8); g.quadraticCurveTo(s * .95, 0, 0, s * .8); g.quadraticCurveTo(-s * .95, 0, 0, -s * 1.8); g.fill(); },
    speck(g, s) { g.beginPath(); g.ellipse(0, 0, s * .8, s * .5, 0, 0, TAU); g.fill(); },
    ash(g, s) { g.fillRect(-s * .5, -s * .35, s, s * .7); },
    bat(g, s, age) { const flap = Math.sin(age * 34) * s * .9; g.beginPath(); g.moveTo(0, s * .5); g.quadraticCurveTo(-s, -flap * .4, -s * 2.4, -flap); g.quadraticCurveTo(-s * 1.5, s * .3, 0, -s * .4); g.quadraticCurveTo(s * 1.5, s * .3, s * 2.4, -flap); g.quadraticCurveTo(s, -flap * .4, 0, s * .5); g.fill(); },
    heart(g, s) { heartPath(g, s); g.fill(); },
    star(g, s) { starPath(g, s * 1.25, 5, .48); g.fill(); },
    twinkle(g, s) { starPath(g, s * 1.5, 4, .22); g.fill(); },
    petal(g, s) { g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 1.1, 0, 0, s); g.quadraticCurveTo(-s * .7, 0, 0, -s); g.fill(); },
    pixel(g, s) { g.fillRect(-s * .6, -s * .6, s * 1.2, s * 1.2); },
    bar(g, s) { g.fillRect(-s * 1.8, -s * .22, s * 3.6, s * .44); },
    chip(g, s) { g.beginPath(); g.moveTo(-s, -s * .3); g.lineTo(-s * .1, -s); g.lineTo(s, -s * .2); g.lineTo(s * .3, s * .9); g.closePath(); g.fill(); },
    coin(g, s, age, item) { const wide = Math.abs(Math.cos(age * 9 + item.turn)) * .85 + .15; g.beginPath(); g.ellipse(0, 0, s * wide, s, 0, 0, TAU); g.fill(); g.lineWidth = Math.max(1, s * .2); g.strokeStyle = "#8a5a12"; g.stroke(); },
    gem(g, s) { g.beginPath(); g.moveTo(-s, -s * .3); g.lineTo(-s * .5, -s * .9); g.lineTo(s * .5, -s * .9); g.lineTo(s, -s * .3); g.lineTo(0, s); g.closePath(); g.fill(); },
    bubble(g, s) { g.lineWidth = Math.max(1, s * .2); g.strokeStyle = g.fillStyle; g.beginPath(); g.arc(0, 0, s, 0, TAU); g.stroke(); g.beginPath(); g.arc(-s * .35, -s * .35, s * .22, 0, TAU); g.fill(); },
    glyph(g, s, age, item) { g.font = `700 ${Math.round(s * 2.4)}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(item.glyph, 0, 0); },
  };
  const GLYPHS = ["0", "1", "{", "}", "<", ">", ";", "/", "#", "=", "(", ")", "$"];

  // 알갱이 하나를 그린다. along 이면 날아가는 쪽을 바라본다.
  function drawBit(g, item, age) {
    g.globalAlpha = item.alpha * Math.min(1, (1 - age) * 2.4);
    g.fillStyle = item.color;
    g.save();
    g.translate(item.x, item.y);
    g.rotate(item.along ? Math.atan2(item.vy, item.vx) - Math.PI / 2 : item.turn + age * item.spin);
    BITS[item.bit](g, item.size * (item.keep ? 1 : 1 - age * .45), age, item);
    g.restore();
  }

  /* ---------- 고리: 누른 자리, 능력, 도착 ---------- */
  function stroke(g, item, age) { g.globalAlpha = item.alpha * (1 - age) ** 1.4; g.strokeStyle = item.color; g.fillStyle = item.color; g.lineWidth = Math.max(.6, item.width * (1 - age * .6)); }
  const RINGS = {
    // 손전등 불빛이 번졌다가 사그라든다.
    horror(g, item, age) {
      const far = item.size * (.5 + easeOut(age) * 1.1), glow = g.createRadialGradient(item.x, item.y, 0, item.x, item.y, far);
      glow.addColorStop(0, "rgba(255, 236, 204, .85)"); glow.addColorStop(.35, "rgba(255, 222, 176, .32)"); glow.addColorStop(1, "rgba(255, 214, 160, 0)");
      g.globalAlpha = item.alpha * (1 - age) ** 1.8; g.fillStyle = glow; g.beginPath(); g.arc(item.x, item.y, far, 0, TAU); g.fill();
    },
    pink(g, item, age) {
      stroke(g, item, age); const s = item.size * easeOut(age) * .72;
      g.save(); g.translate(item.x, item.y); g.lineJoin = "round"; heartPath(g, Math.max(.1, s)); g.stroke();
      for (let k = 0; k < 6; k += 1) { const a = k / 6 * TAU + .4; g.save(); g.translate(Math.cos(a) * s * 1.35, Math.sin(a) * s * 1.2); starPath(g, item.width * 1.6 * (1 - age), 4, .25); g.fill(); g.restore(); }
      g.restore();
    },
    cyber(g, item, age) {
      stroke(g, item, age); const s = item.size * easeOut(age);
      const hex = (dx, color) => { g.strokeStyle = color; g.beginPath(); for (let k = 0; k < 6; k += 1) { const a = k / 6 * TAU + Math.PI / 6; g.lineTo(item.x + dx + Math.cos(a) * s, item.y + Math.sin(a) * s); } g.closePath(); g.stroke(); };
      hex(-3, "#ff4fd2"); hex(0, item.color);
      for (const side of [-1, 1]) g.fillRect(item.x + side * s * 1.14 - (side < 0 ? 14 : 0), item.y - 1.5, 14, 3);
    },
    // 룬이 새겨진 마법진
    dungeon(g, item, age) {
      stroke(g, item, age); const s = item.size * easeOut(age), turn = age * 1.3;
      g.beginPath(); g.arc(item.x, item.y, Math.max(.1, s), 0, TAU); g.stroke();
      g.lineWidth *= .55; g.beginPath(); g.arc(item.x, item.y, Math.max(.1, s * .8), 0, TAU);
      for (let q = 0; q < 2; q += 1) for (let k = 0; k <= 4; k += 1) { const a = turn + q * Math.PI / 4 + k * Math.PI / 2; g[k ? "lineTo" : "moveTo"](item.x + Math.cos(a) * s * .8, item.y + Math.sin(a) * s * .8); }
      for (let k = 0; k < 12; k += 1) { const a = -turn + k / 12 * TAU; g.moveTo(item.x + Math.cos(a) * s * .84, item.y + Math.sin(a) * s * .84); g.lineTo(item.x + Math.cos(a + (k % 3 ? 0 : .07)) * s * .96, item.y + Math.sin(a + (k % 3 ? 0 : .07)) * s * .96); }
      g.stroke();
    },
    // 물 위의 물결
    pirate(g, item, age) {
      stroke(g, item, age);
      for (const late of [0, .16, .32]) { const at = clamp((age - late) / (1 - late)); if (!at) continue; const s = item.size * easeOut(at) * 1.1; g.beginPath(); g.ellipse(item.x, item.y, s, s * .52, 0, 0, TAU); g.stroke(); }
    },
    // 조준 고리
    space(g, item, age) {
      stroke(g, item, age); const s = item.size * easeOut(age), turn = age * .9;
      g.beginPath(); for (let k = 0; k < 4; k += 1) { const a = turn + k * Math.PI / 2; g.moveTo(item.x + Math.cos(a + .2) * s, item.y + Math.sin(a + .2) * s); g.arc(item.x, item.y, Math.max(.1, s), a + .2, a + 1.37); } g.stroke();
      g.lineWidth *= .5; g.beginPath(); g.arc(item.x, item.y, Math.max(.1, s * .62), 0, TAU);
      for (let k = 0; k < 4; k += 1) { const a = k * Math.PI / 2; g.moveTo(item.x + Math.cos(a) * s * .78, item.y + Math.sin(a) * s * .78); g.lineTo(item.x + Math.cos(a) * s * 1.2, item.y + Math.sin(a) * s * 1.2); } g.stroke();
    },
    // 글자를 고른 듯한 네 귀퉁이
    dev(g, item, age) {
      stroke(g, item, age); const s = item.size * easeOut(age) * .85, leg = s * .42;
      g.beginPath(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(item.x + x * s - x * leg, item.y + y * s * .7); g.lineTo(item.x + x * s, item.y + y * s * .7); g.lineTo(item.x + x * s, item.y + y * s * .7 - y * leg); } g.stroke();
      g.globalAlpha *= .8; g.fillRect(item.x + s * .1, item.y - s * .22, Math.max(2, s * .16), s * .44);
    },
  };

  /* ---------- 화면 가장자리: 정전, 얼음, 피 ---------- */
  function edgeGlow(g, item, amount, from = .5) {
    const wide = innerWidth, high = innerHeight, far = Math.hypot(wide, high) / 2, glow = g.createRadialGradient(wide / 2, high / 2, far * from, wide / 2, high / 2, far);
    glow.addColorStop(0, `${item.color}00`); glow.addColorStop(1, item.color);
    g.globalAlpha = amount; g.fillStyle = glow; g.fillRect(0, 0, wide, high);
  }
  const swell = (age) => Math.sin(clamp(age * 1.02) * Math.PI);
  const WASHES = {
    // 가장자리부터 연기가 어둡게 조여 온다.
    horror(g, item, age) { edgeGlow(g, item, item.alpha * .75 * swell(age), item.from ?? .42); smoke(g, innerWidth, innerHeight, swell(age) * .5, age * 6); },
    pink(g, item, age) {
      const amount = swell(age), size = Math.min(innerWidth, innerHeight) * .13, random = seeded(item.seed);
      g.globalAlpha = item.alpha * .85 * amount; g.fillStyle = item.color; g.beginPath();
      const puff = (x, y) => { const r = size * (.6 + random() * .7) * amount; g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); };
      for (let x = 0; x <= innerWidth + size; x += size * .95) { puff(x, -size * .2); puff(x, innerHeight + size * .2); }
      for (let y = 0; y <= innerHeight; y += size * .95) { puff(-size * .2, y); puff(innerWidth + size * .2, y); }
      g.fill();
      edgeGlow(g, item, item.alpha * .45 * amount, item.from ?? .5);
    },
    cyber(g, item, age) {
      const amount = swell(age), random = seeded(item.seed), rows = 22, tall = innerHeight / rows;
      edgeGlow(g, item, item.alpha * .55 * amount, item.from ?? .5);
      for (let k = 0; k < rows; k += 1) for (const right of [0, 1]) {
        const long = innerWidth * (.02 + random() * .13) * easeOut(age * (1.4 + random())) , x = right ? innerWidth - long : 0;
        g.globalAlpha = item.alpha * amount * .8; g.fillStyle = item.color; g.fillRect(x, k * tall + 2, long, tall - 5);
        g.globalAlpha = amount * .9; g.fillStyle = k % 3 ? "#4beaff" : "#ff4fd2"; g.fillRect(right ? x - 4 : long, k * tall + 2, 4, tall - 5);
      }
    },
    // 바닥에서 연기가 오른다.
    dungeon(g, item, age, tools) {
      const amount = swell(age), random = seeded(item.seed);
      edgeGlow(g, item, item.alpha * .65 * amount, item.from ?? .5);
      for (let k = 0; k < 16; k += 1) { const x = random() * innerWidth, r = innerHeight * (.12 + random() * .2), y = innerHeight * (1.08 - easeOut(age) * (.1 + random() * .34)); g.globalAlpha = item.alpha * .42 * amount; g.drawImage(tools.sprite(item.color), x - r, y - r, r * 2, r * 2); }
    },
    // 파도가 차올랐다가 빠진다.
    pirate(g, item, age) {
      const amount = swell(age);
      edgeGlow(g, item, item.alpha * .5 * amount, item.from ?? .5);
      for (let layer = 0; layer < 3; layer += 1) {
        const top = innerHeight * (1 - amount * (.24 - layer * .065)), long = 150 + layer * 50;
        g.globalAlpha = item.alpha * (.4 + layer * .22); g.fillStyle = item.color; g.beginPath(); g.moveTo(0, innerHeight);
        for (let x = 0; x <= innerWidth + 12; x += 12) g.lineTo(x, top + Math.sin(x / long * TAU + age * 7 * (layer % 2 ? -1 : 1) + layer) * (13 - layer * 2));
        g.lineTo(innerWidth, innerHeight); g.closePath(); g.fill();
        g.globalAlpha = .5 * amount; g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.stroke();
      }
    },
    space(g, item, age) {
      const amount = swell(age), gap = 16 + (1 - easeOut(age * 2)) * 60, leg = Math.min(innerWidth, innerHeight) * .2;
      edgeGlow(g, item, item.alpha * .7 * amount, item.from ?? .5);
      g.globalAlpha = Math.min(1, item.alpha * 1.5) * amount; g.strokeStyle = item.color; g.lineWidth = 5; g.beginPath();
      for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const px = x ? innerWidth - gap : gap, py = y ? innerHeight - gap : gap, sx = x ? -1 : 1, sy = y ? -1 : 1; g.moveTo(px + sx * leg, py); g.lineTo(px + sx * 22, py); g.lineTo(px, py + sy * 22); g.lineTo(px, py + sy * leg); }
      g.stroke();
      const line = innerHeight * easeOut(age); g.globalAlpha *= .4; g.fillStyle = item.color; g.fillRect(0, line, innerWidth, 2);
    },
    dev(g, item, age) {
      const amount = swell(age), random = seeded(item.seed), size = 17, rows = Math.ceil(innerHeight / 22);
      edgeGlow(g, item, item.alpha * .6 * amount, item.from ?? .5);
      g.globalAlpha = Math.min(1, item.alpha * 1.3) * amount; g.fillStyle = light(item.color, .35); g.font = `700 ${size}px ${FONT}`; g.textBaseline = "top";
      const shown = rows * easeOut(age * 1.8);
      for (let k = 0; k < rows; k += 1) { let text = ""; for (let n = 3 + Math.floor(random() * 11); n > 0; n -= 1) text += GLYPHS[Math.floor(random() * GLYPHS.length)]; if (k > shown) continue; g.textAlign = "left"; g.fillText(text, 6, k * 22); g.textAlign = "right"; g.fillText(text, innerWidth - 6, innerHeight - k * 22 - size); }
    },
  };

  /* ---------- 화면을 가로지르는 것 ---------- */
  function slash(g, x, y, long, wide, angle, age, bend = .22) {
    const shown = easeOut(age * 3.2);
    g.save(); g.translate(x, y); g.rotate(angle); g.beginPath(); g.moveTo(-long / 2, 0); const end = -long / 2 + long * shown;
    g.quadraticCurveTo((end - long / 2) / 2, -long * bend * shown - wide, end, 0); g.quadraticCurveTo((end - long / 2) / 2, -long * bend * shown + wide, -long / 2, 0); g.fill(); g.restore();
  }
  const BEAMS = {
    // 손톱자국 네 줄
    horror(g, item, age) { const out = age < .12 ? 1 : age < .2 ? .35 : age < .34 ? .9 : (1 - age) * 1.2; g.globalAlpha = clamp(item.alpha * 1.4 * out); g.fillStyle = "#030405"; g.fillRect(0, 0, innerWidth, innerHeight); },
    // 별이 줄지어 지나간다
    pink(g, item, age) { const at = easeOut(age); for (let k = 0; k < 26; k += 1) { const t = at * 1.25 - k * .022; if (t < 0 || t > 1) continue; const x = innerWidth * t, y = innerHeight * (.62 - Math.sin(t * Math.PI) * .34); g.globalAlpha = Math.min(1, item.alpha * 2.2) * (1 - k / 26) * (1 - age); g.fillStyle = k % 3 ? item.color : "#ffffff"; g.save(); g.translate(x, y + Math.sin(k * 2.1) * 9); g.rotate(k + age * 3); if (k % 2) heartPath(g, 12 * (1 - k / 32)); else starPath(g, 14 * (1 - k / 32), 4, .28); g.fill(); g.restore(); } },
    // 화면이 옆으로 어긋난 듯한 가로줄
    cyber(g, item, age) { const random = seeded(item.seed); for (let k = 0; k < 9; k += 1) { const y = innerHeight * (.12 + random() * .76), long = innerWidth * (.16 + random() * .3), way = k % 2 ? 1 : -1, x = (way > 0 ? -long : innerWidth) + way * easeOut(age) * (innerWidth + long); g.globalAlpha = Math.min(1, item.alpha * 1.8) * (1 - age); g.fillStyle = k % 3 === 0 ? "#ff4fd2" : k % 3 === 1 ? "#4beaff" : item.color; g.fillRect(x, y, long, 2 + (k % 4) * 3); } },
    // 크게 휘두른 칼자국
    dungeon(g, item, age) { const long = Math.min(innerWidth, innerHeight * 1.4) * .9; g.globalAlpha = Math.min(1, item.alpha * 1.7) * (1 - age); g.fillStyle = item.color; slash(g, innerWidth / 2, innerHeight * .56, long, 20, -.5, age, .3); g.fillStyle = "#fff6df"; slash(g, innerWidth / 2, innerHeight * .56, long, 6, -.5, age, .3); },
    pirate(g, item, age) { const long = Math.min(innerWidth, innerHeight * 1.4) * .74; g.globalAlpha = Math.min(1, item.alpha * 1.7) * (1 - age); g.fillStyle = item.color; slash(g, innerWidth / 2, innerHeight * .56, long, 16, -.62, age, .26); slash(g, innerWidth / 2, innerHeight * .56, long, 16, Math.PI + .62, clamp(age * 1.2 - .12), .26); },
    // 위아래로 훑는 스캔 줄
    space(g, item, age) { const x = innerWidth * (easeInOut(age) * 1.2 - .1), tail = innerWidth * .16, glow = g.createLinearGradient(x - tail, 0, x, 0); glow.addColorStop(0, `${item.color}00`); glow.addColorStop(1, item.color); g.globalAlpha = Math.min(1, item.alpha * 1.3) * swell(age); g.fillStyle = glow; g.fillRect(x - tail, 0, tail, innerHeight); g.fillStyle = "#e9fbff"; g.fillRect(x, 0, 3, innerHeight); for (let y = 20; y < innerHeight; y += 60) g.fillRect(x - 12, y, 12, 2); },
    dev(g, item, age) { const y = innerHeight * easeInOut(age); g.globalAlpha = Math.min(1, item.alpha * 1.6) * swell(age); g.fillStyle = item.color; g.fillRect(0, y, innerWidth, 3); g.font = `700 16px ${FONT}`; g.textAlign = "left"; g.textBaseline = "bottom"; for (let k = 1; k < 7; k += 1) { g.globalAlpha *= .8; g.fillText("01101001 ".repeat(Math.ceil(innerWidth / 90)).slice(k), k * 14, y - k * 20 + 18); } },
  };

  /* ---------- 스타일마다 튀는 알갱이 ---------- */
  const LOOKS = {
    horror: { bits: ["speck", "ash"], fall: 40, drag: 2.6, size: .5, tints: ["#d9d3c8", "#8f8a82"], tint: .6, rain: ["ash", "ash", "speck"], rainColors: ["#c9c4bb", "#8a857d", "#d8a26a"], sink: ["ash"], sinkColors: ["#6e6a64", "#3c3a37"], sinkUp: -1 },
    pink: { bits: ["heart", "star", "twinkle", "petal"], fall: 60, drag: 2.2, size: .8, tints: ["#ff8fb8", "#ffe08a", "#ffffff"], tint: .5, rain: ["petal", "heart", "star"], rainColors: ["#ff8fb8", "#ffd1e2", "#ffe08a", "#cbb7f5", "#ffffff"], sink: ["petal", "heart"], sinkColors: ["#c38aa3", "#e0a9c0"], sinkUp: -1 },
    cyber: { bits: ["pixel", "bar", "pixel"], fall: 0, drag: 3.4, size: .5, tints: ["#4beaff", "#ff4fd2", "#ffd84a"], tint: .5, flat: true, rain: ["bar", "pixel"], rainColors: ["#4beaff", "#ff4fd2", "#ffd84a"], upright: true, sink: ["pixel", "bar"], sinkColors: ["#ff3d6e", "#7a2396"], sinkUp: -1 },
    dungeon: { bits: ["chip", "twinkle", "chip"], fall: 420, drag: 1.6, size: .6, tints: ["#ffb454", "#7d7468", "#ffd98a"], tint: .5, rain: ["coin", "gem", "coin"], rainColors: ["#f0c04a", "#ffd97a", "#d1495b", "#4aa3d1", "#5fb56a"], sink: ["chip", "speck"], sinkColors: ["#6d655a", "#ff8a3a"], sinkUp: 1 },
    pirate: { bits: ["chip", "ash", "chip"], fall: 520, drag: 1.3, size: .6, tints: ["#8a5f3c", "#c79a63", "#e8bd7c"], tint: .3, rain: ["coin"], rainColors: ["#d9a94a", "#c9913a", "#e8c77c"], sink: ["ash"], sinkColors: ["#8a7a68", "#b09a80"], sinkUp: 0 },
    space: { bits: ["twinkle", "speck", "twinkle"], fall: 0, drag: 1.5, size: .62, tints: ["#bfeeff", "#ffffff", "#67d3ff"], tint: .5, glow: true, rain: ["twinkle", "speck"], rainColors: ["#ffffff", "#8fe2ff", "#ffe7a0", "#b48bff"], sink: ["chip", "speck"], sinkColors: ["#8fa6b8", "#ff7a8c"], sinkUp: 1 },
    dev: { bits: ["glyph"], fall: 0, drag: 2.4, size: .62, tints: ["#6cf298", "#ffd479", "#a9ffc6"], tint: .55, flat: true, rain: ["glyph"], rainColors: ["#6cf298", "#2bd06a", "#a9ffc6"], upright: true, sink: ["glyph"], sinkColors: ["#ff7d7d", "#8a2b2b"], sinkUp: -1 },
  };

  const parse = (color) => { const value = /^#([0-9a-f]{6})/i.exec(color)?.[1] || "ffffff"; return [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16)); };
  const hex = (channels) => `#${channels.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
  const shade = (color, amount) => hex(parse(color).map((value) => value * (1 - amount)));
  const light = (color, amount) => hex(parse(color).map((value) => value + (255 - value) * amount));

  // fx.js 가 물어본다. 원래 화면이거나 어린이 화면이면 null 이라 원래 이펙트가 나온다.
  // 연출 스킨을 쓰면 화면 스타일 대신 그 스타일의 이펙트가 나온다. wear 는 상점에서 잠깐 미리 볼 때 쓴다.
  let worn = "";
  function wear(style) { worn = style; }
  function current(skin = "") {
    if (typeof uiStyle !== "function" || (typeof kids === "object" && kids.on)) return null;
    const style = worn || skin || myLook()?.fx || uiStyle();
    return LOOKS[style] ? style : null;
  }
  const bitOf = (look, list, color, size) => {
    const bit = pick(list);
    return { kind: "art", draw: drawBit, bit, size, color, turn: look.flat ? 0 : Math.random() * TAU, spin: look.flat ? 0 : (Math.random() - .5) * 9, along: look.along && bit === "drop", glyph: pick(GLYPHS), solid: !look.glow };
  };

  // tools: { add, sprite, calm }
  const effects = {
    burst(style, tools, x, y, { color, count, power, size, life, fall, spread, turn }) {
      const look = LOOKS[style], many = Math.round(count * (tools.calm ? .4 : .85));
      for (let index = 0; index < many; index += 1) {
        const angle = turn + (Math.random() - .5) * spread, speed = power * (.25 + Math.random() * .9) * (tools.calm ? .5 : 1);
        let vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
        if (look.flat) { if (Math.random() < .5) vy *= .15; else vx *= .15; }
        tools.add({ ...bitOf(look, look.bits, Math.random() < look.tint ? pick(look.tints) : color, size * look.size * (.45 + Math.random() * .75)), x, y, vx, vy, drag: look.drag, fall: fall + look.fall * (tools.calm ? .5 : 1), life: life * (.7 + Math.random() * .7) });
      }
    },
    ring(style, tools, item) { tools.add({ ...item, kind: "art", draw: RINGS[style], seed: Math.random() * 9e4 | 0, solid: style !== "space" && style !== "cyber" }); },
    wash(style, tools, item) { tools.add({ ...item, kind: "art", draw: WASHES[style], seed: Math.random() * 9e4 | 0, solid: true }); },
    beam(style, tools, item) { tools.add({ ...item, kind: "art", draw: BEAMS[style], seed: Math.random() * 9e4 | 0, solid: true }); },
    rain(style, tools, count) {
      const look = LOOKS[style], many = tools.calm ? count * .3 : count;
      for (let index = 0; index < many; index += 1) {
        const item = bitOf(look, look.rain, pick(look.rainColors), 5 + Math.random() * 7), up = item.bit === "bat";
        tools.add({ ...item, turn: up ? 0 : item.turn, spin: up ? 0 : item.spin, keep: true, x: Math.random() * innerWidth, y: up ? innerHeight * (.6 + Math.random() * .5) : -20 - Math.random() * 160, vx: up ? (Math.random() - .5) * 260 : look.upright ? 0 : (Math.random() - .5) * 70, vy: up ? -190 - Math.random() * 160 : 100 + Math.random() * 170, fall: up ? 0 : 60, life: 2_600 + Math.random() * 1_600, wait: Math.random() * 900 });
      }
    },
    sink(style, tools) {
      const look = LOOKS[style];
      for (let index = 0; index < (tools.calm ? 10 : 38); index += 1) {
        const up = look.sinkUp > 0;
        tools.add({ ...bitOf(look, look.sink, pick(look.sinkColors), 5 + Math.random() * 8), keep: true, x: Math.random() * innerWidth, y: up ? innerHeight * (.6 + Math.random() * .45) : -20 - Math.random() * 120, vx: (Math.random() - .5) * 26, vy: up ? -26 - Math.random() * 60 : 60 + Math.random() * 140, fall: up ? 0 : 90, alpha: .85, life: 2_400 + Math.random() * 1_600, wait: Math.random() * 700 });
      }
    },
  };

  /* ---------- 컷인: 게임 시작, 투표, 게임 끝 ---------- */
  // paint(g, w, h, amount, opening, t, tone): amount 0 이면 다 열리고 1 이면 다 덮인다. t 는 덮인 뒤 흐른 초.
  const TONES = { start: "#4f9bff", boss: "#ff4a5f", vote: "#ffb43c", win: "#45d796", lose: "#ff4a5f" };
  const fillAll = (g, w, h, stops) => { const back = g.createLinearGradient(0, 0, 0, h); stops.forEach(([at, color]) => back.addColorStop(at, color)); g.fillStyle = back; g.fillRect(0, 0, w, h); };
  const spot = (g, x, y, r, color, alpha) => { const glow = g.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, color); glow.addColorStop(1, `${color}00`); g.globalAlpha = alpha; g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
  const plate = (g, points, fill, line, wide) => { g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = wide; g.stroke(); } };

  // 연기 한 덩이를 한 번만 그려 두고 크기와 자리를 바꿔 겹친다. 실제 연기처럼 결이 흐트러진다.
  let puff = null;
  function puffArt() {
    if (puff) return puff;
    const size = 192, random = seeded(77), grid = Array.from({ length: 4096 }, random), at = (x, y) => grid[((y & 63) << 6) | (x & 63)], mix = (a, b, k) => a + (b - a) * k;
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v); };
    const cloud = (x, y) => noise(x, y) * .5 + noise(x * 2.03 + 9, y * 2.03) * .27 + noise(x * 4.1, y * 4.1 + 5) * .15 + noise(x * 8.2 + 3, y * 8.2) * .08;
    puff = document.createElement("canvas"); puff.width = puff.height = size;
    const pen = puff.getContext("2d"), dots = pen.createImageData(size, size);
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      const u = x / size * 5, v = y / size * 5, bend = cloud(u + 20, v), round = Math.max(0, 1 - Math.hypot(x / size - .5, y / size - .5) * 2), thick = cloud(u + bend * 2.2, v + bend * 1.6), k = (y * size + x) * 4;
      dots.data[k] = 96; dots.data[k + 1] = 104; dots.data[k + 2] = 113; dots.data[k + 3] = clamp((thick - .36) * 2.6) * round ** .8 * 255;
    }
    pen.putImageData(dots, 0, 0); return puff;
  }
  function smoke(g, w, h, amount, t) {
    if (amount <= .01) return;
    const random = seeded(12), art = puffArt(), big = Math.max(w, h);
    for (let k = 0; k < 16; k += 1) {
      const side = k % 2 ? 1 : -1, size = big * (.5 + random() * .5), home = .5 + side * random() * .5, y = h * random(), away = side * (1 - amount) * .75, turn = random() * TAU + t * (.03 + random() * .05) * side;
      g.save(); g.globalAlpha = amount * (.16 + random() * .2); g.translate((home + away) * w + Math.sin(t * .22 + k) * w * .03, y); g.rotate(turn); g.drawImage(art, -size / 2, -size / 2, size, size); g.restore();
    }
  }

  const CURTAINS = {
    // 짙은 연기가 양옆에서 밀려와 덮고, 천천히 걷힌다.
    horror(g, w, h, amount, opening, t, tone) {
      const deep = easeInOut(amount); g.save(); g.globalAlpha = clamp(deep * 1.5 - .5); fillAll(g, w, h, [[0, "#0b0e11"], [.55, "#07090b"], [1, "#030405"]]); g.globalAlpha = 1;
      smoke(g, w, h, deep, t); spot(g, w / 2, h * .47, h * .62, "#5a6068", .22 * deep); g.restore();
    },
    // 하트 모양으로 조여 들었다가, 하트가 커지며 열린다.
    pink(g, w, h, amount, opening, t, tone) {
      const hole = (1 - easeInOut(amount)) * Math.hypot(w, h) * .92;
      g.save(); g.beginPath(); g.rect(0, 0, w, h);
      if (hole > 1) { g.save(); g.translate(w / 2, h * .48); const s = hole; g.moveTo(0, s); g.bezierCurveTo(s * 1.7, -s * .1, s * .9, -s * 1.3, 0, -s * .45); g.bezierCurveTo(-s * .9, -s * 1.3, -s * 1.7, -s * .1, 0, s); g.restore(); }
      g.clip("evenodd"); fillAll(g, w, h, [[0, "#ffd9e8"], [.5, "#ffeaf2"], [1, "#ffc3da"]]);
      const stripe = Math.max(34, w / 26); g.fillStyle = "rgba(255, 255, 255, .5)"; g.save(); g.translate(((t * 10) % (stripe * 2)), 0);
      for (let x = -h - stripe * 4; x < w + stripe * 2; x += stripe * 2) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.lineTo(x + h + stripe, 0); g.lineTo(x + stripe, h); g.fill(); } g.restore();
      spot(g, w / 2, h * .48, h * .7, "#ffffff", .9);
      const lace = w / Math.ceil(w / 74); for (const [y, way] of [[0, 1], [h, -1]]) { g.fillStyle = "#ff9dc1"; for (let x = 0; x <= w; x += lace) { g.beginPath(); g.arc(x, y, lace * .74, 0, TAU); g.fill(); } g.fillStyle = "#fff"; for (let x = lace / 2; x <= w; x += lace) { g.beginPath(); g.arc(x, y, lace * .44, 0, TAU); g.fill(); } void way; }
      const random = seeded(11); for (let k = 0; k < 26; k += 1) { const x = random() * w, speed = 14 + random() * 26, y = h - ((random() * h + t * speed) % (h * 1.1)), s = 7 + random() * 15; g.save(); g.translate(x + Math.sin(t + k) * 9, y); g.rotate(Math.sin(t * .8 + k) * .3); g.globalAlpha = .8; g.fillStyle = ["#ff8fb8", "#ffffff", "#ffe08a", light(tone, .55)][k % 4]; if (k % 4 === 2) starPath(g, s, 5, .48); else heartPath(g, s); g.fill(); g.restore(); }
      g.restore();
      if (hole > 1) { g.save(); g.translate(w / 2, h * .48); heartPath(g, hole); g.lineWidth = 12; g.strokeStyle = "#ff6f9f"; g.stroke(); g.lineWidth = 4; g.strokeStyle = "#fff"; g.stroke(); g.restore(); }
    },
    // 네온 띠가 양옆에서 미끄러져 들어와 맞물린다.
    cyber(g, w, h, amount, opening, t, tone) {
      const rows = 14, tall = h / rows;
      for (let k = 0; k < rows; k += 1) {
        const at = easeOut(clamp(amount * 1.6 - (k % 5) * .13)), left = k % 2 === 0; if (at <= 0) continue;
        const x = left ? -w * (1 - at) : w * (1 - at);
        g.save(); g.beginPath(); g.rect(x, k * tall - .5, w, tall + 1); g.clip(); fillAll(g, w, h, [[0, "#050818"], [.58, "#0b1430"], [1, "#240f4a"]]);
        g.strokeStyle = "#22e6ff"; g.lineWidth = 1.4; g.globalAlpha = .34; g.beginPath(); for (let q = -14; q <= 14; q += 1) { g.moveTo(w / 2 + q * w * .03, h * .6); g.lineTo(w / 2 + q * w * .2, h); } for (let q = 0; q < 9; q += 1) { const y = h * .6 + h * .4 * (((q + (t * .5) % 1) / 9) ** 2); g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); g.globalAlpha = 1;
        spot(g, w * .5, h * .6, h * .55, "#ff3fd0", .22); spot(g, w * .5, h * .4, h * .6, tone, .2);
        g.restore();
        if (at < 1) { g.fillStyle = left ? "#4beaff" : "#ff4fd2"; g.fillRect(left ? x + w - 5 : x, k * tall, 5, tall - 1); }
      }
      if (amount < 1) return;
      // 위아래 경고 띠
      for (const [y, way] of [[h * .1, 1], [h * .86, -1]]) { const thick = Math.max(16, h * .034), pitch = thick * 2; g.save(); g.beginPath(); g.rect(0, y, w, thick); g.clip(); g.fillStyle = "#120d02"; g.fillRect(0, y, w, thick); g.fillStyle = "#ffd21f"; for (let x = -pitch * 2 + ((t * 26 * way) % pitch); x < w + pitch; x += pitch) { g.beginPath(); g.moveTo(x, y + thick); g.lineTo(x + thick, y); g.lineTo(x + thick * 1.9, y); g.lineTo(x + thick * .9, y + thick); g.fill(); } g.restore(); g.fillStyle = tone; g.fillRect(0, y - 5, w, 3); g.fillRect(0, y + thick + 2, w, 3); }
    },
    // 쇠못 박힌 성문이 양쪽에서 닫힌다.
    dungeon(g, w, h, amount, opening, t, tone) {
      const shut = opening ? easeInOut(amount) : clamp(easeOut(amount * 1.12) + (amount > .82 ? -Math.sin((amount - .82) / .18 * Math.PI) * .012 : 0)), half = w / 2;
      for (const side of [-1, 1]) {
        g.save(); g.translate(side < 0 ? -half * (1 - shut) : half + half * (1 - shut), 0); g.beginPath(); g.rect(0, 0, half + 1, h); g.clip();
        const boards = 6, wide = half / boards; for (let k = 0; k < boards; k += 1) { g.fillStyle = ["#3b2a1a", "#352516", "#402e1d"][k % 3]; g.fillRect(k * wide, 0, wide + 1, h); g.fillStyle = "#160e07"; g.fillRect(k * wide, 0, 3, h); g.strokeStyle = "rgba(20, 12, 6, .55)"; g.lineWidth = 1.5; g.beginPath(); for (let q = 0; q < 3; q += 1) { const x = k * wide + wide * (.25 + q * .25); g.moveTo(x, 0); g.quadraticCurveTo(x + 7, h / 2, x - 3, h); } g.stroke(); }
        for (const y of [.14, .5, .86]) { const thick = h * .075, iron = g.createLinearGradient(0, h * y - thick / 2, 0, h * y + thick / 2); iron.addColorStop(0, "#77716a"); iron.addColorStop(.5, "#45413c"); iron.addColorStop(1, "#1f1c19"); g.fillStyle = iron; g.fillRect(0, h * y - thick / 2, half, thick); for (let k = 0; k < 7; k += 1) { const x = half * (k + .5) / 7; g.fillStyle = "#191613"; g.beginPath(); g.arc(x, h * y + 2, thick * .2, 0, TAU); g.fill(); g.fillStyle = "#a59d93"; g.beginPath(); g.arc(x - 1, h * y - 1, thick * .15, 0, TAU); g.fill(); } }
        g.fillStyle = "#0b0704"; g.fillRect(side < 0 ? half - 5 : 0, 0, 5, h); g.restore();
      }
      if (amount < 1) return;
      spot(g, w / 2, h / 2, h * .62, tone, .16);
      for (const x of [w * .1, w * .9]) { const beat = 1 + Math.sin(t * 5 + x) * .05 + Math.sin(t * 8.3 + x) * .03, s = Math.min(w, h) * .05; spot(g, x, h * .4, s * 6.4 * beat, "#ff9a32", .62); g.fillStyle = "#5a3a1d"; g.fillRect(x - s * .22, h * .42, s * .44, s * 3); g.fillStyle = "#8a7046"; g.fillRect(x - s * .5, h * .46, s, s * .26); for (const [size, color] of [[1, "#ff7a1c"], [.66, "#ffb43c"], [.36, "#fff3c4"]]) { g.fillStyle = color; g.beginPath(); g.moveTo(x, h * .42 - s * 2.3 * size * beat); g.quadraticCurveTo(x + s * .95 * size, h * .42 - s * .5 * size, x, h * .43); g.quadraticCurveTo(x - s * .95 * size, h * .42 - s * .5 * size, x, h * .42 - s * 2.3 * size * beat); g.fill(); } }
    },
    // 파도가 차올라 화면을 덮고, 끝나면 썰물처럼 빠진다.
    pirate(g, w, h, amount) {
      const at = easeInOut(clamp(amount)), low = at * (h + 40), beam = Math.max(34, h * .055);
      if (at <= 0) return;
      const wood = pirateWood("board"), edge = pirateWood("btn"), rope = pirateWood("rope");
      // 밧줄은 문보다 먼저 보인다.
      if (rope) for (const x of [w * .16, w * .84]) for (let y = low - h - 400; y < low; y += 210) g.drawImage(rope, x - 9, y, 18, 211);
      g.save(); g.beginPath(); g.rect(0, 0, w, low); g.clip();
      g.fillStyle = "#1c130d"; g.fillRect(0, 0, w, low);
      if (wood) for (let y = low - 512; y > -512; y -= 512) for (let x = 0; x < w; x += 512) g.drawImage(wood, x, y, 512, 512);
      const shade = g.createLinearGradient(0, 0, 0, low); shade.addColorStop(0, "rgba(10, 6, 3, .55)"); shade.addColorStop(1, "rgba(10, 6, 3, .12)"); g.fillStyle = shade; g.fillRect(0, 0, w, low);
      g.restore();
      if (edge) { const wide = beam * 5; for (let x = 0; x < w; x += wide) g.drawImage(edge, x - 4, low - beam, wide + 8, beam * 1.05); }
      const under = g.createLinearGradient(0, low, 0, low + 44); under.addColorStop(0, "rgba(8, 4, 2, .5)"); under.addColorStop(1, "rgba(8, 4, 2, 0)"); g.fillStyle = under; g.fillRect(0, low, w, 44);
    },
    // 에어록 문이 위아래에서 맞물려 닫힌다.
    space(g, w, h, amount, opening, t, tone) {
      const shut = easeInOut(amount), tooth = h * .05, a = w * .3, b = w * .36, c = w * .64, d = w * .7;
      for (const side of [-1, 1]) {
        g.save(); g.translate(0, side * (1 - shut) * (h / 2 + tooth + 6));
        const seam = [[0, h / 2 - tooth], [a, h / 2 - tooth], [b, h / 2 + tooth], [c, h / 2 + tooth], [d, h / 2 - tooth], [w, h / 2 - tooth]], out = side < 0 ? -h : h * 2;
        g.beginPath(); g.moveTo(0, out); seam.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(w, out); g.closePath(); g.save(); g.clip();
        fillAll(g, w, h, side < 0 ? [[0, "#22303e"], [.5, "#42566a"], [.56, "#5d7488"], [1, "#22303e"]] : [[0, "#22303e"], [.44, "#4e6478"], [.5, "#33475a"], [1, "#16202b"]]);
        g.strokeStyle = "rgba(8, 14, 22, .75)"; g.lineWidth = 3; g.beginPath(); for (let k = 1; k < 8; k += 1) { g.moveTo(w * k / 8, 0); g.lineTo(w * k / 8, h); } for (const y of [.16, .32, .68, .84]) { g.moveTo(0, h * y); g.lineTo(w, h * y); } g.stroke();
        g.fillStyle = "#9fb4c6"; for (let k = 0; k <= 8; k += 1) for (const y of [.16, .32, .68, .84]) { g.beginPath(); g.arc(w * k / 8, h * y, 3.4, 0, TAU); g.fill(); }
        g.restore(); g.beginPath(); seam.forEach(([x, y]) => g.lineTo(x, y)); g.lineWidth = 10; g.strokeStyle = "#0a121c"; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = "#7fe0ff"; g.stroke(); g.restore();
      }
      if (amount < 1) return;
      // 문이 닫히면 가운데 계기 고리가 천천히 돈다.
      const r = Math.min(w, h) * .42, x = w / 2, y = h / 2; g.fillStyle = "#06101d"; g.globalAlpha = .82; g.beginPath(); g.arc(x, y, r * 1.12, 0, TAU); g.fill(); g.globalAlpha = 1; spot(g, x, y, r * 1.5, tone, .22);
      g.strokeStyle = "#67d3ff"; for (const [far, wide, dash, speed] of [[1.1, 4, [], 0], [1, 9, [r * .05, r * .035], .1], [.9, 2, [r * .5, r * .12], -.16], [.8, 3, [3, 12], .22]]) { g.save(); g.translate(x, y); g.rotate(t * speed); g.globalAlpha = .75; g.lineWidth = wide; g.setLineDash(dash); g.beginPath(); g.arc(0, 0, r * far, 0, TAU); g.stroke(); g.restore(); }
    },
    // 글줄이 위에서부터 한 줄씩 찍힌다.
    dev(g, w, h, amount, opening, t, tone) {
      const size = Math.max(13, Math.min(18, h / 42)), tall = size * 1.5, rows = Math.ceil(h / tall), shown = Math.floor(rows * amount), first = opening ? rows - shown : 0, last = opening ? rows : shown, random = seeded(9);
      if (last <= first) return;
      g.fillStyle = "#04110a"; g.fillRect(0, first * tall, w, (last - first) * tall); if (amount >= 1) spot(g, w / 2, h / 2, h * .8, "#14522a", .75);
      g.font = `${size}px ${FONT}`; g.textBaseline = "top"; g.textAlign = "left";
      const words = ["import", "map", "from", "gangnam", "player", "=", "await", "join()", "if", "alive", "return", "trace(x, y)", "const", "vote", "{ }", "=>", "[OK]", "ping 12ms", "load", "roach.svg", "0x7F", "for", "of", "team", "//", "record"];
      for (let row = 0; row < rows; row += 1) {
        let text = "  ".repeat(Math.floor(random() * 4)); for (let k = 2 + Math.floor(random() * 6); k > 0; k -= 1) text += `${words[Math.floor(random() * words.length)]} `;
        const color = random(); if (row < first || row >= last) continue;
        g.globalAlpha = .34; g.fillStyle = "#2b7a45"; g.fillText(String(row + 1).padStart(3, "0"), 12, row * tall); g.globalAlpha = .5; g.fillStyle = color < .14 ? "#ffd479" : color < .24 ? "#6cc7e0" : "#46c874"; g.fillText(text, 62, row * tall); if (w > 900) g.fillText(text.split(" ").reverse().join(" "), w * .6, row * tall);
      }
      g.globalAlpha = 1; const edge = opening ? first : last; if (amount < 1) { g.fillStyle = "#6cf298"; g.fillRect(0, edge * tall - 2, w, 2); g.fillRect(62, (edge - (opening ? 0 : 1)) * tall, size * .7, tall - 3); }
      else { g.fillStyle = tone; g.fillRect(0, 0, w, 4); g.fillStyle = "rgba(0, 0, 0, .2)"; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1); }
    },
  };
  function drips(g, w, h, share, color) {
    const random = seeded(31), step = Math.max(24, w / 44); g.fillStyle = color; g.beginPath(); g.moveTo(0, 0);
    for (let x = 0; x < w + step; x += step) { const long = h * (.015 + random() ** 3 * share), wide = step * .5; g.lineTo(x, 8); g.lineTo(x, long); g.arc(x + wide / 2, long, wide / 2, Math.PI, 0, true); g.lineTo(x + wide, 10); }
    g.lineTo(w + step, 0); g.closePath(); g.fill();
  }

  // 컷인 한 번에 쓸 붓. 원래 화면이면 null 이라 game.js 의 픽셀 커튼이 쓰인다.
  function curtain(canvas, look, skin = "") {
    const style = current(skin); if (!style) return null;
    const scale = Math.min(window.devicePixelRatio || 1, innerWidth < 760 ? 1.25 : 1.5), w = innerWidth, h = innerHeight, g = canvas.getContext("2d");
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    let frame = 0;
    const paint = (amount, opening = false, t = 0) => { g.setTransform(scale, 0, 0, scale, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, w, h); if (amount > 0) CURTAINS[style](g, w, h, amount, opening, t, TONES[look] || TONES.start); };
    return {
      paint, time: 720,
      // 덮인 동안 배경이 천천히 움직인다. 1초에 30장만 그린다.
      idle() { const from = performance.now(); let drawn = 0; const step = (now) => { frame = requestAnimationFrame(step); if (now - drawn < 32) return; drawn = now; paint(1, false, Math.max(0, now - from) / 1000); }; frame = requestAnimationFrame(step); },
      stop() { cancelAnimationFrame(frame); },
    };
  }
  return Object.freeze({ current, wear, effects: Object.freeze(effects), curtain, styles: Object.freeze(Object.keys(LOOKS)) });
})();
