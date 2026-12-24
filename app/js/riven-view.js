// Lo que se ve en la sección Rivens. Arma texto para innerHTML y decide cuál de dos Rivens conviene: sin estado, sin red y con pruebas (tools/riven-view.test.mjs).
// Los números los hace riven-core.js. Lo que viene del juego, de la red o de ti lleva data-no-tr y va escapado.
import { icon, polIcon, rarity } from './icons.js';
import { ring } from './art.js';
import { IMG, esc, vh, pips } from './build-card.js';
import { badge } from './look.js';
import { range, possible, CUTS_NOTE, TXT } from './riven-core.js';
import { DOUBTS } from './riven-read.js';

const NB = '\u00a0', num = v => Math.round(Math.abs(v) * (Math.abs(v) < 10 ? 10 : 1)) / (Math.abs(v) < 10 ? 10 : 1);
/** «+38 %», «−4.2 %». */
export const pct = v => `${v < 0 ? '−' : v > 0 ? '+' : ''}${num(v)}${NB}%`;
const own = s => `<span data-no-tr>${esc(s)}</span>`;
const btn = (act, ico, text, { cls = 'btn small ghost', attrs = '' } = {}) => `<button class="${cls}" type="button" data-ri="${act}" ${attrs}>${icon(ico)}<span>${text}</span></button>`;
export const pict = (img, cls = 'ri-pic') => `<span class="${cls}">${icon('rar-riven')}${img ? `<img src="${IMG}${encodeURIComponent(img)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;

/* ---------- letra y barra de la tirada ---------- */
const TONE = l => (/^[SA]/.test(l) ? 'top' : /^B/.test(l) ? 'mid' : 'low');
/** La letra. Si por el redondeo caben dos, se dicen las dos. */
export function letter(roll) {
  if (!roll?.letter) return `<b class="ri-let" data-tone="none" title="Sin letra">${vh('Sin letra')}<span aria-hidden="true">—</span></b>`;
  const two = roll.letters?.[0] !== roll.letters?.[1];
  return `<b class="ri-let" data-tone="${TONE(roll.letter)}"${two ? ' title="Por el redondeo puede ser cualquiera de las dos."' : ''}>${vh('Letra')} <span data-no-tr>${two ? `${roll.letters[0]}/${roll.letters[1]}` : roll.letter}</span></b>`;
}
/** Dónde cayó el número, de la peor tirada a la mejor. En una mala, lo mejor es que sea chica; si le conviene al arma (helps), al revés. */
export function rollBar(s, weapon, { shape, rank = 8 }, R) {
  const g = range(weapon, s.k, { shape, rank, good: s.good }, R); if (!g || !s.roll) return '';
  const [worst, best] = !s.good && !s.helps ? [g.text[1], g.text[0]] : g.text, p = Math.round(s.roll.pct);
  return `<span class="ri-bar${s.roll.ok ? '' : ' out'}" role="img" aria-label="${s.roll.ok ? `Tirada: ${p} de 100, entre ${esc(worst)} y ${esc(best)}` : `Fuera de lo posible: va de ${esc(worst)} a ${esc(best)}`}"><small data-no-tr>${esc(worst)}</small><i style="--p:${s.roll.pct / 100}"></i><small data-no-tr>${esc(best)}</small></span>`;
}
const name = s => `<span class="ri-n">${icon(s.good ? 'up' : 'down')}${vh(s.good ? 'Buena' : 'Mala')} <b data-no-tr>${esc(s.text)}</b> <span>${esc(s.label)}</span></span>`;
/** Qué hace esa estadística en el cálculo, en una línea. */
export function effectText(s) {
  if (s.unseen || s.index === undefined) return s.note || '';
  if (!s.good && s.helps) return 'Es mala, pero a esta arma le conviene.';
  return Math.abs(s.damage) >= .5 ? `${s.damage > 0 ? 'Aporta' : 'Quita'} ${num(s.damage)}${NB}% de daño` : s.index > 0 ? 'Aporta estados por segundo, casi nada de daño.' : 'Quita estados por segundo, casi nada de daño.';
}
export const statRow = (s, weapon, o, R) => `<li class="ri-st" data-good="${s.good}">${name(s)}${letter(s.roll)}${rollBar(s, weapon, o, R)}${o.fx && effectText(s) ? `<small>${esc(effectText(s))}</small>` : ''}</li>`;

/* ---------- calificación ---------- */
export const gradeRing = s => (s?.ok ? ring(s.total / 100, { label: `Calificación estimada: ${s.total} de 100`, html: `<b data-no-tr>${s.total}</b>` }) : '');
const part = (label, v) => `<div class="ri-part"><span>${label}</span><b data-no-tr>${v}</b><span class="af-bar" style="--v:${v / 100}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${v}" aria-label="${label}"><i></i></span></div>`;
/** El resultado de score(): total, por qué, y cada estadística. r: el Riven. short: para el editor de una build. */
export function gradeHtml(s, r, R, { short = false } = {}) {
  const o = { shape: `${r.pos.length}+${r.neg ? 1 : 0}`, rank: r.rank ?? 8, fx: !short }, list = s.stats?.length ? `<ul class="ri-sts">${s.stats.map(x => statRow(x, r.weapon, o, R)).join('')}</ul>` : '';
  const warns = (s.warns || []).map(w => `<p class="ri-warn">${icon('warn')}<span>${esc(w.why)}</span></p>`).join('') + (s.ok && o.rank < 8 ? `<p class="ri-hint">${TXT.atEight.replace('{1}', o.rank)}</p>` : '');
  if (!s.ok) return `<div class="ri-grade off"><p class="ri-warn">${icon('warn')}<span>${esc(s.why)}</span></p>${s.roll !== null && s.roll !== undefined ? part('Tirada', s.roll) : ''}${warns}${list}</div>`;
  return `<div class="ri-grade"><div class="ri-top">${gradeRing(s)}<div class="ri-word"><b>${esc(s.word)}</b>${badge('Estimación', { ico: 'info' })}</div>${part('Utilidad', s.utility)}${part('Tirada', s.roll)}</div>
    ${warns}${list}${short ? '' : `<h3>Por qué</h3><ul class="ri-why">${s.why.map(w => `<li>${esc(w)}</li>`).join('')}<li>${esc(CUTS_NOTE)}</li></ul>`}</div>`;
}

/* ---------- carta de «Mis Rivens» ---------- */
/** x: { id, r, name, weapon: nombre a la vista, img, score, stats: de possible(), can: { build } } */
export function rivenCard(x, R) {
  const { r, score: s } = x, o = { shape: `${r.pos.length}+${r.neg ? 1 : 0}`, rank: r.rank ?? 8 }, at = `data-id="${esc(x.id)}"`, title = x.name || 'Riven';
  const facts = [`Rango ${r.rank ?? 8} de 8`, Number.isFinite(x.rerolls) ? (x.rerolls === 1 ? '1 ciclo' : `${x.rerolls} ciclos`) : '', Number.isFinite(x.mr) ? `Maestría ${x.mr}` : ''].filter(Boolean);
  return `<article class="ri-card" data-rar="riven" aria-labelledby="ri-n-${esc(x.id)}"><div class="ri-hero">${pict(x.img)}${gradeRing(s) || `<span class="ri-nog">${vh('Sin calificación')}<span aria-hidden="true">—</span></span>`}${polIcon(r.pol)}</div>
    <div class="ri-id"><h3 id="ri-n-${esc(x.id)}" data-no-tr>${esc(title)}</h3><p><b data-no-tr>${esc(x.weapon)}</b>${s?.ok ? ` · <span>${esc(s.word)}</span>` : ''}</p></div>
    <ul class="ri-sts">${x.stats.map(y => statRow(y, r.weapon, o, R)).join('')}</ul>${s && !s.ok ? `<p class="ri-warn">${icon('warn')}<span>${esc(s.why)}</span></p>` : ''}
    <p class="ri-facts">${rarity('riven')}${facts.map(f => `<span>${f}</span>`).join('')}${pips(r.rank ?? 8, 8)}</p>
    <div class="ri-acts">${btn('edit', 'edit', 'Analizar', { attrs: at })}${btn('cmp', 'refresh', 'Comparar', { attrs: at })}${x.can.build ? btn('put', 'builds', 'Poner en una build', { attrs: at }) : ''}${btn('sell', 'market', 'Ver en Market', { attrs: at })}${btn('sold', 'upload', 'Anotar venta', { attrs: at })}<button class="btn small ghost" type="button" data-ri="del" ${at} aria-label="Borrar ${esc(title)}" title="Borrar">${icon('trash')}</button></div></article>`;
}

/* ---------- el arma: se elige una vez y vale para toda la sección ---------- */
export const weaponOpt = (w, k, on) => `<li id="ri-w${k}" role="option" aria-selected="${on}" data-w="${esc(w.slug)}">${pict(w.img, 'ri-mini')}<span><b data-no-tr>${esc(w.name)}</b>${w.also ? `<small data-no-tr>${esc(w.also)}</small>` : ''}</span></li>`;
/** x: { w: { slug, name, img, disposition } | null, items: [{u, n}], u, builds: [{id, name}], build, modes: [{i, label}], mode } */
export function weaponBar(x) {
  const sel = (id, label, list, on) => `<label class="ri-f"><span>${label}</span><select id="${id}" data-k="${id}">${list.map(([v, n, mine]) => `<option value="${esc(v)}"${String(v) === String(on ?? '') ? ' selected' : ''}${mine ? ' data-no-tr' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  return `<section class="af-panel ri-weapon" aria-label="Arma">${x.w ? pict(x.w.img, 'ri-wpic') : ''}
    <div class="ri-pick"><label for="ri-q">${x.w ? 'Cambiar de arma' : 'Elige el arma del Riven'}</label><div class="ri-in">${icon('search')}<input id="ri-q" data-k="ri-q" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="ri-ws" placeholder="Busca un arma (ej. Torid, Rubico)…" autocomplete="off"></div><ul id="ri-ws" role="listbox" aria-label="Armas" hidden></ul></div>
    ${x.w ? `<div class="ri-wid"><b data-no-tr>${esc(x.w.name)}</b><small>Disposición ${x.w.disposition}</small></div><div class="ri-opts">
      ${x.items.length > 1 ? sel('ri-u', 'Versión', x.items.map(i => [i.u, i.n, true]), x.u) : ''}
      ${sel('ri-build', 'Calcular con', [['', 'Build de referencia'], ...x.builds.map(b => [b.id, b.name, true])], x.build)}
      ${x.modes.length > 1 ? sel('ri-mode', 'Ataque', x.modes.map(m => [m.i, m.label]), x.mode ?? x.modes.find(m => m.main)?.i) : ''}</div>` : ''}</section>`;
}

/* ---------- editor ---------- */
const UNIT = { percent: '%', multiply: '×', m: 'm', s: 's' };
export const unitOf = (attrs, k) => UNIT[attrs.find(a => a.slug === k)?.unit] || '';
const opt = (v, n, on, mine) => `<option value="${esc(v)}"${String(v) === String(on ?? '') ? ' selected' : ''}${mine ? ' data-no-tr' : ''}>${esc(n)}</option>`;
const statOpts = (names, k, good) => {
  const l = names.filter(({ a }) => (good ? a.canBeBuff : a.canBeCurse)), far = l.filter(({ a }) => a.isAdvancedTrait), o = ({ a, n }) => opt(a.slug, n, k, true);
  return l.filter(({ a }) => !a.isAdvancedTrait).map(o).join('') + (far.length ? `<optgroup label="Solo con Riven Splicing">${far.map(o).join('')}</optgroup>` : '');
};
const byName = (attrs, tr) => attrs.map(a => ({ a, n: tr(a.label) })).sort((x, y) => x.n.localeCompare(y.n));
const pols = on => opt('', 'Elige', on || '') + ['madurai', 'vazarin', 'naramon'].map(p => opt(p, p[0].toUpperCase() + p.slice(1), on)).join('');
const ranks = on => Array.from({ length: 9 }, (_, r) => opt(r, r, on)).join('');
/** side: 'a' o 'b'. d: borrador { name, pol, rank, pos, neg, mr, rerolls, id }. Los avisos de cada renglón los pone rowNotes() en #ri-m-<lado><renglón>. */
export function formHtml(d, { side, title, attrs, tr = s => s, hint = '' }) {
  const names = byName(attrs, tr), id = k => `ri-${side}-${k}`, f = k => `id="${id(k)}" data-k="${id(k)}" data-f="${side}:${k}"`;
  const row = (x, i, good) => `<div class="ri-row" data-good="${good}">${icon(good ? 'plus' : 'minus')}<select ${f('k' + i)} aria-label="${good ? `Estadística ${i + 1}` : 'Estadística mala'}" aria-describedby="ri-m-${side}${i}"><option value="">${good ? 'Sin estadística' : 'Sin mala'}</option>${statOpts(names, x.k, good)}</select><input ${f('v' + i)} type="text" inputmode="decimal" maxlength="9" autocomplete="off" value="${esc(x.v)}" aria-label="${good ? `Valor ${i + 1}` : 'Valor de la mala'}" aria-describedby="ri-m-${side}${i}"><span class="ri-u" data-no-tr>${unitOf(attrs, x.k)}</span><div class="ri-m" id="ri-m-${side}${i}"></div></div>`;
  return `<section class="af-panel ri-form" data-side="${side}" aria-labelledby="ri-h-${side}"><h2 id="ri-h-${side}">${title}</h2>
    <p class="ri-hint">Escribe los números como los ves en el juego con ese rango.</p>
    ${d.pos.map((x, i) => row(x, i, true)).join('')}${row(d.neg, 3, false)}
    <div class="ri-two"><label class="ri-f"><span>Polaridad</span><select ${f('pol')}>${pols(d.pol)}</select></label><label class="ri-f"><span>Rango</span><select ${f('rank')}>${ranks(d.rank)}</select></label>
      <label class="ri-f"><span>Veces ciclado</span><input ${f('rerolls')} type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${esc(d.rerolls ?? '')}"></label><label class="ri-f"><span>Maestría</span><input ${f('mr')} type="text" inputmode="numeric" maxlength="2" autocomplete="off" value="${esc(d.mr ?? '')}"></label></div>
    <label class="ri-f"><span>Nombre (opcional)</span><input ${f('name')} type="text" maxlength="40" autocomplete="off" value="${esc(d.name)}"${hint ? ` placeholder="${esc(hint)}" data-no-tr` : ''}></label>
    <div class="ri-m" id="ri-m-${side}pol"></div></section>`;
}
/** Avisos de un renglón. e: { why, maybe: el número que quizá quisiste escribir, al rango del formulario }. */
export const rowNote = (e, side, i) => (e ? `<small class="ri-err">${icon('warn')}<span>${esc(e.why)}</span></small>${e.maybe ? `<button class="link" type="button" data-ri="maybe" data-side="${side}" data-i="${i}" data-v="${esc(e.maybe)}">¿Es ${esc(e.maybe)}?</button>` : ''}` : '');

/* ---------- comparar ---------- */
const read = s => Number(String(s).replace('−', '-').replace(/[^\d.-]/g, ''));
/** La diferencia entre dos valores como se ven: «+15.7 %». */
export function deltaText(a, b) {
  const d = Math.round((read(b) - read(a)) * 100) / 100, unit = String(b).replace(/^[+−]?[\d.]+/, '');
  return Number.isFinite(d) && d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}${unit}` : '';
}
// Al ciclar, o frente a un anuncio (ad): ahí nada se guarda ni cambia de lugar.
const SIDES = { a: 'Conviene quedarte con el anterior', b: 'Conviene quedarte con el nuevo' }, ADS = { a: 'Te conviene más el tuyo', b: 'Te conviene más el del anuncio' };
/** Hasta esta diferencia de daño, los estados por segundo pueden decidir. Con más, manda el daño: ya trae sumado el de los estados. Criterio nuestro. */
export const CLOSE = 5;
/**
 * Con cuál conviene quedarte. c: compare(); sa y sb: score() de cada uno. → { pick: 'a' | 'b' | null, title, why: [], note } o null si falta un dato.
 * Manda el daño en la build. Si difiere menos de CLOSE %, deciden los estados por segundo; si también empatan, la calificación, pero solo con menos de 1 % de diferencia de daño.
 */
export function verdict(c, sa, sb, { mine = false, ad = false } = {}) {
  if (!c || !sa || !sb || sa.errs?.length || sb.errs?.length) return null;
  const B = c.inBuild, why = [], blind = [...new Set(c.rows.filter(r => [...(sa.stats || []), ...(sb.stats || [])].some(s => s.k === r.k && s.unseen)).map(r => r.label))];
  let pick = null;
  const both = (x, y, p) => (p === 'a' ? [x, y] : [y, x]);
  if (B?.ok) {
    const x = 100 + B.a.index, y = 100 + B.b.index, far = Math.max(x, y) / Math.max(Math.min(x, y), 1e-9) - 1, where = mine ? 'tu build' : 'la build de referencia', procs = k => 100 + (B[k].procs || 0);
    pick = B.better && B.diff >= CLOSE ? B.better : far >= .01 ? (x > y ? 'a' : 'b') : null;
    if (pick && B.better === pick) { why.push(`Da ${num(B.diff)}${NB}% más daño en ${where}.`); if (procs(pick === 'a' ? 'b' : 'a') > procs(pick) * 1.25) why.push('El otro aplica más estados por segundo, y su daño ya está contado.'); }
    else if (pick && B.better) why.push(`Da ${num(less(B))}${NB}% menos daño, pero aplica bastantes más estados por segundo.`);
    else if (pick) why.push('Dan casi el mismo daño, pero aplica más estados por segundo.');
    else if (B.better) why.push(`Uno da ${num(B.diff)}${NB}% más daño y el otro aplica más estados por segundo: quedan parejos.`);
    else { pick = Math.abs((sa.total ?? 0) - (sb.total ?? 0)) >= 3 ? (sa.total > sb.total ? 'a' : 'b') : null; why.push(pick ? `Dan casi lo mismo en ${where}: decide la calificación.` : 'Dan casi lo mismo y su calificación es muy parecida: decide lo que el cálculo no ve.'); }
    if (sa.ok && sb.ok) { const [p, q] = both(sa.total, sb.total, pick || 'a'); why.push(pick ? (p >= q ? `Su calificación es ${p}; la del otro, ${q}.` : `Su calificación es ${p} y la del otro ${q}, pero en esta comparación rinde más.`) : `Calificaciones: ${p} y ${q}.`); }
  } else {
    if (!Number.isFinite(sa.roll) || !Number.isFinite(sb.roll)) return null;
    pick = Math.abs(sa.roll - sb.roll) >= 3 ? (sa.roll > sb.roll ? 'a' : 'b') : null; const [p, q] = both(sa.roll, sb.roll, pick || 'a');
    why.push(pick ? `Sus tiradas son mejores: ${p} de 100 contra ${q}.` : 'Sus tiradas son casi iguales.', 'No hay datos de daño de esta arma: solo se comparan las tiradas, no si las estadísticas le sirven.');
  }
  return { pick, title: pick ? (ad ? ADS : SIDES)[pick] : 'Están casi iguales', why, note: blind.length ? `El cálculo no ve ${blind.join(', ')}: tómalo en cuenta.` : '' };
}
/** Cuánto daño menos da el que da menos. B.diff mide lo contrario: cuánto más da el otro. */
const less = B => { const [x, y] = [100 + B.a.damage, 100 + B.b.damage]; return (1 - Math.min(x, y) / Math.max(x, y)) * 100; };
const big = (n, loc) => Math.round(n).toLocaleString(loc);
/** c: compare(); v: verdict(); sa, sb: score(). ad: el segundo es de un anuncio. */
export function compareHtml(c, v, sa, sb, { mine = false, ad = false, loc = 'es-MX' } = {}) {
  const cell = x => (x ? `<b data-no-tr>${esc(x.text)}</b>${letter(x.roll)}` : '<span class="ri-0">No la tiene</span>'), B = c.inBuild;
  const how = r => `${r.better ? own(deltaText(r.a.text, r.b.text)) + ' ' : ''}<span>${{ b: 'Mejora', a: 'Empeora' }[r.better] || 'Igual'}</span>`;
  const row = r => `<tr><th scope="row">${icon(r.good ? 'plus' : 'minus')}${vh(r.good ? 'Buena' : 'Mala')} <span>${esc(r.label)}</span></th><td data-win="${r.better === 'a'}">${cell(r.a)}</td><td data-win="${r.better === 'b'}">${cell(r.b)}</td><td class="ri-d" data-to="${r.better || ''}">${icon(r.better === 'b' ? 'up' : r.better === 'a' ? 'down' : 'minus')}${r.a && r.b ? how(r) : `<span>${r.good ? (r.b ? 'Se agrega' : 'Se pierde') : r.b ? 'Aparece esta mala' : 'Ya no la tiene'}</span>`}</td></tr>`;
  const foot = (label, x, y, d, to) => `<tr class="ri-tot"><th scope="row">${label}</th><td data-win="${to === 'a'}">${x}</td><td data-win="${to === 'b'}">${y}</td><td class="ri-d" data-to="${to || ''}">${d}</td></tr>`;
  const to = (x, y) => (x === y ? null : y > x ? 'b' : 'a'), step = d => (d ? own(`${d > 0 ? '+' : '−'}${Math.abs(d)}`) : '<span>Igual</span>');
  return `<section class="ri-verdict" data-pick="${v?.pick || ''}" aria-labelledby="ri-vt">${icon(v?.pick ? 'check' : 'info')}<div><h2 id="ri-vt" tabindex="-1">${v ? v.title : 'Todavía no se puede decidir'}</h2>${v ? `<ul>${v.why.map(w => `<li>${esc(w)}</li>`).join('')}${v.note ? `<li>${esc(v.note)}</li>` : ''}</ul>` : '<p>Corrige lo marcado en los dos Rivens.</p>'}
      <p class="ri-est">${badge('Estimación', { ico: 'info' })}<span>Es un cálculo con los datos de la app. En el juego también cuentan el enemigo y cómo juegas.</span></p></div></section>
    ${c.low ? '<p class="ri-hint">Los dos se calculan como si ya estuvieran a rango 8, y así se ven sus números en la tabla.</p>' : ''}
    <div class="ri-tw" tabindex="0" role="region" aria-label="Qué cambia"><table class="ri-t"><thead><tr><th scope="col">Estadística</th><th scope="col">${ad ? 'El tuyo' : 'Anterior'}</th><th scope="col">${ad ? 'El del anuncio' : 'Nuevo'}</th><th scope="col">Cambio</th></tr></thead><tbody>${c.rows.map(row).join('')}</tbody><tfoot>
      ${sa?.ok && sb?.ok ? foot('Calificación', `<b data-no-tr>${sa.total}</b> <span>${esc(sa.word)}</span>`, `<b data-no-tr>${sb.total}</b> <span>${esc(sb.word)}</span>`, step(sb.total - sa.total), to(sa.total, sb.total)) : ''}
      ${sa && sb && Number.isFinite(sa.roll) && Number.isFinite(sb.roll) ? foot('Tirada', `<b data-no-tr>${sa.roll}</b>`, `<b data-no-tr>${sb.roll}</b>`, step(sb.roll - sa.roll), to(sa.roll, sb.roll)) : ''}
      ${B?.ok ? foot(mine ? 'Daño en tu build' : 'Daño en la build de referencia', own(big(B.a.total, loc)), own(big(B.b.total, loc)), B.better ? own(pct((B.b.total / B.a.total - 1) * 100)) : '<span>Casi igual</span>', B.better) : ''}</tfoot></table></div>
    ${B?.ok ? `<p class="ri-hint"><span>${esc(B.ref.why)}</span> <span>Sin Riven da ${big(B.without, loc)}.</span></p>` : B ? `<p class="ri-warn">${icon('warn')}<span>${esc(B.why)}</span></p>` : ''}`;
}

/* ---------- por arma ---------- */
/** s: suggest(). w: arma. */
export function suggestHtml(s, w, R) {
  if (!s.ok) return `<p class="ri-warn">${icon('warn')}<span>${esc(s.blind ? 'De esta arma no hay datos de daño, así que no se puede decir qué estadísticas le convienen ni cuáles evitar. En Analizar sí se califica la tirada de tu Riven.' : s.why)}</span></p>`;
  const top = Math.max(...s.stats.map(x => x.index), 1), span = x => range(w.slug, x.k, { shape: '3+1' }, R)?.text.join(' – ') || x.text, seen = new Set(s.best.pos.map(x => x.k));
  const line = (x, i) => `<li${seen.has(x.k) ? ' class="on"' : ''}><span class="ri-pos" data-no-tr>${i + 1}</span><b>${esc(x.label)}</b>${seen.has(x.k) ? badge('Del mejor trío', { tone: 'gold', ico: 'star-on' }) : ''}<span class="af-bar" style="--v:${Math.max(0, x.index) / top}" aria-hidden="true"><i></i></span><small><span data-no-tr>${esc(span(x))}</span> · <span>${Math.abs(x.damage) >= .5 ? `${x.damage > 0 ? 'sube' : 'baja'} el daño ${num(x.damage)}${NB}%` : 'sube los estados, casi nada el daño'}</span></small></li>`;
  const soft = s.neg.filter(x => x.helps || (x.unseen && !x.care) || x.index > -.5).slice(0, 5), bad = s.neg.filter(x => !x.helps && !x.unseen && x.index <= -.5).reverse().slice(0, 5), fine = s.stats.filter(x => x.index > 0);
  const neg = (x, good) => `<li>${icon(good ? 'check' : 'close')}<b>${esc(x.label)}</b><small>${esc(x.helps ? 'A esta arma le conviene: con ella rinde más.' : x.unseen ? x.note : Math.abs(x.damage) >= .5 ? `Quita ${num(x.damage)}${NB}% del daño con el mejor trío.` : 'Quita estados por segundo.')}</small></li>`;
  const bits = l => l.map(x => `<li><b data-no-tr>${esc(x.text)}</b> <span>${esc(x.label)}</span></li>`).join('');
  return `<div class="ri-cols"><section class="af-panel"><h2>Qué buscar, en orden</h2><p class="ri-hint">Ordenadas por lo que cada una sola le suma a esta arma, con una tirada media. Es una estimación.</p>
      <ol class="ri-rank">${fine.slice(0, 8).map(line).join('')}</ol>${fine.length > 8 ? `<details><summary>Ver las otras ${fine.length - 8}</summary><ol class="ri-rank" start="9">${fine.slice(8).map((x, i) => line(x, i + 8)).join('')}</ol></details>` : ''}
      <details><summary>Lo que el cálculo no ve</summary><ul class="ri-negs">${s.unseen.map(x => `<li>${icon('info')}<b>${esc(x.label)}</b><small>${esc(x.note)}${x.only?.damage > 0 ? ` <span>Contra ella sube el daño ${num(x.only.damage)}${NB}%.</span>` : ''}</small></li>`).join('')}</ul></details>
      ${s.spliced.length ? `<details><summary>Solo con Riven Splicing</summary><ol class="ri-rank">${s.spliced.map(line).join('')}</ol></details>` : ''}</section>
    <div class="ri-stack"><section class="af-panel gold"><h2>El mejor que encontramos</h2><ul class="ri-best">${bits(s.best.pos)}${s.best.neg ? `<li class="neg"><b data-no-tr>${esc(s.best.neg.text)}</b> <span>${esc(s.best.neg.label)}</span></li>` : ''}</ul>
        <p class="ri-hint">Juntas suben el daño ${num(s.best.gain.damage)}${NB}% con tiradas medias.</p>${btn('best', 'market', 'Buscar uno así en Market')}</section>
      <section class="af-panel"><h2>Malas que casi no estorban</h2>${soft.length ? `<ul class="ri-negs">${soft.map(x => neg(x, true)).join('')}</ul>` : '<p class="ri-hint">En esta arma todas las malas quitan algo.</p>'}</section>
      <section class="af-panel"><h2>Malas que conviene evitar</h2>${bad.length ? `<ul class="ri-negs bad">${bad.map(x => neg(x, false)).join('')}</ul>` : '<p class="ri-hint">Ninguna le quita daño a esta arma.</p>'}</section>
      <section class="af-panel"><h2>Con qué se calculó</h2><p class="ri-hint"><b>${esc(s.ref.n)}</b>. <span>${esc(s.ref.why)}</span></p>${s.ref.mods.length ? `<p class="ri-mods" data-no-tr>${s.ref.mods.map(m => esc(m.n)).join(' · ')}</p>` : ''}<ul class="ri-why">${s.ref.assume.map(a => `<li>${esc(a)}</li>`).join('')}</ul></section></div></div>`;
}

/* ---------- Market ---------- */
const STATUS = { ingame: 'En el juego', online: 'En línea' };
export const adRef = a => (/^[0-9a-f]{24}$/.test(a.id) ? 'auction/' + a.id : '');
/** La misma búsqueda, en la página de Warframe Market. */
export const searchRef = path => path.replace(/^v1\//, '');
const calm = s => String(s).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
/** El mensaje para el chat del juego, siempre en inglés: es el que entiende cualquiera. n: nombre del arma en inglés. */
export const adMessage = (a, n) => `/w ${calm(a.owner)} Hi! ${a.price ? `I want to buy your riven: "${calm(`${n} ${a.riven.name}`)}" for ${a.price} platinum.` : `I'm interested in the riven you are auctioning: "${calm(`${n} ${a.riven.name}`)}"${a.bid ?? a.start ? ` (${a.bid !== null ? 'top bid' : 'starting price'}: ${a.bid ?? a.start} platinum)` : ''}.`} (warframe.market)`;
const pl = (v, loc) => `<b class="ri-pl"><span data-no-tr>${v.toLocaleString(loc)}</span>${icon('plat')}${vh('platinos')}</b>`;
/** Un anuncio de rankAds(). i: su lugar en la lista. */
export function adHtml(a, i, R, { loc = 'es-MX', ago, mine = false } = {}) {
  // La tirada se mide con el rango en que escribieron los números; se enseñan a rango 8, para compararlos.
  const P = possible({ ...a.riven, rank: a.seen ?? a.riven.rank ?? 8 }, R), at8 = possible({ ...a.riven, rank: 8 }, R).stats, ref = adRef(a), price = a.direct ? (a.price ? `<span>Venta directa</span>${pl(a.price, loc)}` : '<span>Venta directa</span><span>Sin precio</span>')
    : `<span>Subasta</span>${a.bid !== null ? `<span>Puja actual</span>${pl(a.bid, loc)}` : a.start !== null ? `<span>Empieza en</span>${pl(a.start, loc)}` : ''}${a.price ? `<span>Compra ya</span>${pl(a.price, loc)}` : ''}`;
  return `<li class="ri-ad" data-rar="riven"><div class="ri-ad-h"><b data-no-tr>${esc(a.riven.name || 'Riven')}</b>${polIcon(a.riven.pol)}${a.sim != null ? badge(`Se parece ${a.sim}${NB}%`, { tone: a.sim >= 60 ? 'energy' : '' }) : ''}</div>
    <ul class="ri-adst">${P.stats.map((s, k) => `<li data-good="${s.good}">${name(at8[k])}${letter(a.fits ? s.roll : null)}</li>`).join('')}</ul>
    <p class="ri-adp">${price}</p>
    <p class="ri-who"><i class="ri-dot" data-on="${a.on}" aria-hidden="true"></i><b data-no-tr>${esc(a.owner || '?')}</b> <span>${STATUS[a.st] || 'Desconectado'}</span> · <span>Reputación ${a.rep}</span>${Number.isFinite(a.rank) ? ` · <span>Rango ${a.rank} de 8</span>` : ''}${a.rerolls !== null ? ` · <span>${a.rerolls === 1 ? '1 ciclo' : `${a.rerolls} ciclos`}</span>` : ''}${a.mr !== null ? ` · <span>Maestría ${a.mr}</span>` : ''}${a.updated && ago ? ` · <span>${ago(a.updated)}</span>` : ''}</p>
    ${a.fits ? '' : `<p class="ri-warn">${icon('warn')}<span>${a.old ? 'Sus números son de antes de la actualización 45: en el juego hoy se ven más altos.' : 'Sus números no cuadran con esta arma: pídele una captura antes de comprar.'}</span></p>`}
    <div class="ri-acts">${btn('whisper', 'copy', 'Copiar mensaje', { attrs: `data-i="${i}" data-k="ri-w-${i}"` })}${mine ? btn('adcmp', 'refresh', 'Comparar con el tuyo', { attrs: `data-i="${i}" data-k="ri-c-${i}"` }) : ''}${ref ? `<a class="btn small ghost" href="https://warframe.market/${ref}" data-wfm="${ref}" target="_blank" rel="noopener">${icon('external')}<span>Abrir el anuncio</span></a>` : ''}</div></li>`;
}
const TRUST = { high: ['Confianza buena', ''], mid: ['Confianza media', ''], low: ['Muy pocos datos', 'warn'] };
/** p: priceSummary(). */
export function priceHtml(p, { loc = 'es-MX' } = {}) {
  const fact = (label, v) => (v === null || v === undefined ? '' : `<div class="ri-fact"><small>${label}</small>${pl(v, loc)}</div>`);
  return `<section class="af-panel ri-price" aria-labelledby="ri-ph"><h2 id="ri-ph">Cuánto piden</h2><div class="ri-range">${p.range ? `<b class="ri-pl"><span data-no-tr>${p.range.low.toLocaleString(loc)} – ${p.range.high.toLocaleString(loc)}</span>${icon('plat')}${vh('platinos')}</b>` : '<b>Sin rango de precio</b>'}${badge(...(([t, tone]) => [t, { tone, ico: tone ? '' : 'info' }])(TRUST[p.trust]))}</div>
    ${p.text.map(t => `<p class="ri-hint">${esc(t)}</p>`).join('')}
    <div class="ri-facts2">${fact('Lo más barato', p.direct.min)}${fact('Lo más barato en línea', p.direct.onlineMin)}${p.cut ? '' : fact('El de en medio', p.direct.median)}${fact('Puja más baja en subasta', p.auctions.bidMin)}</div></section>`;
}

/* ---------- lo leído de la pantalla ---------- */
const doubt = (l, tr) => l.filter(k => Object.hasOwn(DOUBTS, k)).map(k => `<small class="ri-err">${icon('warn')}<span>${esc(tr(DOUBTS[k]))}</span></small>`).join('');
const raw = s => (s ? `<small class="ri-raw"><span>Se leyó:</span> <q data-no-tr>${esc(s)}</q></small>` : '');
/** Lo que falta saber de las dos cartas juntas. cards: con side y role; l: códigos de DOUBTS. Cuál es el anterior se puede cambiar siempre. */
export const pairHtml = (cards, l, tr = s => s) => `${doubt(l, tr)}${cards.length > 1 ? `<div class="ri-alts" role="group" aria-label="¿Cuál es el que tenías?"><span>¿Cuál es el que tenías?</span>${cards.map((c, i) => `<button class="chip${c.role === 'old' ? ' active' : ''}" type="button" data-ri="old" data-c="${i}" data-k="ri-old-${c.side}" aria-pressed="${c.role === 'old'}">${c.side === 'right' ? 'El de la derecha' : 'El de la izquierda'}</button>`).join('')}</div>` : ''}`;
/** Cuántas cosas quedan por mirar en esa carta. */
export const doubtsOf = c => c.doubts.length + c.stats.reduce((n, s) => n + (s.doubts.length ? 1 : 0), 0) + ['weapon', 'name', 'mr', 'rerolls', 'rank', 'polarity'].filter(k => c[k]?.doubts?.length).length;
/**
 * Una carta leída, para confirmar. Lo dudoso lleva su aviso y, si hay, otras opciones a un toque.
 * weapons: [{ slug, name }]; attrs: attrsFor() de su arma o [] si no se conoce.
 */
export function readHtml(c, i, { title, weapons, attrs, tr = s => s, two = false }) {
  const names = byName(attrs, tr), f = k => `data-k="ri-r${i}-${k}" data-r="${i}:${k}"`, label = k => names.find(x => x.a.slug === k)?.n || k;
  const fix = (k, v, text) => `<button class="chip" type="button" data-ri="alt" data-c="${i}" data-at="${k}" data-v="${esc(v)}"><span data-no-tr>${esc(text)}</span></button>`;
  const alts = l => (l ? `<div class="ri-alts"><small>¿O era esto?</small>${l}</div>` : '');
  const line = (s, j) => `<li class="ri-line${s.doubts.length ? ' ask' : ''}"><div class="ri-row2"><select ${f('k' + j)} aria-label="Estadística ${j + 1}"><option value="">Elige</option>${names.map(({ a, n }) => opt(a.slug, n, s.slug, true)).join('')}</select><input ${f('v' + j)} type="text" inputmode="decimal" maxlength="9" autocomplete="off" value="${esc(s.shown ?? '')}" aria-label="Valor ${j + 1}"${s.slug ? '' : ' disabled'}><span class="ri-u" data-no-tr>${unitOf(attrs, s.slug)}</span>
      <button class="btn small ghost" type="button" data-ri="drop" data-c="${i}" data-i="${j}" data-k="ri-r${i}-x${j}" aria-label="Quitar este renglón" title="Quitar este renglón">${icon('close')}</button></div>
      <span class="ri-side">${s.neg === null ? '<span>Sin signo</span>' : s.neg ? `${icon('down')}<span>Mala</span>` : `${icon('up')}<span>Buena</span>`}${s.hand ? `${icon('check')}<span>Revisado</span>` : ''}</span>${s.hand ? '' : raw(s.raw)}${doubt(s.doubts, tr)}
      ${alts(s.alts.map(a => (a.slug ? fix('k' + j, a.slug, label(a.slug)) : fix('v' + j, a.shown, a.shown))).join(''))}${s.doubts.length && s.slug && s.shown != null ? btn('ok', 'check', 'Está bien', { attrs: `data-c="${i}" data-i="${j}" data-k="ri-r${i}-o${j}"` }) : ''}</li>`;
  const field = (k, text, input, d) => `<div class="ri-line${d.doubts.length ? ' ask' : ''}"><label class="ri-f"><span>${text}</span>${input}</label>${doubt(d.doubts, tr)}</div>`;
  const box = (k, d, len) => `<input ${f(k)} type="text" inputmode="numeric" maxlength="${len}" autocomplete="off" value="${esc(d.v ?? '')}">`;
  return `<section class="af-panel ri-read" data-rar="riven" aria-label="${title}"><div class="ri-rt"><h3>${title}</h3>${two ? btn('only', 'check', 'Usar solo este', { attrs: `data-c="${i}" data-k="ri-only${i}"` }) : ''}</div>${doubt(c.doubts, tr)}${c.unread.length ? `<p class="ri-raw"><span>No se entendió:</span> <q data-no-tr>${esc(c.unread.join(' · '))}</q></p>` : ''}
    ${field('weapon', 'Arma', `<select ${f('weapon')}><option value="">Elige</option>${weapons.map(w => opt(w.slug, w.name, c.weapon.v, true)).join('')}</select>`, c.weapon)}${c.weapon.doubts.length ? alts(c.weapon.alts.map(slug => fix('weapon', slug, weapons.find(w => w.slug === slug)?.name || slug)).join('')) : ''}
    <ul class="ri-lines">${c.stats.map(line).join('')}</ul>${c.stats.length < 4 && names.length ? `<label class="ri-f"><span>Agregar un renglón que falta</span><select ${f('add')}><option value="">Elige la estadística</option>${names.filter(x => !c.stats.some(s => s.slug === x.a.slug)).map(({ a, n }) => opt(a.slug, n, '', true)).join('')}</select></label>` : ''}
    <div class="ri-two">${field('polarity', 'Polaridad', `<select ${f('polarity')}>${pols(c.polarity.v)}</select>`, c.polarity)}${field('rank', 'Rango', `<select ${f('rank')}><option value="">Elige</option>${ranks(c.rank.v)}</select>`, c.rank)}${field('rerolls', 'Veces ciclado', box('rerolls', c.rerolls, 4), c.rerolls)}${field('mr', 'Maestría', box('mr', c.mr, 2), c.mr)}</div></section>`;
}
