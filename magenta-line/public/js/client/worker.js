import { HostLoop } from './hostloop.js';
const loop = new HostLoop((m) => postMessage(m, m.b ? [m.b.buffer] : []));
onmessage = (e) => loop.on(e.data);
