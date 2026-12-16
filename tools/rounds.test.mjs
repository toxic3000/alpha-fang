// Prueba el seguimiento de reliquias con la secuencia de partidas reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRounds, certain } from '../app/js/rounds.js';

const OWN = 'own:aaaaaa:/Lotus/StoreItems/Types/Recipes/Weapons/PrimeDaikyuBlueprint';
const SQUAD = ['open', OWN, 'info:aaaaaa', 'info:bbbbbb', 'info:cccccc', 'info:dddddd'];
const clock = () => { let t = 1e6; const f = () => t; f.add = ms => { t += ms; }; return f; };
const types = a => a.map(x => x.type);

test('«Got rewards» abre la pantalla; no es que ya elegiste', () => {
  const t = clock(), r = createRounds(t);
  assert.deepEqual(types(r.feed([...SQUAD, 'screen', 'screen'])), ['screen']);
  t.add(14000); assert.deepEqual(types(r.feed([])), []);
  t.add(7000); assert.deepEqual(types(r.feed([])), ['end']);
  t.add(2000); assert.deepEqual(types(r.feed([])), []);
});
test('el cierre termina la ronda una sola vez', () => {
  const t = clock(), r = createRounds(t);
  r.feed([...SQUAD, 'screen']); t.add(6000);
  assert.deepEqual(types(r.feed(['closed'])), ['end']);
  t.add(30000); assert.deepEqual(types(r.feed([])), []);
});
test('en escuadrón no hay certeza; jugando solo, sí', () => {
  const a = createRounds(clock()).feed([...SQUAD, 'screen'])[0].round;
  const b = createRounds(clock()).feed(['open', OWN, 'info:aaaaaa', 'screen'])[0].round;
  const c = createRounds(clock()).feed(['open', OWN, 'screen'])[0].round;
  assert.equal(certain(a), false); assert.equal(certain(b), true); assert.equal(certain(c), false);
});
test('rondas seguidas no se mezclan', () => {
  const t = clock(), r = createRounds(t);
  const one = r.feed([...SQUAD, 'screen'])[0].round; t.add(300000);
  const acts = r.feed(['open', 'own:aaaaaa:/Lotus/X', 'info:aaaaaa', 'screen']);
  assert.deepEqual(types(acts), ['end', 'screen']);
  assert.equal(acts[0].round, one); assert.equal(acts[1].round.own.length, 1); assert.equal(acts[1].round.own[0].path, '/Lotus/X');
});
test('si el juego escribe todo tarde, la ronda llega ya terminada', () => {
  const acts = createRounds(clock()).feed([...SQUAD, 'screen', 'mission']);
  assert.deepEqual(types(acts), ['screen', 'end', 'mission']); assert.equal(acts[0].round.ended, true);
});
