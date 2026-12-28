// 動手做的小場面：一張紙板桌，上面是真的紙模型。畫在遊戲畫面前面，後面那層變暗。
// 每個場面 { fit: [寬, 高, 中心高], pitch, night, make(b, K), tap(i, K), tick(t, dt, K) }；K.p 是各零件的群組
import { Builder, HERO, FOOT, C, PAT, bottleLamp, scooter, paperFrog, halo, TIMES } from './world.js';
import { createActor } from './actors.js';

const PI = Math.PI, ease = (k) => 1 - (1 - k) ** 3, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), GREEN = '#a3cf7f', GREEN2 = '#c4dfa2', GREEN3 = '#7bb05c', GREEN4 = '#5b8a43';
const table = (b, w, d, c = C.woodL, pat = PAT.plank) => { b.tagged('base', () => { b.box(0, -.16, 0, w, .16, d, c, { pat, topPat: pat }); b.box(0, -.3, 0, w - .16, .14, d - .16, C.woodD); }); };
const write = (g, t, x, y, px, c) => { g.fillStyle = c; g.font = `800 ${px}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };

const BEATS = {
  /* 收音機背面，兩顆電池裝反了 */
  battery: {
    fit: [2.9, 2.1, .85], pitch: .3,
    make(b, K) {
      table(b, 3.4, 1.7);
      b.tagged('radio', () => {
        b.soft(0, 0, 2.2, .6, .2, .34); b.box(0, 0, 0, 2.3, 1.42, .56, '#b9764c'); b.box(0, 1.42, 0, 1.5, .1, .3, C.woodD); b.box(0, .16, .285, 1.98, 1.1, .03, '#4a3a35');
        for (const y of [.28, .78]) b.box(0, y - .02, .305, 1.8, .42, .02, '#2f2623', { edge: .5 });
        [['−', '＋'], ['＋', '−']].forEach((s, i) => s.forEach((t, j) => b.sign((j ? 1 : -1) * .77, .85 - i * .5, .322, .22, .22, (g, w, h) => { g.fillStyle = '#2f2623'; g.fillRect(0, 0, w, h); g.fillStyle = '#ecd9ac'; g.fillRect(w * .2, h * .43, w * .6, h * .14); if (t === '＋') g.fillRect(w * .43, h * .2, w * .14, h * .6); }, { ppm: 300 })));
        b.rod([.95, 1.42, -.1], [1.25, 2.02, -.1], .022, C.steel); b.ball(1.25, 2.03, -.1, .05, C.coral, { low: true, wob: 0 });
      });
      [0, 1].forEach((i) => b.tagged('c' + i, () => b.at(0, 0, 0, 0, () => { b.cyl(0, -.55, 0, .155, .155, .8, 12, i ? C.blue : C.coral, { bottom: true }); b.cyl(0, .25, 0, .157, .157, .24, 12, C.yellow, { top: C.steel }); b.cyl(0, .49, 0, .06, .06, .08, 8, C.steel, { top: C.white }); b.cyl(0, -.6, 0, .13, .13, .05, 12, C.steelD, { bottom: true }); }, 1, 0, i ? -PI / 2 : PI / 2)));
      K.after = () => { K.p.c0.position.set(0, .97, .42); K.p.c1.position.set(0, .47, .42); };
    },
    tap(i, K) { K.go(.55, (k) => { const c = K.p['c' + (i - 1)]; c.rotation.z = PI * ease(k); c.position.z = .42 + Math.sin(k * PI) * .55; }); if (i === 2) K.go(1.3, (k) => { K.p.radio.rotation.z = Math.sin(k * 38) * .014 * (1 - k); }, .5); },
  },
  /* 小安和小晴蹲在旁邊看青蛙跳 */
  frog: {
    fit: [2.9, 1.9, .7], pitch: .36,
    make(b, K) {
      table(b, 3.5, 2.5, '#dfd0b4', PAT.terrazzo); b.tagged('rug', () => { b.flat(0, .35, 1.7, 1.1, .004, C.teal, { layer: 'ground' }); b.flat(0, .35, 1.45, .86, .008, C.cream, { layer: 'ground' }); });
      b.tagged('frog', () => b.at(0, 0, 0, 0, () => paperFrog(b, GREEN), .72)); b.tagged('shade2', () => b.soft(0, 0, .26, .34, .14, .4));
      K.after = () => { K.p.frog.position.set(0, .01, .4); K.p.shade2.position.set(0, .01, .4); K.p.frog.rotation.y = .35; };
      K.actor('an', -.85, -.35, .5, 'cover', 'worry'); K.actor('qing', .85, -.45, -.5, 'crouch', 'smile');
    },
    tap(i, K) {
      K.go(.42, (k) => { const f = K.p.frog, h = Math.sin(k * PI) * (i > 10 ? 1.05 : .62); f.position.y = .01 + h; f.rotation.x = (k - .5) * -.9 * Math.sin(k * PI); f.scale.set(1, 1 + (k > .9 ? -.18 : .1) * Math.sin(k * PI), 1); K.p.shade2.scale.setScalar(1 - h * .4); });
      if (i % 3 === 0) K.go(.42, (k) => { K.p.frog.rotation.y = .35 + (i / 3 % 2 ? -.7 * ease(k) : -.7 + .7 * ease(k)); });
      if (i === 6) K.a.an.setMode('crouch').setMood('calm'); if (i === 8) K.a.an.setMood('smile'); if (i === 12) { K.a.an.setMood('surprise').setMode('wave'); }
    },
  },
  /* 一口氣一顆紙氣球 */
  breathe: {
    fit: [2.8, 2.5, 1.05], pitch: .2,
    make(b, K) {
      table(b, 3.2, 2.0, '#dfd0b4', PAT.terrazzo); b.tagged('rug', () => { b.flat(0, .1, 2.3, 1.3, .004, C.mustard, { layer: 'ground' }); b.flat(0, .1, 2.05, 1.05, .008, C.cream, { layer: 'ground' }); });
      b.tagged('balloon', () => { b.ball(0, .42, 0, .4, C.coral, { wob: .03, sy: 1.12 }); b.cyl(0, -.07, 0, .07, .02, .09, 6, C.brick); }); b.tagged('string', () => b.rod([0, 0, 0], [0, .62, 0], .009, C.woodD)); b.tagged('halo', () => halo(b, 0, 0, 0, 1.5, .4, true));
      K.after = () => { K.p.balloon.position.set(0, 1.35, 0); K.p.string.position.set(0, .68, 0); K.p.halo.position.set(0, 1.6, -.5); K.air = K.want = .62; };
      K.actor('an', -.62, .1, .3, 'sit', 'worry'); K.actor('qing', .62, .02, -.3, 'sit', 'calm');
    },
    tap(i, K) { K.want = i % 2 ? .85 + i * .06 : .6; if (i === 4) for (const a of ['an', 'qing']) K.a[a].setMood('smile'); K.a.an.setTalking(false); },
    tick(t, dt, K) { K.air += (K.want - K.air) * (1 - Math.exp(-dt * 3.4)); K.p.balloon.scale.setScalar(K.air); K.p.halo.scale.setScalar(.6 + K.air * .5); K.p.balloon.position.y = 1.35 + Math.sin(t * 1.4) * .03; for (const a of ['an', 'qing']) K.a[a].group.scale.set(1 + (K.air - .6) * .06, 1 + (K.air - .6) * .1, 1); },
  },
  /* 手電筒加水瓶，照亮整個房間 */
  lamp: {
    fit: [3.0, 2.6, 1.15], pitch: .2, night: true,
    make(b, K) {
      table(b, 3.6, 2.4, C.wood);
      b.tagged('room', () => { b.box(0, 0, -1.18, 3.6, 2.5, .1, C.cream); b.box(0, 0, -1.12, 3.6, .3, .04, C.sage); b.box(1.2, 1.15, -1.12, .62, .74, .05, C.woodD); b.card(1.2, 1.2, -1.09, .5, .62, C.sky); b.at(0, 2.5, -.62, 0, () => b.box(0, 0, 0, 3.6, .08, 1.2, C.white, { bottom: true })); b.soft(0, .25, .9, .7, .2, .34); b.box(0, 0, .25, 1.05, .5, .72, C.woodL, { pat: PAT.plank }); });
      b.tagged('torch', () => { b.cyl(0, 0, 0, .085, .085, .3, 10, C.coral); b.cyl(0, .3, 0, .09, .15, .12, 10, C.yellow, { top: '#fff6d8' }); });
      b.tagged('bottle', () => { b.cyl(0, 0, 0, .16, .17, .4, 9, '#a8d2dc'); b.cyl(0, .4, 0, .17, .065, .15, 9, '#c5e2e7'); b.cyl(0, .55, 0, .065, .065, .08, 7, C.blue); b.cyl(0, .13, 0, .173, .173, .13, 9, C.white, { open: true }); });
      b.tagged('lit', () => { b.cyl(0, 0, 0, .162, .172, .4, 9, '#ffe9b0', { layer: 'lume' }); b.cyl(0, .4, 0, .172, .067, .15, 9, '#fff4cf', { layer: 'lume' }); b.cyl(0, .55, 0, .066, .066, .08, 7, '#8fc3d6', { layer: 'lume' }); halo(b, 0, .3, .2, .95, .32, true); });
      b.tagged('sky', () => { halo(b, 0, 2.05, -1.06, 1.6, .3, true); });
      K.after = () => { K.p.torch.position.set(0, .5, .25); K.p.bottle.position.set(0, .92, .25); K.p.lit.position.set(0, .92, .25); K.hide('torch', 'bottle', 'lit', 'sky'); };
      K.actor('bro', -1.05, .1, .5, 'idle', 'calm'); K.actor('qing', 1.05, 0, -.5, 'idle', 'calm');
    },
    tap(i, K) {
      if (i < 3) { const q = K.p[i === 1 ? 'torch' : 'bottle'], y = i === 1 ? .5 : .92; q.visible = true; K.go(.42, (k) => { q.position.y = y + (1 - ease(k)) * .9; }); return; }
      K.p.bottle.visible = false; K.p.lit.visible = K.p.sky.visible = true; K.go(.5, (k) => { K.lamp.intensity = 6.5 * ease(k); K.p.sky.scale.setScalar(.4 + .6 * ease(k)); }); K.a.bro.setMood('surprise').setMode('wave'); K.a.qing.setMood('smile');
    },
  },
  /* 我家的窗亮一下，全街的窗跟著回 */
  flash: {
    fit: [3.3, 2.5, 1.1], pitch: .3, night: true,
    make(b, K) {
      b.tagged('base', () => { b.box(0, -.16, 0, 3.9, .16, 2.4, C.road); b.box(0, -.3, 0, 3.74, .14, 2.24, C.woodD); b.box(0, 0, -.35, 3.9, .05, 1.5, C.walk, { pat: PAT.pave }); for (let i = 0; i < 5; i++) b.flat(-1.5 + i * .75, .8, .4, .07, .004, C.white, { layer: 'ground', edge: 0 }); });
      const H = [[-1.45, .78, 1.0, C.apricot, C.brick], [-.68, .66, 1.45, C.sage, C.tealD], [.14, .86, 1.75, C.cream, C.coral], [.96, .7, 1.2, C.pink, C.navy], [1.58, .5, .95, C.sky, C.rust]], win = [];
      b.tagged('town', () => { H.forEach(([x, w, h, c, r], i) => { b.soft(x, -.35, w, .8, .16, .34); b.box(x, .05, -.4, w - .04, h, .8, c); b.at(x, h + .05, -.4, PI / 2, () => b.prism([[-w / 2 - .05, 0], [w / 2 + .05, 0], [0, .34]], 0, .92, r)); b.box(x + (i === 2 ? .2 : 0), .05, .01, .2, .36, .03, C.woodD); for (let k = 0; k < (h > 1.3 ? 2 : 1); k++) for (const s of w > .6 ? [-1, 1] : [0]) win.push([x + s * w * .23, .62 + k * .5, i]); }); b.cyl(-1.06, .05, .28, .03, .03, .5, 6, C.woodD); b.ball(-1.06, .75, .28, .24, C.leaf); b.cyl(1.32, .05, .3, .03, .03, .42, 6, C.woodD); b.ball(1.32, .65, .3, .2, C.leafL); });
      const mine = (w) => w[2] === 2 && w[1] > 1, pane = (x, y, on) => { b.card(x, y, on ? .024 : .012, .17, .22, on ? '#ffe3a0' : '#2a3d54', on ? { layer: 'lume' } : {}); if (!on) b.box(x, y - .03, .02, .22, .025, .05, C.white); };
      b.tagged('dark', () => win.forEach(([x, y]) => pane(x, y, false)));
      b.tagged('mine', () => win.filter(mine).forEach(([x, y]) => { pane(x, y, true); halo(b, x, y + .11, .05, .42, .55, true); }));
      b.tagged('far', () => win.filter((w) => !mine(w)).forEach(([x, y]) => { pane(x, y, true); halo(b, x, y + .11, .05, .32, .42, true); }));
      b.tagged('moon', () => { b.ball(-1.25, 2.3, -.9, .15, '#f6ecc9', { layer: 'lume', wob: .02 }); });
      K.after = () => K.hide('mine', 'far');
    },
    tap(i, K) { K.go(.5, (k) => { K.p.mine.visible = i === 3 || k < .8; K.lamp.intensity = 2 * (i === 3 ? 1 : 1 - k); }); K.go(.55, (k) => { K.p.far.visible = i === 3 || k > 0 && k < .85; }, .32); },
  },
  /* 一人一角 */
  lift: {
    fit: [4.0, 2.3, .85], pitch: .3,
    make(b, K, o) {
      const scoot = o.what === 'scoot';
      b.tagged('base', () => { b.box(0, -.16, 0, 4.4, .16, 2.6, C.road); b.box(0, -.3, 0, 4.24, .14, 2.44, C.woodD); if (scoot) b.flat(-.75, 0, 1.15, 2.6, .004, C.walk, { layer: 'ground', pat: PAT.pave }); else { b.box(1.3, 0, 0, 1.8, .2, 2.6, C.walk, { top: C.walk, topPat: PAT.pave }); b.box(.43, 0, 0, .1, .215, 2.6, C.white); } });
      if (scoot) { b.tagged('load', () => scooter(b, 0, 0, 0, C.teal)); K.after = () => { K.p.load.position.set(-.75, 0, 0); K.p.load.rotation.y = .5; };
        K.actor('kai', -1.5, -.75, .9, 'idle', 'smile'); K.actor('bro', -1.65, .55, 1.6, 'idle', 'smile'); K.actor('qing', .35, .85, -2.2, 'idle', 'smile'); } else {
        b.tagged('load', () => {}); K.after = () => { K.chair = K.a.chen.group; };
        K.actor('chen', -.45, 0, PI / 2, 'wheel', 'calm'); K.actor('x3', -1.75, -.75, 1.2, 'idle', 'smile'); K.actor('x4', -1.75, .8, 1.7, 'idle', 'smile'); K.actor('x5', 1.6, -.7, -1.4, 'idle', 'smile');
      }
    },
    tap(i, K, o) {
      if (o.what === 'scoot') {
        const L = K.p.load;
        if (i === 1) { K.to('kai', -1.2, -.62, 1.0); K.to('bro', -1.25, .45, 1.9); K.to('qing', 0, .72, -2.5); K.go(.45, (k) => { L.rotation.y = .5 - .5 * ease(k); L.rotation.x = -Math.sin(k * PI) * .12; }); for (const a of Object.values(K.a)) a.setMode('push'); }
        else { const x0 = i === 2 ? -.75 : .05, x1 = i === 2 ? .05 : .72; K.go(.6, (k) => { const e = ease(k); L.position.set(x0 + (x1 - x0) * e, Math.sin(k * PI) * .13, 0); }); K.to('kai', x1 - .42, -.62, 1.0, .6); K.to('bro', x1 - .55, .45, 1.9, .6); K.to('qing', x1 + .62, .72, -2.5, .6); if (i === 3) K.go(.1, (k) => { if (k === 1) { for (const a of Object.values(K.a)) a.setMode('wave'); } }, .7); }
        return;
      }
      const G = K.chair;
      if (i === 1) { K.to('x3', -1.05, -.5, 1.35, .5); K.to('x4', -1.05, .52, 1.8, .5); K.to('x5', .32, -.62, -1.9, .5); }
      if (i === 2) { for (const w of ['x3', 'x4', 'x5']) K.a[w].setMode('push'); K.go(.5, (k) => { G.position.y = .3 * ease(k); }); K.a.chen.setMood('surprise'); }
      if (i === 3) { K.go(.7, (k) => { const e = ease(k); G.position.set(-.45 + 1.45 * e, .3 - .1 * e, 0); }); K.to('x3', .3, -.52, 1.35, .7, .2); K.to('x4', .3, .54, 1.8, .7, .2); K.to('x5', 1.72, -.6, -1.9, .7, .2); K.a.chen.setMood('smile'); K.go(.1, (k) => { if (k === 1) for (const w of ['x3', 'x4', 'x5']) K.a[w].setMode('wave'); }, .8); }
    },
  },
  /* 錯字公告摺成青蛙 */
  fold: {
    fit: [2.3, 1.7, .25], pitch: .85,
    make(b, K) {
      table(b, 3.0, 2.2, C.woodL); const F = (p, c, o) => b.face(p, c, { layer: 'thin', edge: .7, ...o }), sh = (w, d) => b.soft(0, 0, w, d, .12, .36);
      b.tagged('s0', () => { sh(1.2, 1.5); F([[-.6, .02, .75], [.6, .02, .75], [.6, .05, -.75], [-.6, .05, -.75]], GREEN2); b.sign(0, .062, -.35, 1.0, .3, (g, w, h) => { g.fillStyle = GREEN2; g.fillRect(0, 0, w, h); write(g, '請勿驚荒', w / 2, h / 2, h * .72, GREEN4); }, { ground: true, ppm: 260 }); for (let i = 0; i < 3; i++) b.flat(i === 2 ? -.12 : 0, .02 + i * .2, i === 2 ? .6 : .85, .05, .06 - i * .006, GREEN3, { edge: 0 }); });
      b.tagged('s1', () => { sh(.65, .8); for (let i = 0; i < 3; i++) F([[-.32, .02 + i * .035, .4], [.32, .02 + i * .05, .4], [.32, .02 + i * .05, -.4], [-.32, .02 + i * .035, -.4]], [GREEN3, GREEN, GREEN2][i]); });
      b.tagged('s2', () => { sh(.65, .8); F([[-.33, .03, .42], [.33, .03, .42], [.33, .04, -.08], [0, .05, -.42], [-.33, .04, -.08]], GREEN2); F([[-.33, .06, -.08], [0, .09, -.08], [0, .1, -.42]], GREEN3); F([[0, .09, -.08], [.33, .06, -.08], [0, .1, -.42]], GREEN); });
      b.tagged('s3', () => { sh(.7, .8); F([[-.33, .05, .3], [.33, .05, .3], [.24, .18, -.1], [0, .12, -.46], [-.24, .18, -.1]], GREEN); F([[-.24, .185, -.1], [.24, .185, -.1], [0, .125, -.46]], GREEN2); for (const s of [-1, 1]) { F([[s * .3, .06, .3], [s * .56, .02, .5], [s * .34, .05, .02]], GREEN4); F([[s * .2, .1, -.16], [s * .46, .02, -.4], [s * .1, .1, -.32]], GREEN4); } });
      b.tagged('s4', () => { sh(.5, .7); paperFrog(b, GREEN, 1.15); });
      K.after = () => { K.hide('s1', 's2', 's3', 's4'); for (const s of ['s1', 's2', 's3']) K.p[s].scale.setScalar(1.35); K.p.s4.rotation.y = .5; };
    },
    tap(i, K) { const a = K.p['s' + (i - 1)], b = K.p['s' + i], z = i < 4 ? 1.35 : 1.25; b.visible = false; K.go(.13, (k) => { a.scale.x = (i === 1 ? 1 : 1.35) * (1 - k * .5); if (k === 1) { a.visible = false; b.visible = true; } }); K.go(.26, (k) => { b.scale.set(z * (.55 + .45 * ease(k)), z, z); }, .13); if (i === 4) K.go(.5, (k) => { b.position.y = Math.sin(k * PI) * .55; b.rotation.x = (k - .5) * -.7 * Math.sin(k * PI); }, .45); },
  },
};

export function createBeats(THREE) {
  HERO.value ||= new THREE.Vector4(0, 0, 0, 0); FOOT.value ||= new THREE.Vector2(0, 0);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .5, 60), hemi = new THREE.HemisphereLight('#fff', '#fff', 1), sun = new THREE.DirectionalLight('#fff', 1), lamp = new THREE.PointLight('#ffc477', 0, 7, 1.5);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 1, far: 22 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 3; lamp.position.set(0, 1.5, .9);
  scene.add(hemi, sun, sun.target, lamp);
  // 後面的遊戲畫面蓋暗
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=position.xy; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 v; uniform float a; void main(){ gl_FragColor=vec4(.035,.075,.115,a*(.80+.12*dot(v,v)*.5)); }' }));
  veil.frustumCulled = false; veil.renderOrder = -9; scene.add(veil);
  const paper = () => ({ uT: { value: 0 }, uGlow: { value: 0 }, uLampI: { value: 0 }, uCloud: { value: 0 }, uDim: { value: 1 }, uWarm: { value: new THREE.Color('#ffc477') }, uL: { value: [new THREE.Vector4(0, -99, 0, 1)] }, uReply: { value: 0 }, uFrom: { value: new THREE.Vector2() }, uNap: { value: 0 }, uSI: { value: 0 }, uS: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) } });
  let K = null, t = 0, warm = null;
  const drop = () => { if (!K) return; for (const a of Object.values(K.a)) a.dispose(); K.root.traverse((m) => { if (m.isMesh && !m.userData.actor) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }); K.root.removeFromParent(); K = null; };
  const api = {
    get on() { return !!K; },
    start(kind, o = {}) {
      drop(); const B = BEATS[kind], root = new THREE.Group(), jobs = []; t = 0;
      K = { B, o, root, jobs, lamp, p: {}, a: {}, show: 0, hide(...n) { for (const x of n) this.p[x].visible = false; },
        go(s, fn, wait = 0) { jobs.push({ s, fn, t: -wait }); fn(0); },
        actor(id, x, z, ry, mode, mood) { const a = this.a[id] = createActor(THREE, id); a.group.position.set(x, 0, z); a.group.rotation.y = ry; a.setMode(mode).setMood(mood); a.snap(); root.add(a.group); },
        to(id, x, z, ry, s = .4, y) { const g = this.a[id].group, p = g.position.clone(), r = g.rotation.y, h = y ?? p.y; this.go(s, (k) => { const e = ease(k); g.position.set(p.x + (x - p.x) * e, p.y + (h - p.y) * e, p.z + (z - p.z) * e); g.rotation.y = r + (ry - r) * e; }); } };
      const b = new Builder(THREE, 'beat', 512, 11); B.make(b, K, o);
      const L = b.build(root, paper());
      for (const n in L) { const tag = n.split('@')[1]; if (!K.p[tag]) { K.p[tag] = new THREE.Group(); root.add(K.p[tag]); } K.p[tag].add(L[n]); }
      K.p.load ||= new THREE.Group(); K.after?.();
      const v = B.night ? { sun: '#b4c3ee', sunI: .9, sky: '#7f8fc4', gnd: '#6f6a86', hemi: 1.15 } : TIMES.day;
      sun.color.set(v.sun); sun.intensity = v.sunI; sun.position.set(-4, 8, 6); hemi.color.set(v.sky); hemi.groundColor.set(v.gnd); hemi.intensity = v.hemi; lamp.intensity = 0;
      scene.add(root);
    },
    tap(i) { K?.B.tap(i, K, K.o); },
    stop() { drop(); },
    // foot：下方說明卡佔掉幾點；top：上方留白
    render(r, w, h, dt, foot, top, calm) {
      if (!K) return; t += dt; K.show = Math.min(1, K.show + dt * 4); veil.material.uniforms.a.value = K.show;
      for (const j of [...K.jobs]) { j.t += dt; if (j.t < 0) continue; const k = clamp(j.t / j.s, 0, 1); j.fn(calm && k > 0 ? 1 : k); if (k >= 1 || calm) K.jobs.splice(K.jobs.indexOf(j), 1); }
      K.B.tick?.(t, dt, K); for (const a of Object.values(K.a)) a.update(dt);
      const [W, H, cy] = K.B.fit, vh = Math.max(120, h - foot - top), tan = Math.tan(cam.fov * PI / 360), d = Math.max(H / 2 / (tan * vh / h), W / 2 / (tan * w * .94 / h)) + .8, s = K.B.pitch;
      K.root.scale.setScalar(.92 + .08 * ease(K.show)); K.root.rotation.y = calm ? 0 : Math.sin(t * .5) * .05;
      cam.aspect = w / h; cam.position.set(0, cy + Math.sin(s) * d, Math.cos(s) * d); cam.lookAt(0, cy, 0); cam.setViewOffset(w, h, 0, (foot - top) / 2, w, h); cam.updateMatrixWorld();
      const hw = HERO.value.w, fy = FOOT.value.y, ac = r.autoClear; HERO.value.w = 0; FOOT.value.y = 0; r.autoClear = false; r.clearDepth();
      try { r.render(scene, cam); } finally { HERO.value.w = hw; FOOT.value.y = fy; r.autoClear = ac; }
    },
    // 封面後面先畫一次，第一次出現才不會卡
    warm(r) { api.start('lamp'); api.render(r, 320, 320, .3, 0, 0, false); drop(); },
  };
  return api;
}
export const BEAT_KINDS = Object.keys(BEATS);
