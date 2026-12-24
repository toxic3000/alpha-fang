// Sección Rivens: lista, analizar, leer de la pantalla (lectura simulada), comparar al ciclar, por arma, anuncios, poner en una build y atajo.
import fs from 'node:fs';
const OCR = JSON.parse(fs.readFileSync(new URL('../fixtures/riven-ocr.json', import.meta.url), 'utf8')), ID = k => String(k).padStart(24, 'a');
const at = (url_name, value, positive = true) => ({ url_name, value, positive }), X = '"><img src=x>';
const ad = (k, attributes, o = {}, item = {}) => ({ id: ID(k), is_direct_sell: true, buyout_price: 100 + k * 20, starting_price: 100 + k * 20, top_bid: null, closed: false, private: false, visible: true, updated: '@-90', owner: { ingame_name: 'Tenno' + k, reputation: k, status: k % 2 ? 'ingame' : 'offline' }, ...o,
  item: { type: 'riven', weapon_url_name: 'torid', name: 'visi-critatox', mod_rank: 8, re_rolls: k, mastery_level: 12, polarity: 'madurai', attributes, ...item } });
const GOOD = [at('critical_chance', 169.9), at('toxin_damage', 95.5), at('base_damage_/_melee_damage', 192.6), at('magazine_capacity', -48.2, false)];
const asked = [];
export const fixtures = { '/wfm/v1/auctions/search': path => { asked.push(path); return { payload: { auctions: /torid/.test(path) ? [...Array.from({ length: 7 }, (_, k) => ad(k + 1, GOOD)),
  ad(8, GOOD, { is_direct_sell: false, buyout_price: null, top_bid: 45, owner: { ingame_name: X, reputation: 1, status: 'online' } }, { name: X }), ad(9, [at('critical_chance', 16.9), at('zoom', 5)])] : [] } }; } };
const T = (id, o = {}) => ({ id, at: 5, weapon: 'torid', pos: [{ k: 'critical_chance', v: 169.9 }, { k: 'toxin_damage', v: 95.5 }, { k: 'base_damage_/_melee_damage', v: 192.6 }], neg: { k: 'magazine_capacity', v: 48.2 }, rank: 8, pol: 'madurai', name: 'Visi-critatox', ...o });
export const seed = data => { data.rivens = [T('t1'), T('t2', { weapon: 'rubico', name: X, neg: null, pos: [{ k: 'multishot', v: 97 }, { k: 'zoom', v: 60 }] }), T('t3', { weapon: 'catchmoon', name: 'Kitgun', neg: null, pos: [{ k: 'multishot', v: 97 }, { k: 'toxin_damage', v: 90 }] })]; };

export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => {
  const { store } = await import('../../app/js/store.js'), en = lang === 'en', keepB = JSON.stringify(store.data.builds || []), keepR = JSON.stringify(store.data.rivens ?? null);
  const sent = [], opened = [], clip = window.navigator.clipboard, write = clip.writeText, open = window.open; clip.writeText = async x => { sent.push(x); }; window.open = u => { opened.push(u); return null; };
  const tab = async k => { await click(`#ri-t-${k}`); assert.equal($(`#ri-t-${k}`).getAttribute('aria-selected'), 'true'); }, f = k => `[data-f="${k}"]`, row = async (side, i, k, v) => { await type(f(`${side}:k${i}`), k); await type(f(`${side}:v${i}`), v); };
  const pick = async n => { await type('#ri-q', n); assert.ok($('#ri-ws [role="option"]'), 'no encontró ' + n); await key('Enter', {}, $('#ri-q')); };
  await go('rivens'); await until(() => $('#ri-t-mine') && !$('#ri-b .af-skel')); await tab('mine');
  assert.equal($$('.view.active [id]').length, new Set($$('.view.active [id]').map(e => e.id)).size, 'ids repetidos');

  if (state === 'ejemplo') {   // las cartas: con letra, barra y calificación; un nombre raro no se vuelve HTML
    assert.equal($$('.ri-card').length, 3); assert.ok(!$('#rivens img[src="x"]')); const c = $('.ri-card [data-id="t1"]').closest('.ri-card');
    assert.equal(c.querySelectorAll('.ri-st').length, 4); assert.equal(c.querySelectorAll('.ri-bar').length, 4); assert.match(c.querySelector('.ring').getAttribute('aria-label'), /46/); assert.ok(c.querySelector('.ri-pic img'));
    assert.ok($('.ri-card [data-id="t3"]').closest('.ri-card').querySelector('.ri-nog'), 'un Kitgun no tiene calificación total');
    await type('#ri-mq', 'rubico'); await until(() => $$('.ri-card').length === 1); assert.equal(document.activeElement.id, 'ri-mq'); await type('#ri-mq', ''); await until(() => $$('.ri-card').length === 3); for (const s of ['weapon', 'at', 'score']) await type('#ri-sort', s);
  } else assert.ok($('#ri-first'), 'sin Rivens se invita a agregar uno');
  store.data.rivens = []; store.save(); await go('home'); await go('rivens'); assert.ok($('#ri-first')); await click('#ri-first');

  /* analizar: calificación al instante, errores claros y guardar */
  if ($('#ri-u, .ri-wid')) { /* ya había un arma elegida */ } else assert.ok($('#ri-b .empty'));
  await type('#ri-q', 'zzzz'); assert.ok($('.ri-none')); await key('Escape', {}, $('#ri-q')); assert.ok($('#ri-ws').hidden); await pick('torid'); assert.equal($('.ri-wid b').textContent, 'Torid');
  await row('a', 0, 'critical_chance', '1699'); await row('a', 1, 'toxin_damage', '95.5'); await row('a', 2, 'base_damage_/_melee_damage', '192.6'); await row('a', 3, 'magazine_capacity', '-48.2');
  await until(() => $('#ri-m-a0 .ri-err')); assert.equal($(f('a:v0')).getAttribute('aria-invalid'), 'true');
  await type(f('a:v0'), '169.9'); await until(() => $('#ri-out .ring')); assert.match($('#ri-out .ring').textContent, /46/); assert.equal($$('#ri-out .ri-st').length, 4); assert.ok($$('#ri-out .ri-why li').length >= 4, 'dice el porqué');
  assert.deepEqual($$('#ri-out .ri-let [data-no-tr]').map(e => e.textContent), ['B', 'C', 'A-', 'C']);
  await click('[data-ri="save"]'); assert.equal(store.data.rivens.length, 0, 'sin polaridad no se guarda'); assert.ok($('#ri-m-apol .ri-err'));
  await type(f('a:pol'), 'madurai'); await type(f('a:rerolls'), '7'); await click('[data-ri="save"]'); assert.equal(store.data.rivens.length, 1); assert.deepEqual([store.data.rivens[0].name, store.data.rivens[0].rerolls, store.data.rivens[0].pos.length], ['Visi-critatox', 7, 3].map((x, i) => (i ? x : store.data.rivens[0].name)));
  const id = store.data.rivens[0].id; await click('[data-ri="save"]'); assert.equal(store.data.rivens.length, 1, 'guardar otra vez no lo repite');

  /* comparar: qué cambia, veredicto con razón, y quedarse con uno */
  await click('[data-ri="tocmp"]'); assert.equal($('#ri-out .ri-verdict').dataset.pick, ''); assert.ok($('[data-room="riven-odds"]'), 'está el lugar del resumen de probabilidades');
  await row('b', 0, 'multishot', '101.3'); await row('b', 1, 'base_damage_/_melee_damage', '196'); await row('b', 2, 'electric_damage', '101'); await row('b', 3, 'zoom', '-54');
  await until(() => $('#ri-out .ri-t')); assert.equal($('.ri-verdict').dataset.pick, 'b'); assert.match($('#ri-vt').textContent, en ? /new one/ : /el nuevo/); assert.ok($$('.ri-verdict li').length >= 2); assert.ok($$('.ri-t tbody tr').length === 7 && $$('.ri-t tfoot tr').length === 3);
  await click('[data-ri="swap"]'); assert.equal($('.ri-verdict').dataset.pick, 'a'); await click('[data-ri="swap"]'); await type(f('b:pol'), 'naramon'); await click('[data-ri="take"][data-side="b"]');
  assert.equal(store.data.rivens.length, 1); assert.deepEqual([store.data.rivens[0].id, store.data.rivens[0].pol, store.data.rivens[0].pos[0].k], [id, 'naramon', 'multishot'], 'el elegido ocupa su lugar'); assert.equal(store.data.rivens[0].rerolls, 8, 'conserva sus ciclos y suma este'); assert.equal($(f('b:v0')).value, '');
  document.activeElement.blur(); await key('z', { ctrlKey: true }, document.body); assert.equal(store.data.rivens[0].pol, 'madurai', 'se puede deshacer');

  /* por arma */
  await tab('weapon'); assert.ok($$('.ri-rank li').length >= 5 && $$('.ri-negs li').length >= 4 && $('.ri-best')); if ($('#ri-mode')) await type('#ri-mode', $('#ri-mode').options[0].value);
  await pick('braton'); assert.ok($('#ri-u').options.length >= 3); await type('#ri-u', $('#ri-u').options[1].value); await type('#ri-mode', '1'); await pick('catchmoon'); assert.match($('#ri-b .ri-warn').textContent, en ? /no damage data/ : /no hay datos de daño/); await pick('torid');

  /* leer de la pantalla: sin el programa lo dice; con lectura, nada se usa hasta confirmar */
  await tab('check'); delete window.__fakeRivenOcr; await click('[data-ri="read"]'); assert.ok($('#ri-b [role="alert"]')); await go('rivens');
  window.__fakeRivenOcr = []; await click('[data-ri="read"]'); await until(() => $('#ri-b [role="alert"]') && !$('[data-ri="read"]').disabled);
  window.__fakeRivenOcr = OCR['en-ciclo'].ocr; await click('[data-ri="read"]'); await until(() => $$('.ri-read').length === 2); const n0 = store.data.rivens.length;
  assert.ok($('[data-ri="use"]').disabled, 'falta la polaridad'); assert.ok($$('.ri-line.ask').length >= 2 && $$('.ri-raw').length >= 6, 'lo dudoso va marcado y con lo leído');
  await type('[data-r="0:polarity"]', 'vazarin'); assert.equal($('[data-r="1:polarity"]').value, 'vazarin', 'es el mismo Riven: la polaridad se elige una vez');
  await type('[data-r="0:v0"]', '180.1'); assert.ok($('.ri-read .ri-side').textContent.length > 4); await type('[data-r="0:v0"]', '189.3'); if ($('.ri-alts .chip')) await click('.ri-alts .chip');
  await click('[data-ri="noread"]'); assert.ok(!$('.ri-read')); await click('[data-ri="read"]'); await until(() => $$('.ri-read').length === 2); await type('[data-r="0:polarity"]', 'vazarin'); assert.equal(store.data.rivens.length, n0);
  await click('[data-ri="use"]'); await until(() => $('.ri-t')); assert.equal($('.ri-wid b').textContent, 'Rubico'); assert.equal($(f('a:v0')).value, '189.3'); assert.equal($(f('a:pol')).value, 'vazarin'); assert.ok($('.ri-verdict').dataset.pick);
  await tab('check'); window.__fakeRivenOcr = OCR['es-rifle'].ocr; await click('[data-ri="read"]'); await until(() => $$('.ri-read').length === 1); await click('[data-ri="drop"][data-i="3"]'); await type('[data-r="0:add"]', 'zoom'); assert.ok($('[data-ri="use"]').disabled); await type('[data-r="0:v3"]', '-52.4'); await type('[data-r="0:polarity"]', 'madurai'); await click('[data-ri="use"]'); await until(() => $('#ri-out .ring')); delete window.__fakeRivenOcr;

  /* lo que se ve en los campos es lo que se usa */
  const text = s => $(s)?.textContent || '', LAST = [['multishot', '101.3'], ['base_damage_/_melee_damage', '196'], ['electric_damage', '101'], ['zoom', '-54']], fill = async side => { for (const [i, [k, v]] of LAST.entries()) await row(side, i, k, v); await until(() => $('#ri-out .ri-t')); };
  await click('[data-ri="new"]'); await pick('torid'); await click('[data-ri="new"]'); await row('a', 0, 'critical_chance', '1699'); await row('a', 1, 'toxin_damage', '95.5'); await until(() => $('[data-ri="maybe"]')); assert.match(text('[data-ri="maybe"]'), /169\.9\?/); await click('[data-ri="maybe"]'); assert.equal($(f('a:v0')).value, '169.9', 'el punto perdido se corrige a un toque');
  await click('[data-ri="new"]'); assert.deepEqual([0, 1].flatMap(i => [$(f('a:k' + i)).value, $(f('a:v' + i)).value]), ['', '', '', ''], 'empezar en blanco borra lo escrito');
  await tab('mine'); await click(`[data-ri="cmp"][data-id="${id}"]`); for (const n of [1, 2, 3]) { await fill('b'); await click('[data-ri="take"][data-side="a"]'); assert.deepEqual([0, 1, 2, 3].map(i => $(f('b:k' + i)).value + $(f('b:v' + i)).value), ['', '', '', ''], `ciclo ${n}: el lado nuevo queda vacío`); }
  $('[data-ri="swap"]').focus(); await click('[data-ri="swap"]'); assert.equal(document.activeElement.dataset?.ri, 'swap', 'conserva el foco'); await click('[data-ri="swap"]');
  /* un Riven sin subir: se dice a qué rango se calcula */
  await fill('b'); const AT8 = en ? /already rank 8/ : /ya estuvieran a rango 8/; assert.ok(!AT8.test(text('#ri-out'))); await type(f('b:rank'), '0'); for (const [i, v] of ['11.3', '21.8', '11.2', '-6'].entries()) await type(f('b:v' + i), v); await until(() => AT8.test(text('#ri-out')));
  /* un Riven guardado nunca cambia de arma: ni al consultar otra, ni al cambiarla en su formulario */
  const kept = () => store.data.rivens.find(r => r.id === id)?.weapon, NEW = en ? 'New Riven' : 'Riven nuevo', MINE = en ? 'Your Riven' : 'Tu Riven', edit = async () => { await tab('mine'); await click(`[data-ri="edit"][data-id="${id}"]`); assert.equal(text('#ri-h-a'), MINE); };
  await edit(); await tab('weapon'); await pick('rubico'); await tab('check'); assert.equal(text('#ri-h-a'), NEW); assert.equal($(f('a:v0')).value, ''); await click('[data-ri="save"]'); assert.equal(kept(), 'torid');
  await edit(); await pick('boltor'); assert.equal(text('#ri-h-a'), NEW); assert.notEqual($(f('a:v0')).value, '', 'lo escrito se conserva'); await click('[data-ri="save"]'); assert.equal(kept(), 'torid'); store.data.rivens = store.data.rivens.filter(r => r.id === id); store.save();
  /* borrar y deshacer: sigue siendo el tuyo, sin duplicarse */
  await edit(); await tab('mine'); await click(`[data-ri="del"][data-id="${id}"]`); await tab('check'); assert.equal(text('#ri-h-a'), NEW); document.activeElement.blur(); await key('z', { ctrlKey: true }, document.body); assert.equal(kept(), 'torid'); await tab('check'); assert.equal(text('#ri-h-a'), MINE); await click('[data-ri="save"]'); assert.equal(store.data.rivens.length, 1, 'no se duplica');
  /* lectura: lo vacío o que no se entiende falta, y apaga el botón */
  const use = () => !$('[data-ri="use"]').disabled, scan = async (ocr, n) => { window.__fakeRivenOcr = ocr; await click('[data-ri="read"]'); await until(() => $$('.ri-read').length === n && !$('[data-ri="read"]').disabled); };
  await scan(OCR['en-rifle'].ocr, 1); await type('[data-r="0:polarity"]', 'madurai'); assert.ok(use()); const V0 = $('[data-r="0:v0"]').value, K1 = $('[data-r="0:k1"]').value;
  for (const bad of ['', '1o5.3']) { await type('[data-r="0:v0"]', bad); assert.equal($('[data-r="0:v0"]').value, ''); assert.ok(!use(), 'sin número no se usa'); await type('[data-r="0:v0"]', V0); assert.ok(use()); }
  await type('[data-r="0:k1"]', ''); assert.ok(!use() && $('[data-r="0:k1"]').value === ''); await type('[data-r="0:k1"]', K1); assert.ok(use()); await type('[data-r="0:weapon"]', ''); assert.ok(!use() && $('[data-r="0:weapon"]').value === ''); await type('[data-r="0:weapon"]', 'braton'); assert.ok(use());
  $('[data-ri="noread"]').focus(); await click('[data-ri="noread"]'); assert.equal(document.activeElement.dataset?.ri, 'read', 'conserva el foco');
  /* dos cartas de armas distintas: no se comparan; se corrige o se usa solo una */
  await tab('compare'); await scan(OCR['en-ciclo'].ocr.map(p => p.map(l => (l[0].startsWith('Rubico Croni') ? ['Boltor Croni-hexatox', ...l.slice(1)] : l))), 2); await type('[data-r="0:polarity"]', 'vazarin'); assert.ok(!use()); assert.match(text('.ri-reads'), en ? /not for the same weapon/ : /no son de la misma arma/); const arms = $$('[data-r$=":weapon"]').map(e => e.value); assert.deepEqual([...arms].sort(), ['boltor', 'rubico']);
  await click('[data-ri="only"][data-c="1"]'); assert.equal($$('.ri-read').length, 1); assert.equal($('[data-r="0:weapon"]').value, arms[1]); assert.ok(use()); assert.equal($('#ri-t-check').getAttribute('aria-selected'), 'true');
  /* sin los ciclos no se adivina cuál es el anterior: lo dices tú */
  await tab('compare'); await scan(OCR['en-ciclo'].ocr.map(p => p.filter(l => !/^C 1\d/.test(l[0]))), 2); await type('[data-r="0:polarity"]', 'vazarin'); assert.ok(!use()); assert.match(text('.ri-reads'), en ? /not known which/ : /No se sabe cuál/); const right = $('[data-r="1:v0"]').value;
  await click('[data-ri="old"][data-c="1"]'); assert.ok(use()); assert.equal($('[data-ri="old"][data-c="1"]').getAttribute('aria-pressed'), 'true'); await click('[data-ri="use"]'); await until(() => $('.ri-t')); assert.equal($(f('a:v0')).value, right, 'el que elegiste queda como anterior'); delete window.__fakeRivenOcr;

  /* Market: bajo demanda, precio honesto, mensaje y enlace seguros; sin red lo dice */
  const { watch } = await import('../../app/js/riven-watch.js'), room = watch.adsRoom; watch.adsRoom = () => true;   // aquí se busca más que en un minuto de verdad; el tope se prueba en zz-revision
  asked.length = 0; await tab('mine'); await click(`[data-ri="sell"][data-id="${id}"]`); await until(() => $('#ri-ads') && !$('#ri-ads .af-skel'));
  if (state === 'sinred') { assert.ok($('#ri-ads .ri-warn')); assert.ok(!$('.ri-ad')); }
  else {
    await until(() => $$('.ri-ad').length >= 8 && !$('[data-ri="again"]').disabled); assert.ok(asked.length <= 6 && asked[0].includes('weapon_url_name=torid'), asked.join('\n')); assert.ok(!$('#rivens img[src="x"]')); assert.match($('.ri-range').textContent, /\d+ – \d+/); assert.ok($$('.ri-ad .ri-let').length >= 30);
    await click('[data-ri="whisper"]'); assert.match(sent.at(-1), /^\/w Tenno\d Hi! I want to buy your riven: "Torid visi-critatox" for \d+ platinum\. \(warframe\.market\)$/);
    await click('.ri-ad a[data-wfm]'); assert.match(opened.at(-1), /^https:\/\/warframe\.market\/auction\/[0-9a-f]{24}$/); await click('#ri-ads > .ri-acts a[data-wfm]'); assert.match(opened.at(-1), /^https:\/\/warframe\.market\/auctions\/search\?type=riven&weapon_url_name=torid&positive_stats=/);
    const n = $$('.ri-ad').length; await type('#ri-on', true); assert.ok($$('.ri-ad').length < n); await type('#ri-on', false); await type('#ri-order', 'price'); const was = asked.length; await tab('weapon'); await tab('market'); assert.equal(asked.length, was, 'lo reciente no se vuelve a pedir');
    const mineNow = JSON.stringify(store.data.rivens); await click('[data-ri="adcmp"]'); assert.equal($(f('b:k0')).value, 'critical_chance'); await until(() => $('.ri-t'));
    assert.equal($('#ri-h-b').textContent, en ? 'The listed one' : 'El del anuncio'); assert.ok(!$('[data-ri="take"]') && !$('[data-ri="swap"]'), 'el de un anuncio no se guarda como tuyo'); assert.equal(JSON.stringify(store.data.rivens), mineNow); await click('[data-ri="tocmp"]'); assert.ok($('[data-ri="swap"]') && $(f('b:v0')).value === ''); await tab('market'); await click('[data-ri="adcmp"]'); await click('[data-ri="ads"]'); assert.equal($('#ri-t-market').getAttribute('aria-selected'), 'true'); assert.match($('.ri-who').textContent, en ? /Rank 8 of 8/ : /Rango 8 de 8/); await click('[data-want="best"]'); await until(() => !$('[data-ri="again"]').disabled); await click('[data-want="any"]'); await until(() => $('.ri-ad')); await pick('boltor'); await until(() => $('#ri-ads .empty'));
  }
  watch.adsRoom = room;

  /* poner en una build: nueva y otra vez; la carta sigue siendo la misma */
  await tab('mine'); await click(`[data-ri="put"][data-id="${id}"]`); assert.ok($('#ri-dlg').open); await click('#ri-dlg [data-ri="newbuild"]'); await until(() => $('#view-builds').classList.contains('active') && $('.bd-slot.filled'));
  const b = store.data.builds[0]; assert.ok(b.slots.some(s => s.mod === 'riven:' + id) && b.rivens[id]); await until(() => $('.bd-slot.filled .bm-fxs')?.textContent.length > 8);
  /* el editor de la build califica en su sitio */
  await click($$('[data-riv]')[0]); await until(() => $('#bd-dlg').open && $('[data-room="riven-rate"] .ring')); assert.ok(!$('[data-room="riven-rate"]').hidden); $('#bd-dlg').close(); await wait(20); await click('#build-back');
  await go('rivens'); await click(`[data-ri="put"][data-id="${id}"]`); await click('#ri-dlg [data-ri="inbuild"]'); await until(() => $('#view-builds').classList.contains('active')); await click('#build-back');
  /* cambiarlo aquí lo cambia en la build */
  await go('rivens'); await click(`[data-ri="edit"][data-id="${id}"]`); await type(f('a:v0'), '160'); await click('[data-ri="save"]'); assert.equal(store.data.builds[0].rivens[id].pos[0].v, 160);
  await tab('mine'); await click(`[data-ri="del"][data-id="${id}"]`); assert.equal(store.data.rivens.length, 0); assert.ok(store.data.builds[0].rivens[id], 'la build lo conserva');

  /* buscador, ayuda y atajo apagado */
  await click('#finder-open'); await type('#fd-q', en ? 'compare two' : 'comparar dos'); await click('#fd-list .fd-row'); assert.ok($('#view-rivens').classList.contains('active') && $('#ri-t-compare').getAttribute('aria-selected') === 'true');
  await key('ArrowRight', {}, $('#ri-t-compare')); assert.equal($('#ri-t-weapon').getAttribute('aria-selected'), 'true'); assert.equal(document.activeElement.id, 'ri-t-weapon');
  await go('settings'); assert.ok(!$('#riven-key-on').checked && $('#riven-key-on').disabled && $('#riven-key-note').textContent.length > 20); assert.equal(store.setting('rivenKey'), undefined);
  /* con el programa: se enciende, avisa si otro lo usa y nunca queda encendido sin funcionar; al usarlo se lee y se espera tu confirmación */
  const R = await import('../../app/js/rivens.js'), keys = [];
  window.__fakeRivenKey = async c => { keys.push(c); if (c === 'Ctrl+Alt+V') throw new Error('Otro programa ya usa ese atajo'); };
  R.bindKey(); assert.deepEqual(keys, [], 'apagado no se registra nada');
  await type('#riven-key-on', true); assert.equal(keys.at(-1), 'Ctrl+Alt+R'); assert.deepEqual(store.setting('rivenKey'), { on: true, combo: 'Ctrl+Alt+R' });
  await type('#riven-key', 'Ctrl+Alt+V'); assert.ok(!$('#riven-key-on').checked); assert.equal(store.setting('rivenKey').on, false); assert.equal(keys.at(-1), ''); assert.match($('#riven-key-note').textContent, en ? /Another program/ : /Otro programa/);
  store.setSetting('rivenKey', undefined); window.__fakeRivenKey = undefined;
  await go('rivens'); const inList = JSON.stringify(store.data.rivens); window.__fakeRivenOcr = OCR['en-rifle'].ocr;
  await R.readScreen({ key: true }); assert.equal($$('.ri-read').length, 1); assert.equal(JSON.stringify(store.data.rivens), inList, 'leer no guarda nada'); await click('[data-ri="noread"]'); window.__fakeRivenOcr = undefined;
  store.data.builds = JSON.parse(keepB); store.data.rivens = JSON.parse(keepR) ?? undefined; if (!store.data.rivens) delete store.data.rivens; store.save(); clip.writeText = write; window.open = open;
};
