// Correcciones de la 2.1 en pantallas y textos: foco al volver a dibujar, vender lo apartado y un Riven, ritmo con tu rango, fisuras de la versión mini y textos en inglés.
export const fixtures = { '/wfm/v2/versions': { data: {} } };
const RIVEN = { id: 'pz1', at: 5, weapon: 'torid', pos: [{ k: 'critical_chance', v: 169.9 }, { k: 'toxin_damage', v: 95.5 }], neg: null, rank: 8, pol: 'madurai', name: 'Visi-critatox' };
export default async ({ document, lang, state, go, click, type, wait, until, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), { tr } = await import('../../app/js/i18n.js'), en = lang === 'en', keep = JSON.stringify(store.data);
  const on = () => document.activeElement, inside = (s, why) => assert.ok($(s).contains(on()), `${why}: el foco quedó en ${on().outerHTML.slice(0, 80)}`), txt = s => $(s).textContent.replace(/\s+/g, ' ').trim();
  /** Enfoca y activa; el foco sigue dentro de box y, si se dice, en ese mismo control. */
  const press = async (s, box, to = s) => { const x = $(s); assert.ok(x, 'no existe ' + s); x.focus(); await click(x); inside(box, s); if (to) assert.ok(on().matches(to), `${s} dejó el foco en ${on().outerHTML.slice(0, 90)}`); };

  await go('next'); await until(() => $('#nx-way'));
  for (const [s, v] of [['#nx-way', 'market'], ['#nx-way', 'all'], ['#nx-rank', '12'], ['#nx-rank', '']]) { await type(s, v); assert.equal('#' + on().id, s, 'la lista conserva el foco'); }
  assert.equal($('#nx-way option[value="vendor"]').textContent, en ? 'Vendors' : 'Vendedores del juego');
  await press('#next [data-ncat="primary"]', '#next'); await press('#next [data-ncat="all"]', '#next');
  for (const k of ['want', 'own', 'nohide']) await press(`#next .nx-act [data-${k}]`, '#next', `[data-${k}]`);
  for (const k of ['story', 'get']) await press(`#next [data-ntab="${k}"]`, '#next');

  /* se repinta el mundo sin que toques nada */
  await go('home'); await click('[data-htab="home"]');
  const again = async () => { $('#world-refresh').click(); await wait(60); };
  $('#home .h-tile').focus(); let was = on(); await again(); assert.notEqual(on(), was, 'sí se volvió a dibujar'); assert.ok(on().matches('#home .h-tile') && on().dataset.jump === was.dataset.jump);
  const own = $('#home [data-ss-own] input'); own.focus(); own.value = '45'; await again(); assert.ok(on().matches('#home [data-ss-own] input')); assert.equal(on().value, '45', 'lo que escribes no se borra');
  await go('world'); $('[data-fis="hard"]').focus(); await again(); assert.equal(on().dataset.fis, 'hard'); await press('[data-fis="storm"]', '#world'); await click('[data-fis="normal"]');

  await go('settings'); const theme = store.data.look.theme, other = $$('#themes [data-theme]').find(b => b.dataset.theme !== theme).dataset.theme;
  await press(`[data-theme="${other}"]`, '#themes'); await press(`[data-theme="${theme}"]`, '#themes');
  await go('arsenal'); await press('#cats [data-cat="melee"]', '#cats'); await press('#cats [data-cat="all"]', '#cats');
  await go('routine'); await press('#routine [data-rt-off]', '#routine', '[data-rt-off]'); await press('#routine [data-rt-on]', '#routine', '[data-rt-on]'); await press('#routine [data-rt]', '#routine');
  await go('trial'); const id = $('#trial .tl-test [data-tok]').dataset.tok; await press(`#trial .tl-test [data-tok="${id}"]`, '#trial', `[data-tclear="${id}"]`); await press(`#trial [data-tclear="${id}"]`, '#trial', `[data-tok="${id}"]`);
  await click('.nav-btn[data-view="home"]'); await click('[data-htab="session"]'); if ($('#session [data-plan="60"]')) await click('#session [data-plan="60"]');
  await press('#session [data-ss="start"]', '#session', '[data-ss]'); await press('#session [data-ss="more"]', '#session'); if ($('#session [data-ss-swap]:not(:disabled)')) await press('#session [data-ss-swap]:not(:disabled)', '#session', null); await press('#session [data-ss="end"]', '#session', null);

  /* Reliquias, Avisos, Mi cuenta, historial, Revisión, respaldos y «Terminar» */
  await go('relics'); await click('[data-rltab="mine"]'); await type('#r-refine', '1'); assert.equal(on().id, 'r-refine'); await type('#r-refine', '0');
  for (const s of ['#r-avail', '#r-useful', '#r-mine']) for (let k = 0; k < 2; k++) await press(s, '#relics');
  await press('#relics [data-era="Meso"]', '#relics'); await press('#relics [data-era="all"]', '#relics');
  const second = $$('#relics [data-relic]')[1].dataset.relic, count = () => store.relicCount(second), had = count(), plus = `[data-relic="${second}"] [data-rc="1"]`; $(plus).focus();
  for (let k = 1; k <= 3; k++) { await click(on()); assert.ok(on().matches(plus), 'el + de la misma reliquia'); assert.equal(count(), had + k); }
  if ($('#relics .pick-card')) { await press('#relics .pick-card', '#relics', '.pick-card'); await type('#rq', ''); }
  store.setAlarms({ log: [{ t: Date.now(), title: 'Baro', body: 'Baro' }] }); await go('world'); await click('[data-wtab="alarms"]');
  await press('[data-al-cycle]', '#alarms'); await press('[data-al-cycle]', '#alarms'); await press('[data-al-addfis]', '#alarms'); await press('[data-al-delfis]', '#alarms', null);
  await press('[data-al-pause="1"]', '#alarms', '[data-al-pause="0"]'); await press('[data-al-pause="0"]', '#alarms', '[data-al-pause]'); await press('[data-al-clear]', '#alarms', null); await click('[data-wtab="now"]');
  const cat = await (await import('../../app/js/catalog.js')).loadCatalog(), loose = cat.items.find(i => store.status(i.u) === 'none').u;
  store.data.account = { id: '5a1b2c3d4e5f60718293a4b5', at: Date.now(), name: 'Tenno', mr: 5, xp: { [loose]: 9e5 } }; await go('account'); await press('#account [data-acfill]', '#account', null);
  for (const t of [11, 12]) store.addHistory({ t, n: 'Forma', marked: false }); await go('goals'); await press('#history [data-undo="12"]', '#history', '[data-undo="11"]'); await press('#history [data-undo="11"]', '#history', null);
  await go('settings'); const Img = globalThis.Image; globalThis.Image = class { set src(_) { setTimeout(() => this.onload()); } };   // jsdom no baja imágenes
  const rv = $('[data-rv="run"]'); rv.focus(); rv.click(); assert.ok(on().matches('[data-rv="run"]'), 'mientras revisa'); await until(() => $('[data-rv="copy"]')); assert.ok(on().matches('[data-rv="run"]'), 'al terminar de revisar'); globalThis.Image = Img;
  await press('#bk-now', '#backups');
  await go('arsenal'); await click('#multi-on'); $('#multi-off').focus(); await click('#multi-off'); assert.equal(on().id, 'multi-on');
  store.data = JSON.parse(keep); await go('home');

  /* ritmo: con tu rango, nada de «llegas a» un rango que ya pasaste */
  await click('[data-htab="progress"]'); const crest = () => $$('#progress .pg-pace .ac-crest b').map(b => b.textContent);
  store.setSetting('mr', 12); await click('[data-htab="progress"]'); assert.deepEqual(crest(), ['12', '13']); assert.ok(!/llegas a|you reach|you’ll reach/i.test(txt('.pg-pace'))); assert.match(txt('.pg-pace'), /62,500/);
  await press('#progress [data-pg-days="30"]', '#progress'); await press('#progress [data-pg-days="0"]', '#progress');
  store.data = JSON.parse(keep); await click('[data-htab="home"]');

  if (state === 'ejemplo') {
    /* la versión mini no se contradice con la franja */
    const { fissuresNow } = await import('../../app/js/alarms.js'), { skyItems } = await import('../../app/js/skybar.js'), sky = skyItems().find(x => x.key === 'fissure');
    assert.ok(['goal', 'mine'].includes(sky.why)); assert.equal(fissuresNow()[0]?.title, sky.name, 'la primera es la que recomienda la franja'); assert.equal(new Set(fissuresNow().map(x => x.id)).size, fissuresNow().length);

    /* vender lo que está apartado en una meta, desde su tarjeta */
    const rhino = cat.items.find(i => /RhinoPrime$/.test(i.u)).u, pu = cat.items.find(i => i.u === rhino).parts.find(p => !p.res).u, { iui } = await import('../../app/js/inventory.js');
    store.data.items[rhino] = { st: 'want', parts: { [pu]: true } }; store.data.stock = {}; Object.assign(iui, { tab: 'parts', q: '' }); Object.assign(iui.parts, { have: null, kind: 'prime', v: 'all', free: false, goal: false }); store.save();   // los módulos de antes la mueven
    const held = () => !!store.data.items[rhino]?.parts?.[pu], n = (store.data.ledger || []).length;
    const sell = async () => { await go('inventory'); await click('[data-ivtab="parts"], [data-tab="parts"]'); await until(() => $(`[data-id="part:${pu}"] [data-ledger]`)); await click(`[data-id="part:${pu}"] [data-ledger]`); await until(() => $('#lg-mark')); };
    assert.ok(held()); await sell(); assert.ok($('#lg-mark').checked && $('#lg-inv').checked); assert.match(txt('#lg-invb'), /Rhino Prime/); assert.ok(!/solo se anota|only logged/.test(txt('#lg-invb')));
    await type('#lg-amt', '20'); $('#lg-form').requestSubmit(); await wait(); assert.equal(store.data.ledger.length, n + 1); assert.ok(!held(), 'la meta ya no la tiene'); assert.ok(!/no estaba|was not in/.test(txt('#toast')), txt('#toast'));
    assert.equal(store.data.stock?.[pu], undefined); $('#toast button').click(); await wait(); assert.ok(held(), 'deshacer la regresa'); assert.equal((store.data.ledger || []).length, n);
    await sell(); await type('#lg-mark', false); await type('#lg-amt', '20'); $('#lg-form').requestSubmit(); await wait(); assert.ok(held(), 'sin la casilla no se toca'); assert.ok(!/no estaba|was not in/.test(txt('#toast')), txt('#toast')); store.undoLast();

    /* Mis metas e Inicio cuentan lo mismo: los recursos no son piezas */
    await go('goals'); assert.match($(`#goals [data-u="${rhino}"], #goals [data-open="${rhino}"]`).textContent, en ? /1 of 4/ : /1 de 4/);

    /* un Riven vendido pasa al historial y sale de la lista */
    store.data.rivens = [...(store.data.rivens || []), structuredClone(RIVEN)];   // no en seed: otros módulos ponen y quitan los suyos
    await go('rivens'); await click('#ri-t-mine'); await until(() => $('[data-ri="sold"][data-id="pz1"]')); const all = store.data.rivens.length;
    await click('[data-ri="sold"][data-id="pz1"]'); assert.ok($('#lg-dlg').open && $('#lg-gone').checked); assert.equal(txt('.lg-obj b'), 'Torid Visi-critatox'); assert.equal(on().id, 'lg-amt');
    await type('#lg-amt', '300'); $('#lg-form').requestSubmit(); await wait(); assert.equal(store.data.rivens.length, all - 1); assert.ok(!$('[data-ri="sold"][data-id="pz1"]')); assert.deepEqual([store.data.ledger[0].n, store.data.ledger[0].pl, store.data.ledger[0].k], ['Torid Visi-critatox', 300, 'sell']); assert.equal(on().id, 'ri-t-mine');
    $('#toast button').click(); await wait(); assert.equal(store.data.rivens.length, all); assert.equal((store.data.ledger || []).length, n, 'deshacer regresa las dos cosas'); assert.ok($('[data-ri="sold"][data-id="pz1"]'));
    await click('[data-ri="sold"][data-id="pz1"]'); await type('#lg-gone', false); await type('#lg-amt', '1'); $('#lg-form').requestSubmit(); await wait(); assert.equal(store.data.rivens.length, all, 'sin la casilla se queda'); store.undoLast();

    /* un intercambio detectado no dice que no lo tenías si está en Mis Rivens o en una meta */
    const ledger = await import('../../app/js/ledger.js'), { createTradeReader } = await import('../../app/js/ledger-core.js'), sold = async thing => {
      const r = createTradeReader(), log = `1.0 Script [Info]: Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade? You are offering:\n\n${thing}\n\n\nand will receive from Otro\ue000 the following:\n\nPlatinum x 30, title= leftItem=/Menu/Confirm_Item_Ok, rightItem=/Menu/Confirm_Item_Cancel)`.split('\n');
      const x = [...log, '2.0 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was successful!, title= leftItem=/Menu/Confirm_Item_Ok)'].map(l => r.feed(l)).find(Boolean); assert.ok(ledger.offerTrade({ ...x, key: 'pz:' + thing }), thing);
      await go('market'); await click('#mk-t-sales'); await until(() => $('[data-trade]')); $('[data-trade]').requestSubmit(); await until(() => !$('[data-trade]')); return txt('#toast');
    };
    assert.match(await sold('Torid Visi-critatox (RIVEN RANK 8)'), en ? /30 plat.*The Riven is still in My Rivens|30 pl.*The Riven is still in My Rivens/ : /30 pl\. El Riven sigue en Mis Rivens/);
    assert.match(await sold('Rhino Prime Blueprint'), en ? /still marked in the details of Rhino Prime/ : /Sigue marcado en la ficha de Rhino Prime/); assert.ok(held()); await click('#mk-t-prices');
  }
  if (en) {   // los textos nombran los botones como se llaman
    assert.equal(tr('Vacío'), 'Void'); for (const x of ['Builds guardadas: 2.', 'Rivens guardados: 1.', 'No hay espacio para guardar ese respaldo, así que no cambié nada.', 'Sin poner']) assert.notEqual(tr(x), x, 'sin traducir: ' + x);
    const { HELP } = await import('../../app/js/help.js'), safe = tr(HELP.find(x => x[0] === '¿Es seguro usarla?')[1]), oops = tr(HELP.find(x => x[0] === 'Marcó algo que no me salió')[1]);
    assert.ok(oops.includes(`“${tr('Falló')}”`), oops); assert.match(safe, /your public profile/); assert.ok(tr('Marca algo como «Me falta» en el Arsenal y aquí verás cuánto pide, cuánto tienes y cuánto te falta.').includes(`“${tr('Me falta')}”`));
  }
  store.data = JSON.parse(keep); store.save(); await go('home');
};
