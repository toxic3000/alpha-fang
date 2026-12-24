// Códigos para compartir builds y comparación. Las builds se generan del catálogo con una semilla fija: siempre son las mismas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as c from '../app/js/builds-core.js';
import * as s from '../app/js/build-share.js';

const json = f => JSON.parse(readFileSync(new URL(`../app/data/${f}.json`, import.meta.url), 'utf8'));
const catalog = json('catalog'), arcanes = json('arcanes'), rivens = json('rivens'), abilities = json('abilities');
const refs = s.shareRefs({ catalog, arcanes, rivens, abilities }), { byU } = refs;
const item = n => catalog.items.find(i => i.n === n) || assert.fail('sin objeto ' + n);
const mod = n => catalog.mods.find(m => m.n === n) || assert.fail('sin mod ' + n);
const empty = (it, extra = {}) => ({ id: 'mio-123', name: 'Mi build', u: it.u, boost: true, slots: c.freshSlots(it).map(x => ({ ...x, mod: null, rank: null })), at: 1766500000000, ...extra });
const put = (b, names) => names.reduce((x, n) => { const m = mod(n), kind = m.cn === 'AURA' ? 'aura' : m.ty === 'Stance Mod' ? 'stance' : 'mod', r = c.place(x, refs.items.get(x.u), x.slots.findIndex(q => q.kind === kind && !q.mod), m.u, byU); assert.ok(r.ok, n + ': ' + r.why); return r.b; }, b);

let seed = 20261224;
const rnd = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const int = n => Math.floor(rnd() * n), any = l => l[int(l.length)], coin = (p = 0.5) => rnd() < p;
const POOL = new Map();
const pool = (it, kind) => { const k = it.u + kind; if (!POOL.has(k)) POOL.set(k, catalog.mods.filter(m => c.fits(m, it, kind))); return POOL.get(k); };

function riven(it) {
  const w = rivens.weapons.find(x => x.u === it.u) || any(rivens.weapons), seen = new Set(), list = rivens.types[w.type].attributes;
  const stat = curse => { let a; do a = any(list); while (seen.has(a.name) || !(curse ? a.canBeCurse : a.canBeBuff)); seen.add(a.name); return { k: coin() ? a.tag : a.slug, v: +((curse ? -1 : 1) * a.base * 90 * (0.9 + rnd() * 0.2) * (a.unit === 'percent' && coin() ? 100 : 1)).toFixed(int(7)) || 0 }; };
  return { weapon: coin() ? w.u : w.slug, pos: Array.from({ length: 2 + int(2) }, () => stat(false)), neg: coin() ? stat(true) : null, rank: int(9), pol: any(['madurai', 'vazarin', 'naramon']), name: any(['', 'Visi-critacan', 'Mi Riven ñandú', 'A & B "x"']) };
}
/** Una build al azar pero legal, con todos los campos nuevos. */
function random(it) {
  let b = empty(it, { boost: coin(0.8), name: any(['Crítico', 'Viral + corte', '¿Sirve? 100 %', '日本語', it.n]) });
  if (coin(0.3)) b.level = int(c.maxLevel(it));
  b.slots.forEach((x, i) => {
    if (coin(0.4)) b = c.setPol(b, it, i, any(c.polsFor(it, x.kind))).b;
    const l = pool(it, x.kind);
    if (l.length && coin(0.8)) { const m = any(l), r = c.place(b, it, i, m.u, byU, coin() ? null : int(m.r + 1)); if (r.ok) b = r.b; }
  });
  if (['primary', 'secondary', 'melee'].includes(it.c) && coin()) {
    const i = b.slots.findIndex(x => x.kind === 'mod'), r = riven(it);
    b.rivens = { r1: r }; b.slots[i] = { ...b.slots[i], mod: 'riven:r1', rank: coin() ? null : int(9) };
  }
  if (coin() && c.arcaneSlots(it).length) {   // los que van en cada hueco, sin repetir
    const used = new Set(); b.arcanes = c.arcaneSlots(it).map((_, k) => { if (k && coin()) return null; const a = any(arcanes.arcanes.filter(a => c.arcaneFits(a, it, k) && !used.has(a.u))); used.add(a.u); return { u: a.u, rank: coin() ? null : int(a.max + 1) }; });
  }
  if (it.c === 'warframes' && it.t !== 'Necramech') {
    if (coin()) { b.shards = Array.from({ length: 5 }, () => (coin(0.7) ? { id: any(['crimson', 'azure', 'amber']), tau: coin(), opt: coin() ? int(5) : any(['str', 'dur']) } : null)); if (!b.shards.some(Boolean)) delete b.shards; }
    if (coin()) { const own = (abilities.frames[it.u]?.abilities || []).map(a => a.n); let n; do n = any(Object.values(abilities.frames)).abilities[0]?.n || 'Roar'; while (own.includes(n)); b.helminth = { ability: n, slot: int(4) }; }
  }
  if (coin()) b.cond = { [any(catalog.mods).u]: true, aim: coin(), 'stacks:x': int(20) + 1, frac: 0.25 };
  return b;
}
const bare = ({ id, at, fuera, ...b }) => b;
const make = b => { const r = s.encodeBuild(b, refs); assert.ok(r.ok, r.why); return r; };
const open = code => { const r = s.readCode(code, refs); assert.ok(r.ok, r.why); return r; };

test('las huellas no chocan con los datos de hoy', () => {
  for (const [k, t] of Object.entries(refs.h)) assert.equal([...t.values()].filter(v => v === null).length, 0, k);
  assert.equal(refs.h.items.size, catalog.items.length); assert.equal(refs.h.mods.size, catalog.mods.length); assert.equal(refs.h.arcs.size, arcanes.arcanes.length);
});

test('ida y vuelta: cada objeto del catálogo con una build al azar', () => {
  let max = 0, withRiven = 0;
  for (const it of catalog.items) {
    const b = random(it), was = JSON.stringify(b), e = make(b), r = open(e.code);
    assert.equal(JSON.stringify(b), was);                    // no toca la que recibe
    assert.deepEqual(r.b, bare(b), it.n);
    assert.deepEqual(r.notices, [], it.n); assert.deepEqual(e.notices, []);
    assert.equal(s.encodeBuild(r.b, refs).code, e.code, it.n);   // el mismo código otra vez
    assert.match(e.code, /^AFB1-[A-Za-z0-9+-]+$/);
    max = Math.max(max, e.code.length); withRiven += !!b.rivens;
  }
  assert.ok(max <= s.LIMITS.code && withRiven > 100, `${max} ${withRiven}`);
});

test('no lleva nada personal: ni id, ni fecha, ni lo apartado, ni Rivens sin poner', () => {
  const b = { ...put(empty(item('Soma Prime')), ['Serration']), fuera: [{ kind: 'mod', pol: null, mod: null }], cuenta: 'Fulano', rivens: { privado: riven(item('Soma')) } };
  const code = make(b).code;
  assert.equal(make({ ...b, id: 'otro', at: 5, cuenta: 'Zutano', rivens: {}, fuera: undefined }).code, code);
  assert.deepEqual(Object.keys(open(code).b).sort(), ['boost', 'name', 'slots', 'u']);
  assert.equal(open(s.encodeBuild(b, refs, { name: '' }).code).b.name, 'Soma Prime');
  const w = item('Soma Prime'), i = 2, r = riven(item('Soma')), own = empty(w); own.rivens = { 'fulano-1766': r }; own.slots[i].mod = 'riven:fulano-1766';
  assert.deepEqual(Object.keys(open(make(own).code).b.rivens), ['r1']);   // el id del Riven tampoco viaja
});

test('se lee dentro de un mensaje, entre comillas de código o partido en renglones', () => {
  const b = put(empty(item('Rhino Prime')), ['Steel Charge', 'Intensify', 'Stretch']), { code } = make(b), want = open(code).b;
  for (const t of [`  ${code}\n`, '```\n' + code + '\n```', `Mira mi Rhino: ${code} ¿qué opinas?`, `(${code})`, code.replace(/(.{20})/g, '$1\n'), s.shareText(b, refs, { code })]) assert.deepEqual(open(t).b, want, t);
});

test('códigos dañados: cada letra cambiada, cortada o repetida se detecta', () => {
  const { code } = make(random(item('Soma Prime'))), fail = t => { const r = s.readCode(t, refs); assert.equal(r.ok, false, t); assert.ok(r.why && !('b' in r)); return r.err; };
  for (let i = 5; i < code.length; i++) {
    assert.equal(fail(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)), 'broken');
    assert.equal(fail(code.slice(0, i)), 'broken');
    assert.equal(fail(code.slice(0, i) + code[i] + code.slice(i)), 'broken');
  }
  assert.equal(fail(code.replace('AFB1', 'AFB2')), 'newer'); assert.equal(fail(code.replace('AFB1', 'AFB0')), 'broken');
  for (const t of ['', 'hola', null, undefined, 7, {}, [code]]) assert.equal(fail(t), 'none');
  assert.equal(fail('AFB1-'), 'broken'); assert.equal(fail('x'.repeat(9000)), 'long'); assert.equal(fail('AFB1-' + 'A'.repeat(3000)), 'long');
});

/* Un código hecho a mano con la suma bien puesta: así se prueba la validación y no solo la suma. */
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-';
const bytesOf = code => { let bits = ''; for (const x of code.slice(5)) bits += ABC.indexOf(x).toString(2).padStart(6, '0'); return bits.match(/.{8}/g).map(x => parseInt(x, 2)); };
const forge = body => {
  let k = ~0; for (const x of [...Buffer.from('AFB1-'), ...body]) { k ^= x; for (let i = 0; i < 8; i++) k = k >>> 1 ^ (k & 1 ? 0xedb88320 : 0); }
  k = ~k >>> 0;
  const bits = [...body, k >>> 24, k >>> 16 & 255, k >>> 8 & 255, k & 255].map(x => x.toString(2).padStart(8, '0')).join('');
  return 'AFB1-' + bits.match(/.{1,6}/g).map(x => ABC[parseInt(x.padEnd(6, '0'), 2)]).join('');
};
const u32 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], id = t => u32(s.hash32(t)), txt = t => { const x = [...Buffer.from(t)]; return [x.length, ...x]; };
const bodyOf = b => bytesOf(make(b).code).slice(0, -4);

test('bytes al azar con la suma correcta: nunca truena ni deja pasar algo imposible', () => {
  let ok = 0, no = 0;
  const check = body => {
    const r = s.readCode(forge(body), refs);
    if (!r.ok) { no++; assert.ok(['invalid', 'range', 'item', 'long'].includes(r.err), r.err); return; }
    ok++;
    const { b, item: it } = r, raw = JSON.stringify(b);
    assert.equal(b.u, it.u); assert.ok(!/[<>]/.test(raw)); assert.equal(Object.getPrototypeOf(b), Object.prototype);
    assert.deepEqual(b.slots.map(x => x.kind), c.freshSlots(it).map(x => x.kind));
    for (const x of b.slots) {
      if (!x.mod) continue;
      const m = byU.get(x.mod), rv = x.mod.startsWith('riven:') && b.rivens[x.mod.slice(6)];
      assert.ok(m || rv); assert.ok(x.rank === null || (Number.isInteger(x.rank) && x.rank >= 0 && x.rank <= (rv ? 8 : m.r)));
    }
    for (const a of b.arcanes || []) assert.ok(!a || (refs.arcs.has(a.u) && (a.rank === null || a.rank <= refs.arcs.get(a.u).max)));
    for (const v of Object.values(b.rivens || {})) assert.ok(v.pos.length <= 3 && [...v.pos, ...(v.neg ? [v.neg] : [])].every(x => refs.attrs.has(x.k) && Math.abs(x.v) < 1000));
    assert.ok(b.level === undefined || (b.level >= 0 && b.level <= c.maxLevel(it)));
    assert.ok(s.encodeBuild(b, refs).ok);
  };
  for (let n = 0; n < 6000; n++) {
    const body = bodyOf0[n % bodyOf0.length].slice();
    for (let k = 1 + int(3); k--;) { const i = 4 + int(body.length - 4); if (coin(0.7)) body[i] = int(256); else if (coin()) body.splice(i, 1); else body.splice(i, 0, int(256)); }
    check(body);
  }
  for (let n = 0; n < 500; n++) check([...id(any(catalog.items).u), ...Array.from({ length: int(120) }, () => int(256))]);
  assert.ok(ok > 200 && no > 200, `${ok} ${no}`);
});
const bodyOf0 = Array.from({ length: 60 }, () => bodyOf(random(any(catalog.items.filter(i => ['warframes', 'primary', 'secondary', 'melee'].includes(i.c))))));

test('validación: HTML, prototipos, números y texto de más', () => {
  const soma = item('Soma Prime'), slots = [9, ...Array(8).fill(3 << 2), 2 << 2], head = f => [...id(soma.u), f, ...slots, 0], err = body => s.readCode(forge(body), refs).err;
  assert.ok(s.readCode(forge([...head(65), ...txt('Crítico')]), refs).ok);
  assert.equal(err([...head(65), ...txt('<img src=x>')]), 'invalid'); assert.equal(err([...head(65), ...txt('a\u202eb')]), 'invalid');
  assert.equal(err([...head(65), ...txt('x'.repeat(61))]), 'invalid'); assert.equal(err([...head(65), 2, 0xc3, 0x28]), 'invalid');
  assert.equal(err([...head(1), 0]), 'invalid'); assert.equal(err(head(65)), 'invalid'); assert.equal(err(head(129)), 'range');   // sobra, falta, bandera que no existe
  assert.equal(err([...id('/Lotus/NoExiste'), 0, 0, 0]), 'item');
  assert.equal(err([...id(soma.u), 2, 41, ...slots, 0]), 'range'); assert.equal(err([...id(soma.u), 0, 200]), 'range');
  assert.equal(err([...id(soma.u), 0, 1, 15 << 4 | 12, 0]), 'invalid');          // polaridad que no existe
  assert.equal(err([...id(soma.u), 0, 1, 14, ...id(mod('Serration').u), 99, 0]), 'range');
  assert.equal(err([...id(soma.u), 0, 1, 15, 3, 8, 0]), 'invalid');              // Riven que no viene en el código
  for (const k of ['__proto__', 'constructor', 'toString', 'a.__proto__.b', '<b>', 'a"b']) assert.equal(err([...head(32), 1, 3, ...txt(k), 4]), 'invalid', k);
  assert.equal(err([...head(32), 2, 3, ...txt('aim'), 4, 3, ...txt('aim'), 4]), 'invalid');
  assert.equal({}.polluted, undefined);
  // Riven: estadística repetida (también con su otro nombre), valor imposible, demasiadas
  const rv = (n, ...st) => [...id(soma.u), 0, 1, 15, 0, 255, 1, 1 << 4 | n, 8, ...id('soma'), ...st, 0], st = (k, ...v) => [...id(k), ...v];
  assert.ok(s.readCode(forge(rv(1, ...st('WeaponCritChanceMod', 0, 100))), refs).ok);
  assert.equal(err(rv(2, ...st('WeaponCritChanceMod', 0, 100), ...st('critical_chance', 0, 90))), 'invalid');
  assert.equal(err(rv(1, ...st('WeaponCritChanceMod', 0, 0xff, 0xff, 0x7f))), 'range'); assert.equal(err(rv(4)), 'range');
  // el frío no puede ser la parte mala; y una estadística desconocida no truena
  for (const [n, k] of [[8, 'WeaponFreezeDamageMod'], [1, 'NoExiste']]) { const r = s.readCode(forge(rv(n, ...st(k, 0, 50))), refs); assert.ok(r.ok, r.err); assert.equal(r.b.rivens, undefined); assert.equal(r.notices[0].code, 'riven'); }
});

test('lo que ya no existe se informa y lo demás se conserva', () => {
  const gun = arcanes.arcanes.find(a => c.arcaneFits(a, item('Soma Prime'), 0)).u, old = put(empty(item('Soma Prime'), { arcanes: [{ u: gun, rank: 2 }] }), ['Serration', 'Split Chamber']), { code } = make(old), gone = mod('Serration').u;
  const less = s.shareRefs({ catalog: { ...catalog, mods: catalog.mods.filter(m => m.u !== gone) }, arcanes: { arcanes: arcanes.arcanes.filter(a => a.u !== gun) }, rivens, abilities }), r = s.readCode(code, less);
  assert.ok(r.ok); assert.deepEqual(r.notices.map(n => [n.code, n.part, n.i]), [['mod', 'slot', 1], ['arcane', 'arcane', 0]]);
  assert.equal(r.notices[0].why, 'Ranura 1: ese mod no está en tu catálogo y se quedó fuera.');
  assert.equal(r.b.slots[1].mod, null); assert.equal(r.b.slots[2].mod, mod('Split Chamber').u); assert.deepEqual(r.b.arcanes, [null]);
  assert.equal(s.readCode(code, s.shareRefs({ catalog: { items: [], mods: [] } })).err, 'item');
  // una build tuya con un mod que ya no está también se comparte, y se dice
  const mine = structuredClone(old); mine.slots[3].mod = '/Lotus/Viejo'; mine.slots[3].rank = 77;
  assert.deepEqual(make(mine).notices.map(n => n.code), ['mod']);
  // un rango mayor al de tu catálogo se baja y se dice
  const low = s.shareRefs({ catalog: { ...catalog, mods: catalog.mods.map(m => (m.u === gone ? { ...m, r: 5 } : m)) }, arcanes, rivens }), nine = make(c.setRank(old, 1, 9, byU).b).code;
  assert.deepEqual(s.readCode(nine, low).notices.map(n => n.code), ['rank']); assert.equal(s.readCode(nine, low).b.slots[1].rank, null);
  // un mod donde no va se queda y se dice, como en el tablero
  const odd = structuredClone(old); odd.slots[4].mod = mod('Intensify').u;
  assert.equal(make(odd).notices[0].code, 'type');
});

test('fragmentos y Helminth se revisan contra la lista si se da', () => {
  const r2 = s.shareRefs({ catalog, arcanes, rivens, abilities, shards: [{ id: 'crimson', opts: ['a', 'b'] }], helminth: ['Roar'] }), ex = item('Excalibur');
  const go = x => s.readCode(s.encodeBuild(empty(ex, x), refs).code, r2);
  assert.deepEqual(go({ shards: [{ id: 'crimson', tau: true, opt: 1 }], helminth: { ability: 'Roar', slot: 2 } }).notices, []);
  const bad = go({ shards: [{ id: 'crimson', tau: false, opt: 2 }, { id: 'rosa', tau: false, opt: 0 }], helminth: { ability: 'Inventada', slot: 0 } });
  assert.deepEqual(bad.notices.map(n => n.code), ['shard', 'shard', 'helminth']); assert.deepEqual(bad.b.shards, [null, null]); assert.equal(bad.b.helminth, undefined);
});

test('un código no puede traer lo que el juego no deja poner', () => {
  const H = json('helminth'), r2 = s.shareRefs({ catalog, arcanes, rivens, abilities, helminth: H.abilities.map(a => ({ ...a, id: a.n })), alone: H.alone }), arc = n => arcanes.arcanes.find(a => a.n === n).u, codes = r => r.notices.map(n => n.code);
  // el código se arma con reglas viejas, como lo haría otra versión o alguien a mano
  const go = (n, x) => { const r = s.readCode(s.encodeBuild(empty(item(n), x), refs).code, r2); assert.ok(r.ok, r.why); return r; }, molt = { u: arc('Molt Augmented'), rank: null };
  const twice = go('Rhino', { arcanes: [molt, molt] }); assert.deepEqual([codes(twice), twice.b.arcanes], [['arcaneTwice'], [molt, null]]); assert.equal(twice.notices[0].why, 'Arcano 2: estaba repetido y se quedó fuera.');
  const gun = go('Soma', { arcanes: [molt], shards: [{ id: 'crimson', tau: false, opt: 0 }], helminth: { ability: 'Gloom', slot: 0 } }); assert.deepEqual(codes(gun), ['arcaneNo', 'shardNo', 'helminthNo']); assert.deepEqual([gun.b.arcanes, gun.b.shards, gun.b.helminth], [[null], undefined, undefined]);
  const hel = (n, ability, slot) => { const r = go(n, { helminth: { ability, slot } }); return [codes(r)[0] ?? '', r.b.helminth?.ability ?? null]; };
  assert.deepEqual(hel('Rhino', 'Roar', 0), ['helminthOwn', null]); assert.deepEqual(hel('Rhino Prime', 'Eclipse', 0), ['helminthOnly', null]); assert.deepEqual(hel('Rhino Prime', 'Eclipse', 2), ['', 'Eclipse']);
  assert.deepEqual(hel('Excalibur', 'Gloom', null), ['helminthSlot', null]); assert.deepEqual(hel('Excalibur', 'Gloom', 3), ['', 'Gloom']);
  for (const w of Object.values(s.SHARE_WHY)) assert.ok(s.SHARE_EN[w], w);
});

test('texto para Discord: supuestos, rango del Riven y capacidad', () => {
  const rv = { weapon: 'soma', pos: [{ k: 'critical_chance', v: 90 }, { k: 'multishot', v: 90 }], neg: null, rank: 8, pol: 'madurai', name: 'x' }, b = empty(item('Soma'), { rivens: { a: rv } }), at = []; b.slots[1] = { ...b.slots[1], mod: 'riven:a', rank: 2 };
  const go = (x, n = 1) => s.shareText(x, refs, { stats: Array.from({ length: n }, () => ({ label: 'Daño/s', value: '287' })), assume: [{ label: 'Combo', value: '12×' }, { label: 'Condiciones', value: 'A, @B' }], rivenText: (y, neg, rank) => { at.push(rank); return y.k; } });
  const t = go(b); assert.ok(at.length && at.every(r => r === 2), 'al rango de la ranura'); assert.match(t, /Capacidad 6\/60/); assert.match(t, /Números con · Combo: 12× · Condiciones: A, @\u200bB\n- Daño\/s: 287/);
  b.slots[1].rank = null; b.rivens.a.rank = 5; at.length = 0; go(b); assert.ok(at.every(r => r === 5)); assert.ok(!go(b, 0).includes('Números con'), 'sin números no hay supuestos');
});

test('tamaño y nombres', () => {
  const soma = item('Soma Prime'), cond = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['condicion larguisima numero ' + i, true]));
  assert.equal(s.encodeBuild(empty(soma, { cond }), refs).err, 'big'); assert.equal(s.encodeBuild({ u: 'nada' }, refs).err, 'item'); assert.equal(s.encodeBuild(null, refs).err, 'item');
  assert.equal(open(make(empty(soma, { name: '  <b>Hola</b>\n\u202e\u0000 mundo ' })).code).b.name, '‹b›Hola‹/b› mundo');
  assert.equal([...open(make(empty(soma, { name: 'ñ'.repeat(200) })).code).b.name].length, 60);
  const impossible = empty(soma, { rivens: { a: { weapon: 'soma', pos: [{ k: 'critical_chance', v: 1e6 }], neg: null, rank: 8, pol: 'madurai', name: '' } } }); impossible.slots[1].mod = 'riven:a';
  assert.equal(s.encodeBuild(impossible, refs).err, 'range');
});

test('texto para Discord', () => {
  const b = put(empty(item('Rhino Prime'), { name: '@everyone **ojo** http://x.com', arcanes: [{ u: arcanes.arcanes[0].u, rank: 3 }, null], helminth: { ability: 'Roar', slot: 0 }, shards: [{ id: 'crimson', tau: true, opt: 0 }] }), ['Steel Charge', 'Intensify']), { code } = make(b);
  const t = s.shareText(b, refs, { code, stats: [{ label: 'Salud', value: '740' }] });
  assert.ok(!t.includes('@everyone') && !t.includes('**ojo**') && !t.includes('http://')); assert.ok(t.includes('- Aura: Steel Charge 5/5') && t.includes('- Ranura 1: Intensify 5/5') && t.includes('- Salud: 740') && t.includes('Reactor'));
  assert.ok(t.includes(`Helminth: Roar en lugar de ${abilities.frames[b.u].abilities[0].n}`)); assert.ok(t.includes(code));
  assert.ok(s.shareText(b, refs, { t: x => s.SHARE_EN[x] || x }).includes('- Slot 1: Intensify'));
  const long = s.shareText(b, refs, { code, stats: Array.from({ length: 200 }, (_, i) => ({ label: 'Estadística ' + i, value: 'x'.repeat(40) })) });
  assert.ok(long.length <= 2000 && long.length > 1500 && long.includes(code));
  for (let n = 0; n < 300; n++) { const x = random(any(catalog.items)), e = make(x), out = s.shareText(x, refs, { code: e.code }); assert.ok(out.length <= 2000); assert.deepEqual(open(out).b, bare(x)); }
});

test('comparar: consigo misma no hay cambios; con otra, cada diferencia sale una vez', () => {
  for (let n = 0; n < 300; n++) {
    const it = any(catalog.items), a = random(it), b = random(it), same = s.compareBuilds(a, { ...structuredClone(a), id: 'z' }, refs), d = s.compareBuilds(a, b, refs);
    assert.equal(same.changes, 0, it.n); assert.equal(same.order, false); assert.ok(d.ok);
    const filled = x => x.slots.map((q, i) => i).sort((p, q) => p - q);
    assert.deepEqual(d.slots.map(x => x.ai).filter(x => x !== null).sort((p, q) => p - q), filled(a)); assert.deepEqual(d.slots.map(x => x.bi).filter(x => x !== null).sort((p, q) => p - q), filled(b));
  }
});

test('comparar: variantes, rangos, orden, arcanos, fragmentos y Rivens', () => {
  const soma = item('Soma Prime'), u = n => arcanes.arcanes[n].u;
  const a = put(empty(soma, { arcanes: [{ u: u(0), rank: null }] }), ['Serration', 'Split Chamber', 'Hellfire', 'Stormbringer']);
  let b = put(empty(item('Soma'), { arcanes: [{ u: u(0), rank: 1 }] }), ['Stormbringer', 'Hellfire', 'Galvanized Chamber', 'Serration', 'Vital Sense']);
  b = c.setRank(b, b.slots.findIndex(x => x.mod === mod('Serration').u), 4, byU).b;
  const r = s.compareBuilds(a, b, refs), row = n => r.slots.find(x => x.a?.m.n === n || x.b?.m.n === n);
  assert.equal(r.item.same, false); assert.deepEqual([row('Serration').diff, row('Serration').rank, row('Serration').moved], ['same', true, true]);
  assert.equal(row('Split Chamber').diff, 'variant'); assert.equal(row('Split Chamber').b.m.n, 'Galvanized Chamber'); assert.equal(row('Vital Sense').diff, 'onlyB');
  assert.equal(r.order, true); assert.deepEqual([r.arcanes[0].diff, r.arcanes[0].rank], ['same', true]);
  const rv = { weapon: 'soma', pos: [{ k: 'critical_chance', v: 100 }, { k: 'multishot', v: 80 }], neg: null, rank: 8, pol: 'madurai', name: 'x' }, R = (k, x) => { const q = empty(soma, { rivens: { [k]: x } }); q.slots[1].mod = 'riven:' + k; return q; };
  assert.equal(s.compareBuilds(R('a', rv), R('b', { ...rv, pos: [...rv.pos].reverse() }), refs).changes, 0);
  const other = s.compareBuilds(R('a', rv), R('b', { ...rv, pos: rv.pos.slice(0, 1) }), refs); assert.equal(other.slots.find(x => x.a).diff, 'variant'); assert.equal(other.cap.a.used, 9, 'con Riven también se sabe la capacidad');
  const W = x => empty(item('Rhino'), x), sh = (id, tau = false) => ({ id, tau, opt: 0 });
  const f = s.compareBuilds(W({ shards: [sh('a'), sh('b'), null], helminth: { ability: 'Roar', slot: 1 } }), W({ shards: [sh('b'), sh('a', true)] }), refs);
  assert.deepEqual(f.shards.map(x => [x.ai, x.bi, x.diff]), [[0, 1, 'changed'], [1, 0, 'same'], [2, null, 'empty']]); assert.equal(f.helminth.diff, 'onlyA'); assert.equal(f.changes, 2);
  assert.equal(s.compareBuilds(a, W(), refs).err, 'kinds'); assert.equal(s.compareBuilds(empty(item('Voidrig')), W(), refs).err, 'kinds'); assert.equal(s.compareBuilds(a, { u: 'x' }, refs).err, 'item');
});

test('comparar estadísticas: objeto o lista, recarga al revés y datos que faltan', () => {
  const a = empty(item('Soma')), st = (x, y, o) => s.compareBuilds(a, a, refs, { statsA: x, statsB: y, ...o }).stats;
  const [dmg, rel, solo] = st({ dano: { total: 100 }, reload: 2 }, { dano: { total: 150 }, reload: 3, extra: 1 });
  assert.deepEqual(dmg, { k: 'dano.total', label: 'dano.total', unit: '', a: 100, b: 150, d: 50, pct: 0.5, better: 'b' });
  assert.equal(rel.better, 'a'); assert.deepEqual([solo.a, solo.b, solo.d, solo.pct, solo.better], [null, 1, null, null, null]);
  const [x, y] = st([{ k: 'q', label: 'Q', v: 0, unit: '%' }, { k: 'z', v: 5 }], [{ k: 'q', label: 'Q', v: 3, unit: '%' }, { k: 'z', v: 4 }], { lower: ['z'] });
  assert.deepEqual([x.label, x.unit, x.d, x.pct, x.better], ['Q', '%', 3, null, 'b']); assert.equal(y.better, 'b'); assert.deepEqual(st(), []); assert.equal(st({ q: NaN }, { q: 1 })[0].d, null);
});

test('todo texto tiene su traducción', () => {
  for (const [k, t] of Object.entries(s.SHARE_WHY)) { assert.ok(s.SHARE_EN[t], k); assert.equal(t.includes('{1}'), s.SHARE_EN[t].includes('{1}'), k); }
});
