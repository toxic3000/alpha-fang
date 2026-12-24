// Todo lo que se calcula de un Riven: rangos, tirada y letra, si puede existir, su nombre, qué le conviene a cada arma, su calificación,
// la comparación de dos y los anuncios parecidos de Warframe Market. Sin pantalla, sin red y sin guardar nada.
//
// R = makeRivens({ rivens, stats, catalog }, D)     D = makeData(…) de build-stats.js; se hace una vez y todas las funciones la piden al final
// r = el Riven de siempre: { weapon, pos: [{ k, v }], neg: { k, v } | null, rank, pol, name }   k = slug o tag; v = lo que muestra el juego a rango 8
//     (165 = 165 %, 1.45 = 1.45×, 2.1 = 2.1 m). El signo de v no importa: manda si va en pos o en neg.
//     toRank8(valor del juego, rango, atributo, buena) → v      rankValue(v, …) al revés
//
//   R.weapon(slug | nombre | u | objeto) → { slug, n, type, companion? } | null       R.itemsOf(slug) → objetos del catálogo que usan ese Riven
//   attrsFor(arma, R) → [{ …atributo, label, old, rare }]                old: solo en Rivens viejos de compañero; rare: casi nunca sale en esa arma
//   range(arma, k, { shape: '3+1', rank: 8, good: true }, R) → { lo, mid, hi, text }          lo = la peor tirada en tamaño (0.9), hi = la mayor (1.1)
//   rollOf(arma, x, { shape, good, rank, helps }, R) → { ok, pct, min, max, letter, letters: [peor, mejor], sure }   por el redondeo caben varias tiradas
//   letterOf(percentil) → letra                 CUTS, CUTS_NOTE = los cortes y su aviso: son deducidos
//   possible(r, R) → { ok, shape, weapon, errs: [{ at, code, why, maybe? }], warns: [{ at, code, why }], hint: { code, why, … } | null, stats }
//        at = 0, 1, 2 la buena de ese renglón; 3 la mala; 'pos', 'pol', 'weapon' o 'name'
//   lostPoint(arma, k, valor escrito, { shape, rank, good }, R) → 169.9 si escribiste 1699; null si no es eso
//   rivenName(r, R) → { name, order: [slugs], sure } | null       fromName(texto, R, arma?) → { weapon, options: [{ stats: [slugs, de mejor a peor tirada], dist }] }
//   suggest(objeto, R, opts) → { ok, ref, stats, spliced, unseen, best, neg, modes, est: true } | { ok: false, why }
//   score(r, objeto, R, opts) → { ok, total, word, utility, roll, gain, best, stats, why, est: true } | { ok: false, why, roll, stats }
//        opts = { mode: número de modo, faction: 'grineer', build: tu build en vez de la de referencia, stats: opciones extra de weaponStats }
//   compare(a, b, { item, build, …opts }, R) → { rows, low: alguno sin subir, inBuild: { a, b, diff, better, text } | { ok: false, why } }
//   meter(objeto, R, opts) → { why } | { ref, run, gain }: mide cualquier Riven sobre la build de base; midStat(atributo, forma, buena, arma, R) → { k, v } con tirada media. Las usa riven-odds.js
//   searchSteps(r, R, slugs por utilidad?) → [{ path, stats, text }]     de lo más parecido a lo más general; se consulta el siguiente mientras enough() diga que no
//   cleanAds(respuesta de Market, R) → anuncios        similarity(anuncio, r, R) → { sim: 0..100, parts, same, missing, extra }
//   isCut(respuesta) → true si llegó al tope de Market          rankAds(anuncios, r, R) → de más a menos parecido, sin repetir, con sim        priceSummary(anuncios, { min, cut }) → { n, direct, auctions, range, trust, text, … }
// Textos: TXT y TXT_EN (con {1}, {2}…). label sale de build-stats.js, así que se llama igual que en el panel.
//
// Fuente: wiki.warframe.com/w/Riven_Mods, leída el 24-dic-2026 (tabla de rangos, fórmula, nombres, Riven Splicing, 25 % de daño físico).
// El orden de las tiradas en el nombre se comprobó además con anuncios públicos de rango 8. Los cortes de las letras NO salen de una fuente.
import { TXT as STAT, rivenEffects, weaponStats } from './build-stats.js';

/* ---------- textos ---------- */
const T = {
  cuts: ['Letra estimada: los cortes se dedujeron de casos reales, el juego no los publica.', 'Estimated grade: the cutoffs were deduced from real cases, the game does not publish them.'],
  weapon: ['No conozco esa arma o no lleva Riven.', 'That weapon is unknown or does not take Rivens.'],
  few: ['Un Riven tiene dos o tres estadísticas buenas; aquí hay {1}.', 'A Riven has two or three positive stats; there are {1} here.'],
  unknown: ['Un Riven de {1} no puede tener esa estadística.', 'A {1} Riven cannot have that stat.'],
  twice: ['{1} está dos veces y un Riven no repite estadísticas.', '{1} is there twice and a Riven never repeats stats.'],
  noBuff: ['{1} nunca sale como estadística buena.', '{1} never rolls as a positive stat.'],
  noCurse: ['{1} nunca sale como estadística mala.', '{1} never rolls as a negative stat.'],
  number: ['Falta el número de {1}.', 'The number for {1} is missing.'],
  spliced: ['Solo puede haber una estadística de Riven Splicing y aquí hay {1}.', 'There can only be one spliced stat and there are {1} here.'],
  pol: ['Un Riven solo puede ser Madurai, Vazarin o Naramon.', 'A Riven can only be Madurai, Vazarin or Naramon.'],
  range: ['{1} va de {2} a {3} a rango {4} con esta combinación: {5} no puede salir.', '{1} goes from {2} to {3} at rank {4} with this combination: {5} is not possible.'],
  hRank: ['Los números sí cuadran a rango {1}: revisa el rango.', 'The numbers do fit at rank {1}: check the rank.'],
  hShape1: ['Los números cuadran con {1} buenas y una mala: revisa si falta un renglón.', 'The numbers fit {1} positives and one negative: check for a missing line.'],
  hShape0: ['Los números cuadran con {1} buenas y ninguna mala: revisa si falta un renglón.', 'The numbers fit {1} positives and no negative: check for a missing line.'],
  hOld: ['Los números cuadran con los valores de antes de la actualización 45: hoy el daño físico del Riven es mayor.', 'The numbers fit the values from before Update 45: today the physical damage on a Riven is higher.'],
  wOld: ['{1} solo queda en Rivens viejos de armas de compañero: ya no sale al cambiar las estadísticas.', '{1} only remains on old companion weapon Rivens: it can no longer be rolled.'],
  wRare: ['{1} casi nunca sale en esta arma: es menos del 25 % de su daño.', '{1} almost never rolls on this weapon: it is under 25% of its damage.'],
  wName: ['El nombre del Riven corresponde a otras estadísticas: {1}.', 'The Riven’s name matches other stats: {1}.'],
  noStats: ['No hay datos de daño de esta arma: solo se califica la tirada.', 'There is no damage data for this weapon: only the roll is graded.'],
  atEight: ['Este Riven está a rango {1}: su daño se calcula como si ya estuviera a rango 8.', 'This Riven is at rank {1}: its damage is calculated as if it were already rank 8.'],
  noSlot: ['Tu build no tiene una ranura libre para probar el Riven.', 'Your build has no free slot to test the Riven.'],
  // la build de referencia
  refCrit: ['Crítica', 'Critical'], refStatus: ['De estado', 'Status'], refMix: ['Mixta', 'Hybrid'], refElem: ['Elemental', 'Elemental'], refBare: ['Sin mods', 'No mods'], refOwn: ['Tu build', 'Your build'],
  refWhy: ['De {1} combinaciones comunes de 7 mods, la que más daño da con esta arma. La octava ranura es del Riven.', 'Out of {1} common 7-mod setups, the one that deals the most damage with this weapon. The eighth slot is for the Riven.'],
  refNone: ['El catálogo no trae mods de Arch-Gun: se calcula sin mods, y eso exagera lo que aporta cada estadística.', 'The catalog has no Arch-Gun mods: this is calculated without mods, which overstates what each stat adds.'],
  refZaw: ['Los datos solo traen la punta del Zaw, sin mango ni unión.', 'The data only includes the Zaw strike, without grip or link.'],
  refMine: ['Se calcula sobre tu build, sin el Riven que lleve.', 'This is calculated on your build, without its Riven.'],
  asRank: ['Todos los mods a rango máximo, sin arcanos ni condiciones encendidas.', 'All mods at max rank, no arcanes and no conditions active.'],
  asMelee: ['Combo de 12x y un objetivo con 3 estados distintos.', '12x combo and a target with 3 different status effects.'],
  asDamage: ['Daño = daño sostenido más el de los estados, sin armadura enemiga ni el bono de Viral, Magnético o Corrosivo.', 'Damage = sustained damage plus status damage, without enemy armor or the bonus from Viral, Magnetic or Corrosive.'],
  // la calificación
  sGain: ['Con la build de referencia, el daño calculado cambia {1} y los estados por segundo {2}.', 'With the reference build, calculated damage changes by {1} and status effects per second by {2}.'],
  sGainOwn: ['Con tu build, el daño calculado cambia {1} y los estados por segundo {2}.', 'With your build, calculated damage changes by {1} and status effects per second by {2}.'],
  sBest: ['Utilidad: con tiradas medias llega al {1} de lo que daría el mejor Riven normal que encontramos para esta arma.', 'Usefulness: with average rolls it reaches {1} of what the best regular Riven we found for this weapon would give.'],
  sRoll: ['Tirada: el promedio de sus números cuenta más las estadísticas que más aportan.', 'Roll: the average of its numbers gives more weight to the stats that add the most.'],
  sMix: ['Calificación = {1} de utilidad y {2} de tirada. Es una estimación.', 'Score = {1} usefulness and {2} roll. This is an estimate.'],
  sUnseen: ['El cálculo no ve {1}: no suma ni resta puntos.', 'The calculation does not see {1}: it neither adds nor removes points.'],
  w0: ['Flojo', 'Weak'], w1: ['Regular', 'Fair'], w2: ['Bueno', 'Good'], w3: ['Muy bueno', 'Very good'], w4: ['Excelente', 'Excellent'],
  better: ['{1} da {2} más daño en esta build.', '{1} deals {2} more damage in this build.'], first: ['El primero', 'The first one'], second: ['El segundo', 'The second one'], equal: ['En esta build dan casi el mismo daño.', 'They deal almost the same damage in this build.'],
  // lo que el cálculo de daño no ve
  nVs: ['Solo sirve contra esa facción.', 'It only works against that faction.'],
  nRange: ['No sube el daño calculado, pero alcanza a más enemigos.', 'It does not raise calculated damage, but it reaches more enemies.'],
  nPunch: ['No sube el daño calculado, pero atraviesa enemigos y coberturas.', 'It does not raise calculated damage, but it goes through enemies and cover.'],
  nHandle: ['Cambia cómo se maneja el arma, no su daño.', 'It changes how the weapon handles, not its damage.'],
  nAmmo: ['Cambia cuánta munición tienes, no el daño.', 'It changes how much ammo you have, not the damage.'],
  nCombo: ['Ayuda a subir o conservar el combo; el cálculo ya lo pone al máximo.', 'It helps build or keep the combo; the calculation already sets it to the maximum.'],
  nHeavy: ['Solo cuenta en ataques pesados.', 'It only counts on heavy attacks.'],
  nWeak: ['Solo cuenta al dar en puntos débiles.', 'It only counts on weak point hits.'],
  nMove: ['Solo cuenta en ese tipo de ataque.', 'It only counts on that kind of attack.'],
  nTime: ['Cambia cuánto duran los estados; con esta arma no cambia el daño calculado.', 'It changes how long status effects last; on this weapon it does not change calculated damage.'],
  nNone: ['Con esta arma no cambia el daño calculado.', 'It does not change calculated damage on this weapon.'],
  // Market
  mAll: ['Las mismas estadísticas buenas', 'The same positive stats'], mSome: ['Al menos: {1}', 'At least: {1}'], mWeapon: ['Cualquier Riven de esta arma', 'Any Riven for this weapon'],
  pNone: ['No hay anuncios de venta directa parecidos: no se puede estimar un precio.', 'There are no similar direct sale listings: a price cannot be estimated.'],
  pFew: ['Solo hay {1} anuncios de venta directa parecidos: no alcanza para dar un rango.', 'There are only {1} similar direct sale listings: not enough for a range.'],
  pOne: ['Solo hay un anuncio de venta directa parecido: no alcanza para dar un rango.', 'There is only one similar direct sale listing: not enough for a range.'],
  pRange: ['La mitad pide entre {1} y {2} platinos, según {3} anuncios de venta directa parecidos.', 'Half of them ask between {1} and {2} platinum, based on {3} similar direct sale listings.'],
  // en «Cualquiera de esta arma» no se compara con ningún Riven: no se les llama parecidos
  aNone: ['No hay anuncios de venta directa de esta arma: no se puede estimar un precio.', 'There are no direct sale listings for this weapon: a price cannot be estimated.'],
  aFew: ['Solo hay {1} anuncios de venta directa de esta arma: no alcanza para dar un rango.', 'There are only {1} direct sale listings for this weapon: not enough for a range.'],
  aOne: ['Solo hay un anuncio de venta directa de esta arma: no alcanza para dar un rango.', 'There is only one direct sale listing for this weapon: not enough for a range.'],
  aRange: ['La mitad pide entre {1} y {2} platinos, según {3} anuncios de cualquier Riven de esta arma, buenos y malos.', 'Half of them ask between {1} and {2} platinum, based on {3} listings of any Riven for this weapon, good and bad.'],
  // la búsqueda llegó al tope: solo son los más baratos
  pCheap: ['De los {3} anuncios parecidos más baratos, la mitad pide entre {1} y {2} platinos.', 'Of the {3} cheapest similar listings, half ask between {1} and {2} platinum.'],
  aCheap: ['De los {3} anuncios más baratos de esta arma, la mitad pide entre {1} y {2} platinos.', 'Of the {3} cheapest listings for this weapon, half ask between {1} and {2} platinum.'],
  pToy: ['Anuncios con precio de adorno, muy por debajo de los demás: {1}. No cuentan como «Lo más barato».', 'Listings with a placeholder price, far below the rest: {1}. They don’t count as “Cheapest”.'],
  pAsk: ['Es lo que piden los vendedores, no lo que se pagó.', 'This is what sellers ask, not what was paid.'],
  pCut: ['Market solo entrega los 100 más baratos de cada búsqueda: puede haber más anuncios, y más caros.', 'Market only returns the 100 cheapest per search: there may be more listings, and pricier ones.'],
};
export const TXT = Object.fromEntries(Object.entries(T).map(([k, [es]]) => [k, es]));
export const TXT_EN = Object.fromEntries(Object.values(T));
const say = (k, ...a) => TXT[k].replace(/\{(\d)\}/g, (_, n) => a[n - 1] ?? '');

/* ---------- datos ---------- */
const NB = '\u00a0', PHYS = { WeaponImpactDamageMod: 'impact', WeaponArmorPiercingDamageMod: 'puncture', WeaponSlashDamageMod: 'slash' };
const melee = type => type === 'melee' || type === 'zaw', low = s => String(s ?? '').toLowerCase();
const sum = (l, f = x => x) => l.reduce((n, x, i) => n + f(x, i), 0), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), tidy = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
export const POLS = ['madurai', 'vazarin', 'naramon'];

export function makeRivens({ rivens, stats, catalog } = {}, D) {
  const types = {}, weapons = new Map(), items = new Map(), byU = stats?.weapons || {};
  for (const [type, t] of Object.entries(rivens?.types || {})) {
    const by = new Map(), list = t.attributes.map(a => {
      const k = rivenEffects({ pos: [{ k: a.tag, v: 50 }], neg: null }, type, D, 8)[0]?.k || null;
      return { ...a, stat: k, label: (k === 'fireRate' && melee(type) ? STAT.attackSpeed : STAT[k]) || a.name };
    });
    for (const a of list) for (const k of [a.tag, a.slug, a.name]) by.set(k, a);
    types[type] = { n: t.name, list, by };
  }
  for (const w of rivens?.weapons || []) for (const k of [w.u, w.slug, low(w.n)]) weapons.set(k, w);
  for (const i of catalog?.items || []) { const s = byU[i.u]?.rivenSlug; if (s) items.set(s, [...(items.get(s) || []), i]); }
  const weapon = x => (!x ? null : typeof x === 'object' ? (x.slug && weapons.get(x.slug)) || weapon(x.u) || null : weapons.get(x) || weapons.get(low(x)) || weapons.get(byU[x]?.rivenSlug) || null);
  return { D, types, weapon, itemsOf: s => items.get(s) || [], mults: rivens?.mults || {}, roll: rivens?.roll || [.9, 1.1], list: rivens?.weapons || [], mods: new Map((catalog?.mods || []).map(m => [m.en || m.n, m])), memo: new Map() };
}
export const attrOf = (w, k, R) => (w && R.types[w.type]?.by.get(k)) || null;
/** Qué parte del daño de esa arma es de ese tipo: la mayor entre sus variantes y sus ataques. */
function share(w, t, R) {
  const all = R.itemsOf(w.slug).flatMap(i => { const s = R.D.stats.weapons?.[i.u]; return s ? [s.damage, ...(s.attacks || []).map(a => a.d)].filter(Boolean) : []; });
  return all.length ? Math.max(...all.map(d => (d[t] || 0) / (sum(Object.values(d)) || 1))) : null;
}
export function attrsFor(weapon, R) {
  const w = R.weapon(weapon); if (!w) return [];
  const key = 'attrs:' + w.slug; let l = R.memo.get(key); if (l) return l;
  l = R.types[w.type].list.filter(a => !(w.slug === 'grimoire' && a.restrictions?.includes('NotGrimoire'))).map(a => {
    const p = PHYS[a.tag] ? share(w, PHYS[a.tag], R) : null;
    return { ...a, old: !!w.companion && !!a.restrictions?.includes('NotSentinel'), rare: p !== null && p < .25 };
  });
  R.memo.set(key, l); return l;
}

/* ---------- números: lo que muestra el juego ↔ fracción ---------- */
const rawOf = (a, v) => (a.unit === 'multiply' ? (Math.abs(v) < 5 ? Math.abs(Math.abs(v) - 1) : Math.abs(v) / 100) : a.unit === 'percent' ? Math.abs(v) / 100 : Math.abs(v));
const showOf = (a, raw, good) => (a.unit === 'multiply' ? (good ? 1 + raw : 1 - raw) : a.unit === 'percent' ? raw * 100 : raw);
/** La mitad del último decimal que enseña el juego, en fracción: % y metros con un decimal, facción con dos. */
const halfOf = a => (a.unit === 'percent' ? .0005 : a.unit === 'multiply' ? .005 : .05);
const decimals = a => (a.unit === 'multiply' ? 2 : 1);
export const toRank8 = (v, rank, a, good = true) => tidy(showOf(a, rawOf(a, v) * 9 / (rank + 1), good));
export const rankValue = (v, rank, a, good = true) => tidy(showOf(a, rawOf(a, v) * (rank + 1) / 9, good), decimals(a));
/** «+148.3 %», «1.45×», «−76.5 %»: con el signo que lleva en el juego (el retroceso bueno es negativo). */
function textOf(a, raw, good) {
  const v = tidy(showOf(a, raw, good), decimals(a)), sign = good === !a.lowerIsBetter ? '+' : '−';
  return a.unit === 'multiply' ? `${v}×` : `${sign}${v}${{ percent: NB + '%', m: NB + 'm', s: NB + 's' }[a.unit] || ''}`;
}
const pctText = v => `${v < 0 ? '−' : v > 0 ? '+' : ''}${tidy(Math.abs(v), Math.abs(v) < 10 ? 1 : 0)}${NB}%`;
export const shapeOf = r => `${r?.pos?.length || 0}+${r?.neg ? 1 : 0}`;
/** El valor medio (tirada 1) de esa estadística, en fracción. */
const midOf = (a, shape, rank, good, w, R) => { const m = R.mults[shape]?.[good ? 0 : 1]; return m ? Math.abs(a.base) * 10 * (rank + 1) * (w?.disposition || 1.2) * Math.abs(m) : 0; };

export function range(weapon, k, { shape = '3+1', rank = 8, good = true } = {}, R) {
  const w = R.weapon(weapon), a = attrOf(w, k, R), mid = a && midOf(a, shape, rank, good, w, R); if (!mid || !(good ? a.canBeBuff : a.canBeCurse)) return null;
  const at = m => tidy(showOf(a, mid * m, good), decimals(a)), [x, y] = R.roll;
  return { lo: at(x), mid: at(1), hi: at(y), text: [textOf(a, mid * x, good), textOf(a, mid * y, good)] };
}

/* ---------- tirada y letra ---------- */
// Deducidos: salen de siete casos reales de Gotva Prime (S, B-, A+, A, C-, A, A+) y del ancho parejo de 10 puntos entre letras.
export const CUTS = [['S', 97.5], ['A+', 87.5], ['A', 77.5], ['A-', 67.5], ['B+', 57.5], ['B', 42.5], ['B-', 32.5], ['C+', 22.5], ['C', 12.5], ['C-', 2.5], ['F', -Infinity]];
export const CUTS_NOTE = TXT.cuts;
export const letterOf = p => (Number.isFinite(p) ? CUTS.find(([, from]) => p >= from)[0] : null);
/**
 * Dónde cae un número entre la peor (0) y la mejor tirada (100). En una mala, lo mejor es que sea chica; helps = esa mala le conviene al arma y se lee al revés.
 * El retroceso no es un caso aparte: se mide el tamaño y el lado ya dice si es bueno. min y max: las tiradas que se ven igual en pantalla por el redondeo.
 */
function rollRaw(a, raw, mid, half, good, helps, R) {
  const [x, y] = R.roll, at = v => (v / mid - x) / (y - x) * 100, slop = half + 2e-5, flip = !good && !helps, side = p => (flip ? 100 - p : p);
  const ok = raw >= mid * x - slop && raw <= mid * y + slop, p = clamp(side(at(raw)), 0, 100), [min, max] = [side(at(raw - half)), side(at(raw + half))].sort((i, j) => i - j).map(v => clamp(v, 0, 100));
  const letters = [letterOf(min), letterOf(max)];
  return { ok, pct: tidy(p, 1), min: tidy(min, 1), max: tidy(max, 1), letter: ok ? letterOf(p) : null, letters: ok ? letters : null, sure: ok && letters[0] === letters[1] };
}
export function rollOf(weapon, x, { shape = '3+1', good = true, rank = 8, helps = false } = {}, R) {
  const w = R.weapon(weapon), a = attrOf(w, x?.k, R), mid = a ? midOf(a, shape, 8, good, w, R) : 0; if (!mid || !Number.isFinite(x.v)) return null;
  return rollRaw(a, rawOf(a, x.v), mid, halfOf(a) * 9 / (rank + 1), good, helps, R);
}

/* ---------- ¿puede existir? ---------- */
export function possible(r, R) {
  const errs = [], warns = [], w = R.weapon(r?.weapon), pos = r?.pos || [], neg = r?.neg || null, shape = shapeOf(r), rank = clamp(r?.rank ?? 8, 0, 8), bad = (at, code, why, more) => void errs.push({ at, code, why, ...more });
  if (!w) { bad('weapon', 'weapon', TXT.weapon); return { ok: false, shape, weapon: null, errs, warns, hint: null, stats: [] }; }
  const allowed = attrsFor(w, R), seen = new Set(), lines = [...pos.map((x, at) => ({ x, at, good: true })), ...(neg ? [{ x: neg, at: 3, good: false }] : [])], stats = [];
  if (pos.length < 2 || pos.length > 3) bad('pos', 'few', say('few', pos.length));
  for (const { x, at, good } of lines) {
    const a = allowed.find(o => o.tag === x.k || o.slug === x.k || o.name === x.k);
    if (!a) { bad(at, 'unknown', say('unknown', w.n)); continue; }
    if (seen.has(a.tag)) { bad(at, 'twice', say('twice', a.label)); continue; } seen.add(a.tag);
    if (!(good ? a.canBeBuff : a.canBeCurse)) { bad(at, good ? 'noBuff' : 'noCurse', say(good ? 'noBuff' : 'noCurse', a.label)); continue; }
    const raw = rawOf(a, x.v); if (!Number.isFinite(x.v) || !raw) { bad(at, 'number', say('number', a.label)); continue; }
    if (a.old) warns.push({ at, code: 'old', why: say('wOld', a.label) }); else if (a.rare) warns.push({ at, code: 'rare', why: say('wRare', a.label) });
    const o = { at, k: a.slug, a, good, raw, label: a.label, text: textOf(a, raw * (rank + 1) / 9, good) }; stats.push(o);
    o.roll = rollOf(w, x, { shape, good, rank }, R); if (!o.roll || o.roll.ok) continue;
    const { text } = range(w, a.tag, { shape, rank, good }, R), mid = midOf(a, shape, 8, good, w, R);
    // Un punto que se perdió al leer: 1483 en vez de 148.3
    const maybe = a.unit === 'multiply' ? undefined : [10, 100].map(n => raw / n).find(v => rollRaw(a, v, mid, halfOf(a), good, false, R).ok);
    bad(at, 'range', say('range', a.label, ...text, rank, o.text), maybe ? { maybe: tidy(showOf(a, maybe, good)) } : {});
  }
  const cut = stats.filter(o => o.a.isAdvancedTrait); if (cut.length > 1) bad(cut[1].at, 'spliced', say('spliced', cut.length));
  if (r.pol && !POLS.includes(low(r.pol))) bad('pol', 'pol', TXT.pol);
  const read = r.name && fromName(r.name, R, w).options, all = l => [...l].sort().join();
  if (read?.length && !read[0].dist && !errs.some(e => e.code !== 'range') && !read.some(o => all(o.stats) === all(stats.filter(s => s.good).map(s => s.k)))) warns.push({ at: 'name', code: 'name', why: say('wName', read[0].stats.map(k => attrOf(w, k, R).label).join(', ')) });
  const hint = errs.length && errs.every(e => e.code === 'range') ? hintFor(stats, shape, rank, w, R) : null;
  return { ok: !errs.length, shape, weapon: w.slug, errs, warns, hint, stats: stats.map(({ a, raw, ...s }) => s) };
}
/** El número con su punto, si lo escrito es una tirada posible sin él: 1699 → 169.9. Se prueba primero con las estadísticas que ya hay. */
export function lostPoint(weapon, k, v, { shape, rank = 8, good = true } = {}, R) {
  const w = R.weapon(weapon), a = attrOf(w, k, R); if (!a || a.unit === 'multiply' || !Number.isFinite(v) || !(good ? a.canBeBuff : a.canBeCurse)) return null;
  for (const s of new Set([shape, ...Object.keys(R.mults)])) if (R.mults[s] && (good || s.endsWith('+1'))) for (const n of [10, 100]) if (rollOf(w, { k, v: toRank8(v / n, rank, a, good) }, { shape: s, good, rank }, R)?.ok) return tidy(Math.abs(v) / n, 2);
  return null;
}
/** ¿Todos esos números, tal como se ven a ese rango, caben en otra forma, a otro rango o con los valores viejos? */
function fits(stats, shape, seen, rank, w, R, old = false) {
  return stats.every(s => { const mid = midOf(s.a, shape, rank, s.good, w, R) * (old && PHYS[s.a.tag] ? 2 / 3 : 1); return mid && rollRaw(s.a, s.raw * (seen + 1) / 9, mid, halfOf(s.a), s.good, false, R).ok; });
}
function hintFor(stats, shape, rank, w, R) {
  const [p, n] = shape.split('+').map(Number);
  for (const s of Object.keys(R.mults)) { const [q, m] = s.split('+').map(Number); if (s !== shape && q >= p && (m >= n) && fits(stats, s, rank, rank, w, R)) return { code: 'shape', shape: s, why: say('hShape' + m, q) }; }
  for (let k = 8; k >= 0; k--) if (k !== rank && fits(stats, shape, rank, k, w, R)) return { code: 'rank', rank: k, why: say('hRank', k) };
  return stats.some(s => PHYS[s.a.tag]) && fits(stats, shape, rank, rank, w, R, true) ? { code: 'old', why: TXT.hOld } : null;
}

/* ---------- nombre ↔ estadísticas ---------- */
/** La mejor tirada da el prefijo, la segunda el centro y la peor el sufijo. sure: false si por el redondeo el orden podría ser otro. */
export function rivenName(r, R) {
  const w = R.weapon(r?.weapon), l = (r?.pos || []).map(x => { const a = attrOf(w, x.k, R); return a && { a, z: rawOf(a, x.v) / Math.abs(a.base), e: halfOf(a) * 9 / ((r.rank ?? 8) + 1) / Math.abs(a.base) }; });
  if (l.length < 2 || l.length > 3 || l.some(x => !x?.a.prefix)) return null;
  l.sort((x, y) => y.z - x.z); const last = l.at(-1).a.suffix.toLowerCase(), [one, two] = l.map(x => x.a.prefix);
  return { name: l.length === 2 ? one + last : `${one}-${two.toLowerCase()}${last}`, order: l.map(x => x.a.slug), sure: l.every((x, i) => !i || l[i - 1].z - l[i - 1].e > x.z + x.e) };
}
/** Letras que cambian entre dos palabras; deja de contar al pasar de top. */
function dist(a, b, top = 2) {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > top) return top + 1;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
const plain = s => low(s).normalize('NFD').replace(/[^a-z0-9 &-]+/g, ' ').replace(/\s+/g, ' ').trim();
/** «Torid Visi-critatox» → el arma y las estadísticas, de mejor a peor tirada. Aguanta hasta dos letras mal leídas. Varias opciones: en los Zaw hay nombres repetidos. */
export function fromName(text, R, weapon = null) {
  let x = plain(text), w = R.weapon(weapon);
  const names = R.memo.get('names') || R.list.map(o => [plain(o.n), o]).sort((a, b) => b[0].length - a[0].length); R.memo.set('names', names);
  let hit = names.find(([n]) => x === n || x.startsWith(n + ' '));
  if (!hit) for (const e of names) { const n = e[0], words = x.split(' ').slice(0, n.split(' ').length).join(' '); if (n.length > 4 && words !== x && dist(words, n, 1) === 1) { hit = [words, e[1]]; break; } }
  if (hit) { x = x.slice(hit[0].length).trim(); w ||= hit[1]; }
  x = x.replace(/ ?- ?/g, '-'); if (hit && /^[a-z]+ [a-z]+$/.test(x)) x = x.replace(' ', '-');   // el guion a veces no se lee
  const cut = x.lastIndexOf(' '); if (!hit && cut >= 0) x = x.slice(cut + 1);
  const dash = x.indexOf('-'), body = x.replace(/[^a-z]/g, ''); if (body.length < 4 || x.includes(' ')) return { weapon: w?.slug || null, options: [] };
  const list = w ? attrsFor(w, R) : [...new Map(Object.values(R.types).flatMap(t => t.list).map(a => [a.slug + a.prefix, a])).values()];
  const pre = list.filter(a => a.prefix && a.canBeBuff), found = [];
  const starts = (s, len) => pre.flatMap(a => { const p = a.prefix.toLowerCase(); return (len ? [len] : [p.length, p.length - 1, p.length + 1]).flatMap(L => { const d = L > 0 && L < s.length ? dist(s.slice(0, L), p, 1) : 9; return d <= 1 ? [{ a, d, rest: s.slice(L) }] : []; }); });
  const ends = s => pre.flatMap(a => { const d = dist(s, a.suffix.toLowerCase(), 1); return d <= 1 ? [{ a, d }] : []; });
  const keep = (l, d) => { const stats = l.map(o => o.a.slug); if (d <= 2 && new Set(stats).size === stats.length) found.push({ stats, dist: d }); };
  for (const p of starts(body, dash > 0 ? dash : 0)) {
    if (dash < 0) for (const e of ends(p.rest)) keep([p, e], p.d + e.d);
    for (const c of starts(p.rest)) for (const e of ends(c.rest)) keep([p, c, e], p.d + c.d + e.d);
  }
  const best = Math.min(...found.map(o => o.dist)), short = Math.min(...found.filter(o => o.dist === best).map(o => o.stats.length));
  return { weapon: w?.slug || null, options: [...new Map(found.filter(o => o.dist === best && o.stats.length === short).map(o => [o.stats.join(), o])).values()] };
}

/* ---------- la build de referencia ---------- */
// Siete mods comunes por clase; la octava ranura es del Riven. Se prueban todas y se queda la que más daño da.
const recipe = (dmg, multi, cc, cd, rate, status, elem) => [
  ['refCrit', [dmg, multi, cc, cd, rate, elem.tox, elem.cold]], ['refMix', [dmg, multi, cc, cd, status.tox, status.cold, status.heat]],
  ['refStatus', [dmg, multi, rate, status.tox, status.cold, status.heat, status.elec]], ['refElem', [dmg, multi, rate, elem.tox, elem.cold, elem.heat, elem.elec]]];
const el = (tox, cold, heat, elec) => ({ tox, cold, heat, elec });
export const RECIPES = {
  rifle: recipe('Serration', 'Split Chamber', 'Point Strike', 'Vital Sense', 'Speed Trigger', el('Malignant Force', 'Rime Rounds', 'Thermite Rounds', 'High Voltage'), el('Infected Clip', 'Cryo Rounds', 'Hellfire', 'Stormbringer')),
  shotgun: recipe('Point Blank', 'Hell\'s Chamber', 'Blunderbuss', 'Ravage', 'Shotgun Barrage', el('Toxic Barrage', 'Frigid Blast', 'Scattering Inferno', 'Shell Shock'), el('Contagious Spread', 'Chilling Grasp', 'Incendiary Coat', 'Charged Shell')),
  pistol: recipe('Hornet Strike', 'Barrel Diffusion', 'Pistol Gambit', 'Target Cracker', 'Gunslinger', el('Pistol Pestilence', 'Frostbite', 'Scorch', 'Jolt'), el('Pathogen Rounds', 'Deep Freeze', 'Heated Charge', 'Convulsion')),
  melee: recipe('Pressure Point', 'Condition Overload', 'Blood Rush', 'Organ Shatter', 'Fury', el('Virulent Scourge', 'Vicious Frost', 'Volcanic Edge', 'Voltaic Strike'), el('Fever Strike', 'North Wind', 'Molten Impact', 'Shocking Touch')),
};
RECIPES.kitgun = RECIPES.pistol; RECIPES.zaw = RECIPES.melee; RECIPES.archgun = [];
/** Cuánto pesa que suban los estados por segundo frente al daño, al ordenar estadísticas. Criterio nuestro. */
export const STATUS_WEIGHT = .2;
export const MIX = { utility: .7, roll: .3 };
const ID = 'riven:calc';

/** Prepara el cálculo de un arma: la build de base, su daño y una función que mide cualquier Riven encima. */
export function meter(item, R, opts = {}) {
  const S = R.D.stats.weapons?.[item?.u], w = R.weapon(item); if (!w) return { why: TXT.weapon }; if (!S) return { why: TXT.noStats, blind: true };   // los Kitgun: sí llevan Riven, pero no hay datos de su daño
  // De un Zaw los datos solo traen los ataques de la punta: con eso alcanza para comparar estadísticas entre sí.
  const zaw = !S.damage && S.attacks?.[0]?.d, a0 = S.attacks?.[0], D = zaw ? { ...R.D, stats: { ...R.D.stats, weapons: { [item.u]: { ...S, damage: a0.d, total: sum(Object.values(a0.d)), critChance: a0.cc, critMult: a0.cm, status: a0.sc, fireRate: a0.fr, comboDuration: 5 } } } } : R.D;
  if (!zaw && !S.damage) return { why: TXT.noStats, blind: true };
  // En tu build, el Riven va donde ya había uno o en la primera ranura libre.
  const own = opts.build, had = own ? (own.slots || []).findIndex(s => /^riven:/.test(s?.mod)) : -1, at = opts.at ?? (had >= 0 ? had : undefined);
  if (own && at == null && !(own.slots || []).some(s => s?.kind === 'mod' && !s.mod)) return { why: TXT.noSlot };
  const isMelee = melee(w.type), on = { ...(isMelee && !own ? { combo: 12, statuses: 3 } : own?.cond || {}), ...(opts.stats?.on || {}), ...(opts.faction ? { faction: opts.faction } : {}) };
  const run = (slots, riven, extra) => weaponStats({ ...(own || {}), u: item.u, cond: undefined, rivens: riven ? { calc: riven } : {}, slots: riven ? place(slots, at) : slots }, item, D, { ...(opts.stats || {}), on: { ...on, ...extra } });
  const base = l => { const s = run(l, null); return s.ok ? { slots: l, s, m: measure(s, opts.mode) } : null; };
  let ref = null, tried = [];
  if (own) { ref = base((own.slots || []).map(s => (/^riven:/.test(s?.mod) ? { ...s, mod: null } : s))); if (ref) ref.id = 'refOwn'; }
  else {
    tried = RECIPES[w.type].map(([id, names]) => ({ id, ...base(names.flatMap(n => { const m = R.mods.get(n); return m ? [{ kind: 'mod', mod: m.u, rank: null, pol: null }] : []; })) })).filter(x => x.m);
    ref = [...tried].sort((x, y) => y.m.damage - x.m.damage)[0] || null;
    if (!ref && (ref = base([]))) ref.id = 'refBare';
  }
  if (!ref?.m || !(ref.m.damage > 0)) return { why: TXT.noStats, blind: true };
  const gain = (r, extra) => { const s = run(ref.slots, { rank: 8, ...r }, extra); return versus(measure(s, opts.mode), ref.m); };
  return { w, item, D, ref, tried, gain, run, modes: ref.s.modes.map((m, i) => ({ i, n: m.n, label: m.label, main: m.main })), info: () => ({ id: ref.id, n: TXT[ref.id], why: own ? TXT.refMine : tried.length ? say('refWhy', tried.length) : TXT.refNone,
    mods: ref.slots.filter(s => s?.mod).map(s => { const m = [...R.mods.values()].find(o => o.u === s.mod); return { u: s.mod, n: m?.n || s.mod }; }), tried: tried.map(t => ({ id: t.id, n: TXT[t.id], damage: tidy(t.m.damage, 1) })),
    assume: [...(own ? [] : [TXT.asRank, ...(isMelee ? [TXT.asMelee] : [])]), TXT.asDamage, ...(zaw ? [TXT.refZaw] : [])], damage: tidy(ref.m.damage, 1), procs: tidy(ref.m.procs, 2) }) };
}
/** El Riven va en su lugar: la ranura que se diga, la primera vacía o una más al final. */
function place(slots, at) {
  const i = at ?? slots.findIndex(s => s?.kind === 'mod' && !s.mod), mine = { kind: 'mod', pol: null, ...(i >= 0 ? slots[i] : {}), mod: ID, rank: 8 };
  return i >= 0 ? slots.map((s, j) => (j === i ? mine : s)) : [...slots, mine];
}
/** Daño por segundo (con recargas) más el de los estados, y estados por segundo. Un modo sin cadencia (golpe pesado) cuenta por golpe. */
function measure(s, mode) {
  const m = s.modes[mode ?? s.main] || s.modes[s.main], rate = m.sustained && m.avg ? m.sustained / m.avg : 1;
  const dots = sum(m.attacks, i => { const a = s.attacks[i]; return a.multishot * a.statusChance * sum(a.dots, d => d.p * d.total); });
  return { direct: m.avg * rate, dots: dots * rate, damage: (m.avg + dots) * rate, procs: m.procs * rate };
}
function versus(m, base) {
  const damage = (m.damage / base.damage - 1) * 100, procs = base.procs > 0 ? (m.procs / base.procs - 1) * 100 : 0;
  return { damage: tidy(damage, 2), procs: tidy(procs, 2), index: tidy(damage + STATUS_WEIGHT * procs, 2) };
}

/* ---------- qué le conviene a cada arma ---------- */
// Lo que el cálculo no ve: por qué, y cuánto molesta como mala (0 nada, 1 un poco, 2 mucho). Es criterio nuestro y solo desempata.
const UNSEEN = { range: ['nRange', 2], punchThrough: ['nPunch', 2], recoil: ['nHandle', 1], zoom: ['nHandle', 0], projectileSpeed: ['nHandle', 1], ammoMax: ['nAmmo', 1], ammoEfficiency: ['nAmmo', 1], holsterReload: ['nAmmo', 0], comboDuration: ['nCombo', 1], comboChance: ['nCombo', 1], initialCombo: ['nCombo', 1],
  heavyEfficiency: ['nHeavy', 0], heavyWindUp: ['nHeavy', 0], heavyDamage: ['nHeavy', 0], weakPointDamage: ['nWeak', 1], weakPointCritChance: ['nWeak', 1], finisherDamage: ['nMove', 0], slamDamage: ['nMove', 0], slideCrit: ['nMove', 0], parryAngle: ['nMove', 0], statusDuration: ['nTime', 1] };
const FACTION = { vsGrineer: 'grineer', vsCorpus: 'corpus', vsInfested: 'infested', vsOrokin: 'orokin', vsScaldra: 'scaldra', vsTechrot: 'techrot' };
const none = g => Math.abs(g.damage) < .005 && Math.abs(g.procs) < .005;
const noteOf = a => (FACTION[a.stat] ? ['nVs', 1] : UNSEEN[a.stat] || ['nNone', 0]);
export const midStat = (a, shape, good, w, R) => ({ k: a.slug, v: showOf(a, midOf(a, shape, 8, good, w, R), good) });
const pickMode = o => (o.mode ?? '') + '|' + (o.faction ?? '');

/** item: el objeto del catálogo, o el slug si no hay. blind: el arma existe, pero no hay datos de su daño. */
export function suggest(item, R, opts = {}) {
  const key = !opts.build && !opts.stats && opts.at == null ? `suggest:${item?.u}|${pickMode(opts)}` : null; if (key && R.memo.has(key)) return R.memo.get(key);
  const C = meter(item, R, opts); if (C.why) return { ok: false, why: C.why, ...(C.blind ? { blind: true } : {}) };
  const { w } = C, attrs = attrsFor(w, R), shape = '3+1', one = (a, good) => midStat(a, shape, good, w, R);
  const stats = attrs.filter(a => a.canBeBuff && !a.old && !a.rare).map(a => {
    const x = one(a, true), g = C.gain({ pos: [x], neg: null }), f = FACTION[a.stat], o = { k: a.slug, label: a.label, v: x.v, text: textOf(a, rawOf(a, x.v), true), spliced: a.isAdvancedTrait, ...g };
    return none(g) ? { ...o, unseen: true, note: TXT[noteOf(a)[0]], ...(f ? { only: { faction: f, damage: C.gain({ pos: [x], neg: null }, { faction: f }).damage } } : {}) } : o;
  }).sort((x, y) => y.index - x.index);
  const seen = stats.filter(s => !s.unseen), good = seen.filter(s => !s.spliced && s.index > 0).slice(0, 6), pos = l => l.map(s => ({ k: s.k, v: s.v }));
  // El mejor trío no siempre son las tres mejores sueltas: se prueban juntas.
  let best = null;
  for (let i = 0; i < good.length; i++) for (let j = i + 1; j < good.length; j++) for (let k = j + 1; k < good.length; k++) { const l = [good[i], good[j], good[k]], g = C.gain({ pos: pos(l), neg: null }); if (!best || g.index > best.g.index) best = { l, g }; }
  best ||= { l: good, g: good.length ? C.gain({ pos: pos(good), neg: null }) : { damage: 0, procs: 0, index: 0 } };
  const taken = new Set(best.l.map(s => s.k));
  const neg = attrs.filter(a => a.canBeCurse && !a.old && !a.rare && !taken.has(a.slug)).map(a => {
    const x = one(a, false), g = C.gain({ pos: pos(best.l), neg: x }), d = { damage: tidy(((100 + g.damage) / (100 + best.g.damage) - 1) * 100, 2), index: tidy(g.index - best.g.index, 2) }, hid = Math.abs(d.index) < .005, [note, care] = noteOf(a);
    return { k: a.slug, label: a.label, v: x.v, text: textOf(a, rawOf(a, x.v), false), ...d, helps: d.index > .005, unseen: hid, care: hid ? care : 0, ...(hid ? { note: TXT[note] } : {}) };
  }).sort((x, y) => (y.helps ? y.index : 0) - (x.helps ? x.index : 0) || (y.index - .5 * y.care) - (x.index - .5 * x.care) || x.care - y.care);
  const pick = neg[0], g = pick && !(pick.index < -.5 && !pick.helps) ? C.gain({ pos: pos(best.l), neg: { k: pick.k, v: pick.v } }) : best.g;
  const out = { ok: true, est: true, weapon: w.slug, ref: C.info(), modes: C.modes, stats: seen.filter(s => !s.spliced), spliced: seen.filter(s => s.spliced), unseen: stats.filter(s => s.unseen), best: { pos: best.l.map(s => ({ k: s.k, label: s.label, text: s.text })), neg: pick ? { k: pick.k, label: pick.label, text: pick.text } : null, gain: g }, neg };
  if (key) R.memo.set(key, out); return out;
}

/* ---------- calificación ---------- */
// Palabras de la calificación total. Criterio nuestro.
export const WORDS = [[85, 'w4'], [70, 'w3'], [50, 'w2'], [30, 'w1'], [-Infinity, 'w0']];
export function score(r, item, R, opts = {}) {
  const w = R.weapon(r?.weapon) || R.weapon(item), shape = shapeOf(r), rank = r?.rank ?? 8, P = possible({ ...r, weapon: w?.slug }, R); if (!w || !P.stats.length || !R.mults[shape]) return { ok: false, why: P.errs[0]?.why || TXT.weapon, errs: P.errs, stats: [], roll: null };
  const row = (s, helps = false) => ({ ...s, v: [...r.pos, r.neg][s.at === 3 ? r.pos.length : s.at].v, helps, roll: rollOf(w, [...r.pos, r.neg][s.at === 3 ? r.pos.length : s.at], { shape, good: s.good, rank, helps }, R) });
  // Con números imposibles no hay calificación: daría una nota inventada.
  const S = P.errs.length ? { ok: false, why: P.hint?.why || (P.errs.find(e => e.code !== 'range') || P.errs[0]).why } : suggest(item || w.slug, R, opts), flat = P.stats.map(s => row(s));
  if (!S.ok) return { ok: false, why: S.why, errs: P.errs, warns: P.warns, hint: P.hint, stats: flat, roll: P.errs.length ? null : Math.round(sum(flat, s => s.roll.pct) / flat.length) };
  const C = meter(item, R, opts), full = C.gain(r), rate = l => ({ pos: l.filter(s => s.good).map(s => ({ k: s.k, v: s.v })), neg: l.filter(s => !s.good).map(s => ({ k: s.k, v: s.v }))[0] || null });
  // Lo que aporta cada una: el Riven entero menos el Riven sin ella.
  const stats = flat.map(s => {
    const g = C.gain(rate(flat.filter(o => o !== s))), add = { damage: tidy(((100 + full.damage) / (100 + g.damage) - 1) * 100, 2), index: tidy(full.index - g.index, 2) }, a = attrOf(w, s.k, R), hid = Math.abs(add.index) < .005, out = s.good || !(add.index > .005) ? s : row(s, true);
    return { ...out, ...add, unseen: hid, ...(hid ? { note: TXT[noteOf(a)[0]] } : {}) };
  });
  const mid = C.gain({ pos: P.stats.filter(s => s.good).map(s => midStat(attrOf(w, s.k, R), shape, true, w, R)), neg: r.neg ? midStat(attrOf(w, r.neg.k, R), shape, false, w, R) : null });
  const top = S.best.gain.index, utility = top > 0 ? clamp(mid.index / top * 100, 0, 100) : 0, weight = stats.map(s => Math.abs(s.index)), all = sum(weight);
  const roll = sum(stats, (s, i) => s.roll.pct * (all > .01 ? weight[i] / all : 1 / stats.length)), total = Math.round(MIX.utility * utility + MIX.roll * roll), blind = stats.filter(s => s.unseen);
  return { ok: true, est: true, total, word: TXT[WORDS.find(([from]) => total >= from)[1]], utility: Math.round(utility), roll: Math.round(roll), gain: full, best: S.best, ref: S.ref, shape, stats: stats.map((s, i) => ({ ...s, weight: all > .01 ? tidy(weight[i] / all, 3) : tidy(1 / stats.length, 3) })), errs: P.errs, warns: P.warns, hint: P.hint,
    why: [say(opts.build ? 'sGainOwn' : 'sGain', pctText(full.damage), pctText(full.procs)), say('sBest', `${Math.round(utility)}${NB}%`), TXT.sRoll, ...(blind.length ? [say('sUnseen', blind.map(s => s.label).join(', '))] : []), say('sMix', `${MIX.utility * 100}${NB}%`, `${MIX.roll * 100}${NB}%`)] };
}

/* ---------- comparar dos ---------- */
/** opts: { item, build, mode, faction, at: ranura }. Los dos se miden a rango 8 para que un Riven sin subir no pierda por eso. */
export function compare(a, b, { item, build = null, ...opts } = {}, R) {
  const w = R.weapon(a?.weapon) || R.weapon(item), side = r => new Map([...(r?.pos || []).map(x => [x, true]), ...(r?.neg ? [[r.neg, false]] : [])].flatMap(([x, good]) => { const t = attrOf(w, x.k, R); return t ? [[t.slug + (good ? '+' : '-'), { a: t, good, raw: rawOf(t, x.v), v: x.v, text: textOf(t, rawOf(t, x.v), good), roll: rollOf(w, x, { shape: shapeOf(r), good, rank: r.rank ?? 8 }, R) }]] : []; }));
  const A = side(a), B = side(b), cell = x => (x ? { v: x.v, text: x.text, roll: x.roll } : null);
  const rows = [...new Set([...A.keys(), ...B.keys()])].map(k => { const x = A.get(k), y = B.get(k), { a: t, good } = x || y, d = (x?.raw || 0) - (y?.raw || 0); return { k: t.slug, label: t.label, good, a: cell(x), b: cell(y), better: Math.abs(d) < 1e-6 ? null : d > 0 === good ? 'a' : 'b' }; }).sort((x, y) => y.good - x.good);
  const low = [a, b].some(r => (r?.rank ?? 8) < 8); if (!item) return { rows, low, inBuild: null };
  const C = meter(item, R, { ...opts, build }); if (C.why) return { rows, low, inBuild: { ok: false, why: C.why } };
  const ga = C.gain({ ...a, rank: 8 }), gb = C.gain({ ...b, rank: 8 }), x = 100 + ga.damage, y = 100 + gb.damage, diff = (Math.max(x, y) / Math.min(x, y) - 1) * 100, better = diff < 1 ? null : x > y ? 'a' : 'b', dmg = g => tidy(C.ref.m.damage * (1 + g.damage / 100), 1);
  return { rows, low, inBuild: { ok: true, est: true, ref: C.info(), a: { ...ga, total: dmg(ga) }, b: { ...gb, total: dmg(gb) }, without: tidy(C.ref.m.damage, 1), diff: tidy(diff, 1), better, text: better ? say('better', TXT[better === 'a' ? 'first' : 'second'], pctText(diff).slice(1)) : TXT.equal } };
}

/* ---------- Warframe Market ---------- */
export const ADS_MAX = 100;   // lo que devuelve Market por búsqueda
export const ENOUGH = { ads: 8, sim: 60 };
const SLUG = /^[a-z0-9_()-]{1,120}$/, STAT_SLUG = /^(?=.{1,120}$)[a-z0-9_]+(?:_\/_[a-z0-9_]+)*$/;
/** Las búsquedas, de lo más parecido a lo más general. first: tus estadísticas de más a menos útiles (salen de score), para soltar primero la que menos importa. */
export function searchSteps(r, R, first = []) {
  const w = R.weapon(r?.weapon); if (!w || !SLUG.test(w.slug)) return [];
  const l = (r.pos || []).map(x => attrOf(w, x.k, R)).filter(a => a && STAT_SLUG.test(a.slug)).slice(0, 3), at = a => { const i = first.indexOf(a.slug); return i < 0 ? 99 : i; }; l.sort((x, y) => at(x) - at(y));
  const sets = l.length === 3 ? [l, [l[0], l[1]], [l[0], l[2]], [l[1], l[2]], [l[0]], []] : l.length === 2 ? [l, [l[0]], [l[1]], []] : l.length ? [l, []] : [[]];
  return sets.map((s, i) => ({ stats: s.map(a => a.slug), path: `v1/auctions/search?type=riven&weapon_url_name=${w.slug}${s.length ? '&positive_stats=' + s.map(a => a.slug).join(',') : ''}&sort_by=price_asc`, text: !s.length ? TXT.mWeapon : !i ? TXT.mAll : say('mSome', s.map(a => a.label).join(', ')) }));
}
/** ¿Esa respuesta llegó al tope? Entonces solo son los más baratos, y priceSummary lo tiene que decir. */
export const isCut = data => (data?.payload?.auctions?.length || 0) >= ADS_MAX;
/** ¿Ya hay bastantes parecidos de venta directa para no buscar más? */
export const enough = ads => ads.filter(a => a.direct && a.sim >= ENOUGH.sim).length >= ENOUGH.ads;
const int = v => (Number.isFinite(v) && v >= 0 && v < 1e9 ? Math.floor(v) : null), str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
/** De la respuesta de Market a anuncios con el Riven en nuestro formato (v a rango 8). Lo raro o cerrado se descarta. */
export function cleanAds(data, R) {
  const list = data?.payload?.auctions ?? data?.auctions ?? data; if (!Array.isArray(list)) return [];
  return list.flatMap(x => {
    const it = x?.item, w = it?.type === 'riven' && R.weapon(it.weapon_url_name); if (!w || typeof x.id !== 'string' || x.closed || x.private || x.visible === false || !Array.isArray(it.attributes)) return [];
    const l = it.attributes.slice(0, 5).map(o => ({ a: attrOf(w, o?.url_name, R), good: !!o?.positive, v: Number(o?.value) })); if (!l.length || l.some(o => !o.a || !Number.isFinite(o.v))) return [];
    const pos = l.filter(o => o.good), neg = l.filter(o => !o.good); if (pos.length < 2 || pos.length > 3 || neg.length > 1) return [];
    // El vendedor escribe los números a mano: unos ponen los de su rango y otros los de rango 8.
    const said = clamp(int(it.mod_rank) ?? 8, 0, 8), shape = `${pos.length}+${neg.length}`, at = k => l.map(o => ({ ...o, raw: rawOf(o.a, o.v) * 9 / (k + 1) })), ok = (k, old) => fits(at(k), shape, k, k, w, R, old);
    const real = ok(said) ? said : ok(8) ? 8 : null, old = real === null && (ok(said, true) || ok(8, true)), use = real ?? said, st = o => ({ k: o.a.slug, v: toRank8(o.v, use, o.a, o.good) });
    return [{ id: x.id.slice(0, 40), weapon: w.slug, riven: { weapon: w.slug, pos: pos.map(st), neg: neg[0] ? st(neg[0]) : null, rank: said, pol: POLS.includes(it.polarity) ? it.polarity : null, name: str(it.name, 40) }, fits: real !== null, old, rank: int(it.mod_rank) === null ? null : said, seen: use,   // rank: lo que dice el anuncio; seen: el rango en el que están escritos sus números
      direct: x.is_direct_sell === true, price: int(x.buyout_price), start: int(x.starting_price), bid: int(x.top_bid), rerolls: int(it.re_rolls), mr: int(it.mastery_level), owner: str(x.owner?.ingame_name, 60), rep: int(x.owner?.reputation) ?? 0, st: str(x.owner?.status, 12), on: ['ingame', 'online'].includes(x.owner?.status), updated: Date.parse(x.updated) || null }];
  });
}
// De qué se compone el parecido. Criterio nuestro: lo que no se sepa de tu Riven (rerolls, polaridad) no cuenta.
export const SIM = { stats: 50, value: 20, neg: 15, pol: 5, rerolls: 10 };
export function similarity(ad, r, R) {
  const w = R.weapon(r?.weapon) || R.weapon(ad?.weapon), look = x => new Map((x?.pos || []).flatMap(o => { const a = attrOf(w, o.k, R); return a ? [[a.slug, rawOf(a, o.v)]] : []; })), A = look(ad.riven), B = look(r), same = [...B.keys()].filter(k => A.has(k));
  const na = attrOf(w, ad.riven.neg?.k, R)?.slug, nb = attrOf(w, r?.neg?.k, R)?.slug, close = (x, y) => 1 - Math.min(1, Math.abs(x - y) / Math.max(x, y, 1e-9) / .25);
  const parts = { stats: same.length / (new Set([...A.keys(), ...B.keys()]).size || 1), value: ad.fits && same.length ? sum(same, k => close(A.get(k), B.get(k))) / same.length : 0, neg: na === nb ? 1 : !na || !nb ? .4 : .3,
    ...(r?.pol && ad.riven.pol ? { pol: low(r.pol) === ad.riven.pol ? 1 : 0 } : {}), ...(Number.isFinite(r?.rerolls) && ad.rerolls !== null ? { rerolls: 1 - Math.min(1, Math.abs(r.rerolls - ad.rerolls) / 25) } : {}) };
  const keys = Object.keys(parts), sim = sum(keys, k => SIM[k] * parts[k]) / sum(keys, k => SIM[k]) * 100;
  return { sim: Math.round(sim), parts: Object.fromEntries(keys.map(k => [k, tidy(parts[k], 2)])), same, missing: [...B.keys()].filter(k => !A.has(k)), extra: [...A.keys()].filter(k => !B.has(k)) };
}
export function rankAds(ads, r, R) {
  return [...new Map(ads.map(a => [a.id, a])).values()].map(a => ({ ...a, ...similarity(a, r, R) })).sort((x, y) => y.sim - x.sim || y.on - x.on || (x.price ?? 1e9) - (y.price ?? 1e9));
}
/** Cuantil con interpolación de una lista ya en orden. */
const quant = (l, q) => { if (!l.length) return null; const i = (l.length - 1) * q, a = Math.floor(i), v = l[a] + ((l[a + 1] ?? l[a]) - l[a]) * (i - a); return Math.round(v); };
const TOY = .05;   // un precio menor al 5 % del de en medio es de adorno («1 platino, haz tu oferta»). Criterio nuestro
/**
 * Resumen honesto de precios: venta directa por un lado y subastas por otro, y un rango (nunca un precio único) con cuántos anuncios lo sostienen.
 * ads: de rankAds (se usan los de parecido ≥ min) o de cleanAds (todos). cut: alguna búsqueda llegó al tope de Market: solo son los más baratos, y la confianza nunca es buena.
 */
export function priceSummary(ads, { min = ENOUGH.sim, cut = false } = {}) {
  const use = (ads || []).filter(a => a.sim == null || a.sim >= min), num = f => use.filter(f), prices = l => l.map(a => a.price).filter(v => v > 0).sort((x, y) => x - y), direct = num(a => a.direct && a.price > 0), bids = num(a => !a.direct), P = prices(direct), any = !!ads?.length && ads.every(a => a.sim == null), T = k => (any ? 'a' : 'p') + k, floor = P.length >= 5 ? quant(P, .5) * TOY : 0, real = P.filter(v => v >= floor), toys = P.length - real.length, on = prices(direct.filter(a => a.on)), onReal = on.filter(v => v >= floor), B = prices(bids), n = P.length;
  const open = bids.map(a => a.bid ?? a.start).filter(v => v !== null).sort((x, y) => x - y), range = n >= 5 ? { low: quant(P, .25), high: quant(P, .75), n } : null;   // la mitad de en medio: fuera quedan los precios de adorno (1 platino, «haz tu oferta»)
  return { est: true, n: use.length, sellers: new Set(use.map(a => a.owner)).size, cut, any, direct: { n, toys, min: real[0] ?? null, median: quant(P, .5), online: on.length, onlineMin: onReal[0] ?? null }, auctions: { n: bids.length, online: bids.filter(a => a.on).length, bidMin: open[0] ?? null, withBuyout: B.length, buyoutMin: B[0] ?? null, buyoutMedian: quant(B, .5) },
    range, trust: n >= 15 && !cut && !any ? 'high' : n >= 5 ? 'mid' : 'low', text: [range ? say(T(cut ? 'Cheap' : 'Range'), range.low, range.high, n) : n > 1 ? say(T('Few'), n) : n ? TXT[T('One')] : TXT[T('None')], ...(toys ? [say('pToy', toys)] : []), ...(n ? [TXT.pAsk] : []), ...(cut ? [TXT.pCut] : [])] };
}
