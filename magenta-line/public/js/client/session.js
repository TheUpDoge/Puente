// Three ways to be in a match, one interface: send(message), leave(), and callbacks for what comes back.
//   Local   you and the bots, in this browser
//   Net     a room on a Magenta Line server, over WebSocket
//   Shared  a room inside a published Claude page: one player's browser runs the match for everyone
import { HostLoop } from './hostloop.js';
import { pack } from '../shared/protocol.js';
import { MAP_IDS } from '../shared/maps.js';

/** The match runner: a worker if the page allows one, otherwise this thread. */
function runner(out) {
  let w = null, loop = null; const q = [];
  const fallback = () => { if (loop) return; w?.terminate(); w = null; loop = new HostLoop(out); for (const m of q) loop.on(m); };
  try { w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onerror = (e) => { e.preventDefault?.(); if (!heard) fallback(); else console.error(e.message); }; } catch { fallback(); }
  let heard = false; if (w) w.onmessage = (e) => { heard = true; q.length = 0; out(e.data); };
  return { post(m) { if (loop) loop.on(m); else { if (!heard) q.push(m); w.postMessage(m); } }, stop() { if (loop) loop.stop(); else w.terminate(); }, get worker() { return !loop; } };
}

export class Local {
  constructor(opts, info, cb) {
    this.kind = 'local'; this.info = info; this.cb = cb; this.opts = opts;
    this.run = runner((o) => { if (o.b) cb.packet(o.b); else if (o.m) cb.message(o.m); }); this.begin(opts);
  }
  begin(opts) { this.opts = opts; this.run.post({ a: 'new', opts: { ...opts, snapEvery: 1 }, warm: opts.warm }); this.run.post({ a: 'join', c: 1, info: this.info }); }
  send(m) { this.run.post({ a: 'msg', c: 1, m }); }
  pause(on) { this.run.post({ a: 'pause', on }); }
  leave() { this.run.stop(); }
}

export class Net {
  constructor(url, hello, cb) {
    this.kind = 'net'; this.cb = cb; this.ping = 0; const ws = (this.ws = new WebSocket(url)); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { this.open = true; ws.send(JSON.stringify(hello)); this.pinger = setInterval(() => this.raw({ t: 'ping', n: Math.round(performance.now()) }), 2000); };
    ws.onmessage = (e) => { if (typeof e.data !== 'string') return cb.packet(new Uint8Array(e.data)); const m = JSON.parse(e.data); if (m.t === 'pong') this.ping = Math.round(performance.now() - m.n); else if (m.t === 'room') { this.code = m.code; cb.room?.(m); } else if (m.t === 'err') { cb.error(m.m); this.leave(); } else cb.message(m); };
    ws.onclose = () => { clearInterval(this.pinger); if (!this.left) { this.left = true; cb.error(this.open ? 'The connection to the server dropped.' : 'No answer from that server.'); } };
  }
  raw(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  send(m) { this.raw(m); }
  pause() {}
  leave() { this.left = true; clearInterval(this.pinger); try { this.raw({ t: 'leave' }); this.ws.close(); } catch { /* already closed */ } }
}
/** Ask a server which open rooms it has. Resolves to null when there is no server there. */
export async function serverRooms(base) { try { const r = await fetch(new URL('rooms', base), { cache: 'no-store', signal: AbortSignal.timeout(2500) }); if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return null; const l = await r.json(); return Array.isArray(l) ? l : null; } catch { return null; } }
export const wsUrl = (base) => { const u = new URL('play', base); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; return u.href; };

/* ---- rooms inside a published page ---- */
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const PART = 3500, ENC = new TextEncoder();
const code = () => Array.from({ length: 4 }, () => 'bcdfghjklmnpqrstvwxz'[(Math.random() * 20) | 0]).join('');

let roomCap; // undefined = not asked yet, null = this page has no rooms
export function sharedRooms() { if (roomCap === undefined) roomCap = globalThis.claude?.use ? Promise.resolve(globalThis.claude.use('room')).catch(() => null) : null; return roomCap; }

/** The lobby: everyone on the page announces the room they are hosting through presence. */
export async function lobby(onRooms) {
  const cap = await sharedRooms(); if (!cap) return null; const room = await cap.join('lobby');
  const read = () => { const out = []; for (const p of peersOf(room)) { const h = p.state?.host; if (h && typeof h.code === 'string' && /^[a-z]{4}$/.test(h.code)) out.push({ code: h.code, mode: String(h.mode), map: String(h.map), mission: +h.mission || 0, players: Math.min(99, +h.players || 1), max: +h.max || 8, by: String(h.by || '').slice(0, 14) }); } onRooms(out); };
  room.onPeers(read); read(); return { announce(h) { room.presence({ host: h }); }, stop() { room.leave?.(); } };
}
function peersOf(room) { const p = typeof room.peers === 'function' ? room.peers() : room.peers; return Array.isArray(p) ? p.map((q) => ({ id: q.id ?? q.peer ?? q.peerId, me: q.me ?? q.self ?? q.isSelf, state: q.presence ?? q.state ?? q.data })) : p ? [...(p instanceof Map ? p.entries() : Object.entries(p))].map(([id, q]) => ({ id, me: q?.me, state: q?.presence ?? q?.state ?? q })) : []; }

export class Shared {
  /** hosting: opts to run a new room; otherwise a code to join. */
  constructor({ opts, join, info, max = 8 }, cb) { this.kind = 'shared'; this.cb = cb; this.info = info; this.max = max; this.hosting = !!opts; this.code = join || code(); this.key = Math.random().toString(36).slice(2, 10); this.n = 0; this.inputs = []; this.cmds = []; this.cmdN = 0; this.parts = new Map(); this.members = new Map(); this.ping = 0; this.go(opts).catch((e) => cb.error(e?.message ? 'Could not open the room: ' + e.message : 'Could not open the room.')); }
  async go(opts) {
    const cap = await sharedRooms(); if (this.left) return; if (!cap) return this.cb.error('Rooms are not available on this page.');
    this.room = await cap.join('m-' + this.code); if (this.left) return this.room.leave?.(); this.cb.room?.({ code: this.code.toUpperCase(), pub: true });
    if (this.hosting) {
      this.run = runner((o) => this.fromHost(o)); this.begin(opts); this.room.onPeers(() => this.readPeers()); this.readPeers(); this.lob = await lobby(() => {}); this.announce(); this.tick = setInterval(() => { this.readPeers(); this.announce(); }, 1000);
    } else { this.room.on('h', (e) => this.part(e?.data ?? e?.payload ?? e)); this.tick = setInterval(() => this.tell(), 60); this.t0 = performance.now(); this.tell(); }
  }
  /* host side */
  begin(opts) { this.opts = opts; this.run.post({ a: 'new', opts: { ...opts, snapEvery: 3 }, room: true }); this.run.post({ a: 'join', c: 'me', info: this.info }); for (const [k, m] of this.members) this.run.post({ a: 'join', c: k, info: m.info }); }
  announce() { this.lob?.announce({ code: this.code, mode: this.opts.mode, map: this.opts.map, mission: this.opts.mission || 0, players: 1 + this.members.size, max: this.max, by: this.info.name }); }
  readPeers() {
    const now = performance.now(), here = new Set();
    for (const p of peersOf(this.room)) {
      const s = p.state; if (!s || typeof s !== 'object' || typeof s.key !== 'string' || s.key === this.key) continue; const k = s.key.slice(0, 12); here.add(k); let m = this.members.get(k);
      if (!m) { if (this.members.size >= this.max - 1) { this.emit(k, { t: 'err', m: 'That room is full' }); continue; } m = { info: s.info || {}, cmd: 0, seq: 0 }; this.members.set(k, m); this.run.post({ a: 'join', c: k, info: m.info, say: `${String(m.info.name || 'Trooper').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14)} tuned in` }); this.announce(); }
      m.seen = now; if (Array.isArray(s.i)) for (const a of s.i.slice(-8)) if (Array.isArray(a) && a[0] > m.seq) { m.seq = a[0]; this.run.post({ a: 'msg', c: k, m: { t: 'i', a } }); }
      if (Array.isArray(s.c)) for (const c of s.c.slice(-12)) if (Array.isArray(c) && c[0] > m.cmd) { m.cmd = c[0]; this.run.post({ a: 'msg', c: k, m: c[1] }); }
    }
    for (const [k, m] of this.members) if (!here.has(k) && now - m.seen > 4000) { this.members.delete(k); this.run.post({ a: 'leave', c: k }); this.announce(); }
  }
  fromHost(o) {
    if (o.done) return;
    if (o.all) { const bytes = pack(o.all, o.snap); this.cb.packet(bytes); if (this.members.size) this.emit(0, b64(bytes)); }
    else if (o.m) { if (o.c === 'me') this.cb.message(o.m); else if (o.m.t === 'chat' || o.m.t === 'over') { if (this.lastAll !== JSON.stringify(o.m)) { this.lastAll = JSON.stringify(o.m); this.emit(0, o.m); } } else this.emit(o.c, o.m); }
  }
  /** Messages are cut into parts small enough for the channel. String = binary packet, object = JSON. */
  emit(to, m) {
    if (!to && m.t === 'over') for (const d of [900, 2500]) setTimeout(() => !this.left && this.push(0, m), d); this.push(to, m);
  }
  push(to, m) { const id = ++this.n, bin = typeof m === 'string', s = bin ? m : JSON.stringify(m), size = bin ? PART : Math.max(400, Math.floor(PART * s.length / Math.max(s.length, ENC.encode(JSON.stringify(s)).length))), k = Math.ceil(s.length / size); for (let i = 0; i < k; i++) Promise.resolve(this.room.emit('h', { to, id, i, k, b: bin ? 1 : 0, d: s.slice(i * size, (i + 1) * size) })).catch(() => {}); }
  /* guest side */
  part(p) {
    if (!p || typeof p.d !== 'string' || (p.to && p.to !== this.key)) return; this.heard = performance.now(); let s = p.d;
    if (p.k > 1) { let q = this.parts.get(p.id); if (!q) { q = { n: 0, d: [] }; this.parts.set(p.id, q); if (this.parts.size > 12) this.parts.delete(this.parts.keys().next().value); } if (q.d[p.i] === undefined) { q.d[p.i] = p.d; q.n++; } if (q.n < p.k) return; this.parts.delete(p.id); s = q.d.join(''); }
    try { if (p.b) { if (this.started) this.cb.packet(unb64(s)); } else { const m = JSON.parse(s); if (m.t === 'start') this.started = true; if (m.t === 'err') { this.cb.error(m.m); this.leave(); } else this.cb.message(m); } } catch (e) { console.warn('bad packet', e); }
  }
  tell() {
    const now = performance.now(); if (now - (this.heard || this.t0) > 9000) { this.cb.error(this.heard ? 'The host left, so the match ended.' : 'No room is answering to that code.'); this.leave(); return; }
    if (!this.started && now - this.t0 > 3500) { this.t0 = now; this.key = Math.random().toString(36).slice(2, 10); this.cmdN = 0; this.cmds = []; } // the first hello got lost: try again as a fresh face
    this.room.presence({ key: this.key, info: this.info, i: this.inputs, c: this.cmds });
  }
  send(m) {
    if (this.hosting) return this.run?.post({ a: 'msg', c: 'me', m });
    if (m.t === 'i') { this.inputs.push(m.a); if (this.inputs.length > 5) this.inputs.shift(); } else { this.cmds.push([++this.cmdN, m]); if (this.cmds.length > 8) this.cmds.shift(); if (this.room) this.tell(); }
  }
  pause() {}
  leave() { this.left = true; clearInterval(this.tick); this.lob?.stop(); this.run?.stop(); try { this.room?.presence?.(null); this.room?.leave?.(); } catch { /* gone already */ } }
}
/** What to play after a battle ends, when this browser runs the match. */
export function nextOpts(o, won) { return o.mode === 'ops' ? { ...o, mission: won ? o.mission + 1 : o.mission } : { ...o, map: MAP_IDS[(MAP_IDS.indexOf(o.map) + 1) % MAP_IDS.length] }; }
