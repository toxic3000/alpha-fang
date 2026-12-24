// Builds completas: arcanos, fragmentos, Helminth, Riven propio, números en vivo, comparar, compartir y abrir un código.

export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  if (state !== 'sinred') return;   // todo sale de los datos de la app: basta un recorrido por idioma
  const { store } = await import('../../app/js/store.js'), core = await import('../../app/js/builds-core.js'), B = await import('../../app/js/builds.js'), en = lang === 'en';
  const read = async f => JSON.parse(await (await fetch(`data/${f}.json`)).text()), cat = await read('catalog'), byU = core.indexMods(cat.mods), item = n => cat.items.find(i => i.n === n), u = n => cat.mods.find(m => m.n === n).u;
  const before = JSON.stringify(store.data.builds || []), rivens = JSON.stringify(store.data.rivens ?? null);
  const slots = (it, put = {}) => core.freshSlots(it).map((s, i) => ({ ...s, mod: put[i] ? u(put[i]) : null, rank: null })), made = (id, n, put) => ({ id, name: id, u: item(n).u, boost: true, slots: slots(item(n), put), at: 1 });
  store.data.builds = [made('x-rhino', 'Rhino Prime', { 2: 'Intensify' }), made('x-soma', 'Soma', { 1: 'Serration' }), made('x-soma2', 'Soma', { 1: 'Serration', 2: 'Split Chamber' }), made('x-mech', 'Voidrig'), made('x-skana', 'Skana')]; store.save();
  const b = id => store.data.builds.find(x => x.id === id), num = k => $(`#bd-stats [data-k="${k}"] .st-v`)?.textContent, dif = k => $(`#bd-stats [data-k="${k}"] .st-d`)?.textContent.trim();
  const over = el => el.dispatchEvent(new window.PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })), said = s => until(() => $('#bd-live').textContent.includes(s));
  const sent = []; const clip = window.navigator.clipboard, write = clip.writeText; clip.writeText = async x => { sent.push(x); };
  let thin = false; const media = globalThis.matchMedia; globalThis.matchMedia = q => ({ ...media(q), matches: /1180/.test(q) && thin, addEventListener() {} });
  await go('builds'); if ($('#build-back')) await click('#build-back');

  /* la primera build que abres es un arma: su Riven propio sale sin tocar nada */
  await click('[data-build="x-soma"]'); await until(() => num('m:sustained')); assert.ok($('[data-riv-new]'), 'falta la carta de Riven propio'); await click('#build-back');

  /* números en vivo: base, final, diferencia y de dónde sale */
  await click('[data-build="x-rhino"]'); await until(() => num('s:strength'));
  assert.match(num('s:strength'), /^130/); assert.match($('#bd-stats [data-k="s:strength"] .st-base').textContent, /100/);
  await click('[data-st="s:strength"]'); assert.ok($('[data-st="s:strength"]').getAttribute('aria-expanded') === 'true' && $('.st-parts').textContent.includes('Intensi'), 'el desglose no dice de dónde sale');
  await type('#mod-q', 'Transient Fortitude'); const tf = await until(() => $$('#bd-cards .bm').find(c => c.dataset.mod === u('Transient Fortitude')));
  over(tf); await until(() => dif('s:strength')); assert.match(dif('s:strength'), /\+55/); assert.match(dif('s:duration'), /−27/); assert.equal(b('x-rhino').slots.filter(s => s.mod).length, 1, 'mirar no pone nada');
  await until(() => $('#bd-peek .st-diff')); assert.ok($('.st-tag b').textContent.length > 5);
  over($('#bd-count')); await until(() => !dif('s:strength')); await click(tf); assert.match(num('s:strength'), /^185/); assert.match(dif('s:strength'), /\+55/, 'el último cambio se queda a la vista');
  await click('#build-undo'); assert.match(num('s:strength'), /^130/); assert.match(dif('s:strength'), /−55/); await type('#mod-q', '');
  /* ventana angosta: los números son una pestaña y la tira queda a la vista */
  thin = true; await click('[data-slot="5"]'); assert.ok($('[data-tab="stats"]') && $('.bd-room[data-room="stats"]').hidden && !$('#bd-strip').hidden && $$('#bd-strip .ss').length === 6); await click('[data-tab="stats"]'); assert.ok(!$('.bd-room[data-room="stats"]').hidden && $('#bd-p-mods').hidden);
  await click('[data-tab="mods"]'); thin = false; await key('Escape', {}, $('.bd-face[data-face="5"]')); assert.ok(!$('[data-tab="stats"]') && $('.bd-obj .bd-room[data-room="stats"]'));

  /* arcanos: dos huecos, sin repetir, con rango */
  assert.equal($$('.gx[data-arc]').length, 2); await click('.gx[data-arc="0"]'); assert.ok(!$('#bd-px').hidden && $('#bd-p-mods').hidden); assert.equal($('[data-tab="arcanes"]').getAttribute('aria-selected'), 'true');
  const cards = $$('#px-b .bm'); assert.ok(cards.length > 60 && cards.every(c => c.querySelector('img') && (c.querySelector('.af-rar svg') || !c.dataset.rar) && c.querySelector('.bm-fx').textContent.length > 5));
  const arc = async n => { await type('#px-q', n); return $$('#px-b .bm').find(c => c.textContent.includes(n)); };
  await click(await arc('Molt Augmented')); assert.ok(b('x-rhino').arcanes[0].u); assert.equal($('.gx[data-arc="1"]').getAttribute('aria-pressed'), 'true', 'sigue el hueco libre');
  await click(await arc('Molt Augmented')); assert.equal(b('x-rhino').arcanes.length, 1, 'el mismo arcano no se repite'); await click(await arc('Arcane Energize')); assert.equal(b('x-rhino').arcanes.length, 2);
  await click('#px-h [data-arank="2"]'); assert.equal(b('x-rhino').arcanes[1].rank, 2); await said(en ? 'Rank 2.' : 'Rango 2.');
  assert.ok($('.st-out').textContent.includes('Arcane Energize'), 'lo que no se calcula se dice'); $('[data-arc-off]').focus(); await click('[data-arc-off]'); assert.equal(document.activeElement.dataset.fk, 'arcp:1', 'el foco se queda en el hueco'); assert.equal(b('x-rhino').arcanes.length, 1); await click('#build-undo'); assert.equal(b('x-rhino').arcanes.length, 2);
  await type('#px-q', 'zzzz'); assert.ok($('#px-b .bd-none')); await type('#px-q', '');
  over($('.gx[data-arc="0"]')); await until(() => !$('#bd-peek').hidden && $('#bd-peek .bm-fx')); over($('#bd-cap'));

  /* condiciones: apagadas hasta que tú las prendas */
  const cond = $$('[data-cond-on]').find(c => /Molt/.test(c.closest('li').textContent)); assert.ok(cond && !cond.checked); const s0 = num('s:strength');
  await type(cond, true); assert.notEqual(num('s:strength'), s0); const n = $('[data-cond-n]'); assert.ok(+n.value > 1); const full = num('s:strength'); await type(n, '10'); assert.notEqual(num('s:strength'), full); await click('[data-cond-all="0"]'); await click('[data-cond-all="1"]'); assert.equal(num('s:strength'), full); await click('[data-cond-all="0"]'); assert.equal(num('s:strength'), s0); assert.ok(!b('x-rhino').cond);

  /* fragmentos: silueta y nombre, normal o Tauforged */
  await click('.gs[data-shard="0"]'); assert.equal($$('.sh-col').length, 6); assert.equal(new Set($$('.sh-col .cry .in').map(p => p.getAttribute('d'))).size, 6, 'cada color tiene su forma');
  assert.ok($$('.sh-col h4').every(h => h.textContent.length > 10));
  over($('[data-fx="crimson:strength"]')); await until(() => /\+10/.test(dif('s:strength'))); await click('[data-fx="crimson:strength"]'); assert.deepEqual(b('x-rhino').shards[0], { id: 'crimson', tau: false, opt: 'strength' });
  await click('#px-h [data-shard="0"]'); await type('[data-tau]', true); assert.equal(b('x-rhino').shards[0].tau, true); assert.match(dif('s:strength'), /\+5/); $('[data-shard-fill]').focus(); await click('[data-shard-fill]'); assert.equal(document.activeElement.dataset.fk, 'shardp:0'); assert.equal(b('x-rhino').shards.length, 5); $('[data-shard-off]').focus(); await click('[data-shard-off]'); assert.equal(document.activeElement.dataset.fk, 'shardp:0'); assert.equal(b('x-rhino').shards[0], null);
  await click('[data-fx="emerald:toxinStatus"]'); assert.ok($('.gs[data-shard="0"] [data-sh="emerald"]') && $('.gs[data-shard="0"]').textContent.length > 15);

  /* Helminth: qué entra y a cuál sustituye */
  await click('[data-hel]'); assert.equal($$('#px-h [data-hslot]').length, 4); await click($$('#px-b .bm')[3]); assert.ok(!b('x-rhino').helminth, 'primero se elige cuál se sustituye');
  await click('#px-h [data-hslot="0"]'); const ab = q => $(`#px-b [data-ab="${q}"]`); assert.equal(ab('Roar').dataset.state, 'no'); assert.equal(ab('Eclipse').dataset.state, 'no', 'en Rhino, Eclipse solo sustituye a Roar'); await click(ab('Eclipse')); assert.ok(!b('x-rhino').helminth);
  await click(ab('Gloom')); assert.deepEqual(b('x-rhino').helminth, { ability: 'Gloom', slot: 0 }); assert.ok($('#px-h').textContent.includes('Gloom') && $('[data-hel]').textContent.includes('Gloom') && $('.st-ab').textContent.length > 5);
  await click('#px-h [data-hslot="2"]'); assert.equal(ab('Eclipse').dataset.state, ''); $('[data-hel-off]').focus(); await click('[data-hel-off]'); assert.equal(document.activeElement.dataset.fk, 'hs:2'); assert.ok(!b('x-rhino').helminth); await click('#build-undo'); assert.equal(b('x-rhino').helminth.ability, 'Gloom');

  /* teclado: pestañas, cartas y Esc */
  $('[data-tab="helminth"]').focus(); await key('Home'); assert.equal(document.activeElement.dataset.tab, 'mods'); await key('ArrowRight'); assert.equal(document.activeElement.dataset.tab, 'arcanes'); $('#px-q').focus(); await key('ArrowDown'); assert.ok(document.activeElement.matches('[data-arcane]')); await key('ArrowRight'); await key('End'); await key('Escape'); if ($('#bd-p-mods').hidden) await key('Escape'); assert.ok(!$('#bd-p-mods').hidden); assert.ok(document.activeElement.matches('.gx[data-arc]'));
  $('.gs[data-shard="1"]').focus(); await click('.gs[data-shard="1"]'); assert.ok(document.activeElement.matches('[data-fx]'), 'con el teclado, el foco sigue a las opciones'); await key('ArrowDown'); await key('Escape'); if ($('#bd-p-mods').hidden) await key('Escape'); assert.ok(document.activeElement.matches('.gs'));

  /* compartir: código, texto y volver a abrirlo */
  await click('#build-share'); assert.ok($('#bd-dlg').open); await click('[data-dlg="copy-code"]'); await click('[data-dlg="copy-text"]'); assert.match(sent[0], /^AFB1-/); assert.ok(sent[1].includes(sent[0]) && sent[1].includes('Molt Augmented') && sent[1].length <= 2000 && !/undefined|NaN/.test(sent[1]));
  assert.match(sent[1], en ? /Arcanes: .*Shards|Arcanes:/ : /Arcanos:/); await type('[data-share-name]', false); await click('[data-dlg="x"]'); await click('#build-back');
  await click('#bd-paste'); if (en) assert.equal($('#bd-code').getAttribute('aria-label'), 'Build code'); await type('#bd-code', 'AFB1-nada'); assert.ok($('#bd-code-out svg') && !$('[data-dlg="paste-save"]')); await type('#bd-code', sent[1]); await until(() => $('[data-dlg="paste-save"]')); assert.ok($('.pv').textContent.includes('Gloom')); assert.equal(store.data.builds.length, 5, 'ver un código no guarda nada');
  await click('[data-dlg="paste-save"]'); assert.equal(store.data.builds.length, 6); const got = store.data.builds[0]; assert.deepEqual([got.arcanes, got.shards, got.helminth], [b('x-rhino').arcanes, b('x-rhino').shards, b('x-rhino').helminth]); await key('z', { ctrlKey: true }, document.body); assert.equal(store.data.builds.length, 5);
  if ($('#build-back')) await click('#build-back'); await type('#build-q', sent[0]); await click('#bd-found [data-paste]'); await until(() => $('[data-dlg="paste-save"]')); $('#bd-dlg').close(); await type('#build-q', '');

  /* Riven propio: se revisa, se guarda, se pone y se reutiliza */
  await click('[data-build="x-soma"]'); await until(() => $('[data-riv-new]')); assert.equal($$('.gx[data-arc]').length, 1); assert.ok(!$('[data-tab="shards"]')); const dps = num('m:sustained'); assert.ok(dps);
  await click('[data-riv-new]'); await click('[data-dlg="rv-save"]'); assert.ok($$('.rv-err').length >= 2 && !store.data.rivens?.length, 'un Riven vacío no se guarda');
  const rv = async (k, v) => type(`[data-rv="${k}"]`, v), opt = k => $$('[data-rv="k0"] option').map(o => o.value).find(v => v.startsWith(k));
  await rv('name', 'Mi <b>Riven</b>'); await rv('pol', 'madurai'); await rv('k0', opt('critical_chance')); await rv('v0', '99999'); await rv('k1', opt('multishot')); await rv('v1', '+110,5 %');
  await click('[data-dlg="rv-save"]'); assert.equal($$('.rv-err').length, 1, 'un número imposible se dice'); await rv('v0', '150'); await rv('k3', 'zoom'); await rv('v3', '40'); assert.equal($$('.rv-lines > span').length, 3); assert.ok(!$('#rv-card b b'));
  B.indexBuilds(cat); B.renderBuilds($('.bd').parentElement); assert.ok($('#bd-dlg').open && $('[data-rv="v0"]').value === '150', 'un catálogo nuevo no borra lo que escribes');
  await click('[data-dlg="rv-put"]'); assert.ok(!$('#bd-dlg').open); const id = store.data.rivens[0].id; assert.ok(b('x-soma').slots.some(s => s.mod === 'riven:' + id)); assert.ok(b('x-soma').rivens[id]); assert.notEqual(num('m:sustained'), dps); assert.ok($('.bd-slot[data-rar="riven"]').textContent.includes('Mi <b>Riven</b>')); assert.ok($('#bd-cap').textContent.includes(String(core.capacity(b('x-soma'), item('Soma'), byU).left)));
  await click('#build-back'); await click('[data-build="x-soma2"]'); const card = await until(() => $(`#bd-rivs [data-mod="riven:${id}"]`)); over(card); await until(() => dif('m:sustained')); await click(card); assert.ok(b('x-soma2').rivens[id], 'el mismo Riven sirve en otra build de esa arma');
  await click('[data-riv]'); assert.equal($('[data-rv="k0"]').value, opt('critical_chance')); await rv('v0', '120'); await click('[data-dlg="rv-save"]'); assert.deepEqual([b('x-soma').rivens[id].pos[0].v, b('x-soma2').rivens[id].pos[0].v], [120, 120], 'editarlo lo cambia en todas'); await key('z', { ctrlKey: true }, document.body); assert.equal(b('x-soma').rivens[id].pos[0].v, 150);
  /* el respaldo trae todo lo nuevo; unos Rivens dañados no tumban el tablero */
  const kept = JSON.stringify([store.data.builds, store.data.rivens]), file = store.export(); store.data.builds = []; store.data.rivens = []; store.import(file); assert.equal(JSON.stringify([store.data.builds, store.data.rivens]), kept, 'el respaldo perdió algo');
  store.data.rivens = [7, null, { id: '__proto__' }, { id: 'ok1', weapon: 'soma', pos: 'x' }]; await go('home'); await go('builds'); assert.ok($$('#bd-rivs [data-mod]').length >= 1); store.data.rivens = JSON.parse(kept)[1]; await go('home'); await go('builds');
  await click('[data-riv-new]'); await click(`[data-rv-open="${id}"]`); assert.equal(document.activeElement.dataset.rvOpen, id, 'el foco sigue en el Riven elegido'); await click('[data-dlg="rv-del"]'); assert.equal(store.data.rivens.length, 1); await click('[data-dlg="rv-del"]'); assert.equal(store.data.rivens.length, 0); assert.ok(b('x-soma2').rivens[id], 'borrarlo no toca las builds'); assert.ok($(`#bd-rivs [data-mod="riven:${id}"]`), 'puesto, sigue a la vista');
  const worn = b('x-soma2'), swap = o => { store.data.builds = store.data.builds.map(q => (q.id === 'x-soma2' ? o : q)); }; swap({ ...worn, slots: worn.slots.map(s => (s.mod === 'riven:' + id ? { ...s, mod: null } : s)) });
  await go('home'); await go('builds'); assert.ok(!$(`#bd-rivs [data-mod="riven:${id}"]`), 'borrado y sin poner, ya no sale'); swap(worn); await go('home'); await go('builds');

  /* objetivo y Warframe con la que se usa */
  await type('[data-cond="faction"]', 'grineer'); await type('[data-cond="statuses"]', '3'); assert.deepEqual(b('x-soma2').cond, { statuses: 3, faction: 'grineer' }); await type('[data-frame]', 'x-rhino'); assert.equal(b('x-soma2').frame, 'x-rhino');
  await click('#build-share'); assert.ok($('.sh-frame').textContent.includes('x-rhino')); const msg = $('.sh-text').value; assert.match(msg, en ? /Numbers with .*Faction: Grineer/ : /Números con .*Facción: Grineer/); assert.match(msg, en ? /Capacity \d+/ : /Capacidad \d+/); await click('[data-dlg="x"]'); await type('[data-frame]', '');
  assert.ok($$('.st-types li').length && $$('.st-types li').every(l => l.querySelector('svg') && l.querySelector('b').textContent));

  /* comparar con otra y con la misma antes de los cambios */
  await click('#build-compare'); assert.equal($('[data-cmp="a"]').value, '@'); assert.ok($$('.cp-t tbody tr').length > 2); await type('[data-cmp="a"]', 'x-soma'); assert.ok($$('.cp-t').length); await type('[data-cmp="a"]', '@');
  const mine = b('x-soma2'); await click('[data-dlg="cmp-back"]'); assert.ok(!b('x-soma2').rivens && !b('x-soma2').cond); await click('#build-undo'); assert.deepEqual(b('x-soma2').cond, mine.cond); await click('#build-back');

  /* cuerpo a cuerpo, y un Necramech no lleva nada de esto */
  await click('[data-build="x-skana"]'); await until(() => num('m:sustained')); await type('[data-cond="combo"]', '4'); assert.equal(b('x-skana').cond.combo, 4); await click('#build-back');
  await click('[data-build="x-mech"]'); await until(() => $('#bd-stats').textContent.length > 20); assert.ok($('.bd-room[data-room="arcanes"]').hidden && $('.bd-room[data-room="shards"]').hidden && $('#bd-tabs').hidden && $('#bd-rivs').hidden); await click('#build-back'); check();
  globalThis.matchMedia = media; clip.writeText = write; store.data.builds = JSON.parse(before); if (rivens === 'null') delete store.data.rivens; else store.data.rivens = JSON.parse(rivens); store.save(); await go('home');
};
