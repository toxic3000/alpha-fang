// Planeador de reliquias: qué abrir, a qué nivel refinar y qué probabilidad hay de sacar lo que falta. Sin pantalla, sin red y sin guardar nada.
//
// P = makePlan(datos)      una foto: si cambian precios, metas o reliquias, se hace otra (tarda un par de milisegundos)
//   datos = { catalog,                       con .relics e .items (el de siempre, ya con nombres en el idioma de la app)
//             missing: Map(ruta de pieza → cuántas faltan), neededParts() de relics.js; con un Set, falta 1 de cada una
//             owned: { nombre: cuántas },    store.data.relics
//             split: nombre => [intactas, excepcionales, impecables, radiantes] | undefined,     store.relicSplit: sin él, todas cuentan como intactas
//             market: (u, en) => objeto de la lista de warframe.market | null (no se vende ahí) | undefined (la lista no ha cargado; se comprueba con market('', '')),
//             quote: ref => { sell, buy, t } | null,     lastQuote() de market.js: lo guardado, sin consultar
//             world: { data, at, error },    el de world.js        now: ms }
//
// opts, igual en todas las funciones (lo que falte toma el primer valor):
//   by: 'plat' | 'ducats' | 'missing' | 'mix'    con qué se elige el premio y se ordena
//   first: false | true      true: si sale una pieza que te falta, se elige siempre. En 'missing' ya es así. Esa pieza se conserva: no suma ducados, y entre dos que te faltan se elige la que más platino cuesta
//   price: 'sell' | 'buy'    venta más baja publicada (si nadie vende, la mejor compra) o solo la mejor compra (lo que te pagan ya)
//   mix: { ducat: .1, need: 20 }     pesos de 'mix', en platino: los elige el jugador, no son datos del juego
//   refine: 0..3 | 'best' | 'thrifty'        intacta, excepcional, impecable, radiante; la que más vale; la que más rinde por traza
//   squad: 1..4              todos abren la MISMA reliquia y cada quien elige el mejor premio
//   who: 'all' | 'me'        quién refina: todos, o solo tú y los demás van con `with` (0 si no se dice)
//   mates: [{ n, refine }]   reliquias distintas: las de los demás. Manda sobre squad y who
//   from: 0..3               nivel que ya tiene tu reliquia: refinar cuesta solo la diferencia. Sin decirlo: el más bajo de las tuyas, o intacta si no tienes
//
// P.value(premio, opts) → V = { u, key, n, q, ref, part, need, pl, plWhy, du, duWhy, t }
//      plWhy: null = precio visto · 'buy' = nadie vende, es la mejor compra · 'untrade' = no se vende: 0 de verdad · 'empty' = nadie vende ni compra: 0 · 'nobuy' = nadie compra (con price 'buy'): 0. Cada una tiene su frase en WHY
//             'unasked' = falta consultarlo · 'nolist' = falta la lista. Los dos últimos cuentan 0 y dejan la cuenta como «al menos»
// P.open(reliquia, opts) → G      P.group([{ n, refine }, …], opts) → G      lo que te llevas TÚ en una apertura
//   G = { value: según by, text, pl, du, need, plKeep, duKeep, any, picks: [V + { p }] (qué eliges y con qué probabilidad; con gap suman 1), gap, blind: [V], atLeast, t: [más viejo, más nuevo], fit, notes }
//      pl y du son dos salidas para lo mismo (vender o cambiar): nunca se suman. plKeep y duKeep: la parte que viene de piezas que te faltan.
//      need: probabilidad de que elijas una que te falta; any: de que aparezca al menos una. gap: probabilidad sin premio en los datos.
//      fit: 'same' = misma fisura · 'omnia' = eras distintas, solo caben juntas en una Omnia · 'no' = no caben · null = no se sabe
// P.refine(reliquia, opts) → { levels: [{ refine, label, cost, value, text, gain, per100, G }], best, thrifty (nivel, o `from` si no conviene), worth, unsure, text, note, from, ready (cuántas tuyas ya están en ese nivel, si es más alto que from) }
// P.spend(trazas, opts) → { used, left, gain, text, list: [{ n, refine, label, k: cuántas, cost, gain }], unsure, notes }     reparto exacto entre las que tienes, tomadas como intactas
// P.chance(reliquia, n, opts) → { p: en una apertura, n, all: en n, text, half, most (aperturas para 50 % y 90 %, o null), parts: [{ u, n, k: cuántas faltan, p, all, half, most }], notes }     en cada pieza, all, half y most son para juntar las k
// P.session([{ n, times, …opts }], opts) → { runs, pl, du, value, any, text, parts, atLeast }     varias aperturas distintas, juntas
// P.rank(opts + { era: 'all', vault: 'all' | 'in' | 'out', mine, useful, live: false | 'any' | 'normal' | 'hard' | 'storm', q, limit })
//      → { rows: [{ rel, owned, refine, label, cost, value, text, G, varzia: hasta cuándo la vende Varzia o null, now: null | { refine, label, G }, fissures: [] | null (no se sabe) }], total, prices, live, notes, empty: texto o null }
//      now: si tienes esa reliquia pero ninguna en el nivel que conviene, lo que da tal como la tienes
// P.trader(reliquia) → { known: ¿se sabe qué vende Varzia?, until: fecha en ms hasta la que la vende, o null }
// P.prices(reliquias) → { total, have, missing, old, new, text, more }      de cuándo son los precios guardados
// P.live(tipo) → { known, stale, at, by: { era: [fisuras] }, text }
// (cap: market.js guarda 1000 precios; así quedan lugares para lo demás)
// P.updatePlan({ scope: 'all' | 'mine' | 'out' | [nombres], maxAge: 1 día, size: 30, cap: 900 }) → { total, list (1 si además hay que bajar la lista), secs, fresh, cut, batches: [{ why, label, refs, relics, secs }], text, more }
// runPlan(plan, { ask, alive, online, onStep, max, pause }) → { done, failed, left, stop: null | 'net' | 'busy' | 'closed' | 'max', text }
//      ask = ref => priceOf(ref, false, alive): va por la fila de market.js, de una en una, para que lo urgente se pueda colar
//
// Cada texto devuelto es una frase completa con su inglés en TXT_EN: va en su propio elemento (`more` y `notes`, aparte) para que el traductor la reconozca.
//
// Cómo se calcula: exacto, sin muestreo. Cada reliquia da un premio independiente; con los premios ordenados de mejor a peor,
// P(eliges el r) = Π P(sale r o peor) − Π P(sale peor que r). Las tablas publican 25.33, 23.33 y 16.67: son 76/3, 70/3 y 50/3.
// Fuente de las reglas (24-dic-2026): wiki.warframe.com, Void_Relic, Void_Fissure y Void_Traces. Trazas 25, 50 y 100; lo ya gastado en subirla se descuenta;
// premios independientes; cada quien elige entre todos los que salgan; Omnia abre Lith, Meso, Neo y Axi, no Requiem. Tope de trazas: 100 + 50 por rango de maestría.
import { GONE } from './market-core.js';

/* ---------- textos ---------- */
const T = {
  r0: ['Intacta', 'Intact'], r1: ['Excepcional', 'Exceptional'], r2: ['Impecable', 'Flawless'], r3: ['Radiante', 'Radiant'],
  pl: ['{1} pl', '{1} pl'], du: ['{1} ducados', '{1} ducats'], pts: ['{1} pl equivalentes', '{1} pl equivalent'], least: ['al menos {1}', 'at least {1}'], less: ['menos de {1}', 'less than {1}'], more: ['más de {1}', 'more than {1}'],
  // criterios
  cPlat: ['Platino', 'Platinum'], cDucats: ['Ducados', 'Ducats'], cMissing: ['Lo que me falta', 'What I’m missing'], cMix: ['Mezcla', 'Mix'],
  // premios sin precio
  wBuy: ['Nadie lo vende ahora: se usa la mejor oferta de compra.', 'Nobody is selling it right now: the best buy offer is used.'], wUntrade: ['No se vende entre jugadores: cuenta 0.', 'It cannot be traded between players: it counts as 0.'],
  wEmpty: ['Nadie lo vende ni lo compra ahora: cuenta 0.', 'Nobody is selling or buying it right now: it counts as 0.'], wNoBuy: ['Nadie lo compra ahora: cuenta 0.', 'Nobody is buying it right now: it counts as 0.'],
  wUnasked: ['Falta consultar su precio: por ahora cuenta 0.', 'Its price has not been checked yet: it counts as 0 for now.'], wNoList: ['Falta la lista de warframe.market: por ahora cuenta 0.', 'The warframe.market list is missing: it counts as 0 for now.'],
  // avisos
  nBlind: ['Premios sin precio consultado: {1}. Cuentan 0, así que lo real es eso o más.', 'Rewards with no price checked: {1}. They count as 0, so the real figure is that or more.'], nNoList: ['Falta la lista de warframe.market: sin ella no hay precios ni ducados. Se baja sola cuando haya internet.', 'The warframe.market list is missing: without it there are no prices or ducats. It downloads by itself once you are online.'],
  nGap: ['A los datos de esta reliquia les falta un premio con {1} de probabilidad: cuenta 0.', 'This relic’s data is missing a reward with a {1} chance: it counts as 0.'], nMix: ['Estimación: 10 ducados cuentan como {1} y una pieza que te falta suma {2}. Son pesos que tú eliges, no datos del juego.', 'Estimate: 10 ducats count as {1} and a part you are missing adds {2}. You choose these weights; they are not game data.'],
  nSell: ['El platino es la venta más baja publicada, no una venta segura.', 'Platinum is the lowest listed price, not a guaranteed sale.'], nBuy: ['El platino es la mejor oferta de compra publicada.', 'Platinum is the best listed buy offer.'], nEither: ['Una pieza se vende o se cambia por ducados: no las dos cosas.', 'A part is either sold or traded in for ducats, not both.'],
  nOnce: ['En cuanto tengas las que te faltan de una pieza, las repetidas ya no cuentan como avance.', 'Once you have as many of a part as you need, extra copies do not count as progress.'],
  nOmnia: ['Son de eras distintas: solo se abren juntas en una fisura Omnia.', 'They are from different eras: they can only be opened together in an Omnia fissure.'], nNoFit: ['Estas reliquias no se abren en la misma fisura.', 'These relics cannot be opened in the same fissure.'], nEra: ['No se sabe qué fisura abre las reliquias {1}.', 'It is not known which fissure opens {1} relics.'],
  // refinar
  gBest: ['Conviene {1}: ganas {2} más por reliquia y cuesta {3} trazas.', '{1} is worth it: you gain {2} more per relic for {3} traces.'], gTwo: ['Con trazas de sobra, {1}: ganas {2} más por {3} trazas. Si andas corto, {4} rinde más por traza: {5} más por {6} trazas.', 'With traces to spare, {1}: you gain {2} more for {3} traces. If you are short, {4} gives more per trace: {5} more for {6} traces.'],
  gNo: ['No conviene refinar: al refinar salen menos los premios comunes, y aquí son los que más cuentan.', 'Refining is not worth it: common rewards drop less often when you refine, and here they count the most.'], gZero: ['Con este criterio ninguno de sus premios suma: refinar no cambia nada.', 'None of its rewards count with this goal: refining changes nothing.'], gTop: ['Ya está en el nivel más alto que se le conoce.', 'It is already at the highest known level.'], gHave: ['Ya las tienes en {1}: ábrelas.', 'You already have them at {1}: open them.'],
  gBlind: ['Faltan precios: todavía no se puede decir si conviene refinar.', 'Prices are missing: there is no telling yet whether refining is worth it.'],
  gUnsure: ['Faltan precios: el consejo puede cambiar al actualizarlos.', 'Prices are missing: this advice may change once you update them.'],
  sNone: ['Con lo que tienes no conviene gastar trazas.', 'With what you have, spending traces is not worth it.'], sSum: ['Gastando {1} trazas ganas {2} más en total.', 'Spending {1} traces gains you {2} more in total.'],
  // probabilidad
  pNone: ['Esta reliquia no trae nada que te falte.', 'This relic has nothing you are missing.'], pOne: ['{1} de sacar algo que te falta en una apertura.', '{1} to get something you are missing in one opening.'], pMany: ['{1} de sacar algo que te falta al menos una vez en {2} aperturas.', '{1} to get something you are missing at least once in {2} openings.'],
  // precios guardados
  now: ['hace un momento', 'just now'], min: ['hace {1} min', '{1} min ago'], hour: ['hace {1} h', '{1} h ago'], day: ['hace 1 día', '1 day ago'], days: ['hace {1} días', '{1} days ago'],
  aOne: ['Precios guardados de {1}.', 'Saved prices from {1}.'], aTwo: ['Precios guardados: el más nuevo es de {1} y el más viejo de {2}.', 'Saved prices: the newest is from {1} and the oldest from {2}.'], aNone: ['Todavía no hay precios guardados de estas reliquias.', 'There are no saved prices for these relics yet.'], aMiss: ['Faltan por consultar: {1} de {2}.', 'Still to check: {1} of {2}.'],
  // actualización
  uMine: ['Las que tienes', 'The ones you have'], uNeed: ['Traen algo que te falta', 'Have something you are missing'], uOut: ['Se consiguen hoy', 'Available today'], uVault: ['En la bóveda', 'Vaulted'],
  uPlan: ['Consultas que faltan: {1}. Tarda al menos {2}.', 'Queries left: {1}. It takes at least {2}.'], uFresh: ['Todos los precios están al día.', 'All prices are up to date.'], uCut: ['Se dejaron fuera {1}: la app no guarda tantos precios a la vez.', '{1} were left out: the app does not store that many prices at once.'], secs: ['{1} s', '{1} s'], mins: ['{1} min', '{1} min'],
  xDone: ['Precios actualizados: {1}.', 'Prices updated: {1}.'], xFail: ['Precios actualizados: {1}. No contestaron: {2}.', 'Prices updated: {1}. No answer for: {2}.'], xNet: ['Sin conexión con warframe.market: se actualizaron {1} y faltan {2}. Mientras, se usan los guardados.', 'No connection to warframe.market: {1} updated and {2} left. Saved prices are used in the meantime.'],
  xBusy: ['warframe.market pidió esperar: se actualizaron {1} y faltan {2}. Inténtalo en un rato.', 'warframe.market asked to wait: {1} updated and {2} left. Try again in a while.'], xMax: ['Van {1} precios actualizados y faltan {2}.', '{1} prices updated and {2} left.'],
  // fisuras
  fNone: ['Todavía no se sabe qué fisuras hay: hace falta internet.', 'It is not known which fissures are active yet: you need to be online.'], fOld: ['Fisuras de lo último guardado, de {1}: puede haber otras nuevas.', 'Fissures from the last saved data, {1}: there may be new ones.'],
  // sin resultados
  eMine: ['No tienes reliquias anotadas con ese filtro.', 'You have no relics listed with that filter.'], eLive: ['Ahora no hay una fisura para esas reliquias.', 'There is no fissure for those relics right now.'], eAny: ['Ninguna reliquia cumple esos filtros.', 'No relic matches those filters.'],
};
export const TXT = Object.fromEntries(Object.entries(T).map(([k, [es]]) => [k, es]));
export const TXT_EN = Object.fromEntries(Object.values(T));
const say = (k, ...a) => TXT[k].replace(/\{(\d)\}/g, (_, n) => a[n - 1] ?? '');

export const REFINE = [TXT.r0, TXT.r1, TXT.r2, TXT.r3];
export const COST = [0, 25, 50, 100];   // trazas del Vacío desde intacta
export const CRITERIA = { plat: TXT.cPlat, ducats: TXT.cDucats, missing: TXT.cMissing, mix: TXT.cMix };
export const MIX = { ducat: .1, need: 20 };
export const WHY = { buy: TXT.wBuy, untrade: TXT.wUntrade, empty: TXT.wEmpty, nobuy: TXT.wNoBuy, unasked: TXT.wUnasked, nolist: TXT.wNoList };
/** Trazas que caben según el rango de maestría. */
export const maxTraces = mr => 100 + 50 * Math.max(0, mr | 0);

/* ---------- números ---------- */
const NB = '\u00a0', EPS = 1e-9, MIN = 6e4, DAY = 864e5, sum = l => l.reduce((a, b) => a + b, 0);
/** Lo que escribes a mano, en entero: «1,250», «7.5» (→ 8). null si no se entiende o es negativo. */
export function wholeOf(text, max = Infinity) {
  const m = /^(\d{1,3}(?:[,.\s]\d{3})+|\d{1,9})(?:[.,](\d{1,2}|\d{4,9}))?$/.exec(String(text ?? '').trim());
  return m ? Math.min(max, Math.round(Number(m[1].replace(/\D/g, '') + '.' + (m[2] || 0)))) : null;
}
/** 25.33 → 76/3: el valor sin redondear de la tabla. Lo que no sea un tercio redondeado se deja como viene. */
export const exactPct = c => { const t = Math.round(c * 3) / 3; return Math.abs(t - c) < .0051 ? t : Number(c) || 0; };
export function pctOf(p) {
  if (!(p > 0)) return `0${NB}%`; if (p >= 1 - EPS) return `100${NB}%`; if (p < .001) return say('less', `0.1${NB}%`); if (p > .999) return say('more', `99.9${NB}%`);
  const v = p * 100; return `${v < 9.95 || v > 99 ? Math.round(v * 10) / 10 : Math.round(v)}${NB}%`;
}
const num = v => String(Math.abs(v) < 99.95 ? Math.round(v * 10) / 10 : Math.round(v));
/** Una cantidad según el criterio: «12.4 pl», «35 ducados», «18 %». */
export const amount = (v, by = 'plat') => (by === 'missing' ? pctOf(v) : say({ plat: 'pl', ducats: 'du', mix: 'pts' }[by], num(v)));
/** Al menos una vez en n intentos de probabilidad p. */
export const atLeastOnce = (p, n) => (p >= 1 ? (n > 0 ? 1 : 0) : -Math.expm1(n * Math.log1p(-p)));
/** Intentos para llegar a la probabilidad q; null si nunca. */
export const triesFor = (p, q) => (!(p > 0) ? null : p >= 1 ? 1 : Math.max(1, Math.ceil(Math.log1p(-q) / Math.log1p(-p) - EPS)));
/** Al menos k veces en n intentos de probabilidad p. */
export function atLeast(p, n, k = 1) {
  if (k <= 0) return 1; if (n < k || !(p > 0)) return 0; if (p >= 1) return 1; if (k === 1) return atLeastOnce(p, n);
  let term = Math.exp(n * Math.log1p(-p)), less = term;   // P(ninguna), P(una)…: lo que se resta es quedarse corto
  for (let i = 1; i < k; i++) { term *= (n - i + 1) / i * p / (1 - p); less += term; }
  return Math.max(0, 1 - less);
}
/** Intentos para juntar k con probabilidad q; null si nunca. */
export function triesForMany(p, q, k = 1) {
  if (k <= 1) return triesFor(p, q); if (!(p > 0)) return null; if (p >= 1) return k;
  let lo = k, hi = k; while (atLeast(p, hi, k) < q - EPS) { lo = hi + 1; hi *= 2; }
  while (lo < hi) { const m = (lo + hi) >> 1; if (atLeast(p, m, k) >= q - EPS) hi = m; else lo = m + 1; }
  return lo;
}
export function ago(ms) {
  const m = Math.floor(Math.max(0, ms) / MIN), d = Math.floor(m / 1440);
  return m < 1 ? TXT.now : m < 60 ? say('min', m) : d < 1 ? say('hour', Math.floor(m / 60)) : d === 1 ? TXT.day : say('days', d);
}
const lasts = s => (s < 60 ? say('secs', Math.max(1, Math.ceil(s))) : say('mins', Math.ceil(s / 60)));

/* ---------- fisuras ---------- */
const OMNIA = ['Lith', 'Meso', 'Neo', 'Axi'], KNOWN = [...OMNIA, 'Requiem'];
const kindOf = f => (f.isStorm ? 'storm' : f.isHard ? 'hard' : 'normal');
/** Las fisuras abiertas en este momento, por era de reliquia. world: el de world.js. */
export function liveFissures(world, now = Date.now(), kind = 'any') {
  const list = world?.data?.fissures, by = {};
  if (!Array.isArray(list)) return { known: false, stale: false, at: 0, by, text: TXT.fNone };
  for (const f of list) {
    if (!(Date.parse(f.expiry) > now) || Date.parse(f.activation) > now || (kind !== 'any' && kindOf(f) !== kind)) continue;
    for (const e of f.tier === 'Omnia' ? OMNIA : [f.tier]) (by[e] ||= []).push(f);
  }
  for (const l of Object.values(by)) l.sort((a, b) => Date.parse(b.expiry) - Date.parse(a.expiry));   // primero la que más dura
  const stale = !!world.error || now - (world.at || 0) > 15 * MIN;
  return { known: true, stale, at: world.at || 0, by, text: stale ? say('fOld', ago(now - (world.at || 0))) : null };
}
function fitOf(eras) {
  const l = [...new Set(eras)];
  if (l.length === 1) return 'same';
  return l.some(e => !KNOWN.includes(e)) ? null : l.every(e => OMNIA.includes(e)) ? 'omnia' : 'no';
}

/* ---------- Varzia ---------- */
/** Qué reliquias vende Varzia por Aya: { known: se sabe qué trae ahora, until: hasta cuándo (ms), has: Set con el final de la ruta de cada una }. */
export function vaultTrader(world, now = Date.now()) {
  const v = world?.data?.vaultTrader, a = Date.parse(v?.activation), b = Date.parse(v?.expiry), on = !!v && a <= now && now < b && Array.isArray(v.inventory) && v.inventory.length > 0;
  return { known: on, until: on ? b : null, has: new Set(on ? v.inventory.map(x => String(x?.uniqueName || '')).filter(u => u.includes('/Projections/')).map(u => u.split('/').pop()) : []) };
}

/* ---------- el planeador ---------- */
export function makePlan({ catalog, missing = new Set(), owned = {}, split = () => undefined, market = () => undefined, quote = () => null, world = null, now = Date.now() }) {
  const relics = catalog.relics || [], byName = new Map(relics.map(r => [r.n, r])), parts = new Set();
  for (const i of catalog.items || []) for (const p of i.parts || []) parts.add(p.u);
  const partOf = u => (parts.has(u) ? u : parts.has(u.replace(/Blueprint$/, 'Component')) ? u.replace(/Blueprint$/, 'Component') : null);
  const relOf = r => (typeof r === 'string' ? byName.get(r) : r), count = n => Math.max(0, Math.floor(Number(owned[n]) || 0));
  const lack = u => (missing.get ? missing.get(u) || 1 : 1), varzia = vaultTrader(world, now);
  /** Tus reliquias por nivel. Lo que no cuadre con el total cuenta como intacta. */
  const splitOf = n => { const t = count(n), s = split(n); return s && sum(s) === t ? s : [t, 0, 0, 0]; }, fromOf = rel => Math.max(0, splitOf(rel.n).findIndex(q => q > 0));
  const trader = r => { const x = relOf(r); return { known: varzia.known, until: x?.p && varzia.has.has(x.p) ? varzia.until : null }; };
  const levelsOf = rel => [0, 1, 2, 3].filter(k => sum(rel.r.map(w => w.c[k] || 0)) > 0);   // una reliquia que no se refina solo trae el primero

  /* premios */
  const goods = new Map(), keyOf = w => w.u + '|' + (w.en || w.n);
  function good(w) {
    const key = keyOf(w), old = goods.get(key); if (old) return old;
    const en = w.en || w.n, q = Math.max(1, +/^(\d+) ?X /i.exec(en)?.[1] || 1), it = market(w.u, en), part = partOf(w.u), ref = it?.s || null, c = ref ? quote(ref) : null;
    const g = { u: w.u, key, n: w.n, q, ref, part, need: !!(part && missing.has(part)), it, c }; goods.set(key, g); return g;
  }
  function value(w, { price = 'sell' } = {}) {
    const { it, c, ...g } = good(w), sell = c?.sell > 0 ? c.sell : null, buy = c?.buy > 0 ? c.buy : null;
    const p = price === 'buy' ? buy : sell ?? buy;
    const plWhy = it === undefined ? 'nolist' : it === null ? 'untrade' : !c ? 'unasked' : p == null ? (price === 'buy' ? 'nobuy' : 'empty') : price === 'sell' && sell == null ? 'buy' : null;
    return { ...g, pl: (p ?? 0) * g.q, plWhy, du: (it?.d || 0) * g.q, duWhy: it === undefined ? 'nolist' : null, t: c?.t ?? null };
  }
  const blindTo = (v, by) => (by === 'ducats' ? v.duWhy : by === 'missing' ? null : v.plWhy === 'unasked' || v.plWhy === 'nolist' ? v.plWhy : null);

  /* una apertura */
  function group(members, opts = {}) {
    const { by = 'plat', first = false } = opts, mix = { ...MIX, ...opts.mix }, keep = first || by === 'missing';
    const M = members.map(m => ({ rel: relOf(m.n ?? m.rel), k: m.refine || 0 }));
    const V = new Map();
    M.forEach(({ rel, k }, i) => { for (const w of rel.r) { const key = keyOf(w); if (!V.has(key)) V.set(key, { ...value(w, opts), at: Array(M.length).fill(0) }); V.get(key).at[i] += exactPct(w.c[k]) / 100; } });
    const points = v => (by === 'plat' ? v.pl : by === 'ducats' ? (first && v.need ? 0 : v.du) : by === 'missing' ? +v.need : Math.max(v.pl, v.du * mix.ducat) + (v.need ? mix.need : 0));   // se vende o se cambia, no las dos
    const list = [...V.values()].map(v => ({ ...v, pts: points(v) }));
    list.sort((a, b) => (keep ? b.need - a.need : 0) || b.pts - a.pts || b.need - a.need || b.pl - a.pl || b.du - a.du || (a.key < b.key ? -1 : 1));
    const gaps = M.map((_, i) => { const g = 1 - sum(list.map(v => v.at[i])); return g > 1e-6 ? g : 0; }), S = [...gaps];   // S[i]: que a ese le salga este premio o uno peor
    let below = S.reduce((a, b) => a * b, 1); const gap = below;
    const picks = [];
    for (let r = list.length - 1; r >= 0; r--) { list[r].at.forEach((p, i) => { S[i] += p; }); const upTo = S.reduce((a, b) => a * b, 1), { at, ...v } = list[r]; picks.unshift({ ...v, p: Math.max(0, upTo - below) }); below = upTo; }
    const mean = f => sum(picks.map(x => x.p * f(x))), mine = f => x => (x.need ? f(x) : 0), any = 1 - M.reduce((a, _, i) => a * (1 - sum(list.filter(v => v.need).map(v => v.at[i]))), 1);
    const need = mean(x => +x.need), val = by === 'missing' ? need : mean(x => x.pts), blind = picks.filter(v => blindTo(v, by)), ts = picks.map(v => v.t).filter(Boolean), worst = Math.max(...gaps), atLeast = blind.length > 0 || worst > 0;
    const fit = fitOf(M.map(m => m.rel.e)), text = atLeast ? say('least', amount(val, by)) : amount(val, by);
    const notes = [blind.some(v => blindTo(v, by) === 'nolist') ? TXT.nNoList : blind.length ? say('nBlind', blind.length) : null, worst > 0 ? say('nGap', pctOf(worst)) : null, by === 'mix' ? mixNote(mix) : null,
      fit === 'omnia' ? TXT.nOmnia : fit === 'no' ? TXT.nNoFit : fit === null ? say('nEra', M.map(m => m.rel.e).find(e => !KNOWN.includes(e))) : null].filter(Boolean);
    return { value: val, text, pl: mean(x => x.pl), du: mean(x => x.du), need, plKeep: mean(mine(x => x.pl)), duKeep: mean(mine(x => x.du)), any: any < EPS ? 0 : any, picks, gap, blind, atLeast, t: ts.length ? [Math.min(...ts), Math.max(...ts)] : null, fit, notes };
  }
  const mixNote = m => say('nMix', say('pl', num(10 * m.ducat)), say('pl', num(m.need)));
  /** Quiénes abren: tú con `refine` y los demás según opts. */
  function team(rel, refine, { squad = 1, who = 'all', mates = null, with: rest = 0 } = {}) {
    const n = Math.min(4, Math.max(1, squad | 0 || 1));
    return [{ n: rel, refine }, ...(mates ? mates.slice(0, 3) : Array.from({ length: n - 1 }, () => ({ n: rel, refine: who === 'me' ? rest : refine })))];
  }
  const openAt = (rel, k, opts) => group(team(rel, k, opts), opts);

  /* refinar */
  function refine(r, opts = {}) {
    const rel = relOf(r), by = opts.by || 'plat', all = levelsOf(rel), from = all.includes(opts.from) ? opts.from : all.includes(fromOf(rel)) ? fromOf(rel) : 0, levels = [];
    for (const k of all.filter(k => k >= from)) {
      const G = openAt(rel, k, opts), cost = COST[k] - COST[from], gain = levels.length ? G.value - levels[0].value : 0;
      levels.push({ refine: k, label: REFINE[k], cost, value: G.value, text: G.text, gain, per100: cost ? gain / cost * 100 : 0, G });
    }
    const up = levels.filter(l => l.gain > EPS), top = f => up.reduce((a, b) => (f(b) > f(a) + EPS ? b : a), up[0]), best = top(l => l.gain), thrifty = top(l => l.per100), plus = l => amount(l.gain, by);
    const unsure = levels[0].G.blind.length > 0;
    const target = best?.refine ?? from, ready = target > from && opts.from === undefined ? splitOf(rel.n)[target] : 0;
    const text = levels.length < 2 ? (from > 0 && count(rel.n) ? say('gHave', REFINE[from]) : TXT.gTop) : !best && unsure ? TXT.gBlind : !best ? (levels.every(l => l.value < EPS) ? TXT.gZero : TXT.gNo) : best === thrifty ? say('gBest', best.label, plus(best), best.cost) : say('gTwo', best.label, plus(best), best.cost, thrifty.label, plus(thrifty), thrifty.cost);
    return { levels, best: best?.refine ?? from, thrifty: thrifty?.refine ?? from, worth: !!best, unsure, from, ready, text, note: unsure && best ? TXT.gUnsure : null };
  }
  /** La mochila exacta: cada reliquia tuya sube a un nivel o se queda, sin pasarse de las trazas. */
  function spend(traces, opts = {}) {
    const by = opts.by || 'plat', U = Math.floor(Math.max(0, traces) / 25), copies = []; let unsure = false;
    for (const rel of relics) {
      const n = count(rel.n); if (!n) continue;
      const t = refine(rel, { ...opts, from: 0 }); if (t.unsure) unsure = true;
      const ways = t.levels.filter(l => l.gain > EPS); if (ways.length) for (let c = 0; c < Math.min(n, U); c++) copies.push({ rel, ways });
    }
    let best = new Float64Array(U + 1); const took = [];
    for (const { ways } of copies) {
      const next = best.slice(), way = new Int8Array(U + 1).fill(-1);
      ways.forEach((w, i) => { const c = w.cost / 25; for (let u = c; u <= U; u++) if (best[u - c] + w.gain > next[u] + EPS) { next[u] = best[u - c] + w.gain; way[u] = i; } });
      best = next; took.push(way);
    }
    const by_ = new Map(); let u = U;
    for (let i = copies.length - 1; i >= 0; i--) { const w = took[i][u]; if (w < 0) continue; const { rel, ways } = copies[i], l = ways[w], key = rel.n + l.refine, x = by_.get(key) || { n: rel.n, refine: l.refine, label: l.label, k: 0, cost: 0, gain: 0 }; x.k++; x.cost += l.cost; x.gain += l.gain; by_.set(key, x); u -= l.cost / 25; }
    const list = [...by_.values()].sort((a, b) => b.gain / b.cost - a.gain / a.cost || b.gain - a.gain || (a.n < b.n ? -1 : 1)), used = sum(list.map(x => x.cost)), gain = sum(list.map(x => x.gain));
    // En «lo que me falta» la suma de probabilidades es un promedio de veces, no una probabilidad: no se dice como porcentaje.
    return { used, left: Math.max(0, traces) - used, gain, text: !list.length ? TXT.sNone : by === 'missing' ? null : say('sSum', used, amount(gain, by)), list, unsure, notes: [by === 'missing' ? TXT.nOnce : null, unsure ? TXT.gUnsure : null].filter(Boolean) };
  }

  /* sacar lo que falta */
  function shown(members) {   // pieza que falta → probabilidad de que aparezca en una apertura
    const no = new Map();
    members.forEach(m => { const rel = relOf(m.n), mine = new Map(); for (const w of rel.r) { const g = good(w); if (g.need) mine.set(g.part, { n: g.n, p: (mine.get(g.part)?.p || 0) + exactPct(w.c[m.refine || 0]) / 100 }); } for (const [u, x] of mine) { const o = no.get(u) || { n: x.n, no: 1 }; o.no *= 1 - x.p; no.set(u, o); } });
    return [...no].map(([u, x]) => ({ u, n: x.n, p: 1 - x.no }));
  }
  const seen = (p, n, k = 1) => ({ p, all: atLeast(p, n, k), half: triesForMany(p, .5, k), most: triesForMany(p, .9, k) });
  function chance(r, n = 1, opts = {}) {
    const rel = relOf(r), k = level(rel, opts), members = team(rel, k, opts), any = group(members, { ...opts, by: 'missing' }).any, s = seen(any, n);
    return { n, refine: k, ...s, text: !(any > 0) ? TXT.pNone : n === 1 ? say('pOne', pctOf(any)) : say('pMany', pctOf(s.all), n), parts: shown(members).map(x => ({ u: x.u, n: x.n, k: lack(x.u), ...seen(x.p, n, lack(x.u)) })).sort((a, b) => b.p - a.p), notes: [TXT.nOnce] };
  }
  function session(runs, opts = {}) {
    const by = opts.by || 'plat', acc = { runs: 0, pl: 0, du: 0, value: 0, atLeast: false }, parts = new Map(); let none = 1;
    for (const x of runs) {
      const o = { ...opts, ...x, by }, rel = relOf(x.n), times = Math.max(0, x.times ?? 1), members = team(rel, level(rel, o), o), G = group(members, o);
      acc.runs += times; acc.pl += G.pl * times; acc.du += G.du * times; acc.value += G.value * times; acc.atLeast ||= G.atLeast; none *= 1 - atLeastOnce(G.any, times);
      for (const p of shown(members)) { const c = parts.get(p.u) || { u: p.u, n: p.n, no: 1 }; c.no *= 1 - atLeastOnce(p.p, times); parts.set(p.u, c); }
    }
    const any = 1 - none, total = amount(acc.value, by);
    return { ...acc, any, text: by === 'missing' ? (any > 0 ? say('pMany', pctOf(any), acc.runs) : TXT.pNone) : acc.atLeast ? say('least', total) : total, parts: [...parts.values()].map(({ no, ...p }) => ({ ...p, all: 1 - no })).sort((a, b) => b.all - a.all) };
  }

  /* la lista ordenada */
  function level(rel, opts) {
    const all = levelsOf(rel), k = opts.refine ?? 0;
    if (k === 'best' || k === 'thrifty') return refine(rel, opts)[k];
    const has = count(rel.n) ? splitOf(rel.n) : null, up = has && !has[k] ? has.findIndex((q, j) => q > 0 && j > k) : -1;   // una radiante no vuelve a ser intacta
    return has && up >= 0 && !has.slice(0, k + 1).some(Boolean) ? up : all.includes(k) ? k : all[0] ?? 0;
  }
  const fissuresFor = (e, L) => (!L.known ? null : L.by[e] || (KNOWN.includes(e) ? [] : null));
  function rank(opts = {}) {
    const { era = 'all', vault = 'all', mine = false, useful = false, live: kind = false, q = '', limit = Infinity, by = 'plat' } = opts, L = liveFissures(world, now, kind || 'any'), s = q.trim().toLowerCase();
    const pass = relics.filter(r => (era === 'all' || r.e === era) && (vault === 'all' || (vault === 'in') === !!r.v) && (!mine || count(r.n) > 0) && (!s || r.n.toLowerCase().includes(s) || r.r.some(w => `${w.n} ${w.en || ''}`.toLowerCase().includes(s))) && (!useful || r.r.some(w => good(w).need)));
    const on = kind ? pass.filter(r => fissuresFor(r.e, L)?.length) : pass;
    const rows = on.map(rel => {
      const k = level(rel, opts), G = openAt(rel, k, opts), n = count(rel.n), s = splitOf(rel.n), from = opts.from ?? fromOf(rel), had = n && !s[k] ? s.findLastIndex((q, j) => q > 0 && j < k) : -1;
      return { rel, owned: n, refine: k, label: REFINE[k], cost: n && s[k] ? 0 : Math.max(0, COST[k] - COST[from]), value: G.value, text: G.text, G, varzia: rel.v ? trader(rel).until : null, now: had < 0 ? null : { refine: had, label: REFINE[had], G: openAt(rel, had, opts) }, fissures: fissuresFor(rel.e, L) };
    });
    rows.sort((a, b) => (Math.abs(b.value - a.value) > EPS ? b.value - a.value : 0) || b.G.pl - a.G.pl || b.G.du - a.G.du || (b.owned > 0) - (a.owned > 0) || a.rel.n.localeCompare(b.rel.n, 'en', { numeric: true }));
    const P = prices(on), usesPl = by === 'plat' || by === 'mix';
    const notes = [on.length && market('', '') === undefined ? TXT.nNoList : null, usesPl ? (opts.price === 'buy' ? TXT.nBuy : TXT.nSell) : null, usesPl || by === 'ducats' ? TXT.nEither : null, by === 'mix' ? mixNote({ ...MIX, ...opts.mix }) : null, kind && L.known ? L.text : null].filter(Boolean);
    const empty = rows.length ? null : kind && !L.known ? TXT.fNone : kind && pass.length ? TXT.eLive : mine ? TXT.eMine : TXT.eAny;
    return { rows: rows.slice(0, limit), total: rows.length, prices: P, live: L, notes, empty };
  }

  /* precios guardados y qué falta consultar */
  const asks = rels => { const m = new Map(); for (const r of rels) for (const w of relOf(r).r) { const g = good(w); if (g.ref && !m.has(g.ref)) m.set(g.ref, g.c); } return m; };
  function prices(rels = relics) {
    const m = [...asks(rels).values()], ts = m.map(c => c?.t).filter(Boolean), total = m.length, have = ts.length, miss = total - have, old = have ? Math.min(...ts) : null, fresh = have ? Math.max(...ts) : null, a = ago(now - fresh), b = ago(now - old);
    return { total, have, missing: miss, old, new: fresh, text: !have ? TXT.aNone : a === b ? say('aOne', a) : say('aTwo', a, b), more: have && miss ? say('aMiss', miss, total) : null };
  }
  const WHYS = [['mine', TXT.uMine], ['need', TXT.uNeed], ['out', TXT.uOut], ['vault', TXT.uVault]];
  // Primero lo que tienes, luego lo que trae algo que te falta, lo que se consigue hoy y al final la bóveda.
  const turn = r => (count(r.n) ? 0 : r.r.some(w => good(w).need) ? 1 : !r.v ? 2 : 3);
  function updatePlan({ scope = 'all', maxAge = DAY, size = 30, cap = 900 } = {}) {
    const list = market('', '') === undefined ? 1 : 0;
    const rels = (Array.isArray(scope) ? scope.map(relOf).filter(Boolean) : relics.filter(r => scope === 'all' || (scope === 'mine' ? count(r.n) > 0 : !r.v))).map(r => ({ r, k: turn(r) })).sort((a, b) => a.k - b.k || count(b.r.n) - count(a.r.n) || a.r.v - b.r.v);
    const by = new Map(); let fresh = 0;
    for (const { r, k } of rels) for (const [ref, c] of asks([r])) { const o = by.get(ref); if (o) { o.relics.push(r.n); continue; } by.set(ref, { ref, k, t: c?.t || 0, relics: [r.n] }); }
    const due = [...by.values()].filter(x => (now - x.t < maxAge ? (fresh++, false) : true)).sort((a, b) => a.k - b.k || a.t - b.t);   // sin precio (t 0) antes que el más viejo
    const room = Math.max(0, cap - fresh), go = due.slice(0, room), cut = due.length - go.length, batches = [], secs = n => n * GAP / 1000;
    WHYS.forEach(([why, label], k) => { const l = go.filter(x => x.k === k); for (let i = 0; i < l.length; i += size) { const b = l.slice(i, i + size); batches.push({ why, label, refs: b.map(x => x.ref), relics: [...new Set(b.flatMap(x => x.relics))], secs: secs(b.length) }); } });
    return { total: go.length, list, fresh, cut, secs: secs(go.length + list), batches, text: list ? TXT.nNoList : go.length || cut ? say('uPlan', go.length, lasts(secs(go.length))) : TXT.uFresh, more: cut ? say('uCut', cut) : null };
  }

  return { relics, relic: n => byName.get(n), trader, value, open: (r, opts = {}) => { const rel = relOf(r); return openAt(rel, level(rel, opts), opts); }, group, refine, spend, chance, session, rank, prices, live: kind => liveFissures(world, now, kind || 'any'), updatePlan };
}

/* ---------- actualizar por tandas ---------- */
export const GAP = 350;   // el ritmo de la fila de market.js (createQueue): menos de 3 consultas por segundo
const BUSY = /(status code|respondió) 429\b/, NOT_THERE = /(status code|respondió) 404\b/;
/**
 * Recorre el plan de una en una, por la fila de siempre. Lo que ya llegó queda guardado aunque se corte a la mitad.
 * Sin red: tres fallas seguidas y se detiene. Si el sitio pide esperar (la fila ya reintentó), se detiene a la primera. max: cuántas como mucho en esta vuelta.
 */
export async function runPlan(plan, { ask, alive = () => true, online = () => true, onStep, max = Infinity, pause = 1500, sleep = ms => new Promise(r => setTimeout(r, ms)) }) {
  let done = 0, failed = 0, row = 0, stop = null; const total = plan.total;
  const why = () => (!alive() ? 'closed' : !online() ? 'net' : done + failed >= max ? 'max' : null);
  out: for (const [i, b] of plan.batches.entries()) {
    if (i && !(stop = why())) await sleep(pause);   // un respiro entre tandas: la fila queda libre para lo demás
    for (const ref of b.refs) {
      if ((stop = why())) break out;
      try { await ask(ref); done++; row = 0; }
      catch (e) {
        const m = String(e?.message || e);
        if (m === GONE) { stop = 'closed'; break out; }
        if (BUSY.test(m)) { stop = 'busy'; break out; }
        failed++; if (NOT_THERE.test(m)) row = 0; else if (++row >= 3) { stop = 'net'; failed -= 3; break out; }
      }
      onStep?.({ done, failed, total, ref, batch: i, label: b.label });
    }
  }
  const left = total - done - failed;
  return { done, failed, left, stop, text: stop === 'closed' ? null : stop ? say({ net: 'xNet', busy: 'xBusy', max: 'xMax' }[stop], done, left) : failed ? say('xFail', done, failed) : say('xDone', done) };
}
