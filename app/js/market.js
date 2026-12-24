// Precios de warframe.market. Solo lectura: nunca publica, compra ni inicia sesión.
// Todo pasa por una sola fila que respeta su límite de 3 consultas por segundo (createQueue en market-core.js).
import { wfm, cache } from './net.js';
import { store } from './store.js';
import { kvGet, kvSet } from './catalog.js';
import * as core from './market-core.js';

const DAY = 864e5, MIN = 6e4;
/** ¿Se guardó hace menos de eso? Algo guardado «en el futuro» (la PC estaba adelantada) no cuenta como reciente. */
const young = (t, age) => { const d = Date.now() - t; return d >= 0 && d < age; };
const queue = core.createQueue();
/** alive: función que dice si la pantalla que lo pidió sigue abierta. first: va antes que lo demás. */
const ask = (path, alive, first) => queue.add(path, () => wfm(path), alive, first);

/* ---------- la lista completa de objetos ---------- */
const LIST = 'wfm.items.2';   // el número sube cuando slim() guarda algo nuevo, para no quedarse con una lista vieja
let index = null, items = new Map(), byId = new Map(), loading = null;

function useList(list) {
  index = new Map(); items = new Map(); byId = new Map();
  for (const it of list) {
    if (it.r) index.set(it.r, it.s);
    index.set('n:' + it.n.toLowerCase(), it.s);
    items.set(it.s, it); byId.set(it.id, it);
  }
}
async function download() {
  const r = await ask('v2/items', undefined, !index), list = (r?.data || []).filter(i => core.SLUG.test(i?.slug)).map(core.slim);   // sin lista no hay precios: va primero
  if (!list.length) throw new Error('lista vacía');
  useList(list);
  kvSet(LIST, { t: Date.now(), list }).catch(() => { /* sin IndexedDB: se pide otra vez al abrir */ });
}
async function load() {
  // Antes la lista y cada precio iban en localStorage, donde también viven tus datos: se libera ese espacio.
  try { for (const k of Object.keys(localStorage)) if (k === 'af.wfm.items' || k.startsWith('af.wfm.p.')) localStorage.removeItem(k); } catch { /* nada */ }
  const saved = await kvGet(LIST).catch(() => null);
  if (!saved?.list?.length) return download();
  useList(saved.list);
  if (!young(saved.t, DAY)) download().catch(() => { /* sigue la guardada */ });
}
/** Deja lista la lista de objetos. Sin internet sirve la última que se bajó. */
export function ensureIndex() {
  if (index) return Promise.resolve(index);
  if (!loading) { loading = load().then(() => index).finally(() => { loading = null; }); }
  return loading;
}
export const itemOf = ref => items.get(String(ref ?? '').split('@')[0]) || null;
export const itemById = () => byId;
export const allItems = () => [...items.values()];

/** Igual que slugFor, pero sin esperar: solo sirve después de ensureIndex(). */
export function slugSync(uniqueName, name) {
  if (!index) return null;
  const n = String(name || '').toLowerCase();
  return (uniqueName && (index.get(uniqueName) || index.get(uniqueName.replace(/Component$/, 'Blueprint'))))
    || (n && (index.get('n:' + n) || index.get(`n:${n} set`) || index.get(`n:${n} blueprint`)))
    || null;
}
/** Busca el slug de un objeto del catálogo o de una de sus piezas. */
export async function slugFor(uniqueName, name) { await ensureIndex(); return slugSync(uniqueName, name); }

/* ---------- precio de una variante ---------- */
const PRICES = 'af.wfm.prices', FRESH = 10 * MIN;
let quotes = cache.get(PRICES, 30 * DAY) || {};
const MOST = 1000;   // caben los de todas las reliquias y piezas prime, con lugar para lo demás
/** log false: una consulta de cientos (Planeador, Inventario) no llena tu historial con cosas que no sigues ni habías visto. */
function keep(ref, q, log = true) {
  const p = { ...q, slug: ref, t: Date.now() };
  delete quotes[ref]; quotes[ref] = p;   // el último siempre al final
  const ks = Object.keys(quotes);
  for (const k of ks.slice(0, Math.max(0, ks.length - MOST))) delete quotes[k];
  cache.set(PRICES, quotes);
  if (log || watched(ref) || store.data.prices?.[ref]) recordPrice(ref, p);
  return p;
}
/** El último precio que se vio, aunque ya no sea reciente: {sell, buy, t…} o null. No consulta nada. */
export const lastQuote = ref => quotes[ref] || null;

/**
 * Venta más baja de jugadores en línea y mejor oferta de compra, de una sola variante: la base (rango 0, intacta…)
 * o la que diga la ref («serration@10»). Nunca mezcla rangos ni subtipos. first: urgente, va antes que lo demás.
 * log: false si se piden muchos de una vez (ver keep).
 */
export async function priceOf(ref, fresh = false, alive, first, { log = true } = {}) {
  const hit = quotes[ref];
  if (!fresh && hit && young(hit.t, FRESH)) return hit;
  await ensureIndex();
  const it = itemOf(ref), v = core.parseRef(ref, it);
  const r = await ask(`v2/orders/item/${v.slug}/top${core.topQuery(it, v.rank, v.sub)}`, alive, first);
  return keep(ref, core.quote(core.cleanOrders(r?.data), it, v.rank, v.sub), log);
}

/* ---------- lo de la ficha: se guarda un rato en memoria ---------- */
const memo = new Map();
async function remember(key, age, fresh, get) {
  const hit = memo.get(key);
  if (!fresh && hit && young(hit.t, age)) return hit.d;
  const d = await get();
  memo.delete(key); memo.set(key, { t: Date.now(), d });
  if (memo.size > 40) memo.delete(memo.keys().next().value);
  return d;
}
/** Todas las órdenes de un objeto, con todos sus rangos y subtipos. */
export const ordersOf = (slug, fresh, alive) => remember('o:' + slug, 2 * MIN, fresh, async () => {
  const list = core.cleanOrders((await ask('v2/orders/item/' + slug, alive))?.data), it = itemOf(slug);
  if (it) for (const rank of new Set([core.baseOf(it).rank, it.m ?? null])) for (const sub of it.st || [null]) { const ref = core.refOf(it, rank, sub); if (ref === slug || watched(ref)) keep(ref, core.quote(list, it, rank, sub)); }
  return list;
});
/** Ventas cerradas de las últimas 48 horas y 90 días. */
export const statsOf = (slug, alive) => remember('s:' + slug, 60 * MIN, false, async () => (await ask(`v1/items/${slug}/statistics`, alive))?.payload || {});
/** El set al que pertenece y sus piezas: {root, parts: [{slug, q}]} o null si no es de un set. */
export const setOf = (slug, alive) => remember('g:' + slug, DAY, false, async () => {
  const l = ((await ask(`v2/item/${slug}/set`, alive))?.data?.items || []).filter(i => core.SLUG.test(i?.slug)), root = l.find(i => i.setRoot);
  return root && l.length > 1 ? { root: root.slug, parts: l.filter(i => i !== root).map(i => ({ slug: i.slug, q: Math.max(1, Math.floor(Number(i.quantityInSet)) || 1), d: Number(i.ducats) || 0 })) } : null;
});
/** Lo que se acaba de publicar en todo el sitio: {list, mins: de cuántos minutos}. */
export const recentOrders = (fresh, alive) => remember('recent', 2 * MIN, fresh, async () => {
  const raw = (await ask('v2/orders/recent', alive))?.data || [], ts = raw.map(o => Date.parse(o.createdAt)).filter(Number.isFinite);
  return { list: core.cleanOrders(raw), mins: ts.length ? Math.max(1, Math.round((Math.max(...ts) - Math.min(...ts)) / MIN)) : null };
});

/* ---------- anuncios de Rivens ---------- */
const ADS = 'wfm.rivens.1', ADS_MAX = 24;
export const FULL = 'sin turno';   // el error de una búsqueda que no se hizo porque ya no cabía en este minuto
let adsBook = null;
/**
 * Una búsqueda de Rivens (path de searchSteps, en riven-core.js) por la misma fila. → { data, t, old }
 * old: no se pudo consultar y es lo último guardado; why dice qué falló. Sin nada guardado, falla. Se guardan las últimas 24 búsquedas.
 * room: se llama justo antes de usar la red; si dice que no, falla con FULL sin consultar.
 */
export async function rivenAds(path, { alive, fresh = false, room } = {}) {
  adsBook ||= (await kvGet(ADS).catch(() => null)) || {};
  const hit = Object.hasOwn(adsBook, path) ? adsBook[path] : null;
  if (!fresh && hit && young(hit.t, 5 * MIN)) return { ...hit, old: false };
  if (room && !room()) throw new Error(FULL);
  try {
    const data = await ask(path, alive);
    if (!Array.isArray(data?.payload?.auctions)) throw new Error('respuesta rara de warframe.market');
    delete adsBook[path]; adsBook[path] = { data, t: Date.now() };
    for (const k of Object.keys(adsBook).slice(0, -ADS_MAX)) delete adsBook[k];
    kvSet(ADS, adsBook).catch(() => { /* sin IndexedDB: solo en memoria */ });
    return { ...adsBook[path], old: false };
  } catch (e) { if (e?.message === core.GONE || !hit) throw e; return { ...hit, old: true, why: String(e?.message || e) }; }
}

/* Historial de precios que vas viendo: un punto cada 15 min (o cuando cambia), 60 por objeto, 300 objetos.
   Si hay que hacer lugar, se va primero lo que ni sigues ni tienes de sobra. */
const GAP = 15 * MIN;
const watched = ref => [...(store.data.watch || []), ...(store.data.spare || [])].some(x => x.slug === ref);
function recordPrice(ref, p) {
  const all = { ...(store.data.prices || {}) };
  const pts = (Array.isArray(all[ref]) ? all[ref] : []).slice();
  const last = pts[pts.length - 1];
  if (last && Date.now() - last[0] < GAP && last[1] === p.sell && last[2] === p.buy) return;
  pts.push([Date.now(), p.sell, p.buy]);
  all[ref] = pts.slice(-60);
  const over = Object.keys(all).length - 300;
  if (over > 0) Object.keys(all).filter(k => !watched(k)).sort((a, b) => (all[a].at(-1)?.[0] || 0) - (all[b].at(-1)?.[0] || 0)).slice(0, over).forEach(k => delete all[k]);
  store.data.prices = all;
  store.save();
}
export const priceHistory = ref => store.data.prices?.[ref] || [];

export const marketUrl = ref => (ref ? 'https://warframe.market/items/' + String(ref).split('@')[0] : 'https://warframe.market/');
