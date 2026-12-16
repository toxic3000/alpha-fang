// Prueba que en la pantalla de fin de misión solo cuenten los nombres completos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchMissionParts } from '../app/js/ocr-match.js';

const part = (fn, efn) => ({ i: {}, p: { fn, efn } });
const parts = [part('Rhino Prime (plano)', 'Rhino Prime Blueprint'), part('Neurópticas de Rhino Prime', 'Rhino Prime Neuroptics'),
  part('Sistemas de Rhino Prime', 'Rhino Prime Systems'), part('Chasis de Rhino Prime', 'Rhino Prime Chassis')];
const L = (t, x, y, w = 0.2) => [t, x, y, w, 0.03];
const run = ls => matchMissionParts(parts, ls).map(c => c.p.efn.replace('Rhino Prime ', ''));

test('renglón completo, partido en dos y con un error de lectura', () => {
  assert.deepEqual(run([L('NEURÓPTICAS DE RHINO PRIME', .1, .3), L('(PLANO)', .1, .335), L('SISTEMAS DE', .1, .4), L('RHlNO PRIME', .1, .435)]), ['Neuroptics', 'Systems']);
});
test('cuadrícula: cada nombre se junta con el de su columna', () => {
  assert.deepEqual(run([L('RHINO PRIME', .1, .3, .1), L('FORMA', .3, .3, .1), L('RHINO PRIME', .5, .3, .1),
    L('CHASSIS', .12, .335, .06), L('BLUEPRINT', .3, .335, .1), L('SYSTEMS', .52, .335, .06)]), ['Systems', 'Chassis']);
});
test('un «Rhino Prime» suelto no es el plano', () => {
  assert.deepEqual(run([L('RHINO PRIME', .6, .3), L('FORMA', .1, .5), L('BLUEPRINT', .1, .7)]), []);
  assert.deepEqual(run([L('1x Rhino Prime Blueprint', .1, .3)]), ['Blueprint']);
});
