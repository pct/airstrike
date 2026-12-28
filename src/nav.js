// 走位：0.5 格為主的 A* 尋路（窄的地方用 0.25），加上拉直路徑。只看 scene.walk，不碰 three。
const SQ = Math.SQRT2;

export function createNav(scene, step = 0.5) {
  const { w, d } = scene.size, x0 = -w / 2, z0 = -d / 2 - 0.5;
  const W = Math.ceil(w / step) + 1, H = Math.ceil((d + 1) / step) + 1, N = W * H;
  const X = (i) => x0 + (i % W) * step, Z = (i) => z0 + ((i / W) | 0) * step;
  const ok = new Uint8Array(N), comp = new Int32Array(N).fill(-1);
  for (let i = 0; i < N; i++) ok[i] = scene.walk(X(i), Z(i)) ? 1 : 0;

  // 直線能不能走；people 是要繞開的人 [{x,z,r}]
  function clear(ax, az, bx, bz, people) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 0.1));
    for (let k = 1; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      if (!scene.walk(x, z)) return false;
      if (people) for (const p of people) if (Math.hypot(x - p.x, z - p.z) < p.r && Math.hypot(ax - p.x, az - p.z) >= p.r) return false;
    }
    return true;
  }
  const DIR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function each(i, fn) {
    const cx = i % W, cz = (i / W) | 0;
    for (const [dx, dz] of DIR) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx;
      if (!ok[j]) continue;
      if (dx && dz && (!ok[cz * W + nx] || !ok[nz * W + cx])) continue;
      if (!scene.walk((X(i) + X(j)) / 2, (Z(i) + Z(j)) / 2)) continue;
      fn(j, dx && dz ? SQ : 1);
    }
  }
  let parts = 0;
  for (let i = 0; i < N; i++) {
    if (!ok[i] || comp[i] >= 0) continue;
    const q = [i]; comp[i] = parts;
    while (q.length) each(q.pop(), (j) => { if (comp[j] < 0) { comp[j] = parts; q.push(j); } });
    parts++;
  }

  // 離 (x,z) 最近的可走格；see 為真時要求直線走得到
  function cell(x, z, c = -1, see = false) {
    let best = -1, bd = 1e9;
    const R = see ? Math.ceil(1.2 / step) : 1e9;
    const cx = Math.round((x - x0) / step), cz = Math.round((z - z0) / step);
    const a = Math.max(0, cz - R), b = Math.min(H - 1, cz + R), l = Math.max(0, cx - R), r = Math.min(W - 1, cx + R);
    for (let k = a; k <= b; k++) for (let m = l; m <= r; m++) {
      const i = k * W + m;
      if (!ok[i] || (c >= 0 && comp[i] !== c)) continue;
      const e = (X(i) - x) ** 2 + (Z(i) - z) ** 2;
      if (e < bd && (!see || clear(x, z, X(i), Z(i)))) { bd = e; best = i; }
    }
    return best;
  }
  const at = (x, z) => { let i = cell(x, z, -1, true); return i < 0 ? cell(x, z) : i; };

  // 從 a 出發能到的、離 b 最近的點
  function reach(ax, az, bx, bz) {
    const c = comp[at(ax, az)];
    if (scene.walk(bx, bz) && comp[at(bx, bz)] === c) return { x: bx, z: bz };
    const i = cell(bx, bz, c);
    return i < 0 ? { x: ax, z: az } : { x: X(i), z: Z(i) };
  }

  const G = new Float32Array(N), F = new Float32Array(N), from = new Int32Array(N), mark = new Uint32Array(N);
  let stamp = 0;
  function path(ax, az, bx, bz, people = []) {
    const goal = reach(ax, az, bx, bz);
    if (clear(ax, az, goal.x, goal.z, people)) return [goal];
    const s = at(ax, az), t = at(goal.x, goal.z);
    if (s < 0 || t < 0) return [];
    stamp++;
    const h = (i) => Math.hypot(X(i) - X(t), Z(i) - Z(t)) / step;
    const heap = [s];
    G[s] = 0; F[s] = h(s); from[s] = -1; mark[s] = stamp;
    const up = (k) => { const v = heap[k]; while (k) { const p = (k - 1) >> 1; if (F[heap[p]] <= F[v]) break; heap[k] = heap[p]; k = p; } heap[k] = v; };
    const pop = () => {
      const top = heap[0], v = heap.pop();
      if (heap.length) { let k = 0; for (;;) { let c = k * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && F[heap[c + 1]] < F[heap[c]]) c++; if (F[heap[c]] >= F[v]) break; heap[k] = heap[c]; k = c; } heap[k] = v; }
      return top;
    };
    const soft = (i) => { let c = 0; for (const p of people) { const e = Math.hypot(X(i) - p.x, Z(i) - p.z); if (e < p.r + 0.3) c += (p.r + 0.3 - e) * 8; } return c; };
    let found = false;
    while (heap.length) {
      const i = pop();
      if (i === t) { found = true; break; }
      each(i, (j, c) => {
        const g = G[i] + c + soft(j);
        if (mark[j] === stamp && g >= G[j] - 1e-4) return;
        mark[j] = stamp; G[j] = g; F[j] = g + h(j); from[j] = i; heap.push(j); up(heap.length - 1);
      });
    }
    if (!found) return [];
    const raw = [];
    for (let i = t; i >= 0; i = from[i]) raw.push({ x: X(i), z: Z(i) });
    raw.reverse(); raw.push(goal);
    // 拉直：從目前點看得到最遠的點就直接走過去
    const out = [];
    let cur = { x: ax, z: az }, k = 0;
    while (k < raw.length) {
      let n = raw.length - 1;
      while (n > k && !clear(cur.x, cur.z, raw[n].x, raw[n].z, people)) n--;
      out.push(raw[n]); cur = raw[n]; k = n + 1;
    }
    return out;
  }
  return { path, reach, clear, parts, same: (ax, az, bx, bz) => comp[at(ax, az)] === comp[at(bx, bz)] };
}
