// Turns keyboard, mouse, touch and gamepad into one input frame: move, aim point, buttons.
import { B } from '../shared/defs.js';
import { hyp, clamp } from '../shared/util.js';

const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const HOLD = { ShiftLeft: B.SPRINT, ShiftRight: B.SPRINT, KeyR: B.RELOAD, KeyE: B.USE, Space: B.GADGET, KeyG: B.ALT };

export class Input {
  constructor(canvas, root, settings) {
    this.c = canvas; this.set = settings; this.keys = new Set(); this.mouse = { x: innerWidth / 2, y: innerHeight / 2, l: false, r: false, m: false }; this.on = false; this.mode = 'mouse'; this.touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
    this.sticks = { move: { id: null, x: 0, y: 0, ox: 0, oy: 0 }, aim: { id: null, x: 0, y: 0, ox: 0, oy: 0 } }; this.held = 0; this.dir = { x: 1, y: 0 }; this.touching = this.touch; this.press = () => {}; this.tapped = () => false; this.pad = null; this.padPrev = [];
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false)); addEventListener('blur', () => this.clear()); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e)); addEventListener('pointermove', (e) => this.move(e)); addEventListener('pointerup', (e) => this.up(e)); addEventListener('pointercancel', (e) => this.up(e)); canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.press('zoom', Math.sign(e.deltaY)); }, { passive: false });
    for (const [n, v] of [['keydown', true], ['pointerdown', false]]) addEventListener(n, (e) => { this.typing = v; if (e.pointerType) this.touching = e.pointerType === 'touch'; }, true);
  }
  clear() { this.keys.clear(); this.mouse.l = this.mouse.r = this.mouse.m = false; this.held = 0; for (const s of Object.values(this.sticks)) { s.id = null; s.x = s.y = 0; } }
  key(e, on) {
    if (e.target?.matches?.('input,textarea,select')) return; if (!on) { this.keys.delete(e.code); if (e.code === 'Tab') this.press('scores', false); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return; if (this.on && (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow'))) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (MOVE[e.code] || HOLD[e.code]) this.touching = false; this.press(e.code === 'Tab' ? 'scores' : e.code, true, e);
  }
  down(e) {
    if (e.pointerType === 'touch') { this.touching = true; e.preventDefault(); if (this.tapped(e.clientX, e.clientY)) return; const s = e.clientX < innerWidth * 0.45 ? this.sticks.move : this.sticks.aim; if (s.id === null) { s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = s.y = 0; try { this.c.setPointerCapture(e.pointerId); } catch { /* fine */ } } return; }
    this.touching = false; this.mode = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (e.button === 0 && this.tapped(e.clientX, e.clientY)) return; if (e.button === 0) this.mouse.l = true; if (e.button === 2) this.mouse.r = true; if (e.button === 1) { e.preventDefault(); this.mouse.m = true; }
  }
  move(e) {
    if (e.pointerType === 'touch') { for (const s of Object.values(this.sticks)) if (s.id === e.pointerId) { const R = 52; let dx = e.clientX - s.ox, dy = e.clientY - s.oy; const d = hyp(dx, dy); if (d > R * 1.5) { s.ox += dx * (1 - (R * 1.5) / d); s.oy += dy * (1 - (R * 1.5) / d); dx = e.clientX - s.ox; dy = e.clientY - s.oy; } const k = Math.max(R, hyp(dx, dy)); s.x = dx / k; s.y = dy / k; } return; }
    if (hyp(e.clientX - this.mouse.x, e.clientY - this.mouse.y) > 2) { this.mode = 'mouse'; this.touching = false; } this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (e.pointerType === 'mouse') { this.mouse.l = this.mouse.l && !!(e.buttons & 1); this.mouse.r = this.mouse.r && !!(e.buttons & 2); }
  }
  up(e) { if (e.pointerType === 'touch') { for (const s of Object.values(this.sticks)) if (s.id === e.pointerId) { s.id = null; s.x = s.y = 0; } return; } if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; if (e.button === 1) this.mouse.m = false; }
  hold(bit, on) { if (on) this.held |= bit; else this.held &= ~bit; }
  readPad() {
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected && g.mapping === 'standard'); this.pad = null; if (!p) return; const dz = (x, y) => { const m = hyp(x, y); return m < 0.18 ? [0, 0] : [x, y]; }, [lx, ly] = dz(p.axes[0], p.axes[1]), [rx, ry] = dz(p.axes[2], p.axes[3]), b = p.buttons.map((q) => q.pressed || q.value > 0.4);
    if (lx || ly || rx || ry || b.some(Boolean)) { this.mode = 'pad'; this.touching = false; } if (this.mode !== 'pad') return; this.pad = { lx, ly, rx, ry, b }; const edge = (i, name) => { if (b[i] && !this.padPrev[i]) this.press(name, true); }; edge(3, 'KeyX'); edge(1, 'KeyQ'); edge(9, 'Escape'); edge(12, 'KeyF'); edge(13, 'KeyB'); edge(14, 'KeyV'); edge(15, 'KeyT'); edge(8, 'KeyM'); this.padPrev = b;
  }
  /** One frame. eye = your position on the field, pick = screen point to field point, foe = nearest target for aim help. */
  frame(eye, pick, foe) {
    this.readPad(); if (!this.on) return { mx: 0, my: 0, ax: eye.x + this.dir.x * 6, ay: eye.y + this.dir.y * 6, b: 0 };
    let mx = 0, my = 0, b = this.held; const K = this.keys; for (const k of K) { if (MOVE[k]) { mx += MOVE[k][0]; my += MOVE[k][1]; } if (HOLD[k]) b |= HOLD[k]; }
    if (this.pad) {
      const p = this.pad; mx += p.lx; my += p.ly; if (p.rx || p.ry) this.dir = norm(p.rx, p.ry); else if (p.lx || p.ly) this.dir = norm(p.lx, p.ly); if (p.b[7]) b |= B.FIRE; if (p.b[6]) b |= B.ALT; if (p.b[4]) b |= B.GADGET; if (p.b[5] || p.b[10]) b |= B.SPRINT; if (p.b[0]) b |= B.USE; if (p.b[2]) b |= B.RELOAD; return this.done(mx, my, this.help(eye, foe, hyp(p.rx, p.ry)), b);
    }
    if (this.touching) {
      const m = this.sticks.move, a = this.sticks.aim; mx += m.x; my += m.y; const push = hyp(a.x, a.y); if (push > 0.25) this.dir = norm(a.x, a.y); else if (m.id !== null && hyp(m.x, m.y) > 0.3) this.dir = norm(m.x, m.y); if (push > 0.62) b |= B.FIRE; else if (hyp(m.x, m.y) > 0.97 && push < 0.25) b |= B.SPRINT; return this.done(mx, my, this.help(eye, foe, push), b);
    }
    const at = pick(this.mouse.x, this.mouse.y); this.dir = norm(at.x - eye.x, at.y - eye.y);
    if (this.set.scheme === 'classic') { // left walks to the pointer, right fires, both throws
      const M = this.mouse; if (M.l) this.goal = { ...at }; if (mx || my) this.goal = null; if (this.goal) { const d = hyp(this.goal.x - eye.x, this.goal.y - eye.y); if (d < 0.7) this.goal = null; else { const s = Math.min(1, d / 1.4); mx = ((this.goal.x - eye.x) / d) * s; my = ((this.goal.y - eye.y) / d) * s; } } if (M.l && M.r) b |= B.ALT; else if (M.r) b |= B.FIRE; if (M.m) b |= B.ALT;
    } else { this.goal = null; if (this.mouse.l) b |= B.FIRE; if (this.mouse.r) b |= B.ALT; if (this.mouse.m) b |= B.GADGET; }
    return this.done(mx, my, at, b);
  }
  help(eye, foe, push) { const d = this.dir; let r = 6 + push * 9; if (foe) { const dx = foe.x - eye.x, dy = foe.y - eye.y, l = hyp(dx, dy) || 1; if ((dx * d.x + dy * d.y) / l > 0.955) return { x: foe.x, y: foe.y }; } return { x: eye.x + d.x * r, y: eye.y + d.y * r }; }
  done(mx, my, at, b) { const m = hyp(mx, my); if (m > 1) { mx /= m; my /= m; } return { mx: clamp(mx, -1, 1), my: clamp(my, -1, 1), ax: at.x, ay: at.y, b }; }
}
const norm = (x, y) => { const l = hyp(x, y) || 1; return { x: x / l, y: y / l }; };
