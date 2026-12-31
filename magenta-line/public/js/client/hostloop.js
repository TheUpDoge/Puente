// Keeps a match ticking at 30 Hz and passes messages in and out. Runs in a worker when it can,
// so a match you host keeps going while your tab is in the background.
import { Host } from '../shared/host.js';
import { selfState } from '../shared/protocol.js';
import { TICK } from '../shared/defs.js';

export class HostLoop {
  constructor(out) { this.out = out; this.pids = new Map(); this.paused = false; this.next = 0; this.timer = setInterval(() => this.run(), 8); }
  on(m) {
    if (m.a === 'new') { this.host = new Host(m.opts); for (let i = 0; i < (m.warm || 0); i++) this.host.step(); this.host.queue.length = 0; this.room = m.room; this.pids.clear(); this.next = performance.now(); this.said = false; if (m.room) this.host.onPacket = (snap, ev) => { const me = {}; for (const [id, c] of this.host.clients) me[id] = selfState(this.host.world, c.p); this.out({ all: { me, ev }, snap }); }; }
    else if (!this.host) return;
    else if (m.a === 'join') { if (this.pids.has(m.c)) this.host.leave(this.pids.get(m.c)); const pid = this.host.join({ send: (d) => this.out(d instanceof Uint8Array ? { c: m.c, b: d } : { c: m.c, m: d }) }, m.info); this.pids.set(m.c, pid); if (m.say) this.host.all({ t: 'chat', from: '', team: -1, m: m.say }); }
    else if (m.a === 'leave') { const p = this.pids.get(m.c); if (p !== undefined) { this.pids.delete(m.c); this.host.leave(p); } }
    else if (m.a === 'msg') { const p = this.pids.get(m.c); if (p !== undefined) this.host.message(p, m.m); }
    else if (m.a === 'pause') { this.paused = m.on; this.next = performance.now(); }
    else if (m.a === 'stop') this.stop();
  }
  run() {
    if (!this.host || this.paused) return; const now = performance.now(); if (now - this.next > 400) this.next = now;
    while (this.next <= now) { this.next += 1000 / TICK; this.host.step(); }
    if (this.host.doneT > 0 && !this.said) { this.said = true; this.out({ done: this.host.over }); }
  }
  stop() { clearInterval(this.timer); this.host = null; }
}
