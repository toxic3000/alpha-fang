// Errores de la app: se apuntan aquí, en tu PC, para poder arreglarlos. No se envían a ningún lado.
const KEY = 'alphafang.errors';
export const errors = () => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } };
export const clearErrors = () => localStorage.removeItem(KEY);

function add(m, w) {
  m = String(m || '').slice(0, 200);
  const l = errors();
  if (!m || l.at(-1)?.m === m) return;   // el mismo error seguido se apunta una vez
  try { localStorage.setItem(KEY, JSON.stringify([...l, { t: Date.now(), m, w }].slice(-20))); } catch { /* sin espacio */ }
}
const file = s => /([\w-]+\.js:\d+)/.exec(s || '')?.[1] || '';
window.addEventListener('error', e => { if (e.message) add(e.message, file(`${e.filename}:${e.lineno}`)); });
window.addEventListener('unhandledrejection', e => add(e.reason?.message || e.reason, file(e.reason?.stack)));
