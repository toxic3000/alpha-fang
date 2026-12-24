// Portada de Inicio, sus tarjetas con imagen y lo visual de Rutina, Qué sigue, Mi cuenta, Tu sesión, Tu avance, Prueba y mini.
import fs from 'node:fs';
export const offline = true;
export default async ({ state, go, click, until, assert, $, $$ }) => {
  const { coverOf } = await import('../../app/js/home.js'), { store } = await import('../../app/js/store.js');
  const cat = JSON.parse(fs.readFileSync(new URL('../../app/data/catalog.json', import.meta.url), 'utf8'));
  await click('[data-htab="home"]');
  // La portada sale siempre, con imagen, y es de algo tuyo si lo hay.
  await until(() => $('#home .h-cover:not([data-kind="start"])'));
  const cover = $('#home .h-cover');
  assert.match(cover.querySelector('.h-cover-img').src, /\/img\/.+\.(png|jpg)/); assert.ok(cover.querySelector('h2').textContent.trim());
  assert.equal(cover.dataset.kind === 'used', state === 'ejemplo', 'la portada no es del warframe más usado: ' + cover.dataset.kind);
  if (state === 'ejemplo') assert.equal(cover.querySelector('h2').textContent.trim(), 'Excalibur');
  const img = cover.querySelector('.h-cover-img'); await click('.nav-btn[data-view="home"]'); assert.equal($('#home .h-cover-img'), img, 'la imagen de la portada se vuelve a cargar');
  assert.equal($$('#home .h-tile').length, 4); for (const b of $$('#home .h-tile, #home .h-tip')) assert.ok(b.dataset.jump && b.querySelector('.ic'), 'sin icono o sin destino');
  assert.equal(!!$('#home [data-login]'), state !== 'ejemplo', 'la invitación a conectar tu cuenta');
  // El orden de la portada: usado, favorito, meta, sugerida.
  const kept = JSON.stringify(store.data), rhino = cat.items.find(i => i.n === 'Rhino Prime'), lex = cat.items.find(i => i.n === 'Lex Prime'), kind = () => { const c = coverOf(cat); return [c.kind, c.i.n]; };
  try {
    store.data.account = undefined; store.data.favs = [lex.u, rhino.u]; assert.deepEqual(kind(), ['fav', 'Rhino Prime']);
    store.data.favs = []; store.data.items = { [lex.u]: { st: 'want', parts: {} }, [rhino.u]: { st: 'want', parts: { [rhino.parts[0].u]: true } } }; assert.deepEqual(kind(), ['goal', 'Rhino Prime']);
    store.data.items = {}; assert.equal(kind()[0], 'next');
    store.data.account = { id: 'x', at: 1, xp: { [rhino.u]: 5, [lex.u]: 99 } }; assert.deepEqual(kind(), ['used', 'Rhino Prime']);
  } finally { store.data = JSON.parse(kept); }

  await click('[data-htab="session"]'); if ($('#session [data-plan="60"]')) await click('#session [data-plan="60"]');
  assert.equal($$('#session .ss-line i:not(.free)').length, $$('#session .ss-row').length); for (const r of $$('#session .ss-row label')) assert.ok(r.querySelector('.a-pic, .a-ico'), 'cosa del plan sin dibujo');
  // Un plan guardado por la versión anterior no trae imagen: se ve su icono.
  store.data.session = { t: Date.now(), min: 30, skip: [], ok: [], items: [{ id: 'farm:x', k: 'farm', w: 1, m: 20, jump: 'goals', t: 'Rhino', s: '', raw: true, own: true }] };
  await click('[data-htab="session"]'); assert.ok($('#session .ss-row .a-pic > .ic:only-child')); assert.equal($('#session .ss-row [data-ss-ok]').dataset.ssOk, 'farm:x');
  store.data.session = JSON.parse(kept).session; await click('[data-htab="progress"]');
  assert.equal($$('#progress .pg-cat .a-ring').length, 7); if (state === 'ejemplo') { assert.ok($('#progress .pg-got .af-card img')); assert.ok($('#progress .pg-chart linearGradient')); }
  await click('[data-htab="home"]');

  await go('routine'); for (const r of $$('#routine .rt-row')) assert.ok(r.querySelector('label > input[data-rt]') && r.querySelector('.a-ico .ic'), 'tarea sin icono');
  const n = () => $('#routine .a-ring').getAttribute('aria-label'), was = n(), id = $('#routine .rt-row:not(.done) input[data-rt]').dataset.rt;
  await click(`#routine [data-rt="${id}"]`); assert.notEqual(n(), was, 'el hexágono no avanza'); assert.ok($(`#routine [data-rt="${id}"]`).closest('.rt-row').classList.contains('done')); await click(`#routine [data-rt="${id}"]`); assert.equal(n(), was);

  await go('next'); await click('[data-ntab="get"]'); await until(() => $('#next .nx-top'));
  assert.equal($$('#next .nx-top').length, 1); for (const k of ['want', 'own', 'nohide']) assert.ok($(`#next .nx-top [data-${k}]`), k); assert.equal($$('#next .nx-path .ac-crest').length, 2);
  await click('[data-ntab="story"]'); assert.ok($('#next .rt-row .a-pic img'), 'las aventuras no muestran su warframe'); assert.ok($('#next [data-quest]')); await click('[data-ntab="get"]');

  await go('account'); if (state === 'ejemplo') { assert.ok($('#account .ac-fav img')); assert.ok($$('#account .ac-num').length && $$('#account .ac-num').every(x => x.querySelector('.ic'))); } else assert.ok($('#account [data-aclogin]'));
  await go('trial'); assert.ok($('#trial .tl-guide .a-ico')); assert.equal($$('#trial .tl-test .a-ico').length, 5);
  assert.ok(!/[✔✕★☆⚙🔒]/u.test(['home', 'session', 'routine', 'next', 'account'].map(x => $('#' + x).textContent).join('')), 'quedó un símbolo de texto');
  await click('#mini-open'); assert.ok($$('#mini .mn-box h2').every(h => h.querySelector('.ic'))); assert.ok(!/[★☆⚙]/u.test($('#mini').textContent)); await click('#mini [data-mn="full"]');
};
