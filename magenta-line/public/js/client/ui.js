// Menus, printed like the paper insert of a cassette: side A is the campaign, side B is the battles.
import { el, put, mmss } from './dom.js';
import { KITS, KIT_IDS, MODES, SKILLS, RANKS, WEAPONS, VEHICLES, BUILDS, CALLINS } from '../shared/defs.js';
import { MISSIONS, MAP_IDS, MAP_NAMES, buildMap } from '../shared/maps.js';
import { mapImage } from './mapart.js';
import { kitPic, ridePic } from './portraits.js';
import { LANGS } from './chatter.js';
import { serverRooms, sharedRooms, lobby } from './session.js';
import { cleanName } from '../shared/host.js';

const PINK = '#ff5fae', AQUA = '#2fd6ea', thumbs = {};
const thumb = (id) => (thumbs[id] ||= mapImage(buildMap(id)).toDataURL());
const VEH = [['buggy', 'Quick and thin-skinned. Whoever rides shotgun gets the gun.'], ['hauler', 'Carries six, and your side can come back in at it. Feeds towers in Long Wave.'], ['slab', 'Slow armour with a cannon. Shoot it from behind or drop something on it.'], ['strutter', 'Walks on two legs, folds them and flies. In the air it can winch up another vehicle.'], ['skimmer', 'A hovercraft. Water, road and beach are all the same to it.'], ['dragonfly', 'Chain gun and rockets from above. Flak nests exist because of it.']];

export class UI {
  constructor(app, root) { this.app = app; this.root = root; this.card = el('section', { id: 'card', tabindex: '-1' }); put(root, this.card); addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.back && !root.hidden && !e.target.matches?.('input')) { e.stopImmediatePropagation(); this.app.audio.play('click', 0.5); this.back(); } }, true); }
  open(name, ...a) { this.stopLobby(); this.root.hidden = false; this.back = null; this.page = name; this.card.className = 'p-' + name; this[name](...a); this.card.scrollTop = 0; (this.app.input.typing && this.card.querySelector('[data-first]') || this.card).focus({ preventScroll: true }); }
  close() { this.stopLobby(); this.root.hidden = true; this.page = null; this.back = null; }
  stopLobby() { clearInterval(this.poll); this.lob?.stop(); this.lob = null; this.lobN = (this.lobN || 0) + 1; }
  btn(label, fn, cls = '', p = {}) { return el('button.btn' + cls, { type: 'button', ...p, onclick: (e) => { this.app.audio.wake(); this.app.audio.play('click', 0.6); fn(e); } }, label); }
  head(t, back, sub) { this.back = back; return el('header', {}, back ? this.btn('Back', back, '.quiet') : null, el('h2', {}, t), sub ? el('p', {}, sub) : null); }
  spine() { return el('div.spine', { 'aria-hidden': 'true' }, el('b', {}, 'Magenta Line'), el('span', {}, 'Luz 88.5 FM'), el('i')); }

  title() {
    const c = this.app.campaign.s, row = (n, t, sub, fn, first) => el('button.track', { type: 'button', 'data-first': first, onclick: () => { this.app.audio.wake(); this.app.audio.play('click', 0.6); fn(); } }, el('span.no', {}, n), el('b', {}, t), el('small', {}, sub));
    put(this.card, this.spine(), el('div.face', {}, el('div.logo', {}, el('h1', {}, el('span', {}, 'Magenta'), ' ', el('span.l2', {}, 'Line')), el('div.stripes', {}, el('i'), el('i'), el('i'), el('i'))),
      el('p.lede', {}, 'Squads, vehicles and radio towers on a coast that never quite gets dark.'),
      el('div.side-h', {}, el('b', {}, 'Side A'), el('span', {}, 'Your squad')), row('A1', 'Operations', c.done.length ? `${c.done.length} of ${MISSIONS.length} cleared` : `${MISSIONS.length} missions`, () => this.open('ops'), true),
      el('div.side-h', {}, el('b', {}, 'Side B'), el('span', {}, 'Two sides, bots included')), row('B1', 'Battle', 'You against bots', () => this.open('battle')), row('B2', 'Play online', 'With friends', () => this.open('online')),
      el('div.foot', {}, this.btn('How to play', () => this.open('help'), '.quiet'), this.btn('Settings', () => this.open('settings'), '.quiet'))));
  }

  /* ---------------- campaign ---------------- */
  ops() {
    const C = this.app.campaign, s = C.s, S = this.app.settings; this.sel = Math.min(this.sel ?? s.next, s.next); const m = MISSIONS[this.sel]; C.squad();
    put(this.card, this.head('Operations', () => this.open('title')), el('div.cols', {},
      el('ol.tracks', {}, MISSIONS.map((q, i) => { const open = i <= s.next; return el('li', {}, el('button.track' + (i === this.sel ? '.on' : '') + (s.done.includes(i) ? '.done' : ''), { type: 'button', disabled: !open, 'aria-pressed': String(i === this.sel), onclick: () => { this.app.audio.play('tick'); this.sel = i; this.ops(); } }, el('span.no', {}, `A${i + 1}`), el('b', {}, open ? q.name : 'Not recorded yet'), el('small', {}, s.done.includes(i) ? 'cleared' : q.time))); })),
      el('div.brief', {}, el('div.map', {}, el('img', { src: thumb('op:' + this.sel), alt: `Map of ${m.name}` })), el('h3', {}, m.name), el('p', {}, m.brief), el('ul', {}, m.goals.map((g) => el('li', {}, g))),
        this.seg('Difficulty', SKILLS.map((k) => k.name), S.opsSkill, (i) => { S.opsSkill = i; this.app.save(); this.ops(); }), this.btn('Start mission', () => this.app.playOps(this.sel), '.go', { 'data-first': true })),
      el('div.platoon', {}, el('h3', {}, 'Platoon'), el('p.small', {}, 'Pick four. The first one is you. Anyone who falls stays gone.'), el('div.men', {}, s.men.map((q) => { const at = s.pick.indexOf(q.name); return el('div.man' + (at >= 0 ? '.in' : ''), {}, el('button.who', { type: 'button', 'aria-pressed': String(at >= 0), onclick: () => { this.app.audio.play('tick'); C.toggle(q.name); this.ops(); } }, el('img', { src: kitPic(this.app.stage, q.kit, at >= 0 ? PINK : '#b9a9cf'), alt: '' }), el('b', {}, q.name), el('small', {}, `${RANKS[q.rank]}${q.kills ? `, ${q.kills} kills` : ''}`)), at === 0 ? el('span.you', {}, 'You') : at > 0 ? el('button.link', { type: 'button', onclick: () => { C.lead(q.name); this.ops(); } }, 'Lead') : null, el('select', { 'aria-label': `${q.name}'s kit`, onchange: (e) => { C.kit(q.name, e.target.value); this.ops(); } }, KIT_IDS.map((k) => el('option', { value: k, selected: q.kit === k }, KITS[k].name)))); })),
        s.lost.length ? el('div.shelf', {}, el('h3', {}, `Off the air: ${s.lost.length}`), el('div.tapes', {}, s.lost.slice(0, 24).map((q) => el('span.tape', { title: `${RANKS[q.rank]}, lost in ${MISSIONS[q.mission]?.name}` }, q.name)))) : null,
        s.takes ? el('button.link', { type: 'button', onclick: (e) => { if (e.target.dataset.sure) { C.fresh(); C.save(); this.sel = 0; this.ops(); } else { e.target.dataset.sure = 1; e.target.textContent = 'Press again to erase the platoon and start over'; } } }, 'Start the campaign over') : null)));
  }

  /* ---------------- battles ---------------- */
  battle(online) {
    const S = this.app.settings, b = S.battle, up = (k, v) => { b[k] = v; this.app.save(); this.app.audio.play('tick'); this.battle(online); }; const modes = Object.entries(MODES).filter(([k]) => k !== 'ops' || online); if (b.mode === 'ops' && !online) b.mode = 'signal';
    put(this.card, this.head(online ? 'Make a room' : 'Battle', () => this.open(online ? 'online' : 'title')), el('div.cols.two', {},
      el('div', {}, el('div.modes', { role: 'group', 'aria-label': 'Mode' }, modes.map(([k, m], i) => el('button.track' + (b.mode === k ? '.on' : ''), { type: 'button', 'aria-pressed': String(b.mode === k), onclick: () => up('mode', k) }, el('span.no', {}, `B${i + 1}`), el('b', {}, m.name), el('small.wrap', {}, m.blurb)))),
        el('div.kitrow', {}, el('h3', {}, 'Your kit'), this.kits())),
      el('div', {}, b.mode === 'ops' ? el('div.maps', {}, MISSIONS.map((m, i) => this.mapBtn('op:' + i, m.name, (b.mission || 0) === i, () => up('mission', i)))) : el('div.maps', {}, MAP_IDS.map((id) => this.mapBtn(id, MAP_NAMES?.[id] || buildMap(id).name, b.map === id, () => up('map', id)))),
        b.mode === 'ops' ? null : this.seg('Your side', ['Flamingo', 'Tide'], b.team, (i) => up('team', i)), b.mode === 'ops' ? null : this.seg('Players per side', ['2', '4', '6', '8'], [2, 4, 6, 8].indexOf(b.bots), (i) => up('bots', [2, 4, 6, 8][i])), b.mode === 'ops' ? null : this.seg('Squad size', ['1', '2', '3', '4'], b.squad - 1, (i) => up('squad', i + 1)), this.seg('Bots', SKILLS.map((k) => k.name), b.skill, (i) => up('skill', i)),
        this.btn(online ? 'Open the room' : 'Start battle', () => (online ? this.app.host(b) : this.app.playBattle(b)), '.go', { 'data-first': true }))));
  }
  mapBtn(id, name, on, fn) { return el('button.mapb' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!on), onclick: fn }, el('img', { src: thumb(id), alt: '' }), el('span', {}, name)); }
  kits() { const S = this.app.settings; return el('div.kits', {}, KIT_IDS.map((k) => el('button.kit' + (S.kit === k ? '.on' : ''), { type: 'button', 'aria-pressed': String(S.kit === k), title: KITS[k].blurb, onclick: (e) => { S.gun = S.kit === k ? 1 - S.gun : 0; S.kit = k; this.app.save(); this.app.audio.play('tick'); e.currentTarget.parentNode.replaceWith(this.kits()); } }, el('img', { src: kitPic(this.app.stage, k, PINK), alt: '' }), el('b', {}, KITS[k].name), el('small', {}, WEAPONS[KITS[k].guns[S.kit === k ? S.gun : 0]].name))), el('p.blurb', {}, `${KITS[S.kit].blurb} Press the kit again for its other gun.`)); }
  seg(label, opts, val, fn) { return el('div.seg', { role: 'group', 'aria-label': label }, el('span', {}, label), el('div', {}, opts.map((o, i) => el('button' + (i === val ? '.on' : ''), { type: 'button', 'aria-pressed': String(i === val), onclick: () => { this.app.audio.play('tick'); fn(i); } }, o)))); }

  /* ---------------- online ---------------- */
  online(msg) {
    const A = this.app, S = A.settings, my = this.lobN, box = el('div.rooms', { 'aria-live': 'polite' }, el('p', {}, 'Looking for rooms…')), code = el('input', { id: 'code', type: 'text', maxlength: '4', autocomplete: 'off', autocapitalize: 'characters', placeholder: 'ABCD' }), name = el('input', { id: 'name', type: 'text', maxlength: '14', value: S.name, autocomplete: 'nickname', oninput: () => { S.name = cleanName(name.value, ''); A.save(); } }), note = el('p.err', { role: 'alert' }, msg || ''), acts = el('div.row');
    const join = (c) => { c = String(c || code.value).trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { note.textContent = 'Room codes are four letters.'; return; } A.join(c); };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    put(this.card, this.head('Play online', () => this.open('title')), note, el('div.cols.two', {}, el('div', {}, el('label', { for: 'name' }, 'Your name'), name, el('label', { for: 'code' }, 'Join with a code'), el('div.row', {}, code, this.btn('Join', () => join())), acts), el('div', {}, el('h3', {}, 'Open rooms'), box)));
    const list = (rooms) => { if (my !== this.lobN) return; put(box, rooms.length ? rooms.map((r) => el('button.track', { type: 'button', onclick: () => join(r.code) }, el('span.no', {}, r.code.toUpperCase()), el('b', {}, MODES[r.mode]?.name || 'Battle'), el('small', {}, `${r.mode === 'ops' ? MISSIONS[r.mission]?.name : MAP_NAMES?.[r.map] || ''}, ${r.players} of ${r.max}`))) : el('p', {}, 'Nobody has a room open right now. Make one and send the code to a friend.')); };
    const ready = (quick) => put(acts, this.btn('Make a room', () => this.open('battle', true), '.go'), quick ? this.btn('Quick match', () => A.quick()) : null);
    (async () => {
      const base = A.serverBase(); let rooms = await serverRooms(base); if (my !== this.lobN) return; if (rooms) { A.net = 'server'; ready(true); list(rooms); this.poll = setInterval(async () => { const r = await serverRooms(base); if (r) list(r); }, 3000); return; }
      if (globalThis.claude?.use) { put(box, el('p', {}, 'Tuning in. The first time can take a minute.')); const cap = await sharedRooms(); if (my !== this.lobN) return; if (cap) { A.net = 'shared'; ready(false); const l = await lobby(list); if (my !== this.lobN) l?.stop(); else this.lob = l; return; } }
      A.net = null; const addr = el('input', { id: 'addr', type: 'text', placeholder: 'https://your-server.example', value: S.server || '' }); put(box, el('p', {}, 'There is no server behind this copy of the game. Run one with '), el('code', {}, 'npm install && npm start'), el('p', {}, 'and open the address it prints, or connect to one that is already running:'), el('label', { for: 'addr' }, 'Server address'), el('div.row', {}, addr, this.btn('Connect', () => { try { S.server = addr.value.trim() ? new URL(addr.value.trim()).href : ''; } catch { note.textContent = 'That does not look like an address. It should start with http:// or https://'; return; } A.save(); this.open('online'); })));
    })();
  }

  /* ---------------- the rest ---------------- */
  settings(from) {
    const A = this.app, S = A.settings, again = () => this.settings(from), slide = (k, label) => el('div.seg', {}, el('label', { for: 'r-' + k }, label), el('input', { id: 'r-' + k, type: 'range', min: '0', max: '1', step: '0.05', value: String(S[k]), oninput: (e) => { S[k] = +e.target.value; A.audio.levels(); A.save(); }, onchange: () => A.audio.play('good', 0.5) }));
    const yes = (k, label) => this.seg(label, ['Off', 'On'], S[k] ? 1 : 0, (i) => { S[k] = !!i; A.save(); A.apply(); again(); }), L = Object.keys(LANGS);
    put(this.card, this.head('Settings', from || (() => this.open('title'))), el('div.set', {}, slide('music', 'Music'), slide('sfx', 'Sound effects'), this.seg('Mouse', ['Modern', 'Classic'], S.scheme === 'classic' ? 1 : 0, (i) => { S.scheme = i ? 'classic' : 'modern'; A.save(); again(); }), el('p.small', {}, S.scheme === 'classic' ? 'Left mouse walks to the pointer, right mouse fires, both together throw a grenade.' : 'W A S D moves, left mouse fires, right mouse throws.'),
      this.seg('Squad radio', L.map((k) => LANGS[k]), L.indexOf(S.lang), (i) => { S.lang = L[i]; A.save(); again(); }), el('p.small', {}, 'Your squad calls out in this language with the English underneath.'), yes('speak', 'Read radio lines aloud'), this.seg('Picture', ['Chunky', 'Fine', 'Sharp'], S.pixel, (i) => { S.pixel = i; A.save(); A.apply(); again(); }), yes('shake', 'Camera shake'), yes('scan', 'Scan lines'), el('button.link', { type: 'button', onclick: () => { S.tips = 0; A.save(); A.audio.play('good', 0.5); } }, 'Show the first-match hints again')));
  }
  help(from) {
    const K = (k, t) => el('tr', {}, el('th', { scope: 'row' }, k.split(' ').map((x) => el('kbd', {}, x.replace('_', ' ')))), el('td', {}, t)), touch = this.app.input.touch || this.app.input.touching;
    put(this.card, this.head('How to play', from || (() => this.open('title'))), el('div.cols.two', {}, el('div', {}, el('p', {}, 'You lead a small squad. They follow, take cover and shoot for themselves. If you fall, the next trooper takes over, and when the whole squad is gone you pick a kit and come back in.'), touch ? el('p', {}, 'Drag on the left half of the screen to move and on the right half to aim. Push the right stick further to fire. Buttons for grenades, your gadget and vehicles sit above it, and the kit bag holds everything else.') : el('table.keys', {}, el('tbody', {}, K('W A S D', 'Move'), K('Left_mouse', 'Fire'), K('Right_mouse', 'Grenade, rocket or vehicle second weapon'), K('Shift', 'Sprint'), K('Space', 'Gadget, jet boots, or fold a Strutter'), K('E', 'Get in, get out, plant or pull a tape'), K('C', 'Change seat'), K('R', 'Reload'), K('Q', 'Squad: hold here or follow me'), K('F', 'Squad: attack where I point'), K('X', 'Take over the next trooper'), K('B', 'Build cover with scrap'), K('V', 'Spend tokens on call-ins'), K('T', 'Order units, in Long Wave'), K('L', 'Change kit for the next drop'), K('M', 'Map'), K('Tab', 'Scores'), K('Enter', 'Chat, online'))), el('p.small', {}, 'A gamepad works too: sticks to move and aim, triggers to fire and throw.')),
      el('div', {}, el('h3', {}, 'Rides'), VEH.map(([k, t]) => el('div.ride', {}, el('img', { src: ridePic(this.app.stage, k, AQUA), alt: '' }), el('div', {}, el('b', {}, VEHICLES[k].name), el('p', {}, t)))), el('h3', {}, 'Things to know'), el('ul', {}, el('li', {}, 'Low cover works: stand behind sandbags or in a crater and most shots miss.'), el('li', {}, 'Almost everything breaks. Explosions dig craters, and rock faces can be opened with enough of them.'), el('li', {}, `Scrap builds ${Object.values(BUILDS).map((b) => b.name.toLowerCase()).join(', ')}.`), el('li', {}, 'Party crates fall mid-match. What is inside is loud and works once or twice.')))));
  }
  pause() {
    const A = this.app, net = A.session?.kind !== 'local', ops = A.view.opts?.mode === 'ops', back = () => A.resume(); this.back = back;
    put(this.card, el('header', {}, el('h2', {}, net ? 'Menu' : 'Paused')), A.session?.code ? el('p', {}, 'Room code ', el('b.code', {}, A.session.code.toUpperCase()), A.net === 'server' ? this.btn('Copy link', (e) => { const u = new URL(location.href); u.hash = 'room=' + A.session.code; navigator.clipboard?.writeText(u.href).then(() => { e.target.textContent = 'Link copied'; }, () => { e.target.textContent = u.href; }); }, '.quiet') : null) : null, el('div.stack', {}, this.btn(net ? 'Back to the match' : 'Resume', back, '.go', { 'data-first': true }), this.btn('How to play', () => this.open('help', () => this.open('pause'))), this.btn('Settings', () => this.open('settings', () => this.open('pause'))), net && !ops ? this.btn('Switch sides', () => { A.send({ t: 'team' }); back(); }) : null, this.btn(ops && !net ? 'Leave the mission' : 'Leave the match', () => A.quit())), ops && !net ? el('p.small', {}, 'Troopers you have already lost stay lost if you leave.') : null);
  }
  results(o, extra) {
    const A = this.app, v = A.view, ops = v.opts.mode === 'ops', won = o.winner === v.team, draw = o.winner < 0, net = A.session?.kind, me = o.pl.find((p) => p[0] === v.you), runs = net !== 'net' && !(net === 'shared' && !A.session.hosting); this.back = null;
    const side = (t) => { const L = o.pl.filter((p) => p[2] === t).sort((a, b) => b[5] - a[5]); return el('table.t' + t, {}, el('caption', {}, t ? 'Cyan Tide' : 'Flamingo Brigade'), el('thead', {}, el('tr', {}, ['Name', 'Score', 'Kills', 'Lost'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, L.map((p) => el('tr' + (p[0] === v.you ? '.me' : ''), {}, el('td', {}, p[1]), el('td', {}, p[5]), el('td', {}, p[6]), el('td', {}, p[7]))))); };
    put(this.card, el('header', {}, el('h2.' + (won ? 'won' : 'lost'), {}, draw ? 'Nobody wins' : won ? (ops ? 'Mission cleared' : 'You won') : ops ? 'Mission failed' : 'You lost'), el('p', {}, o.reason)), extra?.quote ? el('blockquote', {}, extra.quote, el('cite', {}, 'Luz, 88.5 FM')) : null,
      ops ? el('div.after', {}, me ? el('p', {}, `${me[6]} kills in ${mmss((v.meta?.tick || 0) / 30)}.`) : null, extra?.lost.length ? el('div', {}, el('h3', {}, 'Did not come back'), el('div.tapes', {}, extra.lost.map((m) => el('span.tape', {}, m.name)))) : won ? el('p', {}, 'Everyone came back.') : null, extra?.up.length ? el('div', {}, el('h3', {}, 'Promoted'), el('ul', {}, extra.up.map((m) => el('li', {}, `${m.name}, now ${RANKS[m.rank]}`)))) : null, extra?.joined.length ? el('p', {}, `New in the platoon: ${extra.joined.join(', ')}.`) : null) : el('div.tables', {}, side(0), side(1)),
      el('div.row', {}, runs ? this.btn(ops ? (won ? 'Next mission' : 'Try again') : 'Next battle', () => A.next(), '.go', { 'data-first': true }) : el('p', {}, 'The next one starts in a few seconds.'), this.btn('Leave', () => A.quit())));
  }
  wait(t) { this.back = () => this.app.quit(); put(this.card, el('header', {}, el('h2', {}, t)), el('div.row', {}, this.btn('Cancel', () => this.app.quit()))); }
}
