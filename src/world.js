// 紙模型小鎮：所有場景的幾何、燈光、走位資料。
// 作法：每個場景把數千片「紙片」合併成少數幾個 mesh，紙張切邊、壁磚、木紋都在同一支 shader 裡畫，
// 所以細節多但 draw call 很少。座標 y 向上，建築正面朝南 (+z)，鏡頭建議放在目標 + (0, view.height, view.dist)。

// ---------------------------------------------------------------- 小工具
const TAU = Math.PI * 2, PI = Math.PI;
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PAT = { none: 0, tile: 1, brick: 2, plank: 3, floor: 4, tin: 5, roof: 6, grass: 7, asphalt: 8, terrazzo: 9, pave: 10 };
const FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';

const C = {
  cream: '#f3e6cd', paper: '#faf3e4', white: '#fbf7ee', kraft: '#c99f6d', ink: '#4a4550',
  coral: '#dd7d62', brick: '#c56f54', rust: '#a9583f', pink: '#eec0ad', apricot: '#f0c48f',
  mustard: '#e3ab4a', yellow: '#f2c95a', sage: '#a9bd8b', leaf: '#7fa668', leafD: '#5f8a5c', leafL: '#a7c274', olive: '#8b9a55',
  teal: '#5f9e9b', tealD: '#3f7a7c', sky: '#a9cbd4', blue: '#6d95b5', navy: '#3d5475', lilac: '#b7a9c9',
  wood: '#b98555', woodD: '#8a5d3e', woodL: '#d8ab78', steel: '#c3ccce', steelD: '#8c989e', grey: '#a5a3a0',
  glass: '#b5d0d3', glassD: '#8db1ba', road: '#958f8f', walk: '#dccdb4', walk2: '#cfbfa6', grass: '#a5bd7c', soil: '#a77f5b',
};

// ---------------------------------------------------------------- 紙片 shader
const VERT_HEAD = `
attribute vec4 aEdge; attribute vec2 aUv; attribute vec3 aPG;
varying vec4 vEdge; varying vec2 vUvM; varying vec3 vPG; varying vec3 vW; varying vec3 vNw;
uniform float uT;
`;
const FRAG_HEAD = `
varying vec4 vEdge; varying vec2 vUvM; varying vec3 vPG; varying vec3 vW; varying vec3 vNw;
uniform float uT, uGlow, uLampI, uCloud, uDim, uSI, uNap; uniform vec3 uWarm; uniform vec4 uL[LAMPS], uS[5];
WIN_ON
float h21(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float ln(float x,float w){ float d=abs(fract(x-.5)-.5); float fw=fwidth(x)+1e-5; return (1.-smoothstep(w,w+fw,d))*clamp(w*2.5/fw,0.,1.); }
vec3 paper(vec3 c){
  int p=int(vPG.x+.5); vec2 u=vUvM; float fade=1.-smoothstep(.02,.07,fwidth(u.x)+fwidth(u.y));
  if(p==1){ float g=max(ln(u.x/.30,.05),ln(u.y/.15,.08)); vec2 id=floor(vec2(u.x/.30,u.y/.15)); c*=1.+(h21(id)-.5)*.09*fade; c=mix(c,c*.86+.04,g*.7); }
  else if(p==2){ float r=floor(u.y/.17); float g=max(ln(u.x/.42+mod(r,2.)*.5,.04),ln(u.y/.17,.08)); vec2 id=vec2(floor(u.x/.42+mod(r,2.)*.5+.5),r); c*=1.+(h21(id)-.5)*.2*fade; c=mix(c,vec3(.80,.62,.48),g*.55); }
  else if(p==3){ float r=floor(u.y/.24); float g=max(ln(u.y/.24,.035),ln(u.x/1.7+h21(vec2(r,3.)),.006)); c*=1.+(h21(vec2(r,floor(u.x/1.7+h21(vec2(r,3.))+.5)))-.5)*.14; c*=1.-g*.24; c*=1.+(vn(vec2(u.x*1.5,u.y*26.))-.5)*.07*fade; }
  else if(p==4){ float g=max(ln(u.x/.62,.018),ln(u.y/.62,.018)); vec2 id=floor(u/.62+.5); c*=1.+(h21(id)-.5)*.06; c*=1.-g*.16; }
  else if(p==5){ float s=fract(u.x/.22); float fw=fwidth(u.x/.22); c*=1.+(smoothstep(.45,.55,s)-.5)*.16*(1.-smoothstep(.3,.9,fw)); }
  else if(p==6){ float r=u.y/.30; float ri=floor(r); float x=u.x/.26+mod(ri,2.)*.5; float f=fract(r); float sc=abs(fract(x)-.5)*2.; float lip=smoothstep(.0,.10+.22*(1.-sc*sc),f);
    c*=mix(.80,1.04,lip); c*=1.+(h21(vec2(floor(x),ri))-.5)*.14; }
  else if(p==7){ float n=vn(vW.xz*.55); c*=1.+(n-.5)*.16; vec2 q=vW.xz*2.6; vec2 id=floor(q); vec2 f=fract(q)-.5; vec2 o=(vec2(h21(id),h21(id+7.))-.5)*.6; float k=h21(id+3.);
    vec2 e=f-o; float bl=(1.-smoothstep(.03,.05,abs(e.x+e.y*.25)))*step(abs(e.y),.14); c*=1.+bl*(k>.5?.13:-.11)*step(.45,h21(id+11.)); }
  else if(p==8){ c*=1.+(vn(vW.xz*.7)-.5)*.10+(h21(floor(vW.xz*34.))-.5)*.07*fade; }
  else if(p==9){ vec2 q=vW.xz*9.; vec2 id=floor(q); float k=h21(id); float d=length(fract(q)-.5-(vec2(h21(id+1.),h21(id+2.))-.5)*.5); float s=(1.-smoothstep(.10,.2,d))*fade; c=mix(c,k<.33?c*.80:(k<.66?vec3(.95,.92,.85):vec3(.78,.55,.42)),s*.45); float g=max(ln(vW.x/1.5,.007),ln(vW.z/1.5,.007)); c*=1.-g*.16; }
  else if(p==10){ float r=floor(vW.z/.5); float g=max(ln(vW.x/.8+mod(r,2.)*.5,.018),ln(vW.z/.5,.028)); c*=1.+(h21(vec2(floor(vW.x/.8+mod(r,2.)*.5+.5),floor(vW.z/.5+.5)))-.5)*.08; c*=1.-g*.13; }
  // 紙纖維
  vec2 gp=u*1.0+floor(vW.xz*.1); c*=1.+(vn(gp*vec2(38.,9.))-.5)*.05*fade+(vn(gp*3.1)-.5)*.045;
  // 紙板切邊
  float d=min(min(vEdge.x,vEdge.y),min(vEdge.z,vEdge.w)); float fw=max(fwidth(d),1e-5);
  float e=(1.-smoothstep(.013,.013+fw*1.3,d))*clamp(.035/fw,0.,1.);
  c=mix(c,mix(c*1.12+.05,vec3(1.,.965,.90),.55),e*.72*vPG.z);
  // 牆腳微暗
  if(abs(vNw.y)<.5) c*=mix(.80,1.,smoothstep(-.1,.95,vW.y));
  return c; }
`;

// 主角被建築、樹擋住時，把擋在鏡頭與主角之間的紙片挖成柔邊的洞
const HERO = { value: null }, FOOT = { value: null };
const CUT_HEAD = 'uniform vec4 uHero; uniform vec2 uFoot;\n';
const CUT = `
  if(uHero.w>0. && vW.y>.45){ vec3 ca=uHero.xyz-cameraPosition; float cl=length(ca); ca/=cl; vec3 cq=vW-cameraPosition; float ct=dot(cq,ca);
    if(ct<cl-.9){ float cd=length(cq-ca*ct)*cl/ct; float ck=smoothstep(uHero.w*.62,uHero.w,cd);
      if(ck<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))) discard; } }
  // 鏡頭前那排房子只會露出一大片屋頂：越靠近畫面下緣越淡，讓出街道
  if(uFoot.y>0. && vW.y>.5 && vW.z>uHero.z+2.6){ float fk=smoothstep(uFoot.x,uFoot.y,gl_FragCoord.y);
    if(fk<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))) discard; }
`;
// 暫時疏散的那幾棟，窗戶都是暗的
const WIN_ON = `bool napAt(vec3 w,out float sch){ sch=uNap>.5&&w.x<-11.9&&w.x>-23.&&w.z<-8.?1.:0.; return uNap>.5&&((w.x>-10.8&&w.x<-2.9&&w.z<-8.2&&w.z>-17.2)||(w.x>-10.9&&w.x<-3.7&&w.z>1.2&&w.z<6.6)); }`;
function cutaway(m) { // 給沒有走紙片 shader 的材質（招牌文字）
  m.onBeforeCompile = (s) => {
    s.uniforms.uHero = HERO; s.uniforms.uFoot = FOOT;
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vW;\n' + CUT_HEAD + s.fragmentShader.replace('#include <color_fragment>', CUT + '#include <color_fragment>');
  };
  m.customProgramCacheKey = () => 'cut-text';
}

function makePaper(THREE, U, { side, sway = 0 } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: side ?? THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uHero: HERO, uFoot: FOOT });
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      ${sway ? `float sw=max(0.,position.y-.9)*${sway.toFixed(3)}; transformed.x+=sin(uT*1.3+position.x*.7+position.z*.5)*sw; transformed.z+=cos(uT*1.05+position.x*.4+position.z*.9)*sw*.6;` : ''}
      vEdge=aEdge; vUvM=aUv; vPG=aPG; vW=(modelMatrix*vec4(transformed,1.)).xyz; vNw=mat3(modelMatrix)*normal;`);
    s.fragmentShader = CUT_HEAD + FRAG_HEAD.replace('LAMPS', String(U.uL.value.length)).replace('WIN_ON', WIN_ON) + s.fragmentShader
      .replace('#include <color_fragment>', CUT + `#include <color_fragment>
        diffuseColor.rgb=paper(diffuseColor.rgb);
        diffuseColor.rgb*=1.-uCloud*smoothstep(.52,.72,vn(vW.xz*.085+vec2(uT*.035,uT*.012)))*.8; diffuseColor.rgb*=uDim;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float gl=vPG.y*uGlow;
        float sch; bool nap=napAt(vW,sch);
        if(nap) gl=0.;
        totalEmissiveRadiance+=uWarm*gl;
        if(uSI>.001){ vec3 sum=vec3(0.); vec3 N=normalize(vNw);
          for(int i=0;i<5;i++){ if(uS[i].w<.1) continue; vec3 L=uS[i].xyz-vW; float dd=length(L); float a=max(0.,1.-dd/uS[i].w); sum+=a*a*(max(dot(N,L/dd),0.)*.8+.2); }
          totalEmissiveRadiance+=diffuseColor.rgb*uWarm*sum*uSI; }
        if(uLampI>.001){ vec3 sum=vec3(0.); vec3 N=normalize(vNw);
          for(int i=0;i<${U.uL.value.length};i++){ vec3 L=uL[i].xyz-vW; float dd=length(L); float a=max(0.,1.-dd/uL[i].w); sum+=a*a*(max(dot(N,L/dd),0.)*.85+.15); }
          totalEmissiveRadiance+=diffuseColor.rgb*uWarm*sum*uLampI*(nap?.25:1.); }`);
  };
  m.customProgramCacheKey = () => `paper-${sway}-${U.uL.value.length}`;
  return m;
}

// ---------------------------------------------------------------- 文字貼圖集
class Atlas {
  constructor(size) {
    this.size = size;
    this.cv = document.createElement('canvas'); this.cv.width = this.cv.height = size;
    this.g = this.cv.getContext('2d'); this.g.fillStyle = '#f7efdf'; this.g.fillRect(0, 0, size, size);
    this.x = 4; this.y = 4; this.row = 0;
  }
  add(w, h, draw) {
    w = Math.ceil(w); h = Math.ceil(h);
    if (this.x + w + 6 > this.size) { this.x = 4; this.y += this.row + 6; this.row = 0; }
    if (this.y + h + 4 > this.size) { console.warn('world atlas full'); this.y = 4; }
    const { x, y, g } = this; g.save(); g.beginPath(); g.rect(x - 2, y - 2, w + 4, h + 4); g.clip(); g.translate(x, y); draw(g, w, h); g.restore();
    this.x += w + 6; this.row = Math.max(this.row, h);
    const S = this.size; return [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
  }
}
function txt(g, s, x, y, px, color, weight = 700, maxW) {
  g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y + px * 0.04, maxW);
}
function plate(g, w, h, bg, bd, lw = 0) { g.fillStyle = bg; g.fillRect(-3, -3, w + 6, h + 6); if (lw) { g.strokeStyle = bd; g.lineWidth = lw; g.strokeRect(lw * 1.4, lw * 1.4, w - lw * 2.8, h - lw * 2.8); } }

// 這幾組東西出現時才會擋路
const DYN = new Set(['closed', 'truck', 'scoot', 'scootAside', 'hold', 'bus', 'gap', 'table', 'mat0', 'fold', 'pigeon', 'wheelT', 'wheelS']);

const familyArt = (g, W, H) => { plate(g, W, H, '#fbefd8'); [['#3d5475', .2, 1], ['#dd7d62', .4, .95], ['#6d95b5', .62, .82], ['#f2c95a', .8, .62]].forEach(([c, x, k]) => { g.fillStyle = c; g.fillRect(W * (x - .08), H * (1 - .5 * k), W * .16, H); g.fillStyle = '#f0c9a4'; g.beginPath(); g.arc(W * x, H * (1 - .5 * k) - H * .1, H * .115, 0, TAU); g.fill(); g.fillStyle = '#4a4550'; g.beginPath(); g.arc(W * x, H * (1 - .5 * k) - H * .13, H * .115, PI, 0); g.fill(); }); };
// 家裡那台收音機：第六天帶去體育館的也是它
const radioArt = (b) => { b.box(0, 0, 0, .56, .34, .2, '#c8604c'); b.card(-.12, .06, .103, .25, .22, '#7b4238', {}); for (let i = 0; i < 4; i++) b.card(-.12, .09 + i * .045, .106, .22, .014, C.apricot, { edge: 0 }); b.card(.15, .19, .103, .19, .09, C.cream, { glow: .8 }); b.cyl(.15, .1, .1, .045, .045, .001, 6, C.paper); b.at(.15, .11, .1, 0, () => b.cyl(0, 0, 0, .05, .045, .04, 7, C.paper), 1, PI / 2); b.rod([.24, .34, 0], [.52, .84, -.04], .009, C.steelD); b.rod([-.2, .34, 0], [-.2, .42, 0], .015, C.ink); b.rod([.2, .34, 0], [.2, .42, 0], .015, C.ink); b.rod([-.2, .42, 0], [.2, .42, 0], .018, C.ink); };

// ---------------------------------------------------------------- 紙片組裝器
class Builder {
  constructor(THREE, id, atlasSize, seed) {
    this.T = THREE; this.id = id; this.R = rng(seed); this.layers = {}; this.m = new THREE.Matrix4(); this.stack = [];
    this.atlas = new Atlas(atlasSize); this.blocks = []; this.rounds = []; this.colors = new Map(); this.lamps = [];
    this._v = new THREE.Vector3(); this.jit = 0.035; this.wseed = 0;
  }
  r(a = 1, b) { return b === undefined ? this.R() * a : a + this.R() * (b - a); }
  pick(a) { return a[Math.floor(this.R() * a.length)]; }
  col(c) { if (c.isColor) return c; let k = this.colors.get(c); if (!k) { k = new this.T.Color(c); this.colors.set(c, k); } return k; }
  at(x, y, z, ry, fn, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.m); const T = this.T, q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
    const S = typeof s === 'number' ? new T.Vector3(s, s, s) : new T.Vector3(...s);
    this.m = this.m.clone().multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), q, S)); fn(this); this.m = this.stack.pop(); return this;
  }
  // 後來加的東西用自己的亂數，原本的街景一片葉子都不會變
  side(seed, fn) { const old = this.R; this.R = rng(seed); fn(this); this.R = old; return this; }
  // 標了名字的零件自成一組，之後可以整組出現或收起來
  tagged(tag, fn) { const old = this.tag; this.tag = tag; fn(this); this.tag = old; return this; }
  layer(n) { if (this.tag) n += '@' + this.tag; return this.layers[n] ||= { p: [], n: [], c: [], e: [], u: [], g: [], i: [], t: [], count: 0 }; }
  pt(p) { const v = this._v.set(p[0], p[1], p[2]).applyMatrix4(this.m); return [v.x, v.y, v.z]; }
  // pts 逆時針（從外面看），o: edge/pat/glow/layer/flat
  face(pts, color, o = {}) {
    const P = pts.map((p) => this.pt(p)), L = this.layer(o.layer || 'paper'), n = P.length;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const nl = Math.hypot(nx, ny, nz); if (nl < 1e-9) return; nx /= nl; ny /= nl; nz /= nl;
    let ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2]; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const c = this.col(color), j = 1 + (this.R() - 0.5) * 2 * (o.jit ?? this.jit), noEdge = o.edge === 0;
    const uv = P.map((p) => { const a = p[0] - P[0][0], b = p[1] - P[0][1], d = p[2] - P[0][2]; return [a * ux + b * uy + d * uz, a * vx + b * vy + d * vz]; });
    const push = (p, q, ed) => { L.p.push(p[0], p[1], p[2]); L.n.push(nx, ny, nz); L.c.push(c.r * j, c.g * j, c.b * j); L.u.push(q[0], q[1]); L.e.push(...ed); L.g.push((o.pat || 0) + (this.wseed || 0) * .4, o.glow || 0, o.edge ?? 1); return L.count++; };
    const dist = (q, i) => { const a = uv[i], b = uv[(i + 1) % n]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l; };
    if (n <= 4) {
      const id = P.map((p, k) => { const e = [9, 9, 9, 9]; if (!noEdge) for (let i = 0; i < n; i++) e[i] = dist(uv[k], i); return push(p, uv[k], e); });
      L.i.push(id[0], id[1], id[2]); if (n === 4) L.i.push(id[0], id[2], id[3]);
    } else {
      const cp = [0, 0, 0], cu = [0, 0]; P.forEach((p, k) => { cp[0] += p[0] / n; cp[1] += p[1] / n; cp[2] += p[2] / n; cu[0] += uv[k][0] / n; cu[1] += uv[k][1] / n; });
      for (let i = 0; i < n; i++) { const k = (i + 1) % n, f = noEdge ? 9 : 0; const a = push(P[i], uv[i], [f, 9, 9, 9]), b = push(P[k], uv[k], [f, 9, 9, 9]), m = push(cp, cu, [noEdge ? 9 : dist(cu, i), 9, 9, 9]); L.i.push(a, b, m); }
    }
  }
  // 正面朝 +z 的紙片（中心 x、底 y）
  card(x, y, z, w, h, color, o) { const a = x - w / 2, b = x + w / 2; this.face([[a, y, z], [b, y, z], [b, y + h, z], [a, y + h, z]], color, o); }
  // 平放地面的紙片
  flat(x, z, w, d, y, color, o) { const a = x - w / 2, b = x + w / 2, n = z - d / 2, s = z + d / 2; this.face([[a, y, s], [b, y, s], [b, y, n], [a, y, n]], color, o); }
  box(x, y, z, w, h, d, color, o = {}) {
    const a = x - w / 2, b = x + w / 2, n = z - d / 2, s = z + d / 2, t = y + h, skip = o.skip || '';
    const side = o.side || color, top = o.top || color, fo = o.topPat !== undefined ? { ...o, pat: o.topPat } : (o.pat && o.pat !== PAT.plank ? { ...o, pat: 0 } : o);
    this.face([[a, y, s], [b, y, s], [b, t, s], [a, t, s]], o.front || color, o);
    if (!skip.includes('n')) this.face([[b, y, n], [a, y, n], [a, t, n], [b, t, n]], side, o);
    if (!skip.includes('e')) this.face([[b, y, s], [b, y, n], [b, t, n], [b, t, s]], side, o);
    if (!skip.includes('w')) this.face([[a, y, n], [a, y, s], [a, t, s], [a, t, n]], side, o);
    if (!skip.includes('t')) this.face([[a, t, s], [b, t, s], [b, t, n], [a, t, n]], top, fo);
    if (o.bottom) this.face([[a, y, n], [b, y, n], [b, y, s], [a, y, s]], side, { ...o, pat: 0 });
  }
  cyl(x, y, z, r0, r1, h, n, color, o = {}) {
    const ring = (r, yy) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + (o.rot || 0); return [x + Math.sin(a) * r, yy, z + Math.cos(a) * r]; });
    const A = ring(r0, y), B = ring(r1, y + h);
    for (let i = 0; i < n; i++) { const k = (i + 1) % n; if (r1 < 1e-4) this.face([A[i], A[k], B[i]], color, o); else if (r0 < 1e-4) this.face([A[i], B[k], B[i]], color, o); else this.face([A[i], A[k], B[k], B[i]], color, o); }
    if (r1 > 1e-4 && !o.open) this.face(B, o.top || color, { ...o, pat: 0 });
    if (o.bottom) this.face(A.slice().reverse(), color, o);
  }
  rod(p, q, r, color, o = {}) { // 細紙條
    const T = this.T, a = new T.Vector3(...p), b = new T.Vector3(...q), d = b.clone().sub(a), l = d.length();
    const qn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    this.stack.push(this.m); this.m = this.m.clone().multiply(new T.Matrix4().compose(a, qn, new T.Vector3(1, 1, 1)));
    this.cyl(0, 0, 0, r, r, l, o.n || 4, color, { edge: 0, open: !o.cap, ...o }); this.m = this.stack.pop();
  }
  // 側面輪廓 (z,y) 沿 x 拉伸；凸多邊形，逆時針（從 +x 側看 z 向左為負→右為正時順序由程式校正）
  prism(prof, x, w, color, o = {}) {
    let ar = 0; for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length]; ar += a[0] * b[1] - b[0] * a[1]; }
    const p = ar > 0 ? prof : prof.slice().reverse(), a = x - w / 2, b = x + w / 2, n = p.length;
    this.face(p.map(([z, y]) => [a, y, z]), o.side || color, { ...o, pat: o.sidePat ?? 0 });
    this.face(p.slice().reverse().map(([z, y]) => [b, y, z]), o.side || color, { ...o, pat: o.sidePat ?? 0 });
    for (let i = 0; i < n; i++) { const q = p[i], r = p[(i + 1) % n]; if (o.skipFlat && Math.abs(q[1] - r[1]) < 1e-4) continue; this.face([[a, q[1], q[0]], [b, q[1], q[0]], [b, r[1], r[0]], [a, r[1], r[0]]], color, o); }
  }
  // 摺紙球
  ball(x, y, z, r, color, o = {}) {
    this._ico ||= [1, 0].map((d) => { const g = new this.T.IcosahedronGeometry(1, d).getAttribute('position'); const a = []; for (let i = 0; i < g.count; i += 3) a.push([0, 1, 2].map((k) => [g.getX(i + k), g.getY(i + k), g.getZ(i + k)])); return a; });
    const f = this._ico[o.low ? 1 : 0], sy = o.sy || 1, seed = this.r(100), w = o.wob ?? 0.14;
    const J = (p) => { const k = 1 + Math.sin(p[0] * 5.1 + seed) * Math.cos(p[1] * 4.3 + seed * 1.7 + p[2] * 3.9) * w; return [x + p[0] * r * k, y + p[1] * r * k * sy, z + p[2] * r * k]; };
    for (const t of f) { if (o.dome && t[0][1] + t[1][1] + t[2][1] < -1.3) continue; this.face(t.map(J), color, { jit: 0.085, edge: o.low ? 0.35 : 0.3, ...o }); }
  }
  // 文字／圖樣貼片
  sign(x, y, z, w, h, draw, o = {}) {
    const d = o.ppm || 110, uv = this.atlas.add(w * d, h * d, draw), L = this.layer(o.layer || (o.glow ? 'textGlow' : 'text')), a = x - w / 2, b = x + w / 2;
    const q = o.ground ? [[a, y, z + h / 2], [b, y, z + h / 2], [b, y, z - h / 2], [a, y, z - h / 2]] : [[a, y, z], [b, y, z], [b, y + h, z], [a, y + h, z]];
    const P = q.map((p) => this.pt(p)), T = this.T, n = new T.Vector3(...P[1]).sub(new T.Vector3(...P[0])).cross(new T.Vector3(...P[3]).sub(new T.Vector3(...P[0]))).normalize();
    const U = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], s = L.count;
    P.forEach((p, i) => { L.p.push(...p); L.n.push(n.x, n.y, n.z); L.t.push(...U[i]); L.count++; }); L.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  // 九宮格柔邊影子
  soft(x, z, w, d, s = 0.5, alpha = 0.32, y = 0.006, layer = 'shade', color) {
    const L = this.layer(layer), xs = [x - w / 2 - s, x - w / 2 + s * .3, x + w / 2 - s * .3, x + w / 2 + s], zs = [z - d / 2 - s, z - d / 2 + s * .3, z + d / 2 - s * .3, z + d / 2 + s], b = L.count, c = color || [0.16, 0.12, 0.2];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const p = this.pt([xs[i], y, zs[j]]); L.p.push(...p); const k = (i === 0 || i === 3 || j === 0 || j === 3) ? 0 : alpha; L.c.push(c[0], c[1], c[2], k); L.count++; }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const q = b + j * 4 + i; if ((i === 2 && j === 0) || (i === 0 && j === 2)) L.i.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); else L.i.push(q, q + 4, q + 5, q, q + 5, q + 1); }
  }
  // 陽光斜照在地上的光斑
  beam(pts, a) { const L = this.layer('beam'), b = L.count; pts.forEach((p, i) => { L.p.push(...this.pt(p)); L.c.push(1, 1, 1, Array.isArray(a) ? a[i] : a); L.count++; }); L.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  block(x, z, w, d) { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => this.pt([x + i * w / 2, 0, z + j * d / 2])); const r = [Math.min(...c.map((p) => p[0])), Math.max(...c.map((p) => p[0])), Math.min(...c.map((p) => p[2])), Math.max(...c.map((p) => p[2]))]; if (DYN.has(this.tag)) r.tag = this.tag; this.blocks.push(r); }
  round(x, z, r) { const p = this.pt([x, 0, z]); this.rounds.push([p[0], p[2], r]); }
  lamp(x, y, z, r) { const p = this.pt([x, y, z]); this.lamps.push([p[0], p[1], p[2], r]); }

  // 矮台、墊子、地墊有多高：每 10 公分記一格，人站上去鞋子才不會陷進去
  steps() {
    const S = .1, H = new Map();
    for (const [full, L] of Object.entries(this.layers)) {
      const [n, tag] = full.split('@'); if ((n !== 'paper' && n !== 'ground') || (tag && !['beds', 'mats', 'mat0', 'stop'].includes(tag))) continue;
      for (let i = 0; i < L.i.length; i += 3) {
        const [a, b, c] = [L.i[i] * 3, L.i[i + 1] * 3, L.i[i + 2] * 3], P = L.p, top = Math.max(P[a + 1], P[b + 1], P[c + 1]);
        if (top < .015 || top > .13 || L.n[a + 1] < .9) continue;
        const e = (p, q, x, z) => (P[q + 2] - P[p + 2]) * (x - P[p]) - (P[q] - P[p]) * (z - P[p + 2]), X = [P[a], P[b], P[c]], Z = [P[a + 2], P[b + 2], P[c + 2]];
        for (let x = Math.ceil(Math.min(...X) / S); x * S <= Math.max(...X); x++) for (let z = Math.ceil(Math.min(...Z) / S); z * S <= Math.max(...Z); z++) {
          if (e(a, b, x * S, z * S) < 0 || e(b, c, x * S, z * S) < 0 || e(c, a, x * S, z * S) < 0) continue;
          const k = x * 1000 + z; if (!H.has(k)) H.set(k, []); H.get(k).push([top, tag]);
        }
      }
    }
    return (x, z, shown) => { let y = 0; for (const [h, t] of H.get(Math.round(x / S) * 1000 + Math.round(z / S)) || []) if (h > y && (!t || shown[t])) y = h; return y; };
  }
  build(group, U) {
    const T = this.T, F = (a, n) => new T.BufferAttribute(new Float32Array(a), n), out = {};
    const tex = new T.CanvasTexture(this.atlas.cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    for (const [full, L] of Object.entries(this.layers)) {
      const name = full.split('@')[0];
      const g = new T.BufferGeometry(); g.setAttribute('position', F(L.p, 3)); g.setIndex(L.count > 65535 ? new T.BufferAttribute(new Uint32Array(L.i), 1) : new T.BufferAttribute(new Uint16Array(L.i), 1));
      let mat;
      if (name === 'shade' || name === 'beam' || name === 'halo') {
        g.setAttribute('color', F(L.c, 4)); mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...(name !== 'shade' ? { blending: T.AdditiveBlending } : {}), ...(name === 'halo' ? { side: T.DoubleSide } : {}) });
      } else if (name === 'lume' || name === 'busGlass') { // 不受天色影響的紙：點著的燈、亮著的車窗
        g.setAttribute('color', F(L.c, 3)); mat = new T.MeshBasicMaterial({ vertexColors: true }); if (name === 'busGlass') mat.color.set('#ffe0a0');
      } else if (name.startsWith('text')) {
        g.setAttribute('normal', F(L.n, 3)); g.setAttribute('uv', F(L.t, 2)); mat = new T.MeshLambertMaterial({ map: tex, alphaTest: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        cutaway(mat); if (name.startsWith('textGlow')) { mat.emissive = new T.Color(1, 1, 1); mat.emissiveMap = tex; mat.emissiveIntensity = 0; }
      } else {
        g.setAttribute('normal', F(L.n, 3)); g.setAttribute('color', F(L.c, 3)); g.setAttribute('aEdge', F(L.e, 4)); g.setAttribute('aUv', F(L.u, 2)); g.setAttribute('aPG', F(L.g, 3));
        mat = makePaper(T, U, name === 'leaf' ? { side: T.DoubleSide, sway: 0.022 } : name === 'thin' ? { side: T.DoubleSide } : {});
      }
      const me = new T.Mesh(g, mat); me.name = `${this.id}-${full}`; me.matrixAutoUpdate = false;
      const solid = !(name === 'shade' || name === 'beam' || name === 'halo' || name === 'lume' || name === 'busGlass' || name.startsWith('text')); me.castShadow = solid && name !== 'ground'; me.receiveShadow = solid || name.startsWith('text');
      me.renderOrder = name === 'shade' ? 1 : name === 'beam' || name === 'halo' ? 2 : 0; group.add(me); out[full] = me; this.layers[full] = null;
    }
    return out;
  }
}

// ---------------------------------------------------------------- 通用零件（正面 +z，牆面在 z=0）
function windowPane(b, x, y, w, h, o = {}) {
  const fr = o.frame || C.white, lit = o.lit ?? (b.r() < 0.62 ? b.r(0.45, 0.95) : 0), z = 0.07;
  b.box(x, y - 0.06, 0.03, w + 0.16, h + 0.12, 0.08, fr, { skip: 'n' });
  b.wn = (b.wn || 0) + 1; b.wseed = .06 + (b.wn * .618034 % 1) * .88;
  b.card(x, y, z + 0.004, w, h, o.glass || (lit ? C.glass : C.glassD), { glow: lit, edge: 0 });
  if (o.curtain !== false && b.r() < 0.6) { const cw = w * b.r(0.18, 0.34), cc = b.pick([C.cream, C.pink, C.sky, C.apricot, C.paper]); b.card(x - w / 2 + cw / 2, y, z + 0.008, cw, h, cc, { glow: lit * 0.55, pat: PAT.tin }); if (b.r() < 0.6) b.card(x + w / 2 - cw / 2, y, z + 0.008, cw, h, cc, { glow: lit * 0.55, pat: PAT.tin }); }
  const a = x - w / 2; b.face([[a + w * .56, y, z + .012], [a + w * .7, y, z + .012], [a + w * .92, y + h, z + .012], [a + w * .78, y + h, z + .012]], '#d9e8e6', { edge: 0, glow: lit * .9 }); b.wseed = 0;
  b.card(x, y, z + 0.018, 0.05, h, fr, { edge: 0 }); if (h > 1.1) b.card(x, y + h * 0.68, z + 0.018, w, 0.045, fr, { edge: 0 });
  b.box(x, y - 0.13, 0.11, w + 0.26, 0.07, 0.24, o.sill || fr, { skip: 'n' });
  if (o.awning) awning(b, x, y + h + 0.1, w + 0.4, 0.5, 0.22, o.awning);
  if (o.grille) { // 老公寓的外推花台窗
    const gz = 0.4, gc = o.grille, n = Math.max(4, Math.round(w / 0.22));
    b.box(x, y - 0.14, gz / 2 + 0.02, w + 0.2, 0.05, gz, gc, { skip: 'n', bottom: true }); b.box(x, y + h * 0.62, gz / 2 + 0.02, w + 0.2, 0.03, gz, gc, { skip: 'nt', edge: 0, layer: 'thin' });
    for (let i = 0; i <= n; i++) b.box(x - w / 2 - 0.08 + (w + 0.16) * i / n, y - 0.1, gz, 0.025, h * 0.72, 0.025, gc, { edge: 0, skip: 'nt' });
    b.box(x, y + h * 0.3, gz, w + 0.18, 0.025, 0.025, gc, { edge: 0, skip: 'n' });
    const k = Math.round(b.r(1, 3)); for (let i = 0; i < k; i++) pot(b, x - w * 0.35 + b.r(w * 0.7), y - 0.09, 0.22, 0.55);
  }
  if (o.box) { b.box(x, y - 0.3, 0.2, w * 0.92, 0.2, 0.24, o.box); for (let i = 0; i < w * 5; i++) b.ball(x - w * 0.42 + b.r(w * 0.84), y - 0.08, 0.2 + b.r(-.06, .06), b.r(0.07, 0.12), b.pick([C.leaf, C.leafL, C.coral, C.yellow, C.pink]), { low: true, layer: 'leaf' }); }
}
function awning(b, x, y, w, d, drop, c, c2) { // 摺紙雨遮
  const n = c2 ? Math.round(w / 0.42) : 1, s = w / n;
  for (let i = 0; i < n; i++) { const a = x - w / 2 + s * i, e = a + s, cc = c2 && i % 2 ? c2 : c;
    b.face([[a, y - drop, d], [e, y - drop, d], [e, y, 0], [a, y, 0]], cc, { layer: 'thin', pat: c2 ? 0 : PAT.tin });
    if (c2) b.face([[a, y - drop, d], [a + s * .15, y - drop - .17, d + .01], [e - s * .15, y - drop - .17, d + .01], [e, y - drop, d]], cc, { layer: 'thin' }); else b.box(x, y - drop - .06, d, w, .07, .02, c, { skip: 'n' }); }
}
function aircon(b, x, y, z = 0) {
  b.box(x, y, z + 0.2, 0.62, 0.44, 0.32, C.white); b.at(x - 0.09, y + 0.22, z + 0.365, 0, () => { const r = 0.16; b.face(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }), C.steelD, { edge: 0 }); b.card(0, -0.15, 0.004, 0.02, 0.3, C.steel, { edge: 0 }); b.card(0, -0.01, 0.004, 0.3, 0.02, C.steel, { edge: 0 }); });
  b.box(x, y - 0.05, z + 0.2, 0.7, 0.04, 0.4, C.steelD, { edge: 0 });
}
function pot(b, x, y, z, s = 1, kind) {
  const k = kind ?? Math.floor(b.r(5)), c = b.pick([C.coral, C.brick, C.paper, C.teal, C.mustard, C.kraft]);
  b.at(x, y, z, b.r(TAU), () => {
    b.cyl(0, 0, 0, 0.13, 0.19, 0.28, 6, c, { top: C.soil }); b.cyl(0, 0.25, 0, 0.21, 0.21, 0.05, 6, c, { top: C.soil });
    if (k === 0) b.ball(0, 0.5, 0, 0.26, C.leaf, { layer: 'leaf' });
    else if (k === 1) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, l = b.r(.38, .55); b.face([[0, .28, 0], [Math.cos(a) * l * .5 - Math.sin(a) * .07, .28 + l * .75, Math.sin(a) * l * .5 + Math.cos(a) * .07], [Math.cos(a) * l, .28 + l * .8, Math.sin(a) * l], [Math.cos(a) * l * .5 + Math.sin(a) * .07, .28 + l * .75, Math.sin(a) * l * .5 - Math.cos(a) * .07]], b.pick([C.leaf, C.leafD, C.leafL]), { layer: 'leaf' }); }
    else if (k === 2) { b.ball(0, 0.42, 0, 0.22, C.leafD, { layer: 'leaf', low: true }); for (let i = 0; i < 6; i++) b.ball(b.r(-.2, .2), b.r(.5, .64), b.r(-.2, .2), .065, b.pick([C.coral, C.pink, C.yellow, C.white]), { low: true, layer: 'leaf' }); }
    else if (k === 3) { b.cyl(0, .28, 0, .09, .07, .36, 5, C.leafD, { layer: 'leaf' }); b.cyl(.09, .42, 0, .05, .04, .2, 5, C.leaf, { layer: 'leaf' }); b.ball(0, .68, 0, .06, C.coral, { low: true, layer: 'leaf' }); }
    else for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, l = .16; b.face([[Math.cos(a) * .03, .28, Math.sin(a) * .03], [Math.cos(a + .5) * l, .5, Math.sin(a + .5) * l], [Math.cos(a) * l * 1.3, b.r(.7, .95), Math.sin(a) * l * 1.3]], i % 2 ? C.sage : C.leaf, { layer: 'leaf' }); }
  }, s);
}
function tree(b, x, z, s = 1, kind = 0, cols = [C.leaf, C.leafL, C.leafD]) {
  b.soft(x, z, 0.5 * s, 0.5 * s, 0.6 * s, 0.35); b.round(x, z, 0.3 * s);
  b.at(x, 0, z, b.r(TAU), () => {
    if (kind === 0) { // 摺紙圓樹
      b.cyl(0, 0, 0, .2, .12, 1.7, 5, C.woodD); b.rod([0, 1.3, 0], [.55, 2.1, .1], .06, C.woodD); b.rod([0, 1.2, 0], [-.5, 2.0, -.15], .06, C.woodD);
      b.ball(0, 2.75, 0, 1.02, cols[0], { layer: 'leaf' }); b.ball(.75, 2.25, .2, .68, cols[1], { layer: 'leaf' }); b.ball(-.72, 2.2, -.12, .72, cols[2], { layer: 'leaf' }); b.ball(.05, 2.15, .66, .55, cols[1], { layer: 'leaf' });
    } else if (kind === 1) { // 一層一層的欖仁樹
      b.cyl(0, 0, 0, .15, .06, 4.0, 5, '#a08468'); for (let i = 0; i < 4; i++) { const r = [1.35, 1.1, .8, .45][i], y = 1.75 + i * .66; b.cyl(0, y, 0, r, r * .5, .3, 7, cols[i % 3], { layer: 'leaf', rot: i * .4, bottom: true, jit: .06 }); b.cyl(0, y - .12, 0, r * .4, r, .12, 7, cols[2], { layer: 'leaf', rot: i * .4, open: true }); }
    } else { // 尖塔柏
      b.cyl(0, 0, 0, .1, .08, .5, 5, C.woodD); for (let i = 0; i < 4; i++) b.cyl(0, .35 + i * .55, 0, .58 - i * .12, .12 - i * .03, .85, 6, cols[i % 3], { layer: 'leaf', rot: i * .5, bottom: true });
    }
  }, s);
}
function bush(b, x, z, w = 1, c = C.leaf) { const n = Math.max(2, Math.round(w / .42)); for (let i = 0; i < n; i++) b.ball(x - w / 2 + w * (i + .5) / n, .2, z + b.r(-.05, .05), b.r(.27, .36), i % 3 === 1 ? C.leafL : c, { layer: 'leaf', low: n > 5, sy: .95, dome: 1 }); }
function scooter(b, x, z, ry, c = C.coral) {
  b.soft(x, z, .5, .9, .28, .34);
  b.at(x, 0, z, ry, () => { // 車頭朝 +z
    for (const w of [-.56, .56]) { b.at(0, .23, w, 0, () => b.cyl(0, -.06, 0, .23, .23, .12, 9, C.ink, { top: C.steel, bottom: true, edge: 0 }), 1, 0, PI / 2); }
    b.prism([[-.8, .42], [-.18, .3], [-.12, .66], [-.3, .74], [-.82, .72]], 0, .3, c); b.prism([[-.2, .22], [.36, .22], [.36, .32], [-.2, .32]], 0, .32, C.ink);
    b.prism([[.3, .24], [.44, .24], [.56, .95], [.44, .98]], 0, .34, c); b.prism([[.46, .36], [.78, .42], [.74, .52], [.48, .52]], 0, .2, c);
    b.prism([[-.84, .73], [-.1, .7], [-.12, .8], [-.8, .85]], 0, .28, C.ink); b.box(0, .93, .5, .3, .15, .16, C.paper); b.card(0, .96, .583, .15, .1, C.yellow, { glow: .25 });
    b.rod([-.32, 1.02, .42], [.32, 1.02, .42], .028, C.ink); for (const s of [-1, 1]) { b.rod([s * .22, 1.02, .44], [s * .28, 1.24, .42], .012, C.ink); b.box(s * .29, 1.2, .42, .12, .1, .02, C.steel); }
    b.box(0, .5, -.86, .1, .07, .04, C.coral); b.card(0, .3, -.83, 0, 0, C.white);
  });
}
function bicycle(b, x, z, ry, c = C.teal) {
  b.soft(x, z, .15, 1.1, .2, .26);
  b.at(x, 0, z, ry, () => {
    for (const w of [-.52, .52]) { const n = 12, r = .31; for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 1) / n * TAU; b.rod([0, .33 + Math.cos(a) * r, w + Math.sin(a) * r], [0, .33 + Math.cos(e) * r, w + Math.sin(e) * r], .022, C.ink, { n: 3 }); } for (let i = 0; i < 3; i++) { const a = i / 3 * PI; b.rod([0, .33 - Math.cos(a) * r, w - Math.sin(a) * r], [0, .33 + Math.cos(a) * r, w + Math.sin(a) * r], .006, C.steel, { n: 3 }); } }
    const R = (p, q) => b.rod(p, q, .026, c); R([0, .33, -.52], [0, .36, -.08]); R([0, .36, -.08], [0, .84, -.24]); R([0, .33, -.52], [0, .7, -.2]); R([0, .72, -.2], [0, .78, .36]); R([0, .36, -.08], [0, .74, .37]); R([0, .33, .52], [0, .98, .32]);
    b.rod([-.25, 1.0, .28], [.25, 1.0, .28], .02, C.ink); b.box(0, .86, -.26, .15, .06, .26, C.woodD); b.box(0, .68, .62, .32, .22, .26, C.kraft, { pat: PAT.brick, skip: '' });
  });
}
function truck(b, x, z, ry, c = C.blue) {
  b.soft(x, z, 1.5, 3.4, .4, .4);
  b.at(x, 0, z, ry, () => {
    for (const w of [-1.05, 1.05]) for (const s of [-.68, .68]) b.at(s, .3, w, 0, () => b.cyl(0, -.09, 0, .3, .3, .18, 9, C.ink, { top: C.steel, bottom: true, edge: 0 }), 1, 0, PI / 2);
    b.box(0, .38, -.55, 1.42, .16, 2.3, C.ink); b.prism([[.55, .4], [1.78, .4], [1.78, .95], [1.5, 1.72], [.55, 1.72]], 0, 1.46, c);
    b.face([[-.62, 1.0, 1.77], [.62, 1.0, 1.77], [.6, 1.62, 1.55], [-.6, 1.62, 1.55]], C.glass, { glow: 0 }); for (const s of [-1, 1]) { const X = s * .735; const q = [[X, 1.0, 1.62], [X, 1.0, .75], [X, 1.58, .75], [X, 1.58, 1.42]]; b.face(s > 0 ? q : q.reverse(), C.glass); b.box(s * .5, .62, 1.79, .26, .16, .04, C.yellow); }
    b.box(0, .5, 1.8, 1.4, .1, .06, C.white); b.box(0, .54, -.55, 1.5, .06, 2.2, c); for (const s of [-1, 1]) b.box(s * .73, .6, -.55, .05, .34, 2.2, c); b.box(0, .6, -1.64, 1.5, .34, .05, c);
    b.box(-.3, .6, -.2, .6, .42, .55, C.kraft); b.box(.36, .6, -.3, .55, .5, .6, C.woodL); b.box(-.2, .6, -1.1, .7, .3, .6, C.sage); b.box(.42, .6, -1.15, .4, .36, .5, C.cream);
  });
}
function lampPost(b, x, z, side = 1) {
  b.soft(x, z, .15, .15, .3, .3); b.round(x, z, .12); b.cyl(x, 0, z, .11, .09, .3, 6, C.tealD); b.cyl(x, .3, z, .055, .04, 3.5, 6, C.tealD, { open: true });
  b.rod([x, 3.75, z], [x + side * .7, 3.95, z], .04, C.tealD); b.cyl(x + side * .75, 3.72, z, .27, .1, .24, 6, C.tealD, { glow: .28 }); b.cyl(x + side * .75, 3.66, z, .16, .2, .06, 6, C.paper, { glow: 1, bottom: true, edge: 0 }); b.lamp(x + side * .75, 3.3, z, 6.8);
}
function pole(b, x, z) { // 電線桿
  b.soft(x, z, .2, .2, .35, .3); b.round(x, z, .17); b.cyl(x, 0, z, .15, .1, 6.2, 7, '#b9b2a8'); for (let i = 0; i < 4; i++) b.cyl(x, .5 + i * .22, z, .154 - i * .001, .153 - i * .001, .11, 7, i % 2 ? C.ink : C.yellow, { edge: 0, open: true });
  b.box(x, 5.4, z, 1.5, .1, .1, C.woodD); b.box(x, 4.9, z, 1.1, .08, .08, C.woodD); for (const k of [-.65, -.25, .25, .65]) b.cyl(x + k, 5.5, z, .05, .04, .14, 5, C.paper, { edge: 0 }); if (Math.abs(x) > 5) b.cyl(x + .3, 4.0, z + .1, .2, .2, .62, 7, C.steel);
}
function wire(b, p, q, sag = .5) { const n = 9; let a = p; for (let i = 1; i <= n; i++) { const k = i / n, e = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k - Math.sin(k * PI) * sag, p[2] + (q[2] - p[2]) * k]; b.rod(a, e, .009, '#6c6670', { n: 3 }); a = e; } }
function waterTank(b, x, y, z, s = 1) { b.at(x, y, z, 0, () => { for (const i of [-.4, .4]) for (const j of [-.4, .4]) b.box(i, 0, j, .07, .5, .07, C.steelD, { edge: 0 }); b.box(0, .48, 0, 1.1, .06, 1.1, C.steelD); b.cyl(0, .54, 0, .55, .55, 1.0, 10, C.steel); b.cyl(0, .8, 0, .57, .57, .07, 10, C.white, { open: true }); b.cyl(0, 1.2, 0, .57, .57, .07, 10, C.white, { open: true }); b.cyl(0, 1.54, 0, .55, .12, .2, 10, '#d5dcdd'); }, s); }
function laundry(b, x, y, z, w) { b.rod([x - w / 2, y, z], [x + w / 2, y, z], .015, C.steelD, { n: 3 }); const n = Math.floor(w / .38); for (let i = 0; i < n; i++) { const X = x - w / 2 + w * (i + .5) / n, ww = b.r(.22, .32), h = b.r(.34, .62), c = b.pick([C.white, C.sky, C.coral, C.yellow, C.sage, C.pink, C.lilac]); if (i % 2) { b.card(X, y - h, z, ww, h, c, { layer: 'leaf' }); b.face([[X - ww * .85, y - .22, z], [X - ww / 2, y - .26, z], [X - ww / 2, y, z], [X - ww * .75, y - .04, z]], c, { layer: 'leaf' }); b.face([[X + ww / 2, y - .26, z], [X + ww * .85, y - .22, z], [X + ww * .75, y - .04, z], [X + ww / 2, y, z]], c, { layer: 'leaf' }); } else b.card(X, y - h, z, ww, h, c, { layer: 'leaf' }); } }
function parapet(b, x, y, z, w, d, h, c) { const t = .14; b.box(x, y, z + d / 2 - t / 2, w, h, t, c); b.box(x, y, z - d / 2 + t / 2, w, h, t, c); b.box(x - w / 2 + t / 2, y, z, t, h, d - t * 2, c); b.box(x + w / 2 - t / 2, y, z, t, h, d - t * 2, c); }
function shutter(b, x, y, w, h, c) { b.box(x, y, .02, w + .16, h + .1, .06, C.steelD, { skip: 'n' }); const n = Math.round(h / .2); for (let i = 0; i < n; i++) b.card(x, y + h * i / n, .055 + (i % 2) * .004, w, h / n, c, { jit: .02 }); b.box(x, y + h, .12, w + .2, .26, .24, C.steel, { skip: 'n' }); }
function gable(b, x, y, z, w, d, h, over, c, wallC, o = {}) { // 屋脊沿 x
  const e = over, Y = y - h * e / (d / 2 + e) * 0, t = .1, zs = z + d / 2 + e, zn = z - d / 2 - e, a = x - w / 2 - e * .8, r = x + w / 2 + e * .8, ye = Y - .02, yr = y + h;
  b.face([[x - w / 2, y, z + d / 2], [x - w / 2, yr - .06, z], [x - w / 2, y, z - d / 2]], wallC, { pat: o.wallPat || 0 }); b.face([[x + w / 2, y, z - d / 2], [x + w / 2, yr - .06, z], [x + w / 2, y, z + d / 2]], wallC, { pat: o.wallPat || 0 });
  const p = { pat: o.pat ?? PAT.roof }; b.face([[a, ye, zs], [r, ye, zs], [r, yr, z], [a, yr, z]], c, p); b.face([[r, ye, zn], [a, ye, zn], [a, yr, z], [r, yr, z]], c, p);
  b.face([[a, ye - t, zs], [r, ye - t, zs], [r, ye, zs], [a, ye, zs]], o.trim || C.paper); for (const X of [a, r]) { const q = [[X, ye - t, zs], [X, ye, zs], [X, yr, z], [X, yr - t, z]], q2 = [[X, yr - t, z], [X, yr, z], [X, ye, zn], [X, ye - t, zn]]; if (X === r) { b.face(q.slice(), o.trim || C.paper, { layer: 'thin' }); b.face(q2, o.trim || C.paper, { layer: 'thin' }); } else { b.face(q.reverse(), o.trim || C.paper, { layer: 'thin' }); b.face(q2.reverse(), o.trim || C.paper, { layer: 'thin' }); } }
  b.face([[r, ye - t, zs], [a, ye - t, zs], [a, yr - t, z], [r, yr - t, z]], C.woodD, { layer: 'thin', edge: 0 });
  b.box(x, yr - .04, z, w + e * 1.6 + .06, .13, .24, o.ridge || c);
}
function doorLeaf(b, x, w, h, c, o = {}) { b.box(x, 0, .02, w + .22, h + .12, .1, o.frame || C.white, { skip: 'n' }); b.card(x, 0, .075, w, h, c, { glow: o.glow || 0 }); if (o.panels !== 0) { const n = o.panels || 2; for (let i = 0; i < n; i++) b.card(x, .16 + (h - .2) * i / n, .082, w * .68, (h - .4) / n, o.panel || c, { jit: .08, glow: o.glow || 0 }); } b.box(x + w * .38, h * .47, .1, .05, .16, .05, C.yellow, { edge: 0 }); }
function crate(b, x, y, z, w, d, c, item, n = 9) { b.box(x, y, z, w, .22, d, C.woodL, { pat: PAT.plank, top: C.woodD }); for (let i = 0; i < n; i++) b.ball(x - w * .36 + (i % 3) * w * .36 + b.r(-.02, .02), y + .25, z - d * .32 + Math.floor(i / 3) * d * .32, Math.min(w, d) * .17, c, { low: true, ...item }); }
function bench(b, x, z, w = 1.5, ry = 0, c = C.woodL) { b.soft(x, z, ry ? .4 : w * .9, ry ? w * .9 : .4, .2, .3); b.at(x, 0, z, ry, () => { for (const s of [-1, 1]) b.box(s * w * .4, 0, 0, .1, .4, .42, C.tealD); for (let i = 0; i < 3; i++) b.box(0, .4, -.15 + i * .15, w, .05, .12, c); for (let i = 0; i < 2; i++) b.box(0, .58 + i * .18, -.24, w, .12, .04, c); for (const s of [-1, 1]) b.box(s * w * .4, .42, -.27, .06, .42, .04, C.tealD); b.block(0, -.02, w, .46); }); }

// 一般民宅（背景與鄰居用）
function house(b, x, z, w, d, fl, pal, o = {}) {
  const H = fl * 2.55 + .25; b.soft(x, z, w, d, .8, .42, .004);
  b.box(x, 0, z, w, H, d, pal.wall, { pat: o.pat ?? PAT.tile, skip: 'n', top: pal.roof || C.walk2 });
  if (!o.gable) parapet(b, x, H, z, w + .1, d + .1, .42, pal.trim || C.white);
  b.at(x, 0, z + d / 2, 0, () => {
    b.box(0, 0, .03, w, .35, .06, pal.base || C.walk2, { skip: 'n' });
    for (let f = 1; f < fl; f++) b.box(0, f * 2.55 + .06, .05, w + .06, .12, .12, pal.trim || C.white, { skip: 'n' });
    const n = Math.max(1, Math.floor(w / 2.1));
    for (let f = o.shop ? 1 : 0; f < fl; f++) for (let i = 0; i < n; i++) { const X = -w / 2 + w * (i + .5) / n; if (f === 0 && i === (o.doorAt ?? 0)) { doorLeaf(b, X, .95, 2.05, pal.door || C.teal); awning(b, X, 2.55, 1.5, .55, .16, pal.accent || C.coral); continue; } windowPane(b, X, f * 2.55 + 1.0, Math.min(1.25, w / n - .6), 1.15, { frame: pal.frame, grille: !o.plain && b.r() < .4 ? (pal.grille || C.steel) : 0, awning: b.r() < .4 ? (pal.accent || C.teal) : 0, box: !o.plain && b.r() < .3 ? C.woodL : 0 }); if (!o.plain && b.r() < .5) aircon(b, X + w / n * .5 - .05, f * 2.55 + .85); }
  });
  if (o.gable) gable(b, x, H, z, w, d, o.gable, .35, pal.roof || C.brick, pal.wall); else { if (b.r() < .8) waterTank(b, x + w * b.r(-.28, .28), H, z - d * .15, .9); if (!o.plain && b.r() < .7) { b.at(x + (b.r() < .5 ? -1 : 1) * w * .22, H, z - d * .1, 0, () => b.box(0, 0, 0, w * .4, 1.7, d * .45, pal.accent || C.teal, { pat: PAT.tin, top: C.steel, topPat: PAT.tin })); } }
  if (o.solid !== false) b.block(x, z, w, d);
}

// 「防空避難」標示（自行設計的示意圖樣，不是官方圖檔）
function shelterSign(g, w, h) {
  plate(g, w, h, '#f6c940', '#2d4569', Math.max(3, w * .03)); const vertical = h > w * 1.6;
  const icon = (cx, cy, s) => { g.fillStyle = '#2d4569'; g.beginPath(); g.moveTo(cx - s, cy - s * .15); g.lineTo(cx, cy - s * .95); g.lineTo(cx + s, cy - s * .15); g.closePath(); g.fill(); g.fillRect(cx - s * .78, cy - s * .2, s * 1.56, s * 1.0); g.fillStyle = '#f6c940'; for (const [dx, k] of [[-.4, .78], [.02, 1], [.42, .62]]) { const H = s * .62 * k, by = cy + s * .72; g.beginPath(); g.arc(cx + dx * s, by - H, s * .13 * (.7 + k * .3), 0, TAU); g.fill(); g.fillRect(cx + dx * s - s * .12, by - H + s * .13, s * .24, H - s * .13); } };
  if (vertical && h < w * 3) { icon(w / 2, w * .5, w * .36); [...'防空避難'].forEach((c, i) => txt(g, c, w * (.29 + (i % 2) * .42), w * 1.12 + Math.floor(i / 2) * w * .4, w * .38, '#2d4569', 900)); }
  else if (vertical) { icon(w / 2, w * .5, w * .34); [...'防空避難'].forEach((c, i) => txt(g, c, w / 2, w * 1.22 + i * w * .72, w * .64, '#2d4569', 900)); }
  else { icon(h * .55, h * .5, h * .36); txt(g, '防空避難', h * 1.0 + (w - h * 1.05) / 2, h * .5, Math.min(h * .6, (w - h * 1.15) / 4.1), '#2d4569', 900); }
}

// ================================================================ 小鎮
function buildTown(b) {
  const G = { layer: 'ground' };
  // ---- 地面（一層層疊的紙）
  b.flat(0, -2, 120, 100, -.12, '#b9c591', { ...G, pat: PAT.grass, edge: 0 });
  b.flat(0, 0, 47, 32.6, -.02, C.walk, { ...G, pat: PAT.pave });
  const road = (x, z, w, d) => b.flat(x, z, w, d, -.012, C.road, { ...G, pat: PAT.asphalt, jit: 0, edge: 0 });
  road(0, -4.1, 110, 5); road(0, 11.3, 110, 4.6); road(0, 3.7, 4.6, 10.6); road(0, -12.4, 3.4, 11.6);
  // 路緣石
  const rampAt = (x, z) => (Math.abs(Math.abs(x) - 3.9) < 1.2 && Math.abs(Math.abs(z)) > 1.5) || (z < 0 && (Math.abs(x - 15.2) < 1.2 || Math.abs(x + 17.3) < 1.2)) || (Math.abs(Math.abs(x) - 2.35) < .1 && ((z > 6.5 && z < 8.6) || (z > -1.4 && z < .5)));
  const curb = (x, z, w, d, c = C.paper) => b.box(x, -.03, z, w, rampAt(x, z) ? .034 : .1, d, c, { ...G, jit: .05 });
  const curbRun = (x0, x1, z) => { const n = Math.round((x1 - x0) / 1.15); for (let i = 0; i < n; i++) curb(x0 + (x1 - x0) * (i + .5) / n, z, (x1 - x0) / n - .02, .16); };
  const curbCol = (z0, z1, x) => { const n = Math.round((z1 - z0) / 1.15); for (let i = 0; i < n; i++) curb(x, z0 + (z1 - z0) * (i + .5) / n, .16, (z1 - z0) / n - .02); };
  curbRun(-30, -1.75, -6.65); curbRun(1.75, 30, -6.65); curbRun(-30, -2.4, -1.55); curbRun(2.4, 30, -1.55); curbRun(-30, -2.4, 8.95); curbRun(2.4, 30, 8.95); curbRun(-30, 30, 13.65); curbCol(-1.5, 8.9, -2.35); curbCol(-1.5, 8.9, 2.35); curbCol(-18, -6.7, -1.75); curbCol(-18, -6.7, 1.75);
  // 標線
  const mk = (x, z, w, d, c = C.paper) => b.flat(x, z, w, d, 0, c, { ...G, edge: 0, jit: .05 });
  // 分向線到斑馬線前就停。省掉的那幾段照樣抽一次亂數，其他街景才不會跟著變
  const nearZebra = (x, z) => [-3.9, 3.9, ...(z < 0 ? [15.2, -17.3] : [])].some((q) => Math.abs(x - q) < .95 + .7 + .4);
  for (const z of [-4.1, 11.3]) for (let x = -34; x < 34; x += 2.6) if (Math.abs(x + .7) > 4.6) { if (nearZebra(x + .7, z)) b.r(); else mk(x + .7, z, 1.4, .11, C.yellow); }
  for (let z = 1.2; z < 6.4; z += 1.9) mk(0, z + .5, .11, 1.0, C.yellow);
  const zebraH = (x, z, d) => { for (let i = 0; i < 7; i++) mk(x, z - d / 2 + d * (i + .5) / 7, 1.9, d / 7 * .54); };
  const zebraV = (x, z, w) => { for (let i = 0; i < 7; i++) mk(x - w / 2 + w * (i + .5) / 7, z, w / 7 * .54, 1.8); };
  zebraH(-3.9, -4.1, 4.6); zebraH(3.9, -4.1, 4.6); zebraV(0, -.4, 4.2); zebraV(0, 7.7, 4.2); zebraH(-3.9, 11.3, 4.2); zebraH(3.9, 11.3, 4.2); zebraH(15.2, -4.1, 4.6); zebraH(-17.3, -4.1, 4.6);
  for (const [x0, x1, z] of [[-22, -18.4, -6.42], [5.2, 13.8, -6.42], [-12, -5.2, 9.2]]) mk((x0 + x1) / 2, z, x1 - x0, .1, C.coral);
  // 補過的柏油、機車格、落葉
  for (const [x, z, w, d] of [[-13.6, -3.0, 2.2, 1.2], [6.4, -5.2, 1.6, 1.4], [-6.4, 10.4, 2.6, .8], [6.8, 12.6, 1.5, 1.2], [-.9, 3.2, 1.2, 1.7], [19.2, -2.8, 2.4, .9], [.6, -13.6, 1.3, 1.5]]) b.flat(x, z, w, d, -.006, '#89847f', { ...G, pat: PAT.asphalt, edge: .35 });
  // 機車格離斑馬線要有距離，也不畫在紅線上。只有四格，少畫的照樣抽亂數
  for (let k = 0; k < 6; k++) { const x = -11.9 + k * .8; if (k < 5) mk(x, -5.75, .06, 1.5); else b.r(); if (k < 4) mk(x + .4, -5.02, .8, .06); else if (k < 5) b.r(); }
  for (let k = 0; k < 90; k++) { const x = b.r(-22, 22), z = b.pick([b.r(-6.4, -5.4), b.r(12.6, 13.4), b.r(-9, -7), b.r(13.8, 15.6)]), a = b.r(TAU), l = b.r(.07, .13); b.face([[x + Math.cos(a) * l, .012, z - Math.sin(a) * l], [x - Math.sin(a) * l * .45, .02, z - Math.cos(a) * l * .45], [x - Math.cos(a) * l, .012, z + Math.sin(a) * l], [x + Math.sin(a) * l * .45, .02, z + Math.cos(a) * l * .45]], b.pick([C.leafL, C.mustard, C.apricot, C.sage]), { ...G, edge: 0 }); }
  const slow = (x, z, ry) => b.at(x, .004, z, ry, () => b.sign(0, 0, 0, 1.25, 1.7, (g, w, h) => { g.clearRect(-3, -3, w + 6, h + 6); g.save(); g.scale(1, 1.32); txt(g, '慢', w / 2, h / 2 / 1.32, w * .92, '#f4ecdc', 700); g.restore(); }, { ground: true, ppm: 80 }));
  slow(-9.6, -2.85, -PI / 2); slow(9.4, 10.2, PI / 2); slow(0, -10.6, 0);   // 字頭朝行進方向：靠右走，近的車道往東、遠的往西；巷子的給開進巷子的人看
  for (const [x, z] of [[-6.5, -4.9], [8.4, -3.2], [-14, 12.1], [1.1, 5], [18, 12]]) { b.at(x, .006, z, b.r(3), () => { b.cyl(0, 0, 0, .34, .34, .006, 10, C.steelD, { ...G, open: false }); b.cyl(0, .004, 0, .22, .22, .006, 10, '#7b868c', G); }); }
  for (let x = -21; x < 22; x += 4.3) for (const z of [-6.35, 8.7, 13.4]) if (Math.abs(x) > 3) { b.flat(x, z, .7, .2, .003, '#6f6c72', { ...G }); for (let i = 0; i < 5; i++) b.flat(x - .24 + i * .12, z, .05, .15, .006, '#aaa59f', { ...G, edge: 0 }); }

  // ---- 國小
  const S = -17.3;
  b.flat(S, -11.2, 10.4, 4.2, -.006, '#e2b48a', { ...G }); b.flat(S, -11.2, 2.6, 4.2, .0, '#efe0c4', { ...G, pat: PAT.pave });
  b.soft(S, -15.3, 10.2, 4.8, .8, .45, .008);
  b.box(S, 0, -15.4, 10.4, 6.1, 5, '#f4dcb0', { pat: PAT.tile, skip: 'n', top: '#e6cda2' }); parapet(b, S, 6.1, -15.4, 10.6, 5.2, .45, C.coral);
  b.at(S, 0, -12.9, 0, () => {
    for (let f = 0; f < 2; f++) { // 走廊
      const y = f * 3 + .1; b.box(0, y + 2.72, .45, 10.6, .22, 1.0, C.coral, { bottom: true, skip: 'n' }); for (let i = 0; i <= 5; i++) if (f || Math.abs(i - 2.5) > .6) b.box(-5.0 + i * 2, y - .1, .8, .3, 2.85, .284, C.paper);
      for (let i = 0; i < 5; i++) { const X = -4 + i * 2; if (!f && i === 2) continue; b.box(X, y - .02, .8, 1.7, .78, .1, f ? '#e59b76' : '#efc27f'); b.box(X, y + .76, .8, 1.74, .07, .16, C.paper); windowPane(b, X, y + 1.0, 1.5, 1.15, { frame: C.teal, lit: b.r(.3, .8) }); }
    }
    doorLeaf(b, 0, 1.7, 2.3, C.tealD, { panel: C.glass, frame: C.coral, glow: .35 }); b.box(0, 0, .5, 2.3, .06, 1.2, C.walk2);
    // 校舍時鐘
    b.box(0, 5.6, .1, 2.5, 2.0, .5, '#f8e9cd'); gable(b, 0, 7.6, .1, 2.5, .5, .6, .14, C.coral, '#f8e9cd', { pat: 0 });
    b.sign(0, 5.85, .365, 1.45, 1.45, (g, w) => { g.fillStyle = '#f8e9cd'; g.fillRect(-3, -3, w + 6, w + 6); g.fillStyle = '#5f9e9b'; g.beginPath(); g.arc(w / 2, w / 2, w * .48, 0, TAU); g.fill(); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(w / 2, w / 2, w * .41, 0, TAU); g.fill(); g.strokeStyle = '#4a4550'; g.lineCap = 'round'; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.lineWidth = i % 3 ? 2 : 5; g.beginPath(); g.moveTo(w / 2 + Math.sin(a) * w * .33, w / 2 - Math.cos(a) * w * .33); g.lineTo(w / 2 + Math.sin(a) * w * .37, w / 2 - Math.cos(a) * w * .37); g.stroke(); } g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w * .36, w * .62); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2, w * .2); g.stroke(); });
  });
  b.block(S, -15.2, 10.6, 5.8);
  const wallSeg = (x0, x1) => { const m = (x0 + x1) / 2, w = x1 - x0; b.box(m, 0, -9.2, w, .95, .22, '#f1d9ae', { pat: PAT.tile }); b.box(m, .95, -9.2, w + .06, .1, .32, C.coral); const n = Math.floor(w / .62); for (let i = 0; i < n; i++) { b.box(x0 + w * (i + .5) / n, .24, -9.08, .34, .44, .04, b.pick([C.sky, C.yellow, C.sage, C.pink, C.teal]), { skip: 'n' }); } b.soft(m, -9.2, w, .2, .35, .35); b.block(m, -9.2, w, .3); };
  wallSeg(-22.7, S - 1.65); wallSeg(S + 1.65, -12.0);
  for (const s of [-1, 1]) { b.box(S + s * 1.45, 0, -9.2, .5, 2.1, .5, C.coral, { pat: PAT.tile }); b.box(S + s * 1.45, 2.1, -9.2, .64, .12, .64, C.paper); b.ball(S + s * 1.45, 2.38, -9.2, .2, C.yellow, { low: true, glow: .9, wob: 0 }); b.block(S + s * 1.45, -9.2, .5, .5); }
  b.box(S, 2.35, -9.2, 3.3, .7, .14, C.tealD); b.sign(S, 2.38, -9.12, 3.2, .62, (g, w, h) => { plate(g, w, h, '#3f7a7c', '#f7efdf', 3); txt(g, '國民小學', w / 2, h / 2, h * .62, '#fff6e2', 800); }); b.lamp(S, 2.6, -8.4, 5.5);
  b.cyl(-13.4, 0, -10.6, .05, .04, 5.2, 6, C.steel); b.ball(-13.4, 5.25, -10.6, .1, C.yellow, { low: true }); for (let i = 0; i < 5; i++) b.face([[-13.35, 4.9 - i * .28, -10.6], [-12.75 + i * .02, 4.76 - i * .28, -10.6], [-13.35, 4.66 - i * .28, -10.6]], [C.coral, C.yellow, C.sage, C.sky, C.lilac][i], { layer: 'leaf' }); b.round(-13.4, -10.6, .1);
  tree(b, -21.5, -10.8, .95, 0); b.block(-20.2, -11.6, 1.3, .7); b.block(-14.6, -11.6, 1.3, .6); for (const x of [-20.2, -14.6]) { b.box(x, 0, -11.6, 1.4, .24, .6, C.brick, { pat: PAT.brick, top: C.soil }); for (let i = 0; i < 9; i++) b.ball(x - .56 + i * .14, .36, -11.6 + b.r(-.18, .18), .12, b.pick([C.coral, C.yellow, C.leaf, C.leafL, C.pink]), { low: true, layer: 'leaf' }); }

  // ---- 自家公寓（四層）
  const H = -6.8;
  b.soft(H, -13.3, 7.4, 7.6, .8, .5, .004); b.box(H, 0, -13.3, 7.4, 10.5, 7.4, '#eebfa2', { pat: PAT.tile, skip: 'n', top: C.walk2 }); parapet(b, H, 10.5, -13.3, 7.6, 7.6, .5, C.paper); b.block(H, -13.3, 7.4, 7.4);
  waterTank(b, H - 2.1, 10.5, -13.6); waterTank(b, H - .8, 10.5, -14.2, .85); b.box(H + 1.9, 10.5, -14, 2.6, 2, 3, C.teal, { pat: PAT.tin, top: C.steel, topPat: PAT.tin }); laundry(b, H + .8, 12.1, -10.6, 3); b.rod([H - .7, 10.5, -10.6], [H - .7, 12.1, -10.6], .03, C.steelD); b.rod([H + 2.3, 10.5, -10.6], [H + 2.3, 12.1, -10.6], .03, C.steelD);
  b.at(H, 0, -9.6, 0, () => {
    b.box(0, 0, .04, 7.5, .5, .1, '#b98a72', { pat: PAT.tile, skip: 'n' });
    for (let f = 1; f < 4; f++) { const y = f * 2.6;
      b.box(0, y - .06, .06, 7.5, .14, .14, C.paper, { skip: 'n' });
      b.box(-1.95, y, .45, 3.0, .14, .9, C.paper, { bottom: true, skip: 'n' }); b.box(-1.95, y + .14, .86, 3.0, .56, .08, b.pick(['#e29a78', '#dfae8e']), {}); for (const s of [-1, 1]) b.box(-1.95 + s * 1.455, y + .14, .45, .08, .56, .8, '#e29a78', { skip: 'n' });
      b.box(-1.95, y + .82, .86, 3.0, .05, .05, C.tealD, { edge: 0 }); for (let i = 0; i < 9; i++) b.box(-3.35 + i * .35, y + .7, .86, .03, .13, .03, C.tealD, { edge: 0, skip: 'nt' });
      windowPane(b, -1.95, y + .35, 2.1, 1.75, { frame: C.tealD, lit: [0, .85, .5, .95][f] }); if (f !== 2) laundry(b, -1.95, y + 2.2, .6, 2.5); else for (let i = 0; i < 4; i++) pot(b, -3 + i * .7, y + .14, .62, .9);
      windowPane(b, .75, y + .95, .75, 1.0, { frame: C.white, lit: f === 2 ? .7 : 0 }); windowPane(b, 2.45, y + .85, 1.35, 1.2, { grille: C.steel, lit: [0, .3, .9, 0][f], awning: f === 3 ? C.teal : 0 }); aircon(b, 1.38, y + .2);
    }
    // 一樓：紅色大門、信箱、鐵捲門
    b.box(-.5, 0, .1, 2.05, 2.75, .2, C.paper, { skip: 'n' }); doorLeaf(b, -.5, 1.25, 2.2, '#c4594a', { frame: '#8d4438', panels: 3 }); for (let i = 0; i < 3; i++) b.card(-.5, 2.36 + i * .1, .21, 1.3, .04, C.woodD, { edge: 0 });
    b.at(0, 0, .12, 0, () => { b.card(-.5, 0, .085, 1.25, 2.2, '#c4594a'); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.card(-.5 + s * .3, .16 + i * .68, .092, .46, .56, '#d56f5c', { jit: .05 }); b.box(-.02, 1.0, .12, .06, .2, .06, C.yellow, { edge: 0 }); });
    awning(b, -.5, 3.0, 2.3, .95, .22, C.teal); b.box(-.5, 0, .55, 1.9, .05, .85, C.walk2); b.flat(-.5, .75, 1.1, .55, .057, C.brick, {}); b.ball(-.5, 2.62, .3, .1, C.yellow, { low: true, glow: 1, wob: 0 });
    for (let i = 0; i < 4; i++) b.box(.98 + (i % 2) * .4, 1.05 + Math.floor(i / 2) * .36, .1, .34, .3, .16, [C.teal, C.mustard, C.sage, C.coral][i]);
    shutter(b, 2.65, 0, 1.75, 2.25, '#d3d8d3'); windowPane(b, -2.6, .95, 1.6, 1.2, { grille: C.steel, lit: .6 });
    b.sign(-1.92, 1.95, .1, .42, .26, (g, w, h) => { plate(g, w, h, '#3d5475', '#fff', 2); txt(g, '12 號', w / 2, h / 2, h * .55, '#fff', 700); }, { ppm: 160 });
    for (let i = 0; i < 3; i++) pot(b, -3.35 + i * .48, 0, .35, 1.05); pot(b, .62, 0, .42, 1.2, 2); b.block(-2.85, .3, 1.7, .5); b.block(.62, .4, .3, .3); b.lamp(-.5, 2.6, .9, 5);
  });
  scooter(b, -4.95, -8.35, PI * .5 + .1, C.sky); scooter(b, -4.85, -9.05, PI * .5 - .04, C.mustard); b.block(-4.9, -8.75, 1.7, 1.2);

  // ---- 柚子巷（中間小巷）
  b.box(0, 0, -17.7, 6, 2.3, .3, '#e8d5b5', { pat: PAT.brick, front: '#e0a585' }); b.box(0, 2.3, -17.7, 6.1, .12, .44, C.paper); b.block(0, -17.6, 6, .6);
  for (let i = 0; i < 26; i++) b.ball(b.r(-2.6, .7), b.r(1.5, 2.8), -17.35 + b.r(.2), b.r(.18, .34), b.pick(['#d86f8c', '#e58fa3', C.leaf, C.leafD]), { low: true, layer: 'leaf' });
  for (const [x, z] of [[-2.45, -16], [2.35, -15], [2.35, -14.4], [-2.45, -12.4]]) { pot(b, x, 0, z, 1.2); b.round(x, z, .2); } bicycle(b, -2.35, -14.2, .06, C.coral); b.block(-2.35, -14.2, .5, 1.7); b.box(2.42, 0, -12.6, .7, .9, .9, C.sage, { pat: PAT.plank }); b.box(2.42, .9, -12.6, .8, .07, 1.0, C.leafD); b.block(2.42, -12.6, .7, .9);
  b.cyl(-2.35, 0, -7.2, .04, .04, 2.7, 6, C.steel); b.round(-2.35, -7.2, .1); b.box(-2.0, 2.3, -7.2, 1.2, .34, .05, C.teal); b.sign(-2.0, 2.31, -7.17, 1.16, .32, (g, w, h) => { plate(g, w, h, '#3f7a7c', '#f7efdf', 2); txt(g, '柚子巷', w / 2, h / 2, h * .7, '#fff6e2', 700); }, { ppm: 150 });

  // ---- 透天厝兩棟
  house(b, 5.05, -13.3, 4.4, 7.4, 3, { wall: '#cfd9b4', trim: C.paper, accent: C.coral, door: '#a9583f', frame: C.woodL, roof: '#dccdb4' }, { doorAt: 1, solid: true });
  house(b, 9.75, -13.5, 4.6, 7, 3, { wall: '#b9d3d3', trim: C.paper, accent: C.mustard, door: C.navy, frame: C.white, roof: '#dccdb4' }, { doorAt: 0 });
  for (const [x, z] of [[4.2, -9.3], [3.5, -9.35], [10.6, -9.7], [11.2, -9.7], [11.8, -9.7]]) { pot(b, x, 0, z, 1.15); b.round(x, z, .18); }
  bicycle(b, 7.35, -9.0, PI / 2 + .1, C.leafD); b.block(7.35, -9, 1.6, .45);

  // ---- 防空避難的公寓大樓（六層）
  const D = 18.4;
  b.soft(D, -13.6, 8.6, 8, .9, .5, .004); b.box(D, 0, -13.7, 8.6, 15.8, 8, '#a9bfcf', { pat: PAT.tile, skip: 'n', top: C.walk2 }); parapet(b, D, 15.8, -13.7, 8.8, 8.2, .6, C.paper); b.block(D, -13.7, 8.6, 8);
  waterTank(b, D - 2, 15.8, -13); waterTank(b, D + 2, 15.8, -13);
  b.at(D, 0, -9.7, 0, () => {
    for (const s of [-1, 1]) b.box(s * 4.0, 0, .12, .7, 15.79, .3, '#e9dcc6', { pat: PAT.tile, skip: 'n' });
    for (let f = 1; f < 6; f++) { const y = f * 2.6 + .35; b.box(0, y, .1, 7.4, .16, .28, C.paper, { skip: 'n' }); for (const x of [-2.5, 0, 2.5]) { if (x === 0) { b.box(x, y + .1, .42, 1.9, .12, .8, C.paper, { bottom: true, skip: 'n' }); b.box(x, y + .22, .8, 1.9, .5, .06, C.navy); windowPane(b, x, y + .4, 1.4, 1.7, { frame: C.navy }); if (f % 2) pot(b, .6, y + .22, .5, .8); } else { windowPane(b, x, y + .72, 1.4, 1.25, { frame: C.navy, box: b.r() < .35 ? C.paper : 0 }); aircon(b, x + (x < 0 ? 1.05 : -1.05), y + .25); } } }
    // 大廳與地下室入口
    b.box(0, 0, .06, 7.4, 2.85, .14, '#d9c7a8', { pat: PAT.floor, skip: 'n' }); b.box(0, 2.72, .75, 7.6, .26, 1.6, C.navy, { bottom: true, top: '#54709a' }); for (const s of [-3.55, 3.55]) { b.box(s, 0, 1.35, .3, 2.72, .3, C.paper, { pat: PAT.tile }); b.block(s, 1.35, .3, .3); }
    // 大開口（避難入口，樓梯向下的樣子）
    b.box(-.2, 0, .1, 2.5, 2.5, .2, '#f0b93a', { skip: 'n' }); b.card(-.2, 0, .205, 2.1, 2.3, '#5a5666', { edge: 0, glow: .12 }); for (let i = 0; i < 6; i++) b.card(-.2, 1.5 - i * .27, .21 + i * .001, 2.1 - i * .02, .17, ['#8f8896', '#89828f', '#817a89', '#787181', '#6e6878', '#645f6f'][i], { edge: .5, glow: .1 }); b.rod([-1.2, 1.9, .23], [-1.0, .4, .23], .03, C.yellow); b.rod([.8, 1.9, .23], [.6, .4, .23], .03, C.yellow); b.card(-.2, 1.92, .212, .9, .16, C.yellow, { glow: 1 });
    windowPane(b, 2.35, .75, 1.5, 1.5, { frame: C.navy, lit: .95, curtain: false }); b.box(2.35, .52, .3, 1.8, .1, .4, C.woodL); // 管理員室
    for (let i = 0; i < 8; i++) b.box(-3.15 + (i % 4) * .36, 1.0 + Math.floor(i / 4) * .3, .16, .32, .26, .1, C.steel, { jit: .06 });
    b.box(-.2, 2.98, .95, 4.4, 1.1, .16, C.navy); b.sign(-.2, 3.03, 1.04, 4.28, 1.0, shelterSign, { layer: 'textGlowS', ppm: 100 });
    b.lamp(-.2, 2.6, 1.8, 6.5); pot(b, 3.0, 0, 1.0, 1.5, 1); pot(b, -3.0, 0, .8, 1.6, 1); b.block(3, 1, .4, .4); b.block(-3, .8, .4, .4);
  });
  b.box(D - 4.85, 3.6, -8.7, 1.0, 3.6, .14, C.navy, { bottom: true }); b.sign(D - 4.85, 3.65, -8.62, .92, 3.5, shelterSign, { layer: 'textGlowS', ppm: 100 }); b.box(D - 4.306, 6.7, -9.1, .1, .08, .9, C.steelD, { edge: 0 });
  // 路邊立牌
  b.cyl(13.4, 0, -7.6, .05, .05, 1.5, 6, C.steelD); b.box(13.4, 1.25, -7.55, .8, 1.35, .07, C.navy); b.sign(13.4, 1.29, -7.505, .72, 1.27, (g, w, h) => { shelterSign(g, w, h); }, { layer: 'textGlowS', ppm: 170 }); b.cyl(13.4, 0, -7.6, .24, .2, .1, 6, C.paper); b.round(13.4, -7.6, .22); b.soft(13.4, -7.6, .3, .3, .25, .3);

  // ---- 雜貨店
  const M = -17.4;
  b.soft(M, 4.1, 8, 5.4, .8, .5, .004); b.box(M, 0, 4.1, 8, 3.3, 5.4, '#f0dcb4', { pat: PAT.plank, top: C.walk2, topPat: PAT.floor }); parapet(b, M, 3.3, 4.1, 8.1, 5.5, .28, C.woodL); b.block(M, 4.1, 8, 5.4);
  b.tagged('shopTop', () => { aircon(b, M + 2.6, 3.32, 2.6); waterTank(b, M - 2.6, 3.3, 3.1, .62); b.box(M + .6, 3.3, 3.2, 1.6, .6, 1.4, C.steel, { pat: PAT.tin }); for (let i = 0; i < 3; i++) pot(b, M + 1.8 + i * .5, 3.3, 5.8, .9); });   // 校門口的遠鏡頭會收起來
  b.at(M, 0, 6.8, 0, () => {
    b.card(0, 0, .02, 7.4, 2.6, C.woodD, { edge: 0 }); b.box(0, 2.6, .06, 7.99, .694, .14, C.woodL, { skip: 'n' });
    for (const x of [-2.75, 2.35]) { windowPane(b, x, .62, 2.0, 1.75, { frame: C.woodL, lit: 1, curtain: false }); for (let r = 0; r < 3; r++) { b.card(x, .72 + r * .55, .096, 1.9, .04, C.woodD, { edge: 0 }); for (let i = 0; i < 8; i++) b.card(x - .84 + i * .24, .76 + r * .55, .1, .17, b.r(.2, .36), b.pick([C.coral, C.yellow, C.teal, C.sage, C.white, C.lilac]), { glow: .35 }); } b.box(x, 0, .12, 2.3, .55, .2, C.woodL, { pat: PAT.plank, skip: 'n' }); }
    b.box(-.25, 0, .05, 2.1, 2.55, .12, C.woodL, { skip: 'n' }); b.card(-.25, 0, .115, 1.8, 2.35, '#e9c58c', { glow: .85, edge: 0 }); for (const s of [-1, 1]) { b.card(-.25 + s * .68, .05, .125, .42, 2.25, C.glass, { glow: .5 }); b.card(-.25 + s * .68, .9, .13, .42, .06, C.woodL, { edge: 0 }); } b.card(-.25, 1.85, .14, 1.7, .5, C.navy, {}); for (let i = 1; i < 4; i++) b.card(-1.1 + i * .43, 1.85, .145, .02, .42, C.paper, { edge: 0 });
    awning(b, 0, 2.75, 7.9, 1.25, .5, C.teal, C.paper); b.box(0, 2.95, .3, 5.4, .95, .16, C.woodD, { bottom: true }); b.sign(0, 3.0, .385, 5.26, .85, (g, w, h) => { plate(g, w, h, '#f9edd2', '#8a5d3e', 4); txt(g, '林記雜貨', w / 2, h / 2, h * .74, '#a9483a', 900); for (const s of [.1, .9]) { g.fillStyle = '#e3ab4a'; g.beginPath(); g.arc(w * s, h / 2, h * .22, 0, TAU); g.fill(); g.fillStyle = '#7fa668'; g.beginPath(); g.ellipse(w * s + h * .1, h * .27, h * .13, h * .06, -.5, 0, TAU); g.fill(); } }, { glow: true });
    crate(b, -3.4, .32, .85, .75, .6, C.mustard); crate(b, -2.6, .32, .85, .75, .6, C.coral); crate(b, -3.0, .0, .85, 1.5, .62, C.woodD, {}, 0); crate(b, -1.75, 0, .75, .62, .55, C.leafL); b.block(-2.6, .75, 2.3, .85);
    b.box(1.75, 0, .75, 1.3, .8, .65, C.white); b.box(1.75, .8, .75, 1.34, .05, .69, C.sky); b.card(1.75, .15, 1.08, 1.0, .4, C.sky); b.cyl(3.0, 0, .7, .2, .2, .5, 7, C.brick); b.ball(3.0, .78, .7, .3, C.leafL, { layer: 'leaf' }); b.box(3.6, 0, .6, .4, 1.1, .4, C.coral); b.ball(3.6, 1.3, .6, .26, C.glass, { glow: .3, wob: 0 }); b.block(2.6, .7, 3.0, .7); b.lamp(0, 2.3, 1.7, 6.5);
  });
  // 店旁通道
  b.box(-12.95, 0, 2.2, .7, 1.1, .8, C.steel); b.box(-12.95, 1.1, 2.2, .76, .06, .86, C.leafD); b.block(-12.95, 2.2, .7, .8); b.tagged('gap', () => { for (let i = 0; i < 3; i++) b.box(-11.55, i * .34, 3.2, .5, .32, .7, i % 2 ? C.woodL : C.kraft, { ry: 0 }); b.side(511, () => { for (const [x, y, z, w, h, d, r, c] of [[-12.2, 0, 3.15, .72, .46, .6, .1, C.kraft], [-12.15, .46, 3.12, .56, .36, .5, -.12, C.woodL], [-10.98, 0, 3.3, .5, .4, .56, -.08, C.woodL], [-11.95, 0, 3.85, .6, .34, .5, .22, C.woodL], [-11.25, 0, 3.95, .56, .42, .5, -.15, C.kraft], [-11.22, .42, 3.92, .42, .3, .4, .1, C.cream]]) b.at(x, y, z, r, () => { b.box(0, 0, 0, w, h, d, c); b.box(0, h, 0, .08, .006, d, C.cream, { edge: 0 }); b.card(0, h * .25, d / 2 + .003, w * .45, h * .4, C.paper, { edge: 0 }); }); b.soft(-11.6, 3.5, 1.8, 1.2, .3, .3); }); b.block(-11.65, 3.45, 2.0, 1.1); });

  // ---- 陳奶奶家（磚牆瓦屋）
  const N = -7.3;
  b.soft(N, 3.6, 6.8, 4.2, .8, .5, .004); b.box(N, 0, 3.6, 6.8, 2.75, 4.2, C.brick, { pat: PAT.brick }); b.block(N, 3.6, 6.8, 4.2); gable(b, N, 2.75, 3.6, 6.8, 4.2, 1.45, .5, '#b8664c', C.brick, { wallPat: PAT.brick, trim: C.woodL, ridge: '#9a4f3b' });
  b.box(N + 2.1, 3.3, 2.7, .5, 1.3, .5, C.brick, { pat: PAT.brick }); b.box(N + 2.1, 4.6, 2.7, .62, .1, .62, C.paper);
  b.at(N, 0, 5.7, 0, () => {
    b.box(0, 0, .05, 6.86, .32, .1, C.walk2, { skip: 'n' }); b.box(0, 0, .055, 1.7, 2.5, .1, C.woodL, { skip: 'n' }); for (const s of [-1, 1]) { b.card(s * .37, .05, .115, .7, 2.1, C.woodD, { pat: PAT.plank }); b.card(s * .37, 1.1, .121, .5, .85, C.apricot, { glow: .75 }); for (let i = 1; i < 3; i++) b.card(s * .37 - .25 + i * .167, 1.1, .126, .025, .85, C.woodD, { edge: 0 }); b.card(s * .37, 1.5, .126, .5, .025, C.woodD, { edge: 0 }); b.sign(s * 1.02, .75, .1, .24, 1.4, (g, w, h) => { g.fillStyle = '#c8503f'; g.fillRect(-3, -3, w + 6, h + 6); [...(s < 0 ? '春風入院' : '歲歲平安')].forEach((c, i) => txt(g, c, w / 2, h * (i + .5) / 4, w * .78, '#f6dfa4', 700)); }, { ppm: 150 }); }
    windowPane(b, -2.35, .95, 1.4, 1.1, { frame: C.woodL, lit: .85, box: C.woodL }); windowPane(b, 2.35, .95, 1.4, 1.1, { frame: C.woodL, lit: .85 }); awning(b, 0, 2.66, 1.75, .6, .12, C.woodL);
    b.box(1.45, 0, .5, .4, .42, .4, C.woodL); b.block(1.5, .5, .45, .5); for (const [x, k] of [[-3.0, 0], [-2.45, 2], [-1.9, 4], [2.2, 1], [2.75, 2], [3.25, 3]]) pot(b, x, 0, .48, 1.2, k); b.block(-2.45, .45, 1.6, .5); b.block(2.75, .45, 1.6, .5);
    for (const s of [-1, 1]) { b.ball(s * 1.45, 2.05, .35, .17, C.coral, { low: true, sy: 1.15, glow: .55, wob: 0 }); b.box(s * 1.45, 2.24, .35, .12, .05, .12, C.yellow, { edge: 0 }); } b.lamp(0, 2.1, .8, 5);
  });
  // 矮籬與柚子樹
  tree(b, -10.2, 7.2, .72, 0, [C.leafD, C.leaf, C.leafD]); for (let i = 0; i < 7; i++) b.ball(-10.2 + b.r(-.7, .7), b.r(1.4, 1.9), 7.75 + b.r(-.1, .1), .12, C.yellow, { low: true, layer: 'leaf', wob: 0 });

  // ---- 中排後方的綠帶
  for (const [x, w] of [[-17.4, 7.8], [-7.3, 6.6], [18.4, 7.2]]) { b.box(x, 0, .55, w, .3, .9, C.walk2, { top: C.soil }); for (let i = 0; i < w / 1.15; i++) bush(b, x - w / 2 + .55 + i * 1.12, .55, 1.0, b.pick([C.leaf, C.leafD, C.olive])); b.block(x, .55, w, .9); b.block(x, -.7, w + .6, 1.7); } // 建築背面會被屋頂擋住，不讓人走進去
  for (let i = 0; i < 14; i++) b.ball(b.pick([-17.4, -7.3, 18.4]) + b.r(-3, 3), .62, .75 + b.r(-.2, .2), .09, b.pick([C.pink, C.yellow, C.coral, C.white]), { low: true, layer: 'leaf' });

  // ---- 小公園
  const px = 8.5;
  b.flat(px, 3.6, 9.2, 8.6, -.006, C.grass, { ...G, pat: PAT.grass }); b.flat(px, 7.0, 1.9, 2.1, .0, '#ead9b8', { ...G, pat: PAT.pave }); b.face(Array.from({ length: 12 }, (_, i) => { const a = -i / 12 * TAU; return [px + Math.cos(a) * 2.5, .002, 4.0 + Math.sin(a) * 2.0]; }), '#ead9b8', { ...G, pat: PAT.pave }); b.flat(px, .9, 1.7, 3.0, .001, '#ead9b8', { ...G, pat: PAT.pave }); b.flat(5.0, 4.0, 2.2, 1.4, .001, '#ead9b8', { ...G, pat: PAT.pave });
  const hedge = (x0, x1, z) => { const w = x1 - x0; bush(b, (x0 + x1) / 2, z, w, C.leafD); b.soft((x0 + x1) / 2, z, w, .3, .3, .3); b.block((x0 + x1) / 2, z, w, .45); }; hedge(4.1, 7.2, 8.0); hedge(9.8, 13, 8.0); hedge(4.1, 7.2, -.6); hedge(9.8, 13, -.6);
  tree(b, 12.0, 1.4, .98, 0, ['#e7a45a', '#edbf6a', '#d98a52']); tree(b, 5.0, 1.0, .95, 0); tree(b, 12.6, 6.6, .7, 2);
  // 溜滑梯
  b.at(5.4, 0, 5.9, 0, () => { b.soft(0, 0, 2.4, .8, .35, .35); for (const i of [-1.05, -.35]) for (const j of [-.36, .36]) b.box(i, 0, j, .08, 1.35, .08, C.coral, { edge: 0 }); b.box(-.7, 1.05, 0, .85, .08, .85, C.yellow); for (const j of [-.4, .4]) b.box(-.7, 1.13, j, .85, .42, .05, C.coral); for (let i = 0; i < 4; i++) b.box(-1.18 - (3 - i) * .06, .2 + i * .24, 0, .06, .05, .7, C.teal, { edge: 0 }); b.face([[-.28, 1.1, .33], [1.0, .16, .33], [1.0, .16, -.33], [-.28, 1.1, -.33]], C.sky, { layer: 'thin' }); b.face([[1.0, .16, .33], [1.4, .12, .33], [1.4, .12, -.33], [1.0, .16, -.33]], C.sky, { layer: 'thin' }); for (const j of [-.34, .34]) b.face([[-.28, 1.1, j], [1.0, .16, j], [1.4, .12, j], [1.4, .3, j], [1.0, .36, j], [-.28, 1.34, j]].slice(0, 6), C.blue, { layer: 'thin', edge: 0 }); b.block(0, 0, 2.8, .9); });
  // 盪鞦韆
  b.at(11.9, 0, 4.0, 0, () => { b.soft(0, 0, 1.9, .3, .4, .26); for (const s of [-1, 1]) { b.rod([s * 1.05, 0, .5], [s * .95, 1.9, 0], .045, C.teal); b.rod([s * 1.05, 0, -.5], [s * .95, 1.9, 0], .045, C.teal); } b.rod([-1, 1.9, 0], [1, 1.9, 0], .05, C.teal); for (const x of [-.45, .45]) { b.rod([x - .18, 1.88, 0], [x - .18, .45, .06], .012, C.ink, { n: 3 }); b.rod([x + .18, 1.88, 0], [x + .18, .45, .06], .012, C.ink, { n: 3 }); b.box(x, .42, .06, .44, .05, .2, C.yellow); } b.block(0, 0, 2.1, .9); });
  bench(b, 8.5, 2.3, 1.7); lampPost(b, 10.6, 5.9, -1);
  // 搖搖鳥、花叢
  b.at(6.4, 0, 3.0, .6, () => { b.cyl(0, 0, 0, .08, .08, .32, 6, C.steelD); b.prism([[-.45, .36], [.2, .32], [.5, .62], [.42, .8], [.15, .62], [-.6, .72]], 0, .22, C.coral); b.prism([[.5, .66], [.66, .62], [.46, .74]], 0, .1, C.yellow); b.round(0, 0, .4); b.soft(0, 0, .3, .5, .25, .3); });
  for (let i = 0; i < 40; i++) { const x = b.r(4.3, 12.8), z = b.r(-.1, 7.6); if (Math.hypot((x - px) / 2.8, (z - 4) / 2.3) < 1 || Math.abs(x - px) < 1.1 || (x < 6.4 && Math.abs(z - 4) < .9)) continue; b.cyl(x, 0, z, .015, .015, .16, 3, C.leafD, { edge: 0, layer: 'leaf' }); b.ball(x, .2, z, .07, b.pick([C.white, C.yellow, C.pink, C.coral]), { low: true, layer: 'leaf' }); }

  // ---- 活動中心
  const K = 18.4;
  b.soft(K, 4.0, 7.4, 5.4, .8, .5, .004); b.box(K, 0, 4.0, 7.4, 3.3, 5.2, '#dbe0bf', { pat: PAT.tile, top: C.walk2 }); parapet(b, K, 3.3, 4.0, 7.6, 5.4, .3, C.leafD); b.block(K, 4.0, 7.4, 5.2); b.at(K + 1.7, 3.3, 3.6, 0, () => { for (let i = 0; i < 3; i++) b.face([[-1.3 + i * .9, .1, .5], [-.5 + i * .9, .1, .5], [-.5 + i * .9, .55, -.4], [-1.3 + i * .9, .55, -.4]], C.navy, { layer: 'thin', pat: PAT.floor }); }); aircon(b, K - 2.4, 3.3, 2.6); aircon(b, K - 1.5, 3.3, 2.6);
  b.at(K, 0, 6.6, 0, () => {
    b.box(0, 0, .05, 7.46, .55, .1, '#a9a184', { pat: PAT.tile, skip: 'n' }); windowPane(b, -2.45, .95, 1.8, 1.35, { frame: C.leafD, lit: .9 }); windowPane(b, 2.45, .95, 1.8, 1.35, { frame: C.leafD, lit: .8 });
    b.box(0, 0, .05, 2.2, 2.6, .12, C.paper, { skip: 'n' }); for (const s of [-1, 1]) { b.card(s * .48, 0, .12, .92, 2.25, C.leafD, {}); b.card(s * .48, .3, .126, .7, 1.75, C.glass, { glow: .85 }); b.box(s * .1, .9, .16, .05, .4, .05, C.yellow, { edge: 0 }); }
    b.box(0, 2.62, .7, 3.6, .18, 1.4, C.leafD, { bottom: true }); for (const s of [-1, 1]) { b.box(s * 1.6, 0, 1.2, .22, 2.62, .22, C.paper); b.block(s * 1.6, 1.2, .22, .22); } b.box(0, 2.8, 1.2, 5.0, .82, .14, C.paper); b.sign(0, 2.84, 1.275, 4.9, .74, (g, w, h) => { plate(g, w, h, '#fbf4e2', '#5f8a5c', 4); txt(g, '里民活動中心', w / 2, h / 2, h * .66, '#3f6a45', 900); }, { glow: true });
    b.box(1.6, .82, 1.33, .34, 1.52, .05, C.woodD); b.sign(1.6, .85, 1.36, .3, 1.45, (g, w, h) => { plate(g, w, h, '#fdf8ea', '#8a5d3e', 2); [...'里辦公室'].forEach((c, i) => txt(g, c, w / 2, h * (i + .5) / 4, w * .78, '#4a4550', 700)); }, { ppm: 150 }); b.box(0, 0, .7, 3, .05, 1.3, C.walk2, { pat: PAT.floor, topPat: PAT.floor });
    for (const x of [-2.5, 2.5]) { b.box(x, 0, .6, 2.0, .34, .55, C.brick, { pat: PAT.brick, top: C.soil }); for (let i = 0; i < 10; i++) b.ball(x - .85 + i * .19, .45, .6 + b.r(-.14, .14), .14, b.pick([C.leaf, C.leafL, C.coral, C.yellow]), { low: true, layer: 'leaf' }); b.block(x, .6, 2.0, .55); } b.lamp(0, 2.3, 1.6, 6);
  });
  // 公告欄
  b.at(14.3, 0, 7.5, 0, () => { b.soft(0, 0, 1.5, .2, .25, .32); for (const s of [-1, 1]) b.box(s * .72, 0, 0, .09, 2.0, .09, C.woodD); b.box(0, .75, 0, 1.55, 1.1, .08, C.woodL); b.prism([[-.24, 1.96], [.24, 1.96], [0, 2.2]], 0, 1.8, C.leafD); b.sign(0, .81, .045, 1.42, .98, (g, w, h) => { plate(g, w, h, '#c79c68'); g.fillStyle = '#5f8a5c'; g.fillRect(0, 0, w, h * .2); txt(g, '里辦公告欄', w / 2, h * .105, h * .14, '#fff6e2', 800); const pp = [[.06, .27, .27, .62, '#fffaf0'], [.37, .27, .3, .3, '#fbe6a8'], [.37, .62, .3, .3, '#dbe9e6'], [.71, .27, .23, .64, '#f7d2c2']]; for (const [x, y, ww, hh, c] of pp) { g.fillStyle = 'rgba(80,50,30,.25)'; g.fillRect(x * w + 2, y * h + 3, ww * w, hh * h); g.fillStyle = c; g.fillRect(x * w, y * h, ww * w, hh * h); g.fillStyle = 'rgba(74,69,80,.55)'; for (let k = 1; k < hh * 12; k++) g.fillRect((x + .03) * w, (y + k * .075) * h, (ww - .06 - (k % 3) * .03) * w, 2); g.fillStyle = '#dd7d62'; g.beginPath(); g.arc((x + ww / 2) * w, y * h + 3, 4, 0, TAU); g.fill(); } }, { ppm: 170 }); b.block(0, 0, 1.65, .25); });

  // ---- 南側人行道：公車站、欄杆、小河
  b.flat(0, 17.0, 110, 1.7, -.03, '#b2c088', { ...G, pat: PAT.grass, edge: 0 }); b.box(0, -.12, 18.2, 110, .1, .7, C.walk2, { ...G }); b.flat(0, 20.5, 110, 4.2, -.09, '#8fbcc4', { ...G, edge: 0 }); for (let i = 0; i < 70; i++) { const x = b.r(-30, 30), z = b.r(18.9, 22.2), w = b.r(.5, 1.6), y = -.08 + i * .0008; b.face([[x - w / 2, y, z], [x, y, z + .09], [x + w / 2, y, z], [x, y, z - .06]], b.pick(['#b8d8da', '#a5cbd0', '#7fb0ba']), { ...G, edge: 0 }); }
  b.flat(0, 28, 120, 11, -.08, '#a9bd80', { ...G, pat: PAT.grass, edge: 0 });
  for (let i = 0; i < 39; i++) { const x = -23 + i * 1.2; b.box(x, 0, 16.15, .1, .72, .1, C.paper); } for (const y of [.32, .62]) b.box(0, y, 16.15, 46.4, .07, .05, C.paper); b.soft(0, 16.15, 46, .1, .22, .25);
  for (let i = 0; i < 26; i++) { const x = -29 + i * 2.3 + b.r(-.4, .4); bush(b, x, 17.1 + b.r(-.2, .3), b.r(.6, 1.3), b.pick([C.leaf, C.leafD, C.olive])); }
  b.tagged('stop', () => b.at(8.8, 0, 15.1, 0, () => { b.soft(0, 0, 2.6, 1, .4, .35); b.box(0, 0, -.1, 2.7, .05, 1.3, C.walk2); for (const x of [-1.25, 1.25]) b.box(x, 0, .42, .09, 2.2, .09, C.tealD); b.box(0, .5, .45, 2.5, .95, .04, C.glass); b.box(0, 2.2, 0, 2.9, .1, 1.25, C.coral, { bottom: true }); b.box(0, .38, .2, 1.8, .06, .36, C.woodL); for (const x of [-.7, .7]) b.box(x, 0, .2, .07, .38, .3, C.tealD); b.cyl(-1.9, 0, 0, .05, .05, 2.4, 6, C.steelD); b.cyl(-1.9, 0, 0, .2, .16, .12, 6, C.paper); b.box(-1.9, 1.7, .02, .62, .8, .06, C.teal); b.sign(-1.9, 1.73, .055, .56, .74, (g, w, h) => { plate(g, w, h, '#3f7a7c'); g.fillStyle = '#fff6e2'; g.fillRect(w * .22, h * .12, w * .56, h * .34); g.fillStyle = '#3f7a7c'; g.fillRect(w * .28, h * .18, w * .44, h * .13); g.fillStyle = '#fff6e2'; for (const k of [.34, .66]) { g.beginPath(); g.arc(w * k, h * .48, w * .07, 0, TAU); g.fill(); } txt(g, '公車站', w / 2, h * .78, h * .2, '#fff6e2', 800); }, { ppm: 170 }); })); b.block(8.8, 15.4, 2.7, .55); b.round(6.9, 15.1, .15);
  // 路樹（南側只放外緣，避免擋鏡頭）
  for (const x of [-20.5, -13.2, 14.6, 21.2]) { b.box(x, 0, 14.9, 1.0, .1, 1.0, C.walk2, { top: C.soil }); tree(b, x, 14.9, .72, 2, [C.leafD, C.leaf, C.leafL]); }
  for (const [x, k, s] of [[-12.0, 1, .95], [-3.35, 1, .0], [12.4, 1, .0]]) if (s) { b.box(x, 0, -7.6, .95, .08, .95, C.walk2, { top: C.soil }); tree(b, x, -7.6, s, k); }
  b.box(8.6, 0, -7.35, .95, .08, .75, C.walk2, { top: C.soil }); tree(b, 8.6, -7.35, .8, 1, [C.leafL, C.leaf, C.leafL]);
  // 路燈、電線桿
  lampPost(b, -9.9, -7.0, 1); lampPost(b, 3.0, -7.05, 1); lampPost(b, -3.1, 8.3, -1); lampPost(b, -13.0, 8.4, 1); lampPost(b, 3.0, 14.2, 1); lampPost(b, -8.5, 14.3, -1); lampPost(b, 21.9, 8.4, -1); lampPost(b, -22.1, 14.3, 1);
  const PX = [-22.4, -11.1, 2.9, 10.7, 22.6]; for (const x of PX) pole(b, x, -.95); b.tagged('wire', () => { for (let i = 0; i + 1 < PX.length; i++) for (const k of [-.65, .65]) wire(b, [PX[i] + k, 5.62, -.95], [PX[i + 1] + k, 5.62, -.95], .55); for (const k of [-.65, .65]) { wire(b, [22.6 + k, 5.6, -.95], [36, 5.6, -.95], .5); wire(b, [-22.4 + k, 5.6, -.95], [-36, 5.6, -.95], .5); }
  wire(b, [-11.1, 5, -.95], [-8.6, 7.4, -9.5], .4); wire(b, [2.9, 5, -.95], [5, 6.8, -9.5], .4); wire(b, [10.7, 5, -.95], [15, 8, -9.5], .4); });
  // 停放的車與街道小物
  truck(b, -19.9, 12.5, PI / 2, C.blue); b.block(-19.9, 12.5, 3.8, 1.6); b.tagged('truck', () => { truck(b, 12.6, 12.5, PI / 2, C.sage); b.block(12.6, 12.5, 3.8, 1.6); });
  for (const [x, z, r, c] of [[-22.0, 7.7, .1, C.teal], [12.0, -8.4, .15, C.coral], [12.75, -8.45, -.05, C.paper], [21.6, 7.9, 0, C.lilac]]) { scooter(b, x, z, r + PI, c); b.block(x, z, .6, 1.6); }
  bicycle(b, 13.4, 5.2, .1, C.mustard); b.block(13.4, 5.2, .5, 1.6);
  const hydrant = (x, z) => { b.cyl(x, 0, z, .14, .12, .5, 7, '#d65f4d'); b.ball(x, .55, z, .13, '#d65f4d', { low: true, wob: 0 }); b.box(x, .28, z, .4, .12, .12, C.yellow); b.round(x, z, .16); b.soft(x, z, .2, .2, .2, .3); }; hydrant(-3.2, -7.1); hydrant(13.2, 14.3);
  for (const [x, z] of [[-1.95, 9.5], [-1.95, -7.1], [1.95, -7.1]]) { b.cyl(x, 0, z, .17, .03, .5, 6, C.coral); b.cyl(x, .2, z, .115, .09, .1, 6, C.white, { open: true }); b.box(x, 0, z, .36, .04, .36, C.coral); b.round(x, z, .15); }
  // 郵筒（綠紅一對）
  b.box(-11.7, 0, 14.6, .5, 1.05, .42, '#4f8a68'); b.prism([[14.39, 1.05], [14.81, 1.05], [14.75, 1.2], [14.45, 1.2]], -11.7, .5, '#4f8a68'); b.card(-11.7, .8, 14.815, .34, .05, C.ink, { edge: 0 }); b.box(-11.12, 0, 14.6, .5, 1.05, .42, '#d0574a'); b.prism([[14.39, 1.05], [14.81, 1.05], [14.75, 1.2], [14.45, 1.2]], -11.12, .5, '#d0574a'); b.card(-11.12, .8, 14.815, .34, .05, C.ink, { edge: 0 }); b.block(-11.4, 14.6, 1.2, .45); b.soft(-11.4, 14.6, 1, .4, .25, .32);
  bench(b, -5.6, 14.9, 1.6);
  // 轉角交通錐柱、反光鏡
  b.cyl(-3.0, 0, -1.0, .05, .05, 2.4, 6, C.mustard); b.round(-3, -1, .1); b.at(-2.95, 2.45, -.95, .5, () => { b.cyl(0, 0, 0, .001, .001, .001, 3, C.coral); b.face(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * .4, Math.sin(a) * .4, 0]; }), C.coral); b.face(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * .32, Math.sin(a) * .32, .02]; }), C.glass); });

  // ---- 遠方的紙房子
  const pals = [{ wall: '#e6cfae', roof: '#c98a6b', accent: C.teal }, { wall: '#d3cfc0', roof: '#b9b09c', accent: C.coral }, { wall: '#c4d2bd', roof: '#c3b48f', accent: C.mustard }, { wall: '#e2bfae', roof: '#cbb79a', accent: C.sage }, { wall: '#bccbd4', roof: '#c5bba6', accent: C.brick }];
  let i = 0; const far = (x, z, w, d, f, gb) => house(b, x, z, w, d, f, pals[i++ % 5], { plain: true, solid: false, gable: gb, pat: 0 });
  for (const s of [-1, 1]) { far(s * 27.6, -13, 6, 6, 3); far(s * 34.5, -13, 6, 6, 2, 1.4); far(s * 27.4, 4.0, 5.6, 5, 1, 1.4); far(s * 34, 4, 6, 5, 1); }
  for (let x = -32; x <= 32; x += 6.4) if (Math.abs(x) > .1) far(x, -23.5, 5.2, 5, 2 + (i % 2), i % 3 ? 0 : 1.5); else far(x, -23.5, 5.2, 5, 2, 1.5);
  for (const [x, z] of [[-24.6, -7.8], [24.4, -8], [-24.4, 8], [24.2, 7.6], [-1.2, -19.6], [2.2, -19.3], [-11.5, -17.5], [13, -17.8], [-26, 25], [-17, 26], [-6, 25.5], [6, 26.5], [15, 25], [25, 26]]) { const n = b.rounds.length; tree(b, x, z, b.r(.8, 1.1), Math.floor(b.r(2))); b.rounds.length = n; }
  // 邊界：矮花箱
  for (const s of [-1, 1]) for (const z of [-7.9, -4.1, 7.9, 11.3, 14.6]) { b.box(s * 23.3, 0, z, .5, .5, 2.1, C.paper, { top: C.soil }); for (let k = 0; k < 5; k++) b.ball(s * 23.3, .62, z - .85 + k * .42, .25, b.pick([C.leaf, C.leafL, C.leafD, C.coral]), { low: true, layer: 'leaf' }); }
  // 貓
  b.at(-4.1, 0, 7.4, .5, () => { b.box(0, 0, 0, .7, .55, .5, C.kraft); b.prism([[-.16, .55], [.16, .55], [.13, .82], [-.08, .92]], 0, .24, '#f0a95e'); b.box(0, .84, .13, .25, .2, .2, '#f0a95e'); for (const s of [-1, 1]) b.face([[s * .11 - .05, 1.03, .13], [s * .11 + .05, 1.03, .13], [s * .11, 1.14, .13]], '#e08d44', { layer: 'thin' }); for (const s of [-1, 1]) b.card(s * .06, .92, .234, .03, .045, C.ink, { edge: 0 }); b.card(0, .87, .235, .05, .025, C.coral, { edge: 0 }); b.block(0, 0, .7, .5); });

  // 手寫公告（和小怡一起貼的），一開始看不到
  const notice = (tag, x, y, z, ry, tilt) => b.tagged(tag, () => b.at(x, y, z, ry, () => { b.card(0, 0, 0, 1.0, 1.24, '#fffaf0', {}); b.sign(0, .04, .012, .92, 1.16, (g, w, h) => { plate(g, w, h, '#fffaf0'); g.save(); g.translate(w * .06, h * .05); shelterSign(g, w * .88, h * .3); g.restore(); txt(g, '沒網路，聽廣播', w / 2, h * .48, w * .115, '#4a4550', 800); txt(g, '投降是假消息', w / 2, h * .62, w * .13, '#b84d27', 900); txt(g, '警報響', w / 2, h * .77, w * .115, '#4a4550', 800); txt(g, '去轉角的大樓', w / 2, h * .9, w * .125, '#2d4569', 900); }, { ppm: 170 }); for (const q of [-.42, .42]) b.card(q, 1.14, .02, .2, .09, C.yellow, { edge: 0 }); }, 1, 0, tilt));
  notice('p1', 1.6, .85, -17.53, 0, .05); notice('p2', H + 2.65, .75, -9.5, 0, -.06);
  b.at(1.95, 0, 1.4, 0, () => { b.soft(.75, 0, 1.0, .2, .2, .3); for (const q of [.3, 1.2]) b.box(q, 0, 0, .08, 1.9, .08, C.woodD); b.box(.75, .62, 0, 1.12, 1.3, .06, C.woodL); }); b.block(2.7, 1.4, 1.2, .2); notice('p3', 2.7, .65, 1.445, 0, .04);

  // 還沒貼的位置：小怡先用黃膠帶圈起四個角
  const tape = (i, x, y, z) => b.tagged('q' + i, () => { for (const s of [-1, 1]) for (const [v, k] of [[y + .02, 1], [y + 1.22, -1]]) { b.card(x + s * .38, v - (k > 0 ? 0 : .11), z, .3, .11, C.yellow, { edge: 0 }); b.card(x + s * .475, v - (k > 0 ? 0 : .3), z, .11, .3, C.yellow, { edge: 0 }); } });
  tape(1, 1.6, .85, -17.52); tape(2, H + 2.65, .75, -9.49); tape(3, 2.7, .65, 1.45);

  b.side(2027, () => townLater(b));

  return {
    size: { w: 46, d: 36 }, bounds: [-22.9, 22.9, -17.2, 15.95], view: { dist: 15.4, height: 14.6, fov: 40 },
    spots: { entry: [H - .5, -7.3, 0], homeDoor: [H - .5, -7.3, 0], chenDoor: [N, 7.5, 0], storeDoor: [M - .25, 9.0, 0], centerDoor: [K, 9.0, 0], schoolDoor: [S, -7.7, 0], shelterDoor: [D - .2, -7.2, 0], park: [px, 4.3, 0], corner: [3.3, 7.3, 0], cornerIn: [2.75, 5.5, .3], busStop: [6.1, 14.5, 0], alley: [0, -13, 0], gate: [-5.2, -7.0, -.5], kerb: [-3.4, 14.4, 2.2], benchSeat: [8.75, 2.42, 0, 'chair'], benchSide: [9.9, 3.2, -.6], alleyMate: [.95, -12.9, -.3],
      signal: [-9, 15.2, 0], chenWin: [-5.9, 8.3, 0], yiWin: [.95, -12.2, 0], storeWin: [-16.2, 8.6, 0], centerWin: [20.2, 8.6, 0], shelterWin: [20.3, -7.9, 0], pigeon: [3.2, 5.4, 0], mirror: [-2.95, .1, 0], laundry: [-4.0, -7.0, 0], gateFront: [-17.3, -6.0, PI], gapTop: [-11.9, -1.0, 0], gapBottom: [-11.9, 7.4, 0], busDoor: [6.55, 13.55, .1], frogSide: [5.35, 13.95, .95], busSide: [8.15, 14.3, -.45], meetA: [4.75, 14.35, 1.2], meetB: [4.0, 14.75, 1.15], meetC: [3.3, 14.2, 1.1], reunion: [-17.55, -6.4, 0], seeA: [-18.8, -6.5, .8], seeB: [-18.35, -7.6, .6], seeC: [-16.45, -7.65, -.6], gateSide: [-15.7, -7.0, -.7],  wheel: [-6.2, 8.2, 0], photoA: [3.3, 5.6, 0], photoB: [-2.95, 3.4, 0], photoC: [6.1, 14.5, 0], },
    marks: { wall1: [1.2, -16.0], wall2: [-3.3, -8.4], wall3: [2.8, 2.4], sky: [.2, -9.6], convoyFar: [0, 1.6], gate: [S + .4, -5.6], stop: [6.8, 12.6], ring: [3.2, 4.4], gap: [-11.7, 3.4], start: [8.4, 13.4], arrive: [6.2, 12.9], peer: [5.9, 14.2], lights: [0, -.6], lightsSchool: [-17.3, -9.4], lightsFar: [9.8, -9.4] },
    doors: [
      { id: 'home', x: H - .5, z: -8.9, to: 'home', label: '我家', ox: H - .5, oy: 0, oz: -9.4, ow: 1.5, oh: 2.4 },
      { id: 'store', x: M - .25, z: 7.3, to: 'store', label: '林記雜貨', ox: M - .25, oy: 0, oz: 6.9, ow: 2.0, oh: 2.5 },
      { id: 'center', x: K, z: 7.1, to: 'center', label: '里民活動中心', ox: K, oy: 0, oz: 6.8, ow: 2.1, oh: 2.5 },
      { id: 'school', x: S, z: -9.2, to: 'school', label: '國小', ox: S, oy: 0, oz: -9.2, ow: 2.6, oh: 3.0 },
      { id: 'shelter', x: D - .2, z: -8.9, to: 'shelter', label: '公寓大樓地下室', ox: D - .2, oy: 0, oz: -9.4, ow: 2.6, oh: 3.6 },
    ],
    props: [
      { id: 'sign', x: 13.4, z: -6.95, label: '防空避難標示', o: [13.4, 0, -7.6, 1.0, 2.7, .5] },
      { id: 'notice', x: 14.3, z: 8.2, label: '里辦公告欄', o: [14.3, 0, 7.5, 1.7, 2.2, .5] },
      { id: 'bench', x: 8.5, z: 3.0, label: '公園長椅', o: [8.5, 0, 2.3, 1.8, 1.1, .7] },
      { id: 'wall1', x: 2.4, z: -16.6, label: '巷尾的牆', o: [1.6, .7, -17.5, 1.2, 1.5, .3] },
      { id: 'wall2', x: -3.35, z: -8.7, label: '鐵捲門', o: [-4.1, .6, -9.45, 1.3, 1.5, .3] },
      { id: 'wall3', x: 2.95, z: 2.1, label: '路口的木牌', o: [2.7, .5, 1.45, 1.3, 1.5, .3] },
      { id: 'lampChen', x: -5.9, z: 8.3, label: '陳奶奶家', o: [-4.95, .7, 5.9, 1.6, 1.5, .5] }, { id: 'lampYi', x: .95, z: -12.2, label: '小怡家', o: [2.5, .8, -12.45, .8, 1.4, 1.1] }, { id: 'lampStore', x: -16.2, z: 8.6, label: '林記', o: [-15.7, .5, 7.5, 1.6, 1.5, .8] }, { id: 'lampCenter', x: 20.2, z: 8.6, label: '活動中心', o: [20.85, .7, 6.8, 1.9, 1.7, .5] }, { id: 'lampShelter', x: 20.3, z: -7.9, label: '大樓', o: [20.75, .5, -9.4, 1.7, 1.8, .6] },
      { id: 'scoot', x: 4.2, z: 8.7, label: '擋路的機車', o: [6.2, 0, 8.6, 3.2, 1.2, .8] }, { id: 'pigeon', x: 3.2, z: 5.4, label: '空紙箱', o: [3.2, 0, 4.0, 1.1, 1.0, .9] }, { id: 'gap', x: -11.9, z: 7.4, label: '小路的紙箱', o: [-11.65, 0, 3.6, 2.1, 1.1, 1.3] }, { id: 'wheel', x: -6.2, z: 8.2, label: '輪椅', o: [-5.75, 0, 7.45, .9, 1.1, .9] },
      { id: 'cam1', x: 3.3, z: 5.6, label: '舉著手機的人', o: [3.3, 0, 5.0, .7, 1.8, .7] }, { id: 'cam2', x: -2.95, z: 3.4, label: '舉著手機的人', o: [-2.95, 0, 2.8, .7, 1.8, .7] }, { id: 'cam3', x: 6.1, z: 14.5, label: '舉著手機的人', o: [5.4, 0, 14.3, .7, 1.8, .7] },
    ],
  };
}

// ================================================================ 室內共用
// 房間外面是做紙模型的切割墊，散著尺、鉛筆、色紙
function deskThings(b, w, d) {
  const Y = -.41, n = -d / 2, G = { layer: 'paper' }, sheet = (x, z, W, D, ry, c, y = 0) => b.at(x, Y + y, z, ry, () => { b.box(0, 0, 0, W, .025, D, c, { ...G }); });
  for (const s of [-1, 1]) { b.soft(s * w * .33, n - 9.2, 1.6, 1.6, .3, .3, Y + .003); sheet(s * w * .33, n - 9.2, 1.9, 1.5, .2 * s, C.pink); sheet(s * w * .33 + .3, n - 9.0, 1.8, 1.4, -.15 * s, C.yellow, .026); sheet(s * w * .33 + .1, n - 9.3, 1.5, 1.5, .5 * s, C.sky, .052); }
  b.soft(0, n - 7.3, 6.4, .5, .25, .3, Y + .003); b.at(-.3, Y, n - 7.3, .05, () => { b.box(0, 0, 0, 6.6, .06, .62, C.woodL); for (let i = 0; i < 61; i++) b.flat(-3.1 + i * .103, .31 - (i % 5 ? .07 : .12), .018, i % 5 ? .12 : .22, .064, C.woodD, { edge: 0 }); });
  b.at(1.5, Y, n - 8.7, -.22, () => { b.soft(0, 0, 3.6, .1, .2, .3, .004); b.at(0, .16, 0, 0, () => { b.cyl(0, -1.7, 0, .15, .15, 3.1, 6, C.mustard); b.cyl(0, 1.4, 0, .15, .03, .42, 6, C.cream); b.cyl(0, 1.75, 0, .045, 0, .12, 6, C.ink, { edge: 0 }); b.cyl(0, -1.95, 0, .155, .155, .25, 6, C.steel); b.cyl(0, -2.2, 0, .15, .15, .25, 6, C.coral, { bottom: true }); }, 1, 0, -PI / 2); });
  for (const [x, z, a, c] of [[-2.6, n - 8.7, .4, C.coral], [-1.5, n - 9.5, -.5, C.paper]]) b.at(x, Y, z, a, () => { b.soft(0, 0, .5, .4, .25, .3, .004); b.face([[0, .5, 0], [-.12, .05, .16], [.12, .05, .16]], c, { layer: 'thin' }); for (const s of [-1, 1]) { b.face([[0, .16, .2], [s * .75, .62, -.05], [0, .16, -.22]], c, { layer: 'thin' }); } b.face([[0, .05, .2], [.05, .62, .62], [0, .18, .1]], c, { layer: 'thin' }); b.face([[0, .05, -.15], [.05, .55, -.65], [0, .18, -.1]], c, { layer: 'thin' }); b.face([[-.12, .05, .16], [0, .02, -.3], [.12, .05, .16], [0, .3, 0]], c, { layer: 'thin' }); });
  for (const [x, z, ry, c] of [[-w * .32, d / 2 + 2.6, .3, C.apricot], [w * .3, d / 2 + 3.0, -.4, C.sage], [-w * .12, d / 2 + 4.6, .12, C.lilac]]) { b.soft(x, z, 1.5, 1.3, .25, .28, Y + .003); sheet(x, z, 1.7, 1.5, ry, c); }
  for (let i = 0; i < 26; i++) { const x = b.r(-w * .7, w * .7), z = b.r() < .5 ? n - b.r(6.2, 11) : d / 2 + b.r(1.2, 4.5), a = b.r(TAU), l = b.r(.1, .24), y = Y + .008 + i * .0008; b.face([[x + Math.cos(a) * l, y, z - Math.sin(a) * l], [x + Math.cos(a + 2) * l, y, z - Math.sin(a + 2) * l], [x + Math.cos(a + 4.2) * l, y, z - Math.sin(a + 4.2) * l]], b.pick([C.coral, C.yellow, C.paper, C.sky, C.pink, C.sage]), { layer: 'ground' }); }
}
function room(b, w, d, h, o) {
  const G = { layer: 'ground' };
  const Q = o.hole, cutF = (x, z, W, D, fn) => { if (!Q) return fn(x, z, W, D); const a = x - W / 2, c = x + W / 2, n = z - D / 2, s = z + D / 2; for (const [p, q, r, t] of [[a, Math.min(c, Q[0]), n, s], [Math.max(a, Q[1]), c, n, s], [Math.max(a, Q[0]), Math.min(c, Q[1]), n, Math.min(s, Q[2])], [Math.max(a, Q[0]), Math.min(c, Q[1]), Math.max(n, Q[3]), s]]) if (q - p > .001 && t - r > .001) fn((p + q) / 2, (r + t) / 2, q - p, t - r); };
  cutF(0, 0, 90, 90, (x, z, W, D) => b.flat(x, z, W, D, -.42, o.mat || '#6d8a80', { ...G, edge: 0, jit: 0 }));
  for (let i = -22; i <= 22; i++) { const t = i % 5 ? .018 : .045, L = (x, z, W, D) => b.flat(x, z, W, D, -.417, o.matLine || '#86a297', { ...G, edge: 0, jit: 0 }); cutF(i, 0, t, 60, L); cutF(0, i, 60, t, L); }
  if (!Q) b.soft(0, .1, w + .5, d + .5, 1.1, .5, -.41); cutF(0, 0, w + .7, d + .7, (x, z, W, D) => b.box(x, -.4, z, W, .2, D, C.kraft, { ...G })); cutF(0, 0, w + .46, d + .46, (x, z, W, D) => b.box(x, -.2, z, W, .19, D, C.paper, { ...G }));
  cutF(0, 0, w, d, (x, z, W, D) => b.flat(x, z, W, D, 0, o.floor, { ...G, pat: o.floorPat, jit: 0 }));
  if (!o.plainDesk) deskThings(b, w, d);
  const T = .2, z0 = -d / 2, wall = o.wall, band = o.band || wall, bh = o.bh || 0, wp = o.wallPat || 0;
  // 北牆，openings: [x0,x1,y0,y1] 開窗
  const ops = (o.open || []).slice().sort((a, c) => a[0] - c[0]); let x = -w / 2; const N = (a, c, y0, y1) => { if (c - a < .01 || y1 - y0 < .01) return; const m = (a + c) / 2, W = c - a; const lo = Math.max(y0, 0), mid = Math.min(Math.max(bh, lo), y1); if (mid > lo) b.box(m, lo, z0 - T / 2, W, mid - lo, T, band, { skip: 'new' + (mid < y1 ? 't' : ''), pat: o.bandPat ?? wp, edge: 0 }); if (y1 > mid) b.box(m, mid, z0 - T / 2, W, y1 - mid, T, wall, { skip: 'new' + (y1 < h ? 't' : ''), pat: wp, top: C.paper, edge: 0, topPat: 0 }); };
  for (const [a, c, y0, y1] of ops) { N(x, a, 0, h); N(a, c, 0, y0); N(a, c, y1, h); x = c; } N(x, w / 2, 0, h);
  b.box(0, h, z0 - T / 2, w + T * 2, .05, T + .04, C.paper);
  // 兩側牆，往鏡頭斜切下來
  for (const s of [-1, 1]) { const X = s * w / 2, lo = .3, cut = o.cut ?? z0 + d * .5; const q = [[X, 0, z0], [X, 0, d / 2], [X, lo, d / 2], [X, h, cut], [X, h, z0]], cen = s > 0 ? (p) => p : (p) => p.slice().reverse();
    b.face(cen([[X, 0, z0], [X, 0, cut], [X, h, cut], [X, h, z0]]), wall, { pat: s < 0 ? wp : 0, edge: 0 }); b.face(cen([[X, 0, cut], [X, 0, d / 2], [X, lo, d / 2], [X, h, cut]]), wall, { edge: 0 });
    if (bh) { b.face(cen([[X - s * .006, 0, z0], [X - s * .006, 0, cut + (d / 2 - cut) * (1 - (bh - lo) / (h - lo))], [X - s * .006, bh, cut + (d / 2 - cut) * (1 - (bh - lo) / (h - lo))], [X - s * .006, bh, z0]]), band, { edge: 0 }); b.face(cen([[X - s * .006, 0, cut + (d / 2 - cut) * (1 - (bh - lo) / (h - lo))], [X - s * .006, 0, d / 2], [X - s * .006, lo, d / 2], [X - s * .006, bh, cut + (d / 2 - cut) * (1 - (bh - lo) / (h - lo))]]), band, { edge: 0 }); }
    const Y = s * (w / 2 + T), rev = s < 0 ? (p) => p : (p) => p.slice().reverse(); b.face(rev(q.map((p) => [Y, p[1], p[2]])), C.paper); // 外側
    b.face([[Math.min(X, Y), lo, d / 2], [Math.max(X, Y), lo, d / 2], [Math.max(X, Y), h, cut], [Math.min(X, Y), h, cut]], C.white); b.face([[Math.min(X, Y), h, cut], [Math.max(X, Y), h, cut], [Math.max(X, Y), h, z0 - T], [Math.min(X, Y), h, z0 - T]], C.white); b.face([[Math.min(X, Y), 0, d / 2], [Math.max(X, Y), 0, d / 2], [Math.max(X, Y), lo, d / 2], [Math.min(X, Y), lo, d / 2]], C.white);
    b.box(X - s * .03, 0, 0, .06, .12, d, o.skirt || C.white, { edge: 0 }); }
  b.box(0, 0, z0 + .03, w, .12, .06, o.skirt || C.white, { edge: 0 });
  b.soft(0, z0, w, .1, .55, .3, .008); b.soft(-w / 2, 0, .1, d, .45, .25, .008); b.soft(w / 2, 0, .1, d, .45, .25, .008);
  // 南邊矮切邊＋門口
  const dr = o.door; if (dr !== undefined) { const g = o.gap || 1.5; for (const [a, c] of [[-w / 2 - T, dr - g / 2], [dr + g / 2, w / 2 + T]]) b.box((a + c) / 2, 0, d / 2 + T / 2, c - a, .3, T, wall, { top: C.white }); for (const s of [-1, 1]) b.box(dr + s * (g / 2 + .05), 0, d / 2 + T / 2, .16, .62, T + .08, o.jamb || C.woodL, { top: C.white }); b.box(dr, -.02, d / 2 + T / 2, g, .035, T, o.jamb || C.woodL); b.box(dr, 0, d / 2 - .32, g * .78, .025, .52, o.rug || C.coral); b.box(dr, .024, d / 2 - .32, g * .66, .006, .4, o.rug2 || C.apricot); b.flat(dr, d / 2 + 1.0, g + .3, 1.4, -.19, C.walk, { ...G, pat: PAT.pave }); }
  else b.box(0, 0, d / 2 + T / 2, w + T * 2, .3, T, wall, { top: C.white });
}
function roomWindow(b, x, y, w, h, z0, o = {}) { // 透光的窗（窗外是紙片風景）
  b.at(x, y, z0, 0, () => { b.card(0, -.1, -.3, w + .5, h + .3, '#bcdde2', { layer: 'sky', edge: 0, jit: 0 }); for (let i = 0; i < 4; i++) { const W = w / 3.4; b.card(-w / 2 + W * (i + .3), 0, -.28 + (i % 2) * .02, W, h * [.36, .55, .3, .46][i], ['#cfc3ad', '#dcb9a0', '#b7c49a', '#bcc7cc'][i], { layer: 'sky', edge: 0 }); }
    for (const s of [-1, 1]) b.box(s * w / 2, 0, -.04, .09, h, .22, o.frame || C.white, { skip: 'n' }); b.box(0, h - .04, -.04, w + .16, .09, .22, o.frame || C.white, { skip: 'n' }); b.box(0, 0, -.06, .06, h, .06, o.frame || C.white, { skip: 'n' }); b.box(0, -.07, .06, w + .3, .08, .34, o.frame || C.white, { skip: 'n' });
    if (o.curtain) { b.rod([-w / 2 - .35, h + .16, .1], [w / 2 + .35, h + .16, .1], .025, C.woodD); for (const s of [-1, 1]) { const cw = o.cw || .5; for (let i = 0; i < 4; i++) b.box(s * (w / 2 + .22 - i * cw / 4), -.35, .1 + (i % 2) * .05, cw / 4 + .01, h + .48, .03, o.curtain, { edge: 0, jit: .05 }); } } });
  const z = z0 + .06, f = .5; b.beam([[x - w * .5 + f, .011, z + 2.7], [x + w * .5 + f, .011, z + 2.7], [x + w * .45, .011, z + .55], [x - w * .45, .011, z + .55]], [.25, .25, .75, .75]);
}
const frameArt = (b, x, y, z, w, h, draw, fc = C.woodL) => { b.box(x, y, z + .02, w + .1, h + .1, .04, fc, { skip: 'n' }); b.sign(x, y + .05, z + .046, w, h, draw, { ppm: 170 }); };
const kidArt = (k) => (g, w, h) => { plate(g, w, h, ['#fdf5e0', '#e9f1ea', '#fbe9dd', '#eef0f6'][k % 4]); const s = Math.min(w, h); if (k % 4 === 0) { g.fillStyle = '#f2c95a'; g.beginPath(); g.arc(w * .75, h * .28, s * .14, 0, TAU); g.fill(); g.fillStyle = '#dd7d62'; g.beginPath(); g.moveTo(w * .15, h * .55); g.lineTo(w * .38, h * .3); g.lineTo(w * .6, h * .55); g.fill(); g.fillStyle = '#e8b98a'; g.fillRect(w * .2, h * .55, w * .35, h * .3); g.fillStyle = '#7fa668'; g.fillRect(0, h * .85, w, h * .15); } else if (k % 4 === 1) { g.fillStyle = '#6d95b5'; g.beginPath(); g.ellipse(w * .45, h * .5, w * .28, h * .2, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(w * .68, h * .5); g.lineTo(w * .9, h * .3); g.lineTo(w * .9, h * .7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(w * .3, h * .45, s * .05, 0, TAU); g.fill(); } else if (k % 4 === 2) { for (let i = 0; i < 3; i++) { g.fillStyle = ['#dd7d62', '#5f9e9b', '#e3ab4a'][i]; g.beginPath(); g.arc(w * (.24 + i * .26), h * .4, s * .1, 0, TAU); g.fill(); g.fillRect(w * (.17 + i * .26), h * .5, w * .14, h * .3); } } else { g.strokeStyle = '#7fa668'; g.lineWidth = s * .05; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w * (.25 + i * .25), h * .9); g.lineTo(w * (.25 + i * .25), h * .45); g.stroke(); g.fillStyle = ['#dd7d62', '#f2c95a', '#b7a9c9'][i]; for (let q = 0; q < 5; q++) { g.beginPath(); g.arc(w * (.25 + i * .25) + Math.cos(q * 1.257) * s * .08, h * .38 + Math.sin(q * 1.257) * s * .08, s * .06, 0, TAU); g.fill(); } } } };
function chair(b, x, z, ry, c = C.woodL, seat = C.coral) { b.soft(x, z, .36, .36, .15, .28); b.at(x, 0, z, ry, () => { for (const i of [-.17, .17]) for (const j of [-.17, .17]) b.box(i, 0, j, .05, .42, .05, c, { edge: 0 }); b.box(0, .42, 0, .44, .05, .44, seat); for (const i of [-.17, .17]) b.box(i, .47, -.19, .05, .42, .05, c, { edge: 0 }); b.box(0, .7, -.19, .42, .17, .05, c); b.block(0, 0, .42, .42); }); }
function stairsUp(b, x, z, w, n, rise, run, c, o = {}) { for (let i = 0; i < n; i++) { b.box(x + run * (i + .5), 0, z, run, rise * (i + 1), w, c, { top: o.top || C.paper, skip: o.skip ?? 'nw' }); b.face([[x + run * i - .002, rise * i, z - w / 2], [x + run * i - .002, rise * i, z + w / 2], [x + run * i - .002, rise * (i + 1), z + w / 2], [x + run * i - .002, rise * (i + 1), z - w / 2]], c, {}); b.flat(x + run * (i + .1), z, run * .12, w * .96, rise * (i + 1) + .004, o.nose || C.yellow, { edge: 0 }); } }
function goods(b, x, y, z, w, layer, h = [.16, .34], cols) { let a = x - w / 2; while (a < x + w / 2 - .1) { const ww = b.r(.11, .22), hh = b.r(...h), c = b.pick(cols || [C.coral, C.yellow, C.teal, C.sage, C.white, C.lilac, C.apricot, C.sky, C.brick]); if (b.r() < .3) { b.cyl(a + ww / 2, y, z, ww * .45, ww * .45, hh, 6, c, { layer }); b.cyl(a + ww / 2, y + hh * .3, z, ww * .46, ww * .46, hh * .35, 6, C.paper, { layer, open: true, edge: 0 }); } else { b.box(a + ww / 2, y, z, ww * .9, hh, .2, c, { layer, skip: 'n' }); b.card(a + ww / 2, y + hh * .3, z + .104, ww * .6, hh * .3, C.paper, { layer, edge: 0 }); } a += ww + .015; } }

// ================================================================ 家
function buildHome(b) {
  const w = 9.6, d = 7.8, zn = -d / 2;
  room(b, w, d, 2.9, { floor: '#d9a874', floorPat: PAT.plank, wall: '#f4e3c4', band: '#a9c0a8', bh: 1.0, skirt: C.paper, open: [[-1.75, .05, 1.05, 2.35]], door: 3.2, rug: C.tealD, rug2: C.sage });
  b.box(0, 1.0, zn + .02, 1, .001, .001, C.paper); for (const [a, c] of [[-4.8, -1.75], [.05, 4.8]]) b.box((a + c) / 2, .98, zn + .025, c - a, .06, .05, C.paper, { edge: 0 });
  roomWindow(b, -.85, 1.05, 1.8, 1.3, zn, { curtain: '#e8a98c', cw: .42 });
  // 廚房（西北角）
  b.soft(-3.4, zn + .35, 2.8, .7, .25, .35); b.box(-3.75, 0, zn + .33, 1.95, .84, .62, '#7fa59a'); for (let i = 0; i < 4; i++) { b.card(-4.47 + i * .48, .1, zn + .645, .42, .66, '#8fb4a8'); b.box(-4.32 + i * .48, .62, zn + .66, .04, .1, .03, C.yellow, { edge: 0 }); } b.box(-3.75, .84, zn + .34, 2.02, .07, .68, C.paper);
  b.box(-4.25, .91, zn + .35, .72, .07, .44, C.ink); for (const s of [-1, 1]) b.cyl(-4.25 + s * .18, .98, zn + .35, .12, .12, .03, 8, C.steelD); b.cyl(-4.43, 1.0, zn + .35, .15, .17, .16, 9, C.coral, { top: '#8d4438' }); b.rod([-4.3, 1.1, zn + .4], [-4.02, 1.14, zn + .52], .02, C.woodD); b.box(-4.25, 1.85, zn + .28, .84, .16, .5, C.steel, { bottom: true }); b.box(-4.25, 2.0, zn + .16, .3, .9, .26, C.steel);
  b.box(-3.2, .905, zn + .33, .62, .02, .42, C.steelD); b.rod([-3.2, .92, zn + .1], [-3.2, 1.22, zn + .12], .02, C.steel); b.rod([-3.2, 1.22, zn + .12], [-3.2, 1.17, zn + .32], .02, C.steel);
  b.box(-3.05, 1.72, zn + .16, 1.05, .62, .3, '#f8efda', { bottom: true }); b.card(-3.31, 1.77, zn + .315, .48, .52, '#fdf6e6'); b.card(-2.79, 1.77, zn + .315, .48, .52, '#fdf6e6'); for (let i = 0; i < 5; i++) b.rod([-3.48 + i * .2, 1.66, zn + .1], [-3.48 + i * .2, 1.4, zn + .1], .018, b.pick([C.steelD, C.woodD, C.coral]));
  b.box(-2.3, 0, zn + .36, .78, 1.85, .68, '#eef0e6'); b.card(-2.3, .06, zn + .705, .72, 1.12, '#f6f6ec'); b.card(-2.3, 1.22, zn + .705, .72, .58, '#f6f6ec'); b.box(-2.0, .8, zn + .74, .04, .3, .05, C.steelD, { edge: 0 }); b.box(-2.0, 1.3, zn + .74, .04, .24, .05, C.steelD, { edge: 0 }); b.sign(-2.42, 1.42, zn + .712, .24, .26, kidArt(0), { ppm: 170 }); b.sign(-2.36, .82, zn + .712, .2, .2, kidArt(1), { ppm: 170 }); b.box(-2.3, 1.85, zn + .4, .5, .28, .4, C.kraft); b.block(-3.3, zn + .35, 3.0, .7);
  // 窗下小櫃、收音機
  b.soft(-.85, zn + .25, 1.5, .4, .2, .32); b.box(-.85, 0, zn + .27, 1.6, .72, .46, C.woodL, { pat: PAT.plank }); for (let i = 0; i < 3; i++) { b.card(-1.37 + i * .52, .1, zn + .505, .46, .5, '#e4bd8b'); b.cyl(-1.37 + i * .52, .33, zn + .51, .03, .03, .04, 5, C.woodD, { edge: 0 }); } b.block(-.85, zn + .27, 1.6, .5);
  b.tagged('myRadio', () => b.at(-.72, .722, zn + .3, .1, () => radioArt(b)));
  pot(b, -1.42, .72, zn + .28, .75, 1); b.box(-.2, .72, zn + .28, .22, .3, .02, C.woodD); 
  // 電視
  b.soft(1.55, zn + .28, 2, .45, .25, .35); b.box(1.55, 0, zn + .3, 2.1, .46, .48, C.woodD, { pat: PAT.plank }); b.card(1.0, .07, zn + .545, .9, .3, C.wood); b.card(2.1, .07, zn + .545, .9, .3, C.wood); b.block(1.55, zn + .3, 2.1, .5); b.box(1.55, .46, zn + .3, .5, .06, .26, C.ink); b.box(1.55, .54, zn + .3, 1.42, .86, .08, '#3b3844'); b.box(2.45, .46, zn + .3, .16, .24, .16, C.sage); b.ball(2.45, .82, zn + .3, .15, C.leaf, { low: true, layer: 'leaf' }); for (let i = 0; i < 3; i++) b.box(.66, .46 + i * .05, zn + .32, .24, .05, .3, [C.coral, C.teal, C.mustard][i]);
  // 牆上
  b.tagged('myPhoto', () => frameArt(b, 3.15, 1.75, zn, .52, .4, familyArt)); frameArt(b, 3.85, 1.5, zn, .3, .36, kidArt(2), C.paper); frameArt(b, 3.86, 2.05, zn, .3, .26, kidArt(3), C.teal);
  b.box(.42, 1.62, zn + .02, .4, .6, .03, C.white, { skip: 'n' }); b.sign(.42, 1.64, zn + .042, .37, .56, (g, W, H) => { plate(g, W, H, '#fffaf0'); g.fillStyle = '#dd7d62'; g.fillRect(0, 0, W, H * .22); txt(g, '日曆', W / 2, H * .11, H * .13, '#fff6e2', 800); g.fillStyle = '#4a4550'; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) g.fillRect(W * (.1 + c * .14), H * (.33 + r * .16), W * .07, H * .05); }, { ppm: 190 });
  b.at(1.55, 2.3, zn + .03, 0, () => { b.face(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * .25, Math.sin(a) * .25, 0]; }), C.teal); b.face(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * .2, Math.sin(a) * .2, .012]; }), C.white); b.card(0, 0, .02, .02, .15, C.ink, { edge: 0 }); b.box(.05, -.01, .025, .11, .02, .002, C.ink, { edge: 0 }); });
  // 書櫃與書桌（東北角）
  b.soft(4.05, zn + .25, 1.1, .4, .2, .3); b.box(4.1, 0, zn + .22, 1.15, 1.35, .38, C.woodL, {}); for (let r = 0; r < 3; r++) { b.card(4.1, .08 + r * .43, zn + .412, 1.04, .37, C.woodD, { edge: 0 }); let a = 3.62; while (a < 4.5) { const t = b.r(.05, .1); b.box(a + t / 2, .08 + r * .43, zn + .38, t, b.r(.22, .34), .12, b.pick([C.coral, C.teal, C.yellow, C.navy, C.sage, C.paper, C.lilac]), { skip: 'n' }); a += t + .006; } } b.box(4.1, 1.35, zn + .22, .4, .22, .26, C.kraft); b.block(4.1, zn + .22, 1.15, .4);
  // 沙發（東牆）
  b.soft(4.2, -.75, .9, 2.2, .3, .35); b.at(4.25, 0, -.75, -PI / 2, () => { b.box(0, .06, 0, 2.3, .34, .92, '#6f9f9c'); b.box(0, .4, -.32, 2.3, .5, .28, '#6f9f9c'); for (const s of [-1, 1]) { b.box(s * 1.06, .06, 0, .22, .56, .93, '#5f8f8d'); b.box(s * .47, .4, .1, .9, .14, .62, '#83b0ab'); } b.at(-.72, .58, -.05, .3, () => b.box(0, 0, 0, .4, .36, .12, C.mustard), 1, -.3); b.at(.72, .58, -.05, -.3, () => b.box(0, 0, 0, .4, .36, .12, C.coral), 1, -.3); b.block(0, 0, 2.3, .95); });
  b.at(1.95, 0, -1.0, 0, () => { b.box(0, .0, 0, 2.7, .012, 1.9, '#c8715a', { layer: 'ground' }); b.box(0, .012, 0, 2.4, .006, 1.6, C.cream, { layer: 'ground' }); b.box(0, .018, 0, 2.1, .006, 1.3, '#d98d72', { layer: 'ground' }); }); // 地毯
  b.soft(2.5, -1.0, .6, .9, .2, .3, .03); b.box(2.5, .34, -1.0, .72, .06, 1.1, C.woodL); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(2.5 + i * .28, 0, -1.0 + j * .46, .06, .34, .06, C.woodD, { edge: 0 }); b.box(2.45, .4, -1.2, .26, .025, .34, C.sky); b.cyl(2.62, .4, -.7, .05, .06, .11, 7, C.paper); b.block(2.5, -1.0, .72, 1.1);
  // 餐桌
  const tx = -1.55, tz = .55; b.soft(tx, tz, 1.5, .95, .3, .35); b.box(tx, .66, tz, 1.75, .07, 1.1, C.woodL, { pat: PAT.plank }); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(tx + i * .74, 0, tz + j * .42, .08, .66, .08, C.wood, { edge: 0 }); b.box(tx, .73, tz, .5, .008, 1.12, C.coral, { edge: 0 }); b.box(tx, .73, tz, .4, .012, 1.13, C.cream);
  b.cyl(tx, .74, tz, .1, .19, .09, 9, C.teal, { top: C.paper }); for (let i = 0; i < 4; i++) b.ball(tx + b.r(-.09, .09), .85, tz + b.r(-.09, .09), .065, b.pick([C.mustard, C.coral]), { low: true, wob: 0 }); for (const [i, j] of [[-.5, -.28], [.5, -.28], [-.5, .28], [.5, .28]]) { b.cyl(tx + i, .73, tz + j, .06, .11, .06, 8, C.white, { top: C.cream }); b.box(tx + i + .17, .73, tz + j, .015, .012, .24, C.woodD, { edge: 0 }); }
  b.block(tx, tz, 1.75, 1.1); chair(b, tx - .45, tz - .85, 0, C.wood, C.teal); chair(b, tx + .45, tz - .85, 0, C.wood, C.mustard); chair(b, tx - .45, tz + .87, PI, C.wood, C.coral); chair(b, tx + .45, tz + .87, PI, C.wood, C.teal);
  // 水、避難包、玄關
  b.soft(-4.3, 1.7, .5, 1.2, .2, .3); for (const [i, j] of [[0, 0], [0, .42], [0, .84], [.36, .2]]) { b.cyl(-4.45 + i, 0, 1.25 + j, .16, .16, .36, 8, '#a8d2dc'); b.cyl(-4.45 + i, .36, 1.25 + j, .16, .05, .1, 8, '#c5e2e7'); b.cyl(-4.45 + i, .46, 1.25 + j, .05, .05, .06, 6, C.blue); b.cyl(-4.45 + i, .14, 1.25 + j, .165, .165, .12, 8, C.white, { open: true, edge: 0 }); } b.block(-4.3, 1.65, .75, 1.25);
  b.box(-4.45, 0, -.9, .6, 1.95, 1.0, C.wood); b.face([[-4.145, .06, -.43], [-4.145, .06, -1.37], [-4.145, 1.88, -1.37], [-4.145, 1.88, -.43]], C.woodL); b.box(-4.13, .8, -.9, .03, .3, .04, C.yellow, { edge: 0 }); b.block(-4.45, -.9, .65, 1.0); // 衣櫃
  b.soft(4.35, 1.75, .6, 1.4, .2, .3); b.box(4.5, 0, 1.75, .5, .7, 1.5, C.woodL, { pat: PAT.plank }); for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) { b.box(4.24, .1 + r * .3, 1.28 + i * .46, .06, .11, .26, b.pick([C.coral, C.white, C.navy, C.yellow]), {}); } b.block(4.5, 1.75, .5, 1.5);
  b.at(4.46, .7, 1.5, -PI / 2, () => { b.prism([[-.16, 0], [.16, 0], [.16, .42], [.05, .56], [-.16, .56]], 0, .42, C.coral); b.box(0, .06, .19, .32, .24, .08, '#c7634b'); b.box(0, .22, .235, .2, .03, .01, C.yellow, { edge: 0 }); b.rod([-.07, .56, -.02], [.07, .56, -.02], .02, C.ink); for (const s of [-1, 1]) b.box(s * .13, .04, -.18, .06, .46, .04, C.ink, { edge: 0 }); }); b.cyl(4.45, .7, 2.2, .1, .1, .22, 7, C.sage); b.cyl(4.55, 0, 2.85, .14, .16, .5, 8, C.teal, { top: C.ink }); b.rod([4.5, .1, 2.85], [4.45, .95, 2.8], .03, C.navy); b.rod([4.6, .1, 2.88], [4.62, .92, 2.95], .03, C.mustard); b.round(4.55, 2.85, .2);
  // 電風扇、玩具
  b.cyl(.55, 0, -2.65, .17, .15, .05, 8, C.sky); b.rod([.55, .05, -2.65], [.55, .75, -2.65], .02, C.steel); b.at(.55, .85, -2.62, .2, () => { b.cyl(0, 0, 0, .001, .001, .001, 3, C.sky); b.face(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return [Math.cos(a) * .22, Math.sin(a) * .22, 0]; }), '#cfe2e4', { layer: 'thin' }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; b.face([[0, 0, .02], [Math.cos(a) * .18, Math.sin(a) * .18, .02], [Math.cos(a + .8) * .18, Math.sin(a + .8) * .18, .02]], C.blue, { layer: 'thin' }); } }); b.round(.55, -2.65, .2);
  for (const [x, z, c] of [[1.2, -.6, C.coral], [1.42, -.42, C.yellow], [1.1, -.35, C.teal]]) b.at(x, .02, z, b.r(2), () => b.box(0, 0, 0, .13, .13, .13, c));
  b.at(-3.6, 0, 3.0, 0, () => { b.cyl(0, 0, 0, .3, .26, .36, 8, C.woodL); }); pot(b, -4.35, 0, 3.2, 1.7, 1); b.round(-4.35, 3.2, .35); b.round(-3.6, 3, .3);
  // 蠟燭燈（停電夜晚）
  b.cyl(tx + .02, .74, tz - .4, .09, .09, .04, 8, C.steelD); b.cyl(tx + .02, .78, tz - .4, .07, .07, .16, 8, '#ffe1a0', { glow: .3 });
  b.side(2028, () => homeLater(b));
  return {
    size: { w, d }, bounds: [-w / 2, w / 2, zn, d / 2], view: { dist: 11.4, height: 10.4, fov: 40 }, lampAt: [-.4, 2.7, .2], lantern: [tx, 1.95, tz - .1],
    tv: [1.55, .97, zn + .345, 1.3, .74],
    marks: { doorRow: [2.45, 2.95], dinner: [tx + .12, tz + .1], beds: [1.3, 1.5], lamps: [1.7, -.6], room: [0, .6] }, torch: { table: [tx - .02, .74, tz], lie: [2.42, .43, -.86] },
    spots: { seat1: [tx - .45, tz - .84, 0, 'chair'], seat2: [tx + .45, tz - .84, 0, 'chair'], seat3: [tx - 1.32, tz + .05, PI / 2, 'chair', 1], seat4: [tx + 1.32, tz + .05, -PI / 2, 'chair', 1], seat5: [tx + .45, tz + .86, PI, 'chair'], entry: [3.2, 2.35, PI], sofa: [3.2, .1, PI / 2], table: [-.2, .6, -PI / 2], radio: [-.72, -2.75, PI], tv: [1.6, -2.6, PI], kitchen: [-3.0, -2.55, PI], door: [2.4, 2.9, 0], window: [-1.45, -2.75, PI], bedDad: [.1, 1.72, 0], bedMom: [.9, 1.72, 0], bedBro: [1.7, 1.66, 0], bedMe: [2.5, 1.7, 0], putDoor: [3.55, 2.75, .6], putSofa: [3.2, .35, PI], putTable: [.1, .2, -PI / 2], putWater: [-2.95, 1.6, -PI / 2], lampmake: [1.75, -.7, PI / 2], fridge: [-2.3, -2.7, PI], photo: [3.0, -2.75, PI] },
    door: { x: 3.2, z: 3.5, label: '出門', toSpot: 'homeDoor' },
    props: [
      { id: 'radio', x: -.72, z: -2.95, label: '收音機', o: [-.72, .6, zn + .3, .8, .9, .5] }, { id: 'tv', x: 1.55, z: -2.95, label: '電視', o: [1.55, .3, zn + .3, 1.6, 1.3, .5] },
      { id: 'water', x: -3.5, z: 1.7, label: '儲水', o: [-4.3, 0, 1.65, .9, .8, 1.4] }, { id: 'bag', x: 3.85, z: 1.6, label: '避難包', o: [4.45, .5, 1.55, .7, 1.0, .8] }, { id: 'window', x: -1.45, z: -2.95, label: '窗戶', o: [-.95, 1.35, zn, 1.9, 1.2, .3] }, { id: 'torch', x: 1.75, z: -.7, label: '手電筒', o: [2.45, .3, -.9, .8, .5, .8] },
      { id: 'putDoor', x: 3.55, z: 2.75, label: '門邊', o: [4.0, 0, 3.15, 1.2, .5, .9] }, { id: 'putSofa', x: 3.2, z: .35, label: '沙發旁', o: [3.4, 0, -.3, .9, .5, .9] }, { id: 'putTable', x: .1, z: .2, label: '餐桌旁', o: [-.5, 0, 1.0, .9, .5, .9] }, { id: 'putWater', x: -2.95, z: 1.6, label: '水桶旁', o: [-3.5, 0, 1.7, .9, .5, 1.0] },
      { id: 'lampmake', x: 1.75, z: -.7, label: '手電筒和水瓶', o: [2.45, .3, -.9, .8, .5, .8] }, { id: 'fridge', x: -2.3, z: -2.8, label: '冰箱', o: [-2.3, 0, zn + .36, .85, 1.9, .75] }, { id: 'keepRadio', x: -.72, z: -2.95, label: '收音機', o: [-.72, .6, zn + .3, .8, .9, .5] }, { id: 'keepPhoto', x: 3.0, z: -2.8, label: '全家的照片', o: [3.15, 1.6, zn + .05, .8, .7, .2] },
    ],
  };
}

// ================================================================ 雜貨店
function buildStore(b) {
  const w = 9.4, d = 7.6, zn = -d / 2;
  room(b, w, d, 2.9, { floor: '#e8d6b2', floorPat: PAT.floor, wall: '#f6e7c6', band: '#d8a56c', bandPat: PAT.plank, bh: .95, skirt: C.woodD, door: 0, gap: 2.0, rug: C.brick, rug2: C.mustard });
  // 北牆：冰箱與高架
  for (let k = 0; k < 2; k++) { const x = -3.75 + k * 1.3; b.soft(x, zn + .35, 1.2, .6, .2, .3); b.box(x, 0, zn + .36, 1.26, 2.15, .7, C.white); b.box(x, 1.95, zn + .73, 1.2, .194, .05, k ? C.teal : C.blue); b.card(x, .22, zn + .715, 1.12, 1.66, '#d7ecec', { glow: .55, edge: 0 }); for (let r = 0; r < 4; r++) { b.box(x, .24 + r * .42, zn + .725, 1.1, .02, .04, C.steelD, { edge: 0 }); goods(b, x, .26 + r * .42, zn + .7, 1.06, r === 3 ? 'paper' : 'goods', [.2, .32], [C.sky, C.teal, C.sage, C.white, C.yellow, C.coral]); } b.box(x, .2, zn + .84, .04, 1.7, .03, C.white, { edge: 0 }); b.box(x + .1, .9, zn + .86, .03, .4, .03, C.steelD, { edge: 0 }); }
  b.block(-3.1, zn + .4, 2.65, .85);
  const shelf = (x, W) => { b.soft(x, zn + .25, W, .4, .2, .3); b.box(x, 0, zn + .06, W, 2.05, .06, C.woodL, { pat: PAT.plank }); for (const s of [-1, 1]) b.box(x + s * (W / 2 - .028), 0, zn + .25, .06, 2.05, .44, C.wood); for (let r = 0; r < 4; r++) { b.box(x, .12 + r * .5, zn + .25, W - .1, .05, .44, C.woodL); goods(b, x, .17 + r * .5, zn + .3, W - .2, 'goods'); } b.block(x, zn + .26, W, .5); };
  shelf(-.55, 2.1); shelf(1.65, 2.1);
  // 賣剩的幾罐，和那罐不賣的鳳梨
  b.tagged('left', () => { for (const [x, y, c] of [[-1.3, .17, C.teal], [-.2, 1.17, C.sage], [2.3, .67, C.coral], [1.1, .17, C.lilac]]) { b.cyl(x, y, zn + .32, .08, .08, .22, 7, c); b.cyl(x, y + .07, zn + .32, .083, .083, .08, 7, C.paper, { open: true, edge: 0 }); } });
  b.cyl(1.2, 1.67, zn + .36, .1, .1, .25, 8, C.yellow); b.cyl(1.2, 1.75, zn + .36, .103, .103, .09, 8, C.paper, { open: true, edge: 0 }); b.cyl(1.2, 1.92, zn + .36, .07, .1, .07, 6, C.leafD, { edge: 0 });
  // 牆上招牌與月曆、手寫紙條
  b.box(.55, 2.2, zn + .04, 4.2, .5, .08, C.woodD, { skip: 'n' }); b.sign(.55, 2.24, zn + .085, 4.08, .42, (g, W, H) => { plate(g, W, H, '#fbefd3', '#8a5d3e', 3); ['米麵', '罐頭', '日用', '零食'].forEach((t, i) => txt(g, t, W * (.13 + i * .247), H / 2, H * .6, '#a9483a', 800)); });
  // 中島矮架 ×2
  const isle = (x, z, L) => { b.soft(x, z, 1.9, .7, .25, .35); b.box(x, 0, z, 1.95, .12, .8, C.wood); b.box(x, .12, z, 1.9, .95, .06, C.woodL); for (const s of [-1, 1]) b.box(x + s * .95, 0, z, .06, 1.12, .76, C.wood); for (let r = 0; r < 2; r++) for (const s of [1]) { b.box(x, .14 + r * .44, z + s * .2, 1.84, .04, .36, C.woodL); goods(b, x, .18 + r * .44, z + s * .24, 1.76, 'goods', [.16, .3]); } b.box(x, 1.04, z, 1.98, .05, .8, C.woodL); goods(b, x - .1, 1.09, z + .12, 1.4, 'goods', [.1, .22]); b.block(x, z, 1.95, .8); };
  isle(-2.85, -.75, 'paper'); isle(-.35, -.75, 'goods');
  // 櫃台（東側）
  b.soft(3.2, .2, 1.0, 2.2, .3, .35); b.box(3.2, 0, .1, .75, .95, 2.3, C.wood, { pat: PAT.plank }); b.box(3.2, .95, .1, .88, .07, 2.42, C.woodL); b.block(3.2, .1, .85, 2.4); b.box(3.2, 1.02, .55, .4, .1, .4, C.ink); b.box(3.28, 1.1, .5, .32, .3, .1, '#6f7f86'); b.at(3.1, 1.02, -.15, 0, () => { b.box(0, 0, 0, .34, .1, .3, C.steel); b.cyl(0, .1, 0, .17, .2, .05, 8, C.steelD); }); for (let i = 0; i < 4; i++) { b.cyl(2.98 + (i % 2) * .26, 1.02, -.66 - Math.floor(i / 2) * .24, .1, .1, .22, 7, C.glass); b.cyl(2.98 + (i % 2) * .26, 1.24, -.66 - Math.floor(i / 2) * .24, .105, .09, .05, 7, [C.coral, C.yellow, C.teal, C.sage][i]); }
  b.box(4.45, 0, -.2, .4, 1.9, 2.6, C.woodL); for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) b.box(4.22, .15 + r * .45, -1.3 + i * .31, .1, b.r(.18, .32), .22, b.pick([C.coral, C.yellow, C.teal, C.sage, C.white, C.lilac]), { layer: (r * 8 + i) % 13 ? 'goods' : 'paper' }); b.block(4.45, -.2, .45, 2.6);
  b.cyl(3.85, 0, .7, .17, .17, .05, 7, C.woodD); b.cyl(3.85, .05, .7, .04, .04, .5, 5, C.woodD); b.cyl(3.85, .52, .7, .2, .2, .07, 8, C.coral);
  b.sign(3.2, .3, 1.27, .56, .42, (g, W, H) => { plate(g, W, H, '#fbefd3', '#a9483a', 3); txt(g, '慢慢選', W / 2, H * .36, H * .3, '#a9483a', 800); txt(g, '不急', W / 2, H * .72, H * .24, '#4a4550', 700); }, { ppm: 170 });
  // 門口木箱水果、米袋、掃把
  crate(b, -3.95, .3, 1.9, .8, .6, C.mustard, { layer: 'goods' }); crate(b, -3.95, 0, 1.9, .9, .7, C.woodD, {}, 0); crate(b, -3.95, .3, 2.65, .8, .6, C.coral, { layer: 'goods' }); crate(b, -3.95, 0, 2.65, .9, .7, C.woodD, {}, 0); crate(b, -3.05, 0, 2.55, .7, .6, C.leafL, { layer: 'goods' }); b.block(-3.95, 2.27, .9, 1.45); b.block(-3.05, 2.55, .7, .6); b.soft(-3.7, 2.3, 1.5, 1.4, .25, .3);
  for (let i = 0; i < 5; i++) b.at(-4.3 + (i % 2) * .5, Math.floor(i / 2) * .22, .55 + (i % 2) * .06, .1 * (i - 2), () => { b.prism([[-.2, .02], [.2, .02], [.24, .12], [.18, .22], [-.18, .22], [-.24, .12]], 0, .5, i % 2 ? C.cream : C.paper, { layer: i > 1 ? 'goods' : 'paper' }); }); b.block(-4.1, .6, 1.0, .6);
  b.box(3.9, 0, 2.7, .9, .75, .6, C.white); b.box(3.9, .75, 2.7, .94, .05, .64, C.sky); b.card(3.9, .15, 3.005, .7, .36, C.coral); b.block(3.9, 2.7, .9, .6); b.soft(3.9, 2.7, .9, .6, .2, .3);
  frameArt(b, 3.6, 1.6, zn, .5, .62, (g, W, H) => { plate(g, W, H, '#fffaf0'); g.fillStyle = '#5f9e9b'; g.fillRect(0, 0, W, H * .22); txt(g, '日曆', W / 2, H * .115, H * .13, '#fff', 800); g.fillStyle = '#4a4550'; for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) g.fillRect(W * (.1 + c * .14), H * (.33 + r * .16), W * .07, H * .05); }); b.box(3.5, 0, zn + .3, .9, .8, .5, C.kraft); b.box(3.45, .8, zn + .3, .6, .45, .42, C.woodL); b.block(3.5, zn + .3, .9, .55);
  return {
    size: { w, d }, bounds: [-w / 2, w / 2, zn, d / 2], view: { dist: 11.2, height: 10.4, fov: 40 }, lampAt: [0, 2.7, .3],
    spots: { keeper: [3.9, -.15, -PI / 2 + .5, 'fix', 0, [2.3, .15]], entry: [0, 2.0, PI], counter: [2.25, .3, PI / 2], shelfA: [-2.4, .15, PI], shelfB: [.6, -2.4, PI], near1: [1.15, -2.55, 0], near2: [.45, -2.6, .1], near3: [1.85, -2.6, -.1], near4: [2.55, -2.45, -.2] },
    door: { x: 0, z: 3.4, label: '回到街上', toSpot: 'storeDoor' }, props: [{ id: 'shelf', x: -.55, z: -2.75, label: '貨架', o: [-.55, 0, zn + .3, 2.1, 2.0, .6] }],
  };
}

// ================================================================ 活動中心（里辦公室）
function buildCenter(b) {
  const w = 10, d = 8, zn = -4;
  room(b, w, d, 3.1, { floor: '#d6b083', floorPat: PAT.plank, wall: '#f2ead2', band: '#9fb88f', bh: 1.05, skirt: C.woodD, open: [[-4.4, -2.9, 1.2, 2.5], [3.0, 4.5, 1.2, 2.5]], door: 0, gap: 1.9, jamb: C.leafD, rug: C.leafD, rug2: C.sage });
  roomWindow(b, -3.65, 1.2, 1.5, 1.3, zn, { frame: C.leafD }); roomWindow(b, 3.75, 1.2, 1.5, 1.3, zn, { frame: C.leafD });
  // 大公告板
  b.box(0, 1.0, zn + .05, 4.6, 1.75, .1, C.woodD, { skip: 'n' }); b.sign(0, 1.06, zn + .105, 4.46, 1.63, (g, W, H) => {
    plate(g, W, H, '#cfa671'); g.fillStyle = '#5f8a5c'; g.fillRect(0, 0, W, H * .17); txt(g, '里辦公室公告', W / 2, H * .088, H * .12, '#fff6e2', 900);
    const card = (x, y, ww, hh, c, title) => { g.fillStyle = 'rgba(80,50,30,.28)'; g.fillRect(x * W + 3, y * H + 4, ww * W, hh * H); g.fillStyle = c; g.fillRect(x * W, y * H, ww * W, hh * H); if (title) txt(g, title, (x + ww / 2) * W, (y + .085) * H, H * .085, '#4a4550', 800); g.fillStyle = 'rgba(74,69,80,.42)'; for (let k = 0; k < (hh - .2) / .07; k++) g.fillRect((x + .015) * W, (y + .17 + k * .07) * H, (ww - .03 - (k % 3) * .02) * W, 3); g.fillStyle = '#dd7d62'; g.beginPath(); g.arc((x + ww / 2) * W, y * H + 4, 5, 0, TAU); g.fill(); };
    card(.03, .24, .2, .68, '#fffaf0', '集合時間'); card(.26, .24, .24, .42, '#fbe6a8', '收聽廣播'); card(.26, .72, .24, .22, '#dbe9e6'); card(.53, .24, .2, .3, '#f7d2c2', '志工輪值'); card(.53, .6, .2, .34, '#fffaf0', '借用登記'); card(.76, .24, .21, .7, '#eaf0d8', '避難處所'); g.fillStyle = '#a9bd8b'; g.fillRect(W * .785, H * .5, W * .16, H * .38); g.strokeStyle = '#fffaf0'; g.lineWidth = 6; g.beginPath(); g.moveTo(W * .785, H * .66); g.lineTo(W * .945, H * .66); g.moveTo(W * .86, H * .5); g.lineTo(W * .86, H * .88); g.stroke(); g.fillStyle = '#f2c95a'; g.fillRect(W * .9, H * .54, W * .03, H * .08);
  }, { ppm: 150 });
  // 辦公桌
  b.soft(-3.2, -.95, 2.0, .9, .3, .35); b.box(-3.2, .68, -.95, 2.1, .07, .95, C.woodL, { pat: PAT.plank }); b.box(-3.95, 0, -.95, .5, .68, .85, C.leafD); for (let i = 0; i < 3; i++) b.card(-3.95, .06 + i * .21, -.52, .42, .18, '#79a074'); b.box(-2.3, 0, -.95, .08, .68, .85, C.leafD); b.box(-3.2, .2, -.56, 1.4, .46, .04, '#79a074'); b.block(-3.2, -.95, 2.1, .95);
  b.at(-3.55, .75, -.95, 0, () => { b.box(0, 0, 0, .42, .32, .16, C.navy); b.card(-.08, .06, .083, .2, .2, C.ink, { edge: 0 }); b.card(.12, .18, .083, .13, .08, C.cream, { glow: .8 }); b.rod([.18, .32, 0], [.4, .74, 0], .009, C.steelD); }); b.box(-2.75, .75, -.95, .4, .05, .3, C.paper); b.box(-2.75, .8, -.93, .36, .03, .28, C.sky); b.cyl(-2.35, .75, -1.2, .06, .06, .13, 7, C.coral); b.cyl(-3.05, .75, -.68, .055, .06, .1, 7, C.white); b.sign(-3.2, .3, -.535, .9, .28, (g, W, H) => { plate(g, W, H, '#fffaf0', '#5f8a5c', 2); txt(g, '里長 吳', W / 2, H / 2, H * .62, '#3f6a45', 800); }, { ppm: 170 }); chair(b, -4.3, -1.95 + .35, .9, C.steelD, C.leafD);
  // 檔案櫃、印表機、飲水機
  b.box(-4.6, 0, -2.6, .6, 1.5, 1.1, C.steel); for (let i = 0; i < 4; i++) { b.face([[-4.295, .06 + i * .36, -2.09], [-4.295, .06 + i * .36, -3.11], [-4.295, .38 + i * .36, -3.11], [-4.295, .38 + i * .36, -2.09]], '#d3dadb'); b.box(-4.28, .22 + i * .36, -2.6, .03, .04, .2, C.steelD, { edge: 0 }); } b.box(-4.6, 1.5, -2.6, .45, .25, .6, C.paper); b.block(-4.6, -2.6, .62, 1.1); b.soft(-4.6, -2.6, .6, 1.1, .2, .3);
  b.box(2.75, 0, zn + .28, .42, 1.0, .42, C.white); b.cyl(2.75, 1.0, zn + .28, .17, .17, .4, 9, '#a8d2dc'); b.card(2.75, .62, zn + .495, .3, .2, C.sky); b.block(2.75, zn + .28, .45, .45);
  // 折疊椅、長桌（茶水、物資）
  b.soft(3.6, -1.5, 1.9, .8, .3, .32); b.box(3.6, .68, -1.5, 2.0, .06, .8, C.paper); for (const s of [-1, 1]) b.box(3.6 + s * .85, 0, -1.5, .06, .68, .6, C.steelD); b.card(3.6, .36, -1.095, 1.96, .32, C.coral, { pat: PAT.tin }); b.box(3.1, .74, -1.5, .5, .32, .4, C.kraft); b.box(3.62, .74, -1.55, .4, .25, .36, C.woodL); b.cyl(4.15, .74, -1.45, .15, .13, .32, 9, C.steel); for (let i = 0; i < 4; i++) b.cyl(4.4 + (i % 2) * .1, .74, -1.3 - i * .1, .035, .045, .09, 6, C.white); b.block(3.6, -1.5, 2.0, .8);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) chair(b, 1.9 + i * .85, .55 + j * 1.0, PI, C.steelD, [C.teal, C.mustard, C.sage][i]);
  bench(b, -3.5, 1.9, 1.9, 0, C.woodL);
  for (const [x, z, W, D, c] of [[0, -1.95, 3.2, .07, C.teal], [0, 2.75, 3.2, .07, C.teal], [-1.6, .4, .07, 4.77, C.teal], [1.565, .4, .07, 4.77, C.teal], [0, .4, 3.2, .07, C.paper]]) b.flat(x, z, W, D, .004, c, { layer: 'ground', edge: 0 });
  // 旗幟彩帶、時鐘、擴音器、乒乓球桌收摺
  for (let i = 0; i < 18; i++) { const x = -4.7 + i * .553, y = 2.92 - Math.sin(i / 17 * PI * 3) ** 2 * .16; b.face([[x - .13, y, zn + .115], [x, y - .26, zn + .115], [x + .13, y, zn + .115]], [C.coral, C.yellow, C.teal, C.sage, C.pink][i % 5], { layer: 'thin' }); }
  b.box(1.0, 0, zn + .3, 0, 0, 0, C.teal); b.box(-1.7, 0, zn + .28, .9, .6, .4, C.woodL, { pat: PAT.plank }); for (let i = 0; i < 4; i++) b.cyl(-2.0 + i * .2, .6, zn + .28, .05, .07, .2, 6, [C.yellow, C.coral, C.steel, C.yellow][i]); b.block(-1.7, zn + .28, .9, .45); pot(b, 2.2, 0, zn + .35, 1.5, 1); b.round(2.2, zn + .35, .25); pot(b, 4.55, 0, 3.4, 1.7, 1); b.round(4.55, 3.4, .35); pot(b, -4.55, 0, 3.4, 1.6, 0); b.round(-4.55, 3.4, .35);
  b.at(-4.6, 0, .4, 0, () => { b.box(0, 0, 0, .3, 1.35, 1.5, C.teal); b.box(.02, .1, 0, .3, 1.1, 1.4, '#4c8b88'); b.box(0, 1.35, 0, .34, .05, 1.5, C.white); b.block(0, 0, .4, 1.5); });
  // 物資配售站
  b.tagged('aid', () => {
    b.soft(-1.05, -1.1, 1.3, 1.0, .25, .35); const bx = (x, y, z, ry, k = 1, c = C.kraft) => b.at(x, y, z, ry, () => { b.box(0, 0, 0, .62 * k, .42 * k, .5 * k, c); b.box(0, .42 * k, 0, .1, .006, .505 * k, C.cream, { edge: 0 }); b.card(0, .1 * k, .252 * k, .3 * k, .2 * k, C.paper, { edge: 0 }); });
    bx(-1.4, 0, -1.25, .06); bx(-.72, 0, -1.2, -.08, 1, C.woodL); bx(-1.38, .42, -1.22, -.05, .95); bx(-.75, .42, -1.18, .1, .9); bx(-1.05, .81, -1.2, .02, .85, C.woodL); bx(-1.0, 0, -.72, .2, .8);
    b.box(-1.05, 1.52, -1.5, 1.9, .5, .06, C.leafD); for (const q of [-.85, .85]) b.box(-1.05 + q, 0, -1.5, .06, 1.52, .06, C.woodD); b.sign(-1.05, 1.55, -1.465, 1.82, .44, (g, W, H) => { plate(g, W, H, '#fbf4e2', '#5f8a5c', 4); txt(g, '物資配售站', W / 2, H / 2, H * .62, '#3f6a45', 900); }, { ppm: 150 });
  });
  b.block(-1.05, -1.1, 1.5, 1.1);
  return {
    size: { w, d }, bounds: [-5, 5, -4, 4], view: { dist: 11.4, height: 10.6, fov: 40 }, lampAt: [0, 2.9, .2],
    spots: { chief: [-3.0, -1.75, .25, 'fix', 0, [-2.9, .15]], entry: [0, 2.2, PI], desk: [-2.9, .15, PI], board: [0, -2.8, PI], near1: [.55, -3.3, 0], near2: [-.25, -3.3, .1], near3: [1.35, -3.3, -.1], bench: [-3.5, 2.75, 0], q0: [-2.0, .5, 2.6], q1: [-1.1, .7, -PI / 2], q2: [-.2, .7, -PI / 2], q3: [.7, .7, -PI / 2], q4: [.9, 1.6, PI], q5: [0, 1.7, PI / 2], q6: [-.9, 1.7, PI / 2], give: [-1.05, -.15, PI], aide: [-.05, -1.6, -.5, 'fix', 0, [-1.0, -1.0]] },
    door: { x: 0, z: 3.6, label: '回到街上', toSpot: 'centerDoor' }, props: [{ id: 'board', x: 0, z: -3.3, label: '里辦公室公告', o: [0, .9, zn + .1, 4.6, 1.9, .3] }],
  };
}

// ================================================================ 國小穿堂
function buildSchool(b) {
  const w = 11, d = 8, zn = -4;
  room(b, w, d, 3.3, { floor: '#dccfb6', floorPat: PAT.terrazzo, wall: '#fbf0d8', band: '#82b0ac', bandPat: PAT.tile, bh: 1.15, skirt: C.tealD, open: [[2.3, 4.9, 0.02, 2.6]], door: 0, gap: 2.2, jamb: C.coral, rug: C.brick, rug2: C.coral });
  // 通往校園的拱門
  b.at(3.6, 0, zn, 0, () => { b.card(0, -.1, -1.8, 5, 2.4, '#bcdde2', { layer: 'sky', edge: 0 }); b.flat(0, -1, 3.2, 2, .0, '#e2b48a', { layer: 'ground' }); b.card(-.3, 0, -1.5, 3.8, .5, C.leaf, { layer: 'sky', edge: 0 }); b.ball(.75, 1.4, -1.3, .62, C.leaf, { layer: 'leaf' }); b.cyl(.75, 0, -1.3, .1, .08, 1.0, 5, C.woodD); b.ball(-.8, .3, -1.2, .36, C.leafL, { layer: 'leaf' }); for (const s of [-1, 1]) b.box(s * 1.3, 0, -.06, .16, 2.7, .3, C.coral, { skip: 'n' }); b.box(0, 2.58, -.06, 2.76, .14, .3, C.coral, { skip: 'n' }); b.box(0, 0, .15, 2.3, .012, .4, C.brick); b.beam([[-.8, .02, 3.0], [1.9, .02, 3.0], [1.2, .02, .1], [-1.2, .02, .1]], [.12, .12, .7, .7]); });
  b.block(3.6, zn + .05, 2.8, .3);
  // 布告欄
  b.box(-.35, 1.05, zn + .05, 4.0, 1.6, .1, C.woodL, { skip: 'n' }); b.sign(-.35, 1.11, zn + .105, 3.86, 1.48, (g, W, H) => { plate(g, W, H, '#6f9f86'); g.fillStyle = '#dd7d62'; g.fillRect(0, 0, W, H * .17); txt(g, '我們的作品', W / 2, H * .088, H * .115, '#fff6e2', 900); for (let i = 0; i < 8; i++) { const x = W * (.03 + (i % 4) * .18), y = H * (.24 + Math.floor(i / 4) * .38), ww = W * .16, hh = H * .32; g.save(); g.translate(x + ww / 2, y + hh / 2); g.rotate(((i * 7) % 5 - 2) * .02); g.translate(-ww / 2, -hh / 2); g.fillStyle = 'rgba(40,50,40,.3)'; g.fillRect(3, 4, ww, hh); g.beginPath(); g.rect(0, 0, ww, hh); g.clip(); kidArt(i)(g, ww, hh); g.restore(); } g.fillStyle = '#fffaf0'; g.fillRect(W * .76, H * .24, W * .21, H * .7); txt(g, '放學接送', W * .865, H * .33, H * .085, '#4a4550', 800); g.fillStyle = 'rgba(74,69,80,.42)'; for (let k = 0; k < 7; k++) g.fillRect(W * .78, H * (.44 + k * .068), W * (.17 - (k % 3) * .02), 3); }, { ppm: 150 });
  // 樓梯（西北角往上）
  b.at(-2.545, 0, -2.9, PI, () => { stairsUp(b, .2, .42, 1.35, 11, .2, .25, '#d9c6a4', { top: '#efe2c8', nose: C.teal, skip: 'w' }); b.rod([.2, .95, -.27], [2.95, 3.1, -.27], .035, C.coral); for (let i = 0; i < 6; i++) b.rod([.35 + i * .5, .2 + i * .4, -.27], [.35 + i * .5, 1.05 + i * .395, -.27], .02, C.paper); }); b.block(-4.15, -3.3, 2.8, 1.5); b.soft(-4.1, -3.3, 2.7, 1.4, .25, .35);
  b.sign(-4.4, 2.35, zn + .012, 1.2, .4, (g, W, H) => { plate(g, W, H, '#3f7a7c', '#f7efdf', 2); txt(g, '往二樓教室', W / 2, H / 2, H * .46, '#fff6e2', 700); }, { ppm: 150 });
  // 柱子
  for (const x of [-3.35, 3.35]) { b.soft(x, -.6, .5, .5, .3, .35); b.box(x, 0, -.6, .46, 1.15, .46, '#82b0ac', { pat: PAT.tile }); b.box(x, 1.15, -.6, .44, .22, .44, '#fbf0d8', { top: C.white }); b.box(x, 1.12, -.6, .5, .06, .5, C.paper); b.block(x, -.6, .46, .46); }
  // 鞋櫃、置物櫃
  b.soft(4.95, 0, .5, 2.9, .25, .32); b.box(5.05, 0, 0, .55, 1.25, 3.0, C.woodL); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const z = 1.25 - i * .5; b.face([[4.77, .1 + r * .39, z + .22], [4.77, .1 + r * .39, z - .22], [4.77, .42 + r * .39, z - .22], [4.77, .42 + r * .39, z + .22]], C.woodD, { edge: 0 }); b.box(4.77, .1 + r * .39, z, .05, .12, .28, b.pick([C.coral, C.yellow, C.navy, C.white, C.teal, C.pink]), {}); } b.box(5.05, 1.25, 0, .6, .05, 3.05, C.wood); for (const z of [-1.1, -.2, .7]) pot(b, 5.05, 1.3, z, .85); b.block(5.05, 0, .6, 3.0);
  bench(b, -4.4, .7, 1.8, PI / 2, C.yellow); 
  // 洗手台
  b.soft(-5.1, 2.5, .6, 1.4, .2, .3); b.box(-5.1, 0, 2.5, .65, .72, 1.5, '#82b0ac', { pat: PAT.tile }); b.box(-5.1, .72, 2.5, .7, .08, 1.56, C.white); for (const z of [2.05, 2.5, 2.95]) { b.rod([-5.35, .8, z], [-5.35, 1.02, z], .025, C.steel); b.rod([-5.35, 1.02, z], [-5.12, .98, z], .025, C.steel); } b.block(-5.1, 2.5, .7, 1.55);
  // 雨傘桶、跳繩、球籃
  b.cyl(2.35, 0, 2.9, .22, .26, .5, 8, C.teal, { top: C.ink }); for (let i = 0; i < 4; i++) b.rod([2.3 + i * .05, .2, 2.88], [2.15 + i * .14, 1.0, 2.8 + (i % 2) * .18], .035, [C.coral, C.yellow, C.navy, C.sage][i]); b.round(2.35, 2.9, .28); b.box(3.6, 0, 2.85, 1.1, .5, .7, C.steel, { pat: PAT.tin, top: C.steelD }); for (let i = 0; i < 6; i++) b.ball(3.25 + (i % 3) * .34, .55, 2.68 + Math.floor(i / 3) * .32, .17, b.pick([C.coral, C.yellow, C.blue, C.brick]), { wob: 0 }); b.block(3.6, 2.85, 1.1, .7);
  pot(b, -2.35, 0, 3.35, 1.7, 1); b.round(-2.35, 3.35, .35); 
  // 警報時把通往校園的門關上
  b.tagged('shut', () => { b.box(3.6, 0, zn + .02, 2.6, 2.58, .1, C.tealD, { skip: 'n' }); for (const q of [-.65, .65]) { b.card(3.6 + q, .12, zn + .075, 1.14, 2.32, '#4c8b88'); b.card(3.6 + q, .3, zn + .08, .9, .85, '#5f9e9b', { jit: .05 }); b.card(3.6 + q, 1.3, zn + .08, .9, .95, '#5f9e9b', { jit: .05 }); } b.box(3.6 - .1, 1.05, zn + .1, .05, .3, .05, C.yellow, { edge: 0 }); b.box(3.6 + .1, 1.05, zn + .1, .05, .3, .05, C.yellow, { edge: 0 }); });
  // 地上的跳格子
  for (let i = 0; i < 5; i++) for (const k of i % 2 ? [-1, 1] : [0]) b.at(.0 + k * .33, .003, 1.35 - i * .62, 0, () => { b.flat(0, 0, .58, .54, 0, [C.coral, C.yellow, C.teal, C.sage, C.lilac][i], { layer: 'ground' }); });
  for (let i = 0; i < 16; i++) { const x = -5.2 + i * .69, y = 3.1 - Math.abs(Math.sin(i / 15 * PI * 3)) * .2; b.face([[x - .13, y, zn + .08], [x, y - .26, zn + .08], [x + .13, y, zn + .08]], [C.coral, C.yellow, C.teal, C.lilac, C.pink][i % 5], { layer: 'thin' }); }
  return {
    size: { w, d }, bounds: [-w / 2, w / 2, zn, 4], view: { dist: 11.6, height: 10.6, fov: 40 }, lampAt: [0, 3.0, .4],
    spots: { entry: [0, 2.2, PI], hall: [1.35, -1.2, -.3], stairs: [-1.55, -2.35, .25], bench: [-3.5, .7, PI / 2], wall: [.35, -2.5, 0] },
    door: { x: 0, z: 3.6, label: '回到街上', toSpot: 'schoolDoor' }, props: [{ id: 'board', x: -.35, z: -3.35, label: '布告欄', o: [-.35, 1, zn + .1, 4, 1.7, .3] }],
  };
}

// ================================================================ 地下室
function buildShelter(b) {
  const w = 12, d = 8.6, zn = -4.3;
  room(b, w, d, 3.0, { floor: '#b3ada4', floorPat: PAT.asphalt, wall: '#d8d1c2', band: '#8fae9e', bh: 1.15, skirt: '#6f8f80', plainDesk: true, mat: '#4d5f63', matLine: '#5e7175' });
  // 停車格線
  for (let i = 0; i < 5; i++) b.flat(-5 + i * 2.5, 2.7, .09, 2.6, .004, C.paper, { layer: 'ground', edge: 0 }); b.flat(0, 1.4, 10.09, .09, .004, C.paper, { layer: 'ground', edge: 0 });
  // 樓梯（東北角往上，有光）
  b.at(2.6, 0, zn + .72, 0, () => { stairsUp(b, 0, 0, 1.4, 12, .21, .28, '#bdb5a6', { top: '#d9d2c3' }); b.box(3.0, 0, -.66, 1.0, 2.995, .1, C.paper, { skip: 'n' }); b.rod([.05, .95, .66], [3.25, 3.35, .66], .04, C.yellow); for (let i = 0; i < 6; i++) b.rod([.3 + i * .56, .25 + i * .42, .66], [.3 + i * .56, 1.12 + i * .42, .66], .022, C.tealD); }); b.block(4.35, zn + .72, 3.45, 1.44); b.soft(4.3, zn + .75, 3.3, 1.4, .3, .4); b.beam([[3.2, .012, -1.4], [5.6, .012, -1.4], [5.9, .012, -2.8], [2.8, .012, -2.8]], [0, 0, .3, .3]);
  b.box(3.1, 1.66, zn + .02, 1.5, .5, .05, C.tealD, { skip: 'n' }); b.sign(3.1, 1.69, zn + .05, 1.44, .44, (g, W, H) => { plate(g, W, H, '#3f7a5c', '#f7efdf', 2); g.fillStyle = '#fff6e2'; const s = H * .28; g.beginPath(); for (let i = 0; i < 4; i++) { g.rect(W * .1 + i * s * .55, H * .72 - i * s * .5, s * .6, s * .5 * (i + 1) * .7 + 2); } g.fill(); txt(g, '安全出口', W * .64, H / 2, H * .5, '#fff6e2', 800); }, { glow: true, ppm: 150 });
  // 標示
  b.box(-1.2, 1.55, zn + .03, 2.7, .72, .06, C.navy, { skip: 'n' }); b.sign(-1.2, 1.58, zn + .065, 2.6, .66, shelterSign, { glow: true, ppm: 150 });
  // 管線
  for (const [y, c, r] of [[2.62, '#c98a6b', .07], [2.42, C.steel, .05], [2.8, C.tealD, .04]]) { b.rod([-6, y, zn + .14], [6, y, zn + .14], r, c, { n: 6 }); for (let x = -5.4; x < 6; x += 1.8) b.box(x, y - .1, zn + .1, .07, .2, .2, C.steelD, { edge: 0, skip: 'n' }); } b.rod([-4.9, 0, zn + .13], [-4.9, 2.62, zn + .13], .06, '#c98a6b', { n: 6 }); b.at(-4.9, 1.2, zn + .24, 0, () => b.cyl(0, 0, 0, .14, .14, .03, 8, C.coral), 1, PI / 2);
  // 柱子
  for (const x of [-3.1, 2.3]) { b.soft(x, -1.15, .6, .6, .35, .42); for (let i = 0; i < 4; i++) b.box(x, i * .28, -1.15, .56, .28, .56, i % 2 ? C.ink : C.yellow, { skip: 't', jit: .02 }); b.box(x, 1.12, -1.15, .56, .2, .56, '#d8d1c2', { top: C.white }); b.block(x, -1.15, .56, .56); } b.sign(-3.15, 1.68, zn + .012, .5, .5, (g, W, H) => { plate(g, W, H, '#d8d1c2'); txt(g, 'B1', W / 2, H / 2, H * .7, '#3d5475', 900); }, { ppm: 150 });
  // 毯子、墊子、折椅、箱子、水桶
  const mat = (x, z, c, ry = 0) => b.at(x, 0, z, ry, () => { b.box(0, 0, 0, 1.7, .05, .75, c); b.box(-.62, .05, 0, .36, .11, .5, C.paper); b.box(.25, .05, 0, .95, .035, .78, b.pick([C.mustard, C.coral, C.lilac])); }); mat(-4.7, -2.1, C.sky); mat(-4.7, -1.1, C.sage); mat(4.9, .2, C.pink, PI / 2); b.soft(-4.7, -1.6, 1.8, 1.7, .3, .28); b.soft(4.9, .2, .7, 1.7, .3, .28); b.block(-4.7, -1.6, 1.75, 1.8); b.block(4.9, .2, .8, 1.75);
  bench(b, -1.2, zn + .55, 2.6, 0, C.woodL); for (const [x, z, r, c] of [[-4.9, 1.2, .5, C.teal], [-4.2, 1.7, .3, C.mustard], [5.3, 1.75, -1.7, C.sage]]) chair(b, x, z, r, C.steelD, c);
  b.soft(-5.2, 3.3, 1.2, 1.2, .25, .3); b.box(-5.35, 0, 3.4, .8, .5, .7, C.kraft); b.box(-5.45, .5, 3.4, .6, .4, .6, C.woodL); b.box(-4.55, 0, 3.55, .6, .42, .6, C.kraft); b.card(-5.35, .16, 3.755, .3, .16, C.paper); b.block(-5.1, 3.45, 1.7, .8); for (let i = 0; i < 4; i++) { const x = -5.6 + (i % 2) * .42, z = -3.6 + Math.floor(i / 2) * .44; b.cyl(x, 0, z, .19, .19, .5, 8, '#a8d2dc'); b.cyl(x, .5, z, .19, .08, .1, 8, '#c5e2e7'); b.cyl(x, .6, z, .07, .07, .06, 6, C.blue); } b.block(-5.4, -3.4, .85, .95);
  // 腳踏車停放
b.block(-1.9, 3.3, 2.7, 1.6); b.block(3.2, 3.3, 3.0, 1.6);
  b.tagged('junk', () => { // 沒人整理的時候
    [[-2.95, 3.2, .12, C.teal], [-2.4, 3.3, -.08, C.coral], [-1.8, 3.2, .2, C.leafD], [-1.15, 3.3, -.1, C.mustard], [2.1, 3.25, .1, C.navy], [2.65, 3.3, -.15, C.sage], [3.2, 3.2, .1, C.coral]].forEach(([x, z, y, c]) => bicycle(b, x, z, y, c));
    scooter(b, 4.05, 3.2, PI + .1, C.sky); b.box(-.72, 0, 3.75, .5, .45, .5, C.kraft); b.box(-.7, .45, 3.75, .42, .35, .42, C.woodL); b.box(4.65, 0, 3.7, .4, .5, .6, C.kraft); b.box(4.6, .5, 3.7, .38, .3, .5, C.woodL);
  });
  b.tagged('neat', () => { // 搬空之後：椅子、按摩椅、一桶傘
    const blk = b.blocks.length; for (const [x, z, r, c] of [[-2.75, 3.5, PI - .1, C.coral], [-2.0, 3.55, PI, C.mustard], [-1.25, 3.5, PI + .1, C.teal], [-2.35, 2.8, PI, C.sage], [-1.6, 2.8, PI, C.sky], [2.0, 3.4, PI + .1, C.coral], [2.7, 3.5, PI, C.teal]]) chair(b, x, z, r, C.steelD, c); b.blocks.length = blk;
    b.at(3.85, 0, 3.3, PI + .35, () => { b.soft(0, 0, .8, .9, .25, .32); b.box(0, 0, 0, .86, .36, .8, '#8d5a44'); b.box(0, .36, .05, .56, .12, .66, '#c98b6a'); b.at(0, .42, -.34, 0, () => { b.box(0, 0, 0, .6, .86, .2, '#c98b6a'); b.box(0, .62, .1, .42, .2, .1, C.cream); }, 1, -.2); for (const q of [-1, 1]) b.box(q * .36, .3, .02, .16, .34, .74, '#a86f54'); b.box(0, .05, .5, .5, .3, .24, '#c98b6a'); });
    b.cyl(4.55, 0, 3.6, .22, .26, .5, 8, C.tealD, { top: C.ink }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; b.rod([4.55 + Math.cos(a) * .08, .2, 3.6 + Math.sin(a) * .08], [4.55 + Math.cos(a) * .22, 1.0, 3.6 + Math.sin(a) * .22], .032, b.pick([C.coral, C.yellow, C.navy, C.sage, C.sky])); }
  });
  // 陳奶奶的外套掛在牆上
  b.cyl(-2.75, 1.5, zn + .06, .03, .03, .04, 5, C.woodD); b.tagged('coat', () => b.at(-2.75, .62, zn + .12, 0, () => { b.face([[-.26, 0, .05], [.26, 0, .05], [.2, .82, .02], [.07, .92, 0], [-.07, .92, 0], [-.2, .82, .02]], '#9f7fb8', { layer: 'thin' }); b.face([[-.2, .82, .03], [-.27, .72, .04], [-.36, .24, .05], [-.25, .22, .06], [-.17, .6, .05]], '#8f6aa8', { layer: 'thin' }); b.face([[.2, .82, .03], [.17, .6, .05], [.25, .22, .06], [.36, .24, .05], [.27, .72, .04]], '#8f6aa8', { layer: 'thin' }); b.card(0, .04, .058, .025, .8, '#f0dcee', { edge: 0 }); }));
  // 提燈（道具）
  b.soft(-.55, .1, .6, .6, .22, .35); b.box(-.55, 0, .1, .62, .4, .62, C.woodL, { pat: PAT.plank }); b.at(-.55, .4, .1, .3, () => { b.cyl(0, 0, 0, .15, .15, .07, 8, C.tealD); b.cyl(0, .07, 0, .11, .11, .24, 8, '#ffe2a2', { glow: .42, edge: 0, open: true }); b.cyl(0, .31, 0, .16, .08, .1, 8, C.tealD); b.rod([-.12, .36, 0], [-.07, .52, 0], .012, C.ink); b.rod([.12, .36, 0], [.07, .52, 0], .012, C.ink); b.rod([-.07, .52, 0], [.07, .52, 0], .012, C.ink); }); b.block(-.55, .1, .62, .62);
  // 緊急照明、滅火器、配電箱、小朋友的畫
  b.box(.95, 2.05, zn + .1, .5, .2, .16, C.white, { skip: 'n' }); for (const s of [-1, 1]) b.cyl(.95 + s * .14, 1.96, zn + .16, .08, .06, .1, 7, C.yellow, { glow: 1, bottom: true }); b.cyl(1.9, 0, zn + .22, .11, .11, .5, 8, '#d65f4d', { edge: .3 }); b.cyl(1.9, .5, zn + .22, .06, .04, .1, 6, C.ink); b.box(1.9, .85, zn + .02, .34, .34, .03, '#d65f4d', { skip: 'n' }); b.round(1.9, zn + .22, .15); b.box(-3.9, 1.3, zn + .08, .62, .85, .14, C.steel, { skip: 'n' }); b.card(-3.9, 1.35, zn + .155, .54, .74, '#d3dadb'); b.box(-3.7, 1.65, zn + .165, .04, .12, .03, C.ink, { edge: 0 });
  b.box(5.2, 0, -1.7, 1.0, .55, .6, C.woodL, { pat: PAT.plank }); b.box(5.0, .55, -1.7, .34, .24, .3, C.coral); b.cyl(5.45, .55, -1.7, .09, .09, .24, 7, C.white); b.block(5.2, -1.7, 1, .6); b.soft(5.2, -1.7, 1, .6, .2, .3);
  b.side(2029, () => b.tagged('wheelS', () => { wheelchair(b, .15, 3.45, PI - .3); b.block(.15, 3.45, .5, .5); }));
  return {
    size: { w, d }, bounds: [-6, 6, zn, 4.3], view: { dist: 11.4, height: 10.4, fov: 40 }, lampAt: [-.5, 2.4, .5], lantern: [-.5, 1.9, .5],
    spots: { entry: [1.2, -2.6, 0], wallA: [-1.2, -2.8, 0], wallB: [-3.3, .5, .9], wallC: [3.9, .4, -PI / 2], middle: [.7, .6, 0], stairs: [2.0, .1, -.5], foot: [1.75, -2.2, PI / 2], couch: [.1, 1.9, PI, 'fix'], wheel: [.15, 2.55, 0] },
    door: { x: 2.2, z: -3.25, label: '上樓梯出去', toSpot: 'shelterDoor', tag: [2.75, .75, -2.7], o: [3.2, 0, zn + .72, 2.0, 2.4, 1.4] }, props: [{ id: 'lamp', x: -.55, z: .95, label: '備用燈', o: [-.55, 0, .1, .8, 1.1, .8] }, { id: 'coat', x: -2.75, z: -3.35, label: '外套', o: [-2.75, .5, zn + .15, .9, 1.2, .3] }, { id: 'wheel', x: .15, z: 2.55, label: '輪椅', o: [.15, 0, 3.45, .9, 1.1, .9] }],
  };
}

// ================================================================ 後五天會用到的零件
// 輪椅：正面朝 +z，把手在後面
function wheelchair(b, x, z, ry, s = 1) {
  b.soft(x, z, .5, .7, .25, .34);
  b.at(x, 0, z, ry, () => {
    for (const k of [-1, 1]) {
      const X = k * .31, n = 14, r = .29; for (let i = 0; i < n; i++) { const a = i / n * TAU, e = (i + 1) / n * TAU; b.rod([X, .3 + Math.cos(a) * r, -.1 + Math.sin(a) * r], [X, .3 + Math.cos(e) * r, -.1 + Math.sin(e) * r], .024, C.ink, { n: 3 }); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * PI + .3; b.rod([X, .3 - Math.cos(a) * r, -.1 - Math.sin(a) * r], [X, .3 + Math.cos(a) * r, -.1 + Math.sin(a) * r], .007, C.steel, { n: 3 }); }
      b.at(k * .24, .1, .38, 0, () => b.cyl(0, -.03, 0, .1, .1, .06, 8, C.ink, { top: C.steel, bottom: true, edge: 0 }), 1, 0, PI / 2);
      b.rod([k * .25, .1, .36], [k * .25, .44, .26], .02, C.steelD); b.rod([k * .25, .44, -.24], [k * .25, .86, -.28], .02, C.steelD); b.rod([k * .25, .85, -.27], [k * .25, .87, -.46], .026, C.ink, { cap: true });
      b.box(k * .28, .64, -.02, .06, .045, .42, C.ink); b.rod([k * .28, .44, .16], [k * .28, .65, .16], .016, C.steelD); b.box(k * .12, .11, .47, .19, .025, .16, C.steelD); b.rod([k * .16, .13, .42], [k * .2, .42, .26], .014, C.steelD);
    }
    b.box(0, .42, .0, .5, .06, .5, C.teal); b.box(0, .48, .01, .44, .05, .44, C.coral); b.box(0, .5, -.26, .48, .36, .04, C.teal); b.card(0, .56, -.236, .3, .2, C.sky);
  }, s);
}
// 水瓶壓在手電筒上：整支瓶子會亮
function bottleLamp(b, x, y, z, s = 1) {
  b.at(x, y, z, 0, () => {
    b.cyl(0, 0, 0, .1, .1, .05, 8, C.coral, { layer: 'lume' }); b.cyl(0, .05, 0, .1, .11, .2, 8, '#ffe9b0', { layer: 'lume', edge: 0 }); b.cyl(0, .25, 0, .11, .045, .1, 8, '#fff4cf', { layer: 'lume', edge: 0 }); b.cyl(0, .35, 0, .045, .045, .05, 6, C.blue, { layer: 'lume', edge: 0 }); b.cyl(0, .12, 0, .108, .11, .07, 8, '#fffdf0', { layer: 'lume', open: true, edge: 0 });
  }, s);
}
// 圓圓的光暈；up 為真時立起來面向鏡頭
function halo(b, x, y, z, r, a, up = false, c = [1, .74, .38]) {
  const L = b.layer('halo'), n = 20, rings = [[0, 1], [.28, .62], [.6, .2], [1, 0]], id = L.count;
  rings.forEach(([k, o]) => { for (let i = 0; i < n; i++) { const t = i / n * TAU, p = up ? [x + Math.cos(t) * r * k, y + Math.sin(t) * r * k, z] : [x + Math.cos(t) * r * k, y, z - Math.sin(t) * r * k]; L.p.push(...b.pt(p)); L.c.push(c[0], c[1], c[2], a * o); L.count++; } });
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, A = id + j * n + i, B = id + j * n + k, D = A + n, E = B + n; L.i.push(A, D, E, A, E, B); }
}
function cone(b, x, z, s = 1) { b.cyl(x, 0, z, .17 * s, .03, .52 * s, 6, C.coral); b.cyl(x, .2 * s, z, .118 * s, .09 * s, .11 * s, 6, C.white, { open: true }); b.box(x, 0, z, .38 * s, .04, .38 * s, C.coral); b.soft(x, z, .3, .3, .18, .3); }
const rope = (b, p, q, sag = .16, c = C.mustard) => { let a = p; for (let i = 1; i <= 6; i++) { const k = i / 6, e = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k - Math.sin(k * PI) * sag, p[2] + (q[2] - p[2]) * k]; b.rod(a, e, .022, i % 2 ? c : C.paper, { n: 4 }); a = e; } };
function barrier(b, x, z, ry, w = 1.5) { b.soft(x, z, ry ? .3 : w, ry ? w : .3, .2, .3); b.at(x, 0, z, ry, () => { for (const s of [-1, 1]) { b.rod([s * w * .42, 0, .2], [s * w * .42, .78, 0], .028, C.woodD); b.rod([s * w * .42, 0, -.2], [s * w * .42, .78, 0], .028, C.woodD); } const n = 6; for (let i = 0; i < n; i++) b.box(-w / 2 + w * (i + .5) / n, .52, 0, w / n, .22, .05, i % 2 ? C.paper : C.mustard, { edge: .4 }); b.box(0, .3, 0, w * .96, .08, .04, C.woodL); }); }
// 蓋帆布的素色卡車：車頭朝 +x，沒有任何標誌
function canvasTruck(b) {
  b.soft(0, 0, 4.6, 1.7, .45, .42);
  b.at(0, 0, 0, PI / 2, () => {
    for (const w of [-1.75, -.95, 1.45]) for (const s of [-.78, .78]) b.at(s, .36, w, 0, () => b.cyl(0, -.1, 0, .36, .36, .2, 10, C.ink, { top: '#5f5c62', bottom: true, edge: 0 }), 1, 0, PI / 2);
    b.box(0, .5, -.5, 1.5, .16, 3.8, '#57544f'); b.prism([[.95, .55], [2.35, .55], [2.35, 1.12], [2.02, 2.02], [.95, 2.02]], 0, 1.72, '#8c9678');
    b.face([[-.72, 1.2, 2.335], [.72, 1.2, 2.335], [.7, 1.88, 2.09], [-.7, 1.88, 2.09]], C.glass); for (const s of [-1, 1]) { const X = s * .865, q = [[X, 1.2, 2.16], [X, 1.2, 1.2], [X, 1.84, 1.2], [X, 1.84, 1.95]]; b.face(s > 0 ? q : q.reverse(), C.glass); b.box(s * .6, .78, 2.36, .24, .2, .05, C.cream); }
    b.box(0, .58, 2.38, 1.7, .14, .08, '#6e7560'); b.box(0, .66, -.85, 1.75, .5, 3.1, '#8c9678', { pat: PAT.plank });
    b.at(0, 0, -.85, PI / 2, () => { const P = [[-.86, 1.1], [.86, 1.1], [.86, 1.95], [.6, 2.36], [-.6, 2.36], [-.86, 1.95]]; b.prism(P, 0, 3.04, '#b8a97c', { side: '#a5976c' }); for (const k of [-1.5, -.75, 0, .75, 1.5]) b.prism(P.map(([a, y]) => [a * 1.012, y + (y > 2 ? .012 : 0)]), k, .05, '#cbbd92'); });
  });
}
// 社區公車：車頭朝 +x，車門在南側（靠站牌那一側）
function townBus(b) {
  const L = 5.7, W = 1.95; b.soft(0, 0, L, W, .4, .42);
  for (const x of [-1.75, 1.85]) for (const s of [-.86, .86]) b.at(x, .36, s, PI / 2, () => b.cyl(0, -.1, 0, .36, .36, .2, 10, C.ink, { top: C.steel, bottom: true, edge: 0 }), 1, 0, PI / 2);
  b.box(0, .34, 0, L, .82, W, C.teal, { top: C.teal }); b.box(0, 1.16, 0, L, .1, W + .02, C.paper); b.box(0, 1.26, 0, L - .04, .9, W - .04, C.cream); b.box(0, 2.16, 0, L, .2, W, C.teal, { top: '#8fbdb8' }); b.box(-.9, 2.36, 0, 1.5, .18, 1.1, C.steel);
  b.at(0, 0, W / 2, 0, () => { // 南側：窗、前後門
    for (const x of [-2.25, -.1, .75, 1.6]) { b.card(x, 1.3, .0, .76, .78, C.glass, { layer: 'busGlass', edge: 0 }); b.card(x, 1.66, .006, .76, .03, C.paper, { edge: 0 }); }
    for (const x of [-1.15, 2.42]) { b.card(x, .42, .012, .78, 1.7, C.navy, { edge: 0 }); for (const s of [-1, 1]) b.card(x + s * .19, .5, .018, .33, 1.54, C.glass, { layer: 'busGlass' }); }
    b.card(0, .78, .01, L * .98, .1, C.yellow, { edge: 0 }); b.sign(-.0, .87, .016, 1.2, .26, (g, w, h) => { plate(g, w, h, '#5f9e9b'); txt(g, '社區公車', w / 2, h / 2, h * .82, '#fff6e2', 800); }, { ppm: 150 });
  });
  b.at(L / 2, 0, 0, PI / 2, () => { b.card(0, 1.2, .012, W * .86, .92, C.glass, { layer: 'busGlass' }); b.card(0, 2.18, .012, 1.3, .16, '#fff0c0', { layer: 'lume', edge: 0 }); for (const s of [-1, 1]) { b.box(s * .68, .56, .02, .3, .2, .05, '#fff2c4', { layer: 'lume' }); } b.box(0, .36, .04, W * .98, .14, .1, C.paper); });
  for (const s of [-1, 1]) b.at(L / 2 + .02, .078, s * .55, 0, () => { const L2 = b.layer('halo'), k = L2.count; for (const [x, z, a] of [[0, -.16, .5], [0, .16, .5], [4.6, 1.3, 0], [4.6, -1.3, 0]]) { L2.p.push(...b.pt([x, 0, z])); L2.c.push(1, .82, .5, a); L2.count++; } L2.i.push(k, k + 1, k + 2, k, k + 2, k + 3); });
  halo(b, -1.15, .06, W / 2 + .5, 1.3, .34);
}

// 小鎮後五天的變化：全部標上名字，平常看不到；用自己的亂數，不會動到前兩天的街景
const DRAPE = { chen: [-4.95, .95, 5.80, 1.4, 1.1, C.apricot], yi: [2.66, 1.12, -12.088, .28, .78, C.sky], store: [-15.05, .62, 6.99, 2.0, 1.75, C.sage], center: [20.85, .95, 6.70, 1.8, 1.35, C.cream], shelter: [20.75, .75, -9.40, 1.5, 1.5, C.pink] };
// 拉好的窗簾：一褶一褶，兩片中間和下緣透一點點光
function drape(b, x, y, z, w, h, c) {
  const n = Math.max(2, Math.round(w / .16)), s = w / n;
  for (let i = 0; i < n; i++) b.box(x - w / 2 + s * (i + .5), y, z + (i % 2) * .014, s * 1.02, h, .02, c, { edge: 0, skip: 'n' });
  b.box(x, y + h - .03, z + .02, w + .1, .06, .05, C.woodL, { skip: 'n' });
  b.card(x, y + .02, z + .042, .018, h - .08, '#e8b766', { layer: 'lume', edge: 0 }); b.card(x, y - .004, z + .042, w * .94, .016, '#e8b766', { layer: 'lume', edge: 0 });
}
const LAMPS5 = { chen: [-4.95, .9, 5.86], yi: [2.36, .98, -12.42], store: [-15.95, .86, 7.5], center: [20.85, .9, 6.76], shelter: [20.75, .64, -9.36] };
const BUS_AT = [7.7, 11.95];
function townLater(b) {
  // 斜坡：斑馬線兩端才推得過去
  const G = { layer: 'ground', edge: 0 };
  const ramp = (x, z, w, d) => { b.flat(x, z, w, d, .012, '#ecd9a8', G); const v = w > d, n = Math.round((v ? w : d) / .24); for (let i = 0; i < n; i++) for (const k of [-1, 0, 1]) { const t = -.5 + (i + .5) / n; b.flat(x + (v ? t * w : k * w * .3), z + (v ? k * d * .3 : t * d), .1, .1, .016, C.mustard, G); } };
  for (const [x, zs] of [[-3.9, [-6.65, -1.55, 8.95, 13.65]], [3.9, [-6.65, -1.55, 8.95, 13.65]], [15.2, [-6.65, -1.55]], [-17.3, [-6.65, -1.55]]]) for (const z of zs) ramp(x, z, 2.1, .42);
  for (const x of [-2.35, 2.35]) { ramp(x, 7.7, .42, 1.9); ramp(x, -.4, .42, 1.9); }
  // 小怡家對著巷子的凸窗（沒點燈時也在）
  b.box(2.6, .98, -12.5, .5, .06, .92, C.woodL, { bottom: true }); b.box(2.66, 1.04, -12.5, .38, .95, .8, C.white); b.wseed = b.r(.15, .9); b.face([[2.465, 1.12, -12.86], [2.465, 1.12, -12.14], [2.465, 1.9, -12.14], [2.465, 1.9, -12.86]], C.glass, { glow: .7, edge: 0 }); b.card(2.66, 1.12, -12.094, .28, .78, C.glass, { glow: .7, edge: 0 }); b.wseed = 0; b.box(2.62, 1.99, -12.5, .52, .08, .98, C.coral);
  // 收到燈的那幾家：燈在屋裡，窗簾拉好，只剩邊上一絲暖光
  for (const [k, [x, y, z]] of Object.entries(LAMPS5)) b.tagged('lit_' + k, () => { const [X, Y, Z, w, h, c] = DRAPE[k]; drape(b, X, Y, Z, w, h, c); if (k === 'yi') b.at(2.462, 1.12, -12.5, -PI / 2, () => drape(b, 0, 0, 0, .7, .78, c)); });
  // 擋住人行道的兩台機車，和挪開以後
  b.tagged('scoot', () => { b.at(5.45, 0, 8.58, 0, () => { scooter(b, 0, 0, PI / 2 + .06, C.coral); scooter(b, 1.5, .02, PI / 2 - .08, C.teal); }, .95); b.block(6.2, 8.6, 3.0, .62); });
  b.tagged('scootAside', () => { scooter(b, 10.55, 7.0, .12, C.coral); scooter(b, 11.35, 6.95, -.06, C.teal); b.block(10.95, 7.0, 1.4, 1.5); });
  // 里長拉的繩子
  b.tagged('hold', () => { const xs = [-3.5, -1.75, 0, 1.75, 3.6, 5.6, 8.4, 11.2, 14.0]; xs.forEach((x, i) => { cone(b, x, -1.38, 1.15); if (i) rope(b, [xs[i - 1], .56, -1.38], [x, .56, -1.38], .13); }); for (const x of [-12.6, -11.3]) cone(b, x, -1.38, 1.05); rope(b, [-12.6, .5, -1.38], [-11.3, .5, -1.38], .1); b.block(0, -1.4, 46, .3); });
  // 家門口暫時封起來
  b.tagged('closed', () => {
    for (const x of [-10.1, -8.3, -6.5, -4.7]) barrier(b, x, -1.95, 0, 1.55); for (const z of [-7.9, -6.0, -4.1]) { barrier(b, -10.85, z, PI / 2, 1.5); barrier(b, -2.75, z, PI / 2, 1.5); }
    const board = (x, z) => { b.soft(x, z, 1.4, .3, .25, .3); for (const s of [-.62, .62]) b.rod([x + s, 0, z - .05], [x + s, 1.75, z - .05], .035, C.woodD); b.box(x, .85, z, 1.6, .92, .06, C.mustard); b.sign(x, .9, z + .036, 1.5, .82, (g, w, h) => { plate(g, w, h, '#fff8e6', '#8a5d3e', 4); txt(g, '檢查中', w / 2, h * .33, h * .36, '#a9483a', 900); txt(g, '請繞道', w / 2, h * .73, h * .3, '#4a4550', 800); }, { ppm: 130 }); };
    board(-3.6, -2.6); board(-9.6, -2.6); b.block(-6.8, -5.35, 8.4, 7.3);
  });
  // 路口的空紙箱
  b.tagged('pigeon', () => { b.soft(3.2, 4.0, .7, .6, .25, .36); b.at(3.2, 0, 4.0, .14, () => { b.box(0, 0, 0, .78, .5, .6, C.kraft, { top: '#a98456' }); b.box(0, .5, 0, .1, .006, .6, C.cream, { edge: 0 }); b.card(0, .14, .304, .34, .2, C.paper, { edge: 0 }); for (const s of [-1, 1]) b.face([[s * .39, .5, .3], [s * .39, .5, -.3], [s * .62, .42, -.3], [s * .62, .42, .3]], C.woodL, { layer: 'thin' }); }); b.block(3.2, 4.0, .7, .5); });
  b.tagged('wheelT', () => { wheelchair(b, -5.75, 7.45, .5); b.block(-5.75, 7.45, .5, .5); });
  // 會動的車（做在原點，開的時候才移到街上）
  b.tagged('convoy', () => canvasTruck(b)); b.tagged('bus', () => { b.block(BUS_AT[0], BUS_AT[1], 5.7, 1.9); townBus(b); });
}
// 輪椅能不能過：路緣石只有斜坡那幾段推得上去
const CURB_H = [[-6.65, 1.75], [-1.55, 2.35], [8.95, 2.35], [13.65, 0]];
function onCurb(x, z) {
  const e = .1, a = Math.abs(x);
  for (const [c, open] of CURB_H) if (Math.abs(z - c) < e && a > open - e && Math.abs(a - 3.9) > 1.05 && !(c < 0 && (Math.abs(x - 15.2) < 1.05 || Math.abs(x + 17.3) < 1.05))) return true;
  return Math.abs(a - 2.35) < e && z > -1.55 - e && z < 8.95 + e && !(z > 6.75 && z < 8.65) && !(z > -1.35 && z < .55);
}

// 家裡：地鋪、睡前擺的四樣東西
const PUT_AT = { putDoor: [4.02, 3.18], putSofa: [3.4, -.32], putTable: [-.55, 1.0], putWater: [-3.52, 1.72] };
const PUT_OFF = { torch: [-.27, .2, .5], shoes: [.24, .22, -.15], bag: [-.24, -.24, .2], dino: [.25, -.24, -.35] };
function homeLater(b) {
  b.tagged('beds', () => { [['#8fb3c9', C.paper], ['#e6a08a', C.cream], ['#f0c766', C.paper], ['#a9c29a', C.cream]].forEach(([c, p], i) => { const x = .1 + i * .8, z = 1.6; b.soft(x, z, .7, 1.45, .14, .28); b.box(x, 0, z, .72, .055, 1.5, C.paper, { layer: 'ground' }); b.box(x, .055, z + .22, .74, .02, 1.06, c, { layer: 'ground' }); b.flat(x, z + .02, .74, .1, .079, C.white, { layer: 'ground', edge: 0 }); for (let k = 0; k < 3; k++) b.flat(x, z + .3 + k * .22, .74, .035, .079, C.cream, { layer: 'ground', edge: 0 }); b.box(x, .055, z - .55, .5, .07, .28, p, { layer: 'ground' }); }); });
  b.tagged('put_torch', () => { b.soft(0, 0, .3, .14, .12, .36); b.at(0, .085, 0, 0, () => { b.cyl(0, -.16, 0, .062, .062, .28, 8, '#d9603f'); b.cyl(0, .12, 0, .062, .11, .1, 8, C.yellow, { top: '#fff6d8' }); b.box(0, -.02, .062, .04, .07, .02, C.white, { edge: 0 }); }, 1.15, 0, -PI / 2); });
  b.tagged('put_shoes', () => { for (const s of [-1, 1]) { b.soft(s * .1, 0, .1, .26, .08, .34); b.at(s * .1, 0, s * .025, s * .08, () => { b.prism([[-.15, 0], [.18, 0], [.18, .035], [-.15, .035]], 0, .13, C.paper); b.prism([[-.15, .035], [.18, .035], [.17, .075], [.05, .11], [-.02, .17], [-.15, .17]], 0, .12, '#e2694e'); b.flat(0, -.075, .08, .11, .172, C.ink, { edge: 0 }); for (const k of [.02, .06]) b.box(0, .1 + (.06 - k) * .5, k, .09, .012, .015, C.white, { edge: 0 }); }); } });
  b.tagged('put_bag', () => { b.soft(0, 0, .4, .26, .14, .38); b.prism([[-.14, 0], [.14, 0], [.15, .34], [.04, .47], [-.14, .47]], 0, .4, C.coral); b.box(0, .05, .16, .29, .19, .07, '#c7634b'); b.box(0, .19, .2, .18, .025, .01, C.yellow, { edge: 0 }); b.card(0, .3, .13, .2, .05, C.paper, { edge: 0 }); b.rod([-.07, .47, -.04], [-.05, .56, -.04], .018, C.ink); b.rod([.07, .47, -.04], [.05, .56, -.04], .018, C.ink); b.rod([-.05, .56, -.04], [.05, .56, -.04], .018, C.ink); });
  b.tagged('put_dino', () => dinoToy(b));
  // 晚上拉上的窗簾、餐桌上的水瓶燈：光留在屋裡
  b.tagged('drawn', () => { for (let i = 0; i < 18; i++) b.box(-1.97 + i * .132, .72, -3.9 + .25 + (i % 2) * .03, .14, 1.77, .03, '#e8a98c', { edge: 0, jit: .05 }); });
  b.tagged('lampDine', () => { bottleLamp(b, -1.31, .74, .5, .8); halo(b, -1.31, 1.0, .62, .8, .3, true); halo(b, -1.45, .75, .55, 1.1, .16); });
  // 三支水瓶燈都亮起來的矮桌
  b.tagged('lamps3', () => { for (const [x, z] of [[2.3, -1.12], [2.66, -.98], [2.44, -.72]]) { bottleLamp(b, x, .4, z, .95); } halo(b, 2.46, .7, -.7, 1.2, .3, true); halo(b, 2.4, .03, -.7, 2.6, .2); });
}
function dinoToy(b) { // 小宇的恐龍「隊長」
  const g = '#6fa562', d = '#4f8350'; b.soft(0, 0, .3, .3, .12, .36);
  for (const s of [-1, 1]) b.box(s * .08, 0, .02, .1, .1, .17, d); b.prism([[-.13, .07], [.1, .07], [.14, .2], [.09, .34], [-.04, .34], [-.12, .2]], 0, .24, g); b.prism([[-.1, .06], [-.1, .19], [-.36, .05], [-.35, .0]], 0, .12, g);
  b.box(0, .32, .07, .22, .16, .24, g); b.box(0, .32, .2, .19, .08, .1, '#86b978'); b.prism([[.1, .1], [.145, .2], [.1, .31]], 0, .14, '#f1e3b0'); for (const s of [-1, 1]) { b.card(s * .06, .42, .192, .035, .045, C.ink, { edge: 0 }); b.box(s * .14, .22, .1, .04, .05, .1, d); b.card(s * .045, .31, .252, .03, .035, C.white, { edge: 0 }); }
  for (const [z, y, k] of [[0, .48, .07], [-.08, .34, .08], [-.17, .2, .07], [-.26, .12, .05]]) b.prism([[z - k * .7, y - .01], [z + k * .7, y - .01], [z - .01, y + k * 1.3]], 0, .035, C.mustard);
}

// ================================================================ 老公寓樓梯間（同一塊地板，四層樓換佈置）
function buildStair(b) {
  const w = 7.0, d = 6.2, zn = -3.1, hole = [2.2, 3.34, -1.95, 1.3];
  room(b, w, d, 2.9, { floor: '#d3c7b2', floorPat: PAT.terrazzo, wall: '#f1e6cc', band: '#a9c0a8', bh: 1.1, skirt: '#8aa58c', hole, holeC: '#8b8790' });
  // 往下的樓梯：真的往地板底下走
  // 磁磚拼的地板邊框
  for (const [x, z, W, D] of [[-.45, 2.35, 4.6, .16], [-.45, -1.5, 4.6, .16], [-2.67, .43, .16, 3.7], [1.77, .43, .16, 3.7]]) b.flat(x, z, W, D, .004, '#a9705a', { layer: 'ground', edge: 0 }); for (let i = 0; i < 4; i++) b.at(-.45, .001 + i * .001, .43, PI / 4, () => b.flat(0, 0, [1.9, 1.7, 1.0, .5][i], [1.9, 1.7, 1.0, .5][i], 0, ['#a9705a', '#dccfb9', '#8fae9e', '#e6d9c0'][i], { layer: 'ground', edge: 0 }));
  const n = 11, rise = .2, run = (hole[3] - hole[2]) / n, xc = (hole[0] + hole[1]) / 2, ww = hole[1] - hole[0];
  b.tagged('fdown', () => {
    for (let i = 0; i < n; i++) { const k = 1 - i / n * .62, y = -rise * (i + 1), z = hole[3] - run * (i + .5), c = '#' + new b.T.Color('#ddd2bd').multiplyScalar(k * k).getHexString(); b.box(xc, y - .3, z, ww, .3, run, c, { skip: 'new' }); b.flat(xc, z + run * .36, ww * .96, run * .16, y + .004, '#' + new b.T.Color(C.yellow).multiplyScalar(k * k).getHexString(), { edge: 0 }); }
    b.face([[hole[0] + .004, 0, hole[3]], [hole[0] + .004, 0, hole[2]], [hole[0] + .004, -2.6, hole[2]], [hole[0] + .004, -2.6, hole[3]]].reverse(), '#77727c', { edge: 0 }); b.face([[hole[1] - .004, 0, hole[2]], [hole[1] - .004, 0, hole[3]], [hole[1] - .004, -2.6, hole[3]], [hole[1] - .004, -2.6, hole[2]]].reverse(), '#8b8692', { edge: 0 }); b.card(xc, -2.6, hole[2] + .01, ww, 2.6, '#4c4956', { edge: 0 });
    // 欄杆：西側與北側
    const R = (p, q, r = .032, c = '#c4594a') => b.rod(p, q, r, c, { n: 6 }), X = hole[0] - .06; R([X, .95, hole[3]], [X, .95, hole[2]]); R([X, .95, hole[2]], [hole[1], .95, hole[2]]); for (let i = 0; i <= 8; i++) { const z = hole[3] + (hole[2] - hole[3]) * i / 8; R([X, 0, z], [X, .95, z], i % 8 ? .014 : .035, C.tealD); } for (let i = 1; i <= 3; i++) R([X + i * .36, 0, hole[2]], [X + i * .36, .95, hole[2]], .014, C.tealD); b.ball(X, 1.02, hole[3], .07, '#c4594a', { low: true, wob: 0 });
    b.box(3.47, 1.2, .2, .05, .34, .9, C.leafD);
  });
  b.block(xc, (hole[2] + hole[3]) / 2, ww + .1, hole[3] - hole[2]); b.block(xc, -2.6, ww + .1, 1.0);
  // 住戶大門：門框、鐵門、春聯、門鈴
  const door = (x, c, num, o = {}) => b.at(x, 0, zn, 0, () => { b.box(0, 0, .05, 1.26, 2.24, .12, C.woodD, { skip: 'n' }); b.card(0, 0, .115, 1.04, 2.1, c); for (let i = 0; i < 2; i++) b.card(0, .16 + i * .98, .121, .76, .8, c, { jit: .1 }); for (let i = 0; i < 5; i++) b.box(-.3 + i * .15, 1.2, .128, .022, .7, .012, C.steel, { edge: 0, skip: 'n' }); b.box(.4, .98, .15, .06, .18, .07, C.yellow, { edge: 0 }); b.sign(0, 1.98, .13, .3, .13, (g, W, H) => { plate(g, W, H, '#3d5475'); txt(g, num, W / 2, H / 2, H * .8, '#fff', 700); }, { ppm: 220 }); if (o.red) for (const s of [-1, 1]) b.sign(s * .78, .85, .02, .22, 1.2, (g, W, H) => { g.fillStyle = '#c8503f'; g.fillRect(-3, -3, W + 6, H + 6); [...(s < 0 ? '出入平安' : '家和人安')].forEach((q, i) => txt(g, q, W / 2, H * (i + .5) / 4, W * .78, '#f6dfa4', 700)); }, { ppm: 140 }); b.box(-.82, 1.32, .03, .1, .14, .05, C.white); b.box(0, 0, .5, 1.0, .02, .46, o.mat || C.brick); b.box(0, 2.28, .1, .3, .12, .12, C.paper, { glow: .7 }); });
  const floorNo = (tag, t, c) => b.tagged(tag, () => { b.box(-.24, 1.35, zn + .02, .72, .62, .04, c, { skip: 'n' }); b.sign(-.24, 1.38, zn + .044, .64, .55, (g, W, H) => { plate(g, W, H, c); txt(g, t, W / 2, H / 2, H * .8, '#fff6e2', 900); }, { ppm: 170 }); });
  floorNo('f3', '3F', '#d17a55'); floorNo('f2', '2F', '#5f9e9b'); floorNo('f1', '1F', '#6d8f5a'); floorNo('b1', 'B1', '#3d5475');
  b.tagged('f3', () => { door(-1.6, '#7f8f6d', '12-3', { red: true, mat: C.teal }); door(1.12, '#a96a4c', '14-3'); b.soft(-3.05, -2.6, .6, .6, .2, .3); pot(b, -3.1, 0, -2.65, 1.7, 1); pot(b, -2.68, 0, -2.75, 1.1, 2); // 阿伯種的花
    b.box(-3.2, 0, -.9, .46, .52, 1.3, C.woodL); for (let i = 0; i < 4; i++) pot(b, -3.2, .52, -1.4 + i * .32, .75, i % 4); b.box(.42, 0, zn + .24, .46, .7, .32, C.woodL); for (let i = 0; i < 2; i++) b.box(.42, .12 + i * .3, zn + .42, .3, .1, .1, [C.navy, C.brick][i]); });
  b.tagged('f2', () => { door(-1.6, '#5f8a8d', '12-2'); door(1.12, '#c4794a', '14-2', { red: true, mat: C.sage }); bicycle(b, -3.1, -.7, .04, C.coral); b.box(-3.1, 0, -2.65, .55, .9, .5, C.sage, { pat: PAT.plank }); b.box(-3.1, .9, -2.65, .4, .3, .34, C.kraft); b.box(.42, 0, zn + .26, .6, .36, .4, C.kraft); b.box(.42, .36, zn + .26, .5, .28, .36, C.woodL); });
  b.tagged('f1', () => { door(-1.6, '#8d8aa5', '12-1'); // 一樓大門（關著）與信箱
    b.box(1.12, 0, zn + .05, 1.7, 2.4, .12, '#8d4438', { skip: 'n' }); for (const s of [-1, 1]) { b.card(1.12 + s * .39, .04, zn + .118, .74, 2.24, '#c4594a'); for (let i = 0; i < 3; i++) b.card(1.12 + s * .39, .16 + i * .7, zn + .124, .52, .56, '#d56f5c', { jit: .05 }); } b.box(1.19, 1.02, zn + .15, .06, .2, .06, C.yellow, { edge: 0 });
    for (let i = 0; i < 8; i++) { const x = -3.28 + (i % 4) * .33, y = 1.05 + Math.floor(i / 4) * .34; b.box(x, y, zn + .1, .29, .3, .16, [C.teal, C.mustard, C.sage, C.coral][(i * 3) % 4], { skip: 'n' }); b.card(x, y + .19, zn + .184, .2, .035, C.ink, { edge: 0 }); } scooter(b, -3.0, -.75, .04, C.mustard); b.cyl(.3, 0, zn + .3, .16, .2, .46, 8, C.teal, { top: C.ink }); for (let i = 0; i < 3; i++) b.rod([.28, .1, zn + .3], [.2 + i * .1, .92, zn + .24 + i * .05], .03, [C.coral, C.navy, C.yellow][i]); });
  b.block(-3.12, -1.0, .72, 2.0); b.block(-3.0, -2.75, .9, .6); b.block(.36, zn + .26, .5, .4);
  // 地下室：儲藏架、舊沙發墊、靠牆長椅
  b.tagged('b1', () => {
    b.card(0, 0, zn + .012, w, 2.9, '#cfc8ba', { edge: 0 }); b.card(0, 0, zn + .014, w, 1.1, '#8fae9e', { edge: 0 }); b.flat(xc, -.32, ww + .16, 3.4, .006, '#cabfae', { layer: 'ground', edge: 0, pat: PAT.terrazzo });
    b.at(xc, 0, hole[3], PI / 2, () => stairsUp(b, 0, 0, ww * .96, 13, .21, .33, '#bdb5a6', { top: '#d9d2c3', skip: '' })); b.rod([hole[0] - .02, .95, hole[3]], [hole[0] - .02, 3.4, hole[3] - 3.7], .035, C.yellow); for (let i = 0; i < 6; i++) b.rod([hole[0] - .02, .1 + i * .42, hole[3] - .3 - i * .64], [hole[0] - .02, 1.1 + i * .42, hole[3] - .3 - i * .64], .018, C.tealD);
    for (const [y, c, r] of [[2.62, '#c98a6b', .07], [2.44, C.steel, .05]]) b.rod([-3.5, y, zn + .14], [3.5, y, zn + .14], r, c, { n: 6 });
    b.at(0, 0, 2.6, 0, () => { b.box(-3.18, 0, -1.0, .56, .96, 2.0, C.woodD); for (let r = 0; r < 2; r++) { b.face([[-2.895, .06 + r * .47, -.05], [-2.895, .06 + r * .47, -1.95], [-2.895, .44 + r * .47, -1.95], [-2.895, .44 + r * .47, -.05]], '#6d4a33', { edge: 0 }); let z = -.2; while (z > -1.75) { const q = b.r(.2, .38); b.box(-2.98, .07 + r * .47, z - q / 2, .22, b.r(.2, .34), q * .9, b.pick([C.kraft, C.woodL, C.teal, C.paper, C.sage, C.coral])); z -= q + .03; } } });
    for (const [x, z, y, c] of [[-1.95, .75, .2, '#c98b6a'], [-.85, 1.15, -.12, '#6f9f9c']]) { b.soft(x, z, .7, .6, .2, .3); b.at(x, 0, z, y, () => { b.box(0, 0, 0, .8, .16, .66, c); b.box(0, .16, 0, .7, .03, .56, C.cream); }); } bottleLamp(b, -1.35, 0, -.55, 1.5); halo(b, -1.35, .3, -.4, .75, .4, true); halo(b, -1.35, .02, -.5, 2.3, .34); b.soft(.62, .05, .5, .5, .2, .3); b.box(.55, 0, .75, .5, .4, .44, C.kraft); b.box(.55, .4, .75, .38, .26, .34, C.woodL); for (let i = 0; i < 3; i++) { const x = .28 + (i % 2) * .4 + (i > 1 ? .2 : 0), z = i > 1 ? -.35 : .05; b.cyl(x, 0, z, .17, .17, .42, 8, '#a8d2dc'); b.cyl(x, .42, z, .17, .06, .1, 8, '#c5e2e7'); b.cyl(x, .52, z, .06, .06, .05, 6, C.blue); }
  });
  b.block(-2.75, 2.6, 1.5, .5);
  return {
    size: { w, d }, bounds: [-w / 2, w / 2, zn, d / 2], view: { dist: 11.0, height: 10.4, fov: 40 }, lampAt: [0, 2.6, .3],
    spots: { entry: [.2, .6, PI], top: [1.55, -1.5, 0], mid: [0, .4, 0], door2: [-1.6, -1.95, PI], down: [2.75, 1.95, PI], wallA: [-3.08, -.28, 1.12], wallB: [-3.08, -1.52, .9], wallMe: [-2.42, -2.45, .3], wallC: [-1.68, -2.5, .14], wallD: [-.98, -2.5, 0], wallE: [-.24, -2.5, -.14], wallF: [.52, -2.45, -.3], me: [-.4, .7, PI] },
    marks: { roll: [-1.25, -1.3], door2: [-1.2, -1.4] }, door: null,
    props: [{ id: 'down', x: 2.75, z: 1.8, label: '往下走', o: [xc, -.3, -.2, 1.3, 1.1, 3.0] }, { id: 'door2', x: -1.6, z: -2.1, label: '阿伯的門', o: [-1.6, 0, zn + .1, 1.3, 2.2, .5] }],
  };
}

// ================================================================ 國小體育館（救濟站）
const BED = [[-1.6, 1.4], [-4.9, -2.2], [-1.7, -2.0], [1.8, -2.0], [4.8, -2.0], [4.4, 1.2]];
function buildGym(b) {
  const w = 13, d = 10, zn = -5, h = 4.1, win = [[-5.6, -3.9], [-.85, .85], [3.9, 5.6]];
  room(b, w, d, h, { floor: '#dcae74', floorPat: PAT.plank, wall: '#f5ead2', band: '#7fa9a4', bh: 1.25, skirt: C.tealD, door: 0, gap: 2.4, jamb: C.coral, rug: C.brick, rug2: C.mustard, cut: -1.2, open: win.map(([a, c]) => [a, c, 2.35, 3.6]) });
  b.box(0, 1.23, zn + .025, w, .06, .05, C.paper, { edge: 0 });
  // 高窗：晚上看得到外面的燈
  for (const [a, c] of win) b.at((a + c) / 2, 2.35, zn, 0, () => { const W = c - a; b.card(0, -.1, -.3, W + .5, 1.6, '#bcdde2', { layer: 'sky', edge: 0, jit: 0 }); for (let i = 0; i < 4; i++) { const x = -W * .38 + W * .25 * i, H = [.62, .4, .78, .5][i], cc = ['#cfc3ad', '#dcb9a0', '#b7c49a', '#bcc7cc'][i]; b.card(x, -.05, -.27 + i * .01, W * .25, H, cc, { layer: 'sky', edge: 0 }); for (let k = 0; k < 2; k++) { b.wseed = b.r(.1, .95); b.card(x - .07 + k * .15, H * .3 + k * .08, -.22, .1, .13, '#8a93a0', { glow: .9, edge: 0 }); b.wseed = 0; } } for (const x of [-W / 2, 0, W / 2]) b.box(x, 0, -.04, .08, 1.25, .2, C.white, { skip: 'n' }); b.box(0, .6, -.05, W, .05, .08, C.white, { skip: 'n' }); b.box(0, 1.2, -.04, W + .16, .09, .22, C.white, { skip: 'n' }); b.box(0, -.07, .05, W + .24, .08, .3, C.white, { skip: 'n' }); });
  for (const [a, c] of win) { const x = (a + c) / 2 + .7; b.beam([[x - .9, .012, 1.9], [x + .9, .012, 1.9], [x + .55, .012, -2.4], [x - .55, .012, -2.4]], [.08, .08, .5, .5]); }
  // 球場線
  const ln = (x, z, W, D, c = C.paper) => b.flat(x, z, W, D, .004, c, { layer: 'ground', edge: 0, jit: 0 }); ln(0, -3.35, 12.2, .06); ln(0, 4.3, 12.2, .06); for (const s of [-1, 1]) ln(s * 6.1, .48, .06, 7.7); ln(0, .48, .06, 7.7); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, e = (i + 1) / 28 * TAU, r = 1.35; b.face([[Math.cos(a) * r, .005, .48 - Math.sin(a) * r], [Math.cos(e) * r, .005, .48 - Math.sin(e) * r], [Math.cos(e) * (r - .06), .005, .48 - Math.sin(e) * (r - .06)], [Math.cos(a) * (r - .06), .005, .48 - Math.sin(a) * (r - .06)]], C.paper, { layer: 'ground', edge: 0, jit: 0 }); } for (const s of [-1, 1]) b.flat(s * 5.2, .48, 1.75, 2.6, .003, '#c98a62', { layer: 'ground', edge: 0, pat: PAT.plank });
  // 舞台與布幕
  b.soft(0, -4.3, 7.4, 1.1, .4, .35); b.box(0, 0, -4.42, 7.6, .52, 1.14, C.wood, { pat: PAT.plank, top: C.woodL, topPat: PAT.plank }); b.block(0, -4.42, 7.6, 1.14); b.box(0, 2.95, zn + .3, 7.9, .55, .1, '#a9483a', { skip: 'n' }); for (let i = 0; i < 16; i++) b.face([[-3.9 + i * .4875, 2.95, zn + .36], [-3.9 + (i + 1) * .4875, 2.95, zn + .36], [-3.9 + (i + .5) * .4875, 2.72, zn + .36]], C.mustard, { layer: 'thin' });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(s * (3.72 - i * .24), .52, zn + .24 + (i % 2) * .07, .25, 2.5, .05, i % 2 ? '#c8604c' : '#b8513f', { edge: .25 }); b.sign(0, 2.98, zn + .362, 2.6, .46, (g, W, H) => { plate(g, W, H, '#a9483a'); txt(g, '國小體育館', W / 2, H / 2, H * .72, '#ffe9b8', 900); }, { ppm: 150 });
  b.box(-1.5, .52, -4.5, .9, .5, .5, C.woodL); b.box(1.7, .52, -4.6, .24, .95, .3, C.ink); b.box(-2.35, .52, -4.6, .24, .95, .3, C.ink); for (const x of [1.7, -2.35]) for (const y of [.62, 1.0]) b.at(x, y + .16, -4.445, 0, () => b.cyl(0, 0, 0, .09, .09, .01, 8, C.steelD), 1, PI / 2);
  // 舞台上的小燈（熄燈後留著）
  b.cyl(-1.5, 1.02, -4.5, .1, .08, .05, 8, C.tealD); b.cyl(-1.5, 1.07, -4.5, .03, .03, .26, 5, C.tealD); b.cyl(-1.5, 1.31, -4.5, .21, .11, .22, 8, '#ffe2a2', { glow: 1, edge: 0 }); b.tagged('dim', () => { halo(b, -1.5, 1.4, -4.2, 1.9, .6, true); halo(b, -1.3, .02, -3.0, 3.4, .4); halo(b, 0, .05, 4.5, 1.5, .5, false, [.95, .8, .5]); b.beam([[-.95, .044, 4.95], [.95, .044, 4.95], [.55, .044, 3.0], [-.55, .044, 3.0]], [.34, .34, 0, 0]); });   // 門縫也有一道光
  // 籃框、時鐘、彩旗
  for (const s of [-1, 1]) b.at(s * 6.35, 2.25, .5, -s * PI / 2, () => { b.box(0, 0, 0, 1.3, .9, .06, C.white, { bottom: true }); b.box(0, .16, .035, .5, .04, .01, C.coral, { edge: 0 }); b.box(0, .5, .035, .5, .04, .01, C.coral, { edge: 0 }); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, e = (i + 1) / 10 * TAU, z = .28; b.rod([Math.cos(a) * .22, .14, z + Math.sin(a) * .22], [Math.cos(e) * .22, .14, z + Math.sin(e) * .22], .018, C.coral, { n: 4 }); b.rod([Math.cos(a) * .21, .13, z + Math.sin(a) * .21], [Math.cos(a + .3) * .13, -.24, z + Math.sin(a + .3) * .13], .008, C.white, { n: 3 }); } });
  b.at(2.9, 3.15, zn + .03, 0, () => { b.face(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [Math.cos(a) * .3, Math.sin(a) * .3, 0]; }), C.tealD); b.face(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return [Math.cos(a) * .25, Math.sin(a) * .25, .012]; }), C.white); b.card(0, 0, .02, .025, .18, C.ink, { edge: 0 }); b.box(.06, -.012, .025, .13, .024, .002, C.ink, { edge: 0 }); });
  for (let i = 0; i < 22; i++) { const x = -6.2 + i * .59, y = 3.95 - Math.sin(i / 21 * PI * 4) ** 2 * .2; b.face([[x - .15, y, zn + .1], [x, y - .3, zn + .1], [x + .15, y, zn + .1]], [C.coral, C.yellow, C.teal, C.sage, C.pink][i % 5], { layer: 'thin' }); }
  // 充電區：靠近大門和登記桌的一張桌子。睡鋪旁邊不放插座，半夜才不會有人在床邊走來走去
  b.side(3107, () => b.at(-2.95, 0, 4.42, 0, () => {
    b.soft(0, 0, 1.5, .6, .28, .34); b.box(0, .6, 0, 1.5, .06, .56, C.woodL, { pat: PAT.plank }); for (const x of [-.68, .68]) for (const z of [-.2, .2]) b.box(x, 0, z, .06, .6, .06, C.wood, { edge: 0 });
    b.box(0, .06, .27, 1.3, .52, .04, C.yellow); b.sign(0, .08, .295, 1.24, .47, (g, W, H) => { plate(g, W, H, '#ffe08a', '#8a5d3e', 4); txt(g, '充電區', W * .6, H / 2, H * .62, '#57432a', 900); g.fillStyle = '#d9603f'; g.beginPath(); for (const [u, v] of [[.17, .12], [.07, .56], [.13, .56], [.1, .9], [.22, .42], [.16, .42], [.21, .12]]) g.lineTo(W * u, H * v); g.fill(); }, { ppm: 200 });
    b.box(0, .66, -.13, 1.2, .07, .2, C.white); b.at(0, .732, -.13, 0, () => b.sign(0, 0, -.09, 1.1, .18, (g, W, H) => { plate(g, W, H, '#f7f2e4'); for (let i = 0; i < 5; i++) { const u = W * (i + .5) / 5; g.fillStyle = '#d8d2c2'; g.fillRect(u - H * .42, H * .08, H * .84, H * .84); g.fillStyle = '#3a3640'; g.fillRect(u - H * .2, H * .22, H * .11, H * .34); g.fillRect(u + H * .09, H * .22, H * .11, H * .34); g.beginPath(); g.arc(u, H * .72, H * .09, 0, TAU); g.fill(); } }, { ground: true, ppm: 300 }));
    [[-.48, -.2, C.navy], [-.12, .15, C.coral], [.3, -.1, C.teal]].forEach(([x, r, c]) => { b.at(x, .66, .13, r, () => { b.box(0, 0, 0, .15, .025, .24, c); b.flat(0, 0, .12, .2, .028, '#bfe3d2', { edge: 0, glow: .5 }); }); b.rod([x, .68, .02], [x + .04, .74, -.1], .012, C.white, { n: 4 }); });
    b.rod([-.6, .69, -.13], [-.8, .02, -.1], .018, C.coral, { n: 5 }); b.rod([-.8, .02, -.1], [-1.0, .02, .5], .018, C.coral, { n: 5 });
  })); b.block(-2.95, 4.42, 1.5, .56);
  // 廁所（東牆）與標示
  b.at(6.5, 0, -3.35, -PI / 2, () => { b.box(0, 0, .034, 1.25, 2.3, .06, C.white, { skip: 'n' }); b.card(0, 0, .07, 1.02, 2.12, C.tealD); b.card(0, 1.3, .075, .6, .55, C.glass, { glow: .5 }); }); b.box(5.75, 2.2, zn + .04, 1.1, .46, .05, C.tealD, { skip: 'n' }); b.sign(5.75, 2.22, zn + .07, 1.04, .4, (g, W, H) => { plate(g, W, H, '#3f7a7c', '#f7efdf', 3); txt(g, '廁所', W / 2, H / 2, H * .7, '#fff6e2', 800); }, { ppm: 170 });
  b.box(6.0, 0, -4.55, .7, .8, .5, C.paper); b.box(6.0, .8, -4.55, .74, .06, .54, C.sky); b.block(6.0, -4.6, .9, .7);
  // 登記桌
  b.soft(-4.4, 1.45, 2.1, .85, .3, .35); b.box(-4.4, .68, 1.45, 2.1, .06, .85, C.paper); for (const s of [-1, 1]) b.box(-4.4 + s * .9, 0, 1.45, .06, .68, .65, C.steelD); b.card(-4.4, .1, 1.88, 2.06, .58, C.leafD); b.sign(-4.4, .14, 1.886, 1.95, .5, (g, W, H) => { plate(g, W, H, '#fbf4e2', '#5f8a5c', 4); txt(g, '救濟站登記', W / 2, H / 2, H * .66, '#3f6a45', 900); }, { ppm: 150 }); b.box(-4.75, .74, 1.5, .4, .03, .3, C.white); b.box(-4.2, .74, 1.42, .34, .08, .26, C.sky); b.cyl(-3.75, .74, 1.3, .06, .05, .13, 7, C.coral); for (let i = 0; i < 3; i++) b.rod([-3.75, .8, 1.3], [-3.79 + i * .04, 1.0, 1.28], .01, [C.navy, C.teal, C.mustard][i]); b.block(-4.4, 1.45, 2.1, .85);
  const crateBox = (x, y, z, r, c = C.kraft, k = 1) => b.at(x, y, z, r, () => { b.box(0, 0, 0, .62 * k, .42 * k, .5 * k, c); b.box(0, .42 * k, 0, .1, .006, .505 * k, C.cream, { edge: 0 }); b.card(0, .1 * k, .252 * k, .3 * k, .2 * k, C.paper, { edge: 0 }); }); b.soft(-5.95, 1.9, .8, 1.5, .25, .32); crateBox(-6.05, 0, 1.4, .05); crateBox(-6.0, 0, 2.05, -.08, C.woodL); crateBox(-6.05, .42, 1.6, .12, C.woodL, .9); b.block(-6.05, 1.75, .8, 1.3);
  // 公用電話、公告板
  b.at(-6.5, 0, -.1, PI / 2, () => { b.box(0, .95, .06, .8, .95, .1, C.navy, { skip: 'n' }); b.box(0, 1.1, .2, .4, .55, .2, '#4f8a68'); b.box(-.1, 1.42, .31, .1, .22, .06, C.ink); b.card(.08, 1.3, .304, .18, .2, C.steel, { edge: 0 }); b.box(0, .92, .24, .86, .05, .4, C.woodL, { bottom: true }); b.sign(0, 1.92, .08, .8, .24, (g, W, H) => { plate(g, W, H, '#4f8a68'); txt(g, '公用電話', W / 2, H / 2, H * .74, '#fff6e2', 800); }, { ppm: 170 }); }); b.box(-6.2, 0, -.1, .5, .1, .7, C.steelD); b.block(-6.2, -.1, .6, .8);
  b.at(-5.65, 0, 4.05, .2, () => { b.soft(0, 0, 1.5, .3, .22, .3); for (const s of [-1, 1]) b.box(s * .72, 0, 0, .07, 1.7, .07, C.woodD); b.box(0, .62, 0, 1.55, 1.05, .077, C.woodL); b.sign(0, .67, .04, 1.44, .95, (g, W, H) => { plate(g, W, H, '#6f9f86'); g.fillStyle = '#dd7d62'; g.fillRect(0, 0, W, H * .22); txt(g, '大家的消息', W / 2, H * .115, H * .15, '#fff6e2', 900); [[.05, .3, .26, .6, '#fffaf0'], [.37, .3, .27, .28, '#fbe6a8'], [.37, .63, .27, .28, '#f7d2c2'], [.7, .3, .25, .6, '#fffaf0']].forEach(([x, y, a, c, q]) => { g.fillStyle = 'rgba(40,50,40,.3)'; g.fillRect(x * W + 3, y * H + 4, a * W, c * H); g.fillStyle = q; g.fillRect(x * W, y * H, a * W, c * H); g.fillStyle = 'rgba(74,69,80,.45)'; for (let k = 1; k < c * 11; k++) g.fillRect((x + .02) * W, (y + .02 + k * .075) * H, (a - .04 - (k % 3) * .03) * W, 3); }); }, { ppm: 150 }); }); b.block(-5.65, 4.05, 1.6, .5);
  // 墊子：我家那格另外收得起來（要擺長桌）
  const mat = (i, c, c2) => { const [x, z] = BED[i]; b.soft(x, z, 2.1, 1.8, .16, .26); b.box(x, 0, z, 2.2, .06, 1.9, c, { layer: 'ground' }); for (const k of [-.55, 0, .55]) b.flat(x + k, z, .02, 1.88, .063, c2, { layer: 'ground', edge: 0 }); for (let k = 0; k < 4; k++) b.box(x - .825 + k * .55, .06, z - .74, .4, .05, .24, k % 2 ? C.cream : C.white, { layer: 'ground' }); };
  b.tagged('mats', () => { mat(1, '#8fb3c9', '#b7d0dc'); mat(2, '#a9c29a', '#c8d8ba'); mat(3, '#e6b27a', '#f2d0a5'); mat(4, '#b9a9cc', '#d3c8df'); mat(5, '#e6a08a', '#f3c3b3'); });
  const small = (x, z, n, c, c2) => { const W = n * .55; b.soft(x, z, W - .1, 1.6, .16, .26); b.box(x, 0, z, W, .06, 1.7, c, { layer: 'ground' }); for (let k = 1; k < n; k++) b.flat(x - W / 2 + k * .55, z, .02, 1.68, .063, c2, { layer: 'ground', edge: 0 }); for (let k = 0; k < n; k++) b.box(x - W / 2 + (k + .5) * .55, .06, z - .64, .4, .05, .24, C.white, { layer: 'ground' }); };
  b.tagged('mats', () => small(4.35, 3.55, 4, '#cdbb9a', '#e4d7bd'));
  b.tagged('mat0', () => { small(1.35, 1.35, 2, '#cdbb9a', '#e4d7bd'); mat(0, '#f0c766', '#f8dea0'); b.soft(-1.6, .22, 2.2, .2, .15, .25); for (let i = 0; i < 4; i++) b.at(-2.42 + i * .55, 0, .24, (i % 2 ? -1 : 1) * .16, () => b.box(0, 0, 0, .56, .92, .05, i % 2 ? '#efe0bd' : C.paper)); b.block(-1.6, .24, 2.3, .22); });
  const photo = (x, y, z, W, H, r, draw) => b.at(x, y, z, 0, () => { b.card(0, 0, 0, W, H, C.white); b.sign(0, H * .16, .008, W * .84, H * .74, draw, { ppm: 200 }); b.card(0, H - .03, .012, W * .34, .07, C.yellow, { edge: 0 }); }, 1, 0, r);
  b.tagged('nosephoto', () => { photo(-2.42, .3, .33, .4, .46, .06, (g, W, H) => { plate(g, W, H, '#cfe3e6'); g.fillStyle = '#f3c9a4'; g.beginPath(); g.ellipse(W / 2, H * .52, W * .62, H * .6, 0, 0, TAU); g.fill(); g.fillStyle = '#3b2b2b'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(W / 2 + s * W * .24, H * .28, W * .08, H * .11, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(W / 2 + s * W * .1, H * .62, W * .055, H * .06, 0, 0, TAU); g.fill(); } g.strokeStyle = '#a2524a'; g.lineWidth = W * .05; g.beginPath(); g.arc(W / 2, H * .72, W * .2, .3, PI - .3); g.stroke(); }); });
  b.tagged('wallphoto', () => { b.at(-3.0, 0, .62, .25, () => radioArt(b)); photo(-1.62, .28, .33, .56, .46, -.04, (g, W, H) => { plate(g, W, H, '#f4ecd2'); g.strokeStyle = '#8f8a88'; g.lineWidth = H * .12; g.beginPath(); g.moveTo(0, H * .62); g.lineTo(W, H * .58); g.moveTo(W * .5, 0); g.lineTo(W * .48, H); g.stroke(); [['#dd7d62', .22, .28], ['#5f9e9b', .78, .26], ['#e3ab4a', .2, .84], ['#7fa668', .8, .82]].forEach(([c, x, y]) => { g.fillStyle = c; g.fillRect(W * (x - .1), H * (y - .1), W * .2, H * .2); }); g.strokeStyle = '#d9503f'; g.lineWidth = W * .02; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(W * .22, H * .4); g.lineTo(W * .5, H * .6); g.lineTo(W * .78, H * .4); g.stroke(); }); photo(-.86, .32, .33, .5, .42, .05, familyArt); });
  b.tagged('fold', () => { const fx = 1.7, fz = -.05; b.soft(-1.2, 3.0, 1.1, .7, .2, .3); b.box(-1.2, .4, 3.0, 1.15, .05, .72, C.woodL); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(-1.2 + i * .48, 0, 3.0 + j * .28, .06, .4, .06, C.wood, { edge: 0 }); for (let i = 0; i < 6; i++) b.at(-1.5, .45 + i * .018, 2.97, (i % 3 - 1) * .09, () => b.box(0, 0, 0, .34, .016, .42, i % 2 ? C.paper : C.white)); b.block(-1.2, 3.0, 1.15, .72); for (const [x, z, r, k] of [[-2.72, 2.9, .4, 0], [-2.5, 3.15, -.5, 1], [-2.82, 3.25, 1.2, 2]]) b.at(x + fx, .45, z + fz, r, () => paperFrog(b, ['#8cbf62', '#a7d07a', '#74ab5a'][k], .3)); });
  // 長桌：第七天晚上
  b.tagged('table', () => { b.soft(0, .95, 6.6, 1.0, .3, .36); b.box(0, .68, .95, 6.7, .06, 1.04, C.woodL, { pat: PAT.plank }); for (const x of [-3.1, -1.05, 1.05, 3.1]) for (const s of [-1, 1]) b.box(x, 0, .95 + s * .4, .07, .68, .07, C.wood, { edge: 0 }); b.box(0, .742, .95, 6.72, .008, .5, '#f3e6c4', { edge: 0 }); for (let i = 0; i < 14; i++) b.box(-3.25 + i * .5, .744, .95, .14, .009, .5, i % 2 ? C.coral : C.teal, { edge: 0 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -2.4 + i * 1.2, z = .95 + s * .33; b.cyl(x, .742, z, .06, .115, .07, 8, C.white, { top: b.pick([C.cream, C.mustard, C.apricot]) }); b.box(x + .19, .742, z, .016, .014, .24, C.woodD, { edge: 0 }); } b.cyl(-1.8, .742, .95, .19, .22, .17, 10, C.coral, { top: '#f4e2b0' }); b.cyl(1.8, .742, .95, .17, .2, .15, 10, C.teal, { top: C.leafL }); b.cyl(-.62, .742, .95, .1, .1, .24, 8, C.yellow); b.cyl(-.62, .82, .95, .103, .103, .09, 8, C.paper, { open: true, edge: 0 }); b.cyl(.72, .742, .98, .13, .2, .07, 8, C.paper); for (let i = 0; i < 4; i++) b.ball(.72 + Math.cos(i * 1.6) * .08, .84, .98 + Math.sin(i * 1.6) * .08, .07, b.pick([C.mustard, C.coral]), { low: true, wob: 0 }); bottleLamp(b, -2.75, .742, .95, .9); bottleLamp(b, 2.45, .742, .95, .9); halo(b, -2.75, .77, .95, .9, .5); halo(b, 2.45, .77, .95, .9, .5); for (const s of [-1, 1]) { b.soft(s * 1.8, 1.86, 2.3, .4, .22, .3); b.box(s * 1.8, .405, 1.86, 2.36, .06, .46, '#ecd2a0', { pat: PAT.plank }); b.box(s * 1.8, .3, 1.86, 2.0, .08, .06, '#cfa86f', { edge: 0 }); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(s * 1.8 + i * 1.02, 0, 1.86 + j * .15, .08, .41, .08, '#cfa86f', { edge: 0 }); b.block(s * 1.8, 1.86, 2.2, .3); } b.block(0, .95, 6.7, 1.0); });
  // 小晴家帶來的那一樣，放在正中間
  b.tagged('dish', () => { b.cyl(0, .744, .8, .2, .23, .06, 12, C.white); b.cyl(0, .8, .8, .15, .17, .12, 10, C.apricot, { top: C.yellow }); for (let i = 0; i < 5; i++) b.ball(Math.cos(i * 1.257) * .08, .94, .8 + Math.sin(i * 1.257) * .08, .045, i % 2 ? C.coral : C.leafL, { low: true, wob: 0 }); });
  b.tagged('flower', () => b.at(3.0, .742, .95, .3, () => { b.cyl(0, 0, 0, .15, .2, .22, 8, C.brick, { top: C.soil }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = i % 3 ? .15 : .06, y = .42 + (i % 3) * .07; b.rod([0, .2, 0], [Math.cos(a) * r, y, Math.sin(a) * r], .012, C.leafD, { n: 3 }); b.ball(Math.cos(a) * r, y + .04, Math.sin(a) * r, .075, b.pick([C.coral, C.pink, C.yellow, '#d86f8c']), { low: true, layer: 'leaf' }); } b.ball(0, .3, 0, .15, C.leaf, { low: true, layer: 'leaf' }); }));
  // 收起來的球、折疊椅
  b.box(6.0, 0, 3.6, .7, .6, 1.5, C.steel, { pat: PAT.tin }); for (let i = 0; i < 7; i++) b.ball(5.86 + (i % 2) * .28, .66, 3.05 + Math.floor(i / 2) * .33, .17, b.pick([C.coral, C.yellow, C.blue, C.brick]), { wob: 0 }); b.block(6.0, 3.6, .8, 1.6); b.soft(6.0, 3.6, .7, 1.5, .25, .32); pot(b, -6.05, 0, 3.05, 1.7, 1); b.round(-6.05, 3.05, .3); pot(b, -1.45, 0, 4.42, 1.0, 0); b.round(-1.45, 4.42, .25);
  const spots = { entry: [0, 3.6, PI], desk: [-4.4, .62, .3, 'fix', 0, [-3.0, 2.35]], deskFront: [-3.0, 2.35, -PI * .75], phone: [-5.45, -.1, -PI / 2], board: [-4.3, 4.1, -PI * .6], stage: [0, -3.3, 0], toilet: [5.75, -3.4, 0], watch: [-.62, 3.5, .1], watchSide: [.12, 3.56, -.1], feastWu: [-4.5, 3.1, .9], feastLin: [3.5, 3.35, -.5], feastGuard: [4.75, -.8, -.45], feastAn: [4.05, -1.25, -.35], feastDad: [-3.85, .95, PI / 2 - .25, 'chair', 1], feastX: [3.85, .95, -PI / 2 + .3, 'chair', 1], feastBy: [3.95, -.25, -.5], feastTeacher: [-3.3, -1.2, .45], pile: [-.2, 3.2, -PI / 2], foldA: [-.1, 2.45, -1.07], foldB: [.55, 2.95, -PI / 2], foldC: [-.6, 3.95, -2.5] };
  BED.forEach(([x, z], i) => 'abcd'.split('').forEach((k, j) => { spots[`bed${i}${k}`] = [x - .825 + j * .55, z + (j % 2 ? .22 : .1), 0]; })); for (let i = 0; i < 10; i++) spots['t' + (i + 1)] = [-2.4 + (i % 5) * 1.2, i < 5 ? .1 : 1.8, i < 5 ? 0 : PI, 'chair', 1];
  return {
    size: { w, d }, bounds: [-w / 2, w / 2, zn, d / 2], view: { dist: 12.6, height: 11.4, fov: 40 }, lampAt: [0, 3.5, .6],
    spots, marks: { feastTalk: [1.4, .5], beds: [0, -.6], feast: [0, .75], door: [0, 3.4], fold: [-1.1, 2.8], bed0: [-1.6, 1.0], row: [0, -1.9] },
    door: { x: 0, z: 4.55, label: '出去', toSpot: 'schoolDoor' },
    props: [...[1, 2, 3, 4, 5].map((i) => ({ id: 'bed' + i, x: BED[i][0], z: BED[i][1] + (i === 5 ? 1.35 : 1.35), label: '空墊子', o: [BED[i][0], -.05, BED[i][1], 2.2, .25, 1.9] })),
      { id: 'desk', x: -3.0, z: 2.35, label: '登記桌', o: [-4.4, 0, 1.45, 2.1, 1.0, .9] }, { id: 'phone', x: -5.45, z: -.1, label: '公用電話', o: [-6.3, .6, -.1, .7, 1.6, 1.0] }, { id: 'board', x: -4.3, z: 4.1, label: '公告板', o: [-5.65, 0, 4.05, 1.6, 1.7, .4] }, { id: 'pile', x: -.2, z: 3.2, label: '錯字公告', o: [-1.2, 0, 3.0, 1.2, .8, .8] }],
  };
}
// 紙青蛙：頭朝 +z
function paperFrog(b, c, s = 1) {
  const o = { edge: .6 }, hi = '#' + new b.T.Color(c).lerp(new b.T.Color('#fff6d8'), .28).getHexString(), lo = '#' + new b.T.Color(c).multiplyScalar(.72).getHexString();
  b.at(0, 0, 0, 0, () => { const F = (p, q) => b.face(p, q, { layer: 'thin', ...o }); F([[-.22, .1, -.3], [.22, .1, -.3], [.26, .3, .08], [-.26, .3, .08]].reverse(), c); F([[-.26, .3, .08], [.26, .3, .08], [0, .22, .52]], hi); F([[-.26, .3, .08], [0, .22, .52], [-.2, .06, .3]], c); F([[.26, .3, .08], [.2, .06, .3], [0, .22, .52]], c); for (const k of [-1, 1]) { F([[k * .2, .16, -.2], [k * .46, .02, -.34], [k * .4, .02, .02]], lo); F([[k * .2, .14, .2], [k * .42, .02, .42], [k * .28, .02, .14]], lo); b.ball(k * .15, .35, .16, .075, C.white, { low: true, wob: 0 }); b.card(k * .15, .33, .238, .05, .06, C.ink, { edge: 0 }); } }, s);
}

// ================================================================ 光線設定
const TOWN_TIME = {
  day: { sun: '#fff0d2', sunI: 2.8, pos: [-16, 27, 15], sky: '#dcecf2', gnd: '#e3c7a2', hemi: 1.75, glow: 0, lamp: 0, cloud: .2, sign: 0, bg: '#cfe0dc', shade: 1 },
  dusk: { sun: '#ffb271', sunI: 3.15, pos: [-23, 15, 14], sky: '#aab0de', gnd: '#d3a596', hemi: 1.6, glow: .62, lamp: .7, cloud: .12, sign: .42, bg: '#e8b596', shade: .9 },
  night: { dim: .6, sun: '#b4c3ee', sunI: 1.5, pos: [12, 22, 17], sky: '#a9b4e0', gnd: '#a897b0', hemi: 1.95, glow: .95, lamp: 3.6, cloud: 0, sign: .85, bg: '#343d63', shade: .8 },
  // 結尾的黎明：太陽從東邊剛出來，窗戶的燈還留著一點
  dawn: { sun: '#ffd09a', sunI: 3.0, pos: [21, 13, 13], sky: '#c6d3f2', gnd: '#e9bfa0', hemi: 1.75, glow: .2, lamp: .15, cloud: .1, sign: .1, bg: '#f6cfae', shade: .95 },
};
// 序章每用掉一段天光，就往這裡靠一點：太陽更低、影子更長、更多窗戶亮起來
const TOWN_LATE = { dim: .92, sun: '#ff935f', sunI: 2.55, pos: [-26, 10.5, 9], sky: '#8b93cf', gnd: '#b98d98', hemi: 1.5, glow: .92, lamp: 2.1, cloud: .08, sign: .68, bg: '#c1848f', shade: .85 };
const ROOM_TIME = {
  day: { sun: '#fff3dc', sunI: 2.15, pos: [-5, 9.5, 8.5], sky: '#e9f0f0', gnd: '#e8cda8', hemi: 1.75, pt: 2.5, beam: .3, beamC: '#fff0d8', skyC: '#ffffff', glow: .12, sign: .1 },
  dusk: { sun: '#ffc08e', sunI: 1.7, pos: [-7, 8, 6], sky: '#c9c2dc', gnd: '#d9ac94', hemi: 1.55, pt: 6, beam: .42, beamC: '#ffab6a', skyC: '#ffb98c', glow: .5, sign: .35 },
  night: { sun: '#8fa3dc', sunI: .45, pos: [4, 11, 6], sky: '#8f90b4', gnd: '#b99a86', hemi: 1.0, pt: 22, beam: .08, beamC: '#8fa8e8', skyC: '#39446e', glow: .85, sign: .7 },
};
const OFF = { day: { pt: 0, glow: 0, sign: 0, hemi: .92, sunI: .95 }, dusk: { pt: 0, glow: .0, sign: .0, hemi: .82, sunI: .9 }, night: { pt: 0, glow: 0, sign: 0, hemi: .85, sunI: 1.5 } };

// ================================================================ 對外
export function createWorld(THREE, opt = {}) {
  HERO.value = new THREE.Vector4(0, 0, 0, 0);
  FOOT.value = new THREE.Vector2(0, 0);
  const scenes = {}, state = { phase: 'day', k: 0, power: true, first: true, alarm: false }, anim = [], tags = {}, shown = { junk: true, neat: false, aid: false, shut: false, coat: false, p1: false, p2: false, p3: false, left: true, stop: true, truck: true, shopTop: true, wire: true, gap: true, fdown: true, f3: true, mats: true, mat0: true };
  state.lit = []; state.blackout = false; state.dim = false; state.floor = 'f3';
  const mixT = (a, b, k) => { const o = { ...a }; for (const n in b) { if (typeof b[n] === 'number') o[n] = (a[n] ?? (n === 'dim' ? 1 : 0)) * (1 - k) + b[n] * k; else if (Array.isArray(b[n])) o[n] = a[n].map((v, i) => v * (1 - k) + b[n][i] * k); else o[n] = '#' + new THREE.Color(a[n]).lerp(new THREE.Color(b[n]), k).getHexString(); } return o; };
  const defs = [['town', buildTown, 2048, 7], ['home', buildHome, 1024, 21], ['store', buildStore, 1024, 33], ['center', buildCenter, 1024, 45], ['school', buildSchool, 1024, 57], ['shelter', buildShelter, 1024, 69], ['stair', buildStair, 1024, 81], ['gym', buildGym, 1024, 93]];
  const NAP = { value: 0 },   // NAP：暫時疏散的那幾棟，窗戶都是暗的
     LIT = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)), hands = {};
  const tvs = { on: false, snow() {}, draw() {} }; // 電視：新聞或雪花
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hit = (group, id, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(o[3], o[4], o[5]), hitMat); m.name = `hit-${id}`; m.position.set(o[0], o[1] + o[4] / 2, o[2]); m.userData = { id }; group.add(m); return m; };

  const make = ([id, fn, atlas, seed]) => {
    const group = new THREE.Group(); group.name = `scene-${id}`; const b = new Builder(THREE, id, atlas, seed), D = fn(b), town = id === 'town';
    const lamps = b.lamps.length ? b.lamps : [[0, -99, 0, 1]];
    const U = { uT: { value: 0 }, uGlow: { value: 0 }, uLampI: { value: 0 }, uCloud: { value: 0 }, uDim: { value: 1 }, uWarm: { value: new THREE.Color('#ffc477') }, uL: { value: lamps.map((l) => new THREE.Vector4(...l)) }, uNap: town ? NAP : { value: 0 }, uSI: { value: 0 }, uS: { value: town ? LIT : Array.from({ length: 5 }, () => new THREE.Vector4()) } };
    const steps = b.steps(), blocks = b.blocks, rounds = b.rounds, L = b.build(group, U), rad = .35, [x0, x1, z0, z1] = D.bounds;
    if (L.sky) L.sky.castShadow = L.sky.receiveShadow = false;
    for (const k in L) { const t = k.split('@')[1]; if (t) { (tags[t] ||= []).push(L[k]); L[k].visible = !!shown[t]; } }
    // 走位查詢：先切成 1 公尺格子加速
    const cell = new Map(), key = (i, j) => i * 1000 + j;
    const reg = (a, c, e, f, it) => { for (let i = Math.floor(a - rad); i <= Math.floor(c + rad); i++) for (let j = Math.floor(e - rad); j <= Math.floor(f + rad); j++) { const k = key(i, j); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(it); } };
    for (const r of blocks) reg(r[0], r[1], r[2], r[3], r); for (const c of rounds) reg(c[0] - c[2], c[0] + c[2], c[1] - c[2], c[1] + c[2], c);
    const walk = (x, z) => {
      if (!(x >= x0 + rad && x <= x1 - rad && z >= z0 + rad && z <= z1 - rad)) return false;
      const list = cell.get(key(Math.floor(x), Math.floor(z))); if (!list) return true;
      for (const r of list) { if (r.tag && !shown[r.tag]) continue; if (r.length === 3) { if (Math.hypot(x - r[0], z - r[1]) < r[2] + rad) return false; } else { const dx = Math.max(r[0] - x, 0, x - r[1]), dz = Math.max(r[2] - z, 0, z - r[3]); if (dx * dx + dz * dz < rad * rad) return false; } }
      return true;
    };
    // 燈
    const sun = new THREE.DirectionalLight('#fff', 1), hemi = new THREE.HemisphereLight('#fff', '#fff', 1); sun.castShadow = true;
    const S = sun.shadow, cam = S.camera, ext = town ? 27 : 8; S.mapSize.set(town ? 2048 : 1024, town ? 2048 : 1024); cam.left = -ext; cam.right = ext; cam.top = town ? 24 : ext; cam.bottom = town ? -22 : -ext; cam.near = 1; cam.far = town ? 75 : 30; S.bias = -.0006; S.normalBias = town ? .035 : .02; S.radius = 3; group.add(sun, sun.target, hemi);
    let pt = null, lan = null; if (!town) { pt = new THREE.PointLight('#ffc98a', 1, 14, 1.6); pt.position.set(...D.lampAt); group.add(pt); if (D.lantern) { lan = new THREE.PointLight('#ffb765', 0, 8, 1.7); lan.position.set(...D.lantern); group.add(lan); } }
    let fill = null; if (id === 'shelter') { fill = new THREE.DirectionalLight('#fff0dc', .75); fill.position.set(0, 7, 9); group.add(fill, fill.target); } // 從鏡頭方向補一點光，臉才看得清楚
    // 手上的燈：一開始就建好，只調亮度，不會重編 shader
    const hand = new THREE.PointLight('#ffd08a', 0, 8, 1.25); hand.position.set(0, 1.5, 0); group.add(hand); hands[id] = hand;
    if (D.torch) torches(group, D.torch, lan);
    // 電視畫面
    let tv = null; if (D.tv) { const cv = document.createElement('canvas'); cv.width = 384; cv.height = 218; const g = cv.getContext('2d'); g.fillStyle = '#8fc0cf'; g.fillRect(0, 0, 384, 218); g.fillStyle = '#fbf0d8'; g.beginPath(); g.arc(300, 55, 22, 0, TAU); g.fill(); ['#6da5ba', '#5790aa', '#447a97'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 218); for (let x = 0; x <= 384; x += 16) g.lineTo(x, 95 + i * 26 + Math.sin(x * .05 + i * 2) * 6); g.lineTo(384, 218); g.fill(); }); g.fillStyle = '#d9c39a'; g.beginPath(); g.moveTo(0, 218); g.lineTo(0, 108); g.quadraticCurveTo(70, 120, 96, 218); g.fill(); g.fillStyle = '#c8503f'; g.fillRect(0, 168, 384, 50); g.fillStyle = '#fbf0d8'; g.fillRect(0, 168, 96, 50); txt(g, '新聞', 48, 193, 30, '#c8503f', 900); txt(g, '周邊海域演習消息', 240, 193, 30, '#fffaf0', 800, 270); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; tv = new THREE.Mesh(new THREE.PlaneGeometry(D.tv[3], D.tv[4]), new THREE.MeshBasicMaterial({ map: t })); tv.position.set(D.tv[0], D.tv[1], D.tv[2]); group.add(tv);
      const snow = document.createElement('canvas'); snow.width = 96; snow.height = 54; const sg = snow.getContext('2d'), st = new THREE.CanvasTexture(snow); st.colorSpace = THREE.SRGBColorSpace; st.magFilter = THREE.NearestFilter; let next = 0;
      tvs.snow = (on) => { tvs.on = on; tv.material.map = on ? st : t; };
      tvs.draw = (now) => { if (!tvs.on || now < next || !group.visible) return; next = now + .12; for (let i = 0; i < 96 * 54; i++) { const v = 95 + Math.random() * 110 | 0; sg.fillStyle = `rgb(${v},${v + 4},${v + 10})`; sg.fillRect(i % 96, i / 96 | 0, 1, 1); } st.needsUpdate = true; };
    }
    // 出入口、道具
    const spots = {}; for (const [k, v] of Object.entries(D.spots)) spots[k] = { x: v[0], z: v[1], ry: v[2], ...(v[3] ? { [v[3]]: true, stool: !!v[4] } : {}), ...(v[5] ? { from: { x: v[5][0], z: v[5][1] } } : {}) };
    const marks = {}; for (const [k, v] of Object.entries(D.marks || {})) marks[k] = { x: v[0], z: v[1] };
    const doors = !D.door && !town ? [] : town ? D.doors.map((d) => ({ id: d.id, x: d.x, z: d.z, to: d.to, toSpot: 'entry', label: d.label, object: hit(group, d.id, [d.ox, d.oy, d.oz, d.ow, d.oh, .8]) }))
      : [{ id: 'town', x: D.door.x, z: D.door.z, to: 'town', toSpot: D.door.toSpot, label: D.door.label, tag: D.door.tag, object: hit(group, 'town', D.door.o || [D.door.x, 0, D.size.d / 2 + .1, 1.7, .7, .9]) }];
    const props = D.props.map((p) => ({ id: p.id, x: p.x, z: p.z, label: p.label, object: hit(group, p.id, p.o) }));

    // 光線：目標值與目前值，之間平滑過渡
    const num = ['dim', 'sunI', 'hemi', 'glow', 'lamp', 'cloud', 'sign', 'pt', 'beam', 'shade', 'lan'], colr = ['sun', 'sky', 'gnd', 'beamC', 'skyC', 'bg'], cur = { pos: new THREE.Vector3() }, tgt = { pos: new THREE.Vector3() };
    const bg = new THREE.Color('#cfe0dc'); let settle = 0, rate = 2.6;
    const push = () => {
      sun.color.copy(cur.sun); sun.intensity = cur.sunI; sun.position.copy(cur.pos); hemi.color.copy(cur.sky); hemi.groundColor.copy(cur.gnd); hemi.intensity = cur.hemi; U.uGlow.value = cur.glow; U.uLampI.value = cur.lamp; U.uCloud.value = cur.cloud; U.uDim.value = cur.dim; for (const n in L) if (n.startsWith('text')) { L[n].material.color.setScalar(cur.dim); if (n.startsWith('textGlow')) L[n].material.emissiveIntensity = cur.sign; } if (L.shade) L.shade.material.opacity = cur.shade; if (L.beam) { L.beam.material.color.copy(cur.beamC); L.beam.material.opacity = cur.beam; } if (L.sky) L.sky.material.color.copy(cur.skyC); if (pt) pt.intensity = cur.pt; bg.copy(cur.bg);
    };
    const applyTime = (phase, instant = true) => {
      let base = (town ? TOWN_TIME : ROOM_TIME)[phase] || (town ? TOWN_TIME : ROOM_TIME).day; if (phase === 'dusk' && state.k) base = town ? mixT(base, TOWN_LATE, state.k) : mixT(base, ROOM_TIME.night, state.k * .4);
      const on = state.power, o = OFF[phase] || OFF.day, v = { dim: 1, lamp: 0, cloud: 0, pt: 0, beam: 0, shade: 1, beamC: '#ffffff', skyC: '#ffffff', bg: '#6d8a80', ...base }; v.lan = 0;
      if (id === 'shelter') { v.sunI *= .42; v.hemi = Math.min(v.hemi, 1.05); v.sky = '#b8c2c6'; v.gnd = '#b39a80'; v.sun = '#dfe6ea'; v.pos = [-5, 11, 6]; v.pt = 14; v.beam = .3; v.glow = .8; v.sign = .5; v.bg = '#4d5f63'; v.lan = 5; }
      if (town && state.alarm) { const m = mixT(v, { sun: '#a8b8ea', sky: '#94aae0', gnd: '#9a94b4', bg: '#5d6c96' }, .62); Object.assign(v, m); v.sunI *= .74; v.hemi *= .95; v.lamp = Math.max(v.lamp, .9); v.sign *= .5; v.dim = .9; }
      if (!on) { v.pt *= o.pt; v.lamp = 0; v.glow *= town ? .06 : .35; v.sign *= .12; v.hemi *= o.hemi * (id === 'shelter' ? .62 : 1); v.sunI *= o.sunI * (id === 'shelter' ? .55 : 1); v.lan = lan ? (id === 'shelter' ? (state.torch ? 6 : .6) : phase === 'day' ? 0 : state.torch === 2 ? 6.5 : state.torch === 3 ? 9 : 1.2) : 0; }
      if (state.blackout && !on) { // 停電夜再暗一級：只剩月光，臉靠手上的燈
        v.hemi *= .45; v.sunI *= .45; v.lan *= .2; v.beam *= .5; if (town) { v.bg = '#171d38'; v.sky = '#8f9fe0'; v.gnd = '#6f6a96'; v.shade = .6; } else { v.sky = '#8f9ad8'; v.gnd = '#77708f'; v.skyC = '#222b52'; if (id !== 'shelter') v.bg = '#38484c'; }
      }
      if (id === 'stair') { v.bg = phase === 'night' ? '#4c5c60' : '#6d8a80'; if (on) v.pt *= .8; else if (state.blackout) v.bg = '#2c383d'; if (state.floor === 'b1') { v.beam = 0; v.hemi *= .92; } }
      if (id === 'gym') { v.pt *= 1.7; if (state.dim) { v.pt = 5; v.sunI = .75; v.sun = '#b3bfe6'; v.pos = [3, 12, -7]; v.hemi = 1.0; v.sky = '#a3a8d8'; v.gnd = '#a08c92'; v.glow = .5; v.beam = .34; v.beamC = '#8fa8f0'; v.skyC = '#2c3766'; v.sign = .12; v.bg = '#46585c'; } }
      if (town && state.wink && phase !== 'dawn') { v.glow = 0; v.lamp *= .16; v.sign *= .25; v.hemi *= .4; v.sunI *= .6; v.dim *= .72; v.bg = '#12172e'; v.sky = '#8f9fe0'; v.gnd = '#6f6a96'; v.shade = .6; }   // 跟第三天停電夜一樣暗，紙環才看得出來
      if (id === 'home' && state.torch >= 4 && !on && lan) v.lan = state.torch === 5 ? 8 : 4.5;
      if (town) U.uSI.value = on ? 0 : state.blackout ? 1.15 : .9;
      const snap = instant || state.first || cur.sunI === undefined; for (const k of num) { tgt[k] = v[k] ?? 0; if (snap) cur[k] = tgt[k]; } for (const k of colr) { tgt[k] = new THREE.Color(v[k]); if (snap || !cur[k]) cur[k] = tgt[k].clone(); } tgt.pos.set(...v.pos); if (snap) cur.pos.copy(tgt.pos); rate = phase === 'dawn' ? .75 : 2.6; settle = snap ? 0 : phase === 'dawn' ? 8 : 2.5;   // 天亮要慢慢亮
      if (tv) tv.material.color.set(on ? '#ffffff' : '#2b2933'); if (fill) fill.intensity = on ? .75 : .16; push(); if (lan) lan.intensity = cur.lan;
    };
    scenes[id] = { group, size: D.size, walk, floor: (x, z) => steps(x, z, shown), spots, marks, doors, props, view: D.view, applyTime, background: bg };
    if (town) { // 輪椅用的走位：多了路緣石
      const jam = blocks.find((r) => r.tag === 'scoot'); const high = blocks.filter((r) => (r.tag ? r.tag === 'truck' || r.tag === 'bus' : r[1] - r[0] >= 4 && r[3] - r[2] >= 4));
      scenes.town.tall = (x, z) => high.some((r) => (!r.tag || shown[r.tag]) && x > r[0] && x < r[1] && z > r[2] && z < r[3]);   // 比人高、會擋住視線的：房子和大車
      scenes.town.wheelWalk = (x, z) => walk(x, z) && !onCurb(x, z);
      scenes.town.bumpAt = (x, z) => (shown.scoot && x > jam[0] - .4 && x < jam[1] + .4 && z > jam[2] - .4 && z < jam[3] + .4 ? 'scoot' : onCurb(x, z) ? 'curb' : walk(x, z) ? null : 'wall');
      extras(group);
    }
    if (L.goods) scenes[id].setStock = (full) => { L.goods.visible = !!full; };
    if (L.textGlowS && town) anim.push((dt, t) => { if (state.alarm) L.textGlowS.material.emissiveIntensity = 1.05 + Math.sin(t * 2.6) * .4; });
    anim.push((dt, t) => {
      U.uT.value = t; if (settle > 0) { settle -= dt; const k = 1 - Math.exp(-dt * rate); for (const n of num) cur[n] += (tgt[n] - cur[n]) * k; for (const n of colr) cur[n].lerp(tgt[n], k); cur.pos.lerp(tgt.pos, k); if (settle <= 0) { for (const n of num) cur[n] = tgt[n]; for (const n of colr) cur[n].copy(tgt[n]); cur.pos.copy(tgt.pos); } push(); }
      if (lan) lan.intensity = cur.lan * (1 + Math.sin(t * 7.3) * .03 + Math.sin(t * 12.1) * .025); if (tv) tvs.draw(t); if (tv && state.power) { const f = .94 + Math.sin(t * 3.1) * .04; tv.material.color.setRGB(f, f, f); }
    });

    if (town) { // 飄落的紙花、紙鳥、貓尾巴
      const n = 46, tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.07, 0, 0, 0, .02, .05, .07, 0, 0, -.07, 0, 0, .07, 0, 0, 0, -.01, -.05]), 3)); tri.computeVertexNormals();
      const pet = new THREE.InstancedMesh(tri, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }), n), R = rng(99), P = Array.from({ length: n }, () => [(R() - .5) * 46, R() * 6, (R() - .5) * 32, R() * TAU, .3 + R() * .4]); const pc = ['#f0b7a4', '#edbf6a', '#fbf7ee', '#a7c274', '#e58fa3'].map((c) => new THREE.Color(c)); P.forEach((_, i) => pet.setColorAt(i, pc[i % 5])); pet.frustumCulled = false; group.add(pet);
      const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, .16, .52, 0, -.04, 0, 0, -.14]), 3)); wing.computeVertexNormals(); const body = new THREE.ConeGeometry(.07, .5, 4); body.rotateX(PI / 2); const bm = new THREE.MeshLambertMaterial({ color: '#fbf7ee', side: THREE.DoubleSide, flatShading: true }); const wm = new THREE.InstancedMesh(wing, bm, 10), bo = new THREE.InstancedMesh(body, bm, 5); wm.frustumCulled = bo.frustumCulled = false; wm.castShadow = true; group.add(wm, bo);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(.045, .5, 5), new THREE.MeshLambertMaterial({ color: '#f0a95e', flatShading: true })); tail.geometry.translate(0, .25, 0); tail.position.set(-4.2, .58, 7.24); group.add(tail);
      const o = new THREE.Object3D(), m = new THREE.Matrix4(), f = new THREE.Matrix4(), q = new THREE.Euler();
      anim.push((dt, t) => {
        if (!group.visible) return;
        P.forEach((p, i) => { p[1] -= dt * p[4] * .55; p[0] += dt * .35 * Math.sin(t * .7 + p[3]) + dt * .18; if (p[1] < .02) { p[1] = 4 + (i % 5) * .5; if (p[0] > 23) p[0] -= 46; } o.position.set(p[0], p[1], p[2]); o.rotation.set(t * p[4] * 3 + p[3], t * p[4] * 2, p[3]); o.scale.setScalar(1); o.updateMatrix(); pet.setMatrixAt(i, o.matrix); }); pet.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < 5; i++) { const a = t * .16 + i * .16 + (i % 2) * .05, r = 13 + (i % 3) * 1.1; o.position.set(Math.cos(a) * r * 1.2, 5.6 + (i % 3) * .45 + Math.sin(t + i) * .2, Math.sin(a) * r * .75 - 1); const nx = -Math.sin(a) * 1.2, nz = Math.cos(a) * .75; o.rotation.set(0, Math.atan2(nx, nz), 0); o.scale.setScalar(.62); o.updateMatrix(); bo.setMatrixAt(i, o.matrix); const fl = Math.sin(t * 7 + i * 1.7) * .38 + .1; m.makeRotationFromEuler(q.set(0, 0, fl)); wm.setMatrixAt(i * 2, f.multiplyMatrices(o.matrix, m)); m.makeRotationFromEuler(q.set(0, 0, PI - fl)); wm.setMatrixAt(i * 2 + 1, f.multiplyMatrices(o.matrix, m)); } wm.instanceMatrix.needsUpdate = bo.instanceMatrix.needsUpdate = true;
        tail.rotation.set(-.5, 0, .5 + Math.sin(t * 1.6) * .35);
      });
    }
  }
  // 手電筒：找到以前躺在矮桌上，找到以後立在餐桌上往上照
  let torchOn = null;
  function torches(group, at, lan) {
    const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o }), add = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const one = () => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .26, 8), M('#d9603f')), b = new THREE.Mesh(new THREE.CylinderGeometry(.095, .06, .09, 8), M('#f2c95a')), c = new THREE.Mesh(new THREE.CircleGeometry(.085, 10), new THREE.MeshBasicMaterial({ color: '#fff6d8' })); a.position.y = .13; b.position.y = .3; c.position.y = .347; c.rotation.x = -PI / 2; g.add(a, b, c); return g; };
    const up = new THREE.Group(), pair = []; [[.1, .02], [-.16, -.12]].forEach(([x, z], i) => { const f = one(), cone = new THREE.Mesh(new THREE.CylinderGeometry(.95, .085, 1.9, 24, 1, true), add('#ffd98a', .1)); cone.position.y = 1.3; f.add(cone); f.position.set(at.table[0] + x + .2, at.table[1], at.table[2] + z); up.add(f); pair.push(f); });
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(255,214,140,1)'); gr.addColorStop(.55, 'rgba(255,190,105,.55)'); gr.addColorStop(1, 'rgba(255,180,90,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: .34, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -PI / 2; pool.position.set(at.table[0], .03, at.table[2]); up.add(pool);
    const lie = one(); lie.position.set(...at.lie); lie.position.y += .07; lie.rotation.z = PI / 2; lie.rotation.y = -.35; const spot = new THREE.Mesh(new THREE.CylinderGeometry(.7, .085, 1.7, 20, 1, true), add('#ffd98a', .2)); spot.position.y = 1.2; lie.add(spot);
    up.visible = lie.visible = false; group.add(up, lie);
    const { x: x0, y: y0, z: z0 } = lan.position; torchOn = (n) => { up.visible = n === 2 || n === 3; show('lamps3', n === 4); show('lampDine', n === 5); pair[1].visible = n === 3; lie.visible = n === 1; lan.position.y = n >= 2 ? 2.15 : y0; lan.position.x = n === 4 ? 2.4 : x0; lan.position.z = n === 4 ? -.8 : z0; };
  }
  // ---------------------------------------------------------------- 後五天：會動的車、青蛙路、手上的燈
  const pigeon = { g: null, head: null }, rides = new Map(), kids = {}; let frogs = null, ringG = null, glow = null;
  const put = (tag, x, z, ry = 0, vis = true) => { for (const m of tags[tag] || []) { m.position.set(x, 0, z); m.rotation.y = ry; m.updateMatrix(); m.visible = vis; } };
  function extras(group) {
    // 三台卡車共用同一份幾何，公車一台
    kids.convoy = [tags.convoy]; for (let i = 1; i < 3; i++) kids.convoy.push(tags.convoy.map((m) => { const c = new THREE.Mesh(m.geometry, m.material); c.matrixAutoUpdate = false; c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.renderOrder = m.renderOrder; c.visible = false; group.add(c); return c; }));
    // 紙箱上的鴿子
    const P = new THREE.Group(), M = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), add = (g, m, x, y, z, p = P) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; }, gy = M('#8d9aa8'), dk = M('#5d6b80'), rd = M('#d9705c');
    const body = add(new THREE.IcosahedronGeometry(.17, 1), gy, 0, .2, 0); body.scale.set(.85, .85, 1.25); const tail = add(new THREE.ConeGeometry(.1, .28, 4), dk, 0, .2, -.27); tail.rotation.x = -PI / 2; tail.scale.y = 1; tail.scale.z = .4; for (const q of [-1, 1]) { const w = add(new THREE.IcosahedronGeometry(.13, 0), dk, q * .12, .22, -.04); w.scale.set(.35, .7, 1.3); add(new THREE.CylinderGeometry(.012, .012, .1, 4), rd, q * .06, .05, .02); }
    const H = new THREE.Group(); H.position.set(0, .33, .14); P.add(H); add(new THREE.CylinderGeometry(.06, .09, .14, 7), M('#6fa39c'), 0, 0, 0, H); add(new THREE.IcosahedronGeometry(.085, 1), gy, 0, .11, .02, H); const bk = add(new THREE.ConeGeometry(.026, .09, 4), M('#e3ab4a'), 0, .1, .125, H); bk.rotation.x = PI / 2; for (const q of [-1, 1]) add(new THREE.IcosahedronGeometry(.017, 0), new THREE.MeshBasicMaterial({ color: '#3b2b2b' }), q * .066, .13, .06, H);
    P.position.set(3.2, .5, 4.0); P.rotation.y = .5; P.scale.setScalar(1.25); P.visible = false; group.add(P); pigeon.g = P; pigeon.head = H;
    // 紙青蛙
    const b = new Builder(THREE, 'frog', 8, 5); b.soft = () => {}; paperFrog(b, '#8fc765', 1); const pos = [], col = []; for (const L of Object.values(b.layers)) if (L.i) for (const i of L.i) { pos.push(L.p[i * 3], L.p[i * 3 + 1], L.p[i * 3 + 2]); col.push(L.c[i * 3], L.c[i * 3 + 1], L.c[i * 3 + 2]); }
    const paperC = new THREE.Color('#fff3d2'); for (const [x, z] of [[-.5, .5], [.5, .5], [.5, -.5], [-.5, .5], [.5, -.5], [-.5, -.5]]) { pos.push(x, .012, z); col.push(paperC.r, paperC.g, paperC.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); g.computeVertexNormals();
    const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: '#6f7a4a', emissiveIntensity: .35 }), 24); im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = true; group.add(im); frogs = { im, list: [], hop: new Float32Array(24).fill(-1), pop: new Float32Array(24).fill(1) };
    // 站在上一隻，看得到的範圍
    const rp = [], n = 48; for (let i = 0; i < n; i += 2) { const a = i / n * TAU, e = (i + 1.15) / n * TAU, p = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r]; const A = p(a, 1), B = p(e, 1), D = p(e, .975), E = p(a, .975); rp.push(...A, ...D, ...B, ...A, ...E, ...D); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rp), 3)); ringG = new THREE.Group(); const line = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: '#fff6d8', transparent: true, opacity: .95, depthWrite: false, side: THREE.DoubleSide })), fill = new THREE.Mesh(new THREE.CircleGeometry(.975, 40), new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: .17, depthWrite: false })); fill.rotation.x = -PI / 2; line.position.y = .05; fill.position.y = .035; line.renderOrder = fill.renderOrder = 2; ringG.add(line, fill); ringG.visible = false; group.add(ringG);
  }
  // 手上的燈照在地上的光圈（所有場景共用一片）
  { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgb(255,220,150)'); g.addColorStop(.5, 'rgb(115,90,54)'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false })); glow.rotation.x = -PI / 2; glow.position.y = .028; glow.renderOrder = 2; glow.visible = false; }
  const drawFrogs = () => { const o = new THREE.Object3D(), L = frogs.list; frogs.im.count = L.length; frogs.im.visible = L.length > 0; L.forEach((p, i) => { const h = frogs.hop[i], k = h >= 0 ? h : 0, q = frogs.pop[i], s = .92 * (q >= 1 ? 1 : 1 - Math.cos(q * PI * 1.5) * (1 - q)); o.position.set(p.x, h >= 0 ? Math.sin(Math.min(1, k) * PI) * .75 : 0, p.z); o.rotation.set(0, p.ry, 0); const sq = h >= 0 ? 1 + Math.sin(Math.min(1, k) * TAU) * .18 : 1; o.scale.set(s / Math.sqrt(sq), s * sq, s / Math.sqrt(sq)); o.updateMatrix(); frogs.im.setMatrixAt(i, o.matrix); }); frogs.im.instanceMatrix.needsUpdate = true; };
  const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const RIDE = {
    convoy: { T: 9, step(t) { kids.convoy.forEach((ms, i) => { const x = -31 + (t - i * .95) * 8.4 - (i === 1 ? Math.sin(smooth((t - 3) / 3.4) * PI) * 1.1 : 0) - i * .6, on = t - i * .95 > 0 && x < 33; for (const m of ms) { m.position.set(x, Math.sin(t * 17 + i) * .012, -4.1); m.updateMatrix(); m.visible = on; } }); }, end() { for (const ms of kids.convoy) for (const m of ms) m.visible = false; } },
    busIn: { T: 4.2, step(t) { const k = 1 - (1 - Math.min(1, t / 4.2)) ** 2.2, x = -26 + (BUS_AT[0] + 26) * k, near = smooth((k - .72) / .24); put('bus', x, 10.75 + (BUS_AT[1] - 10.75) * near, -Math.sin(near * PI) * .1); }, end() { put('bus', ...BUS_AT); show('bus', true); } },
    busOut: { T: 4, step(t) { const k = (t / 4) ** 2, near = 1 - smooth(k / .22); put('bus', BUS_AT[0] + k * 27, 10.75 + (BUS_AT[1] - 10.75) * near, Math.sin(near * PI) * .1); }, start() { show('bus', false); }, end() { show('bus', false); } },
  };
  const all = (instant) => { for (const s of Object.values(scenes)) s.applyTime(state.phase, instant); };
  let dyn = null; // 會擋路的東西變了：這一輪全部改完再通知一次
  const show = (tag, on) => {
    const was = !!shown[tag]; shown[tag] = !!on; for (const m of tags[tag] || []) m.visible = !!on;
    if (DYN.has(tag) && was !== !!on && api.onWalk) { const id = tag === 'wheelS' ? 'shelter' : tag === 'table' || tag === 'mat0' || tag === 'fold' ? 'gym' : 'town'; if (batch) dyn.add(id); else api.onWalk(id); }
  };
  let batch = false;
  const group2 = (fn) => { batch = true; dyn = new Set(); fn(); batch = false; for (const id of dyn) api.onWalk?.(id); };
  const api = {
    scenes,
    setTime(phase, k = 0) { state.phase = phase; state.k = Math.max(0, Math.min(1, k)); all(state.first); },
    setPower(on) { state.power = !!on; all(true); },
    setAlarm(on) { state.alarm = !!on; scenes.town.applyTime(state.phase, false); }, // 額外：街上轉冷、避難標示發亮
    setFocus(p, r = 1.5) { if (p) HERO.value.set(p.x, .85, p.z, r); else HERO.value.w = 0; }, // 額外：擋住主角的紙片挖洞
    setFoot(a, b) { FOOT.value.set(a, b); }, // 額外：畫面下緣（像素）附近的前排房子淡出
    setTV(kind) { tvs.snow(kind === 'snow'); }, // 額外：'news' | 'snow'
    setStock(full) { scenes.store.setStock?.(full); }, // 額外：雜貨店貨架滿／缺貨
    // 額外：會變的佈景。clean 地下室搬空、posters 貼了幾張、aid 配售站、shut 國小關門、coat 外套、torch 0 沒有 1 矮桌 2 餐桌一支 3 餐桌兩支
    set(name, v) {
      if (name === 'clean') { show('junk', !v); show('neat', v); } else if (name === 'posters') for (const i of [1, 2, 3]) show('p' + i, v === true || (Array.isArray(v) && v.includes(i))); else if (name === 'tape') for (const i of [1, 2, 3]) show('q' + i, v.includes(i));
      else if (name === 'lit') {
        const list = Array.isArray(v) ? v : [], names = Object.keys(LAMPS5);
        state.lit = list; names.forEach((k, i) => { const on = list.includes(k), [x, y, z] = LAMPS5[k]; show('lit_' + k, on); LIT[i].set(x + (k === 'yi' ? -.35 : 0), y + .5, z + .7, on ? 1.1 : 0); });
      } else if (name === 'wink') { state.wink = !!v; scenes.town?.applyTime(state.phase, true); } else if (name === 'blackout' || name === 'dim') { state[name] = !!v; if (name === 'dim') show('dim', v); all(true); } else if (name === 'floor') {
        const f = ['f3', 'f2', 'f1', 'b1'].includes(v) ? v : 'f3'; state.floor = f; for (const q of ['f3', 'f2', 'f1', 'b1']) show(q, q === f); show('fdown', f !== 'b1'); scenes.stair?.applyTime(state.phase, true);
      } else if (name === 'put') {
        for (const k in PUT_OFF) { const at = PUT_AT[v?.[k]]; if (at) put('put_' + k, at[0] + PUT_OFF[k][0], at[1] + PUT_OFF[k][1], PUT_OFF[k][2]); show('put_' + k, !!at); }
      } else if (name === 'mats' || name === 'table') { state[name] = !!v; const m = state.mats !== false, t = !!state.table; group2(() => { show('mats', m); show('mat0', m && !t); show('table', t); }); if (!m || t) { show('wallphoto', shown.wallphoto && m && !t); show('nosephoto', shown.nosephoto && m && !t); } } else if (name === 'wallphoto') { show('wallphoto', v && shown.mat0); show('nosephoto', v === 'nose' && shown.mat0); }
      else if (name === 'pigeon') { show('pigeon', v); if (pigeon.g) pigeon.g.visible = !!v; } else if (name === 'wheel') group2(() => { show('wheelT', v === true || v === 'town'); show('wheelS', v === 'shelter'); });
      else if (name === 'bus') { rides.delete('bus'); put('bus', ...BUS_AT); show('bus', v); } else if (name === 'torch') { state.torch = +v || 0; torchOn?.(state.torch); scenes.home.applyTime(state.phase, true); scenes.shelter.applyTime(state.phase, true); } else { if (name === 'closed') NAP.value = v ? 1 : 0; show(name, v); }
    },
    onWalk: null, // 額外：(場景 id) => void，擋路的東西變了
    // 手上的燈：level 0~3
    setHand(x, z, ry, level) {
      const k = Math.max(0, Math.min(3, level | 0)), dark = state.blackout && !state.power, r = [1.5, 2.6, 4.5, 6.5][k], f = [0, .25, .5, .75][k], I = k ? [0, 4.2, 6.2, 8.6][k] : dark ? 1 : 0;
      for (const id in hands) { const h = hands[id], on = scenes[id].group.visible; h.intensity = on ? I * (id === 'town' ? 1.35 : 1) : 0; if (on) { h.position.set(x + Math.sin(ry) * f * 1.2, k ? 2.45 : 1.5, z + Math.cos(ry) * f * 1.2 + .75); h.distance = r * 1.75 + (k ? .7 : 0); if (k && glow.parent !== scenes[id].group) scenes[id].group.add(glow); } }
      glow.visible = k > 0; if (k) { glow.position.x = x + Math.sin(ry) * f; glow.position.z = z + Math.cos(ry) * f; glow.scale.setScalar(r * 2.1); glow.material.opacity = dark ? .2 : .13; }
    },
    ride(name) { const R = RIDE[name]; if (!R) return Promise.resolve(); const key = name === 'convoy' ? 'convoy' : 'bus'; rides.get(key)?.ok(); return new Promise((ok) => { R.start?.(); rides.set(key, { R, t: 0, ok }); R.step(0); }); },
    setTrail(list, from) {
      const L = (list || []).slice(0, 24), old = frogs.list.length; frogs.list = L.map((p, i) => { const q = L[i + 1] || L[i - 1], s = L[i + 1] ? 1 : -1; return { x: p.x, z: p.z, ry: p.ry != null ? p.ry : q ? Math.atan2((q.x - p.x) * s, (q.z - p.z) * s) : .4 }; });
      for (let i = 0; i < 24; i++) { if (i >= L.length) { frogs.hop[i] = -1; frogs.pop[i] = 1; } else if (i >= old && L.length - old === 1) frogs.pop[i] = 0; } drawFrogs();
      ringG.visible = !!from; if (from) { ringG.position.set(from.x, 0, from.z); ringG.scale.set(from.r, 1, from.r); }
    },
    hopFrog(i) { if (frogs.list[i]) frogs.hop[i] = 0; },
    update(dt, t) {
      state.first = false; const d = Math.min(dt || 0, .1); for (const f of anim) f(d, t || 0);
      for (const [k, r] of rides) { r.t += d; if (r.t >= r.R.T) { rides.delete(k); r.R.end(); r.ok(); } else r.R.step(r.t); }
      if (pigeon.g?.visible) { const a = t * .55 % 1, b = Math.floor(t * .55); pigeon.head.rotation.set(0, [.5, -.6, .1, .8, -.2][b % 5], [0, .45, -.35, 0, .3][b % 5] * smooth(a * 4)); pigeon.head.position.z = .14 + Math.max(0, Math.sin(t * 5)) * .02 * (b % 2); }
      if (frogs) { let go = false; for (let i = 0; i < frogs.list.length; i++) { if (frogs.hop[i] >= 0) { frogs.hop[i] += d * 2.4; if (frogs.hop[i] >= 1) frogs.hop[i] = -1; go = true; } if (frogs.pop[i] < 1) { frogs.pop[i] = Math.min(1, frogs.pop[i] + d * 3); go = true; } } if (go) drawFrogs(); }
    },
    async load(pause) { for (const d of defs) { make(d); await pause(); } all(true); },
  };
  if (!opt.lazy) { defs.forEach(make); all(true); }
  return api;
}

export { Builder, HERO, FOOT, C, PAT, bottleLamp, scooter, paperFrog, halo, TOWN_TIME as TIMES };
