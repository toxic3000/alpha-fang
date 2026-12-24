// Carga rápida: convierte nombres (leídos de la pantalla o pegados) en objetos del catálogo.
// Regla: un nombre cuenta solo si es el nombre completo. «Soma» no es «Soma Prime».
// Lo que se parece pero no es seguro sale como duda, para que lo revises antes de guardar.

const plain = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// Letras que el OCR confunde quedan iguales de los dos lados (1/l/i, 0/o, 5/s…).
const key = s => plain(s).replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '').replace(/[1l|]/g, 'i').replace(/0/g, 'o').replace(/5/g, 's').replace(/8/g, 'b');
// Rango, cantidad y palabras que acompañan al nombre sin ser parte de él.
const EXTRA = /^(?:(?:rank|rango|nivel|level|max|maximo|unranked|lv|x)?\s*\d*|\d+\s*\/\s*\d+|\d+\s*x)$/;
const isExtra = s => EXTRA.test(plain(s).replace(/[^a-z0-9/ ]+/g, ' ').trim());
const trimExtra = s => plain(s).replace(/^[\s\-*•·✓☑.]+/, '').replace(/^(?:\d+[.)]\s+|\d+\s*x\s+|x\s*\d+\s+)/, '')
  .replace(/[\s(:–-]*(?:(?:rank|rango|nivel|level|lv)\.?\s*\d+|x\s*\d+|\b\d{1,2}(?:\s*\/\s*\d{2})?|\bmax\b)[)\s]*$/, '').trim();

/** Distancia de edición con tope: devuelve tope+1 en cuanto se pasa. */
export function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Índice de nombres (en inglés y en el idioma de la app). `extra`: {u: nombre} en español. */
export function nameIndex(items, extra = {}) {
  const map = new Map();
  for (const i of items) for (const n of new Set([i.n, i.en, extra[i.u]])) {
    if (!n) continue;
    const k = key(n);
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(i.u);
  }
  const keys = [...map.keys()];
  // Nombres que son parte de otro más largo (Soma → Soma Prime): si algo quedó sin leer junto a ellos, hay duda.
  const base = new Set(keys.filter(k => keys.some(o => o !== k && (o.startsWith(k) || o.endsWith(k)))));
  // Nombres a una letra de otro (Bolto/Boltor): leídos de la pantalla siempre se revisan.
  const twin = new Set(keys.filter(k => keys.some(o => o !== k && distance(k, o, 1) <= 1 && [...map.get(o)].some(u => !map.get(k).has(u)))));
  return { map, keys, base, twin, memo: new Map() };
}

/** Los objetos que se llaman exactamente así, o undefined. */
export const exactItem = (ix, text) => ix.map.get(key(text));

/** Busca un texto completo: {us, sure, k} o null. `us` trae más de uno si dos objetos se llaman igual. */
export function lookup(ix, text) {
  if (ix.memo.has(text)) return ix.memo.get(text);
  let out = null;
  for (const t of new Set([String(text), trimExtra(text)])) {
    const us = ix.map.get(key(t));
    if (us) { out = { us: [...us], sure: us.size === 1, k: key(t) }; break; }
  }
  if (!out) {
    const k = key(trimExtra(text)), max = k.length >= 14 ? 2 : k.length >= 6 ? 1 : 0;
    if (max) {
      const near = ix.keys.map(o => [distance(k, o, max + 1), o]).filter(([d]) => d <= max + 1).sort((a, b) => a[0] - b[0]);
      // Solo es seguro si no hay otro nombre casi igual de cerca.
      if (near.length && near[0][0] <= max && (near.length === 1 || near[1][0] > near[0][0])) {
        const us = [...ix.map.get(near[0][1])];
        out = { us, sure: near.length === 1 && us.length === 1 && k.length >= 8, k: near[0][1] };
      }
    }
  }
  if (ix.memo.size > 20000) ix.memo.clear();
  ix.memo.set(text, out);
  return out;
}

/**
 * Lo que se leyó de una pantalla ([texto, x, y, ancho, alto], en fracciones) → {sure: Set, doubt: Set} de objetos.
 * Un nombre puede ocupar hasta 3 renglones pegados en la misma columna; gana siempre el más largo.
 */
export function readScreen(ix, lines) {
  const ls = lines.map(([text, x, y, w, h]) => ({ text, x, y, w, h })).filter(l => !isExtra(l.text)).sort((a, b) => a.y - b.y || a.x - b.x);
  const below = (a, b) => b.y > a.y + a.h * 0.5 && b.y - (a.y + a.h) < a.h * 0.9
    && (Math.abs(a.x - b.x) < 0.012 || Math.abs(a.x + a.w / 2 - b.x - b.w / 2) < 0.012);
  const next = ls.map((a, i) => ls.findIndex((b, j) => j > i && below(a, b)));
  const used = new Set(), hits = [];
  for (let len = 3; len >= 1; len--) for (let i = 0; i < ls.length; i++) {
    const chain = [i];
    while (chain.length < len && next[chain.at(-1)] >= 0) chain.push(next[chain.at(-1)]);
    if (chain.length < len || chain.some(c => used.has(c))) continue;
    const hit = lookup(ix, chain.map(c => ls[c].text).join(' '));
    if (!hit) continue;
    chain.forEach(c => used.add(c));
    hits.push({ hit, chain });
  }
  const sure = new Set(), doubt = new Set();
  for (const { hit, chain } of hits) {
    const beside = [next[chain.at(-1)], next.indexOf(chain[0])].some(j => j >= 0 && !used.has(j));
    const ok = hit.sure && !ix.twin.has(hit.k) && !(beside && ix.base.has(hit.k));
    for (const u of hit.us) (ok ? sure : doubt).add(u);
  }
  for (const u of sure) doubt.delete(u);
  return { sure, doubt };
}

/** Lista pegada (un nombre por renglón, o separados por coma, punto y coma o tabulador) → {sure, doubt, unknown}. */
export function readList(ix, text) {
  const sure = new Set(), doubt = new Set(), unknown = [];
  const take = s => { const h = lookup(ix, s); if (h) for (const u of h.us) (h.sure ? sure : doubt).add(u); return !!h; };
  for (const row of String(text).slice(0, 200000).split(/[\r\n;]+/)) {
    if (!row.trim() || isExtra(row) || take(row)) continue;
    for (const cell of row.split(/[,\t|]+/)) {
      const c = cell.trim();
      if (c && !isExtra(c) && !take(c) && unknown.length < 500) unknown.push(c.slice(0, 60));
    }
  }
  for (const u of sure) doubt.delete(u);
  return { sure, doubt, unknown: [...new Set(unknown)] };
}

/* ---------- piezas, reliquias y recursos con su cantidad (solo pegados) ---------- */
// Aquí el nombre tiene que ser exacto: una letra de más cambiaría de reliquia (Lith A1, Lith A10).
const flat = s => plain(s).replace(/&/g, 'and').replace(/(\d)[^a-z0-9]+(?=\d)/g, '$1_').replace(/[^a-z0-9_]+/g, '');   // «Lith A1 4» no es Lith A14
const REF = [/\b(?:intactas?|intact)\b/, /\b(?:excepcional(?:es)?|exceptional)\b/, /\b(?:impecables?|flawless)\b/, /\b(?:radiantes?|radiant)\b/];
const NUM = '(\\d{1,3}(?:[,. ]\\d{3})+|\\d+)', AFTER = new RegExp(`^(.*?\\S)(?:\\s*[×:=(\\[|\\t–-]\\s*x?\\s*|\\s*\\bx\\s*|\\s+)${NUM}\\s*(?:x|×)?[)\\]]?$`, 'i'), BEFORE = new RegExp(`^x?\\s*${NUM}\\s*(?:x\\b|×)?\\s+(\\D.*)$`, 'i');

const RANK = /\b(?:rango|rank|nivel|r)\s*\.?\s*(\d{1,2})\b|\b(?:rango\s+|rank\s+)?max(?:imo)?\b/;   // «rango 10», «R5», «max»
/** rows: filas de inventory-core.js. extra: {ruta: nombre en español}. Un nombre que es de dos cosas no se usa; si una es un mod, gana la otra. */
export function amountIndex(rows, extra = {}) {
  const map = new Map(), put = (n, r) => { const k = n && flat(n); if (k && !(r.k === 'mod' && map.has(k) && map.get(k)?.k !== 'mod')) map.set(k, map.has(k) && map.get(k) !== r ? null : r); };
  for (const r of [...rows].sort((a, b) => (a.k === 'mod') - (b.k === 'mod'))) {
    if (r.k === 'other') continue;
    for (const n of new Set([r.n, r.en, r.alt, extra[r.u]])) { put(n, r); if (r.k === 'part' && n && !/blueprint|plano/i.test(n)) put(`${n} Blueprint`, r); }
  }
  return map;
}
/**
 * Saca de lo pegado lo que va al Inventario. isItem(nombre): objetos del Arsenal, que se dejan para readList.
 * → { list: [{ row, ref, q, given }], rest }   ref: refinamiento (0 a 3), rango del mod, o null · given: venía la cantidad · rest: lo que falta reconocer
 */
export function readAmounts(map, text, isItem = () => false) {
  const got = new Map(), rest = [];
  const one = (raw, q) => {
    const low = plain(raw), ref = REF.findIndex(x => x.test(low));
    for (const [s, k] of [[raw, null], [REF.reduce((t, x) => t.replace(x, ' '), low).replace(/\b(?:reliquias?|relics?)\b/g, ' '), ref < 0 ? null : ref]]) {
      const row = map.get(flat(s)); if (!row || (k !== null && row.k !== 'relic')) continue;
      return { row, ref: k, q };
    }
    const m = RANK.exec(low), row = m && map.get(flat(low.replace(RANK, ' '))), rank = m && (m[1] === undefined ? row?.max : +m[1]);
    return row?.k === 'mod' && rank <= row.max ? { row, ref: rank, q } : null;
  };
  const take = cell => {
    const s = cell.trim().replace(/^(?:[-*•·]\s*|\d+[.)]\s+)/, ''); if (!s) return false;
    const a = AFTER.exec(s), b = BEFORE.exec(s), n = t => Number(t.replace(/\D/g, '')), tries = [[s, null], ...(a ? [[a[1], n(a[2])]] : []), ...(b ? [[b[2], n(b[1])]] : [])];
    if (tries.some(([t]) => isItem(t))) return false;
    for (const [t, q] of tries) {
      const x = one(t, q); if (!x) continue;
      const id = `${x.row.id}#${x.ref ?? ''}`, old = got.get(id);
      if (old) { old.q += q ?? 1; old.given ||= q !== null; } else got.set(id, { row: x.row, ref: x.ref, q: q ?? 1, given: q !== null });
      return true;
    }
    return false;
  };
  for (const row of String(text).slice(0, 200000).split(/[\r\n;]+/)) {
    if (!row.trim() || take(row)) continue;
    const cells = row.split(/[\t|]+|,(?!\d{3}(?!\d))/), left = cells.filter(c => !take(c));
    rest.push(left.length === cells.length ? row : left.join('\n'));
  }
  // Si de una reliquia dijiste algún refinamiento, lo que va sin él son las intactas.
  const list = [...got.values()], named = new Set(list.filter(x => x.ref !== null).map(x => x.row.id)), out = new Map();
  for (const x of list) {
    if (x.ref === null && named.has(x.row.id)) x.ref = 0;
    const id = `${x.row.id}#${x.ref ?? ''}`, old = out.get(id);
    if (old) { old.q += x.q; old.given ||= x.given; } else out.set(id, x);
  }
  return { list: [...out.values()], rest: rest.join('\n') };
}
/** Lo que hay anotado hoy de eso, contado igual que lo pegado: en total. */
export const nowOf = ({ row, ref }) => (row.k === 'relic' && ref !== null ? row.split[ref] : row.k === 'mod' ? row.at.find(x => x.rank === (ref || 0))?.q || 0 : row.q);
/**
 * Lo que se propone al revisar. Sin cantidad en el texto no se cambia lo que ya anotaste: se deja igual y sin marcar.
 * Si no había nada, se propone 1; en los recursos nunca, porque se cuentan por cientos.
 */
export function propose(x) {
  const now = nowOf(x);
  return x.given ? { ...x, on: true } : now ? { ...x, q: now, on: false } : { ...x, on: x.row.k !== 'res' };
}
