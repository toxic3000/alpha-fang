// Reglas del tablero de builds: qué mod entra dónde, cuánto cuesta y qué se puede hacer con una build.
// Sin pantalla y sin guardar nada: cada operación devuelve una build nueva y deja intacta la que recibe.
//
// b     = { id, name, u, boost, level?, slots: [{ kind: 'aura'|'stance'|'exilus'|'mod', pol, mod, rank }], fuera? }
//         rank null = rango máximo; level sin poner = rango máximo del objeto; fuera = lo que ya no tuvo ranura.
//         Builds completas (1.6), todos opcionales: arcanes [{ u, rank } | null], shards [{ id, tau, opt } | null], helminth { ability, slot },
//         rivens { id: { weapon, pos: [{ k, v }], neg, rank, pol, name } } con la ranura mod: 'riven:id', cond { condición: valor },
//         frame = id de la build de Warframe con la que usas esta arma.
// item  = objeto del catálogo · m = mod del catálogo · byU = lo que da indexMods(catalog.mods)
// Resultado de las operaciones: { ok: true, b, … } o { ok: false, b (la misma), code, why (texto para mostrar) }
//
// Datos y consultas
//   indexMods(mods) → byU                       findMod(byU, u) → mod | null (también con el nombre interno de una copia vieja)
//   modsOf(b, byU) → byU que además encuentra los Rivens de esa build. Las operaciones que reciben b ya lo hacen solas; slotCost no.
//   rankAt(slot, m) → rango que se usa          rivenMod(id, riven, byU) → el Riven con forma de mod         withRiven(b, id, riven) → b con ese Riven
//   linkRivens(byU, families) → qué arma lleva cada Riven: Map(u del objeto → arma) con todos los nombres del arma en families.alias
//   arcaneSlots(item) → tipos de arcano que acepta cada hueco             arcaneFits(a, item, k) → true | false
//   maxLevel(item) → 30 | 40                    levelOf(b, item) → rango que se usa para la capacidad
//   freshSlots(item) → ranuras vacías con sus polaridades de fábrica      factoryPol(item, i) → polaridad | null
//   normPol(p) → polaridad con el nombre de la app                        polsFor(item, kind) → polaridades que se pueden poner
//   compat(m, item, kind) → null si entra, o { code, why }                fits(m, item, kind) → true | false
//   exclusive(m1, m2) → true si no pueden ir juntos                       polMatch(slotPol, modPol) → 'match' | 'clash' | 'flat'
//   slotCost(slot, byU) → costo (negativo = da capacidad)                 capacity(b, item, byU) → { level, base, bonus, total, used, left }
//   formaCount(b, item) → cuántas Forma como mínimo                       formaNeed(b, item) → { n, slots, level, forma, omni, stance, umbra }
//   canPlace(b, item, i, u, byU) → { ok, code?, why? }                    problems(b, item, byU) → [{ i, code, why }]
// Operaciones
//   place(b, item, i, u, byU, rank = null) → { ok, b, out: mod que estaba ahí | null }
//   remove(b, i)                             move(b, item, from, to, byU) (si hay un mod en el destino, se intercambian)
//   swap(b, item, i, j, byU)                 setRank(b, i, rank, byU)                  setLevel(b, item, level)
//   setPol(b, item, i, pol) (con Forma)      swapPols(b, i, j) (sin Forma, «Swap Polarity» del juego)
//   resetPols(b, item)
//   suggestPols(b, item, byU, { move = false }) → { ok, b, forma, moved, left, steps: [{ i, from, to }] }  move: también acomoda los mods
//   topRank(slot, m) → el rango que se guarda para «rango máximo»: null, salvo un Riven que tú ya subiste de su rango
//   autoRanks(b, item, byU, { keep = [] }) → { ok, b, left, steps: [{ i, from, to }] }  keep: ranuras que se quedan como están
//   normalizeBuild(b, item, byU) → build al día (la misma si no había nada que cambiar)
// Textos: WHY (español) y WHY_EN (para el diccionario de inglés).
//
// Pasarse de capacidad no impide poner un mod: se ve en capacity().left y en problems().
// Fuentes: wiki.warframe.com (Mod, Polarity, Aura, Stance, Umbra Mods, Necramech, Paracesis, Zaw y los módulos
// Weapons/data y Mods/data), leída el 24-dic-2026, y el catálogo de la app (@wfcd/items).

const lc = s => String(s ?? '').toLowerCase();
const en = x => lc(x.en || x.n);   // las reglas usan el nombre en inglés aunque la app esté en español
const no = (code, arg) => ({ code, why: WHY[code].replace('{1}', arg ?? '') });
const fail = (b, code, arg) => ({ ok: false, b, ...no(code, arg) });

export const WHY = {
  slot: 'Esa ranura no existe.',
  empty: 'Esa ranura está vacía.',
  unknown: 'Ese mod no está en el catálogo.',
  aura: 'En la ranura de aura solo entran auras.',
  auraOnly: 'Las auras solo van en la ranura de aura.',
  stance: 'En la ranura de postura solo entran posturas.',
  stanceOnly: 'Las posturas solo van en la ranura de postura.',
  stanceClass: 'Esta postura es para otra clase de arma: {1}.',
  exilus: 'En la ranura Exilus solo entran mods Exilus.',
  type: 'Este mod no es para este tipo de equipo.',
  noData: 'No hay datos de qué mods acepta este equipo.',
  owner: 'Este mod solo sirve en {1}.',
  cls: 'Este mod es para otra clase de arma: {1}.',
  tag: 'Este mod no es compatible con este equipo.',
  repeated: 'Ese mod ya está puesto en esta build.',
  exclusive: 'No se puede usar junto con {1}.',
  rivenSlot: 'Un Riven solo va en una ranura normal.',
  rivenWeapon: 'Este Riven es de otra arma: {1}.',
  rivenOne: 'Solo cabe un Riven por arma.',
  pol: 'Esa polaridad no se puede poner en esta ranura.',
  over: 'Te pasas por {1} de capacidad.',
  noPols: 'Ni con todas las polaridades a favor cabe: faltan {1} de capacidad.',
  noRanks: 'Ni con los mods en rango 0 cabe: faltan {1} de capacidad.',
};
export const WHY_EN = {
  [WHY.slot]: 'That slot does not exist.',
  [WHY.empty]: 'That slot is empty.',
  [WHY.unknown]: 'That mod is not in the catalog.',
  [WHY.aura]: 'Only auras go in the aura slot.',
  [WHY.auraOnly]: 'Auras only go in the aura slot.',
  [WHY.stance]: 'Only stances go in the stance slot.',
  [WHY.stanceOnly]: 'Stances only go in the stance slot.',
  [WHY.stanceClass]: 'This stance is for another weapon class: {1}.',
  [WHY.exilus]: 'Only Exilus mods go in the Exilus slot.',
  [WHY.type]: 'This mod is not for this type of gear.',
  [WHY.noData]: 'There is no data on which mods this gear accepts.',
  [WHY.owner]: 'This mod only works on {1}.',
  [WHY.cls]: 'This mod is for another weapon class: {1}.',
  [WHY.tag]: 'This mod is not compatible with this gear.',
  [WHY.repeated]: 'That mod is already in this build.',
  [WHY.exclusive]: 'It cannot be used together with {1}.',
  [WHY.rivenSlot]: 'A Riven only goes in a normal slot.',
  [WHY.rivenWeapon]: 'This Riven is for another weapon: {1}.',
  [WHY.rivenOne]: 'Only one Riven fits per weapon.',
  [WHY.pol]: 'That polarity cannot go in this slot.',
  [WHY.over]: 'You are over capacity by {1}.',
  [WHY.noPols]: 'It does not fit even with every polarity matched: {1} capacity short.',
  [WHY.noRanks]: 'It does not fit even with the mods at rank 0: {1} capacity short.',
};

/* ---------- mods ---------- */
// El juego trae copias internas del mismo mod (de principiante o sin publicar). Si la que guardaste ya no está
// en el catálogo, se busca el mismo mod por su nombre interno sin la marca de copia.
const COPY = /(Expert|Beginner|Intermediate)$/;
const plain = u => String(u).replace(/\/(Expert|Beginner|Intermediate)\//, '/').replace(COPY, '');
const M = '/Lotus/Upgrades/Mods/';
const SAME = {
  [M + 'Nemesis/AvatarSentientArmourMod']: M + 'Warframe/AvatarResistanceOnDamageMod',
  ['/Lotus/Upgrades/Tau/HealthPickupGivesArmourMax']: M + 'Warframe/HealthPickupGivesArmourMod',
  [M + 'Melee/WeaponMeleeDamageOnHeavyKillMod']: M + 'Melee/WeaponMeleeDamageMod',
  [M + 'Melee/Expert/WeaponMeleeChannelingEfficiencyModExpert']: M + 'Melee/WeaponMeleeChargeRateMod',
  [M + 'Rifle/Expert/WeaponStatusChanceModExpert']: M + 'Rifle/WeaponStunChanceMod',
  [M + 'Pistol/Expert/WeaponStatusChanceModExpert']: M + 'Pistol/WeaponStunChanceMod',
};
const COPIES = Symbol('copias');
export function indexMods(mods) {
  const byU = new Map((mods || []).map(m => [m.u, m]));
  byU[COPIES] = new Map((mods || []).filter(m => !en(m).startsWith('primed ')).map(m => [plain(m.u), m]));
  return byU;
}
export function findMod(byU, u) {
  if (!u) return null;
  return byU.get(u) || byU.get(SAME[u]) || byU[COPIES]?.get(plain(u)) || null;
}
const modAt = (s, byU) => findMod(byU, s?.mod);

/* ---------- Rivens: van en la build y aquí toman forma de mod ---------- */
export const RIVEN = 'riven:';
export const isRiven = u => typeof u === 'string' && u.startsWith(RIVEN);
const FAMILY = Symbol('arma de cada Riven'), BASE = Symbol('índice sin Rivens');
export function linkRivens(byU, families) { byU[FAMILY] = families; return byU; }
/** Cuesta 10 a rango 0 y 18 a rango 8 (datos del juego: baseDrain 10, fusionLimit 8). own es el rango que le pusiste. */
export const rivenMod = (id, riven, byU) => ({ u: RIVEN + id, n: riven.name || 'Riven', en: 'Riven', ty: 'Riven Mod', cn: '', pol: riven.pol, d: 10, r: 8, own: riven.rank ?? 8, ra: 'riven', img: null, ex: false, st: '', riven, fam: byU?.[FAMILY] });
const views = new WeakMap();
export function modsOf(b, byU) {
  const base = byU[BASE] || byU, list = b?.rivens; if (!list) return base;
  let v = views.get(list); if (v?.[BASE] === base && v[FAMILY] === base[FAMILY]) return v;
  const own = new Map(Object.entries(list).map(([id, r]) => [RIVEN + id, rivenMod(id, r, base)]));
  v = { get: u => own.get(u) || base.get(u), [BASE]: base, [COPIES]: base[COPIES], [FAMILY]: base[FAMILY] };
  views.set(list, v); return v;
}
export const withRiven = (b, id, riven) => ({ ...b, rivens: { ...b.rivens, [id]: riven } });
function rivenOk(m, item, kind) {
  if (kind !== 'mod') return no('rivenSlot');
  if (!['primary', 'secondary', 'melee'].includes(item.c) && item.t !== 'Arch-Gun') return no('type');
  const f = m.fam, w = m.riven.weapon, own = f?.alias?.get(w) ?? w;   // sin la lista de armas no se bloquea
  if (!f || !own) return null;
  return f.get(item.u) === own ? null : no('rivenWeapon', f.names?.get(own) || own);
}

/* ---------- arcanos ---------- */
// wiki Arcane Enhancement (24-dic-2026): dos por Warframe, sin repetir; uno por arma; el Exodia de los Zaw va en un hueco aparte.
// Archwing, sus armas cuerpo a cuerpo y Necramechs no llevan; las armas de compañero tampoco.
export function arcaneSlots(item) {
  if (item.c === 'warframes') return item.t === 'Necramech' ? [] : [['Warframe Arcane', 'Arcane'], ['Warframe Arcane', 'Arcane']];
  if (item.c === 'primary') return item.t === 'Pistol' ? [] : [['Primary Arcane', ...({ Bow: ['Bow Arcane'], Shotgun: ['Shotgun Arcane'] }[gunClass(item)] || [])]];
  if (item.c === 'secondary') return [['Secondary Arcane']];
  if (item.c === 'melee') return item.t === 'Zaw Component' ? [['Melee Arcane'], ['Zaw Arcane']] : [['Melee Arcane']];
  return item.t === 'Arch-Gun' ? [['Primary Arcane'], ['Secondary Arcane']] : [];
}
export const arcaneFits = (a, item, k) => !!a && !!arcaneSlots(item)[k]?.includes(a.type);

/* ---------- objeto: rango, ranuras y polaridades ---------- */
/** Rango 40: Necramechs, Paracesis y las armas Kuva, Tenet y Coda (también «Dual Coda Torxica»). */
export function maxLevel(item) {
  return item.t === 'Necramech' || /(^| )(kuva|tenet|coda) |^paracesis$/.test(en(item)) ? 40 : 30;
}
export function levelOf(b, item) {
  const top = maxLevel(item), n = Number(b.level);
  return b.level == null || !Number.isFinite(n) ? top : Math.min(top, Math.max(0, Math.round(n)));
}

/** «aura» y «any» son la polaridad universal en los datos del juego. */
export function normPol(p) {
  const x = lc(p);
  return !x || x === 'none' ? null : x === 'aura' || x === 'any' ? 'universal' : x;
}

const POLS = new Set(['madurai', 'vazarin', 'naramon', 'zenurik', 'unairu', 'penjaga', 'umbra', 'universal']);

/** Ranuras iniciales según el objeto, con sus polaridades de fábrica (wiki: Mod, «Mod Slots»). */
export function freshSlots(item) {
  const slot = (kind, pol) => ({ kind, pol: normPol(pol) }), mech = item.t === 'Necramech', out = [];
  if (item.c === 'warframes' && !mech) for (const p of Array.isArray(item.aura) ? item.aura : [item.aura]) out.push(slot('aura', p)); // Jade tiene dos
  if (item.c === 'melee') out.push(slot('stance', item.stp));
  if (['warframes', 'primary', 'secondary', 'melee'].includes(item.c) && !mech) out.push(slot('exilus', item.exp));
  const n = mech ? 12 : item.c === 'companions' ? 10 : 8;
  for (let i = 0; i < n; i++) out.push(slot('mod', item.pol?.[i]));
  return out;
}
export const factoryPol = (item, i) => freshSlots(item)[i]?.pol || null;

/** Polaridades que se pueden poner con Forma. Umbra: solo warframes, secundarias y cuerpo a cuerpo. */
export function polsFor(item, kind = 'mod') {
  const out = ['madurai', 'vazarin', 'naramon', 'zenurik', 'unairu'];
  if (item.c === 'companions') out.push('penjaga');
  if (['warframes', 'secondary', 'melee'].includes(item.c) && item.t !== 'Necramech' && (kind === 'mod' || kind === 'exilus')) out.push('umbra');
  return [...out, 'universal'];
}

/* ---------- compatibilidad ---------- */
const sets = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new Set(v.split('|'))]));
const keysOf = (table, name) => Object.keys(table).filter(k => table[k].has(name));

const VARIANT = /^(?:mk1-|(?:kuva|tenet|coda|prisma|dex|mara|rakta|sancti|secura|synoid|telos|vaykor|carmine) )| (?:prime|umbra|wraith|vandal)$/g;
/** Mods de un solo warframe o arma: valen también en sus variantes; los de «X Prime» solo en ese. */
function owns(cn, item) {
  const n = en(item), c = lc(cn);
  return n === c || (n !== 'dex furis' && n.replace(VARIANT, '') === c); // Dex Furis son pistolas dobles, no una Furis
}

/** Clase del arma de fuego. El catálogo trae mal algunas; las ballestas cuentan como arcos. */
const gunClass = item => FIX_CLASS[en(item)] || item.t;

/** Etiquetas del arma (proyectil, área, rayo…), o null si es un arma nueva que aún no conocemos. */
function gunTags(item) {
  const n = en(item), tags = new Set(keysOf(TAGS, n)), cls = gunClass(item), known = tags.size > 0 || UNTAGGED.has(n);
  if (cls === 'Sniper') tags.add('SNIPER_AMMO');
  if (cls === 'Launcher') tags.add('LAUNCHER_AMMO');
  return known ? tags : null;
}
function tagsOk(m, item) {
  const n = en(m);
  if (item.c === 'warframes') return !(BLOCKS.SANDMAN.has(n) && /^inaros\b/.test(en(item)));
  const tags = gunTags(item);
  if (!tags) return true;   // sin datos no se bloquea
  const need = keysOf(NEEDS, n);
  return (!need.length || need.some(t => tags.has(t))) && !keysOf(BLOCKS, n).some(t => tags.has(t)) && !(/ \(no aoe\)$/i.test(m.cn || '') && tags.has('AOE'));
}

const GUN = ['Primary Mod', 'Shotgun Mod', 'Secondary Mod'];
function gunOk(m, item) {
  const cn = String(m.cn || '').replace(/ \(no aoe\)$/i, ''), cls = gunClass(item);
  if (!GUN.includes(m.ty)) return no('type');
  if (item.c === 'secondary') {
    if (cn === 'Thrown') return cls === 'Throwing' ? null : no('cls', 'Thrown');
    if (cn === 'Tome') return en(item) === 'grimoire' ? null : no('owner', 'Grimoire');
    if (m.ty === 'Secondary Mod' && ['', 'Pistol', 'ANY', 'SECONDARY'].includes(cn)) return null;
  } else {
    if (cn === 'PRIMARY' || (!cn && m.ty === (cls === 'Shotgun' ? 'Shotgun Mod' : 'Primary Mod'))) return null;
    if (cn === 'Shotgun') return cls === 'Shotgun' ? null : no('cls', 'Shotgun');
    if (cn === 'Rifle' || cn === 'ANY') return cls !== 'Shotgun' ? null : no('cls', 'Rifle');
    if (cn === 'Sniper') return cls === 'Sniper' || (NEEDS.SNIPER_AMMO.has(en(m)) && cls !== 'Shotgun') ? null : no('cls', 'Sniper');
    if (cn === 'Bow') return cls === 'Bow' ? null : no('cls', 'Bow');
    if (cn === 'Assault Rifle') return cls === 'Rifle' || (cls === 'Launcher' && TAGS.ASSAULT_AMMO.has(en(item))) ? null : no('cls', 'Assault Rifle');
    if (cn === 'Unique') return cls === 'Launcher' || SPEARS.has(en(item)) ? null : no('cls', 'Launcher'); // Adhesive Blast
  }
  if (['Pistol', 'SECONDARY', 'Thrown', 'Tome', 'PRIMARY', 'Rifle', 'Shotgun', 'Sniper', 'Bow', 'Assault Rifle', 'Unique', ''].includes(cn)) return no('type');
  return owns(cn, item) ? null : no('owner', cn);
}

const MELEE_ONLY = { 'Thrown Melee': 'Glaives' };   // así llama el juego a los mods de gujas
function meleeOk(m, item) {
  if (m.ty !== 'Melee Mod' && !(m.ty === 'Warframe Mod' && m.cn === 'Melee')) return no('type'); // Parry viene como mod de warframe
  if (!m.cn || m.cn === 'Melee' || m.cn === 'ANY') return null;
  const cls = MELEE_ONLY[m.cn] || m.cn;
  if (CLASSES[cls]) return inClass(cls, item) ? null : no('cls', cls);
  return owns(m.cn, item) ? null : no('owner', m.cn);
}
/** ¿El arma es de esa clase? Un arma nueva que no está en la tabla se deja pasar. */
function inClass(cls, item) {
  const mine = keysOf(CLASSES, en(item));
  return !mine.length || !CLASSES[cls] || mine.includes(cls);
}

const SPACE = { Archwing: ['Archwing Mod', 'Archwing'], 'Arch-Gun': ['Arch-Gun Mod', 'Archgun'], 'Arch-Melee': ['Arch-Melee Mod', 'Archmelee'], Necramech: ['Necramech Mod', 'Necramech'] };
/** ¿Este mod entra en esta ranura de este objeto? null = sí; si no, el motivo. */
export function compat(m, item, kind = 'mod') {
  if (m.riven) return rivenOk(m, item, kind);
  const aura = m.cn === 'AURA', stance = m.ty === 'Stance Mod';
  if (kind === 'aura') return !aura ? no('aura') : item.c === 'warframes' && item.t !== 'Necramech' ? null : no('type');
  if (kind === 'stance') return !stance ? no('stance') : item.c !== 'melee' ? no('type') : inClass(m.cn, item) ? null : no('stanceClass', m.cn);
  if (aura) return no('auraOnly');
  if (stance) return no('stanceOnly');
  let bad;
  if (SPACE[item.t]) { const [ty, cn] = SPACE[item.t]; bad = m.ty !== ty ? no('type') : !m.cn || m.cn.trim() === cn || owns(m.cn.trim(), item) ? null : no('owner', m.cn.trim()); }
  else if (item.c === 'warframes') bad = m.ty !== 'Warframe Mod' || m.cn === 'Melee' || m.cn === 'Parazon' ? no('type') : !m.cn || m.cn === 'WARFRAME' || m.cn === 'ANY' || owns(m.cn, item) ? null : no('owner', m.cn);
  else if (item.c === 'melee') bad = meleeOk(m, item);
  else if (item.c === 'secondary' || (item.c === 'primary' && item.t !== 'Pistol')) bad = gunOk(m, item);
  else bad = no('noData');   // compañeros, sus armas y Sirocco (no es un arma de mods en los datos)
  if (bad) return bad;
  if (!tagsOk(m, item)) return no('tag');
  return kind === 'exilus' && !m.ex ? no('exilus') : null;
}
export const fits = (m, item, kind) => !compat(m, item, kind);

const VERSION = /^(?:primed|umbral|sacrificial|archon|kinbound|amalgam|spectral|precision|parasitic|regenerating) /;
/** Dos versiones del mismo mod (normal, Primed, Umbral…) o dos mods que el juego no deja juntar. */
export function exclusive(a, b) {
  const x = en(a), y = en(b);
  if (x === y) return a.u !== b.u;
  return x.replace(VERSION, '') === y.replace(VERSION, '') || TOGETHER.some(g => g.has(x) && g.has(y));
}

/* ---------- costo y capacidad ---------- */
/** Umbra solo se lleva con Umbra (la universal no le sube ni le baja); un mod de polaridad universal va con cualquiera. */
export function polMatch(slotPol, modPol) {
  const s = normPol(slotPol), m = normPol(modPol);
  if (!s) return 'flat';
  if (s === m) return 'match';
  if (s === 'universal') return m === 'umbra' ? 'flat' : 'match';
  if (m === 'universal') return s === 'umbra' ? 'flat' : 'match';
  return 'clash';
}
const rankOf = (s, m) => Math.min(m.r, Math.max(0, s.rank ?? m.own ?? m.r));
export const rankAt = rankOf;
/** Igual: mitad hacia arriba. Distinta: +25 % con redondeo normal. Auras y posturas: ×2, o −25 % con redondeo normal. */
function costOf(m, rank, pol) {
  const fit = polMatch(pol, m.pol), n = Math.abs(m.d) + rank;
  if (m.d < 0) return -(fit === 'match' ? n * 2 : fit === 'clash' ? Math.round(n * 0.75) : n);
  return fit === 'match' ? Math.ceil(n / 2) : fit === 'clash' ? Math.round(n * 1.25) : n;
}
export function slotCost(slot, byU) {
  const m = modAt(slot, byU);
  return m ? costOf(m, rankOf(slot, m), slot.pol) : 0;
}
export function capacity(b, item, byU) {
  byU = modsOf(b, byU);
  const level = levelOf(b, item), base = level * (b.boost ? 2 : 1);
  let used = 0, bonus = 0;
  for (const s of b.slots) { const c = slotCost(s, byU); if (c < 0) bonus -= c; else used += c; }
  return { level, base, bonus, total: base + bonus, used, left: base + bonus - used };
}

/* ---------- Forma ---------- */
/** Polaridades añadidas. Las de las ranuras normales se pueden cambiar de lugar sin gastar otra Forma. */
function added(b, item) {
  const own = freshSlots(item), out = [];
  const of = (list, kind) => list.filter(s => s.kind === kind).map(s => normPol(s.pol));
  for (const kind of ['aura', 'stance', 'exilus']) { const f = of(own, kind); of(b.slots, kind).forEach((p, i) => { if (p !== (f[i] ?? null)) out.push({ kind, pol: p }); }); }
  const pool = of(own, 'mod'), mine = of(b.slots, 'mod');
  const moved = mine.some((p, i) => p !== (pool[i] ?? null));
  for (const p of mine) { const k = pool.indexOf(p); if (k >= 0) pool.splice(k, 1); else out.push({ kind: 'mod', pol: p }); }
  return { out, moved };
}
/** Mínimo de Forma: una por polaridad añadida. Para solo cambiar de lugar las de fábrica hace falta haber puesto una. */
export function formaCount(b, item) {
  const { out, moved } = added(b, item);
  return out.length || +moved;
}
/** Con el desglose y lo que pide el rango: pasar de 30 a 40 toma 5 Forma, 2 rangos cada una. */
export function formaNeed(b, item) {
  const { out } = added(b, item), slots = formaCount(b, item), level = Math.ceil(Math.max(0, levelOf(b, item) - 30) / 2);
  const n = Math.max(slots, level), umbra = out.filter(x => x.pol === 'umbra').length;
  const uni = out.filter(x => x.pol === 'universal'), stance = uni.filter(x => x.kind === 'stance').length, omni = uni.length - stance;
  return { n, slots, level, umbra, stance, omni, forma: n - umbra - stance - omni };
}

/* ---------- operaciones ---------- */
const withSlots = (b, changes) => ({ ...b, slots: b.slots.map((s, i) => (changes[i] ? { ...s, ...changes[i] } : s)) });
const EMPTY = { mod: null, rank: null };

/** Por qué dos mods distintos no van juntos, o null. */
const clash = (o, m) => (o.riven && m.riven ? no('rivenOne') : exclusive(o, m) ? no('exclusive', o.n) : null);
export function canPlace(b, item, i, u, byU) {
  byU = modsOf(b, byU);
  const s = b.slots[i], m = findMod(byU, u);
  if (!s) return { ok: false, ...no('slot') };
  if (!m) return { ok: false, ...no('unknown') };
  const bad = compat(m, item, s.kind);
  if (bad) return { ok: false, ...bad };
  for (let j = 0; j < b.slots.length; j++) {
    const o = j !== i && modAt(b.slots[j], byU);
    if (o && (o.u === m.u || clash(o, m))) return { ok: false, ...(o.u === m.u ? no('repeated') : clash(o, m)) };
  }
  return { ok: true };
}
export function place(b, item, i, u, byU, rank = null) {
  const can = canPlace(b, item, i, u, byU);
  if (!can.ok) return { ...can, b };
  const m = findMod(modsOf(b, byU), u), out = b.slots[i].mod;
  return { ok: true, b: withSlots(b, { [i]: { mod: m.u, rank: saveRank(rank, m) } }), out: out && out !== m.u ? out : null };
}
export function remove(b, i) {
  if (!b.slots[i]) return fail(b, 'slot');
  return b.slots[i].mod ? { ok: true, b: withSlots(b, { [i]: EMPTY }) } : fail(b, 'empty');
}
/** Cambia los mods de lugar; las polaridades se quedan en su ranura. */
export function swap(b, item, i, j, byU) {
  byU = modsOf(b, byU);
  const x = b.slots[i], y = b.slots[j];
  if (!x || !y) return fail(b, 'slot');
  if (!x.mod && !y.mod) return fail(b, 'empty');
  if (i === j) return { ok: true, b };
  for (const [from, to] of [[x, y], [y, x]]) {
    if (!from.mod || from.kind === to.kind) continue;   // entre ranuras iguales no hay nada que revisar
    const m = modAt(from, byU), bad = m ? compat(m, item, to.kind) : no('unknown');
    if (bad) return { ok: false, b, code: bad.code, why: m ? `${m.n}: ${bad.why}` : bad.why };
  }
  const take = s => ({ mod: s.mod || null, rank: s.rank ?? null });
  return { ok: true, b: withSlots(b, { [i]: take(y), [j]: take(x) }) };
}
export function move(b, item, from, to, byU) {
  return b.slots[from] && !b.slots[from].mod ? fail(b, 'empty') : swap(b, item, from, to, byU);
}
const saveRank = (rank, m) => { const top = m.own ?? m.r, r = rank == null || !Number.isFinite(+rank) ? top : Math.min(m.r, Math.max(0, Math.round(+rank))); return r === top ? null : r; };
export function setRank(b, i, rank, byU) {
  if (!b.slots[i]) return fail(b, 'slot');
  if (!b.slots[i].mod) return fail(b, 'empty');
  const m = modAt(b.slots[i], modsOf(b, byU));
  return m ? { ok: true, b: withSlots(b, { [i]: { rank: saveRank(rank, m) } }) } : fail(b, 'unknown');
}
export function setLevel(b, item, level) {
  const n = levelOf({ level }, item);
  return { ok: true, b: { ...b, level: n === maxLevel(item) ? null : n } };
}
export function setPol(b, item, i, pol) {
  const s = b.slots[i], p = normPol(pol);
  if (!s) return fail(b, 'slot');
  if (p && p !== factoryPol(item, i) && !polsFor(item, s.kind).includes(p)) return fail(b, 'pol');
  return { ok: true, b: withSlots(b, { [i]: { pol: p } }) };
}
export function swapPols(b, i, j) {
  const x = b.slots[i], y = b.slots[j];
  if (!x || !y) return fail(b, 'slot');
  if (x.kind !== 'mod' || y.kind !== 'mod') return fail(b, 'pol');
  return { ok: true, b: withSlots(b, { [i]: { pol: y.pol || null }, [j]: { pol: x.pol || null } }) };
}
export function resetPols(b, item) {
  const own = freshSlots(item), nth = {};
  return { ok: true, b: { ...b, slots: b.slots.map(s => { const k = nth[s.kind] = (nth[s.kind] ?? -1) + 1; return { ...s, pol: own.filter(o => o.kind === s.kind)[k]?.pol || null }; }) } };
}

/** La mejor polaridad que se le puede poner a la ranura de un mod, y lo que costaría. */
function bestPol(m, rank, item, kind, umbra) {
  const can = [normPol(m.pol) === 'universal' ? 'madurai' : normPol(m.pol), null].filter(p => !p || (polsFor(item, kind).includes(p) && (umbra || p !== 'umbra')));
  return can.map(pol => ({ pol, cost: costOf(m, rank, pol) })).reduce((a, x) => (x.cost < a.cost ? x : a));
}
/** Menor costo de las ranuras normales con 0, 1, 2… Forma. Con move prueba todos los acomodos de los mods. */
function planPols(b, item, byU, gen, mods, moveMods, umbra) {
  const N = gen.length, size = 1 << mods.length, INF = 1e9;
  let row = Array.from({ length: N + 1 }, () => new Float64Array(size).fill(INF));
  row[0][0] = 0;
  const back = [];
  for (let j = 0; j < N; j++) {
    const next = Array.from({ length: N + 1 }, () => new Float64Array(size).fill(INF)), from = Array.from({ length: N + 1 }, () => new Array(size));
    const opts = mods.map((x, k) => (moveMods || x.at === j ? { k, now: costOf(x.m, x.rank, b.slots[gen[j]].pol), best: bestPol(x.m, x.rank, item, 'mod', umbra), stay: x.at === j ? 0 : 0.001 } : null)).filter(Boolean);
    const own = mods.findIndex(x => x.at === j);
    for (let f = 0; f <= j; f++) for (let mask = 0; mask < size; mask++) {
      const c = row[f][mask];
      if (c >= INF) continue;
      const put = (f2, mask2, c2, step) => { if (c2 < next[f2][mask2]) { next[f2][mask2] = c2; from[f2][mask2] = step; } };
      if (moveMods || own < 0) put(f, mask, c, { f, mask, k: -1 });
      for (const o of opts) if (!(mask >> o.k & 1)) {
        put(f, mask | 1 << o.k, c + o.now + o.stay, { f, mask, k: o.k });
        if (o.best.cost < o.now) put(f + 1, mask | 1 << o.k, c + o.best.cost + o.stay, { f, mask, k: o.k, pol: o.best.pol });
      }
    }
    row = next; back.push(from);
  }
  return { cost: row.map(r => r[size - 1]), read(f) {
    const out = [];
    for (let j = N - 1, mask = size - 1; j >= 0; j--) { const s = back[j][f][mask]; out[j] = s; f = s.f; mask = s.mask; }
    return out;
  } };
}
/** Las menos Forma posibles para que quepa la build tal como está. Usa Umbra Forma solo si sin ella no se puede. */
export function suggestPols(b, item, byU, { move: moveMods = false } = {}) {
  byU = modsOf(b, byU);
  const now = capacity(b, item, byU);
  if (now.left >= 0) return { ok: true, b, forma: 0, moved: false, left: now.left, steps: [] };
  const gen = b.slots.flatMap((s, i) => (s.kind === 'mod' ? [i] : []));
  const mods = gen.flatMap((i, at) => { const m = modAt(b.slots[i], byU); return m ? [{ m, at, rank: rankOf(b.slots[i], m), s: b.slots[i] }] : []; });
  // Un mod que no está en el catálogo no se mueve: con uno así solo se cambian polaridades.
  const free = moveMods && gen.every(i => !b.slots[i].mod || modAt(b.slots[i], byU));
  const genNow = mods.reduce((a, x) => a + costOf(x.m, x.rank, x.s.pol), 0);
  let short = Infinity;
  for (const umbra of [false, true]) {
    const side = b.slots.flatMap((s, i) => {
      const m = s.kind !== 'mod' && modAt(s, byU);
      if (!m) return [];
      const best = bestPol(m, rankOf(s, m), item, s.kind, umbra), gain = slotCost(s, byU) - best.cost;
      return gain > 0 ? [{ i, pol: best.pol, gain }] : [];
    }).sort((x, y) => y.gain - x.gain);
    const plan = planPols(b, item, byU, gen, mods, free, umbra);
    for (let n = 0; n <= gen.length + side.length; n++) {
      let top = null;
      for (let k = 0; k <= Math.min(n, side.length); k++) {
        const c = plan.cost[n - k];
        if (c === undefined || c >= 1e9) continue;
        const gain = side.slice(0, k).reduce((a, x) => a + x.gain, 0), left = now.left + genNow + gain - c;
        if (!top || left > top.left) top = { left, k, f: n - k };
      }
      if (!top) continue;
      const left = Math.round(top.left);
      if (left < 0) { short = Math.min(short, -left); continue; }
      const changes = {};
      for (const x of side.slice(0, top.k)) changes[x.i] = { pol: x.pol };
      plan.read(top.f).forEach((s, j) => {
        const i = gen[j], x = mods[s.k], c = {};
        if (free) Object.assign(c, x ? { mod: x.s.mod, rank: x.s.rank ?? null } : EMPTY);
        if ('pol' in s) c.pol = s.pol;
        changes[i] = c;
      });
      const out = withSlots(b, changes);
      const steps = out.slots.flatMap((s, i) => (normPol(s.pol) !== normPol(b.slots[i].pol) ? [{ i, from: b.slots[i].pol || null, to: s.pol }] : []));
      return { ok: true, b: out, forma: steps.length, moved: out.slots.some((s, i) => (s.mod || null) !== (b.slots[i].mod || null)), left: capacity(out, item, byU).left, steps };
    }
  }
  return { ...fail(b, 'noPols', short), forma: 0, moved: false, left: now.left, steps: [] };
}

/** Lo más alto que tiene ese mod puesto. El de un Riven es el que le escribiste: subirlo más es cosa tuya, no de un botón. */
const topOf = (s, m) => (m.own === undefined ? m.r : Math.max(m.own, rankOf(s, m)));
export const topRank = (s, m) => (m ? saveRank(topOf(s, m), m) : null);

/** Sube todo al máximo y baja lo mínimo para que quepa: reparte la pérdida según cuántos rangos tiene cada mod. */
export function autoRanks(b, item, byU, { keep = [] } = {}) {
  byU = modsOf(b, byU);
  const fixed = new Set(keep), changes = {};
  for (const [i, s] of b.slots.entries()) if (!fixed.has(i) && modAt(s, byU)?.d < 0) changes[i] = { rank: null }; // auras y posturas dan más al máximo
  const start = withSlots(b, changes), cap = capacity(start, item, byU);
  const mods = start.slots.flatMap((s, i) => { const m = modAt(s, byU); return m && m.d >= 0 && !fixed.has(i) ? [{ i, m, s }] : []; });
  const room = cap.total - start.slots.reduce((a, s, i) => a + (fixed.has(i) ? Math.max(0, slotCost(s, byU)) : 0), 0);
  const least = mods.reduce((a, x) => a + costOf(x.m, 0, x.s.pol), 0);
  if (least > room) return { ...fail(b, 'noRanks', least - room), left: capacity(b, item, byU).left, steps: [] };
  let row = new Array(room + 1).fill(Infinity); row[0] = 0;
  const back = mods.map(({ m, s }) => {
    const next = new Array(room + 1).fill(Infinity), pick = [], top = topOf(s, m);
    for (let r = top; r >= 0; r--) {
      const c = costOf(m, r, s.pol), loss = (top - r) / (top + 1);
      for (let u = 0; u + c <= room; u++) if (row[u] + loss < next[u + c] - 1e-9) { next[u + c] = row[u] + loss; pick[u + c] = { r, u }; }
    }
    row = next; return pick;
  });
  let at = row.reduce((k, v, i) => (v < row[k] - 1e-9 ? i : k), 0);
  for (let k = mods.length - 1; k >= 0; k--) { const p = back[k][at]; changes[mods[k].i] = { rank: saveRank(p.r, mods[k].m) }; at = p.u; }
  const out = withSlots(b, changes);
  const steps = out.slots.flatMap((s, i) => { const m = modAt(s, byU); return m && rankOf(s, m) !== rankOf(b.slots[i], m) ? [{ i, from: rankOf(b.slots[i], m), to: rankOf(s, m) }] : []; });
  return { ok: true, b: out, left: capacity(out, item, byU).left, steps };
}

/** Todo lo que está mal en una build guardada. No cambia nada: para avisar en pantalla. */
export function problems(b, item, byU) {
  byU = modsOf(b, byU);
  const out = [], seen = [];
  b.slots.forEach((s, i) => {
    if (!s.mod) return;
    const m = modAt(s, byU);
    if (!m) return out.push({ i, ...no('unknown') });
    const bad = compat(m, item, s.kind), twin = seen.find(o => o.u === m.u || clash(o, m));
    if (bad) out.push({ i, ...bad });
    if (twin) out.push({ i, ...(twin.u === m.u ? no('repeated') : clash(twin, m)) });
    seen.push(m);
  });
  const { left } = capacity(b, item, byU);
  if (left < 0) out.push({ i: -1, ...no('over', -left) });
  return out;
}

/**
 * Pone al día una build guardada con cualquier versión, sin perder nada: respeta tus polaridades, rangos y campos
 * que no conoce. Si el objeto ya no tiene esa ranura (un Necramech guardado con aura y Exilus), su mod pasa a una
 * ranura normal libre o, si no hay, se guarda en b.fuera. Un mod que no entra se queda donde estaba: lo dice problems().
 * Una polaridad que no existe (un respaldo ajeno o dañado) se cambia por la de fábrica.
 */
export function normalizeBuild(b, item, byU) {
  if (!b || !item) return b;
  const extra = cleanExtras(b);
  byU = modsOf({ rivens: extra.rivens }, byU);
  const old = (Array.isArray(b.slots) ? b.slots : []).filter(s => s && typeof s === 'object');
  const kindOf = s => (['aura', 'stance', 'exilus'].includes(s.kind) ? s.kind : 'mod'), rest = { aura: [], stance: [], exilus: [], mod: [] };
  for (const s of old) rest[kindOf(s)].push(s);
  const clean = s => {
    const m = modAt(s, byU), rank = Number.isFinite(s.rank) ? s.rank : null;
    return { mod: m ? m.u : s.mod || null, rank: s.mod ? rank : null };
  };
  const known = (p, own) => { const x = normPol(p); return p === undefined || (x && !POLS.has(x)) ? own : x; };
  const dual = old.find(s => Array.isArray(s.pol));   // Jade se guardaba con sus dos auras en una sola ranura
  const slots = freshSlots(item).map(f => {
    const s = rest[f.kind].shift();
    if (!s) return { ...f, ...EMPTY };
    return { ...s, kind: f.kind, pol: s === dual ? f.pol : known(s.pol, f.pol), ...clean(s) };
  });
  const fuera = Array.isArray(b.fuera) ? [...b.fuera] : [];
  for (const s of Object.values(rest).flat()) {
    if (!s.mod) { if (known(s.pol, null)) fuera.push({ ...s, kind: kindOf(s) }); continue; }
    const hole = slots.find(x => x.kind === 'mod' && !x.mod);
    if (hole) Object.assign(hole, clean(s)); else fuera.push({ ...s, kind: kindOf(s), ...clean(s) });
  }
  const next = { ...b, ...extra, name: typeof b.name === 'string' && b.name ? b.name : item.n, boost: b.boost !== false, slots };
  if (fuera.length) next.fuera = fuera;
  for (const k of EXTRAS) if (next[k] === undefined) delete next[k];
  return JSON.stringify(next) === JSON.stringify(b) ? b : next;
}

/* ---------- campos de las builds completas: solo pasa lo que tiene la forma correcta ---------- */
const EXTRAS = ['arcanes', 'shards', 'helminth', 'rivens', 'cond', 'frame'];
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), short = (x, n = 200) => typeof x === 'string' && x.length > 0 && x.length <= n;
const whole = (n, top) => Number.isInteger(n) && n >= 0 && n <= top;
const stat = x => (isObj(x) && short(x.k, 120) && Number.isFinite(x.v) && Math.abs(x.v) <= 1e6 ? (Object.keys(x).length === 2 ? x : { k: x.k, v: x.v }) : null);
/** Un Riven guardado o ajeno, revisado. null si no sirve. */
export function cleanRiven(r) {
  if (!isObj(r)) return null;
  const pos = (Array.isArray(r.pos) ? r.pos : []).map(stat).filter(Boolean).slice(0, 3), pol = normPol(r.pol);
  return { weapon: short(r.weapon) ? r.weapon : null, pos, neg: stat(r.neg), rank: whole(r.rank, 8) ? r.rank : 8, pol: POLS.has(pol) ? pol : null, name: typeof r.name === 'string' ? r.name.slice(0, 40) : '' };
}
/** Un id sirve de llave: letras, números, _ y -, y nada que ya signifique algo en un objeto. */
export const okId = k => /^[\w-]{1,48}$/.test(k) && !(k in Object.prototype);
function cleanExtras(b) {
  const out = {}, list = (x, max, fix) => (Array.isArray(x) ? x.slice(0, max).map(v => (isObj(v) ? fix(v) : null)) : undefined);
  if ('arcanes' in b) out.arcanes = list(b.arcanes, 4, a => (short(a.u) ? { u: a.u, rank: whole(a.rank, 10) ? a.rank : null } : null));
  if ('shards' in b) out.shards = list(b.shards, 5, s => (short(s.id, 120) || whole(s.id, 99) ? { id: s.id, tau: !!s.tau, opt: short(s.opt, 120) || whole(s.opt, 99) ? s.opt : null } : null));
  if ('helminth' in b) out.helminth = isObj(b.helminth) && (short(b.helminth.ability, 120) || whole(b.helminth.ability, 1e9)) ? { ability: b.helminth.ability, slot: whole(b.helminth.slot, 4) ? b.helminth.slot : null } : undefined;
  if ('rivens' in b) { const r = isObj(b.rivens) ? Object.entries(b.rivens).flatMap(([k, v]) => { const x = okId(k) && cleanRiven(v); return x ? [[k, x]] : []; }) : []; out.rivens = r.length ? Object.fromEntries(r) : undefined; }
  if ('cond' in b) { const c = isObj(b.cond) ? Object.entries(b.cond).filter(([k, v]) => k.length <= 200 && !(k in Object.prototype) && (v === null || typeof v === 'boolean' || Number.isFinite(v) || short(v, 120))).slice(0, 64) : []; out.cond = c.length ? Object.fromEntries(c) : undefined; }
  if ('frame' in b) out.frame = short(b.frame, 48) ? b.frame : undefined;
  return out;
}

/* ---------- tablas (nombres en inglés y en minúsculas) ---------- */
// Clase real de las armas que el catálogo trae con otra, y ballestas (en el juego heredan los mods de arco).
const FIX_CLASS = {
  'rauta prime': 'Shotgun', 'coda bubonico': 'Shotgun', 'perigale prime': 'Sniper', buzlok: 'Rifle', 'mutalist cernos': 'Bow', 'purgator 1': 'Launcher',
  attica: 'Bow', nagantaka: 'Bow', 'nagantaka prime': 'Bow', zhuge: 'Bow', 'zhuge prime': 'Bow',
};
const SPEARS = new Set(['afentis', 'afentis prime', 'ferrox', 'javlok', 'scourge', 'scourge prime', 'tenet ferrox']);
// Clase de cada arma cuerpo a cuerpo, con el nombre que usan las posturas (las puntas de Zaw tienen dos, según el mango).
const CLASSES = sets({
  'Sword And Shield': 'ack & brunt|argo & vel|cobra & crane|cobra & crane prime|sigma & octantis|silva & aegis|silva & aegis prime|tak & lug|tenet agendus',
  Polearms: 'amanata|cassowar|cyath|dehtat|edun|guandao|guandao prime|kesheg|korumm|kronsh|lesion|mewan|orthos|orthos prime|plague kripath|pupacyst|serro|sydon|tonbo|vaykor sydon',
  Staves: 'amphis|balla|bo|bo prime|broken scepter|cadus|mk1-bo|ooltha|plague keewar|sepfahn|tipedo|tipedo prime',
  Scythes: 'anku|caustacyst|coda caustacyst|dokrahm|ether reaper|galariak prime|harmony|hate|plague keewar|reaper prime|tenet grigori|venato|venato prime',
  Fists: 'ankyros|ankyros prime|furax|furax wraith|mk1-furax|rain & shine|ruvox|tekko|tekko prime',
  Hammers: 'arca titron|coda motovore|ekhein|fragor|fragor prime|heliocor|jat kittag|kuva shildeg|magistar|rabvee|sampotes|sancti magistar|sibear|synoid heliocor|volnus|volnus prime|wolf sledge',
  Warfans: 'arum spinosa|gunsen|gunsen prime|quassus|quassus prime|vericres',
  Whips: 'atterax|galvacord|lecta|scoliac|secura lecta|spinnerex|verdilac',
  'Two-Handed Nikana': 'azothane|pennant|tatsu|tatsu prime|tenet livia',
  Tonfas: 'boltace|dabormu|kronen|kronen prime|ohma|praedos|prisma ohma|telos boltace|tonkkatt',
  Swords: 'broken war|coda mire|cronus|dakra prime|dark sword|ether sword|heat sword|jaw sword|krohkur|mewan|mire|ooltha|pangolin prime|pangolin sword|plasma sword|prisma skana|skana|skana prime',
  Daggers: 'balla|ceramic dagger|dark dagger|heat dagger|innodem|karyst|karyst prime|rakta dark dagger|rumblejack|sheev',
  Glaives: 'cerata|coda pathocyst|falcor|glaive|glaive prime|halikar|halikar wraith|kestrel|kestrel prime|orvius|pathocyst|xoris',
  'Blade And Whip': 'ceti lacera|dorrclave|jat kusar|lacera|mios',
  Sparring: 'coda hirudo|hirudo|kogake|kogake prime|korrudo|obex|prisma obex',
  'Heavy Scythe': 'corufell|corufell prime|hespar|pride|thalys|wrath',
  'Dual Swords': 'dark split-sword|dex dakra|dual cleavers|dual ether|dual heat swords|dual ichor|dual kamas|dual kamas prime|dual keres|dual keres prime|dual raza|dual skana|dual viciss|dual zoren|dual zoren prime|nami skyla|nami skyla prime|prisma dual cleavers|twin basolk|twin krohkur',
  'Heavy Blade': 'dark split-sword|dokrahm|galatine|galatine prime|gram|gram prime|masseter|masseter prime|paracesis|sarofang|sarofang prime|scindo|scindo prime|tenet exec|vitrica|vitrica prime|war|war prime|zenistar',
  Rapiers: 'dehtat|destreza|destreza prime|endura|plague kripath',
  Nikanas: 'dex nikana|dragon nikana|nikana|nikana prime|sepfahn|skiajati|syam',
  'Dual Daggers': 'ether daggers|fang|fang prime|nepheri|okina|okina prime',
  Claws: 'garuda prime talons|garuda talons|keratinos|ripkas|venka|venka prime',
  Machetes: 'cyath|gazal machete|kama|kreska|kronsh|machete|machete wraith|nami solo|prisma machete|prova|prova vandal|rabvee|slaytra',
  'Assault Saw': 'ghoulsaw|kuva ghoulsaw',
  Nunchaku: 'ninkondi|ninkondi prime|pulmonars|shaku',
  Gunblade: 'redeemer|redeemer prime|sarpa|stropha|vastilok',
  'Dual Nikanas': 'sun & moon',
});
// Etiquetas de las armas de fuego.
const TAGS = sets({
  ASSAULT_AMMO: 'acceltra|acceltra prime|aeolak|alternox|alternox prime|ambassador|amprex|argonak|ax-52|basmu|battacor|baza|baza prime|boltor|boltor prime|braton|braton prime|braton vandal|burston|burston prime|buzlok|coda hema|coda synapse|dera|dera vandal|dex sybaris|efv-5 jupiter|flux rifle|fulmin|fulmin prime|glaxion|glaxion vandal|gorgon|gorgon wraith|gotva prime|grakata|grinlok|haalvu|harpak|hema|hind|ignis|ignis wraith|karak|karak wraith|kuva hind|kuva karak|kuva quartakk|kuva zarr|latron|latron prime|latron wraith|mk1-braton|mutalist quanta|opticor|opticor vandal|panthera|panthera prime|paracyst|phenmor|prisma gorgon|prisma grakata|prisma grinlok|prisma tetra|purgator 1|quanta|quanta vandal|quartakk|quellor|reconifex|shedu|simulor|soma|soma prime|stahlta|steflos|steflos prime|stradavar|stradavar prime|supra|supra vandal|sybaris|sybaris prime|synapse|synoid simulor|telos boltor|tenet flux rifle|tenet glaxion|tenet quanta|tenet tetra|tenora|tenora prime|tetra|thornbak|tiberon|tiberon prime|trumna|trumna prime|veldt|vinquibus|zarr|zenith',
  PROJECTILE: 'acceltra|acceltra prime|acrid|aegrit|aeolak|afentis|afentis prime|akbolto|akbolto prime|aksondol|alternox|alternox prime|angstrum|astilla|astilla prime|attica|ballistica|ballistica prime|basmu|battacor|bolto|boltor|boltor prime|bubonico|buzlok|cantare|carmine penta|castanas|catabolyst|cedo|cedo prime|cernos|cernos prime|cestra|cinta|coda bubonico|coda catabolyst|coda hema|coda pox|coda sporothrix|coda tysis|corinth|corinth prime|cyanex|daikyu|daikyu prime|dera|dera vandal|despair|detron|drakgoon|dread|dual cestra|efv-8 mars|epitaph|epitaph prime|euphona prime|evensong|exergis|felarx|ferrox|fulmin|fulmin prime|fusilai|grimoire|haalvu|harpak|hema|hikou|hikou prime|javlok|kohmak|komorex|kompressa|kompressa prime|kulstar|kunai|kuva bramma|kuva chakkhurr|kuva drakgoon|kuva ogris|kuva seer|kuva tonkor|kuva zarr|laetum|lanka|lenz|mara detron|miter|mk1-kunai|mk1-paris|mutalist cernos|mutalist quanta|nagantaka|nagantaka prime|nataruk|nunchasa|ocucor|ogris|onos|panthera|panthera prime|paracyst|paris|paris prime|penta|phenmor|plinx|pox|prisma angstrum|prisma lenz|prisma tetra|prisma twin gremlins|proboscis cernos|purgator 1|quanta|quanta vandal|quatz|quellor|rakta ballistica|rakta cernos|sancti castanas|scourge|scourge prime|scyotid|secura dual cestra|secura penta|seer|shedu|simulor|sonicor|spira|spira prime|sporothrix|stahlta|staticor|steflos|steflos prime|stug|supra|supra vandal|synoid simulor|talons|telos akbolto|telos boltor|tenet detron|tenet envoy|tenet ferrox|tenet plinx|tenet quanta|tenet tetra|tetra|tonkor|torid|trumna|trumna prime|twin gremlins|tysis|veldt|zakti|zakti prime|zarr|zhuge|zhuge prime',
  AOE: 'acceltra|acceltra prime|aegrit|aeolak|akarius|akarius prime|alternox|alternox prime|amprex|angstrum|basmu|bubonico|carmine penta|castanas|coda bubonico|coda pox|efv-8 mars|embolist|epitaph|epitaph prime|ignis|ignis wraith|javlok|kompressa|kompressa prime|kulstar|kuva bramma|kuva chakkhurr|kuva ogris|kuva tonkor|kuva zarr|laetum|lenz|miter|ogris|onos|opticor|opticor vandal|penta|pox|prisma angstrum|prisma lenz|sancti castanas|secura penta|sepulcrum|shedu|simulor|stahlta|staticor|stug|synoid simulor|talons|tenet envoy|tenet plinx|tenet spirex|tonkor|torid|trumna|trumna prime|zakti|zakti prime|zarr',
  IMPACTEXPLODE: 'afentis|afentis prime|javlok|scourge|scourge prime',
  BEAM: 'amprex|atomos|catabolyst|coda catabolyst|coda synapse|convectrix|cycron|embolist|enkaus|flux rifle|gammacor|glaxion|glaxion vandal|ignis|ignis wraith|kuva nukor|nukor|ocucor|panthera|panthera prime|phage|phantasma|phantasma prime|quanta|quanta vandal|spectra|spectra vandal|synapse|synoid gammacor|tenet cycron|tenet flux rifle|tenet glaxion|tenet quanta|tenet spirex',
  ATTICA: 'attica',
  CROSSBOW: 'attica|nagantaka|nagantaka prime|zhuge|zhuge prime',
  SINGLESHOT: 'angstrum|brakk|bronco|bronco prime|carmine penta|castanas|coda pox|detron|epitaph|epitaph prime|euphona prime|exergis|knell|knell prime|kuva bramma|kuva hek|kuva ogris|kuva zarr|lenz|ogris|opticor|opticor vandal|penta|pox|prisma angstrum|prisma lenz|sancti castanas|sancti tigris|secura penta|talons|tigris|tigris prime|torid|twin rogga|vectis|vectis prime|zakti|zarr',
  SNIPER_AMMO: 'coda sporothrix|lanka|lenz|miter|perigale|perigale prime|prisma lenz|rubico|rubico prime|snipetron|snipetron vandal|sporothrix|vectis|vectis prime|vulkar|vulkar wraith',
  DAIKYU: 'daikyu|daikyu prime',
  GRNBOW: 'kuva bramma',
  CRPBOW: 'lenz|prisma lenz',
  MITER: 'miter',
  INFCERNOS: 'mutalist cernos',
  ZHUGE: 'nagantaka|nagantaka prime|zhuge|zhuge prime',
  OMICRUS: 'nataruk',
  DUELISTBOW: 'nunchasa',
  INFBOW: 'proboscis cernos',
  SYNDICATEMODBLOCKED: 'vaykor hek',
  Vectis: 'vectis',
  THROWN: 'aegrit|cantare|despair|fusilai|grimoire|hikou|hikou prime|kunai|mk1-kunai|spira|spira prime',
  SECONDARYSHOTGUN: 'akbronco|akbronco prime|brakk|bronco|bronco prime|detron|euphona prime|kohmak|kuva brakk|mara detron|pyrana|pyrana prime|quatz|tenet detron|twin kohmak',
  DEPLOYABLE: 'castanas|sancti castanas|talons',
});
// Armas de fuego conocidas sin ninguna etiqueta.
const UNTAGGED = new Set('afuris|afuris prime|akjagara|akjagara prime|aklato|aklex|aklex prime|akmagnus|akmagnus prime|aksomati|aksomati prime|akstiletto|akstiletto prime|akvasto|akvasto prime|akzani|arca plasmor|arca scisco|athodai|athodai prime|azima|boar|boar prime|coda bassocyst|dex furis|dual coda torxica|dual toxocyst|furis|hek|higasa|hystrix|hystrix prime|kohm|kraken|kuva kohm|kuva kraken|kuva sobek|kuva twin stubbas|lato|lato prime|lato vandal|lex|lex prime|magnus|magnus prime|marelok|mk1-furis|mk1-strun|pandero|pandero prime|rauta|rauta prime|riot-848|sagek prime|sicarus|sicarus prime|sobek|strun|strun prime|strun wraith|stubba|tenet arca plasmor|tenet diplos|twin grakatas|twin vipers|twin vipers wraith|vadarya prime|vasto|vasto prime|vaykor marelok|velox|velox prime|vesper 77|viper|viper wraith|vondar|zylok|zylok prime|zymos'.split('|'));
// Mods que piden alguna de estas etiquetas.
const NEEDS = sets({
  PROJECTILE: 'adhesive blast|blind shot|cannonade|draining gloom|feathered arrows|heavy warhead|lucky shot|static alacrity|terminal velocity',
  BEAM: 'combustion beam|ruinous extension|sinister reach',
  THROWN: 'concealed explosives',
  ASSAULT_AMMO: 'primed rifle ammo mutation|rifle ammo mutation',
  SNIPER_AMMO: 'primed sniper ammo mutation|sniper ammo mutation',
  LAUNCHER_AMMO: 'primed sniper ammo mutation|sniper ammo mutation',
});
// Mods que no entran en armas con esa etiqueta (SANDMAN es Inaros).
const BLOCKS = sets({
  IMPACTEXPLODE: 'adhesive blast',
  SANDMAN: 'air thrusters|hastened steps|overcharged|quick charge|rising skill|surplus diverters|tempered bound|vital systems bypass',
  AOE: 'blind shot|brain storm|deft tempo|eject magazine|energizing shot|feathered arrows|lucky shot|mending shot|tactical reload',
  SECONDARYSHOTGUN: 'blind shot|heavy warhead|static alacrity',
  SINGLESHOT: 'double tap|draining gloom|full capacity|hydraulic barrel|hydraulic chamber|hydraulic gauge|loaded capacity|loose chamber|loose hatch|loose magazine|maximum capacity|precision munition|synth charge|thundermiter',
  Vectis: 'emergent aftermath',
  MITER: 'feathered arrows|lucky shot',
  DEPLOYABLE: 'heavy warhead',
  PROJECTILE: 'lie in wait',
  ATTICA: 'plan b|soaring strike',
  INFCERNOS: 'plan b',
  CRPBOW: 'plan b|split flights|thunderbolt',
  ZHUGE: 'plan b|soaring strike',
  SYNDICATEMODBLOCKED: 'scattered justice',
  DAIKYU: 'soaring strike',
  CROSSBOW: 'split flights',
  GRNBOW: 'split flights',
  INFBOW: 'split flights',
  OMICRUS: 'split flights',
  DUELISTBOW: 'split flights',
});
// Mods que el juego no deja llevar juntos y que no se notan por el nombre.
const TOGETHER = [
  'adept surge|air thrusters|calculated spring|rising skill|tempered bound',
  'adrenaline boost|heightened reflexes',
  'amalgam argonak metal auger|metal auger',
  'amalgam barrel diffusion|galvanized diffusion',
  'amalgam furax body count|body count',
  'amalgam javlok magazine warp|magazine warp',
  'amalgam javlok magazine warp|primed magazine warp',
  'amalgam ripkas true steel|galvanized steel|sacrificial steel|true steel',
  'amalgam serration|higasa serration',
  'amanata pressure|pressure point|sacrificial pressure',
  'amanata pressure|primed pressure point|sacrificial pressure',
  "amar's anguish|boreal's anguish|nira's anguish",
  "amar's hatred|boreal's hatred|nira's hatred",
  'argon scope|galvanized scope',
  'assimilate|singularity',
  'aviator|ironclad flight',
  'barrel diffusion|galvanized diffusion',
  'battering maneuver|firewalker|ice spring|lightning dash|mobilize|patagium|piercing step|rending turn|toxic flight',
  'berserker fury|fury',
  'berserker fury|primed fury',
  'blunderbuss|critical deceleration',
  'chilling globe|cold front',
  'comet rounds|ripper rounds|serrated rounds',
  'concealed explosives|energizing shot',
  'counterweight|serrated edges|sharpened blade',
  'crash shot|flak shot|shred shot',
  'creeping bullseye|pistol gambit',
  'creeping bullseye|primed pistol gambit',
  'critical delay|point strike',
  'deceptive bond|savior decoy',
  'double tap|hydraulic gauge|loose hatch|maximum capacity',
  'empowered quiver|power of three',
  'enraged|hysterical assault',
  'fass canticle|jahu canticle|khra canticle|lohk canticle',
  'fatal acceleration|galvanized acceleration',
  'feathered arrows|lucky shot',
  'full capacity|hydraulic barrel|loose magazine',
  'galvanized aptitude|rifle aptitude',
  'galvanized chamber|split chamber|split flights',
  'galvanized crosshairs|hydraulic crosshairs',
  'galvanized elementalist|melee elementalist',
  "galvanized hell|hell's chamber",
  'galvanized reflex|reflex coil',
  'galvanized savvy|shotgun savvy',
  'galvanized shot|sure shot',
  'healing flame|purifying flames',
  'higasa serration|serration',
  'higasa serration|spectral serration',
  'hydraulic chamber|loaded capacity|loose chamber',
  'hydraulic gauge|loose hatch|maximum capacity|precision munition',
  'impaler munitions|meteor munitions|razor munitions',
  'mending shot|thunderbolt',
  'napalm grenades|tether grenades',
  'netra invocation|ris invocation|vome invocation|xata invocation',
  'purging slash|surging dash',
  'quick return|rebound|volatile quick return|volatile rebound',
  'recharge barrier|transistor shield',
  'rumbled|titanic rumbler',
  'steel fiber|umbral fiber',
].map(g => new Set(g.split('|')));
