// Inventario: todo lo que tienes en una sola vista. Sin pantalla ni red, para poder probarlo aparte (tools/inventory.test.mjs).
//
// DÓNDE VIVE CADA COSA (cada unidad está en un solo lugar, así nada se cuenta dos veces)
//   items[u].parts[p]   pieza marcada en un objeto. Si está en «Me falta», queda apartada para esa meta. En «Haciendo»
//                       o «Lo tengo» ya se gastó al construir y no cuenta.
//   stock[p]            piezas sueltas (nuevo)                    store.setQty('stock', p, n) · store.addQty('stock', p, ±n)
//   spare[]             lo que tienes para vender en Market       addSpare / setSpareQty de trade.js
//   res[u]              recursos (nuevo)                          store.setQty('res', u, n) · store.addQty('res', u, ±n)
//   mods[u], mods[u@r]  mods y arcanos, por rango (nuevo)         store.setQty('mods', modKey(u, rango), n)
//   relics + relicRef   total y cuántas de ellas están refinadas  store.relicSplit(n) · setRelicRef(n, 0..3, cuántas) · refineRelic(n, 1..3, cuántas)
//
// ENTRADA (ctx), igual para todas:
//   items    catalog.items            relics  catalog.relics
//   data     store.data               coll    data/collection.json ({pieces, nodes, credits}); null si no cargó
//   slug     (ruta, nombreEnInglés) => slug o null      slugSync de market.js. Opcional: sin la lista del sitio se usa coll
//   wfm      slug => {d: ducados, m, st, g…} o null     itemOf de market.js. Opcional: gana a coll, que es de cuando salió la app
//   mods     [{u, n, en, alt, img, max, arc}] mods y arcanos que existen (modList de inventory.js). Opcional
//   part     ruta del premio de una reliquia => ruta de la pieza   rewardTarget de relics.js. Opcional
//   es       true: los nombres de coll.res van en español
//   quote    ref => {sell, buy, t} o null               lastQuote de market.js. Opcional: el último precio VISTO; aquí no se consulta nada
//
// SALIDA
//   inventory(ctx, {all}) → fila[]      all: también lo que tienes en 0 (para buscar qué agregar)
//     fila común: { k, id, u, n, en, img, q, ref, duc, pl }
//       k     'part' pieza · 'res' recurso · 'relic' reliquia · 'mod' mod o arcano · 'other' lo demás de tu lista de venta (sets, mods, arcanos)
//       id    única: 'part:<ruta>', 'res:<ruta>', 'relic:<nombre>', 'other:<ref>'
//       q     cuántas tienes en total    ref  para precios y Market (null: no se comercia o no se sabe)    duc  ducados de una (0: no da)
//       pl    null (nunca se consultó) o { p: platino de una, by: 'sell' | 'buy', t: cuándo se vio }; p null: se consultó y nadie la vende ni compra
//     'part' agrega: { prime, of: [{i, q}] objetos que la llevan, held: apartadas en metas,
//       marked: marcadas en objetos que no tienes ni son meta, stock, spare, refs: [refs de spare],
//       need: lo que aún piden tus metas, free: SOBRANTES REALES, short: lo que falta conseguir, unowned: [objetos que no tienes y no son meta] }
//       q = held + marked + stock + spare. free = marked + stock + spare − need (nunca menos de 0).
//     'res' agrega: { need, short, for: [{i, q}], shared }                 'relic' agrega: { split: [intactas, exc., imp., rad.], v, e, spare }
//       'relic'.free: intactas que no traen nada de lo que falta a tus metas · wants: [piezas de tus metas que trae]
//     'mod' agrega: { arc, max, alt, at: [{ rank, q, free, ref, pl }] de mayor a menor rango, free: repetidos (te quedas con uno, el de mayor rango) }
//     'relic'.spare: las que además pusiste a la venta en Market; se avisan aparte porque suelen ser las mismas.
//   resources(ctx)    → { list: [{u, n, en, img, have, need, short, for: [{i, q}], shared, each}], weapons: [{i, q, for, have}], goals: [{i, short: [{u, n, q}], ok}], credits, plan }
//       list: todos los recursos que piden tus metas (no los que ya marcaste). shared: lo piden dos metas o más.
//       each: aunque no alcance para todas, alcanza para cada una por separado. weapons: armas que se gastan al construir otra (have: la tienes).
//       goals[].ok: con lo que tienes alcanza en recursos para esa meta sola. plan: metas que salen TODAS con lo que tienes, en orden. credits: lo que cuesta construirlas.
//   coverGoals(ctx)   → [{ i, parts: [{u, n, q}], spare: [{u, n, q, ref}] }]   piezas que ya tienes sueltas y una meta está pidiendo.
//       parts → store.useStock(i.u, parts). spare: están en tu lista de venta; hay que quitarlas de ahí.
//   sets(ctx, filas?) → [{ i, n, free, total, got, miss: [{u, n, q}], weapons, ref, pl, duc, partsPl, best, diff }]
//       n: sets completos con todo lo que tienes · free: con puros sobrantes · miss: lo que falta para el siguiente · got/total: piezas de ese siguiente
//       weapons: armas que además pide construirlo (no van en el set que se vende) · best: 'set' | 'parts' | 'same' | null (falta algún precio) · diff: platino de diferencia
//   verdict(fila, rate) → { v, duc, pl, ratio, by, t, old, warn } o null (no hay sobrantes o no se comercia)
//       v: 'plat' vender · 'ducats' cambiar por ducados · 'ask' falta consultar el precio (no se adivina)
//       Sin ducados siempre es 'plat' (pl null si no hay precio). Con ducados y pl null en 'ducats': se consultó y nadie la vende ni la compra. Sirve también para lo que da sets().
//       ratio: ducados por platino de esa pieza. Con ratio >= rate conviene ducados. by 'buy': nadie la vende, se usó la mejor compra.
//       old: el precio tiene más de 7 días. warn: es de algo que no tienes (fila.unowned).
//   RATE = {def: 10, min: 1, max: 50}. Es una regla tuya, no un dato del juego: se muestra y se cambia. Se guarda con store.setSetting('ducatRate', n); rateOf(store.data) la lee.
//   value(filas, qty = 'q') → { pl, duc, n, noPrice, t }   suma qty ('q' o 'free') de cada fila. noPrice: cuántas filas no tienen precio visto; t: el precio más viejo usado.
//   filter(filas, { q, k, prime, free, goal, v, rate }) y sort(filas, by, desc) → by: 'n' | 'q' | 'free' | 'pl' | 'duc' | 'ratio'. Lo que no tiene el dato va al final.
//
// LO QUE NO SE SABE: el juego no entrega tu inventario. Todo sale de lo que marcas o escribes; los recursos sin escribir cuentan como 0.
import { setOrParts } from './market-core.js';
import { plain } from './finder-core.js';
import { fitRefined, whole } from './data-core.js';

const PRE = '/Lotus/Types/Recipes/', WEEK = 7 * 864e5;
export const RATE = { def: 10, min: 1, max: 50 };
export const rateOf = data => { const n = Number(data?.settings?.ducatRate); return n >= RATE.min && n <= RATE.max ? n : RATE.def; };
const en = x => x.en || x.n;
/** Dónde se guarda un mod: la ruta sola es sin subir. */
export const modKey = (u, rank) => (rank ? `${u}@${rank}` : u);
const slugify = s => s.toLowerCase().replace(/&/g, 'and').replace(/['.]/g, '').replace(/[^a-z0-9]+/g, '_');

/** Piezas de un objeto, juntas si vienen repetidas (los Ak- traen dos veces la misma arma): {parts, weapons, res}, cada una [{p, u, q}]. */
export function split(i, byId) {
  const out = { parts: new Map(), weapons: new Map(), res: new Map() };
  for (const p of i.parts || []) {
    // El catálogo trae como «recurso» los planos del dojo y las armas que se gastan: aquí van aparte.
    const m = out[byId.has(p.u) ? 'weapons' : p.res && en(p) !== 'Blueprint' ? 'res' : 'parts'], x = m.get(p.u);
    if (x) x.q += p.q || 1; else m.set(p.u, { p, u: p.u, q: p.q || 1 });
  }
  return { parts: [...out.parts.values()], weapons: [...out.weapons.values()], res: [...out.res.values()] };
}

function prep(ctx) {
  const d = ctx.data || {}, byId = new Map(ctx.items.map(i => [i.u, i])), st = u => d.items?.[u]?.st || 'none', has = (i, u) => !!d.items?.[i.u]?.parts?.[u];
  const cp = u => ctx.coll?.pieces?.[u.startsWith(PRE) ? u.slice(PRE.length) : u];
  const price = ref => {
    const q = ref && ctx.quote?.(ref);
    if (!q) return null;
    const by = q.sell != null ? 'sell' : q.buy != null ? 'buy' : null;
    return { p: by && q[by], by, t: q.t || 0 };
  };
  const ducats = (ref, u) => ctx.wfm?.(String(ref || '').split('@')[0])?.d || (u && cp(u)?.[1]) || 0;
  const refOfPart = (u, name) => ctx.slug?.(u, name) || cp(u)?.[0] || null;
  return { ...ctx, d, byId, st, has, price, ducats, refOfPart, stock: d.stock || {}, res: d.res || {}, spareList: d.spare || [] };
}
const goalsOf = c => c.items.filter(i => c.st(i.u) === 'want');

/* ---------- la vista unificada ---------- */
function partRows(c) {
  const rows = new Map(), byRef = new Map();
  for (const i of c.items) for (const { p, u, q } of split(i, c.byId).parts) {
    let r = rows.get(u);
    if (!r) {
      const name = p.efn || `${en(i)} ${en(p)}`, ref = i.prime ? c.refOfPart(u, name) : c.slug?.(u, name) || null;
      rows.set(u, r = { k: 'part', id: 'part:' + u, u, n: p.fn || name, en: name, img: p.img || i.img || null, prime: !!i.prime, of: [], q: 0, held: 0, marked: 0, stock: whole(c.stock[u]), spare: 0, refs: [], need: 0, ref, duc: i.prime ? c.ducats(ref, u) : 0, pl: c.price(ref), unowned: [] });
      if (ref) byRef.set(ref, r);
    }
    r.of.push({ i, q });
    const st = c.st(i.u), mark = c.has(i, u);
    if (st === 'want') { if (mark) r.held += q; else r.need += q; } else if (st === 'none') { if (mark) r.marked += q; r.unowned.push(i); }
  }
  return { rows, byRef };
}
export function inventory(ctx, { all = false } = {}) {
  const c = prep(ctx), { rows, byRef } = partRows(c), others = [], out = [], relicSpare = new Map();
  for (const s of c.spareList) {
    const slug = String(s.slug).split('@')[0], r = byRef.get(s.slug), rel = /^([a-z]+)_([a-z0-9]+)_relic$/.exec(slug);
    if (r) { r.spare += whole(s.q); r.refs.push(s.slug); continue; }
    if (rel) { const k = `${rel[1]} ${rel[2]}`; relicSpare.set(k, (relicSpare.get(k) || 0) + whole(s.q)); }
    const known = rel && (c.relics || []).some(x => x.n.toLowerCase() === `${rel[1]} ${rel[2]}` && c.d.relics?.[x.n]);
    if (known) continue;   // ya sale como reliquia, con su cantidad a la venta
    others.push({ k: 'other', id: 'other:' + s.slug, u: null, n: s.n, en: s.n, img: s.img || null, q: whole(s.q), free: whole(s.q), ref: s.slug, duc: c.ducats(s.slug), pl: c.price(s.slug) });
  }
  for (const r of rows.values()) {
    const loose = r.marked + r.stock + r.spare;
    r.q = r.held + loose; r.free = Math.max(0, loose - r.need); r.short = Math.max(0, r.need - loose);
    if (all || r.q) out.push(r);
  }
  const wanted = new Set([...rows.values()].filter(r => r.short).map(r => r.u));
  const need = new Map(resources(ctx).list.map(x => [x.u, x])), seen = new Set();
  for (const i of c.items) for (const { p, u } of split(i, c.byId).res) {
    if (seen.has(u)) continue; seen.add(u);
    const have = whole(c.res[u]), x = need.get(u);
    if (all || have) out.push({ k: 'res', id: 'res:' + u, u, n: p.n, en: en(p), img: p.img || null, q: have, ref: null, duc: 0, pl: null, need: x?.need || 0, short: x?.short || 0, for: x?.for || [], shared: !!x?.shared });
  }
  // Los que ninguna receta pide (Endo, Vestigios del Vacío, Catalizadores…) vienen aparte.
  const named = new Set(out.filter(r => r.k === 'res').map(r => r.en));
  for (const [x, name, es, img] of c.coll?.res || []) {
    const u = x === 'Endo' ? x : '/Lotus/' + x, have = whole(c.res[u]); if (seen.has(u) || (!have && (!all || named.has(name)))) continue; seen.add(u);
    out.push({ k: 'res', id: 'res:' + u, u, n: c.es ? es : name, en: name, alt: es, img, q: have, ref: null, duc: 0, pl: null, need: 0, short: 0, for: [], shared: false });
  }
  // Un recurso que guardaste y ya no está en el catálogo no se esconde: es tuyo.
  for (const [u, q] of Object.entries(c.res)) if (!seen.has(u)) out.push({ k: 'res', id: 'res:' + u, u, n: tail(u), en: tail(u), img: null, q, ref: null, duc: 0, pl: null, need: 0, short: 0, for: [], shared: false });
  for (const [u, q] of Object.entries(c.stock)) if (!rows.has(u)) out.push({ k: 'part', id: 'part:' + u, u, n: tail(u), en: tail(u), img: null, prime: false, of: [], q, held: 0, marked: 0, stock: q, spare: 0, refs: [], need: 0, free: q, short: 0, ref: null, duc: 0, pl: null, unowned: [] });
  const relics = new Map((c.relics || []).map(r => [r.n, r]));
  for (const n of new Set([...(all ? relics.keys() : []), ...Object.keys(c.d.relics || {})])) {
    const r = relics.get(n), q = whole(c.d.relics?.[n]), f = fitRefined(q, c.d.relicRef?.[n]) || [0, 0, 0], ref = c.slug?.(null, `${n} Relic`) || null;
    const wants = (r?.r || []).filter(w => wanted.has(c.part?.(w.u) || w.u)).map(w => w.n), whites = q - f[0] - f[1] - f[2];
    out.push({ k: 'relic', id: 'relic:' + n, u: null, n, en: n, img: r?.img || null, q, wants, free: wants.length ? 0 : whites, split: [whites, ...f], v: !!r?.v, e: r?.e || n.split(' ')[0], spare: relicSpare.get(n.toLowerCase()) || 0, ref, duc: 0, pl: c.price(ref) });
  }
  return [...out, ...modRows(c, all), ...others];
}
/** Mods y arcanos: una fila por cada uno, con sus rangos adentro. */
function modRows(c, all) {
  const mine = new Map(), known = new Map((c.mods || []).map(m => [m.u, m])), out = [];
  for (const [k, n] of Object.entries(c.d.mods || {})) { const [u, r] = k.split('@'), q = whole(n); if (q) (mine.get(u) || mine.set(u, []).get(u)).push({ rank: +r || 0, q }); }
  for (const u of new Set([...(all ? known.keys() : []), ...mine.keys()])) {
    const m = known.get(u) || { u, n: tail(u), en: tail(u), max: 0 }, ref = c.slug?.(u, m.en) || null, it = ref && c.wfm?.(ref), ranked = !it || it.m > 0;
    const at = (mine.get(u) || []).sort((a, b) => b.rank - a.rank).map((x, k) => { const r = ref && ranked && x.rank ? `${ref}@${x.rank}` : ref; return { ...x, free: x.q - (k ? 0 : 1), ref: r, pl: c.price(r) }; });
    const q = at.reduce((s, x) => s + x.q, 0);
    out.push({ k: 'mod', id: 'mod:' + u, u, n: m.n, en: m.en, alt: m.alt, img: m.img || null, arc: !!m.arc, max: m.max || 0, at, q, free: Math.max(0, q - 1), ref, duc: 0, pl: c.price(ref) });
  }
  return out;
}
/** Una fila por cada cosa con precio propio: los mods se separan por rango. */
export const units = r => (r.k === 'mod' ? r.at.map(x => ({ ...r, ...x })) : [r]);
const tail = u => u.split('/').pop().replace(/(?!^)(?=[A-Z])/g, ' ');

/* ---------- metas ---------- */
export function resources(ctx) {
  const c = prep(ctx), goals = goalsOf(c), by = new Map(), weapons = new Map(), per = [];
  let credits = 0;
  for (const i of goals) {
    credits += i.bp || 0;
    const s = split(i, c.byId), mine = s.res.filter(x => !c.has(i, x.u));
    for (const { p, u, q } of mine) {
      const r = by.get(u) || by.set(u, { u, n: p.n, en: en(p), img: p.img || null, have: whole(c.res[u]), need: 0, for: [] }).get(u);
      r.need += q; r.for.push({ i, q });
    }
    for (const { u, q } of s.weapons) if (!c.has(i, u)) { const w = weapons.get(u) || weapons.set(u, { i: c.byId.get(u), q: 0, for: [], have: c.st(u) === 'owned' }).get(u); w.q += q; w.for.push({ i, q }); }
    const short = mine.map(({ p, u, q }) => ({ u, n: p.n, q: q - whole(c.res[u]) })).filter(x => x.q > 0);
    per.push({ i, short, ok: !short.length, mine });
  }
  const list = [...by.values()].map(r => ({ ...r, short: Math.max(0, r.need - r.have), shared: r.for.length > 1, each: r.for.every(f => f.q <= r.have) }))
    .sort((a, b) => (b.short > 0) - (a.short > 0) || b.for.length - a.for.length || a.n.localeCompare(b.n));
  // Las que salen todas con lo que hay: primero la que menos gasta de lo que otras metas también piden.
  const left = new Map(list.map(r => [r.u, r.have])), plan = [], load = g => g.mine.reduce((s, x) => { const r = by.get(x.u); return s + (r.for.length > 1 ? x.q / Math.max(1, r.have) : 0); }, 0);
  for (const g of per.filter(g => g.ok).map(g => ({ g, w: load(g) })).sort((a, b) => a.w - b.w || a.g.i.n.localeCompare(b.g.i.n))) {
    if (!g.g.mine.every(x => left.get(x.u) >= x.q)) continue;
    for (const x of g.g.mine) left.set(x.u, left.get(x.u) - x.q);
    plan.push(g.g.i);
  }
  return { list, weapons: [...weapons.values()], goals: per.map(({ i, short, ok }) => ({ i, short, ok })), credits, plan };
}
export function coverGoals(ctx) {
  const c = prep(ctx), { rows, byRef } = partRows(c), stock = { ...c.stock }, sale = new Map(), out = [];
  for (const s of c.spareList) { const r = byRef.get(s.slug); if (r) sale.set(r.u, { ref: s.slug, q: (sale.get(r.u)?.q || 0) + whole(s.q) }); }
  for (const i of goalsOf(c)) {
    const g = { i, parts: [], spare: [] };
    for (const { u, q } of split(i, c.byId).parts) {
      if (c.has(i, u)) continue;
      const n = rows.get(u).n, s = sale.get(u);
      if (whole(stock[u]) >= q) { stock[u] -= q; g.parts.push({ u, n, q }); } else if (s?.q >= q) { s.q -= q; g.spare.push({ u, n, q, ref: s.ref }); }
    }
    if (g.parts.length || g.spare.length) out.push(g);
  }
  return out;
}

/* ---------- sets ---------- */
export function sets(ctx, list = inventory(ctx)) {
  const c = prep(ctx), rows = new Map(list.filter(r => r.k === 'part').map(r => [r.u, r])), out = [];
  for (const i of c.items) {
    if (!i.prime) continue;
    const { parts, weapons } = split(i, c.byId);
    if (!parts.length || !parts.some(x => rows.get(x.u)?.q)) continue;
    const many = f => Math.min(...parts.map(x => Math.floor((rows.get(x.u)?.[f] || 0) / x.q))), n = many('q');
    const miss = parts.map(x => ({ u: x.u, n: x.p.fn || `${en(i)} ${en(x.p)}`, q: (n + 1) * x.q - (rows.get(x.u)?.q || 0) })).filter(x => x.q > 0);
    const name = en(i), ref = c.slug?.(i.u, name) || slugify(name) + '_set', refs = parts.map(x => c.refOfPart(x.u, x.p.efn || `${name} ${en(x.p)}`));
    const pl = c.price(ref), costs = parts.map((x, k) => { const p = c.price(refs[k])?.p; return p == null ? null : p * x.q; }), cmp = setOrParts(pl?.p ?? null, costs);
    // setOrParts dice qué sale más barato al comprar; al vender conviene lo contrario.
    out.push({ i, n, free: many('free'), total: parts.length, got: parts.length - miss.length, miss, weapons: weapons.map(w => ({ i: c.byId.get(w.u), q: w.q })), ref, pl, duc: parts.reduce((s, x, k) => s + c.ducats(refs[k], x.u) * x.q, 0),
      partsPl: cmp.sum, best: cmp.best && ({ set: 'parts', parts: 'set', same: 'same' })[cmp.best], diff: cmp.diff });
  }
  return out.sort((a, b) => b.n - a.n || a.miss.length - b.miss.length || b.got / b.total - a.got / a.total || a.i.n.localeCompare(b.i.n));
}

/* ---------- vender o ducados ---------- */
export function verdict(r, rate = RATE.def, now = Date.now()) {
  if (!r?.ref || !(r.free > 0)) return null;
  const p = r.pl?.p, base = { duc: r.duc || 0, pl: p ?? null, by: r.pl?.by || null, t: r.pl?.t || null, old: !!r.pl && now - r.pl.t > WEEK, warn: !!r.unowned?.length, ratio: null };
  if (!r.duc) return { ...base, v: 'plat' };          // no da ducados: solo queda venderla, se sepa o no el precio
  if (!r.pl) return { ...base, v: 'ask' };
  if (p == null) return { ...base, v: 'ducats' };     // se consultó y nadie la compra ni la vende
  base.ratio = Math.round(r.duc / p * 10) / 10;
  return { ...base, v: r.duc / p >= rate ? 'ducats' : 'plat' };
}
export function value(rows, qty = 'q') {
  const o = { pl: 0, duc: 0, n: 0, noPrice: 0, t: null };
  for (const r of rows.flatMap(units)) {
    const q = r[qty] || 0;
    if (!q || r.k === 'res') continue;
    o.n += q; o.duc += (r.duc || 0) * q;
    if (r.pl?.p != null) { o.pl += r.pl.p * q; if (o.t == null || r.pl.t < o.t) o.t = r.pl.t; } else if (r.ref) o.noPrice++;
  }
  o.pl = Math.round(o.pl * 10) / 10;
  return o;
}

/* ---------- buscar, filtrar y ordenar ---------- */
export function filter(rows, { q = '', k = 'all', prime = false, free = false, goal = false, v = 'all', rate = RATE.def } = {}) {
  const words = plain(q).split(/\s+/).filter(Boolean);
  return rows.filter(r => (k === 'all' || r.k === k) && (!prime || r.prime) && (!free || r.free > 0) && (!goal || r.need > 0 || r.held > 0) && (v === 'all' || verdict(r, rate)?.v === v)
    && (!words.length || (h => words.every(w => h.includes(w)))(plain(`${r.n} ${r.en} ${r.alt || ''} ${(r.of || []).map(o => `${o.i.n} ${en(o.i)}`).join(' ')}`))));
}
const KEY = { q: r => r.q, free: r => r.free ?? null, pl: r => r.pl?.p ?? null, duc: r => r.duc || null, ratio: r => (r.duc && r.pl?.p ? r.duc / r.pl.p : null) };
export function sort(rows, by = 'n', desc = by !== 'n') {
  const f = KEY[by], s = desc ? -1 : 1, name = (a, b) => a.n.localeCompare(b.n, undefined, { numeric: true });
  return [...rows].sort((a, b) => {
    if (!f) return s * name(a, b);
    const x = f(a), y = f(b);
    return (x == null) - (y == null) || (x == null ? 0 : s * (x - y)) || name(a, b);
  });
}
