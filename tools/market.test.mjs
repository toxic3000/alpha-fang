// Market: precios por rango y subtipo, mensajes, set o piezas, la fila de consultas y las rutas permitidas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as m from '../app/js/market-core.js';

const mod = { s: 'serration', n: 'Serration', g: ['mod'], m: 10, st: ['regular', 'atragraph'] };
const arcane = { s: 'arcane_energize', n: 'Arcane Energize', g: ['arcane_enhancement'], m: 5 };
const relic = { s: 'axi_l4_relic', n: 'Axi L4 Relic', g: ['relic'], st: ['intact', 'exceptional', 'flawless', 'radiant'] };
const set = { s: 'mag_prime_set', n: 'Mag Prime Set', g: ['set', 'prime'] };
const raw = (type, platinum, rank, status = 'ingame', more = {}) => ({ type, platinum, quantity: 1, rank, user: { ingameName: 'Ana', reputation: 5, status }, ...more });

test('la ref dice la variante y la base es el slug de siempre', () => {
  assert.deepEqual(m.parseRef('serration', mod), { slug: 'serration', rank: 0, sub: 'regular' });
  assert.deepEqual(m.parseRef('serration@10', mod), { slug: 'serration', rank: 10, sub: 'regular' });
  assert.deepEqual(m.parseRef('axi_l4_relic@radiant', relic), { slug: 'axi_l4_relic', rank: null, sub: 'radiant' });
  assert.deepEqual(m.parseRef('mag_prime_set', set), { slug: 'mag_prime_set', rank: null, sub: null });
  for (const [it, r, s, ref] of [[mod, 0, 'regular', 'serration'], [mod, 10, 'regular', 'serration@10'], [mod, 10, 'atragraph', 'serration@10.atragraph'], [mod, 0, 'atragraph', 'serration@atragraph'], [relic, null, 'intact', 'axi_l4_relic'], [relic, null, 'radiant', 'axi_l4_relic@radiant'], [set, null, null, 'mag_prime_set']]) {
    assert.equal(m.refOf(it, r, s), ref);
    assert.deepEqual(m.parseRef(ref, it), { slug: it.s, rank: r, sub: s });
  }
  assert.equal(m.variantLabel(mod, 10, 'regular'), 'rango 10');
  assert.equal(m.variantLabel(relic, null, 'radiant'), 'Radiante');
  assert.equal(m.variantLabel(mod, 0, 'regular', true), '');
});

test('nunca mezcla rangos: Serration de 2 pl (rango 1) y de 25 pl (rango 10)', () => {
  const l = m.cleanOrders([raw('sell', 2, 1), raw('sell', 4, 0), raw('sell', 30, 10), raw('buy', 25, 10), raw('buy', 1, 0), raw('sell', 1, 0, 'offline')]);
  assert.deepEqual([m.quote(l, mod, 0, 'regular').sell, m.quote(l, mod, 0, 'regular').buy], [4, 1]);
  assert.deepEqual([m.quote(l, mod, 10, 'regular').sell, m.quote(l, mod, 10, 'regular').buy], [30, 25]);
  assert.deepEqual(m.breakdown(l, mod).map(r => [r.ref, r.sell, r.buy, r.n]), [['serration', 4, 1, 1], ['serration@1', 2, null, 1], ['serration@10', 30, 25, 1]]);
});
test('tampoco mezcla subtipos; una orden sin el dato es de la base', () => {
  const l = m.cleanOrders([raw('sell', 14, undefined, 'online', { subtype: 'intact' }), raw('sell', 40, undefined, 'online', { subtype: 'radiant' }), raw('sell', 12)]);
  assert.equal(m.quote(l, relic, null, 'intact').sell, 12);
  assert.equal(m.quote(l, relic, null, 'radiant').sell, 40);
  assert.equal(m.quote(l, relic, null, null).n, 3);
});
test('esculturas Ayatan: vacía y llena son dos cosas (datos reales de Ayatan Orta)', () => {
  const item = (slug, maxAmberStars, maxCyanStars) => m.slim({ id: slug, slug, tags: ['ayatan_sculpture'], maxAmberStars, maxCyanStars, i18n: { en: { name: 'Ayatan Orta Sculpture' } } });
  const orta = item('ayatan_orta_sculpture', 1, 3), ayr = item('ayatan_ayr_sculpture', undefined, 3), ref = 'ayatan_orta_sculpture';
  const o = (type, p, amberStars, cyanStars) => raw(type, p, undefined, 'ingame', { amberStars, cyanStars }), l = m.cleanOrders([o('sell', 2, 0, 0), o('sell', 4, 1, 3), o('sell', 3, 1, 2), o('buy', 3, 1, 3)]);
  assert.deepEqual([m.quote(l, orta, null, 'empty').sell, m.quote(l, orta, null, 'empty').buy, m.quote(l, orta, null, 'empty').n], [2, null, 1]);
  assert.deepEqual([m.quote(l, orta, null, 'full').sell, m.quote(l, orta, null, 'full').buy, m.quote(l, orta, null, 'full').n], [4, 3, 1]);
  assert.deepEqual(m.breakdown(l, orta).map(r => [r.sub, r.sell]), [['empty', 2], ['full', 4], ['partial', 3]]);
  assert.deepEqual([m.parseRef(ref, orta).sub, m.refOf(orta, null, 'full'), m.parseRef(ref + '@full', orta).sub], ['empty', ref + '@full', 'full']);
  assert.deepEqual([m.variantLabel(orta, null, 'full'), m.variantLabel(orta, null, 'empty')], ['Llena', 'Vacía']);
  assert.deepEqual(['empty', 'full'].map(s => m.topQuery(orta, null, s)), ['?amberStars=0&cyanStars=0', '?amberStars=1&cyanStars=3']);
  assert.deepEqual([m.topQuery(ayr, null, 'full'), m.topQuery(mod, 10, 'regular'), m.topQuery(set, null, null)], ['?cyanStars=3', '?rank=10&subtype=regular', '']);
  assert.equal(m.subOf(ayr, null, m.cleanOrder(o('sell', 9, undefined, 3)).a), 'full');
  assert.deepEqual(l.slice(0, 3).map(x => /"(.*)"/.exec(m.whisper(x, orta))[1]), ['Ayatan Orta Sculpture (empty)', 'Ayatan Orta Sculpture (filled)', 'Ayatan Orta Sculpture (1 amber, 2 cyan)']);
  const x = (d, median, amber_stars, cyan_stars) => ({ datetime: `2026-12-${d}T00:00:00.000+00:00`, median, wa_price: median, volume: 1, amber_stars, cyan_stars });
  const s = { statistics_closed: { '90days': [x(22, 4.5, 1, 3), x(22, 2, 0, 0), x(23, 5, 1, 3), x(23, 2, 0, 0)] } };
  assert.deepEqual([m.series(s, '90days', orta, null, 'full').map(p => p.p), m.series(s, '90days', orta, null, 'empty').map(p => p.p)], [[4.5, 5], [2, 2]], 'un punto por día');
  const by = new Map([['i', orta]]);
  assert.deepEqual(m.hot(m.cleanOrders([o('sell', 2, 0, 0), o('sell', 4, 1, 3), o('sell', 3, 1, 2)].map(q => ({ ...q, itemId: 'i' }))), by).map(h => [h.ref, h.sell]), [[ref + '@full', 4], [ref, 2]]);
});
test('lo que llega mal se descarta', () => {
  assert.deepEqual(m.cleanOrders(undefined), []);
  assert.deepEqual(m.cleanOrders([null, {}, raw('sell', 0), raw('sell', 'x'), raw('otro', 5), { ...raw('sell', 5), visible: false }, { ...raw('sell', 5), user: null }]), []);
});
test('por lote: el precio de la API es de todo el lote y se compara por unidad', () => {
  const l = m.cleanOrders([raw('buy', 300, 5, 'ingame', { perTrade: 6, quantity: 6 }), raw('buy', 85, 5), raw('sell', 115, 5), raw('sell', 600, 5, 'online', { perTrade: 6, quantity: 6 })]);
  const q = m.quote(l, arcane, 5);
  assert.deepEqual([q.buy, q.sell, q.u], [85, 100, [[115, 1]]]);
  assert.equal(m.whisper(l[0], arcane), '/w Ana Hi! I want to sell: 6 x "Arcane Energize (rank 5)" for 300 platinum. (warframe.market)');
  assert.equal(m.cleanOrder(raw('sell', 15, undefined, 'ingame', { perTrade: 6 })).p, 2.5);
});
test('orden: precio, luego en el juego, luego reputación', () => {
  const o = (p, st, rep) => ({ t: 'sell', p, st, rep });
  assert.deepEqual(m.sorted([o(5, 'online', 9), o(5, 'ingame', 1), o(4, 'offline', 0), o(5, 'ingame', 7)], 'sell').map(x => [x.p, x.st, x.rep]), [[4, 'offline', 0], [5, 'ingame', 7], [5, 'ingame', 1], [5, 'online', 9]]);
});

test('mensaje igual al de warframe.market', () => {
  const o = (type, p, r, s, name = 'Ana') => m.cleanOrder({ type, platinum: p, rank: r, subtype: s, user: { ingameName: name, status: 'ingame' } });
  assert.equal(m.whisper(o('sell', 4, 0, 'regular'), mod), '/w Ana Hi! I want to buy: "Serration (rank 0)" for 4 platinum. (warframe.market)');
  assert.equal(m.whisper(o('buy', 88, 5), arcane), '/w Ana Hi! I want to sell: "Arcane Energize (rank 5)" for 88 platinum. (warframe.market)');
  assert.equal(m.whisper(o('sell', 45), set), '/w Ana Hi! I want to buy: "Mag Prime Set" for 45 platinum. (warframe.market)');
  assert.equal(m.whisper(o('sell', 9, undefined, 'radiant'), relic), '/w Ana Hi! I want to buy: "Axi L4 Relic (radiant)" for 9 platinum. (warframe.market)');
  assert.ok(!/[\r\n]/.test(m.whisper(o('sell', 4, 0, 'regular', 'Ana\r\n/leave'), mod)), 'un nombre no puede meter otra línea en el chat');
});

test('set o piezas', () => {
  assert.equal(m.costOf([[5, 1], [7, 3]], 2), 12);
  assert.equal(m.costOf([[5, 1]], 2), null);
  assert.equal(m.costOf(undefined, 1), null);
  assert.deepEqual(m.setOrParts(45, [10, 20, 30]), { best: 'set', sum: 60, missing: 0, diff: 15 });
  assert.equal(m.setOrParts(45, [10, 20]).best, 'parts');
  assert.equal(m.setOrParts(30, [10, 20]).best, 'same');
  assert.deepEqual(m.setOrParts(45, [10, null]), { best: null, sum: null, missing: 1, diff: null });
  assert.equal(m.setOrParts(null, [10]).best, null);
});

test('lo que se mueve: junta por objeto y variante, no por objeto', () => {
  const by = new Map([['a', { ...arcane, id: 'a' }], ['b', { ...set, id: 'b' }]]);
  const l = m.cleanOrders([['a', 'sell', 110, 5], ['a', 'buy', 88, 5], ['a', 'sell', 7, 0], ['b', 'sell', 45], ['b', 'sell', 40], ['b', 'sell', 50], ['zz', 'sell', 1]].map(([itemId, t, p, r]) => raw(t, p, r, 'ingame', { itemId })));
  assert.deepEqual(m.hot(l, by).map(h => [h.ref, h.sell, h.buy]), [['mag_prime_set', 40, null], ['arcane_energize@5', 110, 88], ['arcane_energize', 7, null]]);
});

test('historial de ventas por rango', () => {
  const x = (d, median, mod_rank, volume) => ({ datetime: `2026-12-${d}T00:00:00.000+00:00`, median, wa_price: median, volume, mod_rank });
  const s = { statistics_closed: { '90days': [x(22, 30, 10, 2), x(21, 3, 0, 5), x(20, 26, 10, 2), x('10', 90, 10, 9)] } }, now = Date.parse('2026-12-23T00:00:00Z');
  const max = m.series(s, '90days', mod, 10, 'regular');
  assert.deepEqual(max.map(p => p.p), [90, 26, 30]);
  assert.deepEqual(m.average(max, 7, now), { n: 4, p: 28 });
  assert.deepEqual(m.series(s, '90days', mod, 0, 'regular').map(p => p.p), [3]);
  assert.deepEqual(m.series({}, '48hours', mod, 0, 'regular'), []);
  assert.deepEqual(m.average([], 7), { n: 0, p: null });
});

/* ---------- la fila ---------- */
function clock() { let t = 0; return { now: () => t, sleep: async ms => { t += ms; }, tick: ms => { t += ms; } }; }
test('fila: en orden y nunca más de 3 por segundo', async () => {
  const c = clock(), at = [], q = m.createQueue({ sleep: c.sleep, now: c.now });
  const r = await Promise.all([1, 2, 3, 4, 5, 6, 7].map(k => q.add('k' + k, async () => { at.push(c.now()); c.tick(k * 60); return k; })));
  assert.deepEqual(r, [1, 2, 3, 4, 5, 6, 7]);
  for (const t of at) assert.ok(at.filter(x => x >= t && x < t + 1000).length <= 3, at.join());
  assert.equal(q.size, 0);
});
test('fila: lo que nadie espera no se pide, y lo repetido se pide una vez', async () => {
  const c = clock(), done = [], q = m.createQueue({ sleep: c.sleep, now: c.now });
  let open = true;
  const a = q.add('a', async () => { done.push('a'); open = false; });
  const b = q.add('b', async () => { done.push('b'); }, () => open), b2 = assert.rejects(b, { message: m.GONE });
  const d1 = q.add('d', async () => { done.push('d'); return 7; }, () => open), d2 = q.add('d', async () => { done.push('otra'); });
  await a; await b2;
  assert.deepEqual([await d1, await d2], [7, 7], 'si alguien más la espera, sí se pide');
  assert.deepEqual(done, ['a', 'd']);
});
test('fila: con 429 espera y repite; con otro error, no', async () => {
  const c = clock(), q = m.createQueue({ sleep: c.sleep, now: c.now });
  let n = 0;
  assert.equal(await q.add('x', async () => { if (++n < 3) throw new Error('https://api.warframe.market/v2/items: status code 429'); return 'ya'; }), 'ya');
  assert.ok(c.now() >= 6000);
  n = 0; await assert.rejects(q.add('y', async () => { n++; throw new Error('warframe.market respondió 429'); })); assert.equal(n, 4);
  c.tick(30000);
  n = 0; await assert.rejects(q.add('z', async () => { n++; throw new Error('status code 404'); })); assert.equal(n, 1);
  assert.equal(await q.add('w', async () => 1), 1, 'la fila sigue después de una falla');
});

test('fila: si el servidor sigue diciendo «espera», lo demás falla al instante un rato', async () => {
  const c = clock(), q = m.createQueue({ sleep: c.sleep, now: c.now });
  let n = 0;
  const full = async () => { n++; throw new Error('warframe.market respondió 429'); }, all = Array.from({ length: 13 }, (_, k) => assert.rejects(q.add('p' + k, full), /429/));
  await Promise.all(all);
  assert.equal(n, 4, 'solo la primera insiste');
  assert.ok(c.now() < 15000, `tardó ${c.now()} ms`);
  assert.equal(await q.add('fisura', async () => 9, undefined, true), 9, 'lo urgente sí hace un intento');
  assert.equal(await q.add('otra', async () => 1), 1, 'y si contesta, se acabó la espera');
  await assert.rejects(q.add('x', full)); n = 0;
  await assert.rejects(q.add('fisura', full, undefined, true)); assert.equal(n, 1, 'lo urgente no insiste');
  c.tick(30001); assert.equal(await q.add('y', async () => 2), 2, 'pasado el rato se vuelve a pedir');
});
test('fila: si atrasan el reloj de la PC, nadie espera a la hora de antes', async () => {
  for (const back of [3 * 36e5, 365 * 864e5]) {
    let t = 2 * back, waited = 0; const at = [], q = m.createQueue({ now: () => t, sleep: async ms => { t += ms; waited += ms; assert.ok(waited < 60000, 'la fila se quedó congelada'); } }), one = k => q.add(k, async () => { at.push(t); });
    await one('a'); t -= back; await one('b'); await one('c');
    assert.ok(waited <= 1000, `esperó ${waited} ms`); assert.ok(at[2] - at[1] >= 350, 'sigue el ritmo de siempre');
    // Lo mismo con la pausa que pidió el servidor: dura lo que dura, no hasta una hora que ya no es.
    const full = async () => { throw new Error('warframe.market respondió 429'); }; waited = 0; await assert.rejects(q.add('x', full)); t -= back; await assert.rejects(q.add('y', async () => 1), /429/); t += 30001; assert.equal(await q.add('z', async () => 1), 1);
  }
});
test('fila: la recompensa de una fisura va antes que lo que está formado', async () => {
  const c = clock(), done = [], q = m.createQueue({ sleep: c.sleep, now: c.now }), put = (k, first) => q.add(k, async () => { done.push(k); }, undefined, first);
  await Promise.all([put('a'), put('b'), put('c'), put('f1', true), put('f2', true), put('c', true)]);
  assert.deepEqual(done, ['a', 'f1', 'f2', 'c', 'b']);
});

/* ---------- la lista cerrada de rutas: la de Rust se prueba con cargo test y los mismos ejemplos ---------- */
test('dev_server.py deja pasar lo mismo que el programa', t => {
  const root = fileURLToPath(new URL('.', import.meta.url)), py = 'import json,sys\nsys.dont_write_bytecode=True\nsys.path.insert(0,sys.argv[1])\nfrom dev_server import wfm_ok\nprint(json.dumps([wfm_ok(p) for p in json.load(sys.stdin)]))';
  const { ok, bad } = JSON.parse(fs.readFileSync(root + 'fixtures/wfm-paths.json', 'utf8'));
  let out;
  try { out = execFileSync('py', ['-3.11', '-c', py, root], { input: JSON.stringify([...ok, ...bad]), windowsHide: true, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] }); } catch { return t.skip('sin Python 3.11'); }
  assert.deepEqual(JSON.parse(out), [...ok.map(() => true), ...bad.map(() => false)]);
});
