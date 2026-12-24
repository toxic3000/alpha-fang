import test from 'node:test';
import assert from 'node:assert/strict';
import { tidy, parseBackup, summary, isBlank } from '../app/js/data-core.js';

const good = { version: 1, exported: '2026-12-16T10:00:00Z', app: 'Alfa Fang', items: { a: { st: 'owned', parts: {} }, b: { st: 'want', parts: { p: true } } }, relics: { 'Lith A1': 2 }, history: [{ t: 1, n: 'x' }], settings: { mr: 5 } };

test('lo sano queda igual', () => {
  const { data, lost } = tidy(good);
  assert.equal(lost, 0);
  assert.deepEqual(data.items, good.items);
  assert.deepEqual(data.relics, good.relics);
  assert.equal(data.settings.mr, 5);
  assert.ok(!('exported' in data));
});
test('lo dañado se quita sin perder lo demás', () => {
  const { data, lost } = tidy({ ...good, items: { ...good.items, c: null, d: 'x', e: { st: 'raro' }, f: { st: 'owned' } }, relics: { 'Lith A1': 2, 'Meso B': 'muchas', 'Neo C': -1 }, history: 'no', gains: [null, [1, 'a']], session: { items: 3 } });
  assert.deepEqual(Object.keys(data.items), ['a', 'b', 'f']);
  assert.deepEqual(data.items.f.parts, {});
  assert.deepEqual(data.relics, { 'Lith A1': 2 });
  assert.deepEqual([data.history, data.gains, data.session], [[], [[1, 'a']], null]);
  assert.equal(lost, 7);
});
test('listas de Market dañadas: se limpian y no rompen la pantalla', () => {
  const { data, lost } = tidy({ ...good, watch: [{ slug: 'mag_prime_set' }, { n: 'sin objeto' }, { slug: 'a', n: 'A', img: 'a.png' }], spare: [{ slug: 'b', n: 'B', img: {}, q: '<img src=x>' }, { slug: 'c', n: 'C', q: 3 }, { slug: 'd', n: 'D', q: '2.7' }] });
  assert.deepEqual(data.watch, [{ slug: 'mag_prime_set', n: 'mag_prime_set', img: null }, { slug: 'a', n: 'A', img: 'a.png' }]);
  assert.deepEqual(data.spare.map(s => [s.slug, s.q, s.img]), [['b', 1, null], ['c', 3, null], ['d', 2, null]]);
  assert.equal(lost, 1);
});
test('lo que no es un respaldo se dice con claridad', () => {
  assert.throws(() => parseBackup('{"version":1,'), /dañado/);
  for (const t of ['null', '[]', '{}', '{"version":1}', '{"version":1,"items":null}', '{"version":1,"items":[]}', '{"version":2,"items":{}}']) assert.throws(() => parseBackup(t), /no es un respaldo de Alfa Fang/, t);
  assert.deepEqual(summary(parseBackup(JSON.stringify(good))), { t: Date.parse(good.exported), owned: 1, goals: 1, relics: 2, pieces: 0, res: 0, mods: 0, spare: 0, leveled: 0 });
});
test('sin nada tuyo no hay qué respaldar', () => {
  assert.ok(isBlank({ version: 1, items: {}, relics: {}, routine: {}, days: [['2026-12-16', 0, 0]] }));
  assert.ok(!isBlank(good));
  assert.ok(!isBlank({ items: {}, routine: { mine: [{ id: 'my:1' }] } }));
  assert.ok(!isBlank({ items: {}, rivens: [{ id: 'r1' }] }), 'tus Rivens también son tuyos');
  for (const d of [{ leveled: { a: 5 } }, { spare: [{ slug: 'x', n: 'X', q: 1 }] }, { stock: { a: 1 } }, { res: { a: 1 } }, { mods: { a: 1 } }]) assert.ok(!isBlank({ items: {}, ...d }), Object.keys(d)[0]);
});
test('lo que marcaste como subido viaja en el respaldo y lo dañado se quita', () => {
  const { data, lost } = tidy({ ...good, leveled: { a: 1700000000000, b: 'x', c: -1, d: null }, stock: { p: 2 }, res: { oro: 12500 } });
  assert.deepEqual([data.leveled, lost], [{ a: 1700000000000 }, 3]);
  const s = summary(data); assert.deepEqual([s.pieces, s.res, s.leveled], [2, 1, 1]);
});
test('mods y arcanos: por rango, y lo dañado se quita', () => {
  const { data, lost } = tidy({ ...good, mods: { '/a': 3, '/a@10': 1, '/b': 'x', '/c': -2 } });
  assert.deepEqual([data.mods, lost], [{ '/a': 3, '/a@10': 1 }, 2]);
  assert.equal(summary(data).mods, 4);
  assert.deepEqual(tidy(good).data.mods || {}, {}, 'un respaldo viejo, sin mods, se lee igual');
});
test('las búsquedas de Rivens viajan en el respaldo', () => {
  const s = { id: 'w1', on: true, weapon: 'torid', pos: ['critical_chance'] }, { data, lost } = tidy({ ...good, rivenWatch: { on: true, list: [s, 7], runs: {} } });
  assert.deepEqual([data.rivenWatch.list.map(x => x.id), lost, summary(data).hunts], [['w1'], 1, 1]);
  assert.ok(!isBlank({ items: {}, rivenWatch: { list: [s] } })); assert.ok(isBlank({ items: {}, rivenWatch: { on: true, list: [] } }), 'el vigilante sin búsquedas no es algo tuyo');
  assert.ok(!('rivenWatch' in tidy(good).data)); assert.equal(tidy({ ...good, rivenWatch: 'x' }).lost, 1); assert.ok(!('hunts' in summary(good)));
});
test('listas de adentro dañadas: se quita solo eso, para que la app abra', () => {
  const { data, lost } = tidy({ ...good, routine: { done: null, mine: 4, hidden: ['sortie', 7] }, next: { hidden: null, quests: ['The Duviri Paradox'] }, alarms: { cycles: null, fis: 5, before: 10, mine: true, log: [null, { t: 1 }] }, trial: { tests: [] } });
  assert.deepEqual([data.routine, data.next, data.alarms, data.trial], [{ hidden: ['sortie'] }, { quests: ['The Duviri Paradox'] }, { before: 10, mine: true, log: [{ t: 1 }] }, {}]);
  assert.equal(lost, 8); assert.deepEqual(data.items, good.items);
  const ok = { routine: { done: { sortie: { until: 9, n: 1 } }, hidden: [], shown: ['x'], mine: [{ id: 'my:1', n: 'a', p: 'day' }] }, next: { hidden: ['/a'], quests: [] }, alarms: { cycles: ['cetusCycle:night'], fis: [{ tier: 'any', mission: 'any', kind: 'hard' }], prices: { a: 5 }, hits: {}, sent: { 'f:1': 2 }, log: [], quiet: { on: true, from: 23, to: 8 }, hours: 2 }, trial: { tests: { open: { r: 'ok', t: 1 } } } };
  const same = tidy({ ...good, ...ok }); assert.equal(same.lost, 0); for (const k in ok) assert.deepEqual(same.data[k], ok[k], k);
});
