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

/** El día en tu hora: «2026-12-16». */
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dayTime = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };

/** Un renglón por día: [día, objetos, puntos]. El de hoy se actualiza. Devuelve la misma lista si nada cambió. */
export function noteDay(days, now, owned, pts) {
  const k = dayKey(now), last = days.at(-1);
  if (last && last[0] >= k && last[1] === owned && last[2] === pts) return days;
  return [...(last && last[0] >= k ? days.slice(0, -1) : days), [last && last[0] > k ? last[0] : k, owned, pts]].slice(-1500);
}

/** Puntos de la gráfica dentro de w×h. ix: 1 objetos, 2 puntos. Entre un día y otro el valor se mantiene. */
export function chart(days, ix, w, h) {
  const t = days.map(d => dayTime(d[0])), v = days.map(d => d[ix]);
  const ticks = niceTicks(Math.min(...v), Math.max(...v)), lo = ticks[0], hi = ticks.at(-1);
  const x = k => (t.length < 2 ? w : (t[k] - t[0]) / (t.at(-1) - t[0]) * w), y = n => h - (n - lo) / (hi - lo) * h;
  const pts = days.map((d, k) => ({ k: d[0], v: v[k], x: x(k), y: y(v[k]) }));
  const line = pts.map((p, k) => (k ? `H${p.x.toFixed(1)}V${p.y.toFixed(1)}` : `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`)).join('');
  return { pts, line, ticks: ticks.map(n => ({ n, y: y(n) })) };
}
export function niceTicks(lo, hi) {
  if (lo === hi) { lo = Math.max(0, lo - 1); hi += 1; }
  const raw = (hi - lo) / 3, mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].find(s => s * mag >= raw) * mag), out = [];
  for (let n = Math.floor(lo / step) * step; ; n += step) { out.push(n); if (n >= hi) return out; }
}
/** Puntos por semana, según las últimas 4 semanas; null si todavía no hay con qué saberlo (menos de 3 días). */
export function weekly(gains, now, byId, points) {
  const recent = gains.filter(g => g[0] > now - 28 * DAY && g[0] <= now);
  if (!recent.length || now - gains[0][0] < 3 * DAY) return null;
  const days = Math.min(28, Math.max(7, (now - gains[0][0]) / DAY));
  return Math.round(between(recent, 0, now + 1, byId, points).pts / days * 7);
}
