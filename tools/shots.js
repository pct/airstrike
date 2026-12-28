// 章節卡、標題、片尾的圖：在遊戲自己的場景裡擺好人，拍一張。由 tools/art.ts 執行
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { createActor } from '../src/actors.js';

const PI = Math.PI;
// who：[人, 位置名稱或 [x, z, 面向], 姿勢, 表情]；cam：[鏡頭 x, y, z, 看向 x, y, z, 視角]
export const SHOTS = {
  p0: { at: 'town', time: ['dusk', .45], who: [['qing', [.7, 8.2, PI - .1], 'walk'], ['bro', [1.65, 8.3, PI + .15], 'walk']], cam: [3.0, 2.2, 13.2, 1.0, 2.0, 0, 38] },
  d1: { at: 'town', time: ['day'], who: [['kai', [2.4, 6.6, .5], 'phone', 'worry'], ['qing', [3.5, 6.9, -.35], 'idle', 'worry'], ['bro', [4.35, 6.7, -.6], 'idle', 'surprise']], cam: [3.5, 1.5, 11.0, 3.1, 1.5, 0, 34] },
  d1e: { at: 'home', time: ['night'], power: false, set: { torch: 2 }, who: [['dad', 'seat1', 'seat', 'smile'], ['mom', 'seat2', 'seat', 'smile'], ['bro', 'seat3', 'seat', 'smile'], ['qing', 'seat4', 'seat', 'smile']], cam: [-1.5, 2.35, 5.0, -1.55, 1.05, 0, 34] },
  d2: { at: 'town', time: ['day'], who: [['qing', [-16.9, -5.0, .2], 'walk', 'smile'], ['bro', [-17.9, -5.2, .1], 'walk', 'smile'], ['yi', [-15.6, -5.8, -.2], 'wave', 'smile']], cam: [-16.6, 1.7, -.4, -17.0, 1.9, -9, 44] },
  d2a: { at: 'town', time: ['dusk', .5], who: [['qing', [8.15, 2.42, .15], 'seat', 'calm'], ['bro', [8.85, 2.42, -.15], 'seat', 'smile']], cam: [9.4, 1.4, 6.9, 8.6, 1.25, 1, 34] },
  d2n: { at: 'town', time: ['night'], who: [['dad', [-6.3, -7.0, PI + .6], 'walk', 'smile'], ['mom', [-7.6, -8.3, .5], 'wave', 'smile']], cam: [-5.4, 1.8, -2.9, -7.0, 1.5, -9, 40] },
  d3: { at: 'town', time: ['day'], who: [['kai', [-10.2, 14.6, .4], 'phone', 'calm'], ['qing', [-9.0, 14.9, .1], 'phone', 'surprise'], ['bro', [-8.1, 14.8, -.3], 'wave', 'surprise']], cam: [-8.9, 1.6, 19.4, -9.2, 1.5, 10, 36] },
  d3n: { at: 'town', time: ['night'], power: false, set: { blackout: true, lit: ['chen', 'yi', 'store', 'center', 'shelter'] }, hand: [.3, 6.6, 0, 2], who: [['qing', [-.1, 6.4, .2], 'carry', 'smile', { lamp: true }], ['bro', [.85, 6.5, -.2], 'carry', 'smile', { lamp: true }]], cam: [1.2, 1.7, 11.4, -.6, 1.7, 1, 38] },
  d4: { at: 'town', time: ['day'], who: [['chen', [16.4, 9.7, PI / 2 + .1], 'wheel', 'smile'], ['qing', [15.6, 9.7, PI / 2 + .1], 'push', 'calm'], ['bro', [18.2, 8.7, -.5], 'wave', 'smile']], cam: [17.6, 1.5, 14.4, 17.0, 1.35, 7, 38] },
  d4q: { at: 'town', time: ['dusk', .1], set: { truck: false }, who: [['bro', [13.6, 9.3, .3], 'wave', 'smile'], ['qing', [14.4, 9.0, .3], 'idle', 'smile'], ['kai', [15.3, 8.9, .6], 'phone', 'calm'], ['lin', [16.2, 8.8, .4], 'idle', 'smile'], ['guard', [17.1, 8.8, .2], 'idle', 'calm'], ['yi', [17.9, 8.7, 0], 'idle', 'smile'], ['x1', [18.8, 8.6, -.2], 'idle', 'calm']], cam: [14.6, 1.7, 14.6, 16.2, 1.45, 8, 38] },
  d5: { at: 'town', time: ['day'], who: [['bro', [3.55, 8.8, .1], 'idle', 'surprise'], ['kai', [1.6, 5.4, .5], 'phone', 'smile'], ['qing', [.3, 6.6, .5], 'wave', 'smile']], cam: [3.2, 1.2, 10.9, 3.2, 1.22, 0, 42] },
  d5n: { at: 'stair', time: ['night'], power: false, set: { blackout: true, floor: 'f3' }, hand: [1.2, .2, 0, 3], who: [['dad', [1.45, .7, .5], 'walk', 'calm', {}], ['mom', [.55, .1, .6], 'walk', 'calm'], ['bro', [-.25, -.2, .5], 'walk', 'surprise'], ['qing', [-1.05, -.5, .5], 'walk', 'calm'], ['x1', [-1.9, -.9, .6], 'walk', 'calm']], cam: [1.2, 2.6, 6.0, -.1, .9, -.6, 38] },
  d6: { at: 'town', time: ['dusk', .15], who: [['bro', [-1.7, 7.9, .1], 'wave', 'smile'], ['qing', [-.8, 7.3, 0], 'walk', 'smile'], ['chen', [.4, 7.0, 0], 'wheel', 'smile'], ['mom', [.4, 6.2, 0], 'push', 'smile'], ['dad', [1.6, 7.0, -.1], 'walk', 'smile'], ['lin', [2.6, 6.4, -.1], 'carry', 'smile'], ['guard', [-2.5, 6.0, .1], 'walk', 'calm'], ['an', [-1.7, 5.5, .1], 'walk', 'smile'], ['yi', [1.6, 5.4, 0], 'walk', 'smile'], ['x1', [3.3, 5.3, -.2], 'walk', 'smile'], ['kai', [-.4, 5.0, 0], 'walk', 'smile']], cam: [.5, 1.9, 13.0, .3, 1.5, 0, 38] },
  d6g: { at: 'gym', time: ['night'], power: true, set: { mats: true, dim: true }, lie: true, who: [['chen', 'bed1b', 'lie'], ['bro', 'bed0b', 'lie'], ['mom', 'bed0a', 'lie'], ['dad', 'bed0c', 'lie'], ['kai', 'bed2a', 'lie'], ['yi', 'bed2b', 'lie'], ['guard', 'bed1c', 'lie'], ['qing', 'bed0d', 'lie']], cam: [-.6, 3.4, 5.4, -1.0, .2, -.6, 42] },
  d7: { at: 'town', time: ['day'], trail: [[-12.6, -.4], [-13.9, -1.5], [-15.1, -2.7], [-16.0, -4.1], [-16.7, -5.6], [-17.1, -7.2]], who: [['bro', [-15.4, -1.3, -2.5], 'walk', 'smile'], ['an', [-13.9, -4.1, .5], 'wave', 'smile']], cam: [-11.8, 2.3, 2.4, -15.2, 1.5, -6, 42] },
  d7n: { at: 'town', time: ['night'], set: { bus: true, stop: true }, trail: [[4.3, 14.7]], who: [['sea', [6.0, 13.9, -.2], 'wave', 'smile'], ['qing', [4.9, 14.2, .9], 'idle', 'smile'], ['bro', [3.5, 14.3, 1.1], 'wave', 'surprise']], cam: [5.6, 1.7, 19.2, 5.6, 1.5, 10, 36] },
  end: { at: 'gym', time: ['dusk'], power: true, set: { mats: true, table: true, flower: true }, who: [['dad', 't1', 'seat', 'smile'], ['mom', 't2', 'seat', 'smile'], ['bro', 't3', 'seat', 'smile'], ['qing', 't4', 'seat', 'smile'], ['sea', 't5', 'seat', 'smile'], ['chen', 't6', 'seat', 'smile'], ['guard', 't7', 'seat', 'smile'], ['an', 't8', 'seat', 'smile'], ['yi', 't9', 'seat', 'smile'], ['x1', 't10', 'seat', 'smile'], ['lin', 'feastLin', 'carry', 'smile'], ['kai', [2.9, -.6, -.6], 'wave', 'smile']], cam: [.2, 3.0, 6.6, 0, .85, .3, 36] },
  // 片尾印出來貼冰箱的那一張：天亮了，一家人站在巷口
  plan: { at: 'town', time: ['dawn'], size: [2480, 1180], who: [['dad', [-1.5, 9.0, .12], 'idle', 'smile'], ['bro', [-.5, 9.55, .05], 'wave', 'smile'], ['qing', [.5, 9.5, -.05], 'idle', 'smile'], ['mom', [1.5, 9.0, -.12], 'idle', 'smile']], cam: [0, 1.75, 15.5, 0, 1.55, 0, 36] },
  title: { at: 'town', time: ['dusk', .7], size: [1600, 1000], who: [['qing', [.45, 9.0, PI], 'walk'], ['bro', [1.35, 9.1, PI], 'walk']], cam: [0, 2.9, 18.2, 0, 1.2, 0, 42] },
  titleTall: { at: 'town', time: ['dusk', .7], size: [860, 1600], who: [['qing', [-.5, 9.4, PI], 'walk'], ['bro', [.45, 9.5, PI], 'walk']], cam: [0, 3.2, 17.0, 0, 1.6, 0, 58] },
};
const SKY = { day: ['#8fc6d6', '#d9ead9'], dusk: ['#6f6f9c', '#f6b77c'], dawn: ['#8fb4dc', '#ffd9ae'], night: ['#141d3c', '#3d4a78'] };

window.start = async () => {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setPixelRatio(1); document.body.append(r.domElement);
  const world = createWorld(THREE, { lazy: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(); await world.load(async () => {});
  for (const s of Object.values(world.scenes)) { s.group.visible = false; scene.add(s.group); }
  window.names = () => Object.fromEntries(Object.entries(world.scenes).map(([k, s]) => [k, s.spots]));
  window.shoot = (id) => {
    const q = SHOTS[id], s = world.scenes[q.at], [W, H] = q.size || [1120, 560]; r.setSize(W, H);
    for (const x of Object.values(world.scenes)) x.group.visible = x === s;
    for (const k of ['blackout', 'dim', 'table', 'flower', 'bus']) world.set(k, false); world.set('truck', true); world.set('lit', []); world.set('torch', 0); world.setTrail([], null);
    world.setTime(q.time[0], q.time[1] || 0); world.setPower(q.power !== false); for (const k in q.set || {}) world.set(k, q.set[k]); s.applyTime(q.time[0], true);
    if (q.trail) world.setTrail(q.trail.map(([x, z]) => ({ x, z })), null);
    if (q.hand) world.setHand(...q.hand); else world.setHand(0, -99, 0, 0);
    const cast = q.who.map(([w, at, mode = 'idle', mood = 'calm', opt]) => { const p = typeof at === 'string' ? s.spots[at] : { x: at[0], z: at[1], ry: at[2] }; if (!p) throw new Error(id + ' 沒有位置 ' + at); const a = createActor(THREE, w); a.group.rotation.order = 'YXZ'; a.group.position.set(p.x, 0, p.z); a.group.rotation.y = p.ry; a.setMode(mode, { stool: typeof at === 'string' ? !!p.stool : false, ...opt }); a.setMood(mood); a.snap(); for (let i = 0; i < 9; i++) a.update(.033); scene.add(a.group); return a; });
    // 天空：上下漸層；城鎮才看得到
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const g = cv.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256), c = SKY[q.time[0]]; l.addColorStop(0, c[0]); l.addColorStop(.62, c[1]); l.addColorStop(1, c[1]); g.fillStyle = l; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; scene.background = q.at === 'town' ? t : s.background;
    const [x, y, z, tx, ty, tz, fov] = q.cam; cam.fov = fov; cam.aspect = W / H; cam.near = .3; cam.far = 140; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix();
    world.setFocus(null); world.setFoot(0, 0); for (let i = 0; i < 40; i++) world.update(.05, 3 + i * .05); r.render(scene, cam); r.render(scene, cam);
    for (const a of cast) { a.dispose(); } t.dispose(); return [W, H];
  };
  window.ready = Object.keys(SHOTS);
};
window.start();
