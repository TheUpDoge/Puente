// Everyone who is not a human hand on a mouse: bot commanders, the troopers that follow a leader,
// bought units, and the Static garrison in the campaign. They all act by filling in the same input
// frame a player sends, so bots can never do anything a person could not.
import { hyp, clamp, angDiff } from './util.js';
import { G } from './map.js';
import { B, WEAPONS, KITS, VEHICLES, DEPLOYS, SKILLS, UNITS } from './defs.js';
import { vehicleMode, flying } from './move.js';

const TARGETS = new Set(['turret', 'guard', 'den', 'core', 'hq', 'beacon']);
const RIDES = new Set(['buggy', 'hauler', 'skimmer']);

export class Brains {
  constructor(w) { this.w = w; this.budget = 0; }
  think(dt) {
    const w = this.w; this.budget = 4; this.dt = dt;
    for (const p of [...w.players.values()]) if (p.bot != null) this.commander(p);
    for (const s of [...w.soldiers]) {
      if (!w.byId.has(s.id) || s.chute > 0) continue;
      const p = w.players.get(s.pid);
      if (!p) this.garrison(s); else if (p.lead !== s.id) this.follower(s, p); else if (p.bot == null) this.scan(s, 26);
    }
  }
  skill(s) { const p = this.w.players.get(s.pid); return SKILLS[p ? p.bot ?? 2 : Math.max(0, this.w.opts.skill - 1)] || SKILLS[1]; }

  /* ---------------- eyes ---------------- */
  scan(s, reach) {
    const w = this.w, a = s.ai;
    if (a.tgt && (!(a.tgt.hp > 0) || (a.tgt.seats && (!a.tgt.seats.some(Boolean) || a.tgt.team === s.team)) || (a.tgt.kit && !w.byId.has(a.tgt.id)) || a.tgt.veh)) a.tgt = null;
    if ((w.tick + s.id) % 8) return a.tgt;
    const v = s.veh && w.vById.get(s.veh), x = s.x, y = s.y, up = v && v.alt > 0.5, K = KITS[s.kit], armed = v ? true : K.alt === 'rocket' || K.alt === 'emp' || WEAPONS[s.wpn].at > 1;
    let best = null, bs = 1e9;
    w.around(x, y, reach, (o, d) => {
      if (o.team === s.team || o.chute > 0) return; let sc = d * (o.id === a.tgt?.id ? 0.75 : 1) * (o.carry ? 0.5 : 1); if (sc >= bs) return;
      if (up ? false : !w.map.sees(x, y, o.x, o.y) || w.smoked(s, o)) return; bs = sc; best = o;
    });
    for (const o of w.vehicles) { if (o.team === s.team || !o.seats.some(Boolean) || o.carried) continue; const d = hyp(o.x - x, o.y - y); if (d > reach * 1.15) continue; const sc = d * (armed ? 0.7 : VEHICLES[o.type].armor < 0.2 ? 2.2 : 1.2) * (o === a.tgt ? 0.75 : 1); if (sc < bs && (o.alt > 0.5 || up || w.map.sees(x, y, o.x, o.y))) { bs = sc; best = o; } }
    if (!best) for (const o of w.deploys) if (o.team !== s.team && o.team >= 0 && TARGETS.has(o.type) && o.hp > 0) { const R = (DEPLOYS[o.type].big || 0.5) + 0.6, d = hyp(o.x - x, o.y - y); if (d > reach * 0.9) continue; const f = Math.max(0, d - R) / (d || 1); if (d * 1.5 < bs && (up || w.map.ray(x, y, x + (o.x - x) * f, y + (o.y - y) * f) >= 1)) { bs = d * 1.5; best = o; } }
    if (best) { if (best !== a.tgt) a.seen = w.time; a.last = w.time; a.lx = best.x; a.ly = best.y; if (best.spot !== undefined) best.spot = Math.max(best.spot, 1.2); if (best.seats) for (const q of best.seats) { const o = w.byId.get(q); if (o) o.spot = Math.max(o.spot, 1.2); } }
    a.tgt = best; return best;
  }

  /* ---------------- hands ---------------- */
  /** Aim at the current target and decide whether to pull the trigger. */
  fight(s, inp, speed, range) {
    const w = this.w, a = s.ai, t = a.tgt, K = this.skill(s); if (!t) return 1e9;
    const d = hyp(t.x - s.x, t.y - s.y), lead = Math.min(0.9, d / speed);
    if (!(a.et > w.time)) { a.et = w.time + w.rng.range(0.25, 0.5); const e = K.err * d * (hyp(s.vx, s.vy) > 3 ? 1.3 : 1); a.ex = (w.rng.next() * 2 - 1) * e; a.ey = (w.rng.next() * 2 - 1) * e; a.burst = w.rng.chance(K.fire); }
    inp.ax = t.x + (t.vx || 0) * lead + a.ex; inp.ay = t.y + (t.vy || 0) * lead + a.ey;
    const facing = Math.abs(angDiff(s.veh ? (this.w.vById.get(s.veh)?.tur ?? s.ang) : s.ang, Math.atan2(inp.ay - s.y, inp.ax - s.x))) < 0.35;
    if (t.seats && t.alt > 0.5) inp.b |= B.AIR;
    if (w.time - a.seen > K.react && d < range && (facing || s.seat > 0) && (a.burst || d < 7)) inp.b |= B.FIRE;
    return d;
  }
  extras(s, inp, d) {
    const w = this.w, a = s.ai, t = a.tgt, K = KITS[s.kit], K2 = this.skill(s); if (s.gcd > 0 && s.alt <= 0 && !s.special) return;
    if (t && w.time - a.seen > K2.react * 1.6 && !(a.altT > w.time)) {
      const veh = !!t.seats || TARGETS.has(t.type), alt = s.special ? s.special.w : K.alt; let use = false;
      if (alt === 'rocket') use = d > 5 && d < 36 && (veh || w.rng.chance(0.12)); else if (alt === 'emp') use = !!t.seats && d < 16;
      else if (alt === 'charge') use = veh && d < 4; else if (alt === 'windup') use = d < 18; else if (alt === 'disco') use = d < 20 && d > 5; else use = d > 5.5 && d < 17 && !(t.seats && t.alt > 0.5);
      a.altT = w.time + (use ? 6 : 1.2) + w.rng.next() * 4; if (use && w.rng.chance(veh ? 0.95 : K2.nade)) inp.b |= B.ALT;
    }
    if (s.gcd <= 0 && (w.tick + s.id) % 20 === 0) {
      const g = K.gadget, hurt = s.hp < s.max * 0.55; let go = false;
      if (g === 'medkit') { go = hurt; if (!go) w.around(s.x, s.y, 5, (o) => { if (o.team === s.team && o.hp < o.max * 0.5) go = true; }); }
      else if (g === 'smoke') go = hurt && t && w.rng.chance(0.5); else if (g === 'turret') go = !!t && d < 20 && d > 7; else if (g === 'ammo') go = s.alt === 0 || (t && w.rng.chance(0.15)); else if (g === 'scanner') go = !!t || w.rng.chance(0.05);
      else if (g === 'mine') go = a.still > 2 && w.rng.chance(0.3); else if (g === 'jet') go = s.en > 80 && t && (hurt || w.rng.chance(0.06)) && w.map.groundAt(s.x, s.y) !== G.DEEP;
      if (go) inp.b |= B.GADGET;
    }
  }

  /* ---------------- feet ---------------- */
  /** Walk towards a point along a path. Returns the distance left. */
  walk(s, inp, x, y, { stop = 0.6, sprint = false } = {}) {
    const w = this.w, a = s.ai, d = hyp(x - s.x, y - s.y);
    if (d < stop) { inp.mx = inp.my = 0; a.path = null; a.still = (a.still || 0) + this.dt; return d; } a.still = 0;
    const moved = !a.path || hyp((a.px ?? x) - x, (a.py ?? y) - y) > 2.5 + d * 0.12;
    if ((moved || a.pt < w.time) && !(a.wait > w.time)) {
      if (d < 7 && w.nav.walkLine(s, { x, y }, 0, 1)) { a.path = [{ x, y }]; a.pt = w.time + 1.2; }
      else if (this.budget > 0) { this.budget--; a.path = w.nav.find(s.x, s.y, x, y) || [{ x, y }]; a.pt = w.time + 5 + w.rng.next() * 3; }
      a.px = x; a.py = y;
    }
    const P = a.path || [{ x, y }]; while (P.length > 1 && hyp(P[0].x - s.x, P[0].y - s.y) < 0.55) P.shift();
    const n = P[0], l = hyp(n.x - s.x, n.y - s.y) || 1; inp.mx = (n.x - s.x) / l; inp.my = (n.y - s.y) / l;
    if (l < 0.3 && P.length === 1 && d > 1.5) a.pt = 0;
    // Unstick: if a second passes with no ground gained, jink sideways and plan again.
    if (!(a.ct > w.time)) { if (a.cx !== undefined && hyp(a.cx - s.x, a.cy - s.y) < 0.6 && !(s.stun > 0)) { a.jink = w.time + 0.45; a.ja = w.rng.next() * 6.28; a.pt = 0; } a.cx = s.x; a.cy = s.y; a.ct = w.time + 1; }
    if (a.jink > w.time) { inp.mx = Math.cos(a.ja); inp.my = Math.sin(a.ja); }
    if (sprint && s.en > (a.run ? 8 : 60)) { inp.b |= B.SPRINT; a.run = true; } else a.run = false;
    if (!s.ai.tgt) { inp.ax = s.x + inp.mx * 8; inp.ay = s.y + inp.my * 8; }
    return d;
  }
  /** Keep a useful distance and do not stand still. */
  dance(s, inp, d) {
    const w = this.w, a = s.ai, t = a.tgt; if (!t) return;
    if (!(a.st > w.time)) { a.st = w.time + w.rng.range(0.5, 1.3); a.side = w.rng.next() < 0.5 ? -1 : 1; if (w.rng.chance(0.2)) a.side = 0; }
    const want = Math.min(WEAPONS[s.wpn].range * 0.55, 15), ux = (t.x - s.x) / (d || 1), uy = (t.y - s.y) / (d || 1), f = d > want * 1.3 ? 0.8 : d < want * 0.6 || s.hp < s.max * 0.3 ? -0.9 : 0;
    inp.mx = ux * f - uy * a.side * 0.75; inp.my = uy * f + ux * a.side * 0.75;
    const px = s.x + inp.mx * 1.4, py = s.y + inp.my * 1.4; if (w.map.at(px, py) || w.map.groundAt(px, py) === G.DEEP) { a.side = -a.side; inp.mx = -inp.mx; inp.my = -inp.my; }
  }
  clear(s) { const i = s.inp; i.mx = i.my = 0; i.b = 0; return i; }

  /* ---------------- troopers that follow someone ---------------- */
  follower(s, p) {
    const w = this.w, L = w.lead(p), a = s.ai, inp = this.clear(s); if (!L) return;
    const W = WEAPONS[s.wpn];
    if (s.veh) {
      if (L.veh !== s.veh) { w.leave(s); return; }
      const v = w.vById.get(s.veh), gun = VEHICLES[v.type].guns.find((g) => g.seat === s.seat);
      this.scan(s, 34); if (gun && a.tgt) this.fight(s, inp, WEAPONS[gun.w].speed, WEAPONS[gun.w].range); else { inp.ax = v.x + Math.cos(v.ang) * 9; inp.ay = v.y + Math.sin(v.ang) * 9; }
      return;
    }
    this.scan(s, Math.min(34, W.range + 3)); const d = this.fight(s, inp, W.speed, W.range); this.extras(s, inp, d);
    const boss = p.inp, copy = p.bot == null && !a.tgt && !L.veh && boss.b & B.FIRE && hyp(boss.ax - s.x, boss.ay - s.y) < W.range && w.map.ray(s.x, s.y, boss.ax, boss.ay) > 0.6;
    if (copy) { inp.ax = boss.ax; inp.ay = boss.ay; inp.b |= B.FIRE; }
    const n = p.squad.indexOf(s.id), i = n < 0 ? 1 : p.lead === p.squad[0] ? n : n + 1;
    if (p.order === 'hold') { if (hyp(a.hx - s.x, a.hy - s.y) > 1.4) this.walk(s, inp, a.hx ?? s.x, a.hy ?? s.y); }
    else if (p.order === 'attack') { const ang = i * 2.1, gx = p.ox + Math.cos(ang) * 1.8, gy = p.oy + Math.sin(ang) * 1.8, left = hyp(gx - s.x, gy - s.y); if (left > 3 && !(a.tgt && d < 9)) this.walk(s, inp, gx, gy, { sprint: left > 10 }); else if (a.tgt) this.dance(s, inp, d); }
    else if (L.veh) { const v = w.vById.get(L.veh), dv = hyp(v.x - s.x, v.y - s.y); if (dv < VEHICLES[v.type].len * 0.4 + 2 && w.canBoard(s, v)) { w.enter(s, v); return; } if (v.alt < 0.4) this.walk(s, inp, v.x, v.y, { stop: 2, sprint: true }); }
    else {
      const T = p.trail, spot = T[Math.max(0, T.length - 1 - Math.round(i * 1.7))] || L, dl = hyp(L.x - s.x, L.y - s.y), still = hyp(L.vx, L.vy) < 0.8;
      if (dl > 16 || (dl > 5 && w.map.ray(s.x, s.y, spot.x, spot.y) < 1)) this.walk(s, inp, L.x, L.y, { stop: 2, sprint: true });
      else {
        const ang = L.ang + Math.PI + (i - 2) * 0.95, gx = still ? L.x + Math.cos(ang) * 2.3 : spot.x, gy = still ? L.y + Math.sin(ang) * 2.3 : spot.y, dg = hyp(gx - s.x, gy - s.y);
        if (dg > (still ? 0.8 : 0.45)) { const m = Math.min(1, dg / 1.2); if (still && w.map.at(gx, gy)) return; inp.mx = ((gx - s.x) / dg) * m; inp.my = ((gy - s.y) / dg) * m; if (dl > 5.5 && s.en > 15) inp.b |= B.SPRINT; if (L.jet > 0 && KITS[s.kit].gadget === 'jet') inp.b |= B.GADGET; }
        if (!a.tgt && !copy) { inp.ax = s.x + Math.cos(L.ang) * 9; inp.ay = s.y + Math.sin(L.ang) * 9; }
      }
    }
  }

  /* ---------------- campaign enemies ---------------- */
  garrison(s) {
    const w = this.w, a = s.ai, inp = this.clear(s), W = WEAPONS[s.wpn];
    if (s.veh) { this.crew(s, inp); return; }
    const had = a.tgt; this.scan(s, a.mood === 'hunt' ? 30 : 25);
    if (a.tgt && !had) w.around(s.x, s.y, 11, (o) => { if (o.team === s.team && !o.ai.tgt) { o.ai.alert = w.time; o.ai.lx = a.tgt.x; o.ai.ly = a.tgt.y; } });
    if (a.tgt) { const d = this.fight(s, inp, W.speed, W.range); this.extras(s, inp, d); if (a.mood === 'hunt' && d > 13) this.walk(s, inp, a.tgt.x, a.tgt.y); else if (a.mood !== 'guard' || w.time - (s.hurtT || -9) < 3 || d < 8) this.dance(s, inp, d); return; }
    const box = w.mode.box; if (a.box && box) { const d = hyp(box.x - s.x, box.y - s.y); if (d < 11 && w.map.ray(s.x, s.y, s.x + (box.x - s.x) * (1 - 2 / d), s.y + (box.y - s.y) * (1 - 2 / d)) >= 1) { inp.ax = box.x; inp.ay = box.y; if (w.time % 1.6 < 0.8) inp.b |= B.FIRE; } else this.walk(s, inp, box.x, box.y, { stop: 5 }); return; }
    if (w.time - (a.alert ?? -99) < 7) { this.walk(s, inp, a.lx ?? s.hurtX ?? s.x, a.ly ?? s.hurtY ?? s.y, { stop: 3 }); return; }
    if (a.mood === 'hunt') { if (!(a.ht > w.time)) { a.ht = w.time + 2; let bd = 1e9; a.hq = null; for (const o of w.soldiers) if (o.team !== s.team) { const d = hyp(o.x - s.x, o.y - s.y); if (d < bd) { bd = d; a.hq = o; } } } if (a.hq) this.walk(s, inp, a.hq.x, a.hq.y, { stop: 4 }); return; }
    if (!(a.wt > w.time)) { a.wt = w.time + w.rng.range(3, 8); const r = a.mood === 'patrol' ? 15 : 3.2, f = w.map.freeSpot(a.hx + w.rng.range(-r, r), a.hy + w.rng.range(-r, r)); a.gx = f.x; a.gy = f.y; a.la = w.rng.next() * 6.28; }
    if (hyp(a.gx - s.x, a.gy - s.y) > 1) { this.walk(s, inp, a.gx, a.gy); inp.mx *= 0.55; inp.my *= 0.55; } else { inp.ax = s.x + Math.cos(a.la) * 6; inp.ay = s.y + Math.sin(a.la) * 6; }
  }
  crew(s, inp) {
    const w = this.w, a = s.ai, v = w.vById.get(s.veh), d0 = VEHICLES[v.type]; this.scan(s, 32);
    const gun = d0.guns.find((g) => g.seat === s.seat) || d0.guns[0], W = WEAPONS[gun.w];
    if (!a.tgt) { inp.ax = v.x + Math.cos(v.ang) * 9; inp.ay = v.y + Math.sin(v.ang) * 9; if (s.seat === 0 && d0.speed && hyp(a.hx - v.x, a.hy - v.y) > 7) this.drive(s, v, inp, a.hx, a.hy); return; }
    const d = this.fight(s, inp, W.speed, W.range); if (d0.guns.some((g) => g.alt) && d < 26 && a.burst) inp.b |= B.ALT;
    if (s.seat === 0 && d0.speed && d > 17 && hyp(a.hx - v.x, a.hy - v.y) < 34) this.drive(s, v, inp, a.tgt.x, a.tgt.y);
  }

  /* ---------------- wheels, tracks, wings ---------------- */
  drive(s, v, inp, x, y) {
    const w = this.w, a = s.ai, d = VEHICLES[v.type], mode = vehicleMode(d, v), dist = hyp(x - v.x, y - v.y);
    if (flying(d, v)) { const l = dist || 1; inp.mx = (x - v.x) / l; inp.my = (y - v.y) / l; return dist; }
    if (!a.vp || a.vid !== v.id || hyp(a.vx - x, a.vy - y) > 5 || a.vt < w.time) { if (this.budget > 0) { this.budget -= 2; a.vp = w.nav.find(v.x, v.y, x, y, mode, 2) || [{ x, y }]; a.vid = v.id; a.vx = x; a.vy = y; a.vt = w.time + 7 + w.rng.next() * 3; } else if (!a.vp) return dist; }
    const P = a.vp; while (P.length > 1 && hyp(P[0].x - v.x, P[0].y - v.y) < 2.4) P.shift();
    const n = P[0], l = hyp(n.x - v.x, n.y - v.y) || 1; let mx = (n.x - v.x) / l, my = (n.y - v.y) / l;
    if (!(a.vct > w.time)) { if (a.vcx !== undefined && hyp(a.vcx - v.x, a.vcy - v.y) < 0.8 && v.stun <= 0) { a.stuck = (a.stuck || 0) + 1; a.back = w.time + 1.1; a.ba = v.ang + Math.PI + w.rng.range(-0.7, 0.7); a.vt = 0; } else a.stuck = Math.max(0, (a.stuck || 0) - 0.5); a.vcx = v.x; a.vcy = v.y; a.vct = w.time + 1.5; }
    if (a.back > w.time) { mx = Math.cos(a.ba); my = Math.sin(a.ba); }
    const slow = l < 5 && P.length > 1 ? 0.75 : 1; inp.mx = mx * slow; inp.my = my * slow;
    return dist;
  }

  /* ---------------- commanders ---------------- */
  /** Where this bot would like to be next: used to choose a spawn. */
  wish(p) { const g = this.choose(p, null); return g; }
  choose(p, s) {
    const w = this.w, list = w.mode.goals(p.team, p), cur = p.ai.goal; let best = null, bs = -1;
    for (const g of list) {
      const d = s ? hyp(g.x - s.x, g.y - s.y) : 40; let pals = 0;
      for (const o of w.players.values()) if (o !== p && o.team === p.team && o.ai.goal && hyp(o.ai.goal.x - g.x, o.ai.goal.y - g.y) < 6) pals++;
      const same = cur && cur.k === g.k && hyp(cur.x - g.x, cur.y - g.y) < 6, sc = (g.w * 60) / (22 + d) * (same ? 1.5 : w.rng.range(0.6, 1.3)) / (1 + pals * 0.35);
      if (sc > bs) { bs = sc; best = g; }
    }
    return best;
  }
  commander(p) {
    const w = this.w, s = w.lead(p), a = p.ai, inp = p.inp; inp.mx = inp.my = 0; inp.b = 0;
    if (!s || s.chute > 0) { a.goal = s ? a.goal : null; return; }
    if (!a.goal || !(a.gt > w.time)) { a.goal = this.choose(p, s); a.gt = w.time + w.rng.range(2.5, 4.5); }
    if (!(a.shop > w.time)) { a.shop = w.time + w.rng.range(3, 6); this.shop(p, s); }
    const g = a.goal; if (!g) return;
    if (g.k === 'haul') { this.haul(p, s, inp); return; }
    if (s.veh) { this.pilot(p, s, inp, g); return; }
    const W = WEAPONS[s.wpn], dg = hyp(g.x - s.x, g.y - s.y);
    this.scan(s, Math.min(36, W.range + 5)); const d = this.fight(s, inp, W.speed, W.range); this.extras(s, inp, d);
    if (this.board(p, s, inp, g, dg)) return;
    if (g.k === 'use' && dg < 2.2) { inp.b |= B.USE; inp.b &= ~B.FIRE; if (s.ai.tgt && d < 9) inp.b |= B.FIRE; return; }
    if (g.k === 'wreck' && dg < g.r && !(s.ai.tgt && s.ai.tgt !== g.q && d < 16)) {
      const R = (DEPLOYS[g.q.type].big || 1) + 0.4, f = (dg - R) / dg;
      if (w.map.ray(s.x, s.y, s.x + (g.x - s.x) * f, s.y + (g.y - s.y) * f) >= 1) { inp.ax = g.x; inp.ay = g.y; inp.b |= B.FIRE; const alt = KITS[s.kit].alt; if (s.alt > 0 && (alt === 'rocket' || (alt === 'frag' && dg < 14))) inp.b |= B.ALT; if (alt === 'charge' && s.alt > 0) { if (dg > 3.6) this.walk(s, inp, g.x, g.y, { stop: 3.4 }); else inp.b |= B.ALT; inp.ax = g.x; inp.ay = g.y; } return; }
    }
    if (!(a.pushT > w.time)) { a.pushT = w.time + 2.4; a.push = w.rng.chance(s.carry ? 1 : g.k === 'use' ? 0.75 : 0.5); }
    if (s.ai.tgt && d < W.range && !a.push && !(dg > g.r && s.ai.tgt.seats && KITS[s.kit].alt !== 'rocket')) { this.dance(s, inp, d); return; }
    if (dg > g.r) { this.walk(s, inp, g.x, g.y, { stop: Math.max(0.5, g.r * 0.6), sprint: !s.ai.tgt || s.carry }); return; }
    if (s.ai.tgt) { this.dance(s, inp, d); return; }
    // Holding ground: wander inside it, and dig in now and then.
    if (!(a.wt > w.time)) { a.wt = w.time + w.rng.range(2.5, 5); const f = w.map.freeSpot(g.x + w.rng.range(-g.r, g.r) * 0.8, g.y + w.rng.range(-g.r, g.r) * 0.8); a.gx = f.x; a.gy = f.y; if (p.scrap > 40 && w.rng.chance(0.3) && w.mode.id !== 'ops') { const b = w.map.bases[1 - p.team], an = Math.atan2(b.y - s.y, b.x - s.x) + w.rng.range(-0.5, 0.5); w.build(p, w.rng.chance(0.15) && p.scrap > 70 ? 'nest' : w.rng.chance(0.5) ? 'bags' : 'dugout', s.x + Math.cos(an) * 2.6, s.y + Math.sin(an) * 2.6); } }
    this.walk(s, inp, a.gx, a.gy, { stop: 0.8 });
  }
  /** Is there a ride worth taking? */
  board(p, s, inp, g, dg) {
    const w = this.w, a = p.ai; if (s.carry || p.unit) return false;
    if (a.ride) { const v = w.vById.get(a.ride); if (!v || !w.canBoard(s, v) || a.rideT < w.time) { a.ride = 0; a.noride = w.time + 8; return false; } if (hyp(v.x - s.x, v.y - s.y) < VEHICLES[v.type].len * 0.4 + 2.2) { a.ride = 0; a.board = w.time; w.squadEnter(p, s, v); return true; } this.walk(s, inp, v.x, v.y, { stop: 1, sprint: true }); return true; }
    if (dg < 26 || a.noride > w.time || s.ai.tgt || g.k === 'use') return false; a.noride = w.time + 3;
    let best = null, bs = 24; const fliers = w.vehicles.filter((v) => v.type === 'dragonfly' && v.team === p.team && v.crewed).length;
    for (const v of w.vehicles) { const d = VEHICLES[v.type]; if (!d.speed || v.unit || v.seats.some(Boolean) || !w.canBoard(s, v) || v.hp < d.hp * 0.3) continue; if (d.air && (fliers || !w.rng.chance(0.3))) continue; if (v.type === 'hauler' && w.mode.id === 'longwave') continue; const q = hyp(v.x - s.x, v.y - s.y) * (RIDES.has(v.type) ? 1 : 0.6); if (q < bs) { bs = q; best = v; } }
    if (best) { a.ride = best.id; a.rideT = w.time + 9; return true; } return false;
  }
  pilot(p, s, inp, g) {
    const w = this.w, v = w.vById.get(s.veh), a = p.ai, D = VEHICLES[v.type]; if (!v) return;
    if (s.seat !== 0) { if (!v.seats[0]) w.switchSeat(s); }
    this.scan(s, 36); const gun = D.guns[0], W = WEAPONS[gun.w], solo = !v.seats[1]; let d = 1e9;
    if (gun.seat === 0 || solo) { d = this.fight(s, inp, W.speed, W.range); if (d < 34 && s.ai.burst && w.time - s.ai.seen > 0.5 && D.guns.length > 1) inp.b |= B.ALT; } if (d > 1e8) { inp.ax = v.x + Math.cos(v.ang) * 9; inp.ay = v.y + Math.sin(v.ang) * 9; }
    if (s.seat !== 0) return;
    const dg = hyp(g.x - v.x, g.y - v.y);
    if (flying(D, v)) {
      const focus = s.ai.tgt || g, ang = Math.atan2(v.y - focus.y, v.x - focus.x) + 0.5, R = s.ai.tgt ? 15 : 10, tx = clamp(focus.x + Math.cos(ang) * R, 4, w.map.w - 4), ty = clamp(focus.y + Math.sin(ang) * R, 4, w.map.h - 4), l = hyp(tx - v.x, ty - v.y); inp.mx = (tx - v.x) / Math.max(l, 6); inp.my = (ty - v.y) / Math.max(l, 6);
      if (!s.ai.tgt) { inp.ax = g.x; inp.ay = g.y; } if ((w.time - a.board > 55 && !s.ai.tgt && dg < 16) || v.hp < D.hp * 0.25) { a.noride = w.time + 25; w.squadExit(p, s); } return;
    }
    const wreck = g.k === 'wreck' && dg < 24;
    if ((s.ai.stuck || 0) >= 4 || (v.hp < D.hp * 0.2 && w.time - (v.hurtT || -9) < 2)) { s.ai.stuck = 0; a.noride = w.time + 15; w.squadExit(p, s); return; }
    if (wreck && !s.ai.tgt) { inp.ax = g.x; inp.ay = g.y; if (w.map.ray(v.x, v.y, v.x + (g.x - v.x) * (1 - 3.4 / dg), v.y + (g.y - v.y) * (1 - 3.4 / dg)) >= 1) { inp.b |= B.FIRE | B.ALT; if (RIDES.has(v.type) && v.type !== 'skimmer') w.squadExit(p, s); return; } }
    if (g.k === 'use' ? dg < 9 : RIDES.has(v.type) && dg < Math.max(4, g.r)) { if (w.map.groundAt(v.x, v.y) !== G.DEEP) { a.noride = w.time + 12; w.squadExit(p, s); return; } }
    if (s.ai.tgt && d < 22 && !RIDES.has(v.type) && a.push === false) { if (d < 9) { inp.mx = (v.x - s.ai.tgt.x) / d; inp.my = (v.y - s.ai.tgt.y) / d; } return; }
    if (!(a.pushT > w.time)) { a.pushT = w.time + 3; a.push = w.rng.chance(0.6); }
    if (dg > Math.max(2.5, g.r * 0.6)) this.drive(s, v, inp, g.x, g.y);
  }
  /** Supply bus: fill up at home, unload at the hungriest tower. */
  haul(p, s, inp) {
    const w = this.w, a = p.ai, v = w.vById.get(s.veh), home = w.map.bases[p.team];
    if (!v || v.type !== 'hauler') { if (v) { w.squadExit(p, s); return; } this.scan(s, 30); const d = this.fight(s, inp, 60, 30); const bus = w.vehicles.find((q) => q.type === 'hauler' && q.team === p.team && w.canBoard(s, q)); if (bus) { if (hyp(bus.x - s.x, bus.y - s.y) < 3.6) w.squadEnter(p, s, bus); else this.walk(s, inp, bus.x, bus.y, { stop: 1.5, sprint: true }); } else { p.unit && (p.unit.order = 'capture'); if (d < 30) this.dance(s, inp, d); } return; }
    inp.ax = v.x + Math.cos(v.ang) * 9; inp.ay = v.y + Math.sin(v.ang) * 9; if (v.sup < 1) a.load = true; if (v.sup > 57) a.load = false;
    if (a.load) { if (hyp(home.x - v.x, home.y - v.y) > 14) this.drive(s, v, inp, home.x, home.y); return; }
    let best = null, bs = 1e9; for (const t of w.mode.towers) if (t.own === p.team) { const q = t.sup + hyp(t.x - v.x, t.y - v.y) * 0.35 + (t.hot ? 30 : 0) - (a.drop === t.i ? 25 : 0); if (t.sup < 96 && q < bs) { bs = q; best = t; } }
    if (best) { a.drop = best.i; if (hyp(best.x - v.x, best.y - v.y) > best.r) this.drive(s, v, inp, best.x, best.y); }
  }
  /** Spend tokens. */
  shop(p, s) {
    const w = this.w; if (p.unit) return;
    if (w.mode.buyUnit && w.time > 8) {
      const team = [...w.players.values()].filter((u) => u.unit && u.team === p.team), held = w.mode.held(p.team);
      if (!team.some((u) => u.unit.k === 'bus') && held > 0) { w.mode.buyUnit(p, 'bus', 'haul'); return; }
      const k = held >= 3 && w.rng.chance(0.6) ? 'slab' : w.rng.pick(['rifles', 'rifles', 'hunters', 'coupe']); if (p.tokens >= UNITS[k].cost) w.mode.buyUnit(p, k, held >= 3 && w.rng.chance(0.7) ? 'assault' : 'capture'); return;
    }
    if (p.tokens >= 150 && p.squad.length === 1 && w.opts.squad > 1 && w.rng.chance(0.4)) { w.callIn(p, 'squad'); return; }
    const t = s.ai.tgt; if (p.tokens >= 500 && t && w.rng.chance(0.35)) { let n = 0; w.around(t.x, t.y, 6, (o) => { if (o.team !== p.team) n++; }); if ((n >= 3 || t.seats) && hyp(t.x - s.x, t.y - s.y) > 9) w.callIn(p, 'strike', t.x, t.y); }
  }
}
