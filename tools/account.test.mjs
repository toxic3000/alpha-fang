import test from 'node:test';
import assert from 'node:assert/strict';
import { findId, readProfile, waitLeft, WAIT, WAIT_FAIL } from '../app/js/account-core.js';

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
  assert.deepEqual(p, { name: 'Tenno', mr: 14, xp: { '/Lotus/A': 900000 }, missions: 2 });
  const moved = readProfile({ Results: [{ Stats: { Deep: { XPInfo: [{ ItemType: '/Lotus/C', XP: 10 }] } } }] });
  assert.deepEqual(moved, { name: null, mr: null, xp: { '/Lotus/C': 10 }, missions: null });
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
