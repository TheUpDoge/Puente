import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, MAP_IDS, MISSIONS } from '../public/js/shared/maps.js';
import { fitMap } from '../public/js/shared/modes.js';
import { Nav } from '../public/js/shared/nav.js';
import { World } from '../public/js/shared/world.js';
import { Host, cleanName, cleanOpts } from '../public/js/shared/host.js';
import { unpack } from '../public/js/shared/protocol.js';
import { MODES, KIT_IDS, B, VEHICLES } from '../public/js/shared/defs.js';
import { G } from '../public/js/shared/map.js';
import { LINES, LANGS } from '../public/js/client/chatter.js';

const run = (h, seconds, each) => { for (let i = 0; i < seconds * 30; i++) { each?.(i); h.step(); } };
const joinTo = (h, info = {}) => { const got = { me: null, msgs: [] }, id = h.join({ send: (m) => { if (m instanceof Uint8Array) { const p = unpack(m); got.me = p.json.me; got.snap = p.snap; } else got.msgs.push(m); } }, info); let q = 0; return { id, got, p: h.world.players.get(id), press: (b, o = {}) => { const s = h.world.lead(h.world.players.get(id)); h.message(id, { t: 'i', a: [++q, o.mx || 0, o.my || 0, o.ax ?? (s?.x || 0) + 5, o.ay ?? (s?.y || 0), b] }); } }; };

test('battle maps are fair and connected', () => {
  for (const id of MAP_IDS) {
    const m = buildMap(id); assert.equal(m.towers.length, 5, id); assert.equal(m.bases.length, 2); const nav = new Nav(m);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) assert.equal(m.ground[y * m.w + x], m.ground[(m.h - 1 - y) * m.w + (m.w - 1 - x)], `${id} ground at ${x},${y}`);
    for (const t of [...m.towers, ...m.tapes, ...m.sectors.flat().map(([x, y]) => ({ x, y }))]) for (const b of m.bases) { const a = m.freeSpot(b.x + 4, b.y + 1), e = m.freeSpot(t.x, t.y), path = nav.find(a.x, a.y, e.x, e.y); assert.ok(path?.length, `${id}: no way from a base to ${t.name || 'a goal'}`); }
  }
});

test('the browser and the server build the same campaign maps', () => {
  for (let i = 0; i < MISSIONS.length; i++) { const a = buildMap('op:' + i), b = buildMap('op:' + i); fitMap(a, 'ops'); fitMap(b, 'ops'); assert.deepEqual(a.solid, b.solid); assert.deepEqual(a.props.length, b.props.length); assert.equal(MISSIONS[i].goals.length > 0, true); }
});

test('every mode runs with bots and keeps its books straight', () => {
  for (const mode of Object.keys(MODES)) {
    const h = new Host({ mode, map: 'keys', mission: 1, bots: 4, squad: 2, seed: 11 }), me = joinTo(h, { kit: 'heavy' }); run(h, 25, () => me.press(0));
    assert.ok(h.world.soldiers.length > 4, mode); assert.ok(me.got.me.k > 0); for (const s of h.world.soldiers) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.hp) && s.x > 0 && s.x < h.world.map.w, mode);
    assert.equal(me.got.snap.s.length, h.world.soldiers.length); assert.equal(me.got.snap.v.length, h.world.vehicles.length);
  }
});

test('holding the use key boards once and stays aboard', () => {
  const h = new Host({ mode: 'signal', map: 'canyon', bots: 2, squad: 3, seed: 5 }), me = joinTo(h, { team: 1 }); run(h, 1); const s = h.world.lead(me.p), v = h.world.spawnVehicle('buggy', s.x + 2.6, s.y, 0, 1);
  run(h, 1, () => me.press(B.USE)); assert.equal(s.veh, v.id); assert.equal(v.seats.filter(Boolean).length, 3, 'the squad comes along'); run(h, 0.3, () => me.press(0)); run(h, 0.3, () => me.press(B.USE)); assert.equal(s.veh, 0); assert.equal(v.seats.filter(Boolean).length, 0);
});

test('a strutter unfolds, flies and lands', () => {
  const h = new Host({ mode: 'signal', map: 'canyon', bots: 2, squad: 1, seed: 5 }), me = joinTo(h, { team: 0 }); run(h, 1); const s = h.world.lead(me.p), v = h.world.spawnVehicle('strutter', s.x + 2, s.y, 0, 0); run(h, 0.2, () => me.press(B.USE)); assert.equal(s.veh, v.id); run(h, 0.2, () => me.press(0)); run(h, 0.2, () => me.press(B.GADGET)); run(h, 2.5, () => me.press(0, { mx: 1 })); assert.ok(v.alt > 0.8, `altitude ${v.alt}`);
});

test('building and call-ins spend what they cost', () => {
  const h = new Host({ mode: 'signal', map: 'keys', bots: 2, squad: 1, seed: 3 }), me = joinTo(h, { team: 0 }); run(h, 1); const s = h.world.lead(me.p); me.p.scrap = 50; const before = h.world.built.length, at = h.world.map.freeSpot(s.x + 3, s.y); h.message(me.id, { t: 'cmd', c: { t: 'build', k: 'bags', x: at.x, y: at.y } }); assert.ok(h.world.built.length > before); assert.equal(me.p.scrap, 38);
  me.p.tokens = 100; h.message(me.id, { t: 'cmd', c: { t: 'call', k: 'strike', x: s.x + 9, y: s.y } }); assert.equal(me.p.tokens, 100, 'too poor for fireworks'); h.message(me.id, { t: 'cmd', c: { t: 'call', k: 'drop', x: s.x + 5, y: s.y } }); assert.equal(me.p.tokens, 0);
});

test('every kit can fire and throw', () => {
  for (const kit of KIT_IDS) { const h = new Host({ mode: 'signal', map: 'canyon', bots: 2, squad: 1, seed: 8 }), me = joinTo(h, { kit, team: 0 }); run(h, 3); const s = h.world.lead(me.p); assert.equal(s.kit, kit); const ammo = s.gun.ammo, alt = s.alt; let low = alt; run(h, 1.2, () => { me.press(B.FIRE | B.ALT, { ax: s.x + 6 }); low = Math.min(low, s.alt); }); assert.ok(s.gun.ammo < ammo || s.gun.reload > 0, kit); assert.ok(low < alt, kit); /* home base restocks, so watch for the dip */ }
});

test('bots finish a match on their own', () => {
  const w = new World({ map: 'mall', mode: 'skirmish', squad: 3, skill: 2, seed: 21, target: 40 }); for (const team of [0, 1]) for (let i = 0; i < 5; i++) w.addPlayer({ name: 'b' + i, team, bot: 2, kit: KIT_IDS[i] }); for (let i = 0; i < 30 * 240 && !w.over; i++) { w.step(); w.events.length = 0; } assert.ok(w.over, 'no winner in four minutes'); assert.ok(w.over.winner === 0 || w.over.winner === 1);
});

test('hostile input is ignored', () => {
  const h = new Host({ mode: 'signal', map: 'keys', bots: 2, squad: 2, seed: 3 }), me = joinTo(h, { name: '<img src=x>'.repeat(9), kit: '__proto__', team: 7, roster: 'x' }); run(h, 1); const s = h.world.lead(me.p);
  for (const m of [null, 5, 'x', {}, { t: 'i' }, { t: 'i', a: [NaN, 1, 1, 1, 1, 1] }, { t: 'i', a: ['9', {}, [], 1, 1, 1] }, { t: 'cmd' }, { t: 'cmd', c: { t: 'build', k: 'constructor', x: 'a', y: null } }, { t: 'cmd', c: { t: 'call', k: 'toString', x: 1e9, y: 1 } }, { t: 'cmd', c: { t: 'unit', k: 'hasOwnProperty' } }, { t: 'cmd', c: { t: 'kit', kit: 'constructor' } }, { t: 'chat', m: { a: 1 } }, { t: 'zzz' }]) h.message(me.id, m);
  h.message(me.id, { t: 'i', a: [1e6, 99, -99, 1e9, -1e9, 1e9] }); const x = s.x; run(h, 1); assert.ok(Math.abs(s.x - x) < 9, 'no speed hack'); assert.ok(KIT_IDS.includes(me.p.kit)); assert.equal(/[<>]/.test(me.p.name), false); assert.ok(me.p.name.length <= 14);
  assert.equal(cleanName(''), 'Trooper'); assert.equal(cleanOpts({ mode: 'constructor', map: '../x', bots: 1e9, squad: -4 }).mode, 'signal'); assert.equal(cleanOpts({ bots: 1e9 }).bots, 8);
});

test('someone joining late gets the ground as it is now', () => {
  for (const [seed, map, mode] of [[2, 'canyon', 'longwave'], [3, 'mall', 'signal'], [5, 'canyon', 'signal'], [10, 'keys', 'breach']]) {
    const h = new Host({ mode, map, bots: 6, squad: 3, seed }), w = h.world, M = w.map; run(h, 45);
    // The awkward cases, on purpose: build, break and rebuild on one cell; build where scenery or rock used to be.
    const free = M.solid.findIndex((v, k) => !v && !M.keep[k] && M.prop[k] < 0 && M.inside(k % M.w, (k / M.w) | 0)), at = (k) => [k % M.w, (k / M.w) | 0], put = (k) => assert.ok(w.place('sandbag', ...at(k), 0), `room to build on ${map}`);
    put(free); w.hurtProp(M.prop[free], 1e6); put(free);
    const old = M.props.find((p) => !p.gone && p.hp && p.t !== 'barrel' && p.cells.length === 1), cell = old.cells[0]; w.hurtProp(old.id, 1e6); put(cell);
    const rock = M.mesa.findIndex((v) => v); if (rock >= 0) { M.breakRock(rock); w.rocks.push(rock); put(rock); }
    const me = joinTo(h, {}), st = me.got.msgs.find((m) => m.t === 'start');
    const m = buildMap(st.opts.map); fitMap(m, st.opts.mode); m.catchUp(st); assert.deepEqual(Buffer.from(m.solid), Buffer.from(h.world.map.solid), `${map} ${seed}`); assert.equal(m.props.length, h.world.map.props.length);
  }
});

test('radio lines exist in every language', () => { for (const [k, l] of Object.entries(LINES)) for (const id of Object.keys(LANGS)) assert.ok(l[id]?.length, `${k} ${id}`); });
test('vehicles have seats for their guns', () => { for (const v of Object.values(VEHICLES)) for (const g of v.guns) assert.ok(g.seat < v.seats, v.name); assert.ok(G.DEEP); });
