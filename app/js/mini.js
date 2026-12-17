// Ventanita: lo que sirve de un vistazo mientras juegas, en la misma ventana pero compacta.
import { store } from './store.js';
import { world, ends, CYCLE_RULES, freshCycles } from './world.js';
import { CYCLE_NAMES } from './alarms-core.js';
import { fissuresNow } from './alarms.js';
import { pending } from './routine.js';
import { setMini, winPrefs, setWinPref } from './net.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let names = new Map(), picking = false, top = true;
export const indexMini = c => { names = new Map(c.items.map(i => [i.u, i.n])); };
export const isMini = () => document.documentElement.classList.contains('mini');

// ---------- Bloques ----------
const timer = end => `<span class="timer" data-end="${end}"></span>`;
const box = (title, body) => `<section class="mn-box"><h2>${title}</h2>${body}</section>`;
const BLOCKS = {
  cycles: ['Ciclos', () => {
    freshCycles();
    return Object.entries(CYCLE_NAMES).filter(([k]) => k !== 'earthCycle' && CYCLE_RULES[k] && world.data?.[k] && CYCLE_NAMES[k][1][world.data[k].state])
      .map(([k, [n, st]]) => `<div class="mn-row"><span>${n}</span><b>${st[world.data[k].state]}</b>${ends(world.data[k].expiry)}</div>`).join('');
  }],
  fissures: ['Fisuras para ti', () => fissuresNow().slice(0, 3).map(x => `<p><b>${esc(x.title)}</b><br><small>${esc(x.body)}</small></p>`).join('')],
  foundry: ['Fundición', () => Object.entries(store.data.items).filter(([, s]) => s.st === 'building' && s.end).sort((a, b) => a[1].end - b[1].end).slice(0, 5)
    .map(([u, s]) => `<div class="mn-row"><span data-no-tr>${esc(names.get(u) || '')}</span>${timer(s.end)}</div>`).join('')],
  routine: ['Rutina de hoy', () => { const l = pending().day; return l.length ? l.slice(0, 6).map(x => `<label class="mn-row mn-do"><input type="checkbox" data-mn-do="${esc(x.id)}"> <span ${x.own ? 'data-no-tr' : ''}>${esc(x.n)}</span></label>`).join('') : '<p class="muted">Todo listo por hoy.</p>'; }],
};
const EMPTY = { cycles: 'Cargando…', fissures: 'Ninguna por ahora.', foundry: 'Nada construyendo', alarm: 'Todavía ninguno.' };
const chosen = () => Object.keys(BLOCKS);

export function renderMini() {
  if (!isMini()) return;
  $('#mini').innerHTML = `
    <header class="mn-head"><b>Alpha Fang</b>
      <button class="btn small ghost" data-mn="top" aria-pressed="${top}" title="Siempre visible">${top ? '★' : '☆'} Siempre visible</button>
      <button class="btn small" data-mn="full" title="Volver a la ventana completa">Completa</button>
    </header>
    ${chosen().map(k => box(BLOCKS[k][0], BLOCKS[k][1]() || `<p class="muted">${EMPTY[k] || ''}</p>`)).join('')}`;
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
  picking = false;
  if (on) renderMini(); else hooks.refresh();
}

/** h: {tick, refresh, done(id)} */
export function bindMini(h) {
  hooks = h;
  $('#mini').addEventListener('click', async e => {
    const what = e.target.closest('[data-mn]')?.dataset.mn;
    if (what === 'full') return toggleMini(false);
    if (what === 'top') { top = !top; await setWinPref('top', top); renderMini(); }
  });
  $('#mini').addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.mnDo) { hooks.done(d.mnDo); renderMini(); }
  });
  $('#mini-open').addEventListener('click', () => toggleMini(true));
  setInterval(renderMini, 20000);
}
