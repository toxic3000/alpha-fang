// Historial de comercio: qué vendiste, compraste y cambiaste por ducados. Sin pantalla ni red (tools/ledger.test.mjs).
//
// UN MOVIMIENTO (store.data.ledger, del más nuevo al más viejo)
//   { id, t, k, n, q, slug?, u?, img?, rank?, pl?, duc?, who?, note?, src?, parts?, inv? }
//     k     'sell' venta · 'buy' compra · 'ducats' cambio de piezas por ducados · 'spend' gasto de ducados (Baro)
//     t     cuándo (ms)      n  nombre como texto       q  cuántas (1 a 99,999)
//     pl    platino EN TOTAL, no por unidad (sell y buy)      duc  ducados EN TOTAL (ducats y spend)
//     slug  la «ref» de Market con su variante («serration@10», ver market-core.js)      u  ruta del juego      rank  rango
//     who   con quién (opcional)      note  nota (opcional)      src  de dónde salió, para no guardarlo dos veces («log:…», «old:…»)
//     parts [[ruta, cuántas por set]] si vendiste un set armado con piezas sueltas
//     inv   [[caja, clave, cambio]] lo que este movimiento YA movió de tu inventario. Es la garantía de que se descuenta una sola vez:
//           al borrarlo se devuelve justo eso y al editarlo se devuelve y se vuelve a descontar. Cajas: 'spare' (clave: ref), 'stock' (ruta),
//           'mods' (modKey de inventory-core.js), 'relics' («Axi L4@3»: nombre y refinamiento de 0 a 3).
//
// GUARDAR (store.js). Todo se deshace con store.undoLast(). Lo que no se puede guardar lanza Error con el texto para la persona.
//   store.addMove(mov, { inv = true })        → { move, miss, dup }   miss: cuántas no estaban en tu inventario (no se descontaron)
//       inv true: venta → primero de tu lista de venta y lo que falte de lo suelto; ducados → al revés. En buy y spend no mueve nada.
//       inv false: solo se anota. inv [[caja, clave, cambio]]: justo eso (p. ej. sumar lo que compraste: [['stock', ruta, 1]]).
//       m.t hasta 24 h por delante se acepta (un archivo o un respaldo de otra zona); el formulario no deja anotar algo que aún no pasa.
//       dup true: ese id o ese src ya estaba; no se guardó ni se descontó otra vez. Pide el id con newId() al ABRIR el formulario: un doble clic no vende dos.
//   store.editMove(id, cambio, { inv })       → { move, miss } o null
//   store.removeMove(id, { inv = true })      → true o false      inv false: no regresa nada al inventario
//   store.importMoves(textoCsv)               → { added, same, bad: [{ line, why }] }      no toca el inventario
//   store.oldSales() · store.skipOldSales()   lo que quizá vendiste antes de tener historial (ver oldSales)
//
// LEER (list = store.data.ledger)
//   filter(list, { q, k, from, to })          → movimientos. q busca en objeto, persona y nota; from incluido, to no
//   totals(list, { from, to })                → { n, sell: {n, q, pl}, buy: {n, q, pl}, net, each, avg, ducIn, ducOut, duc, traded }
//       net: vendido − comprado (NO es el platino que tienes en el juego) · each: promedio por unidad vendida · avg: por venta (null sin ventas)
//       ducIn ganados, ducOut gastados, duc la diferencia · traded: piezas cambiadas por ducados
//   periodOf(t, by) → { key, from, to }       by: 'day' | 'week' | 'month', en TU hora (respeta cambios de horario). La semana empieza en lunes.
//   periods(list, by, { now, count })         → [{ key, from, to, …totals }] del más nuevo al más viejo. count: los últimos count, también los vacíos (gráfica)
//   best(list, n = 5, by = 'pl')              → mejores ventas [{ …mov, each }]     by: 'pl' (total) o 'each' (por unidad)
//   top(list, n = 10)                         → lo vendido que más ha dejado, ya restado lo que gastaste en eso mismo (net) [{ key, slug, n, img, rank, q, pl, spent, net, each, last }]
//   stockValue(spare, quote)                  → { q, pl, fast, noPrice, noBuy, t }  lo que queda por vender. quote: lastQuote de market.js (solo precios ya vistos)
//       pl a la venta más baja · fast a la mejor compra · t: el precio más viejo usado
//   splitPl(total, pesos)                     → [enteros] que suman total. ES UNA ESTIMACIÓN para repartir un intercambio de varias cosas
//
// ARCHIVO
//   toCsv(list, { lang = 'es', sep = ',' })   → texto con BOM. Nada de lo escrito se ejecuta como fórmula en una hoja de cálculo
//   fromCsv(texto, list)                      → { moves, same, bad }    lo ya guardado no se repite ni se pisa
//
// EE.log: PROPONE, NUNCA GUARDA. Solo reconoce el juego EN INGLÉS (LOG_LANGS).
//   const r = createTradeReader(); r.feed(línea) → intercambio o null · r.lang: idioma del juego si ya se vio («en», «es»…)
//     intercambio: { key, t, who, k: 'sell' | 'buy' | 'swap', pl, gave: [cosa], got: [cosa], credits }    cosa: { n, q, rank, sub, doubt }
//     swap: no hubo platino (o de los dos lados): no hay venta que anotar. doubt: el rango es a medias, revísalo
//   proposals(intercambio, find)              → [mov sin id] listos para enseñar y confirmar. find(nombreEnInglés, cosa) → { slug, u, n, img } o null
//     El registro da el platino del intercambio COMPLETO: si fueron varias cosas distintas, pl va en null y share: { total, of }; la persona lo reparte.
//   seen(list, key)                           → ¿ya guardaste ese intercambio?
//   twinOf(list, propuesta)                   → el movimiento que quizá es el mismo y anotaste a mano, o undefined. Es una pista: decide la persona
//   FUENTES (24-dic-2026). El texto del diálogo y «The trade was successful!» como única prueba de que terminó coinciden en cuatro proyectos públicos y en una bifurcación del primero:
//     github.com/Kenya-DK/quantframe-react src-tauri/src/log_parser/types/trade_detection.rs · github.com/Py-xxx/WarStonks src-tauri/src/ee_log.rs (8190a38)
//     github.com/tennoworth/tennoworth rust/tennoworth-desktop/src/services/game_log/eelog.rs (1f39a38) · github.com/WFHelper/WFHelper services/eeLogMonitor.ts
//     github.com/AI-Ocko/quantframe-server crates/qf-helper/src/ee_log.rs (333373d, la bifurcación). Los textos de fallido y cancelado salen solo de Quantframe. Aquí se usan los datos del formato, no su código.
//     El texto sale en el idioma del juego. En español no hay fuente publicada (los demás solo traen inglés; Quantframe, también ruso): no se adivina.
import { parseRef } from './market-core.js';
import { plain } from './finder-core.js';
import { dayKey } from './progress-core.js';

export const KINDS = ['sell', 'buy', 'ducats', 'spend'];
export const MAX_MOVES = 10000;
const BOXES = ['spare', 'stock', 'mods', 'relics'], MOST_Q = 99999, MOST = 1e8, FIRST = Date.UTC(2013, 0, 1), DAY = 864e5;
const WHY = {
  k: 'Elige qué fue: venta, compra, cambio por ducados o gasto de ducados.', n: 'Escribe qué objeto fue.', q: 'La cantidad va de 1 a 99,999.', rank: 'El rango no es válido.',
  pl: 'Escribe cuánto platino fue en total.', duc: 'Escribe cuántos ducados fueron en total.', t: 'Esa fecha no es válida.', future: 'Esa fecha todavía no llega.', most: 'Ese total es demasiado grande: el máximo es 100,000,000.',
  full: 'Tu historial ya tiene 10,000 movimientos. Exporta una copia y borra los más viejos.', csv: 'Ese archivo no es un historial exportado de Alfa Fang.', big: 'Ese archivo es demasiado grande.',
};
/** Estos textos en inglés, para el diccionario (app/i18n/en). */
export const TXT_EN = {
  [WHY.k]: 'Choose what it was: a sale, a purchase, a ducat exchange or ducats spent.', [WHY.n]: 'Enter which item it was.', [WHY.q]: 'The quantity goes from 1 to 99,999.', [WHY.rank]: 'That rank is not valid.',
  [WHY.pl]: 'Enter the total platinum.', [WHY.duc]: 'Enter the total ducats.', [WHY.t]: 'That date is not valid.', [WHY.future]: 'That date has not arrived yet.', [WHY.most]: 'That total is too large: the maximum is 100,000,000.',
  [WHY.full]: 'Your history already has 10,000 entries. Export a copy and delete the oldest ones.', [WHY.csv]: 'That file is not a history exported from Alfa Fang.', [WHY.big]: 'That file is too large.',
  'Historial de comercio: {1} movimientos.': 'Trade history: {1} entries.', 'Historial de comercio: 1 movimiento.': 'Trade history: 1 entry.',
};
export const fail = c => { throw new Error(WHY[c]); };

/* ---------- un movimiento ---------- */
const text = (v, most) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f\u007f\u2028\u2029\ue000-\uf8ff\s]+/g, ' ').trim().slice(0, most).trim() : '');
const int = (v, lo, hi) => { const n = v === '' || v == null || typeof v === 'boolean' ? NaN : Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const none = v => v == null || v === '';
/** La ref con otro rango, sin perder su subtipo. */
const withRank = (slug, rank) => { const v = parseRef(slug), x = [rank || null, v.sub].filter(y => y != null); return v.slug + (x.length ? '@' + x.join('.') : ''); };
let last = 0;
/** Un id nuevo. Empieza con letra para que una hoja de cálculo no lo tome por número. */
export const newId = (now = Date.now(), rnd = Math.random) => 'm' + now.toString(36) + (last = (last + 1) % 1296).toString(36).padStart(2, '0') + Math.floor(rnd() * 46656).toString(36).padStart(3, '0');

/** Revisa y limpia lo que se va a guardar. Lanza Error con lo que falta. now en Infinity: no revisa el futuro. */
export function makeMove(raw, now = Date.now()) {
  const k = raw?.k, plat = k === 'sell' || k === 'buy';
  if (!KINDS.includes(k)) fail('k');
  let slug = text(raw.slug, 160); const n = text(raw.n, 120) || slug.split('@')[0].replace(/_/g, ' ');
  if (!n) fail('n');
  const q = int(raw.q ?? 1, 1, MOST_Q) ?? fail('q'); if (Number(plat ? raw.pl : raw.duc) > MOST) fail('most');
  const amount = int(plat ? raw.pl : raw.duc, 1, MOST) ?? fail(plat ? 'pl' : 'duc');
  const t = none(raw.t) ? (Number.isFinite(now) ? now : NaN) : Number(raw.t);
  if (!(t >= FIRST && t < 864e13)) fail('t');
  if (t > now + DAY) fail('future');
  let rank = none(raw.rank) ? null : int(raw.rank, 0, 99) ?? fail('rank');
  if (slug) { const v = parseRef(slug); if (rank == null) rank = v.rank; else if ((v.rank || 0) !== rank) slug = withRank(slug, rank); }
  const m = { id: typeof raw.id === 'string' && /^[\w-]{1,40}$/.test(raw.id) ? raw.id : newId(), t: Math.round(t), k, n, q, [plat ? 'pl' : 'duc']: amount };
  const u = text(raw.u, 300), img = text(raw.img, 200), who = text(raw.who, 40), note = text(raw.note, 300), src = text(raw.src, 200);
  if (slug) m.slug = slug; if (u) m.u = u; if (img) m.img = img; if (rank != null) m.rank = rank; if (who) m.who = who; if (note) m.note = note; if (src) m.src = src;
  const parts = Array.isArray(raw.parts) ? raw.parts.filter(p => Array.isArray(p) && typeof p[0] === 'string' && int(p[1], 1, 99)).map(p => [p[0], p[1]]) : [];
  if (parts.length) m.parts = parts;
  const inv = cleanInv(raw.inv);
  if (inv.length) m.inv = inv;
  return m;
}
export const cleanInv = l => (Array.isArray(l) ? l.filter(x => Array.isArray(x) && BOXES.includes(x[0]) && typeof x[1] === 'string' && x[1] && int(x[2], -MOST, MOST)).map(x => [x[0], x[1], x[2]]) : []);
export const sorted = l => [...l].sort((a, b) => b.t - a.t || (a.id < b.id ? 1 : -1));

/** Lo guardado, sano (lo usa tidy de data-core.js): { list, lost }. Un movimiento repetido tal cual cuenta una vez; otro distinto con el mismo id se queda con id nuevo. */
export function tidyLedger(raw) {
  const by = new Map(); let lost = 0;
  for (const x of raw) {
    let m; try { m = makeMove(x, Infinity); } catch { lost++; continue; }
    const twin = by.get(m.id);
    if (twin && JSON.stringify(twin) === JSON.stringify(m)) continue;
    if (twin) m.id = newId();
    by.set(m.id, m);
  }
  return { list: sorted(by.values()), lost };
}

/* ---------- lo que sale de tu inventario ---------- */
const REF = ['', 'exceptional', 'flawless', 'radiant'], num = v => (v > 0 ? Math.floor(v) : 0);
/** Cuántas de una reliquia quedan con ese refinamiento. */
const relicLeft = (d, name, ref) => { const r = d.relicRef?.[name] || [0, 0, 0]; return ref ? num(r[ref - 1]) : num(num(d.relics?.[name]) - r[0] - r[1] - r[2]); };
/** De dónde se descuenta: { inv, miss }. Cada unidad sale de un solo lugar. */
export function planInv(d, m) {
  const inv = []; let left = m.q;
  if (m.k !== 'sell' && m.k !== 'ducats') return { inv, miss: 0 };
  const take = (box, key, have) => { const n = Math.min(left, num(have)); if (n) { inv.push([box, key, -n]); left -= n; } };
  const spare = () => { if (m.slug) take('spare', m.slug, d.spare?.find(s => s.slug === m.slug)?.q); };
  const loose = () => {
    const rel = /^([a-z]+)_([a-z0-9]+)_relic(?:@(.+))?$/.exec(m.slug || '');
    if (m.parts?.length) {
      const n = Math.min(left, ...m.parts.map(([u, q]) => Math.floor(num(d.stock?.[u]) / q)));
      if (n) { for (const [u, q] of m.parts) inv.push(['stock', u, -n * q]); left -= n; }
    } else if (rel) {
      const name = Object.keys(d.relics || {}).find(x => x.toLowerCase() === `${rel[1]} ${rel[2]}`), ref = Math.max(0, REF.indexOf(rel[3] || ''));
      if (name) take('relics', `${name}@${ref}`, relicLeft(d, name, ref));
    } else if (m.u) { take('stock', m.u, d.stock?.[m.u]); const key = m.rank ? `${m.u}@${m.rank}` : m.u; take('mods', key, d.mods?.[key]); }
  };
  if (m.k === 'sell') { spare(); loose(); } else { loose(); spare(); }
  return { inv, miss: left };
}
/**
 * Lo vendido que no está suelto ni en venta, pero sí marcado en la ficha de un objeto: { marks, plan }. of: [{ i, n, u, q }] objetos que llevan esas piezas.
 * marks: lo que hay que desmarcar (sus q piezas pasan a sueltas y de ahí se descuentan, así que borrar el movimiento las regresa a sueltas). plan: el descuento que queda.
 */
export function toFree(d, m, of = []) {
  const plan = planInv(d, m), parts = m.parts?.length ? m.parts : m.u ? [[m.u, 1]] : [], none = { marks: [], plan };
  if (!plan.miss || !parts.length) return none;
  const st = x => d.items?.[x.i]?.st || 'none', rank = x => (st(x) === 'none' ? 0 : 1), held = of.filter(x => ['none', 'want'].includes(st(x)) && d.items?.[x.i]?.parts?.[x.u]).sort((a, b) => rank(a) - rank(b));   // primero lo que ninguna meta pide
  const spare = plan.inv.reduce((n, x) => n + (x[0] === 'spare' ? -x[2] : 0), 0), loose = m.q - plan.miss - spare, have = u => num(d.stock?.[u]), sum = u => held.reduce((n, x) => n + (x.u === u ? x.q : 0), 0);
  const w = Math.min(m.q - spare, ...parts.map(([u, q]) => Math.floor((have(u) + sum(u)) / q)));
  if (w <= loose) return none;
  const marks = [], stock = { ...d.stock };
  for (const [u, q] of parts) for (const x of held) if (x.u === u && num(stock[u]) < w * q) { marks.push(x); stock[u] = num(stock[u]) + x.q; }
  return { marks, plan: planInv({ ...d, stock }, m) };
}
export const reverse = inv => (inv || []).map(([b, k, n]) => [b, k, -n]);
/** Al cambiar la cantidad de una compra: lo que sumó crece igual. Si no se puede repartir, queda como estaba. */
export const scale = (inv, from, to) => (inv.every(x => (x[2] * to) % from === 0) ? inv.map(([b, k, n]) => [b, k, n * to / from]) : inv);

/**
 * Lo que quizá vendiste antes de que hubiera historial: [{ slug, n, img, q, t, src }]. Ninguna versión anterior guardaba ventas ni precios; lo único que
 * se sabe es que mandaste cosas de tus fisuras a la lista de venta y ya no están ahí. Es una PROPUESTA: la persona pone el precio, o dice que no.
 * No se cuenta doble: se resta lo que sigue en la lista y lo que ya está en el historial. Se guarda con store.addMove({ …, k: 'sell', pl }, { inv: false }).
 */
export function oldSales(d) {
  const until = Number(d.settings?.ledgerSince) || 0, out = new Map();
  for (const h of d.history || []) {
    if (h.to !== 'spare' || !h.slug || !(h.t <= until)) continue;
    const x = out.get(h.slug) || out.set(h.slug, { slug: h.slug, n: h.n || h.slug, q: 0, t: h.t }).get(h.slug);
    x.q++; x.t = Math.max(x.t, h.t);
  }
  for (const s of d.spare || []) if (out.has(s.slug)) out.get(s.slug).q -= num(s.q);
  const done = new Map();
  for (const m of d.ledger || []) if (out.has(m.slug) && (m.k === 'sell' || m.k === 'ducats')) { out.get(m.slug).q -= m.q; done.set(m.slug, (done.get(m.slug) || 0) + m.q); }
  return [...out.values()].filter(x => x.q > 0).map(x => ({ ...x, src: `old:${x.slug}:${x.t}:${done.get(x.slug) || 0}` }));
}

/* ---------- resúmenes ---------- */
const inside = (m, from, to) => m.t >= from && m.t < to;
export function filter(list, { q = '', k = 'all', from = -Infinity, to = Infinity } = {}) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return list.filter(m => (k === 'all' || m.k === k) && inside(m, from, to) && (!words.length || (h => words.every(w => h.includes(w)))(plain(`${m.n} ${m.slug || ''} ${m.who || ''} ${m.note || ''}`))));
}
const zero = () => ({ n: 0, sell: { n: 0, q: 0, pl: 0 }, buy: { n: 0, q: 0, pl: 0 }, ducIn: 0, ducOut: 0, traded: 0 });
function add(o, m) {
  o.n++;
  if (m.k === 'sell' || m.k === 'buy') { const x = o[m.k]; x.n++; x.q += m.q; x.pl += m.pl; } else if (m.k === 'ducats') { o.ducIn += m.duc; o.traded += m.q; } else o.ducOut += m.duc;
}
const per = (a, b) => (b ? Math.round(a / b * 10) / 10 : null);
const close = o => ({ ...o, net: o.sell.pl - o.buy.pl, each: per(o.sell.pl, o.sell.q), avg: per(o.sell.pl, o.sell.n), duc: o.ducIn - o.ducOut });
export function totals(list, { from = -Infinity, to = Infinity } = {}) { const o = zero(); for (const m of list) if (inside(m, from, to)) add(o, m); return close(o); }

/** El día, la semana (de lunes a domingo) o el mes de una hora. Se arma con el calendario, no sumando 24 horas: así aguanta los días de 23 y 25. */
export function periodOf(t, by = 'day') {
  const d = new Date(t), y = d.getFullYear(), mo = d.getMonth(), at = by === 'month' ? 1 : d.getDate() - (by === 'week' ? (d.getDay() + 6) % 7 : 0);
  const from = new Date(y, mo, at).getTime(), to = (by === 'month' ? new Date(y, mo + 1, 1) : new Date(y, mo, at + (by === 'week' ? 7 : 1))).getTime();
  return { key: by === 'month' ? dayKey(from).slice(0, 7) : dayKey(from), from, to };
}
export function periods(list, by = 'day', { now = Date.now(), count = 0 } = {}) {
  const all = new Map(), at = t => { const p = periodOf(t, by); return all.get(p.key) || all.set(p.key, { ...p, o: zero() }).get(p.key); };
  let p = null, edge = -Infinity;
  if (count) { let t = now; for (let k = 0; k < count; k++) { p = at(t); t = p.from - 1; } edge = p.from; p = null; }
  for (const m of sorted(list)) {
    if (m.t < edge) break;
    if (!p || !inside(m, p.from, p.to)) p = at(m.t);
    add(p.o, m);
  }
  return [...all.values()].sort((a, b) => b.from - a.from).slice(0, count || undefined).map(({ o, ...x }) => ({ ...x, ...close(o) }));
}
export const best = (list, n = 5, by = 'pl') => list.filter(m => m.k === 'sell').map(m => ({ ...m, each: per(m.pl, m.q) })).sort((a, b) => b[by] - a[by] || b.t - a.t).slice(0, n);
export function top(list, n = 10) {
  const by = new Map();
  for (const m of list) {
    if (m.k !== 'sell' && m.k !== 'buy') continue;
    const key = m.slug || `${plain(m.n)}@${m.rank ?? ''}`;
    let x = by.get(key);
    if (!x) by.set(key, x = { key, slug: m.slug || null, n: m.n, img: m.img || null, rank: m.rank ?? null, q: 0, pl: 0, spent: 0, last: 0 });
    if (m.k === 'sell') { x.q += m.q; x.pl += m.pl; } else x.spent += m.pl;
    if (m.t > x.last) { x.last = m.t; x.n = m.n; x.img = m.img || x.img; }
  }
  return [...by.values()].filter(x => x.pl).map(x => ({ ...x, net: x.pl - x.spent, each: per(x.pl, x.q) })).sort((a, b) => b.net - a.net || b.last - a.last).slice(0, n);
}
export function stockValue(spare, quote) {
  const o = { q: 0, pl: 0, fast: 0, noPrice: 0, noBuy: 0, t: null };
  for (const s of spare || []) {
    const p = quote?.(s.slug), q = num(s.q); o.q += q;
    if (p?.sell != null) { o.pl += p.sell * q; if (p.t && (o.t == null || p.t < o.t)) o.t = p.t; } else o.noPrice++;
    if (p?.buy != null) o.fast += p.buy * q; else o.noBuy++;
  }
  o.pl = Math.round(o.pl * 10) / 10; o.fast = Math.round(o.fast * 10) / 10;
  return o;
}
/** Reparte un total entre varias cosas según su precio (los que no se saben pesan el promedio). Al menos 1 para cada una si alcanza. */
export function splitPl(total, weights) {
  const k = weights.length, ok = weights.filter(w => w > 0), mid = ok.length ? ok.reduce((a, w) => a + w, 0) / ok.length : 1;
  const w = weights.map(x => (x > 0 ? x : mid)), sum = w.reduce((a, x) => a + x, 0), floor = total >= k ? 1 : 0, rest = total - floor * k;
  const raw = w.map(x => rest * x / sum), out = raw.map(x => Math.floor(x) + floor);
  let left = total - out.reduce((a, x) => a + x, 0);
  for (const i of raw.map((x, j) => j).sort((a, b) => raw[b] % 1 - raw[a] % 1 || a - b)) if (left > 0) { out[i]++; left--; }
  return out;
}

/* ---------- archivo CSV ---------- */
const COLS = [['id', 'id'], ['fecha', 'date'], ['zona', 'zone'], ['tipo', 'type'], ['objeto', 'item'], ['cantidad', 'quantity'], ['rango', 'rank'], ['platino total', 'total platinum'], ['ducados total', 'total ducats'], ['con', 'with'], ['nota', 'note'], ['ref', 'ref'], ['ruta', 'path']];
const KIND = { sell: ['venta', 'sale'], buy: ['compra', 'purchase'], ducats: ['cambio por ducados', 'ducat exchange'], spend: ['gasto de ducados', 'ducats spent'] };
// Una celda que empieza así la ejecutaría una hoja de cálculo. Lleva un apóstrofo delante, y al importar se quita: ida y vuelta sin perder nada.
const DANGER = /^'*[=+\-@＝＋－＠\t\r]/;
const pad = (n, k = 2) => String(n).padStart(k, '0');
const stamp = t => { const d = new Date(t); return `${dayKey(t)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const zone = t => { const o = -new Date(t).getTimezoneOffset(), a = Math.abs(o); return `UTC${o < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`; };
export function toCsv(list, { lang = 'es', sep = ',' } = {}) {
  const L = lang === 'en' ? 1 : 0, cell = v => { let s = String(v ?? ''); if (typeof v === 'string' && DANGER.test(s)) s = "'" + s; return /["\r\n,;\t]/.test(s) || s.startsWith("'") ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = sorted(list).map(m => [m.id, stamp(m.t), zone(m.t), KIND[m.k][L], m.n, m.q, m.rank, m.pl, m.duc, m.who, m.note, m.slug, m.u]);
  return '\ufeff' + [COLS.map(c => c[L]), ...rows].map(r => r.map(cell).join(sep)).join('\r\n') + '\r\n';
}
/** Filas de un CSV: [{ line, c: [celdas] }]. Acepta coma, punto y coma o tabulador. */
function rowsOf(src) {
  const s = src.replace(/^\ufeff/, ''), head = s.slice(0, (s.search(/[\r\n]/) + 1 || s.length + 1) - 1), sep = [',', ';', '\t'].map(c => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let c = [], v = '', quoted = false, line = 1, from = 1;
  const end = () => { c.push(v); v = ''; if (c.length > 1 || c[0]) out.push({ line: from, c }); c = []; };
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (x === '\n') line++;
    if (quoted) { if (x !== '"') v += x; else if (s[i + 1] === '"') { v += x; i++; } else quoted = false; } else if (x === '"' && !v) quoted = true;
    else if (x === sep) { c.push(v); v = ''; } else if (x === '\n') { end(); from = line; } else if (x !== '\r') v += x;
  }
  if (v || c.length) end();
  return out;
}
const plainNum = v => (/^\d{1,3}([.,\s]\d{3})+$/.test(v) ? v.replace(/\D/g, '') : v);
/** Fecha de una celda. La nuestra trae zona. Una que la hoja reescribió como 24/12/2026 se acepta si no hay duda de cuál es el día. */
function when(v, z) {
  let p = /^(\d{4})-(\d\d?)-(\d\d?)(?:[ T](\d\d?):(\d\d)(?::(\d\d))?)?/.exec(v)?.slice(1).map(x => +(x || 0));
  if (!p) {
    const m = /^(\d\d?)\/(\d\d?)\/(\d{4})(?: (\d\d?):(\d\d)(?::(\d\d))?)?$/.exec(v)?.slice(1).map(x => +(x || 0));
    if (!m || (m[0] <= 12 && m[1] <= 12 && m[0] !== m[1])) return NaN;
    p = [m[2], ...(m[0] > 12 ? [m[1], m[0]] : [m[0], m[1]]), ...m.slice(3)];
  }
  const [y, mo, d, h, mi, s] = p, utc = Date.UTC(y, mo - 1, d, h, mi, s), o = /^UTC([+-])(\d\d):(\d\d)$/.exec(z);
  if (new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d || mo > 12 || h > 23 || mi > 59) return NaN;
  return o ? utc - (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) * 6e4 : new Date(y, mo - 1, d, h, mi, s).getTime();
}
const print = m => [Math.floor(m.t / 1000), m.k, m.slug || plain(m.n), m.q, m.pl || m.duc, m.rank || 0, plain(m.who || '')].join('|');
export function fromCsv(src, list = [], now = Date.now()) {
  if (String(src).length > 8e6) fail('big');
  const [head, ...rows] = rowsOf(String(src)), names = (head?.c || []).map(plain), at = Object.fromEntries(COLS.map(([es, en]) => [en, names.findIndex(x => x === es || x === en)]));
  if (['date', 'type', 'item'].some(k => at[k] < 0)) fail('csv');
  const ids = new Set(list.map(m => m.id)), count = new Map(), moves = [], bad = []; let same = 0;
  for (const m of list) count.set(print(m), (count.get(print(m)) || 0) + 1);
  for (const { line, c } of rows) {
    const g = k => { const v = (c[at[k]] ?? '').trim(); return DANGER.test(v) && v[0] === "'" ? v.slice(1) : v; }, id = g('id');
    if (id && ids.has(id)) { same++; continue; }
    try {
      const m = makeMove({ id, t: when(g('date'), g('zone')), k: Object.keys(KIND).find(k => KIND[k].includes(plain(g('type')))), n: g('item'), q: plainNum(g('quantity')) || 1, rank: g('rank'),
        pl: plainNum(g('total platinum')), duc: plainNum(g('total ducats')), who: g('with'), note: g('note'), slug: g('ref'), u: g('path') }, now);
      // Sin un id que sirva (se borró la columna) se reconoce por lo que dice. Dos iguales de verdad se respetan: se comparan cuántas hay.
      if (m.id !== id) { const p = print(m), n = count.get(p) || 0; if (n) { count.set(p, n - 1); same++; continue; } }
      ids.add(m.id); moves.push(m);
    } catch (e) { bad.push({ line, why: e.message }); }
  }
  if (moves.length + list.length > MAX_MOVES) fail('full');
  return { moves, same, bad };
}

/* ---------- EE.log ---------- */
export const LOG_LANGS = ['en'];
const FRAME = /^\s*(\d+\.\d+) \w+ \[\w+\]: ?/, DIALOG = /^\s*(\d+\.\d+) \w+ \[Info\]: Dialog\.lua: Dialog::CreateOk(Cancel)?\(description=(.*)$/;
const ASK = 'Are you sure you want to accept this trade?', DONE = 'The trade was successful!', OFF = /^The trade (failed|was cancelled)/;
const TAIL = /,?\s*\b(title|leftItem|rightItem)=/, CHAT = /IRC (in|out):|PRIVMSG/;
const BLOCK = /^Are you sure you want to accept this trade\?\s*You are offering:?([\s\S]*?)\n\s*and will receive from ([^\n]*?)\s*the following:([\s\S]*)$/;
const PIP = /[\ue0a6\ue0cb]/g, SUB = /\s*\((Intact|Exceptional|Flawless|Radiant)\)$/i;
/** Un renglón del diálogo. El rango venía en bolitas (vacías y llenas) y desde diciembre de 2026 viene escrito: «(UNCOMMON RANK 0)». */
function thing(line) {
  const pips = line.match(PIP) || [], full = pips.filter(x => x === '\ue0cb').length;
  let n = text(line, 200), q = 1, rank = pips.length ? full : null, sub = null;
  const many = / x ([\d,]+)$/.exec(n); if (many) { q = Number(many[1].replace(/,/g, '')); n = n.slice(0, many.index).trim(); }
  const r = /\s*\([^()]*\brank (\d+)[^()]*\)$/i.exec(n); if (r) { rank = +r[1]; n = n.slice(0, r.index); }
  const s = SUB.exec(n); if (s && /Relic/i.test(n)) { sub = s[1].toLowerCase(); n = n.slice(0, s.index); }
  return n && q > 0 ? { n, q, rank, sub, doubt: full > 0 && full < pips.length } : null;
}
function side(block) {
  const o = { items: [], pl: 0, credits: 0 };
  for (const l of block.split('\n')) {
    const x = thing(l);
    if (!x) continue;
    if (x.n === 'Platinum') { o.pl += x.q; continue; }
    if (x.n === 'Credits') { o.credits += x.q; continue; }
    const twin = o.items.find(y => y.n === x.n && y.rank === x.rank && y.sub === x.sub);   // cada copia va en su renglón
    if (twin) twin.q += x.q; else o.items.push(x);
  }
  return o;
}
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function createTradeReader({ now = Date.now } = {}) {
  let start = null, lang = null, buf = null, ready = null, at = 0;
  const drop = () => { buf = ready = null; };
  const seal = body => {
    buf = null;
    const m = BLOCK.exec(body.slice(0, body.search(TAIL))), a = m && side(m[1]), b = m && side(m[3]);
    if (!m || !(a.items.length + b.items.length)) return;
    const k = b.pl && !a.pl && a.items.length ? 'sell' : a.pl && !b.pl && b.items.length ? 'buy' : 'swap';
    ready = { who: text(m[2], 40), k, pl: k === 'swap' ? 0 : a.pl || b.pl, gave: a.items, got: b.items, credits: b.credits - a.credits };
  };
  return {
    get lang() { return lang; },
    /** Una línea del registro. Devuelve el intercambio solo cuando el juego dijo que terminó. */
    feed(line) {
      line = String(line).replace(/\r/g, '');
      if (CHAT.test(line)) return null;   // el chat no se mira
      const d = DIALOG.exec(line);
      if (d) {
        const sec = +d[1], body = d[3];
        if (d[2] && body.startsWith(ASK)) { drop(); at = sec; if (TAIL.test(body)) seal(body); else buf = [body]; return null; }
        if (!d[2] && body.startsWith(DONE)) {
          const x = ready; drop();
          if (!x || sec < at || sec - at > 600) return null;
          return { key: start != null ? `${start}|${at}` : `?|${at}|${x.who}|${x.pl}`, t: start != null ? Math.round(start + sec * 1000) : now(), ...x };
        }
        if (!d[2] && OFF.test(body)) drop();
        return null;
      }
      if (FRAME.test(line)) {
        const c = /Current time: .*\[UTC: \w+ (\w+) +(\d+) (\d+):(\d+):(\d+) (\d{4})\]/.exec(line), l = /Using language: _(\w+)/.exec(line);
        if (c) { drop(); start = Date.UTC(+c[6], MONTH.indexOf(c[1]), +c[2], +c[3], +c[4], +c[5]) - Math.round(parseFloat(line) * 1000); }   // empezó otra partida del juego
        if (l) lang = l[1];
        return null;
      }
      if (buf) { buf.push(line); if (TAIL.test(line)) seal(buf.join('\n')); else if (buf.length > 120) drop(); }
      return null;
    },
  };
}
export function proposals(x, find = () => null) {
  if (x.k === 'swap') return [];
  const of = x.k === 'sell' ? x.gave : x.got, more = of.length > 1;
  return of.map((y, i) => {
    const f = find(y.n, y) || {}, v = [y.rank || null, y.sub && y.sub !== 'intact' ? y.sub : null].filter(z => z != null), slug = f.slug && !f.slug.includes('@') && v.length ? `${f.slug}@${v.join('.')}` : f.slug;
    return { k: x.k, t: x.t, n: f.n || y.n, q: y.q, ...(slug && { slug }), ...(f.u && { u: f.u }), ...(f.img && { img: f.img }), ...(y.rank != null && { rank: y.rank }), pl: more ? null : x.pl, who: x.who, src: `log:${x.key}:${i}`, ...(more && { share: { total: x.pl, of: of.length } }), ...(y.doubt && { doubt: true }) };
  });
}
/** ¿Ese nombre del registro («Torid Visi-critatox») es de uno de tus Rivens guardados? */
export const isMyRiven = (rivens, n) => (Array.isArray(rivens) ? rivens : []).some(r => typeof r?.name === 'string' && r.name.trim() && typeof r.weapon === 'string' && plain(n).includes(plain(r.name)) && plain(n).startsWith(plain(r.weapon.replace(/_/g, ' '))));
export const seen = (list, key) => list.some(m => m.src?.startsWith(`log:${key}:`));
/** Lo mismo, igual cantidad y platino, anotado a mano desde 10 minutos antes hasta 12 horas después del intercambio. Sin platino por cosa (fueron varias), no se compara. */
export function twinOf(list, p) {
  const name = m => (m.slug ? parseRef(m.slug).slug : plain(m.n));
  return list.find(m => m.k === p.k && !m.src && m.q === p.q && (p.pl == null || m.pl === p.pl) && m.t > p.t - 6e5 && m.t < p.t + 432e5 && (name(m) === name(p) || plain(m.n) === plain(p.n)));
}
