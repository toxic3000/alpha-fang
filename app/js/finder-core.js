// Buscador rápido: ordena lo que coincide. Sin pantalla, para poder probarlo aparte.
/** Minúsculas y sin acentos: «Fundición» → «fundicion». */
export const plain = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** entries: [{t, hay?, w?}] (texto, otros nombres, peso a favor). Todas las palabras deben aparecer. */
export function find(entries, q, max = 12) {
  const full = plain(q), words = full.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  entries.forEach((e, k) => {
    const name = e.p ??= plain(e.t), all = e.h ??= name + ' ' + plain(e.hay);
    if (!words.every(w => all.includes(w))) return;
    const starts = words.filter(w => (' ' + all).includes(' ' + w)).length / words.length;
    const score = (name === full ? 100 : 0) + (name.startsWith(full) ? 40 : 0) + starts * 20 + (e.w || 0) - name.length / 20;
    out.push({ e, score, k });
  });
  return out.sort((a, b) => b.score - a.score || a.k - b.k).slice(0, max).map(x => x.e);
}
