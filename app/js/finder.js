// Buscador rápido (Ctrl+K): objetos, reliquias y secciones desde cualquier parte.
import { store } from './store.js';
import { find } from './finder-core.js';
import { t } from './i18n.js';
import { icon } from './icons.js';

const IMG = 'https://cdn.warframestat.us/img/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ST = { owned: 'Lo tengo', building: 'Haciendo', want: 'Me falta', none: '' };
let hooks = {}, entries = [], shown = [], at = 0;

/** Prepara lo que se puede buscar cuando cambia el catálogo. */
export function indexFinder(catalog) {
  entries = [
    ...[...document.querySelectorAll('.nav-btn')].map(b => {
      const n = [...b.childNodes].find(x => x.nodeType === 3).nodeValue.trim();
      return { id: 'v:' + b.dataset.view, t: n, hay: t(n), w: 30, ico: b.dataset.view, sub: 'Sección', run: () => b.click() };
    }),
    { id: 'v:alarms', t: 'Avisos', hay: t('Avisos') + ' alerts notificaciones', w: 30, ico: 'alarms', sub: 'Sección', run: () => hooks.alarms() },
    { id: 'v:session', t: 'Tu sesión', hay: t('Tu sesión') + ' plan tiempo time', w: 30, ico: 'session', sub: 'Sección', run: () => hooks.home('session') },
    { id: 'v:progress', t: 'Tu avance', hay: t('Tu avance') + ' historial history grafica chart semana week', w: 30, ico: 'progress', sub: 'Sección', run: () => hooks.home('progress') },
    ...[['inventory:parts', 'Piezas prime', 'forma', 'inventario inventory parts stock vender sell ducados ducats sobrantes'], ['inventory:sets', 'Sets prime', 'collection', 'inventario inventory completos complete'], ['inventory:relics', 'Tus reliquias por refinamiento', 'relics', 'inventario inventory refinement radiante radiant'],
      ['inventory:res', 'Tus recursos', 'foundry', 'inventario inventory resources materiales'], ['market:sales', 'Mis ventas', 'plat', 'market historial comercio ganancias platino ledger trades sales history vendido comprado'], ['relics:plan', 'Planeador de reliquias', 'relics', 'relic planner abrir refinar trazas traces open refine sesion']]
      .map(([k, n, ico, more]) => ({ id: 'v:' + k, t: n, hay: `${t(n)} ${more}`, w: 28, ico, sub: 'Sección', run: () => hooks.section(k) })),
    ...[['check', 'Calificar un Riven', 'analizar letra tirada grade roll'], ['odds', 'Probabilidades al ciclar un Riven', 'kuva trabar lock splicing unir odds chance reroll conviene'], ['compare', 'Comparar dos Rivens', 'ciclar reroll anterior nuevo old new'], ['weapon', 'Qué buscar en el Riven de un arma', 'estadisticas stats sugeridas best'], ['market', 'Rivens en Warframe Market', 'precio price vender comprar anuncios subasta auction'], ['watch', 'Buscar y avisar', 'riven vigilante vigilar avisame alerta alert watch search busquedas']]
      .map(([k, n, more]) => ({ id: 'v:rivens-' + k, t: n, hay: `${t(n)} ${more}`, w: 28, ico: 'rivens', sub: 'Sección', run: () => hooks.rivens(k) })),
    ...catalog.items.map(i => ({ id: i.u, t: i.n, hay: i.en, w: i.prime ? 0 : 1, img: i.img, own: true, sub: () => ST[store.status(i.u)] || i.t || '', run: () => hooks.open(i.u) })),
    ...(catalog.relics || []).map(r => ({ id: 'r:' + r.n, t: r.n, hay: 'reliquia relic', w: r.v ? -4 : -2, img: r.img, own: true, sub: () => (store.relicCount(r.n) ? `Reliquia · Tienes ${store.relicCount(r.n)}` : r.v ? 'Reliquia · En la bóveda' : 'Reliquia'), run: () => hooks.relic(r.n) })),
  ];
}
/** Cosas que se hacen de una vez, sin ir a su sección. */
const actions = () => hooks.actions().map(a => ({ ...a, hay: `${t(a.t)} ${a.hay || ''}`, w: 25, sub: 'Acción' }));
/** Lo último que abriste desde aquí. */
const recent = () => [...new Set([...(store.setting('finder') || []), ...(store.data.favs || []).slice(-8).reverse()])].map(id => entries.find(e => e.id === id)).filter(Boolean);

function paint() {
  const q = $('#fd-q').value;
  shown = q.trim() ? find([...actions(), ...entries], q) : [...recent(), ...actions()];
  at = Math.min(at, Math.max(0, shown.length - 1));
  $('#fd-list').innerHTML = shown.map((e, k) => {
    const sub = typeof e.sub === 'function' ? e.sub() : e.sub;
    return `<button class="fd-row ${k === at ? 'on' : ''}" role="option" id="fd-${k}" aria-selected="${k === at}" data-k="${k}" tabindex="-1">
      ${e.img ? `<img src="${IMG}${encodeURIComponent(e.img)}" alt="">` : `<i>${icon(e.ico) || icon('go')}</i>`}
      <b ${e.own ? 'data-no-tr' : ''}>${esc(e.t)}</b><small>${esc(sub)}</small></button>`;
  }).join('') || (q.trim() ? '<p class="muted">No encontré nada con ese nombre.</p>' : '<p class="muted">Escribe un warframe, un arma, una reliquia o una sección.</p>');
  $('#fd-q').setAttribute('aria-activedescendant', shown.length ? 'fd-' + at : '');
  $('#fd-list .on')?.scrollIntoView({ block: 'nearest' });
}
function choose(k) {
  const e = shown[k];
  if (!e) return;
  if (!e.act) store.setSetting('finder', [e.id, ...(store.setting('finder') || []).filter(x => x !== e.id)].slice(0, 5));
  $('#finder').close();
  hooks.before?.(e);
  e.run();
}
export function openFinder() {
  if (document.querySelector('dialog[open]')) return;
  $('#fd-q').value = ''; at = 0;
  $('#finder').showModal(); paint(); $('#fd-q').focus();
}

/** h: {open(u), relic(nombre), alarms(), home(pestaña), rivens(pestaña), section('inventory:sets', 'relics:plan', 'market:sales'…)} */
export function bindFinder(h) {
  hooks = h;
  $('#fd-q').addEventListener('input', () => { at = 0; paint(); });
  $('#finder').addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step && shown.length) { e.preventDefault(); at = (at + step + shown.length) % shown.length; paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(at); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('#finder').close(); }   // de una vez, aunque haya texto
  });
  $('#finder').addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (b) choose(+b.dataset.k);
    else if (e.target.id === 'finder') $('#finder').close();   // tocaste fuera
  });
  $('#finder-open').addEventListener('click', openFinder);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#finder').open ? $('#finder').close() : openFinder(); }
  });
}
