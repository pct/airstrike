// 「空襲過後」劇本：序章、第一天、第二天，以及共用的 kit。第三天到結局在 story2.js。
// 只使用約定好的 g API，不碰 DOM、不碰 three。
//
// 寫法約定
//   cut(fn)   主線演出。會先等玩家正在進行的對話結束，演出期間其他觸發一律忽略。
//   talk/prop/enter  玩家觸發。同一時間只跑一個，換章時全部清掉。
//   k.near    走到某人附近，自動發生一次。
//   F.p0／F.d1 章節進行到一半的進度，重新整理後接著玩。
//   g.flag    只放可序列化的選擇結果；片尾紀錄由 flag 推算，所以續玩也完整。

import { SCRIPT2, finale } from './story2.js';

// tunes：這一章會用到的配樂，照出場順序；章節卡出現時先備好
export const CHAPTERS = [
  { id: 'p0', title: '序章　天黑以前', tunes: ['home', 'dusk'] },
  { id: 'd1', title: '第一天　沒有訊號', tunes: ['home', 'town', 'tense', 'dusk'] },
  { id: 'd1e', title: '第一天　冰棒晚餐', tunes: ['home', 'quiet'] },
  { id: 'd2', title: '第二天　放學的路', tunes: ['town', 'tense', 'shelter'] },
  { id: 'd2a', title: '第二天　解除之後', tunes: ['dusk', 'hope'] },
  { id: 'd2n', title: '第二天　等門', tunes: ['quiet', 'home'] },
  { id: 'd3', title: '第三天　找一格訊號', tunes: ['home', 'town'] },
  { id: 'd3n', title: '第三天　借光', tunes: ['quiet'] },
  { id: 'd4', title: '第四天　差十公分', tunes: ['home', 'town'] },
  { id: 'd4q', title: '第四天　隊伍還在', tunes: ['queue', 'tense', 'dusk'] },
  { id: 'd5', title: '第五天　入鏡', tunes: ['town', 'dusk', 'home'] },
  { id: 'd5n', title: '第五天　摸黑點名', tunes: ['shelter'] },
  { id: 'd6', title: '第六天　一條街在走路', tunes: ['home', 'walk'] },
  { id: 'd6g', title: '第六天　鋪床位', tunes: ['home', 'quiet'] },
  { id: 'd7', title: '第七天　青蛙引路', tunes: ['home', 'walk'] },
  { id: 'd7n', title: '第七天　我會到', tunes: ['dusk', 'hope', 'home', 'quiet', 'ending'] },
];

const ALL = ['dad', 'mom', 'bro', 'chen', 'lin', 'wu', 'guard', 'yi', 'kai', 'teacher', 'an', 'ama', 'sea', 'x1'];
const ROOMS = ['town', 'home', 'store', 'center', 'school', 'shelter', 'stair', 'gym'];
const AID = ['d2', 'd2a', 'd2n', 'd4', 'd4q'];   // 活動中心擺出配售站的日子

// 會合點：在鎮上點到哪個物件，就約在哪裡
export const MEET = {
  bench: { name: '公園長椅', spot: 'park' },
  notice: { name: '里辦公告欄', spot: 'centerDoor' },
  sign: { name: '避難標示下面', spot: 'shelterDoor' },
};

let runNo = 0;

function makeKit(g) {
  const run = ++runNo;
  const F = g.flag;
  const talks = new Set(), props = new Map(), enters = new Set(), follows = new Set(), nears = new Map();
  let cutting = false, active = false, idleWaiters = [], undo = new Map(), life = 0;

  const guard = (fn) => async (...args) => {
    if (cutting || active) return undefined;
    active = true;
    try { return await fn(...args); } finally {
      active = false;
      const w = idleWaiters; idleWaiters = [];
      w.forEach((f) => f());
    }
  };

  const k = {
    g, F,
    say: (who, text, mood) => g.say(who, text, mood),
    ask: (opts) => g.ask(opts.filter(Boolean)),
    until: (n) => g.until(`r${run}.${n}`),
    emit: (n) => g.emit(`r${run}.${n}`),
    talk(who, fn) { talks.add(who); g.onTalk(who, guard(fn)); },
    // 沒有主線了，改成輪流講閒話
    hush(who, ...lines) { talks.delete(who); g.onTalk(who, null); g.idle(who, lines); },
    // step：走到旁邊停下來就算，不必再點它；可以給函式，臨時決定
    prop(scene, id, fn, step) { props.set(`${scene}/${id}`, [scene, id]); g.onProp(scene, id, guard(fn), step); },
    enter(scene, fn) {
      if (fn) { enters.add(scene); g.onEnter(scene, guard(fn)); }
      else { enters.delete(scene); g.onEnter(scene, null); }
    },
    near(at, r, fn) {
      const key = typeof at === 'string' ? at : at.scene + at.spot;
      if (!fn) { nears.delete(key); g.onNear(at, r, null); return; }
      nears.set(key, at);
      g.onNear(at, r, async () => { if (cutting || active) { k.near(at, r, fn); return undefined; } nears.delete(key); return guard(fn)(); });
    },
    wrap: guard,
    // 過了幾秒還在這一章：等玩家在那個場景、又閒著的時候才發生
    after(seconds, scene, fn) {
      const mine = life, spot = scene === 'stair' ? 'top' : 'entry';
      setTimeout(() => { if (mine === life) k.near({ scene, spot }, 999, async () => { if (mine === life) await fn(); }); }, seconds * 1000);
    },
    // 以下幾樣開了就要記得收，換章時由 clear 一起收掉
    hand(level) { undo.set('hand', () => g.hand(0)); g.hand(level); },
    siren(kind) { undo.set('siren', () => g.siren(null)); g.siren(kind); },
    door(id, scene, label) { undo.set('door', () => g.doorTo(id, null)); g.doorTo(id, scene, label); },
    push(who, o) { undo.set('push', () => g.push(who, false, {})); g.push(who, true, o); },
    signal(o) { undo.set('signal', () => g.signal(null)); return g.signal(o); },
    trail(o) { return g.trail({ ...o, onEmpty: async () => (await guard(o.onEmpty)()) ?? 1 }); },
    follow(who, on) { if (on) follows.add(who); else follows.delete(who); g.follow(who, on); },
    async cut(fn) {
      while (active) await new Promise((r) => idleWaiters.push(r));
      cutting = true;
      try { await fn(); } finally { cutting = false; }
    },
    add(d, why) {
      const o = { ...d };
      for (const key of ['water', 'food', 'bat', 'calm']) {
        if (key === 'calm' && o[key] > 0) o[key] = Math.ceil(o[key] / 2);   // 安定漲得慢，才看得出差別
        if (o[key] < 0) o[key] = -Math.min(-o[key], g.res[key] ?? 0);
        if (!o[key]) delete o[key];
      }
      if (Object.keys(o).length) g.add(o, why);
    },
    clear() {
      for (const w of [...follows]) k.follow(w, false);
      for (const w of [...talks]) g.onTalk(w, null);
      for (const [s, p] of props.values()) g.onProp(s, p, null);
      for (const s of [...enters]) g.onEnter(s, null);
      for (const at of [...nears.values()]) g.onNear(at, 0, null);
      life++; for (const f of undo.values()) f(); undo.clear();
      talks.clear(); props.clear(); enters.clear(); nears.clear();
      for (const w of ALL) g.remove(w);
      for (const s of ROOMS) g.lockDoor(s, null);
    },
    // 每章都從零重建，續玩與接著玩走同一條路
    async begin(id, sub) {
      k.clear();
      const c = CHAPTERS.find((x) => x.id === id);
      await g.chapter(id, c.title, sub);
      // 佈景跟著先前的選擇走
      g.show('clean', !!F.clean); g.show('aid', AID.includes(id)); g.show('shut', false); g.show('coat', false); g.show('torch', 0);
      const moved = F.route === 'scoot' || F.route === 'lift';
      for (const [name, v] of Object.entries({
        gap: true, scoot: false, scootAside: moved, hold: false, closed: false, pigeon: false, wheel: false, lit: [], blackout: false, beds: false,
        put: { torch: null, shoes: null, bag: null, dino: null }, floor: 'f3', dim: false, table: false, mats: true, flower: false, wallphoto: false, fold: false, dish: false, wink: false, drawn: false, stop: true, truck: true, shopTop: true, myRadio: true, myPhoto: true,
      })) g.show(name, v);
      g.show('posters', F.yi === 'copy' ? (F.d1?.posters && id === 'd1' ? F.d1.posters : [1, 2, 3]) : []); g.show('tape', []);
    },
    // 輪流給不同的描述，最後一句之後從第二句開始循環
    look(scene, id, lines) {
      let i = 0;
      k.prop(scene, id, async () => {
        const t = lines[i];
        i = i + 1 < lines.length ? i + 1 : Math.min(1, lines.length - 1);
        await k.say(null, t);
      });
    },
  };
  return k;
}

/* ---------- 每章共用的環境小事 ---------- */

export function homeProps(k) {
  k.look('home', 'tv', ['電視只剩一片雪花。小宇說那是螞蟻在開運動會。', '還是雪花。螞蟻今天很認真。']);
  k.look('home', 'water', ['水桶上貼著媽媽的字條：「喝水用。不准養魚。」', '你量了一下水位，順手把蓋子蓋緊。']);
  k.look('home', 'bag', ['避難包旁邊排著一隻塑膠恐龍，名牌寫著「隊長」。', '隊長還在原地。牠好像往門口挪了一點。']);
  k.look('home', 'window', ['對面陽台的襪子少一隻。那戶人家永遠少一隻。', '風把窗簾吹得鼓起來，又放下。']);
  k.look('home', 'radio', ['沙沙……沙沙……正在播一首很老的歌。', '歌還沒唱完。爸爸說，這首可以唱很久。']);
}

export function townProps(k, { take, onSign, meet } = {}) {
  const NAME = { sign: '避難標示', notice: '公告欄', bench: '長椅' }, step = (id) => () => !!meet?.() && `約在${NAME[id]}？`;   // 挑會合點時：名牌直接問，走到就算選它
  const { F, say } = k;
  k.enter('shelter', async () => {
    if (F.sign) return;
    F.sign = true;
    await say(null, '門口的牌子寫著「防空避難」。原來就是這裡。');
  });
  k.prop('town', 'sign', async () => {
    if (take?.('sign')) return take('sign')();
    const first = !F.sign;
    F.sign = true;
    if (first) {
      await say(null, '牌子上寫著「防空避難」。這棟大樓有地下室。');
      await say('qing', '每天上學都經過，今天才第一次看清楚。');
    } else await say(null, '「防空避難」。現在你閉著眼睛也走得到。');
    onSign?.();
  }, step('sign'));
  let read = 0, sat = 0;
  k.prop('town', 'notice', async () => {
    if (take?.('notice')) return take('notice')();
    await say(null, read++ % 2 ? '有人在公告角落畫了一張笑臉。很像里長。' : '手寫的公告貼歪了：「沒有網路時，請來里辦公室問。」');
  }, step('notice'));
  k.prop('town', 'bench', async () => {
    if (take?.('bench')) return take('bench')();
    if (!F.frog) {
      F.frog = 'found';
      k.g.sfx('pick');
      await say(null, '長椅底下有一隻紙摺的青蛙，背上寫著「安」。');
      await say('qing', '有主人的青蛙。我先幫你收著。', 'smile');
    } else await say(null, sat++ % 2 ? '椅背上刻著一個歪歪的「早」。你說了聲早。' : '你坐了一下。木頭摸起來暖暖的。');
  }, step('bench'));
  k.look('store', 'shelf', ['貨架有些空格。林阿姨把剩下的排成一直線，看起來比較多。', '最上層那罐鳳梨，從你小學就在那裡了。']);
  k.look('center', 'board', ['公告板上有三種筆跡，全都是里長的。', '最底下一行小字：「字醜，請見諒。」']);
  k.look('shelter', 'lamp', ['木箱上有一盞備用燈，燈罩擦得很亮。', '阿昌伯在燈上貼了標籤：「不要摸。真的要用再摸。」']);
}

// 把口袋裡的紙青蛙還給小安
export async function giveFrog(k) {
  const { F, say, g } = k;
  F.frog = 'back';
  g.sfx('good');
  await say('an', '是牠！牠會跳十一下。我數過的。', 'surprise');
  await say('qing', '那你要好好訓練牠，說不定有十二下。', 'smile');
  k.add({ calm: 4 });
}

function anTalk(k, before, after) {
  const step = async () => {
    if (k.F.frog === 'found') { await giveFrog(k); k.hush('an', ...after); return; }
    await k.say('an', before[n++ % before.length], 'worry');
  };
  let n = 0;
  if (k.F.frog === 'back') k.hush('an', ...after); else k.talk('an', step);
}

/* ---------- 序章 ---------- */

async function prologue(k) {
  const { g, F, say, ask } = k;
  const again = !!F.p0;   // 序章玩到一半重新整理
  if (!again) {
    for (const key of Object.keys(F)) delete F[key];
    Object.assign(g.res, { water: 6, food: 5, bat: 60, calm: 50 });
  }
  await k.begin('p0', '星期六，傍晚');
  const P = (F.p0 ||= { light: 3, lead: false });
  // 每用掉一段天光，太陽就低一點
  const sky = () => (P.light > 0 ? g.time('dusk', (3 - P.light) / 3) : g.time('night'));
  sky(); g.power(true); g.music('home'); g.crowd('dusk');

  let askedAt = P.light;
  g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'seat1');
  g.place('bro', 'town', 'park'); g.place('chen', 'town', 'chenDoor');
  g.place('yi', 'town', 'gate'); g.place('kai', 'town', 'corner');
  g.place('an', 'town', 'alley', 'crouch'); g.place('lin', 'store', 'keeper');
  g.place('wu', 'center', 'chief'); g.place('guard', 'shelter', 'middle');
  g.lockDoor('school', '星期六，國小的校門關著。');

  // 還沒幫的人：先指最近的；說過「等一下」的排到後面
  const later = [];
  const WHO = { chen: ['chenRadio', '陳奶奶'], bro: ['meet', '公園的小宇'], yi: ['yiPaper', '小怡'], guard: ['clean', '地下室的阿昌伯'], lin: ['water', '雜貨店的林阿姨'] };
  const wait = (who) => { if (later.includes(who)) later.splice(later.indexOf(who), 1); later.push(who); goal(); };
  const goal = () => {
    if (P.lead) g.goal('幫小宇選會合點，走到想約的地方', ['bench', 'notice', 'sign'].filter((x) => passed.length > 2 || !passed.includes(x)).map((spot) => ({ scene: 'town', spot })), { sun: P.light });
    else if (P.light > 0) {
      const left = Object.keys(WHO).filter((w) => !F[WHO[w][0]]), fresh = left.filter((w) => !later.includes(w));
      g.goal(`天黑前還能幫 ${P.light} 件事，找有光圈的人`, (fresh.length ? fresh : left).map((who) => ({ who })), { sun: P.light });
    }
    else g.goal('天黑了，回家吃飯', { scene: 'town', spot: 'homeDoor' });
  };
  const spend = () => {
    P.light--; sky();
    if (P.light === 0) dark();
    goal(); g.save();
  };
  // 幫完忙之後的閒聊，重新整理回來也要在
  const rest = {
    bro: () => k.hush('bro', '我現在是妳的保鑣，免費的。', '會合點，會合點。我唸三遍了。', '姊，妳走路好慢。'),
    chen: () => k.hush('chen', '噓，正在播連續劇。壞人快要道歉了。', '這盆蔥送妳看，不送妳吃。', '它現在講話比我還大聲。'),
    yi: () => k.hush('yi', '我背起來了！零九……後面我再背一下。', '紙我摺成小船，放在口袋。', '考試沒取消。我問了，老師已讀。'),
    guard: () => k.hush('guard', '九十秒那一聲，我直接放棄練習。', '傘有十四把，下雨我們就發財了。', '妳看，空出來就像個家了。'),
    lin: () => k.hush('lin', '我算錢比算命準。今天的人，全都在買安心。', '那罐鳳梨不賣，是鎮店用的。', '回去叫妳爸少喝汽水。'),
  };
  const COST = '會用掉一段天光';

  const dark = () => {
    if (!F.water) k.hush('lin', '我要拉鐵門了。明天早點來，阿姨幫妳留。', '快回家，路上看車。');
    if (!F.chenRadio) k.hush('chen', '天黑了，快回去。收音機明天再修，它又不會跑。', '奶奶有燈，不怕。');
    if (!F.yiPaper) k.hush('yi', '我媽叫我回家了。明天見！', '星期一的考試……算了，明天再煩。');
    if (!F.clean) k.hush('guard', '今天搬不完了。沒關係，腳踏車不會自己生小孩。', '快回家，別讓妳媽找。');
    if (!P.lead && !F.meet) k.hush('bro', '再一下下！蝸牛快走到終點了。', '我自己會回家啦，蝸牛也要回家。');
    k.hush('kai', '天黑了還有人在傳圖。我看完就睡，真的。', '晚安。我手機只剩兩成電。');
  };

  /* 家裡 */
  homeProps(k);
  k.look('home', 'tv', ['新聞又播了一次：周邊海域開始演習。畫面是一片海。', '主播換了領帶，海還是同一片。']);
  k.look('home', 'bag', ['媽媽翻出避難包，拉鍊卡住了。小宇的恐龍已經先坐進去。', '恐龍佔了一半的位子。沒有人敢叫牠出來。']);
  let momN = 0;
  k.talk('mom', async () => {
    await say('mom', ['冰箱是滿的，水只剩一點點。妳看著辦。', '小宇在公園，陳奶奶在門口。先去哪都好。'][momN++ % 2]);
    const v = await ask([{ t: '我再出去一下', v: 'go' }, { t: '今天就待在家', s: '序章到此結束', v: 'stay' }]);
    if (v === 'stay') k.emit('home');
  });
  k.hush('dad', '我明天沒班，後天要開公車。海那邊的事，路還是要跑。', '這雙鞋陪我開了八年車，比我還會踩煞車。', '妳出門幫我看看巷子，回來跟我說。');

  /* 鎮上 */
  k.enter('town', async () => {
    if (P.out) return;
    P.out = true;
    goal();
    g.music('dusk');
    await say('yi', '小晴！陳奶奶在對面門口修收音機，小宇在公園玩。', 'smile');
    await say(null, '時間只夠幫三個忙。先走走，看看誰在煩惱。');
  });
  k.enter('home', async () => {
    if (P.light === 0) { k.emit('home'); return; }
    if (askedAt === P.light) return;
    askedAt = P.light;
    await say('mom', '回來啦。天還亮著，要收工了嗎？');
    const v = await ask([{ t: '還要再出去一下', v: 'go' }, { t: '收工，吃飯', s: '序章到此結束', v: 'stay' }]);
    if (v === 'stay') k.emit('home');
  });

  // 帶著小宇時，這三樣東西可以變成會合點
  const passed = [];
  const meetAt = async (id) => {
    if (!await ask([{ t: `就約在${{ bench: '長椅', notice: '公告欄', sign: '避難標示' }[id]}`, s: '走散了，就回這裡等', v: 1 }, { t: '再看看別的地方', v: 0 }])) { if (!passed.includes(id)) passed.push(id); goal(); return; }
    F.meet = id; P.lead = false;
    if (id === 'sign') F.sign = true;
    await say('bro', {
      bench: '長椅！我可以躺著等妳。',
      notice: '這裡有里長伯伯的大頭照，他會幫我看著。',
      sign: '這塊牌子好大，我閉著眼睛都找得到！',
    }[id], 'smile');
    await say('qing', { bench: '不准真的睡著。', notice: '好，那你們互相看著。', sign: '拜託你張開眼睛找。' }[id], 'smile');
    await say('qing', '警報響就先躲好。解除了，請老師陪你到這裡。');
    g.sfx('good'); k.add({ calm: 6 });
    rest.bro(); goal(); g.save();
  };
  townProps(k, { take: (id) => P.lead && (() => meetAt(id)), meet: () => P.lead });

  let broN = 0;
  k.talk('bro', async () => {
    if (P.lead) { await say('bro', ['我們要去哪裡？我想要好認的地方。', '長椅、公告欄、大牌子……妳點一個嘛。'][broN++ % 2]); return; }
    if (broN++ === 0) {
      await say('bro', '姊！我在當公園的保全。今天抓到一隻蝸牛。', 'smile');
      await say('qing', '保全先生，萬一我們走散了，要去哪找你？');
    }
    await say('bro', '嗯……要約一個我絕對不會忘記的地方。');
    if (await ask([{ t: '走，我們一起去挑', s: COST, v: 1 }, { t: '你先顧蝸牛，等等再說', v: 0 }])) {
      P.lead = true; broN = 0; k.follow('bro', true); spend();
    } else wait('bro');
  });

  let chenN = 0;
  k.talk('chen', async () => {
    if (chenN++ === 0) await say('chen', '小晴啊，我的收音機不講話了。它才八歲，比我年輕。', 'worry');
    else await say('chen', '還在。它躺著，我坐著，我們都在等妳。');
    if (await ask([{ t: '坐下來修收音機', s: COST, v: 1 }, { t: '我晚一點再來', v: 0 }])) {
      await g.beat({ kind: 'battery', n: 2, title: '兩顆電池都裝反了', hint: '點一下，翻一顆', says: { 1: '還有一顆', 2: '沙沙……有聲音了！' } });
      F.chenRadio = true; g.sfx('radio');
      await say('chen', '我就說嘛，它在跟我賭氣。', 'smile');
      await say('chen', '以後它講什麼，奶奶就幫妳記什麼。');
      k.add({ calm: 5 });
      rest.chen(); spend();
    } else wait('chen');
  });

  let yiN = 0;
  k.talk('yi', async () => {
    if (yiN++ === 0) {
      await say('yi', '對了，星期一的數學考試，會不會取消啊？');
      await say('qing', '演習又不是在演我們數學老師。');
    }
    await say('yi', '我爸的船還沒回來。電話有時通，有時不通。', 'worry');
    if (await ask([{ t: '陪她把號碼抄在紙上', s: COST, v: 1 }, { t: '我繞一圈再回來', v: 0 }])) {
      F.yiPaper = true; g.sfx('note');
      await say(null, '你們一個一個抄，才發現誰也背不出家人的號碼。');
      await say('yi', '妳的號碼我也傳給我爸了。多一個人，比較好找。', 'smile');
      k.add({ calm: 4 });
      rest.yi(); spend();
    } else wait('yi');
  });

  let gN = 0;
  k.talk('guard', async () => {
    F.siren = true;
    if (gN++ === 0) {
      await say('guard', '嗚——呼、呼。我在練警報，一長聲要十五秒。');
      await say('guard', '再兩聲短的，這樣重複三次。我第一次就沒氣了。', 'smile');
    }
    await say('guard', '這些腳踏車堆成這樣，真要躲，只夠躲一隻貓。', 'worry');
    if (await ask([{ t: '捲起袖子幫忙搬', s: COST, v: 1 }, { t: '伯伯加油，我先走', v: 0 }])) {
      await g.turn(() => { F.clean = true; g.show('clean', true); });
      await say(null, '你們搬出七台腳踏車、一張按摩椅、十四把沒人領的傘。');
      await say('guard', '按摩椅留著。那是我的，不是，是大家的。');
      await say('guard', '真的響了就來這裡。解除是一長聲，九十秒。');
      k.add({ calm: 5 });
      rest.guard(); spend();
    } else wait('guard');
  });

  let linN = 0;
  k.talk('lin', async () => {
    if (linN++ === 0) {
      await say('lin', '要水是吧？只剩最後四桶了。');
      await say('lin', '凱哥剛打來，叫我四桶全部留給他。');
    } else await say('lin', '四桶都還在。凱哥也還在路上。');
    const v = await ask([
      { t: '拿一桶就好', s: `水多 6 份，${COST}`, v: 1 },
      { t: '拿兩桶，家裡四個人', s: `水多 12 份，${COST}`, v: 2 },
      { t: '我再想一下', v: 0 },
    ]);
    if (!v) { wait('lin'); return; }
    F.water = v; k.add({ water: v * 6 });
    if (v === 1) {
      await say('lin', '好，剩下的我寫上名字，一家一桶。');
      await say('qing', '那凱哥呢？');
      await say('lin', '凱哥也是一家啊。他又不是一個連。', 'smile');
    } else {
      await say('lin', '兩桶喔……也對，妳弟弟喝水像在澆花。');
      await say(null, '第二桶好重。走到門口，手指都紅了。');
    }
    rest.lin(); spend();
  });

  k.hush('kai', '我有三十七個群組，每一個講的都不一樣！', '這張圖說會停水，那張圖說會下雪。先傳再說。', '小晴，妳有沒有訊號？我怕漏掉什麼。');
  anTalk(k, ['我的青蛙不見了。綠色的，紙做的。', '牠昨天還跟我去公園。坐在長椅上。'], ['牠今天跳了九下。牠有點累。', '阿昌伯是我外公。他學警報學得好像。']);
  let wuN = 0;
  k.talk('wu', async () => {
    if (wuN++ === 0) {
      await say('wu', '小晴，幫伯伯看，「請勿驚荒」這樣寫對嗎？');
      await say('qing', '里長伯伯，是驚「慌」。');
      await say('wu', '難怪，我越看越餓。', 'smile');
    } else await say('wu', ['小朋友最好認路。妳有空就在鎮上多走兩圈。', '我又寫錯一張。這張當便條紙。'][wuN % 2]);
  });

  if (F.meet) rest.bro();
  if (F.chenRadio) rest.chen();
  if (F.yiPaper) rest.yi();
  if (F.clean) rest.guard();
  if (F.water) rest.lin();
  if (P.lead) k.follow('bro', true);
  if (again) { if (P.light === 0) dark(); } else g.goal('看看家裡，再出門走走', { scene: 'home', spot: 'door' });
  await k.cut(async () => {
    if (again) { await g.warp('town', 'homeDoor'); goal(); g.music('dusk'); return; }
    await g.warp('home', 'sofa');
    await say(null, '電視說，周邊海域開始演習。');
    await say('dad', '又是海。看久了，都想去釣魚了。');
    await say('mom', '趁天還沒黑，妳去鎮上看看。小宇還在公園。');
  });
  await k.until('home');
  await k.cut(async () => {
    if (P.lead) { F.meet = 'notice'; F.broPick = true; await say('bro', '會合點我選好了，公告欄！里長伯伯會等我。', 'smile'); }
    g.music('home');
    await say(null, '那天晚上，每一扇窗戶都亮得比較久。');
  });
  delete F.p0;
}

/* ---------- 第一天 ---------- */

async function day1(k) {
  const { g, F, say, ask } = k;
  const again = !!F.d1;
  await k.begin('d1', '星期日，上午');
  g.time('day'); g.power(true); g.music('home');
  if (!again) { k.add({ water: -2, food: -1 }, '昨天全家用掉'); F.d1 = { ev: {}, told: [], stage: 'ask', heard: false, kaiAsked: false, linAsked: false, posters: [] }; }
  const P = F.d1, ev = P.ev, told = P.told;   // ev：查到的線索 radio、board、chen，還有 loop（不算在兩個裡）
  g.crowd(told.includes('kai') ? 'calmed' : 'phones');

  g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'seat1'); g.place('bro', 'home', 'sofa', 'sit');
  g.place('kai', 'town', 'corner'); g.place('chen', 'town', 'chenDoor'); g.place('yi', 'town', 'alley', 'crouch');
  g.place('an', 'town', 'park'); g.place('lin', 'store', 'keeper'); g.place('wu', 'center', 'chief');
  g.place('guard', 'shelter', 'middle');
  g.lockDoor('school', '星期天，國小的校門關著。');

  homeProps(k); townProps(k);
  let musicOn = false;
  k.enter('town', async () => { if (!musicOn) { musicOn = true; g.music(P.stage === 'home' ? 'dusk' : P.stage === 'ask' && P.heard ? 'tense' : 'town'); } });

  const count = () => ['radio', 'board', 'chen'].filter((x) => ev[x]).length;
  const goal = () => {
    if (P.stage === 'home') g.goal('該知道的人都知道了，回家吃飯', { scene: 'town', spot: 'homeDoor' });
    else if (P.stage === 'tell') {
      const left = [['kai', '凱哥'], ['lin', '林阿姨'], ['yi', '小怡']].filter(([id]) => !told.includes(id));
      const walls = [1, 2, 3].filter((i) => !P.posters.includes(i));
      if (pasting()) g.goal(`貼公告：${walls.map((i) => ['巷子最裡面', '家旁邊鐵捲門', '路口木牌'][i - 1]).join('、')}`, walls.map((i) => ({ scene: 'town', spot: 'wall' + i })), { count: [P.posters.length, 3] });
      else g.goal(told.length ? `還要告訴：${left.map((x) => x[1]).join('、')}` : '消息跑得比人快。凱哥、林阿姨、小怡，先告訴誰？', left.map(([who]) => ({ who })));
    } else if (!P.heard) g.goal('出門看看，大家怎麼了', { who: 'kai' });
    else {   // 剩下的消息來源一起亮，文字寫清楚有哪些
      const src = [['radio', '回家聽收音機', { scene: 'home', spot: 'radio' }], ['board', '問里長', { who: 'wu' }], F.chenRadio && ['chen', '問陳奶奶', { who: 'chen' }]].filter((x) => x && !ev[x[0]]);
      g.goal(`投降是真的嗎？${src.map((x) => x[1]).join('、')}（${count()}／2）`, src.map((x) => x[2]));
    }
  };
  const pasting = () => F.yi === 'copy' && !told.includes('yi');
  const hear = () => { if (!P.heard) { P.heard = true; g.music('tense'); k.add({ calm: -5 }); goal(); g.save(); } };
  const clue = (id) => {
    if (ev[id]) return;
    ev[id] = true; g.sfx('note');
    if (id === 'chen') F.chenClue = true;
    if (P.stage === 'ask' && count() >= 2) { startTell(); g.music('town'); }
    goal(); g.save();
  };

  /* 家 */
  k.hush('mom', '網路不通，門還是通的。去看看陳奶奶也好。', '我把電話號碼貼在冰箱上了。用紙，用膠帶。', '慢慢問，不急著相信。');
  k.hush('dad', '收音機在那邊。它不用網路，跟我一樣。', '以前沒手機，我跟妳媽約會都用等的。', '有人講得很急的時候，妳就走慢一點。');
  k.hush('bro', '我在跟手機比賽，看誰先眨眼。', '姊，網路是不是也放星期天？', '隊長說牠要去偵察。牠是恐龍，不用訊號。');
  let radioN = 0;
  k.prop('home', 'radio', async () => {
    g.sfx('radio');
    if (!P.heard) { await say(null, radioN++ % 2 ? '還是那首老歌。你都快會唱了。' : '沙沙……正在播一首很老的歌。沒什麼特別的事。'); return; }
    if (ev.radio) { await say(null, '同一段話又唸了一遍，一個字也沒變。'); return; }
    await say(null, '你把天線轉向窗戶。有人一個字一個字地唸：');
    await say(null, '「任何說國家戰敗或政府投降的訊息，都是假資訊。」');
    await say('dad', '老東西就是可靠。我是說收音機。', 'smile');
    clue('radio');
  });

  /* 里辦公室 */
  let wuN = 0;
  const wuTell = async () => {
    await say('wu', '假的，假的！我今天已經講了四十一遍。', 'worry');
    await say('wu', '我寫在公告板上了。妳看，這次沒有錯字。', 'smile');
    clue('board');
  };
  k.talk('wu', async () => {
    if (!P.heard) { await say('wu', ['沒網路，來問事情的人把我的椅子坐壞了。', '妳去巷口看看，凱哥好像又在喊什麼。'][wuN++ % 2]); return; }
    if (!ev.board) return wuTell();
    await say('wu', ['第四十二遍了。妳算是幫我省一遍。', '妳去跟大家說，比我貼十張紙有用。', '我去倒杯水。喉嚨也需要里長。'][wuN++ % 3]);
  });
  k.prop('center', 'board', async () => {
    if (!P.heard) { await say(null, '公告板上寫著：「沒有網路時，聽廣播，或來這裡問。」'); return; }
    await say(null, '「說國家戰敗或政府投降的，都是假資訊。」字寫得很用力。');
    if (!ev.board) { await say(null, '下面還有一行：「聽到的人，請幫忙告訴下一個人。」'); clue('board'); }
  });

  /* 謠言繞圈圈 */
  const loop = async () => {
    await say('qing', '等等。林阿姨是聽你說的，你又說林阿姨也這樣講……');
    await say(null, '消息繞了一大圈，還是同一張圖。');
    clue('loop');
  };
  const kaiAsk = async () => {
    if (!P.kaiAsked) {
      P.kaiAsked = true;
      await say('kai', '妳看！斷線前收到的：「政府已宣布投降」！', 'surprise');
      await say('kai', '我表姊的同事的群組傳的。所以是……第四手。', 'worry');
      hear();
      if (P.linAsked) await loop();
      return;
    }
    if (P.linAsked && !ev.loop) { await say('kai', '連林阿姨都這樣說了！兩個人說，總該是真的吧？', 'worry'); return loop(); }
    await say('kai', kaiN++ % 2 ? '妳要去查？那……那我先不要再傳。先不要。' : '我一直重新整理。它一直轉圈圈，我也一直轉圈圈。', 'worry');
  };
  let kaiN = 0, linN = 0, yiN = 0;
  k.talk('kai', kaiAsk);
  k.talk('lin', async () => {
    if (!P.linAsked) {
      P.linAsked = true;
      await say('lin', '小晴，大家都說投降了。我到底要不要關門？', 'worry');
      await say('qing', '「大家」是誰？');
      await say('lin', '就……凱哥啊。他講得好大聲。');
      hear();
      return;
    }
    await say('lin', linN++ % 2 ? '鐵門拉一半，腰也彎一半。妳快去問清楚。' : '剛剛有人一次抱走六包衛生紙。他家是有幾個屁股？');
  });
  k.talk('yi', async () => {
    if (yiN++ === 0) {
      await say('yi', '林阿姨店裡的人說投降了。那我爸還回得來嗎？', 'worry');
      await say('qing', '我還不知道。我去查清楚，再回來跟妳說。');
      hear();
    } else await say('yi', yiN % 2 ? '我沒事。是太陽太大。' : '妳會回來跟我說，對吧？', 'worry');
  });

  /* 陳奶奶：修過收音機就多一個消息來源 */
  let chenStep = 0;
  const chenRest = () => {
    if (F.chenDinner) k.hush('chen', '我在挑哪一根蔥比較體面。', '晚上見。我會穿那件好的外套。');
    else k.hush('chen', '那桶水我放在床邊，看了就安心。', '手還痛不痛？奶奶記得的喔。');
  };
  k.talk('chen', async () => {
    if (F.chenRadio && P.heard && !ev.chen) {
      chenStep = 1;
      await say('chen', '投降？我聽了一早上廣播，它說講這種話的都是假的。');
      await say('chen', '妳修好的那台喔。它現在很老實。', 'smile');
      clue('chen');
      return;
    }
    if (chenStep++ === 0) {
      if (F.chenRadio) { await say('chen', '早啊。收音機陪我吃過早餐了。'); return; }
      await say('chen', '收音機還是不講話。外面在吵什麼呀？');
    }
    await say('qing', '奶奶，妳晚餐要吃什麼？');
    await say('chen', '晚餐啊？我一個人，煮一根蔥就夠了。');
    const v = await ask([
      { t: '奶奶，晚上來我家吃', s: '食物少 1 份', v: 'dine' },
      F.water === 2 && { t: '分妳一桶水', s: '水少 6 份', v: 'water' },
      { t: '那我晚點再來看妳', v: '' },
    ]);
    if (v === 'dine') {
      F.chenDinner = true; k.add({ food: -1, calm: 5 });
      await say('chen', '那我帶蔥去。這次真的可以吃。', 'smile');
      chenRest(); g.save();
    } else if (v === 'water') {
      F.chenWater = true; k.add({ water: -6, calm: 5 });
      await say('chen', '這麼重妳提來？手給奶奶看看。', 'worry');
      chenRest(); g.save();
    }
  });

  anTalk(k, ['我的青蛙不見了。牠不會用手機，沒辦法找牠。', '牠最後坐在長椅上。大概。'], ['牠今天跳了十一下，沒有偷懶。', '外公的警報，我摀著耳朵聽就不怕。']);
  k.hush('guard', F.clean ? '搬完腳踏車，我夢到自己是搬家公司老闆。' : '搬到第三台了。這台連輪子都沒有，怎麼進來的？', '投降？我只聽里長的。里長只聽廣播的。', '小安怕大聲。他聽到警報會先找牆壁。');

  /* 決定怎麼說 */
  const done = (id) => {
    told.push(id);
    if (told.length === 3) { P.stage = 'home'; g.time('dusk'); g.music('dusk'); }
    goal(); g.save();
  };
  const after = {
    kai: () => (F.kai === 'public' ? k.hush('kai', '沒事。我在看雲。', '……我以後會先問。妳去忙吧。') : k.hush('kai', '已經跟四個人道歉了。還有九個。', '道歉比轉傳慢好多喔。')),
    lin: () => (F.lin === 'limit' ? k.hush('lin', '剛剛那個人問，雙胞胎算不算兩家。', '妳的字好看。比里長的好看。') : k.hush('lin', '我再五分鐘就關。真的，五分鐘。', '腳一抬起來，才知道它在痛。')),
    yi: () => (F.yi === 'copy' ? k.hush('yi', '有人在看我寫的字！不要回頭，不要回頭。', '貼了三張，歪了三張。妳很穩定。') : k.hush('yi', '餅乾最後一片，我收起來了。有用。', '我爸說，海上看星星不用網路。')),
  };
  // 抄好的公告，要自己走去貼。要貼的地方先用黃膠帶圈好；貼好一張，就有鄰居走過來讀
  const WALL = { 1: '巷尾的牆，貼一張。住在裡面的人也看得到。', 2: '鐵捲門上貼一張。小怡說，歪得很有誠意。', 3: '路口的木牌貼一張。走過去的人都會看到。' };
  const READ = { 1: '一位媽媽牽著孩子停下來，一個字一個字唸給他聽。', 2: '有人走過了頭，又折回來讀完。', 3: '三個人圍過來。有人問是哪一棟，旁邊的人指給他看。' };
  const frames = () => g.show('tape', [1, 2, 3].filter((i) => !P.posters.includes(i)));
  function startPaste() {
    frames(); k.follow('yi', true);
    k.hush('yi', '還沒貼完喔。妳貼，我負責看歪不歪。', '牆上圈著黃膠帶的地方，就是要貼的地方。');
    for (const i of [1, 2, 3].filter((x) => !P.posters.includes(x))) k.prop('town', 'wall' + i, async () => {
      P.posters.push(i); g.onProp('town', 'wall' + i, null);   // 貼好就不再擋著點地面
      g.show('posters', P.posters); frames(); g.sfx('note'); g.readers(i);
      g.frame('wall' + i, .5); await say(null, WALL[i]);
      await g.wait(.8); await say(null, READ[i]); g.frame(null);
      if (P.posters.length < 3) { goal(); g.save(); return; }
      F.sign = true;
      k.follow('yi', false);
      await say('yi', '貼完了！妳看，每一張前面都有人。', 'smile');
      k.add({ calm: 6 }); after.yi(); done('yi');
    }, true);
  }
  function startTell() {
    P.stage = 'tell';
    k.talk('kai', async () => {
      const late = told.length === 2;
      if (late) { F.kaiLate = true; k.add({ calm: -4 }); }
      await say('kai', late ? '我剛剛又跟三個人說了……怎麼，妳的臉好嚴肅。' : '查得怎麼樣？我手指已經放在「轉傳」上面了。', 'worry');
      const v = await ask([
        { t: '當場大聲說：那是假的', s: '整條巷子都聽得見', v: 'public' },
        { t: '拉他到旁邊小聲說', s: '他好下台，消息停得慢一點', v: 'private' },
        ev.loop && { t: '這張圖繞了一圈，是同一張', s: '把你查到的畫給他看', v: 'loop' },
      ]);
      F.kai = v === 'public' ? 'public' : 'private';
      if (v === 'loop') F.kaiLoop = true;
      if (v === 'public') {
        await say(null, '巷子安靜了一下。大家收起手機，慢慢散了。');
        await say('kai', '……喔。我只是想幫忙。', 'worry');
        k.add({ calm: 6 });
      } else {
        await say('kai', v === 'loop' ? '我傳給林阿姨，林阿姨又傳給我……我自己騙到自己？' : '假的？可是我從早上講到現在耶。', 'surprise');
        await say('kai', '我自己一個一個去說。妳先不要看我的臉。');
        k.add({ calm: 3 });
      }
      g.crowd('scatter'); after.kai(); done('kai');
    });
    k.talk('lin', async () => {
      const late = told.length === 2;
      if (late) F.linLate = true;
      await say('lin', late ? '妳晚了一步，架子被搬掉一半了。原來是假的喔！' : '是假的？唉，我鐵門拉上拉下，手好痠。', late ? 'surprise' : 'calm');
      const v = await ask([
        { t: '幫她寫「一家拿兩樣」', s: '會有人抱怨，明天可能還有貨', v: 'limit' },
        { t: '勸她今天先休息', s: '她能喘口氣，明天要重新來過', v: 'rest' },
      ]);
      F.lin = v;
      if (v === 'limit') await say('lin', '寫大一點。我看得懂沒用，要他們看得懂。', 'smile');
      else await say('lin', '開店二十年，妳是第一個問我累不累的客人。', 'smile');
      k.add({ calm: 3 });
      // 昨天那幾桶水，今天有後續
      if (F.water === 1) {
        await say('lin', '對了，昨天留的水阿伯領到了。這包餅乾是他要給妳的。', 'smile');
        k.add({ food: 1 });
      } else if (F.water === 2 && (F.chenWater ? 0 : g.res.water >= 6)) {
        await say('lin', '阿伯今天提著空壺來。昨天沒留到他的份，我好過意不去。', 'worry');
        if (await ask([{ t: '從我家分他半桶', s: '水少 3 份', v: 1 }, { t: '我家四個人，要先留著', v: 0 }])) {
          F.waterBack = true; k.add({ water: -3, calm: 5 });
          await say('lin', '我等一下就送過去。他一定又要脫帽子。', 'smile');
        } else await say('lin', '也對。我再幫他想辦法，妳別放心上。');
      }
      after.lin();
      done('lin');
    });
    k.talk('yi', async () => {
      const late = told.length === 2;
      await say('yi', late ? '我等好久。巷子裡的花盆，我數了三遍。' : '怎麼樣？妳直接說，不要慢慢說。', 'worry');
      await say('qing', '是假的。我查了兩個地方，都一樣。');
      const v = await ask([
        { t: '坐下來陪她一會兒', s: '什麼都不用說', v: 'sit' },
        { t: '找她一起抄公告', s: '貼在巷子裡，大家都看得到', v: 'copy' },
      ]);
      F.yi = v;
      if (v === 'sit') {
        await say(null, '你們沒說話，慢慢吃完一包餅乾。');
        await say('yi', '好多了。明天的數學……還是要考喔？');
        k.add({ calm: 6 });
        after.yi(); done('yi');
      } else {
        await say('yi', '我字漂亮，我來寫。妳負責貼。', 'smile');
        await say(null, '三張都寫著：聽廣播、別信假消息、哪棟大樓能避難。');
        await say('yi', '巷尾、鐵捲門、路口，各貼一張。我先用黃膠帶圈好位置。');
        startPaste(); goal(); g.save();
      }
    });
  }

  k.enter('home', async () => { if (P.stage === 'home') k.emit('dinner'); });

  // 重新整理回來：把已經做過的補上
  if (F.chenDinner || F.chenWater) chenRest();
  if (P.stage !== 'ask') {
    startTell();
    for (const id of told) after[id]();
    if (F.yi === 'copy') for (const i of P.posters) g.readers(i, true);
    if (pasting()) startPaste();
    if (told.length === 3) { P.stage = 'home'; g.time('dusk'); g.music('dusk'); }
  }
  goal();
  await k.cut(async () => {
    await g.warp('home', 'window');
    if (again) { await say(null, '你把想到的事再理了一遍，準備出門。'); return; }
    await say('bro', '姊，網路不見了。一格都沒有。', 'surprise');
    await say('dad', '太好了。三年來第一次，全家一起發呆。', 'smile');
    await say('mom', '整條巷子都舉著手機在找訊號。妳去看看吧。', 'worry');
  });
  await k.until('dinner');
  delete F.d1;
}

/* ---------- 第一天，傍晚 ---------- */

async function dinner(k) {
  const { g, F, say, ask } = k;
  await k.begin('d1e', '全家都在的晚上');
  g.time('dusk'); g.power(true); g.music('home');
  g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'seat1'); g.place('bro', 'home', 'window');
  if (F.chenDinner) g.place('chen', 'home', 'seat5');
  g.lockDoor('town', '天快黑了，冰棒也快融化了。今晚先待在家。');
  homeProps(k);
  k.look('home', 'window', ['對面也在吃飯。有人朝你揮了揮筷子。', '天色一點一點變藍。']);
  k.hush('chen', '妳爸煮的湯，鹽巴是用倒的吧？', '好久沒有這麼多雙筷子了。');

  const finish = () => {
    k.hush('mom', '好了，坐下來。剩下的明天再說。');
    k.hush('dad', '好了，坐下來。湯要涼了。');
    k.hush('bro', '姊，坐我旁邊。');
    k.emit('dark');
  };
  let broN = 0;
  k.talk('bro', async () => {
    if (!F.meet) {
      await say('bro', broN++ ? '姊，妳還沒說。找不到妳要怎麼辦？' : '姊，明天放學，如果我找不到妳怎麼辦？', 'worry');
      if (!await ask([{ t: '跟他約一個會合點', v: 1 }, { t: '等我一下，馬上來', v: 0 }])) return;
      const id = await ask(Object.keys(MEET).map((v) => ({ t: MEET[v].name, v })));
      F.meet = id;
      if (id === 'sign') F.sign = true;
      await say('bro', { bench: '好，長椅！', notice: '好，公告欄！', sign: '好，大牌子！' }[id] + '警報解除，我請老師陪我去。', 'smile');
      k.add({ calm: 6 });
    } else {
      await say('bro', broN++ ? '地圖還差一棵樹。妳很會畫樹。' : '我把會合點畫成地圖了。妳的頭最大，比較好找。', 'smile');
      if (!await ask([{ t: '陪他把地圖畫完', v: 1 }, { t: '先讓它晾乾', v: 0 }])) return;
      F.map = true;
      await say(null, '你畫了樹。他在樹下畫了四個人，手都牽著。');
      k.add({ calm: 10 });
    }
    F.night = 'bro'; finish();
  });
  let momN = 0;
  k.talk('mom', async () => {
    await say('mom', momN++ ? '還有三個鍋子，等著當水桶。' : '鍋子、水壺，能裝水的我都想裝滿。');
    if (!await ask([{ t: '幫媽媽裝水', s: '水多 6 份', v: 1 }, { t: '我再看看', v: 0 }])) return;
    await say('mom', '這個茶杯就不用了，那是妳爸的感情。', 'smile');
    k.add({ water: 6 }); F.night = 'mom'; finish();
  });
  let dadN = 0;
  k.talk('dad', async () => {
    await say('dad', dadN++ ? '第四支找到了。它是麥克風。' : '家裡有三支手電筒。會亮的有……我找找。');
    if (!await ask([{ t: '幫爸爸試手電筒', s: '電力多 20', v: 1 }, { t: '我再看看', v: 0 }])) return;
    await say('dad', '亮了！妳看，爸爸還是有用的。', 'smile');
    k.add({ bat: 20 }); F.night = 'dad'; finish();
  });

  g.goal('燈滅以前，挑一件事幫家人');
  await k.cut(async () => {
    await g.warp('home', 'entry');
    await say('dad', '宣布一件大事。冰箱怪怪的，冰棒要先吃完。');
    await say('bro', '我願意為這個家犧牲。', 'smile');
    g.power(false); await g.wait(0.25); g.power(true);
    await say('mom', '燈在閃，等等可能會暗。妳挑一件幫，剩下大人來。');
  });
  await k.until('dark');

  // 燈滅了：自己摸黑去拿手電筒，再坐到小宇旁邊
  const bright = F.night === 'dad' || g.res.bat >= 75;
  await k.cut(async () => {
    g.time('night'); g.power(false); g.sfx('low'); g.music('quiet');
    await say(null, '啪。燈滅了。冰棒的水滴在桌上，答，答。');
    await g.turn(() => { g.show('torch', 1); g.place('qing', 'home', 'entry'); g.place('mom', 'home', 'seat2'); g.place('bro', 'home', 'seat3'); });
    k.hush('dad', '矮桌上，亮著的那支。慢慢走。', '桌角在左邊。我的膝蓋記得。');
    k.hush('mom', '不急。我們都在這裡。', '小心地上的恐龍。');
    k.hush('bro', '姊，我不怕。我只是想知道妳在哪裡。');
    k.hush('chen', '我家也常常這樣。等一下眼睛就習慣了。');
    k.prop('home', 'torch', async () => {
      g.show('torch', bright ? 3 : 2); g.sfx('good');
      k.prop('home', 'torch', async () => say(null, '矮桌空了。光現在在餐桌上。'));
      await say(null, bright ? '兩支都亮了。整片天花板像一個小月亮。' : '你把它立在餐桌中間，天花板亮了一圈。');
      if (bright) await say('dad', '這幾天省下來的電，今天剛好用上。', 'smile');
      g.goal('坐到小宇旁邊', { who: 'bro' });
      k.talk('bro', async () => { k.emit('sit'); });
    });
    g.goal('好暗。去矮桌拿手電筒', { scene: 'home', spot: 'torch' });
  });
  await k.until('sit');
  await k.cut(async () => {
    g.goal('');
    await g.turn(() => { g.place('qing', 'home', 'seat4'); g.frame('dinner', 0.62); });
    await say('bro', '姊，今天那個是假的。那什麼是真的？', 'worry');
    const v = await ask([
      { t: '我們今晚都在，這是真的', v: 'here' },
      { t: '我也不知道，明天一起問', v: 'honest' },
    ]);
    F.answer = v;
    if (v === 'here') await say('bro', '那冰棒也是真的。最後一支是我的。', 'smile');
    else await say('mom', '不知道就說不知道。這樣很好。', 'smile');
    k.add({ calm: 5 });
    if (g.res.calm < 58) { // 累了的晚上，家人會先發現
      await say('mom', '妳今天跑了一整天。過來，肩膀借妳靠。', 'smile');
      k.add({ calm: 8 });
    }
    if (bright) await say(null, '收音機也多開了一會兒。有人在唱很慢的歌。');
    await say(null, '大家擠在同一圈光裡，聊到很晚。');
  });
}

/* ---------- 第二天，下午 ---------- */

async function comfortAn(k, school) {
  const { g, F, say, ask } = k;
  await say('an', school ? '好大聲。它跑到我耳朵裡面了。' : '外公剛接我回來。好大聲，它跑到我耳朵裡面了。', 'worry');
  const v = await ask([
    F.frog && { t: '把紙青蛙放在地上', s: F.frog === 'found' ? '牠一直在你的口袋裡' : '牠也來了', v: 'frog' },
    { t: '陪他慢慢吸氣，吐氣', v: 'breathe' },
    { t: '坐在他旁邊，不說話', v: 'sit' },
  ]);
  F.an = v;
  if (v === 'frog') {
    F.frog = 'back';
    await say('an', '牠會跳十一下。妳幫牠，我來數。', 'smile');
    await g.beat({ kind: 'frog', n: 12, title: '讓青蛙跳起來', hint: '點一下，跳一下', says: { 3: '小安小小聲地數', 6: '小安把手從耳朵上放下來', 8: '旁邊的大人也跟著數了', 11: '十一下了。牠還想跳？', 12: '十二下！破紀錄了！' } });
    k.add({ calm: 10 });
    k.hush('an', '十二下！牠今天破紀錄了！', '牠說這裡的地板很好跳。');
  } else if (v === 'breathe') {
    await g.beat({ kind: 'breathe', n: 6, title: '跟小安一起呼吸', hint: '點一下吸氣，再點一下吐氣', says: { 1: '慢慢吸進來', 2: '慢慢吐出去', 3: '再吸一口', 4: '肩膀放下來了', 5: '最後一口，深一點', 6: '呼——' } });
    await say('an', '我的肚子變成氣球了。飛走了。', 'smile');
    k.add({ calm: 7 });
    k.hush('an', '吸——呼——。換妳。', '氣球還在。沒有飛走。');
  } else {
    await say(null, '過了一會兒，他把頭靠在你的手臂上。');
    k.add({ calm: 7 });
    k.hush('an', '……妳可以再坐一下嗎？', '妳的袖子有餅乾的味道。');
  }
}

async function day2(k) {
  const { g, F, say, ask } = k;
  await k.begin('d2', '星期一，下午');
  g.time('day'); g.power(true); g.music('town');
  k.add({ water: -2, food: -2 }, '昨天全家用掉');

  g.place('yi', 'town', 'corner'); g.place('kai', 'town', 'kerb'); g.place('chen', 'town', F.chenRadio ? 'chenDoor' : 'benchSide');
  g.place('lin', 'store', 'keeper'); g.place('wu', 'center', 'chief');
  g.place('guard', 'shelter', 'middle'); g.crowd('aid');
  g.lockDoor('school', '還沒到放學時間，校門關著。先去買東西吧。');
  homeProps(k); townProps(k);

  let got = false;
  const gotFood = () => {
    got = true; g.sfx('pick');
    g.lockDoor('school', '還有幾分鐘才放學。先去路口找小怡。');
    g.goal('小怡在路口等妳，一起去接小宇', { who: 'yi' });
  };
  let linN = 0;
  k.talk('lin', async () => {
    if (got) { await say('lin', '快去接弟弟。他每次都第一個衝出來。'); return; }
    if (F.lin === 'limit') {
      if (linN++ === 0) await say('lin', '多虧妳那張紙。罵我的有，空手回家的沒有。', 'smile');
      await say('lin', '最後兩包麵。一包給妳，一包凱哥說要來拿。');
      const v = await ask([
        { t: '拿自己的那一包', s: '食物多 3 份', v: 'one' },
        { t: '他還沒來，兩包都帶走', s: '食物多 6 份', v: 'two' },
      ]);
      F.food = v; k.add({ food: v === 'one' ? 3 : 6 });
      await say('lin', v === 'one' ? '好，他那包我壓在櫃台下，壓著比較不會跑。' : '……好吧。我再跟他說，他會懂的。', v === 'one' ? 'smile' : 'worry');
      gotFood();
      k.talk('lin', async () => say('lin', linN++ % 2 ? '快去接弟弟。他每次都第一個衝出來。' : '架子空了，拍起來有回音。妳聽。'));
      return;
    }
    if (linN++ === 0) {
      await say('lin', F.linLate ? '昨天就搬走一半，今天一早全空了。' : '我睡飽了。可是今天一開門，十分鐘就空了。', 'worry');
      await say('lin', '里長說活動中心設了物資配售站，妳去那邊看看。');
      g.goal('去活動中心的配售站，找里長登記', { who: 'wu' });
    } else await say('lin', linN % 2 ? '只剩那罐鳳梨。不行，那是鎮店的。' : '活動中心，里長在那邊。快去。');
  });
  let wuN = 0;
  k.talk('wu', async () => {
    if (got) { await say('wu', wuN++ % 2 ? '配售站的紙箱，我疊得比公告好看。' : '我排隊排了半天，才發現我排在自己後面。'); return; }
    await say('wu', '輪到妳了。登記好，這袋是妳家的份。');
    await say(null, '後面的阿伯踮著腳看箱子，下一批還要等。');
    const v = await ask([
      { t: '先分他一半', s: '食物多 2 份', v: 'share' },
      { t: '先帶回家，家裡也在等', s: '食物多 4 份', v: 'keep' },
    ]);
    F.food = v; k.add({ food: v === 'share' ? 2 : 4 });
    if (v === 'share') await say(null, '阿伯沒說謝謝。他把帽子脫下來，點了點頭。');
    else await say('wu', '去吧。下一批到了，我第一個叫他。');
    gotFood();
  });

  let yiN = 0;
  const join = async () => {
    if (!got) {
      if (yiN++ === 0) await say('yi', '數學考試沒有取消。我現在很想念網路。');
      await say('yi', yiN % 2 ? '妳先去買東西。我在這裡等妳，一起走。' : '第五題妳寫多少？算了，不要告訴我。');
      return;
    }
    k.near('yi', 0, null);
    await say('yi', F.yi === 'copy' ? '我們貼的紙還在耶！有人幫它貼正了。' : '昨天謝謝妳陪我坐。今天換我請餅乾。', 'smile');
    k.emit('siren');
  };
  k.talk('yi', join);
  k.near('kai', 4.6, async () => { // 昨天怎麼跟他說的，今天他會先開口
    if (F.kai === 'public') {
      await say('kai', '……嗨。昨天妳說得對，就是大聲了點。');
      await say('kai', '今天有人傳圖給我，我先問了三個人。沒有轉。');
    } else {
      await say('kai', F.kaiLoop ? '小晴！我把那張圖怎麼繞的，畫給十個人看了。' : '小晴！我昨天跟十三個人道歉，十二個說沒關係。', 'smile');
      await say('kai', '剩一個說，他也傳給別人了。我們兩個一起去說。');
    }
  });
  if (F.kai === 'private') k.hush('kai', '我退了三十個群組。剩七個是長輩，退不掉。', '剛才有車隊經過，我忍住沒拍。拍了傳出去會害到他們。');
  else k.hush('kai', '妳先忙。我今天沒有要傳什麼。', '剛才有車隊經過，我沒拍。這種不能傳，我知道。');
  k.hush('chen', F.chenRadio ? '收音機今天講話很慢，我聽得很清楚。' : '收音機還躺著。我今天改聽麻雀。', '妳放學啦？書包比妳還高。', F.chenDinner ? '昨天的冰棒，我作夢還在吃。' : '蔥又長高了。妳也是。');
  k.hush('guard', '小安還在學校。他最怕大聲，我等一下去接他。', F.clean ? '地方空出來，我還擺了椅子。' : '腳踏車剩四台。它們越搬越多，妳信不信？');
  let note = false;
  k.enter('store', async () => { if (note) return; note = true; await say(null, '口袋裡有媽媽的紙條：「買能放的。慢慢走，看車。」'); });
  k.enter('town', async () => { if (got) k.near('yi', 3, join); });
  g.goal('先去雜貨店找林阿姨，買點能放的食物', { who: 'lin' });
  await k.cut(async () => {
    await g.warp('town', 'busStop');
    await say(null, '爸爸去開公車，媽媽在診所幫忙。今天換你接小宇。');
  });
  await k.until('siren');

  /* 防空警報 */
  const toShelter = () => g.goal('找避難標示，來不及就近進屋', { scene: 'town', spot: 'shelterDoor' });
  let warned = 0;
  await k.cut(async () => {
    g.music('tense'); g.crowd('evac'); g.show('shut', true);
    k.enter('town', null); k.near('kai', 0, null);
    g.lockDoor('town', '外面還在響。先待在裡面。');
    for (const s of ['home', 'store', 'center', 'school']) g.lockDoor(s, null);   // 地下室最好；來不及，最近的房子都可以進去躲
    g.place('teacher', 'school', 'hall'); g.place('bro', 'school', 'stairs', 'crouch');
    g.place('an', 'shelter', 'wallA', 'crouch'); g.place('guard', 'shelter', 'middle');
    k.follow('yi', true); k.hush('yi', '我跟著妳！走！');
    g.place('lin', 'store', 'near4', 'crouch');
    g.place('wu', 'town', 'busStop');
    k.talk('wu', async () => {
      toShelter();
      await say('wu', warned++ ? '別管我，我巡完就到。快走！' : '往有「防空避難」牌子的大樓！來不及，就進最近的房子！');
    });
    if (F.kai === 'private') {
      g.place('kai', 'town', 'park');
      k.talk('kai', async () => { toShelter(); await say('kai', '這邊、這邊！跟著牌子走！我去叫後面的人！', 'surprise'); });
    } else g.place('kai', 'shelter', 'wallC', 'sit');
    if (F.chenRadio) g.place('chen', 'shelter', 'wallB', 'sit');
    else {
      k.talk('chen', async () => {
        if (F.chenHelped) { await say('chen', '奶奶跟得上，妳看前面。'); return; }
        F.chenHelped = true;
        await say('chen', '等我一下，鞋子只找到一隻……', 'worry');
        await say('qing', '奶奶，穿拖鞋就好。我牽妳。');
        k.follow('chen', true); k.hush('chen', '奶奶跟得上，妳看前面。');
      });
      k.near('chen', 5, async () => { if (!F.chenHelped) await say('chen', '小晴？這是什麼聲音？我聽不清楚他們在喊什麼……', 'worry'); });
    }
    const take = {
      bench: async () => {
        if (!F.frog) { F.frog = 'found'; g.sfx('pick'); await say(null, '你順手撿起一隻紙青蛙，繼續跑。'); } else await say(null, '現在不是坐下的時候。');
        if (F.sign) toShelter();
      },
      notice: async () => { await say(null, '公告先不看了，往有標示的大樓走。'); toShelter(); },
    };
    townProps(k, { onSign: toShelter, take: (id) => take[id] });
    k.enter('shelter', null);
    g.sfx('beep');
    await say(null, '沒有網路的手機，忽然全部一起響。畫面寫著：「國家級警報，請儘速避難。」');
    await say('yi', '是真的嗎？要不要先問里長？', 'worry');
    await say('qing', F.siren ? '一長兩短，跟阿昌伯學的一樣。先躲好，再查！' : '謠言要先查。警報不一樣，先躲好再查！', 'surprise');
  });
  if (F.sign) toShelter();
  else g.goal('找避難標示，來不及就近進屋');
  // 時間照實際距離算：直直走過去綽綽有餘，找路、扶奶奶也來得及
  const seconds = Math.max(18, Math.round(g.far('shelterDoor') / 4.9 * 2.5) + 6) + (F.sign ? 0 : 16) + (F.chenRadio ? 0 : 8);
  const r = await g.alarm({ seconds, scenes: ['shelter', 'school', 'store', 'center', 'home'], hint: F.sign ? null : { at: 8, fn: k.wrap(async () => { toShelter(); await say('wu', '小晴！往東邊！門口有「防空避難」的大牌子！', 'surprise'); }) } });
  k.near('chen', 0, null);
  F.late = r === 'timeout';
  if (F.late) await k.cut(async () => {   // 還在外面就來不及了：先趴下，等安靜一點再進房子
    g.goal(''); g.music('shelter');
    g.ground(['qing', 'yi']);
    await say(null, '來不及了。你們就地趴下，背對聲音，抱住頭，嘴巴開一點。');
    await g.beat({ kind: 'roll', n: 2, who: ['qing', 'yi'], names: ['小晴', '小怡'], title: '趴低，抱住頭', hint: '點一下，小聲叫一個名字' });
    await say(null, '外面安靜了一點。你們爬起來，往最近的房子走。');
    g.pose('qing', 'idle'); g.pose('yi', 'idle'); g.frame(null);
  });
  F.where = F.late ? 'shelter' : r;
  if (F.where === 'school') await inSchool(k); else if (F.where === 'shelter') await inShelter(k, F.late); else await inNear(k, F.where);
}

// 就近躲進去的那棟房子：離窗戶遠一點，和外面隔兩道牆（內政部《防空避難指引》）
const SEAT = { store: ['near1', 'near2', 'near3'], center: ['near1', 'near2', 'near3'], home: ['bedMom', 'bedBro', 'bedDad'] };
async function inNear(k, id) {
  const { g, F, say, ask } = k, [me, yi, chen] = SEAT[id];
  await k.cut(async () => {
    g.goal(''); g.music('shelter'); g.crowd('evac');
    k.follow('yi', false); if (F.chenHelped) k.follow('chen', false);
    g.remove('wu'); g.remove('kai');
    if (id === 'store') await say('lin', '進來！離玻璃門遠一點，躲到最裡面！', 'surprise');
    else await say(null, id === 'center' ? '裡面的志工招手：「到裡面來！不要靠近窗戶！」' : '家裡沒有人。窗戶在那一頭，樓梯間在這一頭。');
    await say('yi', '要躲在哪裡才對？', 'worry');
    await say('qing', '離窗戶最遠的地方。跟外面，最好隔兩道牆。');
    await g.turn(() => {
      g.place('yi', id, yi, 'cover'); g.place('qing', id, me, 'cover'); if (F.chenHelped) g.place('chen', id, chen, 'cover');
      if (id === 'store') g.pose('lin', 'cover');
      g.frame(me, .74);
    });
    await say(null, '第一道牆擋住風，第二道牆擋住飛過來的東西。大家靠牆坐，抱著頭，嘴巴開一點。');
    const who = ['qing', 'yi', F.chenHelped && 'chen', id === 'store' && 'lin'].filter(Boolean), NAMES = { qing: '小晴', yi: '小怡', chen: '陳奶奶', lin: '林阿姨' };
    await g.beat({ kind: 'roll', n: who.length, who, names: who.map((w) => NAMES[w]), title: '小聲點名', hint: '點一下，叫一個名字' });
    await say('yi', '我爸在海上，也聽得到這個聲音嗎？', 'worry');
    const v = await ask([{ t: '我不知道。我陪妳等', v: 'wait' }, { t: '妳爸爸是怎樣的人？', v: 'dad' }]);
    await say('yi', v === 'wait' ? '嗯。兩個人等，時間會變短。' : '他煮的泡麵超難吃。我現在好想吃喔。', 'smile');
    k.add({ calm: 8 });
  });
  await cleared(k, id === 'store' ? 'lin' : 'yi', id === 'store' ? '解除了。我這間小店，今天第一次客滿。' : '解除了。九十秒，我從頭數到尾。');
  await k.cut(async () => { for (const w of ['qing', 'yi', F.chenHelped && 'chen', id === 'store' && 'lin']) if (w) g.pose(w, 'idle'); g.frame(null); });
}

async function inShelter(k, late) {
  const { g, F, say, ask } = k;
  let n = 0, dark = false, lit = false, coat = '';
  await k.cut(async () => {
    g.goal('先坐下來，喘口氣'); g.music('shelter');
    k.follow('yi', false); if (F.chenHelped) k.follow('chen', false);
    g.crowd('shelter'); g.show('coat', true); g.place('yi', 'shelter', 'stairs', 'sit');
    g.place('chen', 'shelter', 'wallB', 'sit'); g.place('kai', 'shelter', 'wallC', 'sit');
    g.place('guard', 'shelter', 'middle'); g.remove('wu');
    if (late) {
      k.add({ calm: -10 });
      await say('guard', '找到妳了！跟伯伯來。腳步踩穩，不用怕。');
      await g.warp('shelter', 'entry');
    }
    await say('guard', '走樓梯，不搭電梯。靠牆坐，抱著頭、遮住耳朵，嘴巴開一點。');
    await say('guard', F.clean ? '還好那天搬走了腳踏車。妳看，大家都坐得下。' : '腳踏車還沒搬完，大家擠一點。擠一點比較暖。', 'smile');
    if (F.clean) k.add({ calm: 5 });
    if (!late) await say('guard', '在外面來不及的時候，就趴低、抱頭，背對聲音。記得喔。');
  });
  const goal = () => {
    if (dark && !lit) g.goal('燈滅了。去點亮木箱上的備用燈', { scene: 'shelter', spot: 'lamp' });
    else if (coat === 'want') g.goal('幫奶奶拿牆上的外套', { scene: 'shelter', spot: 'coat' });
    else if (coat === 'have') g.goal('把外套披到奶奶肩上', { who: 'chen' });
    else if (n < 2) g.goal(`看看誰需要你陪一下（${n}／2）`);
    else g.goal('去找阿昌伯，一起等解除', { who: 'guard' });
  };
  const check = async () => {
    n++;
    if (n === 1) {
      dark = true; g.power(false); g.sfx('low');
      if (F.night === 'dad') { g.show('torch', 2); await say(null, '燈滅了。你口袋裡有爸爸試過的手電筒，先亮一小圈。'); }
    }
    goal();
    if (n === 2) k.talk('guard', wait);
  };
  // 陪過兩個人就可以去等解除；還想陪誰，都可以再走過去
  const wait = async () => {
    if (!lit) { await say('guard', '燈先點起來。備用燈在那個木箱上。'); return; }
    if (g.res.calm >= 70) {
      F.guard = true;
      await say('guard', '其實伯伯的腿也在抖。妳看得出來喔？', 'worry');
      await say(null, '你站得很穩。他看著你，慢慢也站穩了。');
    } else await say('guard', '妳也坐。我們一起等那一長聲。', 'smile');
    k.emit('calm');
  };
  k.prop('shelter', 'coat', async () => {
    if (coat !== 'want') { await say(null, coat ? '掛鉤空了，還輕輕晃著。' : '陳奶奶的紫外套掛在牆上，口袋裡有一根蔥。'); return; }
    coat = 'have'; g.show('coat', false); g.sfx('pick'); goal();
  }, () => coat === 'want');
  k.prop('shelter', 'lamp', async () => {
    if (lit) { await say(null, '燈亮著，牆上的影子都靠在一起。'); return; }
    if (!dark) { await say(null, '備用燈。標籤寫著：「不要摸。真的要用再摸。」'); return; }
    lit = true; g.power(true); g.sfx('good');
    await say(null, '喀。暖黃色的光散開，有人小小聲說了「哇」。');
    if (F.night === 'mom') await say(null, '媽媽塞給你的水壺是滿的。你倒進紙杯，一人一杯。');
    k.add({ bat: -10, calm: 5 });
    goal();
  }, () => dark && !lit);
  k.talk('an', async () => { await comfortAn(k); await check(); });
  k.talk('yi', async () => {
    await say('yi', F.yi === 'copy' ? '有人說，他是照著路口那張紙走來的。我們貼的耶。' : '昨天的餅乾，我留了最後一片。分妳一半。');
    await say('yi', '我爸在海上，也聽得到這個聲音嗎？', 'worry');
    const v = await ask([{ t: '我不知道。我陪妳等', v: 'wait' }, { t: '妳爸爸是怎樣的人？', v: 'dad' }]);
    await say('yi', v === 'wait' ? '嗯。兩個人等，時間會變短。' : '他煮的泡麵超難吃。我現在好想吃喔。', 'smile');
    k.add({ calm: 5 });
    k.hush('yi', '我在默背他的電話。背到第三遍了。', '等一下出去，我要第一個看天空。');
    await check();
  });
  k.talk('chen', async () => {
    if (coat === 'want') { await say('chen', '紫色那件，掛在牆上。不急，慢慢走。', 'smile'); return; }
    if (coat === 'have') {
      coat = 'done';
      await say(null, '你把外套披到她肩上，拉好領子。');
      await say('chen', '妳媽媽把妳教得真好。不對，是妳自己好。', 'smile');
      return chenEnd();
    }
    await say('chen', F.chenHelped ? '妳牽我的時候，手好冰。來，奶奶幫妳暖。'
      : F.chenRadio ? '廣播一講我就走了，走得比里長快。他不承認。' : '里長扶我下來的。他的腰，現在比我還老。', 'smile');
    await say('chen', '這種長長的聲音，我小時候也聽過。');
    const v = await ask([{ t: '那時候妳怕嗎？', v: 'past' }, { t: '奶奶冷不冷？我去拿外套', v: 'coat' }]);
    if (v === 'coat') { coat = 'want'; goal(); return undefined; }
    await say('chen', '怕呀。有人牽著我，我就一步一步走過來了。', 'smile');
    return chenEnd();
  });
  const chenEnd = async () => {
    k.add({ calm: 5 });
    k.hush('chen', '坐著坐著，還有點想打瞌睡。', '等一下回去，奶奶煎蔥油餅。');
    await check();
  };
  k.talk('kai', async () => {
    await say('kai', F.food === 'two' ? '那包麵被妳拿走啦？沒事，我家還有餅乾。'
      : F.kai === 'private' ? '我把整排的人都叫下來了。沒傳訊息，用喊的。' : '妳坐吧。我幫妳擦過了，沒有灰塵。');
    await say('kai', '其實我媽一個人住南部。我一直傳，是怕漏掉她。', 'worry');
    const v = await ask([
      F.kai === 'public' ? { t: '昨天那麼大聲，對不起', v: 'sorry' } : { t: '謝謝你幫大家喊', v: 'thanks' },
      { t: '一起想辦法留話給她', v: 'plan' },
    ]);
    F.kaiOk = true;
    if (v === 'plan') F.kaiPlan = true;
    await say('kai', { sorry: '唉唷，妳道歉，我會不知道手要放哪裡。', thanks: '我嗓門大。第一次覺得這是優點。', plan: '寫信！對喔，還有郵差。我怎麼沒想到。' }[v], 'smile');
    k.add({ calm: 5 });
    k.hush('kai', '我在打草稿。「媽，我很好」後面要寫什麼？', '這裡沒有訊號。我居然沒有發抖。');
    await check();
  });
  k.hush('guard', '妳去陪陪他們，門我來顧。', '小安是我外孫。他最怕這個聲音。', '等那一長聲，九十秒，我們就出去。');
  goal();
  await k.until('calm');
  await cleared(k, 'guard', '解除了。九十秒我撐不住，喇叭替我撐。');
}

async function inSchool(k) {
  const { g, F, say, ask } = k;
  let n = 0;
  await k.cut(async () => {
    g.goal('先坐下來，喘口氣'); g.music('shelter');
    g.crowd('school'); k.follow('yi', false); g.place('yi', 'school', 'wall', 'sit');
    g.place('an', 'school', 'bench', 'crouch'); g.remove('wu'); g.remove('kai');
    if (F.chenHelped) k.follow('chen', false);
    if (F.chenHelped) k.hush('chen', '小朋友都叫我阿祖。我今天多了三十個孫子。', '走廊這邊沒有窗戶，好。');
    await say('teacher', '快進來！靠裡面的牆坐，離門口和窗戶遠一點。');
    await say('bro', '姊！妳怎麼跑來了！', 'surprise');
    await say('teacher', '弟弟有我們顧。下次妳就近先躲好，也很好。', 'smile');
  });
  const goal = () => (n < 2 ? g.goal(`看看誰需要你陪一下（${n}／2）`) : g.goal('去找老師，一起等解除', { who: 'teacher' }));
  const check = () => {
    n++; goal();
    if (n === 2) k.talk('teacher', async () => { await say('teacher', '大家都比剛才安靜了。我們一起等那一長聲。', 'smile'); k.emit('calm'); });
  };
  k.talk('an', async () => { await comfortAn(k, true); check(); });
  k.talk('yi', async () => {
    await say('yi', '我爸在海上，也聽得到這個聲音嗎？', 'worry');
    const v = await ask([{ t: '我不知道。我陪妳等', v: 'wait' }, { t: '妳爸爸是怎樣的人？', v: 'dad' }]);
    await say('yi', v === 'wait' ? '嗯。兩個人等，時間會變短。' : '他煮的泡麵超難吃。我現在好想吃喔。', 'smile');
    k.add({ calm: 5 });
    k.hush('yi', '我在默背他的電話。背到第三遍了。');
    check();
  });
  k.talk('bro', async () => {
    await say('bro', '我沒有怕。我只是手比較冷。', 'worry');
    const v = await ask([{ t: '牽住他的手', v: 'hand' }, { t: '請他當小隊長，帶大家數數', v: 'lead' }]);
    await say('bro', v === 'hand' ? '……再牽一下。同學沒在看吧？' : '一百隻恐龍、九十九隻恐龍、九十八隻……', 'smile');
    k.add({ calm: 7 });
    k.hush('bro', '小聲一點，我在執勤。', '妳跑來的時候，馬尾都歪了。');
    check();
  });
  k.talk('teacher', async () => {
    await say('teacher', '跟妳說個祕密。老師也會緊張。', 'worry');
    const v = await ask([{ t: '幫老師倒水', s: '一人一個紙杯', v: 'water' }, { t: '帶大家小聲玩接龍', v: 'game' }]);
    await say('teacher', v === 'water' ? '妳一來，我就多了兩隻手。謝謝。' : '「老師」接「失眠」？好，算你們厲害。', 'smile');
    k.add({ calm: 5 });
    k.hush('teacher', '三十個，我點了四次名。都在。', '等一長聲響完，我們再出去。');
    check();
  });
  goal();
  await k.until('calm');
  await cleared(k, 'teacher', '解除了。大家做得很好，老師也是。');
}

async function cleared(k, who, line) {
  await k.cut(async () => {
    k.g.power(true); k.g.music(null); k.g.allClear();
    await k.say(null, '一聲長長的，平平的，沒有斷。');
    await k.say(who, line, 'smile');
  });
}

/* ---------- 第二天，解除之後 ---------- */

async function reunion(k) {
  const { g, F, say } = k;
  await k.begin('d2a', '天還沒全黑');
  g.time('dusk'); g.power(true); g.music('dusk'); g.crowd('after');
  const school = F.where === 'school', near = !school && F.where !== 'shelter' ? F.where : null;   // near：躲在最近的房子
  const lost = school ? 'mom' : 'bro';           // 還沒碰面的人
  const name = school ? '媽媽' : '小宇';
  const meet = MEET[F.meet];
  const inside = !school && F.meet === 'sign';    // 小宇直接找到地下室來

  homeProps(k); townProps(k);
  g.lockDoor('home', `還沒跟${name}碰面，先別回家。`);
  g.lockDoor('store', '林阿姨在裡面點貨，明天才開門。');
  g.lockDoor('center', '里長在外面巡，里辦公室先關著。');
  if (school) g.lockDoor('shelter', '阿昌伯在掃地下室，朝你揮了揮掃把。');
  else g.lockDoor('school', '同學都離開了，走廊空空的。');

  // 不佔用會合點的位置
  g.place('chen', 'town', 'chenDoor');
  k.hush('chen', '解除了。我的蔥也沒事。', '快去吧，有人在等妳。');
  if (F.meet !== 'bench') {
    g.place('yi', 'town', 'park');
    k.hush('yi', '我第一個看到天空！是橘子色的。', '我媽在前面等我。妳也快去。');
  }
  if (!school) {
    g.place('guard', 'shelter', 'wallA');
    k.hush('guard', '慢慢上去。樓梯跟天空都還在。', '燈我來關。妳去找弟弟。');
  } else {
    g.place('teacher', 'school', 'stairs'); g.place('an', 'school', 'bench', 'sit');
    k.hush('teacher', '回家路上慢慢走。明天見。', '點名第五次。都在，真好。');
    k.hush('an', '外公說他馬上來接我。', '聲音走了。我的耳朵變好大。');
    g.place('bro', 'school', 'hall'); k.follow('bro', true);
    k.hush('bro', '媽媽會不會在找我們？', '我走前面，妳看後面。', '姊，我今天很勇敢，對不對？');
  }
  if (meet || !school) {
    // 有約的時候，凱哥只是路過
    g.place('kai', 'town', 'corner');
    k.hush('kai', '大家都出來了。我一個一個數。', '那邊有人圍著看。我叫他們散開，先別靠近。', F.kaiPlan ? '郵筒在哪？我真的要寄信。' : '妳家的人應該也出來了，快去。');
  }

  const found = async () => {
    F.met = true;
    g.sfx('good');
    k.follow('bro', true); k.follow('mom', school);
    k.hush('bro', '回家！我要第一個洗澡。', '隊長一定很擔心我們。', '姊，妳的手現在比較暖了。');
    if (school) k.hush('mom', '走慢一點。我想多看你們一會兒。', '回家。湯我來煮。');
    g.lockDoor('home', null);
    g.goal('一起回家', { scene: 'town', spot: 'homeDoor' });
  };

  // 一看到就跑過來，不用等人點
  const reunite = (fn) => {
    let ran = false;
    const go = async () => { if (ran) return false; ran = true; k.near(lost, 0, null); g.music('hope'); await fn(); return false; };
    k.talk(lost, go); k.near(lost, 3.1, go);
  };
  const map = async () => { if (F.map && !school) await say('bro', '妳看，我帶著地圖！妳的頭畫最大，一下就找到了。', 'smile'); };

  if (inside) {
    g.place('bro', 'shelter', 'foot'); g.place('teacher', 'shelter', 'entry');
    k.hush('teacher', '我陪他走過來的。你們姊弟快回家吧。');
    g.goal('小宇來了！', { who: 'bro' });
    reunite(async () => {
      await g.hug('bro', 'qing');
      await say('bro', '我就說吧！這塊牌子，閉著眼睛都找得到！', 'smile');
      await say('qing', '你真的閉著眼睛走？');
      await say('bro', '老師牽著我啊。我只閉了三步。', 'smile');
      await map();
      k.add({ calm: 18 });
      await found();
    });
  } else if (meet) {
    g.place(lost, 'town', !school && F.meet === 'bench' ? 'benchSeat' : meet.spot);
    if (!school) { g.place('teacher', 'town', F.meet === 'bench' ? 'benchSide' : meet.spot); k.hush('teacher', '路上慢慢走。明天見。', '他一路都在說，姊姊一定會來。'); }
    g.goal(`到約好的地方找${name}：${meet.name}`, { who: lost });
    reunite(async () => {
      await g.hug(lost, 'qing');
      await say(null, '撞上來的擁抱有點痛。可是很好。');
      if (school) {
        await say('mom', '我就知道。約好的地方，你們一定會來。', 'smile');
        await say('bro', F.broPick ? '是我選的！我選的地方！' : '我們有約好！我記得！', 'smile');
      } else {
        await say('bro', F.meet === 'bench' ? '妳好慢！我坐著等，可是沒有睡著喔。' : '里長的照片一直看我，我也一直看他。我贏了。', 'smile');
        await map();
        await say('teacher', '我陪他等到妳來。', 'smile');
      }
      k.add({ calm: 15 });
      await found();
    });
  } else {
    // 沒約好：一路問過去
    const appear = () => {
      g.place(lost, 'town', 'alley', school ? undefined : 'crouch');
      g.goal(`${name}在巷子那邊！`, { who: lost });
      reunite(async () => {
        await g.hug(lost, 'qing');
        if (school) {
          await say('mom', '我去了學校，又去公園，都剛好錯過。', 'worry');
          await say('bro', '我們也在找妳！大家都在繞圈圈！');
          await say('mom', '沒先約好地方，是大人漏掉了。以後我們約好。', 'smile');
        } else {
          await say('bro', '我去大樓，妳不在。回學校，妳也不在。', 'worry');
          await say('qing', '我們一直在找對方，剛好都錯過。');
          await say(null, '他抓著你的書包帶子，一路都沒有放。');
        }
        k.add({ calm: 8 });
        await found();
      });
    };
    k.add({ calm: -8 });
    let step = 0, a = 0, b = 0;
    // 第一個人知道方向，第二個人看見了
    const one = school ? 'kai' : 'teacher', two = school ? 'wu' : 'kai';
    g.place(one, 'town', school ? 'corner' : 'schoolDoor');
    g.place(two, 'town', school ? 'busStop' : 'corner');
    k.talk(one, async () => {
      if (step === 0) {
        step = 1;
        if (school) {
          await say('kai', '你媽？她跑去學校了。不對，又往站牌那邊跑。', 'surprise');
          await say('kai', '里長在站牌，你們問他。我幫你們喊！');
        } else {
          await say('teacher', '小宇說看到姊姊了，我一轉頭……是老師沒看緊。', 'worry');
          await say('teacher', '他往巷口去了。妳先去，老師在這邊找。');
        }
        g.goal(school ? '去公車站牌問里長' : '去巷口問問凱哥', { who: two });
      } else await say(one, a++ % 2 ? (school ? '我喉嚨還行，可以再喊一輪。' : '我就在門口，他回來我馬上喊妳。') : (school ? '站牌，里長！快去！' : '巷口那邊，妳問問看。'));
    });
    k.talk(two, async () => {
      if (step === 0) { await say(two, school ? (b++ % 2 ? '凱哥在巷口，他眼睛尖。' : '妳媽媽？我剛到。妳問問巷口的凱哥。') : (b++ % 2 ? '老師在校門口，她應該知道。' : '小宇？我剛出來，沒看到。妳問問老師？')); return; }
      if (step === 1) {
        step = 2; appear();
        if (school) await say('wu', '剛走過去！在巷子那邊，一戶一戶問你們。');
        else await say('kai', '黃衣服的？往巷子去了！這次我親眼看到的。', 'smile');
        return;
      }
      await say(two, school ? '巷子那邊，快去。我這個腰就不陪你們跑了。' : '巷子裡，黃衣服。第一手消息，保證是真的。');
    });
    g.goal(school ? '媽媽在哪裡？去巷口問問' : '小宇在哪裡？去學校門口問問', { who: one });
  }

  k.enter('home', async () => { if (F.met) k.emit('back'); });
  await k.cut(async () => {
    if (school) {
      await g.warp('school', 'entry');
      await say('bro', meet ? '姊，去會合點！媽媽也知道那裡，我跟她講過。' : '姊，媽媽在哪裡？我們忘記約了。', meet ? 'smile' : 'worry');
    } else {
      if (near) await g.warp('town', near + 'Door'); else await g.warp('shelter', 'middle');
      if (inside) await say(null, near ? '小宇說過，他會在有牌子的那棟等你。' : '樓梯上傳來好快的腳步聲。');
      else await say('qing', meet ? '小宇，你要記得我們約的地方喔。' : '糟了，我沒跟小宇約好要在哪裡等。', meet ? 'calm' : 'worry');
    }
    await say(null, '出去走大路。沒看過的東西不要碰，也不要圍過去看，告訴大人，打一一○。');
  });
  await k.until('back');
}

/* ---------- 第二天，晚上 ---------- */

async function night(k) {
  const { g, F, say, ask } = k;
  await k.begin('d2n', '還差一個人');
  g.time('night'); g.power(true); g.music('quiet');
  g.place('mom', 'home', 'kitchen'); g.place('bro', 'home', 'sofa', 'sit');
  g.lockDoor('town', '天黑了。媽媽說，今晚都待在家裡。');
  homeProps(k);
  const short = g.res.water < 4 || g.res.food < 3;   // 不夠用的時候，會有人想到你們

  const did = new Set();
  let back = false;
  const mark = (id) => {
    if (back || did.has(id)) return;
    did.add(id);
    if (did.size === 2) k.emit('dad');
    else show();
  };
  const show = () => g.goal(did.size ? '再陪家人做一件事，爸爸應該快到了' : '等爸爸回家。先陪小宇或媽媽說說話', ['bro', 'mom'].filter((x) => !did.has(x)).map((who) => ({ who })));
  const once = (id, first, again) => async () => {
    if (did.has(id)) { await again(); return; }
    await first(); mark(id);
  };
  k.prop('home', 'window', once('window',
    () => say(null, F.kaiOk ? '里長提著燈，一戶一戶問平安。凱哥跟在旁邊幫忙記。' : '里長提著燈，一戶一戶問平安。燈慢慢走遠。'),
    () => say(null, '巷子很暗，可是每扇窗後面都有人。')));
  k.prop('home', 'radio', once('radio',
    () => { g.sfx('radio'); return say(null, '主持人的聲音沙沙的。他說，今晚會陪大家到天亮。'); },
    () => say(null, '他放了一首歌，說要送給還在等門的人。')));
  k.prop('home', 'bag', once('bag',
    () => say(null, '你把避難包重新整理好。恐龍隊長坐最上面，負責看路。'),
    () => say(null, '隊長坐得很挺。')));
  // 白天沒約好的，今晚補約
  const later = async () => {
    await say('bro', '姊，我們現在約會合點好不好？我想好三個了。', 'smile');
    F.meet = await ask(Object.keys(MEET).map((v) => ({ t: MEET[v].name, v }))); F.meetLate = true;
    if (F.meet === 'sign') F.sign = true;
    await say('bro', { bench: '長椅！我會坐著等。', notice: '公告欄！里長伯伯會陪我。', sign: '大牌子！它跑不掉。' }[F.meet], 'smile'); g.save();
  };
  k.talk('bro', once('bro',
    () => !F.meet ? later() : say('bro', F.answer === 'honest' ? '我問老師了，什麼是真的。她說，手牽得到的就是。'
      : F.meet && F.where === 'school' ? '我跟同學說，那個跑超快的是我姊。'
        : '我跟同學說，我姊一定會來。然後就真的碰面了。', 'smile'),
    () => say('bro', back ? '全部到齊！隊長，解散！' : '爸爸的公車很大台，不會迷路的。')));
  k.talk('mom', once('mom', async () => {
    if (g.res.calm < 62) { // 累壞的時候，先抱一下
      await g.hug('mom', 'qing');
      await say('mom', '先不要忙。媽媽今天也很想抱妳。', 'smile');
      k.add({ calm: 10 });
    }
    if (F.food === 'share') {
      await say('mom', '門口有人放了兩顆橘子，上面壓著一頂舊帽子。', 'smile');
    } else if (F.food === 'one') {
      await say('mom', '凱哥剛剛來過。他那包麵，分了一半給我們。', 'smile');
      k.add({ food: 1 });
    } else if (F.food === 'keep') {
      await say('mom', '妳領的那袋夠吃好幾餐，湯就多煮了一碗。');
      if (await ask([{ t: '端去給對面的阿伯', v: 1 }, { t: '留著明天熱來喝', v: 0 }])) {
        F.bowl = true; k.add({ calm: 5 });
        await say(null, '阿伯把帽子脫下來，兩隻手接過去。碗好燙，他笑了。');
      } else await say('mom', '也好。明天早上就有熱湯。', 'smile');
    } else if (F.food === 'two') {
      await say('mom', '兩包麵啊。那一包，明天我陪妳拿去給凱哥。', 'smile');
      F.returnNoodle = true;
    }
  }, () => say('mom', back ? '四副碗筷，剛剛好。' : !F.meet || F.meetLate ? '沒先約好地方，是大人漏掉了。不是你們的錯。' : '湯我又熱了一次。妳爸最會挑時間。')));

  show();
  await k.cut(async () => {
    await g.warp('home', 'entry');
    await say('mom', '今天沒有大餐，只有很燙的湯。');
    await say('bro', '爸爸呢？公車還沒回來嗎？', 'worry');
    if (short) {
      g.sfx('door'); g.place('wu', 'home', 'door');
      await say('wu', '是我。里辦公室還有水跟乾麵，這是妳家的份。', 'smile');
      k.add({ water: Math.max(3, 6 - g.res.water), food: 2 });
      g.remove('wu'); F.wuHelp = true;
    }
  });
  await k.until('dad');
  await k.cut(async () => {
    back = true; g.goal('');
    g.sfx('door'); g.place('dad', 'home', 'door'); g.music('home');
    await say('dad', '我回來了。公車停好，全車的人都帶進去避難了。');
    await say('dad', '有位阿姨抱著電鍋。四十二個人，一人一口飯。', 'smile');
  });
  k.add({ calm: 10 });
  g.goal('去抱一下爸爸', { who: 'dad' });
  k.talk('dad', async () => {
    await g.hug('qing', 'dad');
    await say(null, '抱到一半，口袋裡的手機震了一下。只有一格訊號。', 'surprise');
    await say(null, F.yiPaper ? '「小晴，我是小怡的爸爸。請告訴她，我會到——」' : '「我從班級通訊錄找到這個號碼。我是小怡的爸爸，我會到——」');
    await say('qing', '到哪裡？訊號又不見了……可是他平安！', 'surprise');
    const v = await ask([
      { t: '現在就跟爸爸去敲她家的門', v: 'now' },
      { t: '寫在紙上，明天一早給她', v: 'paper' },
    ]);
    F.letter = v;
    if (v === 'now') await say(null, '小怡把那行字看了六遍，抬起頭，笑了。');
    else await say(null, '你寫了兩張。一張給她，一張怕自己弄丟。');
    k.emit('end');
  });
  await k.until('end');
  await k.cut(async () => {
    g.goal('');
    // 最後一張畫面：桌邊的每一張椅子都有人
    await g.turn(() => {
      g.place('dad', 'home', 'seat1'); g.place('mom', 'home', 'seat2'); g.place('bro', 'home', 'seat3');
      if (F.letter === 'now') g.place('yi', 'home', 'seat5');
      g.place('qing', 'home', 'seat4'); g.frame('dinner', 0.62);
    });
    if (F.letter === 'now') await say('yi', '我媽說可以待到八點。你們家的湯好燙。', 'smile');
    else await say('bro', '姊，那張紙放中間。大家一起幫妳記得。', 'smile');
    await say(null, '碗碰著碗。今晚，要等的人都坐在這裡了。');
    await g.wait(1.6);
  });
}

// 序章到第二天的紀錄，由選擇結果推算。回傳 [第幾天, 文字]，一天最多三條，前面的優先
export function notesBefore(F) {
  const d = [[], [], []], add = (day, ok, t) => { if (ok) d[day].push(t); };
  add(0, F.chenRadio, F.chenClue ? '修好陳奶奶的收音機。隔天，它幫忙戳破了謠言。' : '修好陳奶奶的收音機。警報那天，她聽到廣播就先出發了。');
  add(0, F.clean, '和阿昌伯搬空了地下室，後來大家都坐得下。');
  add(0, F.water === 1, '只拿了一桶水，其他的留給鄰居。');
  add(0, F.water === 2, F.chenWater ? '提了兩桶水回家，又分了一桶給陳奶奶。' : F.waterBack ? '提了兩桶水回家，又分了半桶給對面的阿伯。' : '提了兩桶水回家，手指紅了一整晚。');
  add(0, F.yiPaper, '陪小怡把號碼抄在紙上，才發現誰也背不出來。');
  add(0, F.meet && !F.meetLate && !d[0].length, '和小宇在鎮上走了一圈，挑好會合點。');
  add(0, !d[0].length, '那天傍晚，每一扇窗戶都亮得比較久。');

  add(1, F.kai === 'public', '當場說破了謠言，' + (F.kaiOk ? '後來和凱哥在地下室和好了。' : '凱哥安靜了一整天。'));
  add(1, F.kai === 'private', F.kaiLoop ? '讓凱哥看懂：消息繞了一圈，還是同一張圖。' : '把凱哥拉到旁邊說。他自己一個一個去更正。');
  add(1, F.chenDinner, '那天的晚餐，多了一雙筷子和一根蔥。');
  add(1, F.yi === 'copy', '和小怡抄的公告，隔天真的有人照著走。');
  add(1, F.yi === 'sit', '陪小怡坐了一會兒，吃完一包餅乾。');
  add(1, F.lin === 'limit', '幫林阿姨寫了「一家拿兩樣」，後來變成號碼紙。');
  add(1, F.lin === 'rest', '勸林阿姨休息。她說你是第一個問她累不累的客人。');
  add(1, F.answer === 'honest', '跟小宇說「我也不知道」。他後來自己問到了一個答案。');
  add(1, !d[1].length, '燈滅了，全家擠在同一圈光裡。');

  add(2, true, F.late ? '警報響時迷了路，阿昌伯把你接進了地下室。' : F.where === 'school' ? '警報響時跑進國小，和小宇一起等到解除。' : F.where !== 'shelter' ? '警報響時，就近躲進房子裡，離窗戶遠遠的。' : '警報響時，自己找到了防空避難的地方。');
  add(2, F.chenHelped, '警報響的時候，你牽著陳奶奶一起走。');
  add(2, F.meet && !F.meetLate, `和小宇約好的會合點：${MEET[F.meet]?.name}。`);
  add(2, F.meetLate, `沒約會合點，多繞了一大圈。後來補約了：${MEET[F.meet]?.name}。`);
  add(2, !F.meet, '沒約會合點，多繞了一大圈，還是找到了彼此。');
  add(2, F.an === 'frog', '一隻紙青蛙，讓整個避難的地方都在數數。');
  add(2, F.food === 'share', '把食物分給後面的阿伯。晚上門口多了兩顆橘子。');
  add(2, F.food === 'one', '留了一包麵給凱哥。晚上他分了一半回來。');
  add(2, F.bowl, '端了一碗熱湯，給對面的阿伯。');
  add(2, F.returnNoodle, '多拿的那包麵，後來還給凱哥了。');
  add(2, F.letter, F.letter === 'now' ? '連夜把那行字，送到了小怡手上。' : '小怡爸爸的話，抄了兩張放在桌子中間。');
  return d.flatMap((list, day) => list.slice(0, 3).map((t) => [day, t]));
}

const SCRIPT = { p0: prologue, d1: day1, d1e: dinner, d2: day2, d2a: reunion, d2n: night };

export async function play(g, from) {
  if (from === 'end') return finale(g);   // 已經玩完：只再打開片尾
  const k = makeKit(g);
  let i = CHAPTERS.findIndex((c) => c.id === from);
  if (i < 0) i = 0;
  for (; i < CHAPTERS.length; i++) await (SCRIPT[CHAPTERS[i].id] || SCRIPT2[CHAPTERS[i].id])(k);
}
