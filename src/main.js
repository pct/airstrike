// 組裝：場景、人物、走位、鏡頭、點擊，以及給劇本用的 g。
import * as THREE from 'three';
import { createBeats } from './beats3d.js';
import { createWorld } from './world.js';
import { createActor, CAST } from './actors.js';
import { createNav } from './nav.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { play, CHAPTERS, MEET } from './story.js';
import { createCrowd } from './crowd.js';
import { readSave, readDays as parseDays } from './save.js';

const KEY = 'minfangRpg3d', MUTE = KEY + '-mute', DAYS = KEY + '-days', END = KEY + '-end';   // END：玩完的七天紀錄，重玩也不會蓋掉
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 無痕模式：不存也能玩 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 同上 */ } },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a, b, k) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };

const canvas = document.getElementById('view'), root = document.getElementById('ui');

function noWebGL() {
  const n = document.createElement('div');
  n.className = 'nogl';
  n.innerHTML = '<div><h1>這台裝置畫不出小鎮</h1><p>這個遊戲需要瀏覽器的 3D 繪圖功能（WebGL）。</p><p>請更新瀏覽器，或換一台手機、電腦再打開。</p></div>';
  document.body.append(n);
}

function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) { noWebGL(); return; }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

  const audio = createAudio(), ui = createUI(root);
  const muted = store.get(MUTE) === '1';
  if (muted) audio.mute(true);
  ui.muteButton((off) => { audio.unlock(); audio.mute(off); store.set(MUTE, off ? '1' : '0'); }, muted);
  for (const t of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(t, () => audio.unlock(), true);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.5, 130);
  const still = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const S = {           // 執行中的狀態
    cur: null, lock: 0, dark: false, chapter: null, goal: '', target: null, phase: 'day', alarm: null, power: true,
    talkTo: null, shot: null, t: 0, over: false,
    push: null, signal: null, trail: null, action: null, hand: 0, handAt: null, blackout: false, cine: null, skip: null, put: null,
  };
  const beats = createBeats(THREE);
  let world, hero, crowd;
  // 走位圖：擋路的東西變了就標記，下一次要用時才重建
  const navs = {}, stale = new Set(), nets = {}, actors = new Map(), follow = [], trail = [];
  const addNav = (id) => Object.defineProperty(navs, id, { enumerable: true, configurable: true, get() { if (stale.delete(id) || !nets[id]) nets[id] = createNav(world.scenes[id]); return nets[id]; } });
  const onTalk = new Map(), idle = new Map(), onProp = new Map(), stepOn = new Map(), onEnter = new Map(), locks = new Map(), nears = new Map();
  const sc = () => world.scenes[S.cur];

  // 有人說話時配樂退後一點；整段講完才放回來，句子之間不放
  let ducked = false, duckT = 0;
  function duck() { clearTimeout(duckT); if (!ducked) { ducked = true; audio.duck(.35, .3); } }
  function unduck() {
    clearTimeout(duckT); const t0 = performance.now();
    const look = () => { const ms = performance.now() - t0; if (S.lock ? ms > 2200 : ms > 450) { ducked = false; audio.duck(0, .6); } else duckT = setTimeout(look, 150); };
    if (ducked) duckT = setTimeout(look, 450);
  }

  // 劇情拋錯：不讓玩家對著不會動的畫面。說清楚，回標題，而且不會每次接著玩都再卡在同一個地方
  function crash(e) {
    console.error(e);
    if (S.dead) return;
    S.dead = true; S.lock++; S.skip = null; clearTimeout(duckT); audio.siren(null); audio.music(null); ui.stop();
    const run = S.run;
    if (run) {
      if (run.from === 'end' || load()?.id === 'end') store.del(END);
      store.del(KEY);
      if (run.day) { const d = readDays(); delete d[run.day]; store.set(DAYS, pack(d)); }
    }
    const n = document.createElement('div'), days = Object.keys(readDays()).length, save = !!load();
    n.className = 'nogl'; n.setAttribute('role', 'alertdialog'); n.setAttribute('aria-label', '故事卡住了');
    n.innerHTML = '<div><h1>故事卡住了</h1><p></p><p></p><button type="button">回到標題</button></div>';
    const [a, b] = n.querySelectorAll('p'), go = n.querySelector('button');
    a.textContent = run ? '這一段的紀錄讀不下去，不是你按錯。' : '遊戲沒有順利打開。';
    b.textContent = !run ? '請回到標題再試一次。' : save ? '回到標題，可以接著上次玩。' : days ? '回到標題，可以用「選一天」從到過的那天早上接著玩，或從頭開始。' : '回到標題，可以從頭開始。';
    go.addEventListener('click', () => location.reload());
    document.body.append(n); go.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------------- 人物 */
  const markGeo = {};
  function bubble() {   // 有話想說的人：頭上一張摺起來的對話紙
    if (!markGeo.paper) {
      const s = new THREE.Shape();
      s.moveTo(-0.27, 0.05); s.lineTo(-0.06, 0.05); s.lineTo(0.02, -0.1); s.lineTo(0.08, 0.05); s.lineTo(0.27, 0.05); s.lineTo(0.27, 0.38); s.lineTo(-0.27, 0.38); s.closePath();
      markGeo.paper = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: false });
      markGeo.dot = new THREE.CircleGeometry(0.043, 8);
      markGeo.a = new THREE.MeshBasicMaterial({ color: '#ffd45e' }); markGeo.e = new THREE.MeshBasicMaterial({ color: '#c08a24' });
      markGeo.b = new THREE.MeshBasicMaterial({ color: '#57432a' });
    }
    const g = new THREE.Group();
    g.add(new THREE.Mesh(markGeo.paper, [markGeo.a, markGeo.e]));
    for (const x of [-0.13, 0, 0.13]) { const m = new THREE.Mesh(markGeo.dot, markGeo.b); m.position.set(x, 0.215, 0.05); g.add(m); }
    g.rotation.x = -0.5;
    return g;
  }
  function make(id, talks = id !== 'qing') {
    const a = createActor(THREE, id);
    const n = { id, a, g: a.group, x: 0, z: 0, ry: 0, home: null, mode: 'idle', path: [], speed: 2, scene: null, pop: 1, gone: false, rest: 3, done: null };
    n.g.rotation.order = 'YXZ';
    if (talks) { n.mark = bubble(); n.mark.visible = false; scene.add(n.mark); }
    return n;
  }
  function put(n, id, x, z, ry) {
    n.scene = id; n.x = x; n.z = z; n.ry = ry; n.path = []; n.gone = false;
    world.scenes[id].group.add(n.g);
    sync(n, 0);
  }
  function sync(n, dt) {
    // 腳踩在最上面那一層：門口平台、站牌、軟墊。躺著、坐椅子、趴著的高度另外算好了
    const y = !n.scene || n.mode === 'lie' || n.mode === 'seat' || n.mode === 'prone' ? 0 : world.scenes[n.scene].floor(n.x, n.z);
    n.y = dt ? (n.y || 0) + (y - (n.y || 0)) * (1 - Math.exp(-dt * 16)) : y;
    n.g.position.set(n.x, n.y, n.z); n.g.rotation.y = n.ry;
    if (n.pop < 1 || n.gone) { // 像立體書一樣站起來、收下去
      n.pop = clamp(n.pop + (n.gone ? -dt * 4 : dt * 2.8), 0, 1);
      const k = n.gone ? n.pop : 1 - Math.cos(n.pop * Math.PI * 1.5) * (1 - n.pop) ** 1.2;
      n.g.scale.set(1, Math.max(0.02, k), 1);
      if (n.gone && n.pop === 0) drop(n);
    } else if (n.g.scale.y !== 1) n.g.scale.set(1, 1, 1);
  }
  function drop(n) { n.g.removeFromParent(); n.scene = null; n.gone = false; n.pop = 1; n.g.scale.set(1, 1, 1); if (n.mark) n.mark.visible = false; }
  // 找一個沒人站的位置
  function roomAt(id, x, z, me, r = 0.95) {
    const s = world.scenes[id], busy = [...actors.values(), hero, ...(crowd ? crowd.list : [])].filter((n) => n !== me && n.scene === id && !n.gone);
    const ok = (p) => s.walk(p.x, p.z) && busy.every((n) => dist(n, p) > r * 0.8);
    if (ok({ x, z })) return { x, z };
    for (const R of [r, r * 1.5, r * 2]) for (let i = 0; i < 12; i++) {
      const a = Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 6 + Math.PI / 2, p = { x: x + Math.sin(a) * R, z: z + Math.cos(a) * R };
      if (ok(p) && navs[id].clear(x, z, p.x, p.z)) return p;
    }
    return { x, z };
  }
  const seated = (m) => m === 'sit' || m === 'crouch' || m === 'seat' || m === 'wheel' || m === 'lie' || m === 'cover' || m === 'prone', fixed = (m) => seated(m) || m === 'hug' || m === 'kneel' || m === 'peer';
  const pose = (n, mode, stool = true) => { n.mode = mode; n.stool = stool; n.a.setMode(mode, { stool, lamp: !!n.lamp }); };

  function step(n, dt) {   // 沿路徑走一格；回傳有沒有在動
    if (!n.path.length) return false;
    let left = n.speed * dt;
    while (left > 0 && n.path.length) {
      const p = n.path[0], l = dist(n, p);
      if (l > 0.02) n.ry = turn(n.ry, Math.atan2(p.x - n.x, p.z - n.z), 1 - Math.exp(-dt * 13));
      if (l <= left) { n.x = p.x; n.z = p.z; n.path.shift(); left -= l; } else { n.x += (p.x - n.x) / l * left; n.z += (p.z - n.z) / l * left; left = 0; }
    }
    return true;
  }
  function gait(n, moving) {
    if (!moving) { if (n.a.mode === 'walk' || n.a.mode === 'run') n.a.setMode(n.mode, { stool: n.stool }); return; }
    const run = n.speed > (n.jog ? 3.4 : 3);
    n.a.setMode(run ? 'run' : 'walk');
    n.a.setStride(run ? n.speed / 3.9 : n.speed / 1.85);
  }

  /* ---------------------------------------------------------------- 小晴的移動 */
  let intent = null, hold = null;
  const keys = new Set();
  const dim = () => S.blackout && !S.power && !S.hand;
  const pace = (l) => {
    if (dim()) return 1.9;                                 // 摸黑，慢慢走
    if (follow.includes('chen')) return 2.7;               // 牽著奶奶，走不快
    if (S.alarm) return 4.9;
    return l > 3 ? 4.1 : 2.3;
  };
  const withMe = (id) => follow.includes(id) || S.push?.who === id;   // 跟在身邊的人不擋路，也最後才點得到
  const people = (skip) => [...actors.values()].filter((n) => n.scene === S.cur && !n.gone && n !== skip && !withMe(n.id)).map((n) => ({ x: n.x, z: n.z, r: 0.62 })).concat(crowd.bodies(S.cur));
  function halt() { if (S.push) S.push.to = null; hero.path = []; intent = null; hold = null; keys.clear(); marker.visible = false; }
  function walkTo(x, z, then, skip) {
    if (S.push) {
      const P = S.push, l = bumpFirst(x, z) ? [{ x, z }] : wheelPath(x, z);
      P.path = l; P.to = l.length ? P.path.shift() : null; P.stuck = 0; intent = then || null;
      return P.path.length ? P.path[P.path.length - 1] : P.to || P.c;
    }
    const p = navs[S.cur].path(hero.x, hero.z, x, z, people(skip));
    let l = 0, a = hero;
    for (const q of p) { l += dist(a, q); a = q; }
    if (seated(hero.mode)) pose(hero, 'idle');
    hero.path = l < 0.05 ? [] : p; hero.speed = pace(l); intent = then || null;
    return p.length ? p[p.length - 1] : hero;
  }
  function beside(n) {   // 走到對方旁邊，盡量讓兩張臉都看得到
    if (n.from && navs[S.cur].same(hero.x, hero.z, n.from.x, n.from.z)) return n.from;   // 隔著桌子、櫃台說話
    const s = sc(); let best = null, bc = 1e9;
    for (const R of [1.15, 0.95, 1.5]) {
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2, x = n.x + Math.sin(a) * R, z = n.z + Math.cos(a) * R;
        if (!s.walk(x, z) || !navs[S.cur].same(hero.x, hero.z, x, z)) continue;
        if (people(n).some((p) => Math.hypot(p.x - x, p.z - z) < 0.7)) continue;
        const c = Math.hypot(hero.x - x, hero.z - z) * 0.5 + Math.abs(Math.cos(a)) * 1.3 + (navs[S.cur].clear(n.x, n.z, x, z) ? 0 : 2.5);
        if (c < bc) { bc = c; best = { x, z }; }
      }
      if (best && bc < 1e8) break;
    }
    return best || navs[S.cur].reach(hero.x, hero.z, n.x, n.z);
  }
  const someone = (id) => actors.get(id) || crowd.talker(id);   // 有名字的人，或肯說句話的鄰居
  function go(it) {   // 點到人、東西、門
    if (S.lock || !it) return;
    if (it.kind === 'npc') { const n = someone(it.id); if (!n) return; n.path = []; n.rest = 6; const p = beside(n); walkTo(p.x, p.z, it, n); }
    else { const o = it.ref; walkTo(o.x, o.z, it); }
    if (!hero.path.length && !S.push) arrive();
  }

  function guarded(fn) {   // 觸發期間鎖住移動
    S.lock++; halt();
    return Promise.resolve().then(fn).catch(crash).finally(() => { S.lock--; if (!S.lock) relax(); });
  }
  const safe = (fn) => Promise.resolve().then(fn).catch(crash);   // 不鎖玩家，但出錯一樣要說
  function relax() {
    for (const n of [...actors.values(), hero]) { n.a.setTalking(false); if (n.mode === 'hug' && !S.embrace) { pose(n, 'idle'); if (n.apart) { n.slow = n.apart; n.path = [n.apart]; n.speed = 1.5; n.apart = null; } } if (n.a.mode === 'talk') n.a.setMode(n.mode); n.a.setMood(n.mood || 'calm'); }
    S.talkTo = null; if (!S.keep) S.shot = null;
  }
  function arrive() {
    const it = intent; intent = null; marker.visible = false;
    if (!it) return;
    // 隔著繩子、路緣或矮欄點過來的：人沒有真的走到，就不算
    const o = it.kind === 'npc' ? someone(it.id) : it.ref, me = S.push ? S.push.c : hero, at = it.kind === 'npc' && o?.from ? o.from : o;
    if (at && dist(me, at) > (it.kind === 'npc' ? 3.4 : 1.7)) { S.push || ui.toast('這裡過不去，換條路走走看。'); return; }
    if (it.kind === 'npc') {
      const n = someone(it.id);
      if (!n || n.scene !== S.cur) return;
      S.talkTo = n;
      return guarded(async () => {
        const fn = onTalk.get(it.id);
        if (fn) return fn();
        if (it.extra) return g.say(null, n.chat);
        const q = idle.get(it.id);
        if (q && q.lines.length) { const t = q.lines[q.i++ % q.lines.length]; return g.say(it.id, t); }
        return g.say(null, `${CAST[it.id].name}朝你點點頭。`);
      });
    }
    if (it.kind === 'prop') {
      hero.face = Math.atan2(it.ref.object.position.x - hero.x, it.ref.object.position.z - hero.z);
      const fn = onProp.get(S.cur + '/' + it.id);
      if (fn) return guarded(fn);
      return;
    }
    if (it.kind === 'door') return throughDoor(it.ref);
  }
  // 地上的光圈看起來就是「走到這裡」：在光圈上停下來，就等於點了那樣東西
  const stepName = (id) => { const t = stepOn.get(S.cur + '/' + id)?.(); return typeof t === 'string' ? t : null; };
  const canStep = (id) => { const f = stepOn.get(S.cur + '/' + id); return !!f && f(); };
  const steps = () => (S.push || S.trail || S.alarm ? [] : sc().props.filter((q) => canStep(q.id)).map((q) => [q, dist(hero, q)]).sort((a, b) => a[1] - b[1]));
  function stand() {
    const aim = targetSpot()?.key, near = steps()[0];
    const it = near && near[1] < .95 ? near[0] : !S.push && !S.trail && !S.alarm && aim ? sc().props.find((q) => aim === 'prop' + q.id && onProp.has(S.cur + '/' + q.id) && dist(hero, q) < (targets().length > 1 ? .95 : 1.5)) : null;
    if (it) { intent = { kind: 'prop', id: it.id, ref: it }; return arrive(); }
    // 走到要找的人旁邊停下來，就開始說話，不必再點中他
    const who = !S.push && !S.trail && !S.alarm && aim?.startsWith('npc') ? aim.slice(3) : null, n = who && !follow.includes(who) && onTalk.has(who) ? actors.get(who) : null;
    if (n && n.scene === S.cur && dist(hero, n) < 1.7) { intent = { kind: 'npc', id: who }; return arrive(); }
    const d = !S.push && !S.trail && !S.alarm && aim && sc().doors.find((q) => aim === 'door' + q.id && dist(hero, q) < .8);
    if (d) return throughDoor(d);
    return false;
  }
  function throughDoor(d) {
    return guarded(async () => {
      const why = locks.get(d.to);
      if (why) { audio.sfx('low'); return g.say(null, why); }
      audio.sfx('door');
      await dark(true);
      enter(d.to, d.toSpot);
      await dark(false);
      if (S.alarm && S.alarm.scenes.includes(d.to)) return endAlarm(d.to);
      const fn = onEnter.get(d.to);
      if (fn) await fn();
    });
  }
  async function dark(on) { if (S.dark === on) return; if (!on && S.cur) void navs[S.cur]; S.dark = on; await ui.fade(on); }

  function enter(id, spot) {
    if (S.cur !== id) { for (const k in world.scenes) world.scenes[k].group.visible = k === id; S.cur = id; scene.background = world.scenes[id].background; }
    S.shot = null; S.keep = false; S.embrace = false;
    const s = world.scenes[id], p = typeof spot === 'object' ? { ry: 0, ...spot } : s.spots[spot], q = p.chair ? p : roomAt(id, p.x, p.z, hero);
    put(hero, id, q.x, q.z, p.ry);
    pose(hero, p.chair ? 'seat' : 'idle', !!p.stool); hero.face = hero.want = null;
    trail.length = 0;
    if (S.push) { const d = p.ry; S.push.a = d; S.push.to = null; const f = { x: q.x + Math.sin(d) * .8, z: q.z + Math.cos(d) * .8 }; S.push.c = s.walk(f.x, f.z) ? f : { x: q.x, z: q.z }; pose(hero, 'push'); wheelOn(actors.get(S.push.who)); }
    for (const w of follow) join(actors.get(w));
    if (pushing()) moveOther(actors.get('mom'), 1);
    if (S.carry) pose(hero, 'carry'); if (S.cart) pose(hero, 'push');
    cam.snap = true;
  }
  // 樓梯間很小：跟著的人站在固定的一排，不會擠成一團或站上欄杆
  const STAND = [[[.72, -1.3], [-.08, -1.3], [-.88, -1.3], [-1.68, -1.0]], [[1.55, .9], [.7, .9], [-.15, .9], [-1.0, .9]]];
  // 位子跟著人走，不看隊伍順序：小宇中途上樓再下來，才不會擠到別人的位子
  const standAt = (n) => { const r = STAND[hero.x > .9 && hero.z > .1 ? 1 : 0][['bro', 'mom', 'dad', 'x1'].indexOf(n.id)] || STAND[0][3]; return { x: r[0], z: r[1] }; };
  function join(n) {   // 跟著的人站到身邊
    if (!n) return;
    if (S.cur === 'stair') { const q = standAt(n); keep(n); n.from = null; put(n, S.cur, q.x, q.z, half(q, hero)); return; }
    const q = roomAt(S.cur, hero.x + (n.id === 'bro' ? 0.8 : -0.85), hero.z + 0.25, n, 0.8);
    keep(n); n.from = null; put(n, S.cur, q.x, q.z, hero.ry);
  }
  const keep = (n) => pose(n, n.mode === 'wheel' || n.mode === 'carry' ? n.mode : 'idle');   // 跟著走時，輪椅照坐、東西照抱

  /* ---------------------------------------------------------------- 推輪椅 */
  // 真正在走的是輪椅；小晴在後面 0.8 公尺，面向前方
  const ROLL = 2.1, BACK = .8;
  function wheelOn(n) { if (!n || !S.push) return; const P = S.push; n.path = []; if (n.mode !== 'wheel') pose(n, 'wheel'); put(n, S.cur, P.c.x, P.c.z, P.a); behind(); }
  const rolls = (x, z) => { const s = sc(); return S.cur === 'town' ? s.wheelWalk(x, z) : s.walk(x, z); };
  // 點哪裡就自己繞平的路過去；只有第一次撞上路緣要讓她親自碰到
  let wnet = null, wkey = '';
  const wheelNet = () => { const s = world.scenes.town, k = JSON.stringify(g.flag.route || ''); if (!wnet || wkey !== k) { wkey = k; wnet = createNav({ size: s.size, walk: s.wheelWalk }, .25); } return wnet; };
  const wheelPath = (x, z) => (S.cur === 'town' ? wheelNet() : navs[S.cur]).path(S.push.c.x, S.push.c.z, x, z);
  function bumpFirst(x, z) {
    const P = S.push; if (S.cur !== 'town' || P.next.curb) return false;
    const l = Math.hypot(x - P.c.x, z - P.c.z), n = Math.ceil(l / .1);
    for (let i = 1; i <= n; i++) { const X = P.c.x + (x - P.c.x) * i / n, Z = P.c.z + (z - P.c.z) * i / n; if (!rolls(X, Z)) return sc().bumpAt(X, Z) === 'curb'; }
    return false;
  }
  function behind() {
    const P = S.push, s = sc(); let k = BACK;
    while (k > .45 && !s.walk(P.c.x - Math.sin(P.a) * k, P.c.z - Math.cos(P.a) * k)) k -= .07;
    hero.x = P.c.x - Math.sin(P.a) * k; hero.z = P.c.z - Math.cos(P.a) * k; hero.ry = P.a;
  }
  function roll(dt) {
    const P = S.push; let vx = 0, vz = 0, l = 0;
    if (S.lock) P.to = null;
    if (!S.lock && keys.size) { for (const k of keys) { vx += KEYS[k][0]; vz += KEYS[k][1]; } l = Math.hypot(vx, vz); P.to = null; } else if (P.to) { vx = P.to.x - P.c.x; vz = P.to.z - P.c.z; l = Math.hypot(vx, vz); if (l < .08) { if (P.path?.length) { P.to = P.path.shift(); return true; } done(); return false; } }
    if (!l) return false;
    vx /= l; vz /= l;
    P.a = turn(P.a, Math.atan2(vx, vz), 1 - Math.exp(-dt * 7));
    let left = Math.min(ROLL * dt, P.to ? l : 1e9), went = 0, hit = null;
    while (left > 1e-4) {
      const d = Math.min(.05, left); left -= d;
      const x = P.c.x + vx * d, z = P.c.z + vz * d;
      if (rolls(x, z)) { P.c.x = x; P.c.z = z; went += d; continue; }
      hit ||= S.cur === 'town' ? sc().bumpAt(x, z) || 'wall' : 'wall';
      // 貼著路緣滑過去
      if (Math.abs(vx) > .12 && rolls(P.c.x + Math.sign(vx) * d, P.c.z)) { P.c.x += Math.sign(vx) * d * Math.max(.5, Math.abs(vx)); went += d * .7; } else if (Math.abs(vz) > .12 && rolls(P.c.x, P.c.z + Math.sign(vz) * d)) { P.c.z += Math.sign(vz) * d * Math.max(.5, Math.abs(vz)); went += d * .7; } else if (!around(d)) break;
    }
    behind();
    if (hit && !P.touch && S.t > (P.quiet || 0)) { audio.sfx('bump'); P.quiet = S.t + .9; }
    P.touch = !!hit;
    if (hit && S.t > (P.next[hit] || 0)) { // 同一種第一次停下來聽她說，之後照推
      const first = !P.next[hit]; P.next[hit] = S.t + 1.5;
      if (hit !== 'wall') { if (first) { guarded(() => P.onBump?.(hit)); return false; } safe(() => P.onBump?.(hit)); }
    }
    if (P.to) { P.stuck = went < ROLL * dt * .25 ? P.stuck + dt : 0; if (P.stuck > .3) done(); }
    if (S.cur === 'town') for (const [z, a] of Object.entries({ park: [4, 13, 0, 7.6], front: [16, 21, 9.1, 10.5] })) if (!P.zones.has(z) && P.c.x > a[0] && P.c.x < a[1] && P.c.z > a[2] && P.c.z < a[3]) { P.zones.add(z); guarded(() => P.onZone?.(z)); return false; }
    return went > 0;
    // 圓的東西（路燈、花盆）：偏一點角度繞過去，繞的那一邊不要一直換
    function around(d) {
      const b = Math.atan2(vx, vz);
      for (const side of [P.side || 1, -(P.side || 1)]) for (const t of [.4, .8, 1.2]) { const x = P.c.x + Math.sin(b + t * side) * d, z = P.c.z + Math.cos(b + t * side) * d; if (rolls(x, z)) { P.c.x = x; P.c.z = z; P.side = side; went += d; return true; } }
      return false;
    }
    function done() { P.to = null; P.path = null; P.stuck = 0; if (hold) return;
      const aim = !intent && targetSpot()?.key, d = aim && sc().doors.find((q) => aim === 'door' + q.id && dist(P.c, q) < 1.2);   // 推到目的地門口停下來，就直接進去
      if (d) throughDoor(d); else arrive();
    }
  }

  /* ---------------------------------------------------------------- 給劇本的 g */
  const pending = new Map(), fired = new Set(), notes = [];
  function endAlarm(v) {
    const a = S.alarm; if (!a) return;
    S.alarm = null; audio.siren(null); ui.timer(null); ui.hurry(null); world.setAlarm(false); halt();
    a.done(v);
  }
  const g = {
    res: { water: 4, food: 5, bat: 60, calm: 70 }, flag: {},
    async say(who, text, mood) {
      S.lock++; duck(); hero.path = []; intent = null; if (S.push) S.push.to = null;
      const n = who === 'qing' ? hero : who ? actors.get(who) : null, here = n && n.scene === S.cur && !S.dark;
      try {
        if (here) {
          if (n !== hero) S.talkTo = n;
          for (const o of [...actors.values(), hero]) if (o !== n) { o.a.setTalking(false); if (o.a.mode === 'talk') o.a.setMode(o.mode); }
          n.a.setMood(mood || 'calm'); n.a.setTalking(true);
          if (!fixed(n.mode)) n.a.setMode('talk');
        } else for (const o of [...actors.values(), hero]) o.a.setTalking(false);
        if (who) audio.sfx('talk');
        const c = who && CAST[who];
        await ui.say({ name: c ? c.name : '', color: c && c.color, portraitId: who || undefined, mood: mood || 'calm', text });
        if (here) { n.a.setTalking(false); if (n.a.mode === 'talk') n.a.setMode(n.mode, { stool: n.stool }); }
      } finally { unduck(); S.lock--; if (!S.lock) relax(); }
    },
    async ask(opts) { S.lock++; duck(); try { const v = await ui.ask(opts); audio.sfx('tap'); return v; } finally { unduck(); S.lock--; } },
    async chapter(id, title, sub) {
      S.lock++; halt();
      try {
        S.chapter = id; ui.cinema(false); S.target = null; S.goal = ''; ui.goal(''); ui.pointer(null); ui.res(null);
        { const i = CHAPTERS.findIndex((c) => c.id === id); audio.preload([...CHAPTERS[i].tunes, ...(CHAPTERS[i + 1]?.tunes.slice(0, 1) || [])]); }
        const p = ui.chapter(title, sub, id); nears.clear();
        await sleep(300);
        S.dark = true; ui.fade(true);
        crowd.set(null); world.setStock(!/^d[2-7]/.test(id)); world.setAlarm(false); S.shot = null; S.keep = false; S.carry = false; S.cart = false; hero.a.setCart(false); S.embrace = false; hero.mood = null; if (hero.mode !== 'idle') pose(hero, 'idle'); world.set('bus', false); world.set('wheel', false); world.setTrail(id === 'd7n' ? path7() : [], null); world.setTV(id === 'p0' ? 'news' : 'snow');
        if (id !== 'p0') save(id);
        if (/^d[1-7]$/.test(id) && !g.flag[id]) keepDay(id);
        await p;
        ui.res(g.res);
      } finally { S.lock--; }
    },
    time(phase, k = 0) { S.phase = phase; world.setTime(phase, k); if (S.dark) for (const s of Object.values(world.scenes)) s.applyTime(phase, true); },
    power(on) { S.power = !!on; world.setPower(on); },
    place(who, id, spot, mode = 'idle') {
      if (who === 'qing') { enter(id, spot); if (seated(mode)) { const p = world.scenes[id].spots[spot]; hero.x = p.x; hero.z = p.z; pose(hero, mode); if (S.dark) hero.a.snap(); sync(hero, 0); } return; }
      let n = actors.get(who);
      if (!n) { n = make(who); actors.set(who, n); }
      const s = world.scenes[id], p = s.spots[spot], q = seated(mode) || p.chair || p.fix ? p : roomAt(id, p.x, p.z, n);
      const fresh = n.scene !== id;
      if (p.chair) mode = 'seat';
      put(n, id, q.x, q.z, p.ry);
      n.lamp = false; n.mood = null; n.want = null; n.look = null; if (S.hugging && S.hugging.includes(n)) { S.hugging = null; S.embrace = false; }
      n.home = { x: q.x, z: q.z, ry: p.ry }; n.from = p.from || null; n.apart = null; pose(n, mode || 'idle', p.chair ? p.stool : true); n.a.setMood('calm'); n.spot = spot; if (S.dark) n.a.snap();
      n.pop = fresh && !S.dark && S.cur === id && !still.matches ? 0 : 1;
      if (n.pop === 1) n.g.scale.set(1, 1, 1); else n.g.scale.set(1, 0.02, 1);
    },
    remove(who) {
      const n = actors.get(who), i = follow.indexOf(who);
      if (i >= 0) follow.splice(i, 1);
      if (!n || !n.scene) return;
      if (!S.dark && n.scene === S.cur && !still.matches) n.gone = true; else drop(n);
    },
    walk(who, spot) {
      const n = who === 'qing' ? hero : actors.get(who);
      if (!n || !n.scene) return Promise.resolve();
      const p = world.scenes[n.scene].spots[spot];
      n.speed = 2.3; n.path = navs[n.scene].path(n.x, n.z, p.x, p.z); n.mode = 'idle';
      if (n !== hero) n.home = { ...p };
      S.lock++;
      return new Promise((r) => { n.done = r; setTimeout(r, 9000); }).finally(() => { S.lock--; });
    },
    async warp(id, spot) {
      S.lock++; halt();
      try { await dark(true); enter(id, spot); await sleep(60); await dark(false); } finally { S.lock--; }
    },
    follow(who, on) {
      const i = follow.indexOf(who), n = actors.get(who);
      if (!on) { if (i >= 0) follow.splice(i, 1); if (n && n.scene) { n.path = []; n.home = { x: n.x, z: n.z, ry: 0 }; } return; }
      if (i < 0) follow.push(who);
      if (n && n.mode !== 'hug') keep(n); if (n) n.from = null;
    },
    // 好幾個地方都可以去的時候，先指離小晴最近的那一個。人在別的場景，就從那裡的門口算起
    nearest(list, of = (x) => x) {
      const out = (id, p) => (id !== 'town' && world.scenes.town.doors.find((d) => d.to === id)) || p;
      const far = (t) => {
        const n = t.who && actors.get(t.who), id = n ? n.scene : t.scene; if (!hero || !S.cur || !id) return 1e9;
        const p = n || world.scenes[id].spots[t.spot] || world.scenes[id].props.find((q) => q.id === t.spot);
        return id === S.cur ? dist(hero, p) : dist(out(S.cur, hero), out(id, p));
      };
      return list.map((x) => [x, far(of(x))]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    },
    goal(text, target, opt) { S.goalAt = S.t; S.guess = null; S.goal = text; S.target = Array.isArray(target) ? (target.length ? target : null) : target || null; ui.goal(text, opt); },
    onTalk(who, fn) { if (fn) onTalk.set(who, fn); else onTalk.delete(who); },
    onProp(id, p, fn, step) { const k = id + '/' + p; if (fn) onProp.set(k, fn); else onProp.delete(k); if (fn && step) stepOn.set(k, step === true ? () => true : step); else stepOn.delete(k); },
    onEnter(id, fn) { if (fn) onEnter.set(id, fn); else onEnter.delete(id); },
    idle(who, lines) { idle.set(who, { lines, i: 0 }); },
    // 鎮上那扇門暫時通往別的地方；null 還原
    doorTo(door, to, label) {
      const d = world.scenes.town.doors.find((q) => q.id === door); if (!d) return;
      d.was ||= { to: d.to, label: d.label };
      Object.assign(d, to ? { to, label: label || d.was.label } : d.was);
    },
    lockDoor(id, text) { if (text) locks.set(id, text); else locks.delete(id); },
    until(name) { if (fired.delete(name)) return Promise.resolve(); return new Promise((r) => pending.set(name, r)); },
    emit(name) { const r = pending.get(name); if (r) { pending.delete(name); r(); } else fired.add(name); },
    add(d, why) {
      for (const k in d) { const v = (g.res[k] || 0) + d[k]; g.res[k] = Math.round(clamp(v, 0, k === 'bat' || k === 'calm' ? 100 : 999) * 10) / 10; }
      if (!S.dark) return ui.res(g.res, d, why);
      const run = S.run, end = S.t + 8;   // 畫面還黑著：等亮了再說，不然沒人看到
      (async () => { while (S.dark && S.t < end && S.run === run) await sleep(120); if (S.run === run && S.cur) { if (why) await sleep(250); ui.res(g.res, d, why); } })();
    },
    /* 以下是約定之外多加的 */
    // a 跑向 b，抱住；抱著的時候可以接旁白，控制權還給玩家時才分開
    // kneel：b 先走到 at、單膝蹲下，兩個人側身朝鏡頭；stay：說話時也不鬆手，構圖留著
    async hug(a, b, { kneel = false, at, stay = false, k: near, tall, north = 0 } = {}) {
      const A = a === 'qing' ? hero : actors.get(a), B = b === 'qing' ? hero : actors.get(b);
      if (!A || !B || A.scene !== S.cur || B.scene !== S.cur) return;
      S.lock++; halt();
      try {
        S.talkTo = null; S.embrace = stay; const s = sc(), nav = navs[S.cur];
        for (const n of [A, B]) { n.path = []; n.a.setTalking(false); n.a.setMood('smile'); if (stay) n.mood = 'smile'; pose(n, 'idle'); }
        let side = A.x < B.x ? -1 : 1; if (!s.walk(B.x + side * .9, B.z) && s.walk(B.x - side * .9, B.z)) side = -side;
        if (B !== hero && !s.walk(B.x, B.z)) { const q = nav.reach(hero.x, hero.z, B.x, B.z); B.x = q.x; B.z = q.z; }
        S.hugging = [A, B];
        if (at) {
          const p = s.spots[at]; S.shot = { x: p.x + side * .22, z: p.z, k: .62 }; S.keep = true;
          B.path = nav.path(B.x, B.z, p.x, p.z); B.speed = 2.6; const by = performance.now() + 3000; while (B.path.length && performance.now() < by) await sleep(30);
          B.path = []; B.x = p.x; B.z = p.z; side = A.x < B.x ? -1 : 1;
        } else S.shot = { x: B.x + side * .2, z: B.z, k: .66 };
        const lean = kneel ? .62 : 0, gap = kneel ? .47 : .42;
        B.want = side * (Math.PI / 2 - lean); if (kneel) { await sleep(180); pose(B, 'kneel'); } await sleep(320);
        const go = nav.path(A.x, A.z, B.x + side * .95, B.z), end = { x: B.x + side * gap, z: B.z + (kneel ? .1 : 0) };
        A.path = [...go, end]; A.speed = 4.4;
        const by = performance.now() + 4000; while (A.path.length && performance.now() < by) await sleep(30);
        A.path = []; A.x = end.x; A.z = end.z; A.want = -side * (Math.PI / 2 - lean * 1.15); A.ry = A.want + side * (kneel ? 0 : .2); B.ry = B.want - side * (kneel ? 0 : .2);
        A.want = A.ry; B.want = B.ry; const tilt = side * 11;
        A.mode = 'hug'; B.mode = kneel ? 'kneel' : 'hug'; A.a.setMode('hug', { dy: kneel ? 0 : B.a.height - A.a.height, tilt: kneel ? tilt : null }); B.a.setMode(B.mode, { dy: kneel ? -tilt : A.a.height - B.a.height });
        const ap = { x: B.x + side * 1.0, z: B.z + .05 }; if (stay) { /* 留在原地，換場時才分開 */ } else if (A !== hero && s.walk(ap.x, ap.z)) A.apart = ap; else if (B !== hero && s.walk(B.x - side * .55, B.z)) B.apart = { x: B.x - side * .55, z: B.z };
        S.shot.k = near || (S.cur === 'town' ? .46 : .54); if (tall) S.shot.tall = tall; S.shot.north = north; audio.sfx('good'); await sleep(1300);
      } finally { S.lock--; if (!S.lock) relax(); }
    },
    // 鏡頭對準一個地方；null 還給玩家
    frame(spot, k = .7, up = 0) { S.shot = null; S.keep = false; S.embrace = false; if (!spot) return; const s = sc(), p = s.marks[spot] || s.spots[spot]; S.shot = { x: p.x, z: p.z, k, up }; S.keep = true; },   // up：直拿時鏡頭往北移幾公尺
    // 走到某人／某處附近時自動發生一次
    onNear(at, r, fn) { const key = typeof at === 'string' ? at : at.scene + '/' + at.spot; if (fn) nears.set(key, { at, r, fn }); else nears.delete(key); },
    // 暗一下，換好佈景再亮
    async turn(fn) { S.lock++; halt(); try { await dark(true); fn(); cam.snap = true; await sleep(120); await dark(false); } finally { S.lock--; } },
    show(name, v) { if (name === 'blackout') S.blackout = !!v; if (name === 'put') S.put = v; if (name === 'beds') S.beds = !!v; if (name === 'table') S.table = !!v; if (name === 'stock') world.setStock(v); else world.set(name, v); },
    tag(id) { crowd.tag(id); },
    // 只換姿勢，不換位置
    pose(who, mode, ry) { const n = who === 'qing' ? hero : actors.get(who); if (n && n.scene) { pose(n, mode); n.look = ry ?? null; } },
    // 就地趴下：找最近一塊不在馬路上的空地，並排趴好，誰都不疊在誰身上
    ground(ids) {
      const s = sc(), gap = 1.15, at = (i) => (i - (ids.length - 1) / 2) * gap;
      const ok = (x, z) => ids.every((_, i) => [-1, -.5, 0, .5, 1].every((d) => [-.4, 0, .4].every((e) => { const X = x + d, Z = z + at(i) + e; return s.walk(X, Z) && !road(X, Z); })));
      let p = { x: hero.x, z: hero.z };
      find: for (let R = 0; R < 12; R += .4) for (let i = 0; i < 24; i++) { const t = i * Math.PI / 12, x = hero.x + Math.cos(t) * R, z = hero.z + Math.sin(t) * R; if (ok(x, z)) { p = { x, z }; break find; } if (!R) break; }
      ids.forEach((id, i) => { const n = id === 'qing' ? hero : actors.get(id); if (!n) return; put(n, S.cur, p.x - .6, p.z + at(i), Math.PI / 2); pose(n, 'prone'); n.look = n.ry; n.a.snap(); });
      S.shot = { x: p.x, z: p.z, k: .55, up: 0 }; S.keep = true; cam.snap = true;
    },
    // 演出時先收掉左上的數字
    cinema(on) { ui.cinema(on); },
    // 接下來一直是這個表情，換場或換章才還原
    mood(who, m) { const n = who === 'qing' ? hero : actors.get(who); if (n) { n.mood = m; n.a.setMood(m || 'calm'); } },
    // 合照：前後兩排，面向鏡頭；誰都不重疊
    lineup(spot, front, back, rows = [1.35, .45], gap = .98) {
      const s = sc(), p = s.marks[spot] || s.spots[spot];
      [[front, rows[0]], [back, rows[1]]].forEach(([row, dz]) => row.forEach((id, i) => {
        const n = id === 'qing' ? hero : actors.get(id); if (!n) return;
        const x = p.x + (i - (row.length - 1) / 2) * gap + (row === back ? .3 : 0), z = p.z + dz;
        n.path = []; put(n, S.cur, x, z, 0); n.home = { x, z, ry: 0 }; n.face = 0; n.mood = 'smile'; n.a.setMood('smile'); n.a.snap();
      }));
    },
    // 幫誰抱著東西走路；null 放下
    carry(from) { const n = actors.get(from); if (n) pose(n, 'idle'); S.carry = !!from; pose(hero, from ? 'carry' : 'idle'); },
    // 推著空輪椅走
    cart(on) { S.cart = !!on; hero.a.setCart(S.cart); pose(hero, on ? 'push' : 'idle'); },
    hand(level) { S.hand = level | 0; },
    siren(kind) { audio.siren(kind); },
    push(who, on, o = {}) {
      const n = actors.get(who);
      if (!on) {
        if (!S.push) return;
        S.push = null; pose(hero, 'idle');
        if (hero.scene && !sc().walk(hero.x, hero.z)) { const q = navs[S.cur].reach(hero.x, hero.z, hero.x, hero.z); hero.x = q.x; hero.z = q.z; }
        return;
      }
      if (!n || n.scene !== S.cur) return;
      const s = sc(), a0 = Math.atan2(n.x - hero.x, n.z - hero.z); let a = a0;   // 站到椅背後面，挑一個站得住的方向
      for (let i = 0; i < 16; i++) { const t = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8; if (s.walk(n.x - Math.sin(t) * BACK, n.z - Math.cos(t) * BACK)) { a = t; break; } }
      hero.path = []; hero.face = null; intent = null; hold = null;
      S.push = { who, c: { x: n.x, z: n.z }, a, to: null, stuck: 0, next: {}, zones: new Set(), onBump: o.onBump, onZone: o.onZone };
      pose(hero, 'push'); wheelOn(n);
    },
    // 找訊號：越近越多格。停在四格就完成；null 取消
    signal(o) {
      ui.signal(null); S.signal = null;
      if (!o) return Promise.resolve();
      return new Promise((done) => { S.signal = { ...o, bars: null, sec: 0, told: 0, at: 0, done }; });
    },
    action(text, fn, opt) { S.action = text == null ? null : { text, fn, ...opt }; },
    // 公車進站時鎖住，不可以有人走到車道上；車隊是背景，一邊開一邊就能走
    async ride(name) { audio.sfx('engine'); if (name !== 'busIn') return world.ride(name); S.lock++; halt(); try { await world.ride(name); } finally { S.lock--; if (!S.lock) relax(); } },
    async photo(o) { S.lock++; halt(); try { audio.sfx('click'); await ui.photo(o); } finally { S.lock--; if (!S.lock) relax(); } },
    // 一隻一隻排：站在上一隻，要看得到下一隻
    trail({ from, to, max = 7, count, list = [], onEmpty, onLay }) {
      const at = world.scenes.town.spots;
      return new Promise((done) => { S.trail = { from: at[from], to: at[to], max, list: list.map((p) => ({ ...p })), left: Math.max(0, count - list.length), onEmpty, onLay, done }; drawTrail(); if (list.length && arrived()) finish(); });
    },
    trailWalk: (who, o) => trailWalk(who, o),
    readers(i, now) { crowd.readers(i, now); },
    crowd(name) { if (name === 'scatter') crowd.scatter(); else crowd.set(name); },
    // 動手做：一下一下點，沒有失敗。回傳點完
    async beat(o) {
      S.lock++; S.beat = o.kind;
      // 點名：就在現場點。叫到誰，燈就移過去，最後照著全部的人
      const crew = o.who?.map((w) => (w === 'qing' ? hero : actors.get(w)));
      const lamp = (list, level) => { S.handAt = { x: Math.max(S.cur === 'stair' ? -1.7 : -9, list.reduce((a, n) => a + n.x, 0) / list.length), z: list.reduce((a, n) => a + n.z, 0) / list.length + .3, ry: 0, level }; };
      if (crew) { halt(); lamp(crew, 0); }
      const call = (i) => { const n = crew[i - 1]; lamp(i < crew.length ? [n] : crew, i < crew.length ? 2 : 3); if (n.mode !== 'cover' && n.mode !== 'prone') n.a.setMood('smile'); n.a.setTalking(true); setTimeout(() => n.a.setTalking(false), 450); };
      // 名牌立在頭上；會蓋到後面那個人的臉，就改放腳邊
      const top = (n) => n.mode === 'prone' ? screen(n.x - 1.4, 0, n.z + .25) : screen(n.x, (seated(n.mode) || n.mode === 'cover' ? n.a.height * .62 : n.a.height) + .1, n.z);
      const head = crew && ((i) => { const n = crew[i], p = top(n), low = n.mode !== 'prone' && crew.some((m) => { const q = m !== n && top(m); return q && m.z < n.z - .2 && Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 60; }); return { x: p.x, y: p.y, foot: screen(n.x, 0, n.z + .35).y, low }; });
      if (!crew) { halt(); beats.start(o.kind, o); }
      try { await ui.beat({ ...o, head, tap: (i) => { audio.sfx(crew ? 'note' : 'tap'); if (crew) call(i); else beats.tap(i); }, done: () => audio.sfx('good') }); } finally { S.beat = null; if (crew) S.handAt = null; else beats.stop(); S.lock--; }
    },
    save() { if (S.chapter) save(S.chapter); },
    // 從小晴現在的位置走過去要幾公尺
    far(spot) { const p = sc().spots[spot]; let l = 0, a = hero; for (const q of navs[S.cur].path(hero.x, hero.z, p.x, p.z)) { l += dist(a, q); a = q; } return l; },
    note(text, day) { notes.push({ day: day ?? (+S.chapter?.[1] || 0), text }); },
    // hint：{ at, fn } 過了 at 秒還沒進門，就有人出聲指路
    alarm({ seconds, scenes, hint }) {   // scenes：走進哪幾棟算躲好了
      audio.siren('alarm'); world.setAlarm(true);
      ui.timer(seconds, seconds); ui.hurry(0);
      return new Promise((done) => { S.alarm = { left: seconds, total: seconds, scenes, hint, done }; });
    },
    allClear() { audio.siren('clear'); },
    sfx: (n, o) => audio.sfx(n, o), music: (n) => audio.music(n),
    async wait(s) { S.lock++; try { await sleep(s * 1000); } finally { S.lock--; } },
    async ending({ title, lines }) {
      S.lock++; halt(); ui.goal(''); ui.pointer(null); ui.res(null); S.goal = ''; S.target = null; S.over = true; ui.cinema(false);
      if (!S.review) { save('end'); store.set(END, store.get(KEY) || ''); } audio.music('ending');   // 片尾會請玩家點連結離開：回來時還打得開
      const days = [];
      for (const n of notes) { let d = days.find((q) => q.day === n.day); if (!d) days.push(d = { day: n.day, items: [] }); d.items.push(n.text); }
      const wipe = () => { for (const k of [KEY, DAYS, END]) store.del(k); };
      try { await ui.ending({ title, lines, days, plan: { meet: MEET[g.flag.meet]?.name }, wipe }); } finally { S.lock--; }
    },
  };
  const pack = (o) => { try { return JSON.stringify(o); } catch { return ''; } };
  function save(id) { store.set(KEY, pack({ v: 1, id, flag: g.flag, res: g.res })); }
  // 每一天早上另外留一份，標題可以「選一天」
  const readDays = () => parseDays(store.get(DAYS));
  function keepDay(id) { const d = readDays(); d[id] = { flag: g.flag, res: g.res }; store.set(DAYS, pack(d)); }
  const load = (key = KEY) => readSave(store.get(key), CHAPTERS.map((c) => c.id));

  /* ---------------------------------------------------------------- 找訊號、鋪路、照著路走回來 */
  function seek(dt) {
    const G = S.signal; if (!G) return;
    if (S.cur !== G.scene) { if (G.bars != null) ui.signal(null); G.bars = null; return; }
    if (!free()) return;
    const p = sc().spots[G.spot], d = Math.hypot(hero.x - p.x, hero.z - p.z), n = d <= 1.6 ? 4 : d <= 4 ? 3 : d <= 8 ? 2 : d <= 13 ? 1 : 0;
    G.sec += dt;
    if (n !== G.bars) { if (G.bars != null) audio.sfx('beep', { pitch: n * 3 }); G.bars = n; G.told = G.sec; ui.signal(n); if (n < 4) safe(() => G.near?.(n, G.sec)); } else if (G.sec - G.told > 10) { G.told = G.sec; safe(() => G.near?.(n, G.sec)); }
    G.at = n === 4 ? G.at + dt : 0;
    if (G.at > .4) { S.signal = null; audio.sfx('good'); setTimeout(() => ui.signal(null), 900); G.done(4); }
  }
  const lastFrog = () => { const T = S.trail; return T.list[T.list.length - 1] || T.from; };
  // 兩點之間有沒有房子或大車擋著：配電箱、花圃、拒馬、長椅都看得過去；只擦過牆角也算看得到
  function sees(a, b) {
    const s = world.scenes.town, l = dist(a, b), n = Math.max(1, Math.ceil(l / .1)); let run = 0;
    for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; run = s.tall(x, z) ? run + l / n : 0; if (run > .6) return false; }
    return true;
  }
  function drawTrail() { const T = S.trail, p = lastFrog(); world.setTrail(T.list, { x: p.x, z: p.z, r: T.max }); }
  const keepTrail = () => { g.flag.trail = S.trail.list.map((p) => ({ ...p })); if (S.chapter) save(S.chapter); drawTrail(); };
  function trailButton() {
    const T = S.trail, p = lastFrog(), d = dist(p, hero), far = d > T.max, wall = !far && !sees(p, hero), near = d < (T.list.length ? 1.2 : 0), full = T.list.length >= 15;
    const text = full ? '太多隻了，先收回幾隻' : (far || wall) && !T.list.length ? '先回到站牌旁邊' : far ? '太遠了，看不到上一隻' : wall ? '被擋住了，看不到上一隻' : near ? '再往前走幾步' : `放一隻（剩 ${T.left}）`;
    ui.action(text, () => layFrog(), { off: full || far || wall || near, sub: T.list.length ? '收回一隻' : null, subCb: takeFrog });
    T.can = !(full || far || wall || near); T.text = text; T.lost = far || wall || (T.lost && d > T.max * .8);
  }
  function layFrog() {
    const T = S.trail; if (!T || !T.can || !free()) return;
    T.can = false; halt();
    // 放在面前，不要踩到；面前沒地方就換旁邊，都不行就退半步
    const from = lastFrog(), at = [[0, .62], [.6, .25], [-.6, .25], [0, -.6]].map(([x, z]) => ({ x: hero.x + x, z: hero.z + z })).find((q) => sc().walk(q.x, q.z) && dist(q, from) <= T.max && (!T.list.length || dist(q, from) > .9) && sees(from, q) && sees(q, hero)) || { x: hero.x, z: hero.z };
    T.list.push({ x: Math.round(at.x * 100) / 100, z: Math.round(at.z * 100) / 100 }); T.left--;
    if (dist(at, hero) < .3) { const q = [[.6, 0], [-.6, 0], [0, -.6]].map(([x, z]) => ({ x: hero.x + x, z: hero.z + z })).find((o) => sc().walk(o.x, o.z)); if (q) hero.path = [q]; } else hero.face = Math.atan2(at.x - hero.x, at.z - hero.z);
    audio.sfx('frog', { pitch: Math.min(12, T.list.length) }); keepTrail(); world.hopFrog(T.list.length - 1);
    const t = T.onLay?.(T.list.length - 1); if (t) ui.toast(t);
    if (arrived()) return finish();
    if (T.left <= 0) guarded(async () => { T.left += Math.max(1, (await T.onEmpty?.()) || 1); });
  }
  const arrived = () => { const T = S.trail, p = lastFrog(); return dist(p, T.to) <= T.max && sees(p, T.to); };
  function finish() { const T = S.trail; S.trail = null; ui.action(null); world.setTrail(T.list, null); T.done(T.list.map((q) => ({ ...q }))); }
  function takeFrog() { const T = S.trail; if (!T || !T.list.length || !free()) return; T.list.pop(); T.left++; audio.sfx('pick'); keepTrail(); }
  // 第一隻是小怡放在站牌下的
  function path7() {
    const s = world.scenes.town.spots, L = Array.isArray(g.flag.trail) ? g.flag.trail.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z)).slice(0, 15) : [];
    return [{ x: s.busStop.x, z: s.busStop.z }, ...(L.length >= 2 ? L : ['kerb', 'storeDoor', 'gapBottom', 'gapTop', 'gateFront'].map((k) => ({ x: s[k].x, z: s[k].z })))];
  }
  // 沒用到的青蛙，小安排在校門口迎接
  const spare7 = () => Array.from({ length: Math.min(6, g.flag.spare | 0) }, (_, i) => ({ x: -17.3 + [-2.75, 2.4, -3.45, 3.1, -3.1, 2.75][i], z: [-7.35, -7.25, -8.15][i >> 1], ry: [.35, -.35][i % 2] }));
  const road = (x, z) => (z > -6.65 && z < -1.55) || (z > 8.95 && z < 13.65) || (Math.abs(x) < 2.35 && z >= -1.55 && z <= 8.95) || (Math.abs(x) < 1.75 && z <= -6.65);
  async function trailWalk(who, { to = 'schoolDoor', helpers = [], start, cut = 2.4 } = {}) {
    const n = actors.get(who); if (!n || n.scene !== 'town') return; start?.();
    S.lock++; halt();
    let help = null;
    try {
      const frogsAt = path7(), nav = navs.town, end = world.scenes.town.spots[to], pts = []; let p = { x: n.x, z: n.z };
      const goal = world.scenes.town.spots.reunion; world.setTrail([...frogsAt.map((f) => { const l = dist(f, goal); return l < 1.15 ? { ...f, x: goal.x - 1.25, z: goal.z + .55 } : f; }), ...spare7()], null);   // 最後一隻不要剛好在兩個人腳下
      // 沿著同一側走，離紙半公尺多，不要踩上去
      const beside7 = (f, i, k) => { const a = frogsAt[i - 1] || f, b = frogsAt[i + 1] || goal, l = dist(a, b) || 1, q = { x: f.x + (b.z - a.z) / l * k, z: f.z - (b.x - a.x) / l * k }; return world.scenes.town.walk(q.x, q.z) && frogsAt.every((o) => dist(o, q) > .68) ? q : null; };
      const sideOf = (k) => frogsAt.filter((f, i) => beside7(f, i, k * .9)).length, sg = sideOf(1) >= sideOf(-1) ? 1 : -1;
      const by = frogsAt.map((f, i) => { for (const k of [.95, .82, .7, -.95, -.82, -.7]) { const q = beside7(f, i, k * sg); if (q) return q; } return f; });
      by.forEach((f, i) => { const way = nav.path(p.x, p.z, f.x, f.z); if (!way.length) return; pts.push(...way.map((q) => ({ x: q.x, z: q.z }))); const e = pts[pts.length - 1]; if (dist(e, f) < 1.6) e.frog = i; p = e; });
      pts.push(...nav.path(p.x, p.z, end.x, end.z).map((q) => ({ x: q.x, z: q.z })));
      let L = 0; p = n; for (const q of pts) { L += dist(p, q); p = q; }
      // 最後兩公尺多，留給她自己跑過去
      while (pts.length > 1 && cut > 0) { const a = pts[pts.length - 2], b = pts[pts.length - 1], l = dist(a, b); if (l <= cut) { cut -= l; if (b.frog != null) a.frog ??= b.frog; pts.pop(); L -= l; } else { b.x -= (b.x - a.x) / l * cut; b.z -= (b.z - a.z) / l * cut; L -= cut; cut = 0; } }
      // 最長、最暗的那一段，有人提著燈站在那裡
      if (helpers[0]) {
        let best = 0, at = null; for (let i = 1; i < frogsAt.length; i++) { const a = frogsAt[i - 1], b = frogsAt[i], l = dist(a, b); if (l > best) { best = l; at = [a, b]; } }
        const w = helpers[0], mx = (at[0].x + at[1].x) / 2, mz = (at[0].z + at[1].z) / 2, a = Math.atan2(at[1].x - at[0].x, at[1].z - at[0].z);
        help = actors.get(w) || make(w); actors.set(w, help); help.lamp = true;
        // 站在路邊，不要站在馬路中間；燈照在路上，不要照在自己頭上
        const seg = pts.map((q, i) => [pts[i - 1] || { x: n.x, z: n.z }, q]), off = (q) => Math.min(...seg.map(([u, v]) => { const l2 = (v.x - u.x) ** 2 + (v.z - u.z) ** 2 || 1, t = clamp(((q.x - u.x) * (v.x - u.x) + (q.z - u.z) * (v.z - u.z)) / l2, 0, 1); return Math.hypot(q.x - u.x - (v.x - u.x) * t, q.z - u.z - (v.z - u.z) * t); }));
        const side = []; for (let R = 1.3; R < 7; R += .5) for (let i = 0; i < 20; i++) { const t = a + Math.PI / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 10, q = { x: mx + Math.sin(t) * R, z: mz + Math.cos(t) * R }; if (world.scenes.town.walk(q.x, q.z) && !road(q.x, q.z) && frogsAt.every((f) => dist(f, q) > .9) && off(q) > 1.15) side.push(q); }
        const spot = side.find((q) => sees(q, { x: mx, z: mz })) || side[0] || nav.reach(n.x, n.z, mx, mz);
        const dx = mx - spot.x, dz = mz - spot.z, l = Math.hypot(dx, dz) || 1, far = clamp(l, 1.3, 2);
        put(help, 'town', spot.x, spot.z, turn(0, Math.atan2(dx, dz), .6)); help.home = { ...spot, ry: help.ry }; help.a.setMood('smile'); help.mood = 'smile'; pose(help, w === 'chen' ? 'wheel' : 'carry'); help.a.snap(); S.handAt = { x: spot.x + dx / l * far, z: spot.z + dz / l * far, ry: 0, level: 1 };
      }
      const base = clamp(L / 15, 2.2, 5); let k = 1, i = 0, gone = 0; const T0 = performance.now();
      // 後面的人停在幾步外，不要擋住他們
      const tail = pts.map((q) => ({ ...q })); let rest = 7.2; while (tail.length > 1 && rest > 0) { const a = tail[tail.length - 2], b = tail[tail.length - 1], l = dist(a, b); if (l <= rest) { rest -= l; tail.pop(); } else { b.x += (a.x - b.x) / l * rest; b.z += (a.z - b.z) / l * rest; rest = 0; } }
      crowd.set('busWalk'); crowd.trail(tail, base * .96);
      n.path = pts.slice(); n.jog = true; S.cine = n; S.keep = true;
      S.skip = () => { if (k > 1 || performance.now() - T0 < 500) return; k = 2.5; crowd.pace(2.5); };
      const marks = pts.filter((q) => q.frog != null);
      while (n.path.length && performance.now() - T0 < 26e3) {
        await sleep(30);
        gone = 1 - n.path.length / pts.length;
        n.speed = base * k * (n.path.length > 2 ? 1 : 1.15);
        while (i < marks.length && !n.path.includes(marks[i])) { const f = marks[i++].frog; world.hopFrog(f); audio.sfx('frog', { pitch: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, i - 1)] }); S.hops = i; }
      }
      if (n.path.length) { const q = pts[pts.length - 1]; n.path = []; n.x = q.x; n.z = q.z; }
      n.home = { x: n.x, z: n.z, ry: n.ry };
    } finally { S.skip = null; S.cine = null; S.handAt = null; S.shot = null; S.keep = false; if (n) n.jog = false; S.lock--; }
  }

  /* ---------------------------------------------------------------- 鏡頭 */
  const cam = { x: 0, z: 0, k: 1, y: .8, snap: true };
  const look = new THREE.Vector3(), V = new THREE.Vector3();
  let vw = 1, vh = 1, ratio = Math.min(2, window.devicePixelRatio || 1);
  function resize() {
    vw = Math.max(1, root.clientWidth || innerWidth); vh = Math.max(1, root.clientHeight || innerHeight);
    renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh; cam.snap = true;
  }
  addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));
  resize();

  function aim(dt) {
    const s = sc(), town = S.cur === 'town', tall = clamp((1.15 - vw / vh) / 0.6, 0, 1), shot = S.cine ? { x: S.cine.x + Math.sin(S.cine.ry) * .9, z: S.cine.z + Math.cos(S.cine.ry) * .9 + .4, k: .78 } : S.shot;   // 直拿時拉遠一點，左右看得比較多
    const talk = !shot && S.lock > 0 && S.talkTo && S.talkTo.scene === S.cur && !S.dark;
    let k = 1 + tall * (town ? 0.24 : 0.02); if (vh < 480) k *= 0.84; if (S.alarm) k *= 1.06; if (talk) k *= town ? 0.86 : 0.84;
    const T = shot?.tall;   // 直拿另外給的取景：k 遠近、up 往北、x 往東
    if (shot) k = (1 + tall * .18) * (shot.k + (T ? (T.k - shot.k) * tall : 0)) * (vh < 480 ? .9 : 1);
    const beds = S.cur === 'home' && S.beds && !shot ? tall * clamp(1 - (Math.abs(hero.x - 1.3) - 1.5) / 1.4, 0, 1) : 0; if (beds) k *= 1 + .12 * beds;
    const R = Math.hypot(s.view.dist, s.view.height) * k, half = Math.tan(s.view.fov * Math.PI / 360) * R * camera.aspect, deep = Math.tan(s.view.fov * Math.PI / 360) * R / (s.view.height / Math.hypot(s.view.dist, s.view.height));
    let x = hero.x, z = hero.z;
    if (S.push) { x += Math.sin(S.push.a) * .8; z += Math.cos(S.push.a) * .8; }
    if (talk) { if (Math.abs(x - S.talkTo.x) > half * 1.3) { x = S.talkTo.x; z = S.talkTo.z; } else { x = (x + S.talkTo.x) / 2; z = z * .5 + S.talkTo.z * .5 + Math.max(0, S.talkTo.z - z) * .3; } }
    if (beds) x += (1.3 - x) * beds * .85;
    if (shot) { x = shot.x + (T ? T.x * tall : 0); z = shot.z - tall * (T ? T.up : shot.up || 0) - (1 - tall) * (shot.north || 0); } else {
      const mx = Math.max(0, s.size.w / 2 - half * (town ? 0.8 : 0.86)); x = clamp(x, -mx, mx);
      if (town) z = clamp(z, -s.size.d / 2 + 6, s.size.d / 2 - (talk ? 3.2 : 6.5)); else z *= talk ? 0.75 : 0.45;
      if (!S.lock) z -= tall * (town ? 1.3 : 0.3) + (S.alarm ? tall * 1.5 : 0);   // 走路時人站低一點，前方看得比較遠
    }
    const words = S.lock && (talk || shot || ui.busy());
    if (words) z += (0.5 + tall * (shot ? .85 : 1.25)) * (town ? 1 : 0.85) * (shot ? .8 : 1);   // 讓出下方對白框
    // 室內：畫面下緣不要露出南牆外一大片空地
    if (!town && !words) z = Math.min(z, Math.max(-s.size.d / 2 + deep * .6, s.size.d / 2 + .8 - deep * .86));
    const e = cam.snap ? 1 : 1 - Math.exp(-dt * (shot ? 3.4 : talk ? 4 : 5.5)); cam.snap = false;
    cam.x += (x - cam.x) * e; cam.z += (z - cam.z) * e; cam.k += (k - cam.k) * e;
    camera.fov = s.view.fov; look.set(cam.x, 0.8, cam.z);
    camera.position.set(cam.x, 0.8 + s.view.height * cam.k, cam.z + s.view.dist * cam.k);
    camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    { const show = !(town && (S.cine || S.shot)); if (S.wire !== show) world.set('wire', S.wire = show); }   // 演出時電線整條收起來，不要斷成點點
    const px = renderer.getPixelRatio() * vh; world.setFoot(px * .04, town ? px * (vh < 480 ? .16 : .24) : 0);
  }
  function screen(x, y, z) { V.set(x, y, z).project(camera); return { x: (V.x + 1) / 2 * vw, y: (1 - V.y) / 2 * vh, in: V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1 }; }

  /* ---------------------------------------------------------------- 點擊 */
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.36, 6), new THREE.MeshBasicMaterial({ color: '#fff3cf', transparent: true, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2; marker.visible = false; marker.renderOrder = 3; scene.add(marker);
  // 目標光圈：貼在地上，會被房子和人擋住
  // 地上的光圈：好幾個目標可以一起亮
  const RM = (o, c = '#ffa42b') => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, opacity: o });
  const discG = new THREE.CircleGeometry(.95, 28), waveG = new THREE.RingGeometry(.86, 1, 32), discM = RM(.42, '#ffc95c'), edgeM = RM(.95), waveM = [RM(.9), RM(.9)];
  const rings = Array.from({ length: 6 }, () => {
    const ring = new THREE.Group(); ring.visible = false; scene.add(ring);
    ring.waves = waveM.map((m) => new THREE.Mesh(waveG, m));
    for (const m of [new THREE.Mesh(discG, discM), new THREE.Mesh(waveG, edgeM), ...ring.waves]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 2; ring.add(m); }
    return ring;
  });
  // 光圈要貼在那個位置最上面的地面：門口平台、台階、地墊都比馬路高，不然整圈會被蓋住
  const down = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), tops = new Map();
  function topAt(w) {
    if (w.key?.startsWith('npc')) return 0;
    const id = `${S.cur}/${w.x.toFixed(1)},${w.z.toFixed(1)}`; if (tops.has(id)) return tops.get(id);
    const solid = []; sc().group.traverseVisible((o) => { if (o.isMesh) solid.push(o); });
    let y = 0; down.far = .4;
    for (const [dx, dz] of [[0, 0], [.5, 0], [-.5, 0], [0, .5], [0, .9], [.8, .4], [-.8, .4]]) { V.set(w.x + dx, .3, w.z + dz); down.set(V, DOWN); for (const q of down.intersectObjects(solid, false)) if (q.point.y < .22) y = Math.max(y, q.point.y); }
    tops.set(id, y); return y;
  }
  function glow(list) {
    const ts = [0, 1].map((i) => (still.matches ? .7 : (S.t * .5 + i * .5) % 1));
    waveM.forEach((m, i) => { m.opacity = Math.sin(ts[i] * Math.PI) * .95; });
    rings.forEach((ring, n) => {
      const w = list[n]; ring.visible = !!w; if (!w) return;
      ring.position.set(w.x, topAt(w) + .03, w.z); ring.scale.setScalar(w.key?.startsWith('door') ? 1.25 : 1);
      ring.waves.forEach((m, i) => { m.scale.setScalar(.3 + ts[i] * .7); m.visible = !(still.matches && i); });
    });
  }
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), P2 = new THREE.Vector2();
  let tags = [];
  const cast = (x, y) => { P2.set(x / vw * 2 - 1, 1 - y / vh * 2); ray.setFromCamera(P2, camera); };
  const floorAt = (x, y) => { cast(x, y); const p = ray.ray.intersectPlane(ground, new THREE.Vector3()); return p && { x: p.x, z: p.z }; };

  // 睡前擺東西：放好的地方，名牌寫出放了什麼。停電以後就要靠自己記得
  const THING = { torch: '手電筒', shoes: '鞋子', bag: '避難包', dino: '恐龍隊長' };
  const WHY = { putDoor: '出門會經過', putSofa: '妳的枕頭旁', putTable: '地鋪邊，下床就到', putWater: '媽媽會來拿水' };   // 擺東西的時候，名牌直接寫那裡的好處
  const laid = (o) => {
    if (S.blackout || !S.put || !WHY[o.id]) return null;
    const its = Object.keys(THING).filter((x) => S.put[x] === o.id), can = canStep(o.id);
    if (its.length) return can ? `${o.label}：${THING[its[0]]}旁還有位子` : `${o.label}：${its.map((x) => THING[x]).join('、')}`;
    return can ? `${o.label}：${WHY[o.id]}` : null;
  };
  function items() {
    const s = sc(), out = [];
    for (const n of actors.values()) if (n.scene === S.cur && !n.gone && CAST[n.id]?.name && S.push?.who !== n.id) out.push({ kind: 'npc', id: n.id, name: CAST[n.id].name, x: n.x, z: n.z, y: n.mode === 'lie' ? .25 : n.a.height * 0.55, top: n.mode === 'lie' ? .45 : seated(n.mode) ? n.a.height * 0.8 : n.a.height, n });
    if (!S.push && !S.trail) for (const c of crowd.list) { const n = c.scene === S.cur && !actors.get(c.id)?.scene && crowd.talker(c.id); if (n) out.push({ kind: 'npc', id: n.id, extra: true, name: '鄰居', x: n.x, z: n.z, y: n.a.height * .55, top: seated(n.mode) ? n.a.height * .8 : n.a.height, n }); }   // 沒有名牌，點了會回一句
    for (const o of s.doors) out.push({ kind: 'door', id: o.id, name: o.label, x: o.object.position.x, z: o.object.position.z, y: Math.min(1.2, o.object.position.y), top: S.cur === 'town' ? (o.id === 'home' ? 2.3 : 1.55) : o.object.position.z > 0 ? 0.15 : 1.9, sign: S.cur === 'town' && o.id !== 'home', tag: o.tag, ref: o });
    for (const o of s.props) if (onProp.has(S.cur + '/' + o.id)) out.push({ kind: 'prop', id: o.id, name: laid(o) || stepName(o.id) || (/^lamp[A-Z]/.test(o.id) && canStep(o.id) ? '把燈送到' : '') + o.label, hot: canStep(o.id), x: o.object.position.x, z: o.object.position.z, y: o.object.position.y, top: o.object.position.y + 0.55, ref: o });
    return out;
  }
  // 沒正事的人剛好站在光圈上：點他就算點那個目標，不要變成閒聊
  function onAim(it) {
    const all = lights(), lit = all.find((q) => !q.key?.startsWith('npc') && !q.key?.startsWith('door') && dist(it, q) < 1.1);
    return !lit || all.some((q) => q.key === 'npc' + it.id) ? null : lit;
  }
  function pick(x, y) {
    const it = pickRaw(x, y); if (it?.kind !== 'npc' || onTalk.has(it.id) || S.push) return it;
    const lit = onAim(it); if (!lit) return it;
    return lit.key ? items().find((i) => i.kind + i.id === lit.key) || it : null;   // 光圈畫在地上的，就是走過去
  }
  function pickRaw(x, y) {
    const aims = new Set(lights().map((q) => q.key)), busy = (id) => onTalk.has(id) || aims.has('npc' + id);
    const list = items().filter((i) => !(S.push && i.kind === 'npc' && !busy(i.id)));   // 推輪椅的時候，路人不擋路
    // 現在要找的人，身體比別人的名牌優先
    let aimed = null, ad = 1;
    for (const it of list) if (it.kind === 'npc' && aims.has('npc' + it.id)) { const a = screen(it.x, 0, it.z), b = screen(it.x, it.top, it.z), h = Math.max(20, a.y - b.y), t = clamp((a.y - y) / h, 0, 1), q = Math.abs(x - (a.x + (b.x - a.x) * t)) / (h * .2 + 6); if (y > b.y - 4 && y < a.y + 4 && q < ad) { ad = q; aimed = it; } }
    if (aimed) return aimed;   // 兩個人站得近時，點在誰身上比較正就是誰
    for (const t of tags) if (Math.abs(x - t.x) < t.w / 2 + 4 && y > t.y - 30 && y < t.y + 4) { const it = list.find((i) => i.kind + i.id === t.key); if (it) return it; }
    // 正好點在身體上：前後重疊時，算站在前面、看得到的那一個
    let front = null;
    for (const it of list) if (it.kind === 'npc' && !follow.includes(it.id) && (!front || it.z > front.z)) { const a = screen(it.x, 0, it.z), b = screen(it.x, it.top, it.z), h = Math.max(20, a.y - b.y), t = clamp((a.y - y) / h, 0, 1); if (Math.hypot(x - (a.x + (b.x - a.x) * t), y - (a.y + (b.y - a.y) * t)) < h * .19) front = it; }
    if (front && list.some((i) => i !== front && i.kind === 'npc' && dist(i, front) < 1.6)) return front;
    let best = null, bd = 1;
    for (const it of list) {
      if (it.kind !== 'npc' || follow.includes(it.id)) continue;
      const a = screen(it.x, 0, it.z), b = screen(it.x, it.top + (it.n.mark?.visible ? .55 : 0), it.z), h = Math.max(20, a.y - b.y);   // 頭上的對話泡泡也算
      const t = clamp((a.y - y) / h, 0, 1), cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
      const d = Math.hypot(x - cx, y - cy) / (h * 0.24 + (busy(it.id) ? 32 : it.extra ? 10 : 24));   // 有話要說的人好按；路人小一點，旁邊的地面還是地面
      if (d < bd) { bd = d; best = it; }
    }
    cast(x, y);
    const objs = list.filter((i) => i.ref), hit = ray.intersectObjects(objs.map((i) => i.ref.object), false)[0], hot = hit && objs.find((i) => i.ref.object === hit.object);
    if (best && bd < (hot && (hot.hot || aims.has(hot.kind + hot.id)) ? .4 : busy(best.id) ? .8 : .62)) return best;   // 手指按得到就算；旁邊剛好是現在要點的東西才收小
    if (hit) return objs.find((i) => i.ref.object === hit.object);
    if (best) return best;
    for (const it of objs) {
      const a = screen(it.x, it.y, it.z), d = Math.hypot(x - a.x, y - a.y) / 40;
      if (d < bd) { bd = d; best = it; }
    }
    if (best) return best;
    // 跟在身邊的人最後才輪到，免得他擋住想點的東西；推輪椅、排青蛙時完全不擋
    if (S.trail || S.push) return null;
    for (const it of list) if (it.kind === 'npc' && follow.includes(it.id)) { const a = screen(it.x, it.y, it.z); if (Math.hypot(x - a.x, y - a.y) < 26) return it; }
    return null;
  }
  const free = () => S.cur && !S.lock && !S.dark && !ui.busy();
  // 對話剛結束的那一下連點，不要變成在地圖上走路或再點一次同一個人
  let busyAt = 0;
  const calmTap = () => free() && performance.now() - busyAt > 250;
  function toGround(x, y, show) {
    const p = floorAt(x, y); if (!p) return;
    const q = walkTo(p.x, p.z);
    if (show) { marker.position.set(q.x, 0.03, q.z); marker.visible = true; marker.userData.t = 0; }
    if (show && !S.push && dist(hero, q) < .45) { const path = hero.path; hero.path = []; if (stand() === false) hero.path = path; else marker.visible = false; }   // 已經站在光圈上，再點腳下也算
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (S.skip && e.isPrimary) return S.skip();
    if (e.button > 0 || !e.isPrimary || !calmTap()) return;
    keys.clear();
    const it = pick(e.clientX, e.clientY);
    audio.sfx('tap');
    if (it) { go(it); const o = it.n || { x: it.x, z: it.z }; marker.position.set(o.x, 0.03, o.z); marker.visible = it.kind === 'npc'; marker.userData.t = 0; hold = null; } else { toGround(e.clientX, e.clientY, true); hold = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: S.t, next: 0 }; }
  });
  canvas.addEventListener('pointermove', (e) => { if (hold && e.isPrimary) { hold.x = e.clientX; hold.y = e.clientY; if (Math.hypot(hold.x - hold.x0, hold.y - hold.y0) > 14) hold.drag = true; } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { hold = null; });
  // 手指點在按鈕旁邊的地面時，瀏覽器會補一個 click 給那顆按鈕：擋掉，走路就只是走路
  canvas.addEventListener('touchend', (e) => { audio.unlock(); if (e.cancelable) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // 兩指或連點把整頁放大，抬頭和喇叭會跑出畫面外、點的位置也會歪：不讓網頁縮放
  for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (S.skip && ['Space', 'Enter'].includes(e.code)) return S.skip();
    if (!free()) return;
    if (KEYS[e.code]) { if (seated(hero.mode)) pose(hero, 'idle'); keys.add(e.code); hero.path = []; intent = null; marker.visible = false; e.preventDefault(); } else if (['Space', 'Enter', 'KeyE'].includes(e.code) && !e.repeat && calmTap() && !(document.activeElement instanceof HTMLButtonElement)) {
      const it = items().filter((i) => !(i.kind === 'npc' && follow.includes(i.id) && !onTalk.has(i.id))).map((i) => [i, dist(hero, i.ref || i)]).filter((p) => p[1] < 2.3).sort((a, b) => a[1] - b[1])[0];
      if (it) { e.preventDefault(); go(it[0]); } else if (S.trail) { e.preventDefault(); layFrog(); } else if (S.action && !S.action.off) { e.preventDefault(); guarded(S.action.fn); }
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); hold = null; });

  /* ---------------------------------------------------------------- 每格更新 */
  function moveHero(dt) {
    let moving = false;
    if (S.push) {
      if (hold && !S.lock && (hold.drag || S.t - hold.at > 0.35) && S.t > hold.next) { hold.next = S.t + 0.14; toGround(hold.x, hold.y, false); marker.visible = false; }
      moving = roll(dt); gait(hero, moving); return;
    }
    if (!S.lock && keys.size) {
      let x = 0, z = 0; for (const k of keys) { x += KEYS[k][0]; z += KEYS[k][1]; }
      const l = Math.hypot(x, z);
      if (l) {
        hero.speed = Math.min(3.9, pace(9)); if (S.alarm) hero.speed = pace(9);
        const s = sc(), d = hero.speed * dt; x = x / l * d; z = z / l * d;
        hero.ry = turn(hero.ry, Math.atan2(x, z), 1 - Math.exp(-dt * 13)); hero.face = null;
        const [ox, oz] = [hero.x, hero.z];
        if (s.walk(hero.x + x, hero.z + z)) { hero.x += x; hero.z += z; } else if (s.walk(hero.x + x, hero.z)) hero.x += x; else if (s.walk(hero.x, hero.z + z)) hero.z += z;
        moving = Math.hypot(hero.x - ox, hero.z - oz) > d * 0.2;
      }
    } else {
      if (hold && !S.lock && (hold.drag || S.t - hold.at > 0.35) && S.t > hold.next) { hold.next = S.t + 0.14; toGround(hold.x, hold.y, false); marker.visible = false; }
      const had = hero.path.length;
      if (had) hero.face = null;
      moving = step(hero, dt);
      if (had && !hero.path.length && !hold) { if (hero.done) { hero.done(); hero.done = null; } arrive(); }
    }
    if (!moving && hero.face != null) hero.ry = turn(hero.ry, hero.face, 1 - Math.exp(-dt * 10));
    if (S.lock) S.went = false; else if (moving) S.went = true; else if (S.went && !hold && !keys.size && free()) { S.went = false; if (!intent) stand(); }
    gait(hero, moving);
    const last = trail[trail.length - 1];
    if (!last || dist(last, hero) > 0.22) { trail.push({ x: hero.x, z: hero.z }); if (trail.length > 60) trail.shift(); }
  }
  // 說話時身體一半朝對方、一半朝鏡頭，臉才看得到
  const half = (a, b) => turn(0, Math.atan2(b.x - a.x, b.z - a.z), .56);
  // 一群人往南北走時左右錯開，從前面看才看得到每張臉
  function apart(p, fi) {
    const i = trail.indexOf(p), a = trail[Math.max(0, i - 3)], b = trail[Math.min(trail.length - 1, i + 3)], dx = Math.abs(b.x - a.x), dz = Math.abs(b.z - a.z); if (dz < dx * 1.2 || dz < .2) return p;
    const s = fi % 2 ? .42 : -.42, x = p.x + s; return sc().walk(x, p.z) && navs.town.clear(p.x, p.z, x, p.z) ? { x, z: p.z } : p;
  }
  const pushing = () => follow.includes('mom') && follow.includes('chen') && actors.get('chen')?.scene === S.cur && actors.get('chen').mode === 'wheel';
  function gapOf(fi) {   // 排成一列；輪椅後面多留一個人推的位置
    let d = 1.05; const p = pushing();
    for (let i = 0; i < fi; i++) if (!(p && follow[i] === 'mom')) d += follow[i] === 'chen' && p ? 1.85 : follow.length > 2 ? 1.08 : .95;
    return d + (p && follow[fi] === 'chen' ? .1 : 0);
  }
  function moveOther(n, dt) {
    const fi = follow.indexOf(n.id), calm = !S.lock, held = S.hugging && (S.lock || S.embrace) && S.hugging.includes(n);
    let moving = false;
    if (S.push?.who === n.id) { const P = S.push; n.x = P.c.x; n.z = P.c.z; n.ry = P.a; return; }
    if (fi >= 0 && n.id === 'mom' && !held && pushing()) {   // 媽媽在輪椅後面推
      const c = actors.get('chen'), x = c.x - Math.sin(c.ry) * .8, z = c.z - Math.cos(c.ry) * .8, d = Math.hypot(x - n.x, z - n.z), k = d > 1.5 ? 1 : 1 - Math.exp(-dt * 14);   // 剛換場、離太遠：直接站到輪椅後面，不要滑過去
      if (n.mode !== 'push') pose(n, 'push'); n.path = []; n.x += (x - n.x) * k; n.z += (z - n.z) * k; n.ry = turn(n.ry, c.ry, k); gait(n, d > .06); return;
    }
    if (n.mode === 'push' && !held) pose(n, 'idle');
    if (held) {
      moving = step(n, dt);
      if (!moving && n.want != null) n.ry = turn(n.ry, n.want, 1 - Math.exp(-dt * 12));
    } else if (fi >= 0 && n.path.length && n.path[0] === n.slow) moving = step(n, dt);
    else if (n.mode === 'prone') n.path = [];
    else if (fi >= 0 && S.cur === 'stair') {
      const q = standAt(n); if (dist(n, q) > .1 && !n.path.length) { n.speed = 1.9; n.path = navs.stair.path(n.x, n.z, q.x, q.z); if (!n.path.length) n.path = [q]; }
      moving = step(n, dt); if (!moving) n.ry = turn(n.ry, half(n, hero), 1 - Math.exp(-dt * 5));
    } else if (fi >= 0) {
      const gap = gapOf(fi), far = dist(n, hero);
      if (far > 9 + fi) join(n);
      else if (far > gap + 0.15) {
        let back = 0, p = null;
        for (let i = trail.length - 1; i > 0; i--) { back += dist(trail[i], trail[i - 1]); if (back >= gap) { p = trail[i - 1]; break; } }
        p ||= far > gap + 0.8 ? hero : null;
        if (p && p !== hero && S.cur === 'town' && follow.length > 2) p = apart(p, fi);
        if (p && dist(n, p) > 0.12) { n.speed = clamp(dist(n, p) * 3.2, 1.6, 5.6); if (n.speed < 2.6 && hero.path.length) n.speed = hero.speed; n.path = navs[S.cur].clear(n.x, n.z, p.x, p.z) ? [{ ...p }] : navs[S.cur].path(n.x, n.z, p.x, p.z); }
      } else n.path = [];
      moving = step(n, dt);
      if (!moving && far < 4 && (S.lock || !hero.path.length)) n.ry = turn(n.ry, Math.atan2(hero.x - n.x, hero.z - n.z), 1 - Math.exp(-dt * 5));
    } else if (n.path.length) {
      moving = step(n, dt);
      if (!n.path.length && n.done) { n.done(); n.done = null; }
    } else if (!seated(n.mode)) {
      const near = dist(n, hero), eye = S.talkTo === n && S.lock ? 1 : near < 3.2 ? 0.55 : 0;
      const to = n.look ?? (eye ? half(n, hero) : n.home ? n.home.ry : n.ry);
      n.ry = turn(n.ry, to, 1 - Math.exp(-dt * (eye === 1 ? 9 : 4)));
      // 待不住的人會在附近晃
      if (calm && S.cur === 'town' && (n.id === 'bro' || n.id === 'kai') && near > 3.4 && !(intent && intent.id === n.id) && !still.matches && (n.rest -= dt) < 0) {
        n.rest = 2.5 + Math.random() * 4;
        const a = Math.random() * 6.283, r = 0.6 + Math.random() * 1.1, x = n.home.x + Math.sin(a) * r, z = n.home.z + Math.cos(a) * r;
        if (sc().walk(x, z) && navs.town.clear(n.x, n.z, x, z)) { n.speed = 1.5; n.path = [{ x, z }]; }
      }
    } else if (S.talkTo === n && S.lock && n.mode === 'crouch') n.ry = turn(n.ry, half(n, hero), 1 - Math.exp(-dt * 6));
    gait(n, moving);
  }

  const textW = (s) => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 16 : 9), 0) + 18;
  let shown = new Set();
  function overlay() {
    const vis = new Set(); tags = [];
    const want = free() ? targetSpot() : null, lit = free() ? lights() : [], litKey = new Set(lit.map((q) => q.key));
    if (free()) {
      // 名牌不可以壓到的地方：小晴、抬頭、靜音鈕
      const h0 = screen(hero.x, 0, hero.z), h1 = screen(hero.x, hero.a.height + .1, hero.z);
      const keep = [...ui.boxes(), { l: h0.x - 22, r: h0.x + 22, t: h1.y, b: h0.y + 2 }];
      const hits = (x, y, w) => keep.some((q) => x + w / 2 > q.l && x - w / 2 < q.r && y > q.t && y - 27 < q.b) || tags.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 + 3 && Math.abs(t.y - y) < 30);
      // 別人的臉也盡量不壓；真的沒位子才放寬
      const faces = [...actors.values()].filter((n) => n !== hero && n.scene === S.cur && !n.gone && n.mode !== 'lie').map((n) => { const a = screen(n.x, n.a.height + .05, n.z), b = screen(n.x, n.a.height * .55, n.z), r = Math.max(6, (b.y - a.y) * .55); return { n, l: a.x - r, r: a.x + r, t: a.y, b: b.y }; });
      const face = (x, y, w, own) => faces.some((q) => q.n !== own && x + w / 2 > q.l && x - w / 2 < q.r && y > q.t && y - 27 < q.b);
      const L = [];
      for (const it of items()) {
        if (it.kind === 'npc' && follow.includes(it.id)) continue;
        const d = dist(hero, it.ref && dim() ? it.ref : it), aimed = litKey.has(it.kind + it.id), first = want?.key === it.kind + it.id;
        if (it.sign || it.extra) continue;   // 這幾棟自己有大招牌，不重複寫
        const lim = dim() ? 1.8 : S.hand && !S.power ? (it.kind === 'prop' ? 4.2 : 5) : it.kind === 'npc' ? 12 : it.kind === 'door' ? (S.alarm ? 0 : S.cur === 'town' ? 8 : 9) : 4.2;
        if (d < lim || aimed) L.push([it, d - (it.kind === 'npc' ? 4 : 0) - (first ? 40 : aimed ? 20 : 0)]);
      }
      L.sort((a, b) => a[1] - b[1]);
      if (S.cur === 'gym' && S.table) L.length = Math.min(3, L.length);   // 長桌邊人很多，只寫最近的幾個
      for (const [it] of L) {
        const lift = it.kind === 'npc' ? (it.n.mark.visible ? (seated(it.n.mode) ? 0.9 : 0.72) : S.table && S.cur === 'gym' ? 0.34 : 0.16) : 0.1, p = it.tag ? screen(...it.tag) : screen(it.x, it.top + lift, it.z), w = textW(it.name);
        if ((it.hot || litKey.has(it.kind + it.id)) && p.x > 10 && p.x < vw - 10) p.x = clamp(p.x, w / 2 + 6, vw - w / 2 - 6);   // 要去的地方靠畫面邊，名牌往內移，不可以不見
        if (p.x < w / 2 || p.x > vw - w / 2 || p.y < 40 || p.y > vh - 6) continue;
        const can = [[0, 0], [0, -20], [w * .5 + 14, 6], [-w * .5 - 14, 6], [0, -40]].map(([a, b]) => [p.x + a, p.y + b]).filter(([x, y]) => x > w / 2 && x < vw - w / 2 && y > 34 && !hits(x, y, w)), at = can.find(([x, y]) => !face(x, y, w, it.n)) || can[0];
        if (!at) continue;
        const key = it.kind + it.id;
        tags.push({ key, x: at[0], y: at[1], w }); vis.add(key); ui.label(key, it.name, at[0], at[1], it.hot);
      }
    }
    for (const k of shown) if (!vis.has(k)) ui.label(k, null);
    shown = vis;
    const w = want; glow(lit);
    if (!w) return ui.pointer(null);
    const p = screen(w.x, 0.05, w.z), top = vw >= 700 ? 36 : S.alarm ? 90 : 120;
    if (p.in && p.y > top && p.y < vh - 14 && p.x > 14 && p.x < vw - 14) return ui.pointer(null);
    const me = S.push ? S.push.c : hero, h = screen(me.x, 0.8, me.z), away = (w.z - me.z) * 0.72;
    ui.pointer({ x: h.x, y: h.y, angle: Math.atan2(away, w.x - me.x), body: bodies(), faces: [...actors.values()].filter((n) => n.scene === S.cur && !n.gone && n.mode !== 'lie').map((n) => boxOf(n, .5)) });
  }
  // 螢幕上的身體範圍；low 只算到多低（.5 就是頭和胸口）
  function boxOf(n, low = 0) { const a = screen(n.x, low * n.a.height, n.z), b = screen(n.x, (seated(n.mode) ? .82 : 1) * n.a.height + .08, n.z), c = screen(n.x + .34, .6, n.z), d = Math.abs(c.x - screen(n.x, .6, n.z).x); return { l: a.x - d, r: a.x + d, t: b.y, b: a.y + 2 }; }
  const bodies = () => [hero, S.push && actors.get(S.push.who)].filter(Boolean).map((n) => boxOf(n));
  const doorOf = (to) => sc().doors.find((d) => d.to === to);
  // 目標沒有指定去哪裡時，也不要讓人站著猜：先指最近能做的事，沒有的話過幾秒指最近有話要說的人
  function guess() {
    if (!S.goal || !S.cur || S.alarm || S.trail || S.push || S.signal) return null;
    if (S.guess && S.t < S.guess.end && S.guess.cur === S.cur) return S.guess.t;
    let t = steps().map(([q]) => ({ scene: S.cur, spot: q.id }));
    if (!t.length && S.t - S.goalAt > 1.5) {
      const open = (n) => n.scene === S.cur || (n.scene && !locks.has(S.cur === 'town' ? n.scene : 'town') && (n.scene === 'town' || world.scenes.town.doors.some((d) => d.to === n.scene && !locks.has(d.to))));
      t = [...onTalk.keys()].filter((w) => { const n = actors.get(w); return n && !n.gone && !follow.includes(w) && open(n); }).map((who) => ({ who }));
    }
    if (!t.length) t = null;
    S.guess = { t, end: S.t + (t ? 2.5 : .5), cur: S.cur };
    return t;
  }
  function place(T) {   // 目標在別的場景時，換成通往那裡的門
    if (!T || !S.cur) return null;
    let id, x, z, key;
    if (T.who) { const n = actors.get(T.who); if (!n || !n.scene) return null; id = n.scene; x = n.x; z = n.z; key = 'npc' + T.who; } else {
      id = T.scene; const p = world.scenes[id].spots[T.spot] || world.scenes[id].props.find((q) => q.id === T.spot), m = /^(home|store|center|school|shelter)Door$/.exec(T.spot);
      if (id === 'town' && m && !locks.has(m[1])) { const d = world.scenes.town.doors.find((q) => q.id === m[1]); x = d.x; z = d.z; key = 'door' + m[1]; } else if (id !== 'town' && T.spot === 'door') { const d = world.scenes[id].doors[0]; x = d.x; z = d.z; key = 'doortown'; } else { x = p.x; z = p.z; const pr = world.scenes[id].props.find((q) => q.id === T.spot); if (pr) key = 'prop' + pr.id; }
    }
    if (id === S.cur) return { x, z, key };
    const d = doorOf(S.cur === 'town' ? id : 'town');
    return d && { x: d.x, z: d.z, key: 'door' + d.id };
  }
  // 可以自己挑順序的目標一起亮；箭頭跟著小晴走，永遠指最近的那一個
  const targets = () => { const T = S.target || guess(); return T ? [].concat(T) : []; };
  function lights() {
    const out = [];
    for (const T of targets()) { const p = place(T), k = p && (p.key || p.x + ',' + p.z); if (p && !(p.key?.startsWith('npc') && follow.includes(p.key.slice(3))) && !out.some((q) => q.k === k)) out.push({ ...p, k }); }
    return out;
  }
  function targetSpot() {
    if (S.trail?.lost && S.cur === 'town') { const p = lastFrog(); return { x: p.x, z: p.z }; }   // 走太遠了：先指回上一隻青蛙
    const L = targets(); if (!S.cur || !L.length) return null;
    if (L.length === 1) return place(L[0]);
    const here = L.filter((T) => (T.who ? actors.get(T.who)?.scene : T.scene) === S.cur), l = g.nearest(here.length ? here : L);   // 同一個場景的先，不然會在門口來回跳
    const k = (T) => T.who || T.scene + '/' + T.spot, old = l.find((T) => k(T) === S.aim), far = (T) => { const p = place(T); return p ? dist(hero, p) : 1e9; };
    const t = old && far(old) < far(l[0]) + .7 ? old : l[0];   // 差不多近的時候不要一直換
    S.aim = k(t); return place(t);
  }

  // 太慢就降解析度；降了沒有變快（例如省電模式鎖 30 fps）就還原，換場景時再試著升回來
  const FULL = ratio, FLOOR = Math.min(1.5, FULL), perf = { n: 0, sum: 0, bad: 0, good: 0, from: null, stop: false, cur: null };
  const setRatio = (r) => { ratio = r; renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false); perf.n = perf.sum = perf.bad = 0; perf.skip = 20; };
  function tune(ms) {
    if (ms > 250 || S.dark) return;
    if (perf.cur !== S.cur) { perf.cur = S.cur; perf.n = perf.sum = perf.bad = 0; perf.skip = 20; if (perf.good >= 2 && ratio < FULL && !perf.from) { perf.good = 0; setRatio(Math.min(FULL, ratio + .25)); } }
    if (perf.skip > 0) { perf.skip--; return; }
    perf.n++; perf.sum += ms;
    if (perf.n < 80) return;
    const avg = perf.sum / perf.n; perf.n = perf.sum = 0; perf.avg = avg;
    if (perf.from) { const f = perf.from; perf.from = null; if (avg > f.avg * .9) { perf.stop = true; setRatio(f.ratio); return; } }
    if (avg < 20) perf.good++; else perf.good = 0;
    if (perf.stop || avg <= 27) { perf.bad = 0; return; }
    if (++perf.bad >= 2 && ratio > FLOOR) { perf.from = { avg, ratio }; setRatio(Math.max(FLOOR, ratio - .25)); }
  }

  let last = 0, raf = 0, bad = 0;
  function frame(now) {
    if (S.dead) return;
    raf = requestAnimationFrame(frame);
    try { draw(now); bad = 0; } catch (e) { if (++bad === 1) console.error(e); if (bad > 30) crash(e); }   // 偶爾一格不算，一直畫不出來才停
  }
  // 立繪每格畫一小段。同一個場景的人先畫，離小晴近的更先
  let near6 = '';
  function sketch() {
    if (!S.ready) return;
    if (S.cur && !(S.tick = (S.tick || 0) + 1 & 63)) {
      const here = [...actors.values()].filter((n) => CAST[n.id] && n.scene === S.cur && !n.gone).sort((a, b) => dist(a, hero) - dist(b, hero)).slice(0, 6).map((n) => n.id), key = here.join();
      if (key !== near6) { near6 = key; for (const m of ['surprise', 'worry', 'smile', 'calm']) for (const id of [...here].reverse()) ui.preload(id, m, true); }
    }
    ui.work(!S.cur || S.dark ? 8 : S.lock ? 5 : 3);
  }
  function draw(now) {
    const ms = now - last; last = now;
    sketch();
    if (!S.cur) return;
    const dt = Math.min(0.1, ms / 1000); S.t += dt;
    tune(ms);
    if (!free()) busyAt = now;
    moveHero(dt);
    if (S.lock && S.talkTo && S.talkTo !== hero && S.talkTo.scene === S.cur && !hero.path.length && !seated(hero.mode) && hero.mode !== 'hug') hero.ry = turn(hero.ry, half(hero, S.talkTo), 1 - Math.exp(-dt * 9));
    if (S.hugging) { if (!S.lock && !S.embrace) S.hugging = null; else if (S.hugging.includes(hero) && !hero.path.length && hero.want != null) hero.ry = turn(hero.ry, hero.want, 1 - Math.exp(-dt * 12)); }
    hero.a.update(dt, S.t); sync(hero, dt);
    for (const n of [...actors.values()]) {
      if (n.scene !== S.cur) { if (n.mark) n.mark.visible = false; continue; }
      moveOther(n, dt); n.a.update(dt, S.t); sync(n, dt);
      if (!n.scene) continue;
      n.mark.visible = !S.lock && !n.gone && n.pop === 1 && onTalk.has(n.id) && !withMe(n.id);
      if (n.mark.visible) { n.mark.position.set(n.x, (seated(n.mode) ? n.a.height * 0.72 + 0.27 : n.a.height) + 0.2 + (still.matches ? 0 : Math.sin(S.t * 3 + n.x) * 0.045), n.z); n.mark.scale.setScalar(1.15); }
    }
    if (marker.visible) { const t = marker.userData.t += dt; marker.scale.setScalar(1 + Math.sin(Math.min(1, t * 3) * Math.PI) * 0.5); marker.rotation.z = t * 0.8; marker.material.opacity = clamp(1.25 - t * 0.5, 0.35, 0.95); if (!hero.path.length && t > 0.3) marker.visible = false; }
    if (S.alarm && !S.lock) {
      S.alarm.left -= dt; ui.timer(Math.max(0, S.alarm.left), S.alarm.total);
      if (S.alarm.left <= 10) ui.hurry(1 - S.alarm.left / 10);
      const h = S.alarm.hint;
      if (S.alarm.left <= 0) endAlarm('timeout');
      else if (h && S.alarm.total - S.alarm.left >= h.at) { S.alarm.hint = null; guarded(h.fn); }
    }
    if (free() && nears.size) for (const [key, w] of nears) {
      const n = typeof w.at === 'string' ? actors.get(w.at) : null, p = n || (w.at.scene === S.cur && sc().spots[w.at.spot]);
      if (!p || (n && (n.scene !== S.cur || n.gone)) || dist(hero, p) > w.r) continue;
      nears.delete(key); if (n) { S.talkTo = n; n.path = []; }
      const it = intent, to = hero.path[hero.path.length - 1];   // 被叫住，講完繼續走原本的路
      guarded(w.fn).then((v) => { if (v === false || !free() || S.cur == null || (it && it.kind === 'npc' && it.id === w.at)) return; if (it) go(it); else if (to) walkTo(to.x, to.z); });
      break;
    }
    seek(dt);
    if (S.trail && free() && S.cur === 'town') trailButton(); else if (S.action && free()) ui.action(S.action.text, () => guarded(S.action.fn), S.action); else ui.action(null);
    crowd.update(dt, S.t, S.cur);
    { const h = S.handAt; if (h) world.setHand(h.x, h.z, h.ry, h.level); else world.setHand(hero.x, hero.z, hero.ry, S.hand); } world.setFocus(S.cine || hero, S.shot || S.cine ? 2.6 : S.push ? 2 : 1.55); world.update(dt, S.t);
    aim(dt); overlay();
    renderer.render(scene, camera);
    beats.render(renderer, vw, vh, dt, vh < 480 ? 104 : 168, vh < 480 ? 6 : 66, still.matches);
  }
  const wake = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', wake);

  /* ---------------------------------------------------------------- 開始 */
  // 標題出現後才做重的事：摺小鎮、先畫好常用立繪
  async function build() {
    await sleep(60);
    world = createWorld(THREE, { lazy: true });
    await world.load(() => sleep(16));
    for (const [id, s] of Object.entries(world.scenes)) { s.group.visible = false; scene.add(s.group); addNav(id); void navs[id]; await sleep(0); }
    world.onWalk = (id) => { stale.add(id); if (id === S.cur && hero) halt(); };
    hero = make('qing');
    crowd = createCrowd({ world, navs, make, put, drop, step, gait, sync, held: () => S.lock > 0, lead: () => ({ hero, trail, extra: follow.length }) });
    await sleep(0);
    // 封面後面先把每個場景真的畫一次。只編譯不夠：顯示卡到第一次畫才備料，那一兩秒會卡在章節卡上
    const gl = renderer.getContext();
    for (const s of Object.values(world.scenes)) {
      s.group.visible = true; camera.position.set(0, 12, 14); camera.lookAt(0, 0, 0);
      try {
        renderer.render(scene, camera);
        const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
        for (let i = 0; f && i < 120; i++) { await sleep(25); const r = gl.clientWaitSync(f, 0, 0); if (r !== gl.TIMEOUT_EXPIRED) break; }
        gl.deleteSync(f);
      } catch { /* 之後照常畫 */ }
      s.group.visible = false; await sleep(0);
    }
    try { beats.warm(renderer); } catch (e) { console.error(e); }
    renderer.clear();
    S.ready = true;
  }
  {   // 立繪排隊，每格畫一小段
    for (const m of ['calm', 'smile', 'worry', 'surprise']) for (const id of ['qing', 'mom', 'dad', 'bro', 'chen', 'yi', 'lin', 'guard', 'wu', 'kai', 'an', 'teacher', 'ama', 'sea']) ui.preload(id, m);
  }

  async function main() {
    const ready = build();
    wake();
    audio.music('title');
    for (;;) {
      const o = load(), lost = !o && !!store.get(KEY); if (o?.id === 'end' && !load(END)) store.set(END, store.get(KEY));
      const end = load(END), kept = readDays(), days = Object.keys(kept), pickd = await ui.title({ hasSave: !!o, ended: o?.id === 'end', record: !!end && o?.id !== 'end', ready, days, lost });
      S.over = false; S.review = pickd === 'record'; S.chapter = null;
      await ready;
      for (const n of actors.values()) if (n.scene) drop(n);
      follow.length = 0; crowd.set(null); ui.hurry(null); world.setAlarm(false); for (const m of [onTalk, idle, onProp, stepOn, onEnter, locks, pending, nears]) m.clear();
      fired.clear(); notes.length = 0; S.alarm = null; g.signal(null); g.siren(null); g.doorTo('school', null); g.action(null);
      Object.assign(S, { push: null, trail: null, hand: 0, handAt: null, blackout: false, carry: false, cart: false, put: null }); hero.a.setCart(false); world.setTrail([], null); pose(hero, 'idle');
      let from = 'p0';
      for (const k of Object.keys(g.flag)) delete g.flag[k];
      if (pickd === 'continue' && o) { from = o.id; Object.assign(g.flag, o.flag); Object.assign(g.res, o.res); }
      if (S.review && end) { from = 'end'; Object.assign(g.flag, end.flag); Object.assign(g.res, end.res); }
      if (pickd?.day && kept[pickd.day]) { from = pickd.day; Object.assign(g.flag, kept[from].flag); Object.assign(g.res, kept[from].res); }
      S.run = { from, day: pickd?.day };
      try { await play(g, from); } catch (e) { crash(e); return; }
      S.run = null;
      crowd.set(null);
      S.cur = null; S.dark = false; ui.fade(false);
      audio.music('title');
    }
  }
  main().catch(crash);

  // 給自動測試看的唯讀資訊，不影響遊戲。網址帶 #debug 才有
  if (location.hash !== '#debug') return;
  window.__game = {
    get state() {
      return { ready: !!S.ready, scene: S.cur, lock: S.lock, free: !!free(), dark: S.dark, chapter: S.chapter, goal: S.goal, target: S.target, phase: S.phase, power: S.power, alarm: S.alarm && S.alarm.left, over: S.over, beat: S.beat || null, hug: !!(S.hugging && S.lock && S.hugging.every((n) => n.mode === 'hug' || n.mode === 'kneel')),
        hero: hero && { x: hero.x, z: hero.z, moving: hero.path.length > 0 || !!S.push?.to },
        cart: !!S.cart, push: S.push ? S.push.who : null, chair: S.push && { ...S.push.c }, bars: S.signal ? S.signal.bars : null, hand: S.hand, action: S.trail && free() ? { text: S.trail.text, can: !!S.trail.can } : null, trail: S.trail && { n: S.trail.list.length, left: S.trail.left, last: { x: lastFrog().x, z: lastFrog().z }, max: S.trail.max }, put: S.put && { ...S.put }, cine: !!S.cine, hops: S.hops || 0, res: { ...g.res }, flag: { ...g.flag }, follow: [...follow], fps: perf.avg ? 1000 / perf.avg : null, ratio, tune: audio.tune, ducked };
    },
    get items() { return S.cur ? items().map((i) => { const s = screen(i.x, i.y, i.z); return { kind: i.kind, id: i.id, name: i.name, x: i.x, z: i.z, wx: i.ref ? i.ref.x : i.x, wz: i.ref ? i.ref.z : i.z, sx: s.x, sy: s.y, onscreen: s.in, dist: dist(hero, i), mode: i.n?.mode, story: i.kind === 'npc' && onTalk.has(i.id), locked: i.kind === 'door' && locks.has(i.ref.to) }; }) : []; },
    get lights() { return S.cur && free() ? lights().map((q) => q.key || `spot${q.x},${q.z}`) : []; },
    top(x, z) { return topAt({ x, z }); },
    // 每個有話要說的人：身體範圍內，實際點下去會點到他的比例
    get reach() { return S.cur && free() ? items().filter((i) => i.kind === 'npc' && (onTalk.has(i.id) || (!S.push && (idle.has(i.id) || i.extra) && !onAim(i))) && !follow.includes(i.id)).map((i) => { const b = boxOf(i.n); let n = 0, me = 0; const by = {}; for (let u = 0; u < 5; u++) for (let v = 0; v < 7; v++) { const x = b.l + (b.r - b.l) * (.2 + u * .15), y = b.t + (b.b - b.t) * (.08 + v * .14); if (x < 0 || y < 0 || x > vw || y > vh) continue; n++; const h = pick(x, y), k = h && h.kind + h.id; if (k === 'npc' + i.id) me++; else by[k] = (by[k] || 0) + 1; } return { id: i.id, n, rate: n ? me / n : 1, by }; }) : []; },
    get pointsTo() { const t = S.cur && targetSpot(); return t ? t.key || `spot${t.x},${t.z}` : null; },
    get bodies() { return S.cur ? bodies() : []; },
    hit(x, y) { const it = pick(x, y); return it && it.kind + it.id; },
    at(x, z) { const { x: sx, y: sy, in: on } = screen(x, 0, z); return { sx, sy, on }; },
    route(x, z) { const P = S.push && S.cur === 'town', from = P ? S.push.c : hero, net = P ? wheelNet() : navs[S.cur]; return net.path(from.x, from.z, x, z).map((p) => ({ ...p, ...(({ x: sx, y: sy, in: on }) => ({ sx, sy, on }))(screen(p.x, 0, p.z)) })); },
  };
}

start();
