// Los mods del catálogo, a partir de Mods.json de @wfcd/items, y qué reliquias salen hoy, según las tablas de botín. Sin pantalla ni red, para poder probarlo aparte.
// buildMods() sigue la misma lógica que build_mods() en tools/build_catalog.py: si cambias una, cambia la otra.

/** Formato del catálogo. Sube cuando cambia cómo se arma: así no se usa uno guardado por una versión vieja de la app. */
export const FORMAT = 4;

const MOD_TYPES = new Set(['Warframe Mod', 'Primary Mod', 'Shotgun Mod', 'Secondary Mod', 'Melee Mod', 'Stance Mod', 'Necramech Mod']);
// El juego trae copias internas de muchos mods, con otro rango y otro costo, que nadie puede tener. Se reconocen por su carpeta
// o están en esta lista. Se usan solo si no hay otra con ese nombre: varios Primed viven en la carpeta «Expert».
const COPY = /\/(Expert|Beginner|Intermediate)\//;
const COPIES = new Set(['/Lotus/Upgrades/Mods/Melee/WeaponMeleeDamageOnHeavyKillMod', '/Lotus/Upgrades/Mods/Nemesis/AvatarSentientArmourMod', '/Lotus/Upgrades/Tau/HealthPickupGivesArmourMax']);
const isCopy = u => COPY.test(u) || COPIES.has(u);
// Excepción: de estos dos la fuente solo trae la copia de principiante, con menos rango y efecto que el mod de verdad. Se corrigen
// a mano con la wiki (wiki.warframe.com/w/Maglev y /w/Quick_Thinking, leídas el 24-dic-2026) y se deja su nombre interno, que es
// el que usan las builds guardadas. Igual en tools/build_catalog.py; el efecto por rango está en tools/build_game_data.py.
export const WIKI_FIX = {
  '/Lotus/Upgrades/Mods/Warframe/Beginner/AvatarSlideBoostModBeginner': { d: 6, r: 5, st: '+30% Slide · -30% Friction' },
  '/Lotus/Upgrades/Mods/Warframe/Beginner/AvatarPowerToHealthOnDeathModBeginner': { d: 10, r: 5, st: 'Drains Energy to stop Lethal Damage with +240% Efficiency.' },
};

export function buildMods(raw) {
  const mods = raw.filter(m => MOD_TYPES.has(m.type) && m.baseDrain != null && !(m.name || '').includes('Riven')).map(m => {
    const stats = (m.levelStats || [{}]).at(-1)?.stats || [];
    return { u: m.uniqueName, n: m.name, ty: m.type, cn: m.compatName ?? null, pol: m.polarity || 'universal', d: m.baseDrain,
      r: m.fusionLimit || 0, ra: m.rarity, img: m.imageName, ex: !!m.isUtility, aug: !!m.isAugment, st: stats.join(' · ').replace(/<[^>]+>/g, ''), ...WIKI_FIX[m.uniqueName] };
  }).sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0) || isCopy(a.u) - isCopy(b.u) || b.r - a.r || a.u.includes('Beginner') - b.u.includes('Beginner'));
  const seen = new Set();
  return mods.filter(m => { const k = m.n + '|' + m.ty; return !seen.has(k) && seen.add(k); });
}

/* ---------- qué reliquias salen hoy ---------- */
// @wfcd/items va una rotación atrás en «está en la bóveda». Lo de hoy sale de las tablas de botín que publica Digital Extremes
// (missionRewards.json de WFCD/warframe-drop-data): una reliquia se consigue si alguna misión la da.
const RELIC = /^(\S+ \S+) Relic( \(\w+\))?$/, FARM = ['Lith', 'Meso', 'Neo', 'Axi'];
/** Lo justo de las tablas: { nombre de reliquia: [{ l: lugar, c: %, r }] }, los cuatro lugares con más probabilidad (uno por nodo). null si no sirven. */
export function dropPlaces(raw) {
  const by = new Map();
  for (const [planet, nodes] of Object.entries(raw?.missionRewards || {})) for (const [node, x] of Object.entries(nodes || {})) {
    const lists = Array.isArray(x?.rewards) ? { '': x.rewards } : x?.rewards || {}, name = node.replace(` (${x?.gameMode})`, '').replace(/ \(Caches\)$/, '');
    for (const [rot, list] of Object.entries(lists)) for (const w of Array.isArray(list) ? list : []) {
      const m = RELIC.exec(w.itemName || ''); if (!m) continue;
      const at = by.get(m[1]) || new Map(), key = `${planet}/${name} (${x.gameMode})`, old = at.get(key); by.set(m[1], at);
      if (!old || w.chance > old.c) at.set(key, { l: key + (rot ? `, Rotation ${rot}` : ''), c: Math.round((w.chance || 0) * 100) / 100, r: w.rarity || '', hard: +/Caches|Skirmish/.test(x.gameMode) });
    }
  }
  if (by.size < 20) return null;   // siempre hay más de 50: con tan pocas, la tabla llegó dañada y no se usa
  return Object.fromEntries([...by].map(([n, at]) => [n, [...at.values()].sort((a, b) => b.c - a.c || a.hard - b.hard).slice(0, 4).map(({ l, c, r }) => ({ l, c, r }))]));
}
/**
 * Pone en el catálogo lo que dicen las tablas (t: su fecha en ms, by: dropPlaces). Cambia la bóveda y los lugares de cada reliquia de misión,
 * la bóveda de cada Prime y de qué reliquias sale cada pieza: primero las que salen hoy. Requiem y Vanguard no salen en esas tablas: se quedan como vienen.
 */
export function applyDrops(cat, { t, by } = {}) {
  if (!by) return cat;
  const from = new Map();
  for (const r of cat.relics) {
    if (FARM.includes(r.e) || by[r.n]) { r.v = !by[r.n]; r.loc = by[r.n] || []; }
    for (const w of r.r) from.set(w.u, [...from.get(w.u) || [], { r, w }]);
  }
  const RAR = { C: 'Common', U: 'Uncommon', R: 'Rare' };
  for (const i of cat.items) {
    let some = 0, now = 0;
    for (const p of i.parts) {
      const l = p.res ? null : from.get(p.u) || from.get(p.u.replace(/Component$/, 'Blueprint')); if (!l) continue;
      some++; if (l.some(x => !x.r.v)) now++;
      const c = x => Math.max(...x.w.c), rest = (p.d || []).filter(d => !/ Relic$/.test(d.l));
      p.d = [...[...l].sort((a, b) => a.r.v - b.r.v || c(b) - c(a)).map(x => ({ l: x.r.n + ' Relic', c: c(x), r: RAR[x.w.ra] })), ...rest].slice(0, 12);
    }
    if (some && i.prime) i.vault = !now;
  }
  cat.drops = t;
  return cat;
}
/** Las tablas que ya trae puestas un catálogo, para pasarlas a otro. */
export const dropsOf = cat => ({ t: cat.drops || 0, by: Object.fromEntries(cat.relics.filter(r => !r.v).map(r => [r.n, r.loc || []])) });
