// Avisos: eliges qué te importa y Alfa Fang te avisa con un aviso de Windows mientras está abierto.
// Solo usa datos públicos que la app ya consulta; no mira el juego.
import { store } from './store.js';
import { world, freshCycles, CYCLE_RULES, missionName } from './world.js';
import { notify } from './net.js';
import { neededParts, usefulChance } from './relics.js';
import { priceOf } from './market.js';
import { labelOf } from './trade.js';
import { pending } from './routine.js';
import { resetAt } from './routine-core.js';
import { t, locale } from './i18n.js';
import * as core from './alarms-core.js';
import { fissures, pickFissure, skewOf } from './skybar-core.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';
import { scene } from './art.js';
import { watch } from './riven-watch.js';
import { stateText } from './riven-watch-view.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let el = null, hooks = {}, catalog = { items: [], relics: [] };
export const indexAlarms = c => { catalog = c; };
const cfg = () => store.alarms();
const set = change => store.setAlarms(change);
const toggleIn = (list, x) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

// ---------- Revisar y avisar ----------
/** Tus reliquias: las que pueden dar piezas de tus metas (goal) y las demás (mine), de mejor a peor, en el orden de la franja. */
function sides() {
  const need = neededParts(), l = (catalog.relics || []).filter(r => store.relicCount(r.n) > 0)
    .map(r => ({ n: r.n, e: r.e, c: usefulChance(r, need, 0), q: store.relicCount(r.n) })).sort((a, b) => b.c - a.c || b.q - a.q || a.n.localeCompare(b.n));
  return { goal: l.filter(r => r.c > 0), mine: l.filter(r => !(r.c > 0)) };
}
const myRelics = () => sides().goal;
/** Lo que trae Baro y marcaste «Me falta» (el objeto o una de sus piezas). */
function baroWanted(d) {
  const inv = new Set((d?.voidTrader?.inventory || []).flatMap(x => [x.uniqueName?.replace('/StoreItems/', '/'), x.item]).filter(Boolean));
  return catalog.items.filter(i => store.status(i.u) === 'want' && (inv.has(i.u) || inv.has(i.en || i.n) || i.parts.some(p => inv.has(p.u)))).map(i => i.n);
}
/** La que recomienda la franja de arriba para una reliquia tuya, aunque su misión no sea rápida. */
function bestNow(now) {
  const at = now + skewOf(world.data, world.at), p = pickFissure(fissures(world.data, at), sides(), at);
  return p ? [{ id: 'f:' + p.f.id, at: p.f.from, title: `Abre tu ${p.r.n}`, body: `${missionName(p.f.mis)}${p.f.node ? ` en ${p.f.node}` : ''} · termina en ${core.span(p.f.end - at)}` }] : [];
}
/** Fisuras abiertas ahora para tus reliquias y las que pediste, sin repetir. */
export function fissuresNow(now = Date.now()) {
  return core.fresh([...bestNow(now), ...core.mineDue(world.data, myRelics(), now, missionName), ...core.fissuresDue(world.data, cfg(), now, missionName)]);
}
function due(now) {
  freshCycles();
  const c = cfg(), d = world.data;
  const resets = { day: resetAt('day', now), sortie: resetAt('sortie', now, Date.parse(d?.sortie?.expiry) || 0), week: resetAt('week', now) };
  return [
    ...core.cyclesDue(d, c, CYCLE_RULES, now),
    ...(c.mine ? core.mineDue(d, myRelics(), now, missionName) : []),
    ...core.fissuresDue(d, c, now, missionName),
    ...(c.baro ? core.baroDue(d, now, baroWanted(d)) : []),
    ...(c.rewards ? core.rewardsDue(d, now, neededParts()) : []),
    ...(c.routine ? core.routineDue(pending(), resets, now, c.hours) : []),
  ];
}
/** Da los avisos: uno por cosa, y si son muchos a la vez, uno solo que los junta. */
function send(list) {
  if (list.length <= 2) for (const x of list) notify(x.title, x.body);
  else notify(`${list.length} avisos`, list.slice(0, 4).map(x => t(x.title)).join(' · ') + (list.length > 4 ? ' · …' : ''));
  set({ log: [...list.map(x => ({ t: Date.now(), title: x.title, body: x.body })), ...cfg().log].slice(0, 40) });
}
export function checkAlarms(now = Date.now()) {
  if (core.isQuiet(cfg(), now)) return [];
  const list = core.fresh(due(now), cfg().sent);
  if (!list.length) return [];
  set({ sent: { ...core.prune(cfg().sent, now), ...Object.fromEntries(list.map(x => [x.id, x.at])) } });
  send(list);
  renderAlarms();
  return list;
}

// ---------- Precios ----------
let asking = false;
/** Consulta los precios con tope, de uno en uno y como mucho 15. */
export async function checkPrices() {
  if (asking) return;
  if (core.isQuiet(cfg(), Date.now())) return;
  asking = true;
  const list = [];
  for (const w of (store.data.watch || []).filter(w => cfg().prices[w.slug] > 0).slice(0, 15)) {
    try {
      const p = await priceOf(w.slug, true), target = cfg().prices[w.slug];
      const { fire, hit } = core.priceDue(p.sell, target, cfg().hits[w.slug]);
      if (hit !== cfg().hits[w.slug]) set({ hits: { ...cfg().hits, [w.slug]: hit } });
      const l = labelOf(w, true);
      if (fire) list.push({ title: `${[l.n, l.v].filter(Boolean).join(' · ')} bajó a ${p.sell} pl`, body: `Tu tope es ${target} pl` });
    } catch { /* sin conexión: se intenta en la siguiente vuelta */ }
  }
  asking = false;
  if (list.length) { send(list); renderAlarms(); }
}

/** El registro del juego trajo un intercambio terminado (ledger.js ya lo dejó por confirmar). */
export function tradeAlarm(x) {
  if (!cfg().trades || core.isQuiet(cfg(), Date.now())) return;
  send([{ title: x.k === 'sell' ? `Terminaste una venta de ${x.pl} pl` : `Terminaste una compra de ${x.pl} pl`, body: 'Confírmala en Market, en «Mis ventas».' }]);
  renderAlarms();
}

/** Pausa los avisos unas horas; con 0, los reanuda. */
export const pauseAlarms = h => { set({ pause: h ? Date.now() + h * 36e5 : 0 }); renderAlarms(); };
export const alarmsPaused = () => cfg().pause > Date.now();
export function startAlarms() {
  setInterval(() => checkAlarms(), 15000);
  setInterval(checkPrices, 10 * 60000);
  setTimeout(checkPrices, 20000);
}

// ---------- Pantalla ----------
const chip = (on, attr, label) => `<button class="chip ${on ? 'active' : ''}" aria-pressed="${on}" ${attr}>${label}</button>`;
const block = (ico, title, hint, body) => `<section class="al-block"><h2>${icon(ico)}${title}</h2><p class="hint">${hint}</p>${body}</section>`;
const sw = (key, label) => `<label class="field check"><input type="checkbox" data-al-sw="${key}" ${cfg()[key] ? 'checked' : ''}> ${label}</label>`;

function cyclesHtml() {
  const c = cfg();
  return block('world', 'Ciclos', 'Toca los que te interesan y te aviso cuando empiecen.', `
    <div class="al-cycles">${Object.entries(core.CYCLE_NAMES).map(([key, [name, states]]) => `
      <div><span>${name}</span><div class="chips">${Object.entries(states).map(([s, l]) => chip(c.cycles.includes(`${key}:${s}`), `data-al-cycle="${key}:${s}"`, scene(key, s) + l)).join('')}</div></div>`).join('')}</div>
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
  return block('relics', 'Fisuras', 'Te aviso cuando se abra una como las que pidas.', `
    <div class="al-line">${sel('tier', ['any', ...core.TIERS].map(t => [t, tierName(t)]), 'Era')}${sel('mission', MISSIONS.map(m => [m, misName(m)]), 'Misión')}${sel('kind', Object.entries(KINDS), 'Tipo')}
      <button class="btn small" data-al-addfis>Agregar</button></div>
    ${c.fis.length ? `<div class="al-rules">${c.fis.map((r, k) => `<span class="al-rule"><span>${tierName(r.tier)}</span> · <span>${misName(r.mission)}</span> · <span>${KINDS[r.kind]}</span> <button class="rt-x" data-al-delfis="${k}" aria-label="Quitar" title="Quitar">${icon('close')}</button></span>`).join('')}</div>` : ''}
    ${sw('mine', 'Avisarme de misiones rápidas para abrir mis reliquias que sirven a mis metas')}
  `);
}
function extrasHtml() {
  return block('reward', 'Premios y visitas', 'Cosas que duran poco y conviene no perderse.', `
    ${sw('baro', "Cuando llegue Baro Ki'Teer y cuando esté por irse")}
    ${sw('rewards', 'Invasiones y alertas con catalizador, reactor, Forma o una pieza que me falte')}
  `);
}
function pricesHtml() {
  const c = cfg(), watch = store.data.watch || [];
  return block('plat', 'Precios', 'Pon un tope a lo que sigues en Market. Reviso cada 10 minutos y te aviso si alguien en línea lo vende a ese precio o menos.', watch.length ? `
    <div class="al-prices">${watch.map(w => ({ ...w, l: labelOf(w, true) })).map(w => `<label><span><span data-no-tr>${esc(w.l.n)}</span>${w.l.v ? ` · <span>${esc(w.l.v)}</span>` : ''}</span><span class="al-pl"><input type="number" min="1" max="100000" inputmode="numeric" data-al-price="${esc(w.slug)}" value="${c.prices[w.slug] || ''}" placeholder="—" aria-label="Tope en platino"> pl</span></label>`).join('')}</div>`
    : '<p class="muted">Todavía no sigues ningún precio. En Market, toca ☆ en lo que quieras comprar.</p>');
}
/** El vigilante de Rivens: aquí se enciende o se apaga; lo demás se cambia en su pestaña. */
function rivensHtml() {
  const st = watch.status();
  return block('rivens', 'Rivens', 'Te aviso cuando salga en Warframe Market uno como los que buscas, o cuando baje de precio.', st.saved ? `
    <label class="field check"><input type="checkbox" id="al-rw" ${st.on ? 'checked' : ''}> Vigilar mis búsquedas de Rivens</label>
    <div class="al-line"><span>${stateText(st).title}</span> <button class="btn ghost small" id="al-rw-go" data-al-rivens>Ver mis búsquedas</button></div>`
    : '<div class="al-line"><span class="muted">Todavía no guardas ninguna búsqueda.</span> <button class="btn ghost small" id="al-rw-go" data-al-rivens>Crear una búsqueda</button></div>');
}
/** Solo este bloque: el vigilante cambia de estado seguido y no debe mover lo que estás tocando. */
export function watchAlarm() {
  const box = el?.querySelector('#al-rwb'), html = box && rivensHtml(); if (!box || box._h === html) return;
  const id = box.contains(document.activeElement) && document.activeElement.id;
  box._h = html; box.innerHTML = html;
  if (id) box.querySelector('#' + id)?.focus({ preventScroll: true });
}
function tradesHtml() {
  return block('trade', 'Intercambios', 'Cuando terminas uno en el juego, queda por confirmar en Market, en «Mis ventas». Necesita el lector de EE.log encendido y el juego en inglés.', sw('trades', 'Avisarme también con un aviso de Windows'));
}
function routineHtml() {
  const c = cfg();
  return block('routine', 'Rutina', 'Te recuerdo lo que no has palomeado antes de que se reinicie. Lo de la semana, un día antes.', `
    ${sw('routine', 'Recordarme lo que me falta')}
    <label class="al-line"><span>Lo del día</span> <select id="al-hours">${[1, 2, 3, 4].map(n => `<option value="${n}" ${c.hours === n ? 'selected' : ''}>${n === 1 ? '1 hora antes' : `${n} horas antes`}</option>`).join('')}</select></label>`);
}
const hhmm = t => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const hourOpt = v => Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${v === h ? 'selected' : ''}>${String(h).padStart(2, '0')}:00</option>`).join('');
function quietHtml() {
  const c = cfg(), q = c.quiet, paused = c.pause > Date.now();
  return block('pause', 'Silencio', 'Solo calla los avisos de esta página. Al terminar te digo lo que siga abierto: fisuras, Baro y premios.', `
    <div class="al-line">${paused ? `<span>En pausa hasta las ${hhmm(c.pause)}</span> <button class="btn small" data-al-pause="0">Reanudar</button>`
      : '<button class="btn ghost small" data-al-pause="1">Pausar 1 hora</button><button class="btn ghost small" data-al-pause="4">Pausar 4 horas</button>'}</div>
    <div class="al-line"><label class="field check"><input type="checkbox" id="al-quiet" ${q.on ? 'checked' : ''}> No avisarme desde</label>
      <select id="al-from" aria-label="Desde">${hourOpt(q.from)}</select> <span>hasta</span> <select id="al-to" aria-label="Hasta">${hourOpt(q.to)}</select></div>`);
}
/** ¿Elegiste algún aviso? */
export function anyAlarm() {
  const c = cfg();
  return !!(c.cycles.length || c.fis.length || c.mine || c.baro || c.rewards || c.routine || c.trades || (watch.status().on && watch.status().active) || Object.values(c.prices).some(p => p > 0));
}
/** El último aviso, si fue hace menos de 20 minutos. */
export const lastAlarm = () => cfg().log.find(x => Date.now() - x.t < 20 * 60000) || null;
const startHtml = () => (anyAlarm() ? '' : `<div class="nx-first"><div><b>¿No sabes cuáles?</b><small>Activo las fisuras para tus reliquias, Baro, los buenos premios y tu Rutina.</small></div><button class="btn" data-al-best>Activar lo recomendado</button></div>`);
function logHtml() {
  const log = cfg().log;
  return block('alarms', 'Últimos avisos', 'Por si no viste alguno.', log.length ? `<ul class="tl-diary">${log.slice(0, 15).map(x => `
    <li><time>${new Date(x.t).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time><div><b>${esc(x.title)}</b><br><span>${esc(x.body)}</span></div></li>`).join('')}</ul>
    <button class="link" data-al-clear>Vaciar</button>` : '<p class="muted">Todavía ninguno.</p>');
}

export function renderAlarms(into) {
  el = into || el;
  if (!el || el.hidden || !el.closest('.view.active')) return;
  if (el.contains(document.activeElement) && document.activeElement.matches('input[type=number]')) return;   /* estás escribiendo */
  keepFocus(el, () => { el.innerHTML = `
    <p class="hint">Alfa Fang te avisa con un aviso de Windows mientras esté abierta, aunque esté minimizada.</p>
    ${startHtml()}
    ${cyclesHtml()}
    ${fissuresHtml()}
    ${extrasHtml()}
    ${pricesHtml()}
    <div id="al-rwb"></div>
    ${tradesHtml()}
    ${routineHtml()}
    ${quietHtml()}
    ${logHtml()}
  `;
  watchAlarm(); });
}

/** h: {toast, section('rivens:watch')} */
export function bindAlarms(root, h) {
  el = root; hooks = h;
  root.addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (!b) return;
    if ('alRivens' in d) return hooks.section('rivens:watch');
    if (d.alCycle) set({ cycles: toggleIn(cfg().cycles, d.alCycle) });
    else if ('alAddfis' in d) {
      if (cfg().fis.some(r => r.tier === pick.tier && r.mission === pick.mission && r.kind === pick.kind)) return hooks.toast('Esa ya la tienes');
      set({ fis: [...cfg().fis, { ...pick }] }); hooks.toast('Agregada');
    } else if (d.alDelfis) set({ fis: cfg().fis.filter((_, k) => k !== +d.alDelfis) });
    else if (d.alPause) set({ pause: +d.alPause ? Date.now() + d.alPause * 36e5 : 0 });
    else if ('alBest' in d) { set({ mine: true, baro: true, rewards: true, routine: true }); hooks.toast('Listo, te aviso'); }
    else if ('alClear' in d) set({ log: [] });
    else return;
    renderAlarms();
  });
  root.addEventListener('change', e => {
    const x = e.target, d = x.dataset;
    if (x.id === 'al-before') set({ before: +x.value });
    if (d.alPick) pick[d.alPick] = x.value;
    if (d.alSw) set({ [d.alSw]: x.checked });
    if (x.id === 'al-rw') watch.setOn(x.checked);
    if (d.alPrice) {
      const v = Math.max(0, Math.floor(+x.value || 0)), prices = { ...cfg().prices }, hits = { ...cfg().hits };
      if (v) prices[d.alPrice] = v; else delete prices[d.alPrice];
      delete hits[d.alPrice];   // tope nuevo: se vuelve a avisar
      set({ prices, hits });
      hooks.toast(v ? `Te aviso si baja a ${v} pl` : 'Sin aviso de precio');
    }
    if (x.id === 'al-hours') set({ hours: +x.value });
    if (['al-quiet', 'al-from', 'al-to'].includes(x.id)) set({ quiet: { on: root.querySelector('#al-quiet').checked, from: +root.querySelector('#al-from').value, to: +root.querySelector('#al-to').value } });
  });
}
