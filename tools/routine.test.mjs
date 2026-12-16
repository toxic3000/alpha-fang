// Rutina: horas de reinicio y actos de Onda Nocturna.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../app/js/routine-core.js';

const at = s => Date.parse(s), iso = t => new Date(t).toISOString().slice(0, 16);
test('diario: 00:00 UTC', () => {
  assert.equal(iso(core.resetAt('day', at('2026-12-16T21:25Z'))), '2026-12-17T00:00');
  assert.equal(iso(core.resetAt('day', at('2026-12-17T00:00Z'))), '2026-12-18T00:00');
});
test('semanal: lunes 00:00 UTC', () => {
  for (const d of ['2026-12-14T00:00Z', '2026-12-16T12:00Z', '2026-12-20T23:59Z']) assert.equal(iso(core.resetAt('week', at(d))), '2026-12-21T00:00');
  assert.equal(iso(core.resetAt('week', at('2026-12-21T00:00Z'))), '2026-12-28T00:00');
});
test('incursión: mediodía de Nueva York, con y sin horario de verano', () => {
  assert.equal(iso(core.resetAt('sortie', at('2026-12-16T16:30Z'))), '2026-12-16T17:00');
  assert.equal(iso(core.resetAt('sortie', at('2026-12-16T17:00Z'))), '2026-12-17T17:00');
  assert.equal(iso(core.resetAt('sortie', at('2026-07-10T15:00Z'))), '2026-07-10T16:00');
  assert.equal(iso(core.resetAt('sortie', at('2027-03-13T18:00Z'))), '2027-03-14T16:00');   // ese día cambia la hora
});
test('incursión: manda la hora en vivo, salvo que sea vieja', () => {
  assert.equal(iso(core.resetAt('sortie', at('2026-12-16T12:00Z'), at('2026-12-16T16:59Z'))), '2026-12-16T16:59');
  assert.equal(iso(core.resetAt('sortie', at('2026-12-16T18:00Z'), at('2026-12-16T17:00Z'))), '2026-12-17T17:00');
});

test('Onda Nocturna: texto oficial, cantidades y datos sin terminar', () => {
  const c = (id, title, desc, more = {}) => ({ id, title, desc, expiry: '2026-12-21T00:00Z', reputation: 4500, ...more });
  const es = { kill: ['Tiro', 'Mata |COUNT| enemigos.'], rifle: ['Ataque con rifle', 'Mata |COUNT| enemigos con un rifle.'] };
  const nw = { activeChallenges: [c('179kill19', 'Shot XIX', 'Kill 500 Enemies'), c('179rifle', 'Rifle', '[PH] Rifle Desc'), c('179nuevo', 'New one', 'Do it', { isDaily: true }), c('179viejo', 'Old', 'x', { expiry: '2026-12-01T00:00Z' })] };
  const now = at('2026-12-16T00:00Z'), r = core.nightwaveActs(nw, now, es);
  assert.deepEqual(r.map(a => [a.n, a.desc]), [['New one', 'Do it'], ['Tiro', 'Mata 500 enemigos.'], ['Ataque con rifle', 'Mata enemigos con un rifle.']]);
  assert.deepEqual(core.nightwaveActs(nw, now, null).map(a => a.desc), ['Do it', 'Kill 500 Enemies', '']);
  assert.deepEqual(core.nightwaveActs(undefined, now, es), []);
});
