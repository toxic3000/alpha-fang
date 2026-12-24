// Lo que se ve en Rivens: barra, letra, veredicto, enlaces y mensajes. node tools/riven-view.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as core from '../app/js/riven-core.js';
import { DOUBTS } from '../app/js/riven-read.js';
import { makeData } from '../app/js/build-stats.js';
import * as view from '../app/js/riven-view.js';
import en from '../app/i18n/en/rivens.js';

const read = f => JSON.parse(fs.readFileSync(new URL(`../app/data/${f}.json`, import.meta.url), 'utf8'));
const raw = Object.fromEntries(['stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'].map(f => [f, read(f)])), catalog = read('catalog');
const D = makeData({ catalog, ...raw }), R = core.makeRivens({ rivens: raw.rivens, stats: raw.stats, catalog }, D);
const item = slug => R.itemsOf(slug)[0], riven = (weapon, pos, neg) => ({ weapon, pos: pos.map(([k, v]) => ({ k, v })), neg: neg ? { k: neg[0], v: neg[1] } : null, rank: 8, pol: 'madurai', name: '' });
const A = riven('torid', [['critical_chance', 169.9], ['toxin_damage', 95.5], ['base_damage_/_melee_damage', 192.6]], ['magazine_capacity', 48.2]);
const both = (a, b, it = item(a.weapon)) => { const s = x => core.score(x, it, R); return [core.compare(a, b, { item: it }, R), s(a), s(b)]; };

test('la barra va de la peor a la mejor tirada; en las malas, lo mejor es que sea chica', () => {
  const s = core.score(A, item('torid'), R), at = s.stats.map(x => view.rollBar(x, 'torid', { shape: '3+1' }, R));
  for (const h of at) { const p = Number(/--p:([\d.]+)/.exec(h)[1]); assert.ok(p >= 0 && p <= 1); assert.match(h, /aria-label="Tirada: \d+ de 100, entre /); }
  const ends = h => [...h.matchAll(/data-no-tr>([^<]+)</g)].map(m => Math.abs(parseFloat(m[1].replace('−', '-'))));
  assert.ok(ends(at[0])[0] < ends(at[0])[1]); if (!s.stats[3].helps) assert.ok(ends(at[3])[0] > ends(at[3])[1]);
});
test('una letra dudosa enseña las dos', () => {
  assert.match(view.letter({ letter: 'B', letters: ['B', 'B+'] }), />B\/B\+</); assert.match(view.letter({ letter: 'S', letters: ['S', 'S'] }), />S</); assert.match(view.letter(null), /Sin letra/);
});
test('veredicto: conviene el que más rinde, sin importar de qué lado esté', () => {
  const B = riven('torid', [['multishot', 101.3], ['base_damage_/_melee_damage', 196], ['electric_damage', 101]], ['zoom', 54]);
  const v = view.verdict(...both(A, B)), w = view.verdict(...both(B, A)); assert.equal(v.pick, 'b'); assert.equal(w.pick, 'a'); assert.deepEqual(v.why, w.why); assert.ok(v.why.length >= 2);
  assert.match(v.note, /Acercamiento/, 'avisa de lo que el cálculo no ve');
});
test('veredicto: iguales, empate; con un dato imposible, ninguno', () => {
  assert.equal(view.verdict(...both(A, structuredClone(A))).pick, null);
  const bad = structuredClone(A); bad.pos[0].v = 1699; assert.equal(view.verdict(...both(A, bad)), null);
});
// Casos hallados al revisar la 1.7: el que da menos daño ganaba por sus estados, y decía «casi lo mismo»
const text = (a, b, o) => { const [c, sa, sb] = both(a, b); return { c, v: view.verdict(c, sa, sb, o), html: view.compareHtml(c, view.verdict(c, sa, sb, o), sa, sb, o) }; };
test('veredicto: con 5 % o más de diferencia manda el daño, y «casi lo mismo» solo con menos de 1 %', () => {
  const pairs = [
    [riven('stahlta', [['damage_vs_grineer', 1.41], ['damage_vs_infested', 1.37], ['electric_damage', 75.6]]), riven('stahlta', [['status_chance', 138.8], ['status_duration', 152.7]], ['puncture_damage', 112.5]), 'a'],
    [riven('torid', [['recoil', 81.3], ['status_chance', 77.5], ['reload_speed', 44]]), riven('torid', [['critical_chance', 162], ['status_duration', 112]]), 'b'],
    [riven('magistar', [['status_chance', 132.7], ['fire_rate_/_attack_speed', 82.8]], ['critical_chance', 98.9]), riven('magistar', [['impact_damage', 250.9], ['heat_damage', 142]], ['critical_chance', 110.5]), 'b'],
    [riven('soma', [['damage_vs_corpus', 1.52], ['multishot', 94.3], ['status_chance', 104]], ['status_duration', 89.3]), riven('soma', [['multishot', 79.2], ['zoom', 53.5], ['slash_damage', 154.1]]), 'b']];
  for (const [a, b, want] of pairs) { const { c, v } = text(a, b); assert.ok(c.inBuild.diff > 5); assert.equal(v.pick, want, a.weapon); assert.match(v.why[0], /^Da \d+.% más daño/); assert.ok(!/casi/.test(v.why.join(' '))); }
});
test('veredicto: al azar, el elegido nunca pierde 5 % y el texto dice el mismo número que la tabla', () => {
  let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }, pick = l => l[Math.floor(rnd() * l.length)]; let less = 0;
  const make = w => { const A = core.attrsFor(w, R).filter(a => !a.isAdvancedTrait && !a.old && !a.rare), shape = pick(['2+0', '2+1', '3+0', '3+1']), [p, n] = shape.split('+').map(Number), used = new Set(), one = good => { for (;;) { const a = pick(A), g = !used.has(a.slug) && core.range(w, a.slug, { shape, good }, R); if (g) { used.add(a.slug); return [a.slug, Math.round((g.lo + (g.hi - g.lo) * rnd()) * 100) / 100]; } } }; return riven(w, Array.from({ length: p }, () => one(true)), n ? one(false) : null); };
  for (const w of ['rubico', 'torid', 'hek', 'lex', 'nikana', 'nukor', 'stahlta', 'magistar', 'larkspur']) for (let i = 0; i < 60; i++) {
    const [c, sa, sb] = both(make(w), make(w)), v = view.verdict(c, sa, sb), B = c.inBuild; if (!v) continue; const [x, y] = [B.a.total, B.b.total], lose = v.pick ? 1 - (v.pick === 'a' ? x / y : y / x) : 0;
    assert.ok(lose < .05, `${w}: pierde ${lose}`); if (/casi lo mismo/.test(v.why[0])) assert.ok(B.diff < 1.01, `${w}: ${B.diff}`);
    const m = /^Da ([\d.]+).% menos daño/.exec(v.why[0]); if (m) { less++; assert.ok(Math.abs(m[1] - lose * 100) < .06, `${w}: dice ${m[1]} y pierde ${lose * 100}`); }
  }
  assert.ok(less > 0, 'el caso «menos daño» se probó');
});
test('frente a un anuncio no habla de quedarse con nada; sin subir, se dice a qué rango se calcula', () => {
  const B = riven('torid', [['multishot', 101.3], ['base_damage_/_melee_damage', 196], ['electric_damage', 101]], ['zoom', 54]), { v, html } = text(A, B, { ad: true }); assert.equal(v.title, 'Te conviene más el del anuncio'); assert.match(html, />El tuyo<.*>El del anuncio</); assert.ok(!/Anterior|Nuevo/.test(html)); assert.ok(!/a rango 8/.test(html));
  assert.match(text({ ...A, rank: 0 }, B).html, /ya estuvieran a rango 8/); const g = r => view.gradeHtml(core.score(r, item('torid'), R), r, R); assert.match(g({ ...A, rank: 0 }), /está a rango 0/); assert.ok(!/está a rango/.test(g(A)));
});
test('un anuncio sin subir se ve a rango 8 y dice su rango, sin importar con cuál escribieron los números', () => {
  const ad = (mod_rank, k) => core.cleanAds([{ id: 'a'.repeat(24), is_direct_sell: true, buyout_price: 50, visible: true, owner: {}, item: { type: 'riven', weapon_url_name: 'torid', mod_rank, name: 'x', attributes: [['critical_chance', 169.9], ['toxin_damage', 95.5], ['base_damage_/_melee_damage', 192.6]].map(([url_name, v]) => ({ url_name, value: Math.round(v * k * 10) / 10, positive: true })).concat({ url_name: 'magazine_capacity', value: -48.2 * k, positive: false }) } }], R)[0];
  for (const a of [ad(8, 1), ad(0, 1), ad(0, 1 / 9)]) { const h = view.adHtml(a, 0, R), n = Number(/\+([\d.]+).%/.exec(h)[1]); assert.ok(a.fits && Math.abs(n - 169.9) < .5, `${n}`); assert.match(h, new RegExp(`Rango ${a.rank} de 8`)); }
  assert.equal(ad(0, 1).rank, 0);
});
test('sin datos de daño se decide por la tirada, y se dice', () => {
  const g = [...R.list].map(w => w.slug).find(s => !R.itemsOf(s).length), low = core.range(g, 'critical_chance', { shape: '2+0' }, R), lo2 = core.range(g, 'toxin_damage', { shape: '2+0' }, R);
  const x = riven(g, [['critical_chance', low.lo * 1.01], ['toxin_damage', lo2.lo * 1.01]]), y = riven(g, [['critical_chance', low.hi * .99], ['toxin_damage', lo2.hi * .99]]), v = view.verdict(...both(x, y, undefined));
  assert.equal(v.pick, 'b'); assert.match(v.why.join(' '), /solo se comparan las tiradas/);
});
test('la diferencia respeta signo y unidad', () => { assert.equal(view.deltaText('+100%', '+115.7%'), '+15.7%'); assert.equal(view.deltaText('−50%', '−40.5%'), '+9.5%'); assert.equal(view.deltaText('+5%', '+5%'), ''); });
test('lo de la red no se vuelve HTML ni rompe el mensaje', () => {
  const evil = '"><img src=x onerror=1>\n/w otro', a = { id: 'nope', weapon: 'torid', riven: { ...A, name: evil }, fits: true, direct: true, price: 50, start: 50, bid: null, rerolls: 1, mr: 8, owner: evil, rep: 1, st: 'online', on: true, sim: 80, updated: 0 };
  assert.ok(!/<img src=x/.test(view.adHtml(a, 0, R))); assert.ok(!view.adHtml(a, 0, R).includes('data-wfm'), 'sin id válido no hay enlace'); assert.ok(!view.adMessage(a, 'Torid').includes('\n'));
  assert.equal(view.adRef({ id: 'a'.repeat(24) }), 'auction/' + 'a'.repeat(24)); assert.match(view.searchRef(core.searchSteps(A, R)[0].path), /^auctions\/search\?type=riven&/);
});
test('todas las dudas de la lectura y las 423 armas se pueden mostrar, y las dudas tienen su inglés', () => {
  for (const d of Object.values(DOUBTS)) assert.ok(Object.hasOwn(en, d), d);
  for (const w of R.list) { const it = item(w.slug), h = view.suggestHtml(core.suggest(it || w.slug, R), w, R); assert.ok(!/No conozco/.test(h), w.slug); assert.ok(!/undefined|NaN|\[object|Infinity/.test(h), w.slug); }
});
test('la hoja: llaves completas, sin colores sueltos, sin animaciones y el acento crudo nunca es la única señal', () => {
  const css = fs.readFileSync(new URL('../app/css/rivens.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(css.split('{').length, css.split('}').length); assert.ok(!/#[0-9a-f]{3,8}\b(?=[^{}]*[;}])/i.test(css.replace(/#ri-[\w-]+/g, ''))); assert.ok(!/@keyframes|transition/.test(css));
  assert.ok(!/color: var\(--accent2?\)[;} ]/.test(css.replace(/border-color: var\(--accent\); background: var\(--accent\)/g, ''))); assert.ok(!/outline:[^;}]*var\(--accent2?\)/.test(css));
  // En la ventana mínima (unos 594 px) los dos formularios van uno debajo del otro: lado a lado no cabe el nombre de la estadística
  assert.match(css, /@container rivens \(max-width: 720px\) \{ \.ri-cols \{ grid-template-columns: minmax\(0, 1fr\); \}/); assert.match(css, /@container ri-form \(max-width: \d+px\) \{ \.ri-two \{ grid-template-columns: 1fr 1fr; \}/);
  // cada clase ri-* que pinta la vista y necesita estilo lo tiene
  for (const c of ['ri-card', 'ri-bar', 'ri-let', 'ri-opts', 'ri-verdict', 'ri-t', 'ri-ad', 'ri-read', 'ri-line', 'ri-row']) assert.ok(css.includes('.' + c + ' '), c);
});
