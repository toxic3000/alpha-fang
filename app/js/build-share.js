// Compartir y comparar builds. Sin pantalla, sin guardar nada y sin red: solo entra y sale texto y objetos.
//
// Un código es «AFB1-» + los bytes de la build en base 64 (con + y - para que Discord y WhatsApp no lo alteren).
// Lleva: objeto, rango, reactor, ranuras, Rivens puestos, arcanos, fragmentos, Helminth, condiciones y nombre.
// No lleva: id, fechas, lo apartado en b.fuera, Rivens sin poner ni nada tuyo aparte del nombre que tú escribes.
// Lo que llega en un código es ajeno: se valida todo. Lo imposible da error; lo que tu catálogo no tiene se quita y se avisa.
//
// refs = shareRefs({ catalog, arcanes, rivens, abilities?, shards?, helminth? })  (los json de app/data; se hace una vez)
//   shards y helminth: lista de ids, de { id, opts? } u objeto con los ids como llaves. Si se dan, lo que no esté ahí no entra.
//   Las de helminth pueden llevar buff: true; alone: { Warframe: la única habilidad que puede cambiar por una de esas }.
// helBlock(habilidad, item, ranura, refs) → '' si puede ir ahí, 'own' (ya la tiene) o el nombre de la única que puede sustituir
// encodeBuild(b, refs, { name? }) → { ok, code, notices } | { ok: false, code: '', err, why }   name: '' para no mandar el nombre
// readCode(text, refs)            → { ok, b, item, notices } | { ok: false, err, why }   b viene sin id ni at: los pone quien la guarda
//   text puede ser el mensaje entero de Discord. notices: [{ code, part, i, why }], why ya se puede mostrar.
// shareText(b, refs, { t, code, stats, assume, shardText, rivenText }) → texto para Discord, de 2000 caracteres o menos
// compareBuilds(a, b, refs, { statsA, statsB, lower }) → ver abajo
import { normalizeBuild, normPol, findMod, indexMods, problems, exclusive, capacity, formaCount, levelOf, arcaneFits, arcaneSlots } from './builds-core.js';

export const PREFIX = 'AFB', VERSION = 1;
export const LIMITS = { text: 8000, code: 1200, slots: 16, rivens: 4, arcanes: 4, shards: 5, cond: 64, name: 60, rivenName: 40, key: 120, discord: 2000 };

export const SHARE_WHY = {
  none: 'Ahí no hay un código de build. Empieza con AFB1-.',
  long: 'Ese texto es demasiado largo para ser un código de build.',
  newer: 'Ese código es de una versión más nueva de Alfa Fang. Actualiza la app para abrirlo.',
  broken: 'El código está incompleto o cambiado. Pide que te lo copien otra vez.',
  invalid: 'El código trae datos que no son válidos, así que no se abrió.',
  range: 'El código trae un número fuera de lo posible, así que no se abrió.',
  item: 'Ese código es de un equipo que no está en tu catálogo. Puede que falte actualizar la app.',
  big: 'Esta build lleva demasiados datos para un solo código.',
  mod: '{1}: ese mod no está en tu catálogo y se quedó fuera.',
  rank: '{1}: el rango pasaba del máximo y se bajó.',
  room: '{1}: ya no existe esa ranura y su mod se quedó fuera.',
  riven: '{1}: tu catálogo no reconoce ese Riven y se quedó fuera.',
  rivenSlot: '{1}: ahí no puede ir un Riven y se quedó fuera.',
  arcane: 'Arcano {1}: no está en tu catálogo y se quedó fuera.',
  arcaneRank: 'Arcano {1}: el rango pasaba del máximo y se bajó.',
  arcaneTwice: 'Arcano {1}: estaba repetido y se quedó fuera.',
  arcaneNo: 'Arcano {1}: no va en ese hueco de este equipo y se quedó fuera.',
  shardNo: 'Los fragmentos de Archon solo van en una Warframe y se quedaron fuera.',
  helminthNo: 'Helminth solo va en una Warframe y se quedó fuera.',
  helminthSlot: 'El código no dice qué habilidad sustituye la de Helminth, así que se quedó fuera.',
  helminthOwn: 'Esta Warframe no puede llevar esa habilidad de Helminth porque ya la tiene. Se quedó fuera.',
  helminthOnly: 'Esa habilidad de Helminth aquí solo puede sustituir a {1}. Se quedó fuera.',
  shard: 'Fragmento {1}: no está en tu catálogo y se quedó fuera.',
  helminth: 'La habilidad de Helminth no está en tu catálogo y se quedó fuera.',
  cond: 'Una condición encendida no está en tu versión y se quedó fuera.',
  kinds: 'Solo se comparan builds del mismo tipo de equipo.',
};
/** Para el diccionario de inglés: motivos y palabras de shareText. */
export const SHARE_EN = {
  [SHARE_WHY.none]: 'There is no build code there. It starts with AFB1-.',
  [SHARE_WHY.long]: 'That text is too long to be a build code.',
  [SHARE_WHY.newer]: 'That code is from a newer version of Alfa Fang. Update the app to open it.',
  [SHARE_WHY.broken]: 'The code is incomplete or altered. Ask for it to be copied again.',
  [SHARE_WHY.invalid]: 'The code carries data that is not valid, so it was not opened.',
  [SHARE_WHY.range]: 'The code carries an impossible number, so it was not opened.',
  [SHARE_WHY.item]: 'That code is for gear that is not in your catalog. The app may need an update.',
  [SHARE_WHY.big]: 'This build carries too much data for a single code.',
  [SHARE_WHY.mod]: '{1}: that mod is not in your catalog and was left out.',
  [SHARE_WHY.rank]: '{1}: the rank was above the maximum and was lowered.',
  [SHARE_WHY.room]: '{1}: that slot no longer exists and its mod was left out.',
  [SHARE_WHY.riven]: '{1}: your catalog does not recognize that Riven and it was left out.',
  [SHARE_WHY.rivenSlot]: '{1}: a Riven cannot go there and it was left out.',
  [SHARE_WHY.arcane]: 'Arcane {1}: it is not in your catalog and was left out.',
  [SHARE_WHY.arcaneRank]: 'Arcane {1}: the rank was above the maximum and was lowered.',
  [SHARE_WHY.arcaneTwice]: 'Arcane {1}: it was repeated and was left out.',
  [SHARE_WHY.arcaneNo]: 'Arcane {1}: it does not go in that slot on this gear and was left out.',
  [SHARE_WHY.shardNo]: 'Archon Shards only go on a Warframe and were left out.',
  [SHARE_WHY.helminthNo]: 'Helminth only goes on a Warframe and was left out.',
  [SHARE_WHY.helminthSlot]: 'The code does not say which ability the Helminth one replaces, so it was left out.',
  [SHARE_WHY.helminthOwn]: 'This Warframe cannot take that Helminth ability because it already has it. It was left out.',
  [SHARE_WHY.helminthOnly]: 'That Helminth ability can only replace {1} here. It was left out.',
  [SHARE_WHY.shard]: 'Shard {1}: it is not in your catalog and was left out.',
  [SHARE_WHY.helminth]: 'The Helminth ability is not in your catalog and was left out.',
  [SHARE_WHY.cond]: 'An active condition is not in your version and was left out.',
  [SHARE_WHY.kinds]: 'Only builds for the same type of gear can be compared.',
  Aura: 'Aura', Postura: 'Stance', Exilus: 'Exilus', Ranura: 'Slot', Rango: 'Rank', Reactor: 'Reactor', Catalizador: 'Catalyst',
  'Números con': 'Numbers with', Capacidad: 'Capacity', Arcanos: 'Arcanes', Fragmentos: 'Shards', Helminth: 'Helminth', 'en lugar de': 'instead of', 'Build sin nombre': 'Unnamed build',
  'Para abrirla en Alfa Fang, copia este código:': 'To open it in Alfa Fang, copy this code:',
};
const say = (code, arg) => SHARE_WHY[code].replace('{1}', arg ?? '');

/* ---------- referencias: cada nombre interno viaja como una huella de 32 bits ---------- */
export function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
/** huella → texto. Si dos textos distintos chocaran, esa huella no se usa: mejor avisar que poner otra cosa. */
function table(list) {
  const out = new Map();
  for (const s of list) { if (typeof s !== 'string' || !s) continue; const h = hash32(s); out.set(h, out.has(h) && out.get(h) !== s ? null : s); }
  return out;
}
/** ids con su dato, venga como lista de textos, lista de { id } u objeto. null = no hay lista y no se puede revisar. */
function listed(x) {
  if (!x) return null;
  if (x instanceof Map) return x;
  if (Array.isArray(x)) return new Map(x.map(e => (e && typeof e === 'object' ? [e.id, e] : [e, null])));
  return new Map(Object.entries(x));
}
export function shareRefs({ catalog, arcanes, rivens, abilities, shards, helminth, alone = {} } = {}) {
  const items = catalog?.items || [], mods = catalog?.mods || [], arcs = arcanes?.arcanes || [], frames = abilities?.frames || {};
  const attrs = new Map(), types = {};
  for (const [ty, { attributes }] of Object.entries(rivens?.types || {})) {
    types[ty] = new Map();
    for (const a of attributes) for (const k of [a.tag, a.slug, a.name]) {
      types[ty].set(k, a);
      const old = attrs.get(k);
      attrs.set(k, { n: a.name, base: Math.max(Math.abs(a.base), old?.base || 0), unit: a.unit, canBeBuff: a.canBeBuff || !!old?.canBeBuff, canBeCurse: a.canBeCurse || !!old?.canBeCurse });
    }
  }
  const weapons = new Map(items.flatMap(i => [i.u, i.n, i.en].filter(Boolean).map(k => [k, null])));   // sin tipo de Riven conocido
  for (const w of rivens?.weapons || []) for (const k of [w.u, w.slug, w.n]) weapons.set(k, w);
  const okShards = listed(shards), okHelminth = listed(helminth);
  const words = [...mods.map(m => m.u), ...arcs.map(a => a.u), ...Object.values(frames).flatMap(f => (f.abilities || []).map(a => a.n)), ...(okShards?.keys() || []), ...(okHelminth?.keys() || [])];
  return {
    items: new Map(items.map(i => [i.u, i])), byU: indexMods(mods), arcs: new Map(arcs.map(a => [a.u, a])), attrs, types, weapons, frames, shards: okShards, helminth: okHelminth, alone,
    h: { items: table(items.map(i => i.u)), mods: table(mods.map(m => m.u)), arcs: table(arcs.map(a => a.u)), attrs: table(attrs.keys()), weapons: table(weapons.keys()), words: table(words) },
  };
}

const isFrame = i => i.c === 'warframes' && i.t !== 'Necramech';
/** Regla de Helminth (wiki Helminth, 24-dic-2026): no la que ya tiene, y las de aumentar daño solo en su lugar en algunas Warframes. */
export function helBlock(ability, item, slot, { frames, helminth, alone }) {
  const own = frames[item.u]?.abilities || [], only = helminth?.get(ability)?.buff && alone[(item.en || item.n).replace(/ (Prime|Umbra)$/, '')];
  return own.some(a => a.n === ability) ? 'own' : only && slot !== null && own[slot]?.n !== only ? only : '';
}

/* ---------- bytes ---------- */
class Bad extends Error { constructor(code) { super(code); this.code = code; } }
const bad = (code = 'invalid') => { throw new Bad(code); };
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-';
const DIG = new Map([...ABC].map((c, i) => [c, i]));
function to64(bytes) {
  let out = '', acc = 0, bits = 0;
  for (const x of bytes) { acc = acc << 8 | x; bits += 8; while (bits >= 6) { bits -= 6; out += ABC[acc >> bits & 63]; } acc &= (1 << bits) - 1; }
  return bits ? out + ABC[acc << 6 - bits & 63] : out;
}
function from64(s) {
  const out = []; let acc = 0, bits = 0;
  for (const c of s) { const d = DIG.get(c); if (d === undefined) return null; acc = acc << 6 | d; bits += 6; if (bits >= 8) { bits -= 8; out.push(acc >> bits & 255); } acc &= (1 << bits) - 1; }
  return bits >= 6 || acc ? null : out;   // sobra una letra o traía bits de más
}
function crc32(bytes) {
  let c = ~0;
  for (const x of bytes) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); }
  return ~c >>> 0;
}
const four = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
const seal = (body, head) => four(crc32([...[...head].map(c => c.charCodeAt(0)), ...body]));

const T = { none: 0, int: 1, ref: 2, text: 3, yes: 4, no: 5, num: 6 };
const SAFE = /^[\p{L}\p{N} _/.:+'’()%,|#=-]+$/u;   // nombres internos y llaves: nada que sirva para HTML
const safeKey = s => typeof s === 'string' && s.length <= LIMITS.key && SAFE.test(s) && !s.split(/[.:/|]/).some(p => p in Object.prototype);
/** Números con hasta 6 decimales y sin pasar de mil millones. */
const canNum = v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9;

class Writer {
  constructor() { this.o = []; }
  byte(n) { this.o.push(n & 255); }
  u32(n) { this.o.push(...four(n)); }
  uint(n) { while (n > 127) { this.o.push(n % 128 | 128); n = Math.floor(n / 128); } this.o.push(n); }
  num(v) {
    let e = 0, n = Math.abs(v);
    while (e < 6 && Math.abs(n * 10 ** e - Math.round(n * 10 ** e)) > 1e-7) e++;
    n = Math.round(n * 10 ** e); this.byte(e | (v < 0 && n ? 8 : 0)); this.uint(n);
  }
  text(s) { const x = new TextEncoder().encode(s); this.uint(x.length); for (const c of x) this.o.push(c); }
  /** Valor suelto: nada, sí o no, número o un nombre (como huella si se conoce). false = no se puede mandar. */
  atom(v, words) {
    if (v == null) this.byte(T.none);
    else if (typeof v === 'boolean') this.byte(v ? T.yes : T.no);
    else if (Number.isSafeInteger(v) && v >= 0 && v <= 1e9) { this.byte(T.int); this.uint(v); }
    else if (canNum(v)) { this.byte(T.num); this.num(v); }
    else if (typeof v === 'string' && words.get(hash32(v)) === v) { this.byte(T.ref); this.u32(hash32(v)); }
    else if (safeKey(v)) { this.byte(T.text); this.text(v); }
    else return false;
    return true;
  }
}
const UNKNOWN = Symbol('no está en tu catálogo');
class Reader {
  constructor(o) { this.o = o; this.p = 0; }
  byte(max = 255) { if (this.p >= this.o.length) bad(); const n = this.o[this.p++]; return n > max ? bad('range') : n; }
  u32() { return (this.byte() * 0x1000000 + (this.byte() << 16) + (this.byte() << 8) + this.byte()) >>> 0; }
  uint(max) {
    let n = 0, k = 1;
    for (let i = 0; i < 8; i++) { const x = this.byte(); n += (x & 127) * k; k *= 128; if (x < 128) return (i && !x) ? bad() : n > max ? bad('range') : n; }
    return bad('range');
  }
  num() {
    const f = this.byte(), e = f & 7; if (f > 15 || e > 6) bad();
    const v = this.uint(1e15) / 10 ** e; if (v > 1e9) bad('range');
    return f & 8 ? -v : v;
  }
  text(max) {
    const n = this.uint(max * 4); if (this.p + n > this.o.length) bad();
    let s; try { s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(this.o.slice(this.p, this.p += n))); } catch { bad(); }
    return s;
  }
  atom(words) {
    const k = this.byte();
    if (k === T.none) return null;
    if (k === T.yes || k === T.no) return k === T.yes;
    if (k === T.int) return this.uint(1e9);
    if (k === T.num) return this.num();
    if (k === T.ref) return words.get(this.u32()) ?? UNKNOWN;
    if (k !== T.text) bad();
    const s = this.text(LIMITS.key); return safeKey(s) ? s : bad();
  }
}

/* ---------- texto libre: el nombre de la build y el del Riven ---------- */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/u;
/** Una sola línea, sin caracteres invisibles ni que volteen el texto, y sin < ni >. */
export function cleanName(s, max = LIMITS.name) {
  const one = String(s ?? '').replace(/\s+/g, ' ').replace(new RegExp(HIDDEN, 'gu'), '').replace(/</g, '‹').replace(/>/g, '›').normalize('NFC').trim();
  return [...one].slice(0, max).join('').trim();
}
const readName = (r, max) => { const s = r.text(max); return /[<>]/.test(s) || HIDDEN.test(s) || [...s].length > max ? bad() : cleanName(s, max); };

/* ---------- Rivens ---------- */
const RIVEN = 'riven:';
const rivenAt = (b, s) => (typeof s?.mod === 'string' && s.mod.startsWith(RIVEN) && b.rivens && Object.hasOwn(b.rivens, s.mod.slice(RIVEN.length)) ? b.rivens[s.mod.slice(RIVEN.length)] : null);
const isRiven = s => typeof s?.mod === 'string' && s.mod.startsWith(RIVEN);
/** Tope amplio para una estadística: rango 8, mejor tirada y disposición de 1.6, contada en % o en fracción. */
const statTop = a => Math.abs(a.base) * 90 * 1.2375 * 1.1 * 1.6 * (['percent', 'multiply'].includes(a.unit) ? 100 : 1) + 1;
const rivenItem = i => ['primary', 'secondary', 'melee'].includes(i.c) || i.t === 'Arch-Gun';
const stats = list => (Array.isArray(list) ? list : []).filter(x => x && typeof x.k === 'string' && x.k);

/* ---------- escribir ---------- */
const POLS = [null, 'madurai', 'vazarin', 'naramon', 'zenurik', 'unairu', 'penjaga', 'umbra', 'universal'];
const KINDS = ['aura', 'stance', 'exilus', 'mod'];
const polId = p => Math.max(0, POLS.indexOf(normPol(p)));
const rankByte = (rank, max = 10) => (Number.isFinite(rank) ? Math.min(max, Math.max(0, Math.round(rank))) : 255);
const F = { boost: 1, level: 2, arcanes: 4, shards: 8, helminth: 16, cond: 32, name: 64 };

export function encodeBuild(b, refs, { name = b?.name } = {}) {
  const item = refs.items.get(b?.u), fail = err => ({ ok: false, code: '', err, why: say(err) });
  if (!item) return fail('item');
  const n = normalizeBuild(b, item, refs.byU), lost = [], w = new Writer(), title = cleanName(name);
  const arr = (x, max) => (Array.isArray(x) && x.some(Boolean) ? x.slice(0, max) : null);
  const arcanes = arr(n.arcanes, LIMITS.arcanes), shards = arr(n.shards, LIMITS.shards), cond = Object.entries(n.cond && typeof n.cond === 'object' ? n.cond : {});
  const level = n.level == null ? null : levelOf(n, item), hel = n.helminth?.ability != null ? n.helminth : null;
  if (cond.length > LIMITS.cond) return fail('big');
  w.u32(hash32(item.u));
  w.byte((n.boost ? F.boost : 0) | (level != null ? F.level : 0) | (arcanes ? F.arcanes : 0) | (shards ? F.shards : 0) | (hel ? F.helminth : 0) | (cond.length ? F.cond : 0) | (title ? F.name : 0));
  if (level != null) w.byte(level);
  const rivens = [], rid = new Map();
  w.byte(n.slots.length);
  n.slots.forEach((s, i) => {
    const m = findMod(refs.byU, s.mod), r = rivenAt(n, s), rank = rankByte(s.rank, r ? 8 : m?.r);
    if (isRiven(s) && !r) lost.push(note('riven', 'slot', i, slotLabel(n.slots, i)));
    const what = r ? 3 : !s.mod || isRiven(s) ? 0 : rank === 255 ? 1 : 2;
    w.byte(polId(s.pol) << 4 | KINDS.indexOf(s.kind) << 2 | what);
    if (what === 3) { if (!rid.has(s.mod)) { rid.set(s.mod, rivens.length); rivens.push(r); } w.byte(rid.get(s.mod)); w.byte(rank); }
    else if (what) { w.u32(hash32(m?.u || String(s.mod))); if (what === 2) w.byte(rank); }
  });
  if (rivens.length > LIMITS.rivens) return fail('big');
  w.byte(rivens.length);
  for (const r of rivens) {
    const pos = stats(r.pos), neg = stats([r.neg])[0], all = [...pos, ...(neg ? [neg] : [])];
    if (pos.length > 3 || all.some(x => !canNum(x.v))) return fail('range');
    w.byte(polId(r.pol) << 4 | (neg ? 8 : 0) | pos.length); w.byte(rankByte(r.rank, 8));
    w.u32(r.weapon ? hash32(String(r.weapon)) : 0);
    for (const x of all) { w.u32(hash32(x.k)); w.num(x.v); }
    w.text(cleanName(r.name, LIMITS.rivenName));
  }
  if (arcanes) {
    w.byte(arcanes.length);
    for (const a of arcanes) { if (!a?.u) { w.byte(0); continue; } const rank = rankByte(a.rank, refs.arcs.get(a.u)?.max); w.byte(rank === 255 ? 1 : 2); w.u32(hash32(String(a.u))); if (rank !== 255) w.byte(rank); }
  }
  const atoms = (list, code, i) => { const t = new Writer(); if (list.every(v => t.atom(v, refs.h.words))) return t.o; lost.push(note(code, code, i, i + 1)); return null; };
  if (shards) {
    w.byte(shards.length);
    shards.forEach((s, i) => { const x = s?.id != null && atoms([s.id, s.opt], 'shard', i); w.byte(x ? 1 | (s.tau ? 2 : 0) : 0); if (x) w.o.push(...x); });
  }
  if (hel) w.o.push(...(atoms([hel.ability, hel.slot], 'helminth', 0) || [T.none, T.none]));
  if (cond.length) {
    const ok = cond.map(([k, v], i) => (safeKey(k) || refs.h.words.get(hash32(k)) === k ? atoms([k, v], 'cond', i) : (lost.push(note('cond', 'cond', i)), null))).filter(Boolean);
    w.byte(ok.length); for (const x of ok) w.o.push(...x);
  }
  if (title) w.text(title);
  const head = PREFIX + VERSION + '-', code = head + to64([...w.o, ...seal(w.o, head)]);
  if (code.length > LIMITS.code) return fail('big');
  const back = readCode(code, refs);   // se abre como lo haría quien lo reciba: así un código nuestro nunca sale malo
  if (!back.ok) return fail(back.err);
  const out = (n.fuera || []).filter(s => s?.mod).map((s, i) => note('room', 'fuera', i, KIND[s.kind] || KIND.mod));
  return { ok: true, code, notices: [...lost, ...out, ...back.notices] };
}

/* ---------- leer ---------- */
const KIND = { aura: 'Aura', stance: 'Postura', exilus: 'Exilus', mod: 'Ranura' };
/** «Aura», «Aura 2», «Ranura 3»: como en el tablero. */
function slotLabel(slots, i) {
  const k = slots[i].kind, same = slots.filter(s => s.kind === k).length, at = slots.slice(0, i + 1).filter(s => s.kind === k).length;
  return KIND[k] + (k === 'mod' || same > 1 ? ' ' + at : '');
}
const note = (code, part, i, arg) => ({ code, part, i, why: say(code, arg) });
const once = list => { const seen = new Set(); return list.filter(x => !seen.has(x.why) && seen.add(x.why)); };

/** El código dentro de un texto cualquiera: { v, head, data } o el motivo. */
function pick(text) {
  const s = typeof text === 'string' ? text : '';
  if (s.length > LIMITS.text) return 'long';
  const m = /(?:^|[^A-Za-z0-9])AFB(\d{1,3})-([A-Za-z0-9+-]+)/.exec(s);
  if (!m) return /AFB\d{1,3}-?\s*$/.test(s) ? 'broken' : 'none';
  if (+m[1] !== VERSION) return +m[1] > VERSION ? 'newer' : 'broken';
  const data = [m[2]], solo = s.replace(/[\s`]/g, '');   // un código partido en renglones se vuelve a unir
  if (/^AFB\d{1,3}-[A-Za-z0-9+-]+$/.test(solo)) data.push(solo.slice(solo.indexOf('-') + 1));
  return { head: PREFIX + VERSION + '-', data };
}
export function readCode(text, refs) {
  const fail = err => ({ ok: false, err, why: say(err) }), p = pick(text);
  if (typeof p === 'string') return fail(p);
  if (p.data.every(d => d.length > LIMITS.code)) return fail('long');
  let body = null;
  for (const d of p.data) {
    const o = d.length <= LIMITS.code && from64(d);
    if (o && o.length > 4 && seal(o.slice(0, -4), p.head).every((x, i) => x === o[o.length - 4 + i])) { body = o.slice(0, -4); break; }
  }
  if (!body) return fail('broken');
  try { return parse(new Reader(body), refs); } catch (e) { if (e instanceof Bad) return fail(e.code); throw e; }
}
function parse(r, refs) {
  const { h } = refs, notices = [], item = refs.items.get(h.items.get(r.u32())) || bad('item');
  const flags = r.byte(127), b = { name: item.n, u: item.u, boost: !!(flags & F.boost) };
  if (flags & F.level) { b.level = r.byte(40); b.level = levelOf(b, item); }
  const raw = Array.from({ length: r.byte(LIMITS.slots) }, () => {
    const x = r.byte(), what = x & 3, s = { kind: KINDS[x >> 2 & 3], pol: x >> 4 < POLS.length ? POLS[x >> 4] : bad(), mod: null, rank: null };
    if (what === 3) { s.riven = r.byte(); const k = r.byte(); s.rank = k === 255 ? null : k > 8 ? bad('range') : k; }
    else if (what) { s.ref = r.u32(); if (what === 2) s.rank = r.byte(10); }
    return s;
  });
  const rivens = Array.from({ length: r.byte(LIMITS.rivens) }, () => readRiven(r, refs));
  if (raw.some(s => s.riven >= rivens.length) || rivens.some((_, i) => !raw.some(s => s.riven === i))) bad();
  b.slots = raw.map(({ ref, riven, ...s }, i) => {
    const label = slotLabel(raw, i), empty = { ...s, mod: null, rank: null };
    if (riven !== undefined) {
      if (s.kind !== 'mod' || !rivenItem(item)) { notices.push(note('rivenSlot', 'slot', i, label)); return empty; }
      if (!rivens[riven]) { notices.push(note('riven', 'slot', i, label)); return empty; }
      (b.rivens ||= {})['r' + (riven + 1)] = rivens[riven];   // el id es nuestro: el del otro ni viaja
      return { ...s, mod: RIVEN + 'r' + (riven + 1) };
    }
    if (ref === undefined) return s;
    const m = refs.byU.get(h.mods.get(ref));
    if (!m) { notices.push(note('mod', 'slot', i, label)); return empty; }
    if (s.rank > m.r) notices.push(note('rank', 'slot', i, label));
    return { ...s, mod: m.u, rank: s.rank == null || s.rank >= m.r ? null : s.rank };
  });
  const used = new Set();
  if (flags & F.arcanes) b.arcanes = Array.from({ length: r.byte(LIMITS.arcanes) }, (_, i) => {
    const k = r.byte(2); if (!k) return null;
    const a = refs.arcs.get(h.arcs.get(r.u32())), rank = k === 2 ? r.byte(10) : null;
    if (!a) { notices.push(note('arcane', 'arcane', i, i + 1)); return null; }
    if (used.has(a.u)) { notices.push(note('arcaneTwice', 'arcane', i, i + 1)); return null; }
    if (i >= arcaneSlots(item).length || !arcaneFits(a, item, i)) { notices.push(note('arcaneNo', 'arcane', i, i + 1)); return null; }
    used.add(a.u); if (rank > a.max) notices.push(note('arcaneRank', 'arcane', i, i + 1));
    return { u: a.u, rank: rank == null ? null : Math.min(rank, a.max) };
  });
  if (flags & F.shards) b.shards = Array.from({ length: r.byte(LIMITS.shards) }, (_, i) => {
    const k = r.byte(3); if (!k) return null; if (k === 2) bad();
    const id = r.atom(h.words), opt = r.atom(h.words), small = v => v == null || typeof v === 'string' || (Number.isInteger(v) && v < 100);
    if (id === UNKNOWN || opt === UNKNOWN || !hasShard(refs, id, opt)) { notices.push(note('shard', 'shard', i, i + 1)); return null; }
    return id != null && small(id) && small(opt) ? { id, tau: k === 3, opt } : bad();
  });
  if (b.shards?.some(Boolean) && !isFrame(item)) { notices.push(note('shardNo', 'shard', 0)); delete b.shards; }
  if (flags & F.helminth) {
    const ability = r.atom(h.words), slot = r.atom(h.words), no = typeof ability === 'string' && slot !== null ? helBlock(ability, item, slot, refs) : '';
    if (slot !== null && !(Number.isInteger(slot) && slot <= 4)) bad();
    if (ability === UNKNOWN || (refs.helminth && ability !== null && !refs.helminth.has(ability) && !refs.helminth.has(String(ability)))) notices.push(note('helminth', 'helminth', 0));
    else if (ability !== null && !isFrame(item)) notices.push(note('helminthNo', 'helminth', 0));
    else if (ability !== null && slot === null) notices.push(note('helminthSlot', 'helminth', 0));
    else if (no) notices.push(no === 'own' ? note('helminthOwn', 'helminth', 0) : note('helminthOnly', 'helminth', 0, no));
    else if (typeof ability === 'string' || (Number.isInteger(ability) && ability >= 0)) b.helminth = { ability, slot };
    else if (ability !== null) bad();
  }
  if (flags & F.cond) for (let i = 0, n = r.byte(LIMITS.cond); i < n; i++) {
    const k = r.atom(h.words), v = r.atom(h.words);
    if (k === UNKNOWN || v === UNKNOWN) { notices.push(note('cond', 'cond', i)); continue; }
    if (typeof k !== 'string' || (b.cond && Object.hasOwn(b.cond, k))) bad();
    (b.cond ||= {})[k] = v;
  }
  if (flags & F.name) b.name = readName(r, LIMITS.name) || item.n;
  if (r.p !== r.o.length) bad();
  const { fuera, ...out } = normalizeBuild(b, item, refs.byU);
  (fuera || []).filter(s => s.mod).forEach((s, i) => notices.push(note('room', 'fuera', i, KIND[s.kind])));
  // Un mod que no va en esa ranura se queda, igual que en tus builds, pero se dice.
  for (const x of problems(out, item, refs.byU)) if (x.i >= 0 && !isRiven(out.slots[x.i])) notices.push({ code: x.code, part: 'slot', i: x.i, why: `${slotLabel(out.slots, x.i)}: ${x.why}` });
  return { ok: true, b: out, item, notices: once(notices) };
}
function hasShard({ shards }, id, opt) {
  if (!shards) return true;
  const key = shards.has(id) ? id : String(id);
  if (!shards.has(key)) return false;
  const opts = shards.get(key)?.opts;
  return opt == null || !Array.isArray(opts) || (typeof opt === 'number' ? opt < opts.length : opts.some(o => o === opt || o?.id === opt));
}
/** null si es de un arma o con una estadística que tu catálogo no tiene. */
function readRiven(r, { h, attrs, types, weapons }) {
  const x = r.byte(), n = x & 7, pol = x >> 4 < POLS.length ? POLS[x >> 4] : bad(), k = r.byte();
  if (n > 3) bad('range');
  if (k !== 255 && k > 8) bad('range');
  const wh = r.u32(), weapon = wh ? h.weapons.get(wh) : null, own = types[weapons.get(weapon)?.type] || attrs, seen = new Set();
  let ok = weapon !== undefined;
  const stat = curse => {
    const key = h.attrs.get(r.u32()), v = r.num(), a = attrs.get(key), mine = own.get(key);
    if (!a || !mine || !(curse ? mine.canBeCurse : mine.canBeBuff)) { ok = false; return null; }
    if (Math.abs(v) > statTop(a)) bad('range');
    if (seen.has(a.n)) bad(); seen.add(a.n);
    return { k: key, v };
  };
  const pos = Array.from({ length: n }, () => stat(false)), neg = x & 8 ? stat(true) : null, name = readName(r, LIMITS.rivenName);
  return ok ? { weapon, pos, neg, rank: k === 255 ? 8 : k, pol, name } : null;
}

/* ---------- texto para Discord ---------- */
/** Texto ajeno dentro de un mensaje: sin formato de Discord y sin menciones que avisen a nadie. */
const md = s => cleanName(s, 80).replace(/[\\*_~`|[\]()#]/g, '\\$&').replace(/@/g, '@\u200b').replace(/:\/\//g, ':\u200b//');
const rankText = (rank, max) => (max > 0 ? ` ${rank ?? max}/${max}` : '');
/**
 * t traduce una palabra suelta; code es el que dio encodeBuild; stats: [{ label, value }] ya con formato;
 * assume: [{ label, value }] de qué dependen esos números (combo, condiciones…): sin eso no se entienden.
 * shardText(fragmento) y rivenText(estadística, esNegativa, rango) dan el texto de cada uno, si quien llama tiene los datos.
 */
export function shareText(b, refs, { t = s => s, code = '', stats: shown = [], assume = [], shardText = s => `${s.id}${s.tau ? ' Tau' : ''}`, rivenText = x => `${refs.attrs.get(x.k)?.n || x.k} ${x.v}` } = {}) {
  const item = refs.items.get(b?.u);
  if (!item) return '';
  const n = normalizeBuild(b, item, refs.byU), cap = capacity(n, item, refs.byU), forma = formaCount(n, item), at = i => slotLabel(n.slots, i).replace(/^\S+/, k => t(k));
  const top = [`**${md(n.name) || t('Build sin nombre')}**`, [md(item.n), `${t('Rango')} ${levelOf(n, item)}`, n.boost && t(item.c === 'warframes' ? 'Reactor' : 'Catalizador'), forma && `${forma} Forma`, `${t('Capacidad')} ${cap.used}/${cap.total}`].filter(Boolean).join(' · ')];
  const mods = [], fine = [], rest = [];
  n.slots.forEach((s, i) => {
    const r = rivenAt(n, s), m = findMod(refs.byU, s.mod);
    if (r) { mods.push(`- ${at(i)}: Riven ${md(r.name)}`.trimEnd() + rankText(s.rank ?? r.rank, 8)); fine.push([mods.length - 1, [...stats(r.pos).map(x => rivenText(x, false, s.rank ?? r.rank ?? 8)), ...stats([r.neg]).map(x => rivenText(x, true, s.rank ?? r.rank ?? 8))].map(md).join(', ')]); }
    else if (m) mods.push(`- ${at(i)}: ${md(m.n)}${rankText(s.rank, m.r)}`);
  });
  const arcs = (n.arcanes || []).flatMap(a => { const x = a && refs.arcs.get(a.u); return x ? [md(x.n) + rankText(a.rank, x.max)] : []; });
  if (arcs.length) rest.push(`${t('Arcanos')}: ${arcs.join(', ')}`);
  const shards = (n.shards || []).filter(Boolean).map(s => md(shardText(s)));
  if (shards.length) rest.push(`${t('Fragmentos')}: ${shards.join(', ')}`);
  if (n.helminth?.ability != null) { const old = refs.frames[item.u]?.abilities?.[n.helminth.slot]?.n; rest.push(`Helminth: ${md(n.helminth.ability)}${old ? ` ${t('en lugar de')} ${md(old)}` : ''}`); }
  const nums = shown.map(x => `- ${md(x.label)}: ${md(x.value)}`), given = assume.length ? [`${t('Números con')} · ${assume.map(x => `${md(x.label)}: ${x.value.split(', ').map(md).join(', ')}`).join(' · ')}`] : [], foot = code ? [`${t('Para abrirla en Alfa Fang, copia este código:')}`, '```\n' + code + '\n```'] : [];
  const lay = (withFine, k) => [...top, ...mods.map((x, i) => { const f = withFine && fine.find(y => y[0] === i)?.[1]; return f ? `${x} (${f})` : x; }), ...rest, ...(k ? given : []), ...nums.slice(0, k), ...foot].join('\n');
  // Discord corta en 2000: primero se quitan números, luego el detalle del Riven y al final renglones. El código va completo.
  for (let k = nums.length; k >= 0; k--) if (lay(true, k).length <= LIMITS.discord) return lay(true, k);
  while (lay(false, 0).length > LIMITS.discord && (rest.length || mods.length)) (rest.length ? rest : mods).pop();
  return lay(false, 0);
}

/* ---------- comparar ---------- */
const typeOf = i => (['warframes', 'archwing'].includes(i.c) ? `${i.c}|${i.t}` : i.c);
export const comparable = (i, j) => !!i && !!j && typeOf(i) === typeOf(j);
/** Empareja dos listas: prueba cada regla en orden y al final por posición. Cada elemento sale una sola vez. */
function align(A, B, rules) {
  const pairs = new Map(), left = new Set(B.keys());
  for (const same of rules) A.forEach((a, i) => {
    if (pairs.has(i)) return;
    const near = [...left].sort((x, y) => Math.abs(x - i) - Math.abs(y - i)).find(j => same(a, B[j], i, j));
    if (near !== undefined) { pairs.set(i, near); left.delete(near); }
  });
  return [...A.map((_, i) => [i, pairs.get(i) ?? null]), ...[...left].map(j => [null, j])];
}
const diffOf = (a, b, same) => (!a && !b ? 'empty' : !b ? 'onlyA' : !a ? 'onlyB' : same ? 'same' : 'changed');
/** Resultados de estadísticas como lista: acepta [{ k, label?, v, unit?, lower? }] o un objeto con números, también anidado. */
function statList(x, path = '', depth = 0) {
  if (Array.isArray(x)) return x.filter(s => s && s.k != null).map(s => ({ ...s, k: String(s.k), v: Number.isFinite(s.v) ? s.v : null }));
  if (!x || typeof x !== 'object' || depth > 4) return [];
  return Object.entries(x).flatMap(([k, v]) => (typeof v === 'number' ? [{ k: path + k, v: Number.isFinite(v) ? v : null }] : v && typeof v === 'object' && !Array.isArray(v) ? statList(v, path + k + '.', depth + 1) : []));
}
const LOWER = /(^|\.)(reload|reloadtime|recoil|chargetime)$/i;
/**
 * Compara dos builds del mismo tipo de equipo. No calcula estadísticas: las recibe hechas.
 * → { ok, item: { same, a, b }, level, boost, forma: { a, b }, cap: { a, b },
 *     slots:   [{ kind, ai, bi, a, b, diff, rank, pol, moved }]   a y b: { u, m, riven, rank, pol } | null
 *     arcanes: [{ ai, bi, a, b, diff, rank }], shards: [{ ai, bi, a, b, diff }], helminth: { a, b, diff },
 *     stats:   [{ k, label, unit, a, b, d, pct, better, est? }], order, changes }
 * diff: 'same' | 'changed' | 'variant' (otra versión del mismo mod) | 'onlyA' | 'onlyB' | 'empty'.
 * rank, pol y moved van aparte: un mod igual puede cambiar de rango. d = b − a; pct sobre a (null si a es 0).
 * order: los mismos mods van en otro orden, que en el juego puede cambiar cómo se combinan los elementos.
 */
export function compareBuilds(x, y, refs, { statsA, statsB, lower = [] } = {}) {
  const ia = refs.items.get(x?.u), ib = refs.items.get(y?.u);
  if (!ia || !ib) return { ok: false, err: 'item', why: say('item') };
  if (!comparable(ia, ib)) return { ok: false, err: 'kinds', why: say('kinds') };
  const A = normalizeBuild(x, ia, refs.byU), B = normalizeBuild(y, ib, refs.byU);
  const face = (b, s) => {
    if (!s?.mod) return null;
    const riven = rivenAt(b, s), m = findMod(refs.byU, s.mod);
    return { u: s.mod, m, riven, rank: s.rank ?? (riven ? riven.rank ?? 8 : m?.r ?? null), pol: normPol(s.pol) };
  };
  const rivenKey = r => JSON.stringify([r.weapon ?? null, stats(r.pos).map(s => [s.k, s.v]).sort(), stats([r.neg]).map(s => [s.k, s.v])]);
  const sameMod = (a, b) => !!a && !!b && (a.riven || b.riven ? !!a.riven && !!b.riven && rivenKey(a.riven) === rivenKey(b.riven) : a.u === b.u);
  const cousin = (a, b) => !!a && !!b && ((!!a.riven && !!b.riven) || (!!a.m && !!b.m && exclusive(a.m, b.m)));
  const slots = [];
  let order = false;
  for (const kind of KINDS) {
    const pick = b => b.slots.flatMap((s, i) => (s.kind === kind ? [{ i, pol: normPol(s.pol), f: face(b, s) }] : [])), P = pick(A), Q = pick(B);
    const rows = align(P, Q, [(a, b) => sameMod(a.f, b.f), (a, b) => cousin(a.f, b.f), (a, b, i, j) => i === j && !!a.f === !!b.f, (a, b) => !!a.f && !!b.f, (a, b) => !a.f && !b.f, () => true]);
    let last = -1;
    for (const [i, j] of rows) {
      const p = P[i], q = Q[j], a = p?.f || null, b = q?.f || null, same = sameMod(a, b);
      if (same) { if (j < last) order = true; last = Math.max(last, j); }
      slots.push({ kind, ai: p?.i ?? null, bi: q?.i ?? null, a, b, diff: !same && cousin(a, b) ? 'variant' : diffOf(a, b, same), rank: same && a.rank !== b.rank, pol: !!p && !!q && p.pol !== q.pol, moved: same && i !== j });
    }
  }
  const arc = b => (b.arcanes || []).map(a => (a?.u ? { u: a.u, m: refs.arcs.get(a.u) || null, rank: a.rank ?? refs.arcs.get(a.u)?.max ?? null } : null));
  const aa = arc(A), ba = arc(B), sa = A.shards || [], sb = B.shards || [], one = (a, b) => !!a && !!b && a.id === b.id && !a.tau === !b.tau && (a.opt ?? null) === (b.opt ?? null);
  const row = (L, R, same, extra = () => ({})) => ([i, j]) => { const a = L[i] || null, b = R[j] || null, eq = same(a, b); return { ai: i, bi: j, a, b, diff: diffOf(a, b, eq), ...extra(a, b, eq) }; };
  const sameU = (a, b) => !!a && !!b && a.u === b.u, any = [(a, b) => !!a && !!b, () => true];
  const arcanes = align(aa, ba, [sameU, ...any]).map(row(aa, ba, sameU, (a, b, eq) => ({ rank: eq && a.rank !== b.rank })));
  const shards = align(sa, sb, [one, (a, b) => !!a && !!b && a.id === b.id, ...any]).map(row(sa, sb, one));
  const ha = A.helminth?.ability != null ? A.helminth : null, hb = B.helminth?.ability != null ? B.helminth : null;
  const helminth = { a: ha, b: hb, diff: diffOf(ha, hb, !!ha && !!hb && ha.ability === hb.ability && ha.slot === hb.slot) };
  const la = statList(statsA), lb = statList(statsB), mb = new Map(lb.map(s => [s.k, s])), ka = new Map(la.map(s => [s.k, s])), low = new Set(lower);
  const nums = [...new Set([...la, ...lb].map(s => s.k))].map(k => {
    const p = ka.get(k), q = mb.get(k), a = p?.v ?? null, b = q?.v ?? null, d = a === null || b === null ? null : +(b - a).toFixed(6), info = p || q;
    const less = info.lower ?? (low.has(k) || LOWER.test(k));
    return { k, label: info.label ?? k, unit: info.unit ?? '', a, b, d, pct: d === null || !a ? null : d / Math.abs(a), better: !d ? null : d > 0 !== less ? 'b' : 'a', ...(p?.est || q?.est ? { est: true } : {}) };
  });
  const duo = f => ({ a: f(A, ia), b: f(B, ib) }), touched = r => !['same', 'empty'].includes(r.diff) || r.rank || r.pol;
  return {
    ok: true, item: { same: ia.u === ib.u, a: ia, b: ib }, level: duo(levelOf), boost: duo(b => b.boost), forma: duo(formaCount), cap: duo((b, i) => capacity(b, i, refs.byU)),
    slots, arcanes, shards, helminth, stats: nums, order, changes: [...slots, ...arcanes, ...shards, helminth].filter(touched).length,
  };
}
