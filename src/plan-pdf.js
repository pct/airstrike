// 片尾「跟家人現在就做的三件事」印成一張 A4：貼在冰箱上看的，不是網頁截圖。
// 全部在瀏覽器裡畫好再包成 PDF，不連網、不留存。沒填的地方留一條線，印出來用筆寫。
import photo from './art/plan.webp';

const W = 2480, H = 3508, M = 170;   // A4，300 dpi
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
const INK = '#22323b', SOFT = '#56636a', NIGHT = '#24465a', WARM = '#b84d27', PAPER = '#fbf4e3', CARD = '#fffdf7', LINE = '#c9b487';
const TILE = [['我', NIGHT], ['們', NIGHT], ['家', NIGHT], ['的', NIGHT], ['約', WARM], ['定', WARM]];

const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const pic = (art) => load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="480" viewBox="0 0 64 60">${art}</svg>`));
// 圖先備好，按下按鈕時才能馬上畫（分享面板要在點擊當下叫出來）
export async function preparePlan(arts) { const [hero, ...icons] = await Promise.all([load(photo), ...arts.map(pic)]); return { hero, icons }; }

export function drawPlan(canvas, plan, res, scale = 1) {
  canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
  const g = canvas.getContext('2d'); g.setTransform(scale, 0, 0, scale, 0, 0);
  const font = (px, w = 700) => { g.font = `${w} ${px}px ${FONT}`; };
  const text = (s, x, y, px, color = INK, w = 700, align = 'left') => { font(px, w); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); };
  const box = (x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
  const lift = (on, blur = 30, y = 12, a = .16) => { g.shadowColor = on ? `rgba(60, 40, 10, ${a})` : 'transparent'; g.shadowBlur = on ? blur * scale : 0; g.shadowOffsetY = on ? y * scale : 0; };
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);

  // 上面三分之一：天亮了，一家人站在巷口
  const top = 1130;
  if (res?.hero) { const k = W / res.hero.width; g.drawImage(res.hero, 0, 0, W, res.hero.height * k); }
  // 標題掛在線上，跟遊戲片頭同一種字牌
  const tw = 218, th = 250, gap = 34, x0 = (W - tw * 6 - gap * 5) / 2;
  TILE.forEach(([c, color], i) => {
    const drop = [150, 196, 138, 188, 146, 200][i], a = [-.022, .016, -.012, .02, -.018, .014][i], cx = x0 + tw / 2 + i * (tw + gap);
    g.fillStyle = '#fbf1d6'; g.fillRect(cx - 3, 0, 6, drop + 10);
    g.save(); g.translate(cx, drop); g.rotate(a);
    lift(true, 44, 20, .4); box(-tw / 2, 0, tw, th, 18, '#cfb98d'); lift(false); box(-tw / 2, -10, tw, th, 18, '#fffaf0');
    text(c, 0, th * .5 + 50, 164, color, 800, 'center'); g.restore();
  });
  // 紙從下面疊上來
  lift(true, 40, -8, .28); box(-40, top, W + 80, H, 56, PAPER); lift(false);
  text('全家一起寫好，貼在每天看得到的地方', W / 2, top + 128, 66, SOFT, 600, 'center');

  // 寫字的地方：字太長先縮小，再折成兩行
  const write = (s, x, y, w) => {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    g.fillStyle = LINE; g.fillRect(x, y, w, 5); if (!s) return;
    const fit = (t, px) => { font(px, 700); return g.measureText(t).width <= w - 16; };
    for (const px of [92, 80, 70]) if (fit(s, px)) { text(s, x + 8, y - 24, px, WARM); return; }
    let n = 1; const all = [...s]; while (n < all.length && fit(all.slice(0, n + 1).join(''), 58)) n++;
    const cut = all.slice(0, n).findLastIndex((c) => /[，。、；！？ ]/.test(c)) + 1; if (cut >= n / 3 && fit(all.slice(cut).join(''), 58)) n = cut; else if (all.length - n < 5) n = Math.ceil(all.length / 2);   // 盡量在標點斷，不留一個字在第二行
    let px = 58; const rest = all.slice(n).join(''); while (px > 30 && !fit(rest, px)) px -= 2;
    text(all.slice(0, n).join(''), x + 8, y - 88, 58, WARM); text(rest, x + 8, y - 20, px, WARM);
  };
  const card = (y, h, n, tint, title, tip) => {
    lift(true); box(M, y, W - M * 2, h, 30, CARD); lift(false);
    box(M + 44, y + 44, 264, h - 88, 24, tint);
    const im = res?.icons?.[n]; if (im) g.drawImage(im, M + 78, y + h / 2 - 92, 196, 184);
    text(title, M + 364, y + 118, 76, INK, 800);
    if (tip) { font(76, 800); const at = M + 364 + g.measureText(title).width + 36; text(tip, at, y + 114, 46, SOFT, 600); }
  };
  const left = M + 364, wide = W - M - 64 - left;
  let y = top + 190;
  card(y, 366, 0, '#dbe8ea', '最近的防空避難處所'); write(plan?.place?.text, left, y + 294, wide);
  y += 400; card(y, 366, 1, '#f6e0cc', '走散了，在這裡會合', '先躲好，解除之後再去'); write(plan?.meet?.text, left, y + 294, wide);
  y += 400; card(y, 300, 2, '#f4d9d0', '斷網時，去這裡確認消息');
  [['radio', '收音機廣播'], ['police', '附近派出所'], ['office', '村里辦公室']].forEach(([k, t], i) => {
    const x = left + i * 540, on = plan?.news?.[k], b = y + 174;
    box(x, b, 72, 72, 14, LINE); box(x + 6, b + 6, 60, 60, 9, '#fffaf0');
    if (on) { g.strokeStyle = WARM; g.lineWidth = 13; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x + 17, b + 37); g.lineTo(x + 31, b + 51); g.lineTo(x + 57, b + 20); g.stroke(); }
    text(t, x + 96, b + 56, 58, INK, 700);
  });
  // 電話一律留白：印出來自己寫
  y += 356; text('家人的電話', M + 8, y + 60, 60, INK, 800); text('手機沒電的時候，看這裡打', M + 356, y + 58, 44, SOFT, 600);
  const half = (W - M * 2 - 90) / 2; for (let i = 0; i < 4; i++) { g.fillStyle = LINE; g.fillRect(M + (i % 2) * (half + 90), y + 206 + (i >> 1) * 154, half, 5); }

  // 最下面：警報響了怎麼做
  y += 430; const bh = 372; box(M, y, W - M * 2, bh, 34, NIGHT);
  text('警報響了', M + 60, y + 104, 72, '#ffdf9a', 800); text('不要等，馬上躲', M + 376, y + 100, 48, '#d5e3e6', 600);
  const col = (W - M * 2 - 120) / 3;
  [['先進地下室', '或防空避難處'], ['來不及，進最近的房子', '離窗戶遠，和外面隔兩道牆'], ['人在外面，趴低抱頭', '背對聲音']].forEach(([a, c], i) => {
    const x = M + 60 + [0, .8, 2.06][i] * col;
    g.fillStyle = '#e8a83a'; g.beginPath(); g.arc(x + 40, y + 214, 40, 0, Math.PI * 2); g.fill(); text(String(i + 1), x + 40, y + 234, 56, NIGHT, 800, 'center');
    text(a, x + 104, y + 232, 52, '#fffaf0', 700); text(c, x + 104, y + 304, 46, '#d5e3e6', 600);
  });
  text('做法整理自國防部《臺灣全民安全指引》、內政部《防空避難指引》', M + 8, H - 62, 34, SOFT, 500);
  text('一創系統製作，非官方文件', W - M - 8, H - 62, 34, SOFT, 500, 'right');
  return canvas;
}

// 一頁 PDF，裡面就是那張圖
export function planPdf(plan, res) {
  const c = drawPlan(document.createElement('canvas'), plan, res), jpg = Uint8Array.from(atob(c.toDataURL('image/jpeg', .93).split(',')[1]), (s) => s.charCodeAt(0));
  c.width = c.height = 1;   // 手機記憶體小，用完就放掉
  const parts = [], at = []; let size = 0; const enc = new TextEncoder(), add = (s) => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); size += b.length; }, obj = (n, s) => { at[n] = size; add(`${n} 0 obj\n${s}\nendobj\n`); };
  add('%PDF-1.4\n'); obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>');
  at[4] = size; add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); add(jpg); add('\nendstream\nendobj\n');
  const draw = 'q 595.28 0 0 841.89 0 0 cm /P Do Q'; obj(5, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  const xref = size; add(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => String(at[n]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
