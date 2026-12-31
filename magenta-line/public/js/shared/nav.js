// A* over the map grid, with clearance so wide vehicles do not try to squeeze through doors.
import { G, S } from './map.js';

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1], DC = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];

export class Nav {
  constructor(map) {
    this.map = map;
    const n = map.w * map.h;
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Uint32Array(n); this.done = new Uint32Array(n);
    this.stamp = 0; this.heap = new Int32Array(n * 4); this.key = new Float32Array(n * 4); this.size = 0;
    this.clear = { 1: new Uint8Array(n), 2: new Uint8Array(n), 3: new Uint8Array(n) };
    this.dirty = true;
  }
  /** Walkability per mode: 0 feet, 1 wheels, 2 tracks, 3 hover. */
  open(k, mode) {
    const s = this.map.solid[k];
    if (mode === 2) { if (s === S.FULL) return false; } else if (s !== S.FREE) return false;
    return !((mode === 1 || mode === 2) && this.map.ground[k] === G.DEEP);
  }
  /** Distance to the nearest blocked cell, capped, for each vehicle mode. */
  refresh() {
    const { w, h } = this.map;
    for (const mode of [1, 2, 3]) {
      const c = this.clear[mode];
      for (let k = 0; k < c.length; k++) c[k] = this.open(k, mode) ? 9 : 0;
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; c[k] = Math.min(c[k], c[k - 1] + 1, c[k - w] + 1, c[k - w - 1] + 1, c[k - w + 1] + 1); }
      for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const k = y * w + x; c[k] = Math.min(c[k], c[k + 1] + 1, c[k + w] + 1, c[k + w + 1] + 1, c[k + w - 1] + 1); }
    }
    this.dirty = false;
  }
  push(k, f) {
    let i = this.size++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.key[p] <= f) break; this.heap[i] = this.heap[p]; this.key[i] = this.key[p]; i = p; }
    this.heap[i] = k; this.key[i] = f;
  }
  pop() {
    const top = this.heap[0], k = this.heap[--this.size], f = this.key[this.size];
    let i = 0;
    for (;;) { let c = i * 2 + 1; if (c >= this.size) break; if (c + 1 < this.size && this.key[c + 1] < this.key[c]) c++; if (this.key[c] >= f) break; this.heap[i] = this.heap[c]; this.key[i] = this.key[c]; i = c; }
    this.heap[i] = k; this.key[i] = f;
    return top;
  }
  nearestOpen(x, y, mode, need) {
    const { w, h } = this.map, cx = Math.floor(x), cy = Math.floor(y);
    for (let r = 0; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const X = cx + i, Y = cy + j; if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue;
      const k = Y * w + X;
      if (mode ? this.clear[mode][k] >= need : this.open(k, 0)) return k;
    }
    return -1;
  }
  /** Returns a smoothed list of {x,y}, or null. need = clearance for vehicles. */
  find(x0, y0, x1, y1, mode = 0, need = 2) {
    if (this.dirty) this.refresh();
    const { w, h, ground } = this.map, clear = mode ? this.clear[mode] : null;
    const a = this.nearestOpen(x0, y0, mode, need), b = this.nearestOpen(x1, y1, mode, need);
    if (a < 0 || b < 0) return null;
    const st = ++this.stamp, bx = b % w, by = (b / w) | 0;
    const H = (k) => { const dx = Math.abs((k % w) - bx), dy = Math.abs(((k / w) | 0) - by); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
    this.size = 0; this.g[a] = 0; this.from[a] = -1; this.seen[a] = st; this.push(a, H(a));
    let best = a, bestH = H(a), found = false;
    for (let n = 0; this.size && n < 16000; n++) {
      const k = this.pop();
      if (this.done[k] === st) continue;
      this.done[k] = st;
      if (k === b) { found = true; break; }
      const hh = H(k); if (hh < bestH) { bestH = hh; best = k; }
      const x = k % w, y = (k / w) | 0;
      for (let d = 0; d < 8; d++) {
        const X = x + DX[d], Y = y + DY[d]; if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue;
        const q = Y * w + X; if (this.done[q] === st) continue;
        let c = DC[d];
        if (clear) { if (clear[q] < need) continue; if (clear[q] < need + 1) c *= 1.5; if (mode === 2 && this.map.solid[q]) c *= 1.6; }
        else {
          if (!this.open(q, 0)) continue;
          if (d > 3 && (!this.open(y * w + X, 0) || !this.open(Y * w + x, 0))) continue;
          const g = ground[q]; if (g === G.DEEP) c *= 4; else if (g === G.SHALLOW) c *= 1.5;
        }
        const ng = this.g[k] + c;
        if (this.seen[q] !== st || ng < this.g[q]) { this.seen[q] = st; this.g[q] = ng; this.from[q] = k; this.push(q, ng + H(q) * 1.05); }
      }
    }
    const end = found ? b : best;
    if (end === a && !found) return null;
    const cells = []; for (let k = end; k >= 0; k = this.from[k]) cells.push(k);
    cells.reverse();
    const pts = cells.map((k) => ({ x: (k % w) + 0.5, y: ((k / w) | 0) + 0.5 }));
    // Pull the string tight.
    const out = []; let i = 0;
    while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 14); while (j > i + 1 && !this.walkLine(pts[i], pts[j], mode, need)) j--; out.push(pts[j]); i = j; }
    if (found && mode === 0 && this.walkLine(out.at(-1) || pts[0], { x: x1, y: y1 }, 0, 1)) out.push({ x: x1, y: y1 });
    out.partial = !found;
    return out.length ? out : [{ x: x1, y: y1 }];
  }
  walkLine(a, b, mode, need) {
    const { w } = this.map, dx = b.x - a.x, dy = b.y - a.y, n = Math.ceil(Math.hypot(dx, dy) * 2.5) || 1, l = Math.hypot(dx, dy) || 1, ox = (-dy / l) * 0.4, oy = (dx / l) * 0.4;
    let water = false;
    for (let s = 0; s <= n; s++) {
      const x = a.x + (dx * s) / n, y = a.y + (dy * s) / n;
      if (mode) { if (this.clear[mode][(y | 0) * w + (x | 0)] < need) return false; }
      else {
        const p = ((y + oy) | 0) * w + ((x + ox) | 0), q = ((y - oy) | 0) * w + ((x - ox) | 0);
        if (!this.open(p, 0) || !this.open(q, 0)) return false;
        const deep = this.map.ground[p] === G.DEEP; if (s && deep !== water) return false; water = deep;
      }
    }
    return true;
  }
}
