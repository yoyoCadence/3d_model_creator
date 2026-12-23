// Two helpers. Text from asset files is always set as text, never as markup.
export const $ = (id) => document.getElementById(id);
/** el('a.card', { href: '#x' }, 'text', child, …) */
export function el(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x)))); return e;
}
export const file = (id, name) => `assets/${id}/${name}`;
// The published page keeps an asset's texts and pictures in one pack.json; a local checkout has them as separate files.
const packed = !!document.querySelector('meta[name=lab-pack]'); let pack = { id: null, pictures: {} };
/** Loads asset.json and stats.json. */
export async function load(id) {
  const get = (f) => fetch(file(id, f)).then((r) => { if (!r.ok) throw new Error(f); return r.json(); });
  if (!packed) { const [meta, stats] = await Promise.all([get('asset.json'), get('stats.json')]); return { meta, stats }; }
  const p = await get('pack.json'); for (const u of Object.values(pack.pictures)) URL.revokeObjectURL(u);
  pack = { id, pictures: Object.fromEntries(Object.entries(p.pictures).map(([f, b]) => [f, URL.createObjectURL(new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: f.endsWith('png') ? 'image/png' : 'image/jpeg' }))])) }; return p;
}
/** Address of a picture of the asset that load() was last called for. */
export const picture = (id, f) => (packed ? pack.id === id ? pack.pictures[f] ?? '' : '' : file(id, f));
/** One cell (0 drawing … 5 finished) of the asset's film strip. */
export const cell = (id, i, alt = '') => el('img.cell', { src: file(id, 'renders/film.jpg'), alt, loading: 'lazy', style: `object-position:${i * 20}% 0` });
export const svgURL = (svg) => URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
export const wan = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)} 萬` : String(n));
