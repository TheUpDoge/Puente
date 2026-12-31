// Explosions, tracers, smoke and confetti. Everything is a cube, a spark or a puff.
import { Color } from '../../vendor/three.module.js';
import { WEAPONS } from '../shared/defs.js';
import { G } from '../shared/map.js';
import { stepRoll } from '../shared/move.js';
import { clamp, hyp, turnTo } from '../shared/util.js';

const c = (h) => new Color(h), rnd = (a, b) => a + (b - a) * Math.random();
const FIRE = ['#fff2c2', '#ffd35a', '#ff9a3d', '#ff5a5f', '#ff3d9a'].map(c), SMOKE = ['#6a5580', '#806a94', '#54416c', '#9a86a8'].map(c), PARTY = ['#ff3d9a', '#39e6f2', '#ffb347', '#c6ff4a', '#fff2c2'].map(c), EARTH = { [G.GRASS]: ['#5d9d68', '#8a6248'], [G.SAND]: ['#eebf8c', '#d6a578'], [G.SNOW]: ['#ffffff', '#cfd4f5'], [G.ROAD]: ['#5a4a6e', '#3c3458'], [G.DEEP]: ['#9fe8f2', '#ffffff'], [G.SHALLOW]: ['#9fe8f2', '#ffffff'], [G.BOARDS]: ['#a87457', '#7d5346'], [G.BRIDGE]: ['#a87457', '#7d5346'] };
for (const k in EARTH) EARTH[k] = EARTH[k].map(c); const DEFAULT = ['#c98d6b', '#8f6a72'].map(c);
const AQ = c('#7df6ff'), PINK = c('#ff8ac6'), WHITE = c('#ffffff'), WARM = c('#ffe3a0'), GREEN = c('#c6ff4a');
const DEBRIS = { palm: ['#3aa88a', '#a8714f'], pine: ['#2f7f86', '#ffffff'], cactus: ['#4f9a78', '#ff3d9a'], wall: ['#d8a9c4', '#8f7fae'], window: ['#7df0ff', '#d8a9c4'], sandbag: ['#d8b98a', '#c9a877'], crate: ['#c78d62', '#a8714f'], barrel: ['#d63b6f', '#ffb347'], arcade: ['#39e6f2', '#5a2f8f'], shelf: ['#ff3d9a', '#39e6f2'], lamp: ['#1a1230', '#ffd9a0'], umbrella: ['#ff3d9a', '#ffe9cf'], wreck: ['#6a5570', '#3f3450'], fence: ['#fff0dc', '#c9a877'] };
for (const k in DEBRIS) DEBRIS[k] = DEBRIS[k].map(c);

export class Fx {
  constructor(view) { this.v = view; this.p = []; this.shots = new Map(); this.helmets = []; this.rings = []; this.falls = []; this.low = false; }
  clear() { this.p.length = 0; this.shots.clear(); this.helmets.length = 0; this.rings.length = 0; this.falls.length = 0; }
  add(kind, x, y, z, vx, vy, vz, life, size, color, o = {}) { if (this.p.length > (this.low ? 700 : 1500)) this.p.shift(); this.p.push({ kind, x, y, z, vx, vy, vz, life, max: life, size, color, g: o.g ?? (kind === 'puff' ? -0.6 : 16), drag: o.drag ?? (kind === 'puff' ? 1.8 : 0.4), grow: o.grow ?? 0, len: o.len || 0, spin: Math.random() * 6 }); }
  boom(x, y, R, w) {
    const st = this.v.stage, map = this.v.map, g = map.groundAt(x, y), wet = g === G.DEEP || g === G.SHALLOW, k = this.low ? 0.5 : 1, emp = w === 'emp', party = w === 'confetti' || w === 'shard' || w === 'disco' || w === 'strike';
    if (emp) { for (let i = 0; i < 26 * k; i++) { const a = rnd(0, 6.28), s = rnd(5, 12); this.add('spark', x, y, rnd(0.3, 1.5), Math.cos(a) * s, Math.sin(a) * s, rnd(-1, 3), rnd(0.25, 0.5), rnd(0.1, 0.22), AQ, { g: 0, drag: 3 }); } this.ring(x, y, R, AQ, 0.45); st.flash(x, y, 1.5, '#7df6ff', 60); return; }
    const pal = party ? PARTY : FIRE; for (let i = 0; i < R * 6 * k; i++) { const a = rnd(0, 6.28), s = rnd(0.5, R * 2.2); this.add('spark', x, y, rnd(0.2, 1.2), Math.cos(a) * s, Math.sin(a) * s, rnd(2, 9), rnd(0.25, 0.65), rnd(0.12, 0.34), pal[(Math.random() * pal.length) | 0], { drag: 2.2, g: 12 }); }
    for (let i = 0; i < R * 2.4 * k; i++) { const a = rnd(0, 6.28), d = rnd(0, R * 0.45); this.add('spark', x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.3, 1.6), 0, 0, rnd(1, 3), rnd(0.12, 0.26), rnd(R * 0.2, R * 0.42), FIRE[(Math.random() * 4) | 0], { g: -2, grow: -1.5 }); }
    for (let i = 0; i < R * 3 * k; i++) { const a = rnd(0, 6.28), s = rnd(0.3, R * 0.9); this.add('puff', x + Math.cos(a) * s * 0.4, y + Math.sin(a) * s * 0.4, rnd(0.4, 1.6), Math.cos(a) * s, Math.sin(a) * s, rnd(0.8, 2.6), rnd(0.7, 1.5), rnd(0.5, 1.15), SMOKE[(Math.random() * 4) | 0], { grow: 0.7 }); }
    const E = EARTH[g] || DEFAULT; for (let i = 0; i < R * 5 * k; i++) { const a = rnd(0, 6.28), s = rnd(2, R * 2); this.add('cube', x, y, 0.2, Math.cos(a) * s, Math.sin(a) * s, rnd(4, 11), rnd(0.5, 1.1), rnd(0.1, 0.3), E[i & 1]); }
    this.ring(x, y, R * 1.05, party ? PINK : WARM, 0.28); if (!wet && R > 2 && w !== 'wreck' || w === 'wreck' && !wet) st.hole(x, y, Math.min(2.6, R * 0.5)); st.flash(x, y, 1.6, party ? '#ff7ac8' : '#ffb060', R * 26);
    const d = hyp(x - this.v.eye.x, y - this.v.eye.y); if (this.v.shakeOn) st.shake = Math.min(1.3, st.shake + Math.max(0, 1 - d / 26) * R * 0.17);
  }
  ring(x, y, R, color, life) { this.rings.push({ x, y, R, color, t: 0, life }); }
  burst(kind, x, y, z, n, colors, speed, life = 0.5, size = 0.16, up = 4) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), s = rnd(0.3, 1) * speed; this.add(kind, x, y, z, Math.cos(a) * s, Math.sin(a) * s, rnd(0.3, 1) * up, rnd(0.5, 1) * life, rnd(0.6, 1.2) * size, colors[(Math.random() * colors.length) | 0]); } }
  debris(p) { const D = DEBRIS[p.t]; if (D) this.burst('cube', p.x, p.y, p.t === 'palm' || p.t === 'pine' ? 1.6 : 0.8, this.low ? 5 : 11, D, 4, 0.9, 0.3, 6); }
  /** A trooper goes down: they break up into signal noise and leave the helmet. */
  fall(s, color, dx, dy) { this.burst('cube', s.x, s.y, 0.9, this.low ? 8 : 18, [color, c('#2a1d3f'), PINK, AQ], 4.5, 0.8, 0.2, 6.5); this.burst('spark', s.x, s.y, 1, 6, [WHITE, AQ, PINK], 6, 0.3, 0.12, 4); if (this.v.map.groundAt(s.x, s.y) !== G.DEEP) { this.helmets.push({ x: s.x, y: s.y, z: 1.6, vx: dx * 3 + rnd(-1, 1), vy: dy * 3 + rnd(-1, 1), vz: 6, a: rnd(0, 6), color, r: 0 }); if (this.helmets.length > 110) this.helmets.shift(); } }
  shot(e, me) {
    const [, id, wn, x, y, a, sp, life, team, air, home, sid] = e, W = Object.values(WEAPONS)[wn], k = W.id, big = W.kind === 'rocket';
    if (W.kind === 'flame') { for (let i = 0; i < 2; i++) this.add('spark', x, y, 1, Math.cos(a + rnd(-0.1, 0.1)) * sp, Math.sin(a + rnd(-0.1, 0.1)) * sp, rnd(-0.3, 0.8), life * rnd(0.7, 1), rnd(0.2, 0.34), FIRE[(Math.random() * 5) | 0], { g: -1, grow: 1.1, drag: 0.9 }); return W; }
    const z = air ? 1.2 : big || W.at > 2 ? 1.3 : 1.12; this.shots.set(id, { x, y, z, a, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, W, team, air, home, big });
    this.add('spark', x, y, z, 0, 0, 0, 0.05, big ? 0.8 : 0.42, W.glow ? AQ : FIRE[1], { g: 0 }); if (big) for (let i = 0; i < 4; i++) this.add('puff', x, y, z, -Math.cos(a) * rnd(1, 4), -Math.sin(a) * rnd(1, 4), rnd(0, 1), 0.6, 0.4, SMOKE[1]); if (k === 'shell') this.v.stage.flash(x, y, 1.4, '#ffb060', 40);
    return W;
  }
  lob(e) { const [, id, wn, x, y, tx, ty, T] = e; this.shots.set(id, { lob: true, x0: x, y0: y, x, y, tx, ty, T, t: 0, life: T + 0.28, W: Object.values(WEAPONS)[wn], z: 1 }); }
  roll(e) { const [, id, wn, x, y, vx, vy, t] = e; this.shots.set(id, { roll: true, x, y, z: 0, vx, vy, life: t, W: Object.values(WEAPONS)[wn] }); }
  gone(id, x, y, hit) { const s = this.shots.get(id); if (!s) return; this.shots.delete(id); if (x != null && !s.big) { if (hit) this.burst('spark', x, y, s.z, 3, [PINK, WHITE], 4, 0.2, 0.1, 2); else this.burst('cube', x, y, s.z, 4, [c('#c9b8d8'), c('#8f7fae')], 3, 0.35, 0.11, 3); } }
  sky(kind, x, y) { this.falls.push({ kind, x, y, t: 0, T: kind === 'piano' ? 2 : 2.2 }); }
  draw(st, dt) {
    const d = st.d, map = this.v.map; dt = Math.min(dt, 0.05);
    let n = 0; for (const p of this.p) { p.life -= dt; if (p.life <= 0) continue; const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.vz = p.vz * f - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt; if (p.z < 0.08 && p.kind !== 'puff') { p.z = 0.08; p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; } const q = p.life / p.max, s = Math.max(0.01, p.size * (p.kind === 'puff' ? Math.min(1, q * 1.6) : q < 0.35 ? q / 0.35 : 1)); (p.kind === 'cube' ? d.cube : p.kind === 'puff' ? d.puff : d.spark).put(p.x, p.z, p.y, p.spin + p.life * 4, s, s, s, p.color); this.p[n++] = p; } this.p.length = n;
    for (const [id, s] of this.shots) {
      s.life -= dt; if (s.life <= -0.05) { this.shots.delete(id); continue; }
      if (s.lob) { s.t += dt; const f = Math.min(1, s.t / s.T); s.x = s.x0 + (s.tx - s.x0) * f; s.y = s.y0 + (s.ty - s.y0) * f; const z = 1 * (1 - f) + 0.2 + Math.sin(f * Math.PI) * hyp(s.tx - s.x0, s.ty - s.y0) * 0.28, k = s.W.id === 'shard' ? 0.22 : 0.34; d.cube.put(s.x, z, s.y, s.t * 9, k, k, k, s.W.id === 'emp' ? AQ : s.W.id === 'smoke' ? WHITE : s.W.id === 'shard' ? PARTY[id % 5] : GREEN, s.t * 7, 0); if (Math.random() < 0.4) this.add('spark', s.x, s.y, z, 0, 0, 0, 0.2, 0.1, WARM, { g: 0 }); continue; }
      if (s.roll) { stepRoll(map, s, dt); d.d_disco.put(s.x, 0.1, s.y, s.life * 6, 1, 1, 1, null, s.life * 9, 0); if (Math.random() < 0.5) this.add('spark', s.x + rnd(-0.6, 0.6), s.y + rnd(-0.6, 0.6), rnd(0.2, 1.4), rnd(-2, 2), rnd(-2, 2), 2, 0.4, 0.12, PARTY[(Math.random() * 5) | 0]); continue; }
      if (s.home) { const v = this.v.ents.get(s.home); if (v) { const sp = hyp(s.vx, s.vy); s.a = turnTo(s.a, Math.atan2(v.y - s.y, v.x - s.x), 2.6 * dt); s.vx = Math.cos(s.a) * sp; s.vy = Math.sin(s.a) * sp; s.z += (5 - s.z) * Math.min(1, dt * 3); } }
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt; if (!s.air && map.ray(s.x, s.y, nx, ny) < 1) { if (!s.big) this.gone(id, s.x, s.y, 0); else this.shots.delete(id); continue; } if (s.air && !s.home) s.z += (5 - s.z) * Math.min(1, dt * 5); s.x = nx; s.y = ny; if (s.life <= 0) { this.shots.delete(id); continue; }
      const L = s.big ? 0.9 : s.W.glow ? 0.8 : clamp(hyp(s.vx, s.vy) * 0.022, 0.4, 2), th = s.big ? 0.24 : s.W.glow ? 0.2 : s.W.at > 2 ? 0.15 : 0.085, col = s.W.glow ? (s.team ? AQ : PINK) : s.big ? WARM : this.v.tracer[s.team] || WARM; d.spark.put(s.x, s.z, s.y, s.a, L, th, th, col); if (s.big) { this.add('puff', s.x, s.y, s.z, 0, 0, 0.3, 0.5, 0.3, SMOKE[1], { grow: 0.5 }); this.add('spark', s.x, s.y, s.z, 0, 0, 0, 0.12, 0.3, FIRE[2], { g: 0 }); }
    }
    for (const h of this.helmets) { if (h.z > 0.02 || h.vz > 0.5) { h.vz -= 18 * dt; h.z += h.vz * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.a += dt * 6; h.r += dt * 9; if (h.z < 0) { h.z = 0; h.vz *= -0.35; h.vx *= 0.4; h.vy *= 0.4; if (Math.abs(h.vz) < 1) { h.vz = 0; h.r = 0; } } } d.helmet.put(h.x, h.z + 0.02, h.y, h.a, 1.15, 1.15, 1.15, h.color, h.r, 0); }
    this.rings = this.rings.filter((r) => (r.t += dt) < r.life); for (const r of this.rings) { const f = r.t / r.life, k = r.R * (0.25 + 0.75 * Math.sqrt(f)); st.rings.put(r.x, 0.12, r.y, 0, k, 1, k, r.color); }
    this.falls = this.falls.filter((f) => (f.t += dt) < f.T); for (const f of this.falls) { const k = f.t / f.T; if (f.kind === 'piano') d.d_piano.put(f.x, 34 * (1 - k * k), f.y, f.t * 1.4, 1.3, 1.3, 1.3); st.rings.put(f.x, 0.1, f.y, 0, (f.kind === 'piano' ? 6 : 5) * (0.7 + 0.3 * Math.sin(f.t * 16)), 1, (f.kind === 'piano' ? 6 : 5) * (0.7 + 0.3 * Math.sin(f.t * 16)), PINK); }
  }
}
export { AQ, PINK, WARM, WHITE, GREEN, SMOKE, FIRE };
