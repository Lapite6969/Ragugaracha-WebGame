"use strict";

// 화면 스타일마다 다른 효과음. 소리 파일을 받지 않고 sound.js 의 재료로 그 자리에서 만든다.
// 울리는 때는 모든 스타일이 같고 소리만 다르다. 크기는 WORLD_SOUND_TRIM 으로 기본 화면의 같은 소리에 맞춘다.
globalThis.WORLD_SOUNDS = ({ tone, air, bell, pluck, thump, run }) => {
  /* ---------- 악기 ---------- */
  const knock = (kit, at = 0, from = 320, gain = .5) => { tone(kit, { from, to: from * .55, at, gain, life: .07, type: "triangle" }); air(kit, { from: from * 4, at, gain: gain * .5, life: .03, q: 2 }); };
  const pop = (kit, at = 0, from = 500, to = 1100, gain = .3, life = .07) => tone(kit, { from, to, at, gain, life, slide: life * .7 });
  const chip = (kit, from, at = 0, life = .09, gain = .16, to = 0) => tone(kit, { from, to, at, life, gain, type: "square", attack: .002 });
  const horn = (kit, from, at = 0, life = .7, gain = .13) => { for (const [part, share] of [[1, 1], [1.006, .7], [2, .35]]) tone(kit, { from: from * part, at, life, gain: gain * share, attack: .07, type: "sawtooth", wet: .3 }); };
  const squeeze = (kit, from, at = 0, life = .26, gain = .1) => { for (const part of [1, 1.008, 1.5]) tone(kit, { from: from * part, at, life, gain: part === 1.5 ? gain * .5 : gain, attack: .02, type: "square", wet: .15 }); };
  const choir = (kit, from, at = 0, life = 1.6, gain = .12) => { for (const part of [1, 1.005, .995]) tone(kit, { from: from * part, at, life, gain, attack: .25, type: "triangle", wet: .7 }); };
  const metal = (kit, from, at = 0, life = .9, gain = .16, ratio = 2.76) => tone(kit, { from, at, life, gain, ring: 1.3, ratio, wet: .5 });
  const synth = (kit, from, at = 0, life = .22, gain = .1, to = 0) => { tone(kit, { from, to, at, life, gain, type: "sawtooth", wet: .25 }); tone(kit, { from: from * 1.01, to: to && to * 1.01, at, life, gain: gain * .8, type: "sawtooth" }); };
  const wave = (kit, at = 0, life = 1.8, gain = .3) => air(kit, { from: 300, to: 1400, at, life, gain, attack: life * .4, q: .5, wet: .4 });
  const creak = (kit, at = 0, gain = .08) => [0, .05, .11, .16, .23].forEach((step, index) => tone(kit, { from: 92 + index * 9, to: 80 + index * 13, at: at + step, life: .07, gain, type: "sawtooth", wet: .3 }));

  return {
    /* 호러: 녹슨 쇠, 낡은 태엽, 먼 종소리 */
    horror: {
      click: (kit) => { knock(kit, 0, 190, .5); air(kit, { from: 900, gain: .12, life: .04 }); },
      key: (kit) => { air(kit, { from: 1700, gain: .3, life: .025, q: 2 }); knock(kit, .004, 240, .2); },
      start: (kit) => { metal(kit, 110, 0, 2.3, .34, 2.4); air(kit, { from: 250, to: 900, gain: .3, life: 2.2, attack: 1, q: .8, wet: .6 }); thump(kit, 0, .7, 90, 30, .9); creak(kit, .9, .05); },
      win: (kit) => { [147, 220, 294, 370].forEach((note, index) => choir(kit, note, index * .22, 2 - index * .2)); metal(kit, 587, 1, 1.3, .12, 2.4); },
      lose: (kit) => { run(kit, [220, 208, 165, 110], .28, (k, note, at) => tone(k, { from: note, to: note * .94, at, life: 1, gain: .13, type: "sawtooth", attack: .04, wet: .7 })); thump(kit, 1, 1, 90, 24, 1.2); metal(kit, 82, 1, 1.6, .3, 2.4); },
      error: (kit) => { knock(kit, 0, 130, .6); knock(kit, .14, 110, .6); creak(kit, .02, .05); },
      notice: (kit) => { air(kit, { from: 3200, to: 1500, gain: .3, life: .4, attack: .16, q: 4, wet: .6 }); tone(kit, { from: 622, to: 587, gain: .08, life: .6, attack: .05, wet: .7 }); },
      arrive: (kit) => { tone(kit, { from: 58, to: 46, gain: .3, life: .8, type: "sawtooth", attack: .15 }); air(kit, { from: 300, to: 160, gain: .25, life: .8, attack: .1, q: .7 }); thump(kit, .62, .7, 140, 50, .25); },
      slash: (kit) => { air(kit, { from: 6500, to: 700, gain: .55, life: .2, q: 1.6, wet: .5 }); tone(kit, { from: 3300, to: 2300, at: .02, gain: .1, life: .5, ring: 1.4, ratio: 1.41, wet: .7 }); thump(kit, .12, .9, 110, 30, .6); },
      dead: (kit) => { metal(kit, 82, 0, 2.2, .4, 2.4); thump(kit, 0, .9, 120, 24, 1); air(kit, { from: 1800, to: 200, gain: .4, life: 1.2, attack: .1, wet: .7 }); [156, 165].forEach((note) => tone(kit, { from: note, to: note * .5, at: .1, gain: .1, life: 1.8, type: "sawtooth", wet: .7 })); },
      danger: (kit) => { for (const at of [0, .24, .9, 1.14]) thump(kit, at, at === 0 || at === .9 ? .8 : .5, 70, 34, .24); air(kit, { from: 500, to: 1500, gain: .16, life: 1.3, attack: 1, q: 3, wet: .6 }); [311, 330].forEach((note) => tone(kit, { from: note, gain: .05, life: 1.4, attack: .4, type: "sawtooth", wet: .6 })); },
      boom: (kit) => { thump(kit, 0, 1, 140, 20, 1.3); air(kit, { from: 2400, to: 70, gain: .8, life: 1.1, type: "lowpass", q: .6, wet: .6 }); metal(kit, 65, .05, 2, .3, 2.4); },
      tick: (kit) => { knock(kit, 0, 900, .3); },
      skill: (kit) => { air(kit, { from: 200, to: 3800, gain: .3, life: .55, attack: .42, wet: .5 }); [233, 277, 330].forEach((note) => tone(kit, { from: note, to: note * 1.06, at: .3, gain: .09, life: .9, attack: .12, wet: .7 })); },
      gavel: (kit) => { for (const at of [0, .22, .5]) { knock(kit, at, 210, .7); metal(kit, 740, at, .35, .06, 1.7); } },
      coin: (kit) => { bell(kit, 622, 0, .16, .8, { wet: .6 }); bell(kit, 740, .13, .14, 1, { wet: .6 }); },
      fanfare: (kit) => run(kit, [622, 740, 932, 740, 1245], .17, (k, note, at) => bell(k, note, at, .15, 1, { wet: .6 })),
      matched: (kit) => { creak(kit, 0, .09); creak(kit, .24, .09); thump(kit, .5, 1, 130, 28, .9); metal(kit, 147, .5, 1.6, .26, 2.4); },
      turn: (kit) => { bell(kit, 740, 0, .15, .8, { wet: .6 }); bell(kit, 622, .2, .15, 1.1, { wet: .6 }); },
    },
    /* 핑크: 오르골, 방울, 장난감 */
    pink: {
      click: (kit) => pop(kit, 0, 520, 1150, .3, .06),
      key: (kit) => pop(kit, 0, 900, 1500, .2, .035),
      start: (kit) => { run(kit, [784, 988, 1175, 1568, 1976, 2349], .09, (k, note, at) => bell(k, note, at, .16, .8)); pop(kit, .56, 500, 1400, .2, .12); },
      win: (kit) => { run(kit, [1047, 1047, 1319, 1568, 1319, 1568, 2093], .13, (k, note, at) => { bell(k, note, at, .15, .6); pluck(k, note / 2, at, .14, .22); }); },
      lose: (kit) => run(kit, [784, 740, 698, 587], .26, (k, note, at) => tone(k, { from: note, to: note * .92, at, life: .32, gain: .2, type: "triangle", wet: .3 })),
      error: (kit) => { for (const at of [0, .12]) tone(kit, { from: 620, to: 310, at, gain: .22, life: .11, type: "triangle" }); },
      notice: (kit) => { bell(kit, 1319, 0, .14, .4); bell(kit, 1760, .1, .14, .6); },
      arrive: (kit) => { for (const at of [0, .16, .32]) { knock(kit, at, 620, .22); bell(kit, 2093, at, .1, .25); bell(kit, 2637, at + .05, .08, .25); } },
      slash: (kit) => { tone(kit, { from: 760, to: 170, gain: .3, life: .2, type: "triangle" }); thump(kit, .05, .6, 200, 80, .2); air(kit, { from: 1200, to: 300, gain: .3, life: .14, type: "lowpass" }); },
      dead: (kit) => { thump(kit, 0, .5, 190, 70, .25); run(kit, [523, 494, 466, 392], .24, (k, note, at) => tone(k, { from: note, to: note * .9, at: .12 + at, life: .34, gain: .22, type: "triangle", wet: .4 })); },
      danger: (kit) => { for (const at of [0, .24, .48, .72]) { pluck(kit, 659, at, .24, .12); pluck(kit, 554, at + .12, .24, .12); } },
      tick: (kit) => pop(kit, 0, 1500, 2300, .3, .035),
      boom: (kit) => { [0, .05, .09, .16, .22, .31, .42].forEach((at, index) => pop(kit, at, 260 + index * 70, 900 + index * 120, .3, .09)); thump(kit, 0, .8, 170, 50, .5); air(kit, { from: 1800, to: 300, gain: .3, life: .5, type: "lowpass" }); },
      skill: (kit) => { run(kit, [1175, 1568, 1976, 2349, 3136], .06, (k, note, at) => bell(k, note, at, .12, .7)); pop(kit, 0, 400, 1600, .16, .22); },
      gavel: (kit) => { for (const at of [0, .12, .24, .36]) bell(kit, at % .24 ? 1319 : 1175, at, .16, .35); },
      coin: (kit) => { pluck(kit, 1568, 0, .2, .1); bell(kit, 2093, .08, .16, .5); },
      fanfare: (kit) => { run(kit, [784, 784, 1047, 1319, 1568], .12, (k, note, at) => { chip(k, note, at, .16, .08); bell(k, note * 2, at, .08, .5); }); [1047, 1319, 1568].forEach((note) => pluck(kit, note, .62, .14, .8, { wet: .4 })); },
      matched: (kit) => { tone(kit, { from: 300, to: 1500, gain: .16, life: .42, type: "triangle" }); run(kit, [1047, 1319, 1568, 2093], .05, (k, note, at) => bell(k, note, .42 + at, .15, 1)); },
      turn: (kit) => run(kit, [1047, 1319, 1568], .1, (k, note, at) => bell(k, note, at, .16, .5)),
    },
    /* 사이버펑크: 신시사이저, 레이저, 잡음 */
    cyber: {
      click: (kit) => { chip(kit, 1500, 0, .035, .16, 820); air(kit, { from: 6000, gain: .08, life: .02, type: "highpass" }); },
      key: (kit) => chip(kit, 2500, 0, .02, .14),
      start: (kit) => { synth(kit, 70, 0, .75, .16, 560); air(kit, { from: 300, to: 7000, gain: .22, life: .75, attack: .6 }); run(kit, [220, 330, 440, 660, 880], .07, (k, note, at) => synth(k, note, .7 + at, .3, .09)); thump(kit, .7, 1, 150, 32, .8); },
      win: (kit) => { run(kit, [330, 440, 554, 660, 554, 660, 880], .1, (k, note, at) => synth(k, note, at, .2, .1)); [220, 330, 440, 554].forEach((note) => synth(kit, note, .7, 1.3, .06)); thump(kit, .7, .8, 130, 36, .6); },
      lose: (kit) => { synth(kit, 440, 0, 1.3, .16, 38); [.1, .22, .27, .5, .55, .8].forEach((at) => air(kit, { from: 4200, at, gain: .22, life: .035, q: 3 })); thump(kit, 1.1, .8, 90, 26, .7); },
      error: (kit) => { for (const at of [0, .08, .16]) chip(kit, 110, at, .055, .2); },
      notice: (kit) => { chip(kit, 1200, 0, .05, .1); chip(kit, 1600, .07, .08, .1); air(kit, { from: 5000, gain: .05, life: .12, at: .07, wet: .5 }); },
      arrive: (kit) => { synth(kit, 220, 0, .7, .1, 82); air(kit, { from: 2600, to: 380, gain: .3, life: .7, q: .8, wet: .3 }); chip(kit, 1320, .6, .07, .1); },
      slash: (kit) => { synth(kit, 3200, 0, .24, .22, 110); air(kit, { from: 8000, to: 700, gain: .35, life: .16, wet: .3 }); thump(kit, .1, .8, 130, 34, .4); },
      dead: (kit) => { synth(kit, 620, 0, 1.2, .18, 30); [.05, .16, .2, .36, .6].forEach((at) => air(kit, { from: 3000, at, gain: .35, life: .05, q: 1.5 })); thump(kit, 0, .9, 150, 26, .9); },
      danger: (kit) => { for (const at of [0, .34, .68]) synth(kit, 620, at, .28, .12, 930); },
      boom: (kit) => { synth(kit, 900, 0, .5, .16, 30); thump(kit, .05, 1.1, 170, 24, 1); air(kit, { from: 5000, to: 90, at: .05, gain: .7, life: .8, type: "lowpass", wet: .4 }); [.3, .37, .5, .62].forEach((at) => air(kit, { from: 3600, at, gain: .2, life: .04, q: 3 })); },
      tick: (kit) => chip(kit, 2900, 0, .03, .2),
      skill: (kit) => { run(kit, [440, 660, 880, 1320, 1760], .045, (k, note, at) => synth(k, note, at, .16, .09)); air(kit, { from: 1500, to: 9000, gain: .16, life: .4, attack: .2 }); },
      gavel: (kit) => { for (const at of [0, .2]) { thump(kit, at, .7, 210, 60, .16); chip(kit, 196, at, .09, .14); } },
      coin: (kit) => { chip(kit, 1760, 0, .05, .13); chip(kit, 2349, .06, .22, .13); },
      fanfare: (kit) => { run(kit, [440, 554, 660, 880, 1109, 1320], .075, (k, note, at) => synth(k, note, at, .2, .1)); [440, 660, 880].forEach((note) => synth(kit, note, .48, 1, .07)); },
      matched: (kit) => { synth(kit, 55, 0, .5, .18, 880); thump(kit, .5, 1, 160, 30, .8); [220, 330, 440, 660].forEach((note) => synth(kit, note, .5, 1.2, .08)); },
      turn: (kit) => { synth(kit, 880, 0, .12, .12); synth(kit, 1320, .1, .3, .12); },
    },
    /* 던전: 뿔나팔, 류트, 모루 */
    dungeon: {
      click: (kit) => knock(kit, 0, 380, .45),
      key: (kit) => { air(kit, { from: 3600, to: 2600, gain: .3, life: .04, q: 2 }); },
      start: (kit) => { horn(kit, 147, 0, .7, .15); horn(kit, 220, .5, 1.3, .16); for (const at of [0, .5, .75, 1]) thump(kit, at, .7, 110, 46, .35); },
      win: (kit) => { [[294, 0], [294, .15], [294, .3], [392, .45], [494, .7], [587, .95]].forEach(([note, at]) => horn(kit, note, at, at > .9 ? 1.2 : .22, .13)); thump(kit, .95, .8, 120, 44, .5); },
      lose: (kit) => { run(kit, [294, 262, 220, 175], .3, (k, note, at) => pluck(k, note, at, .3, .8, { wet: .5 })); choir(kit, 87, .9, 1.3, .16); },
      error: (kit) => { knock(kit, 0, 210, .6); knock(kit, .13, 170, .6); air(kit, { from: 500, gain: .18, life: .18, type: "lowpass" }); },
      notice: (kit) => { bell(kit, 784, 0, .15, .7); pluck(kit, 1175, .09, .1, .4); },
      arrive: (kit) => { [0, .11, .3, .41].forEach((at, index) => knock(kit, at, index % 2 ? 520 : 430, .45)); bell(kit, 1976, .12, .07, .3); bell(kit, 2217, .42, .07, .5); },
      slash: (kit) => { metal(kit, 2100, 0, .7, .2, 1.47); air(kit, { from: 7000, to: 1200, gain: .45, life: .16, q: 1.3, wet: .3 }); thump(kit, .09, .7, 130, 40, .4); },
      dead: (kit) => { metal(kit, 98, 0, 2, .3, 2.4); [147, 175, 220].forEach((note) => choir(kit, note, .1, 1.8, .13)); thump(kit, 0, .8, 120, 30, .8); },
      danger: (kit) => { for (const at of [0, .16, .32, .72, .88, 1.04]) thump(kit, at, .7, 120, 58, .2); horn(kit, 156, 0, 1.1, .06); },
      boom: (kit) => { thump(kit, 0, 1.1, 150, 24, 1.1); air(kit, { from: 1800, to: 80, gain: .8, life: .9, type: "lowpass", wet: .6 }); [.28, .4, .47, .62, .8].forEach((at, index) => knock(kit, at, 260 - index * 28, .4)); },
      tick: (kit) => knock(kit, 0, 720, .4),
      skill: (kit) => { run(kit, [392, 494, 587, 784, 988, 1175], .055, (k, note, at) => pluck(k, note, at, .2, .6, { wet: .5 })); air(kit, { from: 2000, to: 9000, gain: .1, life: .6, attack: .25, wet: .5 }); },
      gavel: (kit) => { for (const at of [0, .28]) { metal(kit, 1380, at, .55, .16); thump(kit, at, .6, 240, 90, .13); } },
      coin: (kit) => { [0, .05, .12].forEach((at, index) => metal(kit, 2900 + index * 420, at, .3, .1, 1.6)); },
      fanfare: (kit) => { [[392, 0], [392, .14], [523, .28], [659, .5], [784, .72]].forEach(([note, at]) => horn(kit, note, at, at > .7 ? 1 : .2, .13)); },
      matched: (kit) => { air(kit, { from: 240, gain: .5, life: .6, type: "lowpass", attack: .2 }); thump(kit, .5, 1, 140, 34, .8); horn(kit, 196, .5, 1.1, .16); horn(kit, 294, .5, 1.1, .12); },
      turn: (kit) => { pluck(kit, 440, 0, .28, .4, { wet: .3 }); pluck(kit, 587, .12, .28, .6, { wet: .3 }); pluck(kit, 880, .24, .2, .8, { wet: .4 }); },
    },
    /* 해적: 배의 종, 파도, 아코디언, 대포 */
    pirate: {
      click: (kit) => { pop(kit, 0, 260, 760, .36, .05); air(kit, { from: 1400, gain: .16, life: .025 }); },
      key: (kit) => knock(kit, 0, 900, .3),
      start: (kit) => { for (const at of [0, .32]) metal(kit, 988, at, 1.2, .16, 2.4); wave(kit, .1, 2.1, .34); squeeze(kit, 294, .75, .3, .07); squeeze(kit, 392, 1.05, .8, .07); },
      win: (kit) => { [[392, 0], [392, .14], [494, .28], [587, .42], [494, .6], [587, .74], [784, .92]].forEach(([note, at]) => squeeze(kit, note, at, at > .9 ? .8 : .15, .08)); for (const at of [0, .28, .6, .92]) thump(kit, at, .5, 150, 70, .14); },
      lose: (kit) => { run(kit, [392, 370, 330, 294], .3, (k, note, at) => squeeze(k, note, at, .34, .07)); wave(kit, .4, 1.8, .4); },
      error: (kit) => { knock(kit, 0, 200, .6); knock(kit, .15, 160, .6); },
      notice: (kit) => { for (const at of [0, .2]) { tone(kit, { from: 1250, to: 1950, at, gain: .12, life: .09, wet: .4 }); tone(kit, { from: 1950, to: 1300, at: at + .08, gain: .12, life: .12, wet: .4 }); } },
      arrive: (kit) => { metal(kit, 988, 0, .8, .15, 2.4); metal(kit, 988, .18, 1, .15, 2.4); air(kit, { from: 2400, to: 500, gain: .3, life: .6, attack: .06, wet: .3 }); },
      slash: (kit) => { metal(kit, 1750, 0, .5, .18, 1.5); air(kit, { from: 7500, to: 1000, gain: .5, life: .17, q: 1.3, wet: .3 }); thump(kit, .1, .75, 130, 36, .45); },
      dead: (kit) => { thump(kit, 0, .9, 150, 30, .7); air(kit, { from: 3200, to: 250, at: .05, gain: .6, life: .9, attack: .03, q: .6, wet: .5 }); metal(kit, 196, .2, 1.8, .24, 2.4); },
      danger: (kit) => { for (const at of [0, .2, .4, .8, 1]) thump(kit, at, .7, 110, 52, .22); metal(kit, 1319, 0, .3, .08, 2.4); metal(kit, 1319, .4, .3, .08, 2.4); },
      tick: (kit) => knock(kit, 0, 800, .4),
      boom: (kit) => { thump(kit, 0, 1.1, 190, 22, 1.2); air(kit, { from: 4200, to: 80, gain: .9, life: .8, type: "lowpass", q: .6, wet: .6 }); air(kit, { from: 500, to: 120, at: .3, gain: .35, life: 1.2, type: "lowpass", wet: .6 }); },
      skill: (kit) => { tone(kit, { from: 1500, to: 2500, gain: .14, life: .24, wet: .3 }); tone(kit, { from: 2500, to: 1850, at: .22, gain: .14, life: .34, wet: .3 }); air(kit, { from: 2400, to: 3600, gain: .05, life: .5 }); },
      gavel: (kit) => { for (const at of [0, .17, .34]) { knock(kit, at, 250, .75); thump(kit, at, .4, 170, 80, .1); } },
      coin: (kit) => [0, .06, .1, .17].forEach((at, index) => metal(kit, 2600 + (index % 3) * 520, at, .34, .1, 1.6)),
      fanfare: (kit) => { [[392, 0], [494, .13], [587, .26], [784, .42]].forEach(([note, at]) => squeeze(kit, note, at, at > .4 ? .9 : .15, .08)); [494, 587].forEach((note) => squeeze(kit, note, .42, .9, .05)); metal(kit, 1319, .42, 1, .08, 2.4); },
      matched: (kit) => { wave(kit, 0, .7, .4); thump(kit, .46, 1.1, 180, 24, 1); air(kit, { from: 3000, to: 90, at: .46, gain: .7, life: .7, type: "lowpass", wet: .5 }); metal(kit, 988, .7, 1.2, .14, 2.4); },
      turn: (kit) => { metal(kit, 1175, 0, .5, .15, 2.4); metal(kit, 1175, .18, .9, .15, 2.4); },
    },
    /* 우주선: 음파 탐지기, 경보, 엔진 */
    space: {
      click: (kit) => { tone(kit, { from: 1760, gain: .2, life: .04 }); tone(kit, { from: 2640, at: .018, gain: .14, life: .04 }); },
      key: (kit) => tone(kit, { from: 3100, gain: .2, life: .022 }),
      start: (kit) => { for (const at of [0, .28]) tone(kit, { from: 880, at, gain: .2, life: .13, wet: .3 }); tone(kit, { from: 1760, at: .56, gain: .2, life: .4, wet: .4 }); air(kit, { from: 90, to: 1900, at: .5, gain: .6, life: 1.7, attack: .5, type: "lowpass", wet: .3 }); tone(kit, { from: 44, to: 96, at: .5, gain: .4, life: 1.6, attack: .3 }); },
      win: (kit) => { run(kit, [523, 784, 1047, 1568], .14, (k, note, at) => bell(k, note, at, .16, 1)); [262, 392, 523, 659].forEach((note) => choir(kit, note, .3, 1.8, .07)); },
      lose: (kit) => { tone(kit, { from: 440, to: 98, gain: .22, life: 1.5, slide: 1.4, wet: .5 }); for (const at of [0, .42, .84]) tone(kit, { from: 622, at, gain: .1, life: .2, type: "square", wet: .3 }); air(kit, { from: 900, to: 90, at: .4, gain: .3, life: 1.4, type: "lowpass" }); },
      error: (kit) => { for (const at of [0, .15]) { tone(kit, { from: 196, at, gain: .26, life: .11 }); tone(kit, { from: 233, at, gain: .16, life: .11, type: "square" }); } },
      notice: (kit) => tone(kit, { from: 1320, to: 1290, gain: .22, life: .8, wet: .9 }),
      arrive: (kit) => { air(kit, { from: 7000, to: 1500, gain: .3, life: .5, type: "highpass" }); thump(kit, .42, .6, 160, 60, .2); tone(kit, { from: 988, at: .52, gain: .15, life: .3, wet: .4 }); },
      slash: (kit) => { tone(kit, { from: 2200, to: 160, gain: .34, life: .22, type: "sawtooth", wet: .4 }); tone(kit, { from: 2900, to: 240, at: .03, gain: .2, life: .22, wet: .4 }); thump(kit, .12, .7, 120, 34, .4); },
      dead: (kit) => { for (const at of [0, .22, .44]) tone(kit, { from: 988, at, gain: .18, life: .09 }); tone(kit, { from: 988, at: .68, gain: .16, life: 1.3, attack: .01, wet: .4 }); thump(kit, .68, .9, 120, 26, .9); },
      danger: (kit) => { for (const at of [0, .4, .8]) { tone(kit, { from: 440, to: 554, at, gain: .14, life: .3, type: "square", attack: .02, wet: .3 }); } },
      tick: (kit) => tone(kit, { from: 2350, gain: .3, life: .04 }),
      boom: (kit) => { thump(kit, 0, 1.1, 120, 20, 1.4); air(kit, { from: 900, to: 60, gain: .9, life: 1.1, type: "lowpass", wet: .7 }); },
      skill: (kit) => { tone(kit, { from: 280, to: 1900, gain: .18, life: .45, slide: .42, wet: .5 }); tone(kit, { from: 283, to: 1880, gain: .12, life: .45, slide: .42 }); bell(kit, 1976, .4, .12, .7); },
      gavel: (kit) => { tone(kit, { from: 659, gain: .24, life: .13, wet: .3 }); tone(kit, { from: 440, at: .16, gain: .24, life: .22, wet: .3 }); },
      coin: (kit) => { bell(kit, 1397, 0, .16, .3); bell(kit, 1865, .08, .16, .6); },
      fanfare: (kit) => { run(kit, [659, 784, 988, 1319], .11, (k, note, at) => bell(k, note, at, .16, .8)); [330, 494, 659].forEach((note) => choir(kit, note, .35, 1.4, .08)); },
      matched: (kit) => { tone(kit, { from: 50, to: 2400, gain: .3, life: .55, slide: .5, type: "sawtooth", wet: .4 }); thump(kit, .54, 1, 130, 24, 1); air(kit, { from: 6000, to: 300, at: .54, gain: .3, life: .9, wet: .7 }); },
      turn: (kit) => { tone(kit, { from: 988, gain: .2, life: .12, wet: .3 }); tone(kit, { from: 1480, at: .12, gain: .2, life: .4, wet: .5 }); },
    },
    /* 터미널: 기계식 키보드, 비프음, 모뎀, 8비트 */
    dev: {
      click: (kit) => { air(kit, { from: 2600, gain: .4, life: .018, q: 1.5 }); knock(kit, .012, 420, .3); },
      key: (kit) => { air(kit, { from: 3800, gain: .4, life: .014, q: 1.5 }); knock(kit, .006, 700, .2); },
      start: (kit) => { chip(kit, 1000, 0, .14, .14); [.3, .36, .45, .5, .6].forEach((at) => air(kit, { from: 1500, at, gain: .2, life: .03, q: 4 })); run(kit, [262, 392, 523, 784], .08, (k, note, at) => chip(k, note, .75 + at, at > .2 ? .4 : .08, .12)); },
      win: (kit) => run(kit, [523, 659, 784, 1047, 784, 1047, 1319], .11, (k, note, at) => { chip(k, note, at, at > .6 ? .5 : .1, .12); tone(k, { from: note / 4, at, gain: .2, life: .1, type: "triangle" }); }),
      lose: (kit) => run(kit, [494, 466, 440, 415, 208], .2, (k, note, at) => chip(k, note, at, at > .7 ? .7 : .17, .13)),
      error: (kit) => chip(kit, 330, 0, .2, .18),
      notice: (kit) => { chip(kit, 1568, 0, .04, .1); chip(kit, 1568, .09, .04, .1); },
      arrive: (kit) => { [1200, 2200, 1200, 2200, 1650, 2200].forEach((note, index) => chip(kit, note, index * .055, .045, .09)); air(kit, { from: 2400, at: .33, gain: .12, life: .2, q: 1.5 }); },
      slash: (kit) => { chip(kit, 1900, 0, .22, .2, 80); air(kit, { from: 3500, to: 400, gain: .4, life: .16, q: .6 }); },
      dead: (kit) => { run(kit, [392, 330, 262, 196, 131], .13, (k, note, at) => chip(k, note, at, .13, .18)); air(kit, { from: 1200, to: 120, at: .6, gain: .5, life: .6, type: "lowpass" }); },
      danger: (kit) => { for (const at of [0, .28, .56, .84]) { chip(kit, 880, at, .12, .13); chip(kit, 622, at + .14, .12, .13); } },
      tick: (kit) => chip(kit, 1800, 0, .03, .18),
      boom: (kit) => { air(kit, { from: 2600, to: 70, gain: .9, life: .9, type: "lowpass", q: .5 }); chip(kit, 160, 0, .7, .22, 30); },
      skill: (kit) => run(kit, [262, 330, 392, 523, 659, 784, 1047], .035, (k, note, at) => chip(k, note, at, .05, .14)),
      gavel: (kit) => { chip(kit, 660, 0, .07, .16); chip(kit, 660, .13, .07, .16); chip(kit, 440, .26, .16, .16); },
      coin: (kit) => { chip(kit, 988, 0, .07, .14); chip(kit, 1319, .07, .34, .14); },
      fanfare: (kit) => { run(kit, [523, 523, 523, 659, 784, 659, 784, 1047], .09, (k, note, at) => chip(k, note, at, at > .6 ? .5 : .08, .13)); },
      matched: (kit) => { for (const note of [350, 440]) tone(kit, { from: note, gain: .12, life: .4 }); [1200, 2200, 980, 1650].forEach((note, index) => chip(kit, note, .42 + index * .07, .06, .1)); run(kit, [523, 784, 1047], .08, (k, note, at) => chip(k, note, .76 + at, at > .15 ? .5 : .08, .15)); },
      turn: (kit) => { chip(kit, 784, 0, .08, .15); chip(kit, 1175, .09, .24, .15); },
    },
  };
};
// 실제로 만들어 사람 귀에 들리는 크기를 재고 맞춘 배율. 같은 때에 울리는 소리는 어느 스타일이나 크기가 같다.
globalThis.WORLD_SOUND_TRIM = {
  horror: { click: 3.94, key: 5.91, start: 1.14, win: 4.02, lose: 0.5, error: 1, notice: 2.05, arrive: 0.54, slash: 0.46, dead: 0.42, danger: 0.72, boom: 0.39, tick: 5.55, skill: 1.4, gavel: 1.33, coin: 1.16, fanfare: 1.09, matched: 0.29, turn: 0.95 },
  pink: { click: 5.93, key: 8.3, start: 1.96, win: 2.83, lose: 6.05, error: 2.1, notice: 0.87, arrive: 1.21, slash: 1.74, dead: 2.42, danger: 2.6, tick: 5.63, boom: 1.08, skill: 0.81, gavel: 1.43, coin: 1.24, fanfare: 1.13, matched: 0.81, turn: 0.83 },
  cyber: { click: 10.72, key: 10.61, start: 0.82, win: 1.16, lose: 1.02, error: 1.53, notice: 3.65, arrive: 2.23, slash: 0.66, dead: 0.62, danger: 3.79, boom: 0.36, tick: 7.13, skill: 2.56, gavel: 0.86, coin: 2.24, fanfare: 2, matched: 0.32, turn: 2.37 },
  dungeon: { click: 4.43, key: 17.73, start: 1.16, win: 1.29, lose: 1.64, error: 0.93, notice: 1.34, arrive: 1.07, slash: 0.73, dead: 0.65, danger: 0.53, boom: 0.44, tick: 4.3, skill: 0.8, gavel: 1, coin: 1.65, fanfare: 2.34, matched: 0.31, turn: 0.71 },
  pirate: { click: 5.43, key: 4.38, start: 4.11, win: 2.6, lose: 4.72, error: 1, notice: 1.55, arrive: 0.94, slash: 0.65, dead: 0.61, danger: 0.6, tick: 4.29, boom: 0.41, skill: 1.98, gavel: 1.22, coin: 1.22, fanfare: 1.16, matched: 0.26, turn: 1.03 },
  space: { click: 4.89, key: 7.55, start: 1.83, win: 2.27, lose: 3.67, error: 1.06, notice: 0.86, arrive: 0.69, slash: 0.74, dead: 0.41, danger: 3.32, tick: 4.57, boom: 0.36, skill: 1.73, gavel: 2.54, coin: 1.17, fanfare: 0.97, matched: 0.28, turn: 1.13 },
  dev: { click: 4.32, key: 5.25, start: 6.4, win: 4.81, lose: 5.05, error: 3.45, notice: 4.98, arrive: 2.88, slash: 6.49, dead: 2.74, danger: 3.11, tick: 8.68, boom: 1.58, skill: 2.75, gavel: 2.91, coin: 1.82, fanfare: 1.94, matched: 1.9, turn: 1.78 },
};
