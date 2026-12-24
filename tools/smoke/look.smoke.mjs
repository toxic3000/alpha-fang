// Lenguaje visual: iconos en su lugar, nivel de efectos y lo que ya estaba guardado.
export const offline = true;
export const seed = data => { data.look = { theme: 'kuva', motion: false, glow: 20 }; };   // como lo dejó una versión anterior: sin animaciones y sin nivel
export default async ({ window, document, state, go, click, type, wait, assert, $, $$ }) => {
  const root = document.documentElement.classList, saved = () => JSON.parse(window.localStorage.getItem('alphafang.v1')).look;
  for (const b of $$('.nav-btn')) { assert.ok(b.querySelector('.ico > svg.ic'), 'menú sin icono: ' + b.dataset.view); assert.ok([...b.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()), 'menú sin texto'); }
  for (const el of $$('[data-ico]')) assert.ok(el.querySelector('svg'), 'sin icono: ' + el.dataset.ico);
  for (const v of $$('.view')) assert.ok(v.querySelector('.view-head .sec-t > h1') && v.querySelector('.view-head .hint')?.textContent.trim(), 'encabezado incompleto: ' + v.id);
  for (const el of $$('#home .h-ico')) assert.ok(el.querySelector('svg'), 'sugerencia sin icono: ' + el.textContent);

  await go('settings');
  if (state === 'ejemplo') {   // el recorrido general cambia el tema; lo demás sigue como se guardó
    assert.equal(saved().glow, 20, 'se perdió lo guardado en Apariencia');
    if (saved().fx == null) { assert.equal($('#c-fx').value, 'off', 'sin animaciones ya no se respeta'); assert.ok(root.contains('no-motion')); }
  }
  for (const [fx, motion] of [['full', true], ['soft', true], ['off', false]]) {
    await type('#c-fx', fx);
    assert.deepEqual([root.contains('fx-' + fx), root.contains('no-motion'), saved().fx, saved().motion], [true, !motion, fx, motion]);
    assert.ok($('#c-fx-note').textContent.trim());
  }
  await click('#c-reset');
  assert.equal(saved().fx, 'off', 'volver al tema original cambió el nivel de efectos');
  await type('#c-fx', 'full');

  // La entrada se pone al cambiar de sección, se quita sola y no sale sin foco.
  root.toggle('away', false); $('.nav-btn[data-view="arsenal"]').click();
  assert.ok($('#view-arsenal').classList.contains('af-enter'), 'la sección no entra');
  await wait(900); assert.ok(!$('.af-enter'), 'la entrada se quedó puesta');
  root.toggle('away', true); $('.nav-btn[data-view="goals"]').click(); assert.ok(!$('.af-enter'), 'se mueve sin foco'); root.toggle('away', false);
  await wait();

  await click('#finder-open'); await type('#fd-q', document.documentElement.lang === 'en' ? 'arsenal' : 'fundic');
  for (const el of $$('#fd-list .fd-row > i')) assert.ok(el.querySelector('svg'), 'buscador sin icono: ' + el.textContent);
};
