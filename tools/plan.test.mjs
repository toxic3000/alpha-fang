import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlan, replacement, minutesOf, keyOf, total, span } from '../app/js/plan-core.js';

const c = (id, w, m, k = id.split(':')[0]) => ({ id, w, m, k });
const C = [c('sortie', 62, 20), c('ready', 100, 2), c('relic:A', 80, 8), c('relic:B', 79, 8), c('relic:C', 78, 8), c('archon', 45, 30), c('teshin', 45, 3)];

test('el plan nunca pasa del tiempo que tienes', () => {
  for (const min of [1, 5, 15, 30, 60, 120, 480]) assert.ok(total(makePlan(C, min)) <= min, String(min));
  assert.deepEqual(makePlan(C, 1), []);
});
test('primero lo más importante y luego lo que quepa', () => {
  assert.deepEqual(makePlan(C, 15).map(x => x.id), ['ready', 'relic:A', 'teshin']);
  assert.deepEqual(makePlan(C, 40).map(x => x.id), ['ready', 'relic:A', 'relic:B', 'sortie']);
});
test('como mucho dos reliquias y nada de lo que quitaste', () => {
  const p = makePlan(C, 480, ['sortie']).map(x => x.id);
  assert.equal(p.filter(x => x.startsWith('relic')).length, 2);
  assert.ok(!p.includes('sortie'));
});
test('cambiar pone otra cosa que quepa y que no estuviera', () => {
  const p = makePlan(C, 15);
  assert.equal(replacement(C, p, 'relic:A', 15, ['relic:A']).id, 'relic:B');
  assert.equal(replacement(C, p, 'teshin', 15, ['teshin']), null);
  assert.equal(replacement([], p, 'teshin', 15), null);
});
test('los tiempos que cambias se recuerdan por tipo', () => {
  assert.equal(keyOf('relic:Lith A1'), 'relic');
  assert.equal(keyOf('my:17'), 'my:17');
  assert.equal(minutesOf('relic:X', { relic: 12 }), 12);
  assert.equal(minutesOf('my:17'), 15);
  assert.equal(minutesOf('algo-nuevo'), 15);
});
test('duración legible', () => assert.deepEqual([0, 45, 60, 95].map(span), ['0 min', '45 min', '1 h', '1 h 35 min']));
