// Prueba en el juego: qué significa el diario del lector y qué trae el informe.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../app/js/trial-core.js';

test('cada prueba dice qué hacer y qué debe pasar', () => {
  assert.deepEqual(core.TESTS.map(t => t.id), ['alarm', 'collect', 'mini', 'mission', 'relic']);
  for (const t of core.TESTS) assert.ok(t.n && t.good && t.steps.length >= 2, t.id);
});

test('el diario se entiende: dice qué leyó o por qué no pudo', () => {
  const l = (k, d) => core.lineFor({ k, d });
  assert.match(l('fin', { err: 'Warframe está minimizado' }), /minimizado/);
  assert.match(l('fin', { hits: ['Chasis de Rhino'] }), /Chasis de Rhino/);
  assert.match(l('fin', { hits: [] }), /nada que te falte/);
  assert.match(l('relic', { hits: [] }), /no reconocí/);
  assert.match(l('collect', { n: 12 }), /12/);
  for (const k of ['on', 'off', 'log', 'nolog', 'screen', 'end', 'mission', 'failed', 'nogoal']) assert.notEqual(l(k), k);
});

test('una prueba se marca sola solo si de verdad leyó algo', () => {
  const r = core.autoResults([{ t: 9, k: 'fin', d: { hits: [] } }, { t: 8, k: 'relic', d: { hits: ['A', 'B', 'C', 'D'] } }, { t: 7, k: 'collect', d: { err: 'x' } }]);
  assert.equal(r.mission.ok, false); assert.equal(r.relic.ok, true); assert.equal(r.collect.ok, false);
  assert.equal(core.autoResults([{ t: 1, k: 'relic', d: { hits: ['A'] } }]).relic.ok, false);
  assert.equal(core.autoResults([{ t: 1, k: 'solo', d: { n: 'A' } }]).relic.ok, true);
  assert.equal(core.autoResults([{ t: 2, k: 'fin', d: { err: 'x' } }, { t: 1, k: 'fin', d: { hits: ['A'] } }]).mission.ok, true);
  assert.deepEqual(core.autoResults([{ t: 5, k: 'fin', d: { hits: ['A'] } }], { mission: 5 }), {});   // «Volver a probar»
  assert.deepEqual(core.autoResults([{ t: 1, k: 'mission' }, { t: 1, k: 'mark', d: { n: 'A' } }]), {});
});

test('el informe trae resultados, nota, diario y texto leído', () => {
  const s = core.report({ version: '0.4.7', checks: [{ n: 'Lector', ok: false, s: 'Apagado' }], results: { mission: { r: 'bad', note: 'marcó otra' } },
    diary: [{ t: 0, k: 'fin', d: { hits: [], text: ['RHINO CHASIS', 'Créditos'] } }, { t: 0, k: 'mission' }] });
  for (const x of ['0.4.7', '✕ Lector: Apagado', 'Falló — marcó otra', 'Sin probar', 'Terminó una misión', '  RHINO CHASIS']) assert.ok(s.includes(x), x);
  assert.ok(core.report({ version: '1' }).includes('Todavía nada.'));
});

test('la siguiente prueba es la primera sin resultado', () => {
  assert.equal(core.nextTest({ alarm: {}, collect: { r: 'ok' }, mini: {} }).id, 'mission');
  assert.equal(core.nextTest({ alarm: {}, mini: {}, collect: {}, mission: {}, relic: {} }), null);
});

test('la guía lleva de una cosa a la vez', () => {
  const g = o => core.guide({ open: true, reader: true, seen: true, results: {}, ...o });
  assert.deepEqual([g({ open: false }).id, g({ reader: false }).id, g({ seen: false }).id], ['open', 'reader', 'check']);
  assert.equal(g({}).test.id, core.TESTS[0].id);
  const all = r => Object.fromEntries(core.TESTS.map(t => [t.id, { r }]));
  assert.equal(g({ open: false, results: all('ok') }).id, 'done');
  assert.equal(g({ results: { ...all('ok'), relic: { r: 'bad' } } }).id, 'report');
  assert.equal(g({ seen: false, results: { [core.TESTS[0].id]: { r: 'ok' } } }).id, 'test');   // otro día no se repite la revisión
  assert.ok(g({}).n <= g({}).of);
});
test('el informe trae los errores de la app y la revisión', () => {
  const s = core.report({ version: '1', services: [{ n: 'Respaldo', ok: false, s: 'No hay' }], errors: [{ t: 0, m: 'x is not a function', w: 'app.js:9' }] });
  for (const x of ['✕ Respaldo: No hay', 'x is not a function (app.js:9)']) assert.ok(s.includes(x), x);
});
