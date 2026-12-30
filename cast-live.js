"use strict";

// 살아 있는 일러스트. 한 장의 그림을 그래픽카드로 조금씩 휘어서 숨 쉬고, 머리카락과 옷자락이 흔들리고, 고개가 움직이게 한다.
// 얼굴은 표정 조각을 겹쳐 바꾼다: 눈 감은 조각으로 깜빡이고, 입 벌린 조각으로 말한다.
// 그래픽카드를 쓸 수 없으면 그림을 그대로 보여 준다. 움직임 줄이기를 켠 사람에게도 가만히 보여 준다.
const LIVE = (() => {
  const VERTEX = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
  // face: 얼굴 가운데(x, y)와 크기, hold: 얼굴이 굳어 있는 정도, eyes·mouth: 조각을 보일 정도, look: 고개 방향
  const FRAGMENT = `precision highp float;varying vec2 v;uniform sampler2D art,patchA,patchB;uniform vec4 face,box;uniform float time,seed,power,eyes,mouth,mood;uniform vec2 look;uniform vec4 air,rim;
vec4 pick(vec2 q){vec4 c=texture2D(art,q);vec2 r=(q-box.xy)/box.zw;if(r.x>0.&&r.x<1.&&r.y>0.&&r.y<1.){vec2 e=min(r,1.-r);float edge=smoothstep(0.,.10,min(e.x,e.y));
float top=smoothstep(.50,.42,r.y),low=smoothstep(.56,.64,r.y);vec4 a=texture2D(patchA,r),b=texture2D(patchB,r);c=mix(c,vec4(a.rgb*c.a,c.a),edge*max(eyes*top,mood*0.)*1.);c=mix(c,vec4(b.rgb*c.a,c.a),edge*mouth*low);}return c;}
void main(){vec2 q=vec2(v.x,1.-v.y),f=(q-face.xy)/face.zw;float t=time+seed;
float far=smoothstep(.75,2.6,length(f*vec2(1.,.8)));float side=smoothstep(.55,1.9,abs(f.x));float down=smoothstep(-.3,3.2,f.y);
float breath=sin(t*1.65)*.5+.5;vec2 d=vec2(0.);
d.y+=breath*.0042*smoothstep(3.4,.6,f.y)*power;d.x+=(q.x-face.x)*breath*.010*smoothstep(1.1,1.9,f.y)*smoothstep(3.6,2.2,f.y)*power;
float wave=sin(t*1.10+q.y*5.5)+.55*sin(t*1.83+q.y*9.+q.x*4.)+.25*sin(t*3.1+q.y*15.);
d.x+=wave*.0062*side*(.25+down)*power;d.y+=sin(t*1.4+q.x*8.)*.0026*side*down*power;
float head=1.-smoothstep(.9,1.9,length(f*vec2(.85,1.)));d+=look*vec2(.012,.008)*head*(1.+.55*(1.-min(1.,length(f))));d.x+=sin(t*.62)*.0034*head*power;
vec4 c=pick(q-d);
// 무비에서는 배경의 빛을 입힌다: 전체에 스미는 색(air)과 한쪽 가장자리의 빛(rim)
if(air.a>0.){c.rgb=mix(c.rgb,c.rgb*air.rgb*1.45,air.a);float e=c.a*(1.-texture2D(art,q-d+vec2(-.010,-.006)).a);c.rgb+=rim.rgb*rim.a*e;}gl_FragColor=c;}`;
  const SCALE_LIMIT = 1.6;
  const still = () => FX.still;
  const pictures = new Map();
  function picture(url) {
    if (!pictures.has(url)) {
      const job = new Promise((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = () => { pictures.delete(url); fail(new Error(url)); }; image.src = url; });
      pictures.set(url, job);
    }
    return pictures.get(url);
  }
  const alive = new Set();
  let frame = 0;
  function loop(now) {
    frame = 0;
    for (const one of alive) if (one.canvas.isConnected) one.draw(now / 1000); else one.stop();
    if (alive.size && !document.hidden) frame = requestAnimationFrame(loop);
  }
  function wake() { if (!frame && alive.size && !document.hidden) frame = requestAnimationFrame(loop); }
  document.addEventListener("visibilitychange", wake);

  // art: { url, face:[x,y,w,h], box:[x,y,w,h], closed, moods:{이름:주소}, talk, poses:{감정:{url, face}}, still(표정) }
  function mount(holder, art, mood = "normal") {
    holder.innerHTML = art.still(mood);
    const image = holder.firstElementChild;
    const self = { mood, talking: false, canvas: null, stop() { alive.delete(self); self.gl?.getExtension("WEBGL_lose_context")?.loseContext(); }, setMood() {}, setTalking(on) { self.talking = on; } };
    const stay = (next) => { if (next !== self.mood) { self.mood = next; holder.innerHTML = art.still(next); } };
    if (still()) { self.setMood = stay; return self; }
    const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) { self.setMood = stay; return self; }
    canvas.className = "live-art";
    self.canvas = canvas;
    self.gl = gl;
    const part = (type, code) => { const shader = gl.createShader(type); gl.shaderSource(shader, code); gl.compileShader(shader); return shader; };
    const program = gl.createProgram(), back = part(gl.FRAGMENT_SHADER, FRAGMENT);
    gl.attachShader(program, part(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, back);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn("움직이는 그림을 만들지 못했습니다:", gl.getShaderInfoLog(back)); return self; }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, "p");
    gl.vertexAttribPointer(gl.getAttribLocation(program, "p"), 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const at = Object.fromEntries(["art", "patchA", "patchB", "face", "box", "time", "seed", "power", "eyes", "mouth", "mood", "look", "air", "rim"].map((name) => [name, gl.getUniformLocation(program, name)]));
    const layers = [0, 1, 2].map(() => gl.createTexture());
    const put = (index, source) => {
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, layers[index]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    };
    ["art", "patchA", "patchB"].forEach((name, index) => gl.uniform1i(at[name], index));
    gl.uniform4f(at.face, ...art.face);
    gl.uniform4f(at.box, ...art.box);
    const seed = Math.random() * 40;
    let base = null, ready = false, blinkAt = 1.5 + Math.random() * 3, open = 0, turn = 0;
    // 표정은 얼굴 조각만 바꿔 원래 그림 위에 얹는다. 눈 감은 조각과 말하는 조각도 같은 자리를 쓴다.
    async function dress(next) {
      const pose = art.poses?.[next], url = pose?.url || art.url, changed = self.url && self.url !== url;
      const now = ++turn, [whole, face, closed, talk] = await Promise.all([picture(url), art.moods?.[next] ? picture(art.moods[next]) : null, art.closed ? picture(art.closed) : null, art.talk ? picture(art.talk) : null]);
      if (now !== turn) return;
      self.url = url;
      gl.uniform4f(at.face, ...(pose || art).face);
      if (changed) canvas.animate([{ opacity: .25, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
      base ||= document.createElement("canvas");
      base.width = whole.naturalWidth;
      base.height = whole.naturalHeight;
      const pen = base.getContext("2d");
      pen.clearRect(0, 0, base.width, base.height);
      pen.drawImage(whole, 0, 0);
      if (face) { pen.globalCompositeOperation = "source-atop"; pen.drawImage(face, art.box[0] * base.width, art.box[1] * base.height, art.box[2] * base.width, art.box[3] * base.height); pen.globalCompositeOperation = "source-over"; }
      put(0, base);
      put(1, closed || face || whole);
      put(2, talk || face || whole);
      self.shut = !closed || ["happy", "shy"].includes(next) && art.closedMoods?.includes(next);
      self.mute = !talk;
      ready = true;
      if (!canvas.isConnected) { holder.append(canvas); image.remove(); }
    }
    self.setMood = (next) => { if (next !== self.mood) { self.mood = next; void dress(next).catch(() => {}); } };
    self.draw = (time) => {
      if (!ready) return;
      const area = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, SCALE_LIMIT), width = Math.min(base.width, Math.round(area.width * ratio)), height = Math.round(width * base.height / base.width);
      if (!width) return;
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
      if (time > blinkAt + 0.2) blinkAt = time + (Math.random() < 0.18 ? 0.12 : 2.2 + Math.random() * 3.6);
      const blink = self.shut ? 0 : Math.max(0, 1 - Math.abs(time - blinkAt - 0.07) / 0.075);
      const goal = self.talking && !self.mute ? Math.max(0, Math.sin(time * 15) * 0.6 + Math.sin(time * 23.7) * 0.5) : 0;
      open += (goal - open) * 0.45;
      gl.uniform1f(at.time, time);
      gl.uniform1f(at.seed, seed);
      gl.uniform1f(at.power, self.power ?? 1);
      gl.uniform1f(at.eyes, Math.min(1, blink * 1.6));
      gl.uniform1f(at.mouth, Math.min(1, open * 1.5));
      gl.uniform2f(at.look, look[0], look[1]);
      gl.uniform4f(at.air, ...(self.air || [1, 1, 1, 0]));
      gl.uniform4f(at.rim, ...(self.rim || [0, 0, 0, 0]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    void dress(mood).then(() => { alive.add(self); wake(); for (const pose of Object.values(art.poses || {})) void picture(pose.url).catch(() => {}); }).catch(() => {});
    return self;
  }
  // 마우스나 손가락 쪽으로 고개를 조금 돌린다.
  const look = [0, 0], aim = [0, 0];
  window.addEventListener("pointermove", (event) => { aim[0] = event.clientX / innerWidth * 2 - 1; aim[1] = event.clientY / innerHeight * 2 - 1; }, { passive: true });
  setInterval(() => { look[0] += (aim[0] - look[0]) * 0.12; look[1] += (aim[1] - look[1]) * 0.12; }, 40);
  return Object.freeze({ mount, picture, get count() { return alive.size; } });
})();
