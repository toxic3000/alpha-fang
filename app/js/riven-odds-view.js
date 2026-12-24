// Lo que se ve en «Probabilidades»: qué pasa si ciclas, qué buscas, trabar o no, uniones y con qué supuestos. Arma texto para innerHTML: sin estado y sin red.
// Los números los hace riven-odds.js; lo que se guarda y los eventos, rivens.js. Lo que viene de ti o de un respaldo va escapado.
import { icon } from './icons.js';
import { esc, vh } from './build-card.js';
import { badge } from './look.js';
import { pct } from './riven-view.js';
import { pctOf, kuvaText, SHAPES, SAME, TXT, LATER } from './riven-odds.js';

export const SHAPE_KEYS = Object.keys(SHAPES);
const SHAPE_NAMES = { '2+0': '2 buenas, sin mala', '2+1': '2 buenas y 1 mala', '3+0': '3 buenas, sin mala', '3+1': '3 buenas y 1 mala' };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), slug = k => typeof k === 'string' && k.length <= 60 && !(k in Object.prototype), pick = (v, l) => (l.includes(v) ? v : null);
const opt = (v, n, on, off) => `<option value="${esc(v)}"${String(v) === String(on ?? '') ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(n)}</option>`;

/* ---------- lo que eliges ---------- */
// Se guarda con cada Riven tuyo (store.data.rivens[…].odds), así que va en el respaldo. null = lo sugerido.
/** Lee «50,000», «50000», «50k» o «50 mil»; 0 también es un número. null si no se entiende o es demasiado. */
export function readKuva(s) {
  const m = /^\s*(\d+(?:[.,\s]\d{3})*|\d+[.,]\d{1,2}(?=\s*(?:k|mil)))\s*(k|mil)?\s*$/i.exec(String(s ?? '')); if (!m) return null;
  const n = m[2] && !/[.,\s]\d{3}/.test(m[1]) ? Number(m[1].replace(',', '.')) * 1000 : Number(m[1].replace(/[^\d]/g, '')) * (m[2] ? 1000 : 1); return n <= 1e9 ? Math.round(n) : null;
}
/** Deja solo lo que sirve, venga de donde venga. */
export function cleanPref(x) {
  const o = isObj(x) ? x : {}, list = (l, n) => (Array.isArray(l) ? [...new Set(l.filter(slug))].slice(0, n) : null), sh = isObj(o.shapes) ? SHAPE_KEYS.map(k => Number(o.shapes[k])) : null;
  return { want: list(o.want, 3), need: pick(o.need, [1, 2, 3]), neg: pick(o.neg, ['any', 'none', 'soft', 'pick']), ok: list(o.ok, 60), kuva: Number.isInteger(o.kuva) && o.kuva >= 0 && o.kuva <= 1e9 ? o.kuva : null, metric: pick(o.metric, ['score', 'damage']), goal: pick(o.goal, ['better', 'wish']), fuse: slug(o.fuse) ? o.fuse : null, drop: o.drop === true,
    shapes: sh?.every(v => Number.isFinite(v) && v >= 0 && v <= 100) && sh.some(v => v > 0) ? Object.fromEntries(SHAPE_KEYS.map((k, i) => [k, sh[i]])) : null };
}
/** Para guardar: sin lo que quedó en lo sugerido. null si no hay nada elegido. */
export const slimPref = p => { const e = Object.entries(cleanPref(p)).filter(([, v]) => v !== null && v !== false); return e.length ? Object.fromEntries(e) : null; };
/** Lo elegido más lo sugerido para esa arma. O: makeOdds(); S: suggest() o null. Sin datos de daño no se sugiere nada: lo que ya tiene tu Riven no es una meta. */
export function fill(p, O, S) {
  const good = new Set(O.pool.good.map(a => a.slug)), bad = new Set(O.pool.bad.map(a => a.slug)), ok = S?.ok ? S : null, has = l => l.map(x => x.k).filter(k => good.has(k));
  const tips = ok ? ok.stats.filter(x => x.index > 0 && good.has(x.k)) : [], best = ok ? has(ok.best.pos) : [], mine = p.want?.filter(k => good.has(k)), want = p.want && (mine.length || !p.want.length) ? mine : best.slice(0, 3);
  // Las que casi no estorban: el mismo criterio que en «Por arma».
  const soft = ok ? ok.neg.filter(x => bad.has(x.k) && (x.helps || (x.unseen && !x.care) || x.index > -.5)).map(x => x.k) : [], neg = p.neg === 'soft' && !soft.length ? 'any' : p.neg || (soft.length ? 'soft' : 'any'), oks = (p.ok || soft).filter(k => bad.has(k));
  const P = { ...p, metric: p.metric || 'score', want, need: Math.min(Math.max(1, p.need ?? 2), Math.max(1, want.length)), neg, ok: oks, soft, tips, blind: new Set((ok?.unseen || []).map(x => x.k)) };
  return { ...P, wish: { kind: 'wish', want, need: P.need, neg: neg === 'soft' ? { ok: soft, none: true } : neg === 'pick' ? { ok: oks, none: true } : neg }, better: { kind: 'better', metric: P.metric } };
}

/* ---------- las cuentas, por tandas: inSlices(model(…)) ---------- */
/** r: el Riven o null; fuses: recipes(). mini: solo lo del resumen. */
export function* model(O, P, { r = null, fuses = [], mini = false } = {}) {
  const m = { O, P, r }; yield* O.steps(P.better); m.cycle = O.cycle({ metric: P.metric }); yield;
  const sees = m.cycle.ok && O.ready; m.goal = sees && P.goal !== 'wish' ? 'better' : 'wish'; m.advice = sees ? O.advise(P.better, P.kuva !== null ? { kuva: P.kuva } : {}) : null; if (mini) return m; yield;
  m.stats = O.stats(); yield;
  const had = new Set(m.stats.filter(s => s.has === 'good').map(s => s.k)); m.gain = P.tips.filter(x => !had.has(x.k)).slice(0, 5).map(x => ({ ...x, good: m.stats.find(s => s.k === x.k).good })); m.any = m.gain.length > 1 ? O.wish({ want: m.gain.map(x => x.k), need: 1, neg: 'any' }) : null; yield;
  m.wish = O.goal(P.wish); m.later = m.wish.ok && !m.wish.met ? O.later(P.wish) : null; m.levels = P.want.length > 1 ? O.wish(P.wish).levels : null; yield;
  m.locks = {}; if (sees) { m.locks.better = O.locks(P.better); yield; } if (O.ready && P.want.length && !m.wish.met) { m.locks.wish = O.locks(P.wish); yield; }
  if (P.kuva !== null) { m.budget = {}; for (const k of ['better', 'wish']) if (k === 'wish' && m.wish.met) m.budget.wish = { met: true }; else if (m.locks[k]?.ok || (k === 'wish' && P.want.length)) { const at = m.locks[k]?.best ?? null; m.budget[k] = { free: O.budget(P[k], P.kuva), lock: at === null ? null : O.budget(P[k], P.kuva, { lock: at }), later: at === LATER, label: at === null ? '' : m.locks[k].rows.find(x => x.at === at).label }; yield; } }
  if (fuses.length) { m.fuses = [...new Map(fuses.map(f => [f.k, f.a.label])).entries()]; if (O.ready) { const w = !P.want.length && m.goal === 'wish'; m.spl = w ? O.splices(P.better) : O.splices(P[m.goal]); yield; } if (P.fuse && m.spl?.why !== TXT.sHas && m.fuses.some(([k]) => k === P.fuse)) { m.fuse = O.spliceFor(P.fuse); yield; } }
  return m;
}

/* ---------- 1. la respuesta ---------- */
const PART = { better: ['up', 'mejor'], same: ['minus', 'parecido'], worse: ['down', 'peor'] };
/** Los tres porcentajes con su signo y su palabra. */
const three = c => Object.entries(PART).map(([k, [ico, w]]) => `<span class="ro-p" data-p="${k}">${icon(ico)}<b>${esc(c[k].text)}</b> <span>${w}</span></span>`).join('<span class="ro-dot" aria-hidden="true">·</span>');
/** Barra de tres partes: cada una con su signo y su trama. Lo mismo está escrito arriba, por eso no se lee dos veces. */
const bar3 = c => `<div class="ro-bar3" aria-hidden="true">${Object.entries(PART).map(([k, [ico]]) => (c[k].p > 0 ? `<i data-p="${k}" style="--w:${+c[k].p.toFixed(4)}">${c[k].p >= .07 ? icon(ico) : ''}</i>` : '')).join('')}</div>`;
/** Para el lector de pantalla, ya en su idioma. */
export const sayTop = (c, tr = s => s) => (c?.better ? `${tr('Ciclar una vez, sin traba:')} ${Object.entries(PART).map(([k, [, w]]) => `${tr(c[k].text)} ${tr(w)}`).join(', ')}.` : '');
/** Los otros resultados, para decir en voz alta solo el que cambió. */
export function sayOut(m, tr = s => s) {
  const { O, P } = m, b = m.budget, one = (n, x) => (x?.free?.ok ? `${tr(n)}: ${tr((x.lock || x.free).text)}.` : '');
  return { wish: m.wish.ok ? `${tr('En cada ciclo:')} ${tr(m.wish.text)}.` : tr(m.wish.why), kuva: P.kuva === null ? '' : P.kuva < O.next ? tr(SHORT(O)) : [one('Uno mejor que el tuyo', b.better), one('Lo que buscas', b.wish)].filter(Boolean).join(' ') };
}
const SHORT = O => `No alcanza para un ciclo: el siguiente cuesta ${kuvaText(O.next)}.`;
const advTitle = (a, O) => { if (a.short) return 'Todavía no te alcanza para un ciclo'; if (a.act !== 'cycle') return 'Conviene quedarte con el que tienes'; const x = a.lock === null || a.lock === undefined ? null : O.locks().rows?.find(r => r.at === a.lock); return x ? `Para mejorarlo conviene ciclar trabando ${x.label}` : 'Para mejorarlo conviene ciclar sin traba'; };
const est = () => badge('Estimación', { ico: 'info' });
/** Todo panel con porcentajes lleva la etiqueta. */
const head = (id, title, more = '') => `<div class="ri-rt ro-hd"><h2 id="${id}">${title}</h2>${est()}${more}</div>`;
const num = n => kuvaText(n).replace(/\s*de Kuva$/, '');
const fact = (label, v, sub = '') => `<div class="ri-fact"><small>${label}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
const list = (l, cls = 'ri-why') => `<ul class="${cls}">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
/** knows: si dijiste cuántos ciclos lleva; why: qué le falta a tu Riven. */
export function topHtml(m, { knows = false, why = '' } = {}) {
  const { cycle: c, advice: a, O, P } = m, cost = `<div class="ri-facts2">${fact('Siguiente ciclo', esc(num(O.next)), 'de Kuva')}${O.ready ? fact('Con un rasgo trabado', esc(num(O.nextLock)), 'de Kuva') : ''}</div>${knows ? '' : '<p class="ri-hint">Escribe cuántos ciclos lleva: por ahora se cuenta como si fuera el primero.</p>'}`;
  if (!c.better || !a?.ok) return `<section class="ri-verdict ro-top" data-pick="" aria-labelledby="ro-h">${icon('info')}<div><h2 id="ro-h">${O.ready ? 'Aquí no se puede decir si sale mejor' : 'Falta tu Riven para decirte si conviene'}</h2><p>${esc(c.ok ? why || O.why || 'Elige uno de los tuyos o escribe sus estadísticas.' : c.why)}</p><p class="ri-est">${est()}<span>El juego no publica qué tan seguido sale cada estadística: los porcentajes de esta página son aproximados.</span></p><p class="ri-hint">Lo demás de esta página sí se puede calcular con el arma.</p>${cost}</div></section>`;
  return `<section class="ri-verdict ro-top" data-pick="${a.act === 'cycle' ? 'b' : 'a'}" aria-labelledby="ro-h">${icon(a.act === 'cycle' ? 'refresh' : 'check')}<div><h2 id="ro-h"><span class="ro-once">Ciclar una vez, sin traba:</span> ${three(c)}</h2>${bar3(c)}
      <p class="ri-est">${est()}<span>${P.metric === 'score' ? `«Parecido» es hasta ${SAME.score} puntos de diferencia con tu calificación de ${c.cur}.` : `«Parecido» es hasta ${SAME.damage} % de daño de diferencia con el tuyo.`}</span></p>
      <h3 class="ro-adv">${esc(advTitle(a, O))} ${a.close ? badge('Muy parejo', { ico: 'info' }) : ''}</h3>${list(a.why)}
      ${a.flips.length ? `<details data-d="flips"><summary>Qué cambiaría esta recomendación</summary>${list(a.flips)}</details>` : ''}${cost}</div></section>`;
}
/** Con qué se compara: va aparte para que el foco no se pierda. */
export const metricHtml = P => `<label class="ri-f line"><span>Comparar por</span><select data-o="metric" data-k="ro-metric">${opt('score', 'Calificación', P.metric)}${opt('damage', 'Daño', P.metric)}</select></label>`;
/** El resumen que va en Comparar. side: con cuál te quedarías. */
export function miniHtml(m, { side = 'a', knows = false } = {}) {
  const { cycle: c, advice: a, O } = m; if (!c?.better || !a?.ok) return '';
  return `<section class="af-panel ro-mini" aria-labelledby="ro-mh"><h2 id="ro-mh">¿Y si lo ciclas otra vez?</h2><p class="ri-hint">${side === 'b' ? 'Contando con que te quedas con el nuevo.' : 'Contando con que te quedas con el anterior.'}</p>
    <p class="ro-line"><span>Sin traba:</span> ${three(c)}</p>${bar3(c)}<p class="ri-est">${est()}<b>${esc(advTitle(a, O))}</b></p><p class="ri-hint"><span>El siguiente ciclo cuesta ${esc(kuvaText(O.next))}; con un rasgo trabado, ${esc(kuvaText(O.nextLock))}.</span>${knows ? '' : ' <span>No sé cuántos ciclos lleva: se cuenta desde el primero.</span>'}</p>
    ${side === 'b' ? '<p class="ri-hint">Elige con cuál te quedas para ver el detalle.</p>' : `<div class="ri-acts"><button class="btn small ghost" type="button" data-ri="toodds" data-k="ro-more">${icon('progress')}<span>Ver todas las probabilidades</span></button></div>`}</section>`;
}

/* ---------- 2. tus estadísticas y las que conviene ganar ---------- */
export function statsHtml(m) {
  const mine = m.stats.filter(s => s.has); if (!mine.length) return '';
  const cell = (s, side) => `<td${s.has === side ? ' class="on"' : ''}>${s.has === side ? vh('Como la tienes:') + ' ' : ''}<b>${esc(s[side].text)}</b></td>`, gone = s => esc(pctOf(Math.max(0, 1 - s.good.p - s.bad.p)));
  return `<section class="af-panel" aria-labelledby="ro-h2">${head('ro-h2', 'Qué pasa con las que ya tienes')}<p class="ri-hint">En un ciclo sin trabar nada. Si vuelve a salir, su número será otro.</p>
    <div class="ri-tw" tabindex="0" role="region" aria-labelledby="ro-h2"><table class="ri-t ro-t"><thead><tr><th scope="col">Estadística</th><th scope="col">Sale buena</th><th scope="col">Sale mala</th><th scope="col">Se pierde</th></tr></thead><tbody>${mine.map(s => `<tr><th scope="row">${icon(s.has === 'good' ? 'plus' : 'minus')}${vh(s.has === 'good' ? 'Buena' : 'Mala')} <span>${esc(s.label)}</span>${s.held ? ` ${badge('Unida: no cambia', { ico: 'lock' })}` : ''}</th>${cell(s, 'good')}${cell(s, 'bad')}<td>${gone(s)}</td></tr>`).join('')}</tbody></table></div>
    <p class="ri-hint">Lo subrayado es como la tienes hoy.</p></section>`;
}
export function gainHtml(m) {
  if (!m.gain.length) return '';
  return `<section class="af-panel" aria-labelledby="ro-h3">${head('ro-h3', 'Las que más te conviene ganar')}<p class="ri-hint">En orden de lo que le suman a esta arma, y qué tan probable es que cada una salga buena en un ciclo.</p>
    <ol class="ri-rank ro-gain">${m.gain.map((x, i) => `<li><span class="ri-pos" data-no-tr>${i + 1}</span><b>${esc(x.label)}</b><b class="ro-pc">${esc(x.good.text)}</b><small>${Math.abs(x.damage) >= .5 ? `sube el daño ${pct(x.damage).replace('+', '')}` : 'sube los estados, casi nada el daño'}</small></li>`).join('')}</ol>
    ${m.any?.ok ? `<p class="ro-line2"><span>Que salga al menos una de ellas:</span> <b>${esc(m.any.text)}</b></p>` : ''}</section>`;
}

/** Todas las que pueden salir, plegadas. */
export function allHtml(m, tr = s => s) {
  const l = [...m.stats].sort((x, y) => tr(x.label).localeCompare(tr(y.label))), cell = p => `<td>${p.p > 0 ? `<b>${esc(p.text)}</b>` : '<span>No sale</span>'}</td>`;
  return `<section class="af-panel ro-how"><details data-d="all"><summary>Ver todas las estadísticas que pueden salir</summary><p class="ri-hint">${est()} <span>En un ciclo sin trabar nada.</span></p>
    <div class="ri-tw" tabindex="0" role="region" aria-label="Todas las estadísticas"><table class="ri-t ro-t"><thead><tr><th scope="col">Estadística</th><th scope="col">Sale buena</th><th scope="col">Sale mala</th></tr></thead><tbody>${l.map(s => `<tr><th scope="row"><span>${esc(s.label)}</span>${s.held ? ` ${badge('Unida: no cambia', { ico: 'lock' })}` : ''}</th>${cell(s.good)}${cell(s.bad)}</tr>`).join('')}</tbody></table></div></details></section>`;
}

/* ---------- 3. qué busco y cuánta Kuva tengo ---------- */
const NEGS = [['soft', 'Solo las que casi no estorban'], ['none', 'Ninguna: sin mala'], ['any', 'Cualquiera'], ['pick', 'Elegir cuáles']];
/** Los controles. tr: para ordenar los nombres en tu idioma. */
export function wishForm(P, O, tr = s => s) {
  const by = l => [...l].sort((x, y) => tr(x.label).localeCompare(tr(y.label))), tips = P.tips.slice(0, 6), near = new Set(tips.map(x => x.k)), rest = by(O.pool.good.filter(a => !near.has(a.slug)));
  const sel = i => { const on = P.want[i] || '', o = (k, n) => opt(k, n, on, k !== on && P.want.includes(k)); return `<label class="ri-f"><span>Estadística ${i + 1}</span><select data-o="want:${i}" data-k="ro-want${i}"${i > P.want.length ? ' disabled' : ''}>${opt('', i ? 'Ninguna más' : 'Elige', on)}${tips.length ? `<optgroup label="Sugeridas para esta arma">${tips.map(x => o(x.k, x.label)).join('')}</optgroup><optgroup label="Otras">${rest.map(a => o(a.slug, a.label)).join('')}</optgroup>` : rest.map(a => o(a.slug, a.label)).join('')}</select></label>`; };
  const n = P.want.length, soft = P.soft.map(k => O.pool.bad.find(a => a.slug === k).label);
  return `<div class="ro-form"><div class="ro-want">${[0, 1, 2].map(sel).join('')}</div>
    <div class="ro-want">${n > 1 ? `<label class="ri-f"><span>Cuántas deben salir</span><select data-o="need" data-k="ro-need">${[1, 2, 3].slice(0, n).map(k => opt(k, k === n ? (n === 2 ? 'Las 2' : 'Las 3') : `Al menos ${k}`, P.need)).join('')}</select></label>` : ''}
      <label class="ri-f"><span>Malas que aceptas</span><select data-o="neg" data-k="ro-neg">${NEGS.filter(([k]) => k !== 'soft' || P.soft.length).map(([k, x]) => opt(k, x, P.neg)).join('')}</select></label></div>
    ${P.neg === 'soft' ? `<p class="ri-hint"><span>También vale si sale sin mala. Aceptas:</span> ${soft.map(x => `<span>${esc(x)}</span>`).join(', ')}.</p>` : ''}
    ${P.neg === 'pick' ? `<fieldset class="ro-oks"><legend>Malas que aceptas</legend>${by(O.pool.bad).map(a => `<label class="check"><input type="checkbox" data-o="ok" value="${esc(a.slug)}" data-k="ro-ok-${esc(a.slug)}"${P.ok.includes(a.slug) ? ' checked' : ''}> <span>${esc(a.label)}</span></label>`).join('')}</fieldset><p class="ri-hint">Sin mala siempre se acepta.</p>` : ''}</div>`;
}
export function wishOut(m) {
  const { wish: g, P } = m; if (!g.ok) return `<p class="ri-hint">${esc(g.why)}</p>`;
  const e = g.effort, lv = m.levels?.length > 1 ? `<p class="ro-lv">${m.levels.map((l, i) => `<span><span>${i + 1 === P.want.length ? (i === 1 ? 'Las 2' : 'Las 3') : `Al menos ${i + 1}`}</span>: <b>${esc(l.text)}</b></span>`).join('')}</p>` : '';
  const once = `<p class="ro-line2 big"><span>En cada ciclo:</span> <b>${esc(g.text)}</b>${g.one ? ` <span>${esc(g.one)}</span>` : ''}</p>`;
  if (g.met) return `<p class="ri-warn ro-met">${icon('check')}<span>${esc(TXT.met)}</span></p><p class="ri-hint">No hace falta gastar Kuva en ella. Si lo ciclas sin traba, esta es la probabilidad de que vuelva a salir algo así.</p>${once}${lv}`;
  if (e.never) return `${once}<p class="ri-warn">${icon('warn')}<span>${esc(g.why || e.why)}</span></p>${lv}`;
  const x = m.later && m.later.effort.kuva.mean < .95 * e.kuva.mean ? m.later : null;
  return `${once}<div class="ri-facts2">${fact('En promedio, con', esc(e.text.cycles.mean), esc(e.text.kuva.mean))}${fact('La mitad de las veces, con', esc(e.text.cycles.median), esc(e.text.kuva.median))}${fact('9 de cada 10 veces, con', esc(e.text.cycles.p90), esc(e.text.kuva.p90))}</div><p class="ri-hint">Sin trabar nada y contando que siempre te quedas con el mejor. Puede tardar más: ningún ciclo lo asegura.</p>
    ${x ? `<div class="ro-later"><p class="ro-line2">${icon('lock')}<span>Trabando en cuanto salga algo que sirve, en promedio:</span> <b>${esc(x.effort.text.kuva.mean)}</b></p><p class="ri-hint">${esc(x.how)}</p></div>` : ''}${lv}`;
}
/** Aviso bajo un campo. */
export const fieldErr = text => `<p class="ri-err">${icon('warn')}<span>${esc(text)}</span></p>`;
export const kuvaForm = (P, shown) => `<label class="ri-f"><span>Tengo de Kuva</span><input data-o="kuva" data-k="ro-kuva" type="text" inputmode="numeric" maxlength="14" autocomplete="off" placeholder="Ej. 50000" value="${esc(shown ?? P.kuva ?? '')}" aria-describedby="ro-kuva-o"></label>`;
export function kuvaOut(m, { typed = null } = {}) {
  if (typed && m.P.kuva === null) return `<p class="ri-err">${icon('warn')}<span>Escribe solo el número, por ejemplo 50000.</span></p>`;
  if (m.P.kuva === null) return '<p class="ri-hint">Escribe cuánta tienes y verás para cuántos ciclos alcanza y qué probabilidad hay.</p>';
  if (m.P.kuva < m.O.next) return `<p class="ri-warn">${icon('warn')}<span>${esc(SHORT(m.O))}</span></p>`;
  const n = c => (c === 1 ? '1 ciclo' : `${c.toLocaleString('en-US')} ciclos`), row = (name, b) => (b?.met ? `<li><span>${name}</span><p>${esc(TXT.met)}</p></li>` : b?.free?.ok ? `<li><span>${name}</span><p><b>${esc(b.free.text)}</b> <span>sin traba</span> · <span>${esc(n(b.free.cycles))}</span></p>${b.lock ? `<p><b>${esc(b.lock.text)}</b> ${b.later ? '<span>trabando en cuanto salga algo que sirve</span>' : `<span>trabando ${esc(b.label)}</span> · <span>${esc(n(b.lock.cycles))}</span>`}</p>` : ''}</li>` : '');
  const l = row('Uno mejor que el tuyo', m.budget.better) + row('Lo que buscas', m.budget.wish); return l ? `<ul class="ro-bud">${l}</ul>` : '<p class="ri-hint">Elige al menos una estadística en «Qué busco».</p>';
}

/* ---------- 4. trabar o no ---------- */
const goals = (m, k) => (m.cycle.ok && m.O.ready ? `<div class="chips" role="group" aria-label="Para qué ciclas">${[['better', 'Uno mejor que el tuyo'], ['wish', 'Lo que busco']].map(([g, n]) => `<button class="chip${m.goal === g ? ' active' : ''}" type="button" data-ri="rogoal" data-g="${g}" data-k="${k}-${g}" aria-pressed="${m.goal === g}"${g === 'wish' && !m.P.want.length ? ' disabled' : ''}>${n}</button>`).join('')}</div>` : '');
export function lockHtml(m) {
  const L = m.locks[m.goal], wrap = x => `<section class="af-panel" aria-labelledby="ro-h5">${head('ro-h5', '¿Conviene trabar un rasgo?')}${x}</section>`;
  if (!m.O.ready) return wrap('<p class="ri-hint">Hace falta tu Riven completo para comparar sus rasgos.</p>');
  if (m.goal === 'wish' && m.wish.met) return wrap(`${goals(m, 'ro-g')}<p class="ri-hint">Tu Riven ya cumple lo que buscas: no hace falta ciclar ni trabar nada para eso.</p>`);
  if (!L?.ok) return wrap(`${goals(m, 'ro-g')}<p class="ri-hint">${esc(L?.why || 'Elige al menos una estadística en «Qué busco».')}</p>`);
  const best = L.rows.find(x => x.best), neg = L.rows.find(x => x.good === false);
  return wrap(`<p class="ri-hint">Trabar conserva ese rasgo con su número, pero cada ciclo cuesta el doble. Conviene lo que gasta menos Kuva en promedio.</p>${goals(m, 'ro-g')}
    <div class="ri-tw" tabindex="0" role="region" aria-labelledby="ro-h5"><table class="ri-t ro-t"><thead><tr><th scope="col">Rasgo trabado</th><th scope="col">En cada ciclo</th><th scope="col">Siguiente ciclo</th><th scope="col">Kuva en promedio</th></tr></thead><tbody>${L.rows.map(x => `<tr${x.best ? ' class="best"' : ''}><th scope="row">${icon(x.at === null ? 'refresh' : 'lock')}<span>${esc(x.label)}</span>${x.good === false ? ' <small>(mala)</small>' : ''}${x.best ? ` ${badge('Conviene', { tone: 'gold', ico: 'check' })}` : ''}</th><td><b>${esc(x.text)}</b></td><td>${esc(num(x.effort.next))}</td><td>${x.effort.never ? '<span>No se logra</span>' : `<b>${esc(num(x.effort.kuva.mean))}</b>`}</td></tr>`).join('')}</tbody></table></div>
    <ul class="ri-why">${[...new Set([...L.why, best?.why, best?.note, neg?.note, best && best.at !== null ? 'La traba se quita al cerrar el menú del juego: vuelve a ponerla antes de cada tanda.' : ''])].filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`);
}

/* ---------- 5. Riven Splicing ---------- */
export function spliceHtml(m) {
  if (!m.fuses?.length) return '';
  const s = m.spl, has = s?.why === TXT.sHas, P = m.P, plus = l => l.map(x => `<span>${esc(x)}</span>`).join(' + '), name = k => m.stats.find(x => x.k === k)?.label || k;
  const one = x => `<li><h3>${esc(x.label)}</h3><p><span>Gastas:</span> ${plus(x.from.map(name))}</p><p><span>Te quedan:</span> ${plus([x.label, ...x.left.map(name)])} + <span>${x.random === 'bad' ? 'una mala al azar' : 'una buena al azar'}</span></p>${P.blind.has(x.k) ? `<p class="ri-warn">${icon('info')}<span>El cálculo no ve lo que aporta ${esc(x.label)}: no puede decir si conviene unirlos.</span></p>` : `<div class="ri-facts2">${x.now ? fact('Al unir, quedar mejor que hoy', esc(x.now.text)) : ''}${x.before ? fact('Por ciclo, sin unir', esc(x.before.text)) : ''}${x.later ? fact('Por ciclo, ya unido', esc(x.later.text)) : ''}</div>`}${list(x.notes.slice(1))}</li>`;
  const f = m.fuse, way = x => `<li><b>${plus(x.from.map(a => a.label))}</b><p>${esc(x.text)}</p>${x.have < 2 ? `<p><b>${esc(x.free.text)}</b> <span>por ciclo, sin traba</span>${x.lock ? ` · <b>${esc(x.lock.text)}</b> <span>trabando ${esc(x.lock.label)}</span>` : ''}</p>` : ''}</li>`;
  return `<section class="af-panel" aria-labelledby="ro-h6">${head('ro-h6', 'Riven Splicing: unir dos rasgos')}<p class="ri-hint">Gasta dos rasgos y deja uno especial que se conserva al ciclar, sin pagar el doble.</p>
    ${s?.list?.length ? `<ul class="ro-spl">${s.list.map(one).join('')}</ul>` : s?.why ? `<p class="ri-hint">${esc(s.why)}</p>` : ''}
    ${has || P.drop ? `<label class="check"><input type="checkbox" data-o="drop" data-k="ro-drop"${P.drop ? ' checked' : ''}> <span>Calcular como si quitaras la traba del rasgo unido</span></label>` : ''}
    ${has ? '' : `<label class="ri-f line"><span>Quiero conseguir</span><select data-o="fuse" data-k="ro-fuse">${opt('', 'Elige', P.fuse)}${m.fuses.map(([k, n]) => opt(k, n, P.fuse)).join('')}</select></label>${f?.ok ? `<p class="ri-hint">Basta con juntar una de estas parejas en el mismo Riven.</p><ul class="ro-spl">${f.list.map(way).join('')}</ul>` : ''}`}</section>`;
}

/* ---------- cada resultado, en barras ---------- */
export function distHtml(m) {
  const c = m.cycle; if (!c.ok) return '';
  const dmg = c.metric === 'damage', top = Math.max(...c.groups.map(g => g.p), 1e-9), at = c.groups.findIndex(g => g.cur), v = x => (dmg ? pct(x) : String(x));
  return `<section class="af-panel" aria-labelledby="ro-h7">${head('ro-h7', dmg ? 'Cuánto daño puede sumar el que salga' : 'Qué calificación puede sacar')}
    <p class="ro-sum"><span>8 de cada 10 veces sale entre ${v(c.mid.p10)} y ${v(c.mid.p90)}.</span> <span>La mitad de las veces pasa de ${v(c.mid.p50)}.</span>${c.cur !== null && c.cur !== undefined ? ` <span>El tuyo: ${v(c.cur)}.</span>` : ''}</p>
    <ul class="ro-dist">${c.groups.map((g, i) => `<li${g.cur ? ' class="cur" aria-current="true"' : ''} data-side="${at < 0 ? '' : i > at ? 'up' : i < at ? 'down' : 'me'}"><span class="ro-from">${dmg ? `${v(g.from)} – ${v(g.to)}` : esc(g.label)}</span><span class="ro-b" aria-hidden="true"><i style="--v:${+(g.p / top).toFixed(4)}"></i></span><span class="ro-n"><b>${esc(g.text)}</b>${g.cur ? ` <span class="ro-you">${icon('star-on')}<span>El tuyo</span></span>` : ''}</span></li>`).join('')}</ul></section>`;
}

/* ---------- 6. cómo se calcula ---------- */
const OFF = 'Oficial', WIKI = 'Wiki', PLAY = 'Jugadores';
const RULES = [
  ['Los primeros nueve ciclos cuestan 900, 1,000, 1,200, 1,400, 1,700, 2,000, 2,350, 2,750 y 3,150 de Kuva. Desde el décimo, siempre 3,500.', WIKI, 'wiki.warframe.com, Riven Mods'],
  ['Con un rasgo trabado, cada ciclo cuesta el doble. Solo cabe una traba y ponerla es gratis.', OFF, 'Notas de la actualización 44.0'],
  ['Con una traba no cambia la cantidad de buenas y malas.', OFF, 'Notas de la actualización 44.0'],
  ['El rasgo unido se conserva al ciclar sin pagar el doble, y aparte se puede trabar otro.', OFF, 'Notas de la actualización 44.1'],
  ['Un Riven tiene 2 o 3 buenas y 0 o 1 mala.', WIKI, 'wiki.warframe.com, Riven Mods'],
  ['Ninguna estadística se repite en el mismo Riven.', OFF, 'Notas de las actualizaciones 44.0.1 y 44.0.2'],
  ['Cada número cae entre 90 % y 110 % de su base.', WIKI, 'wiki.warframe.com, Riven Mods'],
  ['Se supone que la mala también se puede trabar: ninguna nota oficial lo dice.', PLAY, 'arbi.guide'],
  ['La velocidad de proyectil no sale en armas de impacto inmediato.', PLAY, 'arbi.guide'],
];
const UNKNOWN = ['Si de verdad se puede trabar la mala.', 'Qué tan seguido sale cada estadística y cada cantidad de buenas y malas.', 'Si quedarte con el anterior también sube el costo del siguiente ciclo.', 'Si unir rasgos cuesta Kuva o cuenta como un ciclo.'];
/** ¿Sirve lo escrito en una forma? */
export const shapeNum = v => { const n = /^\s*\d{1,3}([.,]\d+)?\s*%?\s*$/.test(String(v)) ? parseFloat(String(v).replace(',', '.')) : NaN; return n <= 100 ? n : NaN; };
/** Las probabilidades de cada forma, en porcentaje. shown: lo que estás escribiendo. */
export const shapeForm = (P, shown) => `<fieldset class="ro-shapes"><legend>Qué tan seguido sale cada forma</legend>${SHAPE_KEYS.map(k => `<label class="ri-f"><span>${SHAPE_NAMES[k]}</span><span class="ro-pct"><input data-o="shape:${k}" data-k="ro-sh-${k}" type="text" inputmode="decimal" maxlength="6" autocomplete="off" value="${esc((shown || P.shapes || {})[k] ?? 25)}" aria-describedby="ro-sh-o"><span aria-hidden="true">%</span></span></label>`).join('')}</fieldset>`;
export function shapeOut(P, { bad = false } = {}) {
  const sum = P.shapes ? Math.round(SHAPE_KEYS.reduce((n, k) => n + P.shapes[k], 0) * 10) / 10 : 100;
  return `${bad ? `<p class="ri-err">${icon('warn')}<span>Cada una va de 0 a 100, y al menos una debe ser mayor que 0. Mientras, se usa lo anterior.</span></p>` : sum !== 100 ? `<p class="ri-hint">Suman ${sum} %: se reparten en proporción para llegar a 100 %.</p>` : ''}${P.shapes ? `<button class="btn small ghost" type="button" data-ri="roeven" data-k="ro-even">${icon('undo')}<span>Volver a 1 de cada 4</span></button>` : '<p class="ri-hint">Nadie ha publicado el dato: 1 de cada 4 es lo que suponen los jugadores. Si crees que es otra cosa, cámbialo y todo se recalcula.</p>'}`;
}
export function howHtml(m) {
  const { O } = m, d = O.pool.doubt;
  return `<h3>Lo que se supone</h3>${list([...O.notes, 'Aun con esos supuestos, puede fallar por unos 2 puntos de cada 100.'])}
    <h3>Las reglas y de dónde salen</h3><ul class="ro-rules">${RULES.map(([x, lv, from]) => `<li><span>${x}</span><small>${badge(lv, { ico: lv === OFF ? 'check' : lv === WIKI ? 'note' : 'account' })} <span>${from}</span></small></li>`).join('')}</ul>
    <h3>Lo que no se sabe</h3>${list(UNKNOWN)}
    <h3>Qué puede salir en esta arma</h3><p class="ri-hint">Se cuentan ${O.pool.good.length} estadísticas que pueden salir buenas y ${O.pool.bad.length} que pueden salir malas.</p>${d.length ? list(d.map(x => x.why)) : ''}
    <p class="ri-hint">Reglas revisadas el 24 de diciembre de 2026.</p>`;
}

/* ---------- la página ---------- */
const hold = (id, more = '') => `<div id="${id}"${more}></div>`;
/** Los huecos que rivens.js va llenando. Cada uno se cambia por separado: así no se pierde el foco ni lo que tienes abierto. */
export const shellHtml = () => `<div class="ro" id="ro" aria-busy="true"><div id="ro-top"><div class="af-skel" data-kind="row" role="status" aria-label="Calculando…"></div></div>${hold('ro-metric')}
  <div class="ri-cols"><div class="ri-stack">${hold('ro-stats')}${hold('ro-gain')}</div>
    <div class="ri-stack"><section class="af-panel" aria-labelledby="ro-h4">${head('ro-h4', 'Qué busco', `<button class="btn small ghost" type="button" data-ri="rosug" data-k="ro-sug">${icon('star')}<span>Usar lo sugerido</span></button>`)}${hold('ro-wish')}${hold('ro-wish-o')}</section>
      <section class="af-panel" aria-labelledby="ro-h8">${head('ro-h8', 'Con la Kuva que tengo')}${hold('ro-kuva')}${hold('ro-kuva-o')}</section></div></div>
  ${hold('ro-lock')}${hold('ro-spl')}${hold('ro-dist')}${hold('ro-all')}
  <section class="af-panel ro-how"><details data-d="how"><summary>Cómo se calcula y qué no se sabe</summary>${hold('ro-sh')}${hold('ro-sh-o')}${hold('ro-how')}</details></section></div>`;
/** Tu Riven en una línea, con sus ciclos. x: { r, name, weapon, img (html), stats: possible().stats, rerolls, mine: [{ id, name, weapon }], id, dirty: lo escrito no es lo guardado, save: ya se puede guardar } */
export function whoHtml(x) {
  const sel = x.mine.length ? `<label class="ri-f"><span>${x.r ? 'Ver otro de los tuyos' : 'Elige uno de los tuyos'}</span><select id="ri-mine" data-k="ri-mine">${opt('', 'Elige', x.id)}${x.mine.map(o => `<option value="${esc(o.id)}"${o.id === x.id ? ' selected' : ''} data-no-tr>${esc([o.name || 'Riven', o.weapon].join(' · '))}</option>`).join('')}</select></label>` : '';
  const again = x.slug ? `<label class="ri-f ro-re"><span>Ciclos que lleva</span><input data-f="a:rerolls" data-k="ro-re" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(x.rerolls ?? '')}" aria-describedby="ro-re-o"></label>` : '';
  return `<section class="af-panel ro-who" aria-label="Tu Riven">${x.r ? `${x.img}<div class="ro-id"><b data-no-tr>${esc([x.weapon, x.name].filter(Boolean).join(' '))}</b><ul>${x.stats.map(s => `<li data-good="${s.good}">${vh(s.good ? 'Buena' : 'Mala')} <b data-no-tr>${esc(s.text)}</b> <span>${esc(s.label)}</span></li>`).join('')}</ul></div>` : ''}
    <div class="ro-set">${sel}${again}${x.slug ? `<button class="btn small ghost" type="button" data-ri="tocheck" data-k="ro-edit">${icon('edit')}<span>${x.r ? 'Editar' : 'Escribir mi Riven'}</span></button>` : ''}<div id="ro-re-o"></div></div>${x.dirty ? `<div class="ro-dirty"><p class="ri-warn">${icon('warn')}<span>Con cambios sin guardar: aquí se calcula con ellos. Si eliges otro Riven, se pierden.</span></p>${x.save ? `<button class="btn small" type="button" data-ri="save" data-k="ro-save">${icon('check')}<span>Guardar cambios</span></button>` : ''}</div>` : ''}</section>`;
}
