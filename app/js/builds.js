// Tablero de builds, como el del arsenal del juego: ranuras, capacidad, Forma y tu colección de mods.
// Las reglas viven en builds-core.js y las cartas en build-card.js; aquí está lo que se ve y lo que se toca.
// Números, arcanos, fragmentos, Helminth, Rivens, comparar y compartir: build-more.js.
// El arrastre usa Pointer Events propios: el de HTML5 no llega a la página en la ventana de Tauri (dragDropEnabled).
import { store } from './store.js';
import { hay } from './catalog.js';
import { t, lang } from './i18n.js';
import * as core from './builds-core.js';
import { icon, polIcon, POL_NAMES, RAR_NAMES, rarityKey } from './icons.js';
import { emptyState } from './look.js';
import { catIcon } from './art.js';
import { plain } from './finder-core.js';
import { createMore } from './build-more.js';
import { icoCompare, icoShare } from './build-compare.js';
import { IMG, esc, vh, effectAt, modCard, cardTop, cardNote, slotFace, bigCard, miniBoard, costHtml, fitOf, fxHtml, rarAttr, placePeek } from './build-card.js';

export { fits, freshSlots, formaCount } from './builds-core.js';
export const BUILD_CATS = ['warframes', 'primary', 'secondary', 'melee'];

let sound = new WeakSet();   // builds ya revisadas con este catálogo
let ctx = { catalog: null, mods: [], byU: core.indexMods([]), items: new Map(), names: new Set() }, stale = false;
export function indexBuilds(catalog) {
  ctx = { catalog, mods: catalog.mods || [], byU: core.indexMods(catalog.mods), items: new Map(catalog.items.map(i => [i.u, i])), names: new Set(catalog.items.map(i => (i.en || i.n).toLowerCase())) };
  pool.of = null; stale = true; sound = new WeakSet();
}
export const slotCost = slot => core.slotCost(slot, view());
export const capacity = (b, item) => core.capacity(b, item, ctx.byU);

// open: build abierta · slot: ranura elegida · at: ranura con el foco · carry: ranura cuyo mod llevas con el teclado
export const bui = { open: null, slot: null, at: 0, carry: null, pickQ: '', q: '', rar: '', pol: '', show: '', sort: 'fit', room: false };

/* ---------- guardado ---------- */
const all = () => store.data.builds || [];
const save = list => { store.undo.note('builds'); store.data.builds = list; store.save(); };
const newId = () => { let n = Date.now(); while (getBuild(n.toString(36))) n++; return n.toString(36); };
export const getBuild = id => all().find(b => b.id === id);
export function newBuild(item) {
  const b = { id: newId(), name: `${item.n} — build ${all().filter(x => x.u === item.u).length + 1}`, u: item.u, boost: true, slots: core.freshSlots(item).map(s => ({ ...s, mod: null, rank: null })), at: Date.now() };
  save([b, ...all()]);
  return b;
}
export function updateBuild(id, fn) { save(all().map(b => (b.id === id ? { ...fn(structuredClone(b)), at: Date.now() } : b))); }
/** Cambiaste un Riven tuyo en la sección Rivens: se cambia también en las builds que lo llevan. */
export function syncRiven(id, riven) { if (all().some(b => b.rivens?.[id])) save(all().map(b => (b.rivens?.[id] ? core.withRiven(b, id, riven) : b))); }
/** Pone uno de tus Rivens en esa build: en lugar del que tenga o en su primera ranura libre. → { ok, why } */
export async function putRiven(id, rid) {
  await more.load(); if (!more.ready()) return { ok: false, why: 'No se pudieron leer los datos de los Rivens. Cierra y abre la app.' };
  const item = ctx.items.get(getBuild(id)?.u); if (!item) return { ok: false, why: 'Su equipo no está en el catálogo de ahora. La build sigue guardada.' };
  const u = core.RIVEN + rid, b = more.with(core.normalizeBuild(getBuild(id), item, ctx.byU), u); if (b.slots.some(s => s.mod === u)) return { ok: true };
  const had = b.slots.findIndex(s => core.isRiven(s.mod)), i = had >= 0 ? had : b.slots.findIndex(s => s.kind === 'mod' && !s.mod);
  if (i < 0) return { ok: false, why: 'Esa build no tiene ranuras libres. Quítale un mod y vuelve a intentarlo.' };
  const r = core.place(had >= 0 ? core.remove(b, had).b : b, item, i, u, ctx.byU); if (!r.ok) return { ok: false, why: r.why };
  updateBuild(id, () => r.b); return { ok: true };
}
export function deleteBuild(id) { save(all().filter(b => b.id !== id)); }
export function duplicateBuild(id) {
  const b = getBuild(id); if (!b) return null;
  const copy = { ...structuredClone(b), id: newId(), name: b.name + ' (copia)', at: Date.now() };
  save([copy, ...all()]);
  return copy;
}

/* ---------- lo abierto ---------- */
let root = null, hooks = { toast() {}, undo() {} };
const $ = s => root?.querySelector(s), $$ = s => [...(root?.querySelectorAll(s) || [])];
/** Los mods que conoce la build abierta: los del catálogo y tus Rivens. */
const view = () => more.view(bui.open && getBuild(bui.open));
const find = u => core.findMod(view(), u), findIn = (b, u) => core.findMod(core.modsOf(b, ctx.byU), u);
function cur() {
  const b = bui.open && getBuild(bui.open), item = b && ctx.items.get(b.u);
  return b && item ? { b: upToDate(b, item), item } : null;
}
/** Pone al día una build de una versión vieja. No cuenta como un cambio tuyo, así que no se anota en «Deshacer»; por eso se
    revisa siempre y no solo al abrirla: deshacer otra cosa puede traerla de vuelta como estaba. */
function upToDate(old, item) {
  if (sound.has(old)) return old;
  const b = core.normalizeBuild(old, item, ctx.byU);
  sound.add(b);
  if (b !== old) { store.data.builds = all().map(x => (x === old ? b : x)); store.save(); }
  return b;
}
/** Lo que cuenta de una build, sin la fecha: para saber si algo cambió de verdad. */
const bare = ({ at, level = null, fuera = [], ...b }) => JSON.stringify([b, level, fuera]);
/** Las builds que volverían a cambiar con «Deshacer»: [{ was, now }]. */
function undoes() {
  const op = store.undo.last()?.ops.find(o => o.box === 'builds'); if (!op) return [];
  const now = all(), was = op.prev || [], fix = b => { const it = b && ctx.items.get(b.u); return it ? core.normalizeBuild(b, it, ctx.byU) : b; };
  return [...new Set([...now, ...was].map(b => b.id))].map(id => ({ was: was.find(b => b.id === id), now: now.find(b => b.id === id) }))
    .filter(x => x.was !== x.now).map(x => ({ was: fix(x.was), now: fix(x.now) })).filter(x => !x.was || !x.now || bare(x.was) !== bare(x.now));
}
/** Nombre de la build que cambiaría «Deshacer», o ''. */
export const undoName = () => { const x = undoes()[0]; return x ? (x.now || x.was).name : ''; };
const KIND = { aura: 'Aura', stance: 'Postura', exilus: 'Exilus', mod: 'Ranura' };
/** «Aura», «Aura 2», «Ranura 3»: como se cuentan en el tablero. */
function slotName(b, i) {
  const k = b.slots[i].kind, n = b.slots.slice(0, i + 1).filter(s => s.kind === k).length, many = b.slots.filter(s => s.kind === k).length;
  return KIND[k] + (k === 'mod' || many > 1 ? ' ' + n : '');
}
export function openBuild(id) {
  if (!ctx.items.get(getBuild(id)?.u)) return;
  Object.assign(bui, { open: id, slot: null, at: 0, carry: null, q: '', rar: '', pol: '', show: '', room: false });
  more.opened(cur().b); more.load();
  renderBuilds(root);
  root.closest('.main')?.scrollTo?.(0, 0);
  focusSlot(0, true);   // lo que tocaste para abrirla ya no está
  const left = leftNow(); say(cur().b.name, left < 0 ? `Te pasas por ${-left} de capacidad.` : `Quedan ${left} de capacidad.`);
}
// Los efectos por rango y los demás datos pesan: se piden al abrir la primera build. Mientras llegan se usa el efecto del catálogo.
const effect = (m, rank = core.rankAt({}, m)) => (m.riven ? more.rivenFx(m.riven, rank) : effectAt(m, more.modstats?.mods?.[m.u], rank, lang));
const setOf = m => { const x = more.modstats, s = x?.sets?.[x.mods?.[m.u]?.set]; return s ? { n: s.n, size: s.size } : null; };
const more = createMore({ $, $$, set: (el, html) => set(el, html), cur, commit: (...a) => commit(...a), say: (...a) => say(...a), toast: (...a) => hooks.toast(...a), bui, ctx: () => ctx, all, save, newId, bare, find,
  paint: () => paint(), put: u => putMod(u), open: id => openBuild(id), planOf: m => planOf(m), ready: () => { if (root && cur()) { listKey = ''; paint(); } }, closed: () => { if (stale && root) renderBuilds(root); } });

/** Hace una operación del núcleo: guarda, dibuja y lo dice. */
function commit(r, ...msg) {
  if (!r.ok) { const w = whyOf(r.why); hooks.toast(w); say(w); return false; }
  const { b } = cur();
  if (r.b !== b && bare(r.b) !== bare(b)) save(all().map(x => (x.id === b.id ? { ...r.b, at: Date.now() } : x)));
  paint();
  const left = leftNow();
  say(...msg, more.lastSay(), left < 0 ? `Te pasas por ${-left} de capacidad.` : `Quedan ${left} de capacidad.`);
  return true;
}
/** Al intercambiar, el motivo empieza con el nombre del mod: se traduce lo demás. */
function whyOf(why) {
  const m = cur().b.slots.map(s => find(s.mod)).find(x => x && why.startsWith(x.n + ': '));
  return m ? `${m.n}: ${t(why.slice(m.n.length + 2))}` : why;
}
const leftNow = () => { const { b, item } = cur(); return capacity(b, item).left; };
let sayTimer;
/** Para el lector de pantalla. Cada parte se traduce sola. */
function say(...parts) {
  const el = $('#bd-live'); if (!el) return;
  clearTimeout(sayTimer); el.textContent = '';
  sayTimer = setTimeout(() => { el.textContent = parts.filter(Boolean).map(t).join(' '); }, 60);
}

/* ---------- colección ---------- */
const STEP = 60, KINDS = ['aura', 'stance', 'exilus', 'mod'];
/** Los mods de este objeto y en qué ranuras entra cada uno. Se calcula una vez por objeto. */
function pool(item) {
  if (pool.of === item) return pool.list;
  pool.of = item;
  const kinds = KINDS.filter(k => core.freshSlots(item).some(s => s.kind === k));
  pool.list = ctx.mods.map(m => ({ m, kinds: kinds.filter(k => core.fits(m, item, k)), hay: plain(`${hay(m)} ${m.st}`), one: ctx.names.has(String(m.cn || '').replace(/ \(no aoe\)$/i, '').toLowerCase()) })).filter(x => x.kinds.length);
  return pool.list;
}
/** Dónde iría este mod y qué pasaría. */
function plan(x, c) {
  const { b, item, left, mods } = c, { m } = x, at = mods.findIndex(o => o?.u === m.u);
  let i = bui.slot;
  if (i === null && m.riven) { const k = mods.findIndex(o => o?.riven); if (k >= 0) i = k; }   // solo cabe uno: el nuevo toma su lugar
  if (i === null) {   // sin ranura elegida: la libre donde salga más barato; a igual costo, una normal
    i = -1; let low = Infinity;
    b.slots.forEach((s, k) => { if (s.mod || !x.kinds.includes(s.kind)) return; const n = slotCost({ ...s, mod: m.u, rank: null }) + (s.kind === 'mod' ? 0 : 0.5); if (n < low) { low = n; i = k; } });
  }
  const s = b.slots[i], cost = slotCost({ mod: m.u, rank: null, pol: s?.pol || null }), fit = fitOf(s?.pol, m), out = { i, cost, fit, state: '', note: '' };
  if (at >= 0) return { ...out, state: 'used', note: 'Puesto', at };
  if (!s) return { ...out, state: 'no', note: 'Sin ranura libre', why: FULL };
  const can = core.canPlace(more.with(b, m.u), item, i, m.u, ctx.byU);
  if (!can.ok) return { ...out, state: 'no', note: can.why, why: can.why };
  const after = left + slotCost(s) - cost;
  return after < 0 && cost > 0 ? { ...out, state: 'over', note: `Faltan ${-after}`, after } : { ...out, after };
}
/** Dónde iría un mod del catálogo o un Riven tuyo si lo tocas ahora. */
function planOf(m) {
  const { b, item } = cur();
  return plan({ m, kinds: m.riven ? ['mod'] : KINDS.filter(k => core.fits(m, item, k)) }, { b, item, left: 0, mods: b.slots.map(x => find(x.mod)) });
}
const FULL = 'No hay una ranura libre para este mod. Elige una ranura para cambiar el que tiene.';
const RAR = Object.keys(RAR_NAMES);
function listOf(c) {
  const kind = bui.slot === null ? null : c.b.slots[bui.slot]?.kind, words = plain(bui.q).split(/\s+/).filter(Boolean);
  let list = pool(c.item).filter(x => (!kind || x.kinds.includes(kind)) && (!bui.rar || rarityKey(x.m.ra) === bui.rar) && (!bui.pol || core.normPol(x.m.pol) === bui.pol)
    && (bui.show !== 'one' || x.one) && (bui.show !== 'exilus' || x.m.ex) && words.every(w => x.hay.includes(w))).map(x => ({ ...x, s: plan(x, c) }));
  if (bui.room) list = list.filter(x => !x.s.state);
  const name = (a, b) => a.m.n.localeCompare(b.m.n), full = m => Math.abs(m.d) + m.r, best = { match: 0, flat: 1, clash: 2 };
  const by = bui.sort === 'name' ? name : bui.sort === 'cost' ? (a, b) => full(a.m) - full(b.m) || name(a, b)
    : bui.sort === 'rar' ? (a, b) => RAR.indexOf(rarityKey(b.m.ra)) - RAR.indexOf(rarityKey(a.m.ra)) || name(a, b) : (a, b) => best[a.s.fit] - best[b.s.fit] || name(a, b);
  const q = plain(bui.q), exact = x => +(!!q && (plain(x.m.n) === q || plain(x.m.en) === q));   // si escribes su nombre completo, va primero
  return list.sort((a, b) => exact(b) - exact(a) || by(a, b));
}
let list = [], listKey = '', drawn = 0, eye = null;
const cards = () => $$('#bd-cards > .bm');
function drawMore(focus) {
  const box = $('#bd-cards'), next = list.slice(drawn, drawn + STEP);
  if (!box || !next.length) return;
  const at = cards().some(c => c.tabIndex === 0);
  box.insertAdjacentHTML('beforeend', next.map((x, k) => modCard(x.m, x.s, effect(x.m), !at && !drawn && !k)).join(''));
  drawn += next.length;
  const end = $('#bd-end'); end.hidden = drawn >= list.length;
  eye?.disconnect();   // se vuelve a mirar: si el final sigue a la vista, trae más
  if (!end.hidden) { eye ??= new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) drawMore(); }, { root: $('#bd-scroll'), rootMargin: '300px' }); eye.observe(end); }
  if (focus !== undefined) cards()[focus]?.focus();
}
function paintList(c, top) {
  list = listOf(c);
  const key = list.map(x => x.m.u).join('|'), box = $('#bd-cards');
  if (key !== listKey) {   // cambió qué se ve o su orden
    const keep = top ? 0 : $('#bd-scroll').scrollTop, want = top ? STEP : Math.max(STEP, drawn), had = document.activeElement?.dataset?.mod;
    listKey = key; drawn = 0; box.innerHTML = ''; $('#bd-end').hidden = true;
    do drawMore(); while (drawn < want && drawn < list.length);
    $('#bd-scroll').scrollTop = keep;
    if (had) (cards().find(x => x.dataset.mod === had) || cards()[0])?.focus({ preventScroll: true });
  } else for (const [k, el] of cards().entries()) {   // mismas cartas: solo su costo y su aviso
    const { m, s } = list[k], now = JSON.stringify([s.cost, s.fit, s.state, s.note]);
    if (el._s === now) continue;
    el._s = now; el.dataset.state = s.state; el.querySelector('.bm-top').innerHTML = cardTop(m, s); el.querySelector('.bm-note').innerHTML = cardNote(s);
  }
  paintRivens(c);
  const none = $('#bd-none'); none.hidden = !!list.length;
  if (!list.length) set(none, pool(c.item).length ? '<p>No hay mods que coincidan.</p><button class="btn ghost small" id="bd-clear">Quitar filtros</button>' : '<p>El catálogo todavía no trae mods para este equipo.</p>');
  set($('#bd-count'), `<b>${list.length}</b> <span>${list.length === 1 ? 'mod' : 'mods'}</span>`);
}

/** Tus Rivens de esta arma, arriba de la colección, con la carta para hacer uno. Se esconden con los filtros que no les tocan. */
function paintRivens(c) {
  const box = $('#bd-rivs'), rv = more.rivensOf(c), kind = bui.slot === null ? 'mod' : c.b.slots[bui.slot]?.kind, words = plain(bui.q).split(/\s+/).filter(Boolean);
  const on = rv && kind === 'mod' && !bui.rar && !bui.show, hit = s => words.every(w => plain(s).includes(w));
  const mine = on ? rv.ids.map(id => find(core.RIVEN + id)).filter(m => m && (!bui.pol || m.pol === bui.pol) && hit(`riven ${m.n} ${effect(m).text}`)).map(m => ({ m, s: plan({ m, kinds: ['mod'] }, c) })).filter(x => !bui.room || !x.s.state) : [];
  const make = on && rv.can && !bui.pol && hit('riven propio') ? `<button class="bm riv-new" type="button" data-riv-new data-rar="riven" data-fk="riv-new"><span class="bm-art">${icon('plus')}</span><span class="bm-b"><b class="bm-n">Riven propio</b><span class="bm-fx">Escribe las estadísticas del tuyo y úsalo en tus builds.</span></span></button>` : '';
  box.hidden = !mine.length && !make;
  set(box, make + mine.map(x => modCard(x.m, x.s, effect(x.m))).join('')); for (const el of box.children) el.tabIndex = 0;
}

/* ---------- dibujo ---------- */
/** Solo toca lo que cambió: así no parpadean las imágenes ni se pierde el foco. */
function set(el, html) { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }
const opts = (list, on) => list.map(([v, n]) => `<option value="${esc(v)}"${v === on ? ' selected' : ''}>${esc(n)}</option>`).join('');
const pic = (it, cls = '') => `<span class="${cls}">${catIcon(it.c)}${it.img ? `<img src="${IMG}${encodeURIComponent(it.img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>`;

export function renderBuilds(el) {
  root = el;
  const c = cur(), had = el.contains(document.activeElement), key = c ? c.b.id + ' ' + c.b.slots.map(s => s.kind) : '';
  // Con una ventana abierta (Riven, código) no se redibuja lo mismo por un catálogo nuevo: se perdería lo que escribes. Queda pendiente hasta cerrarla.
  const busy = more.dialog;
  if (!c) { if (busy && !el.dataset.bd) { stale = true; return; } stale = false; bui.open = null; el.dataset.bd = ''; drawList(); }
  else {
    if (el.dataset.bd !== key || (stale && !busy) || !$('.bd')) { stale = false; el.dataset.bd = key; drawBoard(c); }
    paint();
  }
  if (had && !el.contains(document.activeElement)) { if (c) focusSlot(bui.at, true); else $('#build-q').focus({ preventScroll: true }); }   // el foco no se pierde
}

/* «Tus builds» */
function foundHtml() {
  if (/AFB\d+-/.test(bui.pickQ)) return `<button class="btn" type="button" data-paste="q">${icon('copy')}<span>Ver la build de ese código</span></button>`;
  const q = plain(bui.pickQ), items = q.length >= 2 ? ctx.catalog.items.filter(i => BUILD_CATS.includes(i.c) && plain(hay(i)).includes(q)).slice(0, 12) : [];
  return q.length >= 2 && !items.length ? '<p class="hint">No encontré ese equipo. Prueba con otra parte de su nombre.</p>' : items.map(i => `<button class="bd-new" type="button" data-new="${esc(i.u)}"${i.prime ? ' data-prime' : ''}>${pic(i, 'bd-new-pic')}<span><b data-no-tr>${esc(i.n)}</b><small>${esc(ctx.catalog.categories[i.c])}</small></span></button>`).join('');
}
function drawList() {
  const card = x => {
    const it = ctx.items.get(x.u);
    if (!it) return `<div class="bd-card gone"><span class="bd-card-b"><b data-no-tr>${esc(x.name)}</b><small>Su equipo no está en el catálogo de ahora. La build sigue guardada.</small></span></div>`;
    const b = core.normalizeBuild(x, it, ctx.byU), cap = capacity(b, it), n = b.slots.filter(s => s.mod).length;
    return `<button class="bd-card" type="button" data-build="${esc(x.id)}" data-c="${esc(it.c)}"${it.prime ? ' data-prime' : ''}>${pic(it, 'bd-card-pic')}
      <span class="bd-card-b"><b data-no-tr>${esc(x.name)}</b><small><span data-no-tr>${esc(it.n)}</span></small>${miniBoard(b.slots.map(s => ({ kind: s.kind, m: findIn(b, s.mod) })))}
      <span class="bd-card-f"><span>${n === 1 ? '1 mod' : `${n} mods`}</span><span>${core.formaCount(b, it)} Forma</span><span class="bd-card-c${cap.left < 0 ? ' over' : ''}">${cap.left < 0 ? icon('warn') : ''}${vh('Capacidad')}${cap.used} / ${cap.total}</span></span></span></button>`;
  };
  root.innerHTML = `<div class="bd-find"><label for="build-q">Nueva build</label><div class="bd-in">${icon('search')}<input id="build-q" type="search" placeholder="Busca un warframe o arma (ej. Rhino Prime, Soma)…" value="${esc(bui.pickQ)}" autocomplete="off"></div>
      <button class="btn ghost small" type="button" id="bd-paste" data-paste>${icon('copy')}<span>Abrir un código</span></button>
      <div class="bd-found" id="bd-found">${foundHtml()}</div></div>
    <h2>Tus builds</h2>
    ${all().length ? `<div class="bd-list af-stag">${all().map(card).join('')}</div>` : emptyState({ text: 'Aún no tienes builds. Busca arriba un warframe o arma para empezar.' })}${more.DLG}`;
}

/* El tablero: lo fijo. Lo que cambia lo pone paint(). */
function drawBoard({ b, item }) {
  closeMenu(); hidePeek(); eye?.disconnect(); eye = null; listKey = ''; drawn = 0;
  const pols = [...new Set(pool(item).map(x => core.normPol(x.m.pol)))].filter(p => POL_NAMES[p]), wrap = i => `<div class="bd-slot" data-slot="${i}" data-kind="${b.slots[i].kind}"></div>`;
  const top = b.slots.flatMap((s, i) => (s.kind === 'mod' ? [] : [i])), rest = b.slots.flatMap((s, i) => (s.kind === 'mod' ? [i] : []));
  root.innerHTML = `<div class="bd" data-c="${esc(item.c)}" data-pane="mods">
    <div class="bd-bar">
      <div class="bd-id"><button class="btn ghost small" type="button" id="build-back" title="Tus builds">${icon('back')}<span>Tus builds</span></button>
        <input id="build-name" value="${esc(b.name)}" maxlength="80" aria-label="Nombre de la build" autocomplete="off">
        <button class="btn ghost small" type="button" id="build-dup" title="Duplicar">${icon('copy')}<span>Duplicar</span></button>
        <button class="btn ghost small" type="button" id="build-compare" aria-haspopup="dialog" title="Comparar">${icoCompare}<span>Comparar</span></button>
        <button class="btn ghost small" type="button" id="build-share" aria-haspopup="dialog" title="Compartir">${icoShare}<span>Compartir</span></button>
        <button class="btn ghost small danger" type="button" id="build-del" title="Borrar">${icon('trash')}<span>Borrar</span></button></div>
      <div class="bd-cap" id="bd-cap"></div>
      <div class="bd-tools"><label class="bd-boost" title="Duplica la capacidad"><input type="checkbox" id="build-boost"><span>${item.c === 'warframes' ? 'Reactor' : 'Catalizador'}</span></label>
        <span class="bd-forma" id="bd-forma"></span>
        <button class="btn ghost small" type="button" id="build-undo" title="Deshacer (Ctrl+Z)">${icon('undo')}<span class="bd-lbl">Deshacer</span></button>
        <button class="btn small" type="button" id="build-fix" aria-haspopup="dialog">${icon('fit')}<span>Acomodar</span></button></div>
    </div>
    <div class="bd-board">
      <section class="bd-obj" aria-label="Equipo"${item.prime ? ' data-prime' : ''}>${pic(item, 'bd-obj-pic')}
        <div class="bd-obj-b"><b data-no-tr>${esc(item.n)}</b><small>${esc(ctx.catalog.categories[item.c])}${item.t && item.t !== 'Warframe' ? ' · ' + esc(item.t) : ''}</small>
          <label class="bd-lv">Rango <input type="number" id="build-level" min="0" max="${core.maxLevel(item)}" step="1" inputmode="numeric"> <span>de ${core.maxLevel(item)}</span></label></div>
        <div class="bd-room" id="bd-p-stats" data-room="stats" hidden><header class="st-h"><h2 id="st-h">Números</h2><span class="st-tag"></span></header><div id="st-new"></div><div id="bd-stats"></div></div></section>
      <div class="bd-top" role="group" aria-label="Ranuras especiales" data-n="${top.length}"><div class="bd-room" data-room="arcanes" hidden></div>${top.map(wrap).join('')}<div class="bd-room" data-room="shards" hidden></div></div>
      <div class="bd-slots" role="group" aria-label="Ranuras de mods">${rest.map(wrap).join('')}</div>
    </div>
    <div class="bd-strip" id="bd-strip" role="group" aria-label="Números clave" hidden></div>
    <section class="bd-col" aria-label="Colección">
      <div class="bd-out" id="bd-out" hidden></div><div class="bd-out" id="bd-arc-out" hidden></div>
      <div class="bd-tabrow"><div class="bd-tabs" id="bd-tabs" role="tablist" aria-label="Qué poner"></div>
        <p class="bd-tip" id="bd-tip"></p>
        <p class="bd-tip bd-hint" aria-hidden="true"><span><kbd>Espacio</kbd><span>llevar el mod</span></span><span><kbd>Supr</kbd><span>quitarlo</span></span><span><kbd>0-9</kbd><span>rango</span></span><span><kbd>Menú</kbd><span>Forma</span></span></p></div>
      <div class="bd-pane" id="bd-p-mods" role="tabpanel" aria-labelledby="bd-t-mods">
      <div class="bd-filters"><div class="bd-in">${icon('search')}<input id="mod-q" type="search" placeholder="Buscar mod o efecto…" aria-label="Buscar mod o efecto" autocomplete="off"></div>
        <select data-f="rar" aria-label="Rareza">${opts([['', 'Rareza'], ...['common', 'uncommon', 'rare', 'legendary'].map(r => [r, RAR_NAMES[r]])], '')}</select>
        <select data-f="pol" aria-label="Polaridad">${opts([['', 'Polaridad'], ...pols.map(p => [p, POL_NAMES[p]])], '')}</select>
        <select data-f="show" aria-label="Tipo">${opts([['', 'Todos'], ['one', 'Aumentos y exclusivos'], ['exilus', 'Exilus']], '')}</select>
        <label class="bd-sort" title="Ordenar">${icon('sort')}<select data-f="sort" aria-label="Ordenar">${opts([['fit', 'Coinciden'], ['name', 'Nombre'], ['cost', 'Costo'], ['rar', 'Rareza']], bui.sort)}</select></label>
        <button class="chip" type="button" id="bd-only" aria-pressed="false">Caben</button><span class="bd-count" id="bd-count"></span></div>
      <div class="bd-scroll" id="bd-scroll"><div class="bd-cards bd-rivs" id="bd-rivs" role="group" aria-label="Tus Rivens" hidden></div><div class="bd-cards" id="bd-cards" role="group" aria-label="Mods"></div><div id="bd-end" class="bd-end" hidden></div><div id="bd-none" class="bd-none" hidden></div></div></div>
      <div class="bd-pane" id="bd-px" role="tabpanel" hidden><div class="px-h" id="px-h"></div><div class="bd-in" id="px-s">${icon('search')}<input id="px-q" type="search" autocomplete="off"></div><div class="bd-scroll" id="px-b"></div></div>
      <div class="bd-trash" aria-hidden="true">${icon('trash')}<b>Suelta aquí para quitarlo</b></div>
    </section>
    <p class="bd-vh" id="bd-keys">Flechas para moverte, Enter para elegir, Espacio para llevar el mod a otra ranura, Supr para quitarlo, números para el rango y la tecla de menú para la Forma.</p>
    <div class="bd-vh" id="bd-pvt"></div>
    <p class="bd-vh" id="bd-live" role="status" aria-live="polite" data-no-tr></p>
    <div class="bd-peek" id="bd-peek" aria-hidden="true" hidden></div>
    <div class="bd-menu" id="bd-menu" role="dialog" hidden></div>${more.DLG}
  </div>`;
  $('#bd-scroll').addEventListener('scroll', hidePeek, { passive: true });
}

function capHtml(cap, item) {
  const over = cap.left < 0, more = cap.bonus ? `${cap.base} + ${cap.bonus} de ${item.c === 'melee' ? 'postura' : 'aura'}` : '';
  return `<b class="${over ? 'over' : ''}">${over ? icon('warn') : ''}${over ? '−' + -cap.left : cap.left}</b><div><span>${over ? 'te pasas de capacidad' : 'de capacidad libre'}</span><small>${`usas ${cap.used} de ${cap.total}`}${more ? ` · ${more}` : ''}</small>
    <div class="bd-meter${over ? ' over' : ''}" role="meter" aria-label="Capacidad usada" aria-valuemin="0" aria-valuemax="${cap.total}" aria-valuenow="${Math.max(0, Math.min(cap.used, cap.total))}" aria-valuetext="${`usas ${cap.used} de ${cap.total}`}"><i style="--v:${+Math.min(1, Math.max(0, cap.used / Math.max(1, cap.total))).toFixed(4)}"></i></div></div>`;
}
const polChip = (b, item, i) => { const s = b.slots[i], forma = core.normPol(s.pol) !== core.factoryPol(item, i); return `<span class="bd-pol"${forma ? ' data-forma title="Con Forma"' : ''}>${s.pol ? polIcon(s.pol) : ''}${forma ? icon('forma') + vh('Con Forma') : ''}</span>`; };
function slotHtml({ b, item, bad }, i) {
  const s = b.slots[i], m = find(s.mod), name = slotName(b, i), on = bui.slot === i;
  const inside = m ? slotFace(m, { cost: slotCost(s), fit: fitOf(s.pol, m), rank: core.rankAt(s, m), pol: polChip(b, item, i), effect: effect(m, core.rankAt(s, m)) })
    : s.mod ? `<span class="bd-void">${icon('warn')}<span>Mod fuera del catálogo</span></span>`
      : `<span class="bd-void">${s.pol ? polIcon(s.pol) : icon('plus')}<span aria-hidden="true">${s.kind === 'mod' ? '' : KIND[s.kind]}</span>${core.normPol(s.pol) !== core.factoryPol(item, i) ? `<i title="Con Forma">${icon('forma')}</i>${vh('Con Forma')}` : ''}${vh('vacía')}</span>`;
  return `<button class="bd-face" type="button" data-face="${i}" aria-pressed="${on}" aria-describedby="bd-keys">${vh(name)}${inside}${bad[i] ? `<span class="bd-bad" title="${esc(bad[i])}">${icon('warn')}${vh(bad[i])}</span>` : ''}</button>
    <button class="bd-dots" type="button" data-menu="${i}" aria-haspopup="dialog" aria-label="${m ? 'Rango y Forma' : 'Poner Forma'}" title="${m ? 'Rango y Forma' : 'Poner Forma'}">${icon('forma')}</button><span class="bd-drop" aria-hidden="true"></span>`;
}
const focusKey = el => (!root?.contains(el) ? '' : el.dataset.fk ? `[data-fk="${CSS.escape(el.dataset.fk)}"]` : el.dataset.face ? `[data-face="${el.dataset.face}"]` : el.dataset.menu ? `[data-menu="${el.dataset.menu}"]` : el.closest('#bd-menu') && el.dataset.k ? `#bd-menu [data-k="${el.dataset.k}"]` : '');

/** Pone al día todo lo que depende de la build. top: la colección vuelve al principio. */
function paint({ top = false } = {}) {
  const c = cur(); if (!c) return;
  more.ready();   // antes de la lista: sin esto el primer dibujo no sabe qué arma lleva Riven
  const { b, item } = c, cap = capacity(b, item), key = focusKey(document.activeElement);
  if (bui.slot !== null && !b.slots[bui.slot]) bui.slot = null;
  if (bui.at >= b.slots.length) bui.at = 0;
  Object.assign(c, { left: cap.left, mods: b.slots.map(s => find(s.mod)), bad: {} });
  for (const p of core.problems(b, item, ctx.byU)) if (p.i >= 0) c.bad[p.i] ??= p.why;
  set($('#bd-cap'), capHtml(cap, item));
  const need = core.formaNeed(b, item);
  set($('#bd-forma'), `${icon('forma')}<b>${need.n}</b> <span>Forma</span>`);
  $('#bd-forma').title = need.level > need.slots ? 'Cuenta las que pide subir a rango 40' : '';
  $('#build-boost').checked = b.boost !== false;
  const lv = $('#build-level'), nm = $('#build-name');
  if (document.activeElement !== lv) lv.value = cap.level;
  if (document.activeElement !== nm) nm.value = b.name;
  const un = $('#build-undo'); un.disabled = !undoes().some(x => (x.now || x.was).id === b.id);   // solo si lo último fue en esta build
  if (un.disabled && document.activeElement === un) focusSlot(bui.at, true);
  $('#build-fix').classList.toggle('need', cap.left < 0);
  for (const el of $$('.bd-slot')) {
    const i = +el.dataset.slot, m = c.mods[i], s = b.slots[i];
    el.dataset.rar = (m && rarityKey(m.ra)) || ''; el.dataset.fit = m ? fitOf(s.pol, m) : '';
    el.classList.toggle('active', bui.slot === i); el.classList.toggle('filled', !!s.mod); el.classList.toggle('carry', bui.carry === i);
    set(el, slotHtml(c, i));
    for (const f of el.querySelectorAll('.bd-face, .bd-dots')) f.tabIndex = bui.at === i ? 0 : -1;
  }
  const out = (b.fuera || []).flatMap((s, k) => { const m = s.mod && find(s.mod); return s.mod ? [`<span class="bd-out-m"><b data-no-tr>${esc(m?.n || s.mod.split('/').pop())}</b><button class="btn ghost small" type="button" data-drop-out="${k}" aria-label="Descartar">${icon('close')}</button></span>`] : []; });
  $('#bd-out').hidden = !out.length;
  set($('#bd-out'), out.length ? `${icon('info')}<span>Ya no tienen ranura en este equipo:</span>${out.join('')}` : '');
  const on = bui.slot === null ? null : b.slots[bui.slot];
  $('#bd-tip').classList.toggle('on', !!on);
  set($('#bd-tip'), on ? `${icon('go')}<span>Eliges para: <b>${esc(slotName(b, bui.slot))}</b></span><button class="link" type="button" id="bd-free">Ver todos</button>` : `<span>Arrastra un mod al tablero o tócalo para ponerlo. Clic derecho en una ranura: rango y Forma.</span>`);
  $('#bd-only').classList.toggle('active', bui.room); $('#bd-only').setAttribute('aria-pressed', bui.room);
  for (const f of $$('[data-f]')) f.value = bui[f.dataset.f];
  if ($('#mod-q').value !== bui.q) $('#mod-q').value = bui.q;
  paintList(c, top);
  more.paint(c);
  if (menu) drawMenu();
  if (bui.carry !== null) markDrops({ from: bui.carry });
  if (key && document.activeElement?.closest?.(key) == null) ($(key) || more.heir(key))?.focus({ preventScroll: true });
}

/* ---------- poner, quitar y elegir ---------- */
function choose(i, { search = false } = {}) {
  const c = cur(), was = bui.slot === null ? null : c.b.slots[bui.slot]?.kind;
  more.ui.tab = 'mods';
  bui.slot = bui.slot === i ? null : i;
  if (i !== null) bui.at = i;
  const now = bui.slot === null ? null : c.b.slots[bui.slot].kind;
  if (now !== was && now) bui.q = '';
  hidePeek(); paint({ top: true });
  if (bui.slot !== null) { say(`Eliges para: ${slotName(c.b, i)}`, `${list.length} mods`); if (search) $('#mod-q').focus(); }
}
/** Pone un mod en la ranura elegida o, si no hay, en la mejor libre. to: una ranura exacta (al soltar). */
function putMod(u, to = null) {
  const c = cur(), m = find(u); if (!m) return;
  const { item } = c, b = more.with(c.b, u);
  let i = to;
  if (i === null) {
    const s = planOf(m);
    if (s.state === 'used') { hooks.toast(`Ya está puesto: ${slotName(b, s.at)}`); say(`Ya está puesto: ${slotName(b, s.at)}`); return; }
    if (s.state === 'no') { hooks.toast(s.why); say(s.why); return; }
    i = s.i;
  }
  const r = core.place(b, item, i, u, ctx.byU);
  if (r.ok && to === null && bui.slot !== null) {   // sigue la próxima ranura libre; si cambiaste uno que ya estaba, no
    const next = r.out ? -1 : r.b.slots.findIndex((s, k) => k > i && !s.mod && s.kind === 'mod');
    bui.slot = next >= 0 ? next : null;
  }
  if (r.ok) bui.at = i;
  commit(r, `${m.n}: ${slotName(b, i)}.`);
}
function takeOff(i) {
  const { b } = cur();
  return commit(core.remove(b, i), `${slotName(b, i)}: vacía.`);
}
function moveMod(from, to) {
  const { b, item } = cur(), m = find(b.slots[from].mod), r = core.move(b, item, from, to, ctx.byU);
  if (r.ok) { bui.at = to; if (bui.slot === from) bui.slot = null; }
  return commit(r, `${m?.n || 'Mod'}: ${slotName(b, to)}.`);
}
function rankTo(i, rank) {
  const { b } = cur(), m = find(b.slots[i].mod); if (!m) return;
  const r = Math.min(m.r, Math.max(0, rank));
  commit(core.setRank(b, i, r, ctx.byU), `Rango ${r} de ${m.r}.`);
}

/* ---------- menú de la ranura y «Acomodar» ---------- */
let menu = null;   // { i } o { fix: true }
function openMenu(what, anchor) {
  hidePeek(); cancelCarry();
  menu = what; if (what.i !== undefined) bui.at = what.i;
  paint();
  const el = $('#bd-menu'); el.hidden = false; el.scrollTop = 0;
  beside(el, anchor);
  el.querySelector('button, input')?.focus({ preventScroll: true });
}
function closeMenu(focus) {
  if (!menu) return;
  const { i, fix } = menu; menu = null;
  const el = $('#bd-menu'); if (el) { el.hidden = true; el._h = null; }
  if (focus) (fix ? $('#build-fix') : $(`[data-face="${i}"]`))?.focus({ preventScroll: true });
}
const act = (k, ico, name, sub, attrs = '') => `<button class="bd-act" type="button" data-k="${k}" ${attrs}>${icon(ico)}<span><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
function drawMenu() {
  const { b, item } = cur(), el = $('#bd-menu');
  if (menu.fix) {
    const left = leftNow(), over = left < 0, f = over ? core.suggestPols(b, item, ctx.byU) : null, fm = over ? core.suggestPols(b, item, ctx.byU, { move: true }) : null, r = over ? core.autoRanks(b, item, ctx.byU) : null;
    const forma = (x, k, name) => (x.ok ? act(k, 'forma', name, `${x.forma} Forma · quedan ${x.left}`) : `<p class="bd-why">${icon('info')}<span>${esc(x.why)}</span></p>`);
    el.setAttribute('aria-label', 'Acomodar la build');
    return set(el, `<header><b>Acomodar la build</b><button class="bd-x" type="button" data-k="x" aria-label="Cerrar">${icon('close')}</button></header>
      ${over ? `<p class="bd-why">${icon('warn')}<span>Te pasas por ${-left} de capacidad.</span></p>${b.boost === false ? act('boost', 'up', item.c === 'warframes' ? 'Poner el Reactor Orokin' : 'Poner el Catalizador Orokin', 'Duplica la capacidad') : ''}${forma(f, 'forma', 'Poner las Forma que faltan')}
        ${fm.ok && f.ok && fm.forma < f.forma ? act('formamove', 'refresh', 'Mover mods y poner Forma', `${fm.forma} Forma · quedan ${fm.left}`) : ''}
        ${r.ok ? act('ranks', 'down', 'Bajar rangos hasta que quepa', r.steps.length === 1 ? 'Cambia 1 mod' : `Cambia ${r.steps.length} mods`) : `<p class="bd-why">${icon('info')}<span>${esc(r.why)}</span></p>`}` : `<p class="bd-why">${icon('check')}<span>Todo cabe: quedan ${left} de capacidad.</span></p>`}
      ${act('maxranks', 'up', 'Todos los mods a rango máximo', '')}
      ${act('factory', 'undo', 'Volver a las polaridades de fábrica', '')}
      ${act('empty', 'trash', 'Quitar todos los mods', '')}`);
  }
  const { i } = menu, s = b.slots[i], m = find(s.mod), own = core.factoryPol(item, i), now = core.normPol(s.pol), rank = m && core.rankAt(s, m);
  const pols = [...new Set([null, own, now, ...core.polsFor(item, s.kind)])];
  el.setAttribute('aria-label', slotName(b, i));
  set(el, `<header><b>${esc(slotName(b, i))}</b><button class="bd-x" type="button" data-k="x" aria-label="Cerrar">${icon('close')}</button></header>
    ${m ? `<div class="bd-m-mod"${rarAttr(m)}><b data-no-tr>${esc(m.n)}</b>${costHtml(slotCost(s), fitOf(s.pol, m), m.pol)}${fxHtml(effect(m, rank))}</div>
      ${m.r ? `<h3 id="bd-h-r">Rango</h3><div class="bd-ranks" role="group" aria-labelledby="bd-h-r">${Array.from({ length: m.r + 1 }, (_, r) => `<button type="button" data-k="r${r}" data-r="${r}" aria-pressed="${r === rank}">${r}${r === rank ? icon('check') : ''}</button>`).join('')}</div>` : ''}` : ''}
    <h3 id="bd-h-p">Polaridad de la ranura</h3><div class="bd-pols" role="group" aria-labelledby="bd-h-p">${pols.map(p => `<button type="button" data-k="p${esc(p || '')}" data-p="${esc(p || '')}" aria-pressed="${p === now}">${polIcon(p)}<span>${p ? POL_NAMES[p] || esc(p) : 'Ninguna'}</span>${p === now ? icon('check') : ''}${p === own ? '<small>de fábrica</small>' : ''}</button>`).join('')}</div>
    ${s.mod ? `<div class="bd-acts">${act('change', 'search', 'Cambiar mod', '')}${act('off', 'trash', 'Quitar mod', '')}${m?.riven ? act('riven', 'edit', 'Editar Riven', '') : ''}</div>` : ''}`);
}
function menuDo(k, btn) {
  if (k === 'x') return closeMenu(true);
  const { b, item } = cur(), { i } = menu;
  if (btn.dataset.r !== undefined) return rankTo(i, +btn.dataset.r);
  if (btn.dataset.p !== undefined) return commit(core.setPol(b, item, i, btn.dataset.p || null), `${slotName(b, i)}: ${btn.dataset.p ? POL_NAMES[btn.dataset.p] : 'Sin polaridad'}.`);
  if (k === 'change') { closeMenu(); if (bui.slot === i) bui.slot = null; return choose(i, { search: true }); }
  if (k === 'off') { closeMenu(true); return takeOff(i); }
  if (k === 'riven') { closeMenu(true); return more.openRiven(b.slots[i].mod.slice(core.RIVEN.length)); }
  const ops = {
    boost: () => ({ ok: true, b: { ...b, boost: true } }), forma: () => core.suggestPols(b, item, ctx.byU), formamove: () => core.suggestPols(b, item, ctx.byU, { move: true }), ranks: () => core.autoRanks(b, item, ctx.byU),
    maxranks: () => ({ ok: true, b: { ...b, slots: b.slots.map(s => ({ ...s, rank: core.topRank(s, find(s.mod)) })) } }), factory: () => core.resetPols(b, item), empty: () => ({ ok: true, b: { ...b, slots: b.slots.map(s => ({ ...s, mod: null, rank: null })) } }),
  };
  if (!ops[k]) return;
  const r = ops[k]();
  closeMenu(true);
  if (commit(r, 'Listo.')) hooks.toast({ empty: 'Tablero vacío', factory: 'Polaridades de fábrica', maxranks: 'Mods a rango máximo', ranks: 'Rangos ajustados', boost: 'Capacidad duplicada' }[k] || `Listo con ${r.forma} Forma`);
}
/** Junto a su botón, sin salirse de la ventana. */
function beside(el, anchor, gap = 8) {
  const a = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, W = innerWidth, H = innerHeight;
  let x = a.right + gap, y = a.top;
  if (x + w > W - 8) x = a.left - w - gap;
  if (x < 8) { x = Math.min(Math.max(8, a.left), W - w - 8); y = a.bottom + gap; if (y + h > H - 8) y = a.top - h - gap; }
  el.style.left = Math.round(Math.max(8, x)) + 'px'; el.style.top = Math.round(Math.max(8, Math.min(y, H - h - 8))) + 'px';
}

/* ---------- carta grande ---------- */
let peekTimer, peekOf = null;
// Solo sale si tú llegas: con el ratón en movimiento o con las teclas de moverse. moving: la tecla de moverse que se está atendiendo ·
// rest: dónde quedó el puntero al hacer clic; si lo que cambia es la pantalla bajo un ratón quieto, no cuenta
let moving = false, rest = null;
/** Junto a lo que mira. Si es algo del tablero, donde tape menos ranuras. */
function putPeek(box, el) {
  const zone = el.closest('.bd-top, .bd-slots'); if (!zone) return beside(box, el);
  const near = [...$$('.bd-slot'), ...$$('.bd-top .gx, .bd-top .gs')].filter(x => x !== el && !x.contains(el)).map(x => x.getBoundingClientRect());
  const at = placePeek((el.closest('.bd-slot') || el).getBoundingClientRect(), box.offsetWidth, box.offsetHeight, innerWidth, innerHeight, near);
  box.style.left = at.x + 'px'; box.style.top = at.y + 'px';
}
function showPeek(el) {
  const c = cur(); if (!c || menu || drag?.on) return;
  const i = el.dataset.face, s = i !== undefined ? c.b.slots[i] : null, m = find(s ? s.mod : el.dataset.mod), box = $('#bd-peek');
  if (!box) return;
  if (!m) { const html = more.peek(el); if (!html) return; set(box, html); box.hidden = false; peekOf = el; return putPeek(box, el); }
  const x = s ? null : list.find(o => o.m.u === m.u) || (m.riven && { s: plan({ m, kinds: ['mod'] }, { ...c, left: leftNow(), mods: c.b.slots.map(o => find(o.mod)) }) }), rank = core.rankAt(s || {}, m), bad = s && core.problems(c.b, c.item, ctx.byU).find(p => p.i === +i);
  set(box, bigCard(m, { cost: s ? slotCost(s) : x?.s.cost ?? 0, fit: s ? fitOf(s.pol, m) : x?.s.fit || 'flat', rank, effect: effect(m, rank), why: bad?.why || x?.s.why || (x?.s.state === 'over' ? `Te pasarías por ${-x.s.after} de capacidad.` : ''), set: setOf(m), more: s ? '' : more.diffsHtml(el) }));
  box.hidden = false; peekOf = el; putPeek(box, el);
}
function hidePeek() { clearTimeout(peekTimer); peekOf = null; const b = $('#bd-peek'); if (b) b.hidden = true; }

/* ---------- arrastrar ---------- */
let drag = null;   // { from | u, x, y, id, on, ghost, over }
let quiet = 0, held = null;   // el clic que llega al soltar no cuenta. held: el puntero de un arrastre cancelado que sigue presionado
/** Qué pasaría al soltar en la ranura i. */
function tryDrop(src, i) {
  const { b, item } = cur(), r = src.from !== undefined ? core.move(b, item, src.from, i, ctx.byU) : core.place(more.with(b, src.u), item, i, src.u, ctx.byU);
  return r.ok ? { ok: true, left: capacity(r.b, item).left, cost: slotCost(r.b.slots[i]) } : { ok: false, why: whyOf(r.why) };
}
function markDrops(src) {
  $('.bd').classList.add('dropping');
  for (const el of $$('.bd-slot')) {
    const i = +el.dataset.slot, d = src.from === i ? null : tryDrop(src, i);
    el.dataset.drop = d ? (d.ok ? 'ok' : 'no') : 'self';
    set(el.querySelector('.bd-drop'), d ? icon(d.ok ? 'check' : 'close') : '');
  }
}
function clearDrops() { $('.bd')?.classList.remove('dropping', 'dragging', 'can-trash'); for (const el of $$('.bd-slot')) { delete el.dataset.drop; el.classList.remove('over'); } }
function startDrag() {
  const { b } = cur(), m = find(drag.from !== undefined ? b.slots[drag.from].mod : drag.u);
  hidePeek(); closeMenu(); cancelCarry();
  drag.on = true;
  drag.ghost = document.createElement('div'); drag.ghost.className = 'bd-ghost'; drag.ghost.setAttribute('aria-hidden', 'true');
  drag.ghost.innerHTML = `<div class="bm"${rarAttr(m)}>${m.img ? `<span class="bm-art"><img src="${IMG}${encodeURIComponent(m.img)}" alt="" draggable="false"></span>` : ''}<b data-no-tr>${esc(m.n)}</b></div><small></small>`;
  $('.bd').append(drag.ghost); markDrops(drag); $('.bd').classList.add('dragging');
  if (drag.from !== undefined) $('.bd').classList.add('can-trash');
}
function overDrag(x, y) {
  drag.px = x; drag.py = y;
  drag.ghost.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  aim(x, y);
  edge ||= requestAnimationFrame(edgeStep);
}
let edge = 0, edgeAt = 0;
/** Cerca del borde se desplaza la página, y sigue mientras el puntero esté ahí. Arriba, el borde empieza bajo la barra fija. */
function edgeStep(now) {
  edge = 0;
  const main = drag?.on && root.closest('.main'), way = !main ? 0 : drag.py < $('.bd-bar').getBoundingClientRect().bottom + 24 ? -1 : drag.py > innerHeight - 40 ? 1 : 0;
  if (!way) { edgeAt = 0; return; }
  const was = main.scrollTop;
  main.scrollTo({ top: was + way * (edgeAt ? Math.min(40, (now - edgeAt) * 0.8) : 8), behavior: 'instant' });
  if (main.scrollTop === was) { edgeAt = 0; return; }   // ya no hay más
  edgeAt = now; aim(drag.px, drag.py);
  edge = requestAnimationFrame(edgeStep);
}
/** Qué hay bajo el puntero y qué pasaría al soltar. */
function aim(x, y) {
  const at = document.elementFromPoint(x, y), el = at?.closest?.('.bd-slot'), i = el && root.contains(el) ? +el.dataset.slot : null;
  const zone = i !== null ? i : drag.from !== undefined && at?.closest?.('.bd-col') && root.contains(at) ? 'off' : null;
  if (zone === drag.over) return;
  drag.over = zone;
  for (const s of $$('.bd-slot')) s.classList.toggle('over', s === el);
  $('.bd-trash').classList.toggle('over', zone === 'off');
  const d = typeof zone === 'number' && zone !== drag.from ? tryDrop(drag, zone) : null;
  drag.ghost.dataset.ok = d ? d.ok : zone === 'off' ? 'off' : '';
  drag.ghost.querySelector('small').textContent = !d ? (zone === 'off' ? 'Suelta para quitarlo' : '') : !d.ok ? d.why : d.left < 0 ? `Te pasarías por ${-d.left} de capacidad.` : `Quedarían ${d.left} de capacidad.`;
}
function endDrag(drop, up = false) {
  if (!drag) return;
  const { on, over, from, u, ghost, timer, id } = drag;
  clearTimeout(timer); ghost?.remove(); drag = null;
  if (!on) return;
  $('.bd-trash')?.classList.remove('over'); clearDrops();
  if (!up) held = id;
  if (!drop || over === null || over === undefined || over === from) return;
  if (over === 'off') return takeOff(from);
  if (from !== undefined) moveMod(from, over); else putMod(u, over);
}

/* ---------- teclado ---------- */
/** Vecino en el tablero: la fila de arriba (aura, Exilus) y filas de cuatro. */
function neighbor(b, i, k) {
  const top = b.slots.flatMap((s, j) => (s.kind === 'mod' ? [] : [j])), rest = b.slots.flatMap((s, j) => (s.kind === 'mod' ? [j] : [])), rows = [];
  if (top.length) rows.push(top);
  for (let j = 0; j < rest.length; j += 4) rows.push(rest.slice(j, j + 4));
  const r = rows.findIndex(x => x.includes(i)), at = rows[r].indexOf(i), flatRows = rows.flat(), n = flatRows.indexOf(i);
  if (k === 'ArrowLeft' || k === 'ArrowRight') return flatRows[n + (k === 'ArrowRight' ? 1 : -1)] ?? i;
  if (k === 'Home') return flatRows[0];
  if (k === 'End') return flatRows.at(-1);
  const to = rows[r + (k === 'ArrowDown' ? 1 : -1)]; if (!to) return i;
  const mid = (at + 0.5) / rows[r].length;
  return to[Math.min(to.length - 1, Math.floor(mid * to.length))];
}
function focusSlot(i, still = false) {
  bui.at = i;
  for (const f of $$('.bd-face, .bd-dots')) f.tabIndex = +(f.dataset.face ?? f.dataset.menu) === i ? 0 : -1;
  $(`[data-face="${i}"]`)?.focus({ preventScroll: still });
}
function cancelCarry() { if (bui.carry === null) return false; bui.carry = null; clearDrops(); for (const el of $$('.bd-slot.carry')) el.classList.remove('carry'); return true; }
let typed = { i: -1, n: '', t: 0 };
function slotKey(e, i) {
  const { b } = cur(), s = b.slots[i], m = find(s.mod), k = e.key;
  if (/^(Arrow(Left|Right|Up|Down)|Home|End)$/.test(k)) {
    const to = neighbor(b, i, k); focusSlot(to);
    if (bui.carry !== null && to !== bui.carry) { const d = tryDrop({ from: bui.carry }, to); say(slotName(b, to), d.ok ? 'Aquí sí se puede.' : d.why); }
    return true;
  }
  if (bui.carry !== null && (k === ' ' || k === 'Enter')) { const from = bui.carry; cancelCarry(); if (from !== i) moveMod(from, i); else say('Se queda donde estaba.'); return true; }
  if (k === ' ' && s.mod) { bui.carry = i; hidePeek(); $(`[data-slot="${i}"]`).classList.add('carry'); markDrops({ from: i }); say(`Llevas ${m?.n || 'Mod'}.`, 'Flechas para elegir la ranura, Espacio para soltar, Esc para cancelar.'); return true; }
  if ((k === 'Delete' || k === 'Backspace') && s.mod) { cancelCarry(); takeOff(i); return true; }
  if (m && (k === '+' || k === '-')) { rankTo(i, core.rankAt(s, m) + (k === '+' ? 1 : -1)); return true; }
  if (m && /^\d$/.test(k)) {   // «1» y «0» seguidos son 10
    const two = typed.i === i && Date.now() - typed.t < 900 ? typed.n + k : '', n = two && +two <= m.r ? two : k;
    typed = { i, n, t: Date.now() }; rankTo(i, +n); return true;
  }
  return false;
}
function cardKey(e, el) {
  const cs = cards(), i = cs.indexOf(el), top = cs[0].offsetTop, cols = Math.max(1, cs.findIndex(c => c.offsetTop !== top) < 0 ? 1 : cs.findIndex(c => c.offsetTop !== top));
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + cols, ArrowUp: i - cols, Home: 0, End: cs.length - 1 }[e.key];
  if (to === undefined) return false;
  if (to < 0) { $('#mod-q').focus(); return true; }
  if (to >= cs.length && drawn < list.length) drawMore();
  const now = cards(), el2 = now[Math.min(to, now.length - 1)];
  for (const c of now) c.tabIndex = c === el2 ? 0 : -1;
  el2.focus(); return true;
}

// LOOK: lo que tiene carta grande · TRY: lo que se puede probar antes de ponerlo
const LOOK = '.bd-face, .bm[data-mod], [data-pv], .gx[data-arc]', TRY = '.bm[data-mod], [data-pv]';
/* ---------- una sola vez, al abrir la app ---------- */
export function bindBuilds(el, h) {
  root = el; hooks = { ...hooks, ...h };
  let named = false, qTimer;
  el.addEventListener('input', e => {
    const x = e.target;
    if (more.input(x)) return;
    if (x.id === 'build-q') { bui.pickQ = x.value; $('#bd-found').innerHTML = foundHtml(); }
    if (x.id === 'mod-q') { bui.q = x.value; clearTimeout(qTimer); qTimer = setTimeout(() => { if (cur()) { hidePeek(); paint({ top: true }); } }, 90); }
    if (x.id === 'build-name') {   // escribir el nombre es un solo cambio para deshacer
      if (!named) { store.undo.note('builds'); named = true; }
      const name = x.value.slice(0, 80).trim() || 'Build';
      store.data.builds = all().map(b => (b.id === bui.open ? { ...b, name, at: Date.now() } : b)); store.save();
      $('#build-undo').disabled = false;
    }
  });
  el.addEventListener('change', e => {
    const x = e.target, c = cur();
    if (more.change(x)) return;
    if (x.id === 'build-name') { named = false; x.value = getBuild(bui.open)?.name || ''; return; }
    if (x.dataset.f) { bui[x.dataset.f] = x.value; return paint({ top: true }); }
    if (!c) return;
    if (x.id === 'build-boost') commit({ ok: true, b: { ...c.b, boost: x.checked } });
    if (x.id === 'build-level') { const r = core.setLevel(c.b, c.item, x.value === '' ? null : +x.value); commit(r); x.value = core.levelOf(r.b, c.item); }
  });
  el.addEventListener('click', e => {
    if (held !== null || Date.now() - quiet < 60) { e.preventDefault(); return; }
    const x = e.target, b = x.closest('button'), id = b?.id;
    if (x.closest('#bd-dlg') || b?.dataset.paste !== undefined) return void more.click(x, b, e.detail === 0);
    const nw = x.closest('[data-new]');
    if (nw) { const made = newBuild(ctx.items.get(nw.dataset.new)); bui.pickQ = ''; openBuild(made.id); return hooks.toast('Build creada'); }
    const row = x.closest('[data-build]');
    if (row) return openBuild(row.dataset.build);
    if (!cur()) return;
    if (x.closest('#bd-menu')) { if (b?.dataset.k) menuDo(b.dataset.k, b); return; }
    if (id === 'build-fix') return menu?.fix ? closeMenu(true) : (closeMenu(), openMenu({ fix: true }, b));
    if (b?.dataset.menu) { const i = +b.dataset.menu; return menu?.i === i ? closeMenu(true) : (closeMenu(), openMenu({ i }, b.closest('.bd-slot'))); }
    closeMenu();
    if (more.click(x, b, e.detail === 0)) return hidePeek();
    if (id === 'build-back') { bui.open = null; hidePeek(); renderBuilds(el); return $('#build-q')?.focus({ preventScroll: true }); }
    if (id === 'build-dup') { const c = duplicateBuild(bui.open); openBuild(c.id); return hooks.toast('Build duplicada'); }
    if (id === 'build-undo') return hooks.undo();
    if (id === 'build-del') {   // el primer toque pregunta; el segundo, en 4 s, borra
      const say2 = b.querySelector('span');
      if (!b.dataset.armed) { b.dataset.armed = '1'; say2.textContent = '¿Seguro? Toca otra vez'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; say2.textContent = 'Borrar'; } }, 4000); return; }
      deleteBuild(bui.open); bui.open = null; renderBuilds(el); ($('[data-build]') || $('#build-q')).focus({ preventScroll: true }); return hooks.toast('Build borrada');
    }
    if (id === 'bd-only') { bui.room = !bui.room; return paint({ top: true }); }
    if (id === 'bd-clear') { Object.assign(bui, { q: '', rar: '', pol: '', show: '', room: false }); paint({ top: true }); return $('#mod-q').focus(); }
    if (id === 'bd-free') { const i = bui.slot; choose(i); return focusSlot(i, true); }
    if (b?.dataset.dropOut) { const { b: now } = cur(), k = +b.dataset.dropOut; commit({ ok: true, b: { ...now, fuera: now.fuera.filter((_, j) => j !== k) } }, 'Descartado.'); const more = $('[data-drop-out]'); return more ? more.focus() : focusSlot(bui.at, true); }
    const mod = x.closest('[data-mod]');
    if (mod) { hidePeek(); return putMod(mod.dataset.mod); }
    const slot = x.closest('[data-slot]');
    if (slot) { cancelCarry(); choose(+slot.dataset.slot, { search: e.detail === 0 }); }   // con el teclado, sigue el buscador
  });
  el.addEventListener('contextmenu', e => {
    const s = e.target.closest('.bd-slot'); if (!s || !cur()) return;
    e.preventDefault(); if (drag?.on) return;
    endDrag(false); closeMenu(); openMenu({ i: +s.dataset.slot }, s);
  });
  el.addEventListener('keydown', e => {
    if (!cur() || e.target.closest('#bd-dlg')) return;
    const x = e.target, done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') {
      if (drag?.on) { endDrag(false); return done(); }
      if (cancelCarry()) { say('Se queda donde estaba.'); return done(); }
      if (menu) { closeMenu(true); return done(); }
      if (peekOf) { hidePeek(); return done(); }
      if (/^(mod|px)-q$/.test(x.id) && x.value) return;   // el buscador se borra solo
      if (more.key(e, x)) return done();
      if (bui.slot !== null) { choose(bui.slot); return done(); }
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (x.dataset.face && slotKey(e, +x.dataset.face)) return done();
    if (x.closest('#bd-rivs') && more.roam(e, [...$('#bd-rivs').children, ...cards()], x, () => $('#mod-q').focus())) return done();
    if (x.dataset.mod && cardKey(e, x)) return done();
    if (more.key(e, x)) return done();
    if (x.id === 'mod-q' && e.key === 'ArrowDown') { cards()[0]?.focus(); return done(); }
    if (x.id === 'mod-q' && e.key === 'Enter' && x.value.trim()) { clearTimeout(qTimer); bui.q = x.value; paint({ top: true }); const first = list.find(o => o.s.state !== 'used'); if (first) putMod(first.m.u); return done(); }
    if (x.closest('.bd-ranks, .bd-pols') && /^Arrow/.test(e.key)) {
      const g = [...x.parentElement.children], n = g[g.indexOf(x) + (/Right|Down/.test(e.key) ? 1 : -1)]; n?.focus(); return done();
    }
  });
  // la carta grande: con el ratón espera un momento; con el teclado sale enseguida
  document.addEventListener('keydown', e => { moving = /^(Tab|Arrow(Left|Right|Up|Down)|Home|End)$/.test(e.key); if (moving) setTimeout(() => { moving = false; }); }, true);
  for (const k of ['pointerdown', 'pointerup']) document.addEventListener(k, e => { rest = { x: e.clientX, y: e.clientY }; }, true);
  const over = e => {
    if (e.pointerType === 'touch' || drag || (rest && rest.x === e.clientX && rest.y === e.clientY)) return;
    rest = null;
    const on = e.target.closest?.(LOOK);
    if (on === peekOf && on) return;
    hidePeek(); more.hover(on?.matches(TRY) ? on : null); if (on) peekTimer = setTimeout(() => showPeek(on), 320);
  };
  el.addEventListener('pointerover', over);
  el.addEventListener('pointermove', e => { if (rest) over(e); });   // tras un clic, cuenta desde que se mueve de verdad
  el.addEventListener('pointerleave', () => { hidePeek(); more.hover(null); });
  el.addEventListener('focusin', e => { const on = e.target.closest?.(LOOK), keys = on?.matches(':focus-visible'); if (keys && on.matches(TRY)) { more.preview(on); on.setAttribute('aria-describedby', 'bd-pvt'); } else if (!on?.matches(TRY)) more.hover(null);
    // el foco que pone el programa no la abre; si ya estaba abierta en esa ranura (cambiaste el rango), se pone al día
    if (keys && (moving || (peekOf?.dataset.face !== undefined && peekOf.dataset.face === on.dataset.face))) showPeek(on); else if (!e.target.closest?.('#bd-peek')) hidePeek(); });
  document.addEventListener('pointerdown', e => { if (menu && !e.target.closest?.('#bd-menu, [data-menu], #build-fix')) closeMenu(); }, true);

  el.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || drag || !cur()) return;
    const card = e.target.closest('.bm[data-mod]'), face = e.target.closest('.bd-face');
    if (!card && !(face && cur().b.slots[face.dataset.face]?.mod)) return;
    if (card?.dataset.state === 'used') return;
    drag = { ...(card ? { u: card.dataset.mod } : { from: +face.dataset.face }), x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch' };
    // con el dedo, primero hay que dejarlo un momento: así deslizar sigue moviendo la lista
    if (drag.touch) drag.timer = setTimeout(() => { if (drag) { startDrag(); overDrag(drag.x, drag.y); } }, 260);
  });
  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) {
      const far = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
      if (drag.touch) { if (far > 10) endDrag(false); return; }
      if (far < 6) return;
      startDrag();
    }
    e.preventDefault(); overDrag(e.clientX, e.clientY);
  });
  const inside = e => e.clientX >= 0 && e.clientY >= 0 && e.clientX <= innerWidth && e.clientY <= innerHeight;
  window.addEventListener('pointerup', e => {
    const was = drag?.on && e.pointerId === drag.id;
    if (drag && e.pointerId === drag.id) { if (was) overDrag(e.clientX, e.clientY); endDrag(inside(e), true); }
    if (was || e.pointerId === held) { held = null; quiet = Date.now(); }
  });
  window.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) endDrag(false, true); if (e.pointerId === held) held = null; });
  // si se soltó fuera de la ventana no llega el pointerup: lo siguiente que hagas ya cuenta
  window.addEventListener('pointerdown', () => { held = null; }, true);
  window.addEventListener('pointermove', e => { if (e.pointerId === held && !e.buttons) held = null; });
  window.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') held = null; }, true);
  window.addEventListener('blur', () => endDrag(false));
  document.addEventListener('touchmove', e => { if (drag?.on) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && drag?.on) { e.preventDefault(); e.stopPropagation(); endDrag(false); } }, true);
}
