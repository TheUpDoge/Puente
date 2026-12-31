// The campaign's memory: a platoon of named troopers, what they have done, and the ones who did not come back.
import { KIT_IDS, CALLSIGNS, RANKS } from '../shared/defs.js';
import { MISSIONS } from '../shared/maps.js';

const pick = (a) => a[(Math.random() * a.length) | 0];
export class Campaign {
  constructor(store) { this.store = store; const s = store.get('campaign'); this.s = s && Array.isArray(s.men) ? s : this.fresh(); this.top(4); }
  fresh() { const s = { men: [], lost: [], next: 0, done: [], pick: [], takes: 0 }; this.s = s; for (const k of ['vanguard', 'patch', 'breaker', 'heavy', 'vanguard', 'longshot', 'wrench', 'drifter', 'vanguard', 'breaker']) this.recruit(k); s.pick = s.men.slice(0, 4).map((m) => m.name); return s; }
  save() { this.store.set('campaign', this.s); }
  recruit(kit) { const used = new Set([...this.s.men, ...this.s.lost].map((m) => m.name)); let name = pick(CALLSIGNS.filter((n) => !used.has(n)).concat(used.size > 60 ? CALLSIGNS.map((n) => n + ' II') : [])); if (used.has(name)) name += ' ' + (this.s.lost.length + 2); this.s.men.push({ name, kit: kit || pick(KIT_IDS), rank: 0, kills: 0, tours: 0 }); return name; }
  top(n) { while (this.s.men.length < n) this.recruit(); this.squad(); this.save(); }
  /** The four going out, leader first. Anyone lost is replaced by whoever has the most tours. */
  squad() { const s = this.s; s.pick = s.pick.filter((n) => s.men.some((m) => m.name === n)).slice(0, 4); for (const m of [...s.men].sort((a, b) => b.rank - a.rank)) if (s.pick.length < 4 && !s.pick.includes(m.name)) s.pick.push(m.name); return s.pick.map((n) => s.men.find((m) => m.name === n)); }
  toggle(name) { const s = this.s, i = s.pick.indexOf(name); if (i >= 0) s.pick.splice(i, 1); else { if (s.pick.length >= 4) s.pick.pop(); s.pick.push(name); } if (!s.pick.length) this.squad(); this.save(); }
  lead(name) { const s = this.s; s.pick = [name, ...s.pick.filter((n) => n !== name)].slice(0, 4); this.save(); }
  kit(name, kit) { const m = this.s.men.find((q) => q.name === name); if (m) { m.kit = kit; this.save(); } }
  /** Close the book on a mission. alive = troopers still standing. Returns what changed, for the results page. */
  settle(mission, went, alive, won) {
    const s = this.s, out = { lost: [], up: [], joined: [] }; s.takes++; const names = new Set(alive.map((a) => a.name));
    for (const n of went) { const m = s.men.find((q) => q.name === n); if (!m) continue; const a = alive.find((q) => q.name === n); if (!a) { s.men.splice(s.men.indexOf(m), 1); const L = { name: m.name, rank: m.rank, kills: m.kills, mission }; s.lost.unshift(L); out.lost.push(L); continue; } m.kills += a.kills || 0; m.tours++; if (won && m.rank < RANKS.length - 1) { m.rank++; out.up.push(m); } }
    if (won) { for (const a of alive) if (!went.includes(a.name) && s.men.length < 16 && names.has(a.name) && !s.men.some((m) => m.name === a.name)) { s.men.push({ name: a.name, kit: a.kit, rank: 1, kills: a.kills || 0, tours: 1 }); out.joined.push(a.name); } for (let i = 0; i < 3 && s.men.length < 12; i++) out.joined.push(this.recruit()); if (!s.done.includes(mission)) s.done.push(mission); s.next = Math.min(MISSIONS.length - 1, Math.max(s.next, mission + 1)); }
    s.lost.length = Math.min(s.lost.length, 60); this.top(4); return out;
  }
}
