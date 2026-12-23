import { $, el, file, wan } from './dom.js';

export const CATEGORIES = [
  ['玩具與電玩', 'cat-toys', '機構是真的，按下去就會動'], ['工程儀控', 'cat-eng', '可以剖開看內部，附尺寸依據與 P&ID 符號'], ['機械', 'cat-machines', '齒輪、連桿、發條'],
  ['生物', 'cat-life', '一整塊連續的曲面'], ['建築與載具', 'cat-buildings', '結構照真的方式組起來'], ['生活器物', 'cat-things', '材質與手感'],
];
const STEPS = [['step-sheet', '三視圖'], ['step-block', '粗形'], ['step-form', '主體'], ['step-part', '零件'], ['step-detail', '細節'], ['card', '成品']];

export function gallery(list) {
  const shelves = CATEGORIES.map(([name, id, line]) => ({ name, id, line, items: list.filter((x) => x.category === name) })).filter((s) => s.items.length);
  $('cats').replaceChildren(...shelves.map((s) => el('a', { href: `#${s.id}` }, s.name, el('small', {}, s.items.length))));
  $('shelves').replaceChildren(...shelves.map((s) => el('section.shelf', { id: s.id }, el('header', {}, el('h2', {}, s.name), el('p.quiet', {}, s.line)), el('div.cards', {}, s.items.map(card)))));
  lead(list); methods(list);
}

/** The picture runs through the design steps as the pointer moves across it. */
function card(x) {
  const pic = el('img', { src: file(x.id, 'renders/card.jpg'), alt: x.name, loading: 'lazy', width: 720, height: 540 }), step = el('b'), hands = x.controls || x.live;
  const a = el('a.card', { href: `#${x.id}` }, el('div.pic', {}, pic, step, hands ? el('i', {}, '可以操作') : null), el('h3', {}, x.name), el('p', {}, x.tagline));
  let now = 5, ready = false; const show = (i) => { if (i === now) return; now = i; pic.src = file(x.id, `renders/${STEPS[i][0]}.jpg`); step.textContent = STEPS[i][1]; }; step.textContent = '成品';
  a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !ready) { ready = true; for (const [f] of STEPS) new Image().src = file(x.id, `renders/${f}.jpg`); } });
  a.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = pic.getBoundingClientRect(); show(Math.max(0, Math.min(5, Math.floor((e.clientX - r.left) / r.width * 6)))); });
  a.addEventListener('pointerleave', () => show(5)); return a;
}

/** Drawing on the left of the handle, model on the right, same framing. */
function lead(list) {
  const x = list.find((q) => q.id === 'junk') ?? list.find((q) => q.id === 'temple') ?? list[0]; if (!x) return;
  $('lead-model').src = file(x.id, 'renders/match-model.jpg'); $('lead-model').alt = `${x.name}的模型`; $('lead-draw').src = file(x.id, 'renders/match-draw.jpg'); $('lead-draw').alt = `${x.name}的圖`; $('lead-link').href = `#${x.id}`; $('lead-name').textContent = x.name;
  const r = $('lead-range'), set = () => $('lead-wipe').style.setProperty('--w', `${r.value}%`); r.addEventListener('input', set); set();
}

function methods(list) {
  const names = [...new Set(list.flatMap((x) => x.methods ?? []))].map((n) => [n, list.filter((x) => x.methods?.includes(n))]).sort((a, b) => b[1].length - a[1].length);
  $('methods').replaceChildren(...names.map(([n, xs]) => el('div', {}, el('b', {}, n), el('span', {}, xs.map((x) => el('a', { href: `#${x.id}` }, x.name))))));
}
