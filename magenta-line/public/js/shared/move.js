// Movement rules. The server uses these to move everyone; the browser uses the same functions to
// predict your own trooper and vehicle, so your controls answer at once.
import { clamp, hyp, angDiff, turnTo } from './util.js';
import { G } from './map.js';
import { KITS, VEHICLES, B } from './defs.js';

export const SOLDIER_R = 0.36;

/** s needs x,y,vx,vy,en,jet,kit,stun,carry. inp: mx,my,b. */
export function moveSoldier(map, s, inp, dt) {
  const kit = KITS[s.kit];
  let mx = inp.mx, my = inp.my; const m = hyp(mx, my); if (m > 1) { mx /= m; my /= m; }
  if (s.fling > 0) { // blown off your feet: no steering until you land
    s.fling = Math.max(0, s.fling - dt); s.sprint = false; const f = Math.exp(-1.6 * dt); s.vx *= f; s.vy *= f; s.x += s.vx * dt; s.y += s.vy * dt; map.collide(s, SOLDIER_R, 0); return;
  }
  const g = map.groundAt(s.x, s.y), air = s.jet > 0;
  let sp = kit.speed;
  if (s.stun > 0) sp *= 0.35;
  if (!air) { if (g === G.DEEP) sp *= 0.42; else if (g === G.SHALLOW) sp *= 0.72; else if (g === G.ROAD) sp *= 1.06; }
  if (s.carry) sp *= 0.88;
  s.sprint = false;
  if (inp.b & B.SPRINT && m > 0.2 && s.en > 1 && !air && g !== G.DEEP) { sp *= 1.42; s.en = Math.max(0, s.en - 24 * dt); s.sprint = true; }
  else s.en = Math.min(100, s.en + (m > 0.2 ? 13 : 20) * dt);
  if (air) { sp = 11; s.jet = Math.max(0, s.jet - dt); }
  // Ice: slow to start, slow to stop.
  const k = 1 - Math.exp(-(air ? 7 : g === G.ICE ? 2.4 : 16) * dt);
  s.vx += (mx * sp - s.vx) * k; s.vy += (my * sp - s.vy) * k;
  s.x += s.vx * dt; s.y += s.vy * dt;
  map.collide(s, SOLDIER_R, air ? 4 : 0);
  // Never land inside a wall.
  if (air && s.jet <= 0) { const p = map.freeSpot(s.x, s.y); s.x = p.x; s.y = p.y; }
}

/** A rolling, bouncing thing (the Disco Ball). Same maths on server and client. */
export function stepRoll(map, p, dt) {
  const f = Math.exp(-0.35 * dt); p.vx *= f; p.vy *= f;
  if (map.ray(p.x, p.y, p.x + p.vx * dt, p.y) < 1 || map.at(p.x + p.vx * dt, p.y) === 1) p.vx *= -0.85; else p.x += p.vx * dt;
  if (map.ray(p.x, p.y, p.x, p.y + p.vy * dt) < 1 || map.at(p.x, p.y + p.vy * dt) === 1) p.vy *= -0.85; else p.y += p.vy * dt;
}

export const flying = (d, v) => !!(d.air || v.fly);
export const vehicleMode = (d, v) => (flying(d, v) && v.alt > 0.5 ? 4 : d.drive === 'hover' ? 3 : d.crush ? 2 : 1);

/** v needs type,x,y,vx,vy,ang,tur,alt,stun,crewed. Returns speed lost in a collision. */
export function moveVehicle(map, v, inp, dt) {
  const d = VEHICLES[v.type], on = v.crewed && v.stun <= 0;
  let mx = on ? inp.mx : 0, my = on ? inp.my : 0; const m = Math.min(1, hyp(mx, my));
  if (m > 0.05) { const l = hyp(mx, my); mx /= l; my /= l; }
  const aim = on ? Math.atan2(inp.ay - v.y, inp.ax - v.x) : v.tur;
  const slow = map.groundAt(v.x, v.y) === G.SHALLOW && !d.swims && !flying(d, v) ? 0.6 : 1;
  if (flying(d, v) || v.alt > 0.02) {
    const top = (v.cargo ? 0.72 : 1) * (d.fly || d.speed);
    const up = flying(d, v) && (on || (v.stun > 0 && v.alt > 0.5)) ? 1 : 0;
    v.alt = clamp(v.alt + (up ? 1.1 : -0.55) * dt, 0, 1);
    if (v.alt > 0.4) { const k = 1 - Math.exp(-1.7 * dt); v.vx += (mx * m * top - v.vx) * k; v.vy += (my * m * top - v.vy) * k; if (on) v.ang = turnTo(v.ang, aim, d.turn * dt); }
    else { v.vx *= Math.exp(-3 * dt); v.vy *= Math.exp(-3 * dt); }
    v.tur = v.ang;
  } else if (d.drive === 'walk') {
    const k = 1 - Math.exp(-6 * dt); v.vx += (mx * m * d.speed - v.vx) * k; v.vy += (my * m * d.speed - v.vy) * k;
    if (m > 0.05) v.ang = turnTo(v.ang, Math.atan2(my, mx), d.turn * dt);
    v.tur = turnTo(v.tur, aim, 4.5 * dt);
  } else if (d.drive === 'fixed') { v.vx = v.vy = 0; v.tur = turnTo(v.tur, aim, 3.2 * dt); }
  else {
    const cx = Math.cos(v.ang), cy = Math.sin(v.ang);
    let f = v.vx * cx + v.vy * cy, l = -v.vx * cy + v.vy * cx, thr = 0;
    if (m > 0.05) {
      const want = Math.atan2(my, mx); let da = angDiff(v.ang, want);
      const back = Math.abs(da) > 2.2 && f < 3.5;
      if (back) da = angDiff(v.ang + Math.PI, want);
      const grip = d.drive === 'track' || d.drive === 'hover' ? 1 : clamp(0.25 + Math.abs(f) / 5, 0, 1);
      v.ang += clamp(da, -d.turn * grip * dt, d.turn * grip * dt);
      thr = Math.max(d.drive === 'track' ? 0 : 0.35, Math.cos(da)) * m * (back ? -0.55 : 1);
    }
    const top = d.speed * slow;
    if (thr) f += clamp(thr * top - f, -d.accel * 1.6 * dt, d.accel * dt); else f *= Math.exp(-(d.drive === 'hover' ? 0.8 : 2.4) * dt);
    l *= Math.exp(-d.grip * dt);
    const nx = Math.cos(v.ang), ny = Math.sin(v.ang), ox = d.drive === 'hover' ? cx : nx, oy = d.drive === 'hover' ? cy : ny;
    v.vx = f * ox - l * oy; v.vy = f * oy + l * ox;
    if (d.guns.some((g) => g.seat === 0) || on) v.tur = turnTo(v.tur, aim, (v.type === 'slab' ? 2.4 : 5) * dt);
  }
  v.x += v.vx * dt; v.y += v.vy * dt;
  // Each collision circle pushes the whole hull.
  const mode = vehicleMode(d, v), ca = Math.cos(v.ang), sa = Math.sin(v.ang); let bump = 0;
  for (const off of d.circ) {
    const c = { x: v.x + ca * off, y: v.y + sa * off }, x = c.x, y = c.y;
    if (map.collide(c, d.r, mode)) {
      const px = c.x - x, py = c.y - y, pl = hyp(px, py); v.x += px; v.y += py;
      if (pl > 1e-4) { const n = (v.vx * px + v.vy * py) / pl; if (n < 0) { bump = Math.max(bump, -n); v.vx -= (px / pl) * n; v.vy -= (py / pl) * n; } }
    }
  }
  return bump;
}
