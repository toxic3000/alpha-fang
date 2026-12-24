// Carga rápida: prueba el reconocedor con los nombres de todo el catálogo, en inglés y en español.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameIndex, lookup, readScreen, readList, exactItem, amountIndex, readAmounts, nowOf, propose } from '../app/js/collect.js';
import { inventory } from '../app/js/inventory-core.js';

const json = f => JSON.parse(fs.readFileSync(new URL('../app/data/' + f, import.meta.url)));
const items = json('catalog.json').items.filter(i => !/Doppelganger/.test(i.u)), es = json('names-es.json').n;
const ix = nameIndex(items, es);
const name = u => items.find(i => i.u === u).n;
const names = s => [...s].map(name).sort();
const all = items.flatMap(i => [...new Set([i.n, es[i.u] || i.n])].map(n => [n, i.u]));

test('cada nombre del catálogo lleva a su objeto y a ninguno más', () => {
  const bad = all.filter(([n, u]) => { const h = lookup(ix, n.toUpperCase()); return !h || !h.us.includes(u) || (h.us.length > 1 && i18nSame(h.us)); });
  assert.deepEqual(bad, []);
  function i18nSame(us) { return new Set(us.map(name)).size > 1; }
});
test('con una letra mal leída nunca sale otro objeto como seguro', () => {
  const wrong = [];
  let ok = 0, total = 0;
  for (const [n, u] of all) for (let p = 0; p < n.length; p++) for (const v of [n.slice(0, p) + n.slice(p + 1), n.slice(0, p) + 'e' + n.slice(p + 1)]) {
    if (v === n) continue;
    total++;
    const h = lookup(ix, v);
    if (!h) continue;
    if (h.sure && !ix.twin.has(h.k) && h.us[0] !== u && name(h.us[0]) !== name(u)) wrong.push(`${n} → ${v} → ${name(h.us[0])}`); else ok++;
  }
  console.log(`   parecidos que siempre se revisan: ${[...ix.twin].join(', ')}`);
  console.log(`   ${total} nombres con error: ${(ok / total * 100).toFixed(1)} % reconocidos, ${wrong.length} equivocados`);
  assert.deepEqual(wrong, []);
});
test('cuadrícula: nombres partidos, rangos y nombres incompletos', () => {
  const L = (t, x, y, w = .08) => [t, x, y, w, .02];
  const r = readScreen(ix, [
    L('BRATON', .1, .2), L('PRIME', .1, .223), L('30', .1, .25),
    L('SOMA', .3, .2), L('MAX', .3, .223),
    L('LATO', .5, .2), L('PR#~', .5, .223),            // segundo renglón ilegible: duda
    L('KUVA BRAMMA', .7, .2), L('Equipar', .9, .9)]);
  assert.deepEqual(names(r.sure), ['Braton Prime', 'Kuva Bramma', 'Soma']);
  assert.deepEqual(names(r.doubt), ['Lato']);
});
test('lista de renglones seguidos', () => {
  const L = (t, y) => [t, .1, y, .1, .02];
  assert.deepEqual(names(readScreen(ix, [L('Soma', .1), L('Soma Prime', .125), L('Braton', .15), L('Braton Prime', .175)]).sure), ['Braton', 'Braton Prime', 'Soma', 'Soma Prime']);
});
test('lista pegada', () => {
  const r = readList(ix, '- Rhino Prime\n2) Soma x1\nMk1-Braton, Excalibur; Ash Prime (rango 30)\n\nCentauro\nCuchara mágica\nMesa Prime 30/30');
  assert.deepEqual(names(r.sure), ['Ash Prime', 'Centaur', 'Excalibur', 'Mesa Prime', 'Mk1-Braton', 'Rhino Prime', 'Soma'].sort());
  assert.deepEqual(r.unknown, ['Cuchara mágica']);
});
test('lista pegada: piezas, reliquias y recursos con su cantidad, sin confundir nombres', () => {
  const part = { k: 'part', id: 'part:c', u: 'c', n: 'Rhino Prime Chassis', en: 'Rhino Prime Chassis', q: 3, stock: 1 }, relic = n => ({ k: 'relic', id: 'relic:' + n, u: null, n, en: n, q: 1, split: [1, 0, 0, 0] }), fer = { k: 'res', id: 'res:f', u: 'f', n: 'Ferrita', en: 'Ferrite', q: 0 };
  const map = amountIndex([part, relic('Lith A1'), relic('Axi A1'), relic('Axi A10'), fer, { ...part, id: 'part:x', u: 'x', n: 'Doble', en: 'Doble' }, { ...part, id: 'part:y', u: 'y', n: 'Doble', en: 'Doble' }]), read = t => readAmounts(map, t, s => !!exactItem(ix, s)), of = t => read(t).list.map(x => [x.row.id, x.ref, x.q, x.given]);
  for (const t of ['Rhino Prime Chassis x3', '3x Rhino Prime Chassis', '3 rhino prime chassis', 'Rhino Prime Chassis (3)', 'Rhino Prime Chassis: 3', 'Rhino Prime Chassis\t3', '- Rhino Prime Chassis Blueprint ×3']) assert.deepEqual(of(t), [['part:c', null, 3, true]], t);
  for (const [t, n] of [['Ferrita 12,000', 12000], ['Ferrite = 1.200.000', 1200000], ['12 000 Ferrita', 12000]]) assert.deepEqual(of(t), [['res:f', null, n, true]], t);
  assert.deepEqual(of('Axi A10'), [['relic:Axi A10', null, 1, false]]); assert.deepEqual(of('Axi A1 0'), [['relic:Axi A1', null, 0, true]]);
  assert.deepEqual(of('Reliquia Lith A1 (Radiante) x2, Lith A1 Relic [Flawless] 4\nLith A1 5'), [['relic:Lith A1', 3, 2, true], ['relic:Lith A1', 2, 4, true], ['relic:Lith A1', 0, 5, true]], 'lo que va sin refinamiento son las intactas');
  assert.deepEqual(of('Rhino Prime Chassis\nRhino Prime Chassis x2'), [['part:c', null, 3, true]], 'repetida en la lista: se suma');
  const r = read('Soma Prime\nDoble x2\nRhino Prime, Ferrita 5, zzz'); assert.deepEqual(r.list.map(x => x.row.id), ['res:f']); assert.deepEqual(r.rest.split('\n').map(s => s.trim()), ['Soma Prime', 'Doble x2', 'Rhino Prime', 'zzz']);
  assert.deepEqual(of('Rhino Prime Chasis'), [], 'con una letra mal no se adivina'); assert.deepEqual([nowOf({ row: part, ref: null }), nowOf({ row: relic('Lith A1'), ref: 0 }), nowOf({ row: relic('Lith A1'), ref: 3 })], [3, 1, 0]);
});
test('pegado sin número: nunca pisa lo que ya anotaste', () => {
  const part = q => ({ k: 'part', id: 'part:c', u: 'c', n: 'X', en: 'X', q }), res = { k: 'res', id: 'res:f', u: 'f', n: 'F', en: 'F', q: 0 }, of = (row, q, given) => { const x = propose({ row, ref: null, q, given }); return [x.q, x.on]; };
  assert.deepEqual(of(part(5), 1, false), [5, false], 'antes lo dejaba en 1'); assert.deepEqual(of(part(0), 1, false), [1, true]); assert.deepEqual(of(part(5), 1, true), [1, true]);
  assert.deepEqual(of(res, 1, false), [1, false]); assert.deepEqual(of({ ...res, q: 900 }, 1, false), [900, false]);
});
test('Carga rápida reconoce mods con su rango, arcanos y recursos sueltos, y nada de lo de antes se vuelve dudoso', () => {
  const coll = json('collection.json'), cat = json('catalog.json'), mods = [...cat.mods.map(m => [[m.u.slice(7), m.n, m.n, m.img, m.r], false]), ...coll.mods.map(m => [m, false]), ...coll.arcs.map(m => [m, true])].map(([[u, en, alt, img, max], arc]) => ({ u: '/Lotus/' + u, n: en, en, alt, img, max, arc }));
  const rows = inventory({ items: cat.items, relics: cat.relics, coll, data: {}, quote: () => null, mods }, { all: true }), map = amountIndex(rows, es);
  const of = t => { const r = readAmounts(map, t, n => !!exactItem(ix, n)); return r.list.map(x => [x.row.en, x.ref, x.q, x.given]); };
  assert.deepEqual(of('Serration x3\nArcane Energize x2\nSerration rango 10\nMax Vitality'), [['Serration', 0, 3, true], ['Arcane Energize', null, 2, true], ['Serration', 10, 1, false], ['Vitality', 10, 1, false]]);
  assert.deepEqual(of('Serration R11'), [], 'un rango que no existe no se acepta');
  assert.deepEqual(of('Endo 5000\nVoid Traces 300\nRiven Sliver 4\nOrokin Catalyst: 2'), [['Endo', null, 5000, true], ['Void Traces', null, 300, true], ['Riven Sliver', null, 4, true], ['Orokin Catalyst', null, 2, true]]);
  const old = amountIndex(rows.filter(r => r.k !== 'mod'), es), worse = [...old].filter(([k, r]) => r && map.get(k) !== r).map(([k]) => k); assert.deepEqual(worse, []);
  const bad = mods.filter(m => { const x = of(`${m.en} x2`); return !(x.length === 1 && x[0][0] === m.en && x[0][2] === 2); }).map(m => m.en); console.log(`   mods y arcanos que no se leen por su nombre: ${bad.length} de ${mods.length} ${bad.slice(0, 12).join(', ')}`); assert.ok(bad.length < mods.length * .03, bad.join(', '));
});
