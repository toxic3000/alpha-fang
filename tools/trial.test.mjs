// Prueba en el juego: qué significa el diario del lector y qué trae el informe.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../app/js/trial-core.js';

test('cada prueba dice qué hacer y qué debe pasar', () => {
  assert.deepEqual(core.TESTS.map(t => t.id), ['collect', 'mission', 'relic']);
  for (const t of core.TESTS) assert.ok(t.n && t.good && t.steps.length >= 3, t.id);
});
