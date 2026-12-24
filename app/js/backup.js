// Respaldo automático: una copia al día de tus datos en tu PC (los 14 más recientes).
// En el programa va a %APPDATA%\AlphaFang\respaldos; en el navegador de desarrollo, a localStorage.
import { store } from './store.js';
import { isDesktop } from './net.js';
import { locale } from './i18n.js';
import { parseBackup, summary, isBlank, tidy } from './data-core.js';
import { ask } from './ask.js';
import { keepFocus } from './focus.js';

const tauri = window.__TAURI__;
const LS = 'alphafang.backups', HASH = 'alphafang.bk.last';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const clockNow = () => { const d = new Date(); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(n => String(n).padStart(2, '0')).join('') + String(d.getMilliseconds()).padStart(3, '0'); };
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length; }

async function write(name, text) {
  if (isDesktop) return tauri.core.invoke('backup_write', { name, text });
  const all = JSON.parse(localStorage.getItem(LS) || '{}');
  all[name] = { text, t: Date.now() };
  const keep = Object.entries(all).sort((a, b) => b[1].t - a[1].t).slice(0, 14);
  localStorage.setItem(LS, JSON.stringify(Object.fromEntries(keep)));
}
export async function listBackups() {
  if (isDesktop) return (await tauri.core.invoke('backup_list')).map(([n, size, t]) => ({ n, size, t }));
  return Object.entries(JSON.parse(localStorage.getItem(LS) || '{}')).map(([n, v]) => ({ n, size: v.text.length, t: v.t })).sort((a, b) => b.t - a.t);
}
async function read(name) {
  if (isDesktop) return tauri.core.invoke('backup_read', { name });
  return JSON.parse(localStorage.getItem(LS) || '{}')[name]?.text;
}

/** Hace el respaldo del día si tus datos cambiaron desde el último. Devuelve true si escribió. */
export async function autoBackup(force = false) {
  if (store.problem || (!force && isBlank(store.data))) return false;   // sin nada tuyo, podría tapar un respaldo bueno
  const text = store.export();
  const h = hash(text.replace(/"exported": "[^"]*",?/, ''));
  const last = JSON.parse(localStorage.getItem(HASH) || '{}');
  // Sin cambios y con el respaldo de hoy ya en la carpeta: no hace falta otro.
  if (!force && last.h === h && (await listBackups()).some(b => b.n === `alpha-fang-${today()}.json`)) return false;
  await write(`alpha-fang-${today()}.json`, text);
  localStorage.setItem(HASH, JSON.stringify({ h, t: Date.now() }));
  return true;
}
export const lastBackupAt = () => JSON.parse(localStorage.getItem(HASH) || '{}').t || null;

const day = t => new Date(t).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
/** Lo que trae un respaldo, en dos frases cortas (y una más por cada cosa que además traiga: historial de comercio, búsquedas de Rivens, builds y Rivens). */
const whatHas = s => [`objetos: ${s.owned}, metas: ${s.goals}, reliquias: ${s.relics}.`, `Inventario: piezas sueltas: ${s.pieces}, recursos distintos: ${s.res}, mods y arcanos: ${s.mods}, a la venta: ${s.spare}.`,
  ...(s.moves ? [s.moves === 1 ? 'Historial de comercio: 1 movimiento.' : `Historial de comercio: ${s.moves.toLocaleString(locale())} movimientos.`] : []), ...(s.hunts ? [`Búsquedas de Rivens guardadas: ${s.hunts}.`] : []),
  ...(s.builds ? [`Builds guardadas: ${s.builds}.`] : []), ...(s.rivens ? [`Rivens guardados: ${s.rivens}.`] : [])];
/** Pregunta, enseñando qué trae y qué tienes ahora; guarda una copia de lo tuyo y lo reemplaza. false si dijiste que no. */
export async function useBackup(text) {
  const raw = parseBackup(text), a = summary(raw), b = summary(store.data), [a1, ...a2] = whatHas(a), [b1, ...b2] = whatHas(b);
  const yes = await ask({
    title: '¿Usar este respaldo?', yes: 'Usar el respaldo', no: 'Cancelar',
    lines: [a.t ? `Es del ${day(a.t)}. Trae ${a1}` : `Trae ${a1}`, ...a2, `Ahora tienes ${b1}`, ...b2, 'Lo que tienes ahora se reemplaza, pero antes guardo una copia.'],
  });
  if (!yes) return false;
  // Con la hora en el nombre: si restauras dos veces el mismo día, la copia de lo primero que tenías no se pisa.
  try { await write(`alpha-fang-${today()}-${clockNow()}-antes-de-restaurar.json`, store.export()); }
  catch { throw new Error('No se pudo guardar una copia de lo que tienes, así que no cambié nada.'); }
  store.import(text);
  localStorage.removeItem(HASH);
  return true;
}
export async function restoreBackup(name) {
  const text = await read(name);
  if (!text) throw new Error('No se pudo leer ese respaldo.');
  return useBackup(text);
}
export const readBackup = read;

/** Al abrir: si tus datos faltan o se dañaron, ofrece volver al respaldo más nuevo que sirva. true si se recuperaron. */
export async function offerRecovery() {
  const p = store.problem;
  if (!p) return false;
  let found = null;
  try {
    for (const b of await listBackups()) {
      try { const text = await read(b.n), raw = parseBackup(text), s = summary(raw); if (!isBlank(tidy(raw).data)) { found = { text, s, t: s.t || b.t }; break; } } catch { /* ese no sirve: el siguiente */ }
    }
  } catch { /* sin carpeta de respaldos */ }
  const broken = p.kind === 'broken', title = broken ? 'Tus datos se dañaron' : 'No encuentro tus datos', aside = broken ? ['Guardé aparte una copia de lo dañado.'] : [];
  let yes = false;
  if (found) {
    yes = await ask({ title, yes: 'Sí, recuperarlos', no: p.lost ? 'Seguir con lo que hay' : 'Empezar de cero', lines: [
      `Hay un respaldo del ${new Date(found.t).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}. Trae ${whatHas(found.s)[0]}`, ...whatHas(found.s).slice(1), '¿Quieres volver a él?', ...aside] });
  } else if (broken) await ask({ title, yes: 'Entendido', lines: [p.lost ? 'Quité lo que no servía y dejé lo demás.' : 'No encontré un respaldo que sirva, así que se empieza de cero.', ...aside] });
  if (yes) {
    try { store.import(found.text); } catch (e) {   // no cupo: se abre como estaba y no se guarda nada encima; el respaldo sigue en su lugar
      await ask({ title: 'No se pudo guardar', yes: 'Entendido', lines: [e.message] });
      return false;
    }
    localStorage.removeItem(HASH);
  }
  store.problem = null;
  if (!yes) store.save();   // ya contestaste: no se vuelve a preguntar
  return yes;
}
export const openBackupFolder = () => isDesktop && tauri.core.invoke('backup_open');

export async function renderBackups(el) {
  let list = [];
  try { list = await listBackups(); } catch { el.innerHTML = '<p class="hint small">No se pudo leer la carpeta de respaldos.</p>'; return; }
  const when = t => new Date(t).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const last = lastBackupAt();
  keepFocus(el, () => { el.innerHTML = `
    <p class="hint small"><span>Cada día que usas Alfa Fang se guarda una copia de tus datos en tu PC; se quedan los 14 más recientes.</span>
      ${last ? `<span>Último respaldo:</span> <b>${when(last)}</b>` : '<span>Aún no hay respaldo automático.</span>'}</p>
    ${list.length ? `<div class="bk-list">${list.map(b => `
      <div class="bk-row"><span><b>${b.n.includes('antes-de-restaurar') ? 'Antes de restaurar' : 'Respaldo del día'}</b><small>${when(b.t)} · ${Math.max(1, Math.round(b.size / 1024))} KB</small></span>
        <button class="btn small ghost" data-restore="${b.n}">Restaurar</button></div>`).join('')}</div>` : ''}
    <div class="field-row"><button class="btn ghost" id="bk-now">Respaldar ahora</button>${isDesktop ? '<button class="btn ghost" id="bk-folder">Abrir carpeta</button>' : ''}</div>`; });
}
