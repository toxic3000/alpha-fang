// Avisos: qué toca avisar ahora, según lo que elegiste y los datos del mundo. Sin pantalla ni red, para
// poder probarlo: node --test tools/alarms.test.mjs
// Cada aviso es {id, at, title, body}. (id, at) evita repetirlo: el mismo id con casi la misma hora ya se dio.
const MIN = 60000, HOUR = 60 * MIN;

export const CYCLE_NAMES = {
  cetusCycle: ['Llanuras de Eidolon', { day: 'Día', night: 'Noche' }],
  vallisCycle: ['Orb Vallis', { warm: 'Cálido', cold: 'Frío' }],
  cambionCycle: ['Deriva Cambion', { fass: 'Fass', vome: 'Vome' }],
  duviriCycle: ['Duviri', { joy: 'Alegría', anger: 'Ira', envy: 'Envidia', sorrow: 'Tristeza', fear: 'Miedo' }],
  zarimanCycle: ['Zariman', { corpus: 'Corpus', grineer: 'Grineer' }],
  earthCycle: ['Tierra', { day: 'Día', night: 'Noche' }],
};

/** «1 h 20 min», «9 min». */
export function span(ms) {
  const m = Math.max(1, Math.round(ms / MIN)), h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h} h ${m % 60} min` : `${h} h`) : `${m} min`;
}

/** Ciclos elegidos ('cetusCycle:night') que acaban de empezar, o que empiezan dentro de `before` minutos. */
export function cyclesDue(d, { cycles = [], before = 0 }, rules, now) {
  const out = [];
  for (const id of cycles) {
    const [key, want] = id.split(':'), c = d?.[key], rule = rules[key], name = CYCLE_NAMES[key];
    if (!c || !rule?.[c.state] || !name?.[1][want]) continue;
    const end = Date.parse(c.expiry);
    if (!(end > now)) continue;
    const title = `${name[0]}: ${name[1][want]}`;
    if (c.state === want) {
      const prev = Object.values(rule).find(([next]) => next === want);
      const start = end - (prev?.[1] || 0);
      if (now - start < 6 * MIN) out.push({ id: 'c:' + id, at: start, title, body: `Ya empezó. Termina en ${span(end - now)}` });
    } else if (before && rule[c.state][0] === want && end - now <= before * MIN) {
      out.push({ id: 'c:' + id, at: end, title, body: `Empieza en ${span(end - now)}` });
    }
  }
  return out;
}

export const TIERS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'];
const kindOf = f => (f.isStorm ? 'storm' : f.isHard ? 'hard' : 'normal');
const openFor = (f, now) => Date.parse(f.expiry) - now;
/** Fisuras abiertas que cumplen una de tus reglas ({tier, mission, kind}; 'any' = cualquiera). Con menos de 5 min ya no alcanza. */
export function fissuresDue(d, { fis = [] }, now, missionName = s => s) {
  return (d?.fissures || [])
    .filter(f => openFor(f, now) > 5 * MIN && Date.parse(f.activation) <= now)
    .filter(f => fis.some(r => r.kind === kindOf(f) && (r.tier === 'any' || r.tier === f.tier) && (r.mission === 'any' || r.mission === f.missionType)))
    .map(f => ({ id: 'f:' + f.id, at: Date.parse(f.activation), title: `Se abrió una fisura ${f.tier}: ${missionName(f.missionType)}`, body: `${f.node} · termina en ${span(openFor(f, now))}` }));
}

export const FAST = ['Capture', 'Extermination', 'Exterminate', 'Rescue'];
/** Fisuras rápidas para abrir tus reliquias que sirven a tus metas. mine: [{n, e, c}] (nombre, era, % útil), de mejor a peor. */
export function mineDue(d, mine, now, missionName = s => s) {
  return (d?.fissures || [])
    .filter(f => kindOf(f) === 'normal' && FAST.includes(f.missionType) && openFor(f, now) > 5 * MIN && Date.parse(f.activation) <= now)
    .map(f => ({ f, r: mine.find(r => r.e === f.tier) })).filter(x => x.r)
    .map(({ f, r }) => ({ id: 'f:' + f.id, at: Date.parse(f.activation), title: `Abre tu ${r.n}`, body: `${missionName(f.missionType)} en ${f.node} · termina en ${span(openFor(f, now))}` }));
}

/** Baro: cuando llega y cuando le quedan menos de 3 horas. wanted: nombres de lo que trae y te falta. */
export function baroDue(d, now, wanted = []) {
  const b = d?.voidTrader, from = Date.parse(b?.activation), to = Date.parse(b?.expiry);
  if (!(from <= now && now < to)) return [];
  const has = wanted.length ? `Trae algo que te falta: ${wanted.slice(0, 3).join(', ')}` : '';
  const out = [{ id: 'b:in', at: from, title: "Llegó Baro Ki'Teer", body: has || `Está en ${b.location}` }];
  if (to - now < 3 * HOUR) return [{ id: 'b:out', at: to, title: "Baro Ki'Teer se va pronto", body: `Le quedan ${span(to - now)}` }];
  return out;
}

const GOOD = /^Orokin (Catalyst|Reactor)|\bForma\b|Exilus|\b(Wraith|Vandal)\b/;
/** Invasiones y alertas con un premio que vale la pena o con una pieza que te falta (need: Set de uniqueName). */
export function rewardsDue(d, now, need = new Set()) {
  const pick = r => [...(r?.countedItems || []).map(x => ({ n: x.type || x.key, u: x.uniqueName })), ...(r?.items || []).map(n => ({ n: String(n) }))]
    .filter(x => x.n && (GOOD.test(x.n) || need.has(x.u)));
  const out = [];
  for (const i of d?.invasions || []) {
    if (i.completed) continue;
    const got = [...pick(i.attacker?.reward), ...pick(i.defender?.reward)];
    if (got.length) out.push({ id: 'r:' + i.id, at: Date.parse(i.activation), title: `Invasión: ${got.map(x => x.n).join(', ')}`, body: i.node });
  }
  for (const a of d?.alerts || []) {
    const left = Date.parse(a.expiry) - now;
    if (!(left > 5 * MIN) || Date.parse(a.activation) > now) continue;
    const got = pick(a.mission?.reward);
    if (got.length) out.push({ id: 'r:' + a.id, at: Date.parse(a.activation), title: `Alerta: ${got.map(x => x.n).join(', ')}`, body: `${a.mission.node} · termina en ${span(left)}` });
  }
  return out;
}

/** ¿Avisar de este precio? Solo al llegar a tu tope, y otra vez si baja más. Devuelve {fire, hit} (hit: último precio avisado). */
export function priceDue(price, target, hit) {
  if (price == null || !(target > 0)) return { fire: false, hit };
  if (price > target) return { fire: false, hit: null };
  return hit == null || price < hit ? { fire: true, hit: price } : { fire: false, hit };
}

/** Lo que queda de la Rutina poco antes de que se reinicie: el día, `hours` horas antes; la semana, un día antes. */
export function routineDue({ day = [], week = [] }, resets, now, hours = 2) {
  const out = [], text = l => l.slice(0, 3).map(t => t.n).join(' · ') + (l.length > 3 ? ' · …' : '');
  const add = (id, list, at, within) => {
    if (list.length && at - now > 0 && at - now <= within) out.push({ id, at, title: `La Rutina se reinicia en ${span(at - now)}`, body: `Te falta: ${text(list)}` });
  };
  add('t:day', day.filter(t => t.p !== 'sortie'), resets.day, hours * HOUR);
  add('t:sortie', day.filter(t => t.p === 'sortie'), resets.sortie, hours * HOUR);
  add('t:week', week, resets.week, 24 * HOUR);
  return out;
}

/** ¿Es hora de silencio? quiet: {on, from, to} en horas (puede cruzar la medianoche); pause: hasta cuándo está en pausa. */
export function isQuiet({ quiet, pause = 0 }, now) {
  if (pause > now) return true;
  if (!quiet?.on || quiet.from === quiet.to) return false;
  const h = new Date(now).getHours();
  return quiet.from < quiet.to ? h >= quiet.from && h < quiet.to : h >= quiet.from || h < quiet.to;
}

/** Quita lo ya avisado. sent: {id: at}. */
export function fresh(list, sent = {}) {
  const seen = new Set();
  return list.filter(x => {
    if (seen.has(x.id) || (sent[x.id] !== undefined && Math.abs(sent[x.id] - x.at) < 10 * MIN)) return false;
    seen.add(x.id);
    return true;
  });
}
/** Lo avisado, sin lo de hace más de 90 días (hay alertas e invasiones que duran semanas). */
export const prune = (sent, now) => Object.fromEntries(Object.entries(sent).filter(([, at]) => at > now - 90 * 24 * HOUR));
