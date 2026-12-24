// Tablero de builds: poner, arrastrar, teclado, Forma, rango, deshacer, filtros, builds viejas y la lista.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), core = await import('../../app/js/builds-core.js'), en = lang === 'en';
  const cat = JSON.parse(await (await fetch('data/catalog.json')).text()), byU = core.indexMods(cat.mods), item = n => cat.items.find(i => i.n === n), u = n => cat.mods.find(m => m.n === n).u;
  const before = JSON.stringify(store.data.builds || []);
  const slots = (it, put = {}) => core.freshSlots(it).map((s, i) => ({ ...s, mod: put[i] ? u(put[i]) : null, rank: null }));
  const rhino = item('Rhino Prime'), soma = item('Soma'), jade = item('Jade'), mech = item('Voidrig');
  const old = (id, it, list, more) => ({ id, name: id, u: it.u, boost: true, slots: list, at: 1, ...more });
  store.data.builds = [
    old('sm-rhino', rhino, slots(rhino, { 2: 'Vitality' })),
    old('sm-soma', soma, slots(soma, { 1: 'Serration', 2: 'Cryo Rounds', 3: 'Heavy Caliber', 4: 'Hellfire', 5: 'Infected Clip', 6: 'Stormbringer' }), { boost: false }),
    // como se guardaban antes: Jade con un solo hueco de aura y un Necramech con aura y Exilus
    old('sm-jade', jade, [{ kind: 'aura', pol: ['aura', 'vazarin'] }, { kind: 'exilus', pol: null }, ...Array.from({ length: 8 }, () => ({ kind: 'mod', pol: null, mod: null, rank: null }))]),
    old('sm-mech', mech, [{ kind: 'aura', pol: null, mod: u('Steel Charge'), rank: null }, { kind: 'exilus', pol: null }, ...Array.from({ length: 12 }, () => ({ kind: 'mod', pol: null, mod: u('Vitality'), rank: null }))]),
    { id: 'sm-gone', name: 'Ya no existe', u: '/no/existe', boost: true, slots: [], at: 1 },
  ]; store.save();
  const b = id => store.data.builds.find(x => x.id === id), names = id => b(id).slots.map(s => core.findMod(byU, s.mod)?.n || '');
  const slot = i => $(`#builds .bd-slot[data-slot="${i}"]`), face = i => slot(i).querySelector('.bd-face');
  const card = async n => { await type('#mod-q', n); return until(() => $$('#bd-cards .bm').find(c => c.dataset.mod === u(n))); };
  const said = s => until(() => $('#bd-live').textContent.includes(s));
  const cap = () => $('#bd-cap').textContent.replace(/\s+/g, ' ');

  /* lista: miniatura del tablero, y lo que ya no existe no se pierde */
  await go('builds'); if ($('#build-back')) await click('#build-back');
  assert.equal($$('.bd-card').length, 5); assert.equal($$('[data-build="sm-soma"] .bd-mini i').length, 9); assert.equal($$('[data-build="sm-soma"] .bd-mini img').length, 6);
  assert.ok($('[data-build="sm-soma"] .over svg'), 'pasarse se ve con icono'); assert.ok($('.bd-card.gone').textContent.length > 20);
  assert.equal($$('[data-build="sm-jade"] .bd-mini > span:first-child i').length, 3);

  /* poner con un toque: va a la ranura libre más barata */
  await click('[data-build="sm-rhino"]');
  assert.ok($('.view-head') && $('.bd-obj-pic img') && $$('.bd-slot').length === 10); assert.equal($('.bd-top').dataset.n, '2');
  await until(() => $('#bd-cards .bm-fx'));
  await click(await card('Steel Charge')); assert.equal(names('sm-rhino')[0], 'Steel Charge');
  assert.ok(slot(0).querySelector('.bm-cost[data-fit="match"] svg') && slot(0).textContent.includes('+18'));
  await said(en ? 'capacity left' : 'de capacidad');
  await click('#build-undo'); assert.equal(names('sm-rhino')[0], ''); await click(await card('Steel Charge'));
  assert.equal((await card('Steel Charge')).dataset.state, 'used'); await click(await card('Steel Charge')); assert.equal(names('sm-rhino').filter(Boolean).length, 2);
  assert.ok($$('#bd-cards .bm').every(c => c.querySelector('.af-pol') && c.querySelector('.af-rar svg') && c.querySelector('img[loading="lazy"]')));

  /* elegir ranura: la colección se queda con lo que entra ahí y avanza a la siguiente libre */
  await click('[data-slot="1"]'); assert.ok(slot(1).classList.contains('active'));
  const ex = $$('#bd-cards .bm').map(c => core.findMod(byU, c.dataset.mod)); assert.ok(ex.length > 5 && ex.every(m => m.ex));
  await click('#bd-free'); assert.ok(!$('.bd-slot.active'));
  await click('[data-slot="3"]'); await click(await card('Steel Fiber')); assert.equal(names('sm-rhino')[3], 'Steel Fiber'); assert.ok(slot(4).classList.contains('active')); await key('Escape', {}, face(4)); assert.ok(!$('.bd-slot.active'));

  /* filtros y dibujado por partes */
  await type('#mod-q', ''); await until(() => $$('#bd-cards .bm').length === +$('#bd-count b').textContent); const total = $$('#bd-cards .bm').length; assert.ok(total > 60);
  await type('[data-f="rar"]', 'legendary'); assert.ok($$('#bd-cards .bm').length < total && $$('#bd-cards .bm').every(c => c.dataset.rar === 'legendary')); await type('[data-f="rar"]', '');
  await type('[data-f="pol"]', 'vazarin'); assert.ok($$('#bd-cards .bm').every(c => c.querySelector('.af-pol').dataset.pol === 'vazarin')); await type('[data-f="pol"]', '');
  await type('[data-f="show"]', 'one'); assert.ok($$('#bd-cards .bm').length && $$('#bd-cards .bm').every(c => /^rhino/i.test(core.findMod(byU, c.dataset.mod).cn))); await type('[data-f="show"]', 'exilus'); await type('[data-f="show"]', '');
  for (const s of ['name', 'cost', 'rar', 'fit']) await type('[data-f="sort"]', s);
  await click('#bd-only'); assert.ok($$('#bd-cards .bm').every(c => !c.dataset.state)); await click('#bd-only');
  await type('#mod-q', 'zzzz'); assert.ok(!$('#bd-none').hidden); await click('#bd-clear'); assert.equal($('#mod-q').value, '');

  /* arrastrar, con eventos de puntero */
  let under = null; const real = document.elementFromPoint; document.elementFromPoint = () => under;
  const ptr = (kind, el, x, y, more) => el.dispatchEvent(new window.PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, pointerType: 'mouse', ...more }));
  const drag = async (from, to, look) => { ptr('pointerdown', from, 5, 5); under = to; ptr('pointermove', window.document.body, 60, 60); await wait(); look?.(); ptr('pointerup', document.body, 60, 60); from.isConnected && from.click(); await wait(70); };
  await drag(await card('Intensify'), slot(5), () => { assert.ok($('.bd-ghost') && slot(5).dataset.drop === 'ok' && slot(0).dataset.drop === 'no', 'las ranuras no dicen si se puede'); assert.match($('.bd-ghost small').textContent, /\d/); });
  assert.equal(names('sm-rhino')[5], 'Intensify'); assert.ok(!$('.bd-ghost') && !$('.dropping'));
  await drag(await card('Vitality').catch(() => null) || $('#bd-cards .bm'), slot(6)); assert.equal(names('sm-rhino')[6], '', 'un mod ya puesto no se arrastra de la colección');
  await drag(face(5).querySelector('.bm-n'), slot(3)); assert.deepEqual([names('sm-rhino')[3], names('sm-rhino')[5]], ['Intensify', 'Steel Fiber'], 'entre ranuras se intercambian');
  await drag(face(3), slot(0), () => assert.equal(slot(0).dataset.drop, 'no')); assert.equal(names('sm-rhino')[3], 'Intensify', 'donde no se puede, se queda igual'); assert.ok($('#toast').textContent.length > 10);
  await drag(face(3), $('#bd-scroll'), () => assert.ok($('.can-trash .bd-trash.over'))); assert.equal(names('sm-rhino')[3], '', 'fuera del tablero se quita');
  ptr('pointerdown', face(5), 5, 5); under = slot(7); ptr('pointermove', document.body, 60, 60); await key('Escape'); assert.ok(!$('.bd-ghost')); ptr('pointerup', document.body, 60, 60); assert.equal(names('sm-rhino')[5], 'Steel Fiber', 'Esc cancela el arrastre');
  ptr('pointerdown', face(5), 5, 5, { pointerType: 'touch' }); under = slot(7); ptr('pointermove', document.body, 6, 40, { pointerType: 'touch' }); await wait(300); assert.ok(!$('.bd-ghost'), 'deslizar el dedo no arrastra'); ptr('pointerup', document.body, 6, 40, { pointerType: 'touch' });
  ptr('pointerdown', face(5), 5, 5, { pointerType: 'touch' }); await wait(300); assert.ok($('.bd-ghost'), 'dejar el dedo sí'); ptr('pointermove', document.body, 6, 40, { pointerType: 'touch' }); ptr('pointerup', document.body, 6, 40, { pointerType: 'touch' }); await wait(70);
  assert.equal(names('sm-rhino')[7], 'Steel Fiber'); document.elementFromPoint = real;

  /* teclado */
  face(7).focus(); await key('ArrowUp'); assert.equal(document.activeElement, face(3)); await key('ArrowUp'); assert.equal(document.activeElement.dataset.face, '0'); await key('ArrowRight'); assert.equal(document.activeElement.dataset.face, '1'); await key('End'); assert.equal(document.activeElement.dataset.face, '9');
  face(7).focus(); await key('1'); assert.equal(b('sm-rhino').slots[7].rank, 1); await key('0'); assert.equal(b('sm-rhino').slots[7].rank, null, '«1» y «0» es rango 10'); await key('-'); assert.equal(b('sm-rhino').slots[7].rank, 9);
  await said(en ? 'Rank 9 of 10.' : 'Rango 9 de 10.'); assert.equal(document.activeElement, face(7), 'el foco se queda en la ranura');
  await key(' '); assert.ok(slot(7).classList.contains('carry')); await key('ArrowRight'); await key(' '); assert.equal(names('sm-rhino')[8], 'Steel Fiber'); assert.equal(b('sm-rhino').slots[8].rank, 9); assert.equal(document.activeElement, face(8));
  await key('Delete'); assert.equal(names('sm-rhino')[8], ''); await key('z', { ctrlKey: true }); assert.equal(names('sm-rhino')[8], 'Steel Fiber', 'Ctrl+Z lo devuelve'); assert.match($('#toast').textContent, en ? /your build/ : /tu build/);
  await type('#mod-q', 'Streamline'); $('#mod-q').focus(); await key('ArrowDown'); assert.ok(document.activeElement.matches('.bm')); await key('ArrowRight'); await key('Home'); $('#mod-q').focus(); await key('Enter'); assert.ok(names('sm-rhino').includes('Streamline'));

  /* clic derecho: rango y Forma */
  const at = names('sm-rhino').indexOf('Streamline');
  slot(at).dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true })); await wait(); assert.ok(!$('#bd-menu').hidden);
  await click('#bd-menu [data-r="2"]'); assert.equal(b('sm-rhino').slots[at].rank, 2); assert.equal($('#bd-menu [data-r="2"]').getAttribute('aria-pressed'), 'true');
  const pol = core.normPol(core.findMod(byU, u('Streamline')).pol); await click(`#bd-menu [data-p="${pol}"]`); assert.equal(b('sm-rhino').slots[at].pol, pol); assert.equal(slot(at).dataset.fit, 'match'); assert.equal($('#bd-forma b').textContent, String(core.formaCount(b('sm-rhino'), rhino)));
  await key('Escape', {}, $('#bd-menu button')); assert.ok($('#bd-menu').hidden); assert.equal(document.activeElement, face(at));
  await click(`[data-menu="${at}"]`); await click('#bd-menu [data-k="off"]'); assert.equal(names('sm-rhino')[at], '');
  face(8).dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); await wait(360); assert.ok(!$('#bd-peek').hidden && $('#bd-peek .bm-fx') && $('#bd-peek .bm-tell, #bd-peek .bm-rk')); check();

  /* la carta grande no sale sola: ni con el foco que pone el programa ni con el ratón quieto tras un clic */
  const big = () => !$('#bd-peek').hidden, mouse = (k, x) => face(8).dispatchEvent(new window.PointerEvent(k, { bubbles: true, pointerType: 'mouse', clientX: x, clientY: 7 }));
  $('#mod-q').focus(); await wait(); assert.ok(!big()); face(8).focus(); await wait(); assert.ok(!big(), 'salió con el foco del programa');
  await key('ArrowLeft'); await key('ArrowRight'); assert.equal(document.activeElement, face(8)); assert.ok(big(), 'con las flechas sí sale'); await key('Escape', {}, face(8)); assert.ok(!big());
  document.activeElement.blur(); mouse('pointerdown', 7); mouse('pointerup', 7); mouse('pointerover', 7); await wait(360); assert.ok(!big(), 'salió con el ratón quieto'); mouse('pointermove', 9); await wait(360); assert.ok(big()); $('#mod-q').focus(); await wait(); assert.ok(!big());
  await click('#build-back'); $('[data-build="sm-rhino"]').focus(); await click('[data-build="sm-rhino"]'); await wait(360); assert.ok(document.activeElement.dataset.face === '0' && !big(), 'al abrir una build salió la carta grande');

  /* nombre, capacidad y rango del equipo */
  $('#build-name').focus(); await type('#build-name', 'Rhino <b>1</b>'); assert.equal(b('sm-rhino').name, 'Rhino <b>1</b>');
  const c0 = cap(); await click('#build-boost'); assert.equal(b('sm-rhino').boost, false); assert.notEqual(cap(), c0); await click('#build-boost');
  await type('#build-level', '12'); assert.equal(b('sm-rhino').level, 12); await type('#build-level', '99'); assert.equal($('#build-level').value, '30'); assert.equal(b('sm-rhino').level, null);
  await click('#build-dup'); assert.match(b(store.data.builds[0].id).name, /\(copia\)$/); assert.equal(store.data.builds.length, 6); await click('#build-del'); assert.equal(store.data.builds.length, 6, 'borrar pregunta primero'); await click('#build-del'); assert.equal(store.data.builds.length, 5);
  assert.ok(!$('.bd') && $('.bd-card').innerHTML.includes('&lt;b&gt;'));

  /* pasarse y «Acomodar» */
  await click('[data-build="sm-soma"]'); assert.ok($('.bd-cap b.over svg') && $('.bd-meter.over')); assert.ok(core.capacity(b('sm-soma'), soma, byU).left < 0);
  const left = () => core.capacity(b('sm-soma'), soma, byU).left;
  await click('#build-fix'); assert.ok($$('#bd-menu .bd-why').length >= 2, 'si no cabe ni bajando rangos, se dice por qué'); await click('#bd-menu [data-k="boost"]'); assert.ok(b('sm-soma').boost && left() < 0 && $('#bd-menu').hidden);
  await click('#build-fix'); await click('#bd-menu [data-k="ranks"]'); assert.ok(left() >= 0); await click('#build-undo'); assert.ok(left() < 0);
  await click('#build-fix'); await click('#bd-menu [data-k="forma"]'); assert.ok(left() >= 0 && +$('#bd-forma b').textContent > 0);
  assert.ok(!$('.bd-slot[data-kind="aura"]')); await click('#build-fix'); await click('#bd-menu [data-k="factory"]'); await click('#build-fix'); await click('#bd-menu [data-k="maxranks"]'); await click('#build-fix'); await click('#bd-menu [data-k="empty"]'); assert.ok(names('sm-soma').every(n => !n)); await click('#build-back');

  /* builds de versiones viejas */
  await click('[data-build="sm-jade"]'); assert.equal($$('.bd-slot[data-kind="aura"]').length, 2); assert.equal(b('sm-jade').slots.length, 11); await click('#build-back');
  await click('[data-build="sm-mech"]'); assert.equal($$('.bd-slot').length, 12); assert.ok(!$('#bd-out').hidden && b('sm-mech').fuera.length === 1, 'lo que ya no tiene ranura se muestra'); assert.ok($('.bd-bad svg')); await click('[data-drop-out]'); assert.ok($('#bd-out').hidden); await click('#build-back');
  if (state === 'sinred') {   // lo que sigue no depende de los datos: se recorre una vez por idioma, en la combinación más corta
  // deshacer un cambio de OTRA build trae la vieja como estaba: el tablero abierto la vuelve a poner al día y sigue respondiendo
  for (const [id, it, n, put, k] of [['sm-jade', jade, 11, 'Intensify', 4], ['sm-mech', mech, 12, 'Necramech Vitality', 0]]) {
    store.data.builds = store.data.builds.map(x => (x.id === id ? old(id, it, [{ kind: 'aura', pol: id === 'sm-jade' ? ['aura', 'vazarin'] : null }, { kind: 'exilus', pol: null }, ...Array.from({ length: 8 }, () => ({ kind: 'mod', pol: null, mod: null, rank: null }))]) : x));
    await click('[data-build="sm-rhino"]'); await click('#build-dup'); await click('#build-back'); await click(`[data-build="${id}"]`);
    assert.ok($('#build-undo').disabled, 'Deshacer se enciende por un cambio de otra build');
    await key('z', { ctrlKey: true }, document.body); assert.match($('#toast').textContent, /\(copia\)/, 'el aviso dice qué build cambió');
    assert.deepEqual([$$('.bd-slot').length, b(id).slots.length], [n, n]); assert.equal(store.data.builds.length, 5);
    await click(`[data-slot="${k}"]`); await click(await card(put)); assert.equal(names(id)[k], put); assert.ok(!$('#build-undo').disabled); await click('#build-undo'); assert.equal(names(id)[k], ''); await click('#build-back');
  }
  await click('[data-build="sm-mech"]'); await type('#mod-q', ''); assert.equal($('#bd-count b').textContent, '28', 'la colección de un Necramech trae sus mods'); await click('#build-back');

  /* el foco pasa al tablero; lo que no cambia nada no se anota; Supr mientras llevas un mod; polaridad con código */
  const at0 = () => document.activeElement?.dataset?.face;
  $('[data-build="sm-rhino"]').focus(); await click('[data-build="sm-rhino"]'); assert.equal(at0(), '0', 'al abrir, el foco va al tablero'); await said('Rhino');
  await click('[data-slot="4"]'); $('#bd-free').focus(); await click('#bd-free'); assert.equal(at0(), '4', 'tras «Ver todos», a su ranura');
  $('#build-dup').focus(); await click('#build-dup'); assert.equal(at0(), '0'); $('#build-del').focus(); await click('#build-del'); await click('#build-del'); assert.ok(document.activeElement.matches('[data-build]'), 'tras borrar, a otra build');
  store.data.builds = [old('sm-x', rhino, slots(rhino, { 2: 'Vitality', 3: 'Steel Fiber' }).map((s, i) => (i === 4 ? { ...s, pol: '"><img src=x onerror=alert(1)><b id=pwn>' } : s))), ...store.data.builds]; store.save();
  store.undo.clear(); await go('home'); await go('builds'); await click('[data-build="sm-x"]');
  assert.ok($('#build-undo').disabled); assert.equal(b('sm-x').slots[4].pol, core.freshSlots(rhino)[4].pol); await click('[data-menu="4"]'); assert.ok(!$('#pwn') && !$('#bd-menu img')); await key('Escape', {}, $('#bd-menu button'));
  await click('[data-menu="2"]'); await click('#bd-menu [data-r="10"]'); assert.ok($('#build-undo').disabled, 'tocar el rango que ya tiene no es un cambio'); assert.ok($('#bd-menu [aria-pressed="true"] svg'), 'lo elegido lleva palomita'); await key('Escape', {}, $('#bd-menu button'));
  face(2).focus(); await key(' '); assert.ok($('.carry')); await key('Delete'); assert.ok(names('sm-x')[2] === '' && !$('.dropping') && !$('.carry'), 'Supr también suelta lo que llevabas'); await click('#build-undo');
  await until(() => /^\D+\d+\D+\d+$/.test($('.bd-meter').getAttribute('aria-valuetext'))); assert.match($('.bd-meter').getAttribute('aria-valuetext'), en ? / of / : / de /, 'lo que oye un lector de pantalla va en su idioma');

  /* cancelar un arrastre: el clic que llega al soltar, aunque tarde, no pone nada */
  document.elementFromPoint = () => under;
  for (const stop of [() => key('Escape'), () => window.dispatchEvent(new window.Event('blur'))]) {
    const c = await card('Intensify'); ptr('pointerdown', c, 5, 5); under = c; ptr('pointermove', c, 20, 5, { buttons: 1 }); assert.ok($('.bd-ghost')); await stop(); assert.ok(!$('.bd-ghost')); await wait(250);
    ptr('pointerup', c, 20, 5); c.click(); await wait(70); assert.ok(!names('sm-x').includes('Intensify'), 'un arrastre cancelado puso el mod');
    await click(await card('Intensify')); assert.ok(names('sm-x').includes('Intensify'), 'el siguiente clic sí cuenta'); await click('#build-undo');
  }
  /* quieto en el borde, la página sigue avanzando; al salir del borde, se detiene */
  const main = $('.main'), realTo = main.scrollTo; let top = 0; Object.defineProperty(main, 'scrollTop', { configurable: true, get: () => top, set: v => { top = v; } }); main.scrollTo = o => { top = Math.max(0, Math.min(5000, o.top)); };
  ptr('pointerdown', face(2), 5, 5); under = null; ptr('pointermove', document.body, 60, window.innerHeight - 10, { buttons: 1 }); await wait(150); const down = top; await wait(150); assert.ok(down > 10 && top > down, `la página se quedó en ${down} y ${top}`);
  ptr('pointermove', document.body, 60, 300, { buttons: 1 }); await wait(60); const rest = top; await wait(80); assert.equal(top, rest); await key('Escape'); ptr('pointerup', document.body, 60, 300); await wait(70);
  Reflect.deleteProperty(main, 'scrollTop'); main.scrollTo = realTo; document.elementFromPoint = real; await click('#build-back'); store.data.builds = store.data.builds.filter(x => x.id !== 'sm-x'); store.save();
  }

  /* nueva */
  await type('#build-q', 'skana'); assert.equal($('#build-q').value, 'skana'); await click('#builds [data-new]'); assert.ok($('.bd-slot[data-kind="stance"]')); await click('[data-slot="0"]'); assert.ok($$('#bd-cards .bm').length); await click('#bd-cards .bm:not([data-state="no"])'); assert.ok(store.data.builds[0].slots[0].mod); await click('#build-back');
  await type('#build-q', 'zzzz'); assert.ok($('#bd-found p')); await type('#build-q', '');
  store.data.builds = JSON.parse(before); store.save(); await go('home');
};
