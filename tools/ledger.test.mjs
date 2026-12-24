// Historial de comercio: guardar, inventario, resúmenes, archivo CSV y lector de EE.log.
import test from 'node:test';
import assert from 'node:assert/strict';

const T0 = Date.UTC(2026, 11, 10, 18);
const old = { version: 1, items: {}, settings: { mr: 5 }, stock: { '/p/a': 3, '/p/b': 2 }, mods: { '/m': 1, '/m@10': 2 }, relics: { 'Axi L4': 5 }, relicRef: { 'Axi L4': [0, 0, 2] },
  spare: [{ slug: 'mag_prime_set', n: 'Mag Prime Set', q: 2, img: 'mag.png' }, { slug: 'soma_prime_barrel', n: 'Soma Prime Barrel', q: 1 }],
  history: [{ t: T0, n: 'Soma Prime Barrel', to: 'spare', slug: 'soma_prime_barrel' }, { t: T0 + 1, n: 'Soma Prime Barrel', to: 'spare', slug: 'soma_prime_barrel' }, { t: T0 + 2, n: 'Soma Prime Barrel', to: 'spare', slug: 'soma_prime_barrel' }, { t: T0 + 3, n: 'Forma', to: 'stock' }] };
const mem = new Map([['alphafang.v1', JSON.stringify(old)]]);
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const { store } = await import('../app/js/store.js');
const L = await import('../app/js/ledger-core.js');
const { tidy, isBlank, summary, parseBackup } = await import('../app/js/data-core.js');
const step = () => new Promise(r => setTimeout(r));
const spare = slug => store.data.spare.find(s => s.slug === slug)?.q || 0;
const snap = () => JSON.stringify([store.data.spare, store.data.stock, store.data.mods, store.data.relics, store.data.relicRef]);
const zone = async (tz, fn) => { const was = process.env.TZ; process.env.TZ = tz; try { await fn(); } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; } };
const mv = (t, k, n, x) => L.makeMove({ t: +new Date(t), k, n, ...x }, Infinity);

/* ---------- guardar ---------- */
test('datos de una versión anterior: sin historial, y lo quizá vendido se propone sin contarlo doble', async () => {
  assert.equal(store.problem, null); assert.deepEqual(store.data.ledger, []); assert.equal(store.data.settings.mr, 5);
  const [x, ...more] = store.oldSales();
  assert.deepEqual([x.slug, x.q, more.length], ['soma_prime_barrel', 2, 0], 'mandó 3, queda 1 en la lista');
  const before = snap();
  assert.equal(store.addMove({ ...x, k: 'sell', q: 1, pl: 12 }, { inv: false }).dup, false);
  assert.equal(snap(), before, 'ya no estaba en la lista: no se descuenta otra vez');
  assert.ok(store.addMove({ ...x, k: 'sell', q: 1, pl: 12 }, { inv: false }).dup, 'confirmar dos veces la misma propuesta no la duplica');
  assert.deepEqual(store.oldSales().map(y => y.q), [1]);
  store.addMove({ ...store.oldSales()[0], k: 'sell', pl: 10 }, { inv: false });
  assert.deepEqual(store.oldSales(), []);
  assert.equal(store.data.ledger.length, 2);
  await step(); store.skipOldSales(); store.data.ledger = []; assert.deepEqual(store.oldSales(), [], 'se puede decir que no');
});
test('vender descuenta una sola vez: primero de la lista de venta y luego de lo suelto', () => {
  const id = L.newId(), a = store.addMove({ id, k: 'sell', slug: 'mag_prime_set', n: 'Mag Prime Set', q: 1, pl: 90 });
  assert.deepEqual([a.miss, a.dup, spare('mag_prime_set')], [0, false, 1]);
  assert.ok(store.addMove({ id, k: 'sell', slug: 'mag_prime_set', n: 'Mag Prime Set', q: 1, pl: 90 }).dup);
  assert.deepEqual([spare('mag_prime_set'), store.data.ledger.length], [1, 1]);
  const b = store.addMove({ k: 'sell', slug: 'soma_prime_barrel', u: '/p/a', n: 'Soma Prime Barrel', q: 3, pl: 30 });
  assert.deepEqual([b.miss, spare('soma_prime_barrel'), store.data.stock['/p/a']], [0, 0, 1]);
  const c = store.addMove({ k: 'sell', slug: 'x', u: '/p/a', n: 'X', q: 5, pl: 5 });
  assert.deepEqual([c.miss, store.data.stock['/p/a']], [4, undefined], 'lo que no había se dice y no queda en negativo');
});
test('borrar regresa justo lo descontado; deshacer vuelve todo junto', async () => {
  await step();
  const m = store.data.ledger.find(x => x.slug === 'soma_prime_barrel'), before = snap(), n = store.data.ledger.length;
  assert.ok(store.removeMove(m.id)); assert.deepEqual([spare('soma_prime_barrel'), store.data.stock['/p/a'], store.data.ledger.length], [1, 2, n - 1]);
  await step(); store.undoLast(); assert.deepEqual([snap(), store.data.ledger.length], [before, n]);
  assert.equal(store.removeMove('nada'), false);
  store.removeMove(store.data.ledger.find(x => x.slug === 'x').id); store.removeMove(m.id); assert.deepEqual([spare('soma_prime_barrel'), store.data.stock['/p/a']], [1, 3]);
});
test('editar: el precio no mueve inventario; la cantidad sí, sin contar doble', async () => {
  const m = store.data.ledger.find(x => x.slug === 'mag_prime_set'), before = snap();
  store.editMove(m.id, { pl: 95, who: 'Alguien', note: 'rápido' }); assert.equal(snap(), before);
  await step(); assert.equal(store.editMove(m.id, { q: 3, pl: 270 }).miss, 1); assert.equal(spare('mag_prime_set'), 0);
  await step(); store.editMove(m.id, { q: 1, pl: 95 }); assert.equal(spare('mag_prime_set'), 1);
  await step(); store.undoLast(); assert.equal(spare('mag_prime_set'), 0); assert.equal(store.data.ledger.find(x => x.id === m.id).q, 3);
  store.editMove(m.id, { slug: 'otra_cosa', n: 'Otra cosa', q: 1 });
  const now = store.data.ledger.find(x => x.id === m.id); assert.deepEqual([now.n, now.img, now.inv, spare('mag_prime_set')], ['Otra cosa', undefined, undefined, 2], 'era otro objeto: el primero vuelve a su lista');
  assert.equal(store.editMove('nada', {}), null);
  assert.throws(() => store.editMove(m.id, { pl: 0 }), /platino/);
  store.removeMove(m.id);
});
test('mods por rango, reliquias por refinamiento y sets armados con piezas', () => {
  const start = snap();
  const a = store.addMove({ k: 'sell', slug: 'serration@10', u: '/m', n: 'Serration', q: 1, pl: 20 }); assert.deepEqual([a.move.rank, store.data.mods], [10, { '/m': 1, '/m@10': 1 }]);
  const b = store.addMove({ k: 'sell', slug: 'axi_l4_relic@radiant', n: 'Axi L4', q: 3, pl: 40 }); assert.deepEqual([b.miss, store.relicSplit('Axi L4')], [1, [3, 0, 0, 0]], 'no se venden intactas por radiantes');
  const c = store.addMove({ k: 'sell', slug: 'soma_prime_set', n: 'Soma Prime Set', q: 1, pl: 60, parts: [['/p/a', 1], ['/p/b', 2]] }); assert.deepEqual(store.data.stock, { '/p/a': 2 });
  for (const x of [a, b, c]) store.removeMove(x.move.id);
  assert.deepEqual(store.data.mods, { '/m': 1, '/m@10': 2 }); assert.deepEqual([store.relicSplit('Axi L4'), store.data.stock], [[3, 0, 0, 2], { '/p/a': 3, '/p/b': 2 }]); assert.equal(snap().length, start.length);
});
test('ducados: salen primero las sueltas; una compra solo suma si se pide, y al cambiar la cantidad crece igual', () => {
  const a = store.addMove({ k: 'ducats', slug: 'soma_prime_barrel', u: '/p/a', n: 'Soma Prime Barrel', q: 2, duc: 90 }); assert.deepEqual([store.data.stock['/p/a'], spare('soma_prime_barrel')], [1, 1]);
  const s = store.addMove({ k: 'spend', n: 'Primed Flow', duc: 350 }); assert.equal(s.move.inv, undefined);
  const b = store.addMove({ k: 'buy', n: 'Pieza', u: '/p/c', q: 1, pl: 8 }, { inv: [['stock', '/p/c', 1]] }); store.editMove(b.move.id, { q: 3 }); assert.equal(store.data.stock['/p/c'], 3);
  store.removeMove(b.move.id); assert.equal(store.data.stock['/p/c'], undefined);
  store.removeMove(a.move.id); store.removeMove(s.move.id); assert.equal(store.data.stock['/p/a'], 3);
});
test('corregir una compra que ya usaste mueve solo la diferencia', async () => {
  const buy = q => store.addMove({ k: 'buy', n: 'Pieza', u: '/p/z', q, pl: 8 }, { inv: [['stock', '/p/z', q]] }).move.id, left = () => store.data.stock['/p/z'] || 0;
  let id = buy(1); store.addQty('stock', '/p/z', -1); store.editMove(id, { q: 2 }); assert.equal(left(), 1, 'la que ya usaste no vuelve'); store.removeMove(id); assert.equal(left(), 0);
  id = buy(3); store.addQty('stock', '/p/z', -1); await step(); store.editMove(id, { q: 2 }); assert.equal(left(), 1); store.editMove(id, { pl: 9 }); assert.equal(left(), 1);
  await step(); store.undoLast(); assert.equal(left(), 2); store.removeMove(id); store.setQty('stock', '/p/z', 0);
});
test('corregir solo el precio de algo sin ref de Market conserva su rango y sus piezas', () => {
  const { move } = store.addMove({ k: 'sell', n: 'Mod raro', u: '/m/raro', img: 'x.png', rank: 5, pl: 5 }, { inv: false });
  const m = store.editMove(move.id, { slug: '', pl: 6 }).move; assert.deepEqual([m.rank, m.u, m.img, m.pl], [5, '/m/raro', 'x.png', 6]); store.removeMove(move.id);
});
test('lo que más ha dejado resta lo que costó; un total enorme se dice como tal', () => {
  const l = L.top([mv(T0, 'sell', 'Caro', { pl: 110 }), mv(T0, 'buy', 'Caro', { pl: 105 }), mv(T0, 'sell', 'Regalado', { pl: 60 }), mv(T0, 'buy', 'Solo comprado', { pl: 9 })]); assert.deepEqual(l.map(x => [x.n, x.net]), [['Regalado', 60], ['Caro', 5]]);
  for (const x of [{ k: 'sell', pl: 2e8 }, { k: 'spend', duc: 100000001 }]) assert.throws(() => L.makeMove({ n: 'A', ...x }), /máximo es 100,000,000/);
  assert.equal(L.makeMove({ n: 'A', k: 'sell', pl: 1e8 }).pl, 1e8);
});
test('lo que falta se dice con claridad', () => {
  for (const [x, re] of [[{}, /Elige qué fue/], [{ k: 'sell' }, /qué objeto/], [{ k: 'sell', n: 'A' }, /platino/], [{ k: 'sell', n: 'A', pl: 1.5 }, /platino/], [{ k: 'ducats', n: 'A', pl: 5 }, /ducados/], [{ k: 'sell', n: 'A', pl: 5, q: 0 }, /cantidad/], [{ k: 'sell', n: 'A', pl: 5, t: 'x' }, /fecha/], [{ k: 'sell', n: 'A', pl: 5, t: Date.now() + 9e8 }, /todavía/], [{ k: 'sell', n: 'A', pl: 5, rank: -1 }, /rango/]]) assert.throws(() => store.addMove(x), re, JSON.stringify(x));
  assert.equal(store.data.ledger.length, 0);
  assert.equal(L.makeMove({ k: 'sell', n: 'A', pl: 5, slug: 'vitality@10.atragraph', rank: 0 }).slug, 'vitality@atragraph');
  for (const e of ['k', 'n', 'q', 'pl', 'duc', 't', 'most', 'future', 'full', 'csv']) assert.throws(() => L.fail(e), x => !!L.TXT_EN[x.message], e);
});
test('respaldo: lo lleva y lo devuelve; lo dañado se quita sin perder lo demás', () => {
  store.addMove({ k: 'sell', n: 'A', pl: 5, who: 'Alguien' }, { inv: false });
  const text = store.export(), kept = structuredClone(store.data.ledger); store.data.ledger = []; store.import(text); assert.deepEqual(store.data.ledger, kept);
  assert.equal(summary(parseBackup(text)).moves, 1); assert.ok(!isBlank({ items: {}, ledger: kept }));
  const { data, lost } = tidy({ version: 1, items: {}, ledger: [kept[0], kept[0], { ...kept[0], pl: 9 }, null, { k: 'raro' }, { ...kept[0], id: 'z', inv: [['items', 'x', 1], ['spare', 'a', -1]], who: { a: 1 } }] });
  assert.equal(lost, 2); assert.equal(data.ledger.length, 3); assert.equal(new Set(data.ledger.map(m => m.id)).size, 3); assert.deepEqual(data.ledger.find(m => m.id === 'z').inv, [['spare', 'a', -1]]);
  assert.deepEqual(tidy({ version: 1, items: {}, ledger: 'x' }).data.ledger, []); assert.equal('moves' in summary({ version: 1, items: {} }), false);
  store.import(JSON.stringify(old)); assert.deepEqual([store.data.ledger, store.oldSales().length], [[], 1], 'un respaldo viejo se lee igual');
  store.import(JSON.stringify({ version: 1, items: {} }));
});

/* ---------- resúmenes ---------- */
test('totales: saldo, promedios y ducados', () => {
  const l = [mv('2026-12-01T10:00', 'sell', 'A', { q: 2, pl: 30 }), mv('2026-12-02T10:00', 'sell', 'B', { pl: 100 }), mv('2026-12-02T11:00', 'buy', 'A', { pl: 25 }), mv('2026-12-02T12:00', 'ducats', 'C', { q: 4, duc: 180 }), mv('2026-12-02T13:00', 'spend', 'D', { duc: 350 })];
  const s = L.totals(l); assert.deepEqual([s.n, s.sell, s.buy, s.net, s.each, s.avg, s.ducIn, s.ducOut, s.duc, s.traded], [5, { n: 2, q: 3, pl: 130 }, { n: 1, q: 1, pl: 25 }, 105, 43.3, 65, 180, 350, -170, 4]);
  assert.deepEqual([L.totals([]).each, L.totals([]).net], [null, 0]);
  assert.deepEqual(L.best(l).map(m => [m.n, m.each]), [['B', 100], ['A', 15]]);
  assert.deepEqual(L.top(l).map(x => [x.n, x.pl, x.spent, x.net]), [['B', 100, 0, 100], ['A', 30, 25, 5]]);
  assert.deepEqual([L.filter(l, { q: 'b' }).length, L.filter(l, { k: 'spend' }).length], [1, 1]);
});
test('lo que queda por vender usa solo precios ya vistos', () => {
  const v = L.stockValue([{ slug: 'a', q: 2 }, { slug: 'b', q: 1 }, { slug: 'c', q: 3 }], s => ({ a: { sell: 10.5, buy: 8, t: 5 }, b: { sell: null, buy: 4, t: 3 } })[s]);
  assert.deepEqual(v, { q: 6, pl: 21, fast: 20, noPrice: 2, noBuy: 1, t: 5 });
});
test('repartir un total da enteros que suman exacto', () => {
  assert.deepEqual(L.splitPl(100, [50, 30, 20]), [50, 30, 20]);
  for (const [t, w] of [[10, [1, 1, 1]], [24, [15, null]], [7, [0, 0, 0]], [2, [5, 5, 5]], [101, [3, 99, 1, null]]]) { const r = L.splitPl(t, w); assert.equal(r.reduce((a, x) => a + x, 0), t); assert.ok(r.every(x => Number.isInteger(x) && x >= (t >= w.length ? 1 : 0))); }
});
test('día, semana y mes en hora local, con cambios de horario', async () => {
  await zone('America/New_York', () => {
    const d = L.periodOf(+new Date(2026, 2, 8, 12)), f = L.periodOf(+new Date(2026, 10, 1, 12)); assert.deepEqual([(d.to - d.from) / 36e5, (f.to - f.from) / 36e5, d.key], [23, 25, '2026-03-08']);
    const w = L.periodOf(+new Date(2026, 10, 1, 23, 59), 'week'); assert.deepEqual([w.key, (w.to - w.from) / 36e5], ['2026-10-26', 169], 'el domingo cierra la semana que empezó el lunes');
    const l = [mv('2026-11-01T05:30:00Z', 'sell', 'A', { pl: 1 }), mv('2026-11-01T06:30:00Z', 'sell', 'A', { pl: 2 }), mv('2026-11-02T04:59:59Z', 'sell', 'A', { pl: 4 }), mv('2026-11-02T05:00:00Z', 'sell', 'A', { pl: 8 })];
    assert.deepEqual(L.periods(l, 'day').map(p => [p.key, p.net]), [['2026-11-02', 8], ['2026-11-01', 7]]);
    const back = L.fromCsv(L.toCsv(l)).moves; assert.deepEqual(back.map(m => m.t), L.sorted(l).map(m => m.t), 'la hora repetida no se confunde al exportar');
  });
  await zone('America/Santiago', () => {   // el cambio es a medianoche: ese día empieza a la 1:00
    const l = L.periods([], 'day', { now: +new Date(2026, 8, 8, 12), count: 5 }); assert.deepEqual(l.map(p => p.key), ['2026-09-08', '2026-09-07', '2026-09-06', '2026-09-05', '2026-09-04']);
    for (let i = 1; i < l.length; i++) assert.equal(l[i].to, l[i - 1].from); assert.equal((l[2].to - l[2].from) / 36e5, 23);
  });
  await zone('America/Mexico_City', () => {
    const l = [mv('2026-12-31T23:59', 'sell', 'A', { pl: 1 }), mv('2027-01-01T00:00', 'sell', 'A', { pl: 2 })];
    assert.deepEqual(L.periods(l, 'month').map(p => [p.key, p.net]), [['2027-01', 2], ['2026-12', 1]]); assert.deepEqual(L.periods(l, 'week').map(p => [p.key, p.net]), [['2026-12-28', 3]]);
    assert.deepEqual(L.periods(l, 'month', { now: +new Date(2027, 1, 5), count: 3 }).map(p => [p.key, p.n]), [['2027-02', 0], ['2027-01', 1], ['2026-12', 1]]);
  });
});

/* ---------- archivo ---------- */
test('CSV: nada se vuelve fórmula y regresa igual', () => {
  const nasty = ['=1+1', '+52', '-ONG-.FxN', '@x', "'=ya", "'hola", 'a "b", c;d', '＝1', 'normal'];
  const l = nasty.map((s, i) => mv(T0 + i * 1000, 'sell', s, { pl: i + 1, who: s, note: s })), text = L.toCsv(l);
  for (const cell of text.replace(/^\ufeff/, '').split(/\r\n/).flatMap(r => r.match(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g) || [])) assert.ok(!/^"?[=+\-@＝]/.test(cell), cell);
  for (const opt of [{}, { sep: ';' }, { lang: 'en' }, { lang: 'en', sep: '\t' }]) { const r = L.fromCsv(L.toCsv(l, opt)); assert.deepEqual(r.bad, []); assert.deepEqual(r.moves, L.sorted(l)); }
});
test('importar lo exportado no duplica, ni aunque se borre la columna id', () => {
  store.data.ledger = []; for (let i = 0; i < 4; i++) store.addMove({ k: i % 2 ? 'ducats' : 'sell', n: 'A', slug: 'serration@10', pl: 5, duc: 15, t: T0 }, { inv: false });
  const inv = snap(), text = L.toCsv(store.data.ledger); assert.deepEqual(store.importMoves(text), { added: 0, same: 4, bad: [] });
  const noId = text.replace(/^\ufeff/, '').split('\r\n').map(r => r.replace(/^[^,]*,/, '')).join('\r\n'); assert.deepEqual(store.importMoves(noId), { added: 0, same: 4, bad: [] });
  const keep = store.data.ledger; store.data.ledger = keep.slice(0, 1); assert.equal(store.importMoves(noId).added, 3); store.data.ledger = [];
  assert.equal(store.importMoves(text).added, 4); assert.deepEqual([store.data.ledger, snap()], [keep, inv]); assert.equal(store.importMoves(text).added, 0);
});
test('CSV retocado en una hoja de cálculo: se lee lo claro y se dice lo dudoso', () => {
  const r = L.fromCsv('Tipo;Objeto;Fecha;Platino total;Cantidad\r\nVenta;A;24/12/2025 10:35;1,250;2\r\nventa;B;03/04/2025;5;1\r\nregalo;C;2025-01-01;5;1\r\nventa;D;2025-02-30;5;1\r\ncompra;E;2025-01-01;;1\r\n');
  assert.deepEqual([r.moves.length, r.moves[0].pl, r.moves[0].q, new Date(r.moves[0].t).getDate()], [1, 1250, 2, 24]); assert.deepEqual(r.bad.map(b => b.line), [3, 4, 5, 6]);
  for (const x of ['', 'hola', 'a,b\n1,2', '{"version":1}']) assert.throws(() => L.fromCsv(x), /no es un historial/);
});

/* ---------- EE.log ---------- */
const HEAD = '0.101 Sys [Diag]: Current time: Wed Sep 23 15:19:26 2026 [UTC: Wed Sep 23 21:19:26 2026]\n2.785 Sys [Info]: Using language: _en\n';
const ask = (s, give, who, get) => `${s} Script [Info]: Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade? You are offering:\n\n${give.join('\n')}\n\n\nand will receive from ${who}\ue000 the following:\n\n${get.join('\n')}, title= leftItem=/Menu/Confirm_Item_Ok, rightItem=/Menu/Confirm_Item_Cancel)\n`;
const okay = s => `${s} Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was successful!, title= leftItem=/Menu/Confirm_Item_Ok)\n`;
const read = (text, r = L.createTradeReader({ now: () => T0 })) => text.split('\n').map(l => r.feed(l)).filter(Boolean);
test('EE.log: propone la venta terminada, con hora, persona y platino', () => {
  const [x, ...more] = read(HEAD + ask('793.432', ['Alternox Prime Blueprint'], '-ONG-.FxN', ['Platinum x 24']).replace(/\n/g, '\r\n') + okay('797.879')); assert.equal(more.length, 0);
  assert.deepEqual([x.k, x.pl, x.who, x.t], ['sell', 24, '-ONG-.FxN', Date.UTC(2026, 8, 23, 21, 19, 26) - 101 + 797879]);
  const before = store.data.ledger.length, [p] = L.proposals(x, n => ({ slug: 'alternox_prime_blueprint', u: '/a', n })); assert.equal(store.data.ledger.length, before, 'no guarda solo');
  assert.deepEqual([p.k, p.slug, p.q, p.pl], ['sell', 'alternox_prime_blueprint', 1, 24]);
  assert.equal(store.addMove(p, { inv: false }).dup, false); assert.ok(L.seen(store.data.ledger, x.key)); assert.ok(store.addMove(p).dup, 'leer el registro otra vez no lo repite');
});
test('EE.log: cancelado, fallido, a medias o escrito en el chat no cuenta', () => {
  const a = ask('100.0', ['Cosa'], 'Alguien', ['Platinum x 9']);
  for (const t of [a, okay('5.0'), a + '104.0 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was cancelled, title=)\n' + okay('106.0'), a + '104.0 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade failed., title=)\n' + okay('106.0'), a.split('\n').slice(0, 4).join('\n') + '\n' + okay('106.0'), a + okay('9999.0'), a + `105.0 Net [Info]: IRC in: PRIVMSG yo :${okay('105.0')}`, a + HEAD + okay('106.0')]) assert.deepEqual(read(HEAD + t), []);
  const l = read(a + ask('200.0', ['Real'], 'Otra', ['Platinum x 5']) + okay('205.0') + okay('206.0')); assert.deepEqual(l.map(x => [x.gave[0].n, x.pl, x.t]), [['Real', 5, T0]]);
});
test('EE.log: rangos, copias, reliquias, créditos y varias cosas con un solo precio', () => {
  const e = '\ue0a6', f = '\ue0cb', [x] = read(HEAD + ask('500.0', ['Platinum x 10'], 'P', ['Arcane Universal Fallout ' + e.repeat(5), '', 'Arcane Universal Fallout ' + e.repeat(5)]) + okay('505.0'));
  assert.deepEqual([x.k, x.pl, x.got], ['buy', 10, [{ n: 'Arcane Universal Fallout', q: 2, rank: 0, sub: null, doubt: false }]]);
  const [y] = read(HEAD + ask('1.0', ['Primed Flow (LEGENDARY RANK 10) x 2', 'Some Mod ' + f.repeat(3) + e.repeat(2), 'Axi A1 Relic (Radiant)', 'Melee Riven Mod (Veiled)'], 'P', ['Platinum x 1,250', 'Credits x 2,000']) + okay('2.0'));
  assert.deepEqual(y.gave.map(g => [g.n, g.q, g.rank, g.sub, g.doubt]), [['Primed Flow', 2, 10, null, false], ['Some Mod', 1, 3, null, true], ['Axi A1 Relic', 1, null, 'radiant', false], ['Melee Riven Mod (Veiled)', 1, null, null, false]]);
  assert.deepEqual([y.pl, y.credits], [1250, 2000]);
  const p = L.proposals(y, n => ({ slug: n.toLowerCase().replace(/[^a-z0-9]+/g, '_') })); assert.deepEqual(p.map(m => [m.slug, m.pl, m.share.total]).slice(0, 3), [['primed_flow@10', null, 1250], ['some_mod@3', null, 1250], ['axi_a1_relic@radiant', null, 1250]]);
  assert.throws(() => store.addMove(p[0]), /platino/, 'sin repartir el precio no se guarda');
  const [z] = read(HEAD + ask('1.0', ['A'], 'P', ['B']) + okay('2.0')); assert.deepEqual([z.k, L.proposals(z)], ['swap', []]);
});
test('EE.log en otro idioma: se sabe el idioma y no se adivina', () => {
  const r = L.createTradeReader(); read(HEAD.replace('_en', '_es') + '9.0 Script [Info]: Dialog.lua: Dialog::CreateOk(description=Otro texto, title=)\n', r); assert.equal(r.lang, 'es'); assert.ok(!L.LOG_LANGS.includes(r.lang));
});

/* ---------- 5,000 movimientos ---------- */
test('5,000 movimientos: todo responde rápido y cabe en el guardado', t => {
  const names = Array.from({ length: 300 }, (_, i) => `objeto_${i}`), raw = Array.from({ length: 5000 }, (_, i) => ({ id: 'm' + i, t: T0 - i * 7e6, k: L.KINDS[i % 4], n: `Objeto Prime ${i % 300}`, slug: names[i % 300], q: 1 + i % 3, pl: 5 + i % 90, duc: 15 + i % 85, who: `Persona${i % 50}`, note: i % 5 ? '' : 'nota de prueba' }));
  const time = (what, most, fn) => { const a = performance.now(), v = fn(), ms = performance.now() - a; t.diagnostic(`${what}: ${ms.toFixed(1)} ms`); assert.ok(ms < most, `${what}: ${ms}`); return v; };
  store.data.ledger = time('revisar al abrir', 500, () => L.tidyLedger(raw)).list; assert.equal(store.data.ledger.length, 5000);
  time('guardar uno', 300, () => store.addMove({ k: 'sell', n: 'Uno', pl: 5 })); time('totales', 60, () => L.totals(store.data.ledger)); time('por día', 200, () => L.periods(store.data.ledger, 'day'));
  time('por semana', 200, () => L.periods(store.data.ledger, 'week')); time('por mes', 200, () => L.periods(store.data.ledger, 'month', { now: T0, count: 12 })); time('lo que más dejó', 100, () => L.top(store.data.ledger)); time('buscar', 200, () => L.filter(store.data.ledger, { q: 'prime 29' }));
  const text = time('exportar', 600, () => L.toCsv(store.data.ledger)); assert.equal(time('importar repetido', 1000, () => store.importMoves(text)).same, 5001);
  store.data.ledger = []; assert.equal(time('importar todo', 1500, () => store.importMoves(text)).added, 5001);
  const kb = Math.round(mem.get('alphafang.v1').length / 1024); t.diagnostic(`guardado: ${kb} KB`); assert.ok(kb < 2048);
  assert.throws(() => L.fromCsv(text.replace(/\r\nm/g, '\r\nq'), Array.from({ length: 5000 }, (_, i) => raw[i])), /10,000/);
});

test('sin contar doble: se nota lo que ya anotaste a mano', () => {
  const p = { k: 'sell', t: T0, n: 'Lex Prime Barrel', slug: 'lex_prime_barrel', q: 1, pl: 25, src: 'log:a:0' }, m = { id: 'x', k: 'sell', t: T0 + 36e5, n: 'Cañón de Lex Prime', slug: 'lex_prime_barrel', q: 1, pl: 25 };
  assert.equal(L.twinOf([m], p), m); assert.equal(L.twinOf([{ ...m, slug: undefined, n: 'lex prime barrel' }], p)?.id, 'x', 'también si lo escribiste sin elegirlo');
  for (const o of [{ k: 'buy' }, { q: 2 }, { pl: 24 }, { slug: 'lex_prime_stock' }, { t: T0 - 11 * 6e4 }, { t: T0 + 13 * 36e5 }, { src: 'log:b:0' }]) assert.equal(L.twinOf([{ ...m, ...o }], p), undefined, JSON.stringify(o));
  assert.ok(L.twinOf([{ ...m, pl: 9 }], { ...p, pl: null }), 'si fueron varias cosas, el precio de cada una no se sabe');
});
test('lo apartado en una meta: se desmarca, se descuenta y se puede deshacer', async () => {
  const d = { items: { r: { st: 'want', parts: { p1: true, p2: true } }, s: { st: 'none', parts: { p1: true } }, o: { st: 'owned', parts: { p1: true } } }, stock: {}, spare: [] };
  const of = [{ i: 'o', n: 'O', u: 'p1', q: 1 }, { i: 'r', n: 'R', u: 'p1', q: 1 }, { i: 's', n: 'S', u: 'p1', q: 1 }, { i: 'r', n: 'R', u: 'p2', q: 2 }], one = (x = {}) => ({ k: 'sell', q: 1, u: 'p1', ...x }), ids = F => F.marks.map(x => x.i + x.u);
  assert.equal(L.planInv(d, one()).miss, 1);
  let F = L.toFree(d, one(), of); assert.deepEqual([ids(F), F.plan], [['sp1'], { inv: [['stock', 'p1', -1]], miss: 0 }], 'primero la que ninguna meta pide');
  F = L.toFree(d, one({ q: 3 }), of); assert.deepEqual([ids(F), F.plan.miss], [['sp1', 'rp1'], 1], 'lo de un objeto que ya tienes no cuenta');
  assert.deepEqual(L.toFree({ ...d, stock: { p1: 1 } }, one(), of).marks, [], 'si hay suelta, la meta no se toca');
  F = L.toFree(d, { k: 'sell', q: 1, parts: [['p1', 1], ['p2', 2]] }, of); assert.deepEqual([ids(F), F.plan], [['sp1', 'rp2'], { inv: [['stock', 'p1', -1], ['stock', 'p2', -2]], miss: 0 }]);
  assert.deepEqual(L.toFree(d, { k: 'sell', q: 1, parts: [['p1', 1], ['p9', 1]] }, of).marks, [], 'un set a medias no desmarca nada');
  assert.deepEqual(L.toFree(d, one({ k: 'buy' }), of), { marks: [], plan: { inv: [], miss: 0 } });
});
test('reconoce un Riven tuyo por su nombre en el registro', () => {
  const mine = [{ weapon: 'torid', name: 'Visi-critatox' }, null, { weapon: 'rubico', name: '' }];
  assert.ok(L.isMyRiven(mine, 'Torid Visi-critatox')); assert.ok(!L.isMyRiven(mine, 'Rubico Visi-critatox')); assert.ok(!L.isMyRiven(mine, 'Rubico Prime Set')); assert.ok(!L.isMyRiven(undefined, 'Torid'));
});
