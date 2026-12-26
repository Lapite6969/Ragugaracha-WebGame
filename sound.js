"use strict";

// 효과음. 소리 파일을 받지 않고 브라우저가 그 자리에서 만든다.
// 크기는 부르는 쪽(game.js playSfx)이 [게임 소리]에 맞춰 넘긴다.
const SOUND = (() => {
  const Context = window.AudioContext || window.webkitAudioContext;
  let context = null, out = null, echo = null, hiss = null;
  const lastAt = new Map();

  function noiseOf(audio) {
    const sheet = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), data = sheet.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
    return sheet;
  }
  // 작은 방의 울림
  function roomOf(audio) {
    const length = Math.round(audio.sampleRate * 1.3), sheet = audio.createBuffer(2, length, audio.sampleRate);
    for (let side = 0; side < 2; side += 1) {
      const data = sheet.getChannelData(side);
      for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 3.2;
    }
    return sheet;
  }
  // 소리를 모아 내보내는 길. 겹쳐도 찢어지지 않게 마지막에 눌러 준다.
  function wire(audio) {
    const press = audio.createDynamicsCompressor(), room = audio.createConvolver(), wet = audio.createGain(), dry = audio.createGain();
    press.threshold.value = -12;
    press.ratio.value = 5;
    press.attack.value = .003;
    press.release.value = .16;
    room.buffer = roomOf(audio);
    wet.gain.value = .5;
    dry.connect(press);
    room.connect(wet).connect(press);
    press.connect(audio.destination);
    return { out: dry, echo: room, hiss: noiseOf(audio) };
  }
  function ready() {
    if (!Context) return false;
    if (!context) {
      try { context = new Context({ latencyHint: "interactive" }); } catch { return false; }
      ({ out, echo, hiss } = wire(context));
    }
    if (context.state === "suspended") void context.resume().catch(() => {});
    return true;
  }

  /* ---------- 소리의 재료 ---------- */

  // kit = { audio, out, echo, hiss, start, level }
  function finish(kit, node, wet, pan) {
    if (pan && kit.audio.createStereoPanner) { const side = kit.audio.createStereoPanner(); side.pan.value = pan; node = node.connect(side); }
    node.connect(kit.out);
    if (wet) { const send = kit.audio.createGain(); send.gain.value = wet; node.connect(send).connect(kit.echo); }
  }
  function shape(kit, at, life, gain, attack) {
    const volume = kit.audio.createGain(), begin = kit.start + at;
    volume.gain.setValueAtTime(.0001, begin);
    volume.gain.exponentialRampToValueAtTime(Math.max(.0002, gain * kit.level), begin + attack);
    volume.gain.exponentialRampToValueAtTime(.0001, begin + Math.max(attack + .01, life));
    return volume;
  }
  // 음 하나. to를 주면 그 높이로 미끄러지고, ring을 주면 종처럼 울린다.
  function tone(kit, { from, to = 0, at = 0, life = .2, gain = .3, attack = .004, type = "sine", wet = 0, ring = 0, ratio = 3.5, pan = 0, slide = life }) {
    const voice = kit.audio.createOscillator(), begin = kit.start + at;
    voice.type = type;
    voice.frequency.setValueAtTime(from, begin);
    if (to) voice.frequency.exponentialRampToValueAtTime(to, begin + slide);
    if (ring) {
      const metal = kit.audio.createOscillator(), depth = kit.audio.createGain();
      metal.frequency.setValueAtTime(from * ratio, begin);
      if (to) metal.frequency.exponentialRampToValueAtTime(to * ratio, begin + slide);
      depth.gain.setValueAtTime(from * ring, begin);
      depth.gain.exponentialRampToValueAtTime(.01, begin + life * .7);
      metal.connect(depth).connect(voice.frequency);
      metal.start(begin);
      metal.stop(begin + life + .05);
    }
    finish(kit, voice.connect(shape(kit, at, life, gain, attack)), wet, pan);
    voice.start(begin);
    voice.stop(begin + life + .05);
  }
  // 바람, 물, 부딪침
  function air(kit, { from, to = 0, at = 0, life = .2, gain = .3, attack = .005, type = "bandpass", q = 1, wet = 0, pan = 0 }) {
    const source = kit.audio.createBufferSource(), filter = kit.audio.createBiquadFilter(), begin = kit.start + at;
    source.buffer = kit.hiss;
    source.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, begin);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, begin + life);
    finish(kit, source.connect(filter).connect(shape(kit, at, life, gain, attack)), wet, pan);
    source.start(begin, Math.random());
    source.stop(begin + life + .05);
  }
  const bell = (kit, from, at, gain = .2, life = .7, more = {}) => tone(kit, { from, at, gain, life, ring: 1.6, wet: .45, ...more });
  const pluck = (kit, from, at, gain = .22, life = .16, more = {}) => tone(kit, { from, at, gain, life, type: "triangle", wet: .15, ...more });
  const thump = (kit, at = 0, gain = .8, from = 150, to = 38, life = .42) => {
    tone(kit, { from, to, at, gain, life, slide: life * .55 });
    air(kit, { from: 900, to: 160, at, gain: gain * .4, life: .09, type: "lowpass" });
  };
  const run = (kit, notes, step, play) => notes.forEach((note, index) => play(kit, note, index * step, index));

  /* ---------- 효과음 ---------- */

  const RECIPES = {
    // 창과 단추
    open: (kit) => { pluck(kit, 523, 0, .16, .12); pluck(kit, 784, .045, .16, .18); air(kit, { from: 1200, to: 5200, gain: .1, life: .16, attack: .04 }); },
    close: (kit) => { pluck(kit, 659, 0, .14, .1); pluck(kit, 440, .045, .14, .15); air(kit, { from: 4200, to: 900, gain: .08, life: .14 }); },
    pick: (kit) => { pluck(kit, 988, 0, .15, .08); pluck(kit, 1319, .035, .12, .12); },
    confirm: (kit) => { [523, 659, 988].forEach((note, index) => pluck(kit, note, index * .035, .16, .26, { wet: .3 })); thump(kit, 0, .22, 170, 80, .12); },
    error: (kit) => { for (const at of [0, .13]) { tone(kit, { from: 175, at, gain: .16, life: .11, type: "square" }); tone(kit, { from: 123, at, gain: .2, life: .11, type: "triangle" }); } },
    pin: (kit) => { tone(kit, { from: 1400, to: 620, gain: .22, life: .1 }); thump(kit, .05, .3, 220, 90, .12); },
    join: (kit) => { pluck(kit, 587, 0, .18, .13); pluck(kit, 880, .08, .18, .22, { wet: .3 }); },
    leave: (kit) => { pluck(kit, 587, 0, .16, .13); pluck(kit, 392, .08, .16, .22, { wet: .3 }); },
    // 소식
    message: (kit) => { tone(kit, { from: 620, to: 980, gain: .2, life: .09, slide: .06 }); tone(kit, { from: 980, to: 1240, at: .07, gain: .13, life: .1, slide: .05 }); },
    post: (kit) => { air(kit, { from: 5200, gain: .3, life: .035, q: 2 }); air(kit, { from: 3000, gain: .26, life: .05, at: .07, q: 2 }); bell(kit, 1175, .13, .09, .35); },
    alert: (kit) => { bell(kit, 1319, 0, .17, .5); bell(kit, 1760, .12, .14, .75); },
    notice: (kit) => { bell(kit, 880, 0, .14, .5); air(kit, { from: 2600, to: 6000, gain: .05, life: .3, attack: .1 }); },
    // 이동
    depart: (kit) => {
      tone(kit, { from: 62, to: 118, gain: .3, life: .75, attack: .06, type: "sawtooth", slide: .6 });
      air(kit, { from: 300, to: 1500, gain: .3, life: .8, attack: .12, q: .8, wet: .1 });
      for (const at of [0, .15]) tone(kit, { from: 494, at, gain: .09, life: .1, type: "square" });
    },
    arrive: (kit) => { bell(kit, 988, 0, .2, .6); bell(kit, 784, .2, .2, .95); air(kit, { from: 5200, to: 1800, gain: .13, life: .32, at: .05, type: "highpass" }); },
    teleport: (kit) => {
      tone(kit, { from: 180, to: 1500, gain: .16, life: .36, type: "sawtooth", wet: .3 });
      air(kit, { from: 500, to: 7000, gain: .32, life: .4, attack: .16, q: 1.6, wet: .4 });
      run(kit, [1568, 2093, 2637], .05, (k, note, at) => bell(k, note, .34 + at, .08, .5));
    },
    // 죽음과 위험
    slash: (kit) => { air(kit, { from: 7500, to: 900, gain: .55, life: .17, q: 1.4, wet: .3 }); tone(kit, { from: 2600, to: 1700, at: .02, gain: .1, life: .3, ring: 1.1, ratio: 1.47, wet: .5 }); thump(kit, .1, .75, 130, 34, .5); },
    kill: (kit) => { thump(kit, 0, .7, 120, 32, .6); tone(kit, { from: 233, to: 110, at: .03, gain: .13, life: .8, type: "sawtooth", wet: .5 }); tone(kit, { from: 247, to: 116, at: .03, gain: .11, life: .8, type: "sawtooth", wet: .5 }); },
    dead: (kit) => {
      thump(kit, 0, .95, 160, 26, .95);
      air(kit, { from: 6000, to: 300, gain: .45, life: .5, wet: .5 });
      [196, 233, 277].forEach((note) => tone(kit, { from: note, to: note * .44, at: .08, gain: .11, life: 1.5, type: "sawtooth", wet: .6 }));
    },
    danger: (kit) => { for (const at of [0, .19, .78, .97]) thump(kit, at, at === 0 || at === .78 ? .7 : .48, 82, 40, .2); tone(kit, { from: 311, to: 294, gain: .07, life: 1.2, attack: .3, type: "sawtooth", wet: .4 }); },
    tick: (kit) => { tone(kit, { from: 1650, gain: .2, life: .045, type: "triangle" }); air(kit, { from: 4200, gain: .1, life: .025, q: 3 }); },
    boom: (kit) => { thump(kit, 0, 1, 170, 24, 1.1); air(kit, { from: 3200, to: 90, gain: .8, life: .95, type: "lowpass", q: .6, wet: .5 }); air(kit, { from: 700, to: 200, at: .14, gain: .3, life: .8, q: .7, wet: .4 }); },
    // 시설과 스킬
    powerdown: (kit) => { tone(kit, { from: 540, to: 34, gain: .26, life: 1, type: "sawtooth", wet: .2, slide: .9 }); air(kit, { from: 3600, to: 120, gain: .16, life: .8 }); thump(kit, .86, .6, 90, 30, .4); },
    powerup: (kit) => { tone(kit, { from: 55, to: 440, gain: .2, life: .6, type: "sawtooth", slide: .5 }); air(kit, { from: 300, to: 5000, gain: .13, life: .55, attack: .2 }); [523, 784, 1047].forEach((note) => pluck(kit, note, .5, .12, .5, { wet: .4 })); },
    water: (kit) => { for (let index = 0; index < 9; index += 1) tone(kit, { from: 320 + Math.random() * 520, to: 900 + Math.random() * 900, at: index * .07 + Math.random() * .04, gain: .15, life: .08, wet: .3 }); air(kit, { from: 800, to: 300, gain: .16, life: .75, attack: .1, q: .7 }); },
    skill: (kit) => { tone(kit, { from: 260, to: 1040, gain: .14, life: .34, type: "triangle", slide: .28, wet: .3 }); run(kit, [784, 988, 1175, 1568], .055, (k, note, at) => bell(k, note, .12 + at, .1, .55)); air(kit, { from: 1200, to: 8000, gain: .13, life: .42, attack: .18, wet: .3 }); },
    charged: (kit) => { bell(kit, 1047, 0, .11, .35); bell(kit, 1568, .07, .1, .5); },
    freeze: (kit) => { run(kit, [2637, 2093, 2349, 1760, 1976, 1397], .05, (k, note, at) => bell(k, note, at, .085, .6, { ratio: 2.76 })); air(kit, { from: 8000, to: 2500, gain: .16, life: .6, wet: .5 }); },
    hide: (kit) => { air(kit, { from: 3800, to: 260, gain: .28, life: .55, attack: .1, wet: .3 }); tone(kit, { from: 440, to: 130, gain: .13, life: .5, wet: .4 }); },
    quake: (kit) => { for (let index = 0; index < 6; index += 1) thump(kit, index * .11, .55 - index * .05, 74 + Math.random() * 30, 30, .3); air(kit, { from: 220, to: 90, gain: .6, life: 1, attack: .08, type: "lowpass", q: .8 }); },
    revive: (kit) => { run(kit, [523, 659, 784, 1047, 1319, 1568], .075, (k, note, at) => bell(k, note, at, .11, 1, { wet: .7 })); air(kit, { from: 2000, to: 7000, gain: .08, life: .9, attack: .4, wet: .5 }); },
    // 시설 일
    wrench: (kit) => { for (const at of [0, .09, .18]) { air(kit, { from: 2800, gain: .28, life: .04, at, q: 4 }); tone(kit, { from: 420, at, gain: .13, life: .05, type: "square" }); } bell(kit, 1175, .27, .16, .5); },
    slurp: (kit) => { tone(kit, { from: 380, to: 1100, gain: .16, life: .2, wet: .1 }); air(kit, { from: 700, to: 2600, gain: .2, life: .22, attack: .05, q: 3 }); bell(kit, 1047, .22, .14, .5); },
    pray: (kit) => { [392, 494, 587, 784].forEach((note, index) => tone(kit, { from: note, at: index * .03, gain: .08, life: 1.1, attack: .16, wet: .7 })); bell(kit, 1175, .1, .09, 1); },
    // 투표
    gavel: (kit) => { for (const at of [0, .2]) { thump(kit, at, .6, 260, 90, .14); air(kit, { from: 1700, at, gain: .34, life: .04, q: 2, wet: .35 }); } },
    stamp: (kit) => { thump(kit, 0, .6, 200, 62, .18); air(kit, { from: 1300, gain: .3, life: .05, q: 1.4, wet: .1 }); pluck(kit, 784, .07, .1, .2); },
    // 틱택토
    stone: (kit) => { air(kit, { from: 2300, gain: .36, life: .03, q: 5, wet: .2 }); tone(kit, { from: 740, to: 520, gain: .22, life: .07, type: "triangle", wet: .2 }); },
    // 보상과 랭킹전
    coin: (kit) => { tone(kit, { from: 988, gain: .13, life: .08, type: "square", wet: .15 }); tone(kit, { from: 1319, at: .07, gain: .13, life: .4, type: "square", wet: .3 }); bell(kit, 2637, .08, .07, .5); },
    fanfare: (kit) => {
      run(kit, [523, 659, 784, 1047], .1, (k, note, at) => { pluck(k, note, at, .2, .3, { wet: .4 }); pluck(k, note / 2, at, .12, .3); });
      [523, 659, 784, 1047, 1319].forEach((note) => tone(kit, { from: note, at: .42, gain: .08, life: 1.1, type: "triangle", wet: .5 }));
      run(kit, [2093, 2637, 3136], .08, (k, note, at) => bell(k, note, .5 + at, .06, .7));
    },
    sad: (kit) => { run(kit, [494, 440, 370, 294], .16, (k, note, at, index) => pluck(k, note, at, .19, index === 3 ? .8 : .24, { wet: .4 })); },
    matched: (kit) => {
      air(kit, { from: 200, to: 6000, gain: .3, life: .5, attack: .38, wet: .3 });
      thump(kit, .48, .95, 140, 30, .8);
      [294, 440, 587, 880].forEach((note) => tone(kit, { from: note, at: .48, gain: .09, life: 1.3, type: "sawtooth", wet: .6 }));
      bell(kit, 1760, .5, .1, 1.1);
    },
    phase: (kit) => { air(kit, { from: 400, to: 4200, gain: .26, life: .4, attack: .2, wet: .3 }); thump(kit, .26, .55, 150, 46, .4); [440, 659, 880].forEach((note) => pluck(kit, note, .26, .13, .5, { wet: .5 })); },
    turn: (kit) => { bell(kit, 880, 0, .18, .4); bell(kit, 1175, .1, .18, .4); bell(kit, 1760, .2, .16, .7); },
    ban: (kit) => { air(kit, { from: 6500, to: 1200, gain: .42, life: .22, q: 1.1, wet: .3 }); run(kit, [3100, 2500, 3700, 2100], .03, (k, note, at) => bell(k, note, .02 + at, .06, .28, { ratio: 1.41 })); thump(kit, .02, .6, 180, 46, .32); },
    lock: (kit) => { air(kit, { from: 2400, gain: .3, life: .04, q: 3 }); thump(kit, .05, .55, 210, 70, .18); [587, 880, 1175].forEach((note, index) => pluck(kit, note, .08 + index * .04, .15, .45, { wet: .4 })); },
    impact: (kit) => { thump(kit, 0, .95, 150, 28, .9); air(kit, { from: 5000, to: 200, gain: .4, life: .7, wet: .6 }); },
  };
  // 소리마다 크기를 고르게 맞추는 배율. 실제로 만들어 재어 본 값이다.
  const TRIM = { error: 0.87, pin: 0.71, message: 1.35, tick: 2.88, open: 0.8, close: 0.79, pick: 1.14, confirm: 0.72, join: 0.93, leave: 0.92, post: 1.12, quake: 0.65, notice: 1.12, alert: 0.84, depart: 0.72, slash: 0.43, arrive: 0.61, teleport: 1.64, kill: 0.53, dead: 0.48, danger: 0.56, boom: 0.46, powerdown: 0.46, water: 1.47, powerup: 0.98, hide: 1.45, charged: 0.98, skill: 1.28, freeze: 1.18, wrench: 0.88, slurp: 0.88, gavel: 0.6, stamp: 0.9, stone: 3.14, coin: 0.97, pray: 0.64, revive: 0.99, sad: 0.96, phase: 0.46, turn: 0.92, ban: 0.72, lock: 0.67, fanfare: 1.14, impact: 0.5, matched: 0.32 };
  // 이어서 울리면 시끄러운 소리는 잠깐 쉬었다가 다시 낸다(밀리초).
  const REST = { message: 900, post: 1_500, alert: 1_200, notice: 1_200, kill: 900, danger: 8_000, tick: 300, charged: 4_000, join: 250, leave: 250, open: 90, close: 90, stone: 120 };

  function play(name, level = 1) {
    const recipe = RECIPES[name];
    if (!recipe || !(level > 0) || document.hidden) return;
    const now = performance.now();
    if (now - (lastAt.get(name) ?? -1e9) < (REST[name] ?? 60)) return;
    // 아직 한 번도 누르지 않은 화면에서는 브라우저가 소리를 막는다. 쌓아 두지 않고 건너뛴다.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!ready()) return;
    lastAt.set(name, now);
    recipe({ audio: context, out, echo, hiss, start: context.currentTime + .005, level: level * TRIM[name] });
  }
  // 크기를 재는 시험에서 쓴다.
  async function render(name, level = 1, seconds = 2.4) {
    const audio = new OfflineAudioContext(2, 44_100 * seconds, 44_100);
    RECIPES[name]({ audio, ...wire(audio), start: .005, level: level * TRIM[name] });
    return audio.startRendering();
  }
  // 휴대폰은 손을 뗄 때 깨워야 소리가 난다. 전화가 와서 멈춘 뒤에도 다시 깨운다.
  for (const type of ["pointerup", "touchend", "keydown"]) document.addEventListener(type, () => { if (context?.state !== "running") ready(); }, { passive: true, capture: true });
  return Object.freeze({ play, render, names: Object.freeze(Object.keys(RECIPES)) });
})();
