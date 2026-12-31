// What this player sees: snapshots smoothed over time, your own trooper predicted ahead of the server,
// and events turned into sparks and noise.
import { Color } from '../../vendor/three.module.js';
import { buildMap } from '../shared/maps.js';
import { fitMap } from '../shared/modes.js';
import { unpack, F } from '../shared/protocol.js';
import { moveSoldier, moveVehicle } from '../shared/move.js';
import { DT, WEAPONS, WEAPON_IDS, KITS, VEHICLES, VEHICLE_IDS } from '../shared/defs.js';
import { G } from '../shared/map.js';
import { lerp, hyp, angDiff, clamp } from '../shared/util.js';
import { GUN_LOOK } from './models.js';
import { Fx, AQ, WARM, WHITE, SMOKE, FIRE, GREEN } from './fx.js';

const lerpA = (a, b, t) => a + angDiff(a, b) * t, col = (h) => new Color(h);
const SUN = col('#ffc45e'), RED = col('#ff4d5e');

export class View {
  constructor(stage, audio) { this.stage = stage; this.audio = audio; this.fx = stage.fx = new Fx(this); this.eye = { x: 40, y: 40 }; this.listeners = []; this.ents = new Map(); this.shakeOn = true; this.reset(); }
  reset() { this.snaps = []; this.ents.clear(); this.pend = []; this.queue = []; this.me = null; this.meta = null; this.pl = new Map(); this.off = null; this.seq = 0; this.err = { x: 0, y: 0 }; this.pred = null; this.prev = null; this.hurt = 0; this.sq = []; this.over = null; this.ready = false; this.squad = new Set(); this.fx.clear(); }
  on(fn) { this.listeners.push(fn); }
  say(type, data) { for (const f of this.listeners) f(type, data); }
  start(m) {
    this.reset(); this.you = m.you; this.team = m.team; this.opts = m.opts; const ops = m.opts.mode === 'ops';
    this.map = buildMap(m.opts.map); fitMap(this.map, m.opts.mode); this.colors = ops ? ['#ff5fae', '#c3ccd6'] : ['#ff5fae', '#2fd6ea']; this.tracer = ops ? [col('#ff9ad0'), col('#c6ff4a')] : [col('#ff9ad0'), col('#8ff4ff')];
    this.stage.load(this.map, this.colors); this.stage.onRoof = (b) => { this.fx.burst('cube', b.x + b.w / 2, b.y + b.h / 2, 2.4, 40, [col('#d8a9c4'), col('#8f7fae')], 6, 1.1, 0.45, 3); this.audio.at('crash', b.x + b.w / 2, b.y + b.h / 2); };
    this.ground(m); const b = this.map.bases[this.team]; this.eye = { x: b.x, y: b.y }; this.stage.focus = { ...this.eye }; this.delay = m.opts.snapEvery === 1 ? 0.045 : 0.105 + (m.opts.snapEvery - 2) * 0.04; this.ready = true; this.say('start', m);
  }
  /** Bring the ground up to date: everything broken, dug or built so far. */
  ground(m) {
    this.map.catchUp(m, { put: (p) => this.stage.propAdded(p), gone: (id) => this.stage.propGone(id), rock: (k) => this.stage.rockGone(k) });
    if (m.craters) { let k = 0, v = 0, n = 0; for (const run of m.craters) { if (v) for (let i = 0; i < run; i++) { const q = k + i; if (!this.map.crater[q]) { this.map.crater[q] = 1; if (n++ % 5 === 0) this.stage.hole((q % this.map.w) + 0.5, ((q / this.map.w) | 0) + 0.5, 1.3); } } k += run; v ^= 1; } }
    this.nb = m.built.length; this.ng = m.gone.length; this.nr = m.rocks.length;
  }
  build(...b) { const p = this.map.putAt(...b); if (p) this.stage.propAdded(p); }

  /* ---------------- from the host ---------------- */
  message(m) {
    if (m.t === 'start') this.start(m); else if (!this.ready) { this.say(m.t, m); return; }
    else if (m.t === 'meta') { this.meta = { ...this.meta, ...m }; if (m.pl) { this.pl.clear(); for (const p of m.pl) this.pl.set(p[0], p); } if (m.sq) this.sq = m.sq; if (m.n && (m.n[0] !== this.ng || m.n[1] !== this.nr || m.n[2] !== this.nb)) { this.bad = (this.bad || 0) + 1; if (this.bad > 3) { this.bad = 0; this.say('resync'); } } else this.bad = 0; }
    else if (m.t === 'sync') this.ground(m); else if (m.t === 'over') this.over = m;
    if (m.t !== 'start') this.say(m.t, m);
  }
  packet(data) {
    if (!this.ready) return; const { json, snap } = unpack(data), now = performance.now() / 1000, T = snap.tick * DT; if (this.snaps.length && snap.tick <= this.snaps.at(-1).tick) return;
    const o = T - now; this.off = this.off === null || o > this.off || Math.abs(o - this.off) > 0.6 ? o : this.off + (o - this.off) * 0.03;
    snap.T = T; snap.by = new Map(); for (const k of ['s', 'v', 'd']) for (const e of snap[k]) snap.by.set(e.id, e); this.snaps.push(snap); if (this.snaps.length > 14) this.snaps.shift();
    const me = json.me?.k !== undefined ? json.me : json.me?.[this.you]; if (me) this.reconcile(me);
    for (const e of json.ev) this.arrive(e, T);
  }
  arrive(e, T) {
    // Ground changes apply at once so prediction agrees with the server; the rest waits its turn.
    const m = this.map;
    if (e[0] === 'd') { this.ng++; const p = m.props[e[1]]; if (p && m.removeProp(e[1])) { this.stage.propGone(e[1]); this.fx.debris(p); if (Math.random() < 0.5) this.audio.at(p.t === 'wall' ? 'crash' : 'crunch', p.x, p.y); } return; }
    if (e[0] === 'm') { this.nr += e[1].length; for (const k of e[1]) { m.breakRock(k); this.stage.rockGone(k); const x = (k % m.w) + 0.5, y = ((k / m.w) | 0) + 0.5; this.fx.burst('cube', x, y, 1.2, 4, [col(this.stage.theme.rock), col(this.stage.theme.rock2)], 4, 1, 0.4, 6); } return; }
    if (e[0] === 'a') { this.nb++; this.build(e[1], e[2], e[3], e[4], e[5]); return; }
    if (e[0] === 'dig') { m.dig(e[1], e[2], e[3]); this.stage.hole(e[1], e[2], e[3] * 1.1); return; }
    const mine = (e[0] === 'p' && e[11] === this.me?.l) || (e[0] === 'h' && e[1] === this.me?.l); if (mine) this.event(e); else this.queue.push([T, e]);
  }
  reconcile(me) {
    const was = this.me; this.me = me; this.squad = new Set(me.q); this.pend = this.pend.filter((i) => i.n > me.k);
    if (me.x === undefined) { this.pred = null; if (was && was.x !== undefined) this.say('wiped'); return; }
    if (was && was.x === undefined) this.say('spawned'); if (was && was.l !== me.l && was.x !== undefined) { this.err.x = this.err.y = 0; this.pred = null; this.say('promoted'); }
    const old = this.pred && { x: this.pred.x, y: this.pred.y }, inV = me.v || 0; let p;
    if (inV && me.se === 0) { const v = this.snaps.at(-1).by.get(inV); if (!v) return; const q = me.vs; p = { veh: inV, type: v.type, x: q[0], y: q[1], vx: q[2], vy: q[3], ang: q[4], tur: q[5], alt: q[6], stun: v.stun ? 1 : 0, crewed: true, fly: v.fly, cargo: v.cargo }; for (const i of this.pend) moveVehicle(this.map, p, i, DT); }
    else if (!inV) { p = { x: me.x, y: me.y, vx: me.vx, vy: me.vy, en: me.en, jet: me.j, fling: me.fl, stun: me.st, kit: me.kit, carry: me.c }; if (!me.ch) for (const i of this.pend) moveSoldier(this.map, p, i, DT); }
    else p = null;
    const same = this.pred && p && (this.pred.veh || 0) === (p.veh || 0);
    if (same && old) { const dx = old.x - p.x, dy = old.y - p.y; if (hyp(dx, dy) < 4) { this.err.x += dx; this.err.y += dy; const shift = this.prev; if (shift) { shift.x -= dx; shift.y -= dy; } } else { this.err.x = this.err.y = 0; this.prev = null; } } else { this.prev = null; this.err.x = this.err.y = 0; }
    this.pred = p;
  }
  /** One 30 Hz client step: remember the input, predict with it, hand it back to be sent. */
  input(i) {
    const f = { n: ++this.seq, mx: Math.round(i.mx * 100) / 100, my: Math.round(i.my * 100) / 100, ax: Math.round(i.ax * 100) / 100, ay: Math.round(i.ay * 100) / 100, b: i.b };
    if (this.pred && !this.over) { this.prev = { ...this.pred }; this.pend.push(f); if (this.pend.length > 45) this.pend.shift(); if (this.pred.veh) moveVehicle(this.map, this.pred, f, DT); else if (!this.me.ch) moveSoldier(this.map, this.pred, f, DT); }
    this.aim = f; return [f.n, f.mx, f.my, f.ax, f.ay, f.b];
  }

  /* ---------------- events ---------------- */
  event(e) {
    const fx = this.fx, A = this.audio, me = this.me;
    switch (e[0]) {
      case 'p': { const W = fx.shot(e); if (e[1] % (W.pellets || 1) === 0 || !W.pellets) A.at(W.snd, e[3], e[4], e[11] === me?.l ? 1.1 : 0.75); const s = this.ents.get(e[11]); if (s) s.kick = 0.08; break; }
      case 'l': fx.lob(e); A.at('throw', e[3], e[4], 0.6); this.say('lob', e); break;
      case 'b': fx.roll(e); A.at('disco', e[3], e[4]); break;
      case 'r': fx.gone(e[1], e[2], e[3], e[4]); break;
      case 'x': { const w = WEAPON_IDS[e[3]], W = WEAPONS[w]; fx.boom(e[1], e[2], W.blast || 3, w); if ((W.splash ?? W.dmg) >= 60 && w !== 'emp') this.map.dig(e[1], e[2], Math.min(3.2, (W.blast || 3) * 0.52)); A.at(w === 'emp' ? 'emp' : w === 'piano' ? 'piano' : (W.blast || 3) > 2 ? 'boom' : 'pop', e[1], e[2], clamp((W.blast || 3) / 4, 0.4, 1.4)); break; }
      case 'h': { const s = this.ents.get(e[1]); if (s) { s.flash = 0.09; if (e[3] === this.you) this.say('hit', { x: s.x, y: s.y, d: e[2] }); if (e[1] === me?.l) { this.hurt = Math.min(1, this.hurt + e[2] / 55); A.play('hurt', 0.8); } } break; }
      case 'hv': { const v = this.ents.get(e[1]); if (v) { v.flash = 0.06; fx.burst('spark', e[2], e[3], 1.2 + (v.h || 0), 3, [WARM, WHITE], 5, 0.25, 0.1, 3); if (e[4] === this.you) this.say('hit', { x: e[2], y: e[3], d: 0 }); if (Math.random() < 0.5) A.at('clang', e[2], e[3], 0.5); } break; }
      case 'hd': { const q = this.ents.get(e[1]); if (q && e[3] === this.you) this.say('hit', { x: q.x, y: q.y, d: e[2] }); break; }
      case 'k': { const s = this.ents.get(e[1]) || { x: e[5], y: e[6] }, a = Math.random() * 6.28; fx.fall({ x: e[5], y: e[6] }, col(this.colors[e[7]]), Math.cos(a), Math.sin(a)); A.at('down', s.x, s.y, 0.8); this.say('kill', { killer: e[2], w: WEAPON_IDS[e[3]], victim: e[4], team: e[7], kn: e[8], vn: e[9], sid: e[1] }); break; }
      case 'w': this.say('wreck', { x: e[2], y: e[3], type: VEHICLE_IDS[e[4]] }); break;
      case 'v': A.at('door', this.ents.get(e[1])?.x ?? 0, this.ents.get(e[1])?.y ?? 0, 0.6); break;
      case 's': A.at(e[1], e[2], e[3], 0.8); if (e[1] === 'jet') fx.burst('spark', e[2], e[3], 0.4, 14, [AQ, WHITE], 4, 0.4, 0.2, 1); if (e[1] === 'scan') fx.ring(e[2], e[3], 24, AQ, 1); if (e[1] === 'den') fx.burst('spark', e[2], e[3], 0.8, 8, [GREEN], 3, 0.3, 0.14, 3); break;
      case 'fix': fx.burst('spark', e[1] + (Math.random() - 0.5) * 2, e[2] + (Math.random() - 0.5) * 2, 1, 3, [WARM, AQ], 3, 0.3, 0.1, 4); A.at('fix', e[1], e[2], 0.3); break;
      case 'call': if (e[1] === 'strike' || e[1] === 'piano') { fx.sky(e[1], e[2], e[3]); A.at('whistle', e[2], e[3]); } this.say('call', e); break;
      default: this.say(e[0], e);
    }
  }

  /* ---------------- every frame ---------------- */
  update(dt, alpha) {
    if (!this.ready) return; const now = performance.now() / 1000, rt = this.off === null ? 0 : now + this.off - this.delay; this.rt = rt; this.hurt = Math.max(0, this.hurt - dt * 1.3);
    while (this.queue.length && this.queue[0][0] <= rt) { const e = this.queue.shift()[1]; this.event(e); } if (this.queue.length > 900) this.queue.splice(0, this.queue.length - 900);
    const S = this.snaps; if (!S.length) return; let i = S.length - 1; while (i > 0 && S[i].T > rt) i--; const a = S[i], b = S[Math.min(i + 1, S.length - 1)], f = b === a ? 0 : clamp((rt - a.T) / (b.T - a.T), 0, 1); this.cur = b;
    const seen = new Set(), take = (e, kind) => {
      const p = a.by.get(e.id), x = p ? lerp(p.x, e.x, f) : e.x, y = p ? lerp(p.y, e.y, f) : e.y; let o = this.ents.get(e.id); if (!o || o.kind !== kind) { o = { kind, ph: 0, h: 0, born: now, x, y, flash: 0, kick: 0 }; this.ents.set(e.id, o); } seen.add(e.id);
      const vx = (x - o.x) / Math.max(dt, 0.001), vy = (y - o.y) / Math.max(dt, 0.001); Object.assign(o, e); o.x = x; o.y = y; if (kind !== 'v') { o.vx = vx; o.vy = vy; } o.ang = p ? lerpA(p.ang, e.ang, f) : e.ang; if (kind === 'v') { o.tur = p ? lerpA(p.tur, e.tur, f) : e.tur; o.tur2 = p ? lerpA(p.tur2, e.tur2, f) : e.tur2; o.alt = p ? lerp(p.alt, e.alt, f) : e.alt; } o.flash = Math.max(0, o.flash - dt); return o;
    };
    for (const e of b.s) take(e, 's'); for (const e of b.v) take(e, 'v'); for (const e of b.d) take(e, 'd'); for (const id of this.ents.keys()) if (!seen.has(id)) this.ents.delete(id);
    // Your own trooper or vehicle: where prediction says, not where the server last said.
    const k = Math.exp(-14 * dt); this.err.x *= k; this.err.y *= k; const me = this.me, L = me && this.ents.get(me.l); this.dead = !L && !!me && me.x === undefined && this.everUp;
    if (L) {
      this.everUp = true; let x = L.x, y = L.y; const P = this.pred;
      if (P) { const q = this.prev || P; x = lerp(q.x, P.x, alpha) + this.err.x; y = lerp(q.y, P.y, alpha) + this.err.y; if (P.veh) { const v = this.ents.get(P.veh); if (v) { v.x = x; v.y = y; v.ang = lerpA(q.ang ?? P.ang, P.ang, alpha); v.tur = lerpA(q.tur ?? P.tur, P.tur, alpha); v.vx = P.vx; v.vy = P.vy; } } else { L.x = x; L.y = y; L.vx = P.vx; L.vy = P.vy; if (this.aim) L.ang = Math.atan2(this.aim.ay - y, this.aim.ax - x); } }
      else if (me.v) { const v = this.ents.get(me.v); if (v) { x = v.x; y = v.y; } }
      this.eye = { x, y }; const v = me.v && this.ents.get(me.v); this.eyeUp = v && v.alt > 0.5; this.ride = v || null;
    } else this.ride = null;
  }
  draw(st, t, dt) {
    const fx = this.fx, ops = this.opts.mode === 'ops', now = performance.now() / 1000;
    for (const o of this.ents.values()) {
      if (o.kind === 's') {
        if (o.veh) continue; const sp = hyp(o.vx, o.vy); o.moving = sp > 0.7; o.ph += Math.min(sp, 10) * dt * 2.3; if (o.moving) o.mv = Math.atan2(o.vy, o.vx); o.swim = this.map.groundAt(o.x, o.y) === G.DEEP && !(o.f & F.JET); o.look = GUN_LOOK[KITS[o.kit].guns[o.gun]] || 'rifle';
        const chute = o.f & F.CHUTE, want = o.f & F.JET ? 1.9 : 0; if (chute) o.h = Math.max(0, (o.h || 9) - dt * 6.5); else o.h += (want - o.h) * Math.min(1, dt * 9);
        st.drawSoldier(o, { chute }); if (o.f & F.CARRY) st.d.d_tape.put(o.x, 3 + o.h, o.y, t * 2, 0.7, 0.7, 0.7, st.team[1 - o.team]);
        if (o.f & F.BURN && Math.random() < 0.5) fx.add('spark', o.x, o.y, 1, 0, 0, 2, 0.35, 0.28, FIRE[(Math.random() * 5) | 0], { g: -3 }); if (o.f & F.JET) fx.add('spark', o.x, o.y, o.h, 0, 0, -3, 0.25, 0.25, AQ, { g: 0 }); if (o.f & F.STUN && Math.random() < 0.3) fx.add('spark', o.x, o.y, 1.7, 0, 0, 1, 0.25, 0.12, AQ, { g: 0 }); if (o.swim && o.moving && Math.random() < 0.3) fx.add('puff', o.x, o.y, 0, 0, 0, 0.4, 0.4, 0.22, WHITE);
        if (this.squad.has(o.id)) { const lead = o.id === this.me.l, r = lead ? 0.78 : 0.58; st.rings.put(o.x, 0.06, o.y, t, r, 1, r, lead ? WHITE : st.team[o.team]); st.seen.put(o.x, 0.06, o.y, t, r, 1, r, lead ? WHITE : st.team[o.team]); } else if (o.f & F.SAFE && !ops) st.rings.put(o.x, 0.06, o.y, t, 0.6, 1, 0.6, WARM);
      } else if (o.kind === 'v') {
        const D = VEHICLES[o.type], sp = hyp(o.vx, o.vy); o.ph += sp * dt * 1.5; if (o.chute) o.h = Math.max(0, (o.h || 11) - dt * 7); else o.h = D.air || o.fly || o.carried || o.alt > 0.02 ? o.alt * (o.carried ? 3 : 5.2) : 0; st.drawVehicle(o, t);
        if (o.hp < 0.45 && Math.random() < (o.hp < 0.22 ? 0.6 : 0.22)) { fx.add('puff', o.x, o.y, 1.4 + o.h, 0, 0, 2, 1, 0.45, SMOKE[2], { grow: 0.6 }); if (o.hp < 0.22) fx.add('spark', o.x, o.y, 1.4 + o.h, 0, 0, 2, 0.35, 0.35, FIRE[2], { g: -2 }); } if (o.stun && Math.random() < 0.4) fx.add('spark', o.x + Math.random() * 2 - 1, o.y + Math.random() * 2 - 1, 1.6, 0, 0, 2, 0.3, 0.15, AQ, { g: 0 });
        if (o.cargo && this.ents.has(o.cargo)) st.d.spark.put(o.x, o.h - 1, o.y, 0, 0.06, 2.4, 0.06, AQ); if (sp > 5 && o.alt < 0.2 && Math.random() < 0.35) fx.add('puff', o.x - Math.cos(o.ang) * D.len * 0.5, o.y - Math.sin(o.ang) * D.len * 0.5, 0.2, 0, 0, 0.6, 0.6, 0.3, D.swims && this.map.groundAt(o.x, o.y) === G.DEEP ? WHITE : col(st.theme.dirt[0]), { grow: 0.8 });
      } else {
        const life = now - o.born; if ((o.type === 'crate' || o.type === 'party') && o.h !== 0) o.h = life < 1.5 && o.type === 'party' ? 9 * (1 - life / 1.5) : life < 1.2 && o.type === 'crate' ? 9 * (1 - life / 1.2) : 0; st.drawDeploy(o, t);
        if (o.type === 'smoke') { const s = Math.min(1, life * 1.6) * Math.min(1, o.hp * 6); for (let i = 0; i < 16; i++) { const a = i * 2.4 + t * 0.12 * (i % 2 ? 1 : -1), r = Math.sqrt(i / 16) * 4.1 * s; st.d.puff.put(o.x + Math.cos(a) * r, 0.9 + (i % 4) * 0.5 + Math.sin(t + i) * 0.15, o.y + Math.sin(a) * r, a, 2.5 * s, 2 * s, 2.5 * s, SMOKE_L[i % 3]); } }
        else if (o.type === 'medkit' || o.type === 'ammo') { const r = 4.5 * (0.96 + Math.sin(t * 3) * 0.04); st.rings.put(o.x, 0.05, o.y, 0, r, 1, r, o.type === 'medkit' ? st.team[o.team] : SUN); }
        else if (o.type === 'tech') st.drawSoldier({ ...o, f: 0, kit: 'longshot', look: 'glow', team: 0, tint: SUN, moving: hyp(o.vx, o.vy) > 0.6, ph: (o.ph += hyp(o.vx, o.vy) * dt * 2.3), mv: o.ang });
        else if (o.type === 'scan') { const r = 24 * ((t * 0.6) % 1); st.rings.put(o.x, 0.07, o.y, 0, r, 1, r, AQ); }
      }
    }
    this.marks(st, t); if (!this.me?.v && this.aim && this.pred && this.showLob) { const m = this.showLob, d = Math.min(m, hyp(this.aim.ax - this.eye.x, this.aim.ay - this.eye.y)), a = Math.atan2(this.aim.ay - this.eye.y, this.aim.ax - this.eye.x); st.rings.put(this.eye.x + Math.cos(a) * d, 0.09, this.eye.y + Math.sin(a) * d, t * 2, 1.1, 1, 1.1, WARM); }
  }
  /** Towers, uplinks, tapes and other mode furniture. */
  marks(st, t) {
    const m = this.meta?.st; if (!m) return; const N = col('#fff0d8');
    if (m.tw) this.map.towers.forEach((w, i) => { const s = m.tw[i]; if (!s) return; const c = s[0] < 0 ? N : st.team[s[0]], v = Math.abs(s[1]), who = st.team[s[1] < 0 ? 0 : 1]; st.d.d_mast.put(w.x, 0, w.y, 0.4, 1, 1, 1, c); const k = 0.4 + v * 0.75; st.d.d_mastRing.put(w.x, 1.2 + v * 4.6, w.y, t, k, 1, k, s[1] ? who : N); st.rings.put(w.x, 0.05, w.y, t * 0.1, w.r, 1, w.r, s[2] && Math.sin(t * 9) > 0 ? WHITE : c); if (v) st.discs.put(w.x, 0.04, w.y, 0, w.r * v, 1, w.r * v, who); });
    if (m.up) for (const [x, y, sec, s, prog] of m.up) { if (s === 2) continue; const live = sec === m.stage, c = s === 1 ? RED : live ? st.team[1] : N; st.d.d_uplink.put(x, 0, y, 0, 1, 1, 1, c); if (live) { const r = 2.8 + (s === 1 ? Math.sin(t * 12) * 0.2 : 0); st.rings.put(x, 0.05, y, 0, r, 1, r, c); if (prog) st.discs.put(x, 0.06, y, 0, 2.8 * prog, 1, 2.8 * prog, WHITE); } }
    if (m.tp) m.tp.forEach(([x, y, s], i) => { const h = this.map.tapes[i]; st.rings.put(h.x, 0.05, h.y, t, 1.9, 1, 1.9, st.team[i]); if (s !== 1) st.d.d_tape.put(x, 1.5 + Math.sin(t * 2.4) * 0.2, y, t * 1.6, 1.15, 1.15, 1.15, st.team[i]); });
    if (m.marks) for (const [x, y, k] of m.marks) if (k === 'Extract' || k === 'Core') { const r = k === 'Extract' ? 5 : 3; st.rings.put(x, 0.05, y, t * 0.4, r, 1, r, GREEN); }
  }
}
const SMOKE_L = ['#d9c9ea', '#c3b0da', '#efe2f5'].map(col);
