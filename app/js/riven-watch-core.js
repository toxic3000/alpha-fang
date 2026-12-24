// Vigilante de Rivens: qué se busca, qué anuncio cumple, cuál es nuevo o bajó de precio, a quién le toca y qué dice el aviso.
// Sin pantalla, red ni reloj propios; el motor es riven-watch.js. Pruebas: node --test tools/riven-watch.test.mjs
//
// Una búsqueda (S):
//   { id, name: '' | texto, on, weapon: slug, u: ruta de la variante del arma para calificar | null,
//     pos: [slugs de buenas], need: 0 = todas | N = al menos N de pos,
//     neg: { mode: 'any' cualquiera | 'ok' solo las de list | 'ban' ninguna de list | 'none' sin mala, list: [slugs], bare: en 'ok', también vale sin mala },
//     max: platino | null, rolls: ciclos máximos | null, pol: 'madurai' | 'vazarin' | 'naramon' | null, mr: maestría máxima | null,
//     seller: 'ingame' en el juego | 'online' en el juego o en el sitio | 'any', score: calificación mínima 0–100 (riven-core, estimada) | null,
//     direct: solo venta directa (false: también subastas), every: minutos entre consultas }
// Lo que lleva cada una (run): { last, next: ms, n: cuántos cumplen, cut: Market dio su tope de 100, err: '' | 'bad', seen: { id del anuncio: [precio más bajo visto | null, ms] }, found: [F] }
//   F = { id, k: 'new' | 'drop', from: precio de antes, at, price, kind: 'buy' | 'bid', rolls, mr, pol, rank, owner, st, name, score, pos: [{ k, v }], neg, un: sin ver, gone: ya no salió }
// Todo lo guardado (store.data.rivenWatch): { on, perHour, list: [S], runs: { id: run }, hold: { n, until, why }, told: [ms de cada aviso], pend: [F + sid, weapon] }
//
//   cleanWatch(guardado) → guardado sano    cleanSearch(x) → S | null    checkSearch(S, R, objeto) → [{ field, why }], vacía si está bien
//   searchPath(S) → la consulta    fitsAd(anuncio de cleanAds, S) → bool    sift(anuncios, S, R, objeto) → [{ ad, price, kind, score }]    news(cumplen, run, now, otras) → [F]
//   pickDue(W, now) → S | null    nextAt(S, now, random)    waitFor(n, random) → ms    createBudget() → { note, room }    notices(pend, R, hueco, juntos) → [{ title, body }]
// Textos: TXT y TXT_EN, como en riven-core.js.
import { attrsFor, score, suggest, isCut, POLS } from './riven-core.js';

const MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Topes. Las consultas de Rivens aguantan mucho menos que las demás: 1 por segundo ya da 429. */
export const LIM = {
  saved: 30, on: 8,               // guardadas y activas a la vez
  every: [5, 10, 240],            // minutos entre consultas de una búsqueda: mínimo, de fábrica y máximo
  jitter: .2,                     // hasta 20 % más, para no pedir siempre al mismo segundo
  perMin: 10,                     // consultas de Rivens por minuto, en total
  cost: 4,                        // lo más que puede gastar una: la fila de market.js reintenta 3 veces si le dicen «espera»
  space: 30000,                   // del final de una consulta al inicio de la siguiente
  perHour: [1, 6, 30],            // avisos por hora: mínimo, de fábrica y máximo
  seen: 400, keep: 30 * DAY, found: 20, pend: 60, pendAge: 12 * HOUR,
};
const T = {
  weapon: ['Elige un arma que lleve Riven.', 'Choose a weapon that takes Rivens.'],
  pos: ['Esa arma no puede tener {1} como buena.', 'That weapon cannot have {1} as a positive.'],
  neg: ['Esa arma no puede tener {1} como mala.', 'That weapon cannot have {1} as a negative.'],
  all3: ['Un Riven tiene tres buenas como máximo: pide al menos una, dos o tres de tu lista.', 'A Riven has three positives at most: ask for at least one, two or three from your list.'],
  negList: ['Elige qué malas.', 'Choose which negatives.'],
  both: ['Todas las malas que aceptas ya son buenas obligatorias.', 'Every negative you accept is already a required positive.'],
  score: ['No hay datos de daño de esta arma: no se puede pedir una calificación mínima.', 'There is no damage data for this weapon: a minimum score cannot be required.'],
  full: ['Ya tienes {1} búsquedas guardadas, que es el máximo.', 'You already have {1} saved searches, which is the maximum.'],
  many: ['Pueden vigilar {1} búsquedas a la vez. Pausa otra primero.', '{1} searches can watch at once. Pause another one first.'],
  nNew: ['Riven de {1} por {2} pl', '{1} Riven for {2} pl'],
  nBid: ['Riven de {1} en subasta: va en {2} pl', '{1} Riven at auction: now at {2} pl'],
  nOpen: ['Riven de {1} sin precio fijo', '{1} Riven with no set price'],
  nDrop: ['Bajó de precio: Riven de {1} por {2} pl', 'Price drop: {1} Riven for {2} pl'],
  nMany: ['{1} Rivens de los que buscas', '{1} Rivens you are looking for'],
  was: ['Antes: {1} pl', 'Before: {1} pl'],
  minus: ['mala: {1}', 'negative: {1}'],
  by: ['vende {1}', 'sold by {1}'],
  grade: ['calificación estimada {1}', 'estimated score {1}'],
};
export const TXT = Object.fromEntries(Object.entries(T).map(([k, [es]]) => [k, es]));
export const TXT_EN = Object.fromEntries(Object.values(T));
export const say = (k, ...a) => TXT[k].replace(/\{(\d)\}/g, (_, n) => a[n - 1] ?? '');

/* ---------- lo guardado, siempre sano ---------- */
const WEAPON = /^[a-z0-9_()-]{1,120}$/, STAT = /^(?=.{1,120}$)[a-z0-9_]+(?:_\/_[a-z0-9_]+)*$/, ID = /^w[a-z0-9]{1,20}$/, AD = /^[0-9a-f]{24}$/;
export const isId = v => typeof v === 'string' && ID.test(v);
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** Un entero opcional de un formulario o de un respaldo: null si no hay. */
const int = (v, lo, hi) => { const n = typeof v === 'string' && v.trim() ? Number(v) : num(v); return n === null || !Number.isFinite(n) || n < lo ? null : Math.min(hi, Math.floor(n)); };
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n) : '');
const slugs = (l, n) => [...new Set((Array.isArray(l) ? l : []).filter(x => typeof x === 'string' && STAT.test(x)))].slice(0, n);
const time = v => Math.max(0, num(v) ?? 0), oneOf = (v, l) => (l.includes(v) ? v : l[0]);

export function cleanSearch(x) {
  if (!isObj(x) || typeof x.weapon !== 'string' || !WEAPON.test(x.weapon)) return null;
  const pos = slugs(x.pos, 12), need = int(x.need, 1, 3), mode = oneOf(x.neg?.mode, ['any', 'ok', 'ban', 'none']);
  return {
    id: isId(x.id) ? x.id : null, name: text(x.name, 60), on: x.on !== false, weapon: x.weapon, u: typeof x.u === 'string' && x.u ? x.u.slice(0, 200) : null,
    pos, need: need && need < pos.length ? need : 0, neg: { mode, list: mode === 'ok' || mode === 'ban' ? slugs(x.neg.list, 30) : [], bare: x.neg?.bare !== false },
    max: int(x.max, 1, 1e6), rolls: int(x.rolls, 0, 9999), pol: POLS.includes(x.pol) ? x.pol : null, mr: int(x.mr, 0, 99),
    seller: oneOf(x.seller, ['ingame', 'online', 'any']), score: int(x.score, 1, 100), direct: x.direct !== false, every: clamp(int(x.every, 1, 1e4) ?? LIM.every[1], LIM.every[0], LIM.every[2]),
  };
}
const line = o => (isObj(o) && typeof o.k === 'string' && STAT.test(o.k) && num(o.v) !== null ? { k: o.k, v: o.v } : null);
function cleanFound(f) {
  if (!isObj(f) || !AD.test(f.id)) return null;
  return { id: f.id, k: f.k === 'drop' ? 'drop' : 'new', from: int(f.from, 0, 1e9), at: time(f.at), price: int(f.price, 0, 1e9), kind: f.kind === 'bid' ? 'bid' : 'buy', rolls: int(f.rolls, 0, 1e6), mr: int(f.mr, 0, 99), pol: POLS.includes(f.pol) ? f.pol : null, rank: int(f.rank, 0, 8),
    owner: text(f.owner, 60), st: text(f.st, 12), name: text(f.name, 40), score: int(f.score, 0, 100), pos: (Array.isArray(f.pos) ? f.pos : []).map(line).filter(Boolean).slice(0, 3), neg: line(f.neg), un: !!f.un, gone: !!f.gone };
}
export const blankRun = () => ({ last: 0, next: 0, n: 0, cut: false, err: '', seen: {}, found: [] });
function cleanRun(r) {
  if (!isObj(r)) return blankRun();
  const seen = {};
  for (const [id, v] of Object.entries(isObj(r.seen) ? r.seen : {}).slice(-2 * LIM.seen)) if (AD.test(id) && Array.isArray(v)) seen[id] = [int(v[0], 0, 1e9), time(v[1])];
  return { last: time(r.last), next: time(r.next), n: int(r.n, 0, 1000) ?? 0, cut: !!r.cut, err: r.err === 'bad' ? 'bad' : '', seen, found: (Array.isArray(r.found) ? r.found : []).map(cleanFound).filter(Boolean).slice(0, LIM.found) };
}
/** Lo guardado (o lo de un respaldo) sin nada raro. Nunca hay más activas que el tope: las que sobran quedan en pausa. */
export function cleanWatch(raw) {
  const w = isObj(raw) ? raw : {}, list = [], runs = {};
  for (const x of Array.isArray(w.list) ? w.list : []) {
    const s = cleanSearch(x); if (!s?.id || runs[s.id] || list.length >= LIM.saved) continue;
    if (s.on && list.filter(o => o.on).length >= LIM.on) s.on = false;
    list.push(s); runs[s.id] = cleanRun(isObj(w.runs) ? w.runs[s.id] : null);
  }
  const at = new Map(list.map(s => [s.id, s]));
  return {
    on: w.on !== false, perHour: clamp(int(w.perHour, 1, 1e3) ?? LIM.perHour[1], LIM.perHour[0], LIM.perHour[2]), list, runs,
    hold: { n: int(w.hold?.n, 0, 20) ?? 0, until: time(w.hold?.until), why: w.hold?.why === 'busy' ? 'busy' : w.hold?.why === 'net' ? 'net' : '' },
    told: (Array.isArray(w.told) ? w.told : []).filter(t => num(t) > 0).slice(-60),
    pend: (Array.isArray(w.pend) ? w.pend : []).flatMap(p => { const f = cleanFound(p), s = at.get(p?.sid); return f && s ? [{ ...f, sid: s.id, weapon: s.weapon }] : []; }).slice(-LIM.pend),
  };
}
/** Si el reloj de la PC se movió hacia atrás, nada queda esperando a un futuro que ya no es. */
export function fixClock(W, now) {
  for (const s of W.list) { const r = W.runs[s.id]; r.last = Math.min(r.last, now); r.next = Math.min(r.next, now + (r.err ? 6 * HOUR : s.every * MIN * (1 + LIM.jitter))); }
  if (W.hold.until > now + 75 * MIN) W.hold.until = now + 75 * MIN;
  W.told = W.told.filter(t => t <= now && now - t < HOUR);
}

/* ---------- ¿se puede buscar eso? ---------- */
/** Para el formulario. field: 'weapon', 'pos', 'need', 'neg' o 'score'. item: el objeto con el que se califica. */
export function checkSearch(s, R, item) {
  const w = s && R.weapon(s.weapon), errs = []; if (!w) return [{ field: 'weapon', why: TXT.weapon }];
  const attrs = new Map(attrsFor(w, R).map(a => [a.slug, a])), label = k => attrs.get(k)?.label || k;
  const p = s.pos.find(k => !attrs.get(k)?.canBeBuff); if (p) errs.push({ field: 'pos', why: say('pos', label(p)) });
  if (!s.need && s.pos.length > 3) errs.push({ field: 'need', why: TXT.all3 });
  const { mode, list } = s.neg;
  if (mode === 'ok' || mode === 'ban') {
    const n = list.find(k => !attrs.get(k)?.canBeCurse);
    if (!list.length) errs.push({ field: 'neg', why: TXT.negList }); else if (n) errs.push({ field: 'neg', why: say('neg', label(n)) });
    else if (mode === 'ok' && !s.neg.bare && !s.need && list.every(k => s.pos.includes(k))) errs.push({ field: 'neg', why: TXT.both });
  }
  if (s.score && !suggest(item || R.itemsOf(w.slug)[0], R).ok) errs.push({ field: 'score', why: TXT.score });
  return errs;
}

/* ---------- la consulta ---------- */
/**
 * Una sola consulta por búsqueda, con todo lo que Market sabe filtrar (comprobado con anuncios reales el 24-dic-2026: buenas, una mala, «none», polaridad, ciclos, maestría y venta directa).
 * «Al menos N» y varias malas no se le pueden pedir: eso lo separa fitsAd. Contesta los 100 más baratos; si llega a ese tope, run.cut lo dice.
 */
export function searchPath(s) {
  const q = [`weapon_url_name=${s.weapon}`], add = (k, v) => q.push(`${k}=${v}`), { mode, list, bare } = s.neg;
  if (s.pos.length && !s.need && s.pos.length <= 3) add('positive_stats', s.pos.join(','));
  if (mode === 'none') add('negative_stats', 'none'); else if (mode === 'ok' && !bare && list.length === 1) add('negative_stats', list[0]);
  add('sort_by', 'price_asc');
  if (s.direct) add('buyout_policy', 'direct');
  if (s.pol) add('polarity', s.pol);
  if (s.rolls !== null) add('re_rolls_max', s.rolls);
  if (s.mr !== null) add('mastery_rank_max', s.mr);
  return 'v1/auctions/search?type=riven&' + q.join('&');
}

/* ---------- qué anuncio cumple ---------- */
/** Lo que cuesta: el precio de compra o, en una subasta sin él, la puja (o el precio inicial). null: no dice. */
export const priceOf = ad => (ad.price > 0 ? { kind: 'buy', price: ad.price } : ad.direct ? { kind: 'buy', price: null } : { kind: 'bid', price: ad.bid ?? ad.start });
/** Todo menos la calificación. Lo que el anuncio no dice (ciclos, maestría, polaridad) no cumple si lo pediste. */
export function fitsAd(ad, s) {
  if (!AD.test(ad?.id) || ad.weapon !== s.weapon) return false;
  const under = (v, max) => max === null || (v !== null && v <= max), { mode, list, bare } = s.neg, neg = ad.riven.neg?.k ?? null, has = new Set(ad.riven.pos.map(x => x.k));
  if (s.direct && !ad.direct) return false;
  if (s.seller === 'ingame' ? ad.st !== 'ingame' : s.seller === 'online' && !ad.on) return false;
  if (!under(priceOf(ad).price, s.max) || !under(ad.rerolls, s.rolls) || !under(ad.mr, s.mr) || (s.pol && ad.riven.pol !== s.pol)) return false;
  if (s.pos.filter(k => has.has(k)).length < (s.need || s.pos.length)) return false;
  return mode === 'none' ? !neg : mode === 'ok' ? (neg ? list.includes(neg) : bare) : mode === 'ban' ? !list.includes(neg) : true;
}
/**
 * Los que cumplen, del más barato al más caro. La calificación es la de riven-core con la build de referencia y a rango 8; si los números del anuncio
 * no pueden existir (mal escritos), no hay calificación y, si pediste una mínima, no cumple. Solo se calcula cuando se pidió: cuesta.
 */
export function sift(ads, s, R, item = null) {
  item ||= R.itemsOf(s.weapon)[0];
  const cost = x => x.price ?? Infinity;
  return [...new Map(ads.map(a => [a.id, a])).values()].filter(a => fitsAd(a, s)).flatMap(ad => {
    let n = null;
    if (s.score) { const r = ad.fits ? score({ ...ad.riven, rank: 8 }, item, R) : null; if (!r?.ok || r.total < s.score) return []; n = r.total; }
    return [{ ad, ...priceOf(ad), score: n }];
  }).sort((x, y) => cost(x) - cost(y));
}

/* ---------- qué es nuevo ---------- */
/**
 * Compara con lo ya visto y deja `run` al día (seen, found, n). Devuelve solo lo que merece aviso: un anuncio nunca visto, o uno visto que hoy cuesta menos que
 * su precio más bajo. Una puja sube sola: ahí no hay «bajó». others: los run de las demás búsquedas; lo que otra ya encontró a ese precio no se avisa dos veces.
 */
export function news(hits, run, now, others = []) {
  const out = [], ids = new Set(hits.map(h => h.ad.id));
  for (const f of run.found) f.gone = !ids.has(f.id);
  for (const { ad, price, kind, score: n } of [...hits].reverse()) {   // al revés: el más barato queda arriba en found
    const old = Object.hasOwn(run.seen, ad.id) ? run.seen[ad.id] : null, p = kind === 'buy' ? price : null, drop = !!old && old[0] !== null && p !== null && p < old[0];
    run.seen[ad.id] = [old && old[0] !== null && p !== null ? Math.min(old[0], p) : p ?? old?.[0] ?? null, now];
    if (old && !drop) continue;
    const r = ad.riven, f = { id: ad.id, k: drop ? 'drop' : 'new', from: drop ? old[0] : null, at: now, price, kind, rolls: ad.rerolls, mr: ad.mr, pol: r.pol, rank: ad.rank, owner: text(ad.owner, 60), st: ad.st, name: r.name, score: n, pos: r.pos.map(x => ({ ...x })), neg: r.neg && { ...r.neg }, un: true, gone: false };
    run.found = [f, ...run.found.filter(o => o.id !== ad.id)].slice(0, LIM.found);
    if (!others.some(o => { const x = Object.hasOwn(o.seen, ad.id) ? o.seen[ad.id] : null; return x && (p === null || (x[0] !== null && x[0] <= p)); })) out.unshift(f);
  }
  run.n = hits.length;
  const l = Object.entries(run.seen), rest = l.filter(([id]) => !ids.has(id)).filter(([, v]) => now - v[1] < LIM.keep).sort((x, y) => y[1][1] - x[1][1]).slice(0, Math.max(0, LIM.seen - ids.size));
  if (rest.length + ids.size < l.length) run.seen = Object.fromEntries([...rest, ...l.filter(([id]) => ids.has(id))]);
  return out;
}
export { isCut };

/* ---------- turnos ---------- */
/** La que lleva más esperando de las que ya tocan. */
export const pickDue = (W, now) => W.list.filter(s => s.on && W.runs[s.id].next <= now).sort((a, b) => W.runs[a.id].next - W.runs[b.id].next)[0] || null;
/** Cuándo le vuelve a tocar: su intervalo y hasta un 20 % más, nunca menos. */
export const nextAt = (s, now, random) => now + Math.round(s.every * MIN * (1 + random() * LIM.jitter));
/** Lo que se espera tras n fallas seguidas (1, 2, 3…): 2, 4, 8, 16, 32 y 60 minutos, más hasta un 20 %. */
export const waitFor = (n, random) => Math.round(Math.min(60, 2 ** clamp(n, 1, 6)) * MIN * (1 + random() * LIM.jitter));
/** ¿Qué falló? 'busy': Market pide esperar (429); 'bad': esa búsqueda no le gusta; 'net': lo demás. */
export function failOf(e) {
  const m = String(e?.message || e || '');
  return /(status code|respondió) 429\b/.test(m) ? 'busy' : /(status code|respondió) 4(00|04|22)\b|ruta no permitida/.test(m) ? 'bad' : 'net';
}
/** Cuántas consultas se han hecho en el último minuto. */
export function createBudget({ max = LIM.perMin, per = MIN } = {}) {
  let at = [];
  const used = now => (at = at.filter(t => t <= now && now - t < per)).length;
  return { note(now, n = 1) { used(now); for (let i = 0; i < n; i++) at.push(now); }, room: now => max - used(now), max };
}

/* ---------- lo que dice el aviso ---------- */
/** Uno por Riven si caben y son uno o dos; si no, o con join, uno solo que los junta. room: cuántos avisos quedan esta hora. En español: notify() los traduce. */
export function notices(pend, R, room, join = false) {
  if (!pend.length || room < 1) return [];
  const W = f => R.weapon(f.weapon), gun = f => W(f)?.n || f.weapon, label = (f, k) => attrsFor(W(f), R).find(a => a.slug === k)?.label || k;
  if (pend.length > Math.min(2, room) || (join && pend.length > 1)) {
    const l = [...pend].sort((x, y) => (x.price ?? Infinity) - (y.price ?? Infinity));
    return [{ title: say('nMany', l.length), body: l.slice(0, 4).map(f => gun(f) + (f.price === null ? '' : `: ${f.price} pl`)).join(' · ') + (l.length > 4 ? ' · …' : '') }];
  }
  return pend.map(f => ({
    title: f.price === null ? say('nOpen', gun(f)) : say(f.k === 'drop' ? 'nDrop' : f.kind === 'bid' ? 'nBid' : 'nNew', gun(f), f.price),
    body: [f.k === 'drop' && f.from !== null ? say('was', f.from) : '', f.pos.map(x => label(f, x.k)).join(', '), f.neg ? say('minus', label(f, f.neg.k)) : '', f.score === null ? '' : say('grade', f.score), f.owner ? say('by', f.owner) : ''].filter(Boolean).join(' · '),
  }));
}
