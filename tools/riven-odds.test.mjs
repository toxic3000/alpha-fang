// Probabilidades antes de ciclar: lo exacto contra una simulación hecha aparte, sumas de 100 %, Kuva, Lock Trait, uniones, consejo y tiempos. Se corre con node --test tools/riven-odds.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeData } from '../app/js/build-stats.js';
import * as v from '../app/js/riven-core.js';
import * as o from '../app/js/riven-odds.js';

const json = n => JSON.parse(readFileSync(new URL(`../app/data/${n}.json`, import.meta.url), 'utf8'));
const raw = Object.fromEntries(['catalog', 'stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'].map(n => [n, json(n)]));
const D = makeData(raw), fresh = () => v.makeRivens(raw, D), R = fresh(), item = n => raw.catalog.items.find(i => i.n === n) || assert.fail(n), mod = n => raw.catalog.mods.find(m => (m.en || m.n) === n).u;
const CD = 'critical_damage', CC = 'critical_chance', MS = 'multishot', DMG = 'base_damage_/_melee_damage', FR = 'fire_rate_/_attack_speed', TOX = 'toxin_damage', SC = 'status_chance', HEAT = 'heat_damage', RNG = 'range', ZOOM = 'zoom', COLD = 'cold_damage';
/** Un Riven con sus tiradas: roll = 0.9 a 1.1. */
const riven = (weapon, pos, neg = null, more = {}) => { const w = R.weapon(weapon), sh = `${pos.length}+${neg ? 1 : 0}`, one = ([k, m = 1], good) => { const a = v.attrOf(w, k, R), x = v.midStat(a, sh, good, w, R).v; return { k: a.slug, v: +(a.unit === 'multiply' ? 1 + (x - 1) * m : x * m).toFixed(a.unit === 'multiply' ? 2 : 1) }; }; return { weapon: w.slug, pos: pos.map(p => one(p, true)), neg: neg && one(neg, false), rank: 8, pol: 'madurai', name: '', ...more }; };
const mulberry = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} contra ${b} (margen ${e})`), C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; }, sum = l => l.reduce((a, b) => a + b, 0);
/** Tira un Riven sacando papelitos de una bolsa: no usa nada de riven-odds.js salvo la lista de lo que puede salir. keep = el trabado. */
function draw(rand, pool, { keep = null, shape = null } = {}) {
  const sh = shape || ['2+0', '2+1', '3+0', '3+1'][Math.floor(rand() * 4)], bag = pool.good.filter(a => a.slug !== keep?.k), pos = keep?.good ? [keep.k] : [], n = +sh[0];
  while (pos.length < n) pos.push(bag.splice(Math.floor(rand() * bag.length), 1)[0].slug);
  let neg = null; if (sh[2] === '1') { if (keep && !keep.good) neg = keep.k; else { const l = pool.bad.filter(a => a.slug !== keep?.k && !pos.includes(a.slug)); neg = l[Math.floor(rand() * l.length)].slug; } }
  return { sh, pos, neg };
}

test('qué puede salir en cada arma', () => {
  const p = (w, opts) => o.makeOdds({ weapon: w }, null, R, opts).pool, has = (w, k, opts) => p(w, opts).good.some(a => a.slug === k), PS = 'projectile_speed';
  for (const w of ['soma', 'lex', 'braton', 'strun', 'hek']) assert.ok(!has(w, PS), w); for (const w of ['torid', 'boltor', 'lanka', 'acceltra']) assert.ok(has(w, PS), w);
  assert.ok(p('soma').doubt.some(d => d.k === PS && !d.in)); assert.ok(has('soma', PS, { include: [PS] })); assert.ok(!has('torid', PS, { exclude: [PS] }));
  assert.ok(!has('torid', 'slash_damage')); assert.ok(!has('sweeper', ZOOM)); assert.ok(p('tombfinger').doubt.length >= 4); assert.ok(R.list.every(w => { const l = p(w.slug); return l.good.length >= 15 && l.bad.length >= 10 && !l.good.some(a => a.isAdvancedTrait); }));
  // lo que ya trae el Riven cuenta como posible, aunque la regla dijera que no
  assert.ok(o.makeOdds(riven('torid', [['slash_damage'], [CC]]), null, R).pool.good.some(a => a.slug === 'slash_damage')); assert.equal(o.makeOdds({ weapon: 'nada' }, null, R).ok, false);
});

test('exacto: igual que las fórmulas del documento y las sumas dan 100 %', () => {
  for (const w of ['torid', 'nikana', 'hek', 'sweeper', 'tombfinger', 'larkspur']) {
    const O = o.makeOdds({ weapon: w }, null, R), P = O.pool.good.length, s = O.stats(), only = f => ({ shapes: { [f]: 1 } });
    near(sum(s.map(x => x.good.p)), 2.5, 1e-9, w + ' buenas por ciclo'); near(sum(s.map(x => x.bad.p)), .5, 1e-9, w + ' malas por ciclo');
    for (const [f, m, n] of [['2+0', 2, 0], ['2+1', 2, 1], ['3+0', 3, 0], ['3+1', 3, 1]]) { const Q = o.makeOdds({ weapon: w }, null, R, only(f)), t = Q.stats(); near(sum(t.map(x => x.good.p)), m, 1e-9, f); near(sum(t.map(x => x.bad.p)), n, 1e-9, f); near(t.find(x => x.k === HEAT).good.p, m / P, 1e-9, f + ' calor'); near(Q.wish({ want: [HEAT, TOX, COLD].slice(0, m) }).p, 1 / C(P, m), 1e-12, f + ' C(P, m)'); }
  }
  // trabada una buena: 1 / C(P-1, m-1); trabada una mala que también existe como buena: 1 / C(P-1, m)
  const r = riven('torid', [[CC], [HEAT], [MS]], [SC]), O = o.makeOdds(r, null, R), P = O.pool.good.length, w = { want: [CC, HEAT, MS] };
  near(O.wish(w, { lock: 0 }).p, 1 / C(P - 1, 2), 1e-12, 'buena trabada'); near(O.wish(w, { lock: 3 }).p, 1 / C(P - 1, 3), 1e-12, 'mala trabada');
  const n = o.makeOdds(riven('nikana', [[CC], [HEAT], [CD]], ['chance_to_gain_combo_count']), null, R); near(n.wish({ want: [CC, HEAT, CD] }, { lock: 3 }).p, 1 / C(n.pool.good.length, 3), 1e-12, 'mala que no existe como buena');
});

test('exacto contra 200,000 tiradas de una simulación aparte, por arma', () => {
  const N = 200000, cases = [['torid', null, null], ['nikana', null, null], ['hek', '2+1', null], ['sweeper', null, null], ['larkspur', '3+0', null], ['lex', '3+1', 0], ['torid', '3+1', 3]];
  for (const [at, [w, shape, lock]] of cases.entries()) {
    const M = R.weapon(w).type === 'melee' ? CD : MS, r = riven(w, [[CC], [HEAT], [M]], [SC]), O = o.makeOdds(r, null, R, shape && lock === null ? { shapes: { [shape]: 1 } } : {}), keep = lock === null ? null : lock === 3 ? { k: SC, good: false } : { k: r.pos[lock].k, good: true }, rand = mulberry(1000 + at), g = {}, b = {}, L = [CC, M, DMG], OK = [ZOOM, 'ammo_maximum', 'status_duration', 'damage_vs_corpus'], hit = [0, 0, 0, 0, 0, 0], forms = {};
    for (let i = 0; i < N; i++) { const x = draw(rand, O.pool, { keep, shape }), n = x.pos.filter(k => L.includes(k)).length; forms[x.sh] = (forms[x.sh] || 0) + 1; for (const k of x.pos) g[k] = (g[k] || 0) + 1; if (x.neg) b[x.neg] = (b[x.neg] || 0) + 1; if (n >= 1) hit[0]++; if (n >= 2) hit[1]++; if (n >= 3) hit[2]++; if (n >= 2 && !x.neg) hit[3]++; if (n >= 2 && (!x.neg || OK.includes(x.neg))) hit[4]++; if (n >= 1 && OK.includes(x.neg)) hit[5]++; }
    const same = (p, n, m) => near(p, (n || 0) / N, 4.8 * Math.sqrt(Math.max(p * (1 - p), 1e-6) / N) + 1e-9, `${w} ${shape} traba ${lock} ${m}`), W = (need, neg) => O.wish({ want: L, need, neg }, { lock }).p;
    for (const s of O.stats({ lock })) { same(s.good.p, g[s.k], s.k + ' buena'); same(s.bad.p, b[s.k], s.k + ' mala'); }
    [W(1), W(2), W(3), W(2, 'none'), W(2, OK), W(1, { ok: OK, none: false })].forEach((p, i) => same(p, hit[i], 'deseo ' + i)); assert.deepEqual(O.wish({ want: L }, { lock }).levels.map(l => l.p), [W(1), W(2), W(3)]);
  }
});

test('un ciclo: mejor, parecido y peor contra tiradas al azar con la calificación y el daño de verdad', () => {
  const N = 8000;
  for (const [n, lock] of [['Torid', null], ['Nikana', null], ['Hek', 2], ['Lex', 3]]) {
    const it = item(n), M = n === 'Nikana' ? CD : MS, r = riven(it, [[CC, .95], [HEAT, .93], [M, 1.02]], [SC, .95]), O = o.makeOdds(r, it, R), x = O.cycle({ lock }), y = O.cycle({ lock, metric: 'damage' }), keep = lock === null ? null : lock === 3 ? { ...r.neg, good: false } : { ...r.pos[lock], good: true }, rand = mulberry(77), S = [], G = [];
    for (const z of [x, y]) { near(z.better.p + z.same.p + z.worse.p, 1, 1e-9, 'suma'); near(sum(z.groups.map(q => q.p)), 1, 1e-9, 'grupos'); assert.equal(z.groups.filter(q => q.cur).length, 1); assert.ok(z.mid.p10 <= z.mid.p25 && z.mid.p25 <= z.mid.p50 && z.mid.p50 <= z.mid.p75 && z.mid.p75 <= z.mid.p90); }
    for (let i = 0; i < N; i++) {
      const d = draw(rand, O.pool, { keep, shape: keep ? '3+1' : null }), val = (k, good) => { if (keep?.k === k) return { k, v: keep.v }; const a = v.attrOf(R.weapon(it), k, R), m = v.midStat(a, d.sh, good, R.weapon(it), R).v, t = .9 + .2 * rand(); return { k, v: a.unit === 'multiply' ? 1 + (m - 1) * t : m * t }; };
      const s = v.score({ weapon: r.weapon, pos: d.pos.map(k => val(k, true)), neg: d.neg && val(d.neg, false), rank: 8 }, it, R); assert.ok(s.ok, s.why); S.push(s.total); G.push((100 + s.gain.damage) / (100 + O.cur.damage));
    }
    const part = (l, f) => l.filter(f).length / N, e = o.ERR, m = o.SAME;
    near(x.better.p, part(S, t => t > O.cur.score + m.score), e, n + ' mejor'); near(x.worse.p, part(S, t => t < O.cur.score - m.score), e, n + ' peor'); near(y.better.p, part(G, t => t > 1 + m.damage / 100), e, n + ' más daño'); near(y.worse.p, part(G, t => t < 1 / (1 + m.damage / 100)), e, n + ' menos daño');
    for (const min of [15, 25, 35, 45, 60]) near(O.goal({ kind: 'score', min }, { lock }).p, part(S, t => t >= min), e + .005, `${n} calificación ${min}`);
    S.sort((a, b) => a - b); for (const [k, q] of [['p25', .25], ['p50', .5], ['p90', .9]]) near(x.mid[k], S[Math.floor(N * q)], 2, `${n} ${k}`);
  }
});

test('Kuva: escalera, mediana, promedio, 75 %, 90 % y al revés', () => {
  assert.equal(sum(o.KUVA.slice(0, 9)), 16450); assert.deepEqual([o.kuvaOf(0), o.kuvaOf(9), o.kuvaOf(500), o.kuvaOf(50, 2)], [900, 3500, 3500, 7000]);
  for (const done of [0, 4, 30]) {
    const O = o.makeOdds(riven('torid', [[CC], [HEAT], [MS]], [SC]), null, R, { done }), g = { kind: 'wish', want: [CC, MS, DMG], need: 2 }, x = O.goal(g), rand = mulberry(5), n = 60000, cy = [], ku = [];
    for (let i = 0; i < n; i++) { let c = 0, k = 0; do { k += o.kuvaOf(done + c); c++; } while (rand() >= x.p); cy.push(c); ku.push(k); } cy.sort((a, b) => a - b); ku.sort((a, b) => a - b);
    const at = (l, q) => l[Math.floor(n * q)], e = x.effort; for (const [k, q] of [['median', .5], ['p75', .75], ['p90', .9]]) { near(e.cycles[k], at(cy, q), Math.max(1, at(cy, q) * .04), 'ciclos ' + k); near(e.kuva[k], at(ku, q), Math.max(3500, at(ku, q) * .04), 'Kuva ' + k); }
    near(e.cycles.mean, sum(cy) / n, e.cycles.mean * .02, 'promedio de ciclos'); near(e.kuva.mean, sum(ku) / n, e.kuva.mean * .02, 'promedio de Kuva');
    const b = O.budget(g, e.kuva.p90); assert.equal(b.cycles, e.cycles.p90); assert.ok(b.p >= .9 && O.budget(g, e.kuva.p90 - 1).p < .9); assert.equal(O.budget(g, 100).p, 0);
    const two = O.goal(g, { lock: 0 }).effort; assert.equal(two.next, 2 * e.next); assert.equal(two.mult, 2);
  }
  // se conserva el anterior: el mejor nunca baja del actual y mejora con más ciclos
  const O = o.makeOdds(riven('hek', [[CC], [HEAT], [MS]], [SC]), null, R), a = O.after(1), b = O.after(20); assert.ok(a.p10 >= O.cur.score && b.p50 > a.p50 && b.p50 >= b.p25); assert.equal(b.kuva, 16450 + 11 * 3500);
});

test('Lock Trait: qué conviene trabar y por qué', () => {
  const O = o.makeOdds(riven('Torid', [[MS, 1.08], [HEAT, .92], [ZOOM, 1]], [SC, 1]), item('Torid'), R), L = O.locks({ kind: 'score', min: 70 }); assert.equal(L.rows.length, 5); assert.equal(L.best, 0); assert.equal(L.rows.filter(x => x.best).length, 1); assert.match(L.rows[1].why, /sube de .* gastas menos Kuva/); assert.match(L.why[0], /trabar Multidisparo/); assert.match(L.rows[4].note, /jugadores/);
  const best = L.rows.find(x => x.best); assert.ok(L.rows.every(x => x.effort.never || x.effort.kuva.mean >= best.effort.kuva.mean * .95));
  // trabar un estorbo baja la probabilidad; con la forma de dos buenas no se llega a tres
  assert.match(L.rows[3].why, /baja|más Kuva/); const two = o.makeOdds(riven('torid', [[CC], [MS]]), null, R).locks({ kind: 'wish', want: [CC, MS, DMG] }); assert.equal(two.best, o.LATER); assert.match(two.rows[1].why, /2\+0 no se puede/); assert.ok(two.rows[1].effort.never);
  // una meta con la mala que ya tienes también se puede buscar trabándola
  const neg = O.goal({ kind: 'wish', want: [CC, MS, DMG], neg: { ok: [SC], none: false } }, { lock: 3 }); assert.ok(neg.p > O.goal({ kind: 'wish', want: [CC, MS, DMG], neg: { ok: [SC], none: false } }).p * 10);
  assert.equal(O.goal({ kind: 'better' }, { lock: 7 }).ok, false);
  // trabar la mala no está confirmado, y así se dice
  assert.ok(!/comprobado/.test(L.rows[4].note) && /ninguna nota oficial/.test(L.rows[4].note));
  // cuando trabar sale apenas más barato, no se dice que sin traba gasta menos
  let easy = 0; for (const m of [.92, .95, 1, 1.05]) for (const n of [.92, 1, 1.08]) for (const done of [0, 1, 4]) { const l = o.makeOdds(riven('trumna', [[CC, m], ['magazine_capacity', n]], ['damage_vs_infested']), item('Trumna Prime'), R, { done }).locks({ kind: 'better', metric: 'damage' }), mean = x => (x.effort.never ? Infinity : x.effort.kuva.mean), b = l.rows.find(x => x.best), min = Math.min(...l.rows.map(mean)); assert.ok(mean(b) <= min / .95); if (l.best === null && mean(b) > min * 1.001) { easy++; assert.equal(l.why[0], o.TXT.lEasy); } }
  assert.ok(easy > 0, 'hay empates que revisar');
});

test('trabar en cuanto salga lo que sirve: contra una simulación por etapas', () => {
  const N = 12000, cases = [[[ZOOM, 'recoil'], null, 3, 'any', 0], [[ZOOM, 'recoil'], null, 2, 'any', 0], [[ZOOM, 'recoil'], null, 2, 'none', 12], [['gas', 'recoil', HEAT], SC, 1, 'any', 3]], WANT = [CC, CD, MS];
  for (const [at, [pos, neg, need, malas, done]] of cases.entries()) {
    const gas = pos.includes('gas'), want = gas ? [CC, CD] : WANT, O = o.makeOdds(riven('torid', pos.map(k => [k]), neg && [neg]), item('Torid'), R, { done }), g = { kind: 'wish', want, need: gas ? 2 : need, neg: malas }, x = O.later(g), rand = mulberry(40 + at), K = [], form = gas ? '3+1' : null;
    for (let i = 0; i < N; i++) { let c = done, k = 0, keep = null, shape = form; for (;;) {
      k += o.kuvaOf(c++, keep ? 2 : 1); let d; if (gas) { const bag = O.pool.good.filter(a => a.slug !== keep?.k), l = keep ? [keep.k] : []; while (l.length < 2) l.push(bag.splice(Math.floor(rand() * bag.length), 1)[0].slug); d = { sh: form, pos: l, neg: SC }; } else d = draw(rand, O.pool, { keep, shape });
      const h = d.pos.filter(q => want.includes(q)); if (h.length >= g.need && (malas === 'any' || !d.neg)) break; const hit = h.find(q => x.stats.includes(q)); if (!keep && hit && x.shapes.includes(d.sh)) { keep = { k: hit, good: true }; shape = d.sh; } } K.push(k); }
    K.sort((a, b) => a - b); const e = x.effort.kuva, mean = sum(K) / N; near(e.mean, mean, mean * .04, `caso ${at} promedio`); near(e.median, K[N / 2], K[N / 2] * .06, `caso ${at} mediana`); near(x.in(e.p90), K.filter(k => k <= e.p90).length / N, .015, `caso ${at} con esa Kuva`);
    const L = O.locks(g), free = L.rows[0].effort.kuva.mean; assert.equal(L.best, o.LATER); assert.ok(e.mean < free * .5, `${e.mean} contra ${free}`); assert.equal(L.why[0], o.TXT.gBest); const b = L.rows.at(-1); assert.ok(b.best && b.label === o.TXT.gName && /pierdes el que tienes hoy/.test(b.note)); near(O.budget(g, e.median, { lock: o.LATER }).p, .5, .05, 'presupuesto');
  }
  // sin Riven también se calcula; si ya lo cumple con una sola, no hay nada que trabar
  const U = o.makeOdds({ weapon: 'torid' }, null, R), u = U.later({ kind: 'wish', want: WANT, need: 2 }); assert.ok(u.effort.kuva.mean < U.goal({ kind: 'wish', want: WANT, need: 2 }).effort.kuva.mean * .5); assert.match(u.how, /una de las que buscas en un Riven de 3 buenas/); assert.equal(U.later({ kind: 'wish', want: [CC], need: 1 }), null); assert.equal(U.later({ kind: 'wish', want: [] }), null);
  // «uno mejor que el tuyo»: se menciona con su riesgo, nunca se recomienda
  const B = o.makeOdds(riven('brakk', [[MS], [CC], [CD]]), item('Kuva Brakk'), R), g = { kind: 'better', metric: 'damage' }, l = B.locks(g); assert.notEqual(l.best, o.LATER); assert.ok(l.rows.every(q => q.at !== o.LATER)); assert.match(l.why.join(' '), /Sin arriesgar el que tienes.*No se recomienda: perderías/); assert.notEqual(B.advise(g, { kuva: 150000 }).lock, o.LATER);
});

test('daño eléctrico y otras armas sin vía rápida: cuenta todo lo que sube el daño', () => {
  for (const [n, seed] of [['Lanka', 21], ['Amprex', 22]]) {
    const it = item(n), w = R.weapon(it), r = riven(it, [[ZOOM], ['damage_vs_grineer']]), O = o.makeOdds(r, it, R), c = O.cycle({ lock: 0, metric: 'damage' }), M = v.meter(it, R, {}), rand = mulberry(seed), N = 6000; let hit = 0; assert.equal(c.exact, false, n);
    for (let i = 0; i < N; i++) { const d = draw(rand, O.pool, { keep: { k: ZOOM, good: true }, shape: '2+0' }), a = v.attrOf(w, d.pos[1], R), m = v.midStat(a, '2+0', true, w, R).v, t = .9 + .2 * rand(); if (M.gain({ pos: [r.pos[0], { k: a.slug, v: a.unit === 'multiply' ? 1 + (m - 1) * t : m * t }], neg: null }).damage > (100 + O.cur.damage) * 1.03 - 100) hit++; }
    near(c.better.p, hit / N, o.ERR, n);
  }
});

test('Riven Splicing: uniones de hoy, qué juntar y el rasgo unido que se conserva', () => {
  const r = riven('torid', [[TOX, 1.05], [HEAT, .95], [MS]], [ZOOM]), O = o.makeOdds(r, null, R), S = O.splices(); assert.deepEqual(S.list.map(x => x.k), ['gas']); const g = S.list[0]; assert.equal(g.random, 'good'); assert.deepEqual(g.left, [MS, ZOOM]);
  const a = v.attrOf(R.weapon('torid'), 'gas', R); near(g.v / v.midStat(a, '3+1', true, R.weapon('torid'), R).v, 1.05, .002, 'hereda la tirada más alta'); assert.ok(g.now.p >= 0 && g.now.p <= 1 && g.later.effort.mult === 1); assert.match(g.notes[0], /buena al azar/);
  // con la mala de por medio, lo que sale al azar es malo
  const b = o.makeOdds(riven('torid', [[DMG], [HEAT]], [ZOOM]), null, R).splices().list; assert.deepEqual(b.map(x => [x.k, x.random]), [['weak_point_damage', 'bad']]);
  // unido: se queda, no cuesta doble, la forma no cambia y se puede trabar otro
  const U = o.makeOdds(riven('torid', [['gas'], [CC], [MS]], [ZOOM]), null, R); assert.deepEqual(U.spliced, ['gas']); const s = U.stats(); assert.equal(s.find(x => x.k === 'gas').good.p, 1); near(sum(s.map(x => x.good.p)), 3, 1e-9, 'buenas'); near(sum(s.map(x => x.bad.p)), 1, 1e-9, 'malas'); near(U.wish({ want: ['gas', CC, MS] }).p, 1 / C(U.pool.good.length, 2), 1e-12, 'pareja'); near(U.wish({ want: ['gas', CC, MS] }, { lock: 1 }).p, 1 / (U.pool.good.length - 1), 1e-12, 'pareja con traba');
  assert.equal(U.goal({ kind: 'better' }).effort.mult, 1); assert.equal(U.goal({ kind: 'better' }, { lock: 1 }).effort.mult, 2); assert.equal(U.locks().rows.length, 4); assert.deepEqual(U.splices().list, []); assert.match(U.splices().why, /ya tiene un rasgo unido/); assert.ok(o.makeOdds(riven('torid', [['gas'], [CC], [MS]], [ZOOM]), null, R, { drop: true }).stats().every(x => !x.held));
  assert.match(U.notes[0], /no cambia/); assert.equal(O.wish({ want: ['gas'] }).p, 0); assert.match(O.wish({ want: ['gas'] }).why, /Riven Splicing/);
  // qué juntar: calor ya está en la mano; trabarlo sube la probabilidad
  const f = o.makeOdds(riven('torid', [[HEAT], [CC], [MS]], [ZOOM]), null, R).spliceFor('gas'); assert.equal(f.list[0].have, 1); assert.ok(f.list[0].lock.p > f.list[0].free.p); assert.match(f.list[0].text, /Ya tienes Calor: falta Toxina/); assert.equal(o.makeOdds(riven('torid', [[HEAT], [CC]]), null, R).spliceFor('weak_point_critical_chance').list.length, 2);
  // todas las uniones del documento existen en los datos
  assert.equal(o.recipes('torid', R).length, 18); assert.equal(new Set(o.recipes('torid', R).map(x => x.k)).size, 14); assert.equal(o.recipes('nikana', R).length, 14);
  // la pareja, contra una simulación: por cualquiera de los dos lados
  const rand = mulberry(9), N = 100000, F = o.makeOdds({ weapon: 'torid' }, null, R); let n = 0; for (let i = 0; i < N; i++) { const d = draw(rand, F.pool), all = [...d.pos, d.neg]; if (all.includes(DMG) && (all.includes(ZOOM) || all.includes(MS))) n++; } near(F.spliceFor('weak_point_damage').any.p, n / N, .003, 'pareja');
});

test('consejo: ciclar o quedárselo, y qué lo cambiaría', () => {
  const good = o.makeOdds(riven('Torid', [[MS, 1.09], [DMG, 1.09], [CD, 1.09]], [ZOOM, .92]), item('Torid'), R), bad = o.makeOdds(riven('Torid', [[ZOOM], ['recoil']], [DMG]), item('Torid'), R), a = good.advise(), b = bad.advise();
  assert.equal(a.act, 'keep'); assert.equal(b.act, 'cycle'); assert.ok(b.chance.p > .9 && a.chance.p < .2); for (const x of [a, b]) { assert.ok(x.why.length >= 3 && x.flips.length >= 2); assert.match(x.flips[0], /Kuva/); } assert.match(a.flips[0], /o más/); assert.match(b.flips[0], /menos de/);
  // con más Kuva cambia, justo donde dice; y la sensibilidad acompaña
  assert.equal(good.advise(undefined, { kuva: a.need.kuva }).act, 'cycle'); assert.equal(good.advise(undefined, { kuva: a.need.kuva - 1 }).act, 'keep');
  assert.match(good.advise(undefined, { kuva: 50000 }).why[0], /(^|[^s] )50,000 de Kuva/, 'lo que tú escribiste se dice tal cual, sin «unos»'); assert.doesNotMatch(good.advise(undefined, { kuva: 51234 }).why[0], /unos/); assert.match(good.advise(undefined, { kuva: 51234 }).why[0], /51,234 de Kuva/);
  const W = o.makeOdds({ weapon: 'torid' }, null, R).advise({ kind: 'wish', want: [CC, MS], need: 1 }); assert.equal(W.sens.length, 4); assert.ok(W.sens[1].p > W.sens[0].p && W.sens.every(s => s.p > .8 && s.act === 'cycle')); assert.match(W.flips[1], /No cambia aunque/);
  const two = o.makeOdds({ weapon: 'torid' }, null, R, { shapes: o.SENS[0][1] }).advise({ kind: 'wish', want: [CC, MS], need: 1 }); near(two.chance.p, W.sens[0].p, 1e-12, 'la sensibilidad es lo mismo que cambiar las formas'); const T = o.makeOdds({ weapon: 'torid' }, null, R).advise({ kind: 'wish', want: [CC, MS, DMG], need: 2 }, { kuva: 60000 }); for (const s of T.sens.filter(z => z.act !== T.act)) assert.ok(T.flips.some(f => f.includes(s.label)));
  // con poca Kuva manda lo que más probabilidad da, y si no alcanza para un ciclo se dice
  const P = o.makeOdds(riven('Torid', [[CC], [HEAT], [MS]], [SC]), item('Torid'), R), few = P.advise({ kind: 'better' }, { kuva: 1000 }); assert.equal(few.lock, null); assert.ok(few.chance.p > 0); assert.equal(few.chance.p, P.budget({ kind: 'better' }, 1000).p); assert.ok(few.why.includes(o.TXT.vFree)); const zero = P.advise({ kind: 'better' }, { kuva: 500 }); assert.ok(zero.short && zero.act === 'keep'); assert.match(zero.why[0], /no alcanza para un ciclo: el siguiente cuesta 900/);
  for (const [n, pos, neg] of [['Torid', [CC, HEAT, MS], SC], ['Hek', [CC, HEAT], null], ['Lex', [CD, TOX], ZOOM], ['Mios', [CC, 'slash_damage', 'chance_to_gain_extra_combo_count'], null], ['Penta', [MS, HEAT, FR], null]]) {
    const Q = o.makeOdds(riven(n, pos.map(k => [k]), neg && [neg]), item(n), R); for (const metric of ['score', 'damage']) for (const kuva of [undefined, 1000, 5000, 20000, 100000]) {
      const g = { kind: 'better', metric }, x = Q.advise(g, { kuva }), L = Q.locks(g), p = Math.max(...L.rows.map(q => Q.budget(g, x.kuva, { lock: q.at }).p)); assert.ok(x.chance.p >= p - .02 - 1e-9, `${n} ${kuva}: ${x.chance.p} contra ${p}`); assert.equal(x.act, p >= .5 ? 'cycle' : 'keep', `${n} ${kuva}`);
      if (x.flips.includes(o.TXT.fLock)) assert.equal(L.sure, true, 'no dice que la forma no importa si la traba depende de ella'); assert.ok(!/(^|\D)100\s%/.test(x.chance.text)); } }
  // varios ciclos nunca lo aseguran
  for (const lock of [undefined, 0]) { const t = P.budget({ kind: 'better' }, 1e8, { lock }).text; assert.match(t, /más de 99\.9/); } assert.match(P.advise({ kind: 'better' }, { kuva: 1e8 }).why[0], /más de 99\.9/); assert.match(b.why[0], /10 ciclos sin traba/);
  assert.equal(good.advise({ kind: 'score', min: 10 }).why[0], o.TXT.met); assert.equal(good.advise({ kind: 'wish', want: ['gas'] }).act, 'keep'); assert.equal(o.makeOdds({ weapon: 'torid' }, null, R).advise().ok, false);
});

test('builds propias, armas sin datos y números imposibles', () => {
  const slot = n => ({ kind: 'mod', mod: mod(n), rank: null, pol: null }), it = item('Nikana Prime'), slots = [...['Pressure Point', 'Organ Shatter', 'Fury', 'Fever Strike', 'North Wind'].map(slot), { kind: 'mod', mod: null, rank: null, pol: null }], arc = raw.arcanes.arcanes?.find?.(a => /Melee Doughty/.test(a.en || a.n)) || raw.catalog.arcanes?.find?.(a => /Melee Doughty/.test(a.en || a.n));
  const r = riven('nikana', [[CC], [HEAT], ['slash_damage']], [RNG]);
  for (const build of [{ u: it.u, slots }, ...(arc ? [{ u: it.u, slots, arcanes: [{ u: arc.u, rank: 5 }] }] : [])]) {
    const O = o.makeOdds(r, it, R, { build }), x = O.cycle({ metric: 'damage' }), C0 = v.meter(it, R, { build }), rand = mulberry(3), w = R.weapon(it); let hit = 0; const N = 2500;
    for (let i = 0; i < N; i++) { const d = draw(rand, O.pool), val = (k, good) => { const a = v.attrOf(w, k, R), m = v.midStat(a, d.sh, good, w, R).v, t = .9 + .2 * rand(); return { k, v: a.unit === 'multiply' ? 1 + (m - 1) * t : m * t }; }; if ((100 + C0.gain({ pos: d.pos.map(k => val(k, true)), neg: d.neg && val(d.neg, false) }).damage) / (100 + O.cur.damage) > 1.03) hit++; }
    near(x.better.p, hit / N, .035, 'build propia'); assert.equal(typeof x.exact, 'boolean');
  }
  const K = o.makeOdds(riven('tombfinger', [[CC], [MS]]), null, R); assert.ok(K.ready && K.stats().length > 20 && K.goal({ kind: 'wish', want: [CC, CD] }).p > 0); assert.equal(K.cycle().ok, false); assert.match(K.cycle().why, /No hay datos de daño/); assert.equal(K.advise().ok, false); assert.equal(K.advise({ kind: 'wish', want: [CC, CD] }).ok, true); assert.equal(K.splices().ok, true);
  const bad = o.makeOdds({ weapon: 'torid', pos: [{ k: CC, v: 999 }, { k: MS, v: 100 }], neg: null, rank: 8 }, null, R); assert.equal(bad.ready, false); assert.ok(bad.why); assert.equal(bad.cur, null); assert.equal(bad.locks().ok, false); assert.equal(bad.cycle().cur, null);
});

test('rápido: por tandas cortas, y cada consulta en menos de 150 ms', async () => {
  const R2 = fresh(), r = riven('Soma', [[CC], [HEAT], [MS]], [SC]), O = o.makeOdds(r, item('Soma'), R2); let longest = 0, total = 0, turns = 0; const g = O.steps();
  for (let s; !s?.done;) { const t = performance.now(); s = g.next(); const d = performance.now() - t; longest = Math.max(longest, d); total += d; turns++; }
  assert.ok(turns > 10); assert.ok(longest < 150, `tanda de ${longest.toFixed(0)} ms`);
  const time = f => { const t = performance.now(); f(); return performance.now() - t; }, each = [() => O.stats(), () => O.cycle(), () => O.cycle({ metric: 'damage' }), () => O.locks(), () => O.advise(), () => O.wish({ want: [CC, MS] }), () => O.splices(), () => O.after(10)].map(time); assert.ok(each.every(t => t < 150), each.map(t => t.toFixed(0)).join());
  console.log(`  preparar todo: ${total.toFixed(0)} ms en ${turns} tandas, la más larga ${longest.toFixed(0)} ms; consultas: ${each.map(t => t.toFixed(0)).join(', ')} ms`);
  assert.equal(await o.inSlices(o.makeOdds(r, item('Soma'), fresh()).steps(), { slice: 5 }), true); let n = 0; assert.equal(await o.inSlices(o.makeOdds(r, item('Soma'), fresh()).steps(), { slice: 0, alive: () => ++n < 3 }), undefined);
});

test('redondeo sin falsa precisión y textos en los dos idiomas', () => {
  const n = s => s.replace(/\u00a0/g, ' '); assert.deepEqual([0, .0004, .0012, .0349, .1249, .996, .9996, 1].map(p => n(o.pctOf(p))), ['0 %', 'menos de 0.1 %', '0.1 %', '3.5 %', '12 %', '99.6 %', 'más de 99.9 %', '100 %']);
  assert.equal(o.oneIn(1 / 1337), '1 de cada 1,300'); assert.equal(o.oneIn(.9), null); assert.equal(o.kuvaText(16450), 'unos 16,000 de Kuva'); assert.equal(o.kuvaText(900), '900 de Kuva'); assert.equal(o.cyclesText(1), '1 ciclo'); assert.equal(o.cyclesText(137), 'unos 140 ciclos');
  const es = Object.values(o.TXT), marks = s => [...s.matchAll(/\{\d\}/g)].map(m => m[0]).sort().join(); assert.equal(new Set(es).size, es.length); for (const s of es) { assert.ok(o.TXT_EN[s], s); assert.equal(marks(s), marks(o.TXT_EN[s]), s); }
  // todo lo que devuelve sale de una plantilla con traducción (o de riven-core.js), y sin huecos
  const all = { ...o.TXT_EN, ...v.TXT_EN }, re = Object.keys(all).map(s => new RegExp('^' + s.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '[\\s\\S]*?') + '$')), O = o.makeOdds(riven('Torid', [[TOX], [HEAT], [MS]], [SC]), item('Torid'), R), out = [];
  const walk = (x, k) => { if (typeof x === 'string') { if (/^(why|text|one|note|notes|flips|word)$/.test(k)) out.push(x); assert.ok(!/undefined|NaN|\{\d\}/.test(x), x); } else if (Array.isArray(x)) x.forEach(y => walk(y, k)); else if (x && typeof x === 'object') for (const q in x) walk(x[q], q); else if (typeof x === 'number') assert.ok(!Number.isNaN(x), k); };
  for (const x of [O.stats(), O.cycle(), O.cycle({ metric: 'damage' }), O.locks(), O.splices(), O.spliceFor('gas'), O.advise(), O.advise({ kind: 'better' }, { kuva: 1000 }), O.advise({ kind: 'better' }, { kuva: 1 }), O.locks({ kind: 'wish', want: [CC, CD, DMG], need: 2 }), O.advise({ kind: 'wish', want: [CC, CD, DMG], need: 2 }), O.notes, O.goal({ kind: 'score', min: 99 })]) walk(x, 'why'); for (const s of new Set(out)) assert.ok(/^[\d.,]+\u00a0%$/.test(s) || re.some(e => e.test(s)), s);
});
