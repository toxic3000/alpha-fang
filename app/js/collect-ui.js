// Ventana «Carga rápida»: leer la colección del juego o pegar una lista, revisar y guardar.
import { store } from './store.js';
import { nameIndex, readScreen, readList } from './collect.js';
import { namesOcr } from './net.js';
import { diary, textOf } from './diary.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IMG = 'https://cdn.warframestat.us/img/';
const EVERY = 1200, REST = 5 * 60000;   // una lectura cada 1.2 s; sin nada nuevo en 5 min se apaga sola

let ix = null, byId = new Map(), spanish = {}, hooks = {};
const cu = { found: new Map(), unknown: [], run: 0, reading: false };   // found: u → {sure, on, touched}

/** Se llama cada vez que cambia el catálogo. */
export function indexCollect(catalog) {
  byId = new Map(catalog.items.map(i => [i.u, i]));
  ix = null;
}
async function index() {
  if (ix) return ix;
  // El juego puede estar en español aunque la app esté en inglés (y al revés): se buscan los dos nombres.
  if (!Object.keys(spanish).length) try { spanish = (await (await fetch('data/names-es.json')).json()).n; } catch { /* solo inglés */ }
  return (ix = nameIndex([...byId.values()], spanish));
}

/** Nombres de objetos que hay en lo leído (lectura de prueba). */
export async function recognize(lines) {
  return [...readScreen(await index(), lines).sure].map(u => byId.get(u)?.n).filter(Boolean);
}

function add({ sure, doubt }) {
  let fresh = 0;
  const put = (u, isSure) => {
    const f = cu.found.get(u);
    if (!f) { cu.found.set(u, { sure: isSure, on: isSure, touched: false }); fresh++; }
    else if (isSure && !f.sure) { f.sure = true; if (!f.touched) f.on = true; }
  };
  for (const u of sure) put(u, true);
  for (const u of doubt) put(u, false);
  return fresh;
}

const NOTE = { want: 'estaba en Me falta', building: 'estaba en Haciendo' };
function rowHtml(u, f) {
  const i = byId.get(u), st = store.status(u);
  return `<label class="cu-item"><input type="checkbox" data-cu="${esc(u)}" ${f.on ? 'checked' : ''}><img src="${IMG}${encodeURIComponent(i.img || '')}" alt="" loading="lazy">
    <span><span class="cu-name">${esc(i.n)}</span>${NOTE[st] ? `<em>${NOTE[st]}</em>` : ''}</span></label>`;
}
const section = (title, hint, list) => list.length ? `<h3>${title}</h3>${hint ? `<p class="hint">${hint}</p>` : ''}<div class="cu-grid">${list.map(([u, f]) => rowHtml(u, f)).join('')}</div>` : '';

function render() {
  const all = [...cu.found].filter(([u]) => byId.has(u)).sort((a, b) => byId.get(a[0]).n.localeCompare(byId.get(b[0]).n));
  const fresh = all.filter(([u]) => store.status(u) !== 'owned'), had = all.length - fresh.length;
  const sure = fresh.filter(([, f]) => f.sure), doubt = fresh.filter(([, f]) => !f.sure);
  $('#cu-result').innerHTML =
    section(`Revisa estos · ${doubt.length}`, 'El nombre se leyó a medias o se parece a otro. Marca solo los que sí tienes.', doubt)
    + section(`Para agregar · ${sure.length}`, '', sure)
    + (cu.unknown.length ? `<h3>No los reconocí · ${cu.unknown.length}</h3><p class="cu-unknown" data-no-tr>${cu.unknown.slice(0, 60).map(esc).join(' · ')}</p>` : '')
    + (had ? `<p class="hint">${had} ya estaban en tu colección.</p>` : '');
  const n = fresh.filter(([, f]) => f.on).length;
  $('#cu-save').disabled = !n;
  $('#cu-save').textContent = n === 1 ? 'Agregar 1 a mi colección' : `Agregar ${n} a mi colección`;
  $('#cu-clear').hidden = !all.length && !cu.unknown.length;
  const last = store.lastBulk();
  $('#cu-last').hidden = !last;
  if (last) $('#cu-last-n').textContent = last.n === 1 ? 'Último cambio: 1 objeto.' : `Último cambio: ${last.n} objetos.`;
}

const status = s => { $('#cu-status').textContent = s; };
function setReading(on) {
  cu.reading = on;
  $('#cu-read').textContent = on ? 'Detener' : 'Empezar a leer';
  $('#cu-read').classList.toggle('ghost', on);
}
export function stopReading(msg) {
  cu.run++;
  if (!cu.reading) return;
  setReading(false);
  if (cu.read || cu.err) diary.add('collect', cu.read ? { n: cu.n, text: textOf(cu.last) } : { err: cu.err });
  status(msg || 'Lectura detenida. Revisa la lista y guarda.');
}
async function startReading() {
  const run = ++cu.run;
  setReading(true); status('Buscando la ventana de Warframe…');
  const idx = await index();
  let last = Date.now();
  cu.read = cu.n = 0; cu.err = ''; cu.last = [];
  while (run === cu.run) {
    const t0 = Date.now();
    try {
      const lines = await namesOcr();
      if (run !== cu.run) return;
      cu.read++; if (lines.length) cu.last = lines;
      if (add(readScreen(idx, lines))) { last = Date.now(); render(); }
      cu.n = Math.max(cu.n, cu.found.size);   // al guardar se vacía la lista: se recuerda cuántos hubo
      status(`Leyendo. Ve pasando la lista en el juego · ${cu.found.size} encontrados`);
    } catch (e) {
      if (run !== cu.run) return;
      status(`Esperando: ${e.message || e}`);
      cu.err = String(e.message || e);
    }
    if (Date.now() - last > REST) return stopReading('Me detuve: pasaron 5 minutos sin nombres nuevos.');
    await new Promise(r => setTimeout(r, Math.max(300, EVERY - (Date.now() - t0))));
  }
}

const reset = () => { cu.found.clear(); cu.unknown = []; };
function showTab(tab) {
  if (tab !== 'read') stopReading();
  document.querySelectorAll('[data-cutab]').forEach(b => { b.classList.toggle('active', b.dataset.cutab === tab); b.setAttribute('aria-selected', b.dataset.cutab === tab); });
  document.querySelectorAll('[data-cupane]').forEach(p => { p.hidden = p.dataset.cupane !== tab; });
}

export function openCollect() { render(); if (!$('#collect').open) $('#collect').showModal(); }

/** h: {toast, refresh} */
export function bindCollect(h) {
  hooks = h;
  const dlg = $('#collect');
  dlg.addEventListener('close', () => stopReading());
  dlg.addEventListener('change', e => {
    const f = cu.found.get(e.target.dataset?.cu);
    if (f) { f.on = e.target.checked; f.touched = true; const top = dlg.scrollTop; render(); dlg.scrollTop = top; dlg.querySelector(`[data-cu="${CSS.escape(e.target.dataset.cu)}"]`)?.focus({ preventScroll: true }); }
  });
  dlg.addEventListener('click', async e => {
    const tab = e.target.closest('[data-cutab]');
    if (tab) return showTab(tab.dataset.cutab);
    const id = e.target.closest('button')?.id;   // el botón, aunque toques su dibujo
    if (id === 'cu-close') dlg.close();
    else if (id === 'cu-read') { if (cu.reading) stopReading(); else startReading(); }
    else if (id === 'cu-clear') { reset(); render(); }
    else if (id === 'cu-paste') {
      const r = readList(await index(), $('#cu-text').value);
      add(r); cu.unknown = r.unknown; render();
      if (!r.sure.size && !r.doubt.size) hooks.toast('No reconocí ningún nombre en esa lista');
    } else if (id === 'cu-save') {
      const us = [...cu.found].filter(([u, f]) => f.on && byId.has(u) && store.status(u) !== 'owned').map(([u]) => u);
      const n = store.bulkStatus(us, 'owned');
      reset(); $('#cu-text').value = '';
      dlg.close(); hooks.refresh();
      hooks.toast(n === 1 ? '1 objeto agregado a tu colección' : `${n} objetos agregados a tu colección`);
    } else if (id === 'cu-undo') {
      const n = store.undoBulk();
      render(); hooks.refresh();
      hooks.toast(n === 1 ? 'Deshecho: 1 objeto volvió a como estaba' : `Deshecho: ${n} objetos volvieron a como estaban`);
    }
  });
}
