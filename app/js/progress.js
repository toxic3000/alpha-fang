// Tu avance: cómo crece tu colección, lo que conseguiste y a qué ritmo.
import { store } from './store.js';
import { noteDay, chart, dayTime } from './progress-core.js';
import { between } from './progress-core.js';
import { weekly } from './progress-core.js';
import { masteryPoints } from './mastery.js';
import { MAX_RANK, rankFromXp, rankName, xpForRank } from './mastery.js';
import { span } from './plan-core.js';
import { copyText } from './net.js';
import { t } from './i18n.js';
import { locale } from './i18n.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';
import { myRank } from './account.js';
import { bar as gauge } from './look.js';
import { pic, ring, crest } from './look-a.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => n.toLocaleString(locale());
const DAY = 864e5, H = 190, PAD = { l: 64, r: 14, t: 12, b: 28 };
const ui = { ix: 1, days: 0 };
let catalog = null, geo = null;
export const indexProgress = c => { catalog = c; };

const owned = () => catalog.items.filter(i => store.status(i.u) === 'owned');
const points = () => owned().reduce((s, i) => s + masteryPoints(i), 0);

/** Guarda cómo va tu colección hoy. */
export function track() {
  const days = store.data.days || [], next = noteDay(days, Date.now(), owned().length, points());
  if (next !== days) { store.data.days = next; store.save(); }
}

// ---------- Gráfica ----------
const short = k => new Date(dayTime(k)).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
const long = k => new Date(dayTime(k)).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
function shownDays() {
  const all = store.data.days || [];
  if (!ui.days) return all;
  const from = Date.now() - ui.days * DAY, k = all.findIndex(d => dayTime(d[0]) >= from);
  return k < 0 ? all.slice(-1) : all.slice(k);
}
const chip = (on, data, label) => `<button class="chip ${on ? 'active' : ''}" aria-pressed="${on}" ${data}>${label}</button>`;
function chartHtml(width) {
  const days = shownDays(), w = Math.max(240, width - PAD.l - PAD.r - 2);
  const bar = `<div class="pg-bar"><div class="chips">${chip(ui.ix === 1, 'data-pg-ix="1"', 'Objetos')}${chip(ui.ix === 2, 'data-pg-ix="2"', 'Puntos de maestría')}</div>
    <div class="chips">${chip(ui.days === 30, 'data-pg-days="30"', '30 días')}${chip(ui.days === 90, 'data-pg-days="90"', '90 días')}${chip(!ui.days, 'data-pg-days="0"', 'Todo')}</div></div>`;
  geo = null;
  if (days.length < 2) return `${bar}<div class="empty">Hoy empieza tu historial. La gráfica aparece en cuanto haya dos días.</div>`;
  const c = geo = chart(days, ui.ix, w, H), last = c.pts.at(-1);
  return `${bar}<div class="pg-chart" data-no-tr><svg width="${w + PAD.l + PAD.r}" height="${H + PAD.t + PAD.b}" role="img" aria-label="${esc(`${short(days[0][0])} – ${short(days.at(-1)[0])}: ${num(c.pts[0].v)} → ${num(last.v)}`)}">
      <defs><linearGradient id="pg-fill" x1="0" y1="0" x2="0" y2="1"><stop class="a" offset="0"/><stop class="b" offset="1"/></linearGradient></defs>
      <g transform="translate(${PAD.l} ${PAD.t})">
        ${c.ticks.map(k => `<line class="pg-grid" x1="0" x2="${w}" y1="${k.y.toFixed(1)}" y2="${k.y.toFixed(1)}"/><text x="-10" y="${(k.y + 4).toFixed(1)}" text-anchor="end">${num(k.n)}</text>`).join('')}
        <path fill="url(#pg-fill)" d="${c.line}V${H}H0Z"/><path class="pg-line" d="${c.line}"/>
        <text x="0" y="${H + 20}">${esc(short(days[0][0]))}</text><text x="${w}" y="${H + 20}" text-anchor="end">${esc(short(days.at(-1)[0]))}</text>
        <circle class="pg-dot" cx="${last.x}" cy="${last.y}" r="4"/>
        <g class="pg-hover" visibility="hidden"><line y1="0" y2="${H}"/><circle class="pg-dot" r="5"/></g>
      </g></svg><div class="pg-tip" hidden></div></div>
    <details class="nx-hidden"><summary>Ver los números</summary><table class="pg-table"><thead><tr><th>Día</th><th>Objetos</th><th>Puntos de maestría</th></tr></thead><tbody>${[...days].reverse().slice(0, 120).map(d => `<tr><td data-no-tr>${esc(long(d[0]))}</td><td>${num(d[1])}</td><td>${num(d[2])}</td></tr>`).join('')}</tbody></table></details>`;
}

// ---------- Últimos 7 días ----------
const byId = () => new Map(catalog.items.map(i => [i.u, i]));
function weekOf(end, ids = byId()) {
  const g = between(store.data.gains || [], end - 7 * DAY, end, ids, masteryPoints);
  const s = (store.data.sessions || []).filter(x => x.e >= end - 7 * DAY && x.e < end);
  return { items: g.items.length, parts: g.parts.length, pts: g.pts, min: s.reduce((a, x) => a + (x.e - x.s) / 6e4, 0), names: g.items.map(i => i.n) };
}
function weekHtml() {
  const now = Date.now() + 1, a = weekOf(now), b = weekOf(now - 7 * DAY);
  // Dos barras: esta semana y la anterior, a la misma escala. El dato va escrito; las barras solo lo dibujan.
  const tile = (ico, n, k, f) => { const top = Math.max(a[k], b[k]) || 1, line = (cls, v) => `<i class="${cls}" style="--v:${(v / top).toFixed(3)}"></i>`;
    return `<div class="h-tile ss-tile">${icon(ico)}<small>${n}</small><b>${f(a[k])}</b><span>${`${f(b[k])} la semana anterior`}</span><span class="pg-cmp" aria-hidden="true">${line('now', a[k])}${line('old', b[k])}</span></div>`; };
  return `<h2>Últimos 7 días</h2><div class="h-tiles">${tile('arsenal', 'Objetos', 'items', num)}${tile('collection', 'Piezas', 'parts', num)}${tile('up', 'Puntos de maestría', 'pts', num)}${tile('session', 'Tiempo en sesiones', 'min', span)}</div>
    <p class="hint">Cuenta lo que marcas de uno en uno. Lo de la Carga rápida y «Marcar varios» no cuenta como logro.</p>`;
}
// ---------- Tu ritmo ----------
/** Con tu rango de verdad: el ritmo sale de lo que marcas, y cuánto te falta a ti lo sabe Maestría. */
function realPace(r) {
  const perWeek = weekly(store.data.gains || [], Date.now(), byId(), masteryPoints);
  if (r >= MAX_RANK) return '';
  return `<h2>Tu ritmo</h2><div class="pg-pace">${crest(r, 'sm')}<div><p>${perWeek ? `<span>${`Vas a unos ${num(perWeek)} puntos por semana.`}</span>` : '<span>Marca lo que vayas consiguiendo unos días y te digo a qué ritmo vas.</span>'}
      <span>${`De ${rankName(r)} a ${rankName(r + 1)} son ${num(xpForRank(r + 1) - xpForRank(r))} puntos.`}</span> <span>En Maestría ves cuántos te faltan a ti.</span></p></div>${crest(r + 1, 'sm goal')}
    <small>El ritmo sale de lo que marcas, como si todo llegara a su rango máximo. No incluye misiones ni intrínsecos.</small></div>`;
}
function paceHtml() {
  const real = myRank();
  if (real != null) return realPace(real);
  const perWeek = weekly(store.data.gains || [], Date.now(), byId(), masteryPoints);
  const xp = points(), r = rankFromXp(xp), lo = xpForRank(r), hi = xpForRank(r + 1), w = Math.ceil((hi - xp) / perWeek);
  if (r >= MAX_RANK) return '';   // ya no hay otro rango
  const text = !perWeek ? `<span>${`Te faltan ${num(hi - xp)} puntos para ${rankName(r + 1)}.`}</span> <span>Marca lo que vayas consiguiendo unos días y te digo a qué ritmo vas.</span>`
    : `<span>${`Vas a unos ${num(perWeek)} puntos por semana.`}</span> <span>${w <= 1 ? `A ese ritmo llegas a ${rankName(r + 1)} en una semana o menos.` : `A ese ritmo llegas a ${rankName(r + 1)} en unas ${num(w)} semanas.`}</span>`;
  return `<h2>Tu ritmo</h2><div class="pg-pace">${crest(r, 'sm')}<div><p>${text}</p>${gauge((xp - lo) / (hi - lo), 'Maestría')}</div>${crest(r + 1, 'sm goal')}
    <small>Según el equipo que tienes marcado, como si todo estuviera a su rango máximo. No incluye misiones ni intrínsecos.</small></div>`;
}
// ---------- Por categoría ----------
function catsHtml() {
  const cards = Object.entries(catalog.categories).map(([c, label]) => {
    const all = catalog.items.filter(i => i.c === c), n = all.filter(i => store.status(i.u) === 'owned').length;
    if (!all.length) return '';
    return `<div class="pg-cat">${ring(n / all.length, `${Math.floor(n / all.length * 100)}<small>%</small>`, `${n} de ${all.length}`)}<b>${esc(label)}</b><small>${`${num(n)} de ${num(all.length)}`}</small></div>`;
  }).join('');
  return `<h2>Tu colección por categoría</h2><div class="pg-cats af-stag">${cards}</div>`;
}
// ---------- Lo último que conseguiste ----------
function latestHtml() {
  const ids = byId(), rows = [];
  for (const [at, u, p] of [...(store.data.gains || [])].reverse()) {
    const i = ids.get(u), x = p && i?.parts.find(y => y.u === p);
    if (!i || (p && (!x || x.res))) continue;
    rows.push({ at, n: x ? x.fn || x.n : i.n, p, img: i.img });
    if (rows.length === 12) break;
  }
  if (!rows.length) return '';
  return `<div class="rt-head"><h2>Lo último que conseguiste</h2><button class="btn small ghost" data-pg-copy>${icon('copy')}Copiar mi semana</button></div>
    <div class="pg-got af-stag">${rows.map(r => `<div class="af-card">${pic(r.img, r.p ? 'collection' : 'arsenal', 'big')}<span class="af-card-b"><b data-no-tr>${esc(r.n)}</b><small><span>${r.p ? 'Pieza' : 'Objeto'}</span> · <span data-no-tr>${esc(new Date(r.at).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' }))}</span></small></span></div>`).join('')}</div>`;
}
export function weekText() {
  const a = weekOf(Date.now() + 1);
  return [t('Mi semana en Warframe'),
    `${t('Objetos')}: ${num(a.items)}${a.names.length ? ` (${a.names.slice(0, 15).join(', ')}${a.names.length > 15 ? '…' : ''})` : ''}`,
    `${t('Piezas')}: ${num(a.parts)}`, `${t('Puntos de maestría')}: ${num(a.pts)}`,
    `${t('Colección')}: ${num(owned().length)} / ${num(catalog.items.length)}`, '— Alfa Fang'].join('\n');
}

export function renderProgress(el) { if (catalog) keepFocus(el, () => draw(el)); }
function draw(el) {
  const open = el.querySelector('details')?.open;
  el.innerHTML = `
    ${weekHtml()}
    ${paceHtml()}
    <h2>Tu colección en el tiempo</h2>${chartHtml(el.clientWidth || 700)}
    ${catsHtml()}
    ${latestHtml()}
  `;
  if (open && el.querySelector('details')) el.querySelector('details').open = true;
}

/** h: {toast} */
export function bindProgress(el, h) {
  el.addEventListener('click', async e => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.pgIx) { ui.ix = +d.pgIx; renderProgress(el); }
    if (d.pgDays) { ui.days = +d.pgDays; renderProgress(el); }
    if ('pgCopy' in d) { try { await copyText(weekText()); h.toast('Copiado. Pégalo donde quieras.'); } catch { h.toast('No se pudo copiar'); } }
  });
  const hide = () => { el.querySelector('.pg-hover')?.setAttribute('visibility', 'hidden'); const x = el.querySelector('.pg-tip'); if (x) x.hidden = true; };
  el.addEventListener('pointermove', e => {
    const box = e.target.closest('.pg-chart');
    if (!box || !geo) return hide();
    const x = e.clientX - box.getBoundingClientRect().left - PAD.l;
    const p = geo.pts.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)), g = box.querySelector('.pg-hover'), tip = box.querySelector('.pg-tip');
    g.setAttribute('visibility', 'visible');
    g.querySelector('line').setAttribute('x1', p.x); g.querySelector('line').setAttribute('x2', p.x);
    g.querySelector('circle').setAttribute('cx', p.x); g.querySelector('circle').setAttribute('cy', p.y);
    tip.hidden = false;
    tip.innerHTML = `<b>${num(p.v)}</b><small>${esc(long(p.k))}</small>`;
    tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, p.x + PAD.l - tip.offsetWidth / 2)) + 'px';
    const up = p.y + PAD.t - tip.offsetHeight - 12;
    tip.style.top = (up < 0 ? p.y + PAD.t + 12 : up) + 'px';
  });
  el.addEventListener('pointerleave', hide);
  let timer;
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (el.offsetParent) renderProgress(el); }, 150); });
}
