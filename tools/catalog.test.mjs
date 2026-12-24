// Catálogo: los mods de verdad y no sus copias internas, con su nombre y su efecto en español.   node --test tools/catalog.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyDrops, buildMods, dropPlaces, FORMAT } from '../app/js/catalog-core.js';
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
/* ---------- qué reliquias salen hoy ---------- */
const table = more => ({ missionRewards: { Void: { Hepit: { gameMode: 'Capture', rewards: [...Array.from({ length: 22 }, (_, k) => ({ itemName: `Lith Z${k} Relic`, rarity: 'Common', chance: 5 })), { itemName: '400 Endo', chance: 9 }] },
  Ani: { gameMode: 'Survival', rewards: { A: [{ itemName: 'Lith Z0 Relic', rarity: 'Rare', chance: 7.692 }], B: [{ itemName: 'Lith Z0 Relic', rarity: 'Common', chance: 12 }], C: null } }, ...more } } });
test('tablas de botín: cada reliquia con sus lugares, el mejor primero; una tabla dañada no se usa', () => {
  const by = dropPlaces(table());
  assert.equal(Object.keys(by).length, 22);
  assert.deepEqual(by['Lith Z0'], [{ l: 'Void/Ani (Survival), Rotation B', c: 12, r: 'Common' }, { l: 'Void/Hepit (Capture)', c: 5, r: 'Common' }]);
  for (const x of [null, {}, { missionRewards: { Void: { A: { rewards: [{ itemName: 'Lith A1 Relic', chance: 3 }] } } } }, 'x']) assert.equal(dropPlaces(x), null);
});
test('las tablas mandan: una reliquia sale de la bóveda, otra entra, y el prime y sus piezas van de acuerdo', () => {
  const w = u => ({ u, n: u, ra: 'R', c: [2, 4, 6, 10] }), rel = (n, v, ...us) => ({ n, e: n.split(' ')[0], v, r: us.map(w), loc: [] }), prime = (n, u) => ({ n, prime: true, vault: false, parts: [{ u, n: 'x', d: [] }] });
  const cat = { relics: [rel('Lith Z0', true, '/a'), rel('Lith Q9', false, '/b'), rel('Requiem I', false, '/c')], items: [prime('A Prime', '/a'), prime('B Prime', '/b')] };
  applyDrops(cat, { t: 7, by: dropPlaces(table()) });
  assert.deepEqual([cat.relics.map(r => r.v), cat.items.map(i => i.vault), cat.drops], [[false, true, false], [false, true], 7]);
  assert.deepEqual(cat.items[0].parts[0].d, [{ l: 'Lith Z0 Relic', c: 10, r: 'Rare' }]);
  assert.equal(applyDrops(cat, { by: null }), cat);
});
test('el catálogo incluido: lo que sale hoy tiene dónde, lo de la bóveda no, y cada prime dice lo mismo que sus reliquias', () => {
  const farm = catalog.relics.filter(r => ['Lith', 'Meso', 'Neo', 'Axi'].includes(r.e)), now = farm.filter(r => !r.v), v = new Map(catalog.relics.map(r => [r.n, r.v]));
  assert.ok(catalog.drops > 1.79e12 && now.length >= 40 && now.length < 90, `${now.length}`);
  assert.deepEqual(farm.filter(r => r.v === !!r.loc.length).map(r => r.n), []);
  for (const i of catalog.items.filter(i => i.prime)) {
    const l = i.parts.filter(p => !p.res).flatMap(p => p.d).filter(d => / Relic$/.test(d.l)).map(d => v.get(d.l.replace(/ Relic$/, ''))); if (l.length) assert.equal(!!i.vault, l.every(Boolean), i.n);
  }
  assert.equal(!!catalog.items.find(i => i.n === 'Soma Prime').vault, false); assert.equal(catalog.items.find(i => i.n === 'Tiberon Prime').vault, true);
});
test('una pieza que es otra arma lleva el nombre del arma, no el interno', async () => {
  globalThis.window ??= globalThis; globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  const { localizeCatalog } = await import('../app/js/catalog.js'), c = await localizeCatalog(json('catalog')), own = new Map(json('catalog').items.map(i => [i.u, i.n])), part = n => c.items.find(i => (i.en || i.n) === n).parts;
  for (const [n, w] of [['Akbronco', 'Bronco'], ['War', 'Broken War'], ['Aklex Prime', 'Lex Prime']]) assert.ok(part(n).some(p => (p.en || p.n) === w), n);
  assert.deepEqual(c.items.flatMap(i => i.parts.filter(p => own.has(p.u) && (p.en || p.n) !== own.get(p.u))), []);
});
