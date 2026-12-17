// Tu perfil público de Warframe: encontrar tu ID y leer el perfil. Sin red ni pantalla (se prueba en tools/account.test.mjs).

export const WAIT = 12 * 3600e3;      // entre pedidos que salieron bien: Warframe bloquea a quien pide seguido
export const WAIT_FAIL = 3600e3;      // después de uno que falló

/** Tu ID de cuenta (24 letras y números). Sirve pegar solo el ID, toda la página de warframe.com o la línea del registro del juego. */
export function findId(text) {
  const s = String(text || '');
  const m = s.match(/"user_?id"\s*:\s*"?([0-9a-f]{24})(?![0-9a-z])/i)
    || s.match(/Logged in [^\n]*?\(([0-9a-f]{24})\)/i)
    || s.match(/(?:^|[^0-9a-z])([0-9a-f]{24})(?![0-9a-z])/i);
  return m ? m[1].toLowerCase() : null;
}

/** Busca una clave dentro del perfil, aunque Warframe la cambie de lugar. */
function dig(o, key, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 6) return undefined;
  if (Object.prototype.hasOwnProperty.call(o, key)) return o[key];
  for (const v of Object.values(o)) { const r = dig(v, key, depth + 1); if (r !== undefined) return r; }
  return undefined;
}

/** Lo que sirve del perfil: {name, mr, xp: {uniqueName: experiencia}, missions}. Si no es un perfil: Error('noprofile'). */
export function readProfile(text) {
  let j;
  try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error('noprofile'); }
  const r = j?.Results?.[0] ?? j;
  const list = dig(r, 'XPInfo');
  if (!Array.isArray(list)) throw new Error('noprofile');
  const xp = {};
  for (const e of list) {
    const u = e?.ItemType, x = Number(e?.XP);
    if (typeof u === 'string' && x > 0) xp[u] = Math.max(xp[u] || 0, x);
  }
  const name = typeof r?.DisplayName === 'string' ? r.DisplayName.replace(/[-]/g, '').trim() || null : null;
  return {
    name,
    mr: Number.isInteger(r?.PlayerLevel) ? r.PlayerLevel : null,
    xp,
    missions: Array.isArray(r?.Missions) ? r.Missions.length : null,
  };
}

/** Cuánto falta para poder pedir el perfil otra vez (0 = ya se puede). ok: true, false (falló) o 'wait' (Warframe pidió esperar). */
export function waitLeft(acc, now) {
  if (!acc?.tried) return 0;
  return Math.max(0, acc.tried + (acc.ok === false ? WAIT_FAIL : WAIT) - now);
}

/** Qué cambió entre dos perfiles: {up: [lo que subió de rango], done: [lo que llegó al máximo]}. rank(u, xp) y max(u) dicen el rango. */
export function changes(before, after, rank, max) {
  const up = [], done = [];
  for (const [u, x] of Object.entries(after || {})) {
    const r0 = rank(u, before?.[u] || 0), r1 = rank(u, x);
    if (r1 <= r0) continue;
    up.push(u);
    if (r1 >= max(u)) done.push(u);
  }
  return { up, done };
}
