// Puntos de maestría que da tu equipo al llegar a rango máximo.
// Warframes, compañeros, Archwing, Necramechs y K-Drives: 200 por rango. Armas: 100 por rango.
// Rango 40 (Kuva, Tenet, Coda, Paracesis, Necramechs) en vez de 30.
const FRAME_LIKE = new Set(['warframes', 'companions', 'archwing']);
const WEAPON_TYPES_IN_ARCHWING = new Set(['Arch-Gun', 'Arch-Melee']);
const big = item => item.t === 'K-Drive' || (FRAME_LIKE.has(item.c) && !WEAPON_TYPES_IN_ARCHWING.has(item.t));
/** El rango de maestría más alto que hay hoy: Legendario 5. */
export const MAX_RANK = 35;

// Se mira el nombre en inglés: en español el catálogo dice «Bramma Kuva» o «Torxicas Dobles Coda».
const TOP = /(^| )(Kuva|Tenet|Coda) |^Paracesis$/;
export function maxRank(item) {
  return item.t === 'Necramech' || TOP.test(item.en || item.n) ? 40 : 30;
}

/** Puntos de maestría por cada rango: 200 o 100. */
export const perRank = item => (big(item) ? 200 : 100);

export function masteryPoints(item) {
  return perRank(item) * maxRank(item);
}

/** Rango de un objeto según la experiencia que trae tu perfil (armas: 500 × rango²; warframes y compañeros: 1000 × rango²). */
export function itemRank(item, xp) {
  const per = big(item) ? 1000 : 500;
  return Math.min(maxRank(item), Math.floor(Math.sqrt((xp || 0) / per)));
}

/** XP necesaria para un rango de maestría (incluye Legendario). */
export function xpForRank(r) {
  return r <= 30 ? 2500 * r * r : 2250000 + 147500 * (r - 30);
}

export function rankFromXp(xp) {
  let r = 0;
  while (xpForRank(r + 1) <= xp) r++;
  return r;
}

export function rankName(r) {
  return r <= 30 ? `Rango ${r}` : `Legendario ${r - 30}`;
}
