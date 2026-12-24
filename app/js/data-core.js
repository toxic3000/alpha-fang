// Tus datos: revisar que estén sanos antes de usarlos. Sin pantalla, para poder probarlo aparte.
const OBJ = ['items', 'relics', 'settings', 'prices', 'routine', 'next', 'trial', 'alarms', 'look', 'notes'];
const LIST = ['history', 'builds', 'spare', 'watch', 'sessions', 'gains', 'days', 'favs'];
const STATES = ['none', 'want', 'building', 'owned'];
const count = v => { const n = Math.floor(Number(v)); return n > 0 && n < 1e6 ? n : 1; };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);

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
  const items = {};
  for (const [u, s] of Object.entries(data.items)) {
    if (!isObj(s) || (s.st && !STATES.includes(s.st))) { lost++; continue; }
    items[u] = isObj(s.parts) ? s : { ...s, parts: {} };
  }
  data.items = items;
  const relics = {};
  for (const [n, q] of Object.entries(data.relics)) if (Number.isFinite(q) && q > 0) relics[n] = q; else lost++;
  data.relics = relics;
  // Listas de Market: cada una es de un objeto, con nombre e imagen de texto y cantidad entera.
  for (const k of ['watch', 'spare']) {
    const ok = data[k].filter(x => typeof x.slug === 'string' && x.slug);
    lost += data[k].length - ok.length;
    data[k] = ok.map(x => ({ ...x, n: typeof x.n === 'string' && x.n ? x.n : x.slug, img: typeof x.img === 'string' ? x.img : null, ...(k === 'spare' && { q: count(x.q) }) }));
  }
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

/** Qué trae: cuándo se hizo y cuánto hay. */
export function summary(raw) {
  const { data } = tidy(raw), st = Object.values(data.items).map(s => s.st);
  return { t: Date.parse(raw.exported) || 0, owned: st.filter(s => s === 'owned').length, goals: st.filter(s => s === 'want' || s === 'building').length, relics: Object.values(data.relics).reduce((a, n) => a + n, 0) };
}

/** ¿No hay nada tuyo todavía? Un respaldo así no sirve y podría tapar uno bueno. */
export const isBlank = d => !Object.keys(d.items || {}).length && !Object.keys(d.relics || {}).length && !d.builds?.length && !d.rivens?.length && !d.history?.length && !d.routine?.mine?.length;
