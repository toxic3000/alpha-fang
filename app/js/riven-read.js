// Convierte lo que el OCR de Windows leyó de la pantalla en Rivens: la carta sola (también la del chat) o las dos de ciclar.
// Lógica pura: no captura nada ni toca la página. Nada se corrige en silencio: lo que no se leyó limpio sale en `doubts`
// (códigos de DOUBTS), con lo leído tal cual en `raw` y otras opciones en `alts`, para que la persona lo confirme.
//
// Entrada: [[texto, x, y, ancho, alto], …] en fracciones de la ventana, o varias lecturas de la misma captura (riven_ocr da dos).
// Salida:  { kind: 'none' | 'card' | 'cycle', cards: [carta de izquierda a derecha], doubts }
// Carta:   { weapon {v, n, type, conf, raw, alts, doubts}, name {v, slugs, conf, …}, stats, mr, rerolls, rank, polarity {v, conf, …},
//            lang, unread: [renglones sin entender], doubts, ready, side: 'left' | 'right', role: 'old' | 'new' | null }
// Renglón: { slug, tag, name, unit, shown, value, neg, conf, raw, alts, doubts }
//   shown: el número como en la carta (187.5, -48.6, 1.45); value: en las unidades de rivens.json (1.875, -0.486, 0.45).

/** Qué quedó dudoso, en palabras. La página los pasa por t(). */
export const DOUBTS = {
  text: 'No se leyó bien qué estadística es.',
  cut: 'El texto parece cortado: puede ser otra estadística más larga.',
  number: 'No se leyó el número.',
  digits: 'Una letra se leyó en lugar de un número.',
  percent: 'El signo % se leyó como número.',
  noPercent: 'No se leyó el signo %: puede faltar una parte del número.',
  decimal: 'El punto decimal no se leyó; se puso donde el valor es posible.',
  sign: 'No se leyó el signo.',
  range: 'Ese valor no es posible en esta arma.',
  outlier: 'No cuadra con los demás renglones al mismo rango.',
  type: 'Esa estadística no sale en esta clase de arma.',
  curse: 'Esa estadística no sale con ese signo.',
  readings: 'Las dos lecturas no coinciden.',
  twice: 'Esta estadística sale dos veces.',
  notInName: 'El nombre del Riven no menciona esta estadística.',
  weapon: 'No se leyó bien el arma.',
  other: 'Se tomó de la otra carta.',
  name: 'No se leyó bien el nombre del Riven.',
  missing: 'El nombre del Riven menciona una estadística que no se leyó.',
  count: 'Un Riven tiene 2 o 3 positivas y, si acaso, 1 negativa.',
  unread: 'Hay un renglón que no se entendió.',
  shape: 'Por los valores, parece que falta un renglón o sobra uno.',
  mr: 'No se leyó el rango de maestría.',
  rerolls: 'No se leyeron los ciclos. Windows suele saltarse un número suelto de una cifra.',
  icon: 'El número de ciclos va junto a un dibujo: compruébalo.',
  rank: 'El rango no viene escrito: se dedujo de los valores.',
  polarity: 'La polaridad es un dibujo y no se lee.',
  side: 'No se sabe cuál es el anterior y cuál el nuevo.',
  weapons: 'Las dos cartas no son de la misma arma.',
  many: 'Hay más de dos cartas a la vista.',
};

// Cómo sale cada estadística en la carta. Inglés: los textos de Riven de WFCD (Mods.json, locTag). Español: los del propio juego
// en names-es.json («st», efectos de otros mods con la misma estadística); tools/riven-read.test.mjs lo comprueba.
export const PHRASES = {
  'ammo_maximum': ['ammo maximum', 'munición máxima'],
  'cold_damage': ['cold', 'frío'],
  'critical_chance': ['critical chance', 'probabilidad crítica'],
  'critical_damage': ['critical damage', 'daño crítico'],
  'base_damage_/_melee_damage': ['damage', 'daño', 'melee damage', 'daño cuerpo a cuerpo'],
  'damage_vs_corpus': ['damage to corpus', 'daño a los corpus'],
  'damage_vs_grineer': ['damage to grineer', 'daño a los grineer'],
  'damage_vs_infested': ['damage to infested', 'daño a los infestados'],
  'damage_to_orokin': ['damage to orokin', 'daño a los orokin'],
  'damage_to_scaldra': ['damage to scaldra', 'daño a los scaldra'],
  'damage_to_techrot': ['damage to techrot', 'daño a los techrot'],
  'electric_damage': ['electricity', 'electricidad'],
  'fire_rate_/_attack_speed': ['fire rate', 'cadencia de fuego', 'attack speed', 'velocidad de ataque'],
  'heat_damage': ['heat', 'calor'],
  'impact_damage': ['impact', 'impacto'],
  'magazine_capacity': ['magazine capacity', 'capacidad de cargador'],
  'multishot': ['multishot', 'multidisparo'],
  'punch_through': ['punch through', 'atravesar'],
  'puncture_damage': ['puncture', 'perforación'],
  'reload_speed': ['reload speed', 'velocidad de recarga'],
  'slash_damage': ['slash', 'cortante'],
  'status_chance': ['status chance', 'probabilidad de estado'],
  'status_duration': ['status duration', 'duración de estado'],
  'status_damage': ['status damage', 'daño de estado'],
  'toxin_damage': ['toxin', 'toxina'],
  'recoil': ['weapon recoil', 'retroceso'],
  'zoom': ['zoom', 'zoom'],
  'ammo_efficiency': ['ammo efficiency', 'eficiencia de munición'],
  'blast': ['blast', 'explosión'],
  'corrosive': ['corrosive', 'corrosivo'],
  'gas': ['gas', 'gas'],
  'magnetic': ['magnetic', 'magnético'],
  'radiation': ['radiation', 'radiación'],
  'viral': ['viral', 'viral'],
  'weak_point_critical_chance': ['weak point critical chance', 'probabilidad crítica en el punto débil'],
  'weak_point_damage': ['weak point damage', 'daño en puntos débiles'],
  'chance_to_gain_extra_combo_count': ['additional combo count chance', 'probabilidad de contador de combo adicional'],
  'chance_to_gain_combo_count': ['chance to gain combo count', 'probabilidad de contador de combo'],
  'combo_duration': ['combo duration', 'duración de combo'],
  'critical_chance_on_slide_attack': ['critical chance for slide attack', 'probabilidad crítica en ataque deslizante'],
  'finisher_damage': ['finisher damage', 'daño al rematar'],
  'channeling_efficiency': ['heavy attack efficiency', 'eficiencia de ataque pesado'],
  'channeling_damage': ['initial combo', 'combo inicial'],
  'range': ['range', 'alcance'],
  'heavy_attack_wind_up_speed': ['heavy attack wind up speed', 'velocidad de cargar ataque pesado'],
  'melee_damage_on_heavy_attack': ['melee damage on heavy attack', 'daño cuerpo a cuerpo en ataque pesado'],
  'parry_angle': ['parry angle', 'ángulo de bloqueo'],
  'slam_attack_damage': ['slam attack damage', 'daño de golpe contra el suelo'],
  'projectile_speed': ['projectile speed', 'velocidad de proyectil'],
  'magazine_reloaded_s_when_holstered': ['magazine reloaded/s when holstered', 'recarga del cargador/s cuando se enfunda'],
};
/** Español deducido por parecido con los otros: los datos no traen un texto del juego que lo confirme. */
export const UNPROVEN_ES = ['damage_to_scaldra', 'damage_to_techrot', 'chance_to_gain_combo_count'];

const plain = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Solo letras, con las que el OCR confunde llevadas a una sola: 0/o, 1/l/i, 5/s, 8/b, rn/m. */
const fold = s => plain(s).replace(/[|!]/g, 'l').replace(/[^a-z0-9]/g, '').replace(/[1i]/g, 'l').replace(/0/g, 'o').replace(/5/g, 's').replace(/8/g, 'b').replace(/rn/g, 'm').replace(/vv/g, 'w');
function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = q;
  }
  return p[b.length];
}
const sim = (a, b) => (a === b ? 1 : 1 - lev(a, b) / Math.max(a.length, b.length, 1));
const uniq = a => [...new Set(a)];
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

// ---------- Datos ----------
const LIST = Object.entries(PHRASES).flatMap(([slug, ps]) => ps.map((p, i) => ({ slug, es: i % 2 === 1, f: fold(p) })));
const cache = new WeakMap();
/** Prepara rivens.json una vez. namesEs: { uniqueName: nombre } (names-es.json, «n»); sin él solo se reconocen armas en inglés. */
function prep(data, namesEs) {
  const old = cache.get(data);
  if (old && old.namesEs === namesEs) return old;
  const disp = data.weapons.map(w => w.disposition);
  const ix = {
    data, namesEs, lo: Math.min(...disp), hi: Math.max(...disp),
    weapons: data.weapons.map(w => ({ w, names: uniq([w.n, namesEs?.[w.u] || w.n]).map(n => ({ f: fold(n), k: n.split(/\s+/).length })) })),
    combos: new Map(),
  };
  cache.set(data, ix);
  return ix;
}
const attrsOf = (ix, type) => (type ? ix.data.types[type].attributes : Object.values(ix.data.types).flatMap(t => t.attributes));
const attrOf = (ix, type, slug) => attrsOf(ix, type).find(a => a.slug === slug) || null;

// ---------- Texto ----------
/** Qué estadística dice un texto: { slug, s, es, alts }. slug null si no se parece a ninguna. */
function phrase(text) {
  const clean = plain(text).replace(/\(.*?\)|\(.*$/g, ' ').replace(/\b[x×q]\s*2?\s*(for|para)\b.*$/, ' ')
    .replace(/[^a-z0-9/|!]+/g, ' ').trim().replace(/^(\S\s+)+(?=\S{2})/, '').replace(/^(d[eco0]l?\s+)+/, '').replace(/(\s+\S)+$/, '');
  const f = fold(clean);
  if (f.length < 3) return { slug: null, s: 0, alts: [], f };
  const best = new Map();
  for (const p of LIST) { const s = sim(f, p.f); if (s > (best.get(p.slug)?.s ?? 0)) best.set(p.slug, { slug: p.slug, s, es: p.es, f: p.f }); }
  const top = [...best.values()].sort((a, b) => b.s - a.s);
  const cut = /\s(for|on|to|when|wind|up|de|del|en|el|a|al|los|contra|cuando|se)$/.test(' ' + clean);
  const alts = (cut ? top.filter(p => p.f.startsWith(f)) : []).concat(top.filter(p => p.s >= 0.5 && p.s > top[0].s - 0.2)).map(p => p.slug);
  const min = top[0].f.length <= 4 ? 0.74 : 0.7;
  return { slug: top[0].s >= min ? top[0].slug : null, s: top[0].s, es: top[0].es, cut, close: top[1] && top[0].s < 1 && top[0].s - top[1].s < 0.1, alts: uniq(alts).slice(0, 4), f };
}

// ---------- Números ----------
const FIX = { O: '0', o: '0', Q: '0', D: '0', l: '1', I: '1', '|': '1', '!': '1', i: '1', S: '5', s: '5', B: '8', Z: '2', z: '2' };
const PCT = String.raw`%|[0-9oO°]?['’\x60"/][0-9oO°]|°`;
const NUM = new RegExp(String.raw`^([\d.,OoQDlI|!iSsBZz]+?)(${PCT})?$`);
const GLUED = new RegExp(String.raw`^([\d][\d.,]*?)(${PCT})?(?=[A-Za-zÁ-ú(])`);
/** Parte un renglón en signo, número y texto: { sign: '+' | '-' | 'x' | '', num, pct, text }. num '' si no hay. */
export function splitRow(raw) {
  let s = String(raw).trim().replace(/^[^\p{L}\d+\-−–—~×*|.,]+/u, '');
  let sign = '', m;
  if ((m = /^([+†]|[tT](?=\s?\d))\s*/.exec(s))) sign = '+';
  else if ((m = /^[-−–—~]+\s*/.exec(s))) sign = '-';
  else if ((m = /^[xX×*]\s*(?=[\d.,OoQlI|cC(])/.exec(s))) sign = 'x';
  if (m) s = s.slice(m[0].length).replace(/^([cC]\)|\(\))(?=\s?[.,])/, '0');
  const toks = s.split(/\s+/);
  let head = toks[0] || '', n = 1;
  // «1 31.5%», «141 ,9%», «l .45»: el OCR parte el número; el pedazo siguiente trae el punto o el %.
  while (n < toks.length && NUM.test(head) && !/%/.test(head) && NUM.test(toks[n]) && (/^[.,]/.test(toks[n]) || (!/[.,]/.test(head) && /\d[.,]\d|%$/.test(toks[n])) || /[.,]$/.test(head))) head += toks[n++];
  if ((m = NUM.exec(head)) && (/\d/.test(m[1]) || (sign && m[2]))) {
    let pct = !!m[2];
    if (!pct && new RegExp(`^(${PCT}|96)$`).test(toks[n] || '')) { pct = true; n++; }
    return { sign, num: m[1], pct, text: toks.slice(n).join(' ') };
  }
  if ((m = GLUED.exec(s))) return { sign, num: m[1], pct: !!m[2], text: s.slice(m[0].length).trim() };
  return { sign, num: '', pct: false, text: s };
}

/** Valores que puede querer decir lo leído, del más literal al más corregido: [{ v, how }]. */
function values(num, pct, unit, sign) {
  let s = num;
  if (unit === 's') s = s.replace(/(?<=\d)[sS]$/, '');
  const letters = /[^\d.,]/.test(s);
  s = [...s].map(c => FIX[c] ?? c).join('').replace(/,/g, '.').replace(/^\.+(?=\d*\.)|\.+$/g, '').replace(/\.(?=.*\.)/g, '');
  const out = [], add = (t, how) => { const v = parseFloat(t); if (isFinite(v) && !out.some(o => o.v === v)) out.push({ v, how }); };
  const dec = (s.split('.')[1] || '').length, two = unit === 'multiply';
  // La carta da un decimal (dos en las facciones). «187.596» es 187.5 %: el 96 era el signo.
  if (unit === 'percent' && !pct && /\d96$/.test(s) && dec !== 1) { if (dec >= 2) { add(s.slice(0, -2), ''); out[0].pct = true; } else { add(s, 'percent'); add(s.slice(0, -2), 'percent'); } }
  if (dec > (two ? 2 : 1)) { if (unit === 's' && /5$/.test(s)) add(s.slice(0, -1), 'digits'); add(s, 'digits'); }
  else add(s, letters ? 'digits' : '');
  if (!dec && !s.includes('.') && s.length > 1) { const k = two ? 2 : 1; if (s.length > k) add(s.slice(0, -k) + '.' + s.slice(-k), 'decimal'); }
  if (!sign && /^4\d/.test(s)) add(s.slice(1), 'sign');   // un «+» leído como 4
  return out;
}

/** Dónde cabe un valor (con su signo): [{ curse, key, r }] según el arma, los positivos y negativos y el rango. */
function fits(ix, weapon, attr, shown, sign) {
  const { data } = ix, out = [];
  if (!attr) return out;
  const f = attr.unit === 'percent' ? 100 : 1, tol = attr.unit === 'multiply' ? 0.0051 : 0.051;
  const v = attr.unit === 'multiply' ? shown - 1 : shown;
  const lo = weapon ? weapon.disposition : ix.lo, hi = weapon ? weapon.disposition : ix.hi;
  for (const [key, ms] of Object.entries(data.mults)) for (const curse of [false, true]) {
    const m = ms[curse ? 1 : 0];
    if (!m || !(curse ? attr.canBeCurse : attr.canBeBuff)) continue;
    const sg = Math.sign(attr.base * m);
    if (attr.unit === 'multiply' ? Math.sign(v) !== sg : sign && (sign === '-' ? -1 : 1) !== sg) continue;
    const top = Math.abs(attr.base * m * 10 * f), a = Math.abs(v);
    for (let r = 0; r <= data.maxRank; r++) if (a >= top * (r + 1) * lo * data.roll[0] - tol && a <= top * (r + 1) * hi * data.roll[1] + tol) out.push({ curse, key, r });
  }
  return out;
}

/** Interpreta un renglón ya junto. */
function readStat(ix, weapon, type, row) {
  const doubts = [], p = phrase(row.text), alts = [];
  let conf = p.s >= 0.999 ? 1 : p.s >= 0.85 ? 0.92 : 0.6;
  if (!p.slug || p.s < 0.85 || p.close) { doubts.push('text'); conf = Math.min(conf, p.slug ? 0.6 : 0.2); }
  if (row.cut || p.cut) { doubts.push('cut'); conf = Math.min(conf, 0.6); }
  const st = { slug: p.slug, y: row.y, h: row.h, raw: row.raw, es: p.es, sure: p.s, parts: { sign: row.sign, num: row.num, pct: row.pct }, alts, doubts, conf };
  const more = row.cut && p.f ? LIST.filter(o => o.f.length > p.f.length && o.f.startsWith(p.f)).map(o => o.slug) : [];   // las que empiezan igual y siguen
  if (doubts.length) alts.push(...uniq([...more, ...p.alts]).filter(s => s !== p.slug).slice(0, 5).map(slug => ({ slug })));
  return value(ix, weapon, type, st);
}
/** El número de un renglón, según qué estadística es y de qué arma. */
function value(ix, weapon, type, st) {
  const { sign, num, pct } = st.parts, attr = (type && attrOf(ix, type, st.slug)) || attrOf(ix, null, st.slug), doubts = st.doubts;
  const add = (k, c) => { if (!doubts.includes(k)) doubts.push(k); st.conf = Math.min(st.conf, c); };
  Object.assign(st, { tag: attr && type ? attr.tag : null, name: attr?.name || null, unit: attr?.unit || (pct ? 'percent' : null), shown: null, neg: null });
  if (type && st.slug && !attrOf(ix, type, st.slug)) add('type', 0.4);
  if (!num) { add('number', 0.2); return st; }
  const x = st.unit === 'multiply', cands = values(num, pct, st.unit, sign);
  if (!cands.length) { add('number', 0.2); return st; }
  // Facción leída sin la «x» o como porcentaje: el número vale igual, pero que lo confirme.
  if (x && pct) for (const c of cands) c.v = round(1 + (sign === '-' ? -1 : 1) * c.v / 100, 2);
  const sg = x ? '' : sign === 'x' ? '' : sign;
  const all = cands.map(c => ({ ...c, fit: fits(ix, weapon, attr, sg === '-' ? -c.v : c.v, sg) }));
  const pick = all.find(c => c.fit.length) || all[0];
  if (pick.how) add(pick.how, 0.7); else if (st.unit === 'percent' && !pct && !pick.pct) add('noPercent', 0.7);
  if (attr && !pick.fit.length) {
    // Con el otro signo sí cabe: no existe así (o el signo se leyó mal).
    add(!x && sg && fits(ix, weapon, attr, pick.v, '').length ? 'curse' : 'range', 0.4);
  }
  for (const c of all) if (c !== pick && (c.fit.length || pick.how)) st.alts.push({ shown: sg === '-' ? -c.v : c.v });
  let minus = sg === '-';
  if (x) { if (sign !== 'x') add('sign', 0.75); st.neg = pick.v < 1; } else {
    if (!sg) {   // sin signo: solo se propone si el tamaño del valor deja una sola opción
      add('sign', 0.5);
      const sides = uniq(pick.fit.map(f => f.curse));
      if (sides.length !== 1) { st.shown = pick.v; st.alts.push({ shown: -pick.v }); return finish(st, attr); }
      minus = (attr.base < 0) !== sides[0];
    }
    st.neg = attr ? minus !== attr.base < 0 : null;
  }
  st.shown = minus ? -pick.v : pick.v;
  return finish(st, attr);
}
function finish(st, attr) {
  const u = attr?.unit;
  st.value = st.shown == null || !attr ? null : u === 'percent' ? round(st.shown / 100, 5) : u === 'multiply' ? round(st.shown - 1, 4) : st.shown;
  return st;
}

// ---------- Título ----------
/** El arma y el nombre del Riven en los renglones de arriba de las estadísticas. */
function readTitle(ix, text) {
  const toks = text.split(/\s+/).filter(t => /[\p{L}\d]/u.test(t)), folded = toks.map(fold), found = new Map();
  for (const { w, names } of ix.weapons) for (const n of names) for (let i = 0; i < toks.length; i++) for (let k = Math.max(1, n.k - 1); k <= n.k + 1 && i + k <= toks.length; k++) {
    const f = folded.slice(i, i + k).join('');
    if (Math.abs(f.length - n.f.length) > 3) continue;
    const s = sim(f, n.f), score = s * n.f.length / (n.f.length + 1);
    if (s >= 0.6 && score > (found.get(w)?.score ?? 0)) found.set(w, { w, s, score, i, k, len: n.f.length });
  }
  const top = [...found.values()].sort((a, b) => b.score - a.score);
  // «Krohkur Gemelos» es Twin Krohkur mal leído, no Krohkur: gana el nombre que abarca más palabras.
  const wide = top[0] && top.find(t => t.s >= 0.8 && t.k > top[0].k && t.i <= top[0].i && t.i + t.k >= top[0].i + top[0].k), best = wide || top[0];
  const weapon = { v: null, n: null, u: null, type: null, conf: 0, raw: text, alts: [], doubts: [] };
  if (!best) { weapon.doubts.push('weapon'); return { weapon, name: readName(ix, null, toks.at(-1) || '') }; }   // el nombre del Riven va al final
  const ok = best.s === 1 || (best.s >= 0.8 && best.len > 4);
  Object.assign(weapon, { v: best.w.slug, n: best.w.n, u: best.w.u, type: best.w.type, conf: best.s === 1 ? 1 : ok ? 0.85 : 0.5 });
  weapon.alts = top.slice(1, 5).filter(t => best.s < 1 && t.s >= best.s - 0.2).map(t => t.w.slug);
  if (!ok || (best.s < 1 && top[1]?.s >= best.s)) { weapon.doubts.push('weapon'); weapon.conf = 0.5; }
  weapon.before = toks.slice(0, best.i).join(' ');
  const rest = toks.slice(best.i + best.k);
  let name = readName(ix, best.w.type, rest.join(' '));
  if (weapon.doubts.length && name.conf < 0.8) { const last = readName(ix, null, toks.at(-1)); if (last.conf > name.conf) name = last; }
  // Sobran palabras: puede ser otra arma de nombre más largo («Kuva …», «… Prime»).
  if (!weapon.doubts.length && (/\p{L}{3}/u.test(weapon.before) || (rest.length > 1 && name.conf < 1))) { weapon.doubts.push('weapon'); weapon.conf = 0.7; weapon.alts = top.filter(t => t !== best).slice(0, 4).map(t => t.w.slug); }
  return { weapon, name };
}
/** «Acri-critacan» → qué estadísticas positivas nombra. Puede haber varias lecturas posibles (sets). */
function readName(ix, type, raw) {
  const out = { v: null, slugs: [], sets: [], conf: 0, raw, doubts: [] };
  const f = fold(raw), key = type || '';
  if (f.length < 4) { out.doubts.push('name'); return out; }
  if (!ix.combos.has(key)) {
    const seen = new Set(), pre = attrsOf(ix, type).filter(a => a.prefix && !seen.has(a.slug + a.prefix) && seen.add(a.slug + a.prefix));
    ix.combos.set(key, { pre: pre.map(a => ({ a, f: fold(a.prefix) })), two: pre.flatMap(a => pre.filter(b => b.slug !== a.slug).map(b => ({ s: [a.slug, b.slug], t: a.prefix + b.suffix.toLowerCase(), f: fold(a.prefix + b.suffix) }))) });
  }
  const { pre, two } = ix.combos.get(key), hits = [];
  const tail = (g, d0, head) => { for (const c of two) { if (head && c.s.includes(head.a.slug)) continue; const d = d0 + (c.f === g ? 0 : Math.abs(c.f.length - g.length) > 2 ? 9 : lev(c.f, g)); if (d <= 2) hits.push({ d, slugs: head ? [head.a.slug, ...c.s] : c.s, t: head ? `${head.a.prefix}-${c.t.toLowerCase()}` : c.t }); } };
  tail(f, 0, null);
  for (const p of pre) for (const n of uniq([p.f.length, p.f.length - 1, p.f.length + 1])) { const d = lev(p.f, f.slice(0, n)); if (d <= 1 && f.length - n > 2) tail(f.slice(n), d, p); }
  hits.sort((a, b) => a.d - b.d);
  const best = hits.filter(h => h.d === hits[0].d), names = uniq(best.map(h => h.t));
  if (!best.length) { out.doubts.push('name'); return out; }
  Object.assign(out, { v: names[0], slugs: best[0].slugs, sets: best.map(h => h.slugs).slice(0, 12), names: best.map(h => h.t).slice(0, 12), conf: best[0].d === 0 ? 1 : names.length === 1 ? 0.8 : 0.5 });
  if (best[0].d > 0) out.doubts.push('name');
  return out;
}

// ---------- Posición ----------
const MR = /(?:\bm\s?r\b|\br\s?m\b|mastery\s*rank|rango\s*de\s*maestr[ií]a|maestr[ií]a)\W*([\dOoIl|]{1,2})(?!\d)/i, MR0 = /^\W*(m\s?r)(\d{1,2})\b/i;
const x2 = /^\W*[x×q]\s*2?\s*(for|para)\b/i;
function isStart(text) {
  if (x2.test(text) || MR.test(text) || MR0.test(text)) return false;
  const p = splitRow(text), ph = p.text ? phrase(p.text) : null;
  if (p.num) return !!(p.sign && (p.pct || !p.text || ph.s >= 0.5)) || (p.pct && ph?.s >= 0.5) || ph?.s >= 0.75;
  return !!p.sign && ph?.s >= 0.75;
}
/** Dos cartas a la misma altura que el OCR juntó en un renglón: «+120% Multishot +98% Heat». */
function unglue([text, x, y, w, h]) {
  const cuts = [...text.matchAll(/\s(?=[+\-−–]\s?\d|[x×]\s?\d[.,])/g)].map(m => m.index).filter(i => isStart(text.slice(0, i)) && isStart(text.slice(i + 1)) && phrase(splitRow(text.slice(0, i)).text).s >= 0.7);
  if (!cuts.length) return [{ text, x, y, w, h }];
  return [0, ...cuts].map((a, i) => { const b = cuts[i] ?? text.length; return { text: text.slice(a, b).trim(), x: x + w * a / text.length, y, w: w * (b - a) / text.length, h }; });
}
/** Junta los pedazos que están a la misma altura, de izquierda a derecha. */
function rows(ps) {
  const out = [];
  for (const p of [...ps].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    const r = out.at(-1), c = p.y + p.h / 2;
    if (r && Math.abs(c - r.c) < Math.min(r.h, p.h) * 0.6) { r.ps.push(p); r.h = Math.max(r.h, p.h); } else out.push({ c, h: p.h, ps: [p] });
  }
  return out.map(r => { r.ps.sort((a, b) => a.x - b.x); return { text: r.ps.map(p => p.text).join(' '), c: r.c, h: r.h }; });
}
/** Cada carta de una lectura: sus renglones de título, de estadísticas y de abajo. */
function layout(lines) {
  const ps = lines.filter(l => String(l[0]).trim()).flatMap(unglue);
  const marks = ps.filter(p => isStart(p.text) || (phrase(p.text).s >= 0.85 && !/\d/.test(p.text))).sort((a, b) => a.x - b.x);
  const cols = [];
  for (const m of marks) {
    const hit = cols.filter(c => Math.min(c.x1, m.x + m.w) - Math.max(c.x0, m.x) > Math.min(m.w, c.x1 - c.x0) * 0.2);
    const c = { x0: m.x, x1: m.x + m.w, ms: [m] };
    for (const o of hit) { c.x0 = Math.min(c.x0, o.x0); c.x1 = Math.max(c.x1, o.x1); c.ms.push(...o.ms); cols.splice(cols.indexOf(o), 1); }
    cols.push(c);
  }
  const cards = [];
  for (const c of cols) {
    c.ms.sort((a, b) => a.y - b.y);
    const runs = [[c.ms[0]]];   // un hueco grande hacia abajo: ya no es la misma carta
    for (const m of c.ms.slice(1)) { const l = runs.at(-1).at(-1); if (m.y - l.y > l.h * 6) runs.push([m]); else runs.at(-1).push(m); }
    const ms = runs.sort((a, b) => b.length - a.length)[0];
    if (!ms.some(m => isStart(m.text))) continue;
    const pad = Math.max(0.02, (c.x1 - c.x0) * 0.35), y0 = ms[0].y - ms[0].h * 0.4, h = ms.map(m => m.h).sort((a, b) => a - b)[ms.length >> 1];
    const inside = ps.filter(p => p.x + p.w / 2 > c.x0 - pad && p.x + p.w / 2 < c.x1 + pad && p.x > c.x0 - pad * 2 && p.x + p.w < c.x1 + pad * 2);
    const rs = rows(inside), head = [], body = [], foot = [];
    let last = y0 + h;
    for (const r of rs.filter(r => r.c < y0).reverse()) {   // el título: pegado encima de la primera estadística
      if ((head.length ? head[0].c : y0 + h) - r.c > h * 3.2 || !/\p{L}{2}/u.test(r.text) || head.length === 3) break;
      head.unshift(r);
    }
    for (const r of rs.filter(r => r.c >= y0)) {
      if (!foot.length && !MR.test(r.text) && !MR0.test(r.text) && (isStart(r.text) || (/\p{L}{2}/u.test(r.text) && r.c - last < h * 2.4))) { body.push(r); last = r.c; } else if (r.c - last < h * 16) foot.push(r);
    }
    cards.push({ x: (c.x0 + c.x1) / 2, h, head, body, foot, n: ms.length });
  }
  return cards.sort((a, b) => a.x - b.x);
}

/** Lee una carta ya separada. */
function readCard(ix, L) {
  const { weapon, name } = readTitle(ix, L.head.map(r => r.text).join(' '));
  const w = weapon.conf >= 0.8 ? ix.data.weapons.find(o => o.slug === weapon.v) : null, type = w?.type || null;
  const joined = [], unread = [];
  let odd = false;
  for (const r of L.body) {
    const last = joined.at(-1), p = splitRow(r.text);
    // Ya dentro de la carta, un número con signo o % abre renglón aunque el texto no se entienda.
    const start = isStart(r.text) || (p.num && p.text && !x2.test(r.text) && (p.sign || p.pct || phrase(p.text).s >= 0.5));
    if (start && !(last && !last.text && !p.num)) { joined.push({ ...p, raw: r.text, y: r.c, h: r.h, end: r.c }); continue; }
    // Renglón sin número: es la segunda mitad del de arriba, o una estadística cuyo número se perdió.
    const alone = phrase(r.text), both = last && phrase(last.text + ' ' + r.text), was = last && phrase(last.text);
    const paren = x2.test(r.text) || /^\W*\(/.test(r.text) || (last && /\([^)]*$/.test(last.text));
    if (last && r.c - last.end < L.h * 2.2 && (paren || !last.text || both.s > was.s || (was.cut && both.s >= 0.6))) { last.text = `${last.text} ${r.text}`.trim(); last.raw += ' ' + r.text; last.end = r.c; }
    else if (alone.s >= 0.85) joined.push({ sign: '', num: '', pct: false, text: r.text, raw: r.text, y: r.c, h: r.h, end: r.c });
    else { unread.push(r.text); odd = true; if (last && r.c - last.end < L.h * 2.2) last.cut = true; }
  }
  const stats = joined.map(r => readStat(ix, w, type, r));
  const mr = { v: null, conf: 0, raw: '', doubts: [] }, rerolls = { v: null, conf: 0, raw: '', doubts: [] }, rank = { v: null, conf: 0, raw: '', options: [], doubts: [] }, polarity = { v: null, conf: 0, raw: '', doubts: [] };
  for (const r of L.foot) {
    let t = r.text, m;
    if (mr.v == null && (m = MR.exec(t) || MR0.exec(t))) {
      const d = m.at(-1), v = +[...d].map(c => FIX[c] ?? c).join('');
      Object.assign(mr, { v, raw: m[0], conf: /\D/.test(d) ? 0.6 : v >= 8 && v <= 16 ? 0.95 : 0.5 });
      t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length);
    }
    if (rank.v == null && (m = /\b(?:rank|rango)\D{0,2}([0-8])\b/i.exec(t))) { Object.assign(rank, { v: +m[1], conf: 0.95, raw: m[0] }); t = t.replace(m[0], ' '); }
    if ((m = /\b(madurai|vazarin|naramon|zenurik)\b/i.exec(t))) { Object.assign(polarity, { v: m[1].toLowerCase(), conf: 0.95, raw: m[0] }); t = t.replace(m[0], ' '); }
    if (rerolls.v == null && (m = /^\W*(re-?rolls?|cycles?|cicl\w+)?\W*(\S{0,2}\s+)?(\d{1,4})\s*$/i.exec(t))) {
      // Junto al número va un dibujo que el OCR suele leer como «C», «O» o «0»: siempre se pide confirmarlo.
      Object.assign(rerolls, { v: +m[3], raw: t.trim(), conf: m[1] ? 0.95 : 0.7 });
      t = '';
    }
    if (/[\p{L}\d]{2}/u.test(t)) unread.push(t.trim());
  }
  if (weapon.before) unread.unshift(weapon.before);
  return { x: L.x, weapon, name, stats, mr, rerolls, rank, polarity, unread, odd };
}

// ---------- Dos lecturas de la misma captura ----------
const better = (a, b) => (b.v != null && (a.v == null || b.conf > a.conf) ? [b, a] : [a, b]);
function mergeField(a, b, same = o => o.v) {
  const [x, y] = better(a, b);
  if (x.v != null && y.v != null) {
    if (same(x) === same(y)) x.conf = Math.max(x.conf, y.conf);
    else if (x.conf - y.conf < 0.3) { x.doubts = uniq([...x.doubts, 'readings']); x.conf = Math.min(x.conf, 0.6); x.alts = uniq([...(x.alts || []), y.v]); }
  }
  return x;
}
function mergeStat(a, b) {
  const [x, y] = b.conf > a.conf ? [b, a] : [a, b];
  if (y.slug && x.slug && y.slug !== x.slug) { if (y.conf >= 0.6) { x.doubts = uniq([...x.doubts, 'readings']); x.conf = Math.min(x.conf, 0.6); } x.alts.push({ slug: y.slug }); return x; }
  if (x.shown != null && y.shown != null && x.shown !== y.shown) {
    // La otra lectura ya estaba corregida o no cabía: no le quita seguridad a una limpia, pero queda como opción.
    if (y.conf >= 0.8 || x.doubts.length) { x.doubts = uniq([...x.doubts, 'readings']); x.conf = Math.min(x.conf, 0.6); }
    x.alts.push({ shown: y.shown });
  } else if (x.shown != null && x.shown === y.shown && x.slug === y.slug && x.neg === y.neg && x.doubts.length) {
    // La misma corrección salió de dos lecturas distintas (una perdió el punto, la otra el %): se confirman entre sí.
    if (y.raw !== x.raw && !x.doubts.some(d => y.doubts.includes(d))) { x.doubts = []; x.conf = 0.85; }
  }
  return x;
}
function mergeCards(a, b) {
  const stats = [...a.stats];
  for (const s of b.stats) {
    const i = stats.findIndex(o => Math.abs(o.y - s.y) < Math.max(o.h, s.h) * 0.8);
    if (i >= 0) stats[i] = mergeStat(stats[i], s); else stats.push(Object.assign(s, { conf: Math.min(s.conf, 0.85) }));
  }
  stats.sort((p, q) => p.y - q.y);
  const same = a.weapon.v === b.weapon.v;
  const weapon = mergeField(a.weapon, b.weapon), name = mergeField(a.name, b.name);
  return { x: a.x, weapon, name: same || weapon === a.weapon ? name : b.name, stats, mr: mergeField(a.mr, b.mr), rerolls: mergeField(a.rerolls, b.rerolls), rank: mergeField(a.rank, b.rank), polarity: mergeField(a.polarity, b.polarity), unread: a.unread.length <= b.unread.length ? a.unread : b.unread, odd: a.odd && b.odd };
}

// ---------- Revisión de la carta completa ----------
/** Rangos en los que caben todos los renglones a la vez, con esas positivas y negativas. */
function ranks(ix, weapon, stats) {
  const buffs = stats.filter(s => !s.neg).length, key = `${buffs}+${stats.length - buffs}`, out = [];
  if (!ix.data.mults[key]) return null;
  const f = stats.map(s => fits(ix, weapon, attrOf(ix, weapon?.type, s.slug), s.shown, s.unit === 'multiply' ? '' : s.shown < 0 ? '-' : '+').filter(o => o.key === key && o.curse === s.neg));
  for (let r = 0; r <= ix.data.maxRank; r++) if (f.every(l => l.some(o => o.r === r))) out.push(r);
  return out;
}
function check(ix, c) {
  const { stats, name, weapon } = c, D = c.doubts = [];
  const w = ix.data.weapons.find(o => o.slug === weapon.v) || null;
  const flag = (s, k, conf) => { if (s.hand) return; if (!s.doubts.includes(k)) s.doubts.push(k); s.conf = Math.min(s.conf, conf); };
  stats.forEach((s, i) => { if (s.slug && stats.findIndex(o => o.slug === s.slug) !== i) flag(s, 'twice', 0.4); });
  // El nombre del Riven dice cuáles son las positivas: sirve para comprobar lo leído.
  if (name.sets.length) {
    const has = set => set.filter(x => stats.some(s => s.slug === x && !s.neg)).length;
    const i = name.sets.reduce((b, s, j) => (has(s) > has(name.sets[b]) ? j : b), 0);
    name.slugs = name.sets[i]; name.v = name.names[i];
    const extra = stats.filter(s => s.slug && !s.neg && !name.slugs.includes(s.slug)), lost = name.slugs.filter(x => !stats.some(s => s.slug === x));
    if (!name.doubts.length || has(name.slugs) >= name.slugs.length - 1) {
      for (const s of extra) { if (s.neg == null && s.shown != null) continue; flag(s, 'notInName', 0.5); for (const slug of lost) if (!s.alts.some(a => a.slug === slug)) s.alts.push({ slug }); }
      for (const s of stats) if (!s.slug) s.alts = [...lost.map(slug => ({ slug })), ...s.alts.filter(a => !lost.includes(a.slug))];
      name.missing = lost;
      if (lost.length) D.push('missing');
    }
    if (name.doubts.includes('name') && !lost.length && !extra.length && name.conf >= 0.8) { name.doubts = []; name.conf = 0.95; }   // las estadísticas lo confirman
  }
  // Sin signo leído: el nombre dice si es de las positivas. Queda marcado para que lo confirme.
  for (const s of stats) if (s.neg == null && s.shown != null && s.slug && !name.doubts.length && name.slugs.length) {
    const attr = attrOf(ix, w?.type, s.slug); s.neg = !name.slugs.includes(s.slug);
    if (attr.unit !== 'multiply') s.shown = Math.abs(s.shown) * (s.neg !== attr.base < 0 ? -1 : 1);
    finish(s, attr);
  }
  const buffs = stats.filter(s => s.neg === false).length, curses = stats.filter(s => s.neg).length;
  if (buffs < 2 || buffs > 3 || curses > 1) D.push('count');
  if (c.odd) D.push('unread');
  const full = stats.length > 1 && stats.every(s => s.slug && s.shown != null && s.neg != null);
  const rk = c.rank;
  if (rk.v == null || rk.deduced) {
    const opts = full && w && !stats.some(s => s.doubts.includes('range') || s.doubts.includes('type')) ? ranks(ix, w, stats) : null;
    if (opts?.length) Object.assign(rk, { v: opts.at(-1), options: opts, deduced: true, conf: opts.length === 1 ? 0.8 : 0.6 });
    else {
      Object.assign(rk, { v: null, options: [], conf: 0, deduced: false });
      if (opts && stats.length > 2) {   // no hay un rango donde quepan todos: ¿cuál estorba?
        const key = stats.filter(s => !s.neg).length, bad = stats.filter(s => { const f = o => fits(ix, w, attrOf(ix, w.type, o.slug), o.shown, o.unit === 'multiply' ? '' : o.shown < 0 ? '-' : '+').filter(q => q.key === `${key}+${stats.length - key}` && q.curse === o.neg).map(q => q.r); const rest = stats.filter(o => o !== s).map(f); return rest[0].some(r => rest.every(l => l.includes(r))); });
        for (const s of bad) flag(s, 'outlier', 0.5);
      }
      // Con una negativa los positivos salen más altos: si solo caben así, falta un renglón (o sobra).
      if (opts) D.push('shape');
    }
    rk.doubts = ['rank'];
  }
  if (c.mr.v == null && !c.mr.hand) c.mr.doubts = ['mr'];
  if (!c.rerolls.hand) c.rerolls.doubts = c.rerolls.v == null ? ['rerolls'] : c.rerolls.conf < 0.9 ? uniq([...c.rerolls.doubts, 'icon']) : c.rerolls.doubts;
  if (c.polarity.v == null) c.polarity.doubts = ['polarity'];
  const es = stats.filter(s => s.es && s.slug !== 'zoom' && s.slug !== 'viral' && s.slug !== 'gas').length;
  c.lang = stats.length ? (es * 2 >= stats.length ? 'es' : 'en') : null;
  /** Lo que hace falta para usarlo (arma, renglones y rango) se leyó limpio. Aun así la persona lo confirma. */
  c.ready = full && !!w && !D.length && !weapon.doubts.length && stats.every(s => !s.doubts.length) && rk.v != null && !(rk.options?.length > 1);
  return c;
}

/** Lee lo que hay en pantalla. data: rivens.json; namesEs: names-es.json «n» (nombres de armas en español). */
export function readRivens(input, data, { namesEs } = {}) {
  const ix = prep(data, namesEs), passes = input?.length && input.every(p => typeof p[0] !== 'string') ? input : [input || []];
  let sets = passes.map(p => layout(p).map(L => readCard(ix, L)).filter(c => c.stats.length > 1 || (c.stats.length && c.weapon.conf >= 0.8)));
  sets = sets.filter(s => s.length);
  const out = { kind: 'none', cards: [], doubts: [] };
  if (!sets.length) return out;
  let cards = sets.shift();
  for (const more of sets) {
    const left = [...more];
    cards = cards.map(c => { const i = left.findIndex(o => Math.abs(o.x - c.x) < 0.08); return i < 0 ? c : mergeCards(c, left.splice(i, 1)[0]); }).concat(left).sort((a, b) => a.x - b.x);
  }
  // Otros mods a la vista («+165% de daño»): si hay una carta con arma o nombre de Riven, lo demás sobra.
  const riven = c => c.weapon.conf >= 0.8 || c.name.conf >= 0.8, sure = cards.filter(riven).length;
  // Al ciclar, la otra puede salir sin título: con pie de maestría o de ciclos sí es un Riven, y se queda para que la confirmes.
  const foot = c => c.mr.v != null || c.rerolls.v != null;
  if (sure) cards = cards.filter(c => riven(c) || (sure === 1 && (c.stats.length > 2 || (c.stats.length > 1 && foot(c)))));
  if (cards.length > 2) {
    out.doubts.push('many');
    const q = c => c.stats.length + (c.weapon.v ? 2 : 0) + (c.name.v ? 2 : 0);
    cards = [...cards].sort((a, b) => q(b) - q(a)).slice(0, 2).sort((a, b) => a.x - b.x);
  }
  if (cards.length === 2) {
    // Al ciclar, las dos cartas son de la misma arma: la que se leyó bien ayuda a la otra, y se avisa.
    const [a, b] = cards;
    for (const [c, o] of [[a, b], [b, a]]) if (c.weapon.conf < 0.8 && o.weapon.conf >= 0.8 && o.weapon.v !== c.weapon.v) {
      const w = data.weapons.find(x => x.slug === o.weapon.v);
      Object.assign(c.weapon, { alts: uniq([c.weapon.v, ...c.weapon.alts].filter(Boolean)), v: w.slug, n: w.n, u: w.u, type: w.type, conf: 0.6, doubts: ['other'] });
      c.name = readName(ix, w.type, c.name.v ? c.name.raw : c.weapon.raw.split(/\s+/).at(-1) || '');
      for (const s of c.stats) { s.doubts = s.doubts.filter(k => ['text', 'cut', 'readings'].includes(k)); s.alts = s.alts.filter(x => x.slug); value(ix, w, w.type, s); }
    }
  }
  out.kind = cards.length === 2 ? 'cycle' : 'card';
  out.cards = cards.map(c => check(ix, c));
  out.cards.forEach((c, i) => { c.side = cards.length === 2 ? (i ? 'right' : 'left') : null; });
  out.doubts.push(...pairUp(out.cards));
  return out;
}
/** Lo que falta saber de las dos cartas juntas: 'weapons' (armas distintas) o 'side'. Les pone role: 'old' o 'new'. Se repite tras cada corrección. */
export function pairUp(cards) {
  for (const c of cards) c.role = null; if (cards.length !== 2) return [];
  const [x, y] = cards, [a, b] = cards.map(c => c.rerolls.v), out = x.weapon.v && y.weapon.v && x.weapon.v !== y.weapon.v ? ['weapons'] : [];
  // Ciclar suma uno: el de más ciclos es el nuevo. Sin los dos números no se adivina.
  if (a != null && b != null && Math.abs(a - b) === 1) { x.role = a > b ? 'new' : 'old'; y.role = a > b ? 'old' : 'new'; } else out.push('side');
  return out;
}

/**
 * Aplica lo que la persona corrigió y revisa la carta otra vez. No cambia la original.
 * edits: { weapon: slug, mr, rerolls, rank, polarity, stats: { índice: { slug, shown } | null (quitar) }, add: [{ slug, shown }] }.
 * weapon, slug o shown en null: la persona lo dejó vacío. Cuenta como dato que falta, no se vuelve a lo leído.
 * Lo confirmado a mano queda con hand: true y ya no se pone en duda.
 */
export function fixCard(card, edits, data, { namesEs } = {}) {
  const ix = prep(data, namesEs), c = structuredClone(card), hand = v => ({ v, conf: 1, raw: '', doubts: [], hand: true });
  if (edits.weapon) {
    const w = data.weapons.find(o => o.slug === edits.weapon);
    if (!w) throw new Error('arma desconocida');
    const old = c.weapon;
    c.weapon = { ...hand(w.slug), n: w.n, u: w.u, type: w.type, raw: old.raw, alts: [] };
    if (old.type !== w.type) c.name = readName(ix, w.type, c.name.raw || old.raw.split(/\s+/).at(-1) || '');
  } else if (edits.weapon === null) c.weapon = { v: null, n: null, u: null, type: null, conf: 0, raw: c.weapon.raw, alts: uniq([c.weapon.v, ...c.weapon.alts].filter(Boolean)), doubts: ['weapon'] };
  for (const k of ['mr', 'rerolls', 'polarity']) if (edits[k] !== undefined) c[k] = hand(edits[k]);
  if (edits.rank !== undefined) c.rank = { ...hand(edits.rank), options: [] };
  const w = data.weapons.find(o => o.slug === c.weapon.v) || null;
  const set = (s, e) => {
    if (e.slug === null) return Object.assign(s, { slug: null, tag: null, name: null, value: null, conf: 0, doubts: ['text'], alts: s.slug ? [{ slug: s.slug }] : s.alts, hand: false });
    const slug = e.slug ?? s.slug, attr = (w && attrOf(ix, w.type, slug)) || attrOf(ix, null, slug), shown = e.shown === undefined ? s.shown ?? null : e.shown;
    if (!attr) throw new Error('estadística desconocida');
    Object.assign(s, { slug, tag: w && attrOf(ix, w.type, slug) ? attr.tag : null, name: attr.name, unit: attr.unit, shown, neg: shown == null ? null : attr.unit === 'multiply' ? shown < 1 : shown < 0 !== attr.base < 0, conf: 1, doubts: shown == null ? ['number'] : [], alts: shown == null && s.shown != null ? [{ shown: s.shown }] : [], hand: shown != null });
    return finish(s, attr);
  };
  c.stats = c.stats.map((s, i) => { const e = edits.stats?.[i]; return e === null ? null : e ? set(s, e) : s; }).filter(Boolean);
  for (const s of c.stats) if (!s.hand && s.parts && edits.weapon) { s.doubts = s.doubts.filter(k => ['text', 'cut', 'readings'].includes(k)); s.alts = s.alts.filter(x => x.slug); value(ix, w, w?.type, s); }
  for (const e of edits.add || []) c.stats.push(set({ raw: '', y: 1, h: 0, alts: [], doubts: [] }, e));
  for (const s of c.stats) s.doubts = s.doubts.filter(k => !['notInName', 'twice', 'outlier'].includes(k));
  return check(ix, c);
}

/**
 * El Riven como lo usa riven-core.js: { weapon, pos: [{ k, v }], neg, rank, pol, name, mr, rerolls }, con v a rango 8 (igual que toRank8).
 * null si falta el arma, una estadística, un número, un signo o el rango. Antes de usarlo, la persona confirma lo de `doubts`.
 */
export function toRiven(card) {
  const { weapon, stats, rank } = card;
  if (!weapon.v || rank.v == null || stats.length < 2 || stats.some(s => !s.tag || s.shown == null || s.neg == null) || stats.filter(s => s.neg).length > 1) return null;
  const at8 = s => ({ k: s.slug, v: s.unit === 'multiply' ? round(1 + (s.shown - 1) * 9 / (rank.v + 1), 4) : round(Math.abs(s.shown) * 9 / (rank.v + 1), 4) });
  const neg = stats.find(s => s.neg);
  return { weapon: weapon.v, pos: stats.filter(s => !s.neg).map(at8), neg: neg ? at8(neg) : null, rank: rank.v, pol: card.polarity.v, name: card.name.v, mr: card.mr.v, rerolls: card.rerolls.v };
}
