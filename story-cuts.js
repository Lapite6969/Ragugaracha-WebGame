"use strict";

// 일러스트 컷씬. 장면 전체를 그린 그림 위에서 카메라가 천천히 움직이고, 어둠이 걷히며 보스가 모습을 드러낸다.
// 보스는 그림 세 장(징조 → 다가옴 → 전체 모습), 이야기의 장면은 한 장이다. 보스마다 어둠이 걷히는 모양, 카메라, 이름이 놓이는 자리가 모두 다르다.
// 흔들림·번쩍임·효과음은 없다. 앞의 두 장은 소리 없이 지나가고, 마지막 장이 드러날 때 그 보스의 곡이 시작된다.
// 그림은 assets/cut/<세계>-<번호>-<장>.webp 와 assets/cut/<세계>-<이름>.webp 이고, 휴대전화는 assets/cut/m/ 의 작은 그림을 쓴다.

// shots 의 한 장: [시간(ms), 카메라의 처음 [가로, 세로, 확대], 끝, 어둠이 걷히는 모양, 공기, 세로 화면의 처음과 끝, 그림 번호]
// 그림 번호를 적지 않으면 차례대로다. 그림이 두 장인 보스는 같은 그림을 먼저 아주 가까이에서, 그다음 전체로 보여 준다.
// 가로와 세로는 그림 안의 자리(0~1)다. at 은 보스의 이름이 놓이는 자리.
const CUTS = Object.freeze({
  // 헤드리스: 마차의 불빛 → 말의 발굽에서 머리까지 → 어둠이 세 곳에서 걷히며 전체
  "horror-4": { at: "right", shots: [[3600, [.507, .8, 3.4], [.507, .74, 2.7], ["iris", .51, .76], "snow", [[.507, .8, 1.9], [.507, .75, 1.6]], 2], [3400, [.25, .86, 2.5], [.28, .26, 2.3], "rise", "snow", [[.25, .8, 1.5], [.28, .3, 1.4]], 2], [5600, [.5, .3, 1.55], [.5, .5, 1], ["spots", [.5, .76, .05, .22], [.28, .28, .3, .24], [.76, .42, .46, .24]], "snow", [[.28, .4, 1.1], [.52, .5, 1]], 2]] },
});

/* ---------- 어둠 ---------- */

// 어둠이 걷히는 모양. x y 는 화면, u v 는 그림 안의 자리, p 는 걷힌 정도(0~1), n 은 그 자리의 얼룩. 1 이상이면 다 보인다.
const near = (u, v, x, y, tall = 1) => Math.hypot((u - x) * 1.75, (v - y) / tall);
const VEILS = {
  fade: (x, y, u, v, p) => p,
  rise: (x, y, u, v, p, n) => (y - 1.25 + p * 1.6) * 3.2 + n,
  fall: (x, y, u, v, p, n) => (p * 1.6 - .35 - y) * 3.2 + n,
  sweep: (x, y, u, v, p, n, from = 0) => (p * 1.7 - .35 - Math.abs(from - x)) * 2.6 + n,
  slit: (x, y, u, v, p, n, at = .5) => (p * p * 1.3 - Math.abs(u - at)) * 7 + n * .8 + p * .2,
  lid: (x, y, u, v, p, n, at = .5) => (p * p * 1.2 - Math.abs(v - at) * (1 + Math.abs(u - .5) * .9)) * 6 + n * .5,
  iris: (x, y, u, v, p, n, cx = .5, cy = .5) => (p * p * 2.3 - near(u, v, cx, cy)) * 2.4 + n,
  smoke: (x, y, u, v, p, n) => (p * 2.1 - .75 + n * 2.2),
  // 위에서 흘러내리는 줄기처럼 세로로 길이가 다르게 열린다.
  pour: (x, y, u, v, p, n) => (p * 2 - .3 - y - Math.abs(Math.sin(x * 23) * .35 + Math.sin(x * 61 + 2) * .2)) * 3 + n,
  // 가까운 것부터 하나씩 켜지는 자리. spots 는 [가로, 세로, 켜지는 때(0~1), 크기]
  spots: (x, y, u, v, p, n, ...spots) => {
    let light = (p - .8) * 6;
    for (const [cx, cy, at, size] of spots) light = Math.max(light, Math.min(1, (p - at) * 9) * (1.35 - near(u, v, cx, cy) / (size * (1 + Math.max(0, p - .5) * 1.6))) + n * .25);
    return light;
  },
};
const VEIL_W = 176, VEIL_H = 99;
// 가장자리가 반듯하지 않도록 얼룩을 한 번만 만들어 둔다.
const veilStain = (() => {
  const spots = Array.from({ length: 20 * 12 }, () => Math.random() - .5), at = (x, y) => spots[(y % 12) * 20 + (x % 20)], soft = (t) => t * t * (3 - 2 * t), stain = new Float32Array(VEIL_W * VEIL_H);
  for (let y = 0; y < VEIL_H; y += 1) for (let x = 0; x < VEIL_W; x += 1) for (const [size, much] of [[26, .5], [12, .26], [6, .12]]) {
    const cx = Math.floor(x / size), cy = Math.floor(y / size), fx = soft(x / size - cx), fy = soft(y / size - cy), top = at(cx, cy) * (1 - fx) + at(cx + 1, cy) * fx, low = at(cx, cy + 1) * (1 - fx) + at(cx + 1, cy + 1) * fx;
    stain[y * VEIL_W + x] += (top * (1 - fy) + low * fy) * much * 2;
  }
  return stain;
})();

/* ---------- 공기 ---------- */

// 그림 앞을 지나는 비, 눈, 먼지, 불티, 종이. 종류마다 [수, 빠르기, 옆으로 흐르는 정도, 크기, 색]
const AIRS = {
  rain: [90, 1.9, .16, 46, "rgba(196, 212, 232, .2)"], snow: [70, .09, .05, 2.6, "rgba(255, 255, 255, .75)"], dust: [46, -.018, .02, 1.7, "rgba(255, 236, 200, .4)"],
  ember: [44, -.14, .05, 2.2, "rgba(255, 150, 60, .8)"], paper: [26, .13, .07, 15, "#f4f1ea"], scrap: [40, .15, .06, 8, "#e0453c #f2b632 #3f7fd6 #f4f1ea"], bubble: [30, -.1, .03, 4, "rgba(190, 235, 255, .4)"], spark: [40, -.03, .09, 1.6, "rgba(150, 220, 255, .8)"],
};
function makeAir(kind) {
  if (!kind) return null;
  const [count, speed, side, size, color] = AIRS[kind], colors = kind === "scrap" ? color.split(" ") : [color];
  return { kind, side, bits: Array.from({ length: count }, (_, index) => ({ x: Math.random() * 1.2 - .1, y: Math.random(), pace: speed * (.6 + Math.random() * .8), size: size * (.5 + Math.random()), turn: Math.random() * 6.3, color: colors[index % colors.length] })) };
}
function drawAir(paint, { kind, side, bits }, w, h, now, step) {
  for (const bit of bits) {
    bit.y += bit.pace * step;
    bit.x += (kind === "rain" ? -side * bit.pace : Math.sin(now / 1_900 + bit.turn) * side) * step;
    if (bit.y > 1.08 || bit.y < -.08) { bit.y = bit.pace > 0 ? -.07 : 1.07; bit.x = Math.random() * 1.2 - .1; }
    const x = bit.x * w, y = bit.y * h;
    paint.fillStyle = paint.strokeStyle = bit.color;
    if (kind === "rain") { paint.lineWidth = bit.size / 34; paint.beginPath(); paint.moveTo(x, y); paint.lineTo(x + bit.size * side, y - bit.size); paint.stroke(); }
    else if (kind === "paper" || kind === "scrap") { const turn = now / 900 + bit.turn; paint.save(); paint.translate(x, y); paint.rotate(Math.sin(turn) * .9 + bit.turn); paint.scale(Math.cos(turn * 1.3), 1); paint.fillRect(-bit.size / 2, -bit.size * .32, bit.size, bit.size * .64); paint.restore(); }
    else { paint.globalAlpha = .45 + Math.sin(now / 700 + bit.turn) * .4; paint.beginPath(); paint.arc(x, y, bit.size, 0, 6.3); paint.fill(); paint.globalAlpha = 1; }
  }
}

/* ---------- 그림 받기 ---------- */

const cutArts = new Map();
const cutNames = (name) => CUTS[name].shots.length > 1 ? CUTS[name].shots.map((shot, index) => `${name}-${shot[6] || index + 1}`) : [name];
function loadCut(name) {
  return Promise.all(cutNames(name).map((file) => {
    if (!cutArts.has(file)) {
      const art = Object.assign(new Image(), { alt: "", src: `./assets/cut/${window.innerWidth < 760 ? "m/" : ""}${file}.webp?v=1` });
      cutArts.set(file, art.decode().then(() => art));
      cutArts.get(file).catch(() => cutArts.delete(file));
    }
    return cutArts.get(file);
  }));
}
const cutOf = (beat) => beat[0] === "b" && beat[2] || beat[0] === "c" ? `${story.world}-${beat[1]}` : "";
// 다음에 나올 컷씬의 그림을 미리 받아 둔다. 지나간 그림은 놓아준다.
function warmCut(book, number, at) {
  const ahead = [...book[number - 1].slice(at), ...(book[number] || [])].map(cutOf).find((name) => CUTS[name]);
  if (!ahead) return;
  const keep = new Set([...cutNames(ahead), ...(story.cut ? cutNames(story.cut.name) : [])]);
  for (const file of cutArts.keys()) if (!keep.has(file)) cutArts.delete(file);
  void loadCut(ahead).catch(() => {});
}
// 이어서 볼 때, 그 자리가 컷씬 위의 대화였으면 그 컷씬의 이름을 돌려준다.
function cutUnder(beats, at) {
  for (let back = at - 1; back >= 0 && "sqxijkbc".includes(beats[back][0]); back -= 1) { const name = cutOf(beats[back]); if (name || beats[back][0] === "c") return CUTS[name] ? name : ""; }
  return "";
}

/* ---------- 보여 주기 ---------- */

const ease = (t) => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, slow = (t) => 1 - (1 - t) ** 2.4, between = (from, to, t) => from.map((value, index) => value + (to[index] - value) * t);
// 컷씬이 다 드러나면 true. 마지막 그림은 이어지는 대화의 배경으로 남는다. 그림을 받지 못했으면 false 이고, 그때는 보스 그림 한 장이 대신 나온다.
// shown 이면 이미 본 장면이라 마지막 그림만 바로 놓는다(이어서 볼 때와 건너뛸 때).
async function playCut(name, alive, shown = false) {
  const plan = CUTS[name], stage = Number(name.split("-")[1]) || 0;
  if (!plan) return false;
  let arts;
  try { arts = await Promise.race([loadCut(name), new Promise((_, fail) => setTimeout(fail, 8_000))]); } catch { return false; }
  if (!alive()) return true;
  const layer = $("storyTalk"), box = $("talkCut");
  closePage();
  hideStoryCard();
  clearSceneTimers();
  dropCut();
  dressTalk();
  layer.classList.remove("hidden", "has-card", "is-asking", "is-logging", "is-tale", "is-thinking", "is-shown");
  layer.classList.add("has-cut", "is-cutting");
  box.innerHTML = '<div class="cut-frame"><div class="cut-stage"></div><canvas></canvas></div>';
  const canvas = box.querySelector("canvas"), low = Object.assign(document.createElement("canvas"), { width: VEIL_W, height: VEIL_H });
  const now = story.cut = { name, plan, stage, box, canvas, low, art: null, air: null, shot: null, since: 0, shut: 0, last: 0, frame: 0, still: FX.still, next: null, over: false };
  if (stage) { story.score = shown || now.still ? stage : 0; MUSIC.warm(stage); }
  followStory(true);
  for (let index = shown || now.still ? arts.length - 1 : 0; index < arts.length; index += 1) {
    const last = index === arts.length - 1, [ms, , , , air] = plan.shots[index];
    Object.assign(now, { art: arts[index], shot: plan.shots[index], air: now.still ? null : makeAir(air), since: performance.now() - (shown ? ms * 1.25 : now.over ? ms * .3 : 0), shut: 0, last });
    box.querySelector(".cut-stage").replaceChildren(arts[index]);
    cancelAnimationFrame(now.frame);
    drawCut(now.since);
    if (last && stage) { story.score = stage; MUSIC.follow(); if (!shown) now.sign = setTimeout(() => signCut(now), now.still ? 0 : ms * .34); }
    if (shown) break;
    await cutPause(now, now.still || now.over ? 1_500 : ms);
    if (story.cut !== now || !alive()) return true;
    if (last) break;
    if (now.over) { index = arts.length - 2; continue; }
    now.shut = performance.now();
    await cutPause(now, 460);
    if (story.cut !== now || !alive()) return true;
    if (now.over) index = arts.length - 2;
  }
  box.querySelector(".cut-name")?.classList.add("is-over");
  layer.classList.remove("is-cutting");
  return true;
}
const cutPause = (now, ms) => new Promise((done) => { const end = () => { clearTimeout(timer); now.next = null; done(); }, timer = setTimeout(end, ms); now.next = end; });
// 보스의 이름은 모습이 드러나는 동안 큰 글자로 한 자씩 떠오른다.
function signCut(now) {
  if (story.cut !== now || !now.last) return;
  const sign = Object.assign(document.createElement("b"), { className: `cut-name is-${now.plan.at || "low"}` }), name = taleText(storyBoss(now.stage)[0]);
  sign.dataset.raw = "";
  [...name].forEach((letter, index) => { const mark = Object.assign(document.createElement("i"), { textContent: letter === " " ? " " : letter }); mark.style.animationDelay = `${index * 110}ms`; sign.append(mark); });
  now.box.append(sign);
}
function drawCut(time) {
  const now = story.cut;
  if (!now) return;
  const { art, canvas, low, shot, air, still, last } = now, [ms, from, to, veil, , tall] = shot, w = canvas.clientWidth, h = canvas.clientHeight, t = time - now.since;
  if (!still) now.frame = requestAnimationFrame(drawCut);
  if (!w || !h) return;
  const [start, end] = h > w && tall ? tall : [from, to], [x, y, zoom] = still ? end : between(start, end, ease(Math.min(1, t / (last ? ms * 1.25 : ms + 460))));
  // 다 드러난 뒤에도 숨 쉬듯 아주 조금씩 움직인다.
  const breath = last && !still ? 1 + .018 * (1 - Math.cos(Math.max(0, t - ms * 1.25) / 5_200)) : 1, size = Math.max(w / art.naturalWidth, h / art.naturalHeight) * zoom * breath, iw = art.naturalWidth * size, ih = art.naturalHeight * size;
  const left = Math.min(0, Math.max(w - iw, w / 2 - x * iw)), top = Math.min(0, Math.max(h - ih, h / 2 - y * ih));
  art.style.transform = `translate(${left}px, ${top}px) scale(${size})`;
  const wide = Math.min(1_280, Math.round(w)), high = Math.round(wide * h / w), paint = canvas.getContext("2d");
  if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
  paint.clearRect(0, 0, wide, high);
  if (air) drawAir(paint, air, wide, high, time, Math.min(.05, (time - (now.tick || time)) / 1_000));
  now.tick = time;
  const [shape, ...rest] = [veil].flat(), open = VEILS[shape], p = still ? 2 : slow(Math.min(1, t / (ms * (last ? .62 : .5)))), shut = now.shut ? 1 - Math.min(1, (time - now.shut) / 420) : 1, done = p >= 1;
  // 보스가 다 드러난 뒤에는 둘레의 어둠이 천천히 조여 온다.
  const grip = last && now.stage ? Math.min(1, Math.max(0, t - ms * .5) / 9_000) * .62 : .12, data = low.getContext("2d").createImageData(VEIL_W, VEIL_H), dark = data.data;
  for (let row = 0, spot = 0; row < VEIL_H; row += 1) for (let column = 0; column < VEIL_W; column += 1, spot += 1) {
    const sx = (column + .5) / VEIL_W, sy = (row + .5) / VEIL_H, stain = veilStain[spot], edge = Math.max(0, Math.hypot((sx - .5) * 1.5, (sy - .44) * 1.35) - .42 + stain * .1) * 1.9 * grip;
    const light = done ? 1 : Math.min(1, Math.max(0, open(sx, sy, (sx * w - left) / iw, (sy * h - top) / ih, p, stain * .8 * (1 - p), ...rest)));
    dark[spot * 4 + 3] = 255 * (1 - light * shut * (1 - Math.min(.92, edge)));
  }
  low.getContext("2d").putImageData(data, 0, 0);
  paint.imageSmoothingQuality = "high";
  paint.drawImage(low, 0, 0, wide, high);
}
window.addEventListener("resize", () => { if (story.cut?.still) drawCut(performance.now()); });
// 누르면 다음 그림으로, 건너뛰면 바로 마지막 그림으로 간다.
function cutForward(all = false) {
  const now = story.cut;
  if (!now?.next) return false;
  if (all) now.over = true;
  now.next();
  return true;
}
function dropCut() {
  const now = story.cut;
  if (!now) return;
  story.cut = null;
  cancelAnimationFrame(now.frame);
  clearTimeout(now.sign);
  now.next?.();
  now.box.innerHTML = "";
  $("storyTalk").classList.remove("has-cut", "is-cutting");
}
