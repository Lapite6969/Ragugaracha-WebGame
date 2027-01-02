"use strict";

// 보스마다 하나뿐인 기술의 소리. 소리 파일을 받지 않고 sound.js 의 재료로 그 자리에서 만든다.
// 이름은 <테마>-<편>이고 기술은 story-words.js 의 ARTS 와 같다. 같은 소리를 두 보스가 쓰지 않는다.
globalThis.BOSS_SOUNDS = ({ tone, air, bell, pluck, thump, run, shape, finish }) => {
  /* ---------- 재료 ---------- */
  // 점점 빨라지는(bend < 1) 때와 점점 느려지는(bend > 1) 때
  const rush = (count, length, bend = 1) => Array.from({ length: count }, (_, index) => length * (index / (count - 1)) ** bend);
  // 왼쪽에서 오른쪽으로 움직이는 소리. pan 을 [처음, 끝]으로 준다.
  const place = (kit, node, { at, life, wet, pan }) => {
    if (!Array.isArray(pan) || !kit.audio.createStereoPanner) { finish(kit, node, wet, Array.isArray(pan) ? 0 : pan); return; }
    const side = kit.audio.createStereoPanner(), begin = kit.start + at;
    side.pan.setValueAtTime(pan[0], begin);
    side.pan.linearRampToValueAtTime(pan[1], begin + life);
    finish(kit, node.connect(side), wet, 0);
  };
  // 높이가 떨리는 음. rate 는 1초에 떨리는 횟수, depth 는 떨리는 폭.
  const wobble = (kit, { from, to = from, at, life, rate, depth, type }) => {
    const voice = kit.audio.createOscillator(), shake = kit.audio.createOscillator(), width = kit.audio.createGain(), begin = kit.start + at;
    voice.type = type;
    voice.frequency.setValueAtTime(from, begin);
    voice.frequency.exponentialRampToValueAtTime(to, begin + life);
    shake.frequency.value = rate;
    width.gain.value = Math.max(from, to) * depth;
    shake.connect(width).connect(voice.frequency);
    for (const part of [voice, shake]) { part.start(begin); part.stop(begin + life + .05); }
    return voice;
  };
  const sway = (kit, { from, to, at = 0, life = 1, gain = .2, attack = .05, type = "sine", rate = 6, depth = .03, wet = .3, pan = 0 }) =>
    place(kit, wobble(kit, { from, to, at, life, rate, depth, type }).connect(shape(kit, at, life, gain, attack)), { at, life, wet, pan });
  // 지나가는 바람
  const sweep = (kit, { from, to, at = 0, life = .4, gain = .3, attack = .1, q = 1, type = "bandpass", wet = .2, pan = [-.9, .9] }) => {
    const source = kit.audio.createBufferSource(), filter = kit.audio.createBiquadFilter(), begin = kit.start + at;
    Object.assign(source, { buffer: kit.hiss, loop: true });
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, begin);
    filter.frequency.exponentialRampToValueAtTime(to, begin + life);
    place(kit, source.connect(filter).connect(shape(kit, at, life, gain, attack)), { at, life, wet, pan });
    source.start(begin, .3);
    source.stop(begin + life + .05);
  };
  // 사람 목소리 같은 소리. 입 모양(mouth)에서 다른 입 모양(then)으로 바뀐다. from 이 0 이면 속삭임이다.
  const MOUTHS = { a: [800, 1150, 2900], e: [420, 2000, 2650], i: [300, 2250, 3000], o: [450, 800, 2830], u: [325, 700, 2600], s: [2600, 4200, 6000] };
  const sing = (kit, { from = 0, to, at = 0, life = .4, gain = .2, attack = .04, mouth = "a", then = mouth, rate = 5.5, depth = .015, wet = .4, pan = 0 }) => {
    const begin = kit.start + at, out = shape(kit, at, life, gain, attack);
    let source;
    if (from) source = wobble(kit, { from, to, at, life, rate, depth, type: "sawtooth" });
    else { source = Object.assign(kit.audio.createBufferSource(), { buffer: kit.hiss, loop: true }); source.start(begin, at % 1); source.stop(begin + life + .05); }
    MOUTHS[mouth].forEach((note, index) => {
      const filter = kit.audio.createBiquadFilter(), share = kit.audio.createGain();
      filter.type = "bandpass";
      filter.Q.value = from ? 9 : 5;
      filter.frequency.setValueAtTime(note, begin);
      filter.frequency.exponentialRampToValueAtTime(MOUTHS[then][index], begin + life);
      share.gain.value = [1, .6, .25][index] * 2.2;
      source.connect(filter).connect(share).connect(out);
    });
    place(kit, out, { at, life, wet, pan });
  };
  const knock = (kit, at, from = 320, gain = .5, pan = 0) => { tone(kit, { from, to: from * .55, at, gain, life: .07, type: "triangle", pan }); air(kit, { from: from * 4, at, gain: gain * .5, life: .03, q: 2, pan }); };
  const chip = (kit, from, at, life = .09, gain = .12, more = {}) => tone(kit, { from, at, life, gain, type: "square", attack: .002, ...more });
  const metal = (kit, from, at, life = .9, gain = .16, ratio = 2.76, more = {}) => tone(kit, { from, at, life, gain, ring: 1.3, ratio, wet: .5, ...more });
  const link = (kit, at, from = 2100, gain = .1, pan = 0) => tone(kit, { from, at, life: .09, gain, ring: 1.5, ratio: 1.71, wet: .25, pan });
  const drop = (kit, at, from, to, gain = .25, life = .09, pan = 0) => tone(kit, { from, to, at, gain, life, slide: life * .7, wet: .35, pan });
  const scratch = (kit, at, from = 3800, gain = .25, life = .06) => air(kit, { from, to: from * 1.3, at, gain, life, attack: .015, q: 3, wet: .1 });

  return {
    /* ---------- 기본 테마 ---------- */
    // 빨간불: 신호음 세 번, 타이어가 미끄러지고 멈춘다
    "classic-4": (kit) => { for (const at of [0, .2, .4]) chip(kit, 960, at, .1, .12, { wet: .2 }); sway(kit, { from: 1850, to: 1480, at: .6, life: .72, gain: .05, type: "sawtooth", rate: 31, depth: .05 }); air(kit, { from: 3200, to: 2000, at: .6, gain: .34, life: .72, q: 6, wet: .3 }); thump(kit, 1.28, .8, 120, 42, .4); chip(kit, 100, .6, 1.5, .05); },
    // 눈 가린 밤: 차단기가 하나씩 내려가며 멀어지고, 전기가 꺼진 뒤 심장 소리만 남는다
    "classic-8": (kit) => { [0, .24, .46, .66, .84].forEach((at, index) => { knock(kit, at, 250 - index * 26, .7 - index * .08, -.8 + index * .4); thump(kit, at, .3, 120, 60, .12); }); tone(kit, { from: 190, to: 27, at: .9, life: 1.1, gain: .15, type: "sawtooth", wet: .4 }); thump(kit, 2.05, .55, 72, 36, .22); thump(kit, 2.3, .38, 66, 34, .22); },
    // 딸기잼 냄새: 킁킁거리고, 으르렁거리고, 달려든다
    "classic-12": (kit) => { for (const at of [0, .17]) air(kit, { from: 1500, to: 3300, at, gain: .34, life: .12, attack: .07, q: 1.6 }); sway(kit, { from: 82, to: 60, at: .42, life: .9, gain: .3, attack: .25, type: "sawtooth", rate: 27, depth: .2, wet: .2 }); air(kit, { from: 420, to: 700, at: .42, gain: .3, life: .9, attack: .4, q: .8 }); [0, .09, .2, .28, .38, .46].forEach((at, index) => thump(kit, 1.24 + at, .28 + index * .07, 190, 70, .09)); air(kit, { from: 5200, to: 800, at: 1.8, gain: .5, life: .1, q: 1.4, wet: .3 }); knock(kit, 1.8, 900, .5); },
    // 아홉 번째 목숨: 고양이 방울, 엇갈려 미끄러지는 아홉 음, 울음소리 하나
    "classic-14": (kit) => { [0, .06, .13].forEach((at, index) => link(kit, at, 3100 - index * 260, .12)); tone(kit, { from: 330, to: 990, at: .22, life: .55, gain: .09, type: "triangle", pan: -.6 }); tone(kit, { from: 990, to: 330, at: .22, life: .55, gain: .09, type: "triangle", pan: .6 }); run(kit, [392, 784, 466, 932, 587, 1175, 440, 880, 622], .058, (k, note, at, index) => pluck(k, note, .22 + at, .15, .14, { pan: index % 2 ? .7 : -.7 })); sing(kit, { from: 640, to: 470, at: .9, life: .42, gain: .16, mouth: "i", then: "a", attack: .08 }); bell(kit, 1245, 1.34, .1, .9); },
    // 생일 초대장: 끝 음이 어긋난 오르골, 종이 나팔, 터지는 촛불
    "classic-18": (kit) => { run(kit, [659, 784, 659, 880, 784, 622], .17, (k, note, at) => bell(k, note * 2, at, .11, .5)); sway(kit, { from: 380, to: 420, at: 1.08, life: .46, gain: .12, type: "square", rate: 24, depth: .07 }); thump(kit, 1.62, .9, 180, 40, .5); air(kit, { from: 900, to: 5000, at: 1.62, gain: .45, life: .35, wet: .4 }); [1.74, 1.83, 1.95].forEach((at) => scratch(kit, at, 4200, .2, .03)); },
    // 우산 속의 세 사람: 세 우산이 차례로 펴지고, 빗소리 아래로 낮은 세 음이 깔린다
    "classic-20": (kit) => { [[0, -.7], [.3, .7], [.6, 0]].forEach(([at, pan]) => { air(kit, { from: 380, to: 2700, at, gain: .55, life: .17, attack: .11, pan }); thump(kit, at + .14, .45, 170, 70, .14); }); air(kit, { from: 5200, at: .3, gain: .07, life: 2.1, attack: .7, type: "highpass", wet: .3 }); [73.4, 110, 155.6].forEach((note) => tone(kit, { from: note, at: .8, gain: .1, life: 1.6, attack: .4, type: "sawtooth", wet: .7 })); },
    // 세상에서 제일 큰 거짓말: 사람들이 웅성대다 비명이 겹치고, 뚝 끊긴 뒤 피아노 한 음
    "classic-26": (kit) => { rush(16, 1.25, .72).forEach((at, index) => sing(kit, { from: 230 + (index * 97) % 210 + index * 16, to: 300 + (index * 61) % 260 + index * 20, at, life: .2, gain: .07 + index * .008, mouth: "aeoia"[index % 5], then: "eaoua"[index % 5], pan: ((index * 7) % 9) / 4.5 - .9 })); tone(kit, { from: 520, to: 760, at: 0, life: .7, gain: .05, wet: .6 }); tone(kit, { from: 760, to: 520, at: .62, life: .75, gain: .05, wet: .6 }); pluck(kit, 110, 1.72, .5, 1.1, { wet: .5 }); pluck(kit, 116.5, 1.72, .25, 1, { wet: .5 }); },
    // 받아야 끝나는 전화: 옛날 전화벨이 두 번 울리고, 수화기를 들면 끊긴 소리
    "classic-27": (kit) => { for (const start of [0, .78]) for (const at of rush(13, .5)) bell(kit, Math.round(at * 24) % 2 ? 1480 : 1865, start + at, .1, .14, { wet: .3 }); knock(kit, 1.5, 420, .32); knock(kit, 1.58, 300, .26); tone(kit, { from: 400, at: 1.74, gain: .09, life: .55, attack: .01 }); tone(kit, { from: 450, at: 1.74, gain: .07, life: .55, attack: .01 }); },

    /* ---------- 호러 ---------- */
    // 마지막 승객: 달려오는 말발굽과 바퀴, 말 울음, 닫히는 마차 문
    "horror-4": (kit) => { [0, .09, .2, .44, .53, .64, .88, .97, 1.08].forEach((at, index) => { knock(kit, at, [300, 245, 190][index % 3], .28 + index * .05, -.6 + index * .07); thump(kit, at, .12 + index * .03, 130, 60, .08); }); air(kit, { from: 200, to: 420, gain: .5, life: 1.5, attack: .8, type: "lowpass" }); sing(kit, { from: 1250, to: 480, at: 1.1, life: .72, gain: .16, mouth: "e", then: "i", rate: 13, depth: .1, wet: .7 }); thump(kit, 1.95, 1, 140, 40, .4); knock(kit, 1.95, 200, .7); },
    // 불씨 삼키기: 타닥거리던 불이 숨에 빨려 들고, 꺼진다
    "horror-8": (kit) => { [0, .07, .19, .24, .4, .47, .62, .7].forEach((at, index) => air(kit, { from: 3000 + (index * 700) % 1900, at, gain: .34 - index * .03, life: .022, q: 4 })); air(kit, { from: 240, to: 2500, gain: .5, life: 1.2, attack: 1.1, q: .9, wet: .5 }); tone(kit, { from: 130, to: 330, gain: .12, life: 1.2, attack: 1.05, type: "triangle", wet: .5 }); air(kit, { from: 6000, to: 2400, at: 1.24, gain: .2, life: .5, type: "highpass" }); thump(kit, 1.26, 1, 76, 21, 1.3); },
    // 통금 종: 큰 종 하나, 발목으로 기어오는 쇠사슬, 잠기는 자물쇠
    "horror-12": (kit) => { metal(kit, 98, 0, 2.8, .36, 2.76); metal(kit, 233, 0, 1.6, .14, 1.19); thump(kit, 0, .6, 160, 60, .2); rush(10, .72, .75).forEach((at, index) => link(kit, 1.05 + at, 1250 + (index * 370) % 800, .09 + index * .008, .8 - index * .16)); knock(kit, 1.94, 260, .7); link(kit, 1.96, 900, .2); },
    // 눈 깜빡임: 깜빡, 밀려오는 안개, 왼쪽과 오른쪽 귀의 속삭임, 심장
    "horror-14": (kit) => { knock(kit, 0, 1900, .22); knock(kit, .15, 1500, .16); air(kit, { from: 2900, to: 420, at: .24, gain: .32, life: 1.1, attack: .85, q: .7, wet: .8 }); sing(kit, { at: 1.1, life: .34, gain: .2, mouth: "s", then: "e", pan: -.95 }); sing(kit, { at: 1.42, life: .4, gain: .2, mouth: "e", then: "s", pan: .95 }); thump(kit, 1.84, .5, 70, 34, .24); thump(kit, 2.08, .36, 66, 32, .24); },
    // 천막 뒤섞기: 촤르륵 섞이는 카드, 펄럭이는 천막, 음이 나간 회전목마 가락
    "horror-18": (kit) => { rush(26, .64, .8).forEach((at, index) => air(kit, { from: 2300 + index * 70, at, gain: .28, life: .016, q: 5, pan: index % 2 ? .5 : -.5 })); sweep(kit, { from: 500, to: 1900, at: .7, life: .26, gain: .5, attack: .1 }); [[392, .94, .2], [370, 1.12, .2], [466, 1.3, .2], [349, 1.5, .85]].forEach(([note, at, life]) => { sway(kit, { from: note, to: note * .97, at, life, gain: .09, type: "square", rate: 7, depth: .025, attack: .015, wet: .5 }); sway(kit, { from: note * 2, to: note * 1.9, at, life, gain: .04, rate: 7, depth: .03, wet: .5 }); }); },
    // 가면 나눠 주기: 나를 도는 속삭임, 다가오는 나무 가면 소리, 어긋난 두 종
    "horror-20": (kit) => { Array.from({ length: 11 }, (_, index) => sing(kit, { at: index * .12, life: .3, gain: .12 + index * .01, mouth: "seaso"[index % 5], then: "esoas"[index % 5], pan: Math.sin(index * 1.15) * .95 })); [900, 820, 750, 680].forEach((note, index) => knock(kit, 1.34 + index * .12, note, .3 + index * .1, index % 2 ? .7 : -.7)); metal(kit, 415, 1.86, 1.2, .15, 2.4); metal(kit, 427, 1.86, 1.2, .12, 2.4); },
    // 여섯 시 일 분 전: 똑딱 네 번, 퇴근 도장, 울리다 만 괘종
    "horror-27": (kit) => { [0, .25, .5, .75].forEach((at, index) => knock(kit, at, index % 2 ? 1100 : 1500, .4)); thump(kit, 1.02, .9, 210, 60, .16); air(kit, { from: 2400, at: 1, gain: .4, life: .05, q: 2 }); link(kit, 1.06, 880, .22); bell(kit, 659, 1.34, .16, .7); bell(kit, 523, 1.6, .16, .7); tone(kit, { from: 587, to: 250, at: 1.86, gain: .18, life: .85, ring: 1.6, slide: .8, wet: .6 }); },

    /* ---------- 핑크핑크 ---------- */
    // 안아 줘냥: 말랑한 포옹, 고양이 울음, 골골거리다 꽉 조인다
    "pink-4": (kit) => { drop(kit, 0, 300, 660, .3, .16); sing(kit, { from: 540, to: 800, at: .24, life: .26, gain: .2, mouth: "i", then: "a" }); sing(kit, { from: 800, to: 430, at: .46, life: .4, gain: .2, mouth: "a", then: "u" }); sway(kit, { from: 54, at: .86, life: 1, gain: .26, attack: .2, type: "sawtooth", rate: 23, depth: .35, wet: .1 }); tone(kit, { from: 210, to: 92, at: 1.4, life: .7, gain: .2, type: "triangle", attack: .1 }); sway(kit, { from: 900, to: 1500, at: 1.5, life: .5, gain: .035, type: "square", rate: 44, depth: .1 }); },
    // 자장가 한 소절: 느려지며 음이 처지는 오르골과 잠든 숨
    "pink-8": (kit) => { [[1047, 0], [880, .28], [784, .6], [640, .98], [548, 1.48]].forEach(([note, at], index) => { bell(kit, note, at, .17 - index * .015, .9 + index * .12, { wet: .6 }); tone(kit, { from: note / 2, to: note * .485, at, gain: .06, life: .8, type: "triangle", wet: .4 }); }); air(kit, { from: 480, to: 800, at: .5, gain: .14, life: .7, attack: .5, q: 1.4 }); air(kit, { from: 700, to: 320, at: 1.5, gain: .18, life: 1, attack: .25, q: 1.4 }); },
    // 커다란 돋보기: 반짝이며 다가가는 초점, 찰칵, 들켰다는 종
    "pink-12": (kit) => { run(kit, [1175, 1319, 1568, 1760, 2093, 2349, 2794], .05, (k, note, at) => bell(k, note, at, .07, .35)); tone(kit, { from: 300, to: 1500, at: .36, life: .52, gain: .16, slide: .48 }); tone(kit, { from: 150, to: 750, at: .36, life: .52, gain: .1, type: "triangle", slide: .48 }); for (const at of [.96, 1.04]) { air(kit, { from: 4200, at, gain: .5, life: .03, q: 2 }); knock(kit, at, 800, .2); } bell(kit, 1976, 1.16, .17, 1); bell(kit, 1480, 1.3, .13, 1); },
    // 꼭꼭 숨어라: 하나, 둘, 셋 세는 소리와 숨죽인 웃음, 다가오는 발소리
    "pink-14": (kit) => { [784, 880, 988].forEach((note, index) => { knock(kit, index * .36, 620, .36); bell(kit, note, index * .36, .15, .5); }); [740, 790, 700, 760, 650].forEach((note, index) => sing(kit, { from: note, to: note * .9, at: 1.16 + index * .095, life: .085, gain: .15, mouth: "i", attack: .01, pan: .4 })); thump(kit, 1.84, .5, 150, 70, .12); thump(kit, 2.08, .7, 150, 70, .12); },
    // 깜짝 선물 상자: 손잡이를 돌리는 가락, 잠깐 멈춤, 튀어나온 용수철
    "pink-18": (kit) => { run(kit, [523, 659, 587, 698, 659, 784], .13, (k, note, at) => { pluck(k, note * 2, at, .2, .18); air(k, { from: 2600, at: at + .065, gain: .14, life: .015, q: 4 }); }); sway(kit, { from: 170, to: 440, at: 1.04, life: .8, gain: .3, type: "triangle", rate: 11, depth: .3, attack: .01 }); drop(kit, 1.02, 400, 1500, .28, .08); [1.5, 1.66, 1.82].forEach((at) => drop(kit, at, 1500, 2300, .12, .04)); },
    // 답장 없는 편지: 펜촉, 접는 종이, 도장, 팽팽하게 당겨지는 실
    "pink-20": (kit) => { [0, .1, .17, .31, .38, .5, .57].forEach((at, index) => scratch(kit, at, 3300 + (index * 530) % 1500, .3, .05)); air(kit, { from: 1700, to: 5200, at: .74, gain: .3, life: .15, attack: .05 }); thump(kit, .98, .7, 190, 70, .16); tone(kit, { from: 290, to: 1240, at: 1.2, life: .48, gain: .12, type: "triangle", slide: .44, attack: .1 }); pluck(kit, 1245, 1.66, .28, .5, { wet: .6 }); pluck(kit, 622, 1.66, .2, .7, { wet: .6 }); },
    // 문 닫는 시간: 폐점 안내 종 네 음, 내려오는 셔터, 쿵
    "pink-27": (kit) => { [784, 659, 587, 392].forEach((note, index) => bell(kit, note, index * .27, .2, .8)); rush(20, .78, .9).forEach((at, index) => air(kit, { from: 1900 - index * 50, at: 1.12 + at, gain: .16 + index * .012, life: .035, q: 1.5 })); thump(kit, 1.98, 1, 150, 44, .5); link(kit, 2, 700, .2); },

    /* ---------- 사이버펑크 ---------- */
    // 교통 정체: 급정거 뒤로 겹겹이 쌓이는 경적
    "cyber-4": (kit) => { air(kit, { from: 5000, to: 1700, gain: .3, life: .34, q: 3 }); [[[370, 466], 0.1, .34, -.7], [[311, 392], .34, .5, .7], [[415, 523], .62, .28, -.2], [[277, 349, 440], .84, .95, .1]].forEach(([notes, at, life, pan]) => notes.forEach((note) => tone(kit, { from: note, at, life, gain: .07, type: "sawtooth", attack: .015, pan, wet: .3 }))); tone(kit, { from: 46, at: .1, life: 1.8, gain: .2, type: "sawtooth", attack: .3 }); },
    // 도시 소등: 전기가 바닥까지 빨려 내려가고, 마지막 불꽃
    "cyber-8": (kit) => { for (const [part, gain] of [[1, .14], [1.01, .1], [1.5, .06]]) tone(kit, { from: 660 * part, to: 34 * part, life: 1.6, gain, type: "sawtooth", slide: 1.5, wet: .3 }); air(kit, { from: 5000, to: 90, gain: .35, life: 1.6, type: "lowpass" }); [.42, .72, .96, 1.15].forEach((at) => knock(kit, at, 300, .4)); [1.74, 1.79, 1.9].forEach((at) => air(kit, { from: 6000, at, gain: .35, life: .035, q: 2, wet: .5 })); },
    // 드론 사냥: 왼쪽에서 날아와 위에 멈추고, 삑삑 겨눈다
    "cyber-12": (kit) => { for (const [note, gain] of [[176, .12], [264, .07]]) sway(kit, { from: note, to: note * 1.35, life: 1.9, gain, attack: .6, type: "sawtooth", rate: 42, depth: .07, pan: [-1, .2] }); sweep(kit, { from: 900, to: 1500, life: 1.9, gain: .14, attack: .7, pan: [-1, .2] }); for (const at of [1, 1.17]) tone(kit, { from: 2093, at, life: .11, gain: .14, wet: .5 }); chip(kit, 1760, 1.36, .5, .09, { wet: .4 }); },
    // 잔상: 네 곳에서 같은 소리가 흐려지고, 지지직거리다 찢어진다
    "cyber-14": (kit) => { [-.9, -.3, .3, .9].forEach((pan, index) => { tone(kit, { from: 700 * .95 ** index, to: 1900 * .95 ** index, at: index * .17, life: .12, gain: .2 - index * .035, type: "sawtooth", pan, wet: .5 }); bell(kit, 1400 * .95 ** index, index * .17 + .05, .05, .3, { pan }); }); rush(10, .44, .6).forEach((at, index) => chip(kit, index % 2 ? 92 : 124, .82 + at, .03, .2)); air(kit, { from: 800, to: 7500, at: 1.28, gain: .5, life: .2, attack: .13, q: 1.2 }); thump(kit, 1.46, .8, 170, 40, .4); },
    // 시한장치 돌리기: 휙 날아와 탁 잡히고, 점점 빨라지는 삐삐
    "cyber-18": (kit) => { sweep(kit, { from: 500, to: 2600, life: .3, gain: .5, attack: .14, pan: [-1, 0] }); knock(kit, .31, 420, .34); rush(13, 1.55, .6).forEach((at, index) => chip(kit, 1320, .42 + at, .045, .11 + index * .005, { wet: .2 })); chip(kit, 1760, 2.02, .26, .14, { wet: .4 }); },
    // 덮어쓰기: 거꾸로 쏟아지는 글자, 지우는 마찰음, 아무것도 없는 한 줄
    "cyber-20": (kit) => { run(kit, [1760, 1480, 1175, 988, 740, 587, 440, 330], .045, (k, note, at) => chip(k, note, at, .05, .13)); tone(kit, { from: 3200, to: 58, at: .42, life: .46, gain: .18, type: "sawtooth", slide: .42 }); air(kit, { from: 7000, to: 300, at: .42, gain: .3, life: .46 }); tone(kit, { from: 523, at: .98, life: .95, gain: .13, attack: .005 }); thump(kit, 1.9, .8, 110, 30, .5); },
    // 잔액 맞추기: 동전, 계산기, 열리는 돈통, 맞지 않는다는 소리 두 번
    "cyber-27": (kit) => { [[0, 2600], [.07, 3050], [.17, 2300], [.22, 2800]].forEach(([at, note]) => link(kit, at, note, .14)); [1047, 1319, 1047, 1568].forEach((note, index) => chip(kit, note, .36 + index * .09, .05, .1)); air(kit, { from: 1400, to: 3000, at: .82, gain: .3, life: .1 }); link(kit, .86, 1200, .2); bell(kit, 1568, .88, .15, .6); for (const at of [1.3, 1.56]) for (const note of [110, 117]) chip(kit, note, at, .2, .14); },

    /* ---------- 던전 ---------- */
    // 성문 돌진: 바닥을 긁는 철문, 세게 들이받는 쇳소리
    "dungeon-4": (kit) => { sway(kit, { from: 95, to: 140, life: .74, gain: .2, attack: .5, type: "sawtooth", rate: 17, depth: .15 }); air(kit, { from: 600, to: 1300, gain: .4, life: .74, attack: .55, q: 4 }); thump(kit, .78, 1.1, 130, 25, 1); metal(kit, 82, .78, 2, .32, 2.4); metal(kit, 277, .78, .9, .16, 1.47); [1.1, 1.24, 1.42].forEach((at, index) => knock(kit, at, 280 - index * 40, .35)); },
    // 끝나지 않는 앙코르: 오르간 두 화음과 쏟아지는 박수
    "dungeon-8": (kit) => { [[[110, 165, 233, 311], 0, .9], [[104, 156, 220, 330], .7, 1.5]].forEach(([notes, at, life]) => notes.forEach((note) => { tone(kit, { from: note, at, life, gain: .05, type: "square", attack: .04, wet: .6 }); tone(kit, { from: note * 2, at, life, gain: .05, attack: .04, wet: .6 }); })); rush(34, 1.3, .8).forEach((at, index) => air(kit, { from: 1300 + (index * 530) % 1500, at: 1 + at, gain: .13, life: .025, q: 1.6, pan: ((index * 5) % 9) / 4.5 - .9, wet: .2 })); },
    // 심판의 빛: 차오르는 합창, 하늘에서 내리꽂히는 세 줄기
    "dungeon-12": (kit) => { [392, 494, 587].forEach((note) => sing(kit, { from: note, at: 0, life: 1.9, gain: .07, attack: .7, mouth: "a", wet: .7 })); [[.55, -.7], [.95, .7], [1.35, 0]].forEach(([at, pan], index) => { tone(kit, { from: 2637, to: 440, at, life: .24, gain: .16 + index * .03, slide: .2, pan, wet: .4 }); thump(kit, at + .18, .5 + index * .18, 120, 44, .3); bell(kit, 1319, at + .18, .09, .7, { pan }); }); },
    // 그림자 갈아입기: 벗고 입는 옷자락, 자리를 맞바꾸는 두 음, 속삭임
    "dungeon-14": (kit) => { sweep(kit, { from: 700, to: 2600, life: .32, gain: .4, attack: .2, pan: [-.8, 0] }); sweep(kit, { from: 2600, to: 600, at: .34, life: .36, gain: .4, attack: .08, pan: [0, .8] }); sway(kit, { from: 147, to: 220, at: .45, life: 1.35, gain: .22, attack: .3, type: "triangle", rate: 4, pan: [-.95, .95] }); sway(kit, { from: 220, to: 147, at: .45, life: 1.35, gain: .22, attack: .3, type: "triangle", rate: 4.6, pan: [.95, -.95] }); sing(kit, { at: 1.3, life: .5, gain: .16, mouth: "u", then: "s" }); knock(kit, 1.9, 150, .6); },
    // 용암 고리: 부글부글 끓다가 솟구친다
    "dungeon-18": (kit) => { rush(11, 1.2, .78).forEach((at, index) => drop(kit, at, 80 + (index * 23) % 50, 190 + index * 14, .3, .1, index % 2 ? .5 : -.5)); air(kit, { from: 110, to: 520, gain: .7, life: 1.35, attack: 1.15, type: "lowpass" }); air(kit, { from: 3000, to: 180, at: 1.34, gain: .8, life: .95, type: "lowpass", wet: .3 }); thump(kit, 1.34, 1, 110, 27, .9); air(kit, { from: 5200, at: 1.4, gain: .08, life: .9, type: "highpass" }); },
    // 뒤집힌 거울: 올라간 소리가 그대로 거꾸로 돌아오고, 금이 간다
    "dungeon-20": (kit) => { const notes = [1047, 1319, 1568, 1976, 2637]; run(kit, notes, .085, (k, note, at) => bell(k, note, at, .13, .3, { pan: -.6 })); run(kit, [...notes].reverse(), .085, (k, note, at) => { tone(k, { from: note, at: .52 + at, life: .15, attack: .135, gain: .2, pan: .6, wet: .2 }); tone(k, { from: note * 1.5, at: .52 + at, life: .15, attack: .135, gain: .07, pan: .6 }); }); air(kit, { from: 5000, at: 1.12, gain: .5, life: .06, type: "highpass", wet: .4 }); [[1.12, 3300], [1.17, 4100], [1.26, 2700], [1.4, 3600]].forEach(([at, note]) => link(kit, at, note, .12)); tone(kit, { from: 87, at: 1.12, life: 1.1, gain: .3, attack: .02, type: "triangle", wet: .6 }); },
    // 빈 의자: 드르륵 끌리는 의자들, 잔을 두드리는 소리, 모두 앉은 쿵
    "dungeon-27": (kit) => { [[0, -.8], [.26, .6], [.48, -.3], [.66, .9]].forEach(([at, pan], index) => { sway(kit, { from: 200 + index * 22, to: 270 + index * 20, at, life: .19, gain: .16, type: "sawtooth", rate: 38, depth: .25, attack: .03, pan }); air(kit, { from: 1200, at, gain: .3, life: .19, q: 3, pan }); }); [.98, 1.12, 1.26].forEach((at) => bell(kit, 2349, at, .15, .5)); thump(kit, 1.66, .9, 115, 48, .35); knock(kit, 1.66, 230, .6); },

    /* ---------- 해적 ---------- */
    // 닻 내리기: 쏟아지는 쇠사슬, 물보라, 바닥을 친 닻
    "pirate-4": (kit) => { rush(18, .9, .72).forEach((at, index) => link(kit, at, 820 + (index * 290) % 640, .1 + index * .006, index % 2 ? .3 : -.3)); air(kit, { from: 300, to: 800, gain: .25, life: .95, attack: .8 }); air(kit, { from: 2600, to: 260, at: .97, gain: .8, life: .8, type: "lowpass", wet: .3 }); metal(kit, 74, 1.3, 2, .36, 2.4); thump(kit, 1.3, .9, 100, 30, .6); },
    // 초롱불 유혹: 성냥 긋는 소리마다 켜지는 따뜻한 세 음, 물방울
    "pirate-8": (kit) => { [[659, 0, -.7], [831, .42, .7], [988, .84, 0]].forEach(([note, at, pan]) => { air(kit, { from: 4300, to: 6500, at, gain: .16, life: .14, attack: .03, type: "highpass", pan }); sway(kit, { from: note, at: at + .06, life: 1.6 - at * .3, gain: .15, attack: .2, rate: 4.5, depth: .012, wet: .8, pan }); }); drop(kit, 1.62, 850, 1500, .14, .07, -.4); drop(kit, 1.86, 1000, 1700, .12, .07, .4); },
    // 함포 조준: 타들어 가는 심지, 포성, 날아가는 포탄, 먼 폭발
    "pirate-12": (kit) => { air(kit, { from: 5000, to: 7000, gain: .16, life: .52, attack: .1, type: "highpass" }); thump(kit, .54, 1.1, 155, 25, 1); air(kit, { from: 2600, to: 80, at: .54, gain: .8, life: .7, type: "lowpass", wet: .5 }); tone(kit, { from: 1550, to: 480, at: .9, life: .78, gain: .08, attack: .15, slide: .74, pan: .3, wet: .3 }); thump(kit, 1.7, .6, 100, 30, .6); air(kit, { from: 900, to: 100, at: 1.7, gain: .4, life: .6, type: "lowpass", pan: .5, wet: .8 }); },
    // 안개 노래: 미끄러지는 여자 목소리와 귀를 도는 소용돌이
    "pirate-14": (kit) => { sing(kit, { from: 440, to: 659, life: .95, gain: .17, attack: .25, mouth: "u", then: "a", depth: .02, wet: .9 }); sing(kit, { from: 659, to: 523, at: .8, life: 1.3, gain: .17, attack: .2, mouth: "a", then: "o", depth: .025, wet: .9 }); sing(kit, { from: 330, to: 392, at: .8, life: 1.3, gain: .1, attack: .3, mouth: "o", wet: .9, pan: -.5 }); [[0, -1, 1], [.6, 1, -1], [1.1, -1, 1], [1.5, 1, -1]].forEach(([at, left, right], index) => sweep(kit, { from: 260 + index * 90, to: 520 + index * 130, at, life: .62 - index * .05, gain: .3, attack: .25, pan: [left, right] })); },
    // 삐뚤어진 불꽃: 비틀거리며 오르는 휘파람, 펑, 타닥타닥, 짧게 하나 더
    "pirate-18": (kit) => { sway(kit, { from: 640, to: 2100, life: .62, gain: .13, rate: 9, depth: .09, pan: [-.9, .5] }); thump(kit, .64, .8, 190, 50, .4); air(kit, { from: 1800, to: 300, at: .64, gain: .5, life: .3, type: "lowpass" }); rush(15, .66, 1.4).forEach((at, index) => air(kit, { from: 4200 + (index * 810) % 2400, at: .74 + at, gain: .3 - index * .014, life: .02, q: 2, pan: ((index * 4) % 9) / 4.5 - .9 })); sway(kit, { from: 900, to: 1500, at: 1.36, life: .26, gain: .1, rate: 15, depth: .1, pan: [.8, -.3] }); thump(kit, 1.64, .6, 220, 60, .3); air(kit, { from: 2600, to: 500, at: 1.64, gain: .35, life: .25 }); },
    // 젖은 명부: 삐걱대는 배, 이름을 적는 펜, 뱃종 두 번, 물 떨어지는 소리
    "pirate-20": (kit) => { sway(kit, { from: 76, to: 57, life: .8, gain: .14, type: "sawtooth", rate: 11, depth: .25, attack: .15 }); [.16, .27, .35, .5, .6].forEach((at, index) => scratch(kit, at, 2100 + (index * 430) % 1000, .32, .08)); metal(kit, 831, .96, 1.2, .2, 2.76); metal(kit, 831, 1.15, 1.4, .2, 2.76); [98, 117].forEach((note) => sing(kit, { from: note, at: 1, life: 1.5, gain: .12, attack: .5, mouth: "o", wet: .9 })); drop(kit, 1.9, 700, 1300, .16); drop(kit, 2.12, 620, 1150, .12); },
    // 지도에 쏟은 잉크: 꿀럭꿀럭 쏟아지고, 철퍽, 천천히 번진다
    "pirate-27": (kit) => { [0, .18, .33, .45, .55].forEach((at, index) => { drop(kit, at, 150 + index * 16, 320 + index * 24, .36, .13); air(kit, { from: 500, at, gain: .14, life: .1, type: "lowpass" }); }); air(kit, { from: 1700, to: 200, at: .76, gain: .7, life: .26, type: "lowpass" }); thump(kit, .76, .6, 130, 50, .2); sweep(kit, { from: 800, to: 130, at: .86, life: 1.4, gain: .3, attack: .15, q: 1.5, pan: [-.5, .5] }); sway(kit, { from: 62, to: 52, at: .9, life: 1.3, gain: .3, attack: .3, rate: 3, depth: .05 }); },

    /* ---------- 우주 ---------- */
    // 전속력: 세 번 스쳐 지나가고, 늦게 오는 충격음
    "space-4": (kit) => { [[0, -1, 1], [.34, 1, -1], [.62, -1, 1]].forEach(([at, left, right], index) => { sweep(kit, { from: 3200, to: 450, at, life: .34, gain: .45 + index * .1, attack: .14, pan: [left, right] }); sway(kit, { from: 560 + index * 60, to: 190, at, life: .34, gain: .14, attack: .12, type: "sawtooth", rate: 20, depth: .02, pan: [left, right] }); }); thump(kit, 1.06, 1, 150, 28, .8); air(kit, { from: 1500, to: 100, at: 1.06, gain: .5, life: .6, type: "lowpass", wet: .6 }); },
    // 개기 일식: 별이 하나씩 꺼지고, 거대한 것이 낮게 지나간다
    "space-8": (kit) => { [2349, 1976, 1760, 1480, 1175].forEach((note, index) => bell(kit, note, index * .23, .13 - index * .02, .45, { wet: .7 })); tone(kit, { from: 64, to: 41, life: 2.3, gain: .5, attack: 1, wet: .3 }); tone(kit, { from: 97, to: 61, life: 2.3, gain: .07, attack: 1, type: "sawtooth", wet: .5 }); sweep(kit, { from: 160, to: 90, at: .2, life: 2.1, gain: .5, attack: 1, pan: [-.9, .9] }); },
    // 별 올가미: 머리 위를 점점 빠르게 돌다가 채찍처럼 감긴다
    "space-12": (kit) => { [0, .36, .67, .92, 1.12].forEach((at, index) => { sweep(kit, { from: 600 + index * 130, to: 1300 + index * 170, at, life: .34 - index * .03, gain: .34, attack: .14, q: 1.6, pan: index % 2 ? [1, -1] : [-1, 1] }); tone(kit, { from: 392 + index * 40, to: 500 + index * 50, at, life: .28, gain: .07, attack: .12, wet: .3 }); }); air(kit, { from: 7500, to: 1500, at: 1.4, gain: .7, life: .06, wet: .4 }); knock(kit, 1.4, 1500, .5); bell(kit, 1760, 1.45, .12, 1); },
    // 인원 점검: 한 명씩 세는 신호음, 비어 있는 한 자리, 헬멧 속의 숨
    "space-14": (kit) => { [-.9, -.45, 0, .45].forEach((pan, index) => chip(kit, 1047, index * .2, .08, .13, { pan, wet: .2 })); chip(kit, 262, 1.02, .42, .16, { pan: .9, wet: .4 }); air(kit, { from: 500, to: 950, at: 1.5, gain: .34, life: .42, attack: .32, q: 2.4 }); air(kit, { from: 900, to: 420, at: 1.98, gain: .34, life: .5, attack: .08, q: 2.4 }); },
    // 별의 온도: 서로 어긋난 채 달아오르는 음과 지글거림, 확 타오른다
    "space-18": (kit) => { [392, 415, 440, 466].forEach((note, index) => sway(kit, { from: note, to: note * 1.6, life: 1.72, gain: .08, attack: 1.3, rate: 7 + index, depth: .012, wet: .5, pan: index * .5 - .75 })); air(kit, { from: 3600, to: 7500, gain: .2, life: 1.72, attack: 1.5, type: "highpass" }); rush(12, 1.5, .7).forEach((at, index) => scratch(kit, at, 4600 + (index * 610) % 1800, .16, .025)); air(kit, { from: 2600, to: 300, at: 1.72, gain: .6, life: .6, type: "lowpass" }); thump(kit, 1.72, .7, 120, 40, .5); },
    // 영 번째 아침: 거꾸로 감기는 음들, 처음으로 돌아왔다는 종
    "space-20": (kit) => { run(kit, [1175, 988, 784, 659, 523, 392, 330], .125, (k, note, at) => { tone(k, { from: note, at, life: .125, attack: .112, gain: .22, type: "triangle", wet: .3 }); air(k, { from: note * 2, to: note * 4, at, life: .125, attack: .112, gain: .12 }); }); tone(kit, { from: 200, to: 900, at: .7, life: .24, gain: .1, attack: .2, type: "sawtooth" }); bell(kit, 784, 1.02, .22, 1.5, { wet: .6 }); tone(kit, { from: 98, at: 1.02, life: 1.3, gain: .22, attack: .02, wet: .4 }); },
    // 잡음 속의 노래: 채널을 돌리는 소리, 잡음 아래 숨은 네 음, 뚝
    "space-27": (kit) => { air(kit, { from: 2600, to: 1100, gain: .34, life: 2, attack: .02, q: .6 }); tone(kit, { from: 1900, to: 420, at: .1, life: .46, gain: .1 }); tone(kit, { from: 420, to: 1150, at: .6, life: .3, gain: .09 }); [.2, .33, .52, .74, .88].forEach((at) => air(kit, { from: 4000, at, gain: .35, life: .03, q: 1.5 })); [659, 784, 740, 587].forEach((note, index) => sway(kit, { from: note, at: 1.02 + index * .24, life: .42, gain: .16, attack: .05, rate: 6, depth: .01, wet: .6 })); knock(kit, 2.06, 700, .4); },

    /* ---------- 개발자 ---------- */
    // 서로 기다리기: 양쪽이 번갈아 부르다 함께 붙잡혀 멈춘다
    "dev-4": (kit) => { [0, .3, .56, .76].forEach((at, index) => { chip(kit, 440, at, .11 - index * .012, .13, { pan: -.9 }); chip(kit, 466, at + .14 - index * .02, .11 - index * .012, .13, { pan: .9 }); }); chip(kit, 440, .98, .8, .09, { pan: -.9 }); chip(kit, 466, .98, .8, .09, { pan: .9 }); knock(kit, 1.76, 180, .42, -.5); knock(kit, 1.79, 170, .42, .5); },
    // 오류 기록: 커다란 오류음, 멎어 가는 냉각 팬, 긴 삐 소리
    "dev-8": (kit) => { [196, 247, 294].forEach((note) => chip(kit, note, 0, .36, .09)); thump(kit, 0, .5, 120, 50, .2); sway(kit, { from: 230, to: 36, at: .36, life: 1.35, gain: .1, type: "sawtooth", rate: 9, depth: .03, wet: .1 }); air(kit, { from: 1100, to: 110, at: .36, gain: .36, life: 1.35, q: .8 }); tone(kit, { from: 1000, at: 1.78, life: .6, gain: .12, attack: .004 }); },
    // 중단점: 달리던 음이 한 음에서 얼어붙고, 카메라가 돌아본다
    "dev-12": (kit) => { run(kit, [523, 587, 659, 698, 784, 880], .07, (k, note, at) => chip(k, note, at, .055, .12)); tone(kit, { from: 1568, at: .44, life: .75, gain: .13, attack: .003, wet: .3 }); chip(kit, 784, .44, .03, .14); sway(kit, { from: 125, to: 190, at: 1.16, life: .4, gain: .1, type: "square", rate: 50, depth: .08, attack: .03, pan: [-.6, .6] }); for (const at of [1.66, 1.75]) { knock(kit, at, 1100, .35); air(kit, { from: 4600, at, gain: .3, life: .025, q: 3 }); } },
    // 중복 복사: 같은 소리가 점점 빨리, 점점 낮게 복사되다 걸린다
    "dev-14": (kit) => { [0, .22, .41, .57, .7, .81, .9, .97].forEach((at, index) => { const low = .955 ** index, pan = index % 2 ? .7 : -.7; chip(kit, 784 * low, at, .05, .12, { pan }); chip(kit, 1175 * low, at + .05, .05, .12, { pan }); }); rush(12, .5).forEach((at) => chip(kit, 540, 1.06 + at, .024, .13)); air(kit, { from: 1500, at: 1.06, gain: .2, life: .5, q: 4 }); },
    // 메모리 누수: 똑, 똑, 똑똑똑 새다가 배수구로 빨려 나간다
    "dev-18": (kit) => { [0, .38, .66, .86, 1, 1.1, 1.18].forEach((at, index) => drop(kit, at, 1400 - index * 60, 760 - index * 30, .26, .06, index % 2 ? .4 : -.4)); sway(kit, { from: 420, to: 74, at: 1.26, life: .95, gain: .28, rate: 15, depth: .35, attack: .05 }); air(kit, { from: 1500, to: 160, at: 1.26, gain: .5, life: .95, type: "lowpass", q: 3 }); },
    // 관리자 권한: 번호 네 개, 승인, 차례로 잠기는 무거운 빗장
    "dev-20": (kit) => { [[697, 1209], [770, 1336], [852, 1477], [941, 1336]].forEach((pair, index) => pair.forEach((note) => tone(kit, { from: note, at: index * .14, life: .09, gain: .09, attack: .003 }))); chip(kit, 1319, .62, .14, .11); [[.92, -.8], [1.12, .8], [1.34, 0]].forEach(([at, pan], index) => { thump(kit, at, .55 + index * .2, 150, 52, .2); link(kit, at + .01, 640 - index * 60, .22, pan); }); [55, 82.4, 110].forEach((note) => tone(kit, { from: note, at: 1.34, life: 1.1, gain: .1, attack: .02, type: "sawtooth", wet: .5 })); },
    // 주사선: 왼쪽에서 오른쪽으로 훑는 선, 낮게 떨리며 꺼지는 화면
    "dev-27": (kit) => { sweep(kit, { from: 450, to: 4200, life: 1.4, gain: .42, attack: .3, q: 2, pan: [-1, 1] }); rush(12, 1.3).forEach((at, index) => chip(kit, 131, at, .03, .16, { pan: -1 + index / 5.5 })); sway(kit, { from: 62, to: 48, at: 1.46, life: .85, gain: .6, rate: 27, depth: .5, attack: .005, type: "triangle" }); knock(kit, 1.46, 260, .5); },
  };
};
// 실제로 만들어 사람 귀에 들리는 크기를 재고 맞춘 배율. 어느 보스의 소리나 크기가 같다.
globalThis.BOSS_SOUND_TRIM = {
  "classic-4": 0.52, "classic-8": 0.95, "classic-12": 0.9, "classic-14": 2.63, "classic-18": 0.44, "classic-20": 1.13, "classic-26": 0.53, "classic-27": 1.88,
  "horror-4": 0.44, "horror-8": 0.24, "horror-12": 0.49, "horror-14": 0.95, "horror-18": 2.36, "horror-20": 1.28, "horror-27": 0.79,
  "pink-4": 1.73, "pink-8": 1.32, "pink-12": 1, "pink-14": 0.98, "pink-18": 1.22, "pink-20": 1.04, "pink-27": 0.38,
  "cyber-4": 1.77, "cyber-8": 1.18, "cyber-12": 2.38, "cyber-14": 0.54, "cyber-18": 1.91, "cyber-20": 0.46, "cyber-27": 1.34,
  "dungeon-4": 0.21, "dungeon-8": 1.35, "dungeon-12": 0.53, "dungeon-14": 1.35, "dungeon-18": 0.26, "dungeon-20": 0.84, "dungeon-27": 0.5,
  "pirate-4": 0.27, "pirate-8": 1.61, "pirate-12": 0.23, "pirate-14": 2.3, "pirate-18": 0.56, "pirate-20": 1.07, "pirate-27": 0.83,
  "space-4": 0.3, "space-8": 0.45, "space-12": 1.27, "space-14": 3.29, "space-18": 0.49, "space-20": 0.7, "space-27": 1.26,
  "dev-4": 2.71, "dev-8": 2.03, "dev-12": 1.84, "dev-14": 3.67, "dev-18": 0.9, "dev-20": 0.52, "dev-27": 0.64,
};
