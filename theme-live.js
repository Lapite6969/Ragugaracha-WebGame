"use strict";

// 배경 위에서 움직이는 장식. 우주는 조종석(창틀, 계기대, 레이더, 화물선 추적 표시), 사이버는 전광판 글줄, 해적은 병에 남은 술(남은 시간)이다.
// 누를 수 없고 읽지 않아도 되는 것만 둔다. 화면 효과를 끄면 멈춘 채로 보인다.
const THEME_LIVE = (() => {
  const TAU = Math.PI * 2;
  let layer = null, frame = 0, last = 0, paint = null, undo = null;
  const add = (tag, name, holder = layer) => { const element = document.createElement(tag); element.className = name; holder.append(element); return element; };
  function canvas(name, size) {
    const board = add("canvas", name), scale = Math.min(2, devicePixelRatio || 1), g = board.getContext("2d");
    board.width = board.height = size * scale;
    g.scale(scale, scale);
    return g;
  }

  const STYLES = {
    space() {
      for (const name of ["live-strut is-left", "live-strut is-right", "live-beam", "live-side", "live-desk"]) add("div", name);
      const radar = canvas("live-radar", 168), orbit = canvas("live-orbit", 168);
      const lock = add("div", "live-lock"), far = add("b", "", lock);
      const blips = Array.from({ length: 9 }, (_, k) => ({ a: k * 2.4 + 0.7, r: 18 + (k * 37) % 54, go: ((k * 13) % 7 - 3) * 0.012 }));
      return (time) => {
        const home = document.body.classList.contains("game-immersive") === false;
        // 레이더
        let g = radar;
        g.globalCompositeOperation = "source-over"; g.fillStyle = "rgba(3, 12, 14, .34)"; g.fillRect(0, 0, 168, 168);
        g.save(); g.translate(84, 84); g.lineWidth = 1; g.strokeStyle = "rgba(70, 235, 190, .26)";
        for (const r of [22, 44, 66, 81]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
        g.beginPath(); g.moveTo(-81, 0); g.lineTo(81, 0); g.moveTo(0, -81); g.lineTo(0, 81); g.stroke();
        const turn = time * 1.5 % TAU;
        for (let k = 0; k < 26; k += 1) { g.fillStyle = `rgba(80, 255, 200, ${0.16 * (1 - k / 26)})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 81, turn - (k + 1) * 0.028, turn - k * 0.028); g.closePath(); g.fill(); }
        for (const blip of blips) {
          const a = blip.a + time * blip.go, since = (turn - a % TAU + TAU * 2) % TAU, light = Math.max(0, 1 - since / 4.2);
          g.fillStyle = `rgba(190, 255, 232, ${light})`; g.beginPath(); g.arc(Math.cos(a) * blip.r, Math.sin(a) * blip.r, 2.6, 0, TAU); g.fill();
        }
        g.restore();
        // 궤도 표시기
        g = orbit;
        g.clearRect(0, 0, 168, 168); g.save(); g.translate(84, 84); g.strokeStyle = "rgba(255, 168, 82, .5)"; g.lineWidth = 1;
        for (let k = 1; k < 6; k += 1) { const y = Math.cos(k * Math.PI / 6) * 40, w = Math.sin(k * Math.PI / 6) * 40; g.beginPath(); g.ellipse(0, y, w, w * 0.22, 0, 0, TAU); g.stroke(); }
        for (let k = 0; k < 6; k += 1) { const w = Math.cos(time * 0.35 + k * Math.PI / 6) * 40; g.beginPath(); g.ellipse(0, 0, Math.abs(w), 40, 0, 0, TAU); g.stroke(); }
        g.rotate(-0.42); g.strokeStyle = "rgba(255, 196, 120, .85)"; g.beginPath(); g.ellipse(0, 0, 70, 17, 0, 0, TAU); g.stroke();
        for (let k = 0; k < 3; k += 1) { const a = time * (0.9 + k * 0.2) + k * 2.1; g.fillStyle = "#ffe6c0"; g.beginPath(); g.arc(Math.cos(a) * 70, Math.sin(a) * 17, k ? 1.8 : 3, 0, TAU); g.fill(); }
        g.restore();
        // 지나가는 화물선을 따라가는 표시. 자리는 scene-worlds.js 의 화물선과 같은 식으로 구한다.
        const k = (time * 0.0105 + 0.25) % 1, ratio = innerWidth / innerHeight, [lookX, lookY] = SCENE_LIVE.look;
        const near = k ** 3, x = -0.02 + 1.77 * near - lookX * 0.05 - Math.sin(time * 0.07) * 0.008, y = 0.06 + 0.3 * near - lookY * 0.05 - Math.cos(time * 0.09) * 0.008, a = Math.sin(time * 0.05) * 0.03 - lookX * 0.05;
        const sx = Math.cos(a) * x + Math.sin(a) * y, sy = -Math.sin(a) * x + Math.cos(a) * y, seen = home && k > 0.3 && sx < ratio * 0.5 - 0.3;
        lock.style.transform = `translate(${((sx / ratio + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - sy) * innerHeight).toFixed(1)}px)`;
        const wide = (0.012 + 0.408 * near) * 2.5 * innerHeight; lock.style.width = `${wide.toFixed(0)}px`; lock.style.height = `${(wide * 0.36).toFixed(0)}px`;
        lock.classList.toggle("is-seen", seen);
        if (seen) far.textContent = `${(180 + 9200 * (1 - k) ** 2).toFixed(0)} km`;
      };
    },
    cyber() {
      const tape = add("p", "live-tape"), line = add("span", "", tape);
      line.textContent = "오늘 밤 비 100% ◆ 중고 기억 시세 ▲ 3.2 ◆ 우산 대여 24시간 ◆ 낯선 사람의 접속을 허락하지 마십시오 ◆";
      return null;
    },
    // 남은 시간만큼 병에 술이 남는다. 화면 효과를 꺼도 보여야 하므로 그림과 따로 센다.
    pirate() {
      const pour = () => {
        const game = state.screen === "gameScreen" && !state.tutorialMode ? state.game : null, total = (Number(state.room?.durationMinutes) || 20) * 60_000;
        const left = game && Number.isFinite(game.clientEndsAt) && !game.ended ? Math.max(0, Math.min(1, (game.clientEndsAt - Date.now()) / total)) : 1;
        document.documentElement.style.setProperty("--left", left.toFixed(3));
      };
      const timer = setInterval(pour, 1_000);
      pour();
      undo = () => { clearInterval(timer); document.documentElement.style.removeProperty("--left"); };
    },
  };
  const still = () => FX.still || document.hidden;
  function run(now) {
    frame = 0;
    if (!paint || still()) return;
    frame = requestAnimationFrame(run);
    if (now - last < 45) return;
    last = now;
    paint(now / 1000 % 3600);
  }
  function show() {
    cancelAnimationFrame(frame); frame = 0; undo?.(); undo = null; layer?.remove(); layer = null; paint = null;
    const make = STYLES[uiStyle()], desk = document.querySelector(".app-shell > .fx-desk");
    if (!make || !desk || kidsMode()) return;
    layer = document.createElement("div"); layer.id = "themeLive"; layer.setAttribute("aria-hidden", "true"); desk.append(layer);
    paint = make();
    paint?.(7.5);
    if (paint && !still()) frame = requestAnimationFrame(run);
  }
  document.addEventListener("uistylechange", show);
  document.addEventListener("DOMContentLoaded", show, { once: true });
  document.addEventListener("visibilitychange", () => { if (paint && !frame && !still()) frame = requestAnimationFrame(run); });
  window.addEventListener("fx:level", show);
  return Object.freeze({ show });
})();

// 창이 열리는 순간의 장면. 창 둘레를 1초 안에 스치고 사라지며, 글과 단추는 가리지 않는다. 모양은 themes.css 의 .open-mark 에 있다.
// 화면 효과를 "화려하게"로 둔 사람에게만 보인다.
const OPEN_MARK = (() => {
  const many = (count, name) => Array.from({ length: count }, () => name);
  const PARTS = { horror: many(3, "fog"), pink: many(12, "charm"), cyber: [...many(4, "line"), ...many(3, "slice")], dungeon: ["heat", ...many(14, "spark")], pirate: many(9, "dust"), space: ["scan", ...many(4, "corner")], dev: ["type"] };
  const WINDOWS = ".phone-app, .desk-window, #roomsScreen, #lobbyScreen, #jobPicker, #modalBackdrop, #storyScreen, #tutorialPicker", INSIDE = ".modal-card, .job-picker-window, .story-window, .tutorial-picker-window";
  const CHARMS = ["♥", "★", "✿", "♥"];
  let last = 0;
  // 열리는 움직임이 끝났을 때의 자리를 잰다.
  function placeOf(element) {
    const moving = element.getAnimations().map((one) => [one, one.currentTime]);
    for (const [one] of moving) { const end = one.effect?.getComputedTiming().endTime; if (Number.isFinite(end)) one.currentTime = end; }
    const place = element.getBoundingClientRect();
    for (const [one, at] of moving) one.currentTime = at;
    return place;
  }
  function show(element) {
    const style = uiStyle(), parts = PARTS[style], frame = element.querySelector(INSIDE) || element;
    if (!parts || FX.level !== "full" || kidsMode() || document.hidden || document.body.matches(".game-starting, .movie-on, .story-talking") || performance.now() - last < 220) return;
    const place = placeOf(frame);
    if (place.width < 120 || place.height < 80) return;
    last = performance.now();
    const mark = document.createElement("div");
    mark.className = `open-mark is-${style}`;
    mark.dataset.raw = "";
    mark.setAttribute("aria-hidden", "true");
    Object.assign(mark.style, { left: `${place.left}px`, top: `${place.top}px`, width: `${place.width}px`, height: `${place.height}px` });
    parts.forEach((name, index) => {
      const part = document.createElement("i"), at = (index + 0.5) / parts.length, side = index % 4;
      part.className = `om-${name}`;
      part.style.setProperty("--n", String(index));
      part.style.setProperty("--at", `${(at * 100).toFixed(1)}%`);
      part.style.setProperty("--late", `${(Math.random() * 0.22).toFixed(2)}s`);
      part.style.setProperty("--far", (0.6 + Math.random() * 0.8).toFixed(2));
      if (name === "charm") {
        // 창의 네 변을 따라 돌아가며 놓는다.
        const along = `${(8 + Math.random() * 84).toFixed(0)}%`;
        part.textContent = CHARMS[index % CHARMS.length];
        part.style.left = side === 1 ? "100%" : side === 3 ? "0%" : along;
        part.style.top = side === 0 ? "0%" : side === 2 ? "100%" : along;
      }
      if (name === "type") part.textContent = `> open ${(frame.querySelector(".window-titlebar span span, .phone-app-header b, h2, h3")?.textContent || "window").trim().slice(0, 18)} … ok`;
      mark.append(part);
    });
    document.body.append(mark);
    setTimeout(() => mark.remove(), 1_150);
  }
  document.addEventListener("DOMContentLoaded", () => {
    const watch = new MutationObserver((records) => {
      const opened = records.find(({ target, oldValue }) => /\bhidden\b/.test(oldValue || "") && !target.classList.contains("hidden"));
      if (opened) requestAnimationFrame(() => { if (!opened.target.classList.contains("hidden")) show(opened.target); });
    });
    for (const element of document.querySelectorAll(WINDOWS)) watch.observe(element, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }, { once: true });
  return Object.freeze({ show });
})();
