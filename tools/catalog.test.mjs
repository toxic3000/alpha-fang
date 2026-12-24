// Catálogo: los mods de verdad y no sus copias internas, con su nombre y su efecto en español.   node --test tools/catalog.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMods, FORMAT } from '../app/js/catalog-core.js';
import { indexMods, findMod } from '../app/js/builds-core.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), json = n => JSON.parse(read(`app/data/${n}.json`));
const catalog = json('catalog'), es = json('names-es'), stats = json('modstats').mods, mod = n => catalog.mods.find(m => m.n === n) || assert.fail('sin mod ' + n);
const M = '/Lotus/Upgrades/Mods/', copy = u => /\/(Expert|Beginner|Intermediate)\//.test(u);

test('costo y rango de los mods más usados (wiki Mod: «Serration costs 14»; lo demás, los dos volcados del juego)', () => {
  const want = { Intensify: [6, 5], 'Split Chamber': [10, 5], 'Pressure Point': [4, 5], Stretch: [4, 5], 'Point Strike': [4, 5], 'Vital Sense': [4, 5], Rush: [6, 5], 'Cryo Rounds': [6, 5], Serration: [4, 10], Vitality: [2, 10], 'Primed Pressure Point': [4, 10] };
  for (const [n, [d, r]] of Object.entries(want)) assert.deepEqual([mod(n).d, mod(n).r], [d, r], n);
  assert.match(mod('Intensify').st, /^\+30% /);
});
test('una copia interna solo queda si no hay otra: los Primed y Galvanized que viven en esa carpeta, y dos que la fuente no trae', () => {
  assert.deepEqual(catalog.mods.filter(m => copy(m.u) && !/^(Primed|Galvanized) /.test(m.n)).map(m => m.n), ['Maglev', 'Quick Thinking']);
});
test('la app arma los mods igual: primero el de verdad, sin cortar el efecto y con los de Necramech', () => {
  const raw = (u, n, r, more) => ({ uniqueName: M + u, name: n, type: 'Warframe Mod', baseDrain: 6, fusionLimit: r, levelStats: [{ stats: ['+1'] }, { stats: ['<X>+' + r + '% ' + 'a'.repeat(200)] }], ...more });
  const out = buildMods([raw('Expert/AModExpert', 'A', 10), raw('AMod', 'A', 5), raw('Beginner/AModBeginner', 'A', 3), raw('Melee/WeaponMeleeDamageOnHeavyKillMod', 'P', 10), raw('Melee/WeaponMeleeDamageMod', 'P', 5),
    raw('Expert/PrimedExpert', 'Primed A', 10), raw('N', 'Necramech A', 5, { type: 'Necramech Mod', compatName: 'Necramech' }), raw('R', 'Riven', 8), raw('F', 'Foco', 3, { type: 'Focus Way' })]);
  assert.deepEqual(out.map(m => [m.n, m.r]), [['A', 5], ['Necramech A', 5], ['P', 5], ['Primed A', 10]]);
  assert.equal(out[0].st, '+5% ' + 'a'.repeat(200));
});
test('el catálogo incluido trae el formato que la app espera; uno guardado con otro formato no se usa', () => {
  assert.equal(catalog.format, FORMAT);
  assert.match(read('tools/build_catalog.py'), new RegExp(`^FORMAT = ${FORMAT}\\b`, 'm'));
  assert.match(read('app/js/catalog.js'), /saved\?\.format === bundled\.format && cmp/);
});
test('lo guardado con el nombre de una copia se sigue encontrando', () => {
  const byU = indexMods(catalog.mods);
  for (const [u, n] of [['Warframe/Expert/AvatarAbilityStrengthModExpert', 'Intensify'], ['Rifle/Expert/WeaponFireIterationsModExpert', 'Split Chamber'], ['Melee/WeaponMeleeDamageOnHeavyKillMod', 'Pressure Point'], ['Nemesis/AvatarSentientArmourMod', 'Adaptation'],
    ['Melee/Expert/WeaponMeleeChannelingEfficiencyModExpert', 'Reflex Coil'], ['Rifle/Expert/WeaponStatusChanceModExpert', 'Rifle Aptitude'], ['Pistol/Expert/WeaponStatusChanceModExpert', 'Sure Shot'], ['Warframe/Intermediate/AvatarKnockdownResistanceModIntermediate', 'Sure Footed']]) assert.equal(findMod(byU, M + u)?.n, n, u);
});
test('el efecto en español lleva los mismos números que el del catálogo', () => {
  const num = s => (s.match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/,(?=\d{3}\b)/g, '').replace(',', '.')).sort().join(), odd = catalog.mods.filter(m => es.st[m.u] && num(es.st[m.u]) !== num(m.st)).map(m => m.n);
  assert.deepEqual(odd, ['Precision Intensify']);   // «4th» se dice «cuarta»
  assert.equal(es.st[mod('Maglev').u], '+30% deslizamiento · -30% fricción'); assert.match(es.st[mod('Quick Thinking').u], /\+240 % de eficiencia/);
});
test('todos tienen efecto por rango y texto en español; los 28 de Necramech también', () => {
  assert.equal(catalog.mods.filter(m => m.ty === 'Necramech Mod').length, 28);
  assert.deepEqual(catalog.mods.filter(m => m.st && !es.st[m.u]).map(m => m.n), []);
  assert.deepEqual(catalog.mods.filter(m => m.ty !== 'Necramech Mod' && !es.n[m.u]).map(m => m.n), []);
  assert.equal(es.n[mod('Intensify').u], 'Intensificación'); assert.equal(es.st[mod('Intensify').u], '+30% Fuerza de habilidad');
  for (const m of catalog.mods) if (stats[m.u]?.r?.length > 1) assert.ok(stats[m.u].r.length === m.r + 1, m.n);
});
