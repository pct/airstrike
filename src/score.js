// 配樂「七個音」：全部原創，程式即時合成，沒有音檔、沒有外部資源、不用振盪器。
// 主題動機剛好七個音，一天一個音： do mi re la, do re sol —— 停在 sol，像一句還沒說完的話。
// 每一首都是它的變奏。別處唱完主題都停在 mi，話還沒說完；只有 ending 的最後一次，第七個音才回到 do（回家）。
//
// 樂器先算成短取樣放進 AudioBuffer，再用 AudioBufferSourceNode 播：一個音一個節點，手機省力。
// 樂譜一律用 C 大調／A 小調寫，由 key（半音數）移調。旋律 = 音名:拍數，_ 休止，| 小節線（會檢查）。

const SR = 44100, HALF = 22050;   // HALF：持續音沒有很高的泛音，用一半取樣率算，省時間也省記憶體
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ───────────────────────── 樂器 ───────────────────────── */

// 疊加衰減泛音：[倍率, 音量, 衰減秒]
function struck(d, f, parts, from = 0) {
  for (const [k, a, tau] of parts) {
    const w = (2 * Math.PI * f * k) / SR; if (w > 2.4) continue;
    const r = Math.exp(-1 / (tau * SR)), c = 2 * r * Math.cos(w), r2 = r * r;
    let y1 = 0, y2 = (-a * Math.sin(w)) / r;            // 從零相位起，沒有爆音
    for (let i = from; i < d.length; i++) { const y = c * y1 - r2 * y2; d[i] += y; y2 = y1; y1 = y; }
  }
}
// 可無縫循環的持續音：每個頻率都剛好在 L 秒內走整數圈
// 中間那條左右同相又最大聲：手機單聲道不會互相抵消，也不會忽大忽小；旁邊幾條只給寬度
// 每算完一個泛音就讓一次位（generator），長的取樣可以切成幾小塊算
function* sustain(d, f, harm, bins, spread, R, sr = SR) {
  const n = d.length, step = sr / n;
  for (let h = 0; h < harm.length; h++) {
    const a = harm[h];
    if (!a) continue;
    const f0 = f * (h + 1); if (f0 > sr * 0.27) break;
    for (let b = 0; b < bins; b++) {
      const c0 = bins === 1 ? 0 : (b / (bins - 1) - 0.5) * 2, off = c0 && c0 * (0.6 + 0.8 * R());
      const q = Math.max(1, Math.round((f0 * 2 ** ((off * spread) / 1200)) / step)), w = (2 * Math.PI * q) / n;
      const amp = a * (off === 0 ? 1 : 0.13), ph = off === 0 ? h * 1.7 : R() * 2 * Math.PI, c = 2 * Math.cos(w);
      let y1 = amp * Math.sin(ph - w), y2 = amp * Math.sin(ph - 2 * w);
      for (let i = 0; i < n; i++) { const y = c * y1 - y2; d[i] += y; y2 = y1; y1 = y; }
    }
    yield;
  }
}
// 帶通雜訊（氣息）。loop = true 時頭尾交叉接起來
function breath(d, freq, q, amp, R, loop, sr = SR) {
  const w = (2 * Math.PI * freq) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - al) / a0;
  const n = d.length, x = loop ? Math.floor(sr * 0.12) : 0, t = new Float32Array(n + x);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = -800; i < n + x; i++) { const s = R() * 2 - 1, y = b0 * (s - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = s; y2 = y1; y1 = y; if (i >= 0) t[i] = y; }
  for (let i = 0; i < n; i++) { let v = t[i]; if (i < x) { const k = i / x; v = v * Math.sqrt(k) + t[n + i] * Math.sqrt(1 - k); } d[i] += v * amp; }
}
function finish(ch, level, head, tail) {   // 頭尾收乾淨、統一音量
  let p = 1e-9; for (const d of ch) for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
  for (const d of ch) for (let i = 0, n = d.length, h = head * SR, t = tail * SR; i < n; i++) d[i] *= (level / p) * Math.min(1, h ? i / h : 1) * (t ? Math.min(1, (n - i) / t) : 1);
  return ch;
}
const vowel = (f) => Math.exp(-(((f - 620) / 330) ** 2)) + 0.5 * Math.exp(-(((f - 1080) / 300) ** 2)) + 0.13 * Math.exp(-(((f - 2700) / 600) ** 2)) + 0.03;

// step：每幾個半音算一個取樣；hold：可循環
const INST = {
  // 八音盒：兩片微微失諧的簧片，亮但圓
  box: { step: 3, make(f, R) {
    const k = (523 / f) ** 0.35, out = [];
    for (const det of [0.9992, 1.0009]) {
      const d = new Float32Array(Math.floor(SR * 2.5));
      struck(d, f * det, [[1, 1, 0.85 * k], [2.002, 0.2, 0.55 * k], [3.01, 0.2, 0.4 * k], [5.42, 0.11, 0.16 * k], [8.6, 0.03, 0.06]]);
      out.push(d);
    }
    return finish(out, 0.9, 0.0012, 0.7);
  } },
  // 馬林巴：木頭的圓，敲頭很軟
  mar: { step: 3, make(f, R) {
    const d = new Float32Array(Math.floor(SR * 1.3)), k = (440 / f) ** 0.6;
    struck(d, f, [[1, 1, 0.36 * k], [2.0, 0.07, 0.2 * k], [3.95, 0.26, 0.12 * k], [9.4, 0.035, 0.03]]);
    const n = new Float32Array(Math.floor(SR * 0.03)); breath(n, 1500, 0.8, 0.35, R); for (let i = 0; i < n.length; i++) d[i] += n[i] * (1 - i / n.length) ** 3;
    return finish([d], 0.9, 0.002, 0.35);
  } },
  // 柔和電子鈴：像燈一盞一盞亮起來
  ep: { step: 4, make(f, R) {
    const out = [];
    for (const det of [0.9985, 1.0015]) { const d = new Float32Array(Math.floor(SR * 2)); struck(d, f * det, [[1, 1, 0.6], [2, 0.32, 0.38], [3, 0.14, 0.26], [4, 0.1, 0.16], [7, 0.014, 0.05]]); out.push(d); }
    return finish(out, 0.9, 0.012, 0.6);
  } },
  // 撥奏：短、輕、有彈性
  piz: { step: 4, make(f, R) {
    const d = new Float32Array(Math.floor(SR * 0.7)), p = [];
    for (let h = 1; h <= 9; h++) p.push([h * (1 + 0.0002 * h * h), 1 / h ** 1.45, 0.2 / h ** 0.55]);
    struck(d, f, p); return finish([d], 0.9, 0.003, 0.2);
  } },
  // 低音：很輕，只給身體，不給轟
  bass: { step: 5, make(f, R) {
    const d = new Float32Array(Math.floor(SR * 1.7));
    struck(d, f, [[1, 0.62, 0.6], [2, 0.62, 0.5], [3, 0.3, 0.34], [4, 0.14, 0.22], [5, 0.05, 0.14]]);
    return finish([d], 0.9, 0.012, 0.6);
  } },
  // 木笛：純，有一點氣
  flu: { step: 3, hold: true, att: 0.055, rel: 0.16, vib: 0.0042, *make(f, R) {
    const d = new Float32Array(SR * 2); yield* sustain(d, f, [1, 0.28, 0.17, 0.05, 0.03, 0.01], 1, 0, R);
    breath(d, Math.min(5200, f * 2), 1.4, 0.10, R, true); breath(d, 4200, 0.7, 0.035, R, true);
    return finish([d], 0.8, 0, 0);
  } },
  // 弦樂小組
  str: { sr: HALF, step: 4, hold: true, att: 0.22, rel: 0.4, vib: 0, *make(f, R) {
    const h = []; for (let i = 1; i <= 9; i++) h.push((1 / i ** 1.25) * (f * i > 3400 ? 0.4 : 1));
    const out = [0, 1].map(() => new Float32Array(HALF * 3)); for (const d of out) yield* sustain(d, f, h, 5, 11, R, HALF);
    return finish(out, 0.8, 0, 0);
  } },
  // 柔和電子鋪底
  pad: { sr: HALF, step: 5, hold: true, att: 0.9, rel: 1.3, vib: 0, *make(f, R) {
    const out = [0, 1].map(() => new Float32Array(HALF * 3)); for (const d of out) { yield* sustain(d, f, [1, 0.42, 0.24, 0.1, 0.07, 0.03], 5, 9, R, HALF); breath(d, 3000, 0.6, 0.05, R, true, HALF); }
    return finish(out, 0.8, 0, 0);
  } },
  // 遠遠的人聲「嗚」
  vox: { sr: HALF, step: 4, hold: true, att: 0.5, rel: 0.9, vib: 0, *make(f, R) {
    const h = []; for (let i = 1; i <= 10; i++) h.push(vowel(f * i) / i ** 0.4);
    const out = [0, 1].map(() => new Float32Array(HALF * 3)); for (const d of out) { yield* sustain(d, f, h, 5, 15, R, HALF); breath(d, 2600, 0.8, 0.09, R, true, HALF); }
    return finish(out, 0.8, 0, 0);
  } },
  // 紙的節奏：搓、敲、刷。小鎮是紙做的，鼓也是紙做的
  paper: { step: 0, make(f, R, m) {
    const kind = m, len = [0.07, 0.11, 0.2, 0.12][kind], d = new Float32Array(Math.floor(SR * len));
    if (kind === 0) breath(d, 5600, 0.8, 1, R); else if (kind === 1) { breath(d, 2300, 1.2, 0.8, R); struck(d, 760, [[1, 0.5, 0.018], [1.52, 0.3, 0.012]]); }
    else if (kind === 2) breath(d, 4300, 0.6, 1, R); else struck(d, 1040, [[1, 1, 0.022], [2.7, 0.25, 0.008]]);
    const n = d.length; for (let i = 0; i < n; i++) d[i] *= kind === 2 ? Math.sin(Math.PI * (i / n) ** 0.7) ** 2 : (1 - i / n) ** (kind === 0 ? 3.5 : 3);
    return finish([d], 0.9, kind === 2 ? 0.02 : 0.005, 0.01);
  } },
  // 清晨的小鳥，很遠
  bird: { step: 0, make(f, R, m) {
    const calls = [[[0, 3100, 3900, 0.07], [0.12, 3700, 3300, 0.09], [0.27, 3300, 4100, 0.06]], [[0, 4200, 3500, 0.06], [0.1, 4200, 3500, 0.06], [0.2, 4200, 3500, 0.06], [0.3, 4300, 3200, 0.12]], [[0, 2700, 3000, 0.16], [0.24, 3400, 2900, 0.2]]][m];
    const d = new Float32Array(Math.floor(SR * 0.62));
    for (const [t, a, b, l] of calls) { let ph = 0; const o = Math.floor(t * SR), n = Math.floor(l * SR); for (let i = 0; i < n; i++) { const x = i / n; ph += (2 * Math.PI * (a + (b - a) * x)) / SR; d[o + i] += Math.sin(ph) * Math.sin(Math.PI * x) ** 2; } }
    return finish([d], 0.9, 0, 0);
  } },
};

const cache = new Map();   // 取樣只算一次；整個遊戲共用
function zoneOf(i, m) { const s = INST[i].step; return s ? Math.round(m / s) * s : m; }
function* bake(ctx, i, m) {
  const z = zoneOf(i, m), id = `${i}${z}`; if (cache.has(id)) return;
  const R = rng(z * 131 + i.charCodeAt(0) * 977 + i.length), made = INST[i].make(mtof(z), R, z), ch = made.next ? yield* made : made;
  const b = ctx.createBuffer(ch.length, ch[0].length, INST[i].sr || SR); ch.forEach((d, c) => b.getChannelData(c).set(d)); cache.set(id, b);
}
function sample(ctx, i, m) {
  const z = zoneOf(i, m), id = `${i}${z}`;
  if (!cache.has(id)) for (const _ of bake(ctx, i, m));
  return [cache.get(id), INST[i].step ? 2 ** ((m - z) / 12) : 1];
}

/* ───────────────────────── 樂譜 ───────────────────────── */
// 聲部種類由樂段裡的寫法決定：
//   旋律字串 'c5:1 …'；和弦型 {a:'0.1.2.1.'}（數字＝和弦第幾個音，3 以上高八度）；
//   鋪底＝數字（音量）；低音 {b:'r...f...'}（r 根音 f 五音 o 高八度）；節奏 {p:'x.o.'}（x 搓 o 敲 b 刷 w 木）；鳥 {n:'拍:第幾種 …'}
const LAYERS = ['lead', 'counter', 'harmony', 'bass', 'rhythm', 'air'];
// 遊戲裡一直放著，所以要小聲又簡單：不放敲擊；第二旋律只在主旋律休息的樂段出來唱，不疊在一起
const MIX = { lead: .8, counter: .8, harmony: .6, bass: .6, rhythm: 0, air: .6 };
const P = (i, l, v, pan = 0, send = 0.3, lp = 0, alt) => ({ i, l, v, pan, send, lp, alt });

const THEME = 'c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 g5:3 | a5:1.5 g5:.5 e5:1 c5:1 | d5:3 _:1 | c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 a5:2 g5:1 | f5:1.5 e5:.5 d5:1 g4:1 | e5:3 _:1';
const THEME_CH = 'Cadd9 | C/E Em7 | Fmaj7 | Gsus4 G | Am7 | Fadd9 | Dm7 G7 | Cadd9';
const LIFT = 'e5:1 g5:1 c6:1.5 b5:.5 | a5:1 e5:3 | f5:1 a5:1 d6:1.5 c6:.5 | b5:1 g5:3 | e6:1.5 d6:.5 c6:1 g5:1 | a5:1 c6:1 g5:2 | f5:1 e5:.5 f5:.5 a5:1 c5:1 | d5:3 _:1';
const LIFT_CH = 'C/E | Am7 | Dm7 | G/B | C/E | Fadd9 | Dm7 | Gsus4 G';

// 第二小節 do 在強拍：先給 C/E，第三拍才讓 B 進來，免得旋律的 do 跟鋪底的 ti 磨半音。
// 三和弦以外的和弦都省略根音，根音交給低音；沒有低音的樂段就寫 Am、Dm、F，不寫 Am7、Dm7。
const S = {};

S.title = { name: '七個音（標題）', bpm: 84, key: 2, top: true,
  parts: { lead: P('box', 'lead', .186, .05, .42), lead2: P('flu', 'lead', .18, -.12, .45), ctr: P('str', 'counter', .11, .3, .45, 3600), pad: P('pad', 'harmony', .075, 0, .4), arp: P('mar', 'harmony', .23, -.32, .3), bass: P('bass', 'bass', .137, 0, .1), pap: P('paper', 'rhythm', .119, .25, .15), spark: P('ep', 'air', .064, .4, .6) },
  form: [
    { bars: 4, vol: 1.2, ch: 'Cadd9 | Fadd9 | C/E | Gsus4', pad: .9, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | _:4 | c5:.5 d5:.5 g5:3 | _:4', spark: '_:4 | _:1 g5:1 c6:1 d6:1 | _:4 | _:2 d6:1 g6:1' },
    { bars: 8, ch: THEME_CH, pad: .8, lead: THEME, arp: { a: '0..1..2.|0..2..1.' }, ctr: '_:4 | _:2 b4:1 d5:1 | c5:2 a4:2 | _:1 g4:1 a4:1 b4:1 | c5:2 e4:2 | f4:1 a4:3 | a4:2 b4:2 | g4:1 e4:2 _:1', bass: { b: 'r.......' } },
    { bars: 8, vol: 0.92, ch: 'Fadd9 | G/B | Em7 | Am7 | Fadd9 | C/E | Dm7 | Gsus4 G', pad: 1, lead2: 'c6:2 a5:1 g5:1 | b5:1.5 a5:.5 g5:1 d5:1 | e5:1 g5:1 b5:2 | c6:1 a5:3 | a5:1 g5:1 f5:1 c5:1 | e5:1 g5:3 | f5:1 a5:1 c6:1 d6:1 | d6:1 c6:1 b5:1 _:1', arp: { a: '0.2.3.2.|0.1.2.3.' }, ctr: 'f4:2 a4:2 | d5:2 b4:2 | g4:2 d5:2 | e5:2 c5:2 | c5:2 a4:2 | c5:2 e5:2 | a4:2 f4:2 | c5:2 b4:2', bass: { b: 'r.....f.' }, pap: { p: 'x...x...' }, spark: '_:4 | _:4 | _:4 | _:2 c6:1 e6:1 | _:4 | _:2 e6:1 c6:1 | _:4 | _:4' },
    { bars: 8, vol: 0.82, ch: 'Cadd9 | C/E Em7 | Fmaj7 | Gsus4 G | Am7 | Fadd9 | Dm7 G7 | Am7', pad: 1, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 g5:3 | a5:1.5 g5:.5 e5:1 c5:1 | d5:3 _:1 | c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 c6:2 a5:1 | f5:1 a5:1 g5:1 d5:1 | c5:2 e5:1 c5:1', lead2: '_:4 | _:2 b5:1 g5:1 | e5:2 g5:1 a5:1 | b5:3 _:1 | e5:2 g5:1 e5:1 | a4:1 a5:2 f5:1 | a5:2 b5:2 | c6:3 _:1', arp: { a: '0.1.2.1.|0.2.3.1.' }, ctr: 'e4:2 g4:2 | g4:2 b4:2 | a4:2 c5:2 | d5:2 b4:2 | c5:2 a4:2 | f4:2 a4:2 | d5:2 b4:2 | a4:3 _:1', bass: { b: 'r...f...' }, pap: { p: 'x...x.x.' } },
    { bars: 4, vol: 1.3, ch: 'Fadd9 | C/E | Fadd9 | Gsus4', pad: .8, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | _:4 | c5:.5 d5:.5 g5:3 | _:4', spark: '_:4 | _:1 g5:1 c6:2 | _:4 | _:1 d6:1 g5:2' },
  ] };

S.town = { name: '小鎮的早上', bpm: 104, key: 5,
  parts: { lead: P('box', 'lead', .149, .08, .3, 0, 'mar'), lead2: P('flu', 'lead', .15, -.15, .35), ctr: P('flu', 'counter', .0825, -.3, .4), comp: P('mar', 'harmony', .23, -.28, .22), pad: P('pad', 'harmony', .05, 0, .35), bass: P('bass', 'bass', .122, 0, .06), pap: P('paper', 'rhythm', .17, .3, .12), bird: P('bird', 'air', .0234, .5, .8) },
  form: [
    { bars: 2, vol: 1.4, ch: 'Cadd9 | Fadd9/C', comp: { a: '0.12.1.2|0.12.13.' }, pap: { p: 'x.x.o.x.' }, bird: { n: '1:0 5.5:1' } },
    { bars: 8, vol: 1.1, ch: 'Cadd9 | C/E Em7 | Fmaj7 | G7sus4 G | Am7 | Fadd9 | Dm7 G7 | C', pad: .6, lead: 'c5:.5 _:.5 e5:.5 d5:1 a4:.5 _:1 | c5:.5 d5:.5 g5:1.5 e5:.5 g5:1 | a5:.5 _:.5 g5:.5 e5:1 c5:.5 _:1 | d5:1 e5:.5 d5:.5 _:2 | c5:.5 _:.5 e5:.5 d5:1 a4:.5 _:1 | c5:.5 d5:.5 a5:1.5 g5:.5 e5:1 | f5:.5 e5:.5 d5:1 b4:.5 d5:.5 g4:1 | e5:1 _:3', ctr: '_:4 | _:4 | _:4 | _:2 b4:.5 c5:.5 d5:1 | e5:2 c5:2 | _:4 | _:4 | _:1 g4:.5 a4:.5 c5:.5 d5:.5 e5:1', comp: { a: '0.12.1.2|0.12.13.' }, bass: { b: 'r.....f.|r...r.f.' }, pap: { p: 'x.x.o.x.|x.x.o.xx' } },
    { bars: 8, ch: 'C/E | Am7 | Dm7 | G/B | C | Am7 | Dm7 | Gsus4 G', pad: 1, lead2: '_:1 g5:.5 a5:.5 g5:1 e5:1 | c5:2 _:2 | _:1 a5:.5 b5:.5 a5:1 f5:1 | d5:2 _:2 | _:1 e5:.5 g5:.5 c6:1 b5:.5 a5:.5 | g5:1 e5:1 c5:2 | d5:.5 e5:.5 f5:1 a5:1 g5:.5 f5:.5 | e5:.5 d5:1.5 _:2', lead: '_:4 | _:2 e5:.5 g5:.5 a5:.5 _:.5 | _:4 | _:2 d5:.5 g5:.5 b5:.5 _:.5 | _:4 | _:4 | _:4 | _:2 g5:.5 b5:.5 d6:1', comp: { a: '0..1..2.|0.2.1.2.' }, bass: { b: 'r.....f.' }, pap: { p: 'x.x.o.x.' }, bird: { n: '6.5:2 22:0' } },
    { bars: 6, vol: 0.9, ch: 'Am7 | Em7 | Fadd9 | C/E | Dm7 | G7sus4', pad: 1.3, lead2: 'a5:3 g5:1 | e5:3 _:1 | f5:2 a5:1 c6:1 | g5:3 _:1 | f5:1 e5:1 d5:1 a5:1 | g5:3 _:1', ctr: 'c5:2 e5:2 | b4:2 d5:1 b4:1 | a4:2 c5:2 | e5:2 c5:2 | a4:2 f4:2 | c5:2 d5:2', comp: { a: '0...2...|1...2...' }, bass: { b: 'r.......' } },
    { bars: 8, ch: 'Cadd9 | C/E Em7 | Fmaj7 | G7sus4 G | Am7 | Fadd9 | Dm7 G7 | C', pad: .8, lead: 'c5:.5 _:.5 e5:.5 d5:1 a4:.5 _:1 | c5:.5 d5:.5 g5:1.5 a5:.5 b5:1 | c6:.5 _:.5 b5:.5 a5:1 g5:.5 _:1 | d5:.5 e5:.5 g5:1 _:2 | c5:.5 _:.5 e5:.5 d5:1 a4:.5 _:1 | c5:.5 d5:.5 a5:1.5 c6:.5 a5:1 | f5:.5 a5:.5 d5:1 b4:.5 d5:.5 g5:1 | e5:1 _:3', ctr: 'e5:2 c5:2 | e5:2 d5:2 | e5:3 c5:1 | c5:2 d5:2 | e5:2 c5:2 | a4:2 f5:1 e5:1 | d5:2 _:2 | _:1 e5:.5 f5:.5 g5:1 e5:1', comp: { a: '0.12.1.2|0.12.13.' }, bass: { b: 'r.....f.|r...r.f.' }, pap: { p: 'x.x.o.x.|x.x.o.xx' }, bird: { n: '14:1' } },
    { bars: 4, vol: 1.3, ch: 'Fadd9 | C/E | Fadd9 | Gsus4', pad: .7, lead: '_:2 c5:.5 e5:.5 d5:.5 a4:.5 | _:4 | _:2 c5:.5 d5:.5 g5:1 | _:4', comp: { a: '0.1.2.1.|0..2..1.' }, pap: { p: 'x...o...' }, bird: { n: '4.5:2 13:0' } },
  ] };

S.dusk = { name: '收衣服的時候', bpm: 66, key: -2,
  parts: { lead: P('flu', 'lead', .204, -.06, .5), lead2: P('box', 'lead', .118, .2, .5), ctr: P('str', 'counter', .0935, .28, .45, 4400), pad: P('pad', 'harmony', .06, 0, .45), arp: P('ep', 'harmony', .127, -.3, .45), bass: P('bass', 'bass', .126, 0, .1), air: P('vox', 'air', .0375, .1, .6) },
  form: [
    { bars: 8, ch: 'Fmaj7 | Dm7 | C/E | Am7 | Fmaj7 | C/E | Dm7 | G7sus4', pad: 1, lead: 'c5:2 e5:2 | d5:2.5 a4:1.5 | c5:1 d5:1 g5:2 | _:4 | a5:2 g5:1 e5:1 | g5:2 c5:2 | d5:1.5 e5:.5 f5:1 a5:1 | d5:3 _:1', arp: { a: '0...1.2.|0..2....' }, lead2: '_:4 | _:4 | _:4 | _:1 b5:1 g5:1 e5:1 | _:4 | _:4 | _:4 | _:2 g5:.5 a5:.5 c6:1', ctr: '_:4 | _:4 | _:4 | a4:2 g4:2 | a4:4 | g4:2 e5:2 | c5:4 | c5:2 a4:2', bass: { b: 'r.......' } },
    { bars: 8, ch: 'Am7 | Fmaj7 | C | G/B | Am7 | Fmaj7 | Dm7 | G7sus4 G', pad: 1, lead: 'e5:1 a5:2 g5:1 | a5:1 c6:3 | g5:1 e5:2 d5:1 | d5:1 g5:2 _:1 | e5:1 a5:2 b5:1 | c6:2 a5:1 e5:1 | f5:1.5 e5:.5 d5:1 a5:1 | g5:3 _:1', ctr: 'c5:4 | a4:2 e5:2 | c5:2 g4:2 | b4:3 a4:1 | g4:2 c5:2 | a4:2 c5:2 | a4:2 f4:2 | c5:2 b4:2', arp: { a: '0.1.2.1.|0.2.3.2.' }, lead2: '_:4 | _:4 | _:3 c6:1 | b5:1 _:3 | _:4 | _:4 | _:4 | _:1 d6:1 b5:1 g5:1', bass: { b: 'r.....f.' }, air: 'e4:4 | a4:4 | g4:4 | g4:4 | e4:4 | a4:4 | f4:4 | g4:4' },
    { bars: 8, ch: 'Fmaj7 | Dm7 | C/E | Am7 | Fmaj7 | C/E | Fadd9 | Cadd9', pad: .85, lead2: 'c6:2 e6:2 | d6:2.5 a5:1.5 | c6:1 d6:1 g5:2 | _:4 | a5:2 g5:1 e5:1 | g5:2 c5:2 | a4:1 c5:1 d5:2 | c5:2 _:2', lead: '_:4 | _:4 | _:4 | _:1 e5:1 d5:1 c5:1 | c5:3 _:1 | e5:2 g4:2 | _:4 | _:2 e5:.5 d5:1.5', ctr: 'a4:4 | f4:2 a4:2 | g4:4 | c5:4 | c5:2 a4:2 | g4:2 e4:2 | f4:4 | g4:4', arp: { a: '0.......|2...1...' }, bass: { b: 'r.......' } },
  ] };

S.home = { name: '餐桌', bpm: 90, beats: 3, key: 3,
  parts: { lead: P('box', 'lead', .149, .06, .35, 0, 'ep'), lead2: P('flu', 'lead', .15, -.1, .4), ctr: P('str', 'counter', .0825, .3, .4, 3200), comp: P('mar', 'harmony', .203, -.28, .25), pad: P('pad', 'harmony', .06, 0, .35), bass: P('bass', 'bass', .137, 0, .08), spark: P('ep', 'air', .048, .4, .5) },
  form: [
    { bars: 16, vol: 1.05, ch: 'C | Am7 | C/E | Em7 | Fmaj7 | C/E | Gsus4 | G | Cadd9 | Am7 | Fadd9 | C/E | Dm7 | G7 | Cadd9 | %', pad: .8, lead: 'c5:2 e5:1 | d5:2 a4:1 | c5:.5 d5:.5 g5:2 | _:3 | a5:2 g5:1 | e5:2 c5:1 | d5:3 | _:3 | c5:2 e5:1 | d5:2 a4:1 | c5:.5 d5:.5 a5:2 | g5:3 | f5:1.5 e5:.5 d5:1 | b4:2 g4:1 | e5:3 | _:3', comp: { a: '..1.2.|..2.1.' }, bass: { b: 'r.....' }, ctr: '_:3 | _:3 | _:3 | b4:1 d5:1 e5:1 | c5:3 | c5:2 g4:1 | c5:3 | b4:1 a4:1 g4:1 | e4:3 | a4:2 g4:1 | f4:3 | e5:2 c5:1 | a4:3 | d5:2 b4:1 | e4:1 g4:1 e5:1 | d5:1 g4:2' },
    { bars: 12, vol: 0.92, ch: 'Fmaj7 | F | C/E | % | Dm7 | % | Gsus4 | G | Am7 | Em7 | Fadd9 | G7sus4', pad: 1.1, lead2: 'a5:1 g5:1 a5:1 | c6:2 a5:1 | g5:3 | _:3 | f5:1 e5:1 f5:1 | a5:2 f5:1 | d5:3 | _:3 | g5:1 a5:1 c6:1 | b5:1.5 a5:.5 g5:1 | f5:2 a5:1 | g5:3', lead: '_:3 | _:3 | _:3 | _:1 c6:1 g5:1 | _:3 | _:3 | _:3 | _:1 b5:1 g5:1 | _:3 | _:3 | _:3 | _:1 d5:1 g5:1', comp: { a: '0.1.2.|0.2.1.' }, bass: { b: 'r.....|r...f.' }, ctr: 'c5:3 | a4:3 | e4:3 | g4:3 | a4:3 | c5:3 | c5:3 | b4:3 | c5:3 | b4:3 | c5:3 | d5:2 c5:1' },
    { bars: 8, vol: 0.92, ch: 'Cadd9 | Am7 | C/E | Fmaj7 | Dm7 | G7 | Am7 | Fadd9', pad: 1, lead: 'c5:2 e5:1 | d5:2 a4:1 | c5:.5 d5:.5 g5:2 | a5:2 e5:1 | f5:1.5 e5:.5 d5:1 | b4:1 d5:1 g5:1 | c5:3 | _:3', lead2: '_:3 | _:3 | _:1 e5:2 | c6:2 g5:1 | a5:2 f5:1 | d5:2 b4:1 | _:1 e5:1 a5:1 | g5:3', comp: { a: '..1.2.|..2.3.' }, bass: { b: 'r.....|r...f.' }, ctr: 'g4:3 | e4:3 | g4:3 | c5:3 | a4:3 | g4:2 f4:1 | e4:3 | a4:1 c5:2' },
    { bars: 6, vol: 1.6, ch: 'C/E | % | Fadd9 | % | Gsus4 | G', pad: .8, spark: '_:1 g5:1 c6:1 | e6:2 _:1 | _:1 g5:1 c6:1 | d6:2 _:1 | _:1 g5:1 c6:1 | b5:2 _:1', comp: { a: '0.....|......' } },
  ] };

S.quiet = { name: '手電筒的圓', bpm: 60, key: -3,
  parts: { lead: P('box', 'lead', .167, .08, .6, 0, 'ep'), ctr: P('flu', 'counter', .11, -.22, .6), pad: P('pad', 'harmony', .075, 0, .5), arp: P('ep', 'harmony', .115, -.3, .55), air: P('vox', 'air', .0525, .15, .7), bass: P('bass', 'bass', .0945, 0, .2) },
  form: [
    { bars: 8, ch: 'C | Am | F | Gsus4 | C/E | Em | F | G7sus4', pad: 1, lead: '_:2 c6:1.5 e6:.5 | d6:1 a5:3 | _:2 c6:.5 d6:.5 g6:1 | _:4 | _:1 e6:1 d6:1 c6:1 | b5:3 _:1 | a5:1 c6:1 g5:2 | _:4', ctr: '_:4 | _:4 | _:4 | _:1 d5:1 e5:1 g5:1 | c5:3 _:1 | _:4 | _:4 | _:1 c5:1 d5:2', arp: { a: '0.......|....2...' } },
    { bars: 8, ch: 'Am7 | Em7 | Fmaj7 | C/E | Dm7 | Am7 | Fmaj7 | G7sus4 G', pad: 1, ctr: 'e5:2 a5:2 | g5:3 _:1 | a5:1 g5:1 c5:2 | e5:3 _:1 | f5:2 a5:2 | g5:1 e5:3 | c5:2 e5:2 | d5:3 _:1', lead: '_:4 | _:2 b5:1 d6:1 | _:4 | _:2 g5:1 c6:1 | _:4 | _:2 c6:1 e6:1 | _:4 | _:2 b5:1 g5:1', arp: { a: '0..1..2.|..1.....' }, air: 'c5:4 | b4:4 | a4:4 | g4:4 | a4:4 | c5:4 | a4:4 | c5:2 b4:2', bass: { b: 'r.......' } },
    { bars: 8, ch: 'F | C/E | Dm | Am | F | C/E | Fadd9 | Gsus4', pad: .85, lead: 'c6:1.5 e6:.5 d6:1 a5:1 | _:4 | c6:.5 d6:.5 a5:3 | _:4 | c6:1.5 e6:.5 d6:1 g5:1 | _:4 | a5:1 c6:1 d6:2 | _:4', ctr: '_:4 | _:1 g4:1 c5:2 | _:4 | _:1 e5:1 c5:2 | _:4 | _:1 e5:1 g5:2 | _:4 | _:4', arp: { a: '0.......|........' }, air: 'a4:4 | g4:4 | f4:4 | e4:4 | a4:4 | g4:4 | f4:4 | g4:4' },
  ] };

S.tense = { name: '聽說', bpm: 100, key: 5,
  parts: { lead: P('ep', 'lead', .137, .1, .35), lead2: P('flu', 'lead', .138, -.1, .4), ctr: P('str', 'counter', .0825, .3, .4, 2800), osti: P('mar', 'harmony', .243, -.25, .2), piz: P('piz', 'harmony', .145, .28, .22), pad: P('pad', 'harmony', .05, 0, .35), bass: P('bass', 'bass', .116, 0, .08), pap: P('paper', 'rhythm', .153, .3, .12) },
  form: [
    { bars: 8, vol: 1.25, ch: 'Am | % | Fmaj7 | % | Dm | % | Esus4 | Em7', pad: .7, bass: { b: 'r.......' }, osti: { a: '0..1..2.|0..1.2..' }, lead: '_:4 | _:4 | a4:1.5 c5:.5 b4:1 e4:1 | _:4 | _:4 | a4:.5 b4:.5 e5:2 _:1 | _:4 | _:4', piz: '_:4 | _:3 e5:.5 e5:.5 | _:4 | _:3 c5:.5 e5:.5 | _:4 | _:4 | _:2 b4:.5 _:.5 b4:.5 _:.5 | _:3 g4:.5 b4:.5', pap: { p: 'x..x..x.' } },
    { bars: 8, ch: 'Am | C/G | Fmaj7 | Dm7 | Am7 | C/G | Dm7 | Esus4 Em7', pad: .9, osti: { a: '0..1..2.|1..2..0.' }, lead2: 'e5:3 d5:.5 c5:.5 | d5:1 g4:3 | a4:1 c5:1 e5:2 | d5:3 _:1 | e5:2 a5:1 g5:1 | e5:3 _:1 | f5:1 e5:1 d5:1 a4:1 | b4:3 _:1', ctr: 'c5:4 | g4:2 e4:2 | c5:4 | f4:2 a4:2 | g4:4 | g4:4 | a4:2 f4:2 | a4:2 g4:2', bass: { b: 'r.....r.' }, pap: { p: 'x..x..x.|x..x..o.' }, piz: '_:4 | _:2 e5:.5 _:.5 c5:.5 _:.5 | _:4 | _:3 a5:.5 f5:.5 | _:4 | _:3 c5:.5 d5:.5 | _:4 | _:4' },
    { bars: 8, ch: 'Dm7 | Am7 | Bbmaj7 | Am7 | Dm7 | Em7 | Am7 | Esus4 Em7', pad: .9, pap: { p: 'x..x..x.' }, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 g5:3 | f5:1.5 e5:.5 d5:1 a4:1 | c5:3 _:1 | a5:1.5 g5:.5 f5:1 c5:1 | d5:1 g5:3 | e5:1 c5:1 g4:2 | a4:1 b4:3', ctr: 'a4:4 | g4:4 | a4:2 f4:2 | e4:2 g4:2 | f4:2 a4:2 | b4:2 d5:2 | g4:2 c5:2 | b4:4', osti: { a: '0...2...|1...2...' }, bass: { b: 'r.......' } },
    { bars: 8, vol: 1.05, ch: 'Am | % | Fmaj7 | Dm7 | Am | Fmaj7 | Dm7 | Esus4', pad: .8, osti: { a: '0..1..2.|0..1.2..' }, lead: 'a4:1.5 c5:.5 b4:1 e4:1 | _:4 | a4:.5 b4:.5 e5:2 _:1 | _:4 | a4:1.5 c5:.5 b4:1 e5:1 | _:4 | d5:.5 e5:.5 a5:2 _:1 | _:4', lead2: '_:4 | _:1 c5:1 b4:1 g4:1 | _:4 | _:1 f5:1 d5:2 | _:4 | _:1 e5:1 c5:2 | _:4 | _:1 a4:1 b4:2', bass: { b: 'r.......|r.....r.' }, pap: { p: 'x..x..x.|x..x..o.' } },
  ] };

S.shelter = { name: '等', bpm: 72, key: 4,
  parts: { lead: P('ep', 'lead', .151, .1, .5), lead2: P('box', 'lead', .118, -.18, .5), ctr: P('vox', 'counter', .0938, .2, .55), pulse: P('mar', 'harmony', .155, -.2, .35), pad: P('pad', 'harmony', .07, 0, .45), bass: P('bass', 'bass', .105, 0, .15), pap: P('paper', 'rhythm', .102, .3, .3) },
  form: [
    { bars: 8, vol: 1.1, ch: 'Am | % | F | % | C | % | Gsus4 | G7sus4', pad: 1, pulse: { a: '0...0...|1...0...' }, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | _:4 | _:4 | _:4 | c5:1.5 e5:.5 d5:1 g4:1 | _:4 | _:4 | _:4', lead2: '_:4 | _:4 | c5:.5 d5:.5 g5:3 | _:4 | _:4 | _:4 | c5:.5 d5:.5 g5:3 | _:4', ctr: '_:4 | _:2 e4:1 g4:1 | a4:4 | _:4 | _:4 | _:2 e4:1 g4:1 | c5:3 a4:1 | g4:4' },
    { bars: 8, ch: 'Fadd9 | C/E | Dm7 | Am7 | Fadd9 | C/E | Dm7 | G7sus4 G', pad: 1, lead2: 'a5:1 g5:.5 e5:.5 g5:2 | e5:1 d5:.5 c5:.5 e5:2 | f5:1 e5:.5 d5:.5 a5:2 | g5:1 e5:3 | a5:1 g5:.5 e5:.5 c6:2 | g5:1 e5:.5 d5:.5 c5:2 | d5:1 f5:1 a5:1 f5:1 | d5:3 _:1', lead: '_:4 | _:3 g4:.5 c5:.5 | _:4 | _:2 c5:1 a4:1 | _:4 | _:3 e5:.5 g5:.5 | _:4 | _:2 g4:1 b4:1', ctr: 'c5:4 | g4:4 | a4:4 | e4:2 g4:2 | a4:4 | c5:2 g4:2 | f4:4 | c5:2 b4:2', pulse: { a: '0.1.2.1.|0.2.1.2.' }, bass: { b: 'r.......' }, pap: { p: 'b.......|....b...' } },
    { bars: 8, ch: 'Am7 | Em7 | Fmaj7 | C/E | Am7 | Em7 | Fadd9 | Gsus4 G', pad: 1, ctr: 'e5:3 d5:1 | b4:4 | c5:2 a4:2 | g4:4 | c5:2 e5:2 | d5:2 b4:2 | a4:2 c5:2 | c5:2 b4:2', lead: '_:2 a5:1 e5:1 | _:2 g5:1 d5:1 | _:2 e5:1 c5:1 | _:2 d5:1 e5:1 | _:2 a5:1 c6:1 | _:2 b5:1 g5:1 | _:2 f5:1 a5:1 | g5:2 _:2', pulse: { a: '0...1...|2...1...' }, bass: { b: 'r.......' } },
    { bars: 4, vol: 1.15, ch: 'F | C/E | Fadd9 | Gsus4', pad: .85, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | _:4 | c5:.5 d5:.5 _:3 | _:4', lead2: '_:4 | _:4 | _:4 | _:1 g5:3', pulse: { a: '0...0...' } },
  ] };

S.queue = { name: '一人一袋', bpm: 116, key: 4, swing: .58,
  parts: { lead: P('box', 'lead', .149, .1, .25, 0, 'mar'), lead2: P('flu', 'lead', .15, -.15, .3), ctr: P('piz', 'counter', .203, .32, .22), comp: P('mar', 'harmony', .216, -.28, .18), pad: P('pad', 'harmony', .04, 0, .3), bass: P('bass', 'bass', .11, 0, .05), pap: P('paper', 'rhythm', .187, .25, .1) },
  form: [
    { bars: 4, vol: 1.3, ch: 'C6 | % | Fadd9 | G', comp: { a: '..1...2.|..1.2.2.' }, bass: { b: 'r...f...' }, pap: { p: 'x.x.x.x.|x.x.o.x.' }, ctr: '_:4 | _:3 g4:.5 a4:.5 | c5:.5 _:3.5 | _:2 b4:.5 d5:.5 g4:1' },
    { bars: 8, vol: 1.05, ch: 'C6 | Am7 | Dm7 | G7 | C6 | Am7 | Dm7 G7 | C', pad: .6, lead: 'c5:.75 e5:.25 d5:.5 a4:.5 c5:.5 d5:.5 g5:1 | _:4 | d5:.75 f5:.25 e5:.5 c5:.5 d5:.5 f5:.5 a5:1 | _:4 | c5:.75 e5:.25 d5:.5 a4:.5 c5:.5 d5:.5 g5:1 | _:4 | f5:.5 e5:.5 d5:.5 a4:.5 b4:.5 d5:.5 g5:.5 e5:.5 | c5:.5 _:.5 c5:.5 _:2.5', lead2: '_:4 | _:1 a5:.5 g5:.5 e5:.5 g5:.5 c5:1 | _:4 | _:1 b5:.5 a5:.5 g5:.5 f5:.5 d5:1 | _:4 | _:1 a5:.5 g5:.5 e5:.5 c5:.5 e5:1 | _:4 | _:2 e5:.5 g5:.5 c6:1', comp: { a: '..1...2.|..1.2.2.' }, bass: { b: 'r...f...|r...r.f.' }, pap: { p: 'x.x.o.x.|x.x.o.xx' } },
    { bars: 8, vol: 0.9, ch: 'Fadd9 | C/E | Dm7 | C | Fadd9 | C/E | D7 | G7sus4 G7', pad: 1, lead2: 'a5:1 c6:.5 a5:.5 g5:1 f5:1 | e5:1.5 g5:.5 c5:2 | f5:1 a5:.5 f5:.5 e5:1 d5:1 | e5:2 _:2 | a5:1 c6:.5 a5:.5 g5:1 f5:1 | e5:.5 g5:1 c6:1.5 _:1 | a5:1 f#5:1 d5:1 c6:1 | b5:1 g5:1 _:2', ctr: 'f4:.5 _:.5 a4:.5 _:.5 c5:.5 _:1.5 | g4:.5 _:.5 c5:.5 _:.5 e5:.5 _:1.5 | a4:.5 _:.5 f4:.5 _:.5 a4:.5 _:1.5 | g4:.5 _:.5 e5:.5 d5:.5 c5:.5 b4:.5 g4:1 | f4:.5 _:.5 a4:.5 _:.5 c5:.5 _:1.5 | g4:.5 _:.5 c5:.5 _:.5 e5:.5 _:1.5 | f#4:.5 _:.5 a4:.5 _:.5 c5:.5 _:1.5 | _:2 b4:.5 a4:.5 g4:.5 f4:.5', comp: { a: '..1.2...|0..2..1.' }, bass: { b: 'r...f...' }, pap: { p: 'x.x.o.x.' } },
    { bars: 8, ch: 'C6 | Am7 | Dm7 | G7 | C6 | Fadd9 | Dm7 G7 | C', pad: .8, lead: 'c5:.75 e5:.25 d5:.5 a4:.5 c5:.5 d5:.5 g5:1 | _:3 e5:.5 g5:.5 | a5:.75 g5:.25 f5:.5 d5:.5 f5:.5 a5:.5 c6:1 | b5:.5 g5:1 _:2.5 | c5:.75 e5:.25 d5:.5 a4:.5 c5:.5 d5:.5 g5:1 | a5:.5 c6:1 a5:.5 g5:.5 f5:.5 c5:1 | f5:.5 e5:.5 d5:.5 a4:.5 b4:.5 d5:.5 g4:.5 b4:.5 | c5:.5 _:.5 c6:.5 _:2.5', lead2: '_:4 | c5:1 e5:1 a5:1 _:1 | _:4 | _:1.5 d5:.5 f5:.5 g5:.5 b5:1 | _:4 | _:4 | _:4 | _:4', ctr: 'e4:.5 _:.5 g4:.5 _:.5 a4:.5 _:.5 g4:.5 _:.5 | a4:.5 _:.5 c5:.5 _:.5 e5:.5 _:1.5 | f4:.5 _:.5 a4:.5 _:.5 d5:.5 _:1.5 | g4:.5 _:.5 b4:.5 _:.5 d5:.5 _:1.5 | e4:.5 _:.5 g4:.5 _:.5 a4:.5 _:.5 g4:.5 _:.5 | f4:.5 _:.5 a4:.5 _:.5 c5:.5 _:1.5 | a4:.5 _:.5 f4:.5 _:.5 g4:.5 _:1.5 | _:2 g4:.5 a4:.5 b4:.5 _:.5', comp: { a: '..1...2.|..1.2.2.' }, bass: { b: 'r...f...|r...r.f.' }, pap: { p: 'x.x.o.x.|x.x.o.xx' } },
    { bars: 8, vol: 0.92, ch: 'Am7 | Em7 | Fadd9 | C/E | Dm7 | Am7 | D7 | G7sus4 G', pad: 1.6, lead2: 'e5:2 a5:1 g5:1 | b4:2 d5:1 e5:1 | c5:1 a4:1 f5:2 | e5:3 _:1 | f5:2 a5:1 e5:1 | g5:2 e5:1 c5:1 | d5:1 f#5:1 a5:2 | g5:2 _:2', ctr: 'c5:.5 _:1.5 e5:.5 _:1.5 | g4:.5 _:1.5 b4:.5 _:1.5 | a4:.5 _:1.5 c5:.5 _:1.5 | g4:.5 _:1.5 c5:.5 g4:.5 e4:.5 _:.5 | a4:.5 _:1.5 d5:.5 _:1.5 | a4:.5 _:1.5 c5:.5 _:1.5 | f#4:.5 _:1.5 c5:.5 _:1.5 | c5:.5 _:1.5 b4:.5 d5:.5 g4:.5 _:.5', bass: { b: 'r.......' }, pap: { p: 'x...x...' } },
    { bars: 4, vol: 1.2, ch: 'C6 | Fadd9 | C/E | G7sus4', pad: .5, lead: 'c5:.75 e5:.25 d5:.5 a4:.5 _:2 | _:4 | _:2 c5:.5 d5:.5 g5:1 | _:4', comp: { a: '..1...2.|..1.2.2.' }, bass: { b: 'r...f...' }, pap: { p: 'x.x.o.x.' }, ctr: '_:4 | _:2 c5:.5 a4:.5 f4:.5 _:.5 | _:4 | _:1 g4:.5 _:.5 g4:.5 _:.5 g4:.5 _:.5' },
  ] };

S.walk = { name: '往北走', bpm: 92, key: 0,
  parts: { lead: P('flu', 'lead', .192, -.06, .4), lead2: P('str', 'lead', .143, .15, .4, 4200), ctr: P('box', 'counter', .0868, .3, .45), step: P('mar', 'harmony', .216, -.25, .22), pad: P('pad', 'harmony', .065, 0, .35), bass: P('bass', 'bass', .137, 0, .08), pap: P('paper', 'rhythm', .17, .2, .12) },
  form: [
    { bars: 2, vol: 1.5, ch: 'Am | F', pad: .7, step: { a: '0.1.0.2.' }, pap: { p: 'x...o...' } },
    { bars: 8, ch: 'Am | C/E G/B | C | Fmaj7 | Am7 | Em7 | Fadd9 | Gsus4 G', pad: .8, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 g5:3 | e5:1.5 d5:.5 c5:1 g4:1 | a4:3 _:1 | c5:1.5 e5:.5 d5:1 a5:1 | g5:1 e5:2 _:1 | f5:1 e5:1 d5:1 c5:1 | d5:3 _:1', step: { a: '0.1.0.2.|0.1.2.1.' }, bass: { b: 'r...r...' }, pap: { p: 'x...o...|x...o.x.' }, ctr: '_:4 | _:2 b5:.5 d6:.5 _:1 | _:4 | _:1 e5:1 c5:1 _:1 | _:4 | _:2 g5:.5 b5:.5 _:1 | _:4 | _:1 g5:1 b5:1 _:1' },
    { bars: 8, vol: 0.88, ch: 'C | G/B | Am7 | Em7 | Fadd9 | C/E | Dm7 | Gsus4 G', pad: 1.1, lead2: 'g5:2 c6:1 b5:1 | d6:2 g5:2 | c6:1.5 b5:.5 a5:1 e5:1 | g5:3 _:1 | a5:1 c6:1 f5:2 | g5:1 e5:3 | d5:1 f5:1 a5:1 c6:1 | g5:2 b5:1 _:1', lead: 'e5:4 | d5:2 b4:2 | c5:2 e5:2 | b4:2 d5:1 e5:1 | c5:2 a4:2 | c5:3 g4:1 | a4:2 f5:2 | d5:3 _:1', step: { a: '0.1.2.1.|0.2.1.2.' }, bass: { b: 'r...f...' }, pap: { p: 'x.x.o.x.' } },
    { bars: 6, vol: 1.15, ch: 'Fmaj7 | Em7 | Dm7 | Am7 | Fmaj7 | G7sus4 G', pad: 1, bass: { b: 'r.......' }, ctr: 'a5:1 e5:1 c5:2 | g5:1 d5:1 b4:2 | f5:1 c5:1 a4:2 | e5:1 g5:1 c5:2 | a5:1 c6:1 e5:2 | d5:1 g5:1 b5:2', step: { a: '0...1...' }, pap: { p: 'x...x...' }, lead: '_:4 | _:4 | _:4 | _:4 | _:4 | _:2 g4:1 b4:1' },
    { bars: 8, vol: 0.86, ch: 'Am7 | C/E G/B | Cadd9 | Fmaj7 | Am7 | Em7 | Fmaj7 G | Am7', pad: 1.1, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 g5:3 | a5:1.5 g5:.5 e5:1 d5:1 | c5:3 _:1 | c5:1.5 e5:.5 d5:1 a5:1 | b5:1 g5:3 | a5:1 c6:1 b5:1 g5:1 | a5:3 _:1', lead2: 'e4:4 | d5:2 b4:2 | g4:2 c5:2 | a4:4 | g4:2 c5:2 | b4:2 e5:2 | c5:2 d5:2 | c5:3 _:1', step: { a: '0.1.2.1.|0.1.2.3.' }, bass: { b: 'r...f...' }, pap: { p: 'x.x.o.x.|x.x.o.xx' }, ctr: '_:4 | _:2 b5:.5 d6:.5 _:1 | _:4 | _:1 e6:1 c6:1 _:1 | _:4 | _:4 | _:4 | _:1 e6:.5 c6:.5 a5:1 _:1' },
  ] };

S.hope = { name: '清晨有人敲門', bpm: 72, key: -2, top: true,
  parts: { lead: P('box', 'lead', .161, .08, .45), lead2: P('flu', 'lead', .18, -.12, .45), ctr: P('str', 'counter', .105, .25, .45, 4000), vox: P('vox', 'air', .0688, 0, .6), arp: P('mar', 'harmony', .203, -.3, .3), pad: P('pad', 'harmony', .07, 0, .4), bass: P('bass', 'bass', .137, 0, .1), pap: P('paper', 'rhythm', .136, .25, .15), bird: P('bird', 'air', .0286, .5, .8) },
  form: [
    { bars: 4, vol: 1.2, ch: 'Fadd9 | Cadd9 | Fadd9 | Gsus4', pad: 1, lead: '_:2 g5:1 c6:1 | e6:2 _:2 | _:2 a5:1 c6:1 | d6:3 _:1', bird: { n: '1:0 6.5:1 11:2' } },
    // 只唱動機的前半句，弦樂和八音盒接話：有人敲門，有人應
    { bars: 8, vol: 1.05, ch: 'Cadd9 | Am7 | Fadd9 | Gsus4 G | Em7 | Am7 | Dm7 | Gsus4 G', pad: .8, lead2: 'c5:1.5 e5:.5 d5:1 a4:1 | _:4 | c5:.5 d5:.5 g5:3 | _:4 | g5:1.5 b5:.5 a5:1 e5:1 | _:4 | g5:.5 a5:.5 d6:3 | _:4', ctr: 'g4:4 | c5:1 d5:1 e5:2 | a4:4 | d5:1 c5:1 b4:2 | b4:4 | a4:1 c5:1 e5:2 | a4:2 f4:2 | c5:2 b4:2', lead: '_:4 | _:2 e6:1 c6:1 | _:4 | _:2 g5:1 b5:1 | _:4 | _:2 a5:1 c6:1 | _:4 | _:2 b5:1 g5:1', arp: { a: '0...1.2.|0...2.1.' }, bass: { b: 'r.......' }, bird: { n: '15:1 30:0' } },
    // 動機倒過來：往下的變往上，門開了
    { bars: 8, vol: 0.92, ch: 'Fadd9 | C/E Em7 | Dm7 | Am7 | Fadd9 | C/E | Dm7 | Gsus4 G', pad: 1, lead: 'g5:1.5 e5:.5 f5:1 c6:1 | c6:.5 b5:.5 e5:3 | f5:1.5 d5:.5 a5:1 d6:1 | c6:3 _:1 | a5:1.5 g5:.5 c6:1 f5:1 | g5:1 e6:2 c6:1 | d6:1 a5:1 f5:1 a5:1 | g5:2 b5:1 _:1', lead2: '_:4 | _:2 g5:1 b5:1 | _:4 | _:1 e5:1 a5:1 g5:1 | _:4 | _:4 | _:4 | _:4', ctr: 'a4:2 c5:2 | g4:2 b4:2 | a4:2 f4:2 | a4:2 e5:2 | c5:2 a4:2 | c5:2 g4:2 | f4:2 a4:2 | c5:2 b4:2', arp: { a: '0.1.2.1.|0.2.3.2.' }, bass: { b: 'r.....f.' }, pap: { p: 'x...x...' }, vox: 'f4:4 | g4:4 | f4:4 | e4:4 | f4:4 | g4:4 | f4:4 | g4:4' },
    { bars: 8, vol: 0.78, key: 0, ch: 'Cadd9 | C/E G/B | Am7 | Fadd9 | C/E | Fadd9 | Dm7 G7 | Cadd9', pad: 1, lead: 'c5:1.5 e5:.5 d5:1 a4:1 | c5:.5 d5:.5 g5:3 | a5:1.5 b5:.5 c6:1 e5:1 | g5:2 f5:1 c5:1 | c5:1.5 e5:.5 d5:1 g5:1 | a5:.5 c6:.5 c6:2 g5:1 | f5:1.5 e5:.5 d5:1 g5:1 | e5:3 _:1', lead2: 'e5:2 g5:2 | e5:2 b5:2 | e5:2 g5:1 e5:1 | c6:3 _:1 | e5:2 g5:1 c6:1 | f5:3 c5:1 | a5:2 b5:2 | g5:3 _:1', ctr: 'g4:2 c5:2 | g4:2 d5:2 | e5:2 c5:2 | c5:2 a4:2 | g4:2 e5:2 | f4:2 a4:2 | d5:2 b4:2 | e5:3 _:1', arp: { a: '0.1.2.3.|0.2.3.2.' }, bass: { b: 'r...f...' }, pap: { p: 'x...x.x.' }, vox: 'e4:4 | g4:4 | e4:4 | f4:4 | g4:4 | f4:4 | f4:2 g4:2 | g4:3 _:1' },
    { bars: 4, vol: 1.1, key: 0, ch: 'Fadd9 | C/E | Fadd9 | Bbadd9', pad: .9, lead: '_:1 g5:1 c6:1 a5:1 | _:4 | _:1 a5:1 c6:1 d6:1 | _:4', lead2: '_:4 | _:1 c5:1 e5:2 | _:4 | _:1 d5:1 f5:2', arp: { a: '0...1...' }, bird: { n: '7:2 14:1' } },
  ] };

const FULL_CTR = 'g4:2 c5:2 | g4:2 d5:2 | c5:2 e5:2 | d5:2 b4:2 | e5:2 c5:2 | a4:2 c5:2 | d5:2 b4:2 | e5:2 g4:1 _:1';
S.ending = { name: '第七個音', bpm: 84, key: 2, top: true, loopFrom: 7,   // 只唱一次；安靜幾秒後，剩下最後那段鋪底和燈光一直亮著
  parts: { lead: P('box', 'lead', .167, .06, .42), lead2: P('flu', 'lead', .18, -.12, .42), ctr: P('str', 'counter', .121, .28, .42, 4200), vox: P('vox', 'air', .0813, 0, .55), arp: P('mar', 'harmony', .216, -.3, .28), pad: P('pad', 'harmony', .07, 0, .38), bass: P('bass', 'bass', .147, 0, .1), pap: P('paper', 'rhythm', .153, .25, .15), spark: P('ep', 'air', .056, .4, .55) },
  form: [
    { bars: 8, vol: 1.2, ch: 'C | C/E Em | Fmaj7 | Gsus4 G | Am | Fadd9 | Dm G | C', lead: THEME, pad: .5, spark: '_:4 | _:4 | _:4 | _:2 g5:1 b5:1 | _:4 | _:4 | _:4 | _:1 g5:1 e5:2' },
    { bars: 8, ch: LIFT_CH, pad: .9, lead2: LIFT, arp: { a: '0..1..2.|0..2..1.' }, ctr: '_:4 | _:2 c5:1 a4:1 | a4:4 | d5:2 b4:2 | g4:2 c5:2 | c5:2 a4:2 | a4:2 f4:2 | c5:2 b4:2', bass: { b: 'r.......' } },
    { bars: 8, vol: 0.85, ch: 'Cadd9 | C/E G/B | Fmaj7 | Gsus4 G | Am7 | Fadd9 | Dm7 G7 | Cadd9', pad: 1, lead: THEME, lead2: '_:4 | _:1 b5:1 d6:1 b5:1 | c6:2 g5:2 | g5:1 a5:1 b5:2 | e5:2 a5:2 | f5:1 a5:1 c6:2 | a5:2 b5:2 | c6:3 _:1', ctr: FULL_CTR, arp: { a: '0.1.2.1.|0.2.3.2.' }, bass: { b: 'r...f...' }, pap: { p: 'x...x...' } },
    { bars: 8, vol: 0.95, ch: 'Fadd9 | C/E | Dm7 | Am7 | Fadd9 | C/E | Dm7 | Asus4 A', pad: 1.1, lead2: 'a5:1 c6:2 a5:1 | g5:3 e5:1 | f5:1 a5:2 f5:1 | e5:3 _:1 | a5:1 c6:1 d6:1 c6:1 | g5:2 c6:2 | a5:1 f5:1 d5:1 f5:1 | e5:3 _:1', ctr: 'c5:2 f4:2 | c5:2 g4:2 | a4:2 d5:2 | c5:2 a4:2 | c5:2 f5:2 | e5:2 g4:2 | f4:2 a4:2 | d5:2 c#5:2', vox: 'f4:4 | g4:4 | f4:4 | e4:4 | f4:4 | g4:4 | f4:4 | e4:4', arp: { a: '0...2...|1...2...' }, bass: { b: 'r.......' } },
    { bars: 8, vol: 0.8, key: 4, ch: 'Cadd9 | C/E G/B | Fmaj7 | Gsus4 G | Am7 | Fadd9 | Dm7 G7 | Am7', pad: 1, lead: THEME.replace('e5:3 _:1', 'c5:3 g4:1'), lead2: 'e5:2 g5:2 | d5:1 b5:1 d6:2 | c6:2 g5:2 | g5:1 a5:1 b5:2 | e5:2 a5:2 | f5:1 a5:1 c6:2 | a5:2 b5:2 | c6:2 a5:2', ctr: FULL_CTR.replace('e5:2 g4:1 _:1', 'e5:2 c5:2'), vox: 'e4:4 | g4:4 | e4:4 | g4:4 | e4:4 | f4:4 | f4:2 g4:2 | e4:4', arp: { a: '0.1.2.3.|0.2.3.2.' }, bass: { b: 'r...f...' }, pap: { p: 'x...x.x.' }, spark: '_:4 | _:4 | _:4 | _:2 b5:1 d6:1 | _:4 | _:4 | _:4 | _:2 e6:1 c6:1' },
    // 最後一次：第七個音回到 do
    { bars: 8, key: 4, ch: 'Fadd9 | C/E | Dm7 | G7sus4 G | Cadd9 | Fadd9 | Cadd9 | %', pad: .9, lead: '_:1 a5:1 c6:1 g5:1 | _:4 | _:1 f5:1 a5:1 e5:1 | d5:3 _:1 | c5:1.5 e5:.5 d5:1 a4:1 | c5:1 d5:1 c5:2 | _:4 | _:4', lead2: '_:4 | _:1 g5:1 e5:2 | _:4 | _:2 g5:1 b5:1 | e5:3 _:1 | a5:2 f5:2 | g5:3 _:1 | _:4', ctr: 'a4:4 | g4:4 | f4:2 a4:2 | c5:2 b4:2 | g4:4 | a4:4 | g4:4 | e4:3 _:1', arp: { a: '0...1...|2...1...' }, bass: { b: 'r.......' }, spark: '_:4 | _:4 | _:4 | _:4 | _:4 | _:4 | _:1 g5:1 c6:1 d6:1 | g6:3 _:1' },
    { bars: 3, key: 4, ch: 'C | % | %' },
    { bars: 12, vol: 1.35, key: 4, ch: 'Fadd9 | C/E | Fadd9 | C/E | Am | Fadd9 | C/E | Gsus4 | Fadd9 | C/E | Fadd9 | C', pad: .9, vox: '_:4 | _:4 | a4:4 | g4:4 | _:4 | a4:4 | g4:4 | _:4 | _:4 | g4:4 | a4:4 | g4:4', spark: '_:4 | _:1 g5:1 c6:2 | _:4 | _:1 g5:1 e6:2 | _:4 | _:1 a5:1 c6:2 | _:4 | _:1 g5:1 d6:2 | _:4 | _:1 c6:.5 d6:.5 g6:2 | _:4 | _:2 e6:2' },
  ] };

/* ───────────────────────── 編譯 ───────────────────────── */
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [4, 7, 10], maj7: [4, 7, 11], m7: [3, 7, 10], add9: [2, 4, 7], sus4: [0, 5, 7], '7sus4': [5, 7, 10], 6: [4, 7, 9] };
function chord(s) {
  const m = /^([A-G])([#b]?)(maj7|m7|m|add9|7sus4|sus4|6|7|)(?:\/([A-G]))?$/.exec(s); if (!m) throw new Error(`和弦看不懂：${s}`);
  const r = PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return { root: r, bass: m[4] ? PC[m[4].toLowerCase()] : r, pcs: Q[m[3]].map((x) => (x + r + 12) % 12) };
}
// 和弦配置：跟前一個和弦走最短的路（聲部進行），留在 E4–A5 之間，低處不擠
function voice(c, key, prev) {
  const opt = c.pcs.map((p) => { const o = []; for (let m = 63; m <= 81; m++) if ((m - key - p + 120) % 12 === 0) o.push(m); return o; });
  let best = null, bc = 1e9;
  for (const a of opt[0]) for (const b of opt[1]) for (const d of opt[2]) {
    const v = [a, b, d].sort((x, y) => x - y), lo = v[1] - v[0], hi = v[2] - v[1];
    let k = (lo < 3 ? 5 : 0) + (hi < 2 ? 5 : 0) + Math.max(0, v[2] - v[0] - 12) * 0.8 + Math.abs((v[0] + v[1] + v[2]) / 3 - 71) * 0.5;
    if (prev) k += v.reduce((s, x, i) => s + Math.abs(x - prev[i]), 0) * 0.7;
    if (k < bc) { bc = k; best = v; }
  }
  return best;
}
function tune(str, beats, bars, where) {
  let b = 0; const ev = [];
  for (const w of str.split(/\s+/)) {
    if (w === '|') { if (Math.abs(b % beats) > 1e-6) throw new Error(`小節不齊：${where} 第 ${b / beats} 小節`); continue; }
    const [n, l] = w.split(':'), d = +l;
    if (n !== '_') { const m = /^([a-g])(#?)(\d)$/.exec(n); ev.push({ b, d, m: PC[m[1]] + (m[2] ? 1 : 0) + (+m[3] + 1) * 12 }); }
    b += d;
  }
  if (Math.abs(b - bars * beats) > 1e-6) throw new Error(`長度不對：${where} ${b}/${bars * beats}`);
  return ev;
}
const compiled = {};
// 回傳 { ev:[{t, d, p, m, v}], len, cues, loop, first }，時間單位秒。純資料，不碰音訊
export function compile(id) {
  if (compiled[id]) return compiled[id];
  const s = S[id], beats = s.beats || 4, spb = 60 / s.bpm, sw = s.swing || 0.5, R = rng(id.length * 7919 + s.bpm);
  const at = (b) => { const i = Math.floor(b + 1e-9), f = b - i; return (i + (f < 0.5 ? f * 2 * sw : sw + (f - 0.5) * 2 * (1 - sw))) * spb; };
  const ev = [], cues = []; let bar0 = 0, prev = null;
  for (const sec of s.form) {
    const key = sec.key ?? s.key, vol = sec.vol ?? 1, b0 = bar0 * beats, chs = [], bars = sec.ch.split('|').map((x) => x.trim().split(/\s+/));
    if (bars.length !== sec.bars) throw new Error(`${id} 和弦小節數不對 ${bars.length}/${sec.bars}`);
    cues.push(b0 * spb);
    bars.forEach((names, i) => { if (names[0] === '%') { names = bars[i] = bars[i - 1]; } names.forEach((n, j) => { const c = chord(n); prev = voice(c, key, prev); chs.push({ b: i * beats + (j * beats) / names.length, d: beats / names.length, v: prev, bass: c.bass, root: c.root, name: n }); }); });
    const chAt = (b) => { let r = chs[0]; for (const c of chs) if (c.b <= b + 1e-9) r = c; return r; };
    const put = (p, b, d, m, v) => { const t = at(b0 + b); ev.push({ t: Math.max(0, t + (b0 + b ? (R() - 0.5) * 0.012 : 0)), d: at(b0 + b + d) - t, p, m, v: v * vol * (0.93 + R() * 0.14), sec: cues.length - 1, b: b0 + b, name: chAt(b).name }); };
    let sung = 0; for (const [p, w] of Object.entries(sec)) if (s.parts[p]?.l === 'lead') for (const n of tune(w, beats, sec.bars, `${id}.${p}`)) sung += n.d;
    const crowded = sung > sec.bars * beats * .5;
    for (const [p, w] of Object.entries(sec)) {
      const part = s.parts[p]; if (!part) { if (!['bars', 'ch', 'key', 'vol'].includes(p)) throw new Error(`${id} 沒有聲部 ${p}`); continue; }
      if (!MIX[part.l] || part.l === 'counter' && crowded) continue;
      if (typeof w === 'string') {
        const notes = tune(w, beats, sec.bars, `${id}.${p}.${cues.length}`);
        notes.forEach((n, i) => { const nx = notes[i + 1], pos = n.b % beats, rise = 0.9 + 0.1 * Math.sin((Math.PI * (n.b % (beats * 4))) / (beats * 4)); put(p, n.b, n.d, n.m + key, rise * (pos === 0 ? 1.05 : pos % 1 ? 0.86 : 0.95) * (nx && nx.m - n.m < -7 ? 0.95 : 1)); });
      } else if (typeof w === 'number') {   // 鋪底：同音不重彈，直接連下去
        const live = [null, null, null];
        chs.forEach((c) => c.v.forEach((m, i) => { const q = live[i]; if (q && q.m === m && q.d < beats * 4) q.d += c.d; else live[i] = (ev.pad ||= [], ev.pad.push({ p, b: c.b, d: c.d, m, v: w }), ev.pad.at(-1)); }));
        for (const n of ev.pad) put(p, n.b, n.d, n.m, n.v * (n.m > 76 ? 0.8 : 1)); ev.pad = null;
      } else if (w.n) for (const x of w.n.split(' ')) { const [b, k] = x.split(':'); put(p, +b, 1, +k, 1); }
      else {
        const src = w.a || w.b || w.p, pats = src.split('|');
        for (let i = 0; i < sec.bars; i++) {
          const pat = pats[i % pats.length], st = beats / pat.length;
          for (let j = 0; j < pat.length; j++) {
            const c = pat[j]; if (c === '.') continue;
            const b = i * beats + j * st, h = chAt(b), on = j === 0 ? 1 : (j * st) % 1 ? 0.74 : 0.86;
            if (w.a) { const k = +c; put(p, b, 1, h.v[k % 3] + 12 * Math.floor(k / 3), on * (k > 2 ? 0.7 : 1)); }
            else if (w.p) put(p, b, 0.25, { x: 0, o: 1, b: 2, w: 3 }[c], c === 'o' ? 0.62 : j % 2 ? 0.4 : 0.62);
            else { let n = 1; while (j + n < pat.length && pat[j + n] === '.') n++; let m = (c === 'f' ? h.root + 7 : h.bass) + key + 48; while (m < 50) m += 12; while (m > 61) m -= 12; put(p, b, n * st, m, on); }
          }
        }
      }
    }
    bar0 += sec.bars;
  }
  ev.sort((a, b) => a.t - b.t);
  const loop = cues[s.loopFrom || 0], first = Math.max(0, ev.findIndex((e) => e.t >= loop - 0.02));   // 循環回到哪裡：第幾秒、第幾個音
  return (compiled[id] = { id, ev, len: bar0 * beats * spb, cues, spb, beats, loop, first });
}

// 各曲音量校正（量測後填入，讓每首響度接近）
const TRIM = { title: 0.84, town: 0.96, dusk: 0.88, home: 0.96, quiet: 1.01, tense: 1.02, shelter: 0.95, queue: 0.99, walk: 0.92, hope: 0.9, ending: 0.87 };

export const TRACKS = Object.keys(S).map((id) => ({ id, title: S[id].name, seconds: +compile(id).len.toFixed(2) }));

/* ───────────────────────── 播放 ───────────────────────── */
function room(ctx) {   // 一間亮的木房間：先有幾下近的反射，尾巴越後面越柔
  const n = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, n, ctx.sampleRate), R = rng(20261225);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0, hp = 0;
    for (let i = Math.floor(ctx.sampleRate * 0.016); i < n; i++) {
      const x = i / n, k = 0.75 - 0.5 * x; lp += k * (R() * 2 - 1 - lp); hp += 0.055 * (lp - hp);
      d[i] = (lp - hp) * Math.exp(-5.4 * x) * (1 - x) * Math.min(1, x * 40);
    }
    for (let e = 0; e < 5; e++) d[Math.floor(ctx.sampleRate * (0.011 + e * 0.0093 + c * 0.0031 + R() * 0.004))] += 0.7 * 0.7 ** e * (e % 2 ? -1 : 1);
    let p = 0; for (let i = 0; i < n; i++) p += d[i] * d[i]; p = Math.sqrt(p); for (let i = 0; i < n; i++) d[i] /= p;
  }
  return ir;
}
// 記得自己走到哪裡的淡入淡出：中途改方向不會跳一格
function fader(param, v0) {
  let a = v0, b = v0, t0 = 0, t1 = 0; param.value = v0;
  const at = (t) => (t >= t1 ? b : t <= t0 ? a : a + ((b - a) * (t - t0)) / (t1 - t0));
  return { at, to(v, now, s) { const c = at(now); param.cancelScheduledValues(0); param.setValueAtTime(c, now); param.linearRampToValueAtTime(v, now + Math.max(0.02, s)); a = c; b = v; t0 = now; t1 = now + Math.max(0.02, s); } };
}

function engine(ctx, destination) {
  const dry = ctx.createGain(), wet = ctx.createGain(), hp = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), air = ctx.createBiquadFilter(), out = ctx.createGain(), verb = ctx.createConvolver();
  verb.normalize = false; verb.buffer = room(ctx);
  hp.type = 'highpass'; hp.frequency.value = 130; hp.Q.value = 0.6; shelf.type = 'lowshelf'; shelf.frequency.value = 300; shelf.gain.value = -2.5;
  air.type = 'highshelf'; air.frequency.value = 2100; air.gain.value = -3;
  dry.connect(hp); wet.connect(verb); verb.connect(hp); hp.connect(shelf); shelf.connect(air); air.connect(out); out.connect(destination);

  function open(id, layers, only) {
    const s = S[id], c = compile(id), bus = ctx.createGain(), send = ctx.createGain(), fades = [fader(bus.gain, 0), fader(send.gain, 0)], live = new Set(), nodes = [bus, send], gates = {};
    bus.connect(dry); send.connect(wet);
    for (const l of LAYERS) gates[l] = [];
    const ins = {};
    for (const [p, d] of Object.entries(s.parts)) {
      const g = ctx.createGain(), sg = ctx.createGain(); let tail = g;
      const lv = (layers[d.l] ?? 1) * MIX[d.l]; gates[d.l].push(fader(g.gain, only && !only.includes(p) ? 0 : lv)); sg.gain.value = d.send;
      if (d.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = d.lp; f.Q.value = 0.5; tail.connect(f); tail = f; nodes.push(f); }
      if (ctx.createStereoPanner) { const f = ctx.createStereoPanner(); f.pan.value = d.pan; tail.connect(f); tail = f; nodes.push(f); }
      tail.connect(bus); tail.connect(sg); sg.connect(send); nodes.push(g, sg); ins[p] = g;
    }
    return {
      id, c, i: 0, t0: 0, pass: 0, live, gates,
      peak: 0,
      sounding(t) { let n = 0; for (const x of live) if (x.t <= t && x.end > t) n++; return n; },
      note(e, t) {
        const d = s.parts[e.p], name = d.alt && this.pass % 2 ? d.alt : d.i, I = INST[name];
        const busy = this.sounding(t); if (d.l === 'air' && busy >= 24) return;   // 那一刻真的太擠，才省點綴
        const [buf, rate] = sample(ctx, name, e.m), src = ctx.createBufferSource(), g = ctx.createGain(), v = e.v * d.v;
        g.gain.value = I.hold ? 0 : v;   // 起始值先設好：WebKit 會在自動化開始前漏一格預設音量 1，聽起來就是爆音
        src.buffer = buf; src.connect(g); g.connect(ins[e.p]);
        let end = t + buf.duration / rate;
        if (I.hold) {
          src.loop = true; const len = Math.max(0.1, e.d), a = Math.min(I.att, len * 0.6), rel = I.rel, off = t + Math.max(a, len - (I.att < 0.1 ? 0.05 : 0)); end = off + rel;
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
          if (I.att < 0.1 && off - t > a + 0.1) g.gain.linearRampToValueAtTime(v * 0.82, off); else g.gain.setValueAtTime(v, off);
          g.gain.linearRampToValueAtTime(v * 0.25, off + rel * 0.45); g.gain.linearRampToValueAtTime(0, end);
          src.playbackRate.setValueAtTime(rate, t);
          if (I.vib && len > 0.55) {   // 抖音直接寫成曲線；不把任何節點接到 AudioParam
            const vd = end - t - 0.3, n = Math.ceil(vd * 40) + 2, cv = new Float32Array(n);
            for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * vd; cv[i] = rate * (1 + I.vib * Math.min(1, x / 0.7) * Math.sin(2 * Math.PI * 4.7 * x)); }
            src.playbackRate.setValueCurveAtTime(cv, t + 0.28, vd);
          }
          src.start(t, ((e.m * 0.137) % 1) * 1.5);
        } else { g.gain.setValueAtTime(v, t); src.playbackRate.setValueAtTime(rate, t); src.start(t); }
        src.stop(end + 0.01);
        const n = { src, g, t, end }; live.add(n); this.peak = Math.max(this.peak, busy + 1);
        src.onended = () => { live.delete(n); src.disconnect(); g.disconnect(); };
      },
      fade(v, now, sec) { for (const f of fades) f.to(v * TRIM[id], now, sec); },
      layer(l, v, now) { for (const f of gates[l]) f.to(v * MIX[l], now, 0.8); },
      close() { for (const n of [...live]) { n.src.onended = null; try { n.src.stop(); } catch {} n.src.disconnect(); n.g.disconnect(); } live.clear(); for (const n of nodes) n.disconnect(); },
    };
  }
  return { out, open,
    // 從第 i 個音開始、照出場順序，還沒算過的取樣；第四項是多久以後會用到
    needs: (id, i = 0) => { const s = S[id], { ev, len } = compile(id), seen = new Map(); for (let j = 0; j < ev.length; j++) { const e = ev[(i + j) % ev.length], k = i + j >= ev.length ? len : 0; [s.parts[e.p].i, s.parts[e.p].alt].forEach((n, alt) => { const z = n && `${n}${zoneOf(n, e.m)}`, at = e.t + k - ev[i].t + alt * len; if (n && !cache.has(z) && !(seen.get(z)?.[3] <= at)) seen.set(z, [n, e.m, z, at]); }); } return [...seen.values()].sort((a, b) => a[3] - b[3]); },
    kill() { for (const n of [dry, wet, verb, hp, shelf, air, out]) n.disconnect(); } };
}

/**
 * 遊戲用的播放器（一個 ctx 建一個就好）。
 *   play(id | null, { fade = 1.6, restart = false })  換曲並交叉淡化；同一首再叫一次不會重來。
 *       離開過的曲子再回來，從上次離開的下一個樂段接著走，不會每次都聽到同一個開頭（標題、清晨、結局除外）。
 *   layer('lead'|'counter'|'harmony'|'bass'|'rhythm'|'air', 0..1)  聲部音量，換曲後仍有效。
 *   duck(depth, 秒 = .4)  壓低：0 = 原音量，0.5 = 剩一半，1 = 完全安靜。
 *   preload(ids)  趁載入或標題畫面先把取樣一個一個算好；不叫也能用，只是第一次換到那首會晚零點幾秒出聲。
 *   dispose()     0.05 秒內收掉聲音再拆
 */
export function createScore(ctx, destination = ctx.destination) {
  const eng = engine(ctx, destination), layers = {}, duckF = fader(eng.out.gain, 1), left = {};
  let cur = null, old = [], want = null, load = null, timer = 0, dead = false, queue = [], depth = 0;
  const now = () => ctx.currentTime, running = () => ctx.state === 'running';
  const hidden = () => typeof document !== 'undefined' && document.hidden;

  function retire(tr, sec) { left[tr.id] = Math.max(0, now() - tr.t0); tr.fade(0, now(), sec); tr.dieAt = now() + sec + 0.05; old.push(tr); }
  function begin() {
    const { id, fade, restart } = want; want = null; load = null;
    for (const o of old) if (o.dieAt - now() > 0.3) { o.fade(0, now(), 0.25); o.dieAt = now() + 0.3; }   // 連續換曲：更早的那首快點收
    if (cur) { retire(cur, fade); cur = null; }
    if (!id) return;
    const c = compile(id); let from = 0;
    if (!restart && !S[id].top && left[id] > 6) { const p = left[id] % c.len; from = c.cues.find((x) => x > p - 1) ?? 0; }
    const i = Math.max(0, c.ev.findIndex((e) => e.t >= from - 0.02)), needs = eng.needs(id, i);
    queue = [...needs, ...queue.filter((q) => !needs.some((x) => x[2] === q[2]))];
    load = { id, fade, from, i, wait: needs.filter((q) => q[3] < 1.6) };   // 開頭要用的取樣分批算完才開播，這段時間舊曲繼續淡出
    launch(); warm();
  }
  function launch() {
    if (!load || !running() || load.wait.some((q) => !cache.has(q[2]))) return;
    const { id, fade, from, i } = load, tr = eng.open(id, layers); load = null;
    tr.t0 = now() + 0.12 - from; tr.i = i;
    tr.fade(1, now(), from ? Math.max(0.05, fade) : 0.08);   // 從頭開始就不必淡入，第一個音要聽得清楚
    cur = tr; pump();
  }
  // 取樣趁空檔一個一個先算好，不卡畫面
  let warming = 0, job = null;
  function warm() {
    if (warming || (!queue.length && !job) || dead) return;
    warming = setTimeout(() => { warming = 0; try { const t = performance.now(); do { if (!job) { const q = queue.shift(); if (!q) break; job = bake(ctx, q[0], q[1]); } if (job.next().done) job = null; } while (performance.now() - t < 6); if (load) launch(); } catch (e) { job = null; fail(e); } warm(); }, load ? 6 : 25);
  }
  function fail(e) { if (!fail.told) { fail.told = 1; console.warn('score', e); } }
  function pump() {
    if (dead || !running()) return;
    const t = now();
    if (old.length) old = old.filter((o) => (o.dieAt > t ? true : (o.close(), false)));
    if (want) begin(); else if (load) launch();
    if (!cur) return;
    const tr = cur, { ev, len, loop, first } = tr.c, lap = len - loop, ahead = t + (hidden() ? 2.6 : 1.1);
    const next = () => tr.t0 + ev[tr.i].t;
    if (next() < t - 0.25) {   // 睡著過：跳到現在，不補播，輕輕淡回來
      const gone = Math.floor((t - tr.t0 - loop) / lap); if (gone > 0) { tr.t0 += gone * lap; tr.pass += gone; }
      const p = t - tr.t0 + 0.05; tr.i = ev.findIndex((e) => e.t >= p); if (tr.i < 0) { tr.i = first; tr.t0 += lap; tr.pass++; }
      tr.fade(0, t, 0.02); tr.wake = t + 0.03;
    }
    if (tr.wake && t >= tr.wake) { tr.wake = 0; tr.fade(1, t, 1.2); }
    for (let n = 0; n < 400; n++) {
      const at = next(); if (at > ahead) break;
      tr.note(ev[tr.i], Math.max(at, now() + 0.005));
      if (++tr.i >= ev.length) { tr.i = first; tr.t0 += lap; tr.pass++; }
    }
  }
  timer = setInterval(() => { try { pump(); } catch (e) { fail(e); } }, 120);

  return {
    play(id, { fade = 1.6, restart = false } = {}) {
      if (dead) return;
      const k = id && S[id] ? id : null, going = want ? want.id : load ? load.id : cur && cur.id;
      if ((going || null) === k && !restart) return;
      if (want && cur && cur.id === k && !restart) { want = null; return; }
      want = { id: k, fade, restart }; pump();
    },
    layer(name, v) { if (dead || !LAYERS.includes(name)) return; const x = Math.min(1, Math.max(0, +v || 0)); layers[name] = x; if (cur) cur.layer(name, x, now()); },
    duck(d, sec = 0.4) { if (dead) return; depth = Math.min(1, Math.max(0, +d || 0)); duckF.to(1 - depth, now(), sec); },
    preload(ids = Object.keys(S)) { if (dead) return; for (const id of [].concat(ids)) if (S[id]) for (const q of eng.needs(id)) if (!queue.some((x) => x[2] === q[2])) queue.push(q); warm(); },
    dispose() {
      if (dead) return; dead = true; clearInterval(timer); clearTimeout(warming); want = load = null; queue = [];
      const all = cur ? [...old, cur] : old; old = []; cur = null; duckF.to(0, now(), 0.05);
      setTimeout(() => { for (const o of all) o.close(); eng.kill(); }, 120);
    },
    get state() { return { id: cur && cur.id, want: want ? want.id : load && load.id, voices: cur ? cur.sounding(now()) : 0, queued: queue.length, peak: cur ? cur.peak : 0, fading: old.length, pos: cur ? now() - cur.t0 : 0, pass: cur ? cur.pass : 0 }; },
  };
}

// 離線算圖：檢查與試聽用。opt.only 只留某幾個聲部
export async function renderTrack(id, seconds = compile(id).len + 3, opt = {}) {
  const C = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, ctx = new C(2, Math.ceil(seconds * SR), SR);
  const eng = engine(ctx, ctx.destination), tr = eng.open(id, opt.layers || {}, opt.only), { ev, len, loop, first } = tr.c;
  tr.fade(1, 0, 0.02);
  for (let t0 = 0; t0 + (tr.pass ? loop : 0) < seconds; t0 += len - loop, tr.pass++) for (let i = tr.pass ? first : 0; i < ev.length; i++) { const t = t0 + ev[i].t; if (t < seconds) { for (const n of tr.live) if (n.end <= t) tr.live.delete(n); tr.note(ev[i], t); } }
  return ctx.startRendering();
}
