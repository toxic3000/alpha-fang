// Franja del mundo: qué enseña cada pieza, la fisura que te sirve y qué cabe. Sin pantalla ni red, para probarlo: node --test tools/skybar.test.mjs
// Los tiempos van en ms. now es la hora buena: la de esta PC más skewOf(), por si su reloj va atrasado.
const MIN = 60000;

/** Cada lugar: [ciclo en los datos, cómo le decimos, nombre completo]. Son nombres propios del juego. */
export const PLACES = {
  cetus: ['cetusCycle', 'Cetus', 'Llanuras de Eidolon'], vallis: ['vallisCycle', 'Fortuna', 'Orb Vallis'], cambion: ['cambionCycle', 'Deimos', 'Deriva Cambion'],
  zariman: ['zarimanCycle', 'Zariman', ''], duviri: ['duviriCycle', 'Duviri', ''],
};
export const ITEMS = [...Object.keys(PLACES), 'fissure', 'baro'];

/* ---------- lo que eliges ---------- */
/** settings.sky = { order, off, hide }. Lo que no se entiende se ignora; una pieza nueva entra al final. */
export function cleanPrefs(x) {
  const list = v => (Array.isArray(v) ? [...new Set(v)].filter(k => ITEMS.includes(k)) : []), order = list(x?.order);
  return { order: [...order, ...ITEMS.filter(k => !order.includes(k))], off: list(x?.off), hide: x?.hide === true };
}
export const shown = p => p.order.filter(k => !p.off.includes(k));
/** Sube (-1) o baja (1) una pieza. */
export function move(order, key, step) {
  const a = order.indexOf(key), b = a + step, out = [...order];
  if (a < 0 || b < 0 || b >= out.length) return out;
  [out[a], out[b]] = [out[b], out[a]];
  return out;
}

/* ---------- el reloj ---------- */
/** Los datos no pueden venir del futuro: si su hora va adelante de la de esta PC, la PC va atrasada, y por cuánto. at: cuándo llegaron, según la PC. */
export function skewOf(d, at) { const k = Date.parse(d?.timestamp) - at; return at > 0 && k > 3 * MIN ? k : 0; }
/** Datos de hace más de 45 min recién llegados: o el servicio va atrasado o la PC va adelantada. No se puede saber cuál, así que solo se avisa. */
export function doubt(d, at) { return at > 0 && at - Date.parse(d?.timestamp) > 45 * MIN; }

/** La hora de la PC saltó «jump» ms con unos datos que decían que iba atrasada «skew»: ¿fue porque la pusieron en hora? */
export const clockFixed = (jump, skew) => skew > 0 && Math.abs(jump - skew) < 10 * MIN;

/** «3d 4h», «1h 20m», «12m 05s», «45s». short: sin segundos mientras falte más de un minuto. */
export function left(ms, short) {
  const s = Math.max(0, Math.ceil(ms / 1000)) || 0, d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), two = n => String(n).padStart(2, '0');
  return d ? `${d}d ${h}h` : h ? `${h}h ${two(m)}m` : m ? (short ? `${m}m` : `${m}m ${two(s % 60)}s`) : `${s}s`;
}

/* ---------- ciclos ---------- */
/**
 * En qué va un ciclo a esa hora: { state, next, from, end } o null. rule = CYCLE_RULES de world.js: { estado: [el que sigue, cuánto dura el que sigue] }.
 * Las vueltas duran siempre lo mismo, así que sirve con datos viejos y con el reloj movido hacia adelante o hacia atrás.
 */
export function cycleAt(c, rule, now) {
  let end = Date.parse(c?.expiry), st = c?.state;
  if (!Number.isFinite(end) || !Number.isFinite(now) || !rule || !Object.hasOwn(rule, st)) return null;
  const len = {}, prev = {};
  for (const [s, [to, ms]] of Object.entries(rule)) { len[to] = ms; prev[to] = s; }
  const out = () => ({ state: st, next: rule[st][0], from: end - len[st], end });
  if (Date.parse(c.activation) <= now && now < end) return out();   // los datos mandan: el juego redondea y a veces dura unos segundos más
  const lap = Object.values(len).reduce((a, b) => a + b, 0);
  end -= (Math.ceil((end - now) / lap) - 1) * lap;                  // la vuelta que termina después de ahora
  while (end - len[st] > now) { end -= len[st]; st = prev[st]; }
  return out();
}

/* ---------- fisuras ---------- */
export const ERAS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'], KINDS = ['normal', 'hard', 'storm'];
const FAST = ['Capture', 'Extermination', 'Exterminate', 'Rescue'];
/** Una fisura abre reliquias de su era; Omnia, las de Lith a Axi. */
export const opens = (tier, era) => tier === era || (tier === 'Omnia' && ['Lith', 'Meso', 'Neo', 'Axi'].includes(era));
const real = s => (typeof s === 'string' && !/^\w*Node\d+$/.test(s) ? s : '');   // los datos a veces traen la clave interna en vez del nombre
/** Las que están abiertas: { id, tier, mis, node, foe, kind, from, end }, por era y luego la que cierra antes. */
export function fissures(d, now) {
  return (Array.isArray(d?.fissures) ? d.fissures : []).map(f => ({ id: String(f?.id ?? ''), tier: f?.tier, mis: String(f?.missionType ?? '').replace(/_/g, ' '), raw: String(f?.missionType ?? ''), node: real(f?.node), foe: real(f?.enemy),
    kind: f?.isStorm ? 'storm' : f?.isHard ? 'hard' : 'normal', from: Date.parse(f?.activation), end: Date.parse(f?.expiry) }))
    .filter(f => ERAS.includes(f.tier) && f.mis && f.from <= now && now < f.end)
    .sort((a, b) => ERAS.indexOf(a.tier) - ERAS.indexOf(b.tier) || a.end - b.end);
}
/** Cuándo cambia sola la lista: la siguiente que abre o que cierra. Infinity si no se sabe. */
export const fissuresDue = (d, now) => Math.min(...(Array.isArray(d?.fissures) ? d.fissures : []).flatMap(f => [Date.parse(f?.activation), Date.parse(f?.expiry)]).filter(x => x > now), Infinity);
export const ENOUGH = 5 * MIN;   // con menos ya no alcanza a hacerse
/**
 * La fisura que más te sirve: { why, f, r } o null. goal: reliquias tuyas que sirven a tus metas; mine: las demás que tienes;
 * need: las que traen lo que te falta y no tienes. Cada lista, de mejor a peor: [{ n, e }]. Solo normales: en ellas puede entrar cualquiera.
 */
export function pickFissure(list, { goal = [], mine = [], need = [] }, now) {
  const ok = list.filter(f => f.kind === 'normal' && f.end - now > ENOUGH);
  for (const [why, rel] of [['goal', goal], ['mine', mine], ['need', need]]) for (const r of rel) {
    const f = ok.filter(x => opens(x.tier, r.e)).sort((a, b) => FAST.includes(b.raw) - FAST.includes(a.raw) || (b.tier === r.e) - (a.tier === r.e) || b.end - a.end)[0];
    if (f) return { why, f, r };
  }
  return null;
}

/* ---------- Baro ---------- */
/** { st: 'soon' | 'here' | 'gone', from, end, place, relay, n } o null. end: cuándo cambia; relay: el nombre corto del relé. */
export function baroAt(d, now) {
  const b = d?.voidTrader || (Array.isArray(d?.voidTraders) ? d.voidTraders[0] : null), from = Date.parse(b?.activation), to = Date.parse(b?.expiry);
  if (!(from < to) || !Number.isFinite(now)) return null;
  const place = String(b.location || ''), st = now < from ? 'soon' : now < to ? 'here' : 'gone';
  return { st, from, to, end: st === 'soon' ? from : to, place, relay: place.replace(/ Relay\b.*$| \([^)]*\)$/, ''), n: Array.isArray(b.inventory) ? b.inventory.length : 0 };
}

/* ---------- qué cabe ---------- */
/**
 * Qué piezas se quedan a la vista. list: [{ key, w, place }] en su orden; room: ancho libre; more: ancho del botón «+2».
 * Si no caben todas, pasan al botón los lugares del final; el aviso de conexión, la fisura y Baro son los últimos en irse.
 */
export function fit(list, room, more) {
  const sum = l => l.reduce((a, x) => a + x.w, 0);
  let keep = [...list];
  if (sum(keep) <= room) return keep.map(x => x.key);
  while (keep.length && sum(keep) + more > room) { const out = keep.findLast(x => x.place) || keep.at(-1); keep = keep.filter(x => x !== out); }
  return keep.map(x => x.key);
}

/* ---------- avisos de un toque ---------- */
/** id de un aviso: 'cycle:cetusCycle:night', 'fis:Axi:Capture:normal' (any = cualquiera), 'baro' o 'mine'. c = store.alarms(). */
export const ruleOf = id => { const [, tier, mission, kind] = id.split(':'); return { tier, mission, kind }; };
const same = (a, b) => a.tier === b.tier && a.mission === b.mission && a.kind === b.kind;
export function alarmOn(c, id) {
  const [k, ...rest] = id.split(':');
  return k === 'cycle' ? c.cycles.includes(rest.join(':')) : k === 'fis' ? c.fis.some(r => same(r, ruleOf(id))) : !!c[k];
}
/** Lo que hay que guardar para prenderlo o apagarlo. */
export function flipAlarm(c, id) {
  const on = alarmOn(c, id), [k, ...rest] = id.split(':'), key = rest.join(':');
  if (k === 'cycle') return { cycles: on ? c.cycles.filter(x => x !== key) : [...c.cycles, key] };
  if (k === 'fis') return { fis: on ? c.fis.filter(r => !same(r, ruleOf(id))) : [...c.fis, ruleOf(id)] };
  return { [k]: !on };
}
