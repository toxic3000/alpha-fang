// Tu avance: qué conseguiste y cuándo. Sin pantalla, para poder probarlo aparte.
const DAY = 864e5;

/** Anota lo que cambió en un objeto: [hora, objeto, pieza?]. Si lo desmarcas, se quita de la lista. */
export function noteGains(gains, u, prev, next, now) {
  let out = gains;
  const had = prev.st === 'owned', has = next.st === 'owned';
  if (had && !has) out = out.filter(g => g[1] !== u || g[2]);
  if (!had && has) out = [...out, [now, u]];
  const a = prev.parts || {}, b = next.parts || {};
  for (const p of Object.keys(a)) if (!b[p]) out = out.filter(g => g[1] !== u || g[2] !== p);
  for (const p of Object.keys(b)) if (!a[p]) out = [...out, [now, u, p]];
  return out === gains ? gains : out.slice(-3000);
}

/** Lo conseguido entre dos horas: {items, parts, pts}. Los recursos no cuentan como piezas. */
export function between(gains, from, to, byId, points) {
  const items = [], parts = [];
  for (const [t, u, p] of gains) {
    if (t < from || t >= to) continue;
    const i = byId.get(u);
    if (!i) continue;
    if (!p) { items.push(i); continue; }
    const part = i.parts.find(x => x.u === p);
    if (part && !part.res) parts.push(part);
  }
  return { items, parts, pts: items.reduce((s, i) => s + points(i), 0) };
}

