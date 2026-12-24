// Inventario y Maestría: resumen, cantidades a mano, qué conviene, sets, reliquias, recursos, vaciar con deshacer, camino de rango y «Ya lo subí».
// Si la app todavía no las conecta, se montan aquí mismo; ahí no se revisa la traducción.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), inv = await import('../../app/js/inventory.js'), mas = await import('../../app/js/mastery-view.js'), { loadCatalog } = await import('../../app/js/catalog.js');
  const { slugSync, lastQuote } = await import('../../app/js/market.js'), core = await import('../../app/js/inventory-core.js'), { masteryPoints } = await import('../../app/js/mastery.js');
  const en = lang === 'en', KEYS = ['items', 'stock', 'res', 'mods', 'relics', 'relicRef', 'spare', 'history', 'settings', 'leveled', 'next', 'account', 'prices'], keep = JSON.stringify(KEYS.map(k => store.data[k]));
  const text = s => (typeof s === 'string' ? $(s) : s)?.textContent.replace(/\s+/g, ' ').trim() || '', X = '"><img src=x>', did = [];
  const wired = !!$('#inventory'); let host = null;
  const show = async k => { if (wired) { await go(k); } else { $('#inventory').hidden = k !== 'inventory'; $('#mastery').hidden = k === 'inventory'; paint(); await wait(); } };
  const paint = () => { inv.renderInventory($('#inventory')); mas.renderMastery($('#mastery')); };
  const catalog = await loadCatalog(); catalog.items = catalog.items.filter(i => !/Doppelganger/.test(i.u));
  if (!wired) {
    host = document.createElement('div'); host.dataset.noTr = ''; host.innerHTML = '<div id="inventory"></div><div id="mastery" hidden></div>'; $('#view-home').append(host); $('#ask').dataset.noTr = '';
    const h = { toast: m => did.push(['toast', m]), refresh: () => paint(), undo: () => { store.undoLast(); paint(); }, open: u => did.push(['open', u]), market: r => did.push(['market', r]), relic: n => did.push(['relic', n]), collect: () => did.push(['collect']), go: v => did.push(['go', v]) };
    inv.indexInventory(catalog); mas.indexMastery(catalog); inv.bindInventory($('#inventory'), h); mas.bindMastery($('#mastery'), h);
  }
  const by = n => catalog.items.find(i => i.n === n), ids = () => { const l = $$('.view.active [id]').filter(e => !e.closest('[hidden]')).map(e => e.id); assert.equal(l.length, new Set(l).size, 'ids repetidos'); };
  const tab = async k => { await click(`#iv-t-${k}`); assert.equal($(`#iv-t-${k}`).getAttribute('aria-selected'), 'true'); ids(); }, card = id => `#iv-list > [data-id="${id}"]`, qty = k => `[data-qty="${k}"]`, stk = u => store.data.stock?.[u] || 0;
  const redo = async o => { Object.assign(store.data, o); store.save(); Object.assign(inv.iui, { q: '', n: 36, tab: 'parts', sug: {}, ranks: {} }); paint(); await wait(); };

  /* vacío: dice cómo se llena y qué no se puede leer */
  const lex = by('Lex Prime'), rhino = by('Rhino Prime'), P = lex.parts.filter(p => !p.res), barrel = P.find(p => /Barrel/.test(p.en || p.n)), [r0, r1] = rhino.parts.filter(p => !p.res), idB = 'part:' + barrel.u;
  Object.assign(inv.iui.parts, { have: null, kind: 'prime', v: 'all', free: false, goal: false, by: 'pl' }); Object.assign(inv.iui.relics, { have: null, era: 'all' }); Object.assign(inv.iui.sets, { show: 'all', by: 'n' }); inv.iui.res.show = null;
  await redo({ items: {}, stock: {}, res: {}, mods: {}, relics: {}, relicRef: {}, spare: [], history: [], prices: {}, leveled: {} }); await show('inventory');
  assert.ok($('.iv-first')); assert.equal($$('.iv-way').length, 4); assert.match(text('.iv-first'), en && wired ? /no official way/ : /no ofrece una forma oficial/); assert.ok(!$('#inventory .iv-stats'), 'vacío no enseña ceros');
  await click('[data-iv="way"][data-go="hand"]'); assert.equal(document.activeElement.id, 'iv-q'); assert.ok($$('#iv-list > .iv-card').length >= 36);

  /* a mano: +, −, escribir, +5, flechas, Escape y lo que no se entiende */
  assert.deepEqual(['12', '1,200', '+5', '-3', '', 'x', '1.5', '−2'].map(s => inv.readQty(s, 4)), [12, 1200, 9, 1, 0, null, null, 2]);
  await type('#iv-q', lex.n); assert.ok($(card(idB)), 'la búsqueda encuentra la pieza'); assert.ok($$('#iv-list > .iv-card').length < 10);
  await click(`[data-iv="inc"][data-key="${idB}"]`); assert.equal(stk(barrel.u), 1); assert.ok($('#inventory .iv-stats'), 'aparece el resumen'); assert.equal($('.iv-first'), null);
  await type(qty(idB), '+5'); assert.equal(stk(barrel.u), 6); assert.equal($(qty(idB)).value, '6'); await type(qty(idB), 'x'); assert.equal(stk(barrel.u), 6); assert.equal($(qty(idB)).getAttribute('aria-invalid'), 'true');
  await key('Escape', {}, $(qty(idB))); assert.equal($(qty(idB)).value, '6'); await key('ArrowUp', {}, $(qty(idB))); await key('ArrowDown', { shiftKey: true }, $(qty(idB))); assert.equal(stk(barrel.u), 0, '7 − 10 se queda en 0'); await key('ArrowUp', {}, $(qty(idB))); assert.equal(stk(barrel.u), 1); assert.equal(document.activeElement.dataset.qty, idB, 'el foco no se pierde');
  // A medio clic no se redibuja: el siguiente toque no se pierde.
  { const b = $(`[data-iv="inc"][data-key="${idB}"]`); b.dispatchEvent(new window.Event('pointerdown', { bubbles: true })); await type(qty(idB), '4'); assert.ok(b.isConnected, 'el botón sigue vivo mientras lo aprietas'); window.dispatchEvent(new window.Event('pointerup')); await wait(20); assert.equal(stk(barrel.u), 4); }

  /* qué conviene: con precio se compara; sin precio no se recomienda nada */
  await until(() => slugSync(barrel.u, barrel.en || barrel.n) || state === 'sinred' || Date.now());
  const D = 864e5, items = { [lex.u]: { st: 'owned', parts: {} }, [rhino.u]: { st: 'want', parts: {} } }, stock = Object.fromEntries([...P.map(p => [p.u, p === barrel ? 4 : 1]), [r0.u, 1]]);
  const ref = slugSync(barrel.u, barrel.en || barrel.n), prices = ref ? { [ref]: [[Date.now() - D, 1, 1]] } : {};
  await redo({ items, stock, prices }); Object.assign(inv.iui.parts, { have: null, v: 'all' }); paint(); await wait();
  assert.equal($$('#iv-list > .iv-card').length, P.length + 1); assert.ok($('.iv-cover'), 'una meta pide lo que ya tienes');
  if (ref && lastQuote(ref)) { const duc = $(`${card(idB)} .iv-say`); assert.equal(duc.dataset.v, 'ducats'); await type('#iv-rate', '50'); assert.equal(store.setting('ducatRate'), 50); assert.equal($(`${card(idB)} .iv-say`).dataset.v, 'plat'); await type('#iv-rate', '10'); await click('[data-iv="only"][data-v="ducats"]'); assert.ok($$('#iv-list > .iv-card').every(c => c.querySelector('.iv-say').dataset.v === 'ducats')); inv.iui.parts.v = 'all'; }
  await click(`[data-iv="use"][data-of="${rhino.u}"]`); assert.equal(stk(r0.u), 0); assert.ok(store.get(rhino.u).parts[r0.u], 'quedó marcada en la meta'); assert.equal($('.iv-cover'), null); store.undoLast(); assert.equal(stk(r0.u), 1); await redo({});
  if (ref) { const b = $(`[data-iv="sell"][data-of="${idB}"]`); await click(b); assert.equal(stk(barrel.u), 0); assert.equal(store.data.spare.find(s => s.slug === ref).q, 4); assert.ok($(card(idB)), 'sigue en la lista: aún la tienes'); store.undoLast(); assert.equal(stk(barrel.u), 4); assert.equal(store.data.spare.length, 0, 'se deshace completo'); }
  await redo({}); for (const o of ['duc', 'ratio', 'q', 'free', 'n', 'pl']) await type('[data-ivf="by"]', o); await type('[data-ivf="free"]', true); await type('[data-ivf="goal"]', true); await click('#iv-reset, [data-ivf="goal"]'); Object.assign(inv.iui.parts, { free: false, goal: false }); await redo({});

  /* lo que salió en fisuras: se suma una sola vez */
  await redo({ history: [{ t: Date.now(), u: rhino.u, pu: r1.u, n: X, marked: false }, { t: Date.now() - 9, u: rhino.u, pu: r1.u, n: X, marked: true }] }); assert.ok($('.iv-seen')); await click('[data-iv="seen"]'); assert.equal(stk(r1.u), 1); assert.equal($('.iv-seen'), null); store.undoLast(); assert.equal(stk(r1.u), 0); await redo({}); assert.ok($('.iv-seen'), 'al deshacer se vuelve a ofrecer'); await click('[data-iv="unseen"]'); assert.equal(stk(r1.u), 0);

  /* precios: con avance y botón de detener; sin internet lo dice */
  if ($('[data-iv="prices"]') && !$('[data-iv="prices"]').disabled) { $('[data-iv="prices"]').click(); await until(() => $('[data-iv="stop"]')); await until(() => !$('[data-iv="stop"]'), 25000); assert.ok($('.iv-dates > small'), 'dice cómo le fue'); if (state === 'sinred') assert.equal($$('.iv-dates > small').length, 1); }

  /* sets */
  await tab('sets'); const S = `[data-id="set:${lex.u}"]`; assert.ok($(`${S} .iv-tag.full`), 'Lex Prime completo'); assert.equal(core.inventory({ items: [], relics: [], data: {} }).length, 0); await type('[data-ivf="show"]', 'full'); assert.equal($$('#iv-list > .iv-card').length, 1); await type('[data-ivf="show"]', 'all'); for (const o of ['pl', 'duc', 'name', 'n']) await type('[data-ivf="by"]', o);

  /* reliquias: cada refinamiento por separado */
  await tab('relics'); const axi = catalog.relics.find(r => r.e === 'Axi' && !r.v) || catalog.relics.find(r => r.e === 'Axi'), rid = 'relic:' + axi.n; await type('#iv-q', axi.n); await type(qty(rid + '#0'), '3'); await click(`[data-iv="refine"][data-of="${rid}"][data-ref="3"]`);
  assert.deepEqual(store.relicSplit(axi.n), [2, 0, 0, 1]); assert.equal(store.relicCount(axi.n), 3); assert.equal($(qty(rid + '#3')).value, '1'); await type('#iv-q', ''); await type('[data-ivf="have"]', 'all'); assert.ok($$('#iv-list > .iv-card').length >= 36);
  { const n = $$('#iv-list > .iv-card').length; if ($('.iv-more')) { await click('.iv-more'); assert.ok($$('#iv-list > .iv-card').length > n, 'Ver más agrega'); assert.ok($$('#iv-list > .iv-card')[n].contains(document.activeElement), 'el foco va a la primera nueva'); } }

  /* recursos de mis metas: tengo, necesito, me falta */
  await tab('res'); assert.ok($('.iv-plan')); const row = $('.iv-res'), rkey = row.dataset.id; assert.equal(row.querySelector('.iv-res-c[data-ok]').dataset.ok, 'false'); await type(qty(rkey), '9,999,999'); assert.equal($(`[data-id="${rkey}"] .iv-res-c[data-ok]`).dataset.ok, 'true'); assert.equal(store.data.res[rkey.slice(4)], 9999999);
  for (const o of ['short', 'mine', 'all']) await type('[data-ivf="show"]', o);

  /* mods y arcanos: siempre a la vista, por rango, con qué vender y el foco en su lugar */
  const focus = () => document.activeElement?.dataset, inView = () => $('#inventory').contains(document.activeElement);
  await redo({ mods: {}, stock: {}, items: {}, spare: [], res: {}, relics: {} }); assert.ok($('#iv-t-other'), 'la pestaña está aunque no tengas nada'); await tab('other'); assert.ok($$('#iv-list > .iv-mod').length >= 36, 'sin nada anotado enseña todo el juego');
  await type('#iv-q', 'serration'); const mod = $$('#iv-list > .iv-mod').map(c => c.dataset.id).find(k => /WeaponDamageAmountMod$/.test(k)) || $('#iv-list > .iv-mod').dataset.id, mu = mod.slice(4), M = k => qty(`${mod}#${k}`);
  await type(M(0), '4'); assert.equal(store.data.mods[mu], 4); await type(`[data-modrank="${mod}"]`, '8'); assert.equal(focus().qty, `${mod}#8`, 'el rango elegido queda listo para escribir'); await type(M(8), '1'); assert.equal(store.data.mods[`${mu}@8`], 1);
  await type('#iv-q', ''); assert.equal($('[data-ivf="have"]').value, 'all', 'al anotar lo primero la lista no cambia sola'); await type('[data-ivf="have"]', 'mine'); assert.equal($$('#iv-list > .iv-mod').length, 1);
  { const s = $(`[data-iv="sell"][data-of="${mod}"]`); if (s) { s.focus(); await click(s); assert.deepEqual(store.data.mods, { [`${mu}@8`]: 1 }, 'vende los repetidos y deja el de mayor rango'); assert.equal(store.data.spare[0].q, 4); assert.ok(inView(), 'el foco no se pierde al vender'); store.undoLast(); assert.equal(store.data.mods[mu], 4); paint(); await wait(); } }
  await click('[data-iv="empty"]'); await click('#ask-yes'); await until(() => !Object.keys(store.data.mods).length); await until(() => $('.iv-undone')); assert.ok(inView(), 'el foco no se pierde al vaciar'); await click('.iv-undone button'); assert.equal(store.data.mods[mu], 4); assert.ok(inView(), 'ni al deshacer');

  /* recursos sin metas: se puede anotar Endo, y la lista no salta */
  await redo({ mods: {}, res: {} }); await tab('res'); await type('#iv-q', 'endo'); await type(qty('res:Endo'), '5,000'); assert.equal(store.data.res.Endo, 5000); await type('#iv-q', ''); assert.equal($('[data-ivf="show"]').value, 'all', 'no se cambia sola a «lo que tengo»');
  await redo({ items: { [rhino.u]: { st: 'want', parts: {} } }, res: {} }); await tab('res'); await type(qty(rkey), '9,999,999');

  /* vaciar: pregunta, borra y se deshace */
  await click('[data-iv="empty"]'); assert.ok($('#ask').open, 'pregunta antes'); await click('#ask-no'); assert.ok(Object.keys(store.data.res).length, 'decir que no, no borra'); await click('[data-iv="empty"]'); await click('#ask-yes'); await until(() => !Object.keys(store.data.res).length); await until(() => $('.iv-undone')); await click('.iv-undone button'); assert.equal(store.data.res[rkey.slice(4)], 9999999); assert.equal($('.iv-undone'), null);

  /* lo que se vende y no es pieza: con un nombre raro no se vuelve HTML */
  await redo({ spare: [{ slug: 'cosa_rara', n: X, img: null, q: 2 }] }); await tab('other'); assert.equal($$('#iv-list > .iv-card').length, 1); assert.ok(!$('#inventory img[src="x"]')); await click('[data-iv="dec"]'); assert.equal(store.data.spare[0].q, 1);
  $('#iv-t-other').focus(); await key('Home'); assert.equal(document.activeElement.id, 'iv-t-parts'); await key('ArrowRight'); assert.equal(document.activeElement.id, 'iv-t-sets');
  await type('#iv-q', 'zzzz'); assert.ok($('#iv-list .empty')); await click('#iv-list .empty button'); assert.equal($('#iv-q').value, '');

  /* ---------- Maestría ---------- */
  const old = JSON.parse(keep), i0 = old[0], acc = old[KEYS.indexOf('account')];
  Object.assign(store.data, { items: i0, account: acc, stock: {}, leveled: {} }); store.save(); Object.assign(mas.mui, { mine: false, free: true, guns: false, cat: 'all', show: 'left', q: '', n: 24, steps: 12 }); await show('mastery'); await until(() => $('.mv-head') && $('.mv-steps, .mv-path .empty')); ids();
  await type('#mv-rank', '3'); assert.equal(store.setting('mr'), 3); assert.match(text('.mv-mid h2'), /3.*4/);
  if (acc?.at) { assert.match(text('.mv-head .iv-big'), en && wired ? /only the rank test/ : /solo falta pasar el examen/); assert.ok(!$('.mv-step')); await type('#mv-rank', ''); assert.equal(store.setting('mr') ?? null, null); assert.match(text('.mv-mid h2'), /12.*13/); }   // con perfil, manda el rango que trae
  await type('#mv-rank', '35'); assert.match(text('.mv-mid h2'), en && wired ? /highest rank/ : /rango más alto/); assert.ok(!$('.mv-path') && !/6/.test(text('.mv-mid h2')), 'después de Legendario 5 no hay otro'); assert.equal($$('#mv-rank option').length, 37);
  { store.data.account = null; store.setSetting('mr', null); store.save(); paint(); await wait(); assert.match(text('.mv-mid h2'), en && wired ? /Tell me your rank/ : /Dime tu rango/, 'sin perfil ni rango no se afirma ninguno'); check(); store.data.account = acc; store.save(); paint(); await wait(); }
  if (!acc?.at) await type('#mv-rank', '3');
  const steps = $$('.mv-step'); assert.ok(steps.length, 'propone un camino'); const n = s => Number(s.replace(/\D/g, '')), sums = $$('.mv-sum b').map(b => n(b.textContent)), each = $$('.mv-step .iv-tag.full').map(b => n(b.textContent));
  sums.forEach((s, k) => assert.equal(s, each.slice(0, k + 1).reduce((a, b) => a + b, 0), 'el total acumulado cuadra')); assert.ok(steps.every(s => s.querySelector('ul li')), 'cada paso dice por qué');
  const u = $('.mv-step [data-mv="up"]').dataset.u2; await click('.mv-step [data-mv="up"]'); assert.ok(store.data.leveled[u]); assert.ok(!$$('.mv-step [data-mv="up"]').some(b => b.dataset.u2 === u), 'ya no se propone');
  await type('#mv-show', 'done'); await type('#mv-q', catalog.items.find(i => i.u === u).n); assert.ok($(`[data-mv="down"][data-u2="${u}"]`), 'se puede quitar la marca'); await click(`[data-mv="down"][data-u2="${u}"]`); assert.ok(!store.data.leveled[u]); store.undoLast(); assert.ok(store.data.leveled[u]); store.undoLast(); assert.ok(!store.data.leveled?.[u], 'se deshace'); paint();
  await type('#mv-show', 'left'); await type('#mv-q', ''); for (const f of ['guns', 'mine', 'free']) { const was = $(`[data-mvf="${f}"]`).getAttribute('aria-pressed'); await click(`[data-mvf="${f}"]`); assert.notEqual($(`[data-mvf="${f}"]`).getAttribute('aria-pressed'), was); }
  mas.mui.mine = false; mas.mui.free = true; paint(); await wait(); await click('[data-mvf="guns"]');
  await click('[data-mvcat="melee"]'); assert.equal($('[data-mvcat="melee"]').getAttribute('aria-pressed'), 'true'); assert.equal($$('.mv-row').length, 24); await click('#mv-list [data-mv="more"]'); assert.equal($$('.mv-row').length, 48); assert.ok($$('.mv-row')[24].contains(document.activeElement)); await click('[data-mvcat="all"]');
  { const w = $('.mv-step [data-mv="want"]'); if (w) { const wu = w.dataset.u2; await click(w); assert.equal(store.status(wu), 'want'); } const hb = $('.mv-step [data-mv="hide"]'), hu = hb.dataset.u2; await click(hb); assert.ok(store.next().hidden.includes(hu)); assert.ok(!$$('.mv-step [data-mv="hide"]').some(b => b.dataset.u2 === hu)); }
  { // «Ya lo subí» y «No me interesa»: el foco pasa al mismo botón de lo que ocupa su lugar
    const at = k => $$('.mv-step')[k], fu = at(1).querySelector('[data-mv="up"], [data-mv="hide"]'), kind = fu.dataset.mv, u2 = fu.dataset.u2; fu.focus(); await click(fu); await wait(20);
    assert.equal(focus().mv, kind, 'mismo botón'); assert.notEqual(focus().u2, u2); assert.ok(at(1).contains(document.activeElement) || !at(1), 'en el mismo renglón'); }
  { // Las cámaras de Kitgun y las tablas de K-Drive: se marcan, se quitan y se recuperan en Qué sigue
    await click('[data-mvcat="modular"]'); assert.equal($$('.mv-row').length, 9); assert.ok(!$('.mv-row [data-mv="open"]'), 'no tienen ficha'); const b = $('.mv-row [data-mv="up"]'), k = b.dataset.u2; await click(b); assert.ok(store.data.leveled[k]); store.undoLast(); paint(); await wait(); await click('[data-mvcat="all"]');
    if (wired) { store.setNext({ hidden: [k] }); await go('next'); await click('[data-ntab="get"]'); await until(() => $('#view-next .nx-hidden [data-unhide]')); assert.equal($('#view-next .nx-hidden [data-unhide]').dataset.unhide, k); await click('#view-next .nx-hidden summary'); await click('#view-next .nx-hidden [data-unhide]'); assert.deepEqual(store.next().hidden, []); await show('mastery'); await until(() => $('.mv-step')); } }
  if (wired && acc?.at) { // Un perfil con un Kitgun y un K-Drive: se guarda su experiencia y Maestría suma sus puntos
    const HB = '/Lotus/Types/Vehicles/Hoverboard/HoverboardParts/PartComponents/HoverboardCorpusC/HoverboardCorpusCDeck', KG = '/Lotus/Weapons/SolarisUnited/Secondary/SUModularSecondarySet1/Barrel/SUModularSecondaryBarrelDPart';
    await go('account'); $('#ac-json').value = JSON.stringify({ Results: [{ DisplayName: 'Prueba', PlayerLevel: 12, LoadOutInventory: { XPInfo: [{ ItemType: rhino.u, XP: 900000 }, { ItemType: HB, XP: 900000 }, { ItemType: KG, XP: 50000 }] }, PlayerSkills: {}, Missions: [] }] });
    $('[data-acpaste]').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await wait(20); assert.deepEqual(store.data.account.more.outXp, { [HB]: 900000, [KG]: 50000 });
    await show('mastery'); await click('[data-mvcat="modular"]'); await type('#mv-show', 'done'); assert.equal($$('.mv-row').length, 1, 'el K-Drive ya está al máximo'); await type('#mv-show', 'left'); assert.equal($$('.mv-row').length, 8); await click('[data-mvcat="all"]'); check(); store.data.account = acc; store.save(); paint(); await wait(); }
  await click('.mv-know summary'); assert.ok($$('.mv-parts > div').length >= 1); check();

  /* todo como estaba */
  JSON.parse(keep).forEach((v, k) => { if (v === undefined || v === null) delete store.data[KEYS[k]]; else store.data[KEYS[k]] = v; }); store.save(); if (host) { host.remove(); delete $('#ask').dataset.noTr; } if (wired) paint(); await wait();
};
