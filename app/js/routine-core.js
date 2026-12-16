// Rutina: a qué hora se reinicia cada cosa y los actos de Onda Nocturna. Sin pantalla, para poder probarlo aparte.
const HOUR = 36e5, DAY = 24 * HOUR;

// La incursión cambia a mediodía de Nueva York: 16:00 UTC con horario de verano, 17:00 sin él.
const nyHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' });
function nextSortie(now) {
  const today = Math.floor(now / DAY) * DAY;
  for (let d = 0; d < 3; d++) for (const h of [16, 17]) {
    const t = today + d * DAY + h * HOUR;
    if (t > now && Number(nyHour.format(t)) === 12) return t;
  }
  return today + DAY;
}

/** Cuándo se reinicia: 'day' (00:00 UTC), 'sortie' (su hora) o 'week' (lunes 00:00 UTC). */
export function resetAt(p, now, sortieEnd = 0) {
  const day = Math.floor(now / DAY);
  if (p === 'week') return (day - (day + 3) % 7 + 7) * DAY;   // el día 0 (1-ene-1970) fue jueves
  if (p === 'sortie') return sortieEnd > now && sortieEnd - now <= 25 * HOUR ? sortieEnd : nextSortie(now);
  return (day + 1) * DAY;
}

/** Actos activos de Onda Nocturna, con su texto oficial en español si lo hay (es: {clave: [nombre, descripción]}). */
export function nightwaveActs(nw, now, es) {
  const kind = c => (c.isDaily ? 0 : c.isElite ? 2 : 1);
  return (nw?.activeChallenges || []).filter(c => Date.parse(c.expiry) > now).map(c => {
    const k = c.id.replace(/^\d+/, ''), hit = es?.[k] || es?.[k.replace(/\d+$/, '')];
    // A veces los datos llegan sin terminar («[PH] …»): esa descripción no se muestra.
    const raw = /\[PH\]/.test(c.desc || '') ? '' : c.desc || '';
    const n = /\d[\d,]*/.exec(raw)?.[0];
    const desc = hit ? hit[1].replace(/\|COUNT\|\s*/g, n ? n + ' ' : '').replace(/\|[A-Z_]+\|\s*/g, '') : raw;
    return { id: 'nw:' + c.id, n: hit?.[0] || c.title, desc, kind: kind(c), until: Date.parse(c.expiry), rep: c.reputation || 0, official: !!hit };
  }).sort((a, b) => a.kind - b.kind || a.until - b.until);
}
