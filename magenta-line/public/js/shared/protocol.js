// Wire format. A packet is [u32 length][JSON][binary snapshot]. The snapshot is the same bytes for
// everyone; the JSON part carries events and the bits that belong to one player.
import { TAU } from './util.js';
import { KIT_IDS, VEHICLE_IDS, DEPLOY_IDS, DEPLOYS, VEHICLES, WEAPONS } from './defs.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const KN = Object.fromEntries(KIT_IDS.map((k, i) => [k, i])), VN = Object.fromEntries(VEHICLE_IDS.map((k, i) => [k, i])), DN = Object.fromEntries(DEPLOY_IDS.map((k, i) => [k, i]));
const angOut = (a) => Math.round((((a % TAU) + TAU) % TAU) / TAU * 65535), angIn = (n) => (n / 65535) * TAU;
const pos = (v) => Math.max(0, Math.min(65535, Math.round(v * 256)));
export const F = { SPRINT: 1, JET: 2, FIRE: 4, STUN: 8, BURN: 16, SPOT: 32, CARRY: 64, CHUTE: 128, SAFE: 256, FLING: 512, RELOAD: 1024, SPECIAL: 2048 };

export function encodeSnap(w) {
  const S = w.soldiers, V = w.vehicles, D = w.deploys, buf = new ArrayBuffer(8 + S.length * 15 + V.length * 26 + D.length * 11), d = new DataView(buf); let o = 0;
  d.setUint32(o, w.tick); d.setUint8(o + 4, S.length); d.setUint8(o + 5, V.length); d.setUint16(o + 6, D.length); o += 8;
  for (const s of S) {
    const f = (s.sprint ? F.SPRINT : 0) | (s.jet > 0 ? F.JET : 0) | (s.fired > 0 ? F.FIRE : 0) | (s.stun > 0 ? F.STUN : 0) | (s.burn > 0 ? F.BURN : 0) | (s.spot > 0 ? F.SPOT : 0) | (s.carry ? F.CARRY : 0) | (s.chute > 0 ? F.CHUTE : 0) | (s.safe > 0 ? F.SAFE : 0) | (s.fling > 0 ? F.FLING : 0) | (s.gun.reload > 0 ? F.RELOAD : 0) | (s.special ? F.SPECIAL : 0);
    d.setUint16(o, s.id); d.setUint16(o + 2, f); d.setUint8(o + 4, s.team | (KN[s.kit] << 1) | (s.gun2 << 5)); d.setUint16(o + 5, pos(s.x)); d.setUint16(o + 7, pos(s.y)); d.setUint16(o + 9, angOut(s.ang)); d.setUint8(o + 11, Math.max(1, Math.round((s.hp / s.max) * 255))); d.setUint16(o + 12, s.veh); d.setInt8(o + 14, Math.max(-1, Math.min(127, s.pid))); o += 15;
  }
  for (const v of V) {
    const D0 = VEHICLES[v.type];
    d.setUint16(o, v.id); d.setUint8(o + 2, VN[v.type]); d.setUint16(o + 3, pos(v.x)); d.setUint16(o + 5, pos(v.y)); d.setInt16(o + 7, Math.round(v.vx * 256)); d.setInt16(o + 9, Math.round(v.vy * 256)); d.setUint16(o + 11, angOut(v.ang)); d.setUint16(o + 13, angOut(v.tur)); d.setUint16(o + 15, angOut(v.tur2));
    d.setUint8(o + 17, Math.max(0, Math.round((v.hp / D0.hp) * 255))); d.setUint8(o + 18, Math.round(v.alt * 255)); let seats = 0; v.seats.forEach((q, i) => { if (q) seats |= 1 << i; }); d.setUint8(o + 19, seats);
    d.setUint8(o + 20, (v.team + 1) | (v.stun > 0 ? 4 : 0) | (v.fly ? 8 : 0) | (v.crewed ? 16 : 0) | (v.chute > 0 ? 32 : 0)); d.setUint16(o + 21, v.cargo); d.setUint16(o + 23, v.carried); d.setUint8(o + 25, Math.round(v.sup)); o += 26;
  }
  for (const q of D) { d.setUint16(o, q.id); d.setUint8(o + 2, DN[q.type]); d.setUint8(o + 3, (q.team + 1) | (q.stun > 0 ? 4 : 0) | (q.with ? 8 : 0)); d.setUint16(o + 4, pos(q.x)); d.setUint16(o + 6, pos(q.y)); d.setUint16(o + 8, angOut(q.ang)); d.setUint8(o + 10, q.max ? Math.max(0, Math.round((q.hp / q.max) * 255)) : Math.round(Math.min(1, q.life / DEPLOYS[q.type].life) * 255)); o += 11; }
  return new Uint8Array(buf);
}
export function decodeSnap(u8) {
  const d = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
  const out = { tick: d.getUint32(0), s: [], v: [], d: [] }, ns = d.getUint8(4), nv = d.getUint8(5), nd = d.getUint16(6); o = 8;
  for (let i = 0; i < ns; i++, o += 15) { const b = d.getUint8(o + 4); out.s.push({ id: d.getUint16(o), f: d.getUint16(o + 2), team: b & 1, kit: KIT_IDS[(b >> 1) & 15], gun: b >> 5, x: d.getUint16(o + 5) / 256, y: d.getUint16(o + 7) / 256, ang: angIn(d.getUint16(o + 9)), hp: d.getUint8(o + 11) / 255, veh: d.getUint16(o + 12), pid: d.getInt8(o + 14) }); }
  for (let i = 0; i < nv; i++, o += 26) { const b = d.getUint8(o + 20); out.v.push({ id: d.getUint16(o), type: VEHICLE_IDS[d.getUint8(o + 2)], x: d.getUint16(o + 3) / 256, y: d.getUint16(o + 5) / 256, vx: d.getInt16(o + 7) / 256, vy: d.getInt16(o + 9) / 256, ang: angIn(d.getUint16(o + 11)), tur: angIn(d.getUint16(o + 13)), tur2: angIn(d.getUint16(o + 15)), hp: d.getUint8(o + 17) / 255, alt: d.getUint8(o + 18) / 255, seats: d.getUint8(o + 19), team: (b & 3) - 1, stun: !!(b & 4), fly: !!(b & 8), crewed: !!(b & 16), chute: !!(b & 32), cargo: d.getUint16(o + 21), carried: d.getUint16(o + 23), sup: d.getUint8(o + 25) }); }
  for (let i = 0; i < nd; i++, o += 11) { const b = d.getUint8(o + 3); out.d.push({ id: d.getUint16(o), type: DEPLOY_IDS[d.getUint8(o + 2)], team: (b & 3) - 1, stun: !!(b & 4), with: !!(b & 8), x: d.getUint16(o + 4) / 256, y: d.getUint16(o + 6) / 256, ang: angIn(d.getUint16(o + 8)), hp: d.getUint8(o + 10) / 255 }); }
  return out;
}
export function pack(json, snap) {
  const j = enc.encode(JSON.stringify(json)), n = snap ? snap.length : 0, out = new Uint8Array(4 + j.length + n);
  new DataView(out.buffer).setUint32(0, j.length); out.set(j, 4); if (n) out.set(snap, 4 + j.length); return out;
}
export function unpack(data) {
  const u = data instanceof Uint8Array ? data : new Uint8Array(data), n = new DataView(u.buffer, u.byteOffset, 4).getUint32(0);
  return { json: JSON.parse(dec.decode(u.subarray(4, 4 + n))), snap: u.length > 4 + n ? decodeSnap(u.slice(4 + n)) : null };
}
/** The part of a packet that belongs to one player. */
export function selfState(w, p) {
  const s = w.lead(p), me = { k: p.ack || 0, l: p.lead, tk: Math.floor(p.tokens), sc: Math.floor(p.scrap), o: p.order, q: p.squad };
  if (s) {
    const K = s.kit, W = WEAPONS[s.wpn], R = (v) => Math.round(v * 1000) / 1000;
    Object.assign(me, { x: R(s.x), y: R(s.y), vx: R(s.vx), vy: R(s.vy), en: R(s.en), j: R(Math.max(0, s.jet)), fl: R(s.fling), st: s.stun > 0 ? R(s.stun) : 0, c: s.carry, am: s.gun.ammo, re: W.reload && s.gun.reload > 0 ? Math.round((1 - s.gun.reload / W.reload) * 100) : -1, w: W.n, al: s.alt, gc: Math.max(0, Math.round(s.gcd * 10) / 10), kit: K, hp: Math.max(1, Math.round(s.hp)), mx: s.max, ch: s.chute > 0 ? 1 : 0 });
    if (s.special) me.sp = [s.special.w, s.special.n];
    if (s.veh) { const v = w.vById.get(s.veh); if (v) { me.v = v.id; me.se = s.seat; me.g = v.guns.map((g, i) => [g.ammo, g.reload > 0 ? Math.round((1 - g.reload / WEAPONS[VEHICLES[v.type].guns[i].w].reload) * 100) : -1]); me.vs = [R(v.x), R(v.y), R(v.vx), R(v.vy), R(v.ang), R(v.tur), R(v.alt)]; } }
    if (w.mode.canUse?.(s)) me.u = 1;
  } else me.rt = Math.max(0, Math.round(p.respawn * 10) / 10);
  return me;
}
