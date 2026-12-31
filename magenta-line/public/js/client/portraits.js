// Little sprites of the troopers and vehicles for menus, photographed from the real models.
import * as T from '../../vendor/three.module.js';
import { build, toyMaterial, soldier, vehicle, GUN_LOOK } from './models.js';
import { Batch } from './render.js';
import { KITS } from '../shared/defs.js';

const cache = new Map(), col = (h) => new T.Color(h);
function shoot(r, parts, tint, W, H, span, at, yaw) {
  const sc = new T.Scene(), mat = toyMaterial(), made = []; sc.add(new T.HemisphereLight('#ffe2f2', '#6a4aa0', 2.1)); const sun = new T.DirectionalLight('#fff0d8', 2.6); sun.position.set(3, 6, 5); sc.add(sun);
  for (const [p, x, y, z, a, pitch, c] of parts) { if (!p) continue; const b = new Batch(sc, build(p), mat, 1, false); b.put(x, y, z, a, 1, 1, 1, c || tint, pitch || 0, 0); b.end(); made.push(b); }
  sc.rotation.y = -yaw; const cam = new T.OrthographicCamera((-span * W) / H / 2, (span * W) / H / 2, span / 2, -span / 2, 0.1, 40); cam.position.set(0, at + 5, 10); cam.lookAt(0, at, 0);
  const rt = new T.WebGLRenderTarget(W, H, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }), old = r.getRenderTarget(), px = new Uint8Array(W * H * 4), cc = r.getClearColor(new T.Color()), ca = r.getClearAlpha();
  r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(old); r.setClearColor(cc, ca); rt.dispose(); mat.dispose(); for (const b of made) { b.mesh.geometry.dispose(); b.mesh.dispose(); }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[((H - 1 - y) * W + x) * 4 + 3] > 40;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, q = ((H - 1 - y) * W + x) * 4; if (on(x, y)) { for (let k = 0; k < 3; k++) im.data[o + k] = Math.round((px[q + k] / 255) ** (1 / 2.2) * 255 / 18) * 18; im.data[o + 3] = 255; } else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) { im.data[o] = 27; im.data[o + 1] = 15; im.data[o + 2] = 51; im.data[o + 3] = 255; } }
  g.putImageData(im, 0, 0); return c.toDataURL();
}
export function kitPic(stage, kit, color, gun = 0) {
  const key = kit + color + gun; if (cache.has(key)) return cache.get(key); const S = soldier, c = col(color), n = null; let url = '';
  try { url = shoot(stage.r, [[S.leg, 0, 0.66, 0.14, 0, 0.35], [S.leg, 0, 0.66, -0.14, 0, -0.35], [S.body, 0, 0, 0, 0, 0], [S.arms, 0, 0, 0, 0, 0], [S.head, 0, 0, 0, 0, 0, col(['#f2c39b', '#8d5a3c', '#c98b62', '#5f3b2a', '#e8b08a', '#a86f4a', '#c98b62'][KITS[kit].n])], [S.hat, 0, 0, 0, 0, 0], [S['pack_' + kit], 0, 0, 0, 0, 0], [S['gun_' + (GUN_LOOK[KITS[kit].guns[gun]] || 'rifle')], 0, 0, 0, 0, 0]], c, 44, 48, 2.5, 1.02, 0.7); } catch (e) { console.warn('portrait', e); } cache.set(key, url); return url || n;
}
export function ridePic(stage, type, color) {
  const key = type + color; if (cache.has(key)) return cache.get(key); const P = vehicle[type], tx = P.tx || 0; let url = '';
  const parts = [[P.hull, 0, 0, 0, 0], [P.turret, tx, 0, 0, 0.25], [P.gun2, P.g2x || 0, 0, 0, -0.2], [P.rotor, type === 'dragonfly' ? 0.6 : -1.35, type === 'dragonfly' ? 1.65 : 1.35, 0, 0.5]]; if (type === 'strutter') for (const s of [1, -1]) { parts.push([P.thigh, 0, 2, 0.42 * s, 0, -0.45 - s * 0.2]); parts.push([P.shin, -Math.sin(0.45 + s * 0.2) * 1.1, 2 - Math.cos(0.45 + s * 0.2) * 1.1, 0.42 * s, 0, 0.5]); }
  try { url = shoot(stage.r, parts, col(color), 76, 52, type === 'hauler' || type === 'dragonfly' ? 4.6 : 4, type === 'strutter' ? 1.7 : 1, 0.6); } catch (e) { console.warn('portrait', e); } cache.set(key, url); return url;
}
