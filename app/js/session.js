// Tu sesión: dices cuánto tiempo tienes y te arma qué hacer, con lo que tienes pendiente y lo que está abierto ahora.
import { store } from './store.js';
import { ends, missionName, nodeName } from './world.js';
import { neededParts, usefulChance } from './relics.js';
import { shoppingList, whereText } from './shopping.js';
import { pending, detail, dailyActs, setTask, taskDone, taskIcon } from './routine.js';
import { resetAt } from './routine-core.js';
import { topNext, howFor } from './next.js';
import { fissureFor, relicFor } from './home.js';
import { makePlan, minutesOf, total, span } from './plan-core.js';
import { replacement } from './plan-core.js';
import { keyOf } from './plan-core.js';
import { notify } from './net.js';
import { between } from './progress-core.js';
import { masteryPoints } from './mastery.js';
import { locale } from './i18n.js';
import { icon } from './icons.js';
import { pic, tileIco, headRing } from './look-a.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TIMES = [15, 30, 60, 120];
const HOUR = 36e5;
let catalog = null, hooks = {};
export const indexSession = c => { catalog = c; };

/** La sesión de ahora. Un plan que no empezaste se borra a las 12 horas: lo de ayer ya no sirve. */
export function current() {
  const s = store.data.session;
  if (!s || !Array.isArray(s.items)) return null;
  if (s.start) return s;
  return Date.now() - s.t < 12 * HOUR ? s : null;
}
const save = change => { store.data.session = change && { ...store.data.session, ...change }; store.save(); };

// ---------- Qué puede entrar en el plan ----------
// w: qué tanto conviene hacerlo ahora. Lo que se acaba pronto va primero.
function candidates() {
  const now = Date.now(), out = [], mine = store.setting('mins') || {};
  const add = (id, w, x) => out.push({ id, k: id.split(':')[0], w, m: minutesOf(id, mine), ...x });

  const ready = catalog.items.filter(i => store.status(i.u) === 'building' && store.get(i.u).end <= now);
  if (ready.length) add('ready', 100, { jump: 'foundry', img: ready[0].img, t: ready.length === 1 ? `Reclama ${ready[0].n} en la fundición` : `Reclama ${ready.length} cosas en la fundición`, s: ready.slice(0, 3).map(i => i.n).join(' · '), raw: true });

  const need = neededParts();
  if (need.size) {
    const rels = (catalog.relics || []).filter(r => store.relicCount(r.n) > 0).map(r => ({ r, c: usefulChance(r, need, 0) })).filter(x => x.c > 0);
    for (const { r, c } of rels) {
      const f = fissureFor(r.e);
      if (!f) continue;
      add('relic:' + r.n, 80 + c / 10, { jump: 'relics', img: r.img, t: `Abre tu ${r.n}`, s: `Fisura ${r.e}: ${missionName(f.missionType)} en ${nodeName(f.node)}`, end: f.expiry, goal: relicFor(r, need)?.n });
    }
    shoppingList(catalog).rows.mission.slice(0, 6).forEach((m, k) => add('farm:' + m.p.u, 56 - k / 10, { jump: 'goals', img: m.i.img, t: `Busca ${m.p.fn}`, s: whereText(m.src), raw: true }));
  }

  const soon = resetAt('week', now) - now < 48 * HOUR, todo = pending();
  for (const x of todo.day) add(x.id, x.own ? 70 : x.id === 'sortie' ? 62 : ['standing', 'focus'].includes(x.id) ? 50 : 60, { rt: true, jump: 'routine', t: x.n, s: x.own ? 'Tarea tuya' : detail(x), own: !!x.own });
  for (const x of dailyActs()) add(x.id, 58, { rt: true, jump: 'routine', t: x.n, s: x.desc, own: true, raw: true, act: true });
  for (const x of todo.week) add(x.id, (soon ? 68 : 45) + (x.own ? 5 : 0), { rt: true, jump: 'routine', t: x.n, s: x.own ? 'Tarea tuya' : detail(x), own: !!x.own, week: true });

  const top = topNext();
  if (top) add('next:' + top.u, 30, { jump: 'next', img: top.img, t: `Sigue con ${top.n}`, u: top.u });
  return out;
}

/** Hecho si lo palomeaste aquí o en la Rutina. */
export const isOk = x => current().ok.includes(x.id) || (!!x.rt && taskDone(x.id));

export function newPlan(min) {
  store.data.session = { t: Date.now(), min, items: makePlan(candidates(), min), skip: [], ok: [] };
  store.save();
}
export function toggleItem(id, on) {
  const s = current(), x = s?.items.find(y => y.id === id);
  if (!x) return;
  store.undo.note('session');
  save({ ok: on ? [...new Set([...s.ok, id])] : s.ok.filter(y => y !== id) });
  if (x.rt) setTask(id, on);
}
function swapItem(id) {
  const s = current(), skip = [...s.skip, id], other = replacement(candidates(), s.items, id, s.min, skip);
  if (!other) return false;
  save({ skip, items: s.items.map(x => (x.id === id ? other : x)) });
  return true;
}

// ---------- Reloj ----------
export const endsAt = s => s.start + s.min * 6e4;
export function finish(at = Date.now()) {
  const s = current();
  if (!s?.start) return;
  store.data.sessions = [...(store.data.sessions || []), { s: s.start, e: at, ok: s.items.filter(isOk).length, of: s.items.length }].slice(-300);
  save(null);
}
/** Avisa cuando quedan 5 minutos y cuando se acaba. Si la dejaste olvidada 2 horas, se cierra en su hora. */
function watch() {
  const s = current();
  if (!s?.start) return;
  const left = endsAt(s) - Date.now();
  if (left < -2 * HOUR) { finish(endsAt(s)); return hooks.refresh(); }
  const step = left <= 0 ? 2 : left <= 5 * 6e4 ? 1 : 0;
  if (step <= (s.warned || 0)) return;
  save({ warned: step });
  const undone = s.items.filter(x => !isOk(x)).length;
  if (step === 2) notify('Se acabó tu tiempo', 'Termina la sesión o date 15 minutos más.');
  else if (s.min > 5) notify('Te quedan 5 minutos', !undone ? 'Ya hiciste todo tu plan.' : undone === 1 ? 'Falta 1 cosa de tu plan.' : `Faltan ${undone} cosas de tu plan.`);
  hooks.refresh();
}

// ---------- Pantalla ----------
/** «¿Cuánto tiempo tienes?», también en Inicio. */
export function askHtml(title = '¿Cuánto tiempo tienes?') {
  const s = current();
  return `<div class="ss-ask">${tileIco('session')}<b>${title}</b><div class="chips">${TIMES.map(n => `<button class="chip ${s?.min === n ? 'active' : ''}" data-plan="${n}">${span(n)}</button>`).join('')}</div>
    <form data-ss-own><input type="number" min="5" max="600" step="5" placeholder="Otro" aria-label="Otro tiempo, en minutos" value="${s && !TIMES.includes(s.min) ? s.min : ''}"><span>min</span><button class="btn small ghost">Armar</button></form>
    </div>`;
}

/** El dibujo de cada cosa del plan: su imagen o, en la Rutina, el icono de la tarea. Un plan de una versión anterior no trae imagen. */
const JUMP = { foundry: 'foundry', relics: 'relics', goals: 'goals', next: 'next' };
const look = x => (x.rt ? tileIco(taskIcon(x.id)) : pic(x.img, JUMP[x.jump] || 'session'));
function itemHtml(x) {
  const ok = isOk(x), gone = x.end && Date.parse(x.end) <= Date.now() && !ok, id = esc(x.id);
  const sub = [x.act ? '<span>Onda Nocturna</span>' : '', x.week ? '<span>Semanal</span>' : '', x.u ? howFor(x.u) : x.s ? `<span ${x.raw ? 'data-no-tr' : ''}>${esc(x.s)}</span>` : '',
    gone ? '<span class="ss-gone">Esa fisura ya cerró</span>' : x.end && !ok ? `<span>termina en</span> ${ends(x.end)}` : '',
    x.goal ? `<span>puede salir</span> <span data-no-tr>${esc(x.goal)}</span>` : ''].filter(Boolean).join(' · ');
  return `<div class="rt-row ss-row ${ok ? 'done' : ''}">
    <label><input type="checkbox" data-ss-ok="${id}" ${ok ? 'checked' : ''}>
    ${look(x)}<span><b ${x.own ? 'data-no-tr' : ''}>${esc(x.t)}</b><small>${sub}</small></span></label>
    <span class="rt-step ss-m"><button class="btn small ghost" data-ss-less="${id}" aria-label="Menos minutos" ${x.m <= 5 ? 'disabled' : ''}>${icon('minus')}</button><span>${x.m} min</span><button class="btn small ghost" data-ss-more="${id}" aria-label="Más minutos" ${x.m >= 240 ? 'disabled' : ''}>${icon('plus')}</button></span>
    <button class="btn small ghost" data-ss-swap="${id}" ${ok ? 'disabled' : ''}>Cambiar</button>
    <button class="btn small ghost" data-jump="${x.jump}">Ver</button></div>`;
}
/** El plan a lo largo del tiempo: cada tramo mide lo que dura. */
const lineHtml = (s, used) => (s.items.length ? `<div class="ss-line" aria-hidden="true">${s.items.map(x => `<i class="${isOk(x) ? 'ok' : ''}" style="flex-grow:${x.m}">${icon(isOk(x) ? 'check' : x.rt ? taskIcon(x.id) : JUMP[x.jump] || 'session')}</i>`).join('')}${s.min > used ? `<i class="free" style="flex-grow:${s.min - used}"></i>` : ''}</div>` : '');
function clockHtml(s) {
  if (!s.start) return `<button class="btn" data-ss="start">${icon('play')}Empezar</button>`;
  const over = Date.now() >= endsAt(s);
  return `<div class="ss-clock"><small>${over ? 'Se acabó tu tiempo' : 'Te quedan'}</small>${over ? '' : `<b class="timer" data-end="${endsAt(s)}"></b>`}</div>
    <button class="btn ghost" data-ss="more">+15 min</button><button class="btn" data-ss="end">Terminar la sesión</button>`;
}

// ---------- Lo que lograste ----------
const num = n => n.toLocaleString(locale());
const when = d => new Date(d).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const tile = (ico, name, value, sub, rawSub) => `<div class="h-tile ss-tile">${icon(ico)}<small>${name}</small><b>${value}</b><span ${rawSub ? 'data-no-tr' : ''}>${sub}</span></div>`;
function lastHtml() {
  const l = store.data.sessions || [], x = l.at(-1);
  if (!x) return '';
  const g = between(store.data.gains || [], x.s, x.e + 1, new Map(catalog.items.map(i => [i.u, i])), masteryPoints);
  const names = [...g.items.map(i => i.n), ...g.parts.map(p => p.fn || p.n)];
  return `<h2>Tu última sesión</h2><div class="h-tiles">
      ${tile('session', 'Tiempo', span((x.e - x.s) / 6e4), esc(when(x.s)), true)}
      ${tile('check', 'Plan', `${x.ok} / ${x.of}`, x.of && x.ok === x.of ? 'Lo hiciste completo' : 'cosas hechas')}
      ${tile('reward', 'Conseguiste', names.length, 'objetos y piezas')}
      ${tile('up', 'Maestría', g.pts ? '+' + num(g.pts) : '0', 'puntos, ya a rango máximo')}</div>
    ${names.length ? `<p class="hint"><span>Marcaste:</span> <span data-no-tr>${esc(names.slice(0, 12).join(', '))}${names.length > 12 ? '…' : ''}</span></p>` : ''}
    ${l.length > 1 ? `<details class="nx-hidden"><summary>${`Sesiones anteriores · ${l.length - 1}`}</summary><table class="pg-table"><thead><tr><th>Cuándo</th><th>Tiempo</th><th>Plan</th></tr></thead><tbody>${l.slice(0, -1).slice(-20).reverse().map(y => `<tr><td data-no-tr>${esc(when(y.s))}</td><td>${span((y.e - y.s) / 6e4)}</td><td>${`${y.ok} de ${y.of}`}</td></tr>`).join('')}</tbody></table></details>` : ''}`;
}

const KEEP = { ssOk: 'data-ss-ok', ssLess: 'data-ss-less', ssMore: 'data-ss-more', ssSwap: 'data-ss-swap' };
export function renderSession(el) {
  if (!catalog) return;
  const focus = el.contains(document.activeElement) ? document.activeElement : null;
  if (focus?.closest('[data-ss-own]')) return;   // estás escribiendo el tiempo
  const keep = Object.keys(KEEP).find(k => focus?.dataset[k]), id = keep && focus.dataset[keep];
  const s = current();
  if (!s) {
    el.innerHTML = `${askHtml()}<div class="empty">Elige un tiempo y te armo qué hacer: lo que ya está listo, las fisuras que te sirven, tu Rutina y tus metas.</div>
      ${lastHtml()}
    `;
    return;
  }
  const used = total(s.items), left = s.min - used;
  const n = s.items.filter(isOk).length;
  el.innerHTML = `
    ${s.start ? '' : askHtml('Armar otro plan:')}
    ${headRing({ n, of: s.items.length, title: `Tu plan de ${span(s.min)}`, side: `<div class="ss-btns">${clockHtml(s)}</div>` })}
    ${lineHtml(s, used)}
    ${s.items.length ? `<div class="rt-list ss-list">${s.items.map(itemHtml).join('')}</div>` : '<div class="empty">No encontré nada que quepa en ese tiempo. Prueba con más minutos.</div>'}
    <p class="hint">${left >= 5 && s.items.length ? `<span>${`El plan usa unos ${span(used)}; te sobran ${span(left)}.`}</span> ` : left < 0 ? `<span>${`El plan ya usa ${span(used)}: más de lo que tienes.`}</span> ` : ''}<span>Los minutos son aproximados.</span>
      <span>Ajústalos con − y + y los recuerdo para la próxima.</span>
    </p>`;
  el.querySelectorAll('.ss-clock .timer').forEach(x => hooks.paint(x));
  if (keep) (el.querySelector(`[${KEEP[keep]}="${CSS.escape(id)}"]:not(:disabled)`) || el.querySelector(`[data-ss-ok="${CSS.escape(id)}"]`))?.focus({ preventScroll: true });
}

/** h: {toast, refresh, show(): abre la pestaña, paint(el): pinta un cronómetro} */
export function bindSession(el, home, h) {
  hooks = h;
  for (const root of [home, el]) {
    root.addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (b) { newPlan(Number(b.dataset.plan)); h.show(); } });
    root.addEventListener('submit', e => {
      if (!e.target.matches('[data-ss-own]')) return;
      e.preventDefault();
      const i = e.target.querySelector('input'), n = Math.round(Number(i.value));
      if (!(n >= 5 && n <= 600)) return h.toast('Escribe entre 5 y 600 minutos');
      document.activeElement?.blur();
      newPlan(n); h.show();
    });
  }
  el.addEventListener('change', e => { if (e.target.dataset.ssOk) { toggleItem(e.target.dataset.ssOk, e.target.checked); h.refresh(); } });
  el.addEventListener('click', e => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if (d.ssSwap) { if (swapItem(d.ssSwap)) h.refresh(); else h.toast('No hay otra cosa que quepa en ese tiempo'); }
    if (d.ss === 'start') { save({ start: Date.now(), warned: 0 }); h.toast('Sesión en marcha'); h.refresh(); }
    if (d.ss === 'more') { const s = current(), late = Math.max(0, Date.now() - endsAt(s)); save({ min: s.min + 15 + Math.ceil(late / 6e4), warned: 0 }); h.refresh(); }
    if (d.ss === 'end') { finish(); h.toast('Sesión terminada'); h.refresh(); }
    const id = d.ssLess || d.ssMore;
    if (id) {
      const s = current(), x = s.items.find(y => y.id === id);
      const m = Math.max(5, Math.min(240, d.ssMore ? Math.floor(x.m / 5) * 5 + 5 : Math.ceil(x.m / 5) * 5 - 5));
      store.setSetting('mins', { ...store.setting('mins'), [keyOf(id)]: m });
      save({ items: s.items.map(y => (keyOf(y.id) === keyOf(id) ? { ...y, m } : y)) });
      h.refresh();
    }
  });
  setInterval(watch, 5000); watch();
}
