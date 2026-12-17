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
test('un renglón por día, aunque el reloj se atrase', () => {
  let d = P.noteDay([], NOW, 5, 100);
  assert.deepEqual(d, [['2026-12-16', 5, 100]]);
  assert.equal(P.noteDay(d, NOW + 1000, 5, 100), d);
  d = P.noteDay(d, NOW + 1000, 6, 200);
  assert.deepEqual(d, [['2026-12-16', 6, 200]]);
  d = P.noteDay(d, NOW + D, 6, 200);
  assert.equal(d.length, 2);
  assert.equal(P.noteDay(d, NOW, 7, 300).length, 2);
});
test('la gráfica cabe en su lugar', () => {
  for (const days of [[['2026-12-01', 5, 0], ['2026-12-16', 9, 12000]], [['2026-12-01', 3, 0], ['2026-12-02', 3, 0]]]) for (const ix of [1, 2]) {
    const c = P.chart(days, ix, 600, 200);
    for (const p of c.pts) assert.ok(p.x >= 0 && p.x <= 600 && p.y >= 0 && p.y <= 200, JSON.stringify(p));
    assert.ok(c.ticks.length >= 2 && c.ticks.length <= 6);
    assert.ok(!/NaN/.test(c.line));
  }
});
test('tu ritmo: puntos por semana, solo con días suficientes', () => {
  assert.equal(P.weekly([], NOW, byId, pts), null);
  assert.equal(P.weekly([[NOW - D, 'a']], NOW, byId, pts), null);
  assert.equal(P.weekly([[NOW - 4 * D, 'a']], NOW, byId, pts), 3000);
  assert.equal(P.weekly([[NOW - 60 * D, 'b'], [NOW - 14 * D, 'a'], [NOW - D, 'b']], NOW, byId, pts), 1500);
  assert.equal(P.weekly([[NOW - 60 * D, 'b']], NOW, byId, pts), null);
});
