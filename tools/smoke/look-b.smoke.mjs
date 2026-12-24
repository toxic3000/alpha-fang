// Secciones B: arsenal, ficha, metas, fundición, reliquias, mundo, avisos y Apariencia con su nueva imagen.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, wait, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), en = lang === 'en', full = state === 'ejemplo';
  const goal = s => $$('#goals .row').find(r => r.getAttribute('aria-label') === s);

  const live = async () => {
    await go('world');
    if (state !== 'sinred') {
      assert.equal($$('.w-cyc .w-art img').length, 6, 'un ciclo sin ilustración'); for (const c of $$('.w-cyc')) assert.ok(c.querySelector('.timer') && +c.querySelector('.af-bar').getAttribute('aria-valuenow') <= 100);
      assert.equal($$('.w-boss .w-steps3 li').length, 6); assert.ok($('.fis-col[data-tier] .era'));
      if (full) { assert.equal($$('.baro li').length, 2); assert.ok($('.baro li img'), 'lo de Baro va con su imagen'); assert.ok($('.baro .af-badge')); }
    }
  };
  // Tocar justo el dibujo del botón (button.click() da el botón como objetivo y no lo notaría).
  const tap = async sel => { const d = $(sel)?.querySelector('svg :is(path, polygon)'); assert.ok(d, 'sin dibujo: ' + sel); d.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true })); await wait(); };
  if (en && state !== 'sinred') return live();   // en inglés, lo demás se recorre sin conexión: es el recorrido más corto

  await go('arsenal'); await type('#q', 'rhino prime');
  const card = $$('#grid .card').find(c => c.getAttribute('aria-label').startsWith('Rhino Prime,'));
  assert.ok(card.dataset.c === 'warframes' && 'prime' in card.dataset && card.querySelector('.tag.prime') && card.querySelector('.cat[data-c="warframes"]'));
  await click(card); assert.ok($('.d-cover[data-prime] .d-name') && $$('#drawer .st-btn svg').length === 3);
  if ($('#drawer .st-btn.on')) await click('#drawer .st-btn.on');
  assert.ok(!$('#grid .c-st'), 'sin marcar no lleva estado'); assert.equal($$('#drawer .st-btn[aria-pressed="true"]').length, 0);
  await click('#drawer .st-btn[data-st="want"]');
  assert.match($('#grid .c-st').textContent.replace(/\s+/g, ' '), en ? /I need it ?\d\/\d/ : /Me falta ?\d\/\d/, 'la tarjeta no dice su estado');
  const parts = $$('#drawer .part input'), had = parts.filter(p => p.checked).length, real = parts.filter(p => !p.closest('.res')), got = real.filter(p => p.checked).length + 1;   // en Mis metas los recursos no cuentan como piezas
  await click(real.find(p => !p.checked));
  assert.equal(+$('#drawer .d-need .af-bar').getAttribute('aria-valuenow'), Math.round((had + 1) / parts.length * 100));
  await click('#drawer-close');

  await go('goals');
  assert.match(goal('Rhino Prime').querySelector('.ring').textContent, new RegExp(`${got}/${real.length}`)); assert.equal(goal('Rhino Prime').querySelectorAll('.g-part.got').length, had + 1);
  assert.ok($$('#goals .g-sum .af-stat').length >= 2 && $('#shopping .shop-row .p-pic'));

  // Fundición: el anillo avanza con el reloj, también en lo guardado antes, que no traía el inicio.
  await click(goal('Rhino Prime')); await click('#drawer [data-act="start"]'); assert.ok($('.d-fnd .ring[data-from][data-to]'));
  const u = $$('#grid .card').find(c => c.dataset.st === 'building')?.dataset.u || goal('Rhino Prime').dataset.u, s = store.get(u), len = s.end - s.start;
  store.patch(u, { start: undefined, end: Date.now() + len / 2 }); await click('#drawer-close'); await go('foundry');
  const ring = $(`#foundry .row[data-u="${window.CSS.escape(u)}"] .ring`); assert.ok(ring); assert.equal(ring.textContent.trim(), '50 %'); assert.equal(ring.getAttribute('aria-valuenow'), '50');
  store.patch(u, { st: 'want', start: undefined, end: undefined });

  // En la fundición también se ve cuántas piezas llevabas; y los Necramechs dicen que lo son.
  store.patch(u, { st: 'building', start: Date.now(), end: Date.now() + 9e6 }); await go('home'); await go('goals');
  assert.match(goal('Rhino Prime').querySelector('.g-mid').textContent, new RegExp(`${got} ${en ? 'of' : 'de'} ${real.length} `), 'se perdió cuántas piezas llevas'); store.patch(u, { st: 'want', start: undefined, end: undefined });
  await go('arsenal'); await type('#q', 'voidrig'); await click('#grid .card'); assert.deepEqual($$('#drawer .d-tags .tag').map(x => x.textContent.trim()), ['Warframes', 'Necramech']); await click('#drawer-close'); await type('#q', '');

  await go('goals'); await tap('#reward-open'); assert.ok($('#reward').open, 'el + no abre la ventana');
  await type('#reward-q', 'akstiletto prime'); const prize = $$('#reward-results .pick-reward[data-rar]'); assert.ok(prize.length && prize.every(b => b.querySelector('.af-rar svg')), 'los premios van con su rareza');
  await tap('#reward-close'); assert.ok(!$('#reward').open, 'la X de «¿Qué te salió?» no cierra');
  await go('arsenal'); await click('#collect-open'); await tap('#cu-close'); assert.ok(!$('#collect').open, 'la X de Carga rápida no cierra');

  // Builds: volver y duplicar desde el dibujo; cada mod con su imagen y su rareza.
  const builds0 = JSON.stringify(store.data.builds || []);
  await go('builds'); if ($('#build-back')) await click('#build-back'); if (!$('#builds [data-build]')) { await type('#build-q', 'rhino'); await click('#builds [data-new]'); await click('#build-back'); }
  await click('#builds [data-build]'); const n0 = store.data.builds.length;
  await tap('#build-dup'); assert.equal(store.data.builds.length, n0 + 1, 'el icono de Duplicar no hace nada');
  await click('#builds [data-slot="3"]'); const opts = $$('#builds .bm[data-mod]:not([data-state="used"])'); assert.ok(opts.length > 20);
  for (const o of opts) assert.ok(/\/img\/.+\.\w+$/.test(o.querySelector('img[loading="lazy"]')?.src) && ['common', 'uncommon', 'rare', 'legendary'].includes(o.dataset.rar) && o.querySelector('.af-rar svg') && o.querySelector('.af-pol'), 'mod sin imagen o rareza: ' + o.textContent);
  await click(opts[0]); const slot = $('#builds .bd-slot.filled[data-rar]'); assert.ok(slot?.querySelector('.bm-art img') && slot.querySelector('.af-rar svg'), 'la ranura no muestra el mod');
  await tap('#build-back'); assert.ok(!$('#build-back'), 'el icono de volver no hace nada'); store.data.builds = JSON.parse(builds0); store.save();

  // La portada no dice que un warframe es lo más fácil de todo cuando solo lo es entre los warframes.
  const kept = JSON.stringify([store.data.items, store.data.favs || [], store.data.account || null]); Object.assign(store.data, { items: {}, favs: [], account: undefined });
  await go('home'); await click('[data-htab="home"]'); assert.equal($('.h-cover').dataset.kind, 'next'); assert.equal($('.h-why').textContent.trim(), en ? 'Easiest Warframe to get' : 'El warframe más fácil de conseguir');
  { const [items, favs, acc] = JSON.parse(kept); Object.assign(store.data, { items, favs, account: acc || undefined }); store.save(); } await go('goals');

  $('#rq').value = 'rhino prime'; $('#rq').dispatchEvent(new window.Event('input', { bubbles: true })); await wait(170); await go('relics');   // pocas a la vista: dibujar 240 tarda aquí
  assert.equal($$('#relics .odds-k > span').length, 3); assert.match($('.odds-k').textContent, /76 %.*22 %.*2 %/s);
  await type('#r-refine', '3'); assert.match($('.odds-k').textContent, /50 %.*40 %.*10 %/s); await type('#r-refine', '0');
  if (!en) {   // contar, filtrar y abrir no cambian con el idioma: basta una vez
    const relic = $('#relics .relic'), name = relic.dataset.relic, n = store.relicCount(name);
    await click(relic.querySelector('[data-rc="1"]')); assert.equal(store.relicCount(name), n + 1, 'el contador ya no cuenta');
    await click($$('#relics .relic').find(r => r.dataset.relic === name).querySelector('[data-rc="-1"]')); assert.equal(store.relicCount(name), n);
    await click('#relics [data-era="Neo"] .era'); assert.ok($$('#relics .relic').every(r => r.dataset.tier === 'Neo'), 'tocar el icono también filtra');
    const rw = $('#relics .rw[data-open]'); await click(rw.querySelector('i')); assert.ok($('#drawer').classList.contains('open'), 'tocar una recompensa abre su ficha'); await click('#drawer-close');
    await click('#relics [data-era="all"]');
  }
  await type('#rq', '');

  await live();
  await click('[data-wtab="alarms"]'); const chip = $('#alarms [data-al-cycle] .w-art'), was = $$('#alarms [data-al-cycle].active').length;
  await click(chip); assert.notEqual($$('#alarms [data-al-cycle].active').length, was); await click('#alarms [data-al-cycle] .w-art'); await click('[data-wtab="now"]');

  await go('settings');
  for (const id of ['lang', 'c-zoom', 'c-contrast', 'w-tray', 'w-auto', 'test-notify', 'eelog-on', 'ocr-on', 'review', 'export', 'import', 'backups']) assert.ok($(`#view-settings .set #${id}`), 'falta en Apariencia: ' + id);
  await click('#finder-open'); await type('#fd-q', en ? 'track' : 'actualizar'); for (const i of $$('#fd-list .fd-row > i')) assert.ok(i.querySelector('svg')); document.querySelector('#finder').close();
  await go('arsenal'); await type('#q', ''); await wait();
};
