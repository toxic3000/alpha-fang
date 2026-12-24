// «Mis ventas»: la pestaña de Market con tu historial de comercio. Las cuentas y lo que se guarda están en ledger-core.js y store.js.
// Aquí no se compra, vende ni publica nada: solo se anota lo que ya hiciste en el juego.
//
//   renderLedger(el)             dibuja o pone al día la pestaña (trade.js la llama cuando toca)
//   bindLedger(el, h)            una sola vez, desde bindMarket. h: { toast, market(ref), prices() (vuelve a «Precios»), redraw() (vuelve a dibujar lo que se ve), found(intercambio) (el registro trajo uno nuevo) }
//   ledgerBtn(ref, { k, text, cls })   el botón que abre el formulario con ese objeto. Sirve en cualquier sección: el clic se atiende aquí, para todo el documento
//   openMove({ k, ref })         abre el formulario. ref opcional; k: 'sell' | 'buy' | 'ducats' | 'spend'
//       n, img: algo que no tiene ref de Market. gone: { text, run(), after() } si al venderlo sale de otra lista (un Riven): su casilla y lo que hace al guardar
//   feedLog(líneas)              líneas nuevas de EE.log: si terminó un intercambio por platino, lo deja pendiente de confirmar. Devuelve cuántos encontró
//   offerTrade(intercambio)      lo mismo con uno ya leído (lo que devuelve createTradeReader().feed). Avisa con h.found(intercambio)
//   pendingTrades()              cuántos esperan que los confirmes
// Lo pendiente vive en settings.ledgerTrades y lo que dijiste que no, en settings.ledgerNo (así no se vuelve a ofrecer).
import { store } from './store.js';
import { t, lang, locale } from './i18n.js';
import { icon } from './icons.js';
import { stat, emptyState } from './look.js';
import { itemOf, itemById, lastQuote, priceOf, slugSync } from './market.js';
import { parseRef, refOf, baseOf, subLabel } from './market-core.js';
import { span } from './plan-core.js';
import { labelOf, pack, pic, search, tradeReady } from './trade.js';
import { allRows } from './inventory.js';
import { modKey } from './inventory-core.js';
import * as core from './ledger-core.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => Number(v).toLocaleString(locale());
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v));
const raw = s => `<span data-no-tr>${esc(s)}</span>`;
const ago = ms => `hace ${span(Math.max(1, (Date.now() - ms) / 6e4))}`;
const day = (ms, o) => new Date(ms).toLocaleDateString(locale(), o);
const list = () => store.data.ledger || [];

const KIND = { sell: ['upload', 'Venta', 'Vendí'], buy: ['download', 'Compra', 'Compré'], ducats: ['forma', 'Piezas por ducados', 'Cambié por ducados'], spend: ['ducat', 'Gasto de ducados', 'Gasté ducados'] };
const RANGES = [['week', 'Esta semana'], ['month', 'Este mes'], ['all', 'Siempre']], BY = { day: ['Por día', 14], week: ['Por semana', 12], month: ['Por mes', 12] };
const PAGE = 40, MOST = 20;   // renglones por página · intercambios pendientes que se guardan
/** Lo que se ve. unit: 'pl' o 'duc' en la gráfica; chosen y own: elegiste tú el periodo o la unidad. pick: { by, key, from, to } si tocaste una barra de la gráfica. */
export const lui = { range: 'all', by: 'day', chosen: false, unit: 'pl', own: false, q: '', k: 'all', pick: null, n: PAGE, report: null, old: false };
let root = null, hooks = { toast() {}, market() {}, prices() {}, redraw() {}, found() {} };

export const ledgerBtn = (ref, { k = 'sell', text = { buy: 'Anotar compra', ducats: 'Anotar ducados' }[k] || 'Anotar venta', cls = '' } = {}) => `<button class="btn small ghost ${cls}" type="button" data-ledger="${k}" data-ref="${esc(ref)}" data-k="lg-${k}:${esc(ref)}" data-fk="lg-${k}:${esc(ref)}">${icon(KIND[k][0])}<span>${text}</span></button>`;

/* ---------- nombres ---------- */
/** Nombre y variante de un movimiento. Sin la lista del sitio, con lo guardado. */
function label(m) {
  const l = m.slug ? labelOf({ slug: m.slug, n: m.n }, true) : { n: m.n, v: '' };
  return { n: l.n, v: l.v || (m.rank ? `rango ${m.rank}` : '') };
}
const nameHtml = (m, id = '') => { const l = label(m); return `<b${id ? ` id="${id}"` : ''} data-no-tr>${esc(l.n)}</b>${l.v ? ` <span class="lg-v">${esc(l.v)}</span>` : ''}`; };
const thumb = (m, cls = '') => `<span class="lg-pic ${cls}" aria-hidden="true">${pic(m.slug ? itemOf(m.slug) : null, m.img)}</span>`;

/* ---------- lo que se propone: EE.log y ventas de antes ---------- */
const arr = k => (Array.isArray(store.setting(k)) ? store.setting(k) : []);
const okThing = x => typeof x?.n === 'string' && x.n && x.q > 0;
const okTrade = x => typeof x?.key === 'string' && ['sell', 'buy'].includes(x.k) && x.pl > 0 && x.t > 0 && Array.isArray(x.gave) && Array.isArray(x.got) && [...x.gave, ...x.got].every(okThing) && (x.k === 'sell' ? x.gave : x.got).length > 0;
const trades = () => arr('ledgerTrades').filter(x => okTrade(x) && !core.seen(list(), x.key));
export const pendingTrades = () => trades().length;
const findItem = n => { const slug = slugSync('', n), p = slug && pack(slug); return p ? { slug, n: p.n, img: p.img } : null; };
const oldOnes = () => { const no = new Set(arr('ledgerNo')); return store.oldSales().filter(x => !no.has(x.src)); };
function setNo(key) { store.undo.note('settings', 'ledgerNo'); store.setSetting('ledgerNo', [...arr('ledgerNo').filter(x => x !== key), key].slice(-300)); }
/** Quita uno de los pendientes. Al deshacer vuelve solo ese: los que el juego detectó mientras tanto se quedan. */
function dropTrade(key) {
  const x = arr('ledgerTrades').find(y => y?.key === key); if (!x) return;
  store.undo.note('settings', 'ledgerTrades', d => { const l = Array.isArray(d.settings?.ledgerTrades) ? d.settings.ledgerTrades : []; if (!l.some(y => y?.key === key)) d.settings = { ...d.settings, ledgerTrades: [...l, x].sort((a, b) => (b?.t || 0) - (a?.t || 0)) }; });
  store.setSetting('ledgerTrades', arr('ledgerTrades').filter(y => y?.key !== key));
}
export function offerTrade(x) {
  if (!okTrade(x) || arr('ledgerNo').includes(x.key) || core.seen(list(), x.key) || arr('ledgerTrades').some(y => y?.key === x.key)) return false;
  store.setSetting('ledgerTrades', [x, ...arr('ledgerTrades')].slice(0, MOST));
  hooks.toast('Terminaste un intercambio: confírmalo en Market, en «Mis ventas»');
  if (root && !root.hidden) renderLedger();
  hooks.found(x);
  return true;
}
let reader = null;
export function feedLog(lines) {
  reader ??= core.createTradeReader();
  let n = 0; const was = reader.lang;
  for (const l of lines) { const x = reader.feed(l); if (x && offerTrade(x)) n++; }
  if (reader.lang !== was && root && !root.hidden) renderLedger();   // ya se sabe si el idioma del juego sirve
  return n;
}

/* ---------- la gráfica ---------- */
/** Escala con números redondos: { hi, lo, ticks }. up: lo más ganado; down: lo más gastado (los dos en positivo). */
export function scaleOf(up, down) {
  const rough = Math.max(1, (up + down) / 4), pow = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 5, 10].map(x => x * pow).find(x => x >= rough);
  const a = Math.ceil(up / step), b = Math.ceil(down / step);
  return { hi: a * step, lo: -b * step, ticks: Array.from({ length: a + b + 1 }, (_, k) => (a - k) * step) };
}
/** El periodo con palabras: «lunes 22 de diciembre», «Semana del 22 dic al 28 dic», «diciembre de 2026». */
const periodName = (p, by) => (by === 'day' ? day(p.from, { weekday: 'long', day: 'numeric', month: 'long' }) : by === 'month' ? day(p.from, { month: 'long', year: 'numeric' })
  : `Semana del ${day(p.from, { day: 'numeric', month: 'short' })} al ${day(p.to - 1, { day: 'numeric', month: 'short' })}`);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/** Lo que puede contar la gráfica, cada cosa con su propia escala. in y out: lo ganado y lo gastado de un periodo. */
const UNIT = {
  pl: { name: 'Platino', title: 'Tu platino en el tiempo', in: r => r.sell.pl, out: r => r.buy.pl, net: r => r.net, group: 'Platino de cada periodo. Usa las flechas para recorrerlo y Enter para ver sus movimientos.',
    none: { day: 'En los últimos 14 días no anotaste platino.', week: 'En las últimas 12 semanas no anotaste platino.', month: 'En los últimos 12 meses no anotaste platino.' },
    say: (p, r) => `${p}: ganado ${num(r.sell.pl)} pl, gastado ${num(r.buy.pl)} pl, saldo ${signed(r.net)} pl`, read: r => [`Ganado: ${num(r.sell.pl)} pl`, `Gastado: ${num(r.buy.pl)} pl`, `Saldo: ${signed(r.net)} pl`] },
  duc: { name: 'Ducados', title: 'Tus ducados en el tiempo', in: r => r.ducIn, out: r => r.ducOut, net: r => r.duc, group: 'Ducados de cada periodo. Usa las flechas para recorrerlo y Enter para ver sus movimientos.',
    none: { day: 'En los últimos 14 días no anotaste ducados.', week: 'En las últimas 12 semanas no anotaste ducados.', month: 'En los últimos 12 meses no anotaste ducados.' },
    say: (p, r) => `${p}: ducados ganados ${num(r.ducIn)}, gastados ${num(r.ducOut)}, saldo ${signed(r.duc)}`, read: r => [`Ducados ganados: ${num(r.ducIn)}`, `Ducados gastados: ${num(r.ducOut)}`, `Saldo de ducados: ${signed(r.duc)}`] },
};
/** Con qué abre la gráfica: lo que elegiste y, si no, la primera vista que tenga algo que enseñar. Primero platino; si no hay, ducados. */
function pickView(all) {
  const bys = lui.chosen ? [lui.by] : Object.keys(BY), made = {}, at = by => (made[by] ||= core.periods(all, by, { count: BY[by][1] }));
  for (const unit of lui.own ? [lui.unit] : Object.keys(UNIT)) for (const by of bys) if (at(by).some(p => UNIT[unit].in(p) + UNIT[unit].out(p) > 0)) { Object.assign(lui, { unit, by }); return at(by); }
  if (!lui.chosen) lui.by = 'month'; if (!lui.own) lui.unit = 'pl';
  return at(lui.by);
}
function chartHtml(rows) {
  const by = lui.by, U = UNIT[lui.unit], n = rows.length, up = Math.max(...rows.map(U.in)), down = Math.max(...rows.map(U.out)), any = up + down > 0;
  const tabs = `<div class="lg-ph"><h2 id="lg-hc">${icon('progress')}<span>${U.title}</span></h2><div class="lg-tabs"><div class="chips" role="group" aria-label="Qué cuenta la gráfica">${Object.entries(UNIT).map(([k, x]) => `<button class="chip${lui.unit === k ? ' active' : ''}" type="button" aria-pressed="${lui.unit === k}" data-lgunit="${k}" data-k="unit:${k}">${x.name}</button>`).join('')}</div><div class="chips" role="group" aria-label="Agrupar la gráfica">${Object.entries(BY).map(([k, [x]]) => `<button class="chip${by === k ? ' active' : ''}" type="button" aria-pressed="${by === k}" data-lgby="${k}" data-k="by:${k}">${x}</button>`).join('')}</div></div></div>`;
  if (!any) return `${tabs}<p class="lg-none">${U.none[by]}</p>`;
  const s = scaleOf(up, down), H = s.hi - s.lo, y = v => (s.hi - v) / H * 100, f = v => +v.toFixed(2);
  const bars = rows.map((r, k) => [[U.in(r), 'in', v => [y(v), y(0)]], [U.out(r), 'out', v => [y(0), y(-v)]]].map(([v, c, at]) => {
    if (!v) return ''; let [a, b] = at(v); if (b - a < 1.2) { if (c === 'in') a = b - 1.2; else b = a + 1.2; }   // lo poquito también se ve
    return `<rect class="${c}" x="${k * 10 + 2}" y="${f(a)}" width="6" height="${f(b - a)}"/>`; }).join('')).join('');
  let last = '';
  const under = rows.map(r => {   // el mes o el año se dice al empezar y cuando cambia
    const top = by === 'month' ? day(r.from, { month: 'short' }) : day(r.from, { day: 'numeric' }), low = by === 'month' ? day(r.from, { year: 'numeric' }) : day(r.from, { month: 'short' }), show = low !== last; last = low;
    return `<span><b>${esc(top)}</b>${show ? `<i>${esc(low)}</i>` : ''}</span>`; }).join('');
  const on = rows.findIndex(r => lui.pick?.key === r.key && lui.pick.by === by), stop = on < 0 ? n - 1 : on;
  return `${tabs}<p class="lg-key"><span><i class="in" aria-hidden="true"></i><span>Ganado, hacia arriba</span></span><span><i class="out" aria-hidden="true"></i><span>Gastado, hacia abajo</span></span></p>
    <div class="lg-read" id="lg-read" aria-hidden="true">${readHtml(rows[stop])}</div>
    <div class="lg-plot"><div class="lg-y" aria-hidden="true" data-no-tr>${s.ticks.map(v => `<span style="top:${f(y(v))}%">${v < 0 ? '−' : ''}${num(Math.abs(v))}</span>`).join('')}</div>
      <div class="lg-area"><svg viewBox="0 0 ${n * 10} 100" preserveAspectRatio="none" aria-hidden="true">${s.ticks.map(v => `<line class="${v ? 'g' : 'z'}" x1="0" x2="${n * 10}" y1="${f(y(v))}" y2="${f(y(v))}"/>`).join('')}${bars}</svg>
        <div class="lg-cols" role="group" aria-label="${U.group}" style="--n:${n}">${rows.map((r, k) => `<button type="button" data-lgcol="${k}" data-k="col:${k}" tabindex="${k === stop ? 0 : -1}" aria-pressed="${k === on}" aria-label="${esc(U.say(cap(periodName(r, by)), r))}"></button>`).join('')}</div></div>
      <div class="lg-x" aria-hidden="true" data-no-tr style="--n:${n}">${under}</div></div>
    <details class="lg-fold"><summary>Ver los números en una tabla</summary><div class="lg-scroll" tabindex="0" role="region" aria-labelledby="lg-hc"><table><thead><tr><th scope="col" rowspan="2">Periodo</th><th scope="colgroup" colspan="4">Platino</th><th scope="colgroup" colspan="3">Ducados</th></tr><tr><th scope="col">Ganado</th><th scope="col">Gastado</th><th scope="col">Saldo</th><th scope="col">Ventas</th><th scope="col">Ganado</th><th scope="col">Gastado</th><th scope="col">Saldo</th></tr></thead>
      <tbody>${rows.map(r => `<tr><th scope="row">${esc(cap(periodName(r, by)))}</th><td>${num(r.sell.pl)}</td><td>${num(r.buy.pl)}</td><td>${signed(r.net)}</td><td>${num(r.sell.n)}</td><td>${num(r.ducIn)}</td><td>${num(r.ducOut)}</td><td>${signed(r.duc)}</td></tr>`).reverse().join('')}</tbody></table></div></details>`;
}
const readHtml = r => { const [a, b, c] = UNIT[lui.unit].read(r); return `<b>${esc(cap(periodName(r, lui.by)))}</b><span>${icon('upload')}<span>${a}</span></span><span>${icon('download')}<span>${b}</span></span><span><span>${c}</span></span>`; };

/* ---------- partes de la pantalla ---------- */
/** Desde y hasta cuándo, según lo elegido arriba. */
const rangeOf = () => { if (lui.range === 'all') return {}; const { from, to } = core.periodOf(Date.now(), lui.range); return { from, to }; };
const count = (n, one, many) => (n === 1 ? one : `${num(n)} ${many}`);
function headHtml() {
  return `<div class="chips" role="group" aria-label="De cuándo">${RANGES.map(([k, x]) => `<button class="chip${lui.range === k ? ' active' : ''}" type="button" aria-pressed="${lui.range === k}" data-lgrange="${k}" data-k="r:${k}">${x}</button>`).join('')}</div>
    <span class="lg-acts"><button class="btn small" type="button" data-ledger="sell" data-k="new:sell">${icon('plus')}<span>Anotar venta</span></button><button class="btn small ghost" type="button" data-ledger="buy" data-k="new:buy">${icon('plus')}<span>Anotar compra</span></button></span>`;
}
function statsHtml(o) {
  const left = core.stockValue(store.data.spare, lastQuote);
  return `<div class="iv-stats">${stat({ ico: 'plat', value: num(o.sell.pl), label: 'platino ganado', sub: count(o.sell.n, '1 venta', 'ventas') })}${stat({ ico: 'market', value: num(o.buy.pl), label: 'platino gastado', sub: count(o.buy.n, '1 compra', 'compras') })}
      ${stat({ ico: 'trade', value: signed(o.net), label: 'saldo de platino', sub: 'Lo vendido menos lo comprado' })}${stat({ ico: 'ducat', value: signed(o.duc), label: 'saldo de ducados', sub: `ganados ${num(o.ducIn)}, gastados ${num(o.ducOut)}` })}</div>
    ${left.q ? `<p class="lg-left">${icon('inventory')}<span><span>${left.q === 1 ? 'Te queda 1 cosa en tu lista de venta.' : `Te quedan ${num(left.q)} cosas en tu lista de venta.`}</span>${left.pl ? ` <span>${`Valen unos ${num(Math.round(left.pl))} pl con el último precio que viste.`}</span>` : ''}</span> <button class="link" type="button" data-lg="prices" data-k="prices">Ver la lista</button></p>` : ''}`;
}
function topHtml(l) {
  const rows = core.top(l, 5), big = core.best(l, 1)[0], less = v => `${v < 0 ? '−' : ''}${num(Math.abs(v))} pl`;   // cada cosa, ya restado lo que gastaste en ella
  return `<h2 id="lg-ht">${icon('star')}<span>Lo que más te ha dejado</span></h2>${rows.length ? `<ol class="lg-top">${rows.map((r, k) => `<li><span class="lg-rk" aria-hidden="true">${k + 1}</span>${thumb(r)}<div><p>${nameHtml(r)}</p><small><span>${count(r.q, '1 vendido', 'vendidos')}</span>${r.q > 1 ? ` · <span>${`${num(r.each)} pl cada uno`}</span>` : ''}${r.spent ? ` · <span>${`vendido en ${num(r.pl)} pl, gastado ${num(r.spent)} pl`}</span>` : ''}</small><span class="lg-bar" aria-hidden="true"><i style="--v:${rows[0].net > 0 ? +Math.max(0, r.net / rows[0].net).toFixed(3) : 0}"></i></span></div><b class="lg-n">${less(r.net)}</b></li>`).join('')}</ol>
      ${big ? `<p class="iv-hint"><span>Tu mejor venta:</span> ${nameHtml(big)} · <span>${`${num(big.pl)} pl`}</span> · ${raw(day(big.t, { day: 'numeric', month: 'short', year: 'numeric' }))}</p>` : ''}` : '<p class="lg-none">Aún no hay ventas en este tiempo.</p>'}`;
}

/** Un intercambio que leyó el registro: se confirma o se descarta. */
function tradeHtml(x) {
  const props = core.proposals(x, findItem), sum = props.length > 1, sug = sum ? core.splitPl(x.pl, props.map(p => (lastQuote(p.slug)?.sell || 0) * p.q)) : [x.pl], twin = props.some(p => core.twinOf(list(), p));
  return `<form class="lg-ask" data-trade="${esc(x.key)}" novalidate><header>${icon('scan')}<div><h3>${x.k === 'sell' ? 'Detecté una venta' : 'Detecté una compra'}</h3><p><span>${`${num(x.pl)} pl en total`}</span>${x.who ? ` · <span>con</span> ${raw(x.who)}` : ''} · <span>${ago(x.t)}</span></p></div></header>
    <ul>${props.map((p, i) => `<li>${thumb(p)}<div><p>${nameHtml(p, `lg-p-${esc(x.key.replace(/\W/g, ''))}-${i}`)}${p.q > 1 ? ` <span data-no-tr>×${num(p.q)}</span>` : ''}</p>${p.doubt ? '<small>Revisa el rango: el registro no lo dice claro.</small>' : ''}${p.slug ? '' : '<small>No lo encontré en warframe.market: se guarda con ese nombre.</small>'}</div>${sum ? `<label class="lg-amt"><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" name="pl${i}" value="${sug[i]}" data-k="tp:${esc(x.key)}:${i}" aria-label="Platino por esto" aria-describedby="lg-p-${esc(x.key.replace(/\W/g, ''))}-${i}"><span aria-hidden="true">pl</span></label>` : ''}</li>`).join('')}</ul>
    ${sum ? `<p class="iv-hint"><span class="lg-est">Estimación</span> <span>El juego solo dice el total. Lo repartí según el último precio de cada cosa: corrígelo si hace falta.</span></p>` : ''}${twin ? `<p class="iv-hint">${icon('warn')} <span>Ya anotaste algo igual por esas horas. Si es el mismo intercambio, descártalo para no contarlo dos veces.</span></p>` : ''}<p class="lg-err" role="alert"></p>
    <footer><button class="btn small" type="submit" data-k="ty:${esc(x.key)}">${icon('check')}<span>${x.k === 'sell' ? 'Sí, guardar la venta' : 'Sí, guardar la compra'}</span></button><button class="btn small ghost" type="button" data-lg="notrade" data-key="${esc(x.key)}" data-k="tn:${esc(x.key)}">${icon('close')}<span>Descartar</span></button></footer></form>`;
}
/** Ventas de antes de que hubiera historial. */
function oldHtml(l) {
  if (!l.length) return '';
  const see = lui.old ? l.slice(0, 60) : l.slice(0, 3);
  return `<section class="af-panel" aria-labelledby="lg-ho"><h2 id="lg-ho">${icon('session')}<span>¿Ya vendiste esto?</span></h2><p class="iv-hint">Salió en tus fisuras, lo pusiste en tu lista de venta y ya no está ahí. Si lo vendiste, escribe cuánto te pagaron en total.</p>
    <ul class="lg-old">${see.map((x, i) => `<li>${thumb(x)}<p>${nameHtml(x, `lg-o-${i}`)}${x.q > 1 ? ` <span data-no-tr>×${num(x.q)}</span>` : ''}</p><form data-old="${esc(x.src)}" novalidate><label class="lg-amt"><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" name="pl" data-k="op:${esc(x.src)}" aria-label="Platino en total" aria-describedby="lg-o-${i}"><span aria-hidden="true">pl</span></label><button class="btn small" type="submit" data-k="oy:${esc(x.src)}" aria-describedby="lg-o-${i}">Guardar</button><button class="btn small ghost" type="button" data-lg="noold" data-key="${esc(x.src)}" data-k="on:${esc(x.src)}" aria-describedby="lg-o-${i}">No la vendí</button></form></li>`).join('')}</ul>
    <p class="lg-more">${l.length > 3 ? `<button class="link" type="button" data-lg="old" data-k="old">${lui.old ? 'Ver menos' : `Ver las ${num(l.length)}`}</button>` : ''}<button class="link" type="button" data-lg="nomore" data-k="nomore">No preguntar más por ventas de antes</button></p></section>`;
}
function cardsHtml() {
  const l = trades(), off = reader?.lang && !core.LOG_LANGS.includes(reader.lang);
  return `${l.map(tradeHtml).join('')}${off ? `<p class="iv-hint">${icon('info')} <span>Los intercambios solo se detectan solos con el juego en inglés. En otro idioma, anótalos aquí.</span></p>` : ''}${oldHtml(oldOnes())}`;
}
function reportHtml() {
  const r = lui.report; if (!r) return '';
  return `<div class="lg-report" role="status">${icon(r.err ? 'warn' : 'info')}<div>${r.err ? `<b>${esc(r.err)}</b>` : `<b>${r.added ? count(r.added, 'Se agregó 1 movimiento.', 'movimientos agregados.') : 'No había nada nuevo en ese archivo.'}</b>${r.same ? ` <span>${count(r.same, '1 ya estaba y no se repitió.', 'ya estaban y no se repitieron.')}</span>` : ''}${r.added ? ' <span>Tu inventario no cambió.</span>' : ''}
      ${r.bad.length ? `<p>${count(r.bad.length, '1 renglón no se pudo leer:', 'renglones no se pudieron leer:')}</p><ul>${r.bad.slice(0, 6).map(b => `<li><span>${`Renglón ${num(b.line)}`}</span>: <span>${esc(b.why)}</span></li>`).join('')}</ul>` : ''}`}</div><button class="btn small ghost" type="button" data-lg="noreport" data-k="noreport">Entendido</button></div>`;
}
const fileBtns = () => `<span class="lg-acts"><button class="btn small ghost" type="button" data-lg="export" data-k="export"${list().length ? '' : ' disabled'}>${icon('upload')}<span>Exportar CSV</span></button><button class="btn small ghost" type="button" data-lg="import" data-k="import">${icon('download')}<span>Importar CSV</span></button></span>`;
const barHtml = () => `<div class="lg-ph"><h2 id="lg-hl">${icon('note')}<span>Movimientos</span></h2>${fileBtns()}</div>
  <div class="iv-bar"><label class="iv-in">${icon('search')}<input type="search" id="lg-q" data-k="q" placeholder="Buscar objeto, persona o nota…" aria-label="Buscar en tus movimientos" autocomplete="off" spellcheck="false"></label>
    <label class="iv-f"><span>Mostrar</span><select id="lg-k" data-k="k">${[['all', 'Todo'], ['sell', 'Ventas'], ['buy', 'Compras'], ['ducats', 'Piezas por ducados'], ['spend', 'Gasto de ducados']].map(([k, x]) => `<option value="${k}"${lui.k === k ? ' selected' : ''}>${x}</option>`).join('')}</select></label></div>`;

const shownMoves = () => core.filter(list(), { q: lui.q, k: lui.k, ...(lui.pick ? { from: lui.pick.from, to: lui.pick.to } : rangeOf()) });
function amountHtml(m) {
  const plat = m.pl != null, v = plat ? m.pl : m.duc, s = m.k === 'sell' || m.k === 'ducats' ? '+' : '−';
  return `<div class="lg-n"><b>${s}${num(v)} <span>${plat ? 'pl' : v === 1 ? 'ducado' : 'ducados'}</span></b>${m.q > 1 ? `<small>${plat ? `${num(Math.round(v / m.q * 10) / 10)} pl cada uno` : `${num(Math.round(v / m.q * 10) / 10)} cada una`}</small>` : ''}</div>`;
}
function moveHtml(m) {
  return `<li class="lg-row" data-id="${esc(m.id)}">${thumb(m)}<div class="lg-m"><p>${nameHtml(m, 'lg-m-' + esc(m.id))}${m.q > 1 ? ` <span data-no-tr>×${num(m.q)}</span>` : ''}</p>
      <small><span class="lg-kind" data-kd="${m.k}">${icon(KIND[m.k][0])}<span>${KIND[m.k][1]}</span></span> · ${raw(new Date(m.t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }))}${m.who ? ` · <span>con</span> ${raw(m.who)}` : ''}</small>${m.note ? `<small class="lg-note" data-no-tr>${esc(m.note)}</small>` : ''}</div>
    ${amountHtml(m)}<span class="lg-btns"><button class="btn small ghost" type="button" data-lg="edit" data-id="${esc(m.id)}" data-k="e:${esc(m.id)}" aria-label="Corregir" title="Corregir" aria-describedby="lg-m-${esc(m.id)}">${icon('edit')}</button><button class="btn small ghost" type="button" data-lg="del" data-id="${esc(m.id)}" data-k="d:${esc(m.id)}" aria-label="Borrar" title="Borrar" aria-describedby="lg-m-${esc(m.id)}">${icon('trash')}</button></span></li>`;
}
const dayName = k => (k === core.periodOf(Date.now()).key ? 'Hoy' : k === core.periodOf(core.periodOf(Date.now()).from - 1).key ? 'Ayer' : null);
function listHtml() {
  const l = shownMoves(), see = l.slice(0, lui.n), days = [], this_ = new Date().getFullYear();
  for (const m of see) { const { key, from } = core.periodOf(m.t); if (days.at(-1)?.key !== key) days.push({ key, from, l: [] }); days.at(-1).l.push(m); }
  const pick = lui.pick ? `<p class="lg-pick">${icon('filter')}<span>Solo ves esto:</span> <b>${esc(cap(periodName(lui.pick, lui.pick.by)))}</b><button class="btn small ghost" type="button" data-lg="nopick" data-k="nopick">${icon('close')}<span>Quitar</span></button></p>` : '';
  if (!l.length) return `${pick}<div class="lg-none"><p>${lui.q || lui.k !== 'all' || lui.pick ? 'Ningún movimiento coincide.' : lui.range === 'week' ? 'Esta semana no has anotado nada.' : 'Este mes no has anotado nada.'}</p><button class="btn small ghost" type="button" data-lg="clear" data-k="clear">Ver todos</button></div>`;
  return `${pick}<p class="iv-vh" role="status">${count(l.length, '1 movimiento', 'movimientos')}</p>${days.map(d => `<h3 class="lg-day">${dayName(d.key) || raw(cap(day(d.from, { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(d.from).getFullYear() !== this_ && { year: 'numeric' }) })))}</h3><ul class="lg-list">${d.l.map(moveHtml).join('')}</ul>`).join('')}
    ${l.length > lui.n ? `<button class="btn ghost iv-more" type="button" data-lg="more" data-k="more">${`Ver más · quedan ${num(l.length - lui.n)}`}</button>` : ''}`;
}
const blankHtml = () => `${emptyState({ title: 'Aún no anotas ninguna venta', text: 'Anota lo que vendes y compras, y aquí verás cuánto platino has ganado y qué te ha dejado más.' })}
  <p class="lg-start"><button class="btn" type="button" data-ledger="sell" data-k="first">${icon('plus')}<span>Anotar mi primera venta</span></button><button class="btn ghost" type="button" data-ledger="buy" data-k="new:buy">Anotar compra</button><button class="btn ghost" type="button" data-lg="import" data-k="import">${icon('download')}<span>Importar CSV</span></button></p>
  <ul class="iv-lines lg-tips"><li>En Precios, toca «Ya lo vendí» junto a lo que tienes en tu lista de venta.</li><li>También puedes anotar desde la ficha de cualquier cosa de Market.</li><li>Todo se guarda solo en esta PC.</li></ul>`;

/* ---------- dibujar ---------- */
/** Cambia una parte solo si cambió, sin perder el foco ni lo que escribes. */
function set(id, html) {
  const el = root.querySelector('#' + id); if (!el || el._h === html) return;
  const on = el.contains(document.activeElement) ? document.activeElement : null, k = on?.dataset.k, half = [...el.querySelectorAll('input[type="text"][data-k]')].filter(x => x.value !== x.defaultValue).map(x => [x.dataset.k, x.value]);
  const at = x => el.querySelector(`[data-k="${CSS.escape(x)}"]`);
  el._h = html; el.innerHTML = html;
  for (const [x, v] of half) { const to = at(x); if (to) to.value = v; }
  if (k) at(k)?.focus({ preventScroll: true });
}
let rows = [];   // los periodos de la gráfica
export function renderLedger(el) {
  if (el) root = el; if (!root) return;
  if (!root.querySelector('#lg-b')) root.innerHTML = `<div class="iv lg"><div id="lg-report"></div><div id="lg-cards"></div><div id="lg-blank"></div><div id="lg-b"><div id="lg-head"></div><div id="lg-stats"></div><div class="lg-two"><section class="af-panel" id="lg-chart" aria-labelledby="lg-hc"></section><section class="af-panel" id="lg-top" aria-labelledby="lg-ht"></section></div><section class="af-panel" aria-labelledby="lg-hl"><div id="lg-bar"></div><div id="lg-list"></div></section></div><input type="file" id="lg-file" accept=".csv,text/csv,text/plain" hidden></div>`;
  const all = list(), none = !all.length, o = rangeOf();
  set('lg-report', reportHtml()); set('lg-cards', cardsHtml()); set('lg-blank', none ? blankHtml() : '');
  root.querySelector('#lg-b').hidden = none;
  if (none) { set('lg-list', ''); return names(); }
  rows = [...pickView(all)].reverse();
  set('lg-head', headHtml()); set('lg-stats', statsHtml(core.totals(all, o))); set('lg-chart', chartHtml(rows)); set('lg-top', topHtml(core.filter(all, o))); set('lg-bar', barHtml());
  for (const k of ['q', 'k']) { const x = root.querySelector('#lg-' + k); if (x.value !== lui[k]) x.value = lui[k]; }
  set('lg-list', listHtml()); names();
}
let asked = false;
/** Con la lista del sitio, los nombres salen en tu idioma y con su imagen. Sin internet se queda lo guardado. */
function names() { if (asked) return; asked = true; tradeReady().then(() => { if (root && !root.hidden) renderLedger(); }, () => { asked = false; }); }
/** Vuelve a dibujar lo que se ve. Si el botón que tocaste desapareció, el foco no se pierde. */
function again(next) {
  hooks.redraw();
  const on = document.activeElement; if (on && on !== document.body && !on.closest('[hidden], dialog:not([open])')) return;
  (next && $(`[data-k="${CSS.escape(next)}"]`) || $('#mk-tabs [aria-selected="true"]'))?.focus({ preventScroll: true });
}

/* ---------- el formulario ---------- */
let f = null, dlg = null, seq = 0, sugT;
const REL = /^([a-z]+)_([a-z0-9]+)_relic$/, REF = ['', 'exceptional', 'flawless', 'radiant'];
/** «1,200» → 1200; null si no es un entero. */
export const intOf = s => { s = String(s ?? '').trim(); return /^(\d+|\d{1,3}(?:[,.\s]\d{3})+)$/.test(s) ? Number(s.replace(/\D/g, '')) : null; };
const localIso = t0 => { const d = new Date(t0 - new Date(t0).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
const plat = () => f.k === 'sell' || f.k === 'buy';

/** Lo que tu inventario sabe de esa ref: { u } de una pieza, mod o arcano, { parts } de un set, { relic } de una reliquia. Sin ref (no hay lista del sitio), se busca name, su nombre en inglés. */
async function link(ref, name = '') {
  const all = await allRows(), v = parseRef(ref), rel = REL.exec(v.slug), same = r => r.ref && r.ref.split('@')[0] === v.slug;
  if (rel) { const r = all.find(x => x.k === 'relic' && x.n.toLowerCase() === `${rel[1]} ${rel[2]}`); return r ? { relic: r.n } : {}; }
  const low = name.toLowerCase(), r = all.find(x => (x.k === 'part' || x.k === 'mod') && (ref ? same(x) : low && String(x.en || x.n).toLowerCase() === low));
  const of = l => l.flatMap(x => (x.of || []).map(o => ({ i: o.i.u, n: o.i.n, u: x.u, q: o.q })));   // en qué fichas puede estar marcada
  if (r) return { u: r.u, mod: r.k === 'mod', of: of([r]) };
  if (!itemOf(ref)?.g.includes('set')) return {};
  const i = all.flatMap(x => x.of || []).map(o => o.i).find(i => slugSync(i.u, i.en || i.n) === v.slug), rows = i ? all.filter(x => x.k === 'part' && x.of.some(o => o.i === i)) : [], parts = rows.map(x => [x.u, x.of.find(o => o.i === i).q]);
  return parts.length ? { parts, of: of(rows) } : {};
}
/** Lo que se sumaría al inventario al comprar. null: no se sabe a qué caja va. */
function buyInv() {
  const q = intOf(f.q) || 1, v = parseRef(f.ref, itemOf(f.ref)), l = f.link || {};
  if (l.relic) return [['relics', `${l.relic}@${Math.max(0, REF.indexOf(v.sub || ''))}`, q]];
  if (l.parts) return l.parts.map(([u, n]) => ['stock', u, n * q]);
  return l.u ? [l.mod ? ['mods', modKey(l.u, v.rank), q] : ['stock', l.u, q]] : null;
}
/** El movimiento tal como va en el formulario. */
const draft = () => ({ id: f.id, k: f.k, q: intOf(f.q), n: f.n, slug: f.ref || '', img: f.img || '', u: f.link?.u || '', parts: f.link?.parts || null, rank: f.ref ? parseRef(f.ref, itemOf(f.ref)).rank : f.rank,
  [plat() ? 'pl' : 'duc']: intOf(f.amt), who: f.who, note: f.note, ...(f.t != null && { t: f.t }) });

/** Precios que sirven de guía, cada uno con de dónde sale: [{ v: por unidad, why }]. */
function hints() {
  const it = f.ref && itemOf(f.ref);
  if (!plat()) return f.k === 'ducats' && it?.d ? [{ v: it.d, why: 'Lo que da cada una' }] : [];
  const p = f.ref && lastQuote(f.ref), mine = f.ref && list().find(m => m.k === f.k && m.slug === f.ref && m.id !== f.id), out = [];
  if (p?.sell != null) out.push({ v: p.sell, why: 'Venta más baja', t: p.t });
  if (p?.buy != null) out.push({ v: p.buy, why: 'Mejor compra', t: p.t });
  if (mine) out.push({ v: mine.pl / mine.q, why: f.k === 'sell' ? 'Tu última venta' : 'Tu última compra', t: mine.t });
  return out;
}
const total = v => Math.max(1, Math.round(v * (intOf(f.q) || 1)));
/** Mientras no escribas el precio, se propone el primero de la lista; si tocaste uno (f.unit), sigue a la cantidad. */
function suggest() {
  if (f.unit != null) { f.amt = String(total(f.unit)); return; }
  if (f.touched || f.edit) return;
  const h = hints()[0]; f.amt = h ? String(total(h.v)) : '';
}

/** Lo que está marcado en la ficha de un objeto (casi siempre, apartado para una meta): se vende de ahí solo si la casilla lo dice. */
const namesOf = marks => [...new Set(marks.map(x => x.n))].join(', ');
const markHtml = marks => `<label class="iv-ch"><input type="checkbox" id="lg-mark" data-k="mark"${f.mark ? ' checked' : ''}><span><span>Desmarcarlo en la ficha de</span> ${raw(namesOf(marks))}</span></label>
  <p class="iv-hint">${marks.some(x => store.status(x.i) === 'want') ? 'Está apartado para esa meta: si lo vendiste, te vuelve a faltar.' : 'Ahí lo tienes marcado como conseguido.'}</p>`;
function invHtml() {
  if (f.edit || !f.n) return '';
  const q = intOf(f.q); if (!q) return '';
  const box = (on, text) => `<label class="iv-ch"><input type="checkbox" id="lg-inv" data-k="inv"${on ? ' checked' : ''}><span>${text}</span></label>`;
  if (f.k === 'buy') return f.ref && buyInv() ? box(f.add, 'Sumarlo a mi inventario') : '';
  if (f.k === 'spend') return '';
  if (f.gone && f.k === 'sell') return `<label class="iv-ch"><input type="checkbox" id="lg-gone" data-k="gone"${f.drop ? ' checked' : ''}><span>${f.gone.text}</span></label>`;
  const F = core.toFree(store.data, draft(), f.link?.of), p = core.planInv(store.data, draft()), by = {}, miss = F.marks.length ? F.plan.miss : p.miss;
  for (const [b, , n] of p.inv) by[b] = (by[b] || 0) - n;
  if (f.link?.parts && by.stock) by.stock = q - p.miss - (by.spare || 0);   // de un set se cuentan sets, no piezas
  if (!p.inv.length && !F.marks.length) return `<p class="iv-hint">${icon('info')} <span>No está en tu inventario ni en tu lista de venta: solo se anota.</span></p>`;
  const from = { spare: ['Sale 1 de tu lista de venta.', x => `Salen ${x} de tu lista de venta.`], stock: f.link?.parts ? ['Las piezas de 1 set salen de tus sueltas.', x => `Las piezas de ${x} sets salen de tus sueltas.`] : ['Sale 1 de tus piezas sueltas.', x => `Salen ${x} de tus piezas sueltas.`], mods: ['Sale 1 de tus mods y arcanos.', x => `Salen ${x} de tus mods y arcanos.`], relics: ['Sale 1 de tus reliquias.', x => `Salen ${x} de tus reliquias.`] };
  return `${box(f.inv, 'Descontarlo de mi inventario')}${f.inv ? `${p.inv.length || miss ? `<p class="iv-hint">${Object.entries(by).map(([b, n]) => `<span>${n === 1 ? from[b][0] : from[b][1](num(n))}</span>`).join(' ')}${miss ? ` <span>${miss === 1 ? '1 no estaba anotado.' : `${num(miss)} no estaban anotados.`}</span>` : ''}</p>` : ''}${F.marks.length ? markHtml(F.marks) : ''}` : ''}`;
}
function liveHtml() {
  const q = intOf(f.q), a = intOf(f.amt), h = hints();
  const each = q > 1 && a ? `<span class="lg-each">${plat() ? `${num(Math.round(a / q * 10) / 10)} pl cada uno` : `${num(Math.round(a / q * 10) / 10)} ducados cada una`}</span>` : '';
  const chips = h.map((x, k) => `<button class="chip" type="button" data-lgsug="${k}" data-k="sug:${k}"><b>${num(total(x.v))}</b> <span>${x.why}</span>${x.t ? ` <small>${ago(x.t)}</small>` : ''}</button>`).join('');
  const say = !f.ref || !plat() ? '' : f.price === 'busy' ? 'Consultando el precio…' : h.length ? 'Es una guía: escribe lo que de verdad te pagaron o pagaste.' : f.price === 'fail' ? 'No se pudo consultar el precio ahora. Escríbelo tú.' : 'Ahora nadie lo vende ni lo compra. Escríbelo tú.';
  return `${each}${chips ? `<div class="chips" role="group" aria-label="Precio sugerido">${chips}</div>` : ''}${say ? `<p class="iv-hint">${say}</p>` : ''}`;
}
/** Buscar el objeto: tu lista de venta primero, y cualquier cosa que se comercie. */
function resultsHtml() {
  const q = f.find.trim(), sale = (store.data.spare || []).map(s => s.slug), found = q && itemById().size ? search(q) : [];
  const l = q ? found.slice(0, 8) : f.k === 'sell' || f.k === 'ducats' ? sale.slice(0, 8) : [], spare = new Map((store.data.spare || []).map(s => [s.slug, s]));
  const li = ref => { const s = spare.get(ref), p = pack(ref) || s, m = { slug: ref, n: p.n, img: p.img }; return `<li><button type="button" data-lgpick="${esc(ref)}" data-k="pick:${esc(ref)}">${thumb(m)}<span>${nameHtml(m)}${s ? `<small>${`En tu lista de venta: ${num(s.q)}`}</small>` : ''}</span></button></li>`; };
  return `${!q && l.length ? '<p class="iv-hint">De tu lista de venta:</p>' : ''}${l.length ? `<ul>${l.map(li).join('')}</ul>` : ''}${q && !l.length ? '<p class="iv-hint">No encontré nada que se comercie con ese nombre.</p>' : ''}${q ? `<button class="btn small ghost" type="button" data-lg="asis" data-k="asis">${icon('plus')}<span>Usar este nombre:</span> ${raw(q.slice(0, 60))}</button>` : ''}`;
}
function objectHtml() {
  if (!f.n) return `<div class="lg-find"><label class="iv-f"><span>¿Qué fue?</span><span class="iv-in">${icon('search')}<input type="search" id="lg-find" data-k="find" value="${esc(f.find)}" placeholder="Busca una pieza, set, mod, reliquia…" autocomplete="off" spellcheck="false"></span></label><div id="lg-res">${resultsHtml()}</div></div>`;
  const it = f.ref && itemOf(f.ref), v = parseRef(f.ref, it), sel = (id, name, l, on) => `<label class="iv-f"><span>${name}</span><select id="${id}" data-k="${id}">${l.map(([k, x]) => `<option value="${esc(k)}"${String(k) === String(on) ? ' selected' : ''}>${x}</option>`).join('')}</select></label>`;
  return `<div class="lg-obj">${thumb({ slug: f.ref, img: f.img }, 'big')}<p>${nameHtml({ slug: f.ref, n: f.n, rank: f.rank })}</p><button class="btn small ghost" type="button" data-lg="other" data-k="other">Cambiar objeto</button></div>
    ${it && (it.m || it.st?.length > 1) ? `<div class="lg-vars">${it.m ? sel('lg-rank', 'Rango', Array.from({ length: it.m + 1 }, (_, k) => [k, k === it.m ? `Máximo (${k})` : `Rango ${k}`]), v.rank ?? 0) : ''}${it.st?.length > 1 ? sel('lg-sub', 'Tipo', it.st.map(s => [s, esc(subLabel(s))]), v.sub) : ''}</div>` : ''}`;
}
function formHtml() {
  const go = f.edit ? 'Guardar cambios' : { sell: 'Guardar venta', buy: 'Guardar compra', ducats: 'Guardar cambio', spend: 'Guardar gasto' }[f.k];
  return `<header><h2 id="lg-dt">${f.edit ? 'Corregir movimiento' : 'Anotar en tu historial'}</h2><button class="drawer-close" type="button" data-lg="close" aria-label="Cerrar">${icon('close')}</button></header>
    <form class="iv lg-form" id="lg-form" novalidate>
      <fieldset class="lg-seg"><legend class="iv-vh">Qué fue</legend>${core.KINDS.map(k => `<label class="chip"><input type="radio" name="k" value="${k}" data-k="kd:${k}"${f.k === k ? ' checked' : ''}>${icon(KIND[k][0])}<span>${KIND[k][2]}</span></label>`).join('')}</fieldset>
      ${objectHtml()}
      <div class="lg-nums"><div class="iv-f"><span id="lg-ql">Cantidad</span><span class="iv-step" role="group" aria-labelledby="lg-ql"><button type="button" data-lgstep="-1" data-k="q-" aria-label="Uno menos">${icon('minus')}</button><input type="text" inputmode="numeric" autocomplete="off" maxlength="6" id="lg-qty" data-k="qty" value="${esc(f.q)}" aria-labelledby="lg-ql"><button type="button" data-lgstep="1" data-k="q+" aria-label="Uno más">${icon('plus')}</button></span></div>
        <label class="iv-f lg-total"><span>${plat() ? 'Platino en total' : 'Ducados en total'}</span><input type="text" inputmode="numeric" autocomplete="off" maxlength="11" id="lg-amt" data-k="amt" value="${esc(f.amt)}"></label></div>
      <div id="lg-live">${liveHtml()}</div>
      <div id="lg-invb">${invHtml()}</div>
      <details class="lg-fold"${f.more ? ' open' : ''}><summary>Fecha, persona y nota</summary><div class="lg-more-f"><label class="iv-f"><span>Cuándo</span><input type="datetime-local" id="lg-t" data-k="t" max="${localIso(Date.now())}" value="${f.t != null ? localIso(f.t) : ''}"></label><label class="iv-f"><span>Con quién</span><input type="text" id="lg-who" data-k="who" maxlength="40" autocomplete="off" spellcheck="false" value="${esc(f.who)}"></label><label class="iv-f wide"><span>Nota</span><input type="text" id="lg-notef" data-k="notef" maxlength="300" autocomplete="off" value="${esc(f.note)}"></label></div>${f.edit ? '' : '<p class="iv-hint">Sin fecha, se guarda con la hora de ahora.</p>'}</details>
      <p class="lg-err" id="lg-err" role="alert"></p>
      <footer><button class="btn ghost" type="button" data-lg="close">Cancelar</button><button class="btn" type="submit" data-k="go">${icon('check')}<span>${go}</span></button></footer></form>`;
}
function draw() {
  const on = dlg.contains(document.activeElement) ? document.activeElement.dataset.k : null, d = dlg.querySelector('.lg-fold'); if (d) f.more = d.open;
  dlg.innerHTML = formHtml();
  if (on) dlg.querySelector(`[data-k="${CSS.escape(on)}"]`)?.focus({ preventScroll: true });
}
/** Lo que cambia mientras escribes, sin tocar los campos. */
function live() { const a = dlg.querySelector('#lg-amt'); if (a && a.value !== f.amt) a.value = f.amt; put('#lg-live', liveHtml()); put('#lg-invb', invHtml()); say(''); }
function put(s, html) { const el = dlg.querySelector(s); if (!el || el._h === html) return; const k = el.contains(document.activeElement) ? document.activeElement.dataset.k : null; el._h = html; el.innerHTML = html; if (k) el.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
const say = text => { const e = dlg.querySelector('#lg-err'); if (e && e.textContent !== text) e.textContent = text; };
const focusOn = s => { const el = dlg.querySelector(s); el?.focus(); if (el?.type === 'text') el.select(); };

/** Pone el objeto y busca su precio, si no se vio hace poco. */
async function choose(ref, { n, img } = {}) {
  const my = ++seq, mine = () => f && my === seq && dlg.open, seen = lastQuote(ref);
  const name = p => Object.assign(f, { n: p ? labelOf({ slug: ref, n: p.n }, true).n : n || ref.split('@')[0].replace(/_/g, ' '), img: p?.img || img || null }), p = pack(ref);
  Object.assign(f, { ref, link: null, unit: null, price: plat() && !(seen && Math.abs(Date.now() - seen.t) < 6e5) ? 'busy' : null });
  name(p); suggest(); draw();
  let bad = false;
  try { await tradeReady(); } catch { bad = true; }
  if (!mine()) return;
  if (!p && pack(ref)) { name(pack(ref)); suggest(); draw(); }
  link(ref).then(l => { if (mine()) { f.link = l; put('#lg-invb', invHtml()); } }, () => { /* sin eso solo se descuenta de la lista de venta */ });
  if (f.price !== 'busy') return;
  try { await priceOf(ref, false, mine, true, { log: false }); } catch { bad = true; }
  if (!mine()) return;
  const a = dlg.querySelector('#lg-amt'), here = document.activeElement === a && !f.touched;
  f.price = bad ? 'fail' : null; suggest(); live();
  if (here) a.select();  // no la habías tocado: queda elegida para escribir encima
}
function show(first) { if (!dlg.open) dlg.showModal(); focusOn(first); }
/** Abre el formulario. Con ref, solo falta revisar el precio y guardar. */
export function openMove({ k = 'sell', ref = '', n = '', img = null, gone = null } = {}) {
  ready(); const s = (store.data.spare || []).find(x => x.slug === ref);
  f = { id: core.newId(), edit: false, k, ref: '', n, img, gone, drop: true, mark: true, link: null, rank: null, q: '1', amt: '', touched: false, unit: null, t: null, who: '', note: '', inv: true, add: false, more: false, find: '', price: null };
  f.start = written(); draw(); show(n ? '#lg-amt' : '#lg-find'); if (n) return;
  if (ref) { choose(ref, s ? { n: label(s).n, img: s.img } : {}); f.start = written(); return focusOn('#lg-amt'); }
  const my = ++seq; tradeReady().then(() => { if (f && my === seq && !f.n) put('#lg-res', resultsHtml()); }, () => { /* sin la lista se puede escribir el nombre */ });
}
function openEdit(id) {
  const m = list().find(x => x.id === id); if (!m) return;
  ready(); seq++;
  f = { id, edit: true, k: m.k, ref: m.slug || '', n: m.slug ? label(m).n : m.n, img: m.img || null, link: { u: m.u, parts: m.parts }, rank: m.rank ?? null, q: String(m.q), amt: String(m.pl ?? m.duc), touched: true, unit: null, t: m.t, t0: m.t, who: m.who || '', note: m.note || '', inv: true, add: false, more: true, find: '', price: null, was: m };
  f.start = written(); draw(); show('#lg-amt');
}
/** La ventanita se crea la primera vez que hace falta. */
function ready() {
  if (dlg?.isConnected) { dlg.innerHTML = ''; return; }
  dlg = document.createElement('dialog'); dlg.className = 'reward lg-dlg'; dlg.id = 'lg-dlg'; dlg.setAttribute('aria-labelledby', 'lg-dt');
  document.body.append(dlg);
  dlg.addEventListener('close', () => { if (dlg.open) return; f = null; seq++; clearTimeout(sugT); });
  dlg.addEventListener('submit', e => { e.preventDefault(); saveForm(); });
  dlg.addEventListener('input', onInput); dlg.addEventListener('change', onChange); dlg.addEventListener('click', onDialog);
  dlg.addEventListener('keydown', e => {
    if (!f) return;
    if (e.key === 'Enter' && e.target.id === 'lg-find') { e.preventDefault(); clearTimeout(sugT); put('#lg-res', resultsHtml()); dlg.querySelector('#lg-res button')?.click(); }
    const s = e.target.id === 'lg-qty' && { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (s) { e.preventDefault(); step(s); }
  });
}
function step(d) { f.q = String(Math.min(99999, Math.max(1, (intOf(f.q) || 0) + d))); dlg.querySelector('#lg-qty').value = f.q; suggest(); live(); }
function onInput(e) {
  if (!f) return; const x = e.target;
  if (x.id === 'lg-find') { f.find = x.value; clearTimeout(sugT); sugT = setTimeout(() => { if (f) put('#lg-res', resultsHtml()); }, 120); }
  if (x.id === 'lg-qty') { f.q = x.value; suggest(); live(); }
  if (x.id === 'lg-amt') { f.amt = x.value; f.unit = null; f.touched = x.value.trim() !== ''; live(); }
  if (x.id === 'lg-who') f.who = x.value;
  if (x.id === 'lg-notef') f.note = x.value;
  if (x.id === 'lg-t') f.t = !x.value ? f.t0 ?? null : f.t0 != null && localIso(f.t0) === x.value ? f.t0 : new Date(x.value).getTime();   // sin tocarla, conserva los segundos
}
function onChange(e) {
  if (!f) return; const x = e.target;
  if (x.name === 'k') {
    const was = plat(); f.k = x.value; if (was !== plat()) { f.touched = false; f.unit = null; f.amt = ''; } suggest(); draw();
    if (f.ref && plat() && !f.edit && !lastQuote(f.ref)) choose(f.ref, { n: f.n, img: f.img });
  }
  if (x.id === 'lg-inv') { if (f.k === 'buy') f.add = x.checked; else f.inv = x.checked; put('#lg-invb', invHtml()); }
  if (x.id === 'lg-mark') f.mark = x.checked;
  if (x.id === 'lg-gone') f.drop = x.checked;
  if (x.id === 'lg-rank' || x.id === 'lg-sub') {
    const it = itemOf(f.ref), v = parseRef(f.ref, it), b = baseOf(it);
    f.rank = null;
    choose(refOf(it, it.m ? (x.id === 'lg-rank' ? Number(x.value) : v.rank) : b.rank, x.id === 'lg-sub' ? x.value : v.sub));
  }
}
/** Lo que llevas escrito, para no perderlo con un clic fuera. */
const written = () => JSON.stringify([f.k, f.ref || f.n, f.find.trim(), f.q, f.touched ? f.amt : '', f.unit, f.t, f.who, f.note, f.inv, f.add, f.mark, f.drop]);
function onDialog(e) {
  if (e.target === dlg) {   // en el fondo o en el margen de la ventanita: solo el fondo la cierra, y nunca con algo escrito
    const r = dlg.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
    return f && written() !== f.start ? say('Sigue abierta para que no pierdas lo que escribiste. Para salir sin guardar, toca Cancelar.') : dlg.close();
  }
  const b = e.target.closest('button'); if (!b || !f) return; const d = b.dataset;
  if (d.lg === 'close') return dlg.close();
  if (d.lgstep) return step(+d.lgstep);
  if (d.lgsug) { const h = hints()[+d.lgsug]; if (h) { f.unit = h.v; f.touched = true; suggest(); live(); } return; }
  if (d.lgpick) { const s = (store.data.spare || []).find(x => x.slug === d.lgpick); choose(d.lgpick, s || {}); return focusOn('#lg-amt'); }
  if (d.lg === 'asis') { seq++; Object.assign(f, { ref: '', n: f.find.trim().slice(0, 120), img: null, link: null, rank: null, price: null, unit: null }); suggest(); draw(); return focusOn('#lg-amt'); }
  if (d.lg === 'other') { seq++; Object.assign(f, { gone: null, ref: '', n: '', img: null, link: null, rank: null, price: null, unit: null }); suggest(); draw(); return focusOn('#lg-find'); }
}
function saveForm() {
  if (!f) return;
  if (!f.n) { say('Elige qué objeto fue, o escribe su nombre y toca «Usar este nombre».'); return focusOn('#lg-find'); }
  if (!intOf(f.q)) { say('La cantidad va de 1 a 99,999.'); return focusOn('#lg-qty'); }
  if (!intOf(f.amt)) { say(plat() ? 'Escribe cuánto platino fue en total.' : 'Escribe cuántos ducados fueron en total.'); return focusOn('#lg-amt'); }
  const m = draft(), k = f.k; let after = null;
  try {
    if (m.t > Date.now() + 3e5 && m.t !== f.t0) { dlg.querySelector('.lg-fold').open = true; focusOn('#lg-t'); core.fail('future'); }   // 5 minutos de margen, por si el reloj va justo
    if (f.edit) {
      const w = f.was, same = (w.slug || '') === m.slug && (m.slug || w.n === m.n);
      if (same) for (const x of ['u', 'img', 'parts', 'n', 'rank']) delete m[x];   // el mismo objeto conserva lo suyo
      const r = store.editMove(f.id, m);
      dlg.close(); hooks.toast(!r ? 'Ese movimiento ya no está' : missText('Cambios guardados', r.miss));
    } else {
      const add = k === 'buy' ? (f.add && buyInv()) || false : k === 'spend' || f.gone ? false : f.inv;
      const F = add === true ? core.toFree(store.data, m, f.link?.of) : null, marks = F && f.mark ? F.marks : [], gone = k === 'sell' && f.drop ? f.gone : null;
      core.makeMove(m); if (list().length >= core.MAX_MOVES) core.fail('full');   // antes de tocar nada
      const r = store.together(() => {   // todo junto: «Deshacer» lo regresa de una vez
        if (!list().some(x => x.id === m.id)) { for (const x of marks) { store.addQty('stock', x.u, x.q); store.togglePart(x.i, x.u); } gone?.run(); }
        return store.addMove(m, { inv: add });
      });
      after = gone?.after; dlg.close(); lui.n = PAGE;
      hooks.toast(r.dup ? 'Ese movimiento ya estaba anotado' : missText(`${{ sell: 'Venta anotada', buy: 'Compra anotada', ducats: 'Cambio anotado', spend: 'Gasto anotado' }[k]}: ${num(m.pl ?? m.duc)} ${m.pl ? 'pl' : 'ducados'}`, F?.plan.miss));
    }
  } catch (err) { return say(String(err.message || err)); }
  again(); after?.();
}
const missText = (text, n) => (n ? `${text}. ${n === 1 ? '1 no estaba en tu inventario' : `${num(n)} no estaban en tu inventario`}` : text);

/* ---------- archivo ---------- */
function exportCsv() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([core.toCsv(list(), { lang })], { type: 'text/csv;charset=utf-8' }));
  a.download = `${t('alfa-fang-ventas')}-${core.periodOf(Date.now()).key}.csv`;
  a.click(); URL.revokeObjectURL(a.href); hooks.toast('Historial exportado', true);
}
/** El texto de un archivo. Excel a veces lo guarda en la codificación vieja de Windows: también se lee bien. */
export function decode(bytes) { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); } }
async function importFile(file) {
  try {
    if (file.size > 8e6) core.fail('big');
    lui.report = store.importMoves(decode(new Uint8Array(await file.arrayBuffer())));
    Object.assign(lui, { range: 'all', q: '', k: 'all', pick: null, n: PAGE });
  } catch (err) { lui.report = { err: String(err.message || err), added: 0, same: 0, bad: [] }; }
  again();
}

/* ---------- eventos ---------- */
function pickCol(k) {
  const r = rows[k]; if (!r) return;
  lui.pick = lui.pick?.key === r.key && lui.pick.by === lui.by ? null : { by: lui.by, key: r.key, from: r.from, to: r.to }; lui.n = PAGE; renderLedger();
  if (lui.pick) root.querySelector('#lg-bar').scrollIntoView({ block: 'nearest' });
}
const ACT = {
  prices: () => hooks.prices(), export: exportCsv, import: () => root.querySelector('#lg-file').click(),
  edit: d => openEdit(d.id),
  del: d => {
    const l = shownMoves(), k = l.findIndex(m => m.id === d.id), next = l[k + 1] || l[k - 1], m = l[k]; if (!store.removeMove(d.id)) return;
    hooks.toast(m?.inv?.some(x => x[2] < 0) ? 'Movimiento borrado: lo descontado volvió a tu inventario' : 'Movimiento borrado'); again(next && 'd:' + next.id);
  },
  more: () => { const from = lui.n; lui.n += PAGE; renderLedger(); root.querySelectorAll('.lg-row [data-lg="edit"]')[from]?.focus({ preventScroll: true }); },
  nopick: () => { lui.pick = null; again(); }, clear: () => { Object.assign(lui, { q: '', k: 'all', pick: null, range: 'all', n: PAGE }); renderLedger(); root.querySelector('#lg-q').focus({ preventScroll: true }); },
  noreport: () => { lui.report = null; again(); }, old: () => { lui.old = !lui.old; renderLedger(); },
  nomore: () => { store.skipOldSales(); hooks.toast('Listo: ya no se pregunta por esas'); again(); },
  noold: d => { setNo(d.key); hooks.toast('Quitada de la lista'); again(); },
  notrade: d => { setNo(d.key); dropTrade(d.key); hooks.toast('Intercambio descartado'); again(); },
};
const busy = new Set();   // intercambios que se están guardando: un doble clic no los guarda dos veces
/** Confirma un intercambio leído del registro: un movimiento por cada cosa, y lo vendido sale de tu inventario igual que con el formulario. */
async function saveTrade(form) {
  const x = trades().find(y => y.key === form.dataset.trade); if (!x || busy.has(x.key)) return;
  const err = form.querySelector('.lg-err'), props = core.proposals(x, findItem), pls = props.length > 1 ? props.map((_, i) => intOf(form.elements[`pl${i}`].value)) : [x.pl], sum = pls.reduce((a, v) => a + (v || 0), 0);
  if (pls.some(v => !v)) { err.textContent = 'Escribe cuánto fue por cada cosa, de 1 en adelante.'; return form.elements[`pl${pls.findIndex(v => !v)}`].focus(); }
  if (sum !== x.pl) { err.textContent = `Suman ${num(sum)} pl y el intercambio fue de ${num(x.pl)} pl.`; return form.elements.pl0.focus(); }
  try {
    let miss = 0; const still = new Set();
    busy.add(x.key);
    const known = await Promise.all(props.map(p => link(p.slug || '', p.slug ? '' : p.n).catch(() => ({}))));   // de qué piezas o mods sale; sin eso solo se descuenta de la lista de venta
    if (!trades().some(y => y.key === x.key)) return;
    if (list().length + props.length > core.MAX_MOVES) core.fail('full');
    store.together(() => { props.forEach(({ share, doubt, ...p }, i) => {
      const { u, parts, of } = known[i], m = { ...p, ...(u && { u }), ...(parts && { parts }), pl: pls[i] }, marks = x.k === 'sell' ? core.toFree(store.data, m, of).marks : [], r = store.addMove(m, { inv: x.k === 'sell' }).miss;
      if (r && (marks.length || core.isMyRiven(store.data.rivens, p.n))) still.add(marks.length ? namesOf(marks) : ''); else miss += r;   // sí lo tienes, en otra parte: se dice dónde
    }); dropTrade(x.key); });
    const mark = [...still].filter(Boolean).join(', ');
    hooks.toast(`${missText(`${x.k === 'sell' ? 'Venta anotada' : 'Compra anotada'}: ${num(x.pl)} pl`, miss)}${mark ? `. Sigue marcado en la ficha de ${mark}` : ''}${still.has('') ? '. El Riven sigue en Mis Rivens' : ''}`);
  } catch (e) { const el = err.isConnected ? err : [...root.querySelectorAll('[data-trade]')].find(y => y.dataset.trade === x.key)?.querySelector('.lg-err'); if (el) el.textContent = String(e.message || e); return; } finally { busy.delete(x.key); }
  again();
}
function saveOld(form) {
  const x = oldOnes().find(y => y.src === form.dataset.old), input = form.elements.pl, pl = intOf(input.value); if (!x) return;
  input.setAttribute('aria-invalid', !pl);
  if (!pl) { hooks.toast('Escribe cuánto platino fue en total.', true); return input.focus(); }
  try { store.addMove({ ...x, k: 'sell', pl }, { inv: false }); hooks.toast(`Venta anotada: ${num(pl)} pl`); } catch (e) { hooks.toast(String(e.message || e), true); return; }
  input.value = ''; again();
}
export function bindLedger(el, h) {
  root = el; hooks = { ...hooks, ...h }; let timer;
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-ledger]'); if (b) openMove({ k: KIND[b.dataset.ledger] ? b.dataset.ledger : 'sell', ref: b.dataset.ref || '' }); });
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.lgrange) { Object.assign(lui, { range: d.lgrange, pick: null, n: PAGE }); return renderLedger(); }
    if (d.lgby) { Object.assign(lui, { by: d.lgby, chosen: true, pick: null, n: PAGE }); return renderLedger(); }
    if (d.lgunit) { Object.assign(lui, { unit: d.lgunit, own: true }); return renderLedger(); }
    if (d.lgcol) return pickCol(+d.lgcol);
    ACT[d.lg]?.(d);
  });
  el.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.trade) saveTrade(e.target); else if (e.target.dataset.old) saveOld(e.target); });
  el.addEventListener('input', e => { if (e.target.id === 'lg-q') { lui.q = e.target.value; lui.n = PAGE; clearTimeout(timer); timer = setTimeout(() => set('lg-list', listHtml()), 130); } });
  el.addEventListener('change', e => {
    if (e.target.id === 'lg-k') { lui.k = e.target.value; lui.n = PAGE; set('lg-list', listHtml()); }
    if (e.target.id === 'lg-file') { const file = e.target.files[0]; if (file) importFile(file); e.target.value = ''; }
  });
  // La gráfica: al pasar o enfocar una barra, arriba se dicen sus números.
  const read = k => { const box = el.querySelector('#lg-read'); if (box && rows[k]) box.innerHTML = readHtml(rows[k]); }, rest = () => read(+(el.querySelector('.lg-cols [tabindex="0"]')?.dataset.lgcol ?? -1));
  el.addEventListener('pointerover', e => { const c = e.target.closest?.('[data-lgcol]'); if (c) read(+c.dataset.lgcol); });
  el.addEventListener('pointerout', e => { if (e.target.closest?.('.lg-cols') && !e.relatedTarget?.closest?.('.lg-cols')) rest(); });
  el.addEventListener('focusin', e => { const c = e.target.closest?.('[data-lgcol]'); if (!c) return; for (const b of el.querySelectorAll('[data-lgcol]')) b.tabIndex = b === c ? 0 : -1; read(+c.dataset.lgcol); });
  el.addEventListener('keydown', e => {
    const c = e.target.closest?.('[data-lgcol]'); if (!c) return;
    const k = +c.dataset.lgcol, to = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: rows.length - 1 }[e.key]; if (to === undefined) return;
    e.preventDefault(); el.querySelector(`[data-lgcol="${Math.max(0, Math.min(rows.length - 1, to))}"]`)?.focus({ preventScroll: true });
  });
}
