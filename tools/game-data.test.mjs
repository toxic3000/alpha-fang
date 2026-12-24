import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const path = n => new URL(`../app/data/${n}.json`, import.meta.url);
const load = n => JSON.parse(readFileSync(path(n), 'utf8'));
const FILES = ['stats', 'abilities', 'arcanes', 'modstats', 'rivens'];
const [stats, abilities, arcanes, modstats, rivens] = FILES.map(load);
const catalog = load('catalog');
const WEAPONS = ['primary', 'secondary', 'melee', 'companion_weapons'];
const isWeapon = i => WEAPONS.includes(i.c) || /^Arch-(Gun|Melee)$/.test(i.t);
const byName = n => catalog.items.find(i => i.n === n);

// valor que muestra el juego (sin redondear) y dónde cae la tirada: 0 = la peor de 0.9, 100 = la mejor de 1.1
const attr = (type, slug) => rivens.types[type].attributes.find(a => a.slug === slug);
const center = (a, d, mult, rank = 8) => a.base * 10 * (rank + 1) * d * mult * (a.unit === 'percent' ? 100 : 1);
const quality = (shown, mid) => (shown / mid - 0.9) / 0.2 * 100;

test('pesan poco y no queda ninguna etiqueta del juego', () => {
  const size = FILES.reduce((s, n) => s + statSync(path(n)).size, 0);
  assert.ok(size < 2.5 * 1048576, `${size} bytes`);
  for (const n of FILES) {
    const text = readFileSync(path(n), 'utf8');
    assert.equal(text.match(/<[A-Z_0-9]+>|\|[A-Z_]+\||\uFFFD/g), null, n);
    assert.equal(load(n).version, stats.version);
  }
});

test('conteos', () => {
  assert.equal(Object.keys(stats.frames).length, 129);
  assert.equal(Object.keys(stats.companions).length, 35);
  assert.ok(Object.keys(stats.weapons).length >= 640);
  assert.equal(arcanes.arcanes.length, 181);
  assert.equal(new Set(arcanes.arcanes.map(a => a.u)).size, 181);
  assert.ok(Object.keys(modstats.mods).length >= 1500);
  assert.equal(Object.keys(modstats.sets).length, 20);
  assert.equal(rivens.weapons.length, 423);
  assert.deepEqual(Object.keys(rivens.types).sort(), ['archgun', 'kitgun', 'melee', 'pistol', 'rifle', 'shotgun', 'zaw']);
  for (const [k, t] of Object.entries(rivens.types)) assert.equal(t.attributes.length, k === 'archgun' ? 36 : 38, k);
});

test('todas las armas del catálogo tienen estadísticas', () => {
  const missing = catalog.items.filter(isWeapon).filter(i => !stats.weapons[i.u]).map(i => i.n);
  assert.deepEqual(missing, []);
  // Las puntas de Zaw no tienen daño propio hasta armarse: solo traen los ataques.
  const partial = catalog.items.filter(isWeapon).filter(i => !(stats.weapons[i.u].total > 0)).map(i => i.n).sort();
  assert.deepEqual(partial, ['Balla', 'Cyath', 'Dehtat', 'Dokrahm', 'Kronsh', 'Mewan', 'Ooltha', 'Plague Keewar', 'Plague Kripath', 'Rabvee', 'Sepfahn']);
  for (const w of Object.values(stats.weapons)) {
    assert.ok(w.total > 0 || w.attacks?.length);
    if (w.total) assert.ok(Math.abs(Object.values(w.damage).reduce((a, b) => a + b, 0) - w.total) < 0.5);
  }
});

test('warframes y compañeros del catálogo', () => {
  const gone = catalog.items.filter(i => !isWeapon(i) && !stats.frames[i.u] && !stats.companions[i.u]).map(i => i.n).sort();
  assert.deepEqual(gone, ['Bhaira Hound', 'Dorma Hound', 'Hec Hound', 'Lambeo Moa', 'Nychus Moa', 'Oloro Moa', 'Para Moa']); // el juego no exporta sus números
  const mag = stats.frames[byName('Mag Prime').u];
  assert.deepEqual(mag, { health: 270, shield: 455, armor: 135, energy: 215, sprint: 1, r30: { health: 370, shield: 555, armor: 135, energy: 265 } });
  assert.deepEqual(stats.frames[byName('Inaros').u].r30, { health: 2310, shield: 0, armor: 240, energy: 150 });
  for (const f of Object.values(stats.frames)) assert.ok(f.r30 && f.r30.health >= f.health);
  for (const i of catalog.items.filter(i => i.c === 'warframes')) assert.ok(abilities.frames[i.u]?.abilities.length >= 4, i.n);
});

test('variantes y tipo de Riven', () => {
  const w = n => stats.weapons[byName(n).u];
  assert.deepEqual(['Braton', 'Braton Prime', 'Braton Vandal', 'Mk1-Braton'].map(n => w(n).base), Array(4).fill('Braton'));
  assert.deepEqual(['Gotva Prime', 'Kuva Hek', 'Rakta Dark Dagger', 'Prisma Dual Decurions', 'Sweeper Prime'].map(n => [w(n).riven, w(n).rivenSlug]),
    [['rifle', 'gotva_prime'], ['shotgun', 'hek'], ['melee', 'dark_dagger'], ['archgun', 'dual_decurion'], ['shotgun', 'sweeper']]);
  const none = catalog.items.filter(isWeapon).filter(i => !stats.weapons[i.u].riven && i.t !== 'Arch-Melee').map(i => i.n);
  assert.deepEqual(none, ['Sirocco']);
  const slugs = new Set(rivens.weapons.map(x => x.slug));
  for (const x of Object.values(stats.weapons)) if (x.riven) assert.ok(slugs.has(x.rivenSlug) && rivens.types[x.riven]);
});

test('mods: texto por rango y solo efectos seguros', () => {
  const m = n => modstats.mods[catalog.mods.find(x => x.n === n).u];
  const serration = m('Serration');
  assert.equal(serration.r.length, 11);
  assert.equal(serration.r[10], '+165% Damage');
  assert.deepEqual([serration.fx.length, serration.fx[0].k, serration.fx[0].v[10], serration.fx[0].cond], [1, 'damage', 1.65, undefined]);
  const chamber = m('Galvanized Chamber').fx;
  assert.deepEqual(chamber.map(f => [f.k, f.v.at(-1), !!f.cond, f.stacks]), [['multishot', 0.8, false, undefined], ['multishot', 0.3, true, 5]]);
  assert.equal(m('Lie In Wait').fx, undefined);
  assert.ok(!m('Strafing Slide').fx); // «-20 % de retroceso y +20 % de precisión al deslizarse»: nada fijo
  assert.equal(m('Shred').fx.find(f => f.k === 'fireRate').bow, 2);
  for (const [u, x] of Object.entries(modstats.mods)) {
    for (const f of x.fx || []) {
      assert.ok(f.v.every(Number.isFinite), u);
      assert.ok(f.v.length === x.r.length || x.r.length === 1, u);
    }
    if (x.set) assert.ok(modstats.sets[x.set].mods.includes(u));
  }
  const bare = catalog.mods.filter(x => x.ty !== 'Stance Mod' && !modstats.mods[x.u]?.r).map(x => x.n);
  assert.ok(bare.length <= 5, bare.join(', '));
});

test('Rivens reales de Gotva Prime caen en su rango', () => {
  const gotva = rivens.weapons.find(w => w.slug === 'gotva_prime');
  assert.deepEqual([gotva.type, gotva.disposition], ['rifle', 1.2]);
  const roll = (key, slug, shown, bad) => quality(shown, center(attr('rifle', slug), gotva.disposition, rivens.mults[key][bad ? 1 : 0]));
  const got = [
    roll('3+1', 'critical_damage', 148.3), roll('3+1', 'fire_rate_/_attack_speed', 66), roll('3+1', 'toxin_damage', 108.9), 100 - roll('3+1', 'status_chance', -76.5, true),
    roll('3+0', 'heat_damage', 73.7), roll('3+0', 'punch_through', 2.6), roll('3+0', 'toxin_damage', 88.2),
  ];
  for (const q of got) assert.ok(q >= 0 && q <= 100, String(got));
  assert.deepEqual(got.map(Math.round), [99, 39, 88, 78, 5, 85, 94]); // S, B-, A+, A · C-, A, A+
});

test('los rangos coinciden con la tabla publicada en la wiki', () => {
  const span = (type, slug, key, i = 0) => rivens.roll.map(r => +Math.abs(center(attr(type, slug), 1.2, rivens.mults[key][i]) * r).toFixed(1));
  assert.deepEqual(span('rifle', 'critical_chance', '3+1'), [151.9, 185.6]);
  assert.deepEqual(span('rifle', 'slash_damage', '2+1'), [240.6, 294]);
  assert.deepEqual(span('pistol', 'multishot', '3+0'), [97, 118.5]);
  assert.deepEqual(span('melee', 'range', '3+1'), [2, 2.4]);
  assert.deepEqual(span('archgun', 'reload_speed', '2+1', 1), [53.4, 65.3]);
  assert.deepEqual(span('rifle', 'weak_point_damage', '2+0'), [240.6, 294]);
});

test('atributos de Riven completos', () => {
  for (const [type, t] of Object.entries(rivens.types)) for (const a of t.attributes) {
    assert.ok(a.tag && a.slug && a.name && a.base, `${type} ${a.tag}`);
    assert.ok(a.canBeBuff || a.canBeCurse);
    assert.ok(a.prefix || a.tag === 'WeaponMeleeComboPointsOnHitMod'); // solo negativo: no da nombre
    if (a.isAdvancedTrait) assert.ok(a.canBeBuff && !a.canBeCurse);
    assert.equal(a.base < 0, a.slug === 'recoil', a.slug);
  }
});
