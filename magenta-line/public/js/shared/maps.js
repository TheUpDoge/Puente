// The five battle maps and the eight campaign maps. Battle maps are built once and rotated 180 degrees,
// so neither side ever starts with the better hill.
import { GameMap, G } from './map.js';

const T = Math.PI / 2;

function keys() {
  const m = new GameMap({ id: 'keys', name: 'Flamingo Keys', w: 128, h: 128, theme: 'beach', seed: 8801, sym: true, base: G.DEEP });
  const isle = (x, y, r, ry = r) => { m.blob(x, y, r + 3.5, G.SHALLOW, { ry: ry + 3.5 }); m.blob(x, y, r, G.SAND, { ry }); m.blob(x, y, r - 4.5, G.GRASS, { ry: ry - 4.5, wobble: 0.4 }); };
  isle(22, 104, 17); isle(28, 40, 15, 17); isle(64, 106, 13, 11); isle(64, 64, 20, 18);
  m.road([[22, 104], [27, 72], [28, 40]], 5); m.road([[22, 104], [44, 107], [64, 106]], 5); m.road([[28, 40], [44, 54], [64, 64]], 5);
  m.road([[64, 106], [62, 84], [64, 64]], 5); m.road([[28, 40], [44, 27], [64, 22]], 5);
  m.baseA(20, 106, 9);
  m.towers.length = 0;
  m.tower('Heron Point', 28, 40); m.tower('Marina', 64, 106); m.tower('Hotel Coral', 64, 64); m.tower('Lighthouse', 64, 22); m.tower('Cabanas', 100, 88);
  for (const t of m.towers) if (t.x !== 64 || t.y !== 64) m.reserve(t.x, t.y, 3.5);
  m.building(54, 48, 13, 8, { style: 1, doors: 'nsw', inside: [['shelf', 3, 3], ['shelf', 9, 4], ['crate', 6, 2]], sign: 'HOTEL' });
  m.building(20, 28, 8, 6, { style: 2, doors: 'se' }); m.building(33, 48, 7, 6, { style: 0, doors: 'nw' });
  m.building(56, 110, 8, 5, { style: 3, doors: 'ne' }); m.building(9, 93, 8, 6, { style: 2, doors: 'se' });
  m.nest(38, 49, -0.6); m.nest(62, 97, -1.6); m.nest(72, 63, 0); m.nest(29, 90, -1.3);
  m.line('sandbag', 60, 71, 64, 71); m.scatter('crate', 9, { on: [G.SAND, G.GRASS] }); m.scatter('barrel', 6, { on: [G.SAND, G.GRASS] });
  m.scatter('umbrella', 12, { on: [G.SAND], gap: 1 }); m.scatter('palm', 70, { on: [G.SAND, G.GRASS], gap: 1 }); m.scatter('bush', 45, { on: [G.GRASS] });
  m.pad('buggy', 27, 99, 0, -T); m.pad('buggy', 27, 108, 0, 0); m.pad('hauler', 14, 98, 0, -T); m.pad('skimmer', 34, 112, 0, 0); m.pad('dragonfly', 12, 112, 0, -T);
  m.pad('skimmer', 45, 38, -1, 0); m.pad('slab', 31, 34, -1, 1); m.pad('flak', 16, 100, 0, -0.7);
  m.tapes = [{ x: 14, y: 105 }, { x: 114, y: 23 }];
  m.sectors = [[[28, 36], [58, 106]], [[59, 52], [70, 75]], [[100, 92], [70, 22]]];
  return m;
}

function mall() {
  const m = new GameMap({ id: 'mall', name: 'Dead Mall', w: 120, h: 120, theme: 'city', seed: 1989, sym: true, base: G.CONCRETE });
  for (let i = 0; i < 26; i++) m.blob(m.rng.range(6, 114), m.rng.range(6, 114), m.rng.range(3, 6), G.GRASS, { wobble: 0.5 });
  m.rect(38, 44, 44, 32, G.ROAD);
  for (const r of [[[6, 104], [60, 104], [114, 104]], [[16, 6], [16, 114]], [[6, 34], [60, 34], [104, 34]], [[60, 6], [60, 36]], [[38, 34], [38, 104]]]) m.road(r, 6);
  m.baseA(14, 106, 9);
  // The mall: a big shell with shops along the inside.
  const shops = []; for (const x of [5, 6, 11, 12, 22, 23, 28, 29]) shops.push(['wall', x, 6], ['wall', x, 15]);
  for (const x of [8, 14, 20, 26]) shops.push(['arcade', x, 3], ['arcade', x, 18]);
  for (const y of [9, 12]) shops.push(['shelf', 9, y], ['shelf', 25, y]);
  m.sym = false; m.building(43, 49, 34, 22, { style: 1, doors: 'nsew', tall: 3.6, inside: shops, sign: 'GALLERIA' }); m.sym = true;
  m.building(22, 8, 11, 9, { style: 4, solid: true, tall: 9 }); m.building(36, 8, 12, 10, { style: 2, doors: 'se', inside: [['shelf', 4, 4], ['shelf', 8, 4]], sign: 'VIDEO' });
  m.building(66, 9, 13, 9, { style: 0, doors: 'sw', sign: 'DINER' }); m.building(84, 8, 12, 9, { style: 5, solid: true, tall: 11 });
  m.building(22, 42, 11, 9, { style: 3, doors: 'es' }); m.building(21, 58, 9, 11, { style: 4, solid: true, tall: 7 }); m.building(22, 80, 11, 9, { style: 0, doors: 'ew' });
  m.building(44, 82, 12, 9, { style: 5, solid: true, tall: 10 }); m.building(3, 50, 9, 12, { style: 2, doors: 'en' }); m.building(3, 74, 9, 9, { style: 1, doors: 'ne' });
  m.building(68, 22, 14, 7, { style: 3, solid: true, tall: 6 }); m.building(22, 22, 10, 7, { style: 1, doors: 'sn' });
  m.tower('Food Court', 60, 60); m.tower('Video Store', 28, 35); m.tower('Bus Loop', 38, 96); m.tower('Drive-Up', 92, 85); m.tower('Parking C', 82, 24);
  for (const t of m.towers) m.reserve(t.x, t.y, 3);
  for (const [x, y] of [[40, 46], [47, 45], [54, 46], [66, 45], [44, 77], [90, 61], [33, 64], [24, 104], [50, 34]]) m.put('wreck', x, y, { force: true, rot: m.rng.int(0, 1) * T, v: m.rng.int(0, 3) });
  m.nest(40, 60, 0); m.nest(60, 41, -1.57); m.nest(20, 66, -1.57); m.nest(50, 100, 0); m.line('fence', 41, 42, 52, 42, { force: true });
  m.scatter('lamp', 18, { on: [G.CONCRETE, G.GRASS], gap: 2 }); m.scatter('crate', 14, { on: [G.CONCRETE] }); m.scatter('barrel', 8, { on: [G.CONCRETE] }); m.scatter('palm', 24, { on: [G.GRASS], gap: 1 }); m.scatter('bush', 30, { on: [G.GRASS] });
  m.pad('buggy', 20, 101, 0, -T); m.pad('hauler', 26, 108, 0, 0); m.pad('slab', 8, 98, 0, -T); m.pad('strutter', 40, 40, -1, 0); m.pad('buggy', 38, 70, -1, T); m.pad('flak', 9, 113, 0, -0.7);
  m.tapes = [{ x: 9, y: 108 }, { x: 111, y: 12 }];
  m.sectors = [[[28, 38], [46, 104]], [[50, 60], [70, 60]], [[92, 84], [80, 16]]];
  return m;
}

function canyon() {
  const m = new GameMap({ id: 'canyon', name: 'Chrome Canyon', w: 140, h: 140, theme: 'desert', seed: 7707, sym: true, base: G.SAND });
  for (let i = 0; i < 30; i++) m.blob(m.rng.range(4, 136), m.rng.range(4, 136), m.rng.range(4, 9), G.DIRT, { wobble: 0.6 });
  m.road([[4, 64], [30, 58], [52, 66], [70, 70]], 7, G.DIRT); // the dry river
  for (const [x, y, r, h] of [[44, 100, 9, 4], [24, 76, 8, 3], [50, 44, 9, 5], [76, 30, 9, 4], [14, 32, 9, 5], [70, 96, 7, 3], [92, 58, 7, 3], [36, 16, 7, 4], [6, 92, 6, 3], [70, 54, 5, 3], [58, 118, 8, 4], [96, 12, 9, 5]]) m.blob(x, y, r, null, { mesa: h, wobble: 0.45, ry: r * 0.8 });
  m.road([[20, 120], [34, 88], [32, 44], [58, 18], [104, 16]], 6); m.road([[20, 120], [72, 110], [104, 100]], 6); m.road([[32, 60], [70, 70]], 6); m.road([[56, 72], [58, 98], [66, 110]], 5, G.DIRT);
  m.baseA(18, 122, 10);
  m.tower('Mile Marker 88', 32, 46); m.tower('Drive-In', 60, 84); m.tower('Chrome Diner', 70, 70); m.tower('Radio Rock', 80, 56); m.tower('Truck Stop', 108, 94);
  for (const t of m.towers) m.reserve(t.x, t.y, 5);
  m.building(20, 48, 8, 7, { style: 2, doors: 'es' }); m.building(36, 34, 9, 7, { style: 3, doors: 'sw', sign: 'GAS' }); m.building(62, 60, 7, 6, { style: 1, doors: 'nsw', sign: 'EAT' });
  m.building(48, 80, 7, 9, { style: 0, doors: 'es' }); m.building(82, 108, 9, 7, { style: 2, doors: 'nw' }); m.building(6, 104, 8, 7, { style: 3, doors: 'se' });
  for (const [x, y] of [[26, 40], [64, 78], [84, 104], [40, 62]]) m.put('wreck', x, y, { force: true, rot: m.rng.int(0, 1) * T, v: 1 });
  m.nest(38, 50, 0.4); m.nest(58, 76, -0.8); m.nest(32, 92, -1.6); m.nest(74, 105, -0.6); m.line('sandbag', 66, 78, 70, 78);
  m.scatter('rock', 40, { on: [G.SAND, G.DIRT], gap: 1 }); m.scatter('cactus', 60, { on: [G.SAND, G.DIRT], gap: 1 }); m.scatter('bush', 50, { on: [G.SAND, G.DIRT] }); m.scatter('barrel', 9, { on: [G.SAND] }); m.scatter('crate', 9, { on: [G.SAND] });
  m.pad('slab', 28, 122, 0, -0.4); m.pad('slab', 16, 110, 0, -T); m.pad('buggy', 26, 114, 0, -0.8); m.pad('hauler', 24, 130, 0, 0); m.pad('dragonfly', 9, 126, 0, -T); m.pad('buggy', 40, 50, -1, 0); m.pad('strutter', 56, 90, -1, -T); m.pad('flak', 12, 116, 0, -0.7);
  m.tapes = [{ x: 11, y: 119 }, { x: 129, y: 21 }];
  m.sectors = [[[32, 44], [64, 110]], [[56, 82], [84, 56]], [[108, 90], [80, 17]]];
  return m;
}

function ridge() {
  const m = new GameMap({ id: 'ridge', name: 'Static Ridge', w: 128, h: 128, theme: 'snow', seed: 4242, sym: true, base: G.SNOW });
  for (let i = 0; i < 18; i++) m.blob(m.rng.range(4, 124), m.rng.range(4, 124), m.rng.range(3, 7), G.DIRT, { wobble: 0.6 });
  m.blob(64, 64, 17, G.ICE, { ry: 13 }); m.blob(50, 64, 4, G.SHALLOW); m.blob(50, 64, 2.5, G.DEEP);
  for (const [x, y, r, h] of [[44, 44, 8, 4], [40, 88, 8, 4], [14, 62, 9, 5], [68, 98, 8, 4], [22, 22, 9, 5], [58, 14, 7, 4], [54, 118, 7, 3], [80, 38, 6, 3]]) m.blob(x, y, r, null, { mesa: h, wobble: 0.5, ry: r * 0.75 });
  m.road([[18, 110], [28, 84], [28, 48], [40, 26], [66, 26], [100, 18]], 5); m.road([[18, 110], [54, 106], [84, 104]], 5); m.road([[28, 66], [48, 78], [64, 64]], 5, G.SNOW); m.road([[54, 106], [56, 84], [64, 64]], 5, G.SNOW);
  m.baseA(16, 112, 9);
  m.tower('Dish Array', 64, 64); m.tower('Ski Lodge', 28, 46); m.tower('Pump House', 56, 104); m.tower('Ranger Post', 100, 82); m.tower('Ice Road', 72, 24);
  for (const t of m.towers) m.reserve(t.x, t.y, 4);
  m.building(14, 38, 9, 7, { style: 3, doors: 'es', sign: 'LODGE' }); m.building(33, 54, 8, 7, { style: 2, doors: 'nw' }); m.building(60, 109, 9, 6, { style: 0, doors: 'nw' }); m.building(46, 94, 7, 7, { style: 3, doors: 'se' });
  m.building(62, 50, 7, 5, { style: 4, doors: 'sw' }); m.building(6, 92, 8, 7, { style: 2, doors: 'se' }); m.building(76, 14, 8, 6, { style: 1, doors: 'sw' });
  m.nest(34, 47, 0); m.nest(54, 97, -1.6); m.nest(56, 58, 3.6); m.nest(26, 74, -1.6);
  m.scatter('pine', 230, { on: [G.SNOW, G.DIRT], gap: 1 }); m.scatter('rock', 22, { on: [G.SNOW, G.DIRT], gap: 1 }); m.scatter('crate', 9, { on: [G.SNOW] }); m.scatter('barrel', 7, { on: [G.SNOW] });
  m.pad('slab', 24, 104, 0, -T); m.pad('skimmer', 25, 114, 0, 0); m.pad('buggy', 12, 102, 0, -T); m.pad('hauler', 20, 120, 0, 0); m.pad('strutter', 36, 60, -1, 0); m.pad('dragonfly', 8, 118, 0, -T); m.pad('flak', 8, 108, 0, -0.7);
  m.tapes = [{ x: 9, y: 113 }, { x: 119, y: 15 }];
  m.sectors = [[[28, 42], [56, 108]], [[57, 60], [72, 68]], [[100, 86], [76, 25]]];
  return m;
}

function boardwalk() {
  const m = new GameMap({ id: 'boardwalk', name: 'Boardwalk Zero', w: 120, h: 120, theme: 'pier', seed: 5150, sym: true, base: G.DEEP });
  m.blob(16, 104, 20, G.SAND, { wobble: 0.2 }); m.blob(16, 104, 23, null); m.blob(38, 82, 14, G.SAND); m.blob(24, 60, 10, G.SHALLOW); m.blob(60, 100, 12, G.SHALLOW);
  const deck = (x, y, w, h) => m.rect(x, y, w, h, G.BOARDS);
  deck(36, 44, 48, 32); deck(8, 28, 34, 20); deck(44, 92, 34, 18);
  m.road([[16, 104], [38, 82], [60, 60]], 7, G.BOARDS, G.BOARDS); m.road([[16, 104], [20, 70], [22, 38]], 6, G.BOARDS, G.BOARDS); m.road([[16, 104], [44, 104], [62, 101]], 6, G.BOARDS, G.BOARDS);
  m.road([[24, 38], [44, 50]], 6, G.BOARDS, G.BOARDS); m.road([[60, 100], [58, 72]], 6, G.BOARDS, G.BOARDS); m.road([[24, 36], [44, 22], [62, 18]], 6, G.BOARDS, G.BOARDS);
  m.baseA(14, 106, 9);
  m.tower('Big Wheel', 60, 60); m.tower('Arcade Hall', 24, 38); m.tower('Ghost Train', 62, 101); m.tower('Tilt House', 96, 82); m.tower('Aquarium', 58, 19);
  for (const t of m.towers) m.reserve(t.x, t.y, 4);
  m.building(10, 30, 10, 7, { style: 1, doors: 'es', inside: [['arcade', 2, 2], ['arcade', 4, 2], ['arcade', 6, 2], ['arcade', 2, 4]], sign: 'ARCADE' }); m.building(30, 40, 8, 6, { style: 5, doors: 'nw' });
  m.building(48, 94, 9, 7, { style: 2, doors: 'es', sign: 'PIZZA' }); m.building(66, 102, 9, 6, { style: 0, doors: 'nw' }); m.building(40, 46, 9, 7, { style: 3, doors: 'es', inside: [['shelf', 4, 3]] }); m.building(40, 64, 8, 8, { style: 1, doors: 'ne' });
  m.building(56, 45, 9, 5, { style: 5, doors: 'sn', sign: 'PRIZES' });
  m.decor.push({ t: 'wheel', x: 60, y: 53.5 });
  m.nest(52, 58, 0.2); m.nest(30, 86, -0.8); m.nest(24, 50, -1.6); m.nest(48, 106, 0);
  m.scatter('crate', 14, { on: [G.BOARDS] }); m.scatter('barrel', 9, { on: [G.BOARDS, G.SAND] }); m.scatter('lamp', 18, { on: [G.BOARDS], gap: 2 }); m.scatter('umbrella', 12, { on: [G.SAND], gap: 1 }); m.scatter('palm', 26, { on: [G.SAND], gap: 1 });
  m.pad('buggy', 21, 98, 0, -0.8); m.pad('strutter', 24, 104, 0, 0); m.pad('skimmer', 32, 113, 0, 0); m.pad('skimmer', 10, 82, 0, -T); m.pad('hauler', 12, 96, 0, -T); m.pad('dragonfly', 8, 112, 0, -T); m.pad('strutter', 50, 70, -1, 0); m.pad('flak', 8, 100, 0, -0.7);
  m.tapes = [{ x: 9, y: 106 }, { x: 111, y: 14 }];
  m.sectors = [[[24, 34], [64, 98]], [[53, 60], [67, 60]], [[96, 86], [58, 23]]];
  return m;
}

/* ---------------- campaign ---------------- */
// Each mission builds its own map, then lists what stands on it. Types in `foes`:
//   [count, x, y, kit, mood]  mood: guard | patrol | hunt
const op = (o) => o;

export const MISSIONS = [
  op({
    name: 'Cold Open', time: '3:10', brief: 'A Static patrol came ashore at Mango Beach and shut off the ice cream truck. Clear the beach.',
    goals: ['Clear every Static trooper'], build(m) {
      m.blob(48, 92, 60, G.SHALLOW, { ry: 14 }); m.blob(48, 97, 60, G.DEEP, { ry: 13 }); m.blob(48, 74, 60, G.SAND, { ry: 14, wobble: 0.15 });
      m.road([[2, 40], [40, 44], [94, 36]], 5); m.reserve(14, 72, 6);
      m.building(38, 28, 10, 8, { style: 1, doors: 'se', sign: 'SURF' }); m.building(66, 50, 9, 7, { style: 2, doors: 'wn' });
      m.nest(56, 66, 3.1); m.nest(76, 40, 2.6); m.scatter('palm', 60, { gap: 1, on: [G.GRASS, G.SAND] }); m.scatter('umbrella', 16, { on: [G.SAND], gap: 1 }); m.scatter('bush', 40, { on: [G.GRASS] }); m.scatter('crate', 8, {}); m.scatter('barrel', 5, {});
    }, size: [96, 96], theme: 'beach', base: G.GRASS, start: [14, 72], kill: true,
    foes: [[3, 44, 70, 'vanguard', 'patrol'], [3, 58, 66, 'vanguard', 'guard'], [2, 42, 31, 'vanguard', 'guard'], [3, 70, 53, 'breaker', 'guard'], [4, 78, 38, 'vanguard', 'patrol']], pads: [],
  }),
  op({
    name: 'Dead Air', time: '4:05', brief: 'The Static are printing troopers out of two jammer dens in the pines. Grenades open a den fastest.',
    goals: ['Destroy both jammer dens'], build(m) {
      m.blob(50, 20, 12, G.ICE); m.road([[8, 86], [40, 70], [48, 44], [84, 24]], 5, G.SNOW); m.road([[40, 70], [80, 76]], 5, G.SNOW);
      m.blob(24, 50, 10, null, { mesa: 4, wobble: 0.5 }); m.blob(64, 58, 7, null, { mesa: 3, wobble: 0.5 }); m.blob(66, 92, 8, null, { mesa: 4 });
      m.reserve(9, 86, 6); m.reserve(82, 24, 8); m.reserve(80, 76, 8); m.building(44, 80, 8, 7, { style: 3, doors: 'ne' }); m.building(58, 32, 8, 6, { style: 2, doors: 'sw' });
      m.nest(74, 72, 3.1); m.nest(76, 30, 2.4); m.scatter('pine', 230, { gap: 1, on: [G.SNOW] }); m.scatter('rock', 14, { gap: 1 }); m.scatter('crate', 8, {}); m.scatter('barrel', 8, {});
    }, size: [96, 96], theme: 'snow', base: G.SNOW, start: [9, 86], dens: [[82, 22], [82, 77]],
    foes: [[3, 40, 66, 'vanguard', 'patrol'], [3, 74, 74, 'vanguard', 'guard'], [2, 48, 46, 'longshot', 'guard'], [3, 74, 28, 'vanguard', 'guard']], pads: [],
  }),
  op({
    name: 'Drive-Thru', time: '4:40', brief: 'Somebody left the keys in a Coupe. Three dens, one long road, and sentries that do not take orders.',
    goals: ['Destroy all three dens'], build(m) {
      m.road([[10, 104], [30, 80], [30, 40], [60, 24], [104, 22]], 6); m.road([[30, 72], [68, 70], [104, 82]], 6);
      for (const [x, y, r] of [[50, 48, 10], [14, 56, 8], [80, 48, 9], [54, 92, 11], [86, 104, 8], [84, 6, 7]]) m.blob(x, y, r, null, { mesa: 4, wobble: 0.5, ry: r * 0.8 });
      m.reserve(10, 104, 7); for (const [x, y] of [[62, 24], [102, 24], [102, 80]]) m.reserve(x, y, 8);
      m.building(34, 26, 9, 7, { style: 1, doors: 'se', sign: 'EAT' }); m.building(66, 76, 9, 7, { style: 3, doors: 'nw', sign: 'GAS' }); m.nest(56, 68, 3.1); m.nest(54, 28, 2.8); m.nest(94, 78, 3.1);
      m.scatter('cactus', 70, { gap: 1 }); m.scatter('rock', 24, { gap: 1 }); m.scatter('bush', 40, {}); m.scatter('barrel', 12, {}); m.scatter('crate', 10, {});
    }, size: [112, 112], theme: 'desert', base: G.SAND, start: [10, 104], dens: [[62, 20], [104, 20], [104, 84]], guns: [[56, 26], [94, 28], [96, 82]],
    foes: [[4, 32, 50, 'vanguard', 'patrol'], [3, 60, 70, 'breaker', 'guard'], [3, 58, 26, 'vanguard', 'guard'], [4, 96, 24, 'vanguard', 'guard'], [3, 96, 80, 'heavy', 'guard']], pads: [['buggy', 18, 100, 0, -0.8], ['buggy', 84, 24, 1, 3.1]],
  }),
  op({
    name: 'Lost Signal', time: '4:20', brief: 'Four radio techs are hiding in the old town. Reach each one, then walk them back to the Tour Bus.',
    goals: ['Bring at least three techs home'], build(m) {
      m.road([[8, 92], [92, 92]], 6); m.road([[20, 6], [20, 92]], 6); m.road([[20, 50], [92, 50]], 6); m.road([[70, 6], [70, 92]], 6);
      m.reserve(10, 90, 6);
      const b = [[28, 10, 12, 9, 1, 'sw'], [46, 8, 14, 12, 4, ''], [28, 26, 11, 9, 2, 'ws'], [46, 28, 13, 10, 3, 'sn'], [76, 10, 11, 10, 0, 'ws'], [76, 30, 12, 10, 5, ''], [28, 58, 12, 10, 5, ''], [46, 58, 14, 10, 1, 'nsew'], [28, 74, 12, 9, 3, 'ns'], [48, 74, 13, 9, 2, 'ne'], [76, 58, 11, 11, 2, 'wn'], [76, 76, 11, 9, 4, ''], [4, 20, 10, 10, 3, 'es'], [4, 56, 10, 10, 1, 'en']];
      for (const [x, y, w, h, s, d] of b) m.building(x, y, w, h, { style: s, doors: d, solid: !d, tall: d ? 3 : 8 });
      m.nest(40, 50, 3.1); m.nest(70, 42, 1.6); m.nest(60, 50, 3.1); m.scatter('lamp', 26, { gap: 2 }); m.scatter('crate', 14, {}); m.scatter('barrel', 9, {}); m.scatter('palm', 20, { gap: 1 });
      for (const [x, y] of [[34, 48], [68, 60], [18, 34], [50, 91]]) m.put('wreck', x, y, { force: true });
    }, size: [96, 98], theme: 'city', base: G.CONCRETE, start: [10, 90], techs: [[34, 14], [52, 33], [82, 63], [81, 15]], need: 3, extract: [10, 90],
    foes: [[3, 20, 40, 'vanguard', 'patrol'], [3, 50, 50, 'smgless', 'patrol'], [3, 70, 30, 'vanguard', 'patrol'], [2, 32, 17, 'breaker', 'guard'], [3, 52, 38, 'vanguard', 'guard'], [2, 80, 66, 'heavy', 'guard'], [3, 80, 20, 'vanguard', 'guard'], [2, 64, 80, 'longshot', 'guard']], pads: [['hauler', 8, 84, 0, 0]],
  }),
  op({
    name: 'Island Hop', time: '5:00', brief: 'Three dens on three islands and no ferry. Take the Skimmer. Mind the flak nest on the far key.',
    goals: ['Destroy all three dens'], build(m) {
      for (const [x, y, r] of [[14, 98, 13], [54, 84, 14], [94, 92, 13], [30, 44, 14], [82, 40, 17], [54, 14, 9]]) { m.blob(x, y, r + 3, G.SHALLOW); m.blob(x, y, r, G.SAND); m.blob(x, y, r - 4, G.GRASS, { wobble: 0.4 }); }
      m.reserve(13, 99, 6); for (const [x, y] of [[56, 84], [30, 42], [84, 38]]) m.reserve(x, y, 6);
      m.building(88, 88, 9, 7, { style: 2, doors: 'wn' }); m.building(22, 48, 8, 6, { style: 3, doors: 'ne' }); m.building(74, 46, 10, 7, { style: 1, doors: 'nw', sign: 'HOTEL' }); m.nest(50, 90, 2.4); m.nest(36, 50, 1); m.nest(78, 32, 3.6);
      m.scatter('palm', 90, { on: [G.SAND, G.GRASS], gap: 1 }); m.scatter('bush', 40, { on: [G.GRASS] }); m.scatter('umbrella', 14, { on: [G.SAND], gap: 1 }); m.scatter('crate', 14, { on: [G.SAND, G.GRASS] }); m.scatter('barrel', 10, { on: [G.SAND, G.GRASS] });
    }, size: [112, 112], theme: 'beach', base: G.DEEP, start: [13, 99], dens: [[57, 82], [29, 38], [86, 36]], guns: [[48, 78], [76, 38]],
    foes: [[4, 54, 88, 'vanguard', 'guard'], [3, 32, 48, 'vanguard', 'patrol'], [4, 80, 44, 'vanguard', 'guard'], [2, 92, 92, 'longshot', 'guard'], [3, 88, 40, 'breaker', 'guard']], pads: [['skimmer', 26, 100, 0, -0.5], ['skimmer', 6, 86, 0, -T], ['flak', 90, 46, 1, 2]],
  }),
  op({
    name: 'Last Call', time: '5:30', brief: 'The mall transmitter needs four minutes to warm up. The Static would rather it did not. Keep it standing.',
    goals: ['Keep the transmitter alive for four minutes'], build(m) {
      for (let i = 0; i < 14; i++) m.blob(m.rng.range(6, 90), m.rng.range(6, 90), m.rng.range(3, 6), G.GRASS, { wobble: 0.5 });
      m.road([[4, 48], [92, 48]], 6); m.road([[48, 4], [48, 92]], 6);
      m.building(33, 37, 30, 22, { style: 1, doors: 'nsew', tall: 3.6, sign: 'GALLERIA', inside: [['arcade', 4, 4], ['arcade', 6, 4], ['arcade', 24, 4], ['shelf', 6, 16], ['shelf', 8, 16], ['shelf', 22, 16], ['crate', 12, 6], ['crate', 18, 14]] });
      m.building(10, 12, 12, 10, { style: 4, solid: true, tall: 9 }); m.building(72, 10, 13, 10, { style: 5, solid: true, tall: 11 }); m.building(10, 74, 12, 10, { style: 2, doors: 'ne' }); m.building(74, 74, 12, 10, { style: 3, doors: 'nw' });
      m.nest(48, 30, -1.57, 3); m.nest(48, 66, 1.57, 3); m.nest(27, 48, 3.14, 3); m.nest(69, 48, 0, 3); m.scatter('wreck', 7, { on: [G.CONCRETE] }); m.scatter('lamp', 16, { gap: 2 }); m.scatter('crate', 12, {}); m.scatter('barrel', 10, {});
    }, size: [96, 96], theme: 'city', base: G.CONCRETE, start: [48, 52], hold: { x: 48, y: 47, secs: 240 }, waves: [[4, 48], [92, 48], [48, 5], [48, 91]], foes: [], pads: [['flak', 40, 66, 0, 1], ['strutter', 58, 66, 0, 1]],
  }),
  op({
    name: 'Whiteout', time: '5:15', brief: 'There is a Slab in the snow with your name on it. The Static have two of their own. Break the ridge.',
    goals: ['Destroy both dens', 'Destroy the Static armour'], build(m) {
      m.road([[12, 108], [36, 92], [44, 60], [84, 50], [106, 20]], 7, G.SNOW); m.road([[44, 60], [24, 28]], 6, G.SNOW); m.road([[84, 50], [88, 88]], 6, G.SNOW);
      for (const [x, y, r] of [[22, 66, 11], [64, 80, 11], [58, 34, 10], [100, 66, 8], [66, 108, 9], [8, 40, 8], [84, 24, 8], [40, 10, 8]]) m.blob(x, y, r, null, { mesa: 5, wobble: 0.5, ry: r * 0.8 });
      m.blob(84, 100, 9, G.ICE); m.reserve(12, 108, 7); m.reserve(26, 26, 9); m.reserve(104, 22, 9);
      m.building(28, 100, 8, 7, { style: 3, doors: 'nw' }); m.building(92, 82, 9, 8, { style: 2, doors: 'wn' }); m.nest(34, 34, 0.8); m.nest(96, 28, 2.4); m.nest(48, 66, 1.8);
      m.scatter('pine', 200, { gap: 1, on: [G.SNOW] }); m.scatter('rock', 20, { gap: 1 }); m.scatter('barrel', 10, {}); m.scatter('crate', 9, {});
    }, size: [116, 116], theme: 'snow', base: G.SNOW, start: [12, 108], dens: [[24, 24], [106, 20]], guns: [[32, 30], [98, 30]], armor: true,
    foes: [[4, 44, 62, 'breaker', 'guard'], [3, 30, 32, 'vanguard', 'guard'], [4, 86, 52, 'vanguard', 'patrol'], [4, 98, 26, 'heavy', 'guard'], [3, 88, 84, 'longshot', 'guard']], pads: [['slab', 22, 108, 0, -0.6], ['slab', 70, 54, 1, 3], ['strutter', 98, 36, 1, 2.4], ['buggy', 38, 40, 1, 1.4]],
  }),
  op({
    name: 'The Magenta Line', time: '6:40', brief: 'The Jammer Core sits at the end of the pier. Break it and every radio on the coast comes back on.',
    goals: ['Destroy the Jammer Core'], build(m) {
      m.blob(22, 100, 24, G.SAND); m.blob(22, 100, 28, null); m.rect(34, 40, 48, 36, G.BOARDS); m.rect(66, 6, 42, 38, G.BOARDS);
      m.road([[16, 104], [38, 84], [48, 64]], 8, G.BOARDS, G.BOARDS); m.road([[60, 56], [80, 34]], 8, G.BOARDS, G.BOARDS); m.reserve(14, 104, 8); m.reserve(88, 22, 9);
      m.building(38, 44, 10, 8, { style: 1, doors: 'es', sign: 'ARCADE', inside: [['arcade', 3, 2], ['arcade', 5, 2]] }); m.building(64, 62, 12, 9, { style: 2, doors: 'nw' }); m.building(70, 10, 8, 8, { style: 5, doors: 'es' }); m.building(97, 32, 8, 8, { style: 0, doors: 'nw' });
      m.decor.push({ t: 'wheel', x: 56, y: 45 }); m.nest(52, 60, 2.4); m.nest(74, 40, 2.4); m.nest(82, 28, 2.4); m.nest(36, 80, 2.2);
      m.scatter('lamp', 20, { on: [G.BOARDS], gap: 2 }); m.scatter('crate', 16, { on: [G.BOARDS] }); m.scatter('barrel', 14, { on: [G.BOARDS] }); m.scatter('palm', 40, { on: [G.SAND], gap: 1 });
    }, size: [112, 112], theme: 'pier', base: G.DEEP, start: [14, 104], core: [90, 20], dens: [[76, 66], [44, 56]], guns: [[80, 24], [96, 28], [66, 48], [84, 14]],
    foes: [[4, 40, 78, 'vanguard', 'guard'], [4, 56, 58, 'breaker', 'guard'], [3, 44, 50, 'heavy', 'guard'], [4, 76, 38, 'vanguard', 'patrol'], [4, 88, 28, 'heavy', 'guard'], [3, 98, 24, 'longshot', 'guard']], pads: [['slab', 24, 100, 0, -0.6], ['hauler', 10, 94, 0, -T], ['dragonfly', 30, 108, 0, -T], ['strutter', 62, 50, 1, 2.4], ['strutter', 84, 30, 1, 2.4]],
  }),
];
for (const ms of MISSIONS) for (const f of ms.foes) if (f[3] === 'smgless') f[3] = 'vanguard';

export const MAPS = { keys, mall, canyon, ridge, boardwalk };
export const MAP_IDS = Object.keys(MAPS);
export const MAP_NAMES = { keys: 'Flamingo Keys', mall: 'Dead Mall', canyon: 'Chrome Canyon', ridge: 'Static Ridge', boardwalk: 'Boardwalk Zero' };

/** Build any map by id: 'keys', or 'op:3' for the fourth campaign mission. */
export function buildMap(id) {
  if (id.startsWith('op:')) {
    const n = +id.slice(3), ms = MISSIONS[n];
    const m = new GameMap({ id, name: ms.name, w: ms.size[0], h: ms.size[1], theme: ms.theme, seed: 900 + n * 37, base: ms.base });
    // Hold the marks open before trees go down.
    for (const [x, y] of [...(ms.techs || []), ...(ms.guns || [])]) m.reserve(x, y, 1.6);
    for (const f of ms.foes) m.reserve(f[1], f[2], 2.5);
    for (const p of ms.pads) m.reserve(p[1], p[2], 3);
    ms.build(m);
    for (const p of ms.pads) { m.pads.push({ type: p[0], x: p[1], y: p[2], team: p[3], ang: p[4] }); }
    m.bases = [{ x: ms.start[0], y: ms.start[1], r: 6 }, { x: ms.start[0], y: ms.start[1], r: 6 }];
    return m;
  }
  const m = MAPS[id]();
  for (const p of m.pads) { const s = m.sym; m.sym = false; if (m.groundAt(p.x, p.y) !== G.DEEP) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = m.idx(p.x + i, p.y + j); if (m.prop[k] >= 0 && !['wall', 'window'].includes(m.props[m.prop[k]].t)) m.removeProp(m.prop[k]); } m.sym = s; }
  return m;
}
