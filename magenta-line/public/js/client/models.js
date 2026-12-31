// All the art. Every model is a handful of coloured primitives merged into one geometry.
// Forward is +x, up is +y. tint = takes the team colour, glow = lit from inside.
import * as T from '../../vendor/three.module.js';

const geoCache = {};
const prim = { box: () => new T.BoxGeometry(1, 1, 1), cyl: () => new T.CylinderGeometry(0.5, 0.5, 1, 8), cyl6: () => new T.CylinderGeometry(0.5, 0.5, 1, 6), cone: () => new T.ConeGeometry(0.5, 1, 7), ball: () => new T.IcosahedronGeometry(0.5, 1), rock: () => new T.IcosahedronGeometry(0.5, 0), disc: () => new T.CylinderGeometry(0.5, 0.5, 1, 16), ring: () => new T.TorusGeometry(0.5, 0.06, 5, 20), taper: () => new T.CylinderGeometry(0.32, 0.5, 1, 6), wedge: () => { const g = new T.BoxGeometry(1, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0 && p.getY(i) > 0) p.setY(i, -0.15); g.computeVertexNormals(); return g; } };
/** Part: [shape, sx,sy,sz, x,y,z, colour, {t,g,rx,ry,rz}] */
export function build(parts) {
  const pos = [], nor = [], col = [], fx = [], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color(), v = new T.Vector3(), nm = new T.Matrix3();
  for (const [shape, sx, sy, sz, x, y, z, colour, o = {}] of parts) {
    const g = (geoCache[shape] ||= (() => { const b = prim[shape](); const n = b.index ? b.toNonIndexed() : b; n.computeVertexNormals(); return n; })());
    e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); m.compose(new T.Vector3(x, y, z), q.setFromEuler(e), new T.Vector3(sx, sy, sz)); nm.getNormalMatrix(m); c.set(colour);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); fx.push(o.t ? 1 : 0, o.g || 0); }
  }
  const out = new T.BufferGeometry(); out.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new T.Float32BufferAttribute(col, 3)); out.setAttribute('fx', new T.Float32BufferAttribute(fx, 2));
  return out;
}
/** Lambert with the tint and glow channels wired in. */
export function toyMaterial(opts = {}) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...opts });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fx; varying float vGlow;').replace('#include <color_vertex>', 'vColor = vec4(color, 1.0);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.0), instanceColor.rgb, fx.x);\n#endif\nvGlow = fx.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  return m;
}

const W = '#ffffff', DK = '#2a1d3f', INK = '#1a1230', GUN = '#3a3350', STEEL = '#8d86a8', CREAM = '#ffe9cf', HOT = '#ff3d9a', AQ = '#39e6f2', SUN = '#ffb347', LIME = '#c6ff4a', WOOD = '#a8714f', RUB = '#231a33', GLASS = '#7de3ff', RED = '#ff4d5e';
const t = { t: 1 }, glow = (g = 0.9) => ({ g });

export const soldier = {
  body: [['box', 0.34, 0.5, 0.54, 0, 0.93, 0, W, t], ['box', 0.4, 0.3, 0.48, 0.01, 0.88, 0, DK], ['box', 0.36, 0.1, 0.5, 0, 0.68, 0, INK]],
  leg: [['box', 0.2, 0.48, 0.2, 0, -0.22, 0, DK], ['box', 0.3, 0.14, 0.22, 0.05, -0.47, 0, INK]],
  head: [['box', 0.34, 0.32, 0.34, 0.02, 1.36, 0, W, t]],
  hat: [['box', 0.46, 0.2, 0.46, 0, 1.55, 0, W, t], ['box', 0.36, 0.1, 0.36, 0, 1.68, 0, W, t], ['box', 0.16, 0.06, 0.42, 0.26, 1.47, 0, W, t], ['box', 0.06, 0.1, 0.34, 0.2, 1.38, 0, INK]],
  arms: [['box', 0.42, 0.14, 0.14, 0.2, 1.0, 0.24, W, { t: 1, ry: 0.35 }], ['box', 0.36, 0.14, 0.14, 0.14, 1.0, -0.24, W, { t: 1, ry: -0.5 }]],
  pack_vanguard: [['box', 0.2, 0.36, 0.4, -0.27, 0.96, 0, '#6a5a8c'], ['cyl6', 0.14, 0.42, 0.14, -0.28, 1.2, 0, CREAM, { rx: 1.57 }]],
  pack_breaker: [['cyl6', 0.2, 1.15, 0.2, -0.26, 1.12, 0.1, '#4f6b57', { rz: 1.2, ry: 0.5 }], ['cone', 0.24, 0.3, 0.24, 0.3, 1.36, -0.24, RED, { rz: -1.2, ry: 0.5 }]],
  pack_patch: [['box', 0.24, 0.42, 0.44, -0.29, 0.98, 0, '#fff6f0'], ['box', 0.05, 0.26, 0.09, -0.42, 0.98, 0, RED, glow(0.5)], ['box', 0.05, 0.09, 0.26, -0.42, 0.98, 0, RED, glow(0.5)]],
  pack_wrench: [['cyl6', 0.22, 0.52, 0.22, -0.3, 0.98, 0.12, SUN], ['cyl6', 0.22, 0.52, 0.22, -0.3, 0.98, -0.12, SUN]],
  pack_longshot: [['box', 0.12, 0.8, 0.14, -0.26, 1.08, 0, '#57496f', { rz: 0.4 }], ['box', 0.03, 0.7, 0.03, -0.2, 1.6, 0.16, STEEL], ['box', 0.07, 0.07, 0.07, -0.2, 1.95, 0.16, LIME, glow(1.4)]],
  pack_heavy: [['box', 0.34, 0.5, 0.56, -0.32, 0.98, 0, '#5a4b3f'], ['cyl6', 0.3, 0.6, 0.3, -0.34, 1.2, 0, '#7a6650', { rx: 1.57 }]],
  pack_drifter: [['cyl6', 0.2, 0.55, 0.2, -0.3, 0.98, 0.15, '#c9c2e6'], ['cyl6', 0.2, 0.55, 0.2, -0.3, 0.98, -0.15, '#c9c2e6'], ['cone', 0.2, 0.18, 0.2, -0.3, 0.64, 0.15, AQ, glow(1.2)], ['cone', 0.2, 0.18, 0.2, -0.3, 0.64, -0.15, AQ, glow(1.2)]],
  gun_rifle: [['box', 0.75, 0.1, 0.08, 0.6, 1.02, 0.02, GUN], ['box', 0.12, 0.2, 0.07, 0.5, 0.9, 0.02, GUN], ['box', 0.2, 0.12, 0.08, 0.25, 1, 0.02, '#6b4a3a']],
  gun_short: [['box', 0.5, 0.13, 0.09, 0.5, 1.02, 0.02, GUN], ['box', 0.1, 0.24, 0.07, 0.48, 0.88, 0.02, HOT]],
  gun_long: [['box', 1.1, 0.08, 0.07, 0.75, 1.02, 0.02, GUN], ['cyl6', 0.1, 0.3, 0.1, 0.5, 1.14, 0.02, INK, { rz: 1.57 }], ['box', 0.05, 0.05, 0.05, 1.3, 1.02, 0.02, LIME, glow(1)]],
  gun_big: [['box', 0.9, 0.18, 0.16, 0.65, 0.98, 0.02, GUN], ['cyl6', 0.3, 0.16, 0.3, 0.5, 0.86, 0.02, '#7a6650', { rx: 1.57 }]],
  gun_glow: [['box', 0.62, 0.12, 0.12, 0.55, 1.02, 0.02, '#d9d2f5'], ['box', 0.5, 0.05, 0.14, 0.6, 1.08, 0.02, AQ, glow(1.3)]],
};
export const GUN_LOOK = { carbine: 'rifle', burst: 'rifle', smg: 'short', shotgun: 'short', dmr: 'long', lmg: 'big', flamer: 'big', pulse: 'glow' };

const wheel = (x, z, r = 0.34) => ['cyl', r * 2, 0.26, r * 2, x, r, z, RUB, { rx: 1.57 }];
export const vehicle = {
  buggy: { hull: [['box', 2.9, 0.36, 1.5, 0, 0.5, 0, W, t], ['wedge', 1.2, 0.34, 1.4, 0.85, 0.76, 0, W, t], ['box', 0.9, 0.16, 1.2, -0.2, 0.74, 0, INK], ['box', 0.1, 0.32, 1.2, 0.35, 0.92, 0, GLASS, { rz: 0.5, g: 0.25 }], ['box', 0.6, 0.2, 1.4, -1.1, 0.78, 0, W, t], ['box', 0.3, 0.08, 1.6, -1.35, 1.05, 0, W, t], ['box', 0.06, 0.1, 1.3, -1.46, 0.6, 0, HOT, glow(1.6)], ['box', 0.08, 0.12, 0.3, 1.45, 0.56, 0.5, CREAM, glow(1.5)], ['box', 0.08, 0.12, 0.3, 1.45, 0.56, -0.5, CREAM, glow(1.5)], ['box', 2.6, 0.05, 0.04, 0, 0.52, 0.77, AQ, glow(0.9)], ['box', 2.6, 0.05, 0.04, 0, 0.52, -0.77, AQ, glow(0.9)], ['box', 0.08, 0.6, 0.08, -0.6, 1, 0.55, STEEL], ['box', 0.08, 0.6, 0.08, -0.6, 1, -0.55, STEEL], ['box', 0.08, 0.08, 1.18, -0.6, 1.3, 0, STEEL], wheel(0.95, 0.68), wheel(0.95, -0.68), wheel(-0.95, 0.68), wheel(-0.95, -0.68)],
    gun2: [['box', 0.2, 0.25, 0.2, 0, 1.4, 0, GUN], ['box', 0.95, 0.12, 0.12, 0.5, 1.52, 0, GUN], ['box', 0.25, 0.22, 0.3, -0.1, 1.5, 0, INK]], g2x: -0.6 },
  hauler: { hull: [['box', 4.7, 1.25, 2.1, 0, 1.15, 0, W, t], ['box', 4.4, 0.14, 1.9, 0, 1.84, 0, CREAM], ['box', 4.72, 0.4, 2.14, 0.1, 1.45, 0, INK], ['box', 4.74, 0.08, 2.16, 0, 1.12, 0, SUN, glow(0.7)], ['box', 4.74, 0.08, 2.16, 0, 0.98, 0, HOT, glow(0.7)], ['box', 0.06, 0.5, 1.8, 2.36, 1.4, 0, GLASS, glow(0.35)], ['box', 0.08, 0.16, 0.36, 2.38, 0.7, 0.7, CREAM, glow(1.5)], ['box', 0.08, 0.16, 0.36, 2.38, 0.7, -0.7, CREAM, glow(1.5)], ['box', 0.8, 0.2, 1.2, -1.5, 2, 0, STEEL], ['box', 0.04, 1.1, 0.04, -2.1, 2.4, 0.7, STEEL], ['box', 0.1, 0.1, 0.1, -2.1, 3, 0.7, LIME, glow(1.5)], wheel(1.5, 0.95, 0.42), wheel(1.5, -0.95, 0.42), wheel(-0.4, 0.95, 0.42), wheel(-0.4, -0.95, 0.42), wheel(-1.5, 0.95, 0.42), wheel(-1.5, -0.95, 0.42)],
    gun2: [['cyl', 0.9, 0.35, 0.9, 0, 2.08, 0, W, t], ['box', 1.4, 0.16, 0.16, 0.8, 2.16, 0, GUN]], g2x: 0.7 },
  slab: { hull: [['box', 4.1, 0.6, 1.9, 0, 0.8, 0, W, t], ['wedge', 1.0, 0.5, 1.9, 1.75, 0.98, 0, W, t], ['box', 4.3, 0.75, 0.62, 0, 0.48, 1.1, RUB], ['box', 4.3, 0.75, 0.62, 0, 0.48, -1.1, RUB], ['box', 4.35, 0.12, 0.7, 0, 0.9, 1.1, W, t], ['box', 4.35, 0.12, 0.7, 0, 0.9, -1.1, W, t], ['box', 0.8, 0.2, 1.5, -1.6, 1.15, 0, INK], ['box', 0.06, 0.1, 1.6, -2.06, 0.85, 0, HOT, glow(1.4)], ['box', 4, 0.05, 0.04, 0, 0.75, 1.42, AQ, glow(0.9)], ['box', 4, 0.05, 0.04, 0, 0.75, -1.42, AQ, glow(0.9)]],
    turret: [['box', 1.9, 0.6, 1.6, -0.1, 1.42, 0, W, t], ['wedge', 0.7, 0.55, 1.4, 1.1, 1.42, 0, W, t], ['cyl', 0.26, 2.3, 0.26, 2.2, 1.45, 0, GUN, { rz: 1.57 }], ['cyl', 0.38, 0.4, 0.38, 3.25, 1.45, 0, INK, { rz: 1.57 }], ['box', 0.5, 0.35, 1.3, -1.2, 1.42, 0, DK]],
    gun2: [['cyl', 0.5, 0.2, 0.5, 0, 1.8, 0, DK], ['box', 0.8, 0.1, 0.1, 0.4, 1.95, 0, GUN]], g2x: -0.4 },
  strutter: { hull: [], turret: [['ball', 1.7, 1.15, 1.3, -0.1, 2.35, 0, W, t], ['cone', 0.7, 0.9, 0.7, -1.05, 2.5, 0, W, { t: 1, rz: 1.9 }], ['box', 0.26, 0.9, 0.26, 0.75, 2.8, 0, W, { t: 1, rz: -0.35 }], ['box', 0.55, 0.42, 0.42, 1.05, 3.25, 0, W, t], ['box', 0.55, 0.16, 0.24, 1.5, 3.12, 0, INK, { rz: -0.35 }], ['box', 0.08, 0.1, 0.46, 1.18, 3.32, 0, AQ, glow(1.6)], ['cyl6', 0.36, 0.8, 0.36, 0.25, 2.55, 0.78, GUN, { rz: 1.57 }], ['cyl6', 0.36, 0.8, 0.36, 0.25, 2.55, -0.78, GUN, { rz: 1.57 }], ['disc', 0.26, 0.05, 0.26, 0.66, 2.55, 0.78, HOT, { rz: 1.57, g: 1 }], ['disc', 0.26, 0.05, 0.26, 0.66, 2.55, -0.78, HOT, { rz: 1.57, g: 1 }]],
    wing: [['box', 1.1, 0.1, 2.1, -0.1, 0, 1.05, W, t], ['box', 0.7, 0.08, 0.9, -0.35, 0, 2.4, W, t], ['box', 0.1, 0.06, 2.9, 0.42, 0.02, 1.4, AQ, glow(1.1)], ['cyl6', 0.34, 0.9, 0.34, -0.5, -0.12, 0.8, INK, { rz: 1.57 }], ['disc', 0.28, 0.06, 0.28, -0.97, -0.12, 0.8, SUN, { rz: 1.57, g: 1.6 }]],
    thigh: [['box', 0.2, 1.15, 0.2, 0, -0.5, 0, HOT], ['ball', 0.34, 0.34, 0.34, 0, -1.05, 0, INK]], shin: [['box', 0.16, 1.15, 0.16, 0, -0.5, 0, HOT], ['box', 0.75, 0.12, 0.5, 0.12, -1.08, 0, INK]] },
  skimmer: { hull: [['box', 3.4, 0.4, 2, 0, 0.3, 0, INK], ['box', 3.2, 0.25, 1.8, 0, 0.6, 0, W, t], ['wedge', 1, 0.4, 1.6, 1.1, 0.85, 0, W, t], ['box', 0.8, 0.3, 1, 0.1, 0.85, 0, DK], ['box', 0.08, 0.3, 1, 0.5, 1.05, 0, GLASS, { rz: 0.5, g: 0.3 }], ['ring', 1.7, 1.7, 1.7, -1.35, 1.35, 0, STEEL, { ry: 1.57 }], ['box', 0.1, 1.4, 0.1, -1.4, 1, 0, STEEL], ['box', 3.44, 0.07, 2.04, 0, 0.46, 0, AQ, glow(1.1)]],
    turret: [['cyl', 0.7, 0.25, 0.7, 0, 1.0, 0, DK], ['box', 1, 0.2, 0.3, 0.5, 1.15, 0, '#d9d2f5'], ['box', 0.7, 0.07, 0.34, 0.6, 1.25, 0, HOT, glow(1.4)]], tx: 0.75, rotor: [['box', 0.08, 1.5, 0.2, 0, 0, 0, CREAM], ['box', 0.08, 0.2, 1.5, 0, 0, 0, CREAM]] },
  dragonfly: { hull: [['ball', 2.2, 1.2, 1.2, 0.7, 0.95, 0, W, t], ['ball', 0.9, 0.9, 0.95, 1.5, 0.95, 0, GLASS, glow(0.4)], ['box', 2.8, 0.3, 0.3, -1.3, 1.1, 0, W, t], ['box', 0.5, 0.8, 0.1, -2.6, 1.35, 0, W, t], ['box', 0.3, 0.06, 1.1, -2.55, 1.2, 0, HOT, glow(1)], ['box', 0.5, 0.12, 2.8, 0.6, 1.35, 0, DK], ['cyl6', 0.34, 0.9, 0.34, 0.8, 0.75, 1.1, GUN, { rz: 1.57 }], ['cyl6', 0.34, 0.9, 0.34, 0.8, 0.75, -1.1, GUN, { rz: 1.57 }], ['box', 1.8, 0.07, 0.07, 0.4, 0.15, 0.55, STEEL], ['box', 1.8, 0.07, 0.07, 0.4, 0.15, -0.55, STEEL], ['box', 1.4, 0.05, 1.26, 0.6, 0.95, 0, AQ, glow(0.7)]],
    rotor: [['box', 4.6, 0.05, 0.22, 0, 0, 0, '#cfc8ee'], ['box', 0.22, 0.05, 4.6, 0, 0, 0, '#cfc8ee'], ['cyl', 0.3, 0.2, 0.3, 0, 0, 0, INK]] },
  nest: { hull: [['ball', 0.7, 0.45, 0.45, 0.85, 0.22, 0, '#d8b98a'], ['ball', 0.45, 0.45, 0.7, 0.62, 0.22, 0.6, '#cfae7e', { ry: -0.6 }], ['ball', 0.45, 0.45, 0.7, 0.62, 0.22, -0.6, '#cfae7e', { ry: 0.6 }], ['ball', 0.65, 0.4, 0.42, 0.85, 0.55, 0, '#cfae7e'], ['box', 0.7, 0.1, 0.7, 0, 0.05, 0, DK]], turret: [['box', 0.12, 0.8, 0.12, 0, 0.45, 0, STEEL], ['box', 1.2, 0.16, 0.16, 0.45, 0.95, 0, GUN], ['box', 0.08, 0.5, 0.8, 0.35, 0.95, 0, W, t]] },
  flak: { hull: [['disc', 2.3, 0.25, 2.3, 0, 0.12, 0, DK], ['disc', 2.36, 0.06, 2.36, 0, 0.24, 0, W, { t: 1, g: 0.8 }], ['cyl', 0.8, 0.6, 0.8, 0, 0.5, 0, STEEL]], turret: [['box', 1, 0.6, 1.3, -0.1, 1, 0, W, t], ['cyl6', 0.2, 1.7, 0.2, 1, 1.35, 0.4, GUN, { rz: -1.2 + 3.14 }], ['cyl6', 0.2, 1.7, 0.2, 1, 1.35, -0.4, GUN, { rz: -1.2 + 3.14 }], ['box', 0.1, 0.7, 0.5, -0.7, 1.4, 0, LIME, glow(0.5)]] },
};
const speaker = (x, y, z, r) => [['disc', r * 2, 0.12, r * 2, x, y, z, INK, { rx: 1.57 }], ['disc', r * 1.5, 0.2, r * 1.5, x, y, z, '#5d5480', { rx: 1.57 }], ['disc', r * 0.6, 0.28, r * 0.6, x, y, z, W, { t: 1, g: 0.8, rx: 1.57 }]];
export const deploy = {
  mine: [['disc', 0.6, 0.12, 0.6, 0, 0.07, 0, DK], ['disc', 0.2, 0.18, 0.2, 0, 0.09, 0, W, { t: 1, g: 1.3 }]],
  medkit: [['box', 0.8, 0.5, 0.6, 0, 0.27, 0, '#fff6f0'], ['box', 0.84, 0.16, 0.64, 0, 0.56, 0, HOT], ['box', 0.12, 0.03, 0.4, 0, 0.66, 0, W, glow(1)], ['box', 0.4, 0.03, 0.12, 0, 0.66, 0, W, glow(1)]],
  ammo: [['box', 0.9, 0.5, 0.6, 0, 0.27, 0, '#5b6b4a'], ['box', 0.94, 0.08, 0.64, 0, 0.5, 0, SUN, glow(0.7)]],
  crate: [['box', 0.9, 0.8, 0.9, 0, 0.42, 0, WOOD], ['box', 0.96, 0.14, 0.96, 0, 0.42, 0, W, { t: 1, g: 0.6 }]],
  party: [['box', 0.9, 0.8, 0.9, 0, 0.45, 0, HOT], ['box', 0.96, 0.84, 0.2, 0, 0.45, 0, SUN, glow(0.7)], ['box', 0.2, 0.84, 0.96, 0, 0.45, 0, SUN, glow(0.7)], ['ring', 0.5, 0.5, 0.5, 0, 1.02, 0, SUN, glow(0.8)]],
  turretBase: [['box', 0.1, 0.8, 0.1, 0.25, 0.35, 0.2, STEEL, { rz: 0.4 }], ['box', 0.1, 0.8, 0.1, 0.25, 0.35, -0.2, STEEL, { rz: 0.4 }], ['box', 0.1, 0.8, 0.1, -0.25, 0.35, 0, STEEL, { rz: -0.4 }]],
  turretTop: [['box', 0.6, 0.36, 0.5, -0.05, 0.92, 0, W, t], ['box', 0.8, 0.1, 0.1, 0.6, 0.96, 0.12, GUN], ['box', 0.8, 0.1, 0.1, 0.6, 0.96, -0.12, GUN], ['box', 0.08, 0.1, 0.3, 0.27, 1.12, 0, AQ, glow(1.5)]],
  guardBase: [['disc', 1.7, 0.7, 1.7, 0, 0.35, 0, '#7a7396'], ['disc', 1.8, 0.1, 1.8, 0, 0.7, 0, W, { t: 1, g: 0.7 }]],
  guardTop: [['box', 0.9, 0.5, 0.9, -0.05, 1.0, 0, W, t], ['box', 1, 0.14, 0.14, 0.8, 1.05, 0.22, GUN], ['box', 1, 0.14, 0.14, 0.8, 1.05, -0.22, GUN], ['box', 0.08, 0.14, 0.5, 0.42, 1.2, 0, RED, glow(1.6)]],
  charge: [['box', 0.6, 0.12, 0.4, 0, 0.08, 0, INK], ['box', 0.5, 0.14, 0.2, 0, 0.09, 0, CREAM], ['disc', 0.12, 0.18, 0.12, 0.14, 0.09, 0, RED, glow(1.8)], ['disc', 0.12, 0.18, 0.12, -0.14, 0.09, 0, RED, glow(1.8)]],
  tape: [['box', 1.3, 0.85, 0.2, 0, 0, 0, W, { t: 1, g: 0.4 }], ['box', 1.05, 0.34, 0.24, 0, 0.12, 0, CREAM, glow(0.4)], ['disc', 0.24, 0.28, 0.24, 0.28, 0.12, 0, INK, { rx: 1.57 }], ['disc', 0.24, 0.28, 0.24, -0.28, 0.12, 0, INK, { rx: 1.57 }], ['box', 0.8, 0.12, 0.24, 0, -0.34, 0, INK]],
  windup: [['ball', 0.5, 0.4, 0.36, 0, 0.55, 0, HOT], ['box', 0.08, 0.4, 0.08, 0.22, 0.75, 0, HOT, { rz: -0.3 }], ['box', 0.2, 0.14, 0.14, 0.32, 0.95, 0, HOT], ['box', 0.16, 0.07, 0.08, 0.46, 0.92, 0, INK], ['box', 0.05, 0.4, 0.05, 0, 0.2, 0.08, SUN], ['box', 0.05, 0.4, 0.05, 0, 0.2, -0.08, SUN], ['ring', 0.3, 0.3, 0.3, -0.32, 0.6, 0, SUN, { ry: 1.57, g: 0.6 }]],
  beacon: [['box', 0.5, 0.7, 1.3, 0, 0.4, 0, W, t], ['disc', 0.5, 0.12, 0.5, 0.26, 0.38, 0.36, INK, { rz: 1.57 }], ['disc', 0.5, 0.12, 0.5, 0.26, 0.38, -0.36, INK, { rz: 1.57 }], ['box', 0.05, 1.3, 0.05, 0, 1.3, 0.5, STEEL], ['box', 0.12, 0.12, 0.12, 0, 1.95, 0.5, W, { t: 1, g: 1.8 }]],
  // Static jammer den: a squat dish house with a lit door that troopers walk out of.
  den: [['disc', 3.4, 0.5, 3.4, 0, 0.25, 0, '#5c5a70'], ['ball', 2.8, 2.4, 2.8, 0, 0.7, 0, '#9aa3ad'], ['box', 0.9, 1.3, 0.3, 0, 0.65, 1.35, INK], ['box', 0.66, 1.05, 0.34, 0, 0.55, 1.36, LIME, glow(1.1)], ['box', 0.12, 1.8, 0.12, 0, 2.6, 0, STEEL], ['cone', 1.7, 0.5, 1.7, 0.1, 3.1, 0.2, '#c7ced6', { rx: 2.4 }], ['ball', 0.26, 0.26, 0.26, 0.1, 3.3, 0.55, LIME, glow(2)]],
  core: [['disc', 6, 0.8, 6, 0, 0.4, 0, '#4a4660'], ['disc', 6.1, 0.12, 6.1, 0, 0.8, 0, LIME, glow(1.1)], ['taper', 3.4, 5, 3.4, 0, 3, 0, '#8e96a3'], ['box', 3.2, 1, 0.3, 0, 2.6, 1.3, INK, { rx: -0.1 }], ['box', 0.7, 0.4, 0.3, -0.7, 2.6, 1.4, LIME, glow(1.8)], ['box', 0.7, 0.4, 0.3, 0.7, 2.6, 1.4, LIME, glow(1.8)], ['cone', 4.6, 1.2, 4.6, 0, 6.4, 0.6, '#c7ced6', { rx: 2.5 }], ['ball', 0.7, 0.7, 0.7, 0, 6.9, 1.4, LIME, glow(2)]],
  // Headquarters: a boombox the size of a house.
  hq: [['box', 5.4, 2.7, 2.2, 0, 1.6, 0, W, t], ['box', 5.6, 0.4, 2.5, 0, 0.2, 0, INK], ['box', 1.5, 0.9, 0.2, 0, 1.95, 1.1, INK], ['box', 1.2, 0.5, 0.24, 0, 2.0, 1.12, CREAM, glow(0.8)], ['box', 1.5, 0.3, 0.3, 0, 1.1, 1.1, SUN, glow(0.7)], ...speaker(-1.75, 1.5, 1.12, 0.85), ...speaker(1.75, 1.5, 1.12, 0.85), ['box', 4.4, 0.2, 0.3, 0, 3.6, 0, STEEL], ['box', 0.2, 0.8, 0.3, 2.1, 3.3, 0, STEEL], ['box', 0.2, 0.8, 0.3, -2.1, 3.3, 0, STEEL], ['box', 0.1, 3.2, 0.1, 2.3, 4.6, -0.6, STEEL, { rz: -0.3 }], ['ball', 0.35, 0.35, 0.35, 2.8, 6.1, -0.6, W, { t: 1, g: 2 }]],
  mast: [['taper', 0.7, 0.8, 0.7, 0, 0.4, 0, '#6d6488'], ['box', 0.12, 6.4, 0.12, 0.28, 3.2, 0.28, STEEL, { rz: 0.04, rx: -0.04 }], ['box', 0.12, 6.4, 0.12, -0.28, 3.2, 0.28, STEEL, { rz: -0.04, rx: -0.04 }], ['box', 0.12, 6.4, 0.12, 0, 3.2, -0.3, STEEL, { rx: 0.04 }], ['box', 0.8, 0.08, 0.7, 0, 1.6, 0, STEEL], ['box', 0.7, 0.08, 0.6, 0, 3, 0, STEEL], ['box', 0.55, 0.08, 0.5, 0, 4.4, 0, STEEL], ['ball', 0.5, 0.5, 0.5, 0, 6.6, 0, W, { t: 1, g: 2 }]],
  mastRing: [['ring', 2.2, 2.2, 2.2, 0, 0, 0, W, { t: 1, g: 1.4, rx: 1.57 }]],
  uplink: [['box', 1.6, 0.4, 1.6, 0, 0.2, 0, '#6d6488'], ['box', 1.1, 1.5, 1.1, 0, 1, 0, '#40365c'], ['box', 0.8, 0.5, 0.1, 0, 1.3, 0.56, W, { t: 1, g: 1.3 }], ['cone', 1.6, 0.5, 1.6, 0, 2.3, 0, CREAM, { rx: 2.5 }]],
  chute: [['cone', 2.6, 1, 2.6, 0, 3.6, 0, W, t], ['box', 0.03, 2, 0.03, 0.5, 2.4, 0, CREAM, { rz: -0.4 }], ['box', 0.03, 2, 0.03, -0.5, 2.4, 0, CREAM, { rz: 0.4 }]],
  piano: [['box', 2.4, 0.6, 1.7, 0, 0.9, 0, INK], ['box', 0.4, 0.2, 1.6, 1.3, 0.8, 0, '#ffffff'], ['box', 2.2, 0.08, 1.5, -0.2, 1.7, -0.3, INK, { rx: -0.7 }], ['box', 0.15, 0.7, 0.15, 1, 0.3, 0.6, INK], ['box', 0.15, 0.7, 0.15, 1, 0.3, -0.6, INK], ['box', 0.15, 0.7, 0.15, -1, 0.3, 0, INK]],
  disco: [['ball', 1, 1, 1, 0, 0.5, 0, '#e8e2ff', glow(0.5)], ['box', 0.2, 1.02, 0.2, 0, 0.5, 0, HOT, glow(1.2)], ['box', 1.02, 0.2, 0.2, 0, 0.5, 0, AQ, glow(1.2)], ['box', 0.2, 0.2, 1.02, 0, 0.5, 0, SUN, glow(1.2)]],
};

/* Scenery. c = theme colours. */
export const scenery = (c) => {
  const frond = (a, k) => ['box', 1.5, 0.06, 0.4, Math.cos(a) * 0.75 + 0.18, 3.0 - (k % 2) * 0.12, -Math.sin(a) * 0.75, k % 2 ? c.leaf : c.leaf2, { ry: a, rz: -0.35 }];
  return {
    palm: [['cyl6', 0.24, 1.1, 0.24, 0, 0.5, 0, c.trunk, { rz: -0.06 }], ['cyl6', 0.21, 1.1, 0.21, 0.06, 1.5, 0, c.trunk, { rz: -0.1 }], ['cyl6', 0.18, 1.1, 0.18, 0.15, 2.5, 0, c.trunk, { rz: -0.12 }], ...[0, 1, 2, 3, 4, 5, 6].map((k) => frond((k / 7) * 6.283, k)), ['ball', 0.3, 0.3, 0.3, 0.2, 2.9, 0.1, '#7a4a35']],
    pine: [['cyl6', 0.26, 0.8, 0.26, 0, 0.3, 0, c.trunk], ['cone', 1.7, 1.3, 1.7, 0, 1.15, 0, c.leaf], ['cone', 1.35, 1.2, 1.35, 0, 1.9, 0, c.leaf2], ['cone', 0.95, 1.1, 0.95, 0, 2.6, 0, c.leaf], ['cone', 0.6, 0.6, 0.6, 0, 2.95, 0, '#f4f1ff']],
    cactus: [['cyl6', 0.46, 1.9, 0.46, 0, 0.9, 0, c.leaf], ['cyl6', 0.3, 0.6, 0.3, 0.42, 0.9, 0, c.leaf, { rz: 1.57 }], ['cyl6', 0.3, 0.8, 0.3, 0.62, 1.25, 0, c.leaf2], ['cyl6', 0.28, 0.5, 0.28, -0.36, 1.2, 0, c.leaf, { rz: 1.57 }], ['cyl6', 0.28, 0.6, 0.28, -0.52, 1.5, 0, c.leaf2], ['ball', 0.22, 0.2, 0.22, 0, 1.9, 0, HOT]],
    rock: [['rock', 1.3, 1.2, 1.2, 0, 0.35, 0, c.rock], ['rock', 0.7, 0.6, 0.7, 0.35, 0.2, 0.3, c.rock2]],
    bush: [['ball', 0.9, 0.55, 0.9, 0, 0.2, 0, c.leaf], ['ball', 0.6, 0.5, 0.6, 0.3, 0.25, 0.2, c.leaf2]],
    sandbag: [['ball', 1.1, 0.46, 0.6, 0, 0.22, 0, '#d8b98a'], ['ball', 0.6, 0.42, 0.56, 0.28, 0.55, 0, '#c9a877'], ['ball', 0.6, 0.42, 0.56, -0.28, 0.55, 0, '#e0c497']],
    crate: [['box', 0.92, 0.85, 0.92, 0, 0.43, 0, WOOD], ['box', 0.98, 0.12, 0.98, 0, 0.78, 0, '#c78d62'], ['box', 0.98, 0.12, 0.98, 0, 0.08, 0, '#c78d62']],
    barrel: [['cyl', 0.74, 0.95, 0.74, 0, 0.48, 0, '#d63b6f'], ['cyl', 0.78, 0.1, 0.78, 0, 0.7, 0, SUN, glow(0.8)], ['cyl', 0.6, 0.04, 0.6, 0, 0.97, 0, INK]],
    fence: [['box', 1, 0.08, 0.08, 0, 0.8, 0, c.fence], ['box', 1, 0.08, 0.08, 0, 0.45, 0, c.fence], ['box', 0.12, 1, 0.12, -0.35, 0.5, 0, c.fence], ['box', 0.12, 1, 0.12, 0.35, 0.5, 0, c.fence]],
    lamp: [['cyl6', 0.14, 3.2, 0.14, 0, 1.6, 0, INK], ['box', 0.9, 0.1, 0.14, 0.3, 3.2, 0, INK], ['box', 0.45, 0.12, 0.26, 0.6, 3.1, 0, c.lamp, glow(2.2)]],
    arcade: [['box', 0.8, 1.7, 0.75, 0, 0.85, 0, '#5a2f8f'], ['box', 0.66, 0.5, 0.1, 0, 1.25, 0.36, AQ, glow(1.3)], ['box', 0.7, 0.2, 0.3, 0, 0.9, 0.45, HOT, glow(0.5)], ['box', 0.8, 0.24, 0.8, 0, 1.75, 0, SUN, glow(0.9)]],
    shelf: [['box', 0.95, 1.5, 0.6, 0, 0.75, 0, '#6b4a5e'], ['box', 0.85, 0.25, 0.64, 0, 1.2, 0, HOT], ['box', 0.85, 0.25, 0.64, 0, 0.8, 0, AQ], ['box', 0.85, 0.25, 0.64, 0, 0.4, 0, SUN]],
    umbrella: [['cyl6', 0.1, 1.9, 0.1, 0, 0.95, 0, CREAM], ['cone', 2.3, 0.6, 2.3, 0, 2, 0, HOT], ['cone', 1.3, 0.4, 1.3, 0, 2.18, 0, CREAM]],
    wreck: [['box', 3.6, 0.6, 1.6, 0, 0.5, 0, '#6a5570'], ['box', 1.7, 0.5, 1.4, -0.2, 1, 0, '#3f3450'], ['box', 0.9, 0.14, 1.4, 1.2, 0.86, 0, '#8a6b66', { rz: 0.25 }], wheel(1.1, 0.7), wheel(-1.1, -0.7), wheel(-1.1, 0.7, 0.26)],
    wall: [['box', 1, 2.3, 1, 0, 1.15, 0, W, t], ['box', 1.06, 0.18, 1.06, 0, 2.36, 0, c.trim], ['box', 1.04, 0.22, 1.04, 0, 0.11, 0, INK]],
    window: [['box', 1, 0.9, 1, 0, 0.45, 0, W, t], ['box', 1, 0.35, 1, 0, 2.12, 0, W, t], ['box', 1.06, 0.18, 1.06, 0, 2.36, 0, c.trim], ['box', 0.94, 1.1, 0.2, 0, 1.45, 0, c.pane, glow(0.55)]],
    deckpost: [['cyl6', 0.36, 1.4, 0.36, 0, -0.75, 0, '#5d3d4a']],
    rockcol: [['box', 1.02, 1, 1.02, 0, 0.5, 0, W, t]],
  };
};
export const wallTint = ['#ff9eb0', '#7fd6d0', '#ffd08a', '#b79cf0', '#8f9be8', '#f08fc4'];

export const THEMES = {
  beach: { name: 'beach', sun: '#ffc48a', sunI: 2.5, sky: '#c58cff', gnd: '#ff8a8a', hemi: 1.25, grass: ['#6fae6a', '#5d9d68', '#83bf72'], sand: ['#f6cf9b', '#eebf8c', '#fbdcae'], dirt: ['#c98d6b', '#b97d62'], road: ['#5a4a6e', '#524366'], conc: ['#b7a5bf', '#ac99b6'], water: ['#1d3f86', '#2fa3bf', '#ff9fb4'], leaf: '#3aa88a', leaf2: '#4fc79a', trunk: '#a8714f', rock: '#a07a94', rock2: '#8a688a', trim: '#fff0dc', pane: '#ffe08a', lamp: '#ffd9a0', fence: '#fff0dc', grid: '#ff5fae', back: '#2b1450', dir: [-0.6, 1, 0.55] },
  city: { name: 'city', sun: '#ff9ad0', sunI: 1.75, sky: '#8f7bff', gnd: '#5b2d7a', hemi: 1.5, grass: ['#4f8f7c', '#468472', '#5c9e86'], sand: ['#c9a6b8', '#bd9aae'], dirt: ['#8a6a86', '#7d5f7c'], road: ['#3c3458', '#373052'], conc: ['#8b7fae', '#8074a5', '#968ab8'], water: ['#1c2a6b', '#3a6fc0', '#ff7ac8'], leaf: '#2fa394', leaf2: '#3fc4a8', trunk: '#8a5f6a', rock: '#6f6394', rock2: '#5e5384', trim: '#ffd1ea', pane: '#7df0ff', lamp: '#ff9adf', fence: '#b9a9e6', grid: '#39e6f2', back: '#1a0f3d', dir: [-0.7, 1, 0.4] },
  desert: { name: 'desert', sun: '#ffd19a', sunI: 2.6, sky: '#ff9fc0', gnd: '#c96a5a', hemi: 1.2, grass: ['#a8a86a', '#989a62'], sand: ['#eeb07e', '#e5a274', '#f5be8c'], dirt: ['#c97e62', '#bb7159'], road: ['#5f4a66', '#57435f'], conc: ['#c4a5a8', '#b8989e'], water: ['#25508a', '#4fb3b8', '#ffc08a'], leaf: '#4f9a78', leaf2: '#63b088', trunk: '#8f5f4a', rock: '#b05f62', rock2: '#944f5c', trim: '#ffe3c0', pane: '#8ff0e6', lamp: '#ffe0a0', fence: '#d9a07a', grid: '#ff8a4f', back: '#3a1440', dir: [-0.75, 0.9, 0.35] },
  snow: { name: 'snow', sun: '#ffb9c9', sunI: 1.9, sky: '#a9b8ff', gnd: '#8f7fd0', hemi: 1.5, grass: ['#dfe3fb', '#d3d8f6'], sand: ['#e8e4f6', '#dcd8f0'], dirt: ['#a893b8', '#9a86ac'], road: ['#6a628f', '#625a86'], conc: ['#b4aed2', '#a9a2c9'], water: ['#1f3f8f', '#5fa8d8', '#ffb0d0'], leaf: '#2f7f86', leaf2: '#3d959a', trunk: '#6f4f5f', rock: '#7d79a8', rock2: '#6a6698', trim: '#ffffff', pane: '#ffcf7a', lamp: '#ffdca0', fence: '#8f7fb0', grid: '#8fa8ff', back: '#1b1748', dir: [-0.55, 0.8, 0.6] },
  pier: { name: 'pier', sun: '#ff8fc4', sunI: 1.6, sky: '#6f7bff', gnd: '#4a2070', hemi: 1.45, grass: ['#4f9a86', '#468f7c'], sand: ['#d9a7a8', '#cf9ba0', '#e2b3b0'], dirt: ['#9a6f80', '#8c6476'], road: ['#46396a', '#403362'], conc: ['#8d80b0', '#8276a6'], water: ['#141a5c', '#2c5fb8', '#ff5fb8'], leaf: '#2f9f9a', leaf2: '#42c0b0', trunk: '#8a5f6a', rock: '#6f6394', rock2: '#5e5384', trim: '#ffc4e8', pane: '#ffe27a', lamp: '#7df0ff', fence: '#b9a9e6', grid: '#ff4fa3', back: '#120a35', dir: [-0.65, 0.95, 0.5] },
};
