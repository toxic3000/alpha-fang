// Tu perfil público de Warframe: encontrar tu ID y leer el perfil. Sin red ni pantalla (se prueba en tools/account.test.mjs).

export const WAIT = 12 * 3600e3;      // entre pedidos que salieron bien: Warframe bloquea a quien pide seguido
export const WAIT_FAIL = 3600e3;      // después de uno que falló

/** Tu ID de cuenta (24 letras y números). Sirve pegar solo el ID, toda la página de warframe.com o la línea del registro del juego. */
export function findId(text) {
  let s = String(text || '');
  try { s = decodeURIComponent(s); } catch { /* no venía con %XX */ }   // la cookie «user-info» viene así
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
    more: readMore(r, j?.Stats ?? r?.Stats),
  };
}

const n0 = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const has = v => v !== undefined && v !== null;
/** Los primeros de una lista de estadísticas, por la cuenta que diga «by». */
function top(list, by, keep, max = 5) {
  if (!Array.isArray(list)) return [];
  return list.filter(e => typeof e?.type === 'string' && n0(e[by]) > 0 && keep(e.type))
    .sort((a, b) => n0(b[by]) - n0(a[by])).slice(0, max).map(e => ({ u: e.type, n: n0(e[by]) }));
}
const isSuit = u => u.startsWith('/Lotus/Powersuits/') && !/EntratiMech|Archwing/i.test(u);

/** Lo demás que trae el perfil, todo opcional: si Warframe quita algo, esa parte no se muestra. */
export function readMore(r, st) {
  const more = {};
  if (typeof r?.GuildName === 'string' && r.GuildName.trim()) more.clan = { name: r.GuildName.replace(/[\ue000-\uf8ff]/g, '').trim(), tier: Number.isInteger(r.GuildTier) ? r.GuildTier : null };
  const aff = Array.isArray(r?.Affiliations) ? r.Affiliations : Array.isArray(r?.Syndicates) ? r.Syndicates : [];
  const syn = aff.filter(a => typeof a?.Tag === 'string').map(a => ({ tag: a.Tag, standing: n0(a.Standing), title: Number.isInteger(a.Title) ? a.Title : 0 }));
  if (syn.length) more.syn = syn;
  const ps = r?.PlayerSkills;
  if (ps && typeof ps === 'object') {
    const lv = k => Math.floor(n0(ps[k]));
    more.intr = {
      railjack: { engineering: lv('LPS_ENGINEERING'), gunnery: lv('LPS_GUNNERY'), piloting: lv('LPS_PILOTING'), tactical: lv('LPS_TACTICAL'), command: lv('LPS_COMMAND') },
      drifter: { riding: lv('LPS_DRIFT_RIDING'), combat: lv('LPS_DRIFT_COMBAT'), opportunity: lv('LPS_DRIFT_OPPORTUNITY'), endurance: lv('LPS_DRIFT_ENDURANCE') },
    };
  }
  if (Array.isArray(r?.Missions)) {
    const done = r.Missions.filter(m => typeof m?.Tag === 'string' && (!has(m.Completes) || n0(m.Completes) > 0));
    const of = tier => [...new Set(done.filter(m => (m.Tier || 0) === tier).map(m => m.Tag))], tags = of(0), steelTags = of(1);
    more.nodes = { done: tags.length, steel: steelTags.length, tags, steelTags };   // cuáles: no todos dan los mismos puntos de maestría
  }
  if (has(r?.DailyFocus)) more.focus = n0(r.DailyFocus);
  const created = n0(r?.Created?.$date?.$numberLong ?? r?.Created?.$date ?? r?.Created);
  if (created > 1e12) more.since = created;
  if (st && typeof st === 'object' && ['TimePlayedSec', 'MissionsCompleted', 'Weapons', 'Enemies'].some(k => k in st)) {
    const sum = (list, k) => (Array.isArray(list) ? list.reduce((s, e) => s + n0(e?.[k]), 0) : 0);
    more.stats = {
      secs: n0(st.TimePlayedSec), done: n0(st.MissionsCompleted), failed: n0(st.MissionsFailed), quit: n0(st.MissionsQuit),
      kills: sum(st.Enemies, 'kills'), deaths: n0(st.Deaths), revives: n0(st.ReviveCount), credits: n0(st.Income),
      pickups: n0(st.PickupCount), scans: sum(st.Scans, 'scans'), headshots: sum(st.Weapons, 'headshots'),
      suits: top(st.Weapons, 'equipTime', isSuit, 3),
      weapons: top(st.Weapons, 'kills', u => !u.startsWith('/Lotus/Powersuits/'), 5),
      abilities: top(st.Abilities, 'used', () => true, 3),
    };
  }
  return more;
}

/** Qué es algo con experiencia que no está en el Arsenal de la app, por su ruta. */
const KINDS = [
  ['necramech', /EntratiMech/i], ['kdrive', /Hoverboard/i], ['amp', /OperatorAmplifiers|Sentients\/OperatorAmplifiers|\/Amp\//i],
  ['kitgun', /SolarisUnited\/(Primary|Secondary)/i], ['zaw', /Ostron\/Melee\/ModularMelee|ModularMelee/i],
  ['moa', /MoaPets/i], ['hound', /ZanukaPets/i], ['kubrow', /KubrowPet|CatbrowPet|Kavat/i],
  ['plexus', /Railjack|CrewShip/i], ['parazon', /Parazon/i], ['archwing', /Archwing/i],
];
export function kindOf(u) { for (const [k, re] of KINDS) if (re.test(u)) return k; return 'other'; }
/** Un nombre legible a partir de la ruta (Warframe no da otro): «/Lotus/…/CatbrowPetPowerSuit» → «Catbrow Pet Power Suit». */
export function pathName(u) {
  const last = String(u).split('/').filter(Boolean).pop() || String(u);
  return last.replace(/(Ability|Weapon|PowerSuit|Suit)$/, '').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/_/g, ' ').trim() || last;
}
/** Lo que subiste de nivel y no está en el Arsenal, agrupado por tipo: {kind: [uniqueName…]}. */
export function outside(xp, known) {
  const g = {};
  for (const u of Object.keys(xp || {})) if (!known.has(u)) (g[kindOf(u)] ||= []).push(u);
  return g;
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
