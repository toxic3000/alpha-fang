// Lo que se guarda del inventario: cantidades, reliquias por refinamiento, deshacer y respaldo.
import test from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map([['alphafang.v1', JSON.stringify({ version: 1, items: { a: { st: 'want', parts: {} } }, relics: { 'Lith A1': 4 }, spare: [{ slug: 'x', n: 'X', q: 2 }] })]]);
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const { store } = await import('../app/js/store.js');
const { tidy, isBlank, summary } = await import('../app/js/data-core.js');
const step = () => new Promise(r => setTimeout(r));   // cada toque se deshace aparte

test('lo guardado por una versión anterior se lee igual', () => {
  assert.equal(store.problem, null);
  assert.deepEqual([store.relicCount('Lith A1'), store.relicSplit('Lith A1'), store.data.spare.length, store.data.stock, store.data.res], [4, [4, 0, 0, 0], 1, {}, {}]);
});
test('sumar y restar piezas y recursos, sin bajar de 0', () => {
  assert.equal(store.addQty('stock', 'p', 3), 3);
  assert.equal(store.addQty('stock', 'p', -1), 2);
  assert.equal(store.setQty('res', 'oro', 12500.7), 12500);
  assert.equal(store.addQty('res', 'oro', -99999), 0);
  assert.deepEqual([store.data.stock, store.data.res], [{ p: 2 }, {}]);
  assert.equal(store.setQty('res', 'oro', 'nada'), 0);
});
test('reliquias: el total de siempre y el refinamiento van de acuerdo', () => {
  assert.equal(store.refineRelic('Lith A1', 3, 2), 2);
  assert.deepEqual([store.relicCount('Lith A1'), store.relicSplit('Lith A1')], [4, [2, 0, 0, 2]]);
  store.setRelicRef('Lith A1', 1, 3);
  assert.deepEqual([store.relicCount('Lith A1'), store.relicSplit('Lith A1')], [7, [2, 3, 0, 2]]);
  store.setRelic('Lith A1', 3);          // el − de la pantalla de Reliquias: primero intactas, luego las menos refinadas
  assert.deepEqual(store.relicSplit('Lith A1'), [0, 1, 0, 2]);
  store.setRelic('Lith A1', 0);
  assert.deepEqual([store.data.relics, store.data.relicRef], [{}, {}]);
  assert.equal(store.refineRelic('Lith A1', 3, 1), 0);
});
test('usar piezas sueltas en una meta, y deshacerlo de un toque', async () => {
  await step();
  assert.equal(store.useStock('a', [{ u: 'p', q: 2 }, { u: 'otra', q: 1 }]), 1);
  assert.deepEqual([store.data.stock, store.get('a').parts], [{}, { p: true }]);
  await step();
  store.undoLast();
  assert.deepEqual([store.data.stock, store.get('a').parts], [{ p: 2 }, {}]);
});
test('el respaldo lleva lo nuevo y lo devuelve', () => {
  store.setRelicRef('Meso C1', 3, 2); store.setQty('res', 'oro', 5);
  const text = store.export(), before = structuredClone({ s: store.data.stock, r: store.data.res, l: store.data.relics, f: store.data.relicRef });
  store.setQty('stock', 'p', 0); store.setRelic('Meso C1', 0); store.setQty('res', 'oro', 0);
  store.import(text);
  assert.deepEqual({ s: store.data.stock, r: store.data.res, l: store.data.relics, f: store.data.relicRef }, before);
  assert.deepEqual(before, { s: { p: 2 }, r: { oro: 5 }, l: { 'Meso C1': 2 }, f: { 'Meso C1': [0, 0, 2] } });
});
test('lo dañado se quita; lo que solo es inventario también es tuyo', () => {
  const { data, lost } = tidy({ version: 1, items: {}, relics: { A: 2 }, relicRef: { A: [1, 1, 9], B: [1, 0, 0], C: 'x' }, stock: { p: 2, q: -1, r: '3', s: null }, res: [] });
  assert.deepEqual([data.relicRef, data.stock, data.res, lost], [{ A: [0, 0, 2] }, { p: 2 }, {}, 6]);
  assert.ok(!isBlank({ items: {}, stock: { p: 1 } }) && !isBlank({ items: {}, res: { p: 1 } }) && isBlank({ items: {}, stock: {}, res: {} }));
  assert.deepEqual([summary({ version: 1, items: {}, stock: { p: 2, q: 3 }, res: { a: 9 } }).pieces, summary({ version: 1, items: {}, res: { a: 9 } }).res], [5, 1]);
});
test('mods por rango: se guardan, van en el respaldo y se deshacen', async () => {
  await step();
  store.setQty('mods', '/m@10', 1); store.addQty('mods', '/m', 3);
  const text = store.export(); store.setQty('mods', '/m', 0); store.setQty('mods', '/m@10', 0);
  assert.deepEqual(store.data.mods, {});
  store.import(text); assert.deepEqual(store.data.mods, { '/m@10': 1, '/m': 3 });
  await step(); store.setQty('mods', '/m', 1); await step(); store.undoLast(); assert.equal(store.data.mods['/m'], 3);
});
