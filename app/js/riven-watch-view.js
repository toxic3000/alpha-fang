// La pestaña «Buscar y avisar» de Rivens: estado del vigilante, crear y editar búsquedas, y lo que encontró. El motor es riven-watch.js; aquí solo se dibuja y se toca.
// Nada se compra ni se manda: el mensaje para el vendedor se copia y lo pegas tú.
//
// rivens.js la conecta con makeWatchTab(ctx) → { shell, paint, badge, bind, start(lo que se busca) }
//   ctx: { $, set, say, toast, redraw, reopen, on(): la pestaña está a la vista, K(): datos listos o null, bar(): elegir arma, slug(), u(), pick(slug, u), mine(slug): los tuyos de esa arma, compare(hallazgo, búsqueda, id del tuyo) }
// En el HTML: data-rw = botón (ACT); data-rwf = campo del formulario; data-k conserva el foco al redibujar.
import { store } from './store.js';
import { t, locale } from './i18n.js';
import { span } from './plan-core.js';
import { copyText } from './net.js';
import { emptyState, badge } from './look.js';
import { icon, polIcon } from './icons.js';
import { esc, vh } from './build-card.js';
import * as core from './riven-core.js';
import * as view from './riven-view.js';
import { LIM } from './riven-watch-core.js';
import { watch as real } from './riven-watch.js';

const FEW = 6, MAX_POS = 12, EVERY = [5, 10, 15, 30, 60, 120, 240], HOURLY = [1, 3, 6, 10, 20, 30];
/** Campos de número: desde, hasta. Vacío = no importa. */
const NUM = { max: [1, 1000000], score: [1, 100], rolls: [0, 9999], mr: [0, 99] };
const blank = () => ({ id: null, name: '', pos: [], need: 0, mode: 'any', ok: null, ban: null, bare: true, max: '', score: '', rolls: '', mr: '', pol: '', seller: 'ingame', direct: true, every: LIM.every[1] });
const nb = (n, loc) => n.toLocaleString(loc);
const ago = ms => span(Math.max(1, (Date.now() - ms) / 6e4));
/** «1,500» → 1500. null si está vacío; NaN si no es un entero dentro de sus límites. */
export function readNum(k, v) {
  const s = String(v ?? '').replace(/[\s,]/g, ''), [lo, hi] = NUM[k]; if (!s) return null;
  return /^\d{1,9}$/.test(s) && +s >= lo && +s <= hi ? +s : NaN;
}
const btn = (act, ico, text, { cls = 'btn small ghost', at = '', key = act } = {}) => `<button class="${cls}" type="button" data-rw="${act}" data-k="rw-${key}" ${at}>${icon(ico)}<span>${text}</span></button>`;
const err = why => (why ? `<p class="ri-err" role="alert">${icon('warn')}<span>${esc(why)}</span></p>` : '');
const opts = (l, on) => l.map(([v, n]) => `<option value="${v}"${String(v) === String(on) ? ' selected' : ''}>${n}</option>`).join('');

/* ---------- textos del estado ---------- */
/** → { ico, title, text } */
export function stateText(st, now = Date.now()) {
  const left = Math.max(1, (st.until - now) / 6e4), again = `Se intenta otra vez en unos ${span(left)}.`;
  return {
    stopped: { ico: 'pause', title: 'El vigilante no está en marcha', text: 'Cierra y abre la app para que arranque.' },
    off: { ico: 'pause', title: 'El vigilante está apagado', text: 'No consulta ni avisa hasta que lo enciendas.' },
    empty: { ico: 'info', title: 'No hay búsquedas activas', text: 'Crea una o activa alguna de las que tienes.' },
    nodata: { ico: 'warn', title: 'No se pudieron leer los datos de los Rivens', text: 'Cierra y abre la app.' },
    quiet: { ico: 'pause', title: 'En silencio', text: 'No consulta ni avisa mientras dure el silencio que pusiste en Avisos.' },
    offline: { ico: 'warn', title: 'Sin internet', text: 'Sigue solo en cuanto vuelva la conexión.' },
    wait: { ico: 'warn', title: 'Warframe Market pidió esperar', text: again },
    retry: { ico: 'warn', title: 'Warframe Market no contestó', text: again },
    asking: { ico: 'refresh', title: 'Consultando Warframe Market…', text: '' },
    idle: { ico: 'eye', title: st.active === 1 ? 'Vigilando 1 búsqueda' : `Vigilando ${st.active} búsquedas`, text: '' },
  }[st.state];
}
/** Cuándo le toca a una búsqueda. */
export function nextText(s, st, now = Date.now()) {
  if (!s.on) return 'En pausa: no se consulta.';
  const why = { stopped: 'No se consulta: el vigilante no está en marcha.', off: 'No se consulta: el vigilante está apagado.', quiet: 'Se consulta al terminar el silencio.', offline: 'Se consulta cuando vuelva la conexión.', nodata: 'No se consulta: faltan los datos de los Rivens.' }[st.state];
  const left = Math.max(s.run.next, st.until || 0) - now;
  return why || (left < 6e4 ? 'Próxima consulta en un momento.' : `Próxima consulta en unos ${span(left / 6e4)}.`);
}
const SELLER = { ingame: 'Vendedor en el juego', online: 'Vendedor en línea', any: 'Cualquier vendedor' };

/* ---------- la pestaña ---------- */
export function makeWatchTab(ctx) {
  let watch = real, off = null, D = null, errs = {}, saving = false, gone = null, more = new Set(), fresh = new Set(), held = false, late = false, memo = new WeakMap();
  const { $, set, say, toast } = ctx, K = () => ctx.K(), gun = slug => K()?.bySlug.get(slug), nameOf = slug => gun(slug)?.name || slug;
  const attrs = slug => (gun(slug) ? core.attrsFor(gun(slug), K().R) : []), label = (l, k) => l.find(a => a.slug === k)?.label || k;
  /** El objeto con el que se califica: el mismo que usa el vigilante. */
  const itemOf = (slug, u) => { const l = gun(slug)?.items || []; return l.find(i => i.u === u) || l.find(i => store.status(i.u) === 'owned') || l[0] || null; };
  const tips = (slug, u) => { const it = itemOf(slug, u), S = it ? core.suggest(it, K().R) : null; return S?.ok ? S : null; };
  /** Lo que ya se calculó no se repite en cada dibujo. */
  function once(key, fn) { const R = K().R; let m = memo.get(R); if (!m || m.size > 2000) memo.set(R, m = new Map()); if (!m.has(key)) m.set(key, fn()); return m.get(key); }

  /* ---------- formulario ---------- */
  /** Las malas que casi no estorban y las que más quitan: el mismo criterio que en «Por arma». */
  const softOf = S => (S ? S.neg.filter(x => x.helps || (x.unseen && !x.care) || x.index > -.5).map(x => x.k) : []), badOf = S => (S ? S.neg.filter(x => !x.helps && !x.unseen && x.index <= -.5).map(x => x.k).reverse() : []);
  const fromS = s => ({ ...blank(), id: s.id, on: s.on, weapon: s.weapon, name: s.name, pos: [...s.pos], need: s.need, mode: s.neg.mode, ok: s.neg.mode === 'ok' ? [...s.neg.list] : null, ban: s.neg.mode === 'ban' ? [...s.neg.list] : null, bare: s.neg.bare, pol: s.pol || '', seller: s.seller, direct: s.direct, every: s.every, ...Object.fromEntries(Object.keys(NUM).map(k => [k, s[k] ?? ''])) });
  const toS = () => ({ id: D.id, on: D.on !== false, weapon: ctx.slug(), u: ctx.u(), name: D.name, pos: D.pos, need: D.need, neg: { mode: D.mode, list: D[D.mode] || [], bare: D.bare }, pol: D.pol || null, seller: D.seller, direct: D.direct, every: +D.every, ...Object.fromEntries(Object.keys(NUM).map(k => [k, readNum(k, D[k])])) });
  /** Al cambiar de arma se quitan las estadísticas que la nueva no puede tener. */
  function fit() {
    const slug = ctx.slug(); if (!slug || D.at === slug) return;
    const l = attrs(slug), can = (list, f) => list && list.filter(k => l.some(a => a.slug === k && a[f]));
    D.pos = can(D.pos, 'canBeBuff'); D.ok = can(D.ok, 'canBeCurse'); D.ban = can(D.ban, 'canBeCurse'); D.at = slug; errs = {}; tidyNeed();
  }
  /** Un Riven no pasa de tres buenas: con más elegidas, se piden al menos tres. */
  function tidyNeed() { if (D.pos.length > 3 && !D.need) D.need = 3; if (D.need >= D.pos.length) D.need = 0; }
  function chips(list, on, group, good, l) {
    return `<div class="chips">${list.map(k => { const yes = on.includes(k); return `<button class="chip${yes ? ' active' : ''}" type="button" data-rw="pick" data-g="${group}" data-s="${esc(k)}" data-k="rw-${group}-${esc(k)}" aria-pressed="${yes}">${icon(yes ? 'check' : good ? 'plus' : 'minus')}<span>${esc(label(l, k))}</span></button>`; }).join('')}</div>`;
  }
  /** Primero las sugeridas para el arma; las demás, plegadas y con cuántas elegiste ahí. */
  function group(all, first, on, g, good, l) {
    const top = first.filter(k => all.includes(k)), rest = all.filter(k => !top.includes(k)).sort((x, y) => t(label(l, x)).localeCompare(t(label(l, y)))), n = rest.filter(k => on.includes(k)).length;
    const far = rest.filter(k => l.find(a => a.slug === k)?.isAdvancedTrait), body = chips(rest.filter(k => !far.includes(k)), on, g, good, l) + (far.length ? `<p class="ri-hint">Solo con Riven Splicing</p>${chips(far, on, g, good, l)}` : '');
    if (!top.length) return body;
    return `${chips(top, on, g, good, l)}${rest.length ? `<details data-d="rw-${g}"><summary>${n ? `Las demás (${n} de ${rest.length} elegidas)` : `Las demás (${rest.length})`}</summary>${body}</details>` : ''}`;
  }
  const field = (k, text) => `<div class="rw-num"><label class="ri-f"><span>${text}</span><input type="text" inputmode="numeric" maxlength="9" autocomplete="off" data-rwf="${k}" data-k="rw-f-${k}" value="${esc(D[k])}" placeholder="No importa" aria-describedby="rw-e-${k}" aria-invalid="${!!errs[k]}"></label><div id="rw-e-${k}">${err(errs[k])}</div></div>`;
  function formHtml() {
    const slug = ctx.slug(), l = attrs(slug), S = tips(slug, ctx.u()), all = f => l.filter(a => a[f]).map(a => a.slug), good = S ? S.stats.filter(x => x.index > 0).slice(0, 8).map(x => x.k) : [];
    const n = D.pos.length, MODES = [['any', 'Cualquier mala'], ['ok', 'Solo estas malas'], ['ban', 'Todas menos estas'], ['none', 'Sin mala']], other = D.id && D.weapon !== slug;
    const sel = (k, text, list, on) => `<label class="ri-f"><span>${text}</span><select data-rwf="${k}" data-k="rw-f-${k}">${opts(list, on)}</select></label>`;
    return `${other ? `<p class="ri-warn">${icon('warn')}<span>Cambiaste el arma: al guardar se borra lo que esta búsqueda ya encontró.</span></p>` : ''}
      <fieldset class="rw-set"><legend>Buenas que buscas</legend><p class="ri-hint">${S ? 'Primero, las que más le convienen a esta arma, según nuestra estimación.' : 'No hay datos de daño de esta arma, así que no se sugiere ninguna.'}</p>
        ${group(all('canBeBuff'), good, D.pos, 'pos', true, l)}
        <div class="ri-bar1">${S ? btn('best', 'star', 'Elegir el mejor trío') : ''}${n > 1 ? `<label class="ri-f line"><span>Debe tener</span><select data-rwf="need" data-k="rw-f-need">${opts([...(n <= 3 ? [[0, 'Todas las elegidas']] : []), ...[1, 2, 3].filter(k => k < n).map(k => [k, `Al menos ${k}`])], D.need)}</select></label>` : ''}</div>${err(errs.pos || errs.need)}</fieldset>
      <fieldset class="rw-set"><legend>Y la mala</legend><div class="chips" role="group" aria-label="Qué malas aceptas">${MODES.map(([k, text]) => `<button class="chip${D.mode === k ? ' active' : ''}" type="button" data-rw="mode" data-m="${k}" data-k="rw-m-${k}" aria-pressed="${D.mode === k}">${icon(D.mode === k ? 'check' : 'minus')}<span>${text}</span></button>`).join('')}</div>
        ${D.mode === 'ok' || D.mode === 'ban' ? `<p class="ri-hint">${D.mode === 'ok' ? (S ? 'Primero, las que casi no le estorban a esta arma, según nuestra estimación.' : 'Elige las que aceptas.') : S ? 'Primero, las que más daño le quitan a esta arma, según nuestra estimación.' : 'Elige las que no quieres.'}</p>${group(all('canBeCurse'), D.mode === 'ok' ? softOf(S) : badOf(S).slice(0, 8), D[D.mode] || [], D.mode, false, l)}` : ''}
        ${D.mode === 'ok' ? `<label class="check"><input type="checkbox" data-rwf="bare" data-k="rw-f-bare"${D.bare ? ' checked' : ''}> <span>También vale si no tiene mala</span></label>` : ''}${err(errs.neg)}</fieldset>
      <div class="rw-nums">${field('max', 'Precio máximo en platino')}${S ? field('score', 'Calificación mínima, estimada') : ''}${sel('seller', 'Quién lo vende', [['ingame', 'Quien esté en el juego'], ['online', 'Quien esté en el juego o en el sitio'], ['any', 'Cualquiera']], D.seller)}</div>
      ${D.pos.length || D.max || D.score ? '' : `<p class="ri-hint">Sin estadísticas, precio ni calificación, casi cualquier Riven de esta arma cumple.</p>`}
      <details data-d="rw-more"><summary>Más opciones</summary><div class="rw-nums">${field('rolls', 'Ciclos, como máximo')}${field('mr', 'Maestría que pide, como máximo')}${sel('pol', 'Polaridad', [['', 'No importa'], ...core.POLS.map(p => [p, p[0].toUpperCase() + p.slice(1)])], D.pol)}${sel('every', 'Consultar cada', EVERY.concat(EVERY.includes(+D.every) ? [] : [+D.every]).sort((x, y) => x - y).map(m => [m, span(m)]), D.every)}
        <label class="ri-f"><span>Nombre (opcional)</span><input type="text" maxlength="60" autocomplete="off" data-rwf="name" data-k="rw-f-name" value="${esc(D.name)}"></label></div>
        <label class="check"><input type="checkbox" data-rwf="bids" data-k="rw-f-bids"${D.direct ? '' : ' checked'}> <span>Incluir también las subastas</span></label></details>
      ${err(errs.weapon || errs.list || errs.data)}
      <div class="ri-acts"><button class="btn" type="submit" data-rw="save" data-k="rw-save"${saving ? ' disabled' : ''}>${icon('check')}<span>${D.id ? 'Guardar cambios' : 'Guardar y vigilar'}</span></button>${errs.list && D.on !== false && watch.list().length < LIM.saved ? btn('rest', 'pause', 'Guardarla en pausa', { cls: 'btn ghost' }) : ''}${btn('cancel', 'close', 'Cancelar', { cls: 'btn ghost' })}</div>`;
  }
  async function save(on) {
    if (!D || saving) return;
    const d = D, was = d.on; if (on !== undefined) d.on = on;
    errs = {}; for (const k of Object.keys(NUM)) if (Number.isNaN(readNum(k, d[k])) && (k !== 'score' || tips(ctx.slug(), ctx.u()))) errs[k] = `Escribe un número entero de ${nb(NUM[k][0], locale())} a ${nb(NUM[k][1], locale())}, o déjalo vacío.`;
    if (!Object.keys(errs).length) {
      const s = toS(); if (Number.isNaN(s.score) || !tips(s.weapon, s.u)) s.score = null;
      saving = true; let r; try { r = await watch.save(s); } finally { saving = false; }
      if (D !== d) return;   // la cancelaste mientras tanto
      if (r.ok) { D = null; ctx.redraw(); $(`#rw-s-${r.id}`)?.focus(); toast(d.id ? 'Cambios guardados' : 'Búsqueda guardada'); return say(d.id ? 'Cambios guardados' : 'Búsqueda guardada'); }
      errs = Object.fromEntries(r.errs.map(e => [e.field, e.why])); d.on = was;
    }
    paintForm(); if ((errs.rolls || errs.mr) && $('[data-d="rw-more"]')) $('[data-d="rw-more"]').open = true;
    ($('#rw-form [aria-invalid="true"]') || $('#rw-form .ri-err')?.closest('fieldset')?.querySelector('.chip') || $('[data-k="rw-rest"]') || $('[data-k="rw-save"]'))?.focus();
  }

  /* ---------- lo guardado y lo encontrado ---------- */
  const cond = (ico, text, cls = '') => `<li${cls ? ` class="${cls}"` : ''}>${icon(ico)}<span>${esc(text)}</span></li>`;
  function condsHtml(s) {
    const l = attrs(s.weapon), loc = locale(), { mode, list, bare } = s.neg, negs = list.slice(0, 4).map(k => cond(mode === 'ok' ? 'minus' : 'close', label(l, k), 'neg')).join('') + (list.length > 4 ? `<li><span>${`y ${list.length - 4} más`}</span></li>` : '');
    const line = (title, items) => `<div><dt>${title}</dt><dd><ul>${items}</ul></dd></div>`;
    return `<dl class="rw-conds">${line(!s.pos.length ? 'Buenas' : s.need ? `Al menos ${s.need} de estas buenas` : s.pos.length > 1 ? 'Todas estas buenas' : 'Esta buena', s.pos.length ? s.pos.map(k => cond('plus', label(l, k))).join('') : cond('check', 'Cualquiera'))}
      ${line(mode === 'ban' ? 'Sin ninguna de estas malas' : mode === 'ok' ? (bare ? 'Sin mala o con una de estas' : 'Con una de estas malas') : 'Mala', mode === 'any' ? cond('check', 'Cualquiera') : mode === 'none' ? cond('close', 'Sin mala') : negs)}
      ${line('Además', [s.max !== null && cond('plat', `Hasta ${nb(s.max, loc)} pl`), s.score !== null && cond('star', `Calificación estimada de ${s.score} o más`), s.rolls !== null && cond('refresh', s.rolls === 1 ? 'Hasta 1 ciclo' : `Hasta ${nb(s.rolls, loc)} ciclos`), s.mr !== null && cond('mastery', `Maestría ${s.mr} o menos`), s.pol && `<li>${polIcon(s.pol)}<span>${s.pol[0].toUpperCase() + s.pol.slice(1)}</span></li>`, cond('account', SELLER[s.seller]), !s.direct && cond('trade', 'También subastas'), cond('refresh', `Cada ${span(s.every)}`)].filter(Boolean).join(''))}</dl>`;
  }
  /** El tuyo contra el que se compara: el de mejor calificación de esa arma. */
  function bestMine(slug, u) {
    const l = ctx.mine(slug).map(x => ({ ...x, s: once('m' + u + JSON.stringify(x.r), () => core.score({ ...x.r, weapon: slug }, itemOf(slug, u), K().R)) }));
    return l.filter(x => !x.s.errs?.length).sort((x, y) => (y.s.total ?? y.s.roll ?? 0) - (x.s.total ?? x.s.roll ?? 0))[0] || null;
  }
  const rivenOf = (f, s, rank = 8) => ({ weapon: s.weapon, pos: f.pos, neg: f.neg, pol: f.pol, name: f.name, rank });
  /** Su calificación, como la hace el vigilante: a rango 8; si por el redondeo no cuadra, con el rango del anuncio. */
  function grade(f, s) {
    return once(`f${s.weapon}|${s.u}|${f.rank}|${JSON.stringify([f.pos, f.neg])}`, () => { const it = itemOf(s.weapon, s.u), at = k => { const r = rivenOf(f, s, k); return { r, s: core.score(r, it, K().R) }; }, x = at(8); return x.s.errs?.length && f.rank !== null && f.rank < 8 ? [at(f.rank), x].find(y => !y.s.errs?.length) || x : x; });
  }
  function foundHtml(f, s, me) {
    const loc = locale(), g = grade(f, s), odd = !!g.s.errs?.length, at = `data-id="${esc(s.id)}" data-ad="${esc(f.id)}"`, ref = view.adRef(f), pl = v => `<b class="ri-pl"><span data-no-tr>${nb(v, loc)}</span>${icon('plat')}${vh('platinos')}</b>`;
    const v = me && !odd ? once(`v${s.weapon}|${s.u}|${f.id}|${JSON.stringify([f.pos, f.neg, me.r])}`, () => view.verdict(core.compare({ ...me.r, weapon: s.weapon }, g.r, { item: itemOf(s.weapon, s.u) }, K().R), me.s, g.s, { ad: true })) : null;
    const facts = [f.rolls !== null && (f.rolls === 1 ? '1 ciclo' : `${f.rolls} ciclos`), f.mr !== null && `Maestría ${f.mr}`, f.rank !== null && `Rango ${f.rank} de 8`].filter(Boolean);
    return `<li class="ri-ad rw-f" data-ad-id="${esc(f.id)}"><div class="rw-body"><div><div class="ri-ad-h"><b data-no-tr>${esc(f.name || 'Riven')}</b>${polIcon(f.pol)}${f.k === 'drop' ? badge('Bajó de precio', { tone: 'gold', ico: 'down' }) : f.un || fresh.has(f.id) ? badge('Nuevo', { tone: 'energy', ico: 'star' }) : ''}</div>
      <p class="ri-adp">${f.price === null ? '<span>Sin precio</span>' : pl(f.price)}${f.k === 'drop' && f.from !== null ? `<span>Antes: ${nb(f.from, loc)} pl</span>` : ''}<span>${f.kind === 'bid' ? 'Subasta' : 'Venta directa'}</span></p></div>
        ${g.s.ok ? `<div class="rw-grade">${view.gradeRing(g.s)}<b>${esc(g.s.word)}</b><small>Estimación</small></div>` : ''}</div>
      <ul class="ri-adst">${g.s.stats.map(x => `<li data-good="${x.good}"><span class="ri-n">${icon(x.good ? 'up' : 'down')}${vh(x.good ? 'Buena' : 'Mala')} <b data-no-tr>${esc(x.text)}</b> <span>${esc(x.label)}</span></span>${view.letter(odd ? null : x.roll)}</li>`).join('')}</ul>
      ${odd ? `<p class="ri-warn">${icon('warn')}<span>Sus números no cuadran con esta arma: pídele una captura antes de comprar.</span></p>` : g.s.ok ? '' : `<p class="ri-hint">${esc(g.s.why)}</p>`}
      ${v ? `<div class="rw-vs" data-pick="${v.pick || ''}">${icon(v.pick === 'b' ? 'up' : v.pick === 'a' ? 'down' : 'minus')}<div><b>${v.title}</b><small><span>Frente a tu</span> <span data-no-tr>${esc(me.name || 'Riven')}</span></small><small>${esc(v.why[0])}</small></div></div>` : ''}
      <p class="ri-who"><b data-no-tr>${esc(f.owner || '?')}</b> · <span>${{ ingame: 'En el juego', online: 'En línea' }[f.st] || 'Desconectado'}</span>${facts.map(x => ` · <span>${x}</span>`).join('')} · <span>Visto hace ${ago(f.at)}</span></p>
      <div class="ri-acts">${f.owner ? btn('copy', 'copy', 'Copiar mensaje', { at, key: `c-${s.id}-${f.id}` }) : ''}${v ? btn('cmp', 'refresh', 'Comparar con el tuyo', { at, key: `x-${s.id}-${f.id}` }) : ''}${ref ? `<a class="btn small ghost" href="https://warframe.market/${ref}" data-wfm="${ref}" data-k="rw-o-${esc(s.id)}-${esc(f.id)}" target="_blank" rel="noopener">${icon('external')}<span>Abrir el anuncio</span></a>` : ''}</div></li>`;
  }
  function searchHtml(s, st) {
    const r = s.run, id = esc(s.id), at = `data-id="${id}"`, now = r.found.filter(f => !f.gone), past = r.found.filter(f => f.gone), open = more.has(s.id), me = bestMine(s.weapon, s.u), n = now.filter(f => f.un || fresh.has(f.id)).length;
    const cards = l => `<ul class="ri-adl">${l.map(f => foundHtml(f, s, me)).join('')}</ul>`, B = (act, ico, text) => btn(act, ico, text, { at, key: `${act}-${id}` });
    return `<section class="af-panel rw-s" data-on="${s.on}" aria-labelledby="rw-s-${id}"><header>${view.pict(gun(s.weapon)?.img, 'ri-wpic')}<div class="rw-id"><h3 id="rw-s-${id}" tabindex="-1" data-no-tr>${esc(s.name || nameOf(s.weapon))}</h3>${s.name ? `<small data-no-tr>${esc(nameOf(s.weapon))}</small>` : ''}</div>
        ${s.on ? badge('Activa', { ico: 'eye', tone: 'energy' }) : badge('En pausa', { ico: 'pause' })}${n ? badge(n === 1 ? '1 nuevo' : `${n} nuevos`, { tone: 'gold', ico: 'star' }) : ''}</header>
      ${condsHtml(s)}
      <p class="rw-when"><span>${r.last ? `Última consulta hace ${ago(r.last)}.` : 'Todavía no se consulta.'}</span> <span>${nextText(s, st)}</span>${r.last ? ` <span>${r.n === 1 ? 'En la última cumplía 1 anuncio.' : r.n ? `En la última cumplían ${r.n} anuncios.` : 'En la última no cumplía ninguno.'}</span>` : ''}</p>
      ${r.err === 'bad' ? `<p class="ri-warn">${icon('warn')}<span>Warframe Market no aceptó esta búsqueda. Edítala; si no, se intenta otra vez en unas horas.</span></p>` : ''}${r.cut ? `<p class="ri-warn">${icon('info')}<span>Market solo enseña los ${core.ADS_MAX} más baratos: puede faltar alguno más caro.</span></p>` : ''}
      <div class="ri-acts">${s.on ? B('now', 'refresh', 'Consultar ahora') + B('pause', 'pause', 'Pausar') : B('play', 'play', 'Activar')}${B('edit', 'edit', 'Editar')}<button class="btn small ghost" type="button" data-rw="del" data-k="rw-del-${id}" ${at} aria-label="Borrar la búsqueda" title="Borrar la búsqueda">${icon('trash')}</button></div>
      ${r.found.length ? `<h4>Lo que encontró</h4>${me ? '' : `<p class="ri-hint">${ctx.mine(s.weapon).length ? 'El que tienes en Mis Rivens lleva números que no cuadran: corrígelo y aquí se compara con cada uno.' : 'Guarda en Mis Rivens el que tienes de esta arma y aquí se compara con cada uno.'}</p>`}
        ${now.length ? cards(open ? now : now.slice(0, FEW)) : '<p class="ri-hint">Ahora no queda ninguno a la venta.</p>'}
        <div class="ri-acts">${now.length > FEW ? B('more', open ? 'up' : 'down', open ? 'Ver menos' : `Ver los ${now.length}`) : ''}${B('clear', 'close', 'Vaciar lo encontrado')}</div>
        ${past.length ? `<details data-d="rw-g-${id}"><summary>${past.length === 1 ? '1 que ya no cumple o ya no está' : `${past.length} que ya no cumplen o ya no están`}</summary>${cards(past)}</details>` : ''}` : r.last && s.on ? '<p class="ri-hint">Nada todavía. En cuanto salga uno, te aviso.</p>' : ''}</section>`;
  }
  const goneHtml = () => `<div class="af-panel rw-gone"><p><span>Borraste la búsqueda</span> <b data-no-tr>${esc(gone.s.name || nameOf(gone.s.weapon))}</b></p>${btn('undo', 'undo', 'Deshacer', { cls: 'btn small' })}</div>`;
  function statusHtml(st) {
    const x = stateText(st), next = st.state === 'idle' ? nextText({ on: true, run: { next: st.until } }, st) : '';
    return `<div class="rw-top" data-state="${st.state}">${icon(x.ico)}<div><h2 id="rw-sth">${x.title}</h2>${x.text || next ? `<p>${x.text || next}</p>` : ''}</div>${st.on ? btn('off', 'pause', 'Apagar', { cls: 'btn small ghost', key: 'onoff' }) : btn('on', 'play', 'Encender', { cls: 'btn small', key: 'onoff' })}</div>
      <p class="rw-honest">${icon('info')}<span>Solo busca y avisa mientras la app está abierta. Si la cierras del todo, se detiene; si en Apariencia elegiste que siga junto al reloj al cerrarla, sigue buscando.</span></p>
      <div class="ri-bar1"><span class="rw-fact"><span>Activas</span> <b data-no-tr>${st.active} / ${LIM.on}</b></span><span class="rw-fact"><span>Avisos en la última hora</span> <b data-no-tr>${st.told} / ${st.perHour}</b></span>
        <label class="ri-f line"><span>Avisos por hora, como máximo</span><select data-rwf="hour" data-k="rw-hour">${opts([...new Set([...HOURLY, st.perHour])].sort((a, b) => a - b).map(n => [n, n]), st.perHour)}</select></label></div>
      <details data-d="rw-how"><summary>Cómo funciona</summary><ul class="ri-why"><li>Lee los anuncios públicos de Warframe Market. No compra, no publica y no le escribe a nadie.</li><li>Tú copias el mensaje para el vendedor y lo pegas con Ctrl+V en el chat del juego.</li><li>Consulta una búsqueda a la vez y cada una espera al menos 5 minutos, para no saturar a Market.</li><li>El mismo Riven no se avisa dos veces, salvo que baje de precio.</li><li>El precio y el vendedor son los de la última consulta: puede que ya se haya vendido.</li><li>La calificación y la comparación son estimaciones con una build de referencia.</li></ul></details>`;
  }

  /* ---------- dibujar ---------- */
  function shell() {
    if (D) fit();
    return `<div class="rw-view"><section class="af-panel" id="rw-st" aria-labelledby="rw-sth"></section>
      ${D ? `<section class="rw-edit" aria-labelledby="rw-fh"><h2 id="rw-fh" tabindex="-1">${D.id ? 'Editar la búsqueda' : 'Nueva búsqueda'}</h2>${ctx.bar()}${ctx.slug() ? '<form class="af-panel" id="rw-form" novalidate></form>' : `<p class="ri-hint">Primero elige el arma. Luego verás qué estadísticas le convienen.</p><div class="ri-acts">${btn('cancel', 'close', 'Cancelar', { cls: 'btn ghost' })}</div>`}</section>` : ''}
      <div class="rw-list" id="rw-list"></div></div>`;
  }
  function paintForm() { set($('#rw-form'), D && ctx.slug() ? formHtml() : ''); ctx.reopen(); }
  function paint() {
    if (!ctx.on() || !K() || !$('#rw-st')) return;
    if (held) { late = true; return; }   // con el botón apretado no se cambia nada: el clic se perdería
    const st = watch.status(), l = watch.list();
    for (const s of l) for (const f of s.run.found) if (f.un) fresh.add(f.id);
    set($('#rw-st'), statusHtml(st)); if (D && !$('#rw-form')?._h) paintForm();
    const at = gone ? Math.min(gone.i, l.length) : -1, cards = l.map(s => searchHtml(s, st)); if (gone) cards.splice(at, 0, goneHtml());
    set($('#rw-list'), `<div class="ri-bar1"><h2>Tus búsquedas</h2><span class="ri-count" data-no-tr>${l.length} / ${LIM.saved}</span>${D ? '' : `<button class="btn" type="button" data-rw="new" data-k="rw-new">${icon('plus')}<span>Nueva búsqueda</span></button>`}</div>
      ${cards.join('') || (D ? '<p class="ri-hint">Aquí quedarán las que guardes.</p>' : emptyState({ title: 'Aún no vigilas ningún Riven', text: 'Di qué arma, qué estadísticas y cuánto pagarías. Cuando alguien lo venda en Warframe Market, te aviso.' }))}`);
    ctx.reopen(); if (st.unseen && !document.hidden) watch.seenAll();   // ya los tienes delante; «Nuevo» se queda hasta que te vayas
  }
  /** Cuántos hay sin ver, en la pestaña. */
  function mark(tab) {
    const n = ctx.on() ? 0 : watch.status().unseen, had = tab?.querySelector('.rw-n'); if (!tab || (had?.dataset.n || '0') === String(n)) return;
    had?.remove(); if (n) tab.insertAdjacentHTML('beforeend', `<b class="rw-n" data-n="${n}"><span data-no-tr>${n}</span>${vh('sin ver')}</b>`);
  }
  const changed = () => { paint(); mark($('#ri-t-watch')); };
  const find = d => { const s = watch.list().find(x => x.id === d.id); return { s, f: s?.run.found.find(x => x.id === d.ad) }; };
  /** Abre el formulario. x: { pos, need, neg: { mode, list } }, lo que ya se sabe; si no, vacío. */
  function start(x = {}) {
    const m = x.neg?.mode || 'any'; D = { ...blank(), pos: [...new Set(x.pos || [])], need: x.need || 0, mode: m, ...(m === 'ok' || m === 'ban' ? { [m]: [...x.neg.list] } : {}) }; errs = {}; tidyNeed();
    ctx.redraw(); (ctx.slug() ? $('#rw-fh') : $('#ri-q'))?.focus(); $('#rw-fh')?.scrollIntoView?.({ block: 'start' });
  }
  const WHY = { off: 'Actívala para consultarla.', soon: 'Se consultó hace menos de un minuto.', wait: 'Hay que esperar antes de volver a consultar.', offline: 'No hay internet.', busy: 'Ya hay una consulta en curso.' };
  const ACT = {
    new: () => start(), cancel() { D = null; errs = {}; ctx.redraw(); $('[data-k="rw-new"]')?.focus(); }, rest: () => save(false),
    pick(d) { const g = d.g, l = g === 'pos' ? D.pos : D[g] ||= [], i = l.indexOf(d.s); if (i >= 0) l.splice(i, 1); else if (g === 'pos' && l.length >= MAX_POS) return toast(`Puedes elegir hasta ${MAX_POS}.`); else l.push(d.s); if (g === 'pos') { delete errs.pos; delete errs.need; tidyNeed(); } else delete errs.neg; paintForm(); },
    mode(d) { D.mode = d.m; delete errs.neg; const S = tips(ctx.slug(), ctx.u()); if (d.m === 'ok') D.ok ||= softOf(S); if (d.m === 'ban') D.ban ||= badOf(S).slice(0, 8); paintForm(); },
    best() { const S = tips(ctx.slug(), ctx.u()); if (!S) return; D.pos = S.best.pos.map(x => x.k); D.need = 0; delete errs.pos; delete errs.need; paintForm(); },
    edit(d) { const { s } = find(d); if (!s) return; ctx.pick(s.weapon, s.u); D = fromS(s); D.at = s.weapon; errs = {}; ctx.redraw(); $('#rw-fh')?.focus(); $('#rw-fh')?.scrollIntoView?.({ block: 'start' }); },
    now(d) { const r = watch.checkNow(d.id), st = watch.status(); toast(r.ok ? 'Se consulta en un momento' : r.why === 'off' && ['stopped', 'off'].includes(st.state) ? stateText(st).title : WHY[r.why]); },
    pause(d) { watch.toggle(d.id, false); $(`[data-k="rw-play-${d.id}"]`)?.focus(); }, play(d) { const r = watch.toggle(d.id, true); if (!r.ok) return toast(r.why); $(`[data-k="rw-pause-${d.id}"]`)?.focus(); },
    del(d) { const x = watch.remove(d.id); if (!x) return; gone = x; if (D?.id === d.id) { D = null; ctx.redraw(); } else paint(); $('[data-k="rw-undo"]')?.focus(); say('Búsqueda borrada'); },
    undo() { const x = gone; gone = null; if (!x || !watch.restore(x)) { paint(); return toast('No se pudo recuperar'); } paint(); $(`#rw-s-${x.s.id}`)?.focus(); },
    more(d) { more[more.has(d.id) ? 'delete' : 'add'](d.id); paint(); }, clear(d) { watch.clear(d.id); $(`#rw-s-${d.id}`)?.focus(); }, on() { watch.setOn(true); }, off() { watch.setOn(false); },
    async copy(d) { const { s, f } = find(d); if (!f) return; try { await copyText(view.adMessage({ owner: f.owner, price: f.kind === 'buy' ? f.price : null, bid: null, start: null, riven: { name: f.name } }, gun(s.weapon)?.n || s.weapon)); toast('Mensaje copiado. Pégalo tú con Ctrl+V en el chat del juego.'); } catch { toast('No se pudo copiar el mensaje'); } },
    cmp(d) { const { s, f } = find(d), me = f && bestMine(s.weapon, s.u); if (me) ctx.compare(rivenOf(f, s, grade(f, s).r.rank), { mr: f.mr, rerolls: f.rolls }, s, me.id); },
  };
  function type(x) {
    const k = x.dataset.rwf; if (!D || !(k in D)) return; D[k] = x.value;
    if (errs[k]) { delete errs[k]; x.setAttribute('aria-invalid', 'false'); const e = $('#rw-e-' + k); if (e) e.innerHTML = ''; }
  }
  /** Una vez. Otro vigilante (con reloj y red de mentira) se pone con use(). */
  function bind(el) {
    el.addEventListener('click', e => { const x = e.target.closest('[data-rw]'); if (x && x.type !== 'submit') ACT[x.dataset.rw]?.(x.dataset); });
    el.addEventListener('submit', e => { if (e.target.id === 'rw-form') { e.preventDefault(); save(); } });
    el.addEventListener('input', e => { if (e.target.dataset.rwf && e.target.type === 'text') type(e.target); });
    el.addEventListener('change', e => {
      const x = e.target, k = x.dataset.rwf; if (!k || x.type === 'text') return; free();   // lo escrito ya se guardó en input; redibujar aquí se comería el clic que te sacó del campo
      if (k === 'hour') return watch.setPerHour(+x.value);
      if (!D) return; if (k === 'bids') D.direct = !x.checked; else D[k] = x.type === 'checkbox' ? x.checked : ['need', 'every'].includes(k) ? +x.value : x.value;
      paintForm();
    });
    const free = () => { if (!held) return; held = false; if (late) { late = false; setTimeout(changed, 0); } };
    el.addEventListener('pointerdown', e => { held = !e.target.closest?.('select'); });   // al abrir una lista, el navegador no avisa que soltaste
    for (const n of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(n, free);
    use(real); setInterval(() => { if (ctx.on()) paint(); }, 20000);   // «hace 3 min» no se queda viejo
  }
  function use(w) { off?.(); watch = w; off = w.onChange(changed); }
  /** Al irte de la pestaña: lo visto deja de ser nuevo y lo borrado ya no se puede devolver. */
  function leave() { fresh = new Set(); gone = null; }
  return { shell, paint, mark, bind, start, use, leave, index: c => real.index(c) };
}
