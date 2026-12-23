// Two helpers. Text from asset files is always set as text, never as markup.
export const $ = (id) => document.getElementById(id);
/** el('a.card', { href: '#x' }, 'text', child, …) */
export function el(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x)))); return e;
}
export const file = (id, name) => `assets/${id}/${name}`;
export const svgURL = (svg) => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
export const wan = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)} 萬` : String(n));
