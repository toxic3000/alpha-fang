// Lo de la 2.0, conectado: franja, avisos nuevos, vigilante en marcha, «Anotar venta» desde otras secciones, intercambio del registro hasta el historial, buscador, Inicio y respaldo.
// Va al final (por eso la z): deja al lector de intercambios con la hora de otra partida del juego.
export const offline = true;
const HEAD = ['0.101 Sys [Diag]: Current time: Wed Sep 23 15:19:26 2026 [UTC: Wed Sep 23 21:19:26 2026]', '2.785 Sys [Info]: Using language: _en'];
const TRADE = ['593.432 Script [Info]: Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade? You are offering:', '', 'Braton Prime Barrel', '', '', 'and will receive from Otro\ue000 the following:', '', 'Platinum x 11, title= leftItem=/Menu/Confirm_Item_Ok, rightItem=/Menu/Confirm_Item_Cancel)',
  '597.879 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was successful!, title= leftItem=/Menu/Confirm_Item_Ok)'];

export default async ({ document, lang, state, go, click, type, key, until, wait, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), { watch } = await import('../../app/js/riven-watch.js'), ledger = await import('../../app/js/ledger.js'), data = await import('../../app/js/data-core.js');
  const en = lang === 'en', txt = s => $(s).textContent.replace(/\s+/g, ' ').trim(), jumps = () => $$('#home [data-jump]').map(b => b.dataset.jump);
  const keep = structuredClone({ alarms: store.data.alarms || {}, led: store.data.ledger || [], rw: store.data.rivenWatch || { on: true, list: [], runs: {} }, tr: store.setting('ledgerTrades') || [], no: store.setting('ledgerNo') || [], sky: store.setting('sky') || {} });

  /* el vigilante arrancó con la app; Avisos lo enciende, lo apaga y lleva a su pestaña */
  assert.notEqual(watch.status().state, 'stopped', 'el vigilante debe arrancar solo');
  await go('world'); await click('[data-wtab="alarms"]'); assert.ok($('#al-rwb [data-al-rivens]') && $('[data-al-sw="trades"]'));
  if (!watch.list().length) assert.ok(!$('#al-rw'), 'sin búsquedas no hay qué encender');
  store.data.rivenWatch = { on: true, list: [{ id: 'wz1', on: true, weapon: 'torid', pos: ['critical_chance'] }], runs: { wz1: { last: 0, next: Date.now() + 9e8 } } };
  watch.setOn(true); await until(() => $('#al-rw')?.checked); $('#al-rw').focus(); await type('#al-rw', false);
  assert.equal(watch.status().on, false); await wait(); assert.equal(document.activeElement.id, 'al-rw', 'el foco se queda en el interruptor'); assert.match(txt('#al-rwb'), en ? /off/ : /apagado/);
  watch.setOn(true); await click('#al-rwb [data-al-rivens]'); assert.ok($('#view-rivens.active')); assert.equal($('#ri-t-watch').getAttribute('aria-selected'), 'true');

  /* respaldo: trae lo nuevo */
  assert.equal(data.summary(JSON.parse(store.export())).hunts, 1);

  /* un intercambio del registro: aviso, número en el menú, Inicio y Mis ventas; nada se guarda sin confirmarlo */
  store.setAlarms({ trades: true, pause: 0, quiet: { on: false, from: 23, to: 8 }, log: [] });
  const before = (store.data.ledger || []).length;
  store.data.ledger = [...(store.data.ledger || []), { id: 'zz', t: Date.UTC(2026, 8, 23, 21, 40), k: 'sell', n: 'Braton Prime Barrel', slug: 'braton_prime_barrel', q: 1, pl: 11 }];   // la misma, anotada a mano
  assert.equal(ledger.feedLog([...HEAD, ...TRADE]), 1); await wait();
  assert.equal(ledger.pendingTrades(), keep.tr.length + 1); assert.equal($('#badge-market').textContent, String(ledger.pendingTrades()));
  assert.equal(store.data.ledger.length, before + 1, 'no se guarda solo'); assert.match(store.alarms().log[0].title, /11 pl/);
  await go('home'); await click('[data-htab="home"]'); assert.ok(jumps().includes('market:sales')); await click('#home [data-jump="market:sales"]');
  assert.ok($('#view-market.active') && !$('#ledger').hidden); await until(() => $('[data-trade]'));
  assert.match(txt('[data-trade]'), en ? /already logged the same/ : /Ya anotaste algo igual/);
  await click('[data-trade] [data-lg="notrade"]'); assert.equal(ledger.feedLog([...HEAD, ...TRADE]), 0, 'lo descartado no vuelve'); assert.equal($('#badge-market').textContent, keep.tr.length ? String(keep.tr.length) : '');
  await click('#mk-t-prices');

  /* buscador: la pestaña y la acción */
  const seek = async q => { await key('k', { ctrlKey: true }); await type('#fd-q', q); };
  await go('home'); await seek(en ? 'My trades' : 'Mis ventas'); await click('#fd-list .fd-row'); assert.ok($('#view-market.active') && !$('#ledger').hidden); await click('#mk-t-prices');
  await seek(en ? 'Search & alert' : 'Buscar y avisar'); await click('#fd-list .fd-row'); assert.equal($('#ri-t-watch').getAttribute('aria-selected'), 'true');
  await seek(en ? 'Log a sale' : 'Anotar una venta'); await click('#fd-list .fd-row'); await until(() => $('#lg-dlg').open); $('#lg-dlg').close();
  await seek(en ? 'See cycles, fissures' : 'Ver ciclos, fisuras'); await click('#fd-list .fd-row'); await until(() => $('#sky-dlg').open); await click('[data-sky-close]');

  /* Inicio no repite lo de la franja; si la ocultas, vuelven sus ciclos */
  if (state !== 'sinred') {
    await go('home'); assert.ok(!$('#home .h-cycles'), 'los ciclos ya van arriba');
    store.setSetting('sky', { ...keep.sky, hide: true }); await go('arsenal'); await go('home'); assert.ok($('#skybar').hidden && $('#home .h-cycles'));
    await go('settings'); assert.equal($('#sky-on').checked, false); await type('#sky-on', true); assert.ok(!$('#skybar').hidden);
  }

  /* «Anotar venta» en Inventario */
  if (state === 'ejemplo') {
    await go('inventory'); await until(() => $('#iv-tabs')); await click('[data-ivtab="parts"]'); await until(() => $('#iv-list [data-ledger]'));
    const b = $('#iv-list [data-ledger]'), n = store.data.ledger.length; b.focus(); await click(b); await until(() => $('#lg-dlg').open && $('#lg-amt')); await type('#lg-amt', '9'); $('#lg-form').requestSubmit(); await wait(300);
    assert.equal(store.data.ledger.length, n + 1); assert.ok(!$('#lg-dlg').open); assert.ok($('#view-inventory.active'), 'te quedas donde estabas'); store.undoLast();
    assert.equal(store.data.ledger.length, n);
  }
  await check();
  Object.assign(store.data, { alarms: keep.alarms, ledger: keep.led, rivenWatch: keep.rw });
  store.setSetting('ledgerTrades', keep.tr); store.setSetting('ledgerNo', keep.no); store.setSetting('sky', keep.sky); await go('home');
};
