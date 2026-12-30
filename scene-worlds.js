"use strict";

// 사진 없이 그래픽카드가 통째로 그리는 배경. scene-live.js 가 부른다.
// 사이버: 비 오는 밤, 네온 간판과 차 사이로 날아가는 골목. 우주: 고리 행성 옆을 지나는 항로.
const SCENE_WORLDS = (() => {
  const HEAD = `precision highp float;varying vec2 v;uniform sampler2D art;uniform vec2 size,look;uniform float time,go,dim,soft,pick;
float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 q){float s=0.,a=.5;for(int i=0;i<4;i++){s+=n(q)*a;q=mat2(1.6,1.2,-1.2,1.6)*q+7.;a*=.5;}return s;}
vec3 film(vec3 c){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(.4545));}
`;
  const CYBER = HEAD + `const float L=7.;
float wide(float k,float s){return 3.5+h(vec2(k,s*3.1+5.))*2.2;}
float tall(float k,float s){return 9.+h(vec2(k*1.7,s+9.))*h(vec2(k*2.3,s+4.))*46.;}
vec3 neon(float r){return r<.30?vec3(1.,.07,.33):r<.55?vec3(.03,.78,1.):r<.74?vec3(1.,.55,.05):r<.88?vec3(.45,.14,1.):vec3(.1,1.,.5);}
vec3 face(vec2 p,float id,float far){float kind=step(.5,h(vec2(id,3.)));vec2 q=vec2(p.x/L+h(vec2(id,4.))*step(.5,h(vec2(id,2.))),p.y/3.5),i=floor(q),f=fract(q);
vec3 w=texture2D(art,vec2(.5+.5*clamp(f.x,.002,.998),.5*kind+.5*(1.-clamp(f.y,.004,.996)))).rgb;w=mix(vec3(.42,.14,.03),w,smoothstep(95.,30.,far));
float col=floor(f.x*(kind<.5?3.:7.)),r=h(vec2(col+i.x*9.,i.y)+id*7.),on=step(.56,r);float bad=step(.965,r);on*=1.-bad*step(.45,n(vec2(time*7.,r*90.)));
vec3 t=mix(vec3(1.,.45,.14),vec3(.18,.55,1.),step(.60,h(vec2(col,i.y*1.3)+id)));t=mix(t,vec3(1.,.12,.45),step(.90,h(vec2(col,i.y*2.1)+id)));t=mix(t,vec3(.25,1.,.62),step(.96,h(vec2(col,i.y*3.1)+id)));
vec3 tint=neon(h(vec2(id,14.)));float low=smoothstep(13.,-1.,p.y);float lum=w.r*w.r;
vec3 c=lum*(vec3(.016,.022,.044)+tint*.030*low+vec3(.034,.016,.040)*low)+w.b*w.b*(vec3(.05,.09,.16)+tint*.15*low);c+=t*w.g*w.g*(on*1.15+.012);
return c;}
vec3 city(vec3 ro,vec3 rd,out float hit){vec3 c=vec3(0.),glow=vec3(0.);hit=400.;float s=rd.x>0.?1.:-1.,k0=floor(ro.z/L),before=0.;
for(int i=0;i<17;i++){float k=k0+float(i),z0=k*L,w=wide(k,s),top=tall(k,s),id=k*2.+s*.5+31.;
if(i>0){float t=(z0-ro.z)/rd.z;vec3 p=ro+rd*t;if(p.x*s>w&&p.y<top){hit=t;c=face(vec2(p.x*s,p.y),id+.7,t)*.8;break;}}
float b=h(vec2(id,21.));if(b>.18){float zb=z0+1.2+b*3.;float t=(zb-ro.z)/rd.z;if(t>.4){vec3 p=ro+rd*t;float bw=.75+.55*h(vec2(id,5.)),y0=-.4+h(vec2(id,6.))*4.5;vec2 q=vec2((w-p.x*s-.12)/bw,(p.y-y0)/(bw*4.));if(s>0.)q.x=1.-q.x;
float pick=floor(h(vec2(id,7.))*7.999);vec2 o=max(abs(q-.5)-.5,0.)*vec2(bw,bw*4.);float d=length(o);vec3 tint=neon(h(vec2(id,14.)));float dead=step(.86,h(vec2(id,17.)));float buzz=1.-dead*.8*step(.55,n(vec2(time*9.,id)));
if(d<=0.&&p.x*s<w){vec3 a=texture2D(art,vec2((pick+clamp(q.x,.02,.98))/16.,.5*(1.-clamp(q.y,.01,.99)))).rgb;hit=t;c=vec3(.012,.014,.026)+(a.r*tint*2.6+a.g*vec3(1.6,1.5,1.35)+a.b*tint*.9)*buzz;break;}
glow+=tint*buzz*exp(-d*2.3)*.20*exp(-t*.022)*smoothstep(1.,7.,t);}}
float t=(s*w-ro.x)/rd.x;vec3 p=ro+rd*t;if(p.z<z0+L&&p.z>=z0&&t>0.&&p.y<top){hit=t;c=face(p.zy,id,t);
float ad=h(vec2(id,33.));if(ad>.52){vec2 q=vec2((p.z-z0-1.)/4.6,(p.y-1.2-ad*5.)/2.3);if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){if(s<0.)q.x=1.-q.x;q.x=1.-q.x;float which=floor(h(vec2(id,35.))*3.999);float tear=step(.965,n(vec2(floor(q.y*14.),floor(time*7.))))*.12;vec2 at=vec2((mod(which,2.)+clamp(fract(q.x+tear),.01,.99))*.25,.5+.25*(floor(which*.5)+1.-clamp(q.y,.02,.98)));vec3 a=texture2D(art,at).rgb;vec3 tint=neon(h(vec2(id,36.)));float line=.72+.28*sin(q.y*90.-time*9.);c=(a.r*tint*2.+a.g*vec3(1.5)+a.b*tint*.5+tint*.07)*line;}}
break;}}
float lift=max(rd.y,0.);vec3 haze=mix(vec3(.105,.020,.088),vec3(.006,.013,.032),smoothstep(0.,.36,lift));
if(hit>399.){float m=fbm(rd.xy/(.25+lift)*1.1+vec2(time*.02,0.));c=haze*(.55+m*.9);for(int i=0;i<2;i++){float f=float(i),a=sin(time*(.21+f*.09)+f*2.)*.55+(f-.5)*.5;vec2 q=rd.xy-vec2((f-.5)*.9,-.1);float d=abs(q.x*cos(a)-q.y*sin(a));c+=vec3(.12,.22,.34)*smoothstep(.05,0.,d)*smoothstep(0.,.3,q.y)*smoothstep(1.1,.2,q.y)*.55;}}
else c=mix(haze*.9,c,exp(-hit*.017));
c+=glow;
for(int i=0;i<16;i++){float f=float(i),dir=mod(f,2.)<1.?1.:-1.;vec3 p=vec3(dir*(.7+h(vec2(f,1.))*1.5),.3+h(vec2(f,2.))*5.5,0.);float span=120.;p.z=mod(h(vec2(f,3.))*span+time*dir*(10.+h(vec2(f,4.))*9.)-(dir>0.?0.:0.)-ro.z,span)-3.;p.xy-=ro.xy;float t=dot(p,rd);if(t>.5&&t<hit){vec3 q=p-rd*t;q.x=abs(q.x)-.22;float d=dot(q,q)+abs(q.x)*0.;vec3 tail=dir>0.?vec3(1.,.05,.09):vec3(1.,.86,.62);c+=tail*(.0032/(d+.0012*(1.+t*.05)))*exp(-t*.028);vec3 u=p-rd*t;c+=tail*.05*exp(-abs(u.y)*26.)*exp(-abs(u.x)*2.2)*exp(-t*.03);}}
return c;}
void main(){float ratio=size.x/size.y;vec2 u=(v-.5)*vec2(ratio,1.);float turn=sin(time*.09)*.10+look.x*.34;
vec3 ro=vec3(sin(time*.13)*.45+look.x*.7,.55+sin(time*.17)*.22+look.y*.5,time*(1.9)+go*26.);vec3 rd=normalize(vec3(u.x,u.y+.10+look.y*.12,.92-go*.25));rd.xz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*rd.xz;float roll=sin(time*.11)*.018-look.x*.03;rd.xy=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*rd.xy;
float hit;vec3 c;float t=(-1.7-ro.y)/rd.y;
c=city(ro,rd,hit);
if(rd.y<0.&&t<hit){vec3 p=ro+rd*t;float wet=smoothstep(.36,.62,fbm(p.xz*.55));vec2 rip=vec2(n(p.xz*vec2(5.,2.4)+time*1.4),n(p.xz*vec2(5.,2.4)+40.-time*1.2))-.5;vec3 r=normalize(rd*vec3(1.,-1.,1.)+vec3(rip.x*.09,rip.y*.05,0.)*(1.1-wet*.7));if(abs(r.x)<.002)r.x=.002;float far;vec3 m=city(p,r,far);float edge=pow(1.+rd.y,3.);vec3 road=vec3(.012,.013,.02);road+=vec3(.5,.4,.12)*smoothstep(.07,.03,abs(p.x))*step(.45,fract(p.z*.22))*.12;float drop=0.;vec2 g=p.xz*2.6;vec2 id=floor(g);float a=fract(time*1.3+h(id)*9.),q=length(fract(g)-.5);drop=smoothstep(.05,0.,abs(q-a*.42))*(1.-a)*step(.4,h(id+3.));
vec3 floorc=road+m*(.16+.62*edge+.22*wet)+drop*vec3(.12,.16,.22)*exp(-t*.12);c=mix(vec3(.095,.019,.08),floorc,exp(-t*.021));}
for(int i=0;i<3;i++){float k=float(i),near=1.+k*.8;vec2 q=vec2(u.x*(26.-k*7.)+u.y*(2.4+look.x*5.),u.y*(1.5-k*.25)+time*(3.4+k*1.2)*(1.+go));vec2 id=floor(q),f=fract(q);float on=step(.55,h(id+k*9.));c+=on*vec3(.42,.58,.85)*.10*smoothstep(.10,.0,abs(f.x-.5))*smoothstep(0.,.5,f.y)*smoothstep(1.,.6,f.y)*soft/near*1.7;}
float g=step(.992,n(vec2(floor(v.y*42.),floor(time*11.))))*step(.72,n(vec2(floor(time*2.3),4.)));c=mix(c,c.brg*1.3,g*.5*soft);
c*=1.-.5*smoothstep(.5,1.1,length((v-.5)*vec2(1.2,1.05)));c=film(max(c*1.5-.006,0.));c=mix(c,vec3(0.),dim);gl_FragColor=vec4(c+(h(v*size+time)-.5)*.018,1.);}`;
  const SPACE = HEAD + `mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
vec3 stars(vec2 u){vec3 c=vec3(0.);float run=time*.028+go*.55;vec2 e=normalize(u+1e-4);for(int i=0;i<7;i++){float k=float(i),z=fract(run+k/7.),s=mix(17.,.9,z),fade=smoothstep(0.,.3,z)*smoothstep(1.,.86,z);vec2 g=u*s+k*37.7,id=floor(g),f=fract(g)-.5;float r=h(id);if(r>.52){vec2 o=f-(vec2(h(id+3.),h(id+7.))-.5)*.6;float a=dot(o,e),b=dot(o,vec2(-e.y,e.x));float len=1.+z*length(u)*3.+go*60.;float d=length(vec2(a/len,b));vec3 t=mix(vec3(.55,.75,1.),vec3(1.,.72,.45),step(.84,h(id+11.)));vec2 wall=smoothstep(.5,.22,abs(f));c+=t*fade*wall.x*wall.y*(.00035*r/(d*d+.00012))*(.75+.25*sin(time*(2.+r*5.)+r*60.));}}return c;}
vec3 rock(vec2 u,float seed,inout vec3 c){float life=fract(time*.021+seed),k=pow(life,2.6);vec2 way=normalize(vec2(sin(seed*91.),cos(seed*57.)*.7));vec2 p=u-way*(.12+k*1.5);float r=.004+.10*k;vec2 q=rot(time*.23*(seed-.4)*3.)*p/r;float a=atan(q.y,q.x),edge=.74+.26*n(vec2(a*1.6+seed*9.,seed*30.))+.08*n(q*3.+seed);float d=length(q)-edge;if(d<0.){float z=sqrt(max(0.,edge*edge-dot(q,q)));vec3 N=normalize(vec3(q,z)+(vec3(n(q*3.4+seed*5.),n(q*3.4+20.),0.)-.5)*1.1);N.xy=rot(-time*.23*(seed-.4)*3.)*N.xy;float l=max(0.,dot(N,normalize(vec3(-.7,.55,.3))));float rim=pow(1.-max(N.z,0.),3.);c=mix(c,vec3(.20,.17,.15)*(l*1.5+.03)*(.55+.7*n(q*7.))+vec3(.05,.10,.13)*rim*.22,smoothstep(0.,-.05,d)*smoothstep(.0,.12,life)*smoothstep(1.,.9,life));}return c;}
void main(){float ratio=size.x/size.y;vec2 u=(v-.5)*vec2(ratio,1.);u=rot(sin(time*.05)*.03-look.x*.05)*u;u+=look*.05+vec2(sin(time*.07),cos(time*.09))*.008;
vec2 q=u*1.25+vec2(time*.006,-time*.003);float a=fbm(q*1.5+2.*vec2(fbm(q+time*.012),fbm(q+9.))),b=fbm(q*2.3-a*1.6+4.);
vec3 c=vec3(.003,.006,.014)+vec3(.004,.105,.17)*pow(a,3.2)*3.2+vec3(.55,.055,.030)*pow(b*a,2.6)*9.+vec3(.010,.028,.10)*b*b*.4;c=pick>2.5?c.rbg*vec3(1.3,.6,.8):pick>1.5?c.brg*vec3(.7,1.5,1.):pick>.5?c.brg*vec3(1.1,.6,1.5):c;c*=.35+1.1*smoothstep(-.6,.7,-u.x+u.y);
c+=stars(u-vec2(.05,.06));
vec2 sun=vec2(-.5*ratio-.03,.44)+look*.02;vec2 s=u-sun;float ds=length(s);c+=vec3(1.,.66,.34)*(.010/(ds*ds+.010)+.012/(ds+.16))*.7+vec3(.35,.6,1.)*exp(-abs(s.y)*90.)*exp(-abs(s.x)*1.3)*.22;
vec3 lit=normalize(vec3(-.86,.46,.24));float tall=step(ratio,.9);vec2 mid=mix(vec2(.40*ratio,-.20),vec2(.15,-.03),tall)+look*.028;float R=mix(.47,.185,tall);vec2 p=(u-mid)/R;float rr=dot(p,p);vec2 tp=rot(.42)*p;
vec2 rq=vec2(tp.x,tp.y*3.7);float ring=length(rq),front=step(tp.y,0.),body=smoothstep(1.012,.994,sqrt(rr));
float ang=atan(rq.y,rq.x);float dens=smoothstep(1.28,1.34,ring)*smoothstep(2.35,2.2,ring)*(.35+.65*n(vec2(ring*34.,2.)))*(1.-.85*smoothstep(.03,.0,abs(ring-1.83)-.02));float grit=.62+.38*n(vec2(ang*46.+time*(1.9-ring*.5),ring*44.));
vec3 ringc=mix(vec3(.62,.42,.26),vec3(.30,.40,.46),smoothstep(1.4,2.2,ring))*grit;vec2 sh=rq*vec2(1.,1.)-vec2(0.);float shade=1.-.93*smoothstep(1.02,.9,length(vec2(dot(sh,normalize(vec2(.42,.9))),max(0.,-dot(sh,normalize(vec2(-.9,.42)))+0.)*0.+min(1.,step(0.,-dot(sh,normalize(vec2(-.9,.42)))+0.)*0.+step(dot(sh,normalize(vec2(-.9,.42))),0.)*0.+step(0.,dot(sh,normalize(vec2(.9,-.42))))*0.+(1.-step(0.,dot(sh,normalize(vec2(.9,-.42)))))*9.))));
vec3 back=c;c=mix(c,ringc*.85*shade,dens*.92*(1.-front));
float air=exp(-max(sqrt(rr)-1.,0.)*15.);c+=vec3(.20,.62,.80)*air*(1.-body)*max(0.,dot(normalize(p),lit.xy)*.8+.35)*.75;
if(rr<1.02){float z=sqrt(max(0.,1.-rr));vec3 N=vec3(p,z);vec3 M=vec3(tp,z);float lat=M.y,lon=atan(M.x,M.z)+time*.022;vec2 w=vec2(lon*2.2,lat*6.);float curl=fbm(w*vec2(1.2,1.)+vec2(time*.03,0.));float band=lat*8.+(curl-.5)*2.3+fbm(w*2.4+curl*3.-vec2(time*.05*sin(lat*9.),0.))*1.1;
float k=.5+.5*sin(band*2.1);vec3 land=mix(vec3(.50,.17,.055),vec3(.93,.66,.38),k);land=mix(land,vec3(.16,.27,.28),smoothstep(.55,.95,abs(lat))*.8);land=mix(land,vec3(1.,.90,.72),smoothstep(.62,.8,fbm(w*3.3+curl*2.))*.55);
vec2 eye=(vec2(mod(lon+3.14,6.283)-3.4,lat+.32))*vec2(1.,2.2);float e=length(eye);land=mix(land,vec3(.70,.12,.05)*(.7+.6*sin(e*34.-time*.9+atan(eye.y,eye.x)*2.)),smoothstep(.36,.22,e));
if(pick>2.5)land=vec3(land.r*1.05,land.g*.42,land.b*.55);else if(pick>1.5)land=vec3(land.b*.55+land.g*.12,land.r*.80,land.g*.72);else if(pick>.5)land=vec3(land.g*.72,land.b*.62,land.r*.98);float l=max(0.,dot(N,lit));l=pow(l,.85);float rs=smoothstep(.02,.0,abs(tp.y+.10+tp.x*.10)-.05)*.45;vec3 pc=land*(l*1.45)*(1.-rs)+vec3(.012,.03,.05);float rim=pow(1.-z,3.);pc+=vec3(.18,.62,.85)*rim*(l*1.3+.05);float bolt=step(.985,n(vec2(floor(time*5.),floor(lon*6.))))*smoothstep(.55,.8,fbm(w*4.))*(1.-smoothstep(0.,.25,l));pc+=vec3(.5,.7,1.)*bolt*.5;c=mix(c,pc,body);}
c=mix(c,ringc*.95*shade,dens*front*.95);
vec2 mp=(u-mid-vec2(cos(time*.045+2.3)*1.02,sin(time*.045+2.3)*.30+.12))/.045;float mr=dot(mp,mp);if(mr<1.){vec3 N=vec3(mp,sqrt(1.-mr));c=vec3(.42,.45,.48)*(max(0.,dot(N,lit))*1.2+.02)*(.6+.6*n(mp*3.2+4.));}
for(int i=0;i<7;i++){float f=float(i),r=h(vec2(f,2.)),k=fract(time*(.012+.02*r)+h(vec2(f,5.)));vec2 A=vec2(-1.1,-.42+r*.55),B=vec2(1.2,-.10+h(vec2(f,9.))*.5);if(mod(f,2.)>.5){vec2 t=A;A=B;B=t;}vec2 o=mix(A,B,k)-vec2(0.,sin(k*3.14)*.1),d=normalize(B-A),w=u-o;float x=dot(w,d),y=dot(w,vec2(-d.y,d.x)),big=.5+r;vec3 t=r>.5?vec3(.35,.8,1.):vec3(1.,.55,.2);c+=t*exp(-abs(y)*620./big)*smoothstep(-.16*big,0.,x)*step(x,0.)*.85;c+=vec3(1.)*(.0000105*big/(dot(w,w)+.0000045));c+=vec3(1.,.1,.08)*step(.7,fract(time*1.1+r*5.))*(.0000035/(dot(w-d*.007,w-d*.007)+.000003));}
{float k=fract(time*.0105+.25);float e=k*k*k;vec2 o=mix(vec2(-.02,.06),vec2(1.75,.36),e),w=rot(-.10)*(u-o)/mix(.012,.42,e);vec2 b=abs(w-vec2(0.,0.))-vec2(1.05,.055);float d=max(b.x,b.y);b=abs(w-vec2(-.72,.02))-vec2(.24,.15);d=min(d,max(b.x,b.y));b=abs(w-vec2(.55,.09))-vec2(.17,.06);d=min(d,max(b.x,b.y));for(int i=0;i<4;i++){b=abs(w-vec2(-.30+float(i)*.23,-.07))-vec2(.095,.075);d=min(d,max(b.x,b.y));}
if(d<0.){vec2 g=floor(w*vec2(46.,38.));float wn=step(.80,h(g))*step(.3,fract(w.x*46.))*step(.35,fract(w.y*38.));float top=smoothstep(-.05,0.,d)*step(0.,w.y);c=vec3(.028,.036,.046)*(.6+.8*h(floor(w*vec2(9.,14.))))+vec3(.7,.45,.25)*top*.5+wn*mix(vec3(1.,.72,.35),vec3(.4,.85,1.),h(g+4.))*.75;}
vec2 en=w-vec2(-1.02,.02);c+=vec3(.25,.65,1.)*exp(-abs(en.y)*22.)*smoothstep(-1.5,0.,en.x)*step(en.x,0.)*(.7+.3*sin(time*31.))*.9+vec3(.5,.8,1.)*.004/(dot(en,en)+.004);}
rock(u-vec2(.05,.06),.13,c);rock(u-vec2(.05,.06),.47,c);rock(u-vec2(.05,.06),.81,c);
c*=1.-.45*smoothstep(.5,1.15,length((v-.5)*vec2(1.2,1.05)));c=film(max(c*1.35-.012,0.));c=mix(c,vec3(0.),dim);gl_FragColor=vec4(c+(h(v*size+time)-.5)*.016,1.);}`;

  // 왼쪽 절반은 네온 간판 글자(빨강 = 유리관, 초록 = 하얗게 탄 가운데, 파랑 = 번진 빛), 오른쪽 절반은 건물 벽(빨강 = 밝기, 초록 = 창, 파랑 = 빗물 고인 턱)
  async function signs() {
    const wall = new Image();
    wall.src = "./assets/scene/cyber-wall.webp?v=1";
    await wall.decode();
    const board = document.createElement("canvas"), g = board.getContext("2d");
    board.width = 2048; board.height = 1024; g.fillStyle = "#000"; g.fillRect(0, 0, 2048, 1024); g.drawImage(wall, 1024, 0, 1024, 1024); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.globalCompositeOperation = "lighter";
    const FACE = '"RaguDoHyeon", "RaguSans", "Malgun Gothic", sans-serif';
    const tube = (paint, width) => {
      g.shadowBlur = 26; g.shadowColor = "#00f"; g.strokeStyle = g.fillStyle = "#00a"; g.lineWidth = width * 1.6; paint();
      g.shadowBlur = 0; g.strokeStyle = g.fillStyle = "#e00"; g.lineWidth = width; paint();
      g.strokeStyle = g.fillStyle = "#0b0"; g.lineWidth = Math.max(1, width * 0.3); paint();
    };
    [["꿈", "팝", "니", "다"], ["야", "식"], ["修", "理", "店"], ["우", "산", "대", "여"], ["라", "ー", "メ", "ン"], ["중", "고", "기", "억"], ["D", "A", "T", "A"], ["24", "시"]].forEach((letters, k) => {
      const x = k * 128 + 64, step = Math.min(118, 440 / letters.length), high = step * letters.length;
      if (letters[0] === "라" && letters[1] === "ー") letters[0] = "ラ";
      tube(() => g.strokeRect(x - 50, 14, 100, 484), k % 3 ? 5 : 9);
      letters.forEach((letter, i) => { g.font = `${Math.min(88, step * 0.86)}px ${FACE}`; tube(() => { g.strokeText(letter === "ー" ? "ー" : letter, x, 256 - high / 2 + step * (i + 0.5)); }, 6); });
    });
    const boardAt = (k, big, small, more) => {
      const x = (k % 2) * 512, y = 512 + Math.floor(k / 2) * 256;
      g.save(); g.beginPath(); g.rect(x + 4, y + 4, 504, 248); g.clip();
      tube(() => g.strokeRect(x + 14, y + 14, 484, 228), 5);
      g.font = `92px ${FACE}`; tube(() => g.strokeText(big, x + 256, y + 104, 440), 7);
      g.font = `34px ${FACE}`; g.fillStyle = "#0c0"; g.fillText(small, x + 256, y + 194, 440); more?.(x, y); g.restore();
    };
    boardAt(0, "라꾸까라차", "TONIGHT 0:00"); boardAt(1, "NO SIGNAL", "CH-07"); boardAt(2, "비 100%", "오늘 밤 내내"); boardAt(3, "夜間市場", "NIGHT MARKET");
    return board;
  }
  return Object.freeze({ cyber: { code: CYBER, art: signs }, space: { code: SPACE } });
})();
