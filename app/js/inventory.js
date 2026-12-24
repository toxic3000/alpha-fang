// Inventario: piezas prime, sets, reliquias, recursos, mods y arcanos en una sola pantalla, con qué vender y qué cambiar por ducados.
// Las cuentas las hace inventory-core.js. Aquí no se publica ni se compra nada: los precios son los últimos que se vieron en warframe.market.
//
//   indexInventory(catalog)    cada vez que cambia el catálogo
//   renderInventory(el)        dibuja o vuelve a dibujar en ese elemento
//   bindInventory(el, h)       una sola vez. h: { toast(texto), refresh() (vuelve a dibujar esta sección), undo() (igual), open(u), market(ref), relic(nombre), collect(), go(sección) }
//   enterInventory()           al entrar a la sección: vuelve a decidir qué lista conviene enseñar primero
//   openInventory(tab)         deja elegida una pestaña: parts, sets, relics, res u other
//   loadCollection()           data/collection.json, una sola vez (también lo usa mastery-view.js)
import { store } from './store.js';
import { t, lang, locale } from './i18n.js';
import { icon, rarity, rarityKey } from './icons.js';
import { stat, bar, emptyState, skeleton } from './look.js';
import { eraIcon } from './art.js';
import { ask } from './ask.js';
import { rewardRarity, rewardTarget, REFINE_LABEL } from './relics.js';
import { ensureIndex, slugSync, itemOf, lastQuote, priceOf } from './market.js';
import { addSpare, setSpareQty, labelOf } from './trade.js';
import { ledgerBtn } from './ledger.js';
import { runPlan, ago } from './relic-plan-core.js';
import * as core from './inventory-core.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => Number(v).toLocaleString(locale());
const raw = s => `<span data-no-tr>${esc(s)}</span>`;
const when = ms => ago(Date.now() - ms);

const TABS = [['parts', 'forma', 'Piezas prime'], ['sets', 'collection', 'Sets'], ['relics', 'relics', 'Reliquias'], ['res', 'foundry', 'Recursos'], ['other', 'mods', 'Mods y arcanos']];
const PAGE = 36, MANY = 900;   // market.js guarda 1000 precios: se piden menos para no borrar unos con otros
/** Lo que se ve. have: 'mine' lo que tienes, 'all' todo el catálogo; null: lo que tengas y, si no hay nada, el catálogo. */
export const iui = { tab: 'parts', q: '', n: PAGE,
  parts: { have: null, kind: 'prime', v: 'all', free: false, goal: false, by: 'pl' }, sets: { show: 'all', by: 'n' }, relics: { have: null, era: 'all', by: 'era' }, res: { show: null, by: 'short' }, other: { have: null, kind: 'all', by: 'pl' },
  sug: {}, ranks: {} };   // sug: lo que se eligió por ti al entrar, para que no cambie mientras anotas · ranks: rangos que abriste de cada mod

let root = null, hooks = { toast() {}, refresh() {}, undo() {}, open() {}, market() {}, relic() {}, collect() {}, go() {} };
let catalog = null, coll = null, asked = null, listTried = false, listed = false, M = null, shown = [], run = null, runText = '', emptied = null;
const $ = s => root?.querySelector(s), $$ = s => [...(root?.querySelectorAll(s) || [])];

/* ---------- datos ---------- */
export const loadCollection = () => (asked ??= fetch('data/collection.json').then(r => { if (!r.ok) throw new Error('collection.json'); return r.json(); }).catch(() => { asked = null; return null; }));
export function indexInventory(c) { catalog = c; M = null; mods = null; }
export function enterInventory() { iui.sug = {}; iui.ranks = {}; }
let mods = null;
/** Todos los mods y arcanos del juego: los del catálogo y los que trae collection.json. Los arcanos van en inglés, como en Builds, y también se buscan en español. */
function modList() {
  if (mods || !coll?.mods) return mods || [];
  const L = '/Lotus/', es = lang === 'es';
  return (mods = [...(catalog.mods || []).map(m => ({ u: m.u, n: m.n, en: m.en || m.n, img: m.img, max: m.r })), ...coll.mods.map(([u, en, alt, img, max]) => ({ u: L + u, n: es ? alt : en, en, alt, img, max })),
    ...(coll.arcs || []).map(([u, en, alt, img, max]) => ({ u: L + u, n: en, en, alt, img, max, arc: true }))]);
}
export function openInventory(tab) { if (TABS.some(([k]) => k === tab)) Object.assign(iui, { tab, q: '', n: PAGE }); paint(); }
/** Todo lo que se muestra sale de aquí y se rehace con cada cambio (unos 7 ms con todo el catálogo). */
function calc() {
  const ctx = { items: catalog.items, relics: catalog.relics || [], data: store.data, coll, mods: modList(), es: lang === 'es', part: u => rewardTarget(u)?.part || u, slug: slugSync, wfm: itemOf, quote: lastQuote }, rows = core.inventory(ctx, { all: true });
  for (const r of rows) if (r.k === 'other') { const l = labelOf({ slug: r.ref, n: r.n }, true); r.n = [l.n, l.v].filter(Boolean).join(' · '); }
  const mine = rows.filter(r => r.q > 0), sets = core.sets(ctx, rows).map(s => ({ ...s, id: 'set:' + s.i.u }));
  return (M = { rows, mine, sets, res: core.resources(ctx), cover: core.coverGoals(ctx), rate: core.rateOf(store.data), at: new Map([...rows, ...sets].map(r => [r.id, r])) });
}
const looseOf = r => (r.k === 'part' ? r.stock : r.q);
const blank = () => !M.mine.length;

/* ---------- cantidades ---------- */
const stepOf = r => { const n = Math.max(r.need || 0, r.q); return r.k !== 'res' ? 1 : n >= 2000 ? 100 : n >= 200 ? 10 : 1; };
/** «12», «1,200», «+5» o «-3» → la cantidad que queda; null si no se entiende. */
export function readQty(text, now = 0) {
  const s = String(text ?? '').trim(), m = /^([+\-−]?)\s*(\d+|\d{1,3}(?:[,.\s]\d{3})+)$/.exec(s);
  if (s === '') return 0;
  if (!m) return null;
  const n = Number(m[2].replace(/\D/g, ''));
  return Math.max(0, m[1] === '+' ? now + n : m[1] ? now - n : n);
}
/** Dónde se guarda cada una: id de la fila y, en reliquias, su refinamiento. */
function amount(key) {
  const [id, k] = key.split('#'), r = M.at.get(id);
  if (r?.k === 'mod') return { r, k: +k || 0, now: r.at.find(x => x.rank === (+k || 0))?.q || 0 };
  return r && { r, k: k === undefined ? null : +k, now: k !== undefined ? r.split[+k] : looseOf(r) };
}
function put(key, n) {
  const a = amount(key); if (!a || a.now === n) return;
  const { r, k } = a;
  if (r.k === 'part') store.setQty('stock', r.u, n);
  else if (r.k === 'res') store.setQty('res', r.u, n);
  else if (r.k === 'relic') store.setRelicRef(r.n, k, n);
  else if (r.k === 'mod') store.setQty('mods', core.modKey(r.u, k), n);
  else setSpareQty(r.ref, n);
  after(`${r.n}: ${num(n)}`);
}
/** then: qué enfocar cuando ya se dibujó (el botón que tocaste puede haber desaparecido). */
function after(live, then) { calc(); if (live) say(live); later(() => { patch(); then?.(); }); }
/** Si el botón que tocaste ya no está, el foco va a la pestaña abierta y no se pierde. */
function land() { setTimeout(() => { if (root?.isConnected && !root.contains(document.activeElement)) $('[data-ivtab][aria-selected="true"]')?.focus({ preventScroll: true }); }, 0); }

/* ---------- dibujar sin estorbar ---------- */
// Si estás a medio clic, cambiar la página se comería el toque: se espera a que sueltes.
let down = false, wait = null, sayTimer;
function later(fn) { wait = fn; if (!down) setTimeout(flush, 0); }
function flush() { const fn = wait; wait = null; fn?.(); }
function say(text) { clearTimeout(sayTimer); sayTimer = setTimeout(() => { const el = $('#iv-live'); if (el) el.textContent = text; }, 80); }
/** Cambia el contenido sin perder el foco. */
function keepFocus(fn) {
  const on = root.contains(document.activeElement) ? document.activeElement : null, k = on?.dataset.k, at = on && 'selectionStart' in on ? on.selectionStart : null;
  fn();
  if (!k || (on.isConnected && document.activeElement === on)) return;
  const to = $(`[data-k="${CSS.escape(k)}"]`); to?.focus({ preventScroll: true });
  if (to && at !== null && /^(text|search)$/.test(to.type)) try { to.setSelectionRange(at, at); } catch { /* este campo no lo admite */ }
}
function set(el, html) { if (el && el._h !== html) keepFocus(() => { el._h = html; el.innerHTML = html; }); }
const typing = el => { const i = document.activeElement; return i?.matches?.('input[data-qty]') && el.contains(i) && i.value !== i.defaultValue; };

/** Vuelve a poner solo las tarjetas que cambiaron: la lista no se reordena mientras tocas cantidades. */
function patch() {
  if (!root || !$('#iv-b') || !M) return;
  const html = CARD[iui.tab];
  keepFocus(() => {
    for (const el of $$('#iv-list > [data-id]')) {
      const r = M.at.get(el.dataset.id); if (typing(el)) continue;
      if (!r) { el.remove(); continue; }
      const h = html(r); if (el._h === h) continue;
      const tmp = document.createElement('template'); tmp.innerHTML = h; const to = tmp.content.firstElementChild; to._h = h; el.replaceWith(to);
    }
  });
  frame();
}
/** Lo de alrededor de la lista. */
function frame() {
  set($('#iv-sum'), sumHtml()); set($('#iv-top'), topHtml()); set($('#iv-undo'), undoHtml()); set($('#iv-how'), blank() ? '' : howFold());
  const e = $('#iv-empty-btn'); if (e) e.disabled = !clearable(iui.tab).n;
}

/** Cuántas piezas sueltas no pide ninguna meta (las que ya están a la venta no cuentan). */
export function looseFree() { if (!catalog) return 0; calc(); return M.mine.reduce((s, r) => s + (r.k === 'part' ? Math.min(r.stock, r.free) : 0), 0); }
/** Una pieza que vas a poner a la venta sale de tus sueltas, para no contarla dos veces. true si había. */
export function takeLoose(ref) { calc(); const r = M.rows.find(x => x.k === 'part' && x.ref === ref && x.stock > 0); if (r) store.addQty('stock', r.u, -1); return !!r; }
/** Todas las filas (también lo que está en 0) con lo de ahora: las usa Carga rápida. */
export async function allRows() { coll ||= await loadCollection(); calc(); return M.rows; }
/** Lo que cuentan los accesos de otras secciones: metas que ya tienen piezas sueltas y recursos que faltan. */
export function invTips() { if (!catalog) return { cover: [], loose: 0, short: 0 }; const loose = looseFree(); return { cover: M.cover, loose, short: M.res.list.filter(r => r.short).length, empty: blank() }; }
/** Abre Piezas prime con lo que sobra, o el buscador con un nombre. */
export function showFree() { reset(); Object.assign(iui, { tab: 'parts' }); Object.assign(iui.parts, { have: 'mine', kind: 'all', free: true }); }
export function showName(tab, q) { reset(); Object.assign(iui, { tab, q }); if (iui[tab].have !== undefined) iui[tab].have = 'all'; if (tab === 'parts') iui.parts.kind = 'all'; if (tab === 'res') iui.res.show = 'all'; }

export function renderInventory(el) {
  if (el) root = el; if (!root || !catalog) return;
  if (!coll) loadCollection().then(d => { if (d && !coll) { coll = d; paint(); } });
  if (!listTried) { listTried = true; ensureIndex().then(() => { listed = true; paint(); }, () => { /* sin internet: sirven los datos que vienen con la app */ }); }
  // Con una cantidad a medio escribir no se rehace la lista: solo se ponen al día las demás tarjetas.
  if ($('#iv-b') && M && typing(root)) { calc(); return later(patch); }
  paint();
}
function paint() {
  if (!root || !catalog || !root.isConnected) return;
  calc();
  if (!$('#iv-b')) root.innerHTML = `<div class="iv"><p class="iv-vh" id="iv-live" role="status"></p><div id="iv-sum"></div><div class="chips iv-tabs" role="tablist" aria-label="Inventario" id="iv-tabs"></div><div id="iv-b" role="tabpanel"><div id="iv-undo"></div><div id="iv-top"></div><div id="iv-bar"></div><div id="iv-list"></div><div id="iv-foot"></div><div id="iv-how"></div></div></div>`;
  set($('#iv-tabs'), TABS.map(([k, ico, n]) => { const on = iui.tab === k, c = countOf(k); return `<button class="chip${on ? ' active' : ''}" type="button" role="tab" id="iv-t-${k}" data-k="t:${k}" aria-controls="iv-b" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-ivtab="${k}">${icon(ico)}<span>${n}</span>${c ? ` <small>${num(c)}</small>` : ''}</button>`; }).join(''));
  $('#iv-b').setAttribute('aria-labelledby', 'iv-t-' + iui.tab);
  frame(); set($('#iv-bar'), barHtml()); list();
  const q = $('#iv-q'); if (q && q.value !== iui.q) q.value = iui.q;   // lo que escribiste no cambia el HTML guardado
}
const countOf = k => ({ parts: () => M.mine.filter(r => r.k === 'part' && r.prime).length, sets: () => M.sets.filter(s => s.n).length, relics: () => M.mine.filter(r => r.k === 'relic').length, res: () => M.mine.filter(r => r.k === 'res').length, other: () => M.mine.filter(isMod).length })[k]();
const isMod = r => r.k === 'mod' || r.k === 'other';

/** La lista, por partes: primero una página y lo demás al bajar o con «Ver más». */
function list() {
  shown = pickRows();
  const box = $('#iv-list'), html = CARD[iui.tab]; box.className = iui.tab === 'res' ? 'iv-rows' : 'iv-grid';
  keepFocus(() => { box.innerHTML = ''; if (shown.length) add(box, shown.slice(0, iui.n), html); else box.innerHTML = noneHtml(); });
  foot();
}
function add(box, rows, html) {
  const tmp = document.createElement('template'), hs = rows.map(html); tmp.innerHTML = hs.join('');
  [...tmp.content.children].forEach((el, k) => { el._h = hs[k]; }); box.append(tmp.content);
}
function more() {
  if (iui.n >= shown.length) return;
  const from = iui.n; iui.n += PAGE;
  add($('#iv-list'), shown.slice(from, iui.n).map(r => M.at.get(r.id) || r), CARD[iui.tab]); foot();
  return from;
}
let eye = null;
function foot() {
  const left = shown.length - iui.n;
  set($('#iv-foot'), left > 0 ? `<button class="btn ghost iv-more" type="button" data-iv="more" data-k="more">${`Ver más · quedan ${num(left)}`}</button>` : '');
  eye?.disconnect();
  const b = $('.iv-more'); if (!b || !globalThis.IntersectionObserver) return;
  // Al acercarte al final se agrega sola la siguiente página; sin haber bajado, no.
  eye = new IntersectionObserver(l => { if (l.some(e => e.isIntersecting) && document.querySelector('.main')?.scrollTop > 0) more(); }, { rootMargin: '500px' });
  eye.observe(b);
}

/* ---------- qué se muestra ---------- */
// Lo que se elige por ti se decide una vez al entrar: si no, al anotar lo primero la lista entera cambiaría bajo tu dedo.
const sugOf = (k, f) => (iui.sug[k] ??= f());
const haveOf = tab => iui[tab].have ?? sugOf(tab + (tab === 'parts' ? iui.parts.kind : ''), () => (M.mine.some(r => (tab === 'parts' ? r.k === 'part' && kindOk(r) : tab === 'other' ? isMod(r) : r.k === 'relic')) ? 'mine' : 'all'));
const kindOk = r => iui.parts.kind === 'all' || (iui.parts.kind === 'prime') === !!r.prime;
const resShow = () => iui.res.show ?? sugOf('res', () => (M.res.list.length ? 'goals' : M.mine.some(r => r.k === 'res') ? 'mine' : 'all'));
const ERAS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
function pickRows() {
  const f = iui[iui.tab], q = iui.q;
  if (iui.tab === 'sets') {
    const l = M.sets.filter(s => (f.show === 'all' || (f.show === 'full' ? s.n > 0 : f.show === 'free' ? s.free > 0 : s.miss.length === 1)));
    const names = new Set(core.filter(l.map(s => ({ n: s.i.n, en: s.i.en || s.i.n, u: s.i.u })), { q }).map(x => x.u)), keep = l.filter(s => names.has(s.i.u)), val = { pl: s => s.pl?.p ?? -1, duc: s => s.duc }[f.by];
    return val ? keep.sort((a, b) => val(b) - val(a)) : f.by === 'name' ? keep.sort((a, b) => a.i.n.localeCompare(b.i.n)) : keep;
  }
  if (iui.tab === 'parts') {
    const l = core.filter(M.rows, { q, k: 'part', free: f.free, goal: f.goal, v: f.v, rate: M.rate }).filter(r => kindOk(r) && (haveOf('parts') === 'all' || r.q > 0 || (f.goal && r.need > 0)));
    return core.sort(l, f.by === 'n' ? 'n' : f.by);
  }
  if (iui.tab === 'relics') {
    const l = core.filter(M.rows, { q, k: 'relic' }).filter(r => (f.era === 'all' || r.e === f.era) && (haveOf('relics') === 'all' || r.q > 0));
    return f.by === 'era' ? core.sort(l, 'n').sort((a, b) => ERAS.indexOf(a.e) - ERAS.indexOf(b.e)) : core.sort(l, f.by);
  }
  if (iui.tab === 'res') {
    const w = resShow(), l = core.filter(M.rows, { q, k: 'res' }).filter(r => ({ goals: r.need > 0, short: r.short > 0, mine: r.q > 0, all: true })[w]);
    return f.by === 'short' ? core.sort(l, 'n').sort((a, b) => (b.short > 0) - (a.short > 0) || (b.need > 0) - (a.need > 0) || b.for.length - a.for.length) : core.sort(l, f.by);
  }
  const l = core.filter(M.rows, { q }).filter(r => isMod(r) && (haveOf('other') === 'all' || r.q > 0) && ({ all: true, mod: r.k === 'mod' && !r.arc, arc: r.k === 'mod' && r.arc, sale: r.k === 'other' })[f.kind]);
  return core.sort(l, f.by);
}

/* ---------- piezas de pantalla ---------- */
const pic = (img, ico, cls = '') => `<span class="iv-pic${cls}" aria-hidden="true">${icon(ico)}${img ? `<img src="${IMG}${encodeURIComponent(img)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
const stepper = (key, q, name, label = 'Cuántas tienes', step = 1) => `<span class="iv-step" role="group" aria-label="${esc(name)}"><button type="button" data-iv="dec" data-key="${esc(key)}" data-step="${step}" data-k="dec:${esc(key)}" aria-label="${`Quitar ${step}`}">${icon('minus')}</button><input type="text" inputmode="numeric" autocomplete="off" maxlength="14" data-qty="${esc(key)}" data-step="${step}" data-k="qty:${esc(key)}" value="${q}" aria-label="${label}"><button type="button" data-iv="inc" data-key="${esc(key)}" data-step="${step}" data-k="inc:${esc(key)}" aria-label="${`Agregar ${step}`}">${icon('plus')}</button></span>`;
const act = (iv, id, ico, text, more = '') => `<button class="btn small ghost" type="button" data-iv="${iv}" data-of="${esc(id)}" data-k="${iv}:${esc(id)}"${more}>${icon(ico)}<span>${text}</span></button>`;
const opt = (l, v) => l.map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('');
const pick = (name, label, l, v) => `<label class="iv-f"><span>${label}</span><select data-ivf="${name}" data-k="f:${name}">${opt(l, v)}</select></label>`;
const check = (name, label, on) => `<label class="iv-ch"><input type="checkbox" data-ivf="${name}" data-k="f:${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;

/** El precio, siempre con de dónde sale y de cuándo es. */
function priceHtml(r) {
  if (!r.ref) return `<span class="iv-val"><b>${icon('plat')}—</b><small>${listed ? 'No está en warframe.market' : 'Falta la lista de warframe.market'}</small></span>`;
  if (!r.pl) return `<span class="iv-val"><b>${icon('plat')}—</b><small>Precio sin consultar</small></span>`;
  if (r.pl.p == null) return `<span class="iv-val"><b>${icon('plat')}—</b><small><span>Sin ofertas</span> · <span>${when(r.pl.t)}</span></small></span>`;
  return `<span class="iv-val"><b>${icon('plat')}${`${num(r.pl.p)} pl`}</b><small><span>${r.pl.by === 'buy' ? 'Mejor compra' : 'Venta más baja'}</span> · <span>${when(r.pl.t)}</span></small></span>`;
}
const ducHtml = duc => (duc ? `<span class="iv-val"><b>${icon('ducat')}${num(duc)}</b><small>Ducados por una</small></span>` : '');
const names = l => l.slice(0, 2).map(i => i.n).join(', ');
/** Anotar lo que ya vendiste o cambiaste: abre el formulario de «Mis ventas», que es el que lo descuenta de aquí. */
const soldBtn = (r, k = 'sell', ref = r.ref) => (r.q && ref ? ledgerBtn(ref, { k }) : '');
const askHtml = () => `<div class="iv-say" data-v="ask">${icon('search')}<div><b>Falta su precio</b><span>Consúltalo arriba para saber si conviene venderlo.</span></div></div>`;
const SAY = { plat: ['plat', 'Véndela por platino'], ducats: ['ducat', 'Cámbiala por ducados'], ask: ['search', 'Falta su precio'] };
/** Por qué conviene eso: cada razón es una frase completa. */
function reasons(v, r) {
  const out = [];
  if (v.v === 'ask') out.push(`Da ${num(v.duc)} ducados. Sin precio no se puede comparar.`);
  else if (v.ratio !== null) out.push(v.v === 'plat' ? `Da ${num(v.ratio)} ducados por platino: menos que tu regla de ${v2()}.` : `Da ${num(v.ratio)} ducados por platino: llega a tu regla de ${v2()}.`);
  else if (v.v === 'ducats') out.push('Ahora nadie la vende ni la compra: lo seguro son los ducados.');
  else out.push(v.pl == null ? 'No da ducados. Falta consultar su precio.' : 'No da ducados.');
  if (v.by === 'buy') out.push('Nadie la vende: se usó la mejor compra.');
  if (v.old) out.push('Ese precio tiene más de una semana.');
  if (v.warn) out.push(`Ojo: aún no tienes ${names(r.unowned)}.`);
  return out;
}
const v2 = () => num(M.rate);

/* ---------- tarjetas ---------- */
const sellBtn = (r, n) => act('sell', r.id, 'upload', n === 1 ? 'Poner 1 a la venta' : `Poner ${num(n)} a la venta`, ' title="Pasa a tu lista de venta de Market. Aquí no se publica nada."');
function partCard(r) {
  const v = core.verdict(r, M.rate), rar = rewardRarity(r.u), has = [], move = r.ref ? Math.min(r.stock, r.free) : 0;
  if (r.held) has.push(`Apartadas en tus metas: ${num(r.held)}`); if (r.marked) has.push(`Marcadas en su ficha: ${num(r.marked)}`); if (r.spare) has.push(`En tu lista de venta: ${num(r.spare)}`);
  const goals = r.need ? r.of.filter(o => store.status(o.i.u) === 'want' && !store.get(o.i.u).parts?.[r.u]).map(o => o.i) : [];
  return `<article class="iv-card${r.q ? '' : ' none'}" data-id="${esc(r.id)}"${rar ? ` data-rar="${rarityKey(rar)}"` : ''}>
    <header>${pic(r.img, 'forma')}<div><b data-no-tr>${esc(r.n)}</b><span class="iv-tags">${rar ? rarity(rar) : ''}${r.free ? `<span class="iv-tag">${r.free === 1 ? 'Sobra 1' : `Sobran ${num(r.free)}`}</span>` : ''}</span></div></header>
    <div class="iv-have"><span><b>Sueltas</b>${has.length ? `<small>${has.map(x => `<span>${x}</span>`).join(' · ')}</small>` : ''}</span>${stepper(r.id, r.stock, r.n, 'Cuántas tienes sueltas')}</div>
    <div class="iv-vals">${priceHtml(r)}${ducHtml(r.duc)}</div>
    ${goals.length ? `<p class="iv-need">${icon('goals')}<span><span>${r.short ? `Tu meta pide ${num(r.need)}; por juntar, ${num(r.short)}:` : 'Ya la tienes para tu meta:'}</span> ${raw(names(goals))}</span></p>` : ''}
    ${v ? `<div class="iv-say" data-v="${v.v}">${icon(SAY[v.v][0])}<div><b>${SAY[v.v][1]}</b>${reasons(v, r).map(x => `<span>${esc(x)}</span>`).join(' ')}</div></div>` : ''}
    <footer>${r.ref ? act('market', r.id, 'market', 'Market') : ''}${r.of.length ? act('open', r.id, 'arsenal', 'Ficha') : ''}${move ? sellBtn(r, move) : ''}${soldBtn(r, v?.v === 'ducats' ? 'ducats' : 'sell')}</footer></article>`;
}
function setCard(s) {
  const best = { set: `Completo vale ${num(s.diff || 0)} pl más que por piezas.`, parts: `Por piezas vale ${num(s.diff || 0)} pl más que completo.`, same: 'Vale lo mismo completo que por piezas.' }[s.best] || 'Falta algún precio para compararlo con sus piezas.';
  return `<article class="iv-card" data-id="${esc(s.id)}" data-rar="prime">
    <header>${pic(s.i.img, 'collection')}<div><b data-no-tr>${esc(s.i.n)}</b><span class="iv-tags">${s.n ? `<span class="iv-tag full">${icon('check')}<span>${s.n === 1 ? '1 set completo' : `${num(s.n)} sets completos`}</span></span>` : ''}${s.i.vault ? `<span class="iv-tag">${icon('lock')}<span>En la bóveda</span></span>` : ''}</span></div></header>
    <div class="iv-prog"><span>${s.n ? `Para el siguiente llevas ${s.got} de ${s.total} piezas` : `Llevas ${s.got} de ${s.total} piezas`}</span>${bar(s.got / s.total, 'Piezas del set')}
      ${s.miss.length ? `<small><span>Te falta</span> ${raw(s.miss.map(m => m.n + (m.q > 1 ? ` ×${m.q}` : '')).join(' · '))}</small>` : ''}</div>
    <div class="iv-vals">${priceHtml(s)}<span class="iv-val"><b>${icon('ducat')}${num(s.duc)}</b><small>Ducados por todas</small></span></div>
    <p class="iv-need">${icon(s.best ? 'trade' : 'info')}<span>${best}</span></p>
    ${s.n && !s.free ? `<p class="iv-need">${icon('goals')}<span>Tus metas usan estas piezas: no es un sobrante.</span></p>` : ''}
    ${s.weapons.length ? `<p class="iv-need">${icon('foundry')}<span><span>Para construirlo se gasta también</span> ${raw(s.weapons.map(w => (w.i?.n || '?') + (w.q > 1 ? ` ×${w.q}` : '')).join(', '))}</span></p>` : ''}
    <footer>${act('market', s.id, 'market', 'Market')}${act('open', s.id, 'arsenal', 'Ficha')}${soldBtn({ q: s.n, ref: s.ref })}</footer></article>`;
}
function relicCard(r) {
  return `<article class="iv-card iv-relic${r.q ? '' : ' none'}" data-id="${esc(r.id)}" data-tier="${esc(r.e)}">
    <header>${pic(r.img, 'relics')}<div><b><span data-no-tr>${esc(r.n)}</span></b><span class="iv-tags">${eraIcon(r.e)}<span class="iv-tag">${r.v ? `${icon('lock')}<span>En la bóveda</span>` : `${icon('check')}<span>Se consigue</span>`}</span>${r.q ? `<span class="iv-tag">${`${num(r.q)} en total`}</span>` : ''}</span></div></header>
    <div class="iv-refs">${REFINE_LABEL.map((n, k) => `<div class="iv-ref"><span>${n}</span>${stepper(`${r.id}#${k}`, r.split[k], `${r.n} · ${n}`)}${k ? `<button class="iv-up" type="button" data-iv="refine" data-of="${esc(r.id)}" data-ref="${k}" data-k="ref${k}:${esc(r.id)}"${r.split[0] ? '' : ' disabled'} title="Refiné una: pasa de intacta a este nivel" aria-label="${`Refiné una: de intacta a ${n}`}">${icon('up')}</button>` : '<i></i>'}</div>`).join('')}</div>
    ${r.wants.length ? `<p class="iv-need">${icon('goals')}<span><span>Trae algo que falta a tus metas:</span> ${raw(r.wants.join(', '))}</span></p>` : ''}
    <div class="iv-vals">${priceHtml(r)}</div>${r.pl?.p != null && r.split.slice(1).some(Boolean) ? '<p class="iv-need"><span>Ese precio es el de una intacta.</span></p>' : ''}
    ${r.spare ? `<p class="iv-need">${icon('market')}<span>${`Además pusiste ${num(r.spare)} en tu lista de venta. Si son estas mismas, no cuentan dos veces.`}</span></p>` : ''}
    <footer>${act('relic', r.id, 'relics', 'Qué suelta')}${r.ref ? act('market', r.id, 'market', 'Market') : ''}${r.free && r.ref ? sellBtn(r, r.free) : ''}${soldBtn(r)}</footer></article>`;
}
function resRow(r) {
  const ok = r.need && !r.short;
  return `<article class="iv-res${r.q || r.need ? '' : ' none'}" data-id="${esc(r.id)}">${pic(r.img, 'foundry')}
    <div class="iv-res-n"><b data-no-tr>${esc(r.n)}</b>${r.need ? `<small>${r.for.slice(0, 3).map(f => `<button class="link" type="button" data-iv="openu" data-of="${esc(f.i.u)}">${raw(`${f.i.n} (${num(f.q)})`)}</button>`).join(' · ')}${r.for.length > 3 ? ` <span>${`y ${r.for.length - 3} más`}</span>` : ''}</small>` : '<small>Ninguna de tus metas lo pide</small>'}</div>
    <div class="iv-res-q"><small>Tengo</small>${stepper(r.id, r.q, r.n, 'Cuánto tienes', stepOf(r))}</div>
    <div class="iv-res-c"><small>Necesito</small><b>${r.need ? num(r.need) : '—'}</b></div>
    <div class="iv-res-c" data-ok="${r.need ? !!ok : ''}"><small>Por juntar</small><b>${!r.need ? '—' : ok ? `${icon('check')}0` : num(r.short)}</b></div>
    ${r.need ? bar(r.q / r.need, 'Lo que ya tienes') : ''}</article>`;
}
const rankText = (r, k) => (!k ? 'Sin subir' : k === r.max ? `Rango ${k} (máximo)` : `Rango ${k}`);
/** Un mod o arcano: sin subir y al máximo siempre a la vista; los demás rangos, si tienes o si los eliges. */
function modCard(r) {
  const has = new Map(r.at.map(x => [x.rank, x])), ranks = [...new Set([0, r.max, ...has.keys(), ...(iui.ranks[r.id] || [])])].sort((a, b) => a - b), rest = Array.from({ length: r.max + 1 }, (_, k) => k).filter(k => !ranks.includes(k));
  const sell = r.at.filter(x => x.free && x.ref), known = sell.filter(x => x.pl), sum = known.reduce((s, x) => s + (x.pl.p || 0) * x.free, 0), cost = x => (x?.pl?.p != null && x.rank ? `<small>${`${num(x.pl.p)} pl`}</small>` : '');
  return `<article class="iv-card iv-mod${r.q ? '' : ' none'}" data-id="${esc(r.id)}">
    <header>${pic(r.img, r.arc ? 'arcanes' : 'mods')}<div><b data-no-tr>${esc(r.n)}</b><span class="iv-tags"><span class="iv-tag">${r.arc ? 'Arcano' : 'Mod'}</span>${r.q ? `<span class="iv-tag">${`${num(r.q)} en total`}</span>` : ''}${r.free ? `<span class="iv-tag">${r.free === 1 ? '1 repetido' : `${num(r.free)} repetidos`}</span>` : ''}</span></div></header>
    <div class="iv-refs">${ranks.map(k => `<div class="iv-ref"><span><span>${rankText(r, k)}</span> ${cost(has.get(k))}</span>${stepper(`${r.id}#${k}`, has.get(k)?.q || 0, `${r.n} · ${rankText(r, k)}`)}<i></i></div>`).join('')}</div>
    ${rest.length ? `<label class="iv-f iv-rk"><span>¿Tienes de otro rango?</span><select data-modrank="${esc(r.id)}" data-k="rk:${esc(r.id)}"><option value="">Elegir rango</option>${rest.map(k => `<option value="${k}">${`Rango ${k}`}</option>`).join('')}</select></label>` : ''}
    <div class="iv-vals">${priceHtml(r)}</div>
    ${!sell.length ? '' : !known.length ? askHtml() : sum ? `<div class="iv-say" data-v="plat">${icon('plat')}<div><b>${`Vende los repetidos: unos ${num(Math.round(sum))} pl`}</b><span>Te quedas con uno, el de mayor rango.</span>${r.arc ? ' <span>Si vas a subirlo, guárdalos: cada rango gasta copias.</span>' : ''}</div></div>` : `<p class="iv-need">${icon('info')}<span>Ahora nadie lo vende ni lo compra.</span></p>`}
    <footer>${r.ref ? act('market', r.id, 'market', 'Market') : ''}${sell.length ? sellBtn(r, sell.reduce((s, x) => s + x.free, 0)) : ''}${soldBtn(r, 'sell', (sell.at(-1) || r.at.find(x => x.q && x.ref))?.ref)}</footer></article>`;
}
const otherCard = r => `<article class="iv-card" data-id="${esc(r.id)}"><header>${pic(r.img, 'mods')}<div><b data-no-tr>${esc(r.n)}</b></div></header>
    <div class="iv-have"><span><b>En tu lista de venta</b></span>${stepper(r.id, r.q, r.n)}</div><div class="iv-vals">${priceHtml(r)}${ducHtml(r.duc)}</div><footer>${act('market', r.id, 'market', 'Market')}${soldBtn(r)}</footer></article>`;
const CARD = { parts: partCard, sets: setCard, relics: relicCard, res: resRow, other: r => (r.k === 'mod' ? modCard(r) : otherCard(r)) };

/* ---------- resumen ---------- */
/** Lo que se puede consultar: tus piezas, reliquias y lo que vendes, más el precio de tus sets. Primero lo que no tiene precio y luego lo más viejo. */
function due() {
  const by = new Map(), put = (ref, pl) => { if (ref && !by.has(ref)) by.set(ref, pl?.t || 0); };
  for (const r of M.mine.flatMap(core.units)) if (r.k !== 'res') put(r.ref, r.pl);
  for (const s of M.sets) if (s.n) put(s.ref, s.pl);
  const all = [...by].map(([ref, at]) => ({ ref, at })).sort((a, b) => a.at - b.at);
  return { all, go: all.filter(x => Date.now() - x.at > 36e5).slice(0, MANY) };
}
function sumHtml() {
  if (blank()) return howHtml();
  const all = core.value(M.mine), free = core.value(M.mine, 'free'), full = M.sets.reduce((s, x) => s + x.n, 0), spare = M.sets.reduce((s, x) => s + x.free, 0), d = due(), seen = d.all.filter(x => x.at), none = d.all.length - seen.length;
  const dates = !seen.length ? 'Aún no se ha consultado ningún precio.' : `El precio más viejo es de ${when(Math.min(...seen.map(x => x.at)))}.`;
  return `<div class="iv-stats">${stat({ ico: 'plat', value: seen.length ? num(Math.round(all.pl)) : '—', label: 'platino en total', sub: seen.length ? `${num(Math.round(free.pl))} pl son de lo que te sobra` : '' })}
      ${stat({ ico: 'ducat', value: num(all.duc), label: 'ducados en total', sub: `${num(free.duc)} son de lo que te sobra` })}
      ${stat({ ico: 'collection', value: num(full), label: full === 1 ? 'set completo' : 'sets completos', sub: `${num(spare)} con puros sobrantes` })}
      ${stat({ ico: 'forma', value: num(free.n), label: free.n === 1 ? 'sobrante' : 'sobrantes', sub: 'Lo que ninguna meta pide' })}</div>
    <div class="iv-dates">${icon('session')}<p><span>${dates}</span> ${none ? `<span>${none === 1 ? '1 sin consultar cuenta como 0.' : `${num(none)} sin consultar cuentan como 0.`}</span>` : ''} <span>El platino es la venta más baja publicada, no una venta segura.</span></p>
      ${run ? `<span class="iv-run" id="iv-run">${`Van ${run.done} de ${run.total}`}</span><button class="btn small ghost" type="button" data-iv="stop" data-k="prices">${icon('stop')}<span>Detener</span></button>`
    : `<button class="btn small" type="button" data-iv="prices" data-k="prices"${d.go.length ? '' : ' disabled'}>${icon('refresh')}<span>${!d.go.length ? 'Precios al día' : d.go.length === 1 ? 'Consultar 1 precio' : `Consultar ${num(d.go.length)} precios`}</span></button>`}
      ${runText ? `<small role="status">${esc(runText)}</small>` : ''}</div>`;
}
async function prices() {
  if (run) return;
  const refs = due().go.map(x => x.ref); if (!refs.length) return;
  const me = run = { done: 0, total: refs.length, on: true }, alive = () => me.on && !!root?.isConnected && !root.closest('[hidden], .view:not(.active)');
  runText = ''; frame();
  const r = await runPlan({ total: refs.length, batches: [{ refs, label: '' }] }, { ask: ref => priceOf(ref, false, alive, false, { log: false }), alive, onStep: s => {
    me.done = s.done + s.failed; const el = $('#iv-run'); if (el) el.textContent = `Van ${me.done} de ${me.total}`;
    if (me.done % 8 === 0) { calc(); later(patch); }
  } }).catch(() => ({ text: 'No se pudo consultar warframe.market ahora.' }));
  run = null; runText = r.text || `Se detuvo: se consultaron ${me.done} de ${me.total}.`;
  calc(); later(patch);
}

/* ---------- lo de arriba de cada pestaña ---------- */
function topHtml() { return { parts: partsTop, res: resTop, relics: () => sellTop('relic'), other: () => sellTop('mod') }[iui.tab]?.() || ''; }
function partsTop() { return seenHtml() + coverHtml() + adviceHtml(); }

/** Lo que salió en tus fisuras antes de la 1.9 y no quedó en ningún lado: se suma con un toque, después de revisarlo. Lo de ahora se guarda solo (recordReward). */
function fresh() {
  const from = Number(store.setting('invFrom')) || 0, by = new Map();
  for (const h of store.data.history || []) {
    if (h.marked || h.to || !h.pu || !(h.t > from)) continue;
    const r = M.at.get('part:' + (rewardTarget(h.pu)?.part || h.pu)); if (!r || r.spare) continue;   // si ya la pusiste a la venta, no se cuenta otra vez
    const x = by.get(r.id) || by.set(r.id, { r, q: 0, ts: [] }).get(r.id); x.q++; x.ts.push(h.t);
  }
  return [...by.values()];
}
const seenOff = new Set();
function seenHtml() {
  const l = fresh(); if (!l.length) return '';
  const on = l.filter(x => !seenOff.has(x.r.id)).length;
  return `<section class="af-panel iv-seen"><h2>${icon('reward')}<span>Salieron en tus fisuras</span></h2><p class="iv-hint">No eran de tus metas y no están sumadas aquí. Quita las que ya contaste o vendiste.</p>
    <div class="iv-picks">${l.map(({ r, q }) => `<label class="iv-ch"><input type="checkbox" data-seen="${esc(r.id)}" data-k="seen:${esc(r.id)}"${seenOff.has(r.id) ? '' : ' checked'}><span data-no-tr>${esc(r.n)}${q > 1 ? ` ×${q}` : ''}</span></label>`).join('')}</div>
    <div class="iv-acts"><button class="btn small" type="button" data-iv="seen" data-k="seen-add"${on ? '' : ' disabled'}>${icon('plus')}<span>Sumar a mi inventario</span></button><button class="btn small ghost" type="button" data-iv="unseen" data-k="seen-no">Ya están contadas</button></div></section>`;
}
/** Piezas sueltas que una meta está pidiendo. */
function coverHtml() {
  if (!M.cover.length) return '';
  return `<section class="af-panel iv-cover"><h2>${icon('goals')}<span>Tus metas piden piezas que ya tienes</span></h2><ul>${M.cover.slice(0, 6).map(g => `<li><span><b data-no-tr>${esc(g.i.n)}</b> <br><small>${raw([...g.parts, ...g.spare].map(p => p.n).join(' · '))}</small>${g.spare.length ? ` · <small>${g.spare.length === 1 ? 'Una está en tu lista de venta.' : `${g.spare.length} están en tu lista de venta.`}</small>` : ''}</span><button class="btn small" type="button" data-iv="use" data-of="${esc(g.i.u)}" data-k="use:${esc(g.i.u)}">${icon('check')}<span>Apartar para la meta</span></button></li>`).join('')}</ul></section>`;
}
function adviceHtml() {
  const by = { plat: [], ducats: [], ask: [] };
  for (const r of M.mine) { const v = r.k === 'part' && core.verdict(r, M.rate); if (v) by[v.v].push({ r, v }); }
  const n = l => l.reduce((s, x) => s + x.r.free, 0), sum = (l, k) => l.reduce((s, x) => s + (x.v[k] || 0) * x.r.free, 0);
  by.plat.sort((a, b) => (b.v.pl || 0) * b.r.free - (a.v.pl || 0) * a.r.free); by.ducats.sort((a, b) => b.v.duc * b.r.free - a.v.duc * a.r.free);
  if (!by.plat.length && !by.ducats.length && !by.ask.length) return '';
  const col = (k, title, ico, total, none) => `<div class="iv-col" data-v="${k}"><h3>${icon(ico)}<span>${title}</span></h3>${by[k].length ? `<p class="iv-big">${total}</p><ol>${by[k].slice(0, 3).map(({ r, v }) => `<li>${pic(r.img, 'forma', ' sm')}<span><b data-no-tr>${esc(r.n)}${r.free > 1 ? ` ×${r.free}` : ''}</b><small>${reasons(v, r).slice(0, 1).map(esc).join('')}</small></span></li>`).join('')}</ol><button class="link" type="button" data-iv="only" data-v="${k}" data-k="only:${k}">${by[k].length === 1 ? 'Verla en la lista' : `Ver las ${num(by[k].length)} en la lista`}</button>` : `<p class="iv-hint">${none}</p>`}</div>`;
  return `<section class="af-panel iv-adv"><h2>${icon('trade')}<span>Qué conviene con lo que te sobra</span></h2><div class="iv-cols">
      ${col('plat', 'Vender por platino', 'plat', `<span>${`${num(Math.round(sum(by.plat, 'pl')))} pl`}</span> <small>${n(by.plat) === 1 ? '1 pieza' : `${num(n(by.plat))} piezas`}</small>`, 'Nada por ahora.')}
      ${col('ducats', 'Cambiar por ducados', 'ducat', `<span>${`${num(sum(by.ducats, 'duc'))} ducados`}</span> <small>${n(by.ducats) === 1 ? '1 pieza' : `${num(n(by.ducats))} piezas`}</small>`, 'Nada por ahora.')}</div>
    <div class="iv-rule"><label for="iv-rate">Cambiar por ducados desde</label><input id="iv-rate" type="number" min="${core.RATE.min}" max="${core.RATE.max}" step="1" value="${M.rate}" data-k="rate"><span>ducados por platino</span><small>Es una regla tuya, no un dato del juego: súbela si prefieres platino.</small></div>
    ${by.ask.length ? `<p class="iv-need">${icon('info')}<span>${by.ask.length === 1 ? 'A 1 le falta precio: hasta consultarlo no se recomienda nada.' : `A ${num(by.ask.length)} les falta precio: hasta consultarlo no se recomienda nada.`}</span></p>` : ''}</section>`;
}
/** Lo mismo para reliquias y mods: aquí no hay ducados, solo vender lo que no te hace falta. */
function sellTop(k) {
  const l = M.mine.filter(r => r.k === k).flatMap(core.units).filter(r => r.free > 0 && r.ref), ask = l.filter(r => !r.pl), sell = l.filter(r => r.pl?.p > 0).sort((a, b) => b.pl.p * b.free - a.pl.p * a.free); if (!l.length) return '';
  const n = sell.reduce((s, r) => s + r.free, 0), sum = sell.reduce((s, r) => s + r.pl.p * r.free, 0), name = r => (r.rank ? `${r.n} · ${rankText(r, r.rank)}` : r.n);
  return `<section class="af-panel iv-adv"><h2>${icon('trade')}<span>${k === 'mod' ? 'Qué vender de tus repetidos' : 'Qué reliquias puedes vender'}</span></h2>
    ${sell.length ? `<div class="iv-col" data-v="plat"><p class="iv-big"><span>${`${num(Math.round(sum))} pl`}</span> <small>${n === 1 ? 'por 1' : `por ${num(n)}`}</small></p><ol>${sell.slice(0, 5).map(r => `<li>${pic(r.img, k === 'mod' ? 'mods' : 'relics', ' sm')}<span><b data-no-tr>${esc(name(r))}${r.free > 1 ? ` ×${num(r.free)}` : ''}</b><small>${`${num(r.pl.p)} pl cada uno`}</small></span></li>`).join('')}</ol></div>` : ''}
    <p class="iv-hint">${k === 'mod' ? 'De cada uno te quedas con el de mayor rango. Si vas a subir un arcano, guarda sus copias: cada rango gasta varias.' : 'Son las intactas que no traen nada de tus metas. Abrirlas también puede darte piezas para vender.'}</p>
    ${ask.length ? `<p class="iv-need">${icon('info')}<span>${ask.length === 1 ? 'A 1 le falta precio: hasta consultarlo no se recomienda nada.' : `A ${num(ask.length)} les falta precio: hasta consultarlo no se recomienda nada.`}</span></p>` : ''}</section>`;
}
function resTop() {
  const R = M.res; if (!R.goals.length) return `<section class="af-panel"><p class="iv-hint">Marca algo como «Me falta» en el Arsenal y aquí verás cuánto pide, cuánto tienes y cuánto te falta.</p></section>`;
  const short = R.list.filter(r => r.short).length, ok = R.goals.filter(g => g.ok).length;
  return `<section class="af-panel iv-plan"><h2>${icon('foundry')}<span>Recursos para tus metas</span></h2>
    <p class="iv-big"><span>${!R.list.length ? 'Tus metas no piden recursos.' : short ? `${short === 1 ? 'Te falta' : 'Te faltan'} ${num(short)} de ${num(R.list.length)} recursos` : 'Tienes todos los recursos'}</span></p>
    <ul class="iv-lines"><li><span>${R.goals.length === 1 ? (ok ? 'Alcanza para tu meta.' : 'Todavía no alcanza para tu meta.') : ok === 1 ? `Alcanza para 1 de tus ${num(R.goals.length)} metas, contada por separado.` : `Alcanza para ${num(ok)} de tus ${num(R.goals.length)} metas, cada una por separado.`}</span></li>
      ${R.plan.length ? `<li><span>Juntas te salen estas, en este orden:</span> ${raw(R.plan.slice(0, 5).map(i => i.n).join(' · '))}${R.plan.length > 5 ? ` <span>${`y ${R.plan.length - 5} más`}</span>` : ''}</li>` : ''}
      ${R.credits ? `<li><span>${`Construirlas cuesta ${num(R.credits)} créditos en total.`}</span></li>` : ''}
      ${R.weapons.length ? `<li><span>También se gastan estas armas:</span> ${R.weapons.map(w => `<button class="link" type="button" data-iv="openu" data-of="${esc(w.i.u)}">${raw(w.i.n + (w.q > 1 ? ` ×${w.q}` : ''))}</button> <small>${w.have ? 'La tienes' : 'No la tienes'}</small>`).join(' · ')}</li>` : ''}</ul>
    <p class="iv-hint">Lo que no has escrito cuenta como 0. Solo se cuentan los recursos: las piezas van en su pestaña.</p></section>`;
}

/* ---------- barra de búsqueda y filtros ---------- */
function barHtml() {
  const f = iui[iui.tab], HAVE = [['mine', 'Lo que tengo'], ['all', 'Todo el juego']], hint = { parts: 'Buscar pieza o warframe…', sets: 'Buscar set…', relics: 'Buscar reliquia (ej. Axi R1)…', res: 'Buscar recurso…', other: 'Buscar mod o arcano…' }[iui.tab];
  const F = {
    parts: () => pick('have', 'Mostrar', HAVE, haveOf('parts')) + pick('kind', 'Tipo', [['prime', 'Prime'], ['rest', 'No prime'], ['all', 'Todas']], f.kind) + pick('v', 'Qué conviene', [['all', 'Todo'], ['plat', 'Vender'], ['ducats', 'Ducados'], ['ask', 'Sin precio']], f.v)
      + pick('by', 'Ordenar', [['pl', 'Platino'], ['duc', 'Ducados'], ['ratio', 'Ducados por platino'], ['q', 'Cantidad'], ['free', 'Sobrantes'], ['n', 'Nombre']], f.by) + check('free', 'Me sobran', f.free) + check('goal', 'De mis metas', f.goal),
    sets: () => pick('show', 'Mostrar', [['all', 'Todos'], ['full', 'Completos'], ['free', 'Completos que sobran'], ['near', 'Les falta 1 pieza']], f.show) + pick('by', 'Ordenar', [['n', 'Más completos'], ['pl', 'Platino'], ['duc', 'Ducados'], ['name', 'Nombre']], f.by),
    relics: () => pick('have', 'Mostrar', HAVE, haveOf('relics')) + pick('era', 'Era', [['all', 'Todas'], ...ERAS.map(e => [e, e])], f.era) + pick('by', 'Ordenar', [['era', 'Era'], ['q', 'Cantidad'], ['pl', 'Platino'], ['n', 'Nombre']], f.by),
    res: () => pick('show', 'Mostrar', [['goals', 'De mis metas'], ['short', 'Me faltan'], ['mine', 'Lo que tengo'], ['all', 'Todos']], resShow()) + pick('by', 'Ordenar', [['short', 'Lo que falta'], ['q', 'Cantidad'], ['n', 'Nombre']], f.by),
    other: () => pick('have', 'Mostrar', HAVE, haveOf('other')) + pick('kind', 'Tipo', [['all', 'Todos'], ['mod', 'Mods'], ['arc', 'Arcanos'], ['sale', 'Lo demás a la venta']], f.kind) + pick('by', 'Ordenar', [['pl', 'Platino'], ['q', 'Cantidad'], ['n', 'Nombre']], f.by),
  }[iui.tab]();
  const c = clearable(iui.tab);
  return `<div class="iv-bar"><label class="iv-in">${icon('search')}<input id="iv-q" data-k="iv-q" type="search" value="${esc(iui.q)}" placeholder="${hint}" aria-label="Buscar en tu inventario" autocomplete="off" spellcheck="false"></label>${F}
    ${c.label ? `<button class="btn small ghost iv-clear" type="button" id="iv-empty-btn" data-iv="empty" data-k="empty"${c.n ? '' : ' disabled'}>${icon('trash')}<span>${c.label}</span></button>` : ''}</div>
    <p class="iv-hint">${iui.tab === 'sets' ? 'Se cuentan todas tus piezas: sueltas, apartadas, marcadas y a la venta.' : 'Toca − y +, o escribe la cantidad. También sirven las flechas ↑ ↓ y escribir +5 para sumar.'}</p>`;
}
function noneHtml() {
  const wide = ['parts', 'relics', 'other'].includes(iui.tab) && haveOf(iui.tab) !== 'all', all = iui.tab === 'res' && resShow() !== 'all';
  if (iui.q && (wide || all)) return emptyState({ title: 'No lo tienes anotado', text: 'Búscalo en todo el juego para agregarlo.', action: { id: 'iv-wide', text: 'Buscar en todo el juego' } });
  if (iui.tab === 'sets' && !iui.q && iui.sets.show === 'all') return emptyState({ title: 'Aún no hay piezas prime', text: 'En cuanto anotes una, aquí verás cuánto le falta a su set.', action: { id: 'iv-toparts', text: 'Ir a Piezas prime' } });
  return emptyState({ title: 'Nada con ese filtro', text: 'Prueba con otro nombre o quita filtros.', action: { id: 'iv-reset', text: 'Quitar filtros' } });
}

/* ---------- vaciar ---------- */
function clearable(tab) {
  const d = store.data, size = o => Object.values(o || {}).reduce((s, n) => s + n, 0);
  if (tab === 'parts') return { label: 'Vaciar sueltas', n: size(d.stock), boxes: ['stock'], done: 'Vaciaste tus piezas sueltas', lines: [size(d.stock) === 1 ? 'Se quita 1 pieza suelta.' : `Se quitan ${num(size(d.stock))} piezas sueltas.`, 'No se tocan las marcadas en tus metas ni tu lista de venta.'] };
  if (tab === 'relics') return { label: 'Vaciar reliquias', n: size(d.relics), boxes: ['relics', 'relicRef'], done: 'Vaciaste tus reliquias', lines: [size(d.relics) === 1 ? 'Se quita 1 reliquia.' : `Se quitan ${num(size(d.relics))} reliquias, de todos los refinamientos.`] };
  if (tab === 'res') return { label: 'Vaciar recursos', n: Object.keys(d.res || {}).length, boxes: ['res'], done: 'Vaciaste tus recursos', lines: [Object.keys(d.res || {}).length === 1 ? 'Se quita la cantidad de 1 recurso.' : `Se quitan las cantidades de ${num(Object.keys(d.res || {}).length)} recursos.`] };
  if (tab === 'other') return { label: 'Vaciar mods y arcanos', n: size(d.mods), boxes: ['mods'], done: 'Vaciaste tus mods y arcanos', lines: [size(d.mods) === 1 ? 'Se quita 1 mod o arcano.' : `Se quitan ${num(size(d.mods))} mods y arcanos, de todos los rangos.`, 'No se toca tu lista de venta.'] };
  return { n: 0 };
}
async function empty() {
  const c = clearable(iui.tab); if (!c.n) return;
  if (!(await ask({ title: `¿${c.label}?`, lines: [...c.lines, 'Puedes deshacerlo aquí mismo o con Ctrl+Z.'], yes: c.label, no: 'Cancelar' }))) return;
  for (const b of c.boxes) { store.undo.note(b); store.data[b] = {}; }
  store.save(); emptied = { text: c.done, g: store.undo.last() };
  paint(); hooks.toast(c.done); land();
}
/** Se queda a la vista hasta que cambies otra cosa. */
function undoHtml() {
  if (emptied && store.undo.last() !== emptied.g) emptied = null;
  return emptied ? `<div class="iv-undone" role="status">${icon('info')}<span>${emptied.text}</span><button class="btn small" type="button" data-iv="undo" data-k="undo">${icon('undo')}<span>Deshacer</span></button></div>` : '';
}

/* ---------- cómo se llena ---------- */
const WAYS = () => [
  ['edit', 'A mano', 'Busca la pieza, la reliquia, el recurso o el mod y escribe cuántos tienes.', 'hand', 'Agregar a mano'],
  ['reward', 'Con tus fisuras', store.setting('eelog') ? 'El lector de EE.log está encendido. Si juegas solo, lo que salga se guarda aquí o en tu meta; en escuadrón tocas la que elegiste.' : 'Enciende el lector de EE.log. Si juegas solo, lo que salga se guarda aquí o en tu meta; en escuadrón tocas la que elegiste.', 'settings', 'Ver el lector'],
  ['download', 'Carga rápida', 'Lee en el juego los warframes, armas y compañeros que ya construiste. Si pegas una lista, también anota piezas, reliquias, recursos, mods y arcanos con su cantidad.', 'collect', 'Abrir Carga rápida'],
  ['account', 'Tu perfil', 'Trae tu rango y lo que has subido. No trae piezas, reliquias, mods ni recursos.', 'account', 'Ir a Mi cuenta'],
];
const waysHtml = () => `<div class="iv-ways">${WAYS().map(([ico, title, text, go, btn], k) => `<div class="iv-way">${icon(ico)}<b>${title}</b><p>${text}</p><button class="btn small${k ? ' ghost' : ''}" type="button" data-iv="way" data-go="${go}" data-k="way:${go}">${btn}</button></div>`).join('')}</div>
  <p class="iv-need">${icon('info')}<span><span>Warframe no ofrece una forma oficial de leer tu inventario, y Alfa Fang no toca la memoria del juego ni pide tu contraseña.</span> <span>Aquí solo está lo que marcas o escribes. Si vendes algo en el juego, toca «Anotar venta» en su tarjeta: se guarda en tu historial y se descuenta de aquí.</span></span></p>`;
const howHtml = () => `<section class="af-panel iv-first"><h2>${icon('collection')}<span>Tu inventario está vacío</span></h2><p class="iv-hint">Anota lo que tienes y verás cuánto vale, qué sets completas, qué vender y qué te falta para tus metas.</p>${waysHtml()}</section>`;
const howFold = () => `<details class="iv-fold"><summary data-k="how">Cómo se llena y qué no se puede leer solo</summary>${waysHtml()}</details>`;

/* ---------- eventos ---------- */
function goTab(k) { if (iui.tab !== k) Object.assign(iui, { tab: k, q: '', n: PAGE }); paint(); $('#iv-t-' + k)?.focus({ preventScroll: true }); }
const reset = () => { iui.q = ''; iui.n = PAGE; Object.assign(iui.parts, { have: null, kind: 'prime', v: 'all', free: false, goal: false }); iui.sets.show = 'all'; Object.assign(iui.relics, { have: null, era: 'all' }); Object.assign(iui.other, { have: null, kind: 'all' }); iui.res.show = null; iui.sug = {}; };
const ownerOf = id => { const r = M.at.get(id); return r?.i?.u || (r?.of?.find(o => store.status(o.i.u) === 'want') || r?.of?.[0])?.i.u; };
const ACT = {
  inc: d => bump(d.key, +d.step), dec: d => bump(d.key, -d.step),
  market: d => hooks.market(M.at.get(d.of).ref), open: d => hooks.open(ownerOf(d.of)), openu: d => hooks.open(d.of), relic: d => hooks.relic(M.at.get(d.of).n),
  more: () => { const from = more(); $$('#iv-list > [data-id]')[from]?.querySelector('button, input')?.focus({ preventScroll: true }); },
  prices, stop: () => { if (run) run.on = false; }, empty, undo: () => { emptied = null; hooks.undo(); land(); },
  refine: d => { const r = M.at.get(d.of); if (store.refineRelic(r.n, +d.ref, 1)) after(`${r.n} · ${REFINE_LABEL[d.ref]}: ${r.split[d.ref] + 1}`); },
  sell: d => {
    const r = M.at.get(d.of), go = r.k === 'mod' ? r.at.filter(x => x.free && x.ref) : [{ free: r.k === 'part' ? Math.min(r.stock, r.free) : r.free, ref: r.ref, rank: 0 }].filter(x => x.free && x.ref); if (!go.length) return;
    for (const x of go) {
      if (r.k === 'part') store.addQty('stock', r.u, -x.free); else if (r.k === 'relic') store.setRelicRef(r.n, 0, r.split[0] - x.free); else store.addQty('mods', core.modKey(r.u, x.rank), -x.free);
      addSpare({ slug: x.ref, n: x.rank ? `${r.n} · rango ${x.rank}` : r.n, img: r.img }, x.free);
    }
    after('', () => $(`#iv-list > [data-id="${CSS.escape(r.id)}"] [data-qty]`)?.focus({ preventScroll: true })); hooks.toast('Pasó a tu lista de venta en Market');
  },
  use: d => {
    const g = M.cover.find(x => x.i.u === d.of); if (!g) return;
    let n = store.useStock(g.i.u, g.parts);
    for (const p of g.spare) { setSpareQty(p.ref, store.data.spare.find(s => s.slug === p.ref).q - p.q); store.togglePart(g.i.u, p.u); n++; }
    hooks.toast(n === 1 ? 'Apartaste 1 pieza para tu meta' : `Apartaste ${n} piezas para tu meta`); hooks.refresh(); land();
  },
  only: d => { Object.assign(iui.parts, { have: 'mine', kind: 'all', v: d.v, free: false, goal: false }); iui.q = ''; iui.n = PAGE; paint(); $('#iv-bar')?.scrollIntoView({ block: 'start' }); },
  seen: () => {
    const l = fresh().filter(x => !seenOff.has(x.r.id)); if (!l.length) return;
    store.undo.note('settings', 'invFrom');
    for (const { r, q } of l) store.addQty('stock', r.u, q);
    store.tagHistory(new Set(l.flatMap(x => x.ts)), { to: 'stock' });
    store.setSetting('invFrom', Date.now()); seenOff.clear(); paint(); hooks.toast(l.length === 1 ? 'Sumaste 1 pieza' : `Sumaste ${l.length} piezas distintas`); land();
  },
  unseen: () => { store.undo.note('settings', 'invFrom'); store.setSetting('invFrom', Date.now()); seenOff.clear(); paint(); hooks.toast('Listo: esas ya no se ofrecen'); land(); },
  way: d => { if (d.go === 'collect') return hooks.collect(); if (d.go !== 'hand') return hooks.go(d.go); reset(); if (!['parts', 'relics', 'res', 'other'].includes(iui.tab)) iui.tab = 'parts'; if (iui.tab === 'res') iui.res.show = 'all'; else iui[iui.tab].have = 'all'; paint(); $('#iv-q')?.focus(); $('#iv-bar')?.scrollIntoView({ block: 'start' }); },
};
function bump(key, d) { const a = amount(key); if (a) put(key, Math.min(1e9, Math.max(0, a.now + d))); }
/** Guarda lo escrito. Lo que no se entiende se señala y no cambia nada. */
function commit(x) {
  const a = amount(x.dataset.qty); if (!a) return;
  const n = readQty(x.value, a.now); x.setAttribute('aria-invalid', n === null);
  if (n === null) { hooks.toast('Escribe un número entero, por ejemplo 12 o +5.'); return; }
  x.value = String(Math.min(1e9, n)); if (n === a.now) { x.defaultValue = x.value; return; }
  put(x.dataset.qty, Math.min(1e9, n)); x.defaultValue = x.value;
}
export function bindInventory(el, h) {
  root = el; hooks = { ...hooks, ...h }; let timer;
  el.addEventListener('pointerdown', () => { down = true; });
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, () => { if (down) setTimeout(() => { down = false; flush(); }, 0); });
  el.addEventListener('click', e => {
    const x = e.target.closest('button'); if (!x || !M) return;
    if (x.dataset.ivtab) return goTab(x.dataset.ivtab);
    if (x.id === 'iv-reset') { reset(); paint(); return $('#iv-q')?.focus(); }
    if (x.id === 'iv-wide') { if (iui.tab === 'res') iui.res.show = 'all'; else iui[iui.tab].have = 'all'; paint(); return $('#iv-q')?.focus(); }
    if (x.id === 'iv-toparts') { iui.parts.have = 'all'; return goTab('parts'); }
    ACT[x.dataset.iv]?.(x.dataset);
  });
  el.addEventListener('input', e => { if (e.target.id === 'iv-q') { iui.q = e.target.value; clearTimeout(timer); timer = setTimeout(() => { iui.n = PAGE; list(); }, 130); } });
  el.addEventListener('change', e => {
    const x = e.target, f = x.dataset.ivf;
    if (x.dataset.qty) return commit(x);
    if (x.dataset.modrank) { const id = x.dataset.modrank, k = x.value; if (!k) return; (iui.ranks[id] ??= []).push(+k); return after('', () => $(`[data-qty="${CSS.escape(`${id}#${k}`)}"]`)?.focus()); }
    if (x.dataset.seen) { if (x.checked) seenOff.delete(x.dataset.seen); else seenOff.add(x.dataset.seen); return frame(); }
    if (x.id === 'iv-rate') { const n = Math.round(Number(x.value)); store.setSetting('ducatRate', Math.min(core.RATE.max, Math.max(core.RATE.min, n || core.RATE.def))); calc(); x.value = M.rate; return later(patch); }
    if (f) { iui[iui.tab][f] = x.type === 'checkbox' ? x.checked : x.value; iui.n = PAGE; set($('#iv-bar'), barHtml()); list(); }
  });
  el.addEventListener('focusin', e => { if (e.target.dataset?.qty) e.target.select(); });
  el.addEventListener('keydown', e => {
    const x = e.target, d = x.dataset;
    if (d.qty) {
      const s = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (s) { e.preventDefault(); const a = amount(d.qty), n = readQty(x.value, a.now) ?? a.now; x.value = String(Math.max(0, n + s * d.step * (e.shiftKey ? 10 : 1))); commit(x); }
      if (e.key === 'Enter') { e.preventDefault(); commit(x); x.select(); }
      if (e.key === 'Escape') { e.stopPropagation(); x.value = x.defaultValue; x.removeAttribute('aria-invalid'); x.select(); }
    }
    if (d.ivtab) { const l = $$('[data-ivtab]').map(b => b.dataset.ivtab), k = l.indexOf(d.ivtab), to = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: l.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); goTab(l[(to + l.length) % l.length]); } }
  });
}
