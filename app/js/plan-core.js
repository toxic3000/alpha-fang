// Plan de la sesión: qué cabe en el tiempo que tienes. Sin pantalla, para poder probarlo aparte.

// Minutos aproximados de cada cosa; se pueden cambiar desde el plan.
const MIN = {
  ready: 2, relic: 8, farm: 20, next: 20, nw: 10, my: 15,
  sortie: 20, standing: 20, focus: 15, simaris: 10, incursions: 25,
  archon: 30, pulses: 25, circuit: 40, 'circuit-sp': 45, kahl: 15, maroo: 10, teshin: 3, helminth: 5, bird3: 3, calendar: 30, descendia: 30,
  clan: 30, yonta: 3, palladino: 3, acrithis: 3, nightcap: 3,
};
// De cada tipo, cuántos como mucho: para que el plan no sea todo lo mismo.
const MOST = { relic: 2, farm: 2, next: 1, nw: 2 };

/** Lo que se recuerda al cambiar un tiempo: por tipo («relic:Lith A1» → relic), menos en tus tareas. */
export const keyOf = id => (id.startsWith('my:') ? id : id.split(':')[0]);
export const minutesOf = (id, mine = {}) => mine[keyOf(id)] || MIN[id.split(':')[0]] || 15;
export const total = items => items.reduce((s, x) => s + x.m, 0);

const order = l => [...l].sort((a, b) => b.w - a.w || a.m - b.m || a.id.localeCompare(b.id));
const roomFor = (x, items) => items.filter(y => y.k === x.k).length < (MOST[x.k] ?? Infinity);

/** Arma el plan: primero lo más importante que quepa, y luego se rellena con lo que cabe en lo que sobra. */
export function makePlan(cands, min, skip = []) {
  const out = [];
  for (const x of order(cands)) if (!skip.includes(x.id) && x.m <= min - total(out) && roomFor(x, out)) out.push(x);
  return out;
}

/** Otra cosa que quepa en el lugar de `id`, o null. */
export function replacement(cands, items, id, min, skip = []) {
  const rest = items.filter(x => x.id !== id), free = min - total(rest);
  return order(cands).find(x => x.id !== id && !skip.includes(x.id) && !rest.some(y => y.id === x.id) && x.m <= free && roomFor(x, rest)) || null;
}

/** 95 → «1 h 35 min» */
export function span(min) {
  const m = Math.max(0, Math.round(min)), h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}
