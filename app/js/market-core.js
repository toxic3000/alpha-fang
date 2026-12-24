// Market: precios por variante (rango y subtipo), mensajes, set contra piezas y la fila de consultas.
// Sin pantalla ni red, para poder probarlo aparte.
//
// Una «ref» dice qué variante de un objeto: «serration» es la base (rango 0, normal), «serration@10» el rango 10,
// «axi_l4_relic@radiant» la radiante y «vitality@10.atragraph» las dos cosas. Lo guardado antes, que son slugs, es la base.

/* ---------- la lista de warframe.market ---------- */
export const SLUG = /^[a-z0-9_-]{1,120}$/;   // lo que no se vea así no es un objeto del sitio
/**
 * Un objeto de v2/items, con lo justo: s slug, r ruta del juego, n nombre, g etiquetas, m rango máximo, st subtipos, d ducados, v bóveda, th imagen.
 * Las esculturas Ayatan no traen subtipos sino estrellas (ay: [ámbar, cian] que caben): aquí son dos subtipos, vacía y llena.
 */
export function slim(i) {
  const e = i.i18n?.en || {}, o = { id: i.id, s: i.slug, r: i.gameRef || '', n: e.name || i.slug, g: i.tags || [] };
  if (i.maxRank > 0) o.m = Number(i.maxRank);
  if (i.subtypes?.length) o.st = i.subtypes;
  else if (i.maxAmberStars > 0 || i.maxCyanStars > 0) { o.ay = [Number(i.maxAmberStars) || 0, Number(i.maxCyanStars) || 0]; o.st = ['empty', 'full']; }
  if (i.ducats > 0) o.d = Number(i.ducats);
  if (i.vaulted) o.v = 1;
  if (e.thumb) o.th = e.thumb;
  return o;
}
// Lo primero que salga de esta lista es la variante más común: así cae en el juego.
const KINDS = [['set', 'Set'], ['relic', 'Reliquia'], ['riven_mod', 'Riven sin revelar'], ['arcane_enhancement', 'Arcano'], ['mod', 'Mod'], ['scene', 'Escena'], ['emote', 'Gesto'], ['imprint', 'Impronta'],
  ['arcane_helmet', 'Cosmético'], ['skin', 'Cosmético'], ['ayatan_sculpture', 'Escultura Ayatan'], ['ayatan_star', 'Estrella Ayatan'], ['lens', 'Lente'], ['fish', 'Pez'], ['gem', 'Gema'], ['key', 'Llave'],
  ['blueprint', 'Plano'], ['component', 'Pieza'], ['weapon', 'Arma']];
export const kindOf = it => KINDS.find(([t]) => it.g.includes(t))?.[1] || 'Objeto';
const HEAVY = { Set: 8, Mod: 2, Arcano: 2, Arma: 2, Reliquia: -4, Escena: -12, Gesto: -12, Impronta: -12, Cosmético: -8 };
/** Qué tan arriba sale en el buscador a igual parecido. */
export const weightOf = it => HEAVY[kindOf(it)] ?? 0;

/* ---------- variantes ---------- */
const BASE_SUB = ['intact', 'regular', 'unrevealed', 'blueprint', 'basic', 'small', 'empty'];
const SUBS = { intact: 'Intacta', exceptional: 'Excepcional', flawless: 'Impecable', radiant: 'Radiante', regular: 'Normal', atragraph: 'Atragraph', unrevealed: 'Sin revelar', revealed: 'Revelado',
  blueprint: 'Plano', crafted: 'Construido', basic: 'Básico', adorned: 'Adornado', magnificent: 'Magnífico', small: 'Chico', medium: 'Mediano', large: 'Grande', empty: 'Vacía', full: 'Llena', partial: 'A medio llenar' };
export const subLabel = s => SUBS[s] || String(s).replace(/_/g, ' ');
/** La variante de la que se da el precio si no eliges otra. null: el objeto no tiene rango o subtipo. */
export const baseOf = it => ({ rank: it?.m ? 0 : null, sub: it?.st ? BASE_SUB.find(s => it.st.includes(s)) || it.st[0] : null });
/** El subtipo de una orden o de un día de ventas. stars: [ámbar, cian] que trae puestas; si no se sabe, es la base. */
export function subOf(it, sub, stars) {
  if (!it?.ay || sub) return sub ?? baseOf(it).sub;
  if (!stars) return 'empty';
  return !stars[0] && !stars[1] ? 'empty' : stars[0] >= it.ay[0] && stars[1] >= it.ay[1] ? 'full' : 'partial';
}
const starsOf = (a, c) => (a == null && c == null ? null : [Number(a) || 0, Number(c) || 0]);
/** Lo que se le agrega a …/top para pedir una sola variante. */
export function topQuery(it, rank, sub) {
  const by = it?.ay ? it.ay.map((n, k) => n && `${['amberStars', 'cyanStars'][k]}=${sub === 'full' ? n : 0}`) : [it?.st && 'subtype=' + sub];
  const q = [it?.m && 'rank=' + rank, ...by].filter(Boolean).join('&');
  return q && '?' + q;
}
/** Ref → {slug, rank, sub}. Con el objeto, lo que falte se llena con su base. */
export function parseRef(ref, it) {
  const [slug, v] = String(ref ?? '').split('@'), b = baseOf(it), out = { slug, rank: b.rank, sub: b.sub };
  for (const p of (v || '').split('.')) if (/^\d+$/.test(p)) out.rank = +p; else if (p) out.sub = p;
  return out;
}
export function refOf(it, rank, sub) {
  const b = baseOf(it), v = [rank != null && rank !== b.rank ? rank : null, sub != null && sub !== b.sub ? sub : null].filter(x => x != null);
  return it.s + (v.length ? '@' + v.join('.') : '');
}
/** «rango 10», «Radiante»… Con `quiet`, la base no dice nada. */
export function variantLabel(it, rank, sub, quiet) {
  const b = baseOf(it);
  return [it?.m && rank != null && !(quiet && rank === b.rank) ? `rango ${rank}` : '', it?.st && sub && !(sub === b.sub && (quiet || sub === 'regular')) ? subLabel(sub) : ''].filter(Boolean).join(' · ');
}

/* ---------- órdenes ---------- */
/**
 * Una orden de la API, limpia. null si no sirve. Arcanos, reliquias y otros se ofrecen también por lote: ahí el
 * precio de la API es por todo el lote. p es siempre por unidad; tot, lo que se paga por las `k` del lote.
 */
export function cleanOrder(o) {
  const tot = Number(o?.platinum), k = Math.max(1, Math.floor(Number(o?.perTrade)) || 1), p = Math.round(tot / k * 10) / 10, name = String(o?.user?.ingameName ?? '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim();
  if (!(p > 0) || !name || o.visible === false || !['sell', 'buy'].includes(o.type)) return null;
  return { t: o.type, p, tot, k, q: Math.max(1, Number(o.quantity) || 1), r: o.rank ?? null, s: o.subtype ?? null, ...(starsOf(o.amberStars, o.cyanStars) && { a: starsOf(o.amberStars, o.cyanStars) }), name, st: o.user.status || 'offline', rep: Number(o.user.reputation) || 0, item: o.itemId };
}
export const cleanOrders = d => (Array.isArray(d) ? d : [...(d?.sell || []), ...(d?.buy || [])]).map(cleanOrder).filter(Boolean);
export const isOn = o => o.st === 'ingame' || o.st === 'online';
/** ¿Es de esta variante? rank o sub en null: de cualquiera. Una orden sin el dato es de la base. */
export function ofVariant(o, it, rank, sub) {
  const b = baseOf(it);
  return (rank == null || !it?.m || (o.r ?? b.rank) === rank) && (sub == null || !it?.st || subOf(it, o.s, o.a) === sub);
}
const AT = { ingame: 0, online: 1 };
/** Las que conviene ver primero: mejor precio, luego quien está en el juego, luego reputación. */
export const sorted = (list, type) => list.filter(o => o.t === type).sort((a, b) => (type === 'sell' ? a.p - b.p : b.p - a.p) || (AT[a.st] ?? 2) - (AT[b.st] ?? 2) || b.rep - a.rep);
/** Precio por unidad de una variante con quien está en línea: venta más baja, mejor compra, cuántos venden y las más baratas que se venden sueltas, con su cantidad. */
export function quote(orders, it, rank, sub) {
  const on = orders.filter(o => isOn(o) && ofVariant(o, it, rank, sub)), sell = sorted(on, 'sell'), buy = sorted(on, 'buy');
  return { sell: sell[0]?.p ?? null, buy: buy[0]?.p ?? null, n: sell.length, nb: buy.length, u: sell.filter(o => o.k === 1).slice(0, 5).map(o => [o.p, o.q]) };
}
/** Una línea por cada variante que alguien vende o compra ahora. */
export function breakdown(orders, it) {
  if (!it?.m && !it?.st) return [];
  const b = baseOf(it), seen = new Map();
  for (const o of orders) if (isOn(o)) { const rank = it.m ? o.r ?? b.rank : null, sub = it.st ? subOf(it, o.s, o.a) : null; seen.set(rank + '|' + sub, { rank, sub }); }
  const at = s => { const k = (it.st || []).indexOf(s); return k < 0 ? 99 : k; };
  return [...seen.values()].sort((a, c) => at(a.sub) - at(c.sub) || a.rank - c.rank).map(v => ({ ...v, ref: refOf(it, v.rank, v.sub), ...quote(orders, it, v.rank, v.sub) }));
}
/** Lo que cuestan `need` unidades comprando de la más barata a la más cara; null si no alcanzan. */
export function costOf(units, need = 1) {
  let left = need, sum = 0;
  for (const [p, q] of units || []) { const k = Math.min(left, q); sum += k * p; left -= k; if (!left) return sum; }
  return null;
}
/** ¿Set o piezas? costs: lo que cuesta cada pieza (null si nadie la vende). */
export function setOrParts(set, costs) {
  const missing = costs.filter(c => c == null).length, sum = missing ? null : costs.reduce((a, c) => a + c, 0);
  if (set == null || sum == null) return { best: null, sum, missing, diff: null };
  return { best: set < sum ? 'set' : sum < set ? 'parts' : 'same', sum, missing, diff: Math.abs(set - sum) };
}

const STARS = { empty: 'empty', full: 'filled' };
/** El mensaje que usa warframe.market, listo para el chat del juego. Siempre en inglés, como en el sitio. De una Ayatan dice si va vacía, llena o con cuáles estrellas. */
export function whisper(o, it) {
  const b = baseOf(it), v = it.ay ? STARS[subOf(it, o.s, o.a)] || `${o.a[0]} amber, ${o.a[1]} cyan` : [it.m ? `rank ${o.r ?? b.rank}` : '', it.st && (o.s ?? b.sub) !== 'regular' ? String(o.s ?? b.sub).replace(/_/g, ' ') : ''].filter(Boolean).join(', ');
  return `/w ${o.name} Hi! I want to ${o.t === 'sell' ? 'buy' : 'sell'}: ${o.k > 1 ? `${o.k} x ` : ''}"${it.n}${v ? ` (${v})` : ''}" for ${o.tot} platinum. (warframe.market)`;
}

/** Lo publicado hace unos minutos, junto por objeto y variante: primero lo que más se repite. */
export function hot(orders, byId, max = 8) {
  const by = new Map();
  for (const o of orders) {
    const it = byId.get(o.item);
    if (!it) continue;
    const b = baseOf(it), rank = it.m ? o.r ?? b.rank : null, sub = it.st ? subOf(it, o.s, o.a) : null, ref = refOf(it, rank, sub);
    if (sub === 'partial') continue;   // casi nadie las vende así y no tienen ficha propia
    const h = by.get(ref) || { ref, it, rank, sub, sells: 0, buys: 0, sell: null, buy: null };
    if (o.t === 'sell') { h.sells++; h.sell = Math.min(h.sell ?? Infinity, o.p); } else { h.buys++; h.buy = Math.max(h.buy ?? 0, o.p); }
    by.set(ref, h);
  }
  return [...by.values()].sort((a, b) => (b.sells + b.buys) - (a.sells + a.buys) || Math.max(b.sell || 0, b.buy || 0) - Math.max(a.sell || 0, a.buy || 0)).slice(0, max);
}

/* ---------- historial de ventas ---------- */
/** Ventas cerradas de una variante: [{t, p, lo, hi, v}], de la más vieja a la más nueva. range: '48hours' o '90days'. */
export function series(stats, range, it, rank, sub) {
  const b = baseOf(it), out = [];
  for (const x of stats?.statistics_closed?.[range] || []) {
    if (it?.m && rank != null && (x.mod_rank ?? b.rank) !== rank) continue;
    if (it?.st && sub != null && subOf(it, x.subtype, starsOf(x.amber_stars, x.cyan_stars)) !== sub) continue;
    const t = Date.parse(x.datetime), p = Number(x.median ?? x.wa_price);
    if (Number.isFinite(t) && p > 0) out.push({ t, p, lo: Number(x.min_price) || p, hi: Number(x.max_price) || p, v: Number(x.volume) || 0, w: Number(x.wa_price) || p });
  }
  return out.sort((a, c) => a.t - c.t);
}
/** Promedio pagado por unidad en los últimos `days` días y cuántas se vendieron. */
export function average(pts, days, now = Date.now()) {
  const l = pts.filter(x => x.t >= now - days * 864e5), n = l.reduce((a, x) => a + x.v, 0);
  return { n, p: n ? Math.round(l.reduce((a, x) => a + x.w * x.v, 0) / n) : null };
}

/* ---------- la fila de consultas ---------- */
export const GONE = 'cancelada';   // el error de una consulta cuya pantalla ya se cerró
/**
 * Una consulta a la vez y con `gap` ms entre el inicio de una y otra (350: menos de 3 por segundo).
 * add(clave, fn, alive, first): si ya está formada la misma, se comparte. Cuando le toca, si nadie sigue vivo no se hace.
 * first: va antes que lo demás que esté formado (la recompensa de una fisura no puede esperar).
 * Si el servidor dice «espera» (429), toda la fila espera y se intenta otra vez. Si ni así contesta, durante `rest` ms
 * lo que siga falla al instante, sin insistirle al servidor; solo lo urgente hace un intento.
 */
export function createQueue({ gap = 350, waits = [2000, 4000, 8000], rest: calm = 30000, sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), busy = e => /(status code|respondió) 429\b/.test(String(e?.message || e)) } = {}) {
  const jobs = [];
  let running = false, last = -Infinity, until = -Infinity, why = null;
  const live = j => j.who.some(f => !f || f());
  async function run() {
    running = true;
    while (jobs.length) {
      const j = jobs[0];
      let tries = 0;
      for (;;) {
        if (!live(j)) { jobs.shift(); j.no(new Error(GONE)); break; }
        const t = now(); if (last > t) last = t; if (until > t + calm) until = t + calm;   // atrasaron el reloj de la PC: nadie espera a una hora que ya no es
        const tired = now() < until;
        if (tired && !j.first) { jobs.shift(); j.no(why); break; }
        const rest = last + gap - now();
        if (rest > 0) { await sleep(rest); continue; }   // al despertar se mira otra vez si alguien lo espera
        last = now();
        try { const v = await j.fn(); until = -Infinity; jobs.shift(); j.yes(v); break; }
        catch (e) {
          const full = busy(e);
          if (full && (tired || tries >= waits.length)) { until = now() + calm; why = e; }
          if (!full || now() < until) { jobs.shift(); j.no(e); break; }
          await sleep(waits[tries++]);
        }
      }
    }
    running = false;
  }
  return {
    get size() { return jobs.length; },
    add(key, fn, alive, first = false) {
      // jobs[0] ya se está pidiendo: lo urgente va justo después, en el orden en que llegó.
      const put = j => { let k = 1; while (jobs[k]?.first) k++; if (jobs.length && j.first) jobs.splice(k, 0, j); else jobs.push(j); };
      const same = jobs.find(j => j.key === key);
      if (same) { same.who.push(alive); if (first && !same.first) { same.first = true; if (same !== jobs[0]) { jobs.splice(jobs.indexOf(same), 1); put(same); } } return same.p; }
      const j = { key, fn, who: [alive], first };
      j.p = new Promise((yes, no) => { j.yes = yes; j.no = no; });
      put(j);
      if (!running) run();
      return j.p;
    },
  };
}
