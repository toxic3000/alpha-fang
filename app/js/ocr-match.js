// Convierte lo que el OCR de Windows leyó en la pantalla de recompensas en recompensas de reliquia del catálogo.
// Las 4 recompensas salen en columnas; cada nombre puede ocupar 1 o 2 líneas, en inglés o en español.

const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
// Palabras que no distinguen una recompensa de otra.
const SKIP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'blueprint', 'plano', 'x', '2x']);
const PLAN = /\b(blueprint|plano)\b/;
const tokens = s => norm(s).split(' ').filter(w => w && !SKIP.has(w));

function lev1(a, b) {          // ¿difieren en a lo más una letra? (errores típicos del OCR: l/i, 0/o)
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

function score(cand, block) {
  let hit = 0;
  for (const t of cand) if (block.some(b => lev1(t, b))) hit++;
  return (2 * hit) / (cand.length + block.length);
}

let index = null, indexEs = null;
/** Recompensas posibles: todo lo que sale de reliquias, con su nombre en inglés y en español (es: names-es.json, «n»). */
function rewards(catalog, es = null) {
  if (index && indexEs === es) return index;
  indexEs = es;
  const seen = new Map();
  for (const r of catalog.relics || []) for (const w of r.r) {
    if (seen.has(w.u)) continue;
    const names = [...new Set([w.en || w.n, w.n, es?.[w.u] || w.n])].map(tokens).filter(t => t.length);
    seen.set(w.u, { u: w.u, n: w.n, en: w.en || w.n, names, main: / Blueprint$/.test(w.en || w.n) });
  }
  return (index = [...seen.values()]);
}
export const resetOcrIndex = () => { index = null; };

/** Junta las líneas en bloques: una columna por recompensa, líneas pegadas una bajo otra. */
export function blocks(lines) {
  // El juego dibuja según el alto de la ventana: en una muy ancha dos recompensas vecinas quedan cerca, pero no se enciman.
  // Son de la misma columna si se enciman, o si el hueco es el de una letra (un renglón que el OCR partió en dos).
  const near = (a, b) => Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w) < Math.min(a.w / a.text.length, b.w / b.text.length);
  const ls = lines
    .map(([text, x, y, w, h]) => ({ text, x, y, w, h, xc: x + w / 2 }))
    .filter(l => l.y > 0.15 && l.y < 0.8 && tokens(l.text).length)
    .sort((a, b) => a.xc - b.xc);
  const cols = [];
  for (const l of ls) {
    const c = cols.at(-1);
    if (c && Math.abs(l.xc - c.xc) < 0.06 && c.ls.every(o => near(o, l))) { c.ls.push(l); c.xc = (c.xc * (c.ls.length - 1) + l.xc) / c.ls.length; }
    else cols.push({ xc: l.xc, ls: [l] });
  }
  const out = [];
  for (const c of cols) {
    c.ls.sort((a, b) => a.y - b.y);
    let cur = null;
    for (const l of c.ls) {
      if (cur && l.y - (cur.y + cur.h) < l.h * 1.2) { cur.text += ' ' + l.text; cur.h = l.y + l.h - cur.y; }
      else { cur = { ...l }; out.push(cur); }
    }
  }
  return out;
}

/** Recompensas reconocidas, de izquierda a derecha: [{ u, n, s }]. es: nombres en español, por si la app está en inglés y el juego no. */
export function matchRewards(catalog, lines, es) {
  const cands = rewards(catalog, es);
  const found = [];
  for (const b of blocks(lines)) {
    const bt = tokens(b.text);
    if (!bt.length) continue;
    let best = null;
    for (const c of cands) for (const nt of c.names) {
      const s = score(nt, bt);
      if (!best || s > best.s) best = { u: c.u, n: c.n, en: c.en, s, x: b.xc, c, nt };
    }
    if (!best || best.s < 0.7) continue;
    // El plano principal se llama como el objeto: si el renglón trae otra palabra y no dice «plano», es una pieza que no se entendió.
    const { c, nt, ...hit } = best;
    if (c.main && !PLAN.test(norm(b.text)) && bt.some(w => !nt.some(t => lev1(t, w)))) continue;
    found.push(hit);
  }
  return found.sort((a, b) => a.x - b.x).slice(0, 4);
}

/**
 * Fin de misión: busca en lo que se leyó de la pantalla las piezas que te faltan ({ i, p }).
 * Los nombres salen uno por renglón (a veces partidos en dos), así que se prueba cada renglón y
 * cada renglón junto con el de abajo. Hace falta que estén todas las palabras de la pieza.
 * Devuelve { i, p, n, exact }: n, cuántas se ven; exact, si lo dice un número («2 X …») y no solo que el nombre se repita.
 */
export function matchMissionParts(parts, lines, es) {
  const ls = lines.map(([text, x, y, w, h]) => ({ text, x, y, w, h })).sort((a, b) => a.y - b.y || a.x - b.x);
  const groups = ls.map(l => tokens(l.text)), from = ls.map((l, k) => [k]);
  const raw = ls.map(l => norm(l.text));
  // Cada renglón con el que tiene justo debajo, en su misma columna (los nombres largos se parten en dos).
  ls.forEach((a, k) => {
    const j = ls.findIndex((b, n) => n > k && b.y > a.y + a.h * 0.5 && b.y - (a.y + a.h) < a.h * 1.2
      && (Math.abs(a.x - b.x) < 0.03 || Math.abs(a.x + a.w / 2 - b.x - b.w / 2) < 0.03));
    if (j > 0) { groups.push([...groups[k], ...groups[j]]); raw.push(raw[k] + ' ' + raw[j]); from.push([k, j]); }
  });
  const out = [];
  for (const c of parts) {
    const names = [...new Set([c.p.fn, c.p.efn, es?.[c.p.u] || c.p.efn])].map(tokens).filter(t => t.length >= 2);
    // Todas las palabras de la pieza están en el renglón y el renglón no trae otras (salvo cantidades):
    // así «Neurópticas de Rhino Prime» no cuenta como «Rhino Prime (plano)».
    // El plano principal se llama igual que el objeto («Rhino Prime»): ese renglón debe decir «plano»/«blueprint».
    const mainBp = / Blueprint$/.test(c.p.efn);
    const hits = groups.map((g, k) => k).filter(k => names.some(nt => { const g = groups[k]; return nt.every(t => g.some(b => lev1(t, b)))
      && g.filter(w => !/^(\d|x\d+$)/.test(w)).every(b => nt.some(t => lev1(t, b)))
      && (!mainBp || PLAN.test(raw[k])); }));
    if (!hits.length) continue;
    const used = new Set(), at = k => from[k][0] + from[k].length / 10;   // de arriba abajo; cada renglón cuenta una vez
    let n = 0, exact = false;
    for (const k of hits.sort((a, b) => at(a) - at(b))) {
      if (from[k].some(x => used.has(x))) continue;
      from[k].forEach(x => used.add(x));
      const m = /^(\d{1,2}) ?x\b|\bx ?(\d{1,2})$/.exec(raw[k]), q = m ? +(m[1] || m[2]) : 1;
      if (q > 1) exact = true;
      n += Math.max(1, q);
    }
    out.push({ ...c, n, exact });
  }
  return out;
}
