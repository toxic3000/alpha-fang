// Franja de arriba: sale en todas las secciones, cuenta sin repintar, detalle con filtros y avisos, personalizar, ventana angosta, reloj equivocado, sin datos y versión mini.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), { world } = await import('../../app/js/world.js'), S = await import('../../app/js/skybar.js'), C = await import('../../app/js/skybar-core.js');
  const en = lang === 'en', text = el => (typeof el === 'string' ? $(el) : el).textContent.replace(/\s+/g, ' ').trim(), item = k => $(`#skybar [data-sky="${k}"]`), keys = () => $$('#skybar .sky-i').map(x => x.dataset.sky);
  const keep = { d: world.data, at: world.at, err: world.error, al: structuredClone(store.data.alarms), sky: store.setting('sky') };
  const paint = async () => { S.renderSky(); await wait(); }, close = () => click('[data-sky-close]');
  const iso = m => new Date(Date.now() + m * 6e4).toISOString(), F = (tier, missionType, end, o = {}) => ({ id: tier + missionType + end, tier, missionType, node: 'Hepit (Void)', enemy: 'Orokin', activation: iso(-10), expiry: iso(end), isHard: false, isStorm: false, ...o });
  const fake = () => ({ timestamp: iso(0), cetusCycle: { state: 'night', activation: iso(-20), expiry: iso(30) }, vallisCycle: { state: 'cold', activation: iso(-5), expiry: iso(15) }, cambionCycle: { state: 'fass', activation: iso(-10), expiry: iso(90) }, zarimanCycle: { state: 'corpus', activation: iso(-10), expiry: iso(140) },
    duviriCycle: { state: 'sorrow', activation: iso(-10), expiry: iso(110) }, voidTrader: { activation: iso(1500), expiry: iso(4380), location: 'Kronia Relay (Saturn)', inventory: [] },
    fissures: [...C.ERAS.map((e, k) => F(e, 'Capture', 40 + k)), F('Lith', 'Survival', 70), F('Axi', 'Spy', 50, { isHard: true }), F('Neo', 'Skirmish', 60, { isStorm: true }), F('Omnia', 'Convoy_defense', 33, { node: 'TauNode156', enemy: 'TauNode156' }), F('Meso', '"><img src=x>', 44, { node: '"><img src=x>' })] });
  const use = async (d, { at = Date.now(), err = null } = {}) => { Object.assign(world, { data: d, at, error: err }); await paint(); };
  try {
    /* en todas las secciones, con lo que haya */
    for (const v of ['home', 'arsenal', 'builds', 'settings']) { await go(v); assert.ok(!$('#skybar').hidden && $('#skybar').textContent.trim(), 'sin franja en ' + v); }
    if (state === 'sinred') { assert.deepEqual(keys(), ['note']); assert.match(text(item('note')), en ? /Offline|No connection|No world data/ : /Sin conexión.*Sin datos del mundo/); await click(item('note')); assert.ok($('#sky-note .net-note')); for (const k of ['fis', 'baro', 'set', 'places']) await click(`#sky-t-${k}`); await close(); }

    await use(fake());
    assert.deepEqual(keys(), C.ITEMS); assert.ok(!$('#skybar img')); for (const b of $$('#skybar .sky-i')) assert.ok(b.querySelector('.ic, .era') && b.querySelector('b').textContent.trim() && b.getAttribute('aria-label') && b.title, 'dibujo, estado y nombre: ' + b.dataset.sky);
    assert.match(text(item('cetus')), en ? /^Cetus Night (30m 00s|29m \d\ds)$/ : /^Cetus Noche (30m 00s|29m \d\ds)$/); assert.match(text(item('duviri')), en ? /Sorrow 1h/ : /Tristeza 1h/); assert.match(text(item('baro')), en ? /Arrives in 1d/ : /Llega en 1d/);
    const fis = S.skyItems().find(x => x.key === 'fissure'), own = ['goal', 'mine'].includes(fis.why);   // en la tanda completa, las pruebas de antes pudieron anotar reliquias o metas
    if (state === 'ejemplo') assert.ok(own, 'con reliquias anotadas, la fisura es para una tuya'); if (own) assert.ok(store.relicCount(fis.short) > 0);
    assert.match(text(item('fissure')), own ? (en ? /Open your \w+ \w+ Capture/ : /Abre tu \w+ \w+ Captura/) : fis.why ? (en ? /^\w+ fissure Capture/ : /^Fisura \w+ Captura/) : (en ? /9 open/ : /9 abiertas/));
    assert.ok(!$('#skybar [aria-live], #skybar [role=status], #skybar [role=timer], #skybar [role=alert]'), 'la cuenta no se anuncia cada segundo');

    /* corre sin repintar: solo cambia el texto de las cuentas, y los botones son los mismos */
    const seen = [], first = item('cetus'), label = first.getAttribute('aria-label'), eye = new window.MutationObserver(l => seen.push(...l)); eye.observe($('#skybar'), { subtree: true, childList: true, characterData: true, attributes: true });
    const was = text(first); await until(() => text(first) !== was); await wait(1100); eye.disconnect();
    assert.ok(seen.length && seen.every(m => (m.target.nodeType === 3 ? m.target.parentElement : m.target).closest('.sky-t')), 'se repinta algo más que la cuenta'); assert.equal(item('cetus'), first); assert.equal(first.getAttribute('aria-label'), label); S.renderSky(); assert.equal(item('cetus'), first, 'sin cambios no se arma de nuevo');
    /* un ciclo que termina cambia solo, sin pedir nada a la red */
    await use({ ...fake(), cetusCycle: { state: 'night', expiry: new Date(Date.now() + 900).toISOString() } }); item('cetus').focus(); await until(() => /Día|Day/.test(text(item('cetus')))); assert.equal(document.activeElement.dataset.sky, 'cetus', 'se perdió el foco');

    /* detalle: lugares y aviso de un toque */
    await use(fake()); store.setAlarms({ cycles: [], fis: [], baro: false, mine: false, sent: {} });
    item('cetus').focus(); await click(item('cetus')); assert.ok($('#sky-dlg').open); assert.equal($$('.sky-p').length, 5); assert.equal($$('.sky-p [data-sky-al]').length, 13); assert.equal(document.activeElement.id, 'sky-t-places');
    await click('[data-sky-al="cycle:cetusCycle:day"]'); assert.deepEqual(store.alarms().cycles, ['cetusCycle:day']); assert.equal($('[data-sky-al="cycle:cetusCycle:day"]').getAttribute('aria-pressed'), 'true'); assert.match(text('#sky-said'), en ? /Day in Cetus/ : /Día en Cetus/);
    /* fisuras: filtros, textos ajenos escapados y avisos */
    await key('ArrowRight', {}, $('#sky-t-places')); assert.equal(document.activeElement.id, 'sky-t-fis'); assert.equal($$('.sky-f').length, 9); assert.ok(!$('#sky-dlg img')); assert.ok(!/TauNode/.test(text('#sky-body'))); assert.ok(!$('.sky-al [data-sky-al]'), 'sin filtro no se ofrece avisar de todas');
    await type('[data-sky-f="era"]', 'Lith'); assert.equal($$('.sky-f').length, 2); await type('[data-sky-f="mis"]', 'Survival'); assert.equal($$('.sky-f').length, 1);
    await click('.sky-al [data-sky-al]'); assert.deepEqual(store.alarms().fis, [{ tier: 'Lith', mission: 'Survival', kind: 'normal' }]); assert.ok(store.alarms().sent['f:LithSurvival70'], 'de la que ya está abierta no se avisa'); assert.equal($('.sky-bell').getAttribute('aria-pressed'), 'true'); await click('.sky-bell'); assert.deepEqual(store.alarms().fis, []);
    await click('[data-sky-kind="hard"]'); assert.ok($('.sky-none')); await type('[data-sky-f="era"]', 'any'); await type('[data-sky-f="mis"]', 'any'); assert.equal($$('.sky-f').length, 1); await click('[data-sky-kind="storm"]'); assert.equal($$('.sky-f').length, 1); await click('[data-sky-kind="normal"]');
    await type('[data-sky-f="mine"]', true); if (own) assert.ok($$('.sky-f').length && $('.sky-f .af-badge')); else assert.ok($('.sky-none')); await click('[data-sky-al="mine"]'); assert.equal(store.alarms().mine, true); await type('[data-sky-f="mine"]', false);
    /* Baro */
    await click('#sky-t-baro'); assert.match(text('#sky-body'), /Kronia/); await click('[data-sky-al="baro"]'); assert.equal(store.alarms().baro, true);
    await use({ ...fake(), voidTrader: { activation: iso(-60), expiry: iso(2000), location: 'Kronia Relay (Saturn)', inventory: [1, 2, 3] } }); assert.match(text(item('baro')), /Kronia .* 1d/); assert.ok(item('baro').classList.contains('hot')); await click('[data-sky-go="world"]'); assert.ok(!$('#sky-dlg').open && $('#view-world').classList.contains('active') && !$('#world').hidden);
    /* llegar a Avisos desde el detalle: es el mismo aviso */
    await click(item('vallis')); await click('[data-sky-go="alarms"]'); assert.ok(!$('#alarms').hidden); assert.equal($('[data-al-cycle="cetusCycle:day"]').getAttribute('aria-pressed'), 'true');

    /* personalizar: quitar, ordenar, todo quitado, volver, ocultar y regresar desde Apariencia */
    await click('#sky-set'); await type('[data-sky-show="duviri"]', false); assert.ok(!keys().includes('duviri')); $('[data-sky-mv="-1"][data-k="baro"]').focus(); await click('[data-sky-mv="-1"][data-k="baro"]'); assert.deepEqual(keys().slice(-2), ['baro', 'fissure']); assert.equal(document.activeElement.dataset.fk, 'u:baro');
    for (const k of C.ITEMS) await type(`[data-sky-show="${k}"]`, false); assert.ok($('.sky-wait')); await click('[data-sky-reset]'); assert.deepEqual(keys(), C.ITEMS);
    await click('[data-sky-hide]'); assert.ok($('#skybar').hidden); await go('settings'); assert.equal($('#sky-on').checked, false); await type('#sky-on', true); assert.ok(!$('#skybar').hidden); assert.equal(store.setting('sky').hide, false);

    /* ventana angosta: primero sin segundos, luego sin dibujo, luego los lugares del final van a «+N»; nada se corta */
    const E = window.Element.prototype, rect = E.getBoundingClientRect, room = Object.getOwnPropertyDescriptor(E, 'clientWidth'); let width = 1048;
    E.getBoundingClientRect = function () { const w = this.matches?.('.sky-i') ? ($('#skybar').classList.contains('tight') ? 85 : $('#skybar').classList.contains('calm') ? 115 : 140) : this.matches?.('.sky-x') ? 36 : 0; return { width: w, height: 40, left: 0, top: 0, right: w, bottom: 40, x: 0, y: 0 }; };
    Object.defineProperty(E, 'clientWidth', { configurable: true, get() { return this.id === 'skybar' ? width : 0; } });
    try {
      const at = async w => { width = w; store.setSetting('sky', { off: [] }); await use({ ...fake(), cetusCycle: { state: 'night', activation: iso(-20), expiry: iso(30 + w / 1000) } }); return $$('#skybar .sky-i:not([hidden])').map(x => x.dataset.sky); };
      assert.deepEqual(await at(1048), C.ITEMS); assert.ok(!$('#skybar').classList.contains('calm') && $('#sky-more').hidden);
      assert.deepEqual(await at(900), C.ITEMS); assert.ok($('#skybar').classList.contains('calm') && !$('#skybar').classList.contains('tight'));
      assert.deepEqual(await at(668), C.ITEMS); assert.ok($('#skybar').classList.contains('tight')); assert.match(text(item('cetus')), / 30m$/, 'angosta: sin segundos');
      assert.deepEqual(await at(475), ['cetus', 'vallis', 'fissure', 'baro']); assert.equal(text('#sky-more'), '+3'); assert.match($('#sky-more').title, /Deimos.*Zariman.*Duviri/); await click('#sky-more'); assert.equal($$('.sky-p').length, 5); await close();
    } finally { E.getBoundingClientRect = rect; Object.defineProperty(E, 'clientWidth', room); }

    /* el reloj de la PC mal, datos rotos, sin conexión con lo guardado */
    const far = fake(); await use(far, { at: Date.now() - 5 * 36e5 }); assert.deepEqual(keys()[0], 'note'); assert.match(text(item('note')), en ? /clock/ : /hora/);
    { const real = Date.now; try { for (const h of [-72, 72, -9e4, 9e4]) { Date.now = () => real() + h * 36e5; await use(far); S.tickSky(); assert.ok(item('cetus') && !/undefined|NaN|-\d/.test(text('#skybar')), `con ${h} h de diferencia: ${text('#skybar')}`); } } finally { Date.now = real; } S.tickSky(); await wait(400); }   // con cada salto se vuelve a pedir el mundo: que termine antes de seguir
    await use(far, { at: Date.now() + 3 * 36e5 }); assert.equal(keys()[0], 'note');
    for (const d of [{}, { fissures: 7, cetusCycle: null, voidTrader: 3 }, { cetusCycle: { state: 'constructor', expiry: 'x' }, fissures: [null, {}] }]) { await use(d); assert.equal(keys().length, 7); await click(item('cetus')); for (const k of ['fis', 'baro', 'places']) await click(`#sky-t-${k}`); await close(); }
    await use(fake(), { at: Date.now() - 12 * 6e4, err: 'x' }); assert.equal(keys()[0], 'note'); assert.match(text(item('note')), /12 min/); assert.equal(keys().length, 8); await click(item('fissure')); assert.match(text('#sky-note'), /12 min/); await close();

    /* versión mini: lo mismo, en tu orden y con su campana */
    store.setSetting('sky', { order: ['baro'], off: ['duviri'] }); store.setAlarms({ cycles: [], baro: false }); await use(fake()); await click('#mini-open'); const rows = () => $$('#mini .mn-sky');
    assert.equal(rows().length, 6); assert.match(text(rows()[0]), /^Baro/); assert.ok(rows().every(r => r.querySelector('.ic, .era'))); await wait(1100); assert.match(text(rows()[1]), en ? /Cetus Night \d+m/ : /Cetus Noche \d+m/);
    const { renderMini } = await import('../../app/js/mini.js'); renderMini();   // en ese segundo pudo cambiar un «termina en 40 min»
    const same = rows()[1]; renderMini(); assert.equal(rows()[1], same, 'la mini se repinta sin que nada cambie');
    rows()[1].querySelector('button').focus(); await click(rows()[1].querySelector('button')); assert.deepEqual(store.alarms().cycles, ['cetusCycle:day']); assert.equal(document.activeElement.dataset.mnAl, 'cycle:cetusCycle:day'); assert.equal(document.activeElement.getAttribute('aria-pressed'), 'true');
    await click('#mini [data-mn="full"]'); check();
  } finally { if ($('#sky-dlg').open) $('#sky-dlg').close(); Object.assign(world, { data: keep.d, at: keep.at, error: keep.err }); store.data.alarms = keep.al; store.setSetting('sky', keep.sky ?? {}); S.renderSky(); await wait(); }
};
