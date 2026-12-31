"use strict";

// 해적의 무비. p 원화(여럿이면 차례로), t 초, line 대사 번호, cam [처음, 끝] = [가로, 세로, 확대, 기울기], from 앞 컷에서 넘어오는 쪽,
// bend 흔들리는 자리 [가로, 세로, 반지름, 세기, 방향x, 방향y, 빠르기], air 공기, shake 흔들림, ink 부딪히는 순간의 먹빛 그림, sound [초, 소리]
(function (root) {
  const SEA = [[.3, .85, .34, .004, 0, 1, 2.4], [.75, .88, .34, .005, 0, 1, 2]];
  root.FILM_CUTS = { ...root.FILM_CUTS, pirate: {
    // 앵커: 마흔 척이 멈춘 바다에서 허풍쟁이 선장이 혼자 닻을 타고 오른다
    4: [
      { p: "fleet", t: 3.2, line: 0, from: "dark", cam: [[.3, .42, 1.34], [.62, .56, 1.2]], bend: [...SEA, [.55, .28, .2, .003, 1, 0, 3]], air: ["storm"], sound: [[1.4, "danger"]] },
      { p: "rise", t: 3, line: 1, name: true, from: "down", cam: [[.5, .86, 1.75], [.5, .34, 1.35]], ease: "out", bend: [[.54, .22, .07, .006, 1, 0, 7], [.4, .56, .09, .006, 1, 0, 5], [.2, .85, .2, .008, 0, 1, 5], [.75, .82, .24, .008, 0, 1, 5]], air: ["storm", "spray"], sound: [[.2, "boom"]] },
      { p: "dare", t: 2.4, line: 2, from: "right", cam: [[.5, .5, 1.02], [.5, .4, 1.22]], ease: "out", bend: [[.3, .7, .2, .007, 1, 0, 8], [.7, .7, .2, .007, 1, 0, 8]], air: ["spray"] },
      { p: "draw", t: 1, from: "deep", cam: [[.5, .42, 1.3], [.52, .44, 1.36]], ease: "slam", shake: .03, bend: [[.3, .7, .2, .009, 1, 0, 10]], air: ["spray"], sound: [[.05, "slash"]] },
      { p: "swing", t: 1.15, from: "left", quiet: true, cam: [[.66, .5, 1.5, 3], [.4, .5, 1.02, -5]], ease: "in", shake: .03, fade: -1.2, air: ["rush"] },
      { p: "crash", t: 1, ink: true, cam: [[.5, .5, 1.3, 2], [.5, .5, 1.12, 0]], ease: "out", shake: .12, air: ["wood"], sound: [[0, "boom"]] },
      { p: "slide", t: 1.5, from: "right", cam: [[.36, .56, 1.3, -4], [.66, .5, 1.22, 2]], ease: "out", speed: [.018, 0], shake: .03, bend: [[.7, .5, .2, .01, 0, 1, 11]], air: ["wood", "spray"], sound: [[.1, "slash"]] },
      { p: ["chain", "chain2"], t: 2.1, loop: true, step: .25, from: "up", cam: [[.5, .62, 1.3, -3], [.5, .44, 1.12, 3]], ease: "line", bob: 4, burst: .035, air: ["rush", "spray"] },
      { p: "over", t: 1.7, from: "up", cam: [[.5, .5, 1.04, -4], [.5, .48, 1.2, 5]], ease: "out", bend: [[.5, .4, .3, .006, 1, 0, 3]], air: ["spray"] },
      { p: "blow", t: .7, from: "deep", ink: true, cam: [[.5, .4, 1.45], [.5, .56, 1.1]], ease: "slam", shake: .06, air: ["sparks"], sound: [[0, "slash"]] },
      { p: "cut", t: 1.1, from: "down", cam: [[.5, .5, 1.5, 4], [.5, .5, 1.1, 0]], ease: "slam", shake: .14, air: ["sparks"], sound: [[0, "boom"]] },
      { p: "free", t: 3, from: "deep", cam: [[.36, .5, 1.24], [.62, .46, 1.06]], ease: "out", bend: SEA, air: ["dust"], sound: [[.2, "win"]] },
      { p: "land", t: 2.2, line: 3, from: "right", cam: [[.5, .46, 1.1], [.5, .42, 1.2]], bend: [[.5, .25, .16, .004, 1, 0, 3]], air: ["dust"] },
      { p: "free", t: 2, line: 4, cam: [[.6, .4, 1.5], [.5, .4, 1.3]], ease: "out", bend: SEA, air: ["dust"] },
    ],
  } };
}(typeof globalThis === "undefined" ? this : globalThis));

// 스토리 무비. 배경과 인물이 한 장에 있는 원화를 애니메이션처럼 잇는다. 오려 붙인 조각이나 칸은 쓰지 않는다.
// 원화 안에서 옷자락·머리카락·물·불이 흔들리고, 카메라가 움직이고, 컷과 컷은 방향이 이어지는 빠른 움직임으로 넘어간다.
// 그림은 assets/film/<세계>-<무비>-<컷>.webp, 컷의 순서는 아래쪽 FILMS 에 있다. 원본은 studio/film 이고 mk.sh 가 묶는다.
(function (root) {
  const WIDE = 16 / 9, BENDS = 6;
  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const mix = (a, b, rate) => a + (b - a) * rate;
  // 움직임의 결: in 점점 빠르게, out 점점 느리게, io 처음과 끝이 느리게, slam 순식간에 가서 멈춤
  const EASE = { line: (t) => t, in: (t) => t * t * t, out: (t) => 1 - (1 - t) ** 3, io: (t) => t * t * (3 - 2 * t), slam: (t) => 1 - (1 - clamp(t * 2.4)) ** 4 };

  /* ---------- 원화를 비추는 화면 ---------- */

  const VERTEX = "attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0.,1.);}";
  // bend: 흔들리는 자리(x, y, 반지름, 세기)와 방향(x, y, 빠르기). ink: 부딪히는 순간의 먹빛 그림
  const FRAGMENT = `precision highp float;varying vec2 p;uniform sampler2D pic;uniform vec2 half_,mid,sweep;uniform float turn,burst,ink,dim,clock;uniform vec4 bend[${BENDS}];uniform vec3 way[${BENDS}];uniform vec3 tone;
vec3 look(vec2 uv){vec2 q=uv;for(int i=0;i<${BENDS};i++){vec4 b=bend[i];if(b.w==0.)continue;vec2 d=(uv-b.xy)*vec2(${WIDE.toFixed(5)},1.)/b.z;float w=exp(-dot(d,d)*2.);vec2 n=way[i].xy;q+=n*b.w*w*(sin(dot(uv,vec2(-n.y,n.x)*22.+n*13.)-clock*way[i].z)+.45*sin(dot(uv,vec2(n.y,n.x)*41.)-clock*way[i].z*1.7+1.3));}return texture2D(pic,clamp(q,.002,.998)).rgb;}
void main(){vec2 s=p*half_*vec2(${WIDE.toFixed(5)},1.);float c=cos(turn),n=sin(turn);s=vec2(c*s.x-n*s.y,n*s.x+c*s.y);vec2 uv=mid+s/vec2(${WIDE.toFixed(5)},1.);uv.y=1.-uv.y;vec3 sum=vec3(0.);float all=0.;
for(int i=0;i<13;i++){float k=float(i)/12.-.5;vec2 at=uv+sweep*k+(uv-vec2(mid.x,1.-mid.y))*burst*(k+.5);sum+=look(at);all+=1.;if(sweep.x==0.&&sweep.y==0.&&burst==0.)break;}
vec3 c3=sum/all;if(ink>0.){float l=dot(c3,vec3(.3,.59,.11));float e=smoothstep(.36,.44,l);c3=ink>1.5?mix(vec3(1.),tone*.18,e):mix(tone*.14,vec3(1.),e);}
float v=dot(p*vec2(.62,.7),p*vec2(.62,.7));c3*=mix(1.,.72,smoothstep(.35,1.,v));gl_FragColor=vec4(c3*dim,1.);}`;

  function lens(canvas) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return null;
    const part = (kind, text) => { const one = gl.createShader(kind); gl.shaderSource(one, text); gl.compileShader(one); return one; }, program = gl.createProgram();
    gl.attachShader(program, part(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, "a"); gl.vertexAttribPointer(gl.getAttribLocation(program, "a"), 2, gl.FLOAT, false, 0, 0);
    const at = (name) => gl.getUniformLocation(program, name), spots = Object.fromEntries(["half_", "mid", "sweep", "turn", "burst", "ink", "dim", "clock", "bend", "way", "tone"].map((name) => [name, at(name)])), cards = new Map();
    const card = (image) => {
      // 영상은 그릴 때마다 지금 장면을 새로 올린다.
      if (cards.has(image) && image.videoWidth) { gl.bindTexture(gl.TEXTURE_2D, cards.get(image)); if (image.readyState > 1) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image); }
      if (!cards.has(image)) {
        const one = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, one);
        for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        cards.set(image, one);
      }
      return cards.get(image);
    };
    return {
      warm: (images) => images.forEach(card),
      show({ image, x, y, zoom, turn = 0, sweep = [0, 0], burst = 0, ink = 0, dim = 1, clock = 0, bends = [], tone = [1, 1, 1] }) {
        const { width, height } = canvas, shape = width / height, high = (shape > WIDE ? WIDE / shape : 1) / zoom / 2, half = [high * shape / WIDE, high], over = Math.abs(Math.sin(turn)) * .3;
        // 화면이 그림 밖을 비추지 않게 붙든다.
        const hold = (value, side) => side * (1 + over) >= .5 ? .5 : clamp(value, side * (1 + over), 1 - side * (1 + over));
        gl.viewport(0, 0, width, height);
        gl.bindTexture(gl.TEXTURE_2D, card(image));
        gl.uniform2f(spots.half_, half[0], half[1]); gl.uniform2f(spots.mid, hold(x, half[0]), 1 - hold(y, half[1])); gl.uniform2f(spots.sweep, sweep[0], sweep[1]);
        for (const [name, value] of Object.entries({ turn, burst, ink, dim, clock })) gl.uniform1f(spots[name], value);
        gl.uniform3f(spots.tone, ...tone);
        const areas = new Float32Array(BENDS * 4), ways = new Float32Array(BENDS * 3);
        bends.slice(0, BENDS).forEach(([bx, by, size, force, dx = 1, dy = 0, speed = 6], index) => { areas.set([bx, by, size, force], index * 4); ways.set([dx, dy, speed], index * 3); });
        gl.uniform4fv(spots.bend, areas); gl.uniform3fv(spots.way, ways);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      free: () => { for (const one of cards.values()) gl.deleteTexture(one); cards.clear(); gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    };
  }

  /* ---------- 공기: 물보라, 불티, 비, 먼지. 만화영화처럼 1초에 12번만 움직인다 ---------- */

  const seed = (n) => { const value = Math.sin(n * 127.1 + 311.7) * 43758.5453; return value - Math.floor(value); };
  const streak = (pen, x, y, dx, dy, size, color, alpha) => { pen.globalAlpha = alpha; pen.strokeStyle = color; pen.lineWidth = size; pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x - dx, y - dy); pen.stroke(); };
  function stream(pen, w, h, t, { many, dx, dy, size, tail, color, alpha, sway = 0 }) {
    pen.lineCap = "round";
    for (let i = 0; i < many; i += 1) {
      const near = .35 + seed(i) ** 2 * 1.3, speed = near * h, x0 = seed(i + 50) * 1.5 - .25, y0 = seed(i + 90) * 1.5 - .25;
      const x = ((x0 + t * dx * near * h / w + sway * Math.sin(t * 2 + i)) % 1.5 + 1.5) % 1.5 - .25, y = ((y0 + t * dy * near) % 1.5 + 1.5) % 1.5 - .25;
      streak(pen, x * w, y * h, dx * speed * tail, dy * speed * tail, size * near * h / 700, color, alpha * (.35 + .65 * seed(i + 7)));
    }
  }
  const AIR = {
    spray: (pen, w, h, t) => stream(pen, w, h, t, { many: 70, dx: .9, dy: -.35, size: 3, tail: .03, color: "#eef8ff", alpha: .75 }),
    storm: (pen, w, h, t) => stream(pen, w, h, t, { many: 150, dx: -.7, dy: 2.6, size: 1.5, tail: .045, color: "#cfe2f2", alpha: .38 }),
    rain: (pen, w, h, t) => stream(pen, w, h, t, { many: 130, dx: -.12, dy: 2.4, size: 1.4, tail: .05, color: "#d6e4f4", alpha: .36 }),
    sparks: (pen, w, h, t) => { pen.lineCap = "round"; for (let i = 0; i < 64; i += 1) { const life = (t * (1 + seed(i)) + seed(i + 3)) % 1, way = seed(i + 9) * 6.283, far = life * (.25 + seed(i + 5) * .9) * h, x = w * .5 + Math.cos(way) * far * 1.4, y = h * .5 + Math.sin(way) * far + life * life * h * .25; streak(pen, x, y, Math.cos(way) * h * .03, Math.sin(way) * h * .03 + life * h * .02, (1 - life) * 4.2 * h / 700, i % 3 ? "#ffcf7a" : "#fff6dc", 1 - life); } },
    embers: (pen, w, h, t) => stream(pen, w, h, t, { many: 46, dx: .1, dy: -.28, size: 3.4, tail: .006, color: "#ffb25c", alpha: .85, sway: .012 }),
    dust: (pen, w, h, t) => stream(pen, w, h, t, { many: 40, dx: .05, dy: -.03, size: 3.2, tail: .001, color: "#fff3d6", alpha: .4, sway: .01 }),
    snow: (pen, w, h, t) => stream(pen, w, h, t, { many: 80, dx: -.1, dy: .32, size: 4.6, tail: .001, color: "#ffffff", alpha: .8, sway: .015 }),
    petals: (pen, w, h, t) => stream(pen, w, h, t, { many: 34, dx: -.22, dy: .2, size: 8, tail: .014, color: "#ffc4d8", alpha: .85, sway: .02 }),
    ash: (pen, w, h, t) => stream(pen, w, h, t, { many: 60, dx: .12, dy: -.1, size: 3, tail: .002, color: "#b9b2ae", alpha: .5, sway: .012 }),
    wood: (pen, w, h, t) => { for (let i = 0; i < 26; i += 1) { const life = (t * .9 + seed(i) * .4) % 1.4, way = seed(i + 9) * 6.283, far = life * (.3 + seed(i + 5)) * h, size = (6 + seed(i + 2) * 22) * (.6 + life) * h / 700; pen.save(); pen.globalAlpha = clamp(1.3 - life); pen.translate(w * .5 + Math.cos(way) * far * 1.5, h * .55 + Math.sin(way) * far + life * life * h * .3); pen.rotate(way + life * 9); pen.fillStyle = i % 2 ? "#3a2416" : "#6b4426"; pen.beginPath(); pen.moveTo(-size, -size * .1); pen.lineTo(size * .7, -size * .2); pen.lineTo(size, size * .05); pen.lineTo(-size * .8, size * .16); pen.fill(); pen.restore(); } },
    // 달려드는 느낌의 집중선. 한 번에 몇 가닥만, 가장자리에서만 짧게 스친다.
    rush: (pen, w, h, t) => { for (let i = 0; i < 26; i += 1) { const way = seed(i + Math.floor(t * 12) * 31) * 6.283, start = .62 + seed(i + t) * .2, c = Math.cos(way), s = Math.sin(way), wide = (2 + seed(i + 4) * 7) * h / 700; pen.globalAlpha = .4; pen.fillStyle = "#fff"; pen.beginPath(); pen.moveTo(w / 2 + c * w * start * .62, h / 2 + s * h * start); pen.lineTo(w / 2 + c * w - s * wide, h / 2 + s * h * 1.5 + c * wide); pen.lineTo(w / 2 + c * w + s * wide, h / 2 + s * h * 1.5 - c * wide); pen.fill(); } },
  };

  /* ---------- 한 편을 이어서 보여 주기 ---------- */

  let running = null;
  const FILMS = root.FILM_CUTS || {};
  const wayOf = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const picture = (url) => new Promise((done, fail) => { const image = new Image(); image.onload = () => (image.decode ? image.decode() : Promise.resolve()).then(() => done(image), () => done(image)); image.onerror = fail; image.src = url; });
  // 손으로 한 장씩 그려 움직인 영상(소리 포함). 통째로 받아 두고 끊김 없이 튼다. 못 받으면 null 이고, 그 자리에는 원화를 보여 준다.
  const motions = new Map();
  function motion(url) {
    if (!motions.has(url)) motions.set(url, (async () => {
      const reply = await fetch(url);
      if (!reply.ok) throw new Error("영상 없음");
      const video = document.createElement("video");
      Object.assign(video, { playsInline: true, preload: "auto", src: URL.createObjectURL(await reply.blob()) });
      await new Promise((done, fail) => { video.onloadeddata = done; video.onerror = fail; video.load(); });
      return video;
    })().catch(() => { motions.delete(url); return null; }));
    return motions.get(url);
  }
  const clipsOf = (world, number) => (cutsOf(world, number) || []).filter((cut) => cut.v).map((cut) => cut.v.p);
  const clipUrl = (world, number, name) => `./assets/film/${world}-${number}-${name}.mp4`;
  // 그 무비가 나오는 장면에 들어서면 미리 받아 둔다.
  const ready = (world, number) => { for (const name of clipsOf(world, number)) void motion(clipUrl(world, number, name)); };
  const cutsOf = (world, number) => FILMS[world]?.[number] || null;
  const urlOf = (world, number, name) => `./assets/film/${name.includes("/") ? name.replace("/", "-") : `${world}-${number}-${name}`}.webp`;

  // spec: { world, number, lines, still, label, skip, title, end, names, text, long, sound, volume, hush(on) }
  async function play(spec) {
    running?.();
    let cuts = cutsOf(spec.world, spec.number);
    if (!cuts) return false;
    const names = [...new Set(cuts.flatMap((cut) => [cut.p].flat()))], box = document.createElement("section");
    Object.assign(box, { className: "movie is-film", id: "movie", tabIndex: -1 });
    box.dataset.world = spec.world;
    for (const [name, value] of [["role", "dialog"], ["aria-modal", "true"], ["aria-label", spec.label]]) box.setAttribute(name, value);
    box.innerHTML = `<div class="movie-stage"><canvas class="movie-back"></canvas><canvas class="movie-fore"></canvas><div class="movie-plate" data-raw><b></b></div></div><div class="movie-title" data-raw><b></b></div><p class="movie-line" data-raw aria-live="polite"><b></b><span></span></p><button type="button" class="movie-skip">${spec.skip}</button>`;
    document.body.append(box);
    const find = (name) => box.querySelector(`.movie-${name}`), back = find("back"), fore = find("fore"), line = find("line"), plate = find("plate"), title = find("title"), stage = find("stage"), view = lens(back);
    let left = false; running = () => { left = true; };
    const images = view && await Promise.race([Promise.all(names.map(async (name) => [name, await picture(urlOf(spec.world, spec.number, name))])).then(Object.fromEntries, () => null), new Promise((done) => setTimeout(done, 15_000))]);
    // 움직임을 줄인 화면에서는 영상 대신 원화를 쓴다.
    const clips = images && !left && !spec.still ? await Promise.race([Promise.all(clipsOf(spec.world, spec.number).map(async (name) => [name, await motion(clipUrl(spec.world, spec.number, name))])).then(Object.fromEntries), new Promise((done) => setTimeout(done, 6_000, {}))]) : {};
    if (!images || left) { box.remove(); view?.free(); return false; }
    cuts = cuts.map((cut) => clips[cut.v?.p] ? { ...cut.v, p: cut.p, clip: clips[cut.v.p], line: cut.line, from: cut.from, cam: [[.5, .41, 1], [.5, .41, 1]] } : cut);
    view.warm(Object.values(images));
    // 대사를 다 읽을 시간이 되게, 그 대사가 걸린 마지막 컷을 늘린다.
    const longs = cuts.map((cut) => cut.t);
    cuts.forEach((cut, index) => {
      if (cut.line === undefined) return;
      const end = cuts.findIndex((next, at) => at > index && next.line !== undefined), last = (end < 0 ? cuts.length : end) - 1, need = spec.long(spec.lines[cut.line]) - longs.slice(index, last + 1).reduce((sum, one) => sum + one, 0);
      if (need > 0) longs[cut.stay === undefined ? last : index] += need;
    });
    const starts = longs.map((_, index) => longs.slice(0, index).reduce((sum, one) => sum + one, 0)), total = starts.at(-1) + longs.at(-1);

    return new Promise((done) => {
      const pen = fore.getContext("2d"); let frame = 0, clock = 0, before = 0, index = -1, closed = false, heard = 0, clip = null, said = false;
      const finish = (seen) => { if (closed) return; closed = true; running = null; roll(null); cancelAnimationFrame(frame); removeEventListener("keydown", keys, true); box.classList.add("is-leaving"); setTimeout(() => { box.remove(); view.free(); }, spec.still ? 0 : 420); done(seen); };
      function roll(next) {
        if (clip === next) return;
        if (clip) clip.pause();
        clip = next;
        spec.hush?.(Boolean(clip));
        if (!clip) return;
        clip.currentTime = 0; clip.volume = spec.volume ?? 1; clip.muted = !clip.volume;
        clip.play().catch(() => { if (!clip) return; clip.muted = true; clip.play().catch(() => {}); });
      }
      function open(next) {
        index = next; heard = 0; said = false;
        const cut = cuts[index];
        roll(cut.clip || null);
        if (cut.say) line.classList.remove("is-on"); else tell(cut);
        plate.classList.toggle("is-on", Boolean(cut.name)); if (cut.name) plate.firstElementChild.textContent = spec.names.b;
        const shown = cut.title === "end" ? spec.end : cut.title ? spec.title : "";
        title.firstElementChild.textContent = shown; title.classList.toggle("is-on", Boolean(shown));
      }
      function tell(cut) {
        said = true;
        if (cut.line !== undefined) {
          const row = spec.lines[cut.line];
          line.classList.toggle("is-on", Boolean(row));
          if (row) { line.firstElementChild.textContent = spec.names[row[0]] || ""; line.lastElementChild.innerHTML = spec.text(row); line.classList.toggle("is-told", row[0] === "n"); }
        } else if (cut.quiet) line.classList.remove("is-on");
      }
      const skipTo = () => { if (index + 1 >= cuts.length) finish(true); else clock = starts[index + 1]; };
      function draw(now) {
        if (closed) return;
        frame = requestAnimationFrame(draw);
        clock += Math.min(.05, (now - (before || now)) / 1_000); before = now;
        // 영상이 나오는 동안에는 영상의 때를 따른다.
        if (clip && !clip.paused && index >= 0) clock = Math.max(starts[index], Math.min(starts[index] + longs[index] - .001, starts[index] + clip.currentTime));
        if (clock >= total) { finish(true); return; }
        const bounds = stage.getBoundingClientRect(), scale = Math.min(1.5, devicePixelRatio || 1, 1_440 / Math.max(bounds.width, bounds.height, 1)), wide = Math.round(bounds.width * scale), tall = Math.round(bounds.height * scale);
        if (!wide || !tall) return;
        for (const canvas of [back, fore]) if (canvas.width !== wide || canvas.height !== tall) { canvas.width = wide; canvas.height = tall; }
        let at = starts.findLastIndex((start) => clock >= start); if (at !== index) open(at);
        const cut = cuts[at], t = clock - starts[at], long = longs[at], rate = clamp(t / long), eased = EASE[cut.ease || "io"](rate), held = Math.floor(clock * 12) / 12;
        if (cut.say && !said && t >= cut.say) tell(cut);
        for (const [when, name] of cut.sound || []) if (t >= when && heard <= (cut.sound || []).findIndex((one) => one[0] === when)) { heard += 1; spec.sound(name); }
        const list = [cut.p].flat(), step = cut.step || long / list.length, key = cut.loop ? Math.floor(t / step) % list.length : Math.min(list.length - 1, Math.floor(t / step));
        const [from, to = from] = cut.cam || [[.5, .5, 1.04], [.5, .5, 1.1]];
        let x = mix(from[0], to[0], eased), y = mix(from[1], to[1], eased), zoom = mix(from[2], to[2], eased), turn = mix(from[3] || 0, to[3] || 0, eased) * Math.PI / 180, sweep = [0, 0], burst = cut.burst || 0;
        // 자세가 바뀌는 순간에는 한 장면 번지게 해서 두 원화를 잇는다.
        const since = t - key * step; if (!spec.still && list.length > 1 && !cut.loop && key && since < .09) sweep = (cut.way || [1, .2]).map((one) => one * .09);
        if (cut.speed) sweep = cut.speed;
        if (!spec.still) {
          if (cut.shake) { const force = cut.shake * Math.exp(-t * (cut.fade ?? 3.4)); x += (seed(held * 91) - .5) * force; y += (seed(held * 57 + 4) - .5) * force; }
          if (cut.bob) y += Math.abs(Math.sin(t * cut.bob * Math.PI)) * .022 - .011;
          // 컷이 넘어가는 길: 같은 쪽으로 빠르게 쓸려 나가고, 다음 컷이 같은 쪽에서 쓸려 들어온다.
          const out = wayOf[cuts[at + 1]?.from], into = wayOf[cut.from], tail = clamp((t - long + .13) / .13), head = clamp(1 - t / .16);
          if (out && tail) { const push = tail ** 2; x += out[0] * push * .16; y += out[1] * push * .16; sweep = [out[0] * push * .22, out[1] * push * .22]; }
          if (into && head) { const push = head ** 2; x -= into[0] * push * .16; y -= into[1] * push * .16; sweep = [into[0] * push * .22, into[1] * push * .22]; }
          if (cuts[at + 1]?.from === "deep" && tail) { zoom *= 1 + tail ** 2 * .7; burst = tail ** 2 * .3; }
          if (cut.from === "deep" && head) { zoom *= 1 + head ** 2 * .35; burst = head ** 2 * .22; }
        }
        const dark = cut.from === "dark" ? clamp(t / .7) : 1, close = cuts[at + 1]?.from === "dark" || at === cuts.length - 1 ? clamp((long - t) / .6) : 1;
        view.show({ image: cut.clip || images[list[key]], x, y, zoom, turn, sweep, burst, clock: spec.still ? 0 : held, bends: cut.bend || [], dim: dark * close, ink: cut.ink && !spec.still && t < .16 ? (t < .08 ? 1 : 2) : 0, tone: cut.tone });
        pen.clearRect(0, 0, wide, tall);
        if (!spec.still) for (const name of cut.air || []) { pen.save(); AIR[name](pen, wide, tall, held); pen.restore(); }
      }
      function keys(event) {
        if (!["Escape", "Enter", " ", "Tab"].includes(event.key)) return;
        event.stopImmediatePropagation();
        if (event.target === find("skip") && event.key !== "Escape" && event.key !== "Tab") return;
        event.preventDefault();
        if (event.key === "Tab") find("skip").focus({ preventScroll: true }); else if (event.key === "Escape") finish(false); else skipTo();
      }
      box.addEventListener("click", (event) => { if (event.target.closest(".movie-skip")) finish(false); else skipTo(); });
      addEventListener("keydown", keys, true);
      running = () => finish(false);
      // 시험할 때 원하는 때로 옮겨 본다.
      FILM.at = (time) => { clock = time; before = 0; }; FILM.starts = starts;
      box.classList.add("is-open");
      box.focus({ preventScroll: true });
      open(0);
      frame = requestAnimationFrame(draw);
    });
  }
  const FILM = { play, ready, has: (world, number) => Boolean(cutsOf(world, number)), stop: () => running?.(), FILMS, AIR, EASE, urlOf };
  root.FILM = FILM;
  if (typeof module !== "undefined" && module.exports) module.exports = FILM;
}(typeof globalThis === "undefined" ? this : globalThis));
