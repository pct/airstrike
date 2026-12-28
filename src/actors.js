// 紙藝人偶：十二個角色的 3D 模型、動作、表情，以及同一份模型算出來的 2D 半身立繪。
// 幾何是純 JS 的多邊形清單（不依賴 three），所以立體人偶和立繪永遠一致。

export const CAST = {
  qing: { name: '小晴', color: '#3f74b5', title: '國中生，姊姊' },
  dad: { name: '爸爸', color: '#6d7f4a', title: '小晴的爸爸' },
  mom: { name: '媽媽', color: '#d0705a', title: '小晴的媽媽' },
  bro: { name: '小宇', color: '#d99a1c', title: '國小生，弟弟' },
  chen: { name: '陳奶奶', color: '#85619c', title: '隔壁鄰居' },
  lin: { name: '林阿姨', color: '#3f8a66', title: '雜貨店老闆娘' },
  wu: { name: '吳伯伯', color: '#cf6a2c', title: '里長' },
  guard: { name: '阿昌伯', color: '#2f4a73', title: '大樓管理員' },
  yi: { name: '小怡', color: '#2f8f8b', title: '小晴的同學' },
  kai: { name: '凱哥', color: '#6b5aa8', title: '常傳訊息的鄰居' },
  teacher: { name: '江老師', color: '#4b8f9b', title: '國小老師' },
  an: { name: '小安', color: '#6a9a3f', title: '怕警報聲的小男生' },
  ama: { name: '阿嬤', color: '#4f8f7f', title: '住在外縣市的阿嬤' },
  sea: { name: '小怡的爸爸', color: '#2f5a7c', title: '在港邊工作' },
  x1: { name: '阿伯', color: '#8a7a55', title: '三樓的鄰居' },
};

const D = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;

/* ------------------------------------------------------------------ 顏色 */
const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
};
const css = (c) => `rgb(${c.map((v) => Math.round(clamp(v, 0, 1) * 255)).join(',')})`;
const mix = (a, b, k) => {
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round(lerp(v, B[i], k) * 255).toString(16).padStart(2, '0')).join('');
};
const dark = (c, k = 0.18) => mix(c, '#3a2a3a', k);
const light = (c, k = 0.2) => mix(c, '#fff6e2', k);

/* ------------------------------------------------------------------ 折紙幾何 */
const se = (v, e) => Math.sign(v) * Math.abs(v) ** e; // 超橢圓：讓斷面有平整的正面與折角

function orient(face, c) {
  const [a, b, d] = face;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const s = n[0] * (a[0] - c[0]) + n[1] * (a[1] - c[1]) + n[2] * (a[2] - c[2]);
  return s < 0 ? [face[0], ...face.slice(1).reverse()] : face;
}

// rings: [y, rx, rz, z偏移=0, x偏移=0]；colors: 每一段的顏色（可選）
function loft(rings, { n = 8, e = 0.72, colors = null, caps = true } = {}) {
  const pts = rings.map(([y, rx, rz, oz = 0, ox = 0]) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return [ox + se(Math.sin(a), e) * rx, y, oz + se(Math.cos(a), e) * rz];
    }));
  const out = [];
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1];
    const c = [((A[4] || 0) + (B[4] || 0)) / 2, (A[0] + B[0]) / 2, ((A[3] || 0) + (B[3] || 0)) / 2];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      out.push({ p: orient([pts[r][i], pts[r][j], pts[r + 1][j], pts[r + 1][i]], c), c: colors && colors[r] });
    }
  }
  if (caps) {
    const mid = [0, (rings[0][0] + rings.at(-1)[0]) / 2, 0];
    if (rings[0][1] > 0.002) out.push({ p: orient(pts[0], mid), c: colors && colors[0] });
    if (rings.at(-1)[1] > 0.002) out.push({ p: orient(pts.at(-1), mid), c: colors && colors.at(-1) });
  }
  return out;
}

const box = (w, h, d, tx = 1, tz = 1) =>
  loft([[-h / 2, w / 2, d / 2], [h / 2, w / 2 * tx, d / 2 * tz]], { n: 4, e: 0.0001 });

const ball = (rx, ry = rx, rz = rx, n = 7) =>
  loft([[-ry, rx * 0.4, rz * 0.4], [-ry * 0.55, rx * 0.88, rz * 0.88], [ry * 0.1, rx, rz], [ry * 0.65, rx * 0.8, rz * 0.8], [ry, rx * 0.35, rz * 0.35]], { n, e: 0.9 });

// 紙板：平面多邊形給厚度，正面朝 +z；fold 會沿中線折出一點角度
function plate(pts, th = 0.012, fold = 0) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const z = (p) => -Math.abs(p[0] - cx) * fold;
  const F = pts.map((p) => [p[0], p[1], z(p) + th]);
  const B = pts.map((p) => [p[0], p[1], z(p)]);
  const c = [cx, cy, th / 2], out = [];
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    out.push({ p: orient([[cx, cy, th], F[i], F[j]], [cx, cy, -1]), fan: 1 });
    out.push({ p: orient([[cx, cy, 0], B[i], B[j]], [cx, cy, 1]), fan: 1 });
    out.push({ p: orient([F[i], F[j], B[j], B[i]], c), edge: 1 });
  }
  return out;
}
const rect = (w, h, x = 0, y = 0, t = 1) => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2 * t, y + h / 2], [x - w / 2 * t, y + h / 2]];
const disc = (r, n = 8, ry = r) => Array.from({ length: n }, (_, i) => [Math.cos((i + 0.5) / n * 6.2832) * r, Math.sin((i + 0.5) / n * 6.2832) * ry]);

// 沿路徑的紙筒：馬尾、辮子、背帶、耳機、柺杖
function tube(path, radii, n = 6, colors = null, flat = 1) {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const nor = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const R = (i) => (Array.isArray(radii) ? radii[i] : radii);
  let side = null;
  const rings = path.map((p, i) => {
    const d = nor(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]));
    if (!side) side = nor(cr(d, Math.abs(d[0]) > 0.8 ? [0, 1, 0] : [1, 0, 0]));
    const up = nor(cr(d, side));
    side = nor(cr(up, d));
    return Array.from({ length: n }, (_, k) => {
      const a = ((k + 0.5) / n) * Math.PI * 2, c = Math.cos(a) * R(i) * flat, s = Math.sin(a) * R(i);
      return [p[0] + side[0] * c + up[0] * s, p[1] + side[1] * c + up[1] * s, p[2] + side[2] * c + up[2] * s];
    });
  });
  const out = [];
  for (let r = 0; r < rings.length - 1; r++) {
    const c = path[r].map((v, k) => (v + path[r + 1][k]) / 2);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      out.push({ p: orient([rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i]], c), c: colors && colors[r % colors.length] });
    }
  }
  out.push({ p: orient(rings[0], path[1]), c: colors && colors[0] });
  out.push({ p: orient(rings.at(-1), path.at(-2)), c: colors && colors[(path.length - 2) % colors.length] });
  return out;
}

// 鏡框：一圈細紙條
function frame(cx, cy, rx, ry, w, z, n = 10, e = 0.8) {
  const P = (k, i, zz) => { const a = ((i + 0.5) / n) * 6.28319; return [cx + se(Math.cos(a), e) * (rx + k), cy + se(Math.sin(a), e) * (ry + k), zz]; };
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ p: orient([P(0, i, z), P(0, i + 1, z), P(w, i + 1, z), P(w, i, z)], [cx, cy, z - 1]) });
    out.push({ p: orient([P(w, i, z), P(w, i + 1, z), P(w, i + 1, z - 0.01), P(w, i, z - 0.01)], [cx, cy, z]) });
  }
  return out;
}

/* ------------------------------------------------------------------ 頭與髮 */
const HP = [[0, 0.5], [0.07, 0.74], [0.2, 0.95], [0.36, 1], [0.6, 0.98], [0.79, 0.88], [0.93, 0.66], [1, 0.36]];
const prof = (y) => {
  if (y <= 0) return HP[0][1];
  for (let i = 1; i < HP.length; i++) if (y <= HP[i][0]) return lerp(HP[i - 1][1], HP[i][1], (y - HP[i - 1][0]) / (HP[i][0] - HP[i - 1][0]));
  return 0.36 * clamp((1.09 - y) / 0.09, 0, 1);
};
const HRX = 0.241, HRZ = 0.226, HH = 0.5, HE = 0.66;
// 頭表面上一點：a=0 是正前方，y 是 0~1 的高度比例
const headAt = (a, y, k = 1) => {
  const r = prof(y) * k;
  return [se(Math.sin(a), HE) * HRX * r, y * HH, se(Math.cos(a), HE) * HRZ * r];
};

// 髮片：每一條往下剪到 bottom(角度) 的高度，邊緣有紙的厚度
function shell(bottom, { n = 26, k = 1.09, flare = 0, tone = null, top = 1.13 } = {}) {
  const at = (a, y, kk, pr) => {
    const p = pr ?? (y < 0.36 ? 1 : prof(y));
    const f = kk * (1 + flare * clamp((0.6 - y) / 0.6, 0, 1.6));
    return [se(Math.sin(a), HE) * HRX * (p * f + 0.0), y * HH, se(Math.cos(a), HE) * HRZ * (p * f)];
  };
  const cols = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI;
    const b = bottom(a, i);
    // 頭頂比頭皮高一圈，做成圓圓的弧，不要尖
    const ys = [[top - 0.034, 0.37], [top - 0.125, 0.69], [top - 0.3, 0.9]].map(([y, q]) => (y > b + 0.02 ? [y, q] : [b + 0.02, prof(b + 0.02)]));
    const mid = (ys[2][0] + b) / 2;
    return [[0, top * HH, 0], ...ys.map(([y, q]) => at(a, y, k, q)), at(a, mid, k), at(a, b, k), at(a, b, k * 0.9)];
  });
  const out = [], c = [0, 0.4 * HH, 0];
  for (let i = 0; i < n; i++) {
    const A = cols[i], B = cols[(i + 1) % n];
    for (let r = 0; r < A.length - 1; r++) {
      out.push({ p: orient(r ? [A[r], B[r], B[r + 1], A[r + 1]] : [A[0], B[1], A[1]], r === A.length - 2 ? [0, 9, 0] : c), c: tone && tone(i, r), edge: r === A.length - 2 });
    }
  }
  return out;
}
// 依角度給髮長：[角度(度), 高度] 節點內插，左右對稱時給 0~180；zig 是剪紙鋸齒
const cut = (nodes, zig = 0, both = false) => (a, i) => {
  let d = a / D;
  if (!both) d = Math.abs(d);
  let y = nodes.at(-1)[1];
  if (d <= nodes[0][0]) y = nodes[0][1];
  else for (let k = 1; k < nodes.length; k++) if (d <= nodes[k][0]) { y = lerp(nodes[k - 1][1], nodes[k][1], (d - nodes[k - 1][0]) / (nodes[k][0] - nodes[k - 1][0])); break; }
  return y + (i % 2 ? zig : -zig);
};

/* ------------------------------------------------------------------ 角色尺寸 */
const SKIN = '#f3c9a4';
const S0 = { leg: 0.56, torso: 0.47, sh: 0.165, rx: 0.15, rz: 0.115, belly: 0, hs: 1, arm: 1, limb: 1, skin: SKIN, stoop: 0 };
const SPEC = {
  qing: { leg: 0.52, torso: 0.43, sh: 0.155, rx: 0.148, hair: '#4a332d', hs: 1.0, arm: 0.94,
    eye: { brow: '#4a332d', lash: 1, cheek: '#ee9079', arc3: 1 } },
  dad: { leg: 0.66, torso: 0.53, sh: 0.2, rx: 0.17, rz: 0.13, hs: 1.03, arm: 1.16, limb: 1.12, hair: '#33302f', skin: '#e9b88f',
    eye: { brow: '#33302f', browW: 1.35, cheek: '#dd8f70', arc: 0 } },
  mom: { leg: 0.6, torso: 0.49, sh: 0.162, rx: 0.15, hs: 1.0, arm: 1.05, hair: '#5e3a2c',
    eye: { brow: '#5e3a2c', lash: 1, cheek: '#ee8d7c', lip: '#c4604f', arc: 1 } },
  bro: { leg: 0.36, torso: 0.33, sh: 0.128, rx: 0.128, rz: 0.105, hs: 0.93, arm: 0.74, limb: 0.92, hair: '#3a2a26',
    eye: { brow: '#3a2a26', cheek: '#f0896c', big: 1.1, arc: 1, browW: 1.1 } },
  chen: { leg: 0.42, torso: 0.42, sh: 0.158, rx: 0.165, rz: 0.135, belly: 0.012, hs: 0.95, arm: 0.92, hair: '#dcd8d3', skin: '#edc3a0', stoop: 15,
    eye: { brow: '#b5aea8', cheek: '#e79a86', old: 2, arc: 1, big: 0.86 } },
  lin: { leg: 0.53, torso: 0.48, sh: 0.185, rx: 0.19, rz: 0.15, belly: 0.012, hs: 1.02, arm: 1.0, limb: 1.15, hair: '#8a4632',
    eye: { brow: '#6e3828', lash: 1, cheek: '#ee8072', lip: '#c9483f', arc: 1 } },
  wu: { leg: 0.55, torso: 0.52, sh: 0.195, rx: 0.2, rz: 0.165, belly: 0.03, hs: 1.03, arm: 1.08, limb: 1.15, hair: '#a9a5a2', skin: '#e2ad83',
    eye: { brow: '#8d8884', browW: 1.7, cheek: '#d9836a', old: 1, arc: 1 } },
  guard: { leg: 0.58, torso: 0.5, sh: 0.172, rx: 0.15, rz: 0.115, hs: 0.99, arm: 1.08, hair: '#8f8d8c', skin: '#d9a278', stoop: 4,
    eye: { brow: '#77726f', browW: 1.5, cheek: '#cf7f63', old: 2, big: 0.9 } },
  yi: { leg: 0.5, torso: 0.42, sh: 0.15, rx: 0.142, hs: 0.98, arm: 0.92, limb: 0.95, hair: '#26252d', skin: '#f6d2b2',
    eye: { brow: '#26252d', cheek: '#f0917f', big: 0.95, arc: 0, arc3: 1 } },
  kai: { leg: 0.7, torso: 0.53, sh: 0.18, rx: 0.145, rz: 0.11, hs: 1.0, arm: 1.2, limb: 0.96, hair: '#6e4e33', skin: '#eec09a', stoop: 6,
    eye: { brow: '#5b3f29', browW: 1.2, cheek: '#e29077', lid: 1 } },
  teacher: { leg: 0.61, torso: 0.48, sh: 0.158, rx: 0.142, hs: 0.98, arm: 1.05, hair: '#2f2a33', skin: '#f2cbaa',
    eye: { brow: '#2f2a33', lash: 1, cheek: '#ec8f80', lip: '#bf5b55' } },
  an: { leg: 0.29, torso: 0.3, sh: 0.118, rx: 0.126, rz: 0.106, hs: 0.9, arm: 0.66, limb: 0.9, hair: '#5a3d2b', skin: '#f7d3b0',
    eye: { brow: '#5a3d2b', cheek: '#f3937c', big: 1.18 } },
  ama: { leg: 0.42, torso: 0.42, sh: 0.156, rx: 0.165, rz: 0.135, belly: 0.014, hs: 0.97, arm: 0.92, hair: '#f0ece4', skin: '#efc6a4', stoop: 8,
    eye: { brow: '#c2bab0', cheek: '#ea9a84', old: 2, arc: 1, big: 0.9, lip: '#c86a5c' } },
  sea: { leg: 0.66, torso: 0.53, sh: 0.2, rx: 0.17, rz: 0.13, hs: 1.02, arm: 1.16, limb: 1.14, hair: '#2f2a2a', skin: '#c98c62',
    eye: { brow: '#2f2a2a', browW: 1.5, cheek: '#b8694c', arc: 1 } },
};

// 不具名的路人：只出現在 3D 畫面裡，不說話、沒有立繪
const EXTRAS = {
  x1: { leg: 0.54, torso: 0.5, sh: 0.18, rx: 0.165, rz: 0.13, hs: 1.0, arm: 1.05, stoop: 9, hair: '#c9c4be', skin: '#dda880', eye: { brow: '#a39d97', browW: 1.5, cheek: '#d08468', old: 2, arc: 1 }, look: { top: '#d9c49a', vest: '#8a7a55', btm: '#6b6a72', shoe: '#7b563c', style: 'short', hat: '#c99a5c' } },
  x2: { leg: 0.58, torso: 0.47, sh: 0.158, rx: 0.15, hs: 0.99, arm: 1.03, hair: '#3f2f2c', eye: { brow: '#3f2f2c', lash: 1, cheek: '#ee8d7c', lip: '#c4604f', arc: 1 }, look: { top: '#e0b04a', btm: '#5c6f86', shoe: '#f1e6d0', style: 'bob', bag: '#a9583f' } },
  x3: { leg: 0.66, torso: 0.52, sh: 0.185, rx: 0.155, hs: 1.0, arm: 1.14, hair: '#2c2a2e', skin: '#e6b48b', eye: { brow: '#2c2a2e', browW: 1.3, cheek: '#dd8f70' }, look: { top: '#6f97ad', btm: '#4c4a58', shoe: '#e9e2d3', style: 'short', stripe: '#fbf3e2' } },
  x4: { leg: 0.56, torso: 0.46, sh: 0.155, rx: 0.148, hs: 0.98, arm: 1.0, hair: '#6b4430', eye: { brow: '#6b4430', lash: 1, cheek: '#ee9079', arc: 1 }, look: { top: '#9bb98a', btm: '#8a6a4c', shoe: '#c4594a', style: 'tail', stripe: '#fdf5e0' } },
  x5: { leg: 0.37, torso: 0.34, sh: 0.13, rx: 0.13, rz: 0.105, hs: 0.93, arm: 0.75, limb: 0.92, hair: '#43302a', eye: { brow: '#43302a', cheek: '#f0896c', big: 1.1, arc: 1 }, look: { top: '#dd7d62', btm: '#4f6f8f', shoe: '#f2c95a', style: 'short', bag: '#3f7a7c', short: 1 } },
  x6: { leg: 0.36, torso: 0.33, sh: 0.125, rx: 0.128, rz: 0.105, hs: 0.93, arm: 0.74, limb: 0.92, hair: '#5a3a2b', skin: '#f6d2b2', eye: { brow: '#5a3a2b', lash: 1, cheek: '#f0917f', big: 1.1, arc: 1 }, look: { top: '#7fb0ba', btm: '#d98d72', shoe: '#fbf3e2', style: 'bob', bag: '#e3ab4a', short: 1 } },
  x7: { leg: 0.47, torso: 0.46, sh: 0.17, rx: 0.17, rz: 0.14, belly: 0.012, hs: 0.98, arm: 0.95, stoop: 6, hair: '#8f8a88', skin: '#e8bd98', eye: { brow: '#7d7876', cheek: '#e08f78', old: 1, arc: 1 }, look: { top: '#b7a9c9', btm: '#5a4b5c', shoe: '#7a3f4a', style: 'bun', vest: '#8a7ba3' } },
  x8: { leg: 0.62, torso: 0.5, sh: 0.18, rx: 0.16, rz: 0.125, hs: 1.0, arm: 1.1, hair: '#4a3b33', skin: '#d9a278', eye: { brow: '#4a3b33', browW: 1.3, cheek: '#cf7f63' }, look: { top: '#c56f54', btm: '#59605a', shoe: '#3f3a3c', style: 'short', hat: '#3d5475' } },
  x9: { leg: 0.57, torso: 0.47, sh: 0.158, rx: 0.15, hs: 0.99, arm: 1.02, hair: '#2e2a30', skin: '#f0c7a2', eye: { brow: '#2e2a30', lash: 1, cheek: '#ec8f80', arc: 1 }, look: { top: '#c98aa0', btm: '#4f5f74', shoe: '#e9e2d3', style: 'tail', vest: '#f0e0c8' } },
  // 搬東西的人：素色工作服，沒有任何標誌
  s1: { leg: 0.66, torso: 0.53, sh: 0.195, rx: 0.165, rz: 0.125, hs: 1.0, arm: 1.14, limb: 1.1, hair: '#33302f', skin: '#d9a278', eye: { brow: '#33302f', browW: 1.3, cheek: '#cf7f63' }, look: { top: '#c2b186', btm: '#8f8a68', shoe: '#54463a', style: 'short' } },
  s2: { leg: 0.63, torso: 0.51, sh: 0.18, rx: 0.155, rz: 0.12, hs: 1.0, arm: 1.1, limb: 1.05, hair: '#3f322d', skin: '#e6b48b', eye: { brow: '#3f322d', browW: 1.2, cheek: '#dd8f70' }, look: { top: '#b9a97f', btm: '#8a8564', shoe: '#54463a', style: 'short' } },
};
Object.assign(SPEC, EXTRAS);
export const EXTRA_IDS = Object.keys(EXTRAS);

const JOINTS = ['hips', 'chest', 'head', 'shL', 'elL', 'shR', 'elR', 'item', 'hpL', 'knL', 'ftL', 'hpR', 'knR', 'ftR', 'flap'];
const PARENT = { hips: null, chest: 'hips', head: 'chest', shL: 'chest', elL: 'shL', shR: 'chest', elR: 'shR', item: 'elR', hpL: 'hips', knL: 'hpL', ftL: 'knL', hpR: 'hips', knR: 'hpR', ftR: 'knR', flap: 'hips' };
const FOOT = 0.065;

/* ------------------------------------------------------------------ 組裝 */
const GRIP = { x1: 'R', x2: 'R', x3: 'R', x4: 'R', x7: 'R', x8: 'R', mom: 'R', chen: 'R', kai: 'R', an: 'LR', qing: 'R', yi: 'R', dad: '', bro: '' };
const MODELS = {};
function model(id) {
  if (MODELS[id]) return MODELS[id];
  const s = { ...S0, ...SPEC[id] };
  const parts = Object.fromEntries(JOINTS.map((j) => [j, []]));
  parts.skin = []; // 貼臉的頭部
  let seed = [...id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7);
  const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;

  // 把紙片放到關節上：o = {p:[x,y,z], r:[度], s:[x,y,z]|數}
  const put = (joint, faces, color, o = {}) => {
    const [px, py, pz] = o.p || [0, 0, 0];
    const [rx, ry, rz] = (o.r || [0, 0, 0]).map((v) => v * D);
    const sc = typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s || [1, 1, 1];
    const flip = sc[0] * sc[1] * sc[2] < 0;
    for (const f of faces) {
      let P = f.p.map(([x, y, z]) => {
        x *= sc[0]; y *= sc[1]; z *= sc[2];
        [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
        [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
        [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
        return [x + px, y + py, z + pz];
      });
      if (flip) P = [P[0], ...P.slice(1).reverse()];
      const j = 1 + (rnd() - 0.5) * (o.jit ?? 0.055); // 每一折的紙色有一點點差
      // 剪開的紙邊露出淺色
      parts[joint].push({ fan: f.fan, p: P, c: hex(f.edge ? light(f.c || color, 0.4) : f.c || color).map((v) => clamp(v * j, 0, 1)) });
    }
  };

  /* 頭 */
  const hs = s.hs, H = (faces, color, o = {}) => put('head', faces, color, { ...o, s: Array.isArray(o.s) ? o.s.map((v) => v * hs) : (o.s || 1) * hs, p: (o.p || [0, 0, 0]).map((v) => v * hs) });
  put('skin', loft(HP.map(([y, r]) => [y * HH, HRX * r, HRZ * r]), { n: 12, e: HE }), s.skin, { s: hs, jit: 0 });
  const FZ = 0.2205; // 臉平面的 z
  H([
    { p: orient([[0, 0.172, FZ], [-0.02, 0.133, FZ - 0.002], [0, 0.128, FZ + 0.026]], [0, 0.15, 0]) },
    { p: orient([[0, 0.172, FZ], [0.02, 0.133, FZ - 0.002], [0, 0.128, FZ + 0.026]], [0, 0.15, 0]), c: dark(s.skin, 0.1) },
    { p: [[-0.02, 0.133, FZ - 0.002], [0.02, 0.133, FZ - 0.002], [0, 0.128, FZ + 0.026]], c: dark(s.skin, 0.2) },
  ], s.skin, { jit: 0 });
  const ears = () => { for (const k of [-1, 1]) H(ball(0.022, 0.042, 0.03, 6), s.skin, { p: [k * 0.247, 0.175, -0.005], r: [0, 0, k * -8] }); };
  put('head', loft([[-0.09, 0.055, 0.05], [0.03, 0.055, 0.05]], { n: 6 }), dark(s.skin, 0.1), { p: [0, 0.01, -0.01] });

  /* 軀幹：每個人給顏色與細節 */
  const T = s.torso, rx = s.rx, rz = s.rz, L = s.limb;
  const chest = (cols, hem = 1) => put('chest', loft([
    [-0.05, rx * 1.04 * hem, rz * 1.04 * hem, s.belly * 0.6], [T * 0.1, rx * 1.05, rz * 1.06, s.belly], [T * 0.42, rx * 1.02, rz * 1.06, s.belly * 0.8],
    [T * 0.74, s.sh, rz * 1.0], [T * 0.9, s.sh * 0.86, rz * 0.82], [T * 0.99, s.sh * 0.4, rz * 0.55],
  ], { n: 8, colors: cols.length === 1 ? null : cols }), cols[0]);
  const cz = (y) => (y < 0.42 ? rz * 1.06 * 0.946 + s.belly * 0.9 : lerp(rz * 1.06 * 0.946 + s.belly * 0.8, rz * 0.946, clamp((y - 0.42) / 0.32, 0, 1)));
  // 正面小零件；y 是軀幹比例
  const front = (pts, color, y, o = {}) => put('chest', plate(pts, o.th ?? 0.01, o.fold || 0), color, { p: [o.x || 0, T * y, cz(y) + (o.z || 0)], r: o.r || [0, 0, 0] });

  const ua = 0.2 * s.arm, fa = 0.185 * s.arm, ar = 0.052 * L;
  const arms = ({ up, down, cuff, sleeve = 1, wide = 1 }) => {
    for (const j of ['L', 'R']) {
      const r = ar * wide;
      if (sleeve < 1) {
        put('sh' + j, loft([[-ua, ar * 0.8, ar * 0.8], [0, ar * 0.85, ar * 0.85]], { n: 6, e: 0.9 }), s.skin);
        put('sh' + j, loft([[-ua * sleeve, r * 1.18, r * 1.18], [-0.01, r * 1.04, r * 1.04], [0.02, r * 0.62, r * 0.62]], { n: 6, e: 0.85 }), up);
        if (cuff) put('sh' + j, loft([[-ua * sleeve - 0.006, r * 1.22, r * 1.22], [-ua * sleeve + 0.02, r * 1.2, r * 1.2]], { n: 6, e: 0.85 }), cuff);
      } else put('sh' + j, loft([[-ua - 0.01, r * 0.98, r * 0.98], [-0.01, r * 1.04, r * 1.04], [0.02, r * 0.62, r * 0.62]], { n: 6, e: 0.85 }), up);
      const long = down != null;
      put('el' + j, loft([[-fa * (long ? 0.9 : 1), long ? r * 0.92 : ar * 0.66, long ? r * 0.92 : ar * 0.66], [0.01, long ? r : ar * 0.82, long ? r : ar * 0.82]], { n: 6, e: 0.85 }), long ? down : s.skin);
      if (long && cuff) put('el' + j, loft([[-fa * 0.98, r * 0.86, r * 0.86], [-fa * 0.8, r * 1.0, r * 1.0]], { n: 6, e: 0.85 }), cuff);
      const h = 0.051 * (0.72 + 0.28 * hs) * (0.85 + 0.15 * s.arm);
      const q = j === 'L' ? -1 : 1, y0 = -fa - h * 0.5;
      put('el' + j, ball(h * 0.76, h * 0.66, h * 0.46, 7), s.skin, { p: [0, y0, 0] });
      const grip = (GRIP[id] || '').includes(j) ? -78 : -8; // 握著東西的手，手指彎起來
      for (let i = 0; i < 4; i++) { const u = i - 1.5, len = h * [0.56, 0.7, 0.7, 0.56][i]; put('el' + j, loft([[-len, h * 0.17, h * 0.17, h * 0.1], [-len * 0.45, h * 0.21, h * 0.24, h * 0.02], [0, h * 0.21, h * 0.26]], { n: 5, e: 0.9 }), s.skin, { p: [u * h * 0.36, y0 - h * (grip < -50 ? 0.5 : 0.42), 0], r: [grip, 0, u * 4], jit: 0.02 }); }
      put('el' + j, loft([[-h * 0.66, h * 0.17, h * 0.17], [-h * 0.3, h * 0.22, h * 0.24], [0, h * 0.2, h * 0.24]], { n: 5, e: 0.9 }), s.skin, { p: [q * h * 0.55, y0 + h * 0.12, h * 0.1], r: [-14, 0, q * 48], jit: 0.03 });
    }
  };

  const legH = s.leg - FOOT, th = legH * 0.5, sh = legH * 0.5, lr = 0.066 * L;
  const legs = ({ color, short = false, shoe, sole = '#f6efe0', sock, wide = 1, hem }) => {
    put('hips', loft([[-0.045, rx * 0.9, rz * 0.92, s.belly * 0.4], [0.05, rx * 1.0, rz * 1.0, s.belly * 0.6]], { n: 8 }), color);
    for (const j of ['L', 'R']) {
      const r = lr * wide;
      put('hp' + j, loft([[-th * (short ? 0.82 : 1) - (short ? 0 : 0.012), r * (short ? 1.08 : 0.94), r * (short ? 1.1 : 0.96)], [0.02, r * 1.06, r * 1.12]], { n: 6, e: 0.85 }), color);
      if (short) {
        put('hp' + j, loft([[-th, lr * 0.62, lr * 0.62], [0, lr * 0.75, lr * 0.75]], { n: 6, e: 0.9 }), s.skin);
        put('kn' + j, loft([[-sh, lr * 0.55, lr * 0.55], [0.012, lr * 0.66, lr * 0.66]], { n: 6, e: 0.9 }), s.skin);
        if (sock) put('kn' + j, loft([[-sh, lr * 0.68, lr * 0.68], [-sh * 0.55, lr * 0.7, lr * 0.7]], { n: 6, e: 0.9 }), sock);
      } else {
        put('kn' + j, loft([[-sh * 0.94, r * 0.86, r * 0.9], [0.012, r * 0.94, r * 0.96]], { n: 6, e: 0.85 }), color);
        if (hem) put('kn' + j, loft([[-sh * 0.96, r * 0.94, r * 0.98], [-sh * 0.7, r * 0.95, r * 0.99]], { n: 6, e: 0.85 }), hem);
      }
      const f = 0.9 + (L - 1) * 0.6;
      put('ft' + j, loft([[-FOOT, 0.052 * f, 0.09 * f, 0.03], [-FOOT + 0.02, 0.054 * f, 0.093 * f, 0.03], [-0.005, 0.045 * f, 0.062 * f, 0.008], [0.022, 0.034 * f, 0.036 * f, -0.012]], { n: 8, e: 0.75, colors: [sole, shoe, shoe] }), shoe);
    }
  };
  const collar = (c, w = 1) => { for (const k of [-1, 1]) put('chest', plate([[0, 0], [k * 0.075 * w, 0.045], [k * 0.07 * w, -0.012], [k * 0.034 * w, -0.05]], 0.012), c, { p: [0, T * 0.87, rz * 0.8], r: [-28, 0, 0] }); };
  const buttons = (c, ys, x = 0, z = 0.004) => ys.forEach((y) => front(disc(0.0095, 6), c, y, { x, z, th: 0.008 }));

  const glasses = (c, rx1, ry1, e, n) => {
    for (const k of [-1, 1]) {
      H(frame(k * 0.091, 0.2, rx1, ry1, 0.0095, 0.241, n, e), c, { jit: 0 });
      H(tube([[k * (0.091 + rx1), 0.21, 0.238], [k * 0.235, 0.21, 0.16], [k * 0.256, 0.2, 0.0]], 0.006, 4), c, { jit: 0 });
    }
    H(tube([[-0.091 + rx1, 0.207, 0.24], [0, 0.213, 0.244], [0.091 - rx1, 0.207, 0.24]], 0.0055, 4), c, { jit: 0 });
  };
  const hc = s.hair, hd = dark(hc, 0.16), hl = light(hc, 0.13);
  const tone = (i, r) => (r === 5 ? hd : i % 3 === 0 ? hl : i % 3 === 1 ? hc : mix(hc, hd, 0.45));

  const DRESS = {
    qing() {
      const c = '#4a82c4', d = '#35659f', w = '#f7f0e0';
      chest([d, c, c, c, c]);
      arms({ up: c, down: c, cuff: d, wide: 1.12 });
      legs({ color: '#4d4a5e', shoe: '#e9e2d3', sole: '#e2694e', hem: '#5f5b72' });
      front([[-0.082, -0.045], [0.082, -0.045], [0.06, 0.045], [-0.06, 0.045]], d, 0.2, { th: 0.012 }); // 帽T口袋
      // 帽子堆在後頸、領口
      put('chest', tube([[0.05, T * 0.84, rz * 0.86], [0.115, T * 0.93, 0.02], [0.08, T * 0.92, -0.1], [0, T * 0.9, -0.135], [-0.08, T * 0.92, -0.1], [-0.115, T * 0.93, 0.02], [-0.05, T * 0.84, rz * 0.86]], [0.022, 0.034, 0.045, 0.05, 0.045, 0.034, 0.022], 6), light(c, 0.12));
      for (const k of [-1, 1]) front(rect(0.011, 0.1), w, 0.62, { x: k * 0.034, z: 0.01, th: 0.008, r: [0, 0, k * 2] });
      // 珊瑚色小背包
      const b = '#e2694e';
      put('chest', loft([[0.02, 0.12, 0.05], [0.09, 0.125, 0.06], [T * 0.62, 0.115, 0.055], [T * 0.74, 0.08, 0.04]], { n: 8 }), b, { p: [0, 0, -rz - 0.055] });
      put('chest', plate(rect(0.15, 0.1, 0, 0, 0.92), 0.022), dark(b, 0.14), { p: [0, T * 0.26, -rz - 0.105], r: [0, 180, 0] });
      put('chest', plate(disc(0.018, 6), 0.012), '#ffe1a0', { p: [0, T * 0.52, -rz - 0.108], r: [0, 180, 0] });
      for (const k of [-1, 1]) put('chest', tube([[k * 0.1, T * 0.2, rz * 0.8], [k * 0.105, T * 0.6, rz * 1.0], [k * 0.1, T * 0.9, rz * 0.55], [k * 0.095, T * 0.84, -rz * 0.9]], [0.013, 0.016, 0.016, 0.014], 4), b);
      ears();
      H(shell(cut([[0, 0.7], [18, 0.62], [40, 0.6], [62, 0.5], [76, 0.3], [90, 0.42], [120, 0.3], [180, 0.22]], 0.022), { tone, k: 1.085 }), hc);
      H(plate([[-0.03, 0.05], [0.02, 0.06], [0.05, -0.01], [0.015, -0.075], [-0.02, -0.03]], 0.02, 0.3), hl, { p: [-0.05, 0.345, 0.215], r: [-14, -12, -16] });
      H(plate([[-0.03, 0.06], [0.04, 0.05], [0.055, -0.03], [0.03, -0.07], [-0.01, -0.03]], 0.02, 0.3), hc, { p: [0.055, 0.35, 0.208], r: [-14, 14, 14] });
      // 高馬尾與橘色髮圈
      H(tube([[-0.09, 0.43, -0.13], [-0.15, 0.475, -0.165]], [0.056, 0.056], 6), '#f0a03c');
      H(tube([[-0.13, 0.46, -0.155], [-0.215, 0.525, -0.19], [-0.32, 0.49, -0.215], [-0.375, 0.375, -0.225], [-0.365, 0.225, -0.215], [-0.31, 0.095, -0.195]], [0.045, 0.07, 0.085, 0.08, 0.056, 0.008], 7, [hl, hc, hd, hc, hd]), hc);
    },
    dad() {
      const c = '#7d9156', w = '#efe6d0';
      chest([dark(c, 0.1), c, c, c, c], 1.03);
      arms({ up: c, sleeve: 0.99, cuff: light(c, 0.25), wide: 1.05 });
      legs({ color: '#b79a6c', shoe: '#6b4a34', sole: '#4d362a', hem: '#c4a97c' });
      front(rect(0.03, T * 0.86), light(c, 0.16), 0.42, { z: -0.004, th: 0.008 });
      buttons(w, [0.12, 0.32, 0.52, 0.7]);
      collar(light(c, 0.22), 1.2);
      put('chest', plate(rect(0.075, 0.07, 0, 0, 1), 0.01), dark(c, 0.12), { p: [0.085, T * 0.62, cz(0.62) - 0.004] });
      put('chest', plate(rect(0.01, 0.05), 0.01), '#e2694e', { p: [0.075, T * 0.69, cz(0.69)] });
      put('elL', loft([[-fa * 0.92, 0.041, 0.041], [-fa * 0.76, 0.043, 0.043]], { n: 6 }), '#5a4032');
      ears();
      H(shell(cut([[-180, 0.2], [-120, 0.3], [-96, 0.42], [-80, 0.33], [-66, 0.6], [-40, 0.78], [-10, 0.8], [30, 0.72], [62, 0.62], [80, 0.33], [96, 0.42], [120, 0.3], [180, 0.2]], 0.012, true), { tone, k: 1.065 }), hc);
      // 旁分翹起來的瀏海
      H(tube([[-0.1, 0.42, 0.17], [-0.02, 0.475, 0.2], [0.08, 0.455, 0.195], [0.17, 0.385, 0.14]], [0.03, 0.055, 0.052, 0.018], 6, [hl, hc, hd]), hc);
      glasses('#3a3a46', 0.058, 0.043, 0.45, 8);
    },
    mom() {
      const c = '#e27f66', in_ = '#fbf0dc';
      chest([in_, in_, in_, in_, in_]);
      // 珊瑚色開襟外套：左右兩片
      for (const k of [-1, 1]) {
        put('chest', plate([[k * 0.05, -0.06], [k * (rx * 0.62), -0.06], [k * (rx * 0.62), T * 0.86], [k * 0.095, T * 0.9], [k * 0.032, T * 0.42]], 0.014), c, { p: [0, 0, rz * 1.03] });
        put('chest', plate([[k * 0.047, -0.062], [k * 0.066, -0.062], [k * 0.05, T * 0.42], [k * 0.112, T * 0.9], [k * 0.09, T * 0.92], [k * 0.028, T * 0.42]], 0.018), light(c, 0.35), { p: [0, 0, rz * 1.03] });
      }
      put('chest', loft([[-0.07, rx * 1.12, rz * 1.02, -0.012], [T * 0.42, rx * 1.09, rz * 1.02, -0.012], [T * 0.76, s.sh * 1.05, rz * 0.95, -0.012], [T * 0.93, s.sh * 0.84, rz * 0.78, -0.012]], { n: 8 }), c);
      arms({ up: c, down: c, cuff: light(c, 0.35), wide: 1.12 });
      legs({ color: '#3f6f77', shoe: '#c9935c', sole: '#8f6440', wide: 1.12 });
      front(disc(0.014, 6), '#f0b84a', 0.72, { z: 0.004 });
      
      H(shell(cut([[-180, 0.1], [-110, 0.14], [-86, 0.12], [-70, 0.34], [-52, 0.56], [-20, 0.72], [6, 0.8], [30, 0.68], [58, 0.52], [74, 0.24], [88, 0.12], [110, 0.14], [180, 0.1]], 0.012, true), { tone, k: 1.095, flare: 0.05 }), hc);
      // 垂在左肩的側編髮
      H(tube([[0.17, 0.1, -0.1], [0.215, 0.03, 0.0], [0.205, -0.05, 0.085], [0.18, -0.13, 0.12]], [0.066, 0.07, 0.058, 0.036], 6, [hc, hl, hd]), hc);
      H(tube([[0.183, -0.115, 0.115], [0.174, -0.145, 0.122]], 0.043, 6), '#3f8a86');
      H(tube([[0.175, -0.14, 0.12], [0.165, -0.19, 0.125]], [0.04, 0.012], 6), hd);
    },
    bro() {
      const c = '#f5bd3a', w = '#fff3d6';
      chest([c, c, w, c, c], 1.08);
      front(rect(rx * 1.02, 0.02), '#e2694e', 0.58, { z: -0.004, th: 0.007 });
      arms({ up: c, sleeve: 0.8, cuff: '#e2694e', wide: 1.18 });
      legs({ color: '#3f6fa3', short: true, shoe: '#d9503f', sole: w, sock: w, wide: 1.2 });
      put('knL', plate(rect(0.034, 0.018), 0.006), '#e9a878', { p: [0, -0.008, lr * 0.62], r: [0, 0, 24] }); // OK 繃
      put('chest', tube([[0.06, T * 0.9, 0.05], [0, T * 0.84, rz * 0.9], [-0.06, T * 0.9, 0.05]], 0.014, 5), '#e2694e');
      ears();
      H(shell(cut([[0, 0.66], [26, 0.72], [48, 0.6], [66, 0.5], [80, 0.34], [96, 0.42], [130, 0.26], [180, 0.2]], 0.045), { tone, k: 1.09, n: 22 }), hc);
      for (const [x, y, z, a, b] of [[0.02, 0.52, -0.03, -8, 10], [-0.05, 0.505, -0.02, 6, 34], [0.09, 0.485, -0.05, -14, -34], [0.0, 0.48, -0.12, -46, 4]])
        H(loft([[0, 0.045, 0.03], [0.05, 0.03, 0.022, 0, 0.004], [0.105, 0.002, 0.002, 0, 0.02]], { n: 5 }), hl, { p: [x, y + 0.008, z], r: [a, 0, b] });
    },
    chen() {
      const c = '#8f6aa8', p = '#f3c6d3';
      chest([c, c, c, c, c], 1.1);
      arms({ up: c, down: c, cuff: '#e9d6ea', wide: 1.15 });
      legs({ color: '#5a4b5c', shoe: '#7a3f4a', sole: '#4b2f38', wide: 1.1 });
      // 斜襟滾邊與盤扣
      put('chest', tube([[0.0, T * 0.9, rz * 0.72], [0.03, T * 0.76, rz * 1.0], [0.1, T * 0.6, rz * 1.02], [0.112, T * 0.1, rz * 1.02], [0.112, -0.05, rz * 1.02]], 0.011, 4), '#f0dcee');
      for (const [x, y] of [[0.05, 0.7], [0.108, 0.4], [0.112, 0.16]]) put('chest', plate(rect(0.034, 0.014), 0.01), '#e0a83c', { p: [x, T * y, cz(y) + 0.006] });
      put('chest', loft([[T * 0.86, 0.07, 0.066], [T * 1.02, 0.058, 0.055]], { n: 8 }), '#f0dcee');
      // 剪紙小花
      const flower = (x, y, k = 1) => { for (let i = 0; i < 5; i++) put('chest', plate(disc(0.0135 * k, 5), 0.006), p, { p: [x + Math.cos(i * 1.2566) * 0.018 * k, T * y + Math.sin(i * 1.2566) * 0.018 * k, cz(y) + 0.001] }); put('chest', plate(disc(0.009 * k, 5), 0.01), '#f0b84a', { p: [x, T * y, cz(y) + 0.001] }); };
      flower(-0.05, 0.56); flower(0.03, 0.3, 0.9); flower(-0.06, 0.12, 1.05);
      ears();
      H(shell(cut([[0, 0.72], [40, 0.66], [62, 0.5], [84, 0.34], [120, 0.26], [180, 0.2]], 0.01), { tone, k: 1.07, top: 1.05 }), hc);
      // 一球一球的燙髮
      const curls = [];
      for (let i = 0; i < 7; i++) { const a = (-72 + i * 24) * D; curls.push([...headAt(a, 0.8 - Math.abs(i - 3) * 0.035, 1.1), 0.062]); }
      for (let i = 0; i < 9; i++) { const a = (84 + i * 24) * D; curls.push([...headAt(a, 0.46, 1.12), 0.064], [...headAt(a + 0.2, 0.24, 1.08), 0.056]); }
      for (let i = 0; i < 7; i++) { const a = i * 0.898; curls.push([...headAt(a, 0.96, 1.1), 0.068]); }
      curls.push([0, 0.52, 0, 0.075]);
      curls.forEach(([x, y, z, r], i) => H(ball(r, r * 0.88, r, 6), [hc, hl, mix(hc, '#b9b0b4', 0.4)][i % 3], { p: [x, y, z], r: [i * 37, i * 53, 0] }));
      glasses('#a6654a', 0.05, 0.046, 0.95, 10);
      // 柺杖
      const len = T * 0.86 + s.leg - 0.29;
      put('item', tube([[0, -len, 0], [0, 0.03, 0], [0, 0.066, 0.02], [0, 0.072, 0.056], [0, 0.05, 0.08]], [0.012, 0.015, 0.016, 0.016, 0.014], 6), '#a9744a');
      put('item', loft([[-len - 0.01, 0.02, 0.02], [-len + 0.03, 0.017, 0.017]], { n: 6 }), '#4b3a34');
    },
    lin() {
      const c = '#f2a7a0', ap = '#3f9470';
      chest([c, c, light(c, 0.5), c, c]);
      arms({ up: c, sleeve: 0.95, cuff: '#fff3e0', wide: 1.12 });
      legs({ color: '#59688a', shoe: '#e8b23f', sole: '#f6efe0', wide: 1.05 });
      const z = rz * 1.06 * 0.946 + s.belly;
      put('chest', plate([[-0.1, -0.05], [0.1, -0.05], [0.1, T * 0.4], [0.074, T * 0.74], [-0.074, T * 0.74], [-0.1, T * 0.4]], 0.016), ap, { p: [0, 0, z - 0.004], r: [-3.4, 0, 0] });
      put('chest', loft([[T * 0.1, rx * 1.09, rz * 1.12, s.belly], [T * 0.19, rx * 1.09, rz * 1.12, s.belly]], { n: 8 }), dark(ap, 0.18));
      put('flap', plate([[-0.15, -0.2], [0.15, -0.2], [0.135, 0.035], [-0.135, 0.035]], 0.014), ap, { p: [0, 0, 0] });
      put('flap', plate([[-0.066, -0.05], [0.066, -0.05], [0.07, 0.03], [-0.07, 0.03]], 0.012), light(ap, 0.25), { p: [0, -0.09, 0.013] });
      put('flap', plate(rect(0.302, 0.018), 0.018), '#f4e6c0', { p: [0, -0.188, 0] });
      for (const k of [-1, 1]) put('chest', tube([[k * 0.068, T * 0.72, z - 0.014], [k * 0.082, T * 0.92, rz * 0.5], [k * 0.05, T * 0.9, -rz * 0.86], [-k * 0.09, T * 0.2, -rz * 1.1]], 0.012, 4), dark(ap, 0.12));
      put('chest', plate([[-0.014, 0], [-0.075, 0.032], [-0.08, -0.026]], 0.012), ap, { p: [0, T * 0.15, -rz * 1.17], r: [0, 180, 0] });
      put('chest', plate([[0.014, 0], [0.075, 0.032], [0.08, -0.026]], 0.012), ap, { p: [0, T * 0.15, -rz * 1.17], r: [0, 180, 0] });
      front(rect(0.012, 0.075), '#f0b84a', 0.52, { x: 0.05, z: 0.014, th: 0.01, r: [0, 0, -6] }); // 口袋的筆
      ears();
      H(shell(cut([[0, 0.76], [36, 0.7], [60, 0.5], [84, 0.2], [180, 0.16]], 0.012), { tone, k: 1.08, top: 1.05 }), hc);
      const cs = [];
      for (let i = 0; i < 9; i++) { const a = (72 + i * 27) * D; cs.push([...headAt(a, 0.44, 1.14), 0.082], [...headAt(a + 0.22, 0.16, 1.16), 0.078]); }
      for (let i = 0; i < 5; i++) { const a = (-58 + i * 29) * D; cs.push([...headAt(a, 0.86 - Math.abs(i - 2) * 0.05, 1.1), 0.068]); }
      for (let i = 0; i < 6; i++) cs.push([...headAt(i * 1.047 + 0.4, 0.95, 1.12), 0.08]);
      cs.forEach(([x, y, zz, r], i) => H(ball(r, r * 0.9, r, 6), [hc, hl, hd][i % 3], { p: [x, y, zz], r: [i * 41, i * 29, 0] }));
      // 黃色頭巾結
      H(tube([headAt(-1.45, 0.6, 1.24), headAt(-0.95, 0.9, 1.28), headAt(0, 1.0, 1.35), headAt(0.95, 0.9, 1.28), headAt(1.45, 0.6, 1.24)].map(([x, y, zz]) => [x, y + 0.03, zz * 0.8 + 0.01]), [0.03, 0.034, 0.036, 0.034, 0.03], 5), '#f0b84a');
      for (const k of [-1, 1]) H(plate([[0, 0], [k * 0.062, 0.05], [k * 0.07, -0.012]], 0.022), '#f4c763', { p: [0.075, 0.525, 0.11], r: [-20, 14, 8] });
      for (const k of [-1, 1]) H(ball(0.014, 0.02, 0.014, 5), '#d9503f', { p: [k * 0.268, 0.1, 0.03] });
    },
    wu() {
      const c = '#a9c9de', v = '#e0793a';
      chest([c, c, c, c, c]);
      arms({ up: c, sleeve: 0.95, cuff: light(c, 0.4), wide: 1.1 });
      legs({ color: '#5b5a55', shoe: '#3d3a3a', sole: '#8a8076', wide: 1.08 });
      // 里長背心
      put('chest', loft([[-0.055, rx * 1.1, rz * 1.02, -0.012 + s.belly * 0.5], [T * 0.42, rx * 1.08, rz * 1.03, -0.012 + s.belly * 0.5], [T * 0.76, s.sh * 0.98, rz * 0.98, -0.014], [T * 0.93, s.sh * 0.78, rz * 0.78, -0.014]], { n: 8 }), v);
      for (const k of [-1, 1]) {
        put('chest', plate([[k * 0.026, -0.055], [k * rx * 0.62, -0.055], [k * rx * 0.62, T * 0.6], [k * 0.12, T * 0.87], [k * 0.07, T * 0.87], [k * 0.026, T * 0.52]], 0.016), v, { p: [0, 0, rz * 1.03 + s.belly * 0.85] });
        put('chest', plate(rect(0.078, 0.066), 0.012), light(v, 0.2), { p: [k * 0.082, T * 0.14, rz * 1.03 + s.belly * 0.85 + 0.015] });
        put('chest', plate(rect(0.084, 0.016), 0.016), dark(v, 0.15), { p: [k * 0.082, T * 0.2, rz * 1.03 + s.belly * 0.85 + 0.015] });
        put('chest', plate(rect(0.09, 0.02), 0.006), '#f6ecc9', { p: [k * 0.074, T * 0.42, rz * 1.03 + s.belly * 0.85 + 0.015] });
      }
      put('chest', plate(rect(rx * 1.05, 0.026), 0.008), '#f6ecc9', { p: [0, T * 0.4, -rz * 0.99 - 0.002], r: [0, 180, 0] });
      put('chest', plate(rect(0.056, 0.036), 0.008), '#fff8e6', { p: [0.085, T * 0.6, rz * 1.03 + s.belly * 0.85 + 0.014] });
      collar(light(c, 0.45), 1.1);
      ears();
      // 頭頂亮亮的，兩側灰髮
      H(shell(cut([[0, 0.99], [40, 0.97], [58, 0.84], [70, 0.56], [80, 0.36], [96, 0.4], [130, 0.22], [180, 0.18]], 0.008), { tone, k: 1.05, top: 0.995 }), hc);
      for (const k of [-1, 0, 1]) H(tube([[-0.222, 0.36, k * 0.045], [-0.15, 0.468, k * 0.045], [-0.05, 0.507, k * 0.042], [0.05, 0.507, k * 0.04], [0.14, 0.472, k * 0.038]], [0.014, 0.011, 0.01, 0.009, 0.003], 4), hl);
      H(plate([[-0.075, -0.026], [-0.04, -0.034], [0, -0.022], [0.04, -0.034], [0.075, -0.026], [0.045, 0.014], [0, 0.018], [-0.045, 0.014]], 0.02, 0.12), '#c4bfbb', { p: [0, 0.124, 0.217], r: [4, 0, 0] });
    },
    guard() {
      const c = '#8fb3d6', n = '#2f4a73';
      chest([n, c, c, c, c], 1.02);
      arms({ up: c, sleeve: 0.92, cuff: n, wide: 1.1 });
      legs({ color: '#34415c', shoe: '#2c2a30', sole: '#5a5358' });
      put('chest', loft([[-0.035, rx * 1.09, rz * 1.09], [0.015, rx * 1.09, rz * 1.09]], { n: 8 }), '#3b2f2b');
      front(rect(0.036, 0.032), '#e0b04a', -0.02, { z: 0.004 });
      front([[-0.018, 0.1], [0.018, 0.1], [0.013, 0.07], [0.024, -0.1], [0, -0.135], [-0.024, -0.1], [-0.013, 0.07]], n, 0.6, { z: 0.003, fold: 0.3 });
      collar(light(c, 0.35), 1.05);
      front(rect(0.05, 0.05), dark(c, 0.1), 0.62, { x: 0.075 });
      front([[-0.016, 0.014], [0.016, 0.014], [0.014, -0.006], [0, -0.02], [-0.014, -0.006]], '#e0b04a', 0.72, { x: -0.072 });
      for (const j of ['L', 'R']) put('sh' + j, plate(rect(0.05, 0.062), 0.01), n, { p: [0, 0.018, 0], r: [-90, 0, 0] });
      // 腰間的手電筒
      put('chest', loft([[-0.08, 0.018, 0.018], [0.02, 0.018, 0.018], [0.035, 0.028, 0.028], [0.055, 0.028, 0.028]], { n: 6, colors: ['#3c3f4a', '#3c3f4a', '#f2c14c'] }), '#3c3f4a', { p: [rx * 1.12, -0.03, 0.05] });
      ears();
      H(shell(cut([[0, 0.8], [58, 0.72], [72, 0.4], [96, 0.42], [130, 0.24], [180, 0.2]], 0.008), { tone, k: 1.045, top: 1.0 }), hc);
      // 管理員帽
      H(loft([[0.33, 0.262, 0.243], [0.385, 0.262, 0.243], [0.47, 0.285, 0.268], [0.535, 0.2, 0.19], [0.55, 0.05, 0.05]], { n: 12, e: 0.8, colors: ['#22375a', n, light(n, 0.08), light(n, 0.12)] }), n);
      H(plate([[-0.165, 0], [0.165, 0], [0.13, -0.075], [0.055, -0.108], [-0.055, -0.108], [-0.13, -0.075]], 0.014), '#22375a', { p: [0, 0.345, 0.19], r: [-66, 0, 0] });
      H(plate([[-0.03, 0.03], [0, 0.042], [0.03, 0.03], [0.026, -0.012], [0, -0.034], [-0.026, -0.012]], 0.014, 0.3), '#e8bb55', { p: [0, 0.415, 0.252], r: [10, 0, 0] });
      H(plate([[-0.062, -0.02], [0, -0.03], [0.062, -0.02], [0.034, 0.014], [0, 0.02], [-0.034, 0.014]], 0.018, 0.15), '#9b9794', { p: [0, 0.121, 0.216], r: [4, 0, 0] });
    },
    yi() {
      const c = '#f6f1e4', g = '#2f9490';
      chest([g, c, c, c, g], 1.04);
      arms({ up: c, sleeve: 0.82, cuff: g, wide: 1.16 });
      legs({ color: g, short: true, shoe: '#f3c14d', sole: '#fff6e2', sock: '#fff6e2', wide: 1.16 });
      for (const j of ['L', 'R']) put('hp' + j, plate(rect(0.016, th * 0.8), 0.006), '#fff6e2', { p: [(j === 'L' ? 1 : -1) * lr * 1.2, -th * 0.4, 0], r: [0, j === 'L' ? 90 : -90, 0] });
      collar(g, 0.95);
      front(rect(0.024, 0.1), g, 0.7, { z: -0.004 });
      buttons('#fff6e2', [0.66, 0.76], 0, 0.006);
      front(disc(0.02, 6), '#f3c14d', 0.6, { x: 0.066 });
      // 斜背水壺帶
      put('chest', tube([[-rx * 1.08, 0.0, 0.04], [-rx * 0.82, T * 0.12, rz * 0.98], [-0.03, T * 0.45, rz * 1.06], [0.055, T * 0.75, rz * 1.02], [0.1, T * 0.93, 0.02], [0.03, T * 0.66, -rz * 1.04], [-rx * 0.8, T * 0.12, -rz * 1.0], [-rx * 1.08, 0, 0.0]], 0.0115, 4), '#d9603f');
      put('chest', loft([[-0.09, 0.034, 0.034], [0.03, 0.036, 0.036], [0.045, 0.022, 0.022], [0.07, 0.024, 0.024]], { n: 7, colors: ['#f08a5a', '#fff0d8', '#d9603f'] }), '#f08a5a', { p: [-rx - 0.045, 0.0, 0.015], r: [0, 0, 8] });
      ears();
      H(shell(cut([[0, 0.59], [34, 0.6], [48, 0.52], [60, 0.24], [78, 0.24], [88, 0.4], [120, 0.24], [180, 0.12]], 0.006), { tone, k: 1.085 }), hc);
      for (const k of [-1, 1]) { // 兩條辮子
        H(tube([[k * 0.2, 0.135, -0.09], [k * 0.225, 0.11, -0.09]], 0.045, 6), '#d9603f');
        const path = [[k * 0.215, 0.13, -0.09], [k * 0.27, 0.08, -0.075], [k * 0.285, 0.015, -0.055], [k * 0.28, -0.05, -0.035], [k * 0.268, -0.105, -0.02]];
        path.slice(1).forEach(([x, y, z], i) => H(ball(0.05 - i * 0.005, 0.045 - i * 0.002, 0.048 - i * 0.005, 6), i % 2 ? hl : hc, { p: [x, y, z], r: [0, i * 40, k * 14] }));
        H(tube([[k * 0.266, -0.13, -0.016], [k * 0.264, -0.155, -0.012]], 0.03, 6), '#d9603f');
        H(loft([[-0.05, 0.004, 0.004], [0, 0.028, 0.028]], { n: 5 }), hc, { p: [k * 0.262, -0.155, -0.01] });
      }
      glasses('#c4553f', 0.056, 0.053, 1, 12);
    },
    kai() {
      const c = '#7362b5', w = '#f0e6d4';
      chest([w, w, w, w, w], 1.02);
      front(rect(0.1, 0.022), '#f0a03c', 0.52, { z: -0.004, th: 0.008 });
      front(rect(0.07, 0.022), '#5fb0a8', 0.45, { x: -0.014, z: -0.004, th: 0.008 });
      put('chest', loft([[-0.075, rx * 1.16, rz * 1.03, -0.014], [T * 0.42, rx * 1.12, rz * 1.03, -0.014], [T * 0.76, s.sh * 1.03, rz * 0.98, -0.014], [T * 0.93, s.sh * 0.84, rz * 0.78, -0.014]], { n: 8, colors: [c, c, light(c, 0.1)] }), c);
      for (const k of [-1, 1]) {
        put('chest', plate([[k * 0.066, -0.076], [k * rx * 0.64, -0.076], [k * rx * 0.66, T * 0.8], [k * 0.1, T * 0.9], [k * 0.052, T * 0.6]], 0.016), c, { p: [0, 0, rz * 1.02] });
        put('chest', plate([[k * 0.06, -0.077], [k * 0.071, -0.077], [k * 0.058, T * 0.6], [k * 0.106, T * 0.9], [k * 0.092, T * 0.91], [k * 0.046, T * 0.6]], 0.021), '#f0a03c', { p: [0, 0, rz * 1.02] });
      }
      arms({ up: c, down: c, cuff: '#f0a03c', wide: 1.15 });
      legs({ color: '#44506b', shoe: '#ece4d4', sole: '#5fb0a8', wide: 0.98, hem: '#56637f' });
      // 掛在脖子上的耳機
      put('chest', tube([[0.1, T * 0.9, 0.1], [0.125, T * 0.97, 0.0], [0.09, T * 0.99, -0.09], [0, T * 1.0, -0.12], [-0.09, T * 0.99, -0.09], [-0.125, T * 0.97, 0.0], [-0.1, T * 0.9, 0.1]], 0.014, 5), '#33343f');
      for (const k of [-1, 1]) put('chest', loft([[-0.022, 0.044, 0.044], [0.022, 0.038, 0.038]], { n: 8, colors: ['#f0a03c'] }), '#f0a03c', { p: [k * 0.088, T * 0.85, 0.125], r: [80, k * 16, 0] });
      
      H(shell(cut([[-180, 0.08], [-110, 0.2], [-84, 0.24], [-66, 0.44], [-36, 0.66], [-6, 0.6], [22, 0.7], [44, 0.58], [68, 0.4], [84, 0.24], [110, 0.2], [180, 0.08]], 0.032, true), { tone, k: 1.1, n: 22 }), hc);
      for (const [x, y, z, a, b, k] of [[-0.09, 0.45, 0.12, 40, 62, 1.1], [0.02, 0.48, 0.12, 48, 20, 1.2], [0.12, 0.45, 0.08, 20, -48, 1.1], [0.05, 0.5, -0.05, -30, -26, 1], [-0.08, 0.49, -0.06, -30, 30, 1.05], [0.2, 0.34, -0.03, 0, -100, 0.95], [-0.2, 0.34, -0.03, 0, 100, 0.95]])
        H(loft([[0, 0.055 * k, 0.04 * k], [0.05 * k, 0.045 * k, 0.03 * k], [0.12 * k, 0.003, 0.003, 0.01, 0.02]], { n: 5 }), [hl, hc][Math.round(x * 100) & 1], { p: [x, y + (y > 0.4 ? 0.012 : -0.02), z + (z > 0.1 ? 0.02 : 0)], r: [a, 0, b] });
      // 手機
      put('item', box(0.068, 0.122, 0.014), '#2e3040', { p: [0, -0.02, 0.0] });
      put('item', plate(rect(0.056, 0.1), 0.004), '#cfe9f2', { p: [0, -0.02, 0.007] });
      put('item', plate(rect(0.036, 0.014), 0.006), '#5fb0a8', { p: [-0.004, 0.006, 0.008] });
      put('item', plate(rect(0.036, 0.014), 0.006), '#f0a03c', { p: [0.004, -0.018, 0.008] });
    },
    teacher() {
      const c = '#6fb0b5', w = '#fbf3e2';
      chest([dark(c, 0.06), c, c, c, c], 1.06);
      arms({ up: c, sleeve: 0.9, cuff: w, wide: 1.2 });
      legs({ color: '#3d4668', shoe: '#a65848', sole: '#6f3a34', wide: 1.0 });
      collar(w, 1.25);
      // 識別證與哨子
      for (const k of [-1, 1]) put('chest', tube([[k * 0.06, T * 0.92, 0.03], [k * 0.045, T * 0.78, rz * 1.0], [k * 0.006, T * 0.44, rz * 1.06]], 0.0075, 4), '#e2694e');
      front(rect(0.062, 0.08), w, 0.33, { z: 0.004, th: 0.01 });
      front(rect(0.03, 0.03), '#e9b98f', 0.35, { z: 0.013, th: 0.004 });
      front(rect(0.042, 0.009), '#6fb0b5', 0.27, { z: 0.013, th: 0.004 });
      put('chest', loft([[0.0, rx * 1.09, rz * 1.1], [0.035, rx * 1.08, rz * 1.1]], { n: 8 }), '#3d4668');
      ears();
      H(shell(cut([[-180, 0.2], [-120, 0.26], [-88, 0.4], [-76, 0.24], [-62, 0.5], [-38, 0.76], [-22, 0.84], [10, 0.7], [44, 0.56], [64, 0.42], [76, 0.22], [88, 0.4], [120, 0.26], [180, 0.2]], 0.006, true), { tone, k: 1.07 }), hc);
      // 丸子頭插一枝鉛筆
      H(ball(0.098, 0.084, 0.094, 9), hc, { p: [0, 0.592, -0.07], r: [-12, 0, 0] });
      H(loft([[0, 0.066, 0.066], [0.026, 0.07, 0.07]], { n: 8 }), '#e2694e', { p: [0, 0.525, -0.055], r: [-14, 0, 0] });
      H(loft([[-0.15, 0.003, 0.003], [-0.125, 0.012, 0.012], [0.11, 0.012, 0.012], [0.135, 0.013, 0.013]], { n: 6, colors: ['#f3dcb0', '#f0b84a', '#e58a80'] }), '#f0b84a', { p: [0.01, 0.6, -0.055], r: [0, 0, 62] });
      for (const k of [-1, 1]) H(ball(0.012, 0.012, 0.012, 5), w, { p: [k * 0.264, 0.105, 0.0] });
    },
    an() {
      const c = '#86b356', w = '#fdf0d2', d = '#5f8c3c';
      chest([d, c, c, c, c], 1.12);
      arms({ up: c, down: c, cuff: d, wide: 1.25 });
      legs({ color: '#8a6a4c', shoe: '#e8a23c', sole: w, wide: 1.25 });
      front([[-0.066, -0.055], [0.066, -0.055], [0.072, 0.02], [0.045, 0.062], [-0.045, 0.062], [-0.072, 0.02]], w, 0.34, { z: -0.004 });
      for (const y of [0.2, 0.36]) front(rect(0.11, 0.008), '#e6cf9e', y, { z: 0.006, th: 0.003 });
      // 恐龍帽子垂在背後，一排小三角
      put('chest', tube([[0.05, T * 0.84, rz * 0.8], [0.115, T * 0.94, 0.0], [0.07, T * 0.9, -0.1], [0, T * 0.84, -0.13], [-0.07, T * 0.9, -0.1], [-0.115, T * 0.94, 0.0], [-0.05, T * 0.84, rz * 0.8]], [0.02, 0.034, 0.05, 0.058, 0.05, 0.034, 0.02], 6), light(c, 0.1));
      for (const [y, k] of [[0.66, 1.05], [0.42, 1], [0.18, 0.85]]) put('chest', plate([[0, 0.034 * k], [0.05 * k, 0], [0, -0.034 * k]], 0.016), '#f0a03c', { p: [0.008, T * y, -rz * 1.02 - (y > 0.6 ? 0.045 : 0)], r: [0, 90, 0] });
      ears();
      // 香菇頭
      H(shell(cut([[0, 0.6], [55, 0.585], [68, 0.42], [90, 0.36], [130, 0.24], [180, 0.2]], 0.0), { tone, k: 1.13, flare: 0.03 }), hc);
      H(loft([[0, 0.02, 0.02], [0.05, 0.012, 0.012, 0, 0.012], [0.085, 0.002, 0.002, 0, 0.034]], { n: 5 }), hc, { p: [0, 0.545, 0] });
      // 舊布兔子
      const r = '#f4e3d2', q = '#e9a9a0';
      put('item', ball(0.052, 0.06, 0.044, 7), r, { p: [0, -0.07, 0.01] });
      put('item', ball(0.05, 0.046, 0.044, 7), r, { p: [0, 0.022, 0.014] });
      for (const k of [-1, 1]) {
        put('item', ball(0.017, 0.056, 0.013, 6), r, { p: [k * 0.026, 0.105, 0.005], r: [0, 0, k * -12] });
        put('item', plate(disc(0.008, 5, 0.032), 0.006), q, { p: [k * 0.026, 0.108, 0.016], r: [0, 0, k * -12] });
        put('item', ball(0.018, 0.034, 0.018, 5), r, { p: [k * 0.03, -0.135, 0.02] });
        put('item', ball(0.015, 0.032, 0.015, 5), r, { p: [k * 0.054, -0.055, 0.02], r: [0, 0, k * 34] });
        put('item', plate(disc(0.006, 5), 0.005), '#4a3a3a', { p: [k * 0.018, 0.028, 0.055] });
      }
      put('item', plate([[-0.006, 0.004], [0.006, 0.004], [0, -0.005]], 0.006), q, { p: [0, 0.014, 0.057] });
      put('item', loft([[-0.03, 0.043, 0.037], [-0.014, 0.043, 0.037]], { n: 7 }), '#e2694e', { p: [0, 0, 0.012] });
    },
    ama() {
      const c = '#6fae9c', p = '#fbe2b8';
      chest([c, c, c, c, c], 1.12);
      arms({ up: c, down: c, cuff: p, wide: 1.15 });
      legs({ color: '#6a5a70', shoe: '#b5564a', sole: '#6f3a34', wide: 1.1 });
      collar(p, 1.15); buttons('#f0b84a', [0.16, 0.38, 0.6]);
      // 碎花：一朵一朵貼上去
      const flower = (x, y, q, k = 1) => { for (let i = 0; i < 5; i++) put('chest', plate(disc(0.012 * k, 5), 0.006), q, { p: [x + Math.cos(i * 1.2566) * 0.016 * k, T * y + Math.sin(i * 1.2566) * 0.016 * k, cz(y) + 0.001] }); put('chest', plate(disc(0.008 * k, 5), 0.01), '#f0b84a', { p: [x, T * y, cz(y) + 0.001] }); };
      flower(-0.07, 0.6, '#f6c3b4'); flower(0.075, 0.46, '#fff3e0', 1.1); flower(-0.06, 0.3, '#fff3e0'); flower(0.06, 0.18, '#f6c3b4', 0.95);
      ears();
      H(shell(cut([[-180, 0.24], [-120, 0.3], [-86, 0.44], [-70, 0.5], [-40, 0.74], [-6, 0.86], [30, 0.76], [64, 0.52], [86, 0.44], [120, 0.3], [180, 0.24]], 0.01, true), { tone, k: 1.075, top: 1.08 }), hc);
      H(ball(0.1, 0.086, 0.094, 8), hc, { p: [0, 0.5, -0.17], r: [-30, 0, 0] });
      H(tube([[-0.11, 0.55, -0.16], [0.13, 0.5, -0.17]], 0.011, 5), '#c4553f'); H(ball(0.024, 0.024, 0.024, 6), '#c4553f', { p: [0.14, 0.497, -0.17] });
      for (const k of [-1, 1]) H(ball(0.014, 0.018, 0.014, 5), '#7fc2ae', { p: [k * 0.262, 0.105, 0.01] });
    },
    sea() {
      const c = '#35587c', w = '#efe3c8', v = '#e8a13a';
      chest([dark(c, 0.12), c, c, c, c], 1.04);
      arms({ up: c, down: c, cuff: dark(c, 0.16), wide: 1.18 });
      legs({ color: '#6d6457', shoe: '#4b4038', sole: '#8a7a64', hem: '#7d7365', wide: 1.05 });
      // 厚外套：拉鍊、立領、口袋、一條反光條
      front(rect(0.016, T * 0.92), light(c, 0.3), 0.42, { z: 0.002, th: 0.008 });
      put('chest', loft([[T * 0.84, 0.098, 0.086], [T * 1.02, 0.09, 0.08]], { n: 8 }), light(c, 0.12));
      put('chest', loft([[T * 0.5, rx * 1.075, rz * 1.1], [T * 0.565, rx * 1.07, rz * 1.1]], { n: 8 }), v);
      for (const k of [-1, 1]) front(rect(0.075, 0.014), dark(c, 0.2), 0.24, { x: k * 0.082, z: 0.003, r: [0, 0, k * 16] });
      put('chest', tube([[0.07, T * 0.98, 0.04], [0, T * 0.93, rz * 0.82], [-0.07, T * 0.98, 0.04]], 0.024, 6), w);
      // 背包
      const b = '#8a6f45'; put('chest', loft([[0.0, 0.14, 0.06], [0.1, 0.15, 0.075], [T * 0.7, 0.14, 0.07], [T * 0.86, 0.1, 0.05]], { n: 8 }), b, { p: [0, 0, -rz - 0.075] }); put('chest', tube([[-0.13, T * 0.92, -rz - 0.07], [0.13, T * 0.92, -rz - 0.07]], 0.05, 7), '#5f9e9b');
      put('chest', plate(rect(0.17, 0.12), 0.024), dark(b, 0.14), { p: [0, T * 0.3, -rz - 0.14], r: [0, 180, 0] });
      for (const k of [-1, 1]) put('chest', tube([[k * 0.12, T * 0.18, rz * 0.85], [k * 0.125, T * 0.6, rz * 1.04], [k * 0.12, T * 0.92, rz * 0.5], [k * 0.11, T * 0.84, -rz * 0.9]], [0.014, 0.018, 0.018, 0.015], 4), b);
      ears();
      H(shell(cut([[0, 0.76], [46, 0.7], [66, 0.5], [84, 0.33], [120, 0.24], [180, 0.18]], 0.012), { tone, k: 1.05, top: 1.0 }), hc);
      // 毛線帽：反摺一圈，直條紋
      H(loft([[0.355, 0.266, 0.25], [0.445, 0.27, 0.254]], { n: 14, e: 0.8 }), light('#c4553f', 0.14));
      H(loft([[0.44, 0.258, 0.242], [0.53, 0.225, 0.21], [0.59, 0.13, 0.122], [0.605, 0.04, 0.04]], { n: 14, e: 0.8 }), '#c4553f');
      for (let i = 0; i < 9; i++) { const a = (-80 + i * 20) * D; H(tube([[Math.sin(a) * 0.262, 0.365, Math.cos(a) * 0.247], [Math.sin(a) * 0.268, 0.438, Math.cos(a) * 0.252]], 0.008, 4), '#e58a70'); }
      // 幾天沒刮的鬍子
      H(plate([[-0.05, 0.004], [0.05, 0.004], [0.036, 0.016], [0, 0.02], [-0.036, 0.016]], 0.012, 0.1), '#6b4a3a', { p: [0, 0.112, 0.219] });
    },
  };
  if (s.look) {
    const k = s.look;
    chest(k.stripe ? [k.top, k.top, k.stripe, k.top, k.top] : [k.top, k.top, k.top, k.top, k.top], 1.04);
    arms({ up: k.top, down: k.short ? null : k.top, sleeve: k.short ? 0.82 : 1, cuff: light(k.top, 0.3), wide: 1.12 });
    legs({ color: k.btm, short: !!k.short, shoe: k.shoe, sock: k.short ? '#fff3d6' : null, hem: k.short ? null : light(k.btm, 0.14), wide: 1.06 });
    collar(light(k.top, 0.32), 1.05);
    if (k.vest) {
      for (const q of [-1, 1]) put('chest', plate([[q * 0.052, -0.05], [q * rx * 0.64, -0.05], [q * rx * 0.64, T * 0.82], [q * 0.095, T * 0.9], [q * 0.04, T * 0.5]], 0.014), k.vest, { p: [0, 0, rz * 1.03 + s.belly] });
      put('chest', loft([[-0.055, rx * 1.1, rz * 1.02, -0.01], [T * 0.45, rx * 1.08, rz * 1.02, -0.01], [T * 0.76, s.sh * 1.03, rz * 0.96, -0.012], [T * 0.93, s.sh * 0.84, rz * 0.78, -0.012]], { n: 8 }), k.vest);
    } else buttons(light(k.top, 0.6), [0.2, 0.42, 0.62]);
    if (k.bag) { // 書包或背包
      put('chest', loft([[0.02, rx * 0.8, 0.05], [T * 0.6, rx * 0.78, 0.055], [T * 0.74, rx * 0.55, 0.04]], { n: 8 }), k.bag, { p: [0, 0, -rz - 0.05] });
      for (const q of [-1, 1]) put('chest', tube([[q * rx * 0.68, T * 0.2, rz * 0.8], [q * rx * 0.7, T * 0.6, rz], [q * rx * 0.66, T * 0.9, rz * 0.55], [q * rx * 0.64, T * 0.84, -rz * 0.9]], [0.012, 0.015, 0.015, 0.013], 4), k.bag);
    }
    ears();
    const C = { short: [[0, 0.78], [46, 0.7], [66, 0.5], [84, 0.36], [120, 0.28], [180, 0.2]], bob: [[0, 0.66], [38, 0.6], [56, 0.34], [74, 0.14], [110, 0.1], [180, 0.07]], tail: [[0, 0.74], [36, 0.66], [60, 0.48], [82, 0.34], [120, 0.26], [180, 0.2]], bun: [[0, 0.8], [46, 0.72], [66, 0.5], [88, 0.38], [130, 0.26], [180, 0.2]] }[k.style];
    H(shell(cut(C, 0.012), { tone, k: k.style === 'bob' ? 1.1 : 1.075, flare: k.style === 'bob' ? 0.05 : 0 }), hc);
    if (k.style === 'bun') H(ball(0.09, 0.08, 0.088, 8), hc, { p: [0, 0.56, -0.09] });
    if (k.style === 'tail') { H(tube([[0, 0.28, -0.2], [0, 0.22, -0.27], [0, 0.04, -0.27], [0, -0.1, -0.24]], [0.05, 0.062, 0.05, 0.008], 7, [hl, hc, hd]), hc); H(tube([[0, 0.29, -0.2], [0, 0.26, -0.235]], 0.052, 6), '#f0a03c'); }
    if (k.hat) { H(loft([[0.36, 0.268, 0.25], [0.5, 0.245, 0.23], [0.575, 0.2, 0.19], [0.59, 0.05, 0.05]], { n: 12, e: 0.8, colors: [dark(k.hat, 0.2), k.hat, light(k.hat, 0.1)] }), k.hat); if (id === 'x1') H(loft([[0.352, 0.35, 0.33], [0.372, 0.33, 0.31]], { n: 12, e: 0.9 }), k.hat); else H(plate([[-0.15, 0], [0.15, 0], [0.12, -0.09], [0, -0.13], [-0.12, -0.09]], 0.014), dark(k.hat, 0.2), { p: [0, 0.37, 0.19], r: [-68, 0, 0] }); }
    put('item', box(0.068, 0.122, 0.014), '#2e3040', { p: [0, -0.02, 0] });
    put('item', plate(rect(0.056, 0.1), 0.004), '#cfe9f2', { p: [0, -0.02, 0.007] });
  } else DRESS[id]();

  const hipX = rx * 0.5;
  const pos = {
    hips: [0, s.leg, 0], chest: [0, 0.03, 0], head: [0, T - 0.005, 0.012 + s.belly * 0.2],
    shL: [s.sh + ar * 0.2, T * 0.8, 0], shR: [-s.sh - ar * 0.2, T * 0.8, 0],
    elL: [0, -ua, 0], elR: [0, -ua, 0], item: [0, -fa - 0.03, 0],
    hpL: [hipX, -0.005, 0], hpR: [-hipX, -0.005, 0], knL: [0, -th, 0], knR: [0, -th, 0], ftL: [0, -sh, 0], ftR: [0, -sh, 0],
    flap: [0, 0.0, rz * 1.06 * 0.946 + s.belly + 0.005],
  };
  const height = s.leg + 0.03 + T + Math.max(...parts.head.flatMap((f) => f.p.map((v) => v[1]))); // 含頭髮、帽子
  return (MODELS[id] = { id, s, parts, pos, th, sh, height, stool: SEAT(th, sh, rx) });
}

function SEAT(th, sh, rx) {
  const h = sh + FOOT - 0.05, w = rx * 1.05, out = [];
  const add = (f, c) => f.forEach((q, i) => out.push({ p: q.p, c: hex(q.c || c).map((v) => v * (i % 2 ? 0.97 : 1)) }));
  add(loft([[h - 0.03, w, w], [h, w, w]], { n: 8 }), '#c98f58');
  add(loft([[0, w * 0.86, w * 0.86], [h - 0.03, w * 0.7, w * 0.7]], { n: 8 }), '#e3bd86');
  return out;
}

// 抱在胸前的東西：各人不同，其他人是紙箱
const LOAD = { x1: 'pot', qing: 'pot', lin: 'tin', bro: 'dino', x2: 'baby' };
function prop(kind, sk = {}) {
  const out = [], q = (faces, color, [px, py, pz] = [0, 0, 0], ry = 0, rx = 0) => faces.forEach((f, i) => { const k = 1 + ((i * 7) % 5 - 2) * 0.012; out.push({ fan: f.fan, p: f.p.map(([x, y, z]) => { [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)]; [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)]; return [x + px, y + py, z + pz]; }), c: hex(f.edge ? light(f.c || color, 0.4) : f.c || color).map((v) => clamp(v * k, 0, 1)) }); });
  if (kind === 'box') { q(box(0.4, 0.28, 0.3), '#c99f6d'); q(box(0.07, 0.29, 0.304), '#f3e6cd'); q(plate(rect(0.14, 0.09), 0.006), '#faf3e4', [0.1, -0.02, 0.15]); }
  if (kind === 'pot') { q(loft([[-0.13, 0.09, 0.09], [0.05, 0.13, 0.13], [0.06, 0.145, 0.145], [0.1, 0.145, 0.145]], { n: 8 }), '#c56f54'); q(ball(0.13, 0.1, 0.13, 7), '#7fa668', [0, 0.16, 0]); for (let i = 0; i < 8; i++) { const a = i * 0.785, r = i % 2 ? 0.12 : 0.06; q(ball(0.045, 0.04, 0.045, 6), ['#eec0ad', '#dd7d62', '#f2c95a', '#d86f8c'][i % 4], [Math.cos(a) * r, 0.22 + (i % 2 ? 0 : 0.06), Math.sin(a) * r]); } }
  if (kind === 'tin') { q(loft([[-0.1, 0.075, 0.075], [0.1, 0.075, 0.075]], { n: 10 }), '#f2c95a'); q(loft([[-0.05, 0.078, 0.078], [0.05, 0.078, 0.078]], { n: 10, caps: false }), '#fbf3e2'); q(ball(0.026, 0.034, 0.012, 6), '#e3ab4a', [0, -0.006, 0.076]); q(plate([[-0.024, 0], [0.024, 0], [0, 0.03]], 0.008), '#7fa668', [0, 0.024, 0.076]); }
  if (kind === 'dino') { const g = '#6fa562', d = '#4f8350'; q(loft([[-0.12, 0.085, 0.08], [0, 0.1, 0.095], [0.11, 0.06, 0.06]], { n: 7 }), g); q(ball(0.09, 0.07, 0.105, 7), g, [0, 0.15, 0.03]); q(ball(0.07, 0.035, 0.05, 6), '#86b978', [0, 0.13, 0.12]); for (const k of [-1, 1]) { q(ball(0.032, 0.03, 0.05, 6), d, [k * 0.06, -0.13, 0.05]); q(ball(0.013, 0.017, 0.012, 5), '#3b2b2b', [k * 0.055, 0.18, 0.108]); q(ball(0.022, 0.036, 0.022, 5), d, [k * 0.1, 0.02, 0.05]); } for (const [y, z] of [[0.235, 0], [0.16, -0.075], [0.04, -0.1]]) q(loft([[0, 0.012, 0.035], [0.05, 0.003, 0.005]], { n: 4 }), '#e3ab4a', [0, y - 0.01, z]); q(plate([[-0.05, -0.045], [0.05, -0.045], [0.04, 0.05], [-0.04, 0.05]], 0.01), '#f1e3b0', [0, 0, 0.088]); }
  if (kind === 'baby') { q(loft([[-0.12, 0.09, 0.08], [0, 0.125, 0.1], [0.1, 0.09, 0.08]], { n: 7 }), '#f2d48a'); q(ball(0.105, 0.1, 0.1, 8), '#f7d3b0', [0, 0.18, 0]); q(loft([[0.2, 0.112, 0.106, -0.01], [0.265, 0.085, 0.08, -0.01], [0.29, 0.02, 0.02, -0.01]], { n: 8 }), '#4a332d'); for (const k of [-1, 1]) { q(ball(0.013, 0.004, 0.006, 5), '#3b2b2b', [k * 0.04, 0.175, 0.097]); q(ball(0.017, 0.01, 0.005, 5), '#f0917f', [k * 0.062, 0.15, 0.085]); } }
  if (kind === 'quilt') { // 蓋到下巴的軟布片：中間鼓起、邊緣不齊；側睡的人膝蓋彎起來，鼓包偏一邊
    const { len: L, body: B, w, c, lean, pat } = sk, nu = 8, nv = 9, cr = hex('#fbf3e2'), base = hex(c), dk = hex(dark(c, 0.1)), lt = hex(light(c, 0.35)), wob = (i, j) => ((i * 7 + j * 13) % 5 - 2) * 0.006;
    const at = (i, j) => {
      const u = i / nu * 2 - 1, v = j / nv, edge = Math.abs(u) === 1 || j === nv, z = v * L + (j === nv ? wob(i, 3) * 2.2 : 0), b = clamp(z / B, 0, 1.25);
      const mid = lean * Math.sin(clamp(b, 0, 1) * Math.PI) * 0.34, k = clamp(1 - ((u - mid) / (lean ? 0.8 : 0.9)) ** 2, 0, 1) ** 0.8;
      const up = b > 1 ? Math.max(0, 1 - (b - 1) * 5) * 0.12 : 0.33 - 0.19 * b + (lean ? 0.07 : 0.025) * Math.sin(b * Math.PI);
      return [u * w + (edge ? wob(i, j) * 1.6 : 0), edge ? 0.066 : 0.075 + up * k + wob(i + 2, j) * 0.7, z];
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const odd = pat === 1 ? (i >> 1) + j & 1 : pat === 2 ? j % 3 === 1 : pat === 3 ? (i + j) % 4 === 0 : i % 4 === 1, k = 1 + ((i * 5 + j * 3) % 5 - 2) * 0.013;
      out.push({ p: [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], c: (j === 0 ? cr : j === 1 ? lt : odd ? lt : (i + j) % 7 === 3 ? dk : base).map((v) => clamp(v * k, 0, 1)) });
    }
    for (let i = 0; i < nu; i++) { const a = at(i, 0), b = at(i + 1, 0); out.push({ p: [[a[0], 0.06, a[2] - 0.02], a, b, [b[0], 0.06, b[2] - 0.02]], c: cr }); } // 翻折的那一道
    if (sk.arm) { // 一隻手伸出來搭在被子上
      const k = sk.arm, y = 0.3, z0 = 0.2; q(tube([[k * w * 0.9, 0.17, z0], [k * w * 0.62, y + 0.015, z0 + 0.07], [k * w * 0.08, y + 0.035, z0 + 0.12]], 0.048, 6), sk.sleeve); q(ball(0.047, 0.034, 0.055, 7), sk.skin, [k * w * -0.08, y + 0.04, z0 + 0.13]);
    }
  }
  if (kind === 'pillow') { q(loft([[-0.055, 0.235, 0.15], [-0.02, 0.262, 0.178], [0.03, 0.25, 0.165], [0.055, 0.2, 0.12]], { n: 10, e: 0.6 }), sk.c, [0, 0.115, 0]); }
  if (kind === 'zzz') for (const [y0, y1, a, b, d, e] of [[0.1, 0.14, 0, 0, 0.13, 0.13], [0, 0.04, 0, 0, 0.13, 0.13], [0.03, 0.11, 0, 0.082, 0.052, 0.13]]) { const F = (z, k) => { const P = [[a, y0, z], [d, y0, z], [e, y1, z], [b, y1, z]]; out.push({ p: k ? P : P.reverse(), c: hex(k ? '#fff3c4' : '#c9a24e') }); }; F(0.012, 1); }
  if (kind === 'chair') { // 輪椅架子：正面 +z，把手在後
    const st = '#8c989e', tl = '#4f908e', ink = '#4a4550';
    q(box(0.46, 0.055, 0.46), tl, [0, 0.43, 0]); q(box(0.42, 0.045, 0.42), '#dd7d62', [0, 0.475, 0.0]); q(box(0.46, 0.38, 0.04), tl, [0, 0.67, -0.25]);
    for (const k of [-1, 1]) { q(tube([[k * 0.235, 0.42, -0.24], [k * 0.235, 0.86, -0.28], [k * 0.235, 0.87, -0.4]], 0.017, 5), st); q(tube([[k * 0.235, 0.868, -0.37], [k * 0.235, 0.872, -0.5]], 0.028, 6), ink); q(box(0.055, 0.04, 0.4), ink, [k * 0.255, 0.65, -0.03]); q(tube([[k * 0.25, 0.44, 0.17], [k * 0.25, 0.64, 0.15]], 0.014, 5), st); q(tube([[k * 0.23, 0.42, 0.22], [k * 0.2, 0.28, 0.36], [k * 0.15, 0.13, 0.42]], 0.015, 5), st); q(box(0.17, 0.02, 0.17), st, [k * 0.11, 0.115, 0.45]); q(loft([[-0.03, 0.085, 0.085], [0.03, 0.085, 0.085]], { n: 9 }).map((f) => ({ ...f, p: f.p.map(([x, y, z]) => [y, x, z]) })), ink, [k * 0.24, 0.085, 0.28]); q(tube([[k * 0.24, 0.1, 0.28], [k * 0.24, 0.42, 0.2]], 0.014, 5), st); }
  }
  if (kind === 'wheel') { const n = 14, r = 0.29; for (let i = 0; i < n; i++) { const p = (a, rr, x) => [x, Math.cos(a) * rr, Math.sin(a) * rr], a = i / n * 6.28319, e = (i + 1) / n * 6.28319; for (const [A, B, C2, D2] of [[p(a, r, 0.02), p(e, r, 0.02), p(e, r, -0.02), p(a, r, -0.02)], [p(a, r, 0.02), p(e, r, 0.02), p(e, r - 0.045, 0.02), p(a, r - 0.045, 0.02)], [p(a, r, -0.02), p(e, r, -0.02), p(e, r - 0.045, -0.02), p(a, r - 0.045, -0.02)]]) q([{ p: [A, B, C2, D2] }], '#4a4550'); if (i % 2) q(tube([[0, 0, 0], [0, Math.cos(a) * 0.26, Math.sin(a) * 0.26]], 0.006, 3), '#dfe5e4'); } q(loft([[-0.03, 0.035, 0.035], [0.03, 0.035, 0.035]], { n: 7 }).map((f) => ({ ...f, p: f.p.map(([x, y, z]) => [y, x, z]) })), '#dfe5e4'); }
  return out;
}

/* ------------------------------------------------------------------ 臉：3D 與立繪共用 */
// ctx 畫布代表頭部正面的正方形（寬 1、高 1，左下是下巴左側）
// solid：3D 的臉。鏡頭從上往下看，睜眼的笑讀不出來，所以 arc3 的人也用彎眼
function drawFace(ctx, size, id, mood, blink, open, solid) {
  const s = { ...S0, ...SPEC[id] }, f = s.eye, u = size;
  const X = (x) => (x + 0.5) * u, Y = (y) => (1 - y) * u;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = s.skin; ctx.fillRect(0, 0, u, u);
  const ink = '#3b2b2b', big = f.big || 1;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 紙片腮紅
  ctx.fillStyle = f.cheek; ctx.globalAlpha = mood === 'smile' ? 0.62 : 0.42;
  for (const k of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832; ctx.lineTo(X(k * 0.29 + Math.cos(a) * 0.058), Y(0.262 + Math.sin(a) * 0.038)); }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 歲月的摺痕
  if (f.old) {
    ctx.strokeStyle = dark(s.skin, 0.3); ctx.lineWidth = u * 0.009;
    for (const k of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(X(k * 0.115), Y(0.255)); ctx.quadraticCurveTo(X(k * 0.165), Y(0.225), X(k * 0.165), Y(0.17)); ctx.stroke();
      if (f.old > 1) { ctx.beginPath(); ctx.moveTo(X(k * 0.285), Y(0.405)); ctx.lineTo(X(k * 0.325), Y(0.425)); ctx.moveTo(X(k * 0.287), Y(0.385)); ctx.lineTo(X(k * 0.33), Y(0.382)); ctx.stroke(); }
    }
  }
  // 眼睛
  const arc = mood === 'smile' && (f.arc || solid && f.arc3);
  for (const k of [-1, 1]) {
    const ex = k * 0.183, ey = 0.4;
    let w = 0.043 * big, h = 0.065 * big;
    if (mood === 'surprise') { h *= 1.16; w *= 1.1; }
    if (mood === 'worry') h *= 0.94;
    if (blink || arc) {
      ctx.strokeStyle = ink; ctx.lineWidth = u * 0.02;
      ctx.beginPath();
      const up = arc && !blink ? 0.042 : -0.016;
      ctx.moveTo(X(ex - 0.05), Y(ey - 0.008)); ctx.quadraticCurveTo(X(ex), Y(ey + up * 1.5), X(ex + 0.05), Y(ey - 0.008)); ctx.stroke();
    } else {
      ctx.save();
      if (f.lid) { ctx.beginPath(); ctx.rect(X(ex - 0.1), Y(ey + h * (mood === 'surprise' ? 1.2 : 0.62)), 0.2 * u, 0.3 * u); ctx.clip(); }
      ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.ellipse(X(ex), Y(ey), (w + 0.008) * u, (h + 0.007) * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(X(ex), Y(ey - 0.002), w * u, h * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a5140'; ctx.beginPath(); ctx.ellipse(X(ex), Y(ey - h * 0.45), w * 0.66 * u, h * 0.36 * u, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fffdf6';
      ctx.beginPath(); ctx.ellipse(X(ex - 0.013), Y(ey + h * 0.4), 0.0155 * big * u, 0.02 * big * u, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(X(ex + 0.014), Y(ey - h * 0.42), 0.0075 * u, 0.009 * u, 0, 0, 7); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = ink; ctx.lineWidth = u * 0.015;
      const top = f.lid && mood !== 'surprise' ? h * 0.62 : h;
      ctx.beginPath(); ctx.moveTo(X(ex - w - 0.008), Y(ey + top * 0.62)); ctx.quadraticCurveTo(X(ex), Y(ey + top * (f.lid ? 1.12 : 1.42)), X(ex + w + 0.008), Y(ey + top * 0.62)); ctx.stroke();
      if (f.lash) { ctx.lineWidth = u * 0.012; ctx.beginPath(); ctx.moveTo(X(ex + k * (w + 0.004)), Y(ey + h * 0.66)); ctx.lineTo(X(ex + k * (w + 0.028)), Y(ey + h * 0.98)); ctx.stroke(); }
    }
    // 眉毛：小紙條
    const br = { calm: [0.533, 0.527], worry: [0.565, 0.515], smile: [0.55, 0.542], surprise: [0.585, 0.575] }[mood];
    ctx.strokeStyle = f.brow; ctx.lineWidth = u * 0.0185 * (f.browW || 1); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(X(k * 0.118), Y(br[0])); ctx.quadraticCurveTo(X(k * 0.19), Y((br[0] + br[1]) / 2 + (mood === 'worry' ? 0.004 : 0.018)), X(k * 0.255), Y(br[1])); ctx.stroke();
    ctx.lineCap = 'round';
  }
  // 嘴
  const my = 0.17, mc = f.lip || '#a2524a';
  ctx.strokeStyle = mc; ctx.fillStyle = '#8e3f3c'; ctx.lineWidth = u * 0.0165;
  const mouth = (w, up, h) => { // 張開的嘴：上緣弧、下緣弧
    ctx.beginPath(); ctx.moveTo(X(-w), Y(my + up)); ctx.quadraticCurveTo(X(0), Y(my + up * 0.4), X(w), Y(my + up)); ctx.quadraticCurveTo(X(w * 0.7), Y(my - h), X(0), Y(my - h)); ctx.quadraticCurveTo(X(-w * 0.7), Y(my - h), X(-w), Y(my + up)); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = '#e58a80'; ctx.beginPath(); ctx.ellipse(X(0), Y(my - h * 1.02), w * 0.6 * u, h * 0.5 * u, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#8e3f3c';
  };
  ctx.beginPath();
  if (mood === 'smile') mouth(open ? 0.082 : 0.074, 0.02, open ? 0.062 : 0.042);
  else if (mood === 'surprise') { ctx.ellipse(X(0), Y(my - 0.008), 0.03 * u, (open ? 0.046 : 0.036) * u, 0, 0, 7); ctx.fill(); }
  else if (open) mouth(mood === 'worry' ? 0.042 : 0.052, mood === 'worry' ? 0.004 : 0.012, 0.042);
  else if (mood === 'worry') { ctx.moveTo(X(-0.05), Y(my - 0.014)); ctx.quadraticCurveTo(X(-0.012), Y(my + 0.022), X(0.05), Y(my - 0.012)); ctx.stroke(); }
  else { ctx.moveTo(X(-0.052), Y(my + 0.01)); ctx.quadraticCurveTo(X(0), Y(my - 0.024), X(0.052), Y(my + 0.01)); ctx.stroke(); }
}

/* ------------------------------------------------------------------ 姿勢（度） */
const MODES = ['idle', 'walk', 'run', 'talk', 'crouch', 'sit', 'seat', 'hug', 'phone', 'wheel', 'push', 'carry', 'lie', 'wave', 'cover', 'kneel', 'peer', 'prone'];
// 睡姿：y 臉朝哪邊（正的是右邊）、arm 哪隻手伸出被子、pat 被子花色
const NAP = { dad: { y: -46, z: 5, arm: 1, pat: 2 }, mom: { y: 50, z: -4, pat: 3 }, bro: { y: -66, z: 9, pat: 1, toy: 'dino' }, chen: { y: 44, z: -5, pat: 3 }, kai: { y: -18, z: 17, arm: 1, pat: 2 }, yi: { y: 56, z: -6, arm: -1, pat: 1 }, guard: { y: 14, z: -7, arm: -1, pat: 2 }, an: { y: -62, z: 8, pat: 1 }, x3: { y: 52, z: -8, pat: 2 }, x4: { y: -48, z: 6, arm: 1, pat: 3 }, x5: { y: 64, z: -10, pat: 1 }, x7: { y: -52, z: 5, pat: 3 }, x8: { y: 24, z: -12, arm: -1, pat: 2 }, x9: { y: 54, z: -4, pat: 1 } };
const nap = (id) => NAP[id] || { y: 48, z: 0, pat: 2 };
const SLEEVE = { dad: '#5a7a4a', kai: '#5d5aa8', yi: '#fbf3e2', guard: '#8fa3b8' };
const HOLD = { wheel: 1, push: 1, carry: 1 }; // 走路、說話時也維持的姿勢
const FLOOR = { bro: 1, an: 1, x5: 1, x6: 1 }; // 小小孩直接坐地上抱膝
const SEAT_Y = 0.55; // 椅面 0.47，坐上去時腰的高度
function pose(id, mode, ph, t, mood, o, dy = 0) {
  const st = model(id).s.stoop, br = Math.sin(t * 1.9 + o), sl = Math.sin(t * 0.62 + o * 3);
  const p = { hips: [0, 0, 0], chest: [st + br * 0.5, 0, 0], head: [-st * 0.85 - br * 0.6, sl * 5, 0], shL: [2, 0, 9 + br], elL: [-12, 0, 0], shR: [2, 0, -9 - br], elR: [-12, 0, 0], hpL: [0, 0, 1], hpR: [0, 0, -1], knL: [0, 0, 0], knR: [0, 0, 0], ftL: [0, 0, 0], ftR: [0, 0, 0], y: 0, floor: 0 };
  const cane = id === 'chen' && !['hug', 'seat', 'wheel', 'push', 'carry', 'lie', 'cover'].includes(mode) && o !== 'hold', phone = id === 'kai' && !['wheel', 'lie', 'cover'].includes(mode), toy = id === 'an' && mode !== 'lie' && mode !== 'cover', still = mode === 'hug' || mode === 'seat';
  const sn = Math.sin(ph), cs = Math.cos(ph);
  if (mode === 'idle' || mode === 'talk') {
    p.hips = [0, 0, sl * 0.8];
    if (id === 'guard') { p.shL = [22, 0, 14]; p.elL = [-34, 0, -46]; p.shR = [22, 0, -14]; p.elR = [-34, 0, 46]; }
    if (id === 'wu') { p.shL = [14, 0, 38]; p.elL = [-10, 0, -78]; }
    if (id === 'lin') { p.shR = [12, 0, -40]; p.elR = [-10, 0, 82]; }
    if (id === 'mom') { p.shL = [-22, 0, 4]; p.elL = [-62, 0, -44]; p.shR = [-22, 0, -4]; p.elR = [-62, 0, 44]; }
    if (id === 'teacher') { p.shL = [-16, 0, 6]; p.elL = [-74, 0, -30]; }
    if (id === 'bro') { p.y = Math.max(0, Math.sin(t * 2.6 + o)) * 0.008; p.shL[2] = 16; p.shR[2] = -16; p.head[2] = sl * 5; }
    if (id === 'yi') { p.head[2] = 4 + sl * 2; p.shR = [-34, 0, -5]; p.elR = [-88, 0, 34]; }
    if (id === 'qing') { p.shR = [-28, 0, -10]; p.elR = [-104, 0, 16]; p.head[2] = sl * 2.5; }
  }
  if (mode === 'talk') {
    const a = Math.sin(t * 3.1 + o), b = Math.sin(t * 2.3 + o * 2);
    p.chest[0] += 2 + a * 1.4; p.chest[1] = b * 4; p.head[0] += Math.sin(t * 4.4) * 3.2; p.head[1] = b * 5; p.head[2] = a * 3;
    p.shL = [-26 + a * 10, 0, 16]; p.elL = [-72 - b * 16, 0, 8 + a * 8];
    if (mood === 'worry') { p.shL = [-34, 0, 2]; p.elL = [-92 + a * 4, 0, -46]; p.head[0] += 5; }
    if (mood === 'surprise') { p.shL = [-40, 0, 26]; p.elL = [-96, 0, 10]; p.shR = [-40, 0, -26]; p.elR = [-96, 0, -10]; p.chest[0] -= 5; }
    if (mood === 'smile') { p.shL = [-34 + a * 6, 0, 34]; p.elL = [-82, 0, 18 + b * 14]; }
  }
  if (mode === 'walk') {
    const A = cane ? 17 : id === 'bro' || id === 'an' ? 34 : 28;
    p.hpL[0] = -sn * A; p.hpR[0] = sn * A;
    p.knL[0] = 6 + Math.max(0, cs) * 42 * (A / 28); p.knR[0] = 6 + Math.max(0, -cs) * 42 * (A / 28);
    p.ftL[0] = -(p.hpL[0] + p.knL[0]) * 0.55; p.ftR[0] = -(p.hpR[0] + p.knR[0]) * 0.55;
    p.shL = [sn * A * 0.95, 0, 8]; p.shR = [-sn * A * 0.95, 0, -8]; p.elL = [-24 - Math.max(0, -sn) * 16, 0, 0]; p.elR = [-24 - Math.max(0, sn) * 16, 0, 0];
    p.hips = [0, sn * 5, cs * 1.8]; p.chest = [st + 4, -sn * 9, -cs * 1.8]; p.head = [-st * 0.85 - 3, sn * 4, cs * 1.2];
  }
  if (mode === 'run') {
    const A = cane ? 24 : 46;
    p.hpL[0] = -sn * A - 9; p.hpR[0] = sn * A - 9;
    p.knL[0] = 18 + Math.max(0, cs) * 74 * (A / 46); p.knR[0] = 18 + Math.max(0, -cs) * 74 * (A / 46);
    p.ftL[0] = -(p.hpL[0] + p.knL[0]) * 0.4; p.ftR[0] = -(p.hpR[0] + p.knR[0]) * 0.4;
    p.shL = [sn * 48, 0, 12]; p.shR = [-sn * 48, 0, -12]; p.elL = [-82, 0, -10]; p.elR = [-82, 0, 10];
    p.hips = [0, sn * 8, 0]; p.chest = [st * 0.8 + 13, -sn * 14, 0]; p.head = [-st * 0.7 - 9, sn * 7, 0];
    p.y = Math.abs(cs) * 0.035;
  }
  if (mode === 'crouch') { // 坐在地上抱膝，臉抬起來，從上方看得到是誰
    p.floor = 1; p.hpL = [-122, 0, 9]; p.hpR = [-122, 0, -9]; p.knL = [98, 0, 0]; p.knR = [98, 0, 0]; p.ftL = [24, 0, 0]; p.ftR = [24, 0, 0];
    p.chest = [2 + br, 0, 0]; p.head = [-20 - br, sl * 5, sl * 2];
    p.shL = [-52, 0, 4]; p.elL = [-34, 0, -34]; p.shR = [-52, 0, -4]; p.elR = [-34, 0, 34];
    if (toy) { // 摀住耳朵
      p.chest[0] = -12; p.head = [-16 + br, 0, sl * 2];
      p.shL = [-34, 0, 86]; p.elL = [-20, 0, 116]; p.shR = [-34, 0, -86]; p.elR = [-20, 0, -116];
    }
  }
  if (mode === 'sit') {
    if (FLOOR[id]) {
      p.floor = 1; p.hpL = [-124, 0, 8]; p.hpR = [-124, 0, -8]; p.knL = [96, 0, 0]; p.knR = [96, 0, 0]; p.ftL = [28, 0, 0]; p.ftR = [28, 0, 0];
      p.chest = [8 + br, 0, 0]; p.head = [-4, sl * 7, sl * 2]; p.shL = [-52, 0, 4]; p.elL = [-34, 0, -34]; p.shR = [-52, 0, -4]; p.elR = [-34, 0, 34];
    } else {
      p.hpL = [-86, 0, 5]; p.hpR = [-86, 0, -5]; p.knL = [86, 0, 0]; p.knR = [86, 0, 0];
      p.chest = [st * 0.7 + 3 + br * 0.6, 0, 0]; p.head = [-st * 0.6 - 3, sl * 7, 0];
      p.shL = [-34, 0, 5]; p.elL = [-40, 0, -18]; p.shR = [-34, 0, -5]; p.elR = [-40, 0, 18];
    }
  }
  if (mode === 'seat') { // 坐在椅子上，手放桌面
    const kid = model(id).s.leg < 0.45;
    p.hpL = [-84, 0, 6]; p.hpR = [-84, 0, -6]; p.knL = [kid ? 62 + br * 4 : 84, 0, 0]; p.knR = [kid ? 62 - br * 4 : 84, 0, 0];
    p.chest = [st * 0.5 + 4 + br * 0.6, 0, 0]; p.head = [-st * 0.5 - 10, sl * 8, sl * 2];
    p.shL = [-38, 0, 8]; p.elL = [-58, 0, -26]; p.shR = [-38, 0, -8]; p.elR = [-58, 0, 26];
  }
  if (mode === 'hug') { // dy：對方比我高多少。抱比較矮的人要彎腰，抱比較高的人要踮腳
    const low = clamp(-dy / 0.5, 0, 1), up = clamp(dy / 0.5, 0, 1);
    p.chest = [4 + low * 20 + br * 0.5, 0, 0]; p.head = [4 + low * 8 - up * 20, 0, 13];
    p.shL = [-84 + low * 24 - up * 6, 0, 16]; p.elL = [-22, 0, -58]; p.shR = [-70 + low * 20 - up * 14, 0, -14]; p.elR = [-30, 0, 62];
    p.ftL = [up * 30, 0, 0]; p.ftR = [up * 30, 0, 0]; p.y = up * 0.055;
  }
  if (mode === 'wheel') { // 坐輪椅：腳放踏板，手放腿上
    p.hpL = [-80, 0, 5]; p.hpR = [-80, 0, -5]; p.knL = [62, 0, 0]; p.knR = [62, 0, 0]; p.ftL = [14, 0, 0]; p.ftR = [14, 0, 0];
    p.chest = [st * 0.35 - 2 + br * 0.6, 0, 0]; p.head = [-st * 0.35 - 6, sl * 9, sl * 2];
    p.shL = [-30, 0, 7]; p.elL = [-46, 0, -26]; p.shR = [-30, 0, -7]; p.elR = [-46, 0, 26];
  }
  if (mode === 'lie') { // 側躺、蜷著、攤開睡：頭壓在枕頭上，身體都在被子裡
    const n = nap(id); p.hips = [-90, 0, 0]; p.chest = [0, 0, 0]; p.head = [13 + br * 0.7, n.y + sl * 2, n.z];
  }
  if (mode === 'cover') { // 防空避難姿勢：靠牆坐在地上，身體拱起，手抱著頭、遮住耳朵
    p.floor = 1; p.hpL = [-122, 0, 9]; p.hpR = [-122, 0, -9]; p.knL = [98, 0, 0]; p.knR = [98, 0, 0]; p.ftL = [24, 0, 0]; p.ftR = [24, 0, 0];
    p.chest = [6 + br, 0, 0]; p.head = [-2 + br, 0, sl * 1.5]; p.shL = [-46, 0, 96]; p.elL = [-26, 0, 104]; p.shR = [-46, 0, -96]; p.elR = [-26, 0, -104];
  }
  if (mode === 'prone') { // 在外面來不及：趴在地上，兩手交叉抱住後腦
    p.hips = [84, 0, 0]; p.hpL = [4, 0, 7]; p.hpR = [4, 0, -7]; p.knL = [4, 0, 0]; p.knR = [4, 0, 0]; p.ftL = [48, 0, 0]; p.ftR = [48, 0, 0];
    p.chest = [2 + br * .4, 0, 0]; p.head = [6, 0, sl]; p.shL = [-46, 0, 96]; p.elL = [-26, 0, 104]; p.shR = [-46, 0, -96]; p.elR = [-26, 0, -104];
  }
  if (mode === 'kneel') { // 單膝蹲下，把孩子抱進來
    p.hpL = [-84, 0, 10]; p.knL = [84, 0, 0]; p.hpR = [6, 0, -6]; p.knR = [92, 0, 0]; p.ftR = [38, 0, 0];
    p.chest = [6 + br * 0.5, 0, 0]; p.head = [-6, sl * 3, dy || 11]; p.shL = [-74, 0, 12]; p.elL = [-26, 0, -56]; p.shR = [-62, 0, -12]; p.elR = [-34, 0, 60];
  }
  if (mode === 'peer') { // 單膝蹲下，低頭看地上的東西
    p.hpL = [-92, 0, 12]; p.knL = [92, 0, 0]; p.hpR = [2, 0, -7]; p.knR = [92, 0, 0]; p.ftR = [38, 0, 0];
    p.chest = [17 + br * 0.5, 0, 0]; p.head = [4 + br * 0.6, sl * 4, 5]; p.shL = [-52, 0, 10]; p.elL = [-34, 0, -14]; p.shR = [-46 + br * 2, 0, -8]; p.elR = [-14, 0, 6];
  }
  if (mode === 'wave') { const w = Math.sin(t * 7.5 + o); p.chest = [st - 2, 0, 3]; p.head = [-st * 0.85 - 6, sl * 4, -4]; const k = cane ? 1 : -1, a = [-6, 0, k * 136], b = [-8, 0, k * (6 + w * 24)]; if (cane) { p.shL = a; p.elL = b; } else { p.shR = a; p.elR = b; } }
  if (mode === 'phone') { p.shR = [-126 + br * 2, 0, -8]; p.elR = [-32, 0, 0]; p.head = [-16, sl * 14 - 6, 0]; p.chest[1] = sl * 12; } // 把手機舉高找訊號
  if (mode !== 'talk' && mode !== 'hug' && mood === 'worry') p.head[0] += toy && mode === 'crouch' ? 0 : 6;
  // 手上有東西的人
  if (cane) { const w = mode === 'walk' || mode === 'run'; { p.shR = [(mode === 'sit' ? -42 : -24) + (w ? -sn * 9 : 0), 0, -6]; p.elR = [mode === 'sit' ? -30 : -34, 0, 0]; } }
  if (phone && mode !== 'run' && mode !== 'crouch' && mode !== 'wave' && !still) { p.shR = [-34, 0, -2]; p.elR = [-84, 0, 26]; if (mode === 'idle' || mode === 'sit') { p.head[0] += 13; p.head[1] = -7 + sl * 3; } }
  if (toy && mode !== 'crouch' && mode !== 'run' && mode !== 'wave' && !still) { p.shR = [-30, 0, 2]; p.elR = [-78, 0, 42]; if (mode === 'idle') { p.shL = [-30, 0, -2]; p.elL = [-70, 0, -40]; } }
  // 手上的東西相對前臂的角度
  const fx = -(p.chest[0] + p.shR[0] + p.elR[0]);
  p.item = mode === 'phone' ? [-fx + 14, 180, 0] : cane ? [fx, 0, -p.shR[2] - p.elR[2]] : phone ? [mode === 'run' ? 180 : fx - 52, 0, -20] : toy ? [mode === 'crouch' ? 180 : fx, 0, -p.elR[2]] : [0, 0, 0];
  p.flap = [clamp(Math.min(p.hpL[0], p.hpR[0]), -90, 0) * (mode === 'walk' || mode === 'run' ? 0.7 : 0.97), 0, 0];
  return p;
}
// 推輪椅、抱東西：腳照原本的走，只換上半身
function holdPose(p, kind, id, t, o) {
  const st = model(id).s.stoop, br = Math.sin(t * 1.9 + o);
  if (kind === 'push') { p.chest = [st + 9, p.chest[1] * 0.2, 0]; p.head = [-st * 0.85 - 11, p.head[1] * 0.6, 0]; p.shL = [-44 + br, 0, 1]; p.elL = [-26, 0, 0]; p.shR = [-44 - br, 0, -1]; p.elR = [-26, 0, 0]; }
  else { const s = LOAD[id] === 'tin' ? 1 : 0; p.chest = [st - 3, p.chest[1] * 0.3, 0]; p.head = [-st * 0.85 + 1 - br, p.head[1], p.head[2]]; p.shL = [-36, 0, 5 - s * 4]; p.elL = [-56 - s * 12, 0, -16 - s * 18]; p.shR = [-36, 0, -5 + s * 4]; p.elR = [-56 - s * 12, 0, 16 + s * 18]; }
  return p;
}
function hipsY(m, p, mode) {
  if (mode === 'wheel') return 0.545;
  if (mode === 'lie') return 0.3;
  if (mode === 'prone') return m.s.rz + 0.05;
  if (mode === 'kneel' || mode === 'peer') return FOOT + m.sh + m.th * 0.16;
  if (mode === 'seat') return SEAT_Y;
  if (p.floor) return m.s.rz * 0.78 + 0.036;
  const f = (h, k) => m.th * Math.cos(h * D) + m.sh * Math.cos((h + k) * D);
  return FOOT + 0.005 + Math.max(f(p.hpL[0], p.knL[0]), f(p.hpR[0], p.knR[0])) + (p.y || 0);
}

/* ------------------------------------------------------------------ 3D 人偶 */
const SHARED = new WeakMap(); // 每個 THREE 一份共用材質與幾何
function shared(THREE) {
  let s = SHARED.get(THREE);
  if (s) return s;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), im = x.createImageData(128, 128);
  let q = 9; const r = () => ((q = Math.imul(q ^ (q >>> 13), 1274126177) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  for (let i = 0; i < im.data.length; i += 4) { const v = 238 + r() * 17; im.data[i] = im.data[i + 1] = v; im.data[i + 2] = v - 2; im.data[i + 3] = 255; }
  x.putImageData(im, 0, 0);
  x.strokeStyle = 'rgba(150,125,100,.13)'; x.lineWidth = 1; // 紙纖維
  for (let i = 0; i < 46; i++) { const a = r() * 128, b = r() * 128, d = r() * 6.28; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(d) * 9, b + Math.sin(d) * 9); x.stroke(); }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (g) => { // 摺痕磨白的細線，是紙模型的味道
    g.vertexShader = 'attribute vec3 fold; varying vec3 vFold;\n' + g.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFold = fold;');
    g.fragmentShader = 'varying vec3 vFold;\n' + g.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float fd = min(vFold.x, min(vFold.y, vFold.z)); float fw = fwidth(fd);
      float crease = (1.0 - smoothstep(0.0016, 0.0016 + fw * 1.2, fd)) * clamp(0.0045 / max(fw, 1e-5), 0.0, 1.0);
      diffuseColor.rgb = min(diffuseColor.rgb * (1.0 + crease * 0.22) + crease * 0.007, vec3(1.0));`);
  };
  mat.customProgramCacheKey = () => 'paper-actor';
  s = { map, mat, geo: {} };
  SHARED.set(THREE, s);
  return s;
}

// 臉不要一塊一塊的明暗，下巴尤其不能黑
const softNormal = (n) => { const v = [n[0] * 0.8, n[1] * (n[1] < 0 ? 0.22 : 0.6) + 0.1, n[2] + 0.12], l = Math.hypot(...v); return v.map((q) => q / l); };

function toGeometry(THREE, faces, faceSize = 0) {
  const P = [], N = [], C = [], U = [], E = [], col = new THREE.Color();
  for (const f of faces) {
    const [a, b, d] = f.p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n.forEach((q, i) => (n[i] = q / l));
    const sn = faceSize ? softNormal(n) : n;
    col.setRGB(f.c[0], f.c[1], f.c[2], THREE.SRGBColorSpace);
    const ax = n.map(Math.abs), k = ax[0] > ax[1] && ax[0] > ax[2] ? 0 : ax[1] > ax[2] ? 1 : 2;
    const fr = n[2] > 0.15;
    for (let i = 1; i < f.p.length - 1; i++) {
      const t = [f.p[0], f.p[i], f.p[i + 1]], L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1e-6;
      const x = L(t[0], t[1]), y = L(t[1], t[2]), z = L(t[2], t[0]), q = (x + y + z) / 2, A2 = 2 * Math.sqrt(Math.max(0, q * (q - x) * (q - y) * (q - z)));
      // 到三邊的距離（公尺）；內部對角線不算折線
      const h0 = A2 / y, h1 = f.fan ? 0 : i === f.p.length - 2 ? A2 / z : 0, h2 = f.fan ? 0 : i === 1 ? A2 / x : 0, big = 9;
      E.push(h0, h1 ? 0 : big, h2 ? 0 : big, 0, h1 || big, h2 ? 0 : big, 0, h1 ? 0 : big, h2 || big);
    }
    for (let i = 1; i < f.p.length - 1; i++) for (const q of [f.p[0], f.p[i], f.p[i + 1]]) {
      P.push(...q); N.push(...sn); C.push(col.r, col.g, col.b);
      if (faceSize) U.push(...(fr ? [q[0] / faceSize + 0.5, q[1] / faceSize] : [0.01, 0.99]));
      else U.push((k === 0 ? q[2] : q[0]) * 3.2, (k === 1 ? q[2] : q[1]) * 3.2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (!faceSize) { g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('fold', new THREE.Float32BufferAttribute(E, 3)); }
  return g;
}

export function createActor(THREE, id) {
  if (!SPEC[id]) throw new Error('沒有這個角色：' + id);
  const m = model(id), sh = shared(THREE);
  const geo = (sh.geo[id] ||= Object.fromEntries([...JOINTS.filter((j) => m.parts[j].length).map((j) => [j, toGeometry(THREE, m.parts[j])]),
    ['skin', toGeometry(THREE, m.parts.skin, HH * m.s.hs)], ['stool', toGeometry(THREE, m.stool)]]));
  const group = new THREE.Group(); group.name = 'actor:' + id; group.userData.actor = id;
  const mesh = (g, mat) => { const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; o.userData.actor = id; return o; };

  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  // 臉補一點光，也不接影子：帽簷與瀏海壓下來時還看得到表情
  const faceMat = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 });

  const J = {};
  for (const j of JOINTS) {
    J[j] = new THREE.Group(); J[j].name = j; J[j].position.set(...m.pos[j]); J[j].rotation.order = 'YXZ';
    (PARENT[j] ? J[PARENT[j]] : group).add(J[j]);
    if (geo[j]) J[j].add(mesh(geo[j], sh.mat));
  }
  const faceMesh = mesh(geo.skin, faceMat); faceMesh.receiveShadow = false; J.head.add(faceMesh);
  const held = SPEC[id].look && J.item.children[0];
  // 輪椅、抱的東西、被子：第一次用到才做，之後共用
  const kit = {}, G = (k, sk) => (sh.geo['~' + k + (sk ? id : '')] ||= toGeometry(THREE, prop(k, sk)));
  const need = (v) => {
    if (v === 'wheel' && !kit.wheel) { const g = kit.wheel = new THREE.Group(); g.add(mesh(G('chair'), sh.mat)); kit.rim = [-1, 1].map((k) => { const w = mesh(G('wheel'), sh.mat); w.position.set(k * 0.3, 0.295, -0.08); g.add(w); return w; }); group.add(g); }
    if (v === 'carry' && !kit.carry) { const k = LOAD[id] || 'box'; kit.carry = mesh(G(k), sh.mat); kit.carry.position.set(0, m.s.torso * (k === 'box' ? 0.36 : 0.42), m.s.rz + m.s.belly + { box: 0.2, pot: 0.17, tin: 0.13, dino: 0.14, baby: 0.14 }[k]); J.chest.add(kit.carry); }
    if (v === 'lamp' && !kit.lamp) { // 腿上或手上的水瓶燈
      const g = kit.lamp = new THREE.Group(), glow = new THREE.Mesh(sh.geo['~lampg'] ||= new THREE.CylinderGeometry(0.075, 0.085, 0.2, 10), new THREE.MeshBasicMaterial({ color: '#ffdf94' })), cap = mesh(sh.geo['~lampc'] ||= toGeometry(THREE, loft([[0.1, 0.05, 0.05], [0.15, 0.04, 0.04]], { n: 8 }).map((f) => ({ ...f, c: hex('#5f9e9b') }))), sh.mat), foot = mesh(sh.geo['~lampf'] ||= toGeometry(THREE, loft([[-0.16, 0.06, 0.06], [-0.1, 0.085, 0.085]], { n: 8 }).map((f) => ({ ...f, c: hex('#dd7d62') }))), sh.mat);
      g.add(glow, cap, foot); if (id === 'chen') { g.position.set(0, 0.76, 0.17); group.add(g); } else { g.position.set(0, m.s.torso * 0.42, m.s.rz + m.s.belly + 0.16); J.chest.add(g); }
    }
    if (v === 'lie' && !kit.lie) {
      const s = m.s, n = nap(id), tone = CAST[id]?.color || s.look?.top || '#8fb3c9', g = kit.lie = new THREE.Group(); group.add(g);
      kit.quilt = mesh(G('quilt', { len: 1.36, body: Math.min(1.2, s.leg + s.torso * 1.15), w: 0.268, c: light(tone, 0.42), lean: Math.abs(n.y) > 40 ? Math.sign(n.y) : 0, pat: n.pat, arm: n.arm, sleeve: SLEEVE[id] || s.look?.top || tone, skin: s.skin || '#f3c9a4' }), sh.mat); kit.quilt.position.z = -0.47;
      const pw = mesh(G('pillow', { c: '#fffaf0' }), sh.mat); pw.position.z = -0.7; g.add(kit.quilt, pw);
      if (n.toy) { const t = mesh(G(n.toy), sh.mat); t.position.set(-0.13, 0.4, -0.3); t.rotation.set(-1.15, 0.2, 0.3); t.scale.setScalar(0.85); g.add(t); }
      kit.z = [0, 1, 2].map(() => { const z = mesh(G('zzz'), sh.mat); z.castShadow = z.receiveShadow = false; z.rotation.x = -0.72; g.add(z); return z; });
    }
  };
  const stool = mesh(geo.stool, sh.mat); stool.visible = false; group.add(stool);

  let hold = null, going = false, vel = 0, lx = null, lz = null;
  let stride = 1, talking = false, mode = 'idle', mood = 'calm', useStool = true, dy = 0, ph = 0, drawn = '', hid = false, lit = false, tilt = null;
  const o = [...id].reduce((a, c) => a + c.charCodeAt(0), 0) % 7;
  let blinkAt = 1 + o * 0.6, blinkEnd = 0, clock = o * 0.37, flap = 0, open = false;
  const cur = pose(id, mode, 0, clock, mood, o);
  cur.hy = hipsY(m, cur);

  const face = () => {
    const nap = mode === 'lie' && !talking && mood !== 'surprise' && mood !== 'worry', shut = nap || (mode === 'kneel' && !talking) || clock < blinkEnd, key = mood + (shut ? 1 : 0) + (open ? 1 : 0);
    if (key === drawn) return;
    drawn = key; drawFace(ctx, 256, id, mood, shut, open, true); tex.needsUpdate = true;
  };
  // 目前該擺的姿勢：推、抱、坐輪椅時，走路和說話都不會把東西放掉
  const act = () => (!hold ? mode : hold === 'wheel' ? 'wheel' : going ? (mode === 'run' ? 'run' : 'walk') : 'idle');
  const want = () => { const v = act(), p = pose(id, v, ph, clock, mood, hold ? 0.5 : o, dy); if (hold && hold !== 'wheel') { holdPose(p, hold, id, clock, o); p.item = [0, 0, 0]; } if (tilt != null && v === 'hug') { p.head = [-4, 0, tilt]; p.chest = [6, 0, 0]; } if (hold && mode === 'talk') { p.head[0] += Math.sin(clock * 4.4) * 3; p.head[1] += Math.sin(clock * 2.3) * 5; } return p; };
  const apply = () => {
    for (const j of JOINTS) { const r = cur[j]; J[j].rotation.set((r[0] - (j === 'head' ? 6 : 0)) * D, r[1] * D, r[2] * D); }
    J.hips.position.y = cur.hy;
    const abed = mode === 'lie'; J.hips.position.z = abed ? m.s.torso + 0.03 + HH * m.s.hs * 0.5 - 0.7 : 0;
    if (abed !== hid) { hid = abed; for (const j of ['hpL', 'hpR', 'shL', 'shR']) J[j].visible = !abed; for (const j of ['hips', 'chest', 'flap']) for (const c of J[j]?.children || []) if (c.isMesh) c.visible = !abed; faceMat.emissiveIntensity = abed ? 0.46 : 0.2; faceMat.emissive.set(abed ? '#ffe0be' : '#ffffff'); }
    if (abed && kit.z) { kit.quilt.scale.y = 1 + Math.sin(clock * 1.9 + o) * 0.045; kit.z.forEach((z, i) => { const t = ((clock + o * 0.83) * 0.3 + i * 0.3) % 1, k = Math.sin(Math.min(1, t * 1.15) * Math.PI); z.visible = k > 0.03; z.scale.setScalar(k * (0.75 + t * 0.75)); z.position.set(0.2 + t * 0.2 + Math.sin(t * 7) * 0.03, 0.5 + t * 0.5, -0.86 - t * 0.12); }); }
    if (id === 'chen') { // 柺杖長度配合手的高度，永遠點在地上
      const s = m.s, T = s.torso, a = cur.chest[0] * D, b = a + cur.shR[0] * D, c = b + cur.elR[0] * D;
      const y = cur.hy + 0.03 + T * 0.8 * Math.cos(a) + m.pos.elR[1] * Math.cos(b) + m.pos.item[1] * Math.cos(c);
      J.item.visible = !hold && mode !== 'hug' && mode !== 'seat' && mode !== 'lie' && mode !== 'cover' && mode !== 'prone';
      J.item.scale.y = clamp(y / (T * 0.86 + s.leg - 0.28), 0.15, 1.2);
    }
  };
  const actor = {
    id, group, height: m.height,
    setMode(v, opt) { if (MODES.includes(v)) { if (HOLD[v]) hold = v; else if (!(hold && (v === 'walk' || v === 'run' || v === 'talk'))) hold = null; need(v); mode = v; useStool = opt?.stool !== false; dy = opt?.dy || 0; tilt = opt?.tilt ?? null; lit = !!opt?.lamp; if (lit) need('lamp'); } return actor; },
    // 推著一台空輪椅：輪椅掛在身前，跟著人走、輪子跟著轉
    setCart(v) {
      if (v && !kit.cart) { const g = kit.cart = new THREE.Group(); g.add(mesh(G('chair'), sh.mat)); kit.cartRim = [-1, 1].map((k) => { const w = mesh(G('wheel'), sh.mat); w.position.set(k * 0.3, 0.295, -0.08); g.add(w); return w; }); g.position.z = 0.8; group.add(g); }
      if (kit.cart) kit.cart.visible = !!v; return actor;
    },
    setMood(v) { if (['calm', 'worry', 'smile', 'surprise'].includes(v)) { mood = v; face(); } return actor; },
    setTalking(v) { talking = !!v; return actor; },   // 坐著、蹲著也能動嘴
    setStride(v) { stride = v; return actor; },        // 步頻配合移動速度，避免滑步
    snap() { going = false; vel = 0; lx = null; const t = want(); for (const j of JOINTS) cur[j] = t[j].slice(); cur.floor = t.floor; cur.hy = hipsY(m, t, act()); actor.update(0); return actor; }, // 換場時直接擺好姿勢
    get mode() { return mode; },
    update(dt) {
      dt = clamp(dt || 0, 0, 0.1); clock += dt;
      // 真的有在移動才算走：輪子跟著地面滾，推的人腳步跟上
      const gx = group.position.x, gz = group.position.z, far = lx === null ? 0 : Math.hypot(gx - lx, gz - lz), fw = lx === null ? 0 : (gx - lx) * Math.sin(group.rotation.y) + (gz - lz) * Math.cos(group.rotation.y); lx = gx; lz = gz;
      if (dt && far < 0.7) vel = lerp(vel, far / dt, 1 - Math.exp(-dt * 14)); else if (far >= 0.7) vel = 0;
      const walks = mode === 'walk' || mode === 'run'; going = walks && !HOLD[mode] ? true : vel > 0.3;
      if (hold === 'wheel' && far < 0.7) for (const w of kit.rim) w.rotation.x += fw / 0.29;
      if (kit.cart?.visible && far < 0.7) for (const w of kit.cartRim) w.rotation.x += fw / 0.29;
      if (hold && !going) ph = 0; else if (hold === 'push' || hold === 'carry') ph += dt * Math.max(0.5, vel / 1.85) * (8.6 + (1.6 - m.height) * 4); else if (mode === 'walk') ph += dt * stride * (id === 'chen' ? 7 : 8.6 + (1.6 - m.height) * 4);
      else if (mode === 'run') ph += dt * stride * (12.6 + (1.6 - m.height) * 4);
      else ph = 0;
      if (clock > blinkAt) { blinkEnd = clock + 0.12; blinkAt = clock + 2 + Math.random() * 3.6; }
      if (mode === 'talk' || talking) { if (clock > flap) { open = !open; flap = clock + (open ? 0.09 : 0.07) + Math.random() * 0.11; } } else open = mode === 'cover' || mode === 'prone';   // 避難姿勢：嘴巴微張
      face();
      const tar = want(), md = act(), hy = hipsY(m, tar, md);
      const step = md === 'walk' || md === 'run', k = 1 - Math.exp(-dt * (step ? 20 : 11));
      for (const j of JOINTS) for (let i = 0; i < 3; i++) cur[j][i] = lerp(cur[j][i], tar[j][i], k);
      cur.floor = tar.floor;
      // 站立、走路時腳一定踩在地上；坐下蹲下時高度平順過去
      cur.hy = step ? lerp(cur.hy, hipsY(m, { ...cur, y: tar.y }), 0.6) : lerp(cur.hy, hy, k);
      stool.visible = useStool && (mode === 'seat' || (mode === 'sit' && !tar.floor));
      if (stool.visible) stool.scale.y = mode === 'seat' ? (SEAT_Y - 0.08) / (m.sh + FOOT - 0.05) : 1;
      if (held) held.visible = mode === 'phone';
      if (kit.wheel) kit.wheel.visible = hold === 'wheel'; if (kit.carry) kit.carry.visible = hold === 'carry' && !lit; if (kit.lamp) kit.lamp.visible = lit; if (kit.lie) kit.lie.visible = mode === 'lie'; if (id === 'kai') J.item.visible = mode !== 'lie' && mode !== 'cover' && !hold; if (id === 'an') J.item.visible = mode !== 'lie' && mode !== 'cover' && !hold;
      apply();
    },
    dispose() { tex.dispose(); faceMat.dispose(); group.removeFromParent(); },
  };
  face(); apply();
  return actor;
}

/* ------------------------------------------------------------------ 半身立繪：把同一個紙模型細細畫到 2D 畫布 */
const PCF = [0, 0, 2, 1, -1, 2, -2, -1, 1, -2, 4, -1, 1, 4, -4, 1, -1, -4, 4, 4, -4, 4, 4, -4, -4, -4];
const AO = [-1, 0, 1, 0, 0, -1, 0, 1, -1.6, -1.6, 1.6, -1.6, 1.6, 1.6, -1.6, 1.6];
const BUST = {
  calm: {}, // 用各自平常的站姿
  worry: { shL: [-30, 0, 4], elL: [-104, 0, -40], head: [5, 8, -4] },
  smile: { shL: [-26, 0, 28], elL: [-108, 0, 16], head: [-3, 4, 5] },
  surprise: { shL: [-30, 0, 24], elL: [-112, 0, 4], shR: [-30, 0, -24], elR: [-112, 0, -4], chest: [-4, 0, 0], head: [-3, 2, 0] },
};
const SOFT = { willReadFrequently: true };   // 立繪留在主記憶體：混用顯示卡畫布，第一次讀像素會卡一兩秒

// 立繪要算一百萬個點，一口氣畫完畫面會停住。所以拆成小段：每 next() 一次畫一點，畫完回傳 true。
// 大塊暫存只有一份，中途被別張插隊就回傳 false，要重新開始
let JOB = 0;
export function* portraitSteps(canvas, id, mood = 'calm') {
  if (!SPEC[id]) id = 'qing';
  if (!BUST[mood]) mood = 'calm';
  const ctx = canvas.getContext('2d', SOFT), W = canvas.width, Hh = canvas.height;
  if (!W || !Hh) return true;
  const pic = yield* renderBust(id, mood, W, Hh);
  if (!pic) return false;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, Hh); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pic, 0, 0, W, Hh);
  return true;
}

// 立繪的大塊暫存（每張約 25 MB）重複用；每張重新要一份會逼出好幾次整理記憶體，畫面就停住
const POOL = {};
const buf = (name, Type, n, v) => { let b = POOL[name]; if (!b || b.length !== n) b = POOL[name] = new Type(n); if (v !== undefined) b.fill(v); return b; };
const sheet = (name, w, h) => { const c = POOL[name] ||= document.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const x = c.getContext('2d', SOFT); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); return x; };

// 小型軟體繪圖：z-buffer＋一盞柔光的影子，保證立繪和 3D 是同一個人
function* renderBust(id, mood, W, Hh) {
  const job = ++JOB;
  const m = model(id), p = pose(id, 'idle', 0, 0, mood, 0), B = BUST[mood];
  for (const j in B) if (!(j === 'shR' || j === 'elR') || !['kai', 'chen', 'an'].includes(id)) p[j] = B[j].slice();
  if (id === 'kai') p.head[0] = mood === 'calm' ? 3 : p.head[0];
  if (B.chest === undefined) p.chest = [m.s.stoop * 0.5, 0, 0];
  if (mood === 'calm') p.head = [p.head[0] * 0.4, 6, 2];
  if (id === 'chen' || id === 'an') p.item[0] = -(p.chest[0] + p.shR[0] + p.elR[0]);

  // 關節矩陣（3x3＋位移，順序 YXZ 與 3D 相同）
  const M = {};
  const mul = (A, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i * 3] * b[j] + A[i * 3 + 1] * b[3 + j] + A[i * 3 + 2] * b[6 + j]); return r; };
  const rot = ([x, y, z]) => {
    const [a, b, c] = [Math.cos(x * D), Math.cos(y * D), Math.cos(z * D)], [d, e, f] = [Math.sin(x * D), Math.sin(y * D), Math.sin(z * D)];
    return mul(mul([b, 0, e, 0, 1, 0, -e, 0, b], [1, 0, 0, 0, a, -d, 0, d, a]), [c, -f, 0, f, c, 0, 0, 0, 1]);
  };
  const app = (T, v) => [0, 1, 2].map((i) => T.r[i * 3] * v[0] + T.r[i * 3 + 1] * v[1] + T.r[i * 3 + 2] * v[2] + T.t[i]);
  const view = mul([1, 0, 0, 0, Math.cos(0.05), -Math.sin(0.05), 0, Math.sin(0.05), Math.cos(0.05)], [Math.cos(0.3), 0, Math.sin(0.3), 0, 1, 0, -Math.sin(0.3), 0, Math.cos(0.3)]);
  for (const j of JOINTS) {
    const par = PARENT[j] ? M[PARENT[j]] : { r: view, t: [0, 0, 0] };
    M[j] = { t: app(par, j === 'hips' ? [0, 0, 0] : m.pos[j]), r: mul(par.r, rot(p[j])) };
  }
  M.skin = M.head;

  const fx = sheet('face', 512, 512);
  drawFace(fx, 512, id, mood, false, false);
  yield; if (job !== JOB) return null;
  const FD = fx.getImageData(0, 0, 512, 512).data, FS = HH * m.s.hs;

  // 取景：頭頂到腰，頭完整且四周留空
  const chin = M.head.t[1], span = 0.62 * m.s.hs + Math.min(0.42 * (0.55 + 0.45 * m.s.hs), m.s.torso - 0.015);
  const SS = clamp(1100 / Math.max(W, Hh), 1, 2), w = Math.round(W * SS), h = Math.round(Hh * SS);
  const up = id === 'teacher' ? 0.15 : id === 'an' || id === 'bro' || id === 'kai' ? 0.05 : 0.02; // 髮髻、翹髮要完整露出
  const sc = Math.min(h / (span + up * m.s.hs), w / ((id === 'qing' ? 0.94 : 0.84) * m.s.hs));
  const topY = chin + (0.62 + up) * m.s.hs, cx0 = M.head.t[0] * 0.6 + (id === 'qing' ? -0.075 : 0);
  const oy = h - (topY - chin + (span - 0.62 * m.s.hs)) * sc; // 底邊貼齊，多的空間留在頭上
  const sx = (x) => w / 2 + (x - cx0) * sc, sy = (y) => oy + (topY - y) * sc;

  const tris = [];
  for (const j of [...JOINTS, 'skin']) {
    if (/^(hp|kn|ft)/.test(j)) continue;
    for (const f of m.parts[j]) {
      const v = f.p.map((q) => app(M[j], q));
      const a = v[0], b = v[1], d = v[2];
      let n = [(b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])];
      const l = Math.hypot(...n) || 1; n = n.map((q) => q / l);
      const ln = [f.p[0], f.p[1], f.p[2]];
      const lz = (ln[1][0] - ln[0][0]) * (ln[2][1] - ln[0][1]) - (ln[1][1] - ln[0][1]) * (ln[2][0] - ln[0][0]);
      if (n[2] < 0) n = n.map((q) => -q);
      if (j === 'skin') n = softNormal(n);
      for (let i = 1; i < v.length - 1; i++) tris.push({ v: [v[0], v[i], v[i + 1]], n, c: f.c, uv: j === 'skin' && lz > 0 ? [f.p[0], f.p[i], f.p[i + 1]] : null });
    }
  }
  yield; if (job !== JOB) return null;
  const LD = (() => { const v = [-0.46, 0.62, 0.64], l = Math.hypot(...v); return v.map((q) => q / l); })();
  // 光源視角座標
  const LU = (() => { const r = [LD[2], 0, -LD[0]], l = Math.hypot(...r); return r.map((q) => q / l); })();
  const LV = [LD[1] * LU[2] - LD[2] * LU[1], LD[2] * LU[0] - LD[0] * LU[2], LD[0] * LU[1] - LD[1] * LU[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const SM = 640, smK = SM / 1.9, sm = buf('sm', Float32Array, SM * SM, -9);
  const lp = (q) => [SM / 2 + dot(q, LU) * smK, SM / 2 + (dot(q, LV) - 0.35) * smK, dot(q, LD)];
  const raster = (A, Bb, C, ww, hh, cb) => {
    const x0 = Math.max(0, Math.floor(Math.min(A[0], Bb[0], C[0]))), x1 = Math.min(ww - 1, Math.ceil(Math.max(A[0], Bb[0], C[0])));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], Bb[1], C[1]))), y1 = Math.min(hh - 1, Math.ceil(Math.max(A[1], Bb[1], C[1])));
    const ar = (Bb[0] - A[0]) * (C[1] - A[1]) - (Bb[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(ar) < 1e-6) return;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = x + 0.5, v = y + 0.5;
      const b = ((u - A[0]) * (C[1] - A[1]) - (v - A[1]) * (C[0] - A[0])) / ar;
      const c = ((Bb[0] - A[0]) * (v - A[1]) - (Bb[1] - A[1]) * (u - A[0])) / ar;
      const a = 1 - b - c;
      if (a < -1e-4 || b < -1e-4 || c < -1e-4) continue;
      cb(y * ww + x, a, b, c, A[2] * a + Bb[2] * b + C[2] * c);
    }
  };
  let turn = 0;
  for (const t of tris) { raster(...t.v.map(lp), SM, SM, (i, a, b, c, z) => { if (z > sm[i]) sm[i] = z; }); if (++turn % 24 === 0) { yield; if (job !== JOB) return null; } }
  const zb = buf('zb', Float32Array, w * h, -9), own = buf('own', Int32Array, w * h, -1), tu = buf('tu', Float32Array, w * h * 2);
  for (let k = 0; k < tris.length; k++) {
    const t = tris[k];
    raster(...t.v.map((q) => [sx(q[0]), sy(q[1]), q[2]]), w, h, (i, a, b, c, z) => {
    if (z <= zb[i]) return;
    zb[i] = z; own[i] = k;
    if (t.uv) for (const e of [0, 1]) tu[i * 2 + e] = t.uv[0][e] * a + t.uv[1][e] * b + t.uv[2][e] * c;
    });
    if (k % 12 === 11) { yield; if (job !== JOB) return null; }
  }

  const cx = sheet('bust', w, h), cv = cx.canvas;
  if (!POOL.im || POOL.im.width !== w || POOL.im.height !== h) POOL.im = cx.createImageData(w, h);
  const im = POOL.im, out = im.data; out.fill(0);
  let q = 77; const rnd = () => ((q = Math.imul(q ^ (q >>> 13), 1274126177) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  const rr = Math.max(2, Math.round(sc * 0.012)), e1 = Math.max(1, Math.round(sc * 0.0022));
  for (let y = 0; y < h; y++) { if (y % 8 === 7) { yield; if (job !== JOB) return null; } for (let x = 0; x < w; x++) {
    const i = y * w + x, k = own[i];
    if (k < 0) continue;
    const t = tris[k], z = zb[i];
    let [r, g, b] = t.c;
    if (t.uv) {
      const fxx = clamp((tu[i * 2] / FS + 0.5) * 511, 0, 510.99), fy = clamp((1 - tu[i * 2 + 1] / FS) * 511, 0, 510.99);
      const ix = fxx | 0, iy = fy | 0, ax = fxx - ix, ay = fy - iy, o = (iy * 512 + ix) * 4;
      const s2 = (c) => lerp(lerp(FD[o + c], FD[o + 4 + c], ax), lerp(FD[o + 2048 + c], FD[o + 2052 + c], ax), ay) / 255;
      r = s2(0); g = s2(1); b = s2(2);
    }
    const px = (x + 0.5 - w / 2) / sc + cx0, py = topY - (y + 0.5 - oy) / sc, N = t.n;
    const l0 = SM / 2 + (px * LU[0] + py * LU[1] + z * LU[2]) * smK, l1 = SM / 2 + (px * LV[0] + py * LV[1] + z * LV[2] - 0.35) * smK, l2 = px * LD[0] + py * LD[1] + z * LD[2];
    const nl = N[0] * LD[0] + N[1] * LD[1] + N[2] * LD[2], lim = l2 + (t.uv ? 0.034 : 0.017) + (1 - Math.max(0, nl)) * 0.02;
    let lit = 0; // 柔邊影子
    for (let a = 0; a < 13; a++) {
      const u = l0 + PCF[a * 2] | 0, v = l1 + PCF[a * 2 + 1] | 0;
      if (u < 0 || v < 0 || u >= SM || v >= SM || sm[v * SM + u] < lim) lit++;
    }
    lit = lit / 13 * clamp(nl * 1.5 + 0.1, 0, 1);
    if (t.uv) lit = 0.3 + lit * 0.7;
    let occ = 0; // 紙片交疊處的暗角
    for (let a = 0; a < 8; a++) {
      const X = x + AO[a * 2] * rr | 0, Y = y + AO[a * 2 + 1] * rr | 0;
      if (X >= 0 && Y >= 0 && X < w && Y < h) { const dz = zb[Y * w + X] - z; if (dz > 0.012 && dz < 0.16) occ += 2; }
    }
    const sky = 0.5 + t.n[1] * 0.5;
    const am = (0.7 + sky * 0.08) * (1 - occ / 16 * 0.3), di = lit * (0.2 + 0.1 * nl);
    let R = am * 0.98 + di * 1.08, G = am * 0.955 + di, Bq = am * 0.99 + di * 0.86;
    // 剪紙邊緣：朝光的一側有一線白邊
    const e2 = i - e1 * w - e1;
    if (e2 >= 0 && x >= e1 && z - zb[e2] > 0.018) { R += 0.1; G += 0.1; Bq += 0.09; }
    if (!t.uv && e2 >= 0 && x >= e1 && own[e2] >= 0) { // 磨白的摺痕
      const o = tris[own[e2]];
      if (Math.abs(z - zb[e2]) < 0.012 && o.n[0] * N[0] + o.n[1] * N[1] + o.n[2] * N[2] < 0.988) { R += 0.075; G += 0.072; Bq += 0.062; }
    }
    const gr = (rnd() - 0.5) * 0.028;
    out[i * 4] = clamp(r * R + gr, 0, 1) * 255; out[i * 4 + 1] = clamp(g * G + gr, 0, 1) * 255; out[i * 4 + 2] = clamp(b * Bq + gr, 0, 1) * 255; out[i * 4 + 3] = 255;
  } }
  yield; if (job !== JOB) return null;
  cx.putImageData(im, 0, 0);
  const fin = document.createElement('canvas'); fin.width = W; fin.height = Hh;
  const f2 = fin.getContext('2d', SOFT); f2.imageSmoothingEnabled = true; f2.imageSmoothingQuality = 'high'; f2.drawImage(cv, 0, 0, W, Hh);
  return fin;
}
