// Lo que une Inventario, Maestría y Planeador con lo demás: menú, buscador, accesos, fisuras que llegan a un solo lugar, Carga rápida con cantidades y refrescos entre secciones.
export const offline = true;
export default async ({ document, lang, state, go, click, type, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), rw = await import('../../app/js/relics-rewards.js'), { loadCatalog, localizeCatalog } = await import('../../app/js/catalog.js'), { rui } = await import('../../app/js/relics.js'), { iui } = await import('../../app/js/inventory.js');
  const en = lang === 'en', KEYS = ['items', 'stock', 'res', 'mods', 'relics', 'relicRef', 'spare', 'watch', 'history', 'settings', 'leveled', 'gains', 'lastBulk'], keep = JSON.stringify(KEYS.map(k => store.data[k]));
  const catalog = await localizeCatalog(await loadCatalog()), by = n => catalog.items.find(i => (i.en || i.n) === n), text = s => $(s)?.textContent.replace(/\s+/g, ' ').trim() || '', stk = u => store.data.stock?.[u] || 0, view = () => $('.view.active').id.slice(5);
  const put = async o => { await wait(2); Object.assign(store.data, { items: {}, stock: {}, res: {}, mods: {}, relics: {}, relicRef: {}, spare: [], history: [], leveled: {}, ...o }); store.save(); };
  const rhino = by('Rhino Prime'), lex = by('Lex Prime'), P = rhino.parts.filter(p => !p.res), [a, b] = P;

  /* menú: todo está a la vista, en grupos con nombre, una sola vez */
  assert.equal($$('.nav > .nav-g').length, 4); assert.equal($$('.nav-g .nav-btn').length, $$('.nav-btn').length); assert.equal(new Set($$('.nav-btn').map(x => x.dataset.view)).size, 16);
  for (const g of $$('.nav-g')) assert.ok(document.getElementById(g.getAttribute('aria-labelledby')).textContent.trim());
  for (const v of ['inventory', 'mastery']) { await go(v); assert.ok($(`.nav-btn[data-view="${v}"] .ico svg`), 'con su icono'); assert.equal($('.nav-btn[aria-current]').dataset.view, v); }

  /* buscador: lleva a la pestaña */
  const seek = async q => { await click('#finder-open'); await type('#fd-q', q); await click('#fd-list .fd-row'); };
  await seek(en ? 'Prime sets' : 'Sets prime'); assert.equal(view(), 'inventory'); assert.equal(iui.tab, 'sets'); assert.equal($('#iv-t-sets').getAttribute('aria-selected'), 'true');
  await seek(en ? 'Relic planner' : 'Planeador de reliquias'); assert.equal(view(), 'relics'); assert.equal(rui.tab, 'plan'); assert.equal($('#rl-t-plan').getAttribute('aria-selected'), 'true'); await click('#rl-t-mine');

  /* fisuras: cada pieza queda en un solo lugar y se deshace de ahí */
  await put({ items: { [rhino.u]: { st: 'want', parts: {} } } });
  rw.recordReward(catalog, rhino.u, a.u); assert.ok(store.get(rhino.u).parts[a.u]); assert.equal(stk(a.u), 0, 'apartada para la meta: no se suma también suelta'); assert.equal(rw.savedText('X'), 'Marcado: X');
  rw.recordReward(catalog, rhino.u, a.u); assert.equal(stk(a.u), 1, 'la repetida va al inventario'); assert.match(rw.savedText('X'), /^A tu inventario/);
  const [h2, h1] = store.data.history; assert.notEqual(h1.t, h2.t, 'dos en el mismo instante no se confunden'); assert.deepEqual([h1.marked, h1.to, h2.marked, h2.to], [true, undefined, false, 'stock']);
  await go('inventory'); iui.tab = 'parts'; await go('inventory'); assert.equal($('.iv-seen'), null, 'lo que ya se guardó no se ofrece otra vez'); assert.equal($(`[data-qty="part:${a.u}"]`).value, '1');
  await go('market'); assert.equal($('#mk-sell .mk-sugg'), null, 'tampoco en Market'); assert.match(text('.mk-loose'), /1/); await click('.mk-loose button'); assert.equal(view(), 'inventory'); assert.ok(iui.parts.free);
  await go('goals'); assert.equal($$('#history [data-undo]').length, 2); assert.equal($$('#history .hist-row small').length, 2); check(); await click(`#history [data-undo="${h2.t}"]`); assert.equal(stk(a.u), 0); await click(`#history [data-undo="${h1.t}"]`); assert.ok(!store.get(rhino.u).parts[a.u]);
  // Lo que ya tienes construido no se marca en él: es un sobrante.
  await put({ items: { [rhino.u]: { st: 'owned', parts: {} } } }); rw.recordReward(catalog, rhino.u, b.u); assert.equal(stk(b.u), 1); assert.ok(!store.get(rhino.u).parts?.[b.u]);
  // Una que pide dos iguales: se juntan sueltas hasta completar.
  { const two = catalog.items.map(i => [i, i.parts.find(p => !p.res && p.q === 2 && !catalog.items.some(x => x.u === p.u))]).find(x => x[1] && x[0].prime); if (two) { const [i, p] = two; await put({ items: { [i.u]: { st: 'want', parts: {} } } }); rw.recordReward(catalog, i.u, p.u); assert.deepEqual([stk(p.u), !!store.get(i.u).parts[p.u]], [1, false]); rw.recordReward(catalog, i.u, p.u); assert.deepEqual([stk(p.u), store.get(i.u).parts[p.u]], [0, true]); rw.undoReward(store.data.history[0].t); assert.deepEqual([stk(p.u), !!store.get(i.u).parts[p.u]], [1, false]);
    // Deshacer la primera cuando la segunda ya completó el par: queda una suelta, no un par fantasma.
    rw.recordReward(catalog, i.u, p.u); assert.ok(store.get(i.u).parts[p.u]); rw.undoReward(store.data.history[1].t); assert.deepEqual([stk(p.u), !!store.get(i.u).parts[p.u], store.data.history.length], [1, false, 1]); rw.undoReward(store.data.history[0].t); assert.deepEqual([stk(p.u), !!store.get(i.u).parts[p.u], store.data.history.length], [0, false, 0]); } }

  /* accesos: Inicio, Mis metas, ficha */
  await put({ items: { [rhino.u]: { st: 'want', parts: {} } }, stock: { [a.u]: 1 } });
  await go('home'); await click('#home [data-jump="inventory:parts"]'); assert.equal(view(), 'inventory'); assert.ok($('.iv-cover'));
  await go('goals'); assert.ok($('.g-inv')); assert.ok($$('#shopping .shop-row em.need').length >= 1, 'la lista de compras dice cuál ya tienes'); check(); await click('.g-inv [data-goto="inventory:res"]'); assert.equal(iui.tab, 'res'); assert.ok($('.iv-plan'));
  await go('goals'); await click(`#goals [data-u="${rhino.u}"]`); assert.ok($('#drawer').classList.contains('open')); await click('#drawer [data-dgo="inventory"]'); assert.ok(!$('#drawer').classList.contains('open')); assert.equal(view(), 'inventory'); assert.ok($$('#iv-list > .iv-card').length >= P.length); assert.equal($('#iv-q').value, $('.iv-card b') ? iui.q : '');
  await go('goals'); await click(`#goals [data-u="${rhino.u}"]`); await click('#drawer [data-dgo="mastery"]'); assert.equal(view(), 'mastery'); await until(() => $('.mv-row')); assert.ok($(`.mv-row [data-u2="${rhino.u}"]`), 'Maestría ya lo tiene buscado');

  /* «Ya lo subí» se nota en las demás secciones */
  await click(`.mv-row [data-mv="up"][data-u2="${rhino.u}"]`); assert.ok(store.data.leveled[rhino.u]); await go('goals'); await click(`#goals [data-u="${rhino.u}"]`); assert.match(text('#drawer .stats'), /30 \/ 30/); check(); await click('#drawer-close');
  assert.ok(JSON.parse(store.export()).leveled[rhino.u], 'va en el respaldo');
  await go('relics'); await click('#relics [data-goto="inventory:relics"]'); assert.equal(iui.tab, 'relics');

  /* un cambio en la ficha se ve en el Inventario de abajo */
  await put({ items: { [lex.u]: { st: 'none', parts: {} } }, stock: { [a.u]: 2 } }); iui.tab = 'parts'; iui.q = ''; iui.parts.have = null; await go('inventory'); await click(`#iv-list [data-id="part:${a.u}"] [data-iv="open"]`); store.setQty('stock', a.u, 7); await click('#drawer [data-fav], #drawer [data-st="want"]'); assert.equal($(`[data-qty="part:${a.u}"]`).value, '7'); await click('#drawer-close');

  /* Carga rápida con cantidades: guarda el total, sin duplicar, y se deshace junto */
  await put({ items: { [rhino.u]: { st: 'want', parts: { [a.u]: true } } }, stock: { [b.u]: 5 } });
  const load = async t => { await go('inventory'); await click('#inv-collect'); await click('[data-cutab="paste"]'); await type('#cu-text', t); await click('#cu-paste'); await until(() => $('#cu-result').children.length); };
  const list = `Lex Prime\n${a.efn} x3\n${b.fn}: 2\nLith A1 Radiante x2\nLith A1 4\nFerrite 12,000\nzzzz`; await load(list);
  assert.equal($$('.cu-have').length, 5, text('#cu-result')); assert.equal(text('.cu-unknown'), 'zzzz'); check(); await click('#cu-save');
  const now = () => [store.status(lex.u), stk(a.u), stk(b.u), store.relicSplit('Lith A1').join(), Object.values(store.data.res).join()], want = ['owned', 2, 2, '4,0,0,2', '12000'];
  assert.deepEqual(now(), want); assert.ok($('#toast button'), 'se puede deshacer'); await load(list); await click('#cu-save'); assert.deepEqual(now(), want, 'pegar lo mismo no duplica');
  store.undoLast(); store.undoLast(); assert.deepEqual(now(), ['none', 0, 5, '0,0,0,0', '']);
  await load('Ferrite'); assert.ok($('#cu-save').disabled, 'un recurso sin cantidad no se guarda'); await type('[data-cuq]', '800'); assert.ok(!$('#cu-save').disabled); await click('#cu-clear'); await click('#cu-close');

  /* pegado sin número: no pisa lo anotado; mods, arcanos y recursos sueltos también entran */
  await put({ stock: { [b.u]: 5 } }); await load(`${b.fn}\nSerration x3\nSerration rango 10\nEndo 5000`); assert.equal($$('.cu-have').length, 4); assert.equal($$('.cu-have input[type="checkbox"]:checked').length, 3, 'lo que ya tenías va sin marcar'); check(); await click('#cu-save');
  assert.equal(stk(b.u), 5, 'sigue en 5'); assert.deepEqual([Object.values(store.data.mods).sort().join(), store.data.res.Endo], ['1,3', 5000]);

  /* dos restauraciones el mismo día: cada una deja su copia */
  { const bk = await import('../../app/js/backup.js'), copies = async () => (await bk.listBackups()).filter(x => /antes-de-restaurar/.test(x.n)), n0 = (await copies()).length, use = async () => { const p = bk.useBackup(store.export()); await until(() => $('#ask').open); await click('#ask-yes'); assert.ok(await p); };
    store.setQty('stock', a.u, 7); await use(); await wait(5); store.setQty('stock', a.u, 1); await use(); const l = await copies(); assert.equal(l.length, n0 + 2, 'la segunda no pisa la primera');
    assert.deepEqual((await Promise.all(l.slice(0, 2).map(x => bk.readBackup(x.n)))).map(x => JSON.parse(x).stock[a.u]).sort(), [1, 7]); for (const x of l) assert.match(x.n, /^[a-z0-9.-]{1,80}$/, 'el programa solo acepta nombres así'); }

  /* todo como estaba */
  JSON.parse(keep).forEach((v, k) => { if (v === undefined || v === null) delete store.data[KEYS[k]]; else store.data[KEYS[k]] = v; }); store.save(); store.undo.clear(); await go('home'); await wait(); if (state) check();
};
