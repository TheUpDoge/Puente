// Draws the war. The scene is rendered small with an orthographic camera, then a post pass adds
// outlines, dithering and bloom and scales it up in whole pixels, like a 90s sprite game in 3D.
import * as T from '../../vendor/three.module.js';
import { build, toyMaterial, soldier, vehicle, deploy, scenery, wallTint, THEMES, GUN_LOOK } from './models.js';
import { G, S, PROPS } from '../shared/map.js';
import { VEHICLES, DEPLOYS, WEAPONS } from '../shared/defs.js';
import { F } from '../shared/protocol.js';
import { clamp, lerp, hyp, RNG } from '../shared/util.js';

const PITCH = 0.98, SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V1 = new T.Vector3(), V2 = new T.Vector3(), C = new T.Color();
const col = (h) => new T.Color(h);

export class Batch {
  constructor(scene, geo, mat, cap, shadow = true) {
    const m = (this.mesh = new T.InstancedMesh(geo, mat, cap)); this.cap = cap; this.n = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(T.DynamicDrawUsage); m.count = 0; scene.add(m); this.a = m.instanceMatrix.array; this.c = m.instanceColor.array;
  }
  put(x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, c = null, pitch = 0, roll = 0) { if (this.n >= this.cap) return -1; return this.set(this.n++, x, y, z, yaw, sx, sy, sz, c, pitch, roll); }
  set(i, x, y, z, yaw, sx, sy, sz, c, pitch = 0, roll = 0) {
    const a = this.a, o = i * 16;
    if (!pitch && !roll) { const co = Math.cos(yaw), si = Math.sin(yaw); a[o] = co * sx; a[o + 1] = 0; a[o + 2] = si * sx; a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 8] = -si * sz; a[o + 9] = 0; a[o + 10] = co * sz; }
    else { M.compose(V1.set(0, 0, 0), Q.setFromEuler(E.set(roll, -yaw, pitch, 'YXZ')), V2.set(sx, sy, sz)); for (let k = 0; k < 11; k++) a[o + k] = M.elements[k]; }
    a[o + 3] = a[o + 7] = a[o + 11] = 0; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    if (c) { this.c[i * 3] = c.r; this.c[i * 3 + 1] = c.g; this.c[i * 3 + 2] = c.b; } return i;
  }
  hide(i) { const o = i * 16; for (let k = 0; k < 11; k++) this.a[o + k] = 0; this.mesh.instanceMatrix.needsUpdate = true; }
  begin() { this.n = 0; }
  end() { const m = this.mesh; m.count = this.n; if (!this.n) return; const A = m.instanceMatrix, B = m.instanceColor; A.clearUpdateRanges(); A.addUpdateRange(0, this.n * 16); A.needsUpdate = true; B.clearUpdateRanges(); B.addUpdateRange(0, this.n * 3); B.needsUpdate = true; }
}

const QUAD_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; const r = (this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.autoClear = false;
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 220); this.focus = { x: 40, y: 40 }; this.zoom = 1; this.ppu = 17; this.shake = 0; this.time = 0; this.lookQuality = 'high';
    this.quadScene = new T.Scene(); this.quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    const sm = (frag, uniforms) => new T.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.brightM = sm('uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.95, 1.7, l), 1.0); }', { t: { value: null } });
    this.blurM = sm('uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.27; c += (texture2D(t, vUv + d*1.4).rgb + texture2D(t, vUv - d*1.4).rgb) * 0.23; c += (texture2D(t, vUv + d*3.3).rgb + texture2D(t, vUv - d*3.3).rgb) * 0.135; gl_FragColor = vec4(c, 1.0); }', { t: { value: null }, d: { value: new T.Vector2() } });
    this.postM = sm(`uniform sampler2D tc, td, tb; uniform vec2 res, off; uniform float range, scan, hurt, mono; uniform vec3 edge; varying vec2 vUv;
      float bayer(vec2 p){ ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y*4; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i]) + 0.5) / 16.0 - 0.5; }
      void main(){
        vec2 uv = vUv + off; vec2 p = floor(uv * res), c = (p + 0.5) / res, s = 1.0 / res;
        vec3 k = texture2D(tc, c).rgb; float d = texture2D(td, c).r;
        float e = 0.0; e = max(e, texture2D(td, c + vec2(s.x, 0.)).r - d); e = max(e, texture2D(td, c - vec2(s.x, 0.)).r - d); e = max(e, texture2D(td, c + vec2(0., s.y)).r - d); e = max(e, texture2D(td, c - vec2(0., s.y)).r - d);
        float ol = smoothstep(0.42, 0.75, e * range); k = mix(k, min(k * 0.32, vec3(0.5)) + edge * 0.05, ol * 0.8);
        k += texture2D(tb, uv).rgb * 0.85;
        k = k * (1.0 + k * 0.12) / (1.0 + k * 0.42); k = pow(max(k, 0.0), vec3(1.0 / 2.2));
        float g = dot(k, vec3(0.3, 0.59, 0.11)); k = mix(vec3(g), k, 1.18); k = mix(k, vec3(g) * vec3(0.95, 0.8, 1.05), mono);
        k = floor(k * 26.0 + 0.5 + bayer(p) * 0.9) / 26.0;
        vec2 v = vUv - 0.5; float vig = dot(v, v); k *= 1.0 - vig * 0.42; k = mix(k, vec3(1.0, 0.16, 0.36), hurt * smoothstep(0.1, 0.5, vig));
        k *= 1.0 - scan * 0.13 * step(0.5, fract(uv.y * res.y)); gl_FragColor = vec4(k, 1.0);
      }`, { tc: { value: null }, td: { value: null }, tb: { value: null }, res: { value: new T.Vector2() }, off: { value: new T.Vector2() }, range: { value: 219 }, scan: { value: 0 }, hurt: { value: 0 }, mono: { value: 0 }, edge: { value: col('#6a2bd0') } });
    this.mat = toyMaterial(); this.size();
  }
  size() {
    const w = Math.max(2, this.canvas.clientWidth || innerWidth), h = Math.max(2, this.canvas.clientHeight || innerHeight), dpr = Math.min(2, devicePixelRatio || 1); if (w === this.w && h === this.h && this.lastPpu === this.ppu) return;
    this.w = w; this.h = h; this.lastPpu = this.ppu; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.fit(true);
  }
  /** View size in world units: about the same battlefield area on a phone or a wide monitor. */
  fit(force) {
    const a = this.w / this.h, base = 25 * this.zoom, vh = a >= 1.2 ? base * 0.94 : base * Math.min(1.5, 1.05 / Math.sqrt(a)), vw = vh * a; this.vw = vw; this.vh = vh;
    const c = this.cam; c.left = -vw / 2; c.right = vw / 2; c.top = vh / 2; c.bottom = -vh / 2; c.updateProjectionMatrix();
    const maxH = this.h * Math.min(2, devicePixelRatio || 1), rh = Math.round(Math.min(maxH, this.ppu ? 25 * this.ppu * (a >= 1.2 ? 0.94 : Math.min(1.5, 1.05 / Math.sqrt(a))) : maxH)), rw = Math.round(rh * a);
    if (!force && this.rw === rw && this.rh === rh) return; this.rw = rw; this.rh = rh;
    for (const k of ['rt', 'b1', 'b2']) { this[k]?.depthTexture?.dispose(); this[k]?.dispose(); }
    this.rt = new T.WebGLRenderTarget(rw, rh, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.rt.depthTexture = new T.DepthTexture(rw, rh, T.UnsignedIntType); this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = T.NearestFilter;
    const bw = Math.max(1, rw >> 1), bh = Math.max(1, rh >> 1); this.b1 = new T.WebGLRenderTarget(bw, bh, { type: T.HalfFloatType, depthBuffer: false }); this.b2 = new T.WebGLRenderTarget(bw, bh, { type: T.HalfFloatType, depthBuffer: false });
  }

  /* ---------------- building the map ---------------- */
  load(map, teamColors) {
    this.dispose(); const sc = (this.scene = new T.Scene()), th = (this.theme = THEMES[map.theme]); this.map = map; sc.background = col(th.back); this.rng = new RNG(map.seed);
    this.team = teamColors.map(col);
    const sun = (this.sun = new T.DirectionalLight(th.sun, th.sunI)); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03; sc.add(sun, sun.target); sc.add(new T.HemisphereLight(th.sky, th.gnd, th.hemi));
    this.flashes = Array.from({ length: 3 }, () => { const l = new T.PointLight('#ffb060', 0, 15, 1.4); sc.add(l); return { l, t: 0, p: 0 }; });
    this.paintGround(); this.buildTerrain(); this.buildScenery(); this.buildDynamic();
  }
  dispose() { if (!this.scene) return; this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose?.(); const m = o.material; if (m && m !== this.mat) { m.map?.dispose?.(); m.dispose?.(); } }); this.groundTex?.dispose(); this.maskTex?.dispose(); this.scene = null; }

  paintGround() {
    const { map, theme: th } = this, U = 10, W = map.w * U, H = map.h * U, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'), im = cx.createImageData(W, H), px = new Uint32Array(im.data.buffer);
    const rgb = (h) => { const n = parseInt(h.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16); };
    const pal = []; pal[G.GRASS] = th.grass; pal[G.SAND] = th.sand; pal[G.ROAD] = th.road; pal[G.CONCRETE] = th.conc; pal[G.DIRT] = th.dirt; pal[G.SHALLOW] = [th.sand[1], th.sand[0]]; pal[G.DEEP] = ['#2a2560', '#251f55']; pal[G.BRIDGE] = ['#a8745c', '#96654f', '#b58068']; pal[G.SNOW] = ['#eef0ff', '#e2e6fb', '#f8f8ff']; pal[G.ICE] = ['#a9d8f4', '#98cbec', '#c2e6fa']; pal[G.FLOOR] = ['#f2c6cf', '#fff0e6']; pal[G.BOARDS] = ['#b98264', '#a87457', '#c79070']; pal[G.ROCK] = [th.rock2, th.rock];
    const P = pal.map((l) => l.map(rgb)), curb = rgb(th.conc[0]), wetline = rgb('#fff6ea'), panel = rgb(th.conc[1]), N = 256, jx = new Float32Array(N * N), jy = new Float32Array(N * N), tone = new Float32Array(N * N);
    const wrap = (f, x, y) => { const u = x / N, v = y / N; return lerp(lerp(f(x, y), f(x - N, y), u), lerp(f(x, y - N), f(x - N, y - N), u), v); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; jx[i] = (wrap((a, b) => map.noise(a * 0.13 + 900, b * 0.13), x, y) - 0.5) * 1.5; jy[i] = (wrap((a, b) => map.noise(a * 0.13, b * 0.13 + 900), x, y) - 0.5) * 1.5; tone[i] = wrap((a, b) => map.noise(a * 0.035 + 50, b * 0.035) * 0.65 + map.noise(a * 0.12, b * 0.12 + 70) * 0.35, x, y); }
    const hard = new Set([G.ROAD, G.CONCRETE, G.FLOOR, G.BOARDS, G.BRIDGE]), g = map.ground, w = map.w;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y & 255) * N + (x & 255), cxl = (x / U) | 0, cyl = (y / U) | 0; let t = g[cyl * w + cxl];
      if (!hard.has(t)) { const X = clamp((x / U + jx[i]) | 0, 0, w - 1), Y = clamp((y / U + jy[i]) | 0, 0, map.h - 1), t2 = g[Y * w + X]; if (!hard.has(t2)) t = t2; }
      const h = Math.imul(x * 73856093 ^ y * 19349663, 2654435761) >>> 0, r = h / 4294967296, L = P[t], n = tone[i]; let c = L[n > 0.62 && L[2] ? 2 : n > 0.47 ? 0 : 1 % L.length]; if (r > 0.965) c = L[(h & 7) % L.length];
      if (t === G.ROAD || t === G.CONCRETE) { const near = (dx, dy) => g[clamp(cyl + dy, 0, map.h - 1) * w + clamp(cxl + dx, 0, w - 1)], fx = x % U, fy = y % U; if (t === G.ROAD) { if ((fx < 2 && near(-1, 0) !== G.ROAD) || (fx >= U - 2 && near(1, 0) !== G.ROAD) || (fy < 2 && near(0, -1) !== G.ROAD) || (fy >= U - 2 && near(0, 1) !== G.ROAD)) c = curb; } else if (x % (U * 4) === 0 || y % (U * 4) === 0) c = panel; }
      else if (t === G.FLOOR) c = P[t][(((x / (U * 1)) | 0) + ((y / (U * 1)) | 0)) & 1];
      else if (t === G.BOARDS || t === G.BRIDGE) { const b = (x / 5) | 0; c = L[(Math.imul(b, 7) + ((y + b * 13) / 34 | 0)) % L.length]; if (x % 5 === 0) c = rgb('#7d5346'); }
      else if (t === G.SHALLOW && r > 0.985) c = wetline;
      px[y * W + x] = c;
    }
    cx.putImageData(im, 0, 0);
    cx.strokeStyle = th.name === 'snow' ? '#c9c2ea' : '#ffdf9a'; cx.lineWidth = 2; cx.setLineDash([14, 14]); for (const r of map.roads) { cx.beginPath(); r.pts.forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x * U, y * U)); cx.stroke(); } cx.setLineDash([]);
    cx.globalCompositeOperation = 'lighter'; for (const p of map.props) if (!p.gone && (p.t === 'lamp' || p.t === 'arcade')) { const R = p.t === 'lamp' ? 34 : 18, gr = cx.createRadialGradient(p.x * U, p.y * U, 0, p.x * U, p.y * U, R); gr.addColorStop(0, p.t === 'lamp' ? th.lamp + '88' : '#39e6f266'); gr.addColorStop(1, '#00000000'); cx.fillStyle = gr; cx.fillRect(p.x * U - R, p.y * U - R, R * 2, R * 2); } cx.globalCompositeOperation = 'source-over';
    map.bases.forEach((b, i) => { if (map.id.startsWith('op:') && i) return; cx.strokeStyle = '#' + this.team[i].getHexString() + 'aa'; cx.lineWidth = 4; cx.beginPath(); cx.arc(b.x * U, b.y * U, b.r * U, 0, 7); cx.stroke(); cx.lineWidth = 1.5; cx.beginPath(); cx.arc(b.x * U, b.y * U, (b.r - 0.8) * U, 0, 7); cx.stroke(); });
    const tx = (this.groundTex = new T.CanvasTexture(cv)); tx.colorSpace = T.SRGBColorSpace; tx.magFilter = T.NearestFilter; tx.minFilter = T.LinearFilter; tx.generateMipmaps = false; tx.flipY = false; this.groundCanvas = cv;
  }
  buildTerrain() {
    const { map, scene, theme: th } = this, { w, h } = map, wet = (t) => t === G.DEEP || t === G.BRIDGE || t === G.BOARDS;
    const cellH = (x, y) => { const t = map.ground[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)]; return wet(t) ? -1.4 : t === G.SHALLOW ? -0.34 : 0; };
    const pos = new Float32Array((w + 1) * (h + 1) * 3), uv = new Float32Array((w + 1) * (h + 1) * 2), idx = []; let sea = 0;
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { const i = y * (w + 1) + x; pos[i * 3] = x; pos[i * 3 + 1] = (cellH(x - 1, y - 1) + cellH(x, y - 1) + cellH(x - 1, y) + cellH(x, y)) / 4; pos[i * 3 + 2] = y; uv[i * 2] = x / w; uv[i * 2 + 1] = y / h; if (x < w && y < h) { idx.push(i, i + w + 1, i + 1, i + 1, i + w + 1, i + w + 2); if ((x < 2 || y < 2 || x > w - 3 || y > h - 3) && map.ground[y * w + x] === G.DEEP) sea++; } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const gm = new T.Mesh(geo, new T.MeshLambertMaterial({ map: this.groundTex })); gm.receiveShadow = true; scene.add(gm);
    // Decks: planks over the water, with a visible south edge.
    const dp = [], du = [], dn = [], quad = (a, b, c, d, n) => { for (const p of [a, b, c, a, c, d]) { dp.push(p[0], p[1], p[2]); du.push(p[3], p[4]); dn.push(...n); } }, posts = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = map.ground[y * w + x]; if (t !== G.BRIDGE && t !== G.BOARDS) continue; quad([x, 0.01, y, x / w, y / h], [x, 0.01, y + 1, x / w, (y + 1) / h], [x + 1, 0.01, y + 1, (x + 1) / w, (y + 1) / h], [x + 1, 0.01, y, (x + 1) / w, y / h], [0, 1, 0]); const s = map.ground[Math.min(h - 1, y + 1) * w + x]; if (s === G.DEEP || s === G.SHALLOW) { quad([x, 0.01, y + 1, x / w, y / h], [x, -0.35, y + 1, x / w, (y + 0.3) / h], [x + 1, -0.35, y + 1, (x + 1) / w, (y + 0.3) / h], [x + 1, 0.01, y + 1, (x + 1) / w, y / h], [0, 0, 1]); if (x % 3 === 0) posts.push([x + 0.5, y + 0.9]); } }
    if (dp.length) { const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute(dp, 3)); dg.setAttribute('uv', new T.Float32BufferAttribute(du, 2)); dg.setAttribute('normal', new T.Float32BufferAttribute(dn, 3)); const dm = new T.Mesh(dg, new T.MeshLambertMaterial({ map: this.groundTex })); dm.receiveShadow = dm.castShadow = true; scene.add(dm); }
    this.posts = posts;
    const mask = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { const t = map.ground[i], v = wet(t) ? 255 : t === G.SHALLOW ? 130 : 0; mask[i * 4] = v; mask[i * 4 + 3] = 255; }
    const mt = (this.maskTex = new T.DataTexture(mask, w, h)); mt.magFilter = mt.minFilter = T.LinearFilter; mt.needsUpdate = true; const isSea = sea > (w + h) * 1.5;
    this.waterM = new T.ShaderMaterial({ uniforms: { m: { value: mt }, t: { value: 0 }, s: { value: new T.Vector2(w, h) }, a: { value: col(th.water[0]) }, b: { value: col(th.water[1]) }, c: { value: col(th.water[2]) }, sea: { value: isSea ? 1 : 0 } }, vertexShader: 'varying vec2 p; void main(){ p = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D m; uniform float t, sea; uniform vec2 s; uniform vec3 a, b, c; varying vec2 p;
        float h(vec2 q){ return fract(sin(dot(q, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 u = p / s; float d = texture2D(m, u).r; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) d = 1.;
          float w = n(p * 0.35 + vec2(t * 0.25, t * 0.12)) * 0.6 + n(p * 0.9 - t * 0.3) * 0.4; vec3 k = mix(b, a, smoothstep(0.35, 0.95, d + (w - 0.5) * 0.18));
          float row = floor(p.y * 2.5), band = n(vec2(p.x * 0.16 + sin(row) * 3. + t * 0.22, row * 1.7)); k = mix(k, c, smoothstep(0.7, 0.86, band) * 0.6 * smoothstep(0.4, 0.9, d)); k += c * step(0.93, n(vec2(p.x * 1.3 - t * 0.5, row * 3.1))) * 0.35;
          float foam = smoothstep(0.44, 0.3, d + sin(t * 1.4 + w * 9.) * 0.07); k = mix(k, vec3(1., .95, .96), foam * step(0.42, w) * 0.85); gl_FragColor = vec4(k * 1.05, 1.0); }` });
    const water = new T.Mesh(new T.PlaneGeometry(isSea ? w + 160 : w, isSea ? h + 160 : h), this.waterM); water.rotation.x = -Math.PI / 2; water.position.set(w / 2, -0.24, h / 2); scene.add(water);
    // Past the edge of the map there is only signal: a neon grid.
    this.gridM = new T.ShaderMaterial({ uniforms: { c: { value: col(th.grid) }, b: { value: col(th.back) }, s: { value: new T.Vector2(w, h) }, t: { value: 0 } }, vertexShader: 'varying vec2 p; void main(){ p = (modelMatrix * vec4(position, 1.0)).xz; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 c, b; uniform vec2 s; uniform float t; varying vec2 p; void main(){ vec2 g = abs(fract(p / 4.0) - 0.5); float l = smoothstep(0.47, 0.5, max(g.x, g.y)); vec2 o = max(-p, p - s); float d = max(o.x, o.y); float f = exp(-max(d, 0.) * 0.035); gl_FragColor = vec4(b * 0.6 + c * l * f * (0.75 + 0.25 * sin(d * 0.6 - t * 2.)), 1.0); }' });
    if (!isSea) { const g = new T.Mesh(new T.PlaneGeometry(w + 160, h + 160), this.gridM); g.rotation.x = -Math.PI / 2; g.position.set(w / 2, -0.6, h / 2); scene.add(g); }
    const rim = build([['box', w, 0.12, 0.12, w / 2, 0.08, 0.5, th.grid, { g: 1.6 }], ['box', w, 0.12, 0.12, w / 2, 0.08, h - 0.5, th.grid, { g: 1.6 }], ['box', 0.12, 0.12, h, 0.5, 0.08, h / 2, th.grid, { g: 1.6 }], ['box', 0.12, 0.12, h, w - 0.5, 0.08, h / 2, th.grid, { g: 1.6 }]]); scene.add(new T.Mesh(rim, this.mat));
  }
  buildScenery() {
    const { map, scene, theme: th } = this, models = scenery(th), by = {}; this.sb = {}; this.slot = [];
    for (const p of map.props) (by[p.t] ||= []).push(p);
    for (const t of ['sandbag']) by[t] ||= [];
    for (const [t, list] of Object.entries(by)) { this.sb[t] = new Batch(scene, build(models[t]), this.mat, list.length + (t === 'sandbag' ? 920 : 0) + 1); for (const p of list) this.addProp(p); }
    for (const b of Object.values(this.sb)) b.end();
    let n = 0; for (let k = 0; k < map.mesa.length; k++) if (map.mesa[k]) n++;
    this.rock = new Batch(scene, build(models.rockcol), this.mat, n + 1); this.rockAt = new Map(); const R1 = col(th.rock), R2 = col(th.rock2);
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) { const k = y * map.w + x, m = map.mesa[k]; if (!m) continue; const inner = Math.min(map.mesa[k - 1] || 0, map.mesa[k + 1] || 0, map.mesa[k - map.w] || 0, map.mesa[k + map.w] || 0), hh = Math.min(3.4, m * 0.55 + (inner ? map.noise(x * 0.3, y * 0.3) * 1.5 : -0.5) + map.noise(x * 1.7, y * 1.7) * 0.5); C.copy(R2).lerp(R1, clamp(hh / 3, 0, 1)); if ((x * 7 + y * 3) % 5 === 0) C.multiplyScalar(1.12); if (th.name === 'snow' && hh > 1.6) C.set('#eef0ff'); this.rockAt.set(k, this.rock.put(x + 0.5, -0.05, y + 0.5, 0, 1, hh, 1, C)); } this.rock.end();
    if (this.posts.length) { const pb = new Batch(scene, build(models.deckpost), this.mat, this.posts.length); for (const [x, y] of this.posts) pb.put(x, 0, y); pb.end(); }
    this.roofs = []; for (const b of map.buildings) this.addBuilding(b);
    this.wheels = map.decor.filter((d) => d.t === 'wheel').map((d) => { const parts = [], R = 6.5, cs = ['#ff3d9a', '#39e6f2', '#ffb347', '#c6ff4a']; for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; parts.push(['box', 1.75, 0.22, 0.22, Math.cos(a) * R, Math.sin(a) * R, 0, cs[i % 4], { rz: a + 1.57, g: 1.3 }]); } for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; parts.push(['box', R, 0.1, 0.1, Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0, '#cfc8ee', { rz: a }], ['ball', 1.1, 1.1, 0.9, Math.cos(a) * R, Math.sin(a) * R, 0.1, cs[i % 4], { g: 0.4 }]); } const m = new T.Mesh(build(parts), this.mat); m.position.set(d.x, 7.6, d.y); m.castShadow = true; scene.add(m); const legs = new T.Mesh(build([['box', 0.3, 8, 0.3, -1.8, 3.8, -0.6, '#8d86a8', { rz: -0.24 }], ['box', 0.3, 8, 0.3, 1.8, 3.8, -0.6, '#8d86a8', { rz: 0.24 }]]), this.mat); legs.position.set(d.x, 0, d.y); scene.add(legs); return m; });
  }
  addProp(p) {
    const b = this.sb[p.t]; if (!b || p.gone) return; const v = 0.9 + ((p.id * 37) % 20) / 90, big = ['palm', 'pine', 'cactus', 'rock', 'bush'].includes(p.t) ? v * 1.12 : 1; C.set(p.t === 'wall' || p.t === 'window' ? wallTint[p.v % wallTint.length] : '#ffffff');
    this.slot[p.id] = [b, b.put(p.x, 0, p.y, p.rot, big, big, big, C)];
  }
  propAdded(p) { this.addProp(p); this.sb[p.t]?.end(); }
  propGone(id) { const s = this.slot[id]; if (s) { s[0].hide(s[1]); this.slot[id] = null; for (const r of this.roofs) if (r.b.walls?.includes(id)) { r.lost++; if (!r.down && r.lost > r.b.walls.length * 0.4) { r.down = true; r.g.visible = false; this.onRoof?.(r.b); } } } }
  rockGone(k) { const i = this.rockAt.get(k); if (i !== undefined) { this.rock.hide(i); this.rockAt.delete(k); } }
  addBuilding(b) {
    const th = this.theme, g = new T.Group(), tint = wallTint[b.style % wallTint.length], dark = '#' + col(tint).multiplyScalar(0.55).getHexString(), mid = '#' + col(tint).multiplyScalar(0.8).getHexString(), rng = this.rng, neon = [th.grid, '#39e6f2', '#ffb347', '#ff3d9a'][b.style % 4], parts = []; let top;
    if (b.solid) {
      const H = (top = Math.min(6.2, b.tall * 0.62)); parts.push(['box', b.w, H, b.h, 0, H / 2, 0, tint], ['box', b.w + 0.3, 0.3, b.h + 0.3, 0, H, 0, th.trim], ['box', b.w - 0.6, 0.1, b.h - 0.6, 0, H + 0.12, 0, dark], ['box', b.w + 0.1, 0.5, b.h + 0.1, 0, 0.25, 0, '#2a1d3f']);
      for (let y = 1.3; y < H - 0.5; y += 1.25) for (let x = -b.w / 2 + 1; x < b.w / 2 - 0.4; x += 1.5) { const on = rng.chance(0.55); parts.push(['box', 0.9, 0.7, 0.12, x, y, b.h / 2 + 0.01, on ? rng.pick([th.pane, '#ff9adf', '#7df0ff']) : '#3a2f5e', { g: on ? 0.9 : 0 }]); }
      parts.push(['box', 1.6, 0.8, 1.4, -b.w / 4, H + 0.5, -b.h / 5, '#a79fc4'], ['cyl', 1.5, 1.2, 1.5, b.w / 4, H + 0.8, -b.h / 6, '#8a6b86'], ['box', 0.08, 2.2, 0.08, b.w / 3, H + 1.2, b.h / 4, '#8d86a8'], ['box', 0.2, 0.2, 0.2, b.w / 3, H + 2.3, b.h / 4, '#ff4d5e', { g: 2 }]);
    } else {
      top = 2.55; parts.push(['box', b.w + 0.3, 0.24, b.h + 0.3, 0, 2.55, 0, th.trim], ['box', b.w - 0.5, 0.1, b.h - 0.5, 0, 2.7, 0, mid], ['box', b.w + 0.36, 0.08, 0.1, 0, 2.55, b.h / 2 + 0.16, neon, { g: 1.6 }]);
      for (let x = -b.w / 2 + 1.5; x < b.w / 2 - 1; x += 2.4) parts.push(['box', 0.12, 0.06, b.h - 0.7, x, 2.76, 0, dark]);
      if (b.w > 7) parts.push(['box', 1.5, 0.7, 1.2, b.w / 4, 3.05, -b.h / 5, '#a79fc4'], ['disc', 0.9, 0.1, 0.9, b.w / 4, 3.45, -b.h / 5, '#5d5480']);
    }
    const m = new T.Mesh(build(parts), this.mat); m.castShadow = m.receiveShadow = true; g.add(m);
    if (b.sign) { const c = document.createElement('canvas'); c.width = b.sign.length * 13 + 14; c.height = 26; const x = c.getContext('2d'); x.fillStyle = '#1a1230'; x.fillRect(0, 0, c.width, 26); x.strokeStyle = neon; x.lineWidth = 2; x.strokeRect(2, 2, c.width - 4, 22); x.font = '900 18px Archivo, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff6ea'; x.fillText(b.sign, c.width / 2, 14); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.magFilter = T.NearestFilter; const sw = Math.min(b.w - 0.5, c.width / 15), s = new T.Mesh(new T.PlaneGeometry(sw, 1.7), new T.MeshBasicMaterial({ map: tx, color: '#ffffff' })); s.material.color.multiplyScalar(1.5); s.position.set(0, 3.4, b.h / 2 + 0.05); s.rotation.x = -0.45; g.add(s); }
    g.position.set(b.x + b.w / 2, 0, b.y + b.h / 2); this.scene.add(g); this.roofs.push({ b, g, lost: 0, down: false, k: 1, top });
  }
  buildDynamic() {
    const sc = this.scene, mk = (g, cap, sh = true) => new Batch(sc, build(g), this.mat, cap, sh); const d = (this.d = {});
    for (const [k, g] of Object.entries(soldier)) d['s_' + k] = mk(g, k === 'leg' ? 260 : 130);
    for (const [k, v] of Object.entries(vehicle)) for (const [part, g] of Object.entries(v)) if (Array.isArray(g) && g.length) d['v_' + k + '_' + part] = mk(g, 40);
    for (const [k, g] of Object.entries(deploy)) d['d_' + k] = mk(g, ['chute', 'mine', 'medkit', 'ammo', 'turretBase', 'turretTop'].includes(k) ? 60 : 24);
    d.cube = mk([['box', 1, 1, 1, 0, 0, 0, '#ffffff', { t: 1 }]], 700); d.spark = mk([['box', 1, 1, 1, 0, 0, 0, '#ffffff', { t: 1, g: 1.5 }]], 900, false); d.puff = new Batch(sc, build([['ball', 1, 1, 1, 0, 0, 0, '#ffffff', { t: 1, g: 0.22 }]]), toyMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 500, false); d.ringfx = mk([['ring', 2, 2, 2, 0, 0, 0, '#ffffff', { t: 1, g: 1.4, rx: 1.57 }]], 80, false);
    d.helmet = mk([['box', 0.5, 0.24, 0.5, 0, 0.12, 0, '#ffffff', { t: 1 }], ['box', 0.16, 0.06, 0.44, 0.3, 0.06, 0, '#ffffff', { t: 1 }]], 120);
    const disc = new T.CircleGeometry(1, 11); { const p = disc.attributes.position; for (let i = 1; i < p.count; i++) { const k = 0.82 + ((i * 7) % 5) * 0.08; p.setXY(i, p.getX(i) * k, p.getY(i) * k); } } disc.rotateX(-Math.PI / 2);
    const holeM = new T.MeshBasicMaterial({ color: '#241433', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), n = disc.attributes.position.count; disc.setAttribute('fx', new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
    this.holes = new Batch(sc, disc, holeM, 500, false); this.holeN = 0;
    const flat = new T.RingGeometry(0.86, 1, 28); flat.rotateX(-Math.PI / 2); const rm = new T.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }), ring = (inner, seg, cap) => { const q = new T.RingGeometry(inner, 1, seg); q.rotateX(-Math.PI / 2); return new Batch(sc, q, rm, cap, false); };
    // Three widths, so a big circle on the ground is not a wide band.
    const small = new Batch(sc, flat, rm, 90, false), mid = ring(0.95, 48, 40), wide = ring(0.98, 72, 16); this.seen = new Batch(sc, flat, new T.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false, depthTest: false }), 12, false); this.seen.mesh.renderOrder = 5; this.rings = { put: (x, y, z, a, r, ...q) => (r > 11 ? wide : r > 3.4 ? mid : small).put(x, y, z, a, r, ...q), begin: () => { this.seen.begin(); small.begin(); mid.begin(); wide.begin(); }, end: () => { this.seen.end(); small.end(); mid.end(); wide.end(); } };
    const fill = new T.CircleGeometry(1, 28); fill.rotateX(-Math.PI / 2); this.discs = new Batch(sc, fill, new T.MeshBasicMaterial({ transparent: true, opacity: 0.16, depthWrite: false }), 40, false);
  }
  hole(x, y, r) { const i = this.holeN % this.holes.cap; this.holeN++; this.holes.set(i, x, 0.03 + (i % 40) * 0.0006, y, (i * 1.7) % 6, r, 1, r, C.set('#ffffff')); this.holes.n = Math.min(this.holes.cap, this.holeN); this.holes.end(); }
  flash(x, y, z, c, power) { const f = this.flashes.reduce((a, b) => (a.t < b.t ? a : b)); f.l.position.set(x, z, y); f.l.color.set(c); f.p = power; f.t = 1; }

  /* ---------------- one frame ---------------- */
  drawSoldier(s, o = {}) {
    const d = this.d, f = s.f, tc = s.tint || this.team[s.team], y0 = s.h || 0, a = s.ang, sc = 1.18, bob = s.moving ? Math.abs(Math.sin(s.ph)) * 0.07 : 0; let y = y0 + bob, pitch = 0, roll = 0;
    if (s.swim) y -= 0.62; if (f & F.FLING) { pitch = -0.9; y += 0.5; } const ca = Math.cos(a), sa = Math.sin(a), at = (fx, fz) => [s.x + (ca * fx - sa * fz) * sc, s.y + (sa * fx + ca * fz) * sc];
    const cl = s.flash > 0 ? C.set('#ffffff').multiplyScalar(2.2) : tc; const leg = s.moving ? Math.sin(s.ph) * 0.75 : 0;
    if (!s.swim) for (const [z, l] of [[0.14, leg], [-0.14, -leg]]) { const [lx, ly] = at(0, z), dir = s.mv ?? a; d.s_leg.put(lx, y + 0.66 * sc, ly, dir, sc, sc, sc, null, l + pitch, 0); }
    d.s_body.put(s.x, y, s.y, a, sc, sc, sc, cl, pitch, roll); d.s_arms.put(s.x, y, s.y, a, sc, sc, sc, cl, pitch, roll); d['s_pack_' + s.kit].put(s.x, y, s.y, a, sc, sc, sc, tc, pitch, roll);
    const skin = SKIN[s.id % SKIN.length]; d.s_head.put(s.x, y, s.y, a, sc, sc, sc, skin, pitch, roll); d.s_hat.put(s.x, y, s.y, a, sc, sc, sc, cl, pitch, roll); d['s_gun_' + (s.look || 'rifle')].put(s.x, y, s.y, a, sc, sc, sc, tc, pitch, roll);
    if (o.chute) d.d_chute.put(s.x, y, s.y, 0, 1, 1, 1, tc);
  }
  drawVehicle(v, t) {
    const d = this.d, D = VEHICLES[v.type], P = vehicle[v.type], tc = v.team < 0 ? NEUTRAL : this.team[v.team], c = v.flash > 0 ? C.set('#ffffff').multiplyScalar(2) : tc, ca = Math.cos(v.ang), sa = Math.sin(v.ang); let y = (v.h || 0) + (D.drive === 'hover' ? 0.14 + Math.sin(t * 3 + v.id) * 0.05 : 0); const sp = hyp(v.vx, v.vy), pre = 'v_' + v.type + '_'; const lean = D.air || v.fly ? clamp((v.vx * ca + v.vy * sa) * -0.018, -0.3, 0.3) * v.alt : 0;
    if (d[pre + 'hull']) d[pre + 'hull'].put(v.x, y, v.y, v.ang, 1, 1, 1, c, lean, 0);
    if (P.turret) { const ox = P.tx || 0; d[pre + 'turret'].put(v.x + ca * ox, y + (v.type === 'strutter' && !(v.alt > 0.3) ? Math.abs(Math.sin(v.ph)) * 0.12 : 0) - (v.type === 'strutter' ? v.alt * 1.2 : 0), v.y + sa * ox, v.type === 'strutter' && v.alt > 0.3 ? v.ang : v.tur, 1, 1, 1, c, lean, 0); }
    if (P.gun2) d[pre + 'gun2'].put(v.x + ca * (P.g2x || 0), y, v.y + sa * (P.g2x || 0), v.seats & 2 || v.seats & 1 ? v.tur2 : v.ang, 1, 1, 1, c);
    if (v.type === 'dragonfly') for (const o of [0.6]) d[pre + 'rotor'].put(v.x + ca * o, y + 1.65, v.y + sa * o, (v.rot = (v.rot || 0) + (v.crewed || v.alt > 0.1 ? 0.75 : 0.02)), 1, 1, 1, null);
    if (v.type === 'skimmer') d[pre + 'rotor'].put(v.x - ca * 1.35, y + 1.35, v.y - sa * 1.35, v.ang, 1, 1, 1, null, 0, (v.rot = (v.rot || 0) + (v.crewed ? 0.8 : 0.02)));
    if (v.type === 'strutter') {
      const up = v.alt; for (const s of [1, -1]) { const lx = v.x - sa * 0.42 * s, ly = v.y + ca * 0.42 * s, sw = Math.sin(v.ph + (s > 0 ? 0 : Math.PI)) * (sp > 0.6 ? 0.6 : 0) * (1 - up), hip = y + 2 - up * 1.2, th = sw + 0.45 + up * 1.1, sh = -0.5 + Math.max(0, sw) * 0.5 - 0.1 + up * 1.7; d.v_strutter_thigh.put(lx, hip, ly, v.ang, 1, 1, 1, tc, -th * 1, 0); const kx = -Math.sin(th) * 1.1, ky = -Math.cos(th) * 1.1; d.v_strutter_shin.put(lx + ca * kx, hip + ky, ly + sa * kx, v.ang, 1, 1, 1, tc, -(th + sh * 1.6 + (sw < 0 ? -sw * 0.2 : 0)), 0); if (up > 0.15) d.v_strutter_wing.put(v.x, y + 1.35, v.y, v.ang, up, 1, s * up, tc, lean, Math.sin(t * 7) * 0.08 * s); }
    }
    if (v.chute) d.d_chute.put(v.x, y + 0.5, v.y, 0, 1.5, 1.3, 1.5, tc);
  }
  drawDeploy(q, t) {
    const d = this.d, c = q.team < 0 ? NEUTRAL : this.team[q.team], y = q.h || 0, blink = Math.sin(t * 8 + q.id) > 0;
    switch (q.type) {
      case 'turret': d.d_turretBase.put(q.x, y, q.y, 0); d.d_turretTop.put(q.x, y, q.y, q.ang, 1, 1, 1, c); break;
      case 'guard': d.d_guardBase.put(q.x, y, q.y, 0, 1, 1, 1, c); d.d_guardTop.put(q.x, y, q.y, q.ang, 1, 1, 1, c); break;
      case 'smoke': case 'scan': case 'tech': break;
      case 'mine': d.d_mine.put(q.x, y, q.y, 0, 1, blink ? 1.15 : 1, 1, c); break;
      case 'party': d.d_party.put(q.x, y + Math.abs(Math.sin(t * 3)) * 0.15, q.y, t, 1.1, 1.1, 1.1, c); if (y > 0.2) d.d_chute.put(q.x, y - 1, q.y, 0, 1, 1, 1, NEUTRAL); break;
      case 'windup': d.d_windup.put(q.x, y + Math.abs(Math.sin(t * 14)) * 0.12, q.y, q.ang, 1.35, 1.35, 1.35, c, 0, Math.sin(t * 14) * 0.25); break;
      case 'charge': d.d_charge.put(q.x, y, q.y, q.ang, 1.2, blink ? 1.4 : 1, 1.2, c); break;
      case 'hq': if (this.map.id.startsWith('op:')) { d.d_hq.put(q.x, y, q.y, 0, 0.62, 0.7, 0.7, c); break; } { const b = 1 + Math.max(0, Math.sin(t * 11.7)) * 0.025; d.d_hq.put(q.x, y, q.y, 0, b, b, b, c); } break;
      case 'crate': d.d_crate.put(q.x, y, q.y, 0.4, 1.1, 1.1, 1.1, c); if (y > 0.2) d.d_chute.put(q.x, y - 1, q.y, 0, 1, 1, 1, c); break;
      default: d['d_' + q.type]?.put(q.x, y, q.y, q.type === 'den' || q.type === 'core' ? 0 : q.ang, 1, 1, 1, c);
    }
  }
  /** v: the client view. Everything drawn this frame comes from it. */
  render(v, dt) {
    this.size(); this.time += dt; const t = this.time, d = this.d; if (!this.scene) return;
    for (const b of Object.values(d)) b.begin(); this.rings.begin(); this.discs.begin();
    v.draw(this, t, dt); this.fx?.draw(this, dt);
    for (const b of Object.values(d)) b.end(); this.rings.end(); this.discs.end();
    this.waterM.uniforms.t.value = this.gridM.uniforms.t.value = t; for (const w of this.wheels) w.rotation.z = t * 0.12;
    for (const f of this.flashes) { f.t = Math.max(0, f.t - dt * 4.5); f.l.intensity = f.p * f.t * f.t; }
    // Lift roofs off the building you are in, and duck towers that hide you.
    const me = v.eye || this.focus; for (const r of this.roofs) { if (r.down) continue; const b = r.b, dx = me.x - b.x, dy = me.y - b.y, in0 = dx > -0.6 && dy > -0.6 && dx < b.w + 0.6 && dy < b.h + 0.6; if (b.solid) { const hid = dx > -1 && dx < b.w + 1 && dy < 0.5 && dy > -r.top * (COS / SIN) - 1.5; r.k += ((hid ? 0.32 : 1) - r.k) * Math.min(1, dt * 7); r.g.scale.y = r.k; } else r.g.visible = !(in0 && !v.eyeUp); }
    this.fit(); this.shake = Math.max(0, this.shake - dt * 2.6); const sh = this.shake * this.shake * 0.55, fx = this.focus.x + Math.sin(t * 61) * sh, fz = this.focus.y + Math.cos(t * 53) * sh;
    const u = this.vh / this.rh, uz = u / SIN, sx = Math.round(fx / u) * u, sz = Math.round(fz / uz) * uz; this.cx = sx; this.cz = sz;
    this.cam.position.set(sx, 90 * SIN, sz + 90 * COS); this.cam.lookAt(sx, 0, sz); this.cam.updateMatrixWorld();
    const R = Math.max(this.vw, this.vh / SIN) / 2 + 7, sc = this.sun.shadow.camera; if (sc.right !== R) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 160; sc.updateProjectionMatrix(); } const g = 2, D = this.theme.dir; this.sun.target.position.set(Math.round(sx / g) * g, 0, Math.round(sz / g) * g); this.sun.position.copy(this.sun.target.position).add(V1.set(D[0], D[1], D[2]).multiplyScalar(62));
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    const pass = (m, to) => { this.quad.material = m; r.setRenderTarget(to); r.render(this.quadScene, this.quadCam); };
    this.brightM.uniforms.t.value = this.rt.texture; pass(this.brightM, this.b1); const bu = this.blurM.uniforms; for (let i = 0; i < 2; i++) { const k = i ? 2 : 1; bu.t.value = this.b1.texture; bu.d.value.set(k / this.b1.width, 0); pass(this.blurM, this.b2); bu.t.value = this.b2.texture; bu.d.value.set(0, k / this.b1.height); pass(this.blurM, this.b1); }
    const p = this.postM.uniforms; p.tc.value = this.rt.texture; p.td.value = this.rt.depthTexture; p.tb.value = this.b1.texture; p.res.value.set(this.rw, this.rh); p.off.value.set((fx - sx) / this.vw, -((fz - sz) * SIN) / this.vh); p.hurt.value = v.hurt || 0; p.mono.value += ((v.dead ? 0.85 : 0) - p.mono.value) * Math.min(1, dt * 3); pass(this.postM, null);
  }
  /** World to CSS pixels. */
  project(x, y, z = 0) { return { x: ((x - this.cx) / this.vw + 0.5) * this.w, y: (0.5 - (z * COS - (y - this.cz) * SIN) / this.vh) * this.h }; }
  pick(px, py, z = 0) { return { x: this.cx + (px / this.w - 0.5) * this.vw, y: this.cz + ((py / this.h - 0.5) * this.vh + z * COS) / SIN }; }
}
const SKIN = ['#f2c39b', '#8d5a3c', '#c98b62', '#5f3b2a', '#e8b08a', '#a86f4a'].map(col), NEUTRAL = col('#fff0d8');
export { SIN, COS };
