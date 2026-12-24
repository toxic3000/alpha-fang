// Maestría: en qué rango vas, cuánto falta, el camino con menos esfuerzo y todo lo que te falta por subir.
// Las cuentas las hace mastery-core.js. El esfuerzo es una estimación nuestra y solo sirve para ordenar: nunca se muestra como tiempo.
//
//   indexMastery(catalog)   cada vez que cambia el catálogo
//   renderMastery(el)       dibuja o vuelve a dibujar en ese elemento
//   bindMastery(el, h)      una sola vez. h: { toast(texto), refresh() (vuelve a dibujar esta sección), open(u), go(sección) }
//
// store.data.leveled = { ruta: cuándo }   lo que tú dijiste que ya subiste al máximo. Si después actualizas tu perfil, manda lo que diga Warframe.
import { store } from './store.js';
import { lang, locale } from './i18n.js';
import { icon } from './icons.js';
import { bar, stat, emptyState, skeleton } from './look.js';
import { crest } from './look-a.js';
import { catIcon } from './art.js';
import { relicByName } from './relics.js';
import { account, leveled, saidRank, myRank } from './account.js';
import { howFor, loadWhere } from './next.js';
import { slugSync, lastQuote } from './market.js';
import { span } from './plan-core.js';
import { ago } from './relic-plan-core.js';
import { plain } from './finder-core.js';
import { MAX_RANK, rankName, maxRank, perRank, masteryPoints, itemRank } from './mastery.js';
import { loadCollection } from './inventory.js';
import * as core from './mastery-core.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => Number(v).toLocaleString(locale());
const raw = s => `<span data-no-tr>${esc(s)}</span>`;
const PAGE = 24, STEPS = 12, PLAT = 10;   // PLAT: cuántos platinos pesan como un punto de esfuerzo al comparar comprar con farmear
/** Lo que se ve. mine: solo lo que ya tienes · free: sin comprar platino · guns: solo armas · cat, show, q, n: la lista de abajo · steps: pasos a la vista */
export const mui = { mine: false, free: true, guns: false, cat: 'all', show: 'left', q: '', n: PAGE, steps: STEPS };

/** Deja buscado un objeto en la lista de abajo, esté como esté. */
export function showMastery(name) {
  const i = catalog?.items.find(x => x.n === name), x = i && state(i, new Set(marks()));
  Object.assign(mui, { q: name, cat: 'all', n: PAGE, show: x?.done ? 'done' : x?.r === null ? 'fuzzy' : 'left' }); seek = true;
}
let seek = false, root = null, hooks = { toast() {}, refresh() {}, open() {}, go() {} }, catalog = null, coll = null, extra = [], where = null, asked = null, byId = new Map(), S = null;
const $ = s => root?.querySelector(s), $$ = s => [...(root?.querySelectorAll(s) || [])];

/* ---------- datos ---------- */
export function indexMastery(c) { catalog = c; addExtra(); S = null; }
/** A lo del Arsenal se le suman las cámaras de Kitgun y las tablas de K-Drive, que también dan maestría. */
function addExtra() { extra = core.modularList(coll, lang === 'es'); byId = new Map([...catalog.items, ...extra].map(i => [i.u, i])); }
const load = () => (asked ??= Promise.all([loadCollection(), loadWhere()]).then(([c, w]) => { coll = c; where = w; addExtra(); paint(); }));
const isGun = i => perRank(i) === 100;   // las armas dan 100 por rango; warframes, compañeros, Archwing y Necramechs, 200
/** Lo que marcaste a mano y sigue valiendo: un perfil más nuevo que la marca ya dice la verdad. */
function marks() {
  return Object.keys(store.data.leveled || {}).filter(u => byId.has(u) && leveled(u));
}
function calc() {
  const up = new Set(marks()), a = account(), full = i => (isGun(i) ? 500 : 1000) * maxRank(i) ** 2;
  // El perfil con tus marcas encima: así las cuentas de mastery-core.js no cambian.
  const out = u => byId.get(u).c === 'modular', top = (box, l) => ({ ...box, ...Object.fromEntries(l.map(u => [u, Math.max(box?.[u] || 0, full(byId.get(u)))])) }), mine = [...up].filter(out);
  const acc = a?.at ? { ...a, xp: top(a.xp, [...up].filter(u => !out(u))), ...(mine.length && a.more?.out ? { more: { ...a.more, ...withOut(a.more, mine, top) } } : {}) } : null;
  const rank = myRank(), hidden = [...store.next().hidden, ...up];
  const base = { items: catalog.items, get: u => store.get(u), count: u => store.data.stock?.[u] || 0, coll, extra, next: { where: where || {}, byId, relic: relicByName }, account: acc, rank, hidden, quote: lastQuote, slug: slugSync };
  const P = core.progress({ ...base, get: u => (up.has(u) ? { ...store.get(u), st: 'owned' } : store.get(u)) }), C = core.candidates(base);
  const buy = mui.free ? [] : core.trade(base).map(x => ({ i: x.i, pts: x.pts, pl: x.pl, e: (x.i.c === 'archwing' ? 27 : 12) + x.pl / PLAT, kind: 'trade', why: [{ c: 'buy', pl: x.pl, t: x.t }], miss: x.miss }));
  const cheap = new Map(buy.map(x => [x.i.u, x])), HAVE = ['level', 'claim', 'foundry', 'build'], own = x => HAVE.includes(x.kind) && !sold(x);
  const pool = [...C.list.filter(x => !(cheap.has(x.i.u) && cheap.get(x.i.u).e < x.e && !HAVE.includes(x.kind))), ...buy.filter(x => { const y = C.list.find(z => z.i === x.i); return !y || (x.e < y.e && !HAVE.includes(y.kind)); })]
    .filter(x => (!mui.mine || own(x)) && (!mui.guns || isGun(x.i))).sort((x, y) => x.e / x.pts - y.e / y.pts || y.pts - x.pts || x.i.n.localeCompare(y.i.n));
  return (S = { up, acc, rank, P, C, buy, pool, path: core.shortest(pool, P.need), rest: core.rest(base) });
}
/** Las cámaras y tablas que marcaste tú, sumadas a lo que trae el perfil fuera del Arsenal. */
function withOut(m, us, top) {
  const out = { ...m.out };
  for (const u of us) { const k = byId.get(u).t === 'K-Drive' ? 'kdrive' : 'kitgun'; if (!out[k]?.includes(u)) out[k] = [...(out[k] || []), u]; }
  return { out, outXp: top(m.outXp, us) };
}
/** Experiencia que trae tu perfil; null: ese perfil es viejo y no la guardó. */
const xpOf = (a, i) => (i.c !== 'modular' ? a.xp?.[i.u] : a.more?.outXp ? a.more.outXp[i.u] : Object.values(a.more?.out || {}).flat().includes(i.u) ? null : 0);
/** Lo subiste en parte, pero no lo tienes marcado: quizá ya lo vendiste. */
const sold = x => x.why.some(w => w.c === 'notMarked');
/** Cómo va un objeto: rango (null si no se sabe), máximo, puntos que faltan y si lo marcaste tú. */
function state(i, up = S.up) {
  const st = store.status(i.u), max = maxRank(i), mark = up.has(i.u), r = mark ? max : account()?.at ? (xpOf(account(), i) === null ? null : itemRank(i, xpOf(account(), i))) : st === 'owned' ? null : 0;
  return { i, st, max, r, mark, done: r === max, left: r === null ? masteryPoints(i) : perRank(i) * (max - r) };
}

/* ---------- dibujar ---------- */
function set(el, html) {
  if (!el || el._h === html) return;
  const on = el.contains(document.activeElement) ? document.activeElement : null, k = on?.dataset.k, line = on?.closest('.mv-step, .mv-row'), nth = line ? [...line.parentElement.children].indexOf(line) : -1, at = on && 'selectionStart' in on ? on.selectionStart : null;
  el._h = html; el.innerHTML = html;
  if (!k) return;
  // Lo que marcas sale de la lista: el foco pasa al mismo botón de lo que queda en su lugar.
  const rows = nth < 0 ? [] : el.querySelectorAll('.mv-step, .mv-row'), next = rows[Math.min(nth, rows.length - 1)];
  const to = el.querySelector(`[data-k="${CSS.escape(k)}"]`) || next?.querySelector(`[data-mv="${CSS.escape(on.dataset.mv || '')}"]`) || next?.querySelector('button') || el.querySelector('button[data-k], select[data-k]'); to?.focus({ preventScroll: true });
  if (to && at !== null && /^(text|search)$/.test(to.type)) try { to.setSelectionRange(at, at); } catch { /* este campo no lo admite */ }
}
export function renderMastery(el) { if (el) root = el; if (!root || !catalog) return; if (!where) load(); paint(); }
function paint() {
  if (!root?.isConnected || !catalog) return;
  if (!$('#mv-head')) root.innerHTML = '<div class="iv mv"><p class="iv-vh" id="mv-live" role="status"></p><div id="mv-head"></div><div id="mv-path"></div><div id="mv-rest"></div><div id="mv-list"></div></div>';
  if (!where) return set($('#mv-head'), skeleton(3));
  calc();
  set($('#mv-head'), headHtml()); set($('#mv-path'), pathHtml()); set($('#mv-rest'), restHtml()); set($('#mv-list'), listHtml());
  if (seek) { seek = false; $('#mv-list').scrollIntoView?.({ block: 'start' }); }
}
const pic = (i, cls = '') => `<span class="iv-pic${cls}" aria-hidden="true">${icon('arsenal')}${i.img ? `<img src="${IMG}${encodeURIComponent(i.img)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
const btn = (a, u, ico, text, cls = 'small ghost', more = '') => `<button class="btn ${cls}" type="button" data-mv="${a}" data-u2="${esc(u)}" data-k="${a}:${esc(u)}"${more}>${ico ? icon(ico) : ''}<span>${text}</span></button>`;

/* ---------- rango y avance ---------- */
const UNKNOWN = {
  profile: 'Sin tu perfil, se supone que todo lo que marcaste como «Lo tengo» ya está a su rango máximo.', nodes: 'Tu perfil dice cuántos nodos completaste, no cuáles, y no todos dan lo mismo.',
  out: 'Hay cosas con experiencia fuera del Arsenal que no reconozco. Si tu perfil es de una versión anterior, actualízalo en Mi cuenta para sumarlas.', intr: 'Tu perfil no trajo tus intrínsecos.', rank: 'No sé tu rango: se supone por lo que marcaste.',
};
const PARTS = { gear: 'Equipo', out: 'Fuera del Arsenal', railjack: 'Intrínsecos de Railjack', drifter: 'Intrínsecos del Errante', nodes: 'Carta estelar', steel: 'Camino de Acero' };
function headHtml() {
  const P = S.P, sure = P.need === P.needMin, prof = account()?.at, a = account();
  const line = P.test ? 'Ya juntas los puntos: solo falta pasar el examen de rango.' : sure ? `Te faltan ${num(P.need)} puntos.` : P.needMin > 0 ? `Te faltan entre ${num(P.needMin)} y ${num(P.need)} puntos.` : `Te faltan ${num(P.need)} puntos como mucho. Quizá ya los tengas.`;
  const span0 = P.goal - P.floor, top = P.rank >= MAX_RANK, blind = S.rank == null && !prof;   // blind: ni perfil ni rango; no se afirma en cuál vas
  return `<section class="af-panel mv-head">${crest(P.rank, 'sm')}<div class="mv-mid"><h2>${top ? 'Ya estás en el rango más alto' : blind ? 'Dime tu rango o conecta tu perfil' : `De ${rankName(P.rank)} a ${rankName(P.next)}`}</h2>${top ? `<p class="iv-hint"><span>${`${rankName(MAX_RANK)} es el último que hay por ahora. Abajo sigue lo que te falta por subir.`}</span></p>` : `${bar(P.test ? 1 : (P.have - P.floor) / span0, 'Avance al siguiente rango')}
      <p class="iv-big"><span>${line}</span></p>`}<p class="iv-hint">${top ? '' : `${blind ? `<span>${`Mientras tanto, por lo que marcaste se supone ${rankName(P.rank)}.`}</span> ` : ''}<span>${`De un rango al otro son ${num(span0)} puntos.`}</span>`} ${top || sure ? '' : `<span>${`Contados con seguridad: ${num(P.have - P.floor)}.`}</span>`} ${P.at ? `<span>${`Tu perfil es de ${ago(Date.now() - P.at)}.`}</span>` : ''}</p>
      <div class="mv-rank"><label class="iv-f"><span>Mi rango</span><select id="mv-rank" data-k="mv-rank"><option value="">${a?.mr != null ? 'Según mi perfil' : 'Sin decir'}</option>${Array.from({ length: MAX_RANK + 1 }, (_, k) => `<option value="${k}"${saidRank() === k ? ' selected' : ''}>${rankName(k)}</option>`).join('')}</select></label>
      ${prof ? '' : btn('go', 'account', 'account', 'Conectar mi perfil', 'small')}</div></div>${top ? '' : crest(P.next, 'sm goal')}
    <details class="iv-fold mv-know"${$('.mv-know')?.open ? ' open' : ''}><summary data-k="mv-know">${P.unknown.length ? 'De dónde sale y qué no se sabe' : 'De dónde sale'}</summary>
      <dl class="mv-parts">${Object.entries(P.parts).map(([k, v]) => `<div><dt>${PARTS[k]}</dt><dd>${v === null ? 'No se sabe' : `${num(v)} puntos`}</dd></div>`).join('')}</dl>
      ${P.unknown.length ? `<ul class="iv-lines">${P.unknown.map(k => `<li><span>${UNKNOWN[k]}</span></li>`).join('')}</ul>` : ''}${S.up.size ? `<p class="iv-hint">${S.up.size === 1 ? 'Incluye 1 que marcaste tú como subido.' : `Incluye ${num(S.up.size)} que marcaste tú como subidos.`}</p>` : ''}</details></section>`;
}

/* ---------- el camino ---------- */
const KIND = { level: ['up', 'Ya lo tienes'], claim: ['check', 'Listo en la fundición'], foundry: ['foundry', 'En la fundición'], build: ['forma', 'Ya puedes construirlo'], credits: ['credits', 'Se compra con créditos'], parts: ['forma', 'Ya llevas piezas'], get: ['goals', 'Por conseguir'], trade: ['plat', 'Comprando piezas'] };
/** Las razones, cada una en su renglón. Solo con datos que hay. */
function whyHtml(x) {
  const out = [], one = s => `<span>${s}</span>`;
  for (const w of x.why) {
    if (w.c === 'rank') out.push(one(w.r ? `Va en el rango ${w.r} de ${w.max}.` : `Está sin subir: llega al rango ${w.max}.`));
    else if (w.c === 'forma') out.push(one(`Pide ${w.n} Forma para llegar a 40.`));
    else if (w.c === 'more') out.push(one(`Después da ${num(w.pts)} puntos más con ${w.n} Forma.`));
    else if (w.c === 'notMarked') out.push(one('Tu perfil dice que lo usaste, pero no lo tienes marcado.'));
    else if (w.c === 'ready') out.push(one('Ya está listo: reclámalo en la fundición.'));
    else if (w.c === 'ends') out.push(w.t ? one(`Sale el ${new Date(w.t).toLocaleString(locale(), { weekday: 'short', hour: 'numeric', minute: '2-digit' }).replace(/\.$/, '')}.`) : one('Ya se está construyendo.'));
    else if (w.c === 'build') out.push(one(w.bp ? `Construirlo tarda ${span(w.secs / 60)} y cuesta ${num(w.bp)} créditos.` : `Construirlo tarda ${span(w.secs / 60)}.`));
    else if (w.c === 'pieces') out.push(one(`Tienes ${w.got} de ${w.total} piezas.`));
    else if (w.c === 'loose') out.push(one(w.n === 1 ? 'Una está suelta en tu inventario.' : `${w.n} están sueltas en tu inventario.`));
    else if (w.c === 'credits') out.push(one(`Se compra ya hecho en el mercado del juego por ${num(w.q)} créditos.`));
    else if (w.c === 'way') { const h = howFor(x.i.u); if (h) out.push(h); }
    else if (w.c === 'modular') out.push(one(w.t === 'K-Drive' ? 'Es la tabla de un K-Drive. Los datos del juego no dicen dónde se compra.' : 'Es la cámara de un Kitgun. Los datos del juego no dicen dónde se compra.'));
    else if (w.c === 'spends') out.push(`<span>Al construirlo se gasta</span> ${raw(w.i.n)}${w.max === false ? ' <span>y todavía no lo subes: súbelo antes.</span>' : ''}`);
    else if (w.c === 'uses') out.push(`<span>También pide un arma que no tienes:</span> ${raw(w.i.n + (w.q > 1 ? ` ×${w.q}` : ''))}`);
    else if (w.c === 'buy') out.push(one(`Las piezas que faltan suman ${num(w.pl)} pl, con precios de ${ago(Date.now() - w.t)}.`));
  }
  if (x.miss.length && ['parts', 'trade'].includes(x.kind)) out.push(`<span>Falta:</span> ${raw(x.miss.map(m => m.n + (m.q > 1 ? ` ×${m.q}` : '')).join(' · '))}`);
  return out.map(h => `<li>${h}</li>`).join('');
}
function stepHtml(x, k, sum) {
  const u = x.i.u, st = store.status(u), [ico, label] = sold(x) ? ['info', 'Lo empezaste'] : KIND[x.kind];
  return `<li class="mv-step" data-kind="${x.kind}"><span class="mv-n" aria-hidden="true">${k + 1}</span>${pic(x.i)}<div class="mv-t"><b data-no-tr>${esc(x.i.n)}</b><span class="iv-tags"><span class="iv-tag">${icon(ico)}<span>${label}</span></span><span class="iv-tag full">${`+${num(x.pts)} puntos`}</span></span><ul>${whyHtml(x)}</ul></div>
    <div class="mv-sum"><small>Ya juntas</small><b>${num(sum)}</b></div>
    <footer>${x.kind === 'foundry' ? '' : btn('up', u, 'check', 'Ya lo subí', 'small')}${st === 'none' && x.i.c !== 'modular' && ['parts', 'get', 'credits', 'trade'].includes(x.kind) ? btn('want', u, 'goals', 'Me falta') : ''}${x.i.c === 'modular' ? '' : btn('open', u, 'arsenal', 'Ficha')}${btn('hide', u, 'close', 'No me interesa')}</footer></li>`;
}
function pathHtml() {
  const { P, path, pool, buy } = S, take = path.take, plat = take.reduce((s, x) => s + (x.pl || 0), 0), chip = (k, ico, n) => `<button class="chip${mui[k] ? ' active' : ''}" type="button" aria-pressed="${mui[k]}" data-mvf="${k}" data-k="f:${k}">${icon(ico)}<span>${n}</span></button>`;
  let sum = 0;
  const head = `<div class="mv-ph"><h2>${icon('next')}<span>Tu camino más corto</span></h2><span class="af-badge">${icon('info')}<span>Estimación</span></span></div>
    <div class="chips">${chip('mine', 'check', 'Solo lo que ya tengo')}${chip('free', 'plat', 'Sin comprar platino')}${chip('guns', 'arsenal', 'Solo armas')}</div>`;
  if (P.rank >= MAX_RANK) return '';
  if (P.test) return `<section class="af-panel mv-path">${head}<p class="iv-big"><span>${`Ya te alcanza para ${rankName(P.next)}.`}</span></p><p class="iv-hint">Haz el examen en el juego y actualiza tu perfil para ver el siguiente camino.</p></section>`;
  const fuzzy = S.C.fuzzy ? `<p class="iv-need">${icon('info')}<span><span>${S.C.fuzzy === 1 ? 'Tienes 1 objeto que quizá falta subir.' : `Tienes ${num(S.C.fuzzy)} objetos que quizá falta subir.`}</span> <span>Conecta tu perfil y entrarán al camino los que de verdad falten.</span></span></p>` : '';
  if (!take.length) return `<section class="af-panel mv-path">${head}${emptyState({ title: 'No hay nada con esos filtros', text: mui.mine ? 'Nada de lo que tienes está pendiente, o no se sabe su rango.' : 'Quita un filtro para ver más opciones.' })}${fuzzy}</section>`;
  const steps = take.map((x, k) => stepHtml(x, k, (sum += x.pts)));
  return `<section class="af-panel mv-path">${head}
    <p class="iv-big"><span>${path.enough ? (take.length === 1 ? `Con esto juntas ${num(path.pts)} de los ${num(P.need)} puntos que faltan.` : `Con estas ${num(take.length)} cosas juntas ${num(path.pts)} de los ${num(P.need)} puntos que faltan.`) : `Con todo esto juntas ${num(path.pts)}: no alcanza para los ${num(P.need)} que faltan.`}</span></p>
    ${bar(path.pts / P.need, 'Lo que junta este camino')}
    ${!path.enough ? '<p class="iv-hint">Quita un filtro para completar el camino.</p>' : ''}
    ${!mui.free ? `<p class="iv-need">${icon('plat')}<span>${plat ? `Comprar las piezas de este camino suma ${num(plat)} pl.` : buy.length ? 'En este camino no conviene comprar nada.' : 'No hay precios vistos para completar algo comprando: consúltalos en Inventario o Market.'}</span></p>` : ''}
    <ol class="mv-steps">${steps.slice(0, mui.steps).join('')}</ol>
    ${steps.length > mui.steps ? `<button class="btn ghost iv-more" type="button" data-mv="steps" data-k="steps">${steps.length - mui.steps === 1 ? 'Ver el paso que sigue' : `Ver los ${num(steps.length - mui.steps)} pasos que siguen`}</button>` : ''}
    ${fuzzy}<p class="iv-hint">Va primero lo que da más puntos con menos esfuerzo: lo que ya tienes, luego créditos, clan, misiones y reliquias. Es un criterio nuestro, no un dato del juego. No incluye lo que está en la bóveda ni lo que depende de Baro, un lich o un evento.</p><p class="iv-hint">Tampoco propone amplificadores ni el Plexus de Railjack, que también dan maestría: los datos del juego no dicen cuáles te faltan.</p></section>`;
}

/* ---------- lo demás que da maestría ---------- */
function restHtml() {
  const R = S.rest, cards = [];
  if (R.intr) for (const [k, n] of [['railjack', 'Intrínsecos de Railjack'], ['drifter', 'Intrínsecos del Errante']]) if (R.intr[k]?.left) cards.push(stat({ ico: k === 'railjack' ? 'world' : 'session', value: num(R.intr[k].pts), label: n, sub: R.intr[k].left === 1 ? 'Te falta 1 nivel' : `Te faltan ${R.intr[k].left} niveles` }));
  for (const [k, n] of [['nodes', 'Carta estelar'], ['steel', 'Camino de Acero']]) if (R[k]?.pts) cards.push(stat({ ico: 'world', value: num(R[k].pts), label: n, sub: R[k].left.length === 1 ? 'Te falta 1 nodo' : `Te faltan ${num(R[k].left.length)} nodos` }));
  const lock = S.C.locked;
  return `${cards.length ? `<section class="mv-rest"><h2>También dan puntos</h2><div class="iv-stats">${cards.join('')}</div></section>` : ''}
    ${lock.length ? `<section class="af-panel mv-lock"><h2>${icon('lock')}<span>Piden más rango</span></h2><p class="iv-hint">Ya podrías hacerlas, pero tu rango todavía no alcanza.</p><div class="iv-picks">${lock.slice(0, 10).map(x => `<button class="btn small ghost" type="button" data-mv="open" data-u2="${esc(x.i.u)}" data-k="lock:${esc(x.i.u)}"><span data-no-tr>${esc(x.i.n)}</span> <small>${`pide rango ${x.mr}`}</small></button>`).join('')}${lock.length > 10 ? `<span class="iv-hint">${`y ${num(lock.length - 10)} más`}</span>` : ''}</div></section>` : ''}`;
}

/* ---------- todo lo que falta, por categoría ---------- */
function rowHtml(x) {
  const u = x.i.u, st = { want: 'En tus metas', building: 'En la fundición', none: '' }[x.st] ?? '';
  const how = x.mark ? 'Lo marcaste tú' : x.r === null ? 'Lo tienes; sin perfil no se sabe su rango' : x.done ? 'A su rango máximo' : x.r ? `Rango ${x.r} de ${x.max}` : x.st === 'owned' ? 'Lo tienes sin subir' : 'Sin subir';
  return `<article class="mv-row">${pic(x.i, ' sm')}<div><b data-no-tr>${esc(x.i.n)}</b><small><span>${how}</span>${st ? ` · <span>${st}</span>` : ''}${x.i.mr ? ` · <span>${`pide rango ${x.i.mr}`}</span>` : ''}</small>${x.r && !x.done ? bar(x.r / x.max, 'Rango') : ''}</div>
    <span class="mv-pts">${x.done ? `${icon('check')}<b>${num(masteryPoints(x.i))}</b>` : `<b>${`+${num(x.left)}`}</b>`}<small>puntos</small></span>
    <footer>${x.mark ? btn('down', u, 'undo', 'Quitar marca') : x.done ? '' : btn('up', u, 'check', 'Ya lo subí')}${x.i.c === 'modular' ? '' : btn('open', u, 'arsenal', 'Ficha')}</footer></article>`;
}
function listHtml() {
  const all = [...catalog.items, ...extra].map(i => state(i)), by = new Map(Object.entries({ ...catalog.categories, ...(extra.length && { modular: 'Kitguns y K-Drives' }) }).map(([id, n]) => [id, { id, n, total: 0, done: 0, fuzzy: 0, pts: 0 }])), sum = { id: 'all', n: 'Todo', total: 0, done: 0, fuzzy: 0, pts: 0 };
  for (const x of all) for (const g of [by.get(x.i.c), sum]) if (g) { g.total++; if (x.done) g.done++; else if (x.r === null) g.fuzzy++; else g.pts += x.left; }
  const words = plain(mui.q).split(/\s+/).filter(Boolean), l = all.filter(x => (mui.cat === 'all' || x.i.c === mui.cat) && (mui.show === 'done' ? x.done : mui.show === 'fuzzy' ? x.r === null : !x.done && x.r !== null) && (h => words.every(w => h.includes(w)))(plain(`${x.i.n} ${x.i.en || ''} ${x.i.t || ''}`)));
  const at = x => (x.r ? 0 : x.st === 'owned' ? 1 : x.st === 'none' ? 3 : 2);
  l.sort((a, b) => at(a) - at(b) || b.left - a.left || a.i.n.localeCompare(b.i.n));
  const cats = [sum, ...by.values()].filter(g => g.total);
  return `<h2>Lo que te falta por categoría</h2>
    <div class="mv-cats" role="group" aria-label="Categoría">${cats.map(g => `<button class="mv-cat" type="button" aria-pressed="${mui.cat === g.id}" data-mvcat="${esc(g.id)}" data-k="cat:${esc(g.id)}"><span>${catIcon(g.id)}<b>${esc(g.n)}</b></span><small><span>${`${num(g.done)} de ${num(g.total)} al máximo`}</span>${g.fuzzy ? ` · <span>${`${num(g.fuzzy)} sin saber`}</span>` : ''}</small>${bar(g.total ? g.done / g.total : 0, 'Al máximo')}<small>${g.pts ? `Faltan ${num(g.pts)} puntos` : 'No falta nada'}</small></button>`).join('')}</div>
    <div class="iv-bar"><label class="iv-in">${icon('search')}<input id="mv-q" data-k="mv-q" type="search" value="${esc(mui.q)}" placeholder="Buscar warframe, arma o compañero…" aria-label="Buscar en lo que te falta" autocomplete="off" spellcheck="false"></label>
      <label class="iv-f"><span>Mostrar</span><select id="mv-show" data-k="mv-show">${[['left', 'Lo que falta'], ['done', 'Ya al máximo'], ...(sum.fuzzy || mui.show === 'fuzzy' ? [['fuzzy', 'Lo tengo, sin saber su rango']] : [])].map(([k, n]) => `<option value="${k}"${k === mui.show ? ' selected' : ''}>${n}</option>`).join('')}</select></label><span class="iv-hint">${l.length === 1 ? '1 objeto' : `${num(l.length)} objetos`}</span></div>
    ${l.length ? `<div class="mv-rows">${l.slice(0, mui.n).map(rowHtml).join('')}</div>${l.length > mui.n ? `<button class="btn ghost iv-more" type="button" data-mv="more" data-k="more">${`Ver más · quedan ${num(l.length - mui.n)}`}</button>` : ''}` : emptyState({ title: 'Nada por aquí', text: mui.q ? 'Prueba con otro nombre.' : 'En esta categoría no queda nada con ese filtro.' })}
    <p class="iv-hint">«Ya lo subí» cuenta para tu avance aquí y no cambia nada en el juego. Al actualizar tu perfil manda lo que diga Warframe.</p>`;
}

/* ---------- eventos ---------- */
function mark(u, on) {
  const i = byId.get(u); if (!i || !S) return;
  const left = state(i).left; store.undo.note('leveled', u);
  const all = { ...store.data.leveled }; if (on) all[u] = Date.now(); else delete all[u];
  store.data.leveled = all;
  // Si ya estaba construido o en la fundición, también queda en tu colección. Lo que nunca tuviste, no: pudiste venderlo.
  if (on && store.status(u) === 'building') store.patch(u, { st: 'owned', start: undefined, end: undefined }); else store.save();
  say(on ? `${i.n}: ya está al máximo` : `${i.n}: marca quitada`);
  hooks.toast(on ? `Sumaste ${num(left)} puntos con ${i.n}` : 'Marca quitada'); hooks.refresh();
}
let sayTimer;
function say(text) { clearTimeout(sayTimer); sayTimer = setTimeout(() => { const el = $('#mv-live'); if (el) el.textContent = text; }, 80); }
const ACT = {
  up: u => mark(u, true), down: u => mark(u, false), open: u => hooks.open(u), go: v => hooks.go(v),
  want: u => { store.patch(u, { st: 'want' }); hooks.toast('Agregado a Mis metas'); hooks.refresh(); },
  hide: u => { store.setNext({ hidden: [...new Set([...store.next().hidden, u])] }); hooks.toast('Quitado del camino. Lo recuperas en Qué sigue.'); hooks.refresh(); },
  more: () => { const from = mui.n; mui.n += PAGE; paint(); $$('.mv-row')[from]?.querySelector('button')?.focus({ preventScroll: true }); },
  steps: () => { const from = mui.steps; mui.steps = 999; paint(); $$('.mv-step')[from]?.querySelector('button')?.focus({ preventScroll: true }); },
};
export function bindMastery(el, h) {
  root = el; hooks = { ...hooks, ...h }; let timer;
  el.addEventListener('click', e => {
    const x = e.target.closest('button'), d = x?.dataset; if (!x || !S) return;
    if (d.mvf) { mui[d.mvf] = !mui[d.mvf]; mui.steps = STEPS; return paint(); }
    if (d.mvcat) { Object.assign(mui, { cat: d.mvcat, n: PAGE }); return paint(); }
    ACT[d.mv]?.(d.u2);
  });
  el.addEventListener('input', e => { if (e.target.id === 'mv-q') { mui.q = e.target.value; clearTimeout(timer); timer = setTimeout(() => { mui.n = PAGE; set($('#mv-list'), listHtml()); }, 130); } });
  el.addEventListener('change', e => {
    const x = e.target;
    if (x.id === 'mv-rank') { store.setSetting('mr', x.value === '' ? null : Number(x.value)); hooks.refresh(); }
    if (x.id === 'mv-show') { mui.show = x.value; mui.n = PAGE; paint(); }
  });
}
