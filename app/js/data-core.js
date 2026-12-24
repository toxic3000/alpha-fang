// Tus datos: revisar que estén sanos antes de usarlos. Sin pantalla, para poder probarlo aparte.
import { tidyLedger } from './ledger-core.js';
import { cleanWatch } from './riven-watch-core.js';

const OBJ = ['items', 'relics', 'relicRef', 'stock', 'res', 'mods', 'leveled', 'settings', 'prices', 'routine', 'next', 'trial', 'alarms', 'look', 'notes'];
const LIST = ['history', 'builds', 'spare', 'watch', 'sessions', 'gains', 'days', 'favs', 'ledger'];
const STATES = ['none', 'want', 'building', 'owned'];
const count = v => { const n = Math.floor(Number(v)); return n > 0 && n < 1e6 ? n : 1; };
const MOST = 1e9;
/** Una cantidad guardada: entero de 0 a mil millones. */
export const whole = v => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(n, MOST) : 0; };
/**
 * Reliquias refinadas dentro de un total: [excepcionales, impecables, radiantes]. Las intactas son el resto.
 * Si el total baja y ya no caben, salen primero las menos refinadas. null: ninguna refinada.
 */
export function fitRefined(total, ref) {
  const r = [0, 1, 2].map(k => whole(ref?.[k]));
  let over = r[0] + r[1] + r[2] - whole(total);
  for (let k = 0; k < 3 && over > 0; k++) { const x = Math.min(over, r[k]); r[k] -= x; over -= x; }
  return r.some(Boolean) ? r : null;
}
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isText = x => typeof x === 'string', any = () => true;
/** Lo de adentro de Rutina, Qué sigue, Avisos y Prueba: [¿es lista?, cómo debe ser cada cosa]. Las pantallas lo recorren sin preguntar. */
const INNER = {
  routine: { done: [false, isObj], hidden: [true, isText], shown: [true, isText], mine: [true, x => isObj(x) && isText(x.id)] },
  next: { hidden: [true, isText], quests: [true, isText] },
  alarms: { cycles: [true, isText], fis: [true, isObj], log: [true, isObj], prices: [false, any], hits: [false, any], sent: [false, any], quiet: [false, any] },
  trial: { tests: [false, isObj] },
};
/** Quita lo que no tiene la forma correcta (vale entonces lo de fábrica). Devuelve [sano, cuánto se quitó]. */
function tidyInner(box, rules) {
  const out = { ...box };
  let lost = 0;
  for (const [k, [list, ok]] of Object.entries(rules)) {
    if (!(k in out)) continue;
    if (list ? !Array.isArray(out[k]) : !isObj(out[k])) { delete out[k]; lost++; continue; }
    const all = Object.entries(out[k]), good = all.filter(([, x]) => ok(x));
    if (good.length === all.length) continue;
    lost += all.length - good.length; out[k] = list ? good.map(x => x[1]) : Object.fromEntries(good);
  }
  return [out, lost];
}

/** Deja solo lo que se puede usar. lost: cuántas cosas venían dañadas. */
export function tidy(raw) {
  const data = { ...raw, version: 1 };
  let lost = 0;
  delete data.app; delete data.exported;
  for (const k of OBJ) if (!isObj(data[k])) { if (data[k] != null) lost++; data[k] = {}; }
  for (const k of LIST) {
    if (!Array.isArray(data[k])) { if (data[k] != null) lost++; data[k] = []; continue; }
    const ok = data[k].filter(x => (k === 'favs' ? typeof x === 'string' : !!x && typeof x === 'object'));
    lost += data[k].length - ok.length; data[k] = ok;
  }
  for (const k in INNER) { const [ok, n] = tidyInner(data[k], INNER[k]); data[k] = ok; lost += n; }
  const items = {};
  for (const [u, s] of Object.entries(data.items)) {
    if (!isObj(s) || (s.st && !STATES.includes(s.st))) { lost++; continue; }
    items[u] = isObj(s.parts) ? s : { ...s, parts: {} };
  }
  data.items = items;
  const relics = {};
  for (const [n, q] of Object.entries(data.relics)) if (Number.isFinite(q) && q > 0) relics[n] = q; else lost++;
  data.relics = relics;
  const refs = {};
  for (const [n, r] of Object.entries(data.relicRef)) { const ok = Array.isArray(r) && fitRefined(relics[n], r); if (ok) refs[n] = ok; else lost++; }
  data.relicRef = refs;
  // Piezas sueltas, recursos y mods: {ruta del juego: cantidad} (en los mods, la ruta puede traer su rango: «ruta@10»).
  for (const k of ['stock', 'res', 'mods']) {
    const ok = {};
    for (const [u, q] of Object.entries(data[k])) if (typeof q === 'number' && whole(q)) ok[u] = whole(q); else lost++;
    data[k] = ok;
  }
  // Lo que dijiste que ya subiste al máximo: {ruta: cuándo}.
  const up = {};
  for (const [u, t] of Object.entries(data.leveled)) if (Number.isFinite(t) && t > 0) up[u] = t; else lost++;
  data.leveled = up;
  // Listas de Market: cada una es de un objeto, con nombre e imagen de texto y cantidad entera.
  for (const k of ['watch', 'spare']) {
    const ok = data[k].filter(x => typeof x.slug === 'string' && x.slug);
    lost += data[k].length - ok.length;
    data[k] = ok.map(x => ({ ...x, n: typeof x.n === 'string' && x.n ? x.n : x.slug, img: typeof x.img === 'string' ? x.img : null, ...(k === 'spare' && { q: count(x.q) }) }));
  }
  // Historial de comercio: un movimiento que no se entiende se quita; los demás se quedan.
  const led = tidyLedger(data.ledger); data.ledger = led.list; lost += led.lost;
  // Búsquedas de Rivens que se vigilan: lo que no se entiende se quita.
  if (data.rivenWatch != null) { if (!isObj(data.rivenWatch)) { lost++; delete data.rivenWatch; } else { const n = Array.isArray(data.rivenWatch.list) ? data.rivenWatch.list.length : 0; data.rivenWatch = cleanWatch(data.rivenWatch); lost += n - data.rivenWatch.list.length; } }
  if (!isObj(data.session) || !Array.isArray(data.session.items) || !Array.isArray(data.session.ok)) data.session = null;
  return { data, lost };
}

/** Lee un respaldo, o dice con claridad que no lo es. */
export function parseBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('Ese archivo está dañado o no es un respaldo.'); }
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.items)) throw new Error('El archivo no es un respaldo de Alfa Fang.');
  return raw;
}

/** Qué trae: cuándo se hizo y cuánto hay (pieces: piezas sueltas; res: clases de recursos; mods: mods y arcanos; spare: lo que tienes a la venta; leveled: lo que marcaste como subido; moves: movimientos de tu historial de comercio, solo si hay; hunts: búsquedas de Rivens guardadas, builds y rivens: los que guardaste, solo si hay). */
export function summary(raw) {
  const { data } = tidy(raw), st = Object.values(data.items).map(s => s.st);
  return { t: Date.parse(raw.exported) || 0, owned: st.filter(s => s === 'owned').length, goals: st.filter(s => s === 'want' || s === 'building').length, relics: Object.values(data.relics).reduce((a, n) => a + n, 0),
    pieces: Object.values(data.stock).reduce((a, n) => a + n, 0), res: Object.keys(data.res).length, mods: Object.values(data.mods).reduce((a, n) => a + n, 0),
    spare: data.spare.reduce((a, x) => a + x.q, 0), leveled: Object.keys(data.leveled).length, ...(data.ledger.length && { moves: data.ledger.length }), ...(data.rivenWatch?.list.length && { hunts: data.rivenWatch.list.length }),
    ...(data.builds.length && { builds: data.builds.length }), ...(Array.isArray(data.rivens) && data.rivens.length && { rivens: data.rivens.length }) };
}

/** ¿No hay nada tuyo todavía? Un respaldo así no sirve y podría tapar uno bueno. */
export const isBlank = d => !Object.keys(d.items || {}).length && !Object.keys(d.relics || {}).length && !Object.keys(d.stock || {}).length && !Object.keys(d.res || {}).length && !Object.keys(d.mods || {}).length && !Object.keys(d.leveled || {}).length && !d.spare?.length && !d.ledger?.length && !d.rivenWatch?.list?.length && !d.builds?.length && !d.rivens?.length && !d.history?.length && !d.routine?.mine?.length;
