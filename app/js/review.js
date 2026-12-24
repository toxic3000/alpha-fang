// Revisión: ¿está todo bien? Datos, respaldo, internet y catálogo, con qué hacer si algo falla.
import { store } from './store.js';
import { parseBackup, summary, tidy } from './data-core.js';
import { listBackups, readBackup } from './backup.js';
import { wfm, worldGet, cache } from './net.js';
import { errors, clearErrors } from './errors.js';
import { copyText } from './net.js';
import { locale } from './i18n.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = ms => new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
let el = null, catalog = null, hooks = {}, busy = false, rows = [];
export const indexReview = c => { catalog = c; };

const soon = (p, ms = 15000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('tardó demasiado')), ms))]);
const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = src; });

// Cada una devuelve [¿bien?, qué se vio]. Si falla, dice qué hacer.
const ICO = { 'Tus datos': 'folder', Respaldo: 'lock', 'Mundo en vivo': 'world', 'warframe.market': 'market', Imágenes: 'eye', Catálogo: 'arsenal', 'Tu cuenta': 'account', Errores: 'warn' };
const CHECKS = [
  ['Tus datos', async () => {
    if (store.failed) return [false, 'No se pudieron guardar los últimos cambios. Exporta un respaldo y libera espacio en el disco.'];
    const s = summary(parseBackup(store.export())), { lost } = tidy(store.data);
    return [!lost, lost ? `Hay ${lost} cosas dañadas. Restaura un respaldo.` : `Sanos. Objetos: ${s.owned}, metas: ${s.goals}, reliquias: ${s.relics}`];
  }],
  ['Respaldo', async () => {
    const b = (await listBackups())[0];
    if (!b) return [false, 'Todavía no hay ninguno. Toca «Respaldar ahora».'];
    try { parseBackup(await readBackup(b.n)); } catch { return [false, 'El más reciente no se puede leer. Toca «Respaldar ahora».']; }
    return [true, `El más reciente se lee bien: ${day(b.t)}`];
  }],
  ['Mundo en vivo', async () => { const d = await soon(worldGet()); return d?.cetusCycle ? [true, 'Responde bien'] : [false, 'Respondió algo raro. Suele arreglarse solo.']; }, 'No responde. Revisa tu internet; mientras, uso lo último guardado.'],
  ['warframe.market', async () => { const d = await soon(wfm('v2/versions')); return d?.data ? [true, 'Responde bien'] : [false, 'Respondió algo raro. Suele arreglarse solo.']; }, 'No responde. Verás los últimos precios que consultaste.'],
  ['Imágenes', async () => { await soon(image('https://cdn.warframestat.us/img/' + encodeURIComponent(catalog.items.find(i => i.img).img) + '?r=' + Date.now())); return [true, 'Se descargan bien']; }, 'No se descargan. Todo lo demás funciona igual.'],
  ['Catálogo', async () => {
    const seen = cache.get('af.catalog.checked', 14 * 864e5);
    return [catalog.items.length > 500, seen ? `${catalog.items.length} objetos, al día` : `${catalog.items.length} objetos. Lleva días sin revisarse si hay nuevos; se hace solo al tener internet.`];
  }],
  ['Tu cuenta', async () => {   // solo mira lo guardado: no le pide nada a Warframe
    const a = store.data.account;
    if (!a?.id) return [true, 'Sin conectar. En Mi cuenta ves cómo conectarla.'];
    if (!a.at) return [false, 'Conectada, pero tu perfil no se ha podido traer. Ve a Mi cuenta.'];
    return [true, `Perfil del ${day(a.at)}`];
  }],
  ['Errores', async () => { const n = errors().length; return [!n, !n ? 'Ninguno' : n === 1 ? 'Hubo 1. Copia el informe para poder arreglarlo.' : `Hubo ${n}. Copia el informe para poder arreglarlos.`]; }],
];

async function run() {
  if (busy) return;
  busy = true;
  rows = CHECKS.map(([n]) => ({ n, s: 'Revisando…', ok: null }));
  renderReview();
  await Promise.all(CHECKS.map(async ([n, fn, bad], k) => {
    try { const [ok, s] = await fn(); rows[k] = { n, ok, s }; }
    catch (e) { rows[k] = { n, ok: false, s: bad || String(e.message || e) }; }
    renderReview();
  }));
  busy = false;
  renderReview();
}

export function renderReview(box = el) {
  el = box;
  const bad = rows.filter(r => r.ok === false).length;
  keepFocus(el, () => { el.innerHTML = `<p class="hint">Comprueba tus datos, tu respaldo y los servicios de internet que usa Alfa Fang.</p>
    ${rows.length && !busy ? '<p class="hint">El informe es el mismo que en Prueba: trae también el diario del lector y el texto leído, donde pueden salir nombres de tu escuadrón. Revísalo antes de compartirlo.</p>' : ''}
    <div class="field-row"><button class="btn" data-rv="run" ${busy ? 'aria-disabled="true"' : ''}>${busy ? 'Revisando…' : 'Revisar ahora'}</button>
      ${rows.length && !busy ? '<button class="btn ghost" data-rv="copy">Copiar el informe</button>' : ''}
      ${rows.length && !busy ? `<b class="rv-sum">${!bad ? 'Todo está bien' : bad === 1 ? 'Hay 1 cosa que ver' : `Hay ${bad} cosas que ver`}</b>` : ''}</div>
    ${rows.length ? `<ul class="tl-checks rv">${rows.map(r => `<li class="${r.ok == null ? '' : r.ok ? 'ok' : 'no'}"><span${r.ok == null ? ' aria-hidden="true">…' : `>${icon(r.ok ? 'check' : 'warn', { label: r.ok ? 'Bien' : 'Hay que verlo' })}`}</span><b>${icon(ICO[r.n])}${r.n}</b><span>${esc(r.s)}</span></li>`).join('')}</ul>` : ''}`; });
}

/** h: {toast} */
export function bindReview(box, h) {
  hooks = h;
  renderReview(box);
  box.addEventListener('click', async e => {
    const what = e.target.closest('[data-rv]')?.dataset.rv;
    if (what === 'run') run();
    if (what === 'copy') { try { await copyText(hooks.report()); clearErrors(); hooks.toast('Informe copiado'); } catch { hooks.toast('No se pudo copiar'); } }
  });
}
export const runReview = run;
/** Para el informe: lo último que se revisó. */
export const reviewRows = () => rows.filter(r => r.ok != null);
