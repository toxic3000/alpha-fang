// Maestría: rango 40, cuánto falta y el camino más corto, con el catálogo real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_RANK, rankName, maxRank, masteryPoints, xpForRank } from '../app/js/mastery.js';
import * as core from '../app/js/mastery-core.js';

const J = f => JSON.parse(fs.readFileSync(new URL('../app/data/' + f, import.meta.url), 'utf8'));
const cat = J('catalog.json'), coll = J('collection.json'), where = J('where.json'), es = J('names-es.json').n;
const byId = new Map(cat.items.map(i => [i.u, i])), rel = new Map(cat.relics.map(r => [r.n, r]));
const item = n => cat.items.find(i => i.n === n);
const ctx = (state = {}, more = {}) => ({ items: cat.items, get: u => state[u] || { st: 'none', parts: {} }, coll, next: { where, byId, relic: n => rel.get(n) }, account: null, rank: null, now: 1000, ...more });
const prof = (mr, xp = {}, more = {}) => ({ at: 5, mr, xp, more: { out: {}, ...more } });
const FULL = { railjack: { engineering: 10, gunnery: 10, piloting: 10, tactical: 10, command: 10 }, drifter: { riding: 10, combat: 10, opportunity: 10, endurance: 10 } };

test('rango 40: las 54 que lo tienen, también con el nombre en español', () => {
  // maxLevelCap = 40 en @wfcd/items 1.1276.74 (52 armas) y los dos Necramechs.
  const l = cat.items.filter(i => maxRank(i) === 40);
  assert.equal(l.length, 54);
  assert.ok(l.every(i => i.t === 'Necramech' || /Kuva|Tenet|Coda|Paracesis/.test(i.n)));
  for (const n of ['Dual Coda Torxica', 'Kuva Bramma', 'Paracesis', 'Voidrig']) assert.equal(maxRank(item(n)), 40, n);
  const loc = cat.items.map(i => ({ ...i, en: i.n, n: es[i.u] || i.n }));
  assert.ok(loc.some(i => i.n === 'Torxicas Dobles Coda'));
  assert.deepEqual(loc.filter(i => maxRank(i) === 40).map(i => i.u), l.map(i => i.u));
  assert.deepEqual([masteryPoints(item('Voidrig')), masteryPoints(item('Dual Coda Torxica')), masteryPoints(item('Rhino')), masteryPoints(item('Kuva Ayanga'))], [8000, 4000, 6000, 4000]);
});
test('la carta estelar suma lo que dice la wiki', () => {
  assert.equal(Object.values(coll.nodes).reduce((a, b) => a + b, 0), 14569 + 13 * 1000);
  assert.equal(core.nodePoints(['VenusToMercuryJunction', 'VenusToMercuryJunction', 'NoExiste'], coll.nodes), 1000);
  assert.equal(core.nodePoints(undefined, coll.nodes), null);
});

test('cuánto falta: con todo el perfil la cuenta es exacta', () => {
  const xp = { [item('Rhino').u]: 900000, [item('Hek').u]: 450000, [item('Lex').u]: 50000 };   // 30, 30 y rango 10
  const p = core.progress(ctx({}, { rank: 2, account: prof(2, xp, { intr: { railjack: { engineering: 1 }, drifter: {} }, nodes: { done: 1, steel: 0, tags: ['VenusToMercuryJunction'], steelTags: [] } }) }));
  assert.deepEqual(p.parts, { gear: 6000 + 3000 + 1000, out: 0, railjack: 1500, drifter: 0, nodes: 1000, steel: 0 });
  assert.deepEqual([p.have, p.goal, p.need, p.needMin, p.test, p.unknown], [12500, 22500, 10000, 10000, false, []]);
});
test('cuánto falta: lo que no se sabe se dice y deja un margen', () => {
  const xp = { [item('Rhino').u]: 900000 };
  let p = core.progress(ctx({}, { rank: 10, account: prof(10, xp, { intr: FULL, nodes: { done: 12, steel: 0 } }) }));
  assert.deepEqual([p.parts.nodes, p.parts.steel, p.unknown], [null, 0, ['nodes']]);
  assert.deepEqual([p.have, p.need, p.needMin], [xpForRank(10), xpForRank(11) - xpForRank(10), xpForRank(11) - xpForRank(10)]);
  p = core.progress(ctx({}, { rank: 8, account: prof(8, xp, { intr: FULL, nodes: { done: 12, steel: 0 }, out: { kdrive: ['a'] } }) }));
  assert.deepEqual([p.have, p.need, p.needMin, p.unknown], [xpForRank(8), xpForRank(9) - xpForRank(8), 202500 - 141000 - 27569 - 6000, ['nodes', 'out']]);
  // Un perfil guardado por una versión vieja, sin «more»
  p = core.progress(ctx({}, { rank: 8, account: { at: 5, mr: 8, xp } }));
  assert.deepEqual([p.unknown, p.needMin], [['intr', 'nodes', 'out'], 0]);
});
test('si ya juntas los puntos, falta el examen', () => {
  const p = core.progress(ctx({}, { rank: 1, account: prof(1, { [item('Rhino').u]: 900000, [item('Volt').u]: 900000 }) }));
  assert.deepEqual([p.test, p.need, p.needMin], [true, 0, 0]);
});
test('sin perfil: se supone lo marcado, y si contradice tu rango manda tu rango', () => {
  const st = { [item('Rhino').u]: { st: 'owned', parts: {} } };
  let p = core.progress(ctx(st));
  assert.deepEqual([p.rank, p.have, p.need, p.assumed, p.unknown], [1, 6000, 4000, true, ['profile', 'rank']]);
  p = core.progress(ctx(st, { rank: 0 }));
  assert.deepEqual([p.have, p.need, p.test], [0, 2500, false]);
  assert.equal(core.progress(ctx({}, { rank: 30 })).need, 147500);
});

test('qué conviene: cada cosa con su razón', () => {
  const now = 1000, S = {};
  const rhino = item('Rhino'), pieces = rhino.parts.filter(p => !p.res);
  S[item('Hek').u] = { st: 'owned', parts: {} };
  S[item('Volt').u] = { st: 'building', parts: {}, end: 500 };
  S[item('Boltor').u] = { st: 'building', parts: {}, end: 9000 };
  S[rhino.u] = { st: 'want', parts: Object.fromEntries(pieces.slice(0, 2).map(p => [p.u, true])) };
  const xp = { [item('Hek').u]: 200000, [item('Braton').u]: 450000, [item('Kuva Bramma').u]: 450000, [item('Latron').u]: 50000 };
  S[item('Kuva Bramma').u] = { st: 'owned', parts: {} };
  const c = ctx(S, { rank: 12, account: prof(12, xp), now, count: u => (u === pieces[2].u ? 1 : 0) }), r = core.candidates(c), at = n => r.list.find(x => x.i.n === n);
  const why = (n, k) => at(n).why.find(w => w.c === k);
  assert.deepEqual([at('Hek').kind, at('Hek').pts, why('Hek', 'rank').r], ['level', 1000, 20]);
  assert.deepEqual([at('Volt').kind, at('Boltor').kind, why('Boltor', 'ends').t], ['claim', 'foundry', 9000]);
  assert.deepEqual([at('Rhino').kind, why('Rhino', 'pieces'), why('Rhino', 'loose').n, at('Rhino').miss.map(m => m.u)], ['parts', { c: 'pieces', got: 3, total: 4 }, 1, [pieces[3].u]]);
  assert.deepEqual([at('Strun').kind, why('Strun', 'credits').q], ['credits', 25000]);
  assert.equal(at('Braton'), undefined);   // ya dominado aunque no lo marcaste
  assert.deepEqual([at('Latron').kind, !!why('Latron', 'notMarked')], ['level', true]);
  assert.deepEqual([at('Kuva Bramma').pts, why('Kuva Bramma', 'forma').n], [1000, 5]);
  assert.equal(at('Kuva Hek'), undefined);  // depende de un lich
  assert.equal(at('Tiberon Prime'), undefined); // en la bóveda
  assert.ok(at('Akbronco').why.some(w => w.c === 'uses' && w.q === 2));
  assert.ok(r.list.every(x => x.pts > 0 && x.pts % 100 === 0 && x.e > 0 && Number.isFinite(x.e) && (x.i.mr <= 12 || x.kind === 'level')));
  for (let k = 1; k < r.list.length; k++) assert.ok(r.list[k - 1].e / r.list[k - 1].pts <= r.list[k].e / r.list[k].pts + 1e-9);
  assert.ok(at('Volt').e < at('Rhino').e, 'lo que ya está hecho cuesta menos');
});
test('con todas las piezas solo falta construirlo; con más rango del tuyo, se aparta', () => {
  const i = item('Soma Prime'), S = { [i.u]: { st: 'want', parts: Object.fromEntries(i.parts.filter(p => !p.res).map(p => [p.u, true])) } };
  assert.equal(core.candidates(ctx(S)).list.find(x => x.i === i).kind, 'build');
  const low = core.candidates(ctx(S, { rank: 0 }));
  assert.deepEqual([low.list.some(x => x.i === i), low.locked.map(x => x.i.n).includes('Soma Prime')], [i.mr === 0, i.mr > 0]);
  assert.ok(!core.candidates(ctx(S, { hidden: [i.u] })).list.some(x => x.i === i));
});
test('sin perfil no se inventa el rango de lo que tienes', () => {
  const r = core.candidates(ctx({ [item('Hek').u]: { st: 'owned', parts: {} } }));
  assert.deepEqual([r.fuzzy, r.list.some(x => x.i.n === 'Hek')], [1, false]);
});

test('el camino es el de menos esfuerzo, no el primero que junta', () => {
  const c = (pts, e) => ({ pts, e });
  const a = c(3000, 1), b = c(6000, 5), d = c(3000, 3.9);   // a ojo: a + b (6); lo mejor: a + d (4.9)
  let s = core.shortest([a, b, d], 6000);
  assert.deepEqual([s.take, s.pts, s.enough], [[a, d], 6000, true]);
  assert.deepEqual(core.shortest([a], 5000), { take: [a], pts: 3000, e: 1, enough: false });
  assert.deepEqual(core.shortest([a], 0).take, []);
  // Contra todas las combinaciones, con números al azar pero siempre los mismos.
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) {
    const l = Array.from({ length: 9 }, () => c(Math.ceil(rnd() * 60) * 100, 1 + rnd() * 30)), need = Math.ceil(rnd() * 120) * 100;
    let best = Infinity;
    for (let m = 0; m < 512; m++) { const t = l.filter((_, j) => m >> j & 1); if (t.reduce((x, y) => x + y.pts, 0) >= need) best = Math.min(best, t.reduce((x, y) => x + y.e, 0)); }
    s = core.shortest(l, need);
    assert.equal(s.enough, best < Infinity);
    if (s.enough) assert.ok(Math.abs(s.e - best) < .01, `${s.e} ${best}`);
  }
});
test('camino real de punta a punta, y rápido', () => {
  const c = ctx({}, { rank: 8 }), t = performance.now(), p = core.progress(c), r = core.candidates(c), s = core.shortest(r.list, p.need);
  assert.ok(s.enough && s.pts >= p.need && s.take.length <= 15);
  const L = core.shortest(core.candidates(ctx({}, { rank: 30 })).list, 147500);
  assert.ok(L.enough);
  assert.ok(performance.now() - t < 600, `${performance.now() - t} ms`);
});

test('lo demás que da maestría', () => {
  const m = { intr: { railjack: { engineering: 7 }, drifter: FULL.drifter }, nodes: { done: 1, steel: 0, tags: ['VenusToMercuryJunction'], steelTags: [] } };
  const r = core.rest(ctx({}, { account: prof(5, {}, m) }));
  assert.deepEqual([r.intr.railjack.left, r.intr.railjack.pts, r.intr.drifter.pts, r.nodes.pts, r.steel], [43, 64500, 0, 26569, null]);
  assert.ok(!r.nodes.left.some(([t]) => t === 'VenusToMercuryJunction'));
  assert.deepEqual(core.rest(ctx()), { intr: null, nodes: null, steel: null });
});
test('gastando platino: solo si todas las piezas que faltan tienen precio visto', () => {
  const quote = r => (/^(ash_prime|fang_prime)_/.test(r) && r !== 'fang_prime_handle' ? { sell: 10, t: 9 } : null);
  const l = core.trade(ctx({}, { quote }));
  assert.deepEqual(l.map(x => [x.i.n, x.pts, x.pl, x.miss.length]), [['Ash Prime', 6000, 40, 4]]);
  assert.deepEqual(core.trade(ctx()), []);
});
/* ---------- lo que da maestría y no está en el Arsenal ---------- */
const HB = '/Lotus/Types/Vehicles/Hoverboard/HoverboardParts/PartComponents/', extra = core.modularList(coll);
test('K-Drives, Kitguns, amplificadores y Plexus cuentan con la misma fórmula: el caso del hallazgo da exacto', () => {
  const frames = cat.items.filter(i => i.c === 'warframes' && maxRank(i) === 30).slice(0, 60), guns = cat.items.filter(i => ['primary', 'secondary', 'melee'].includes(i.c) && maxRank(i) === 30).slice(0, 170);
  assert.deepEqual([frames.length, guns.length], [60, 170]);
  const xp = Object.fromEntries([...frames.map(i => [i.u, 900000]), ...guns.map(i => [i.u, 450000])]);
  const out = { kdrive: ['k1', 'k2'], kitgun: ['g1', 'g2'], amp: ['a1', 'a2'], plexus: ['p'] }, outXp = { k1: 900000, k2: 9e9, g1: 450000, g2: 450000, a1: 450000, a2: 450000, p: 900000 };
  const p = core.progress(ctx({}, { rank: 18, account: prof(18, xp, { intr: { railjack: {}, drifter: {} }, nodes: { done: 0, steel: 0, tags: [], steelTags: [] }, out, outXp }) }));
  assert.deepEqual([p.parts.out, p.have, p.need, p.unknown], [30000, 900000, 2500, []]);
  // A medio subir, y una cosa que no se reconoce: se suma lo que se sabe y se avisa.
  const q = core.progress(ctx({}, { rank: 18, account: prof(18, xp, { intr: { railjack: {}, drifter: {} }, nodes: { done: 0, steel: 0, tags: [], steelTags: [] }, out: { kdrive: ['k'], other: ['?'] }, outXp: { k: 100000, '?': 5000 } }) }));
  assert.deepEqual([q.parts.out, q.unknown], [2000, ['out']]);
});
test('el camino también propone las 9 cámaras y tablas que no están en el Arsenal, y las que ya subiste no', () => {
  assert.deepEqual(extra.map(i => i.n).sort(), ['Bad Baby', 'Catchmoon', 'Feverspine', 'Flatbelly', 'Gaze', 'Needlenose', 'Rattleguts', 'Runway', 'Tombfinger']);
  assert.ok(extra.every(i => !byId.has(i.u) && i.img && i.bt === 3600 && i.bp === 5000));
  const run = more => core.candidates(ctx({}, { extra, ...more })).list.filter(x => x.i.c === 'modular');
  assert.deepEqual(run().map(x => [x.i.t, x.pts, x.kind]).filter((x, k, l) => l.findIndex(y => y[0] === x[0]) === k).sort(), [['K-Drive', 6000, 'get'], ['Kitgun', 3000, 'get']]);
  const u = extra.find(i => i.n === 'Runway').u, g = extra.find(i => i.n === 'Gaze').u, acc = more => ({ rank: 5, account: prof(5, {}, { out: { kdrive: [u], kitgun: [g] }, ...more }) });
  const names = l => l.map(x => x.i.n), some = names(run(acc({ outXp: { [u]: 900000, [g]: 50000 } })));
  assert.ok(!some.includes('Runway') && some.includes('Gaze')); assert.equal(run(acc({ outXp: { [u]: 900000, [g]: 50000 } })).find(x => x.i.n === 'Gaze').pts, 2000);
  assert.ok(!names(run(acc())).some(n => ['Runway', 'Gaze'].includes(n)), 'perfil viejo, sin la experiencia: no se inventa');
  assert.ok(core.shortest(core.candidates(ctx({}, { rank: 0, extra })).list, 2500).enough);
});
test('el rango más alto es Legendario 5', () => { assert.equal(MAX_RANK, 35); assert.equal(rankName(MAX_RANK), 'Legendario 5'); });
