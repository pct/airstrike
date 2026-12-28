// 沒有名字的鎮民：讓街上看起來真的有人在過日子。站著不動、又不忙的時候（下面 CHAT 有寫的），點了會回一句話。
// [誰, 場景, x, z, 面向, 姿勢, 路線?, 晚幾秒出發?, 其他?]；路線走完就進門不見。
// 其他：speed 走多快、stay 走完留在原地、free 演出中也照走、mood 表情
const PI = Math.PI, SHELTER = [[17.9, -6.6], [18.2, -8.3]];

// 排隊的位子，從最前面排到最後面（面向前一個人）
const Q = [[-2.0, .5, 2.6], [-1.1, .7, -PI / 2], [-.2, .7, -PI / 2], [.7, .7, -PI / 2], [.9, 1.6, PI + .2], [0, 1.7, PI / 2], [-.9, 1.7, PI / 2]];
const LINE = ['x3', 'x7', 'x1', 'x4', 'x8', 'x2'], hold = (id) => (id === 'x2' ? 'carry' : 'idle');   // x2 抱著小小孩
const line = (ids) => ids.map((id, i) => [id, 'center', ...Q[i], hold(id)]);
const EXIT = [[0, 3.4]];
// 圍著空紙箱的七個人：每個人都看著下一個人，剛好一圈；南邊留一個缺口給小晴
const RING = ['x1', 'x4', 'x3', 'x7', 'x8', 'x9', 'x2'].map((id, i) => { const a = (25.7 + i * 51.4) * PI / 180, b = a + 51.4 * PI / 180, r = 1.3, at = (t) => [3.2 + Math.sin(t) * r, 4.0 + Math.cos(t) * r], [x, z] = at(a), [u, v] = at(b); return [id, 'town', x, z, Math.atan2(u - x, v - z), hold(id)]; });
// 走去國小：從家門口、陳奶奶家前面、小路，一路到校門口
const WAY = [[-3.9, -4.1], [-2.95, .2], [-3.0, 6.7], [-7.6, 7.9], [-11.9, 6.9], [-11.9, -.9]];
const march = [['x2', -4.6, -6.0, -20.3, -6.9], ['x3', -3.7, -6.2, -20.9, -6.0], ['x5', -3.0, -5.9, -14.2, -5.9], ['x4', -2.6, -6.6, -13.8, -6.8], ['x7', -1.9, -5.8, -21.5, -6.8], ['x6', -1.3, -6.5, -13.1, -6.2], ['x8', -.7, -5.9, -20.2, -5.6]]
  .map(([id, x, z, u, v], i) => [id, 'town', x, z, -PI / 2, hold(id), [...WAY.map(([a, b], k) => [a + (i % 2 ? .28 : -.1) * (k % 2 ? 1 : -1), b]), [u, v]], .5 + i * 1.1, { speed: 1.3, stay: true, end: PI * .15 }]);
// 車門前留給小怡的爸爸：其他人往車頭那一側站
const offBus = [['x4', 9.5, 14.0, -.5], ['x8', 10.4, 13.95, .5], ['x7', 11.25, 14.25, -.4], ['x3', 9.95, 14.85, .3], ['x9', 10.85, 15.0, -.3]].map(([id, x, z, ry]) => [id, 'town', x, z, ry, 'idle']);
// 館裡過夜的人：兩條小墊子
const SLEEP = [['x7', 3.525, 3.65], ['x3', 4.075, 3.75], ['x5', 4.625, 3.65], ['x4', 5.175, 3.75], ['x8', 1.075, 1.45], ['x9', 1.625, 1.55]];

const BENCH = [null, 0, { stool: false, mood: 'smile' }];   // 坐長凳，兩兩側過身來說話
export const CROWD = {
  dusk: [['x1', 'town', 11.9, 9.4, -.6, 'idle'], ['x7', 'town', 10.6, 9.0, 1.2, 'idle'], ['x4', 'town', -14.4, 9.6, .3, 'idle'], ['x5', 'town', 6.4, 5.4, .8, 'idle']],
  phones: [['x9', 'town', -1.35, -11.75, .7, 'idle', null, 0, { home: true }], ['x5', 'town', -.75, -11.3, -.6, 'idle', null, 0, { home: true }], ['x3', 'town', .4, 9.3, .9, 'phone'], ['x2', 'town', 5.9, 9.4, -.7, 'phone'], ['x8', 'town', 1.2, 5.2, 1.9, 'phone'], ['x4', 'town', -3.6, -6.4, .5, 'phone'], ['x7', 'town', 11.4, 9.2, -.5, 'phone'], ['x6', 'town', 10.2, 5.6, -.4, 'phone'], ['x1', 'store', .2, .6, PI * .8, 'idle']],
  calmed: [['x9', 'town', -1.35, -11.75, .7, 'idle', null, 0, { home: true }], ['x5', 'town', -.75, -11.3, -.6, 'idle', null, 0, { home: true }], ['x1', 'town', 11.9, 9.4, -.6, 'idle'], ['x7', 'town', 10.6, 9.0, 1.2, 'idle'], ['x4', 'town', -14.4, 9.6, .3, 'idle']],
  aid: [['x1', 'center', -.6, .75, PI, 'idle'], ['x2', 'center', -.1, 1.75, PI, 'idle'], ['x8', 'town', 13.0, 10.0, 1.2, 'idle'], ['x6', 'town', 6.6, 5.4, .5, 'idle'], ['x7', 'town', 11.4, 9.2, -.5, 'idle']],
  evac: [['x3', 'town', .6, 9.4, 1, 'idle', SHELTER, .1], ['x5', 'town', .1, 8.7, 1, 'idle', SHELTER, .25], ['x2', 'town', 7.2, 8.6, 1, 'idle', SHELTER, .5], ['x6', 'town', 7.9, 9.2, 1, 'idle', SHELTER, .7], ['x7', 'town', 10.6, 6.2, 1, 'idle', SHELTER, 1.4], ['x8', 'town', -5.2, 9.2, 1, 'idle', SHELTER, .2]],
  shelter: [['x3', 'shelter', -4.15, -2.05, .9, 'cover'], ['x5', 'shelter', -3.75, -1.15, .5, 'crouch'], ['x2', 'shelter', 4.55, -.75, -1, 'crouch'], ['x7', 'shelter', 2.35, 1.75, -2.4, 'sit'], ['x8', 'shelter', 4.3, 1.75, -1.6, 'cover']],
  school: [['x5', 'school', -.55, -2.75, .1, 'crouch'], ['x6', 'school', -2.6, -.9, .8, 'crouch'], ['x2', 'school', 2.6, -2.6, -.4, 'crouch']],
  after: [['x3', 'town', 14.4, -5.4, -.5, 'idle'], ['x5', 'town', 13.7, -5.0, .4, 'idle'], ['x2', 'town', 10.7, 8.9, .3, 'idle'], ['x8', 'town', -4.6, 9.0, .6, 'idle']],

  // 第四天：配售站。隊伍一次少一個人，其他人往前走一格
  queue: line(LINE), queue2: line(LINE.slice(1)), queue3: line(LINE.slice(2)),
  queueRun: LINE.map((id, i) => [id, 'center', ...Q[i], hold(id), ...(i % 2 ? [] : [EXIT, .1 + i * .22, { speed: 3.4, free: true }])]),
  queueStay: ['x7', 'x4', 'x2'].map((id, i) => [id, 'center', ...Q[i], hold(id)]),
  queueEnd: line(['x7', 'x4', 'x3', 'x1', 'x8', 'x2']),
  pigeon: RING,
  // 第五天：三個人舉著手機；車隊另一頭有兩個人抱著紙箱走進巷子
  photo: [['x3', 'town', 3.3, 5.0, PI, 'phone'], ['x4', 'town', -2.95, 2.8, PI, 'phone'], ['x8', 'town', 5.4, 14.3, PI, 'phone'], ['s1', 'town', -.75, -7.3, PI, 'carry', [[-.6, -12.6]], .6, { speed: .95, free: true }], ['s2', 'town', .55, -6.9, PI, 'carry', [[.35, -12.2]], 1.5, { speed: .95, free: true }]],
  // 第六天
  march,
  gym: [['x7', 'gym', 3.525, 3.65, .2, 'crouch'], ['x3', 'gym', 5.15, 3.7, -.5, 'crouch'], ['x5', 'gym', 4.35, 3.5, -.1, 'crouch'], ['x4', 'gym', 2.75, -.35, -.5, 'idle'], ['x8', 'gym', 1.075, 1.4, .3, 'crouch'], ['x9', 'gym', 1.63, 1.5, -.3, 'crouch'], ['x2', 'gym', 3.35, -3.4, -.4, 'carry'], ['x6', 'gym', .2, -.5, .9, 'idle']],
  gymNight: SLEEP.map(([id, x, z]) => [id, 'gym', x, z, 0, 'lie']),
  // 第七天
  fold: [['x5', 'gym', -2.2, 2.6, PI / 2 - .2, 'idle'], ['x6', 'gym', -2.2, 3.4, PI / 2 + .3, 'idle'], ['x4', 'gym', -1.65, 2.2, .4, 'idle'], ['x3', 'gym', -.85, 2.15, -.3, 'idle'], ['x9', 'gym', -2.95, 3.4, PI / 2, 'idle']],
  busOff: offBus, busWalk: offBus,
  feast: [['x7', 'gym', -2.45, 1.86, PI - .62, 'seat', ...BENCH], ['x4', 'gym', -1.2, 1.86, PI + .62, 'seat', ...BENCH], ['x3', 'gym', 1.2, 1.86, PI - .62, 'seat', ...BENCH], ['x8', 'gym', 2.45, 1.86, PI + .62, 'seat', ...BENCH], ['x2', 'gym', 5.0, 1.9, -PI / 2 + .3, 'carry', null, 0, { mood: 'smile' }]],
};
// 第一天：公告貼好，鄰居走過來讀。[誰, 站哪裡 x, z, 不在街上時從哪個門出來]；面向各自那張公告
const READERS = {
  1: { at: [1.6, -17.5], who: [['x9', .3, -16.3, [-1.3, -12.2]], ['x5', .75, -15.6, [-1.3, -11.6]]] },
  2: { at: [-4.1, -9.45], who: [['x4', -2.3, -8.75, [-7.2, -7.3]], ['x6', -2.55, -7.85, [-7.2, -7.0]]] },
  3: { at: [2.7, 1.45], who: [['x8', 1.55, 2.4, [-5.9, 7.5]], ['x3', 2.15, 3.15, [-5.9, 7.9]], ['x2', 4.05, 2.75, [3.3, 9.2]]] },
};
// 點了會說的話：[哪一組][誰]
export const CHAT = {
  aid: { x8: '「我來問水什麼時候到。里長說，牌子上都寫了。」', x6: '「我在等我媽媽。她在裡面排隊。」', x7: '「東西不用多，夠用就好。」' },
  after: { x3: '「剛剛跑得有點喘。還好知道要往哪裡跑。」', x5: '「我有用手抱住頭喔！」', x2: '「寶寶睡著了。小聲一點喔。」', x8: '「家裡都還好。等一下再去看看隔壁。」' },
  gym: { x7: '「墊子比我家的床還硬。可是人多，心安。」', x3: '「鞋子放在枕頭邊，半夜要起來才找得到。」', x5: '「我第一次睡在學校！」', x4: '「我在看公告。明天幾點有熱水，上面有寫。」', x8: '「我們兩家湊一張墊子，剛剛好。」', x9: '「被子不夠的話，跟我說一聲。」', x2: '「這裡離門遠一點，寶寶比較不會吵醒。」', x6: '「籃球架比我高好多好多。」' },
  fold: { x5: '「我摺的會往旁邊跳。」', x6: '「借我看一下，腳是怎麼摺的？」', x4: '「邊邊要對齊，牠才站得穩。」', x3: '「我的手太大了，摺不出小腳。」', x9: '「大家一起摺，一下子就好了。」' },
  feast: { x7: '「好久沒有跟這麼多人一起吃飯了。」', x4: '「湯給妳留了一碗，等一下來坐。」', x3: '「那鍋湯我也有幫忙。我負責端。」', x8: '「住了十年，今天才知道隔壁姓什麼。」', x2: '「寶寶今天第一次吃到麵條，吃得滿臉都是。」' },
};
const RUN = 3.7, LINEUP = /^queue/;

export function createCrowd({ world, navs, make, put, drop, step, gait, sync, held, lead }) {
  const all = new Map(); let on = [], t0 = 0, tf = 0, was = '';
  const start = (n, path, speed) => {
    n.path = []; let p = n;
    for (const [x, z] of path) { const s = navs[n.scene].path(p.x, p.z, x, z); n.path.push(...(s.length ? s : [{ x, z }])); if (!world.scenes[n.scene].walk(x, z)) n.path.push({ x, z }); p = { x, z }; }
    n.speed = speed;
  };
  const face = (n, to, dt) => { const d = Math.atan2(Math.sin(to - n.ry), Math.cos(to - n.ry)); if (Math.abs(d) < .02) { n.ry = to; n.want = null; } else n.ry += d * (1 - Math.exp(-dt * 8)); };
  return {
    set(name) {
      // 排隊換人時，留下來的人用走的往前補位，不要瞬間移動
      const list = CROWD[name] || [], slide = LINEUP.test(name || '') && LINEUP.test(was), stay = new Map(slide ? on.filter((n) => n.scene && !n.gone && !n.leaving).map((n) => [n.id, n]) : []);
      for (const n of on) if (n.scene && !(stay.has(n.id) && list.some((c) => c[0] === n.id))) drop(n);
      on = []; t0 = tf = 0; was = name || '';
      for (const [id, scene, x, z, ry, mode, path, late, opt] of list) {
        const keep = stay.get(id);
        if (!all.has(id)) all.set(id, make(id, false));
        const n = all.get(id);
        if (keep) { n.mode = mode; n.leaving = false; n.want = ry; if (Math.hypot(n.x - x, n.z - z) > .05) { n.path = [{ x, z }]; n.speed = 1.6; } else n.path = []; }
        else { put(n, scene, x, z, ry); n.mode = mode; n.want = null; n.leaving = false; n.a.setMode(mode, { stool: opt?.stool !== false }); n.a.snap?.(); n.pop = slide ? 0 : 1; }
        n.stool = opt?.stool !== false; n.a.setMood(opt?.mood || 'calm'); n.chat = CHAT[name]?.[id] || null; n.free = !!opt?.free; n.tail = null; n.reads = !!opt?.home; n.go = path ? { path, late: late || 0, ...opt } : null; on.push(n);
      }
    },
    readers(i, now) {
      const { at: [u, v], who } = READERS[i];
      for (const [id, x, z, door] of who) {
        if (!all.has(id)) all.set(id, make(id, false));
        const n = all.get(id), ry = Math.atan2(u - x, v - z), near = on.includes(n) && n.scene === 'town' && !n.gone && Math.hypot(n.x - x, n.z - z) < 12;
        if (!near) { if (on.includes(n) && n.scene) drop(n); const [a, b] = now ? [x, z] : door; put(n, 'town', a, b, ry); n.pop = now ? 1 : 0; n.stool = true; n.free = false; if (!on.includes(n)) on.push(n); }
        n.mode = 'idle'; n.a.setMode('idle'); n.a.setMood('calm'); n.go = null; n.tail = null; n.leaving = false; n.reads = true; n.want = ry; n.path = [];
        if (now) { if (near) put(n, 'town', x, z, ry); n.a.snap?.(); } else start(n, [[x, z]], 2.6);
      }
    },
    // 收起手機，三三兩兩散開；巷子裡的母子和在讀公告的人留下來
    scatter() { for (const n of on) n.chat = null; for (const n of on) if (n.scene === 'town' && !n.free && !n.reads) { n.tail = null; n.path = []; n.mode = 'idle'; n.a.setMode('idle'); n.go = { path: [n.x > 3 ? [16.5, 10.2] : [-14.5, 10.2]], late: .4 + Math.random() * 2, slow: true }; } t0 = 0; },
    // 放下手機，跟在小晴後面一起往回走
    tag(id) { const n = on.find((p) => p.id === id && p.scene && !p.gone); if (!n || n.tail != null) return; n.mode = 'idle'; n.a.setMode('idle'); n.a.setMood('smile'); n.go = null; n.path = []; n.tail = on.filter((p) => p.tail != null).length; },
    // 大家排成一列沿路走，前後間隔 1.2 公尺；points 是 [{x,z}]，走完留在終點附近
    trail(points, speed = 1.7) {
      for (const n of on) n.chat = null;
      const list = on.filter((n) => n.scene && !n.gone), pts = points.map((p) => (Array.isArray(p) ? p : [p.x, p.z])); if (!pts.length) return;
      const [ex, ez] = pts[pts.length - 1]; tf = 0;
      list.forEach((n, i) => { n.go = { path: [...pts.slice(0, -1), [ex + ((i % 3) - 1) * .75, ez + .7 + Math.floor(i / 3) * .75]], late: (i + 1.6) * 1.2 / speed, speed, free: true, stay: true }; n.path = []; n.leaving = false; });
    },
    // 額外：整隊改變快慢（跳過演出時用）
    pace(k) { for (const n of on) { if (n.path.length) n.speed *= k; if (n.go) { n.go.speed = (n.go.speed || 1.7) * k; n.go.late = tf + (n.go.late - tf) / k; } } },
    bodies: (scene) => on.filter((n) => n.scene === scene && !n.path.length && !n.gone && n.tail == null).map((n) => ({ x: n.x, z: n.z, r: .6 })),
    update(dt, t, cur) {
      if (!held()) t0 += dt;   // 警報演出還在講話時先不要跑
      tf += dt;
      for (const n of on) {
        if (!n.scene) continue;
        if (n.go && (n.go.free ? tf : t0) > n.go.late) { const g = n.go; start(n, g.path, g.speed || (g.slow ? 1.7 : RUN)); n.go = null; n.leaving = !g.stay; if (g.end != null) n.want = g.end; }
        if (n.tail != null) { // 一個接一個，走在小晴走過的路上
          const { hero, trail, extra } = lead(), gap = 1.15 + (extra + n.tail) * .95; let back = 0, p = null;
          if (Math.hypot(n.x - hero.x, n.z - hero.z) > gap + .2) { for (let i = trail.length - 1; i > 0; i--) { back += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].z - trail[i - 1].z); if (back >= gap) { p = trail[i - 1]; break; } } p ||= trail[0]; } else n.path = [];
          if (p && (!n.path.length || Math.hypot(n.path[n.path.length - 1].x - p.x, n.path[n.path.length - 1].z - p.z) > .5)) { const l = Math.hypot(p.x - n.x, p.z - n.z); if (l > .2) { n.path = navs[n.scene].path(n.x, n.z, p.x, p.z); n.speed = Math.max(1.6, Math.min(4.6, l * 1.6)); } }
          if (!n.path.length) n.want = Math.atan2(hero.x - n.x, hero.z - n.z) * .55;
        }
        const moving = step(n, dt); if (n.leaving && !n.path.length) { n.leaving = false; n.gone = true; }
        if (!moving && n.want != null) face(n, n.want, dt);
        gait(n, moving); if (n.scene === cur) n.a.update(dt, t); sync(n, dt);
      }
    },
    get list() { return on; },
    talker: (id) => on.find((n) => n.id === id && n.chat && n.scene && !n.gone && !n.path.length && n.tail == null && !n.go),
  };
}
