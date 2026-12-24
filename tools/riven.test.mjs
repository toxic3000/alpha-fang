// Rivens: rango, tirada, letra, validez, nombre, utilidad, calificación, comparación y anuncios. Se corre con node --test tools/riven.test.mjs
// «wiki» es wiki.warframe.com/w/Riven_Mods, leída el 24-dic-2026; «anuncio» es uno público de Warframe Market visto ese día, sin datos de quien lo puso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeData } from '../app/js/build-stats.js';
import { cleanRiven } from '../app/js/builds-core.js';
import * as v from '../app/js/riven-core.js';

const json = n => JSON.parse(readFileSync(new URL(`../app/data/${n}.json`, import.meta.url), 'utf8'));
const raw = Object.fromEntries(['catalog', 'stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'].map(n => [n, json(n)]));
const D = makeData(raw), R = v.makeRivens(raw, D), item = n => raw.catalog.items.find(i => i.n === n) || assert.fail(n), mod = n => raw.catalog.mods.find(m => m.n === n).u;
const CD = 'critical_damage', CC = 'critical_chance', MS = 'multishot', DMG = 'base_damage_/_melee_damage', FR = 'fire_rate_/_attack_speed', TOX = 'toxin_damage', SC = 'status_chance', HEAT = 'heat_damage', PT = 'punch_through';
const x = (k, n) => ({ k, v: n }), riven = (weapon, pos, neg = null, o = {}) => ({ weapon, pos: pos.map(([k, n]) => x(k, n)), neg: neg && x(...neg), rank: 8, pol: 'madurai', name: '', ...o });
const GOTVA = riven('gotva_prime', [[CD, 148.3], [FR, 66], [TOX, 108.9]], [SC, -76.5]), GOTVA3 = riven('gotva_prime', [[HEAT, 73.7], [PT, 2.6], [TOX, 88.2]]);
const TORID = riven('torid', [[CC, 169.9], [TOX, 95.5], [DMG, 192.6]], ['magazine_capacity', -48.2], { name: 'visi-critatox' });   // anuncio
const codes = p => p.errs.map(e => e.code);

test('casos reales: arma, forma y letra', () => {
  // Gotva Prime (fusil). Los cuatro primeros son un solo Riven de 3 buenas y 1 mala; los otros tres, uno de 3 buenas.
  const got = r => v.possible(r, R).stats.map(s => s.roll.letter);
  assert.deepEqual(got(GOTVA), ['S', 'B-', 'A+', 'A']); assert.deepEqual(got(GOTVA3), ['C-', 'A', 'A+']);
  assert.ok(v.possible(GOTVA, R).ok && v.possible(GOTVA3, R).ok);
  // De dónde sale que es un fusil y esa forma: entre todas las clases de arma y las dos formas de tres buenas, solo así salen esas letras.
  const hits = (r, want) => ['torid', 'hek', 'lex', 'nikana', 'larkspur', 'tombfinger', 'balla'].flatMap(w => ['3+0', '3+1'].filter(shape => r.pos.every((p, i) => v.rollOf(w, p, { shape }, R)?.letter === want[i])).map(shape => R.weapon(w).type + ' ' + shape));
  assert.deepEqual(hits(GOTVA, ['S', 'B-', 'A+']), ['rifle 3+1']); assert.deepEqual(hits(GOTVA3, ['C-', 'A', 'A+']), ['rifle 3+0', 'shotgun 3+0', 'pistol 3+0', 'kitgun 3+0']);   // calor, toxina y penetración valen igual en las cuatro
});

test('letras: cortes, malas y redondeo', () => {
  assert.deepEqual([100, 97.5, 97.4, 87.5, 77.5, 67.5, 57.5, 42.5, 32.5, 22.5, 12.5, 2.5, 2.4, 0].map(v.letterOf), ['S', 'S', 'A+', 'A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'F', 'F']); assert.equal(v.letterOf(NaN), null);
  assert.match(v.CUTS_NOTE, /estimada/);
  // Mala: 81 % es la media; más chica es mejor. Si esa mala le conviene al arma, se lee al revés.
  const bad = (n, helps) => v.rollOf('gotva_prime', x(SC, n), { good: false, helps }, R).pct;
  assert.ok(bad(-73) > 98 && bad(-89) < 2); assert.equal(Math.round(bad(-76.5) + bad(-76.5, true)), 100); assert.equal(bad(76.5), bad(-76.5));
  // Retroceso: lo bueno es menos, y más grande es mejor; de malo, al revés.
  const rec = (n, good) => v.rollOf('torid', x('recoil', n), { good }, R).pct; assert.ok(rec(-111, true) > 95 && rec(111, true) > 95 && rec(73, false) > 95);
  // 2.6 m tapa de 2.55 a 2.65: caben varias letras y se dice.
  const pt = v.rollOf('gotva_prime', x(PT, 2.6), { shape: '3+0' }, R); assert.equal(pt.sure, false); assert.deepEqual(pt.letters, ['A-', 'A+']);
});

test('rangos de la tabla de la wiki', () => {
  const t = (w, k, shape, good = true, rank = 8) => { const r = v.range(w, k, { shape, good, rank }, R); return [r.lo, r.hi]; };
  assert.deepEqual(t('torid', CC, '3+1'), [151.9, 185.6]); assert.deepEqual(t('torid', 'slash_damage', '2+1'), [240.6, 294]); assert.deepEqual(t('lex', MS, '3+0'), [97, 118.5]); assert.deepEqual(t('nikana', 'range', '3+1'), [2, 2.4]);
  assert.deepEqual(t('torid', 'damage_vs_grineer', '3+1'), [1.46, 1.56]); assert.deepEqual(t('torid', 'damage_vs_grineer', '3+1', false), [.64, .55]); assert.deepEqual(t('torid', 'ammo_maximum', '2+1', false), [26.7, 32.6]); assert.deepEqual(t('nikana', 'channeling_damage', '3+1'), [24.8, 30.3]);
  assert.deepEqual(t('gotva_prime', CC, '2+0', true, 0), [17.8, 21.8]);   // rango 0; un anuncio pone 18.1
  assert.deepEqual(v.range('torid', 'recoil', { shape: '2+0' }, R).text[0][0], '−'); assert.equal(v.range('torid', TOX, { good: false }, R), null); assert.equal(v.range('nada', TOX, {}, R), null);
  const a = v.attrsFor('torid', R).find(o => o.slug === CC); assert.equal(v.rankValue(168.3, 0, a), 18.7); assert.equal(Math.round(v.toRank8(18.7, 0, a)), 168);
});

test('qué no puede existir y por qué', () => {
  const p = (...a) => v.possible(riven(...a), R);
  const big = p('torid', [[CD, 1450], [MS, 108], ['zoom', 62]], ['recoil', 80]); assert.deepEqual(codes(big), ['range']); assert.equal(big.errs[0].at, 0); assert.equal(big.errs[0].maybe, 145); assert.match(big.errs[0].why, /^Multiplicador crítico va de \+121\.5.% a \+148\.5.% a rango 8/);
  assert.deepEqual(codes(p('torid', [[TOX, 100]])), ['few']); assert.deepEqual(codes(p('torid', [[TOX, 110], [TOX, 110]])), ['twice']); assert.deepEqual(codes(p('torid', [[CC, 222], [DMG, 245]], [TOX, 40])), ['noCurse']);
  assert.deepEqual(codes(p('nikana', [['chance_to_gain_combo_count', 100], [CD, 107]])), ['noBuff']); assert.deepEqual(codes(p('nikana', [['magazine_capacity', 60], [CD, 107]])), ['unknown']); assert.deepEqual(codes(p('grimoire', [['magazine_capacity', 59], [CD, 107]])), ['unknown']);
  assert.deepEqual(codes(p('torid', [[CC, NaN], [DMG, 196]])), ['number']); assert.deepEqual(codes(p('nada', [])), ['weapon']); assert.deepEqual(codes(v.possible(riven('torid', [[CC, 178], [DMG, 196]], null, { pol: 'zenurik' }), R)), ['pol']);
  assert.deepEqual(codes(p('torid', [['viral', 107], ['gas', 107]])), ['spliced']); assert.ok(p('torid', [['viral', 107], [CC, 178]]).ok);   // wiki: «can have only one spliced trait»
  // Pistas: la forma, el rango y los valores viejos
  assert.equal(p('torid', [[CD, 145], [MS, 108], [DMG, 200]]).hint.shape, '3+1'); assert.equal(p('torid', [[CD, 145], [MS, 108]], ['zoom', 54]).hint.shape, '3+1');
  const low = v.possible(riven('torid', [[CC, 18.7 * 9 / 5], [DMG, 22 * 9 / 5]], null, { rank: 4 }), R); assert.equal(low.hint.rank, 0);
  assert.equal(p('kuva_bramma', [['impact_damage', 142], [CC, 180]]).hint.code, 'old');
  // Rarezas: se avisan, no se prohíben
  assert.deepEqual(p('sweeper', [['zoom', 50], [DMG, 196]]).warns.map(w => w.code), ['old']); assert.deepEqual(p('torid', [['slash_damage', 214], [DMG, 196]]).warns.map(w => w.code), ['rare']);
  assert.deepEqual(v.possible({ ...TORID, name: 'Sati-critatox' }, R).warns.map(w => w.code), ['name']); assert.deepEqual(v.possible(TORID, R).warns, []); assert.deepEqual(v.possible({ ...TORID, name: 'El bueno' }, R).warns, []);
  // Un bajo rango redondea más y sigue siendo posible
  assert.ok(v.possible(riven('gotva_prime', [[CC, 18.1 * 9], [SC, 11.6 * 9]], null, { rank: 0 }), R).ok);
  assert.deepEqual(cleanRiven(GOTVA).pos, GOTVA.pos);
});

test('nombre ↔ estadísticas', () => {
  // anuncios: el orden es el de la tirada, no el del número
  const a = v.rivenName(TORID, R); assert.deepEqual([a.name, a.order, a.sure], ['Visi-critatox', [DMG, CC, TOX], true]);
  assert.equal(v.rivenName(riven('gotva_prime', [[CC, 162.9], [SC, 104.4]], null, { rank: 0 }), R).name, 'Hexacron'); assert.equal(v.rivenName(riven('torid', [[CC, 178.2], [TOX, 106.9]]), R).sure, false);
  assert.equal(v.rivenName(riven('torid', [[CC, 178]]), R), null);
  // wiki: «Boltor Sati-critaata»
  const f = (t, w) => v.fromName(t, R, w), first = (t, w) => f(t, w).options[0]?.stats;
  assert.deepEqual(f('Boltor Sati-critaata'), { weapon: 'boltor', options: [{ stats: [MS, CC, DMG], dist: 0 }] });
  for (const t of ['Torid Visi-critatox', 'TORID VISI- CRITATOX', 'Torid Visi critatox', 'visi-critatox']) assert.deepEqual(first(t), [DMG, CC, TOX], t);
  assert.deepEqual(first('Torid Vlsi-critatox'), [DMG, CC, TOX]); assert.equal(f('Gotva Prlme Acri-toxidra').weapon, 'gotva_prime');   // una letra mal leída
  assert.ok(f('Balla Laci-hexapha').options.length > 1); assert.deepEqual(f('hola mundo').options, []); assert.deepEqual(f('').options, []); assert.deepEqual(f(null).options, []);
  // ida y vuelta con todas las armas
  for (const w of R.list) { const l = v.attrsFor(w, R).filter(o => o.canBeBuff && !o.isAdvancedTrait).slice(0, 3), m = [1.08, 1, .92].map((k, i) => x(l[i].slug, l[i].unit === 'multiply' ? 1 + l[i].base * 81 * k : l[i].base * 81 * k * (l[i].unit === 'percent' ? 100 : 1))), n = v.rivenName({ weapon: w.slug, pos: m, neg: null, rank: 8 }, R); assert.ok(f(`${w.n} ${n.name}`).options.some(o => o.stats.join() === n.order.join()), w.n + ' ' + n.name); }
});

test('qué le conviene a cada arma', () => {
  const g = v.suggest(item('Gotva Prime'), R); assert.ok(g.ok && g.est);
  assert.equal(g.ref.mods.length, 7); assert.equal(g.ref.tried.length, 4); assert.ok(g.ref.why && g.ref.assume.length >= 2); assert.equal(g.ref.damage, Math.max(...g.ref.tried.map(t => t.damage)));
  // La utilidad sola se puede comprobar a mano: multidisparo 0.9 + 1.0125 sobre 1 + 0.9 = +53.29 % de daño y de estados
  const ms = g.stats.find(s => s.k === MS); assert.ok(Math.abs(ms.damage - 101.25 / 1.9) < .02 && Math.abs(ms.procs - 101.25 / 1.9) < .02, ms.damage);
  assert.equal(g.stats.find(s => s.k === SC).damage, 0); assert.ok(g.unseen.some(s => s.k === 'zoom') && g.unseen.every(s => s.note)); assert.equal(g.unseen.find(s => s.k === 'damage_vs_grineer').only.damage, 50.63);
  assert.ok(g.spliced.every(s => s.spliced) && g.stats.every(s => !s.spliced)); assert.equal(g.best.pos.length, 3);
  // Las malas van de la que menos daña a la que más, y nunca una que ya está en el trío
  assert.ok(g.neg.at(-1).damage < g.neg[0].damage); assert.equal(g.neg[0].damage, 0); assert.ok(!g.neg.some(n => g.best.pos.some(p => p.k === n.k)));
  assert.equal(v.suggest(item('Gotva Prime'), R), g);   // se guarda
  assert.ok(v.suggest(item('Gotva Prime'), R, { faction: 'grineer' }).stats.some(s => s.k === 'damage_vs_grineer'));
  assert.ok(v.suggest(item('Torid'), R, { mode: 2 }).modes[2].n === 'Incarnon Form'); assert.equal(v.suggest(item('Larkspur'), R).ref.id, 'refBare'); assert.match(v.suggest(item('Balla'), R).ref.assume.join(), /Zaw/);
  assert.equal(v.suggest(item('Rhino Prime'), R).ok, false);
});

test('todas las armas: hay sugerencias, sin números raros y en menos de 50 ms', () => {
  const list = raw.catalog.items.filter(i => D.stats.weapons[i.u]?.riven), none = [], fresh = v.makeRivens(raw, D); let slow = 0, total = 0;
  for (const i of list) {
    const t = performance.now(), s = v.suggest(i, fresh), ms = performance.now() - t; slow = Math.max(slow, ms); total += ms; if (!s.ok) { none.push(i.n); continue; }
    for (const o of [...s.stats, ...s.spliced, ...s.unseen, ...s.neg]) assert.ok(Number.isFinite(o.damage) && Number.isFinite(o.index) && o.damage > -100, `${i.n} ${o.k} ${o.damage}`);
    assert.ok(s.best.gain.damage > 0 && s.neg.length, i.n);
  }
  assert.deepEqual(none, ['Haalvu']); assert.ok(total / list.length < 50, `media ${total / list.length} ms`); console.log(`# ${list.length} armas: ${(total / list.length).toFixed(1)} ms de media, ${slow.toFixed(1)} ms la más lenta`);
  for (const l of Object.values(v.RECIPES)) for (const [id, names] of l) { assert.ok(v.TXT[id]); assert.equal(new Set(names).size, 7); for (const n of names) assert.ok(R.mods.get(n), n); }
});

test('calificación: utilidad y tirada', () => {
  const s = (r, o) => v.score(r, item('Torid'), R, o), top = s(riven('torid', [[CD, 145], [MS, 108], [DMG, 200]], ['zoom', 50])), low = s(riven('torid', [[CD, 123], [MS, 92], [DMG, 169]], ['zoom', 58])), junk = s(riven('torid', [['zoom', 52], ['recoil', 88], ['ammo_maximum', 49]]));
  assert.ok(top.total > 85 && top.total > low.total && low.total > junk.total, [top.total, low.total, junk.total].join()); assert.equal(top.utility, low.utility); assert.equal(junk.utility, 0); assert.ok(junk.total <= 30);
  assert.equal(top.total, Math.round(v.MIX.utility * top.utility + v.MIX.roll * top.roll)); assert.ok(top.est && top.why.length >= 4 && top.word); assert.ok(Math.abs(top.stats.reduce((n, o) => n + o.weight, 0) - 1) < .01);
  // Una mala que quita algo útil baja la nota
  assert.ok(s(riven('torid', [[CD, 145], [MS, 108], [DMG, 200]], [CC, 130])).utility < top.utility);
  // Un número imposible no se califica
  const bad = s(riven('torid', [[CD, 1450], [MS, 108], [DMG, 200]], ['zoom', 50])); assert.equal(bad.ok, false); assert.equal(bad.total, undefined); assert.ok(bad.why);
  // Sin datos de daño queda la tirada
  const kit = v.score(riven('tombfinger', [[CC, 178], [DMG, 260]]), null, R); assert.equal(kit.ok, false); assert.ok(kit.why && kit.roll >= 0 && kit.stats.length === 2);
});

test('comparar dos Rivens', () => {
  const b = riven('gotva_prime', [[CD, 118], [MS, 88], [DMG, 162]]), it = item('Gotva Prime'), c = v.compare(GOTVA, b, { item: it }, R), row = k => c.rows.find(r => r.k === k);
  assert.equal(row(CD).better, 'a'); assert.equal(row(MS).better, 'b'); assert.equal(row(SC).better, 'b'); assert.equal(row(SC).b, null);
  const slots = ['Serration', 'Split Chamber', 'Vital Sense'].map(n => ({ kind: 'mod', mod: mod(n), rank: null, pol: null })), free = { kind: 'mod', mod: null, rank: null, pol: null }, build = { u: it.u, slots: [...slots, free] };
  const d = v.compare(GOTVA, b, { item: it, build }, R).inBuild; assert.ok(d.ok && d.a.total > d.without && d.b.total > d.without); assert.equal(d.better, d.a.total > d.b.total ? 'a' : 'b'); assert.ok(Math.abs(Math.max(d.a.total, d.b.total) / Math.min(d.a.total, d.b.total) * 100 - 100 - d.diff) < .1);
  // El Riven que ya llevaba se quita, y cada uno se prueba en su ranura
  const worn = { u: it.u, slots: [{ kind: 'mod', mod: 'riven:r1', rank: 3 }, ...slots, free], rivens: { r1: b } }, e = v.compare(GOTVA, b, { item: it, build: worn }, R).inBuild; assert.equal(e.without, d.without); assert.equal(e.b.total, d.b.total);
  assert.equal(v.compare(GOTVA, GOTVA, { item: it, build }, R).inBuild.better, null);
  const zero = v.compare(GOTVA, { ...GOTVA, rank: 0 }, { item: it, build }, R); assert.equal(zero.inBuild.better, null); assert.equal(zero.low, true, 'avisa que alguno está sin subir'); assert.equal(c.low, false);
  assert.equal(v.compare(GOTVA, b, { item: it, build: { u: it.u, slots } }, R).inBuild.ok, false); assert.equal(v.score(GOTVA, it, R, { build: { u: it.u, slots } }).ok, false); assert.ok(v.score(GOTVA, it, R, { build: worn }).ok);
});

test('Market: rutas permitidas y de lo parecido a lo general', () => {
  // La misma lista cerrada que wfm_path_ok (main.rs) y wfm_ok (dev_server.py)
  const ST = '[a-z0-9_]+(?:_/_[a-z0-9_]+)*', OK = new RegExp(`^v1/auctions/search\\?type=riven&weapon_url_name=[a-z0-9_()-]{1,120}(?:&positive_stats=${ST}(?:,${ST}){0,2})?&sort_by=price_asc$`);
  const s = v.searchSteps(TORID, R, [CC, DMG, TOX]); assert.equal(s.length, 6); assert.equal(s[0].path, 'v1/auctions/search?type=riven&weapon_url_name=torid&positive_stats=critical_chance,base_damage_/_melee_damage,toxin_damage&sort_by=price_asc'); assert.deepEqual(s.map(o => o.stats.length), [3, 2, 2, 2, 1, 0]); assert.deepEqual(s[1].stats, [CC, DMG]);
  for (const w of R.list) { const l = v.attrsFor(w, R); for (let i = 0; i < l.length; i += 3) for (const o of v.searchSteps({ weapon: w.slug, pos: l.slice(i, i + 3).map(a => x(a.slug, 1)), neg: null }, R)) assert.match(o.path, OK); }
  assert.deepEqual(v.searchSteps({ weapon: 'nada', pos: [] }, R), []);
});

const ad = (id, attrs, o = {}, it = {}, owner = {}) => ({ id, is_direct_sell: true, buyout_price: 100, starting_price: 100, top_bid: null, visible: true, closed: false, private: false, updated: '2026-12-23T03:13:26.000+00:00', owner: { ingame_name: id, status: 'offline', reputation: 0, ...owner },
  item: { type: 'riven', weapon_url_name: 'torid', mod_rank: 8, re_rolls: 10, polarity: 'madurai', mastery_level: 11, name: 'x', attributes: attrs.map(([url_name, value, positive = true]) => ({ url_name, value, positive })), ...it }, ...o });
const SAME = [[CC, 169.9], [TOX, 95.5], [DMG, 192.6], ['magazine_capacity', -48.2, false]];

test('Market: anuncios limpios y parecido', () => {
  const read = (...l) => v.cleanAds({ payload: { auctions: l } }, R);
  const [a] = read(ad('a', SAME)); assert.ok(a.fits && a.direct); assert.equal(v.similarity(a, { ...TORID, rerolls: 10 }, R).sim, 100);
  // El mismo a rango 0: se pasa a rango 8. Y si el vendedor escribió los de rango 8 con rango 0, se nota.
  const [z] = read(ad('z', [[CC, 18.1], [SC, 11.6]], {}, { mod_rank: 0, weapon_url_name: 'gotva_prime' })); assert.ok(z.fits && Math.abs(z.riven.pos[0].v - 162.9) < .01); assert.ok(read(ad('y', SAME, {}, { mod_rank: 0 }))[0].fits);
  const odd = read(ad('o', [[CC, 900], [DMG, 192.6]]))[0]; assert.equal(odd.fits, false); assert.equal(v.similarity(odd, TORID, R).parts.value, 0); assert.ok(read(ad('v', [['impact_damage', 140], [CC, 180]], {}, { weapon_url_name: 'kuva_bramma' }))[0].old);
  // Lo cerrado, ajeno o mal formado no entra
  assert.equal(read(null, {}, ad('b', SAME, { closed: true }), ad('c', SAME, { visible: false }), ad('d', SAME, { private: true }), ad('e', SAME, {}, { weapon_url_name: '../me' }), ad('f', [['<b>', 1], [CC, 2]]), ad('g', SAME, {}, { type: 'lich' }), ad('h', [[CC, 'x'], [TOX, 1]])).length, 0); assert.deepEqual(v.cleanAds(null, R), []); assert.deepEqual(v.cleanAds('<html>', R), []);
  // Orden: idéntico, misma pero sin mala, dos de tres, otra cosa; sin repetir
  const l = v.rankAds(read(ad('otra', [['zoom', 70], ['recoil', -120]]), ad('dos', [[CC, 178], [DMG, 196]]), ad('sinmala', [[CC, 135], [TOX, 81], [DMG, 148]]), ad('igual', SAME), ad('igual', SAME)), TORID, R);
  assert.deepEqual(l.map(o => o.id), ['igual', 'sinmala', 'dos', 'otra']); assert.deepEqual(l[2].missing, [TOX]); assert.ok(l[3].sim < 30 && l[2].sim >= v.ENOUGH.sim); assert.equal(v.enough(l), false);
});

test('Market: resumen de precios sin inventar', () => {
  const read = l => v.rankAds(v.cleanAds({ payload: { auctions: l } }, R), TORID, R), sell = (p, i, st = 'offline') => ad('s' + i, SAME, { buyout_price: p }, {}, { status: st });
  const p = v.priceSummary(read([1, 100, 200, 300, 400, 500, 99999].map((n, i) => sell(n, i, i < 2 ? 'ingame' : 'offline')).concat(ad('sub', SAME, { is_direct_sell: false, buyout_price: null, starting_price: 5, top_bid: 50 }), ad('sub2', SAME, { is_direct_sell: false, buyout_price: 900 }), ad('lejos', [['zoom', 70], ['recoil', -120]], { buyout_price: 7 }))));
  assert.deepEqual(p.direct, { n: 7, toys: 1, min: 100, median: 300, online: 2, onlineMin: 100 }, 'el de 1 platino es de adorno'); assert.deepEqual(p.range, { low: 150, high: 450, n: 7 }); assert.equal(p.trust, 'mid'); assert.deepEqual([p.auctions.n, p.auctions.bidMin, p.auctions.withBuyout, p.auctions.buyoutMin], [2, 50, 1, 900]); assert.equal(p.n, 9); assert.ok(p.est && /7 anuncios/.test(p.text[0]) && /adorno.*: 1\./.test(p.text[1]) && /no lo que se pagó/.test(p.text[2]));
  const few = v.priceSummary(read([10, 20].map((n, i) => sell(n, i)))); assert.equal(few.range, null); assert.match(few.text[0], /no alcanza/); assert.match(v.priceSummary(read([sell(5, 0)])).text[0], /un anuncio/); assert.equal(v.priceSummary([]).text[0], v.TXT.pNone); assert.equal(v.priceSummary([]).direct.median, null);
  assert.ok(v.priceSummary([], { cut: true }).text.includes(v.TXT.pCut)); assert.ok(v.isCut({ payload: { auctions: Array(100) } }) && !v.isCut(null));
});

test('Market: con la lista cortada o sin Riven con qué comparar, la confianza nunca es buena', () => {
  // Como la búsqueda real de Torid del 24-dic-2026: 100 anuncios, dos de adorno a 1 platino y el resto desde 280
  const raw100 = Array.from({ length: 100 }, (_, i) => ad('s' + i, SAME, { buyout_price: i < 2 ? 1 : 280 + i })), all = v.cleanAds({ payload: { auctions: raw100 } }, R), like = v.rankAds(all, TORID, R);
  const any = v.priceSummary(all, { cut: true }); assert.equal(any.trust, 'mid'); assert.match(any.text[0], /^De los 100 anuncios más baratos de esta arma/); assert.ok(!any.text.join(' ').includes('parecidos')); assert.equal(any.direct.min, 282); assert.equal(any.direct.toys, 2); assert.ok(any.text.includes(v.TXT.pCut));
  const cut = v.priceSummary(like, { cut: true }); assert.equal(cut.trust, 'mid'); assert.match(cut.text[0], /^De los 100 anuncios parecidos más baratos/);
  assert.equal(v.priceSummary(like).trust, 'high'); assert.match(v.priceSummary(like).text[0], /parecidos\.$/);
  const open = v.priceSummary(all); assert.equal(open.trust, 'mid'); assert.match(open.text[0], /cualquier Riven de esta arma/); for (const n of [1, 3]) assert.ok(!v.priceSummary(all.slice(0, n)).text[0].includes('parecido'), n);
});

test('las armas sin datos de daño sí llevan Riven: se dice la causa real', () => {
  const none = R.list.filter(w => !R.itemsOf(w.slug).length).map(w => w.slug); assert.ok(none.includes('tombfinger') && none.length >= 6);
  for (const slug of none) { const s = v.suggest(slug, R); assert.deepEqual([s.ok, s.blind, s.why], [false, true, v.TXT.noStats], slug); }
  assert.equal(v.score(riven('tombfinger', [[CC, 178], [DMG, 260]]), undefined, R).why, v.TXT.noStats); assert.equal(v.suggest('nada', R).why, v.TXT.weapon); assert.equal(v.suggest(item('Rhino Prime'), R).blind, undefined);
});

test('un punto perdido se propone como se escribe a ese rango', () => {
  const at = (n, o) => v.lostPoint('torid', CC, n, { shape: '3+1', ...o }, R); assert.equal(at(1699), 169.9); assert.equal(at(16990), 169.9); assert.equal(at(188, { rank: 0 }), 18.8); assert.equal(at(900), null); assert.equal(at(NaN), null);
  assert.equal(at(1699, { shape: '1+0' }), 169.9, 'a medio escribir también'); assert.equal(v.lostPoint('torid', 'magazine_capacity', -482, { good: false }, R), 48.2); assert.equal(v.lostPoint('torid', TOX, 482, { good: false }, R), null);
  // en todas las armas, la tirada media escrita sin su punto
  for (const w of R.list) for (const a of v.attrsFor(w, R).filter(o => o.canBeBuff && o.unit === 'percent')) { const n = v.range(w, a.slug, {}, R).mid; assert.ok(v.lostPoint(w, a.slug, Math.round(n * 10), { shape: '3+1' }, R), w.slug + ' ' + a.slug); }
});

test('textos en los dos idiomas', () => {
  const marks = s => (s.match(/\{\d\}/g) || []).sort().join(); for (const [es, en] of Object.entries(v.TXT_EN)) { assert.ok(en); assert.equal(marks(es), marks(en), es); }
  assert.equal(Object.keys(v.TXT_EN).length, new Set(Object.values(v.TXT)).size);
});
