// 「空襲過後」劇本：第三天到第七天與結局。寫法約定見 story.js 開頭。
// 官方說法只取自《臺灣全民安全指引》；代領、號碼紙、水瓶燈、青蛙路標、派一個人去看，都是故事情節。
import { homeProps, townProps, giveFrog, MEET, notesBefore } from './story.js';

const HAN = '零一二三四五六七八九';
const cnt = (n) => (n === 2 ? '兩' : han(n));   // 後面接量詞時用：兩支、兩隻
const han = (n) => (n < 10 ? HAN[n] : n < 20 ? '十' + (n > 10 ? HAN[n - 10] : '') : HAN[Math.floor(n / 10)] + '十' + (n % 10 ? HAN[n % 10] : ''));

// 每天早上 calm 會先掉一些：日子一天一天過，本來就會累。顧人和被顧，才補得回來。
// 可以送燈的五戶：lit 用的名字對到鎮上的物件。燈放在屋裡，窗簾拉好，光不往外照
const WINDOW = { chen: ['lampChen', '陳奶奶家'], yi: ['lampYi', '小怡家'], store: ['lampStore', '林記'], center: ['lampCenter', '活動中心'], shelter: ['lampShelter', '大樓'] };
const PLACE = { putDoor: '門邊', putSofa: '沙發旁', putTable: '餐桌旁', putWater: '水桶旁' };

// 手電筒亮不亮，看電力；第一天和爸爸試過手電筒，就再亮一級
const beam = ({ g, F }) => Math.min(3, (g.res.bat >= 40 ? 3 : g.res.bat >= 15 ? 2 : 1) + (F.night === 'dad' ? 1 : 0));
const kaiNear = (F) => F.kai === 'private' || F.kaiOk;

/* ---------- 第三天，白天：找一格訊號 ---------- */

async function signalDay(k) {
  const { g, F, say, ask } = k;
  const again = !!F.d3;
  await k.begin('d3', '整天沒電');
  g.time('day'); g.power(false); g.music('home');
  if (!again) { k.add({ water: -2, food: -2, calm: -14 }, '又過了一天'); F.d3 = { stage: 'find' }; }
  const P = F.d3;

  g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'seat1'); g.place('bro', 'home', 'tv');
  g.place('kai', 'town', 'corner'); g.place('chen', 'town', 'chenDoor'); g.place('yi', 'town', 'alley');
  g.place('an', 'town', 'benchSide'); g.place('lin', 'store', 'keeper'); g.place('wu', 'center', 'chief'); g.place('guard', 'shelter', 'middle');
  g.lockDoor('school', '今天停課。校門上貼著：「功課沒有停。」');
  homeProps(k); townProps(k);
  k.look('home', 'tv', ['電視黑了。你在裡面看到自己，頭髮很亂。', '它今天是一面鏡子。']);
  k.look('home', 'water', ['水桶滿滿的。小宇貼了一條紙魚在外面，說這樣不算養。', '紙魚還在。牠不用換水。']);
  k.look('home', 'window', ['每一家都打開窗簾。白天的光不用錢，也不用電。', '對面的襪子找到了。掛在另一條繩子上。']);
  k.look('home', 'fridge', ['冰箱門開了一條縫，又關起來。媽媽說它也需要休息。', '門上貼著電話號碼。第一個就是阿嬤家。']);
  k.hush('mom', '阿嬤家在外縣市。她會把電話放在膝蓋上等。', '電很少，話就挑重要的說。');
  k.hush('dad', '停電的時候，我最會的就是找手電筒。不算會找到。', '以前打長途電話，也是一邊講一邊看錶。');
  k.hush('bro', '我是訊號雷達。嗶。還沒。嗶。還沒。', '老師說先在家。功課不用插電，真可惜。');
  k.hush('chen', F.chenRadio ? '收音機說，電還在修。它自己吃電池，講得很輕鬆。' : '沒電也好。收音機不講話，我們就公平了。', '妳阿嬤在外縣市啊？妳講慢一點，她耳朵跟我一樣。');
  k.hush('yi', '我爸那句話，我每天看六遍。「我會到」後面，還是空的。', '我也想找訊號。妳找到了，換我去站。');
  k.hush('lin', '收銀機打不開。我用腦袋算，算錯了都算我的。', '剩最後兩箱。明天大概就真的賣完了。');
  k.hush('wu', '沒網路，就聽廣播，或來這裡、去派出所問。今天三十個人來問電。', '電什麼時候來？我也想知道。不知道就說不知道。');
  k.hush('guard', '地下室跟平常一樣暗。它今天覺得自己很合群。', '小安在公園。他說停電聽得到鳥。');
  k.hush('an', '停電好安靜。我聽到螞蟻走路。', F.frog === 'back' ? '青蛙今天跳十次。牠也要省電。' : '我的青蛙還沒回來。牠可能迷路了。');
  if (F.frog === 'found') k.talk('an', async () => { await giveFrog(k); k.hush('an', '牠回來了。我今天不怕暗。', '停電好安靜。我聽到螞蟻走路。'); });

  const goal = (hint) => {
    if (P.stage === 'home') g.goal('回家，做晚上要用的燈', { scene: 'home', spot: 'lampmake' });
    else g.goal('哪裡有訊號？邊走邊看格數', hint ? { scene: 'town', spot: 'signal' } : null);
  };

  /* 冷熱遊戲：越靠近河邊，格數越多 */
  let started = false, three = false, wind = false;
  const near = k.wrap(async (bars, sec) => {
    if (bars === 3 && !three) { three = true; await say('bro', '有了！姊，不要動！連呼吸都不要！', 'surprise'); return; }
    if (bars < 2 && sec >= 4 && !wind) { wind = true; await say('kai', '河邊風大，說不定訊號也大。'); return; }
    if (sec >= 2) goal(true);
  });
  const search = () => { if (started || P.stage !== 'find') return; started = true; k.signal({ scene: 'town', spot: 'signal', near }).then(() => k.emit('bars')); };
  k.enter('town', async () => { g.music('town'); search(); });
  k.near('kai', 3.6, async () => { if (P.stage === 'find') await say('kai', '我找三天了。這裡零格，那裡也零格。我很有經驗。'); });
  k.hush('kai', '我手機舉到手痠。換一隻手，還是零格。', '妳看我的手，現在變成天線的形狀了。');

  /* 回家做水瓶燈 */
  k.prop('home', 'lampmake', async () => {
    if (P.stage !== 'home') { await say(null, '手電筒和一排水瓶。晚上應該用得到。'); return; }
    await say('bro', '姊，水瓶倒了，剛好壓在手電筒上面。妳看天花板！', 'surprise');
    await g.beat({ kind: 'lamp', n: 3, title: '水瓶壓在手電筒上', hint: '點一下，疊上去', says: { 1: '手電筒站好', 2: '水瓶放上去', 3: '整片天花板都亮了' } });
    g.show('torch', 4);
    await say('bro', '我發明的！其實是我不小心的。', 'smile');
    let n = 2;
    if (g.res.bat >= 18) {
      n = await ask([
        { t: '帶兩支水瓶燈出門', s: '電力少 10', v: 2 },
        { t: '帶三支水瓶燈出門', s: '電力少 18', v: 3 },
        g.res.bat >= 26 && { t: '帶四支水瓶燈出門', s: '電力少 26', v: 4 },
      ]);
      k.add({ bat: { 2: -10, 3: -18, 4: -26 }[n] });
    } else await say('dad', '電不多了。我找到第四支手電筒……又是麥克風。第五支會亮！', 'smile');
    if (F.night === 'mom' && n < 4) { n++; await say('mom', '那天裝滿的水，剛好多一瓶。這支也帶去。', 'smile'); }
    F.lamps = n;
    k.emit('lamps');
  });

  goal();
  await k.cut(async () => {
    if (again) {
      k.follow('bro', true); await g.warp('town', P.stage === 'home' ? 'signal' : 'homeDoor'); g.music('town');
      if (P.stage === 'find') search();
      return;
    }
    await g.warp('home', 'sofa');
    await say('mom', '阿嬤一定在擔心。手機的電，妳看著用。');
    // 走到門口才被叫住，開場不要一次講完
    k.near({ scene: 'home', spot: 'door' }, 1.9, async () => { k.add({ food: 3 }); g.save(); await say('bro', '電視黑了。螞蟻也放假了。'); await say('mom', '先吃再走。今天的菜單由冰箱決定。它說，全部。', 'smile'); });
    k.follow('bro', true); g.save();
  });

  if (P.stage === 'find') {
    await k.until('bars');
    await k.cut(async () => {
      let v = '';
      while (v !== 'call' && v !== 'text') {
        if (g.res.bat < 20 && v !== 'lend') g.place('kai', 'town', 'signal');
        v = await ask([
          g.res.bat >= 20 || v === 'lend' ? { t: '打電話給阿嬤', s: '電力少 20，聽得到聲音', v: 'call' } : { t: '借凱哥的行動電源', s: '電力多 10', v: 'lend' },
          { t: '傳一則短短的簡訊', s: '電力少 3', v: 'text' },
        ]);
        if (v === 'lend') { k.add({ bat: 10 }); await say('kai', '我省下來的。沒傳圖，很省電。', 'smile'); }
      }
      F.ama = v;
      if (v === 'call') {
        k.add({ bat: -20 });
        await say('ama', '小晴？妳等一下，阿嬤把電視關小聲……好，妳說！', 'surprise');
        await say('qing', '我們都在。爸、媽、小宇，都在。', 'smile');
        await say('ama', '有吃飽嗎？阿嬤這邊有電，要不要寄一點過去？', 'smile');
        k.add({ calm: 12 });
      } else {
        F.amaText = await ask([{ t: '我們都平安', v: 'safe' }, { t: '阿嬤，我是小晴', v: 'me' }, { t: '小宇有刷牙', v: 'brush' }]);
        k.add({ bat: -3 });
        await say(null, '傳送中……傳送中……送出去了。');
        k.add({ calm: 6 });
      }
      P.stage = 'home'; goal(); g.save();
      k.hush('kai', wind ? '我就說風大的地方有嘛。……其實我是亂猜的。' : '河邊喔？我三天都沒往風大的地方想。', '我排隊打給我媽。前面只有一隻鴨子。');
      k.hush('bro', '四格耶。我們是全鎮最有訊號的姊弟。', '回家做燈。我有一個很厲害的不小心。');
    });
  }
  await k.until('lamps');
  delete F.d3;
}

/* ---------- 第三天，晚上：借光 ---------- */

async function lampNight(k) {
  const { g, F, say } = k;
  const again = !!F.d3n;
  await k.begin('d3n', '天黑以後');
  const total = F.lamps || 2;
  if (!again) { F.lit = []; F.d3n = { met: [] }; }
  const P = F.d3n, lit = F.lit;
  g.time('night'); g.power(false); g.show('blackout', true); g.show('lit', lit); g.music('quiet'); k.hand(beam(k));

  g.place('dad', 'town', 'gate'); g.place('bro', 'town', 'homeDoor'); g.place('wu', 'town', 'corner');
  k.hush('bro', '我抱燈，妳照腳邊就好。我們是送光公司。', '姊，妳慢一點。光走太快，我會掉到外面。');
  for (const [s, t] of [['home', '燈還沒送完。先走一圈再回家。'], ['store', '鐵門拉下來了。敲敲旁邊的窗。'], ['center', '門關著。敲敲旁邊的窗。'], ['school', '校門關著，裡面沒有人。'], ['shelter', '門留了一條縫。敲敲旁邊的窗。']]) g.lockDoor(s, t);

  const left = () => total - lit.length, dark = () => Object.keys(WINDOW).filter((w) => !lit.includes(w));
  const goal = (point = true) => {   // 還沒有燈的那幾家一起發光，想先去哪家都可以
    g.goal(point ? `還有 ${left()} 支燈，送到有光圈的那幾家` : `還有 ${left()} 支燈，要送給誰家？`, point ? dark().map((w) => ({ scene: 'town', spot: WINDOW[w][0] })) : null, { count: [lit.length, total] });
  };

  // 屋主探出頭來說一句
  const owner = {
    chen: { at: [['chen', 'chenDoor']], line: ['chen', '哎呀，我以為天亮了。害我差點去煮早餐。'], more: ['這盞燈比我孫子還乖，放著就亮。', '早餐明天再煮。蔥還在睡。'] },
    yi: { at: [['yi', 'alleyMate']], line: ['yi', '燈放桌上，窗簾拉好。我爸說，光不要照到外面去。'], more: ['從外面看是黑的，裡面其實好亮。', '像一個祕密基地。我爸回來，我要帶他看。'] },
    store: { at: [['lin', 'storeDoor']], line: ['lin', '亮了！那罐鳳梨看起來好貴。'], more: ['有這盞燈，我覺得我開的是百貨公司。', '快回家，路上看腳下。'] },
    center: { at: [['wu', 'centerDoor']], line: ['wu', '燈放屋裡，窗簾拉起來，不要照到外面。這盞我顧。'], more: ['我影子好大。第一次覺得自己很高。', '我會一直看著它。它也一直看著我。'] },
    shelter: { at: [['guard', 'shelterDoor'], ['an', 'shelterWin']], line: ['an', '外公說他不怕黑。他一直在唱歌。'], more: ['現在有燈了，可是他還在唱。', '第二首了。都是同一首。'] },
  };
  const appear = (w) => { for (const [who, spot] of owner[w].at) g.place(who, 'town', spot); k.hush(owner[w].line[0], ...owner[w].more); };
  k.hush('guard', '我沒有在怕。我只是剛好會唱很多首。', '燈一亮，回音就變小了。');

  /* 走近才知道是什麼 */
  const scare = (id) => async () => {
    P.met.push(id);
    if (id === 'mirror') await say('bro', '前面有一個很高很瘦的人。……喔，是鏡子。');
    else if (id === 'laundry') await say('bro', '有人在招手。……是爸爸的襪子。');
    else { await say('qing', '哇！', 'surprise'); await say('wu', '哇！……是妳先嚇的，還是我先嚇的？', 'surprise'); }
    if (P.met.length === 2) await say('qing', '黑黑的東西，走近都很普通。', 'smile');
    g.save();
  };
  const meet = (id, at, r) => { if (!P.met.includes(id)) k.near(at, r, scare(id)); };
  meet('mirror', { scene: 'town', spot: 'mirror' }, 1.9); meet('laundry', { scene: 'town', spot: 'laundry' }, 1.6); meet('wu', 'wu', 2.2);
  k.hush('wu', '我出來巡一圈，看大家窗簾拉好了沒。', '我不是怕黑。我是跟它還不熟。');

  const lane = () => {
    g.place('yi', 'town', 'alleyMate');
    k.hush('dad', '燈都送完啦？從外面看不出來，裡面都亮著。');
    g.goal('小怡在巷子裡揮手，過去找她', { who: 'yi' });
    const go = async () => { k.near('yi', 0, null); k.emit('lane'); };
    k.talk('yi', go); k.near('yi', 2.2, go);
  };
  for (const w of dark()) k.prop('town', WINDOW[w][0], async () => {
    if (!left()) return;
    lit.push(w); g.onProp('town', WINDOW[w][0], null);
    if (w === 'center') k.near('wu', 0, null);
    g.show('lit', lit); g.sfx('good'); appear(w);
    await say(...owner[w].line, 'smile');
    k.add({ calm: 4 });
    if (left()) goal(); else lane();
    g.save();
  }, true);
  for (const w of lit) appear(w);

  // 不知道往哪走的時候，問爸爸或陳奶奶
  k.talk('dad', async () => { await say('dad', `我從這裡數，還有 ${dark().length} 家沒有燈。慢慢走，看不清楚就停下來。`); if (left()) goal(true); });
  if (!lit.includes('chen') && F.chenRadio) {
    g.place('chen', 'town', 'chenDoor');
    k.talk('chen', async () => { await say('chen', `我聽著廣播幫妳數。還有 ${dark().length} 家沒有燈。`); if (left()) goal(true); });
  }

  g.goal('');
  await k.cut(async () => {
    await g.warp('town', 'homeDoor'); k.follow('bro', true);
    if (!again) {
      await say('dad', '慢慢走。看不清楚，就停下來。');
      await say('dad', '奶奶家、小怡家、林記、活動中心、大樓，都還沒有燈。敲敲窗，交到屋裡去。');
    }
    if (left()) goal(); else lane();
  });
  await k.until('lane');
  await k.cut(async () => {
    g.goal('');
    g.frame('lights', 1.9, 1.6); await g.wait(2.6);   // 送完了，安靜看一眼整條街
    await say(null, '沒分到燈的那幾家，鄰居也分過去了。整條街靜靜的。');
    const low = g.res.calm < 68;
    k.add({ calm: 10 });
    g.frame(null);
    if (low) { g.place('wu', 'town', 'alley'); await say('wu', '走，我送你們回家。其實是我不敢自己走。', 'smile'); }
    // 回家：先拉上窗簾，才點燈，一家人圍著燈吃飯
    g.lockDoor('home', null);
    k.enter('home', async () => {
      g.remove('dad'); g.place('mom', 'home', 'kitchen');
      g.lockDoor('town', '晚了，今天不出門了。');
      k.hush('mom', '湯快好了。窗簾先拉起來。', '拉好就來坐。每個人都有一碗。');
      await say('mom', '回來啦。先把窗簾拉上，我們再點燈。', 'smile');
      g.goal('把窗簾拉上', { scene: 'home', spot: 'window' });
      k.prop('home', 'window', async () => {
        k.prop('home', 'window', async () => say(null, '窗簾拉好了。光留在家裡。'));
        g.show('drawn', true); g.sfx('door'); await g.wait(.7);
        await g.turn(() => { k.follow('bro', false); k.hand(0); g.show('torch', 5); g.place('dad', 'home', 'seat1'); g.place('mom', 'home', 'seat2'); g.place('bro', 'home', 'seat3'); });
        k.hush('dad', '坐吧。妳的那碗，我先盛好了。'); k.hush('mom', '快坐下。湯還熱著。');
        k.talk('bro', async () => { k.emit('dine'); });
        g.goal('坐到小宇旁邊，一起吃飯', { who: 'bro' });
      });
    });
    g.goal('回家吃飯', { scene: 'town', spot: 'homeDoor' });
  });
  await k.until('dine');
  await k.cut(async () => {
    g.goal('');
    await g.turn(() => { g.place('qing', 'home', 'seat4'); for (const w of ['dad', 'mom', 'bro', 'qing']) g.mood(w, 'smile'); g.frame('dinner', .62); });
    await say('bro', '姊，我們也有留一支給自己。', 'smile');
    await say('dad', '剛剛一路走回來，外面都是黑的。可是我知道，每一家都亮著。', 'smile');
    await g.wait(.8);
    await say('mom', '湯要涼了。大家先吃飯。', 'smile');
    k.add({ food: -1, calm: 6 });
    await say(null, '窗簾拉著，光留在屋裡。一家人慢慢吃完這頓飯。');
    await g.wait(1.4);
  });
  delete F.d3n;
}

/* ---------- 第四天：差十公分 ---------- */

async function wheelDay(k) {
  const { g, F, say } = k;
  const again = !!F.d4;
  await k.begin('d4', '去配售站的路');
  g.time('day'); g.power(true); g.music('home'); g.show('scoot', true);
  if (!again) { k.add({ water: -2, food: -2, bat: 30, calm: -4 }, '又過了一天'); F.d4 = { stage: 'chair', has: !!F.clean }; }
  const P = F.d4;

  g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'seat1'); g.place('bro', 'town', 'benchSide');
  g.place('chen', 'town', 'chenDoor'); g.place('kai', 'town', 'cornerIn'); g.place('guard', 'shelter', 'middle'); g.place('an', 'shelter', 'stairs');
  g.show('wheel', P.stage === 'push' ? false : F.clean ? 'town' : P.has ? false : 'shelter');
  homeProps(k); townProps(k);
  k.hush('mom', '電早上來了一陣子，手機先充好了。', '跟奶奶說不用急。配售站會一直開著。');
  k.hush('dad', '我開車八年，教妳一句：轉彎前，先看路面。', '輪椅跟公車一樣。乘客舒服，最重要。');
  k.hush('bro', '我在幫鴿子排隊。牠們都不排。', '姊，奶奶那台有幾匹馬力？');
  k.hush('kai', '需要搬東西就喊我。我現在手很閒。', kaiNear(F) ? '我今天只傳了一句話，用嘴巴傳的。' : '我在看路。真的，只是在看路。');
  k.hush('an', '我幫外公數腳踏車。七台，八台，七台。', '輪椅的輪子比我高。');
  k.enter('town', async () => { g.music('town'); });
  g.lockDoor('school', '今天也停課。校門關著。');
  g.lockDoor('store', '紙條寫著：「賣完了。人在活動中心幫忙。」');
  g.lockDoor('center', '里長說：「等陳奶奶一起來。她的份我記著。」');

  const goal = (target, text) => g.goal(text || '推陳奶奶去活動中心，找平的路', target || null);
  const DOOR = { scene: 'town', spot: 'centerDoor' };

  /* 推輪椅 */
  const push = () => {
    P.stage = 'push'; g.music('town');
    g.lockDoor('home', '門口有一階。先送奶奶過去吧。');
    g.lockDoor('shelter', '下面是樓梯。先去活動中心。');
    g.lockDoor('center', '門口隔著一道路緣。先找平的路過去。');
    let found = false;   // 已經找到平的路
    const open = () => { found = true; g.lockDoor('center', null); goal(DOOR); };
    const said = new Set();
    k.push('chen', {
      onBump: k.wrap(async (kind) => {
        if (said.has(kind) || !['curb', 'scoot'].includes(kind)) return;
        said.add(kind);
        if (kind === 'curb') await say('qing', '十公分。走路的時候，我從來沒看過它。', 'worry');
        else { await say('chen', '這兩台機車，天天停這裡。我天天繞。'); if (!found) goal({ scene: 'town', spot: 'scoot' }, '叫人一起移機車，或換一條平的路'); }
      }),
      onZone: k.wrap(async (zone) => {
        if (zone === 'park' && !F.route) { open(); await say('chen', '走這裡對了。我年輕時就走這條。', 'smile'); }
        if (zone === 'front' && !F.route) {
          // 走馬路到了正門口，被最後一道路緣擋下來
          await say('qing', '門就在那裡。差十公分。', 'worry');
          await g.beat({ kind: 'lift', what: 'chair', n: 3, title: '一、二、三，抬上來', hint: '點一下，一起出力', says: { 1: '隊伍裡走出三個人', 2: '一人一角', 3: '上來了' } });
          F.route = 'lift';
          await say(null, '三個人，一人一角。沒有人問要不要幫忙。');
          k.emit('arrive');
        }
      }),
    });
    k.prop('town', 'scoot', async () => {
      if (F.route) return;
      g.place('kai', 'town', 'cornerIn');
      await say('kai', '來了來了！小宇，你抬那邊！', 'smile');
      await g.beat({ kind: 'lift', what: 'scoot', n: 3, title: '一、二、三，移過去', hint: '點一下，一起出力', says: { 1: '前輪動了', 2: '再一點', 3: '路變寬了' } });
      F.route = 'scoot';
      g.onProp('town', 'scoot', null); g.show('scoot', false); g.show('scootAside', true);
      await say('chen', '今天不用繞了。以後也不用。', 'smile');
      open(); g.save();
    });
    // 找不到路：先由奶奶提示，再久一點就直接指出來
    k.after(3, 'town', async () => { if (found || F.route) return; goal({ scene: 'town', spot: 'park' }, '推陳奶奶走公園石板路，那邊是平的'); await say('chen', '公園那條石板路是平的，我以前天天走。'); });
    k.after(40, 'town', async () => { if (!found && !F.route) goal({ scene: 'town', spot: 'park' }, '從公園穿過去，再到活動中心'); });
    k.enter('center', async () => {
      if (!F.route) { F.route = 'park'; await say('chen', '妳很會認路。比導航安靜。', 'smile'); }
      k.emit('arrive');
    });
    if (F.route) { g.show('scoot', false); g.show('scootAside', true); open(); } else goal();
    g.save();
  };

  const sit = async () => {
    if (F.clean) await say(null, '輪椅在門口。上面有字條：「那天搬出來的，我擦過了。阿昌。」');
    k.near('chen', 0, null);
    await g.turn(() => { g.cart(false); g.show('wheel', false); g.lockDoor('home', null); g.place('chen', 'town', 'wheel', 'wheel'); }); g.sfx('good');
    await say('chen', '我這輩子第一次有司機。妳有駕照嗎？', 'smile');
    if (F.chenHelped) await say('chen', '警報那天妳牽我，今天妳推我。我越來越省力了。', 'smile');
    push();
  };
  k.talk('chen', async () => {
    if (P.has) return sit();
    await say('chen', '我的腳今天不肯走。大樓那位阿昌，說他有一台輪椅。');
    g.goal('去大樓地下室找阿昌伯借輪椅', { who: 'guard' });
  });
  // 空輪椅一路推在手上，推到陳奶奶面前才放下
  const cart = () => {
    g.cart(true); g.lockDoor('home', '門口有一階。先把輪椅推去給陳奶奶。');
    k.near('chen', 2.2, () => sit());
  };
  k.hush('guard', '輪子我上過油了。推起來不會叫。', '用完放著，隨時有人要坐。');
  if (!P.has) k.talk('guard', async () => {
    await say('guard', '輪椅有！它在腳踏車後面的後面。');
    await say(null, '你們搬開四台腳踏車。它在最裡面，坐墊還是新的。');
    await g.turn(() => { g.show('wheel', false); g.place('qing', 'shelter', 'entry'); cart(); }); g.sfx('pick');
    await say('guard', '樓梯我幫妳抬。上去以後，換妳推。', 'smile');
    P.has = true; k.hush('guard', '輪子我上過油了。推起來不會叫。', '用完放著，隨時有人要坐。');
    g.goal('把輪椅推去陳奶奶家', { who: 'chen' }); g.save();
  });

  if (P.stage !== 'push') g.goal('去看看陳奶奶', { who: 'chen' });
  await k.cut(async () => {
    if (P.stage === 'push') { await g.warp('town', 'wheel'); g.place('chen', 'town', 'wheel', 'wheel'); push(); return; }
    if (again) { await g.warp('town', 'homeDoor'); g.music('town'); if (P.has && !F.clean) { cart(); g.goal('把輪椅推去陳奶奶家', { who: 'chen' }); } return; }
    await g.warp('home', 'entry');
    await say('mom', '雜貨店空了，活動中心有物資配售站。陳奶奶走不動，妳去看看。');
    if (F.food === 'two' || F.ama === 'text') k.near({ scene: 'home', spot: 'door' }, 1.6, async () => {
      if (F.ama === 'text') await say(null, '阿嬤回了一百二十個字，沒有標點。媽媽唸完，喘了一下。');
      if (F.food === 'two') await say('mom', '那包麵我還給凱哥了。他說早就忘了，又說他記得。', 'smile');
    });
  });
  await k.until('arrive');
  k.add({ calm: 8 });
  delete F.d4;
}

/* ---------- 第四天：隊伍還在 ---------- */

async function queueDay(k) {
  const { g, F, say, ask } = k;
  const again = !!F.d4q;
  await k.begin('d4q', '不用排隊的米');
  g.time('day'); g.power(true); g.music('queue');
  if (!again) F.d4q = { stage: 'line' };
  const P = F.d4q;
  const priv = F.kai === 'private';

  g.place('wu', 'center', 'chief'); g.place('chen', 'center', 'bench', 'wheel'); g.place('kai', 'center', 'entry'); g.place('lin', 'center', 'aide');
  g.crowd(P.stage === 'line' ? 'queue' : 'queueStay');
  g.lockDoor('town', '還沒輪到你。先排著吧。');
  k.look('center', 'board', ['公告板寫著：「物資配售站。每一家都登記，每一家都有。」', '下面有人補了一句：「我也有。」字很小。']);
  k.hush('wu', '慢慢來。桌子不會跑，我也不會跑。', '我今天寫字特別慢，怕又寫錯。');

  /* 排隊：跟誰聊天，隊伍就往前一格 */
  let n = 0;
  const heard = new Set();
  k.hush('chen', '我坐著，不急。', '他們跑起來，鞋子都沒有我的輪子快。');
  k.hush('lin', '我留下來。水還熱的。', '沒有架子可以補，我手好癢。');
  k.hush('kai', '我不跑。我現在會先想一下。', '腳啊腳，你先不要動。');
  const step = (id) => {
    if (heard.has(id) || P.stage !== 'line') return;
    heard.add(id); n++;
    if (n === 1) { g.crowd('queue2'); g.goal('排隊中。跟旁邊的人聊聊', null, { count: [1, 2] }); g.sfx('pick'); }
    else { g.crowd('queue3'); k.emit('rumor'); }
  };
  if (P.stage === 'line') {
    k.talk('chen', async () => { await say('chen', '以前買什麼都排隊。排久了，後面那個變成我先生。', 'smile'); k.hush('chen', '我坐著排，最舒服。', '他插隊過一次。我罵他，他就笑。'); step('chen'); });
    k.talk('lin', async () => {
      await say('lin', F.lin === 'limit' ? '我把妳那張「一家拿兩樣」剪開，變成號碼紙。一人一張。' : F.lin === 'rest' ? '我睡飽了，今天來倒水。一人一杯，喝完再排。' : '店空了，我就來幫忙。站著比坐著習慣。', 'smile');
      if (F.lin === 'rest' && !P.cup) { P.cup = true; k.add({ water: 1 }); g.save(); }
      k.hush('lin', '沒有架子可以補，我手好癢。', '那罐鳳梨在我包包裡。人在，店就在。'); step('lin');
    });
    k.talk('kai', async () => {
      await say('kai', F.kaiLoop ? '妳看，我把「繞一圈」那張圖放在口袋。想傳東西就拿出來看。' : priv ? '我今天是來排隊的，不是來講話的。……今天天氣不錯喔。' : '我排妳後面。妳放心，我今天很安靜。');
      k.hush('kai', '隊伍一直往前，我就不會想看手機。', '排隊原來可以認識人。'); step('kai');
    });
    g.goal('排隊中。跟旁邊的人聊聊', null, { count: [0, 2] });
    k.after(40, 'center', async () => { k.emit('rumor'); });
  }
  await k.cut(async () => {
    await g.warp('center', 'q6');
    if (P.stage === 'line') await say('wu', '慢慢來，每一家都登記，每一家都有。');
  });

  if (P.stage === 'line') {
    await k.until('rumor');
    let scout;
    await k.cut(async () => {
      g.goal(''); g.music('tense');
      k.hush('chen', '我坐著，不急。', '他們跑起來，鞋子都沒有我的輪子快。');
      k.hush('lin', '我留下來。水還熱的。', '跑得最快的那個，昨天說他膝蓋痛。');
      k.hush('kai', '我不跑。我現在會先想一下。', '腳啊腳，你先不要動。');
      await say(null, '門口有人喊：「路口有人發米，不用排隊！」');
      g.crowd('queueRun'); k.add({ calm: -8 }); await g.wait(1.4);
      await say('kai', priv ? '等一下！誰看到的？……你看，又是「大家」。' : '我的腳自己動了兩步。我把它叫回來了。', priv ? 'worry' : 'surprise');
      scout = F.scout = await ask([
        { t: '我跟凱哥去看，你們顧位子', v: 'me' },
        { t: '請凱哥跑一趟', s: '他腳最快', v: 'kai' },
        { t: '請里長用廣播問問看', v: 'wu' },
      ]);
      await say('kai', { me: '好，我陪妳。其他人留著，不用全部一起跑。', kai: '派一個人去看就好。不用全部的人一起跑。', wu: '先問清楚再動。我的腳同意。' }[scout], 'smile');
      if (scout === 'wu') {
        g.sfx('radio');
        await say('wu', '喂、喂。路口有沒有人？幫我看一下有沒有米。');
        await say(null, '喇叭沙沙響：「我在路口。這裡沒有米。有鴿子。」');
        g.crowd('queueStay'); g.music('queue');
      }
    });
    if (scout === 'me') {
      let seen = false;
      k.follow('kai', true); k.hush('kai', '我走妳旁邊。慢慢走，米又不會跑。', '到了先問是誰說的。這句我練過了。');
      g.show('pigeon', true); g.lockDoor('town', null); townProps(k);
      for (const [s, t] of [['home', '先去路口看米的事。'], ['store', '門關著。林阿姨在活動中心。'], ['school', '今天停課。校門關著。'], ['shelter', '先去路口看米的事。']]) g.lockDoor(s, t);
      g.lockDoor('center', '還沒看清楚呢。先去路口。');
      g.goal('去路口看看，真的有米嗎？', { scene: 'town', spot: 'pigeon' });
      k.enter('town', async () => { if (!seen) g.crowd('pigeon'); });
      k.near({ scene: 'town', spot: 'pigeon' }, 3.6, async () => { g.sfx('coo'); await say(null, '七個人圍著一個空紙箱。鴿子站在上面，像老闆。'); });
      k.prop('town', 'pigeon', async () => {
        if (seen) { g.sfx('coo'); await say(null, '鴿子換了一隻腳站。牠沒有要解釋。'); return; }
        seen = true; k.near({ scene: 'town', spot: 'pigeon' }, 0, null);
        await say(null, '你問是誰說的。每個人都指著旁邊那一個。');
        await say('qing', '繞一圈，又回到你。', 'smile');
        g.crowd('scatter'); g.lockDoor('center', null); g.music('queue');
        k.enter('center', async () => { k.follow('kai', false); k.emit('back'); });
        g.goal('回活動中心，位子還在', { scene: 'town', spot: 'centerDoor' });
      });
    } else if (scout === 'kai') {
      g.remove('kai');
      g.goal('等凱哥回來，先陪陪陳奶奶', { who: 'chen' });
      k.talk('chen', async () => { await say('chen', '他跑起來好像我家以前那隻鵝。', 'smile'); k.hush('chen', '不急。米又不會自己走路。'); k.emit('run'); });
      k.after(9, 'center', async () => { k.emit('run'); });
      await k.until('run');
      await k.cut(async () => { g.sfx('door'); g.place('kai', 'center', 'entry'); await say('kai', '報告，只有鴿子。牠也在等。', 'surprise'); });
      k.emit('back');
    } else {
      g.goal('大家走回來了。去問里長怎麼排', { who: 'wu' });
      k.talk('wu', async () => k.emit('back'));
    }
    await k.until('back');
    await k.cut(async () => {
      k.enter('center', null); k.enter('town', null); g.onTalk('wu', null);
      k.follow('kai', false); k.hush('kai', '我不跑。我現在會先想一下。', '腳啊腳，你先不要動。');
      g.lockDoor('town', '先把東西領好，再陪奶奶回家。');
      g.music('queue'); g.goal(''); g.crowd('queueStay');
      if (g.res.food < 2) { await say(null, '後面的人聽到你肚子叫，分了你半條吐司。'); k.add({ food: 1 }); }
      await say('wu', F.lin === 'limit' ? '跑掉的人回來了。號碼紙都還在，沒有人吵。那要站哪裡？' : '跑掉的人回來了，想站原來的位子。這個……', 'worry');
      F.queue = await ask([{ t: '照原來的順序站', v: 'back' }, { t: '請他們從後面排', v: 'end' }]);
      if (F.queue === 'back') { g.crowd('queue3'); await say(null, '大家把位子讓出來，像拉開一條拉鍊。'); } else {
        g.crowd('queueEnd');
        await say(null, '沒有人反對，也沒有人抬頭。');
        await say('chen', '最後面抱小孩的那位，來，先站我這裡。', 'smile');
      }
      P.stage = 'take'; g.save();
    });
  }

  /* 登記領取，再送奶奶回家 */
  if (P.stage === 'take') {
    g.goal('輪到你了，去桌前登記', { who: 'wu' });
    k.talk('wu', async () => {
      if (F.water === 1) await say(null, '阿伯站在你的位子上，替你佔著。他看到你，脫下帽子。');
      else if (F.water === 2 && !F.waterBack && !F.chenWater) await say(null, '前面還有一輪。你多等了一下，隊伍還是有到。');
      await say('wu', '這袋是妳家的，這袋是陳奶奶的。兩家都登記好了。', 'smile');
      k.add({ food: 4, water: 6 }); g.sfx('pick');
      k.hush('wu', '下一位！不用跑，桌子還在。', '今天零個錯字。因為我用印章。');
      P.stage = 'home'; k.emit('got'); g.save();
    });
    await k.until('got');
  }
  g.goal('推陳奶奶回家', { who: 'chen' });
  k.talk('chen', async () => k.emit('go'));
  await k.until('go');
  await k.cut(async () => {
    g.goal('');
    await g.turn(() => {
      g.crowd(null); g.time('dusk'); g.music('dusk'); g.show('pigeon', false);
      g.show('scootAside', F.route !== 'park');
      g.place('chen', 'town', 'chenDoor', 'wheel'); g.place('qing', 'town', 'chenDoor'); g.place('bro', 'town', 'wheel');
    });
    await say('chen', F.route === 'park' ? '妳帶的路，我記住了。明天我教別人走。' : '回來的路比較短。有人把路清過了。', 'smile');
    await say('bro', '姊，明天換我坐。', 'smile');
    k.add({ calm: 8 });
  });
  delete F.d4q;
}

/* ---------- 第五天，白天：入鏡 ---------- */

async function photoDay(k) {
  const { g, F, say, ask } = k;
  const again = !!F.d5;
  await k.begin('d5', '有車隊經過');
  if (!again) { k.add({ water: -2, food: -2, calm: -10 }, '又過了一天'); F.d5 = { stage: 'cams', done: [] }; }
  const P = F.d5;
  g.time(P.stage === 'home' ? 'dusk' : 'day'); g.power(true); g.music(P.stage === 'home' ? 'dusk' : 'town');

  g.place('bro', 'town', 'busStop'); g.place('wu', 'town', 'mirror'); g.place('kai', 'town', 'kerb'); g.place('chen', 'town', 'chenDoor');
  g.place('lin', 'store', 'keeper'); g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'seat1');
  g.lockDoor('school', '今天停課。校門關著。'); g.lockDoor('shelter', '阿昌伯和小安在睡午覺。');
  townProps(k);
  k.hush('wu', '不圍、不拍，看到了就離開。', '繩子我綁了三次。前兩次都綁到自己。');
  k.hush('kai', kaiNear(F) ? '我把手機放口袋，口袋拉鍊拉起來。這樣最保險。' : '我沒有要拍。我的手在口袋裡，妳看。', '有車經過，我就看天空。今天的雲很好看。');
  k.hush('chen', '年輕人搬東西，腰要直。我在這裡幫他們直。', '我不看。我煮了蔥湯，等你們。');
  k.hush('lin', '架子空的，我就擦架子。擦到會發亮。', '你們走路走裡面一點。');
  k.hush('bro', '我的臉已經準備好了。', '姊，鼻孔有乾淨嗎？');

  const goal = () => {
    if (P.stage === 'home') g.goal('天要黑了，回家', { scene: 'town', spot: 'homeDoor' });
    else if (P.stage === 'lead') g.goal('帶大家回公園，離開路邊', { scene: 'town', spot: 'park' });
    else g.goal('擋住鏡頭，帶他們往回走', ['cam1', 'cam2', 'cam3'].filter((c) => !P.done.includes(c)).map((spot) => ({ scene: 'town', spot })), { count: [P.done.length, 3] });
  };

  /* 三支手機，三張塞滿臉的照片 */
  const SPOT = { cam1: 'photoA', cam2: 'photoB', cam3: 'photoC' }, HOLDER = { cam1: 'x3', cam2: 'x4', cam3: 'x8' };
  const shoot = (cam) => async () => {
    P.done.push(cam); g.onProp('town', cam, null);
    if (P.done.length === 1) {
      await g.photo({ who: 'bro', mood: 'surprise', caption: '第一張：小宇的鼻孔', tilt: -4 });
      g.tag(HOLDER[cam]);
      await say(null, '他笑到把手機收起來，跟著你往回走。');
      goal(); g.save(); return;
    }
    if (P.done.length === 2) {
      await g.photo({ who: 'qing', mood: 'smile', who2: 'bro', caption: '第二張：兩個人擋得剛剛好', tilt: 3 });
      g.tag(HOLDER[cam]);
      await say('bro', '她說要洗出來，貼在冰箱上！她也跟我們走。', 'smile');
      goal(); g.save(); return;
    }
    g.place('wu', 'town', SPOT[cam]);
    await g.photo({ who: 'wu', mood: 'surprise', caption: '第三張：里長說他不是故意的', tilt: -2 });
    await say('wu', '看到了就離開，也不要拍。傳出去，他們的位置會被知道。');
    await say(null, '可是這支手機已經按了上傳，停在「傳送中」。');
    if (kaiNear(F)) { g.place('kai', 'town', SPOT[cam]); await say('kai', '我以前傳最快，現在攔最快。給我三秒。', 'smile'); } else await say('qing', '一起按取消。快！', 'surprise');
    await say(null, '沒有訊號，沒傳出去。這幾天第一次，大家覺得這樣很好。');
    F.photo = await ask([
      { t: '把剛剛的合照留下來', s: '電力少 2', v: 'keep' },
      { t: '全部刪掉，記在心裡', v: 'none' },
    ]);
    if (F.photo === 'keep') k.add({ bat: -2 });
    k.add({ calm: 6 }); g.tag(HOLDER[cam]);
    P.stage = 'lead'; g.save(); lead();
  };
  // 三個人都跟在後面了：一起離開路邊
  const lead = () => {
    goal(); g.lockDoor('home', '後面還跟著三個人。先帶他們回公園。');
    k.near({ scene: 'town', spot: 'park' }, 2.4, async () => {
      await say(null, '車聲遠了，鳥聲回來了。三個人把手機收進口袋。');
      P.stage = 'home'; g.save(); k.emit('home');
    });
  };
  if (P.stage === 'cams') for (const c of ['cam1', 'cam2', 'cam3']) if (!P.done.includes(c)) k.prop('town', c, shoot(c), true);

  if (P.stage === 'cams' || P.stage === 'lead') {
    g.show('hold', true); g.lockDoor('home', '繩子還拉著。先帶大家離開路邊。');
    await k.cut(async () => {
      await g.warp('town', 'busStop'); g.crowd('photo'); k.follow('bro', true); for (const c of P.done) g.tag(HOLDER[c]);
      if (!again) {
        g.frame('convoyFar', 1.05); g.ride('convoy');
        await say('wu', '車隊要過。不圍、不拍，看到了就離開。');
        await g.wait(3);
        g.frame(null);
      }
      if (P.stage === 'lead') lead(); else goal();
    });
    await k.until('home');
    await k.cut(async () => {
      g.crowd('scatter');
      await g.turn(() => { g.time('dusk'); g.music('dusk'); g.show('hold', false); g.lockDoor('home', null); });
    });
    k.hush('wu', '繩子收好了。這次只綁到一根手指。', '回家吧。今天的臉都很夠用。');
  } else { await k.cut(async () => { await g.warp('town', 'corner'); k.follow('bro', true); }); }
  goal();
  k.enter('home', async () => k.emit('in'));
  await k.until('in');

  /* 睡前：四樣東西各放一個地方，隨時可以拿起來換。提示和半夜真的發生的事一致 */
  const ORDER = ['torch', 'shoes', 'bag', 'dino'];
  const ASK = { torch: '手電筒放枕頭旁，半夜摸得到', shoes: '鞋子放地鋪邊，下床就能穿', bag: '避難包放門邊，出門順手背', dino: '恐龍隊長放避難包旁，一起出門' };
  const GOOD = { torch: ['putSofa'], shoes: ['putTable'], bag: ['putDoor'], dino: ['putDoor', 'putWater'] };
  const TIP = {
    torch: '手電筒放沙發旁吧。離妳的枕頭最近，坐起來就摸得到。',
    shoes: '鞋子放餐桌旁，就在地鋪邊，下床馬上能穿。',
    bag: '避難包放門邊吧。出門的時候，手一伸就背走。',
    dino: '隊長放門邊，坐避難包旁邊。放水桶旁也行，我拿水會帶牠。',
  };
  const put = { torch: null, shoes: null, bag: null, dino: null }, told = new Set();
  let held = 'torch';
  const at = (p) => ORDER.filter((x) => put[x] === p);
  // 門邊放得下避難包和恐龍隊長兩樣，其他地方一次一樣
  const fits = (it, p) => at(p).every((x) => p === 'putDoor' && it !== x && [it, x].every((y) => y === 'bag' || y === 'dino'));
  const nice = (x) => GOOD[x].includes(put[x]);
  const next = () => {
    if (held) g.goal(ASK[held], { scene: 'home', spot: GOOD[held][0] }, { count: [ORDER.filter((x) => put[x]).length, 4] });
    else g.goal('想換位置，就點一樣東西拿起來');
    g.action(held ? null : '擺好了，睡覺', bed);
  };
  const bed = async () => { g.action(null); F.put = { ...put }; k.emit('bed'); };
  const react = (it, p) => ({
    torch: ['qing', nice(it) ? '離枕頭最近，坐起來就摸得到。半夜的我，記得喔。' : `${PLACE[p]}。半夜要走幾步才拿得到，我要記得。`],
    shoes: ['mom', nice(it) ? '就在地鋪旁邊，下床就能穿。鞋頭朝外，很好。' : '鞋頭朝外。離地鋪近一點，會更好穿。'],
    bag: ['dad', nice(it) ? '這裡順手，背了就走。……是誰放了七本漫畫？喔，是我。' : '好重，是我的七本漫畫。放門邊的話，出門就能背。'],
    dino: ['bro', p === 'putDoor' ? (put.bag === p ? '隊長坐在避難包旁邊！牠說牠負責看包包。' : '門邊！隊長排第一，我排第二。') : p === 'putWater' ? '隊長負責看水！媽媽拿水的時候，會帶牠走。' : '隊長說這裡視野不錯。可是離門口有點遠。'],
  }[it]);
  const lay = () => { for (const p of Object.keys(PLACE)) k.prop('home', p, async () => {
    const it = held, was = it ? (fits(it, p) ? [] : at(p)) : at(p).slice(-1);   // 放不下：換成拿起原本那樣
    if (!it && !was.length) return;
    for (const x of was) put[x] = null;
    if (it) put[it] = p;
    held = was[0] || ORDER.find((x) => !put[x]) || null;
    g.show('put', { ...put }); g.sfx(it && nice(it) ? 'good' : 'pick');
    g.action(null);
    if (it && !told.has(it + p)) { told.add(it + p); await say(...react(it, p)); }
    if (held) { next(); return; }
    const more = ORDER.filter((x) => !nice(x));
    const v = await ask([
      { t: '就這樣，睡覺', s: more.length ? '這樣也行，記得就好' : '四樣都很順手', v: 'bed' },
      ...(more.length ? [{ t: '問媽媽哪裡更順手', s: '聽完可以再換', v: 'tip' }] : []),
      { t: '再換換看', s: '點東西就能拿起來', v: 'move' },
    ]);
    if (v === 'bed') { await bed(); return; }
    if (v === 'tip') for (const x of more.slice(0, 2)) await say('mom', TIP[x]);
    next();
  }, () => !!held && fits(held, p)); };
  await k.cut(async () => {
    g.goal(''); k.follow('bro', false); g.music('home');
    await g.turn(() => {
      g.time('night'); g.show('beds', true); g.lockDoor('town', '很晚了。今晚全家睡在一起。');
      g.place('qing', 'home', 'entry'); g.place('mom', 'home', 'seat2'); g.place('dad', 'home', 'seat1'); g.place('bro', 'home', 'tv');
    });
    await say('dad', '床都鋪到樓梯間這一頭了。離窗戶最遠，跟外面隔兩道牆最好。');
    await say('dad', '地下室也清出來了。半夜響就往下走。對面阿伯也說好了，我敲門他就出來。');
    if (g.res.water < 7) { await say('mom', '里長放了一壺水在門口。他說我們家的份，他記得。', 'smile'); k.add({ water: 4 }); }
    k.hush('dad', '昨晚我踢到桌角三次。貼了膠帶，換我去撞膠帶。', '地下室是阿昌伯來幫忙清的。以前只堆了紙箱。', '想想半夜起來，最先要拿哪一樣。');
    // 糧食夠，就分得出去；不夠，換別人想到你們
    if (g.res.food >= 4) {
      F.dish = await ask([{ t: '分一份晚餐給對面阿伯', s: '糧食少 2', v: 'give' }, { t: '今晚先留著自己吃', v: 'keep' }]);
      if (F.dish === 'give') { k.add({ food: -2, calm: 4 }); await say(null, '阿伯雙手接過去。過了一會兒，碗洗得很乾淨，放回門口。'); }
    } else { F.dish = 'got'; k.add({ food: 2 }); await say(null, '有人敲門。是對面的阿伯，端來一鍋粥，點點頭就回去了。'); }
    k.look('home', 'fridge', ['冰箱上貼著避難地圖。爸爸趁有網路時先查好、抄下來的。', '我們這棟、對面大樓、國小，爸爸各畫了一個圈。']);
    k.hush('mom', TIP.torch, TIP.shoes, TIP.bag, TIP.dino);
    k.hush('bro', '隊長要睡在看得到大家的地方。', '我睡中間，兩邊都有人。');
    lay(); next();
  });
  await k.until('bed');
  await k.cut(async () => { g.goal(''); for (const p of Object.keys(PLACE)) g.onProp('home', p, null); await say('mom', '小怡和她媽媽今晚也睡這棟。睡吧，明天的事，明天的我們會做。', 'smile'); });
  delete F.d5;
}

/* ---------- 第五天，半夜：摸黑點名 ---------- */

async function darkNight(k) {
  const { g, F, say } = k;
  const again = !!F.d5n;
  await k.begin('d5n', '半夜');
  if (!again) { k.add({ calm: -6 }); F.d5n = { at: 'home' }; }
  const P = F.d5n;
  const put = (F.put ||= { torch: 'putTable', shoes: 'putDoor', bag: 'putSofa', dino: 'putWater' });
  g.time('night'); g.power(false); g.show('blackout', true); g.show('drawn', true); g.music(null);
  g.lockDoor('town', '先牽好大家的手，再一起出門。');
  k.siren('night');

  if (P.at === 'home') await inBedroom();
  if (P.at !== 'b1') await onStairs();
  await inBasement();
  delete F.d5n;

  async function inBedroom() {
    const rest = { ...put }, got = new Set();
    if (F.dino === 'with') { rest.dino = null; got.add('dino'); }   // 續玩：隊長剛剛已經摸到了
    let lit = false, tries = 0;
    g.show('beds', true); g.show('put', rest); k.hand(0);
    g.place('dad', 'home', 'bedDad'); g.place('mom', 'home', 'bedMom');
    g.place('bro', 'home', 'bedBro', F.night === 'bro' ? 'idle' : 'sit');
    k.hush('dad', '不用怕，也不要停。拿到燈就走。', '桌角在左邊。我幫妳記得。');
    k.hush('mom', '我在這裡。妳摸得到我的聲音。', '手伸在前面，腳步踩穩。');
    k.hush('bro', '姊，我拉著妳的衣角。', '我在數羊。今天的羊很吵。');

    const hint = async () => {
      if (lit || P.hint) return;
      P.hint = true;
      g.goal('手電筒在哪？媽媽記得', { scene: 'home', spot: put.torch });
      await say('mom', `我記得妳睡前，把它放在${PLACE[put.torch]}。`);
    };
    const FEEL = {
      dino: '毛毛的，有牙齒。是隊長。牠不會亮，但是很鎮定。',
      shoes: '是鞋子。你一隻一隻穿好。',
      bag: '是避難包。你先把它背起來。',
    };
    for (const p of Object.keys(PLACE)) if (Object.values(rest).includes(p)) k.prop('home', p, async () => {
      const its = Object.keys(rest).filter((x) => rest[x] === p), it = its[0];   // 門邊可能有兩樣
      g.onProp('home', p, null);
      for (const x of its) { rest[x] = null; got.add(x); }
      g.show('put', { ...rest });
      if (it !== 'torch') {
        if (its.includes('dino')) { F.dino = 'with'; g.save(); }   // 已經在手上了，下樓就不會再問隊長在哪
        tries++; g.sfx('pick'); for (const x of its) await say(null, FEEL[x]);
        if (tries >= 3) await hint();
        return;
      }
      lit = true; k.hand(beam(k)); g.sfx('good');
      await say('qing', '找到了！白天的我，好可靠。', 'smile');
      await join();
    });
    // 燈亮了，家人馬上跟上來：不在屋裡點名，邊走邊數
    const order = ['bro', 'mom', 'dad'];
    const join = async () => {
      for (const w of order) { k.follow(w, true); k.hush(w, { bro: '抓緊了。妳往前走。', mom: '我在妳後面。', dad: '都跟上了。走吧。' }[w]); }
      if (got.has('dino')) await say('bro', '隊長妳幫我拿了！那我抓緊妳。', 'smile');
      else await say('dad', got.has('shoes') && got.has('bag') ? '都帶了。走，邊走邊數人。' : '鞋子和包包我們拿了。走，邊走邊數人。');
      g.goal('走，下樓到地下室', { scene: 'home', spot: 'door' });
      k.near({ scene: 'home', spot: 'door' }, 1.5, async () => k.emit('door'));
    };
    k.after(5, 'home', hint);
    await k.cut(async () => {
      await g.warp('home', 'bedMe');
      await say('dad', '是警報。拿了燈就下樓，我們都在。');
      if (F.night === 'bro') await say('bro', '我先醒的。我自己坐起來了。', 'smile');
      await say('qing', '燈……燈在哪裡？是我自己放的。', 'worry');
      g.goal('手電筒放在哪？你記得的');
    });
    await k.until('door');
    g.goal(''); P.at = 'f3'; g.save();
  }

  async function onStairs() {
    const FLOOR = { f3: 'f2', f2: 'f1', f1: 'b1' };
    k.hush('dad', '扶著牆，一階一階。', '走樓梯最實在。它不會停電。');
    k.hush('mom', '後面的有跟上嗎？有。好。', '踩穩了再換腳。');
    k.hush('bro', '一階，兩階，三階……我數到亂掉了。', '牆壁涼涼的。');
    const knockHim = async () => {
      g.sfx('knock');
      g.onProp('stair', 'door2', null); g.sfx('door');
      g.place('x1', 'stair', 'door2'); k.follow('x1', true); P.x1 = true;
      await say(null, '門馬上開了。睡前說好的，他鞋子穿好了，連帽子都戴了。');
      goal(); g.save();
    };
    const goal = () => (P.at === 'f3' && !P.x1 ? g.goal('順路敲一下對面阿伯的門', { scene: 'stair', spot: 'door2' }) : g.goal('往下走，到地下室', { scene: 'stair', spot: 'down' }));
    // 換一層樓：同一個樓梯間，換上那一層的樣子
    const arrive = (f) => {
      g.show('floor', f);
      if (f !== 'f3') k.g.onProp('stair', 'door2', null);
      g.place('qing', 'stair', 'top');
    };
    const down = async () => {
      if (P.at === 'f3' && !P.x1) { await say('mom', '說好的，順手敲一下阿伯的門。'); return; }
      const to = FLOOR[P.at];
      if (to === 'b1') { k.emit('b1'); return; }
      const lost = to === 'f2' && !['putDoor', 'putWater'].includes(put.dino) && !F.dino;
      await g.turn(() => { P.at = to; if (lost) { k.follow('bro', false); g.remove('bro'); } arrive(to); });
      if (lost) {
        await say(null, '你往後數。爸爸、媽媽、阿伯……少一個。');
        await say('bro', '我在三樓！隊長還在家！', 'worry');
        F.dino = await k.ask([{ t: '隊長負責看家，好不好？', v: 'guard' }, { t: '別急，我陪你慢慢走下來', v: 'hand' }]);
        g.place('bro', 'stair', 'top'); k.follow('bro', true);
        await say('bro', F.dino === 'guard' ? '那牠要記得鎖門。' : '好。隊長會等我。牠最會等了。', 'smile');
      } else if (to === 'f2' && !F.dino) {
        F.dino = 'with';
        await say('bro', put.dino === 'putWater' ? '隊長也來了！媽媽拿水，順手幫我帶的！' : '隊長也來了！我出門順手拿的！', 'smile');
      }
      goal(); g.save();
    };
    await k.cut(async () => {
      g.show('floor', P.at); k.hand(beam(k));
      for (const w of ['bro', 'mom', 'dad']) { g.place(w, 'stair', 'mid'); k.follow(w, true); }
      if (P.x1) { g.place('x1', 'stair', 'mid'); k.follow('x1', true); }
      if (P.at === 'f3' && !P.x1) k.prop('stair', 'door2', knockHim);
      k.prop('stair', 'down', down);
      await g.warp('stair', 'top');
      if (P.at === 'f3' && !P.x1) await say('dad', '扶著牆，一階一階。順路敲一下阿伯的門。');
      goal();
    });
    await k.until('b1');
    P.at = 'b1'; g.save();
  }

  async function inBasement() {
    g.goal('');
    k.siren(null);
    await k.cut(async () => {
      g.onProp('stair', 'down', null); g.onProp('stair', 'door2', null);
      await g.turn(() => {
        for (const w of ['bro', 'mom', 'dad', 'x1']) k.follow(w, false);
        g.show('floor', 'b1'); k.hand(0); g.music('shelter');
        for (const [w, s] of [['dad', 'wallA'], ['mom', 'wallB'], ['yi', 'wallC'], ['bro', 'wallD'], ['guard', 'wallE'], ['x1', 'wallF']]) g.place(w, 'stair', s, 'cover');
        g.place('qing', 'stair', 'wallMe', 'cover'); g.frame('roll', .74);
      });
      await say('dad', '靠牆坐好，手抱著頭，遮住眼睛耳朵。嘴巴開一點，像要說「啊」。');
      if (g.res.calm >= 65) F.lead = true;
      else {
        await say('mom', '媽媽就在妳旁邊。我先點名，妳慢慢吸氣，等一下換妳答。', 'smile');
        k.add({ calm: 8 });
      }
      await g.beat({ kind: 'roll', n: 7, says: { 1: '手還抱著頭', 2: '耳朵也遮好', 3: '嘴巴微微張開' }, who: ['dad', 'mom', 'bro', 'yi', 'guard', 'qing', 'x1'], names: ['爸爸', '媽媽', '小宇', '小怡', '阿昌伯', '小晴', '「在。」'], title: F.lead ? '小晴帶頭點名' : '媽媽帶頭點名', hint: '點一下，聽一個聲音' });
      k.hand(beam(k));
      await say(null, '「在。」是最後面的阿伯。五天了，你第一次聽見他說話。');
      F.dino ||= 'with';
      // 解除之前，大家都維持避難姿勢；挑一個人，坐在原位小聲說話
      g.goal('先不要起身，等解除聲');
      F.wait = await k.ask([{ t: '聽小宇小聲說一個笑話', v: 'joke' }, { t: '小聲問爸爸，那天怕不怕', v: 'bus' }, { t: '靠著小怡，陪她等', v: 'quiet' }]);
      if (F.wait === 'joke') { await say('bro', '為什麼手電筒很有禮貌？因為它會「照」顧大家。', 'smile'); await say(null, '黑暗裡有人笑了一聲。是阿昌伯。他笑得最久。'); }
      if (F.wait === 'bus') { await say('dad', '載四十二個人那天，其實我也很緊張。'); await say('dad', '後來有人問我要不要吃飯。我一吃，手就不抖了。', 'smile'); }
      if (F.wait === 'quiet') { await say('yi', '我媽說，今晚先睡你們這棟。還好。', 'smile'); await say(null, '後來你們就沒說話了。她的肩膀靠著你的肩膀。'); }
      g.music(null); g.allClear();
      await say('dad', '是解除。先別動，等它響完。', 'smile');
      await g.wait(5); k.siren(null);
      for (const w of ['dad', 'mom', 'bro', 'yi', 'guard', 'x1', 'qing']) g.pose(w, 'idle');
      g.goal('');
      await g.wait(.8);
      await say('dad', '響完了，現在才可以站起來。……我的腳還沒解除。', 'smile');
      k.add({ calm: 10 });
    });
  }
}

/* ---------- 第六天：一條街在走路 ---------- */

async function marchDay(k) {
  const { g, F, say, ask } = k;
  const again = !!F.d6;
  await k.begin('d6', '先住到國小');
  g.time('day'); g.power(true); g.music('home');
  if (!again) { k.add({ water: -2, food: -2, calm: -12 }, '又過了一天'); F.d6 = { stage: 'pack', took: [], join: [], gap: false, drink: false }; }
  const P = F.d6;
  g.show('myRadio', !P.took.includes('radio')); g.show('myPhoto', !P.took.includes('photo'));

  g.place('mom', 'home', 'kitchen'); g.place('dad', 'home', 'table'); g.place('bro', 'home', 'sofa'); g.place('wu', 'home', 'door');
  homeProps(k); g.onProp('home', 'radio', null);   // 收音機今天是要帶走的那一台

  /* 出門前把收音機和全家照帶上：直接去拿 */
  const pack = async () => {
    g.lockDoor('town', '收音機和全家照還沒帶齊。');
    k.hush('mom', '我帶冰箱上那張紙。大家的號碼都在上面。', '門窗關好了。湯鍋太大，它看家。');
    k.hush('dad', '我帶麥克風。它當過兩次手電筒了。', '我先過去佔位子。你們慢慢走。');
    k.hush('bro', F.dino === 'guard' ? '隊長昨晚都沒有睡。值班辛苦了，今天我抱牠。' : '隊長坐我的背包。牠暈車，我走慢一點。', F.map ? '我們畫的地圖我帶了。膠帶也帶了。' : '還可以再帶一樣？那我帶妳。');
    k.hush('wu', '避難包帶著，門鎖好，跟著現場的人走。', '不急。等全家都好了，再一起走。', '跟著現場的人走就對了。我也是跟著走。');
    // 兩樣都要帶：斷網要靠收音機，照片是捨不得的。先拿哪一個都可以
    const KEEP = { radio: ['keepRadio', '還有收音機，也帶上'], photo: ['keepPhoto', '還有全家照，也帶上'] };
    const left = () => Object.keys(KEEP).filter((w) => !P.took.includes(w));
    const todo = () => { const l = left(); g.goal(l.length === 2 ? '把收音機和全家照都帶上' : KEEP[l[0]][1], l.map((w) => ({ scene: 'home', spot: KEEP[w][0] })), { count: [P.took.length, 2] }); };
    const take = (w, line) => async () => {
      P.took.push(w); g.sfx('pick'); g.show(w === 'radio' ? 'myRadio' : 'myPhoto', false); g.onProp('home', KEEP[w][0], null);
      await say(...line);
      if (left().length) { todo(); g.save(); } else k.emit('packed');
    };
    if (!P.took.includes('radio')) k.prop('home', 'keepRadio', take('radio', ['dad', '好，斷網就靠它聽消息。晚上還可以放歌，小聲的那種。', 'smile']), () => '帶走收音機');
    if (!P.took.includes('photo')) k.prop('home', 'keepPhoto', take('photo', [null, '照片裡，小宇還沒有門牙。你把它夾在書裡。']), () => '帶走全家照');
    await k.cut(async () => {
      await g.warp('home', 'entry');
      if (!again) {
        await say('wu', '這幾棟要請技師看一看。今天先住國小體育館。');
        k.near('bro', 2, async () => { await say('bro', '是要露營嗎？', 'surprise'); await say('mom', g.res.food < 4 || g.res.water < 3 ? '差不多。包包裡只剩一點，到那邊先登記領東西。' : '差不多。沒有烤肉。', 'smile'); });
      }
      if (left().length) todo();
    });
    if (left().length) await k.until('packed');
    await k.cut(async () => {
      if (!F.meet) {
        await say('mom', '紙條再加一句。走散了，先去哪裡等？妳來選。');
        F.meet = await ask(Object.keys(MEET).map((v) => ({ t: MEET[v].name, v }))); F.meetLate = true; k.add({ calm: 4 });
      }
      await say(null, `門上貼好紙條：「我們在國小體育館。走散了，${MEET[F.meet].name}見。」`);
      P.stage = 'march'; g.save();
    });
  };
  if (P.stage === 'pack') await pack();

  /* 走到國小：經過誰，誰就加入 */
  const N = () => 3 + P.join.length + (P.join.includes('guard') ? 1 : 0);   // 小晴、小宇、媽媽，再加路上的人
  const goal = () => {
    const t = `（隊伍 ${N()} 人）`;
    if (!P.join.includes('chen')) g.goal('先去接陳奶奶' + t, { who: 'chen' });
    else if (!P.gap) g.goal('小路被紙箱擋住了，過去看看' + t, { scene: 'town', spot: 'gap' });
    else g.goal('帶大家走到國小' + t, { scene: 'town', spot: 'gateFront' });
  };
  const TAIL = {
    x1: [],
    yi: ['我把那句「我會到」貼在背包上。這樣後面的人都看得到。', '走慢一點。我想多看一下巷子。'],
    kai: ['後面的有跟上嗎？我負責數人頭。', '我今天走在中間。不是最前面，也不是最後面。'],
    chen: ['我坐著也算走路喔。', '前面那個馬尾，不要晃，我會頭暈。'],
  };
  const LINE = {
    yi: ['yi', '我跟妳走。紙條我也貼了，我爸看得懂我的字。'],
    kai: ['kai', '我把群組退到剩一個，叫「走路小心」。', 'smile'],
    chen: () => ['chen', F.route === 'park' ? '今天我指路，妳媽媽推。妳走前面。' : '有人把機車停好了。今天一路平的。', 'smile'],
    lin: ['lin', '鎮店的，要跟著店走。店就是我。', 'smile'],
    guard: ['guard', '小安牽好。……是他牽我，不是我牽他。', 'smile'],
  };
  const SHOP = { lin: ['我包包裡只有三樣：錢包、鑰匙、鳳梨。', '紙箱擋路？我搬了二十年紙箱。'], guard: [F.guard ? '警報那天妳站得很穩。我今天學妳，慢慢走。' : '這堆紙箱，搬開就是小路。', '傘我帶了十四把。一個人一把還有剩。'] };
  const tail = (w) => { k.follow(w, true); if (TAIL[w]?.length) k.hush(w, ...TAIL[w]); };
  const at = { x1: 'laundry', yi: 'gate', kai: 'mirror', chen: 'wheel', lin: 'storeDoor', guard: 'gapBottom' };
  const joining = (w) => async () => {
    if (P.join.includes(w)) return false;
    P.join.push(w); k.near(w, 0, null); g.sfx('good');
    if (w === 'x1') {
      await say(null, '阿伯站在門口，看著那盆花。他沒說話，也沒動。');
      F.plant = await ask([{ t: '花我幫你抱一段', v: true }, { t: '牽著他，慢慢走', v: false }]);
      if (F.plant) g.carry?.('x1');
      await say(null, F.plant ? '他把帽子脫下來，放在花盆上，一起交給你。' : '他一手抱花，一手牽你。手很大，很乾。');
    } else { const l = LINE[w]; await say(...(typeof l === 'function' ? l() : l)); }
    if (SHOP[w]) k.hush(w, ...SHOP[w]); else tail(w);
    if (w === 'chen') { k.prop('town', 'gap', gap); near('lin', 4.2); near('guard', 3.2); }
    goal(); g.save();
    return true;
  };
  const near = (w, r) => { if (P.join.includes(w)) return; k.talk(w, joining(w)); k.near(w, r, joining(w)); };
  // 小路的紙箱：一個傳一個
  const gap = async () => {
    if (P.gap) return;
    P.gap = true; g.onProp('town', 'gap', null);
    await g.turn(() => {
      g.show('gap', false); g.crowd('march');
      for (const w of ['lin', 'guard']) { if (!P.join.includes(w)) P.join.push(w); k.near(w, 0, null); }
      ahead();
    });
    await say(null, '大家排成一排，紙箱一個傳一個。小路通了。');
    goal(); drink(); g.save();
  };
  const ahead = () => {   // 林阿姨、阿昌伯和小安先走到前面等
    g.place('lin', 'town', 'gateFront'); g.place('guard', 'town', 'gateFront'); g.place('an', 'town', 'gateFront');
    k.hush('lin', '到了到了。我還沒喊累，我只是喘。'); k.hush('guard', '校門比我當年高。還是我變矮了。'); k.hush('an', '我們走成一條線了！像毛毛蟲。');
  };
  const drink = () => { if (!P.drink) k.near({ scene: 'town', spot: 'gapTop' }, 2.2, async () => {
    P.drink = true;
    if (g.res.water >= 6) {
      F.sip = await ask([{ t: '倒水給整隊喝', s: '水少 2，各自用自己的杯子', v: 'all' }, { t: '先留給陳奶奶和小安', s: '水少 1', v: 'save' }]);
      if (F.sip === 'all') { await say(null, '有人拿出環保杯，沒帶的就用紙杯。每個人都喝到了。'); k.add({ water: -2, calm: 8 }); } else { await say('chen', '倒我杯子裡，半杯就好。剩下的，倒給小安。', 'smile'); k.add({ water: -1, calm: 2 }); }
    } else { await say(null, '里長追上來，塞給你一瓶水和一疊紙杯：「倒出來，分著喝。」'); k.add({ water: 1 }); }
    g.save();
  }); };

  await k.cut(async () => {
    g.goal(''); g.lockDoor('town', null); g.music('walk');
    g.remove('wu'); g.remove('dad'); townProps(k);
    for (const w of ['x1', 'yi', 'kai', 'chen', 'lin', 'guard']) g.place(w, 'town', at[w], w === 'chen' ? 'wheel' : w === 'x1' && !P.join.includes(w) ? 'carry' : 'idle');
    g.place('an', 'town', 'gapBottom'); k.hush('an', '外公牽著我。我牽著青蛙。', '我們走成一條線了！像毛毛蟲。');
    g.place('bro', 'town', 'homeDoor'); g.place('mom', 'town', 'homeDoor');
    k.follow('bro', true); k.follow('mom', true);
    k.hush('bro', '隊伍長長的，我是第二節。', '前面的報數！二！'); k.hush('mom', '我推奶奶，妳帶路。', '後面的慢一點沒關係。');
    for (const [s, t] of [['home', '門鎖好了，紙條也貼了。走吧。'], ['store', '林阿姨把鐵門擦乾淨才關。'], ['center', '里長貼著紙條：「我在體育館。」'], ['shelter', '阿昌伯把燈關了，門也鎖好了。'], ['school', '等大家到齊，一起進去。']]) g.lockDoor(s, t);
    for (const w of ['chen', 'x1', 'yi', 'kai']) if (P.join.includes(w)) tail(w);   // 先排好隊再亮，續玩時才不會看到有人滑過來
    await g.warp('town', 'homeDoor');
    if (F.plant && P.join.includes('x1')) g.carry?.('x1');
    for (const w of ['lin', 'guard']) k.hush(w, ...SHOP[w]);
    near('x1', 2.4); near('yi', 2.4); near('kai', 3.2); near('chen', 2.8);
    if (P.join.includes('chen')) { if (P.gap) { g.show('gap', false); g.crowd('march'); ahead(); drink(); } else { k.prop('town', 'gap', gap); near('lin', 4.2); near('guard', 3.2); } }
    goal(); gate();
  });
  function gate() {   // 一定要接到陳奶奶，其他人會自己跟上
    k.near({ scene: 'town', spot: 'gateFront' }, 2.4, async () => {
      if (P.join.includes('chen')) { k.emit('gate'); return; }
      await say('mom', '到是到了。陳奶奶還在家門口等我們呢。');
      k.after(6, 'town', async () => gate());
    });
  }
  await k.until('gate');
  await k.cut(async () => {
    g.goal('');
    await g.turn(() => {
      ahead(); g.place('qing', 'town', 'gateFront');
      for (const w of ['bro', 'mom', 'x1', 'yi', 'kai', 'chen']) k.follow(w, false);
      g.lineup?.('gateFront', ['an', 'yi', 'qing', 'bro', 'chen'], ['guard', 'kai', 'lin', 'mom', 'x1'], [-1.05, -1.8]);   // 站在校門口的人行道上，不要停在馬路中間
      g.show('shopTop', false); g.frame('gate', .66, 1.1);
    });
    await g.wait(1.2);
    await say('bro', '姊，我數了兩遍。十個人，一個都沒少。', 'smile');
    await say('mom', '早上出門的時候，才三個人呢。', 'smile');
    await say('chen', '走，進去吧。今天每個人都走得很好。', 'smile');
    k.add({ calm: 6 });
  });
  delete F.d6;
}

/* ---------- 第六天，晚上：鋪床位 ---------- */

const NEXT = (a, b) => Math.abs(a - b) === 1;
// 每一戶睡得好不好；只看墊子號碼，所以怎麼排都算得出來
export function sleepWell(b) {
  return {
    guard: [1, 4, 5].includes(b.guard) && !NEXT(b.guard, b.kai),
    chen: [3, 4].includes(b.chen),
    kai: [2, 3].includes(b.kai) && !NEXT(b.guard, b.kai),
    yi: [3, 5].includes(b.yi),
  };
}

async function bedNight(k) {
  const { g, F, say, ask } = k;
  const again = !!F.d6g;
  await k.begin('d6g', '體育館的晚上');
  if (!again) F.d6g = { reg: false, beds: {}, asked: [], call: false };
  const P = F.d6g, beds = P.beds;   // beds：哪一戶睡幾號
  g.time('dusk'); g.power(true); g.music('home'); g.crowd('gym');
  g.lockDoor('town', '天快黑了。今晚就住這裡。');

  const HOUSE = {
    guard: { spot: 'stage', wish: [['guard', '小安要靠牆。還有……我會打呼。一點點。'], ['an', '不是一點點。']], good: '靠牆，又離大家遠。妳很懂我。', bad: '好。我今天盡量用鼻子安靜。', idle: ['我先說，打呼不是故意的。', '小安說我打呼像警報。解除的那種。'] },
    chen: { spot: 'deskFront', wish: [['chen', '我半夜要起來兩次。近一點，好不好？']], good: '廁所就在旁邊。這是頭等艙。', bad: '有點遠。沒關係，我當散步。', idle: ['墊子軟軟的。比我家的床年輕。', '蔥我帶來了。放在枕頭邊。'] },
    kai: { spot: 'board', wish: [['kai', '我淺眠，一根針掉下來都會醒。還有，我想睡喇叭前面，早上聽廣播。']], good: '喇叭就在前面！早上的消息，我第一個聽到。', bad: '這裡離喇叭有點遠。沒關係，早上再講給我聽。', idle: ['我先試躺。嗯，醒著。', '手機放在門口的充電區。睡覺的時候，不用一直看。'] },
    yi: { spot: 'watch', wish: [['yi', '我想睡看得到門的地方。']], good: '這裡好。門一開，我就看得到。', bad: '嗯……我把頭伸出來，還看得到一點點。', idle: ['我背包朝著門放。上面有字。', '門是關著的。可是沒有鎖。'] },
  };
  const WHO = Object.keys(HOUSE);
  const sit = (w) => { g.place(w, 'gym', `bed${beds[w]}a`, 'sit'); if (w === 'guard') g.place('an', 'gym', `bed${beds[w]}b`, 'sit'); };
  g.place('teacher', 'gym', 'desk');
  g.place('dad', 'gym', 'bed0a', 'sit'); g.place('mom', 'gym', 'bed0b', 'sit'); g.place('bro', 'gym', 'bed0c', 'sit');
  for (const w of WHO) if (beds[w]) sit(w); else { g.place(w, 'gym', HOUSE[w].spot, w === 'chen' ? 'wheel' : 'idle'); if (w === 'guard') g.place('an', 'gym', 'stage'); }
  k.hush('dad', '我佔到最中間。左右都是朋友。', '我試過了，躺下去就不想起來。');
  k.hush('mom', '我們家四個人，一格剛剛好。', '先幫大家安頓，再回來鋪被子。');
  k.hush('bro', '隊長睡我旁邊。牠說地板很有彈性。', '姊，籃球架下面可以露營嗎？');
  k.look('gym', 'board', ['名單一張一張排好。你找到全家的名字，寫在一起。', '有人在名單下面畫了一顆星星。']);

  /* 登記 */
  const registered = () => { k.hush('teacher', '需要什麼就來跟我說。被子還有。', '三十個學生，我今天遇到十九個。都長高了。'); };
  const reg = async () => {
    await say('teacher', '這裡是救濟站。先登記，家人來找才找得到。', 'smile');
    await say('teacher', '可以睡，可以領東西，可以打電話。心裡悶，也可以找人聊。');
    await say(null, '小怡寫完名字，又在旁邊加了三個字：「等爸爸」。');
    if (g.res.food < 4) { await say('teacher', '妳家剩得不多，這份先拿去。吃飽了，再來幫我鋪床。', 'smile'); k.add({ food: 2 }); }
    F.reg = P.reg = true; k.add({ food: 2, water: 4, bat: 20 }); g.sfx('note');
    registered(); open(); goal(); g.save();
  };

  /* 帶人去挑墊子 */
  let lead = null;
  // 帶著人的時候只有空墊子能點，路過有人的墊子不會一直被攔下來
  let laid = false;
  const mats = () => { laid = true; for (let i = 1; i <= 5; i++) { const taken = () => WHO.some((w) => beds[w] === i); if (lead && taken()) g.onProp('gym', 'bed' + i, null); else k.prop('gym', 'bed' + i, seat(i), () => !!lead && !taken()); } };
  const goal = () => {
    if (laid) mats();
    const n = WHO.filter((w) => beds[w]).length;
    const NAME = { guard: '阿昌伯', chen: '陳奶奶', kai: '凱哥', yi: '小怡' }, rest = WHO.filter((w) => !beds[w]);
    if (!P.reg) g.goal('先去登記桌寫名字', { who: 'teacher' });
    else if (lead) g.goal(`幫${NAME[lead]}挑一張空墊子`, [1, 2, 3, 4, 5].filter((i) => !WHO.some((w) => beds[w] === i)).map((i) => ({ scene: 'gym', spot: 'bed' + i })), { count: [n, 4] });
    else if (n < 4) g.goal(`問${rest.map((w) => NAME[w]).join('、')}想睡哪裡`, rest.map((who) => ({ who })), { count: [n, 4] });
    else if (!P.call) g.goal('去公用電話，打給阿嬤', { scene: 'gym', spot: 'phone' });
    else g.goal('都好了。跟老師說可以關燈了', { who: 'teacher' });
    if (P.reg && n === 4 && !lead) k.talk('teacher', async () => {
      if (!P.call && !await ask([{ t: '可以關燈了', v: 1 }, { t: '我先打個電話給阿嬤', v: 0 }])) return;
      k.emit('lights');
    }); else if (P.reg) registered();
  };
  const pickUp = (w) => { delete beds[w]; lead = w; g.place(w, 'gym', w === 'chen' ? 'entry' : HOUSE[w].spot, w === 'chen' ? 'wheel' : 'idle'); k.follow(w, true); if (w === 'guard') { g.place('an', 'gym', HOUSE[w].spot); k.follow('an', true); } };
  const ready = (w) => k.talk(w, async () => {
    if (lead === w) { await say(w, HOUSE[w].wish[0][1]); return; }
    if (lead) { await say(w, '一個一個來，我不急。'); return; }
    if (beds[w]) {   // 已經坐下的，可以再換
      if (!await ask([{ t: '換一張墊子看看', v: 1 }, { t: '就坐這裡', v: 0 }])) return;
      pickUp(w); goal(); return;
    }
    lead = w; k.follow(w, true); if (w === 'guard') k.follow('an', true);
    if (!P.asked.includes(w)) { P.asked.push(w); for (const l of HOUSE[w].wish) await say(...l); }
    goal();
  });
  const seat = (n) => async () => {
    const old = WHO.find((w) => beds[w] === n);
    if (!lead) {
      if (!old) await say(null, { 1: '這張在牆角，離大家最遠。', 2: '這張在舞台前面，旁邊有一個大喇叭。', 3: '這張在正中間。前面有喇叭，也看得到門。', 4: '這張離廁所最近，也靠著牆。', 5: '這張看得到大門，靠著牆。' }[n]);
      else { await say(null, '墊子上有人了。跟他說說話，可以換位子。'); }
      return;
    }
    if (old) { await say(null, '這張有人了。換一張空的吧。'); return; }
    const w = lead; lead = null; beds[w] = n;
    k.follow(w, false); if (w === 'guard') k.follow('an', false);
    sit(w);
    const ok = sleepWell({ guard: 0, kai: 9, ...beds })[w], near = w === 'kai' && !ok && [2, 3].includes(n);
    g.sfx(ok ? 'good' : 'pick');
    await say(w, near ? '喇叭在前面！……等一下，隔壁那位，是不是說他會打呼？' : HOUSE[w][ok ? 'good' : 'bad'], ok ? 'smile' : near ? 'worry' : 'calm');
    goal(); g.save();
  };
  const open = () => {
    for (const w of WHO) ready(w);
    mats();
    k.prop('gym', 'phone', phone);
  };
  for (const w of WHO) k.hush(w, ...HOUSE[w].idle);
  k.hush('an', '籃框好高。青蛙跳不上去。', '外公打呼，我就知道他在。');

  /* 公用電話 */
  const phone = async () => {
    if (P.call) { await say(null, '電話旁邊貼著：「一人三分鐘，想念不限時。」'); return; }
    P.call = true;
    await say('ama', F.ama === 'text' ? { safe: '妳傳的「我們都平安」，阿嬤拿給整條街的人看。', me: '妳傳「阿嬤，我是小晴」。傻孩子，我當然知道是妳。', brush: '妳說小宇有刷牙。他現在還有嗎？叫他來聽。' }[F.amaText] || '是小晴！阿嬤等這通等好久。' : '電真的寄不過去。阿嬤去問過郵局了。', 'smile');
    await say('qing', '我們今天住體育館，全家都在。阿嬤，妳不要擔心。', 'smile');
    k.add({ calm: 6 });
    if (F.kaiPlan && lead !== 'kai') await say('kai', '換我。媽，我寫的信還沒到，人先到。是我。', 'smile');
    goal(); g.save();
  };

  if (P.reg) { registered(); open(); } else k.talk('teacher', reg);
  if (F.frog === 'found') k.near('an', 2.4, async () => { if (F.frog === 'found') await giveFrog(k); });
  k.after(40, 'gym', async () => { if (P.reg && !lead && WHO.some((w) => !beds[w])) goal(); });
  goal();
  await k.cut(async () => {
    await g.warp('gym', 'entry');
    if (again) return;
    await say('mom', '這就是今天的家。地板好亮。');
    if (F.yi === 'sit') await say('yi', '妳的墊子我鋪好了。那天妳陪我坐，今天換我。', 'smile');
  });
  await k.until('lights');

  /* 熄燈 */
  F.beds = { ...beds };
  const ok = sleepWell(beds);
  F.sleep = Object.values(ok).filter(Boolean).length;
  await k.cut(async () => {
    g.goal(''); g.sfx('low');
    await g.turn(() => {
      g.time('night'); g.show('dim', true); g.crowd('gymNight'); g.music('quiet');
      for (const w of ['chen', 'kai', 'yi', 'guard']) { g.onTalk(w, null); g.place(w, 'gym', `bed${beds[w]}a`, 'lie'); }
      g.place('an', 'gym', `bed${beds.guard}b`, 'lie');
      for (const [w, s] of [['dad', 'a'], ['mom', 'b'], ['bro', 'c']]) g.place(w, 'gym', 'bed0' + s, 'lie');
      g.remove('teacher'); g.place('qing', 'gym', 'bed0d');
      g.show('wallphoto', F.photo === 'keep' ? 'nose' : true);
    });
    g.sfx('snore'); await g.wait(1.4); g.sfx('snore');
    const said = [];
    if (F.sleep === 4) said.push([null, '全館都睡著了。只有打呼聲醒著。']);
    else {
      if (NEXT(beds.guard, beds.kai)) said.push(['kai', '我現在知道，什麼叫一點點了。', 'worry']);
      if (!ok.chen) said.push([null, '陳奶奶起來兩次。兩次都有人起來牽她。']);
      if (!ok.yi) said.push([null, '小怡把墊子轉了半圈。「這樣就看得到門了。」']);
      if (!said.length) said.push([null, '打呼聲一高一低。大家翻了身，又慢慢睡著。']);
    }
    for (const l of said.slice(0, 2)) await say(...l);
    k.add({ calm: F.sleep === 4 ? 12 : 6 });
    await say(null, '全家照貼在墊子旁邊，收音機放著很小聲的歌。這裡就像房間。');
    if (F.photo === 'keep') await say(null, '牆上還有那張鼻孔照。有人經過，偷笑了一聲。');
    g.place('yi', 'gym', 'watch', 'sit');
  });

  /* 睡不著：去陪小怡看門，或直接睡 */
  for (const w of ['dad', 'mom', 'bro', 'chen', 'kai', 'guard', 'an']) g.idle(w, ['呼……呼……']);
  for (let i = 1; i <= 5; i++) g.onProp('gym', 'bed' + i, null);
  g.onProp('gym', 'phone', null);
  k.talk('mom', async () => { await say('mom', '睡不著？去小怡那邊坐一下，再回來睡。'); });
  k.talk('yi', async () => {
    g.goal(''); await g.walk('qing', 'watchSide'); g.place('qing', 'gym', 'watchSide', 'sit'); g.frame('watchSide', .56);
    await g.wait(1);
    await say('yi', '他如果回家，家裡沒有人耶。', 'worry');
    await say('qing', '那我們想辦法告訴他，我們在這裡。');
    await g.wait(1.2);
    k.emit('sleep');
  });
  g.goal('小怡還醒著。去她旁邊坐一下', { who: 'yi' });
  await k.until('sleep');
  delete F.d6g;
}

/* ---------- 第七天：青蛙引路 ---------- */

async function frogDay(k) {
  const { g, F, say } = k;
  const again = !!F.d7;
  await k.begin('d7', '平常的路封了');
  if (!again) { k.add({ water: -2, food: -2, calm: -8 }, '又過了一天'); F.d7 = { stage: 'fold', extra: 0 }; delete F.trail; }
  const P = F.d7;
  g.time('day'); g.power(true); g.music('home'); g.show('closed', true); g.show('gap', false); g.show('wallphoto', F.photo === 'keep' ? 'nose' : true);
  k.door('school', 'gym', '國小體育館');

  g.place('teacher', 'gym', 'desk'); g.place('wu', 'gym', 'board'); g.place('an', 'gym', 'foldA'); g.place('guard', 'gym', 'bed1d', 'sit');
  g.place('chen', 'gym', 'bed4a', 'sit'); g.place('kai', 'gym', 'phone'); g.place('mom', 'gym', 'bed0b', 'sit'); g.place('lin', 'gym', 'stage');
  g.place('bro', 'gym', 'bed0c'); g.place('yi', 'gym', 'watch');
  k.hush('teacher', '名單我唸了三遍。一個字都沒漏。', '路上小心。封起來的地方，繞過去就好。');
  k.hush('mom', '去吧。中午以前回來喝湯。', '妳爸出門前，把帽子擦了兩次。');
  k.hush('guard', F.sleep === 4 ? '大家都說睡得很好。那我打呼應該是改掉了。' : '昨晚誰在打呼？……喔，是我。', '小安教摺紙很兇。妳要小心。');
  k.hush('chen', '我摺了一隻，看起來像餃子。', '有人要回來，路就要亮一點。');
  k.hush('kai', '我第一次傳東西傳得這麼慢。一張紙，一隻青蛙。', '摺壞的那隻，我說牠是青蛙的表哥。');
  k.hush('an', '摺的時候不能急。牠會知道。', '外公摺的那隻，只會往後跳。');
  k.hush('lin', '今天的青蛙，一家不限兩隻。', '我摺紙袋二十年，手比腦快。');
  k.hush('bro', '姊，我口袋有作業紙。隨時可以犧牲。', '第一隻要給隊長聞一下。');
  k.hush('yi', '「我會到」。原來後面是「站牌」。', '他認得我的字。他一定認得青蛙。');
  k.look('gym', 'board', ['名單多了一張新的。港邊那一頁，有人畫了星星。']);

  /* 錯字公告摺成青蛙 */
  const fold = async () => {
    await say('wu', '「請勿驚荒」，三十七張。終於有用了。', 'smile');
    g.crowd('fold'); g.show('fold', true);
    await g.beat({ kind: 'fold', n: 4, title: '摺一隻青蛙', hint: '點一下，摺一下', says: { 1: '先對摺，再對摺', 2: '兩個角往中間', 3: '腳摺出來了', 4: '壓一下尾巴，跳起來了' } });
    F.frogs = Math.min(10, 7 + (F.frog === 'back' ? 1 : 0) + (F.sleep >= 3 ? 1 : 0) + (F.chenDinner || F.lit?.includes('chen') ? 1 : 0));
    await say('an', `我是教練。要跳得起來才算。……合格的有 ${F.frogs} 隻。`, 'smile');
    P.stage = 'lay'; k.emit('folded'); g.save();
  };

  if (P.stage === 'fold') {
    g.lockDoor('town', '還沒想好怎麼告訴他。先跟大家商量。');
    k.talk('wu', fold); k.prop('gym', 'pile', fold);
    await k.cut(async () => {
      g.place('dad', 'gym', 'entry');
      await g.warp('gym', 'bed0d');
      if (again) { g.remove('dad'); return; }
      await say('teacher', '港邊傳來名單。有個人的備註，寫得特別長。');
      await say(null, '「女兒怕黑。我會到站牌，請留一盞燈給她。」');
      await say('yi', '可是我們不在巷子了，路也封了。他會走錯。', 'worry');
      await say('dad', '我去開車接他們到站牌。後面那段路，交給你們。', 'smile');
      g.sfx('door'); g.remove('dad');
    });
    g.goal('用什麼當路標？問問里長那疊紙', { who: 'wu' });
    await k.until('folded');
    k.hush('wu', '第一次有人搶著要我的錯字。', '剩下的我留著。說不定還會驚荒。');
    k.prop('gym', 'pile', async () => say(null, '還剩一疊錯字。每一張都很有潛力。'));
  }

  /* 鋪路：站在上一隻，要看得到下一隻 */
  await k.cut(async () => {
    g.lockDoor('town', null); g.lockDoor('gym', '先把青蛙排好，再回來。');
    for (const [s, t] of [['home', '門口在檢查，先繞別條路。'], ['store', '店關著。店長在體育館。'], ['center', '里長在體育館。桌子今天休息。'], ['shelter', '門鎖著。阿昌伯在體育館。']]) g.lockDoor(s, t);
    townProps(k); k.enter('shelter', null);
    k.follow('bro', true); k.follow('yi', true);
    if (again && P.stage === 'lay') { const l = F.trail?.[F.trail.length - 1]; await g.warp('town', l ? { x: l.x, z: l.z } : 'gateFront'); g.music('walk'); }   // 回到最後一隻青蛙旁邊
  });
  k.enter('town', async () => { g.music('walk'); });
  if (F.yi === 'copy') k.near({ scene: 'town', spot: 'mirror' }, 3.4, async () => { await say('yi', '我們貼的公告還在。三張都在。', 'smile'); });
  k.near({ scene: 'town', spot: 'gapBottom' }, 2.6, async () => { g.sfx('coo'); await say(null, '一隻鴿子跟在後面走。牠可能以為青蛙是餅乾。'); });
  if (!F.trail?.length) {
    g.goal('先走到公車站牌', { scene: 'town', spot: 'busStop' });
    k.near({ scene: 'town', spot: 'busStop' }, 1.9, async () => {
      await say('yi', '他會從這裡下車。站在一隻青蛙旁邊，要看得到下一隻。');
      if (F.map) await say('bro', '我帶了地圖。妳放一隻，我就畫一隻。', 'smile');
      k.emit('stop');
    });
    await k.until('stop');
  }
  g.goal('從站牌排到國小，一隻看得到下一隻', { scene: 'town', spot: 'schoolDoor' });
  k.hush('bro', '這隻放得好。牠看起來很會指路。', '太遠了我會喊。我眼睛很好。');
  k.hush('yi', '我蹲下來看過了，看得到上一隻。', '再一隻，再一隻就到了。');
  let empty = 0;
  // 每一隻都有來源。前幾天幫過的人，摺的排在前面
  const from = [F.frog === 'back' && '小安還給你的那一隻。牠最會帶頭。', (F.chenDinner || F.lit?.includes('chen')) && '陳奶奶摺的，看起來像餃子。', F.sleep >= 3 && '阿昌伯摺的。昨晚大家睡得好，他多摺了一隻。',
    '里長摺的。肚子上寫著「驚荒」。', '凱哥摺的。他說這隻是青蛙的表哥。', '林阿姨摺的，折線跟紙袋一樣直。', '江老師摺的，端端正正，像在排隊。', '小怡摺的，朝著國小的方向。', '小安摺的，跳得最高。', '媽媽摺的，翻過來是購物清單。'].filter(Boolean);
  // count 是青蛙總數，已經放在 list 裡的也算在內
  const list = await k.trail({
    from: 'busStop', to: 'schoolDoor', max: 7, count: F.frogs + (P.extra || 0), list: F.trail || [],
    onLay: (i) => from[i],
    onEmpty: async () => {
      P.extra++; g.save();
      if (empty++ < 2) await say('bro', ['我還有！用作業紙摺的。數學那一頁。', '還有國語那一頁。老師會懂的。'][empty - 1], 'smile');
      return 1;
    },
  });
  if (list?.length) F.trail = list;
  F.spare = Math.max(0, Math.min(6, F.frogs + P.extra - (list?.length || 0)));   // 剩下的，小安拿去校門口排
  await k.cut(async () => {
    g.goal(''); g.sfx('good');
    await g.turn(() => { g.place('qing', 'town', 'busStop'); });
    await say(null, '小怡把那張寫著「我會到」的紙，也摺成一隻，放在站牌下。');
    await say('yi', '這隻排第一個。他一下車就會看到。', 'smile');
    if (F.spare) await say('bro', `剩下${cnt(F.spare)}隻，小安說要排在校門口當迎賓。`, 'smile');
    k.add({ calm: 8 });
  });
  delete F.d7;
}

/* ---------- 第七天，傍晚：我會到 ---------- */

// 幫過最多的鄰居，提著燈站在最暗的那一段
function lampFriend(F) {
  const n = {
    chen: !!F.chenRadio + !!F.chenHelped + !!F.chenDinner + !!F.chenWater + !!F.lit?.includes('chen'),
    kai: (F.kai === 'private') + !!F.kaiOk + !!F.kaiPlan + !!F.returnNoodle,
    x1: (F.food === 'share') + !!F.bowl + (F.water === 1) + !!F.waterBack + !!F.plant,
    guard: !!F.clean + !!F.guard + (F.frog === 'back') + !!F.lit?.includes('shelter'),
  };
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0];
}

async function homecoming(k) {
  const { g, F, say, ask } = k;
  await k.begin('d7n', '傍晚');
  const P = (F.d7n ||= { stage: 'bus' });
  g.power(true); g.show('closed', true); g.show('gap', false); g.show('fold', true); g.show('wallphoto', F.photo === 'keep' ? 'nose' : true);
  k.door('school', 'gym', '國小體育館');

  // 長桌：每個人都帶了一樣東西來。正中間靠鏡頭的位子空著，菜才看得到
  const dress = () => {
    g.time('night'); g.crowd('feast'); g.show('table', true); g.show('mats', false); g.show('fold', false); g.show('flower', !!F.plant); g.show('dish', !!F.bring);
    for (const [w, s] of [['mom', 't1'], ['bro', 't2'], ['yi', 't4'], ['sea', 't5'], ['dad', 'feastDad'], ['an', 'feastAn'], ['guard', 'feastGuard'], ['x1', 'feastBy'], ['lin', 'feastLin'], ['kai', 'phone'], ['wu', 'feastWu'], ['teacher', 'feastTeacher']]) g.place(w, 'gym', s);
    g.place('chen', 'gym', 'deskFront', 'wheel');
    for (const w of ['mom', 'dad', 'bro', 'yi', 'sea', 'chen', 'an', 'lin', 'guard', 'x1', 'wu']) g.mood(w, 'smile');
  };
  for (const [s, t] of [['home', '今晚住體育館。家再等我們一下。'], ['store', '店長在體育館，忙著擺鳳梨。'], ['center', '里長在體育館。'], ['shelter', '門鎖著。大家都在體育館。']]) g.lockDoor(s, t);

  if (P.stage === 'bus') {
    g.time('dusk'); g.music('dusk'); g.lockDoor('gym', '先等車來。');
    await k.cut(async () => {
      g.show('stop', false);   // 候車亭會擋住車門，這一段先收起來
      g.show('truck', false);  // 路邊那台貨車開走了，公車才停得進來
      g.place('yi', 'town', 'gateSide'); g.place('bro', 'town', 'meetC');
      await g.warp('town', 'meetB');
      await say('bro', '小怡在校門口等。她說，怕她爸找不到門。');
      g.frame('arrive', .72, .9);
      await g.ride('busIn'); g.sfx('horn');
      g.place('sea', 'town', 'busDoor'); g.crowd('busOff');
      await g.wait(1.2); g.place('dad', 'town', 'busSide');
      await g.wait(.8);
      await say(null, '下車的人看看四周。路跟出門的時候不一樣了。');
      g.frame(null);
    });
    k.hush('dad', '全車平安。後面那段，換你們帶路。'); k.hush('yi', '我站在這裡等。他跟著青蛙走，就會看到我。', '你們去接他。我把這裡的青蛙排直。'); k.hush('sea', '請問……這隻青蛙，是誰放的？');
    k.talk('bro', async () => k.emit('look'));
    g.goal('小宇指著地上。過去看看', { who: 'bro' });
    await k.until('look');
    await k.cut(async () => {
      g.goal('');
      g.cinema(true); g.frame('peer', .44, .5);
      await g.walk('sea', 'frogSide'); g.pose('sea', 'peer', .95);
      await g.wait(1.3);
      await say(null, '第一個人蹲下來，看見一隻青蛙。再抬頭，前面還有一隻。');
      g.pose('sea', 'idle', -.9); await g.wait(.7);
      // 大家照著玩家鋪的路，一隻一隻走回來；全程不出字
      await g.turn(() => { g.show('bus', false); g.remove('dad'); g.place('bro', 'town', 'seeA'); if (F.spare) g.place('an', 'town', 'gapTop'); });   // 公車開走了，路上空出來
      g.music('hope');
      await g.trailWalk('sea', { to: 'reunion', cut: 1.3, helpers: [lampFriend(F)], start: () => { g.place('qing', 'town', 'seeB'); if (F.spare) g.place('an', 'town', 'seeC'); for (const w of ['qing', 'bro', 'yi', 'an']) g.mood(w, 'smile'); } });
      // 等了七天的一刻：爸爸蹲下來，兩張臉都看得到；開口時也不換鏡頭
      await g.hug('yi', 'sea', { kneel: true, at: 'reunion', stay: true, k: .31, north: 1.45, tall: { k: .4, up: 1.0, x: -.2 } });
      await g.wait(.7);
      // 高潮之後才開口。第一隻是小怡用那張紙摺的，所以比玩家放的多一隻
      await say('sea', `我數了，${cnt((F.trail?.length || 6) + 1)}隻。第一隻上面，是我寫的字。`, 'smile');
      await say('yi', '你那句話，寫了五天才寫完。', 'smile');
      await say('sea', '訊號斷了。後面那一段，我用走的。', 'smile');
      P.stage = 'feast';
      await g.turn(() => { g.frame(null); dress(); g.music('home'); g.cinema(false); });
      k.add({ calm: 20 }); g.save();
    });
  } else {
    await k.cut(async () => { dress(); g.music('home'); await g.warp('town', 'gateFront'); });
  }
  g.lockDoor('gym', null);
  g.goal('大家都進去了。去吃晚餐', { scene: 'town', spot: 'schoolDoor' });
  k.enter('gym', async () => { g.lockDoor('town', '外面天黑了。大家都在裡面。'); await say('yi', '晚餐是泡麵。我爸不准煮。', 'smile');
    // 阿伯第二次開口
    g.goal(''); g.frame('feastTalk', .92, .7);
    await say('x1', '這裡……有人坐嗎？');
    await say('bro', '有啊。你。', 'smile');
    g.place('x1', 'gym', 'feastX'); g.mood('x1', 'smile'); g.sfx('good'); await g.wait(1.4); g.frame(null);
    k.emit('gym'); });
  await k.until('gym');
  k.hush('dad', '全車平安。晚餐是大家湊的，來坐。', '我按喇叭的時候，手有一點抖。只有一點。', '這條線我開八年，今天最好開。');
  k.hush('mom', '每一家都帶了一樣。湊起來剛好一桌。', '先去跟大家說說話，湯還燙。');
  k.hush('yi', '他真的走過來了。一隻一隻走過來的。', '我今天可以睡很熟。');
  k.hush('sea', '謝謝妳那天幫我把話帶到。只有半句，妳也帶到了。', '我煮的泡麵真的有那麼難吃？');
  k.hush('chen', ...(F.sip === 'save' ? ['路上那半杯水，妳留給我和小安。今天換我幫妳盛湯。'] : []), F.chenDinner ? '蔥來了。上次說這次可以吃，這次是真的。' : '我帶了蔥。整條街的麵，都要靠它。', ...(F.chenRadio ? ['收音機剛剛唸出我們這條街的名字，還說了謝謝。'] : []), '妳看，一張桌子坐得下一條街。');
  k.hush('x1', F.dish === 'give' ? '那天晚上的飯，還是熱的。' : F.bowl ? '妳那碗湯，我記得。' : '人多，吃飯才香。', F.plant ? '花，一起聞。' : '帽子今天可以拿下來了。');
  k.hush('kai', ...(F.sip === 'all' ? ['路上妳幫我倒的那杯水，我記得。今天換我幫大家倒水。'] : []), F.food === 'one' || F.food === 'two' ? '我帶了那包麵。它繞了一大圈，今天終於下鍋。' : '我帶了麵。沒有拍照，直接吃。', '我媽在電話裡說，叫我多吃一點。');
  k.hush('lin', '我把鎮店的鳳梨打開了。過期一年，擺著好看就好。', '二十年第一次，店裡沒有鎮店的了。');
  k.hush('an', F.frog === 'back' ? '這是第一隻青蛙。牠退休了，今天當客人。' : '這是最後一隻青蛙。牠負責看桌子。', '有一隻在站牌睡著了。');
  k.hush('guard', '今天沒有要練警報。今天練吃飯。', '傘有十四把。剛好給大家當筷子架。');
  k.hush('wu', '以後我的公告，都先給妳看一遍。', '「平安」兩個字，我練了很久。這次沒寫錯。');
  k.hush('teacher', '點名。……不用點了，都在吃。', '下次上課，請你們教大家摺青蛙。');
  k.prop('gym', 'phone', async () => say('ama', '有吃飽嗎？這麼吵，好，那就是有吃飽。', 'smile'));
  if (g.res.calm < 60) k.near('yi', 2.6, async () => { await say('yi', '妳一直在顧別人。今天換我顧妳。', 'smile'); k.add({ calm: 10 }); });
  k.talk('bro', async () => {
    if (!await ask([{ t: '坐下來吃飯', v: 1 }, { t: '再去跟大家說說話', v: 0 }])) return;
    // 一家帶一樣：有剩糧就自己挑，沒有就靠小宇
    if (g.res.food >= 3) { F.bring = await ask([{ t: '我們家帶一鍋熱湯麵', v: 'noodle' }, { t: '我們家帶玉米罐頭', v: 'corn' }, { t: '我們家帶一盤蘋果', v: 'apple' }]); k.add({ food: -2 }); } else { F.bring = 'pudding'; await say('bro', '我們家帶這個！冰箱救出來的最後一顆布丁，切小塊分。', 'smile'); }
    k.emit('sit');
  });
  g.goal('跟大家說說話，再坐到小宇旁邊', { who: 'bro' });
  await k.until('sit');

  await k.cut(async () => {
    g.goal('');
    await g.turn(() => { g.show('dish', true); g.place('qing', 'gym', 't3'); g.mood('qing', 'smile'); g.frame('feast', .7); });
    await say('bro', '姊，那明天呢？');
    F.end = await ask([{ t: '明天再一起想辦法', v: 'think' }, { t: '明天先把青蛙收回來', v: 'frog' }]);
    if (F.end === 'frog') await say('bro', '留一隻在站牌好了。說不定還有人要回來。', 'smile');
    else await say('dad', '明天的事，明天的我們會做。', 'smile');
    // 外面：窗簾都拉上了，整個鎮安安靜靜的
    await g.turn(() => {
      g.cinema(true); g.music('quiet'); g.show('wink', true); g.show('lit', []); g.show('stop', true); g.show('bus', false);
      g.place('qing', 'town', 'gateFront'); g.frame('lightsSchool', 1.15, .4);
    });
    await g.wait(2.2); g.frame('lightsFar', 1.2, 4.6);
    await g.wait(5);
    await say(null, '這七天，有人送燈，有人讓位。夜再長，黎明終究會來。');
    // 天慢慢亮。鏡頭回到校門口，一家人站在一起
    for (const [w, s] of [['qing', 'reunion'], ['bro', 'seeA'], ['dad', 'seeB'], ['mom', 'seeC']]) { g.place(w, 'town', s); g.mood(w, 'smile'); }
    g.time('dawn'); g.music('hope'); await g.wait(2.6);
    g.sfx('coo'); g.frame('gateFront', .8, .6); await g.wait(2.6);
    await say('bro', '姊，妳看，天亮了！', 'smile');
    await say(null, '你們做得很好。接下來的每一天，也會有人陪著你們一起走。');
    await g.wait(1.8);
    delete F.d7n;
    k.clear();
    await finale(g);
  });
}

// 片尾：紀錄由選擇推算，所以重新整理之後，從標題也能再打開
export async function finale(g) {
  for (const [day, t] of notes(g.flag)) g.note(t, day);
  await g.ending({
    title: '天亮了',
    lines: [
      '這是假想的故事，不是預測，也不是官方網頁。',
      '配售站怎麼登記領取、送水瓶燈、青蛙路標、號碼紙、代領和派人去看，都是故事情節，不是官方規定。實際請依政府公布的方式。',
      '遊戲裡會在地下室走動。真的遇到時，請一直保持避難姿勢，聽到解除聲才起身。',
      '警報響了，先進地下室或防空避難處；來不及，就進最近的房子，離窗戶遠一點，和外面隔兩道牆。在外面就趴低、抱頭、背對聲音。',
      '沒看過的掉落物不要碰，離開後打 110。晚上燈光要不要管制，依政府當時的公告。',
      '遊戲中縮短了警報聲。真正的防空警報：15 秒長鳴一聲，再兩聲 5 秒短鳴，每聲間隔 5 秒，共重複 3 次。解除是連續長鳴 90 秒。',
      '內容參考國防部《臺灣全民安全指引》：https://prepare.mnd.gov.tw/ ，以及內政部《防空避難指引》。',
      '避難處所地圖：https://adr.npa.gov.tw/map',
    ],
  });
}

/* ---------- 七天的紀錄：全部由選擇結果推算，每天 1 到 3 條 ---------- */

function notes(F) {
  const n = notesBefore(F);
  const add = (day, ...lines) => { for (const t of lines.filter(Boolean).slice(0, 3)) n.push([day, t]); };
  const lit = (F.lit || []).map((w) => WINDOW[w][1]);
  add(3,
    F.ama === 'call' ? '在河邊找到四格訊號，讓阿嬤聽見了你的聲音。' : '在河邊找到四格訊號，傳給阿嬤一句話。',
    lit.length ? `${cnt(lit.length)}支水瓶燈，送到${lit.join('、')}的屋裡。` : '',
    '沒分到燈的那幾家，鄰居也分了過去。');
  add(4,
    { park: '推了一次輪椅，才認得公園那條平的石板路。', scoot: '找人移開兩台機車。那條路，以後都不用繞了。', lift: '差十公分的門口，三個人把輪椅抬了上來。' }[F.route] || '推了一次輪椅，才知道十公分有多高。',
    { me: '你和凱哥去路口看過了：沒有米，只有一隻鴿子。', wu: '先請里長用廣播問，一句話就知道路口沒有米。' }[F.scout] || '請凱哥去看就夠了，不用全部的人一起跑。',
    F.queue === 'back' ? '跑掉的人回來，大家把位子讓了出來。' : '隊伍最後面抱小孩的媽媽，被請到了前面。');
  add(5,
    F.photo === 'keep' ? '擋住三支手機的，是小宇的鼻孔。照片留下來了。' : '擋住三支手機的，是小宇的鼻孔。照片記在心裡。',
    '半夜的手電筒，是你自己放、自己找到的。',
    F.lead ? '你在地下室帶頭點名。阿伯說了第一句話：「在。」' : '媽媽在地下室帶頭點名。阿伯說了第一句話：「在。」');
  add(6,
    '一條街的人，走成一條隊伍。',
    F.sleep === 4 ? '四戶人家的床位都排對了，全館一覺到天亮。' : F.beds && NEXT(F.beds.guard, F.beds.kai) ? '凱哥睡在阿昌伯旁邊，終於知道什麼叫一點點。' : '幫四戶人家找到睡覺的地方。',
    F.plant ? '幫阿伯抱了一段路的花，後來擺在他的位子前面。' : '收音機和全家照都帶來了，體育館就像房間。');
  add(7,
    `${cnt((F.trail?.length || 6) + 1)}隻青蛙，帶一車人走回來。`,
    '小怡的爸爸說「我會到」，然後就到了。',
    F.end === 'frog' ? '說好明天收青蛙，留一隻在站牌。' : '小宇問明天呢。你說，明天再一起想辦法。');
  return n;
}

export const SCRIPT2 = { d3: signalDay, d3n: lampNight, d4: wheelDay, d4q: queueDay, d5: photoDay, d5n: darkNight, d6: marchDay, d6g: bedNight, d7: frogDay, d7n: homecoming };
