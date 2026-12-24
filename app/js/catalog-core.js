// Los mods del catálogo, a partir de Mods.json de @wfcd/items. Sin pantalla ni red, para poder probarlo aparte.
// Misma lógica que build_mods() en tools/build_catalog.py: si cambias una, cambia la otra.

/** Formato del catálogo. Sube cuando cambia cómo se arma: así no se usa uno guardado por una versión vieja de la app. */
export const FORMAT = 3;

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
