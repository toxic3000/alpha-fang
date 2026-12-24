import test from 'node:test';
import assert from 'node:assert/strict';
import { createUndo } from '../app/js/undo-core.js';

const setup = (most = 50) => {
  const box = { d: { items: { a: { st: 'want' } }, gains: [1] } }, q = [];
  const U = createUndo(() => box.d, { most, now: () => 7, later: f => q.push(f) });
  return { box, U, next: () => q.splice(0).forEach(f => f()) };
};
const put = (box, U, k, v) => { U.note('items', k); box.d.items = { ...box.d.items, [k]: v }; };

test('vuelve a como estaba, también lo que no existía', () => {
  const { box, U, next } = setup();
  put(box, U, 'a', { st: 'owned' }); next();
  put(box, U, 'b', { st: 'want' }); next();
  assert.deepEqual(U.undo().ops.map(o => o.key), ['b']);
  assert.deepEqual(box.d.items, { a: { st: 'owned' } });
  U.undo();
  assert.deepEqual(box.d.items, { a: { st: 'want' } });
  assert.equal(U.undo(), null);
});
test('lo de un mismo toque se deshace junto', () => {
  const { box, U, next } = setup();
  put(box, U, 'a', { st: 'owned' }); U.note('gains'); box.d.gains = [1, 2];
  put(box, U, 'a', { st: 'none' }); U.note('routine'); box.d.routine = { done: {} }; next();
  U.undo();
  assert.deepEqual(box.d, { items: { a: { st: 'want' } }, gains: [1] });
  assert.equal(U.last(), null);
});
test('recuerda solo los últimos pasos', () => {
  const { box, U, next } = setup(3);
  for (const k of 'cdefg') { put(box, U, k, 1); next(); }
  let n = 0; while (U.undo()) n++;
  assert.equal(n, 3);
  assert.deepEqual(Object.keys(box.d.items), ['a', 'c', 'd']);
});
test('una lista a la que le llegan cosas solas: deshacer no se lleva lo que llegó después', () => {
  const { box, U, next } = setup(); box.d.wait = ['a'];
  U.note('wait', 'l', d => { d.wait = [...d.wait, 'a']; }); U.note('items', 'a'); box.d.wait = []; box.d.items = {}; next();
  box.d.wait = ['nuevo'];
  assert.equal(U.undo().ops.length, 2); assert.deepEqual([box.d.wait, box.d.items], [['nuevo', 'a'], { a: { st: 'want' } }]);
});
