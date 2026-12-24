// Qué sigue: de dónde sale cada cosa y en qué orden se recomienda, con el catálogo real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../app/js/next-core.js';

const J = f => JSON.parse(fs.readFileSync(new URL('../app/data/' + f, import.meta.url), 'utf8'));
const cat = J('catalog.json'), where = J('where.json');
const items = cat.items.filter(i => !/Doppelganger/.test(i.u));
const byId = new Map(items.map(i => [i.u, i])), rel = new Map(cat.relics.map(r => [r.n, r]));
const all = items.map(i => core.analyze(i, { where, byId, relic: n => rel.get(n) }));
const item = n => items.find(i => i.n === n), a = n => all.find(x => x.i.n === n);

test('de dónde sale cada cosa', () => {
  const want = { Hek: 'market', Ignis: 'dojo', Volt: 'dojo', Caustacyst: 'dojo', Rhino: 'mission', 'Prisma Gorgon': 'baro', 'Kuva Bramma': 'lich', 'Tiberon Prime': 'vault', 'Soma Prime': 'relic', 'Excalibur Prime': 'other', Balla: 'zaw', 'Tenet Envoy': 'sister', Limbo: 'quest', Baruuk: 'vendor', 'Vaykor Hek': 'vendor', Machete: 'other', Strun: 'other' };
  for (const [n, w] of Object.entries(want)) assert.equal(a(n).way, w, n);
  assert.deepEqual(a('Rhino').places, ['Venus/Fossa (Assassination)']);
  assert.ok(a('Rhino').ways.has('market'));
  assert.deepEqual(a('Akbronco').uses, [item('Bronco').u]);
});
test('lo recomendado siempre se puede conseguir, y va de fácil a difícil', () => {
  const r = core.recommend(all, { status: () => 'none' });
  assert.ok(r.length > 200);
  for (const x of r) { assert.ok(core.canRecommend(x)); assert.ok(Number.isFinite(x.score), x.i.n); assert.ok(x.relics.every(n => rel.get(n) && !rel.get(n).v), x.i.n); }
  for (let k = 1; k < r.length; k++) assert.ok(r[k - 1].score <= r[k].score);
  assert.ok(!core.recommend(all, { status: u => (u === item('Hek').u ? 'owned' : 'none') }).includes(a('Hek')));
});

test('respeta tu rango', () => {
  assert.ok(core.recommend(all, { status: () => 'none', rank: 3 }).every(x => x.i.mr <= 3));
});

test('camino al siguiente rango', () => {
  const r = core.recommend(all, { status: () => 'none' });
  const p = core.pathToNext(r, 8);
  assert.equal(p.need, 42500);
  assert.ok(p.enough && p.sum >= p.need && p.sum - p.take.at(-1).pts < p.need);
  assert.equal(core.pathToNext(r, 1, 4000).need, 6000);
  assert.equal(core.pathToNext([], 1).enough, false);
});

test('ya casi lo tienes: la mitad de las piezas, sin contar recursos', () => {
  const i = item('Rhino'), need = i.parts.filter(p => !p.res);
  const get = n => u => (u === i.u ? { st: 'want', parts: Object.fromEntries(need.slice(0, n).map(p => [p.u, true])) } : {});
  assert.equal(core.almost(items, get(1)).length, 0);
  const r = core.almost(items, get(3));
  assert.deepEqual([r.length, r[0].got, r[0].total, r[0].miss.length], [1, 3, 4, 1]);
});

test('lo que quitaste no se recomienda', () => {
  assert.ok(!core.recommend(all, { status: () => 'none', hidden: [item('Hek').u] }).includes(a('Hek')));
});

test('no lo vendas: el Bronco sirve para el Akbronco', () => {
  const own = new Set([item('Bronco').u]), st = u => (own.has(u) ? 'owned' : 'none');
  const k = core.keepers(items, byId, st);
  assert.deepEqual(k.map(x => [x.i.n, x.into.map(y => [y.i.n, y.q])]), [['Bronco', [['Akbronco', 2]]]]);
  own.add(item('Akbronco').u);
  assert.ok(!core.keepers(items, byId, st).some(x => x.i.n === 'Bronco'));
});

test('un viaje, varias piezas: Fossa da las tres de Rhino, y tus metas van primero', () => {
  const t = core.trips(items, () => ({}));
  const f = t.find(x => x.l === 'Venus/Fossa (Assassination)');
  assert.equal(f.parts.filter(p => p.i.n === 'Rhino').length, 3);
  assert.ok(t.every(x => x.parts.length > 1 && !/Relic|Bounty|Rotation/.test(x.l)));
  assert.equal(core.trips(items, u => ({ st: u === item('Rhino').u ? 'want' : 'none' }))[0].parts.some(p => p.goal), true);
  assert.ok(!core.trips(items, u => ({ st: u === item('Rhino').u ? 'owned' : 'none' })).some(x => x.parts.some(p => p.i.n === 'Rhino')));
});
