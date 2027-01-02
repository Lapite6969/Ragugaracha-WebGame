"use strict";

// 살아 있는 배경. 스타일마다 그린 그림 한 장(assets/scene/<스타일>-bg.webp)을 그래픽카드로 움직인다.
// 마우스를 따라 깊이감 있게 천천히 밀리고, 등불이 일렁이고, 안개와 물결이 흐르고, 비·불티·꽃잎·별·글자가 떨어진다.
// 화면 효과를 끄거나 움직임 줄이기를 켜면 그림만 보인다. 그래픽카드를 쓸 수 없어도 그림은 보인다.
const SCENE_LIVE = (() => {
  const VERTEX = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}";
  const FRAGMENT = `precision highp float;varying vec2 v;uniform sampler2D art;uniform vec2 size,pic,look,spot;uniform vec3 fogc,lamp,night;uniform vec4 way,pool;uniform vec3 tint;uniform vec2 storm;uniform vec4 fire;uniform float time,fog,flick,wave,kind,much,go,dim;
float h(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float cloud(vec2 q){return n(q)*.55+n(q*2.1+7.)*.3+n(q*4.3+3.)*.15;}
vec3 fall(vec2 s,vec3 c){vec3 add=vec3(0.);for(int i=0;i<4;i++){float k=float(i),near=1.+k*.75,cell=mix(26.,9.,k/3.);vec2 q=s*cell;
if(kind<.5){q=vec2(s.x*cell*2.6+s.y*1.6,s.y*cell*.30+time*(3.4+k*.6));vec2 id=floor(q),f=fract(q);float on=step(.62,h(id+k*9.));add+=on*c*.30*smoothstep(.5,.1,abs(f.x-.5)*7.)*smoothstep(0.,.35,f.y)*smoothstep(1.,.75,f.y)/near;}
else{float up=way.y*(.35+k*.12),sway=sin(time*(.5+k*.1)+s.y*3.+k)*way.z;q+=vec2(time*way.x*(.4+k*.2)+sway,time*up);vec2 id=floor(q),f=fract(q)-.5;float r=h(id+k*17.);if(r>.62){vec2 o=(vec2(h(id+3.),h(id+5.))-.5)*.6;vec2 g=f-o;float a=time*(r-.5)*3.+r*9.;g=mat2(cos(a),-sin(a),sin(a),cos(a))*g;
float life=.55+.45*sin(time*(1.+r*3.)+r*40.);float d;
if(kind<1.5)d=smoothstep(.075*r,.0,length(g))*life*1.5;
else if(kind<2.5){g.x*=1.+.9*abs(sin(a*1.3));g*=1.35;d=smoothstep(.17,.14,length(vec2(g.x,g.y+.10*g.x*g.x*8.)))*.72;}
else if(kind<3.5){g=abs(g);d=(smoothstep(.02,.0,min(g.x,g.y))*smoothstep(.22*r,.0,max(g.x,g.y))+smoothstep(.05,.0,length(g)))*life;}
else{vec2 b=floor(f*9.);d=step(.5,h(b+id+floor(time*3.)))*step(max(abs(b.x+.5),abs(b.y+.5)),3.)*.45*life;}
add+=c*d*(.35+.65*k/3.);}}}return add;}
vec4 flame(vec2 p,float seed){float t=time*1.5+seed*20.;p.x+=(n(vec2(p.y*2.4-t*1.7,seed*9.))-.5)*.55*p.y+(n(vec2(p.y*6.-t*3.1,seed*5.))-.5)*.20*p.y;float body=1.-p.y*.72;float w=.62*sqrt(max(0.,p.y+.12))*body*body*(1.25+.3*n(vec2(t*2.,seed)));float f=smoothstep(w,w*.12,abs(p.x))*smoothstep(1.35,.25,p.y+n(vec2(p.x*5.,p.y*3.-t*2.6))*.75)*step(-.12,p.y);
vec3 c=mix(vec3(.75,.07,.01),mix(vec3(1.,.36,.03),vec3(1.,.82,.36),smoothstep(.55,1.,f)),smoothstep(.1,.6,f));return vec4(c*f*2.1,f);}
float bowl(vec2 p){float d=step(abs(p.x),.50-.35*smoothstep(-.10,-.46,p.y))*step(p.y,-.06)*step(-.46,p.y);d=max(d,step(abs(p.x),.055+.02*sin(p.y*17.))*step(p.y,-.4)*step(-2.5,p.y));d=max(d,step(abs(p.x),.56)*step(abs(p.y+.08),.045));for(int i=0;i<2;i++){float s=float(i)*2.-1.;vec2 q=p-vec2(s*.52,.06);d=max(d,step(abs(q.x)+abs(q.y)*.32,.055));}return d;}
void main(){float ratio=size.x/size.y,own=pic.x/pic.y;vec2 q=v-.5;if(ratio>own)q.y*=own/ratio;else q.x*=ratio/own;
q*=.93-.10*go;if(night.x>0.)q.x=tan(atan(q.x*2.2)+look.x*.075+sin(time*.11)*.012)/2.2;float deep=smoothstep(.05,.75,length(q*vec2(1.,1.25)))+max(0.,-q.y)*.7;q+=look*(.006+.016*deep);q.x+=sin(time*.17)*.004*(1.+deep);q.y+=cos(time*.13)*.003;
if(wave>0.){float low=smoothstep(way.w,way.w-.28,v.y);if(pool.x>0.){vec2 t=vec2(q.x+.5,.5-q.y);low=smoothstep(.47,.58,t.y)*smoothstep(0.,.06,t.x-pool.x+(t.y-.55)*pool.y)*smoothstep(0.,.05,pool.z-(t.y-.5)*pool.w-t.x);}q.x+=sin(q.y*70.+time*1.7)*.0022*wave*low;q.y+=sin(q.x*34.+time*1.1)*.0016*wave*low;}
vec3 raw=texture2D(art,vec2(q.x+.5,.5-q.y)).rgb,c=raw;float l=dot(c,vec3(.3,.59,.11));
if(night.x>0.){vec3 t=pow(c,vec3(2.2));vec2 p=vec2((v.x-.5)*ratio,v.y-.5)-spot;float d=length(p*vec2(1.,1.12));float shake=.86+.14*n(vec2(time*7.,2.))+.06*sin(time*23.)*step(.93,n(vec2(time*1.3,9.)));
float beam=(exp(-d*d*9.)*1.25+exp(-d*d*2.)*.22)*shake;float sky=smoothstep(.55,.98,l);vec3 day=t*night+t*lamp*beam;day=mix(day,night*2.6+lamp*beam*.16,sky*.8);c=pow(day/(day+.55)*1.28,vec3(.4545));l=dot(c,vec3(.3,.59,.11));}
if(fire.w>0.){vec2 a=vec2((q.x-fire.x)*own,q.y-fire.z)/fire.w,b=vec2((q.x-fire.y)*own,q.y-fire.z)/fire.w;float s1=.8+.4*n(vec2(time*6.,1.)),s2=.8+.4*n(vec2(time*6.,8.));vec3 t=pow(raw,vec3(2.2));t=min(t,vec3(.20))*(1.-.9*smoothstep(.42,.8,dot(raw,vec3(.3,.59,.11))));float g1=exp(-dot(a,a)*.13)*s1,g2=exp(-dot(b,b)*.13)*s2;vec3 lin=pow(c,vec3(2.2))+t*vec3(1.,.30,.07)*(g1+g2)*.75+vec3(1.,.26,.04)*(exp(-length(a-vec2(0.,.3))*2.3)*s1+exp(-length(b-vec2(0.,.3))*2.3)*s2)*.16;float iron=max(bowl(a),bowl(b));lin=mix(lin,vec3(.0022,.0014,.0012)+vec3(.09,.022,.004)*smoothstep(-.42,-.05,max(a.y*step(abs(a.x),.7),b.y*step(abs(b.x),.7))-1.*(1.-step(min(abs(a.x),abs(b.x)),.7)))*.6,iron);vec4 f1=flame(a,.1),f2=flame(b,.7);lin=lin*(1.-max(f1.a,f2.a)*.8)+f1.rgb+f2.rgb;c=pow(lin,vec3(.4545));l=dot(c,vec3(.3,.59,.11))*.5;}
float f=n(vec2(time*3.1,1.))*.6+n(vec2(time*8.7,4.))*.4-.5;float warm=smoothstep(.45,.95,l)*smoothstep(-.1,.25,dot(c-l,lamp-dot(lamp,vec3(.333))));
c*=1.+f*flick*(.35+warm*1.3);c+=lamp*warm*warm*flick*(.18+f*.25);
if(fog>0.){float m=cloud(vec2(v.x*2.4*ratio+time*.045,v.y*3.2-time*.012)+cloud(v*4.+time*.03));c=mix(c,fogc,fog*smoothstep(.36,.85,m)*(1.-v.y*.55));}
c*=mix(tint,vec3(.92),smoothstep(.70,.92,l)*step(tint.r,.99));if(storm.x>0.){float beat=floor(time/7.3),at=fract(time/7.3)*7.3-h(vec2(beat,3.))*4.,bolt=at>0.?exp(-at*2.6)*(.7+.3*sin(at*23.)):0.;float m=cloud(vec2(v.x*2.2*ratio-time*.03,v.y*4.)+cloud(v*3.+time*.02)*1.4);c=mix(c,c*(.42+.95*m),storm.x*smoothstep(.36,.6,v.y));c+=vec3(.34,.52,.58)*bolt*storm.x*smoothstep(.36,.95,v.y)*smoothstep(.35,.85,m)*exp(-abs(v.x-.15-h(vec2(beat,8.))*.7)*3.)*.9;float low=exp(-pow((v.y-storm.y)*15.,2.));c=mix(c,vec3(.10,.17,.18),low*.55*smoothstep(.25,.8,cloud(vec2(v.x*3.*ratio+time*.06,v.y*9.))));}
vec2 s=vec2((v.x-.5)*ratio,v.y)+look*.05;c+=fall(s,lamp)*much;
c*=1.-.42*smoothstep(.45,1.05,length((v-.5)*vec2(1.15,1.)));c=mix(c,vec3(0.),dim);gl_FragColor=vec4(c,1.);}`;
  // kind: 0 비, 1 불티·먼지·빛 알갱이, 2 꽃잎, 3 별, 4 글자 / way: 옆·위로 가는 빠르기, 흔들림, 물이 시작되는 높이 / pool: 그림 가운데에만 물이 있을 때 왼쪽·오른쪽 물가
  const WORLDS = typeof SCENE_WORLDS === "undefined" ? {} : SCENE_WORLDS; // 사진 없이 통째로 그리는 배경
  const KINDS = {
    classic: { kind: 0, much: 0.75, lamp: [0.78, 0.9, 1], fogc: [0.18, 0.26, 0.32], fog: 0.22, flick: 0.10, wave: 1, way: [0, 0, 0, 0.42] },
    horror: { kind: 1, much: 0.08, night: [0.010, 0.014, 0.019], lamp: [0.20, 0.155, 0.105], fogc: [0.016, 0.021, 0.027], fog: 0.7, tint: [0.74, 0.76, 0.8], flick: 0.12, wave: 0, way: [0.35, -0.1, 0.4, 0] },
    pink: { kind: 2, much: 0.32, lamp: [1, 0.62, 0.8], fogc: [1, 0.86, 0.93], fog: 0.12, flick: 0.05, wave: 0, way: [0.5, 1, 0.9, 0] },
    cyber: { kind: 0, much: 1, lamp: [0.45, 0.85, 1], fogc: [0.28, 0.12, 0.42], fog: 0.25, flick: 0.22, wave: 0.6, way: [0, 0, 0, 0.3] },
    dungeon: { kind: 1, much: 0.75, night: [0.016, 0.019, 0.034], lamp: [0.13, 0.055, 0.022], fogc: [0.030, 0.020, 0.018], fog: 0.34, flick: 0.6, wave: 0, way: [0.2, -1.3, 0.7, 0], fire: [-0.335, 0.335, -0.10, 0.17] },
    pirate: { kind: 1, much: 0.22, lamp: [1, 0.72, 0.42], fogc: [0.62, 0.50, 0.38], fog: 0.16, flick: 0.35, wave: 2.4, way: [0.4, -0.12, 0.6, 0.34], pool: [0.47, 0.55, 0.64, 0.16] },
    space: { kind: 3, much: 0.7, lamp: [0.7, 0.88, 1], fogc: [0.12, 0.2, 0.42], fog: 0.12, flick: 0.10, wave: 0, way: [-0.3, 0.05, 0.1, 0] },
    dev: { kind: 4, much: 0.3, night: [0.030, 0.052, 0.056], lamp: [0.35, 1, 0.55], fogc: [0.03, 0.12, 0.06], fog: 0.16, flick: 0.22, wave: 0, way: [0, 1.6, 0, 0] },
  };
  // 휴대폰은 작은 그림(assets/scene/m)을 쓴다. themes.css 의 --st-desk 도 같은 그림을 가리켜야 두 번 받지 않는다.
  const address = (style, name = "bg") => `./assets/scene/${name !== "still" && innerWidth < 900 ? "m/" : ""}${style}-${name}.webp?v=4`;
  const calm = () => FX.still;
  let canvas = null, gl = null, at = null, texture = null, picture = null, programs = {}, slotOf = 0, rebuilt = 0, wanted = "", frame = 0, last = 0, slow = 0, scale = 1, push = 0, blackout = 0, fresh = false;
  const look = [0, 0], aim = [0, 0];
  window.addEventListener("pointermove", (event) => { aim[0] = event.clientX / innerWidth - 0.5; aim[1] = 0.5 - event.clientY / innerHeight; }, { passive: true });

  function begin() {
    canvas = document.createElement("canvas");
    canvas.id = "sceneLive";
    canvas.setAttribute("aria-hidden", "true");
    gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    programs = {};
    texture = gl.createTexture();
    canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); gl = null; canvas.remove(); canvas = null; document.documentElement.classList.remove("scene-live"); if (rebuilt < 3) { rebuilt += 1; setTimeout(() => void show(), 4000 * rebuilt); } });
    (document.querySelector(".app-shell > .fx-desk") || document.body).append(canvas);
    return true;
  }
  // 스타일에 맞는 그리기 프로그램. 한 번 만든 것은 다시 쓴다.
  function use(style) {
    const key = WORLDS[style] ? style : "photo";
    if (!programs[key]) {
      const part = (type, code) => { const shader = gl.createShader(type); gl.shaderSource(shader, code); gl.compileShader(shader); return shader; };
      const program = gl.createProgram(), back = part(gl.FRAGMENT_SHADER, WORLDS[style]?.code || FRAGMENT);
      gl.attachShader(program, part(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(program, back);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn("움직이는 배경을 만들지 못했습니다:", gl.getShaderInfoLog(back)); return false; }
      programs[key] = { program, at: Object.fromEntries(["art", "size", "pic", "look", "spot", "night", "tint", "storm", "fire", "fogc", "lamp", "way", "time", "fog", "flick", "wave", "kind", "much", "go", "dim", "soft", "pick", "pool"].map((name) => [name, gl.getUniformLocation(program, name)])) };
    }
    gl.useProgram(programs[key].program);
    at = programs[key].at;
    slotOf = gl.getAttribLocation(programs[key].program, "p");
    gl.enableVertexAttribArray(slotOf);
    gl.vertexAttribPointer(slotOf, 2, gl.FLOAT, false, 0, 0);
    return true;
  }
  // 화면 크기를 매번 물으면 그때마다 배치를 다시 셈한다. 1초에 한 번만 잰다.
  let wide = 0, high = 0, sizedAt = -1e9;
  function draw(now) {
    frame = 0;
    if (!gl || !picture || document.hidden) return;
    frame = requestAnimationFrame(draw);
    const gap = now - last;
    if (gap < 30 || hidden()) return; // 1초에 30장이면 충분하다. 게임 화면이 먼저다.
    last = now;
    // 컴퓨터가 버거워하면 저절로 거칠게 그린다.
    slow = slow * 0.9 + (gap > 55 ? 1 : 0) * 0.1;
    if (slow > 0.6 && scale > 0.4) { scale *= 0.8; slow = 0; }
    if (now - sizedAt > 1_000) { wide = innerWidth; high = innerHeight; sizedAt = now; }
    const width = Math.max(320, Math.round(wide * Math.min(1.25, devicePixelRatio || 1) * scale)), height = Math.max(200, Math.round(width * high / wide));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); }
    look[0] += (aim[0] - look[0]) * 0.05;
    look[1] += (aim[1] - look[1]) * 0.05;
    push *= 0.94;
    const own = KINDS[wanted] || KINDS.classic, soft = FX.level === "full" ? 1 : 0.75;
    gl.uniform2f(at.size, width, height);
    gl.uniform2f(at.pic, picture.naturalWidth || picture.width, picture.naturalHeight || picture.height);
    gl.uniform1f(at.soft, soft);
    gl.uniform1f(at.pick, Number(document.documentElement.dataset.warp) || 0);
    gl.uniform3f(at.tint, ...(own.tint || [1, 1, 1]));
    gl.uniform2f(at.storm, ...(own.storm || [0, 0]));
    gl.uniform4f(at.fire, ...(own.fire || [0, 0, 0, 0]));
    gl.uniform2f(at.look, look[0], look[1]);
    // 사진에는 밤을 입히고, 손전등처럼 마우스를 따라오는 불빛으로 비춘다.
    gl.uniform3f(at.night, ...(own.night || [0, 0, 0]));
    gl.uniform2f(at.spot, look[0] * wide / high * 0.85 + Math.sin(now / 3100) * 0.03, look[1] * 0.7 + Math.cos(now / 2300) * 0.02 - 0.04);
    gl.uniform3f(at.fogc, ...own.fogc);
    gl.uniform3f(at.lamp, ...own.lamp);
    gl.uniform4f(at.way, ...own.way);
    gl.uniform4f(at.pool, ...(own.pool || [0, 0, 0, 0]));
    gl.uniform1f(at.time, (now / 1000) % 3600);
    gl.uniform1f(at.fog, own.fog);
    gl.uniform1f(at.flick, own.flick * soft * 0.6);
    gl.uniform1f(at.wave, own.wave);
    gl.uniform1f(at.kind, own.kind);
    gl.uniform1f(at.much, own.much * soft);
    gl.uniform1f(at.go, push);
    gl.uniform1f(at.dim, blackout);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 첫 장을 그린 다음에 보여 준다. 먼저 보여 주면 느린 기기에서 잠깐 까맣다.
    if (fresh) { fresh = false; document.documentElement.classList.add("scene-live"); }
  }
  // 기본 스타일은 원래 바탕을 그대로 두고, 이야기 화면에서만 배경을 쓴다.
  const hidden = () => wanted === "classic" && !document.body.classList.contains("story-talking") || document.documentElement.hasAttribute("data-wallpaper") && !document.body.classList.contains("story-talking");
  const run = () => { if (!frame && gl && picture && !document.hidden && !calm()) frame = requestAnimationFrame(draw); };
  document.addEventListener("visibilitychange", run);
  // 이야기를 읽는 동안에는 화면의 테마와 상관없이 그 이야기의 배경을 그린다.
  const worldNow = () => document.body?.classList.contains("story-talking") && document.getElementById("storyTalk").dataset.world || uiStyle();
  async function show(style = worldNow()) {
    // 기본 테마의 첫 화면에는 이 배경이 보이지 않는다. 이야기를 열기 전에는 그림도 그리기 프로그램도 준비하지 않는다.
    if (!canvas && style === "classic" && !document.body.classList.contains("story-talking")) { wanted = ""; return; }
    wanted = style;
    const root = document.documentElement;
    root.style.setProperty("--scene", `url("${address(style, KINDS[style]?.night || KINDS[style]?.storm ? "still" : "bg")}")`);
    const image = new Image();
    image.src = address(style);
    try { await image.decode(); } catch { root.classList.remove("scene-live"); return; } // 그림은 themes.css 의 바탕이 그대로 보여 준다
    if (wanted !== style) return;
    root.classList.add("scene-on");
    if (calm() || (!canvas && !begin())) { root.classList.remove("scene-live"); return; }
    picture = null;
    if (!use(style)) { root.classList.remove("scene-live"); return; }
    if (WORLDS[style]?.art) await document.fonts?.load('40px "RaguDoHyeon"', "가").catch(() => {});
    const paper = await WORLDS[style]?.art?.() || image;
    if (wanted !== style || !gl) return;
    picture = paper;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    fresh = true;
    run();
  }
  return Object.freeze({
    show, address, look,
    follow() { if (worldNow() !== wanted) void show(); else run(); },
    // 화면이 바뀔 때 배경 속으로 한 걸음 들어간다.
    step(size = 1) { push = size; run(); },
    // 화면 효과 단계를 바꿨을 때
    refresh() { if (calm()) { cancelAnimationFrame(frame); frame = 0; document.documentElement.classList.remove("scene-live"); } else void show(); },
  });
})();
document.addEventListener("uistylechange", () => void SCENE_LIVE.show());
document.addEventListener("screenchange", () => SCENE_LIVE.step(0.8));
document.addEventListener("DOMContentLoaded", () => void SCENE_LIVE.show(), { once: true });
window.addEventListener("fx:level", () => SCENE_LIVE.refresh());
