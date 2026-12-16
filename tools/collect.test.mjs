// Carga rápida: prueba el reconocedor con los nombres de todo el catálogo, en inglés y en español.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nameIndex, lookup, readScreen, readList } from '../app/js/collect.js';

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
