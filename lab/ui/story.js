// The written part of an asset: drawing, comparison, ideas, engineering data, critique rounds, lessons, code.
import { el, file, picture } from './dom.js';
import { pidSymbol } from '../kit/pid.js';
const VIEW = { front: '前視', side: '側視', top: '俯視' }, BASIS = { 標準: 'std', 查證: 'ok', 估計: 'est' };
const band = (tint, ...kids) => el(tint ? 'section.band.plane' : 'section.band', {}, ...kids);
const dots = (list) => el('ul', {}, (list ?? []).map((t) => el('li.dot', {}, t)));

export function story(root, item, meta, stats, sheetURL) {
  const id = item.id, out = []; const add = (...k) => out.push(band(out.length % 2, ...k));
  if (meta.engineering) add(...engineering(meta.engineering));
  add(el('h2', {}, '圖是源頭，輪廓拿回來對'), el('div.cols', {},
    el('div.sheetfig', {}, el('img', { src: sheetURL, alt: `${meta.name}三視圖` })),
    el('div', {}, el('div.iou', {}, Object.entries(stats.iou).map(([v, n]) => el('div', { style: `--p:${n * 100}%` }, el('span', {}, VIEW[v] ?? v), el('i'), el('b', {}, `${Math.round(n * 1000) / 10}`)))),
      el('p.quiet', { style: 'margin:14px 0' }, '數字是圖與模型輪廓的重疊率（%）。紅色是圖上有、模型沒有；藍色是模型有、圖上沒有。它只證明模型照圖做，好不好看要用眼睛判斷。'), el('img', { src: picture(id, 'renders/compare.png'), alt: '輪廓比對', loading: 'lazy' }))));
  add(el('h2', {}, '為什麼長這樣'), el('div.cols', {}, el('div', {}, el('p', { style: 'margin-bottom:24px;font-size:17px' }, meta.brief), el('dl.qa', {}, (meta.decisions ?? []).map((d) => el('div', {}, el('dt', {}, d.q), el('dd', {}, d.a))))),
    el('div', {}, el('h3', { style: 'margin-bottom:10px' }, '一眼認出它的三個特徵'), el('ul.feat', {}, (meta.features ?? []).map((t) => el('li', {}, t))))));
  if (meta.rounds?.length) add(el('h2', {}, '挑了哪些毛病，怎麼改'), ...meta.rounds.map((r) => el('div.round-row', {}, el('img', { src: picture(id, r.image), alt: r.title, loading: 'lazy' }), el('div', {}, el('h3', {}, r.title), el('div.two', {}, el('div', {}, el('h4', {}, '看到的問題'), dots(r.found)), el('div', {}, el('h4', {}, '怎麼改'), dots(r.fixed)))))));
  add(el('h2', {}, '近看'), el('img', { src: picture(id, 'renders/close.jpg'), alt: '四個近景', loading: 'lazy' }));
  if (meta.score) add(el('h2', {}, `旁人怎麼看：${meta.score.total} 分`), el('div.cols', {}, el('div', {}, el('h3', {}, '做得好的'), dots(meta.score.good)), el('div', {}, el('h3', {}, '還不夠的'), dots(meta.score.weak))));
  add(el('h2', {}, '給下一個動手的人'), el('div.cols', {}, el('ul.lessons', {}, (meta.lessons ?? []).map((t) => el('li.dot', {}, t))), el('div', {}, el('h3', { style: 'margin-bottom:8px' }, '拿它改成別的'), el('table', {}, el('tbody', {}, (meta.reuse ?? []).map((r) => el('tr', {}, el('td', {}, el('b', {}, r.want), el('br'), r.how))))))));
  add(el('h2', {}, '程式碼'), code(id, stats));
  root.replaceChildren(...out);
}

function engineering(e) {
  const sym = el('div'); sym.innerHTML = pidSymbol(e.code, e.tag); // built from fixed strings; the tag is stripped to word characters
  return [el('h2', {}, `工程資料：${e.tag ?? e.code}`), el('div.cols', {},
    el('div', {}, el('table', {}, el('tbody', {}, (e.specs ?? []).map(([k, v]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, v))))), el('h3', { style: 'margin:28px 0 8px' }, '尺寸與依據'),
      el('table.dims', {}, el('thead', {}, el('tr', {}, ['項目', '數值', '依據', '出處'].map((t) => el('th', {}, t)))), el('tbody', {}, (e.dims ?? []).map((d) => el('tr', {}, el('td', {}, d.name), el('td', {}, d.value), el('td', {}, el(`span.tag.${BASIS[d.basis] ?? 'est'}`, {}, d.basis)), el('td', {}, source(d.source))))))),
    el('div', {}, sym, el('p.quiet', { style: 'margin:8px 0 20px' }, 'P&ID 符號（ISA-5.1 畫法）'), el('p', { style: 'margin-bottom:20px' }, e.reference), el('h3', { style: 'margin-bottom:8px' }, '選型與安裝要注意'), dots((e.notes ?? []).map(linked)), el('h3', { style: 'margin:20px 0 8px' }, '依據的標準'), dots(e.standards), el('p.quiet', { style: 'margin-top:20px' }, '用於展示、教學與配置示意，不能當製造或採購圖。'))),
  ];
}
/** A note with its web addresses turned into short links: a raw address is wider than a phone. */
function linked(s) { const out = []; let i = 0; for (const m of s.matchAll(/https?:\/\/[^\s)）]+/g)) { out.push(s.slice(i, m.index), el('a', { href: m[0], rel: 'noreferrer' }, new URL(m[0]).hostname.replace(/^www\./, ''))); i = m.index + m[0].length; } return el('span', {}, ...out, s.slice(i)); }
function source(s) { const m = /https?:\/\/[^\s)）]+/.exec(s ?? ''); if (!m) return s ?? ''; const rest = s.replace(m[0], '').replace(/[（(]\s*[)）]/, '').trim(); return el('a', { href: m[0], rel: 'noreferrer' }, rest || new URL(m[0]).hostname); }

function code(id, stats) {
  const files = stats.files ?? ['sheet.js', 'model.js'], pre = el('pre', { tabindex: 0 }), box = el('div.code', { hidden: true }, pre), cache = {}, copy = el('button.small', { type: 'button', hidden: true }, '複製');
  const open = async (f, b) => { for (const x of tabs.querySelectorAll('[aria-pressed]')) x.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-pressed', 'true'); box.hidden = copy.hidden = false; pre.textContent = cache[f] ??= await fetch(file(id, f)).then((r) => r.text()); pre.scrollTop = 0; };
  const tabs = el('div.files.seg', {}, files.map((f) => { const b = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => open(f, b) }, f); return b; }), copy);
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(pre.textContent); copy.textContent = '已複製'; } catch { copy.textContent = '無法複製，請手動選取'; } setTimeout(() => { copy.textContent = '複製'; }, 1800); });
  return el('div', {}, el('p.quiet', { style: 'margin-bottom:14px' }, `共 ${Math.round(stats.codeChars / 1000)} 千字元。先看 sheet.js 裡的 D，再看 model.js 怎麼讀它。`), tabs, box);
}
