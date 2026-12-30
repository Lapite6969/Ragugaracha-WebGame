"use strict";

// 스토리 무비: 인물이 직접 뛰고, 막고, 맞붙는 2D 연출. 영상 파일 없이 캐릭터 그림과 화면에 그리는 소품만으로 그때그때 그린다.
// 대사는 movie-words.js 에 있고, 여기서는 대사 한 줄마다 화면 하나(shot)를 짠다.
// 자리: 화면 가운데가 (0,0), 위아래는 -450~450. 옆은 sx(-1~1) 로 적어 휴대폰의 좁은 화면에서도 인물이 잘리지 않게 한다.
// 부딪히는 순간의 두 색 화면은 한 장면에 한 번, 0.1초만 나온다. 화면 효과를 끈 사람에게는 멈춘 그림으로 보여 준다.
(function attach(root) {
  const TAU = Math.PI * 2;
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value)), k = (time, from, to) => clamp((time - from) / (to - from));
  const out = (v) => 1 - (1 - v) ** 3, soft = (v) => v * v * (3 - 2 * v), back = (v) => 1 + 2.7 * (v - 1) ** 3 + 1.7 * (v - 1) ** 2, mix = (a, b, v) => a + (b - a) * v;
  const rnd = (n) => Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1;

  /* ---------- 색 ---------- */
  // ink 는 먹선, paper 는 가장 밝은 색, main·hot·cool·soft 는 그 세계의 네 가지 색이다.
  const INK = {
    classic: { ink: "#0a1024", paper: "#f6f1e6", main: "#2b59f0", hot: "#e8304a", cool: "#8fd0ff", soft: "#ffc07a", evil: "#a8142e" },
    horror: { ink: "#0b0d0e", paper: "#dcd7c8", main: "#8d1418", hot: "#ff5a2a", cool: "#9fb7b4", soft: "#ffb066", evil: "#5e0f12" },
    pink: { ink: "#5a1739", paper: "#fff8fc", main: "#ff62ab", hot: "#ff2f7d", cool: "#7fd8ff", soft: "#ffe27a", evil: "#7a3aa6" },
    cyber: { ink: "#060818", paper: "#e9fbff", main: "#ff2fc0", hot: "#f4ff3c", cool: "#25e6ff", soft: "#a06bff", evil: "#7a0f5c" },
    dungeon: { ink: "#120c08", paper: "#f0e0bd", main: "#a8261a", hot: "#ff8a2a", cool: "#8fb8e8", soft: "#ffcf6b", evil: "#7a2410" },
    pirate: { ink: "#120d0a", paper: "#efdfb4", main: "#a5281a", hot: "#ff8b2e", cool: "#cfd6d8", soft: "#ffcf7a", evil: "#46303c" },
    space: { ink: "#030817", paper: "#eaf6ff", main: "#3d6bff", hot: "#ff5f3c", cool: "#7fe0ff", soft: "#c59bff", evil: "#5a1030" },
    dev: { ink: "#04100a", paper: "#d9ffe6", main: "#18a058", hot: "#ff5a4a", cool: "#5dff9b", soft: "#ffd46b", evil: "#6a1410" },
  };
  // 하늘 세 색, 먼 곳·가운데·가까운 곳의 색, 불빛. 차례로 평소, 설렘, 싸움.
  const PAINT = {
    classic: [["#0b1436", "#263a7d", "#7474bc", "#1f3068", "#121d44", "#080e24", "#ffd98a"], ["#3b2a68", "#b85f8f", "#ffc28c", "#6b3f74", "#44285a", "#1f1536", "#ffe6a8"], ["#12081c", "#551231", "#d8403a", "#33102a", "#1f0a1e", "#0c0410", "#ffb26b"]],
    horror: [["#10181a", "#3b4c4e", "#94a49e", "#2d3a3b", "#1a2324", "#090d0e", "#ffb066"], ["#2a2430", "#a05a3c", "#ffcb86", "#4f3a36", "#2f2424", "#140f10", "#ffe3a8"], ["#0c0606", "#4a0f10", "#a8321c", "#2c0e0d", "#1a0807", "#080303", "#ff7a3a"]],
    pink: [["#8fd8ff", "#ffd3ec", "#fff4fb", "#ffb3da", "#ff8cc6", "#ff62ab", "#ffffff"], ["#ff9ccf", "#ffc9a8", "#fff1c9", "#ff9fc0", "#ff79ab", "#f2508f", "#fff8d0"], ["#5a2a86", "#c0479a", "#ff8fc0", "#7a3490", "#5c2478", "#3a1456", "#ffe27a"]],
    cyber: [["#070a26", "#2a1560", "#8a2a9a", "#1c1450", "#120c38", "#060518", "#25e6ff"], ["#1a1250", "#a03a9a", "#ff9a9a", "#3c1f70", "#281450", "#0d0724", "#ffd08a"], ["#10041c", "#5a0a3c", "#ff2f6a", "#2e0830", "#1c0420", "#0a020e", "#f4ff3c"]],
    dungeon: [["#0f0b10", "#33241d", "#8a5c36", "#3a2a20", "#241910", "#0e0906", "#ffb45c"], ["#141a38", "#3a4a7a", "#c79a6a", "#2c3356", "#1c2140", "#0b0d1e", "#fff0a8"], ["#0e0403", "#4a140a", "#c8481a", "#301008", "#1c0904", "#090302", "#ff8a2a"]],
    pirate: [["#1a1c2c", "#5b4450", "#d08a5a", "#3c2f3a", "#281f28", "#100c10", "#ffcf7a"], ["#3a2a4a", "#b8605a", "#ffc07a", "#5e3a48", "#3f2836", "#1a1018", "#ffe6b0"], ["#140c10", "#5a2018", "#d8602a", "#341510", "#200d0a", "#0c0504", "#ffb26b"]],
    space: [["#02040f", "#0b1640", "#33469a", "#1a2a60", "#0e1838", "#040918", "#a8d4ff"], ["#0a0a2c", "#3a2a7a", "#c07ac0", "#2e2868", "#1a1844", "#07071c", "#ffd4ea"], ["#0a0208", "#3a0a1c", "#e0502a", "#2c0a1c", "#1a0612", "#070208", "#ff9a5a"]],
    dev: [["#040c0a", "#0e2a22", "#2f6550", "#123028", "#0a1f19", "#03100b", "#5dff9b"], ["#2a2a4a", "#9a6a6a", "#ffd09a", "#4a4052", "#2e2a3a", "#12121c", "#ffe6b0"], ["#0c0404", "#3a0e0c", "#b8382a", "#2a0d0b", "#190706", "#080202", "#ff6a5a"]],
  };
  const LOOKS = Object.fromEntries(Object.entries({
    classic: ["#9fc4ff", "#ffc48a", "#ff8c7a", "rain", "petal", "rain"], horror: ["#bfe0e6", "#ffb066", "#ff5a3c", "ash", "ember", "ember"], pink: ["#ff8cc6", "#ff8cc6", "#ffd0f4", "heart", "heart", "star"], cyber: ["#58ecff", "#ff9ad8", "#ff3a7c", "rain", "bit", "bit"],
    dungeon: ["#ffb45c", "#ffd08a", "#ff7a3a", "ember", "firefly", "ember"], pirate: ["#ffdca0", "#ffb070", "#ffcf9a", "spray", "spray", "rain"], space: ["#a8d4ff", "#ffc4ea", "#ff9a5a", "mote", "mote", "mote"], dev: ["#7dffb0", "#ffd48a", "#ff6a5a", "bit", "firefly", "bit"],
  }).map(([world, row]) => [world, { rim: row.slice(0, 3), dust: row.slice(3) }]));
  const MOODS = { calm: 0, love: 1, action: 2, dark: 0, doom: 2 };

  /* ---------- 펜 ---------- */
  // g 는 지금 그리는 화면, V 는 그 화면의 크기·시각·인물이다. 한 번에 한 장면만 그리므로 모두 함께 쓴다.
  let g = null, V = null;
  const at = (x, y, draw, { rot = 0, s = 1, sx = s, sy = s, a = 1 } = {}) => { if (a <= 0) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (sx !== 1 || sy !== 1) g.scale(sx, sy); if (a < 1) g.globalAlpha *= a; draw(); g.restore(); };
  const ink = (fill, line, wide = 6) => { if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = wide; g.lineJoin = g.lineCap = "round"; g.stroke(); } };
  const poly = (points, fill, line, wide) => { g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); ink(fill, line, wide); };
  const disc = (x, y, r, fill, line, wide) => { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); ink(fill, line, wide); };
  const oval = (x, y, rx, ry, fill, line, wide) => { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, TAU); ink(fill, line, wide); };
  const box = (x, y, w, h, fill, line, wide, r = 0) => { g.beginPath(); if (r && g.roundRect) g.roundRect(x - w / 2, y - h / 2, w, h, r); else g.rect(x - w / 2, y - h / 2, w, h); ink(fill, line, wide); };
  const strokes = (points, color, wide) => { g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); ink(null, color, wide); };
  const PATHS = new Map(), path = (d, fill, line, wide = 6) => { if (!PATHS.has(d)) PATHS.set(d, new Path2D(d)); const p = PATHS.get(d); if (fill) { g.fillStyle = fill; g.fill(p); } if (line) { g.strokeStyle = line; g.lineWidth = wide; g.lineJoin = g.lineCap = "round"; g.stroke(p); } };
  const cover = (fill, a = 1) => { if (a <= 0) return; g.save(); g.globalAlpha *= a; g.fillStyle = fill; g.fillRect(-V.X - 80, -V.Y - 80, V.X * 2 + 160, V.Y * 2 + 160); g.restore(); };
  const glow = (x, y, r, color, a = 1) => { if (a <= 0 || r <= 0) return; const light = g.createRadialGradient(x, y, 0, x, y, r); light.addColorStop(0, color); light.addColorStop(1, `${color}00`); g.save(); g.globalAlpha *= a; g.globalCompositeOperation = "lighter"; g.fillStyle = light; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); };
  const word = (text, x, y, size, { fill = V.c.paper, line = V.c.ink, rot = 0, s = 1, a = 1, face = V.face } = {}) => at(x, y, () => { g.font = `900 ${size}px ${face}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; if (line) { g.strokeStyle = line; g.lineWidth = size * .2; g.strokeText(text, 0, 0); } g.fillStyle = fill; g.fillText(text, 0, 0); }, { rot, s, a });
  const mono = (text, x, y, size, color, align = "left", a = 1) => { g.save(); g.globalAlpha *= a; g.font = `700 ${size}px ui-monospace, Consolas, monospace`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color; g.fillText(text, x, y); g.restore(); };
  // 때맞춰 한 번만 나는 소리와 흔들림
  const cue = (time, name) => { if (!V.still && V.t >= time && V.t < time + .4 && !V.heard.has(`${name}${time}`)) { V.heard.add(`${name}${time}`); V.sound?.(name); } };
  const quake = (from, long = .4, big = 16) => { const v = V.still ? 0 : (1 - k(V.t, from, from + long)) * (V.t >= from ? 1 : 0); if (v) g.translate(Math.sin(V.t * 91) * big * v, Math.cos(V.t * 77) * big * v); };
  const zoom = (from, to, x = 0, y = 0) => { const s = mix(from, to, V.still ? .5 : V.p); g.translate(x, y); g.scale(s, s); g.translate(-x, -y); };

  /* ---------- 만화의 선과 폭발 ---------- */
  // 한곳으로 모이는 선. 초당 열 번만 바뀌어 손으로 그린 만화처럼 보인다.
  function rays(color, { n = 64, inner = 420, x = 0, y = 0, a = 1, wide = 1 } = {}) {
    const f = V.still ? 0 : Math.floor(V.t * 10);
    g.save(); g.globalAlpha *= a; g.fillStyle = color; g.beginPath();
    for (let i = 0; i < n; i += 1) { const turn = (i + rnd(i + f * 31) * .9) / n * TAU, r = inner * (.78 + rnd(i * 7 + f) * .8), w = (.004 + rnd(i * 3 + f) * .016) * wide, far = 2_000; g.moveTo(x + Math.cos(turn) * r * 1.25, y + Math.sin(turn) * r); g.lineTo(x + Math.cos(turn - w) * far, y + Math.sin(turn - w) * far); g.lineTo(x + Math.cos(turn + w) * far, y + Math.sin(turn + w) * far); g.closePath(); }
    g.fill(); g.restore();
  }
  function streaks(color, way = 1, { n = 30, a = .7, thick = 1, rot = 0 } = {}) {
    g.save(); g.rotate(rot); g.fillStyle = color;
    for (let i = 0; i < n; i += 1) { const long = 300 + rnd(i) * 900, y = (i + rnd(i * 5)) / n * 1_500 - 750, span = V.X * 2 + long * 2 + 400, x = ((rnd(i * 9) * span + V.t * way * (2_200 + rnd(i * 4) * 2_600)) % span + span) % span - span / 2, h = (2 + rnd(i * 13) * 9) * thick; g.globalAlpha = a * (.35 + rnd(i * 17) * .65); g.beginPath(); g.moveTo(x - long / 2, y); g.lineTo(x, y - h); g.lineTo(x + long / 2, y); g.lineTo(x, y + h); g.fill(); }
    g.restore();
  }
  // 색 판 위에 집중선과 점무늬를 얹은 바탕
  function field(one, two, { x = 0, y = 0, line = null, dots = null, inner = 430 } = {}) {
    const paint = g.createRadialGradient(x, y, 40, x, y, 1_300); paint.addColorStop(0, one); paint.addColorStop(1, two); cover(paint);
    if (dots) halftone(dots);
    if (line) rays(line, { x, y, inner });
  }
  const tones = new Map();
  function halftone(color, a = .28) {
    if (!tones.has(color)) { const tile = document.createElement("canvas"), pen = tile.getContext("2d"); tile.width = tile.height = 28; pen.fillStyle = color; for (const [x, y] of [[7, 7], [21, 21]]) { pen.beginPath(); pen.arc(x, y, 5, 0, TAU); pen.fill(); } tones.set(color, tile); }
    g.save(); g.globalAlpha *= a; g.fillStyle = g.createPattern(tones.get(color), "repeat"); g.fillRect(-V.X - 80, -V.Y - 80, V.X * 2 + 160, V.Y * 2 + 160); g.restore();
  }
  const spike = (x, y, r, n, seed, depth, fill, line, wide) => { const points = []; for (let i = 0; i < n * 2; i += 1) { const turn = i / n * Math.PI + seed, long = r * (i % 2 ? depth : .8 + rnd(i + seed * 9) * .45); points.push([x + Math.cos(turn) * long, y + Math.sin(turn) * long]); } poly(points, fill, line, wide); };
  // 터지는 순간. t 는 터진 뒤의 시간이다.
  function boom(x, y, r, t, { n = 13, color = V.c.hot } = {}) {
    if (t < 0 || t > 1.5) return;
    const grow = back(k(t, 0, .22)), gone = k(t, .35, 1), c = V.c;
    if (gone < 1) at(x, y, () => { spike(0, 0, r * 1.18, n, 1, .62, c.ink); spike(0, 0, r, n, 1, .62, color); spike(0, 0, r * .74, n, 1.6, .6, c.soft); spike(0, 0, r * .46, n, 2.1, .6, c.paper); }, { s: grow * (1 + gone * .35), a: 1 - gone });
    // 뭉게뭉게 번지는 연기. 먹선을 먼저 다 그리고 속을 칠해야 한 덩어리로 보인다.
    const puffs = Array.from({ length: 15 }, (_, i) => { const turn = i * 2.4 + rnd(i) * .8, far = r * (.2 + rnd(i * 3) * .62) * (.8 + out(k(t, .1, 1.3)) * .55); return [x + Math.cos(turn) * far * 1.25, y + Math.sin(turn) * far * .62 - t * 60, r * (.2 + rnd(i * 5) * .3) * back(k(t, .06, .3)) * (1 - k(t, .7, 1.45))]; });
    if (t > .12) { for (const [a, b, q] of puffs) disc(a, b, q + 7, c.ink); for (const [a, b, q] of puffs) disc(a, b, q, c.soft); for (const [a, b, q] of puffs) disc(a - q * .14, b - q * .2, q * .74, c.paper); }
    ring(x, y, r * 2.6, t, .7, c.paper, 26); bits(x, y, t, 30, r * 2.4);
  }
  const ring = (x, y, r, t, long = .6, color = V.c.paper, wide = 18) => { const v = k(t, 0, long); if (v > 0 && v < 1) { g.save(); g.globalAlpha *= 1 - v; g.beginPath(); g.ellipse(x, y, r * out(v), r * out(v) * .82, 0, 0, TAU); g.strokeStyle = color; g.lineWidth = wide * (1 - v) + 1; g.stroke(); g.restore(); } };
  // 휘두른 자리. v 는 0에서 1까지 그려지는 만큼이다.
  function crescent(x0, y0, x1, y1, time, { long = .5, wide = 60, color = V.c.cool } = {}) {
    const v = k(time, 0, long); if (v <= 0 || v >= 1) return;
    const grow = out(k(v, 0, .35)), thin = 1 - k(v, .3, 1), dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, ex = x0 + dx * grow, ey = y0 + dy * grow, mx = (x0 + ex) / 2, my = (y0 + ey) / 2;
    const cut = (w, bend, fill) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + nx * (bend + w), my + ny * (bend + w), ex, ey); g.quadraticCurveTo(mx + nx * (bend - w), my + ny * (bend - w), x0, y0); g.fillStyle = fill; g.fill(); };
    cut(wide * 1.5 * thin, l * .14, V.c.ink); cut(wide * thin, l * .14, color); cut(wide * .45 * thin, l * .14, V.c.paper);
  }
  // 사방으로 튀는 조각. 세계마다 다르다.
  const BIT = { classic: "drop", horror: "ember", pink: "heart", cyber: "chip", dungeon: "ember", pirate: "drop", space: "star", dev: "chip" };
  const heart = (r, fill, line, wide) => { g.beginPath(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.7, -r * .2, -r * .8, -r * 1.35, 0, -r * .45); g.bezierCurveTo(r * .8, -r * 1.35, r * 1.7, -r * .2, 0, r); ink(fill, line, wide); };
  const star = (r, fill, line, wide, n = 5) => { g.beginPath(); for (let i = 0; i < n * 2; i += 1) { const far = i % 2 ? r * .45 : r, turn = i * Math.PI / n - Math.PI / 2; g.lineTo(Math.cos(turn) * far, Math.sin(turn) * far); } g.closePath(); ink(fill, line, wide); };
  function bit(kind, r, fill) {
    if (kind === "heart") heart(r, fill, V.c.ink, r * .22); else if (kind === "star") star(r, fill); else if (kind === "chip") box(0, 0, r * 1.5, r * .9, fill);
    else if (kind === "drop") { g.beginPath(); g.ellipse(0, 0, r * .4, r * 1.3, 0, 0, TAU); ink(fill); } else { g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r * .9, 0, 0, r); g.quadraticCurveTo(-r * .9, 0, 0, -r); ink(fill); }
  }
  function bits(x, y, t, n = 24, far = 600, kind = BIT[V.world], colors = [V.c.paper, V.c.soft, V.c.hot, V.c.cool]) {
    if (t < 0 || t > 1.6) return;
    for (let i = 0; i < n; i += 1) { const turn = rnd(i * 3.1) * TAU, go = far * (.35 + rnd(i * 7.7) * .8) * out(k(t, 0, 1)), px = x + Math.cos(turn) * go, py = y + Math.sin(turn) * go * .85 + t * t * 160; at(px, py, () => bit(kind, 9 + rnd(i) * 17, colors[i % colors.length]), { rot: turn + 1.57 + t * (kind === "drop" ? 0 : 4), a: 1 - k(t, .8, 1.6) }); }
  }
  // 깨지는 유리·쇠·나무 조각
  function shards(x, y, t, { n = 22, far = 900, size = 90, fill = V.c.cool, line = V.c.ink } = {}) {
    if (t < 0 || t > 1.4) return;
    for (let i = 0; i < n; i += 1) { const turn = i / n * TAU + rnd(i) * .5, go = far * (.3 + rnd(i * 5) * .9) * out(k(t, 0, 1.2)), s = size * (.35 + rnd(i * 11) * .8); at(x + Math.cos(turn) * go, y + Math.sin(turn) * go * .8 + t * t * 260, () => poly([[-s * .5, -s * .3], [s * .55, -s * .1], [s * .05, s * .6]], fill, line, 5), { rot: turn + t * (3 + rnd(i) * 7), a: 1 - k(t, .8, 1.4) }); }
  }

  /* ---------- 떠다니는 것 ---------- */
  const DUST = { // 색, 떨어지는 빠르기, 옆으로 가는 빠르기, 크기, 흔들림
    rain: ["#cfe2f4", 1.5, -.16, 1, 0], petal: ["#ffd3cf", .10, .06, 1.6, 1], ash: ["#c9cfce", .05, .03, .7, 1], ember: ["#ff9a4a", -.10, .02, .8, 1], heart: ["#ff7fae", -.07, .01, 1.9, 1], star: ["#ffe27a", -.05, .02, 1.7, 1],
    bit: ["#7dffd0", -.12, 0, .8, 0], firefly: ["#ffe59a", -.02, .02, 1.1, 2], spray: ["#eef8f8", .08, .30, .8, 1], mote: ["#dbe8ff", .01, .03, .6, 1],
  };
  function dust(kind, amount = 1) {
    const [color, fall, drift, size, sway] = DUST[kind], w = V.X * 2.2, h = V.Y * 2.2;
    g.save(); g.fillStyle = g.strokeStyle = color;
    for (let i = 0; i < 46 * amount; i += 1) {
      const a = rnd(i), b = rnd(i * 6.1), near = .5 + b * 1.1, wrap = (v) => (v % 1 + 1) % 1, x = (wrap(a + V.t * drift * near + Math.sin(V.t * .8 + i) * .012 * sway) - .5) * w, y = (wrap(b * 7.3 + V.t * fall * near) - .5) * h, r = size * near * 9;
      g.globalAlpha = (kind === "rain" ? .42 : .3 + .5 * Math.abs(Math.sin(V.t * (kind === "firefly" ? 1.6 : .7) + i * 2.1))) * Math.min(1, near);
      if (kind === "rain") { g.lineWidth = near * 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 9 * near, y + 70 * near); g.stroke(); continue; }
      g.save(); g.translate(x, y); g.rotate(Math.sin(V.t + i)); if (kind === "heart") heart(r, color); else if (kind === "star") star(r, color); else if (kind === "bit") g.fillRect(0, 0, r * .8, r * .8); else { g.beginPath(); g.ellipse(0, 0, r * (kind === "petal" ? 1 : .5), r * .5, 0, 0, TAU); g.fill(); } g.restore();
    }
    g.restore();
  }

  /* ---------- 배경 ---------- */
  // 하늘과 겹겹의 실루엣. 겹마다 한 번만 그려 두고 다른 빠르기로 민다.
  const W = 1_400, H = 620;
  const blocks = (p, seed, base, low, high, wide, color, light, chance) => { for (let x = -20, i = 0; x < W + 20; i += 1) { const w = wide * (.6 + rnd(seed + i) * .9), h = mix(low, high, rnd(seed * 3 + i * 7)); p.fillStyle = color; p.fillRect(x, base - h, w + 1, h + 400); if (light) { p.fillStyle = light; for (let a = x + 6; a < x + w - 8; a += 12) for (let b = base - h + 10; b < base - 6; b += 16) if (rnd(a * 1.7 + b * 3.1 + seed) < chance) { p.globalAlpha = .35 + rnd(a + b) * .6; p.fillRect(a, b, 6, 8); } p.globalAlpha = 1; } x += w; } };
  const hills = (p, seed, base, tall, color, step = 3) => { p.fillStyle = color; p.beginPath(); p.moveTo(0, H); for (let x = 0; x <= W; x += 10) p.lineTo(x, base - (Math.sin(x / W * step * TAU + seed) * .5 + Math.sin(x / W * step * 2.3 * TAU + seed * 3) * .3 + .8) * tall); p.lineTo(W, H); p.fill(); };
  const LAND = {
    classic: [(p, c) => { p.fillStyle = "#fff4d8"; p.globalAlpha = .9; p.beginPath(); p.arc(1_050, 120, 46, 0, TAU); p.fill(); p.globalAlpha = 1; blocks(p, 3, 470, 120, 330, 62, c[3], c[6], .22); }, (p, c) => blocks(p, 11, 500, 90, 270, 96, c[4], c[6], .30),
      (p, c) => { p.fillStyle = c[5]; p.fillRect(0, 500, W, 120); for (let x = 90; x < W; x += 230) { p.fillRect(x, 270, 7, 240); p.fillRect(x, 270, 46, 6); p.fillStyle = c[6]; p.fillRect(x + 28, 276, 22, 8); const l = p.createRadialGradient(x + 39, 286, 0, x + 39, 286, 150); l.addColorStop(0, `${c[6]}88`); l.addColorStop(1, `${c[6]}00`); p.fillStyle = l; p.fillRect(x - 110, 136, 300, 300); p.globalAlpha = .28; p.fillStyle = c[6]; p.fillRect(x + 26, 520, 24, 100); p.globalAlpha = 1; p.fillStyle = c[5]; } }],
    horror: [(p, c) => { p.fillStyle = "#efe9d2"; p.globalAlpha = .75; p.beginPath(); p.arc(980, 130, 62, 0, TAU); p.fill(); p.globalAlpha = 1; hills(p, 2, 480, 90, c[3]); p.fillStyle = c[4]; p.fill(new Path2D("M560 470V330l60-56 60 56v-90l34-40 34 40v230z")); p.fillStyle = c[6]; for (const [x, y] of [[596, 360], [640, 360], [706, 270], [596, 410]]) p.fillRect(x, y, 13, 22); }, (p, c) => trees(p, 5, c[4], 22, 26), (p, c) => { trees(p, 21, c[5], 9, 62); p.fillStyle = c[5]; p.fillRect(0, 540, W, 80); }],
    pink: [(p, c) => { p.fillStyle = "#fff"; for (let i = 0; i < 9; i += 1) for (let j = 0; j < 4; j += 1) { p.globalAlpha = .75; p.beginPath(); p.arc(i * 170 + j * 32 + 20, 110 + rnd(i) * 130 - (j % 2) * 16, 32, 0, TAU); p.fill(); } p.globalAlpha = 1; hills(p, 1, 480, 120, c[3], 2); p.fillStyle = c[4]; p.fill(new Path2D("M600 450V300h40v-50l30-60 30 60v50h50v-90l36-74 36 74v90h40v150z")); p.fillStyle = c[6]; for (const x of [660, 776]) { p.beginPath(); p.arc(x + 10, 330, 12, 0, TAU); p.fill(); } }, (p, c) => { hills(p, 4, 520, 90, c[4], 3); for (let x = 70; x < W; x += 190) lolly(p, x, 470 - rnd(x) * 40, 34 + rnd(x) * 14, c[5], "#fff"); }, (p, c) => { hills(p, 7, 570, 50, c[5], 5); for (let x = 20; x < W; x += 330) lolly(p, x, 470, 52, "#fff", c[4]); }],
    cyber: [(p, c) => blocks(p, 5, 520, 200, 460, 70, c[3], c[6], .34), (p, c) => { blocks(p, 13, 540, 140, 380, 112, c[4], "#ff4fd2", .16); for (let i = 0; i < 13; i += 1) { const x = 40 + i * 110, y = 210 + rnd(i) * 170; p.fillStyle = ["#ff2fc0", "#25e6ff", "#f4ff3c"][i % 3]; p.globalAlpha = .85; p.fillRect(x, y, 26, 110); p.fillStyle = c[5]; for (let j = 0; j < 4; j += 1) p.fillRect(x + 6, y + 10 + j * 25, 14, 14 - (j % 2) * 8); p.globalAlpha = 1; } }, (p, c) => { p.fillStyle = c[5]; p.fillRect(0, 500, W, 120); p.strokeStyle = c[6]; p.globalAlpha = .6; p.lineWidth = 2; for (let x = -W; x < W * 2; x += 90) { p.beginPath(); p.moveTo(W / 2 + (x - W / 2) * .3, 500); p.lineTo(x, H); p.stroke(); } for (const y of [500, 512, 532, 562, 602]) { p.beginPath(); p.moveTo(0, y); p.lineTo(W, y); p.stroke(); } p.globalAlpha = 1; }],
    dungeon: [(p, c) => arches(p, c[3], 7, 380, c[2]), (p, c) => { arches(p, c[4], 4, 470, null); for (let i = 0; i < 5; i += 1) torch(p, i * 350 + 2, 270, c[6]); }, (p, c) => { p.fillStyle = c[5]; p.fillRect(0, 530, W, 90); for (let i = 0; i < 4; i += 1) p.fillRect(i * 460 - 30, 0, 74, H); }],
    pirate: [(p, c) => { p.fillStyle = "#ffe9b8"; p.beginPath(); p.arc(700, 330, 74, 0, TAU); p.fill(); p.fillStyle = c[3]; p.fill(new Path2D("M0 420L90 260l80 60 60-110 120 170 70 40zM1400 420l-70-190-90 90-60-40-130 140z")); p.fillRect(0, 410, W, 210); p.fillStyle = "#ffe9b8"; p.globalAlpha = .4; for (let i = 0; i < 9; i += 1) p.fillRect(700 - 80 + i * 7 + rnd(i) * 20, 418 + i * 13, 160 - i * 14, 4); p.globalAlpha = 1; }, (p, c) => { p.fillStyle = c[4]; for (const [x, s] of [[200, 1], [1_080, .8]]) { p.save(); p.translate(x, 440); p.scale(s, s); p.fill(new Path2D(SHIP)); p.restore(); } hills(p, 3, 500, 22, c[4], 9); }, (p, c) => hills(p, 8, 580, 34, c[5], 6)],
    space: [(p, c) => { p.fillStyle = "#fff"; for (let i = 0; i < 260; i += 1) { p.globalAlpha = .25 + rnd(i * 3) * .75; p.fillRect(rnd(i) * W, rnd(i * 5) * H, 1 + rnd(i * 9) * 2.6, 1 + rnd(i * 9) * 2.6); } p.globalAlpha = 1; }, (p, c) => { p.save(); p.translate(980, 210); p.rotate(-.35); const l = p.createLinearGradient(-130, -130, 130, 130); l.addColorStop(0, c[6]); l.addColorStop(1, c[3]); p.fillStyle = l; p.beginPath(); p.arc(0, 0, 130, 0, TAU); p.fill(); p.strokeStyle = c[6]; p.globalAlpha = .7; p.lineWidth = 11; p.beginPath(); p.ellipse(0, 0, 230, 46, 0, -.35, Math.PI + .35); p.stroke(); p.restore(); p.fillStyle = c[3]; p.beginPath(); p.arc(260, 380, 44, 0, TAU); p.fill(); }, (p, c) => { p.fillStyle = c[5]; p.fill(new Path2D("M0 620V470l190-40h1020l190 40v150zM0 0h1400v26L1210 60H190L0 26z")); p.strokeStyle = c[6]; p.globalAlpha = .5; p.lineWidth = 3; p.stroke(new Path2D("M0 470l190-40h1020l190 40M190 430V60M1210 430V60")); p.globalAlpha = 1; }],
    dev: [(p, c) => { blocks(p, 9, 470, 80, 260, 70, c[3], c[6], .16); p.strokeStyle = c[5]; p.lineWidth = 16; for (let x = 0; x <= W; x += 280) { p.beginPath(); p.moveTo(x, 0); p.lineTo(x, 480); p.stroke(); } }, (p, c) => { p.fillStyle = c[4]; p.fillRect(0, 440, W, 200); for (let i = 0; i < 6; i += 1) { const x = 60 + i * 230; p.fillStyle = c[5]; p.fillRect(x, 300, 170, 108); p.fillRect(x + 74, 408, 22, 36); p.fillStyle = c[6]; for (let j = 0; j < 7; j += 1) { p.globalAlpha = .8; p.fillRect(x + 14 + (j % 3) * 12, 316 + j * 12, 30 + rnd(i * 9 + j) * 86, 5); } p.globalAlpha = 1; } }, (p, c) => { p.fillStyle = c[5]; p.fillRect(0, 540, W, 80); }],
  };
  const SHIP = "M-130-8Q-108 40-62 48H72Q116 34 146-34L74-10H-70zM-68-10V-150h7V-10zM-3-10V-196h8V-10zM62-10V-150h7V-10zM-104-28Q-60-56-62-140-22-86-24-28zM-44-28Q6-70 4-186 58-104 54-28zM30-28Q66-60 66-140 112-88 112-28zM78-16L190-70 72-120z";
  const trees = (p, seed, color, n, wide) => { p.fillStyle = color; for (let i = 0; i < n; i += 1) { const x = (i + rnd(seed + i) * .8) / n * W, w = wide * (.6 + rnd(seed * 2 + i) * .8); p.beginPath(); p.moveTo(x - w * .8, H); p.quadraticCurveTo(x - w * .3, 420, x - w * .28, 0); p.lineTo(x + w * .28, 0); p.quadraticCurveTo(x + w * .3, 420, x + w * .8, H); p.fill(); for (let j = 0; j < 4; j += 1) { const y = 60 + j * 90 + rnd(i * 5 + j) * 40, way = (i + j) % 2 ? 1 : -1, l = w * (2 + rnd(i + j) * 2.6); p.beginPath(); p.moveTo(x, y + w * .2); p.quadraticCurveTo(x + way * l * .5, y - 6, x + way * l, y - l * .45); p.quadraticCurveTo(x + way * l * .5, y + w * .22, x, y + w * .5); p.fill(); } } };
  const lolly = (p, x, y, r, one, two) => { p.fillStyle = "#fff"; p.fillRect(x - 4, y, 8, 220); p.fillStyle = one; p.beginPath(); p.arc(x, y, r, 0, TAU); p.fill(); p.strokeStyle = two; p.lineWidth = r * .16; p.beginPath(); for (let a = 0; a < 15; a += .3) p.lineTo(x + Math.cos(a) * a / 15 * r * .8, y + Math.sin(a) * a / 15 * r * .8); p.stroke(); };
  const arches = (p, color, n, tall, light) => { const w = W / n; p.fillStyle = color; p.beginPath(); p.rect(0, 0, W, H); for (let i = 0; i < n; i += 1) { const x = i * w + w * .16, r = w * .34; p.moveTo(x, H); p.lineTo(x, H - tall + r * 1.4); p.quadraticCurveTo(x, H - tall, x + r, H - tall - r * .5); p.quadraticCurveTo(x + r * 2, H - tall, x + r * 2, H - tall + r * 1.4); p.lineTo(x + r * 2, H); } p.fill("evenodd"); if (light) { p.globalAlpha = .22; p.fillStyle = light; for (let i = 0; i < n; i += 1) p.fillRect(i * w + w * .1, H - tall - 20, w * .06, tall); p.globalAlpha = 1; } };
  const torch = (p, x, y, color) => { const l = p.createRadialGradient(x, y, 0, x, y, 190); l.addColorStop(0, `${color}cc`); l.addColorStop(1, `${color}00`); p.fillStyle = l; p.fillRect(x - 190, y - 190, 380, 380); p.fillStyle = "#fff3c4"; p.fill(new Path2D(`M${x - 13} ${y + 14}q-8-34 13-60 21 26 13 60z`)); p.fillStyle = "#2a1a10"; p.fillRect(x - 6, y + 14, 12, 64); };
  const lands = new Map();
  function land(tone = MOODS[V.mood], { x = 0, dim = 0, near = true } = {}) {
    const paint = PAINT[V.world][tone], key = `${V.world}${tone}`;
    if (!lands.has(key)) lands.set(key, LAND[V.world].map((draw) => { const board = document.createElement("canvas"); board.width = W; board.height = H; draw(board.getContext("2d"), paint); return board; }));
    const sky = g.createLinearGradient(0, -V.Y, 0, V.Y * .6); [0, .55, 1].forEach((stop, i) => sky.addColorStop(stop, paint[i])); cover(sky);
    const size = Math.max(2 * V.Y / H, (V.X * 2 + 260) / W) * 1.04;
    lands.get(key).forEach((board, i) => { if (i === 2 && !near) return; g.drawImage(board, -W * size / 2 + x * [26, 62, 120][i], V.Y + 6 - H * size, W * size, H * size); });
    cover("#000", dim);
  }

  /* ---------- 인물 ---------- */
  // 그림 한 장에서 먹 실루엣, 색 실루엣, 흰 테두리를 만들어 두고 쓴다. 잘린 아랫단은 흐리게 지운다.
  function sprite(image, ratio, face, plain) {
    const tall = 1_000, wide = Math.round(tall * ratio), body = document.createElement("canvas"), pen = body.getContext("2d"), made = new Map(), pad = 14;
    body.width = wide; body.height = tall; pen.drawImage(image, 0, 0, wide, tall); pen.globalCompositeOperation = "destination-out"; const fade = pen.createLinearGradient(0, tall * .88, 0, tall); fade.addColorStop(0, "#0000"); fade.addColorStop(1, "#000"); pen.fillStyle = fade; pen.fillRect(0, tall * .88, wide, tall * .12);
    const small = (extra, draw) => { const board = document.createElement("canvas"); board.width = wide / 2 + extra * 2; board.height = tall / 2 + extra * 2; draw(board.getContext("2d"), board); return board; };
    const flat = (color) => { if (!made.has(color)) made.set(color, small(0, (p, b) => { p.drawImage(body, 0, 0, b.width, b.height); p.globalCompositeOperation = "source-in"; p.fillStyle = color; p.fillRect(0, 0, b.width, b.height); })); return made.get(color); };
    const edge = (color) => { const name = `edge${color}`; if (!made.has(name)) made.set(name, small(pad, (p) => { for (let i = 0; i < 16; i += 1) p.drawImage(flat(color), pad + Math.cos(i / 16 * TAU) * 5, pad + Math.sin(i / 16 * TAU) * 5); })); return made.get(name); };
    return { body, ratio, face, plain, flat, edge, pad: pad * 2 / tall, seed: ratio * 9 + face[0] * 20 };
  }
  // size 는 얼굴(머리 전체)의 높이. o: flip 좌우, rot 기울기, sil 실루엣 색, edge 테두리 색, dim 어둡게, trail [옆, 아래, 색] 잔상
  function chr(name, x, y, size, o = {}) {
    const s = V.cast[name]; if (!s || o.a <= 0) return;
    const h = size / (s.face[3] * 2), w = h * s.ratio, left = -s.face[0] * w, top = -s.face[1] * h;
    const beat = V.still ? 0 : Math.sin(V.t * 1.7 + s.seed) * size * .010;
    at(x + (o.shiver && !V.still ? Math.sin(V.t * 70) * o.shiver : 0), y + beat, () => {
      const put = (board, dx = 0, dy = 0) => g.drawImage(board, left + dx, top + dy, w, h);
      if (o.trail && !V.still) for (let i = 4; i; i -= 1) { g.save(); g.globalAlpha *= .13 * (5 - i); put(s.flat(o.trail[2] || V.c.cool), -o.trail[0] * i * (o.flip ? -1 : 1), -o.trail[1] * i); g.restore(); }
      if (o.sil) { put(s.flat(o.sil)); return; }
      if (o.edge) { const e = s.pad * h; g.drawImage(s.edge(o.edge), left - e, top - e, w + e * 2, h + e * 2); }
      put(s.body);
      if (o.dim) { g.save(); g.globalAlpha *= o.dim; put(s.flat(V.c.ink)); g.restore(); }
      if (o.wash) { g.save(); g.globalAlpha *= o.wash[1]; put(s.flat(o.wash[0])); g.restore(); }
    }, { rot: o.rot || 0, sx: (o.flip ? -1 : 1) * (o.sx || 1), sy: o.sy || 1, a: o.a ?? 1 });
  }
  // 보스는 그림 전체의 높이로 놓는다. 아직 새 그림이 없는 보스는 어둠 속 모습과 빛나는 테두리로만 보여 준다.
  function foe(x, y, h, o = {}) {
    const s = V.cast.b; if (o.a <= 0) return;
    // 정체를 모르는 마피아는 눈만 빛나는 그림자다.
    if (!s) { at(x, y + h * .42, () => { path(MAN, o.sil || V.c.ink, o.sil ? null : o.rim || V.rim, 7); if (!o.sil) for (const e of [-9, 9]) at(e, -181, () => path("M-7 0Q0-5 7 0 0 4-7 0z", V.c.hot)); }, { rot: o.rot || 0, sx: h / 250, sy: h / 250, a: o.a ?? 1 }); return; }
    const w = h * s.ratio, rim = o.rim || V.rim;
    at(x + (V.still ? 0 : Math.sin(V.t * 1.3) * h * .006), y + (V.still ? 0 : Math.sin(V.t * 1.9) * h * .008), () => {
      const put = (board, dx = 0, dy = 0, a = 1) => { g.save(); g.globalAlpha *= a; g.drawImage(board, -w / 2 + dx, -h / 2 + dy, w, h); g.restore(); };
      if (o.trail && !V.still) for (let i = 4; i; i -= 1) put(s.flat(rim), -o.trail[0] * i, -o.trail[1] * i, .1 * (5 - i));
      if (o.sil) { put(s.flat(o.sil)); return; }
      const e = s.pad * h; g.save(); g.globalAlpha *= .9; g.drawImage(s.edge(rim), -w / 2 - e, -h / 2 - e, w + e * 2, h + e * 2); g.restore();
      if (s.plain) { put(s.flat(V.c.ink)); put(s.body, 0, 0, V.world === "pink" ? .5 : .2); } else { put(s.body); if (o.dim) put(s.flat(V.c.ink), 0, 0, o.dim); }
    }, { rot: o.rot || 0, sx: o.flip ? -1 : 1, sy: 1, a: o.a ?? 1 });
  }
  // 얼굴만 가로로 길게 보여 주는 띠
  function eyes(name, y, tall, { way = 1, v = 1, tilt = -.09, fill = V.c.hot, line = V.c.paper, dim = 0 } = {}) {
    if (v <= 0) return;
    const wide = V.X * 2.4;
    at(way * (1 - out(v)) * wide, y, () => {
      g.save(); g.beginPath(); g.rect(-wide / 2, -tall / 2, wide, tall); g.fillStyle = fill; g.fill(); g.clip();
      streaks(line, -way, { n: 34, a: .5, thick: .8 });
      if (name === "b") foe(way * -90 + V.t * way * 14, tall * .55, tall * 3.4); else chr(name, way * (-70 + V.t * 22), -tall * .26, tall * 2.1, { flip: way < 0, dim });
      g.restore();
      for (const s of [-1, 1]) { box(0, s * tall / 2, wide, 16, V.c.ink); box(0, s * (tall / 2 + 13), wide, 5, line); }
    }, { rot: tilt });
  }
  // 비스듬한 칸. 만화의 한 컷처럼 미끄러져 들어온다.
  function panel(points, v, from, draw) {
    if (v <= 0) return;
    const push = 1 - back(v); g.save(); g.translate(from[0] * push, from[1] * push); g.save(); poly(points); g.clip(); draw(); g.restore(); poly(points, null, V.c.ink, 22); poly(points, null, V.c.paper, 8); g.restore();
  }
  // 맞부딪히는 순간: 두 색만 남긴 그림 한 장
  const impact = (time, draw, one = V.c.paper, two = V.c.ink) => { if (!V.still && V.t >= time && V.t < time + .1) { cover(one); draw(two); rays(two, { inner: 360, n: 90 }); } };
  const sx = (v) => v * V.S;

  /* ---------- 이야기에 나오는 물건 ---------- */
  const MAN = "M0-205a24 24 0 1 1-.1 0zM-30-152Q0-168 30-152L42-66H27L21 0H4L0-60-4 0H-21L-27-66H-42z", KID = "M0-138a24 26 0 1 1-.1 0zM-26-118Q-34-150 0-150 34-150 26-118L20-96-20-96zM-16-88H16L34-26H14L12 0H3V-24H-3V0H-12L-14-26H-34z";
  const man = (x, y, s, fill, o = {}) => at(x, y, () => path(MAN, fill, o.line, 5), { s, ...o }), kid = (x, y, s, fill, o = {}) => at(x, y, () => path(KID, fill, o.line, 5), { s, ...o });
  // 옆에서 본 우산. 자루 끝이 (0,0)이다.
  const umbrella = (x, y, s, fill, { open = 1, rot = 0, a = 1, line = V.c.ink } = {}) => at(x, y, () => { strokes([[0, 0], [0, -230]], line, 9); g.beginPath(); g.arc(-13, 0, 13, 0, Math.PI); ink(null, line, 9); const w = mix(16, 200, open), h = mix(210, 118, open); g.beginPath(); g.moveTo(-w, -150 + (1 - open) * 110); g.quadraticCurveTo(-w * .8, -150 - h, 0, -156 - h * .86); g.quadraticCurveTo(w * .8, -150 - h, w, -150 + (1 - open) * 110); for (let i = 3; i >= 0; i -= 1) { const to = -w + w * 2 * i / 4; g.quadraticCurveTo(to + w / 4, -176 + (1 - open) * 120, to, -150 + (1 - open) * 110); } ink(fill, line, 8); for (const i of [-.5, 0, .5]) strokes([[0, -156 - h * .86], [w * i, -158 + (1 - open) * 100]], line, 4); strokes([[0, -156 - h * .86], [0, -182 - h * .86]], line, 9); }, { rot, s, a });
  // 위에서 본 우산
  const umbrellaTop = (x, y, r, rot, fill, line) => at(x, y, () => { const n = 8, points = (far) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU) * far, Math.sin(i / n * TAU) * far]); g.beginPath(); points(r).forEach(([a, b], i, all) => { const [c, d] = all[(i + 1) % n]; if (!i) g.moveTo(a, b); g.quadraticCurveTo((a + c) * .44, (b + d) * .44, c, d); }); ink(fill, line, 10); for (const [a, b] of points(r)) strokes([[0, 0], [a, b]], line, 4); disc(0, 0, r * .05, line); }, { rot });
  const eye = (x, y, s, color, open = 1, look = 0) => at(x, y, () => { g.beginPath(); g.moveTo(-150, 0); g.quadraticCurveTo(0, -130 * open, 150, 0); g.quadraticCurveTo(0, 110 * open, -150, 0); g.fillStyle = "#fffdf6"; g.fill(); g.save(); g.clip(); disc(look * 60, 0, 66, color); disc(look * 60, 0, 32, V.c.ink); disc(look * 60 - 24, -26, 15, "#fff"); g.restore(); g.beginPath(); g.moveTo(-160, 6); g.quadraticCurveTo(0, -138 * open, 160, 6); g.lineWidth = 20; g.strokeStyle = V.c.ink; g.lineCap = "round"; g.stroke(); }, { s });
  const sheet = (x, y, w, h, rot, draw, fill = V.c.paper) => at(x, y, () => { box(5, 8, w, h, `${V.c.ink}88`); box(0, 0, w, h, fill, V.c.ink, 6); draw?.(w, h); }, { rot });
  const lines = (w, h, n, color) => { for (let i = 0; i < n; i += 1) box(-w * .06 * (i % 3), -h * .34 + i * h * .68 / Math.max(1, n - 1), w * (.76 - (i % 3) * .12), h * .035, color); };
  const flame = (x, y, s, one = V.c.hot, two = V.c.soft) => at(x, y, () => { const w = V.still ? 0 : Math.sin(V.t * 13 + x) * 10; for (const [z, fill] of [[1, one], [.66, two], [.34, "#fffbe8"]]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-58 * z, -10 * z, -42 * z, -88 * z, w * z, -150 * z); g.bezierCurveTo(46 * z, -88 * z, 56 * z, -8 * z, 0, 0); g.fillStyle = fill; g.fill(); } }, { s });
  const candle = (x, y, s, lit = 1) => at(x, y, () => { if (lit > .05) { glow(0, -190, 260, V.c.soft, .5 * lit); } box(0, -50, 46, 130, V.c.paper, V.c.ink, 7, 8); strokes([[0, -116], [0, -134]], V.c.ink, 6); if (lit > .05) flame(0, -124, .62 * lit); else for (let i = 0; i < 3; i += 1) disc(Math.sin(V.t * 2 + i) * 8, -160 - i * 40, 10 + i * 5, "#9fb7b455"); }, { s });
  const digits = (text, x, y, size, color) => { glow(x, y, size, color, .5); word(text, x, y, size, { fill: color }); };
  const chain = (x0, y0, x1, y1, color, n = 14) => { for (let i = 0; i <= n; i += 1) at(mix(x0, x1, i / n), mix(y0, y1, i / n), () => oval(0, 0, i % 2 ? 10 : 24, 15, null, V.c.ink, 17), { rot: Math.atan2(y1 - y0, x1 - x0) }); for (let i = 0; i <= n; i += 1) at(mix(x0, x1, i / n), mix(y0, y1, i / n), () => oval(0, 0, i % 2 ? 10 : 24, 15, null, color, 9), { rot: Math.atan2(y1 - y0, x1 - x0) }); };
  const seq = (n, draw) => { for (let i = 0; i < n; i += 1) draw(i, n < 2 ? 0 : i / (n - 1) * 2 - 1); };
  const pulse = (x, y, w, h, t, color, flat = false) => { g.beginPath(); for (let i = 0; i <= 90; i += 1) { const u = i / 90, beat = ((u * 3 + 10 - t * 1.2) % 1 + 1) % 1, v = flat ? Math.sin(u * 60 + t * 3) * .02 : beat > .4 && beat < .46 ? -.35 : beat >= .46 && beat < .52 ? 1 : beat >= .52 && beat < .58 ? -.6 : 0; g.lineTo(x - w / 2 + u * w, y - v * h / 2); } ink(null, color, 8); };
  const old = () => { cover("#c79a62", .34); g.save(); g.globalCompositeOperation = "multiply"; cover("#e8cfa4"); g.restore(); const f = Math.floor(V.t * 8); for (let i = 0; i < 5; i += 1) box((rnd(f + i * 7) - .5) * V.X * 2, 0, 3, V.Y * 2.2, "#3a251455"); for (const y of [-1, 1]) { box(0, y * V.Y, V.X * 2.2, 92, "#1a0f08"); for (let x = -V.X; x < V.X; x += 90) box(x + (V.still ? 0 : V.t * 60 % 90), y * (V.Y - 22), 40, 22, "#e8cfa4", null, 0, 5); } };

  // vanish·omen: 1편의 두 줄, trap: 4편, love: 11편, item·past: 12편, clue: 14편, bomb: 18편, fate: 20편, dawn: 21편
  const PROP = {
    classic: {
      vanish(t) {
        land(0); dust("rain", 1.4);
        seq(5, (i, u) => { const x = sx(u * .86), gone = k(t, .8 + i * .55, 1.1 + i * .55), y = 300 + (i % 2) * 30; if (gone < 1) { at(x, y, () => { path(MAN, V.c.ink); umbrella(26, -96, .5, ["#c8344a", "#3f6fe0", "#e0a92e", "#4a9a6a", "#a860c0"][i], { rot: .06 }); }, { sx: 1.5 * (1 - gone * .8), sy: 1.5 * (1 + gone * 1.3), a: 1 - gone }); } ring(x, y, 190, t - .9 - i * .55, .6, V.c.cool); bits(x, y - 100, t - .9 - i * .55, 9, 200); });
        cover("#030614", k(t, .8, 3.4) * .5); umbrella(0, 330, 1.5 * out(k(t, 3.1, 3.5)), "#0b0f1c", { rot: 2.7 + Math.sin(t) * .06, line: V.c.cool });
      },
      omen(t) {
        seq(4, (i, u) => { const v = k(t, .15 + i * .22, .5 + i * .22), w = V.X / 2 + 30; panel([[u * V.X * .76 - w * .5 - 40, -V.Y - 40], [u * V.X * .76 + w * .5 - 40, -V.Y - 40], [u * V.X * .76 + w * .5 + 40, V.Y + 40], [u * V.X * .76 - w * .5 + 40, V.Y + 40]], v, [0, i % 2 ? 1_100 : -1_100], () => { cover([V.c.main, "#3a2a7a", V.c.hot, "#14346a"][i]); streaks(V.c.paper, i % 2 ? 1 : -1, { n: 18, a: .22, rot: 1.45 }); eye(u * V.X * .76, -30, 1.15, ["#7a4a24", "#3a6a9a", "#4a7a4a", "#6a4a8a"][i], 1 - .75 * Math.abs(Math.sin(k(t, 1.2 + i * .1, 1.5 + i * .1) * Math.PI))); umbrella(u * V.X * .76, 14, .13, V.c.ink); }); });
        const v = back(k(t, 1.75, 2.2)); if (v > 0) { cue(1.75, "boom"); cover(V.c.ink, k(t, 1.75, 2) * .78); quake(1.8); umbrellaTop(0, -20, 560 * v, t * .35, "#0a0d18", V.c.hot); umbrellaTop(0, -20, 560 * v * .97, t * .35, "#10162a", V.c.cool); }
      },
      trap(t) {
        land(2); cover("#200", .25);
        at(mix(V.X + 500, sx(.12), out(k(t, .1, 1.5))), 250, () => { box(0, -90, 620, 210, "#d8dfe8", V.c.ink, 10, 26); box(0, -20, 620, 34, V.c.main); seq(5, (i, u) => box(u * 230, -120, 92, 78, "#20304e", V.c.ink, 7, 8)); for (const x of [-190, 190]) { disc(x, 18, 46, V.c.ink); disc(x, 18, 20, "#8a93a6"); } glow(-330, -20, 260, V.c.soft, .8); }, { rot: -.05 * (1 - k(t, 1.2, 1.7)) });
        seq(4, (i, u) => man(sx(u * .9) - 40, 330 + (i % 2) * 40, 1.1, "#07050b"));
        seq(5, (i, u) => { const red = t > .7 + i * .28; at(sx(u * .92), -V.Y - 10, () => { strokes([[0, 0], [0, 130]], V.c.ink, 13); box(0, 230, 124, 280, "#1a1d26", V.c.ink, 10, 26); disc(0, 146, 40, red ? "#ff2a35" : "#4a1218"); disc(0, 232, 40, "#4a3a12"); disc(0, 318, 40, red ? "#0f3a28" : "#2ee38a"); if (red) { glow(0, 146, 300, "#ff2a35", .75); ring(0, 146, 220, t - .7 - i * .28, .5, "#ff8a8a"); } }, { rot: Math.sin(t * 3 + i) * .10 * (1 - k(t, 0, 3) * .6) }); }); for (let i = 0; i < 5; i += 1) cue(.7 + i * .28, "tick");
      },
      love(t, step) { umbrella(0, 250 - step * 14, 3.3, "#e8465c", { rot: Math.sin(t) * .02 }); },
      item(t) { const turn = soft(k(t, 1, 1.7)); at(0, 0, () => { box(0, 0, 116, 760, "#6a4028", V.c.ink, 12, 20); disc(0, 0, 210, "#e9c26a", V.c.ink, 12); disc(0, 0, 172, "#fffaf0", V.c.ink, 6); if (turn < .5) { seq(12, (i) => at(0, 0, () => box(0, -146, 9, 26, V.c.ink), { rot: i / 12 * TAU })); at(0, 0, () => box(0, -40, 13, 96, V.c.ink, null, 0, 6), { rot: 2.2 }); at(0, 0, () => box(0, -58, 9, 134, V.c.hot, null, 0, 5), { rot: t * 1.4 }); } else at(0, 0, () => word(V.say("은하|EUNHA|ウナ"), 0, 0, 92, { fill: "#7a5320", line: null }), { sx: -1, sy: 1 }); }, { sx: Math.cos(turn * Math.PI) || .01, sy: 1, rot: -.2 }); },
      past(t) { land(1); const far = out(k(t, 1.3, 3)); for (const way of [-1, 1]) at(sx(way * mix(.10, .62, far)), 330, () => { kid(0, 0, 2, V.c.ink, { sx: 2 * -way, sy: 2 }); strokes([[way * -34, -160], [way * mix(-82, -150, far), -168]], V.c.ink, 20); }); umbrella(sx(mix(0, .72, far)), 40 - far * 30, 1.7, "#a8323f", { rot: far * .5 }); seq(9, (i, u) => man(sx(u * .42), 420, 1.9 + rnd(i) * .5, "#160c12", { a: far })); dust("rain", 2); },
      clue(t) { field("#ffd9a0", "#5a4668", {}); seq(2, (i, u) => { for (let n = 0; n < 6; n += 1) if (t > .3 + n * .16) for (const s of [0, 1]) at(sx(u * .3) + s * 40 + u * n * 30, 400 - n * 58, () => { oval(0, 0, 15, 30, V.c.ink); oval(0, 42, 12, 15, V.c.ink); }, { s: 1 - n * .08, rot: u * .15 }); }); seq(3, (i, u) => { const v = back(k(t, 1.1 + i * .4, 1.4 + i * .4)), x = sx(u * .55); cue(1.1 + i * .4, "tick"); at(x, 90, () => { man(0, 0, 2.3, i === 2 ? "#c81e34" : "#241a34"); if (i === 2) path("M-50-470l14-66 34 40h6l34-40 14 66z", "#c81e34"); }, { sx: 1, sy: v }); }); },
      bomb(s, t) { at(0, 0, () => { box(0, 40, 250, 210, V.c.hot, V.c.ink, 11, 12); box(0, -62, 284, 66, "#ff6a7a", V.c.ink, 11, 10); box(0, 26, 46, 238, V.c.soft, V.c.ink, 8); path("M0-96Q-110-190-130-110-120-70 0-96 120-70 130-110 110-190 0-96z", V.c.soft, V.c.ink, 9); }, { s, rot: Math.sin(t * 24) * .05 }); },
      fate(t) { field("#2a3050", V.c.ink, {}); seq(9, (i, u) => { const v = out(k(t, .1 + i * .10, .7 + i * .10)), x = sx(u * .95), y = mix(-700, -90 + (i % 3) * 120, v); strokes([[0, -V.Y - 60], [x, y - 60]], V.c.hot, 4); sheet(x, y, 128, 164, u * .3 + Math.sin(t * 2 + i) * .06, (w, h) => { lines(w, h * .8, 5, "#9a93a6"); disc(0, 44, 17, V.c.hot); }); }); seq(3, (i, u) => { const x = sx(u * .34); strokes([[0, -V.Y - 60], [x, 250]], V.c.hot, 4); man(x, 430, 1.05, V.c.paper, { rot: Math.sin(t * 2.4 + i) * .10 }); }); },
      dawn(t) { land(1); glow(0, -60, 900, "#ffd9a0", .7); seq(6, (i) => { g.beginPath(); g.arc(0, 380, 760 - i * 30, Math.PI, Math.PI + Math.PI * out(k(t, .2, 1.6))); g.globalAlpha = .55; ink(null, ["#ff6a7a", "#ffb35c", "#ffe27a", "#7fe0a0", "#7fc4ff", "#b08cff"][i], 30); g.globalAlpha = 1; }); umbrella(sx(.96), 400, 1.3, "#12182a", { open: 0, rot: .3 }); },
    },
    horror: {
      vanish(t) {
        cover("#0b0d0e"); glow(0, -40, 900, V.c.soft, .45); land(0, { dim: .55, near: false });
        path("M-900 210H900V270H-900z", "#3a2417", V.c.ink, 10); path("M-900 270H900V600H-900z", "#1a0f0a");
        seq(8, (i, u) => { const x = sx(u * .92), last = i === 7, seen = k(t, .25 + i * .28, .4 + i * .28); path(`M${x - 58} 210V-60q58-60 116 0V210z`, "#24150e", V.c.ink, 8); if (!last) at(x, 214, () => path(MAN, V.c.ink, `rgba(255,176,102,${seen})`, 5), { sx: 1.25, sy: 1.15 }); else if (seen) { glow(x, 60, 330, V.c.paper, .55 * seen); word("8", x, -170, 130 * back(seen), { fill: V.c.hot }); } candle(x, 226, .52, seen); cue(.25 + i * .28, "tick"); });
      },
      omen(t) { const v = k(t, 0, 3.6); cover("#070809"); glow(0, 0, 700, V.c.cool, .35); path("M-210 700V-240Q0-420 210-240V700z", "#1a100b", V.c.ink, 14); mask(0, 20, mix(1.2, 2.6, soft(v)), t, 0); dust("ash"); cover("#000", .5 * Math.max(0, Math.sin(t * 2.1) - .8) * 5); },
      trap(t) {
        land(0, { x: -k(t, 0, 3) }); const x = mix(V.X + 700, sx(.04), out(k(t, .2, 1.7)));
        at(x, 180 + Math.abs(Math.sin(t * 9)) * -14 * (1 - k(t, 1.2, 1.8)), () => { path("M-260-30Q-280-250-80-260H120Q300-250 270-30 200 60 0 60T-260-30z", "#1b1210", V.c.ink, 12); path("M-150-60V-200Q-60-230 30-206V-60z", "#ffb06655", V.c.ink, 9); path("M80-60V-210Q170-210 206-120V-60z", "#ffb06633", V.c.ink, 9); man(-60, -40, .8, "#000"); for (const [a, r] of [[-190, 104], [180, 128]]) at(a, 90, () => { disc(0, 0, r, null, V.c.ink, 26); disc(0, 0, r, null, "#6a4630", 12); seq(8, (i) => at(0, 0, () => box(0, -r / 2, 9, r, "#6a4630"), { rot: i / 8 * TAU })); }, { rot: -t * 7 * (1 - k(t, 1.2, 1.9)) }); strokes([[-250, 0], [-640, 40]], V.c.ink, 20); strokes([[-250, 0], [-640, 40]], "#6a4630", 9); disc(-300, -120, 26, V.c.soft); glow(-300, -120, 360, V.c.hot, .8); });
        for (let i = 0; i < 6; i += 1) { const at0 = .2 + i * .27; if (t > at0) at(x - 430 - i * 6, 300, () => { ring(0, 0, 120, t - at0, .4, V.c.paper, 9); word(["♞", ""][1], 0, 0, 1); }); cue(at0, "tick"); }
        cover("#c8d4d0", .16); dust("ash", 1.6);
      },
      love(t, step) { glow(0, 120, 620, V.c.soft, .16); candle(0, 330, 1.7 + step * .06, 1); },
      item(t) { at(0, 130, () => { box(0, 60, 420, 190, "#5a2f1c", V.c.ink, 12, 16); path("M-210-36L-170-210H170L210-36z", "#7a4428", V.c.ink, 12); box(0, 70, 330, 96, "#8a5432", V.c.ink, 7, 8); at(0, -60, () => kid(0, 26, .9, V.c.paper), { sx: Math.cos(t * 2.4) || .01, sy: 1 }); at(228, 60, () => { strokes([[0, 0], [54, 0], [54, -56]], V.c.soft, 13); }, { rot: t * 3 }); }); note(t, 0, -120); },
      past(t) { cover("#140c0c"); seq(7, (i, u) => { g.globalAlpha = .8; disc(sx(u * .92), -330 + Math.abs(u) * 60, 40, V.c.paper); disc(sx(u * .92) + (i - 3) * 20, -330 + Math.abs(u) * 60, 41, "#140c0c"); g.globalAlpha = 1; }); eye(0, 40, 2.7 + k(t, 0, 4) * .5, V.c.hot, 1, Math.sin(t * .9) * .5); for (let i = 0; i < 9; i += 1) strokes([[-380 + i * 95, 210 + Math.abs(i - 4) * -22], [-400 + i * 100, 330 + rnd(i) * 60 * k(t, .5, 3)]], V.c.main, 9); kid(sx(.0), 420, 1, V.c.paper); },
      clue(t) { cover("#241a16"); glow(0, 0, 900, V.c.soft, .4); sheet(0, 0, 860, 600, -.05 + Math.sin(t) * .01, () => { box(0, -30, 790, 460, "#6a7a76"); seq(3, (i, u) => man(u * 210, 196, 1.75, V.c.ink)); const v = k(t, 1.5, 2.6); g.save(); g.globalAlpha *= v; man(100, 100, 1.6, "#1a1210"); mask(100, -196, .42, t, 0); g.restore(); if (v) at(100, -196, () => disc(0, 0, 96 * back(k(t, 2.2, 2.6)), null, V.c.main, 14)); }); const f = 1 - k(t, 0, .35); cover("#fff", f * .8); },
      bomb(s, t) { at(0, 0, () => { box(0, 20, 330, 220, "#2a2320", V.c.ink, 12, 20); box(-70, -112, 110, 54, "#40342e", V.c.ink, 10, 8); disc(20, 26, 86, "#120d0c", V.c.soft, 12); disc(20, 26, 50, V.c.main); disc(2, 8, 16, "#fff"); box(120, -60, 54, 40, V.c.soft, V.c.ink, 8); glow(120, -60, 220 + Math.sin(t * 18) * 40, "#fff4d0", .9); }, { s, rot: Math.sin(t * 20) * .04 }); },
      fate(t) { cover("#070606"); glow(0, 0, 700, V.c.hot, .4 + k(t, 1, 2) * .4); chr("h", 0, 0, 560, { a: k(t, 1.2, 2), dim: .25 }); mask(0, 0, 2.7, t, k(t, .5, 2.1)); },
      dawn(t) { land(1); glow(0, 120 - out(k(t, 0, 2.4)) * 220, 900, "#ffe3a8", .9); disc(0, 160 - out(k(t, 0, 2.4)) * 260, 130, "#fff4d0"); for (const w of [-1, 1]) for (let i = 0; i < 4; i += 1) { g.globalAlpha = .45; oval(w * (260 + i * 150 + out(k(t, .2, 2.6)) * 520), 260 - i * 80, 420, 80, "#e8ddd0"); g.globalAlpha = 1; } },
    },
    pink: {
      vanish(t) { field("#fff1f8", "#ffb7dc", { dots: "#ffffff" }); path("M-1300 180H1300V700H-1300z", "#ff9ccb", V.c.ink, 10); seq(26, (i) => disc(-1250 + i * 100, 188, 50, "#fff", V.c.ink, 7)); path("M-1300 150H1300V188H-1300z", "#fff"); seq(6, (i, u) => { const gone = k(t, .5 + i * .32, .75 + i * .32); at(sx(u * .88), 130, () => snack(i), { s: 1.35 * (1 - gone) * (1 + Math.sin(gone * 3.1) * .8), a: 1 - gone }); bits(sx(u * .88), 60, t - .5 - i * .32, 9, 260); cue(.5 + i * .32, "tick"); }); const v = back(k(t, 2.7, 3.1)); at(0, 100, () => strawberry(1), { s: 1.7 * v, rot: Math.sin(t * 5) * .1 }); },
      omen(t) { land(0); cover("#4a2050", .3); at(0, -250, () => { for (const [x, y, r] of [[-430, 30, 150], [-230, -30, 200], [0, -60, 240], [240, -30, 200], [440, 30, 150]]) disc(x, y, r + 12, V.c.ink); for (const [x, y, r] of [[-430, 30, 150], [-230, -30, 200], [0, -60, 240], [240, -30, 200], [440, 30, 150]]) disc(x, y, r, "#3a2444"); const o = k(t, 1.2, 1.5); for (const x of [-90, 90]) { path(`M${x - 50}-20Q${x}-${70 * o} ${x + 50}-20 ${x} ${10 + 20 * o} ${x - 50}-20z`, "#ffe27a"); disc(x, -20, 13 * o, V.c.ink); } }, { s: .9 + out(k(t, 0, 1)) * .1 }); for (let i = 0; i < 26; i += 1) { const y = ((rnd(i * 3) + t * (.12 + rnd(i) * .12)) % 1) * 900 - 260, x = (rnd(i * 7) - .5) * V.X * 2; disc(x + Math.sin(t + i) * 30, y, 22 + rnd(i) * 24, V.c.ink); disc(x + Math.sin(t + i) * 30, y, 16 + rnd(i) * 22, "#4a2f56"); } },
      trap(t) { land(0); const v = back(k(t, .3, .9)); quake(.75, .5, 22); cue(.75, "boom"); at(0, mix(-900, 60, v), () => bear(t), { s: 1.5 }); seq(3, (i, u) => man(sx(u * .3), 440, .8, V.c.main, { line: "#fff" })); ring(0, 380, 900, t - .8, .7, "#fff", 40); },
      love(t, step) { const v = step > 1 ? out(k(t, .2, .9)) : 0; for (const w of [-1, 1]) at(w * v * 120, 130, () => { g.save(); g.beginPath(); g.rect(w < 0 ? -400 : 0, -400, 400, 800); g.clip(); strokes([[0, 0], [0, 270]], "#fff", 22); heart(170, "#ff8cc6", V.c.ink, 12); heart(110, "#ffc2e0"); g.restore(); }, { rot: w * v * .2, s: 1 + Math.sin(t * 3) * .02 }); },
      item(t) { at(0, 60, () => { box(0, 40, 330, 340, "#ffffffcc", V.c.ink, 12, 60); box(0, 80, 290, 240, "#ff3a6a", null, 0, 46); for (const [x, y] of [[-70, 40], [50, 90], [-20, 140]]) at(x, y, () => strawberry(0), { s: .5 }); box(0, -150, 290, 66, "#ffe27a", V.c.ink, 11, 16); box(0, 70, 190, 110, "#fff8fc", V.c.ink, 7, 18); paw(0, 74, .5, V.c.main); }, { rot: -.08 }); seq(4, (i, u) => { const v = back(k(t, .8 + i * .22, 1.05 + i * .22)); paw(sx(u * .8), 330 - (i % 2) * 90, v * .8, "#ff3a6a"); }); },
      past(t) { field("#ffe9c9", "#ffb0a0", { dots: "#fff" }); box(0, 380, V.X * 2.2, 300, "#e8a884", V.c.ink, 9); at(0, 190, () => { path("M-190-60H190L160 150H-160z", "#ff7a8a", V.c.ink, 11); oval(0, -60, 190, 40, "#c81e4a", V.c.ink, 9); for (let i = 0; i < 4; i += 1) disc(Math.sin(t * 3 + i * 2) * 110, -62 - (t * 40 + i * 24) % 60, 13, "#ff9ab0"); }); for (const w of [-1, 1]) at(w * 330, 380, () => { kid(0, 0, 2.6, w < 0 ? "#fff" : "#6a3a5a", { line: V.c.ink }); path("M-50-366l6-62 36 34h16l36-34 6 62z", w < 0 ? "#fff" : "#6a3a5a", V.c.ink, 9); }, { rot: Math.sin(t * 4 + w) * .04 }); at(0, -70, () => box(0, 0, 18, 300, "#a8683a", V.c.ink, 7, 8), { rot: Math.sin(t * 4) * .35 }); },
      clue(t) { field("#fff3c9", "#ffb0d8", { dots: "#fff" }); const a = back(k(t, .2, .5)), b = back(k(t, .8, 1.1)), no = back(k(t, 1.5, 1.8)); at(sx(-.45), 60, () => { path("M-150 110L-110-90Q0-140 110-90L150 110z", "#ffd84a", V.c.ink, 12); path("M-114-80Q0-150 114-80L98-20Q50 20 20-16T-60-6T-104-30z", "#a8562a", V.c.ink, 10); disc(0, -130, 26, "#ff3a5a", V.c.ink, 8); }, { s: a * 1.4 }); at(sx(.45), 60, () => { path("M-130 100Q-170 20-90 0-100-80 0-80 20-150 60-90 120-60 90 0 160 20 130 100z", "#fffaf4", V.c.ink, 12); }, { s: b * 1.4 }); word("≠", 0, 60, 260 * no, { fill: V.c.hot, line: "#fff" }); cue(1.5, "slash"); },
      bomb(s, t) { at(0, 0, () => { path("M-120 150L-60-60H60L120 150z", "#7fd8ff", V.c.ink, 12); path("M-98 80L-82 20H82L98 80z", "#fff"); oval(0, -60, 78, 26, V.c.hot, V.c.ink, 10); strokes([[0, 150], [0, 230]], V.c.ink, 9); for (let i = 0; i < 6; i += 1) strokes([[0, -70], [(i - 2.5) * 62, -190 - Math.sin(t * 9 + i) * 20]], ["#ff62ab", "#ffe27a", "#7fd8ff"][i % 3], 13); }, { s, rot: .5 + Math.sin(t * 20) * .08 }); },
      fate(t) { land(2); at(0, 0, () => { for (const [x, y, r] of [[-360, 60, 200], [-150, -70, 260], [170, -60, 250], [370, 70, 190], [0, 120, 260]]) disc(x, y, r + 13, V.c.ink); for (const [x, y, r] of [[-360, 60, 200], [-150, -70, 260], [170, -60, 250], [370, 70, 190], [0, 120, 260]]) disc(x, y, r, "#6a3a78"); }); seq(8, (i, u) => { const v = back(k(t, .3 + i * .15, .6 + i * .15)); at(sx(u * .5), (i % 3 - 1) * 130, () => { box(0, 0, 170, 116, "#fff", V.c.ink, 8, 8); strokes([[-84, -54], [0, 14], [84, -54]], V.c.ink, 7); at(0, 16, () => heart(24, V.c.hot)); }, { s: v, rot: u * .4 + Math.sin(t * 3 + i) * .06 }); }); },
      dawn(t) { field("#fff8dc", "#ff9fcf", { dots: "#fff" }); at(0, 300, () => { box(0, 60, 1_000, 200, "#fff", V.c.ink, 12, 30); seq(9, (i, u) => disc(u * 450, -36, 60, "#ff8cc6", V.c.ink, 9)); box(0, -120, 700, 190, "#ffd0e6", V.c.ink, 12, 30); seq(7, (i, u) => at(u * 300, -226, () => strawberry(0), { s: .62 })); seq(5, (i, u) => { box(u * 220, -300, 22, 110, ["#7fd8ff", "#ffe27a", "#ff62ab"][i % 3], V.c.ink, 6); flame(u * 220, -352, .42 * (1 - k(t, 9, 9.2))); }); }, { s: back(k(t, .1, .6)) }); dust("star"); },
    },
    cyber: {
      vanish(t) { cover("#070a26"); grid(t); const n = V.X > 700 ? 9 : 5; for (let r = 0; r < 4; r += 1) for (let i = 0; i < n; i += 1) { const id = r * n + i, x = (i - (n - 1) / 2) * 226, y = (r - 1.5) * 196, turn = k(t, .7 + rnd(id * 3) * 2, 1 + rnd(id * 3) * 2); at(x, y, () => { box(0, 0, 196, 164, turn < .5 ? "#12306a" : "#14061c", turn < .5 ? V.c.cool : "#6a1a4a", 5, 10); if (turn < .5) { man(-48, 58, .54, V.c.cool); lines(120, 90, 4, "#8fe8ff"); } else word("∅", 0, 4, 96, { fill: V.c.main, line: null, face: "monospace" }); }, { sx: Math.abs(Math.cos(turn * Math.PI)) || .01, sy: 1 }); } cue(.8, "tick"); cue(1.6, "tick"); cue(2.4, "tick"); },
      omen(t) { land(2); streaks(V.c.main, 1, { n: 16, a: .4 }); quake(.5, .5); cue(.5, "boom"); const jump = V.still ? 0 : Math.floor(t * 9), s = back(k(t, .3, .7)); for (const [c, d] of [[V.c.cool, -16], [V.c.main, 16], [V.c.paper, 0]]) word("∅", d + (rnd(jump) > .8 ? 40 : 0), 0, 720, { fill: c, line: c === V.c.paper ? V.c.ink : null, s, face: "monospace", a: c === V.c.paper ? 1 : .8 }); for (let i = 0; i < 9; i += 1) box(0, (rnd(jump + i) - .5) * 900, V.X * 2.2, 6 + rnd(i + jump) * 26, i % 2 ? "#25e6ff44" : "#ff2fc044"); },
      trap(t) { land(0); man(0, 420, 1.3, V.c.paper); for (let i = 0; i < 14; i += 1) { const u = i / 13 * 2 - 1, v = out(k(t, .2 + Math.abs(u) * .6, .9 + Math.abs(u) * .6)), x = sx(u * 1.1), tall = 520 - Math.abs(u) * 130; at(x, 440, () => { strokes([[0, 0], [0, -tall]], V.c.ink, 22); strokes([[0, 0], [0, -tall]], "#3a4a8a", 9); at(0, -tall, () => { box(0, 40, 64, 150, "#10142e", V.c.cool, 6, 14); for (let j = 0; j < 3; j += 1) disc(0, -6 + j * 46, 17, V.c.main); glow(0, 40, 170, V.c.main, .6); }, { rot: -u * v * 1.2 }); }); strokes([[x, 440], [sx(u * .4), 470], [0, 400]], `rgba(255,47,192,${v})`, 6); } quake(1.4, .4, 10); cue(1.4, "boom"); },
      love(t, step) { for (const way of [-1, 1]) { g.beginPath(); g.moveTo(way * sx(.34), -120); g.bezierCurveTo(way * sx(.30), 240, way * 60, 300, 0, 330); ink(null, V.c.ink, 15); ink(null, V.c.paper, 7); } box(0, 360, 90, 140, "#1c1450", V.c.cool, 7, 16); pulse(0, 250 - step * 8, sx(1.7), 170 + Math.sin(t * 5) * 40, t, step > 1 ? V.c.soft : V.c.cool); },
      item(t) { at(0, 0, () => { disc(0, 0, 330, "#0a1030", V.c.cool, 10); seq(5, (i) => { g.beginPath(); g.arc(0, 0, 300 - i * 34, t * (i % 2 ? 1 : -1) + i, t * (i % 2 ? 1 : -1) + i + 4); ink(null, i % 2 ? V.c.main : V.c.cool, 6); }); disc(0, 0, 150, "#1478c8", V.c.ink, 8); for (let i = 0; i < 40; i += 1) strokes([[Math.cos(i * .157) * 70, Math.sin(i * .157) * 70], [Math.cos(i * .157) * (120 + rnd(i) * 26), Math.sin(i * .157) * (120 + rnd(i) * 26)]], "#7fe8ff", 4); disc(0, 0, 66, V.c.ink); disc(-46, -50, 24, "#fff"); box(0, mix(-320, 320, (t * .5) % 1), 660, 7, V.c.hot); }); const v = back(k(t, 1.2, 1.5)); at(0, 230, () => { strokes([[-80, -80], [80, 80]], V.c.main, 34); strokes([[80, -80], [-80, 80]], V.c.main, 34); }, { s: v, rot: .12 }); cue(1.2, "slash"); },
      past(t) { cover("#1a0410"); disc(0, 0, 400, "#2a0818", V.c.ink, 20); disc(0, 0, 330, "#c81e3a"); disc(0, 0, 250, "#ff4a5a"); glow(0, 0, 720, "#ff3a4a", .7 + Math.sin(t * 3) * .1); sheet(0, 10, 330, 300, Math.sin(t * 14) * .01, () => { box(0, -14, 290, 220, "#ffd9a0"); kid(0, 96, 1.3, V.c.ink); }); for (let i = 0; i < 12; i += 1) at(0, 0, () => box(0, -365, 40, 50, V.c.ink), { rot: i / 12 * TAU + t * .3 }); },
      clue(t) { cover("#060a20"); grid(t); seq(6, (i, u) => { const v = back(k(t, .3 + i * .16, .5 + i * .16)), x = sx(u * .82), y = (i % 2 ? 1 : -1) * (90 + rnd(i) * 130), fake = k(t, 1.7 + i * .06, 1.9 + i * .06); strokes([[0, 0], [mix(0, x, v), mix(0, y, v)]], fake ? V.c.hot : V.c.cool, 6); at(x, y, () => { path("M0 60Q-70-20-60-60A60 60 0 0 1 60-60Q70-20 0 60z", fake ? "#2a2a44" : V.c.main, V.c.ink, 9); if (fake) { strokes([[-34, -94], [34, -26]], V.c.hot, 15); strokes([[34, -94], [-34, -26]], V.c.hot, 15); } else disc(0, -58, 24, V.c.paper); }, { s: v * 1.1 }); }); box(0, 0, 150, 220, "#12306a", V.c.cool, 9, 22); word("?", 0, 0, 150, { fill: V.c.hot, s: 1 + Math.sin(t * 6) * .05 }); },
      bomb(s, t) { at(0, 0, () => { box(0, 0, 330, 200, "#10142e", V.c.main, 10, 22); digits(String(Math.max(0, 3 - Math.floor(t * 1.1))), 0, 6, 170, V.c.hot); seq(4, (i, u) => disc(u * 130, -118, 18, i < 3 - t ? V.c.main : "#3a1a3a")); }, { s, rot: Math.sin(t * 26) * .03 }); },
      fate(t) { cover("#05030e"); grid(t); for (let i = 0; i < 70; i += 1) { const turn = rnd(i) * TAU, far = 900 * (1 - ((t * .35 + rnd(i * 3)) % 1)); box(Math.cos(turn) * far, Math.sin(turn) * far * .7, 40, 7, i % 2 ? V.c.cool : V.c.main); } disc(0, 0, 250, "#000", V.c.main, 14); word("∅", 0, 0, 300, { fill: V.c.paper, line: null, face: "monospace", a: .4 + Math.sin(t * 3) * .2 }); },
      dawn(t) { land(1); const n = 14; for (let r = 0; r < 5; r += 1) for (let i = 0; i < n; i += 1) { const v = back(k(t, .1 + (i + r) * .06, .3 + (i + r) * .06)); at((i - 6.5) * sx(.15), -360 + r * 70, () => box(0, 0, 70, 46, "#25e6ff55", V.c.paper, 4, 8), { s: v }); } word("412", 0, -220, 210 * back(k(t, 1, 1.4)), { fill: V.c.hot }); },
    },
    dungeon: {
      vanish(t) { land(2); const down = k(t, .5, 2.6); quake(.5, 2, 9); cue(.5, "boom"); at(0, 330, () => { for (const [x, d, h] of [[-330, 0, 330], [-120, .3, 470], [120, .15, 430], [330, .45, 300]]) at(x, inFall(down, d) * 520, () => { path(`M-90 0V${-h}h36v36h36v-36h36v36h36v-36h36V0z`, "#1c0d08", V.c.ink, 10); box(0, -h * .5, 34, 60, V.c.soft); }, { rot: (x > 0 ? 1 : -1) * inFall(down, d) * .5 }); }); path("M-1300 340Q0 290 1300 340V700H-1300z", "#0c0503"); const run = k(t, .8, 3), x = mix(sx(-.1), sx(.8), run); if (run < 1) { kid(x, 380 - Math.abs(Math.sin(t * 12)) * 16, 1.3, V.c.paper, { a: 1 - k(run, .8, 1) }); at(x, 380 - 200 - Math.abs(Math.sin(t * 12)) * 16, () => crown(.42), { a: 1 - k(run, .8, 1) }); } dust("ember", 1.6); shards(0, 60, t - .7, { fill: "#5a3a26", n: 26 }); },
      omen(t) { cover("#080405"); glow(0, -120, 700, V.c.main, .6 * k(t, .8, 1.6)); path("M-330 700Q-300 40-150-20-190-250 0-300 190-250 150-20 300 40 330 700z", "#120709", V.c.main, 7); at(0, -292, () => crown(1.5)); const o = k(t, 1, 1.35); oval(0, -140, 118, 150, "#1d0c0f"); for (const x of [-52, 52]) at(x, -140, () => { path("M-40 0Q0-30 40 0 0 22-40 0z", V.c.hot); glow(0, 0, 130, V.c.hot, .9); }, { sx: 1, sy: o || .01 }); cue(1, "boom"); dust("ember"); },
      trap(t) { cover("#140b07"); const breath = Math.sin(t * 2.6), o = k(t, 1.5, 1.8); glow(0, 0, 900, V.c.hot, .35 + breath * .1); at(0, 40, () => { path("M-430 460V-160Q-400-470 0-480 400-470 430-160V460z", "#33241a", V.c.ink, 20); path("M-360 460V-140Q-340-400 0-410 340-400 360-140V460z", "#4d3524", V.c.ink, 14); strokes([[0, -410], [0, 460]], V.c.ink, 16); for (const y of [-200, 0, 200]) for (const w of [-1, 1]) box(w * 180, y, 320, 34, "#6a6a6a", V.c.ink, 8, 6); for (const w of [-1, 1]) { at(w * 170, -100, () => { path("M-86 0Q0-74 86 0 0 58-86 0z", "#ffcf6b", V.c.ink, 10); path("M0-34Q20 0 0 28-20 0 0-34z", V.c.ink); glow(0, 0, 260, V.c.hot, .8); }, { sx: 1, sy: o || .01 }); } if (o) seq(9, (i, u) => path(`M${u * 280 - 34} ${190 + Math.abs(u) * -40}l34 ${96 * o} 34-${96 * o}z`, V.c.paper, V.c.ink, 7)); }, { sx: 1 + breath * .025, sy: 1 + breath * .012 }); if (o) quake(1.5, .5); cue(1.5, "boom"); },
      love(t) { for (let i = 0; i < 34; i += 1) { const x = (rnd(i) - .5) * V.X * 2 + Math.sin(t * .8 + i) * 60, y = (rnd(i * 5) - .5) * 860 + Math.cos(t * .6 + i * 2) * 50, on = .5 + .5 * Math.sin(t * 2 + i * 1.7); glow(x, y, 74, "#fff0a8", on); disc(x, y, 6, "#fffbe0"); } },
      item(t) { g.beginPath(); g.moveTo(-300, -500); g.quadraticCurveTo(-150, -40, 0, 0); g.quadraticCurveTo(150, -40, 300, -500); ink(null, V.c.ink, 22); ink(null, V.c.soft, 11); at(0, 130, () => { path("M0-190L150-110V60Q130 170 0 230-130 170-150 60V-110z", V.c.soft, V.c.ink, 13); path("M0-150L116-86V50Q100 134 0 184-100 134-116 50V-86z", V.c.main, V.c.ink, 8); at(0, 6, () => crown(.9)); at(0, 96, () => star(36, V.c.soft, V.c.ink, 6)); }, { rot: Math.sin(t * 2) * .10 }); glow(0, 100, 420, V.c.soft, .4 + .3 * Math.sin(t * 3)); },
      past(t) { land(1, { dim: .1 }); glow(0, 40, 620, "#fff0a8", .6); kid(0, 340, 2, V.c.paper, { line: V.c.ink }); at(0, 40, () => crown(.6)); for (const w of [-1, 1]) at(sx(w * .52), 400, () => { path("M-40-250a40 42 0 1 1 80 0V-210Q100-190 100-90L150-60V0H-20V-70L-70-40V0H-120V-100Q-90-200-40-210z", "#1c2140", V.c.ink, 9); box(130, -210, 18, 360, "#cfd8ea", V.c.ink, 6); box(130, -120, 90, 18, V.c.soft, V.c.ink, 6); }, { sx: -w * 1.15, sy: 1.15 * mix(1.25, 1, out(k(t, w < 0 ? .1 : 1.6, w < 0 ? .7 : 2.2))) }); },
      clue(t) { cover("#2a1a10"); glow(sx(-.1), 330, 1_000, V.c.hot, .8); seq(4, (i, u) => { const v = back(k(t, .3 + i * .35, .6 + i * .35)), odd = i === 2; at(sx(u * .72), 300, () => { man(0, 0, 2.7 + (odd ? .3 : 0), odd ? V.c.main : V.c.ink); word(String(i + 1), 0, -620, 90, { fill: odd ? V.c.hot : V.c.paper }); }, { sx: 1, sy: v, rot: odd ? Math.sin(t * 6) * .08 : 0 }); cue(.3 + i * .35, "tick"); }); torchBig(sx(-.1), 440); },
      bomb(s, t) { at(0, 0, () => { glow(0, 0, 420, V.c.hot, .9); for (let i = 0; i < 7; i += 1) flame(Math.cos(i * .9) * 90, 90 + Math.sin(i * .9) * 50, 1.1 + rnd(i) * .5); at(0, 60, () => crown(1.6)); }, { s, rot: Math.sin(t * 9) * .06 }); },
      fate(t) { cover("#0d0608"); glow(0, 0, 760, V.c.main, .6); for (let i = 0; i < 26; i += 1) { const turn = i * 2.4 + t * .5, far = 90 + i * 27; at(Math.cos(turn) * far * 1.45, Math.sin(turn) * far * .8, () => face2(i), { s: .55 + i * .024, rot: Math.sin(t + i) * .3, a: k(t, i * .03, i * .03 + .2) }); } },
      dawn(t) { land(1); for (let i = 0; i < 120; i += 1) { const x = (rnd(i) - .5) * V.X * 2.1, y = -V.Y + rnd(i * 3) * 700, r = 2 + rnd(i * 9) * 7; at(x, y, () => star(r * (1 + .4 * Math.sin(t * 3 + i)), "#fff8d8", null, 0, 4), { a: k(t, rnd(i), rnd(i) + .4) }); } const f = k(t, 1, 1.7); if (f > 0 && f < 1) crescent(sx(.8), -400, sx(-.4), -140, t - 1, { long: .8, wide: 16, color: "#fff" }); at(sx(.92), 380, () => crown(1), { rot: .4 }); },
    },
    pirate: {
      vanish(t) { land(0); const v = out(k(t, .2, 1.8)); at(0, mix(620, 210, v), () => { shipBig("#0c0a0c", "#17131a", t); }, { s: 1.5, rot: Math.sin(t * 1.4) * .04 }); sea(t, 330, "#28202a", 1); seq(6, (i, u) => { const f = k(t, 1.2 + i * .2, 3.2 + i * .2); at(sx(u * .8) + f * 420, 320 - f * 560 + Math.sin(f * 9 + i) * 40, () => { path("M-80-34H60L88 0 60 34H-80z", V.c.paper, V.c.ink, 6); lines(110, 40, 2, "#6a4a2a"); }, { rot: Math.sin(t * 3 + i) * .5, a: k(f, 0, .1) * (1 - k(f, .8, 1)) }); }); sea(t + 3, 420, "#120d12", 1.4); },
      omen(t) { land(2); seq(5, (i, u) => { const f = k(t, .4 + i * .4, 1.6 + i * .4), x = sx(u * .84); at(x, 190 + (i % 2) * 40 + f * 330, () => path(SHIP, V.c.ink, V.c.soft, 4), { s: .95, rot: f * (i % 2 ? .9 : -.9) }); bits(x, 300, t - .8 - i * .4, 10, 240); cue(.6 + i * .4, "tick"); }); sea(t, 330, "#3a1610", 1); sea(t + 2, 410, "#1a0906", 1.3); dust("rain", 1.4); },
      trap(t) { land(2); const v = out(k(t, .9, 1.4)); quake(1.05, .5, 24); cue(1.05, "boom"); at(0, 200 + v * 40, () => shipBig("#3a2114", V.c.paper, t), { s: 1.05, rot: Math.sin(t * 2) * .05 + v * .12 }); sea(t, 340, "#3a1610", 1); const y = mix(-1_100, 70, out(k(t, .3, 1.05))); for (const w of [-1, 1]) chain(sx(w * 1.1), -V.Y - 60, w * 130, y - 190, "#8a8f98", 16); at(0, y, () => { strokes([[0, -190], [0, 180]], V.c.ink, 84); strokes([[0, -190], [0, 180]], "#5a616c", 58); strokes([[-150, -110], [150, -110]], V.c.ink, 70); strokes([[-150, -110], [150, -110]], "#5a616c", 44); path("M-250 60Q-210 260 0 270 210 260 250 60L300 100 260-20 170 40 214 66Q170 170 0 190-170 170-214 66L-170 40-260-20-300 100z", "#5a616c", V.c.ink, 14); disc(0, -230, 50, null, V.c.ink, 40); disc(0, -230, 50, null, "#5a616c", 20); }, { s: 1.15 }); sea(t + 2, 430, "#1a0906", 1.3); bits(0, 330, t - 1.05, 34, 800); },
      love(t) { for (let i = 0; i < 40; i += 1) { const x = (rnd(i) - .5) * V.X * 2, y = 210 + rnd(i * 5) * 240; g.globalAlpha = .35 + .6 * Math.abs(Math.sin(t * 1.6 + i)); oval(x + Math.sin(t + i) * 14, y, 22, 4, "#ffeec2"); g.globalAlpha = 1; } note(t, sx(.05), 60); },
      item(t) { at(0, 0, () => { disc(0, 0, 330, "#c9963e", V.c.ink, 16); disc(0, 0, 268, "#f6e8c4", V.c.ink, 9); seq(16, (i) => at(0, 0, () => box(0, -236, i % 4 ? 7 : 16, i % 4 ? 26 : 48, V.c.ink), { rot: i / 16 * TAU })); at(0, 0, () => { path("M0-220L36 0 0 40-36 0z", V.c.main, V.c.ink, 9); path("M0 220L36 0 0-40-36 0z", "#8a7a5a", V.c.ink, 9); }, { rot: 2.2 + Math.sin(t * 7) * .5 * Math.exp(-t * .7) + Math.sin(t * 1.4) * .05 }); disc(0, 0, 24, V.c.soft, V.c.ink, 8); }, { s: 1, rot: -.1 }); },
      past(t) { land(2); at(sx(.35), 210, () => shipBig("#2a1710", "#e8cfa4", t), { s: 1.15, rot: .22 + k(t, 0, 4) * .14 }); for (let i = 0; i < 6; i += 1) flame(sx(.35) - 190 + i * 76, 210 - rnd(i) * 160, 1.2 + rnd(i) * .8); sea(t, 320, "#3a1a14", 1); at(sx(-.45), 350 + Math.sin(t * 2) * 10, () => { path("M-230 0Q-200 90-130 96H130Q200 90 230 0z", "#4a2c1a", V.c.ink, 11); man(-60, 20, 1.7, V.c.ink); path("M-136-348L-60-392 16-348-60-332z", V.c.ink); kid(70, mix(60, -90, out(k(t, .8, 1.8))), 1.2, V.c.paper, { line: V.c.ink }); strokes([[-30, -210], [40, mix(-60, -200, out(k(t, .8, 1.8)))]], V.c.ink, 24); }); sea(t + 2, 420, "#170a08", 1.3); },
      clue(t) { land(0, { dim: .2 }); note(t, sx(-.5), -80); note(t + 1, sx(-.2), -160); const cut = Math.sin(t * 2.4); at(sx(.35), 220, () => { path("M-250 0Q-210 100-130 106H130Q210 100 250 0z", "#4a2c1a", V.c.ink, 11); man(0, 16, 1.7, V.c.ink); at(-20, -100, () => { box(-150, 0, 420, 18, "#a87a4a", V.c.ink, 7); oval(-380, 0, 62, 28, "#a87a4a", V.c.ink, 8); }, { rot: cut * .35 - .3 }); }); sea(t, 330, "#2c2430", 1); sea(t + 2, 420, "#140e14", 1.3); ring(sx(-.05), 350, 240, (t * .76) % 1, .8, V.c.paper); },
      bomb(s, t) { at(0, 0, () => { path("M-120-140Q-170 0-120 150H120Q170 0 120-140z", "#7a4a28", V.c.ink, 13); for (const y of [-100, 0, 100]) box(0, y, y ? 268 : 296, 26, "#4a4e58", V.c.ink, 7, 6); word("☠", 0, 48, 1, {}); path("M-44-30a44 44 0 1 1 88 0q0 26-20 34v20h-48v-20q-20-8-20-34z", V.c.paper, V.c.ink, 7); for (const x of [-18, 18]) disc(x, -30, 11, V.c.ink); g.beginPath(); g.moveTo(0, -146); g.quadraticCurveTo(60, -240, 130, -210); ink(null, V.c.ink, 13); ink(null, V.c.soft, 6); const f = k(t, 0, 2.2); at(mix(130, 10, f), mix(-210, -160, f), () => star(46 + Math.sin(t * 30) * 12, V.c.hot, V.c.paper, 6, 7)); glow(mix(130, 10, f), mix(-210, -160, f), 220, V.c.soft, .9); }, { s, rot: Math.sin(t * 20) * .04 }); },
      fate(t) { cover("#160d0a"); glow(0, 0, 900, V.c.hot, .5); at(0, 60, () => { path("M0-250Q-220-330-480-260V270Q-220 200 0 280 220 200 480 270V-260Q220-330 0-250z", V.c.paper, V.c.ink, 15); strokes([[0, -250], [0, 280]], V.c.ink, 9); at(-240, 0, () => lines(330, 420, 9, "#8a7250")); at(240, 0, () => { lines(330, 420, 9, "#8a7250"); const v = k(t, .6, 1.6); g.save(); g.beginPath(); g.rect(-190, -40, 380 * v, 90); g.clip(); word(V.names.h, 0, 6, 74, { fill: V.c.main, line: null }); g.restore(); if (t > 1.6) disc(0, 6, 1, null); }); }, { rot: Math.sin(t) * .02 }); at(sx(.62), 330, () => { disc(0, 0, 92, "#c9963e", V.c.ink, 9); disc(0, 0, 72, "#f6e8c4"); at(0, 0, () => path("M0-62L14 0 0 12-14 0z", V.c.main, V.c.ink, 5), { rot: -1 + Math.sin(t * 9) * .1 }); }); },
      dawn(t) { land(1); at(sx(-.72), 250, () => { path("M-60 0L-36-430H36L60 0z", V.c.paper, V.c.ink, 12); for (const y of [-120, -260]) box(0, y, 100 - y * -.05, 54, V.c.main); box(0, -470, 100, 84, "#ffeec2", V.c.ink, 10); path("M-66-512L0-580 66-512z", V.c.main, V.c.ink, 10); const lit = k(t, .5, .8); g.save(); g.globalAlpha *= lit * .6; for (const w of [0, 1]) at(0, -470, () => poly([[0, 0], [1_900, -230], [1_900, 230]], "#fff0b8"), { rot: Math.sin(t * .7) * .35 + w * Math.PI }); g.restore(); glow(0, -470, 420, "#fff0b8", lit); }); sea(t, 300, "#7a4048", 1); sea(t + 2, 400, "#4a2636", 1.3); },
    },
    space: {
      vanish(t) { land(0); box(0, 0, V.X * 2.2, 760, "#04102acc"); seq(9, (i) => { const v = k(t, .2 + i * .2, .4 + i * .2), y = -330 + i * 82, ninth = i === 8; if (!v) return; g.save(); g.globalAlpha *= v; if (!ninth) { box(sx(-.8), y, 66, 66, "#12306a", V.c.cool, 4, 12); man(sx(-.8), y + 30, .28, V.c.cool); } else { box(sx(-.8), y, 66, 66, "#3a0a14", V.c.hot, 5, 12); word("?", sx(-.8), y + 2, 52, { fill: V.c.hot }); } pulse(sx(.12), y, sx(1.5), 60, t + i * .37, ninth ? V.c.hot : V.c.cool, false); g.restore(); cue(.2 + i * .2, "tick"); }); },
      omen(t) { cover("#040106"); glow(0, 0, 800, V.c.hot, .4); at(0, 0, () => heart(300, "#1a0610", V.c.hot, 9), { s: 1 }); pulse(0, 20, V.X * 2.1, 330, t * .7, V.c.hot, false); word("9", 0, -20, 230 * back(k(t, .7, 1)), { fill: V.c.paper }); cue(.7, "boom"); rays("#ff5f3c33", { inner: 620 }); },
      trap(t) { land(0); seq(4, (i, u) => { const f = k(t, .7 + i * .5, 1.5 + i * .5), x = sx(u * .72), y = 60 + (i % 2) * 110; at(mix(x, sx(1.1), f * f), mix(y, -900, f * f), () => { path("M-150 30Q-130-60 0-66 130-60 170 10L150 50H-120z", V.c.paper, V.c.ink, 10); path("M20-54Q110-46 136 0H20z", V.c.main, V.c.ink, 7); path("M-150 30L-210-60H-120z", V.c.hot, V.c.ink, 8); }, { rot: -f * .8 }); const h = k(t, .4 + i * .5, .7 + i * .5); if (h) { const hx = mix(x, sx(1.1), f * f), hy = mix(mix(-900, y, h), -900, f * f); strokes([[sx(.4) + i * 40, -V.Y - 80], [hx, hy - 70]], V.c.ink, 18); strokes([[sx(.4) + i * 40, -V.Y - 80], [hx, hy - 70]], "#8a93a6", 9); at(hx, hy - 60, () => { g.beginPath(); g.arc(0, 0, 60, -.4, Math.PI + .6); ink(null, V.c.ink, 34); ink(null, "#a8b2c6", 18); }); } cue(.7 + i * .5, "slash"); }); },
      love(t, step) { at(0, -80, () => { disc(0, 0, 400 + step * 10, "#061030", "#5a6a90", 40); g.save(); g.beginPath(); g.arc(0, 0, 382 + step * 10, 0, TAU); g.clip(); for (let i = 0; i < 80; i += 1) disc((rnd(i) - .5) * 800, (rnd(i * 3) - .5) * 800, 1 + rnd(i * 7) * 3, "#fff"); earth(120, -120, 70 + step * 16, t); const v = (t * .3) % 1; strokes([[-300, 260], [mix(-300, 120, v), mix(260, -120, v)]], V.c.soft, 7); disc(mix(-300, 120, v), mix(260, -120, v), 13, "#fff"); g.restore(); seq(12, (i) => disc(Math.cos(i / 12 * TAU) * (400 + step * 10), Math.sin(i / 12 * TAU) * (400 + step * 10), 11, "#2a3452")); }); },
      item(t) { at(0, 0, () => { box(0, 0, 640, 420, "#dfe8f4", V.c.ink, 14, 46); box(0, -150, 640, 60, V.c.main); word("07", 0, 40, 300 * back(k(t, .3, .6)), { fill: V.c.hot, line: V.c.ink, face: "monospace" }); for (const x of [-270, 270]) for (const y of [-80, 160]) disc(x, y, 13, "#8a93a6", V.c.ink, 5); }, { rot: -.06 + Math.sin(t) * .02 }); for (let i = 0; i < 12; i += 1) disc((rnd(i) - .5) * 900, (rnd(i * 3) - .5) * 600, 26 * (1 - k(t, .5, 2.4)) * rnd(i * 5), "#ffffffaa"); },
      past(t) { cover("#1a1a3a"); sheet(0, 0, 820, 640, -.04, () => { box(0, 0, 780, 600, "#fffdf2"); const v = (a, b) => k(t, a, b); const c = (pts, color, w, p) => strokes(pts.slice(0, Math.max(1, Math.ceil(pts.length * p))), color, w), round = (x, y, r) => Array.from({ length: 25 }, (_, i) => [x + Math.cos(i / 24 * TAU) * r + rnd(i) * 7, y + Math.sin(i / 24 * TAU) * r + rnd(i * 3) * 7]); c(round(-150, -110, 74), "#3d6bff", 13, v(.1, .7)); c([[-150, -30], [-150, 130], [-210, 240], [-150, 130], [-90, 240]], "#3d6bff", 13, v(.5, 1)); c(round(150, 10, 52), "#ff5f3c", 13, v(.8, 1.3)); c([[150, 66], [150, 170], [110, 240], [150, 170], [190, 240]], "#ff5f3c", 13, v(1.1, 1.6)); c([[-150, 40], [0, 90], [150, 100]], "#2a2a4a", 11, v(1.5, 2)); c(round(280, -210, 50), "#ffc02e", 13, v(1.8, 2.3)); at(0, -230, () => heart(40 * back(v(2.2, 2.5)), "#ff6a9a")); }); },
      clue(t) { cover("#050c22"); at(sx(-.52), 0, () => { box(0, 0, 220, 660, "#0c1f3f", V.c.cool, 10, 40); const left = 1 - k(t, .3, 3.4) * .7; box(0, 310 - 300 * left, 180, 600 * left, left < .5 ? V.c.hot : V.c.cool, null, 0, 24); word("O₂", 0, -400, 90, {}); }); seq(4, (i, u) => { const v = back(k(t, .5 + i * .35, .8 + i * .35)), odd = i === 3; man(sx(.34) + u * 270, 260, 1.7 * v, odd ? V.c.hot : V.c.paper, { a: odd ? .5 + .4 * Math.sin(t * 7) : 1 }); for (let j = 0; j < 3; j += 1) { const f = (t * .7 + j / 3 + i * .2) % 1; disc(sx(.34) + u * 270 + 30 + f * 60, -70 - f * 90, 9 + f * 20, `rgba(200,235,255,${(1 - f) * .5})`); } cue(.5 + i * .35, "tick"); }); },
      bomb(s, t) { at(0, 0, () => { const b = 1 + Math.sin(t * 16) * .06; glow(0, 0, 460, V.c.hot, 1); spike(0, 0, 190 * b, 12, t * .6, .7, V.c.hot); spike(0, 0, 150 * b, 12, -t * .8, .7, V.c.soft); disc(0, 0, 92, "#fff"); }, { s }); },
      fate(t) { cover("#06030a"); const v = out(k(t, .2, 1.4)); at(0, 0, () => { path("M-560 0Q-460-150-180-150L-60-250H60L40-150H300Q500-110 580 0 500 110 300 150H40L60 250H-60L-180 150Q-460 150-560 0z", "#0e1838", V.c.cool, 9); for (const x of [-330, -130, 70, 270]) strokes([[x, -140], [x, 140]], "#2a4a8a", 6); at(0, 0, () => heart(110 + Math.sin(t * 5) * 14, V.c.hot, V.c.paper, 7)); glow(0, 0, 560 * v, V.c.hot, .9); for (let i = 0; i < 10; i += 1) { const a = i / 10 * TAU; strokes([[Math.cos(a) * 110, Math.sin(a) * 90], [Math.cos(a + .3) * 300 * v, Math.sin(a + .3) * 110 * v], [Math.cos(a) * 540 * v, Math.sin(a) * 130 * v]], V.c.hot, 7); } }, { s: 1.15, rot: -.05 }); },
      dawn(t) { land(0, { near: false }); earth(0, 330 - out(k(t, 0, 2.6)) * 60, 520 + out(k(t, 0, 4)) * 60, t); glow(0, -160, 900, "#bfe4ff", .5); streaks("#ffffff", -1, { n: 12, a: .2 }); },
    },
    dev: {
      vanish(t) { cover("#030806"); halftone("#0f3a24", .25); word("03:00", 0, -290, 210, { fill: V.c.cool, line: "#04200f", face: "monospace", a: t % 1 < .8 || V.still ? 1 : .75 }); const rows = ["$ deploy --force", "user: ?", "building ........ ok", "tests ........... skipped", "uploading ######### 100%", "server restarted"]; rows.forEach((row, i) => { const n = Math.floor(k(t, .3 + i * .42, .65 + i * .42) * row.length); mono(row.slice(0, n), -sx(.72), -110 + i * 86, 54, i === 1 || i === 3 ? V.c.hot : V.c.paper); cue(.3 + i * .42, "key"); }); },
      omen(t) { cover("#050202"); glow(0, 0, 800, V.c.hot, .35); box(0, 0, sx(1.7), 380, "#0c0606", V.c.hot, 8, 14); mono("commit 0000000", -sx(.76), -110, 50, V.c.soft); const text = V.say("이제 내 거|it is mine now|もう私のもの"), n = Math.floor(k(t, .5, 1.7) * text.length); word(text.slice(0, n) + (Math.floor(t * 3) % 2 ? "" : "_"), 0, 50, V.lang ? 130 : 170, { fill: V.c.hot, line: V.c.ink }); for (let i = 0; i < 6; i += 1) cue(.5 + i * .2, "key"); },
      trap(t) { cover("#030806"); halftone("#0f3a24", .25); const n = 6; for (let i = 0; i < n; i += 1) { const a = i / n * TAU + t * .5, b = (i + 1) / n * TAU + t * .5, r = 330, x = Math.cos(a) * r * 1.35, y = Math.sin(a) * r, m = (a + b) / 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(Math.cos(m) * r * 1.6, Math.sin(m) * r * 1.2, Math.cos(b) * r * 1.35, Math.sin(b) * r); ink(null, V.c.hot, 10); at(x, y, () => { box(0, 24, 128, 104, V.c.soft, V.c.ink, 10, 16); g.beginPath(); g.arc(0, -26, 38, Math.PI, 0); ink(null, V.c.ink, 30); ink(null, V.c.soft, 14); disc(0, 18, 14, V.c.ink); box(0, 42, 11, 34, V.c.ink); }, { s: back(k(t, .1 + i * .18, .35 + i * .18)) }); } at(0, 0, () => { g.beginPath(); g.arc(0, 0, 96, t * 4, t * 4 + 4.6); ink(null, V.c.cool, 24); }); cue(1.2, "error"); },
      love(t, step) { box(0, 330, 760, 300, "#12121c", V.c.ink, 12, 24); box(0, 330, 710, 250, "#0a1f19"); glow(0, 260, 760, V.c.soft, .4); mono("// ♥".slice(0, 2) + V.say(" 여기 예쁘다| pretty here| ここ、きれい"), 0, 300, 54, V.c.cool, "center"); if (step > 2) { strokes([[-200, 400], [-60, 400], [0, 370], [60, 400], [200, 400]], V.c.soft, 9); strokes([[-60, 400], [0, 430], [60, 400]], V.c.hot, 9); disc(0, 400, 16, V.c.paper); } },
      item(t) { sheet(0, 0, 900, 560, 0, () => { box(0, 0, 880, 540, "#0a1f19"); for (let i = 0; i < 8; i += 1) { const hit = i === 5, v = k(t, i * .12, i * .12 + .2); if (!v) continue; disc(-380, -220 + i * 62, 13, hit ? V.c.hot : V.c.cool); strokes([[-380, -220 + i * 62], [-380, -220 + Math.max(0, i - 1) * 62]], V.c.cool, 5); mono(hit ? "bug introduced here" : ["fix typo", "update readme", "refactor map", "merge #412", "add tests", "", "init", "first commit"][i], -330, -220 + i * 62, 42, hit ? V.c.hot : V.c.paper); if (hit) box(0, -220 + i * 62, 850 * out(k(t, 1, 1.4)), 58, null, V.c.hot, 7, 10); } }); cue(1, "slash"); },
      past(t) { land(1, { dim: .1 }); man(sx(-.5), 400, 2.4, "#12121c"); man(sx(.5), 400, 2.4, "#ffe6b0", { a: k(t, 1.6, 2.4), line: V.c.ink }); const v = soft(k(t, .4, 1.8)); at(mix(sx(-.36), sx(.36), v), -60 - Math.sin(v * Math.PI) * 220, () => { box(0, 0, 230, 150, V.c.paper, V.c.ink, 10, 8); strokes([[-112, -72], [0, 20], [112, -72]], V.c.ink, 8); disc(0, 22, 22, V.c.hot); }, { rot: Math.sin(t * 3) * .1 }); for (let i = 0; i < 8; i += 1) at(mix(sx(-.36), sx(.36), v * (1 - i * .06)), -60 - Math.sin(v * (1 - i * .06) * Math.PI) * 220, () => disc(0, 0, 8 - i * .8, V.c.soft), { a: .6 }); },
      clue(t) { cover("#040c0a"); halftone("#0f3a24", .2); const y = 40; strokes([[-sx(.9), y], [sx(.9), y]], V.c.cool, 9); for (let i = 0; i < 21; i += 1) box(sx(-.9 + i * .09), y, 5, i % 5 ? 30 : 60, V.c.cool); const v = back(k(t, 1, 1.4)), s = mix(1, 1, 1); at(sx(.18), y, () => { box(0, 0, 92, 240, "#ff5a4a55", V.c.hot, 9, 10); word("0.01s", 0, -190, 110, { fill: V.c.hot, face: "monospace" }); }, { s: v * s }); const scan = mix(-.9, .9, (t * .45) % 1); strokes([[sx(scan), -330], [sx(scan), 330]], V.c.soft, 6); mono("print()", sx(-.62), -150, 64, V.c.paper); strokes([[sx(-.62), -150], [sx(-.62) + 230 * out(k(t, .4, .8)), -150]], V.c.hot, 10); if (t > 1.9) { eye(sx(.18), y, .36 * back(k(t, 1.9, 2.1)), V.c.hot); } },
      bomb(s, t) { at(0, 0, () => { for (let r = 0; r < 5; r += 1) for (let i = 0; i < 5; i += 1) { const on = (r * 5 + i) / 25 < k(t, 0, 2) * 1.2; box((i - 2) * 66, (r - 2) * 66, 58, 58, on ? V.c.hot : "#0f3a24", V.c.ink, 6, 8); } glow(0, 0, 330, V.c.hot, .7); }, { s, rot: Math.sin(t * 22) * .04 }); },
      fate(t) { cover("#060202"); halftone("#3a0e0c", .3); word("root#", 0, -90, 290 * back(k(t, .1, .5)), { fill: V.c.hot, face: "monospace" }); sheet(sx(.3), 220, 380, 270, .08 + Math.sin(t * 2) * .02, () => mono("PW: 1234", 0, 0, 66, V.c.ink, "center"), "#ffe27a"); cue(.2, "error"); },
      dawn(t) { land(1); const n = V.X > 700 ? 11 : 7; for (let r = 0; r < 3; r += 1) for (let i = 0; i < n; i += 1) { const v = back(k(t, .1 + (i + r * 2) * .06, .3 + (i + r * 2) * .06)); at((i - (n - 1) / 2) * sx(.18), -350 + r * 104, () => { disc(0, 0, 40, "#1fae5c", V.c.ink, 7); strokes([[-17, 1], [-4, 15], [19, -14]], "#fff", 10); }, { s: v }); } },
    },
  };
  // 여러 세계가 함께 쓰는 소품
  const inFall = (v, late) => { const f = k(v, late, late + .55); return f * f; };
  const mask = (x, y, s, t, crack) => at(x, y, () => { g.beginPath(); g.moveTo(-104, -96); g.quadraticCurveTo(0, -168, 104, -96); g.quadraticCurveTo(116, 60, 0, 154); g.quadraticCurveTo(-116, 60, -104, -96); g.save(); if (crack) { g.globalAlpha *= 1 - k(crack, .75, 1); } ink("#f2ece0", V.c.ink, 8); path("M-66-22Q-40-46-14-20-40-2-66-22zM14-20Q40-46 66-22 40-2 14-20z", V.c.ink); path("M-34 74Q0 92 34 74", null, V.c.ink, 6); path("M-60 20q8 30 0 56M60 20q-8 30 0 56", null, V.c.main, 6); g.restore(); if (crack) { const lines2 = [[[6, -130], [-14, -70], [18, -30], [-6, 30], [20, 90], [2, 150]], [[-14, -70], [-70, -54], [-100, -20]], [[18, -30], [64, 10], [96, 6]], [[-6, 30], [-54, 66], [-70, 90]]]; for (const one of lines2) strokes(one.slice(0, Math.max(1, Math.ceil(one.length * k(crack, 0, .6)))), V.c.main, 7); shards(0, 0, (crack - .75) * 3, { fill: "#f2ece0", n: 14, far: 330, size: 60 }); } }, { s, rot: Math.sin(t * 1.2) * .05 });
  const note = (t, x, y) => { for (let i = 0; i < 6; i += 1) { const f = (t * .32 + i / 6) % 1; at(x + Math.sin(f * 7 + i) * 90 + (i - 2.5) * 50, y - f * 330, () => { oval(0, 0, 26, 19, V.c.soft, V.c.ink, 6); strokes([[24, -4], [24, -92], [56, -70]], V.c.ink, 10); }, { s: .8 + rnd(i) * .5, a: Math.sin(f * Math.PI), rot: Math.sin(t * 2 + i) * .2 }); } };
  const strawberry = (big) => { path("M0 90Q-100 20-84-44-60-84 0-60 60-84 84-44 100 20 0 90z", "#ff2f4a", V.c.ink, big ? 9 : 12); path("M0-60Q-60-104-76-60-40-50 0-34 40-50 76-60 60-104 0-60z", "#3fbf5a", V.c.ink, 8); for (const [x, y] of [[-36, -10], [0, 6], [36, -10], [-20, 34], [20, 34]]) oval(x, y, 5, 8, "#ffe27a"); };
  const snack = (i) => { if (i === 0) strawberry(0); else if (i === 1) { disc(0, 0, 76, "#d8935a", V.c.ink, 10); disc(0, -8, 62, "#ff8cc6"); disc(0, 0, 24, "#fff1f8", V.c.ink, 9); } else if (i === 2) { path("M-70 80L-54-10H54L70 80z", "#7fd8ff", V.c.ink, 10); path("M-66-6Q-76-60-20-60 0-110 24-60 76-60 66-6z", "#fff", V.c.ink, 10); disc(0, -92, 16, "#ff2f4a", V.c.ink, 7); } else if (i === 3) { path("M-90 60H90V-10H-90z", "#fff1c9", V.c.ink, 10); path("M-90-10H90Q90-60 0-60T-90-10z", "#ff62ab", V.c.ink, 10); } else if (i === 4) { strokes([[0, 30], [0, 100]], "#fff", 14); disc(0, -20, 60, "#a06bff", V.c.ink, 10); path("M-30-20a30 30 0 1 1 30 30", null, "#fff", 9); } else { disc(0, 0, 70, "#c98a4a", V.c.ink, 10); for (const [x, y] of [[-24, -20], [20, -30], [30, 16], [-14, 24]]) disc(x, y, 11, "#5a2f1c"); } };
  const paw = (x, y, s, fill) => at(x, y, () => { oval(0, 24, 52, 42, fill); for (const [a, b] of [[-54, -24], [-20, -52], [20, -52], [54, -24]]) oval(a, b, 18, 23, fill); }, { s });
  const bear = (t) => { for (const x of [-120, 120]) { disc(x, -250, 66, "#c98a5a", V.c.ink, 11); disc(x, -250, 34, "#ffb0c8"); } oval(0, 80, 260, 220, "#c98a5a", V.c.ink, 12); oval(0, 110, 160, 150, "#f2d0a8"); disc(0, -150, 176, "#c98a5a", V.c.ink, 12); for (const x of [-250, 250]) at(x, 40, () => oval(0, 0, 66, 130, "#c98a5a", V.c.ink, 11), { rot: Math.sign(x) * -.7 + Math.sin(t * 2) * .06 }); for (const x of [-150, 150]) { oval(x, 270, 110, 80, "#c98a5a", V.c.ink, 11); paw(x, 262, .8, "#ffb0c8"); } oval(0, -104, 76, 56, "#f2d0a8", V.c.ink, 8); oval(0, -126, 26, 18, V.c.ink); for (const x of [-70, 70]) { disc(x, -170, 22, V.c.ink); disc(x - 7, -178, 7, "#fff"); } path("M-30-86Q0-110 30-86", null, V.c.ink, 8); path("M-110-214L-46-196M110-214L46-196", null, V.c.ink, 11); };
  const grid = (t) => { g.save(); g.globalAlpha *= .4; for (let i = -14; i <= 14; i += 1) strokes([[i * 50, 60], [i * 240, V.Y + 60]], V.c.cool, 3); for (let i = 0; i < 9; i += 1) { const f = ((i + t * .8) % 9) / 9, y = 60 + f * f * (V.Y); strokes([[-V.X - 60, y], [V.X + 60, y]], V.c.cool, 2 + f * 3); } g.restore(); };
  const crown = (s) => at(0, 0, () => { path("M-90 0L-104-92-50-46 0-116 50-46 104-92 90 0z", V.c.soft, V.c.ink, 11); box(0, 6, 186, 28, V.c.hot, V.c.ink, 8, 6); for (const [x, y] of [[-104, -96], [0, -122], [104, -96]]) disc(x, y, 13, V.c.paper, V.c.ink, 6); }, { s });
  const face2 = (i) => { oval(0, 0, 78, 100, ["#e8d8b8", "#c98a6a", "#8a9ab8", "#b84a3a"][i % 4], V.c.ink, 9); const y = -14; for (const x of [-30, 30]) oval(x, y, 15, i % 3 ? 9 : 17, V.c.ink); path(i % 2 ? "M-30 44Q0 70 30 44" : "M-30 56Q0 30 30 56", null, V.c.ink, 9); };
  const torchBig = (x, y) => at(x, y, () => { path("M-26 0L-14 160H14L26 0z", "#5a3a22", V.c.ink, 10); flame(0, 10, 1.6); });
  const sea = (t, y, color, s) => { g.beginPath(); g.moveTo(-V.X - 100, V.Y + 100); for (let x = -V.X - 100; x <= V.X + 100; x += 40) g.lineTo(x, y + Math.sin(x * .006 * (2 - s * .5) + t * 1.8) * 22 * s + Math.sin(x * .017 + t * 2.6) * 9 * s); g.lineTo(V.X + 100, V.Y + 100); g.fillStyle = color; g.fill(); g.save(); g.globalAlpha *= .5; g.beginPath(); for (let x = -V.X - 100; x <= V.X + 100; x += 40) g.lineTo(x, y + 6 + Math.sin(x * .006 * (2 - s * .5) + t * 1.8) * 22 * s + Math.sin(x * .017 + t * 2.6) * 9 * s); ink(null, V.c.soft, 4); g.restore(); };
  const shipBig = (hull, sail, t) => { path("M-330 0Q-310 130-190 150H210Q320 120 370-60L250-10H-190L-250-60z", hull, V.c.ink, 12); for (const [x, h, w] of [[-170, 380, 150], [20, 470, 190], [200, 380, 140]]) { strokes([[x, 0], [x, -h]], V.c.ink, 17); for (const [y, z] of [[-h + 40, .8], [-h + 200, 1]]) path(`M${x - w * z * .6} ${y}H${x + w * z * .6}Q${x + w * z * .75 + Math.sin(t * 2) * 8} ${y + 80} ${x + w * z * .55} ${y + 140}H${x - w * z * .55}Q${x - w * z * .45} ${y + 70} ${x - w * z * .6} ${y}z`, sail, V.c.ink, 9); } seq(5, (i, u) => box(u * 150 + 20, 60, 34, 34, V.c.soft, V.c.ink, 6)); };
  const earth = (x, y, r, t) => at(x, y, () => { glow(0, 0, r * 1.5, "#7fc4ff", .7); g.save(); disc(0, 0, r, "#2f86e8"); g.clip(); const m = V.still ? 0 : t * r * .03; for (const [a, b, w, h, q] of [[-.5, -.3, .5, .34, .3], [.3, .1, .42, .5, -.4], [-.2, .6, .5, .2, .1], [.7, -.5, .3, .22, .5]]) at(a * r + m, b * r, () => { oval(0, 0, w * r, h * r * .7, "#4fbf74"); oval(w * r * .4, h * r * .3, w * r * .5, h * r * .5, "#4fbf74"); }, { rot: q }); g.globalAlpha = .75; for (const [a, b, w] of [[-.3, -.6, .5], [.4, -.1, .5], [-.4, .3, .6], [.2, .7, .4]]) oval(a * r + m * 2, b * r, w * r, r * .05, "#fff"); g.globalAlpha = .3; disc(r * .35, r * .3, r * 1.02, null, "#04102a", r * .5); g.restore(); });

  /* ---------- 액션 ---------- */
  // 세계마다 휘두르는 것이 다르다: 칼, 불꽃, 하트, 광선, 명령어.
  function swing(x0, y0, x1, y1, time, { big = 1, foe: enemy = false } = {}) {
    if (time < 0 || time > .7) return;
    const c = V.c, color = enemy ? c.hot : c.cool, v = k(time, 0, .5), dx = x1 - x0, dy = y1 - y0;
    if (V.world === "horror") for (const i of [-1, 0, 1]) crescent(x0 + i * 70, y0 - i * 40, x1 + i * 70, y1 - i * 40, time - Math.abs(i) * .03, { wide: 30 * big, color: enemy ? c.main : c.soft });
    else if (V.world === "space") { const grow = out(k(v, 0, .3)), thin = 1 - k(v, .35, 1); for (const [w, fill] of [[70, c.ink], [50, color], [22, c.paper]]) strokes([[x0, y0], [x0 + dx * grow, y0 + dy * grow]], fill, Math.max(1, w * big * thin)); }
    else {
      crescent(x0, y0, x1, y1, time, { wide: 58 * big, color: V.world === "pink" ? c.main : V.world === "cyber" ? (enemy ? c.main : c.cool) : color });
      if (V.world === "pink") seq(9, (i, u) => at(x0 + dx * (u + 1) / 2, y0 + dy * (u + 1) / 2 - Math.sin((u + 1) * 1.57) * 120, () => i % 2 ? star(40 * big, c.soft, c.ink, 7) : heart(34 * big, c.hot, c.ink, 7), { s: back(k(v, i * .05, i * .05 + .25)) * (1 - k(v, .6, 1)), rot: i + time * 6 }));
      if (V.world === "dev") word(enemy ? "ERROR" : "kill -9", x0 + dx * .5, y0 + dy * .5, 110 * big, { fill: enemy ? c.hot : c.cool, rot: Math.atan2(dy, Math.abs(dx)) * Math.sign(dx || 1) * .8, a: 1 - k(v, .6, 1), s: back(k(v, 0, .25)), face: "monospace" });
      if (V.world === "cyber") for (let i = 0; i < 7; i += 1) box(x0 + dx * rnd(i), y0 + dy * rnd(i) - 60, 90 * big, 14, i % 2 ? c.cool : c.main);
    }
  }
  // 보스가 던지는 것
  const BULLET = {
    classic: () => umbrella(0, 90, .5, "#0b0f1c", { open: .15, rot: 1.57, line: V.c.hot }), horror: () => { flame(0, 40, .8, V.c.main, V.c.hot); disc(0, 0, 26, V.c.paper); path("M-14-6h8M6-6h8M-8 10Q0 2 8 10", null, V.c.ink, 6); }, pink: () => { disc(0, 0, 50, V.c.hot, V.c.ink, 9); path("M-46-8L-96-40V24zM46-8L96-40V24z", V.c.soft, V.c.ink, 8); disc(-14, -14, 12, "#fff"); },
    cyber: () => { box(0, 0, 170, 20, V.c.main); box(20, 0, 110, 8, "#fff"); glow(0, 0, 130, V.c.main, .7); }, dungeon: () => { glow(0, 0, 170, V.c.hot, .9); disc(0, 0, 44, V.c.hot, V.c.ink, 8); disc(-6, -6, 26, V.c.soft); }, pirate: () => { disc(0, 0, 46, "#23252b", V.c.ink, 8); disc(-14, -16, 11, "#8a93a0"); for (let i = 1; i < 4; i += 1) disc(50 + i * 34, 0, 20 - i * 4, "#c9c2b8"); },
    space: () => { spike(0, 0, 54, 9, 2, .75, "#6a4a3a", V.c.ink, 8); for (let i = 1; i < 5; i += 1) disc(40 + i * 30, 0, 24 - i * 4, i % 2 ? V.c.hot : V.c.soft); }, dev: () => { box(0, 0, 190, 120, "#1a0a0a", V.c.hot, 8, 8); box(0, -46, 190, 28, V.c.hot); strokes([[-20, -6], [20, 34]], V.c.hot, 13); strokes([[20, -6], [-20, 34]], V.c.hot, 13); },
  };
  // 부딪히는 소리 글자. 세계마다 조금씩 다르다.
  const SOUND = { hit: { pink: "뿅!|POP!|ポンッ！", dev: "쾅!|CRASH!|ガシャン！", all: "쾅!|BAM!|ドンッ！" }, cut: { pink: "휘리릭!|TWIRL!|くるっ！", space: "파지직!|ZAP!|ビリッ！", cyber: "지직!|ZZT!|ジジッ！", all: "휙!|SLASH!|ズバッ！" }, show: { pink: "짜잔…|TA-DA…|ジャジャーン…", all: "쿠구궁…|RUMBLE…|ゴゴゴ…" } };
  const shout = (kind, x, y, size, time, rot = -.12) => { if (time < 0 || time > .75) return; word(V.say(SOUND[kind][V.world] || SOUND[kind].all), x, y, size * (V.lang ? .72 : 1), { fill: kind === "show" ? V.c.hot : V.c.soft, rot, s: back(k(time, 0, .14)), a: 1 - k(time, .45, .75) }); };
  const ground = (y = 380) => { const c = PAINT[V.world][MOODS[V.mood]][5]; poly([[-V.X - 80, y], [V.X + 80, y - 14], [V.X + 80, V.Y + 80], [-V.X - 80, V.Y + 80]], c); for (let i = 0; i < 10; i += 1) { const f = ((i / 10 - V.t * 1.9) % 1 + 1) % 1; box((f - .5) * V.X * 2.4, y + 20 + rnd(i) * 80, 220, 5, `${V.c.soft}55`); } };
  // 달리는 몸짓
  const run = (time, hard = 1) => ({ y: V.still ? 0 : -Math.abs(Math.sin(time * 13)) * 26 * hard, rot: V.still ? .08 : .10 + Math.sin(time * 13) * .035 });

  const ACT = {
    /* 등장 */
    // 눈만 스치는 띠 → 아래에서 솟구쳐 착지
    dashIn: (name, way = 1) => (t) => {
      field(V.c.main, V.c.ink, { line: `${V.c.paper}99`, dots: V.c.ink, inner: 520 });
      const v = out(k(t, .55, .95)); cue(.05, "slash"); quake(.95, .3, 20); cue(.95, "boom");
      if (t > .5 || V.still) { streaks(V.c.paper, way, { n: 22, a: .5, rot: -.12 * way }); chr(name, sx(mix(-1.6 * way, .04 * way, v)), mix(60, -40, v), 430, { flip: way < 0, rot: (1 - v) * .35 * way, trail: [130 * (1 - v) + 14, 0, V.c.cool], edge: V.c.paper }); ring(sx(.04 * way), 240, 700, t - .92, .5, V.c.paper, 30); bits(sx(.04 * way), 260, t - .92, 26, 700); }
      if (t < .75) at(0, 0, () => eyes(name, 0, 300, { way, v: k(t, 0, .16) }), { sx: 1, sy: 1 - k(t, .55, .72) });
    },
    // 하늘로 뛰어올라 달을 등지고 멈췄다가 화면으로 내리꽂는다
    leap: (name, mate = "") => (t) => {
      const up = out(k(t, 0, .55)), dive = k(t, 1.05, 1.4), d2 = dive * dive; cue(.02, "slash"); cue(1.1, "slash");
      cover(PAINT[V.world][MOODS[V.mood]][0]); g.save(); g.translate(0, up * 260 - d2 * 200); land(); g.restore(); if (up < 1) streaks(V.c.paper, 1, { n: 26, a: .6, rot: -1.45 }); const c = PAINT[V.world][MOODS[V.mood]][6]; disc(0, -40, 360, c); disc(0, -40, 326, V.c.paper); glow(0, -40, 700, c, .6);
      if (dive > 0) { rays(V.c.ink, { inner: 380 - d2 * 160, n: 80 }); }
      const y = mix(820, -10, up) + (t > .55 ? Math.sin((t - .55) * 2) * -16 : 0) + d2 * 120, size = 230 + d2 * 620;
      if (mate) chr(mate, sx(.24) + d2 * 420, y + 50, size * .92, { flip: true, rot: -.3 + up * .15, trail: [0, (1 - up) * 150 + d2 * 30, V.c.soft], dim: 0 });
      chr(name, mate ? sx(-.14) - d2 * 300 : 0, y, size, { rot: .34 - up * .3 + d2 * .2, trail: [0, (1 - up) * 160 + d2 * 40, V.c.cool], edge: dive ? V.c.paper : null });
      if (up > .9 && !dive) bits(0, 0, t - .55, 22, 520); swing(sx(-1), -420, sx(.9), 430, t - 1.22, { big: 1.4 });
    },
    // 지붕과 길을 달린다. 뒤에서 터지고, 무언가 쫓아온다
    chase: (names, { back: behind = false, way = 1 } = {}) => (t) => {
      zoom(1.05, 1.14); land(MOODS[V.mood], { x: -Math.sin(t * .6) * 1.4 }); streaks(V.c.paper, -way, { n: 22, a: .35 }); ground(330);
      if (behind) { foe(sx(-.8 * way) + Math.sin(t * 3) * 30 + t * 40 * way, -30, 900, { dim: .2, flip: way < 0, rot: .12 * way, trail: [30 * way, 0] }); }
      for (const at0 of [.35, .95, 1.5]) { boom(sx(-.62 * way) + at0 * 90 * way, 170, 190, t - at0, { n: 11 }); cue(at0, "boom"); }
      g.save(); quake(.35, .3, 12); quake(.95, .3, 12);
      names.forEach((name, i) => { const step = run(t + i * .11), x = sx((.30 - i * .42) * way) + Math.sin(t * 2 + i) * 20; chr(name, x, 0 + i * 26 + step.y, 285 - i * 18, { flip: way < 0, rot: step.rot * way, trail: [46, 0, i ? V.c.soft : V.c.cool] }); }); g.restore();
      seq(3, (i) => { const f = ((t * 1.5 + i / 3) % 1); box(mix(V.X + 260, -V.X - 260, f) * way, 0, 90 + i * 50, V.Y * 2.4, V.c.ink); });
    },
    /* 보스 */
    // 땅이 갈라지고 커다란 그림자가 일어선다 → 두 색 화면 → 모습을 드러낸다
    reveal: (time = 0) => (t) => {
      const at1 = .75 + time, shown = t >= at1 || V.still; quake(0, .75, 9); quake(at1, .5, 26); cue(at1, "boom");
      if (!shown) { land(2, { dim: .62 }); g.save(); glow(0, 200, 800, V.rim, .5 * k(t, 0, at1)); foe(0, mix(900, 60, soft(k(t, 0, at1))), 1_080, { sil: "#000" }); for (const w of [-1, 1]) seq(4, (i) => strokes([[w * 40, 420], [w * (200 + i * 90), 380 - i * 20], [w * (330 + i * 160), 430 - i * 40 * k(t, .1, at1)]], V.rim, 5)); g.restore(); bits(0, 380, t * .8, 20, 700); return; }
      field(V.c.evil, V.c.ink, { line: V.c.ink, inner: 480 }); if (V.world !== "pink") streaks(V.rim, 1, { n: 14, a: .35, rot: -1.2 });
      zoom(1.06, 1.18, 0, -60); foe(0, 40, 1_120, { rim: V.world === "pink" ? "#fff" : V.rim }); shout("show", sx(-.56), -250, 150, t - at1, -.2); ring(0, 0, 1_100, t - at1, .7, V.rim, 46); bits(0, 60, t - at1, 34, 900); impact(at1, (c) => foe(0, 40, 1_120, { sil: c }));
    },
    // 화면 쪽으로 덮쳐 오며 내리친다
    foeStrike: (from = 1) => (t) => {
      const v = k(t, .1, .42), hit = .44; quake(hit, .5, 30); cue(.12, "slash"); cue(hit, "boom");
      field(V.c.evil, V.c.ink, { x: sx(.3 * from), y: -120, line: V.c.ink, inner: 300 }); foe(sx(mix(.75, .12, out(v)) * from), mix(-260, 20, v * v), mix(620, 1_500, v * v), { rot: mix(-.35, .12, v) * from, trail: [-60 * from * (1 - v), 50 * (1 - v)] });
      swing(sx(1.1 * from), -460, sx(-.8 * from), 420, t - .3, { big: 1.7, foe: true }); swing(sx(.5 * from), -480, sx(-1.1 * from), 160, t - .4, { big: 1.2, foe: true });
      boom(sx(-.42 * from), 300, 260, t - hit); shout("hit", sx(-.34 * from), -230, 210, t - hit); if (t > hit) for (let i = 0; i < 9; i += 1) { const a = i / 9 * TAU; strokes([[sx(-.42 * from), 330], [sx(-.42 * from) + Math.cos(a) * 200, 330 + Math.sin(a) * 60], [sx(-.42 * from) + Math.cos(a + .2) * 430, 330 + Math.sin(a + .2) * 130]], V.c.ink, 9); }
    },
    // 날아오는 것을 뛰고 숙이고 튕겨 내며 파고든다
    barrage: (name = "h", mate = "") => (t) => {
      zoom(1.03, 1.1); land(2); streaks(V.c.paper, -1, { n: 26, a: .5 }); ground(345); foe(sx(.86), -40, 780, { rot: -.05 });
      const go = out(k(t, 0, 1.7)), x = sx(mix(-.86, .08, go)), hop = Math.sin(clamp((t - .25) / .5) * Math.PI) * 190, duck = Math.sin(clamp((t - .85) / .35) * Math.PI);
      if (mate) chr(mate, x - 240, 40 + run(t).y, 250, { rot: .12, trail: [44, 0, V.c.soft] });
      chr(name, x, 10 - hop + duck * 90 + run(t).y * .4, 285, { rot: .14 + duck * .5 - hop * .001, sy: 1 - duck * .16, trail: [54, -hop * .1, V.c.cool] });
      for (let i = 0; i < 9; i += 1) { const f = k(t, .05 + i * .15, .75 + i * .15); if (f <= 0 || f >= 1) continue; const y0 = [140, -90, 40, -190, 120, -30, 170, -130, 20][i]; at(mix(sx(.8), sx(-1.3), f), mix(-80, y0, f), () => BULLET[V.world](), { rot: V.world === "classic" || V.world === "cyber" ? 0 : t * 4 * (i % 2 ? 1 : -1), s: 1.15 }); }
      for (const [when, y] of [[.62, -120], [1.12, 60], [1.42, -60]]) { swing(x - 60, y + 210, x + 280, y - 210, t - when, { big: .7 }); boom(x + 190, y, 92, t - when - .05, { n: 9 }); cue(when, "slash"); }
    },
    // 잔상을 남기며 세 번 피한다
    dodge: (name = "h") => (t) => {
      field(V.c.ink, PAINT[V.world][2][1], { line: `${V.c.paper}55`, inner: 560 }); streaks(V.c.hot, -1, { n: 14, a: .4, rot: .2 });
      const steps = [[-.05, 0, 0], [-.42, 60, -.34], [.30, -110, .30], [-.10, 0, -.05]], i = Math.min(2, Math.floor(t / .38)), v = out(k(t - i * .38, 0, .2)), a = steps[i], b = steps[i + 1];
      foe(sx(.72), -30, 760, { dim: .35, rot: Math.sin(t * 8) * .05 });
      for (let j = 3; j; j -= 1) { const back2 = clamp(v - j * .2); chr(name, sx(mix(a[0], b[0], back2)), mix(a[1], b[1], back2), 330, { sil: j % 2 ? V.c.cool : V.c.main, a: .3 * (1 - v) + .1, rot: mix(a[2], b[2], back2) }); }
      chr(name, sx(mix(a[0], b[0], v)), mix(a[1], b[1], v), 330, { rot: mix(a[2], b[2], v), edge: V.c.paper });
      swing(sx(1), -330, sx(-.2), 380, t - .08, { big: 1.1, foe: true }); swing(sx(-1), 300, sx(.9), -40, t - .46, { big: 1.1, foe: true }); swing(sx(.2), -470, sx(-.2), 460, t - .84, { big: 1.2, foe: true }); for (const w of [.08, .46, .84]) cue(w, "slash");
    },
    // 자리를 바꿔 가며 눈으로 좇기 힘들게 부딪친다
    flurry: (name = "h", mate = "") => (t) => {
      const spots = [[-.5, 150], [.45, -160], [-.1, -220], [.5, 170], [-.55, -90], [.05, 40], [.05, 40]], beat = .26, i = Math.min(5, Math.floor(t / beat)), v = out(k(t - i * beat, 0, .15)), here = spots[i], prev = spots[Math.max(0, i - 1)], x = sx(mix(prev[0], here[0], v)), y = mix(prev[1], here[1], v), side = i % 2 ? 1 : -1, who = mate && i % 2 ? mate : name;
      field(PAINT[V.world][2][1], V.c.ink, { x, y, line: i % 2 ? V.c.ink : `${V.c.paper}44`, inner: 330 }); streaks(i % 2 ? V.c.cool : V.c.hot, side, { n: 24, a: .55, rot: (rnd(i * 3) - .5) * .9 }); g.save(); quake(i * beat + .1, .16, 18);
      const px = sx(here[0] - prev[0]) * (1 - v) * .22, py = (here[1] - prev[1]) * (1 - v) * .22;
      for (let j = 0; j < i; j += 1) if (t - j * beat < .8) { const [a, b] = spots[j]; star2(sx(a), b, 90 * (1 - (t - j * beat) / .8)); }
      foe(x - side * 210, y - 10, 620, { rot: side * .16, flip: side > 0, trail: [px, py] }); chr(who, x + side * 170, y + 10, 230, { flip: side > 0, rot: -side * .24, trail: [side > 0 ? -px : px, py, V.c.cool], edge: V.c.paper });
      swing(x + side * 330, y - 260, x - side * 200, y + 230, t - i * beat - .07, { big: .8 }); boom(x, y, 120, t - i * beat - .1, { n: 10 }); g.restore();
      for (let j = 0; j < 6; j += 1) cue(j * beat + .1, j % 2 ? "slash" : "boom");
      impact(5 * beat + .1, (c) => { foe(x - side * 210, y - 10, 620, { sil: c, rot: side * .16, flip: side > 0 }); chr(who, x + side * 170, y + 10, 230, { sil: c, flip: side > 0, rot: -side * .24 }); }, V.c.soft);
    },
    // 스쳐 지나가고, 고요해지고, 뒤에서 터진다
    finisher: (name = "h", { big = false, trap = false, mate = "" } = {}) => (t) => {
      const cut = .5, still = .66, burst = 1.35; cue(cut, "slash"); cue(burst, "boom");
      if (t < cut) { field(V.c.main, V.c.ink, { line: V.c.ink, inner: 470 }); if (trap) at(0, 0, () => PROP[V.world].trap(9), { a: .35 }); foe(sx(.52), -10, 820, { rot: .04 }); const v = k(t, .1, .34); if (mate) chr(mate, sx(-.78), 110, 300, { rot: .10 + v * .12 }); chr(name, sx(-.44) - v * 60, 60 + v * 40, 360, { rot: .10 + v * .16, sy: 1 - v * .06, edge: V.c.paper }); glow(sx(-.3), 40, 420 * v, V.c.cool, .9); rays(`${V.c.cool}aa`, { x: sx(-.3), y: 40, inner: 300, n: 40 }); return; }
      if (t < still) { const v = k(t, cut, still); cover(V.c.paper); rays(V.c.ink, { inner: 420, n: 70 }); foe(sx(.1), 0, 820, { sil: V.c.ink }); for (let i = 7; i; i -= 1) chr(name, sx(mix(-1, 1.3, clamp(v - i * .05))), 30, 340, { sil: i % 2 ? V.c.main : V.c.ink, a: .5, rot: .25 }); chr(name, sx(mix(-1, 1.3, v)), 30, 340, { sil: V.c.ink, rot: .25 }); return; }
      if (t < burst) { const v = k(t, still, burst); field("#ffffff", V.c.soft); foe(sx(-.34), 0, 780, { sil: V.c.ink, rot: -.04 * v }); chr(name, sx(.52), 60, 330, { sil: V.c.ink, flip: false }); if (mate) chr(mate, sx(.86), 90, 300, { sil: V.c.ink, flip: true }); strokes([[mix(sx(-1.6), sx(-1.4), v), 250], [sx(1.6), -210]], V.c.hot, 15 * (1 - v) + 3); bits(sx(.1), 0, (t - still) * .4, 16, 700, undefined, [V.c.ink, V.c.hot]); return; }
      const b = t - burst; g.save(); quake(burst, .6, big ? 44 : 30); land(big ? 1 : 2); field(V.c.hot, V.c.ink, { x: sx(-.3), line: V.c.soft, inner: 380 }); boom(sx(-.3), -10, big ? 560 : 400, b, { n: 16 }); shards(sx(-.3), 0, b, { fill: V.world === "pink" ? V.c.soft : V.c.paper, n: big ? 40 : 26, far: 1_200, size: 130 }); foe(sx(-.3) - b * 160, -b * 140, 720, { sil: V.c.ink, rot: -b * .5, a: 1 - k(b, .1, .5) }); shout("hit", sx(-.36), -230, big ? 280 : 220, b); g.restore();
      if (mate) chr(mate, sx(.86), 70, 330, { flip: true, edge: V.c.paper }); chr(name, sx(.46), 50, 420, { edge: V.c.paper, rot: -.03 });
    },
    // 둘이 엇갈려 베어 X 자로 끝낸다
    cross: (one = "h", two = "f") => (t) => {
      const hit = .62; cue(.3, "slash"); cue(.42, "slash"); cue(hit, "boom");
      if (t < hit) { field(V.c.main, V.c.ink, { line: V.c.ink, inner: 360 }); for (const w of [-1, 1]) foe(w * 190, 0, 640, { flip: w > 0, rot: w * .06 }); const v = k(t, .2, .52), e = v * v; chr(one, sx(mix(-1.3, 1.3, e)), mix(260, -260, e), 320, { rot: -.3, trail: [90, -40, V.c.cool] }); chr(two, sx(mix(1.3, -1.3, e)), mix(260, -260, e), 320, { flip: true, rot: .3, trail: [90, -40, V.c.soft] }); swing(sx(-1.1), 430, sx(1.1), -430, t - .3, { big: 1.8 }); swing(sx(1.1), 430, sx(-1.1), -430, t - .4, { big: 1.8 }); return; }
      const b = t - hit; g.save(); quake(hit, .7, 44); field(V.c.soft, V.c.main, { line: V.c.paper, inner: 420 }); boom(0, -20, 560, b, { n: 18 }); shards(0, 0, b, { n: 40, far: 1_300, size: 130, fill: V.c.paper }); for (const w of [-1, 1]) foe(w * (190 + b * 500), -b * 160, 620, { sil: V.c.ink, rot: w * b, flip: w > 0, a: 1 - k(b, .1, .5) }); shout("hit", 0, -250, 280, b); g.restore();
      const v = back(k(t, 1.15, 1.45)); if (v) { chr(one, sx(-.24), mix(700, 40, v), 370, { rot: -.05, edge: V.c.paper }); chr(two, sx(.28), mix(760, 66, v), 350, { flip: true, rot: .05, edge: V.c.paper }); ring(0, 330, 900, t - 1.35, .5, V.c.paper, 30); } impact(hit, (c) => { for (const w of [-1, 1]) foe(w * 190, 0, 640, { flip: w > 0, sil: c }); }, V.c.paper);
    },
    /* 암살과 심판 */
    // 어둠 속에서 등 뒤로 다가와 한 명을 쓰러뜨린다. 피 대신 그 세계의 조각이 흩어진다.
    kill: (name = "a") => (t) => {
      const hit = .95, fall = 1.35; cue(.35, "tick"); cue(hit, "slash"); quake(hit, .3, 26);
      if (t < hit || V.still) { land(MOODS[V.mood], { dim: .72 }); glow(0, 60, 460, V.c.soft, .5); const v = k(t, .3, .8); foe(0, mix(-20, -70, v), 1_120, { sil: "#000", a: v }); for (const x of [-70, 70]) at(x, -330, () => { path("M-46 0Q0-30 46 0 0 22-46 0z", V.c.hot); glow(0, 0, 150, V.c.hot, .8); }, { sx: 1, sy: k(t, .4, .6) || .01, a: v }); chr(name, 0, 90, 330, { dim: .15 + v * .35, rot: -v * .05 }); return; }
      if (t < fall) { cover(V.c.hot); rays(V.c.ink, { inner: 460, n: 70 }); foe(0, -70, 1_120, { sil: V.c.ink }); chr(name, 0, 90, 330, { sil: V.c.paper, rot: .06 }); swing(sx(.9), -430, sx(-.8), 400, .12 + (t - hit) * .3, { big: 2, foe: true }); return; }
      const b = t - fall, v = k(b, 0, 1.5), e = soft(v); cover("#04050a"); glow(0, 200, 760, V.c.hot, .4 * (1 - v * .6)); foe(sx(.5), -60, 1_000, { sil: "#000", a: .8 * (1 - v) }); chr(name, mix(0, -70, e), mix(60, 250, e), 330, { rot: mix(0, -1.25, e), edge: V.rim, dim: .45 + e * .4, trail: [0, 30 * (1 - e), V.c.cool] }); bits(0, 60, b * .7, 34, 700); chr("h", sx(mix(-1.5, -.62, out(k(b, .5, 1)))), 60, 340, { rot: .16, trail: [80 * (1 - k(b, .5, 1)), 0, V.c.cool], a: k(b, .45, .5) }); cue(fall + .9, "boom");
    },
    // 조각으로 흩어져 사람들 틈에 섞인다. 다섯 가운데 하나가 보스다
    crowd: () => (t) => {
      land(MOODS[V.mood], { dim: .25 }); const v = k(t, 0, .8), n = 5, hide = 3; if (v < 1) foe(sx(mix(.1, (hide / (n - 1) * 2 - 1) * .8, v)), mix(-20, 60, v), mix(900, 500, v), { a: 1 - v, trail: [40, -20] });
      if (t < 1) for (let i = 0; i < 40; i += 1) { const u = (hide / (n - 1) * 2 - 1) * .8, f = k(v, rnd(i) * .4, .5 + rnd(i) * .5); at(mix((rnd(i * 3) - .5) * 700, sx(u), f), mix((rnd(i * 7) - .5) * 700, 80, f), () => bit(BIT[V.world], 10 + rnd(i) * 14, i % 2 ? V.c.ink : V.c.hot), { a: 1 - k(f, .85, 1), rot: i + t * 5 }); }
      ground(360); seq(n, (i, u) => { const x = sx(u * .8), up = back(k(t, .35 + i * .06, .65 + i * .06)); other(i, x, mix(560, 90 + (i % 2) * 24, up), 250); if (i === hide) { const o = k(t, 1, 1.12) * (1 - k(t, 1.4, 1.55)); for (const e of [-34, 34]) at(x + e, 146, () => { path("M-22 0Q0-15 22 0 0 11-22 0z", V.c.hot); glow(0, 0, 90, V.c.hot, .9); }, { sx: 1, sy: o || .01, a: o }); } word("?", x, -170 + Math.sin(t * 4 + i) * 12, 150, { fill: V.c.soft, s: back(k(t, 1.45 + i * .07, 1.7 + i * .07)) }); }); cue(.1, "slash"); cue(1.45, "boom");
      chr("h", sx(-.94), 210, 420, { sil: "#05060a", rot: .04 });
    },
    // 표가 날아와 한 사람에게 쌓인다
    ballots: () => (t) => {
      const n = 5, pick = 2, spot = k(t, 1.5, 1.9); land(2, { dim: .35 + spot * .3 }); ground(360);
      if (spot) { g.save(); g.globalAlpha *= spot * .85; poly([[-50, -V.Y - 60], [50, -V.Y - 60], [330, V.Y + 60], [-330, V.Y + 60]], "#fff4cf"); g.restore(); }
      seq(n, (i, u) => { const x = sx(u * .84); if (i === pick) { if (V.cast.s) chr("s", x, 40, 270 + spot * 90, { dim: .15 * (1 - spot) }); else other(2, x, 90, 270); } else other(i, x, 100 + spot * 40, 230, { a: 1 - spot * .7 }); });
      for (let i = 0; i < 11; i += 1) { const to = i < 2 ? 0 : i < 4 ? 3 : pick, slot = i < 2 ? i : i < 4 ? i - 2 : i - 4, u = to / (n - 1) * 2 - 1, f = out(k(t, .1 + i * .11, .5 + i * .11)); if (f) sheet(mix((rnd(i) - .5) * V.X * 1.6, sx(u * .84) + (slot % 4 - 1.5) * 62, f), mix(700, -270 - Math.floor(slot / 4) * 84 + (to === pick ? -30 : 30), f), 74, 92, (1 - f) * 3 + (rnd(i) - .5) * .3, () => { strokes([[-17, -17], [17, 17]], V.c.hot, 11); strokes([[17, -17], [-17, 17]], V.c.hot, 11); }); cue(.5 + i * .11, "tick"); }
      cue(1.6, "gavel"); quake(1.6, .3, 14);
    },
    // 웃던 얼굴에 금이 가고, 깨진 자리에서 보스가 나온다
    unmask: () => (t) => {
      const hit = 1.15; if (t < hit && !V.still) { const v = k(t, .2, hit); field("#fff4cf", V.c.evil, { line: `${V.c.ink}55`, inner: 520 }); zoom(1, 1); at(0, 0, () => { if (V.cast.s) chr("s", 0, 10, 560, { shiver: v * 5 }); else other(2, 0, 10, 560); }, { s: 1 + v * .12 }); const web = [[[0, -60], [70, -190], [40, -330], [130, -460]], [[0, -60], [-120, -120], [-210, -250], [-380, -300]], [[0, -60], [150, 10], [260, -30], [430, 60]], [[0, -60], [-60, 90], [-190, 180], [-230, 420]], [[0, -60], [80, 140], [60, 270], [170, 440]]]; web.forEach((one, i) => { const p = k(v, i * .14, i * .14 + .35); if (p) { strokes(one.slice(0, Math.max(2, Math.ceil(one.length * p))), V.c.ink, 17); strokes(one.slice(0, Math.max(2, Math.ceil(one.length * p))), V.c.hot, 8); } cue(.25 + i * .15, "tick"); }); return; }
      const b = t - hit; quake(hit, .6, 34); cue(hit, "boom"); field(V.c.evil, V.c.ink, { line: V.c.ink, inner: 460 }); foe(0, 20, mix(900, 1_150, out(k(b, 0, .4)))); shards(0, 0, b, { n: 36, far: 1_300, size: 150, fill: "#fff4cf" }); ring(0, 0, 1_100, b, .7, V.rim, 46); impact(hit, (c) => foe(0, 20, 900, { sil: c }), V.c.soft);
    },
    judge: () => (t) => { SENTENCE[V.world](t); },
    // 벌 대신 용서. 친구가 다가가 안아 주고, 보스는 빛 조각이 되어 떠난다
    mercy: () => (t) => {
      land(1); const v = out(k(t, .1, .8)), go = soft(k(t, 1.5, 3)); glow(sx(.16), -20, 900, "#fff4d8", .5 + go * .35); foe(sx(.26), 0 - go * 120, 820, { rim: "#fff4d8", a: 1 - go });
      for (let i = 0; i < 44; i += 1) { const f = k(go, rnd(i) * .5, .5 + rnd(i) * .5); if (f) at(sx(.26) + (rnd(i * 3) - .5) * 520, (rnd(i * 7) - .5) * 640 - f * 520, () => bit(i % 3 ? BIT[V.world] : "heart", 11 + rnd(i) * 15, i % 2 ? V.c.soft : V.c.paper), { a: Math.sin(f * Math.PI), rot: i + t * 2 }); }
      chr("f", sx(mix(-1.4, .02, v)), 70, 380, { rot: .08, trail: [70 * (1 - v), 0, V.c.soft], edge: V.c.paper }); chr("h", sx(-.62), 120, 330, { a: k(t, .4, .7) }); dust(LOOKS[V.world].dust[1], 1.8); cue(.5, "skill");
    },
    /* 함께 */
    // 등을 맞대고 돌면서 사방을 겨눈다
    backs: (one = "h", two = "f") => (t) => {
      land(MOODS[V.mood], { dim: .5 }); const spin = V.still ? .3 : Math.sin(t * 1.5) * .5, c = Math.cos(spin * 1.4); rays(`${V.c.soft}44`, { inner: 460, n: 36 });
      seq(6, (i, u) => { const v = k(t, .1 + i * .08, .3 + i * .08), x = u * V.X * .92, y = -120 + Math.abs(u) * 130; for (const w of [-28, 28]) at(x + w, y, () => path("M-22 0Q0-15 22 0 0 11-22 0z", V.rim), { sx: 1, sy: v || .01 }); glow(x, y, 120, V.rim, .5 * v); });
      glow(0, 60, 640, V.c.soft, .6); chr(two, 110 * c, 40, 340, { flip: false, rot: .05, edge: V.c.paper }); chr(one, -110 * c, 30, 350, { flip: true, rot: -.05, edge: V.c.paper }); swing(sx(-1), 300, sx(.9), 160, t - .7, { big: 1 }); swing(sx(1), -300, sx(-.9), 240, t - 1, { big: 1 }); cue(.7, "slash"); cue(1, "slash");
      for (const [w, x] of [[.8, -.7], [1.1, .7]]) boom(sx(x), 20, 150, t - w, { n: 10 });
    },
    // 불이 하나씩 꺼지고 손전등만 한 빛만 남는다
    blackout: () => (t) => {
      land(MOODS[V.mood]); const n = 7; for (let i = 0; i < n; i += 1) { const w = V.X * 2 / n + 4, v = k(t, .15 + i * .14, .2 + i * .14); g.globalAlpha = v * .93; box(V.X - w * (i + .5) + 2, 0, w, V.Y * 2.2, "#020305"); g.globalAlpha = 1; cue(.15 + i * .14, "tick"); }
      const v = out(k(t, .9, 1.3)); glow(0, 20, 560, V.c.soft, .75 * v); chr("h", sx(mix(-.6, -.16, v)), 30, 360, { shiver: 1, rot: .03 }); chr("f", sx(mix(.9, .17, v)), 46, 350, { flip: true, shiver: 2, rot: -.05, trail: [60 * (1 - v), 0, V.c.soft] });
      if (t > 1.5) for (let i = 0; i < 9; i += 1) { const x = (rnd(i) - .5) * V.X * 1.9, y = (rnd(i * 3) - .5) * 700, o = k(t, 1.5 + i * .07, 1.6 + i * .07); if (Math.abs(x) > 330) for (const w of [-22, 22]) at(x + w, y, () => path("M-17 0Q0-12 17 0 0 9-17 0z", V.rim), { sx: 1, sy: o || .01 }); }
    },
    trio: (lit = 2) => (t) => {
      const c = V.c, w = V.X * 2 / 3 + 120; cue(.1, "slash"); cue(.5, "boom"); cover(c.ink);
      [["f", c.soft, .16], ["h", c.main, 0], ["a", c.cool, .3]].forEach(([name, fill, late], i) => { const v = k(t, late, late + .26), x = (i - 1) * V.X * .68; panel([[x - w / 2 + 70, -V.Y - 60], [x + w / 2 + 70, -V.Y - 60], [x + w / 2 - 70, V.Y + 60], [x - w / 2 - 70, V.Y + 60]], v, [0, i % 2 ? -1_300 : 1_300], () => { cover(fill); halftone(c.paper, .3); streaks(c.paper, 1, { n: 20, a: .35, rot: -1.4 }); chr(name, x + (i - 1) * -8 + Math.sin(t + i) * 8, 0 + (i === 1 ? -20 : 20), i === 1 ? 420 : 370, { flip: i === 2, rot: (1 - out(v)) * .2 }); }); });
      if (lit > 1) { ring(0, 0, 1_200, t - .5, .6, c.paper, 40); bits(0, 0, t - .5, 34, 1_000); }
    },
    // 앞뒤에서 두 그림자가 덮치고, 셋이 흩어져 피한다
    ambush: () => (t) => {
      const hit = .62; field(PAINT[V.world][2][1], V.c.ink, { line: V.c.ink, inner: 520 }); quake(hit, .5, 30); cue(.3, "slash"); cue(hit, "boom"); const v = k(t, .2, hit), e = v * v, away = out(k(t, .5, .8));
      ["f", "h", "a"].forEach((name, i) => { const u = i - 1; chr(name, sx(u * mix(.2, .74, away)), 60 - Math.sin(away * Math.PI) * 260 * (i === 1 ? 1.2 : .6), 270, { flip: i === 2, rot: u * away * .3, trail: [i === 1 ? 0 : 60 * (1 - away), i === 1 ? 50 * (1 - away) : 0, V.c.cool] }); });
      for (const w of [-1, 1]) foe(sx(w * mix(1.5, .20, e)), mix(-200, 30, e), 760, { flip: w > 0, rot: -w * .18, trail: [w * 60 * (1 - v), 0] }); swing(sx(-1), -400, sx(.4), 380, t - hit + .08, { big: 1.3, foe: true }); swing(sx(1), -400, sx(-.4), 380, t - hit + .04, { big: 1.3, foe: true }); boom(0, 220, 300, t - hit, { n: 14 }); shout("hit", 0, -260, 210, t - hit);
    },
    /* 위기 */
    // 셋을 세는 동안 커지는 위험, 마지막에 날아온다
    countdown: () => (t) => {
      const n = Math.min(3, Math.floor(t / .62)); field(n % 2 ? V.c.ink : PAINT[V.world][2][1], V.c.ink, { line: `${V.c.hot}88`, inner: 460 }); quake(n * .62, .2, 10 + n * 6); foe(sx(.1), -40, 1_000, { dim: .15 }); const throwing = k(t, 1.9, 2.4), e = throwing * throwing;
      at(sx(mix(-.36, 0, e)), mix(210, 20, e), () => PROP[V.world].bomb(1, t), { s: .9 + n * .12 + e * 2.4, rot: e * 2 }); if (n < 3 && !["cyber", "pink"].includes(V.world)) word(String(3 - n), sx(.56), -190, 300, { fill: V.c.hot, s: back(k(t - n * .62, 0, .16)) }); for (let i = 0; i < 3; i += 1) cue(i * .62, "tick"); cue(1.95, "slash");
    },
    // 친구가 날아들어 대신 막는다
    shield: () => (t) => {
      const fly = out(k(t, .1, .5)), hit = .62; quake(hit, .9, 46); cue(.1, "slash"); cue(hit, "boom");
      if (t < hit || V.still) { field(V.c.soft, V.c.hot, { x: sx(.6), line: V.c.ink, inner: 420 }); chr("h", sx(-.52), 60, 330, { rot: -.12, dim: .15 }); chr("f", sx(mix(-1.5, .06, fly)), mix(-240, 10, fly), 390, { rot: mix(-.5, .06, fly), flip: false, trail: [110 * (1 - fly) + 10, 40 * (1 - fly), V.c.paper], edge: V.c.paper }); at(sx(mix(1.5, .5, k(t, 0, hit))), 0, () => PROP[V.world].bomb(1, t), { rot: t * 6, s: 1.1 }); return; }
      const b = t - hit; if (b < .9) { field("#ffffff", V.c.hot, { x: sx(.3), line: V.c.ink, inner: 330 + b * 300 }); boom(sx(.34), 0, 620, b * .55, { n: 18 }); chr("f", sx(.02) - b * 130, 0 - b * 50, 390, { sil: V.c.ink, rot: -.1 - b * .25 }); chr("h", sx(-.52) - b * 60, 60, 330, { sil: V.c.ink, rot: -.1 }); shout("hit", sx(.4), -240, 290, b); return; }
      const f = b - .9; cover(V.c.ink); glow(0, 0, 900, V.c.hot, .35); chr("f", mix(0, -40, f), mix(-260, 60, out(k(f, 0, 1.2))), 360, { rot: mix(-.4, -1.2, out(k(f, 0, 1.2))), trail: [0, 40, V.c.cool] }); bits(0, 0, f * .7, 40, 900); dust("ember", 2);
    },
    // 쓰러지는 친구를 미끄러져 받아 낸다
    hold: () => (t) => {
      land(1, { dim: .35 }); glow(0, 120, 760, V.c.soft, .55); const v = out(k(t, 0, .45)); streaks(V.c.paper, 1, { n: 14, a: .5 * (1 - v) }); chr("h", sx(mix(-1.3, -.13, v)), -30, 390, { rot: .10, trail: [90 * (1 - v), 0, V.c.cool] }); chr("f", sx(mix(.5, .15, v)), mix(-60, 150, v), 350, { flip: true, rot: mix(-.2, -.62, v) }); bits(sx(.1), 300, t - .4, 20, 480); ring(0, 350, 620, t - .4, .5); dust(LOOKS[V.world].dust[0], 1.2); cue(.4, "boom");
    },
    smile: () => (t) => { field(V.c.soft, V.c.main, { dots: V.c.paper }); glow(0, 0, 900, "#ffffff", .5); zoom(1, 1.12, 0, -40); chr("f", 0, 10, 640, { rot: -.12 + Math.sin(t) * .01 }); dust(LOOKS[V.world].dust[1], 1.6); },
    // 기운을 두르고 일어선다
    rise: (name = "h") => (t) => {
      const v = out(k(t, .1, .7)); quake(.1, 1.2, 9); cue(.2, "boom"); field(V.c.hot, V.c.ink, { line: V.c.ink, inner: 480 }); for (let i = 0; i < 16; i += 1) { const u = i / 15 * 2 - 1, f = (t * 1.5 + rnd(i)) % 1; poly([[u * 420 - 40, 460], [u * 420 + Math.sin(t * 9 + i) * 30, 460 - (500 + rnd(i) * 420) * f * v], [u * 420 + 40, 460]], i % 2 ? `${V.c.soft}bb` : `${V.c.cool}99`); }
      chr(name, 0, mix(360, -30, v), mix(300, 440, v), { edge: V.c.paper, rot: Math.sin(t * 2) * .01 }); for (let i = 0; i < 14; i += 1) at((rnd(i) - .5) * 1_300, 420 - ((t * 420 + rnd(i * 3) * 900) % 900), () => poly([[-20, -14], [22, -6], [4, 24]], V.c.ink), { rot: t * 2 + i }); if (t > .9) eyes(name, -290, 150, { v: k(t, .9, 1.05), tilt: 0, fill: V.c.main });
    },
    /* 추리와 반전 */
    prop: (name) => (t) => PROP[V.world][name](t),
    // 물건이 느리게 떠오르고, 보스의 칼이 그 앞에서 멈춘다
    stopped: () => (t) => {
      const cut = .5; if (t < cut) { field(V.c.evil, V.c.ink, { line: V.c.ink, inner: 300 }); foe(sx(mix(1.2, .34, out(k(t, 0, .4)))), -40, 1_000, { rot: -.12, trail: [-70, 0] }); chr("h", sx(-.52), 60, 340, { rot: -.12 }); swing(sx(1), -430, sx(-.3), 260, t - .22, { big: 1.7, foe: true }); cue(.22, "slash"); return; }
      const b = t - cut; field("#e9e4da", "#8a8496", {}); rays("#ffffffaa", { inner: 520, n: 40 }); foe(sx(.66), -30, 940, { dim: .45 }); chr("h", sx(-.74), 70, 330, { dim: .35, rot: -.1 }); zoom(1, 1.08); at(0, mix(260, 10, out(k(b, 0, .6))), () => PROP[V.world].item(b), { s: .62 * back(k(b, 0, .4)), rot: Math.sin(b * 1.6) * .06 }); dust("mote", 1.4); cue(cut, "tick");
    },
    item: () => (t) => { field(V.c.soft, V.c.ink, { dots: V.c.ink }); rays(`${V.c.paper}66`, { inner: 470, n: 44 }); chr("h", sx(-.72), 60, 380, { dim: .1 }); at(sx(.24), 0, () => PROP[V.world].item(t + .6), { s: .95 }); },
    loom: () => (t) => { field(V.c.evil, V.c.ink, { line: V.c.ink, inner: 430 }); zoom(1.02, 1.3, 0, -140); foe(0, 90, 1_350); chr("h", sx(-.7), 330, 210, { sil: V.c.ink }); dust(LOOKS[V.world].dust[2]); },
    // 화면이 유리처럼 깨지고 둘이 마주 선다
    shatter: (left = "h") => (t) => {
      const at1 = .28; if (t < at1) { cover(V.c.paper); chr(left, 0, 0, 760, {}); return; } const b = t - at1; quake(at1, .5, 30); cue(at1, "boom"); field(PAINT[V.world][2][1], V.c.ink, { line: `${V.c.paper}33`, inner: 640 }); poly([[-V.X - 60, -V.Y - 60], [90, -V.Y - 60], [-90, V.Y + 60], [-V.X - 60, V.Y + 60]], V.c.cool); halftone(V.c.ink, .2); foe(sx(.5), -10, 1_050); chr(left, sx(-.46), 0, 470, { shiver: b < .5 ? 4 : 1 }); strokes([[90, -V.Y - 60], [-90, V.Y + 60]], V.c.paper, 16); shards(0, 0, b, { n: 34, far: 1_400, size: 170, fill: "#ffffffcc" });
    },
    // 의심받는 친구: 빛이 좁아지고 그림자가 길어진다
    cornered: (name = "f") => (t) => { cover("#07080c"); g.save(); g.beginPath(); const w = mix(620, 260, out(k(t, 0, .8))); g.moveTo(-60, -V.Y - 60); g.lineTo(60, -V.Y - 60); g.lineTo(w, V.Y + 60); g.lineTo(-w, V.Y + 60); g.closePath(); g.fillStyle = "#f6edcf"; g.globalAlpha = .9; g.fill(); g.restore(); oval(0, 420, w * 1.05, 70, "#fff6d8"); chr(name, 0, 30, 400, { shiver: 1.4 }); seq(6, (i, u) => { const v = back(k(t, .3 + i * .09, .5 + i * .09)); at(Math.sign(u) * (.36 + Math.abs(u) * .52) * V.X, 60 - Math.abs(u) * -90, () => path("M-20-30H60L60-70 150 0 60 70 60 30H-20z", V.c.hot, V.c.ink, 9), { s: v * 1.3, rot: u < 0 ? 0 : Math.PI }); }); cue(.3, "slash"); },
    // 단서 세 칸이 연달아 꽂히고, 친구 뒤의 그림자를 가리킨다
    deduce: () => (t) => {
      const c = V.c, w = V.X * 2 / 3; if (t < 1.15) { cover(c.ink); [["clue", c.cool], ["f", c.soft], ["h", c.main]].forEach(([name, fill], i) => { const v = k(t, i * .28, i * .28 + .16), x = (i - 1) * w; panel([[x - w / 2 + 50, -V.Y - 60], [x + w / 2 + 50, -V.Y - 60], [x + w / 2 - 50, V.Y + 60], [x - w / 2 - 50, V.Y + 60]], v, [0, i % 2 ? 1_100 : -1_100], () => { cover(fill); rays(`${c.ink}66`, { x, inner: 300 }); if (name === "clue") at(x, 0, () => PROP[V.world].clue(9), { s: .6 }); else chr(name, x, 10, name === "h" ? 640 : 480, { flip: name === "f" }); }); cue(i * .28 + .05, "slash"); }); return; }
      const b = t - 1.15; quake(1.15, .4, 24); cue(1.15, "boom"); field(c.soft, c.main, { x: sx(.5), line: c.ink, inner: 300 }); const v = back(k(b, .1, .5)); foe(sx(.60), mix(300, -60, v), 1_000, { sil: "#000", a: k(b, 0, .3) }); for (const x of [-46, 46]) at(sx(.60) + x, -170, () => path("M-34 0Q0-22 34 0 0 16-34 0z", c.hot), { sx: 1, sy: k(b, .4, .55) || .01 }); chr("f", sx(.44), 90, 330, { flip: true, edge: c.paper }); chr("h", sx(-.44), 10, 470, { rot: .06, edge: c.paper }); swing(sx(-.2), 60, sx(.75), -160, b - .02, { big: 1.1 });
    },
    // 묶인 줄을 끊고 손을 내민다
    hope: () => (t) => {
      const cut = .45; field(V.c.ink, "#000", {}); glow(sx(.3), 0, 900 * out(k(t, .1, .9)), V.c.soft, .9); if (t < cut) seq(9, (i, u) => strokes([[u * V.X, -V.Y - 60], [u * V.X * -.3, V.Y + 60]], V.c.hot, 7)); else seq(9, (i, u) => { const f = t - cut; strokes([[u * V.X, -V.Y - 60 - f * 300], [u * V.X * .5 + Math.sin(i + f * 6) * 60, -160 - f * 900]], V.c.hot, 7); }); cue(cut, "slash"); swing(sx(1.1), -300, sx(-1), 300, t - cut + .06, { big: 1.7 }); const v = out(k(t, .2, .6)); chr("f", sx(mix(1.3, .30, v)), 10, 470, { flip: true, rot: -.08, trail: [80 * (1 - v), 0, V.c.soft], edge: V.c.paper }); chr("h", sx(-.52), 90, 340, { rot: .06, dim: .3 * (1 - k(t, .5, 1)) }); bits(0, 0, t - cut, 30, 800); dust(LOOKS[V.world].dust[1], 1.5);
    },
    guide: () => (t) => { field(V.c.cool, V.c.main, { line: `${V.c.paper}88`, inner: 520 }); at(0, mix(700, 0, back(k(t, .05, .4))), () => chr("g", 0, -10, 620, { rot: Math.sin(t * 5) * .04, edge: V.c.paper })); bits(0, 0, t - .3, 24, 700); cue(.3, "boom"); },
    // 마지막 격돌: 가운데서 밀고 밀리다가 뚫는다
    clash: () => (t) => {
      const push = Math.sin(t * 5) * .06 + (t > 1.1 ? out(k(t, 1.1, 1.5)) * .3 : 0), x = sx(push), go = out(k(t, 0, .3)); quake(.3, 1.6, 22); cue(.3, "boom"); cue(1.1, "slash"); cover(V.c.main); poly([[x + 130, -V.Y - 80], [V.X + 100, -V.Y - 80], [V.X + 100, V.Y + 80], [x - 130, V.Y + 80]], V.c.ink); g.save(); g.beginPath(); g.rect(-V.X - 100, -V.Y - 80, V.X * 2 + 200, V.Y * 2 + 160); g.clip(); streaks(V.c.cool, 1, { n: 26, a: .7 }); rays(`${V.c.paper}66`, { x, inner: 260, n: 70 }); g.restore();
      foe(x + sx(mix(1.4, .46, go)), -20, 900, { rot: -.08 }); chr("h", x - sx(mix(1.4, .40, go)), 20, 440, { rot: .14, trail: [40, 0, V.c.cool], edge: V.c.paper }); if (t > .28) { for (let i = 0; i < 4; i += 1) spike(x, 0, (230 - i * 46) * (1 + Math.sin(t * 40 + i) * .08), 14, t * 3 + i, .6, [V.c.ink, V.c.hot, V.c.soft, V.c.paper][i]); glow(x, 0, 620, V.c.paper, .7); bits(x, 0, (t * 1.7) % 1, 26, 900); } impact(.3, (c) => { foe(x + sx(.46), -20, 900, { sil: c }); chr("h", x - sx(.40), 20, 440, { sil: c }); });
    },
    /* 설렘 */
    love: (step) => (t) => { land(1, { x: Math.sin(t * .3) }); glow(0, -60, 1_000, "#ffffff", .28); const near = mix(.40, .20, step / 4), sway = Math.sin(t * 1.4) * 8, front = ["horror", "cyber", "dev"].includes(V.world); if (!front) PROP[V.world].love(t, step); chr("h", sx(-near) + sway, 20, 360 + step * 16, { rot: .04 + step * .012 }); chr("f", sx(near) - sway, 34, 350 + step * 16, { flip: true, rot: -.04 - step * .012 }); if (front) PROP[V.world].love(t, step); dust(LOOKS[V.world].dust[1], 1.6); },
    // 손을 잡고 뛰어올라 한 바퀴 돈다
    fly: () => (t) => { const v = out(k(t, 0, .7)); cover(PAINT[V.world][1][0]); g.save(); g.translate(0, v * 280); land(1); g.restore(); const c = V.c; glow(0, -40, 900, "#fff4d8", .9); disc(0, -40, 330, "#fff8e4"); for (let i = 0; i < 60; i += 1) { const a = i * .5 + t * 2.4, r = 180 + i * 12; at(Math.cos(a) * r * 1.25, Math.sin(a) * r * .8 - 20, () => bit(i % 3 ? "heart" : BIT[V.world], 10 + rnd(i) * 14, [c.soft, c.paper, c.main][i % 3]), { rot: a, a: k(t, .2, .6) }); } at(0, mix(620, -10, v) + Math.sin(t * 2) * 14, () => { chr("h", -112, 0, 270, { rot: .16 }); chr("f", 112, 6, 262, { flip: true, rot: -.16 }); }, { rot: Math.sin(t * 1.3) * .20 }); streaks("#ffffff", 1, { n: 16, a: .5 * (1 - v), rot: -1.5 }); cue(.1, "skill"); },
    near: (name) => (t) => { field("#fff4e6", PAINT[V.world][1][1], { dots: "#ffffff" }); zoom(1, 1.1, 0, -30); const way = name === "h" ? 1 : -1; chr(name, -way * 40, 10, 620, { flip: way < 0, rot: way * .06 + Math.sin(t) * .008 }); for (let i = 0; i < 7; i += 1) disc((rnd(i) - .5) * V.X * 2, (rnd(i * 3) - .5) * 800 - t * 20, 40 + rnd(i * 5) * 90, "#ffffff44"); dust(LOOKS[V.world].dust[1], 1.4); },
    faces: () => (t) => { field("#fff1dc", PAINT[V.world][1][1], {}); const v = soft(k(t, 0, 2.2)); glow(0, 0, 420 + v * 520, "#ffffff", .75); chr("h", sx(-.36) + v * 60, 30, 580, { rot: .10 }); chr("f", sx(.36) - v * 60, 40, 570, { flip: true, rot: -.10 }); glow(0, -60, 520, "#ffffff", .1 + v * .08); at(0, -250, () => heart(70 * back(k(t, 1.2, 1.6)), V.c.hot, V.c.paper, 9), { s: 1 + Math.sin(t * 6) * .05 }); dust(LOOKS[V.world].dust[1], 2); },
    dawn: (step) => (t) => { PROP[V.world].dawn(t + step * 2); const hop = (i) => step ? 0 : -Math.abs(Math.sin(t * 5 + i)) * 40, y = 70; if (step < 2) { chr("a", sx(.52), y + 30 + hop(1), 290, { flip: true }); chr("f", sx(-.46), y + 20 + hop(2), 300, {}); chr("h", 0, y + hop(0), 340, {}); } else { chr("h", sx(-.20), y, 380, { rot: .05 }); chr("f", sx(.20), y + 10, 372, { flip: true, rot: -.05 }); } dust(LOOKS[V.world].dust[1], 1.4); bits(0, -100, t - .1, 30, 1_000); },
  };

  // 세계마다 다른 심판. 창살, 새벽빛, 화해의 리본, 접속 차단, 사슬과 봉인, 밧줄, 격리 캡슐, 강제 종료
  const strips = (h, n, shift) => { for (let i = 0; i < n; i += 1) { g.save(); g.beginPath(); g.rect(-1_000, -h / 2 + i * h / n, 2_000, h / n + 1); g.clip(); const [dx, a] = shift(i); g.translate(dx, 0); g.globalAlpha *= a; foe(0, 0, h); g.restore(); } };
  const SENTENCE = {
    classic(t) { land(0); const blue = Math.sin(t * 5) > 0; glow(-V.X, -100, 900, "#2b59f0", blue ? .9 : .25); glow(V.X, -100, 900, "#ff2a35", blue ? .25 : .9); foe(0, 20, 860, { dim: .1, rot: Math.sin(t * 9) * .02 * (1 - k(t, .6, 1)) }); const v = k(t, .35, .6), y = mix(-1_100, 0, v * v); quake(.6, .4, 24); cue(.6, "boom"); for (let i = -5; i <= 5; i += 1) { box(i * 104, y, 34, 1_100, V.c.ink); box(i * 104 - 4, y, 16, 1_100, "#8a93a6"); } for (const b of [-330, 330]) { box(0, y + b, 1_180, 46, V.c.ink); box(0, y + b, 1_180, 26, "#8a93a6"); } bits(0, 400, t - .6, 24, 800, "drop"); chr("h", sx(-.80), 130, 340, { edge: V.c.paper, a: k(t, .9, 1) }); chr("f", sx(.80), 140, 330, { flip: true, edge: V.c.paper, a: k(t, .9, 1) }); },
    horror(t) { land(1); const v = k(t, .3, 2.4); glow(0, -300, 1_300, "#ffe3a8", .5 + v * .5); for (let i = -3; i <= 3; i += 1) poly([[i * 60, -V.Y - 60], [i * 60 + 70, -V.Y - 60], [i * 330 + 160, V.Y + 60], [i * 330 - 60, V.Y + 60]], "#fff0c022"); at(0, 40, () => { g.save(); g.beginPath(); g.rect(-900, -500, 1_800, 1_000 * (1 - v)); g.clip(); foe(0, 0, 920, { wash: 0, dim: .3 }); g.restore(); const y = -500 + 1_000 * (1 - v); for (let i = 0; i < 46; i += 1) { const f = (t * .8 + rnd(i)) % 1; at((rnd(i * 3) - .5) * 560 + f * 260, y - f * 260 + rnd(i * 5) * 60, () => bit("ember", 8 + rnd(i) * 16, i % 3 ? "#2a2320" : V.c.hot), { a: 1 - f, rot: t * 3 + i }); } }); cue(.3, "skill"); },
    pink(t) { field("#fff8dc", "#ff9fcf", { dots: "#fff" }); foe(0, 20, 760, { rim: "#fff", rot: Math.sin(t * 6) * .03 }); const v = back(k(t, .4, .75)); at(0, 250, () => { path("M0 0Q-150-120-190-30-190 80 0 0 190 80 190-30 150-120 0 0z", V.c.hot, V.c.ink, 13); disc(0, 0, 40, V.c.soft, V.c.ink, 11); }, { s: v * 1.2 }); cue(.4, "skill"); for (const w of [-1, 1]) at(sx(w * .62), 60, () => { chr(w < 0 ? "h" : "f", 0, 40, 360, { flip: w > 0, rot: w * -.06 }); at(-w * 150, 170, () => strawberry(1), { s: 1.1, rot: Math.sin(t * 5) * .2 }); }, { s: back(k(t, .7, 1.05)) }); for (let i = 0; i < 9; i += 1) { const f = (t * .5 + i / 9) % 1; at((rnd(i) - .5) * 1_300, 420 - f * 900, () => heart(30, V.c.hot, "#fff", 7), { a: Math.sin(f * 3.1) }); } },
    cyber(t) { cover("#060818"); grid(t); const v = k(t, .4, 2.3); strips(980, 22, (i) => { const f = k(v, rnd(i * 3) * .6, rnd(i * 3) * .6 + .4); return [f * f * (i % 2 ? 1 : -1) * 1_600 + (V.still ? 0 : (rnd(i + Math.floor(t * 12)) - .5) * 60 * v), 1 - f]; }); box(0, 330, sx(1.1) + 10, 70, V.c.ink, V.c.paper, 6); box(-sx(.55) + sx(.55) * v, 330, sx(1.1) * v, 54, V.c.main); word(`${Math.round(v * 100)}%`, 0, 226, 120, { fill: V.c.hot, face: "monospace" }); cue(.4, "slash"); cue(2.3, "boom"); },
    dungeon(t) { cover("#0d0807"); const v = out(k(t, .2, .55)), seal = k(t, .8, 1.3); at(0, 60, () => { for (const [r, w] of [[520, 9], [440, 5], [300, 7]]) disc(0, 0, r * seal, null, V.c.soft, w); for (let i = 0; i < 6; i += 1) { const a = i / 6 * TAU, b = (i + 2) / 6 * TAU; strokes([[Math.cos(a) * 440 * seal, Math.sin(a) * 440 * seal], [Math.cos(b) * 440 * seal, Math.sin(b) * 440 * seal]], V.c.soft, 5); } }, { rot: t * .5 }); glow(0, 60, 800, V.c.hot, .6 * seal); foe(0, 20, 860 * (1 - k(t, 1.5, 2.6) * .35), { dim: .2 + k(t, 1.5, 2.6) * .5 }); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) chain(x * (V.X + 60), y * (V.Y + 60), mix(x * (V.X + 60), x * 90, v), mix(y * (V.Y + 60), 30 + y * 120, v), "#a8a29a", 15); quake(.5, .4, 24); cue(.5, "boom"); cue(1.3, "gavel"); },
    pirate(t) { land(2); at(0, 0, () => { box(0, -80, 90, 1_100, "#4a2c1a", V.c.ink, 13); box(0, 430, V.X * 2.2, 260, "#3a2114", V.c.ink, 12); }); foe(0, 10, 800, { dim: .1, rot: Math.sin(t * 12) * .02 * (1 - k(t, 1, 1.4)) }); for (let i = 0; i < 7; i += 1) { const v = k(t, .2 + i * .1, .36 + i * .1), y = -190 + i * 74; if (!v) continue; const x = 230 * (i % 2 ? 1 : -1); g.beginPath(); g.moveTo(-x, y - 12); g.quadraticCurveTo(0, y + 52, mix(-x, x, v), y + 12); ink(null, V.c.ink, 30); ink(null, "#c9a468", 18); cue(.3 + i * .1, "tick"); } const v = out(k(t, 1, 1.35)); for (const w of [-1, 1]) at(sx(w * mix(1.5, .52, v)), 40, () => { path("M0-16H300L360 0 300 16H0z", "#dfe4ea", V.c.ink, 9); box(-14, 0, 26, 96, V.c.soft, V.c.ink, 8); box(-70, 0, 92, 30, "#6a4028", V.c.ink, 8); }, { rot: w > 0 ? Math.PI + .12 : -.12 }); cue(1.1, "slash"); sea(t, 420, "#1a0906", 1); },
    space(t) { land(0); const v = out(k(t, .2, .7)), go = k(t, 1.2, 2.8), e = go * go; at(mix(0, sx(.55), e), mix(0, -260, e), () => { foe(0, 10, 640, { dim: .15 }); g.save(); g.globalAlpha *= .5; box(0, 0, 560, 840, "#7fe0ff44"); g.restore(); for (const w of [-1, 1]) box(w * mix(900, 280, v), 0, 60, 860, "#dfe8f4", V.c.ink, 11, 20); for (const w of [-1, 1]) box(0, w * mix(1_000, 420, v), 640, 70, "#dfe8f4", V.c.ink, 11, 20); if (v === 1) disc(230, -420, 15, V.c.hot); glow(0, 0, 520, V.c.cool, .35); if (go) for (let i = 0; i < 5; i += 1) flame((i - 2) * 90, 470, 1.1 + rnd(i + Math.floor(t * 12)) * .5, V.c.cool, "#fff"); }, { s: 1 - e * .82, rot: e * .5 }); quake(.7, .4, 22); cue(.7, "boom"); cue(1.25, "slash"); streaks("#fff", -1, { n: 14, a: .3 * go, rot: .4 }); },
    dev(t) { cover("#030806"); halftone("#0f3a24", .25); const hit = 1.1; const cmd = "$ kill -9 boss", n = Math.floor(k(t, .15, .85) * cmd.length); foe(sx(.34), 0, 900, { a: t < hit ? 1 : 0, dim: .1 }); box(sx(-.42), 0, sx(.86), 260, "#0a1f19", V.c.cool, 7, 14); mono(cmd.slice(0, n) + (Math.floor(t * 4) % 2 ? "" : "▌"), sx(-.42) - sx(.38), -50, 62, V.c.paper); for (let i = 0; i < 6; i += 1) cue(.15 + i * .12, "key"); if (t > hit) { const b = t - hit; mono("[1]+ Killed", sx(-.42) - sx(.38), 56, 62, V.c.hot); for (let i = 0; i < 70; i += 1) { const x = (i % 7 - 3) * 74, y = (Math.floor(i / 7) - 4.5) * 84, f = k(b, rnd(i) * .5, rnd(i) * .5 + .9); at(sx(.34) + x * (1 + f * .6), y + f * f * 900, () => box(0, 0, 64, 70, i % 4 ? V.c.ink : V.c.hot, V.rim, 4), { a: 1 - k(f, .7, 1), rot: f * (rnd(i * 3) - .5) * 4 }); } quake(hit, .5, 28); } cue(hit, "boom"); },
  };
  // 사람들 틈의 한 명. 일행의 옆모습을 먹 실루엣으로 세운다.
  const other = (i, x, y, size, o = {}) => { const name = ["a", "f", "h", "a", "f"][i % 5]; if (!V.cast[name]) { man(x, y + size, size / 118, "#08080d", { line: V.rim }); return; } g.save(); g.globalAlpha *= o.a ?? 1; const s = V.cast[name], h = size / (s.face[3] * 2), w = h * s.ratio, e = s.pad * h; at(x, y, () => { g.drawImage(s.edge(V.rim), -s.face[0] * w - e, -s.face[1] * h - e, w + e * 2, h + e * 2); g.drawImage(s.flat("#08080d"), -s.face[0] * w, -s.face[1] * h, w, h); }, { sx: i > 2 ? -1 : 1, sy: o.sy ?? 1 }); g.restore(); };
  const star2 = (x, y, r) => at(x, y, () => star(r, V.c.paper, null, 0, 4), { rot: .4 });

  /* ---------- 편마다의 흐름 ---------- */
  // [몇 번째 대사(없으면 -1), 가장 짧은 시간, 분위기, 나오는 사람, 연출]. 대사는 자막으로만 깔리고 화면은 계속 움직인다.
  // 한 대사에 화면이 여럿이면 마지막 화면이 읽을 시간만큼 이어진다.
  const A = ACT;
  // 실전 앞의 무비에서는 보스를 이기지 않는다. 한 명을 해치고 사람들 틈에 숨는 데서 끝나고, 정체와 심판은 이긴 뒤(judge)에 나온다.
  const SCRIPT = {
    1: () => [[0, 3.6, "calm", "", A.prop("vanish")], [1, 3.2, "dark", "", A.prop("omen")], [2, 1.7, "action", "h", A.dashIn("h")], [-1, 1.7, "calm", "hf", A.leap("h", "f")], [3, 1.6, "action", "hf", A.chase(["h", "f"])], [-1, 1.8, "action", "hfa", A.trio()]],
    4: () => [[0, 3.2, "action", "", A.prop("trap")], [1, 2.2, "doom", "b", A.reveal()], [1, 1.2, "doom", "b", A.foeStrike()], [-1, 1.8, "action", "hb", A.barrage("h")], [2, 1.7, "action", "h", A.dashIn("h")], [-1, 1.75, "action", "hb", A.flurry("h")], [-1, 2.4, "dark", "b", A.crowd()]],
    8: () => [[0, 2.4, "calm", "hf", A.blackout()], [-1, 2.9, "doom", "ab", A.kill("a")], [1, 2.1, "doom", "b", A.reveal()], [1, 1.2, "doom", "b", A.foeStrike(-1)], [2, 1.7, "action", "hf", A.backs()], [-1, 1.75, "action", "hfb", A.flurry("h", "f")], [-1, 2.4, "dark", "b", A.crowd()]],
    11: () => [[0, 2.6, "love", "hf", A.love(0)], [1, 2.2, "love", "h", A.near("h")], [-1, 2.4, "love", "hf", A.fly()], [2, 2.4, "love", "f", A.near("f")], [3, 2.6, "love", "hf", A.love(3)], [4, 2.8, "love", "hf", A.faces()]],
    12: () => [[-1, 1.25, "action", "hb", A.dodge("h")], [0, 2.6, "doom", "hb", A.stopped()], [1, 2.6, "dark", "h", A.item()], [2, 2.8, "doom", "hb", A.loom()], [3, 4, "love", "", A.prop("past")], [4, 2.2, "action", "hb", A.shatter("h")], [5, 2, "action", "hfb", A.chase(["f", "h"], { back: true })], [-1, 1.7, "action", "hf", A.leap("h", "f")]],
    14: () => [[0, 3, "dark", "a", mixIn(A.prop("clue"), "a")], [1, 2.6, "dark", "f", A.cornered("f")], [2, 2.8, "action", "hf", A.deduce()], [3, 2.1, "doom", "b", A.reveal()], [-1, 1.8, "action", "hb", A.barrage("h")], [-1, 1.75, "action", "hfb", A.flurry("h", "f")], [-1, 2.4, "dark", "b", A.crowd()]],
    16: () => [[0, 1.6, "doom", "hfab", mixIn(A.ambush())], [-1, 1.25, "action", "hb", A.dodge("h")], [1, 1.7, "action", "h", A.dashIn("h")], [-1, 1.8, "action", "hfb", A.barrage("h", "f")], [2, 1.7, "action", "f", A.dashIn("f", -1)], [-1, 1.75, "action", "hfb", A.flurry("f", "h")], [3, 2.3, "action", "hfb", A.cross()], [-1, 2.4, "dark", "b", A.crowd()]],
    18: () => [[0, 2.5, "doom", "b", A.countdown()], [1, 3, "action", "hf", A.shield()], [2, 2.6, "love", "hf", A.hold()], [3, 2.8, "love", "f", A.smile()], [4, 2, "action", "h", A.rise("h")], [-1, 1.8, "action", "hb", A.barrage("h")], [-1, 1.75, "action", "hb", A.flurry("h")], [-1, 2.4, "dark", "b", A.crowd()]],
    20: (lines) => {
      const first = lines.findIndex(([who]) => who === "b"), last = lines.length - 1, by = { n: ["doom", "h", A.prop("fate")], g: ["calm", "g", A.guide()], f: ["love", "hf", A.hope()], b: ["doom", "b", overlay("fate", A.loom())], h: ["action", "hb", A.shatter("h")] };
      const cuts = lines.flatMap(([who], i) => i === last ? [[i, 2.2, "action", "hb", A.clash()], [-1, 2.4, "dark", "b", A.crowd()]] : i === first ? [[i, 2.3, "doom", "b", A.reveal()], [i, 1.2, "doom", "b", A.foeStrike()]] : [[i, 2.4, ...by[who]]]);
      // 싸움이 대사 사이사이에 들어간다.
      cuts.splice(2, 0, [-1, 1.8, "action", "hb", A.barrage("h")]); cuts.splice(-3, 0, [-1, 1.75, "action", "hfb", A.flurry("h", "f")]); cuts.splice(-2, 0, [-1, 1.7, "action", "hf", A.leap("h", "f")]);
      return cuts;
    },
    21: () => [[0, 2.8, "love", "hfa", A.dawn(0)], [1, 2.6, "love", "hfa", A.dawn(1)], [2, 3, "love", "hf", A.dawn(2)]],
    // 이긴 뒤: 투표 → 정체 → 마지막 일격 → 심판
    mercy: () => [[0, 2.5, "dark", "", A.ballots()], [1, 2.6, "doom", "b", A.unmask()], [2, 3.4, "love", "hfb", A.mercy()], [-1, 1.8, "action", "hfa", A.trio()]],
    judge: () => [[0, 2.5, "dark", "", A.ballots()], [1, 2.6, "doom", "b", A.unmask()], [-1, 1.2, "doom", "b", A.foeStrike()], [-1, 2.6, "action", "hfb", A.finisher("h", { big: true, mate: "f" })], [2, 3, "action", "b", A.judge()], [-1, 1.8, "action", "hfa", A.trio()]],
  };
  // 단서 위로 말하는 사람이 뛰어들거나, 물건 위에 보스를 겹친다.
  // name 이 있으면 왼쪽에 만화 칸을 세워 그 사람을 보여 주고, 소품은 오른쪽으로 물러난다.
  function mixIn(draw, name) { return (t) => { g.save(); if (name) { cover(V.c.ink); g.translate(sx(.2), 0); g.scale(.86, .86); } draw(t); g.restore(); if (name) panel([[-V.X - 80, -V.Y - 80], [sx(-.52), -V.Y - 80], [sx(-.66), V.Y + 80], [-V.X - 80, V.Y + 80]], k(t, .1, .35), [-900, 0], () => { cover(V.c.main); rays(`${V.c.ink}55`, { x: sx(-.8), inner: 260 }); chr(name, sx(-.80), 70, 400, { rot: .04, edge: V.c.paper }); }); }; }
  function overlay(name, draw) { return (t) => { if (t < 1.3 || V.still) { PROP[V.world][name](t); foe(sx(-.76), 40, 760, { dim: .2 }); return; } draw(t - 1.3); }; }
  const planOf = (number, lines) => SCRIPT[number](lines).map(([line, secs, mood, cast, act], index, all) => ({ line, secs, mood, cast: [...cast], act, plate: Number.isNaN(Number(number)) ? index === 1 : Boolean(lines[line]?.[0] === "b" && all.findIndex((cut) => lines[cut[0]]?.[0] === "b") === index && [4, 8, 14, 18, 20].includes(Number(number))) }));

  /* ---------- 장면이 바뀌는 모양 ---------- */
  // 세계마다 다르게 닫혔다 열린다. v 는 1(모두 가림)에서 0(다 열림)으로 간다.
  function wipe(v) {
    if (v <= 0) return; const c = V.c, X = V.X + 100, Y = V.Y + 100;
    if (V.world === "pink") { g.beginPath(); g.rect(-X, -Y, X * 2, Y * 2); const r = 1_500 * (1 - v); g.save(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.7, -r * .2, -r * .8, -r * 1.35, 0, -r * .45); g.bezierCurveTo(r * .8, -r * 1.35, r * 1.7, -r * .2, 0, r); g.fillStyle = c.main; g.fill("evenodd"); g.restore(); }
    else if (V.world === "cyber") for (let i = 0; i < 12; i += 1) box((i % 2 ? 1 : -1) * X * 2 * (1 - v) * (1 + rnd(i)), -Y + (i + .5) * Y / 6, X * 2, Y / 6 + 2, i % 3 ? c.ink : c.main);
    else if (V.world === "dev") for (let i = 0; i < 16; i += 1) for (let j = 0; j < 9; j += 1) { if (rnd(i * 9 + j * 31) < v) box(-X + (i + .5) * X / 8, -Y + (j + .5) * Y / 4.5, X / 8 + 2, Y / 4.5 + 2, (i + j) % 5 ? c.ink : c.main); }
    else if (V.world === "space") for (const s of [-1, 1]) { box(s * (X / 2 + X * (1 - v)), 0, X, Y * 2, c.ink); box(s * X * (1 - v), 0, 14, Y * 2, c.cool); }
    else if (V.world === "pirate") { g.beginPath(); g.moveTo(-X, Y); for (let x = -X; x <= X; x += 30) g.lineTo(x, Y - Y * 2.3 * v + Math.sin(x * .012 + V.t * 20) * 40); g.lineTo(X, Y); ink(c.ink, c.paper, 12); }
    else if (V.world === "dungeon") { g.beginPath(); g.rect(-X, -Y, X * 2, Y * 2); const r = 1_700 * (1 - v); for (let i = 0; i <= 26; i += 1) { const a = -i / 26 * TAU, q = r * (.9 + rnd(i % 26) * .2); g[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } g.fillStyle = c.ink; g.fill("evenodd"); g.lineWidth = 16; g.strokeStyle = c.hot; g.stroke(); }
    else if (V.world === "horror") for (let i = 0; i < 7; i += 1) { const x = -X + (i + .5) * X / 3.5, y = -Y - Y * 2.4 * (1 - v) * (1 + rnd(i) * .6); path2([[x - X / 6.4, y - 60], [x + X / 6.4, y - 60], [x + X / 7, y + Y * 1.9], [x, y + Y * 2.35], [x - X / 7, y + Y * 1.8]], c.ink); }
    else { const w = X * 2.6; poly([[-w / 2 + w * (1 - v), -Y], [w / 2 + w * (1 - v), -Y], [w / 2 - 260 + w * (1 - v), Y], [-w / 2 - 260 + w * (1 - v), Y]], c.ink); poly([[-w / 2 - 50 + w * (1 - v), -Y], [-w / 2 - 8 + w * (1 - v), -Y], [-w / 2 - 268 + w * (1 - v), Y], [-w / 2 - 310 + w * (1 - v), Y]], c.cool); }
  }
  const path2 = (points, fill) => poly(points, fill);

  /* ---------- 재생 ---------- */
  const image = (url) => new Promise((done, fail) => { const one = new Image(); one.onload = () => done(one); one.onerror = fail; one.src = url; });
  // 화면 하나를 정해진 시각으로 그린다. 재생과 점검이 함께 쓴다.
  function painter(canvas, spec, cast) {
    const pen = canvas.getContext("2d"), shared = { world: spec.world, c: INK[spec.world], cast, say: spec.say, lang: spec.lang, names: spec.names, sound: spec.sound, face: spec.face || "sans-serif", still: spec.still };
    return (shot, t, long, heard) => {
      const u = Math.min(canvas.height / 900, canvas.width / 820), X = canvas.width / 2 / u, Y = canvas.height / 2 / u, still = spec.still;
      V = { ...shared, t: still ? Math.min(1.05, shot.secs * .6) : t, p: clamp(t / long), X, Y, S: clamp(X, 380, 860), mood: shot.mood, rim: LOOKS[spec.world].rim[MOODS[shot.mood]], heard, still }; g = pen;
      pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalAlpha = 1; pen.globalCompositeOperation = "source-over"; pen.setTransform(u, 0, 0, u, canvas.width / 2, canvas.height / 2);
      pen.save(); shot.act(V.t); pen.restore(); if (!still) { pen.save(); wipe(1 - out(k(t, 0, .24))); pen.restore(); }
    };
  }
  async function castOf(spec) {
    const made = {}, load = async (who, url, ratio, face, plain) => { try { made[who] = sprite(await image(url), ratio, face, plain); } catch { /* 그림 하나가 없어도 나머지는 보여 준다 */ } };
    await Promise.all([...Object.entries(spec.people).filter(([, person]) => person).map(([who, person]) => {
      const art = CAST.live(spec.world, person); if (art) return load(who, art.url, art.ratio, art.face, false);
      return load(who, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(CAST.draw(person, { world: spec.world }).replace("<svg ", '<svg width="800" height="1200" '))}`, 400 / 600, [.5, .35, .23, .155], false);
    }), ...Object.entries(spec.pictures).filter(([, url]) => url).map(([who, url]) => load(who, url, /\.webp$/.test(url) ? 896 / 1_216 : 1, who === "g" ? [.5, .46, .4, .4] : [.5, .4, .3, .3], !/\.webp$/.test(url)))]);
    return made;
  }
  let running = null;

  // spec: { world, number, lines, people: { h, f, a }, pictures: { b, g }, names, text(줄) → html, long(줄) → 초, say(세 언어) → 글, title, end, still, sound(이름) }
  // 끝까지 보거나 건너뛰면 true 또는 false 를 돌려준다.
  async function play(spec) {
    running?.stop();
    const shots = planOf(spec.number, spec.lines), panelBox = document.createElement("section");
    Object.assign(panelBox, { className: "movie", id: "movie", tabIndex: -1 }); panelBox.dataset.world = spec.world;
    for (const [name, value] of [["role", "dialog"], ["aria-modal", "true"], ["aria-label", spec.label]]) panelBox.setAttribute(name, value);
    panelBox.innerHTML = `<div class="movie-stage"><canvas class="movie-fore"></canvas><div class="movie-plate" data-raw><b></b></div></div><div class="movie-title" data-raw><b></b></div><p class="movie-line" data-raw aria-live="polite"><span></span></p><button type="button" class="movie-skip">${spec.skip}</button>`;
    document.body.append(panelBox);
    const find = (name) => panelBox.querySelector(`.movie-${name}`), stage = find("stage"), fore = find("fore"), line = find("line"), plate = find("plate"), title = find("title");
    spec.face = getComputedStyle(plate.firstElementChild).fontFamily;
    let stop = null; const stopped = new Promise((done) => { stop = () => done(null); }); running = { stop: () => stop() };
    const cast = await Promise.race([castOf(spec), stopped]);
    if (!cast) { panelBox.remove(); return false; }
    const paint = painter(fore, spec, cast);
    // 같은 대사가 이어지는 화면들은 다 합쳐 읽을 시간이 되게 마지막 화면을 늘린다.
    shots.forEach((shot, i) => { const same = shots.filter((one) => one.line === shot.line), last = shot.line >= 0 && same.at(-1) === shot; shot.long = last ? Math.max(shot.secs, spec.long(spec.lines[shot.line]) - same.slice(0, -1).reduce((sum, one) => sum + one.secs, 0)) : shot.secs; if (!i && spec.title) shot.wait = 2.4; });
    if (spec.end) shots.push({ line: -1, secs: 3.2, long: 3.2, mood: "love", cast: [], act: (t) => { PROP[spec.world].dawn(t + 6); cover(INK[spec.world].ink, .35 * k(t, 0, 1)); }, last: true });

    return new Promise((done) => {
      let frame = 0, index = -1, from = 0, closed = false, heard = new Set(), said = -1;
      function finish(seen) {
        if (closed) return;
        closed = true; running = null; cancelAnimationFrame(frame); removeEventListener("keydown", keys, true); panelBox.classList.add("is-leaving");
        setTimeout(() => { panelBox.remove(); lands.clear(); tones.clear(); }, spec.still ? 0 : 420);
        done(seen);
      }
      function open(next) {
        index = next; if (index >= shots.length) { finish(true); return; }
        const shot = shots[index]; from = performance.now(); heard = new Set();
        const shown = shot.last ? spec.end : shot.wait ? spec.title : "";
        title.firstElementChild.textContent = shown; title.classList.toggle("is-on", Boolean(shown));
        panelBox.style.setProperty("--rim", LOOKS[spec.world].rim[MOODS[shot.mood]]);
        if (shot.line !== said) { said = shot.line; line.classList.toggle("is-on", said >= 0); if (said >= 0) { line.lastElementChild.innerHTML = spec.text(spec.lines[said]); line.classList.toggle("is-told", spec.lines[said][0] === "n"); } }
        plate.classList.toggle("is-on", shot.plate); if (shot.plate) plate.firstElementChild.textContent = spec.names.b;
      }
      const next = () => { if (!closed) open(index + 1); };
      function draw(now) {
        if (closed) return;
        frame = requestAnimationFrame(draw);
        const bounds = stage.getBoundingClientRect(), scale = Math.min(1.5, devicePixelRatio || 1, 1_440 / Math.max(bounds.width, bounds.height, 1)), wide = Math.round(bounds.width * scale), tall = Math.round(bounds.height * scale);
        if (!wide || !tall) return;
        if (fore.width !== wide || fore.height !== tall) { fore.width = wide; fore.height = tall; }
        const shot = shots[index], past = (now - from) / 1_000 - (shot.wait || 0), long = shot.long;
        if (past >= long) { next(); return; }
        paint(shot, Math.max(0, past), long, heard);
      }
      function keys(event) {
        if (!["Escape", "Enter", " ", "Tab"].includes(event.key)) return;
        event.stopImmediatePropagation();
        // Enter 와 스페이스는 다음 장면, Tab 을 눌러 건너뛰기 단추로 간 다음에는 건너뛰기다.
        if (event.target === find("skip") && event.key !== "Escape" && event.key !== "Tab") return;
        event.preventDefault();
        if (event.key === "Tab") find("skip").focus({ preventScroll: true }); else if (event.key === "Escape") finish(false); else next();
      }
      panelBox.addEventListener("click", (event) => { if (event.target.closest(".movie-skip")) finish(false); else next(); });
      addEventListener("keydown", keys, true);
      running = { stop: () => finish(false) };
      panelBox.classList.add("is-open");
      panelBox.focus({ preventScroll: true });
      open(0);
      frame = requestAnimationFrame(draw);
    });
  }

  root.MOVIE_SET = { play, stop: () => running?.stop(), planOf, painter, castOf, LOOKS, MOODS, DUST, SCRIPT };
}(typeof globalThis === "undefined" ? this : globalThis));
