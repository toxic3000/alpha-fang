// «Mis ventas» en Market: vacío, anotar una venta y una compra, gráfica, lista, corregir, borrar, deshacer, CSV e intercambios del registro.
const DAY = 864e5;
export const offline = true;
export const seed = data => {
  const now = Date.now();
  data.ledger = [
    { id: 'lga', t: now - 40 * DAY, k: 'sell', n: 'Rhino Prime Set', slug: 'rhino_prime_set', q: 1, pl: 120, who: 'Ordis_01' },
    { id: 'lgb', t: now - 3 * DAY, k: 'buy', n: 'Serration', slug: 'serration@10', q: 2, pl: 30, note: '<b>ojo</b>' },
    { id: 'lgc', t: now - 2 * DAY, k: 'ducats', n: 'Lex Prime Barrel', slug: 'lex_prime_barrel', q: 2, duc: 30 },
    { id: 'lgd', t: now - DAY, k: 'spend', n: 'Primed Flow', slug: 'primed_flow', q: 1, duc: 350 },
    { id: 'lge', t: now - DAY, k: 'sell', n: 'Lex Prime Barrel', slug: 'lex_prime_barrel', q: 3, pl: 18 },
  ];
  data.settings.ledgerSince = now;
  data.history.push({ t: now - 5 * DAY, n: 'Mag Prime Chassis Blueprint', slug: 'mag_prime_chassis_blueprint', to: 'spare', marked: false });
};
const box = (gave, who, got) => `793.432 Script [Info]: Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade? You are offering:\n\n${gave.join('\n')}\n\n\nand will receive from ${who}\ue000 the following:\n\n${got.join('\n')}, title= leftItem=/Menu/Confirm_Item_Ok, rightItem=/Menu/Confirm_Item_Cancel)`;
const done = '797.879 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was successful!, title= leftItem=/Menu/Confirm_Item_Ok)';

export default async ({ window, document, lang, state, go, click, type, key, until, wait, check, assert, $, $$ }) => {
  const en = lang === 'en', { store } = await import('../../app/js/store.js'), ledger = await import('../../app/js/ledger.js');
  const moves = () => store.data.ledger || [], dlg = () => $('#lg-dlg'), save = () => $('#lg-form').requestSubmit(), txt = s => $(s).textContent.replace(/\s+/g, ' ').trim();
  const submit = async f => { $(f).requestSubmit(); await wait(); };
  assert.deepEqual(ledger.scaleOf(120, 30), { hi: 150, lo: -50, ticks: [150, 100, 50, 0, -50] });
  assert.deepEqual(['1,200', '7', '', '0x', '1.5', '-3'].map(ledger.intOf), [1200, 7, null, null, null, null]);
  assert.equal(ledger.decode(new Uint8Array([0x43, 0xf1])), 'Cñ');

  await go('market'); await click('#mk-t-sales');
  assert.ok($('#mk-prices').hidden && !$('#ledger').hidden && $('#mk-t-sales').getAttribute('aria-selected') === 'true');
  await key('ArrowLeft', {}, $('#mk-t-sales')); assert.ok(!$('#mk-prices').hidden); assert.equal(document.activeElement.id, 'mk-t-prices');
  await key('ArrowRight', {}, $('#mk-t-prices')); assert.ok(!$('#ledger').hidden);

  if (state !== 'ejemplo') {   // vacío, también sin internet
    assert.ok($('#lg-b').hidden && !$('#lg-chart svg'), 'sin datos no hay gráfica');
    assert.match(txt('#lg-blank'), en ? /not logged any sales yet/ : /Aún no anotas ninguna venta/);
    await click('[data-k="first"]'); assert.ok(dlg().open); assert.equal(document.activeElement.id, 'lg-find');
    await submit('#lg-form'); assert.ok(txt('#lg-err').length > 10, 'debe decir qué falta'); assert.equal(moves().length, 0);
    await type('#lg-find', 'Cosa <b>rara</b>'); await click('[data-lg="asis"]'); assert.equal(document.activeElement.id, 'lg-amt');
    await submit('#lg-form'); assert.ok(txt('#lg-err') && dlg().open); await type('#lg-amt', '1,200'); await click('[data-lgstep="1"]'); assert.equal($('#lg-qty').value, '2');
    assert.match(txt('.lg-each'), /600 pl/); await submit('#lg-form');
    assert.ok(!dlg().open); assert.deepEqual([moves()[0].n, moves()[0].pl, moves()[0].q], ['Cosa <b>rara</b>', 1200, 2]);
    assert.ok(!$('#lg-b').hidden && $('#lg-chart svg rect.in')); assert.equal($$('.lg-row').length, 1); assert.ok(!$('.lg-row b b'), 'el texto se escapa');
    await click('.lg-row [data-lg="del"]'); assert.equal(moves().length, 0); assert.ok($('#lg-b').hidden); assert.notEqual(document.activeElement, document.body, 'el foco no se pierde');
    await click('#mk-t-prices'); return;   // las demás pruebas empiezan en «Precios»
  }

  // Resumen, gráfica con sus números en tabla y lista por día.
  await until(() => $$('.lg-row').length === 5);
  assert.match(txt('#lg-stats'), /138.*30.*\+108.*−320/); assert.match(txt('#lg-list'), en ? /rank 10/ : /rango 10/);
  assert.ok($('#lg-list').innerHTML.includes('&lt;b&gt;ojo')); assert.ok($('.lg-row img'), 'faltan las imágenes');
  assert.equal($$('[data-lgcol]').length, 14); assert.equal($$('#lg-chart tbody tr').length, 14); assert.equal($$('[data-lgcol][tabindex="0"]').length, 1);
  const cols = $$('[data-lgcol]'); cols[13].focus(); await key('ArrowLeft', {}, cols[13]); assert.equal(document.activeElement.dataset.lgcol, '12'); assert.match(txt('#lg-read'), /18 pl/);
  assert.match(document.activeElement.getAttribute('aria-label'), en ? /: earned 18 pl, spent 0 pl, balance \+18 pl$/ : /: ganado 18 pl, gastado 0 pl, saldo \+18 pl$/);
  await click('[data-lgcol="12"]'); assert.equal($$('.lg-row').length, 2, 'la barra deja ver solo ese día'); assert.equal(document.activeElement.dataset.lgcol, '12'); await click('[data-lg="nopick"]');
  for (const by of ['week', 'month']) { $(`[data-lgby="${by}"]`).focus(); await click(`[data-lgby="${by}"]`); assert.equal($$('[data-lgcol]').length, 12); assert.equal(document.activeElement.dataset.lgby, by); }
  assert.ok($$('#lg-chart rect.in').length === 2 || $$('#lg-chart rect.in').length === 1);
  for (const r of ['week', 'month', 'all']) await click(`[data-lgrange="${r}"]`);
  assert.equal($$('.lg-top li').length, 2); assert.match(txt('.lg-top li'), /Rhino Prime.*120 pl/);
  await type('#lg-k', 'ducats'); assert.equal($$('.lg-row').length, 1); await type('#lg-k', 'all');
  await type('#lg-q', 'ordis'); assert.equal($$('.lg-row').length, 1); await type('#lg-q', 'zzz'); assert.equal($$('.lg-row').length, 0); await click('[data-lg="clear"]'); assert.equal($$('.lg-row').length, 5);

  // Una venta de antes, con su precio.
  assert.equal($$('[data-old]').length, 1); await submit('[data-old]'); assert.equal(moves().length, 5, 'sin precio no se guarda');
  await type('[data-old] input', '7'); await submit('[data-old]'); assert.equal(moves().length, 6); assert.ok(!$('[data-old]'));

  // «Ya lo vendí» desde la lista de venta: precio sugerido, y sale del inventario una sola vez.
  await click('#mk-t-prices'); const left = () => store.data.spare.find(s => s.slug === 'lex_prime_barrel')?.q || 0, had = left(); assert.equal(had, 3);
  await click('[data-row="lex_prime_barrel"] [data-ledger="sell"]'); assert.ok(dlg().open); await until(() => /\d/.test($('#lg-amt').value) && $('#lg-live .chip') && !/Consultando|Checking/.test(txt('#lg-live')));
  const one = Number($('#lg-amt').value); await click('[data-lgstep="1"]'); assert.equal(Number($('#lg-amt').value), one * 2, 'el precio sugerido sigue a la cantidad');
  assert.ok($('#lg-inv').checked); assert.match(txt('#lg-invb'), /2/); await type('#lg-amt', '11'); await click('[data-lgstep="-1"]'); assert.equal($('#lg-amt').value, '11', 'lo que escribiste no se cambia');
  await click('[data-lgstep="1"]'); await click('.lg-form summary'); $('.lg-form details').open = true; await type('#lg-who', 'Tenno_9'); save(); await wait();
  assert.equal(left(), had - 2); const sold = moves().find(m => m.who === 'Tenno_9'); assert.deepEqual([sold.k, sold.q, sold.pl, sold.slug], ['sell', 2, 11, 'lex_prime_barrel']);
  assert.ok(!$('#mk-prices').hidden, 'se queda donde estabas'); assert.match(txt('[data-row="lex_prime_barrel"] .mk-qty'), /1/, 'la lista se pone al día');

  // Corregir y borrar: regresa lo descontado. Deshacer lo trae.
  await click('#mk-t-sales'); await click(`[data-lg="edit"][data-id="${sold.id}"]`); assert.equal($('#lg-amt').value, '11'); assert.ok(!$('#lg-inv'));
  await type('#lg-qty', '1'); await type('#lg-amt', '9'); await submit('#lg-form'); assert.equal(left(), had - 1); assert.equal(moves().find(m => m.id === sold.id).pl, 9); assert.equal(moves().find(m => m.id === sold.id).t, sold.t);
  await click(`[data-lg="edit"][data-id="${sold.id}"]`); await click('[data-k="kd:ducats"]'); assert.equal($('#lg-amt').value, ''); await type('#lg-amt', '15'); await submit('#lg-form');
  assert.deepEqual([moves().find(m => m.id === sold.id).k, moves().find(m => m.id === sold.id).duc, moves().find(m => m.id === sold.id).pl], ['ducats', 15, undefined]);
  $(`[data-lg="del"][data-id="${sold.id}"]`).focus(); await click(`[data-lg="del"][data-id="${sold.id}"]`); assert.equal(left(), had); assert.equal(document.activeElement.dataset.lg, 'del'); const n = moves().length;
  assert.ok($('#toast button'), 'el aviso trae «Deshacer»'); $('#toast button').click(); await wait(); assert.equal(moves().length, n + 1, 'deshacer trae el movimiento'); assert.equal(left(), had - 1);
  assert.ok($(`.lg-row[data-id="${sold.id}"]`), 'la lista se pone al día al deshacer');

  // Compra de un mod con rango, desde el buscador, sumándolo al inventario.
  await click('[data-k="new:buy"]'); await type('#lg-find', 'serration'); await until(() => $('[data-lgpick="serration"]')); await key('Enter', {}, $('#lg-find')); await until(() => $('#lg-rank') && /\d/.test($('#lg-amt').value));
  await type('#lg-rank', '10'); await until(() => $('#lg-inv')); assert.ok(!$('#lg-inv').checked, 'una compra no se suma sola'); await click('#lg-inv'); await type('#lg-amt', '40');
  const sum = () => Object.values(store.data.mods || {}).reduce((a, v) => a + v, 0), before = sum(); await submit('#lg-form');
  assert.equal(moves()[0].slug, 'serration@10'); assert.equal(sum(), before + 1, 'no se sumó al inventario');

  // CSV: lo exportado se vuelve a leer sin repetirse; un archivo ajeno lo dice.
  const { toCsv } = await import('../../app/js/ledger-core.js'), csv = toCsv(moves(), { lang }); let file = null;
  const send = async text => { const i = $('#lg-file'); Object.defineProperty(i, 'files', { configurable: true, value: [new window.File([text], 'x.csv')] }); if (!i.files[0].arrayBuffer) i.files[0].arrayBuffer = async () => new TextEncoder().encode(text).buffer; i.dispatchEvent(new window.Event('change', { bubbles: true })); await wait(30); };
  const make = window.URL.createObjectURL, drop = window.URL.revokeObjectURL, go_ = window.HTMLAnchorElement.prototype.click, urls = globalThis.URL.createObjectURL, urlr = globalThis.URL.revokeObjectURL;
  window.URL.createObjectURL = globalThis.URL.createObjectURL = b => { file = b; return 'blob:x'; }; window.URL.revokeObjectURL = globalThis.URL.revokeObjectURL = () => {}; window.HTMLAnchorElement.prototype.click = function () { file.as = this.download; };
  await click('[data-lg="export"]'); window.URL.createObjectURL = make; window.URL.revokeObjectURL = drop; globalThis.URL.createObjectURL = urls; globalThis.URL.revokeObjectURL = urlr; window.HTMLAnchorElement.prototype.click = go_;
  assert.match(file.as, en ? /^alfa-fang-trades-\d{4}-\d\d-\d\d\.csv$/ : /^alfa-fang-ventas-\d{4}-\d\d-\d\d\.csv$/);
  const total = moves().length; await send(csv); assert.equal(moves().length, total); assert.ok($('.lg-report')); await send('hola,mundo\n1,2'); assert.ok(txt('.lg-report').length > 20); assert.equal(moves().length, total); await click('[data-lg="noreport"]'); assert.ok(!$('.lg-report'));
  store.removeMove('lga'); await send(csv); assert.equal(moves().length, total, 'el que faltaba regresa');

  // Un intercambio que leyó el registro: se confirma o se descarta, y no se vuelve a ofrecer.
  const log = (a, b, c) => [...box(a, b, c).split('\n'), done];
  assert.equal(ledger.feedLog(log(['Lex Prime Barrel', 'Burston Prime Stock'], '-ONG-.FxN', ['Platinum x 25'])), 1); await wait();
  assert.ok($('[data-trade]') && $$('[data-trade] li').length === 2); assert.equal($$('[data-trade] input').reduce((a, i) => a + Number(i.value), 0), 25, 'lo repartido suma el total'); assert.equal(moves().length, total, 'nada se guarda solo');
  const first = $('[data-trade] input'), was = first.value; await type(first, '1'); await submit('[data-trade]'); assert.ok($('[data-trade] .lg-err').textContent); await type($('[data-trade] input'), was); await submit('[data-trade]');
  assert.equal(moves().length, total + 2); assert.ok(!$('[data-trade]')); assert.equal(moves()[0].who, '-ONG-.FxN');
  assert.equal(ledger.feedLog(['x']), 0); check();
  ledger.feedLog(log(['Platinum x 8'], 'Otro', ['Serration']).map(l => l.replace('793.432', '893.432').replace('797.879', '897.879'))); await wait();
  assert.ok($('[data-trade]')); await click('[data-lg="notrade"]'); assert.ok(!$('[data-trade]')); assert.equal(moves().length, total + 2);

  // La ficha de Market anota con un botón; el botón también sirve fuera de Market.
  await click('#mk-t-prices'); await type('#mk-q', 'mag prime'); await until(() => $('#mk-results [data-open="mag_prime_set"]')); await key('Enter', {}, $('#mk-q')); await until(() => $('.mk-acts [data-ledger="buy"]'));
  await click('.mk-acts [data-ledger="buy"]'); await until(() => $('.lg-obj') && /\d/.test($('#lg-amt').value)); assert.match(txt('.lg-obj'), /Mag Prime Set/); await click('#lg-dlg [data-lg="close"]'); assert.ok(!dlg().open);
  await go('home'); document.body.insertAdjacentHTML('beforeend', `<div id="lg-t">${ledger.ledgerBtn('rhino_prime_set')}</div>`); await wait(); $('#lg-t button').click(); await until(() => $('.lg-obj')); await click('#lg-dlg [data-lg="close"]'); $('#lg-t').remove();
  await go('market'); await click('.nav-btn[data-view="market"]'); assert.ok(!$('#mk-prices').hidden);
};
