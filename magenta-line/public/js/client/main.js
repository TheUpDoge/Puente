// Starts the game, runs the frame loop and moves between menus, matches and results.
import { Stage } from './render.js';
import { View } from './view.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { UI } from './ui.js';
import { Campaign } from './campaign.js';
import { Local, Net, Shared, serverRooms, wsUrl, nextOpts } from './session.js';
import { DT, B, KITS, WEAPONS, VEHICLES } from '../shared/defs.js';
import { MISSIONS, MAP_IDS } from '../shared/maps.js';
import { hyp, clamp } from '../shared/util.js';
import { cleanName } from '../shared/host.js';

const $ = (id) => document.getElementById(id), pickOne = (a) => a[(Math.random() * a.length) | 0];
const store = { get(k) { try { return JSON.parse(localStorage.getItem('magenta-line:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('magenta-line:' + k, JSON.stringify(v)); } catch { /* private window: play without saving */ } } };
const PLAIN = { name: '', scheme: 'modern', music: 0.6, sfx: 0.8, lang: 'en', speak: false, shake: true, scan: false, pixel: 0, kit: 'vanguard', gun: 0, tips: 0, opsSkill: 1, server: '', battle: { mode: 'signal', map: 'keys', team: 0, bots: 6, squad: 3, skill: 1, mission: 0 } };

const LUZ = {
  intro: ['Good evening, coast. Somebody switched off Mango Beach. Go and switch it back on.', 'Two dens in the pines tonight, humming in the wrong key. Bring grenades.', 'A long road, a borrowed Coupe and the windows down. Try not to scratch it.', 'Four of my engineers missed the last bus. Would you give them a lift?', 'No ferry service this evening. The Skimmer says it can swim.', 'I need four minutes to warm this transmitter up. Buy me four minutes.', 'Snow on the ridge and something heavy in the snow. One of them is yours.', 'This is the end of the pier. After this it is just you, me and the open air.'],
  win: ['That was lovely. Stay on this frequency.', 'You are coming through loud and clear.', 'I heard it from here. Beautiful noise.', 'One more light back on. Thank you, brigade.'],
  last: 'Every radio on the coast just came on at once. This one is for the names on the shelf.',
  lose: ['We lost the signal. Take a breath. The tape rewinds.', 'I will keep the line open. Try it again when you are ready.', 'Not tonight. There is always the late show.'],
  signal: 'Five towers, two sides and one long night. Hold what you can.', longwave: 'Towers buy squads. Squads take towers. Keep the buses running.', breach: 'Uplinks are marked. Somebody brought demo tapes.', tape: 'Two master tapes. No copies. Bring theirs home.', skirmish: 'No requests tonight. Just noise.',
};

const app = (window.game = {
  settings: { ...PLAIN, ...store.get('settings') }, playing: false, session: null, net: null, lastInput: null,
  save() { store.set('settings', this.settings); },
  apply() { const s = this.settings; this.stage.ppu = [17, 27, 0][s.pixel] ?? 17; this.stage.size(); this.stage.postM.uniforms.scan.value = s.scan ? 1 : 0; this.view.shakeOn = s.shake && !matchMedia('(prefers-reduced-motion: reduce)').matches; },
  send(m) { this.session?.send(m); }, cmd(c) { this.send({ t: 'cmd', c }); },
  info() { const s = this.settings; return { name: cleanName(s.name, 'Trooper'), kit: s.kit, gun: s.gun }; },
  serverBase() { return this.settings.server || location.href.split('#')[0].split('?')[0]; },

  /* ---- starting things ---- */
  begin(make) { this.session?.leave(); this.session = null; this.demo = false; this.view.reset(); this.playing = false; this.over = null; clearTimeout(this.autoT); this.static(true); const s = make({ message: (m) => this.session === s && this.onMessage(m), packet: (b) => this.session === s && this.view.packet(b), room: () => {}, error: (m) => this.session === s && this.failed(m) }); this.session = s; return s; },
  attract() { this.begin((cb) => new Local({ mode: 'signal', map: pickOne(MAP_IDS), bots: 6, squad: 3, skill: 1, warm: 1500 }, { name: 'Luz' }, cb)); this.demo = true; this.audio.mood('menu'); },
  playBattle(b) { this.battleOpts = { ...b }; this.ui.wait('Tuning in'); this.begin((cb) => new Local({ ...b }, { ...this.info(), team: b.team }, cb)); },
  playOps(i) { const men = this.campaign.squad(); this.went = men.map((m) => m.name); this.mission = i; this.settled = false; this.ui.wait(MISSIONS[i].name); this.begin((cb) => new Local({ mode: 'ops', mission: i, skill: this.settings.opsSkill }, { name: men[0].name, kit: men[0].kit, roster: men.map(({ name, kit, rank }) => ({ name, kit, rank })) }, cb)); },
  crew() { return this.campaign.squad().map(({ name, kit, rank }) => ({ name, kit, rank })); },
  host(b) { const info = { ...this.info(), team: b.team, roster: b.mode === 'ops' ? this.crew() : undefined }; this.ui.wait('Opening a room'); if (this.net === 'shared') this.begin((cb) => new Shared({ opts: { ...b }, info, max: b.mode === 'ops' ? 4 : 8 }, cb)); else this.begin((cb) => new Net(wsUrl(this.serverBase()), { t: 'create', opts: b, pub: true, info }, cb)); },
  join(code) { const info = { ...this.info(), roster: this.crew() }; this.ui.wait(`Joining ${code}`); if (this.net === 'shared') this.begin((cb) => new Shared({ join: code.toLowerCase(), info }, cb)); else this.begin((cb) => new Net(wsUrl(this.serverBase()), { t: 'join', code, info }, cb)); },
  quick() { const b = this.settings.battle; this.ui.wait('Finding a match'); this.begin((cb) => new Net(wsUrl(this.serverBase()), { t: 'quick', opts: { ...b, mode: b.mode === 'ops' ? 'signal' : b.mode }, info: this.info() }, cb)); },
  next() { const s = this.session, won = this.over?.winner === this.view.team; if (this.view.opts.mode === 'ops' && s.kind === 'local') { if (won && this.mission === MISSIONS.length - 1) { this.attract(); this.ui.open('ops'); return; } this.ui.sel = won ? Math.min(MISSIONS.length - 1, this.mission + 1) : this.mission; this.attract(); this.ui.open('ops'); return; } clearTimeout(this.autoT); this.ui.wait('Tuning in'); this.static(true); s.begin(nextOpts(s.opts, won)); },
  failed(m) { this.session?.leave(); this.attract(); this.ui.open('online', m); },
  quit() { if (this.playing || this.over) this.settle(); this.attract(); this.ui.open(this.view.opts?.mode === 'ops' ? 'ops' : 'title'); },
  /** Write a finished or abandoned solo mission into the campaign, once. */
  settle(o) { if (this.settled !== false || this.session?.kind !== 'local' || this.view.opts?.mode !== 'ops') return null; this.settled = true; const v = this.view, alive = o ? o.squads?.[v.you] || [] : v.sq.map((q) => ({ name: q[1], kit: q[2], rank: q[3], kills: 0 })), held = o && o.winner !== 0 && !alive.length ? [] : alive; return this.campaign.settle(this.mission, this.went, held, o?.winner === 0); },

  /* ---- from the match ---- */
  onMessage(m) {
    this.view.message(m); if (m.t !== 'start') return; this.over = null; this.static(false); this.audio.mood(m.opts.mode === 'ops' ? 'op' + m.opts.mission : this.demo ? 'menu' : m.opts.map); this.stage.zoom = 1; this.userZoom = 1; if (this.demo) { this.cmd({ t: 'deploy', hold: true }); this.hud.root.hidden = true; return; }
    this.playing = true; this.ui.close(); this.hud.root.hidden = false; this.hud.start(m); this.input.on = true; this.input.clear(); this.acc = 0; this.hud.dj([m.opts.mode === 'ops' ? LUZ.intro[m.opts.mission] : LUZ[m.opts.mode]]); document.body.classList.add('playing');
  },
  onView(t, d) {
    if (this.demo) return; if (t === 'resync') return this.send({ t: 'sync' }); if (!this.playing && t !== 'over') return; this.hud.on(t, d);
    if (t === 'over' && !this.over) { this.over = d; this.playing = false; const won = d.winner === this.view.team; this.audio.play(won ? 'good' : 'bad', 1); const ops = this.view.opts.mode === 'ops', extra = this.settle(d) || { lost: [], up: [], joined: [] }; extra.quote = ops ? (won ? (this.view.opts.mission === MISSIONS.length - 1 ? LUZ.last : pickOne(LUZ.win)) : pickOne(LUZ.lose)) : null; const s = this.session; setTimeout(() => { if (this.session !== s || !this.over) return; this.input.on = false; document.body.classList.remove('playing'); this.hud.root.hidden = true; this.ui.open('results', d, extra); }, 1900); if (s.kind === 'shared' && s.hosting) this.autoT = setTimeout(() => this.session === s && this.over && this.next(), 14000); }
  },
  press(name, on) {
    const h = this.hud; if (!this.playing) return; if (name === 'scores') { h.scoreOn = on; h.drawn = -1; return; } if (!on) return; if (name === 'zoom') { this.userZoom = clamp(this.userZoom * (on > 0 ? 1.1 : 0.9), 0.75, 1.45); return; }
    if (h.menuK && (/^Digit\d$/.test(name) || /^Numpad\d$/.test(name))) { const n = +name.slice(-1); if (h.menuK === 'unit' && n === 0) { h.menu.querySelector('.oi:not(.unit):last-of-type'); const O = ['capture', 'guard', 'assault']; h.order = O[(O.indexOf(h.order) + 1) % 3]; h.keyMenu = ''; h.drawMenu(); return; } h.pickItem(n - 1); return; }
    if (!h.deploy.hidden && /^Digit[1-7]$/.test(name)) { const k = Object.keys(KITS)[+name.slice(-1) - 1]; h.kit(k, this.settings.kit === k ? 1 - this.settings.gun : 0); return; }
    const at = () => { const i = this.input; return i.mode === 'mouse' && !i.touching ? this.stage.pick(i.mouse.x, i.mouse.y) : { x: this.view.eye.x + i.dir.x * 14, y: this.view.eye.y + i.dir.y * 14 }; };
    switch (name) {
      case 'Escape': if (h.menuK || h.placing) { h.menuK = h.placing = null; h.drawMenu(); } else if (h.bigOn) h.big(false); else if (h.kitOpen) h.kitOpen = false; else this.pause(); break;
      case 'KeyQ': h.squadOrder(); break; case 'KeyF': h.squadOrder('attack', at()); break; case 'KeyX': this.cmd({ t: 'swap' }); this.audio.play('tick'); break; case 'KeyC': this.cmd({ t: 'seat' }); break;
      case 'KeyB': h.open('build'); break; case 'KeyV': h.open('call'); break; case 'KeyT': h.open('unit'); break; case 'KeyL': if (this.view.opts.mode !== 'ops') { h.kitOpen = !h.kitOpen; h.keyDep = ''; } break; case 'KeyM': h.big(!h.bigOn); break; case 'Enter': if (this.session.kind !== 'local') h.openChat(true); break;
    }
  },
  pause() { if (!this.playing) return; this.input.on = false; this.input.clear(); this.session.pause(true); this.held = this.session.kind === 'local'; this.ui.open('pause'); document.body.classList.remove('playing'); },
  resume() { this.session.pause(false); this.held = false; this.ui.close(); this.input.on = true; this.input.clear(); document.body.classList.add('playing'); },
  static(on) { $('static').classList.toggle('on', on); if (on) this.audio.play('tune', 0.35); },

  /* ---- the loop ---- */
  frame() {
    requestAnimationFrame(() => this.frame()); const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; const v = this.view; if (!v.ready || !this.stage.scene) return; if (this.held) { this.stage.render(v, 0); return; }
    this.acc = Math.min(0.25, (this.acc || 0) + dt); while (this.acc >= DT) { this.acc -= DT; this.tick(); }
    v.update(dt, this.acc / DT); this.camera(dt); this.audio.ear = this.stage.focus; this.stage.size(); this.stage.render(v, dt);
    if (!this.demo) { if (!this.hud.root.hidden) this.hud.frame(dt); this.slowT = (this.slowT || 0) + dt; if (this.slowT > 0.1) { this.slowT = 0; this.hud.slow(); } } this.frames = (this.frames || 0) + 1;
  },
  tick() {
    if (this.demo) return; const v = this.view; if (!v.me) return; const inp = this.input, foe = inp.mode === 'pad' || inp.touching ? this.foe() : null, i = inp.frame(v.eye, (x, y) => this.stage.pick(x, y, 0.9), foe);
    if (this.over) { i.mx = i.my = 0; i.b = 0; } if (this.airAt(i, foe)) i.b |= B.AIR; if (v.pred?.stun > 0) i.b &= ~B.FIRE; this.lastInput = i; const me = v.me; if (me.x !== undefined && i.b & B.FIRE && !this.fireWas && me.am === 0 && me.re < 0) this.audio.play('dry', 0.4); this.fireWas = i.b & B.FIRE; v.showLob = me.x !== undefined && !me.v && !me.sp && WEAPONS[KITS[me.kit].alt].throwRange && i.b & B.ALT ? WEAPONS[KITS[me.kit].alt].throwRange : 0; this.send({ t: 'i', a: v.input(i) });
  },
  /** Pointing at something in the sky means shooting at the sky. */
  airAt(i, foe) { const v = this.view; for (const e of v.ents.values()) if (e.kind === 'v' && e.team !== v.team && e.team >= 0 && e.alt > 0.5) { if (foe === e) return true; const p = this.stage.project(e.x, e.y, e.h + 1), m = this.input.mouse; if (this.input.mode === 'mouse' && hyp(p.x - m.x, p.y - m.y) < 60) { i.ax = e.x; i.ay = e.y; return true; } } return false; },
  foe() { const v = this.view, d = this.input.dir; let best = null, bs = 0; for (const e of v.ents.values()) { if (e.team === v.team || e.team < 0 || (e.kind === 's' && e.veh) || (e.kind === 'd' && !['turret', 'guard', 'den', 'core', 'hq'].includes(e.type))) continue; const dx = e.x - v.eye.x, dy = e.y - v.eye.y, l = hyp(dx, dy); if (l > 30 || l < 0.3) continue; const c = (dx * d.x + dy * d.y) / l; if (c < 0.93 || v.map.ray(v.eye.x, v.eye.y, e.x, e.y) < 0.95) continue; const s = c * 40 - l; if (s > bs || !best) { bs = s; best = e; } } return best; },
  camera(dt) {
    const v = this.view, s = this.stage; let tx = v.eye.x, ty = v.eye.y, z = 1;
    if (this.demo) { const t = performance.now() / 1000; if (!this.star || !v.ents.has(this.star) || t > this.starT) { const busy = [...v.ents.values()].filter((e) => e.kind === 's' && !(e.f & 128)), hot = busy.filter((e) => e.f & 4); const p = pickOne(hot.length ? hot : busy); if (p) { this.star = p.id; this.starT = t + 9; } } const e = v.ents.get(this.star); if (!e) return; tx = e.x; ty = e.y; const wide = s.w > 900; if (wide) tx -= s.vw * 0.17; else ty += s.vh * 0.3; if (hyp(tx - s.focus.x, ty - s.focus.y) > 30) { s.focus.x = tx; s.focus.y = ty; } s.zoom = 1; const k0 = 1 - Math.exp(-1.6 * dt); s.focus.x += (tx - s.focus.x) * k0; s.focus.y += (ty - s.focus.y) * k0; return; }
    const V = v.ride; if (V) z = VEHICLES[V.type].zoom || 1; const i = this.lastInput; if (i && v.me?.x !== undefined && !this.over) { const k = this.input.touching || this.input.mode === 'pad' ? 0.35 : 0.24, dx = i.ax - tx, dy = i.ay - ty, l = hyp(dx, dy), m = Math.min(l * k, V ? 7 : 5.5); if (l > 0.1) { tx += (dx / l) * m; ty += (dy / l) * m * 1.15; } }
    if (hyp(tx - s.focus.x, ty - s.focus.y) > 45) { s.focus.x = tx; s.focus.y = ty; } const k = 1 - Math.exp(-7 * dt); s.focus.x += (tx - s.focus.x) * k; s.focus.y += (ty - s.focus.y) * k; s.zoom += (z * (this.userZoom || 1) - s.zoom) * (1 - Math.exp(-4 * dt));
  },
});

function boot() {
  app.settings.battle = { ...PLAIN.battle, ...app.settings.battle }; if (!KITS[app.settings.kit]) app.settings.kit = 'vanguard';
  try { app.stage = new Stage($('game')); } catch (e) { console.error(e); $('oops').hidden = false; return; }
  app.audio = new Audio(app.settings); app.view = new View(app.stage, app.audio); app.input = new Input($('game'), $('hud'), app.settings); app.campaign = new Campaign(store); app.hud = new Hud(app, $('hud')); app.ui = new UI(app, $('ui')); app.view.on((t, d) => app.onView(t, d)); app.input.press = (n, on, e) => app.press(n, on, e); app.input.tapped = (x, y) => app.playing && app.hud.tapField(x, y);
  app.apply(); for (const n of ['pointerdown', 'keydown']) addEventListener(n, () => app.audio.wake(), { passive: true }); addEventListener('resize', () => app.stage.size()); document.addEventListener('visibilitychange', () => { if (document.hidden && app.playing && app.session?.kind === 'local' && !app.held) app.pause(); if (app.audio.ctx) { if (document.hidden) app.audio.ctx.suspend(); else app.audio.ctx.resume().catch(() => {}); } });
  app.last = performance.now(); app.attract(); app.frame(); const code = /room=([a-z]{4})/i.exec(location.hash)?.[1]; if (code) { app.ui.open('online'); serverRooms(app.serverBase()).then((r) => { if (r) { app.net = 'server'; app.join(code.toUpperCase()); } }); } else app.ui.open('title');
}
boot();
