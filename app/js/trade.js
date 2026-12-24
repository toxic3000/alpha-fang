// Market: busca cualquier cosa que se comercie, mira quién la vende y a cuánto, y lleva tus precios.
// Solo lee warframe.market (datos públicos); no publica ni compra nada. Los precios salen de market.js.
import { store } from './store.js';
import { ensureIndex, slugSync, itemOf, itemById, allItems, priceOf, lastQuote, ordersOf, statsOf, setOf, recentOrders, priceHistory, marketUrl } from './market.js';
import { baseOf, parseRef, refOf, variantLabel, subLabel, kindOf, weightOf, isOn, ofVariant, sorted, quote, breakdown, costOf, setOrParts, subOf, whisper, hot, series, average, GONE } from './market-core.js';
import { find } from './finder-core.js';
import { shoppingList } from './shopping.js';
import { copyText, openMarket } from './net.js';
import { span } from './plan-core.js';
import { lang, locale, t } from './i18n.js';
import { icon } from './icons.js';
import { renderLedger, bindLedger, ledgerBtn } from './ledger.js';

const IMG = 'https://cdn.warframestat.us/img/', ASSETS = 'https://warframe.market/static/assets/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => v.toLocaleString(locale());
const pl = v => (v == null ? '—' : `${num(v)} pl`);
const ago = ms => `hace ${span(Math.max(1, (Date.now() - ms) / 6e4))}`;
const web = (ref, text = 'Abrir en Warframe Market ↗', cls = 'btn small ghost') => `<a class="${cls}" href="${esc(marketUrl(ref))}" data-wfm="${esc(String(ref || '').split('@')[0])}" target="_blank" rel="noopener">${text}</a>`;

/** Lo que se ve en Market. tab: 'prices' o 'sales' (ledger.js); open: ref de la ficha abierta; rank: '0', 'max' o 'all'. */
export const tui = { tab: 'prices', q: '', open: null, rank: '0', sub: null, range: '90days', off: false, long: {}, back: [] };
let catalog = null, hooks = { toast() {}, open() {}, go() {} }, gen = 0;
const inMarket = () => !!$('#view-market')?.classList.contains('active'), showing = () => inMarket() && tui.tab === 'prices';
/** Cambia de pestaña sin volver a dibujar. */
function setTab(tab) {
  tui.tab = tab;
  for (const b of document.querySelectorAll('[data-mktab]')) { const on = b.dataset.mktab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
  $('#mk-prices').hidden = tab !== 'prices'; $('#ledger').hidden = tab !== 'sales';
}
/** Abre Market en «Precios» o en «Mis ventas». */
export function openMarketTab(tab) { setTab(tab); if (!inMarket()) return hooks.go('market'); renderMarket($('#market'), catalog); $('.main').scrollTop = 0; }

/* ---------- nombres e imágenes ---------- */
let names = null, pics = null, extra = null, entries = null, bySlug = null;
/** Nombres en español de todo el juego (también para buscar en español con la app en inglés) e imágenes de arcanos. */
function loadExtra() {
  const get = f => fetch(f).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return (extra ??= Promise.all([get('data/names-es.json'), get('data/arcanes.json')]).then(([es, ar]) => { names = es?.n || {}; for (const a of ar?.arcanes || []) if (a.img) (arcanePics[a.u] = a.img); pics = entries = bySlug = null; }));
}
const arcanePics = {};
/** Slug → nombre en español, a partir del catálogo: hay objetos con una ruta en el sitio y otra en el catálogo (Adaptación). */
function catalogNames() {
  if (bySlug || !names || !catalog || !itemById().size) return bySlug;
  bySlug = new Map();
  const add = (u, en) => { const n = names[u], s = n && slugSync(u, en); if (s && !bySlug.has(s)) bySlug.set(s, n); };
  for (const i of catalog.items) for (const p of i.parts || []) if (!p.res) add(p.u, p.efn);
  for (const x of [...catalog.items, ...(catalog.mods || [])]) add(x.u, x.en || x.n);
  return bySlug;
}
function esName(it) {
  const relic = /^(\S+ \S+) Relic$/.exec(it.n);
  if (relic) return `Reliquia ${relic[1]}`;
  const n = names?.[it.r] || catalogNames()?.get(it.s);
  return n && it.g.includes('set') && !/\bset\b/i.test(n) ? `${n} Set` : n || it.n;
}
const nameOf = it => (lang === 'es' ? esName(it) : it.n);
/** Nombre con su variante, para tus listas y avisos: «Sierra · rango 10». */
const fullName = (it, rank, sub) => [nameOf(it), variantLabel(it, rank, sub, true)].filter(Boolean).join(' · ');
function picOf(it) {
  if (!it) return null;
  if (!pics) {
    pics = { ...arcanePics };
    for (const i of catalog?.items || []) { pics[i.u] ??= i.img; for (const p of i.parts || []) if (!p.res) pics[p.u.replace(/Component$/, 'Blueprint')] ??= pics[p.u] = p.img || i.img; }
    for (const m of catalog?.mods || []) pics[m.u] ??= m.img;
    for (const r of catalog?.relics || []) pics[`${r.n} Relic`] = r.img;
  }
  return pics[it.r] || pics[it.n] || null;
}
export function pic(it, saved) {
  const n = picOf(it) || saved, src = n ? IMG + encodeURIComponent(n) : it?.th ? ASSETS + it.th.split('/').map(encodeURIComponent).join('/') : '';
  return src ? `<img src="${esc(src)}" alt="" loading="lazy">` : `<span class="mk-noimg" aria-hidden="true">${icon('market')}</span>`;
}
export function resetTradeIndex() { pics = entries = bySlug = null; }

/** Algo guardado en tus listas → {n: nombre, v: variante}. Sin la lista del sitio o sin los nombres, lo que se guardó. */
export function labelOf(s, quiet) {
  const it = itemOf(s.slug), v = parseRef(s.slug, it), [n, ...rest] = String(s.n || s.slug || '').split(' · ');
  return { n: it && (lang === 'en' || (names && catalog)) ? nameOf(it) : n, v: it ? variantLabel(it, v.rank, v.sub, quiet) : rest.join(' · ') };
}

/* ---------- tus listas ---------- */
const save = () => store.save();
export const pack = ref => { const it = itemOf(ref), v = parseRef(ref, it); return it ? { slug: ref, n: fullName(it, v.rank, v.sub), img: picOf(it) } : null; };
export function addSpare(c, q = 1) {
  const list = store.data.spare || [];
  store.undo.note('spare');
  store.data.spare = list.some(s => s.slug === c.slug) ? list.map(s => (s.slug === c.slug ? { ...s, q: s.q + q } : s)) : [...list, { slug: c.slug, n: c.n, img: c.img || null, q }];
  save();
}
export function setSpareQty(slug, q) {
  store.undo.note('spare');
  store.data.spare = (store.data.spare || []).map(s => s.slug === slug ? { ...s, q } : s).filter(s => s.q > 0);
  save();
}
export const isWatched = slug => (store.data.watch || []).some(w => w.slug === slug);
export function toggleWatch(c) {
  const list = store.data.watch || [];
  store.undo.note('watch');
  store.data.watch = isWatched(c.slug) ? list.filter(w => w.slug !== c.slug) : [...list, { slug: c.slug, n: c.n, img: c.img || null }];
  save();
}
/** Lo que salió de fisuras, no te hacía falta y no se ha contado en ningún lado (lo de versiones anteriores a la 1.9). */
function suggestions() {
  const have = new Set((store.data.spare || []).map(s => s.slug));
  const out = new Map(), from = Number(store.setting('invFrom')) || 0;
  for (const h of store.data.history || []) {
    if (h.marked || h.to || (h.pu && h.t <= from)) continue;   // ya está en una meta, en tu Inventario o en esta lista
    const slug = slugSync(h.pu || '', h.n);
    if (!slug || have.has(slug)) continue;
    if (out.has(slug)) { out.get(slug).ts.push(h.t); continue; }
    out.set(slug, { slug, n: h.n, ts: [h.t], why: h.u ? 'ya lo tenías' : 'no es de tus metas' });
  }
  return [...out.values()].slice(0, 8);
}

/* ---------- buscador ---------- */
let shown = [], at = -1;
/** Deja listos los nombres y la lista del sitio, para search() y pack(). Falla sin internet si nunca se bajó. */
export const tradeReady = () => Promise.all([ensureIndex(), loadExtra()]);
export function search(q) {
  entries ??= allItems().map(it => { const n = nameOf(it), other = [it.n, esName(it), kindOf(it), t(kindOf(it))].join(' '); return { t: n, hay: other, w: weightOf(it), it }; });
  return find(entries, q, 12).map(e => e.it.s);
}
const lately = () => (store.setting('marketSeen') || []).filter(r => itemOf(r)).slice(0, 6);
function optionHtml(ref, k) {
  const it = itemOf(ref), v = parseRef(ref, it), n = nameOf(it), q = lastQuote(ref), vl = variantLabel(it, v.rank, v.sub, true);
  return `<div class="mk-opt ${k === at ? 'on' : ''}" role="option" id="mk-o${k}" aria-selected="${k === at}" data-open="${esc(ref)}">${pic(it)}
    <span class="mk-on"><b data-no-tr>${esc(n)}</b><small>${[`<span>${kindOf(it)}</span>`, vl && `<span>${esc(vl)}</span>`, n !== it.n && `<span data-no-tr>${esc(it.n)}</span>`].filter(Boolean).join(' · ')}</small></span>
    ${q?.sell != null ? `<span class="mk-op">${pl(q.sell)}</span>` : ''}
    <a class="mk-oweb" href="${esc(marketUrl(ref))}" data-wfm="${esc(it.s)}" tabindex="-1" aria-hidden="true" title="Abrir en Warframe Market">↗</a></div>`;
}
function closeList() { const el = $('#mk-results'); if (!el) return; el.hidden = true; el.innerHTML = ''; shown = []; at = -1; const i = $('#mk-q'); i.setAttribute('aria-expanded', 'false'); i.removeAttribute('aria-activedescendant'); }
let asked = 0;
async function openList() {
  const el = $('#mk-results'), input = $('#mk-q'), my = ++asked;
  const note = h => { el.innerHTML = `<div class="mk-onote" role="presentation">${h}</div>`; el.hidden = false; shown = []; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  try {
    if (!itemById().size) note('Cargando la lista de warframe.market…');
    await Promise.all([ensureIndex(), loadExtra()]);
  } catch {
    if (my === asked && document.activeElement === input) note(`<span>No se pudo conectar con warframe.market ahora.</span> ${web('', 'Buscar en Warframe Market ↗')}`);
    return;
  }
  if (my !== asked || document.activeElement !== input) return;   // siguió escribiendo o ya se fue
  const q = input.value.trim();
  shown = q ? search(q) : lately();
  at = q && shown.length ? 0 : -1;
  if (!shown.length) return q ? note(`<span>Nada que se comercie con ese nombre.</span> ${web('', 'Buscar en Warframe Market ↗')}`) : closeList();
  drawList(q);
}
function drawList(q = $('#mk-q').value.trim()) {
  const el = $('#mk-results'), input = $('#mk-q');
  el.innerHTML = `${q ? '' : '<div class="mk-onote" role="presentation"><small>Vistos hace poco</small></div>'}${shown.map(optionHtml).join('')}
    <div class="mk-ofoot" role="presentation"><span>↑ ↓ para moverte · Enter para ver precios · Ctrl + Enter abre Warframe Market</span></div>`;
  el.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  if (at >= 0) input.setAttribute('aria-activedescendant', 'mk-o' + at); else input.removeAttribute('aria-activedescendant');
  el.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
}

/* ---------- abrir y cerrar una ficha ---------- */
let toTitle = null;   // al dibujar la ficha, el foco pasa a su título si sigue donde estaba al pedirla
function select(ref) {
  const it = itemOf(ref), v = parseRef(ref, it);
  Object.assign(tui, { open: ref, rank: v.rank === it?.m && it?.m ? 'max' : v.rank ? 'all' : '0', sub: v.sub, long: {}, off: false });
}
/** Abre la ficha de un objeto dentro de la app (ref: slug, o slug con su variante). */
export function openItem(ref, stay) {
  if (tui.open && tui.open !== ref && !stay) tui.back.push(tui.open);
  setTab('prices');
  closeList(); $('#mk-q').value = '';
  select(ref);
  store.setSetting('marketSeen', [ref, ...(store.setting('marketSeen') || []).filter(x => x !== ref)].slice(0, 12));
  toTitle = document.activeElement;
  if (!inMarket()) return hooks.go('market');   // al llegar se dibuja sola
  renderMarket($('#market'), catalog);
  $('.main').scrollTop = 0;
}
function closeItem(all) {
  const prev = all ? null : tui.back.pop();
  if (all) tui.back = [];
  if (prev) return openItem(prev, true);
  tui.open = toTitle = null;
  renderMarket($('#market'), catalog);
  $('.main').scrollTop = 0; $('#mk-q').focus({ preventScroll: true });
}

/* ---------- precios en pantalla ---------- */
const priceCell = ref => `<div class="mk-p" data-price="${esc(ref)}"><b class="mk-sell">…</b><small class="mk-buy"></small></div>`;
function trend(ref, now) {
  const week = Date.now() - 7 * 864e5;
  const old = priceHistory(ref).find(p => p[0] >= week && p[1] != null);
  if (!old || now == null || old[1] === now) return '';
  const d = now - old[1];
  return ` <span class="mk-trend ${d > 0 ? 'up' : 'down'}" title="Desde ${new Date(old[0]).toLocaleDateString(locale())}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
}
/** q: precio, null si no se pudo consultar o GONE si ya no está en el sitio; old: no se pudo consultar y es el último que se vio. */
function paintPrice(cell, q, old) {
  const b = cell.querySelector('.mk-sell'), s = cell.querySelector('.mk-buy');
  if (q === GONE) { b.innerHTML = '<span class="mk-none">Ya no está en el sitio</span>'; s.textContent = ''; return; }
  if (!q) { b.textContent = 'Sin conexión'; s.textContent = ''; return; }
  b.innerHTML = q.sell == null ? '<span class="mk-none">Nadie lo vende</span>' : `${pl(q.sell)}${trend(cell.dataset.price, q.sell)}`;
  s.textContent = old ? ago(q.t) : q.buy != null ? `compran a ${num(q.buy)}` : '';
}
const retired = ref => itemById().size > 0 && !itemOf(ref);   // con la lista cargada, lo que no está ya no se vende ahí
/** Cómo salió una consulta: {n: precios, bad: cuántos no se pudieron, stop: si te fuiste antes de que acabara}. */
const sumUp = (...l) => l.reduce((a, r) => (r ? { n: a.n + r.n, bad: a.bad + r.bad, stop: a.stop || r.stop } : a), { n: 0, bad: 0, stop: false });
/**
 * Llena los precios de `root` de uno en uno. Se detiene si `alive` dice que ya no se ve.
 * done(got, fin, now): got trae los precios que hay, también los viejos; now, las refs que sí se pudieron consultar.
 */
async function fill(root, alive, fresh, done) {
  const cells = [...root.querySelectorAll('[data-price]')], refs = [...new Set(cells.map(c => c.dataset.price))].filter(r => !retired(r)), got = {}, now = new Set();
  let bad = 0;
  for (const c of cells) { if (retired(c.dataset.price)) { paintPrice(c, GONE); continue; } const q = lastQuote(c.dataset.price); if (q) { got[c.dataset.price] = q; paintPrice(c, q, Date.now() - q.t > 36e5); } }
  done?.(got, !refs.length, now);
  for (const ref of refs) {
    let q = null, old = false;
    try { q = await priceOf(ref, fresh, alive); now.add(ref); }
    catch (e) {
      if (e.message === GONE) return { n: refs.length, bad, stop: true };
      if (/(status code|respondió) 404\b/.test(e.message || e)) { q = GONE; delete got[ref]; } else { q = lastQuote(ref); old = true; bad++; }
    }
    if (!alive()) return { n: refs.length, bad, stop: true };
    if (q && q !== GONE) got[ref] = q;
    for (const c of cells) if (c.dataset.price === ref) paintPrice(c, q, old);
    done?.(got, ref === refs.at(-1), now);
  }
  return { n: refs.length, bad, stop: false };
}

/* ---------- pantalla inicial ---------- */
function spark(pts) {
  const v = pts.map(p => p[1]).filter(x => x != null);
  if (v.length < 2) return '<span class="mk-spark empty">Aún sin historial</span>';
  const lo = Math.min(...v), hi = Math.max(...v), w = 120, h = 30;
  const xy = v.map((y, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 3 - (hi === lo ? .5 : (y - lo) / (hi - lo)) * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg class="mk-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${xy}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
const openBtn = (ref, n, small) => `<button class="mk-link" data-open="${esc(ref)}" data-k="n:${esc(ref)}"><b data-no-tr>${esc(n)}</b>${small ? `<small>${small}</small>` : ''}</button>`;
const nameHtml = s => { const l = labelOf(s); return openBtn(s.slug, l.n, esc(l.v)); };

/** Piezas que faltan en tus metas y se pueden comprar, juntas si varias metas piden la misma. */
function goalParts() {
  const { goals, rows } = shoppingList(catalog), by = new Map();
  for (const { i, p } of [...rows.relic, ...rows.mission, ...rows.market]) {
    const slug = slugSync(p.u, p.efn);
    if (!slug) continue;
    const r = by.get(slug) || { ref: slug, q: 0, for: new Set() };
    r.q += p.q || 1; r.for.add(i.n); by.set(slug, r);
  }
  for (const i of goals) if (!(i.parts || []).length && store.status(i.u) === 'want') { const slug = slugSync(i.u, i.en || i.n); if (slug && !by.has(slug)) by.set(slug, { ref: slug, q: 1, for: new Set([i.n]) }); }
  return { goals, list: [...by.values()] };
}
const FEW = 6;
function goalsHtml() {
  if (!itemById().size) return '';
  const { goals, list } = goalParts();
  if (!goals.length) return '<p class="muted">Marca en el Arsenal algo como «Me falta» y aquí verás cuánto cuesta cada pieza que te falta.</p><button class="btn small ghost" data-go="arsenal">Ir al Arsenal</button>';
  if (!list.length) return '<p class="muted">Lo que te falta en tus metas no se comercia entre jugadores, o ya lo juntaste.</p>';
  const see = tui.long.goals ? list.slice(0, 40) : list.slice(0, FEW);
  return `<div class="mk-list">${see.map(g => { const it = itemOf(g.ref); return `
    <div class="mk-row goal">${pic(it)}<div class="mk-name">${openBtn(g.ref, nameOf(it), `<span>Para</span> <span data-no-tr>${esc([...g.for].join(', '))}</span>`)}</div><span class="mk-need">×${g.q}</span>${priceCell(g.ref)}</div>`; }).join('')}</div>
    <p class="mk-under"><span id="mk-gsum"></span>${list.length > FEW ? ` <button class="link" data-long="goals" data-k="l:goals">${tui.long.goals ? 'Ver menos' : `Ver las ${list.length}`}</button>` : ''}</p>`;
}
/** Lo que tienes suelto en tu Inventario y todavía no pusiste a la venta. */
const looseHtml = () => { const n = hooks.loose?.() || 0; return n ? `<p class="mk-loose">${icon('inventory')}<span>${n === 1 ? 'Tienes 1 pieza suelta que ninguna meta pide.' : `Tienes ${num(n)} piezas sueltas que ninguna meta pide.`}</span> <button class="btn small ghost" data-goto="inventory:free" data-k="loose">Ver qué conviene</button></p>` : ''; };
const spareHtml = () => {
  const spare = store.data.spare || [], sug = suggestions();
  return `${spare.length ? '<div class="mk-sum"><div><small>Lo que te sobra vale</small><b id="mk-total">…</b><span class="muted" id="mk-fast"></span></div></div>' : ''}
    ${sug.length ? `<div class="mk-sugg"><small>De tu historial de fisuras:</small>${sug.map(s => `<button class="chip" data-sugg="${esc(s.slug)}" data-n="${esc(s.n)}" title="${s.why}">+ <span data-no-tr>${esc(s.n)}${s.ts.length > 1 ? ` ×${s.ts.length}` : ''}</span></button>`).join('')}</div>` : ''}
    ${looseHtml()}
    <div class="mk-list" id="mk-spare">${spare.length ? spare.map(s => `
      <div class="mk-row" data-row="${esc(s.slug)}">${pic(itemOf(s.slug), s.img)}
        <div class="mk-name">${nameHtml(s)}</div>
        <div class="mk-qty"><button class="btn small ghost" data-qty="-1" data-k="m:${esc(s.slug)}" aria-label="Uno menos">−</button><span>${esc(num(s.q))}</span><button class="btn small ghost" data-qty="1" data-k="p:${esc(s.slug)}" aria-label="Uno más">+</button></div>
        ${priceCell(s.slug)}<div class="mk-sub">…</div>${ledgerBtn(s.slug, { text: 'Ya lo vendí', cls: 'lg-sold' })}${web(s.slug, '↗', 'btn small ghost mk-go')}
      </div>`).join('') : '<p class="muted">Aún no agregas nada. Busca arriba lo que te sobra, ábrelo y toca «+ Tengo de sobra».</p>'}</div>`;
};
const watchHtml = () => {
  const watch = store.data.watch || [];
  return `<div class="mk-list" id="mk-watch">${watch.length ? watch.map(w => `
      <div class="mk-row watch" data-wrow="${esc(w.slug)}">${pic(itemOf(w.slug), w.img)}
        <div class="mk-name">${nameHtml(w)}</div>${spark(priceHistory(w.slug))}${priceCell(w.slug)}<div class="mk-range"></div>
        <button class="btn small ghost" data-watch="${esc(w.slug)}" data-k="w:${esc(w.slug)}" aria-label="Dejar de seguir" title="Dejar de seguir">${icon('star-on')}</button>
      </div>`).join('') : '<p class="muted">No sigues ningún precio. Abre algo y toca «☆ Seguir precio» para ver cómo cambia con el tiempo.</p>'}</div>`;
};
let lastHot = null;   // para no parpadear al redibujar
function hotHtml(r) {
  const l = hot(r.list, itemById());
  if (!l.length) return '<p class="muted">Nadie ha publicado nada en los últimos minutos.</p>';
  return `<div class="mk-hot">${l.map(h => { const vl = variantLabel(h.it, h.rank, h.sub); return `
    <button class="mk-card" data-open="${esc(h.ref)}" data-k="h:${esc(h.ref)}">${pic(h.it)}<span class="mk-on"><b data-no-tr>${esc(nameOf(h.it))}</b><small>${esc(vl || kindOf(h.it))}</small>
      <small class="mk-hp">${[h.sell != null && `<span>venden a ${num(h.sell)} pl</span>`, h.buy != null && `<span>compran a ${num(h.buy)} pl</span>`].filter(Boolean).join(' · ')}</small></span></button>`; }).join('')}</div>`;
}
const failHtml = (what, act = 'data-retry') => `<div class="mk-fail" role="status"><p><b>No se pudo conectar con warframe.market ahora.</b> <span>${what}</span></p><button class="btn small ghost" ${act}>Reintentar</button>${web('')}</div>`;

/** Redibuja y deja el foco donde estaba. */
function redraw(el, html) {
  const k = el.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  el.innerHTML = html;
  if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
}

/** Dibuja Market y consulta los precios. Al terminar dice cómo salió (sumUp). */
export async function renderMarket(el, cat, fresh = false) {
  if (cat && cat !== catalog) { catalog = cat; pics = entries = bySlug = null; }
  const my = ++gen, alive = () => my === gen && showing();
  if (tui.tab === 'sales') { renderLedger($('#ledger')); return sumUp({ n: 0, bad: 0, stop: true }); }
  if (tui.open) return renderItem(el, alive, fresh);
  const ready = itemById().size > 0;
  redraw(el, `
    <div id="mk-warn"></div>
    <section aria-labelledby="mk-h1"><div class="mk-h"><h2 id="mk-h1">${icon('progress')}Lo que se mueve ahora</h2><small id="mk-hmin"></small><button class="btn small ghost" id="mk-refresh" data-k="refresh">Actualizar precios</button></div>
      <div id="mk-hot">${lastHot ? hotHtml(lastHot) : '<p class="muted">Buscando lo que se acaba de publicar…</p>'}</div></section>
    <section aria-labelledby="mk-h2"><h2 id="mk-h2">${icon('goals')}Lo que te falta en tus metas</h2><div id="mk-goals">${ready ? goalsHtml() : '<p class="muted">Cargando la lista de warframe.market…</p>'}</div></section>
    <section aria-labelledby="mk-h3"><h2 id="mk-h3">${icon('star')}Precios que sigues</h2>${watchHtml()}</section>
    <section aria-labelledby="mk-h4"><h2 id="mk-h4">${icon('plat')}Lo que tienes para vender</h2><div id="mk-sell">${spareHtml()}</div></section>
    <p class="mk-note">Precio = venta más baja de jugadores en línea; «compran a» = mejor oferta de compra. Mods y arcanos van en rango 0 si no dice otro. El historial se guarda en esta PC cada vez que consultas un precio.</p>`);
  try { await Promise.all([ensureIndex(), loadExtra()]); }
  catch {
    if (!alive()) return sumUp({ n: 0, bad: 0, stop: true });
    $('#mk-warn').innerHTML = failHtml('Abajo está lo último que viste.');
    $('#mk-hot').innerHTML = $('#mk-goals').innerHTML = '<p class="muted">Aparece cuando haya conexión.</p>';
    return fillPrices(el, alive, false);
  }
  if (!alive()) return sumUp({ n: 0, bad: 0, stop: true });
  if (!ready) return renderMarket(el, catalog, fresh);   // ya hay nombres e imágenes: se dibuja bien
  const news = recentOrders(fresh, alive).then(r => {
    if (!alive()) return;
    lastHot = r; redraw($('#mk-hot'), hotHtml(r)); $('#mk-hmin').textContent = r.mins ? `Publicado en los últimos ${r.mins} min` : '';
  }, e => {
    if (e.message === GONE || !alive()) return;
    $('#mk-warn').innerHTML = failHtml('Los precios que ves son los últimos que consultaste.');
    $('#mk-hot').innerHTML = '<p class="muted">Aparece cuando haya conexión.</p>';
  });
  return (await Promise.all([fillPrices(el, alive, fresh), news]))[0];
}

/** Llena todos los precios de la pantalla inicial y sus sumas. */
async function fillPrices(el, alive, fresh) {
  const r = await fill(el, alive, fresh, (got, end, now) => {
    let total = 0, fast = 0, missing = 0, old = 0;
    const spare = store.data.spare || [];
    for (const s of spare) {
      const p = got[s.slug], row = el.querySelector(`[data-row="${CSS.escape(s.slug)}"]`);
      if (!row) continue;
      row.dataset.at = p?.sell ?? -1;
      row.querySelector('.mk-sub').textContent = p?.sell != null ? pl(p.sell * s.q) : '—';
      if (p?.sell != null) { total += p.sell * s.q; fast += (p.buy ?? 0) * s.q; if (!now.has(s.slug)) old++; } else missing++;
    }
    for (const row of el.querySelectorAll('[data-wrow]')) {
      const h = priceHistory(row.dataset.wrow), v = h.map(x => x[1]).filter(x => x != null);
      row.querySelector('.mk-range').innerHTML = v.length ? `<small>mín ${Math.min(...v)} · máx ${Math.max(...v)}</small><small>${v.length} consulta${v.length > 1 ? 's' : ''}</small>` : '';
      row.querySelector('.mk-spark').outerHTML = spark(h);
    }
    if ($('#mk-total')) {
      // Sin ningún precio no se sabe cuánto vale ni si alguien compra: no se dice «0 pl».
      const none = missing === spare.length;
      $('#mk-total').textContent = !none ? pl(total) : end ? '—' : '…';
      $('#mk-fast').textContent = none && !end ? '' : [fast ? ` · ${pl(fast)} si lo vendes ya a quien compra` : none || old ? '' : ' · ahora nadie está comprando', missing ? ` · ${missing} sin precio` : ''].join('');
    }
    const need = [...el.querySelectorAll('.mk-row.goal')].map(r => [got[r.querySelector('[data-price]').dataset.price], +r.querySelector('.mk-need').textContent.slice(1)]).filter(([p]) => p?.sell != null);
    if ($('#mk-gsum')) $('#mk-gsum').textContent = need.length ? `Las que ves suman unos ${pl(need.reduce((a, [p, q]) => a + (costOf(p.u, q) ?? p.sell * q), 0))}` : '';
  });
  if (!alive()) return r;
  // Ordena lo que vendes de más caro a más barato.
  const list = el.querySelector('#mk-spare');
  if (list && !list.contains(document.activeElement)) [...list.querySelectorAll('[data-row]')].sort((a, b) => b.dataset.at - a.dataset.at).forEach(x => list.appendChild(x));
  return r;
}

/* ---------- ficha ---------- */
let page = null;   // {slug, orders, stats, set, err}
const wanted = it => ({ rank: !it?.m ? null : tui.rank === 'all' ? null : tui.rank === 'max' ? it.m : 0, sub: it?.st ? tui.sub : null });
/** La variante que se ve, como ref: la que se sigue o se agrega a lo que sobra. En «todos» es la base. */
const currentRef = it => { const w = wanted(it), b = baseOf(it); return refOf(it, w.rank ?? b.rank, w.sub ?? b.sub); };

async function renderItem(el, alive, fresh) {
  const stop = { n: 0, bad: 0, stop: true };
  const slug = tui.open.split('@')[0];
  if (!itemById().size) {
    el.innerHTML = '<p class="muted">Cargando la lista de warframe.market…</p>';
    try { await Promise.all([ensureIndex(), loadExtra()]); } catch { if (alive()) { const q = lastQuote(tui.open); el.innerHTML = `${backBtn()}${failHtml(q?.sell != null ? `El último precio que viste: ${pl(q.sell)} (${ago(q.t)}).` : 'Prueba en un rato.')}`; } return stop; }
    if (!alive()) return stop;
  }
  await loadExtra();
  if (!alive()) return stop;
  const it = itemOf(slug);
  if (!it) { el.innerHTML = `${backBtn()}<p class="muted">Eso ya no está en warframe.market.</p>`; return stop; }
  if (it.st && tui.sub && tui.sub !== 'all' && !it.st.includes(tui.sub)) tui.sub = baseOf(it).sub;
  if (page?.slug !== slug) page = { slug };
  if (fresh) page.orders = page.err = null;
  drawItem(el, it);
  let parts = null;
  const load = async (key, get, after) => { try { const v = await get(); if (!alive()) return; page[key] = v; page.err = { ...page.err, [key]: false }; } catch (e) { if (e.message === GONE || !alive()) return; page.err = { ...page.err, [key]: true }; } after(); };
  await Promise.all([
    load('orders', () => ordersOf(slug, fresh, alive), () => { drawFacts(it); drawOffers(it); }),
    load('stats', () => statsOf(slug, alive), () => { drawFacts(it); drawChart(it); }),
    it.g.some(g => ['set', 'component', 'blueprint'].includes(g)) || it.g.includes('prime') ? load('set', () => setOf(slug, alive), () => { parts = drawSet(it, alive, fresh); }) : null,
  ]);
  return alive() ? sumUp({ n: 1, bad: page.err?.orders ? 1 : 0, stop: false }, await parts) : stop;
}
const backBtn = () => `<button class="btn small ghost" id="mk-back" data-k="back">← ${tui.back.length ? 'Volver' : 'Volver al Market'}</button>`;
/** El objeto del Arsenal que corresponde: él mismo o al que pertenece la pieza. */
const inArsenal = it => catalog?.items.find(i => i.u === it.r || (i.parts || []).some(p => !p.res && slugSync(p.u, p.efn) === it.s)) || null;

function drawItem(el, it) {
  const ref = currentRef(it), n = nameOf(it), own = inArsenal(it), q = (store.data.spare || []).find(s => s.slug === ref)?.q;
  const chip = (on, attr, label) => `<button class="chip ${on ? 'active' : ''}" aria-pressed="${on}" ${attr}>${label}</button>`;
  redraw(el, `
    <div class="mk-bar">${backBtn()}<button class="btn small ghost" id="mk-again" data-k="again">Actualizar</button></div>
    <section class="mk-hero"${it.g.includes('prime') ? ' data-prime' : ''}><div class="mk-pic">${pic(it)}</div>
      <div class="mk-hd"><h2 id="mk-title" tabindex="-1" data-no-tr>${esc(n)}</h2>
        ${n !== it.n ? `<p class="mk-en" data-no-tr>${esc(it.n)}</p>` : ''}
        <p class="mk-tags"><span class="mk-tag">${kindOf(it)}</span>${it.g.includes('prime') ? '<span class="mk-tag prime">Prime</span>' : ''}${it.v ? '<span class="mk-tag">En la bóveda</span>' : ''}</p>
        <div class="mk-acts">${web(it.s, 'Abrir en Warframe Market ↗', 'btn small')}
          <button class="btn small ghost" data-watch="${esc(ref)}" data-k="watch" aria-pressed="${isWatched(ref)}">${icon(isWatched(ref) ? 'star-on' : 'star')}<span>${isWatched(ref) ? 'Siguiendo precio' : 'Seguir precio'}</span></button>
          <button class="btn small ghost" data-spare="${esc(ref)}" data-k="spare">+ Tengo de sobra${q ? ` (${q})` : ''}</button>
          ${ledgerBtn(ref)}${ledgerBtn(ref, { k: 'buy' })}
          ${own ? `<button class="btn small ghost" data-arsenal="${esc(own.u)}">Ver en el Arsenal</button>` : ''}</div></div></section>
    ${it.m || it.st?.length > 1 ? `<div class="mk-vars">
      ${it.m ? `<div role="group" aria-label="Rango"><span>Rango</span><div class="chips">${chip(tui.rank === '0', 'data-rank="0" data-k="r0"', 'Rango 0')}${chip(tui.rank === 'max', 'data-rank="max" data-k="rmax"', `Máximo (${it.m})`)}${chip(tui.rank === 'all', 'data-rank="all" data-k="rall"', 'Todos')}</div></div>` : ''}
      ${it.st?.length > 1 ? `<div role="group" aria-label="Tipo"><span>Tipo</span><div class="chips">${it.st.map(s => chip(tui.sub === s, `data-sub="${esc(s)}" data-k="s:${esc(s)}"`, esc(subLabel(s)))).join('')}${chip(!tui.sub, 'data-sub="" data-k="s:"', 'Todos')}</div></div>` : ''}</div>` : ''}
    <div id="mk-facts" class="mk-facts"></div>
    <div id="mk-offers"></div>
    <section aria-labelledby="mk-hc"><div class="mk-h"><h2 id="mk-hc">${icon('progress')}Precio y ventas</h2><div class="chips" role="group" aria-label="Periodo">${chip(tui.range === '48hours', 'data-range="48hours" data-k="g48"', '48 horas')}${chip(tui.range === '90days', 'data-range="90days" data-k="g90"', '90 días')}</div></div><div id="mk-chart"></div></section>
    <div id="mk-set"></div>`);
  drawFacts(it); drawOffers(it); drawChart(it); drawSet(it);
  if (toTitle && [toTitle, document.body, null].includes(document.activeElement)) $('#mk-title').focus({ preventScroll: true });
  toTitle = null;
}

const FACT_ICON = { 'Venta más baja': 'plat', 'Mejor compra': 'trade', 'Promedio de 7 días': 'progress', Ducados: 'ducat' };
const fact = (label, value, sub) => `<div class="mk-fact">${icon(FACT_ICON[label])}<small>${label}</small><b>${value}</b><span>${sub}</span></div>`;
function drawFacts(it) {
  const box = $('#mk-facts'); if (!box) return;
  const w = wanted(it), b = baseOf(it), v = { rank: w.rank ?? b.rank, sub: w.sub ?? b.sub }, all = page.orders;
  // Con «Todos» no se mezcla: las cifras son de la variante base y se dice cuál es.
  const q = all ? quote(all, it, v.rank, v.sub) : page.err?.orders ? lastQuote(refOf(it, v.rank, v.sub)) : null, vl = variantLabel(it, v.rank, v.sub), of = vl ? `<span>${esc(vl)}</span>` : '';
  const old = !all && q ? `<span>${ago(q.t)}</span>` : '';
  const join = (...x) => x.filter(Boolean).join(' · ') || '&nbsp;';
  const wait = !all && !page.err?.orders, avg = page.stats ? average(series(page.stats, '90days', it, v.rank, v.sub), 7) : null;
  box.innerHTML = [
    fact('Venta más baja', wait ? '…' : pl(q?.sell), join(of, old || (q && `<span>${q.n === 1 ? '1 vende en línea' : `${q.n} venden en línea`}</span>`))),
    fact('Mejor compra', wait ? '…' : pl(q?.buy), join(of, old || (q?.nb != null && `<span>${q.nb === 1 ? '1 compra en línea' : `${q.nb} compran en línea`}</span>`))),
    fact('Promedio de 7 días', avg ? pl(avg.p) : page.err?.stats ? '—' : '…', join(of, avg && `<span>${avg.n === 1 ? '1 vendido' : `${num(avg.n)} vendidos`}</span>`)),
    it.d ? fact('Ducados', num(it.d), q?.sell ? `<span>${num(Math.round(it.d / q.sell * 10) / 10)} por platino</span>` : '&nbsp;') : '',
  ].join('');
}

const STATUS = { ingame: 'En el juego', online: 'En línea', offline: 'Desconectado' };
function drawOffers(it) {
  const box = $('#mk-offers'); if (!box) return;
  if (!page.orders) { box.innerHTML = page.err?.orders ? failHtml('No tengo la lista de vendedores.') : '<p class="muted" role="status">Buscando vendedores y compradores…</p>'; return; }
  const w = wanted(it), mine = page.orders.filter(o => ofVariant(o, it, w.rank, w.sub)), some = tui.off ? mine : mine.filter(isOn), off = mine.length - mine.filter(isOn).length;
  const many = (it.m && w.rank == null) || (it.st?.length > 1 && w.sub == null);
  const col = (type, title, none) => {
    const l = sorted(some, type), see = l.slice(0, tui.long[type] ? 60 : 8);
    return `<section aria-labelledby="mk-t-${type}"><h2 id="mk-t-${type}">${icon(type === 'sell' ? 'download' : 'upload')}${title} <span class="mk-n">${l.length}</span></h2>${see.length ? `<ul class="mk-of">${see.map(o => `
      <li><div class="mk-who"><b data-no-tr>${esc(o.name)}</b><small><i class="mk-dot ${o.st === 'ingame' ? 'in' : o.st === 'online' ? 'on' : ''}" aria-hidden="true"></i><span>${STATUS[o.st] || STATUS.offline}</span> · <span>reputación ${num(o.rep)}</span></small></div>
        <div class="mk-det">${many ? `<span>${esc(variantLabel(it, o.r ?? baseOf(it).rank, subOf(it, o.s, o.a)))}</span>` : ''}<span>${type === 'sell' ? `tiene ${num(o.q)}` : `quiere ${num(o.q)}`}</span>${o.k > 1 ? `<span>lote de ${o.k}: ${pl(o.p)} c/u</span>` : ''}</div>
        <b class="mk-pl">${pl(o.tot)}</b><button class="btn small ghost" data-copy="${page.orders.indexOf(o)}" data-k="c:${page.orders.indexOf(o)}" aria-label="Copiar mensaje para ${esc(o.name)}">Copiar mensaje</button></li>`).join('')}</ul>
      ${l.length > 8 ? `<button class="link" data-long="${type}" data-k="l:${type}">${tui.long[type] ? 'Ver menos' : 'Ver más'}</button>` : ''}` : `<p class="muted">${none}</p>`}</section>`;
  };
  const table = breakdown(page.orders, it);
  redraw(box, `<div class="mk-two">${col('sell', 'Vendedores', 'Nadie en línea lo vende así ahora.')}${col('buy', 'Compradores', 'Nadie en línea lo compra así ahora.')}</div>
    ${off ? `<label class="check mk-off"><input type="checkbox" id="mk-offline" data-k="off" ${tui.off ? 'checked' : ''}> Mostrar también a los desconectados (${num(off)})</label>` : ''}
    ${table.length > 1 ? `<details class="mk-by" ${many ? 'open' : ''}><summary>Precio de cada variante</summary><table><thead><tr><th scope="col">Variante</th><th scope="col">Venta más baja</th><th scope="col">Mejor compra</th><th scope="col">Venden</th></tr></thead>
      <tbody>${table.map(r => `<tr><th scope="row">${esc(variantLabel(it, r.rank, r.sub) || 'Normal')}</th><td>${pl(r.sell)}</td><td>${pl(r.buy)}</td><td>${r.n}</td></tr>`).join('')}</tbody></table></details>` : ''}`);
}

/** Dos gráficas con el mismo eje de tiempo: precio arriba, cuántos se vendieron abajo. */
function drawChart(it) {
  const box = $('#mk-chart'); if (!box) return;
  if (!page.stats) { box.innerHTML = page.err?.stats ? '<p class="muted">No se pudo consultar el historial de ventas ahora.</p>' : '<p class="muted">Buscando ventas anteriores…</p>'; return; }
  const w = wanted(it), b = baseOf(it), rank = w.rank ?? b.rank, sub = w.sub ?? b.sub, pts = series(page.stats, tui.range, it, rank, sub), vl = variantLabel(it, rank, sub);
  if (!pts.length) { box.innerHTML = '<p class="muted">No se vendió ninguno en ese tiempo.</p>'; return; }
  const day = tui.range === '90days', end = Math.max(Date.now(), pts.at(-1).t), start = end - (day ? 90 * 864e5 : 48 * 36e5), step = day ? 864e5 : 36e5;
  const W = 600, H = 150, V = 46, bw = W / (day ? 90 : 48), x = tt => Math.max(0, Math.min(W, (tt - start) / (end - start) * W));
  // Un solo precio loco no debe aplastar la línea: la escala sale de la línea, no de los extremos.
  const lo = Math.min(...pts.map(p => p.p)), hi = Math.max(...pts.map(p => p.p)), top = Math.max(1, ...pts.map(p => p.v)), f = n => n.toFixed(1);
  const y = p => (hi === lo ? H / 2 : 8 + (1 - (p - lo) / (hi - lo)) * (H - 16));
  const when = tt => new Date(tt).toLocaleString(locale(), day ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const sold = n => (n === 1 ? '1 vendido' : `${num(n)} vendidos`), sum = pts.reduce((a, p) => a + p.v, 0);
  const alt = `Precio de venta en ${day ? '90 días' : '48 horas'}: mínimo ${pl(lo)}, máximo ${pl(hi)}, último ${pl(pts.at(-1).p)}`;
  box.innerHTML = `<figure class="mk-fig"><figcaption>${vl ? `<b>${esc(vl)}</b> · ` : ''}<span>${sold(sum)} en ${day ? '90 días' : '48 horas'}</span> · <span>último precio: ${pl(pts.at(-1).p)}</span></figcaption>
    <div class="mk-plot"><div class="mk-y"><span>${pl(hi)}</span>${hi !== lo ? `<span>${pl(lo)}</span>` : ''}</div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(alt)}"><line x1="0" x2="${W}" y1="${f(y(hi))}" y2="${f(y(hi))}" class="g"/><line x1="0" x2="${W}" y1="${f(y(lo))}" y2="${f(y(lo))}" class="g"/>
        <polyline points="${pts.map(p => `${f(x(p.t))},${f(y(p.p))}`).join(' ')}" class="l"/>${pts.length < 25 ? pts.map(p => `<line x1="${f(x(p.t))}" x2="${f(x(p.t))}" y1="${f(y(p.p))}" y2="${f(y(p.p))}" class="d"/>`).join('') : ''}
        ${pts.map(p => `<rect x="${f(x(p.t) - bw / 2)}" y="0" width="${f(bw)}" height="${H}" class="h"><title>${when(p.t)} · ${pl(p.p)} · ${sold(p.v)}</title></rect>`).join('')}</svg></div>
    <div class="mk-plot v"><div class="mk-y"><span>${sold(top)}</span></div>
      <svg viewBox="0 0 ${W} ${V}" preserveAspectRatio="none" aria-hidden="true">${pts.map(p => `<rect x="${f(Math.max(0, x(p.t) - bw * .4))}" y="${f(V - p.v / top * V)}" width="${f(bw * .8)}" height="${f(p.v / top * V)}" class="b"/>`).join('')}</svg></div>
    <div class="mk-x"><span>${when(start + (day ? step : 0))}</span><span>${when((start + end) / 2)}</span><span>${day ? 'hoy' : 'ahora'}</span></div></figure>
    <details class="mk-by"><summary>Ver los números</summary><table><thead><tr><th scope="col">Fecha</th><th scope="col">Precio</th><th scope="col">Del más bajo al más alto</th><th scope="col">Vendidos</th></tr></thead>
      <tbody>${[...pts].reverse().slice(0, 30).map(p => `<tr><th scope="row">${when(p.t)}</th><td>${pl(p.p)}</td><td>${num(p.lo)} – ${num(p.hi)}</td><td>${num(p.v)}</td></tr>`).join('')}</tbody></table></details>`;
}

let setRun = 0;
async function drawSet(it, alive, fresh = false) {
  const box = $('#mk-set'); if (!box) return;
  const g = page.set;
  if (!g) { box.innerHTML = page.err?.set ? '<p class="muted">No se pudo consultar de qué set es.</p>' : ''; return; }
  const row = (slug, q, d) => { const x = itemOf(slug); return x ? `<div class="mk-row part ${slug === it.s ? 'here' : ''}" ${slug === it.s ? 'aria-current="true"' : ''}>${pic(x)}<div class="mk-name">${openBtn(slug, nameOf(x), d ? `${num(d)} ducados` : '')}</div><span class="mk-need">${q > 1 ? `×${q}` : ''}</span>${priceCell(slug)}</div>` : ''; };
  redraw(box, `<section aria-labelledby="mk-hs"><h2 id="mk-hs">${icon('collection')}Set completo o por piezas</h2><p class="mk-verdict" id="mk-verdict" role="status">Sumando las piezas…</p>
    <div class="mk-list">${row(g.root, 1, itemOf(g.root)?.d)}${g.parts.map(p => row(p.slug, p.q, p.d)).join('')}</div>
    <p class="mk-note">La suma toma a los vendedores en línea más baratos de cada pieza; comprar suelto casi siempre es con varias personas.</p></section>`);
  const my = ++setRun, slug = page.slug, ok = () => my === setRun && page?.slug === slug && tui.open && (alive ? alive() : showing());
  const have = catalog?.items.find(i => i.u === itemOf(g.root)?.r), parts = have ? store.get(have.u).parts || {} : {};
  const mine = new Set((have?.parts || []).filter(p => parts[p.u]).map(p => slugSync(p.u, p.efn)));
  return fill(box, ok, fresh, (got, end, now) => {
    const v = $('#mk-verdict'); if (!v || !end) return;
    // Solo se compara lo que se acaba de poder consultar: ni precios viejos ni «nadie vende» si en realidad falló.
    const cost = p => (now.has(p.slug) ? costOf(got[p.slug].u, p.q) : null), set = now.has(g.root) ? got[g.root].sell : null, r = setOrParts(set, g.parts.map(cost));
    const rest = g.parts.filter(p => !mine.has(p.slug)), left = mine.size && rest.length ? rest.map(cost) : [];
    v.innerHTML = `<b>${r.best === 'set' ? `Conviene el set: ${pl(set)}. Suelto suma ${pl(r.sum)}.` : r.best === 'parts' ? `Conviene por piezas: suman ${pl(r.sum)}. El set cuesta ${pl(set)}.` : r.best === 'same' ? `Da igual: el set y las piezas cuestan ${pl(set)}.`
      : !g.parts.every(p => now.has(p.slug)) ? 'No se puede comparar: no se pudo consultar ahora el precio de todas las piezas.' : !now.has(g.root) ? 'No se puede comparar: no se pudo consultar ahora el precio del set.'
      : r.missing ? 'No se puede comparar: ahora nadie en línea vende todas las piezas.' : 'No se puede comparar: ahora nadie en línea vende el set.'}</b>${left.length && left.every(c => c != null) ? ` <span>${left.length === 1 ? 'La que te falta cuesta' : `Las ${left.length} que te faltan suman`} ${pl(left.reduce((a, c) => a + c, 0))}.</span>` : ''}`;
  });
}

/* ---------- eventos ---------- */
/** h: {toast(texto), open(u) abre la ficha del Arsenal, go(sección)} */
export function bindMarket(h) {
  hooks = h;
  const el = $('#market'), input = $('#mk-q'), list = $('#mk-results'), again = fresh => renderMarket(el, catalog, fresh);
  input.addEventListener('input', () => { tui.q = input.value; openList(); });
  input.addEventListener('click', () => { if (list.hidden) openList(); });
  input.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); if (list.hidden || !shown.length) return openList(); at = (at + step + shown.length) % shown.length; drawList(); }
    else if (e.key === 'Enter' && shown.length) { e.preventDefault(); const ref = shown[Math.max(0, at)]; if (e.ctrlKey) Promise.resolve(openMarket(ref)).catch(() => hooks.toast('No se pudo abrir el navegador')); else openItem(ref); }
    else if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); e.stopPropagation(); closeList(); }   // el segundo Esc borra lo escrito
  });
  list.addEventListener('mousedown', e => e.preventDefault());   // el foco se queda en el buscador
  list.addEventListener('click', e => { if (e.target.closest('a')) return; const o = e.target.closest('[data-open]'); if (o) openItem(o.dataset.open); });
  input.addEventListener('blur', () => { asked++; closeList(); });
  // «Market» en el menú, si ya estás en Market, regresa a la pantalla inicial.
  $('.nav-btn[data-view="market"]').addEventListener('click', () => { if (inMarket()) { tui.open = null; tui.back = []; setTab('prices'); } }, true);
  $('#mk-tabs').addEventListener('click', e => { const b = e.target.closest('[data-mktab]'); if (b && b.dataset.mktab !== tui.tab) openMarketTab(b.dataset.mktab); });
  $('#mk-tabs').addEventListener('keydown', e => { if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); openMarketTab(tui.tab === 'prices' ? 'sales' : 'prices'); $('#mk-tabs [aria-selected="true"]').focus(); } });
  bindLedger($('#ledger'), { ...h, market: openItem, prices: () => openMarketTab('prices'), redraw: () => (h.refresh ? h.refresh() : inMarket() && renderMarket(el, catalog)) });

  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.open) return openItem(d.open);
    if (d.go) return hooks.go(d.go);
    if (d.arsenal) return hooks.open(d.arsenal);
    if (b.id === 'mk-back') return closeItem();
    if ('retry' in d) return again(true);
    if (b.id === 'mk-refresh' || b.id === 'mk-again') { b.disabled = true; b.textContent = 'Actualizando…'; const r = await again(true); if (!r.stop && showing() && !el.querySelector('.mk-fail')) hooks.toast(!r.bad ? 'Precios actualizados' : r.bad === r.n ? 'No se pudo actualizar ningún precio' : `Precios sin actualizar: ${r.bad} de ${r.n}`); return; }
    if (d.long) { tui.long[d.long] = !tui.long[d.long]; return d.long === 'goals' ? again() : drawOffers(itemOf(page.slug)); }
    if (d.rank) { tui.rank = d.rank; return again(); }
    if ('sub' in d) { tui.sub = d.sub || null; return again(); }
    if (d.range) { tui.range = d.range; return again(); }
    if (d.copy) {
      const o = page?.orders?.[+d.copy], it = itemOf(page?.slug); if (!o || !it) return;
      try { await copyText(whisper(o, it)); hooks.toast('Mensaje copiado. Pégalo en el chat del juego.'); } catch { hooks.toast('No se pudo copiar el mensaje'); }
      return;
    }
    if (d.watch) {
      toggleWatch(pack(d.watch) || (store.data.watch || []).find(w => w.slug === d.watch) || { slug: d.watch, n: d.watch });
      hooks.toast(isWatched(d.watch) ? 'Ya sigues este precio' : 'Dejaste de seguir el precio'); return again();
    }
    if (d.spare) { const c = pack(d.spare), took = hooks.take?.(d.spare); addSpare(c); hooks.toast(took ? `${c.n}: pasó de tus piezas sueltas a tu lista de venta` : `${c.n}: agregado`); return again(); }
    if (d.sugg) { const s = suggestions().find(x => x.slug === d.sugg), ts = s?.ts || []; addSpare(pack(d.sugg) || { slug: d.sugg, n: d.n }, ts.length || 1); store.tagHistory(new Set(ts), { to: 'spare', slug: d.sugg }); hooks.toast(`${d.n}: agregado`); return again(); }
    if (d.qty) { const s = store.data.spare.find(x => x.slug === b.closest('[data-row]').dataset.row); setSpareQty(s.slug, s.q + +d.qty); return again(); }
  });
  el.addEventListener('change', e => { if (e.target.id === 'mk-offline') { tui.off = e.target.checked; drawOffers(itemOf(page.slug)); } });
}
