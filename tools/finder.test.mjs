// Buscador rápido: qué sale primero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { find, plain } from '../app/js/finder-core.js';

const L = () => [{ t: 'Fundición', hay: 'Foundry', w: 30 }, { t: 'Rhino Prime' }, { t: 'Rhino' }, { t: 'Espada larga', hay: 'Skana' }, { t: 'Axi R1' }, { t: 'Braton Prime' }];
const names = q => find(L(), q).map(e => e.t);

test('sin acentos ni mayúsculas', () => {
  assert.equal(plain(' Fundición '), 'fundicion');
  assert.deepEqual(names('FUNDICION'), ['Fundición']);
});
test('lo exacto va primero', () => assert.deepEqual(names('rhino'), ['Rhino', 'Rhino Prime']));
test('palabras en cualquier orden y a medias', () => assert.deepEqual(names('pri bra'), ['Braton Prime']));
test('también por su nombre en el otro idioma', () => assert.deepEqual(names('skana'), ['Espada larga']));
test('vacío o sin coincidencias', () => { assert.deepEqual(names('  '), []); assert.deepEqual(names('zzz'), []); assert.deepEqual(names(undefined), []); });
