// Ficha de un objeto: abre, sus cinco secciones, piezas y reliquias, teclado y foco, y todo tipo de objeto sin huecos ni datos raros.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), S = await import('../../app/js/sheet.js'), { loadGameData } = await import('../../app/js/game-data.js'), { world } = await import('../../app/js/world.js');
  const fs = await import('node:fs'), cat = JSON.parse(fs.readFileSync(new URL('../../app/data/catalog.json', import.meta.url), 'utf8')), game = await loadGameData();
  const en = lang === 'en', keep = JSON.stringify(store.data), text = s => $(s)?.textContent.replace(/\s+/g, ' ').trim() || '', of = n => cat.items.find(i => (i.en || i.n) === n);
  const tab = k => click(`#sh-t-${k}`), tabs = () => $$('#drawer [role="tab"]').map(b => b.dataset.shtab), back = o => { for (const k in store.data) delete store.data[k]; Object.assign(store.data, JSON.parse(o)); store.save(); };
  const ids = () => assert.equal($$('#drawer [id]').length, new Set($$('#drawer [id]').map(e => e.id)).size, 'ids repetidos');
  const names = () => { for (const b of $$('#drawer :is(button, a, input, textarea)')) assert.ok(b.textContent.trim() || b.getAttribute('aria-label') || b.getAttribute('aria-labelledby') || b.closest('label')?.textContent.trim(), 'sin nombre: ' + b.outerHTML.slice(0, 100)); };

  /* ---------- la cuenta, sin pantalla ---------- */
  const st = S.standing, ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.equal(st([1, 2, 3], 2), null, 'con tres no se compara'); assert.equal(st(ten, null), null);
  assert.equal(st(ten, 10).text, 'Lo mejor de su grupo'); assert.equal(st(ten, 1).text, 'Lo más bajo de su grupo'); assert.equal(st(ten, 1, true).text, 'Lo mejor de su grupo', 'en recarga, menos es mejor');
  assert.equal(st(ten, 7).text, 'Supera al 67 %'); assert.equal(st(ten, 3).text, 'Por debajo del 78 %'); assert.deepEqual(st(Array(9).fill(5), 5), { v: .5, text: 'Igual que los demás' });
  for (const v of ten) assert.ok(st(ten, v).v > 0 && st(ten, v).v < 1);
  const R = (n, v, c) => ({ rel: { n, v }, w: { c } }), own = { 'Axi B2': 3 };
  assert.deepEqual(S.relicOrder([R('Lith A1', true, [2, 4, 6, 10]), R('Neo C3', false, [2, 4, 6, 10]), R('Meso D1', false, [25, 23, 20, 17]), R('Axi B2', true, [2, 4, 6, 10])], n => own[n] || 0).map(x => x.rel.n), ['Axi B2', 'Meso D1', 'Neo C3', 'Lith A1'], 'primero las tuyas; la bóveda, al final');
  if (!en) { assert.equal(S.place('Venus/Fossa (Assassination)'), 'Fossa, Venus · Asesinato'); assert.match(S.place('Earth/Cambria (Spy), Rotation B'), /^Cambria, Tierra · .+ \(rotación B\)$/); assert.equal(S.place('Captain Vor'), 'Captain Vor'); }

  /* ---------- abrir: foco, fondo quieto y teclado ---------- */
  const prime = of('Rhino Prime'), braton = of('Braton Prime');
  store.patch(prime.u, { st: 'want', parts: {}, start: undefined, end: undefined }); store.data.stock = {}; store.data.res = {};
  await go('arsenal'); await type('#q', 'rhino prime'); const card = () => $$('#grid .card').find(c => c.dataset.u === prime.u);
  card().focus(); await click(card());
  assert.equal($('#drawer').getAttribute('role'), 'dialog'); assert.equal($('#drawer').getAttribute('aria-modal'), 'true'); assert.equal(document.getElementById($('#drawer').getAttribute('aria-labelledby')).textContent, prime.n);
  assert.equal(document.activeElement.id, 'sh-name'); assert.ok($('.main').inert && $('.side').inert && !$('#sheet-dim').hidden, 'lo de atrás sigue vivo');
  assert.deepEqual(tabs(), ['sum', 'stats', 'abs', 'builds', 'market']); ids(); names();
  await key('Tab', { shiftKey: true }); assert.ok(document.activeElement.id === 'drawer-close' || document.activeElement.closest('.toast'), 'el foco se sale por arriba'); await key('Tab'); assert.ok($('#drawer .sh-side').contains(document.activeElement), 'el foco se sale por abajo');
  $('#sh-t-sum').focus(); await key('ArrowRight'); assert.equal(document.activeElement.id, 'sh-t-stats'); assert.equal($('#sh-panel').getAttribute('aria-labelledby'), 'sh-t-stats'); await key('End'); assert.equal(document.activeElement.id, 'sh-t-market'); await key('Home');
  assert.equal($$('#drawer [role="tab"][tabindex="0"]').length, 1);

  /* ---------- resumen: piezas, reliquias con su refinamiento y sueltas ---------- */
  assert.equal($$('#drawer .part').length, prime.parts.length); assert.ok($$('#drawer .part').every(p => p.querySelectorAll('input').length === 1));
  const pieces = prime.parts.filter(p => cat.relics.some(r => r.r.some(w => w.u === p.u || p.u.endsWith('x'))));
  assert.ok($$('#drawer .sh-rel').length >= Math.max(3, pieces.length)); for (const row of $$('#drawer .sh-rel tbody tr')) { assert.equal(row.querySelectorAll('td').length, 4); assert.ok(row.querySelector('.tag'), 'no dice si se consigue'); }
  { const b = $('#drawer .sh-rel [data-relic]'), rel = cat.relics.find(r => r.n === b.dataset.relic), nums = [...b.closest('tr').querySelectorAll('td b')].map(x => parseFloat(x.textContent.replace(',', '.'))); assert.ok(rel.r.some(w => w.c.every((c, k) => Math.abs(c - nums[k]) < .06)), `${rel.n}: ${nums}`); }
  const p0 = $('#drawer [data-stock="1"]').dataset.p; await click('#drawer [data-stock="1"]'); assert.equal(store.data.stock[p0], 1); assert.match(document.activeElement.dataset?.fk || document.activeElement.tagName, /./);
  assert.ok($('#drawer [data-useall]'), 'no propone usar las sueltas'); await click(`#drawer [data-use="${p0}"]`); assert.ok(store.get(prime.u).parts[p0] && !store.data.stock[p0], 'usar una suelta la descuenta');
  const res = $('#drawer [data-res]'); if (res) {
    const need = prime.parts.find(p => p.u === res.dataset.res); res.focus(); await type(res, String(need.q)); assert.equal(store.data.res[need.u], need.q); assert.ok($('#drawer [data-enough] .af-badge')); assert.equal(document.activeElement, res, 'anotar un recurso mueve el foco');
    await type(res, '-5'); assert.ok(!(store.data.res[need.u] < 0)); assert.ok(+res.value >= 0); }

  // Con una reliquia tuya de lo que falta, esa va primero.
  { const left = prime.parts.filter(p => !p.res && !store.get(prime.u).parts?.[p.u]).map(p => p.u), mine = cat.relics.find(r => $$('#drawer .sh-rel [data-relic]').some(b => b.dataset.relic === r.n && left.length && b.closest('.sh-pc').querySelector('[data-part]').checked === false));
    store.addRelic?.(mine.n, 2); if (!store.relicCount(mine.n)) { store.data.relics = { ...store.data.relics, [mine.n]: 2 }; store.save(); }
    $('#drawer [data-fav]').focus(); await click('#drawer [data-fav]'); assert.equal($('#sh-best .sh-wt [data-relic]')?.dataset.relic, mine.n); assert.match(text('#sh-best .sh-way'), en ? /You have \d/ : /Tienes \d/); assert.ok($('#sh-best .ring'));
    if (state === 'sinred') assert.ok(!/Fisura \w+ abierta/.test(text('#sh-best')) || world.data);
    await click('#sh-best [data-relic]'); assert.ok($('#view-relics').classList.contains('active') && !$('#drawer').classList.contains('open') && !$('.main').inert, 'no llegó a la reliquia'); assert.equal($('#rq').value, mine.n); await type('#rq', ''); await go('arsenal'); }

  // Sin reliquia ni misión, «Lo mejor ahora» dice al menos cómo se consigue; y no se despliega una lista por uno solo.
  { const soma = of('Soma'); store.patch(soma.u, { st: 'want', parts: {} }); S.openSheet(soma.u); await wait(); assert.ok(text('#sh-best').length > 20, 'Soma no dice cómo conseguirlo'); S.closeSheet(); }
  assert.ok(!$$('#drawer summary').some(x => /\b1 (reliquias|lugares|more)/.test(x.textContent)));

  /* ---------- estadísticas y habilidades ---------- */
  await click(card()); await tab('stats'); await until(() => $('#drawer .sh-stats li'));
  assert.equal($$('#drawer .sh-stats li').length, 5); assert.equal($$('#drawer .sh-r0').length >= 3, true, 'faltan los números a rango 0'); assert.ok($$('#drawer .sh-bar').every(b => +b.style.getPropertyValue('--v') >= 0 && +b.style.getPropertyValue('--v') <= 1));
  assert.ok($$('#drawer .sh-st small').every(x => x.textContent.length > 15), 'un dato sin explicar');
  { const f = game.stats.frames[prime.u], shown = text('#drawer .sh-stats li .sh-val > :last-child b').replace(/[^\d]/g, ''); assert.equal(+shown, f.r30.health); }
  await tab('abs'); assert.equal($$('#drawer .sh-ab').length, game.abilities.frames[prime.u].abilities.length); assert.ok($$('#drawer .sh-ab p').every(p => p.lang === 'en')); assert.ok($$('#drawer .sh-ab .af-badge').length <= 1, 'un costo que no está en los datos');

  /* ---------- builds y market ---------- */
  await tab('builds'); const had = (store.data.builds || []).length; await click('#drawer [data-newbuild]'); assert.equal(store.data.builds.length, had + 1); assert.ok($('#view-builds').classList.contains('active') && $('#build-back'), 'no abrió la build nueva');
  await go('arsenal'); await click(card()); await tab('builds'); assert.ok($('#drawer [data-build]')); await click('#drawer [data-build]'); assert.ok($('#build-back')); await click('#build-back'); await go('arsenal');
  await click(card()); await tab('market');
  await until(() => $('#drawer .sh-mk') || $('#drawer .empty'), 9000); ids(); names();
  if (state !== 'sinred') { assert.ok($$('#drawer .sh-mk tbody tr').length >= 4); assert.ok($('#drawer .sh-cmpset')); }
  await key('Escape'); assert.ok(!$('#drawer').classList.contains('open')); assert.equal(document.activeElement.dataset.u, prime.u, 'Esc no regresa a la tarjeta');
  await click(card()); assert.equal($('#sh-t-sum').getAttribute('aria-selected'), 'true', 'siempre abre en el resumen'); await click('#sheet-dim'); assert.ok(!$('#drawer').classList.contains('open'), 'tocar afuera no cierra');

  /* ---------- la anterior y la siguiente de la lista ---------- */
  { await type('#q', 'prime'); const L = $$('#grid .card').map(c => c.dataset.u), at = k => $$('#grid .card')[k]; at(1).focus(); await click(at(1)); assert.ok($('#drawer .sh-steps')); ids(); names(); assert.ok(!$('#drawer [data-step="-1"]').disabled);
    await tab('stats'); await key('ArrowRight', { altKey: true }); assert.equal(S.sheet.u, L[2]); assert.equal($('#sh-t-stats').getAttribute('aria-selected'), 'true', 'se queda en la misma sección');
    $('#drawer [data-step="-1"]').focus(); await click('#drawer [data-step="-1"]'); assert.equal(S.sheet.u, L[1]); assert.equal(document.activeElement.dataset.step, '-1', 'se puede seguir con Enter'); await click('#drawer [data-step="-1"]'); assert.equal(S.sheet.u, L[0]); assert.ok($('#drawer [data-step="-1"]').disabled); assert.ok($('#drawer').contains(document.activeElement));
    await key('ArrowLeft', { altKey: true }); assert.equal(S.sheet.u, L[0], 'en la primera no hay anterior'); check(); await key('Escape'); assert.equal(document.activeElement.dataset.u, L[0], 'Esc regresa a la tarjeta de la última que viste'); await type('#q', 'rhino prime'); }

  /* ---------- lo escrito a medias no se pierde con Esc ---------- */
  { await click(card()); const x = $('#drawer [data-res]'), k = x.dataset.res; x.focus(); x.value = '777'; x.dispatchEvent(new window.Event('input', { bubbles: true })); await key('Escape'); assert.ok(!$('#drawer').classList.contains('open')); assert.equal(store.data.res[k], 777); }

  /* ---------- una caja dorada nunca sale vacía ---------- */
  for (const i of cat.items.filter((_, k) => k % 23 === 0)) { S.openSheet(i.u); const g = $('#sh-best .sh-way'); assert.ok(!g || g.textContent.trim().length > 10, `${i.n}: «Lo mejor ahora» vacío`); S.closeSheet(); }

  /* ---------- una ficha desde otra, y volver ---------- */
  const combo = cat.items.find(i => i.parts.some(p => cat.items.some(x => x.u === p.u)));
  await type('#q', combo.n); await click($$('#grid .card').find(c => c.dataset.u === combo.u)); await click('#drawer [data-open]'); assert.notEqual(text('#sh-name'), combo.n); assert.ok(text('#drawer [data-back]').includes(combo.n)); await click('#drawer [data-back]'); assert.equal(text('#sh-name'), combo.n); assert.ok(!$('#drawer [data-back]'));
  await click('#drawer-close');

  /* ---------- de todo un poco: cada tipo de objeto, cada sección ---------- */
  const kinds = new Map(); for (const i of cat.items) if (!kinds.has(`${i.c}|${i.prime ? 1 : 0}`)) kinds.set(`${i.c}|${i.prime ? 1 : 0}`, i);
  const list = [...kinds.values(), of('Voidrig'), braton, cat.items.find(i => i.c === 'companions' && !game.stats.companions[i.u]), cat.items.find(i => game.stats.weapons[i.u] && !game.stats.weapons[i.u].damage), cat.items.find(i => !i.parts.length)].filter(Boolean);
  for (const i of list) {
    S.openSheet(i.u); await wait(); assert.equal(S.sheet.u, i.u); assert.ok(text('#sh-name'));
    for (const k of tabs()) { await tab(k); assert.ok(text('#sh-panel').length > 20 || $('#sh-panel .af-skel'), `${i.n}: ${k} vacía`); }
    ids(); S.closeSheet();
  }
  if (!en && state === 'ejemplo') { // Con todo el catálogo: ningún objeto rompe su resumen ni sus números.
    for (const i of cat.items.filter((_, k) => k % 9 === 0)) { S.openSheet(i.u); $('#sh-t-stats').click(); if (/undefined|NaN|\[object/.test($('#drawer').textContent)) throw new Error('dato raro en ' + i.n); S.closeSheet(); }
  }
  back(keep); await type('#q', ''); await go('home'); check();
};
