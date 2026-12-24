// Reglas del tablero de builds. Cada caso dice de dónde sale: «wiki X» es la página X de wiki.warframe.com
// (leída el 24-dic-2026); «datos» es el catálogo de la app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as c from '../app/js/builds-core.js';

const catalog = JSON.parse(readFileSync(new URL('../app/data/catalog.json', import.meta.url), 'utf8'));
const byU = c.indexMods(catalog.mods);
const item = n => catalog.items.find(i => i.n === n) || assert.fail('sin objeto ' + n);
const mod = n => catalog.mods.find(m => m.n === n) || assert.fail('sin mod ' + n);
const build = (it, extra = {}) => ({ id: 'b', name: 'x', u: it.u, boost: true, slots: c.freshSlots(it).map(s => ({ ...s, mod: null, rank: null })), at: 1, ...extra });
/** Pone mods por nombre en la primera ranura libre de su tipo. */
const fill = (it, names, extra) => names.reduce((b, n) => {
  const m = mod(n), kind = m.cn === 'AURA' ? 'aura' : m.ty === 'Stance Mod' ? 'stance' : 'mod';
  const r = c.place(b, it, b.slots.findIndex(s => s.kind === kind && !s.mod), m.u, byU);
  assert.ok(r.ok, `${n}: ${r.why}`);
  return r.b;
}, build(it, extra));
const cost = (n, pol, rank = null) => c.slotCost({ mod: mod(n).u, rank, pol }, byU);
const freeze = o => { Object.values(o).forEach(v => v && typeof v === 'object' && freeze(v)); return Object.freeze(o); };
const fake = (d, r, pol = 'madurai', n = `M${d}-${r}-${pol}`) => ({ u: n, n, ty: 'Warframe Mod', cn: 'WARFRAME', pol, d, r });

test('costo: polaridad igual, distinta y ninguna (wiki Mod, «Mod Capacity»)', () => {
  assert.equal(cost('Serration', null), 14);
  assert.equal(cost('Serration', 'madurai'), 7);       // «Serration costs 14 … Madurai polarized slot costs only 7»
  assert.equal(cost('Serration', 'naramon'), 18);      // «drain 14-16 by 4»
  // «drain of 0-1 will increase by 0, 2-5 by 1, 6-9 by 2, 10-13 by 3, 14-16 by 4»
  const up = [0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4], one = c.indexMods([fake(0, 20)]);
  up.forEach((n, d) => assert.equal(c.slotCost({ mod: 'M0-20-madurai', rank: d, pol: 'vazarin' }, one), d + n, `costo ${d}`));
  // «reduces drain by half, rounded up»
  assert.equal(c.slotCost({ mod: 'M0-20-madurai', rank: 9, pol: 'madurai' }, one), 5);
});

test('costo: universal y Umbra (wiki Polarity y Mod, «Omni Forma»)', () => {
  for (const p of ['universal', 'aura', 'any']) assert.equal(cost('Serration', p), 7, p); // los datos llaman «aura» a la universal
  // «Any polarity does not decrease or increase the cost of mods with Umbra polarity»
  assert.equal(cost('Umbral Intensify', 'universal'), 16);
  assert.equal(cost('Umbral Intensify', 'umbra'), 8);
  assert.equal(cost('Umbral Intensify', 'madurai'), 20);
  assert.equal(cost('Serration', 'umbra'), 18);
});

test('auras y posturas dan capacidad (wiki Aura, Stance y Dreamer\'s Bond)', () => {
  assert.equal(cost('Steel Charge', null), -9);        // «Steel Charge and Power Donation have the highest capacity increase»
  assert.equal(cost('Steel Charge', 'madurai'), -18);
  assert.equal(cost('Steel Charge', 'naramon'), -7);   // «a drain of 9 generates a capacity of 7»
  assert.equal(cost('Energy Siphon', 'madurai', 3), -4); // «a drain of 5 generates a capacity of 4»
  assert.equal(cost('Energy Siphon', 'universal'), -14);
  assert.equal(cost('Crimson Dervish', null), -5);     // «All Stances provide … 5 when maxed, doubling it to 10»
  assert.equal(cost('Crimson Dervish', mod('Crimson Dervish').pol), -10);
  assert.equal(cost("Dreamer's Bond", null), -7);      // «Excalibur begins with no aura polarity, he only gains 7»
  assert.equal(cost("Dreamer's Bond", 'madurai'), -14);
});

test('rango 40 y su capacidad (wiki Weapons/data «MaxRank», Paracesis y Necramech)', () => {
  // Las armas con MaxRank 40 de la wiki y las dos archgun con maxLevelCap 40 en @wfcd/items.
  const top = 'Coda Caustacyst|Coda Hirudo|Coda Mire|Coda Motovore|Coda Pathocyst|Kuva Ghoulsaw|Kuva Shildeg|Paracesis|Tenet Agendus|Tenet Exec|Tenet Grigori|Tenet Livia|Coda Bassocyst|Coda Bubonico|Coda Hema|Coda Sporothrix|Coda Synapse|Kuva Bramma|Kuva Chakkhurr|Kuva Drakgoon|Kuva Hek|Kuva Hind|Kuva Karak|Kuva Kohm|Kuva Ogris|Kuva Quartakk|Kuva Sobek|Kuva Tonkor|Kuva Zarr|Tenet Arca Plasmor|Tenet Envoy|Tenet Ferrox|Tenet Flux Rifle|Tenet Glaxion|Tenet Quanta|Tenet Tetra|Coda Catabolyst|Coda Pox|Coda Tysis|Dual Coda Torxica|Kuva Brakk|Kuva Kraken|Kuva Nukor|Kuva Seer|Kuva Twin Stubbas|Tenet Cycron|Tenet Detron|Tenet Diplos|Tenet Plinx|Tenet Spirex|Kuva Ayanga|Kuva Grattler|Bonewidow|Voidrig'.split('|').sort();
  assert.deepEqual(catalog.items.filter(i => c.maxLevel(i) === 40).map(i => i.n).sort(), top);
  const p = item('Paracesis'), stance = catalog.mods.find(m => m.ty === 'Stance Mod' && m.cn === 'Heavy Blade' && m.pol === p.stp);
  const b = fill(p, [stance.n]);
  assert.equal(c.capacity(b, p, byU).total, 90);       // «a total of 90 at rank 40 with an Orokin Catalyst installed and a matching stance»
  assert.equal(c.capacity(build(item('Voidrig')), item('Voidrig'), byU).total, 80); // «a total of 80 at rank 40»
  assert.equal(c.capacity(build(item('Soma')), item('Soma'), byU).total, 60);
  assert.equal(c.capacity(build(item('Soma'), { boost: false }), item('Soma'), byU).total, 30);
  // «increasing its maximum Rank to 40 after 5 polarizations» (2 por Forma)
  assert.equal(c.formaNeed(b, p).n, 5);
  const low = c.setLevel(b, p, 34).b;
  assert.equal(c.capacity(low, p, byU).base, 68);
  assert.equal(c.formaNeed(low, p).n, 2);
  assert.equal(c.setLevel(b, p, 99).b.level, null);
});

test('ranuras por tipo (wiki Mod, «Mod Slots»)', () => {
  const kinds = n => c.freshSlots(item(n)).reduce((o, s) => ({ ...o, [s.kind]: (o[s.kind] || 0) + 1 }), {});
  assert.deepEqual(kinds('Rhino Prime'), { aura: 1, exilus: 1, mod: 8 });
  assert.deepEqual(kinds('Jade'), { aura: 2, exilus: 1, mod: 8 });       // «Jade has a second Aura slot»
  assert.deepEqual(kinds('Voidrig'), { mod: 12 });                       // «Necramechs have 12 general slots»
  assert.deepEqual(kinds('Soma'), { exilus: 1, mod: 8 });
  assert.deepEqual(kinds('Lex Prime'), { exilus: 1, mod: 8 });
  assert.deepEqual(kinds('Skana'), { stance: 1, exilus: 1, mod: 8 });
  assert.deepEqual(kinds('Kuva Ayanga'), { mod: 8 });
  assert.deepEqual(kinds('Carrier'), { mod: 10 });
  assert.deepEqual(c.freshSlots(item('Jade')).slice(0, 2).map(s => s.pol), ['universal', 'vazarin']); // datos: aura = ["aura", "vazarin"]
  assert.equal(c.factoryPol(item('Dante'), 0), 'universal');              // wiki Aura: Dante, Jade y Protea la traen de fábrica
  for (const i of catalog.items) for (const s of c.freshSlots(i)) assert.ok(s.pol === null || [...c.polsFor(i, s.kind), 'penjaga', 'umbra'].includes(s.pol), i.n + s.pol);
});

const yes = (m, i, k) => assert.equal(c.compat(mod(m), item(i), k), null, `${m} en ${i}`);
const not = (m, i, k, code) => { const r = c.compat(mod(m), item(i), k); assert.ok(r, `${m} no debe entrar en ${i}`); if (code) assert.equal(r.code, code, `${m} en ${i}`); };

test('compatibilidad de armas de fuego', () => {
  for (const i of ['Soma', 'Vectis', 'Ogris', 'Dread', 'Attica']) yes('Serration', i);
  not('Serration', 'Hek', 'mod', 'cls'); not('Serration', 'Lex', 'mod', 'type'); not('Serration', 'Skana', 'mod', 'type');
  yes('Blaze', 'Hek'); not('Blaze', 'Soma', 'mod', 'cls');
  yes('Blaze', 'Rauta Prime');                          // wiki Weapons/data: Class = Shotgun (el catálogo dice Rifle)
  for (const i of ['Soma', 'Hek', 'Vectis']) yes('Hunter Munitions', i); // datos: PRIMARY
  yes('Motus Setup', 'Hek'); not('Motus Setup', 'Soma'); // datos: mod de escopeta guardado como «Primary Mod»
  yes('Charged Chamber', 'Vectis'); not('Charged Chamber', 'Soma', 'mod', 'cls'); not('Charged Chamber', 'Buzlok', 'mod', 'cls');
  yes('Thunderbolt', 'Dread'); yes('Thunderbolt', 'Attica'); // wiki Attica: «Can use the bow-exclusive Thunderbolt mod»
  not('Thunderbolt', 'Soma', 'mod', 'cls'); not('Soaring Strike', 'Attica', 'mod', 'tag'); // wiki Attica: «no longer usable with the Attica or Daikyu»
  yes('Gun Glide', 'Soma'); not('Gun Glide', 'Vectis', 'mod', 'cls');
  for (const i of ['Ogris', 'Penta', 'Secura Penta', 'Carmine Penta', 'Tenet Ferrox', 'Tenet Envoy', 'Tonkor', 'Torid', 'Zarr']) yes('Adhesive Blast', i); // wiki Adhesive Blast
  for (const i of ['Javlok', 'Scourge', 'Soma']) not('Adhesive Blast', i); // «cannot be equipped on Javlok nor Scourge»
  yes('Hornet Strike', 'Lex'); yes('Hornet Strike', 'Kunai'); yes('Hornet Strike', 'Akbronco'); not('Hornet Strike', 'Soma', 'mod', 'type');
  yes('Concealed Explosives', 'Kunai'); not('Concealed Explosives', 'Lex', 'mod', 'cls'); not('Concealed Explosives', 'Castanas', 'mod', 'tag');
  yes('Fass Canticle', 'Grimoire'); yes('Hornet Strike', 'Grimoire'); not('Fass Canticle', 'Lex', 'mod', 'owner'); // wiki Grimoire: «Tome Mods in addition to standard Secondary mods»
  yes('Mending Shot', 'Soma'); not('Mending Shot', 'Ogris', 'mod', 'tag'); // datos: «Rifle (No Aoe)»
  yes('Sinister Reach', 'Amprex'); not('Sinister Reach', 'Soma', 'mod', 'tag'); // datos: pide BEAM
  yes('Lie In Wait', 'Vectis'); not('Lie In Wait', 'Lanka', 'mod', 'tag');
});

test('mods de un solo warframe o arma, y sus variantes (wiki Weapons/data, «Family»)', () => {
  const aug = catalog.mods.find(m => m.cn === 'Rhino').n;
  yes(aug, 'Rhino'); yes(aug, 'Rhino Prime'); not(aug, 'Mag', 'mod', 'owner');
  yes("Warrior's Rest", 'Excalibur Umbra'); not("Warrior's Rest", 'Excalibur', 'mod', 'owner');
  yes('Scattered Justice', 'Hek'); yes('Scattered Justice', 'Kuva Hek'); not('Scattered Justice', 'Vaykor Hek', 'mod', 'tag'); // datos: SYNDICATEMODBLOCKED
  yes('Winds Of Purity', 'Furis'); yes('Winds Of Purity', 'Mk1-Furis'); not('Winds Of Purity', 'Dex Furis');
  yes('Napalm Grenades', 'Carmine Penta'); yes('Amalgam Furax Body Count', 'Mk1-Furax');
  yes('Bhisaj-Bal', 'Paris Prime'); not('Bhisaj-Bal', 'Paris');
  yes('Thermagnetic Shells', 'Mara Detron'); yes('Biotic Rounds', 'Ax-52');
  not('Air Thrusters', 'Inaros', 'mod', 'tag'); yes('Air Thrusters', 'Rhino'); // datos: SANDMAN
  not('Vitality', 'Voidrig', 'mod', 'type');            // un Necramech lleva sus propios mods («Necramech Mod»)
  yes('Necramech Vitality', 'Voidrig'); yes('Necramech Vitality', 'Bonewidow'); not('Necramech Vitality', 'Rhino', 'mod', 'type');
});

test('clases de cuerpo a cuerpo (wiki Stance, Zaw y Covert Lethality)', () => {
  yes('Crimson Dervish', 'Skana', 'stance'); not('Crimson Dervish', 'Orthos', 'stance', 'stanceClass'); not('Crimson Dervish', 'Skana', 'mod', 'stanceOnly');
  yes('Blind Justice', 'Nikana', 'stance'); not('Blind Justice', 'Tatsu', 'stance'); yes('Wise Razor', 'Tatsu', 'stance');
  yes('Tempo Royale', 'Dark Split-Sword', 'stance'); yes('Swirling Tiger', 'Dark Split-Sword', 'stance'); // las dos formas
  yes('Homing Fang', 'Balla', 'stance'); yes('Flailing Branch', 'Balla', 'stance'); not('Crimson Dervish', 'Balla', 'stance'); // «Balla: Dagger / Staff»
  for (const i of ['Ceramic Dagger', 'Dark Dagger', 'Heat Dagger', 'Innodem', 'Karyst', 'Karyst Prime', 'Rakta Dark Dagger', 'Rumblejack', 'Sheev', 'Balla']) yes('Covert Lethality', i);
  not('Covert Lethality', 'Fang', 'mod', 'cls');        // «single daggers»
  yes('Power Throw', 'Glaive'); not('Power Throw', 'Skana', 'mod', 'cls');
  yes('Parry', 'Skana'); not('Parry', 'Rhino');         // datos: viene como «Warframe Mod» con destino Melee
  // toda arma cuerpo a cuerpo del catálogo tiene clase conocida, y al menos una postura
  for (const i of catalog.items.filter(x => x.c === 'melee')) {
    const n = catalog.mods.filter(m => c.fits(m, i, 'stance')).length;
    assert.ok(n >= 1 && n < 12, `${i.n}: ${n}`);
  }
  assert.equal(c.compat(mod('Crimson Dervish'), { n: 'Arma Nueva', c: 'melee', t: 'Melee' }, 'stance'), null); // sin datos no se bloquea
});

test('ranuras especiales', () => {
  yes('Steel Charge', 'Rhino', 'aura'); not('Steel Charge', 'Rhino', 'mod', 'auraOnly'); not('Vitality', 'Rhino', 'aura', 'aura');
  yes('Primed Sure Footed', 'Rhino', 'exilus'); yes('Primed Sure Footed', 'Rhino'); // wiki Mod: «or, if the player chooses, in a general slot»
  not('Vitality', 'Rhino', 'exilus', 'exilus'); not('Serration', 'Soma', 'exilus', 'exilus');
  not('Pressure Point', 'Skana', 'exilus', 'exilus');
  assert.ok(catalog.mods.some(m => c.fits(m, item('Skana'), 'exilus'))); // wiki Exilus Weapon Adapter: también cuerpo a cuerpo
  // todo warframe y arma tiene de dónde escoger (menos Sirocco); un Necramech, los suyos
  for (const i of catalog.items.filter(x => ['warframes', 'primary', 'secondary', 'melee'].includes(x.c) && x.n !== 'Sirocco')) {
    const n = catalog.mods.filter(m => c.fits(m, i, 'mod')).length;
    assert.ok(i.t === 'Necramech' ? n === 28 : n > 40, `${i.n}: ${n}`);
  }
});

test('versiones del mismo mod y mods que no van juntos (wiki Mods/data, «Incompatible»)', () => {
  const ex = (a, b) => c.exclusive(mod(a), mod(b)) && c.exclusive(mod(b), mod(a));
  for (const [a, b] of [['Continuity', 'Primed Continuity'], ['Continuity', 'Archon Continuity'], ['Primed Continuity', 'Archon Continuity'], ['Vitality', 'Umbral Vitality'], ['Steel Fiber', 'Umbral Fiber'],
    ['Intensify', 'Precision Intensify'], ['Serration', 'Amalgam Serration'], ['Split Chamber', 'Galvanized Chamber'], ['Pressure Point', 'Sacrificial Pressure'], ['Fury', 'Berserker Fury'],
    ['Primed Fury', 'Berserker Fury'], ['Barrel Diffusion', 'Galvanized Diffusion'], ['Hornet Strike', 'Kinbound Hornet Strike'], ["Amar's Hatred", "Nira's Hatred"], ['Fass Canticle', 'Jahu Canticle'], ['Firewalker', 'Mobilize']]) assert.ok(ex(a, b), `${a} / ${b}`);
  for (const [a, b] of [['Serration', 'Heavy Caliber'], ['Intensify', 'Blind Rage'], ['Primed Chamber', 'Galvanized Chamber'], ['Fass Canticle', 'Netra Invocation'], ['Pressure Point', 'Condition Overload']]) assert.ok(!ex(a, b), `${a} / ${b}`);
  const soma = item('Soma'), b = fill(soma, ['Serration']);
  assert.deepEqual(['code', 'why'].map(k => c.place(b, soma, 2, mod('Amalgam Serration').u, byU)[k]), ['exclusive', 'No se puede usar junto con Serration.']);
  assert.equal(c.place(b, soma, 2, mod('Serration').u, byU).code, 'repeated');
  assert.ok(c.place(b, soma, 1, mod('Amalgam Serration').u, byU).ok); // sí puede reemplazar a la otra versión
});

test('poner, quitar, mover e intercambiar, sin tocar la build original', () => {
  const rhino = item('Rhino'), b0 = freeze(build(rhino));
  const vit = mod('Vitality').u, foot = mod('Primed Sure Footed').u, steel = mod('Steel Charge').u;
  const at = k => b0.slots.findIndex(s => s.kind === k);
  const b1 = freeze(c.place(b0, rhino, 2, vit, byU, 4).b);
  assert.deepEqual([b1.slots[2].mod, b1.slots[2].rank, b0.slots[2].mod], [vit, 4, null]);
  assert.equal(c.place(b1, rhino, 2, foot, byU).out, vit);
  const pol = b1.slots.map(s => s.pol);
  const b2 = freeze(c.move(b1, rhino, 2, 5, byU).b);
  assert.deepEqual([b2.slots[2].mod, b2.slots[2].rank, b2.slots[5].mod, b2.slots[5].rank], [null, null, vit, 4]);
  assert.deepEqual(b2.slots.map(s => s.pol), pol);      // la polaridad es de la ranura
  const b3 = freeze(c.place(b2, rhino, at('exilus'), foot, byU).b);
  const bad = c.move(b3, rhino, at('exilus'), 5, byU);  // Vitality no cabe en Exilus
  assert.deepEqual([bad.ok, bad.code, bad.why, bad.b === b3], [false, 'exilus', 'Vitality: En la ranura Exilus solo entran mods Exilus.', true]);
  assert.ok(c.move(b3, rhino, at('exilus'), 6, byU).ok);
  assert.equal(c.move(b3, rhino, 7, 5, byU).code, 'empty');
  assert.ok(c.swap(b3, rhino, 7, 5, byU).ok);
  assert.equal(c.place(b3, rhino, 3, steel, byU).code, 'auraOnly');
  assert.equal(c.place(b3, rhino, 99, steel, byU).code, 'slot');
  assert.equal(c.place(b3, rhino, 3, 'no/existe', byU).code, 'unknown');
  assert.equal(c.remove(b3, 5).b.slots[5].mod, null);
  assert.equal(c.remove(b3, 3).code, 'empty');
  assert.equal(c.setRank(b3, 5, 99, byU).b.slots[5].rank, null); // el máximo se guarda como null
  assert.equal(c.setRank(b3, 5, -3, byU).b.slots[5].rank, 0);
  assert.equal(c.setRank(b3, 3, 1, byU).code, 'empty');
});

test('Forma: polaridades, conteo y fábrica (wiki Polarity)', () => {
  const soma = item('Soma Prime'), skana = item('Skana'), rhino = item('Rhino'), b = freeze(build(rhino));
  assert.equal(c.formaCount(b, rhino), 0);
  assert.equal(c.setPol(build(soma), soma, 1, 'umbra').code, 'pol'); // wiki Umbra Mods: warframes, cuerpo a cuerpo y secundarias
  assert.ok(c.setPol(build(skana), skana, 3, 'umbra').ok);
  const free = b.slots.findIndex(s => s.kind === 'mod' && !s.pol), b1 = freeze(c.setPol(b, rhino, free, 'zenurik').b);
  assert.equal(c.formaCount(b1, rhino), 1);
  const b2 = c.setPol(c.setPol(b1, rhino, 0, 'universal').b, rhino, free + 1, 'umbra').b;
  assert.deepEqual(c.formaNeed(b2, rhino), { n: 3, slots: 3, level: 0, umbra: 1, stance: 0, omni: 1, forma: 1 });
  // «Existing polarities can be rearranged using Swap Polarity … items that have been Polarized at least once»
  const own = b.slots.findIndex(s => s.kind === 'mod' && s.pol), b3 = c.swapPols(b, own, free).b;
  assert.equal(c.formaCount(b3, rhino), 1);
  assert.equal(c.formaCount(c.swapPols(b1, own, free + 1).b, rhino), 1);
  assert.deepEqual(c.resetPols(b2, rhino).b.slots.map(s => s.pol), b.slots.map(s => s.pol));
});

test('sugerir polaridades: las menos Forma posibles', () => {
  const soma = item('Soma'), names = ['Serration', 'Heavy Caliber', 'Primed Cryo Rounds', 'Hunter Munitions', 'Bladed Rounds', 'Primed Shred', 'Galvanized Chamber', 'Galvanized Scope'];
  const b = freeze(fill(soma, names)), before = c.capacity(b, soma, byU);
  assert.ok(before.left < 0);
  const r = c.suggestPols(b, soma, byU), m = c.suggestPols(b, soma, byU, { move: true });
  for (const x of [r, m]) {
    assert.ok(x.ok && x.left >= 0 && x.forma === x.steps.length);
    assert.equal(c.capacity(x.b, soma, byU).left, x.left);
    assert.deepEqual(x.b.slots.map(s => s.mod).filter(Boolean).sort(), b.slots.map(s => s.mod).filter(Boolean).sort());
  }
  assert.deepEqual(r.b.slots.map(s => s.mod), b.slots.map(s => s.mod));
  assert.ok(m.forma <= r.forma);
  assert.equal(c.suggestPols(r.b, soma, byU).forma, 0); // ya cabe: no propone nada
  // contra fuerza bruta: ninguna combinación con menos Forma alcanza
  const gen = b.slots.flatMap((s, i) => (s.mod ? [i] : [])), modAt = i => catalog.mods.find(x => x.u === b.slots[i].mod);
  let least = 99;
  for (let mask = 0; mask < 1 << gen.length; mask++) {
    let x = b, n = 0;
    gen.forEach((i, k) => { if (mask >> k & 1) { x = c.setPol(x, soma, i, modAt(i).pol).b; n++; } });
    if (c.capacity(x, soma, byU).left >= 0) least = Math.min(least, n);
  }
  assert.equal(r.forma, least);
});

test('sugerir polaridades: Umbra solo si hace falta, y motivo si no hay manera', () => {
  const ex = item('Excalibur'), b = fill(ex, ['Umbral Vitality', 'Umbral Fiber', 'Umbral Intensify', 'Primed Continuity', 'Blind Rage', 'Transient Fortitude', 'Primed Flow', 'Adaptation']);
  const r = c.suggestPols(b, ex, byU);
  assert.ok(r.ok, r.why);
  const n = c.formaNeed(r.b, ex);
  assert.ok(r.left >= 0 && n.n <= r.forma);
  const mods = Array.from({ length: 8 }, (_, i) => fake(16, 4, 'madurai', 'Caro ' + i)), idx = c.indexMods(mods), rhino = item('Rhino');
  const heavy = mods.reduce((a, m, i) => c.place(a, rhino, i + 2, m.u, idx).b, build(rhino, { boost: false }));
  const no = c.suggestPols(heavy, rhino, idx);
  assert.deepEqual([no.ok, no.code, no.why, no.b === heavy], [false, 'noPols', 'Ni con todas las polaridades a favor cabe: faltan 50 de capacidad.', true]);
  // mover los mods puede bastar sin Forma: el de Madurai estaba en la ranura Vazarin
  const it = { n: 'Prueba', c: 'warframes', t: 'Warframe', aura: null, exp: null, pol: ['vazarin', 'madurai'] }, two = [fake(14, 6, 'madurai', 'A'), fake(14, 6, 'vazarin', 'B')], ix = c.indexMods(two);
  const cross = [[2, 'A'], [3, 'B']].reduce((a, [i, u]) => c.place(a, it, i, u, ix).b, { ...build(it, { boost: false }) });
  const mv = c.suggestPols(cross, it, ix, { move: true });
  assert.deepEqual([mv.ok, mv.forma, mv.moved, mv.left], [true, 0, true, 10]);
  assert.equal(c.suggestPols(cross, it, ix).forma, 2);
});

test('sugerir polaridades en un Necramech (12 ranuras) no se tarda', () => {
  const v = item('Voidrig'), mods = Array.from({ length: 12 }, (_, i) => ({ ...fake(6, 5, ['madurai', 'vazarin', 'naramon'][i % 3], 'N' + i), ty: 'Necramech Mod', cn: 'Necramech' })), idx = c.indexMods(mods);
  const b = mods.reduce((a, m, i) => c.place(a, v, i, m.u, idx).b, build(v)), t = performance.now();
  const r = c.suggestPols(b, v, idx, { move: true });
  assert.ok(r.ok && r.left >= 0);
  assert.ok(performance.now() - t < 3000, `${performance.now() - t} ms`);
});

test('autoajustar rangos: cabe, y nadie pierde de más', () => {
  const soma = item('Soma'), b = freeze(fill(soma, ['Serration', 'Heavy Caliber', 'Primed Cryo Rounds', 'Hunter Munitions', 'Bladed Rounds', 'Primed Shred'], { boost: false }));
  const r = c.autoRanks(b, soma, byU);
  assert.ok(r.ok && r.left >= 0 && r.steps.length);
  for (const st of r.steps) { // subirle un rango a cualquiera ya no cabe
    const up = c.setRank(r.b, st.i, st.to + 1, byU).b;
    assert.ok(c.capacity(up, soma, byU).left < 0, `${st.i}`);
  }
  const keep = c.autoRanks(b, soma, byU, { keep: [1] });
  assert.equal(keep.b.slots[1].rank, null);
  // si sobra lugar, todo sube al máximo
  const small = c.autoRanks(c.setRank(fill(soma, ['Serration']), 1, 2, byU).b, soma, byU);
  assert.deepEqual(small.steps, [{ i: 1, from: 2, to: 10 }]);
  const mods = Array.from({ length: 8 }, (_, i) => fake(16, 4, 'madurai', 'Caro ' + i)), idx = c.indexMods(mods), rhino = item('Rhino');
  const heavy = mods.reduce((a, m, i) => c.place(a, rhino, i + 2, m.u, idx).b, build(rhino, { boost: false }));
  assert.equal(c.autoRanks(heavy, rhino, idx).code, 'noRanks');
});

test('builds guardadas de 1.0 a 1.4: nada se pierde', () => {
  const save = (it, mods, pols = {}) => { // la forma exacta que guardaba la 1.4
    const slots = [];
    if (it.c === 'warframes') slots.push({ kind: 'aura', pol: it.aura || null });
    if (it.c === 'melee') slots.push({ kind: 'stance', pol: it.stp || null });
    slots.push({ kind: 'exilus', pol: it.exp || null });
    for (let n = 0; n < 8; n++) slots.push({ kind: 'mod', pol: it.pol?.[n] || null });
    for (const [i, n, rank = null] of mods) { slots[i].mod = mod(n).u; slots[i].rank = rank; }
    for (const [i, p] of Object.entries(pols)) slots[i].pol = p;
    return freeze({ id: 'v14', name: 'Mi build', u: it.u, boost: false, slots, at: 5, nota: 'mía' });
  };
  const rhino = item('Rhino Prime'), a = save(rhino, [[0, 'Steel Charge'], [2, 'Vitality', 7], [9, 'Blind Rage']], { 4: 'zenurik' });
  const n = c.normalizeBuild(a, rhino, byU);
  assert.deepEqual([n.id, n.name, n.boost, n.at, n.nota, n.slots.length], ['v14', 'Mi build', false, 5, 'mía', 10]);
  assert.deepEqual(n.slots.map(s => [s.kind, s.pol, s.mod, s.rank]), a.slots.map(s => [s.kind, s.pol, s.mod ?? null, s.rank ?? null]));
  assert.equal(c.normalizeBuild(n, rhino, byU), n);     // segunda pasada: la misma
  assert.equal(c.capacity(n, rhino, byU).left, c.capacity(a, rhino, byU).left);
  // Jade: una sola ranura de aura con las dos polaridades juntas
  const jade = item('Jade'), j = c.normalizeBuild(save(jade, [[0, 'Steel Charge'], [1, 'Primed Sure Footed']]), jade, byU);
  assert.deepEqual(j.slots.slice(0, 3).map(s => [s.kind, s.pol, s.mod]), [['aura', 'universal', mod('Steel Charge').u], ['aura', 'vazarin', null], ['exilus', jade.exp, mod('Primed Sure Footed').u]]);
  // Necramech: se guardaba con aura, Exilus y 8 ranuras
  const v = item('Voidrig'), old = save(v, [[0, 'Steel Charge'], [1, 'Primed Sure Footed'], [2, 'Vitality']]), m = c.normalizeBuild(old, v, byU);
  assert.equal(m.slots.length, 12);
  assert.deepEqual(m.slots.map(s => s.mod).filter(Boolean).sort(), old.slots.map(s => s.mod).filter(Boolean).sort());
  assert.equal(c.problems(m, v, byU).length, 3);        // se conservan y se avisa que no son de Necramech
  // sin lugar libre: queda en «fuera»
  const full = { ...n, slots: [...n.slots.map(s => (s.kind === 'mod' && !s.mod ? { ...s, mod: 'viejo/' + s.pol } : s)), { kind: 'mod', pol: null, mod: 'mod/raro', rank: 3 }] };
  const f = c.normalizeBuild(full, rhino, byU);
  assert.deepEqual(f.fuera, [{ kind: 'mod', pol: null, mod: 'mod/raro', rank: 3 }]);
  assert.ok(c.problems(f, rhino, byU).some(p => p.code === 'unknown'));
  // datos rotos: no truena
  for (const bad of [{ u: rhino.u }, { u: rhino.u, slots: null }, { u: rhino.u, slots: [null, 5, {}] }]) assert.equal(c.normalizeBuild(bad, rhino, byU).slots.length, 10);
  assert.equal(c.normalizeBuild(a, undefined, byU), a);
});

test('un mod guardado con el nombre de una copia interna se encuentra igual', () => {
  const real = { u: '/Lotus/Upgrades/Mods/Warframe/AvatarAbilityStrengthMod', n: 'Intensify', ty: 'Warframe Mod', cn: 'WARFRAME', pol: 'madurai', d: 6, r: 5 };
  const primed = { u: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponMeleeDamageModExpert', n: 'Primed Pressure Point' }, point = { u: '/Lotus/Upgrades/Mods/Melee/WeaponMeleeDamageMod', n: 'Pressure Point' };
  const idx = c.indexMods([real, primed, point]);
  assert.equal(c.findMod(idx, '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarAbilityStrengthModExpert'), real);
  assert.equal(c.findMod(idx, primed.u), primed);       // un Primed nunca se confunde con el normal
  assert.equal(c.findMod(idx, '/Lotus/Upgrades/Mods/Melee/WeaponMeleeDamageOnHeavyKillMod'), point);
  assert.equal(c.findMod(idx, 'nada'), null);
  const rhino = item('Rhino'), b = build(rhino); b.slots[2] = { kind: 'mod', pol: null, mod: '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarAbilityStrengthModExpert', rank: 10 };
  const n = c.normalizeBuild(b, rhino, idx);
  assert.equal(n.slots[2].mod, real.u);
  assert.equal(c.slotCost(n.slots[2], idx), 11);        // wiki Mods/data: Intensify, 6 + rango 5
});

test('la capacidad con los mods de verdad, no con sus copias internas', () => {
  const soma = item('Soma'), rhino = item('Rhino');
  const plainPols = (b, it) => ({ ...b, slots: b.slots.map(s => ({ ...s, pol: null })) });
  const a = c.capacity(plainPols(fill(soma, ['Serration', 'Split Chamber', 'Point Strike', 'Vital Sense'])), soma, byU);
  assert.deepEqual([a.used, a.left], [47, 13]);         // 14 + 15 + 9 + 9
  assert.equal(c.capacity(plainPols(fill(rhino, ['Intensify', 'Stretch', 'Rush'])), rhino, byU).used, 31); // 11 + 9 + 11
});

test('una polaridad que no existe se cambia por la de fábrica', () => {
  const rhino = item('Rhino Prime'), own = c.freshSlots(rhino).map(s => s.pol), bad = '"><img src=x onerror=alert(1)>';
  const n = c.normalizeBuild({ ...build(rhino), slots: build(rhino).slots.map((s, i) => ({ ...s, pol: i % 2 ? bad : { x: 1 } })) }, rhino, byU);
  assert.deepEqual(n.slots.map(s => s.pol), own);
  const v = item('Voidrig'), m = c.normalizeBuild({ ...build(v), slots: [{ kind: 'aura', pol: bad, mod: null }, { kind: 'exilus', pol: 'naramon', mod: null }] }, v, byU);
  assert.deepEqual(m.fuera.map(s => s.pol), ['naramon']);
  assert.equal(c.normalizeBuild({ ...build(rhino), slots: build(rhino).slots.map(s => ({ ...s, pol: null })) }, rhino, byU).slots.find(s => s.pol), undefined); // sin polaridad sigue sin polaridad
  // todo lo que trae el catálogo pasa tal cual, y una segunda pasada no cambia nada
  for (const i of catalog.items) { const b = build(i); assert.deepEqual(c.normalizeBuild(b, i, byU).slots, b.slots, i.n); assert.equal(c.normalizeBuild(b, i, byU), b, i.n); }
});

test('con la app en español las reglas siguen igual (nombre original en .en)', () => {
  const es = { ...mod('Pressure Point'), en: 'Pressure Point', n: 'Punto de presión' }, pr = { ...mod('Primed Pressure Point'), en: 'Primed Pressure Point', n: 'Punto de presión Prime' };
  assert.ok(c.exclusive(es, pr));
  assert.equal(c.compat(mod('Crimson Dervish'), { ...item('Orthos'), en: 'Orthos', n: 'Otra cosa' }, 'stance').code, 'stanceClass');
});

test('todo motivo tiene su traducción', () => {
  for (const [k, s] of Object.entries(c.WHY)) { assert.ok(c.WHY_EN[s], k); assert.equal(s.includes('{1}'), c.WHY_EN[s].includes('{1}'), k); }
});
