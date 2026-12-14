// Precios de warframe.market (solo lectura, respetando su límite de ~3 consultas por segundo).
import { wfm, cache } from './net.js';

const DAY = 864e5, TEN_MIN = 6e5;
let index = null;          // gameRef/nombre -> slug
let queue = Promise.resolve();
const memo = new Map();

async function loadIndex() {
  if (index) return index;
  let list = cache.get('af.wfm.items', DAY);
  if (!list) {
    const r = await wfm('v2/items');
    list = r.data.map(i => [i.gameRef || '', i.i18n?.en?.name || '', i.slug]);
    cache.set('af.wfm.items', list);
  }
  index = new Map();
  for (const [ref, name, slug] of list) {
    if (ref) index.set(ref, slug);
    index.set('n:' + name.toLowerCase(), slug);
  }
  return index;
}

/** Busca el slug de un objeto del catálogo o de una de sus piezas. */
export async function slugFor(uniqueName, name) {
  const idx = await loadIndex();
  return idx.get(uniqueName)
    || idx.get(uniqueName.replace(/Component$/, 'Blueprint'))
    || idx.get('n:' + name.toLowerCase())
    || idx.get('n:' + (name + ' set').toLowerCase())
    || idx.get('n:' + (name + ' blueprint').toLowerCase())
    || null;
}

// Las consultas van en fila, con 350 ms entre una y otra.
function throttled(fn) {
  const run = queue.then(fn);
  queue = run.catch(() => {}).then(() => new Promise(r => setTimeout(r, 350)));
  return run;
}

/** Precio de venta más bajo de jugadores en línea y mejor oferta de compra. */
export async function priceOf(slug) {
  const key = 'af.wfm.p.' + slug;
  const hit = memo.get(slug) || cache.get(key, TEN_MIN);
  if (hit) return hit;
  const r = await throttled(() => wfm('v2/orders/item/' + slug + '/top'));
  const online = o => o.user?.status === 'ingame' || o.user?.status === 'online';
  const sell = (r.data.sell || []).filter(online).map(o => o.platinum).sort((a, b) => a - b);
  const buy = (r.data.buy || []).filter(online).map(o => o.platinum).sort((a, b) => b - a);
  const p = { sell: sell[0] ?? null, buy: buy[0] ?? null, n: sell.length, slug };
  memo.set(slug, p);
  cache.set(key, p);
  return p;
}

export const marketUrl = slug => 'https://warframe.market/items/' + slug;
