// Qué da una build completa: estadísticas de la Warframe o del arma con sus mods, arcanos, fragmentos, Riven y Helminth.
// Sin pantalla, sin red y sin guardar nada: entran objetos y salen objetos.
//
// D = makeData({ catalog, stats, modstats, arcanes, rivens, abilities, shards, helminth })   los json de app/data; se hace una vez
// b = la build de builds-core.js, más estos campos (los mismos que lleva build-share.js; todos opcionales):
//     rivens: { id: { weapon, pos: [{ k, v }], neg: { k, v } | null, rank, pol, name } }  y en la ranura mod: 'riven:id'
//             k = tag o slug de rivens.json; v = lo que muestra el juego a rango 8 (165 = 165 %, x1.45 = 1.45, 2.1 m = 2.1)
//     arcanes: [{ u, rank } | null]      shards: [{ id: 'crimson', tau, opt } | null] (opt = id del efecto o su número en opts)
//     helminth: { ability, slot }        cond: { idDeCondición: true | acumulaciones, combo, statuses, faction }
// opts = { on: igual que b.cond y gana, sets: { conjunto: piezas en el resto del equipo }, frame: resultado de frameStats }
//
// Resultados
//   buildStats(b, item, D, opts) → frameStats o weaponStats según el objeto
//   frameStats(b, item, D, opts) → { ok, kind: 'frame', rank, stats, ehp, abilities, extras, conditions, out, notes, gives }
//   weaponStats(b, item, D, opts) → { ok, kind: 'gun' | 'melee', stats, elements, attacks, modes, main, extras, conditions, out, notes }
//      ambos, sin datos: { ok: false, why }
//   stats[k] = { k, label, unit, base, final, parts: [{ u, n, v, how, stacks?, est? }] }   how: 'pct' suma al %, 'flat' se suma al final, 'mult' multiplica
//   conditions = [{ id, u, n, when, sec, max (null = sin tope), on, fx: [{ k, label, v, unit, max }] }]   apagadas mientras no estén en on o en b.cond
//   out = [{ u, n, text, why, at }]   at: renglones del texto del mod que se quedan fuera (sin at, todo)
//         es lo que NO entra en los números y por qué: hay que enseñarlo
//   modes[i] = { n, label, attacks: [índices], rate, avg, burst, sustained, procs, procsPerSecond, est }
//   attacks[i] = { n (inglés), label, kind, types: [{ t, base, v }], total, critChance, critMult, statusChance, multishot, avg, share, dots, … }
//   summary(resultado) → [{ k, label, v, unit, lower }]   para shareText y compareBuilds de build-share.js
// Piezas sueltas (las usan las dos de arriba y las pruebas)
//   modded(base, pct, flat)                  timeWith(base, velocidad)             armorCut(armadura) → 0..1
//   abilityCost(costo, eficiencia)           channelCost(gasto, eficiencia, duración)
//   combineElements(deMods, innatos) → [{ t, v }]     quantize(tipos, base) → tipos     critMultQuant(x)
//   critAverage(prob, mult)                  effectiveRate({ kind, rate, charge, reload })      comboTier(golpes)
//   setCount(builds, D) → { conjunto: piezas }        abilityValues(habilidad, stats, D, { sub, who }) → { energy, cool, vals, miss, note } | null
//   abilityPrice(habilidad de helminth.json, warframe, sub) → { v, kind: 'energy' | 'shield' | 'cool' } | null
//   rivenEffects(riven, tipo, D, rank) → [{ k, v, u }]
// Textos: TXT (español) y TXT_EN (para el diccionario de inglés). label, when y why salen de ahí.
//
// Fuentes: wiki.warframe.com, leída el 24-dic-2026: Damage/Calculation, Critical Hit, Status Effect, Fire Rate, Reload, Multishot, Melee,
// Melee Combo, Armor, Shield, Health, Ability Efficiency, Umbral Set, Archon Shard, Helminth, Coaction Drift/Aura Table, Primary Acuity,
// Condition Overload (Mechanic) y las páginas de los arcanos marcados. Lo que esas páginas no confirman lleva est: true.
import { findMod, indexMods, levelOf } from './builds-core.js';

export const TXT = {
  // estadísticas
  health: 'Salud', shield: 'Escudo', armor: 'Armadura', energy: 'Energía', sprintSpeed: 'Velocidad de carrera', strength: 'Fuerza de habilidad',
  strength4: 'Fuerza de la cuarta habilidad', duration: 'Duración de habilidad', efficiency: 'Eficiencia de habilidad', abilityRange: 'Alcance de habilidad',
  castingSpeed: 'Velocidad de lanzamiento', shieldRecharge: 'Recarga de escudo', shieldRechargeDelay: 'Demora de recarga de escudo', healthRegen: 'Salud por segundo',
  mobility: 'Movilidad', parkour: 'Velocidad de maniobras', slide: 'Deslizamiento', friction: 'Fricción', aimGlide: 'Planeo y agarre en pared',
  knockdownResist: 'Resistencia a derribos', knockdownRecovery: 'Recuperación de derribos', enemyRadar: 'Radar de enemigos', lootRadar: 'Radar de botín',
  damage: 'Daño', meleeDamage: 'Daño cuerpo a cuerpo', perStatus: 'Daño por cada estado del objetivo', heavyDamage: 'Daño del ataque pesado', multishot: 'Multidisparo', critChance: 'Probabilidad crítica',
  critDamage: 'Multiplicador crítico', critChanceCombo: 'Probabilidad crítica por combo', statusChance: 'Probabilidad de estado', statusChanceCombo: 'Probabilidad de estado por combo',
  statusDamage: 'Daño de estados', statusDuration: 'Duración de estados', fireRate: 'Cadencia', attackSpeed: 'Velocidad de ataque', reloadSpeed: 'Velocidad de recarga', reload: 'Recarga',
  magazine: 'Cargador', ammoMax: 'Munición máxima', ammoEfficiency: 'Eficiencia de munición', projectileSpeed: 'Velocidad del proyectil', recoil: 'Retroceso', accuracy: 'Precisión', zoom: 'Acercamiento',
  weakPointDamage: 'Daño a puntos débiles', weakPointCritChance: 'Crítico en puntos débiles', blastRange: 'Radio de explosión', punchThrough: 'Penetración', holsterReload: 'Recarga enfundada',
  finisherDamage: 'Daño de remate', slamDamage: 'Daño del golpe al suelo', heavyEfficiency: 'Eficiencia del ataque pesado', heavyWindUp: 'Preparación del ataque pesado', windUp: 'Preparación del ataque pesado',
  comboDuration: 'Duración del combo', initialCombo: 'Combo inicial', comboChance: 'Probabilidad de combo extra', slideCrit: 'Crítico al deslizarte', parryAngle: 'Ángulo de bloqueo', range: 'Alcance', faction: 'Daño a facción',
  impact: 'Impacto', puncture: 'Perforación', slash: 'Cortante', heat: 'Calor', cold: 'Frío', electricity: 'Electricidad', toxin: 'Toxina', blast: 'Explosión', radiation: 'Radiación', gas: 'Gas',
  magnetic: 'Magnético', viral: 'Viral', corrosive: 'Corrosivo', tau: 'Tau', void: 'Vacío', true: 'Verdadero',
  vsCorpus: 'Daño a Corpus', vsGrineer: 'Daño a Grineer', vsInfested: 'Daño a Infestados', vsMurmur: 'Daño al Murmullo', vsOrokin: 'Daño a Orokin', vsSentients: 'Daño a Conscientes', vsScaldra: 'Daño a Scaldra', vsTechrot: 'Daño a Techrot',
  // por qué algo no entra
  outText: 'Su efecto no se calcula; léelo en la carta.', outNoData: 'Los datos del juego no traen su efecto.', outOther: 'Afecta a otra parte de tu equipo.', outStance: 'Los multiplicadores de la postura no vienen en los datos.',
  outUnknown: 'No está en tu catálogo.', outLock: 'Otro mod bloquea esta estadística.', outNot: 'No funciona en esta Warframe.', outShard: 'Efecto que depende de la partida; no se suma.', outFormula: 'No hay una fuente de su fórmula exacta.',
  outBow: 'Los arcos no usan cargador: este efecto no les sirve.',
  // cuándo se activa
  wDefault: 'Cuando se cumple su condición', wAim: 'Al apuntar', wKill: 'Al eliminar', wMeleeKill: 'Al eliminar cuerpo a cuerpo', wWeak: 'Al dar en un punto débil', wWeakAim: 'Al apuntar y dar en un punto débil', wWeakKillAim: 'Al apuntar y eliminar en un punto débil', wWeakKill: 'Al eliminar en un punto débil', wHead: 'Al dar en la cabeza',
  wCast: 'Al lanzar una habilidad', wReload: 'Al recargar', wHit: 'Al golpear', wCrit: 'Al hacer un crítico', wStatus: 'Al aplicar un estado', wDamaged: 'Al recibir daño', wInvisible: 'Mientras eres invisible', wEquip: 'Al equipar el arma',
  wHealthOrb: 'Al tomar orbes de salud', wEnergyOrb: 'Al tomar orbes de energía', wMove: 'Tras una maniobra', wHeal: 'Al curar con habilidades', wShield: 'Con el escudo lleno', wOvershield: 'Con sobreescudo', wEnergy: 'Con 90 % o más de energía',
  wChannel: 'Por cada habilidad canalizada', wBuff: 'Por cada beneficio a un aliado', wFrozen: 'Al congelar enemigos', wFinisher: 'Al eliminar con un remate', wHeavyKill: 'Con un ataque pesado', wRoll: 'Al rodar', wLatch: 'Al agarrarte de una pared',
  wShieldBreak: 'Al perder el escudo', wArchgun: 'Al sacar el arma pesada', wBlastKill: 'Al eliminar con explosión', wHeatKill: 'Al eliminar enemigos con estado de calor', wDodge: 'Al esquivar', wLowHealth: 'Con poca salud', wOperator: 'Al usar una habilidad de Operador',
  // avisos
  nRank: 'A rangos intermedios la salud, el escudo, la armadura y la energía son una estimación: solo se conocen los valores a rango 0 y 30.', nPellets: 'Los datos no dicen cuántos proyectiles suelta este modo: se cuenta uno.',
  nShell: 'Si el arma recarga cartucho por cartucho, su recarga cambia con el cargador y aquí no se nota.', nMelee: 'El daño por segundo cuerpo a cuerpo no cuenta la postura: es una estimación con un golpe por ataque.',
  nStatus: 'El daño por cada estado cuenta para el golpe directo, no para explosiones.', nMulti: 'En algunos ataques de esta arma el daño por cada estado multiplica aparte, según el catálogo de la wiki.', nPart: 'En algunos ataques de esta arma el daño por cada estado usa otra base, según el catálogo de la wiki.',
  nEst: 'Lo marcado como estimación se suma con los mods, pero la wiki no lo confirma.', nIncarnon: 'Los modos Incarnon van sin las mejoras de evolución: no vienen en los datos.',
  nSpool: 'Es la cadencia ya acelerada.', nMag: 'El cargador se redondea al entero más cercano: es una estimación.', nCombo: 'El ataque pesado usa el combo que elijas.', nDrift: 'Coaction Drift ya va sumado en tus auras.', nAbility: 'Los datos no dicen qué partes de esta habilidad cambian con tus estadísticas.',
  noStats: 'Los datos del juego no traen las estadísticas de este objeto.',
};
export const TXT_EN = Object.fromEntries(Object.entries({
  health: 'Health', shield: 'Shield', armor: 'Armor', energy: 'Energy', sprintSpeed: 'Sprint Speed', strength: 'Ability Strength', strength4: 'Fourth ability strength', duration: 'Ability Duration', efficiency: 'Ability Efficiency', abilityRange: 'Ability Range',
  castingSpeed: 'Casting Speed', shieldRecharge: 'Shield Recharge', shieldRechargeDelay: 'Shield Recharge Delay', healthRegen: 'Health per second', mobility: 'Mobility', parkour: 'Parkour Velocity', slide: 'Slide', friction: 'Friction', aimGlide: 'Aim glide and wall latch',
  knockdownResist: 'Knockdown Resistance', knockdownRecovery: 'Knockdown Recovery', enemyRadar: 'Enemy Radar', lootRadar: 'Loot Radar', damage: 'Damage', meleeDamage: 'Melee Damage', perStatus: 'Damage per status on the target', heavyDamage: 'Heavy attack damage', multishot: 'Multishot',
  critChance: 'Critical Chance', critDamage: 'Critical Multiplier', critChanceCombo: 'Critical Chance per combo', statusChance: 'Status Chance', statusChanceCombo: 'Status Chance per combo', statusDamage: 'Status Damage', statusDuration: 'Status Duration', fireRate: 'Fire Rate', attackSpeed: 'Attack Speed',
  reloadSpeed: 'Reload Speed', reload: 'Reload', magazine: 'Magazine', ammoMax: 'Ammo Maximum', ammoEfficiency: 'Ammo Efficiency', projectileSpeed: 'Projectile Speed', recoil: 'Recoil', accuracy: 'Accuracy', zoom: 'Zoom', weakPointDamage: 'Weak Point Damage', weakPointCritChance: 'Weak Point Critical Chance',
  blastRange: 'Blast Radius', punchThrough: 'Punch Through', holsterReload: 'Holstered Reload', finisherDamage: 'Finisher Damage', slamDamage: 'Slam Damage', heavyEfficiency: 'Heavy Attack Efficiency', heavyWindUp: 'Heavy Attack Wind Up', windUp: 'Heavy Attack Wind Up', comboDuration: 'Combo Duration', initialCombo: 'Initial Combo',
  comboChance: 'Extra Combo Chance', slideCrit: 'Slide Critical Chance', parryAngle: 'Parry Angle', range: 'Range', faction: 'Faction Damage', impact: 'Impact', puncture: 'Puncture', slash: 'Slash', heat: 'Heat', cold: 'Cold', electricity: 'Electricity', toxin: 'Toxin', blast: 'Blast', radiation: 'Radiation', gas: 'Gas',
  magnetic: 'Magnetic', viral: 'Viral', corrosive: 'Corrosive', tau: 'Tau', void: 'Void', true: 'True', vsCorpus: 'Damage to Corpus', vsGrineer: 'Damage to Grineer', vsInfested: 'Damage to Infested', vsMurmur: 'Damage to The Murmur', vsOrokin: 'Damage to Orokin', vsSentients: 'Damage to Sentients', vsScaldra: 'Damage to Scaldra', vsTechrot: 'Damage to Techrot',
  outText: 'Its effect is not calculated; read it on the card.', outNoData: 'The game data does not include its effect.', outOther: 'It affects another part of your gear.', outStance: 'Stance multipliers are not in the data.', outUnknown: 'It is not in your catalog.', outLock: 'Another mod locks this stat.',
  outNot: 'It does not work on this Warframe.', outShard: 'Effect that depends on the mission; it is not added.', outFormula: 'There is no source for its exact formula.', outBow: 'Bows do not use a magazine: this effect does nothing on them.',
  wDefault: 'When its condition is met', wAim: 'When aiming', wKill: 'On kill', wMeleeKill: 'On melee kill', wWeak: 'On weak point hit', wWeakAim: 'On weak point hit while aiming', wWeakKillAim: 'On weak point kill while aiming', wWeakKill: 'On weak point kill', wHead: 'On headshot', wCast: 'On ability cast', wReload: 'On reload', wHit: 'On hit', wCrit: 'On critical hit', wStatus: 'On status effect', wDamaged: 'When damaged',
  wInvisible: 'While invisible', wEquip: 'On equip', wHealthOrb: 'On health orb pickup', wEnergyOrb: 'On energy orb pickup', wMove: 'After a parkour move', wHeal: 'When healing with abilities', wShield: 'With full shields', wOvershield: 'With overshields', wEnergy: 'At 90% energy or more', wChannel: 'Per channeled ability',
  wBuff: 'Per buff on an ally', wFrozen: 'When freezing enemies', wFinisher: 'On finisher kill', wHeavyKill: 'With a heavy attack', wRoll: 'On roll', wLatch: 'On wall latch', wShieldBreak: 'On shield break', wArchgun: 'On archgun equipped', wBlastKill: 'On blast kill', wHeatKill: 'On killing enemies affected by heat', wDodge: 'On dodge',
  wLowHealth: 'At low health', wOperator: 'On Operator ability',
  nRank: 'At in-between ranks, health, shield, armor and energy are an estimate: only the values at rank 0 and 30 are known.', nPellets: 'The data does not say how many projectiles this mode fires: one is counted.', nShell: 'If the weapon reloads shell by shell, its reload changes with the magazine and that is not shown here.',
  nMelee: 'Melee damage per second does not count the stance: it is an estimate with one hit per attack.', nStatus: 'Damage per status counts for the direct hit, not for explosions.', nMulti: 'In some attacks of this weapon, damage per status multiplies separately, according to the wiki catalog.', nPart: 'In some attacks of this weapon, damage per status uses a different base, according to the wiki catalog.', nEst: 'What is marked as an estimate is added to the mods, but the wiki does not confirm it.', nIncarnon: 'Incarnon modes do not include evolution perks: they are not in the data.',
  nSpool: 'This is the fully spooled fire rate.', nMag: 'The magazine is rounded to the nearest whole number: it is an estimate.', nCombo: 'The heavy attack uses the combo you choose.', nDrift: 'Coaction Drift is already added to your auras.', nAbility: 'The data does not say which parts of this ability change with your stats.', noStats: 'The game data does not include the stats of this item.',
}).map(([k, en]) => [TXT[k], en]));

/* ---------- fórmulas sueltas ---------- */
const sum = (list, f = x => x) => list.reduce((n, x) => n + f(x), 0);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const tidy = v => (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : 0);
/** base × (1 + suma de %) + lo fijo. Nunca baja de 0. */
export const modded = (base, pct = 0, flat = 0) => Math.max(0, base * (1 + pct)) + flat;
/** Recarga, carga y preparación: el tiempo se divide entre la velocidad, y no pasa de 10 veces el normal. */
export const timeWith = (base, speed = 0) => Math.min(base * 10, 1 + speed > 0 ? base / (1 + speed) : Infinity);
/** Parte del daño a la salud que quita la armadura de una Warframe: AR / (AR + 300). */
export const armorCut = armor => (armor > 0 ? armor / (armor + 300) : 0);
/** Costo de una habilidad: la eficiencia (1 = 100 %) cuenta hasta 175 %. */
export const abilityCost = (cost, efficiency) => cost * Math.max(2 - efficiency, .25);
/** Gasto por segundo de una habilidad canalizada. */
export const channelCost = (drain, efficiency, duration) => drain * Math.max((2 - efficiency) / duration, .25);
/** Combo: 2x a los 20 golpes y uno más cada 20, hasta 12x a los 220. */
export const comboTier = (hits, top = 12) => clamp(1 + Math.floor(hits / 20), 1, top);
export const critAverage = (chance, mult) => 1 + chance * (mult - 1);
/** El juego guarda el multiplicador crítico base en pasos de 32/4095. */
export const critMultQuant = x => clamp(Math.floor(x * 4095 / 32 + .5) * 32 / 4095, 0, 32);
/** Cada tipo de daño se redondea a treintaidosavos del daño base. */
export function quantize(types, base) {
  const step = base / 32;
  return step > 0 ? types.map(x => ({ ...x, v: Math.floor(x.v / step + .5 + 1e-9) * step })) : types;
}
const PAIR = { 'cold+heat': 'blast', 'electricity+heat': 'radiation', 'heat+toxin': 'gas', 'cold+toxin': 'viral', 'cold+electricity': 'magnetic', 'electricity+toxin': 'corrosive' };
const PRIMARY = ['heat', 'cold', 'electricity', 'toxin'];   // también el orden de los innatos cuando hay varios
const PHYSICAL = ['impact', 'puncture', 'slash'];
/** Elementos en el orden de las ranuras: se juntan de dos en dos; los innatos simples van al final y los ya combinados no se mezclan. */
export function combineElements(mods, innate = []) {
  const line = new Map(), out = new Map(), add = (m, t, v) => m.set(t, (m.get(t) || 0) + v);
  for (const e of mods) add(PRIMARY.includes(e.t) ? line : out, e.t, e.v);
  for (const e of [...innate].sort((a, b) => PRIMARY.indexOf(a.t) - PRIMARY.indexOf(b.t))) add(PRIMARY.includes(e.t) ? line : out, e.t, e.v);
  const q = [...line];
  for (let i = 0; i < q.length; i += 2) {
    const [t, v] = q[i], two = q[i + 1];
    if (two) add(out, PAIR[[t, two[0]].sort().join('+')], v + two[1]); else add(out, t, v);
  }
  return [...out].map(([t, v]) => ({ t, v }));
}
/** Disparos por segundo de verdad. kind: 'charge' carga y luego dispara, 'bow' carga y recarga, 'lanka' solo carga; si no, la cadencia. */
export function effectiveRate({ kind, rate, charge = 0, reload = 0 }) {
  const t = kind === 'bow' ? charge + reload : kind === 'lanka' ? charge : kind === 'charge' ? charge + (rate > 0 ? 1 / rate : 0) : 0;
  return t > 0 ? 1 / t : rate;
}

/* ---------- datos ---------- */
const enName = x => x?.en || x?.n || '';
export function makeData({ catalog, stats, modstats, arcanes, rivens, abilities, shards, helminth } = {}) {
  const mods = catalog?.mods || [], attrs = {};
  for (const [ty, { attributes }] of Object.entries(rivens?.types || {})) attrs[ty] = new Map(attributes.flatMap(a => [a.tag, a.slug, a.name].map(k => [k, a])));
  return { byU: indexMods(mods), stats: stats || {}, mods: modstats?.mods || {}, sets: modstats?.sets || {}, arcs: new Map((arcanes?.arcanes || []).map(a => [a.u, a])), attrs,
    frames: abilities?.frames || {}, shards: shards?.colors || {}, helminth: new Map((helminth?.abilities || []).map(a => [a.n.toLowerCase(), a])) };
}
const RIVEN = 'riven:';
const isRiven = s => typeof s?.mod === 'string' && s.mod.startsWith(RIVEN);
const rivenOf = (b, s) => { const k = s.mod.slice(RIVEN.length); return b.rivens && Object.hasOwn(b.rivens, k) ? b.rivens[k] : null; };
/** Piezas de cada conjunto entre varias builds: el del propio equipo se cuenta solo, aquí va el resto. */
export function setCount(builds, D) {
  const n = {};
  for (const b of builds || []) for (const s of b?.slots || []) { const k = !isRiven(s) && D.mods[findMod(D.byU, s.mod)?.u]?.set; if (k) n[k] = (n[k] || 0) + 1; }
  return n;
}

/* ---------- qué da cada cosa ---------- */
const FRAME = new Set(['health', 'shield', 'armor', 'energy', 'sprintSpeed', 'strength', 'strength4', 'duration', 'efficiency', 'abilityRange', 'castingSpeed', 'shieldRecharge', 'shieldRechargeDelay', 'healthRegen', 'mobility', 'parkour', 'slide', 'friction', 'aimGlide',
  'knockdownResist', 'knockdownRecovery', 'enemyRadar', 'lootRadar']);
const UNIT = { health: 'n', shield: 'n', armor: 'n', energy: 'n', sprintSpeed: 'n', healthRegen: 'n', enemyRadar: 'm', lootRadar: 'm', critDamage: 'x', multishot: 'n', fireRate: 'n', attackSpeed: 'n', magazine: 'n', reload: 's', windUp: 's', comboDuration: 's', range: 'm', punchThrough: 'm', initialCombo: 'n', damage: 'n', faction: 'x' };
const VS = { grineer: 'vsGrineer', corpus: 'vsCorpus', infested: 'vsInfested', murmur: 'vsMurmur', orokin: 'vsOrokin', sentients: 'vsSentients', scaldra: 'vsScaldra', techrot: 'vsTechrot' };
// Efectos de otro equipo aunque su nombre parezca del arma (el texto del mod lo dice).
const ELSEWHERE = { 'Combo Fury': ['reloadSpeed'], 'Calculated Victory': ['shieldRechargeDelay'] };
const NO_FIRE_RATE = /^Semi-(Rifle|Pistol|Shotgun) Cannonade$/;   // wiki Fire Rate: bloquean la cadencia, para bien y para mal
const WHEN = [[/^On (Primary Weapon )?Kill|On Kill or/i, 'wKill'], [/^On Melee Kill|Melee Kills/i, 'wMeleeKill'], [/^On Weak ?Point Kill/i, 'wWeakKill'], [/^On Weak ?Point/i, 'wWeak'], [/^On Headshot/i, 'wHead'], [/^On Ability C(ast|old)/i, 'wCast'], [/^On Reload/i, 'wReload'],
  [/^On Critical/i, 'wCrit'], [/^On .*Status Effect/i, 'wStatus'], [/^(On|When) Damaged/i, 'wDamaged'], [/^While invisible|Player Invisible/i, 'wInvisible'], [/^On Equip/i, 'wEquip'], [/^On Health Pickup/i, 'wHealthOrb'], [/^On Finisher/i, 'wFinisher'], [/^On Roll/i, 'wRoll'], [/^On Dodge/i, 'wDodge'],
  [/^On Low Health|^At Less than/i, 'wLowHealth'], [/^On Wall Latch/i, 'wLatch'], [/^On Shield Break/i, 'wShieldBreak'], [/^On Archgun/i, 'wArchgun'], [/^While Overshields/i, 'wOvershield'], [/^While Buffing/i, 'wBuff'], [/^On Enemy Frozen/i, 'wFrozen'], [/^On Operator/i, 'wOperator'], [/^On Shotgun kill/i, 'wKill'],
  [/^(On |ON )?(\d+ )?hits?/i, 'wHit'], [/^While Shields/i, 'wShield']];
const whenOf = (text, aim) => { const w = WHEN.find(([re]) => String(text).split('\n').some(l => re.test(l)))?.[1]; return w ? (aim && TXT[w + 'Aim'] ? w + 'Aim' : w) : aim ? 'wAim' : 'wDefault'; };

// Líneas del texto que los datos no traen como número y aquí sí se entienden. Cada regla da una lista de efectos.
const N = '([+-]?[\\d.]+)', L = (re, f) => [new RegExp('^' + re), f], p = x => +x / 100;
const CLASS = { Rifle: { gear: 'primary', not: 'Shotgun', est: true }, Shotgun: { gear: 'primary', t: 'Shotgun' }, 'Sniper Rifle': { gear: 'primary', t: 'Sniper' }, Pistol: { gear: 'secondary' } };
const LINES = [
  L(N + '% Critical Chance stacks with Combo Multiplier', m => [{ k: 'critChanceCombo', v: p(m[1]) }]),
  L(N + '% Status Chance per Combo Multiplier', m => [{ k: 'statusChanceCombo', v: p(m[1]) }]),
  L(N + '% Melee Damage per Status Type', m => [{ k: 'perStatus', v: p(m[1]) }]),
  L(N + '% Direct Damage per Status Type affecting the target for ([\\d.]+)s\\. Stacks up to (\\d+)x', m => [{ k: 'perStatus', v: p(m[1]), cond: true, sec: +m[2], stacks: +m[3], when: 'wKill' }]),
  L(N + '% Melee Damage on Heavy Attack$', m => [{ k: 'heavyDamage', v: p(m[1]) }]),
  L(N + '% Weak Point Critical Chance\\. Multishot cannot be modified', m => [{ k: 'weakPointCritChance', v: p(m[1]) }, { k: 'multishot', lock: true }]),
  L('Squad (?:gains|receives) ' + N + '% Maximum Health', m => [{ k: 'health', v: p(m[1]) }]),
  L('Squad receives ' + N + '% Armor', m => [{ k: 'armor', v: p(m[1]), est: true }]),
  L('Squad receives ' + N + '% Sprint Speed', m => [{ k: 'sprintSpeed', v: p(m[1]) }]),
  L('Squad receives ' + N + '% Melee Damage', m => [{ k: 'meleeDamage', v: p(m[1]), gear: 'melee' }]),
  L('Squad receives ' + N + '% (Rifle|Shotgun|Sniper Rifle|Pistol) Damage', m => [{ k: 'damage', v: p(m[1]), ...CLASS[m[2]] }]),
  L('Squad Receives ' + N + '% Status Chance', m => [{ k: 'statusChance', v: p(m[1]), gear: 'all', est: true }]),
  L('Squad receives ' + N + '% Weak Point Critical Chance', m => [{ k: 'weakPointCritChance', v: p(m[1]), gear: 'all', est: true }]),
  L('Squad receives ' + N + '% Heavy Attack Wind Up Speed and ' + N + 's Melee Combo Duration', m => [{ k: 'heavyWindUp', v: p(m[1]), gear: 'melee' }, { k: 'comboDuration', v: +m[2], u: 's', gear: 'melee' }]),
  L('Squad begins the mission with ' + N + ' Initial Combo', m => [{ k: 'initialCombo', v: +m[1], u: 'n', gear: 'melee' }]),
  L('You lose ' + N + 's Melee Combo Duration', m => [{ k: 'comboDuration', v: -m[1], u: 's', gear: 'melee', fixed: true }]),
  L('You lose ' + N + '% Ability Strength', m => [{ k: 'strength', v: -p(m[1]), fixed: true }]),
  L('Squadmates gain ', () => []),
  L('On Status Effect with Weapon: Squad increases personal Ability Strength by ' + N + '% for (\\d+)s', m => [{ k: 'strength', v: p(m[1]), cond: true, sec: +m[2], when: 'wStatus' }]),
  L('Restoring health with abilities grants ' + N + '% Ability Strength for (\\d+)s', m => [{ k: 'strength', v: p(m[1]), cond: true, sec: +m[2], when: 'wHeal' }]),
  L(N + '% Ability Strength for your 4th Ability', m => [{ k: 'strength4', v: p(m[1]) }]),
  L('Health Orbs grant ' + N + ' Armor, stacking up to (\\d+)x', m => [{ k: 'armor', v: +m[1], u: 'n', cond: true, stacks: +m[2], when: 'wHealthOrb', est: true }]),
  L(N + ' Armor and ' + N + ' Health Regen for (\\d+)s after parkour move', m => [{ k: 'armor', v: +m[1], u: 'n', cond: true, sec: +m[3], when: 'wMove', est: true }, { k: 'healthRegen', v: +m[2], u: 'n', cond: true, sec: +m[3], when: 'wMove' }]),
  L('x' + N + ' Max Shield Capacity', m => [{ k: 'shield', v: +m[1], u: 'x' }]),
  L(N + '% Energy$', m => [{ k: 'energy', v: p(m[1]) }]),
  L(N + ' (Health|Shield Capacity|Energy)$', m => [{ k: { H: 'health', S: 'shield', E: 'energy' }[m[2][0]], v: +m[1], u: 'n', est: true }]),
  L(N + ' Health Regen/s', m => [{ k: 'healthRegen', v: +m[1], u: 'n' }]),
];
// Cómo escribe el juego cada estadística: el mismo reparto que tools/build_game_data.py. Una línea solo es de un efecto si coinciden número y nombre.
const LABEL = { damage: ['Damage'], meleeDamage: ['Melee Damage'], multishot: ['Multishot'], critChance: ['Critical Chance'], critDamage: ['Critical Damage'], statusChance: ['Status Chance'], statusDuration: ['Status Duration'], statusDamage: ['Status Damage'], fireRate: ['Fire Rate'], attackSpeed: ['Attack Speed'],
  reloadSpeed: ['Reload Speed'], magazine: ['Magazine Capacity'], ammoMax: ['Ammo Maximum'], projectileSpeed: ['Projectile Speed'], recoil: ['Weapon Recoil'], accuracy: ['Accuracy'], zoom: ['Zoom'], weakPointDamage: ['Weak Point Damage'], weakPointCritChance: ['Weak Point Critical Chance'], blastRange: ['Blast Range'],
  finisherDamage: ['Finisher Damage'], heavyEfficiency: ['Heavy Attack Efficiency'], heavyWindUp: ['Heavy Attack Wind Up Speed'], slamDamage: ['Slam Attack Damage'], comboDuration: ['Combo Duration'], initialCombo: ['Initial Combo'], range: ['Range', 'Melee Range'], punchThrough: ['Punch Through'], health: ['Health'],
  shield: ['Shield Capacity'], armor: ['Armor'], energy: ['Energy Max'], shieldRecharge: ['Shield Recharge'], shieldRechargeDelay: ['Shield Recharge Delay'], sprintSpeed: ['Sprint Speed'], strength: ['Ability Strength'], duration: ['Ability Duration'], abilityRange: ['Ability Range'], efficiency: ['Ability Efficiency'],
  castingSpeed: ['Casting Speed'], mobility: ['Mobility'], enemyRadar: ['Enemy Radar'], lootRadar: ['Loot Radar'], parkour: ['to Parkour Velocity', 'Parkour Velocity'], aimGlide: ['Aim Glide/Wall Latch Duration'], slide: ['Slide'], friction: ['Friction'], holsterReload: ['Magazine Reloaded/s when Holstered'],
  knockdownResist: ['Chance to Resist Knockdown'], knockdownRecovery: ['Faster Knockdown Recovery'], tau: ['Tau Damage'], ...Object.fromEntries(['impact', 'puncture', 'slash', 'heat', 'cold', 'electricity', 'toxin', 'blast', 'radiation', 'gas', 'magnetic', 'viral', 'corrosive'].map(t => [t, [t[0].toUpperCase() + t.slice(1)]])),
  ...Object.fromEntries(Object.entries(VS).map(([t, k]) => [k, ['Damage to ' + t[0].toUpperCase() + t.slice(1)]])) };
/** ¿Ese renglón es el de ese efecto? f.v ya al rango. «+1 'Purity'» no es «+100 %». */
function isLine(line, k, v, u) {
  const m = line.match(/^[x+-]?([\d.]+)(%|m|s)? (.+)$/); if (!m || (u === '%') !== (m[2] === '%') || !near4(Math.abs(v), m[2] === '%' ? m[1] / 100 : +m[1])) return false;
  return !!LABEL[k]?.some(l => m[3].startsWith(l) && !/^[ /][A-Z]/.test(m[3].slice(l.length)));
}
const near4 = (a, b) => Math.abs(a - b) < 1e-4;
/** Mod → efectos ya con su rango y conjunto, y las líneas que se quedan sin calcular. */
function modEffects(m, rank, D, sets) {
  const s = D.mods[m.u], r = clamp(rank ?? m.r ?? 0, 0, m.r ?? 0);
  if (!s?.r) return { fx: [], lines: null };
  const text = s.r[r] ?? s.r.at(-1), n = s.set ? sets[s.set] || 1 : 0, plus = 1 + (n > 1 ? s.setBonus?.[Math.min(n - 2, s.setBonus.length - 1)] || 0 : 0), at = v => (Array.isArray(v) ? v[r] ?? v.at(-1) : v);
  const all = text.split('\n'), raw = s.fx || [], where = raw.map(() => null), lines = [], more = [];
  let head = null;   // «On Weak Point Hit:» vale para lo que sigue, hasta el próximo encabezado
  all.forEach((line, i) => {
    if (/:$/.test(line)) { head = line; return; }
    let hit = null; for (const [re, f] of LINES) { const x = line.match(re); if (x) { hit = f(x); break; } }
    if (hit) { for (const e of hit) if (e.lock || !raw.some(o => o.k === e.k && Math.abs(at(o.v) - e.v) < 1e-9 && !e.cond && !o.cond)) more.push({ u: '%', ...e, line: i }); }
    const j = raw.findIndex((f, j) => !where[j] && isLine(line, f.k, at(f.v), f.u)); if (j >= 0) where[j] = { line: i, head }; else if (!hit) lines.push(i);
  });
  const fx = raw.map((f, j) => ({ ...f, v: f.u === 'x' ? (at(f.v) - 1) * plus : at(f.v) * plus, u: f.u === 'x' ? '%' : f.u, sec: at(f.sec), ...(where[j] ? { line: where[j].line } : {}), when: f.cond && whenOf(where[j]?.head || text, f.aim) }));
  // Un efecto partido en renglones («+100% Multishot / -180% Accuracy for 2s. Stacks up to 4x.») se acumula entero: wiki Split Flights, «multiple stacks in one shot». Su total no está publicado.
  fx.forEach((f, j) => { const n = fx[j + 1]; if (f.cond && !f.sec && !f.stacks && n?.sec && n.stacks && n.line === f.line + 1) Object.assign(f, { sec: n.sec, stacks: n.stacks, est: true }); });
  // Dos disparadores en un mismo mod (acertar y eliminar) son dos interruptores; el que se acumula se queda con el nombre del mod.
  const whens = [...new Set(fx.filter(f => f.cond).map(f => f.when))]; if (whens.length > 1) { const main = fx.find(f => f.cond && f.stacks)?.when ?? whens[0]; for (const f of fx) if (f.cond && f.when !== main) f.id = `${f.when}:${m.u.split('/').pop()}`; }
  return { fx: [...fx, ...more], lines, all };
}

// Riven: slug de rivens.json → estadística. Lo que no está aquí se lista aparte.
const RV = { cold_damage: 'cold', electric_damage: 'electricity', heat_damage: 'heat', toxin_damage: 'toxin', impact_damage: 'impact', puncture_damage: 'puncture', slash_damage: 'slash', blast: 'blast', corrosive: 'corrosive', gas: 'gas', magnetic: 'magnetic', radiation: 'radiation', viral: 'viral',
  critical_chance: 'critChance', critical_damage: 'critDamage', 'base_damage_/_melee_damage': 'damage', 'fire_rate_/_attack_speed': 'fireRate', magazine_capacity: 'magazine', multishot: 'multishot', projectile_speed: 'projectileSpeed', punch_through: 'punchThrough', reload_speed: 'reloadSpeed', status_chance: 'statusChance',
  status_duration: 'statusDuration', status_damage: 'statusDamage', recoil: 'recoil', zoom: 'zoom', ammo_maximum: 'ammoMax', ammo_efficiency: 'ammoEfficiency', weak_point_damage: 'weakPointDamage', weak_point_critical_chance: 'weakPointCritChance', magazine_reloaded_s_when_holstered: 'holsterReload', damage_vs_corpus: 'vsCorpus', damage_vs_grineer: 'vsGrineer',
  damage_vs_infested: 'vsInfested', damage_to_orokin: 'vsOrokin', damage_to_scaldra: 'vsScaldra', damage_to_techrot: 'vsTechrot', combo_duration: 'comboDuration', range: 'range', finisher_damage: 'finisherDamage', slam_attack_damage: 'slamDamage', heavy_attack_wind_up_speed: 'heavyWindUp', melee_damage_on_heavy_attack: 'heavyDamage',
  critical_chance_on_slide_attack: 'slideCrit', chance_to_gain_combo_count: 'comboChance', chance_to_gain_extra_combo_count: 'comboChance', channeling_efficiency: 'heavyEfficiency', channeling_damage: 'initialCombo', parry_angle: 'parryAngle' };
/** Riven → efectos a ese rango. El signo lo pone el lado (bueno o malo), y entre varios elementos el último de la carta va primero (wiki Damage). */
export function rivenEffects(riven, type, D, rank = null) {
  const attrs = D.attrs[type] || new Map(), scale = (clamp(rank ?? riven?.rank ?? 8, 0, 8) + 1) / 9, melee = type === 'melee' || type === 'zaw';
  const one = (x, good) => {
    const a = x && attrs.get(x.k), v = Number(x?.v); if (!a || !Number.isFinite(v)) return x ? [{ k: null, text: String(x.k) }] : [];
    const k = RV[a.slug]; if (!k) return [{ k: null, text: a.name }];
    const raw = a.unit === 'multiply' ? (Math.abs(v) < 5 ? v - 1 : v / 100) : a.unit === 'percent' ? v / 100 : v, sign = (good ? 1 : -1) * (a.lowerIsBetter ? -1 : 1);
    const e = { k, v: sign * Math.abs(raw) * scale, u: a.unit === 'm' ? 'm' : a.unit === 's' ? 's' : a.unit === 'flat' ? 'n' : '%' };
    return [k === 'critChance' && melee ? { ...e, heavy: 2 } : k === 'fireRate' && !melee ? { ...e, bow: 2, bowEst: true } : e];
  };
  const list = [...(riven?.pos || []).flatMap(x => one(x, true)), ...one(riven?.neg, false)], el = list.filter(e => PRIMARY.includes(e.k)).reverse();
  return [...list.filter(e => !PRIMARY.includes(e.k)), ...el];
}

// Arcanos que se entienden: [a qué se aplica, [[estadística, texto que sigue al número, extras]], cuándo]. ok = la wiki confirma cómo se suma.
const own = null, A = (gear, fx, when, o = {}) => ({ gear, fx, when, ...o });
const DMG = 'Damage', ARC = {
  'Arcane Acceleration': A('primary', [['fireRate', 'Fire Rate', { not: 'Shotgun' }]], 'wCrit'), 'Arcane Tempo': A('primary', [['fireRate', 'Fire Rate', { t: 'Shotgun' }]], 'wCrit'), 'Arcane Velocity': A('secondary', [['fireRate', 'Fire Rate']], 'wCrit'),
  'Arcane Momentum': A('primary', [['reloadSpeed', 'Reload Speed', { t: 'Sniper' }]], 'wCrit'), 'Arcane Strike': A('melee', [['attackSpeed', 'Attack Speed']], 'wHit'), 'Arcane Fury': A('melee', [['meleeDamage', 'Melee Damage']], 'wCrit'),
  'Arcane Blade Charger': A('melee', [['meleeDamage', 'Melee Damage']], 'wKill'), 'Arcane Primary Charger': A('primary', [['damage', 'Primary Weapon Damage']], 'wMeleeKill'), 'Arcane Rage': A('primary', [['damage', DMG]], 'wHead'), 'Arcane Rise': A('primary', [['damage', DMG]], 'wReload'),
  'Arcane Awakening': A('secondary', [['damage', DMG]], 'wReload'), 'Arcane Precision': A('secondary', [['damage', DMG]], 'wWeak'), 'Arcane Arachne': A('guns', [['damage', DMG]], 'wLatch'),
  'Arcane Avenger': A('all', [['critChance', 'Critical Chance', { abs: true }]], 'wDamaged', { ok: 1 }), 'Arcane Hot Shot': A('all', [['critChance', 'weapon Critical Chance']], 'wCast', { ok: 1, max: 50 }),
  'Arcane Crepuscular': A('frame', [['strength', 'Ability Strength'], ['critDamage', 'x Final Critical Damage', { gear: 'all', abs: true, u: 'x' }]], 'wInvisible', { ok: 1 }),
  'Arcane Guardian': A('frame', [['armor', ' Armor', { u: 'n' }]], 'wDamaged'), 'Arcane Reaper': A('frame', [['armor', ' Armor', { u: 'n' }], ['healthRegen', ' Health Regen', { u: 'n' }]], 'wMeleeKill'), 'Arcane Tanker': A('frame', [['armor', ' Armor', { u: 'n' }]], 'wArchgun'),
  'Arcane Ultimatum': A('frame', [['armor', ' Armor', { u: 'n' }]], 'wFinisher'), 'Arcane Blessing': A('frame', [['health', ' Max Health', { u: 'n' }]], 'wHealthOrb'), 'Arcane Intention': A('frame', [['health', ' Max Health', { u: 'n' }]], 'wChannel', { max: 4 }),
  'Arcane Concentration': A('frame', [['duration', 'Ability Duration']], 'wCast'), 'Arcane Ice Storm': A('frame', [['strength', 'Ability Strength'], ['duration', 'Ability Duration']], 'wFrozen'), 'Molt Augmented': A('frame', [['strength', 'Ability Strength']], 'wKill', { ok: 1 }),
  'Molt Efficiency': A('frame', [['duration', 'Ability Duration']], 'wShield', { max: 6 }), 'Molt Vigor': A('frame', [['strength', 'Ability Strength']], 'wOperator'), 'Arcane Power Ramp': A('frame', [['strength', 'Ability Strength']], 'wCast', { max: 4 }),
  'Primary Merciless': A(own, [['damage', DMG], ['reloadSpeed', 'Reload Speed', { always: true }]], 'wKill', { ok: 1 }), 'Secondary Merciless': A(own, [['damage', DMG], ['reloadSpeed', 'Reload Speed', { always: true }]], 'wKill', { ok: 1 }),
  'Primary Deadhead': A(own, [['damage', DMG], ['recoil', 'Weapon Recoil', { always: true }]], 'wWeakKill', { ok: 1 }), 'Secondary Deadhead': A(own, [['damage', DMG], ['recoil', 'Weapon Recoil', { always: true }]], 'wWeakKill', { ok: 1 }),
  'Primary Dexterity': A(own, [['damage', DMG]], 'wMeleeKill'), 'Secondary Dexterity': A(own, [['damage', DMG]], 'wMeleeKill'), 'Cascadia Flare': A(own, [['damage', DMG]], 'wStatus', { cap: /up to ([\d.]+)%/ }),
  'Cascadia Accuracy': A(own, [['weakPointCritChance', 'Critical Chance']], 'wRoll'), 'Cascadia Overcharge': A(own, [['critChance', 'Critical Chance']], 'wOvershield'), 'Conjunction Voltage': A(own, [['reloadSpeed', 'Reload Speed'], ['multishot', 'Multishot']], 'wStatus'),
  'Fractalized Reset': A(own, [['reloadSpeed', 'Reload Speed']], 'wCast'), 'Longbow Sharpshot': A(own, [['damage', 'damage']], 'wWeak'), 'Shotgun Vendetta': A(own, [['multishot', 'Multishot'], ['reloadSpeed', 'Reload Speed']], 'wKill'),
  'Primary Blight': A(own, [['critDamage', 'Critical Damage'], ['multishot', 'Multishot']], 'wStatus'), 'Primary Frostbite': A(own, [['critDamage', 'Critical Damage'], ['multishot', 'Multishot']], 'wStatus'), 'Primary Crux': A(own, [['statusChance', 'Status Chance'], ['ammoEfficiency', 'Ammo Efficiency']], 'wWeak', { ok: 1 }),
  'Primary Darkshot': A(own, [['critChance', 'Critical Chance']], 'wInvisible'), 'Secondary Kinship': A(own, [['critChance', 'Critical Chance']], 'wBuff', { ok: 1, max: null }), 'Melee Exposure': A(own, [['corrosive', 'Corrosive Damage']], 'wCast', { cap: /up to ([\d.]+)%/ }),
  'Melee Assimilation': A(own, [['heavyDamage', 'Melee Damage on Heavy Attack']], 'wShieldBreak'), 'Melee Animosity': A(own, [['critChance', 'Critical Chance', { only: 'heavy' }]], 'wHit', { ok: 1, cap: /up to ([\d.]+)%/ }),
  'Melee Crescendo': A(own, [['initialCombo', ' Initial Combo', { u: 'n' }]], 'wFinisher', { ok: 1, max: null }), 'Secondary Enervate': A(own, [['critChance', '%', { abs: true, by: true }]], 'wHit', { ok: 1, max: null }),
};
// Estos dependen de otra estadística: se resuelven aparte.
const LINKED = new Set(['Arcane Bellicose', 'Arcane Battery', 'Arcane Persistence', 'Melee Doughty', 'Melee Retaliation', 'Primary Bulwark', 'Primary Overcharge']);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function arcaneEffects(a, rank) {
  const text = a.r?.[rank] ?? a.r?.at(-1) ?? '', rule = ARC[a.n]; if (!rule) return null;
  const st = text.match(/(?:up to|Maximum) (\d+)x/i), out = [];
  for (const [k, label, o = {}] of rule.fx) {
    const x = o.by ? text.match(/by ([\d.]+)%/) : text.match(new RegExp('([+-]?[\\d.,]+)' + (/^x? /.test(label) ? '' : '% ') + escRe(label))); if (!x) continue;
    const v = +x[1].replace(/,/g, ''), cap = rule.cap && text.match(rule.cap), max = 'max' in rule ? rule.max : cap ? Math.round(cap[1] / v) : st ? +st[1] : 1, { always, by, ...rest } = o;
    out.push({ gear: rule.gear, k, v: o.u ? v : v / 100, u: '%', cond: !always, stacks: always ? 1 : max, when: rule.when, est: !rule.ok, ...rest });
  }
  return out;
}

/* ---------- juntar todo ---------- */
/** Junta los efectos, separa los condicionales y lleva la cuenta de lo que queda fuera. */
function collector(b, opts) {
  const on = { ...(opts.frame?.on || {}), ...(b.cond || {}), ...(opts.on || {}) }, conds = new Map(), fx = [], out = [], notes = new Set();
  const stacksOn = (id, max) => { const v = on[id]; return v === true ? max ?? 1 : typeof v === 'number' && v > 0 ? Math.min(v, max ?? 999) : 0; };
  return { on, fx, out, notes, conds, stacksOn,
    skip: (src, why, text = null, at = null) => { out.push({ u: src.u, n: src.n, text, why: TXT[why], ...(at ? { at } : {}) }); },
    /** Una condición por mod: prenderla enciende todos sus efectos con las mismas acumulaciones. */
    add(src, e) {
      if (!e.cond) { fx.push({ ...e, src }); return; }
      const id = e.id || src.u, max = e.stacks === undefined ? 1 : Array.isArray(e.stacks) ? e.stacks.at(-1) : e.stacks, old = conds.get(id);
      const c = old || { id, u: src.u, n: src.n, when: TXT[e.when || 'wDefault'], sec: e.sec ?? null, max, on: 0, fx: [] };
      if (old && c.max !== null && (max === null || max > c.max)) c.max = max; c.sec ??= e.sec ?? null;
      c.fx.push({ k: e.k, label: TXT[e.k], v: e.v, unit: e.u, max, ...(e.est ? { est: true } : {}) }); c.on = stacksOn(id, c.max); conds.set(id, c);
      const n = stacksOn(id, max); if (n) fx.push({ ...e, v: e.v * n, stacks: n, src });
    } };
}
/** Mods, Rivens y conjuntos de la build. keep(e, nombre) dice si el efecto es para este objeto: true, false o el motivo por el que no. */
function readMods(b, D, opts, C, keep) {
  const sets = setCount([b], D); for (const [k, n] of Object.entries(opts.sets || opts.frame?.sets || {})) sets[k] = (sets[k] || 0) + n;
  const slots = b.slots || [], names = slots.map(s => (isRiven(s) ? '' : enName(findMod(D.byU, s.mod)))), drift = names.includes('Coaction Drift');
  // La postura, el aura y Exilus no llevan elementos: el orden que importa es el de las ranuras de mod.
  slots.forEach((s, slot) => {
    if (!s.mod) return;
    if (isRiven(s)) {
      const r = rivenOf(b, s), src = { u: s.mod, n: r?.name || 'Riven' }; if (!r) { C.skip(src, 'outUnknown'); return; }
      for (const e of rivenEffects(r, opts.rivenType, D, s.rank)) { if (!e.k) { C.skip(src, 'outText', e.text); continue; } const ok = keep(e, ''); if (ok === true) C.add(src, { ...e, slot }); else C.skip(src, ok || 'outOther', TXT[e.k]); }
      return;
    }
    const m = findMod(D.byU, s.mod), src = { u: s.mod, n: m?.n || s.mod }; if (!m) { C.skip(src, 'outUnknown'); return; }
    if (m.ty === 'Stance Mod') { C.skip(src, 'outStance'); return; }
    const { fx, lines, all } = modEffects(m, s.rank, D, sets), aura = m.cn === 'AURA', en = enName(m);
    if (!lines) { C.skip(src, 'outNoData', m.st || null); return; }
    const other = new Map(), say = at => at.map(i => all[i]).join('\n');
    for (const e of fx) {
      const x = aura && drift && !e.fixed && e.v ? { ...e, v: e.v * 1.15 ** 2 } : e, ok = keep(x, en);   // Coaction Drift: +15 % para el escuadrón y otro +15 % para ti
      if (ok === true) C.add(src, { ...x, slot }); else { const why = ok || 'outOther'; if (!other.has(why)) other.set(why, new Set()); if (e.line != null) other.get(why).add(e.line); }
    }
    if (en === 'Coaction Drift') C.notes.add('nDrift');
    // Solo los renglones que no entraron: lo que sí se sumó no se repite aquí.
    for (const [why, at] of other) { const l = [...at].sort((x, y) => x - y); C.skip(src, why, l.length ? say(l) : all.join('\n'), l.length ? l : null); }
    if (lines.length && en !== 'Coaction Drift') C.skip(src, 'outText', say(lines), lines);
  });
  // Bonos de conjunto que se entienden, contando las piezas de todo el equipo. Los de cuerpo a cuerpo se suman en el arma, no en la Warframe.
  const piece = u => slots.some(s => !isRiven(s) && D.mods[findMod(D.byU, s.mod)?.u]?.set === u);
  for (const [u, n] of Object.entries(sets)) {
    const set = D.sets[u], text = set?.r?.[Math.min(n, set.r.length) - 1] || '', src = { u, n: set?.n || u };
    if (!text || /^Enhance mods/.test(text)) continue;
    const g = text.match(/^([\d.]+)% Melee Critical Chance per Combo/), nira = text.match(/^Increase damage from Slam Attacks by \+([\d.]+)%/);
    const e = g ? { k: 'critChanceCombo', v: p(g[1]), u: '%', gear: 'melee' } : nira ? { k: 'slamDamage', v: p(nira[1]), u: '%', gear: 'melee', est: true } : null;
    if (e && !opts.isFrame && keep(e, '') === true) C.add(src, e); else if (piece(u)) C.skip(src, e ? 'outOther' : 'outText', text);
  }
}
const partOf = (e, how) => ({ u: e.src.u, n: e.src.n, v: tidy(e.v), how, ...(e.stacks > 1 ? { stacks: e.stacks } : {}), ...(e.est ? { est: true } : {}) });
const stat = (k, base, final, parts, unit = UNIT[k] || '%') => ({ k, label: TXT[k], unit, base: tidy(base), final: tidy(final), parts });
const finish = C => ({ conditions: [...C.conds.values()], out: C.out, notes: [...C.notes].map(k => TXT[k]) });

/* ---------- Warframe, compañero, Archwing y Necramech ---------- */
const SHARD_GEAR = { frame: 'frame', primary: 'primary', secondary: 'secondary', melee: 'melee' };
export function frameStats(b, item, D, opts = {}) {
  const base = D.stats.frames?.[item.u], pet = D.stats.companions?.[item.u], from = base || pet; if (!from) return { ok: false, why: TXT.noStats };
  const C = collector(b, opts), rank = Math.min(30, levelOf(b, item)), who = enName(item).replace(/ (Prime|Umbra)$/, '');
  const route = e => (e.gear && e.gear !== 'frame' ? 'give' : FRAME.has(e.k) ? true : false);
  // Lo que es para las armas no se suma aquí: se entrega en gives y lo recibe weaponStats con opts.frame.
  const weapon = [], add = C.add; C.add = (src, e) => (route(e) === 'give' ? void weapon.push({ ...e, src }) : add(src, e));
  readMods(b, D, { ...opts, isFrame: true }, C, e => route(e) !== false);
  const linked = {};
  for (const a of b.arcanes || []) {
    if (!a?.u) continue;
    const x = D.arcs.get(a.u), src = { u: a.u, n: x?.n || a.u }; if (!x) { C.skip(src, 'outUnknown'); continue; }
    const r = clamp(a.rank ?? x.max, 0, x.max), text = (x.r?.[r] ?? x.r?.at(-1) ?? '').replace(/\n?\+1 Arcane Revive/, ''), en = x.en || x.n;
    if (LINKED.has(en) && !/^(Primary|Melee)/.test(en)) { linked[en] = { src, text }; continue; }
    const fx = arcaneEffects({ ...x, n: en }, r); if (!fx?.length || fx.some(e => e.gear === own)) { C.skip(src, en === 'Arcane Expertise' ? 'outFormula' : 'outText', text); continue; }
    for (const e of fx) C.add(src, e);
  }
  const shards = (b.shards || []).slice(0, 5).filter(s => s?.id != null), late = [];
  for (const s of shards) {
    const c = D.shards[s.id], f = c && (c.fx[s.opt] || c.fx.find(x => x.id === s.opt)), src = { u: `shard:${s.id}`, n: c?.n || String(s.id) }; if (!c) { C.skip(src, 'outUnknown'); continue; } if (!f) continue;
    if (!f.k) { C.skip(src, 'outShard', f.es); continue; }
    if (f.not?.includes(who)) { C.skip(src, 'outNot', f.es); continue; }
    let v = s.tau ? f.tau : f.v; const max = f.cond ? Math.round((s.tau ? f.maxTau : f.max) / v) : 1;
    if (f.per) v += (s.tau ? f.per.tau : f.per.v) * shards.filter(o => f.per.colors.includes(o.id)).length;
    const e = { k: f.k, v, u: f.flat ? 'n' : '%', gear: SHARD_GEAR[f.gear], cond: !!f.cond, stacks: max, when: { blastHealth: 'wBlastKill', heatCrit: 'wHeatKill' }[f.id], id: f.cond ? `shard:${s.id}:${f.id}` : undefined, est: !!f.per, src };
    if (f.energyOver) late.push([e, f.energyOver]); else C.add(src, e);
  }
  const stats = {}, of = k => C.fx.filter(e => e.k === k), lerp = k => from[k] + ((from.r30?.[k] ?? from[k]) - from[k]) * rank / 30;
  if (from.r30 && rank > 0 && rank < 30) C.notes.add('nRank');
  const build = (k, start, { cap = Infinity, extra = [] } = {}) => {
    const all = [...of(k), ...extra], pct = all.filter(e => e.u === '%'), flat = all.filter(e => e.u !== '%' && e.u !== 'x'), mult = all.filter(e => e.u === 'x');
    const v = mult.reduce((n, e) => n * e.v, modded(start, sum(pct, e => e.v), sum(flat, e => e.v)));
    return stats[k] = stat(k, start, Math.min(cap, Math.max(0, v)), [...pct.map(e => partOf(e, 'pct')), ...flat.map(e => partOf(e, 'flat')), ...mult.map(e => partOf(e, 'mult'))]);
  };
  for (const k of ['health', 'armor']) build(k, lerp(k));
  // Bellicose: salud máxima ÷ 250 × lo que da por rango, redondeado y con tope (wiki Arcane Bellicose). Battery: energía por cada punto de armadura.
  const bel = linked['Arcane Bellicose'], bat = linked['Arcane Battery'], per = linked['Arcane Persistence'], extra = {};
  if (bel) { const [, v, h, top] = bel.text.match(/([\d.]+)% .*every (\d+) Max Health up to ([\d.]+)%/) || []; if (v) extra.strength = [{ k: 'strength', v: Math.min(+top, Math.round(stats.health.final / h * v)) / 100, u: '%', src: bel.src }]; }
  if (bat) { const [, v, top] = bat.text.match(/([\d.]+) maximum Energy per Armor point, up to (\d+)/) || []; if (v) extra.energy = [{ k: 'energy', v: Math.min(+top, stats.armor.final * v), u: 'n', src: bat.src }]; }
  if (per) { extra.shield = [{ k: 'shield', v: 0, u: 'x', src: per.src }]; C.skip(per.src, 'outText', per.text.replace(/^Remove all Shields\. /, '')); }
  build('shield', lerp('shield'), { extra: extra.shield }); build('energy', lerp('energy'), { extra: extra.energy });
  if (base) {
    if (from.sprint) build('sprintSpeed', from.sprint);
    for (const k of ['strength', 'duration', 'abilityRange']) build(k, 1, { extra: extra[k] });
    build('efficiency', 1, { cap: 1.75 }); stats.efficiency.raw = tidy(1 + sum(of('efficiency'), e => e.v));
  }
  for (const [e, top] of late) weapon.push({ ...e, v: e.v * (stats.energy.final > top ? 2 : 1) });
  const health = stats.health.final, armor = stats.armor.final, shield = stats.shield.final;
  // El escudo de una Warframe ya reduce el daño a la mitad y no usa la armadura (wiki Shield).
  const ehp = { cut: tidy(armorCut(armor)), health: tidy(health / (1 - armorCut(armor))), shield: base ? tidy(shield * 2) : shield }; ehp.total = tidy(ehp.health + ehp.shield);
  const shown = new Set(Object.keys(stats)), extras = [...new Set(C.fx.map(e => e.k))].filter(k => !shown.has(k)).map(k => { const l = of(k); return stat(k, 0, sum(l, e => e.v), l.map(e => partOf(e, l[0].u === '%' ? 'pct' : 'flat')), l[0].u === '%' ? '%' : l[0].u === 'm' ? 'm' : 'n'); });
  if (C.fx.some(e => e.est)) C.notes.add('nEst');
  const four = sum(of('strength4'), e => e.v), list = (D.frames[item.u]?.abilities || []).map((a, i) => {
    const sub = b.helminth?.ability != null && b.helminth.slot === i ? b.helminth.ability : null, st = i === 3 && four ? { ...stats, strength: { ...stats.strength, final: stats.strength.final + four } } : stats, r = abilityValues(sub ?? a.n, st, D, { sub: !!sub, who });
    return { slot: i, n: sub ?? a.n, sub: !!sub, ...(sub ? { over: a.n } : {}), ...(r || { energy: null, vals: null, note: TXT.nAbility, noteEn: TXT_EN[TXT.nAbility] }) };
  });
  // Las condiciones de lo que va a las armas se prenden en el arma; aquí solo se avisa de cuáles son.
  return { ok: true, kind: 'frame', rank, stats, ehp, abilities: list, extras, ...finish(C), gives: weapon, sets: setCount([b], D), on: C.on };
}
/** Lo que cuesta: energía, escudo (Hildryn) o segundos de espera (wiki Helminth: en Hildryn, 10 veces en escudo; en Lavos, sin energía y 10 s de espera). null = no se sabe. */
export function abilityPrice(a, who, sub) {
  if (sub && a.cool) return { v: a.cool, kind: 'cool' };
  if (sub && who === 'Lavos') return { v: 10, kind: 'cool' };
  const v = sub ? a.subEnergy ?? a.energy : a.energy; if (!v) return null;
  return sub && who === 'Hildryn' ? { v: v * 10, kind: 'shield' } : { v, kind: !sub && a.shield ? 'shield' : 'energy' };
}
/** Valores de una habilidad con las estadísticas de la build. Solo hay datos de las que Helminth puede integrar (y de esas mismas en su Warframe). */
export function abilityValues(name, stats, D, { sub = false, who = '' } = {}) {
  const a = D.helminth.get(String(name).toLowerCase()); if (!a) return null;
  const by = { s: stats.strength?.final ?? 1, d: stats.duration?.final ?? 1, r: stats.abilityRange?.final ?? 1 }, eff = stats.efficiency?.final ?? 1;
  const vals = a.vals.map(x => { const base = sub && x.sub !== undefined ? x.sub : x.v, cap = (sub && x.subCap) || x.cap, from = x.from || 0; if (base == null) return null;
    const v = x.k === 'c' ? channelCost(base, eff, by.d) : from + (base - from) * by[x.k];   // from: Nourish suma 1 + 0.6 × fuerza, no 1.6 × fuerza
    return { n: x.n, en: x.en, by: x.k, unit: x.u, base, v: tidy(Math.min(cap ?? Infinity, v)), ...(cap ? { cap } : {}) }; }).filter(Boolean);
  const cost = abilityPrice(a, who, sub), [note, noteEn] = sub ? [a.note, a.noteEn] : [a.own, a.ownEn];
  return { energy: cost && cost.kind !== 'cool' ? { base: cost.v, v: tidy(abilityCost(cost.v, eff)), ...(cost.kind === 'shield' ? { shield: true } : {}) } : null, ...(cost?.kind === 'cool' ? { cool: cost.v } : {}), vals, ...(a.miss ? { miss: a.miss, missEn: a.missEn } : {}), ...(note ? { note, noteEn } : {}), ...(sub && a.buff ? { buff: true } : {}) };
}

/* ---------- armas ---------- */
const gearOf = item => (['primary', 'secondary', 'melee'].includes(item.c) ? item.c : item.t === 'Arch-Melee' ? 'archmelee' : item.t === 'Arch-Gun' ? 'archgun' : 'other');
const reaches = (e, gear, t) => (e.gear === gear || (e.gear === 'all' && ['primary', 'secondary', 'melee'].includes(gear)) || (e.gear === 'guns' && ['primary', 'secondary'].includes(gear))) && (!e.t || e.t === t) && (!e.not || e.not !== t);
const DOT = { slash: .35, heat: .5, electricity: .5, toxin: .5, gas: .5 }, TICKS = 6;
const stem = n => n.replace(/\b(Normal Attack|Radial Attack|AoE|Explosion|Impact|Projectile|Detonation|\(direct hit\)|Direct Hit|Contact)\b|\(direct hit\)/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();
// Nombres de ataque de los datos, en español. Los que faltan salen como los trae el juego.
const ATTACK = { 'Normal Attack': 'Ataque normal', 'Slam Attack': 'Golpe al suelo', 'Heavy Slam Attack': 'Golpe pesado al suelo', 'Heavy Attack': 'Ataque pesado', 'Incarnon Form': 'Forma Incarnon', 'Incarnon Form AoE': 'Forma Incarnon: explosión', 'Incarnon Form Radial Attack': 'Forma Incarnon: explosión',
  'Incarnon Form Charged Shot': 'Forma Incarnon: disparo cargado', 'Charged Shot': 'Disparo cargado', 'Charged Shot AoE': 'Disparo cargado: explosión', 'Charged Shot Explosion': 'Disparo cargado: explosión', 'Uncharged Shot': 'Disparo sin cargar', 'Quick Shot': 'Disparo rápido', 'Quick Shot AoE': 'Disparo rápido: explosión',
  'Alt-Fire': 'Disparo alterno', 'Alt-Fire AoE': 'Disparo alterno: explosión', 'Alt-Fire Explosion': 'Disparo alterno: explosión', 'Radial Attack': 'Explosión', Explosion: 'Explosión', AoE: 'Explosión', Auto: 'Automático', 'Full Auto Mode': 'Modo automático', 'Semi-Auto': 'Semiautomático', 'Semi-Auto Mode': 'Modo semiautomático', Semi: 'Semiautomático', 'Fully Spooled': 'Cadencia máxima',
  Burst: 'Ráfaga', 'Burst Shot': 'Ráfaga', 'Burst Mode': 'Modo ráfaga', Throw: 'Lanzamiento', 'Throw Bounce Explosion': 'Lanzamiento: explosión al rebotar', 'Throw Recall Explosion': 'Lanzamiento: explosión al llamarla', 'Charged Throw': 'Lanzamiento cargado', 'Charged Throw Bounce Explosion': 'Lanzamiento cargado: explosión al rebotar',
  'Charged Throw Recall Explosion': 'Lanzamiento cargado: explosión al llamarla', 'Projectile Impact': 'Impacto del proyectil', 'Projectile Explosion': 'Explosión del proyectil', 'Grenade Impact': 'Impacto de la granada', 'Grenade Explosion': 'Explosión de la granada', 'Grenade Detonation': 'Detonación de la granada', 'Rocket Impact': 'Impacto del cohete',
  'Rocket Explosion': 'Explosión del cohete', Beam: 'Rayo', Buckshot: 'Perdigones', 'Single Pellet': 'Un perdigón', 'Spear Throw': 'Lanzamiento de lanza', 'Spear Throw Impact': 'Lanzamiento de lanza: impacto', 'Spear Throw Explosion': 'Lanzamiento de lanza: explosión', 'Ranged Attack': 'Ataque a distancia', Primary: 'Disparo principal', 'Poison Cloud': 'Nube tóxica' };
for (const [en, es] of Object.entries(ATTACK)) TXT_EN[es] ??= en;
// Daño por cada estado (wiki Condition Overload (Mechanic), «Attack Catalog», 24-dic-2026). Lo que no está aquí se suma al daño, como dice esa página.
// CO_MULT: ataques donde multiplica aparte. CO_PART: donde suma, pero sobre otra base (0.5 = la mitad; 0 = no cuenta).
export const CO_MULT = { Aeolak: 'Normal Attack|Alt-Fire', Alternox: 'Normal Attack', 'Alternox Prime': 'Normal Attack', 'Arca Plasmor': 'Normal Attack', 'Tenet Arca Plasmor': 'Normal Attack', Basmu: 'Auto', Battacor: 'Normal Attack', Bubonico: 'Auto|Burst', Buzlok: 'Normal Attack|Beacon', Cedo: 'Alt-Fire Glaive', 'Cedo Prime': 'Alt-Fire Glaive',
  'Coda Bassocyst': 'Normal Attack', 'Coda Hema': 'Normal Attack', 'Mutalist Cernos': 'Uncharged Shot', Cinta: 'Quick Shot|Charged Shot|Perfect Shot', Dread: 'Incarnon Form Charged Shot', Exergis: 'Normal Attack', Felarx: 'Normal Attack|Incarnon Form', Fulmin: 'Semi-Auto Mode', Harpak: 'Harpoon', Hema: 'Normal Attack', Javlok: 'Projectile Impact',
  Latron: 'Incarnon Form', 'Latron Prime': 'Incarnon Form', Miter: 'Incarnon Form', Nataruk: 'Charged Shot|Perfect Shot', Nunchasa: 'Alt-Fire', Paracyst: 'Infested Harpoon', Paris: 'Incarnon Form Charged Shot', 'Paris Prime': 'Incarnon Form Charged Shot', Phantasma: 'Cluster Bombs Impact', 'Phantasma Prime': 'Cluster Bombs Impact', Quellor: 'Alt-Fire',
  Scourge: 'Spear Throw Impact', 'Scourge Prime': 'Spear Throw', Shedu: 'Normal Attack', Stahlta: 'Auto|Alt-Fire', Steflos: 'Normal Attack', 'Steflos Prime': 'Normal Attack', 'Tenet Envoy': 'Grenade Impact', Torid: 'Grenade Impact', Trumna: 'Grenade Impact',
  'Akarius Prime': 'Rocket Impact', Aegrit: 'Direct Hit', Angstrum: 'Incarnon Form', 'Prisma Angstrum': 'Incarnon Form', 'Ballistica Prime': 'Incarnon Form', Catabolyst: 'Partial Reload Impact|Reload From Empty Impact', Cyanex: 'Projectile Impact|Burst Mode', Epitaph: 'Charged Shot|Uncharged Direct Hit', Kunai: 'Incarnon Form', 'Mk1-Kunai': 'Incarnon Form',
  'Tenet Plinx': 'Alt-Fire', Seer: 'Normal Attack', 'Kuva Seer': 'Projectile Impact', Sepulcrum: 'Primary-Fire|Lock-On Mode', 'Tenet Diplos': 'Lock-on Mode', 'Tenet Spirex': 'Slug Impact', Zakti: 'Dart Impact', 'Zakti Prime': 'Normal Attack', Zymos: 'Homing Spore Contact',
  Arbucep: '1st Attack|2nd Attack|3rd Attack|4th Attack|5th Attack|6th Attack', 'Kuva Ayanga': 'Grenade Impact', 'Corvas Prime': 'Uncharged Shot|Charged Shot', Grattler: 'Projectile Impact', 'Larkspur Prime': 'Alt-Fire Projectile Impact', Mandonel: 'Horizontal Spread', Velocitus: 'Uncharged Shot|Charged Shot',
  'Burst Laser': 'Normal Attack', 'Prisma Burst Laser': 'Normal Attack', 'Burst Laser Prime': 'Normal Attack', Cryotra: 'Direct Hit', Helstrum: 'Normal Attack', 'Prime Laser Rifle': 'Normal Attack', 'Laser Rifle': 'Normal Attack', Multron: 'Projectile Impact', Vulklok: 'Normal Attack',
  Nepheri: 'Fireballs', Syam: 'First Shockwave|Second Shockwave', Corufell: 'Charged Projectile', 'Tenet Grigori': 'Energy Disk', Verdilac: 'Energy Wave' };
export const CO_PART = { Acceltra: { 'Rocket Impact': .743 }, Cernos: { 'Charged Shot': .5 }, 'Cernos Prime': { 'Charged Horizontal/Vertical Shot': .5 }, 'Rakta Cernos': { 'Charged Shot': .5 }, 'Mutalist Cernos': { 'Charged Shot': .5 }, 'Coda Bassocyst': { 'Alt-Fire': 0 }, 'Daikyu Prime': { 'Charged Shot': .5 }, Drakgoon: { 'Charged Shot': .57 }, 'Kuva Drakgoon': { 'Charged Shot': .5 },
  Dread: { 'Charged Shot': .5 }, Evensong: { 'Charged Shot': .65 }, Lanka: { 'Charged Shot': .38 }, Miter: { 'Charged Shot': .4 }, Paris: { 'Charged Shot': .5 }, 'Paris Prime': { 'Charged Shot': .5 }, 'Mk1-Paris': { 'Charged Shot': .5 }, Zarr: { 'Cannon Mode Cluster Bomb Contact': 1.67 }, 'Kuva Zarr': { 'Cannon Mode Cluster Bomb Contact': 3.33 },
  Ballistica: { 'Charged Shot': .25 }, 'Ballistica Prime': { 'Charged Shot': .5 }, 'Rakta Ballistica': { 'Charged Shot': .25 }, Castanas: { 'Mid-Flight Detonation': 0 }, 'Sancti Castanas': { 'Mid-Flight Detonation': 0 }, Kulstar: { 'Cluster Bombs': 2.57 }, Sonicor: { 'Projectile Impact': 0 },
  Stropha: { 'Ranged Attack': .25 }, Edun: { 'Polearm Throw': .25 }, 'Argo & Vel': { 'Heavy Attack Glaive': .33 }, Innodem: { 'Dagger Projectile': 2 }, 'Arum Spinosa': { 'First Heavy Attack - Toxic Spines': .2, 'Second Heavy Attack - Toxic Spines': .1 }, 'Quassus Prime': { 'First Heavy Attack - Ethereal Daggers': .4, 'Second Heavy Attack - Ethereal Daggers': .2 }, Zenistar: { 'Disc Impact': 10.4 } };
const own1 = (o, k) => (Object.hasOwn(o, k) ? o[k] : null);
const coOf = (weapon, attack) => ({ mult: !!own1(CO_MULT, weapon)?.split('|').includes(attack), part: own1(own1(CO_PART, weapon) || {}, attack) ?? 1 });
export function weaponStats(b, item, D, opts = {}) {
  const W0 = D.stats.weapons?.[item.u], W = { ...W0, attacks: (W0?.attacks || []).filter(a => a.d) }; if (!W0?.damage || !W.attacks.length) return { ok: false, why: TXT.noStats };
  const gear = gearOf(item), melee = W.comboDuration != null || gear === 'melee' || gear === 'archmelee', C = collector(b, opts), rivenType = W.riven, F = opts.frame, on = C.on;
  readMods(b, D, { ...opts, rivenType }, C, (e, n) => (ELSEWHERE[n]?.includes(e.k) ? 'outOther' : FRAME.has(e.k) ? 'outOther' : e.gear && !reaches(e, gear, item.t) ? 'outOther' : true));
  for (const e of F?.gives || []) if (reaches(e, gear, item.t)) C.add(e.src, e);
  const linked = {};
  for (const a of b.arcanes || []) {
    if (!a?.u) continue;
    const x = D.arcs.get(a.u), src = { u: a.u, n: x?.n || a.u }; if (!x) { C.skip(src, 'outUnknown'); continue; }
    const r = clamp(a.rank ?? x.max, 0, x.max), text = x.r?.[r] ?? x.r?.at(-1) ?? '', en = x.en || x.n; if (LINKED.has(en)) { linked[en] = { src, text }; continue; }
    const fx = arcaneEffects({ ...x, n: en }, r); if (!fx?.length || fx.some(e => e.gear !== own)) { C.skip(src, 'outText', text); continue; }
    for (const e of fx) C.add(src, e);
    const rest = { Deadhead: /.*Headshot Multiplier/, Dexterity: /.*Combo Duration/ }[en.split(' ')[1]]?.exec(text)?.[0]; if (rest) C.skip(src, /Combo/.test(rest) ? 'outOther' : 'outText', rest);
  }
  // Arcanos que miran a la Warframe: hace falta opts.frame.
  const link = (en, e) => { const l = linked[en]; if (!l) return; if (!F?.ok) { C.skip(l.src, 'outOther', l.text); return; } const x = e(l.text, F.stats); if (x) C.add(l.src, x); };
  link('Primary Bulwark', (t, s) => { const m = t.match(/\+([\d.]+)% damage .* past ([\d,]+), .*\+([\d.]+)%/); return m && { k: 'damage', v: Math.min(p(m[3]), Math.max(0, s.armor.final - +m[2].replace(/,/g, '')) * p(m[1])), u: '%', est: true }; });
  link('Primary Overcharge', (t, s) => { const m = t.match(/Gain ([\d.]+)% of Max Energy as Multishot, capped at ([\d.]+)%/); return m && { k: 'multishot', v: Math.min(p(m[2]), p(s.energy.final * p(m[1]))), u: '%', cond: true, when: 'wEnergy', est: true }; });
  link('Melee Retaliation', (t, s) => { const m = t.match(/Gain ([\d.]+)% Melee Damage for every (\d+) current Shields, up to ([\d.]+)%/); return m && { k: 'meleeDamage', v: Math.min(p(m[3]), Math.floor(s.shield.final / m[2]) * p(m[1])), u: '%', cond: true, when: 'wShield' }; });

  const isBow = item.t === 'Bow', lock = new Set(C.fx.filter(e => e.lock).map(e => e.k)), names = (b.slots || []).map(s => enName(findMod(D.byU, s.mod)));
  if (names.some(n => NO_FIRE_RATE.test(n))) lock.add('fireRate');
  if (isBow) lock.add('magazine');   // wiki Ammo: los mods de cargador no afectan a los arcos
  for (const e of C.fx) if (isBow && e.bow && !e.isBow) { e.v *= e.bow; e.isBow = true; if (e.bowEst) e.est = true; }
  const alias = { attackSpeed: 'fireRate', meleeDamage: 'damage' };
  C.fx = C.fx.filter(e => { const k = alias[e.k] || e.k; if (e.lock) return false; if (!lock.has(k)) return true; C.skip(e.src, k === 'magazine' ? 'outBow' : 'outLock', TXT[e.k]); return false; });
  const pick = (k, ctx = '') => C.fx.filter(e => (alias[e.k] || e.k) === k && (!e.only || e.only === ctx)), total = l => sum(l, e => e.v), pct = l => l.filter(e => e.u === '%' && !e.abs), flat = l => l.filter(e => e.u !== '%' || e.abs);
  const parts = l => l.map(e => partOf(e, e.u === '%' && !e.abs ? 'pct' : 'flat'));

  /* combo, facción y estados del objetivo */
  const init = total(pick('initialCombo')), topCombo = /^Venka Prime$/.test(enName(item)) ? 13 : 12, combo = melee ? clamp(Number(on.combo) || 1, comboTier(init, topCombo), topCombo) : 1, statuses = clamp(Number(on.statuses) || 0, 0, 20);
  const vs = VS[String(on.faction || '').toLowerCase()], facFx = vs ? pick(vs) : [], faction = 1 + total(facFx);

  /* lo que comparten todos los ataques */
  const dmgFx = pick('damage'), perFx = pick('perStatus').map(e => ({ ...e, v: e.v * statuses })).filter(e => e.v), statusDmg = 1 + total(pick('statusDamage')), statusTime = 1 + total(pick('statusDuration'));
  const ccFx = pick('critChance'), ccCombo = pick('critChanceCombo').map(e => ({ ...e, v: e.v * (combo - 1) })), cdFx = pick('critDamage'), scFx = pick('statusChance'), scCombo = pick('statusChanceCombo').map(e => ({ ...e, v: e.v * (combo - 1) }));
  const msFx = pick('multishot'), rateFx = pick('fireRate'), rateUp = total(rateFx), order = C.fx.filter(e => PRIMARY.includes(e.k) || (PAIR_OUT.has(e.k) && e.u === '%')).map((e, i) => ({ e, i })).sort((x, y) => (x.e.slot ?? 99) - (y.e.slot ?? 99) || x.i - y.i).map(x => x.e);
  const elem = t => total(order.filter(e => e.k === t)), reload = W.reload ? timeWith(W.reload, total(pick('reloadSpeed'))) : 0;
  const magUp = total(pct(pick('magazine'))), magazine = W.magazine ? (isBow || W.magazine === 1 && W.trigger === 'Charge' ? W.magazine : Math.max(1, Math.round(W.magazine * (1 + magUp)))) : null;
  if (magazine && magazine !== W.magazine * (1 + magUp) && !isBow) C.notes.add('nMag');

  const typesOf = d => { const base = sum(Object.values(d)); // wiki Damage/Calculation: los físicos suben lo suyo; cada elemento es un % de todo el daño base
    const phys = PHYSICAL.filter(t => d[t]).map(t => ({ t, v: d[t] * (1 + total(pick(t))) })), innate = Object.entries(d).filter(([t]) => !PHYSICAL.includes(t)).map(([t, v]) => ({ t, v }));
    return quantize([...phys, ...combineElements(order.map(e => ({ t: e.k, v: e.v * base })), innate)], base).filter(x => x.v > 0); };
  const near = (x, y, e = .02) => Math.abs(x - y) <= e, sameTypes = d => { const k = Object.keys(d); return k.length === Object.keys(W.damage).length && k.every(t => near(d[t], W.damage[t] ?? NaN, .06)); };
  // damage y total a veces suman el golpe y la explosión: solo se usan (por sus decimales) si coinciden con un ataque.
  const found = W.attacks.findIndex(a => sameTypes(a.d)), mainAt = Math.max(0, found), A0 = W.attacks[mainAt], dMain = found < 0 ? A0.d : W.damage, fine = (w, a) => (w != null && near(w, a ?? w, .006) ? w : a ?? w ?? 0);
  const base0 = { total: sum(Object.values(dMain)), cc: fine(W.critChance, A0.cc), sc: fine(W.status, A0.sc) };
  let coMain = { mult: false, part: 1 };
  const attack = (a, i, { heavy = 0 } = {}) => {
    const aoe = a.t === 'AoE' || /explosion|aoe|radial/i.test(a.n), slam = melee && /slam/i.test(a.n), hv = heavy || (melee && /heavy slam/i.test(a.n)) ? 1 : 0, isMain = i === mainAt && !heavy, exact = i === mainAt, d = exact ? dMain : a.d, cc0 = exact ? base0.cc : a.cc || 0, sc0 = exact ? base0.sc : a.sc || 0, ctx = hv ? 'heavy' : '';
    const crit = pick('critChance', ctx).map(e => (hv && e.heavy ? { ...e, v: e.v * e.heavy } : e)), rule = heavy ? { mult: false, part: 1 } : coOf(enName(item), a.n), co = aoe ? 0 : total(perFx), up = 1 + total(dmgFx) + (rule.mult ? 0 : co * rule.part) + (hv ? total(pick('heavyDamage')) : 0);
    if (co) C.notes.add(rule.mult ? 'nMulti' : rule.part !== 1 ? 'nPart' : 'nStatus'); if (isMain) coMain = rule;
    const scale = Math.max(0, up) * (rule.mult ? 1 + co : 1) * (heavy || 1) * (hv ? combo : 1) * (slam ? 1 + total(pick('slamDamage')) : 1), base = sum(Object.values(d)), types = typesOf(d).map(x => ({ t: x.t, label: TXT[x.t] || x.t, base: tidy(d[x.t] || 0), v: tidy(x.v * scale) }));
    const cc = Math.max(0, cc0 * (1 + total(pct(crit)) + total(ccCombo)) + total(crit.filter(e => e.abs))), sc = Math.max(0, sc0 * (1 + total(pct(scFx)) + total(scCombo)));
    const all = sum(types, x => x.v), share = types.map(x => ({ t: x.t, p: all ? tidy(x.v / all) : 0 }));
    let cmFlat = total(cdFx.filter(e => e.abs)); const cmPct = total(cdFx.filter(e => !e.abs)), dou = linked['Melee Doughty'];
    if (dou) { const m = dou.text.match(/Gain ([\d.]+)x/); if (m) { const v = Math.min(50, Math.round((share.find(x => x.t === 'puncture')?.p || 0) * sc * 10 * m[1] * 10) / 10); cmFlat += v; if (isMain) cdFx.push({ k: 'critDamage', v, u: 'x', abs: true, src: dou.src }); } }   // wiki Melee Doughty: daño perforante ÷ daño total × estado, a un decimal
    const cm = Math.max(1, critMultQuant(a.cm || 1) * (1 + (isMain && dou ? total(cdFx.filter(e => !e.abs)) : cmPct)) + cmFlat);
    const knownMs = melee || exact || (W.multishot || 1) === 1, ms0 = melee ? 1 : knownMs ? W.multishot || 1 : 1, ms = aoe && !exact && !knownMs ? 1 : melee ? 1 : Math.max(0, ms0 * (1 + total(msFx)));
    const mean = critAverage(cc, cm), avg = all * mean * faction * ms, wcc = pick('weakPointCritChance'), n = heavy ? null : a.n;
    // Cada estado con daño: daño base ya con mods de daño y crítico, sin contar los físicos ni los elementos; la facción cuenta dos veces.
    const dots = share.filter(x => DOT[x.t] && x.p).map(x => { const tick = base * scale * mean * faction ** 2 * DOT[x.t] * (1 + (x.t === 'slash' ? 0 : elem(x.t))) * statusDmg, ticks = Math.floor(TICKS * statusTime + 1e-9); return { t: x.t, label: TXT[x.t], tick: tidy(tick), ticks, total: tidy(tick * ticks), p: x.p }; });
    return { n: n ?? 'Heavy Attack', label: ATTACK[n ?? 'Heavy Attack'] || n, kind: heavy ? 'heavy' : slam ? 'slam' : aoe ? 'aoe' : 'direct', main: isMain, types, total: tidy(all), critChance: tidy(cc), critMult: tidy(cm), statusChance: tidy(sc), multishot: tidy(ms), avg: tidy(avg), share, dots,
      weakPoint: { critChance: tidy(cc + cc0 * total(wcc)), damage: tidy(total(pick('weakPointDamage'))) }, falloff: a.fo || null, charge: a.ct || 0, est: !knownMs };
  };
  const attacks = W.attacks.map((a, i) => attack(a, i));
  if (melee && W.heavy) attacks.push(attack(A0, mainAt, { heavy: W.heavy / base0.total }));

  /* modos: un ataque directo y, si la hay, la explosión que le toca */
  const directs = attacks.filter(a => a.kind === 'direct'), key = a => (stem(a.n) === '' && !directs.some(d => stem(d.n) === '') && attacks[mainAt].kind === 'direct' ? stem(attacks[mainAt].n) : stem(a.n));   // «Radial Attack» a secas es la explosión del ataque principal
  const modes = [], mate = attacks.map(a => { if (melee || a.kind !== 'aoe') return -1; const d = attacks.flatMap((o, j) => (o.kind === 'direct' && stem(o.n) === key(a) ? [j] : [])); return d.length === 1 && attacks.filter(o => o.kind === 'aoe' && key(o) === key(a)).length === 1 ? d[0] : -1; });
  attacks.forEach((a, i) => {
    if (mate[i] >= 0) return;
    const list = [i, ...mate.flatMap((d, j) => (d === i ? [j] : []))];
    const src = W.attacks[i] || A0, baseRate = (a.main || a.kind === 'heavy') && W.fireRate ? W.fireRate : src.fr || W.fireRate || 0, semi = W.trigger === 'Semi' && a.main;
    let rate = Math.max(.05, baseRate * (1 + rateUp)); if (semi) rate = Math.min(10, rate);
    const charge = a.charge && !melee ? timeWith(a.charge, rateUp) : 0, lanka = enName(item) === 'Lanka', bowLike = isBow || enName(item) === 'Epitaph';
    const eff = melee ? rate : bowLike ? effectiveRate({ kind: 'bow', charge, reload }) : effectiveRate({ kind: charge ? lanka ? 'lanka' : 'charge' : '', rate, charge });
    const avg = sum(list, j => attacks[j].avg), procs = sum(list, j => attacks[j].multishot * attacks[j].statusChance), hit = a.kind === 'heavy' || a.kind === 'slam', shots = magazine && !bowLike ? magazine / (1 - Math.min(.75, total(pick('ammoEfficiency')))) : 0, vectis = /^Vectis( Prime)?$/.test(enName(item)) ? 1 : 0;
    const burst = hit ? null : avg * eff, sustained = hit ? null : melee || bowLike || !magazine ? burst : burst * shots / (eff * reload + shots - vectis);
    modes.push({ n: a.n, label: a.label, attacks: list, main: a.main, rate: hit ? null : tidy(eff), avg: tidy(avg), burst: burst && tidy(burst), sustained: sustained && tidy(sustained), procs: tidy(procs), procsPerSecond: hit ? null : tidy(procs * eff), est: melee || list.some(j => attacks[j].est) || (bowLike && !isBow) });
    if (list.some(j => attacks[j].est)) C.notes.add('nPellets');
  });
  const main = Math.max(0, modes.findIndex(m => m.main)), M = attacks[mainAt], stats = {}, put = (k, base, final, l, unit) => { stats[k] = stat(k, base, final, l, unit); };
  put('damage', base0.total, M.total, [...parts(dmgFx), ...(M.kind === 'aoe' ? [] : perFx.map(e => (coMain.mult ? partOf({ ...e, v: 1 + e.v }, 'mult') : partOf({ ...e, v: e.v * coMain.part }, 'pct'))))].filter(p => p.v));
  put('critChance', base0.cc, M.critChance, parts([...pick('critChance'), ...ccCombo])); put('critDamage', A0.cm || 1, M.critMult, parts(cdFx)); put('statusChance', base0.sc, M.statusChance, parts([...scFx, ...scCombo]));
  put(melee ? 'attackSpeed' : 'fireRate', W.fireRate || A0.fr || 0, Math.min(W.trigger === 'Semi' ? 10 : Infinity, Math.max(.05, (W.fireRate || A0.fr || 0) * (1 + rateUp))), parts(rateFx));
  if (melee) {
    if (W.range) put('range', W.range, Math.max(0, modded(W.range, 0, total(pick('range')))), parts(pick('range')));
    const cdur = pick('comboDuration'); if (W.comboDuration) put('comboDuration', W.comboDuration, Math.max(.1, W.comboDuration * (1 + total(pct(cdur))) + total(flat(cdur))), parts(cdur));
    if (W.windUp) put('windUp', W.windUp, timeWith(W.windUp, total(pick('heavyWindUp'))), parts(pick('heavyWindUp')));
    put('initialCombo', 0, init, parts(pick('initialCombo'))); C.notes.add('nMelee'); if (W.heavy) C.notes.add('nCombo');
  } else {
    put('multishot', W.multishot || 1, M.multishot, parts(msFx)); if (magazine) put('magazine', W.magazine, magazine, isBow ? [] : parts(pick('magazine')));
    if (W.reload) put('reload', W.reload, reload, parts(pick('reloadSpeed')));
    if (item.t === 'Shotgun') C.notes.add('nShell');
    if (/spooled/i.test(M.n)) C.notes.add('nSpool');
  }
  if (vs) put('faction', 1, faction, parts(facFx));
  if (W.attacks.some(a => /incarnon/i.test(a.n))) C.notes.add('nIncarnon'); if (perFx.length) C.notes.add('nStatus'); if (C.fx.some(e => e.est)) C.notes.add('nEst');
  // Lo que ya se ve en otra fila; si esa fila no existe (duración del combo en un francotirador), sale como extra.
  const done = new Set([...Object.keys(stats), 'fireRate', 'attackSpeed', ...(stats.reload ? ['reloadSpeed'] : []), ...(stats.windUp ? ['heavyWindUp'] : []), ...(melee ? ['critChanceCombo', 'statusChanceCombo'] : []), ...(perFx.length ? ['perStatus'] : []), vs]), extras = [];
  for (const k of new Set(C.fx.map(e => alias[e.k] || e.k))) if (!done.has(k) && !PRIMARY.includes(k) && !PHYSICAL.includes(k) && !PAIR_OUT.has(k)) { const l = pick(k, 'heavy'), u = l[0]?.u; if (l.length) extras.push(stat(k, 0, total(l), parts(l), u === '%' ? '%' : UNIT[k] || u || 'n')); }
  const elements = [...PHYSICAL, ...new Set(order.map(e => e.k))].map(t => ({ t, label: TXT[t], v: tidy(PHYSICAL.includes(t) ? total(pick(t)) : elem(t)), parts: parts(PHYSICAL.includes(t) ? pick(t) : order.filter(e => e.k === t)) })).filter(x => x.v);
  return { ok: true, kind: melee ? 'melee' : 'gun', combo, statuses, faction: tidy(faction), stats, elements, attacks, modes, main, extras, ...finish(C) };
}
const PAIR_OUT = new Set([...Object.values(PAIR), 'tau']);

export const buildStats = (b, item, D, opts) => (D.stats.frames?.[item.u] || D.stats.companions?.[item.u] ? frameStats : weaponStats)(b, item, D, opts);

const LOWER = new Set(['reload', 'windUp']);
export function summary(r) {
  if (!r?.ok) return [];
  const list = Object.values(r.stats).map(s => ({ k: s.k, label: s.label, v: s.final, unit: s.unit, lower: LOWER.has(s.k) })), m = r.modes?.[r.main];
  if (r.ehp) list.push({ k: 'ehp', label: 'Salud efectiva', v: r.ehp.total, unit: 'n', lower: false });
  if (m) list.push(...[['avg', 'Daño medio por disparo'], ['burst', 'Daño por segundo'], ['sustained', 'Daño por segundo con recargas'], ['procsPerSecond', 'Estados por segundo']].filter(([k]) => m[k] != null).map(([k, label]) => ({ k, label, v: m[k], unit: 'n', lower: false })));
  return list;
}
Object.assign(TXT_EN, { 'Salud efectiva': 'Effective health', 'Daño medio por disparo': 'Average damage per shot', 'Daño por segundo': 'Damage per second', 'Daño por segundo con recargas': 'Damage per second with reloads', 'Estados por segundo': 'Status effects per second' });
