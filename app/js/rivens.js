// La sección Rivens: los tuyos, analizar uno, probabilidades antes de ciclar, comparar dos al ciclar, qué buscar por arma y anuncios parecidos en Warframe Market.
// Los cálculos los hace riven-core.js; lo de la pantalla del juego lo entiende riven-read.js; lo que se ve lo arma riven-view.js.
// Las probabilidades las calcula riven-odds.js y las dibuja riven-odds-view.js. «Buscar y avisar» es de riven-watch-view.js.
// Un Riven leído nunca se usa hasta que tú lo confirmas. Aquí no se publica ni se compra nada.
import { store } from './store.js';
import { t, locale } from './i18n.js';
import { plain } from './finder-core.js';
import { span } from './plan-core.js';
import { copyText, rivenOcr, canReadRiven, rivenKey, canRivenKey, onWindow, notify } from './net.js';
import { emptyState, skeleton } from './look.js';
import { icon } from './icons.js';
import { esc } from './build-card.js';
import { loadGameData } from './game-data.js';
import { makeData } from './build-stats.js';
import * as core from './riven-core.js';
import { cleanRiven, okId, indexMods, normalizeBuild } from './builds-core.js';
import { rivenDraft, checkRiven, numOf } from './build-extra.js';
import { BUILD_CATS, getBuild, newBuild, putRiven, syncRiven, openBuild } from './builds.js';
import { readRivens, fixCard, toRiven, pairUp } from './riven-read.js';
import { rivenAds, FULL } from './market.js';
import { openMove } from './ledger.js';
import { GONE } from './market-core.js';
import * as view from './riven-view.js';
import { makeOdds, inSlices, recipes } from './riven-odds.js';
import * as odds from './riven-odds-view.js';
import { watch } from './riven-watch.js';
import { makeWatchTab } from './riven-watch-view.js';

const TABS = [['mine', 'rivens', 'Mis Rivens'], ['check', 'scan', 'Analizar'], ['odds', 'progress', 'Probabilidades'], ['compare', 'refresh', 'Comparar'], ['weapon', 'search', 'Por arma'], ['market', 'market', 'En Market'], ['watch', 'alarms', 'Buscar y avisar']];
const blank = () => ({ id: null, name: '', pol: '', rank: 8, pos: [0, 1, 2].map(() => ({ k: '', v: '' })), neg: { k: '', v: '' }, mr: '', rerolls: '' });
/** Lo que se ve. a: el que analizas (y el anterior al comparar); b: el nuevo (o el de un anuncio, con ad: true);
    read: lo leído de la pantalla, sin confirmar: { cards, doubts: lo que falta saber de las dos juntas, many, picked: tú dijiste cuál es el anterior }. */
export const vui = { tab: 'mine', slug: null, u: null, build: '', mode: null, a: blank(), b: blank(), errs: { a: false, b: false }, read: null, reading: false, readErr: '', q: '', sort: 'score', want: 'like', on: false, order: 'sim', more: false };
let root = null, hooks = { toast() {} }, catalog = null, raw = null, K = null, failed = false, names = null;
const $ = s => root?.querySelector(s), $$ = s => [...(root?.querySelectorAll(s) || [])];

/* ---------- datos ---------- */
export function indexRivens(c) { catalog = c; K = null; seek.index(c); }
function load() { return loadGameData().then(d => { raw = d; failed = false; }, () => { failed = true; }).then(() => paint()); }
/** Todo lo que se calcula sale de aquí. false si los datos no han llegado. */
function ready() {
  if (!raw || !catalog) return false;
  if (K?.of === catalog) return true;
  const D = makeData({ catalog, ...raw }), R = core.makeRivens({ rivens: raw.rivens, stats: raw.stats, catalog }, D), at = new Map(catalog.items.map(i => [i.u, i]));
  const weapons = R.list.map(w => { const items = R.itemsOf(w.slug), it = at.get(w.u) || items[0], name = at.get(w.u)?.n || w.n; return { ...w, name, items, img: it?.img || null, also: items.map(i => i.n).filter(n => n !== name).slice(0, 3).join(', '), hay: plain([name, w.n, ...items.flatMap(i => [i.n, i.en || ''])].join(' ')) }; }).sort((x, y) => x.name.localeCompare(y.name));
  K = { of: catalog, D, R, at, byU: indexMods(catalog.mods), weapons, bySlug: new Map(weapons.map(w => [w.slug, w])) };
  return true;
}
const weapon = (slug = vui.slug) => K.bySlug.get(slug) || null;
const itemOf = (slug = vui.slug) => { const l = weapon(slug)?.items || []; return (slug === vui.slug && l.find(i => i.u === vui.u)) || l.find(i => store.status(i.u) === 'owned') || l[0]; };
const buildsOf = slug => { const us = new Set((weapon(slug)?.items || []).map(i => i.u)); return (store.data.builds || []).filter(b => us.has(b.u)); };
/** Con qué se calcula: la build de referencia o una tuya, y qué ataque. */
function opts() {
  const b = vui.build && getBuild(vui.build), it = b && K.at.get(b.u);
  return { ...(it ? { build: normalizeBuild(b, it, K.byU) } : {}), ...(vui.mode !== null ? { mode: vui.mode } : {}) };
}
function pickWeapon(slug, u = null) {
  typing = null;
  if (vui.slug !== slug) {
    Object.assign(vui, { build: '', mode: null });
    // Un Riven guardado es de su arma. Si la cambias en su formulario, lo escrito queda como uno nuevo; si solo consultas otra arma, el formulario se vacía.
    const form = ['check', 'compare'].includes(vui.tab), had = vui.a.id || vui.b.id;
    if (had) for (const k of ['a', 'b']) { vui[k] = form && !vui[k].ad ? { ...vui[k], id: null } : blank(); vui.errs[k] = false; } else if (vui.b.ad) vui.b = blank();
  }
  vui.slug = slug; vui.u = u || itemOf(slug)?.u || null;
}

/* ---------- «Buscar y avisar» ---------- */
const seek = makeWatchTab({
  $: s => $(s), set, say, toast: x => hooks.toast(x), redraw, reopen, on: () => vui.tab === 'watch' && !!root?.closest('.view.active'), K: () => (ready() ? K : null), slug: () => vui.slug, u: () => itemOf()?.u || null, pick: pickWeapon,
  bar: () => bar().replace(/<label class="ri-f"><span>(Calcular con|Ataque)<\/span>[\s\S]*?<\/label>/g, ''),   // el vigilante califica con la build de referencia
  mine: slug => mine().filter(x => K.R.weapon(x.r.weapon)?.slug === slug).map(x => ({ id: x.id, name: x.r.name, r: x.r })),
  compare(r, more, s, id) { if (!loadMine(id)) return; Object.assign(vui, { u: s.u || vui.u, build: '', mode: null }); vui.b = { ...draftOf(r, more), ad: 'watch' }; vui.errs.b = false; go('compare'); },
});
/** Para pruebas: otro vigilante, con reloj y red de mentira. */
export const useWatch = w => seek.use(w);
/** «Avísame de uno así»: from dice de dónde salen las estadísticas. */
const likeBtn = (from, note = '') => `<div class="ri-acts"><button class="btn small ghost" type="button" data-ri="like" data-from="${from}" data-k="ri-like-${from}">${icon('alarms')}<span>Avísame de uno así</span></button>${note ? `<span class="ri-hint">${note}</span>` : ''}</div>`;
function like(from) {
  const neg = l => (l?.length ? { mode: 'ok', list: l } : { mode: 'none' });
  if (from === 'odds') { const { P } = oddsOf(judge(vui.a), 0); return { pos: P.want, need: P.need, neg: P.neg === 'any' ? null : neg(P.neg === 'soft' ? P.soft : P.neg === 'pick' ? P.ok : []) }; }
  const r = from === 'market' ? target().r : judge(vui[from]).riven;
  return { pos: r?.pos.map(x => x.k), neg: r?.neg ? neg([r.neg.k]) : null };
}

/* ---------- tus Rivens: store.data.rivens = [{ id, at, …riven, mr?, rerolls?, odds?: lo elegido en Probabilidades }], los mismos de las builds ---------- */
const saved = () => (Array.isArray(store.data.rivens) ? store.data.rivens : []);
/** Los que sirven; uno dañado no se muestra, pero tampoco se borra. */
const mine = () => saved().flatMap(r => { const c = cleanRiven(r); return c && typeof r.id === 'string' && okId(r.id) ? [{ id: r.id, at: r.at || 0, mr: whole(r.mr), rerolls: whole(r.rerolls), r: c }] : []; });
/** El guardado que corresponde a ese borrador, si todavía existe y es de esta arma. */
const rowOf = d => (d.id && saved().find(r => r?.id === d.id && K.R.weapon(r.weapon)?.slug === vui.slug)) || null;
const whole = v => (/^\s*\d{1,4}\s*$/.test(String(v ?? '')) ? Number(v) : null);
/** Hay algo escrito en ese campo y no es un número entero. */
const badNum = (d, k) => String(d[k] ?? '').trim() !== '' && whole(d[k]) === null, NUMS = ['rerolls', 'mr'];
const draftOf = (r, more = {}) => ({ ...blank(), ...rivenDraft(r, core.attrsFor(r.weapon, K.R)), id: null, mr: more.mr ?? '', rerolls: more.rerolls ?? '' });
const empty = d => ![...d.pos, d.neg].some(x => x.k || String(x.v).trim());
/** Lo escrito, revisado: { empty } o { errs, riven, score }. La polaridad no cambia la nota: no se espera por ella. */
function judge(d) {
  if (empty(d)) return { empty: true, errs: [], riven: null, score: null };
  const w = weapon(), attrs = core.attrsFor(w, K.R), c = checkRiven({ ...d, pol: d.pol || 'madurai' }, attrs, w.slug), rowAt = at => (at === 3 ? d.neg : d.pos[at]);
  // ¿Se perdió el punto? «1699» quizá es 169.9: se ofrece como lo escribirías a ese rango.
  if (!c.riven) { const full = x => x.k && String(x.v).trim(), shape = `${d.pos.filter(full).length}+${full(d.neg) ? 1 : 0}`; return { errs: c.errs.map(e => (e.top ? { ...e, maybe: core.lostPoint(w, rowAt(e.at).k, numOf(rowAt(e.at).v), { shape, rank: d.rank, good: e.at !== 3 }, K.R) } : e)), riven: null, score: null }; }
  const riven = { ...c.riven, pol: d.pol || null, mr: whole(d.mr), rerolls: whole(d.rerolls) }, score = core.score(riven, itemOf(), K.R, opts());
  return { errs: (score.errs || []).map(e => (e.maybe ? { ...e, maybe: core.rankValue(e.maybe, d.rank, attrs.find(a => a.slug === rowAt(e.at).k), e.at !== 3) } : e)), riven, score };
}
/** El nombre que le toca por sus estadísticas, si no hay duda del orden. */
const autoName = r => { const n = r && core.rivenName(r, K.R); return n?.sure ? n.name : ''; };
function keep(side) {
  const d = vui[side], j = judge(d); vui.errs[side] = true;
  if (!d.pol && j.riven) { paintOut(); $(`[data-f="${side}:pol"]`)?.focus(); return null; }
  if (!j.riven || j.score?.errs?.length) { paintOut(); $(`[data-side="${side}"] [aria-invalid="true"]`)?.focus(); hooks.toast('Revisa los datos marcados.'); return null; }
  const odd = NUMS.find(k => badNum(d, k)); if (odd) { paintOut(); $(`[data-f="${side}:${odd}"]`)?.focus(); hooks.toast('Los ciclos y la maestría van con números enteros.'); return null; }
  const { mr, rerolls, ...riven } = { ...j.riven, name: d.name.trim() || autoName(j.riven) }, ids = new Set([...saved().map(r => r?.id), ...(store.data.builds || []).flatMap(b => Object.keys(b.rivens || {}))]);
  const old = rowOf(d); let id = old?.id; if (!id) { let n = Date.now(); do id = 'r' + (n++).toString(36); while (ids.has(id)); }
  const row = { ...old, ...(!old && oddsMem.has(vui.slug) ? { odds: oddsMem.get(vui.slug) } : {}), ...riven, id, at: Date.now() }; for (const [k, v] of [['mr', mr], ['rerolls', rerolls]]) if (v === null) delete row[k]; else row[k] = v;
  store.undo.note('rivens'); store.data.rivens = old ? saved().map(r => (r === old ? row : r)) : [row, ...saved()]; store.save();
  syncRiven(id, riven); Object.assign(d, { id, name: riven.name }); vui.errs[side] = false;
  return id;
}

/** ¿Lo escrito ya no es lo guardado? Un número a otro rango puede variar una nada. */
function dirty(d, j) {
  const row = rowOf(d), c = row && cleanRiven(row), r = j.riven; if (!c || !r) return false; const near = (x, y) => x.length === y.length && x.every((o, i) => o.k === y[i].k && Math.abs(Math.abs(o.v) - Math.abs(y[i].v)) < .02), name = d.name.trim(), old = c.name || '';
  return !near(r.pos, c.pos) || !near(r.neg ? [r.neg] : [], c.neg ? [c.neg] : []) || (r.pol || null) !== (c.pol || null) || (r.rank ?? 8) !== (c.rank ?? 8) || (name !== old && (name || autoName(r)) !== old) || NUMS.some(k => !badNum(d, k) && whole(d[k]) !== whole(row[k]));
}

/* ---------- dibujar ---------- */
/** Cambia el contenido sin perder el foco ni dónde ibas escribiendo. */
function set(el, html) {
  if (!el || el._h === html) return;
  const on = el.contains(document.activeElement) ? document.activeElement : null, k = on?.dataset.k, at = on && 'selectionStart' in on ? on.selectionStart : null;
  el._h = html; el.innerHTML = html;
  if (!k) return;
  const to = el.querySelector(`[data-k="${CSS.escape(k)}"]`); to?.focus({ preventScroll: true });
  if (to && at !== null && /^(text|search)$/.test(to.type)) try { to.setSelectionRange(at, at); } catch { /* este campo no lo admite */ }
}
/** Dibuja de nuevo aunque el texto sea igual: cuando el borrador cambia desde aquí, lo que escribiste en los campos ya no vale. */
function redraw() { const b = $('#ri-b'); if (b) b._h = null; paint(); }
let sayTimer, seen = { id: null, n: null };   // seen: los ciclos guardados del Riven abierto la última vez que se dibujó
function say(text) { clearTimeout(sayTimer); sayTimer = setTimeout(() => { const el = $('#ri-live'); if (el) el.textContent = text; }, 60); }
export function renderRivens(el) {
  if (el) root = el; if (!root) return;
  if (!raw && !failed) load();
  paint();
}
function paint() {
  if (!root) return;
  if (!$('#ri-b')) root.innerHTML = `<div class="ri"><div class="chips al-tabs" role="tablist" aria-label="Rivens">${TABS.map(([k, ico, n]) => `<button class="chip" type="button" role="tab" id="ri-t-${k}" aria-controls="ri-b" data-tab="${k}">${icon(ico)}${n}</button>`).join('')}</div>
    <p class="bd-vh" id="ri-live" role="status"></p><div id="ri-b" role="tabpanel"></div></div><dialog class="reward ri-dlg" id="ri-dlg" aria-labelledby="ri-dt"></dialog>`;
  for (const b of $$('[data-tab]')) { const on = b.dataset.tab === vui.tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (b.dataset.tab === 'watch') seek.mark(b); }
  $('#ri-b').setAttribute('aria-labelledby', 'ri-t-' + vui.tab);
  if (!ready()) return set($('#ri-b'), failed ? emptyState({ title: 'No se pudieron leer los datos', text: 'Hacen falta los datos de los Rivens, que vienen con la app.', action: { id: 'ri-again', text: 'Reintentar' } }) : skeleton(3));
  if (vui.slug && !weapon()) vui.slug = null;
  if (vui.build && !getBuild(vui.build)) vui.build = '';
  // Si sus ciclos guardados cambiaron sin pasar por el campo (al deshacer), el campo los sigue.
  const row = rowOf(vui.a), n = row && whole(row.rerolls); if (row && seen.id === row.id && seen.n !== n) vui.a.rerolls = n ?? ''; seen = { id: row?.id, n };
  const was = $('#ri-ws') && !$('#ri-ws').hidden ? $('#ri-q').value : null;
  set($('#ri-b'), { mine: mineHtml, check: checkHtml, odds: oddsHtml, compare: cmpHtml, weapon: weaponHtml, market: marketHtml, watch: seek.shell }[vui.tab]());
  if (was !== null && $('#ri-q')) { $('#ri-q').value = was; openList(); }
  reopen(); paintOut();
  if (vui.tab === 'market') { paintAds(); searchAds(); }
  if (vui.tab === 'watch') seek.paint();
}
function bar() {
  const w = weapon(), S = w && itemOf() ? core.suggest(itemOf(), K.R) : null;
  return view.weaponBar({ w, items: w?.items || [], u: itemOf()?.u, builds: w ? buildsOf(w.slug) : [], build: vui.build, modes: S?.modes || [], mode: vui.mode });
}
const noWeapon = text => emptyState({ title: 'Primero elige el arma', text });
const readBtn = (n = 1) => `<button class="btn" type="button" data-ri="read" data-k="ri-read"${vui.reading ? ' disabled' : ''}>${icon('scan')}<span>${vui.reading ? 'Leyendo la pantalla…' : n > 1 ? 'Leer las dos cartas de la pantalla' : 'Leer de la pantalla'}</span></button>`;
const readNote = () => (vui.readErr ? `<p class="ri-warn" role="alert">${icon('warn')}<span>${esc(vui.readErr)}</span></p>` : '');

/** La carta, con su botón de probabilidades junto a «Comparar». */
const cardHtml = x => view.rivenCard(x, K.R).replace(/<button[^>]*data-ri="cmp"[\s\S]*?<\/button>/, b => `${b}<button class="btn small ghost" type="button" data-ri="odds" data-id="${esc(x.id)}">${icon('progress')}<span>Probabilidades</span></button>`);
function mineHtml() {
  const all = mine(); if (!all.length) return `${emptyState({ title: 'Aún no tienes Rivens guardados', text: 'Escribe uno o léelo de la pantalla: aquí verás su calificación y podrás ponerlo en tus builds.', action: { id: 'ri-first', text: 'Agregar mi primer Riven' } })}`;
  const q = plain(vui.q), list = all.map(x => { const w = K.R.weapon(x.r.weapon), W = w && weapon(w.slug), r = { ...x.r, weapon: w?.slug || x.r.weapon }, P = core.possible(r, K.R); return { ...x, r, W, name: x.r.name, weapon: W?.name || x.r.weapon || '?', img: W?.img, stats: P.stats, score: W ? core.score(r, itemOf(w.slug), K.R) : null, can: { build: !!W?.items.some(i => BUILD_CATS.includes(i.c)) } }; });
  const by = { score: (x, y) => (y.score?.total ?? -1) - (x.score?.total ?? -1), weapon: (x, y) => x.weapon.localeCompare(y.weapon), at: (x, y) => y.at - x.at }[vui.sort], seen = list.filter(x => !q || plain(`${x.name} ${x.weapon} ${x.W?.n || ''}`).includes(q)).sort(by);
  return `<div class="ri-bar1"><label class="ri-in">${icon('search')}<input id="ri-mq" data-k="ri-mq" type="search" value="${esc(vui.q)}" placeholder="Busca entre tus Rivens…" aria-label="Busca entre tus Rivens" autocomplete="off"></label>
      <label class="ri-f line"><span>Ordenar</span><select id="ri-sort" data-k="ri-sort">${[['score', 'Mejor calificación'], ['weapon', 'Arma'], ['at', 'Más recientes']].map(([k, n]) => `<option value="${k}"${k === vui.sort ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      <span class="ri-count">${seen.length === 1 ? '1 Riven' : `${seen.length} Rivens`}</span><button class="btn" type="button" data-ri="new">${icon('plus')}<span>Agregar un Riven</span></button></div>
    ${seen.length ? `<div class="ri-cards af-stag">${seen.map(cardHtml).join('')}</div>` : '<p class="ri-hint">Ninguno de tus Rivens se llama así.</p>'}
    <p class="ri-hint">Se califican con una build de referencia de cada arma. Las letras y la calificación son estimaciones.</p>`;
}
function readPanel() {
  const R = vui.read; if (!R) return '';
  const two = R.cards.length > 1, left = R.cards.reduce((n, c) => n + view.doubtsOf(c), 0) + R.doubts.length, full = R.cards.every(usable), ok = canUse();
  const title = c => (!two ? 'Riven leído' : c.role === 'old' ? 'Anterior' : c.role === 'new' ? 'Nuevo' : c.side === 'right' ? 'El de la derecha' : 'El de la izquierda'), ws = K.weapons.map(w => ({ slug: w.slug, name: w.name }));
  return `<section class="ri-reads" aria-labelledby="ri-rh"><h2 id="ri-rh" tabindex="-1">Confirma lo que se leyó</h2><p class="ri-hint">Compáralo con el juego y corrige lo que esté mal. El signo decide si una estadística es buena o mala. No se usa nada hasta que lo confirmes.</p>
    ${R.doubts.length || two ? `<div class="af-panel">${view.pairHtml(R.cards, R.doubts, t)}</div>` : ''}
    <div class="ri-cols">${R.cards.map((c, i) => view.readHtml(c, i, { title: title(c), weapons: ws, attrs: c.weapon.v ? core.attrsFor(c.weapon.v, K.R) : [], tr: t, two })).join('')}</div>
    <p class="${left ? 'ri-warn' : 'ri-hint'}">${left ? icon('warn') : ''}<span>${left ? (left === 1 ? 'Queda 1 cosa marcada por revisar.' : `Quedan ${left} cosas marcadas por revisar.`) : 'No quedan dudas marcadas.'}</span> ${full ? '' : '<span>Falta un dato: el arma, la polaridad, una estadística o su número.</span>'}${R.doubts.includes('weapons') ? '<span>Para comparar, los dos deben ser de la misma arma: corrígela o usa solo uno.</span>' : full && R.doubts.includes('side') ? '<span>Para comparar, di cuál es el que tenías.</span>' : ''}</p>
    <div class="ri-acts"><button class="btn" type="button" data-ri="use" data-k="ri-use"${ok ? '' : ' disabled'}>${icon('check')}<span>${two ? 'Ya los revisé: comparar' : 'Ya lo revisé: calificar'}</span></button><button class="btn ghost" type="button" data-ri="noread">${icon('close')}<span>Descartar la lectura</span></button></div></section>`;
}
function checkHtml() {
  const top = `<div class="ri-bar1">${readBtn()}<button class="btn ghost" type="button" data-ri="new">${icon('plus')}<span>Empezar uno en blanco</span></button></div>${readNote()}`;
  if (vui.read) return `<div class="ri-bar1">${readBtn()}</div>${readNote()}${readPanel()}`;
  if (!vui.slug) return `${top}${bar()}${noWeapon('Luego escribe sus estadísticas. También puedes leerlo de la pantalla del juego.')}`;
  return `${top}${bar()}<div class="ri-cols">${view.formHtml(vui.a, { side: 'a', title: rowOf(vui.a) ? 'Tu Riven' : 'Riven nuevo', attrs: core.attrsFor(weapon(), K.R), tr: t, hint: autoName(judge(vui.a).riven) })}<div class="ri-stack"><section class="af-panel" id="ri-out" aria-label="Calificación"></section>
    <div class="ri-acts"><button class="btn" type="button" data-ri="save" data-k="ri-save">${icon('check')}<span>${rowOf(vui.a) ? 'Guardar cambios' : 'Guardar en Mis Rivens'}</span></button><button class="btn ghost" type="button" data-ri="tocmp">${icon('refresh')}<span>Comparar con otro</span></button><button class="btn ghost" type="button" data-ri="toodds">${icon('progress')}<span>Probabilidades al ciclar</span></button><button class="btn ghost" type="button" data-ri="tomarket">${icon('market')}<span>Buscar parecidos</span></button></div></div></div>`;
}
function cmpHtml() {
  const ad = vui.b.ad && !vui.read, top = `<p class="ri-hint">${ad ? 'Tu Riven frente a uno que alguien vende. Aquí solo se comparan: el tuyo no cambia y no se guarda ni se compra nada.' : 'Para cuando ciclas un Riven: el que tenías va en «Anterior» y el que te salió, en «Nuevo».'}</p><div class="ri-bar1">${readBtn(2)}${ad ? `<button class="btn ghost" type="button" data-ri="ads">${icon(vui.b.ad === 'watch' ? 'alarms' : 'market')}<span>${vui.b.ad === 'watch' ? 'Volver a tus búsquedas' : 'Volver a los anuncios'}</span></button><button class="btn ghost" type="button" data-ri="tocmp">${icon('refresh')}<span>Comparar con otro</span></button>` : `<button class="btn ghost" type="button" data-ri="swap" data-k="ri-swap">${icon('refresh')}<span>Intercambiar lados</span></button>`}</div>${readNote()}`;
  if (vui.read) return `${top}${readPanel()}`;
  const room = '<div data-room="riven-odds" hidden></div>';   // el resumen de «Probabilidades»: paintRoom()
  if (!vui.slug) return `${top}${bar()}${noWeapon('Los dos Rivens son de la misma arma.')}${room}`;
  const attrs = core.attrsFor(weapon(), K.R), form = (side, title) => view.formHtml(vui[side], { side, title, attrs, tr: t });
  const own = mine().filter(x => K.R.weapon(x.r.weapon)?.slug === vui.slug), from = own.length ? `<label class="ri-f line"><span>${ad ? 'Usar otro de los tuyos' : 'Usar como anterior uno tuyo'}</span><select id="ri-mine" data-k="ri-mine"><option value="">Elige</option>${own.map(x => `<option value="${esc(x.id)}"${x.id === rowOf(vui.a)?.id ? ' selected' : ''} data-no-tr>${esc(x.r.name || 'Riven')}</option>`).join('')}</select></label>` : '';
  return `${top}${bar()}${from}<div id="ri-out" class="ri-stack"></div><div class="ri-cols two">${form('a', ad ? 'El tuyo' : 'Anterior')}${form('b', ad ? 'El del anuncio' : 'Nuevo')}</div>${room}`;
}
function weaponHtml() {
  if (!vui.slug) return `${bar()}${noWeapon('Verás qué estadísticas le convienen, en orden, qué malas no estorban y cuáles evitar.')}`;
  const S = core.suggest(itemOf() || vui.slug, K.R, opts());
  return `${bar()}${view.suggestHtml(S, weapon(), K.R)}`;
}
/** Lo que cambia mientras escribes: avisos de cada renglón y el resultado. El formulario no se toca. */
let lastPick = null;
function paintOut() {
  if (vui.tab === 'odds') return paintOdds();
  if (!ready() || !vui.slug || vui.read || !['check', 'compare'].includes(vui.tab)) return;
  const J = {};
  for (const side of vui.tab === 'check' ? ['a'] : ['a', 'b']) {
    const j = J[side] = judge(vui[side]), d = vui[side];
    // Mientras escribes solo se avisa en renglones completos; al guardar, en todos.
    const done = i => { const x = i === 3 ? d.neg : d.pos[i]; return vui.errs[side] || (x?.k && String(x.v).trim()); };
    for (const i of [0, 1, 2, 3]) { const e = j.errs.find(x => x.at === i && done(i)); set($(`#ri-m-${side}${i}`), view.rowNote(e, side, i)); for (const c of ['k', 'v']) $(`[data-f="${side}:${c}${i}"]`)?.toggleAttribute('data-bad', !!e); for (const c of ['k', 'v']) $(`[data-f="${side}:${c}${i}"]`)?.setAttribute('aria-invalid', !!e); }
    const e = j.errs.find(x => ['pos', 'pol', 'weapon'].includes(x.at)) || (vui.errs[side] && !d.pol && !j.empty ? { why: 'Elige su polaridad.' } : vui.errs[side] && NUMS.some(k => badNum(d, k)) ? { why: 'Los ciclos y la maestría van con números enteros.' } : null); for (const k of NUMS) $(`[data-f="${side}:${k}"]`)?.setAttribute('aria-invalid', vui.errs[side] && badNum(d, k)); set($(`#ri-m-${side}pol`), view.rowNote(e, side, 'pol'));
    const name = $(`[data-f="${side}:name"]`), auto = autoName(j.riven); if (name) name.placeholder = auto;
  }
  const loc = locale();
  if (vui.tab === 'check') {
    const j = J.a; if (j.score?.ok && $('#ri-out')._h) say(`${t('Calificación')}: ${j.score.total}. ${t(j.score.word)}.`);
    return set($('#ri-out'), `<h2>Calificación</h2>${j.riven ? view.gradeHtml(j.score, j.riven, K.R) : `<p class="ri-hint">${j.empty ? 'Escribe al menos dos estadísticas buenas con su número y aquí sale al instante.' : 'Falta completar o corregir un renglón para calificarlo.'}</p>`}`);
  }
  if (!J.a.riven || !J.b.riven) { paintRoom(J); return set($('#ri-out'), `<section class="ri-verdict" data-pick="">${icon('info')}<div><h2>Escribe los dos Rivens</h2><p>En cuanto estén completos sale con cuál conviene quedarte.</p></div></section>`); }
  const own = !!vui.build, ad = !!vui.b.ad, c = core.compare(J.a.riven, J.b.riven, { item: itemOf(), ...opts() }, K.R), v = view.verdict(c, J.a.score, J.b.score, { mine: own, ad });
  paintRoom(J, v);
  if (v && v.title !== lastPick) { lastPick = v.title; say(`${t(v.title)}. ${v.why.map(t).join(' ')}`); }
  set($('#ri-out'), `${view.compareHtml(c, v, J.a.score, J.b.score, { mine: own, ad, loc })}${ad ? '' : `<div class="ri-acts"><button class="btn${v?.pick === 'b' ? ' ghost' : ''}" type="button" data-ri="take" data-side="a" data-k="ri-ta">${icon('check')}<span>Me quedo con el anterior</span></button><button class="btn${v?.pick === 'b' ? '' : ' ghost'}" type="button" data-ri="take" data-side="b" data-k="ri-tb">${icon('check')}<span>Me quedo con el nuevo</span></button></div><p class="ri-hint">Guarda el que elijas en Mis Rivens y deja listo el otro lado para el siguiente ciclo. En el juego lo eliges tú.</p><p class="ri-hint">Si anotaste cuántos ciclos lleva el anterior, se suma este ciclo.</p>`}${likeBtn(v?.pick || 'b', (v?.pick || 'b') === 'a' ? (ad ? 'Con las estadísticas del tuyo.' : 'Con las estadísticas del anterior.') : ad ? 'Con las estadísticas del que está en el anuncio.' : 'Con las estadísticas del nuevo.')}`);
}

/* ---------- probabilidades al ciclar ---------- */
// Lo que eliges se guarda con tu Riven (odds en su renglón). Si aún no está guardado, se recuerda por arma mientras la app esté abierta, y pasa a él al guardarlo.
const oddsMem = new Map(), openD = new Set();
let slow, typing = null, oddsRun = 0, oddsSaid = null;   // typing: lo que estás escribiendo, { kuva } o { shapes }, como texto
const chosen = () => { const row = rowOf(vui.a); return odds.cleanPref(row ? row.odds : oddsMem.get(vui.slug)); };
/** Lo elegido, con lo que estás escribiendo. bad: esas formas no sirven todavía. */
function oddsPref() {
  const p = chosen(); let bad = false; if (typing?.kuva !== undefined) p.kuva = odds.readKuva(typing.kuva);
  if (typing?.shapes) { const s = odds.cleanPref({ shapes: Object.fromEntries(Object.entries(typing.shapes).map(([k, v]) => [k, odds.shapeNum(v)])) }).shapes; bad = !s; p.shapes = s || p.shapes; }
  return { p, bad };
}
function setOdds(change) {
  const row = rowOf(vui.a), was = chosen(), next = odds.slimPref({ ...was, ...change }); typing = null; if (JSON.stringify(next) === JSON.stringify(odds.slimPref(was))) return;
  if (!row) { if (next) oddsMem.set(vui.slug, next); else oddsMem.delete(vui.slug); return; }
  const { odds: _, ...rest } = row; store.undo.note('rivens'); store.data.rivens = saved().map(r => (r === row ? (next ? { ...rest, odds: next } : rest) : r)); store.save();
}
/** Todo lo que hace falta para calcular uno. j: judge(); done: ciclos que lleva o null. */
function oddsOf(j, done) {
  const { p, bad } = oddsPref(), r = j.riven ? { ...j.riven, weapon: vui.slug } : null, S = itemOf() ? core.suggest(itemOf(), K.R, opts()) : null, O = makeOdds(r || { weapon: vui.slug }, itemOf() || vui.slug, K.R, { ...opts(), done: done ?? 0, drop: p.drop, ...(p.shapes ? { shapes: p.shapes } : {}) });
  return { O, P: odds.fill(p, O, S), r, bad };
}
function oddsHtml() {
  const own = mine().map(x => ({ id: x.id, name: x.r.name, weapon: weapon(K.R.weapon(x.r.weapon)?.slug)?.name || x.r.weapon || '?' })), w = weapon(), j = w ? judge(vui.a) : null, r = j?.riven && !j.score?.errs?.length ? j.riven : null;
  const who = odds.whoHtml({ slug: vui.slug, r, name: r && (vui.a.name.trim() || autoName(r)), weapon: w?.name, img: r ? view.pict(w.img, 'ri-wpic') : '', stats: r ? core.possible({ ...r, weapon: vui.slug }, K.R).stats : [], rerolls: vui.a.rerolls, mine: own, id: (w && rowOf(vui.a)?.id) || '', dirty: !!w && dirty(vui.a, j), save: !!r && !!vui.a.pol });
  if (!w) return `${own.length ? who : ''}${bar()}${noWeapon('Luego elige uno de los tuyos o escribe sus estadísticas, y verás si conviene ciclarlo.')}`;
  return `${who}${r ? `<details class="ro-arm" data-d="arm"><summary>Cambiar de arma, build o ataque</summary>${bar()}</details>` : bar()}${odds.shellHtml()}`;
}
function reopen() { for (const d of $$('#ri-b details[data-d]')) if (openD.has(d.dataset.d) !== d.open) d.open = !d.open; }
/** Calcula por tandas y va llenando cada hueco. Si cambias algo antes de que acabe, esa cuenta se abandona. */
async function paintOdds() {
  const box = $('#ro'); if (!box || !ready()) return;
  const run = ++oddsRun, alive = () => run === oddsRun && vui.tab === 'odds' && $('#ro') === box && !!root.closest('.view.active'), j = judge(vui.a), odd = badNum(vui.a, 'rerolls'), done = whole(odd ? rowOf(vui.a)?.rerolls : vui.a.rerolls), { O, P, r, bad } = oddsOf(j, done);
  // Mientras escribes en un campo, ese campo no se toca.
  set($('#ro-metric'), odds.metricHtml(P)); set($('#ro-wish'), odds.wishForm(P, O, t)); if (typing?.kuva === undefined) set($('#ro-kuva'), odds.kuvaForm(P)); if (!$('#ro-sh')._h) set($('#ro-sh'), odds.shapeForm(P)); set($('#ro-sh-o'), odds.shapeOut(P, { bad }));
  $('[data-o="kuva"]').setAttribute('aria-invalid', !!typing?.kuva?.trim() && P.kuva === null);
  // Los campos de las formas no se vuelven a crear: al pasar de uno a otro, el siguiente debe seguir ahí.
  const sh = $$('[data-o^="shape:"]'), nums = sh.map(x => odds.shapeNum(x.value)), none = nums.every(n => n === 0); sh.forEach((x, i) => { if (!typing?.shapes) { const v = String((P.shapes || {})[x.dataset.o.slice(6)] ?? 25); if (x.value !== v) x.value = v; } x.setAttribute('aria-invalid', !!typing?.shapes && (none || Number.isNaN(nums[i]))); });
  set($('#ro-re-o'), odd ? odds.fieldErr('Escribe un número entero. Mientras, se usa lo guardado.') : ''); const re = $('[data-f="a:rerolls"]'), val = String(vui.a.rerolls ?? ''); re?.setAttribute('aria-invalid', odd); if (re && re.value !== val) re.value = val;   // al deshacer, el marco no cambia y no se redibuja solo
  box.setAttribute('aria-busy', 'true');
  clearTimeout(slow); delete box.dataset.slow; slow = setTimeout(() => { if (alive() && box.getAttribute('aria-busy') === 'true') box.dataset.slow = ''; }, 450);
  const m = await inSlices(odds.model(O, P, { r, fuses: recipes(vui.slug, K.R) }), { alive }); if (!m || !alive()) return;
  $('#ro-metric').hidden = !m.cycle.ok; const why = j.empty ? '' : !j.riven ? 'Falta completar o corregir un renglón de tu Riven.' : '';
  for (const [id, html] of [['top', odds.topHtml(m, { knows: done !== null, why })], ['stats', odds.statsHtml(m)], ['gain', odds.gainHtml(m)], ['wish-o', odds.wishOut(m) + (P.want.length ? likeBtn('odds', 'Busca en Warframe Market lo que elegiste aquí.') : '')], ['kuva-o', odds.kuvaOut(m, { typed: typing?.kuva?.trim() })], ['lock', odds.lockHtml(m)], ['spl', odds.spliceHtml(m)], ['dist', odds.distHtml(m)], ['all', odds.allHtml(m, t)], ['how', odds.howHtml(m)]]) { const el = $('#ro-' + id); set(el, html); el.hidden = !html; }
  box.setAttribute('aria-busy', 'false'); clearTimeout(slow); delete box.dataset.slow; reopen(); 
  // Al entrar o si cambia, la respuesta de arriba; si no, solo el resultado que cambió.
  const now = { slug: vui.slug, top: odds.sayTop(m.cycle, t), ...odds.sayOut(m, t) }, was = oddsSaid; oddsSaid = now;
  if (now.top && now.top !== was?.top) say(now.top); else if (was?.slug === now.slug) { const text = ['wish', 'kuva'].filter(k => now[k] !== was[k]).map(k => now[k]).filter(Boolean).join(' '); if (text) say(text); }
}
/** Los ciclos que lleva con el que está en «Nuevo»: los suyos, si los escribiste, o uno más que el anterior. Se supone que cuenta igual aunque te quedes con el anterior. null si no se sabe. */
const cycled = () => { const n = whole(vui.a.rerolls); return whole(vui.b.rerolls) ?? (n === null ? null : Math.min(9999, n + 1)); };
/** El resumen en Comparar: qué pasaría al ciclar el que te conviene (o el anterior, si aún no hay nuevo). */
async function paintRoom(J, v) {
  const el = $('[data-room="riven-odds"]'), run = ++oddsRun; if (!el) return;
  const side = v?.pick === 'b' ? 'b' : 'a', j = J[side]; if (vui.b.ad || !j.riven || !j.score?.ok) { el.hidden = true; return; }
  const done = J.b.riven ? cycled() : whole(vui.a.rerolls), alive = () => run === oddsRun && vui.tab === 'compare' && el.isConnected && !!root.closest('.view.active'), { O, P, r } = oddsOf(j, done);
  const m = await inSlices(odds.model(O, P, { r, mini: true }), { alive }); if (!m || !alive()) return;
  const html = odds.miniHtml(m, { side, knows: done !== null }); set(el, html); el.hidden = !html;
}
function oddsChange(x) {
  const [k, i] = x.dataset.o.split(':'), v = x.value;
  if (k === 'kuva') { const n = odds.readKuva(v); if (v.trim() && n === null) return paintOdds(); setOdds({ kuva: n }); }
  else if (k === 'shape') { const { p, bad } = oddsPref(); if (!typing || bad) return paintOdds(); setOdds({ shapes: Object.values(p.shapes).every(n => n === 25) ? null : p.shapes }); }
  else {
    const { P } = oddsOf(judge(vui.a), 0);
    if (k === 'want') { const l = [...P.want]; if (v) l[i] = v; else l.splice(i, 1); setOdds({ want: l.filter(Boolean) }); }
    else if (k === 'ok') setOdds({ ok: x.checked ? [...P.ok, v] : P.ok.filter(s => s !== v) });
    else setOdds({ [k]: k === 'need' ? +v : k === 'drop' ? x.checked : v || null });
  }
  paintOdds();
}
function oddsType(x) {
  const [k, i] = x.dataset.o.split(':'); if (k === 'kuva') typing = { kuva: x.value };
  else typing = { shapes: { ...Object.fromEntries($$('[data-o^="shape:"]').map(e => [e.dataset.o.slice(6), e.value])), [i]: x.value } };
}

/* ---------- leer de la pantalla ---------- */
const usable = c => !!toRiven(c) && !!c.polarity.v;
/** Con dos cartas hacen falta la misma arma y saber cuál es el anterior. */
const canUse = () => vui.read.cards.every(usable) && !vui.read.doubts.some(k => k !== 'many');
/** Tras un cambio: qué falta saber de las dos juntas. Si ya dijiste cuál es el anterior, se respeta. */
function pair() {
  const R = vui.read, roles = R.cards.map(c => c.role), l = pairUp(R.cards); if (R.picked) R.cards.forEach((c, i) => { c.role = roles[i]; });
  R.doubts = [...(R.many ? ['many'] : []), ...l.filter(k => k !== 'side' || !R.picked)];
}
export async function readScreen({ key = false } = {}) {
  if (vui.reading) return;
  if (!['check', 'compare'].includes(vui.tab)) vui.tab = 'check';
  if (!canReadRiven()) { vui.readErr = 'Leer la pantalla solo funciona en el programa de Alfa Fang para Windows. Aquí puedes escribir los datos.'; return paint(); }
  vui.reading = true; vui.readErr = ''; paint();
  try {
    await load(); if (!ready()) throw new Error('data');
    names ||= await fetch('data/names-es.json').then(r => r.json()).then(d => d.n).catch(() => null);
    const out = readRivens(await rivenOcr(), raw.rivens, { namesEs: names || {} });
    if (out.kind === 'none' || !out.cards.length) { vui.readErr = 'No se ve ninguna carta de Riven. Ábrela en el juego de modo que se lea completa y vuelve a intentarlo.'; if (key) notify('No se ve ningún Riven', 'Ábrelo en el juego de modo que se lea completo y vuelve a intentarlo.'); }
    else {
      vui.read = { cards: out.cards.slice(0, 2), doubts: out.doubts, many: out.doubts.includes('many'), picked: false }; vui.tab = out.cards.length > 1 ? 'compare' : 'check';
      if (key) notify(out.cards.length > 1 ? 'Se leyeron dos Rivens' : 'Se leyó un Riven', 'Confírmalo en Alfa Fang para ver su calificación.');
    }
  } catch (e) {
    const m = String(e?.message || e); vui.readErr = m === 'data' ? 'No se pudieron leer los datos de los Rivens. Cierra y abre la app.' : `No se pudo leer la pantalla: ${t(m)}`; if (key) notify('No se pudo leer el Riven', 'Mira el motivo en Alfa Fang, en la sección Rivens.');
  }
  vui.reading = false; paint(); if (vui.read && !key) $('#ri-rh')?.focus();
}
function edit(i, e) {
  const R = vui.read; if (!R?.cards[i]) return;
  try { R.cards[i] = fixCard(R.cards[i], e, raw.rivens, { namesEs: names || {} }); } catch { return redraw(); }
  // Al ciclar, las dos cartas son del mismo Riven: el arma y la polaridad se corrigen una vez.
  if (R.cards.length > 1 && (e.weapon || e.polarity)) { const o = 1 - i, same = { ...(e.weapon && R.cards[o].weapon.v !== e.weapon ? { weapon: e.weapon } : {}), ...(e.polarity && !R.cards[o].polarity.v ? { polarity: e.polarity } : {}) }; if (Object.keys(same).length) R.cards[o] = fixCard(R.cards[o], same, raw.rivens, { namesEs: names || {} }); }
  pair(); redraw();
}
/** Un cambio en la carta leída. k: 'weapon', 'k0', 'v0', 'mr'… Lo vacío o que no se entiende cuenta como dato que falta: lo que se ve es lo que se usa. */
function change(i, k, v) {
  const n = /^([kv])(\d)$/.exec(k);
  if (n) { if (n[1] === 'k') return edit(i, { stats: { [n[2]]: { slug: v || null } } }); const x = numOf(v); return edit(i, { stats: { [n[2]]: { shown: Number.isFinite(x) ? x : null } } }); }
  if (k === 'add') return v && edit(i, { add: [{ slug: v }] });
  edit(i, { [k]: k === 'weapon' || k === 'polarity' ? v || null : whole(v) });
}
function useRead() {
  const { cards } = vui.read; if (!canUse()) return;
  const l = cards.length > 1 && cards[0].role === 'new' ? [cards[1], cards[0]] : cards, r = l.map(toRiven), keepId = vui.a.id && weapon()?.slug === r[0].weapon ? vui.a : null;
  pickWeapon(r[0].weapon); vui.errs = { a: false, b: false }; vui.a = draftOf(r[0], r[0]);
  // Si ya lo tenías guardado y es el mismo, sigue siendo ese.
  const twin = mine().find(x => K.R.weapon(x.r.weapon)?.slug === vui.slug && same(x.r, r[0])); vui.a.id = twin?.id || (r.length > 1 && keepId && same(judge(keepId).riven, r[0]) ? keepId.id : null);
  if (r[1]) vui.b = draftOf(r[1], r[1]);
  vui.read = null; vui.tab = r[1] ? 'compare' : 'check'; redraw(); ($('#ri-vt') || $('#ri-out'))?.scrollIntoView?.({ block: 'nearest' }); $('#ri-vt')?.focus();
}
const same = (x, y) => { const f = r => r && JSON.stringify([...r.pos, ...(r.neg ? [{ ...r.neg, n: 1 }] : [])].map(o => [o.k, o.n || 0, Math.round(Math.abs(o.v) * 10)]).sort()); return !!x && !!y && f(x) === f(y); };

/* ---------- anuncios en Warframe Market ---------- */
let ads = { key: '', gen: 0, list: [], cut: false, t: 0, old: false, busy: false, err: '', path: '', text: '', full: false };
/** Qué Riven se busca: el que analizas, el mejor para el arma o cualquiera. */
function target() {
  const j = judge(vui.a), like = j.riven && !j.score?.errs?.length ? j : null, want = vui.want === 'like' && !like ? 'any' : vui.want;
  if (want === 'like') return { want, r: like.riven, first: (like.score.stats || []).filter(s => s.good).sort((x, y) => (y.index ?? 0) - (x.index ?? 0)).map(s => s.k), like };
  if (want === 'best') { const S = itemOf() ? core.suggest(itemOf(), K.R, opts()) : null; if (S?.ok) { const val = x => S.stats.find(s => s.k === x.k).v; return { want, r: { weapon: vui.slug, pos: S.best.pos.map(x => ({ k: x.k, v: val(x) })), neg: S.best.neg && { k: S.best.neg.k, v: S.neg.find(s => s.k === S.best.neg.k).v }, rank: 8, pol: null }, first: S.best.pos.map(x => x.k), like }; } }
  return { want: 'any', r: { weapon: vui.slug, pos: [], neg: null, rank: 8, pol: null }, first: [], like };
}
function marketHtml() {
  if (!vui.slug) return `${bar()}${noWeapon('Buscaremos los anuncios de Rivens de esa arma, solo para verlos: aquí no se compra ni se publica nada.')}`;
  const T = target(), chip = (k, n, off) => `<button class="chip${T.want === k ? ' active' : ''}" type="button" data-want="${k}" aria-pressed="${T.want === k}"${off ? ' disabled' : ''} data-k="ri-w-${k}">${n}</button>`;
  return `${bar()}<div class="ri-bar1"><div class="chips" role="group" aria-label="Qué buscar">${chip('like', 'Parecidos al que analizas', !T.like)}${chip('best', 'Como el mejor para esta arma', !itemOf())}${chip('any', 'Cualquiera de esta arma')}</div>
    <label class="check"><input type="checkbox" id="ri-on" data-k="ri-on"${vui.on ? ' checked' : ''}> Solo vendedores en línea</label>
    <label class="ri-f line"><span>Ordenar</span><select id="ri-order" data-k="ri-order">${[['sim', 'Más parecidos'], ['price', 'Más baratos']].map(([k, n]) => `<option value="${k}"${k === vui.order ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    ${T.like ? '' : '<p class="ri-hint">Si analizas un Riven antes, aquí salen los que más se le parecen.</p>'}<div id="ri-ads" class="ri-stack"></div>`;
}
const ago = ms => `hace ${span(Math.max(1, (Date.now() - ms) / 6e4))}`;
/** Pide búsquedas, de la más exacta a la más general, hasta juntar bastantes parecidos. Solo con la pestaña abierta. */
async function searchAds(fresh = false) {
  if (!vui.slug) return;
  const T = target(), key = JSON.stringify([T.want, T.r]); if (!fresh && ads.key === key) return;
  const was = ads.key === key ? ads : null, gen = ads.gen + 1, alive = () => ads.gen === gen && vui.tab === 'market' && !!root?.closest('.view.active');
  // Cada consulta aparta su lugar entre las 10 por minuto; si ya no cabe, no se hace. El vigilante también cede su turno a lo que buscas tú.
  const room = () => { if (!watch.adsRoom()) return false; watch.noteAds(); return true; };
  ads = { key, gen, list: [], cut: false, t: 0, old: false, busy: true, err: '', path: '', text: '', full: false }; vui.more = false; paintAds();
  const steps = core.searchSteps(T.r, K.R, T.first), rank = T.want === 'any' ? l => [...new Map(l.map(a => [a.id, a])).values()] : l => core.rankAds(l, T.r, K.R); ads.path = steps[0]?.path || '';
  let found = [];
  for (const s of steps) {
    try {
      const x = await rivenAds(s.path, { alive, fresh, room }); if (x.old) watch.noteAds(3); if (ads.gen !== gen) return;
      found = rank([...found, ...core.cleanAds(x.data, K.R)]); ads.cut ||= core.isCut(x.data); ads.old ||= x.old; ads.t = ads.t ? Math.min(ads.t, x.t) : x.t; Object.assign(ads, { list: found, text: s.text });
    } catch (e) {
      if (e?.message === FULL) {   // se queda con lo que ya se juntó o, si no alcanzó a nada, con lo que se veía
        if (ads.gen !== gen) return;
        if (!found.length && was?.list.length) Object.assign(ads, { list: was.list, cut: was.cut, t: was.t, old: was.old, err: was.err, text: was.text });
        ads.full = true; break;
      }
      if (e?.message !== GONE) watch.noteAds(3);   // market.js reintenta hasta 3 veces
      if (ads.gen !== gen) return;
      if (e?.message === GONE) { ads.key = ''; ads.busy = false; return; }   // te fuiste a otra parte: al volver se pide de nuevo
      ads.err = 'No se pudo conectar con warframe.market ahora.'; if (!found.length) break; ads.old = true; break;
    }
    if (ads.old || T.want === 'any' || core.enough(found)) break;
    paintAds();
  }
  ads.busy = false; paintAds();
  if (alive()) say(found.length === 1 ? t('1 anuncio') : t(`${found.length} anuncios`));
}
/** Los que se ven, en su orden. */
function shownAds() {
  const l = ads.list.filter(a => !vui.on || a.on);
  return vui.order === 'price' ? [...l].sort((x, y) => (x.price ?? x.bid ?? x.start ?? 1e9) - (y.price ?? y.bid ?? y.start ?? 1e9)) : l;
}
function paintAds() {
  const el = $('#ri-ads'); if (!el || !ready()) return;
  const loc = locale(), l = shownAds(), n = vui.more ? 60 : 10, T = target(), web = ads.path ? view.searchRef(ads.path) : '';
  const link = web ? `<a class="btn ghost" href="https://warframe.market/${esc(web)}" data-wfm="${esc(web)}" target="_blank" rel="noopener">${icon('external')}<span>Ver la búsqueda en Warframe Market</span></a>` : '';
  const state = ads.err || ads.old ? `<p class="ri-warn" role="status">${icon('warn')}<span>${esc(ads.err || 'No se pudo conectar con warframe.market ahora.')}</span> ${ads.list.length ? `<span>Esto es lo último guardado (${ago(ads.t)}).</span>` : '<span>No hay nada guardado de esta búsqueda.</span>'}</p>` : ads.t && !ads.busy ? `<p class="ri-hint">Consultado ${ago(ads.t)}.</p>` : '';
  const full = ads.full ? `<p class="ri-warn" role="status">${icon('info')}<span>Ya van muchas búsquedas en este minuto. Espera un momento y toca «Actualizar».</span>${ads.list.length ? ' <span>Esto es lo que se alcanzó a juntar.</span>' : ''}</p>` : '';
  set(el, `${full}${state}<div class="ri-acts"><button class="btn ghost" type="button" data-ri="again" data-k="ri-again"${ads.busy ? ' disabled' : ''}>${icon('refresh')}<span>Actualizar</span></button>${link}</div>${likeBtn('market')}
    ${ads.list.length ? view.priceHtml(core.priceSummary(ads.list, { cut: ads.cut }), { loc }) : ''}
    ${ads.busy && !ads.list.length ? skeleton(3) : ''}${!ads.busy && !ads.list.length && !ads.err && !ads.old && !ads.full ? emptyState({ title: 'No hay anuncios', text: 'Nadie vende ahora un Riven de esta arma en Warframe Market.' }) : ''}
    ${ads.list.length ? `<h2>Anuncios</h2><p class="ri-hint"><span>${ads.list.length === 1 ? '1 anuncio' : `${ads.list.length} anuncios`}</span>${ads.busy ? ' · <span>Buscando más parecidos…</span>' : ''} · <span>Los números se ven a rango 8.</span></p>${l.length ? `<ul class="ri-adl">${l.slice(0, n).map(a => view.adHtml(a, ads.list.indexOf(a), K.R, { loc, ago, mine: !!T.like })).join('')}</ul>` : '<p class="ri-hint">Ninguno de sus vendedores está en línea ahora.</p>'}${l.length > n && !vui.more ? `<button class="btn ghost" type="button" data-ri="more" data-k="ri-more">Ver más anuncios</button>` : ''}` : ''}`);
}

/* ---------- ventana: poner en una build ---------- */
function openPut(id) {
  const x = mine().find(r => r.id === id), slug = x && K.R.weapon(x.r.weapon)?.slug, w = slug && weapon(slug), d = $('#ri-dlg'); if (!w) return;
  const items = w.items.filter(i => BUILD_CATS.includes(i.c)), has = buildsOf(slug);
  d.innerHTML = `<header><h2 id="ri-dt">Poner en una build</h2><button class="drawer-close" type="button" data-ri="shut" aria-label="Cerrar">${icon('close')}</button></header>
    <p class="hint"><b data-no-tr>${esc([w.name, x.r.name].filter(Boolean).join(' '))}</b></p>
    ${has.length ? `<h3>Tus builds de esta arma</h3><div class="ri-list">${has.map(b => { const n = Object.keys(b.rivens || {}).length && b.slots.some(s => /^riven:/.test(s.mod || '')); return `<button class="btn ghost" type="button" data-ri="inbuild" data-id="${esc(id)}" data-b="${esc(b.id)}">${icon('builds')}<span data-no-tr>${esc(b.name)}</span>${n ? `<small>${b.slots.some(s => s.mod === 'riven:' + id) ? 'Ya lo lleva' : 'Cambia el Riven que tiene'}</small>` : ''}</button>`; }).join('')}</div>` : ''}
    <h3>Empezar una build nueva</h3><div class="ri-list">${items.map(i => `<button class="btn ghost" type="button" data-ri="newbuild" data-id="${esc(id)}" data-u="${esc(i.u)}">${icon('plus')}<span data-no-tr>${esc(i.n)}</span></button>`).join('')}</div>`;
  d.showModal();
}
async function put(bid, id) {
  const r = await putRiven(bid, id); $('#ri-dlg').close();
  if (!r.ok) return hooks.toast(r.why);
  hooks.go('builds'); openBuild(bid); hooks.toast('Riven puesto');
}

/* ---------- acciones ---------- */
function drop(id) { store.undo.note('rivens'); store.data.rivens = saved().filter(r => r?.id !== id); store.save(); }
const go = tab => { if (tab !== 'watch') seek.leave(); vui.tab = tab; vui.readErr = ''; typing = null; redraw(); $(`#ri-t-${tab}`)?.focus({ preventScroll: true }); root.closest('.main')?.scrollTo?.(0, 0); };
/** Abre la sección en una pestaña. o: { tab, slug, id }. La llaman el buscador y otras secciones. */
export function openRivens({ tab = 'mine', slug = null } = {}) { vui.tab = tab; vui.readErr = ''; hooks.go('rivens'); if (slug && ready() && weapon(slug)) pickWeapon(slug); redraw(); }
function loadMine(id) { const x = mine().find(r => r.id === id); if (!x) return false; const slug = K.R.weapon(x.r.weapon)?.slug; if (!slug) { hooks.toast('No conozco el arma de ese Riven.'); return false; } pickWeapon(slug); vui.a = { ...draftOf(x.r, x), id }; vui.errs.a = false; vui.read = null; return true; }
const ACT = {
  new() { vui.a = blank(); vui.errs.a = false; vui.read = null; go('check'); $('[data-f="a:k0"], #ri-q')?.focus(); },
  edit: d => loadMine(d.id) && go('check'),
  cmp(d) { if (!loadMine(d.id)) return; vui.b = blank(); vui.errs.b = false; go('compare'); $('[data-f="b:k0"]')?.focus(); },
  sell(d) { if (!loadMine(d.id)) return; vui.want = 'like'; go('market'); },
  /** Ya lo vendiste en el juego: pasa a «Mis ventas» y sale de aquí. Deshacer regresa las dos cosas. */
  sold(d) {
    const x = mine().find(r => r.id === d.id), w = x && weapon(K.R.weapon(x.r.weapon)?.slug); if (!x) return;
    openMove({ n: [w?.name || x.r.weapon, x.r.name || 'Riven'].filter(Boolean).join(' '), img: w?.img || null, gone: { text: 'Quitarlo de Mis Rivens',
      run: () => drop(d.id), after: () => { paint(); $('#ri-t-mine')?.focus({ preventScroll: true }); } } });
  },
  put: d => openPut(d.id), shut: () => $('#ri-dlg').close(), inbuild: d => put(d.b, d.id),
  newbuild: d => put(newBuild(K.at.get(d.u)).id, d.id),
  del(d) {
    drop(d.id); paint(); $('#ri-t-mine')?.focus({ preventScroll: true });
    hooks.toast('Riven borrado. Las builds que lo usan lo conservan.');
  },
  save() { const had = !!rowOf(vui.a), id = keep('a'); if (id) { paint(); hooks.toast(had ? 'Cambios guardados' : 'Riven guardado'); say(had ? 'Cambios guardados' : 'Riven guardado'); if (vui.tab === 'odds') $('[data-k="ro-edit"]')?.focus(); } },
  odds: d => loadMine(d.id) && go('odds'), toodds: () => go('odds'), tocheck: () => go('check'),
  rogoal(d) { setOdds({ goal: d.g }); paintOdds(); }, rosug() { setOdds({ want: null, need: null, neg: null, ok: null }); paintOdds(); }, roeven() { setOdds({ shapes: null }); paintOdds(); $('[data-o="shape:2+0"]')?.focus(); },
  tocmp() { vui.b = blank(); vui.errs.b = false; go('compare'); }, ads: () => go(vui.b.ad === 'watch' ? 'watch' : 'market'), like(d) { const x = like(d.from); go('watch'); seek.start(x); }, tomarket() { vui.want = 'like'; go('market'); }, best() { vui.want = 'best'; go('market'); },
  read: () => readScreen(), noread() { vui.read = null; redraw(); $('[data-k="ri-read"]')?.focus(); }, use: useRead,
  old(d) { const R = vui.read; R.picked = true; R.cards.forEach((c, i) => { c.role = i === +d.c ? 'old' : 'new'; }); pair(); redraw(); },
  only(d) { const c = vui.read.cards[d.c]; c.role = c.side = null; vui.read = { cards: [c], doubts: [], many: false, picked: false }; vui.tab = 'check'; redraw(); $('#ri-rh')?.focus(); },
  alt: d => change(+d.c, d.at, d.v), drop: d => edit(+d.c, { stats: { [d.i]: null } }),
  ok(d) { const s = vui.read.cards[d.c].stats[d.i]; edit(+d.c, { stats: { [d.i]: { slug: s.slug, shown: s.shown } } }); },
  maybe(d) { const x = d.i === '3' ? vui[d.side].neg : vui[d.side].pos[d.i]; x.v = String(d.v); redraw(); $(`[data-f="${d.side}:v${d.i}"]`)?.focus(); },
  swap() { if (vui.read) { vui.read.cards.reverse(); if (vui.read.cards.length > 1) { vui.read.picked = true; vui.read.cards.forEach((c, i) => { c.role = i ? 'new' : 'old'; }); pair(); } } else { [vui.a, vui.b] = [vui.b, vui.a]; [vui.errs.a, vui.errs.b] = [vui.errs.b, vui.errs.a]; } redraw(); },
  take(d) {
    // El que ciclas es el mismo Riven: si el anterior ya estaba en tu lista, el elegido ocupa su lugar.
    if (vui.b.ad) return;
    const off = ['a', 'b'].find(k => badNum(vui[k], 'rerolls')); if (off) { vui.errs[off] = true; paintOut(); $(`[data-f="${off}:rerolls"]`)?.focus(); return hooks.toast('Los ciclos y la maestría van con números enteros.'); }
    const x = vui[d.side], was = { id: x.id, rerolls: x.rerolls }; if (d.side === 'b') x.id = rowOf(vui.a)?.id || x.id; x.rerolls = cycled() ?? ''; if (!keep(d.side)) return void Object.assign(x, was); vui.a = x;
    vui.b = { ...blank(), pol: vui.a.pol, mr: vui.a.mr, rank: vui.a.rank }; lastPick = null; redraw(); hooks.toast('Guardado en Mis Rivens'); $('[data-f="b:k0"]')?.focus();
  },
  again: () => searchAds(true), more() { vui.more = true; paintAds(); },
  async whisper(d) { const a = ads.list[d.i]; try { await copyText(view.adMessage(a, weapon(a.weapon)?.n || a.weapon)); hooks.toast('Mensaje copiado. Pégalo en el chat del juego.'); } catch { hooks.toast('No se pudo copiar el mensaje'); } },
  adcmp(d) { const a = ads.list[d.i]; vui.b = { ...draftOf({ ...a.riven, rank: a.seen ?? a.riven.rank }, a), ad: true }; vui.errs.b = false; go('compare'); },
};

/* ---------- elegir arma: lista con teclado ---------- */
let list = [], at = 0;
function openList() {
  const q = plain($('#ri-q').value), box = $('#ri-ws'), rank = w => (plain(w.name).startsWith(q) ? 0 : w.hay.startsWith(q) ? 1 : 2);
  list = K.weapons.filter(w => w.hay.includes(q)).sort((x, y) => rank(x) - rank(y)).slice(0, 12); at = Math.min(at, Math.max(0, list.length - 1));
  box.innerHTML = list.map((w, k) => view.weaponOpt(w, k, k === at)).join('') || `<li class="ri-none">Ninguna arma se llama así.</li>`; box.hidden = false;
  $('#ri-q').setAttribute('aria-expanded', 'true'); $('#ri-q').setAttribute('aria-activedescendant', list.length ? 'ri-w' + at : ''); box.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
}
function shutList() { const b = $('#ri-ws'); if (b && !b.hidden) { b.hidden = true; b.innerHTML = ''; $('#ri-q').setAttribute('aria-expanded', 'false'); $('#ri-q').removeAttribute('aria-activedescendant'); } }
function choose(slug) { shutList(); pickWeapon(slug); vui.q ||= ''; $('#ri-q').value = ''; redraw(); say(weapon().name); ($('[data-f="a:k0"]') || $('#ri-q'))?.focus({ preventScroll: true }); }

/* ---------- eventos ---------- */
/** h: { toast, go(sección) } */
export function bindRivens(el, h) {
  root = el; hooks = h; let timer; seek.bind(el);
  el.addEventListener('click', e => {
    const x = e.target.closest('button, [data-w]'); if (x) {
      const d = x.dataset;
      if (d.tab) return go(d.tab);
      if (d.w) return choose(d.w);
      if (d.want) { vui.want = d.want; return paint(); }
      if (x.id === 'ri-again') { failed = false; paint(); return load(); }
      if (x.id === 'ri-first') return ACT.new();
      if (d.ri) return ACT[d.ri]?.(d, x);
    }
    if (e.target.id === 'ri-dlg') return e.target.close();
    if (e.target.id === 'ri-q' && K) openList();
  });
  el.addEventListener('input', e => {
    const x = e.target, f = x.dataset.f;
    if (x.id === 'ri-q') { at = 0; return openList(); }
    if (x.id === 'ri-mq') { vui.q = x.value; clearTimeout(timer); timer = setTimeout(paint, 120); return; }
    if (x.dataset.o && x.type === 'text') { oddsType(x); clearTimeout(timer); timer = setTimeout(paintOdds, 160); return; }
    if (!f) return;
    const [side, k] = f.split(':'), n = /^([kv])(\d)$/.exec(k), d = vui[side];
    if (n) { const row = n[2] === '3' ? d.neg : d.pos[n[2]]; row[n[1]] = x.value; if (n[1] === 'k') x.closest('.ri-row').querySelector('.ri-u').textContent = view.unitOf(core.attrsFor(weapon(), K.R), x.value); }
    else d[k] = k === 'rank' ? +x.value : x.value;
    clearTimeout(timer); timer = setTimeout(paintOut, x.tagName === 'SELECT' ? 0 : 140);
  });
  el.addEventListener('change', e => {
    const x = e.target, r = x.dataset.r;
    if (x.dataset.o) { clearTimeout(timer); return oddsChange(x); }
    if (x.dataset.f === 'a:rerolls' && vui.tab === 'odds') {   // aquí no hay botón de guardar: los ciclos se guardan al salir del campo
      if (badNum(vui.a, 'rerolls')) { clearTimeout(timer); return paintOdds(); }   // lo que no se entiende no borra lo guardado
      const row = rowOf(vui.a), n = whole(x.value); if (row && whole(row.rerolls) !== n) { const { rerolls: _, ...rest } = row; store.undo.note('rivens'); store.data.rivens = saved().map(o => (o === row ? (n === null ? rest : { ...rest, rerolls: n }) : o)); store.save(); seen = { id: row.id, n }; }
      return;
    }
    if (r) { const [i, k] = r.split(':'); return change(+i, k, x.value); }
    if (x.id === 'ri-u') { vui.u = x.value; vui.build = ''; vui.mode = null; return paint(); }
    if (x.id === 'ri-build') { vui.build = x.value; vui.mode = null; if (x.value) vui.u = getBuild(x.value).u; return paint(); }
    if (x.id === 'ri-mode') { vui.mode = +x.value; return paint(); }
    if (x.id === 'ri-sort') { vui.sort = x.value; return paint(); }
    if (x.id === 'ri-mine') { if (x.value) loadMine(x.value); return redraw(); }
    if (x.id === 'ri-on') { vui.on = x.checked; return paintAds(); }
    if (x.id === 'ri-order') { vui.order = x.value; return paintAds(); }
  });
  el.addEventListener('keydown', e => {
    const x = e.target, step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (x.id === 'ri-q' && K) {
      const open = !$('#ri-ws').hidden;
      if (step) { e.preventDefault(); if (open) at = (at + step + list.length) % (list.length || 1); return openList(); }
      if (e.key === 'Enter' && open && list[at]) { e.preventDefault(); return choose(list[at].slug); }
      if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); return shutList(); }
    }
    if (x.dataset.tab) { const k = TABS.findIndex(([n]) => n === x.dataset.tab), to = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: TABS.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); go(TABS[(to + TABS.length) % TABS.length][0]); } }
  });
  el.addEventListener('focusout', e => { if (e.target.id === 'ri-q' && !e.relatedTarget?.closest?.('#ri-ws')) setTimeout(() => { if (document.activeElement?.id !== 'ri-q') shutList(); }, 150); });
  el.addEventListener('toggle', e => { const k = e.target.dataset?.d; if (k) openD[e.target.open ? 'add' : 'delete'](k); }, true);
  bindKey();
}

/* ---------- atajo de teclado (Apariencia): apagado hasta que tú lo enciendes ---------- */
// store.data.settings.rivenKey = { on, combo }: va en el respaldo como los demás ajustes
const KEYS = ['R', 'V', 'G', 'T', 'Y', 'B', 'N', 'F6', 'F7', 'F8', 'F9', 'F10'].map(k => 'Ctrl+Alt+' + k), keySet = () => { const s = store.setting('rivenKey') || {}; return { on: s.on === true, combo: KEYS.includes(s.combo) ? s.combo : KEYS[0] }; };
export function bindKey() {
  const on = document.querySelector('#riven-key-on'), combo = document.querySelector('#riven-key'), note = document.querySelector('#riven-key-note'); if (!on) return;
  const show = err => { const s = keySet(); on.checked = s.on; combo.value = s.combo; on.disabled = combo.disabled = !canRivenKey(); note.textContent = !canRivenKey() ? 'El atajo solo funciona en el programa de Alfa Fang para Windows.' : err || (s.on ? 'Encendido. Úsalo con el Riven a la vista en el juego.' : 'Apagado.'); };
  const apply = async s => { try { await rivenKey(s.on ? s.combo : ''); store.setSetting('rivenKey', s); show(); } catch (e) { store.setSetting('rivenKey', { ...s, on: false }); if (s.on) rivenKey('').catch(() => {}); show(String(e?.message || e)); } };
  combo.innerHTML = KEYS.map(k => `<option value="${k}" data-no-tr>${k.replaceAll('+', ' + ')}</option>`).join('');
  on.addEventListener('change', () => apply({ ...keySet(), on: on.checked })); combo.addEventListener('change', () => apply({ ...keySet(), combo: combo.value }));
  show(); if (keySet().on && canRivenKey()) rivenKey(keySet().combo).catch(e => show(String(e?.message || e)));
  onWindow('af-riven-key', () => { hooks.go('rivens'); readScreen({ key: true }); });
}
