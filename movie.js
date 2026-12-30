"use strict";

// 스토리 무비: 배경은 그래픽카드로 그때그때 그리고(비·안개·바다·네온), 그 위에 인물을 같은 빛으로 물들여 세운다.
// 영상 파일이 없어 받을 것이 거의 없고, 고른 주인공이 그대로 출연한다. 장면의 순서와 대사는 movie-words.js 에 있다.
// 번쩍임은 넣지 않는다. 화면이 바뀔 때는 어두워졌다가 밝아지고, 흔들림은 짧고 작다.
(function attach(root) {
  /* ---------- 배경 ---------- */

  const COMMON = `precision highp float;
uniform vec2 res; uniform float time; uniform vec4 cam; uniform vec3 mood; uniform float go; uniform float fade;
#define LOVE mood.x
#define ACT mood.y
#define DIM mood.z
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
float fb3(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
vec3 hue(float h){return clamp(abs(fract(h+vec3(0,.667,.333))*6.-3.)-1.,0.,1.);}
float box(vec2 p,vec2 b,float e){vec2 d=abs(p)-b;return 1.-smoothstep(0.,e,max(d.x,d.y));}
`;
  const FINISH = `
void main(){vec2 uv=(gl_FragCoord.xy-.5*res)/res.y;float c=cos(cam.w),s=sin(cam.w);uv=mat2(c,-s,s,c)*uv/cam.z;
vec3 col=scene(uv);col*=1.-.55*DIM;col=col/(1.+.35*col);col=pow(max(col,0.),vec3(.82));
vec2 q=gl_FragCoord.xy/res;col*=.45+.55*pow(16.*q.x*q.y*(1.-q.x)*(1.-q.y),.28);
col+=(h2(gl_FragCoord.xy+fract(time)*91.)-.5)*.035;gl_FragColor=vec4(col*fade,1.);}`;

  // 양쪽에 건물이 늘어선 비 오는 거리. NEON 이면 간판이 많은 미래 도시가 된다.
  const STREET = (neon) => `
vec3 fogc(){return ${neon ? "mix(mix(vec3(.10,.05,.22),vec3(.30,.08,.26),LOVE),vec3(.26,.04,.10),ACT)" : "mix(mix(vec3(.09,.12,.19),vec3(.42,.24,.20),LOVE),vec3(.10,.10,.17),ACT)"};}
vec3 sky(vec3 rd){float y=max(rd.y,0.);vec3 c=mix(fogc()*1.5,fogc()*.28,smoothstep(0.,.55,y));return c+fogc()*.7*fbm(rd.xy/(y+.25)*1.3+time*.02)*(1.-y);}
vec3 side(vec3 p,float s,float w){float cell=floor(p.z/9.),id=h2(vec2(cell,s+w)),top=${neon ? "14.+id*34." : "7.+id*15."};if(p.y>top)return vec3(-1);
vec2 g=vec2(p.z*${neon ? "1.1" : ".8"},p.y*.75),i=floor(g),f=fract(g)-.5;float on=step(${neon ? ".62" : ".56"},h2(i+id*31.)),r=h2(i*1.7+id);
vec3 wall=${neon ? "vec3(.025,.03,.06)" : "mix(vec3(.05,.055,.075),vec3(.085,.07,.065),id)"}*(.7+.5*ns(p.zy*3.));
vec3 lamp=mix(${neon ? "hue(.5+.45*r)*.8+.15" : "mix(vec3(1.,.72,.38),vec3(.75,.88,1.),step(.72,r))"},vec3(1.,.66,.42),LOVE*.6);
vec3 c=wall+lamp*on*box(f,vec2(.3,.34),.06)*(.35+.8*r)*step(3.4,p.y);
float si=floor(p.z/4.5),su=fract(p.z/4.5)-.5,sh=h2(vec2(si,s+w*3.));vec3 sl=${neon ? "mix(hue(sh*3.7)*.75+.12,vec3(.75,.85,1.),step(.55,sh))" : "mix(vec3(1.,.80,.52),vec3(.74,.90,1.),step(.62,sh))"};
float glass=box(vec2(su,p.y-1.42),vec2(.42,1.05),.02),bar=smoothstep(.012,.03,abs(fract(su*4.)-.5)*.25)*smoothstep(.02,.05,abs(p.y-1.95));float item=step(.5,ns(vec2(p.z*5.,floor(p.y*3.)*7.)))*step(fract(p.y*3.),.62)*step(p.y,1.8);
c+=glass*bar*sl*(.16+.62*smoothstep(.2,2.4,p.y))*(1.-.62*item)*(.75+.35*ns(p.zy*vec2(1.5,.8)));
float band=box(vec2(su,p.y-2.95),vec2(.45,.27),.02);vec3 bc=mix(hue(sh*9.)*.62+.10,vec3(.9,.86,.8),step(.7,fract(sh*13.)));c=mix(c,bc*(.30+.35*step(.45,ns(vec2(su*34.,p.y*6.+sh*30.)))*box(vec2(su,p.y-2.95),vec2(.3,.14),.02)),band);
float sc=floor(p.z/3.),sr=h2(vec2(sc,s*7.+w));if(sr>${neon ? ".35" : ".58"}){vec2 q=vec2(fract(p.z/3.)-.5,p.y-4.6-sr*5.);float hh=1.2+sr*1.8,b=box(q,vec2(.17,hh),.03);
vec3 nc=mix(hue(sr*7.+.1)*.9+.1,vec3(1.,.42,.45),LOVE*.35);float glyph=step(.46,ns(vec2(q.x*26.,q.y*7.+sr*40.)))*box(q,vec2(.12,hh-.15),.02);
c=mix(c,nc*(.42+1.5*glyph),b);c+=nc*exp(-6.*max(length(max(abs(q)-vec2(.17,hh),0.)),0.))*${neon ? ".5" : ".28"};}
return c;}
vec3 town(vec3 ro,vec3 rd,out float t){vec3 c=sky(rd);t=90.;float s=rd.x>0.?1.:-1.;
for(int i=0;i<2;i++){float w=i==0?5.2:10.5,k=(s*w-ro.x)/(abs(rd.x)<1e-4?1e-4*s:rd.x);vec3 p=ro+rd*k;if(k>0.&&k<90.&&p.y>0.){vec3 a=side(p,s,w);if(a.x>=0.){t=k;c=mix(a,fogc()*1.25,1.-exp(-k*.026));break;}}}return c;}
vec3 scene(vec2 uv){vec3 ro=vec3(cam.x*1.6,1.55+cam.y*2.,go),rd=normalize(vec3(uv.x+cam.x*.12,uv.y+.07+cam.y*.2,1.05));float t;vec3 c;
if(rd.y<0.&&ro.y/-rd.y<200.){float k=ro.y/-rd.y;vec3 p=ro+rd*k;if(abs(p.x)<5.2){float wet=smoothstep(.32,.62,fb3(p.xz*.45));vec2 r=vec2(ns(p.xz*vec2(7.,2.)+time*1.3),ns(p.xz*vec2(6.,2.5)-time))-.5;
vec3 rr=normalize(vec3(rd.x+r.x*.10*(1.2-wet),-rd.y+r.y*.13*(1.2-wet)+.01,rd.z));float tt;vec3 m=town(vec3(p.x,.02,p.z),rr,tt);
c=vec3(.028,.03,.04)*(.7+.6*ns(p.xz*9.));float mark=box(vec2(p.x,fract(p.z/4.)-.5),vec2(.07,.25),.02);c+=mark*.16;
float fr=.22+.62*pow(1.-max(-rd.y,0.),4.);c=mix(c,c+m*fr*1.5,.4+.6*wet);c+=step(4.3,abs(p.x))*.012;c=mix(c,fogc()*1.2,1.-exp(-k*.024));}
else c=town(ro,rd,t);}else c=town(ro,rd,t);
for(int i=0;i<5;i++){float fi=float(i),dir=mod(fi,2.)*2.-1.,z=mod(fi*13.7+time*dir*(5.+ACT*16.)*1.-go*0.,64.)+2.;vec3 q=vec3(dir*2.1-ro.x,.72-ro.y,z);
for(int j=0;j<2;j++){vec2 a=vec2(q.x+(float(j)-.5)*1.25,q.y)/z*1.05-vec2(cam.x*.12,.07+cam.y*.2),d=uv-a;float g=.0009/(dot(d,d)+.00012)*(1.6/(1.+z*.05));
float streak=.0016/(abs(d.x)+.004)*smoothstep(.34,0.,-d.y)*step(d.y,0.)*.5;c+=(dir>0.?vec3(1.,.13,.08):vec3(1.,.93,.75))*(g*.12+streak*.09)*exp(-z*.02);}}
return c*${neon ? "1.35" : "1.45"};}`;

  // 네모난 복도. ROOM 이 1이면 서버실, 0이면 돌로 쌓은 지하 통로.
  const HALL = (room) => `
vec3 lampc(){return ${room ? "mix(mix(vec3(.35,1.,.62),vec3(1.,.74,.42),LOVE),vec3(1.,.16,.12),ACT*.85)" : "mix(mix(vec3(1.,.52,.18),vec3(1.,.66,.36),LOVE),vec3(1.,.30,.10),ACT*.6)"};}
float brick(vec2 p,out vec2 id){p*=vec2(.95,2.);float row=floor(p.y);p.x+=mod(row,2.)*.5;id=vec2(floor(p.x),row);vec2 f=fract(p)-.5;return box(f,vec2(.455,.42),.05);}
vec3 surf(vec3 p,vec3 n,vec2 q){
${room ? `if(abs(n.x)>.5){vec2 g=vec2(q.x/1.25,q.y*6.5);vec2 i=floor(g),f=fract(g)-.5;float rack=box(vec2(f.x,0.),vec2(.44,1.),.02),unit=box(f,vec2(.42,.40),.05);vec3 c=vec3(.035,.045,.05)*(rack*.7+.3)*(.6+.5*unit);
vec2 l=vec2(fract(g.x*9.)-.5,f.y);float li=floor(g.x*9.),r=h2(vec2(li,i.y+i.x*3.)),on=step(.55,r)*step(.35,fract(r*17.+time*(.15+r*.55)));float dot1=smoothstep(.2,.06,length(l*vec2(.7,1.4)))*step(abs(f.x),.40);
vec3 led=mix(lampc(),r>.93?vec3(1.,.55,.1):r>.86?vec3(.3,.7,1.):lampc(),1.);c+=led*dot1*on*1.6;c+=lampc()*.02;return c;}
if(n.y>0.){vec2 f=fract(q*1.1)-.5;return vec3(.05,.06,.065)*(.55+.45*box(f,vec2(.475),.02));}
vec2 f=fract(vec2(q.x*.36,q.y)-.0)-.5;return vec3(.03,.036,.04)*(.7+.5*ns(q*4.));`
    : `vec2 id;if(abs(n.y)>.5){vec2 f=fract(q*.8+vec2(floor(q.y*.8)*.5,0.))-.5;float e=box(f,vec2(.46),.05);return vec3(.20,.165,.13)*(.25+.75*e)*(.55+.7*fbm(q*3.));}
float b=brick(q,id);float r=h2(id);return mix(vec3(.05,.04,.035),mix(vec3(.30,.245,.19),vec3(.21,.20,.19),r)*(.55+.85*fbm(q*4.+r*9.)),b);`}}
vec4 hit(vec3 ro,vec3 rd){float sx=rd.x>0.?1.:-1.,up=step(0.,rd.y),ax=max(abs(rd.x),.0001)*sx,ay=max(abs(rd.y),.0001)*(up*2.-1.),tx=(sx*2.1-ro.x)/ax,ty=(up*3.1-ro.y)/ay,k=step(tx,ty);return vec4(-sx*k,(1.-2.*up)*(1.-k),0.,min(tx,ty));}
vec3 hall(vec3 ro,vec3 rd,vec4 at){float t=at.w;vec3 p=ro+rd*t,n=at.xyz;vec2 q=abs(n.x)>.5?p.zy:p.zx;
vec3 base=surf(p,n,q);${room ? "" : "float e=.02;float hh=dot(surf(p,n,q+vec2(e,0.))-base,vec3(1.)),hv=dot(surf(p,n,q+vec2(0.,e))-base,vec3(1.));vec3 bn=normalize(n+(abs(n.x)>.5?vec3(0.,-hv,-hh):vec3(-hv,0.,-hh))*2.2);"}
vec3 c=base*${room ? "vec3(.5)" : "mix(vec3(.10,.12,.17),vec3(.2,.13,.12),LOVE)"};
for(int i=-1;i<4;i++){float z=(floor(ro.z/5.)+float(i))*5.+3.;${room ? `vec3 l=vec3(0.,3.02,z);vec3 d=l-p;float k=dot(d,d);c+=base*lampc()*(.35+.65*max(dot(n,normalize(d)),0.))*5.5/(1.+k*.75);`
    : `float sd=mod(floor(ro.z/5.)+float(i),2.)*2.-1.;float fl=.82+.18*ns(vec2(time*5.+z*3.,z));vec3 l=vec3(sd*1.72,1.95,z);vec3 d=l-p;float k=dot(d,d);c+=base*lampc()*max(dot(bn,normalize(d)),0.)*fl*13./(1.+k*1.1);`}}
return c;}
vec3 scene(vec2 uv){vec3 ro=vec3(cam.x*.9,1.45+cam.y,go),rd=normalize(vec3(uv.x+cam.x*.1,uv.y+cam.y*.12,.92));vec4 at=hit(ro,rd);float t=at.w;vec3 p=ro+rd*t,n=at.xyz,c=hall(ro,rd,at);
if(n.y>.5){vec2 w=vec2(ns(p.xz*8.),ns(p.zx*9.))-.5;vec3 r=normalize(vec3(rd.x+w.x*${room ? ".02" : ".12"},-rd.y,rd.z+w.y*${room ? ".02" : ".12"}));vec3 from=p+vec3(0.,.01,0.),m=hall(from,r,hit(from,r));c+=m*${room ? ".42" : ".26*smoothstep(.35,.7,fb3(p.xz*.9))"};}
vec3 fg=lampc()*${room ? ".035" : ".045"};c=mix(c,fg*(1.+fbm(uv*3.+time*.06)),1.-exp(-t*${room ? ".05" : ".075"}));
for(int i=0;i<4;i++){float z=(floor(ro.z/5.)+float(i))*5.+3.-ro.z;if(z>.4){${room ? `vec2 a=vec2(-ro.x,3.05-ro.y)/z*.92-vec2(cam.x*.1,cam.y*.12);float w=1.3/z,g=box(uv-a,vec2(w*.6,.045/z*2.),.012);c+=lampc()*g*1.3+lampc()*.012/(length((uv-a)*vec2(.5,1.))+.05);`
    : `float sd=mod(floor(ro.z/5.)+float(i),2.)*2.-1.;vec2 a=vec2(sd*1.72-ro.x,1.95-ro.y)/z*.92-vec2(cam.x*.1,cam.y*.12),d=(uv-a)*z;float fl=ns(vec2(d.x*6.,d.y*5.-time*4.+z));float f=smoothstep(.24,0.,length(d*vec2(1.5,.62)-vec2((fl-.5)*.18*d.y*6.,.06))-.02);c+=(vec3(1.,.62,.18)*f*1.6+vec3(1.,.9,.6)*f*f*1.3)+lampc()*.05/(length(uv-a)*z*.8+.12)*.55;`}}}
return c*1.5;}`;

  // 안개 낀 숲. 앞뒤로 겹친 나무 사이로 빛이 스민다.
  const FOREST = `
vec3 scene(vec2 uv){vec3 glow=mix(mix(vec3(.36,.46,.50),vec3(.95,.50,.22),LOVE),vec3(.72,.13,.09),ACT);vec2 mp=vec2(.26-cam.x*.05,.21-cam.y*.05);if(LOVE>.5)mp=vec2(-.02-cam.x*.1,-.23);
float d=length(uv-mp);vec3 c=mix(vec3(.02,.03,.035),glow*.5,exp(-d*2.3));float disc=smoothstep(.112,.104,d)*(1.-step(.5,LOVE));c=mix(c,glow*1.5*(.75+.35*fbm(uv*14.)),disc);
float ang=atan(uv.y-mp.y,uv.x-mp.x);c+=glow*.16*pow(ns(vec2(ang*7.,time*.05)),2.)*exp(-d*1.5);
for(int i=0;i<9;i++){float k=float(i)/8.,z=mix(13.,1.5,pow(k,.75)),x=uv.x*z+cam.x*3.+go*.0+float(i)*17.3,s=mix(2.,1.35,k);float cell=floor(x/s);float near=z-1.;
vec3 tone=mix(glow*.24*exp(-abs(uv.x-mp.x)*1.2),vec3(.006,.009,.010),pow(k,.55));
for(int j=-1;j<2;j++){float id=cell+float(j),r=h2(vec2(id,float(i)));if(r>.24){float cx=(id+.5+(r-.5)*.6)*s,y=uv.y*z;float w=(.07+.13*fract(r*7.))*(1.+.35*smoothstep(-.1*z,-.36*z,y))*(1.-.18*smoothstep(0.,.5*z,y));float bend=(ns(vec2(y*.7+r*20.,id))-.5)*.35;
float a=abs(x-cx-bend);float tr=smoothstep(w,w-.02*z*.12-.01,a);
float by=y-(.10+.30*fract(r*13.))*z,sl=(fract(r*5.)>.5?1.:-1.),bx=(x-cx-bend)*sl;float br=step(0.,bx)*smoothstep(.035*(1.-bx/1.3)+.008,.0,abs(by-bx*.62-(ns(vec2(bx*4.,id))-.5)*.28))*step(bx,1.2);
float br2=step(0.,-bx)*smoothstep(.028*(1.+bx/1.1)+.006,.0,abs(by-.35+bx*.8-(ns(vec2(bx*5.,id+4.))-.5)*.24))*step(-bx,1.);
float bark=.7+.6*ns(vec2(x*14.,y*2.5));c=mix(c,tone*bark,max(tr,max(br,br2)*.9));}}
float gy=uv.y+.30+.10*k*k+.035*ns(vec2(x*.8,float(i)));c=mix(c,tone*(.7+.6*ns(vec2(x*3.,gy*30.))),smoothstep(.0,-.02,gy)*step(.3,k));
float fogy=fbm(vec2(uv.x*2.*(1.-k*.4)+time*(.03+.03*k)+cam.x*(.4+k),uv.y*4.+float(i)*3.));c=mix(c,glow*mix(.30,.11,k),fogy*smoothstep(.30,-.42,uv.y)*mix(.55,.38,k));}
return c*1.75;}`;

  // 솜사탕 구름과 과자 언덕.
  const CANDY = `
vec4 puffs(vec2 p,float seed,float base){float best=-1.;vec3 n=vec3(0.,0.,1.);float c0=floor(p.x/.30);p+=(fb3(p*9.+seed)-.45)*.035;
for(int row=0;row<3;row++)for(int j=-2;j<3;j++){float id=c0+float(j),a=h2(vec2(id,seed+float(row)*7.)),b=fract(a*37.),r=mix(.15,.30,b)*(1.-float(row)*.16);vec2 q=p-vec2((id+.5+(a-.5)*.8)*.30,base+(ns(vec2(id*.37,seed))-.5)*.46+float(row)*-.20+a*.05);float d=r*r-dot(q,q);if(d>0.){float z=sqrt(d)-float(2-row)*.05;if(z>best){best=z;n=vec3(q,sqrt(d))/r;}}}
return vec4(n,best);}
vec3 scene(vec2 uv){vec3 hi=mix(mix(vec3(.50,.76,1.),vec3(.55,.48,.92),LOVE),vec3(.48,.36,.86),ACT),lo=mix(mix(vec3(1.,.86,.94),vec3(1.,.72,.66),LOVE),vec3(1.,.60,.78),ACT);
vec3 c=mix(lo,hi,smoothstep(-.28,.5,uv.y));vec2 sun=vec2(-.42-cam.x*.03,.12+.0*LOVE);if(LOVE>.5)sun=vec2(.0-cam.x*.04,-.02);float sd=length(uv-sun);c+=vec3(1.,.88,.66)*(.10/(sd+.12))*.42;c=mix(c,vec3(1.,.97,.86),smoothstep(.075,.06,sd)*.9);
float ra=length(uv-vec2(.35-cam.x*.05,-.52))-.72;c=mix(c,hue(.02-ra*5.6)*.45+.6,box(vec2(ra+.06,0.),vec2(.06,1.),.02)*.42*smoothstep(-.3,.25,uv.y)*(1.-ACT));
vec2 sg=uv*13.+vec2(cam.x*.6,0.);vec2 si=floor(sg);float sr=h2(si);vec2 sf=fract(sg)-.5-(vec2(sr,fract(sr*9.))-.5)*.6;float tw=.5+.5*sin(time*1.4+sr*40.);c+=step(.82,sr)*tw*smoothstep(.22,.0,abs(sf.x)+abs(sf.y)+3.*abs(sf.x*sf.y)*9.)*smoothstep(.0,.35,uv.y)*.65;
vec3 L=LOVE>.5?normalize(vec3(0.,.75,.55)):normalize(vec3(-.62,.66,.42));vec3 shade=mix(mix(vec3(.88,.62,.88),vec3(.80,.40,.60),LOVE),vec3(.56,.36,.78),ACT),white=mix(mix(vec3(1.,.97,.99),vec3(1.,.86,.74),LOVE),vec3(1.,.86,.97),ACT);
for(int i=0;i<4;i++){float k=float(i)/3.,z=mix(2.0,.92,k);vec2 p=vec2(uv.x*z+cam.x*(.35+k)+time*(.010+.016*k)+float(i)*5.3,uv.y*z);float base=mix(.05,-.30,k)*z;vec4 f=puffs(p,float(i)*3.7+1.,base);
if(f.w>-1.&&(f.w>-.09)){float li=clamp(dot(f.xyz,L)*.5+.5,0.,1.);float soft=fb3(p*5.+float(i))*.22;vec3 cc=mix(shade,white,smoothstep(.22,.86,li+soft-.10));cc+=vec3(1.,.75,.85)*pow(1.-f.z,3.)*.22;cc=mix(cc,mix(shade,lo,.5),smoothstep(base-.02,base-.46,p.y)*.75);c=mix(c,mix(cc,lo,.42*(1.-k)),smoothstep(0.,.10,f.z));}}
float hx=uv.x+cam.x*1.1;float hy=-.36+.055*sin(hx*3.+1.)+.03*sin(hx*7.);float hill=smoothstep(.008,-.008,uv.y-hy);vec3 hc=mix(vec3(1.,.70,.80),vec3(.98,.58,.74),smoothstep(-.3,-.5,uv.y));float drip=hy-.035-.022*sin(hx*24.)*sin(hx*9.);hc=mix(hc,vec3(1.,.96,.97),smoothstep(-.006,.006,uv.y-drip));
vec2 sp=vec2(hx,uv.y)*34.,spi=floor(sp);float spr=h2(spi);vec2 spf=fract(sp)-.5;float an=spr*6.28;spf=mat2(cos(an),-sin(an),sin(an),cos(an))*spf;hc=mix(hc,hue(spr*5.)*.45+.5,step(.62,spr)*box(spf,vec2(.26,.07),.05)*step(uv.y,drip));c=mix(c,hc,hill);
return c*c*1.18;}`;

  // 파도치는 바다와 멀리 보이는 돛배.
  const OCEAN = `
float wv(vec2 p,int n){float s=0.,a=1.,w=0.,f=.9,sp=1.4,an=0.;for(int i=0;i<16;i++){if(i>=n)break;vec2 d=vec2(sin(an),cos(an));float x=dot(d,p)*f+time*sp;float v=exp(sin(x)-1.);p-=d*v*cos(x)*a*.34;s+=v*a;w+=a;a*=.80;f*=1.19;sp*=1.075;an+=2.399;}return s/w;}
vec3 sunp(){return normalize(mix(mix(vec3(-.35,.14,1.),vec3(.0,.065,1.),LOVE),vec3(.35,.10,1.),ACT));}
vec3 sky(vec3 rd){float y=max(rd.y,0.);vec3 hi=mix(mix(vec3(.10,.22,.42),vec3(.24,.17,.40),LOVE),vec3(.045,.065,.085),ACT),lo=mix(mix(vec3(.82,.66,.52),vec3(1.05,.50,.30),LOVE),vec3(.22,.24,.24),ACT);
vec3 c=mix(lo,hi,pow(smoothstep(0.,.62,y),.6));float m=max(dot(rd,sunp()),0.);c+=vec3(1.,.62,.30)*(pow(m,10.)*.30+pow(m,90.)*.55+smoothstep(.9992,.9996,m)*3.)*(1.-ACT*.86);
vec2 p=rd.xz/(y+.12);float f=fbm(p*.55+time*.012),g=fbm(p*.55+.12+time*.012);float cl=smoothstep(.44,.74,f+ACT*.17);vec3 cc=mix(lo*.75+vec3(.10),hi*.9,clamp((g-f)*4.+.55,0.,1.));return mix(c,cc,cl*smoothstep(.0,.12,y)*.82);}
float ship(vec2 q,out float sail){float hull=box(q-vec2(0.,.0),vec2(.5-.35*smoothstep(.07,-.09,q.y),.075),.01);hull=max(hull,box(q-vec2(-.42,.11),vec2(.11,.07),.01));sail=0.;for(int i=0;i<3;i++){float fi=float(i)-1.,x=fi*.29,hh=.58-abs(fi)*.13;hull=max(hull,box(q-vec2(x,.07+hh*.5),vec2(.009,hh*.55),.006));
for(int j=0;j<3;j++){float y=.2+float(j)*hh*.27;float w=(.145-float(j)*.030);vec2 r=q-vec2(x+.012*cos((q.y-y)*18.),y);sail=max(sail,box(r,vec2(w*(1.-(r.y)*.9),hh*.115),.012));}}hull=max(hull,smoothstep(.014,.004,abs(q.y-.10-(q.x-.44)*.42))*step(.44,q.x)*step(q.x,.78));return hull;}
vec3 scene(vec2 uv){vec3 ro=vec3(cam.x*2.,1.75+cam.y+.12*sin(time*.6),go),rd=normalize(vec3(uv.x+cam.x*.15,uv.y+.045+cam.y*.15+.012*sin(time*.5),1.05));vec3 c;float amp=.62+ACT*.55;
c=sky(rd);float hz=rd.y/rd.z;vec2 sq=vec2(rd.x/rd.z-.30+.0*LOVE,hz-.006-.004*sin(time*.7))/(.34-.12*LOVE);float sa=sin(time*.55)*.03;sq=mat2(cos(sa),-sin(sa),sin(sa),cos(sa))*sq;float sl;float sh=ship(sq,sl);
vec3 st=mix(mix(vec3(.62,.50,.42),vec3(.50,.24,.22),LOVE),vec3(.055,.06,.065),ACT)*(.65+.5*ns(sq*vec2(7.,24.)));c=mix(c,st,sl);c=mix(c,vec3(.09,.06,.05)*(1.-ACT*.5),sh);
if(rd.y<-.001){float t0=(amp-ro.y)/rd.y,t1=-ro.y/rd.y;t0=max(t0,0.);float t=t0;vec3 p=ro+rd*t;for(int i=0;i<18;i++){p=ro+rd*t;float h=wv(p.xz,6)*amp;if(p.y<h+.004*t)break;t+=max((p.y-h)*.85,.004*t);if(t>t1){t=t1;break;}}p=ro+rd*t;
float e=.012+.004*t;float h=wv(p.xz,12),hx=wv(p.xz+vec2(e,0.),12),hz2=wv(p.xz+vec2(0.,e),12);vec3 n=normalize(vec3((h-hx)*amp,e,(h-hz2)*amp));n=normalize(mix(n,vec3(0,1,0),.82*min(1.,sqrt(t*.012))));
float fr=.03+.97*pow(1.-max(dot(n,-rd),0.),5.);vec3 r=reflect(rd,n);r.y=abs(r.y);vec3 deep=mix(mix(vec3(.012,.085,.115),vec3(.07,.05,.10),LOVE),vec3(.012,.035,.042),ACT);vec3 w=deep+mix(vec3(.05,.24,.24),vec3(.16,.16,.16),ACT)*pow(h,2.)*.5;
vec3 sc=mix(w,sky(r),fr);float gl=pow(max(dot(r,sunp()),0.),160.);sc+=vec3(1.,.70,.40)*gl*1.6*(1.-ACT*.8);sc+=smoothstep(.70,.95,h+fbm(p.xz*2.6)*.25*ACT-.04)*vec3(.55,.62,.62)*(.25+.55*ACT)*fbm(p.xz*7.);c=mix(sc,sky(vec3(rd.x,.004,rd.z)),1.-exp(-t*.010));}
return c*1.12;}`;

  // 성운과 행성.
  const SPACE = `
float stars(vec2 p,float s){p*=s;vec2 i=floor(p),f=fract(p)-.5;float r=h2(i);vec2 o=(vec2(fract(r*17.),fract(r*71.))-.5)*.7;float d=length(f-o);return step(.72,r)*(.0022/(d*d+.0006))*smoothstep(.45,.1,d)*(.55+.45*sin(time*(1.+r*2.)+r*50.))*r;}
vec3 scene(vec2 uv){vec2 p=uv+cam.xy*.12+vec2(go*.004,0.);vec2 q=vec2(fbm(p*1.7+time*.006),fbm(p*1.7+4.3));float n=fbm(p*2.2+q*1.7),n2=fbm(p*3.6-q*1.2+9.);
vec3 a=mix(mix(vec3(.10,.24,.62),vec3(.55,.22,.62),LOVE),vec3(.72,.16,.08),ACT),b=mix(mix(vec3(.42,.16,.62),vec3(1.,.48,.52),LOVE),vec3(1.,.48,.12),ACT);vec3 c=vec3(.006,.010,.026);c+=a*pow(n,2.6)*2.1+b*pow(n2,4.)*2.2;c*=.55+.75*q.x;
c+=stars(uv+cam.xy*.05,18.)*.30+stars(uv+cam.xy*.10+3.,34.)*vec3(.7,.85,1.)*.22+stars(uv+cam.xy*.02+7.,58.)*.12;
vec2 pc=vec2(.40,-.10)-cam.xy*.35;float R=.34;if(LOVE>.5){pc=vec2(.0,-.86)-cam.xy*.2;R=.72;}vec2 d=uv-pc;float l=length(d);vec3 L=normalize(mix(vec3(-.75,.45,.38),vec3(.0,.93,.12),LOVE));
vec3 air=mix(mix(vec3(.32,.62,1.),vec3(.55,.75,1.),LOVE),vec3(1.,.42,.20),ACT);
float ring=0.;vec2 rq=mat2(.94,.34,-.34,.94)*d;float rr=length(rq*vec2(1.,4.6))/R;ring=smoothstep(1.28,1.34,rr)*smoothstep(2.12,2.05,rr)*(.35+.65*ns(vec2(rr*26.,1.)))*(1.-LOVE);
if(l<R){float z=sqrt(R*R-l*l);vec3 nn=vec3(d,z)/R;vec2 g=vec2(atan(nn.x,nn.z)+time*.012,asin(nn.y));float t=fbm(g*vec2(2.6,3.2)+2.);float band=fbm(vec2(g.x*1.4,g.y*8.));vec3 land=mix(mix(vec3(.05,.16,.34),vec3(.30,.36,.24),smoothstep(.50,.56,t)),vec3(.42,.17,.10)*(.6+band),ACT);land=mix(land,vec3(.95),smoothstep(.52,.78,fbm(g*vec2(3.,5.)+7.+time*.004))*.75*(1.-ACT));
float li=max(dot(nn,L),0.);vec3 s=land*(li*1.7+.012);s+=air*pow(1.-nn.z,3.)*(.15+li)*1.1;s+=vec3(1.)*pow(max(dot(reflect(-L,nn),vec3(0,0,1)),0.),30.)*.25*(1.-smoothstep(.50,.56,t))*(1.-ACT);
if(LOVE>.5)s+=vec3(1.,.75,.35)*step(.78,ns(g*46.))*smoothstep(.50,.56,t)*(1.-li)*.5;c=s;if(rq.y<0.)c=mix(c,vec3(.78,.70,.60)*(.12+.75*li+.2),ring*.85);}
else{float g=exp(-(l-R)*26.);c+=air*g*(.25+.75*max(dot(normalize(vec3(d,0.)),L),0.))*1.15;float shade=smoothstep(R*.98,R*1.02,length(d-L.xy*-.0));c=mix(c,vec3(.78,.70,.60)*(.65),ring*.78*shade);}
float sun=length(uv-vec2(-.62,.32)+cam.xy*.05);c+=vec3(1.,.86,.66)*.012/(sun*sun+.004)*(1.-LOVE)*.8;c+=vec3(.6,.75,1.)*.0025/(abs(uv.y-.32+cam.y*.05)+.012)*exp(-abs(uv.x+.62)*3.5)*(1.-LOVE);
return c*1.25;}`;

  const SCENES = { classic: STREET(false), cyber: STREET(true), dungeon: HALL(0), dev: HALL(1), horror: FOREST, pink: CANDY, pirate: OCEAN, space: SPACE };
  const LOOKS = {
    // rim: 인물 가장자리 빛, air: 인물 전체에 스미는 색, dust: 늘 떠다니는 것
    classic: { rim: ["#9fc4ff", "#ffc48a", "#ff8c7a"], air: ["#5c6f96", "#c98a78", "#5a5a86"], dust: ["rain", "petal", "rain"], hit: "slash" },
    horror: { rim: ["#bfe0e6", "#ffb066", "#ff5a3c"], air: ["#5d7478", "#b87a52", "#7c3a36"], dust: ["ash", "ember", "ash"], hit: "claw" },
    pink: { rim: ["#ffffff", "#ffe0a8", "#ffd0f4"], air: ["#ffdcec", "#ffc6b8", "#e6b8ec"], dust: ["heart", "heart", "star"], hit: "pop" },
    cyber: { rim: ["#58ecff", "#ff9ad8", "#ff3a7c"], air: ["#5560a8", "#a06aa0", "#8c3a64"], dust: ["rain", "bit", "bit"], hit: "slash" },
    dungeon: { rim: ["#ffb45c", "#ffd08a", "#ff7a3a"], air: ["#96765a", "#c0906a", "#94563c"], dust: ["ember", "firefly", "ember"], hit: "slash" },
    pirate: { rim: ["#ffdca0", "#ffb070", "#c4e4e8"], air: ["#a4a8a4", "#cc8a78", "#5e7476"], dust: ["spray", "spray", "rain"], hit: "slash" },
    space: { rim: ["#a8d4ff", "#ffc4ea", "#ff9a5a"], air: ["#6a7ab4", "#a884b8", "#9c5a4c"], dust: ["mote", "mote", "mote"], hit: "beam" },
    dev: { rim: ["#7dffb0", "#ffd48a", "#ff6a5a"], air: ["#5a8a70", "#b89468", "#94483e"], dust: ["bit", "firefly", "bit"], hit: "code" },
  };
  const MOODS = { calm: [0, 0, 0], love: [1, 0, 0], action: [0, 1, 0], dark: [0, 0, 1], doom: [0, 1, 0.75] };

  function backdrop(canvas) {
    let gl = null, program = null, world = "", spots = {}, scale = 0.7, slow = 0, last = 0, wide = 0, began = 0;
    try { gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance", preserveDrawingBuffer: false }); } catch { gl = null; }
    const made = new Map();
    function compile(name) {
      if (made.has(name)) return made.get(name);
      const part = (type, code) => { const shader = gl.createShader(type); gl.shaderSource(shader, code); gl.compileShader(shader); return shader; };
      const item = gl.createProgram(), back = part(gl.FRAGMENT_SHADER, COMMON + SCENES[name] + FINISH);
      gl.attachShader(item, part(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
      gl.attachShader(item, back);
      gl.bindAttribLocation(item, 0, "p");
      gl.linkProgram(item);
      const ok = gl.getProgramParameter(item, gl.LINK_STATUS);
      if (!ok && !gl.isContextLost()) console.warn("무비 배경을 만들지 못했습니다:", name, gl.getShaderInfoLog(back));
      made.set(name, ok ? item : null);
      return made.get(name);
    }
    if (gl) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
    return {
      ok: Boolean(gl),
      use(name) {
        if (!gl) return false;
        world = SCENES[name] ? name : "classic";
        program = compile(world);
        if (!program) return false;
        gl.useProgram(program);
        spots = Object.fromEntries(["res", "time", "cam", "mood", "go", "fade"].map((key) => [key, gl.getUniformLocation(program, key)]));
        return true;
      },
      // 그리는 데 오래 걸리는 기기에서는 해상도를 스스로 낮춘다.
      draw({ time, cam = [0, 0, 1, 0], mood = [0, 0, 0], go = 0, fade = 1, limit = 1_120 }) {
        if (!program || gl.isContextLost()) return;
        const now = performance.now(), took = now - last;
        began ||= now;
        last = now;
        if (took < 400) slow = slow * 0.9 + took * 0.1;
        if (slow > 30 && scale > 0.3) { scale *= 0.8; slow = 16; } else if (slow < 19 && scale < 1 && now - began > 700) { scale = Math.min(1, scale * 1.04); }
        const box = canvas.getBoundingClientRect(), fit = Math.min(1, limit / Math.max(box.width, box.height, 1)) * scale;
        const width = Math.max(160, Math.round(box.width * fit)), height = Math.max(120, Math.round(box.height * fit));
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; wide = width; }
        gl.viewport(0, 0, width, height);
        gl.uniform2f(spots.res, width, height);
        gl.uniform1f(spots.time, time);
        gl.uniform4f(spots.cam, cam[0], cam[1], cam[2], cam[3]);
        gl.uniform3f(spots.mood, mood[0], mood[1], mood[2]);
        gl.uniform1f(spots.go, go);
        gl.uniform1f(spots.fade, fade);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      // 그래픽카드가 바빠 배경을 놓쳤으면 false. 그때는 멈춘 그림을 대신 보여 준다.
      alive: () => Boolean(gl) && !gl.isContextLost(),
      size: () => wide,
      drop() { gl?.getExtension("WEBGL_lose_context")?.loseContext(); gl = program = null; },
    };
  }

  /* ---------- 연출 ---------- */
  // 자리: x·y 는 얼굴 가운데, size 는 얼굴의 크기(화면에 대한 %). by 는 장면이 끝날 때까지 움직이는 만큼이다.
  const put = (who, x, y, size, more) => ({ who, x, y, size, ...more });
  const face = (who, side, feel, mood, more) => ({ mood, feel, soft: true, cam: [[side * .10, 0, 1.22, 0], [side * .18, 0, 1.30, 0]], cast: [put(who, 50 + side * 13, 45, 46, { by: [-side * 3, 0, 3] })], ...more });
  const far = (mood, more) => ({ mood, cam: [[-.05, .05, 1, 0], [.05, 0, 1.16, 0]], go: 3, cast: [], ...more });
  const pair = (one, two, feel, mood, more) => ({ mood, feel, cam: [[0, 0, 1.08, 0], [0, .02, 1.16, 0]], cast: [put(one, 30, 47, 31, { by: [2, 0, 1] }), put(two, 70, 45, 31, { by: [-2, 0, 1], flip: true })], ...more });
  const loom = (mood, more) => ({ mood, cam: [[0, -.05, 1.1, -.02], [0, .04, 1.3, .015]], go: 1.5, cast: [put("b", 50, 44, 62, { by: [0, -2, 9], enter: "rise" })], glow: true, ...more });
  const dash = (who, side, more) => ({ mood: "action", feel: "firm", cut: true, rush: side, soft: true, cam: [[-side * .2, 0, 1.2, side * .05], [side * .2, 0, 1.34, side * .02]], go: 5, cast: [put(who, 50 - side * 9, 46, 48, { by: [side * 6, 0, 3], enter: side > 0 ? "left" : "right", tilt: side * 4 })], hit: .55, ...more });
  const trio = (feel, mood) => ({ mood, feel, cam: [[0, .05, 1, 0], [0, 0, 1.12, 0]], cast: [put("a", 20, 49, 24, { by: [1, 0, 1] }), put("f", 80, 49, 24, { by: [-1, 0, 1], flip: true }), put("h", 50, 44, 28, { by: [0, 0, 2] })] });
  // 한 줄마다 화면 하나. 같은 사람이 이어서 말해도 거리나 방향을 바꾼다.
  const side = (index) => index % 2 ? 1 : -1;
  const PLANS = {
    open: ([who], index) => who === "n" ? far(index ? "dark" : "calm", { go: 4 }) : who === "h" ? face("h", -1, "firm", "calm") : pair("h", who, "smile", "calm"),
    arrive: ([who], index) => who === "n" ? far("action", { go: 5 }) : who === "b" ? loom("doom", { plate: true, shake: 1 }) : who === "h" ? dash("h", 1, { hit: 0 }) : face(who, side(index), "worry", "dark"),
    love: ([who], index, all) => index === 0 || index === all - 1 ? pair("h", "f", "shy", "love", index ? { cast: [put("h", 37, 46, 36, { by: [2.5, 0, 1] }), put("f", 63, 44, 36, { by: [-2.5, 0, 1], flip: true })] } : null) : face(who, who === "h" ? -1 : 1, index > 2 ? "shy" : "smile", "love"),
    twist: ([who], index) => who === "b" ? loom("dark", index ? { shade: .7, cast: [put("b", 58, 45, 54, { by: [-3, 0, 4] })] } : null) : who === "n" ? far("dark", { cast: [put("b", 50, 50, 30, { by: [0, 0, 4] })], glow: true }) : who === "h" ? face("h", -1, index > 2 ? "surprise" : "think", "dark") : dash(who, -1, { hit: 0 }),
    doubt: ([who], index) => who === "b" ? loom("dark", { plate: true }) : who === "h" ? face("h", -1, "think", "calm", { cam: [[0, 0, 1.1, 0], [0, 0, 1.5, 0]] }) : face(who, 1, "worry", "dark"),
    battle: ([who], index, all) => dash(who, side(index), index === all - 1 ? { hit: .3, shake: 1, burst: true } : null),
    danger: ([who], index) => who === "b" ? loom("doom", { plate: true, shake: 1 }) : index === 1 ? dash(who, 1, { shake: 1, hit: .35 }) : index % 2 ? face(who, 1, "smile", "love") : pair("h", "f", "worry", "dark"),
    truth: ([who], index, all) => who === "b" ? loom("doom", index ? { cast: [put("b", 50, 46, 80, { by: [0, 0, 8] })] } : { plate: true, shake: 1 }) : who === "n" ? far("dark", { cast: [put("b", 50, 48, 40, { by: [0, 0, 6] })], glow: true }) : who === "g" ? { mood: "calm", soft: true, cam: [[0, 0, 1.2, 0], [0, 0, 1.24, 0]], cast: [put("g", 50, 46, 44, { by: [0, 0, 2] })] } : index === all - 1 ? dash(who, 1, { shake: 1 }) : face(who, side(index), "firm", "dark"),
    after: ([who], index) => index ? pair("h", "f", "happy", "love") : trio("happy", "love"),
  };
  const PLAN_OF = { 1: "open", 4: "arrive", 8: "arrive", 11: "love", 12: "twist", 14: "doubt", 16: "battle", 18: "danger", 20: "truth", 21: "after" };
  const planOf = (number, lines) => lines.map((line, index) => PLANS[PLAN_OF[number]](line, index, lines.length));

  /* ---------- 떠다니는 것과 부딪히는 것 ---------- */
  const DUST = { // 색, 떨어지는 빠르기, 옆으로 가는 빠르기, 크기, 흔들림
    rain: ["#cfe2f4", 1.5, -.16, 1, 0], petal: ["#ffd3cf", .10, .06, 1.6, 1], ash: ["#c9cfce", .05, .03, .7, 1], ember: ["#ff9a4a", -.10, .02, .7, 1], heart: ["#ff7fae", -.07, .01, 1.9, 1], star: ["#ffe27a", -.05, .02, 1.7, 1],
    bit: ["#7dffd0", -.12, 0, .8, 0], firefly: ["#ffe59a", -.02, .02, 1, 2], spray: ["#eef8f8", .08, .30, .8, 1], mote: ["#dbe8ff", .01, .03, .6, 1],
  };
  function drawDust(pen, w, h, kind, time, amount = 1) {
    const [color, fall, drift, size, sway] = DUST[kind], unit = Math.min(w, h) / 100;
    pen.fillStyle = pen.strokeStyle = color;
    for (let index = 0; index < 46 * amount; index += 1) {
      const a = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1, b = Math.abs(Math.sin(index * 78.233) * 24634.6345) % 1, near = .5 + b * 1.1;
      const x = (((a + time * drift * near + Math.sin(time * .8 + index) * .012 * sway) % 1.1) + 1.1) % 1.1 * w, y = (((b * 7.3 % 1 + time * fall * near) % 1.1) + 1.1) % 1.1 * h, r = size * near * unit;
      pen.globalAlpha = (kind === "rain" ? .34 : .28 + .5 * Math.abs(Math.sin(time * (kind === "firefly" ? 1.6 : .7) + index * 2.1))) * Math.min(1, near);
      pen.beginPath();
      if (kind === "rain") { pen.lineWidth = Math.max(1, near * unit * .22); pen.moveTo(x, y); pen.lineTo(x - unit * .7 * near, y + unit * 6 * near); pen.stroke(); continue; }
      if (kind === "bit") pen.rect(x, y, r * .8, r * .8);
      else if (kind === "petal") pen.ellipse(x, y, r, r * .55, time + index, 0, 7);
      else if (kind === "heart") { pen.moveTo(x, y + r); pen.bezierCurveTo(x - r * 1.7, y - r * .2, x - r * .8, y - r * 1.3, x, y - r * .4); pen.bezierCurveTo(x + r * .8, y - r * 1.3, x + r * 1.7, y - r * .2, x, y + r); }
      else if (kind === "star") for (let k = 0; k < 10; k += 1) { const out = k % 2 ? r * .45 : r, turn = k * Math.PI / 5 - Math.PI / 2 + Math.sin(time + index) * .3; pen.lineTo(x + Math.cos(turn) * out, y + Math.sin(turn) * out); }
      else pen.arc(x, y, r * .5, 0, 7);
      pen.fill();
    }
    pen.globalAlpha = 1;
  }
  // 옆으로 달리는 동안의 바람 줄기
  function drawRush(pen, w, h, way, time, color) {
    pen.fillStyle = color;
    for (let index = 0; index < 22; index += 1) {
      const a = Math.abs(Math.sin(index * 45.17) * 9631.7) % 1, long = w * (.12 + a * .3), y = (index + .5 + Math.sin(index * 9) * .4) / 22 * h, x = ((a * 7 % 1 + time * way * (1.6 + a)) % 1 + 1) % 1 * (w + long) - long;
      if (Math.abs(y / h - .5) < .2) continue;
      pen.globalAlpha = .10 + a * .16;
      pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + long, y - h * .0025); pen.lineTo(x + long, y + h * .0025); pen.fill();
    }
    pen.globalAlpha = 1;
  }
  // 부딪히는 순간. p 는 0에서 1까지. 화면 전체를 밝히지 않고 지나간 자리만 보여 준다.
  function drawHit(pen, w, h, kind, p, color, big) {
    const grow = 1 - (1 - Math.min(1, p * 2.6)) ** 3, gone = Math.max(0, 1 - Math.max(0, p - .35) / .65), unit = Math.min(w, h);
    pen.globalAlpha = gone;
    pen.fillStyle = color;
    const cut = (x0, y0, x1, y1, thick) => { const dx = x1 - x0, dy = y1 - y0, long = Math.hypot(dx, dy), nx = -dy / long * thick * gone, ny = dx / long * thick * gone, ex = x0 + dx * grow, ey = y0 + dy * grow, mx = (x0 + ex) / 2, my = (y0 + ey) / 2; pen.beginPath(); pen.moveTo(x0, y0); pen.quadraticCurveTo(mx + nx, my + ny, ex, ey); pen.quadraticCurveTo(mx - nx, my - ny, x0, y0); pen.fill(); };
    if (kind === "slash") { cut(w * .12, h * .92, w * .90, h * .10, unit * .035); if (big) cut(w * .10, h * .14, w * .92, h * .84, unit * .035); }
    else if (kind === "claw") for (let k = -1; k <= (big ? 2 : 1); k += 1) cut(w * (.66 + k * .10), h * .06, w * (.38 + k * .10), h * .94, unit * .022);
    else if (kind === "beam") { pen.globalAlpha = gone * .85; pen.fillRect(0, h * .5 - unit * .022 * gone, w * grow, unit * .044 * gone); pen.globalAlpha = gone; pen.fillStyle = "#fff"; pen.fillRect(0, h * .5 - unit * .008 * gone, w * grow, unit * .016 * gone); }
    else if (kind === "code") { pen.font = `700 ${Math.round(unit * .05)}px monospace`; pen.textAlign = "center"; for (let k = 0; k < (big ? 9 : 5); k += 1) pen.fillText(["kill -9", "exit 0", "SIGKILL", "rm lock", "reboot"][k % 5], w * (.5 + (k - (big ? 4 : 2)) * .1), h * (.5 + (k - (big ? 4 : 2)) * .09 * (grow * 1.2 - .2))); }
    else for (let k = 0; k < (big ? 26 : 16); k += 1) { const turn = k * 2.399, out = unit * (.08 + (k % 5) * .07) * grow * (big ? 1.5 : 1.1), r = unit * .02 * (1 + k % 3 * .5) * gone, x = w / 2 + Math.cos(turn) * out * 1.5, y = h / 2 + Math.sin(turn) * out; pen.fillStyle = ["#ff5fa2", "#ffd84a", "#ffffff"][k % 3]; pen.beginPath(); for (let n = 0; n < 10; n += 1) { const far2 = n % 2 ? r * .45 : r; pen.lineTo(x + Math.cos(n * Math.PI / 5 - 1.57) * far2, y + Math.sin(n * Math.PI / 5 - 1.57) * far2); } pen.fill(); }
    pen.globalAlpha = 1;
  }

  /* ---------- 재생 ---------- */
  const ease = (value) => value * value * (3 - 2 * value), out = (value) => 1 - (1 - value) ** 3, mix = (from, to, value) => from + (to - from) * value;
  const paint = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  let running = null;

  // spec: { world, number, words, people: { h, f, a }, pictures: { b, g }, names: { h, f, a, b, g }, text(줄) → html, long(줄) → 초, title, end, still, sound(이름) }
  // 끝까지 보거나 건너뛰면 true 를 돌려준다.
  function play(spec) {
    running?.stop();
    const look = LOOKS[spec.world], shots = planOf(spec.number, spec.lines), root = document.createElement("section");
    root.className = "movie";
    root.id = "movie";
    root.dataset.world = spec.world;
    root.tabIndex = -1;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", spec.label);
    root.innerHTML = `<div class="movie-stage"><canvas class="movie-back"></canvas><i class="movie-glow"></i><div class="movie-cast"></div><canvas class="movie-fore"></canvas><i class="movie-veil"></i><div class="movie-plate" data-raw><b></b></div></div><div class="movie-title" data-raw><b></b></div><p class="movie-line" data-raw aria-live="polite"><b></b><span></span></p><button type="button" class="movie-skip">${spec.skip}</button>`;
    document.body.append(root);
    const find = (name) => root.querySelector(`.movie-${name}`), stage = find("stage"), fore = find("fore"), pen = fore.getContext("2d"), veil = find("veil"), glow = find("glow"), line = find("line"), plate = find("plate"), title = find("title");
    const back = backdrop(find("back")), actors = new Map();
    let drawn = back.use(spec.world);
    root.classList.toggle("no-back", !drawn);
    // 인물은 처음 한 번만 만들고 장면마다 자리만 옮긴다.
    function actor(who) {
      if (actors.has(who)) return actors.get(who);
      const box = document.createElement("div"), person = spec.people[who], made = { box, who, live: null, face: [.5, .45, .3, .3], ratio: 1 };
      box.className = `movie-actor is-${who}`;
      const art = person && CAST.live(spec.world, person);
      if (art) { made.live = LIVE.mount(box, art, "normal"); made.face = art.face; made.ratio = art.ratio; }
      else if (person) { box.innerHTML = CAST.draw(person, { world: spec.world }); made.face = [.5, .35, .23, .155]; made.ratio = 400 / 600; box.classList.add("is-drawn"); }
      else { box.innerHTML = '<img alt="" />'; box.firstElementChild.src = spec.pictures[who]; }
      find("cast").append(box);
      actors.set(who, made);
      return made;
    }
    shots.forEach((shot) => shot.cast.forEach((item) => actor(item.who)));

    return new Promise((done) => {
      let frame = 0, index = -1, shot = null, from = 0, long = 0, leaving = 0, closed = false, hitDone = false, wide = 0, tall = 0;
      const began = performance.now();
      const toneOf = (mood) => mood === "love" ? 1 : mood === "action" || mood === "doom" ? 2 : 0;
      function finish(seen) {
        if (closed) return;
        closed = true;
        running = null;
        cancelAnimationFrame(frame);
        clearTimeout(open.wait);
        removeEventListener("keydown", keys, true);
        root.classList.add("is-leaving");
        setTimeout(() => { actors.forEach((one) => one.live?.stop()); back.drop(); root.remove(); }, spec.still ? 0 : 420);
        done(seen);
      }
      function open(next) {
        index = next;
        const last = index >= spec.lines.length;
        if (last && !(spec.end && index === spec.lines.length)) { finish(true); return; }
        shot = last ? far("love", { go: 2 }) : shots[index];
        const said = spec.lines[index], tone = toneOf(shot.mood), first = index === 0 && spec.title;
        from = performance.now();
        hitDone = leaving = 0;
        long = last ? 3_400 : spec.long(said) * 1_000 + (first ? 2_600 : 0);
        title.firstElementChild.textContent = last ? spec.end : first ? spec.title : "";
        title.classList.toggle("is-on", Boolean(last || first));
        root.dataset.tone = ["calm", "love", "action"][tone];
        root.dataset.mood = shot.mood;
        find("back").classList.toggle("is-soft", Boolean(shot.soft));
        for (const name of ["rim", "air"]) root.style.setProperty(`--${name}`, look[name][tone]);
        glow.classList.toggle("is-on", Boolean(shot.glow));
        line.classList.remove("is-on");
        plate.classList.remove("is-on");
        clearTimeout(open.wait);
        if (!last) open.wait = setTimeout(() => {
          line.firstElementChild.textContent = spec.names[said[0]] || "";
          line.lastElementChild.innerHTML = spec.text(said);
          line.classList.toggle("is-told", said[0] === "n");
          line.classList.add("is-on");
          if (shot.plate) { plate.firstElementChild.textContent = spec.names.b; plate.classList.add("is-on"); }
        }, first ? 2_600 : spec.still ? 0 : 260);
        for (const one of actors.values()) {
          const item = shot.cast.find((each) => each.who === one.who);
          one.item = item;
          one.box.classList.toggle("is-on", Boolean(item));
          one.box.classList.toggle("is-quiet", Boolean(item) && said && !["n", one.who].includes(said[0]));
          one.live?.setMood(shot.feel || "normal");
          one.live?.setTalking(Boolean(item) && said?.[0] === one.who);
          if (one.live) { one.live.air = [...paint(look.air[tone]), one.who === said?.[0] ? .42 : .7]; one.live.rim = [...paint(look.rim[tone]), .9]; }
        }
      }
      function next() { if (!closed && !leaving) { leaving = performance.now(); if (spec.still || shots[index + 1]?.cut) open(index + 1); } }
      function measure() {
        const box = stage.getBoundingClientRect();
        wide = box.width; tall = box.height;
        const scale = Math.min(1, 1_280 / Math.max(wide, tall));
        if (fore.width !== Math.round(wide * scale) || fore.height !== Math.round(tall * scale)) { fore.width = Math.round(wide * scale); fore.height = Math.round(tall * scale); }
      }
      function draw(now) {
        if (closed) return;
        frame = requestAnimationFrame(draw);
        const past = now - from, part = Math.min(1, Math.max(0, past / long)), time = (now - began) / 1_000, tone = toneOf(shot.mood), slide = spec.still ? .5 : ease(part);
        if (!leaving && past >= long) { next(); if (closed) return; }
        if (leaving && now - leaving > 260) { open(index + 1); return; }
        measure();
        const [a, b] = shot.cam, cam = a.map((value, at) => mix(value, b[at], slide));
        if (drawn && !back.alive()) { drawn = false; root.classList.add("no-back"); }
        if (drawn) back.draw({ time: spec.still ? 4 : time, cam, mood: MOODS[shot.mood], go: (shot.go || 0) * part * (spec.still ? 0 : 1), limit: shot.soft ? 420 : 1_120 });
        // 흔들림은 짧고 작게
        const quake = shot.shake && !spec.still ? Math.max(0, 1 - past / 420) * tall * .008 : 0;
        stage.style.transform = quake ? `translate(${Math.sin(now * .09) * quake}px, ${Math.cos(now * .11) * quake}px)` : "";
        const unit = Math.min(tall, wide * .95) / 100;
        for (const one of actors.values()) {
          const item = one.item;
          if (!item) continue;
          const [mx, my, ms] = item.by || [0, 0, 0], into = spec.still ? 1 : out(Math.min(1, past / 620)), size = (item.size + ms * slide) * unit, height = size / (2 * one.face[3]), width = height * one.ratio, middle = item.flip ? 1 - one.face[0] : one.face[0];
          const x = (item.x + mx * slide) / 100 * wide + (item.enter === "left" ? -1 : item.enter === "right" ? 1 : 0) * (1 - into) * wide * .35, y = (item.y + my * slide) / 100 * tall + (item.enter === "rise" ? (1 - into) * tall * .3 : 0);
          // 그림이 잘린 아래쪽이 보이지 않게 화면 바닥까지 내린다.
          const top = Math.max(y - one.face[1] * height, tall - height + 2);
          one.box.style.width = `${width}px`; one.box.style.height = `${height}px`;
          one.box.style.transform = `translate(${x - middle * width}px, ${top}px) rotate(${(item.tilt || 0) * (1 - into * .6)}deg) scaleX(${item.flip ? -1 : 1})`;
          one.box.style.opacity = String(Math.min(1, spec.still ? 1 : past / 260));
        }
        pen.clearRect(0, 0, fore.width, fore.height);
        if (!spec.still) {
          if (shot.rush) drawRush(pen, fore.width, fore.height, shot.rush, time, look.rim[tone]);
          drawDust(pen, fore.width, fore.height, look.dust[tone], time, wide < 760 ? .6 : 1);
          const hit = shot.hit ? (past - shot.hit * 1_000) / 620 : -1;
          if (hit > 0 && !hitDone) { hitDone = true; spec.sound?.(shot.burst ? "boom" : "slash"); }
          if (hit > 0 && hit < 1) drawHit(pen, fore.width, fore.height, look.hit, hit, look.rim[tone], shot.burst);
        }
        const dark = leaving ? (now - leaving) / 240 : shot.cut || spec.still ? 0 : 1 - past / 420;
        veil.style.opacity = String(Math.min(1, Math.max(0, dark)));
      }
      function keys(event) {
        if (!["Escape", "Enter", " ", "Tab"].includes(event.key)) return;
        event.stopImmediatePropagation();
        // Enter 와 스페이스는 다음 장면, Tab 을 눌러 건너뛰기 단추로 간 다음에는 건너뛰기다.
        if (event.target === find("skip") && event.key !== "Escape" && event.key !== "Tab") return;
        event.preventDefault();
        if (event.key === "Tab") { find("skip").focus({ preventScroll: true }); return; }
        if (event.key === "Escape") finish(false); else next();
      }
      root.addEventListener("click", (event) => { if (event.target.closest(".movie-skip")) finish(false); else next(); });
      addEventListener("keydown", keys, true);
      running = { stop: () => finish(false) };
      root.classList.add("is-open");
      root.focus({ preventScroll: true });
      open(0);
      frame = requestAnimationFrame(draw);
    });
  }

  root.MOVIE_SET = { play, stop: () => running?.stop(), backdrop, planOf, LOOKS, MOODS, SCENES, PLAN_OF, DUST };
}(typeof globalThis === "undefined" ? this : globalThis));
