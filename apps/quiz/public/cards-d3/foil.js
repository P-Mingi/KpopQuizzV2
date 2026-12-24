/* foil.js: the light of ONE focused card. No dependencies. Original code, written for KpopCards.
 * One opaque scene in one canvas: background plane, foil film, subject plane, frame plane. DOM type goes above it.
 *   const f = mountFoil(cardEl, {edition, photo, cutout, frame, normal, mask, main, accent});
 *   f.ready.then(...); f.setTilt(x, y); f.renderStill(x, y); f.enableMotion(); f.destroy();
 * CARDS-DESIGN-3 D2: taken from the approved prototype (docs/cards-design3, the engine of its live card) and loaded on demand, only by the one focused card,
 * only while NET_CARDS_DESIGN3 is on (components/cards/card-design3-light.tsx). Changes from the prototype: the card is lit with its own photo as the subject plane
 * (opts.plate, never touched: no rim light on it, no tint) when there is no cut-out yet; opts.before places the canvas under the printed words; opts.touch=false
 * leaves the touch-action of the card alone; the lean of the card is off by default (the page or the opening already moves the card); destroy() only clears a
 * transform the engine itself set. Tilt is -1..1 on both axes, x to the right, y down. Units in the shader: card height = 1, +y up, +z to the viewer.
 */
const RATIO = 1000 / 1545;

/* depth: parallax in card widths [background, subject]; blur: background softness in card widths;
 * ink: how dark the print over the foil gets (headroom for light); tint: background pulled to the palette;
 * sub: subject scale about the bottom centre; over: subject passes in FRONT of the frame above this y (0 = never) */
const PRESETS = {
  C:  { depth: [-.004, .002], ink: .97, tint: 0,   sub: 1, over: 0 },
  U:  { depth: [-.006, .003], ink: .80, tint: .12, sub: 1, over: 0 },
  R:  { depth: [-.010, .004], ink: .72, tint: .30, sub: 1, over: 0 },
  SR: { depth: [-.012, .005], ink: .96, tint: .06, sub: 1, over: 0 },
  UR: { depth: [-.014, .005], ink: .62, tint: .55, sub: 1, over: 0 },
  L:  { depth: [-.022, .006], ink: .50, tint: .0, sub: 1, over: .16 }
};
const VS = 'attribute vec2 a;varying vec2 uv;void main(){uv=vec2(a.x,-a.y)*.5+.5;gl_Position=vec4(a,0.,1.);}';
const VSB = 'attribute vec2 a;varying vec2 uv;void main(){uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}'; // bake: row 0 is the top, as in every image texture
const COMMON = `precision highp float;varying vec2 uv;
#define A .64725
#define TAU 6.2831853
float h11(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
vec2 h22(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h11(i),h11(i+vec2(1,0)),f.x),mix(h11(i+vec2(0,1)),h11(i+vec2(1,1)),f.x),f.y);}
`;

/* Baked once per size: rg = emboss normal, ba = groove direction as (cos 2a, sin 2a). Heavy pattern maths never runs per frame. */
const BAKE = COMMON + `uniform float px;
const vec2 C=vec2(0.,.13);
// lattice of diamonds on two families of logarithmic spirals: cells grow away from the head
vec4 spiral(vec2 p,float N,float ins){
  vec2 q=p-C;float r=max(length(q),.02),th=atan(q.y,q.x);
  float k=log(r)*N/TAU,t=th*N/TAU;vec2 w=vec2(t+k,t-k)+.5;
  vec2 id=floor(w),f=w-id-.5;id=vec2(mod(id.x+id.y,2.*N),id.x-id.y);
  vec2 er=q/r,et=vec2(-er.y,er.x),du=(et+er)*.7071,dv=(et-er)*.7071;
  float cell=TAU*r/N*.7071,e=px/cell;
  vec2 af=abs(f);float m=max(af.x,af.y);
  float par=step(.5,h11(id+3.7));
  float inner=smoothstep(ins+e,ins-e,m);
  vec2 n=af.x>af.y?du*sign(f.x):dv*sign(f.y);
  float slope=mix(.26,-.16,inner);
  float ed=1.-smoothstep(0.,2.2*e,min(.5-m,abs(m-ins)));
  // only two groove directions per diamond: neighbours agree, so the colour runs in long clean bands
  float a=th+(af.x>af.y?.7854:-.7854)+inner*.42+par*.10;
  return vec4(n*(slope+ed*.35),cos(2.*a),sin(2.*a));}
// engraved rosette: two counter-phased ring families, each a sine-modulated circle
#define W .20
vec3 rosette(vec2 p,float F,float lobes,float amp){
  vec2 q=p-C;float r=length(q)+1e-4,th=atan(q.y,q.x);vec2 er=q/r;vec3 o=vec3(0.);
  for(int i=0;i<2;i++){float s=i==0?1.:-1.;
    float w=r+s*amp*sin(lobes*th)*smoothstep(.05,.4,r)+s*amp*.45*sin(lobes*2.*th+r*18.);
    float ph=fract(w*F),d=abs(ph-.5)*2.;float aa=px*F*2.2;
    float l=1.-smoothstep(W-aa,W+aa,d);
    o.xy+=er*(ph-.5)*l*2.4;o.z=max(o.z,l);}
  return o;}
float silk(vec2 p){vec2 q=vec2(p.x*7.4+p.y*1.5,p.y*2.7-p.x*.8);
  q+=.62*vec2(sin(q.y*1.9+1.1),cos(q.x*.9+.3));q+=.34*vec2(sin(q.y*3.3+q.x*.7),cos(q.x*1.7-q.y));q.x+=.16*sin(q.y*6.1+q.x*1.3);
  float a=sin(q.x*1.55+.4*sin(q.y*1.3)),b=sin(q.x*3.2-q.y*1.7+1.9);return clamp((1.-sqrt(a*a+.012))*1.25-.62+.34*b,-1.,1.);}
void main(){vec2 p=vec2((uv.x-.5)*A,.5-uv.y);vec4 o=vec4(0.,0.,1.,0.);
#if ED==0
  o.xy=vec2(vn(p*420.)-.5,vn(p*420.+9.)-.5)*.10;
#elif ED==1
  float s=vn(vec2(p.x*900.,p.y*5.))+.5*vn(vec2(p.x*380.,p.y*2.+7.));o.xy=vec2((s-.75)*.30,0.);
#elif ED==2
  o=spiral(p,30.,.27);
#elif ED==3
  float x=fract(uv.x*64.)-.5;o.xy=vec2(x*.7,(vn(p*7.)-.5)*.16);
#elif ED==4
  vec3 g=rosette(p,86.,12.,.026);o.xy=g.xy*.62;o.zw=vec2(g.z,0.);
#else
  // liquid prism: one sheet of silk folded on itself. xy slope of the folds, z height, w a second slower height for the colour
  float h0=silk(p),e1=.0016;o.xy=clamp(vec2(silk(p+vec2(e1,0.))-h0,silk(p+vec2(0.,e1))-h0)/e1*.052,-1.,1.);o.z=h0;o.w=sin(p.x*5.2+p.y*2.6+1.6*sin(p.y*3.1+.6));
#endif
  gl_FragColor=vec4(clamp(o*.5+.5,0.,1.));}`;

const MAIN = COMMON + `
uniform sampler2D tBg,tSub,tFrame,tNor,tMask,tGlow,tSoft,tFoil;
uniform vec3 eye,l0,l1,cA,cB;uniform mat3 R;uniform vec2 tilt,bgOff,subOff;
uniform vec3 eye0,l00,cD;uniform mat3 R0;uniform vec2 rest;
uniform float ink,tint,subS,over,breath,zoom,solo,rimK;
float lum(vec3 c){return dot(c,vec3(.25,.65,.10));}
vec3 lin(vec3 c){return c*c;}
float box(vec2 q,vec2 c,vec2 h,float s){vec2 d=abs(q-c)-h;return (1.-smoothstep(-s,s,d.x))*(1.-smoothstep(-s,s,d.y));}
// the studio: overhead softbox, two side strips, one low kicker, dark floor. d is a world direction, s the blur of the surface
vec3 env(vec3 d,float s){vec2 q=d.xy/(max(d.z,0.)+.42);
  float e=.10+.42*smoothstep(-1.1,1.1,q.y+q.x*.35);
  e+=1.75*box(q,vec2(-.18,.98),vec2(.72,.20),.05+s);
  e+=1.25*box(q+vec2(q.y*.28,0.),vec2(-.62,.05),vec2(.085,.95),.03+s);
  e+=1.05*box(q+vec2(q.y*.45,0.),vec2(.10,0.),vec2(.05,1.3),.05+s);
  e+=.95*box(q+vec2(q.y*.28,0.),vec2(.62,-.05),vec2(.035,.85),.02+s);
  e*=1.-.45*box(q,vec2(.34,-.1),vec2(.13,1.2),.10+s);
  float k=.7*box(q,vec2(.1,-1.02),vec2(.8,.10),.05+s);
  return e*vec3(.97,.99,1.04)+k*mix(vec3(1.),cA,.55);}
vec3 spectrum(float nm){float x=(nm-400.)/300.;vec3 a=(vec3(x)-vec3(.72,.46,.17))*vec3(4.1,4.,4.8);vec3 c=max(1.-a*a,0.);
  c.r+=.35*max(1.-(x-.02)*(x-.02)*90.,0.);return c;}
// reflection grating, pitch d nm: d*|sin i + sin o| = m*lambda across the groove; energy only near the plane normal to the groove
vec3 grating(vec3 V,vec3 L,vec2 g,float d,float tight){vec2 h=(V+L).xy;float u=abs(dot(h,vec2(-g.y,g.x)))*d,w=dot(h,g);
  return (spectrum(u)+.7*spectrum(u*.5))*exp(-w*w*tight);}
// facets with fixed random normals: position never moves, only the glint does
vec2 glitter(vec2 p,float sc,vec3 H,float hard){vec2 g=p*sc,i=floor(g),f=g-i-.5;vec2 r=h22(i),s=h22(i+17.);
  vec3 n=normalize(vec3((s-.5)*1.15,1.));float k=pow(max(dot(n,H),0.),hard);
  f-=(r-.5)*.5;float big=step(.93,r.x*.5+s.y*.5+.06),dd=dot(f,f);
  float dotp=1.-smoothstep(.003,.016,dd);
  float star=big*(exp(-abs(f.x)*34.-abs(f.y)*9.)+exp(-abs(f.y)*34.-abs(f.x)*9.))*smoothstep(.25,.12,max(abs(f.x),abs(f.y))*.5);
  return vec2(dotp*k*(.35+.65*r.y),star*k);}
vec3 film(float cosT,float nm){vec3 ph=vec3(4.*3.14159*1.45*nm*cosT)/vec3(640.,540.,455.);return .5-.5*cos(ph);}
vec3 shoulder(vec3 x){vec3 y=max(x-.72,0.);return min(x,.72)+.28*(1.-exp(-y/.28));}
void main(){
  vec2 p=vec2((uv.x-.5)*A,.5-uv.y);vec3 P=vec3(p,0.);
  vec3 V=normalize(eye-P),La=normalize(l0-P),Lb=normalize(l1-P),H=normalize(V+La);
  vec2 bu=(uv-.5)*zoom+.5+bgOff;
  vec2 su=vec2(.5,1.)+(uv-vec2(.5,1.))/subS+subOff;
  float inb=step(0.,su.x)*step(su.x,1.)*step(0.,su.y)*step(su.y,1.);
  vec4 sub=texture2D(tSub,su)*inb;
  vec3 soft=texture2D(tSoft,uv).rgb,ss=texture2D(tSoft,su).rgb;
  vec4 fm=texture2D(tFoil,uv)*2.-1.;
  vec3 pr=lin(texture2D(tBg,bu).rgb);float pl=lum(pr);
  vec3 duo=mix(cA*pl*1.25,cB,smoothstep(.35,1.,pl)*.55)*(.25+.95*pl);
  // the sweep: a soft diagonal band that crosses the card with the tilt; foil answers inside it
  float sw=dot(p,normalize(vec2(.86,.5)))+tilt.x*.46-tilt.y*.26;
  float band=exp(-sw*sw*16.);
  vec3 Nf=normalize(vec3(fm.xy,1.)),bg;
  float edge=smoothstep(.16,.44,length(p*vec2(1.12,.86)-vec2(0.,.06)));
#if ED==0
  bg=pr*ink;float sat=exp(-sw*sw*9.)*(.9+fm.x*2.);bg+=(.045+.10*pl)*sat;
#elif ED==1
  bg=mix(pr,duo,tint)*ink;
  vec3 T=vec3(0.,1.,0.);float th=dot(normalize(H+vec3(fm.x*.55,0.,0.)),vec3(1.,0.,0.));
  bg*=.86+1.15*exp(-th*th*26.);
  // stage rays: three heads on a truss above the card, cones swing with the tilt
  vec3 ray=vec3(0.);for(int i=0;i<4;i++){float k=float(i);vec2 o=vec2((k-1.5)*.26,.66);vec2 d=p-o;
    float a=atan(d.x,-d.y)-(1.5-k)*.24-tilt.x*(.34-.07*k)-.05*sin(breath+k*2.);
    float w=exp(-a*a*(150.+60.*mod(k,2.)))*(.75+.25*vn(vec2(a*38.+k*9.,k)));
    ray+=mix(cA,cB,mod(k,2.))*w*smoothstep(1.35,.05,length(d));}
  bg+=mix(ray,vec3(lum(ray)),.25)*.62*(.35+.65*pl+.25);
#elif ED==2
  bg=mix(pr,duo,tint);
  float an=atan(fm.w,fm.z)*.5;vec2 g=vec2(cos(an),sin(an));
  vec3 d=grating(V,La,g,1500.,9.)+.8*grating(V,Lb,g,1500.,9.);
  float gl=pow(max(dot(Nf,H),0.),24.);
  d=mix(d,lum(d)*mix(cA,vec3(1.),.35)*1.3,.16);
  float am=(.36+1.10*band)*mix(.45,1.,edge);
  bg=bg*(ink*(.78+.30*Nf.y+.25*Nf.x)+1.8*d*am+.9*gl*band)+(cA*.05+d*.95)*am+gl*band*.16;
#elif ED==3
  float lx=fract(uv.x*64.)-.5;
  float flip=smoothstep(-.42,.42,sin((tilt.x*1.15+p.x*.9+lx*.42+.10)*2.4));
  vec3 two=mix(cA*cA*.10,mix(cA,vec3(1.),.42),smoothstep(.02,.9,pl));
  bg=mix(two,mix(pr,duo,tint),flip)*ink;
  float nm=330.+150.*vn(p*vec2(2.6,1.7)+3.)+70.*sin(p.y*7.+p.x*3.)+tilt.x*120.+tilt.y*90.;
  vec3 fl=film(dot(Nf,H),nm);fl=mix(vec3(lum(fl)),fl,.80);
  float rd=.80+.45*(1.-4.*lx*lx)*.5+lx*(.32+.4*tilt.x);
  float am=.30+.70*band;
  bg=bg*rd*(1.-.30*am)+mix(vec3(1.),fl*1.25,.72)*am*(.10+.34*pl)*rd;
  float hl=exp(-pow(lx-.8*tilt.x,2.)*60.)*band;bg+=hl*.16;
#elif ED==4
  float g0=smoothstep(.0,.9,pl);
  vec3 gold=mix(vec3(.030,.011,.002),mix(vec3(.50,.23,.035),vec3(1.,.74,.33),g0),.12+.88*g0);
  bg=mix(pr,gold,tint)*ink;
  vec3 rr=reflect(-V,Nf);vec3 e=env(R*rr,.16);
  float line=max(fm.z,0.);
  line*=mix(.45,.85,edge);bg*=1.-.30*line;
  bg+=vec3(1.,.66,.24)*line*(.10+e*(.10+1.25*band))*mix(.4,1.,edge);
  bg*=1.+.55*band;
  vec2 gt=glitter(p,74.,H,420.)+glitter(p+3.1,41.,H,300.);
  bg+=vec3(1.,.86,.55)*(gt.x*1.5+gt.y*3.)*mix(.35,1.,edge);
#else
  // liquid prism, only on Full Art: dark glass silk, every fold splits the light. Both sides are lit, the middle stays calm behind the head
  vec3 Ns=normalize(vec3(-fm.xy*1.5,1.));vec3 rs=reflect(-V,Ns);float es=env(R*rs,.10).g;
  float ph=fm.z*.55+fm.w*.42+dot(Ns.xy,vec2(.55,.35))+tilt.x*.38+tilt.y*.22+p.y*.55;
  vec3 pc=.5+.5*cos(TAU*(ph+vec3(.02,.36,.66)));pc=mix(pc,pc*pc,.5);pc=mix(pc,vec3(lum(pc)),.16);pc=mix(pc,mix(cA,cB,smoothstep(.3,.8,pc.g))*(.35+lum(pc)*1.5),tint);
  float crest=smoothstep(.05,.62,fm.z),deep=smoothstep(-.75,.10,fm.z),side=mix(.24,1.,smoothstep(.12,.33,abs(p.x)));
  bg=vec3(.012,.010,.022)+pc*(.10+.62*deep)*(.42+.50*es)*side;
  bg+=mix(pc,vec3(1.),.62)*pow(crest,3.)*(.20+.55*es)*side;
  bg*=1.+.55*band;bg*=mix(.55,1.,smoothstep(-.42,-.02,p.y));
  vec2 gt=glitter(p-bgOff*vec2(A,-1.)*.8,62.,H,420.)+glitter(p+5.3-bgOff*vec2(A,-1.)*1.6,33.,H,260.);
  bg+=(gt.x*1.2+gt.y*3.)*edge;
#endif
  // contact shadows, then back light spilling round the silhouette
  float shS=texture2D(tSoft,su-vec2(.012+.01*tilt.x,.012+.006*tilt.y)).r*inb;
#if ED>0
  bg*=1.-(ED==5?.52:.34)*shS;
#endif
#if ED==5
#endif
  bg=shoulder(max(bg,0.));
  bg=mix(cD,bg,texture2D(tMask,uv).a);
  // subject: the photograph as it is. Only a hairline of rim light on the silhouette, never on skin inside it
  vec3 sc=lin(sub.rgb/max(sub.a,.004));
  vec2 e2=vec2(.012,.008);
  vec2 gr=vec2(texture2D(tSoft,su+vec2(e2.x,0.)).r-texture2D(tSoft,su-vec2(e2.x,0.)).r,texture2D(tSoft,su-vec2(0.,e2.y)).r-texture2D(tSoft,su+vec2(0.,e2.y)).r);
  float rim=smoothstep(.95,.45,ss.r)*max(dot(-gr,normalize(vec2(-.5-tilt.x*1.6,.8-tilt.y*.8))),0.);
#if ED==0
  sc+=(.012+.05*sc)*sat*.6*rimK;
#elif ED==5
  sc+=vec3(1.,.95,.90)*rim*.20*rimK*smoothstep(.12,.30,uv.y);
#else
  sc+=mix(cA,vec3(1.),.6)*rim*rimK*(.12+.07*float(ED));
#endif
  vec3 scene=mix(bg,sc,sub.a);
  if(solo>.5){gl_FragColor=vec4(sqrt(clamp(bg,0.,1.)),1.);return;}
  // frame plane: the finished studio render, alpha and halo included. The light only adds the DIFFERENCE with the resting light,
  // so the live card at rest is the still card, and no colour of the render is lost
  vec4 fr=texture2D(tFrame,uv);vec4 mk=texture2D(tMask,uv);
  vec3 alb=lin(fr.rgb/max(fr.a,.004));
  vec3 N=normalize(texture2D(tNor,uv).rgb*2.-1.);
  float rough=.05;
#if ED==0
  rough=.34;
#elif ED==1
  rough=.13;float st=vn(vec2(p.x*7.,p.y*760.))+.5*vn(vec2(p.x*3.,p.y*330.));N=normalize(N+vec3(0.,(st-.75)*.24,0.));
#elif ED==3
  rough=.16;
#elif ED==4
  rough=.07;
#endif
  vec3 E1=env(R*reflect(-normalize(eye*vec3(1.,1.,.48)-P),N),rough),E0=env(R0*reflect(-normalize(eye0*vec3(1.,1.,.48)-P),N),rough);
  vec3 H0=normalize(normalize(eye0-P)+normalize(l00-P));
  float ex=mix(220.,24.,min(rough*3.,1.)),spk=pow(max(dot(N,H),0.),ex)-pow(max(dot(N,H0),0.),ex);
  float bev=smoothstep(.05,.45,1.-N.z),metal=mk.r*(1.-mk.g);
  vec3 F0=mix(alb,vec3(1.),.22+.25*bev),dE=E1-E0;
  vec3 fc=alb*(1.+clamp(dE*.95,-.55,1.8)*metal)+F0*(max(dE,0.)*.16+max(spk,0.)*.55*(1.-rough))*metal;
  // one clean window of light that slides over the plates with the tilt
  float s1=dot(p,vec2(.94,.34))+tilt.x*.62-tilt.y*.20,s0=dot(p,vec2(.94,.34))+rest.x*.62-rest.y*.20;
  fc+=(exp(-s1*s1*260.)*.9+exp(-(s1-.07)*(s1-.07)*2600.)*.6)*smoothstep(0.,.35,abs(tilt.x-rest.x)+abs(tilt.y-rest.y))*(.06+.30*alb)*metal;
#if ED==2||ED==3||ED==5
  float k0=420.+240.*N.x+p.y*260.,am2=ED==3?.30:.55;
  vec3 fA=film(max(dot(N,H),0.),k0+tilt.x*230.+tilt.y*140.),fB=film(max(dot(N,H0),0.),k0+rest.x*230.+rest.y*140.);
  fc*=1.+(fA-fB)*bev*am2*metal;
#elif ED==4
  vec2 mg=glitter(p,150.,normalize(H+N*vec3(.4,.4,0.)),200.);fc+=vec3(1.,.85,.5)*mg.x*.5*metal;
#endif
  // glass orb and stones: a moving window highlight
  vec3 G=(env(R*reflect(-V,N),.02)-env(R0*reflect(-normalize(eye0-P),N),.02));
  fc+=(max(G,0.)*.20+max(pow(max(dot(N,H),0.),260.)-pow(max(dot(N,H0),0.),260.),0.)*1.1)*mk.b;fc*=1.+clamp(G*.12,-.2,.2)*mk.b;
  float pulse=1.+.10*sin(breath*.9+uv.y*5.)*mk.g;fc*=pulse;
  fc=min(fc,vec3(1.));
  float gate=over>0.?(1.-smoothstep(over-.03,over,uv.y))*(1.-smoothstep(.738,.754,uv.x)):0.;
  float cov=sub.a*gate;
  // the head in front of the frame drops a shadow on it
  fc*=1.-.62*shS*gate*(1.-sub.a);
  float fa=fr.a*(1.-cov);
  vec3 outc=mix(sqrt(clamp(scene,0.,1.)),sqrt(fc),fa);
  gl_FragColor=vec4(outc,1.);}`;

const hex = c => { const n = parseInt(c.replace('#', ''), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2); };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const load = src => src == null || typeof src !== 'string' ? Promise.resolve(src) : new Promise((ok, no) => {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async';
  i.onload = () => ok(i); i.onerror = () => no(new Error('foil: cannot load ' + src)); i.src = src;
});

/* three box passes, one channel, clamped edges */
function blur(a, w, h, r) {
  let s = a, d = new Float32Array(w * h);
  for (let k = 0; k < 6; k++) {
    const hor = k % 2 === 0, n = hor ? w : h, m = hor ? h : w, st = hor ? 1 : w, ls = hor ? w : 1, inv = 1 / (2 * r + 1);
    for (let j = 0; j < m; j++) {
      const o = j * ls; let t = 0;
      for (let i = -r; i <= r; i++) t += s[o + clamp(i, 0, n - 1) * st];
      for (let i = 0; i < n; i++) { d[o + i * st] = t * inv; t += s[o + Math.min(i + r + 1, n - 1) * st] - s[o + Math.max(i - r, 0) * st]; }
    }
    [s, d] = [d, s === a ? new Float32Array(w * h) : s];
  }
  return s;
}
const SW = 128, SH = 198;
function pixels(img) { const c = mk(SW, SH), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, SW, SH); return x.getImageData(0, 0, SW, SH).data; }

/* neon bloom colour and the soft silhouettes, computed once on the CPU (about 10 ms), so there is no blur pass per frame */
function softMaps(frame, mask, sub) {
  const f = pixels(frame), m = pixels(mask), s = pixels(sub), n = SW * SH, ch = () => new Float32Array(n);
  const g = [ch(), ch(), ch()], fa = ch(), sa = ch();
  for (let i = 0; i < n; i++) { const k = m[i * 4 + 1] / 255; for (let c = 0; c < 3; c++) g[c][i] = (f[i * 4 + c] / 255) ** 2 * k; fa[i] = f[i * 4 + 3] / 255; sa[i] = s[i * 4 + 3] / 255; }
  const glow = new Uint8Array(n * 4), soft = new Uint8Array(n * 4);
  g.forEach((a, c) => { const t = blur(a, SW, SH, 1), w = blur(a, SW, SH, 5); for (let i = 0; i < n; i++) glow[i * 4 + c] = 255 * Math.sqrt(Math.min(1, t[i] * .55 + w[i] * 1.5)); });
  const s1 = blur(sa, SW, SH, 1), s2 = blur(sa, SW, SH, 7), f1 = blur(fa, SW, SH, 1);
  for (let i = 0; i < n; i++) { soft[i * 4] = s1[i] * 255; soft[i * 4 + 1] = s2[i] * 255; soft[i * 4 + 2] = f1[i] * 255; soft[i * 4 + 3] = glow[i * 4 + 3] = 255; }
  return { glow, soft };
}

function mountFoil(cardEl, opts) {
  const ed = opts.edition in PRESETS ? opts.edition : 'C', P = { ...PRESETS[ed], ...opts };
  /* plate mode: the photo is a whole rectangle in the frame's window, so it keeps its size and never passes in front of the frame */
  if (opts.plate) { P.sub = 1; P.over = 0; }
  const rm = matchMedia('(prefers-reduced-motion: reduce)'), lean = opts.lean ?? 0, rest = opts.rest || [-.32, -.22];
  let asleep = false, gl, cv, dead = false, imgs, U = {}, prog, texs = [], raf = 0, on = false, seen = true, scale = 1, slow = 0, last = 0, W = 0, H = 0;
  let tx = rest[0], ty = rest[1], cx = tx, cy = ty, vx = 0, vy = 0, touched = -1e9, held = false, base = null, clock = 0, fb = null, half = 0, acc = 0;
  const off = [], listen = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };

  const vars = (x, y) => {
    const s = cardEl.style; s.setProperty('--fx', x.toFixed(3)); s.setProperty('--fy', y.toFixed(3));
    if (lean) s.transform = `perspective(1200px) rotateY(${(x * lean).toFixed(2)}deg) rotateX(${(-y * lean * .8).toFixed(2)}deg)`;
  };

  function fallback(why) {
    if (fb || dead) return; if (cv) cv.style.display = 'none';
    cardEl.dataset.foil = 'css'; api.mode = 'css'; api.reason = why;
    fb = document.createElement('i'); vars(cx, cy);
  }

  const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const program = (fs, vs = VS) => {
    const p = gl.createProgram(), D = `#define ED ${'C U R SR UR L'.split(' ').indexOf(ed)}\n`, a = shader(gl.VERTEX_SHADER, vs), b = shader(gl.FRAGMENT_SHADER, D + fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.deleteShader(a); gl.deleteShader(b);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); return p;
  };
  const texture = (unit, src, pre, w, h) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    texs[unit] = t; return t;
  };

  function bake() {
    if (texs[7]) gl.deleteTexture(texs[7]);
    const BW = W * 2, BH = H * 2, t = texture(7, null, false, BW, BH), f = gl.createFramebuffer(), p = program(BAKE, VSB);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, BW, BH); gl.useProgram(p); gl.uniform1f(gl.getUniformLocation(p, 'px'), .75 / H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteProgram(p); gl.useProgram(prog);
  }

  function size() {
    const w = cardEl.clientWidth || 360, d = Math.min(opts.dpr || devicePixelRatio || 1, 2) * scale, nw = Math.max(64, Math.round(w * d)), nh = Math.round(nw / RATIO);
    if (nw === W && nh === H) return false; cv.width = W = nw; cv.height = H = nh; if (prog) bake(); return true;
  }

  function init() {
    prog = null; texs = []; W = 0;
    prog = program(MAIN); gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); U = {}; for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(prog, i).name; U[k] = gl.getUniformLocation(prog, k); }
    const s = imgs.maps;
    texture(0, imgs.bg, false); texture(1, imgs.sub, true); texture(2, imgs.frame, true); texture(3, imgs.normal, false); texture(4, imgs.mask, false);
    texture(5, s.glow, false, SW, SH); texture(6, s.soft, false, SW, SH);
    ['tBg', 'tSub', 'tFrame', 'tNor', 'tMask', 'tGlow', 'tSoft', 'tFoil'].forEach((k, i) => U[k] && gl.uniform1i(U[k], i));
    const f = (k, ...v) => U[k] && gl['uniform' + v.length + 'f'](U[k], ...v);
    f('cA', ...hex(P.main)); f('cB', ...hex(P.accent)); f('cD', ...hex(P.dark || '#050508')); f('solo', opts.solo ? 1 : 0); f('rimK', opts.plate ? 0 : 1); f('rest', ...rest); f('ink', P.ink); f('tint', P.tint); f('subS', P.sub); f('over', P.over);
    f('cD', ...hex(P.dark || '#050508')); size();
  }

  function draw(x, y) {
    if (!gl || !prog || gl.isContextLost()) return;
    /* the light answers about twice as fast as the card leans, so a small gesture is enough */
    const M = (x, y) => { const a = x * .40, b = y * .34, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    /* world = Rx * Ry * card; rows below, and the transpose brings eye and lights into card space */
    const R = [[ca, 0, sa], [sb * sa, cb, -sb * ca], [-cb * sa, sb, cb * ca]];
      const T = v => [0, 1, 2].map(i => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]); return [R, T]; };
    const [R, T] = M(x, y), [Q, T0] = M(rest[0], rest[1]);
    gl.viewport(0, 0, W, H);
    gl.uniform3f(U.eye, ...T([0, 0, 2.3])); gl.uniform3f(U.l0, ...T([-.55, .80, 1.25])); gl.uniform3f(U.l1, ...T([.95, -.35, 1.1]));
    if (U.eye0) gl.uniform3f(U.eye0, ...T0([0, 0, 2.3])); if (U.l00) gl.uniform3f(U.l00, ...T0([-.55, .80, 1.25]));
    if (U.R0) gl.uniformMatrix3fv(U.R0, false, [Q[0][0], Q[1][0], Q[2][0], Q[0][1], Q[1][1], Q[2][1], Q[0][2], Q[1][2], Q[2][2]]);
    if (U.R) gl.uniformMatrix3fv(U.R, false, [R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]);
    gl.uniform2f(U.tilt, x, y);
    const [db, ds] = P.depth, z = 1 - 2.2 * Math.abs(db);
    gl.uniform1f(U.zoom, z);
    gl.uniform2f(U.bgOff, -x * db, -y * db * .65); gl.uniform2f(U.subOff, -x * ds, -y * ds * .5);
    if (U.breath) gl.uniform1f(U.breath, clock);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(t) {
    raf = 0; if (!on) return;
    raf = requestAnimationFrame(frame);
    const gap = t - last, idle = t - touched > 2200 && !held; let dt = Math.min(.05, gap / 1000); last = t;
    if (idle && (half ^= 1)) { acc += dt; return; }
    dt += acc; acc = 0; clock += dt;
    /* adaptive resolution: a run of slow frames costs one step */
    if (opts.adapt !== false && gap > 42 && gap < 250) { if (++slow > 40 && scale > .7) { scale *= .85; slow = 0; size(); } } else slow = Math.max(0, slow - 2);
    const rested = t - touched > 9000 && !held; if (rested) { tx = rest[0]; ty = rest[1]; } else if (idle) idleStep();
    for (let n = Math.ceil(dt / .017), i = 0; i < n; i++) spring(dt / n, idle ? 14 : 130, idle ? 7 : 20);
    draw(cx, cy); vars(cx, cy);
    /* settled: stop drawing until the next touch, pointer or real tilt */
    if (rested && Math.abs(cx - tx) + Math.abs(cy - ty) < .004 && Math.abs(vx) + Math.abs(vy) < .004) { asleep = true; on = false; cancelAnimationFrame(raf); raf = 0; cardEl.dataset.sleep = ''; }
  }
  /* idle: a slow figure around the resting light, drawn at half rate to spare the battery */
  function idleStep() { tx = rest[0] + .42 * Math.sin(clock * .42); ty = rest[1] + .26 * Math.sin(clock * .31 + 1.1); }
  function spring(dt, k, c) { vx += ((tx - cx) * k - vx * c) * dt; vy += ((ty - cy) * k - vy * c) * dt; cx += vx * dt; cy += vy * dt; }

  const run = () => {
    const want = !dead && !!prog && !asleep && seen && !document.hidden && !rm.matches && !opts.still;
    if (want && !on) { on = true; last = performance.now(); slow = 0; raf = requestAnimationFrame(frame); }
    if (!want && on) { on = false; cancelAnimationFrame(raf); }
    if (!dead && prog && !on && (rm.matches || opts.still)) { draw(rest[0], rest[1]); if (opts.still) vars(rest[0], rest[1]); else if (lean) cardEl.style.transform = ''; }
  };
  const aim = (x, y) => { tx = clamp(x, -1, 1); ty = clamp(y, -1, 1); touched = performance.now(); if (asleep) { asleep = false; delete cardEl.dataset.sleep; if (scale < 1) { scale = 1; slow = 0; size(); } run(); } };

  function inputs() {
    let box; const area = opts.area || cardEl;
    const at = e => { box = box || area.getBoundingClientRect(); aim(((e.clientX - box.left) / box.width) * 2 - 1, ((e.clientY - box.top) / box.height) * 2 - 1); };
    if (opts.touch !== false && !area.style.touchAction) { area.style.touchAction = 'pan-y'; off.push(() => { area.style.touchAction = ''; }); }
    listen(area, 'pointerenter', () => { box = null; });
    listen(area, 'pointerdown', e => { box = null; held = true; at(e); });
    listen(area, 'pointermove', e => { if (e.pointerType === 'mouse' || held) at(e); }, { passive: true });
    const end = () => { held = false; box = null; touched = performance.now() - 1400; };
    for (const e of ['pointerup', 'pointercancel', 'pointerleave']) listen(area, e, end);
    listen(document, 'visibilitychange', run); listen(rm, 'change', run); listen(window, 'scroll', () => { box = null; }, { passive: true });
    /* listening is harmless without permission: events simply do not arrive until enableMotion() is granted */
    if (window.DeviceOrientationEvent && matchMedia('(pointer:coarse)').matches) gyro();
  }
  let gyroOn = false;
  function gyro() {
    if (gyroOn) return; gyroOn = true;
    listen(window, 'deviceorientation', e => {
      if (e.gamma == null || held) return; const ls = (screen.orientation && screen.orientation.angle) || 0;
      let g = e.gamma, b = e.beta; if (ls === 90) [g, b] = [e.beta, -e.gamma]; else if (ls === 270) [g, b] = [-e.beta, e.gamma];
      if (!base) base = [g, b];
      /* the neutral pose follows the hand slowly, so any way of holding the phone works */
      base[0] += (g - base[0]) * .006; base[1] += (b - base[1]) * .006;
      const x = (g - base[0]) / 22, y = (b - base[1]) / 22; if (Math.abs(x - tx) + Math.abs(y - ty) > .02 || Math.abs(x) + Math.abs(y) > .15) aim(x, y);
    });
  }

  const api = {
    mode: 'loading', canvas: null,
    setTilt(x, y) { aim(x, y); if (!on && prog) { cx = tx; cy = ty; draw(cx, cy); vars(cx, cy); } },
    /* draws at once and returns the canvas; read it (toBlob) in the same task */
    renderStill(x = rest[0], y = rest[1]) { if (prog) { size(); clock = 0; draw(x, y); } vars(x, y); return cv; },
    /* new colours on the same card: frame is a canvas or an image */
    recolour({ frame, main, accent, dark, wash }) { if (!prog) return; gl.useProgram(prog); imgs.frame = frame; gl.deleteTexture(texs[2]); texture(2, frame, true); P.main = main; P.accent = accent; P.dark = dark; gl.uniform1f(U.tint, wash ?? P.tint);
      gl.uniform3f(U.cA, ...hex(main)); gl.uniform3f(U.cB, ...hex(accent)); gl.uniform3f(U.cD, ...hex(dark)); if (!on) draw(cx, cy); },
    /* iOS asks for permission: call this from a tap */
    async enableMotion() { const D = window.DeviceOrientationEvent; if (!D) return false; try { if (D.requestPermission && await D.requestPermission() !== 'granted') return false; } catch { return false; } gyro(); return true; },
    destroy() {
      if (dead) return; dead = true; on = false; cancelAnimationFrame(raf); off.forEach(f => f()); if (gl) { texs.forEach(t => gl.deleteTexture(t)); const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); }
      cv && cv.remove(); fb && fb.remove(); delete cardEl.dataset.foil; if (lean) cardEl.style.transform = ''; cardEl.style.removeProperty('--fx'); cardEl.style.removeProperty('--fy'); imgs = gl = prog = null;
    }
  };

  cv = mk(2, 2); api.canvas = cv; cv.className = 'foil-canvas'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none'; { const m = opts.mount || cardEl; if (opts.before && opts.before.parentNode === m) m.insertBefore(cv, opts.before); else m.append(cv); }
  const ga = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' };
  try { gl = opts.gl === 0 ? null : (opts.gl !== 1 && cv.getContext('webgl2', ga)) || cv.getContext('webgl', ga); } catch { gl = null; }
  if (gl && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision < 23) gl = null;
  if (!gl) { fallback('no webgl'); api.ready = Promise.resolve(api); return api; }
  listen(cv, 'webglcontextlost', e => { e.preventDefault(); on = false; cancelAnimationFrame(raf); prog = null; });
  listen(cv, 'webglcontextrestored', () => { try { init(); run(); } catch (e) { fallback(e.message); } });

  api.ready = Promise.all([opts.plate || opts.photo, opts.plate ? null : opts.cutout, opts.frame, opts.normal, opts.mask].map(load)).then(([photo, cut, fr, no, ma]) => {
    if (dead) return api;
    let sub = cut;
    /* plate mode: the card's own photo, already placed in the window of the frame on a transparent card-sized canvas, is the subject; the ground is one dark pixel */
    if (opts.plate) { sub = photo; const g = mk(2, 2), gx = g.getContext('2d'); gx.fillStyle = P.dark || '#050508'; gx.fillRect(0, 0, 2, 2); photo = g; }
    if (opts.matte) { sub = mk(photo.naturalWidth, photo.naturalHeight); const x = sub.getContext('2d'); x.drawImage(cut, 0, 0, sub.width, sub.height); x.globalCompositeOperation = 'source-in'; x.drawImage(photo, 0, 0); }
    imgs = { bg: photo, sub, frame: fr, normal: no, mask: ma, maps: softMaps(fr, ma, sub) };
    init(); api.mode = window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext ? 'webgl2' : 'webgl'; cardEl.dataset.foil = api.mode;
    inputs();
    const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; run(); }); io.observe(cardEl); off.push(() => io.disconnect());
    const ro = new ResizeObserver(() => { if (prog && size() && !on) draw(cx, cy); }); ro.observe(cardEl); off.push(() => ro.disconnect());
    draw(cx, cy); vars(cx, cy); run(); return api;
  }).catch(e => { fallback(e.message); console.warn(e); return api; });
  return api;
}

export { PRESETS, mountFoil };
