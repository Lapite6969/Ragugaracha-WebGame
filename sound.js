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
    // 할 수 없는 일을 눌렀을 때
    error: (kit) => { for (const at of [0, .13]) { tone(kit, { from: 175, at, gain: .16, life: .11, type: "square" }); tone(kit, { from: 123, at, gain: .2, life: .11, type: "triangle" }); } },
    // 남이 나에게 쓴 스킬
    notice: (kit) => { bell(kit, 880, 0, .14, .5); air(kit, { from: 2600, to: 6000, gain: .05, life: .3, attack: .1 }); },
    // 버스 도착
    arrive: (kit) => { bell(kit, 988, 0, .2, .6); bell(kit, 784, .2, .2, .95); air(kit, { from: 5200, to: 1800, gain: .13, life: .32, at: .05, type: "highpass" }); },
    // 죽음과 위험
    slash: (kit) => { air(kit, { from: 7500, to: 900, gain: .55, life: .17, q: 1.4, wet: .3 }); tone(kit, { from: 2600, to: 1700, at: .02, gain: .1, life: .3, ring: 1.1, ratio: 1.47, wet: .5 }); thump(kit, .1, .75, 130, 34, .5); },
    dead: (kit) => {
      thump(kit, 0, .95, 160, 26, .95);
      air(kit, { from: 6000, to: 300, gain: .45, life: .5, wet: .5 });
      [196, 233, 277].forEach((note) => tone(kit, { from: note, to: note * .44, at: .08, gain: .11, life: 1.5, type: "sawtooth", wet: .6 }));
    },
    danger: (kit) => { for (const at of [0, .19, .78, .97]) thump(kit, at, at === 0 || at === .78 ? .7 : .48, 82, 40, .2); tone(kit, { from: 311, to: 294, gain: .07, life: 1.2, attack: .3, type: "sawtooth", wet: .4 }); },
    tick: (kit) => { tone(kit, { from: 1650, gain: .2, life: .045, type: "triangle" }); air(kit, { from: 4200, gain: .1, life: .025, q: 3 }); },
    boom: (kit) => { thump(kit, 0, 1, 170, 24, 1.1); air(kit, { from: 3200, to: 90, gain: .8, life: .95, type: "lowpass", q: .6, wet: .5 }); air(kit, { from: 700, to: 200, at: .14, gain: .3, life: .8, q: .7, wet: .4 }); },
    // 내 스킬
    skill: (kit) => { tone(kit, { from: 260, to: 1040, gain: .14, life: .34, type: "triangle", slide: .28, wet: .3 }); run(kit, [784, 988, 1175, 1568], .055, (k, note, at) => bell(k, note, .12 + at, .1, .55)); air(kit, { from: 1200, to: 8000, gain: .13, life: .42, attack: .18, wet: .3 }); },
    // 투표 제안
    gavel: (kit) => { for (const at of [0, .2]) { thump(kit, at, .6, 260, 90, .14); air(kit, { from: 1700, at, gain: .34, life: .04, q: 2, wet: .35 }); } },
    // 보상과 랭킹전, 틱택토 신청
    coin: (kit) => { tone(kit, { from: 988, gain: .13, life: .08, type: "square", wet: .15 }); tone(kit, { from: 1319, at: .07, gain: .13, life: .4, type: "square", wet: .3 }); bell(kit, 2637, .08, .07, .5); },
    fanfare: (kit) => {
      run(kit, [523, 659, 784, 1047], .1, (k, note, at) => { pluck(k, note, at, .2, .3, { wet: .4 }); pluck(k, note / 2, at, .12, .3); });
      [523, 659, 784, 1047, 1319].forEach((note) => tone(kit, { from: note, at: .42, gain: .08, life: 1.1, type: "triangle", wet: .5 }));
      run(kit, [2093, 2637, 3136], .08, (k, note, at) => bell(k, note, .5 + at, .06, .7));
    },
    matched: (kit) => {
      air(kit, { from: 200, to: 6000, gain: .3, life: .5, attack: .38, wet: .3 });
      thump(kit, .48, .95, 140, 30, .8);
      [294, 440, 587, 880].forEach((note) => tone(kit, { from: note, at: .48, gain: .09, life: 1.3, type: "sawtooth", wet: .6 }));
      bell(kit, 1760, .5, .1, 1.1);
    },
    turn: (kit) => { bell(kit, 880, 0, .18, .4); bell(kit, 1175, .1, .18, .4); bell(kit, 1760, .2, .16, .7); },
  };
  // 소리마다 크기를 고르게 맞추는 배율. 실제로 만들어 재어 본 값이다.
  const TRIM = { error: 1.5, notice: 2.34, arrive: 0.85, slash: 0.62, dead: 0.56, danger: 0.8, tick: 8.85, boom: 0.48, skill: 1.4, gavel: 1.2, coin: 1.43, fanfare: 1.19, matched: 0.33, turn: 0.76 };
  // 이어서 울리면 시끄러운 소리는 잠깐 쉬었다가 다시 낸다(밀리초).
  const REST = { notice: 1_200, danger: 8_000, tick: 300 }, BOSS_REST = 5_000;

  // 화면 스타일마다 다른 소리(world-sounds.js). 없는 소리는 기본 소리를 쓴다.
  // 보스의 기술 소리(boss-sounds.js)는 boss:<테마>-<편> 으로 부른다.
  let worlds = null, bosses = null;
  function recipeOf(name, world) {
    if (name.startsWith("boss:")) {
      const who = name.slice(5), recipe = (bosses ||= globalThis.BOSS_SOUNDS?.({ tone, air, bell, pluck, thump, run, shape, finish }) || null)?.[who];
      return recipe ? { recipe, trim: globalThis.BOSS_SOUND_TRIM[who] ?? 1 } : null;
    }
    if (world && !worlds) worlds = globalThis.WORLD_SOUNDS?.({ tone, air, bell, pluck, thump, run }) || null;
    const own = world && worlds?.[world]?.[name];
    return own ? { recipe: own, trim: globalThis.WORLD_SOUND_TRIM?.[world]?.[name] ?? 1 } : RECIPES[name] ? { recipe: RECIPES[name], trim: TRIM[name] } : null;
  }

  function play(name, level = 1) {
    const { recipe, trim } = recipeOf(name, globalThis.WORLD?.id) || {};
    if (!recipe || !(level > 0) || document.hidden) return;
    const now = performance.now();
    if (now - (lastAt.get(name) ?? -1e9) < (REST[name] ?? (name.startsWith("boss:") ? BOSS_REST : 60))) return;
    // 아직 한 번도 누르지 않은 화면에서는 브라우저가 소리를 막는다. 쌓아 두지 않고 건너뛴다.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!ready()) return;
    lastAt.set(name, now);
    recipe({ audio: context, out, echo, hiss, start: context.currentTime + .005, level: level * trim });
  }
  // <audio> 의 소리를 이 길로 내보낸다. 돌려받은 것의 gain 으로 크기를 바꾼다. 아직 소리를 낼 수 없으면 null.
  function route(audio) {
    if (!ready() || context.state !== "running") return null;
    const gate = context.createGain();
    context.createMediaElementSource(audio).connect(gate).connect(context.destination);
    return gate;
  }
  // 크기를 재는 시험에서 쓴다.
  async function render(name, level = 1, seconds = 2.4, world = "") {
    const audio = new OfflineAudioContext(2, 44_100 * seconds, 44_100), { recipe, trim } = recipeOf(name, world);
    recipe({ audio, ...wire(audio), start: .005, level: level * trim });
    return audio.startRendering();
  }
  // 휴대폰은 손을 뗄 때 깨워야 소리가 난다. 전화가 와서 멈춘 뒤에도 다시 깨운다.
  for (const type of ["pointerup", "touchend", "keydown"]) document.addEventListener(type, () => { if (context?.state !== "running") ready(); }, { passive: true, capture: true });
  return Object.freeze({ play, route, render, has: (name) => Boolean(recipeOf(name, globalThis.WORLD?.id)), names: Object.freeze(Object.keys(RECIPES)) });
})();
