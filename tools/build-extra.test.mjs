// Builds completas: Rivens, arcanos y campos nuevos en el núcleo; vistas de números, Riven, comparar y compartir; contraste.   node --test tools/build-extra.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../app/js/builds-core.js';
import { makeData, buildStats } from '../app/js/build-stats.js';
import { shareRefs, encodeBuild, readCode, compareBuilds } from '../app/js/build-share.js';
import * as x from '../app/js/build-extra.js';
import { compareHtml, shareHtml, pasteHtml, pastePreview, statRows } from '../app/js/build-compare.js';
import { THEMES, textColor } from '../app/js/themes.js';

const app = new URL('../app/', import.meta.url), read = f => fs.readFileSync(new URL(f, app), 'utf8'), json = f => JSON.parse(read(`data/${f}.json`));
const raw = Object.fromEntries(['catalog', 'stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'].map(f => [f, json(f)])), { catalog } = raw, D = makeData(raw), byU = core.indexMods(catalog.mods);
const item = n => catalog.items.find(i => i.n === n) || assert.fail('sin ' + n), u = n => catalog.mods.find(m => m.n === n)?.u || assert.fail('sin mod ' + n), arc = n => raw.arcanes.arcanes.find(a => a.n === n) || assert.fail('sin arcano ' + n);
const build = (n, put = {}, more = {}) => ({ id: 'a', name: n, u: item(n).u, boost: true, slots: core.freshSlots(item(n)).map((s, i) => ({ ...s, mod: put[i] ?? null, rank: null })), ...more });
const attrs = t => raw.rivens.types[t].attributes, BAD = /undefined|NaN|\[object/;
const RIV = { weapon: 'soma', pos: [{ k: 'critical_chance', v: 150 }, { k: 'multishot', v: 110 }], neg: { k: 'zoom', v: 40 }, rank: 8, pol: 'madurai', name: 'Mío' };

test('un Riven se pone, cuesta 10 a 18 y solo cabe uno, en una ranura normal', () => {
  const s = item('Soma'), b = core.withRiven(build('Soma'), 'r1', RIV), i = b.slots.findIndex(y => y.kind === 'mod' && !y.pol), one = core.place(b, s, i, 'riven:r1', byU); assert.ok(i > 0 && one.ok);
  const used = b => core.capacity(b, s, byU).used; assert.equal(used(one.b), 18); assert.equal(used(core.setRank(one.b, i, 0, byU).b), 10);
  const low = core.withRiven(b, 'r1', { ...RIV, rank: 3 }); assert.equal(used(core.place(low, s, i, 'riven:r1', byU).b), 13, 'cuenta el rango que le pusiste');
  assert.equal(used({ ...one.b, slots: one.b.slots.map((y, k) => (k === i ? { ...y, pol: 'madurai' } : y)) }), 9);
  assert.equal(core.canPlace(b, s, 0, 'riven:r1', byU).code, 'rivenSlot'); assert.equal(core.canPlace(core.withRiven(one.b, 'r2', RIV), s, i + 1, 'riven:r2', byU).code, 'rivenOne'); assert.ok(core.canPlace(core.withRiven(one.b, 'r2', RIV), s, i, 'riven:r2', byU).ok);
  assert.ok(!core.canPlace(core.withRiven(build('Rhino Prime'), 'r1', RIV), item('Rhino Prime'), 3, 'riven:r1', byU).ok); assert.equal(core.canPlace(build('Soma'), s, 1, 'riven:no', byU).code, 'unknown');
  assert.deepEqual(core.problems(one.b, s, byU), []); assert.equal(core.problems({ ...one.b, slots: one.b.slots.map((y, k) => (k === i + 1 ? { ...y, mod: 'riven:r1' } : y)) }, s, byU).length, 1);
  assert.ok(core.move(one.b, s, i, i + 1, byU).ok && core.suggestPols({ ...one.b, boost: false, level: 10 }, s, byU).ok);
  const plain = core.indexMods(catalog.mods); assert.equal(core.findMod(plain, 'riven:r1'), null, 'el índice del catálogo no se ensucia');
});
test('cada Riven es de su arma: vale para sus variantes y para ninguna otra', () => {
  const ix = core.indexMods(catalog.mods), w = raw.stats.weapons, fam = new Map(Object.entries(w).flatMap(([k, y]) => (y.rivenSlug ? [[k, y.rivenSlug]] : [])));
  fam.alias = new Map([...fam, ...raw.rivens.weapons.map(y => [y.slug, y.slug])]); fam.names = new Map(raw.rivens.weapons.map(y => [y.slug, y.n])); core.linkRivens(ix, fam);
  const can = (n, weapon) => core.canPlace(core.withRiven(build(n), 'r1', { ...RIV, weapon }), item(n), 1, 'riven:r1', ix);
  assert.ok(can('Soma', 'soma').ok && can('Soma Prime', 'soma').ok && can('Soma Prime', item('Soma').u).ok); assert.equal(can('Boltor', 'soma').code, 'rivenWeapon'); assert.match(can('Boltor', 'soma').why, /Soma/); assert.ok(can('Boltor', null).ok);
});
test('huecos de arcano: dos por Warframe, uno por arma, ninguno en Necramech', () => {
  const n = k => core.arcaneSlots(item(k)).length; assert.deepEqual(['Rhino Prime', 'Soma', 'Lex', 'Skana', 'Voidrig'].map(n), [2, 1, 1, 1, 0]);
  const fits = (a, k) => core.arcaneFits(arc(a), item(k), 0); assert.ok(fits('Arcane Energize', 'Rhino Prime') && fits('Primary Merciless', 'Soma') && fits('Longbow Sharpshot', 'Paris') && fits('Shotgun Vendetta', 'Hek') && fits('Secondary Merciless', 'Lex') && fits('Melee Influence', 'Skana'));
  assert.ok(!fits('Longbow Sharpshot', 'Soma') && !fits('Shotgun Vendetta', 'Paris') && !fits('Arcane Energize', 'Soma') && !fits('Melee Influence', 'Lex'));
  for (const i of catalog.items.filter(i => ['warframes', 'primary', 'secondary', 'melee'].includes(i.c))) for (const [k, t] of core.arcaneSlots(i).entries()) assert.ok(raw.arcanes.arcanes.some(a => core.arcaneFits(a, i, k)), `${i.n}: ${t}`);
});
test('campos nuevos: lo bueno pasa igual y lo que no sirve se quita sin tumbar nada', () => {
  const s = item('Rhino Prime'), ok = build('Rhino Prime', {}, { arcanes: [{ u: arc('Arcane Energize').u, rank: 3 }, null], shards: [{ id: 'crimson', tau: true, opt: 'strength' }], helminth: { ability: 'Roar', slot: 1 }, cond: { a: true, combo: 3 }, frame: 'x1', rivens: { r1: RIV } });
  assert.deepEqual(core.normalizeBuild(ok, s, byU), ok); assert.equal(core.normalizeBuild(ok, s, byU), ok, 'si no cambia nada, es la misma');
  const bad = core.normalizeBuild({ ...ok, arcanes: [1, { u: 5 }, { u: 'x', rank: 99 }, null, null, null], shards: 'no', helminth: [], cond: { a: {}, b: NaN, c: 2 }, frame: 7, rivens: { '"><img>': RIV, r2: 'x', r3: { pos: [{ k: 'a', v: 'b' }, { k: 'zoom', v: 1 }], pol: '<b>', rank: 80 } } }, s, byU);
  assert.deepEqual([bad.arcanes, bad.shards, bad.helminth, bad.cond, bad.frame], [[null, null, { u: 'x', rank: null }, null], undefined, undefined, { c: 2 }, undefined]); assert.deepEqual(Object.keys(bad.rivens), ['r3']); assert.deepEqual(bad.rivens.r3, { weapon: null, pos: [{ k: 'zoom', v: 1 }], neg: null, rank: 8, pol: null, name: '' });
  for (const junk of [null, 7, 'x', [], [[]], { a: 1 }]) assert.doesNotThrow(() => core.normalizeBuild({ ...ok, arcanes: junk, shards: junk, helminth: junk, cond: junk, rivens: junk, frame: junk }, s, byU));
  const old = build('Soma', { 1: u('Serration') }); assert.deepEqual(core.normalizeBuild(old, item('Soma'), byU), old, 'una build de la 1.5 no cambia');
  for (const k of ['__proto__', 'constructor', 'toString', 'a b', '']) assert.ok(!core.okId(k), k);
});
test('el Riven que escribes se revisa y se guarda a rango 8', () => {
  const at = attrs('rifle'), d = (pos, more = {}) => ({ name: ' Mi Riven ', pol: 'madurai', rank: 8, pos: [...pos, ...Array(3)].slice(0, 3).map(p => p || { k: '', v: '' }), neg: { k: '', v: '' }, ...more }), whys = q => x.checkRiven(q, at, 'soma').errs.map(e => [e.at, e.why]);
  const good = x.checkRiven(d([{ k: 'critical_chance', v: '+150,5 %' }, { k: 'multishot', v: '110' }], { neg: { k: 'zoom', v: '-40' } }), at, 'soma'); assert.ok(good.ok); assert.deepEqual(good.riven, { weapon: 'soma', pos: [{ k: 'critical_chance', v: 150.5 }, { k: 'multishot', v: 110 }], neg: { k: 'zoom', v: 40 }, rank: 8, pol: 'madurai', name: 'Mi Riven' });
  const low = x.checkRiven(d([{ k: 'critical_chance', v: '50' }, { k: 'multishot', v: '30' }], { rank: 2 }), at, 'soma'); assert.equal(low.riven.pos[0].v, 150, 'a rango 2 se ve un tercio'); assert.equal(x.rivenDraft(low.riven, at).pos[0].v, '50', 'al volver a abrirlo sale lo que escribiste');
  assert.equal(whys(d([])).length, 1); assert.equal(whys(d([{ k: 'critical_chance', v: '1' }])).length, 1); assert.equal(whys(d([{ k: 'critical_chance', v: 'abc' }, { k: 'multishot', v: '1' }])).length, 1); assert.equal(whys(d([{ k: 'critical_chance', v: '99999' }, { k: 'multishot', v: '1' }])).length, 1);
  assert.equal(whys(d([{ k: 'multishot', v: '1' }, { k: 'multishot', v: '2' }]))[0][0], 1); assert.ok(whys(d([{ k: 'multishot', v: '9' }, { k: 'critical_chance', v: '9' }], { pol: 'umbra' })).some(e => e[0] === 'pol'));
  for (const [t, { attributes }] of Object.entries(raw.rivens.types)) for (const a of attributes) { const l = x.attrLabel(a, t, D); assert.ok(l && !BAD.test(l), a.name); }
});
test('daño a facción: 1.45 y 45 son lo mismo', () => {
  const at = attrs('rifle'), k = at.find(a => a.unit === 'multiply' && a.canBeBuff).slug, l = v => x.rivenLines({ pos: [{ k, v }], neg: null }, 'rifle', at, D)[0].text; assert.equal(l(1.45), l(45)); assert.match(l(1.45), /1\.45×/);
});

test('las vistas no enseñan datos rotos, en todas las Warframes y armas', () => {
  const o = { mode: 0, open: new Set(['s:health', 's:critChance']), frames: [], textOf: y => y.text }; let n = 0;
  for (const i of catalog.items.filter(i => ['warframes', 'primary', 'secondary', 'melee'].includes(i.c))) { const r = buildStats(build(i.n, {}, { u: i.u }), i, D), h = x.statsHtml(r, { ...o, mode: r.main }) + x.stripHtml(r); assert.ok(!BAD.test(h), i.n); if (r.ok) { n++; assert.ok(h.includes('st-row')); } }
  assert.ok(n > 500, String(n));
});
test('diferencias: qué sube, qué baja y si conviene', () => {
  const s = item('Rhino Prime'), r = b => buildStats(b, s, D), a = r(build('Rhino Prime')), b = r(build('Rhino Prime', { 2: u('Transient Fortitude') })), l = Object.fromEntries(x.diffs(a, b).map(y => [y.k, y]));
  assert.ok(l['s:strength'].better && l['s:strength'].d > .5 && !l['s:duration'].better); assert.deepEqual(x.diffs(a, a), []);
  assert.match(x.deltaHtml(l['s:strength']), /<svg.*mejora.*\+55/s); assert.match(x.deltaHtml(l['s:duration']), /empeora.*−27/s);
  const g = item('Soma'), t = b => buildStats(b, g, D), fast = x.diffs(t(build('Soma')), t(build('Soma', { 1: u('Fast Hands') }))).find(y => y.k === 's:reload'); assert.ok(fast.d < 0 && fast.better, 'recargar en menos tiempo es mejor');
});
test('cristales: seis siluetas distintas y Tauforged con su marca', () => {
  assert.deepEqual([...x.SHARD_IDS].sort(), Object.keys(raw.shards.colors).sort()); const shape = id => /class="in" d="([^"]+)"/.exec(x.crystal(id))[1]; assert.equal(new Set(x.SHARD_IDS.map(shape)).size, 6);
  assert.ok(!x.crystal('crimson').includes('class="tau"') && x.crystal('crimson', { tau: true }).includes('class="tau"')); assert.ok(x.crystal('no').includes('void') && x.crystal(undefined).includes('void'));
  assert.equal(x.shardFx({ id: 'crimson', opt: 'constructor' }, D.shards), null); assert.match(x.shardText({ id: 'crimson', tau: true, opt: 'strength' }, D.shards), /carmesí Tauforged: Fuerza de habilidad \+15/);
});
test('lo ajeno se escapa en todas las vistas', () => {
  const evil = '"><img src=x onerror=alert(1)>', r = { ...RIV, name: evil }, b = core.withRiven(build('Soma', { 1: 'riven:r1' }, { name: evil }), 'r1', r), refs = shareRefs({ ...raw, shards: raw.shards.colors, helminth: raw.helminth.abilities.map(a => a.n) });
  const at = attrs('rifle'), res = buildStats(b, item('Soma'), D), all = [
    x.statsHtml(res, { mode: res.main, open: new Set(x.numbers(res).map(y => y.k)), frames: [{ id: evil, name: evil }], frame: evil, faction: evil, textOf: () => evil }), x.rivenTile(evil, false), x.helminthTile({ ability: evil, slot: 0 }, 1, evil, false),
    x.rivenForm({ draft: { ...x.rivenDraft(r, at), pos: [{ k: evil, v: evil }, { k: '', v: '' }, { k: '', v: '' }] }, attrs: at, type: 'rifle', D, weaponName: evil, mine: [{ id: evil, name: evil }], errs: [{ at: 0, why: evil }] }), x.rivenPreview(evil, null, 8, [{ label: evil, text: evil, good: true }]),
    x.arcaneTiles([{ a: { n: evil, img: evil, max: 5, rarity: evil }, rank: 1, u: evil }], 0), x.arcaneCards([{ a: { u: evil, n: evil, img: evil, max: 1, r: [evil], rarity: evil }, used: -1 }], 0), x.helminthCards([{ a: { n: evil, w: evil, energy: 1, vals: [] }, img: evil, no: evil }], null), x.shardTiles([{ id: evil, tau: true, opt: evil }], D.shards, 0), x.bigInfo({ rar: evil, img: evil, ico: 'arcanes', name: evil, text: evil }),
    compareHtml({ a: evil, b: evil, listA: [{ id: evil, name: evil }], listB: [], colors: D.shards, r: compareBuilds(b, build('Soma', {}, { helminth: { ability: evil, slot: 0 }, shards: [{ id: evil, tau: true, opt: null }] }), refs, { statsA: statRows(res), statsB: statRows(res) }) }), shareHtml({ e: { ok: true, code: evil, notices: [{ why: evil }] }, text: '</textarea>' + evil, named: true, name: evil }), pasteHtml('</textarea>' + evil),
    pastePreview({ ok: true, b, item: { ...item('Soma'), n: evil }, notices: [{ why: evil }] }, { find: y => core.findMod(core.modsOf(b, byU), y), arcane: () => null, colors: D.shards, cap: { used: 1, total: 2 }, forma: 0 })];
  all.forEach((h, i) => { assert.ok(!/<img src=x/.test(h), `vista ${i}`); assert.ok(!/\son\w+=(?!alert)/.test(h.replace(/&quot;&gt;&lt;img src=x onerror=alert\(1\)&gt;/g, '')), `vista ${i}`); assert.ok(!BAD.test(h), `vista ${i}: ${BAD.exec(h)?.[0]} ${h.slice(Math.max(0, h.search(BAD) - 60), h.search(BAD) + 20)}`); });
});
test('una build con todo va y vuelve en un código, y comparar dice qué cambió', () => {
  const refs = shareRefs({ ...raw, shards: raw.shards.colors, helminth: raw.helminth.abilities.map(a => a.n) }), full = build('Rhino Prime', { 2: u('Intensify') }, { arcanes: [{ u: arc('Molt Augmented').u, rank: null }], shards: [{ id: 'crimson', tau: true, opt: 'strength' }], helminth: { ability: 'Gloom', slot: 0 }, frame: 'secreto' });
  const e = encodeBuild(full, refs), back = readCode(e.code, refs); assert.ok(e.ok && back.ok && !back.notices.length); assert.deepEqual([back.b.arcanes, back.b.shards, back.b.helminth, back.b.frame], [full.arcanes, full.shards, full.helminth, undefined], 'el id de tu otra build no viaja');
  const plain = build('Rhino Prime'), rows = b => statRows(buildStats(b, item('Rhino Prime'), D)), h = compareHtml({ a: '@', b: 'a', listA: [], listB: [], colors: D.shards, back: true, r: compareBuilds(plain, full, refs, { statsA: rows(plain), statsB: rows(full) }) });
  for (const w of ['Fuerza de habilidad', 'Se agrega', 'Intensify', 'Molt Augmented', 'Gloom', 'carmesí']) assert.ok(h.includes(w), w);
});

const plainOf = h => h.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const seen = (b, n, more = {}) => { const r = buildStats(b, item(n), D); return plainOf(x.statsHtml(r, { mode: r.main, open: new Set(), frames: [], textOf: y => y.text, ...more })); };
test('«por cada una» va junto a lo que se acumula y no al final', () => {
  const h = seen(build('Braton', { 1: u('Galvanized Scope') }), 'Braton'); assert.match(h, /Al apuntar y dar en un punto débil · 12 s \+120 % Probabilidad crítica (?!por cada una)/); assert.match(h, /Al apuntar y eliminar en un punto débil · 12 s \+40 % Probabilidad crítica por cada una/);
});
test('lo que va a tus armas se suma, no se queda con el último', () => {
  const s = tau => ({ id: 'crimson', tau, opt: 'secondaryCrit' }), h = seen(build('Rhino', {}, { shards: [s(false), s(false), s(true)] }), 'Rhino'); assert.match(h, /×3 \+87\.5 %/);
});
test('habilidades: escudo, espera y lo que falta se dicen', () => {
  const go = (n, hel) => seen(build(n, {}, hel ? { helminth: { ability: hel, slot: 0 } } : {}), n); assert.match(go('Hildryn'), /Pillage Cuesta escudo 150/); assert.match(go('Lavos', 'Gloom'), /Gloom Helminth Sin energía, espera 10 s/); assert.match(go('Rhino', 'Pillage'), /Pillage Helminth Energía 50/);
  assert.match(go('Excalibur', 'Thermal Sunder'), /Faltan valores:/); assert.match(plainOf(x.priceHtml(raw.helminth.abilities.find(a => a.n === 'Pillage'), 'Rhino')), /50 de energía/);
  const t = x.helminthTile({ ability: 'Gloom', slot: null }, 0, '', false); assert.ok(t.includes('Falta elegir qué sustituye') && !t.includes('Helminth 1'));
});
test('una estimación se dice también en la tira, al comparar y en el texto', () => {
  const r = buildStats(build('Skana'), item('Skana'), D); assert.deepEqual(x.keyNumbers(r).filter(y => y.est).map(y => y.k), ['m:sustained', 'm:avg']); assert.match(x.stripHtml(r), /≈.*estimación/s);
  const refs = shareRefs(raw), a = build('Skana'), b = build('Skana', { 1: u('Pressure Point') }), rows = q => statRows(buildStats(q, item('Skana'), D)); assert.match(compareHtml({ a: 'a', b: 'b', listA: [], listB: [], colors: D.shards, r: compareBuilds(a, b, refs, { statsA: rows(a), statsB: rows(b) }) }), /Daño por segundo<\/span> <em>estimación/);
});
test('comparar dice cuándo la diferencia viene del combo, las condiciones o la Warframe', () => {
  const refs = shareRefs(raw), a = build('Skana', { 1: u('Pressure Point') }), b = { ...a, cond: { combo: 12, statuses: 5, faction: 'grineer' } }, R = q => buildStats(q, item('Skana'), D), ctx = (q, frame = '') => x.contextOf(R(q), { faction: q.cond?.faction, frame });
  const h = plainOf(compareHtml({ a: 'a', b: 'b', listA: [], listB: [], colors: D.shards, ctxA: ctx(a), ctxB: ctx(b, 'Mi Rhino'), r: compareBuilds(a, b, refs, { statsA: statRows(R(a)), statsB: statRows(R(b)) }) }));
  for (const w of [/Con qué se calculó/, /Combo Cambia 1× 12×/, /Estados en el enemigo Cambia 0 5/, /Facción Cambia Sin facción Grineer/, /Con tu Warframe Cambia Ninguna Mi Rhino/]) assert.match(h, w);
  assert.ok(!plainOf(compareHtml({ a: 'a', b: 'b', listA: [], listB: [], colors: D.shards, ctxA: ctx(a), ctxB: ctx(a), r: compareBuilds(a, a, refs) })).includes('Con qué se calculó'));
  // cada modo de ataque con sus números
  const t = buildStats(build('Torid'), item('Torid'), D), other = t.modes.findIndex((m, i) => i !== t.main), v = m => statRows(t, m).find(y => y.k === 'm:avg').v; assert.ok(other >= 0 && v(other) !== v(t.main)); assert.equal(x.contextOf(t, { mode: other })[0].value, t.modes[other].label); assert.ok(statRows(t, other).some(y => y.k.startsWith('t:0:')));
});
test('conviene o no conviene se ve sin depender del color', () => {
  const pic = h => /<path d="([^"]+)"/.exec(h)[1], good = x.changeHtml(true, true, '+1'), bad = x.changeHtml(false, true, '+1'), down = x.changeHtml(true, false, '−1'); assert.notEqual(pic(good), pic(bad)); assert.equal(pic(good), pic(down)); assert.notEqual(good, down);
});
test('Riven: un signo al revés no se guarda como bueno', () => {
  const at = attrs('rifle'), go = (v, k = 'critical_chance', neg = { k: '', v: '' }) => x.checkRiven({ name: '', pol: 'madurai', rank: 8, pos: [{ k, v }, { k: 'multishot', v: '90' }, { k: '', v: '' }], neg }, at, 'soma'), r = at.find(a => a.lowerIsBetter && a.canBeBuff && a.canBeCurse).slug;
  for (const v of ['-50', '−50']) assert.match(go(v).errs[0].why, /último renglón/); assert.ok(go('50').ok && go('+50').ok);
  assert.ok(go('-50', r).ok, 'menos retroceso es bueno'); assert.ok(!go('+50', r).ok); assert.match(go('50', 'critical_chance', { k: 'zoom', v: '+40' }).errs[0].why, /renglones de arriba/); assert.ok(go('50', 'critical_chance', { k: r, v: '+40' }).ok);
});
test('rango automático: un Riven no pasa del rango que le escribiste', () => {
  const b = core.withRiven(build('Soma', { 1: 'riven:r1', 2: u('Serration') }), 'r1', { ...RIV, rank: 3 }), at = q => core.rankAt(q.slots[1], core.findMod(core.modsOf(q, byU), 'riven:r1'));
  assert.equal(at(b), 3); assert.equal(at(core.autoRanks(b, item('Soma'), byU).b), 3); const up = core.setRank(b, 1, 6, byU).b, m = core.findMod(core.modsOf(up, byU), 'riven:r1'); assert.equal(at(up), 6); assert.equal(at(core.autoRanks(up, item('Soma'), byU).b), 6, 'si tú lo subiste, se respeta');
  assert.equal(core.topRank(up.slots[1], m), 6); assert.equal(core.topRank(b.slots[1], m), null);
});

/* ---------- color ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), lum = h => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [p, q] = [lum(a), lum(b)].sort((m, n) => n - m); return (p + .05) / (q + .05); };
const isGreen = h => { const [r, g, b] = rgb(h).map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b), A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s, d = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360; return Math.hypot(A, B) >= .03 && d >= 100 && d <= 175; };
test('fragmentos sin verdes y a la vista en los 8 temas; subir y bajar se leen', () => {
  const css = read('css/builds.css'), of = root => Object.fromEntries([...css.matchAll(new RegExp(`^${root} \\{([^}]*--sh-[^}]*)\\}`, 'gm'))].flatMap(m => [...m[1].matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map(y => [y[1], y[2]]))), dark = of(':root'), light = of(':root\\.light');
  for (const t of [dark, light]) for (const id of x.SHARD_IDS) assert.ok(t['sh-' + id] && !isGreen(t['sh-' + id]), id);
  assert.equal(THEMES.length, 8); let low = 99;
  for (const t of THEMES) for (const id of x.SHARD_IDS) for (const k of ['surface', 'surface2']) { const c = ratio((t.light ? light : dark)['sh-' + id], t[k]); low = Math.min(low, c); assert.ok(c >= 3, `${t.id} ${id} ${k}: ${c.toFixed(2)}`); }
  for (const t of THEMES) for (const k of ['surface', 'surface2']) { assert.ok(ratio(t.light ? '#a81f38' : '#ff8a98', t[k]) >= 4.5, `${t.id} baja`); assert.ok(ratio(textColor(t.accent2, t), t[k]) >= 4.5, `${t.id} sube`); assert.ok(!isGreen(textColor(t.accent2, t)), t.id); }
  console.log('fragmento con menos contraste: ' + low.toFixed(2) + ':1');
});
test('los tamaños respetan lo acordado', () => {
  const css = read('css/builds.css'); assert.match(css, /@media \(max-width: 1180px\)/); assert.match(read('js/build-more.js'), /\(max-width: 1180px\)/, 'el corte del panel es el mismo en CSS y en JS');
  assert.match(css, /\.gs \{[^}]*min-width: 24px; min-height: 28px/); assert.ok(!/!important/.test(css.replace(/cursor: grabbing !important/, '')));
});
