// Avisos: eliges qué te importa y Alpha Fang te avisa con un aviso de Windows mientras está abierto.
// Solo usa datos públicos que la app ya consulta; no mira el juego.
import { store } from './store.js';
import { world, freshCycles, CYCLE_RULES, missionName } from './world.js';
import { notify } from './net.js';
import { neededParts, usefulChance } from './relics.js';
import { t } from './i18n.js';
import * as core from './alarms-core.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let el = null, hooks = {}, catalog = { items: [], relics: [] };
export const indexAlarms = c => { catalog = c; };
const cfg = () => store.alarms();
const set = change => store.setAlarms(change);
const toggleIn = (list, x) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

// ---------- Revisar y avisar ----------
/** Tus reliquias que pueden dar piezas de tus metas, de mejor a peor. */
function myRelics() {
  const need = neededParts();
  return (catalog.relics || []).filter(r => store.relicCount(r.n) > 0)
    .map(r => ({ n: r.n, e: r.e, c: usefulChance(r, need, 0) })).filter(r => r.c > 0).sort((a, b) => b.c - a.c);
}
/** Lo que trae Baro y marcaste «Me falta» (el objeto o una de sus piezas). */
function baroWanted(d) {
  const inv = new Set((d?.voidTrader?.inventory || []).flatMap(x => [x.uniqueName?.replace('/StoreItems/', '/'), x.item]).filter(Boolean));
  return catalog.items.filter(i => store.status(i.u) === 'want' && (inv.has(i.u) || inv.has(i.en || i.n) || i.parts.some(p => inv.has(p.u)))).map(i => i.n);
}
function due(now) {
  freshCycles();
  const c = cfg(), d = world.data;
  return [
    ...core.cyclesDue(d, c, CYCLE_RULES, now),
    ...(c.mine ? core.mineDue(d, myRelics(), now, missionName) : []),
    ...core.fissuresDue(d, c, now, missionName),
    ...(c.baro ? core.baroDue(d, now, baroWanted(d)) : []),
    ...(c.rewards ? core.rewardsDue(d, now, neededParts()) : []),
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
const sw = (key, label) => `<label class="field check"><input type="checkbox" data-al-sw="${key}" ${cfg()[key] ? 'checked' : ''}> ${label}</label>`;

function cyclesHtml() {
  const c = cfg();
  return block('Ciclos', 'Toca los que te interesan y te aviso cuando empiecen.', `
    <div class="al-cycles">${Object.entries(core.CYCLE_NAMES).map(([key, [name, states]]) => `
      <div><span>${name}</span><div class="chips">${Object.entries(states).map(([s, l]) => chip(c.cycles.includes(`${key}:${s}`), `data-al-cycle="${key}:${s}"`, l)).join('')}</div></div>`).join('')}</div>
    <label class="al-line"><span>¿Cuándo te aviso?</span> <select id="al-before">${[0, 5, 10, 15].map(n => `<option value="${n}" ${c.before === n ? 'selected' : ''}>${n ? `${n} min antes` : 'Al empezar'}</option>`).join('')}</select></label>
  `);
}
const MISSIONS = ['any', 'Capture', 'Extermination', 'Rescue', 'Survival', 'Defense', 'Mobile Defense', 'Disruption', 'Excavation', 'Interception', 'Sabotage', 'Spy', 'Alchemy', 'Assault', 'Void Cascade', 'Skirmish', 'Volatile'];
const KINDS = { normal: 'Normal', hard: 'Camino de Acero', storm: 'Tormenta del Vacío' };
const pick = { tier: 'Lith', mission: 'any', kind: 'normal' };
const tierName = t => (t === 'any' ? 'Cualquier era' : t), misName = m => (m === 'any' ? 'Cualquier misión' : missionName(m));
const sel = (key, list, label) => `<select data-al-pick="${key}" aria-label="${label}">${list.map(([v, l]) => `<option value="${v}" ${pick[key] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
function fissuresHtml() {
  const c = cfg();
  return block('Fisuras', 'Te aviso cuando se abra una como las que pidas.', `
    <div class="al-line">${sel('tier', ['any', ...core.TIERS].map(t => [t, tierName(t)]), 'Era')}${sel('mission', MISSIONS.map(m => [m, misName(m)]), 'Misión')}${sel('kind', Object.entries(KINDS), 'Tipo')}
      <button class="btn small" data-al-addfis>Agregar</button></div>
    ${c.fis.length ? `<div class="al-rules">${c.fis.map((r, k) => `<span class="al-rule"><span>${tierName(r.tier)}</span> · <span>${misName(r.mission)}</span> · <span>${KINDS[r.kind]}</span> <button class="rt-x" data-al-delfis="${k}" aria-label="Quitar" title="Quitar">✕</button></span>`).join('')}</div>` : ''}
    ${sw('mine', 'Avisarme de misiones rápidas para abrir mis reliquias que sirven a mis metas')}
  `);
}
function extrasHtml() {
  return block('Premios y visitas', 'Cosas que duran poco y conviene no perderse.', `
    ${sw('baro', "Cuando llegue Baro Ki'Teer y cuando esté por irse")}
    ${sw('rewards', 'Invasiones y alertas con catalizador, reactor, Forma o una pieza que me falte')}
  `);
}

export function renderAlarms(into) {
  el = into || el;
  if (!el || el.hidden || !el.closest('.view.active')) return;
  el.innerHTML = `
    <p class="hint">Alpha Fang te avisa con un aviso de Windows mientras esté abierta, aunque esté minimizada.</p>
    ${cyclesHtml()}
    ${fissuresHtml()}
    ${extrasHtml()}
  `;
}

/** h: {toast} */
export function bindAlarms(root, h) {
  el = root; hooks = h;
  root.addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (!b) return;
    if (d.alCycle) set({ cycles: toggleIn(cfg().cycles, d.alCycle) });
    else if ('alAddfis' in d) {
      if (cfg().fis.some(r => r.tier === pick.tier && r.mission === pick.mission && r.kind === pick.kind)) return hooks.toast('Esa ya la tienes');
      set({ fis: [...cfg().fis, { ...pick }] }); hooks.toast('Agregada');
    } else if (d.alDelfis) set({ fis: cfg().fis.filter((_, k) => k !== +d.alDelfis) });
    else return;
    renderAlarms();
  });
  root.addEventListener('change', e => {
    const x = e.target, d = x.dataset;
    if (x.id === 'al-before') set({ before: +x.value });
    if (d.alPick) pick[d.alPick] = x.value;
    if (d.alSw) set({ [d.alSw]: x.checked });
  });
}
