// Avisos: eliges qué te importa y Alpha Fang te avisa con un aviso de Windows mientras está abierto.
// Solo usa datos públicos que la app ya consulta; no mira el juego.
import { store } from './store.js';
import { world, freshCycles, CYCLE_RULES } from './world.js';
import { notify } from './net.js';
import { t } from './i18n.js';
import * as core from './alarms-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let el = null, hooks = {}, catalog = { items: [], relics: [] };
export const indexAlarms = c => { catalog = c; };
const cfg = () => store.alarms();
const set = change => store.setAlarms(change);
const toggleIn = (list, x) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

// ---------- Revisar y avisar ----------
function due(now) {
  freshCycles();
  const c = cfg(), d = world.data;
  return [
    ...core.cyclesDue(d, c, CYCLE_RULES, now),
  ];
}
/** Da los avisos: uno por cosa, y si son muchos a la vez, uno solo que los junta. */
function send(list) {
  if (list.length <= 2) for (const x of list) notify(x.title, x.body);
  else notify(`${list.length} avisos`, list.slice(0, 4).map(x => t(x.title)).join(' · ') + (list.length > 4 ? ' · …' : ''));
}
export function checkAlarms(now = Date.now()) {
  const list = core.fresh(due(now), cfg().sent);
  if (!list.length) return [];
  set({ sent: { ...core.prune(cfg().sent, now), ...Object.fromEntries(list.map(x => [x.id, x.at])) } });
  send(list);
  return list;
}

export function startAlarms() {
  setInterval(() => checkAlarms(), 15000);
}

// ---------- Pantalla ----------
const chip = (on, attr, label) => `<button class="chip ${on ? 'active' : ''}" aria-pressed="${on}" ${attr}>${label}</button>`;
const block = (title, hint, body) => `<section class="al-block"><h2>${title}</h2><p class="hint">${hint}</p>${body}</section>`;

function cyclesHtml() {
  const c = cfg();
  return block('Ciclos', 'Toca los que te interesan y te aviso cuando empiecen.', `
    <div class="al-cycles">${Object.entries(core.CYCLE_NAMES).map(([key, [name, states]]) => `
      <div><span>${name}</span><div class="chips">${Object.entries(states).map(([s, l]) => chip(c.cycles.includes(`${key}:${s}`), `data-al-cycle="${key}:${s}"`, l)).join('')}</div></div>`).join('')}</div>
    <label class="al-line"><span>¿Cuándo te aviso?</span> <select id="al-before">${[0, 5, 10, 15].map(n => `<option value="${n}" ${c.before === n ? 'selected' : ''}>${n ? `${n} min antes` : 'Al empezar'}</option>`).join('')}</select></label>
  `);
}

export function renderAlarms(into) {
  el = into || el;
  if (!el || el.hidden || !el.closest('.view.active')) return;
  el.innerHTML = `
    <p class="hint">Alpha Fang te avisa con un aviso de Windows mientras esté abierta, aunque esté minimizada.</p>
    ${cyclesHtml()}
  `;
}

/** h: {toast} */
export function bindAlarms(root, h) {
  el = root; hooks = h;
  root.addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (!b) return;
    if (d.alCycle) set({ cycles: toggleIn(cfg().cycles, d.alCycle) });
    else return;
    renderAlarms();
  });
  root.addEventListener('change', e => {
    const x = e.target, d = x.dataset;
    if (x.id === 'al-before') set({ before: +x.value });
  });
}
