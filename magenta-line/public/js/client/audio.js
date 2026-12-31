// All sound is made here from oscillators and noise. The music is an original synth score that is
// written on the fly from a seed: each map has its own key, tempo and riff, and it thickens when a fight is near.
import { RNG, hyp, clamp } from '../shared/util.js';

const SCALE = [0, 2, 3, 5, 7, 8, 10], hz = (n) => 440 * 2 ** ((n - 69) / 12);
const MOODS = { menu: [45, 92, 11], keys: [45, 104, 21], mall: [41, 98, 37], canyon: [43, 108, 52], ridge: [40, 94, 63], boardwalk: [48, 112, 74], op: [44, 102, 85] };

export class Audio {
  constructor(settings) { this.set = settings; this.ear = { x: 0, y: 0 }; this.recent = new Map(); this.heat = 0; this.voices = 0; }
  /** Browsers only allow sound after a tap or key press, so this is called from one. */
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; let c; try { c = this.ctx = new C(); } catch { return; }
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.out.connect(c.destination);
    this.fx = c.createGain(); this.fx.connect(this.out); this.mus = c.createGain(); this.duck = c.createGain(); this.duck.connect(this.mus); this.mus.connect(this.out);
    const n = (this.noise = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate)).getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    const len = c.sampleRate * 1.6, ir = c.createBuffer(2, len, c.sampleRate); for (const ch of [0, 1]) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.5; this.verb.connect(vg); vg.connect(this.out); this.send = c.createGain(); this.send.gain.value = 0.22; this.fx.connect(this.send); this.send.connect(this.verb);
    this.levels(); this.mood(this.want || 'menu'); this.timer = setInterval(() => this.score(), 60);
  }
  levels() { if (!this.ctx) return; const t = this.ctx.currentTime; this.fx.gain.setTargetAtTime(this.set.sfx * 0.9, t, 0.05); this.mus.gain.setTargetAtTime(this.set.music * 0.5, t, 0.1); }
  hush(on) { if (this.ctx) this.out.disconnect(), on ? 0 : this.out.connect(this.ctx.destination); }

  /* ---- sound effects ---- */
  at(name, x, y, vol = 1) {
    if (!this.ctx) return; const dx = x - this.ear.x, d = hyp(dx, y - this.ear.y); if (d > 52) return; if (['boom', 'cannon', 'rocket', 'lmg', 'rifle', 'auto'].includes(name)) this.heat = Math.min(1, this.heat + (name === 'boom' ? 0.12 : 0.012) * (1 - d / 52));
    this.play(name, vol * (1 - d / 52) ** 1.6, clamp(dx / 26, -0.85, 0.85), d / 52);
  }
  play(name, vol = 1, pan = 0, far = 0) {
    const c = this.ctx; if (!c || vol < 0.012 || this.voices > 42) return; const t = c.currentTime, last = this.recent.get(name) || 0, gap = name === 'flame' ? 0.09 : name === 'fix' ? 0.25 : 0.028; if (t - last < gap) return; this.recent.set(name, t);
    const S = SOUNDS[name]; if (!S) return; const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 14000 * (1 - far) ** 2 + 700; g.gain.value = vol; let end = g; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); end = p; } end.connect(lp); lp.connect(this.fx);
    this.voices++; const T = S(this, g, t) || 0.3; setTimeout(() => { this.voices--; lp.disconnect(); }, T * 1000 + 80);
  }
  n(to, t, dur, vol, type, f0, f1, q = 0.8) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(f); f.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  o(to, t, dur, vol, type, f0, f1, att = 0.002) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.02); }

  /* ---- music ---- */
  mood(id) {
    this.want = id; if (!this.ctx) return; const [key, bpm, seed] = MOODS[id] || MOODS.op, r = new RNG(seed * 7919 + (id.startsWith?.('op') ? 3 : 0)); this.key = key; this.beat = 60 / bpm / 4; this.step = 0; this.t = this.ctx.currentTime + 0.12; this.menu = id === 'menu';
    const roots = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 2, 5, 3], [0, 5, 3, 6]]; this.prog = r.pick(roots); this.arp = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 || r.next() < 0.78 ? r.pick([0, 2, 4, 7, 9, 4, 2]) : null));
    this.lead = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 && r.next() < 0.36 ? r.pick([4, 5, 7, 8, 9, 11]) : null)); this.bassline = Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? (r.next() < 0.25 ? 7 : 0) : r.next() < 0.25 ? 0 : null)); this.kick = r.next() < 0.5 ? [0, 4, 8, 12] : [0, 6, 8, 12]; this.pwm = r.next();
  }
  note(deg) { const o = Math.floor(deg / 7); return this.key + SCALE[((deg % 7) + 7) % 7] + 12 * o; }
  score() {
    const c = this.ctx; if (!c || c.state !== 'running') return; this.heat = Math.max(0, this.heat - 0.004); if (this.set.music <= 0.01) { this.t = c.currentTime + 0.1; return; } if (this.t < c.currentTime - 0.5) this.t = c.currentTime + 0.05;
    while (this.t < c.currentTime + 0.22) { this.bar(this.t, this.step); this.t += this.beat; this.step++; }
  }
  bar(t, s) {
    const i = s % 16, bar = (s / 16) | 0, root = this.prog[((bar / 2) | 0) % 4], hot = this.menu ? 0 : this.heat, B = this.beat, D = this.duck, sect = ((bar / 8) | 0) % 4;
    if (i === 0 && bar % 2 === 0) for (const d of [0, 2, 4]) this.pad(this.note(root + d) + 12, t, B * 32); const a = this.arp[i];
    if (a !== null && (sect !== 3 || this.menu)) this.syn(D, this.note(root + a) + 24, t, B * 1.6, 0.05 + hot * 0.03, 'sawtooth', 900 + 1500 * (0.5 + 0.5 * Math.sin(s * 0.049)) + hot * 1500, 6, true);
    const b = this.bassline[i]; if (b !== null && (!this.menu || bar > 3)) this.syn(D, this.note(root + b) - 12, t, B * 1.5, 0.2, 'sawtooth', 340 + hot * 700, 3);
    if (sect % 2 === 1 || hot > 0.5) { const l = this.lead[s % 32]; if (l !== null) this.syn(D, this.note(root + l) + 24, t, B * 3.2, 0.055, 'square', 2300, 1, true); }
    if (this.menu && bar < 4) return; if (this.kick.includes(i)) { this.o(this.mus, t, 0.26, 0.62, 'sine', 150, 42); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(0.45, t); this.duck.gain.linearRampToValueAtTime(1, t + B * 2.6); }
    if (i === 4 || i === 12) { this.n(this.mus, t, 0.17, 0.3, 'bandpass', 1900, 1300, 0.6); this.n(this.verb, t, 0.12, 0.16, 'bandpass', 1500, 900, 0.7); this.o(this.mus, t, 0.09, 0.16, 'triangle', 240, 150); } if (hot > 0.25 ? true : i % 2 === 0) this.n(this.mus, t, i % 4 === 2 ? 0.09 : 0.03, 0.07, 'highpass', 8200, 9000); if (bar % 8 === 7 && i >= 12) this.o(this.mus, t, 0.2, 0.25, 'sine', 300 - (i - 12) * 45, 90);
  }
  syn(to, m, t, dur, vol, type, cut, q, wet) { const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = o2.type = type; o.frequency.value = hz(m); o2.frequency.value = hz(m) * 1.006; f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut * 1.8, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.4), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(f); o2.connect(f); f.connect(g); g.connect(to); if (wet) { const w = c.createGain(); w.gain.value = 0.4 * this.set.music; g.connect(w); w.connect(this.verb); } o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02); }
  pad(m, t, dur) { const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1100, t + dur * 0.5); f.frequency.linearRampToValueAtTime(420, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + dur * 0.2); g.gain.setValueAtTime(0.045, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.1); f.connect(g); g.connect(this.duck); for (const d of [-6, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur * 1.12); } }
}

const gun = (f, len, body, bite = 1) => (a, g, t) => { a.n(g, t, len, 0.5 * bite, 'bandpass', f, f * 0.35, 0.7); a.o(g, t, len * 0.8, 0.4, 'square', body, body * 0.35); a.n(g, t, 0.018, 0.35, 'highpass', 5000, 4000); return len; };
const SOUNDS = {
  rifle: gun(2100, 0.11, 190), smg: gun(2700, 0.075, 240, 0.8), dmr: gun(1500, 0.24, 130, 1.4), lmg: gun(1500, 0.12, 150, 1.1), auto: gun(900, 0.17, 100, 1.4),
  shotgun: (a, g, t) => { a.n(g, t, 0.26, 0.9, 'lowpass', 3200, 260); a.o(g, t, 0.16, 0.5, 'triangle', 170, 50); return 0.3; },
  cannon: (a, g, t) => { a.n(g, t, 0.5, 1, 'lowpass', 2200, 90); a.o(g, t, 0.45, 0.9, 'sine', 150, 32); return 0.55; },
  flame: (a, g, t) => { a.n(g, t, 0.18, 0.3, 'bandpass', 700, 1300, 0.5); return 0.2; },
  pulse: (a, g, t) => { a.o(g, t, 0.17, 0.3, 'sawtooth', 980, 180); a.o(g, t, 0.13, 0.22, 'sine', 1960, 300); return 0.2; },
  throw: (a, g, t) => { a.n(g, t, 0.16, 0.28, 'bandpass', 900, 2200, 1.5); return 0.2; },
  rocket: (a, g, t) => { a.n(g, t, 0.55, 0.6, 'bandpass', 500, 2400, 0.7); a.o(g, t, 0.2, 0.4, 'sawtooth', 120, 60); return 0.6; },
  boom: (a, g, t) => { a.n(g, t, 0.9, 1.2, 'lowpass', 2600, 60); a.o(g, t, 0.6, 1, 'sine', 120, 26); a.n(g, t, 0.09, 0.6, 'highpass', 2500, 1200); return 1; },
  pop: (a, g, t) => { a.n(g, t, 0.24, 0.7, 'lowpass', 2800, 150); a.o(g, t, 0.18, 0.4, 'sine', 200, 60); return 0.3; },
  emp: (a, g, t) => { a.o(g, t, 0.6, 0.35, 'sawtooth', 1800, 60); a.n(g, t, 0.4, 0.4, 'bandpass', 4500, 400, 4); return 0.7; },
  piano: (a, g, t) => { a.n(g, t, 1, 1.1, 'lowpass', 2000, 60); for (const n of [36, 43, 49, 54, 61, 66, 73, 79]) a.o(g, t + Math.random() * 0.06, 1.8, 0.16, 'triangle', hz(n), hz(n) * 0.99); return 2; },
  whistle: (a, g, t) => { a.o(g, t, 2, 0.16, 'sine', 1900, 420, 0.1); return 2.1; },
  hurt: (a, g, t) => { a.o(g, t, 0.13, 0.4, 'square', 160, 70); a.n(g, t, 0.1, 0.4, 'lowpass', 1200, 300); return 0.2; },
  hit: (a, g, t) => { a.o(g, t, 0.045, 0.28, 'square', 1500, 1100); return 0.06; },
  kill: (a, g, t) => { a.o(g, t, 0.07, 0.24, 'square', 900, 890); a.o(g, t + 0.06, 0.12, 0.24, 'square', 1350, 1340); return 0.22; },
  down: (a, g, t) => { a.n(g, t, 0.22, 0.5, 'bandpass', 3800, 300, 2); a.o(g, t, 0.24, 0.24, 'square', 620, 80); return 0.3; },
  clang: (a, g, t) => { a.o(g, t, 0.12, 0.2, 'square', 1240, 1180); a.o(g, t, 0.09, 0.16, 'square', 1893, 1800); return 0.14; },
  crash: (a, g, t) => { a.n(g, t, 0.5, 0.9, 'lowpass', 1800, 120); for (let i = 0; i < 4; i++) a.n(g, t + i * 0.05, 0.1, 0.35, 'bandpass', 700 + i * 300, 300, 2); return 0.6; },
  crunch: (a, g, t) => { a.n(g, t, 0.18, 0.6, 'bandpass', 1100, 300, 1); return 0.2; },
  door: (a, g, t) => { a.n(g, t, 0.07, 0.5, 'lowpass', 900, 200); a.n(g, t + 0.09, 0.06, 0.4, 'lowpass', 1500, 300); return 0.2; },
  fix: (a, g, t) => { a.o(g, t, 0.05, 0.3, 'square', 760, 740); a.o(g, t + 0.09, 0.05, 0.24, 'square', 1010, 1000); return 0.16; },
  jet: (a, g, t) => { a.n(g, t, 0.5, 0.6, 'bandpass', 400, 1900, 0.8); return 0.55; },
  scan: (a, g, t) => { for (let i = 0; i < 3; i++) a.o(g, t + i * 0.17, 0.3, 0.18, 'sine', 1180, 1170); return 0.8; },
  fold: (a, g, t) => { for (let i = 0; i < 4; i++) a.o(g, t + i * 0.07, 0.09, 0.22, 'square', 160 + i * 90, 210 + i * 110); a.n(g, t, 0.3, 0.3, 'bandpass', 900, 2000, 3); return 0.45; },
  no: (a, g, t) => { a.o(g, t, 0.09, 0.2, 'square', 190, 180); a.o(g, t + 0.1, 0.12, 0.2, 'square', 150, 140); return 0.25; },
  drop: (a, g, t) => { a.n(g, t, 0.3, 0.4, 'lowpass', 700, 100); return 0.3; },
  place: (a, g, t) => { a.n(g, t, 0.1, 0.5, 'lowpass', 1100, 200); a.o(g, t + 0.05, 0.08, 0.2, 'triangle', 420, 400); return 0.2; },
  winch: (a, g, t) => { for (let i = 0; i < 5; i++) a.o(g, t + i * 0.05, 0.04, 0.16, 'sawtooth', 240, 200); return 0.3; },
  pick: (a, g, t) => { [72, 76, 79, 84].forEach((n, i) => a.o(g, t + i * 0.055, 0.16, 0.16, 'square', hz(n), hz(n))); return 0.4; },
  den: (a, g, t) => { a.o(g, t, 0.5, 0.24, 'sawtooth', 70, 220); a.n(g, t, 0.4, 0.24, 'bandpass', 3000, 6000, 5); return 0.55; },
  disco: (a, g, t) => { [60, 64, 67, 71, 74, 71].forEach((n, i) => a.o(g, t + i * 0.1, 0.12, 0.16, 'sawtooth', hz(n + 12), hz(n + 12))); return 0.7; },
  tick: (a, g, t) => { a.o(g, t, 0.03, 0.18, 'square', 1050, 1000); return 0.05; },
  click: (a, g, t) => { a.n(g, t, 0.03, 0.4, 'lowpass', 2600, 900); a.o(g, t, 0.05, 0.16, 'square', 520, 500); return 0.08; },
  good: (a, g, t) => { [69, 74, 78].forEach((n, i) => a.o(g, t + i * 0.09, 0.26, 0.15, 'square', hz(n), hz(n))); return 0.5; },
  bad: (a, g, t) => { [65, 61, 56].forEach((n, i) => a.o(g, t + i * 0.12, 0.26, 0.17, 'square', hz(n), hz(n) * 0.98)); return 0.6; },
  tune: (a, g, t) => { a.n(g, t, 0.45, 0.3, 'bandpass', 900, 5200, 6); a.o(g, t + 0.3, 0.2, 0.1, 'sine', 700, 1400); return 0.6; },
  dry: (a, g, t) => { a.n(g, t, 0.03, 0.3, 'highpass', 3000, 2500); return 0.05; },
};
