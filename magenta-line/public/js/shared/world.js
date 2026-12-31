// The authoritative battle. One World runs one match: in a Node server, or in the browser when you play alone.
import { RNG, clamp, hyp, r2, angDiff, turnTo } from './util.js';
import { G, S } from './map.js';
import { buildMap } from './maps.js';
import { Nav } from './nav.js';
import { moveSoldier, moveVehicle, stepRoll, flying } from './move.js';
import { DT, B, WEAPONS, KITS, VEHICLES, DEPLOYS, GADGETS, CALLINS, CALLSIGNS, BUILDS, UNITS, ORDERS } from './defs.js';
import { makeMode } from './modes.js';
import { Brains } from './bots.js';

const HASH = 8;
const SPECIALS = ['disco', 'windup', 'confetti', 'piano'];
const MATES = ['vanguard', 'patch', 'heavy', 'breaker', 'wrench'];
export const blankInput = () => ({ mx: 0, my: 0, ax: 0, ay: 0, b: 0 });

export class World {
  constructor({ map, mode, squad = 3, seed = 1, skill = 1, tickets, target, mission = 0, minutes }) {
    this.map = buildMap(map); this.mapId = map; this.rng = new RNG(seed);
    this.nav = new Nav(this.map);
    this.opts = { squad, skill, tickets, target, mission, minutes };
    this.tick = 0; this.time = 0; this.uid = 1; this.pidN = 1;
    this.players = new Map(); this.soldiers = []; this.byId = new Map(); this.vehicles = []; this.vById = new Map();
    this.deploys = []; this.projs = []; this.events = []; this.strikes = []; this.padT = [];
    this.destroyed = []; this.rocks = []; this.built = []; this.over = null; this.partyT = 25;
    this.hw = Math.ceil(this.map.w / HASH); this.hh = Math.ceil(this.map.h / HASH); this.hash = Array.from({ length: this.hw * this.hh }, () => []);
    this.brains = new Brains(this);
    this.mode = makeMode(mode, this);
    this.map.pads.forEach((p, i) => { this.padT[i] = 0; this.spawnVehicle(p.type, p.x, p.y, p.ang, p.team, i); });
    this.mode.init();
  }
  ev(...e) { this.events.push(e); }
  nid() { this.uid = this.uid >= 65000 ? 1 : this.uid + 1; while (this.byId.has(this.uid)) this.uid++; return this.uid; }

  /* ---------------- people ---------------- */
  addPlayer({ name, team, bot = null, kit = 'vanguard', gun = 0, roster = null }) {
    const p = { id: this.pidN++, name, team, bot, kit, gun, roster, squad: [], lead: 0, inp: blankInput(), order: 'follow', ox: 0, oy: 0, score: 0, kills: 0, deaths: 0, tokens: 100, scrap: 60, respawn: bot != null ? 0.1 : 0.5, rein: 0, spawnAt: 'auto', trail: [], ai: {}, held: false, ready: true };
    this.players.set(p.id, p);
    return p;
  }
  removePlayer(id) {
    const p = this.players.get(id); if (!p) return;
    for (const sid of [...p.squad]) { const s = this.byId.get(sid); if (s) this.removeSoldier(s); }
    this.players.delete(id);
  }
  addSoldier({ team, pid = -1, kit, gun = 0, x, y, name, hp, rank = 0, chute = 0 }) {
    const k = KITS[kit], w = k.guns[gun] || k.guns[0];
    const s = { id: this.nid(), team, pid, kit, name: name || this.rng.pick(CALLSIGNS), x, y, vx: 0, vy: 0, ang: team ? Math.PI * 0.75 : -Math.PI / 4, hp: hp ?? k.hp, max: hp ?? k.hp, en: 100, jet: 0, fling: 0, special: null, stun: 0, burn: 0, burnBy: null, wpn: w, gun2: gun ? 1 : 0, gun: { ammo: WEAPONS[w].mag, reload: 0, cool: 0.3, n: 0 }, alt: WEAPONS[k.alt].mag, altCool: 0, altT: 0, gcd: 0, veh: 0, seat: 0, carry: 0, spot: 0, fired: 0, chute, inp: blankInput(), prev: 0, rank, ai: {}, safe: pid >= 0 ? 1.5 : 0, kills: 0 };
    this.soldiers.push(s); this.byId.set(s.id, s);
    return s;
  }
  removeSoldier(s) {
    if (s.veh) this.leave(s, true);
    this.byId.delete(s.id); const i = this.soldiers.indexOf(s); if (i >= 0) this.soldiers.splice(i, 1);
    const p = this.players.get(s.pid);
    if (p) { p.squad = p.squad.filter((q) => q !== s.id); if (p.lead === s.id) { p.lead = p.squad[0] || 0; const n = this.byId.get(p.lead); if (n) { n.prev = p.inp.b; n.safe = Math.max(n.safe, 0.6); p.trail = []; } } }
  }
  lead(p) { return this.byId.get(p.lead); }
  /** Who gets the credit: a bought unit's work counts for its owner. */
  cred(pid) { const p = this.players.get(pid); return p?.unit ? this.players.get(p.unit.by) || p : p; }
  spawnSquad(p, at) {
    const roster = p.roster, n = roster ? roster.length : this.opts.squad; if (!n) return;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28, spot = this.map.freeSpot(at.x + Math.cos(a) * (i ? 1.6 : 0) + this.rng.range(-0.5, 0.5), at.y + Math.sin(a) * (i ? 1.6 : 0) + this.rng.range(-0.5, 0.5));
      const r = roster?.[i], kit = i === 0 ? p.kit : r?.kit || MATES[(i - 1 + p.id) % MATES.length];
      const s = this.addSoldier({ team: p.team, pid: p.id, kit, gun: i === 0 ? p.gun : 0, x: spot.x, y: spot.y, name: r?.name, rank: r?.rank || 0 });
      p.squad.push(s.id); if (i === 0) p.lead = s.id;
    }
    p.respawn = 0; p.rein = 14; p.trail = []; p.order = 'follow'; p.deaths += p.spawned ? 1 : 0; p.spawned = true;
    this.lead(p).prev = p.inp.b;
  }

  /* ---------------- vehicles ---------------- */
  spawnVehicle(type, x, y, ang, team, pad = -1) {
    const d = VEHICLES[type];
    const v = { id: this.nid() , type, team, home: team, x, y, vx: 0, vy: 0, ang, tur: ang, tur2: ang, alt: 0, fly: false, cargo: 0, carried: 0, sup: 0, shift: 0, hp: d.hp, stun: 0, seats: Array(d.seats).fill(0), guns: d.guns.map((g) => ({ ammo: WEAPONS[g.w].mag, reload: 0, cool: 0, n: 0 })), pad, idle: 0, crewed: false, chute: 0, last: null };
    this.vehicles.push(v); this.vById.set(v.id, v);
    return v;
  }
  canBoard(s, v) {
    if (s.carry || v.hp <= 0 || v.alt > 0.6 || v.carried) return false;
    if (v.seats.some((q) => q && this.byId.get(q)?.team !== s.team)) return false;
    return v.seats.includes(0);
  }
  enter(s, v, seat = -1) {
    if (!this.canBoard(s, v)) return false;
    const i = seat >= 0 && !v.seats[seat] ? seat : v.seats.indexOf(0);
    v.seats[i] = s.id; s.veh = v.id; s.seat = i; s.jet = 0; v.team = s.team; v.crewed = !!v.seats[0]; v.idle = 0;
    s.prev |= B.FIRE | B.USE; this.ev('v', v.id, 1);
    return true;
  }
  leave(s, quiet) {
    const v = this.vById.get(s.veh); s.veh = 0;
    if (!v) return;
    v.seats[s.seat] = 0; v.crewed = !!v.seats[0];
    if (v.crewed === false && !v.seats.some(Boolean)) v.idle = 0;
    if (quiet) return;
    const d = VEHICLES[v.type], side = v.ang + Math.PI / 2 * (s.seat % 2 ? 1 : -1);
    const p = this.map.freeSpot(v.x + Math.cos(side) * (d.wid / 2 + 0.7), v.y + Math.sin(side) * (d.wid / 2 + 0.7));
    s.x = p.x; s.y = p.y; s.vx = s.vy = 0; if (v.alt > 0.3) s.chute = 1.1;
    this.ev('v', v.id, 0);
  }
  nearVehicle(s, reach = 3.4) {
    let best = null, bd = reach;
    for (const v of this.vehicles) { const d = hyp(v.x - s.x, v.y - s.y) - VEHICLES[v.type].len * 0.35; if (d < bd && this.canBoard(s, v)) { bd = d; best = v; } }
    return best;
  }

  /* ---------------- spatial hash ---------------- */
  rehash() {
    for (const c of this.hash) c.length = 0;
    for (const s of this.soldiers) if (!s.veh) this.hash[clamp((s.y / HASH) | 0, 0, this.hh - 1) * this.hw + clamp((s.x / HASH) | 0, 0, this.hw - 1)].push(s);
  }
  around(x, y, r, fn) {
    const x0 = clamp(((x - r) / HASH) | 0, 0, this.hw - 1), x1 = clamp(((x + r) / HASH) | 0, 0, this.hw - 1), y0 = clamp(((y - r) / HASH) | 0, 0, this.hh - 1), y1 = clamp(((y + r) / HASH) | 0, 0, this.hh - 1);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) for (const s of this.hash[j * this.hw + i]) { const d = hyp(s.x - x, s.y - y); if (d <= r && this.byId.has(s.id)) fn(s, d); }
  }

  /* ---------------- damage ---------------- */
  hurt(s, dmg, src, fromX, fromY) {
    if (s.hp <= 0 || s.safe > 0 || s.chute > 0 || dmg <= 0) return;
    if (src.team === s.team && src.sid !== s.id) return;
    if (this.mode.foeDmg && s.team === 0) dmg *= this.mode.foeDmg;
    s.hp -= dmg; s.hurtT = this.time; s.hurtX = fromX; s.hurtY = fromY; s.hurtBy = src.pid;
    if (s.ai) s.ai.alert = this.time;
    this.ev('h', s.id, Math.round(dmg), src.pid);
    if (s.hp <= 0) this.kill(s, src);
  }
  kill(s, src) {
    if (!this.byId.has(s.id)) return;
    const w = src.w || 'world', kp = this.cred(src.pid), vp = this.players.get(s.pid);
    this.ev('k', s.id, src.pid ?? -1, WEAPONS[w].n, s.pid, r2(s.x), r2(s.y), s.team, src.sname || '', s.name);
    if (kp && kp.team !== s.team) { kp.kills++; kp.score += 100; kp.tokens = Math.min(9999, kp.tokens + (this.mode.killPay ?? 25)); const ks = this.byId.get(src.sid); if (ks) ks.kills++; }
    if (vp) vp.lost = (vp.lost || 0) + 1;
    this.mode.onKill?.(s, src);
    this.removeSoldier(s);
    if (vp && !vp.squad.length) vp.respawn = this.mode.respawnDelay ?? 5;
  }
  hurtVehicle(v, dmg, src) {
    if (v.carried || v.hp <= 0 || dmg <= 0 || (v.crewed && v.team === src.team && !src.self)) return;
    v.hp -= dmg; v.last = src; v.hurtT = this.time;
    if (v.hp <= 0) this.wreck(v, src);
  }
  wreck(v, src) {
    if (v.cargo) this.winch(v);
    const out = v.seats.filter(Boolean).map((q) => this.byId.get(q)).filter(Boolean);
    for (const s of out) { this.leave(s); this.hurt(s, 45, { ...src, team: src.team ?? -1 }, v.x, v.y); }
    const kp = this.cred(src.pid); if (kp && kp.team !== v.team && out.length) { kp.score += 250; kp.tokens = Math.min(9999, kp.tokens + 75); }
    this.ev('w', v.id, r2(v.x), r2(v.y), VEHICLES[v.type].n);
    this.vehicles.splice(this.vehicles.indexOf(v), 1); this.vById.delete(v.id);
    if (v.pad >= 0) this.padT[v.pad] = 28;
    this.mode.onWreck?.(v, src);
    this.explode(v.x, v.y, 'wreck', { pid: src.pid, team: src.team });
  }
  hurtProp(id, dmg) {
    const p = this.map.props[id];
    if (!p || p.gone || !p.hp) return;
    p.hp -= dmg; if (p.hp > 0) return;
    p.hp = 0; this.map.removeProp(id); this.destroyed.push(id); this.nav.dirty = true; this.ev('d', id);
    if (p.t === 'barrel') this.strikes.push({ t: 0.12, x: p.x, y: p.y, w: 'barrel', src: { pid: this.lastSrc?.pid ?? -1, team: -1 } });
  }
  explode(x, y, w, src, direct = null) {
    const W = WEAPONS[w], R = W.blast || 3, full = W.splash ?? W.dmg;
    this.ev('x', r2(x), r2(y), W.n); this.lastSrc = src;
    const s0 = { ...src, w };
    this.around(x, y, R, (s, d) => {
      if (s === direct) return;
      const wall = this.map.ray(x, y, s.x, s.y) < 1 ? 0.25 : 1;
      let dmg = full * (1 - (d / R) * 0.65) * wall;
      if (s.id === src.sid) this.hurt(s, dmg * 0.5, { ...s0, team: -1 }, x, y); else if (src.team !== s.team) this.hurt(s, dmg, s0, x, y);
      if (W.emp && src.team !== s.team) s.stun = Math.max(s.stun, 1.5);
      else if (full > 40 && s.hp > 0 && (src.team !== s.team || s.id === src.sid)) { // up you go
        const f = 15 * (1 - d / R) + 4, u = d > 0.05 ? 1 / d : 0; s.vx = (s.x - x) * u * f; s.vy = (s.y - y) * u * f; s.fling = 0.45; s.jet = 0;
      }
    });
    for (const v of [...this.vehicles]) {
      if (v === direct || (v.alt > 0.6)) continue;
      const d = Math.max(0, hyp(v.x - x, v.y - y) - VEHICLES[v.type].r); if (d > R) continue;
      if (W.emp && (v.team !== src.team || !v.crewed)) { v.stun = W.emp; continue; }
      this.hurtVehicle(v, full * (W.at ?? 0.5) * 0.9 * (1 - (d / R) * 0.6), s0);
    }
    for (const q of [...this.deploys]) if (DEPLOYS[q.type].hp && q.hp > 0) { const d = Math.max(0, hyp(q.x - x, q.y - y) - (DEPLOYS[q.type].big || 0.4)); if (d <= R) { if (W.emp && q.team !== src.team) q.stun = W.emp; this.hurtDeploy(q, full * (1 - (d / R) * 0.5), s0); } }
    if (full >= 60) {
      const broke = this.map.dig(x, y, Math.min(3.2, R * 0.52));
      if (broke.length && full >= 80) { for (const k of broke) { this.map.breakRock(k); this.rocks.push(k); } this.nav.dirty = true; this.ev('m', broke); }
    }
    if (full > 20) {
      const c = Math.ceil(R * 0.8), seen = new Set();
      for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) {
        const d = hyp(i, j); if (d > R * 0.8) continue; const px = x + i, py = y + j; if (!this.map.inside(px, py)) continue;
        const id = this.map.prop[this.map.idx(px, py)]; if (id >= 0 && !seen.has(id)) { seen.add(id); this.hurtProp(id, full * (1 - (d / R) * 0.6)); }
      }
    }
  }
  hurtDeploy(q, dmg, src) {
    if (q.team === src.team || q.hp <= 0 || !DEPLOYS[q.type].hp) return;
    q.hp -= dmg; q.hurtT = this.time;
    if (q.hp > 0) { if (dmg > 3) this.ev('hd', q.id, Math.round(dmg), src.pid ?? -1); return; }
    this.dropDeploy(q);
    if (q.type === 'mine' || q.type === 'charge') this.explode(q.x, q.y, q.type === 'mine' ? 'mine' : 'demo', { pid: q.pid, team: q.team });
    else this.ev('x', r2(q.x), r2(q.y), WEAPONS.wreck.n);
    const kp = this.cred(src.pid); if (kp) { const v = { den: 400, core: 1500, guard: 200, turret: 75 }[q.type] || 20; kp.score += v; kp.tokens = Math.min(9999, kp.tokens + v / 4); }
    this.mode.onDeployDead?.(q, src);
  }
  addDeploy(type, x, y, team, pid = -1, extra = {}) {
    const d = DEPLOYS[type];
    const q = { id: this.nid(), type, x, y, ang: 0, team, pid, hp: d.hp, max: d.hp, life: d.life, cool: 0, age: 0, stun: 0, tgt: null, ...extra };
    q.max = q.hp || d.hp; this.deploys.push(q); return q;
  }
  dropDeploy(q) { const i = this.deploys.indexOf(q); if (i >= 0) this.deploys.splice(i, 1); }

  /* ---------------- shooting ---------------- */
  /** Runs the trigger for one weapon. Returns true on the ticks a shot leaves the barrel. */
  trigger(st, W, held, dt, reload) {
    st.cool -= dt;
    if (st.reload > 0) { st.reload -= dt; if (st.reload <= 0) { st.reload = 0; st.ammo = W.mag; } return false; }
    if ((reload && st.ammo < W.mag) || st.ammo <= 0) { if (W.reload) { st.reload = W.reload; st.n = 0; } return false; }
    if (W.burst && st.n > 0 && st.n < W.burst) held = true;
    if (!held) { if (st.cool < 0) st.cool = 0; return false; }
    if (st.cool > 0) return false;
    st.cool = Math.max(st.cool, -dt) + 1 / W.rof; st.ammo--;
    if (W.burst) { st.n++; if (st.n >= W.burst) { st.n = 0; st.cool += W.gap; } }
    return true;
  }
  shoot(w, x, y, ang, s, { air = false, tx = 0, ty = 0, spread = 1, team = s?.team, pid = s?.pid ?? -1, muzzle = 0.75 } = {}) {
    const W = WEAPONS[w];
    const src = { pid, team, sid: s?.id ?? 0, w, sname: s?.name };
    if (W.kind === 'roll') { const id = this.nid(), vx = Math.cos(ang) * W.speed, vy = Math.sin(ang) * W.speed; this.projs.push({ id, w, roll: true, x, y, vx, vy, t: W.fuse, src }); this.ev('b', id, W.n, r2(x), r2(y), r2(vx), r2(vy), W.fuse); return; }
    if (W.kind === 'sky') { const d = Math.min(26, hyp(tx - x, ty - y)), gx = x + Math.cos(ang) * d, gy = y + Math.sin(ang) * d; this.strikes.push({ t: 2, x: gx, y: gy, w, src }); this.ev('call', w, r2(gx), r2(gy), team, pid); return; }
    if (W.kind === 'lob') {
      let dx = tx - x, dy = ty - y, d = hyp(dx, dy) || 1; const m = Math.min(d, W.throwRange); dx = (dx / d) * m; dy = (dy / d) * m;
      const T = 0.4 + m / 21, id = this.nid();
      this.projs.push({ id, w, lob: true, x, y, x0: x, y0: y, tx: x + dx, ty: y + dy, t: 0, T, src });
      this.ev('l', id, W.n, r2(x), r2(y), r2(x + dx), r2(y + dy), r2(T), team);
      return;
    }
    let home = 0;
    if (air) { let bd = 9; for (const v of this.vehicles) if (v.alt > 0.5 && v.team !== team) { const d = hyp(v.x - tx, v.y - ty); if (d < bd) { bd = d; home = v.id; } } if (W.kind !== 'rocket') home = 0; }
    for (let i = 0, n = W.pellets || 1; i < n; i++) {
      const a = ang + (this.rng.next() + this.rng.next() - 1) * (W.spread || 0) * spread * (n > 1 ? 1.2 : 1);
      const id = this.nid(), sp = W.speed * (n > 1 ? this.rng.range(0.9, 1.08) : 1), px = x + Math.cos(ang) * muzzle, py = y + Math.sin(ang) * muzzle;
      this.projs.push({ id, w, x: x, y: y, ox: x, oy: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: W.range / sp, air, home, src });
      this.ev('p', id, W.n, r2(px), r2(py), r2(a), r2(sp), r2(W.range / sp), team, air ? 1 : 0, home, s?.id || 0);
    }
  }
  shards(p, a, d) {
    const id = this.nid(), T = 0.5, tx = p.x + Math.cos(a) * d, ty = p.y + Math.sin(a) * d;
    this.ev('l', id, WEAPONS.shard.n, r2(p.x), r2(p.y), r2(tx), r2(ty), T, p.src.team);
    return [{ id, w: 'shard', lob: true, x: p.x, y: p.y, x0: p.x, y0: p.y, tx, ty, t: 0, T, src: { ...p.src, w: 'shard' } }];
  }
  stepProjectiles(dt) {
    const keep = [];
    for (const p of this.projs) {
      const W = WEAPONS[p.w];
      if (p.lob) {
        p.t += dt; const f = Math.min(1, p.t / p.T); p.x = p.x0 + (p.tx - p.x0) * f; p.y = p.y0 + (p.ty - p.y0) * f;
        if (p.t < p.T + (p.w === 'shard' ? 0 : 0.25)) { keep.push(p); continue; }
        if (W.split) for (let i = 0; i < W.split; i++) { const a = (i / W.split) * 6.283 + this.rng.next(), d = this.rng.range(3, 6.5); keep.push(...this.shards(p, a, d)); }
        if (W.spawns) this.addDeploy(W.spawns, p.x, p.y, p.src.team, p.src.pid); else this.explode(p.x, p.y, p.w, p.src);
        continue;
      }
      if (p.roll) {
        stepRoll(this.map, p, dt); p.t -= dt; let near = false; this.around(p.x, p.y, 0.9, (s) => { if (s.team !== p.src.team) near = true; });
        if (p.t > 0 && !(near && p.t < W.fuse - 0.3)) keep.push(p); else { this.ev('r', p.id); this.explode(p.x, p.y, p.w, p.src); }
        continue;
      }
      if (p.home) { const v = this.vById.get(p.home); if (v) { const sp = hyp(p.vx, p.vy), a = turnTo(Math.atan2(p.vy, p.vx), Math.atan2(v.y - p.y, v.x - p.x), 2.6 * dt); p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; } }
      p.life -= dt;
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      let t = p.air ? 1 : this.map.ray(p.x, p.y, nx, ny), hit = t < 1 ? 'wall' : null, obj = null;
      const len = hyp(nx - p.x, ny - p.y) || 1e-6, ux = (nx - p.x) / len, uy = (ny - p.y) / len;
      const test = (cx, cy, r) => { const al = clamp((cx - p.x) * ux + (cy - p.y) * uy, 0, len), dd = hyp(p.x + ux * al - cx, p.y + uy * al - cy); return dd <= r ? Math.max(0, al - r * 0.5) / len : 2; };
      this.around((p.x + nx) / 2, (p.y + ny) / 2, len / 2 + 0.8, (s) => {
        if (s.team === p.src.team || s.chute > 0) return;
        if (p.air && !(s.jet > 0)) return;
        const q = test(s.x, s.y, W.kind === 'flame' ? 0.75 : W.kind === 'rocket' ? 0.6 : 0.46); if (q < t) { t = q; hit = 'soldier'; obj = s; }
      });
      for (const v of this.vehicles) {
        if (p.src.team === v.team && v.seats.some(Boolean)) continue;
        if ((v.alt > 0.5) !== !!p.air) continue;
        const d = VEHICLES[v.type]; if (hyp(v.x - p.x, v.y - p.y) > d.len + len) continue;
        if (!v.seats.some(Boolean) && p.src.team === v.home) continue;
        for (const off of d.circ) { const q = test(v.x + Math.cos(v.ang) * off, v.y + Math.sin(v.ang) * off, d.r + 0.12); if (q < t) { t = q; hit = 'vehicle'; obj = v; } }
      }
      if (!p.air) for (const q of this.deploys) { const D = DEPLOYS[q.type]; if (!D.hp || q.team === p.src.team || q.type === 'tech') continue; const z = test(q.x, q.y, D.big || 0.55); if (z < t) { t = z; hit = 'deploy'; obj = q; } }
      if (hit || p.life <= 0) {
        const hx = p.x + (nx - p.x) * t, hy = p.y + (ny - p.y) * t;
        if (hit === 'soldier') {
          let dmg = W.dmg; if (W.kind === 'bullet' && this.map.cover(obj.x, obj.y, p.ox, p.oy)) dmg *= 0.45; else if (W.kind === 'bullet' && this.map.crater[this.map.idx(obj.x, obj.y)]) dmg *= 0.7;
          if (W.burn) { obj.burn = W.burn; obj.burnBy = { ...p.src, w: 'fire' }; }
          this.hurt(obj, dmg, p.src, p.ox, p.oy);
        } else if (hit === 'vehicle') { const small = W.kind === 'bullet' || W.kind === 'flame'; this.hurtVehicle(obj, W.dmg * (W.at ?? 1) * (small ? VEHICLES[obj.type].armor : 1), p.src); this.ev('hv', obj.id, r2(hx), r2(hy), p.src.pid); }
        else if (hit === 'deploy') this.hurtDeploy(obj, W.dmg * (W.kind === 'bullet' || W.kind === 'flame' ? DEPLOYS[obj.type].soft ?? 0.8 : 1), p.src);
        else if (hit === 'wall' && (W.blast || W.dmg > 30)) { const k = this.map.idx(hx + ux * 0.3, hy + uy * 0.3), id = this.map.prop[k]; if (id >= 0) this.hurtProp(id, W.kind === 'rocket' ? W.dmg : W.dmg * 0.4); }
        if (W.blast) { this.ev('r', p.id); this.explode(hx - ux * 0.2, hy - uy * 0.2, p.w, p.src, hit === 'vehicle' || hit === 'soldier' ? obj : null); }
        else if (hit) this.ev('r', p.id, r2(hx), r2(hy), hit === 'wall' ? 0 : 1);
        continue;
      }
      p.x = nx; p.y = ny; keep.push(p);
    }
    this.projs = keep;
  }

  /* ---------------- one trooper, one tick ---------------- */
  stepSoldier(s, dt) {
    const p = this.players.get(s.pid), isLead = p && p.lead === s.id, inp = isLead ? p.inp : s.inp, K = KITS[s.kit];
    s.safe -= dt; s.stun -= dt; s.spot -= dt; s.fired -= dt; s.gcd -= dt; s.altCool -= dt;
    if (s.alt < WEAPONS[K.alt].mag) { s.altT += dt; if (s.altT > 24) { s.altT = 0; s.alt++; } }
    if (s.chute > 0) { s.chute -= dt; s.prev = inp.b; return; }
    if (s.burn > 0) { s.burn -= dt; if (this.map.groundAt(s.x, s.y) === G.DEEP || this.map.groundAt(s.x, s.y) === G.SHALLOW) s.burn = 0; this.burnTick(s, dt); if (s.hp <= 0) return; }
    const press = inp.b & ~s.prev; s.prev = inp.b;
    if (s.veh) {
      const v = this.vById.get(s.veh); if (!v) { s.veh = 0; return; }
      s.x = v.x; s.y = v.y; s.ang = v.tur;
      if (s.hp < s.max) s.hp = Math.min(s.max, s.hp + 3 * dt);
      if (isLead && s.seat === 0 && VEHICLES[v.type].fly) {
        if (press & B.GADGET && v.shift <= 0 && v.stun <= 0) this.unfold(v);
        if (press & B.ALT && v.fly && v.alt > 0.8) this.winch(v);
      }
      if (press & B.USE && isLead) this.squadExit(p, s);
      return;
    }
    moveSoldier(this.map, s, inp, dt);
    const want = Math.atan2(inp.ay - s.y, inp.ax - s.x);
    s.ang = isLead && p.bot == null ? want : turnTo(s.ang, want, 12 * dt);
    const swim = this.map.groundAt(s.x, s.y) === G.DEEP && s.jet <= 0, W = WEAPONS[s.wpn];
    if (press & B.USE && isLead && !this.mode.canUse?.(s)) { const v = this.nearVehicle(s); if (v) { this.squadEnter(p, s, v); return; } }
    s.using = !!(inp.b & B.USE);
    const armed = !swim && s.stun <= 0 && s.safe < 1.2;
    if (this.trigger(s.gun, W, armed && !!(inp.b & B.FIRE), dt, inp.b & B.RELOAD)) {
      this.shoot(s.wpn, s.x, s.y, s.ang, s, { air: !!(inp.b & B.AIR), tx: inp.ax, ty: inp.ay, spread: s.sprint ? 2 : hyp(s.vx, s.vy) > 3 ? 1.25 : 0.85 });
      s.spot = Math.max(s.spot, 1.2); s.fired = 0.15; s.safe = 0;
    }
    if (inp.b & B.ALT && armed && s.altCool <= 0) {
      if (s.special) { if (press & B.ALT) { const w = s.special.w; this.useAlt(s, w, inp, true); if (--s.special.n <= 0) s.special = null; } } else if (s.alt > 0) this.useAlt(s, K.alt, inp);
    }
    if (press & B.GADGET && s.stun <= 0) this.useGadget(s, K.gadget, inp);
    // Standing near a Wrench or a Patch is worth something.
    if (K.aura) this.around(s.x, s.y, K.aura, (o) => { if (o.team === s.team && o.hp < o.max && this.time - (o.hurtT || -9) > 1.5) o.hp = Math.min(o.max, o.hp + 7 * dt); });
    if (K.repair) for (const v of this.vehicles) if ((v.team === s.team || v.team < 0) && v.hp < VEHICLES[v.type].hp && hyp(v.x - s.x, v.y - s.y) < 4 && hyp(v.vx, v.vy) < 4) { v.hp = Math.min(VEHICLES[v.type].hp, v.hp + K.repair * dt); if (this.tick % 12 === 0) this.ev('fix', r2(v.x), r2(v.y)); break; }
    if (this.time - (s.hurtT || -99) > 7 && s.hp < s.max && s.pid >= 0) s.hp = Math.min(s.max, s.hp + 4 * dt);
  }
  burnTick(s, dt) { s.hp -= 9 * dt; s.hurtT = this.time; if (s.hp <= 0) this.kill(s, s.burnBy || { pid: -1, w: 'fire' }); }
  useAlt(s, w, inp, special) {
    const W = WEAPONS[w];
    if (W.kind === 'place') { this.addDeploy(W.dep, s.x, s.y, s.team, s.pid, W.dep === 'charge' ? { fuse: 5 } : { ang: s.ang, by: s.id }); this.ev('s', 'place', r2(s.x), r2(s.y)); }
    else this.shoot(w, s.x, s.y, s.ang, s, { air: !!(inp.b & B.AIR), tx: inp.ax, ty: inp.ay });
    if (!special) s.alt--;
    s.altCool = 1 / W.rof; s.spot = Math.max(s.spot, 1.2); s.safe = 0; s.fired = 0.15;
  }
  useGadget(s, g, inp) {
    const D = GADGETS[g];
    if (s.gcd > 0) return;
    if (g === 'jet') { if (s.en < D.energy || s.carry) return; s.en -= D.energy; s.jet = 0.85; const m = hyp(inp.mx, inp.my); const a = m > 0.2 ? Math.atan2(inp.my, inp.mx) : s.ang; s.vx = Math.cos(a) * 11; s.vy = Math.sin(a) * 11; this.ev('s', 'jet', r2(s.x), r2(s.y)); return; }
    if (this.map.groundAt(s.x, s.y) === G.DEEP) return;
    s.gcd = D.cd;
    if (g === 'smoke') { this.shoot('smoke', s.x, s.y, s.ang, s, { tx: inp.ax, ty: inp.ay }); return; }
    if (g === 'scanner') { this.addDeploy('scan', s.x, s.y, s.team, s.pid); this.ev('s', 'scan', r2(s.x), r2(s.y)); return; }
    if (D.max) { const mine = this.deploys.filter((q) => q.type === g && q.pid === s.pid && q.by === s.id); if (mine.length >= D.max) this.dropDeploy(mine[0]); }
    const p = this.map.freeSpot(s.x + Math.cos(s.ang) * 1.1, s.y + Math.sin(s.ang) * 1.1);
    this.addDeploy(g, p.x, p.y, s.team, s.pid, { ang: s.ang, by: s.id }); this.ev('s', 'place', r2(p.x), r2(p.y));
  }
  squadEnter(p, s, v) {
    if (!this.enter(s, v)) return false;
    for (const id of p.squad) { const m = this.byId.get(id); if (m && m !== s && !m.veh && p.order !== 'hold' && hyp(m.x - v.x, m.y - v.y) < 9) this.enter(m, v); }
    return true;
  }
  squadExit(p, s) { const vid = s.veh; this.leave(s); for (const id of p.squad) { const m = this.byId.get(id); if (m && m.veh === vid) this.leave(m); } p.trail = []; }
  switchSeat(s) {
    const v = this.vById.get(s.veh); if (!v) return;
    const n = v.seats.length;
    for (let i = 1; i < n; i++) {
      const j = (s.seat + i) % n, other = this.byId.get(v.seats[j]);
      if (other && other.pid !== s.pid) continue;
      v.seats[s.seat] = other ? other.id : 0; if (other) other.seat = s.seat; v.seats[j] = s.id; s.seat = j; v.crewed = !!v.seats[0]; return;
    }
  }

  /** The Strutter folds its legs and flies, or puts them down again. */
  unfold(v) {
    if (v.fly) { const f = this.map.freeSpot(v.x, v.y, 0.95, 1, 0.1); if (this.map.collide({ x: v.x, y: v.y }, 0.9, 1)) { this.ev('s', 'no', r2(f.x), r2(f.y)); return; } if (v.cargo) this.winch(v); v.fly = false; }
    else v.fly = true;
    v.shift = 1; this.ev('s', 'fold', r2(v.x), r2(v.y));
  }
  /** Pick up the friendly vehicle underneath, or set down the one being carried. */
  winch(v) {
    if (v.cargo) {
      const c = this.vById.get(v.cargo); v.cargo = 0; if (!c) return;
      const d = VEHICLES[c.type], f = this.map.freeSpot(v.x, v.y, d.r, d.swims ? 3 : 1, 9); c.carried = 0; c.x = f.x; c.y = f.y; c.vx = c.vy = 0; c.alt = 0; this.ev('s', 'drop', r2(f.x), r2(f.y)); return;
    }
    let best = null, bd = 4.5;
    for (const c of this.vehicles) { if (c === v || c.alt > 0.2 || c.carried || VEHICLES[c.type].air || (c.seats.some(Boolean) && c.team !== v.team)) continue; const d = hyp(c.x - v.x, c.y - v.y); if (d < bd) { bd = d; best = c; } }
    if (best) { v.cargo = best.id; best.carried = v.id; best.team = v.team; this.ev('s', 'winch', r2(v.x), r2(v.y)); }
  }
  build(p, k, x, y) {
    const C = BUILDS[k], s = this.lead(p); if (!C || !s || s.veh || s.stun > 0 || p.scrap < C.cost || !(x > 2 && y > 2 && x < this.map.w - 2 && y < this.map.h - 2)) return;
    const d = hyp(x - s.x, y - s.y) || 1, a = Math.atan2(y - s.y, x - s.x), r = Math.min(d, 5); x = s.x + Math.cos(a) * r; y = s.y + Math.sin(a) * r;
    if (this.map.ray(s.x, s.y, x, y) < 1) return;
    let ok = false;
    if (k === 'bags') for (const o of [-1, 0, 1]) { const px = x - Math.sin(a) * o, py = y + Math.cos(a) * o; let clash = false; this.around(Math.floor(px) + 0.5, Math.floor(py) + 0.5, 0.75, () => (clash = true)); if (!clash) ok = this.place('sandbag', px, py, a + Math.PI / 2) || ok; }
    else if (k === 'dugout') { if (this.map.solid[this.map.idx(x, y)] === 0) { this.map.dig(x, y, 1.5); this.ev('dig', r2(x), r2(y), 1.5); ok = this.map.crater[this.map.idx(x, y)] === 1; } }
    else if (k === 'nest') { const f = this.map.freeSpot(x, y, 0.85, 1, 2); ok = this.vehicles.filter((v) => v.type === 'nest').length < 16 && hyp(f.x - x, f.y - y) < 2.2; if (ok) this.spawnVehicle('nest', f.x, f.y, a, p.team); }
    else if (k === 'beacon') { const f = this.map.freeSpot(x, y); ok = this.map.groundAt(f.x, f.y) !== G.DEEP; if (ok) { for (const q of this.deploys.filter((q) => q.type === 'beacon' && q.pid === p.id)) this.dropDeploy(q); this.addDeploy('beacon', f.x, f.y, p.team, p.id); } }
    if (ok) { p.scrap -= C.cost; this.ev('s', 'place', r2(x), r2(y)); }
  }
  /** Add a prop during play and tell everyone. */
  place(t, x, y, rot) {
    if (this.built.length > 900) return false;
    rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
    const id = this.map.put(t, x, y, { rot, force: true }); if (id < 0) return false;
    this.built.push([id, t, Math.floor(x), Math.floor(y), r2(rot)]); this.nav.dirty = true; this.ev('a', id, t, Math.floor(x), Math.floor(y), r2(rot)); return true;
  }

  /* ---------------- vehicles, one tick ---------------- */
  occupantInput(v, seat) { const s = this.byId.get(v.seats[seat]); if (!s) return null; const p = this.players.get(s.pid); return p && p.lead === s.id ? p.inp : s.inp; }
  stepVehicle(v, dt) {
    const d = VEHICLES[v.type], occupied = v.seats.some(Boolean), drv = this.occupantInput(v, 0) || { mx: 0, my: 0, ax: v.x + Math.cos(v.tur) * 9, ay: v.y + Math.sin(v.tur) * 9, b: 0 };
    v.stun -= dt; v.shift -= dt; v.crewed = !!v.seats[0];
    if (v.carried) { const c = this.vById.get(v.carried); if (c && c.cargo === v.id) { v.x = c.x; v.y = c.y; v.vx = c.vx; v.vy = c.vy; v.alt = c.alt * 0.55; v.ang = turnTo(v.ang, c.ang, dt); return; } v.carried = 0; v.alt = 0; } if (v.chute > 0) { v.chute -= dt; return; }
    const sp0 = hyp(v.vx, v.vy), bump = moveVehicle(this.map, v, drv, dt);
    if (bump > 7 && !flying(d, v)) this.hurtVehicle(v, (bump - 6) * 6, { pid: -1, team: -1, w: 'world' });
    if (v.hp <= 0) return;
    // Tracks flatten fences, trees and sandbags.
    if (d.crush && sp0 > 1.5 && v.alt < 0.3) for (const off of d.circ) for (let a = 0; a < 6.28; a += 0.78) { const px = v.x + Math.cos(v.ang) * off + Math.cos(a) * d.r * 0.85, py = v.y + Math.sin(v.ang) * off + Math.sin(a) * d.r * 0.85; if (!this.map.inside(px, py)) continue; const id = this.map.prop[this.map.idx(px, py)]; if (id >= 0 && this.map.props[id].hp && PROPS_SOFT.has(this.map.props[id].t)) this.hurtProp(id, 999); }
    // Roadkill.
    if (sp0 > 4.5 && v.alt < 0.4 && occupied) for (const off of d.circ) this.around(v.x + Math.cos(v.ang) * off, v.y + Math.sin(v.ang) * off, d.r + 0.25, (s) => { if (s.team !== v.team) { const q = this.byId.get(v.seats[0]); this.hurt(s, sp0 * 13, { pid: q?.pid ?? -1, sid: q?.id, team: v.team, w: 'ram', sname: q?.name }, v.x, v.y); } });
    for (const o of this.vehicles) {
      if (o.id <= v.id || o.carried || (o.alt > 0.5) !== (v.alt > 0.5)) continue;
      const od = VEHICLES[o.type]; if (hyp(o.x - v.x, o.y - v.y) > (d.len + od.len) / 2 + 0.6) continue;
      for (const a of d.circ) for (const b of od.circ) {
        const ax = v.x + Math.cos(v.ang) * a, ay = v.y + Math.sin(v.ang) * a, bx = o.x + Math.cos(o.ang) * b, by = o.y + Math.sin(o.ang) * b, dx = bx - ax, dy = by - ay, l = hyp(dx, dy) || 0.01, over = d.r + od.r - l;
        if (over > 0) { const mv = od.hp / (od.hp + d.hp), fx = d.speed === 0 ? 0 : od.speed === 0 ? 1 : mv; v.x -= (dx / l) * over * fx; v.y -= (dy / l) * over * fx; o.x += (dx / l) * over * (1 - fx); o.y += (dy / l) * over * (1 - fx); }
      }
    }
    // Guns. An empty gunner seat falls to the driver.
    d.guns.forEach((g, i) => {
      const seat = v.seats[g.seat] ? g.seat : 0, sid = v.seats[seat], s = this.byId.get(sid); const st = v.guns[i], W = WEAPONS[g.w];
      if (!s) { this.trigger(st, W, false, dt); return; }
      if (v.fly && g.alt) return; // that trigger works the winch in the air
      const inp = this.occupantInput(v, seat), own = g.seat === 0 || seat === 0;
      const aim = Math.atan2(inp.ay - v.y, inp.ax - v.x); let ang;
      if (g.seat === 0) ang = flying(d, v) ? v.ang + clamp(angDiff(v.ang, aim), -0.45, 0.45) : v.tur; else { v.tur2 = turnTo(v.tur2, aim, 7 * dt); ang = v.tur2; }
      const held = g.alt ? inp.b & B.ALT : g.seat !== 0 && seat === 0 && d.guns[0].seat === 0 ? inp.b & B.ALT : inp.b & B.FIRE;
      if (!own && !held) { this.trigger(st, W, false, dt); return; }
      const up = flying(d, v) && v.alt < 0.5;
      if (this.trigger(st, W, !!held && v.stun <= 0 && !up, dt, false)) { this.shoot(g.w, v.x, v.y, ang, s, { air: !!(inp.b & B.AIR), tx: inp.ax, ty: inp.ay, muzzle: d.len * 0.5 }); s.spot = 1.5; s.fired = 0.15; }
    });
    for (const q of v.seats) { const s = this.byId.get(q); if (s && v.type === 'slab') s.spot = Math.max(s.spot, 0); }
    if (v.hp < d.hp * 0.22) { v.hp -= 7 * dt; if (v.hp <= 0) { this.wreck(v, v.last || { pid: -1, team: -1, w: 'world' }); return; } }
    if (!occupied) {
      v.idle += dt;
      if (flying(d, v) && v.alt > 0 && v.alt < 0.06 && this.map.at(v.x, v.y) !== S.FREE) { this.wreck(v, { pid: -1, team: -1, w: 'world' }); return; }
      if (v.fly && v.alt <= 0) v.fly = false;
      const pad = this.map.pads[v.pad];
      if (pad && v.idle > 40 && hyp(v.x - pad.x, v.y - pad.y) > 6 && !this.soldiers.some((s) => s.team === v.team && hyp(s.x - v.x, s.y - v.y) < 18)) { this.ev('w', v.id, r2(v.x), r2(v.y), d.n); this.vehicles.splice(this.vehicles.indexOf(v), 1); this.vById.delete(v.id); this.padT[v.pad] = 6; }
    }
  }

  /* ---------------- deployables ---------------- */
  stepDeploy(q, dt) {
    const D = DEPLOYS[q.type]; q.age += dt; q.life -= dt; q.stun -= dt;
    if (q.life <= 0) { this.dropDeploy(q); return; }
    if (q.fuse != null) { q.fuse -= dt; if (q.fuse <= 0) { this.dropDeploy(q); this.explode(q.x, q.y, 'demo', { pid: q.pid, team: q.team, sid: q.by }); return; } }
    if (q.type === 'mine' && q.age > 1.5) {
      let boom = this.vehicles.some((v) => v.team !== q.team && v.alt < 0.4 && v.seats.some(Boolean) && hyp(v.x - q.x, v.y - q.y) < 1.9);
      if (!boom) this.around(q.x, q.y, 1.1, (s) => { if (s.team !== q.team) boom = true; });
      if (boom) { this.dropDeploy(q); this.explode(q.x, q.y, 'mine', { pid: q.pid, team: q.team }); }
    } else if (q.type === 'medkit' || q.type === 'ammo') {
      this.around(q.x, q.y, D.r, (s) => { if (s.team !== q.team) return; if (q.type === 'medkit') s.hp = Math.min(s.max, s.hp + 15 * dt); else { s.altT += dt * 7; } });
    } else if (q.type === 'crate' && q.age > 1.2) {
      let who = null; this.around(q.x, q.y, 1.6, (s) => { if (s.team === q.team && s.pid >= 0) who = s; });
      if (who) { const op = this.players.get(who.pid); if (op) op.scrap = 100; this.around(q.x, q.y, 9, (s) => { if (s.team === q.team) { s.hp = s.max; s.alt = WEAPONS[KITS[s.kit].alt].mag; s.gcd = 0; s.gun.ammo = WEAPONS[s.wpn].mag; } }); this.dropDeploy(q); this.ev('s', 'pick', r2(q.x), r2(q.y)); }
    } else if (q.type === 'windup') { // toddles at the nearest enemy
      if (this.tick % 8 === 0) { let bd = 26; q.tgt = null; this.around(q.x, q.y, 26, (s, d) => { if (s.team !== q.team && d < bd && this.map.ray(q.x, q.y, s.x, s.y) >= 1) { bd = d; q.tgt = s; } }); for (const v of this.vehicles) { const d = hyp(v.x - q.x, v.y - q.y); if (v.team !== q.team && v.alt < 0.3 && v.seats.some(Boolean) && d < bd) { bd = d; q.tgt = v; } } }
      if (q.tgt) q.ang = turnTo(q.ang, Math.atan2(q.tgt.y - q.y, q.tgt.x - q.x), 5 * dt); q.x += Math.cos(q.ang) * 5.2 * dt; q.y += Math.sin(q.ang) * 5.2 * dt; if (this.map.collide(q, 0.35, 0)) q.ang += 2.5 * dt;
      let boom = q.life < 0.2 || (q.tgt && hyp(q.tgt.x - q.x, q.tgt.y - q.y) < (q.tgt.type ? 2.1 : 0.95)); if (boom && q.age > 0.4) { this.dropDeploy(q); this.explode(q.x, q.y, 'windup', { pid: q.pid, team: q.team, sid: q.by }); }
    } else if (q.type === 'party' && q.age > 1.6) {
      let who = null; this.around(q.x, q.y, 1.3, (s) => { if (s.pid >= 0) who = s; });
      if (who) { const w = this.rng.pick(SPECIALS); who.special = { w, n: WEAPONS[w].mag }; const p = this.players.get(who.pid); if (p) { p.scrap = Math.min(100, p.scrap + 30); if (p.lead !== who.id && this.lead(p)) { this.lead(p).special = who.special; who.special = null; } } this.dropDeploy(q); this.ev('party', who.pid, WEAPONS[w].n, r2(q.x), r2(q.y)); }
    } else if (q.type === 'scan' && this.tick % 10 === 0) this.around(q.x, q.y, D.r, (s) => { if (s.team !== q.team) s.spot = Math.max(s.spot, 1.2); });
    else if ((q.type === 'turret' || q.type === 'guard' || q.type === 'core') && q.stun <= 0) this.sentry(q, dt);
  }
  sentry(q, dt) {
    const range = q.type === 'turret' ? 20 : 24;
    if (this.tick % 9 === q.id % 9) {
      let best = null, bd = range; this.around(q.x, q.y, range, (s, d) => { if (s.team !== q.team && s.chute <= 0 && d < bd && this.map.ray(q.x, q.y, s.x, s.y) >= 1 && !this.smoked(q, s)) { bd = d; best = s; } });
      if (!best) for (const v of this.vehicles) { const d = hyp(v.x - q.x, v.y - q.y); if (v.team !== q.team && v.seats.some(Boolean) && d < bd && this.map.ray(q.x, q.y, v.x, v.y) >= 1) { bd = d; best = v; } }
      if (best !== q.tgt) { q.tgt = best; q.cool = Math.max(q.cool, 0.45); }
    }
    q.cool -= dt; const t = q.tgt; if (!t || (t.hp <= 0)) { q.tgt = null; return; }
    q.ang = turnTo(q.ang, Math.atan2(t.y - q.y, t.x - q.x), 4 * dt);
    if (q.cool <= 0 && Math.abs(angDiff(q.ang, Math.atan2(t.y - q.y, t.x - q.x))) < 0.2) {
      q.cool = q.type === 'core' ? 0.16 : q.type === 'guard' ? 0.17 : 0.13; q.n = (q.n || 0) + 1; if (q.type !== 'turret' && q.n % 9 === 0) q.cool = 1.1;
      this.shoot(q.type === 'core' ? 'plasma' : 'sentry', q.x, q.y, q.ang, null, { team: q.team, pid: q.pid, air: !!t.seats && t.alt > 0.5, tx: t.x, ty: t.y, muzzle: q.type === 'core' ? 3.2 : 0.9 });
    }
  }
  smoked(a, b) {
    for (const q of this.deploys) if (q.type === 'smoke') { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, t = clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / L, 0, 1); if (hyp(a.x + dx * t - q.x, a.y + dy * t - q.y) < DEPLOYS.smoke.r * 0.85) return true; }
    return false;
  }

  /* ---------------- commands from players ---------------- */
  command(p, c) {
    const s = this.lead(p);
    if (c.t === 'order' && ['follow', 'hold', 'attack'].includes(c.o)) { p.order = c.o; p.ox = clamp(+c.x || 0, 1, this.map.w - 1); p.oy = clamp(+c.y || 0, 1, this.map.h - 1); if (c.o === 'hold' && s) for (const id of p.squad) { const m = this.byId.get(id); if (m) { m.ai.hx = m.x; m.ai.hy = m.y; } } }
    else if (c.t === 'kit' && KITS[c.kit]) { p.kit = c.kit; p.gun = c.gun ? 1 : 0; }
    else if (c.t === 'spawn') p.spawnAt = String(c.at || 'auto').slice(0, 12);
    else if (c.t === 'deploy') p.held = !!c.hold;
    else if (c.t === 'seat' && s?.veh) this.switchSeat(s);
    else if (c.t === 'swap') { const m = this.byId.get(p.squad[(p.squad.indexOf(p.lead) + 1) % p.squad.length]); if (m && m !== s) { p.lead = m.id; m.prev = p.inp.b; p.trail = []; if (s) { s.inp = blankInput(); s.inp.ax = s.x; s.inp.ay = s.y; } } }
    else if (c.t === 'call') this.callIn(p, c.k, +c.x, +c.y);
    else if (c.t === 'build') this.build(p, c.k, +c.x, +c.y);
    else if (c.t === 'unit' && UNITS[c.k]) this.mode.buyUnit?.(p, c.k, ORDERS[c.o] ? c.o : 'capture');
    else if (c.t === 'reorder' && ORDERS[c.o]) { const u = this.players.get(+c.id); if (u?.unit && u.unit.by === p.id && s) { u.unit.order = c.o; u.unit.x = s.x; u.unit.y = s.y; u.ai.goal = null; } }
  }
  callIn(p, k, x, y) {
    const C = CALLINS[k], s = this.lead(p); if (!C || !s || p.tokens < C.cost || (this.mode.id === 'ops' && k === 'squad')) return;
    if (!C.self) { if (!(x > 2 && y > 2 && x < this.map.w - 2 && y < this.map.h - 2)) return; const d = hyp(x - s.x, y - s.y); if (d > 45) return; }
    if (k === 'squad') { if (p.squad.length >= this.opts.squad) return; while (p.squad.length < this.opts.squad) this.reinforce(p); }
    else if (k === 'sweep') { for (const e of this.soldiers) if (e.team !== p.team) e.spot = 12; }
    else if (k === 'strike') { for (let i = 0; i < 7; i++) this.strikes.push({ t: 2.2 + i * 0.28, x: x + this.rng.range(-4.5, 4.5), y: y + this.rng.range(-4.5, 4.5), w: 'strike', src: { pid: p.id, team: p.team } }); }
    else { const f = this.map.freeSpot(x, y, k === 'ride' ? 1.5 : 0.6, 1); if (k === 'drop') this.addDeploy('crate', f.x, f.y, p.team, p.id); else { const v = this.spawnVehicle('buggy', f.x, f.y, s.ang, p.team); v.chute = 1.8; } }
    p.tokens -= C.cost; this.ev('call', k, r2(x || s.x), r2(y || s.y), p.team, p.id);
  }
  reinforce(p) {
    const s = this.lead(p); if (!s) return;
    const at = this.map.freeSpot(s.x + this.rng.range(-3, 3), s.y + this.rng.range(-3, 3));
    const m = this.addSoldier({ team: p.team, pid: p.id, kit: MATES[(p.squad.length - 1 + p.id) % MATES.length], x: at.x, y: at.y, chute: 1.4 }); p.squad.push(m.id);
  }

  /* ---------------- the tick ---------------- */
  step() {
    const dt = DT; this.tick++; this.time += dt;
    this.rehash();
    if (!this.over) this.brains.think(dt);
    for (const p of this.players.values()) {
      const s = this.lead(p);
      if (s) {
        const last = p.trail[p.trail.length - 1]; if (!s.veh && (!last || hyp(last.x - s.x, last.y - s.y) > 0.9)) { p.trail.push({ x: s.x, y: s.y }); if (p.trail.length > 40) p.trail.shift(); }
        if (this.mode.reinforce && p.squad.length < this.opts.squad && this.time - (s.hurtT || -9) > 4) { p.rein -= dt; if (p.rein <= 0) { p.rein = 14; this.reinforce(p); } }
      } else if (this.mode.canRespawn(p)) { p.respawn -= dt; if (p.respawn <= 0 && !p.held && !this.over) { const at = this.mode.spawnPoint(p); if (at) { this.spawnSquad(p, at); this.mode.onSpawn?.(p); } } }
    }
    if (this.over) for (const s of this.soldiers) { s.inp.b = 0; s.inp.mx = s.inp.my = 0; }
    for (const s of [...this.soldiers]) if (s.hp > 0) this.stepSoldier(s, dt);
    // Troopers do not stand inside each other. Human-led troopers are left alone so prediction stays exact.
    for (const s of this.soldiers) { const p = this.players.get(s.pid); if (s.veh || s.jet > 0 || (p && p.bot == null && p.lead === s.id)) continue; this.around(s.x, s.y, 0.8, (o, d) => { if (o !== s && !o.veh) { const u = d > 0.01 ? 1 / d : 0, push = (0.8 - d) * 0.25; s.x += (s.x - o.x) * u * push + (d < 0.01 ? 0.05 : 0); s.y += (s.y - o.y) * u * push; } }); this.map.collide(s, 0.36, 0); }
    for (const v of [...this.vehicles]) if (this.vById.has(v.id)) this.stepVehicle(v, dt);
    this.stepProjectiles(dt);
    for (const q of [...this.deploys]) if (this.deploys.includes(q)) this.stepDeploy(q, dt);
    if (this.strikes.length) { const now = this.strikes; this.strikes = []; for (const k of now) { k.t -= dt; if (k.t <= 0) this.explode(k.x, k.y, k.w, k.src); else this.strikes.push(k); } }
    this.map.pads.forEach((p, i) => { if (this.padT[i] > 0) { this.padT[i] -= dt; if (this.padT[i] <= 0) { if (this.mode.id === 'ops' && p.team === 1) return; const v = this.spawnVehicle(p.type, p.x, p.y, p.ang, p.team, i); v.chute = 1.2; } } });
    // Bases patch people up.
    if (this.tick % 15 === 0 && this.mode.id !== 'ops') this.map.bases.forEach((b, t) => this.around(b.x, b.y, b.r + 3, (s) => { if (s.team === t) { s.hp = Math.min(s.max, s.hp + 8); s.altT += 4; const p = this.players.get(s.pid); if (p && p.lead === s.id) p.scrap = Math.min(100, p.scrap + 8); } else if (this.mode.guardBases) this.hurt(s, 18, { pid: -1, team: t, w: 'world' }, b.x, b.y); }));
    if (this.mode.id !== 'ops' && !this.over) { this.partyT -= dt; if (this.partyT <= 0) { this.partyT = 38; const f = this.map.freeSpot(this.rng.range(14, this.map.w - 14), this.rng.range(14, this.map.h - 14)); if (this.map.groundAt(f.x, f.y) !== G.DEEP) { this.addDeploy('party', f.x, f.y, -1); this.ev('call', 'party', r2(f.x), r2(f.y), -1, -1); } } }
    if (!this.over) this.mode.tick(dt);
  }
  end(winner, reason) { if (!this.over) { this.over = { winner, reason, t: this.time }; } }
}
const PROPS_SOFT = new Set(['sandbag', 'crate', 'barrel', 'palm', 'pine', 'cactus', 'wreck', 'fence', 'lamp', 'arcade', 'shelf', 'umbrella', 'window']);
