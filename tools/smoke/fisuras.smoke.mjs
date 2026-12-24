// El lector de EE.log con partidas simuladas: una pieza que se pide por pares cuenta una sola vez entre la fisura y el fin de misión,
// dos de verdad cuentan dos, deshacer sirve, y con el juego en otro idioma no se marca nada solo.
let sent = [];
export const fixtures = { '/eelog': () => { const e = sent; sent = []; return [true, 1024, e]; } };

export default async ({ window, document, lang, check, assert, $ }) => {
  const { store } = await import('../../app/js/store.js'), rw = await import('../../app/js/relics-rewards.js'), { loadCatalog, localizeCatalog } = await import('../../app/js/catalog.js'), { diary } = await import('../../app/js/diary.js');
  const KEYS = ['items', 'stock', 'history'], keep = structuredClone(KEYS.map(k => store.data[k])), eelog = store.setting('eelog');
  const catalog = await localizeCatalog(await loadCatalog()), es = (await (await fetch('data/names-es.json')).json()).n, all = catalog.relics.flatMap(r => r.r), en = x => x.en || x.n;
  const ank = catalog.items.find(i => en(i) === 'Ankyros Prime'), P = ank.parts.find(p => p.q === 2 && !p.res && all.some(w => w.u === p.u)), blade = P.u;
  const others = ['Vasto Prime Barrel', 'Lex Prime Receiver', 'Forma Blueprint'].map(n => all.find(w => en(w) === n)), braton = all.find(w => en(w) === 'Braton Prime Barrel');
  // El juego en el idioma contrario al de la app: se leen los dos.
  const said = u => (lang === 'en' ? es[u] : en(all.find(w => w.u === u))), line = (u, k = 0, pre = '') => [pre + said(u), .14 + k * .2, .45, .12, .02];
  const slow = [globalThis.setTimeout, globalThis.setInterval]; globalThis.setTimeout = (f, ms, ...a) => slow[0](f, ms >= 800 && ms <= 3000 ? ms / 60 : ms, ...a); globalThis.setInterval = (f, ms, ...a) => slow[1](f, ms === 2000 ? 15 : ms, ...a);
  const nap = (ms = 20) => new Promise(r => slow[0](r, ms)), till = async (fn, max = 8000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > max) throw new Error('no llegó: ' + fn); await nap(5); } };   // wait() espera a que la red calle, y aquí el lector pregunta sin parar
  const sw = on => { const c = $('#eelog-on'); c.checked = on; c.dispatchEvent(new window.Event('change', { bubbles: true })); };
  const have = () => [store.data.stock?.[blade] || 0, !!store.get(ank.u).parts?.[blade], store.data.history.length];
  const seenKinds = k => diary.list.filter(e => e.k === k).length, feed = async e => { diary.list.forEach(x => { x.t -= 1e5; }); sent = e; await till(() => !sent.length); await nap(40); };
  const reset = async (tongue = 'en') => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); sw(false); await nap(); diary.clear(); Object.assign(store.data, { items: { [ank.u]: { st: 'want', parts: {} } }, stock: {}, history: [] }); store.save(); sw(true); await feed([`log:2.785 Sys [Info]: Using language: _${tongue}`]); };
  const own = u => `own:aaaaaa:${u.replace('/Lotus/', '/Lotus/StoreItems/')}`, solo = u => feed(['open', own(u), 'info:aaaaaa', 'screen', 'closed']);
  /** Una ronda en escuadrón: lo que se ofrece en pantalla; mine, lo de tu reliquia. */
  const squad = async (offer, mine = others[2].u, close = true) => { window.__fakeOcr = offer.map((u, k) => line(u, k)); const n = seenKinds('relic'); await feed(['open', own(mine), 'info:aaaaaa', 'info:bbbbbb', 'info:cccccc', 'info:dddddd', 'screen']); await till(() => seenKinds('relic') > n || /Solo leo/.test(rw.seen.status)); await nap(); if (close) await feed(['closed']); };
  const end = async (...ls) => { window.__fakeOcr = ls.length ? ls : [['Nada', .1, .4, .1, .02]]; const n = seenKinds('fin'); await feed(['mission']); await till(() => seenKinds('fin') > n); await nap(); };
  const bad = [], caso = async (n, fn) => { try { await fn(); check(); } catch (e) { bad.push(`${n}: ${String(e.message).split('\n').slice(0, 12).join(' ')}`); } };
  const rest = others.map(w => w.u), four = [blade, ...rest];

  await caso('solo: fisura y fin de misión son la misma pieza', async () => {
    await reset(); await solo(blade); assert.deepEqual(have(), [1, false, 1]);
    await end(line(blade)); assert.deepEqual(have(), [1, false, 1], 'el fin de misión la contó otra vez');
    await end(line(blade)); assert.deepEqual(have(), [1, false, 1], 'el aviso repetido la contó otra vez');
    await solo(blade); assert.deepEqual(have(), [0, true, 2], 'la segunda fisura completa el par'); await end(line(blade)); assert.deepEqual(have(), [0, true, 2]);
    rw.undoReward(store.data.history[0].t); assert.deepEqual(have(), [1, false, 1]); await end(line(blade)); assert.deepEqual(have(), [1, false, 1], 'lo que deshiciste no vuelve con el mismo fin de misión');
  });
  await caso('escuadrón: marcada sola al elegir', async () => {
    await reset(); await squad(four); assert.deepEqual(have(), [1, false, 1]); await end(line(blade)); assert.deepEqual(have(), [1, false, 1]);
    await squad(four); await end(line(blade)); assert.deepEqual(have(), [0, true, 2]);
  });
  await caso('misión sin fin: dos rondas con aviso en medio', async () => {
    await reset(); await solo(blade); await end(); await solo(braton.u); await end(line(blade), line(braton.u, 1)); assert.deepEqual(have(), [1, false, 2], 'la de la primera ronda no se repite');
    await solo(blade); await end(line(blade, 0, '2 X '), line(braton.u, 1)); assert.deepEqual(have(), [0, true, 3]);
  });
  await caso('fisura que no se pudo registrar: la suma el fin de misión', async () => {
    await reset(); await squad([blade, ...rest.slice(0, 2)], rest[0]); assert.deepEqual(have(), [0, false, 0], 'faltó leer una: no se adivina');
    assert.ok(!$('#reward-seen .best'), 'sin todas las recompensas no se recomienda'); await end(line(blade)); assert.deepEqual(have(), [1, false, 1]);
    // Otra misión, otra vez sin registrar en la fisura: es una segunda pieza.
    await squad([blade, ...rest.slice(0, 2)], rest[0]); await end(line(blade)); assert.deepEqual(have(), [0, true, 2], 'dos misiones seguidas son dos piezas');
    await end(line(blade)); assert.deepEqual(have(), [0, true, 2]);
  });
  /** Una ronda que no se pudo leer: la app no sabe qué se ofreció. */
  const unread = async () => { window.__fakeOcr = [['Nada', .1, .4, .1, .02]]; const n = seenKinds('relic'); await feed(['open', own(others[2].u), 'info:aaaaaa', 'info:bbbbbb', 'info:cccccc', 'info:dddddd', 'screen']); await till(() => seenKinds('relic') > n); await nap(); await feed(['closed']); };
  await caso('la segunda sale en una fisura que no se pudo leer completa', async () => {
    await reset(); await solo(blade); await end(line(blade)); await unread(); await end(line(blade)); assert.deepEqual(have(), [0, true, 2], 'ilegible'); await end(line(blade)); assert.deepEqual(have(), [0, true, 2], 'el aviso repetido');
    await reset(); await solo(blade); await end(line(blade)); await squad(rest, rest[2]); await end(line(blade)); assert.deepEqual(have(), [0, true, 2], 'leyó 3 de 4 y faltó la tuya');
    await reset(); await solo(blade); await end(line(blade)); rw.undoReward(store.data.history[0].t); await unread(); await end(line(blade)); assert.deepEqual(have(), [1, false, 1], 'la primera se deshizo');
    await reset(); await solo(blade); await unread(); await end(line(blade)); assert.deepEqual(have(), [1, false, 1], 'ya registrada en esta misión: la ronda ilegible no la repite');
  });
  await caso('registrar otra a mano, después', async () => {
    const close = () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); };
    await reset(); await squad([blade, ...rest.slice(0, 2)], rest[0]); await end(line(blade)); assert.deepEqual(have(), [1, false, 1]); close(); await solo(braton.u); await end(line(braton.u)); assert.equal(store.data.history.length, 2);
    rw.seen.at -= 36e5; rw.openRewardPicker(catalog); $(`#reward-goals [data-rp="${blade}"]`).click(); await nap(); assert.deepEqual(have(), [0, true, 3], 'dijo que la guardó y no la guardó');
    await reset(); await squad([blade, ...rest.slice(0, 2)], rest[0]); await end(line(blade)); $(`#reward-goals [data-rp="${blade}"]`).click(); await nap(); assert.deepEqual(have(), [1, false, 1], 'la ventana de esa fisura sigue abierta: es la misma pieza');
  });
  await caso('la eliges en la ventanita después del fin de misión', async () => {
    await reset(); await squad([blade, ...rest.slice(0, 2)], rest[0]); await end(line(blade)); assert.deepEqual(have(), [1, false, 1]);
    assert.ok($('#reward').open); $(`#reward-seen [data-rp="${blade}"]`).click(); await nap(); assert.deepEqual(have(), [1, false, 1], 'ya la había sumado el fin de misión');
    await reset(); await squad([blade, ...rest.slice(0, 2)], rest[0]); await end(line(blade)); rw.undoReward(store.data.history[0].t); $(`#reward-seen [data-rp="${blade}"]`).click(); await nap(); assert.deepEqual(have(), [1, false, 1], 'si deshiciste la del fin de misión, tocarla sí cuenta');
  });
  await caso('un par que no sale de reliquias: cada misión da una', async () => {
    const orv = catalog.items.find(i => en(i) === 'Orvius'), p = orv.parts.find(p => p.q === 2 && !p.res), two = [[p.efn, .1, .4, .12, .02]], got = () => [store.data.stock?.[p.u] || 0, !!store.get(orv.u).parts?.[p.u]], real = Date.now;
    await reset(); store.data.items = { [orv.u]: { st: 'want', parts: {} } }; store.save(); await end(...two); assert.deepEqual(got(), [1, false]); await end(...two); assert.deepEqual(got(), [1, false], 'la misma pantalla otra vez');
    try { Date.now = () => real() + 3e5; await end(...two); } finally { Date.now = real; } assert.deepEqual(got(), [0, true]);
  });
  await caso('dos que el fin de misión dice con número', async () => { await reset(); await end(line(blade, 0, '2 X ')); assert.deepEqual(have(), [0, true, 2]); });
  await caso('faltan recompensas por leer: se dice', async () => {
    await reset(); await squad([blade], blade, false); assert.match($('#reward-seen').textContent, lang === 'en' ? /I could only read 1 of 4/ : /Solo pude leer 1 de 4/); assert.ok(!$('#reward-seen .best')); await feed(['closed']);
  });
  await caso('el juego en otro idioma', async () => {
    await reset('fr'); await squad(four, others[2].u, false); assert.match($('#reward-seen').textContent, lang === 'en' ? /only read the game in Spanish or English/ : /Solo leo el juego en español o inglés/);
    await feed(['closed']); await end(line(blade)); assert.deepEqual(have(), [0, false, 0]); assert.match(rw.mission.err, /Solo leo/);
  });

  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  sw(!!eelog); [globalThis.setTimeout, globalThis.setInterval] = slow; delete window.__fakeOcr; KEYS.forEach((k, n) => { store.data[k] = keep[n]; }); diary.clear(); store.save(); await nap(60);
  assert.deepEqual(bad, []);
};
