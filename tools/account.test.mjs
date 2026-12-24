import test from 'node:test';
import assert from 'node:assert/strict';
import { findId, readProfile, readMore, outside, kindOf, pathName, waitLeft, WAIT, WAIT_FAIL } from '../app/js/account-core.js';

const ID = '5a1b2c3d4e5f60718293a4b5';

test('encuentra tu ID en lo que pegues', () => {
  assert.equal(findId(ID), ID);
  assert.equal(findId('  ' + ID.toUpperCase() + '\n'), ID);
  assert.equal(findId(`{"email":"x@y.z","user_id":"${ID}","name":"Tenno"}`), ID);
  assert.equal(findId(`{"userId": "${ID}"}`), ID);
  assert.equal(findId(`41.245 Sys [Info]: Logged in Tenno (${ID})`), ID);
  assert.equal(findId('Logged in Tenno'), null);
  assert.equal(findId('5a1b2c3d4e5f60718293a4b'), null);      // le falta uno
  assert.equal(findId(ID + 'ff'), null);                       // le sobra
  assert.equal(findId('hola'), null);
});

test('lee el perfil, aunque XPInfo cambie de lugar', () => {
  const prof = { Results: [{ DisplayName: 'Tenno\ue000', PlayerLevel: 14, Missions: [{ Tag: 'SolNode1' }, { Tag: 'SolNode2' }],
    LoadOutInventory: { XPInfo: [{ ItemType: '/Lotus/A', XP: 900000 }, { ItemType: '/Lotus/A', XP: 5 }, { ItemType: '/Lotus/B', XP: 0 }, { XP: 3 }] } }] };
  const p = readProfile(JSON.stringify(prof));
  assert.deepEqual(p, { name: 'Tenno', mr: 14, xp: { '/Lotus/A': 900000 }, missions: 2, more: { nodes: { done: 2, steel: 0, tags: p.more.nodes.tags, steelTags: [] } } });
  assert.equal(p.more.nodes.tags.length, 2);
  const moved = readProfile({ Results: [{ Stats: { Deep: { XPInfo: [{ ItemType: '/Lotus/C', XP: 10 }] } } }] });
  assert.deepEqual(moved, { name: null, mr: null, xp: { '/Lotus/C': 10 }, missions: null, more: {} });
});

test('si no es un perfil, lo dice', () => {
  for (const x of ['', '<html>error</html>', '{"Results":[]}', '{}', 'null']) assert.throws(() => readProfile(x), /noprofile/, x);
});

test('espera 12 horas tras un pedido, una tras un error', () => {
  assert.equal(waitLeft(null, 0), 0);
  assert.equal(waitLeft({ tried: 1000, ok: true }, 1000), WAIT);
  assert.equal(waitLeft({ tried: 1000, ok: false }, 1000 + WAIT_FAIL), 0);
  assert.equal(waitLeft({ tried: 1000, ok: true }, 1000 + WAIT + 5), 0);
  assert.equal(waitLeft({ tried: 1000, ok: 'wait' }, 1000 + WAIT_FAIL), WAIT - WAIT_FAIL);
});

test('el rango de cada cosa sale de su experiencia', async () => {
  const { itemRank } = await import('../app/js/mastery.js');
  const frame = { c: 'warframes', t: 'Warframe', n: 'Excalibur' }, gun = { c: 'primary', t: 'Rifle', n: 'Braton' }, kuva = { c: 'primary', t: 'Rifle', n: 'Kuva Karak' };
  assert.equal(itemRank(frame, 900000), 30);
  assert.equal(itemRank(frame, 899999), 29);
  assert.equal(itemRank(gun, 450000), 30);
  assert.equal(itemRank(gun, 9_000_000), 30);     // no pasa del máximo
  assert.equal(itemRank(kuva, 800000), 40);
  assert.equal(itemRank(gun, 500), 1);
  assert.equal(itemRank(gun, 0), 0);
  assert.equal(itemRank({ c: 'archwing', t: 'Arch-Gun', n: 'Imperator' }, 450000), 30);
});

test('dice qué subiste y qué dominaste desde la última vez', async () => {
  const { changes } = await import('../app/js/account-core.js');
  const rank = (u, x) => Math.min(30, Math.floor(Math.sqrt(x / 500))), max = () => 30;
  const c = changes({ a: 500, b: 450000, c: 2000 }, { a: 450000, b: 450000, c: 2100, d: 2000 }, rank, max);
  assert.deepEqual(c, { up: ['a', 'd'], done: ['a'] });
  assert.deepEqual(changes(null, { x: 0 }, rank, max), { up: [], done: [] });
});

test('lee lo demás del perfil: clan, sindicatos, intrínsecos, mapa y estadísticas', () => {
  const r = { GuildName: 'La Jauría\ue000', GuildTier: 3, Created: { $date: { $numberLong: '1400000000000' } },
    Affiliations: [{ Tag: 'SteelMeridianSyndicate', Standing: 132000, Title: 5 }, { Tag: 'CetusSyndicate', Standing: 900, Title: 2 }, { Standing: 1 }],
    PlayerSkills: { LPS_ENGINEERING: 7, LPS_GUNNERY: 10, LPS_DRIFT_COMBAT: 4, LPP_SPACE: 9000 },
    Missions: [{ Tag: 'SolNode1', Completes: 3 }, { Tag: 'SolNode1', Completes: 1, Tier: 1 }, { Tag: 'SolNode2', Completes: 0 }, { Tag: 'SolNode3' }] };
  const st = { TimePlayedSec: 7200.5, MissionsCompleted: 40, Income: 1e6, ReviveCount: 3, Deaths: 2,
    Enemies: [{ type: '/Lotus/A', kills: 10 }, { type: '/Lotus/B', kills: 5 }], Scans: [{ type: 'x', scans: 4 }],
    Weapons: [{ type: '/Lotus/Powersuits/Saryn/SarynPrime', equipTime: 5000 }, { type: '/Lotus/Powersuits/EntratiMech/ThanoTechSuit', equipTime: 9e9 },
      { type: '/Lotus/Weapons/Tenno/Rifle/Braton', kills: 300, headshots: 20 }, { type: '/Lotus/Weapons/Tenno/Melee/Nikana', kills: 900, equipTime: 1 }],
    Abilities: [{ type: '/Lotus/Powersuits/Saryn/SarynSporesAbility', used: 50 }] };
  const m = readMore(r, st);
  assert.deepEqual(m.clan, { name: 'La Jauría', tier: 3 });
  assert.equal(m.since, 1400000000000);
  assert.deepEqual(m.syn, [{ tag: 'SteelMeridianSyndicate', standing: 132000, title: 5 }, { tag: 'CetusSyndicate', standing: 900, title: 2 }]);
  assert.deepEqual(m.intr.railjack, { engineering: 7, gunnery: 10, piloting: 0, tactical: 0, command: 0 });
  assert.equal(m.intr.drifter.combat, 4);
  assert.deepEqual([m.nodes.done, m.nodes.steel, m.nodes.tags.length, m.nodes.steelTags.length], [2, 1, 2, 1]);
  assert.equal(m.stats.secs, 7200.5); assert.equal(m.stats.kills, 15); assert.equal(m.stats.scans, 4); assert.equal(m.stats.headshots, 20);
  assert.deepEqual(m.stats.suits, [{ u: '/Lotus/Powersuits/Saryn/SarynPrime', n: 5000 }]);   // el Necramech no es un warframe
  assert.deepEqual(m.stats.weapons.map(w => w.u), ['/Lotus/Weapons/Tenno/Melee/Nikana', '/Lotus/Weapons/Tenno/Rifle/Braton']);
  assert.deepEqual(m.stats.abilities, [{ u: '/Lotus/Powersuits/Saryn/SarynSporesAbility', n: 50 }]);
  assert.deepEqual(readMore({}, undefined), {});
  assert.deepEqual(readMore(null, null), {});
});

test('lo que subiste y no está en el Arsenal se agrupa por tipo', () => {
  assert.equal(kindOf('/Lotus/Powersuits/EntratiMech/ThanoTechSuit'), 'necramech');
  assert.equal(kindOf('/Lotus/Types/Vehicles/Hoverboard/HoverboardParts/PartComponents/HoverboardCorpusA/HoverboardCorpusADeck'), 'kdrive');
  assert.equal(kindOf('/Lotus/Weapons/Sentients/OperatorAmplifiers/Set1/Barrel/Barrel1'), 'amp');
  assert.equal(kindOf('/Lotus/Weapons/SolarisUnited/Primary/LotusModularPrimary'), 'kitgun');
  assert.equal(kindOf('/Lotus/Weapons/Ostron/Melee/ModularMelee01/Tip/TipOne'), 'zaw');
  assert.equal(kindOf('/Lotus/Types/Friendly/Pets/MoaPets/MoaPetPowerSuit'), 'moa');
  assert.equal(kindOf('/Lotus/Something/Else'), 'other');
  const g = outside({ '/Lotus/In': 1, '/Lotus/Powersuits/EntratiMech/ThanoTechSuit': 5, '/Lotus/Powersuits/EntratiMech/NechroTechSuit': 5 }, new Set(['/Lotus/In']));
  assert.deepEqual(g, { necramech: ['/Lotus/Powersuits/EntratiMech/ThanoTechSuit', '/Lotus/Powersuits/EntratiMech/NechroTechSuit'] });
  assert.equal(pathName('/Lotus/Powersuits/Saryn/SarynSporesAbility'), 'Saryn Spores');
  assert.equal(pathName('/Lotus/Types/Friendly/Pets/CatbrowPetPowerSuit'), 'Catbrow Pet');
});

test('findId lee la cookie «user-info» de warframe.com, aunque venga con %XX', () => {
  const id = '5a1b2c3d4e5f60718293a4b5';
  assert.equal(findId(`%7B%22user_id%22%3A%22${id}%22%2C%22name%22%3A%22Tenno%22%7D`), id);
  assert.equal(findId(`{"user_id":"${id.toUpperCase()}"}`), id);
  assert.equal(findId('%E0%A4%A'), null);
});
