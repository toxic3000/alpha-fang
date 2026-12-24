// Lo que encontró la revisión de la 2.0, para que no vuelva: ventas del registro que salen del inventario, deshacer sin perder intercambios, ducados en la gráfica,
// clic en el margen, fechas de mañana, fisuras vencidas con un filtro abierto, mini sin datos, tecla «/», reloj puesto en hora y tope de búsquedas de Rivens.
// Va al final (zz): le cambia la partida al lector de intercambios.
export const offline = true;
const ad = (n, slug) => ({ id: String(n).padStart(24, 'c'), buyout_price: 100 + n, starting_price: 100 + n, visible: true, closed: false, private: false, is_direct_sell: true, note: '', created: '2026-09-01T00:00:00Z', updated: '2026-09-20T00:00:00Z', owner: { ingame_name: 'Tenno' + n, status: 'ingame', reputation: 1 }, item: { type: 'riven', weapon_url_name: slug, name: 'visi-critatox', mod_rank: 8, re_rolls: 3, polarity: 'madurai', mastery_level: 12, attributes: [{ url_name: 'critical_chance', positive: true, value: 150 }, { url_name: 'multishot', positive: true, value: 90 }] } });
const HEAD = ['0.101 Sys [Diag]: Current time: Wed Sep 23 15:19:26 2026 [UTC: Wed Sep 23 21:19:26 2026]', '2.785 Sys [Info]: Using language: _en'];
const trade = (sec, gave, pl) => [...`${sec}.4 Script [Info]: Dialog.lua: Dialog::CreateOkCancel(description=Are you sure you want to accept this trade? You are offering:\n\n${gave.join('\n')}\n\n\nand will receive from Otro\ue000 the following:\n\nPlatinum x ${pl}, title= leftItem=/Menu/Confirm_Item_Ok, rightItem=/Menu/Confirm_Item_Cancel)`.split('\n'),
  `${sec + 3}.8 Script [Info]: Dialog.lua: Dialog::CreateOk(description=The trade was successful!, title= leftItem=/Menu/Confirm_Item_Ok)`];

export default async ({ window, document, lang, state, go, click, type, key, until, wait, check, assert, $, $$ }) => {
  const en = lang === 'en', { store } = await import('../../app/js/store.js'), ledger = await import('../../app/js/ledger.js'), { world } = await import('../../app/js/world.js'), S = await import('../../app/js/skybar.js'), { watch } = await import('../../app/js/riven-watch.js'), { allRows } = await import('../../app/js/inventory.js');
  const txt = s => (typeof s === 'string' ? $(s) : s)?.textContent.replace(/\s+/g, ' ').trim() ?? '', bad = [], keep = structuredClone(store.data), sky = { ...world }, now = Date.now(), lui = ledger.lui;
  const iso = m => new Date(Date.now() + m * 6e4).toISOString(), box = el => { el.getBoundingClientRect = () => ({ left: 100, top: 50, right: 680, bottom: 500, width: 580, height: 450 }); }, tap = (el, x, y) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
  const reset = async (o = {}) => { for (const d of $$('dialog[open]')) d.close(); await wait(10); Object.assign(store.data, structuredClone({ ledger: [], stock: {}, mods: {}, spare: [], ...o })); store.setSetting('ledgerTrades', []); store.setSetting('ledgerNo', []); store.setSetting('ledgerSince', 0); Object.assign(lui, { range: 'all', by: 'day', chosen: false, unit: 'pl', own: false, q: '', k: 'all', pick: null }); };
  const sales = async () => { if (!$('#view-market').classList.contains('active')) await go('market'); if ($('#ledger').hidden) await click('#mk-t-sales'); ledger.renderLedger(); await wait(20); };
  const form = async () => { await sales(); await click($('#lg-b').hidden ? '[data-k="first"]' : '[data-k="new:sell"]'); await type('#lg-find', 'cosa'); await click('[data-lg="asis"]'); }, send = async f => { $(f).requestSubmit(); await wait(40); };
  /** Cada caso por su cuenta: si uno falla, los demás también se dicen. */
  const caso = async (n, fn) => { try { await fn(); check(); } catch (e) { bad.push(`${n}: ${String(e.message).split('\n').slice(0, 6).join(' ')}`); } for (const d of $$('dialog[open]')) { delete d.getBoundingClientRect; d.close(); } await wait(20); };

  await caso('una venta del registro sale de lo suelto', async () => {
    const all = await allRows(), at = n => all.find(r => (r.k === 'part' || r.k === 'mod') && (r.en || r.n) === n).u, barrel = at('Braton Prime Barrel'), mod = at('Adaptation');
    await reset({ stock: { [barrel]: 3 }, mods: { [mod]: 2 } }); await sales();
    assert.equal(ledger.feedLog([...HEAD, ...trade(100, ['Braton Prime Barrel'], 11)]), 1); await wait(20); $('[data-trade]').requestSubmit(); $('[data-trade]')?.requestSubmit(); await until(() => store.data.ledger.length); await wait(20);
    assert.equal(store.data.ledger.length, 1, 'un doble clic no la guarda dos veces'); assert.equal(store.data.stock[barrel], 2); assert.deepEqual(store.data.ledger[0].inv, [['stock', barrel, -1]]); assert.match(txt('#toast'), /11 pl(?!\.)/); assert.ok(!/no estaba|was not in/.test(txt('#toast')), txt('#toast'));
    ledger.feedLog(trade(200, ['Adaptation (RARE RANK 0)'], 12)); await wait(20); await send('[data-trade]'); await until(() => store.data.ledger.length === 2); assert.equal(store.data.mods[mod], 1);
    if (state === 'sinred') return;   // sin la lista del sitio no se sabe qué piezas lleva un set
    const parts = all.filter(r => r.k === 'part' && r.of.some(o => o.i.n === 'Lex Prime')).map(r => [r.u, r.of.find(o => o.i.n === 'Lex Prime').q]); assert.ok(parts.length > 2);
    store.data.stock = Object.fromEntries(parts); ledger.feedLog(trade(300, ['Lex Prime Set'], 30)); await wait(20); await send('[data-trade]'); await until(() => store.data.ledger.length === 3); assert.deepEqual(store.data.stock, {}, 'las piezas del set salen'); assert.ok(!/no estaba|was not in/.test(txt('#toast')));
    store.undoLast(); assert.deepEqual([store.data.stock, ledger.pendingTrades()], [Object.fromEntries(parts), 1], 'deshacer regresa todo');
  });
  await caso('deshacer no borra el intercambio que llegó después', async () => {
    const pend = () => store.setting('ledgerTrades').map(x => x.pl);
    for (const how of ['send', 'no']) {
      await reset(); await sales(); ledger.feedLog([...HEAD, ...trade(400, ['Burston Prime Stock'], 21)]); await wait(20); if (how === 'no') await click('[data-lg="notrade"]'); else { await send('[data-trade]'); await until(() => store.data.ledger.length); }
      ledger.feedLog(trade(500, ['Burston Prime Stock'], 77)); assert.deepEqual(pend(), [77]); store.undoLast(); assert.deepEqual([pend(), store.data.ledger.length], [[77, 21], 0], how);
    }
  });
  await caso('la gráfica también cuenta ducados', async () => {
    const d = k => now - k * 864e5, duc = [{ id: 'd1', t: d(0), k: 'ducats', n: 'Lex Prime Barrel', q: 4, duc: 180 }, { id: 'd2', t: d(1), k: 'spend', n: 'Primed Flow', q: 1, duc: 350 }];
    await reset({ ledger: duc }); await sales(); assert.ok($('[data-lgunit="duc"]').getAttribute('aria-pressed') === 'true' && $('[data-lgby="day"]').getAttribute('aria-pressed') === 'true', 'sin platino abre en ducados'); assert.equal($$('#lg-chart rect').length, 2);
    assert.match($$('[data-lgcol]').at(-1).getAttribute('aria-label'), en ? /ducats earned 180, spent 0, balance \+180$/ : /ducados ganados 180, gastados 0, saldo \+180$/); assert.match(txt('#lg-read'), /180.*0.*\+180/); assert.match(txt('#lg-chart tbody'), /180 0 \+180|1800\+180/);
    for (const by of ['week', 'month', 'day']) { await click(`[data-lgby="${by}"]`); assert.ok($$('#lg-chart rect').length, by); }
    $('[data-lgunit="pl"]').focus(); $('[data-lgunit="pl"]').focus(); await click('[data-lgunit="pl"]'); assert.equal(document.activeElement.dataset.lgunit, 'pl'); assert.equal($$('#lg-chart rect').length, 0); assert.match(txt('#lg-chart .lg-none'), en ? /no platinum/ : /no anotaste platino/);
    await reset({ ledger: [...duc, { id: 'p', t: d(40), k: 'sell', n: 'A', q: 1, pl: 9 }] }); ledger.renderLedger(); await wait(); assert.equal($('[data-lgunit="pl"]').getAttribute('aria-pressed'), 'true', 'con platino, abre en platino'); await click('[data-lgunit="duc"]'); assert.equal($$('#lg-chart rect').length, 2);
  });
  await caso('lo que más ha dejado resta lo que costó', async () => {
    await reset({ ledger: [{ id: 'a', t: now - 1e6, k: 'sell', n: 'Caro', q: 1, pl: 110 }, { id: 'b', t: now - 2e6, k: 'buy', n: 'Caro', q: 1, pl: 105 }, { id: 'c', t: now - 3e6, k: 'sell', n: 'Regalado', q: 1, pl: 60 }] }); await sales();
    assert.deepEqual($$('.lg-top li').map(li => [txt(li.querySelector('p')), txt(li.querySelector('.lg-n'))]), [['Regalado', '60 pl'], ['Caro', '5 pl']]); assert.match(txt($$('.lg-top li')[1]), /110 pl.*105 pl/);
  });
  await caso('corregir solo el precio conserva el rango', async () => {
    await reset({ ledger: [{ id: 'r', t: now - 1e6, k: 'sell', n: 'Mod raro', q: 1, pl: 5, rank: 5 }] }); await sales(); await click('[data-lg="edit"]'); await type('#lg-amt', '6'); await send('#lg-form'); assert.deepEqual([store.data.ledger[0].pl, store.data.ledger[0].rank], [6, 5]);
  });
  await caso('el margen del formulario no lo cierra, y un clic fuera no tira lo escrito', async () => {
    await reset(); await form(); await type('#lg-amt', '777'); const d = $('#lg-dlg'); box(d); tap(d, 110, 200); await wait(); assert.ok(d.open, 'se cerró con un clic dentro'); tap(d, 10, 10); await wait(); assert.ok(d.open && $('#lg-amt').value === '777' && txt('#lg-err').length > 20, 'se perdió lo escrito');
    await click('#lg-dlg footer [data-lg="close"]'); assert.ok(!d.open); await click('[data-k="first"]'); tap(d, 110, 200); await wait(); assert.ok(d.open); tap(d, 10, 10); await wait(); assert.ok(!d.open, 'vacío sí se cierra con un clic fuera');
  });
  await caso('una fecha de mañana o un total enorme se dicen', async () => {
    await reset(); await form(); await type('#lg-amt', '200000000'); await send('#lg-form'); assert.match(txt('#lg-err'), /100,000,000/); await type('#lg-amt', '50'); $('.lg-form details').open = true;
    const at = h => { const d = new Date(Date.now() + h * 36e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }; await type('#lg-t', at(20)); await send('#lg-form');
    assert.equal(store.data.ledger.length, 0, 'guardó con fecha de mañana'); assert.match(txt('#lg-err'), en ? /not arrived yet/ : /todavía no llega/); assert.equal(document.activeElement.id, 'lg-t'); await type('#lg-t', at(-1)); await send('#lg-form'); assert.equal(store.data.ledger.length, 1);
  });

  const F = (tier, m, end, from = -10) => ({ id: tier + m + end, tier, missionType: m, node: 'Hepit (Void)', enemy: 'Orokin', activation: iso(from), expiry: iso(end) });
  const data = (o = {}) => ({ timestamp: iso(0), cetusCycle: { state: 'night', activation: iso(-20), expiry: iso(46) }, vallisCycle: { state: 'cold', activation: iso(-5), expiry: iso(15) }, cambionCycle: { state: 'fass', activation: iso(-10), expiry: iso(90) }, zarimanCycle: { state: 'corpus', activation: iso(-10), expiry: iso(140) }, duviriCycle: { state: 'sorrow', activation: iso(-10), expiry: iso(110) }, fissures: [F('Lith', 'Excavation', 40)], ...o });
  const use = async (d, error = null) => { Object.assign(world, { data: d, at: Date.now(), error }); S.renderSky(); await wait(); };
  store.setSetting('sky', {});
  await caso('una fisura vencida se va aunque el filtro tenga el foco', async () => {
    await use(data({ fissures: [F('Lith', 'Capture', .025), F('Lith', 'Survival', 40), F('Lith', 'Rescue', 50, .025), F('Meso', 'Capture', 60)] })); await click('[data-sky="fissure"]'); const era = $('[data-sky-f="era"]'); await type(era, 'Lith'); const sel = $('[data-sky-f="era"]'); assert.equal(document.activeElement, sel);
    assert.equal($$('.sky-f').length, 2); await until(() => !/^(Capture|Captura)/.test(txt($('.sky-f').querySelector('b span + span'))) && $$('.sky-f').length === 2, 6000); assert.match(txt('[data-sky-n]'), /^2/); assert.match(txt('.sky-fs'), en ? /Survival.*Rescue/ : /Supervivencia.*Rescate/);
    assert.equal($('[data-sky-f="era"]'), sel, 'la lista abierta no se toca'); assert.equal(document.activeElement, sel); assert.equal(txt('[data-n="normal"]'), '3'); await type(sel, 'any');
  });
  await caso('poner la PC en hora corrige la franja en ese momento', async () => {
    const real = Date.now, late = 2 * 36e5, d = data(); let asked = 0; const get = globalThis.fetch;
    try { Date.now = () => real() - late; Object.assign(world, { data: d, at: Date.now(), error: null }); S.tickSky(); S.renderSky(); assert.match(S.skyNote()?.text || '', /atrasada/); globalThis.fetch = (...a) => { asked++; return get(...a); }; } finally { Date.now = real; }
    S.tickSky(); assert.equal(S.skyNote(), null, 'sigue diciendo que va atrasada'); const c = S.skyItems().find(x => x.key === 'cetus'); assert.ok(Math.abs(c.end - Date.now() - 46 * 6e4) < 6e4, `faltan ${(c.end - Date.now()) / 6e4} min`); await wait(300); globalThis.fetch = get; assert.ok(asked, 'se vuelve a pedir el mundo');
  });
  await caso('Inicio enseña los ciclos que quitaste de la franja', async () => {
    await use(data()); store.setSetting('sky', { off: ['cetus', 'duviri'] }); S.renderSky(); await go('arsenal'); await go('home'); await click('[data-htab="home"]'); assert.equal($$('#home .h-cyc').length, 2); store.setSetting('sky', {}); S.renderSky(); await go('arsenal'); await go('home'); assert.ok(!$('#home .h-cycles'));
  });
  await caso('la versión mini dice qué pasa y nombra su campana', async () => {
    const { renderMini } = await import('../../app/js/mini.js'), mini = async () => { renderMini(); await wait(); return txt($$('#mini .mn-box').find(b => /El mundo ahora|world now/i.test(txt(b.querySelector('h2'))))); };
    store.setSetting('sky', {}); await use(data()); await click('#mini-open');
    try {
      await mini(); const label = $$('#mini .mn-bell').map(b => b.getAttribute('aria-label')).find(x => /Lith/.test(x)); if (S.skyItems().find(x => x.key === 'fissure').alarm) assert.match(label || '', en ? /another Lith Excavation fissure/ : /otra fisura Lith de Excavación/);
      await use(null); assert.match(await mini(), en ? /Loading/ : /Cargando el mundo/); await use(null, 'x'); assert.match(await mini(), en ? /connection/ : /Revisa tu conexión/); store.setSetting('sky', { off: ['cetus', 'vallis', 'cambion', 'zariman', 'duviri', 'fissure', 'baro'] }); assert.match(await mini(), en ? /Nothing to show/ : /Nada que mostrar/);
    } finally { store.setSetting('sky', {}); await use(data()); await click('#mini [data-mn="full"]'); }
  });
  await caso('la tecla «/» va al buscador que está a la vista', async () => {
    const P = window.HTMLElement.prototype, was = Object.getOwnPropertyDescriptor(P, 'offsetParent'); Object.defineProperty(P, 'offsetParent', { configurable: true, get() { return this.closest('[hidden], .view:not(.active), dialog:not([open])') ? null : document.body; } });
    try { await reset({ ledger: [{ id: 'a', t: now, k: 'sell', n: 'A', q: 1, pl: 1 }] }); await sales(); $('#mk-t-sales').focus(); await key('/'); assert.equal(document.activeElement.id, 'lg-q'); await click('#mk-t-prices'); $('#mk-t-prices').focus(); await key('/'); assert.equal(document.activeElement.id, 'mk-q'); } finally { Object.defineProperty(P, 'offsetParent', was); }
  });
  await caso('la búsqueda a mano de Rivens respeta las 10 por minuto', async () => {
    const get = globalThis.fetch; let asked = 0; globalThis.fetch = (...a) => { const w = /auctions.*weapon_url_name=(\w+)/.exec(String(a[0]?.url || a[0]))?.[1]; if (!w) return get(...a); asked++; return state === 'sinred' ? get(...a) : Promise.resolve(new Response(JSON.stringify({ payload: { auctions: [1, 2, 3].map(n => ad(n, w)) } }))); }; const free = watch.adsRoom, room = () => { watch.adsRoom = () => true; };   // como si ya hubiera pasado el minuto
    try {
      room(); await go('rivens'); await click('#ri-t-market'); const pick = async w => { await until(() => $('#ri-q')); await type('#ri-q', w); await key('Enter', {}, $('#ri-q')); }; if ($('#ri-q')) await pick('torid'); if ($('[data-want="any"]')) await click('[data-want="any"]');
      await until(() => $('[data-ri="again"]') && !$('[data-ri="again"]').disabled, 9000); const n = $$('.ri-ad').length; if (state !== 'sinred') assert.ok(n >= 3); watch.adsRoom = free; watch.noteAds(10); asked = 0; await click('[data-ri="again"]'); await until(() => !$('[data-ri="again"]').disabled); assert.equal(asked, 0, 'consultó sin lugar'); assert.match(txt('#ri-ads'), en ? /Wait a moment/ : /Espera un momento/); assert.equal($$('.ri-ad').length, n, 'lo que se veía sigue ahí'); assert.ok(!$('#ri-ads .empty'));
      room(); asked = 0; await click('[data-ri="again"]'); await until(() => !$('[data-ri="again"]').disabled, 9000); if (state !== 'sinred') assert.equal(asked, 1); assert.ok(!/Espera un momento|Wait a moment/.test(txt('#ri-ads')));
    } finally { watch.adsRoom = free; globalThis.fetch = get; }
  });

  Object.assign(store.data, keep); for (const k of Object.keys(store.data)) if (!(k in keep)) delete store.data[k];
  store.save(); Object.assign(world, sky); Object.assign(lui, { range: 'all', chosen: false, own: false, pick: null }); S.renderSky(); await go('home');
  if (bad.length) throw new Error(`${bad.length} casos: ${bad.join(' || ')}`);
};
