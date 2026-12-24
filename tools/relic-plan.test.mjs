// Planeador de reliquias: lo exacto contra una simulación y una cuenta completa hechas aparte, tablas de la wiki, refinado, trazas, filtros y tandas de precios.
// Se corre con node --test tools/relic-plan.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as r from '../app/js/relic-plan-core.js';
import { createQueue, GONE } from '../app/js/market-core.js';

const catalog = JSON.parse(readFileSync(new URL('../app/data/catalog.json', import.meta.url), 'utf8')), NOW = Date.UTC(2026, 11, 24, 18), MIN = 6e4, H = 60 * MIN;
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} contra ${b} (margen ${e})`), sum = l => l.reduce((a, b) => a + b, 0), plain = s => s.replace(/\u00a0/g, ' ');
const mulberry = s => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = s => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h >>> 0; };
const NO_TRADE = /Forma|Exilus Weapon|Kuva$|Riven Sliver/, DUC = { C: 15, U: 45, R: 100 };

/* Un market de mentira: cada premio con su precio fijo, sacado de su ruta. */
const rarity = new Map(); for (const x of catalog.relics) for (const w of x.r) rarity.set(w.u, w.ra);
const market = (u, en) => (!u || NO_TRADE.test(en) ? null : { s: 's' + hash(u), ...(/Prime/.test(en) && { d: DUC[rarity.get(u)] }) });
const price = u => 2 + hash(u) % 60, bySlug = new Map([...rarity.keys()].map(u => ['s' + hash(u), u]));
const quote = ref => ({ sell: price(bySlug.get(ref)), buy: Math.floor(price(bySlug.get(ref)) / 2), t: NOW - 2 * H });
const plan = (more = {}) => r.makePlan({ catalog, market, quote, now: NOW, ...more });
const partSet = new Set(catalog.items.flatMap(i => i.parts.map(p => p.u))), partOf = u => [u, u.replace(/Blueprint$/, 'Component')].find(x => partSet.has(x));
const rel = n => catalog.relics.find(x => x.n === n) || assert.fail(n), A = 'Lith A13', needOf = (n, ...ks) => new Set(ks.map(k => partOf(rel(n).r[k].u)));

/* Cuenta aparte: no usa nada del planeador. pay(premio) → [puntos para elegir, platino, ducados, falta]. */
const pct = [[2, 11, 76 / 3], [4, 13, 70 / 3], [6, 17, 20], [10, 20, 50 / 3]];
const odds = (n, k) => rel(n).r.map(w => pct[k]['RUC'.indexOf(w.ra)] / 100);
const payer = (by, need, first) => w => {
  const it = market(w.u, w.n), pl = it ? price(w.u) : 0, du = it?.d || 0, miss = need.has(partOf(w.u)) ? 1 : 0;
  const score = by === 'plat' ? pl : by === 'ducats' ? (first && miss ? 0 : du) : by === 'missing' ? miss * 1e6 + pl : Math.max(pl, du * .1) + 20 * miss;
  return [score + (first ? miss * 1e9 : 0) + miss * 1e-4 + pl * 1e-7 + du * 1e-10, pl, du, miss];
};
function every(members, pay) {   // las 6^n combinaciones, una por una
  const T = members.map(([n, k]) => { const o = odds(n, k); return rel(n).r.map((w, i) => [o[i], pay(w)]); }), out = [0, 0, 0, 0];
  const go = (i, p, best) => { if (i === T.length) { out[0] += p * best[1]; out[1] += p * best[2]; out[2] += p * best[3]; return; } for (const [q, v] of T[i]) go(i + 1, p * q, !best || v[0] > best[0] ? v : best); };
  go(0, 1, null); return out;
}
function roll(members, pay, N, rand) {   // dados
  const T = members.map(([n, k]) => { const o = odds(n, k); let a = 0; return rel(n).r.map((w, i) => [a += o[i], pay(w)]); }), m = [0, 0, 0], v = [0, 0, 0];
  for (let i = 0; i < N; i++) { let best = null; for (const t of T) { const x = rand() , hit = (t.find(([c]) => x < c) || t[5])[1]; if (!best || hit[0] > best[0]) best = hit; } for (let j = 0; j < 3; j++) { m[j] += best[j + 1]; v[j] += best[j + 1] ** 2; } }
  return m.map((s, j) => ({ mean: s / N, err: Math.sqrt(Math.max(0, v[j] / N - (s / N) ** 2) / N) }));
}

test('las probabilidades de cada reliquia suman 100 % y salen de la tabla publicada', () => {
  assert.deepEqual([25.33, 23.33, 20, 16.67, 11, 2].map(c => r.exactPct(c) * 3), [76, 70, 60, 50, 33, 6]);
  const P = plan(); let holes = 0;
  for (const x of catalog.relics) for (let k = 0; k < 4; k++) { const G = P.open(x, { refine: k }); near(sum(G.picks.map(p => p.p)) + G.gap, 1, 1e-9, x.n); if (x.r.length === 6) assert.equal(G.gap, 0, x.n); else { holes++; assert.ok(G.atLeast && G.notes.some(t => /le falta/.test(t) || /les falta/.test(t)), x.n); near(G.gap, .11 + [0, .02, .06, .09][k], 1e-9); } }
  assert.equal(holes, catalog.relics.filter(x => x.r.length < 6).length * 4);
});

test('tablas de la wiki: ducados por escuadrón y rara en grupo de 4', () => {
  // Void_Relic, 24-dic-2026: 15, 45 y 100 ducados, sin Forma; fila = nivel, columna = 1 a 4 jugadores
  const wiki = [[23.3, 29.9, 35.1, 39.3], [26.2, 34.6, 41, 46.1], [30.3, 40.6, 47.8, 53.2], [35.5, 48, 56.2, 62]];
  const P = plan(), pure = catalog.relics.find(x => x.r.length === 6 && !x.r.some(w => NO_TRADE.test(w.n)) && x.r.every(w => rarity.get(w.u) === w.ra));
  wiki.forEach((row, k) => row.forEach((v, i) => near(P.open(pure, { by: 'ducats', refine: k, squad: i + 1 }).value, v, .0501, `nivel ${k}, ${i + 1}`)));
  const M = plan({ missing: new Set([partOf(pure.r.find(w => w.ra === 'R').u)]) }), rare = (a, b) => M.group([...Array(a).fill({ n: pure.n, refine: 3 }), ...Array(b).fill({ n: pure.n, refine: 0 })]).any * 100;
  [[0, 7.76], [1, 15.29], [2, 22.21], [3, 28.56], [4, 34.39]].forEach(([a, v]) => near(rare(a, 4 - a), v, .0051, `${a} radiantes`));
});

test('exacto contra las 6^n combinaciones y contra una simulación con dados', () => {
  const need = needOf(A, 1, 4), P = plan({ missing: need }), rand = mulberry(19), B = 'Meso K9', C = 'Neo Y2', D = 'Axi D6';
  const teams = [[[A, 0]], [[A, 3], [A, 3]], [[A, 1], [A, 1], [A, 1]], [[A, 3], [A, 3], [A, 3], [A, 3]], [[A, 3], [A, 0], [A, 0], [A, 0]], [[A, 2], [B, 0]], [[A, 3], [B, 1], [C, 2]], [[A, 3], [B, 3], [C, 0], [D, 1]]];
  let far = 0, n = 0;
  for (const by of ['plat', 'ducats', 'missing', 'mix']) for (const first of [false, true]) for (const t of teams) {
    const G = P.group(t.map(([n, refine]) => ({ n, refine })), { by, first }), pay = payer(by, need, first), E = every(t, pay), tag = `${by} ${first} ${JSON.stringify(t)}`;
    near(G.pl, E[0], 1e-9, tag); near(G.du, E[1], 1e-9, tag); near(G.need, E[2], 1e-9, tag);
    if (first || by === 'missing') near(G.need, G.any, 1e-9, tag);
    roll(t, pay, 60000, rand).forEach((s, i) => { const z = Math.abs(s.mean - [G.pl, G.du, G.need][i]) / (s.err || 1e-9); n++; if (z > 3) far++; assert.ok(z < 5, `${tag}: ${z} errores estándar`); });
  }
  assert.ok(far <= n * .02, `${far} de ${n} a más de 3 errores estándar`);
  // con el mismo equipo, open() y group() dicen lo mismo; y «solo tú refinas» deja a los demás intactos
  assert.equal(P.open(A, { refine: 3, squad: 4 }).value, P.group(Array(4).fill({ n: A, refine: 3 })).value);
  assert.equal(P.open(A, { refine: 3, squad: 4, who: 'me' }).value, P.group([{ n: A, refine: 3 }, ...Array(3).fill({ n: A, refine: 0 })]).value);
  assert.equal(P.open(A, { refine: 3, mates: [{ n: B, refine: 1 }] }).value, P.group([{ n: A, refine: 3 }, { n: B, refine: 1 }]).value);
});

test('metas: la pieza que falta se elige primero y se cuenta aparte', () => {
  const need = needOf(A, 4), P = plan({ missing: need }), free = P.open(A, { by: 'ducats', squad: 4 }), keep = P.open(A, { by: 'ducats', squad: 4, first: true });
  assert.ok(keep.need > free.need && keep.value < free.value); near(keep.value, keep.du - keep.duKeep, 1e-9); near(P.open(A, { by: 'missing' }).value, 76 / 300, 1e-12);
  const mix = P.open(A, { by: 'mix', mix: { need: 0, ducat: 0 } }); near(mix.value, P.open(A).value, 1e-9); assert.ok(P.open(A, { by: 'mix' }).value > mix.value); assert.ok(P.open(A, { by: 'mix' }).notes.some(t => /^Estimación/.test(t)));
  // el plano y su pieza se llaman distinto en el catálogo: se reconocen igual
  const saryn = rel('Lith A1').r.find(w => /SarynPrimeHelmetBlueprint/.test(w.u)); assert.ok(plan({ missing: new Set([partOf(saryn.u)]) }).value(saryn).need);
});

test('premios sin precio: 0 y dicho, nunca inventado', () => {
  const w = rel('Lith A1').r, forma = w.find(x => /Forma/.test(x.n)), P = plan(), one = (more, o) => plan(more).value(w[0], o);
  assert.deepEqual([P.value(forma).pl, P.value(forma).du, P.value(forma).plWhy], [0, 0, 'untrade']);
  const kuva = rel('Requiem I').r.find(x => /Kuva/.test(x.n)); assert.deepEqual([P.value(kuva).q, P.value(kuva).pl], [1200, 0]);
  assert.equal(one({ quote: () => null }).plWhy, 'unasked'); assert.equal(one({ quote: () => ({ sell: null, buy: null, t: NOW }) }).plWhy, 'empty'); assert.equal(one({ market: () => undefined }).plWhy, 'nolist');
  const buy = one({ quote: () => ({ sell: null, buy: 7, t: NOW }) }); assert.deepEqual([buy.pl, buy.plWhy], [7, 'buy']); assert.equal(one({ quote: () => ({ sell: 9, buy: null, t: NOW }) }, { price: 'buy' }).plWhy, 'nobuy');
  const half = plan({ quote: ref => (hash(ref) % 2 ? quote(ref) : null) }), G = half.open('Lith A1'); assert.ok(G.blind.length && G.atLeast && /^al menos /.test(G.text)); assert.ok(G.value <= P.open('Lith A1').value);
  assert.ok(!P.open('Lith A1').atLeast, 'la Forma no vuelve dudosa la cuenta'); for (const x of G.picks) assert.ok(x.plWhy === null || r.WHY[x.plWhy]);
  const none = plan({ quote: () => null }).refine(A); assert.ok(!none.worth && none.unsure); assert.equal(none.text, r.TXT.gBlind);
  assert.ok(plan({ market: () => undefined }).open(A, { by: 'ducats' }).atLeast); assert.equal(plan({ market: () => undefined, missing: needOf(A, 0) }).open(A, { by: 'missing' }).atLeast, false);
});

test('refinar: costo, ganancia por traza y consejo', () => {
  assert.deepEqual(r.COST, [0, 25, 50, 100]); assert.equal(r.maxTraces(13), 750); assert.equal(r.maxTraces(30), 1600);
  const w = rel(A).r, only = k => plan({ quote: ref => ({ sell: ref === 's' + hash(w[k].u) ? 100 : 1, buy: 1, t: NOW }) }), rare = only(0).refine(A), common = only(5).refine(A);
  // rara de 100 y lo demás a 1: 2, 4, 6 y 10 % → 2.98, 4.96, 6.94 y 10.9
  rare.levels.forEach((l, i) => near(l.value, 1 + .99 * [2, 4, 6, 10][i], 1e-9)); assert.equal(rare.best, 3); assert.equal(rare.levels[3].cost, 100); near(rare.levels[3].per100, 7.92, 1e-9); near(rare.levels[1].per100, 7.92, 1e-9); assert.equal(rare.thrifty, 1);
  assert.match(plain(rare.text), /^Con trazas de sobra, Radiante: ganas 7\.9 pl más por 100 trazas\. Si andas corto, Excepcional/);
  assert.ok(!common.worth); assert.equal(common.text, r.TXT.gNo); assert.equal(common.best, 0);
  const more = only(0).refine(A, { from: 1 }); assert.deepEqual(more.levels.map(l => l.cost), [0, 25, 75]); near(more.levels[2].gain, 5.94, 1e-9); assert.equal(only(0).refine(A, { from: 3 }).text, r.TXT.gTop);
  assert.equal(plan().refine(A, { by: 'missing' }).text, r.TXT.gZero);
  // solo tú refinas: tu ganancia es menor que si refinan los cuatro
  const G = o => only(0).refine(A, { squad: 4, ...o }).levels[3].gain; assert.ok(G({}) > G({ who: 'me' }) && G({ who: 'me' }) > 0);
  // una reliquia que no se refina
  const flat = { n: 'X', e: 'Requiem', v: false, r: w.map(x => ({ ...x, c: [x.c[0], 0, 0, 0] })), loc: [] }, F = r.makePlan({ catalog: { ...catalog, relics: [flat] }, market, quote, now: NOW }); assert.equal(F.refine('X').levels.length, 1); assert.equal(F.rank({ refine: 3 }).rows[0].refine, 0);
});

test('repartir trazas: igual que probar todas las opciones', () => {
  const owned = { 'Lith A13': 2, 'Meso K9': 1, 'Neo Y2': 2 }, P = plan({ owned }), copies = Object.entries(owned).flatMap(([n, k]) => Array(k).fill(P.refine(n).levels.map(l => [l.cost, l.gain])));
  for (const T of [0, 24, 25, 60, 100, 175, 300, 500, 9999]) {
    let best = 0; const go = (i, left, g) => { if (i === copies.length) { best = Math.max(best, g); return; } for (const [c, x] of copies[i]) if (c <= left) go(i + 1, left - c, g + x); }; go(0, T, 0);
    const s = P.spend(T); near(s.gain, best, 1e-9, String(T)); assert.ok(s.used <= T); assert.equal(s.used + s.left, T); near(sum(s.list.map(x => x.cost)), s.used, 0); for (const x of s.list) assert.ok(x.k <= owned[x.n]);
  }
  assert.equal(P.spend(0).text, r.TXT.sNone); assert.equal(plan().spend(500).gain, 0);
});

test('probabilidad en N aperturas', () => {
  const need = needOf(A, 0, 1), P = plan({ missing: need }), c = P.chance(A, 10, { refine: 3 }); near(c.p, .3, 1e-12); near(c.all, 1 - .7 ** 10, 1e-12); assert.deepEqual([c.half, c.most], [2, 7]); assert.deepEqual(c.parts.map(x => +x.p.toFixed(6)), [.2, .1]);
  near(P.chance(A, 5, { refine: 3, squad: 4 }).all, 1 - .7 ** 20, 1e-12); near(P.chance(A, 3, { refine: 3, mates: [{ n: 'Meso K9', refine: 0 }] }).p, .3, 1e-9);
  const rand = mulberry(5), N = 60000; let hit = 0; for (let i = 0; i < N; i++) { let ok = false; for (let j = 0; j < 3 * 2; j++) { const x = rand(); if (x < .1 || (x >= .1 && x < .3)) ok = true; } hit += ok; } near(hit / N, P.chance(A, 3, { refine: 3, squad: 2 }).all, .006);
  assert.equal(plan().chance(A, 50).text, r.TXT.pNone); assert.equal(plan().chance(A, 50).half, null); assert.equal(r.triesFor(1, .9), 1); assert.equal(r.triesFor(.5, .5), 1); assert.equal(r.atLeastOnce(1, 0), 0); assert.equal(r.atLeastOnce(.2, 0), 0);
  // varias reliquias juntas
  const s = P.session([{ n: A, times: 3, refine: 3 }, { n: 'Meso K9', times: 4 }]); assert.equal(s.runs, 7); near(s.pl, 3 * P.open(A, { refine: 3 }).pl + 4 * P.open('Meso K9').pl, 1e-9); near(s.any, 1 - .7 ** 3 * (1 - P.open('Meso K9').any) ** 4, 1e-9);
});

const fis = (tier, more = {}) => ({ tier, missionType: 'Capture', activation: new Date(NOW - 10 * MIN).toISOString(), expiry: new Date(NOW + 40 * MIN).toISOString(), isHard: false, isStorm: false, ...more });
const world = (...f) => ({ data: { fissures: f }, at: NOW - MIN, error: null });
test('lista ordenada, filtros y fisuras abiertas', () => {
  const P = plan({ owned: { 'Lith A13': 2, 'Lith A1': 1 }, missing: needOf(A, 0), world: world(fis('Neo'), fis('Lith', { expiry: new Date(NOW - 1).toISOString() }), fis('Meso', { isHard: true }), fis('Axi', { isStorm: true, activation: new Date(NOW + MIN).toISOString() })) });
  const all = P.rank(); assert.equal(all.total, catalog.relics.length); for (let i = 1; i < all.rows.length; i++) assert.ok(all.rows[i - 1].value >= all.rows[i].value - 1e-9);
  assert.ok(P.rank({ era: 'Axi', vault: 'out' }).rows.every(x => x.rel.e === 'Axi' && !x.rel.v)); assert.equal(P.rank({ vault: 'in' }).total + P.rank({ vault: 'out' }).total, all.total);
  assert.deepEqual(P.rank({ mine: true }).rows.map(x => x.rel.n).sort(), ['Lith A1', 'Lith A13']); assert.ok(P.rank({ useful: true }).rows.every(x => x.rel.r.some(w => partOf(w.u) === partOf(rel(A).r[0].u)))); assert.equal(P.rank({ limit: 5 }).rows.length, 5); assert.equal(P.rank({ q: 'lith a13' }).total, 1);
  assert.deepEqual([...new Set(P.rank({ live: 'any' }).rows.map(x => x.rel.e))].sort(), ['Meso', 'Neo']); assert.deepEqual([...new Set(P.rank({ live: 'normal' }).rows.map(x => x.rel.e))], ['Neo']); assert.equal(P.rank({ live: 'storm' }).total, 0); assert.equal(P.rank({ live: 'storm' }).empty, r.TXT.eLive);
  for (const x of P.rank({ refine: 'best', era: 'Lith' }).rows) near(x.value, Math.max(...[0, 1, 2, 3].map(k => P.open(x.rel, { refine: k }).value)), 1e-9);
  const omnia = plan({ world: world(fis('Omnia')) }).rank({ live: 'any' }).rows; assert.deepEqual([...new Set(omnia.map(x => x.rel.e))].sort(), ['Axi', 'Lith', 'Meso', 'Neo']);
  const van = P.rank({ era: 'Vanguard' }); assert.equal(van.rows[0].fissures, null); assert.deepEqual(all.rows.find(x => x.rel.e === 'Lith').fissures, []);
  const off = plan().rank({ live: 'any' }); assert.equal(off.total, 0); assert.equal(off.empty, r.TXT.fNone); const old = plan({ world: { ...world(fis('Neo')), at: NOW - 3 * H, error: 'x' } }).rank({ live: 'any' }); assert.ok(old.live.stale && old.notes.some(t => /hace 3 h/.test(t)) && old.total);
  const G = l => P.group(l.map(n => ({ n, refine: 0 }))).fit; assert.equal(G([A, 'Lith A1']), 'same'); assert.equal(G([A, 'Meso K9']), 'omnia'); assert.equal(G([A, 'Requiem I']), 'no'); assert.equal(G([A, 'Vanguard C1']), null);
  const t0 = performance.now(); P.rank({ refine: 'best', squad: 4 }); assert.ok(performance.now() - t0 < 1500);
});

test('de cuándo son los precios y qué falta consultar', () => {
  const owned = { 'Lith A1': 3, 'Meso K9': 1 }, miss = needOf('Neo Y2', 0), none = plan({ owned, missing: miss, quote: () => null }), U = none.updatePlan({ cap: Infinity }), refs = U.batches.flatMap(b => b.refs);
  const tradeable = new Set(catalog.relics.flatMap(x => x.r).map(w => market(w.u, w.n)?.s).filter(Boolean)); assert.equal(U.total, tradeable.size); assert.equal(new Set(refs).size, refs.length); assert.equal(U.batches[0].why, 'mine'); assert.ok(U.batches.every(b => b.refs.length <= 30));
  const first = refs.slice(0, U.batches.filter(b => b.why === 'mine').flatMap(b => b.refs).length); for (const n of Object.keys(owned)) for (const w of rel(n).r) { const it = market(w.u, w.n); if (it) assert.ok(first.includes(it.s)); }
  assert.deepEqual([...new Set(U.batches.map(b => b.why))], ['mine', 'need', 'out', 'vault']); near(U.secs, U.total * .35, 1e-9); assert.equal(none.prices().text, r.TXT.aNone); assert.match(U.text, new RegExp(`^Consultas que faltan: ${U.total}\\.`));
  assert.equal(none.updatePlan().cut, Math.max(0, U.total - 900)); const C = none.updatePlan({ cap: 260 }); assert.equal(C.total, 260); assert.equal(C.cut, U.total - 260); assert.match(C.more, /^Se dejaron fuera/);
  // lo reciente no se repite; de lo demás, primero lo que nunca se pidió y luego lo más viejo
  const at = new Map(first.map((s, i) => [s, i === 0 ? NOW - H : i === 1 ? NOW - 30 * H : i === 2 ? NOW - 50 * H : null])), P = plan({ owned, quote: s => (at.get(s) ? { sell: 5, buy: 4, t: at.get(s) } : null) }), M = P.updatePlan({ scope: 'mine' }), l = M.batches.flatMap(b => b.refs);
  assert.equal(M.fresh, 1); assert.ok(!l.includes(first[0])); assert.deepEqual(l.slice(-2), [first[2], first[1]]); const old = P.prices(['Lith A1', 'Meso K9']); assert.match(old.text, /el más nuevo es de hace 1 h y el más viejo de hace 2 días\.$/); assert.match(old.more, /^Faltan por consultar: \d+ de \d+\.$/);
  assert.equal(plan({ owned }).updatePlan({ scope: 'mine' }).text, r.TXT.uFresh); const L = r.makePlan({ catalog, now: NOW }).updatePlan(); assert.deepEqual([L.list, L.total, L.text], [1, 0, r.TXT.nNoList]);
});

test('actualizar por tandas: ritmo, sin red, sitio lleno, pantalla cerrada', async () => {
  const plan3 = plan({ quote: () => null }).updatePlan({ scope: ['Lith A13', 'Meso K9', 'Neo Y2'], size: 5 }), quiet = { sleep: async () => {} }; let t = 0; const at = [];
  const queue = createQueue({ now: () => t, sleep: async ms => { t += ms; } }), ask = ref => queue.add(ref, async () => { at.push(t); return ref; }), steps = [];
  const ok = await r.runPlan(plan3, { ask, onStep: s => steps.push(s.done), sleep: async ms => { t += ms; } }); assert.equal(ok.done, plan3.total); assert.equal(ok.stop, null); assert.equal(steps.at(-1), plan3.total); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 350);
  const fail = (from, msg) => { let i = 0; return async () => { if (i++ >= from) throw new Error(msg); }; };
  const net = await r.runPlan(plan3, { ask: fail(4, 'error sending request'), ...quiet }); assert.deepEqual([net.done, net.failed, net.left, net.stop], [4, 0, plan3.total - 4, 'net']);
  const busy = await r.runPlan(plan3, { ask: fail(2, 'warframe.market respondió 429'), ...quiet }); assert.deepEqual([busy.done, busy.stop], [2, 'busy']);
  const gone = await r.runPlan(plan3, { ask: fail(1, GONE), ...quiet }); assert.deepEqual([gone.stop, gone.text], ['closed', null]);
  let calls = 0; const off = await r.runPlan(plan3, { ask: async () => { calls++; }, online: () => false, ...quiet }); assert.deepEqual([calls, off.stop, off.left], [0, 'net', plan3.total]);
  const lost = await r.runPlan(plan3, { ask: async ref => { if (ref === plan3.batches[0].refs[1]) throw new Error('warframe.market respondió 404'); }, ...quiet }); assert.deepEqual([lost.failed, lost.left, lost.stop], [1, 0, null]);
  const some = await r.runPlan(plan3, { ask: async () => {}, max: 3, ...quiet }); assert.deepEqual([some.done, some.stop], [3, 'max']); let open = true; const shut = await r.runPlan(plan3, { ask: async () => { open = false; }, alive: () => open, ...quiet }); assert.deepEqual([shut.done, shut.stop], [1, 'closed']);
});

test('textos: cada uno con su inglés, sin huecos ni choques con el diccionario', async () => {
  const es = Object.values(r.TXT), marks = s => [...s.matchAll(/\{\d\}/g)].map(m => m[0]).sort().join(); assert.equal(new Set(es).size, es.length); for (const s of es) { assert.ok(r.TXT_EN[s], s); assert.equal(marks(s), marks(r.TXT_EN[s]), s); }
  const P = plan({ missing: needOf(A, 0, 4), owned: { [A]: 3, 'Lith A1': 2 }, quote: ref => (hash(ref) % 3 ? quote(ref) : null), world: { ...world(fis('Neo')), at: NOW - 2 * H } }), out = [], re = es.map(s => new RegExp('^' + s.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '[\\s\\S]*?') + '$'));
  const walk = (x, k) => { if (typeof x === 'string') { assert.ok(!/undefined|NaN|\{\d\}/.test(x), x); if (/^(text|more|note|notes|label|empty)$/.test(k)) out.push(x); } else if (Array.isArray(x)) x.forEach(y => walk(y, k)); else if (x && typeof x === 'object') for (const q in x) walk(x[q], q); else if (typeof x === 'number') assert.ok(!Number.isNaN(x), k); };
  for (const by of Object.keys(r.CRITERIA)) for (const o of [{}, { squad: 4, first: true }]) for (const x of [P.open(A, { by, ...o }), P.refine(A, { by, ...o }), P.spend(300, { by, ...o }), P.chance(A, 4, o), P.session([{ n: A, times: 2 }], { by }), P.rank({ by, ...o, limit: 3, live: 'any' }), P.rank({ by, mine: true })]) walk(x, 'text'); for (const x of [P.updatePlan(), P.prices(), P.open('Vanguard C1'), P.open('Meso D1')]) walk(x, 'text');
  for (const s of new Set(out)) assert.ok(/^[\d.,]+\u00a0%$/.test(s) || re.some(e => e.test(s)), s);
  // con el traductor de verdad: nada queda en español y ningún diccionario dice otra cosa
  globalThis.localStorage = { getItem: () => 'en', setItem() {} }; const dir = new URL('../app/i18n/en/', import.meta.url), dic = (await import('../app/i18n/en/collection.js')).default;
  for (const u of [new URL('../en.js', dir), ...readdirSync(dir).map(f => new URL(f, dir))]) { const m = await import(u), D = m.default || m.EN; for (const [k, v] of Object.entries(r.TXT_EN)) assert.ok(D[k] === undefined || D[k] === v, `${u.pathname}: ${k}`); }
  Object.assign(dic, r.TXT_EN); const { tr } = await import('../app/js/i18n.js'); for (const s of new Set(out)) assert.ok(!/[áéíóúñ¿¡]|\b(de|la|el|los|las|que|con|sin|más|menos|hace|trazas|ducados|reliquias?|precios?)\b/i.test(tr(s)), `${s} → ${tr(s)}`);
});
test('dos copias de la misma pieza: las aperturas son para juntarlas, no para sacar una', () => {
  assert.deepEqual([.2533, .11].map(p => [1, 2].map(k => [r.triesForMany(p, .5, k), r.triesForMany(p, .9, k)])), [[[3, 8], [7, 14]], [[6, 20], [15, 34]]]);
  const [u] = needOf(A, 1), one = plan({ missing: new Set([u]) }).chance(A, 10).parts[0], two = plan({ missing: new Map([[u, 2]]) }).chance(A, 10).parts[0];
  assert.deepEqual([one.k, two.k], [1, 2]); near(one.p, two.p, 1e-12); assert.ok(two.all < one.all && two.half > one.half && two.most > one.most);
  near(two.all, 1 - (1 - two.p) ** 10 - 10 * two.p * (1 - two.p) ** 9, 1e-12);
  assert.deepEqual([r.atLeast(.3, 1, 2), r.atLeast(1, 2, 2), r.atLeast(.3, 5, 0), r.triesForMany(0, .5, 2), r.triesForMany(1, .5, 3)], [0, 1, 1, null, 3]);
});
test('las que ya refinaste: no se propone volver a gastar, ni se tratan como intactas', () => {
  const w = rel(A).r, q = ref => ({ sell: ref === 's' + hash(w[0].u) ? 100 : 1, buy: 1, t: NOW }), P = s => plan({ quote: q, owned: { [A]: s.reduce((a, b) => a + b, 0) }, split: () => s });
  const rad = P([0, 0, 0, 2]).refine(A); assert.deepEqual([rad.from, rad.worth, rad.levels.length], [3, false, 1]); assert.match(rad.text, /Radiante/);
  assert.equal(P([0, 0, 0, 2]).rank({ mine: true }).rows[0].refine, 3); assert.equal(P([0, 0, 0, 2]).rank({ mine: true }).rows[0].cost, 0);
  const both = P([1, 0, 0, 2]).refine(A); assert.deepEqual([both.from, both.best, both.ready], [0, 3, 2]);
  assert.equal(P([1, 0, 0, 0]).refine(A).ready, 0);
  const up = P([1, 0, 0, 0]).rank({ mine: true, refine: 3 }).rows[0]; assert.equal(up.cost, 100); assert.equal(up.now.refine, 0);
});
test('Varzia: qué reliquias trae, hasta cuándo, y nada si ya se fue', () => {
  const p = catalog.relics.find(x => x.v && x.p), until = NOW + 48 * H, v = (more = {}) => ({ data: { vaultTrader: { activation: new Date(NOW - H).toISOString(), expiry: new Date(until).toISOString(), inventory: [{ uniqueName: '/Lotus/StoreItems/Types/Game/Projections/' + p.p, credits: 1 }, { uniqueName: '/Lotus/StoreItems/Otra' }, null], ...more } }, at: NOW });
  const P = plan({ world: v() }); assert.deepEqual(P.trader(p.n), { known: true, until }); assert.equal(P.trader(catalog.relics.find(x => x.v && x.p && x.p !== p.p).n).until, null);
  assert.equal(P.rank({ q: p.n }).rows.find(x => x.rel.n === p.n).varzia, until);
  for (const w of [v({ expiry: new Date(NOW - 1).toISOString() }), v({ activation: new Date(NOW + H).toISOString() }), v({ inventory: [] }), null]) assert.deepEqual(plan({ world: w }).trader(p.n), { known: false, until: null });
});
test('cantidades a mano: con comas, puntos o espacios; lo que no se entiende es null', () => {
  assert.deepEqual(['25', ' 1,250 ', '1.250', '12 000', '7.5', '7,4', '0'].map(t => r.wholeOf(t)), [25, 1250, 1250, 12000, 8, 7, 0]);
  assert.deepEqual(['', 'x', '-3', '1e5', '2 y 3', null].map(t => r.wholeOf(t)), Array(6).fill(null)); assert.equal(r.wholeOf('99999', 300), 300);
});
