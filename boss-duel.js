"use strict";
// 보스의 기술이 벌이는 한 판을 화면에 보여 준다. 판의 내용은 서버(boss-round.js, boss-arts.js)가 정하고, 여기서는 그리고 누른 것을 보낸다.
// 물음이 있으면 위쪽 판에서 고르고, 몸으로 하는 판이면 얇은 줄 하나로 줄어들어 지도를 가리지 않는다.

const DUEL_INTRO_MS = 7_000, DUEL_RESULT_MS = 9_000, DUEL_CLUE_MS = 90_000;
const duel = { id: "", key: "", ask: "", sent: "", began: 0, ended: 0, picks: [], stop: null, timer: 0 };

// 서버가 보낸 글({ t, v })을 내 언어와 지금 테마의 말로 바꾼다.
function duelText(part) {
  if (part === null || part === undefined) return "";
  if (typeof part !== "object") return esc(String(part));
  if (part.n !== undefined) return `<b class="duel-name">${esc(LANG.t(part.n))}</b>`;
  if (part.p !== undefined) return esc(plainPlace(LANG.t(part.p)));
  if (part.w !== undefined) return esc(LANG.t(part.w));
  return storyText(part.t).replace(/\{(\d+)\}/g, (_, index) => duelText(part.v?.[index]));
}
function duelSend(pick) {
  const art = state.room?.story?.art;
  if (!art?.ask || duel.sent === art.ask.id) return;
  duel.sent = art.ask.id;
  $("bossArt").classList.add("is-sent");
  onlineSend("game.action", { action: "boss.answer", data: { ask: art.ask.id, pick } });
}
// 사이트의 보안 규칙이 글 안의 style 을 막으므로, data-css 에 적어 두고 그린 뒤에 입힌다.
function duelFill(box, html) {
  box.innerHTML = html;
  for (const part of box.querySelectorAll("[data-css]")) part.style.cssText = part.dataset.css;
}
const duelStop = () => { duel.stop?.(); duel.stop = null; };

/* ---------- 움직이는 그림 ---------- */

// 그림마다 { 처음 모양, 시작(상자, 단추 상자) → 멈추는 함수 } 를 돌려준다. 시각은 물음을 처음 본 때부터 잰다.
const DUEL_SCENES = {
  // 신호가 차례로 켜진다. 다 켜질 때까지는 누를 수 없다.
  lights: ({ steps }) => ({
    html: '<div class="duel-lights"><i class="is-red"></i><i class="is-yellow"></i><i class="is-green"></i></div>',
    start(box, picks) {
      const lamps = [...box.querySelectorAll("i")], timers = [];
      picks.classList.add("is-waiting");
      steps.forEach((step, index) => { timers.push(setTimeout(() => lamps[step].classList.add("is-on"), 700 + index * 850), setTimeout(() => lamps[step].classList.remove("is-on"), 1_250 + index * 850)); });
      timers.push(setTimeout(() => picks.classList.remove("is-waiting"), 800 + steps.length * 850));
      return () => timers.forEach(clearTimeout);
    },
  }),
  // 상자가 자리를 바꾼다. 상자를 바로 누른다.
  boxes: ({ count, prize, swaps }) => ({
    own: true,
    html: `<div class="duel-boxes" data-css="--n:${count}">${Array.from({ length: count }, (_, index) => `<button type="button" data-css="--at:${index}" aria-label="${index + 1}"${index === prize ? ' class="is-prize"' : ""}><u></u><s></s></button>`).join("")}</div>`,
    start(box) {
      const order = [...box.querySelectorAll("button")], timers = [], field = box.firstElementChild, pace = Math.max(330, 620 - swaps.length * 30);
      field.classList.add("is-open", "is-waiting");
      timers.push(setTimeout(() => field.classList.remove("is-open"), 1_500));
      swaps.forEach(([a, b], index) => timers.push(setTimeout(() => { [order[a], order[b]] = [order[b], order[a]]; order[a].style.setProperty("--at", a); order[b].style.setProperty("--at", b); }, 2_100 + index * pace)));
      timers.push(setTimeout(() => field.classList.remove("is-waiting"), 2_200 + swaps.length * pace));
      field.addEventListener("click", (event) => { const hit = event.target.closest("button"); if (hit && !field.classList.contains("is-waiting")) { hit.classList.add("is-picked"); duelSend(order.indexOf(hit)); } });
      return () => timers.forEach(clearTimeout);
    },
  }),
  // 숫자를 세다가 도중에 숨긴다. 0 에서 얼마나 어긋났는지를 보낸다.
  drop: ({ from, hide }) => ({
    html: '<div class="duel-count"></div>',
    press: () => duelSend(Date.now() - duel.began - from * 1_000),
    start(box) {
      const face = box.firstElementChild, draw = () => { const left = from - Math.floor((Date.now() - duel.began) / 1_000); face.textContent = left > hide ? left : "…"; face.classList.toggle("is-hidden", left <= hide); };
      draw();
      const timer = setInterval(draw, 100);
      return () => clearInterval(timer);
    },
  }),
  // 폭탄을 쥐고 있다. 터질 때가 가까우면 심장이 빨리 뛴다.
  hold: ({ least, boom }) => ({
    html: `<div class="duel-heart"><i></i><b>0.0</b><div class="duel-line"><u data-css="left:${Math.min(96, least / (boom + 2) * 100)}%"></u><s></s></div></div>`,
    press: () => duelSend(Math.round((Date.now() - duel.began) / 100) / 10),
    start(box) {
      const heart = box.querySelector("i"), clock = box.querySelector("b"), line = box.querySelector("s");
      let next = 0, done = false;
      const timer = setInterval(() => {
        const at = (Date.now() - duel.began) / 1_000;
        clock.textContent = at.toFixed(1); clock.classList.toggle("is-enough", at >= least); line.style.width = `${Math.min(100, at / (boom + 2) * 100)}%`;
        if (at >= next) { next = at + Math.max(.16, Math.min(.95, (boom - at) * .17)); heart.classList.remove("is-beat"); void heart.offsetWidth; heart.classList.add("is-beat"); }
        if (at >= boom && !done) { done = true; duelSend(boom + 1); }
      }, 60);
      return () => clearInterval(timer);
    },
  }),
  // 지휘자. 팔을 들고 멈춘 것은 쉬는 것이고, 고개를 숙이면 끝난 것이다.
  concert: ({ parts }) => ({
    html: '<div class="duel-stage"><svg viewBox="0 0 120 110" aria-hidden="true"><g class="duel-maestro"><path class="duel-coat" d="M49 47q11-7 22 0l4 31-6 30-7-24h-4l-7 24-6-30z"/><path class="duel-coat" d="M52 25c0-12 16-12 16 0 0 9-4 15-8 15s-8-6-8-15zM51 24c-3-13 21-17 20 1-4-7-14-7-20-1z"/><path class="duel-arm is-left" d="M51 51 37 58 28 42"/><path class="duel-arm is-right" d="M69 51 84 56l7-17"/><path class="duel-arm is-right duel-baton" d="M91 39 104 18"/></g></svg><div class="duel-bars"><i></i><i></i><i></i><i></i><i></i></div></div>',
    press: () => duelSend(Date.now() - duel.began),
    start(box) {
      const stage = box.firstElementChild, timers = [];
      let at = 0;
      const turn = (name, when) => timers.push(setTimeout(() => { stage.className = `duel-stage ${name}`; }, when));
      parts.forEach(([play, rest], index) => { turn("is-playing", at); at += play; turn(index === parts.length - 1 ? "is-bow" : "is-rest", at); at += rest; });
      return () => timers.forEach(clearTimeout);
    },
  }),
  // 줄다리기. 단추를 얼마나 눌렀는지 센다.
  mash: ({ need, lasts }) => ({
    html: '<div class="duel-rope"><u></u><b>0</b></div>',
    press(box) { box.count = (box.count || 0) + 1; box.querySelector("b").textContent = `${box.count}/${need}`; box.querySelector("u").style.width = `${Math.min(100, box.count / need * 100)}%`; if (box.count >= need) duelSend(box.count); },
    start(box) { box.querySelector("b").textContent = `0/${need}`; const timer = setTimeout(() => duelSend(box.count || 0), lasts); return () => clearTimeout(timer); },
  }),
  // 세 관 가운데 하나가 샌다. 새는 동안 누르면 막힌다.
  pipes: ({ leaks, gap }) => ({
    own: true,
    html: '<div class="duel-pipes"><button type="button" aria-label="1"><u></u></button><button type="button" aria-label="2"><u></u></button><button type="button" aria-label="3"><u></u></button><b></b></div>',
    start(box) {
      const pipes = [...box.querySelectorAll("button")], score = box.querySelector("b"), timers = [], open = [0, 0, 0];
      let hits = 0;
      const tell = () => { score.textContent = `${hits}/${leaks.length}`; };
      tell();
      leaks.forEach(([at, pipe], index) => timers.push(setTimeout(() => { open[pipe] = index + 1; pipes[pipe].className = "is-leaking"; }, at), setTimeout(() => { if (open[pipe] === index + 1) { open[pipe] = 0; pipes[pipe].className = ""; } }, at + gap)));
      timers.push(setTimeout(() => duelSend(hits), leaks.at(-1)[0] + gap + 400));
      box.addEventListener("pointerdown", (event) => { const at = pipes.indexOf(event.target.closest("button")); if (at < 0 || !open[at]) return; open[at] = 0; hits += 1; pipes[at].className = "is-shut"; tell(); });
      return () => timers.forEach(clearTimeout);
    },
  }),
  // 숨소리마다 불빛이 한 번 흔들린다. 다 들을 때까지는 고를 수 없다.
  breaths: ({ pulses }) => ({
    html: '<div class="duel-candle"><i></i></div>',
    start(box, picks) {
      const flame = box.querySelector("i"), timers = pulses.map((at) => setTimeout(() => { flame.classList.remove("is-breath"); void flame.offsetWidth; flame.classList.add("is-breath"); }, at));
      picks.classList.add("is-waiting");
      timers.push(setTimeout(() => picks.classList.remove("is-waiting"), pulses.at(-1) + 700));
      return () => timers.forEach(clearTimeout);
    },
  }),
  face: ({ sad }) => ({ html: `<div class="duel-face${sad ? " is-sad" : ""}"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34"/><path d="M22 30h10M48 30h10"/><path class="duel-mouth" d="${sad ? "M24 58q16-16 32 0" : "M22 48q18 20 36 0"}"/>${sad ? '<path class="duel-tear" d="M27 36q-5 8 0 12 5-4 0-12zM53 36q-5 8 0 12 5-4 0-12z"/>' : ""}<circle class="duel-nose" cx="40" cy="42" r="6"/></svg></div>`, start: () => null }),
};

/* ---------- 판 ---------- */

function duelOptions(ask) {
  return ask.options.map((option, index) => `<button type="button" data-duel-pick="${index}">${ask.many > 1 && !ask.repeat ? "<i></i>" : ""}<span>${duelText(option)}</span></button>`).join("");
}
function duelPress(event) {
  const ask = state.room?.story?.art?.ask, hit = event.target.closest("[data-duel-pick]"), board = $("bossArt");
  if (!ask || !hit || hit.closest(".is-waiting") || duel.sent === ask.id) return;
  const scene = ask.scene && DUEL_SCENES[ask.scene.kind]?.(ask.scene), index = Number(hit.dataset.duelPick);
  if (scene?.press) return scene.press(board.querySelector(".duel-scene"));
  if (ask.many <= 1) { hit.classList.add("is-picked"); return duelSend(index); }
  // 여러 개를 고르는 물음. 다 고르면 바로 보낸다. 잘못 고른 것은 다시 누르면 풀린다.
  if (!ask.repeat && duel.picks.includes(index)) duel.picks = duel.picks.filter((one) => one !== index);
  else duel.picks.push(index);
  if (ask.repeat) board.querySelector(".duel-said").textContent = `${duel.picks.length}/${ask.many}`;
  else for (const button of board.querySelectorAll("[data-duel-pick]")) { const at = duel.picks.indexOf(Number(button.dataset.duelPick)); button.classList.toggle("is-picked", at >= 0); button.querySelector("i").textContent = at >= 0 ? at + 1 : ""; }
  if (duel.picks.length >= ask.many) duelSend([...duel.picks]);
}
function duelBoard() {
  if (!$("bossArt")) {
    document.body.insertAdjacentHTML("beforeend", '<aside id="bossArt" class="boss-art" role="status" data-raw></aside>');
    $("bossArt").addEventListener("click", duelPress);
  }
  return $("bossArt");
}
const METER_NAMES = Object.freeze({ time: "남은 시간|Time left|残り時間", heat: "온도|Heat|温度" });
function duelMeter(meter) {
  if (!meter) return "";
  return `<div class="duel-meter is-${meter.kind || "plain"}">${METER_NAMES[meter.kind] ? `<small>${storyText(METER_NAMES[meter.kind])}</small>` : ""}<span>${meter.high ? `<s data-css="left:${meter.low / meter.of * 100}%;width:${(meter.high - meter.low) / meter.of * 100}%"></s>` : ""}<u data-css="width:${Math.min(100, meter.now / meter.of * 100)}%"></u></span><small>${meter.now}</small></div>`;
}

// 게임 화면을 그릴 때마다 부른다. 판을 그리고, 목표 줄에 적을 글이 있으면 돌려준다.
function showBossArt(tale) {
  const tech = STORY.ARTS[tale.world]?.[tale.stage], { art } = tale;
  if (!tech) return null;
  const now = Date.now(), board = duelBoard(), ask = art.ask;
  story.world = tale.world;
  if (art.id !== duel.id) {
    duelStop();
    Object.assign(duel, { id: art.id, key: "", ask: "", ended: art.result ? now - DUEL_RESULT_MS : 0, opened: now });
    if (!art.result && !playBossSfx(`${tale.world}-${tale.stage}`)) playSfx("danger");
  }
  if (art.result && !duel.ended) { duel.ended = now; if (art.result.good === false) playBossSfx(`${tale.world}-${tale.stage}`, .5); }
  const voting = state.game?.voteState?.status === "active", mode = voting && !art.result ? "" : art.result ? now - duel.ended < DUEL_RESULT_MS ? "result" : "" : ask ? "ask" : now - duel.opened < DUEL_INTRO_MS ? "intro" : "task", key = `${art.id}:${mode}:${ask?.id || ""}:${ask ? "" : art.turn}`;
  if (key !== duel.key) {
    duelStop();
    duel.key = key;
    board.dataset.world = tale.world;
    board.className = `boss-art is-${mode || "gone"}${mode ? " is-shown" : ""}${art.result ? art.result.good ? " is-won" : art.result.good === false ? " is-lost" : "" : ""}`;
    const head = `<small>${taleText(STORY.WORLDS[tale.world].boss[tale.stage][0])}</small><b class="duel-title">${storyText(tech[1])}</b>`, face = `<img src="${storyPicture(tale.stage, true)}" alt="" />`;
    if (mode === "result") duelFill(board, `${face}<div>${head}<p class="duel-said-line">${duelText(art.result.text)}</p>${art.result.lines.length ? `<ul>${art.result.lines.map((line) => `<li>${duelText(line)}</li>`).join("")}</ul>` : ""}</div>`);
    else if (mode === "intro") duelFill(board, `${face}<div>${head}<p>${storyText(tech[2])}</p><p class="duel-order">${duelText(art.order)}</p></div>`);
    else if (mode === "task") duelFill(board, `<div><p class="duel-order">${duelText(art.order)}</p><p class="duel-note"></p><div class="duel-gauge"></div></div>`);
    else if (mode === "ask") {
      const scene = ask.scene && DUEL_SCENES[ask.scene.kind]?.(ask.scene);
      Object.assign(duel, { ask: ask.id, began: now, picks: [] });
      duelFill(board, `${face}<div>${head}<p class="duel-order">${duelText(art.order)}</p><p class="duel-note"></p><div class="duel-gauge"></div>${scene ? `<div class="duel-scene">${scene.html}</div>` : ""}<p class="duel-ask">${duelText(ask.text)}${ask.repeat ? ` <em class="duel-said">0/${ask.many}</em>` : ""}</p>${scene?.own ? "" : `<div class="duel-picks" data-many="${ask.options.length}">${duelOptions(ask)}</div>`}<i class="duel-time" data-css="animation-duration:${Math.max(1, ask.until - ask.at)}ms"></i></div>`);
      if (scene) duel.stop = scene.start(board.querySelector(".duel-scene"), board.querySelector(".duel-picks"));
    }
    clearTimeout(duel.timer);
    if (mode === "intro" || mode === "result") duel.timer = setTimeout(() => state.room?.story?.art && showBossArt(state.room.story), (mode === "intro" ? DUEL_INTRO_MS : DUEL_RESULT_MS) + 50);
  }
  if (mode === "ask" || mode === "task") {
    const note = duelText(art.note), gauge = duelMeter(art.meter), line = board.querySelector(".duel-note"), bar = board.querySelector(".duel-gauge");
    if (line.saved !== note) { line.saved = note; line.innerHTML = note; }
    if (bar.saved !== gauge) { bar.saved = gauge; duelFill(bar, gauge); }
  }
  // 이겨서 얻은 단서는 목표 줄에 한동안 남긴다. 브론즈와 실버 보스만 단서를 준다.
  return art.result?.good && STORY.HOLES[tech[0]] && now - duel.ended < DUEL_CLUE_MS ? `<b>단서</b><span data-raw>${duelText(art.result.lines.find((line) => line.v?.[0]?.n && line.v?.[1]?.n) || art.result.text)}</span>` : null;
}
// 방을 나가거나 게임이 끝나면 판을 치운다.
function hideBossArt() {
  if (!duel.id) return;
  duelStop();
  Object.assign(duel, { id: "", key: "" });
  $("bossArt")?.remove();
}
// 기술이 닿는 자리를 지도에 표시한다. 끝난 뒤에는 단서가 되는 자리만 한동안 남는다.
function bossArtMarks(point) {
  const art = state.room?.story?.art;
  if (!art || art.id !== duel.id || art.result && Date.now() - duel.ended >= DUEL_CLUE_MS) return "";
  const zones = (art.zones || []).map((zone) => { const [x, y] = point(zone.x, zone.y).split(","); return `<rect class="map-art-zone" x="${x}" y="${y}" width="${zone.w / 10}" height="${zone.h / 10}"/>`; });
  return [...zones, ...art.spots.map((spot) => { const [x, y] = point(spot.x, spot.y).split(","); return `<circle class="map-art-spot" cx="${x}" cy="${y}" r="22"/>`; })].join("");
}
