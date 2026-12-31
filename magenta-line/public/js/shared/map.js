// The battlefield grid and the tools that build it. One cell is one world unit.
import { RNG, makeNoise, clamp, hyp } from './util.js';

export const G = { GRASS: 0, SAND: 1, ROAD: 2, CONCRETE: 3, DIRT: 4, SHALLOW: 5, DEEP: 6, BRIDGE: 7, SNOW: 8, ICE: 9, FLOOR: 10, BOARDS: 11, ROCK: 12 };
// Solid codes: LOW gives cover and stops feet and wheels, FULL also stops bullets, TREE is a trunk.
export const S = { FREE: 0, LOW: 1, FULL: 2, TREE: 3 };

/* Props: one entry per object. hp 0 means indestructible. */
export const PROPS = {
  wall: { hp: 170, solid: 2 }, window: { hp: 60, solid: 1 }, sandbag: { hp: 130, solid: 1 }, crate: { hp: 90, solid: 1 },
  barrel: { hp: 25, solid: 1 }, palm: { hp: 60, solid: 3 }, pine: { hp: 60, solid: 3 }, cactus: { hp: 40, solid: 3 },
  rock: { hp: 0, solid: 2 }, wreck: { hp: 260, solid: 1, w: 4, h: 2 }, fence: { hp: 35, solid: 1 }, lamp: { hp: 50, solid: 3 },
  bush: { hp: 0, solid: 0 }, arcade: { hp: 80, solid: 1 }, shelf: { hp: 90, solid: 1 }, umbrella: { hp: 30, solid: 3 },
};
export const PROP_IDS = Object.keys(PROPS);

export class GameMap {
  constructor({ id, name, w, h, theme, seed, sym = false, base = G.GRASS }) {
    Object.assign(this, { id, name, w, h, theme, seed, sym });
    this.rng = new RNG(seed);
    this.noise = makeNoise(seed);
    this.ground = new Uint8Array(w * h).fill(base);
    this.solid = new Uint8Array(w * h);
    this.prop = new Int16Array(w * h).fill(-1);
    this.mesa = new Uint8Array(w * h);
    this.keep = new Uint8Array(w * h);
    this.crater = new Uint8Array(w * h);
    this.props = []; this.buildings = []; this.pads = []; this.towers = []; this.bases = []; this.tapes = [];
    this.sectors = []; this.decor = []; this.roads = [];
    for (let i = 0; i < w; i++) for (const y of [0, h - 1]) this.solid[y * w + i] = S.FULL;
    for (let i = 0; i < h; i++) for (const x of [0, w - 1]) this.solid[i * w + x] = S.FULL;
  }
  idx(x, y) { return (y | 0) * this.w + (x | 0); }
  inside(x, y) { return x >= 1 && y >= 1 && x < this.w - 1 && y < this.h - 1; }

  /* ---- building tools; with sym on, each call is repeated rotated 180 degrees ---- */
  twice(x, y, fn) { fn(x, y, false); if (this.sym) fn(this.w - x, this.h - y, true); }

  /** Paint a wobbly disc of ground. */
  blob(x, y, r, g, { wobble = 0.25, ry = r, mesa = 0, solid } = {}) {
    this.twice(x, y, (cx, cy, flip) => {
      const R = Math.max(r, ry) * (1 + wobble) + 1;
      for (let j = Math.floor(cy - R); j <= cy + R; j++) for (let i = Math.floor(cx - R); i <= cx + R; i++) {
        if (!this.inside(i, j)) continue;
        const nx = flip ? this.w - 1 - i : i, ny = flip ? this.h - 1 - j : j;
        const n = this.noise(nx * 0.16, ny * 0.16) * 0.7 + this.noise(nx * 0.4 + 40, ny * 0.4) * 0.3;
        const d = hyp((i + 0.5 - cx) / r, (j + 0.5 - cy) / ry);
        if (d > 1 + (n - 0.5) * 2 * wobble) continue;
        const k = j * this.w + i;
        if (mesa) { if (this.keep[k]) continue; this.clearCell(k); this.mesa[k] = Math.max(this.mesa[k], mesa); this.solid[k] = S.FULL; this.ground[k] = G.ROCK; continue; }
        if (g != null) this.ground[k] = g;
        if (solid != null) this.solid[k] = solid;
      }
    });
  }
  rect(x, y, w, h, g) {
    this.twice(x + w / 2, y + h / 2, (cx, cy) => {
      for (let j = Math.round(cy - h / 2); j < Math.round(cy + h / 2); j++) for (let i = Math.round(cx - w / 2); i < Math.round(cx + w / 2); i++) if (this.inside(i, j)) this.ground[j * this.w + i] = g;
    });
  }
  /** Lay a road along points. Over water it becomes a bridge; anything in the way is cleared. */
  road(pts, width = 5, g = G.ROAD, bridge = G.BRIDGE) {
    const runs = this.sym ? [pts, pts.map(([x, y]) => [this.w - x, this.h - y])] : [pts];
    if (g === G.ROAD) for (const run of runs) this.roads.push({ pts: run, width });
    for (const run of runs) for (let s = 0; s < run.length - 1; s++) {
      const [ax, ay] = run[s], [bx, by] = run[s + 1], L = Math.max(0.01, hyp(bx - ax, by - ay));
      for (let j = Math.floor(Math.min(ay, by) - width); j <= Math.max(ay, by) + width; j++) for (let i = Math.floor(Math.min(ax, bx) - width); i <= Math.max(ax, bx) + width; i++) {
        if (!this.inside(i, j)) continue;
        const px = i + 0.5 - ax, py = j + 0.5 - ay, t = clamp((px * (bx - ax) + py * (by - ay)) / (L * L), 0, 1);
        const d = hyp(px - (bx - ax) * t, py - (by - ay) * t);
        const k = j * this.w + i;
        if (d <= width / 2) {
          const wet = this.ground[k] === G.DEEP || this.ground[k] === G.SHALLOW || this.ground[k] === G.BRIDGE;
          this.ground[k] = wet ? bridge : g;
          this.clearCell(k); this.mesa[k] = 0; this.solid[k] = S.FREE; this.keep[k] = 1;
        } else if (d <= width / 2 + 1.2) this.keep[k] ||= 2;
      }
    }
  }
  reserve(x, y, r) {
    this.twice(x, y, (cx, cy) => {
      for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) {
        if (this.inside(i, j) && hyp(i + 0.5 - cx, j + 0.5 - cy) <= r) { const k = j * this.w + i; this.keep[k] = 1; this.clearCell(k); if (this.mesa[k]) { this.mesa[k] = 0; this.ground[k] = G.DIRT; } this.solid[k] = S.FREE; }
      }
    });
  }
  clearCell(k) {
    const p = this.prop[k];
    if (p >= 0) this.removeProp(p, true);
  }
  /** Take a prop off the grid. Returns false if it was already gone. */
  removeProp(id) {
    const p = this.props[id];
    if (!p || p.gone) return false;
    p.gone = true;
    for (const k of p.cells) { this.prop[k] = -1; this.solid[k] = S.FREE; }
    return true;
  }
  put(type, x, y, { rot = 0, v = 0, force = false, hp } = {}) {
    const d = PROPS[type], turned = Math.abs(Math.round(rot / (Math.PI / 2))) % 2 === 1;
    const w = turned ? d.h || 1 : d.w || 1, h = turned ? d.w || 1 : d.h || 1;
    const x0 = Math.floor(x), y0 = Math.floor(y), cells = [];
    for (let j = y0; j < y0 + h; j++) for (let i = x0; i < x0 + w; i++) {
      if (!this.inside(i, j)) return -1;
      const k = j * this.w + i;
      if (this.solid[k] || (!force && this.keep[k]) || this.prop[k] >= 0) return -1;
      if (!force && (this.ground[k] === G.DEEP || this.ground[k] === G.SHALLOW)) return -1;
      cells.push(k);
    }
    const id = this.props.length;
    this.props.push({ id, t: type, x: x0 + w / 2, y: y0 + h / 2, rot, v, hp: hp ?? d.hp, cells: d.solid ? cells : [], gone: false });
    if (d.solid) for (const k of cells) { this.solid[k] = d.solid; this.prop[k] = id; }
    return id;
  }
  /** Same as put, mirrored too. */
  place(type, x, y, o = {}) { this.twice(x + 0.5, y + 0.5, (cx, cy, flip) => { const p = PROPS[type]; const turned = Math.abs(Math.round((o.rot || 0) / (Math.PI / 2))) % 2 === 1; const w = turned ? p.h || 1 : p.w || 1, h = turned ? p.w || 1 : p.h || 1; this.put(type, flip ? cx - 0.5 - (w - 1) : cx - 0.5, flip ? cy - 0.5 - (h - 1) : cy - 0.5, { ...o, rot: (o.rot || 0) + (flip ? Math.PI : 0) }); }); }
  line(type, x0, y0, x1, y1, o = {}) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) this.place(type, Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1)), { ...o, rot: Math.abs(x1 - x0) >= Math.abs(y1 - y0) ? 0 : Math.PI / 2 });
  }
  /** Horseshoe of sandbags opening away from angle a. */
  nest(x, y, a, r = 3) { for (let t = -1.15; t <= 1.15; t += 0.3) this.place('sandbag', Math.floor(x + Math.cos(a + t) * r), Math.floor(y + Math.sin(a + t) * r), { force: true, rot: Math.round((a + t) / (Math.PI / 2)) * (Math.PI / 2) + Math.PI / 2 }); }
  scatter(type, count, { x = this.w / 2, y = this.h / 2, r = 999, on, v = 3, gap = 0 } = {}) {
    let left = count, tries = count * 14;
    while (left > 0 && tries-- > 0) {
      const a = this.rng.next() * 6.283, d = Math.sqrt(this.rng.next()) * Math.min(r, this.w);
      const px = r > 500 ? this.rng.range(2, this.w - 2) : x + Math.cos(a) * d, py = r > 500 ? this.rng.range(2, this.h - 2) : y + Math.sin(a) * d;
      if (!this.inside(px, py)) continue;
      const k = this.idx(px, py);
      if (on && !on.includes(this.ground[k])) continue;
      if (this.solid[k] || this.keep[k]) continue;
      if (gap && this.near(px, py, gap)) continue;
      this.place(type, Math.floor(px), Math.floor(py), { rot: type === 'wreck' ? this.rng.int(0, 1) * (Math.PI / 2) : this.rng.next() * 6.283, v: this.rng.int(0, v) });
      left--;
    }
  }
  near(x, y, g) { for (let j = -g; j <= g; j++) for (let i = -g; i <= g; i++) if (this.inside(x + i, y + j) && this.solid[this.idx(x + i, y + j)]) return true; return false; }
  /** A building you can walk into, or with solid:true a block nobody enters. doors lists sides: n e s w. */
  building(x, y, w, h, { style = 0, doors = 'ns', solid = false, tall = 3, inside = null, sign = '' } = {}) {
    this.twice(x + w / 2, y + h / 2, (cx, cy, flip) => {
      const bx = Math.round(cx - w / 2), by = Math.round(cy - h / 2), swap = { n: 's', s: 'n', e: 'w', w: 'e' };
      const ds = flip ? [...doors].map((d) => swap[d]) : [...doors];
      const b = { x: bx, y: by, w, h, style, solid, tall, sign, walls: [], flip };
      for (let j = by; j < by + h; j++) for (let i = bx; i < bx + w; i++) if (this.inside(i, j)) { const k = j * this.w + i; this.clearCell(k); this.mesa[k] = 0; this.solid[k] = solid ? S.FULL : S.FREE; this.ground[k] = solid ? G.CONCRETE : G.FLOOR; this.keep[k] = 1; }
      this.buildings.push(b);
      if (solid) return;
      const mx = bx + (w >> 1), my = by + (h >> 1);
      const gap = (i, j) => ds.some((d) => (d === 'n' && j === by && Math.abs(i + 0.5 - mx) < 1.6) || (d === 's' && j === by + h - 1 && Math.abs(i + 0.5 - mx) < 1.6) || (d === 'w' && i === bx && Math.abs(j + 0.5 - my) < 1.6) || (d === 'e' && i === bx + w - 1 && Math.abs(j + 0.5 - my) < 1.6));
      for (let j = by; j < by + h; j++) for (let i = bx; i < bx + w; i++) {
        const ex = i === bx || i === bx + w - 1, ey = j === by || j === by + h - 1;
        if (!ex && !ey) continue;
        if (gap(i, j)) continue;
        const n = ex ? j - by : i - bx, win = !(ex && ey) && n % 4 === 2;
        const id = this.put(win ? 'window' : 'wall', i, j, { force: true, v: style, rot: ex && !ey ? Math.PI / 2 : 0 });
        if (id >= 0) b.walls.push(id);
      }
      if (inside) for (const [t, dx, dy] of inside) this.put(t, flip ? bx + w - 1 - dx : bx + dx, flip ? by + h - 1 - dy : by + dy, { force: true, v: style });
    });
  }
  pad(type, x, y, team = -1, ang = 0) { this.twice(x, y, (cx, cy, flip) => { this.pads.push({ type, x: cx, y: cy, team: team < 0 ? -1 : flip ? 1 - team : team, ang: ang + (flip ? Math.PI : 0) }); }); }
  tower(name, x, y) { this.towers.push({ name, x, y, r: 7 }); }
  baseA(x, y, r = 9) { this.reserve(x, y, r); this.bases = [{ x, y, r }, { x: this.w - x, y: this.h - y, r }]; }

  /* ---- queries used every tick ---- */
  isWater(k) { return this.ground[k] === G.DEEP; }
  at(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? S.FULL : this.solid[(y | 0) * this.w + (x | 0)]; }
  groundAt(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? G.ROCK : this.ground[(y | 0) * this.w + (x | 0)]; }

  /** Push a circle out of blocked cells. mode: 0 feet, 1 wheels, 2 tracks (crushes low props), 3 hover, 4 jet or air (map edge only). */
  collide(o, r, mode) {
    let hit = 0;
    const W = this.w, H = this.h;
    if (o.x < 1 + r) { o.x = 1 + r; hit = 1; } else if (o.x > W - 1 - r) { o.x = W - 1 - r; hit = 1; }
    if (o.y < 1 + r) { o.y = 1 + r; hit = 1; } else if (o.y > H - 1 - r) { o.y = H - 1 - r; hit = 1; }
    if (mode === 4) return hit;
    for (let pass = 0; pass < 2; pass++) {
      const x0 = Math.floor(o.x - r), x1 = Math.floor(o.x + r), y0 = Math.floor(o.y - r), y1 = Math.floor(o.y + r);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const k = j * W + i, s = this.solid[k], g = this.ground[k];
        let blocked = s !== 0;
        if (mode === 2 && (s === S.LOW || s === S.TREE)) blocked = false;
        if ((mode === 1 || mode === 2) && g === G.DEEP) blocked = true;
        if (!blocked) continue;
        const nx = clamp(o.x, i, i + 1), ny = clamp(o.y, j, j + 1), dx = o.x - nx, dy = o.y - ny, d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        hit = 1;
        if (d2 > 1e-6) { const d = Math.sqrt(d2); o.x = nx + (dx / d) * r; o.y = ny + (dy / d) * r; }
        else {
          const l = o.x - i, rr = i + 1 - o.x, t = o.y - j, b = j + 1 - o.y, m = Math.min(l, rr, t, b);
          if (m === l) o.x = i - r; else if (m === rr) o.x = i + 1 + r; else if (m === t) o.y = j - r; else o.y = j + 1 + r;
        }
      }
    }
    return hit;
  }
  /** First FULL cell along a segment: returns 0..1, or 1 when clear. */
  ray(x0, y0, x1, y1) {
    let i = Math.floor(x0), j = Math.floor(y0);
    const dx = x1 - x0, dy = y1 - y0, sx = Math.sign(dx), sy = Math.sign(dy), W = this.w, H = this.h;
    const tdx = dx ? Math.abs(1 / dx) : 1e9, tdy = dy ? Math.abs(1 / dy) : 1e9;
    let tx = dx ? (sx > 0 ? i + 1 - x0 : x0 - i) * tdx : 1e9, ty = dy ? (sy > 0 ? j + 1 - y0 : y0 - j) * tdy : 1e9, t = 0;
    for (let n = 0; n < 400; n++) {
      if (i < 0 || j < 0 || i >= W || j >= H || this.solid[j * W + i] === S.FULL) return t;
      if (tx < ty) { t = tx; tx += tdx; i += sx; } else { t = ty; ty += tdy; j += sy; }
      if (t >= 1) return 1;
    }
    return 1;
  }
  /** Line of sight for eyes: walls stop it, a few trees in a row stop it too. */
  sees(x0, y0, x1, y1) {
    if (this.ray(x0, y0, x1, y1) < 1) return false;
    const n = Math.ceil(hyp(x1 - x0, y1 - y0)); let trees = 0;
    for (let s = 1; s < n; s++) if (this.solid[this.idx(x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n)] === S.TREE && ++trees > 3) return false;
    return true;
  }
  /** Is there something waist-high right in front of (x,y), looking towards (fx,fy)? */
  cover(x, y, fx, fy) {
    const d = hyp(fx - x, fy - y); if (d < 1.6) return false;
    const s = this.at(x + ((fx - x) / d) * 1.05, y + ((fy - y) / d) * 1.05);
    return s === S.LOW || s === S.TREE;
  }
  /** An explosion opens a hole in soft ground. Returns rock cells it broke through. */
  dig(x, y, r) {
    const broke = [], R = Math.ceil(r);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      if (hyp(i, j) > r || !this.inside(x + i, y + j)) continue;
      const k = this.idx(x + i, y + j), g = this.ground[k];
      if (this.mesa[k]) { broke.push(k); continue; }
      if (g === G.GRASS || g === G.SAND || g === G.DIRT || g === G.SNOW || g === G.ROAD || g === G.CONCRETE) this.crater[k] = 1;
    }
    return broke;
  }
  breakRock(k) { if (this.mesa[k]) { this.mesa[k] = 0; this.solid[k] = S.FREE; this.ground[k] = G.DIRT; this.crater[k] = 1; } }
  /** Replay everything that happened to the ground since the map was built. The order matters: things
      get built where other things used to stand. Hooks tell a renderer what changed. */
  catchUp({ gone, rocks, built }, on = {}) {
    for (const k of rocks) if (this.mesa[k]) { this.breakRock(k); on.rock?.(k); }
    const out = new Set(gone), drop = (id) => { if (out.has(id) && this.removeProp(id)) on.gone?.(id); };
    for (let id = 0, n = this.props.length; id < n; id++) drop(id);
    for (const b of built) { if (!this.props[b[0]]) { const p = this.putAt(...b); if (p) on.put?.(p); } drop(b[0]); }
  }
  /** Add a prop under a known id. If it does not fit, the id is still used up so later ones line up. */
  putAt(id, t, x, y, rot) { const got = this.put(t, x, y, { rot, force: true }); if (got >= 0) return this.props[got]; while (this.props.length <= id) this.props.push({ id: this.props.length, t, cells: [], gone: true, x, y, rot }); return null; }
  /** Nearest standing room around a point. */
  freeSpot(x, y, r = 0.45, mode = 0, reach = 14) {
    const ok = (px, py) => {
      if (!this.inside(px, py)) return false;
      const o = { x: px, y: py };
      if (this.collide(o, r, mode)) return false;
      return mode !== 0 || this.groundAt(px, py) !== G.DEEP;
    };
    if (ok(x, y)) return { x, y };
    for (let d = 0.8; d < reach; d += 0.7) for (let a = 0, n = Math.ceil(d * 5); a < n; a++) {
      const px = x + Math.cos((a / n) * 6.283) * d, py = y + Math.sin((a / n) * 6.283) * d;
      if (ok(px, py)) return { x: px, y: py };
    }
    return { x: clamp(x, 2, this.w - 2), y: clamp(y, 2, this.h - 2) };
  }
}
