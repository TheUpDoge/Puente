// Everything drawn over the battlefield, styled like a camcorder's on-screen display.
import { el, put, text, show, mmss } from './dom.js';
import { B, KITS, KIT_IDS, GADGETS, VEHICLES, WEAPONS, WEAPON_IDS, CALLINS, BUILDS, UNITS, ORDERS, RANKS } from '../shared/defs.js';
import { F } from '../shared/protocol.js';
import { hyp, clamp } from '../shared/util.js';
import { MODES } from '../shared/defs.js';
import { MISSIONS } from '../shared/maps.js';
import { mapImage } from './mapart.js';
import { kitPic } from './portraits.js';
import { line, speak } from './chatter.js';

const LET = 'ABCDEFGH', PAPER = '#fff3fb', INK = '#1b0f33';
const KEYS = { build: 'B', call: 'V', unit: 'T' };

export class Hud {
  constructor(app, root) {
    this.app = app; this.root = root; const $ = (id, tag = 'div', ...k) => (this[id] = el(tag, { id: 'h-' + id }, ...k));
    this.marks = el('canvas', { id: 'marks', 'aria-hidden': 'true' }); this.mini = el('canvas', { id: 'mini', role: 'img', 'aria-label': 'Minimap' });
    this.mini.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.big(!this.bigOn); });
    put(root, this.marks,
      el('div.osd.tl', {}, el('div.rec', {}, el('i'), $('clock', 'b'), $('mode', 'span')), this.mini, $('purse', 'div', (this.purTk = el('span')), (this.purSc = el('span')))),
      el('div.osd.tc', {}, $('score'), $('goals', 'ul')), el('div.osd.tr', {}, $('feed', 'ol'), $('chatlog', 'ol')),
      $('squad'), $('gun'), el('div.osd.bc', {}, $('radio'), $('prompt')), $('banner'), $('menu'), $('touch'), $('deploy'), $('scores'), $('bigmap'), $('chat'));
    for (const k of ['squad', 'gun', 'banner', 'menu']) this[k].classList.add('osd'); this.banner.setAttribute('role', 'status'); this.buildScore(); this.buildTouch(); this.buildGun(); this.buildChat(); this.menuK = null; this.order = 'capture'; this.hits = []; this.pops = []; this.wants = 'follow'; this.reset();
  }
  get v() { return this.app.view; }
  reset() { this.rows = []; this.feedT = 0; this.said = new Map(); this.sayT = 0; this.radioQ = []; this.pops = []; this.hits = []; this.menuK = null; this.placing = null; this.bigOn = false; this.scoreOn = false; this.wasIn = 0; this.lastSq = 0; this.kitOpen = false; this.tipN = 0; put(this.feed); put(this.chatlog); put(this.radio); show(this.banner, false); show(this.menu, false); show(this.scores, false); show(this.bigmap, false); show(this.deploy, false); show(this.chat, false); this.keySq = this.keyGoal = this.keyDep = this.keyMenu = ''; }
  start(m) {
    this.reset(); const v = this.v; this.map = mapImage(v.map); this.ops = m.opts.mode === 'ops'; this.mission = this.ops ? MISSIONS[m.opts.mission] : null; text(this.mode, this.ops ? this.mission.name : `${MODES[m.opts.mode].name}`); this.root.style.setProperty('--t0', v.colors[0]); this.root.style.setProperty('--t1', v.colors[1]); this.root.dataset.mode = m.opts.mode; this.touchLabels();
    show(this.score, !this.ops); show(this.goals, this.ops); this.towerEls = null; put(this.towers); this.drawn = -1;
  }

  /* ---------------- pieces ---------------- */
  buildScore() { const side = (i) => { const n = el('b'), bar = el('i'); return { n, bar, box: el('div.side.s' + i, {}, i ? [n, el('span', {}, 'Tide')] : [el('span', {}, 'Flamingo'), n], el('div.bar', {}, bar)) }; }; this.sides = [side(0), side(1)]; this.towers = el('div.towers'); put(this.score, this.sides[0].box, this.towers, this.sides[1].box); }
  buildGun() { this.gName = el('span.gname'); this.gAmmo = el('b.ammo'); this.gAlt = el('span'); this.gGad = el('span'); this.gHp = el('i.hp'); this.gEn = el('i.en'); this.gHpN = el('span'); put(this.gun, el('div.gtop', {}, this.gName, this.gAmmo), el('div.gsub', {}, this.gAlt, this.gGad), el('div.bars', {}, el('div.bar.big', {}, this.gHp, this.gHpN), el('div.bar', {}, this.gEn))); }
  buildChat() { this.say = el('input', { type: 'text', maxlength: '120', 'aria-label': 'Message', placeholder: 'Say something, Enter to send', autocomplete: 'off' }); this.say.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const t = this.say.value.trim(); if (t) this.app.send({ t: 'chat', m: t }); this.openChat(false); } else if (e.key === 'Escape') this.openChat(false); }); this.say.addEventListener('blur', () => this.openChat(false)); put(this.chat, this.say); }
  openChat(on) { if (!!on === !this.chat.hidden) return; show(this.chat, on); this.app.input.clear(); if (on) { this.say.value = ''; this.say.focus(); } else this.say.blur(); }
  buildTouch() {
    const A = this.app, hold = (id, bit) => { const b = el('button.tb', { id: 'tb-' + id, type: 'button' }); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); A.audio.wake(); A.input.hold(bit, true); b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { A.input.hold(bit, false); b.classList.remove('on'); }); return b; };
    const tap = (id, label, fn) => el('button.tb', { id: 'tb-' + id, type: 'button', onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); A.audio.wake(); fn(); } }, label);
    this.tbAlt = hold('alt', B.ALT); this.tbGad = hold('gad', B.GADGET); this.tbGad.addEventListener('pointerdown', () => { const V = this.v.ride; if (V && V.type !== 'strutter') A.cmd({ t: 'seat' }); }); this.tbUse = hold('use', B.USE); this.tbSwap = tap('swap', 'Swap', () => A.input.press('KeyX', true)); this.tbSquad = tap('squad', 'Squad', () => this.squadOrder()); this.tbMenu = tap('menu', 'Kit bag', () => this.open(this.menuK ? null : 'bag')); this.tbPause = tap('pause', 'II', () => A.pause());
    put(this.touch, this.tbUse, this.tbAlt, this.tbGad, this.tbSquad, this.tbSwap, this.tbMenu, this.tbPause);
  }
  touchLabels() { const k = this.v.me?.kit || 'vanguard'; this.tbKit = k; const g = GADGETS[KITS[k].gadget].name; text(this.tbAlt, 'Throw'); text(this.tbGad, g); }

  /* ---------------- events ---------------- */
  on(type, d) {
    const v = this.v, me = v.me, A = this.app.audio;
    if (type === 'hit') { this.hits.push({ x: d.x, y: d.y, t: 0.18, d: d.d }); A.play('hit', 0.35); }
    else if (type === 'kill') { if (d.killer === v.you && d.victim !== v.you) { this.hits.push({ x: v.ents.get(d.sid)?.x ?? v.eye.x, y: v.ents.get(d.sid)?.y ?? v.eye.y, t: 0.34, k: 1 }); A.play('kill', 0.5); } this.kill(d); }
    else if (type === 'wreck') { if (hyp(d.x - v.eye.x, d.y - v.eye.y) < 40) this.note(`${VEHICLES[d.type]?.name || 'Vehicle'} destroyed`); }
    else if (type === 't') { const [, i, own, was] = d, t = v.map.towers[i]; if (own === v.team) { this.shout(`${t.name} is ours`, own); this.radioSay('tower'); A.play('good', 0.5); } else if (was === v.team) { this.shout(`${t.name} is off the air`, own); this.radioSay('lost'); A.play('bad', 0.5); } else if (own >= 0) this.note(`${t.name}: ${own ? 'Tide' : 'Flamingo'}`); }
    else if (type === 'u') { const s = d[2]; this.shout(s === 1 ? 'Demo tape planted' : s === 2 ? 'Uplink destroyed' : 'Demo tape pulled', s === 0 ? 1 : 0); A.play(s === 0 === (v.team === 1) ? 'good' : 'bad', 0.5); }
    else if (type === 'stage') this.shout('Sector lost. Fall back to the next line.', 0);
    else if (type === 'tape') { const [, what, team, who] = d; this.shout(what === 'score' ? `${who} brought a tape home` : what === 'taken' ? `${who} has the ${team ? 'Tide' : 'Flamingo'} tape` : what === 'dropped' ? `${team ? 'Tide' : 'Flamingo'} tape dropped` : `${team ? 'Tide' : 'Flamingo'} tape is home`, team); A.play('pick', 0.5); }
    else if (type === 'tech') { this.shout(d[1] === 'home' ? 'Tech aboard' : 'Tech found. Walk them to the bus.', 0); A.play('pick', 0.5); }
    else if (type === 'wave') { this.shout(`Static wave ${d[1]}`, 1); A.play('tune', 0.4); }
    else if (type === 'reserve') { if (d[1] === v.you) this.shout('Reserve squad landed', 0); }
    else if (type === 'party') { if (d[1] === v.you) { this.shout(`${WEAPONS[WEAPON_IDS[d[2]]].name}: throw it with ${this.app.input.touching ? 'Throw' : 'right mouse'}`, 0); A.play('pick', 0.7); } }
    else if (type === 'unit') { if (d[1] === v.you) { this.note(`${UNITS[d[2]]?.name || 'Unit'} on the way`); A.play('good', 0.4); } }
    else if (type === 'call') { const [, k, , , team] = d; if (k === 'party') this.note('A party crate is coming down'); else if (k === 'sweep' && team === v.team) this.note('Radar sweep: enemies shown'); else if (k === 'strike') this.shout(team === v.team ? 'Fireworks inbound' : 'Enemy fireworks. Move!', team); }
    else if (type === 'lob') { if (me?.x !== undefined && d[7] !== v.team && hyp(d[5] - v.eye.x, d[6] - v.eye.y) < 6 && WEAPONS[WEAPON_IDS[d[2]]].dmg > 40) this.radioSay('grenade', 9); }
    else if (type === 'promoted') this.note(`${v.sq.find((q) => q[0] === me.l)?.[1] || 'Next trooper'} takes over`);
    else if (type === 'chat') this.chatLine(d); else if (type === 'over') this.radioSay('win', 0, d.winner !== v.team);
  }
  kill(d) { const v = this.v, w = WEAPONS[d.w], mine = d.killer === v.you, li = el('li' + (mine ? '.mine' : ''), {}, d.kn && d.killer !== d.victim ? el('b.k' + (1 - d.team), {}, d.kn) : null, el('span', {}, ` ${w?.name || 'Lost'} `), el('b.k' + d.team, {}, d.vn)); this.addFeed(li); }
  note(t) { this.addFeed(el('li', {}, el('span', {}, t))); }
  addFeed(li) { this.feed.append(li); while (this.feed.children.length > (innerWidth < 700 || innerHeight < 520 ? 3 : 6)) this.feed.firstChild.remove(); setTimeout(() => li.remove(), 7000); }
  chatLine(d) { const li = el('li', {}, d.from ? el('b.k' + d.team, {}, d.from + ': ') : null, d.m); this.chatlog.append(li); while (this.chatlog.children.length > 6) this.chatlog.firstChild.remove(); setTimeout(() => li.remove(), 12000); }
  shout(t, team) { text(this.banner, t); this.banner.className = 'osd t' + team; show(this.banner, true); this.banner.style.animation = 'none'; void this.banner.offsetWidth; this.banner.style.animation = ''; clearTimeout(this.bT); this.bT = setTimeout(() => show(this.banner, false), 3400); }
  /** The squad calls something out, in whichever language the player picked. */
  radioSay(key, gap = 14, no) { if (no) return; const now = performance.now() / 1000; if (now - (this.said.get(key) || -99) < gap || now - this.sayT < 2.6) return; const sq = this.v.sq.filter((q) => q[0] !== this.v.me?.l), who = sq.length ? sq[(Math.random() * sq.length) | 0][1] : 'Radio'; this.said.set(key, now); this.sayT = now; const l = line(key, this.app.settings.lang); this.sub(who, l.said, l.under, 3400); if (this.app.settings.speak) speak(l, this.app.settings.sfx); }
  sub(who, said, under, ms = 5200) { put(this.radio, el('b', {}, who), el('span.said', {}, said), under ? el('small', {}, under) : null); clearTimeout(this.rT); this.rT = setTimeout(() => put(this.radio), ms); }
  /** The DJ. Lines play one after another. */
  dj(lines) { const next = () => { const l = lines.shift(); if (!l) return; this.sayT = performance.now() / 1000 + 3; this.sub('Luz, 88.5 FM', l, '', 2200 + l.length * 52); this.djT = setTimeout(next, 2400 + l.length * 52); }; clearTimeout(this.djT); lines = [...lines]; next(); }

  /* ---------------- orders and menus ---------------- */
  squadOrder(o, at) {
    const v = this.v; if (v.me?.x === undefined) return; o ||= v.me.o === 'follow' ? 'hold' : 'follow'; this.app.cmd({ t: 'order', o, x: at?.x ?? v.eye.x, y: at?.y ?? v.eye.y }); this.app.audio.play('click', 0.6); if (v.me.q.length > 1) { this.said.delete(o === 'hold' ? 'hold' : o); this.sayT = 0; this.radioSay(o, 0); } if (o === 'attack') this.pops.push({ x: at.x, y: at.y, t: 1.6 });
  }
  items(k) {
    const v = this.v, me = v.me || {}; if (k === 'build') return Object.entries(BUILDS).map(([id, b]) => ({ id, name: b.name, cost: b.cost, unit: 'scrap', blurb: b.blurb, ok: me.sc >= b.cost, go: () => this.place('build', id, b.name) }));
    if (k === 'call') return Object.entries(CALLINS).filter(([id]) => !(this.ops && id === 'squad')).map(([id, c]) => ({ id, name: c.name, cost: c.cost, unit: 'tokens', blurb: c.blurb, ok: me.tk >= c.cost, go: () => { if (c.self) { this.app.cmd({ t: 'call', k: id, x: v.eye.x, y: v.eye.y }); this.open(null); } else this.place('call', id, c.name); } }));
    if (k === 'unit') return Object.entries(UNITS).map(([id, u]) => ({ id, name: u.name, cost: u.cost, unit: 'tokens', blurb: u.order ? ORDERS[u.order] : ORDERS[this.order], ok: me.tk >= u.cost, go: () => this.app.cmd({ t: 'unit', k: id, o: u.order || this.order }) }));
    return [{ name: 'Build', blurb: 'Sandbags, dugouts, field guns', ok: 1, go: () => this.open('build') }, { name: 'Call in', blurb: 'Supplies, radar, fireworks', ok: 1, go: () => this.open('call') }, v.opts.mode === 'longwave' && { name: 'Units', blurb: 'Order squads and armour from HQ', ok: 1, go: () => this.open('unit') }, { name: 'Send squad ahead', blurb: 'They push to where you aim', ok: 1, go: () => { this.open(null); this.app.input.press('KeyF', true); } }, !this.ops && { name: 'Change kit', blurb: 'For the next time you drop in', ok: 1, go: () => { this.open(null); this.kitOpen = true; this.keyDep = ''; } }, { name: 'Scores', blurb: '', ok: 1, go: () => { this.open(null); this.scoreOn = !this.scoreOn; } }].filter(Boolean);
  }
  open(k) { if (k === 'unit' && this.v.opts.mode !== 'longwave') return; if (k && this.v.me?.x === undefined && k !== 'unit') return; this.menuK = this.menuK === k ? null : k; this.placing = null; this.keyMenu = ''; this.app.audio.play('click', 0.5); this.drawMenu(); }
  pickItem(n) { const it = this.menuK && this.items(this.menuK)[n]; if (!it) return false; if (!it.ok) { this.app.audio.play('no', 0.5); return true; } this.app.audio.play('click', 0.6); it.go(); this.keyMenu = ''; this.drawMenu(); return true; }
  place(t, k, name) { this.menuK = null; this.placing = { t, k, name }; this.drawMenu(); }
  /** A click or tap on the field. True when it was used to place something. */
  tapField(x, y) { const p = this.placing; if (!p) return false; const at = this.app.stage.pick(x, y); this.app.cmd({ t: p.t, k: p.k, x: at.x, y: at.y }); this.app.audio.play('click', 0.6); if (p.t === 'call' || (this.v.me.sc || 0) < (BUILDS[p.k]?.cost || 0) * 2) this.placing = null; this.drawMenu(); return true; }
  drawMenu() {
    const k = this.menuK, p = this.placing; show(this.menu, k || p); if (!k && !p) return; const its = k ? this.items(k) : [], key = k + (p?.k || '') + this.order + its.map((i) => (i.ok ? 1 : 0)).join('') + (k === 'unit' ? JSON.stringify(this.v.meta?.un?.map((u) => [u[0], u[2], u[3]])) : '') + this.app.input.touching; if (key === this.keyMenu) return; this.keyMenu = key;
    if (p) return put(this.menu, el('h3', {}, p.name), el('p', {}, this.app.input.touching ? 'Tap the ground to place it' : 'Click the ground to place it'), el('button.oi', { type: 'button', onclick: () => { this.placing = null; this.drawMenu(); } }, el('b', {}, 'Cancel')));
    put(this.menu, el('h3', {}, { build: 'Build', call: 'Call in', unit: 'Units', bag: 'Kit bag' }[k], KEYS[k] && !this.app.input.touching ? el('kbd', {}, KEYS[k]) : null), its.map((it, i) => el('button.oi' + (it.ok ? '' : '.off'), { type: 'button', onpointerdown: (e) => { e.preventDefault(); e.stopPropagation(); this.pickItem(i); } }, this.app.input.touching ? null : el('kbd', {}, String(i + 1)), el('b', {}, it.name), it.cost ? el('em', {}, `${it.cost}`) : null, el('small', {}, it.blurb))));
    if (k === 'unit') { const O = Object.keys(ORDERS).slice(0, 3); this.menu.append(el('button.oi', { type: 'button', onpointerdown: (e) => { e.preventDefault(); this.order = O[(O.indexOf(this.order) + 1) % O.length]; this.keyMenu = ''; this.drawMenu(); } }, this.app.input.touching ? null : el('kbd', {}, '0'), el('b', {}, 'New units: ' + ORDERS[this.order]), el('small', {}, 'Press to change the order'))); for (const u of this.v.meta?.un || []) this.menu.append(el('button.oi.unit', { type: 'button', onpointerdown: (e) => { e.preventDefault(); const all = Object.keys(ORDERS), n = all[(all.indexOf(u[2]) + 1) % (UNITS[u[1]].order ? 4 : 3)]; u[2] = n; this.app.cmd({ t: 'reorder', id: u[0], o: n }); this.keyMenu = ''; this.drawMenu(); } }, el('b', {}, `${UNITS[u[1]].name} ×${u[3]}`), el('small', {}, ORDERS[u[2]]))); }
  }

  /* ---------------- ten times a second ---------------- */
  slow() {
    const v = this.v, me = v.me, st = v.meta?.st; if (!v.ready || !me) return; const inp = this.app.input, T = inp.touching; this.root.classList.toggle('touching', !!T); const alive = me.x !== undefined;
    if (st) { text(this.clock, this.ops ? mmss(v.meta.tick / 30) : mmss(st.left)); this.drawScore(st); if (st.goals) this.drawGoals(st.goals); }
    text(this.purTk, `${me.tk} tokens`); text(this.purSc, `${me.sc} scrap`); show(this.gun, alive); if (alive) this.drawGun(me);
    const sq = v.sq.filter((q) => me.q.includes(q[0])), key = sq.map((q) => { const e = v.ents.get(q[0]); return q[0] + ':' + (e ? Math.ceil(e.hp * 10) : 0) + (q[0] === me.l ? 'L' : ''); }).join() + me.o; if (key !== this.keySq) { this.keySq = key; put(this.squad, sq.map((q) => { const e = v.ents.get(q[0]); return el('div.sq' + (q[0] === me.l ? '.lead' : ''), {}, el('img', { src: kitPic(this.app.stage, q[2], v.colors[v.team]), alt: '' }), el('span', {}, this.ops && q[3] ? `${RANKS[q[3]]} ${q[1]}` : q[1]), el('div.bar', {}, el('i.hp', { style: `width:${Math.round((e?.hp || 0) * 100)}%` }))); }), sq.length > 1 ? el('div.ord', {}, { follow: 'Squad follows', hold: 'Squad holds', attack: 'Squad attacks' }[me.o]) : null); }
    if (this.lastSq && me.q.length < this.lastSq && alive) this.radioSay('down', 6); this.lastSq = me.q.length; if (alive) this.lookout(me);
    this.drawPrompt(me, alive, T); this.drawDeploy(me, alive); if (this.menuK || this.placing) { if (!alive && this.menuK !== 'unit') { this.menuK = this.placing = null; } this.drawMenu(); } if (this.scoreOn) this.drawScores(); show(this.scores, this.scoreOn); if (this.kitWas !== me.kit && me.kit) { this.kitWas = me.kit; this.touchLabels(); }
    if (T) { const V = v.ride, un = this.useText; show(this.tbUse, !!un); if (un) text(this.tbUse, un); text(this.tbGad, V ? (V.type === 'strutter' ? (V.fly ? 'Walk' : 'Fly') : 'Seat') : GADGETS[KITS[me.kit || 'vanguard'].gadget].name); text(this.tbAlt, me.sp ? WEAPONS[WEAPON_IDS[me.sp[0]] || me.sp[0]]?.name || 'Party' : V ? 'Alt fire' : WEAPONS[KITS[me.kit || 'vanguard'].alt].name); show(this.tbSquad, me.q.length > 1); show(this.tbSwap, me.q.length > 1); text(this.tbSquad, me.o === 'follow' ? 'Hold here' : 'Follow me'); }
    if (v.map && this.bigOn) this.drawBig();
  }
  lookout(me) {
    const v = this.v; let near = 0, tank = 0; for (const e of v.ents.values()) { if (e.team === v.team || e.team < 0) continue; const d = hyp(e.x - v.eye.x, e.y - v.eye.y); if (e.kind === 's' && d < 20) near++; else if (e.kind === 'v' && d < 30 && ['slab', 'strutter', 'dragonfly'].includes(e.type) && e.crewed) tank++; }
    if (tank) this.radioSay('armour', 40); else if (near > 1 && performance.now() / 1000 - (this.quiet || 0) > 9) this.radioSay('contact', 30); if (near) this.quiet = performance.now() / 1000; if (me.hp < me.mx * 0.32 && me.q.length > 1) this.radioSay('hurt', 45); if (me.v && !this.wasIn && me.q.length > 1) this.radioSay('ride', 60); this.wasIn = me.v || 0;
  }
  drawScore(st) {
    if (this.ops) return; const max = st.max || st.goal || 0; if (st.id === 'longwave') { for (const t of [0, 1]) { const hq = [...this.v.ents.values()].find((e) => e.type === 'hq' && e.team === t), p = hq ? hq.hp : 0; text(this.sides[t].n, Math.ceil(p * 100) + '%'); this.sides[t].bar.style.width = p * 100 + '%'; } } else if (st.id === 'breach') { text(this.sides[0].n, st.s[0]); this.sides[0].bar.style.width = clamp((st.s[0] / (max || 90)) * 100, 0, 100) + '%'; const left = st.up.filter((u) => u[3] < 2).length; text(this.sides[1].n, left); this.sides[1].bar.style.width = (left / st.up.length) * 100 + '%'; } else for (const t of [0, 1]) { text(this.sides[t].n, st.s[t]); this.sides[t].bar.style.width = max ? clamp((st.s[t] / max) * 100, 0, 100) + '%' : '0'; }
    const tw = st.tw || (st.up ? st.up.filter((u) => u[2] === st.stage).map((u) => [u[3] === 1 ? 0 : 1, u[4], u[3] === 1]) : null); if (!tw) { show(this.towers, false); return; } show(this.towers, true);
    if (!this.towerEls || this.towerEls.length !== tw.length) { this.towerEls = tw.map((_, i) => { const f = el('i'), b = el('span.tw', {}, f, LET[i]); b.f = f; return b; }); put(this.towers, this.towerEls); } tw.forEach((t, i) => { const b = this.towerEls[i], c = `tw o${t[0]}${t[2] ? ' hot' : ''}`; if (b.className !== c) b.className = c; const p = Math.abs(t[1]); b.f.style.height = Math.round(p * 100) + '%'; b.f.className = t[1] < 0 ? 'c0' : 'c1'; if (t[3] !== undefined && st.id === 'longwave') b.title = `Supplies ${t[3]}`; });
  }
  drawGoals(g) { const k = JSON.stringify(g); if (k === this.keyGoal) return; this.keyGoal = k; put(this.goals, g.map(([t, p, d]) => el('li' + (d ? '.done' : ''), {}, el('i'), t, el('b', {}, d ? 'done' : p)))); }
  drawGun(me) {
    const v = this.v, V = v.ride; let name, ammo, alt = '', gad = '';
    if (V) { const D = VEHICLES[V.type], gs = D.guns.map((g, i) => ({ g, i, s: me.g?.[i] })).filter(({ g }) => g.seat === me.se || (me.se === 0 && !(V.seats & (1 << g.seat)))); const [a, b] = gs; name = a ? WEAPONS[a.g.w].name : `${D.name}, ${me.se ? 'passenger' : 'driving'}`; ammo = a?.s ? (a.s[1] >= 0 ? `${a.s[1]}%` : a.s[0]) : ''; alt = b ? `${WEAPONS[b.g.w].name} ${b.s?.[1] >= 0 ? b.s[1] + '%' : b.s?.[0] ?? ''}` : ''; gad = `${D.name} ${Math.ceil(V.hp * 100)}%`; }
    else { const W = WEAPONS[WEAPON_IDS[me.w]] || WEAPONS.carbine, K = KITS[me.kit], G0 = GADGETS[K.gadget]; name = W.name; ammo = me.re >= 0 ? `${me.re}%` : me.am; const sp = me.sp && WEAPONS[typeof me.sp[0] === 'number' ? WEAPON_IDS[me.sp[0]] : me.sp[0]]; alt = sp ? `${sp.name} ×${me.sp[1]}` : `${WEAPONS[K.alt].name} ×${me.al}`; gad = me.gc > 0 ? `${G0.name} ${Math.ceil(me.gc)}s` : G0.name; }
    text(this.gName, name); text(this.gAmmo, ammo); this.gAmmo.classList.toggle('low', !V && (me.re >= 0 || me.am < 6)); text(this.gAlt, alt); text(this.gGad, gad); this.gGad.classList.toggle('wait', !V && me.gc > 0); this.gHp.style.width = (me.hp / me.mx) * 100 + '%'; this.gHp.classList.toggle('low', me.hp < me.mx * 0.35); text(this.gHpN, me.hp); this.gEn.style.width = clamp(me.en, 0, 100) + '%';
  }
  drawPrompt(me, alive, T) {
    const v = this.v; let s = '', use = ''; const E = T ? '' : this.app.input.mode === 'pad' ? 'A  ' : 'E  '; if (alive && !v.over) {
      if (me.u) { use = v.team ? 'Pull tape' : 'Plant tape'; s = v.team ? `Hold ${T ? 'the button' : E.trim()} to pull the demo tape` : `Hold ${T ? 'the button' : E.trim()} to plant the demo tape`; }
      else if (me.v) { use = 'Get out'; const V = v.ride, age = performance.now() / 1000 - (this.rideT ||= performance.now() / 1000); if (V && age < 9 && !T) s = `E  get out    C  change seat${V.type === 'strutter' ? '    Space  fold wings or walk    Right mouse  winch' : ''}`; }
      else { this.rideT = 0; let best = null, bd = 3.4; for (const e of v.ents.values()) if (e.kind === 'v' && !e.carried && e.alt < 0.6 && (e.team < 0 || e.team === v.team || !e.seats)) { const d = hyp(e.x - v.eye.x, e.y - v.eye.y) - VEHICLES[e.type].len * 0.35; if (d < bd && e.seats !== (1 << VEHICLES[e.type].seats) - 1) { bd = d; best = e; } } if (best && !me.c) { use = 'Get in'; s = `${E}get in the ${VEHICLES[best.type].name}`; } else if (me.c) s = 'You have their tape. Take it home.'; }
      if (!s) s = this.tip(me, T);
    } this.useText = use; text(this.prompt, s);
  }
  /** First-match hints. Each one goes away once you have done it. */
  tip(me, T) {
    const A = this.app, done = A.settings.tips || 0; if (done >= TIPS.length) return ''; const t = TIPS[done], i = A.lastInput || { b: 0 }, now = performance.now(); if (!this.tipT) this.tipT = now; if ((t.done(i, me, this) && now - this.tipT > 700) || now - this.tipT > 24000) { A.settings.tips = done + 1; A.save(); this.tipT = 0; return ''; } const c = A.settings.scheme === 'classic'; return T ? t.touch : c && t.classic ? t.classic : t.mouse;
  }
  drawDeploy(me, alive) {
    const v = this.v, on = !v.over && ((!alive && v.everUp) || (this.kitOpen && !this.ops)); show(this.deploy, on); if (!on) { this.keyDep = ''; return; }
    const sp = v.meta?.sp || [], S = this.app.settings, key = [alive, S.kit, S.gun, this.at, sp.map((s) => s[0] + s[1]).join(), this.ops].join('|'); if (key !== this.keyDep) {
      this.keyDep = key; this.count = el('b.count'); const pic = (k) => kitPic(this.app.stage, k, v.colors[v.team], 0);
      if (this.ops) put(this.deploy, el('h3', {}, 'Your squad is down'), el('p', {}, this.count)); else put(this.deploy, el('div.dtop', {}, el('h3', {}, alive ? 'Kit for your next drop' : 'Back on the air in '), alive ? null : this.count, alive ? el('button.oi', { type: 'button', onclick: () => { this.kitOpen = false; } }, el('b', {}, 'Done')) : null),
        el('div.kits', {}, KIT_IDS.map((k, i) => el('button.kit' + (S.kit === k ? '.on' : ''), { type: 'button', 'aria-pressed': String(S.kit === k), onclick: () => this.kit(k, S.kit === k ? 1 - S.gun : 0) }, el('img', { src: pic(k), alt: '' }), el('b', {}, KITS[k].name), el('small', {}, WEAPONS[KITS[k].guns[S.kit === k ? S.gun : 0]].name), el('kbd', {}, String(i + 1))))),
        el('p.blurb', {}, `${KITS[S.kit].blurb} `, el('button.link', { type: 'button', onclick: () => this.kit(S.kit, 1 - S.gun) }, `Switch to ${WEAPONS[KITS[S.kit].guns[1 - S.gun]].name}`)),
        alive || sp.length < 2 ? null : el('div.spawns', {}, el('span', {}, 'Come in at'), [['auto', 'Closest to the fight'], ...sp].map(([id, name]) => el('button.chip' + ((this.at || 'auto') === id ? '.on' : ''), { type: 'button', onclick: () => { this.at = id; this.app.cmd({ t: 'spawn', at: id }); this.app.audio.play('tick'); this.keyDep = ''; } }, name))));
    }
    if (!alive && this.count) text(this.count, me.rt > 0 ? (this.ops ? `Reserve squad lands in ${Math.ceil(me.rt)}` : Math.ceil(me.rt)) : this.ops ? 'No reserves left' : 'now');
  }
  kit(k, gun = 0) { const S = this.app.settings; S.kit = k; S.gun = gun; this.app.save(); this.app.cmd({ t: 'kit', kit: k, gun }); this.app.audio.play('click', 0.6); this.keyDep = ''; }
  drawScores() {
    const v = this.v, now = performance.now(); if (now - this.drawn < 900) return; this.drawn = now; const pl = [...v.pl.values()]; put(this.scores, [0, 1].filter((t) => !this.ops || !t).map((t) => { const L = pl.filter((p) => p[2] === t).sort((a, b) => b[5] - a[5]); return el('table.t' + t, {}, el('caption', {}, this.ops ? 'Squad' : t ? 'Cyan Tide' : 'Flamingo Brigade'), el('thead', {}, el('tr', {}, ['Name', 'Kit', 'Score', 'Kills', 'Lost'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, L.map((p) => el('tr' + (p[0] === v.you ? '.me' : ''), {}, el('td', {}, p[1], p[3] ? el('small', {}, ' bot') : ''), el('td', {}, KITS[p[4]]?.name || ''), el('td', {}, p[5]), el('td', {}, p[6]), el('td', {}, p[7]))))); }));
  }

  /* ---------------- every frame ---------------- */
  frame(dt) {
    const v = this.v, st = this.app.stage, c = this.marks, dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); } const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (!v.ready || !v.me) return;
    const P = (x, y, z) => st.project(x, y, z), me = v.me, alive = me.x !== undefined; g.font = '18px VT323, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; const small = W < 700 || H < 520;
    const label = (s, x, y, col = PAPER) => { g.fillStyle = INK; g.fillText(s, x + 1.5, y + 1.5); g.fillText(s, x - 1, y + 1); g.fillStyle = col; g.fillText(s, x, y); };
    const bar = (x, y, w, f, col) => { g.fillStyle = INK; g.fillRect(x - w / 2 - 2, y - 2, w + 4, 8); g.fillStyle = col; g.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 4); };
    const seen = new Set(); for (const e of v.ents.values()) {
      if (Math.abs(e.x - v.eye.x) > st.vw * 0.7 || Math.abs(e.y - v.eye.y) > st.vh) continue; const own = e.team === v.team, col = e.team < 0 ? PAPER : v.colors[e.team];
      if (e.kind === 'v' && !e.carried && (e.hp < 0.995 || e === v.ride)) { const p = P(e.x, e.y, 3 + (e.h || 0)); bar(p.x, p.y, 38, e.hp, col); if (own && e.type === 'hauler' && e.sup) label(`${e.sup}`, p.x + 30, p.y + 2); }
      else if (e.kind === 'd' && ((['hq', 'core', 'den'].includes(e.type) && e.hp < 0.999) || (['turret', 'guard', 'beacon'].includes(e.type) && e.hp < 0.95))) { const p = P(e.x, e.y, e.type === 'hq' || e.type === 'core' ? 5.4 : 2.6); bar(p.x, p.y, e.type === 'hq' || e.type === 'core' ? 90 : 34, e.hp, col); }
      else if (e.kind === 's' && !e.veh) { const pl = v.pl.get(e.pid); if (own && pl && !pl[3] && e.pid !== v.you && !seen.has(e.pid)) { seen.add(e.pid); const p = P(e.x, e.y, 2.9 + e.h); label(pl[1], p.x, p.y, col); } if (!own && e.f & F.SPOT && !(e.f & F.FIRE)) { const p = P(e.x, e.y, 2.6 + e.h); g.fillStyle = col; g.beginPath(); g.moveTo(p.x, p.y + 5); g.lineTo(p.x - 4, p.y - 2); g.lineTo(p.x + 4, p.y - 2); g.fill(); } else if (e.hp < 0.98 && (own ? v.squad.has(e.id) : performance.now() / 1000 - (e.hitT || 0) < 2)) { const p = P(e.x, e.y, 2.5 + e.h); bar(p.x, p.y, 22, e.hp, col); } if (e.flash > 0) e.hitT = performance.now() / 1000; }
    }
    this.edge = []; if (!v.over) for (const o of this.goalsOf()) this.mark(g, o, P, W, H, label, bar, small);
    this.hits = this.hits.filter((h) => (h.t -= dt) > 0); for (const h of this.hits) { const p = P(h.x, h.y, 1), r = h.k ? 13 : 8; g.strokeStyle = h.k ? '#ffd25e' : PAPER; g.lineWidth = h.k ? 4 : 2.5; g.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(p.x + a * r * 0.45, p.y + b * r * 0.45); g.lineTo(p.x + a * r, p.y + b * r); } g.stroke(); }
    this.pops = this.pops.filter((h) => (h.t -= dt) > 0); for (const h of this.pops) { const p = P(h.x, h.y, 0), r = 10 + (1.6 - h.t) * 12; g.strokeStyle = v.colors[v.team]; g.lineWidth = 3; g.strokeRect(p.x - r, p.y - r * 0.7, r * 2, r * 1.4); }
    const inp = this.app.input, over = !this.app.playing; if (alive && !over && !this.bigOn) {
      if (this.placing) { const m = inp.touching ? null : inp.mouse; if (m) { const a = st.pick(m.x, m.y), max = this.placing.t === 'build' ? 5 : 45, d = hyp(a.x - v.eye.x, a.y - v.eye.y), ok = d < max + 0.5; g.strokeStyle = ok || this.placing.t === 'build' ? '#c6ff4a' : '#ff4d5e'; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); g.ellipse(m.x, m.y, 24, 17, 0, 0, 7); g.stroke(); g.setLineDash([]); if (!ok && this.placing.t === 'call') label('Too far', m.x, m.y - 28); } }
      else { let x, y; if (inp.mode === 'mouse' && !inp.touching) { x = inp.mouse.x; y = inp.mouse.y; } else { const a = this.app.lastInput; if (a) { const p = P(a.ax, a.ay, 1); x = p.x; y = p.y; } } if (x !== undefined) { const re = me.re, s = 7 + (v.pred && !v.pred.veh ? hyp(v.pred.vx || 0, v.pred.vy || 0) * 0.7 : 0); for (const [c0, w] of [[INK, 6], [PAPER, 3]]) { g.strokeStyle = c0; g.lineWidth = w; g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * s, y + b * s); g.lineTo(x + a * (s + 9), y + b * (s + 9)); } g.stroke(); } if (re >= 0 && !me.v) { g.strokeStyle = '#ffd25e'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, s + 12, -1.57, -1.57 + (re / 100) * 6.28); g.stroke(); } } }
      if (inp.touching) for (const s of Object.values(inp.sticks)) if (s.id !== null) { g.strokeStyle = 'rgba(255,243,251,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(s.ox, s.oy, 52, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,243,251,.6)'; g.beginPath(); g.arc(s.ox + s.x * 52, s.oy + s.y * 52, 22, 0, 7); g.fill(); }
    }
    this.miniT = (this.miniT || 0) + dt; if (this.miniT > 0.066) { this.miniT = 0; this.drawMini(this.mini, small ? 104 : 176, false); }
  }
  goalsOf() {
    const v = this.v, m = v.meta?.st, out = []; if (!m) return out; const C = (t) => (t < 0 ? PAPER : v.colors[t]);
    if (m.tw) v.map.towers.forEach((t, i) => { const s = m.tw[i]; if (s) out.push({ x: t.x, y: t.y, z: 8, s: LET[i], c: C(s[0]), p: s[1], hot: s[2] && s[0] === v.team, sup: m.id === 'longwave' ? s[3] : undefined, r: t.r }); });
    if (m.up) m.up.filter((u) => u[2] === m.stage && u[3] < 2).forEach((u, i) => out.push({ x: u[0], y: u[1], z: 4.6, s: u[3] === 1 ? String(u[5]) : LET[i], c: u[3] === 1 ? '#ff4d5e' : v.colors[1], hot: u[3] === 1 }));
    if (m.tp) m.tp.forEach((t, i) => { out.push({ x: t[0], y: t[1], z: 3.4, s: i === v.team ? 'Yours' : 'Steal', c: v.colors[i], hot: i === v.team && t[2] > 0 }); if (v.me.c && i === v.team) { const h = v.map.tapes[i]; out.push({ x: h.x, y: h.y, z: 2, s: 'Home', c: '#c6ff4a' }); } });
    if (m.id === 'longwave') v.map.bases.forEach((b, i) => out.push({ x: b.x, y: b.y, z: 7, s: 'HQ', c: v.colors[i] })); if (m.marks) for (const [x, y, s] of m.marks) out.push({ x, y, z: 4, s, c: s === 'Extract' || s === 'Tech' || s === 'Transmitter' ? '#c6ff4a' : v.colors[1] }); if (m.box !== undefined) { const h = m.marks?.find((q) => q[2] === 'Transmitter'); if (h) out.find((o) => o.s === 'Transmitter').bar = m.box; }
    return out;
  }
  mark(g, o, P, W, H, label, bar, small) {
    const v = this.v, p = P(o.x, o.y, o.z); let x, y; const d = hyp(o.x - v.eye.x, o.y - v.eye.y), m = small ? 26 : 44, top = small ? (H < 520 ? 66 : 108) : 78, bot = small ? (H < 520 ? 70 : 120) : 60, off = p.x < m || p.x > W - m || p.y < top || p.y > H - bot; x = clamp(p.x, m, W - m); y = clamp(p.y, top, H - bot); if (off && d > 120 && small) return; if (off && !small) for (const [l, t, r, b] of [[0, 0, 232, 268], [0, H - 214, 214, H], [W - 336, H - 178, W, H], [W - 290, 0, W, 158]]) if (x > l && x < r && y > t && y < b) { if (p.y < top || p.y > H - bot) x = l ? l - 14 : r + 14; else y = t ? t - 14 : b + 14; }
    if (off) { for (let i = 0; i < 6; i++) { const q = this.edge.find((e) => Math.abs(e[0] - x) < 40 && Math.abs(e[1] - y) < 42); if (!q) break; if (y <= top || y >= H - bot) x = q[0] + (x > W / 2 ? -42 : 42); else y = q[1] + (y > H / 2 ? -44 : 44); } this.edge.push([x, y]); }
    g.font = '20px VT323, monospace'; const w = Math.max(22, g.measureText(o.s).width + 12), blink = o.hot && Math.sin(performance.now() / 110) > 0; g.fillStyle = INK; g.fillRect(x - w / 2 - 2, y - 13, w + 4, 26); g.fillStyle = blink ? '#fff' : o.c; g.fillRect(x - w / 2, y - 11, w, 22); if (o.p) { g.fillStyle = v.colors[o.p < 0 ? 0 : 1]; g.fillRect(x - w / 2, y + 7, w * Math.abs(o.p), 4); } g.fillStyle = INK; g.fillText(o.s, x, y); if (o.sup !== undefined && !off) label(`${o.sup} supplies`, x, y + 22); if (o.bar !== undefined) bar(x, y + 16, 70, o.bar, o.c);
    if (off) { const a = Math.atan2(p.y - y, p.x - x), k = Math.max(w / 2, 11) + 9; g.fillStyle = o.c; g.beginPath(); g.moveTo(x + Math.cos(a) * (k + 8), y + Math.sin(a) * (k + 8)); g.lineTo(x + Math.cos(a + 0.5) * k, y + Math.sin(a + 0.5) * k); g.lineTo(x + Math.cos(a - 0.5) * k, y + Math.sin(a - 0.5) * k); g.fill(); if (!small) label(`${Math.round(d)}m`, x, y + 24); } g.font = '18px VT323, monospace';
  }
  drawMini(c, size, big) {
    const v = this.v, M = v.map, dpr = Math.min(2, devicePixelRatio || 1), px = Math.round(size * dpr); if (c.width !== px) { c.width = c.height = px; c.style.width = c.style.height = size + 'px'; } const g = c.getContext('2d'), k = px / Math.max(M.w, M.h), D = big ? 1.6 : 1; g.imageSmoothingEnabled = false; g.fillStyle = INK; g.fillRect(0, 0, px, px); g.drawImage(this.map, 0, 0, M.w * k, M.h * k);
    for (const o of this.goalsOf()) { g.fillStyle = INK; const s = (o.s.length > 2 ? 7 : 11) * dpr * D; g.fillRect(o.x * k - s / 2 - dpr, o.y * k - s / 2 - dpr, s + 2 * dpr, s + 2 * dpr); g.fillStyle = o.c; g.fillRect(o.x * k - s / 2, o.y * k - s / 2, s, s); if (o.s.length <= 2) { g.fillStyle = INK; g.font = `${(o.s.length > 1 ? 10 : 13) * dpr * D}px VT323, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(o.s, o.x * k, o.y * k + dpr * 0.5); } }
    for (const e of v.ents.values()) { const own = e.team === v.team; if (e.kind === 'd' || (e.kind === 's' && e.veh)) continue; if (!own && e.team >= 0 && !(e.f & F.SPOT) && e.kind === 's') continue; if (e.kind === 'v' && !own && e.team >= 0 && hyp(e.x - v.eye.x, e.y - v.eye.y) > 32) continue; const s = (e.kind === 'v' ? 5 : v.squad.has(e.id) ? 4 : 3) * dpr * D; g.fillStyle = INK; g.fillRect(e.x * k - s / 2 - 1, e.y * k - s / 2 - 1, s + 2, s + 2); g.fillStyle = e.team < 0 ? PAPER : v.colors[e.team]; g.fillRect(e.x * k - s / 2, e.y * k - s / 2, s, s); }
    const a = v.ride ? v.ride.ang : v.aim ? Math.atan2(v.aim.ay - v.eye.y, v.aim.ax - v.eye.x) : 0, X = v.eye.x * k, Y = v.eye.y * k, r = 7 * dpr * D; g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); g.lineTo(X + Math.cos(a + 2.4) * r * 0.8, Y + Math.sin(a + 2.4) * r * 0.8); g.lineTo(X + Math.cos(a - 2.4) * r * 0.8, Y + Math.sin(a - 2.4) * r * 0.8); g.closePath(); g.stroke(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = dpr; const S = this.app.stage; if (!big) g.strokeRect((S.focus.x - S.vw / 2) * k, (S.focus.y - S.vh * 0.6) * k, S.vw * k, S.vh * 1.2 * k);
  }
  big(on) { this.bigOn = on; show(this.bigmap, on); if (on) { this.bigC = el('canvas'); put(this.bigmap, el('div.frame', {}, el('h3', {}, this.v.map.name || 'Map'), this.bigC, el('button.oi', { type: 'button', onclick: () => this.big(false) }, el('b', {}, 'Close')))); this.drawBig(); } }
  drawBig() { this.drawMini(this.bigC, Math.min(innerWidth - 40, innerHeight - 150, 640), true); }
}

const TIPS = [
  { mouse: 'W A S D to move. Your squad stays with you.', classic: 'Left mouse walks to the pointer. Your squad stays with you.', touch: 'Drag on the left to move. Your squad stays with you.', done: (i) => i.mx || i.my },
  { mouse: 'Aim with the mouse. Hold left mouse to fire.', classic: 'Hold right mouse to fire at the pointer.', touch: 'Drag on the right to aim. Push further to fire.', done: (i) => i.b & B.FIRE },
  { mouse: 'Right mouse throws or launches your heavy weapon.', classic: 'Hold both mouse buttons to throw a grenade.', touch: 'The top button throws a grenade where you aim.', done: (i) => i.b & B.ALT },
  { mouse: 'Q tells the squad to hold or follow. F sends them to the pointer.', touch: 'Hold here makes the squad dig in. Tap again and they follow.', done: (i, me) => me.o !== 'follow' },
  { mouse: 'B builds cover with scrap. V spends tokens on call-ins.', touch: 'Kit bag has cover to build and call-ins to spend tokens on.', done: (i, me, h) => h.menuK },
  { mouse: 'Shift sprints. Space uses your gadget. Tab shows scores.', touch: 'Push the left stick all the way to sprint.', done: (i) => i.b & (B.SPRINT | B.GADGET) },
];
