import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
process.env.PORT = '0'; process.env.QUIET = '1';
const { server, rooms, close } = await import('../server.mjs'); if (!server.listening) await once(server, 'listening');
const { unpack } = await import('../public/js/shared/protocol.js');
const port = server.address().port, base = `http://localhost:${port}`;

function client() {
  const ws = new WebSocket(`ws://localhost:${port}/play`), c = { ws, msgs: [], packs: 0, me: null, say: (m) => ws.send(JSON.stringify(m)) }; ws.binaryType = 'arraybuffer';
  ws.on('message', (d, bin) => { if (bin) { const p = unpack(new Uint8Array(d)); c.packs++; c.snap = p.snap; c.me = p.json.me; c.wake?.(); } else { c.msgs.push(JSON.parse(d)); c.wake?.(); } });
  c.until = async (f, ms = 5000) => { const t = Date.now(); for (;;) { const v = f(c); if (v) return v; if (Date.now() - t > ms) throw new Error('timed out waiting for ' + f); await new Promise((r) => { c.wake = r; setTimeout(r, 100); }); } }; c.get = (t) => c.until((q) => q.msgs.find((m) => m.t === t)); return c;
}
test.after(close);

test('serves the game and nothing outside it', async () => {
  const page = await fetch(base + '/'); assert.equal(page.status, 200); assert.match(await page.text(), /Magenta Line/); assert.equal((await fetch(base + '/js/client/main.js')).headers.get('content-type'), 'text/javascript; charset=utf-8');
  for (const p of ['/../server.mjs', '/..%2fserver.mjs', '/%2e%2e/package.json', '/js/', '/nope']) assert.equal((await fetch(base + p)).status, 404, p);
});

test('two people play in one room', async () => {
  const a = client(), b = client(); await Promise.all([once(a.ws, 'open'), once(b.ws, 'open')]); a.say({ t: 'create', opts: { mode: 'signal', map: 'keys', bots: 3, squad: 2 }, pub: true, info: { name: 'Ana', kit: 'heavy' } });
  const { code } = await a.get('room'); assert.match(code, /^[A-Z]{4}$/); const sa = await a.get('start'); assert.equal((await (await fetch(base + '/rooms')).json())[0].code, code);
  b.say({ t: 'join', code: code.toLowerCase(), info: { name: 'Beto', kit: 'drifter' } }); const sb = await b.get('start'); assert.notEqual(sa.you, sb.you); assert.notEqual(sa.team, sb.team, 'the second player balances the sides');
  await b.until((c) => c.me?.x !== undefined); const x0 = b.me.x; let q = 0; const t = setInterval(() => b.say({ t: 'i', a: [++q, 1, 0, 120, 60, 0] }), 33); await b.until((c) => c.me?.k > 12 && Math.abs(c.me.x - x0) > 1); clearInterval(t);
  await a.until((c) => c.snap.s.some((s) => s.pid === sb.you)); b.say({ t: 'chat', m: 'hola <b>' }); assert.equal((await a.until((c) => c.msgs.find((m) => m.t === 'chat' && m.from === 'Beto'))).m, 'hola <b>');
  b.ws.close(); await new Promise((r) => setTimeout(r, 200)); assert.equal(rooms.get(code).members.size, 1); a.ws.close();
});

test('bad codes and noise get a polite answer or none', async () => {
  const c = client(); await once(c.ws, 'open'); c.ws.send('not json'); c.ws.send(JSON.stringify([1])); c.ws.send(Buffer.from([1, 2, 3])); c.say({ t: 'join', code: 'ZZZZ' }); assert.match((await c.get('err')).m, /No room/); c.say({ t: 'ping', n: 4 }); assert.equal((await c.get('pong')).n, 4); c.ws.close();
});

test('campaign rooms hold four', async () => {
  const cs = Array.from({ length: 5 }, client); await Promise.all(cs.map((c) => once(c.ws, 'open'))); cs[0].say({ t: 'create', opts: { mode: 'ops', mission: 1 }, info: { name: 'One', roster: [{ name: 'Ada', kit: 'patch', rank: 2 }] } }); const { code } = await cs[0].get('room'); for (const c of cs.slice(1, 4)) { c.say({ t: 'join', code, info: {} }); await c.get('start'); } cs[4].say({ t: 'join', code, info: {} }); assert.match((await cs[4].get('err')).m, /full/); for (const c of cs) c.ws.close();
});
