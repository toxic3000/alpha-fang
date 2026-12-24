// Prueba que en la pantalla de fin de misión solo cuenten los nombres completos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { matchMissionParts, matchRewards } from '../app/js/ocr-match.js';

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

const J = f => JSON.parse(fs.readFileSync(new URL('../app/data/' + f, import.meta.url))), cat = J('catalog.json'), es = J('names-es.json').n;
const all = new Map(cat.relics.flatMap(r => r.r.map(w => [w.u, w.n])));
const read = (t, names = es) => matchRewards(cat, [L(t, .4, .4, .12)], names)[0];
test('app en inglés y juego en español (o al revés): cada recompensa de reliquia se reconoce como la que es', () => {
  for (const [u, n] of all) for (const t of [n, es[u]]) if (t) assert.ok([n, es[u]].includes(t) && [all.get(read(t)?.u), es[read(t)?.u]].includes(t), `${t} > ${read(t)?.n}`);
});
test('fin de misión con la app en inglés y el juego en español', () => {
  const i = cat.items.find(x => x.n === 'Vasto Prime'), ps = i.parts.filter(p => !p.res).map(p => ({ i, p: { ...p, fn: `${i.n} ${p.n}`, efn: `${i.n} ${p.n}` } }));
  for (const c of ps) assert.deepEqual(matchMissionParts(ps, [L(es[c.p.u], .1, .3)], es).map(x => x.p.u), [c.p.u], es[c.p.u]);
});
test('una pieza en un idioma que no se conoce no pasa por el plano', () => {
  for (const t of ['Vasto Prime Culasse', 'Lex Prime Lauf']) assert.equal(read(t), undefined, t);
  assert.equal(read('Receptor de Vasto Prime', null), undefined, 'sin los nombres en español tampoco');
  assert.equal(read('Vasto Prime')?.n, 'Vasto Prime Blueprint');
});
test('cuatro recompensas también en pantallas muy anchas con la interfaz chica', () => {
  const names = ['Vasto Prime Barrel', 'Lex Prime Receiver', 'Forma Blueprint', 'Rhino Prime Chassis Blueprint'];   // caja de 243 px por recompensa a 1080p: supuesta, no medida en el juego
  for (const [W, H] of [[1920, 1080], [3440, 1440], [5120, 1440]]) for (const k of [1.25, 1, .9, .75, .6, .5]) {
    const box = 243 * H / 1080 * k / W, h = 22 / 1080 * k;
    const ls = names.flatMap((n, c) => (n.length > 20 ? ['Rhino Prime', 'Chassis Blueprint'] : [n]).map((t, j) => { const w = box * .9 * t.length / 20; return [t, .5 + (c - 1.5) * box - w / 2, .42 + j * h * 1.2, w, h]; }));
    assert.deepEqual(matchRewards(cat, ls).map(x => x.n), names, `${W}×${H} al ${k * 100} %`);
  }
});
test('un renglón que el OCR partió en dos sigue siendo una recompensa', () => {
  assert.deepEqual(matchRewards(cat, [['Vasto', .43, .42, .035, .02], ['Prime Barrel', .468, .421, .07, .02]]).map(x => x.n), ['Vasto Prime Barrel']);
});
test('cuántas se ven en el fin de misión: por número o por renglón, sin contar dos veces un nombre partido', () => {
  const n = ls => matchMissionParts(parts, ls).map(c => [c.n, c.exact]);
  assert.deepEqual(n([L('2 X Rhino Prime Systems', .1, .3)]), [[2, true]]);
  assert.deepEqual(n([L('Rhino Prime', .1, .3), L('Systems x2', .1, .335)]), [[2, true]]);
  assert.deepEqual(n([L('Rhino Prime', .1, .3), L('Systems', .1, .335)]), [[1, false]]);
  assert.deepEqual(n([L('Rhino Prime Systems', .1, .3), L('Rhino Prime Systems', .5, .3)]), [[2, false]]);
});
