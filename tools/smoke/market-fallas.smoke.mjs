// Market cuando algo falla o viene raro: no afirma lo que no sabe, no mezcla esculturas Ayatan y no pierde el foco del teclado.
const user = (ingameName, status = 'ingame') => ({ ingameName, reputation: 1, status });
const star = (type, platinum, amberStars, cyanStars, k) => ({ type, platinum, quantity: 1, perTrade: 1, amberStars, cyanStars, visible: true, user: user('Ayatan' + k) });
// Lo que contestó warframe.market el 23-dic-2026: vacía desde 2 pl, llena desde 4 pl y una sola compra, de llena, a 3 pl.
const ORTA = [star('sell', 2, 0, 0, 1), star('sell', 4, 1, 3, 2), star('buy', 3, 1, 3, 3)];
const day = (n, median, amber_stars, cyan_stars) => ({ datetime: new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + 'T00:00:00.000+00:00', median, wa_price: median, min_price: median, max_price: median, volume: 2, amber_stars, cyan_stars });
const BAD = '\'"><img src=x data-pwn=1>';
export const fixtures = {
  '/wfm/v2/orders/item/ayatan_orta_sculpture': { data: ORTA },
  '/wfm/v1/items/ayatan_orta_sculpture/statistics': { payload: { statistics_closed: { '48hours': [], '90days': [0, 1, 2].flatMap(n => [day(n, 5, 1, 3), day(n, 2, 0, 0)]) } } },
  '/wfm/v2/item/burston_prime_set/set': { data: { items: [{ slug: 'burston_prime_set', setRoot: true }, { slug: 'burston_prime_barrel', quantityInSet: BAD, ducats: BAD }, { slug: 'mal' + BAD, ducats: 5 }] } },
};
export const seed = (d, { catalog }) => {   // metas de sobra para que salga «Ver las N»
  for (const n of ['Lex Prime', 'Burston Prime']) d.items[catalog.items.find(i => i.n === n).u] = { st: 'want', parts: {} };
};
export default async ({ document, lang, state, go, click, type, key, wait, until, assert, $, $$ }) => {
  const en = lang === 'en', real = globalThis.fetch, q = '#mk-q', copied = [], { store } = await import('../../app/js/store.js');
  const keep = structuredClone({ watch: store.data.watch, spare: store.data.spare }), txt = s => $(s).textContent.replace(/\s+/g, ' ').trim();
  let fail = [];   // rutas que contestan 503
  globalThis.fetch = async (u, o) => (fail.some(x => String(u).includes(x)) ? new Response('{}', { status: 503 }) : real(u, o));
  navigator.clipboard.writeText = async s => { copied.push(s); };
  const toast = () => $('#toast').textContent, home = async () => { if (!$('#view-market.active')) await go('market'); await click('.nav-btn[data-view="market"]'); };
  const open = async (text, slug) => { await type(q, text); await until(() => $(`#mk-results [data-open="${slug}"]`)); await click(`#mk-results [data-open="${slug}"]`); await until(() => $('.mk-of li') || $('#mk-offers .mk-fail')); };
  const facts = () => $$('#mk-facts b').slice(0, 2).map(b => b.textContent);
  try {
    /* Ayatan: vacía y llena por separado */
    await go('market'); await open('ayatan orta', 'ayatan_orta_sculpture');
    assert.equal(document.activeElement.id, 'mk-title', 'al abrir una ficha el foco va a su título');
    assert.deepEqual(facts(), ['2 pl', '—'], 'la vacía no lleva la compra de una llena');
    await until(() => $('#mk-chart polyline'));
    const xs = $('#mk-chart polyline').getAttribute('points').split(' ').map(p => p.split(',')[0]);
    assert.equal(new Set(xs).size, xs.length, 'un punto por día');
    await click('[data-sub="full"]'); assert.deepEqual(facts(), ['4 pl', '3 pl']);
    await click('.mk-of [data-copy]'); assert.match(copied.at(-1), /"Ayatan Orta Sculpture \(filled\)" for 4 platinum/);
    await click('[data-sub=""]'); assert.match(txt('.mk-of li:nth-child(2) .mk-det'), en ? /Filled/ : /Llena/);

    /* el nombre en español sale del catálogo si la ruta del sitio es otra */
    await type(q, 'adaptación'); await until(() => $('#mk-results [data-open="adaptation"]'));
    assert.equal(txt('#mk-results [data-open="adaptation"] b'), en ? 'Adaptation' : 'Adaptación'); await key('Escape', {}, $(q)); await type(q, '');

    /* set o piezas: que falle una consulta no es que nadie venda */
    fail = ['mag_prime_chassis_blueprint/top']; await open('mag prime', 'mag_prime_set');
    const verdict = async () => { await until(() => $('#mk-verdict') && !/Sumando|Adding/.test($('#mk-verdict').textContent), 9000); return txt('#mk-verdict'); };
    assert.match(await verdict(), en ? /could not check the price of every part/ : /no se pudo consultar ahora el precio de todas las piezas/);
    fail = [];
    await open('burston prime set', 'burston_prime_set'); await verdict();
    assert.ok(!$('[data-pwn]'), 'los ducados de la red no meten HTML'); assert.equal($$('#mk-set .mk-row').length, 2);

    /* avisos: nombre y variante por separado */
    await open('serration', 'serration'); await click('[data-rank="max"]'); await click('.mk-acts [data-watch]');
    await go('world'); await click('[data-wtab="alarms"]'); assert.ok(!$('#alarms').hidden && $('#world').hidden);
    const row = $('[data-al-price="serration@10"]').closest('label').querySelector('span').textContent;
    assert.equal(row, en ? 'Serration · rank 10' : 'Sierra · rango 10');
    await click('[data-wtab="now"]'); assert.ok($('#alarms').hidden && !$('#world').hidden);

    /* pantalla inicial: retirados, listas dañadas, sin precios y qué dice el aviso */
    store.data.watch = [{ slug: 'mag_prime_set' }, { slug: 'ya_no_existe', n: 'Cosa vieja', img: null }];
    store.data.spare = [{ slug: 'primed_continuity', n: 'Primed Continuity', img: null, q: 1 }];
    fail = ['/top']; await home();
    assert.equal($$('#mk-watch .mk-row').length, 2, 'una entrada sin nombre no deja Market sin dibujar');
    assert.equal(txt('[data-wrow="ya_no_existe"] .mk-sell'), en ? 'No longer listed' : 'Ya no está en el sitio');
    await until(() => /1/.test($('#mk-fast').textContent), 9000);
    assert.equal(txt('.mk-sum').replace(/ ?· ?/, ' · '), en ? 'Your spares are worth— · 1 without a price' : 'Lo que te sobra vale— · 1 sin precio');
    $('#toast').textContent = ''; await click('#mk-refresh'); await until(toast, 12000);
    assert.match(toast(), en ? /Could not refresh any price|not refreshed/ : /ningún precio|sin actualizar/);
    fail = [];
    $('#toast').textContent = ''; $('#mk-refresh').click(); await wait(100); await click('#mk-hot [data-open]'); await until(() => $('#mk-title')); await wait(900);
    assert.equal(toast(), '', 'si te vas a media actualización no se dice nada');
    await click('#mk-again'); await until(toast, 9000); assert.equal(toast(), en ? 'Prices refreshed' : 'Precios actualizados');

    /* el teclado no pierde su lugar */
    if (state === 'ejemplo') {
      await home(); await until(() => $('[data-long="goals"]')); $('[data-long="goals"]').focus(); await click('[data-long="goals"]');
      assert.equal(document.activeElement.dataset.long, 'goals', 'el foco sigue en «Ver las N»');
    }
    await go('arsenal'); await type('#q', 'rhino prime'); await click('#grid .card'); await until(() => $('#price [data-dmarket]'));
    $('#price [data-dmarket]').focus(); await click('#price [data-dmarket]'); await until(() => $('#mk-title'));
    assert.equal(document.activeElement.id, 'mk-title', 'desde el Arsenal el foco llega al título');
  } finally {
    globalThis.fetch = real; Object.assign(store.data, keep); store.save();
    await go('arsenal'); await type('#q', ''); await home(); await go('home');
  }
};
