// Puntos de maestría que da tu equipo al llegar a rango máximo.
// Warframes, compañeros, Archwing y Necramechs: 200 por rango. Armas: 100 por rango.
// Rango 40 (Kuva, Tenet, Coda, Paracesis, Necramechs) en vez de 30.
const FRAME_LIKE = new Set(['warframes', 'companions', 'archwing']);
const WEAPON_TYPES_IN_ARCHWING = new Set(['Arch-Gun', 'Arch-Melee']);

export function maxRank(item) {
  if (item.t === 'Necramech') return 40;
  if (/^(Kuva|Tenet|Coda) /.test(item.n) || item.n === 'Paracesis') return 40;
  return 30;
}

export function masteryPoints(item) {
  const perRank = FRAME_LIKE.has(item.c) && !WEAPON_TYPES_IN_ARCHWING.has(item.t) ? 200 : 100;
  return perRank * maxRank(item);
}

/** Rango de un objeto según la experiencia que trae tu perfil (armas: 500 × rango²; warframes y compañeros: 1000 × rango²). */
export function itemRank(item, xp) {
  const per = FRAME_LIKE.has(item.c) && !WEAPON_TYPES_IN_ARCHWING.has(item.t) ? 1000 : 500;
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
