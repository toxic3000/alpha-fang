// Market: abrir sin configurar nada, buscar con el teclado, ficha por rango, copiar mensaje, set o piezas y tus listas.
export const offline = true;
export default async ({ window, document, lang, state, go, click, type, key, until, check, assert, $, $$ }) => {
  const en = lang === 'en', q = '#mk-q', copied = [];
  window.navigator.clipboard.writeText = async s => { copied.push(s); };
  await go('market');
  assert.equal($('#view-market .mk-home').dataset.wfm, '', 'falta el botón a Warframe Market');
  if (state === 'sinred') {
    await until(() => $('#market .mk-fail'));   // dice qué pasó y deja el botón para abrir el sitio
    assert.ok($('#market .mk-fail a[data-wfm]') && $('#market [data-retry]'));
  assert.ok($('#market').textContent.trim().length > 200, 'la pantalla no debe quedar vacía');
    await type(q, 'serration'); await until(() => $('#mk-results a[data-wfm]')); await key('Escape', {}, $(q));
    return click('#market [data-retry]');
  }
  await until(() => $$('#mk-hot [data-open]').length >= 3);
  assert.ok($$('#mk-hot [data-open]').some(b => /\d+ pl/.test(b.textContent)));

  // Buscador: con el teclado, en los dos idiomas y también lo que no está en el catálogo.
  await type(q, en ? 'mag prime' : 'chasis mag'); await until(() => $('#mk-results [role="option"]'));
  assert.equal($(q).getAttribute('aria-expanded'), 'true');
  assert.ok($('#' + $(q).getAttribute('aria-activedescendant')), 'no apunta a la opción elegida');
  await key('ArrowDown', {}, $(q)); await key('ArrowUp', {}, $(q));
  await type(q, 'sierra'); await until(() => $('#mk-results [data-open="serration"]'));   // el nombre en español sirve también en inglés
  await type(q, 'ayatan orta'); await until(() => $('#mk-results [data-open="ayatan_orta_sculpture"]'));
  await type(q, 'zzzzz'); await until(() => $('#mk-results a[data-wfm=""]'));
  await key('Escape', {}, $(q)); assert.ok($('#mk-results').hidden);

  // Un set: la ficha abre dentro de la app.
  await type(q, 'mag prime'); await until(() => $('#mk-results [data-open="mag_prime_set"]')); await key('Enter', {}, $(q));
  await until(() => $('.mk-of li') && /45|\d/.test($('#mk-verdict')?.textContent || '') && !/Sumando|Adding/.test($('#mk-verdict').textContent), 9000);
  assert.equal($('#mk-title').textContent, 'Mag Prime Set');
  assert.ok($('.mk-acts a[data-wfm="mag_prime_set"]'));
  assert.equal($$('#mk-set .mk-row').length, 5, 'el set y sus 4 piezas');
  assert.ok($('#mk-chart svg polyline'), 'falta la gráfica');
  await click('.mk-of [data-copy]');
  assert.match(copied.at(-1), /^\/w Jugador\d+ Hi! I want to buy: "Mag Prime Set" for \d+ platinum\. \(warframe\.market\)$/);
  await click('[data-range="48hours"]');
  await click('#mk-set [data-open="mag_prime_chassis_blueprint"]'); assert.ok($('#mk-back')); await click('#mk-back');
  assert.equal($('#mk-title').textContent, 'Mag Prime Set', 'volver regresa a la ficha anterior');

  // Un mod: los rangos no se mezclan.
  await type(q, 'serration'); await until(() => $('#mk-results [data-open="serration"]')); await key('Enter', {}, $(q)); await until(() => $('.mk-of li'));
  const sell = () => Number($('#mk-facts b').textContent.replace(/\D/g, ''));
  const zero = sell(); assert.ok(zero > 0);
  await click('[data-rank="max"]'); assert.ok(sell() > zero, 'el rango máximo cuesta más en estos datos');
  await click('.mk-two section:nth-child(2) [data-copy]');
  assert.match(copied.at(-1), /I want to sell: "Serration \(rank 10\)" for \d+ platinum/);
  await click('.mk-acts [data-watch]'); await click('.mk-acts [data-spare]');
  await click('[data-rank="all"]'); assert.ok($$('.mk-by[open] tbody tr').length >= 2, 'falta la tabla por rango');
  assert.equal(sell(), zero, '«Todos» no debe mezclar rangos');
  await click('#mk-offline'); await click('[data-rank="0"]');
  assert.ok(!$('#view-market').innerHTML.includes('atragraph pl')); check();

  // De vuelta: lo que seguí y lo que me sobra quedó con su rango.
  await click('.nav-btn[data-view="market"]');
  assert.ok($('[data-wrow="serration@10"]') && $('[data-row="serration@10"]'), 'no se guardó el rango');
  assert.match($('[data-wrow="serration@10"]').textContent, en ? /rank 10/ : /rango 10/);
  await until(() => /\d|—/.test($('#mk-total').textContent), 9000);   // «—»: nadie vende ninguno, no se inventa un total
  if (state === 'ejemplo') { await until(() => /\d/.test($('#mk-goals .mk-sell')?.textContent || ''), 9000); assert.ok($('[data-row="lex_prime_barrel"]') && $('[data-wrow="rhino_prime_set"]'), 'se perdió lo que ya había'); }
  await click('[data-row="serration@10"] [data-qty="-1"]'); assert.ok(!$('[data-row="serration@10"]'));
  await click('[data-wrow="serration@10"] [data-watch]'); assert.ok(!$('[data-wrow="serration@10"]'));

  // Desde el Arsenal: «Ver vendedores» trae a la ficha de Market.
  await go('arsenal'); await type('#q', 'rhino prime'); await click('#grid .card'); await until(() => $('#price [data-dmarket]'));
  await click('#price [data-dmarket]'); await until(() => $('#view-market.active .mk-of li')); assert.equal($('#mk-title').textContent, 'Rhino Prime Set');
  await click('.nav-btn[data-view="market"]'); await go('arsenal'); await type('#q', '');
};
