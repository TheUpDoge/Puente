// Rules for each game mode. A mode decides who may spawn where, what scores, when it ends,
// and what the bots should want.
import { hyp, clamp, r2 } from './util.js';
import { S, G } from './map.js';
import { MISSIONS } from './maps.js';
import { MODES, UNITS, VEHICLES } from './defs.js';

/** Things a mode bolts onto the map. Server and browser both call this so collision matches. */
export function fitMap(map, mode) {
  const block = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (hyp(i, j) <= r + 0.2) { const k = map.idx(x + i, y + j); map.clearCell(k); map.solid[k] = S.FULL; map.keep[k] = 1; } };
  if (mode === 'longwave') for (const b of map.bases) block(b.x, b.y, 2);
  if (map.id.startsWith('op:')) { const ms = MISSIONS[+map.id.slice(3)]; if (ms.core) block(ms.core[0], ms.core[1], 2); if (ms.hold) block(ms.hold.x, ms.hold.y, 1); }
}

const centre = (pts) => ({ x: pts.reduce((a, p) => a + p[0], 0) / pts.length, y: pts.reduce((a, p) => a + p[1], 0) / pts.length });

class Mode {
  constructor(id, w) { this.id = id; this.w = w; this.map = w.map; this.left = (w.opts.minutes || MODES[id].minutes || 60) * 60; this.score = [0, 0]; this.towers = []; this.respawnDelay = 5; this.reinforce = true; this.guardBases = true; fitMap(w.map, id); w.nav.dirty = true; }
  init() {}
  canRespawn() { return true; }
  base(team) { const b = this.map.bases[team], m = this.map, a = Math.atan2(m.h / 2 - b.y, m.w / 2 - b.x); return { x: b.x + Math.cos(a) * 5, y: b.y + Math.sin(a) * 5 }; }
  /** Every place this side may come in: [{id,name,x,y}]. The first is always home. */
  spawns(team, pid) {
    const out = [{ id: 'base', name: 'Base', ...this.base(team) }];
    for (const t of this.towers) if (t.own === team && !t.hot && (this.id !== 'longwave' || t.sup >= 9)) out.push({ id: 't' + t.i, name: t.name, x: t.x, y: t.y });
    for (const v of this.w.vehicles) if (VEHICLES[v.type].spawn && v.team === team && v.seats.some(Boolean) && !v.carried) out.push({ id: 'v' + v.id, name: 'Tour Bus', x: v.x, y: v.y });
    for (const q of this.w.deploys) if (q.type === 'beacon' && q.pid === pid) out.push({ id: 'b' + q.id, name: 'Your beacon', x: q.x, y: q.y });
    return out;
  }
  spawnPoint(p) {
    const list = this.spawns(p.team, p.id); let pick = list.find((s) => s.id === p.spawnAt);
    if (!pick) {
      const g = p.bot != null ? this.w.brains.wish(p) : null, foe = this.map.bases[1 - p.team];
      const to = g || foe; let bd = 1e9; for (const s of list) { const d = hyp(s.x - to.x, s.y - to.y) + (p.bot != null ? this.w.rng.range(0, 25) : 0); if (d < bd) { bd = d; pick = s; } }
      if (p.bot == null && list.length > 1 && this.id === 'breach') pick = list[0];
    }
    const a = this.w.rng.next() * 6.28, at = this.map.freeSpot(pick.x + Math.cos(a) * 2.5, pick.y + Math.sin(a) * 2.5); at.id = pick.id; return at;
  }
  clock(dt) { this.left -= dt; return this.left <= 0; }
  leader() { return this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1; }
  status() { return { id: this.id, left: Math.max(0, Math.round(this.left)), s: this.score.map((v) => Math.max(0, Math.ceil(v))) }; }
  reward(team, x, y, r, score, tokens) { this.w.around(x, y, r, (s) => { const p = this.w.cred(s.pid); if (s.team === team && p && p.lead === s.id) { p.score += score; p.tokens = Math.min(9999, p.tokens + tokens); } }); }

  /* Relay towers, shared by Signal War and Long Wave. */
  setTowers() { this.towers = this.map.towers.map((t, i) => ({ i, name: t.name, x: t.x, y: t.y, r: t.r, own: -1, val: 0, sup: 0, hot: false })); }
  stepTowers(dt) {
    for (const t of this.towers) {
      const n = [0, 0];
      for (const s of this.w.soldiers) if (hyp(s.x - t.x, s.y - t.y) < t.r && s.chute <= 0) { const v = s.veh && this.w.vById.get(s.veh); if (!v || v.alt < 0.3) n[s.team]++; }
      const d = n[1] - n[0]; t.n = n; t.hot = n[0] > 0 && n[1] > 0 || (t.own >= 0 && n[1 - t.own] > 0);
      if (d) t.val = clamp(t.val + Math.sign(d) * (0.06 + Math.min(4, Math.abs(d)) * 0.045) * (n[0] && n[1] ? 0.4 : 1) * dt, -1, 1);
      else if (t.own >= 0 && !t.hot) t.val += Math.sign((t.own ? 1 : -1) - t.val) * Math.min(0.05 * dt, Math.abs((t.own ? 1 : -1) - t.val));
      const was = t.own;
      if (t.own === 0 && t.val >= 0) t.own = -1; else if (t.own === 1 && t.val <= 0) t.own = -1;
      if (t.val <= -1 && t.own !== 0) t.own = 0; else if (t.val >= 1 && t.own !== 1) t.own = 1;
      if (t.own !== was) { this.w.ev('t', t.i, t.own, was); if (t.own >= 0) { t.sup = 30; this.reward(t.own, t.x, t.y, t.r + 1, 200, 60); } }
    }
  }
  held(team) { return this.towers.filter((t) => t.own === team).length; }
  towerGoals(team) { return this.towers.map((t) => ({ k: 'take', x: t.x, y: t.y, r: t.r * 0.7, t, w: t.own === team ? (t.hot ? 1.5 : t.val * (team ? 1 : -1) < 0.95 ? 0.8 : 0.14) : t.own < 0 ? 1.7 : 1.15 })); }
  towerStatus() { return this.towers.map((t) => [t.own, r2(t.val), t.hot ? 1 : 0, Math.round(t.sup)]); }
}

class Signal extends Mode {
  init() { this.setTowers(); const n = this.w.opts.tickets || 350; this.score = [n, n]; this.max = n; }
  tick(dt) {
    this.stepTowers(dt); const d = this.held(0) - this.held(1);
    if (d > 0) this.score[1] -= d * 0.34 * dt; else if (d < 0) this.score[0] += d * 0.34 * dt;
    if (this.score[0] <= 0) this.w.end(1, 'Flamingo ran out of bandwidth'); else if (this.score[1] <= 0) this.w.end(0, 'Tide ran out of bandwidth');
    else if (this.clock(dt)) this.w.end(this.leader(), 'Time is up');
  }
  onKill(s) { this.score[s.team] -= 0.5; }
  goals(team) { return this.towerGoals(team); }
  status() { return { ...super.status(), max: this.max, tw: this.towerStatus() }; }
}

class LongWave extends Mode {
  init() {
    this.setTowers(); this.respawnDelay = 6; this.guardBases = false; this.killPay = 8;
    this.hq = this.map.bases.map((b, team) => this.w.addDeploy('hq', b.x, b.y, team));
    this.map.bases.forEach((b, team) => { for (const o of [-1, 1]) { const a = Math.atan2(this.map.h / 2 - b.y, this.map.w / 2 - b.x) + o * 0.9, f = this.map.freeSpot(b.x + Math.cos(a) * 7, b.y + Math.sin(a) * 7, 0.8, 1); this.w.addDeploy('guard', f.x, f.y, team, -1, { hp: 420 }); } });
  }
  tick(dt) {
    this.stepTowers(dt);
    for (const p of this.w.players.values()) if (!p.unit) p.tokens = Math.min(9999, p.tokens + (1.2 + 0.75 * this.held(p.team)) * dt);
    for (const t of this.towers) if (t.own >= 0) {
      t.sup = Math.min(100, t.sup + 0.3 * dt);
      if (this.w.tick % 15 === 0 && t.sup > 1 && !t.hot) this.w.around(t.x, t.y, t.r, (s) => { if (s.team === t.own) { s.hp = Math.min(s.max, s.hp + 4); s.altT += 2; const p = this.w.players.get(s.pid); if (p && p.lead === s.id) p.scrap = Math.min(100, p.scrap + 4); } });
    }
    for (const v of this.w.vehicles) if (v.type === 'hauler' && v.seats.some(Boolean) && !v.carried) {
      const b = this.map.bases[v.team]; if (hyp(b.x - v.x, b.y - v.y) < 17) v.sup = Math.min(60, v.sup + 14 * dt);
      else for (const t of this.towers) if (t.own === v.team && v.sup > 0 && t.sup < 100 && hyp(t.x - v.x, t.y - v.y) < t.r + 4) { const q = Math.min(18 * dt, v.sup, 100 - t.sup); v.sup -= q; t.sup += q; const s = this.w.byId.get(v.seats[0]), p = s && this.w.cred(s.pid); if (p) { p.tokens += q * 1.4; p.score += q * 3; } }
    }
    this.score = this.hq.map((q) => Math.max(0, (q.hp / q.max) * 100));
    if (this.clock(dt)) this.w.end(this.leader(), 'Time is up: the healthier headquarters wins');
    for (const p of [...this.w.players.values()]) if (p.unit && !p.squad.length) this.w.players.delete(p.id);
  }
  onDeployDead(q) { if (q.type === 'hq') this.w.end(1 - q.team, q.team ? 'Tide headquarters is off the air' : 'Flamingo headquarters is off the air'); }
  onSpawn(p) { const id = p.lastSpawn; if (id?.[0] === 't') this.towers[+id.slice(1)].sup -= 3 * p.squad.length; }
  spawnPoint(p) { const at = super.spawnPoint(p); p.lastSpawn = at.id; return at; }
  canRespawn(p) { return !p.unit; }
  units(pid) { return [...this.w.players.values()].filter((u) => u.unit?.by === pid); }
  buyUnit(p, k, o) {
    const U = UNITS[k], w = this.w; if (p.tokens < U.cost || p.unit) return false;
    if (this.units(p.id).length >= 6 || [...w.players.values()].filter((u) => u.unit && u.team === p.team).length >= 9) return false;
    p.tokens -= U.cost;
    const u = w.addPlayer({ name: U.name, team: p.team, bot: w.opts.skill, kit: U.squad[0], roster: U.squad.map((kit) => ({ kit })) });
    const s = w.lead(p), order = U.order || o; u.unit = { by: p.id, k, order, x: s?.x ?? 0, y: s?.y ?? 0 };
    const b = this.base(p.team), at = this.map.freeSpot(b.x + w.rng.range(-3, 3), b.y + w.rng.range(-3, 3), U.veh ? 1.5 : 0.45, U.veh ? 1 : 0);
    w.spawnSquad(u, at);
    if (U.veh) { const f = this.map.freeSpot(at.x, at.y, VEHICLES[U.veh].r + 0.2, 1), v = w.spawnVehicle(U.veh, f.x, f.y, Math.atan2(this.map.h / 2 - f.y, this.map.w / 2 - f.x), p.team); v.unit = u.id; for (const id of u.squad) w.enter(w.byId.get(id), v); }
    w.ev('unit', p.id, k); return true;
  }
  goals(team, p) {
    const w = this.w, foe = this.hq[1 - team], mine = this.hq[team], lead = this.held(team), list = this.towerGoals(team), u = p?.unit;
    const assault = { k: 'wreck', x: foe.x, y: foe.y, r: 17, q: foe, w: lead >= 3 ? 1.5 + (lead - 3) * 0.8 : 0.12 };
    if (u) {
      if (u.order === 'guard') return [{ k: 'take', x: u.x, y: u.y, r: 5, w: 1, stay: true }];
      if (u.order === 'assault') return [{ ...assault, w: 1 }];
      if (u.order === 'haul') return [{ k: 'haul', x: mine.x, y: mine.y, r: 6, w: 1 }];
      return list;
    }
    if (mine.hurtT && w.time - mine.hurtT < 6) list.push({ k: 'take', x: mine.x, y: mine.y, r: 12, w: 2.2 });
    list.push(assault); return list;
  }
  status() { return { ...super.status(), tw: this.towerStatus() }; }
}

class Breach extends Mode {
  init() { this.respawnDelay = 6; this.stage = 0; this.links = this.map.sectors.flatMap((s, i) => s.map(([x, y]) => ({ s: i, x, y, st: 0, prog: 0, fuse: 0 }))); this.score = [this.w.opts.tickets || 90, this.map.sectors.length * 2]; this.max = this.score[0]; }
  live() { return this.links.filter((l) => l.s === this.stage && l.st < 2); }
  spawns(team, pid) {
    const sec = this.map.sectors, i = this.stage, out = [];
    if (team === 0) out.push(i ? { id: 'fwd', name: 'Forward line', ...centre([sec[i - 1][0]]) } : { id: 'base', name: 'Base', ...this.base(0) });
    else out.push(i + 1 < sec.length ? { id: 'fwd', name: 'Fallback line', ...centre([sec[i + 1][0]]) } : { id: 'base', name: 'Base', ...this.base(1) });
    return out.concat(super.spawns(team, pid).filter((s) => s.id[0] === 'b' && s.id !== 'base' || s.id[0] === 'v'));
  }
  canUse(s) { return this.live().some((l) => hyp(l.x - s.x, l.y - s.y) < 2.8 && (s.team === 0 ? l.st === 0 : l.st === 1)); }
  tick(dt) {
    for (const l of this.live()) {
      let who = null; this.w.around(l.x, l.y, 2.8, (s) => { if (s.using && s.stun <= 0 && (s.team === 0 ? l.st === 0 : l.st === 1)) who = s; });
      l.prog = who ? l.prog + dt / (who.team ? 4 : 3) : Math.max(0, l.prog - dt);
      if (l.prog >= 1) { l.prog = 0; l.st = l.st ? 0 : 1; l.fuse = 22; this.w.ev('u', this.links.indexOf(l), l.st); this.reward(who.team, l.x, l.y, 5, 250, 80); }
      if (l.st === 1) { l.fuse -= dt; if (l.fuse <= 0) { l.st = 2; this.score[1]--; this.w.explode(l.x, l.y, 'demo', { pid: -1, team: 0 }); this.w.ev('u', this.links.indexOf(l), 2); this.reward(0, l.x, l.y, 20, 200, 60); } }
    }
    if (!this.live().length) { this.stage++; if (this.stage >= this.map.sectors.length) { this.w.end(0, 'Every uplink is down'); return; } this.score[0] += 35; this.w.ev('stage', this.stage); }
    if (this.score[0] <= 0 && !this.live().some((l) => l.st === 1)) this.w.end(1, 'Flamingo ran out of troopers'); else if (this.clock(dt)) this.w.end(1, 'The line held');
  }
  onKill(s) { if (s.team === 0) this.score[0] -= 0.4; }
  goals(team) { return this.live().map((l) => (team === 0 ? (l.st === 0 ? { k: 'use', x: l.x, y: l.y, r: 1.6, w: 1.4 } : { k: 'take', x: l.x, y: l.y, r: 7, w: 0.9 }) : l.st === 1 ? { k: 'use', x: l.x, y: l.y, r: 1.6, w: 3 } : { k: 'take', x: l.x, y: l.y, r: 9, w: 1 })); }
  status() { return { ...super.status(), max: this.max, stage: this.stage, up: this.links.map((l) => [l.x, l.y, l.s, l.st, r2(l.prog), Math.ceil(l.fuse)]) }; }
}

class TapeRun extends Mode {
  init() { this.guardBases = false; this.respawnDelay = 9; this.goal = this.w.opts.target || 3; this.tapes = this.map.tapes.map((t, team) => ({ team, hx: t.x, hy: t.y, x: t.x, y: t.y, st: 0, by: 0, t: 0 })); }
  tick(dt) {
    for (const t of this.tapes) {
      if (t.st === 1) {
        const s = this.w.byId.get(t.by); if (!s || s.hp <= 0) { this.drop(t); continue; }
        t.x = s.x; t.y = s.y; s.spot = 1; const own = this.tapes[s.team];
        if (hyp(own.hx - s.x, own.hy - s.y) < 2) { s.carry = 0; this.home(t); this.score[s.team]++; const p = this.w.cred(s.pid); if (p) { p.score += 500; p.tokens += 200; p.caps = (p.caps || 0) + 1; } this.w.ev('tape', 'score', s.team, s.name); if (this.score[s.team] >= this.goal) this.w.end(s.team, 'Three tapes home'); }
        continue;
      }
      if (t.st === 2) { t.t -= dt; if (t.t <= 0) { this.home(t); this.w.ev('tape', 'back', t.team, ''); } }
      this.w.around(t.x, t.y, 1.3, (s) => {
        if (s.chute > 0 || t.st === 1) return;
        if (s.team !== t.team) { t.st = 1; t.by = s.id; s.carry = 1; s.jet = 0; this.w.ev('tape', 'taken', t.team, s.name); } else if (t.st === 2) { this.home(t); const p = this.w.cred(s.pid); if (p) { p.score += 150; p.tokens += 40; } this.w.ev('tape', 'back', t.team, s.name); }
      });
    }
    if (this.clock(dt)) this.w.end(this.leader(), 'Time is up');
  }
  home(t) { t.st = 0; t.by = 0; t.x = t.hx; t.y = t.hy; }
  drop(t) { t.st = 2; t.by = 0; t.t = 18; this.w.ev('tape', 'dropped', t.team, ''); }
  onKill(s) { for (const t of this.tapes) if (t.st === 1 && t.by === s.id) { t.x = s.x; t.y = s.y; this.drop(t); } }
  goals(team, p) {
    const own = this.tapes[team], foe = this.tapes[1 - team], lead = p && this.w.lead(p);
    if (lead?.carry) return [{ k: 'take', x: own.hx, y: own.hy, r: 1.2, w: 9 }];
    const guard = p && (p.id >> 1) % 6 === 1, steal = { k: 'take', x: foe.x, y: foe.y, r: foe.st === 1 ? 5 : 0.8, w: 1.5 }; // one commander stays home
    // Once we carry theirs, only the guards escort it. Everyone else goes after the one they took.
    if (own.st && foe.st === 1) return guard ? [steal] : [{ k: 'take', x: own.x, y: own.y, r: 0.8, w: 1.9 }];
    if (own.st && !guard) return [steal, { k: 'take', x: own.x, y: own.y, r: 0.8, w: 1.9 }];
    return guard ? [{ k: 'take', x: own.x, y: own.y, r: own.st ? 0.8 : 8, w: 1 }] : [steal];
  }
  status() { return { ...super.status(), goal: this.goal, tp: this.tapes.map((t) => [r2(t.x), r2(t.y), t.st]) }; }
}

class Skirmish extends Mode {
  init() { this.goal = this.w.opts.target || 200; this.respawnDelay = 4; }
  onKill(s, src) { if (src.team === 0 || src.team === 1) { if (src.team !== s.team) { this.score[src.team]++; if (this.score[src.team] >= this.goal) this.w.end(src.team, 'Kill target reached'); } } }
  tick(dt) { if (this.clock(dt)) this.w.end(this.leader(), 'Time is up'); }
  spawnPoint(p) { // away from the enemy, not too far from the fight
    const w = this.w, foes = w.soldiers.filter((s) => s.team !== p.team), pals = w.soldiers.filter((s) => s.team === p.team);
    let best = null, bs = -1e9;
    for (let i = 0; i < 14; i++) { const f = i ? this.map.freeSpot(w.rng.range(8, this.map.w - 8), w.rng.range(8, this.map.h - 8)) : this.base(p.team); if (this.map.groundAt(f.x, f.y) === G.DEEP) continue; let near = 99, pal = 60; for (const s of foes) near = Math.min(near, hyp(s.x - f.x, s.y - f.y)); for (const s of pals) pal = Math.min(pal, hyp(s.x - f.x, s.y - f.y)); const sc = Math.min(near, 34) * 2 - Math.max(0, near - 48) * 0.7 - pal * 0.5; if (sc > bs) { bs = sc; best = f; } }
    return best || this.base(p.team);
  }
  spawns(team) { return [{ id: 'auto', name: 'Anywhere quiet', ...this.base(team) }]; }
  goals(team, p) { const s = p && this.w.lead(p), foes = this.w.soldiers.filter((q) => q.team !== team); if (!foes.length) return [{ k: 'take', x: this.map.w / 2, y: this.map.h / 2, r: 12, w: 1 }]; let b = foes[0], bd = 1e9; for (const f of foes) { const d = s ? hyp(f.x - s.x, f.y - s.y) + this.w.rng.range(0, 14) : 0; if (d < bd) { bd = d; b = f; } } return [{ k: 'take', x: b.x, y: b.y, r: 6, w: 1 }]; }
  status() { return { ...super.status(), goal: this.goal }; }
}

/* The campaign. Humans (and any bot wingmen) are side 0; the Static are side 1. */
class Ops extends Mode {
  init() {
    const w = this.w, ms = (this.ms = MISSIONS[w.opts.mission]); this.reinforce = false; this.guardBases = false; this.left = 60 * 60; this.fails = 0; this.foeDmg = [0.4, 0.6, 0.85, 1.1][w.opts.skill] ?? 0.6;
    const hp = [30, 42, 55, 70][w.opts.skill] || 42; this.foeHp = hp; this.done = ms.goals.map(() => 0); this.home = 0; this.wave = 0; this.waveT = 6; this.armour = [];
    for (const [n, x, y, kit, mood] of ms.foes) for (let i = 0; i < n; i++) this.foe(x + w.rng.range(-3, 3), y + w.rng.range(-3, 3), kit, mood);
    if (!ms.hold) for (let i = 0, k = 3 + Math.floor(w.opts.mission / 2); i < k; i++) for (let t = 0; t < 30; t++) { // roaming patrols
      const x = w.rng.range(6, this.map.w - 6), y = w.rng.range(6, this.map.h - 6), f = this.map.freeSpot(x, y);
      if (hyp(f.x - ms.start[0], f.y - ms.start[1]) < 32 || this.map.groundAt(f.x, f.y) === G.DEEP || (w.opts.mission === 4 && i > 1)) continue;
      for (let j = 0, n = w.rng.int(2, 3); j < n; j++) this.foe(f.x + j, f.y, w.rng.pick(['vanguard', 'vanguard', 'breaker', 'longshot']), 'patrol'); break;
    }
    this.lives = [3, 2, 1, 0][w.opts.skill] ?? 1;
    this.dens = (ms.dens || []).map(([x, y]) => w.addDeploy('den', x, y, 1, -1, { next: 5 }));
    for (const [x, y] of ms.guns || []) w.addDeploy('guard', x, y, 1, -1, { ang: 2.4 });
    this.techs = (ms.techs || []).map(([x, y]) => { const f = this.map.freeSpot(x, y); return w.addDeploy('tech', f.x, f.y, 0, -1, { with: 0 }); });
    if (ms.core) this.core = w.addDeploy('core', ms.core[0], ms.core[1], 1, -1, { next: 8 });
    if (ms.hold) this.box = w.addDeploy('hq', ms.hold.x, ms.hold.y, 0, -1, { hp: 3200 });
    if (ms.hold) for (const [dx, dy] of [[-10, -6], [10, 6]]) w.addDeploy('guard', ms.hold.x + dx, ms.hold.y + dy, 0, -1, { hp: 500 });
    for (const v of w.vehicles) if (v.team === 1) { const s = this.foe(v.x, v.y, 'vanguard', 'guard'); w.enter(s, v); if (VEHICLES[v.type].guns.some((g) => g.seat === 1)) w.enter(this.foe(v.x, v.y, 'vanguard', 'guard'), v); if (['slab', 'strutter'].includes(v.type)) this.armour.push(v.id); }
    this.total = this.foes().length;
  }
  foes() { return this.w.soldiers.filter((s) => s.team === 1); }
  foe(x, y, kit, mood) {
    const w = this.w, f = this.map.freeSpot(x, y), s = w.addSoldier({ team: 1, kit, x: f.x, y: f.y, hp: this.foeHp * (kit === 'heavy' ? 1.6 : 1), name: 'Static' });
    s.ai = { mood, hx: f.x, hy: f.y, foe: true }; return s;
  }
  canRespawn(p) { return !p.spawned || (p.used || 0) < this.lives; }
  onSpawn(p) { if (p.first) { p.used = (p.used || 0) + 1; this.w.ev('reserve', p.id); } else p.first = true; p.roster = [{ kit: p.kit }, { kit: 'patch' }, { kit: 'vanguard' }]; }
  spawnPoint(p) { const b = this.map.bases[0], n = [...this.w.players.keys()].indexOf(p.id); return this.map.freeSpot(b.x + (n % 2) * 3, b.y - (n >> 1) * 3); }
  spawns() { return [{ id: 'base', name: 'Landing', x: this.map.bases[0].x, y: this.map.bases[0].y }]; }
  denTick(q, dt, cap) {
    const w = this.w; q.next -= dt; if (q.next > 0 || q.stun > 0) return;
    q.next = this.core === q ? 5.5 : 8.5 - Math.min(3, w.opts.skill); if (this.foes().filter((s) => s.ai.den === q.id).length >= cap) return;
    const near = w.soldiers.some((s) => s.team === 0 && hyp(s.x - q.x, s.y - q.y) < 62); if (!near) return;
    const a = w.rng.next() * 6.28, s = this.foe(q.x + Math.cos(a) * 3.4, q.y + Math.sin(a) * 3.4, w.rng.pick(['vanguard', 'vanguard', 'vanguard', 'breaker', 'heavy']), w.rng.chance(0.55) ? 'hunt' : 'guard'); s.ai.den = q.id; w.ev('s', 'den', r2(q.x), r2(q.y));
  }
  tick(dt) {
    const w = this.w, ms = this.ms; this.left -= dt; this.t = (this.t || 0) + dt;
    for (const q of w.deploys) if (q.type === 'den') this.denTick(q, dt, 5); if (this.core?.hp > 0) this.denTick(this.core, dt, 9);
    if (this.techs.length) this.stepTechs(dt);
    if (ms.hold) {
      this.hold = Math.max(0, ms.hold.secs - this.t); this.waveT -= dt;
      if (this.waveT <= 0 && this.hold > 8) { this.wave++; this.waveT = Math.max(13, 22 - this.wave); const n = Math.min(9, 3 + Math.floor(this.wave * 0.7) + w.opts.skill), side = ms.waves[this.wave % ms.waves.length], alt = ms.waves[(this.wave * 3 + 1) % ms.waves.length]; if (this.foes().length < 26) for (let i = 0; i < n; i++) { const at = this.wave > 4 && i % 2 ? alt : side; this.foe(at[0] + w.rng.range(-3, 3), at[1] + w.rng.range(-3, 3), w.rng.pick(['vanguard', 'vanguard', 'breaker', 'heavy', 'vanguard']), 'hunt').ai.box = true; } w.ev('wave', this.wave); }
      if (this.box.hp <= 0) return w.end(1, 'The transmitter is gone'); if (this.hold <= 0) this.done[0] = 1;
    }
    if (ms.kill && this.t > 1) this.done[0] = this.foes().length === 0 ? 1 : 0;
    if (ms.dens && !ms.core) this.done[0] = this.dens.every((q) => q.hp <= 0) ? 1 : 0;
    if (ms.armor) this.done[1] = this.armour.every((id) => !w.vById.has(id) || w.vById.get(id).team === 0) ? 1 : 0;
    if (ms.core) this.done[0] = this.core.hp <= 0 ? 1 : 0;
    if (ms.techs) { this.done[0] = this.home >= ms.need ? 1 : 0; const alive = this.techs.filter((q) => q.hp > 0).length; if (alive < ms.need) return w.end(1, 'Too many techs were lost'); }
    if (this.done.every(Boolean)) { this.winT = (this.winT || 0) + dt; if (this.winT > 1.2) w.end(0, 'Mission complete'); }
    else if ([...w.players.values()].every((p) => p.spawned && !p.squad.length && !this.canRespawn(p)) && w.players.size) { this.fails += dt; if (this.fails > 1.5) w.end(1, 'Your squad is gone'); }
  }
  stepTechs(dt) {
    const w = this.w, ex = this.ms.extract;
    for (const q of this.techs) {
      if (q.hp <= 0 || q.safe) continue;
      if (!q.with) { w.around(q.x, q.y, 2.2, (s) => { if (s.team === 0 && !q.with) { q.with = s.id; w.ev('tech', 'found', r2(q.x), r2(q.y)); } }); continue; }
      let s = w.byId.get(q.with); if (!s) { const alt = w.soldiers.find((o) => o.team === 0); if (!alt) { q.with = 0; continue; } q.with = alt.id; s = alt; }
      if (hyp(q.x - ex[0], q.y - ex[1]) < 5) { q.safe = true; this.home++; w.dropDeploy(q); w.ev('tech', 'home', r2(q.x), r2(q.y)); continue; }
      const d = hyp(s.x - q.x, s.y - q.y); if (s.veh && d < 4) { q.x = s.x; q.y = s.y; continue; }
      if (d < 2.2) continue;
      if (!q.path || q.pt < w.time) { q.path = this.map.ray(q.x, q.y, s.x, s.y) >= 1 && d < 8 ? [{ x: s.x, y: s.y }] : w.nav.find(q.x, q.y, s.x, s.y) || [{ x: s.x, y: s.y }]; q.pt = w.time + 0.7; }
      while (q.path.length > 1 && hyp(q.path[0].x - q.x, q.path[0].y - q.y) < 0.7) q.path.shift();
      const n = q.path[0], l = hyp(n.x - q.x, n.y - q.y) || 1; q.ang = Math.atan2(n.y - q.y, n.x - q.x); q.x += ((n.x - q.x) / l) * 5.7 * dt; q.y += ((n.y - q.y) / l) * 5.7 * dt; this.map.collide(q, 0.36, 0);
    }
  }
  goals(team, p) {
    const w = this.w, s = w.lead(p), g = [], ms = this.ms;
    if (this.techs.length) { const loose = this.techs.filter((q) => q.hp > 0 && !q.safe && !q.with); if (loose.length) for (const q of loose) g.push({ k: 'take', x: q.x, y: q.y, r: 1, w: 1 }); else g.push({ k: 'take', x: ms.extract[0], y: ms.extract[1], r: 2, w: 1 }); }
    if (ms.hold) g.push({ k: 'take', x: ms.hold.x, y: ms.hold.y, r: 9, w: 1 });
    for (const q of w.deploys) if (q.type === 'den' && q.team === 1 && (!ms.core || hyp(q.x - (s?.x || 0), q.y - (s?.y || 0)) < 30)) g.push({ k: 'wreck', x: q.x, y: q.y, r: 12, q, w: 1 });
    if (this.core?.hp > 0) g.push({ k: 'wreck', x: this.core.x, y: this.core.y, r: 15, q: this.core, w: 0.8 });
    if (ms.armor && !g.length) for (const id of this.armour) { const v = w.vById.get(id); if (v) g.push({ k: 'take', x: v.x, y: v.y, r: 12, w: 1 }); }
    if (!g.length) for (const f of this.foes()) g.push({ k: 'take', x: f.x, y: f.y, r: 9, w: 1 });
    return g.length ? g : [{ k: 'take', x: this.map.bases[0].x, y: this.map.bases[0].y, r: 5, w: 1 }];
  }
  status() {
    const ms = this.ms, prog = ms.goals.map((t, i) => {
      if (ms.kill) return `${this.total - Math.min(this.total, this.foes().length)}/${this.total}`; if (ms.hold) return `${Math.ceil(this.hold ?? ms.hold.secs)}s`; if (ms.techs) return `${this.home}/${ms.need}`;
      if (i === 1) return `${this.armour.filter((id) => !this.w.vById.has(id) || this.w.vById.get(id).team === 0).length}/${this.armour.length}`; if (ms.core) return `${Math.ceil((this.core.hp / this.core.max) * 100)}%`; return `${this.dens.filter((q) => q.hp <= 0).length}/${this.dens.length}`;
    });
    const marks = []; if (ms.extract) marks.push([ms.extract[0], ms.extract[1], 'Extract']); if (ms.techs) for (const q of this.techs) if (q.hp > 0 && !q.safe && !q.with) marks.push([r2(q.x), r2(q.y), 'Tech']);
    for (const q of this.w.deploys) if (q.type === 'den' || q.type === 'core') marks.push([q.x, q.y, q.type === 'core' ? 'Core' : 'Den']);
    if (ms.kill && this.foes().length <= 4) for (const f of this.foes()) marks.push([r2(f.x), r2(f.y), 'Static']);
    if (ms.armor) for (const id of this.armour) { const v = this.w.vById.get(id); if (v && v.team === 1) marks.push([r2(v.x), r2(v.y), 'Armour']); }
    if (ms.hold) marks.push([ms.hold.x, ms.hold.y, 'Transmitter']);
    return { ...super.status(), goals: ms.goals.map((t, i) => [t, prog[i], this.done[i]]), marks, box: this.box ? r2(this.box.hp / this.box.max) : undefined };
  }
}

export function makeMode(id, w) { return new { signal: Signal, longwave: LongWave, breach: Breach, tape: TapeRun, skirmish: Skirmish, ops: Ops }[id](id, w); }
