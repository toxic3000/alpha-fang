// Inventario: vista unificada, sobrantes, sets, recursos y vender o cambiar por ducados, con el catálogo real.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as inv from '../app/js/inventory-core.js';

const J = f => JSON.parse(fs.readFileSync(new URL('../app/data/' + f, import.meta.url), 'utf8'));
const cat = J('catalog.json'), coll = J('collection.json');
const item = n => cat.items.find(i => i.n === n), part = (n, p) => item(n).parts.find(x => x.n === p).u;
const ctx = (data = {}, prices = {}, more = {}) => ({ items: cat.items, relics: cat.relics, coll, data, quote: r => prices[r] || null, ...more });
const row = (c, u, all) => inv.inventory(c, { all }).find(r => r.u === u);
const mark = (n, ...ps) => Object.fromEntries(ps.map(p => [part(n, p), true]));
const T = Date.now();

test('ducados: todas las piezas prime del catálogo tienen los suyos y su nombre en Market', () => {
  const rows = inv.inventory(ctx(), { all: true }).filter(r => r.prime);
  assert.ok(rows.length > 550);
  assert.deepEqual(rows.filter(r => !r.duc || !r.ref).map(r => r.en), []);
  assert.deepEqual([...new Set(rows.map(r => r.duc))].sort((a, b) => a - b), [15, 25, 45, 65, 100]);
  const r = rows.find(x => x.u === part('Ash Prime', 'Chassis'));
  assert.deepEqual([r.ref, r.duc, r.q, r.en], ['ash_prime_chassis_blueprint', 15, 0, 'Ash Prime Chassis']);
});
test('la lista del sitio gana a la guardada', () => {
  const c = ctx({}, {}, { wfm: s => (s === 'ash_prime_chassis_blueprint' ? { d: 45 } : null) });
  assert.equal(row(c, part('Ash Prime', 'Chassis'), true).duc, 45);
});
test('sin nada guardado no hay filas ni errores', () => {
  assert.deepEqual(inv.inventory(ctx()), []);
  assert.deepEqual(inv.sets(ctx()), []);
  assert.deepEqual(inv.resources(ctx()), { list: [], weapons: [], goals: [], credits: 0, plan: [] });
  assert.deepEqual(inv.coverGoals({ ...ctx(), coll: null, data: undefined }), []);
});

test('sobrantes reales: se descuenta lo que piden las metas y cada unidad se cuenta una vez', () => {
  const u = part('Fang Prime', 'Blade'), spare = [{ slug: 'fang_prime_blade', n: 'Hoja', q: 2 }];   // el Fang Prime lleva 2
  let r = row(ctx({ stock: { [u]: 3 }, spare }), u);
  assert.deepEqual([r.q, r.free, r.need, r.unowned.length], [5, 5, 0, 1]);
  r = row(ctx({ stock: { [u]: 3 }, spare, items: { [item('Fang Prime').u]: { st: 'want', parts: {} } } }), u);
  assert.deepEqual([r.q, r.need, r.free, r.short, r.unowned.length], [5, 2, 3, 0, 0]);
  r = row(ctx({ stock: { [u]: 3 }, spare, items: { [item('Fang Prime').u]: { st: 'want', parts: mark('Fang Prime', 'Blade') } } }), u);
  assert.deepEqual([r.q, r.held, r.need, r.free], [7, 2, 0, 5]);
  r = row(ctx({ stock: { [u]: 1 }, items: { [item('Fang Prime').u]: { st: 'want', parts: {} } } }), u);
  assert.deepEqual([r.free, r.short], [0, 1]);
  // Ya construido: lo marcado se gastó.
  for (const st of ['owned', 'building']) assert.equal(row(ctx({ items: { [item('Fang Prime').u]: { st, parts: mark('Fang Prime', 'Blade') } } }), u), undefined);
  r = row(ctx({ items: { [item('Fang Prime').u]: { st: 'none', parts: mark('Fang Prime', 'Blade') } } }), u);
  assert.deepEqual([r.q, r.marked, r.free], [2, 2, 2]);
});
test('lo que no está en el catálogo no se pierde', () => {
  const l = inv.inventory(ctx({ stock: { '/Lotus/Nuevo/PiezaRara': 2 }, res: { '/Lotus/Nuevo/GemaRara': 9 }, spare: [{ slug: 'serration@10', n: 'Sierra · rango 10', q: 1 }, { slug: 'ash_prime_set', n: 'Ash Prime Set', q: 1 }] }));
  assert.deepEqual(l.map(r => [r.k, r.n, r.q]), [['res', 'Gema Rara', 9], ['part', 'Pieza Rara', 2], ['other', 'Sierra · rango 10', 1], ['other', 'Ash Prime Set', 1]]);
  assert.equal(new Set(l.map(r => r.id)).size, 4);
});
test('reliquias: por refinamiento, sin contar dos veces las que vendes', () => {
  const l = inv.inventory(ctx({ relics: { 'Lith A1': 5, 'Meso C1': 2 }, relicRef: { 'Lith A1': [0, 1, 2] }, spare: [{ slug: 'lith_a1_relic@radiant', n: 'x', q: 2 }, { slug: 'axi_i3_relic', n: 'y', q: 1 }] }));
  assert.deepEqual(l.map(r => [r.k, r.n, r.q, r.split, r.spare]), [['relic', 'Lith A1', 5, [2, 0, 1, 2], 2], ['relic', 'Meso C1', 2, [2, 0, 0, 0], 0], ['other', 'y', 1, undefined, undefined]]);
});

test('una meta pide piezas que ya tienes sueltas', () => {
  const i = item('Fang Prime'), data = { stock: { [part('Fang Prime', 'Blade')]: 2, [part('Fang Prime', 'Handle')]: 1 }, spare: [{ slug: 'fang_prime_blueprint', n: 'Plano', q: 1 }], items: { [i.u]: { st: 'want', parts: {} } } };
  const [g] = inv.coverGoals(ctx(data));
  assert.equal(g.i, i);
  assert.deepEqual(g.parts.map(p => [p.u, p.q]), [[part('Fang Prime', 'Blade'), 2]]);   // del mango solo hay uno y pide dos
  assert.deepEqual(g.spare.map(p => [p.ref, p.q]), [['fang_prime_blueprint', 1]]);
});

test('sets completos, lo que falta para el siguiente y si conviene venderlo junto', () => {
  const P = n => part('Ash Prime', n), all = ['Blueprint', 'Chassis', 'Neuroptics', 'Systems'];
  const stock = Object.fromEntries(all.map(n => [P(n), 2])); stock[P('Systems')] = 1;
  const pl = { ash_prime_set: { sell: 60, buy: 50, t: T }, ash_prime_blueprint: { sell: 10, t: T }, ash_prime_chassis_blueprint: { sell: 5, t: T }, ash_prime_neuroptics_blueprint: { sell: 10, t: T }, ash_prime_systems_blueprint: { sell: 20, t: T } };
  let [s] = inv.sets(ctx({ stock }, pl));
  assert.deepEqual([s.i.n, s.n, s.free, s.got, s.total, s.miss.map(m => [m.u, m.q])], ['Ash Prime', 1, 1, 3, 4, [[P('Systems'), 1]]]);
  assert.deepEqual([s.duc, s.pl.p, s.partsPl, s.best, s.diff], [170, 60, 45, 'set', 15]);
  assert.equal(inv.verdict(s, 10).v, 'plat');
  [s] = inv.sets(ctx({ stock, items: { [item('Ash Prime').u]: { st: 'want', parts: {} } } }, pl));
  assert.deepEqual([s.n, s.free], [1, 0]);   // la meta se lo queda
  [s] = inv.sets(ctx({ stock }));
  assert.deepEqual([s.best, s.pl], [null, null]);   // sin precios no se adivina
  const ak = item('Akbronco Prime');
  [s] = inv.sets(ctx({ stock: Object.fromEntries(ak.parts.filter(p => !p.res).map(p => [p.u, 1])) }));
  assert.deepEqual([s.i.n, s.n, s.weapons.map(w => [w.i.n, w.q]), s.duc], ['Akbronco Prime', 1, [['Bronco Prime', 2]], 60]);
});

test('vender o ducados, según tu umbral', () => {
  const r = (duc, pl, more) => ({ ref: 'x', free: 1, duc, pl: pl && { p: pl, by: 'sell', t: T }, unowned: [], ...more });
  assert.equal(inv.verdict(r(45, 4), 10).v, 'ducats');
  assert.equal(inv.verdict(r(45, 5), 10).v, 'plat');
  assert.equal(inv.verdict(r(45, 5), 9).v, 'ducats');      // justo en el umbral: ducados
  assert.equal(inv.verdict(r(45, 5), 10).ratio, 9);
  assert.equal(inv.verdict(r(45, null), 10).v, 'ask');
  assert.equal(inv.verdict(r(45, null, { pl: { p: null, by: null, t: T } }), 10).v, 'ducats');
  assert.equal(inv.verdict(r(0, 8), 10).v, 'plat');
  assert.equal(inv.verdict(r(45, 5, { free: 0 }), 10), null);
  assert.equal(inv.verdict(r(45, 5, { ref: null }), 10), null);
  assert.equal(inv.verdict(r(45, 5, { pl: { p: 5, by: 'buy', t: T - 8 * 864e5 } }), 10).old, true);
  assert.deepEqual([inv.rateOf({}), inv.rateOf({ settings: { ducatRate: 6.5 } }), inv.rateOf({ settings: { ducatRate: 0 } }), inv.rateOf({ settings: { ducatRate: 'x' } })], [10, 6.5, 10, 10]);
});
test('cuánto vale: suma lo que tiene precio y dice cuántas no', () => {
  const a = part('Ash Prime', 'Chassis'), b = part('Fang Prime', 'Blade'), l = inv.inventory(ctx({ stock: { [a]: 2, [b]: 1 }, res: { x: 50 } }, { ash_prime_chassis_blueprint: { sell: 7, t: 5 } }));
  assert.deepEqual(inv.value(l), { pl: 14, duc: 45, n: 3, noPrice: 1, t: 5 });
});

test('recursos: cuánto falta para todas las metas y qué se comparte', () => {
  const gs = ['Volt', 'Rhino', 'Boltor'].map(item), items = Object.fromEntries(gs.map(i => [i.u, { st: 'want', parts: {} }]));
  const r0 = inv.resources(ctx({ items })), shared = r0.list.filter(r => r.shared);
  assert.ok(shared.length && r0.goals.length === 3 && !r0.plan.length);
  for (const r of r0.list) assert.equal(r.need, r.for.reduce((s, f) => s + f.q, 0));
  assert.equal(r0.credits, gs.reduce((s, i) => s + i.bp, 0));
  // Justo lo de una de las que lo piden: alcanza para cada una, no para todas.
  const s = shared[0], most = Math.max(...s.for.map(f => f.q)), r1 = inv.resources(ctx({ items, res: { [s.u]: most } })).list.find(x => x.u === s.u);
  assert.deepEqual([r1.have, r1.short, r1.each], [most, s.need - most, true]);
  // Con todo, salen todas; con lo de una sola, sale esa.
  const full = Object.fromEntries(r0.list.map(r => [r.u, r.need]));
  assert.equal(inv.resources(ctx({ items, res: full })).plan.length, 3);
  const one = Object.fromEntries(r0.list.filter(r => r.for.some(f => f.i === gs[1])).map(r => [r.u, r.for.find(f => f.i === gs[1]).q]));
  assert.deepEqual(inv.resources(ctx({ items, res: one })).plan.map(i => i.n), ['Rhino']);
  // Lo ya marcado en la meta no se vuelve a pedir, y en la fundición ya se gastó.
  const u = s.for[0].i.u;
  assert.equal(inv.resources(ctx({ items: { ...items, [u]: { st: 'want', parts: { [s.u]: true } } } })).list.find(x => x.u === s.u).need, s.need - s.for[0].q);
  assert.ok(!inv.resources(ctx({ items: { [u]: { st: 'building', parts: {} } } })).list.length);
});
test('armas que se gastan y planos del dojo no son recursos', () => {
  const r = inv.resources(ctx({ items: { [item('Akbronco').u]: { st: 'want', parts: {} }, [item('Bronco').u]: { st: 'owned', parts: {} }, [item('Dera').u]: { st: 'want', parts: {} } } }));
  assert.deepEqual(r.weapons.map(w => [w.i.n, w.q, w.have]), [['Bronco', 2, true]]);
  assert.ok(r.list.every(x => x.en !== 'Blueprint' && !/Bronco/.test(x.n)));
});

test('buscar, filtrar y ordenar', () => {
  const a = part('Ash Prime', 'Chassis'), b = part('Fang Prime', 'Blade'), c = part('Ash Prime', 'Systems');
  const l = inv.inventory(ctx({ stock: { [a]: 2, [b]: 9, [c]: 1 }, relics: { 'Lith A1': 1 } }, { ash_prime_chassis_blueprint: { sell: 1, t: T }, fang_prime_blade: { sell: 30, t: T } }));
  assert.deepEqual(inv.filter(l, { q: 'ásh  prime' }).length, 2);
  assert.deepEqual(inv.filter(l, { k: 'relic' }).map(r => r.n), ['Lith A1']);
  assert.deepEqual(inv.filter(l, { v: 'ducats', rate: 10 }).map(r => r.u), [a]);
  assert.deepEqual(inv.sort(l, 'pl').map(r => r.u).slice(0, 2), [b, a]);
  assert.deepEqual(inv.sort(l, 'pl', false).map(r => r.u).slice(0, 2), [a, b]);   // sin precio, al final en los dos sentidos
  assert.equal(inv.sort(l, 'ratio')[0].u, a);
  assert.equal(inv.sort(l, 'q')[0].u, b);
});
test('con nombres en español también se reconocen planos, ducados y búsquedas en inglés', () => {
  const es = J('names-es.json'), items = cat.items.map(i => ({ ...i, en: i.n, n: es.n[i.u] || i.n, parts: i.parts.map(p => ({ ...p, en: p.n, efn: `${i.n} ${p.n}`, fn: p.res ? es.n[p.u] || p.n : es.n[p.u] || `${i.n} ${p.n}`, n: p.res ? es.n[p.u] || p.n : es.p[p.n] || p.n })) }));
  const u = part('Ash Prime', 'Chassis'), c = { ...ctx({ stock: { [u]: 1 }, items: { [item('Dera').u]: { st: 'want', parts: {} } } }), items }, l = inv.inventory(c);
  assert.deepEqual([l.length, l[0].ref, l[0].duc], [1, 'ash_prime_chassis_blueprint', 15]);
  assert.equal(inv.filter(l, { q: 'chassis' }).length, 1);
  assert.ok(inv.resources(c).list.length && inv.resources(c).list.every(x => x.en !== 'Blueprint'));
  assert.equal(inv.sets(c)[0].ref, 'ash_prime_set');
});
test('rápido con todo el catálogo', () => {
  const data = { stock: {}, items: Object.fromEntries(cat.items.map(i => [i.u, { st: 'want', parts: {} }])) };
  const t = performance.now(), l = inv.inventory(ctx(data), { all: true }); inv.sets(ctx(data), l);
  assert.ok(performance.now() - t < 400, `${performance.now() - t} ms`);
});
/* ---------- mods, arcanos, recursos sueltos y reliquias ---------- */
const mods = [...cat.mods.map(m => [[m.u.slice(7), m.n, m.n, m.img, m.r], false]), ...coll.mods.map(m => [m, false]), ...coll.arcs.map(m => [m, true])].map(([[u, en, es, img, max], arc]) => ({ u: '/Lotus/' + u, n: es, en, alt: es, img, max, arc })), modOf = n => mods.find(m => m.en === n) || assert.fail(n);
const SITE = { serration: { m: 10 }, arcane_energize: { m: 5 } }, withMods = (data, prices = {}) => ctx(data, prices, { mods, slug: (u, n) => (SITE[slug(n)] ? slug(n) : null), wfm: s => SITE[s] || null }), slug = n => n.toLowerCase().replace(/ /g, '_');
test('mods y arcanos: todos se pueden buscar; uno por rango, con su precio y sus repetidos', () => {
  const s = modOf('Serration').u, a = modOf('Arcane Energize').u, all = inv.inventory(withMods({}), { all: true }).filter(r => r.k === 'mod');
  assert.equal(all.length, mods.length); assert.ok(mods.length > 500 && all.every(r => r.q === 0 && r.free === 0));
  const l = inv.inventory(withMods({ mods: { [s]: 4, [inv.modKey(s, 10)]: 1, [a]: 2 } }, { serration: { sell: 2, t: T }, 'serration@10': { sell: 30, t: T }, arcane_energize: { sell: 50, t: T } })), r = l.find(x => x.u === s), e = l.find(x => x.u === a);
  assert.deepEqual([r.q, r.free, r.at.map(x => [x.rank, x.q, x.free, x.ref, x.pl.p])], [5, 4, [[10, 1, 0, 'serration@10', 30], [0, 4, 4, 'serration', 2]]], 'te quedas con el de mayor rango');
  assert.deepEqual([e.arc, e.q, e.free], [true, 2, 1]);
  assert.deepEqual([inv.value(l).pl, inv.value(l, 'free').pl], [30 + 8 + 100, 8 + 50]);
  assert.equal(inv.filter(inv.inventory(withMods({}), { all: true }), { q: 'arcane energize', k: 'mod' }).length, 1);
  assert.deepEqual(inv.inventory(withMods({ mods: { '/Lotus/YaNoExiste@3': 1 } })).map(x => [x.k, x.q, x.at[0].rank]), [['mod', 1, 3]], 'lo guardado no se esconde');
});
test('Endo, Vestigios y demás recursos que ninguna receta pide', () => {
  const all = inv.inventory(ctx(), { all: true }).filter(r => r.k === 'res');
  for (const n of ['Endo', 'Void Traces', 'Orokin Catalyst', 'Riven Sliver', 'Steel Essence', 'Ferrite', 'Forma']) assert.equal(all.filter(r => r.en === n).length, 1, n);
  const r = inv.inventory(ctx({ res: { Endo: 5000 } }))[0]; assert.deepEqual([r.id, r.en, r.q], ['res:Endo', 'Endo', 5000]);
  assert.equal(new Set(all.map(r => r.id)).size, all.length);
});
test('qué reliquias se pueden vender: las intactas que no traen nada de tus metas', () => {
  const rel = cat.relics.find(r => r.n === 'Lith A1'), goal = item('Akstiletto Prime'), relics = { relics: { 'Lith A1': 5 }, relicRef: { 'Lith A1': [0, 0, 2] } };
  const of = data => inv.inventory(ctx(data)).find(r => r.k === 'relic');
  assert.deepEqual([of(relics).free, of(relics).wants], [3, []], 'las radiantes no se ofrecen');
  const r = of({ ...relics, items: { [goal.u]: { st: 'want', parts: {} } } }); assert.equal(r.free, 0); assert.ok(r.wants.length && rel.r.some(w => w.n === r.wants[0]));
});
