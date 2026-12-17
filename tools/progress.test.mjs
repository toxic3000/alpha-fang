import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../app/js/progress-core.js';

const D = 864e5, NOW = new Date(2026, 11, 16, 15).getTime();
const byId = new Map([['a', { u: 'a', n: 'A', parts: [{ u: 'p1' }, { u: 'oro', res: true }] }], ['b', { u: 'b', n: 'B', parts: [] }]]);
const pts = () => 3000;

test('se anota lo nuevo y se borra lo que desmarcas', () => {
  let g = P.noteGains([], 'a', { st: 'none' }, { st: 'owned', parts: { p1: true } }, NOW);
  assert.deepEqual(g, [[NOW, 'a'], [NOW, 'a', 'p1']]);
  assert.equal(P.noteGains(g, 'a', { st: 'owned', parts: { p1: true } }, { st: 'owned', parts: { p1: true } }, NOW), g);
  g = P.noteGains(g, 'a', { st: 'owned', parts: { p1: true } }, { st: 'want', parts: { p1: true } }, NOW);
  assert.deepEqual(g, [[NOW, 'a', 'p1']]);
  assert.deepEqual(P.noteGains(g, 'a', { st: 'want', parts: { p1: true } }, { st: 'want', parts: {} }, NOW), []);
});
test('lo conseguido en un rato: sin recursos ni objetos que ya no existen', () => {
  const g = [[10, 'a'], [20, 'a', 'p1'], [20, 'a', 'oro'], [20, 'zz'], [99, 'b']];
  const r = P.between(g, 0, 50, byId, pts);
  assert.deepEqual([r.items.length, r.parts.length, r.pts], [1, 1, 3000]);
});
