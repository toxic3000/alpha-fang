// Probabilidades antes de ciclar un Riven: qué puede salir, si vale la pena, cuánta Kuva pide una meta, con y sin Lock Trait, y Riven Splicing.
// Sin pantalla, sin red y sin guardar nada. Las reglas y su fuente están en docs/rivens-reglas.md; R sale de makeRivens (riven-core.js).
//
// O = makeOdds(r, objeto, R, opts)      r = el Riven de siempre, o { weapon } si aún no hay Riven. → { ok: false, why } si no se conoce el arma
//   opts = { done: ciclos que ya lleva (si no, r.rerolls o 0), shapes: { '2+0': .25, … } probabilidad de cada forma, drop: true = quitar la traba del rasgo unido,
//            include / exclude: [slugs] para corregir a mano qué puede salir, y mode, faction, build, stats, at como en score() }
//   O.pool → { good, bad, doubt: [{ k, label, in, why }] }       O.notes → supuestos, para tenerlos a la vista       O.cur → { score, damage, shape, stats } o null
//   O.stats() → [{ k, label, good: P, bad: P, has: 'good' | 'bad' | null, keep: P | null }]   por estadística; keep = que te vuelva a salir del mismo lado sin trabarla
//   O.wish({ want: [slugs], need, neg }) → { …P, levels: [al menos 1, 2, 3], why? }     neg = 'any' | 'none' | { ok: [slugs], none: true }
//   O.cycle({ metric: 'score' | 'damage', margin }) → { better: P, same: P, worse: P, mid, groups, margin, … }     un ciclo contra el Riven actual
//   O.goal(meta, { lock: at }) → { …P, met, effort }           meta = { kind: 'better', metric, margin } | { kind: 'score', min } | { kind: 'damage', min } | { kind: 'wish', want, need, neg }
//   O.budget(meta, kuva, { lock }) → { …P, cycles, kuva }      al revés: con esa Kuva, qué probabilidad hay
//   O.after(n, { metric }) → { p10, p25, p50, p75, p90 }       el mejor que tendrías tras n ciclos, conservando siempre el que más convenga
//   O.locks(meta) → { rows: [sin traba, cada rasgo y, si gasta menos, LATER (solo para un deseo: obliga a soltar el Riven de hoy)], best, why, sure }           O.splices(meta) → { list, why }        O.spliceFor(k) → qué dos rasgos juntar
//   O.later(meta) → { how, stats, shapes, free: P, locked, effort } o null         ciclar sin traba, trabar en cuanto salga algo que sirva y seguir. En las demás funciones se pide con lock: LATER
//   O.advise(meta, { kuva }) → { act: 'cycle' | 'keep', close, short, chance: P, lock, why, flips, sens, need }     con esa Kuva, la opción que da más probabilidad
//   P = { p, text, one, by: { forma: probabilidad si sale esa forma } }       text ya viene redondeado: «12 %», «menos de 0.1 %»
//   Para no congelar la pantalla: await inSlices(O.steps(meta), { alive }) y luego se pregunta; sin eso cada función calcula lo que le falte en el momento.
//
// Cómo se calcula: las combinaciones se cuentan todas, una por una (exacto con esos supuestos). El daño de cada combinación sale de weaponStats con tiradas medias, y la
// tirada (0.9 a 1.1, pareja) se suma con su fórmula exacta suponiendo que el aporte de cada rasgo crece en línea recta en ese margen. ERR = cuánto se aparta de una simulación.
import { attrsFor, possible, score, suggest, rollOf, shapeOf, meter, attrOf, midStat, STATUS_WEIGHT, MIX, WORDS, TXT as CORE } from './riven-core.js';

/* ---------- textos ---------- */
const T = {
  less: ['menos de {1}', 'less than {1}'], more: ['más de {1}', 'more than {1}'], one: ['1 de cada {1}', '1 in {1}'], about: ['unos {1}', 'about {1}'], about1: ['1 ciclo', '1 cycle'], cycles: ['{1} ciclos', '{1} cycles'], kuva: ['{1} de Kuva', '{1} Kuva'],
  // supuestos
  aShapes: ['Estimación: el juego no publica qué tan seguido sale cada forma. Se supone {1}.', 'Estimate: the game does not publish how often each layout rolls. This assumes {1}.'], aEven: ['1 de cada 4 para cada una', '1 in 4 for each'],
  aEqual: ['También se supone que todas las estadísticas posibles salen igual de seguido: tampoco hay un dato publicado.', 'It also assumes every possible stat rolls equally often: there is no published figure for that either.'],
  aRoll: ['Cada número cae entre 90 % y 110 % de su base; se supone que todos los valores de ese margen salen igual de seguido.', 'Each number lands between 90% and 110% of its base; this assumes every value in that range is equally likely.'],
  aCount: ['Se supone que cada ciclo sube el costo aunque te quedes con el anterior.', 'This assumes every cycle raises the cost even if you keep the previous version.'],
  aKeep: ['Tras cada ciclo puedes quedarte con el anterior: no arriesgas el Riven, solo la Kuva.', 'After each cycle you can keep the previous version: you risk only the Kuva, not the Riven.'],
  aFixed: ['Con un rasgo trabado o unido, la cantidad de buenas y malas no cambia.', 'With a locked or spliced trait, the number of positives and negatives does not change.'],
  dPhys: ['{1} se decide por cuánto de ese daño tiene el arma, y esa regla tiene excepciones.', '{1} depends on how much of that damage the weapon has, and that rule has exceptions.'], dNoData: ['No hay datos de esta arma para saber si {1} puede salir: se cuenta como posible.', 'There is no data on this weapon to tell whether {1} can roll: it is counted as possible.'],
  dShot: ['{1} no sale en armas de impacto inmediato, según guías de jugadores.', '{1} does not roll on hit-scan weapons, according to player guides.'], dMix: ['Esta arma mezcla disparos inmediatos y proyectiles: se cuenta que {1} sí puede salir.', 'This weapon mixes hit-scan shots and projectiles: {1} is counted as possible.'],
  // metas
  noCur: ['Hace falta un Riven con sus números para comparar.', 'A Riven with its numbers is needed to compare.'], noWish: ['Elige al menos una estadística.', 'Choose at least one stat.'],
  wUnknown: ['{1} no puede salir como buena en esta arma.', '{1} cannot roll as a positive on this weapon.'], wSplice: ['{1} solo se consigue con Riven Splicing, no al ciclar.', '{1} only comes from Riven Splicing, not from cycling.'], wMany: ['Un Riven tiene tres buenas como máximo.', 'A Riven has three positives at most.'],
  never: ['Así no se puede llegar a esa meta, sin importar cuánto cicles.', 'That goal cannot be reached this way, no matter how much you cycle.'], met: ['Tu Riven ya cumple esa meta.', 'Your Riven already meets that goal.'],
  effort: ['La mitad de las veces se logra en {1} o menos ({2}); 9 de cada 10, en {3} o menos ({4}).', 'Half the time it takes {1} or fewer ({2}); 9 times out of 10, {3} or fewer ({4}).'],
  // traba
  lNone: ['Sin traba', 'No lock'], lDouble: ['Cada ciclo cuesta el doble, pero la probabilidad sube de {1} a {2}: en promedio gastas menos Kuva.', 'Each cycle costs twice as much, but the chance goes from {1} to {2}: on average you spend less Kuva.'],
  lMeh: ['La probabilidad pasa de {1} a {2}, pero cada ciclo cuesta el doble: en promedio gastas más Kuva.', 'The chance goes from {1} to {2}, but each cycle costs twice as much: on average you spend more Kuva.'], lTie: ['Cada ciclo cuesta el doble y la probabilidad pasa de {1} a {2}: en promedio gastas casi lo mismo.', 'Each cycle costs twice as much and the chance goes from {1} to {2}: on average you spend almost the same.'],
  lBad: ['La probabilidad baja de {1} a {2} y además cada ciclo cuesta el doble.', 'The chance drops from {1} to {2} and each cycle also costs twice as much.'], lNever: ['Con este rasgo trabado y la forma {1} no se puede llegar a esa meta.', 'With this trait locked and the {1} layout, that goal cannot be reached.'], lOnly: ['Sin esta traba no se puede llegar a esa meta.', 'Without this lock, that goal cannot be reached.'],
  lNeg: ['Herramientas de jugadores dan por posible trabar la mala; ninguna nota oficial lo confirma.', 'Player tools assume the negative can be locked; no official note confirms it.'], lBest: ['Lo que menos Kuva gasta en promedio es trabar {1}.', 'Locking {1} spends the least Kuva on average.'], lFree: ['Lo que menos Kuva gasta en promedio es ciclar sin traba.', 'Cycling without a lock spends the least Kuva on average.'],
  lEasy: ['Trabar gasta casi lo mismo; sin traba es más sencillo.', 'Locking spends almost the same; cycling without a lock is simpler.'], lNear: ['Otra opción gasta casi lo mismo, pero trabar {1} desde ahora es más sencillo.', 'Another option spends almost the same, but locking {1} right away is simpler.'],
  // trabar en cuanto salga algo que sirva
  gName: ['Trabar en cuanto salga', 'Lock once it rolls'], gBest: ['Con lo que trae hoy no conviene trabar nada: lo que menos Kuva gasta en promedio es ciclar sin traba y trabar en cuanto salga lo que sirve.', 'With what it has today, no lock is worth it: cycling without a lock and locking once something useful rolls spends the least Kuva on average.'],
  gLose: ['Para trabarla te quedas con ese Riven: pierdes el que tienes hoy.', 'To lock it you keep that Riven: you lose the one you have today.'], gRisk: ['Gasta menos, {1} en promedio, quedarte con otro que traiga algo bueno y trabarlo. No se recomienda: perderías el que tienes hoy antes de lograr uno mejor.', 'Keeping another one that brings something good and locking it spends less, {1} on average. It is not recommended: you would lose the one you have today before getting a better one.'],
  lKeep: ['Sin arriesgar el que tienes, lo que menos Kuva gasta en promedio es ciclar sin traba.', 'Without risking the one you have, cycling without a lock spends the least Kuva on average.'], lKeepBest: ['Sin arriesgar el que tienes, lo que menos Kuva gasta en promedio es trabar {1}.', 'Without risking the one you have, locking {1} spends the least Kuva on average.'],
  gHow: ['Cicla sin traba hasta que salga {1}. Entonces quédate con ese Riven, traba esa estadística y sigue ciclando.', 'Cycle without a lock until you roll {1}. Then keep that Riven, lock that stat and keep cycling.'], gIn: ['Cicla sin traba hasta que salga {1} en un Riven {2}. Entonces quédate con él, traba esa estadística y sigue ciclando.', 'Cycle without a lock until you roll {1} on a Riven {2}. Then keep it, lock that stat and keep cycling.'],
  gWant: ['una de las que buscas', 'one of the ones you’re after'], gAny: ['alguna de estas: {1}', 'any of these: {1}'], gEach: ['{1}; ya trabada, {2}', '{1}; once locked, {2}'],
  g3: ['de 3 buenas', 'with 3 positives'], g2: ['de 2 buenas', 'with 2 positives'], gN0: ['sin mala', 'without a negative'], gN1: ['con mala', 'with a negative'], g20: ['de 2 buenas y sin mala', 'with 2 positives and no negative'], g21: ['de 2 buenas y con mala', 'with 2 positives and a negative'], g30: ['de 3 buenas y sin mala', 'with 3 positives and no negative'], g31: ['de 3 buenas y con mala', 'with 3 positives and a negative'],
  gNo20: ['que no sea de 2 buenas sin mala', 'other than 2 positives without a negative'], gNo21: ['que no sea de 2 buenas con mala', 'other than 2 positives with a negative'], gNo30: ['que no sea de 3 buenas sin mala', 'other than 3 positives without a negative'], gNo31: ['que no sea de 3 buenas con mala', 'other than 3 positives with a negative'],
  lFlip: ['Si las formas salieran con otra frecuencia, podría convenir otra opción.', 'If layouts rolled at a different rate, another option could be better.'],
  // unión
  sHas: ['Este Riven ya tiene un rasgo unido y solo cabe uno. Para otra unión hay que quitar su traba y ciclarlo hasta que cambie.', 'This Riven already has a spliced trait and only one fits. For another splice, remove its lock and cycle until it changes.'], sNone: ['Con estos rasgos no se puede hacer ninguna unión.', 'No splice is possible with these traits.'],
  sCost: ['Gasta un Riven Splicer. No hay una fuente que diga si además cuesta Kuva o suma un ciclo.', 'It uses one Riven Splicer. No source says whether it also costs Kuva or adds a cycle.'], sGood: ['Se gastan {1} y {2}; quedan {3} y una estadística buena al azar.', 'It uses up {1} and {2}, leaving {3} and one random positive.'], sBad: ['Se gastan {1} y {2}; quedan {3} y una estadística mala al azar.', 'It uses up {1} and {2}, leaving {3} and one random negative.'],
  sRoll: ['No hay una fuente que diga qué tirada hereda cuando se gasta la mala: se usa la de la buena.', 'No source says which roll it inherits when the negative is used up: the positive’s roll is used here.'], sHold: ['Después el rasgo unido se conserva al ciclar sin pagar el doble.', 'Afterwards the spliced trait is kept while cycling without paying double.'], sPair: ['Junta {1} y {2} en el mismo Riven.', 'Get {1} and {2} on the same Riven.'], sTwo: ['Ya tienes las dos.', 'You already have both.'], sHalf: ['Ya tienes {1}: falta {2}.', 'You already have {1}: {2} is missing.'],
  // consejo
  vGo: ['Con {1} hay {2} de probabilidad de lograrlo.', 'With {1} there is a {2} chance of getting it.'], vGoN: ['Con lo que cuestan 10 ciclos sin traba ({1}) hay {2} de probabilidad de lograrlo.', 'With what 10 cycles without a lock cost ({1}) there is a {2} chance of getting it.'], vEach: ['Trabando {1}, la probabilidad en cada ciclo es de {2}; sin traba, de {3}.', 'With {1} locked, the chance per cycle is {2}; without a lock, {3}.'],
  vHow: ['La cuenta supone trabar {1}, que es lo que menos gasta.', 'This assumes locking {1}, which spends the least.'], vMost: ['La cuenta supone trabar {1}: con esa Kuva es lo que da más probabilidad.', 'This assumes locking {1}: with that Kuva it gives the best chance.'], vFree: ['La cuenta supone ciclar sin traba: con esa Kuva es lo que da más probabilidad.', 'This assumes cycling without a lock: with that Kuva it gives the best chance.'],
  vShort: ['Con {1} no alcanza para un ciclo: el siguiente cuesta {2}.', '{1} is not enough for one cycle: the next one costs {2}.'], vRule: ['Se recomienda ciclar si esa probabilidad llega a {1}. Es un criterio nuestro.', 'Cycling is recommended when that chance reaches {1}. This is our own rule.'], vClose: ['Está muy parejo: cualquiera de las dos es razonable.', 'It is very close: either choice is reasonable.'],
  fKuva: ['Cambiaría si gastas {1} o más.', 'This would change if you spend {1} or more.'], fKuvaLess: ['Cambiaría si gastas menos de {1}.', 'This would change if you spend less than {1}.'], fShape: ['Cambiaría si {1}: la probabilidad sería de {2}.', 'This would change if {1}: the chance would be {2}.'], fHold: ['No cambia aunque las formas salgan con otra frecuencia: entre {1} y {2}.', 'It does not change even if layouts roll at a different rate: between {1} and {2}.'], fLock: ['Con la traba la forma no cambia, así que no depende de qué tan seguido sale cada una.', 'With the lock the layout does not change, so it does not depend on how often each one rolls.'], fFree: ['Si las formas salieran con otra frecuencia, podría convenir ciclar sin traba.', 'If layouts rolled at a different rate, cycling without a lock could be better.'],
  s2: ['las formas de dos buenas salieran 3 de cada 4 veces', 'two-positive layouts rolled 3 times out of 4'], s3: ['las formas de tres buenas salieran 3 de cada 4 veces', 'three-positive layouts rolled 3 times out of 4'], n0: ['las formas sin mala salieran 3 de cada 4 veces', 'layouts without a negative rolled 3 times out of 4'], n1: ['las formas con mala salieran 3 de cada 4 veces', 'layouts with a negative rolled 3 times out of 4'],
};
export const TXT = Object.fromEntries(Object.entries(T).map(([k, [es]]) => [k, es]));
export const TXT_EN = Object.fromEntries(Object.values(T));
const say = (k, ...a) => TXT[k].replace(/\{(\d)\}/g, (_, n) => a[n - 1] ?? '');

/* ---------- reglas (docs/rivens-reglas.md) ---------- */
export const KUVA = [900, 1000, 1200, 1400, 1700, 2000, 2350, 2750, 3150, 3500], LOCK_MULT = 2;
export const kuvaOf = (done, mult = 1) => KUVA[Math.min(Math.max(0, Math.floor(done) || 0), KUVA.length - 1)] * mult;
export const SHAPES = { '2+0': .25, '2+1': .25, '3+0': .25, '3+1': .25 };
/** Otras frecuencias inventadas a propósito para ver si el consejo aguanta; no son datos. */
export const SENS = [['s2', { '2+0': .375, '2+1': .375, '3+0': .125, '3+1': .125 }], ['s3', { '2+0': .125, '2+1': .125, '3+0': .375, '3+1': .375 }], ['n0', { '2+0': .375, '2+1': .125, '3+0': .375, '3+1': .125 }], ['n1', { '2+0': .125, '2+1': .375, '3+0': .125, '3+1': .375 }]];
/** «Parecido»: hasta 3 puntos de calificación, o hasta 3 % de daño, de diferencia con el actual. Criterio nuestro. */
export const SAME = { score: 3, damage: 3 };
/** «lock: LATER»: sin traba hasta que salga algo que sirva, y desde ahí con esa traba. */
export const LATER = 'later';
/** Se recomienda ciclar si con lo que cuestan 10 ciclos hay al menos 50 % de lograr la meta. Criterio nuestro. */
export const ADVICE = { cycles: 10, chance: .5, close: .08 };
/** Margen que se dice: 2 puntos de cada 100. Contra 200,000 Rivens al azar por arma, medidos con score() en 8 armas (24-dic-2026), «mejor que el tuyo» se apartó 0.25 puntos como máximo y cualquier otro corte, 1.2; salvo cortes de daño pegados a 0 %, donde muchas combinaciones dan lo mismo y puede llegar a 3. */
export const ERR = .02;
const PAIRS = [['gas', 'toxin', 'heat'], ['corrosive', 'toxin', 'electricity'], ['viral', 'toxin', 'cold'], ['radiation', 'heat', 'electricity'], ['blast', 'heat', 'cold'], ['magnetic', 'electricity', 'cold'], ['vsOrokin', 'vsCorpus', 'vsGrineer'], ['vsTechrot', 'vsCorpus', 'vsInfested'], ['vsScaldra', 'vsInfested', 'vsGrineer']];
const GUN = [['weakPointDamage', 'damage', 'zoom'], ['weakPointDamage', 'damage', 'multishot'], ['weakPointCritChance', 'critChance', 'zoom'], ['weakPointCritChance', 'critChance', 'multishot'], ['ammoEfficiency', 'magazine', 'reloadSpeed'], ['ammoEfficiency', 'recoil', 'ammoMax'], ['holsterReload', 'ammoMax', 'reloadSpeed'], ['holsterReload', 'ammoMax', 'magazine'], ['statusDamage', 'damage', 'statusChance']];
const MELEE = [['heavyDamage', 'heavyEfficiency', 'comboChance'], ['heavyWindUp', 'heavyEfficiency', 'comboDuration'], ['parryAngle', 'fireRate', 'range'], ['slamDamage', 'damage', 'fireRate'], ['statusDamage', 'damage', 'statusChance']];
/** Las uniones de esa arma: [{ k, a, from: [atributo, atributo] }]. */
export function recipes(weapon, R) {
  const l = attrsFor(weapon, R), type = R.weapon(weapon)?.type, at = s => l.find(a => a.stat === s && a.canBeBuff);
  return [...PAIRS, ...(type === 'melee' || type === 'zaw' ? MELEE : GUN)].flatMap(([to, x, y]) => { const a = at(to), p = [at(x), at(y)]; return a?.isAdvancedTrait && p.every(Boolean) ? [{ k: a.slug, a, from: p }] : []; });
}

/* ---------- números con redondeo sensato ---------- */
const NB = '\u00a0', sum = l => l.reduce((n, x) => n + x, 0), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sig = (v, n = 2) => { const e = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) + 1 - n); return Math.round(v / e) * e; };
const commas = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
export function pctOf(p) {
  if (!(p > 0)) return `0${NB}%`; if (p >= 1 - 1e-9) return `100${NB}%`; if (p < .001) return say('less', `0.1${NB}%`); if (p > .999) return say('more', `99.9${NB}%`);
  const v = p * 100; return `${v < 9.95 || v > 99 ? Math.round(v * 10) / 10 : Math.round(v)}${NB}%`;
}
/** Lo que se logra con varios ciclos, o lo que sale de una estimación, nunca es seguro: no se dice «100 %». sure: de verdad no puede cambiar. */
export const chanceOf = (p, sure = false) => pctOf(sure ? p : Math.min(p, .9995));
export const oneIn = p => (p > 0 && p <= .5 ? say('one', commas(sig(1 / p))) : null);
export const cyclesText = n => (n === 1 ? TXT.about1 : say('cycles', n <= 20 ? n : say('about', commas(sig(n)))));
export const kuvaText = n => say('kuva', n < 10000 ? commas(n) : say('about', commas(sig(n))));
/** La cantidad que tú escribiste: tal cual, sin «unos» ni redondeo. */
export const kuvaExact = n => say('kuva', commas(n));

/* ---------- qué puede salir ---------- */
const PHYS = { impact: 1, puncture: 1, slash: 1 }, HIT = /^hit-?scan$/i;
/** Lo que se sabe del arma base y de todas sus variantes, para decidir los casos dudosos. */
function poolOf(w, R, { include = [], exclude = [] }) {
  const items = [...R.itemsOf(w.slug)].sort((a, b) => a.n.length - b.n.length), S = i => i && R.D.stats.weapons?.[i.u], base = S(items.find(i => i.u === w.u)) || S(items[0]), first = base?.attacks?.find(a => a.d)?.d || base?.damage, all = first ? sum(Object.values(first)) : 0;
  const shots = items.flatMap(i => S(i)?.attacks || []).filter(a => a.t && a.t !== 'AoE' && !/incarnon/i.test(a.n)), hit = shots.filter(a => HIT.test(a.t)).length, doubt = [], has = (l, a) => l.includes(a.slug) || l.includes(a.tag);
  const list = attrsFor(w, R).filter(a => {
    if (a.isAdvancedTrait || has(exclude, a)) return false; let ok = !a.old;
    const ask = (why, v) => { doubt.push({ k: a.slug, label: a.label, in: v || has(include, a), why: say(why, a.label) }); return v; };
    // Daño físico: 25 % del primer ataque del arma base. Es la lectura que mejor cuadra con lo que otros han observado; si las variantes o los otros ataques dicen otra cosa, queda como duda.
    if (PHYS[a.stat]) { if (!all) ok = ask('dNoData', true); else { ok = (first[a.stat] || 0) / all >= .25; if (ok === !!a.rare) ask('dPhys', ok); } }
    if (a.stat === 'projectileSpeed') { if (!shots.length) ask('dNoData', true); else if (hit === shots.length) ok = ask('dShot', false); else if (hit) ask('dMix', true); }
    return ok || has(include, a);
  });
  return { good: list.filter(a => a.canBeBuff), bad: list.filter(a => a.canBeCurse), doubt };
}

/* ---------- daño rápido: por partes que no se tocan entre sí ---------- */
// Medir miles de combinaciones con weaponStats tardaría medio segundo. El daño de un ataque es un producto de partes independientes (daño, multidisparo, crítico, cadencia,
// tipos de daño…): se mide cada parte una vez y se multiplican. Antes de usarlo se compara con la medida completa; si no cuadra, se usa la completa.
const GROUP = { damage: 'dmg', heavyDamage: 'dmg', critChance: 'crit', critDamage: 'crit', initialCombo: 'crit', multishot: 'multi', fireRate: 'rate', magazine: 'rate', reloadSpeed: 'rate', ammoEfficiency: 'rate', statusDuration: 'time', statusDamage: 'sdmg' };
const TYPES = new Set(['toxin', 'heat', 'cold', 'electricity', 'impact', 'puncture', 'slash', 'viral', 'gas', 'corrosive', 'radiation', 'blast', 'magnetic']);
const groupOf = (a, melee) => (TYPES.has(a.stat) ? 'type' : a.stat === 'statusChance' ? (melee ? 'crit' : 'status') : GROUP[a.stat] || a.stat);
const SH = Object.keys(SHAPES), PARTS = SH.map(s => s.split('+').map(Number));
const bits = m => { let n = 0; for (; m; m &= m - 1) n++; return n; };
const rng = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

function* makeEngine(w, item, pool, R, opts) {
  const C = meter(item, R, opts); if (C.why) return { why: C.why };
  const S = suggest(item, R, opts); if (!S.ok) return { why: S.why }; yield;
  const { good: P, bad: N } = pool, melee = w.type === 'melee' || w.type === 'zaw', top = S.best.gain.index, mode = C.ref.s.modes[opts.mode ?? C.ref.s.main] ? opts.mode ?? C.ref.s.main : C.ref.s.main, A = C.ref.s.modes[mode].attacks.length;
  const vec = r => { const s = C.run(C.ref.slots, r && { rank: 8, ...r }), m = s.modes[mode], v = new Float64Array(A * 3 + 1); m.attacks.forEach((i, j) => { const a = s.attacks[i], p = a.multishot * a.statusChance; v[j * 3] = a.avg; v[j * 3 + 1] = p * sum(a.dots.map(d => d.p * d.total)); v[j * 3 + 2] = p; }); v[A * 3] = m.sustained && m.avg ? m.sustained / m.avg : 1; return v; };
  const memo = new Map(), mid = (a, sh, good) => { const k = a.slug + sh + good; let x = memo.get(k); if (!x) memo.set(k, x = midStat(a, SH[sh], good, w, R)); return x; };
  const heat = attrOf(w, 'heat_damage', R), warm = [{ k: heat.slug, v: midStat(heat, '3+1', true, w, R).v }], base = vec(null), hot = vec({ pos: warm, neg: null });
  const total = v => { let d = 0, p = 0; for (let j = 0; j < A; j++) { d += v[j * 3] + v[j * 3 + 1]; p += v[j * 3 + 2]; } return [d * v[A * 3], p * v[A * 3]]; }, [D0, P0] = total(base);
  /** Lo que cambia una parte: para los tipos de daño, sus números; para las demás, por cuánto multiplica (medido con calor puesto, para que siempre haya un estado que medir). */
  const measure = (g, pos, neg) => { if (g === 'type') return vec({ pos, neg }); const v = vec({ pos: [...pos, ...warm], neg }); return v.map((x, i) => (hot[i] ? x / hot[i] : 1)); };
  const names = [...new Set([...P, ...N, ...attrsFor(w, R)].map(a => groupOf(a, melee)))], gi = a => names.indexOf(groupOf(a, melee)), type = names.indexOf('type');
  const sees = (a, good) => { const g = names[gi(a)], x = mid(a, 3, good), v = measure(g, good ? [x] : [], good ? null : x); return v.some((n, i) => Math.abs(n - (g === 'type' ? base[i] : 1)) > 1e-4 * (g === 'type' ? Math.abs(base[i]) || 1 : 1)); };
  const seenG = P.map(a => sees(a, true)), seenN = N.map(a => sees(a, false)); yield;
  const mask = names.map((_, g) => P.reduce((m, a, i) => (seenG[i] && gi(a) === g ? m | 1 << i : m), 0)), negG = N.map((a, j) => (seenN[j] ? gi(a) : -1)), shared = new Map(), acc = new Float64Array(A * 3 + 1);
  const E = { P, N, seenG, seenN, top, S, C, exact: true, D: 0, I: 0,
    /** Deja en E.D y E.I el cambio de daño y el índice de esa combinación. gm = buenas (bits), ng = la mala + 1 (0 = ninguna o una que no cuenta), kept = conservadas que cuentan (bits). */
    val(sh, gm, ng, K = null, kb = 0, half = false) {
      if (!E.exact) return E.slow(sh, gm, ng, K, kb, half);
      acc.fill(1); let typed = false;
      for (let g = 0; g < names.length; g++) {
        const m = gm & mask[g], n = ng && negG[ng - 1] === g ? ng : 0, k = K ? kb & K.mask[g] : 0; if (!m && !n && !k) continue;
        const key = (((m * 64 + n) * 8 + k) * 2 + (half ? 1 : 0)) * 4 + sh, M = k ? K.memo : shared, by = M.get(g) || M.set(g, new Map()).get(g); let f = by.get(key);
        if (!f) by.set(key, f = measure(names[g], ...E.parts(sh, m, n, K, k, half)));
        if (g === type) typed = true; for (let i = 0; i < acc.length; i++) acc[i] *= f[i];
      }
      if (!typed) for (let i = 0; i < acc.length; i++) acc[i] *= base[i];
      const [d, p] = total(acc); E.D = (d / D0 - 1) * 100; E.I = E.D + STATUS_WEIGHT * (P0 > 0 ? (p / P0 - 1) * 100 : 0);
    },
    parts(sh, m, n, K, k, half) {
      const pos = []; let neg = n ? mid(N[n - 1], sh, false) : null; for (let i = 0; m >> i; i++) if (m >> i & 1) pos.push(mid(P[i], sh, true));
      if (k) K.list.forEach((x, j) => { if (!(k >> j & 1)) return; const v = half ? mid(x.a, sh, x.good) : { k: x.a.slug, v: x.v }; if (x.good) pos.unshift(v); else neg = v; }); return [pos, neg];
    },
    slow(sh, gm, ng, K, kb, half) { const M = K?.memo || shared, key = [sh, gm, ng, kb, half].join(); let g = M.get(key); if (!g) { const [pos, neg] = E.parts(sh, gm, ng, K, kb, half); M.set(key, g = C.gain({ pos, neg })); } E.D = g.damage; E.I = g.index; },
    kept: list => ({ list, memo: new Map(), mask: names.map((_, g) => list.reduce((m, x, j) => (gi(x.a) === g ? m | 1 << j : m), 0)) }) };
  // ¿Las partes de verdad son independientes con esta build? Se revisa con 24 combinaciones al azar (semilla fija).
  const rand = rng(7), pick = n => Math.floor(rand() * n);
  for (let q = 0; q < 24 && E.exact; q++) {
    const l = P.map((_, i) => i), m = [0, 0, 0].reduce(x => (l.length ? x | 1 << l.splice(pick(l.length), 1)[0] : x), 0), bad = N.flatMap((a, i) => (m >> Math.max(0, P.indexOf(a)) & 1 && P.includes(a) ? [] : [i + 1])), j = bad[pick(bad.length)] || 0;
    const [pos, neg] = E.parts(3, m, j, null, 0, false), g = C.gain({ pos, neg }); E.val(3, m, j); if (Math.abs(g.damage - E.D) > .003 * (100 + g.damage) + .05 || Math.abs(g.index - E.I) > .004 * (100 + g.damage) + .1) E.exact = false;
  }
  // Si no lo son, tampoco sirve ver cada estadística por su parte y con calor puesto: el calor puede borrar el daño por estado que ya había (electricidad + calor = radiación). Se mira con la medida completa, sola y junto a cada elemento.
  if (!E.exact) {
    yield; const far = (x, y) => x.some((n, i) => Math.abs(n - y[i]) > 1e-4 * (Math.abs(y[i]) || 1)), sets = [null, 'heat_damage', 'cold_damage', 'electric_damage', 'toxin_damage', 'status_chance'].flatMap(k => { const a = k && attrOf(w, k, R); if (k && !a) return []; const pos = a ? [mid(a, 3, true)] : []; return [{ a, pos, v: vec({ pos, neg: null }) }]; });
    const full = (a, good) => sets.some(c => c.a?.tag !== a.tag && far(vec({ pos: good ? [...c.pos, mid(a, 3, true)] : c.pos, neg: good ? null : mid(a, 3, false) }), c.v)); E.seenG = P.map(a => full(a, true)); yield; E.seenN = N.map(a => full(a, false)); yield;
  }
  shared.clear(); return E;
}

/* ---------- sumas de tiradas ---------- */
// Un renglón por combinación: [probabilidad, cuántas tiradas, valor con todas al mínimo, ancho de cada tirada × 4]. El total es valor + suma de anchos × (algo parejo entre 0 y 1).
const W = 7, FACT = [1, 1, 2, 6, 24];
function putRow(out, q, a, widths) {
  const big = Math.max(...widths, 0), b = big > 1e-9 ? widths.filter(x => x >= .004 * big || (a += x / 2, false)) : []; out.push(q, b.length, a, b[0] || 0, b[1] || 0, b[2] || 0, b[3] || 0);
}
/** Probabilidad de quedar por debajo de x: volumen del cubo de tiradas que cumple, por inclusión y exclusión. Exacto. */
function under(t, i, x) {
  const n = t[i + 1], y = x - t[i + 2]; if (y <= 0) return 0; if (!n) return 1; let all = 0, prod = 1; for (let k = 0; k < n; k++) { all += t[i + 3 + k]; prod *= t[i + 3 + k]; } if (y >= all) return 1;
  let s = 0; for (let m = 0; m < 1 << n; m++) { let z = y, odd = 1; for (let k = 0; k < n; k++) if (m >> k & 1) { z -= t[i + 3 + k]; odd = -odd; } if (z > 0) s += odd * z ** n; } return clamp(s / (FACT[n] * prod), 0, 1);
}
const below = (t, x) => { let s = 0; for (let i = 0; i < t.length; i += W) s += t[i] * under(t, i, x); return s; };
/** Lo mismo en muchos cortes a la vez. */
function grid(t, lo, step, n) {
  const out = new Float64Array(n + 1), full = new Float64Array(n + 2);
  for (let i = 0; i < t.length; i += W) { const a = t[i + 2], b = a + t[i + 3] + t[i + 4] + t[i + 5] + t[i + 6], from = Math.max(0, Math.floor((a - lo) / step)), to = clamp(Math.ceil((b - lo) / step + 1e-9), 0, n + 1); for (let k = from; k < to && k <= n; k++) out[k] += t[i] * under(t, i, lo + k * step); full[clamp(to, from, n + 1)] += t[i]; }
  for (let k = 0, s = 0; k <= n; k++) { s += full[k]; out[k] = Math.min(1, out[k] + s); } return out;
}

/* ---------- el cálculo de un Riven ---------- */
/** Corre un generador por tandas de pocos milisegundos y suelta la pantalla entre una y otra. alive: () => false para dejarlo a medias. */
export async function inSlices(gen, { slice = 10, wait = () => new Promise(f => setTimeout(f)), alive = () => true } = {}) {
  for (;;) { const end = performance.now() + slice; let s; do { s = gen.next(); if (s.done) return s.value; } while (performance.now() < end); await wait(); if (!alive()) return undefined; }
}
const finish = gen => { for (;;) { const s = gen.next(); if (s.done) return s.value; } };
const cached = (R, key) => { const M = R.memo.get('odds') || R.memo.set('odds', new Map()).get('odds'), v = M.get(key); if (v) { M.delete(key); M.set(key, v); } return { v, put: x => { M.set(key, x); if (M.size > 40) M.delete(M.keys().next().value); return x; } }; };

export function makeOdds(r, item, R, opts = {}) {
  const w = R.weapon(r?.weapon) || R.weapon(item); if (!w) return { ok: false, why: CORE.weapon };
  item ||= R.itemsOf(w.slug)[0] || w.slug;
  const mine = [...(r?.pos || []).map((x, at) => ({ x, at, good: true })), ...(r?.neg ? [{ x: r.neg, at: 3, good: false }] : [])].flatMap(({ x, at, good }) => { const a = attrsFor(w, R).find(o => [o.slug, o.tag, o.name].includes(x.k)); return a ? [{ a, at, good, v: x.v, k: a.slug, label: a.label }] : []; });
  const legal = r?.pos?.length ? possible({ ...r, weapon: w.slug }, R) : null, ready = !!legal?.ok, shape = shapeOf(r), shapeAt = SH.indexOf(shape);
  // Lo que ya tiene este Riven puede salir: ya salió una vez.
  const include = [...(opts.include || []), ...mine.filter(m => !m.a.old && !m.a.isAdvancedTrait).map(m => m.k)], pool = poolOf(w, R, { ...opts, include }), { good: P, bad: N } = pool, twin = N.map(a => P.findIndex(b => b.tag === a.tag));
  const given = SH.map(s => Math.max(0, Number((opts.shapes || SHAPES)[s]) || 0)), all = sum(given), shapes = all > 0 ? given.map(v => v / all) : SH.map(() => .25), done = Math.max(0, Math.floor(opts.done ?? r?.rerolls ?? 0) || 0);
  const scoreOpts = Object.fromEntries(['mode', 'faction', 'build', 'stats', 'at'].flatMap(k => (opts[k] == null ? [] : [[k, opts[k]]]))), key = JSON.stringify([w.slug, item.u || item, scoreOpts, P.map(a => a.slug), N.map(a => a.slug)]);
  const spliced = ready && !opts.drop ? mine.filter(m => m.a.isAdvancedTrait) : [];

  /* qué se conserva: nada, el rasgo unido y, si acaso, uno trabado */
  const plan = lock => { const x = lock == null ? null : mine.find(m => m.at === lock); if (lock != null && (!x || !ready)) return null; const keep = [...spliced, ...(x && !spliced.includes(x) ? [x] : [])]; return hold(keep, shapeAt, x && !spliced.includes(x) ? LOCK_MULT : 1); };
  const hold = (keep, sh, mult = 1) => ({ keep, sh: keep.length ? sh : -1, mult, key: keep.length ? sh + '|' + keep.map(m => m.k + m.good + m.v).join() : '' });
  const weights = (c, f = shapes) => (c.sh >= 0 ? SH.map((_, i) => +(i === c.sh)) : Array.isArray(f) ? f : SH.map(s => f[s]));
  /** Todas las combinaciones, una por una: fn(forma, buenas en bits, número de la mala o -1, probabilidad dentro de esa forma). Primero salen las buenas y luego la mala, sin repetir. */
  function each(c, fn, only = c.sh >= 0 ? [c.sh] : SH.map((_, i) => i)) {
    const tags = new Set(c.keep.map(m => m.a.tag)), free = P.flatMap((a, i) => (tags.has(a.tag) ? [] : [i])), bad = N.flatMap((a, j) => (tags.has(a.tag) ? [] : [j])), kg = c.keep.filter(m => m.good).length, kn = c.keep.length - kg;
    for (const sh of only) {
      const [m, n] = PARTS[sh], d = m - kg, sets = []; if (d < 0) continue;
      const go = (from, left, mask) => { if (!left) { sets.push(mask); return; } for (let i = from; i <= free.length - left; i++) go(i + 1, left - 1, mask | 1 << free[i]); }; go(0, d, 0);
      const pairs = sets.map(mask => [mask, !n || kn ? [-1] : bad.filter(j => twin[j] < 0 || !(mask >> twin[j] & 1))]).filter(([, l]) => l.length);
      for (const [mask, l] of pairs) for (const j of l) fn(sh, mask, j, 1 / pairs.length / l.length);
    }
  }
  const P_ = (by, c, f) => { const ws = weights(c, f), p = clamp(sum(by.map((v, i) => v * ws[i])), 0, 1); return { p, text: pctOf(p), one: oneIn(p), by: Object.fromEntries(SH.flatMap((s, i) => (ws[i] ? [[s, by[i]]] : []))) }; };
  const count = (c, test) => { const by = [0, 0, 0, 0]; each(c, (sh, mask, j, q) => { if (test(mask, j)) by[sh] += q; }); return by.map(v => (Math.abs(v - 1) < 1e-9 ? 1 : v)); };

  /* la tabla de resultados: qué calificación y qué daño da cada combinación */
  function* engine() { const m = cached(R, 'e' + key); return m.v || m.put(yield* makeEngine(w, item, pool, R, scoreOpts)); }
  function* table(c) {
    const m = cached(R, 't' + key + c.key); if (m.v) return m.v;
    const E = yield* engine(); if (E.why) return { why: E.why };
    const seen = E.seenG.reduce((s, v, i) => (v ? s | 1 << i : s), 0), sets = SH.map(() => new Map());
    each(c, (sh, mask, j, q) => { const k = (mask & seen) * 64 + (j >= 0 && E.seenN[j] ? j + 1 : 0), M = sets[sh]; M.set(k, (M.get(k) || 0) + q); }); yield;
    const K = c.keep.length ? E.kept(c.keep) : null, kb = K ? (1 << c.keep.length) - 1 : 0, rows = SH.map(() => ({ score: [], damage: [], has: [] })), rolls = c.keep.map(x => [false, true].map(helps => rollOf(w, { k: x.k, v: x.v }, { shape: SH[c.sh], good: x.good, helps }, R)?.pct ?? 50)); let n = 0;
    for (let sh = 0; sh < 4; sh++) for (const [k, q] of sets[sh]) {
      const ng = k % 64, gm = (k - ng) / 64, lines = PARTS[sh][0] + PARTS[sh][1], di = [], dd = [];
      E.val(sh, gm, ng, K, kb); const D = E.D, I = E.I; let mid = I; if (K) { E.val(sh, gm, ng, K, kb, true); mid = E.I; }
      for (let i = 0; gm >> i; i++) if (gm >> i & 1) { E.val(sh, gm ^ 1 << i, ng, K, kb); di.push(I - E.I); dd.push(D - E.D); }
      if (ng) { E.val(sh, gm, 0, K, kb); di.push(I - E.I); dd.push(D - E.D); }
      const kept = K ? c.keep.map((_, j) => { E.val(sh, gm, ng, K, kb ^ 1 << j); return I - E.I; }) : [], sumW = sum(di.map(Math.abs)) + sum(kept.map(Math.abs)), flat = !(sumW > .01), part = x => 100 * MIX.roll * (flat ? 1 / lines : Math.abs(x) / sumW);
      const known = sum(kept.map((x, j) => part(x) * rolls[j][!c.keep[j].good && x > .005 ? 1 : 0] / 100)), util = E.top > 0 ? clamp(mid / E.top * 100, 0, 100) : 0;
      rows[sh].has.push(gm); putRow(rows[sh].score, q, MIX.utility * util + known, flat ? Array(lines - c.keep.length).fill(part(0)) : di.map(part));
      putRow(rows[sh].damage, q, D - sum(dd.map(x => Math.abs(x) * .1)), dd.map(x => Math.abs(x) * .2));
      if (!(++n % 40)) yield;
    }
    return m.put({ rows: rows.map(x => ({ score: Float64Array.from(x.score), damage: Float64Array.from(x.damage), has: x.has })), memo: new Map(), exact: E.exact, classes: n });
  }
  const need = c => finish(table(c));
  const now = () => { const m = cached(R, 'c' + key + JSON.stringify([r?.pos, r?.neg])); if (m.v || !ready) return m.v || null; const E = finish(engine()); if (E.why) return null; const s = score({ ...r, weapon: w.slug, rank: 8 }, item, R, scoreOpts); return m.put(s.ok ? { score: s.total, damage: s.gain.damage, shape, utility: s.utility, roll: s.roll, word: s.word } : null); };

  /* metas */
  const badTest = neg => { const ok = Array.isArray(neg) ? { ok: neg, none: true } : typeof neg === 'object' && neg ? neg : null; return neg === 'none' ? a => !a : ok ? a => (a ? ok.ok.some(k => k === a.slug || k === a.tag) : ok.none !== false) : () => true; };
  function wishTest(c, { want = [], need = want.length, neg = 'any' }) {
    const list = [...new Set(want)].map(k => attrsFor(w, R).find(a => a.slug === k || a.tag === k)), held = c.keep.filter(m => m.good), had = list.filter(a => a && held.some(m => m.a.tag === a.tag)), mask = list.reduce((m, a) => { const i = a ? P.findIndex(b => b.tag === a.tag) : -1; return i < 0 || had.includes(a) ? m : m | 1 << i; }, 0);
    const fine = badTest(neg), keptBad = c.keep.find(m => !m.good), good = N.map(a => fine(a)), none = fine(keptBad?.a || null); return (m, j) => (j >= 0 ? good[j] : none) && bits(m & mask) + had.length >= need;
  }
  const wishWhy = ({ want = [], need = want.length }) => { if (!want.length) return TXT.noWish; if (need > 3) return TXT.wMany; const c = plan(null), miss = [...new Set(want)].flatMap(k => { const a = attrsFor(w, R).find(o => o.slug === k || o.tag === k); return a && (P.includes(a) || c.keep.some(m => m.good && m.a.tag === a.tag)) ? [] : [a?.isAdvancedTrait ? say('wSplice', a.label) : say('wUnknown', a?.label || String(k))]; }); return new Set(want).size - miss.length < need ? miss[0] || null : null; };
  /** El corte de una meta en su medida, o null si no se puede comparar. */
  const cutOf = g => { if (g.kind === 'score') return ['score', g.min - .5]; if (g.kind === 'damage') return ['damage', g.min]; const c = now(), metric = g.metric || 'score', m = g.margin ?? SAME[metric]; return c && [metric, metric === 'score' ? c.score + m + .5 : (100 + c.damage) * (1 + m / 100) - 100]; };
  /** Probabilidad por forma de cumplir la meta en un ciclo. → { by } o { why } */
  function chance(g, c) {
    if (g.kind === 'wish') { if (!g.want?.length) return { why: TXT.noWish }; return { by: count(c, wishTest(c, g)), note: wishWhy(g) }; }
    const t = need(c); if (t.why) return { why: t.why }; const cut = cutOf(g); if (!cut) return { why: TXT.noCur }; const [metric, x] = cut, k = metric + x; let by = t.memo.get(k);
    if (!by) t.memo.set(k, by = t.rows.map(o => { const v = 1 - below(o[metric], x); return o[metric].length ? (v < 1e-9 ? 0 : v > 1 - 1e-9 ? 1 : v) : 0; })); return { by };
  }
  const met = g => { if (g.kind === 'better' || !ready) return false; if (g.kind === 'wish') { const goods = mine.filter(m => m.good), want = new Set(g.want || []); return !!want.size && goods.filter(m => want.has(m.k) || want.has(m.a.tag)).length >= (g.need ?? want.size) && badTest(g.neg ?? 'any')(mine.find(m => !m.good)?.a || null); } const c = now(); return !!c && (g.kind === 'score' ? c.score >= g.min : c.damage >= g.min); };

  /* cuánta Kuva */
  const sumKuva = (n, mult) => { let s = 0; for (let i = 0; i < Math.min(n, KUVA.length); i++) s += kuvaOf(done + i, mult); return s + Math.max(0, n - KUVA.length) * kuvaOf(99, mult); };
  /** Kuva promedio hasta lograr algo de probabilidad p por ciclo, si ya se llevan «from» ciclos. */
  const meanOf = (p, mult, from = done) => { let mean = 0, live = 1; for (let i = 0; i < KUVA.length; i++) { mean += live * kuvaOf(from + i, mult); live *= 1 - p; } return mean + live / p * kuvaOf(99, mult); };
  function effort(p, mult = 1) {
    if (!(p > 0)) return { never: true, why: TXT.never, mult, next: kuvaOf(done, mult) };
    const at = q => (p >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(1 - q) / Math.log1p(-p) - 1e-9)));
    const cycles = { median: at(.5), mean: 1 / p, p75: at(.75), p90: at(.9) }, kuva = { median: sumKuva(cycles.median, mult), mean: meanOf(p, mult), p75: sumKuva(cycles.p75, mult), p90: sumKuva(cycles.p90, mult) }, show = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(k === 'mean' ? sig(v) : v)]));
    const c = show(cycles, cyclesText), k = show(kuva, kuvaText); return { never: false, mult, next: kuvaOf(done, mult), cycles, kuva, text: { cycles: c, kuva: k }, why: say('effort', c.median, k.median, c.p90, k.p90) };
  }
  const afford = (kuva, mult, from = done) => { let n = 0, left = kuva; while (n < KUVA.length && left >= kuvaOf(from + n, mult)) left -= kuvaOf(from + n++, mult); return n < KUVA.length ? n : n + Math.floor(left / kuvaOf(99, mult)); };
  const within = (p, n) => (p >= 1 ? +(n > 0) : -Math.expm1(n * Math.log1p(-p)));

  /* sin traba hasta que salga algo que sirva, y desde ahí con esa traba */
  // Un Riven que sale en forma f con la buena x equivale a ciclar con x trabada en f: es la misma cuenta de combinaciones, contando solo las que traen x. Por eso basta la tabla sin traba.
  // Al comparar por calificación o daño se usa la tirada promedio de x. Se prueban los planes «traba x de esta lista si sale en estas formas» y se queda el que gasta menos en promedio.
  const NAMED = [['', [0, 1, 2, 3]], ['g3', [2, 3]], ['g2', [0, 1]], ['gN0', [0, 2]], ['gN1', [1, 3]], ['g20', [0]], ['g21', [1]], ['g30', [2]], ['g31', [3]], ['gNo20', [1, 2, 3]], ['gNo21', [0, 2, 3]], ['gNo30', [0, 1, 3]], ['gNo31', [0, 1, 2]]], laters = new Map();
  function later(g) {
    const id = JSON.stringify(g); if (!laters.has(id)) laters.set(id, plans(g)); return laters.get(id);
  }
  function plans(g) {
    const free = plan(null), rows = SH.map(() => []), ws = weights(free);   // renglón: [probabilidad dentro de la forma, probabilidad de cumplir, buenas en bits]
    if (g.kind === 'wish') { if (!g.want?.length) return null; const test = wishTest(free, g), want = P.reduce((m, a, i) => (g.want.some(k => k === a.slug || k === a.tag) ? m | 1 << i : m), 0), M = SH.map(() => new Map()); each(free, (sh, mask, j, q) => { const k = (mask & want) * 2 + +test(mask, j); M[sh].set(k, (M[sh].get(k) || 0) + q); }); M.forEach((m, sh) => m.forEach((q, k) => rows[sh].push([q, k % 2, (k - k % 2) / 2]))); }
    else { const t = need(free), cut = t.why ? null : cutOf(g); if (!cut) return null; t.rows.forEach((o, sh) => o.has.forEach((m, i) => { const l = o[cut[0]]; rows[sh].push([l[i * W], 1 - under(l, i * W, cut[1]), m]); })); }
    // Con x trabada en la forma f, qué probabilidad hay por ciclo.
    const Q = rows.map((l, sh) => P.map((_, x) => { if (!ws[sh]) return 0; let a = 0, h = 0; for (const [q, hit, m] of l) if (m >> x & 1) { a += q; h += q * hit; } return a > 0 ? h / a : 0; }));
    const once = f => sum(rows.map((l, sh) => f[sh] * sum(l.map(([q, hit]) => q * hit)))), base = once(ws), cuts = Q.flat().filter(q => q > 1.02 * base).sort((a, b) => b - a).filter((q, i, l) => !i || q < l[i - 1] * .999).slice(0, 60), nameOf = inS => NAMED.find(([, l]) => SH.every((_, i) => !ws[i] || l.includes(i) === inS[i]));
    /** Lo que pasa en un ciclo sin traba con ese plan: { p: se logra, go: [[probabilidad de pasar a trabar, probabilidad por ciclo ya trabada]] }. */
    const flow = (inS, xs, f) => { const go = new Map(); rows.forEach((l, sh) => { if (!inS[sh] || !f[sh]) return; for (const [q, hit, m] of l) { let best = 0; if (hit < 1) for (const x of xs) if (m >> x & 1 && Q[sh][x] > best) best = Q[sh][x]; if (best > 0) { const k = +best.toPrecision(6); go.set(k, (go.get(k) || 0) + f[sh] * q * (1 - hit)); } } }); return { p: once(f), go: [...go].map(([q, w]) => [w, q]) }; };
    const costOf = ({ p, go }) => { const out = p + sum(go.map(([w]) => w)), end = KUVA.length - 1; if (!(out > 0)) return Infinity; const then = from => sum(go.map(([w, q]) => w * meanOf(q, LOCK_MULT, from))); let v = (kuvaOf(end) + then(end + 1)) / out; for (let n = end - 1; n >= done; n--) v = kuvaOf(n) + then(n + 1) + (1 - out) * v; return v; };
    let best = null; const tried = new Set();
    for (const c of cuts) {
      const inS = Q.map(l => l.some(q => q >= c * .998)), xs = P.flatMap((_, x) => (Q.some(l => l[x] >= c * .998) ? [x] : [])), k = inS.join() + xs.join(); if (tried.has(k) || xs.length > 5 || !nameOf(inS)) continue; tried.add(k);   // solo los que se pueden decir en una frase
      const way = flow(inS, xs, ws); if (!way.go.length) continue; const mean = costOf(way); if (!best || mean < best.mean) best = { mean, inS, xs };
    }
    if (!best) return null; const { inS, xs, mean } = best, F = flow(inS, xs, ws), moved = sum(F.go.map(([w]) => w)), held = sum(F.go.map(([w, q]) => w * q)) / moved, cyc = (1 + sum(F.go.map(([w, q]) => w / q))) / (F.p + moved);
    const chanceIn = (kuva, { p, go }) => { const stop = p + sum(go.map(([w]) => w)); let live = 1, ok = 0, left = kuva; for (let n = done; live > 1e-7 && left >= kuvaOf(n); n++) { left -= kuvaOf(n); ok += live * (p + sum(go.map(([w, q]) => w * within(q, afford(left, LOCK_MULT, n + 1))))); live *= 1 - stop; } return clamp(ok, 0, 1); };
    // Todos los costos son múltiplos de 50.
    const reach = q => { let a = 0, b = Math.max(1, Math.ceil(mean / 50)); while (chanceIn(b * 50, F) < q) { a = b; b *= 2; } while (b - a > 1) { const m = Math.floor((a + b) / 2); if (chanceIn(m * 50, F) < q) a = m; else b = m; } return b * 50; };
    const [shapeKey] = nameOf(inS), order = [...xs].sort((a, b) => Math.max(...Q.map(l => l[b])) - Math.max(...Q.map(l => l[a]))), names = order.map(i => P[i].label), all = g.kind === 'wish' && xs.length > 1 && new Set(g.want).size === xs.length, what = all ? TXT.gWant : names.length > 1 ? say('gAny', names.join(', ')) : names[0];
    const kuva = { median: reach(.5), mean, p90: reach(.9) }, cycles = { mean: cyc };
    return { ok: true, est: true, how: shapeKey ? say('gIn', what, TXT[shapeKey]) : say('gHow', what), stats: order.map(i => P[i].slug), shapes: SH.filter((_, i) => inS[i]), free: P_(SH.map((_, i) => sum(rows[i].map(([q, hit]) => q * hit))), free), locked: { p: held, text: chanceOf(held) },
      effort: { never: false, mult: 1, next: kuvaOf(done), cycles, kuva, text: { cycles: { mean: cyclesText(sig(cyc)) }, kuva: Object.fromEntries(Object.entries(kuva).map(([k, v]) => [k, kuvaText(k === 'mean' ? sig(v) : v)])) } }, in: (kuva, f) => chanceIn(kuva, f ? flow(inS, xs, f) : F), mean: f => costOf(f ? flow(inS, xs, f) : F) };
  }

  /* un ciclo: distribución */
  function dist(c, metric) {
    const t = need(c); if (t.why) return { why: t.why }; const k = 'grid' + metric; let g = t.memo.get(k);
    if (!g) {
      let lo = 0, hi = 100; if (metric === 'damage') { lo = Infinity; hi = -Infinity; for (const o of t.rows) for (let i = 0; i < o.damage.length; i += W) { lo = Math.min(lo, o.damage[i + 2]); hi = Math.max(hi, o.damage[i + 2] + o.damage[i + 3] + o.damage[i + 4] + o.damage[i + 5] + o.damage[i + 6]); } }
      const n = metric === 'score' ? 100 : 120, step = (hi - lo) / n || 1; t.memo.set(k, g = { lo, step, n, by: t.rows.map(o => (o[metric].length ? grid(o[metric], lo, step, n) : new Float64Array(n + 1))) });
    }
    const ws = weights(c), f = i => sum(g.by.map((a, s) => ws[s] * a[clamp(i, 0, g.n)])), at = x => { const y = (x - g.lo) / g.step, i = Math.floor(y); return y < 0 ? 0 : y >= g.n ? 1 : f(i) + (f(i + 1) - f(i)) * (y - i); };
    const quant = q => { for (let i = 1; i <= g.n; i++) { const b = f(i); if (b >= q || i === g.n) { const a = f(i - 1); return g.lo + g.step * (i - 1 + (b > a ? clamp((q - a) / (b - a), 0, 1) : 1)); } } return g.lo; }; return { t, at, quant, lo: g.lo, hi: g.lo + g.step * g.n };
  }
  const PCT = [['p10', .1], ['p25', .25], ['p50', .5], ['p75', .75], ['p90', .9]], round = (m, v) => (m === 'score' ? Math.round(v) : Math.round(v * (Math.abs(v) < 100 ? 1 : .1)) / (Math.abs(v) < 100 ? 1 : .1));
  function groupsOf(d, metric, cur) {
    let edges; if (metric === 'score') edges = Array.from({ length: 11 }, (_, i) => i * 10);
    else { const raw = (d.quant(.995) - d.quant(.005)) / 8 || 1, e = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * e).find(s => s >= raw), a = Math.floor(d.quant(.005) / step) * step; edges = [a]; while (edges.at(-1) < d.quant(.995) && edges.length < 14) edges.push(edges.at(-1) + step); }
    const n = edges.length - 1, cum = edges.map((x, i) => (!i ? 0 : i === n ? 1 : d.at(metric === 'score' ? x - .5 : x)));   // la calificación se ve redondeada: 69.5 ya es 70
    return edges.slice(0, -1).map((from, i) => { const to = edges[i + 1], p = Math.max(0, cum[i + 1] - cum[i]), last = metric === 'score' ? (i === n - 1 ? to : to - 1) : to; return { from, to, p, text: pctOf(p), label: `${round(metric, from)} – ${round(metric, last)}`, cur: cur != null && (cur >= from || !i) && (cur < to || i === n - 1), ...(metric === 'score' ? { word: CORE[WORDS.find(([v]) => from >= v)[1]] } : {}) }; });
  }

  const planOf = lock => plan(lock ?? null), missing = { ok: false, why: TXT.noCur };
  const O = {
    ok: true, est: true, weapon: w.slug, pool, done, ready, spliced: spliced.map(m => m.k), why: legal && !legal.ok ? legal.errs[0].why : null, next: kuvaOf(done), nextLock: kuvaOf(done, LOCK_MULT), get cur() { return now(); },
    get notes() { const even = shapes.every(v => Math.abs(v - .25) < 1e-9); return [...(spliced.length ? [TXT.aFixed] : [say('aShapes', even ? TXT.aEven : SH.map((s, i) => `${s}: ${pctOf(shapes[i])}`).join(', '))]), TXT.aEqual, TXT.aRoll, TXT.aKeep, TXT.aCount]; },
    /** Genera por tandas todo lo que piden cycle, goal, locks y advise. */
    *steps(goal = null, { locks = true } = {}) { if (goal?.kind === 'wish') return true; const base = yield* table(plan(null)); if (base.why) return false; yield; now(); yield; if (locks && ready) for (const m of mine) if (!spliced.includes(m)) yield* table(plan(m.at)); return true; },

    stats({ lock } = {}) {
      const c = planOf(lock); if (!c) return []; const g = P.map(() => [0, 0, 0, 0]), b = N.map(() => [0, 0, 0, 0]);
      each(c, (sh, mask, j, q) => { for (let m = mask; m; m &= m - 1) g[31 - Math.clz32(m & -m)][sh] += q; if (j >= 0) b[j][sh] += q; });
      const list = new Map([...P, ...N, ...mine.map(m => m.a)].map(a => [a.tag, a]));
      return [...list.values()].map(a => {
        const i = P.indexOf(a), j = N.indexOf(a), m = mine.find(x => x.a.tag === a.tag), kept = c.keep.find(x => x.a.tag === a.tag), side = good => (kept ? P_(SH.map(() => +(kept.good === good)), c) : P_((good ? g[i] : b[j]) || [0, 0, 0, 0], c)), good = side(true), bad = side(false);
        return { k: a.slug, label: a.label, good, bad, has: m ? (m.good ? 'good' : 'bad') : null, keep: m ? (m.good ? good : bad) : null, held: !!kept };
      }).sort((x, y) => !!y.has - !!x.has || y.good.p - x.good.p || y.bad.p - x.bad.p);
    },
    wish(g, { lock } = {}) {
      const why = wishWhy(g), c = planOf(lock); if (!c) return missing; if (!g.want?.length) return { ok: false, why }; const n = new Set(g.want).size, at = k => P_(count(c, wishTest(c, { ...g, need: k })), c), levels = Array.from({ length: Math.min(3, n) }, (_, i) => at(i + 1)), k = g.need ?? n;
      return { ok: true, ...(levels[k - 1] || P_([0, 0, 0, 0], c)), levels, ...(why ? { why } : {}) };
    },
    cycle({ metric = 'score', margin = SAME[metric], lock } = {}) {
      const c = planOf(lock); if (!c) return missing; const d = dist(c, metric); if (d.why) return { ok: false, why: d.why }; const cur = now(), v = cur?.[metric], mid = Object.fromEntries(PCT.map(([k, q]) => [k, round(metric, d.quant(q))])), out = { ok: true, est: true, metric, margin, mid, groups: groupsOf(d, metric, v), exact: d.t.exact, err: ERR, notes: O.notes };
      if (!cur) return { ...out, cur: null }; const hi = metric === 'score' ? v + margin + .5 : (100 + v) * (1 + margin / 100) - 100, lo = metric === 'score' ? v - margin - .5 : (100 + v) / (1 + margin / 100) - 100, up = d.t.rows.map(o => (o[metric].length ? 1 - below(o[metric], hi) : 0)), down = d.t.rows.map(o => (o[metric].length ? below(o[metric], lo) : 0));
      return { ...out, cur: v, better: P_(up, c), same: P_(up.map((u, i) => (d.t.rows[i][metric].length ? Math.max(0, 1 - u - down[i]) : 0)), c), worse: P_(down, c) };
    },
    goal(g, { lock } = {}) { const c = planOf(lock); if (!c) return missing; const x = chance(g, c); if (x.why) return { ok: false, why: x.why }; const p = P_(x.by, c); return { ok: true, est: true, ...p, met: met(g), effort: effort(p.p, c.mult), ...(x.note ? { why: x.note } : {}) }; },
    budget(g, kuva, { lock } = {}) { if (lock === LATER) { const x = later(g), p = x?.in(kuva); return x ? { ok: true, est: true, p, text: chanceOf(p), one: oneIn(p), cycles: null, kuva } : missing; } const c = planOf(lock); if (!c) return missing; const x = chance(g, c); if (x.why) return { ok: false, why: x.why }; const one = P_(x.by, c).p, n = afford(kuva, c.mult), p = within(one, n); return { ok: true, est: true, p, text: chanceOf(p, one >= 1 && g.kind === 'wish'), one: oneIn(p), cycles: n, kuva: sumKuva(n, c.mult) }; },
    later: g => later(g) || null,
    after(n, { metric = 'score', lock } = {}) { const c = planOf(lock); if (!c) return missing; const d = dist(c, metric); if (d.why) return { ok: false, why: d.why }; const cur = now()?.[metric] ?? -Infinity; return { ok: true, est: true, cycles: n, kuva: sumKuva(n, c.mult), ...Object.fromEntries(PCT.map(([k, q]) => [k, round(metric, Math.max(cur, d.quant(q ** (1 / Math.max(1, n)))))])) }; },

    /** Sin traba contra trabar cada rasgo, para la misma meta. Decide la Kuva promedio. */
    locks(g = { kind: 'better' }) {
      if (!ready) return missing; const free = plan(null), base = chance(g, free); if (base.why) return { ok: false, why: base.why };
      const row = (c, by, more) => { const p = P_(by, c); return { ...p, effort: effort(p.p, c.mult), by_: by, c, ...more }; }, none = row(free, base.by, { at: null, label: TXT.lNone, why: null }), rows = [none], mean = o => (o.effort.never ? Infinity : o.effort.kuva.mean);
      for (const m of mine) { if (spliced.includes(m)) continue; const c = plan(m.at), o = row(c, chance(g, c).by, { at: m.at, k: m.k, label: m.label, good: m.good }), a = mean(o), b = mean(none); o.why = !(o.p > 0) ? say('lNever', shape) : !(none.p > 0) ? TXT.lOnly : say(o.p < none.p ? 'lBad' : Math.abs(a / b - 1) < .05 ? 'lTie' : a < b ? 'lDouble' : 'lMeh', none.text, o.text); if (!m.good) o.note = TXT.lNeg; rows.push(o); }
      // Entre dos casi iguales gana lo más sencillo: ciclar sin traba (no hay que volver a ponerla cada vez) y, frente a un plan de dos pasos, lo de un paso.
      const choose = l => l.reduce((x, y) => (mean(y) < mean(x) * (x.at === null ? .95 : 1) ? y : x)), all4 = later(g), L = g.kind === 'wish' ? all4 : null, pick = (l, two) => { const x = choose(l); return two < mean(x) * .95 ? LATER : x.at; }, one = choose(rows), at = pick(rows, L ? L.effort.kuva.mean : Infinity);
      const sure = free.sh >= 0 || SENS.every(([, f]) => { const f4 = weights(free, f), p = P_(base.by, free, f).p; return pick([{ ...none, p, effort: effort(p) }, ...rows.slice(1)], L ? L.mean(f4) : Infinity) === at; }), any = at === LATER || one.p > 0, least = Math.min(mean(one), ...rows.map(mean), L ? L.effort.kuva.mean : Infinity), tie = least < mean(one) * .9999;
      // Trabar algo que acaba de salir obliga a quedarse con ese Riven. Si lo que quieres es uno mejor que el tuyo, eso lo pone en riesgo: se dice, pero no se recomienda.
      const risk = !L && all4 && any && all4.effort.kuva.mean < .95 * mean(one);
      if (at === LATER) rows.push({ ...L.free, text: say('gEach', L.free.text, L.locked.text), one: null, effort: L.effort, at: LATER, label: TXT.gName, why: L.how, note: TXT.gLose });
      return { ok: true, est: true, rows: rows.map(({ by_, c, ...o }) => ({ ...o, best: any && o.at === at })), best: any ? at : undefined, sure, why: [!any ? TXT.never : at === LATER ? TXT.gBest : at === null ? (tie ? TXT.lEasy : risk ? TXT.lKeep : TXT.lFree) : tie ? say('lNear', one.label) : say(risk ? 'lKeepBest' : 'lBest', one.label), ...(risk ? [say('gRisk', kuvaText(sig(all4.effort.kuva.mean)))] : []), ...(sure ? [] : [TXT.lFlip])] };
    },

    /** Las uniones que este Riven permite hoy, qué pasa al hacerlas y cómo queda la meta al seguir ciclando. */
    splices(g = { kind: 'better' }) {
      if (!ready) return missing; if (mine.some(m => m.a.isAdvancedTrait)) return { ok: true, list: [], why: TXT.sHas };
      const free = plan(null), before = chance(g, free), b = before.why ? null : P_(before.by, free), list = recipes(w, R).flatMap(({ k, a, from }) => {
        const [x, y] = from.map(f => mine.find(m => m.a.tag === f.tag)); if (!x || !y) return []; const spent = [x, y], left = mine.filter(m => !spent.includes(m)), bad = spent.some(m => !m.good), goods = spent.filter(m => m.good);
        const pct = Math.max(...goods.map(m => rollOf(w, { k: m.k, v: m.v }, { shape }, R)?.pct ?? 50)), roll = R.roll[0] + (R.roll[1] - R.roll[0]) * pct / 100, mid = midStat(a, shape, true, w, R).v, one = { a, at: -1, good: true, k, label: a.label, v: a.unit === 'multiply' ? 1 + (mid - 1) * roll : mid * roll };
        const c0 = hold([one, ...left], shapeAt), c1 = hold([one], shapeAt), now0 = g.kind === 'better' ? chance(g, c0) : { why: 1 }, later = chance(g, c1), p = later.why ? null : P_(later.by, c1);
        return [{ k, label: a.label, v: one.v, from: spent.map(m => m.k), left: left.map(m => m.k), random: bad ? 'bad' : 'good', now: now0.why ? null : P_(now0.by, c0), before: b, later: p && { ...p, effort: effort(p.p) }, notes: [say(bad ? 'sBad' : 'sGood', x.label, y.label, [a.label, ...left.map(m => m.label)].join(', ')), TXT.sHold, TXT.sCost, ...(bad ? [TXT.sRoll] : [])] }];
      }).sort((x, y) => (y.now?.p || 0) - (x.now?.p || 0) || (y.later?.p || 0) - (x.later?.p || 0));
      return { ok: true, est: true, list, why: list.length ? null : TXT.sNone };
    },
    /** Para conseguir un rasgo unido: qué parejas sirven, cuáles ya tienes y qué probabilidad hay de juntarlas en un ciclo, sin traba o trabando la que ya está. */
    spliceFor(k) {
      const l = recipes(w, R).filter(x => x.k === k || x.a.tag === k); if (!l.length) return { ok: false, why: TXT.sNone }; const c = plan(null), idx = l.map(({ from }) => from.map(a => [P.indexOf(a), N.indexOf(a)])), alt = t => (m, j) => t.every(([p, n]) => (p >= 0 && m >> p & 1) || (n >= 0 && n === j));
      if (mine.some(m => m.a.isAdvancedTrait)) return { ok: false, why: TXT.sHas };
      const any = P_(count(c, (m, j) => idx.some(t => alt(t)(m, j))), c), list = l.map(({ from }, i) => {
        const have = from.map(a => (ready && mine.find(m => m.a.tag === a.tag)) || null), n = have.filter(Boolean).length, p = P_(count(c, alt(idx[i])), c), h = have.find(Boolean), miss = from[have.indexOf(null)]; let lock = null;
        if (n === 1) { const cl = plan(h.at), o = idx[i][have.indexOf(null)], q = P_(count(cl, alt([o])), cl); lock = { at: h.at, k: h.k, label: h.label, ...q, effort: effort(q.p, cl.mult) }; }
        return { from: from.map(a => ({ k: a.slug, label: a.label })), have: n, free: { ...p, effort: effort(p.p) }, lock, text: n === 2 ? TXT.sTwo : n ? say('sHalf', h.label, miss.label) : say('sPair', from[0].label, from[1].label) };
      }); return { ok: true, est: true, k, label: l[0].a.label, any: { ...any, effort: effort(any.p) }, list, notes: [TXT.sCost] };
    },

    advise(g = { kind: 'better' }, { kuva } = {}) {
      if (met(g)) return { ok: true, est: true, act: 'keep', close: false, chance: null, why: [TXT.met], flips: [], sens: [] };
      const free = plan(null), base = chance(g, free); if (base.why) return { ok: false, why: base.why };
      // Cada opción: { at, label, one: probabilidad por ciclo, half: Kuva para llegar a la mitad, go(Kuva, formas) }.
      const money = kuva ?? sumKuva(ADVICE.cycles, 1), has = (kuva == null ? kuvaText : kuvaExact)(money), L = ready ? O.locks(g) : null, S = g.kind === 'wish' ? later(g) : null, opt = (at, c, by, more) => { const one = P_(by, c); return { at, c, one, half: one.p > 0 ? effort(one.p, c.mult).kuva.median : Infinity, go: f => within(P_(by, c, f).p, afford(money, c.mult)), ...more }; };
      const all = [opt(null, free, base.by), ...(L ? L.rows.filter(o => o.at !== null && o.at !== LATER).map(o => { const c = plan(o.at); return opt(o.at, c, chance(g, c).by, { label: o.label, good: o.good }); }) : []), ...(S ? [{ at: LATER, c: free, one: S.free, half: S.effort.kuva.median, go: f => S.in(money, f && weights(free, f)) }] : [])];
      if (!all.some(o => o.one.p > 0 || o.at === LATER)) return { ok: true, est: true, act: 'keep', close: false, chance: { p: 0, text: pctOf(0), one: null }, why: [TXT.never], flips: [], sens: [] };
      // Manda lo que da más probabilidad con esa Kuva. Si casi da lo mismo (2 puntos, o la décima parte cuando es muy baja) se queda lo que menos gasta en promedio, si no cambia el consejo.
      const said = p => (p >= ADVICE.chance ? 'cycle' : 'keep'), ps = all.map(o => o.go()), top = Math.max(...ps), near = i => i >= 0 && ps[i] >= top - Math.min(.02, top * .1) && said(ps[i]) === said(top), cheap = L ? L.best ?? null : S && S.effort.kuva.mean < .95 * (effort(all[0].one.p).kuva?.mean ?? Infinity) ? LATER : null, first = all.findIndex(o => o.at === cheap), i = near(first) ? first : near(0) ? 0 : ps.indexOf(top);
      const { at: lock, c, one, label, go } = all[i], p = ps[i], act = said(p), n = lock === LATER ? null : afford(money, c.mult), half = Math.min(...all.map(o => o.half)), short = money < kuvaOf(done), text = q => chanceOf(q, one.p >= 1 && g.kind === 'wish'), held = c.sh >= 0;
      const sens = held ? [] : SENS.map(([id, f]) => { const v = go(f); return { id, label: TXT[id], shapes: f, p: v, text: text(v), act: said(v) }; }), turn = sens.filter(s => s.act !== act), qs = sens.map(s => s.p), firm = free.sh >= 0 || (L?.sure !== false && SENS.every(([, f]) => all.every(o => o.c.sh >= 0 || o.go(f) <= p + .02)));
      const E = lock === LATER ? S.effort : effort(one.p, c.mult), close = !short && Math.abs(p - ADVICE.chance) < ADVICE.close, how = lock === LATER ? [S.how, ...(ready ? [TXT.gLose] : [])] : lock !== null ? [say(lock === cheap ? 'vHow' : 'vMost', label), say('vEach', label, one.text, all[0].one.text), ...(all[i].good ? [] : [TXT.lNeg])] : cheap !== null ? [TXT.vFree] : [];
      return { ok: true, est: true, act, close, short, chance: { p, text: text(p), one: oneIn(p) }, each: one, cycles: n, kuva: money, lock, effort: E, sens, need: { kuva: half },
        why: short ? [say('vShort', has, kuvaText(kuvaOf(done)))] : [say(kuva == null ? 'vGoN' : 'vGo', has, text(p)), ...how, say('vRule', pctOf(ADVICE.chance)), ...(close ? [TXT.vClose] : []), ...(lock === LATER ? [] : [TXT.aKeep])],
        flips: [say(act === 'keep' ? 'fKuva' : 'fKuvaLess', kuvaText(half)), ...(short ? [] : held ? [firm ? TXT.fLock : TXT.fFree] : turn.length ? turn.map(s => say('fShape', s.label, s.text)) : [say('fHold', text(Math.min(...qs)), text(Math.max(...qs)))])] };
    },
  };
  return O;
}
