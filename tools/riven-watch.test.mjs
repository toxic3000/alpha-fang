// Vigilante de Rivens: condiciones, turnos, topes, fallas y avisos, con reloj y red de mentira. node --test tools/riven-watch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.window = globalThis;
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
mem.set('alphafang.lang', 'en');   // los avisos salen por el traductor de la app
const { makeData } = await import('../app/js/build-stats.js');
const { makeRivens, cleanAds, midStat, attrOf } = await import('../app/js/riven-core.js');
const c = await import('../app/js/riven-watch-core.js');
const { createWatch } = await import('../app/js/riven-watch.js');
const { store } = await import('../app/js/store.js');
const { t: tr } = await import('../app/js/i18n.js');
const { tidy, parseBackup } = await import('../app/js/data-core.js');

const json = n => JSON.parse(readFileSync(new URL(`../app/data/${n}.json`, import.meta.url), 'utf8'));
const raw = Object.fromEntries(['catalog', 'stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'].map(n => [n, json(n)]));
const R = makeRivens(raw, makeData(raw)), MIN = 6e4, H = 60 * MIN, T0 = Date.parse('2026-12-24T18:00:00Z');
const CD = 'critical_damage', CC = 'critical_chance', MS = 'multishot', DMG = 'base_damage_/_melee_damage', TOX = 'toxin_damage', ZOOM = 'zoom', SC = 'status_chance', AMMO = 'ammo_maximum';
const hex = n => n.toString(16).padStart(24, '0');
/** Un anuncio como los manda Market, con tiradas medias. */
function ad(n, o = {}) {
  const w = R.weapon(o.weapon || 'torid'), pos = o.pos || [CD, MS, CC], neg = o.neg === undefined ? ZOOM : o.neg, shape = `${pos.length}+${neg ? 1 : 0}`;
  const at = (k, good) => { const { v } = midStat(attrOf(w, k, R), shape, good, w, R); return { url_name: k, positive: good, value: good ? v : -Math.abs(v) }; };
  return { id: hex(n), is_direct_sell: o.direct !== false, buyout_price: o.price === undefined ? 100 : o.price, starting_price: o.start ?? 10, top_bid: o.bid ?? null, visible: true, closed: false, private: false,
    owner: { ingame_name: o.owner || 'Tenno' + n, status: o.st || 'ingame', reputation: 3 },
    item: { type: 'riven', weapon_url_name: w.slug, mod_rank: 8, re_rolls: o.rolls ?? 5, mastery_level: o.mr ?? 12, polarity: o.pol || 'madurai', name: 'visi-critatox', attributes: [...pos.map(k => at(k, true)), ...(neg ? [at(neg, false)] : [])] } };
}
const resp = l => ({ payload: { auctions: l } }), S = o => c.cleanSearch({ weapon: 'torid', ...o }), ok = (o, s) => c.fitsAd(cleanAds(resp([ad(1, o)]), R)[0], S(s));

test('condiciones: buenas, malas, precio, ciclos, polaridad, maestría y vendedor', () => {
  assert.ok(ok({}, {})); assert.ok(ok({}, { pos: [CD, MS] })); assert.ok(!ok({}, { pos: [CD, TOX] })); assert.ok(ok({}, { pos: [CD, TOX], need: 1 })); assert.ok(!ok({}, { pos: [CD, TOX, DMG], need: 2 })); assert.ok(ok({}, { pos: [CD, MS, TOX, DMG], need: 2 }));
  const neg = (mode, list, bare) => ({ neg: { mode, list, bare } });
  assert.ok(!ok({}, neg('none'))); assert.ok(ok({ neg: null }, neg('none')));
  assert.ok(ok({}, neg('ok', [ZOOM]))); assert.ok(!ok({}, neg('ok', [SC]))); assert.ok(ok({ neg: null }, neg('ok', [ZOOM]))); assert.ok(!ok({ neg: null }, neg('ok', [ZOOM], false)));
  assert.ok(!ok({}, neg('ban', [ZOOM]))); assert.ok(ok({}, neg('ban', [SC]))); assert.ok(ok({ neg: null }, neg('ban', [SC])));
  assert.ok(ok({}, { max: 100 })); assert.ok(!ok({}, { max: 99 })); assert.ok(ok({}, { rolls: 5 })); assert.ok(!ok({}, { rolls: 4 })); assert.ok(!ok({}, { pol: 'naramon' })); assert.ok(ok({}, { mr: 12 })); assert.ok(!ok({}, { mr: 11 }));
  assert.ok(!ok({ st: 'online' }, {})); assert.ok(ok({ st: 'online' }, { seller: 'online' })); assert.ok(!ok({ st: 'offline' }, { seller: 'online' })); assert.ok(ok({ st: 'offline' }, { seller: 'any' }));
  assert.ok(!ok({ direct: false, price: null, bid: 40 }, {})); assert.ok(ok({ direct: false, price: null, bid: 40 }, { direct: false, max: 50 })); assert.ok(!ok({ direct: false, price: null, bid: 60 }, { direct: false, max: 50 }));
  assert.ok(!ok({ weapon: 'boar' }, {}));
});
test('calificación mínima: la de riven-core, y un anuncio con números imposibles no pasa', () => {
  const good = ad(1), bad = ad(2, { pos: [ZOOM, AMMO], neg: null }), fake = ad(3); fake.item.attributes[0].value *= 9;
  const list = cleanAds(resp([good, bad, fake]), R), item = R.itemsOf('torid')[0], got = c.sift(list, S({ score: 60 }), R, item);
  assert.deepEqual(got.map(h => h.ad.id), [hex(1)]); assert.ok(got[0].score >= 60);
  assert.equal(c.sift(list, S({}), R, item).length, 3); assert.equal(c.sift(list, S({}), R, item)[0].score, null);
});
test('la consulta pide lo que Market sabe filtrar y siempre es una ruta permitida', () => {
  assert.equal(c.searchPath(S({ pos: [CD, DMG], neg: { mode: 'none' }, pol: 'madurai', rolls: 0, mr: 14 })), `v1/auctions/search?type=riven&weapon_url_name=torid&positive_stats=${CD},${DMG}&negative_stats=none&sort_by=price_asc&buyout_policy=direct&polarity=madurai&re_rolls_max=0&mastery_rank_max=14`);
  assert.ok(!c.searchPath(S({ pos: [CD, MS, CC], need: 2 })).includes('positive_stats'));
  assert.ok(c.searchPath(S({ neg: { mode: 'ok', list: [ZOOM], bare: false } })).includes('negative_stats=zoom')); assert.ok(!c.searchPath(S({ neg: { mode: 'ok', list: [ZOOM, SC], bare: false } })).includes('negative'));
  // Los mismos valores que acepta wfm_path_ok (main.rs)
  const rules = { type: /^riven$/, weapon_url_name: /^[a-z0-9_()-]{1,120}$/, positive_stats: /^[a-z0-9_/]+(,[a-z0-9_/]+){0,2}$/, negative_stats: /^[a-z0-9_/]+$/, sort_by: /^price_asc$/, buyout_policy: /^direct$/, polarity: /^(madurai|vazarin|naramon)$/, re_rolls_max: /^\d{1,4}$/, mastery_rank_max: /^\d{1,2}$/ };
  for (const w of R.list) for (const kv of c.searchPath(S({ weapon: w.slug, pos: [DMG, CD, MS], rolls: 1e9, mr: 1e9, pol: 'vazarin', neg: { mode: 'none' } })).split('?')[1].split('&')) { const [k, v] = kv.split('='); assert.match(v, rules[k], kv); }
});
test('formulario: dice qué está mal', () => {
  const f = o => c.checkSearch(S(o), R).map(e => e.field);
  assert.deepEqual(f({ pos: [CD, MS], need: 1 }), []); assert.deepEqual(f({ weapon: 'nada' }), ['weapon']); assert.deepEqual(f({ pos: ['reach'] }), ['pos']); assert.deepEqual(f({ pos: [CD, MS, CC, TOX] }), ['need']);
  assert.deepEqual(f({ neg: { mode: 'ban', list: [] } }), ['neg']); assert.deepEqual(f({ pos: [ZOOM], neg: { mode: 'ok', list: [ZOOM], bare: false } }), ['neg']); assert.deepEqual(f({ score: 70 }), []);
});
test('lo guardado o restaurado dañado se arregla', () => {
  assert.deepEqual(c.cleanWatch(null).list, []); assert.equal(c.cleanWatch({ list: 'x', runs: 3, told: {}, pend: 1 }).perHour, 6);
  const w = c.cleanWatch({ perHour: 999, list: [{ id: 'wa', weapon: 'torid&x=1' }, { id: '__proto__', weapon: 'torid' }, { id: 'wa', weapon: 'torid', max: -3, every: 1, pos: [CD, CD, '../x'], neg: { mode: 'z' }, seller: 'z' }, { id: 'wa', weapon: 'boar' }], runs: { wa: { next: 'x', seen: { [hex(1)]: [5, 1], x: [1, 1], [hex(2)]: 3 }, found: [{ id: hex(1), owner: 'a\nb', pos: [{ k: '<b>', v: 1 }] }, null] } } });
  assert.equal(w.perHour, 30); assert.equal(w.list.length, 1); assert.deepEqual([w.list[0].max, w.list[0].every, w.list[0].pos, w.list[0].neg.mode, w.list[0].seller], [null, 5, [CD], 'any', 'ingame']);
  assert.deepEqual([Object.keys(w.runs.wa.seen), w.runs.wa.found.length, w.runs.wa.found[0].owner, w.runs.wa.found[0].pos], [[hex(1)], 1, 'a b', []]);
  assert.equal(c.cleanWatch({ list: Array.from({ length: 40 }, (_, i) => ({ id: 'w' + i, weapon: 'torid' })) }).list.filter(s => s.on).length, 8);
  assert.deepEqual(c.cleanWatch(w), w);
});

/* ---------- el motor con reloj y red de mentira ---------- */
function lab({ box = { v: {} }, start = T0, answer = () => [], perHour } = {}) {
  const L = { box, t: start, asked: [], told: [], quiet: false, online: true, answer, saves: 0 };
  L.w = createWatch({
    data: { get: () => box.v, set: v => { box.v = v; }, save: () => { L.saves++; box.v = JSON.parse(JSON.stringify(box.v)); } },   // como al guardar y volver a abrir
    ask: async (path, alive) => { L.asked.push({ t: L.t, path }); const x = await L.answer(path, L.t, alive); if (x instanceof Error || typeof x === 'string') throw x; return Array.isArray(x) ? { data: resp(x), t: L.t, old: false } : x; },
    deliver: list => L.told.push(...list.map(x => ({ ...x, t: L.t }))), quiet: () => L.quiet, online: () => L.online, kit: async () => ({ R, item: s => R.itemsOf(s)[0] }), now: () => L.t, random: () => .5, every: () => () => {},
  });
  L.w.index(raw.catalog);
  L.go = async (ms, step = 15000) => { for (const end = L.t + ms; L.t < end;) { L.t += step; await L.w.tick(); } };
  L.add = async o => { const r = await L.w.save({ weapon: 'torid', ...o }); assert.ok(r.ok, JSON.stringify(r)); L.t += 1; return r.id; };
  if (perHour) L.w.setPerHour(perHour);
  return L;
}
const most = (asked, per = MIN) => Math.max(0, ...asked.map(a => asked.filter(b => b.t >= a.t && b.t < a.t + per).length));

test('no repite un anuncio; avisa si baja y no si sube o si la puja cambia', async () => {
  const L = lab({ answer: () => [ad(1, { price: L.p ?? 100 })] }); await L.add({ pos: [CD, MS] }); L.w.start();
  await L.go(H); assert.equal(L.told.length, 1); assert.equal(L.told[0].title, 'Riven de Torid por 100 pl'); assert.match(L.told[0].body, /mala: .* · vende Tenno1$/);
  L.p = 150; await L.go(30 * MIN); L.p = 100; await L.go(30 * MIN); assert.equal(L.told.length, 1);
  L.p = 80; await L.go(30 * MIN); assert.equal(L.told.length, 2); assert.equal(L.told[1].title, 'Bajó de precio: Riven de Torid por 80 pl'); assert.match(L.told[1].body, /^Antes: 100 pl · /);
  const f = L.w.list()[0].run; assert.deepEqual([f.found.length, f.found[0].k, f.found[0].from, f.fresh, f.n], [1, 'drop', 100, 1, 1]);
  L.answer = () => []; await L.go(20 * MIN); assert.equal(L.w.list()[0].run.found[0].gone, true);
  const B = lab({ answer: () => [ad(1, { direct: false, price: null, bid: B.b ?? 50 })] }); await B.add({ direct: false }); B.w.start(); await B.go(20 * MIN); B.b = 30; await B.go(30 * MIN);
  assert.deepEqual(B.told.map(x => x.title), ['Riven de Torid en subasta: va en 50 pl']);
});
test('uso normal: pocas consultas, por turnos y cada quien a su intervalo', async () => {
  const L = lab(); for (let i = 0; i < 8; i++) await L.add({ max: 10 + i }); L.w.start();
  await L.go(3 * H); assert.ok(L.asked[0].t - T0 >= 45000); assert.ok(L.asked.length <= 3 * 60 / 10 * 8, String(L.asked.length)); assert.ok(L.asked.length > 100); assert.ok(most(L.asked) <= 2);
  const by = Map.groupBy(L.asked, a => a.path); assert.equal(by.size, 1);   // el precio no viaja a Market: lo separa la app
  const F = lab(); for (const m of [1, 2, 3]) await F.add({ mr: m, every: 5 }); F.w.start(); await F.go(2 * H);
  for (const l of Map.groupBy(F.asked, a => a.path).values()) for (let i = 1; i < l.length; i++) assert.ok(l[i].t - l[i - 1].t >= 5 * MIN);
});
test('tope de activas y de guardadas', async () => {
  const L = lab(); const ids = []; for (let i = 0; i < 8; i++) ids.push(await L.add({}));
  const r = await L.w.save({ weapon: 'torid' }); assert.equal(r.ok, false); assert.equal(r.errs[0].field, 'list');
  const off = await L.add({ on: false }); assert.equal(L.w.toggle(off, true).ok, false); L.w.toggle(ids[0], false); assert.equal(L.w.toggle(off, true).ok, true);
  for (let i = 9; i < 30; i++) await L.add({ on: false }); assert.equal((await L.w.save({ weapon: 'torid', on: false })).ok, false);
  const x = L.w.remove(ids[3]); assert.equal(L.w.list().length, 29); assert.equal(L.w.restore(x), true); assert.equal(L.w.list()[3].id, ids[3]);
});
test('429: espera cada vez más, también tras reiniciar, y vuelve a lo normal', async () => {
  const L = lab({ answer: () => 'https://api.warframe.market/…: status code 429' }); for (const mr of [1, 2, 3]) await L.add({ mr }); L.w.start();
  await L.go(3 * H); const gaps = L.asked.slice(1).map((a, i) => Math.floor((a.t - L.asked[i].t) / MIN)); assert.deepEqual(gaps.slice(0, 5), [2, 4, 9, 17, 35]); assert.equal(L.w.status().state, 'wait');
  assert.equal(new Set(L.asked.slice(0, 3).map(a => a.path)).size, 3);   // no insiste con la misma
  const n = L.asked.length, M = lab({ box: L.box, start: L.t }); M.w.start(); await M.go(5 * MIN); assert.equal(M.asked.length, 0); await M.go(75 * MIN); assert.ok(M.asked.length > 0); assert.equal(M.w.status().state, 'idle'); assert.ok(n < 9);
  // Lo que devuelve market.js cuando falla y tiene algo guardado: no se toma por nuevo.
  const O = lab({ answer: () => ({ data: resp([ad(1)]), t: T0 - H, old: true }) }); await O.add({}); O.w.start(); await O.go(2 * MIN); assert.equal(O.told.length, 0); assert.equal(O.w.status().state, 'retry');
});
test('nunca pasa de 10 por minuto, contando los reintentos escondidos de la fila y lo que se busca a mano', async () => {
  const real = []; let k = 0;
  const L = lab({ answer: async () => { for (const s of [0, 2, 6, 14]) real.push({ t: L.t + s * 1000 }); return k++ % 2 ? [] : new Error('respondió 429'); } });
  for (let i = 0; i < 8; i++) await L.add({ mr: i, every: 5 }); L.w.start(); await L.go(6 * H); assert.ok(most(real) <= 10, String(most(real)));
  const M = lab(); await M.add({}); M.w.start(); await M.go(45000 - 15000); M.w.noteAds(7); await M.go(45000); assert.equal(M.asked.length, 0); M.w.noteAds(3); assert.equal(M.w.adsRoom(), false); await M.go(2 * MIN); assert.equal(M.asked.length, 1);
});
test('sin internet no pregunta; al volver la red, de una en una', async () => {
  const L = lab(); for (let i = 0; i < 5; i++) await L.add({ mr: i }); L.online = false; L.w.start(); await L.go(H); assert.equal(L.asked.length, 0); assert.equal(L.w.status().state, 'offline');
  L.online = true; await L.go(5 * MIN); assert.equal(L.asked.length, 5); assert.ok(most(L.asked) <= 2);
});
test('al volver tras horas apagada o dormida: sin avalancha y un solo aviso', async () => {
  let n = 0; const fresh = () => Array.from({ length: 5 }, () => ad(++n)), L = lab({ answer: () => L.many ? fresh() : [] });
  for (let i = 0; i < 6; i++) await L.add({ mr: 12 + i }); L.w.start(); await L.go(20 * MIN);
  L.w.stop(); L.many = true; const M = lab({ box: L.box, start: L.t + 9 * H, answer: fresh }); M.w.start(); await M.go(8 * MIN);
  assert.equal(M.asked.length, 6); assert.ok(most(M.asked) <= 2); assert.equal(M.told.length, 1); assert.equal(M.told[0].title, '30 Rivens de los que buscas');
  // Dormida: el programa sigue ahí, pero el reloj salta.
  M.told.length = 0; M.asked.length = 0; M.t += 7 * H; await M.go(8 * MIN); assert.equal(M.asked.length, 6); assert.ok(most(M.asked) <= 2); assert.equal(M.told.length, 1);
});
test('silencio y cuenta máxima por hora', async () => {
  let n = 0; const L = lab({ perHour: 2, answer: () => { n++; return Array.from({ length: n }, (_, i) => ad(i + 1)); } }); await L.add({ every: 5 }); L.w.start();
  await L.go(58 * MIN); assert.equal(L.told.length, 2); await L.go(10 * MIN); assert.match(L.told[2].title, /^\d+ Rivens de los que buscas$/);
  for (const x of L.told) assert.ok(L.told.filter(y => y.t >= x.t && y.t < x.t + H).length <= 2);
  const Q = lab({ answer: () => [ad(1), ad(2)] }), id = await Q.add({}); Q.quiet = true; Q.w.start(); await Q.go(2 * H); assert.equal(Q.asked.length, 0); assert.equal(Q.w.status().state, 'quiet');
  assert.equal(Q.w.checkNow(id).ok, true); await Q.go(MIN); assert.equal(Q.asked.length, 1); assert.equal(Q.told.length, 0); assert.equal(Q.w.status().unseen, 2);
  Q.quiet = false; await Q.go(MIN); assert.equal(Q.told.length, 2); assert.equal(Q.w.seenAll(), 2); assert.equal(Q.w.status().unseen, 0);
});
test('lo que esperaba aviso y se vendió, no se avisa; un anuncio en dos búsquedas se avisa una vez', async () => {
  const L = lab({ perHour: 1, answer: () => L.l }); L.l = [ad(1)]; await L.add({ every: 5 }); L.w.start(); await L.go(2 * MIN); assert.equal(L.told.length, 1);
  L.l = [ad(2)]; await L.go(10 * MIN); L.l = []; await L.go(2 * H); assert.equal(L.told.length, 1);
  const D = lab({ answer: () => [ad(1)] }); await D.add({}); await D.add({ pos: [CD] }); D.w.start(); await D.go(30 * MIN); assert.equal(D.told.length, 1); assert.deepEqual(D.w.list().map(s => s.run.found.length), [1, 1]);
});
test('al terminar un silencio largo sale un solo aviso, como al volver de dormir', async () => {
  let n = 0; const L = lab({ answer: () => (L.many && n < 8 ? [ad(++n)] : []) }); for (let i = 0; i < 8; i++) await L.add({ mr: 12 + i, every: 5 }); L.w.start(); await L.go(20 * MIN); assert.equal(L.told.length, 0);
  L.quiet = true; await L.go(8 * H); L.many = true; L.asked.length = 0; L.quiet = false; await L.go(6 * MIN); assert.ok(L.asked.length >= 8); assert.ok(most(L.asked) <= 2);
  assert.deepEqual(L.told.map(x => x.title), ['8 Rivens de los que buscas']);
});
test('sin red: «Consultar ahora» sí prueba y la espera se quita al volver la conexión; la que pidió Market se respeta', async () => {
  const L = lab({ answer: () => new Error('Failed to fetch') }), id = await L.add({}); L.w.start(); await L.go(3 * H); assert.equal(L.w.status().state, 'retry');
  const until = L.w.status().until, n = L.asked.length; assert.equal(L.w.checkNow(id).ok, true); await L.go(MIN); assert.equal(L.asked.length, n + 1); assert.ok(L.w.status().until <= until, 'pedirlo a mano no alarga la espera');
  L.answer = () => []; await L.go(MIN); assert.equal(L.w.checkNow(id).ok, true); await L.go(MIN); assert.equal(L.w.status().state, 'idle');
  const N = lab({ answer: () => new Error('Failed to fetch') }); await N.add({}); N.w.start(); await N.go(3 * H); N.answer = () => []; const k = N.asked.length; N.w.netBack(); await N.go(12 * MIN); assert.ok(N.asked.length > k); assert.equal(N.w.status().state, 'idle');
  // Un 429 no tiene atajo, tampoco cuando market.js contesta con lo guardado y dice por qué.
  for (const answer of [() => 'https://api.warframe.market/…: status code 429', () => ({ data: resp([]), t: T0, old: true, why: 'warframe.market respondió 429' })]) {
    const B = lab({ answer }), b = await B.add({}); B.w.start(); await B.go(30 * MIN); assert.equal(B.w.status().state, 'wait'); const hold = B.w.status().until; B.w.netBack(); assert.deepEqual([B.w.status().until, B.w.checkNow(b)], [hold, { ok: false, why: 'wait' }]);
  }
});
test('al pausar, borrar o editar una búsqueda, su aviso pendiente lo da otra que también lo encontró', async () => {
  for (const act of ['pausa', 'borra', 'edita', 'las dos']) {
    const L = lab({ perHour: 1, answer: () => L.l }); L.l = [ad(1)]; await L.add({ every: 5 }); await L.add({ pos: [CD], every: 5 }); L.w.start(); await L.go(4 * MIN); assert.equal(L.told.length, 1);
    L.l = [ad(1), ad(2)]; await L.go(12 * MIN); assert.equal(L.told.length, 1, 'ya se usó el de esta hora'); const { sid } = L.box.v.pend[0], other = L.w.list().find(s => s.id !== sid).id;
    if (act === 'pausa') L.w.toggle(sid, false); else if (act === 'borra') L.w.remove(sid); else if (act === 'edita') await L.w.save({ ...L.w.list().find(s => s.id === sid), max: 5 }); else { L.w.toggle(other, false); L.w.toggle(sid, false); }
    await L.go(2 * H); assert.equal(L.told.length, act === 'las dos' ? 1 : 2, act); if (act !== 'las dos') assert.match(L.told[1].body, /Tenno2/);
  }
});
test('se detiene al cerrar, y lo que llegue después no cuenta', async () => {
  let done; const L = lab({ answer: () => new Promise(r => { done = r; }) }); await L.add({}); L.w.start(); L.t += MIN; const p = L.w.tick(); await new Promise(r => setTimeout(r)); assert.equal(L.w.status().state, 'asking');
  L.w.stop(); done([ad(1)]); await p; await L.go(H); assert.equal(L.asked.length, 1); assert.equal(L.told.length, 0); assert.equal(L.w.status().state, 'stopped'); assert.equal(L.w.list()[0].run.last, 0);
});
test('cambiarla mientras contesta descarta esa respuesta; otra arma empieza de cero', async () => {
  let done; const L = lab({ answer: () => new Promise(r => { done = r; }) }), id = await L.add({}); L.w.start(); L.t += MIN; const p = L.w.tick(); await new Promise(r => setTimeout(r));
  assert.ok((await L.w.save({ ...L.w.list()[0], max: 50 })).ok); done([ad(1)]); await p; assert.equal(L.w.list()[0].run.found.length, 0); assert.equal(L.told.length, 0);
  L.answer = () => [ad(2, { price: 40 })]; await L.go(2 * MIN); assert.equal(L.told.length, 1); await L.w.save({ ...L.w.list()[0], weapon: 'boar' }); assert.deepEqual([L.w.list()[0].id, L.w.list()[0].run.found.length], [id, 0]);
});
test('una búsqueda que Market rechaza no detiene a las demás; reloj hacia atrás', async () => {
  const L = lab({ answer: p => (p.includes('=boar') ? 'x: status code 400' : []) }); await L.add({ weapon: 'boar' }); await L.add({}); L.w.start(); await L.go(H);
  assert.equal(L.asked.filter(a => a.path.includes('=boar')).length, 1); assert.ok(L.asked.length >= 5); assert.equal(L.w.list()[0].run.err, 'bad');
  L.t -= 24 * H; const n = L.asked.length; await L.go(15 * MIN); assert.ok(L.asked.length > n);
});
test('frenado por Chromium a una vuelta por minuto, sigue atendiendo a todas', async () => {
  const L = lab(); for (let i = 0; i < 8; i++) await L.add({ mr: i, every: 5 }); L.w.start(); await L.go(2 * H, MIN);
  for (const l of Map.groupBy(L.asked, a => a.path).values()) for (let i = 1; i < l.length; i++) assert.ok(l[i].t - l[i - 1].t <= 9 * MIN);
});
test('lo de fábrica: guarda en store, entra en el respaldo y usa el silencio y la lista de Avisos', async () => {
  const sent = []; globalThis.Notification = class { static permission = 'granted'; constructor(title, o) { sent.push([title, o.body]); } };
  let t = T0; const w = createWatch({ ask: async () => ({ data: resp([ad(1)]), t, old: false }), kit: async () => ({ R, item: () => null }), now: () => t, random: () => 0, online: () => true, every: () => () => {} });
  w.index(raw.catalog); const { id } = await w.save({ weapon: 'torid', pos: [CD], score: 1 }); assert.equal(store.data.rivenWatch.list[0].weapon, 'torid'); w.start();
  store.setAlarms({ pause: T0 + H }); t += 2 * MIN; await w.tick(); assert.equal(w.status().state, 'quiet'); assert.equal(sent.length, 0);
  t += H; await w.tick(); t += MIN; await w.tick(); assert.equal(sent.length, 1); assert.equal(store.alarms().log[0].title, 'Riven de Torid por 100 pl');
  assert.deepEqual(sent[0], [tr(store.alarms().log[0].title), tr(store.alarms().log[0].body)]);
  for (const [es, en] of Object.entries(c.TXT_EN)) assert.deepEqual(es.match(/\{\d\}/g)?.sort(), en.match(/\{\d\}/g)?.sort(), es);
  const copy = store.export(); store.import(copy); assert.equal(w.list()[0].id, id); assert.equal(w.list()[0].run.found.length, 1); assert.equal(tidy(parseBackup(copy)).lost, 0);
});
