/** Tiny element builder. Strings become text nodes, never HTML, so player names are always safe. */
export function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), n = document.createElement(name || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style') n.style.cssText = v; else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false)); return n;
}
export const put = (n, ...kids) => { n.replaceChildren(...kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false)); return n; };
/** Change text only when it is different, which keeps the browser from re-laying out the HUD. */
export const text = (n, s) => { s = String(s); if (n._t !== s) { n._t = s; n.textContent = s; } };
export const show = (n, on) => { on = !!on; if (n._s !== on) { n._s = on; n.hidden = !on; } };
export const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
