"use strict";

// 부드러운 빛 효과. 화면 맨 위의 투명한 캔버스에 그리고, 누르는 것을 막지 않는다.
// 세기: full(화려하게) · calm(은은하게, 번쩍임과 흔들림 없음) · off(끄기)
const FX = (() => {
  const LEVELS = ["full", "calm", "off"];
  const TAU = Math.PI * 2;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let level = "";
  try { level = localStorage.getItem("blockout_fx") || ""; } catch { /* 저장할 수 없는 브라우저 */ }
  if (!LEVELS.includes(level)) level = reduced ? "calm" : "full";
  let canvas = null, context = null, frame = 0, last = 0, scale = 1;
  let things = [];
  const MOST = window.innerWidth < 760 ? 220 : 480;

  // 가운데가 밝고 가장자리로 갈수록 사라지는 빛 알갱이
  const sprites = new Map();
  function sprite(color) {
    if (sprites.has(color)) return sprites.get(color);
    const sheet = document.createElement("canvas");
    sheet.width = sheet.height = 64;
    const paint = sheet.getContext("2d");
    const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "#fff");
    glow.addColorStop(.22, color);
    glow.addColorStop(1, `${color}00`);
    paint.fillStyle = glow;
    paint.fillRect(0, 0, 64, 64);
    sprites.set(color, sheet);
    return sheet;
  }
  function open() {
    if (canvas) return;
    canvas = document.createElement("canvas");
    canvas.id = "fxLayer";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    context = canvas.getContext("2d");
    window.addEventListener("resize", fit);
    fit();
  }
  function fit() {
    scale = Math.min(window.devicePixelRatio || 1, window.innerWidth < 760 ? 1 : 1.5);
    canvas.width = Math.round(window.innerWidth * scale);
    canvas.height = Math.round(window.innerHeight * scale);
  }
  const easeOut = (value) => 1 - (1 - value) ** 3;
  const DRAW = {
    // 화면 스타일에 맞춘 모양. 그리는 방법은 theme-fx.js 에 있다.
    art(item, age) { context.save(); item.draw(context, item, age, tools); context.restore(); },
    glow(item, age) {
      const size = item.size * (item.grow ? .4 + age * item.grow : 1 - age * .5);
      context.globalAlpha = item.alpha * Math.min(1, age * 8) * (1 - age) ** 1.4;
      context.drawImage(sprite(item.color), item.x - size, item.y - size, size * 2, size * 2);
    },
    spark(item, age) {
      const long = Math.hypot(item.vx, item.vy) || 1;
      context.globalAlpha = item.alpha * (1 - age);
      context.strokeStyle = item.color;
      context.lineWidth = item.size * (1 - age * .6);
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(item.x, item.y);
      context.lineTo(item.x - item.vx / long * item.trail * (1 - age), item.y - item.vy / long * item.trail * (1 - age));
      context.stroke();
    },
    ring(item, age) {
      const radius = item.size * easeOut(age);
      context.globalAlpha = item.alpha * (1 - age) ** 1.5;
      context.strokeStyle = item.color;
      context.shadowColor = item.color;
      context.shadowBlur = 14 * scale;
      context.lineWidth = item.width * (1 - age * .7);
      context.beginPath();
      context.arc(item.x, item.y, Math.max(.1, radius), 0, TAU);
      context.stroke();
      context.shadowBlur = 0;
    },
    // 화면 가장자리에서 번지는 빛
    wash(item, age) {
      const wide = window.innerWidth, high = window.innerHeight, far = Math.hypot(wide, high) / 2;
      const glow = context.createRadialGradient(wide / 2, high / 2, far * (item.from ?? .45), wide / 2, high / 2, far);
      glow.addColorStop(0, `${item.color}00`);
      glow.addColorStop(1, item.color);
      context.globalAlpha = item.alpha * Math.sin(Math.min(1, age * 1.02) * Math.PI);
      context.fillStyle = glow;
      context.fillRect(0, 0, wide, high);
    },
    // 비스듬히 지나가는 빛줄기
    beam(item, age) {
      const wide = window.innerWidth, high = window.innerHeight, x = -wide * .4 + easeOut(age) * wide * 1.9;
      const glow = context.createLinearGradient(x - item.size, 0, x + item.size, item.size * .6);
      glow.addColorStop(0, `${item.color}00`);
      glow.addColorStop(.5, item.color);
      glow.addColorStop(1, `${item.color}00`);
      context.globalAlpha = item.alpha * Math.sin(age * Math.PI);
      context.fillStyle = glow;
      context.fillRect(0, 0, wide, high);
    },
    ribbon(item, age) {
      context.globalAlpha = item.alpha * Math.min(1, (1 - age) * 3);
      context.fillStyle = item.color;
      context.save();
      context.translate(item.x, item.y);
      context.rotate(item.turn + age * item.spin);
      context.scale(Math.cos(age * item.spin * 1.4), 1);
      context.beginPath();
      context.roundRect(-item.size / 2, -item.size, item.size, item.size * 2, item.size / 2);
      context.fill();
      context.restore();
    },
  };
  function draw(now) {
    frame = 0;
    const gone = Math.min(50, now - last) / 1000;
    last = now;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    things = things.filter((item) => now - item.at < item.life);
    for (const item of things) {
      const age = (now - item.at) / item.life;
      if (age < 0) continue;
      if (item.vx || item.vy) {
        item.x += item.vx * gone;
        item.y += item.vy * gone;
        const drag = 1 - (item.drag || 0) * gone;
        item.vx *= drag;
        item.vy = item.vy * drag + (item.fall || 0) * gone;
      }
      context.globalCompositeOperation = item.kind === "ribbon" || item.solid ? "source-over" : "lighter";
      DRAW[item.kind](item, age);
    }
    context.globalAlpha = 1;
    if (things.length) frame = requestAnimationFrame(draw);
    else context.clearRect(0, 0, canvas.width, canvas.height);
  }
  function add(item) {
    if (level === "off" || document.hidden || things.length >= MOST) return;
    open();
    things.push({ alpha: 1, life: 700, ...item, at: performance.now() + (item.wait || 0) });
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  }
  const calm = () => level !== "full";
  const tools = { add, sprite, get calm() { return calm(); } };
  // 고른 화면 스타일의 이름. 원래 화면이면 null 이다.
  const themed = () => (typeof THEME_FX === "object" ? THEME_FX.current() : null);

  /* ---------- 바깥에서 쓰는 효과 ---------- */

  function burst(x, y, { color = "#7fd4ff", count = 20, power = 260, size = 13, life = 800, fall = 0, sparks = .4, spread = TAU, turn = 0 } = {}) {
    const theme = themed();
    if (theme) return THEME_FX.effects.burst(theme, tools, x, y, { color, count, power, size, life, fall, spread, turn });
    const many = Math.round(count * (calm() ? .45 : 1));
    for (let index = 0; index < many; index += 1) {
      const angle = turn + (Math.random() - .5) * spread, speed = power * (.25 + Math.random() * .85) * (calm() ? .5 : 1);
      const move = { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 2.6, fall, color, life: life * (.6 + Math.random() * .7) };
      if (Math.random() < sparks) add({ kind: "spark", size: 1.4 + Math.random() * 1.8, trail: 10 + Math.random() * 22, ...move });
      else add({ kind: "glow", size: size * (.5 + Math.random()), alpha: .9, ...move });
    }
  }
  function ring(x, y, { color = "#ffffff", size = 90, width = 4, life = 650, wait = 0, alpha = .9 } = {}) {
    const theme = themed(), item = { kind: "ring", x, y, color, size: calm() ? size * .7 : size, width, life, wait, alpha: calm() ? alpha * .6 : alpha };
    if (theme) THEME_FX.effects.ring(theme, tools, item); else add(item);
  }
  function wash(color, { alpha = .5, life = 1_100, from } = {}) {
    const theme = themed(), item = { kind: "wash", color, alpha: calm() ? alpha * .4 : alpha, life: calm() ? life * 1.6 : life, from, solid: true };
    if (theme) THEME_FX.effects.wash(theme, tools, item); else add(item);
  }
  function beam(color = "#ffffff", { alpha = .35, size = 260, life = 900, wait = 0 } = {}) {
    if (calm()) return;
    const theme = themed(), item = { kind: "beam", color, alpha, size, life, wait };
    if (theme) THEME_FX.effects.beam(theme, tools, item); else add(item);
  }
  function rain({ colors = ["#ffd23f", "#ff6b9d", "#5ad1ff", "#7be08a", "#b48bff"], count = 90 } = {}) {
    const theme = themed();
    if (theme) return THEME_FX.effects.rain(theme, tools, count);
    for (let index = 0; index < (calm() ? count * .3 : count); index += 1) add({
      kind: "ribbon", x: Math.random() * window.innerWidth, y: -20 - Math.random() * 160, vx: (Math.random() - .5) * 60, vy: 90 + Math.random() * 150, fall: 60,
      size: 4 + Math.random() * 4, color: colors[index % colors.length], life: 2_600 + Math.random() * 1_600, wait: Math.random() * 900, turn: Math.random() * TAU, spin: 3 + Math.random() * 7,
    });
  }
  function firework(x, y, color) {
    ring(x, y, { color, size: 120, width: 3 });
    burst(x, y, { color, count: 46, power: 420, size: 12, life: 1_300, fall: 130, sparks: .7 });
  }
  function centerOf(element) {
    const box = element?.getBoundingClientRect?.();
    return box && box.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2, size: Math.max(box.width, box.height) } : null;
  }
  // 요소 한가운데서 터뜨린다.
  function pop(element, color, options = {}) {
    const spot = centerOf(element);
    if (!spot) return;
    ring(spot.x, spot.y, { color, size: Math.min(220, spot.size * .8 + 26), ...options });
    burst(spot.x, spot.y, { color, ...options });
  }
  function win(color = "#ffd23f") {
    wash(color, { alpha: .45, life: 1_800 });
    beam("#fff3bf", { alpha: .5 });
    const wide = window.innerWidth, high = window.innerHeight;
    [[.24, .3, "#ffd23f"], [.76, .26, "#5ad1ff"], [.5, .2, "#ff7ab0"], [.34, .46, "#7be08a"], [.68, .48, "#b48bff"]].slice(0, calm() ? 2 : 5)
      .forEach(([x, y, tone], index) => setTimeout(() => firework(wide * x, high * y, tone), 180 + index * 330));
    rain();
  }
  function lose(color = "#5a1020") {
    wash(color, { alpha: .8, life: 2_400, from: .2 });
    const theme = themed();
    if (theme) return THEME_FX.effects.sink(theme, tools);
    for (let index = 0; index < (calm() ? 10 : 34); index += 1) add({ kind: "glow", x: Math.random() * window.innerWidth, y: window.innerHeight * (.55 + Math.random() * .45), vx: (Math.random() - .5) * 24, vy: -18 - Math.random() * 46, size: 14 + Math.random() * 26, color: "#c2314b", alpha: .5, life: 2_200 + Math.random() * 1_600, wait: Math.random() * 700 });
  }
  function setLevel(next) {
    level = LEVELS.includes(next) ? next : "full";
    try { localStorage.setItem("blockout_fx", level); } catch { /* 저장할 수 없는 브라우저 */ }
    document.documentElement.dataset.fx = level;
    if (level === "off" && canvas) { things = []; context.clearRect(0, 0, canvas.width, canvas.height); }
    window.dispatchEvent(new Event("fx:level"));
  }
  document.documentElement.dataset.fx = level;

  // 누른 자리에 작은 물결이 번진다.
  document.addEventListener("pointerdown", (event) => {
    const button = event.target.closest?.("button, a[href], summary, [role='button'], [data-transit-destination]");
    if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") return;
    const strong = button.matches(".primary-button, .start-menu-button, .job-confirm, .rank-start, .vote-primary-button");
    ring(event.clientX, event.clientY, { color: strong ? "#bff3ff" : "#ffffff", size: strong ? 74 : 38, width: strong ? 3.5 : 2, life: strong ? 560 : 420, alpha: .8 });
    if (strong) burst(event.clientX, event.clientY, { color: "#8fe3ff", count: 12, power: 190, size: 8, life: 520 });
  }, { passive: true, capture: true });

  return Object.freeze({ burst, ring, wash, beam, rain, firework, pop, win, lose, setLevel, centerOf, get level() { return level; },
    // 컴퓨터에서 움직임을 꺼 두었어도 게임 설정에서 직접 '화려하게'를 고르면 움직인다.
    get still() { return level === "off" || (level !== "full" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)); }, get calm() { return calm(); } });
})();
