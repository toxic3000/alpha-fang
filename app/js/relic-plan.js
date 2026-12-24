// Planeador de reliquias, dentro de la sección Reliquias: cuál abrir, por qué, a qué nivel subirla, en qué gastar las trazas y de cuándo son los precios.
// Las cuentas las hace relic-plan-core.js. Aquí solo se elige, se dibuja y se piden precios, de uno en uno y nunca sin que lo pidas.
//   renderPlan(el, env)   env = { catalog(), needed(), state(premio) → '' | 'need' | 'have', target(ruta) → {item} | null, q(), mine(dibujar): pasa a «Mis reliquias» }
// Lo elegido vive en settings.relicPlan, así que va en el respaldo. Cuántos ducados valen 1 de platino es el mismo ajuste del inventario (settings.ducatRate).
import { store } from './store.js';
import { icon, rarityKey, RAR_NAMES } from './icons.js';
import { eraIcon } from './art.js';
import { badge, bar } from './look.js';
import { world, missionName, nodeName, place, ends } from './world.js';
import { dropsText } from './catalog.js';
import { locale } from './i18n.js';
import { ensureIndex, allItems, itemOf, slugSync, lastQuote, priceOf } from './market.js';
import { RATE, rateOf } from './inventory-core.js';
import { makePlan, runPlan, liveFissures, amount, pctOf, ago, maxTraces, wholeOf, REFINE, CRITERIA, MIX, WHY, TXT } from './relic-plan-core.js';

const IMG = 'https://cdn.warframestat.us/img/', EPS = 1e-9, PAGE = 25, MAX_TRACES = 5000;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vh = s => `<span class="bd-vh">${esc(s)}</span>`, name = s => `<span data-no-tr>${esc(s)}</span>`, p = (s, cls = 'rp-hint') => (s ? `<p class="${cls}">${esc(s)}</p>` : '');
const BY_ICO = { plat: 'plat', ducats: 'ducat', missing: 'goals', mix: 'fit' };
const PER = { plat: 'Platino por apertura', ducats: 'Ducados por apertura', missing: 'Sale algo que te falta', mix: 'Valor por apertura' };

/* ---------- lo que eliges ---------- */
const LISTS = { by: Object.keys(CRITERIA), squad: [1, 2, 3, 4], refine: ['best', 'thrifty', 0, 1, 2, 3], vault: ['all', 'out', 'in'], live: ['', 'any', 'normal', 'hard', 'storm'], price: ['sell', 'buy'], who: ['all', 'me'], mine: [true, false], first: [true, false] };
/** Deja solo lo que sirve, venga de donde venga. Lo que falta queda en null: se usa lo sugerido. */
export function cleanPrefs(x) {
  const o = x && typeof x === 'object' && !Array.isArray(x) ? x : {}, out = {};
  for (const [k, l] of Object.entries(LISTS)) out[k] = l.includes(o[k]) ? o[k] : null;
  return { ...out, era: typeof o.era === 'string' && /^[A-Za-z]{1,12}$/.test(o.era) ? o.era : null, traces: wholeOf(o.traces, MAX_TRACES), need: wholeOf(o.need, 500) };
}
/** Lo elegido más lo sugerido: si tienes metas, lo que te falta; si ya anotaste reliquias, solo las tuyas; si no, las que se consiguen hoy. */
export function fillPrefs(x, { goals = false, relics = false } = {}) {
  const c = cleanPrefs(x), mine = c.mine ?? relics;
  return { by: c.by ?? (goals ? 'missing' : 'plat'), squad: c.squad ?? 1, refine: c.refine ?? 'best', era: c.era ?? 'all', vault: c.vault ?? (mine ? 'all' : 'out'), mine, live: c.live ?? '', price: c.price ?? 'sell', who: c.who ?? 'all', first: c.first ?? false, traces: c.traces, need: c.need ?? MIX.need };
}
/** «1 de cada 9», para no tener que pensar en porcentajes. '' si no sale nunca. */
export function oneIn(x) {
  if (!(x > 0)) return ''; if (x > .95) return 'casi siempre';
  return x >= .3 ? `${Math.round(x * 10)} de cada 10` : `1 de cada ${Math.round(1 / x)}`;
}
const mineOf = () => Object.values(store.data.relics || {}).reduce((a, b) => a + (Number(b) || 0), 0);
// Lo sugerido no cambia mientras tocas + y − aquí: si no, al sumar la primera reliquia la lista se vaciaría. Se decide otra vez al volver a entrar a la pestaña.
let held = null;
const prefs = need => fillPrefs(store.setting('relicPlan'), { goals: need.size > 0, relics: (held = mineOf() > 0 && (held ?? true)) });
function choose(change) {
  const next = { ...cleanPrefs(store.setting('relicPlan')), ...change };
  store.setSetting('relicPlan', Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null)));
}

/* ---------- datos ---------- */
let root = null, env = null, shown = PAGE, more = false, last = '', run = null, list = { busy: false, err: false, next: 0 }, sayTimer, liveKey = '', odd = null;   // run: la actualización en curso; last: cómo terminó; odd: { k: campo, v: lo que no se entendió }
const open = new Set();   // reliquias desplegadas
const $ = s => root?.querySelector(s);
/** La lista de warframe.market: una sola consulta al día, o la guardada. Sin ella no hay ni precios ni ducados. */
function needList() {
  if (allItems().length || list.busy || Date.now() < list.next) return;
  list = { busy: true, err: false, next: Date.now() + 6e4 };
  ensureIndex().then(() => { list.busy = false; paint(); }, () => { list.busy = false; list.err = true; paint(); });
}
function plan(need, owned = store.data.relics || {}) {
  const has = allItems().length > 0;   // una vez: se pregunta por miles de premios
  return makePlan({ catalog: env.catalog(), missing: need, owned, split: owned === store.data.relics ? n => store.relicSplit(n) : undefined, market: has ? (u, en) => itemOf(slugSync(u, en)) : () => undefined, quote: lastQuote, world });
}
const optsOf = v => ({ by: v.by, first: v.first, price: v.price, squad: v.squad, who: v.who, refine: v.refine, mix: { ducat: 1 / rateOf(store.data), need: v.need }, era: v.era, vault: v.vault, mine: v.mine, live: v.live || false, q: env.q() });

/* ---------- precios ---------- */
/** scope: nombres de reliquias. Sigue aunque cambies de sección; se detiene con su botón. */
async function update(scope) {
  if (run) return;
  const me = run = { stop: false, k: 0, total: 0 }; last = ''; const had = document.activeElement?.dataset?.rp === 'update'; paint(); if (had) $('[data-rp=stop]')?.focus({ preventScroll: true });
  try {
    await ensureIndex(); list.err = false;
    const todo = plan(env.needed()).updatePlan({ scope }); me.total = todo.total; step(me);
    if (!todo.total) last = todo.text;
    else {
      const r = await runPlan(todo, { ask: ref => priceOf(ref, false, () => !me.stop, false, { log: false }), alive: () => !me.stop, online: () => navigator.onLine !== false, onStep: s => { me.k = s.done + s.failed; step(me); } });
      last = r.stop === 'closed' ? `Lo detuviste: se actualizaron ${r.done} y faltan ${r.left}.` : r.text;
    }
  } catch { list.err = true; last = 'No se pudo consultar warframe.market. Revisa tu conexión: mientras, se usa lo guardado.'; }
  const back = document.activeElement?.dataset?.rp === 'stop'; run = null; paint(); if (back) $('[data-rp=update]')?.focus({ preventScroll: true });
  say(last);
}
/** Solo se mueve la barra: la lista no se reacomoda mientras la lees. */
function step(me) {
  const box = $('#rp-run'); if (!box || run !== me) return;
  box.innerHTML = runHtml(me);
}
const runHtml = me => `${bar(me.total ? me.k / me.total : 0, 'Avance de los precios')}<p class="rp-hint">${me.stop ? 'Deteniendo…' : me.total ? `Van ${me.k} de ${me.total} precios.` : 'Preparando la lista…'}</p>`;

/* ---------- dibujar ---------- */
/** Cambia el contenido solo si es otro, sin perder el foco ni dónde ibas escribiendo. */
function set(sel, html) {
  const el = $(sel); if (!el || el._h === html) return;
  const on = el.contains(document.activeElement) ? document.activeElement : null, k = on?.dataset.k, at = on && 'selectionStart' in on ? on.selectionStart : null;
  el._h = html; el.innerHTML = html; if (!k) return;
  const to = el.querySelector(`[data-k="${CSS.escape(k)}"]`); to?.focus({ preventScroll: true });
  if (to && at !== null && to.type === 'text') try { to.setSelectionRange(at, at); } catch { /* este campo no lo admite */ }
}
function say(text) { clearTimeout(sayTimer); sayTimer = setTimeout(() => { const el = $('#rp-live'); if (el) el.textContent = text || ''; }, 60); }

/** Al entrar a Reliquias se vuelve a mirar si tienes reliquias anotadas. */
export const enterPlan = () => { held = null; };
export function renderPlan(el, e) {
  env = e;
  if (!el.querySelector('.rp')) {
    el.innerHTML = `<div class="rp"><p class="bd-vh" id="rp-live" role="status"></p><section class="af-panel" id="rp-ctl" aria-label="Qué quieres"></section><div id="rp-best"></div><div class="rp-cols"><section class="af-panel" id="rp-tr" aria-labelledby="rp-trh"></section><section class="af-panel" id="rp-pr" aria-labelledby="rp-prh"></section></div><section id="rp-list" aria-labelledby="rp-lh"></section></div>`;
    root = el.querySelector('.rp'); held = odd = null; bind(root); watch();
  }
  needList(); paint();
}
const visible = () => !!root?.isConnected && !!root.closest('.view')?.classList.contains('active');
const fissureKey = () => JSON.stringify([world.at, Object.values(liveFissures(world).by).flat().map(f => f.id || f.node)]);
/** Una fisura terminó, llegó el mundo en vivo o volvió el internet: se dibuja de nuevo solo si algo cambió. */
let watching = null;
const watch = () => { watching ??= setInterval(() => { if (!visible() || document.hidden) return; needList(); if (fissureKey() !== liveKey) paint(); }, 15000); };

function paint() {
  if (!root?.isConnected || !env) return;
  liveKey = fissureKey();
  const need = env.needed(), v = prefs(need), P = plan(need), o = optsOf(v), R = P.rank(o);
  set('#rp-ctl', controls(v, P)); set('#rp-best', bestHtml(R, P, o, v, need)); set('#rp-tr', tracesHtml(v, need, o)); set('#rp-pr', pricesHtml(R, P, v)); set('#rp-list', listHtml(R, P, o, v));
  return R;
}

/* ---------- controles ---------- */
/** Lo que escribiste y no se entendió, junto a su campo. */
const oddHtml = k => (odd?.k === k ? `<p class="rp-warn" role="alert">${icon('warn')}<span>${esc(`No entendí «${odd.v}». Escribe un número, como 25.`)}</span></p>` : '');
const chips = (label, k, l, on, extra = '') => `<div class="rp-f" role="group" aria-label="${esc(label)}"><span class="rp-l">${esc(label)}</span><div class="chips">${l.map(([x, n, ico]) => `<button class="chip${x === on ? ' active' : ''}" type="button" data-rp="${k}" data-v="${esc(x)}" data-k="${k}:${esc(x)}" aria-pressed="${x === on}">${ico || ''}<span>${esc(n)}</span></button>`).join('')}</div>${extra}</div>`;
const pick = (label, k, l, on) => `<label class="rp-f"><span class="rp-l">${esc(label)}</span><select data-rs="${k}" data-k="${k}">${l.map(([x, n]) => `<option value="${esc(x)}"${x === on ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
const check = (label, k, on, off) => `<label class="check"><input type="checkbox" data-rs="${k}" data-k="${k}"${on ? ' checked' : ''}${off ? ' disabled' : ''}> <span>${esc(label)}</span></label>`;
function controls(v, P) {
  const eras = [...new Set(P.relics.map(r => r.e))].filter(e => /^[A-Za-z]+$/.test(e));
  return `${chips('¿Qué quieres sacar?', 'by', Object.entries(CRITERIA).map(([k, n]) => [k, n, icon(BY_ICO[k])]), v.by)}
    ${v.by === 'mix' ? `<div class="rp-mix"><label><span>1 de platino equivale a estos ducados</span><input type="text" inputmode="numeric" data-rs="rate" data-k="rate" value="${rateOf(store.data)}"></label><label><span>Una pieza que me falta suma este platino</span><input type="text" inputmode="numeric" data-rs="need" data-k="need" value="${v.need}"></label></div>${oddHtml('rate')}${oddHtml('need')}` : ''}
    <div class="rp-two">${chips('Jugadores en el escuadrón', 'squad', LISTS.squad.map(n => [n, String(n)]), v.squad)}${chips('Era', 'era', [['all', 'Todas'], ...eras.map(e => [e, e, eraIcon(e)])], v.era)}</div>
    ${v.squad > 1 ? p('Todos abren la misma reliquia y tú te quedas con el mejor premio que salga.') : ''}
    <div class="rp-sel">${pick('Refinamiento', 'refine', [['best', 'El mejor'], ['thrifty', 'El que más rinde por traza'], ...REFINE.map((n, i) => [i, n])], v.refine)}
      ${pick('Bóveda', 'vault', [['all', 'Todas'], ['out', 'Se consiguen hoy'], ['in', 'En la bóveda']], v.vault)}
      ${pick('Con fisura activa', 'live', [['', 'No importa'], ['any', 'Cualquiera'], ['normal', 'Normal'], ['hard', 'Camino de Acero'], ['storm', 'Tormentas del Vacío']], v.live)}</div>
    <div class="rp-row1">${check(`Solo las que tengo (${mineOf()})`, 'mine', v.mine)}<button class="btn small ghost" type="button" data-rp="more" data-k="more" aria-expanded="${more}" aria-controls="rp-more">${icon(more ? 'up' : 'down')}<span>Más opciones</span></button></div>
    <div class="rp-more" id="rp-more"${more ? '' : ' hidden'}><div class="rp-sel">${pick('Qué precio usar', 'price', [['sell', 'La venta más baja'], ['buy', 'Lo que te pagan ya']], v.price)}${pick('Quién refina', 'who', [['all', 'Todo el escuadrón'], ['me', 'Solo yo']], v.who)}</div>${check('Si sale algo que me falta, me lo quedo siempre', 'first', v.first || v.by === 'missing', v.by === 'missing')}</div>`;
}

/* ---------- la mejor ---------- */
const pic = r => `<span class="r-pic"><img src="${IMG}${encodeURIComponent(r.img || '')}" alt="" loading="lazy">${eraIcon(r.e)}</span>`;
const prize = v => `${v.q > 1 ? v.q + ' × ' : ''}${String(v.n).replace(/^\d+ ?X /i, '')}`;
/** Sin ningún precio visto, «al menos 0 pl» no dice nada. */
const worth = (G, by) => (G.atLeast && G.value < EPS ? (by === 'ducats' ? 'Sin datos' : 'Sin precios') : G.text);
const guess = (by, G) => (by === 'plat' || by === 'mix' || G?.atLeast ? badge('Estimación', { ico: 'info' }) : '');
const topOf = G => (G.picks[0]?.pts > EPS ? G.picks[0] : null);
const tags = x => `${x.owned ? `<span class="tag meta">Tienes ${x.owned}</span>` : ''}${x.rel.v ? `<span class="tag vault">${icon('lock')}En la bóveda</span>${x.varzia ? `<span class="tag avail">${icon('trade')}Con Varzia</span>` : ''}` : '<span class="tag avail">Se consigue</span>'}${x.fissures?.length ? `<span class="tag rp-now">${icon('world')}Fisura activa</span>` : ''}`;
const btn = (k, text, ico, cls = 'btn small ghost', more = '') => `<button class="${cls}" type="button" data-rp="${k}" data-k="b:${k}"${more}>${icon(ico)}<span>${esc(text)}</span></button>`;
const block = (h, text, acts) => `<section class="af-panel rp-none"><h2>${esc(h)}</h2>${p(text)}<div class="rp-acts">${acts}</div></section>`;
/** Cómo conseguir una de la bóveda. Varzia cambia lo que vende: solo se afirma si se sabe qué trae hoy. */
function vaultText(rel, P) {
  const t = P.trader(rel);
  return t.until ? `Está en la bóveda, pero Varzia la vende por Aya hasta el ${new Date(t.until).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}.`
    : t.known ? 'Está en la bóveda y Varzia no la trae ahora: se consigue de otros jugadores.' : 'Está en la bóveda: se consigue de otros jugadores, o con Varzia cuando la traiga.';
}
function bestHtml(R, P, o, v, need) {
  const x = R.rows[0]; if (!x) return '';
  if (v.by === 'missing' && !need.size) return block('Primero di qué te falta', 'Marca algo como «Me falta» en el Arsenal y aquí verás qué reliquias te sirven.', btn('by', 'Ver por platino', 'plat', 'btn small', ' data-v="plat"'));
  if (x.value < EPS) {
    if (v.by === 'missing') return block('Ninguna de esta lista trae algo que te falte', 'Prueba con las que se consiguen hoy o con todas.', `${btn('wide', 'Ver las que se consiguen hoy', 'world', 'btn small', ' data-v="out"')}${btn('wide', 'Ver todas', 'relics', 'btn small ghost', ' data-v="all"')}`);
    if (x.G.atLeast) return block('Faltan precios para decirte cuál conviene', 'Actualízalos una vez y quedan guardados para cuando no haya internet.', run ? '' : btn('update', 'Actualizar precios', 'refresh', 'btn small'));
    return block('Con esto, ninguna destaca', 'Los premios de esta lista cuentan 0 con lo que elegiste. Cambia qué quieres sacar o los filtros.', btn('reset', 'Quitar filtros', 'filter'));
  }
  const { rel } = x, H = x.now || x, { G } = H, top = topOf(G), T = P.refine(rel, o), next = R.rows[1], ch = P.chance(rel, 10, { ...o, refine: H.refine }), f = easy(x.fissures || [])[0];   // H: tal como la tienes hoy
  const why = [];
  if (top) why.push(`<span>Lo mejor que trae:</span> <b data-no-tr>${esc(prize(top))}</b>${v.by === 'missing' ? '' : ` — <span>${esc(amount(v.by === 'ducats' ? top.du : v.by === 'mix' ? top.pts : top.pl, v.by))}</span>`}. <span>${top.p > .95 ? 'Te lo llevas casi siempre.' : `Te lo llevas ${esc(oneIn(top.p))} veces.`}</span>`);
  if (T.ready) why.push(`<span>${`Ya tienes ${T.ready} en ${esc(REFINE[T.best])}: ábrelas primero.`}</span>`);
  why.push(`${T.ready ? `<span>${`Para las que tienes en ${esc(REFINE[T.from])}:`}</span> ` : ''}<span>${esc(T.text)}</span>`);
  why.push(x.owned ? `<span>Ya tienes ${x.owned}.</span>` : rel.v ? `<span>${esc(vaultText(rel, P))}</span>` : '<span>No la tienes, pero se consigue hoy. Abre su detalle para ver dónde.</span>');
  if (f) why.push(`<span>Hay una fisura para abrirla:</span> ${fissure(f)}`); else if (x.fissures) why.push('<span>Ahora no hay una fisura para abrirla.</span>');
  if (next && next.value > EPS) why.push(`<span>Le sigue</span> <b data-no-tr>${esc(next.rel.n)}</b><span>, con ${esc(worth(next.G, v.by))}.</span>`);
  return `<section class="af-panel gold rp-best" aria-labelledby="rp-bh" data-tier="${esc(rel.e)}" data-relic="${esc(rel.n)}">
    <div class="rp-art">${pic(rel)}</div><div class="rp-bb">
    <h2 id="rp-bh"><span>${x.owned ? 'Abre' : 'Consigue y abre'}</span> <span data-no-tr>${esc(rel.n)}</span></h2><div class="rp-tags">${badge(REFINE[H.refine], { ico: 'relics', tone: 'gold' })}${tags(x)}</div>
    <p class="rp-big"><b>${esc(worth(G, v.by))}</b> <span>${v.by === 'missing' ? 'de sacar algo que te falta' : 'por apertura, en promedio'}</span> ${guess(v.by, G)}</p>
    ${x.now ? `<p class="rp-if">${icon('up')}<span>${`${esc(worth(x.G, v.by))} si la subes a ${esc(x.label)} por ${x.cost} trazas.`}</span></p>` : ''}
    ${p(v.by === 'missing' ? ch.text : `Si abres 10 así, serían unos ${amount(G.value * 10, v.by)} en total. En una sola puede salirte más o menos.`, 'rp-hint rp-cap')}
    <h3>Por qué</h3><ul class="rp-why">${why.map(w => `<li>${w}</li>`).join('')}</ul>
    ${[T.note, ...G.notes.filter(n => !R.notes.includes(n))].filter(Boolean).map(n => `<p class="rp-warn">${icon('warn')}<span>${esc(n)}</span></p>`).join('')}
    <div class="rp-acts"><button class="btn small ghost" type="button" data-rp="see" data-v="${esc(rel.n)}" data-k="b:see">${icon('eye')}<span>Ver sus premios</span></button></div></div></section>`;
}
/** Primero las normales: el Camino de Acero y las tormentas piden más. Entre iguales, la que más dura. */
const rough = f => (f.isStorm ? 2 : f.isHard ? 1 : 0), easy = l => [...l].sort((a, b) => rough(a) - rough(b));
const KIND = f => (f.isStorm ? 'Tormenta del Vacío' : f.isHard ? 'Camino de Acero' : '');
const fissure = f => `<span class="rp-fis"><b>${esc(missionName(f.missionType))}</b> <span data-no-tr>${esc(nodeName(f.node))}</span>${f.tier === 'Omnia' ? ' <span data-no-tr>(Omnia)</span>' : ''}${KIND(f) ? ` <span>${KIND(f)}</span>` : ''} <span>termina en</span> ${ends(f.expiry)}</span>`;

/* ---------- trazas ---------- */
function tracesHtml(v, need, o) {
  const mr = store.data.account?.mr, head = `<h2 id="rp-trh">En qué gastar tus trazas</h2><label class="rp-tl"><span>Trazas del Vacío que tienes</span><input type="text" inputmode="numeric" maxlength="6" data-rs="traces" data-k="traces" value="${v.traces ?? ''}" placeholder="0"></label>${oddHtml('traces')}${Number.isInteger(mr) ? p(`Con tu rango de maestría te caben ${maxTraces(mr)}.`) : ''}`;
  if (!mineOf()) return head + p('Anota cuántas reliquias tienes en «Mis reliquias» y aquí verás en cuáles gastarlas.');
  if (!v.traces) return head + p('Escribe cuántas tienes y te digo en cuáles reliquias tuyas rinden más.');
  // Solo las intactas: las que ya subiste no se vuelven a contar.
  const intact = Object.fromEntries(Object.keys(store.data.relics || {}).map(n => [n, store.relicSplit(n)[0]])), S = plan(need, intact).spend(v.traces, o);
  return `${head}${p(S.text, 'rp-say')}${S.list.length ? `<ul class="rp-sp" tabindex="0" aria-label="En cuáles gastarlas">${S.list.map(x => `<li><b data-no-tr>${x.k} × ${esc(x.n)}</b><span class="rp-to">${icon('go')}<span>${esc(x.label)}</span></span><small><span>${x.cost} trazas</span> <span>+${esc(amount(x.gain / x.k, o.by))} cada una</span></small></li>`).join('')}</ul>` : ''}
    ${S.left && S.list.length ? p(`Te sobran ${S.left} trazas.`) : ''}${p('Cuenta todas tus reliquias intactas, aunque un filtro las esconda. Las que ya refinaste se quedan como están.')}${S.notes.map(n => p(n)).join('')}`;
}

/* ---------- precios guardados ---------- */
function pricesHtml(R, P, v) {
  const names = R.rows.map(x => x.rel.n), U = P.updatePlan({ scope: names }), none = U.list === 1;
  const body = run ? `<div id="rp-run">${runHtml(run)}</div>${p('La lista se acomoda al terminar. Puedes seguir usando la app.')}<div class="rp-acts">${btn('stop', 'Detener', 'stop')}</div>`
    : `${p(none ? (list.busy ? 'Bajando la lista de warframe.market…' : U.text) : U.text)}${p(U.more)}${last ? p(last, 'rp-say') : ''}<div class="rp-acts">${btn('update', none ? 'Reintentar' : 'Actualizar precios', 'refresh', 'btn small', (none ? list.busy : !U.total) ? ' disabled' : '')}</div>`;
  return `<div class="rp-hd"><h2 id="rp-prh">Precios de esta lista</h2>${badge('Estimación', { ico: 'info' })}</div>${none ? '' : p(R.prices.text, 'rp-say') + p(R.prices.more)}${body}${p(v.by === 'missing' || v.by === 'ducats' ? 'Para lo que elegiste, los precios casi no cambian el orden.' : 'Son de warframe.market. Solo se consultan cuando tocas el botón, y se guardan en esta PC.')}`;
}

/* ---------- la lista ---------- */
const cell = (label, big, small = '', cls = '') => `<div class="rp-c${cls ? ' ' + cls : ''}"><small>${esc(label)}</small><b>${big}</b>${small ? `<span>${small}</span>` : ''}</div>`;
const idOf = n => 'rp-d-' + n.replace(/[^\w-]/g, '-');
function rowHtml(x, i, P, o, v) {
  const { rel, G } = x, top = topOf(G), T = P.refine(rel, o), up = T.levels.find(l => l.refine === (v.refine === 'thrifty' ? T.thrifty : T.best)), on = open.has(rel.n);
  const good = top ? name(prize(top)) : esc(G.blind.length ? 'Falta consultarlo' : v.by === 'missing' ? 'Nada que te falte' : 'Nada con esto');
  return `<li class="rp-row${i ? '' : ' first'}" data-relic="${esc(rel.n)}" data-tier="${esc(rel.e)}"><div class="rp-line">
    <span class="rp-n" data-no-tr>${i + 1}</span>${pic(rel)}<div class="rp-id"><h3 data-no-tr>${esc(rel.n)}</h3><div class="rp-tags">${tags(x)}</div></div>
    ${cell(PER[v.by], esc(worth(G, v.by)), esc(x.now ? `Si la subes a ${x.label}` : x.label), 'rp-v')}
    ${cell('Mejor premio', good, '', 'rp-p')}
    ${cell('Probabilidad', top ? esc(pctOf(top.p)) : '—', top ? esc(oneIn(top.p)) : '')}
    ${cell('¿Refinarla?', esc(T.worth ? `Sí, a ${up.label}` : T.unsure ? 'Faltan precios' : x.owned && T.levels.length < 2 ? 'Ya está lista' : 'No conviene'), T.worth ? `+${esc(amount(up.gain, v.by))} por ${up.cost} trazas` : '')}
    <button class="rp-x" type="button" data-rp="open" data-k="o:${esc(rel.n)}" aria-expanded="${on}" aria-controls="${idOf(rel.n)}" aria-label="Detalle de ${esc(rel.n)}">${icon(on ? 'up' : 'down')}</button></div>
    <div class="rp-d" id="${idOf(rel.n)}"${on ? '' : ' hidden'}>${on ? detail(x, T, P, o, v) : ''}</div></li>`;
}
const after = n => (n === 1 ? 'Con 1 apertura' : `Con ${n} aperturas`);
const NO_PRICE = { untrade: 'No se vende', empty: 'Nadie lo vende', nobuy: 'Nadie lo compra', unasked: 'Sin consultar', nolist: 'Sin consultar' };
const table = (label, head, rows) => `<div class="ri-tw" tabindex="0" role="region" aria-label="${esc(label)}"><table class="ri-t rp-t"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
function detail(x, T, P, o, v) {
  const { rel, G } = x, w = new Map(rel.r.map(w => [P.value(w, o).key, w])), top = topOf(G), solo = v.squad === 1;
  const prizes = G.picks.map(q => {
    const r = w.get(q.key), k = rarityKey(r.ra), t = env.target(q.u), st = env.state(r), text = prize(q);
    return `<tr${q === top ? ' class="best"' : ''}><th scope="row"><span class="rp-w"><span class="rp-rar" data-rar="${k}">${icon('rar-' + k, { label: RAR_NAMES[k] || '' })}</span>${t ? `<button class="rp-a" type="button" data-open="${esc(t.item.u)}" data-k="w:${esc(rel.n + q.u)}" data-no-tr>${esc(text)}</button>` : name(text)}</span></th>
      <td><b>${esc(pctOf(r.c[x.refine] / 100))}</b></td>${solo ? '' : `<td><b>${esc(pctOf(q.p))}</b></td>`}
      <td>${NO_PRICE[q.plWhy] ? `<span title="${esc(WHY[q.plWhy])}">${NO_PRICE[q.plWhy]}</span>` : `<b>${esc(amount(q.pl, 'plat'))}</b>${q.plWhy ? ' <small>oferta de compra</small>' : ''}${q.t ? ` <small>${esc(ago(Date.now() - q.t))}</small>` : ''}`}</td>
      <td>${q.duWhy ? '—' : q.du}</td><td>${st === 'need' ? badge('Te falta', { ico: 'goals', tone: 'energy' }) : st === 'have' ? `<span class="rp-ok">${icon('check')}<span>Ya la tienes</span></span>` : '—'}</td></tr>`;
  }).join('');
  const levels = T.levels.map(l => `<tr${l.refine === T.best && T.worth ? ' class="best"' : ''}><th scope="row"><span>${esc(l.label)}</span>${l.refine === T.best && T.worth ? ` ${badge('La que más da', { ico: 'check' })}` : ''}${l.refine === T.thrifty && T.worth && T.thrifty !== T.best ? ` ${badge('Rinde más por traza', { ico: 'check' })}` : ''}</th><td>${l.cost}</td><td><b>${esc(worth(l.G, v.by))}</b></td><td>${Math.abs(l.gain) < EPS ? '—' : `${l.gain < 0 ? '−' : '+'}${esc(amount(Math.abs(l.gain), v.by))}`}</td><td>${l.gain > EPS ? `+${esc(amount(l.per100, v.by))}` : '—'}</td></tr>`).join('');
  const H = x.now || x, C = P.chance(rel, 1, { ...o, refine: H.refine }), need = C.parts.length ? `<section><div class="rp-hd"><h4>Cuántas abrir para lo que te falta</h4><span class="rp-hint">${esc(H.label)}</span></div><ul class="rp-need">${C.parts.map(c => `<li><b data-no-tr>${esc(c.n)}</b>${c.k > 1 ? ` <span class="tag meta">Te faltan ${c.k}</span>` : ''}<span>${esc(pctOf(c.p))} en cada apertura</span><span>${after(c.half)}, la mitad de las veces ya ${c.k > 1 ? `tienes las ${c.k}` : 'la tienes'}</span><span>${after(c.most)}, 9 de cada 10 veces ya ${c.k > 1 ? `tienes las ${c.k}` : 'la tienes'}</span></li>`).join('')}</ul>${p(C.notes[0])}</section>` : '';
  const fs = x.fissures, n = x.owned, split = store.relicSplit(rel.n);
  return `<section><div class="rp-hd"><h4>Sus premios</h4><span class="rp-hint">${esc(x.label)}</span>${badge('Precios: estimación', { ico: 'info' })}</div>${table('Premios de ' + rel.n, ['Premio', solo ? 'Probabilidad' : 'Sale en la tuya', ...(solo ? [] : ['Te la llevas']), 'Precio', 'Ducados', '¿Te falta?'], prizes)}</section>
    <section><div class="rp-hd"><h4>¿Conviene refinarla?</h4>${guess(v.by, G)}</div>${T.ready ? p(`Ya tienes ${T.ready} en ${REFINE[T.best]}: ábrelas primero.`) : ''}${p(T.text, 'rp-say')}${p(T.note)}${table('Niveles de ' + rel.n, ['Nivel', 'Trazas', PER[v.by], 'Cambio', 'Ganas por cada 100 trazas'], levels)}</section>${need}
    <section class="rp-get"><h4>Dónde y con qué</h4>
      ${rel.v ? p(vaultText(rel, P)) : rel.loc?.length ? `<p class="rp-hint"><span>Se consigue en:</span> <span data-no-tr>${rel.loc.slice(0, 3).map(l => esc(place(l.l))).join(' · ')}</span></p>` : p('Se consigue hoy, pero los datos no dicen dónde.')}${p(dropsText(env.catalog()))}
      ${fs === null ? p(P.live('any').known ? `No se sabe qué fisura abre las reliquias ${rel.e}.` : P.live('any').text) : fs.length ? `<ul class="rp-fl">${easy(fs).slice(0, 3).map(f => `<li>${fissure(f)}</li>`).join('')}</ul>` : p('Ahora no hay una fisura para abrirla.')}
      <div class="rp-acts"><span class="rp-l">Cuántas tienes</span><div class="counter"><button type="button" data-rc="-1" data-k="m:${esc(rel.n)}" aria-label="Quitar una">−</button><span data-no-tr>${n}</span><button type="button" data-rc="1" data-k="a:${esc(rel.n)}" aria-label="Agregar una">+</button></div>
      ${split.slice(1).some(Boolean) ? `<span class="rp-hint">${split.map((q, k) => (q ? `<span>${esc(REFINE[k])}</span> <b data-no-tr>${q}</b>` : '')).filter(Boolean).join(' · ')}</span>` : ''}
      <button class="btn small ghost" type="button" data-rp="one" data-v="${esc(rel.n)}" data-k="1:${esc(rel.n)}"${run ? ' disabled' : ''}>${icon('refresh')}<span>Actualizar sus precios</span></button>
      <button class="btn small ghost" type="button" data-rp="mine" data-jump="${esc(rel.n)}" data-k="j:${esc(rel.n)}">${icon('relics')}<span>Ver en Mis reliquias</span></button></div></section>`;
}
function listHtml(R, P, o, v) {
  const head = `<div class="rp-hd"><h2 id="rp-lh">De mejor a peor</h2><span class="rp-hint">${R.total === 1 ? '1 reliquia' : `${R.total} reliquias`}</span>${R.total ? guess(v.by) : ''}</div>`;
  if (!R.total) return `${head}<div class="empty"><span>${esc(R.empty)}</span><div class="rp-acts">${btn('reset', 'Quitar filtros', 'filter')}${o.q.trim() ? btn('mine', 'Buscarla en Mis reliquias', 'search', 'btn small ghost') : ''}</div></div>`;
  const notes = R.notes.filter(n => n !== TXT.nNoList), rest = R.total - shown;
  return `${head}${p(v.by === 'missing' ? 'La probabilidad de que en una apertura salga al menos una pieza que te falta. Sale de las tablas del juego.' : 'Lo que te llevas en promedio en cada apertura. Entre más alto, mejor.')}${notes.map(n => p(n)).join('')}
    <ol class="rp-rows">${R.rows.slice(0, shown).map((x, i) => rowHtml(x, i, P, o, v)).join('')}</ol>${rest > 0 ? `<div class="rp-acts">${btn('page', `Ver ${Math.min(PAGE, rest)} más`, 'down')}</div>` : ''}`;
}

/* ---------- lo que tocas ---------- */
const NUMS = { traces: MAX_TRACES, rate: RATE.max, need: 500 };   // campos donde escribes, con su tope
/** Cambia una elección, dibuja y dice cuál quedó primera. */
function apply(change) {
  choose(change); shown = PAGE;
  const R = paint(), x = R?.rows[0]; say(!R ? '' : !x ? R.empty : x.value < EPS ? '' : `La mejor: ${x.rel.n}, ${x.G.text}.`);
}
function toggle(n, on = !open.has(n)) { if (on) open.add(n); else open.delete(n); paint(); }
const names = () => { const need = env.needed(); return plan(need).rank(optsOf(prefs(need))).rows.map(x => x.rel.n); };
const DO = {
  by: b => apply({ by: b.dataset.v }), squad: b => apply({ squad: Number(b.dataset.v) }), era: b => apply({ era: b.dataset.v }),
  more: () => { more = !more; paint(); },
  wide: b => apply({ mine: false, vault: b.dataset.v, era: 'all', live: '' }), reset: () => apply({ mine: false, vault: 'all', era: 'all', live: '' }),
  update: () => { update(names()); }, one: b => { update([b.dataset.v]); }, stop: () => { if (run) { run.stop = true; step(run); } },
  page: () => { const at = shown; shown += PAGE; paint(); root.querySelectorAll('.rp-row')[at]?.querySelector('.rp-x')?.focus({ preventScroll: true }); },
  open: b => toggle(b.closest('[data-relic]').dataset.relic), mine: b => env.mine(!b.dataset.jump),   // con data-jump, la sección busca esa reliquia y dibuja
  see: b => { toggle(b.dataset.v, true); const row = [...root.querySelectorAll('.rp-row')].find(r => r.dataset.relic === b.dataset.v); row?.scrollIntoView({ block: 'start' }); row?.querySelector('.rp-x')?.focus({ preventScroll: true }); },
};
function bind(el) {
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-rp]'); if (b) return DO[b.dataset.rp]?.(b);
    const line = e.target.closest('.rp-line'); if (line && !e.target.closest('button, a')) toggle(line.closest('[data-relic]').dataset.relic);
  });
  el.addEventListener('change', e => {
    e.stopPropagation();   // la sección escucha los suyos: aquí ya se dibuja
    const x = e.target, k = x.dataset.rs; if (!k) return;
    if (k in NUMS) {
      const s = x.value.trim(), n = s || k !== 'traces' ? wholeOf(s, NUMS[k]) : null; odd = s && n === null ? { k, v: s.slice(0, 20) } : null;
      $(k === 'traces' ? '#rp-tr' : '#rp-ctl')._h = null;   // el campo vuelve a mostrar lo que quedó guardado
      if (n !== null && k === 'rate') store.setSetting('ducatRate', Math.max(RATE.min, n));
      return k === 'traces' ? (odd || choose({ traces: n }), paint()) : apply(n === null || k === 'rate' ? {} : { need: n });
    }
    apply({ [k]: x.type === 'checkbox' ? x.checked : k === 'refine' && /^\d$/.test(x.value) ? Number(x.value) : x.value });
  });
  let timer; el.addEventListener('input', e => { if (e.target.dataset.rs !== 'traces') return; const v = e.target.value.trim(), n = wholeOf(v, MAX_TRACES); clearTimeout(timer); if (v && n === null) return;   // a medio escribir: se dice al soltar el campo
    timer = setTimeout(() => { odd = null; choose({ traces: n }); paint(); }, 200); });
}
