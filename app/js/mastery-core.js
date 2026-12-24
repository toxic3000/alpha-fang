// Maestría: cuánto falta para el siguiente rango y el camino más corto. Sin pantalla ni red (tools/mastery.test.mjs).
//
// ENTRADA (ctx)
//   items    catalog.items              get     u => store.get(u)            count  u => piezas sueltas de esa ruta (store.data.stock[u] || 0). Opcional
//   coll     data/collection.json o null            next    { where, byId, relic } — lo mismo que recibe analyze() de next-core.js
//   account  store.data.account o null (el perfil: {at, mr, xp, more})        rank   tu rango: el que escribiste, el del perfil o null
//   extra    [{u, n, c: 'modular', t: 'Kitgun' | 'K-Drive', bt, bp, parts: []}] lo que da maestría y no está en items (modularList). Opcional: solo para candidates
//   hidden   store.next().hidden        quote   ref => {sell, buy, t} o null (lastQuote). Opcional      slug  slugSync. Opcional      now  Date.now()
//
// progress(ctx) → { rank, next, goal, floor, have, need, needMin, test, assumed, at, parts, unknown }
//   rank/next   rango actual y siguiente (rankName de mastery.js los nombra)     goal/floor  puntos totales que piden next y rank
//   have        lo menos que llevas con seguridad         need  puntos que faltan, como mucho      needMin  como poco (0: quizá ya te alcanza)
//               Si need === needMin la cuenta es exacta; si no, se dice «entre X y Y» o «hasta Y».
//   test        true: ya juntas los puntos, solo falta el examen de rango
//   assumed     true: no hay perfil; se supone que todo lo que marcaste como «Lo tengo» está subido al máximo
//   at          de cuándo es el perfil (null sin perfil)
//   parts       { gear, out, railjack, drifter, nodes, steel } puntos de cada parte; null = no se sabe
//   unknown     claves de lo que falta por saber (para decirlo en pantalla):
//     'profile'  no hay perfil conectado                'nodes'  el perfil trae cuántos nodos llevas, no cuáles, y no todos dan lo mismo
//     'out'      hay cosas con experiencia fuera del Arsenal que no se reconocen, o el perfil es viejo y no trae sus puntos (more.outXp)
//     'intr'     el perfil no trajo tus intrínsecos      'rank'   no se sabe tu rango: sale de los puntos contados
//
// candidates(ctx) → { list, locked, fuzzy }
//   list    [{ i, pts, e, kind, why: [...], miss: [{u, n, q}] }] de lo que más rinde a lo que menos (pts / e)
//     pts   puntos de maestría que da      e  ESFUERZO ESTIMADO, sin unidad: solo sirve para ordenar; no se muestra como tiempo
//     kind  'level' ya lo tienes, sin terminar · 'claim' listo en la fundición · 'foundry' en la fundición · 'build' ya están todas las piezas
//           'credits' se compra ya hecho con créditos · 'parts' ya llevas alguna pieza · 'get' por conseguir
//     why   razones, solo con datos que hay. Claves y texto sugerido:
//       {c:'rank', r, max, left}  «Vas en el rango r de max»            {c:'forma', n}      «Pide n Forma para llegar a 40»
//       {c:'more', pts, n}        «Después da pts puntos más con n Forma» {c:'notMarked'}   «Tu perfil dice que lo subiste, pero no lo tienes marcado»
//       {c:'ready'} «Reclámalo en la fundición»   {c:'ends', t} «Sale en…»   {c:'build', secs, bp} «Tarda secs en construirse y cuesta bp créditos»
//       {c:'pieces', got, total}  «Tienes got de total piezas»          {c:'loose', n}      «n de esas piezas las tienes sueltas en tu inventario»
//       {c:'credits', q}          «Se compra ya hecho en el mercado del juego por q créditos»
//       {c:'way', way, cost, places, relics, shops}  cómo se consigue lo que falta (las mismas claves de analyze(); cost: créditos del plano)
//       {c:'spends', i, q, max}   «Se gasta tu i al construirlo»; max false: todavía no lo subes al máximo, súbelo antes
//       {c:'modular', t}          es la cámara de un Kitgun o la tabla de un K-Drive (extra en ctx: no están en el Arsenal)
//       {c:'uses', i, q}          «Pide además q de i, que no tienes»
//   locked  [{ i, mr }] lo que ya podrías hacer pero pide más rango del que tienes
//   fuzzy   cuántos objetos «Lo tengo» no se sabe si están subidos (sin perfil). No se recomiendan ni se inventa su rango.
//
// shortest(cands, need) → { take: [candidato…], pts, e, enough }   la combinación con MENOS esfuerzo estimado que junta need puntos (exacta, no a ojo).
//   enough false: ni con todo alcanza; take trae todo.
// rest(ctx) → { intr: null | { railjack: {left, pts, skills: {clave: nivel}}, drifter: {…} }, nodes: null | { left: [[nodo, puntos]…], pts }, steel: igual }
//   lo que aún da maestría y no entra al camino porque no hay con qué estimar su esfuerzo. steel null si no has hecho nada en Camino de Acero.
// trade(ctx) → [{ i, pts, pl, miss, t }] objetos cuyas piezas faltantes tienen TODAS un precio ya visto en Market, del platino más barato por punto al más caro.
//
// DE DÓNDE SALEN LAS CIFRAS: wiki.warframe.com/w/Mastery_Rank (24-dic-2026): 100 o 200 por rango, 1 500 por rango de intrínsecos, 1 000 por unión, y los nodos
// dan otra vez lo mismo en Camino de Acero. Pasar de 30 a 40 pide 5 Forma, dos rangos cada una. Puntos de cada nodo: ExportRegions, en collection.json.
import { maxRank, perRank, masteryPoints, itemRank, xpForRank, rankFromXp } from './mastery.js';
import { analyze, canRecommend } from './next-core.js';
import { split } from './inventory-core.js';

/** Lo que está fuera del Arsenal y se sabe cuánto da por rango; el tope de todo esto es 30. */
const OUT = { kdrive: 200, plexus: 200, kitgun: 100, amp: 100, zaw: 100 };
const INTR = 1500, TOPSKILL = 10;
const SKILLS = { railjack: ['engineering', 'gunnery', 'piloting', 'tactical', 'command'], drifter: ['riding', 'combat', 'opportunity', 'endurance'] };
const en = x => x.en || x.n;
const sum = l => l.reduce((a, b) => a + b, 0);
const profile = ctx => (ctx.account?.at ? ctx.account : null);
const xpOf = (ctx, i) => profile(ctx)?.xp?.[i.u] || 0;

/** Puntos de los nodos hechos: tags es la lista del perfil. null si solo se sabe cuántos. */
export const nodePoints = (tags, star) => (Array.isArray(tags) && star ? sum([...new Set(tags)].map(t => star[t] || 0)) : null);
const intrPoints = o => (o ? INTR * sum(Object.values(o).map(n => Math.min(TOPSKILL, n || 0))) : null);

/* ---------- cuánto llevas y cuánto falta ---------- */
export function progress(ctx) {
  const a = profile(ctx), m = a?.more || {}, star = ctx.coll?.nodes, unknown = [];
  const parts = { gear: 0, out: null, railjack: null, drifter: null, nodes: null, steel: null };
  let loose = 0;   // lo más que podría valer lo que no se sabe
  if (a) {
    for (const i of ctx.items) parts.gear += perRank(i) * itemRank(i, a.xp?.[i.u]);
    parts.railjack = intrPoints(m.intr?.railjack); parts.drifter = intrPoints(m.intr?.drifter);
    if (!m.intr) { unknown.push('intr'); loose += INTR * TOPSKILL * 9; }
    const all = star ? sum(Object.values(star)) : Infinity;
    parts.nodes = m.nodes ? nodePoints(m.nodes.tags, star) ?? (m.nodes.done ? null : 0) : null;
    parts.steel = m.nodes ? nodePoints(m.nodes.steelTags, star) ?? (m.nodes.steel ? null : 0) : null;
    if (parts.nodes == null || parts.steel == null) { unknown.push('nodes'); loose += (parts.nodes == null ? all : 0) + (parts.steel == null ? all : 0); }
    let pts = 0, odd = 0;
    for (const [k, l] of Object.entries(m.out || {})) for (const u of l || []) { const x = m.outXp?.[u]; if (OUT[k] && x != null) pts += OUT[k] * Math.min(30, Math.floor(Math.sqrt(x / (OUT[k] * 5)))); else odd++; }
    if (m.out && (pts || !odd)) parts.out = pts;
    if (!m.out || odd) { unknown.push('out'); loose += m.out ? odd * 6000 : Infinity; }
  } else {
    unknown.push('profile'); loose = Infinity;
    for (const i of ctx.items) if (ctx.get(i.u).st === 'owned') parts.gear += masteryPoints(i);
  }
  const known = sum(Object.values(parts).map(x => x || 0)), said = Number.isInteger(ctx.rank) ? ctx.rank : null;
  if (said == null) unknown.push('rank');
  const rank = said ?? rankFromXp(known), floor = xpForRank(rank), goal = xpForRank(rank + 1);
  const over = known >= goal;
  // Sin perfil, lo contado es una suposición: si contradice tu rango, manda tu rango.
  const have = !a && over ? floor : Math.max(floor, Math.min(known, goal));
  const need = goal - have, needMin = Math.max(0, Math.min(need, Number.isFinite(loose) ? goal - Math.max(known + loose, floor) : 0));
  return { rank, next: rank + 1, goal, floor, have, need, needMin, test: !!a && over, assumed: !a, at: a?.at ?? null, parts, unknown };
}

/* ---------- qué conviene subir ---------- */
// Subir algo de 0 a 30 cuesta esto (lo mismo que cuenta next-core.js); lo demás, en proporción a la afinidad, que crece con el cuadrado del rango.
const lvl = i => (i.c === 'archwing' ? 25 : 10);
const FORMA = 5, BUILD = 2, MODULAR = 92;
const climb = (i, from, to) => lvl(i) * (to * to - from * from) / 900;
/** De 30 a 40: cada Forma lo regresa a 0 y sube el tope dos rangos. */
function formaStep(i, r) {
  let e = r % 2 ? climb(i, r, r + 1) : 0, n = 0;
  for (let top = r + 2 + r % 2; top <= 40; top += 2) { e += FORMA + climb(i, 0, top); n++; }
  return { e, n };
}
function levelUp(i, r) {
  if (r < 30) return { pts: perRank(i) * (30 - r), e: climb(i, r, 30), why: maxRank(i) > 30 ? [{ c: 'more', pts: perRank(i) * 10, n: 5 }] : [] };
  const f = formaStep(i, r);
  return { pts: perRank(i) * (40 - r), e: f.e, why: [{ c: 'forma', n: f.n }] };
}

/** Las cámaras y tablas de collection.json como objetos. es: con su nombre en español. */
export const modularList = (coll, es) => (coll?.modular || []).map(([u, n, alt, img, t, bt, bp]) => ({ u: '/Lotus/' + u, n: es ? alt : n, en: n, img, c: 'modular', t, bt, bp, mr: 0, parts: [], d: [] }));
export function candidates(ctx) {
  const list = [], locked = [], a = profile(ctx), hidden = new Set(ctx.hidden || []), byId = ctx.next.byId, now = ctx.now ?? Date.now();
  let fuzzy = 0;
  for (const i of [...ctx.items, ...(ctx.extra || [])]) {
    const s = ctx.get(i.u), st = s.st || 'none', max = maxRank(i), r = a ? itemRank(i, i.c === 'modular' ? a.more?.outXp?.[i.u] : xpOf(ctx, i)) : 0;
    if (r >= max || hidden.has(i.u)) continue;   // ya dominado (aunque no lo tengas marcado) o quitado por ti
    const up = levelUp(i, r), add = (kind, e, why, miss = []) => {
      const x = { i, pts: up.pts, e: Math.max(.1, up.e + e), kind, why: [...why, ...(r ? [{ c: 'rank', r, max, left: up.pts }] : []), ...up.why], miss };
      if (ctx.rank != null && i.mr > ctx.rank && !(st === 'owned' && r)) { if (kind !== 'get') locked.push({ i, mr: i.mr }); } else list.push(x);
    };
    if (st === 'owned') { if (a) add('level', 0, r ? [] : [{ c: 'rank', r: 0, max, left: up.pts }]); else fuzzy++; continue; }
    if (st === 'building') { const done = s.end && s.end <= now; add(done ? 'claim' : 'foundry', done ? 0 : 1, [done ? { c: 'ready' } : { c: 'ends', t: s.end || null }]); continue; }
    if (r) { add('level', 3, [{ c: 'notMarked' }]); continue; }
    // Kitguns y K-Drives: los datos no dicen quién los vende; se estiman como lo que se compra con reputación.
    if (i.c === 'modular') { if (!(a && !a.more?.outXp && Object.values(a.more?.out || {}).flat().includes(i.u))) add('get', MODULAR, [{ c: 'modular', t: i.t }, ...(i.bt ? [{ c: 'build', secs: i.bt, bp: i.bp || 0 }] : [])]); continue; }
    const price = ctx.coll?.credits?.[i.u], { parts, weapons } = split(i, byId);
    if (price) { add('credits', 0, [{ c: 'credits', q: price }]); continue; }
    // Lo que falta, contando lo marcado y lo suelto en tu inventario.
    let loose = 0;
    const miss = parts.filter(x => { if (s.parts?.[x.u]) return false; if ((ctx.count?.(x.u) || 0) >= x.q) { loose++; return false; } return true; });
    const got = parts.length - miss.length, why = [], wait = weapons.filter(w => !s.parts?.[w.u] && ctx.get(w.u).st !== 'owned');
    for (const w of weapons) { const y = byId.get(w.u); why.push(wait.includes(w) ? { c: 'uses', i: y, q: w.q } : { c: 'spends', i: y, q: w.q, max: a ? itemRank(y, xpOf(ctx, y)) >= maxRank(y) : null }); }
    if (got) why.unshift({ c: 'pieces', got, total: parts.length }, ...(loose ? [{ c: 'loose', n: loose }] : []));
    if (i.bt) why.push({ c: 'build', secs: i.bt, bp: i.bp || 0 });
    if (parts.length && !miss.length && !wait.length) { add('build', BUILD, why); continue; }
    // El esfuerzo de conseguir lo que falta lo calcula next-core.js, con solo esas piezas.
    const only = got || weapons.length ? [...miss, ...wait].map(x => x.p) : i.parts, z = analyze({ ...i, parts: only }, ctx.next);
    if (!canRecommend(z)) continue;            // bóveda, Baro, liches, eventos o sin dato: no depende solo de ti
    why.splice(got ? 1 : 0, 0, { c: 'way', way: z.way, cost: z.w[0] === 'market' ? z.w[1] : null, places: z.places, relics: z.relics, shops: z.shops });
    add(got ? 'parts' : 'get', z.score * z.pts / 3000 - lvl(i) + (i.bt ? BUILD : 0), why, miss.map(x => ({ u: x.u, n: x.p.fn || `${en(i)} ${en(x.p)}`, q: x.q })));
  }
  list.sort((x, y) => x.e / x.pts - y.e / y.pts || y.pts - x.pts || x.i.mr - y.i.mr || x.i.n.localeCompare(y.i.n));
  return { list, locked: locked.sort((x, y) => x.mr - y.mr || x.i.n.localeCompare(y.i.n)), fuzzy };
}

/** La mochila al revés: juntar need puntos con el menor esfuerzo. Todos los puntos son múltiplos de 100. */
export function shortest(cands, need) {
  const n = Math.ceil(need / 100), done = take => ({ take, pts: sum(take.map(x => x.pts)), e: sum(take.map(x => x.e)), enough: sum(take.map(x => x.pts)) >= need });
  if (n <= 0) return done([]);
  if (sum(cands.map(x => x.pts)) < need) return done([...cands]);
  const best = new Float64Array(n + 1).fill(Infinity), used = cands.map(() => new Uint8Array(n + 1));
  best[0] = 0;
  cands.forEach((x, k) => {
    const p = Math.round(x.pts / 100), e = x.e + 1e-4;   // a igual esfuerzo, menos cosas
    for (let j = n; j > 0; j--) { const v = best[Math.max(0, j - p)] + e; if (v < best[j]) { best[j] = v; used[k][j] = 1; } }
  });
  const take = [];
  for (let k = cands.length - 1, j = n; k >= 0 && j > 0; k--) if (used[k][j]) { take.unshift(cands[k]); j = Math.max(0, j - Math.round(cands[k].pts / 100)); }
  return done(take);
}

/* ---------- lo demás que da maestría ---------- */
export function rest(ctx) {
  const m = profile(ctx)?.more || {}, star = ctx.coll?.nodes;
  const intr = m.intr ? Object.fromEntries(Object.entries(SKILLS).map(([k, l]) => { const skills = Object.fromEntries(l.map(x => [x, Math.min(TOPSKILL, m.intr[k]?.[x] || 0)])), left = l.length * TOPSKILL - sum(Object.values(skills)); return [k, { left, pts: left * INTR, skills }]; })) : null;
  const nodes = tags => { if (!Array.isArray(tags) || !star) return null; const h = new Set(tags), left = Object.entries(star).filter(([t]) => !h.has(t)).sort((a, b) => b[1] - a[1]); return { left, pts: sum(left.map(x => x[1])) }; };
  return { intr, nodes: nodes(m.nodes?.tags), steel: m.nodes?.steelTags?.length ? nodes(m.nodes.steelTags) : null };
}
export function trade(ctx) {
  const out = [], a = profile(ctx), hidden = new Set(ctx.hidden || []), pre = '/Lotus/Types/Recipes/';
  for (const i of ctx.items) {
    const s = ctx.get(i.u);
    if (!i.prime || !['none', 'want'].includes(s.st || 'none') || hidden.has(i.u) || (ctx.rank != null && i.mr > ctx.rank) || (a && xpOf(ctx, i))) continue;
    const { parts, weapons } = split(i, ctx.next.byId), miss = parts.filter(x => !s.parts?.[x.u] && (ctx.count?.(x.u) || 0) < x.q);
    if (!miss.length || weapons.some(w => ctx.get(w.u).st !== 'owned')) continue;
    let pl = 0, t = Infinity;
    for (const x of miss) {
      const ref = ctx.slug?.(x.u, x.p.efn || `${en(i)} ${en(x.p)}`) || ctx.coll?.pieces?.[x.u.startsWith(pre) ? x.u.slice(pre.length) : x.u]?.[0], q = ref && ctx.quote?.(ref);
      if (q?.sell == null) { pl = null; break; }
      pl += q.sell * x.q; t = Math.min(t, q.t || 0);
    }
    if (pl != null) out.push({ i, pts: masteryPoints(i), pl, t, miss: miss.map(x => ({ u: x.u, n: x.p.fn || `${en(i)} ${en(x.p)}`, q: x.q })) });
  }
  return out.sort((x, y) => x.pl / x.pts - y.pl / y.pts || x.i.n.localeCompare(y.i.n));
}
