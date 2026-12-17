// Tu avance: cómo crece tu colección, lo que conseguiste y a qué ritmo.
import { store } from './store.js';
import { noteDay, chart, dayTime } from './progress-core.js';
import { masteryPoints } from './mastery.js';
import { locale } from './i18n.js';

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
      <g transform="translate(${PAD.l} ${PAD.t})">
        ${c.ticks.map(k => `<line class="pg-grid" x1="0" x2="${w}" y1="${k.y.toFixed(1)}" y2="${k.y.toFixed(1)}"/><text x="-10" y="${(k.y + 4).toFixed(1)}" text-anchor="end">${num(k.n)}</text>`).join('')}
        <path class="pg-line" d="${c.line}"/>
        <text x="0" y="${H + 20}">${esc(short(days[0][0]))}</text><text x="${w}" y="${H + 20}" text-anchor="end">${esc(short(days.at(-1)[0]))}</text>
        <circle class="pg-dot" cx="${last.x}" cy="${last.y}" r="4"/>
        <g class="pg-hover" visibility="hidden"><line y1="0" y2="${H}"/><circle class="pg-dot" r="5"/></g>
      </g></svg><div class="pg-tip" hidden></div></div>
    <details class="nx-hidden"><summary>Ver los números</summary><table class="pg-table"><thead><tr><th>Día</th><th>Objetos</th><th>Puntos de maestría</th></tr></thead><tbody>${[...days].reverse().slice(0, 120).map(d => `<tr><td data-no-tr>${esc(long(d[0]))}</td><td>${num(d[1])}</td><td>${num(d[2])}</td></tr>`).join('')}</tbody></table></details>`;
}


export function renderProgress(el) {
  if (!catalog) return;
  const open = el.querySelector('details')?.open;
  el.innerHTML = `
    <h2>Tu colección en el tiempo</h2>${chartHtml(el.clientWidth || 700)}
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
