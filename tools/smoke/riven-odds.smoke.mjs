// Pestaña «Probabilidades»: respuesta, tus estadísticas, qué busco, Kuva, traba, uniones, supuestos, lo que se recuerda y el resumen en Comparar.
const T = (id, o = {}) => ({ id, at: 9, weapon: 'torid', pos: [{ k: 'critical_chance', v: 169.9 }, { k: 'toxin_damage', v: 95.5 }, { k: 'base_damage_/_melee_damage', v: 192.6 }], neg: { k: 'magazine_capacity', v: 48.2 }, rank: 8, pol: 'madurai', name: 'Visi-critatox', rerolls: 7, ...o }), X = '"><img src=x>';
const PAIR = { pos: [{ k: 'critical_chance', v: 135.9 }, { k: 'multishot', v: 81 }, { k: 'base_damage_/_melee_damage', v: 154 }] };

export const offline = true;
export default async ({ window, document, lang, go, click, type, key, wait, until, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), en = lang === 'en', keepR = JSON.stringify(store.data.rivens ?? null), text = s => $(s)?.textContent.replace(/\s+/g, ' ').trim() || '';
  const done = () => until(() => $('#ro')?.getAttribute('aria-busy') === 'false', 20000), tab = async k => { await click(`#ri-t-${k}`); if (k === 'odds' && $('#ro')) await done(); }, row = id => store.data.rivens.find(r => r.id === id), pick = async n => { await type('#ri-q', n); await key('Enter', {}, $('#ri-q')); if ($('#ro')) await done(); };
  const unique = () => assert.equal($$('.view.active [id]').length, new Set($$('.view.active [id]').map(e => e.id)).size, 'ids repetidos'), pcts = s => [...text(s).matchAll(/([\d.]+)\s%/g)].map(m => +m[1]);
  store.data.rivens = [T('o1'), T('o2', { name: X, ...PAIR, neg: null, rerolls: undefined }), T('o3', { weapon: 'catchmoon', name: 'Kitgun', neg: null, pos: [{ k: 'multishot', v: 140 }, { k: 'toxin_damage', v: 105 }] })]; delete store.data.rivens[1].rerolls; store.save();

  // Todo panel con porcentajes dice que es una estimación, sin abrir nada.
  const labeled = () => { for (const p of $$('#ro section')) if (!p.hidden && !p.querySelector(':scope > details') && /\d\s?%/.test(p.textContent)) assert.match(p.textContent, en ? /Estimate/ : /Estimación/, p.querySelector('h2')?.textContent); assert.match(text('#ro-top'), en ? /Estimate/ : /Estimación/); };

  /* desde su carta */
  await go('rivens'); await until(() => $('#ri-t-mine') && !$('#ri-b .af-skel')); await tab('mine'); assert.equal($$('.ri-card [data-ri="odds"]').length, 3); assert.deepEqual($$('.ri [role="tab"]').map(b => b.dataset.tab), ['mine', 'check', 'odds', 'compare', 'weapon', 'market', 'watch']);
  await click('[data-ri="odds"][data-id="o1"]'); await done(); assert.equal($('#ri-t-odds').getAttribute('aria-selected'), 'true'); unique();

  /* 1) la respuesta: tres partes que suman 100, con palabra y signo; recomendación con razón, costo y etiqueta */
  const P = $$('#ro-h .ro-p'); assert.equal(P.length, 3); assert.ok(P.every(e => e.querySelector('.ic') && /[a-z]{4}/.test(e.textContent))); assert.ok(Math.abs(pcts('#ro-h').reduce((a, b) => a + b, 0) - 100) < 1.5, text('#ro-h')); assert.match(text('#ro-h'), en ? /^Cycle once, no lock: .*better.*similar.*worse$/ : /^Ciclar una vez, sin traba: .*mejor.*parecido.*peor$/);
  assert.equal($$('.ro-bar3 i').length, 3); assert.equal($('.ro-bar3').getAttribute('aria-hidden'), 'true'); assert.match(text('.ro-adv'), en ? /cycle with Damage locked/ : /ciclar trabando Daño/); assert.ok($$('#ro-top .ri-why li').length >= 4); assert.match(text('#ro-top'), en ? /Estimate/ : /Estimación/); assert.match(text('#ro-top .ri-facts2'), /2,750.*5,500/);
  await until(() => text('#ri-live').length > 20); assert.match(text('#ri-live'), en ? /better/ : /mejor/);

  labeled(); assert.match(text('#ro-top .ri-why'), en ? /what 10 cycles without a lock cost.*With Damage locked, the chance per cycle/ : /Con lo que cuestan 10 ciclos sin traba.*Trabando Daño, la probabilidad en cada ciclo/);

  /* 2) las que tiene y las que conviene ganar */
  assert.equal($$('#ro-stats tbody tr').length, 4); for (const tr of $$('#ro-stats tbody tr')) { const n = [...tr.querySelectorAll('td')].map(td => parseFloat(td.textContent.match(/[\d.]+/)[0])); assert.ok(Math.abs(n.reduce((a, b) => a + b, 0) - 100) < 1.5, tr.textContent); assert.equal(tr.querySelectorAll('td.on').length, 1); }
  assert.ok($$('.ro-gain li').length >= 3); assert.match(text('.ro-gain'), /%/);

  assert.equal($$('[data-d="all"] tbody tr').length, new Set($$('[data-d="all"] tbody th').map(e => e.textContent)).size); assert.ok($$('[data-d="all"] tbody tr').length > 20 && !$('[data-d="all"]').open, 'todas, plegadas');

  /* 3) qué busco: viene sugerido; al cambiar se recalcula sin perder el foco y se guarda con ese Riven */
  assert.ok($$('#ro-wish select').length === 5 && [0, 1, 2].every(i => $(`[data-o="want:${i}"]`).value), 'ya trae las sugeridas'); assert.equal(row('o1').odds, undefined, 'mirar no guarda nada');
  const was = text('#ro-wish-o'); $('[data-o="need"]').focus(); await type('[data-o="need"]', '1'); await done(); assert.notEqual(text('#ro-wish-o'), was); assert.equal(document.activeElement.dataset.o, 'need', 'conserva el foco'); assert.deepEqual(row('o1').odds, { need: 1 });
  assert.ok($$('#ro-wish-o .ri-fact').length === 3 && (en ? /On average/ : /En promedio/).test(text('#ro-wish-o')) && /Kuva/.test(text('#ro-wish-o'))); await type('[data-o="neg"]', 'none'); await done(); const none = pcts('#ro-wish-o')[0]; await type('[data-o="neg"]', 'any'); await done(); assert.ok(pcts('#ro-wish-o')[0] > none, 'aceptar malas sube la probabilidad');
  await type('[data-o="neg"]', 'pick'); await done(); const boxes = $$('[data-o="ok"]'); assert.ok(boxes.length > 8 && boxes.some(b => b.checked)); const k = boxes.find(b => !b.checked).value; await type(`[data-o="ok"][value="${k}"]`, true); await done(); assert.ok(row('o1').odds.ok.includes(k)); assert.equal(document.activeElement.value, k);
  await type('[data-o="want:1"]', ''); await done(); assert.equal(row('o1').odds.want.length, 2); await type('[data-o="want:0"]', ''); await done(); await type('[data-o="want:0"]', ''); await done(); assert.equal(JSON.stringify(row('o1').odds.want), '[]'); assert.ok(text('#ro-wish-o').length > 10 && !$('#ro-wish-o .ri-fact'), 'sin nada elegido lo dice'); assert.ok($('[data-g="wish"]').disabled);
  await click('[data-ri="rosug"]'); await done(); assert.equal(row('o1').odds, undefined); assert.ok($('[data-o="want:2"]').value);
  // Kuva: mientras escribes se calcula, el campo no se toca, y lo que no se entiende se dice
  const kuva = $('[data-o="kuva"]'), put = async v => { kuva.focus(); kuva.value = v; kuva.dispatchEvent(new window.Event('input', { bubbles: true })); await wait(200); await done(); };
  await put('50000'); assert.equal($('[data-o="kuva"]'), kuva, 'el campo sigue siendo el mismo'); assert.equal(document.activeElement, kuva); assert.equal($$('.ro-bud li').length, 2); const few = pcts('.ro-bud')[0]; await put('200000'); assert.ok(pcts('.ro-bud')[0] > few); assert.equal(row('o1').odds, undefined);
  await put('mucha'); assert.ok($('#ro-kuva-o .ri-err')); assert.equal(kuva.getAttribute('aria-invalid'), 'true'); await put('80 mil'); await type(kuva, '80 mil'); await done(); assert.equal(row('o1').odds.kuva, 80000); assert.equal($('[data-o="kuva"]').value, '80000');

  // cero también es un número; si no alcanza para un ciclo, lo dicen los dos lados
  for (const v of ['0', '500']) { await type('[data-o="kuva"]', v); await done(); assert.equal(row('o1').odds.kuva, +v); assert.ok(!$('#ro-kuva-o .ri-err')); assert.match(text('#ro-kuva-o'), en ? /Not enough for one cycle.*2,750/ : /No alcanza para un ciclo.*2,750/); assert.match(text('.ro-adv'), en ? /can’t afford/ : /no te alcanza/); }
  // con mucha Kuva no se promete nada; y el resultado que cambia se dice en voz alta
  await until(() => /2,750/.test(text('#ri-live'))); await type('[data-o="kuva"]', '2000000'); await done(); assert.ok(!/(^|[^.\d])100\s%/.test(text('#ro-kuva-o') + text('#ro-top .ri-why')), text('#ro-kuva-o')); await until(() => /99\.9/.test(text('#ri-live')));
  await type('[data-o="need"]', '3'); await done(); await until(() => (en ? /^Per cycle:/ : /^En cada ciclo:/).test(text('#ri-live'))); await click('[data-ri="rosug"]'); await done(); await type('[data-o="kuva"]', '80000'); await done(); assert.deepEqual(row('o1').odds, { kuva: 80000 });
  // una meta que tu Riven ya cumple no manda a gastar
  await type('[data-o="want:0"]', 'critical_chance'); await done(); while ($('[data-o="want:1"]').value) { await type('[data-o="want:1"]', ''); await done(); } await type('[data-o="neg"]', 'any'); await done(); await click('[data-g="wish"]'); await done();
  assert.ok($('#ro-wish-o .ro-met') && !$('#ro-wish-o .ri-fact')); assert.ok(!$('#ro-lock table') && !$('#ro-lock tr.best')); assert.match(text('#ro-kuva-o'), en ? /already meets/ : /ya cumple/); await click('[data-ri="rosug"]'); await done(); await click('[data-g="better"]'); await done();
  // buscas algo que no trae: se dice que se trabe en cuanto salga, y qué se pierde
  for (const [i, k] of ['multishot', 'cold_damage', 'heat_damage'].entries()) { await type(`[data-o="want:${i}"]`, k); await done(); } await type('[data-o="neg"]', 'any'); await done(); await click('[data-g="wish"]'); await done();
  assert.match(text('#ro-lock tr.best'), en ? /Lock once it rolls/ : /Trabar en cuanto salga/); assert.match(text('#ro-lock'), en ? /you lose the one you have today/ : /pierdes el que tienes hoy/); assert.match(text('.ro-later'), /Kuva/); assert.equal($$('.ro-bud li').length, 2); await click('[data-ri="rosug"]'); await done(); await click('[data-g="better"]'); await done();

  /* 4) trabar: un renglón por rasgo, uno resaltado, y cambia con la meta */
  assert.equal($$('#ro-lock tbody tr').length, 5); assert.equal($$('#ro-lock tr.best').length, 1); assert.ok($('#ro-lock tr.best .af-badge')); const lock = text('#ro-lock table'); $('[data-g="wish"]').focus(); await click('[data-g="wish"]'); await done(); assert.equal(document.activeElement.dataset.g, 'wish'); assert.equal($('[data-g="wish"]').getAttribute('aria-pressed'), 'true'); assert.notEqual(text('#ro-lock table'), lock); await click('[data-g="better"]'); await done();
  /* 5) uniones */
  assert.ok($('#ro-spl .ri-hint')); await type('[data-o="fuse"]', $('[data-o="fuse"]').options[1].value); await done(); assert.ok($$('.ro-spl > li').length >= 1); assert.match(text('.ro-spl'), /%/);
  /* gráfica, también en texto */
  assert.equal($$('.ro-dist li').length, 10); assert.equal($$('.ro-dist li.cur').length, 1); assert.ok(Math.abs($$('.ro-dist .ro-n b').reduce((n, e) => n + (parseFloat(e.textContent.match(/[\d.]+/)[0])), 0) - 100) < 2); assert.match(text('.ro-sum'), /46/); await type('[data-o="metric"]', 'damage'); await done(); assert.match(text('.ro-from'), /%/); assert.equal(row('o1').odds.metric, 'damage'); await type('[data-o="metric"]', 'score'); await done();
  /* 6) cómo se calcula: plegado, con fuentes, y se pueden cambiar las formas */
  const how = $('[data-d="how"]'); assert.ok(!how.open); how.open = true; how.dispatchEvent(new window.Event('toggle')); await wait(); assert.ok($$('.ro-rules li').length >= 8 && $$('.ro-rules .af-badge').length === $$('.ro-rules li').length);
  const top = text('#ro-h'); await type('[data-o="shape:3+1"]', '100'); await done(); assert.equal(row('o1').odds.shapes['3+1'], 100); assert.notEqual(text('#ro-h'), top); assert.ok($('[data-ri="roeven"]') && /175/.test(text('#ro-sh-o'))); await type('[data-o="shape:3+0"]', 'x'); await done(); assert.ok($('#ro-sh-o .ri-err')); assert.equal(row('o1').odds.shapes['3+0'], 25);
  assert.ok($('[data-d="how"]').open, 'sigue abierto al recalcular'); await click('[data-ri="roeven"]'); await done(); assert.equal(text('#ro-h'), top); assert.equal(row('o1').odds.shapes, undefined); assert.equal(document.activeElement.dataset.o, 'shape:2+0');
  // al pasar de una forma a otra, el siguiente campo sigue ahí; lo que no sirve se marca; «%» se acepta
  const s0 = $('[data-o="shape:2+0"]'), s1 = $('[data-o="shape:2+1"]'), write = async (x, v) => { x.focus(); x.value = v; x.dispatchEvent(new window.Event('input', { bubbles: true })); await wait(200); await done(); };
  await write(s0, '40%'); s0.addEventListener('blur', () => s0.dispatchEvent(new window.Event('change', { bubbles: true })), { once: true }); s1.focus(); await done(); assert.ok(s1.isConnected && document.activeElement === s1, 'el foco no se pierde'); assert.equal(row('o1').odds.shapes['2+0'], 40); assert.equal(s0.value, '40');
  await write(s1, '150'); assert.equal(s1.getAttribute('aria-invalid'), 'true'); assert.equal(s0.getAttribute('aria-invalid'), 'false'); await write(s1, '25'); assert.equal(s1.getAttribute('aria-invalid'), 'false'); await click('[data-ri="roeven"]'); await done(); assert.equal(s0.value, '25');
  /* los ciclos que lleva: cambian el costo y se guardan */
  await type('[data-f="a:rerolls"]', '20'); await done(); assert.match(text('#ro-top .ri-facts2'), /3,500.*7,000/); assert.equal(row('o1').rerolls, 20);
  document.activeElement.blur(); await key('z', { ctrlKey: true }, document.body); await done(); assert.deepEqual([row('o1').rerolls, $('[data-f="a:rerolls"]').value], [7, '7'], 'al deshacer, el campo también vuelve'); assert.match(text('#ro-top .ri-facts2'), /2,750.*5,500/); await type('[data-f="a:rerolls"]', '20'); await done(); assert.equal(row('o1').rerolls, 20);
  const re = () => $('[data-f="a:rerolls"]'); await type('[data-f="a:rerolls"]', '1.5'); await done(); assert.equal(row('o1').rerolls, 20, 'lo que no se entiende no borra lo guardado'); assert.equal(re().getAttribute('aria-invalid'), 'true'); assert.ok($('#ro-re-o .ri-err')); assert.match(text('#ro-top .ri-facts2'), /3,500/);
  await type('[data-f="a:rerolls"]', '3'); await done(); assert.equal(row('o1').rerolls, 3); assert.equal(re().getAttribute('aria-invalid'), 'false'); document.activeElement.blur(); await key('z', { ctrlKey: true }, document.body); await done(); assert.equal(row('o1').rerolls, 20); assert.equal(re().value, '20', 'al deshacer, el campo también vuelve'); assert.match(text('#ro-top .ri-facts2'), /3,500.*7,000/);
  // lo escrito en Analizar sin guardar se dice, y se puede guardar aquí
  assert.ok(!$('.ro-dirty')); await click('[data-ri="tocheck"]'); const v0 = $('[data-f="a:v0"]').value; await type('[data-f="a:v0"]', '175'); await click('[data-ri="toodds"]'); await done(); assert.ok($('.ro-dirty [data-ri="save"]')); assert.equal(row('o1').pos[0].v, 169.9); await click('.ro-dirty [data-ri="save"]'); await done(); assert.ok(!$('.ro-dirty')); assert.equal(row('o1').pos[0].v, 175); assert.equal(document.activeElement.dataset.k, 'ro-edit'); await click('[data-ri="tocheck"]'); await type('[data-f="a:v0"]', v0); await click('[data-ri="save"]'); await click('[data-ri="toodds"]'); await done(); assert.ok(!$('.ro-dirty'));

  /* lo elegido vuelve con su Riven, no se mezcla con otro, y va en el respaldo */
  const kept = JSON.stringify(row('o1').odds); await type('#ri-mine', 'o2'); await done(); assert.equal($('[data-o="kuva"]').value, ''); assert.ok(!$('#rivens img[src="x"]'), 'un nombre raro no se vuelve HTML'); assert.match(text('#ro-top'), en ? /as if this were the first/ : /como si fuera el primero/);
  assert.ok($$('.ro-spl > li').length >= 2, 'este sí permite uniones'); await type('#ri-mine', 'o1'); await done(); assert.equal($('[data-o="kuva"]').value, '80000');
  const copy = store.export(); assert.equal(JSON.stringify(JSON.parse(copy).rivens.find(r => r.id === 'o1').odds), kept); store.import(copy); assert.equal(JSON.stringify(row('o1').odds), kept);
  await tab('check'); await click('[data-ri="save"]'); assert.equal(JSON.stringify(row('o1').odds), kept, 'guardar el Riven no borra lo elegido'); await click('[data-ri="toodds"]'); await done();
  document.activeElement.blur(); await type('[data-o="need"]', '3'); await done(); assert.equal(row('o1').odds.need, 3); document.activeElement.blur(); await key('z', { ctrlKey: true }, document.body); await done(); assert.notEqual(row('o1').odds.need, 3, 'se puede deshacer');
  // un respaldo con basura no rompe nada
  store.data.rivens = store.data.rivens.map(r => (r.id === 'o1' ? { ...r, odds: { want: [X, 5, 'constructor'], need: 9, neg: X, ok: 'x', kuva: -4, shapes: { '2+0': X }, metric: 1, fuse: X, goal: [] } } : r)); await go('home'); await go('rivens'); await done(); assert.equal($$('#ro-h .ro-p').length, 3); assert.ok(!$('#rivens img[src="x"]'));

  /* sin datos: un arma sin daño, sin Riven y con uno a medias. Siempre dice qué falta */
  await type('#ri-mine', 'o3'); await done(); assert.ok(!$('.ro-bar3')); assert.match(text('#ro-top'), en ? /damage data/ : /datos de daño/); assert.ok(!$('[data-o="want:0"]').value && !/%/.test(text('#ro-wish-o')), 'sin datos no se sugiere lo que ya tiene'); labeled(); await type('[data-o="want:0"]', 'critical_chance'); await done(); assert.match(text('#ro-wish-o'), /%/); await type('[data-o="want:0"]', ''); await done();
  await tab('check'); await click('[data-ri="new"]'); await tab('odds'); assert.ok(!$('.ro-bar3')); await pick('nikana'); assert.match(text('#ro-h'), en ? /Riven is needed/ : /Falta tu Riven/); assert.ok($('#ro-stats').hidden && $$('.ro-gain li').length === 5 && $('#ro-dist .ro-dist') && /%/.test(text('#ro-wish-o'))); unique(); labeled(); assert.equal($$('#ro-wish-o .ri-fact').length, 3, 'el promedio se ve sin tener el Riven'); assert.ok($('#ro-wish-o .ro-later'), 'y cuánto baja trabando en cuanto salga');
  await type('[data-o="need"]', '1'); await done(); await click('[data-ri="tocheck"]'); await type('[data-f="a:k0"]', 'critical_chance'); await type('[data-f="a:v0"]', '200'); await tab('odds'); assert.match(text('#ro-top'), en ? /completed or fixed/ : /completar o corregir/); assert.equal($('[data-o="need"]').value, '1', 'sin guardar también se recuerda');

  /* Comparar: el resumen compacto, con el que te conviene */
  await tab('mine'); await click('[data-ri="cmp"][data-id="o1"]'); const room = () => $('[data-room="riven-odds"]'); await until(() => !room().hidden, 20000); assert.equal(room().querySelectorAll('.ro-p').length, 3); assert.match(room().textContent, en ? /previous one/ : /el anterior/); unique();
  for (const [i, [a, b]] of [['multishot', '101.3'], ['base_damage_/_melee_damage', '196'], ['electric_damage', '101'], ['zoom', '-54']].entries()) { await type(`[data-f="b:k${i}"]`, a); await type(`[data-f="b:v${i}"]`, b); } await until(() => (en ? /keep the new one/ : /quedas con el nuevo/).test(room().textContent), 20000); assert.ok(!room().querySelector('[data-ri]')); await click('[data-ri="swap"]'); await until(() => room().querySelector('[data-ri="toodds"]'), 20000); await click('[data-ri="toodds"]'); await done(); assert.equal($('#ri-t-odds').getAttribute('aria-selected'), 'true');

  /* quedarse con uno suma el ciclo, sea cual sea */
  const NEW = [['multishot', '101.3'], ['base_damage_/_melee_damage', '196'], ['electric_damage', '101'], ['zoom', '-54']], fillB = async () => { for (const [i, [a, b]] of NEW.entries()) { await type(`[data-f="b:k${i}"]`, a); await type(`[data-f="b:v${i}"]`, b); } await until(() => $('[data-ri="take"][data-side="b"]')); };
  store.data.rivens = [T('o1')]; store.save(); await tab('mine'); await click('[data-ri="cmp"][data-id="o1"]'); await fillB(); await click('[data-ri="take"][data-side="a"]'); assert.equal(row('o1').rerolls, 8, 'con el anterior');
  await fillB(); await until(() => /3,500|3,150/.test(room().textContent), 20000); await click('[data-ri="take"][data-side="b"]'); assert.deepEqual([row('o1').rerolls, row('o1').pos[0].k], [9, 'multishot'], 'con el nuevo'); await tab('odds'); assert.match(text('#ro-top .ri-facts2'), /3,500.*7,000/); assert.ok(!(en ? /as if this were the first/ : /como si fuera el primero/).test(text('#ro-top')));
  store.data.rivens = [T('o1', { rerolls: undefined })]; delete store.data.rivens[0].rerolls; store.save(); await tab('mine'); await click('[data-ri="cmp"][data-id="o1"]'); await fillB(); await type('[data-f="b:pol"]', 'madurai'); await click('[data-ri="take"][data-side="b"]'); assert.equal(row('o1').pos[0].k, 'multishot'); assert.equal(row('o1').rerolls, undefined, 'si no se sabe, no se inventa');

  /* irse a media cuenta no deja nada roto; buscador y ayuda */
  $('#ri-t-odds').click(); $('#ri-t-weapon').click(); $('#ri-t-odds').click(); await done(); await click('#finder-open'); await type('#fd-q', en ? 'reroll odds' : 'probabilidades'); await click('#fd-list .fd-row'); assert.equal($('#ri-t-odds').getAttribute('aria-selected'), 'true'); await done();
  store.data.rivens = JSON.parse(keepR) ?? undefined; if (!store.data.rivens) delete store.data.rivens; store.save(); await tab('mine');
};
