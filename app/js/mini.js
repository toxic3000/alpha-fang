// Ventanita: lo que sirve de un vistazo mientras juegas, en la misma ventana pero compacta.
import { store } from './store.js';
import { skyItems, skyNote, skyAlarm, skyAlarmOn, skyPrefs } from './skybar.js';
import { shown } from './skybar-core.js';
import { world } from './world.js';
import { fissuresNow } from './alarms.js';
import { lastAlarm } from './alarms.js';
import { pending } from './routine.js';
import { current, isOk, endsAt } from './session.js';
import { setMini, winPrefs, setWinPref } from './net.js';
import { taskIcon } from './routine.js';
import { icon } from './icons.js';
import { bar } from './look.js';
import { pic } from './look-a.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let names = new Map(), picking = false, top = true;
export const indexMini = c => { names = new Map(c.items.map(i => [i.u, i])); };
export const isMini = () => document.documentElement.classList.contains('mini');

// ---------- Bloques ----------
const timer = end => `<span class="timer" data-end="${end}"></span>`;
const box = (title, body, ico) => `<section class="mn-box"><h2>${icon(ico)}<span>${title}</span></h2>${body}</section>`;
const ICO = { plan: 'session', alarm: 'alarms', cycles: 'world', fissures: 'relics', foundry: 'foundry', routine: 'routine' };
/** Una pieza de la franja en un renglón: dibujo, nombre, estado, lo que falta y su aviso de un toque. */
function skyRow(x) {
  const on = x.alarm && skyAlarmOn(x.alarm), label = x.key === 'baro' ? 'Avisarme de Baro' : x.next ? `Avisarme cuando sea ${x.next} en ${x.name}` : x.bell;
  return `<div class="mn-row mn-sky" title="${esc(x.tip)}" ${x.tone ? `data-sky="${x.tone}"` : ''}>${x.ico}<span ${x.own ? 'data-no-tr' : ''}>${esc(x.short)}</span> <b>${x.brief ? `<span data-no-tr>${esc(x.brief)}</span>` : esc(x.val)}</b> ${x.end ? `<span class="timer" data-world data-end="${x.end}"></span>` : '<span></span>'}
    ${x.alarm ? `<button class="mn-bell" data-mn-al="${esc(x.alarm)}" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}">${icon(on ? 'check' : 'alarms')}</button>` : '<span></span>'}</div>`;
}
const BLOCKS = {
  plan: ['Tu plan', () => {
    const s = current(), over = s?.start && Date.now() >= endsAt(s);
    return s && (s.items.length ? bar(s.items.filter(isOk).length / s.items.length, 'Tu plan') : '') + (s.start ? `<div class="mn-row"><span>${over ? 'Se acabó tu tiempo' : 'Te quedan'}</span>${over ? '' : timer(endsAt(s))}</div>` : '')
      + s.items.map(x => `<label class="mn-row mn-do ${isOk(x) ? 'done' : ''}"><input type="checkbox" data-mn-plan="${esc(x.id)}" ${isOk(x) ? 'checked' : ''}> <span ${x.own ? 'data-no-tr' : ''}>${esc(x.t)}</span></label>`).join('');
  }],
  alarm: ['Último aviso', () => { const a = lastAlarm(); return a && `<p><b>${esc(a.title)}</b><br><small>${esc(a.body)}</small></p>`; }],
  // Lo mismo que la franja de arriba, con tus piezas y tu orden (skybar.js).
  cycles: ['El mundo ahora', () => {
    if (!shown(skyPrefs()).length) return '';   // lo quitaste todo: solo entonces no hay nada que mostrar
    const n = skyNote();
    return (n ? `<p class="mn-note">${icon('warn')}<small>${esc(n.text)}</small></p>` : world.data ? '' : '<p class="muted">Cargando el mundo en vivo…</p>') + skyItems().map(skyRow).join('');
  }],
  fissures: ['Fisuras para ti', () => fissuresNow().slice(0, 3).map(x => `<p><b>${esc(x.title)}</b><br><small>${esc(x.body)}</small></p>`).join('')],
  foundry: ['Fundición', () => Object.entries(store.data.items).filter(([, s]) => s.st === 'building' && s.end).sort((a, b) => a[1].end - b[1].end).slice(0, 5)
    .map(([u, s]) => `<div class="mn-row mn-item">${pic(names.get(u)?.img, 'foundry')}<span data-no-tr>${esc(names.get(u)?.n || '')}</span>${timer(s.end)}</div>`).join('')],
  routine: ['Rutina de hoy', () => { const l = pending().day; return l.length ? l.slice(0, 6).map(x => `<label class="mn-row mn-do"><input type="checkbox" data-mn-do="${esc(x.id)}"> ${icon(taskIcon(x.id))}<span ${x.own ? 'data-no-tr' : ''}>${esc(x.n)}</span></label>`).join('') : '<p class="muted">Todo listo por hoy.</p>'; }],
};
const EMPTY = { plan: 'Arma uno en Inicio, en Tu sesión.', cycles: 'Nada que mostrar por ahora.', fissures: 'Ninguna por ahora.', foundry: 'Nada construyendo', alarm: 'Todavía ninguno.' };
const chosen = () => Object.keys(BLOCKS).filter(k => !(store.setting('miniOff') || []).includes(k));

let last = '';
const mark = el => (el ? [...el.attributes].filter(a => a.name.startsWith('data-mn')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '');
export function renderMini() {
  if (!isMini()) return;
  const html = `
    <header class="mn-head"><img src="img/fang.svg" alt=""><b>Alfa Fang</b>
      <button class="btn small ghost" data-mn="top" aria-pressed="${top}" title="Siempre visible">${icon(top ? 'star-on' : 'star')} <span>Siempre visible</span></button>
      <button class="btn small ghost" data-mn="pick" aria-pressed="${picking}" title="Elegir qué se ve" aria-label="Elegir qué se ve">${icon('eye')}</button>
      <button class="btn small" data-mn="full" title="Volver a la ventana completa">${icon('external')} <span>Completa</span></button>
    </header>
    ${picking ? box('Qué se ve', Object.entries(BLOCKS).map(([k, [n]]) => `<label class="mn-row mn-do"><input type="checkbox" data-mn-show="${k}" ${chosen().includes(k) ? 'checked' : ''}> ${icon(ICO[k])}<span>${n}</span></label>`).join(''), 'eye') : ''}
    ${chosen().map(k => box(BLOCKS[k][0], BLOCKS[k][1]() || `<p class="muted">${EMPTY[k] || ''}</p>`, ICO[k])).join('')}`, el = $('#mini');
  if (html !== last) {   // cada 20 s se revisa, pero solo se dibuja si algo cambió, y sin perder el foco
    const at = el.contains(document.activeElement) && mark(document.activeElement);
    last = html; el.innerHTML = html;
    if (at) el.querySelector(at)?.focus({ preventScroll: true });
  }
  hooks.tick();
}
let hooks = { tick() {}, done() {}, refresh() {} };

/** Cambia entre la ventanita y la ventana completa. */
export async function toggleMini(on = !isMini()) {
  if (on === isMini()) return;
  top = (await winPrefs()).top;
  await setMini(on);
  document.documentElement.classList.toggle('mini', on);
  $('#mini').hidden = !on;
  picking = false; last = '';
  if (on) renderMini(); else hooks.refresh();
}

/** h: {tick, refresh, done(id), plan(id, on)} */
export function bindMini(h) {
  hooks = h;
  $('#mini').addEventListener('click', async e => {
    const what = e.target.closest('[data-mn]')?.dataset.mn;
    if (what === 'full') return toggleMini(false);
    const bell = e.target.closest('[data-mn-al]');
    if (bell) { skyAlarm(bell.dataset.mnAl); renderMini(); }
    if (what === 'top') { top = !top; await setWinPref('top', top); renderMini(); }
    if (what === 'pick') { picking = !picking; renderMini(); }
  });
  $('#mini').addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.mnPlan) { hooks.plan(d.mnPlan, e.target.checked); renderMini(); }
    if (d.mnDo) { hooks.done(d.mnDo); renderMini(); }
    if (d.mnShow) {
      const off = store.setting('miniOff') || [];
      store.setSetting('miniOff', e.target.checked ? off.filter(k => k !== d.mnShow) : [...off, d.mnShow]);
      renderMini();
    }
  });
  $('#mini-open').addEventListener('click', () => toggleMini(true));
  setInterval(renderMini, 20000);
}
