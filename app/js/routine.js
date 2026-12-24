// Rutina: lo que conviene hacer hoy y esta semana, para palomear. Cada palomita se borra sola cuando el juego se reinicia.
import { store } from './store.js';
import { world, ends, missionName } from './world.js';
import { resetAt, nightwaveActs } from './routine-core.js';
import { lang, locale } from './i18n.js';
import { icon } from './icons.js';
import { badge } from './look.js';
import { tileIco, headRing } from './look-a.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const alive = o => !!o && Date.parse(o.expiry) > Date.now();
const kinds = l => l.map(missionName).join(', ');

// p: cuándo se reinicia · live: detalle de ahora, sacado del mundo en vivo (si no llega, queda la explicación fija)
const TASKS = [
  { id: 'sortie', p: 'sortie', n: 'Incursión (sortie)', s: 'Tres misiones seguidas con modificadores.',
    live: d => alive(d.sortie) && `${d.sortie.boss} · ${kinds(d.sortie.variants.map(v => v.missionType))}` },
  { id: 'standing', p: 'day', n: 'Reputación de sindicatos', s: 'Gana el límite diario con tus facciones.' },
  { id: 'focus', p: 'day', n: 'Enfoque', s: 'Llega al límite diario de Enfoque.' },
  { id: 'simaris', p: 'day', n: 'Síntesis de Simaris', s: 'Caza el objetivo que te pida en un repetidor.' },
  { id: 'incursions', p: 'day', n: 'Incursiones del Camino de Acero', s: 'Dan Esencia de Acero.' },
  { id: 'archon', p: 'week', n: 'Caza de Arconte', s: 'Tres misiones seguidas; da un fragmento de arconte.',
    live: d => alive(d.archonHunt) && `${d.archonHunt.boss.replace('Archon', 'Arconte')} · ${kinds(d.archonHunt.missions.map(m => m.type))}` },
  { id: 'pulses', p: 'week', max: 5, n: 'Pulsos de búsqueda', s: 'Netraceldas (1 pulso), Arquimedea Profunda o Temporal (2).' },
  { id: 'circuit', p: 'week', n: 'El Circuito', s: 'Warframe de la semana, en Duviri.' },
  { id: 'circuit-sp', p: 'week', n: 'El Circuito del Camino de Acero', s: 'Adaptadores Incarnon de la semana.' },
  { id: 'kahl', p: 'week', n: 'Misión de Kahl', s: 'En el Campamento del Viajero.' },
  { id: 'maroo', p: 'week', n: 'Tesoro Ayatan de Maroo', s: 'En el Bazar de Maroo, en Marte.' },
  { id: 'teshin', p: 'week', n: 'Oferta de Teshin', s: 'Se paga con Esencia de Acero.',
    live: d => alive(d.steelPath) && d.steelPath.currentReward && `${d.steelPath.currentReward.name} · ${d.steelPath.currentReward.cost} de Esencia de Acero` },
  { id: 'helminth', p: 'week', n: 'Vigorizaciones del Helminto', s: 'Mejoras de la semana para tres warframes.' },
  { id: 'bird3', p: 'week', n: 'Fragmento de Arconte de Bird 3', s: 'Se compra con reputación de los Cavia.' },
  { id: 'calendar', p: 'week', n: 'Calendario de 1999', s: 'Tareas y premios de la temporada, en Höllvania.' },
  { id: 'descendia', p: 'week', n: 'Descendia', s: 'Los premios se renuevan cada semana.' },
  { id: 'clan', p: 'week', off: true, n: 'Iniciativa semanal del clan', s: 'Suma puntos con tu clan.',
    live: d => alive(d.clanWeeklyInitiative) && d.clanWeeklyInitiative.bonusRegion && `Región con bono: ${d.clanWeeklyInitiative.bonusRegion}` },
  { id: 'yonta', p: 'week', off: true, n: 'Kuva de Yonta', s: '35,000 de kuva por 5 plumas del Vacío, en el Zariman.' },
  { id: 'palladino', p: 'week', off: true, n: 'Ofertas de Palladino', s: 'Se pagan con Fragmentos de Agrietado, en Estela de Hierro.' },
  { id: 'acrithis', p: 'week', off: true, n: 'Ofertas de Acrithis', s: 'Catalizador, reactor o Forma, en Duviri.' },
  { id: 'nightcap', p: 'week', off: true, n: 'Kuva de Nightcap', s: 'Hasta 3 compras por semana, en Fortuna.' },
];

// El icono de cada tarea; las tuyas llevan una nota y los actos de Onda Nocturna, una estrella.
const ICO = { sortie: 'goals', standing: 'trade', focus: 'pol-unairu', simaris: 'scan', incursions: 'dmg-slash', archon: 'reward', pulses: 'search', circuit: 'refresh', 'circuit-sp': 'forma', kahl: 'home', maroo: 'endo',
  teshin: 'credits', helminth: 'dmg-viral', bird3: 'arcanes', calendar: 'note', descendia: 'down', clan: 'account', yonta: 'dmg-void', palladino: 'rivens', acrithis: 'market', nightcap: 'dmg-toxin' };
export const taskIcon = id => (id.startsWith('nw:') ? 'star' : Object.hasOwn(ICO, id) ? ICO[id] : 'edit');

const now = () => Date.now();
const until = t => t.until || resetAt(t.p, now(), Date.parse(world.data?.sortie?.expiry) || 0);
const count = t => { const d = store.routine().done[t.id]; return d && d.until > now() ? d.n : 0; };
const isDone = t => count(t) >= (t.max || 1);

// Lo que quitaste no cuenta ni se ve; las tareas extra están quitadas hasta que tú las agregues.
const off = t => (t.off ? !store.routine().shown.includes(t.id) : store.routine().hidden.includes(t.id));
const mine = () => store.routine().mine.map(m => ({ ...m, own: true }));

const list = week => [...TASKS.filter(t => !off(t)), ...mine()].filter(t => (t.p === 'week') === week);

let actsEs = null, asking = false;
function acts() {
  if (lang === 'es' && !actsEs && !asking) {
    asking = true;
    fetch('data/acts-es.json').then(r => r.json()).then(j => { actsEs = j; hooks.repaint?.(); }).catch(() => {});
  }
  return nightwaveActs(world.data?.nightwave, now(), lang === 'es' ? actsEs : null);
}

/** Lo que falta por hacer: {day: [...], week: [...]}. */
export const pending = () => ({ day: list(false).filter(t => !isDone(t)), week: list(true).filter(t => !isDone(t)) });

function row(t, sub, rawName) {
  const done = isDone(t);
  return `<div class="rt-row ${done ? 'done' : ''}"><label><input type="checkbox" data-rt="${esc(t.id)}" ${done ? 'checked' : ''}>
    ${tileIco(done ? 'check' : taskIcon(t.id))}<span><b ${rawName ? 'data-no-tr' : ''}>${esc(t.n)}</b><small>${sub}</small></span></label>
    ${t.max ? `<span class="rt-step"><button class="btn small ghost" data-rt-less="${esc(t.id)}" aria-label="Quitar uno" ${count(t) ? '' : 'disabled'}>${icon('minus')}</button><span>${count(t)} de ${t.max}</span><button class="btn small ghost" data-rt-more="${esc(t.id)}" aria-label="Sumar uno" ${done ? 'disabled' : ''}>${icon('plus')}</button></span>` : ''}
    ${t.until ? '' : `<button class="rt-x" data-rt-off="${esc(t.id)}" title="${t.own ? 'Borrar' : 'No la hago'}" aria-label="${t.own ? 'Borrar' : 'No la hago'}">${icon(t.own ? 'trash' : 'close')}</button>`}
    </div>`;
}
function taskRow(t) {
  let sub = `<span>${esc(t.s || '')}</span>`;
  try { const l = world.data && t.live?.(world.data); if (l) sub = `<span>${esc(l)}</span>`; } catch { /* datos raros: queda la explicación fija */ }
  if (t.own) sub = '<span>Tarea tuya</span>';
  if (t.p === 'sortie') sub += ` <span>· cambia en</span> ${ends(new Date(until(t)).toISOString())}`;
  return row(t, sub, t.own);
}
function group(title, tasks, p) {
  const end = new Date(resetAt(p, now())).toISOString();
  const n = tasks.filter(isDone).length;
  return `${headRing({ n, of: tasks.length, title, sub: `<span>Se reinicia en</span> ${ends(end)}`, side: allDone(n, tasks.length) })}
    <div class="rt-list">${tasks.map(taskRow).join('') || '<p class="hint">No tienes tareas aquí.</p>'}</div>`;
}

const allDone = (n, of) => (of && n === of ? badge('Todo hecho', { ico: 'check', tone: 'gold' }) : '');
const KIND = ['Diario', 'Semanal', 'Semanal de élite'];
function nightwaveHtml() {
  const l = acts();
  if (!l.length) return '';
  const got = l.filter(isDone).length;
  return `${headRing({ n: got, of: l.length, title: 'Onda Nocturna', sub: '<span>Actos de ahora</span>', side: allDone(got, l.length) })}
    <div class="rt-list">${l.map(a => row(a, `${a.desc ? `<span data-no-tr>${esc(a.desc)}</span> · ` : ''}<span>${KIND[a.kind]}</span> · ${a.rep.toLocaleString(locale())} <span>de reputación</span> · <span>termina en</span> ${ends(new Date(a.until).toISOString())}`, true)).join('')}</div>`;
}

export function renderRoutine(el) {
  const keep = el.contains(document.activeElement) ? ['rt', 'rtMore', 'rtLess'].map(k => [k, document.activeElement.dataset[k]]).find(x => x[1]) : null;
  const draft = el.querySelector('#rt-new')?.value || '', per = el.querySelector('#rt-per')?.value || 'day', typing = document.activeElement?.id === 'rt-new';
  const gone = TASKS.filter(off);
  el.innerHTML = group('Hoy', list(false), 'day') + group('Esta semana', list(true), 'week') + nightwaveHtml()
    + `<h2>Agrega una tarea tuya</h2><form class="rt-add" id="rt-add"><input id="rt-new" maxlength="80" placeholder="Ej. Subir la Soma a rango 30" aria-label="Nombre de la tarea" value="${esc(draft)}">
      <select id="rt-per" aria-label="Cada cuánto"><option value="day">Cada día</option><option value="week" ${per === 'week' ? 'selected' : ''}>Cada semana</option></select><button class="btn">${icon('plus')}Agregar</button></form>`
    + (gone.length ? `<h2>Más tareas · ${gone.length}</h2><p class="hint">Las que quitaste y otras opcionales. Toca una para agregarla.</p><div class="chips">${gone.map(t => `<button class="chip" data-rt-on="${esc(t.id)}" title="${esc(t.s)}">${icon(taskIcon(t.id))} <span>${esc(t.n)}</span></button>`).join('')}</div>` : '')
    + '<p class="hint small">El juego se reinicia a la medianoche UTC y los lunes; aquí ves cuánto falta en tu hora. Alfa Fang no ve lo que haces en el juego: lo palomeas tú.</p>';
  if (keep) { const a = { rt: 'data-rt', rtMore: 'data-rt-more', rtLess: 'data-rt-less' }[keep[0]]; (el.querySelector(`[${a}="${CSS.escape(keep[1])}"]:not(:disabled)`) || el.querySelector(`[data-rt="${CSS.escape(keep[1])}"]`))?.focus({ preventScroll: true }); }
  if (typing) { const i = el.querySelector('#rt-new'); i.focus({ preventScroll: true }); i.setSelectionRange(draft.length, draft.length); }
}

let hooks = {};
const find = id => TASKS.find(t => t.id === id) || mine().find(t => t.id === id) || acts().find(t => t.id === id);
const mark = (t, n) => store.setRoutineDone(t.id, n, until(t));

/** Marca una tarea como hecha (desde la ventanita). */
export const markDone = id => { const t = find(id); if (t) mark(t, t.max || 1); };
// Para el plan de la sesión.
export const detail = t => { try { return (world.data && t.live?.(world.data)) || t.s || ''; } catch { return t.s || ''; } };
export const dailyActs = () => acts().filter(t => t.kind === 0 && !isDone(t));
export const taskDone = id => { const t = find(id); return !!t && isDone(t); };
/** Marca o desmarca; en las que se hacen varias veces suma o resta una. */
export const setTask = (id, on) => { const t = find(id); if (t) mark(t, t.max ? Math.max(0, Math.min(t.max, count(t) + (on ? 1 : -1))) : on ? 1 : 0); };
/** h: {toast, refresh, repaint} */
export function bindRoutine(el, h) {
  hooks = h;
  el.addEventListener('change', e => {
    const t = find(e.target.dataset.rt);
    if (t) { mark(t, e.target.checked ? t.max || 1 : 0); h.refresh(); }
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { rtMore, rtLess } = b.dataset, c = find(rtMore || rtLess);
    if (c) { mark(c, Math.max(0, Math.min(c.max, count(c) + (rtMore ? 1 : -1)))); return h.refresh(); }
    const t = find(b.dataset.rtOff || b.dataset.rtOn);
    if (!t) return;
    if (t.own) { store.setRoutine({ mine: store.routine().mine.filter(m => m.id !== t.id) }); h.toast('Tarea borrada'); return h.refresh(); }
    const show = !!b.dataset.rtOn, flip = (l, put) => (put ? [...new Set([...l, t.id])] : l.filter(x => x !== t.id));
    store.setRoutine(t.off ? { shown: flip(store.routine().shown, show) } : { hidden: flip(store.routine().hidden, !show) });
    h.toast(show ? 'Tarea agregada' : 'Quitada. Está abajo por si la quieres de vuelta.');
    h.refresh();
  });
  el.addEventListener('submit', e => {
    e.preventDefault();
    const i = el.querySelector('#rt-new'), n = i.value.trim();
    if (!n) return;
    store.setRoutine({ mine: [...store.routine().mine, { id: 'my:' + Date.now(), n, p: el.querySelector('#rt-per').value }].slice(-100) });
    i.value = ''; h.toast('Tarea agregada'); h.refresh();
  });
}
