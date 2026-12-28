// 介面層：全部是 DOM + SVG，不依賴 three。樣式在 ui.css（由 build.ts 內嵌）。
import { storeUrl, PROMO_QR } from './promo.js';
import { portraitSteps } from './actors.js';
import { parse } from './save.js';
import { titleArt, chapterArt } from './ui-art.js';
import { preparePlan, drawPlan, planPdf } from './plan-pdf.js';

const RES = [
  { k: 'water', name: '水', unit: '份', low: 2, max: 0 },
  { k: 'food', name: '食物', unit: '份', low: 2, max: 0 },
  { k: 'bat', name: '電力', unit: '%', low: 20, max: 100 },
  { k: 'calm', name: '安定', unit: '', low: 35, max: 100 },
];

// 自繪圖示：兩塊色面，一亮一暗，像對摺的紙
const ICON = {
  water: '<path d="M12 2.5 18.6 12.4a7.9 7.9 0 1 1-13.2 0Z" fill="#6fb0bd"/><path d="M12 2.5 18.6 12.4A7.9 7.9 0 0 1 12 24Z" fill="#3f8496"/>',
  food: '<path d="M3 11h18a9 9 0 0 1-5.6 8.4V21H8.600v-1.600A9 9 0 0 1 3 11Z" fill="#df8354"/><path d="M12 11h9a9 9 0 0 1-5.600 8.400V21H12Z" fill="#bd5f34"/><path d="M5.500 9.500a6.500 5.500 0 0 1 13 0Z" fill="#fffaf0"/><path d="M12 4a6.500 5.500 0 0 1 6.500 5.500H12Z" fill="#e9dcc0"/>',
  bat: '<path d="M6 5h4V3h4v2h4v17H6Z" fill="#8aa65f"/><path d="M12 3h2v2h4v17h-6Z" fill="#64813f"/><path d="M12.800 8 8.800 14.300h2.800L10.800 19l4.500-6.600h-3Z" fill="#fffaf0"/>',
  calm: '<path d="M2.500 12 12 3.500l9.500 8.500H19v9H5v-9Z" fill="#edb84f"/><path d="M12 3.500 21.500 12H19v9h-7Z" fill="#cf9330"/><path d="M12 18.700c-2.900-1.800-4-3.200-4-4.700a2.100 2.100 0 0 1 4-1 2.100 2.100 0 0 1 4 1c0 1.500-1.100 2.900-4 4.700Z" fill="#fffaf0"/>',
  pin: '<path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7Z" fill="#d9663c"/><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13Z" fill="#b84d27"/><circle cx="12" cy="9" r="2.600" fill="#fffaf0"/>',
  sun: '<circle cx="12" cy="12" r="5.500" fill="#f0b13c"/><path d="M12 6.500a5.500 5.500 0 0 1 0 11Z" fill="#d98a24"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.200 4.200l2.100 2.100M17.700 17.700l2.100 2.100M19.800 4.200l-2.100 2.100M6.300 17.700l-2.100 2.100" stroke="#e2a233" stroke-width="2.200" stroke-linecap="round"/>',
  sound: '<path d="M3 9h4l6-5v16l-6-5H3Z" fill="currentColor"/><path d="M16 8.500a5 5 0 0 1 0 7M18.600 5.800a9 9 0 0 1 0 12.400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  mute: '<path d="M3 9h4l6-5v16l-6-5H3Z" fill="currentColor"/><path d="m16.500 9.500 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>',
  save: '<path d="M12 3v11m-5-4.500 5 5 5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
  github: '<path d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943" fill="currentColor"/>',   // GitHub 官方標誌（primer/octicons mark-github-24）
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 打包時由 build.ts 填入
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '', SITE = typeof __SITE__ === 'string' ? __SITE__ : '', LICENSE = typeof __LICENSE__ === 'string' ? __LICENSE__ : '', REPO = typeof __REPO__ === 'string' ? __REPO__ : '';

function el(tag, cls, parent, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  if (parent) parent.appendChild(n);
  return n;
}

// 紙纖維：小張雜訊貼圖，全介面共用一張
function makeGrain(dark) {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 180;
    const x = c.getContext('2d');
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const img = x.createImageData(180, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rnd();
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 0.5 ? 255 : 70;
      img.data[i + 3] = Math.abs(v - 0.5) * (dark ? 16 : 26);
    }
    x.putImageData(img, 0, 0);
    for (let i = 0; i < 46; i++) {
      const px = rnd() * 180, py = rnd() * 180, a = rnd() * 6.283, l = 5 + rnd() * 13;
      x.strokeStyle = dark ? 'rgba(255,255,255,.045)' : rnd() > 0.5 ? 'rgba(110,80,40,.10)' : 'rgba(255,255,255,.30)';
      x.lineWidth = 0.7;
      x.beginPath();
      x.moveTo(px, py);
      x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + 2, py + Math.sin(a) * l * 0.5 - 2, px + Math.cos(a) * l, py + Math.sin(a) * l);
      x.stroke();
    }
    return `url(${c.toDataURL()})`;
  } catch { return 'none'; }
}

// 斷行照詞走：短句、引文、書名整段不拆，長句拆成詞；標點與「的、了」跟著前一個詞
const WORDS = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
function chunks(text, whole = 13) {
  const out = [];
  let open = '';
  const put = (w) => {
    if (/^[「《（]$/.test(w)) { open += w; return; }
    if (!open && out.length && /^[，。！？：；、」》）…—～的了嗎吧呢啊著過們]+$/.test(w)) out[out.length - 1] += w;
    else if (/^[\u4e00-\u9fff]$/.test(w) && open.length < 3) { open += w; return; }   // 單字（讓、才、把）跟著後一個詞，不留在行尾
    else out.push(open + w);
    open = '';
  };
  for (const s of String(text).split(/(「[^」]{1,8}」[，。！？]?|《[^》]{1,10}》[，。！？、]?|[^，。！？：；、「」《》]{1,9}[，。！？：；、]|（[^）]{1,8}）)/)) {
    if (!s) continue;
    if (s.length > 1 && s.length <= whole && /[，。！？：；、」》）]$/.test(s) || !WORDS) { out.push(open + s); open = ''; }
    else for (const w of WORDS.segment(s)) put(w.segment);
  }
  if (open) out.push(open);
  return out;
}
function rich(n, text) {
  n.replaceChildren(...chunks(text).flatMap((s) => {
    if (s.length < 2 || s.length > 14) return document.createTextNode(s);
    const k = document.createElement('span');
    k.className = 'keep';
    k.textContent = s;
    return [k, document.createElement('wbr')];   // 兩段不拆的詞之間要留得了換行
  }));
}

// 一句一段：row 每句自成一行；沒給就放得下併成一行，放不下從句子之間換行
function sayings(n, list, row) {
  n.replaceChildren(...list.map((s) => { const k = document.createElement('span'); k.className = row ? 'solo' : 'phrase'; rich(k, s); return k; }));
}

function inkOn(color) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(color || '').replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, '#$1$1$2$2$3$3'));
  if (!m) return '#fffaf0';
  const n = parseInt(m[1], 16);
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  // 亮度居中時深字與白字取對比高者
  return 1.02 / (L + 0.05) >= (L + 0.05) / 0.075 ? '#fffaf0' : '#22323b';
}
const cssColor = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#24465a');

export function createUI(root) {
  root.classList.add('ui');
  root.style.setProperty('--grain', makeGrain());
  root.style.setProperty('--grain-dark', makeGrain(true));
  const calmMotion = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const api = {};
  let modal = 0;          // 進行中的對話框／選擇／章節卡數量
  let keyHandler = null;  // 目前最上層視窗的鍵盤處理
  let chain = Promise.resolve();

  // 依序執行：同時呼叫兩次 say 也不會互相蓋掉
  let stopped = false;
  api.stop = () => { stopped = true; keyHandler = null; };   // 出錯收場：不再開新的對話，鍵盤也還給說明卡
  const inTurn = (run) => {
    if (stopped) return new Promise(() => {});
    modal++; root.classList.add('modal');
    const p = chain.then(run).finally(() => { modal--; if (!modal) root.classList.remove('modal'); });
    chain = p.catch(() => {});
    return p;
  };

  window.addEventListener('keydown', (e) => {
    if (keyHandler && !e.metaKey && !e.ctrlKey && !e.altKey && keyHandler(e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  // 介面吃到的點擊不要漏到地圖上
  for (const t of ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend', 'mousedown', 'mouseup']) {
    root.addEventListener(t, (e) => { if (e.target !== root) e.stopPropagation(); }, { passive: true });
  }

  /* ---------- 圖層 ---------- */
  const world = el('div', 'layer world', root);
  const hud = el('div', 'layer hud', root);
  const toasts = el('div', 'toasts', root);
  toasts.setAttribute('role', 'status');
  const shade = el('div', 'fade', root);
  const stage = el('div', 'layer stage', root);
  const live = el('div', 'sr', root);
  live.setAttribute('aria-live', 'polite');

  /* ---------- 抬頭：資源、目標、倒數 ---------- */
  const resBox = el('button', 'paper res', hud);
  resBox.type = 'button';
  resBox.hidden = true;
  const cells = {};
  for (const r of RES) {
    const c = el('span', 'cell', resBox, `${icon(r.k)}<b></b>${r.max ? '<i class="bar"><i></i></i>' : ''}`);
    cells[r.k] = { box: c, num: c.querySelector('b'), bar: c.querySelector('.bar > i') };
  }
  const gains = el('div', 'gains', hud);
  const legend = el('div', 'paper legend', hud);
  legend.hidden = true;
  let last = null, legendTimer = 0, gainTimer = 0;
  const show = (r, v) => `${v}${r.unit ? (r.unit === '%' ? '%' : ' ' + r.unit) : ''}`;
  resBox.addEventListener('click', () => {
    if (!last) return;
    clearTimeout(legendTimer);
    if (!legend.hidden) { legend.hidden = true; return; }
    legend.innerHTML = RES.map((r) => `<div>${icon(r.k)}<span>${r.name}</span><b>${show(r, last[r.k])}</b></div>`).join('');
    legend.hidden = false;
    legendTimer = setTimeout(() => { legend.hidden = true; }, 4200);
  });

  api.res = (state, delta, why) => {
    if (!state) { resBox.hidden = true; legend.hidden = true; last = null; return; }
    last = {};
    if (why) { const w = el('em', 'delta why', gains, why); setTimeout(() => w.remove(), 4400); }   // 為什麼變少，寫在數字前面
    for (const r of RES) {
      const v = Math.round((state[r.k] ?? 0) * 10) / 10;
      last[r.k] = v;
      const c = cells[r.k];
      c.num.textContent = v;
      c.box.classList.toggle('low', v < r.low);
      if (c.bar) c.bar.style.transform = `scaleX(${Math.max(0, Math.min(1, v / r.max))})`;
      const d = delta && Math.round((delta[r.k] || 0) * 10) / 10;
      if (d) {
        const chip = el('em', 'delta ' + (d > 0 ? 'up' : v < r.low ? 'down few' : 'down'), gains, `${icon(r.k)}${d > 0 ? '+' : '−'}${Math.abs(d)}`);
        if (why) chip.classList.add('long');
        setTimeout(() => chip.remove(), why ? 4400 : 2100);
        hud.classList.add('gain');   // 目標紙條先往下讓位，數字才看得清楚
        clearTimeout(gainTimer);
        gainTimer = setTimeout(() => hud.classList.remove('gain'), why ? 4300 : 2000);
      }
    }
    resBox.setAttribute('aria-label', RES.map((r) => `${r.name} ${show(r, last[r.k])}`).join('，'));
    resBox.hidden = false;
  };

  const goalBox = el('div', 'paper goal', hud);
  goalBox.setAttribute('role', 'status');
  goalBox.hidden = true;
  // 還沒打完的短詞不要拆在行尾
  api.goal = (text, { sun, of = 3, count } = {}) => {
    if (!text) { goalBox.hidden = true; goalBox.dataset.t = ''; return; }
    const key = text + (sun ?? '') + (count ? '|' + count : ''); if (goalBox.dataset.t === key) return;
    goalBox.dataset.t = key;
    goalBox.hidden = false;
    goalBox.innerHTML = icon('pin');
    const words = el('span', 'words', goalBox); rich(el('span', '', words), text);
    if (sun != null) { const s = el('span', 'suns', words, Array.from({ length: of }, (_, i) => icon('sun', i < sun ? '' : 'out')).join('')); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `天光剩 ${sun} 段`); }
    if (count) {   // 進度用小紙點，不寫（1／3）
      const s = el('span', 'dots', words, Array.from({ length: count[1] }, (_, i) => `<i class="${i < count[0] ? 'on' : ''}"></i>`).join(''));
      s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${count[0]}／${count[1]}`);
    }
    goalBox.classList.remove('in');
    void goalBox.offsetWidth;
    goalBox.classList.add('in'); clearPanels();
  };

  const R = 40, LEN = 2 * Math.PI * R;
  const timerBox = el('div', 'timer', hud, `<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" fill="#fbf4e3"/><circle cx="50" cy="50" r="${R}" fill="none" stroke="#e2d3b2" stroke-width="9"/>
    <circle class="sweep" cx="50" cy="50" r="${R}" fill="none" stroke-width="9" stroke-dasharray="${LEN}" transform="rotate(-90 50 50)"/></svg><b></b><span class="sr">秒</span>`);
  timerBox.setAttribute('role', 'timer');
  timerBox.hidden = true;
  const sweep = timerBox.querySelector('.sweep'), secs = timerBox.querySelector('b');
  api.timer = (sec, total) => {
    if (sec == null) { timerBox.hidden = true; hud.classList.remove('timing'); return; }
    timerBox.hidden = false;
    hud.classList.add('timing');
    const s = Math.max(0, sec), n = String(Math.ceil(s));
    if (secs.textContent !== n) secs.textContent = n;
    sweep.style.strokeDashoffset = LEN * (1 - Math.min(1, s / (total || s || 1)));
    timerBox.classList.toggle('soon', s <= 10);
  };

  // 找訊號：四根高低排列的紙片
  const sig = el('div', 'paper sig', hud, '<i></i><i></i><i></i><i></i>');
  sig.setAttribute('role', 'img'); sig.hidden = true;
  api.signal = (bars) => {
    const off = bars == null; sig.hidden = off; hud.classList.toggle('seeking', !off);
    if (off) { delete sig.dataset.n; return; }
    const n = Math.max(0, Math.min(4, Math.round(bars)));
    if (sig.dataset.n === String(n)) return;
    sig.dataset.n = n; sig.setAttribute('aria-label', `訊號 ${n} 格`);
    [...sig.children].forEach((b, i) => { b.classList.toggle('on', i < n); });
    sig.classList.remove('bounce'); void sig.offsetWidth; sig.classList.add('bounce');
  };

  // 走動時的大按鈕。文字可以每格重設，不重建按鈕，按到一半才不會落空
  const act = el('div', 'act', hud), actMain = el('button', 'btn main', act), actSub = el('button', 'btn sub', act); act.remove();
  actMain.type = actSub.type = 'button'; act.hidden = true;
  let actCb = null, actSubCb = null;
  actMain.addEventListener('click', () => { actMain.blur(); if (actMain.getAttribute('aria-disabled') !== 'true') actCb?.(); });
  actSub.addEventListener('click', () => { actSub.blur(); actSubCb?.(); });
  api.action = (text, cb, { off = false, sub = null, subCb = null } = {}) => {
    act.hidden = text == null; actCb = cb; actSubCb = subCb;
    if (act.hidden) act.remove(); else if (!act.isConnected) hud.append(act);
    if (text == null) return;
    if (actMain.dataset.t !== text) { actMain.dataset.t = text; rich(actMain, text); }
    actMain.classList.toggle('wait', !!off); actMain.setAttribute('aria-disabled', off ? 'true' : 'false');
    actSub.hidden = !sub; if (sub && actSub.textContent !== sub) actSub.textContent = sub;
  };

  // 警報中：畫面四周一圈深藍紙邊，最後十秒往內收
  const frame = el('div', 'hurry', root); frame.hidden = true;
  api.hurry = (k) => { frame.hidden = k == null; if (k != null) frame.style.setProperty('--k', k.toFixed(2)); };

  // 名牌要避開的區塊
  let boxAt = 0, boxes = [];
  api.boxes = () => {
    const now = performance.now(); if (now - boxAt < 220) return boxes; boxAt = now;
    boxes = [resBox, goalBox, timerBox, sig, act.hidden ? null : actMain, act.hidden || actSub.hidden ? null : actSub, root.querySelector('.mute'), ...toasts.children].filter((n) => n && !n.hidden && n.getClientRects().length).map((n) => { const q = n.getBoundingClientRect(); return { l: q.left - 4, r: q.right + 4, t: q.top - 4, b: q.bottom + 4 }; });
    return boxes;
  };

  // 演出時收掉左上的水糧電數字
  api.cinema = (on) => { root.classList.toggle('cinema', !!on); };

  api.muteButton = (cb, initial = false) => {
    let off = !!initial;
    const b = el('button', 'paper mute', root);
    b.type = 'button';
    const paint = () => {
      b.innerHTML = icon(off ? 'mute' : 'sound');
      b.setAttribute('aria-label', off ? '開啟聲音' : '關閉聲音');
    };
    paint();
    b.addEventListener('click', () => { off = !off; paint(); cb && cb(off); b.blur(); });
    return b;
  };

  /* ---------- 浮動提示 ---------- */
  // 橫拿時小紙條在右半邊：從左邊面板的右緣開始，不要互相壓到
  const clearPanels = () => toasts.style.setProperty('--from', Math.ceil(Math.max(0, ...[resBox, goalBox].filter((n) => !n.hidden).map((n) => n.offsetLeft + n.offsetWidth)) + 12) + 'px');
  api.toast = (text) => {
    clearPanels();
    while (toasts.children.length > 1) toasts.firstChild.remove();
    const t = el('div', 'paper toast', toasts);
    rich(t, text);
    const ms = 1900 + Math.min(2600, String(text).length * 90);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 260); }, ms);
  };

  /* ---------- 場景上的名牌與指引 ---------- */
  const labels = new Map();
  api.label = (id, text, x, y, hot) => {
    let l = labels.get(id);
    if (text == null) { if (l) { l.n.remove(); labels.delete(id); } return; }
    if (!l) { l = { n: el('div', 'tag', world), t: null }; labels.set(id, l); }
    if (l.t !== text) l.n.textContent = l.t = text;
    if (l.hot !== !!hot) l.n.classList.toggle('hot', l.hot = !!hot);
    const off = !(x > -60 && y > -20 && x < root.clientWidth + 60 && y < root.clientHeight + 40);
    if (l.off !== off) { l.off = off; l.n.style.visibility = off ? 'hidden' : ''; }
    if (!off) l.n.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
  };

  // 指引片尖端朝右（angle = 0），以弧度順時針轉，等同 Math.atan2(dy, dx)
  const edge = el('div', 'edge', world, `<svg viewBox="-34 -34 68 68" aria-hidden="true">
    <g class="turn"><path d="M31 0 14-17A22 22 0 1 0 14 17Z" fill="#fffaf0"/><path d="M26 0 11-13.500A17.500 17.500 0 1 0 11 13.500Z" fill="#d9663c"/><path d="M26 0 11 13.500A17.500 17.500 0 0 1-17.500 0Z" fill="#b84d27"/></g>
    <circle r="6.500" fill="#fffaf0"/></svg>`);
  const turn = edge.querySelector('.turn');
  edge.hidden = true;
  // p：{ x, y 主角中心, angle 指引方向, body 主角與輪椅的框, faces 旁邊的人 }。
  // 從主角往指引方向推到畫面邊；壓到面板或人就往內縮，還是不行就換個角度繞開
  let swing = 0;
  api.pointer = (p) => {
    edge.hidden = !p;
    if (!p) { swing = 0; return; }
    const w = root.clientWidth, h = root.clientHeight, R = 33, pad = 36, bar = api.boxes(), wide = w > h && h < 480;
    const over = (list, x, y) => list.some((q) => x + R > q.l && x - R < q.r && y + R > q.t && y - R < q.b);
    const X = (x) => Math.max(pad, Math.min(w - pad, x)), Y = (y) => Math.max(pad, Math.min(h - pad - 10, y));
    // 直拿時抬頭那一整排都讓開，圖釘固定在它們下面
    const top = wide || w >= 700 ? pad : Math.max(goalBox.hidden ? 0 : goalBox.offsetTop + goalBox.offsetHeight + 44, 120);
    let best = null, bc = 1e9;
    for (const list of [[...p.body, ...p.faces], p.body]) {
      for (let i = 0; i < 25; i++) {
        const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .13, cx = Math.cos(p.angle + off), cy = Math.sin(p.angle + off);
        const cost = Math.abs(off) + Math.abs(off - swing) * .45; if (cost >= bc) continue;
        const kx = cx ? ((cx > 0 ? w - pad : pad) - p.x) / cx : 1e9, ky = cy ? ((cy > 0 ? h - pad - 10 : top) - p.y) / cy : 1e9;
        for (let l = Math.max(0, Math.min(kx > 0 ? kx : 1e9, ky > 0 ? ky : 0)); l >= 56; l -= 10) {
          const x = X(p.x + cx * l), y = Y(p.y + cy * l);
          if (y < top - 1 || over(bar, x, y) || over(list, x, y)) continue;
          best = { x, y, off }; bc = cost; break;
        }
      }
      if (best) break;
    }
    if (!best) { edge.hidden = true; return; }   // 真的沒地方放：寧可不放，也不蓋住人
    swing = best.off;
    edge.style.transform = `translate(${best.x.toFixed(1)}px,${best.y.toFixed(1)}px)`;
    turn.setAttribute('transform', `rotate(${((p.angle * 180) / Math.PI).toFixed(1)})`);
  };

  /* ---------- 轉場 ---------- */
  api.fade = async (on) => {
    shade.classList.toggle('on', !!on);
    await wait(calmMotion.matches ? 40 : 380);
  };

  /* ---------- 對白 ---------- */
  const catcher = el('div', 'catcher', stage);
  const dlg = el('section', 'dlg', stage);
  const por = el('div', 'por', dlg);
  const box = el('div', 'paper box', dlg);
  const tab = el('div', 'tab', box);
  const line = el('p', 'line', box);
  const shown = el('span', '', line), ghost = el('span', 'ghost', line);
  line.setAttribute('aria-hidden', 'true');
  el('i', 'ear', box);
  dlg.hidden = catcher.hidden = true;

  // 立繪：排隊慢慢畫，主迴圈每格呼叫 work(毫秒) 畫一小段，畫面才不會停住。
  // cache 放畫好的（畫壞的記 null）；queue 前面的先畫；due 是等著要用的人
  const cache = new Map(), queue = [], due = new Map();
  let drawing = null;
  const nameOf = (id, mood, w = 480) => `${id}/${mood || 'calm'}/${w}`;
  const queued = (k, first) => { if (cache.has(k) || drawing?.k === k) return; const i = queue.indexOf(k); if (i >= 0) { if (!first) return; queue.splice(i, 1); } first ? queue.unshift(k) : queue.push(k); };
  const picked = (k) => new Promise((ok) => { if (cache.has(k)) return ok(cache.get(k)); due.set(k, [...(due.get(k) || []), ok]); if (drawing && drawing.k !== k) { queue.unshift(drawing.k); drawing = null; } queued(k, true); });
  const settle = (k, c) => { drawing = null; cache.set(k, c); for (const ok of due.get(k) || []) ok(c); due.delete(k); };
  api.preload = (id, mood, first) => queued(nameOf(id, mood), first);
  api.work = (ms) => {
    const end = performance.now() + (due.size ? Math.max(ms, 9) : ms);
    while (performance.now() < end) {
      if (!drawing) {
        const k = queue.shift(); if (!k) return; if (cache.has(k)) continue;
        const [id, mood, w] = k.split('/'), c = document.createElement('canvas'); c.width = +w; c.height = w * 1.25;
        drawing = { k, c, it: portraitSteps(c, id, mood) };
      }
      const { k, c, it } = drawing;
      try { const r = it.next(); if (r.done) { if (r.value) settle(k, c); else { drawing = null; queue.unshift(k); } } } catch (e) { console.warn('立繪畫不出來', k, e); settle(k, null); }
    }
  };
  // 這個表情還沒畫好：先用同一個人畫好的別張
  const spare = (id) => ['calm', 'smile', 'worry', 'surprise'].map((m) => cache.get(nameOf(id, m))).find(Boolean);

  let hideTimer = 0, lastLine = null, speaker = null;
  function closeSoon() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { dlg.hidden = true; speaker = null; lastLine = null; }, 130);
  }

  api.say = (o) => inTurn(() => new Promise((done) => {
    clearTimeout(hideTimer);
    const text = String(o.text ?? '');
    const color = cssColor(o.color);
    const who = o.portraitId || o.name || '';
    const key = o.portraitId && nameOf(o.portraitId, o.mood), pic = key ? cache.get(key) ?? (cache.has(key) ? null : spare(o.portraitId)) : null, wait4 = key && !cache.has(key);
    const fresh = dlg.hidden || speaker !== who;
    dlg.hidden = catcher.hidden = false;
    dlg.classList.toggle('told', !o.name);
    dlg.classList.toggle('bare', !pic && !wait4);
    dlg.classList.toggle('me', o.portraitId === 'qing');   // 主角在右、其他人在左，像面對面說話
    tab.hidden = !o.name;
    tab.textContent = o.name || '';
    tab.style.background = color;
    tab.style.color = inkOn(color);
    if (pic) { if (por.firstChild !== pic) por.replaceChildren(pic); } else por.replaceChildren();
    const mine = por.turn = {};
    if (wait4) picked(key).then((c) => { if (por.turn !== mine || dlg.hidden) return; if (!c) return void (por.firstChild || dlg.classList.add('bare')); const late = !por.firstChild; por.replaceChildren(c); if (late) c.animate({ opacity: [0, 1] }, 160); });
    if (fresh) { dlg.classList.remove('pop'); void dlg.offsetWidth; dlg.classList.add('pop'); }
    speaker = who;
    box.classList.remove('ready');
    live.textContent = (o.name ? o.name + '：' : '') + text;

    // 詞裡面不斷行；最後四個字也黏在一起，不讓一個字孤伶伶掉到下一行
    const raw = Array.from(text), cuts = new Set();
    let at = 0; for (const w of chunks(text, 4)) cuts.add(at += Array.from(w).length);
    const chars = raw.map((c, n) => (n < raw.length - 1 && (n >= raw.length - 4 || !cuts.has(n + 1)) ? c + '\u2060' : c));
    const t0 = performance.now();
    let i = 0, timer = 0, full = false;
    const paint = () => { shown.textContent = chars.slice(0, i).join(''); ghost.textContent = chars.slice(i).join(''); };
    const finish = () => { clearTimeout(timer); i = chars.length; paint(); full = true; box.classList.add('ready'); };
    const step = () => {
      i++;
      paint();
      if (i >= chars.length) return finish();
      timer = setTimeout(step, '，、；：'.includes(raw[i - 1]) ? 130 : '。！？…'.includes(raw[i - 1]) ? 230 : 34);
    };
    paint();
    if (calmMotion.matches || !chars.length) finish(); else timer = setTimeout(step, 60);

    const next = () => {
      if (performance.now() - t0 < 160) return;   // 上一句連點不要把這句也跳掉
      if (!full) return finish();
      catcher.onclick = dlg.onclick = keyHandler = null;
      catcher.hidden = true;
      lastLine = { name: o.name, text };
      closeSoon();
      done();
    };
    catcher.onclick = dlg.onclick = next;
    keyHandler = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return /^Arrow/.test(e.key);
      if (e.target instanceof Element && e.target.closest('.mute')) return false;
      if (!e.repeat) next();
      return true;
    };
  }));

  /* ---------- 選擇 ---------- */
  const askBox = el('div', 'ask', stage);
  askBox.setAttribute('role', 'group');
  askBox.setAttribute('aria-label', '你要怎麼做');
  askBox.hidden = true;
  api.ask = (options) => inTurn(() => new Promise((done) => {
    clearTimeout(hideTimer);
    dlg.hidden = true;
    speaker = null;
    catcher.hidden = false;
    catcher.onclick = null;
    askBox.replaceChildren();
    askBox.style.setProperty('--n', options.length);
    if (lastLine) {
      const q = el('div', 'said', askBox);
      if (lastLine.name) el('b', '', q).textContent = lastLine.name;
      rich(el('span', '', q), lastLine.text);
      lastLine = null;
    }
    const t0 = performance.now();
    const list = options.map((o, i) => {
      const b = el('button', 'paper opt', askBox);
      b.type = 'button';
      b.style.setProperty('--i', i);
      rich(el('b', '', b), o.t);
      if (o.s) rich(el('span', 'sub', b), o.s);
      b.addEventListener('click', () => pick(o, b));
      return b;
    });
    let picked = false;
    const pick = async (o, b) => {
      if (picked || performance.now() - t0 < 300) return;
      picked = true;
      keyHandler = null;
      b.classList.add('chosen');
      await wait(calmMotion.matches ? 60 : 240);
      askBox.hidden = catcher.hidden = true;
      done(o.v);
    };
    askBox.hidden = false;
    askBox.scrollTop = 0;
    keyHandler = (e) => {
      const at = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') list[(at + 1) % list.length].focus();
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') list[(at <= 0 ? list.length : at) - 1].focus();
      else if (/^[1-9]$/.test(e.key) && list[e.key - 1]) pick(options[e.key - 1], list[e.key - 1]);
      else return false;
      return true;
    };
  }));

  /* ---------- 動手做：一下一下點，沒有失敗 ---------- */
  const HAN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  const GAP = { breathe: 620, battery: 260, lamp: 260, lift: 420, roll: 520, fold: 300 };
  // 下面一張說明卡，上面是遊戲畫面裡的紙模型。點名：每點一下亮一個人，名牌立在他頭上
  api.beat = ({ kind, n, title = '', hint = '', says = {}, names, head, tap, done: end }) => inTurn(() => new Promise((done) => {
    clearTimeout(hideTimer); dlg.hidden = true; speaker = null; lastLine = null;
    const c = el('div', 'beat ' + kind, stage, `<div class="paper told2"><h3></h3><p></p><div class="pips">${'<i></i>'.repeat(n)}</div></div>`);
    const p = c.querySelector('p'), pips = [...c.querySelectorAll('i')], tags = [], gap = GAP[kind] || 170, silent = ['battery', 'lamp', 'fold'].includes(kind), num = !names && !silent && el('b', 'num', c);
    c.querySelector('h3').textContent = title; p.textContent = hint;
    const place = () => {
      if (!c.isConnected) return;
      const got = [];   // 站得近的人，名牌要錯開
      tags.forEach((t, i) => {
        const q = head(i), w = t.offsetWidth, h = t.offsetHeight + 5, floor = c.querySelector('.told2').offsetTop;
        const inside = (x) => Math.max(w / 2 + 6, Math.min(root.clientWidth - w / 2 - 6, x));
        // 先放頭上，差一點點就往旁邊挪；擠到別人的名牌就放腳邊，再不行才往上疊。不出畫面、不壓到下面的說明卡
        const above = q.y, feet = q.foot + h, spots = (q.low ? [feet, above, above - h] : [above, feet, above - h, above - h * 2]).flatMap((y) => [0, 8, -8, 15, -15].map((d) => [inside(q.x + d), y]));
        const [x, y] = spots.find(([x, y]) => y - h > 4 && y < floor && !got.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 3 && Math.abs(b.y - y) < h)) ?? [inside(q.x), above];
        got.push({ x, y, w }); t.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
      });
      requestAnimationFrame(place);
    };
    let i = 0, at = performance.now() - gap + 200, over = false;
    const hit = async () => {
      if (over || performance.now() - at < gap) return;
      at = performance.now(); pips[i].classList.add('on');
      if (names) { const t = el('div', 'name', c); el('b', '', t).textContent = names[i]; tags.push(t); }
      i++; tap?.(i); if (names && i === 1) place();
      if (num) { num.textContent = kind === 'breathe' ? (i % 2 ? '吸' : '吐') : HAN[i] || i; num.classList.remove('go'); void num.offsetWidth; num.classList.add('go'); }
      const s = says[i] || ''; if (s || names) p.textContent = s || hint; if (s || names) live.textContent = [names?.[i - 1], s].filter(Boolean).join('：');
      if (i < n) return;
      over = true; keyHandler = null; if (names) p.textContent = '都在。'; await wait(calmMotion.matches ? 700 : names ? 1500 : 1300); end?.(); await wait(calmMotion.matches ? 300 : 900); c.classList.add('out'); await wait(300); c.remove(); done();
    };
    c.addEventListener('pointerdown', hit);
    keyHandler = (e) => { if (e.key !== 'Enter' && e.key !== ' ') return /^Arrow/.test(e.key); if (!e.repeat) hit(); return true; };
  }));

  /* ---------- 拍立得：把臉塞進別人的鏡頭 ---------- */
  // 臉在立繪裡的中心（0 到 1），眼睛、鼻子、嘴都會留在框內
  const FACE = { qing: [.63, .465], bro: [.59, .525], teacher: [.56, .5], an: [.56, .54] };
  // heads：由後往前 [人, 表情, 臉中心 x, y, 立繪放大倍數, 傾斜度]，座標以 600 見方計
  async function closeUp(x, heads, nose = false) {
    const big = heads.map(([id, mood]) => nameOf(id, mood, 720)), pics = []; for (const k of big) pics.push(await picked(k));
    for (const k of big) cache.delete(k);   // 大張的只用這一次，不留著佔記憶體
    const w = 600, h = 600, t = document.createElement('canvas');
    t.width = w; t.height = h;
    const y = t.getContext('2d', { willReadFrequently: true }), bg = y.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#a9d3da'); bg.addColorStop(.7, '#dfe6cf'); bg.addColorStop(1, '#cdbb91'); y.fillStyle = bg; y.fillRect(0, 0, w, h);
    y.imageSmoothingQuality = 'high';
    for (const [i, [id, , cx, cy, z, deg]] of heads.entries()) {
      if (!pics[i]) continue;
      const [fx, fy] = FACE[id] || [.57, .46];
      y.save(); y.translate(cx, cy); y.rotate(deg * Math.PI / 180); y.scale(z, z);
      if (heads.length > 1) { y.shadowColor = 'rgba(40,40,60,.35)'; y.shadowBlur = 16; y.shadowOffsetX = 5; y.shadowOffsetY = 7; }
      y.drawImage(pics[i], -fx * 720, -fy * 900); y.restore();
    }
    if (nose) { y.fillStyle = 'rgba(110,58,38,.88)'; for (const q of [-1, 1]) { y.beginPath(); y.ellipse(w * .47 + q * w * .031, h * .505, w * .017, h * .022, q * -.35, 0, 7); y.fill(); } }
    // 貼太近的鏡頭：中間鼓起來
    const a = y.getImageData(0, 0, w, h), b = y.createImageData(w, h), A = new Uint32Array(a.data.buffer), B = new Uint32Array(b.data.buffer);
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
      const p = u / w * 2 - 1, q = v / h * 2 - 1, k = .62 + .38 * Math.min(1, (p * p + q * q) / 2);
      B[v * w + u] = A[Math.min(h - 1, Math.max(0, ((q * k + 1) / 2 * h) | 0)) * w + Math.min(w - 1, Math.max(0, ((p * k + 1) / 2 * w) | 0))];
    }
    y.putImageData(b, 0, 0); x.drawImage(t, 0, 0);
  }
  api.photo = ({ who, mood = 'surprise', who2, mood2, caption = '', tilt = -4 }) => inTurn(() => new Promise((done) => {
    clearTimeout(hideTimer); dlg.hidden = true; speaker = null; lastLine = null;
    const c = el('div', 'photo', stage, '<div class="pola"><canvas width="600" height="600"></canvas><p></p></div><i class="blitz"></i>');
    const x = c.querySelector('canvas').getContext('2d');
    c.style.setProperty('--tilt', tilt + 'deg'); rich(c.querySelector('p'), caption); live.textContent = caption;
    c.classList.add('wet');
    (async () => {   // 像拍立得：相紙先出來，影像再浮現
      if (who2) await closeUp(x, [[who, mood, 215, 235, .72, -8], [who2, mood2 || mood, 455, 430, .6, 7]]);
      else await closeUp(x, [[who, mood, 300, 300, 600 / (.56 * 720), 0]], /鼻孔/.test(caption));
    })().catch((e) => console.warn('照片畫不出來', e)).then(() => { c.classList.remove('wet'); t0 = performance.now(); auto = setTimeout(close, 4000); });
    let t0 = Infinity, auto = 0, over = false;
    const close = async () => {
      if (over || performance.now() - t0 < 700) return;
      over = true; clearTimeout(auto); keyHandler = null; c.classList.add('out'); await wait(calmMotion.matches ? 40 : 260); c.remove(); done();
    };
    c.addEventListener('click', close);
    keyHandler = (e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) close(); return true; };
  }));

  /* ---------- 章節卡 ---------- */
  api.chapter = (title, sub, id) => inTurn(() => new Promise((done) => {
    const c = el('div', 'cover chap', root, `<div class="back">${chapterArt(id)}</div><div class="card"><div class="art">${chapterArt(id)}</div><div class="paper words"><h2></h2><p></p></div></div>`);
    c.querySelector('h2').replaceChildren(...String(title).split('　').map((t) => { const s = document.createElement('span'); s.textContent = t; return s; }));   // 天數與章名各自不拆行
    rich(c.querySelector('p'), sub || '');
    c.querySelector('p').hidden = !sub;
    live.textContent = `${title}。${sub || ''}`;
    const t0 = performance.now();
    let over = false;
    const close = async () => {
      if (over || performance.now() - t0 < 700) return;
      over = true;
      clearTimeout(auto);
      keyHandler = null;
      c.classList.add('out');
      await wait(calmMotion.matches ? 40 : 420);
      c.remove();
      done();
    };
    const auto = setTimeout(close, 3300);
    c.addEventListener('click', close);
    keyHandler = (e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) close(); return true; };
  }));

  /* ---------- 標題 ---------- */
  const DAY = ['天黑以前', '第一天', '第二天', '第三天', '第四天', '第五天', '第六天', '第七天'];
  api.title = ({ hasSave, ended = false, record = false, ready, days = [], lost = false } = {}) => inTurn(() => new Promise((done) => {
    const c = el('div', 'cover ttl', root, `<div class="view">${titleArt()}</div>
      <h1 aria-label="空襲過後">${Array.from('空襲過後').map((ch, i) => `<span style="--i:${i}" aria-hidden="true"><i>${ch}</i></span>`).join('')}</h1>
      <div class="menu"></div>`);
    const tools = el('div', 'tools', c);
    if (REPO) {
      const a = el('a', 'paper repo', tools, icon('github') + '<span>GitHub</span>');
      a.href = REPO; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', '到 GitHub 看原始碼（另開分頁）');
    }
    // 下載整個遊戲：就是這一頁自己。已經是下載回去的檔案（file:）就不顯示
    if (/^https?:$/.test(location.protocol)) {
      const a = el('a', 'paper save', tools, icon('save') + '<span>下載</span>');
      a.href = '/'; a.download = '空襲過後.html'; a.setAttribute('aria-label', '下載整個遊戲（HTML 檔，可離線玩）');
    }
    const menu = c.querySelector('.menu');
    const add = (text, cls, v) => {
      const b = el('button', 'btn ' + cls, menu);
      b.type = 'button';
      b.textContent = text;
      b.addEventListener('click', () => {
        if (!set) return;
        if (v === 'new' && hasSave && !ended) return confirm();   // 玩完的紀錄另外留著，重玩不會蓋掉
        go(v);
      });
      return b;
    };
    if (hasSave) add(ended ? '看七天的紀錄' : '接著上次', 'main', 'continue');
    add(hasSave ? '從頭開始' : '開始', hasSave ? 'sub' : 'main', 'new');
    // 有存檔時再確認一次。手指原本按的位置換成「先不要」，連點也蓋不掉進度
    const confirm = () => {
      const old = [...menu.querySelectorAll('.btn')], at = performance.now(), was = [...note.childNodes];
      for (const b of old) b.hidden = true;
      const make = (text, cls, fn) => { const b = el('button', 'btn ' + cls, null); b.type = 'button'; b.textContent = text; b.addEventListener('click', () => { if (performance.now() - at > 600) fn(); }); menu.insertBefore(b, note); return b; };
      const yes = make('確定從頭', 'sub', () => go('new')), no = make('先不要', 'main', () => { yes.remove(); no.remove(); for (const b of old) b.hidden = false; note.replaceChildren(...was); old[1].focus({ preventScroll: true }); });
      note.textContent = '上次的進度會被蓋掉。';
      no.focus({ preventScroll: true });
    };
    const note = el('p', '', menu);
    sayings(note, [...(lost ? ['上次的進度讀不出來，要從頭開始。'] : []), '故事是假想的情境，不是預測。'], true);
    // 選一天：到過的日子才出現。展開時整組換掉，不會跟「確定從頭」擠在一起
    const been = days.filter((d) => /^d[1-7]$/.test(d)).sort();
    const links = been.length || record ? el('div', 'links', menu) : null;
    if (been.length) {
      const more = el('button', 'pickday', links); more.type = 'button'; more.textContent = '選一天';
      const pane = el('div', 'daypane', c); pane.hidden = true;
      const grid = el('div', 'days', pane);
      for (const id of been) {
        const b = el('button', 'btn sub', grid); b.type = 'button'; b.textContent = DAY[id[1]];
        b.addEventListener('click', () => go({ day: id }));
      }
      el('p', '', pane).textContent = '從那一天的早上開始，後面的進度會重新記。';
      const back = el('button', 'pickday', pane); back.type = 'button'; back.textContent = '返回';
      const flip = (on) => { pane.hidden = !on; menu.hidden = on; c.classList.toggle('picking', on); (on ? grid.firstChild : more).focus({ preventScroll: true }); };
      more.addEventListener('click', () => { if (set) flip(true); }); back.addEventListener('click', () => flip(false));
    }
    if (record) { const b = el('button', 'pickday', links); b.type = 'button'; b.textContent = '七天的紀錄'; b.addEventListener('click', () => { if (set) go('record'); }); }
    let gone = false, set = !ready;
    const first = menu.querySelector('.main'), name = first.textContent;
    if (ready) { first.textContent = '準備中…'; first.classList.add('wait'); ready.then(() => { set = true; first.textContent = name; first.classList.remove('wait'); }); }
    const go = async (v) => {
      if (gone || !set) return;
      gone = true;
      c.classList.add('out');
      done(v);
      await wait(calmMotion.matches ? 40 : 460);
      c.remove();
    };
  }));

  /* ---------- 片尾 ---------- */
  const PLAN = 'minfangRpg3d-plan';
  // 填的字只留在這個畫面，不存、不上傳；要留著就輸出 PDF
  const emptyPlan = () => ({ place: { done: false, text: '' }, meet: { done: false, text: '' }, news: { done: false, radio: false, police: false, office: false } });
  const TODO = [
    { k: 'place', t: '找到我家附近的防空避難處所', ph: '例如：對面大樓的地下室', link: ['打開避難處所地圖', 'https://adr.npa.gov.tw/map'],
      art: '<path d="M8 20h48v36H8z" fill="#7fa9b5"/><path d="M34 20h22v36H34z" fill="#5f8b98"/><path d="M4 14h56v8H4z" fill="#3f6b7a"/><path d="M20 30h24v26H20z" fill="#2f4a58"/><path d="M24 34h16v4H24zM24 41h16v4H24zM24 48h16v4H24z" fill="#f3c26b"/>' },
    { k: 'meet', t: '約好會合點', ph: '走散了，先到哪裡等？', sub: '先躲好，解除之後再去會合。',
      art: '<path d="M6 40h52v5H6zM6 31h52v5H6zM4 48h56v6H4z" fill="#a86f42"/><path d="M32 4a13 13 0 0 1 13 13c0 9-13 23-13 23S19 26 19 17A13 13 0 0 1 32 4z" fill="#d9663c"/><path d="M32 4a13 13 0 0 1 13 13c0 9-13 23-13 23z" fill="#b84d27"/><circle cx="32" cy="17" r="5" fill="#fffaf0"/>' },
    { k: 'news', t: '講好斷網時，去哪裡確認消息', opts: [['radio', '收音機廣播'], ['police', '附近派出所'], ['office', '村里辦公室']],
      art: '<path d="M46 4v18" stroke="#56636a" stroke-width="3" stroke-linecap="round"/><path d="M6 20h52v36H6z" fill="#c9553a"/><path d="M32 20h26v36H32z" fill="#a8432c"/><circle cx="20" cy="38" r="10" fill="#fff6e2"/><circle cx="20" cy="38" r="5" fill="#56636a"/><path d="M36 28h16v8H36z" fill="#ffe3a0"/><path d="M36 42h16v3H36zM36 48h16v3H36z" fill="#f0b9a4"/>' },
  ];
  function planCards(host, hint) {
    const plan = emptyPlan(), bye = el('p', 'alldone', null);
    let redraw = () => {};
    const picked = () => ['radio', 'police', 'office'].some((k) => plan.news[k]);
    let told = null;
    const paint = () => {
      const all = plan.place.done && plan.meet.done && plan.news.done, a = plan.place.text.trim(), b = plan.meet.text.trim();
      const t = !all ? [] : a && b && picked() ? ['寫好了。', '現在唸給家人聽，才算完成。'] : a && b ? ['再選一個消息來源，', '跟家人唸一次就完成了。'] : ['再寫下地點，', '跟家人唸一次就完成了。'];
      if (told === (told = t.join(''))) return;
      bye.replaceChildren(...t.map((s) => { const n = document.createElement('span'); rich(n, s); return n; }));
    };
    const check = (parent, text, get, set, cls) => {
      const l = el('label', cls, parent), i = el('input', '', l); i.type = 'checkbox'; i.checked = get();
      el('i', 'tick', l, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500 10 18 20 6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>');
      const s = el('span', '', l); rich(s, text);
      i.addEventListener('change', () => { set(i.checked); redraw(); paint(); });
      return i;
    };
    for (const o of TODO) {
      const d = el('div', 'todo', host), v = plan[o.k];
      const top = el('div', 'top', d, `<svg class="pic" viewBox="0 0 64 60" aria-hidden="true">${o.art}</svg>`);
      const sync = () => d.classList.toggle('did', v.done); sync();
      const big = check(top, o.t, () => v.done, (b) => { v.done = b; sync(); }, 'big');
      const auto = (on) => { v.done = big.checked = !!on; sync(); };   // 寫了字、選了來源，就幫他打勾
      if (o.ph) {
        const i = el('input', 'fill', d); i.type = 'text'; i.maxLength = 40; i.placeholder = o.ph; i.value = v.text; i.autocomplete = 'off'; i.enterKeyHint = 'done';
        i.setAttribute('aria-label', o.t);
        i.addEventListener('input', () => { const had = !!v.text.trim(); v.text = i.value.slice(0, 40); const has = !!v.text.trim(); if (had !== has) auto(has); redraw(); paint(); });
        i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) i.blur(); });
      }
      if (o.sub) rich(el('p', 'tip', d), o.sub);
      if (o.k === 'meet' && hint) rich(el('p', 'tip', d), hint);
      if (o.link) { const a = el('a', 'map', d); a.href = o.link[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = o.link[0]; }
      if (o.opts) { const w = el('div', 'opts', d); for (const [k, t] of o.opts) check(w, t, () => v[k], (b) => { v[k] = b; auto(picked()); }, 'small'); }
    }
    host.append(bye); bye.setAttribute('role', 'status'); paint();
    // 印出來的樣子：邊填邊看
    const out = el('div', 'print', host), sheet = el('canvas', 'a4', out), side = el('div', 'how', out);
    sheet.setAttribute('role', 'img'); sheet.setAttribute('aria-label', '印出來的樣子：一張 A4，上面是我們家的約定');
    rich(el('p', 'big', side), '印一張，貼在家裡'); rich(el('p', '', side), '沒填的地方會留一條線，印出來再用筆寫。');
    const b = el('button', 'btn pdf', side), said = el('p', 'tip', side); b.type = 'button'; b.textContent = '下載 PDF'; b.disabled = true; said.setAttribute('role', 'status');
    let res = null, timer = 0;
    redraw = () => { clearTimeout(timer); timer = setTimeout(() => { if (res && sheet.isConnected) drawPlan(sheet, plan, res, .3); }, 160); };
    preparePlan(TODO.map((o) => o.art)).then((v) => { res = v; b.disabled = false; drawPlan(sheet, plan, res, .3); });
    b.addEventListener('click', async () => {
      const name = '我們家的約定.pdf';
      try {
        const blob = planPdf(plan, res), file = new File([blob], name, { type: 'application/pdf' });
        // 手機：叫出分享面板，可以直接列印或存到檔案；電腦：直接下載
        if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
          try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === 'AbortError') return; }
        }
        const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60e3);
        rich(said, '做好了。到「下載項目」找「我們家的約定」，用 A4 紙印。');
      } catch { rich(said, '這個瀏覽器做不出 PDF。請改用 Safari 或 Chrome 打開。'); }
    });
  }
  // days：[{ day, name, items }]。plan.meet 是故事裡約好的地點，寫成一行小提示
  api.ending = ({ title, lines = [], days, notes = [], plan = {}, wipe }) => inTurn(() => new Promise((done) => {
    root.classList.add('closing'); keyHandler = null;
    const c = el('div', 'cover end', root, `<div class="scroll"><article class="paper sheet"><div class="art">${chapterArt('end')}</div><h2></h2>
      <section class="diary"><h3>七天的紀錄</h3></section><div class="wipe"></div>
      <section class="plan"><h3>跟家人現在就做的三件事</h3><p class="where"></p><div class="cards"></div></section>
      <section class="promo"><div class="say"><h3><span class="phrase">這只是遊戲，</span><span class="phrase">但防災避難的準備是需要有的</span></h3>
      <p class="fact">飲用水每人每天至少 3 公升，準備 7 天份。</p><p class="small">出處：國防部《臺灣全民安全指引》。遊戲裡的「份」只是計數。</p>
      <p>找最近的避難處、跟家人約好集合點、收到可疑訊息先查一下。這三件事，「台灣防災避難包」沒有網路也能做。</p><p class="small">永久免費，沒有廣告，不用帳號。</p>
      <a class="btn go" href="${storeUrl()}" target="_blank" rel="noopener noreferrer">下載台灣防災避難包 App</a></div>
      <figure>${PROMO_QR}<figcaption>用手機掃描</figcaption></figure><p class="by">一創系統製作，非官方 App</p></section>
      <div class="lines"></div>${REPO && `<p class="src">這個遊戲以 MIT 授權公開，歡迎改成你自己的版本。<a href="${REPO}" target="_blank" rel="noopener noreferrer">到 GitHub 看原始碼</a></p>`}<details class="lic"><summary>授權</summary><p>遊戲本身和 3D 畫面使用的 three.js，都是 MIT 授權。以下是兩份授權原文。</p><pre></pre></details><p class="ver"></p><button type="button" class="btn main">回到標題</button></article></div>`);
    c.querySelector('h2').textContent = title || '天亮了';
    for (const p of c.querySelectorAll('.promo p')) rich(p, p.textContent);
    sayings(c.querySelector('.where'), ['你填的字不會存，也不會上傳。', '關掉就沒了，記得下載 PDF。']);
    const diary = c.querySelector('.diary');
    const list = (days || (notes.length ? [{ day: 7, items: notes }] : [])).filter((d) => d && d.items && d.items.length).sort((a, b) => a.day - b.day);
    for (const d of list) {
      const name = d.name || DAY[d.day] || '', r = el('div', 'day' + (d.day ? '' : ' eve'), diary), leaf = el('div', 'leaf', r);
      leaf.style.setProperty('--c', ['#7a6b8f', '#c9694d', '#3f8a8a', '#4f74a8', '#5f8752', '#c98a25', '#b0607a', '#d0703a'][d.day] || '#c9694d');
      el('b', '', leaf).textContent = d.day ? name.replace(/^第|天$/g, '') : '夜'; const hidden = el('span', 'sr', leaf); hidden.textContent = d.day ? name : ''; leaf.firstChild.setAttribute('aria-hidden', 'true');
      const box = el('div', 'did', r); if (!d.day) el('h4', '', box).textContent = name;
      const ul = el('ul', '', box); for (const t of d.items) rich(el('li', '', ul), t);
    }
    diary.hidden = !list.length;
    const cards = c.querySelector('.cards'), hint = plan.meet ? `小晴和小宇約的是「${plan.meet}」。` : '';
    planCards(cards, hint);
    // 共用的電腦：把七天的紀錄和進度清掉。先問一次
    const area = c.querySelector('.wipe');
    const idle = () => {
      area.replaceChildren(); const b = el('button', 'plain', area); b.type = 'button'; b.textContent = '清除紀錄和進度';
      b.addEventListener('click', () => {
        area.replaceChildren(); area.classList.add('sure');
        const p = el('p', '', area), row = el('div', 'row', area); rich(p, '七天的紀錄和遊戲進度都會清掉，不能復原。');
        const no = el('button', 'btn', row), ok = el('button', 'btn go', row); no.type = ok.type = 'button'; no.textContent = '先不要'; ok.textContent = '確定清除';
        no.addEventListener('click', () => { area.classList.remove('sure'); idle(); area.firstChild.focus({ preventScroll: true }); });
        ok.addEventListener('click', () => {
          wipe?.(); diary.hidden = true; area.classList.remove('sure'); area.replaceChildren();
          const t = el('p', '', area); t.tabIndex = -1; t.setAttribute('role', 'status'); sayings(t, ['清掉了。', '這台裝置上沒有留下你的紀錄。'], true); t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'center' });   // 上面的紀錄收起來了，畫面要跟著移回來
        });
        no.focus({ preventScroll: true });
      });
    };
    idle();
    try { localStorage.removeItem(PLAN); } catch { /* 無痕模式 */ }   // 舊版存過的字，順手清掉
    c.querySelector('.lic pre').textContent = LICENSE.replace(/([^\n])\n(?=[^\n])/g, '$1 ');   // 原檔每行固定寬度，窄畫面會斷得很碎；段落內接起來，文字不變
    { const v = c.querySelector('.ver'); v.textContent = VERSION ? '版本 ' + VERSION + (SITE ? '　' : '') : '';
      if (SITE) { const w = el('span', '', v); w.textContent = '官方網址 '; const a = el('a', '', w); a.href = SITE; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = SITE; } }
    for (const t of ['keydown', 'keyup']) c.addEventListener(t, (e) => { if (e.target instanceof Element && e.target.closest('input, a, button, summary')) e.stopPropagation(); });
    const box = c.querySelector('.lines');
    for (const s of lines) {
      const p = el('p', '', box);
      for (const part of String(s).split(/(https?:\/\/[\w\-./?=&%#~:]+)/)) {
        if (/^https?:/.test(part)) {
          const a = el('a', '', p);
          a.href = part; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = part;
        } else if (part) rich(el('span', '', p), part);
      }
    }
    c.querySelector('.sheet > .btn.main').addEventListener('click', async () => {
      c.classList.add('out');
      await wait(calmMotion.matches ? 40 : 420);
      c.remove(); root.classList.remove('closing');
      done('again');
    }, { once: true });
  }));

  api.busy = () => modal > 0;
  return api;
}
