// Paints a map from above, one pixel per cell. Used for the minimap and the map picker.
import { G, S } from '../shared/map.js';
const GR = { beach: '#5f9e6b', city: '#4d3a7a', desert: '#d98a4e', snow: '#dfe0f7', pier: '#8a4f9a' }, SA = { beach: '#eebb85', city: '#6a4d8f', desert: '#e59a58', snow: '#cdd2f2', pier: '#b86a9a' };
const FLAT = { [G.ROAD]: '#4a3a66', [G.CONCRETE]: '#6a5590', [G.DIRT]: '#a8745f', [G.SHALLOW]: '#3aa9cf', [G.DEEP]: '#22509e', [G.BRIDGE]: '#a06a52', [G.SNOW]: '#e6e4fa', [G.ICE]: '#9fcdf0', [G.FLOOR]: '#c58ac2', [G.BOARDS]: '#8f5868', [G.ROCK]: '#7a4a5a' };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function mapImage(map, c = document.createElement('canvas')) {
  c.width = map.w; c.height = map.h; const g = c.getContext('2d'), im = g.createImageData(map.w, map.h), pal = {}; for (const k in FLAT) pal[k] = rgb(FLAT[k]); pal[G.GRASS] = rgb(GR[map.theme]); pal[G.SAND] = rgb(SA[map.theme]);
  for (let i = 0; i < map.w * map.h; i++) {
    let [r, q, b] = pal[map.ground[i]] || [80, 60, 110]; const s = map.solid[i]; if (map.mesa[i]) [r, q, b] = map.theme === 'snow' ? [178, 180, 214] : map.theme === 'desert' ? [168, 72, 60] : [120, 90, 120]; else if (s === S.FULL) [r, q, b] = [38, 22, 66]; else if (s === S.LOW) { r *= 0.6; q *= 0.6; b *= 0.7; } else if (s === S.TREE) { r *= 0.55; q *= 0.75; b *= 0.65; } if (map.crater[i]) { r *= 0.75; q *= 0.75; b *= 0.8; }
    im.data[i * 4] = r; im.data[i * 4 + 1] = q; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); for (const B of map.buildings) { g.fillStyle = 'rgba(255,214,240,.34)'; g.fillRect(B.x, B.y, B.w, B.h); } return c;
}
