// Reliquias → Planeador: qué quiero, la mejor con su porqué, la lista y su detalle, trazas, precios con su botón de detener, y sin internet.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), { rui, relicByName, neededParts } = await import('../../app/js/relics.js'), { cleanPrefs, fillPrefs, oneIn } = await import('../../app/js/relic-plan.js');
  const { world } = await import('../../app/js/world.js'), { lastQuote } = await import('../../app/js/market.js');
  const en = lang === 'en', keep = JSON.stringify([store.data.relics, store.data.relicRef, store.data.settings, store.data.prices]), text = s => $(s)?.textContent.replace(/\s+/g, ' ').trim() || '';
  const by = k => click(`[data-rp="by"][data-v="${k}"]`), first = () => $('.rp-row').dataset.relic, num = s => Number(/-?[\d.]+/.exec(s)?.[0]), saved = () => store.setting('relicPlan') || {};
  const ids = () => assert.equal($$('.view.active [id]').length, new Set($$('.view.active [id]').map(e => e.id)).size, 'ids repetidos');
  const { relicPlan: _, ...clean } = store.data.settings; store.data.settings = clean;   // el recorrido general ya tocó sus botones
  await go('relics'); rui.q = ''; $('#rq').value = '';

  // Lo guardado se limpia, venga como venga.
  assert.deepEqual(Object.values(cleanPrefs({ by: '<img>', squad: 9, refine: '3', era: '"><b>', traces: -4, need: 'x', live: 7 })).filter(v => v !== null), []);
  assert.deepEqual(cleanPrefs([]), cleanPrefs(null)); assert.equal(cleanPrefs({ traces: '1,250' }).traces, 1250); assert.equal(cleanPrefs({ traces: 9e8 }).traces, 5000);
  assert.deepEqual([fillPrefs({}, { goals: true }).by, fillPrefs({}).by, fillPrefs({}).vault, fillPrefs({}, { relics: true }).mine, fillPrefs({ mine: false }, { relics: true }).vault], ['missing', 'plat', 'out', true, 'out']);
  assert.deepEqual([0, .02, .11, .25, .5, 1].map(oneIn), ['', '1 de cada 50', '1 de cada 9', '1 de cada 4', '5 de cada 10', 'casi siempre']);

  // Las pestañas: con clic y con flechas. «Mis reliquias» sigue igual que antes.
  assert.ok($('#relics .pick') && $('#relics .odds') && $('#r-refine') && $('#relics .relic'), 'se perdió algo de Mis reliquias');
  $('#rl-t-mine').focus(); await key('ArrowRight'); assert.equal($('#rl-t-plan').getAttribute('aria-selected'), 'true'); assert.equal(document.activeElement.id, 'rl-t-plan'); assert.ok($('.rp') && !$('#relics .pick'));
  await until(() => $('#rp-pr').textContent.length > 60 && $$('#rp-list > *').length > 1); ids();

  // Sin elegir nada ya propone algo con sentido.
  const need = neededParts(), has = Object.keys(store.data.relics || {}).length > 0;
  assert.equal($('[data-rp="by"][aria-pressed="true"]').dataset.v, need.size ? 'missing' : 'plat'); assert.equal($('[data-rs="mine"]').checked, has);
  if (need.size && has) {
    assert.ok($('.rp-best h2').textContent.includes(first()), 'la de arriba es la primera de la lista'); assert.match(text('.rp-big'), /%/); assert.ok($$('.rp-why li').length >= 3);
    assert.match(text('.rp-why'), en ? /You get it .+ times|almost every/ : /Te lo llevas .+ veces|casi siempre/); assert.equal($('.rp-best .af-badge.gold') !== null, true);
    assert.ok($$('.rp-row').every(r => store.relicCount(r.dataset.relic) > 0));
  }

  // Todas: 25 y luego más. Cada fila con su imagen, su era y sus cuatro datos.
  await type('[data-rs="mine"]', false); await type('[data-rs="vault"]', 'all'); await by('ducats'); assert.equal($$('.rp-row').length, 25); assert.ok($$('.rp-row').every(r => r.querySelector('.r-pic img') && r.querySelectorAll('.rp-c').length === 4 && r.querySelector('.r-pic .era')));
  await click('[data-rp="page"]'); assert.equal($$('.rp-row').length, 50); assert.equal(document.activeElement, $$('.rp-row')[25].querySelector('.rp-x'), 'el foco va a la primera nueva');
  await click('[data-rp="era"][data-v="Neo"]'); assert.ok($$('.rp-row').every(r => r.dataset.tier === 'Neo')); assert.equal(saved().era, 'Neo'); await click('[data-rp="era"][data-v="all"]');
  await type('[data-rs="vault"]', 'out'); assert.ok($$('.rp-row').every(r => !relicByName(r.dataset.relic).v)); await type('[data-rs="vault"]', 'in'); assert.ok($$('.rp-row').every(r => relicByName(r.dataset.relic).v)); await type('[data-rs="vault"]', 'all');
  await type('[data-rs="live"]', 'storm'); if (world.data) assert.ok($$('.rp-row').length && $$('.rp-row').every(r => r.dataset.tier !== 'Requiem')); else assert.ok($('#rp-list .empty') && $('[data-rp="reset"]')); await type('[data-rs="live"]', '');
  $('#rq').value = 'zzzz'; $('#rq').dispatchEvent(new window.Event('input', { bubbles: true })); await wait(180); assert.ok($('#rp-list .empty')); await click('#rp-list [data-rp="mine"]'); assert.ok(!$('.rp') && $('#relics .toolbar')); $('#rq').value = ''; $('#rq').dispatchEvent(new window.Event('input', { bubbles: true })); await wait(180); await click('#rl-t-plan');

  // El detalle: seis premios con probabilidad, precio y ducados; los cuatro niveles; dónde sale.
  await by('missing'); if (!need.size) { assert.ok($('.rp-none [data-rp="by"]')); await by('ducats'); }
  const who = first(), row = () => $$('.rp-row').find(r => r.dataset.relic === who), rows = k => [...row().querySelectorAll('.rp-t')[k].querySelectorAll('tbody tr')];
  await click(row().querySelector('.rp-line .rp-id')); assert.equal(row().querySelector('.rp-x').getAttribute('aria-expanded'), 'true', 'tocar el renglón también lo abre'); ids();
  assert.equal(rows(0).length, relicByName(who).r.length); assert.equal(rows(1).length, 4); assert.deepEqual(rows(1).map(r => r.children[1].textContent), ['0', '25', '50', '100']);
  if (need.size) { assert.ok(row().querySelector('.rp-need li')); assert.ok(rows(0).some(r => r.querySelector('.af-badge.energy')), 'dice cuál te falta'); }
  const cols = rows(0)[0].children.length; await click('[data-rp="squad"][data-v="4"]'); assert.equal(rows(0)[0].children.length, cols + 1, 'en escuadrón, qué sale y qué te llevas'); assert.equal(saved().squad, 4);
  const n = store.relicCount(who); row().querySelector('[data-rc="1"]').focus(); await click(row().querySelector('[data-rc="1"]')); assert.equal(store.relicCount(who), n + 1); assert.equal(document.activeElement.dataset.k, 'a:' + who, 'el foco se queda en el botón'); await click(row().querySelector('[data-rc="-1"]')); assert.equal(store.relicCount(who), n);
  const link = row().querySelector('[data-open]'); if (link) { await click(link); assert.ok($('#drawer').classList.contains('open')); await click('#drawer-close'); }
  await click(row().querySelector('[data-rp="open"]')); assert.ok(row().querySelector('.rp-d').hidden); await click('[data-rp="squad"][data-v="1"]');

  // Cada criterio, nivel y opción se dibuja entero y se recuerda.
  for (const k of ['plat', 'ducats', 'missing', 'mix']) { await by(k); for (const r of ['thrifty', '0', '3', 'best']) await type('[data-rs="refine"]', r); assert.equal(saved().by, k); }
  await type('[data-rs="rate"]', '15'); assert.equal(store.setting('ducatRate'), 15); await type('[data-rs="rate"]', 'abc'); assert.equal($('[data-rs="rate"]').value, '15', 'lo que no es un número no se guarda'); await type('[data-rs="need"]', '30'); assert.equal(saved().need, 30);
  await click('[data-rp="more"]'); assert.ok(!$('#rp-more').hidden); await type('[data-rs="price"]', 'buy'); await type('[data-rs="who"]', 'me'); await type('[data-rs="first"]', true); assert.deepEqual([saved().price, saved().who, saved().first], ['buy', 'me', true]);
  await by('missing'); assert.ok($('[data-rs="first"]').disabled); await type('[data-rs="price"]', 'sell'); await type('[data-rs="who"]', 'all'); await click('[data-rp="more"]');

  // Trazas: solo cuentan tus intactas; una ya refinada no se vuelve a refinar.
  const mine = JSON.stringify([store.data.relics, store.data.relicRef]), some = need.size ? $$('.rp-row').find(r => /Sí, a|Yes, to/.test(r.textContent)).dataset.relic : 'Axi A1';
  if (!has) assert.ok(!$('.rp-sp'));
  store.setRelic(some, 3); await type('[data-rs="traces"]', '3000'); await wait(220); assert.equal(saved().traces, 3000); assert.equal(document.activeElement.dataset.rs, 'traces', 'escribir no quita el foco');
  if (need.size) {
    const line = () => $$('.rp-sp li').find(l => l.textContent.includes(some)); assert.ok(line(), 'propone subir la que trae lo que te falta'); assert.match(line().textContent, /3 ×/);
    store.setRelicRef(some, 3, 2); store.setRelicRef(some, 0, 1); await go('home'); await go('relics'); assert.match(line().textContent, /1 ×/, 'las que ya refinaste no cuentan');
  }
  assert.ok(!/no guarda el refinamiento|does not store refinement/.test($('.rp').textContent), 'el inventario ya guarda el refinamiento');
  [store.data.relics, store.data.relicRef] = JSON.parse(mine); store.save();

  // Precios: se piden solo con el botón, con avance; se detiene; lo llegado queda guardado y tu historial de precios no se toca.
  await by('plat');
  // Con el historial lleno (300 objetos), actualizar el planeador no saca ninguno.
  const full = { ...store.data.prices }; for (const x of [...(store.data.watch || []), ...(store.data.spare || [])]) full[x.slug] ??= [[2000, 5, 4]];   // lo que sigues o vendes sí entra al historial
  for (let k = 0; Object.keys(full).length < 300; k++) full['viejo_' + k] = [[1000 + k, 5, 4]]; store.data.prices = full; store.save(); const before = JSON.stringify(full);
  if (state === 'sinred') {
    await until(() => $('#rp-pr [data-rp="update"]') && !$('#rp-pr [data-rp="update"]').disabled); assert.match(text('.rp-none h2'), en ? /Prices are missing/ : /Faltan precios/);
    await click('#rp-pr [data-rp="update"]'); await until(() => $('#rp-pr .rp-say') && !$('#rp-run')); assert.match(text('#rp-pr'), en ? /could not be reached/ : /No se pudo consultar/);
  } else {
    await type('[data-rs="mine"]', false); await type('[data-rs="vault"]', 'all');   // toda la lista: otros recorridos ya consultaron algunas
    $('#rp-pr [data-rp="update"]').focus(); $('#rp-pr [data-rp="update"]').click(); await until(() => $('#rp-run .af-bar') && /[1-9] (de|of) \d/.test(text('#rp-run')), 9000);
    assert.equal(document.activeElement.dataset.rp, 'stop', 'el foco pasa a Detener'); await click('[data-rp="stop"]'); await until(() => !$('#rp-run'), 9000); assert.match(text('#rp-pr'), en ? /You stopped it: \d+ updated/ : /Lo detuviste: se actualizaron \d+/);
    await click('#rp-pr [data-rp="update"]'); await until(() => !$('#rp-run'), 30000); assert.match(text('#rp-pr'), en ? /Prices updated: \d/ : /Precios actualizados: \d/);
    assert.ok($('.rp-best'), 'con precios ya dice cuál'); assert.ok(num(text('.rp-big b')) > 0); assert.ok($('.rp-best .rp-big .af-badge'), 'el platino va como estimación');
    await click('.rp-best [data-rp="see"]'); assert.ok(/33 pl/.test($('.rp-row.first .rp-t').textContent), 'el precio visto sale en su detalle'); assert.ok(lastQuote('rhino_prime_blueprint')?.t);
    const old = JSON.parse(before), now = store.data.prices || {}, mark = [...(store.data.watch || []), ...(store.data.spare || [])].map(x => x.slug);
    for (const [k, l] of Object.entries(old)) assert.deepEqual(now[k]?.slice(0, l.length), l, 'se perdió historial de ' + k); assert.deepEqual(Object.keys(now).filter(k => !(k in old) && !mark.includes(k)), [], 'el historial no se llena con lo que no sigues');
  }

  // Al sumar la primera reliquia la lista no se vacía: «Solo las que tengo» se decide al entrar.
  { const old = JSON.stringify([store.data.relics, store.data.relicRef, store.data.settings.relicPlan]), enter = async () => { store.save(); await go('home'); await go('relics'); await until(() => $('.rp-row')); };
    const fresh = (relics, relicRef) => { Object.assign(store.data, { relics, relicRef }); const { relicPlan: _p, ...rest } = store.data.settings; store.data.settings = rest; return enter(); };
    await fresh({}, {}); await by('ducats'); const n0 = $$('.rp-row').length, r0 = $('.rp-row'), w0 = r0.dataset.relic; assert.equal($('[data-rs="mine"]').checked, false); assert.ok(n0 > 1);
    await click(r0.querySelector('.rp-line .rp-id')); await click($$('.rp-row')[0].querySelector('[data-rc="1"]')); assert.equal(store.relicCount(w0), 1); assert.equal($$('.rp-row').length, n0, 'la lista se vació al sumar una');
    await click($$('.rp-row')[0].querySelector('[data-rc="-1"]')); assert.equal(store.relicCount(w0), 0); assert.equal($$('.rp-row').length, n0, 'al quitar la única, tampoco');

    // Una que ya tienes Radiante: ni «cuesta 100 trazas» ni «súbela»; con intactas y radiantes, primero las radiantes.
    const R = 'Lith A1', rowOf = n => $$('.rp-row').find(r => r.dataset.relic === n), open = async n => { const r = rowOf(n); if (r.querySelector('.rp-d').hidden) await click(r.querySelector('.rp-line .rp-id')); return rowOf(n); };
    await fresh({ [R]: 2 }, { [R]: [0, 0, 2] }); assert.equal($('[data-rs="mine"]').checked, true, 'al volver a entrar sí se decide de nuevo'); await by('plat'); assert.match((await open(R)).textContent, en ? /Radiant/ : /Radiante/); assert.ok(!/100 (trazas|traces)/.test(rowOf(R).querySelector('.rp-line').textContent), 'no cuesta refinar lo ya refinado'); check();
    await fresh({ [R]: 3 }, { [R]: [0, 0, 2] }); await by('missing'); await by('plat'); await open(R); check();

    // Varzia: si hoy la vende, se dice; lo demás de la bóveda, no.
    if (world.data) { await fresh({}, {}); await by('ducats'); await type('[data-rs="vault"]', 'in'); const put = async n => { $('#rq').value = n; $('#rq').dispatchEvent(new window.Event('input', { bubbles: true })); await wait(180); return n && open(n); };
      const yes = (await put('Lith S20')).textContent; assert.match(yes, en ? /Varzia sells it for Aya until/ : /Varzia la vende por Aya hasta/); check(); const no = (await put('Lith A1')).textContent; assert.match(no, en ? /Varzia does not have it now/ : /Varzia no la trae ahora/); check(); await put(''); }

    // Un número que no se entiende: lo dice y no borra lo que había.
    await by('mix'); await type('[data-rs="need"]', '25'); await type('[data-rs="need"]', 'muchos'); assert.equal(saved().need, 25); assert.match(text('#rp-ctl [role="alert"]'), /muchos/); check();
    const [a, b, c] = JSON.parse(old); store.data.relics = a; store.data.relicRef = b; store.data.settings = { ...store.data.settings, relicPlan: c || {} }; await enter(); }

  // Al volver a la otra pestaña, todo como estaba.
  await click('#rl-t-mine'); assert.ok($('#relics .relic') && !$('.rp')); ids();
  [store.data.relics, store.data.relicRef, store.data.settings, store.data.prices] = JSON.parse(keep, (k, v) => v ?? undefined); store.save();
};
