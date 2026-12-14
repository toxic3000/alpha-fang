// Precios de warframe.market (solo lectura, respetando su límite de ~3 consultas por segundo).
import { wfm, cache } from './net.js';
import { store } from './store.js';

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

export const ensureIndex = loadIndex;

/** Igual que slugFor, pero sin esperar: solo sirve después de ensureIndex(). */
export function slugSync(uniqueName, name) {
  const idx = index;
  if (!idx) return null;
  return (uniqueName && (idx.get(uniqueName) || idx.get(uniqueName.replace(/Component$/, 'Blueprint'))))
    || idx.get('n:' + name.toLowerCase())
    || idx.get('n:' + (name + ' set').toLowerCase())
    || idx.get('n:' + (name + ' blueprint').toLowerCase())
    || null;
}

/** Busca el slug de un objeto del catálogo o de una de sus piezas. */
export async function slugFor(uniqueName, name) {
  const idx = await loadIndex();
  return (uniqueName && idx.get(uniqueName))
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
export async function priceOf(slug, fresh = false) {
  const key = 'af.wfm.p.' + slug;
  const hit = !fresh && (memo.get(slug) || cache.get(key, TEN_MIN));
  if (hit) return hit;
  const r = await throttled(() => wfm('v2/orders/item/' + slug + '/top'));
  const online = o => o.user?.status === 'ingame' || o.user?.status === 'online';
  const sell = (r.data.sell || []).filter(online).map(o => o.platinum).sort((a, b) => a - b);
  const buy = (r.data.buy || []).filter(online).map(o => o.platinum).sort((a, b) => b - a);
  const p = { sell: sell[0] ?? null, buy: buy[0] ?? null, n: sell.length, slug };
  memo.set(slug, p);
  cache.set(key, p);
  recordPrice(slug, p);
  return p;
}

/* Historial de precios que vas viendo: un punto cada 15 min (o cuando cambia), 60 por objeto, 150 objetos. */
const GAP = 15 * 6e4;
function recordPrice(slug, p) {
  const all = { ...(store.data.prices || {}) };
  const pts = (all[slug] || []).slice();
  const last = pts[pts.length - 1];
  if (last && Date.now() - last[0] < GAP && last[1] === p.sell && last[2] === p.buy) return;
  pts.push([Date.now(), p.sell, p.buy]);
  all[slug] = pts.slice(-60);
  const keys = Object.keys(all);
  if (keys.length > 150) keys.sort((a, b) => all[a].at(-1)[0] - all[b].at(-1)[0]).slice(0, keys.length - 150).forEach(k => delete all[k]);
  store.data.prices = all;
  store.save();
}
export const priceHistory = slug => store.data.prices?.[slug] || [];

export const marketUrl = slug => 'https://warframe.market/items/' + slug;
