// Diario del lector: qué vio y qué hizo, para saber por qué algo no salió. Vive solo en esta PC
// y aparte de tus datos: no va en los respaldos.
const KEY = 'alphafang.diary', MAX = 200;

function read() {
  try { const l = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(l)) return l; } catch { /* dañado: vacío */ }
  return [];
}

export const diary = {
  list: read(),     // del más nuevo al más viejo: {t, k, d}
  onChange: null,
  add(k, d) {
    const top = this.list[0], same = top && top.k === k && JSON.stringify(top.d) === JSON.stringify(d);
    if (same && Date.now() - top.t < 60000) return;   // lo mismo otra vez: no se repite
    this.list = [{ t: Date.now(), k, ...(d ? { d } : {}) }, ...this.list].slice(0, MAX);
    this.save();
  },
  clear() { this.list = []; this.save(); },
  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.list)); } catch { /* lleno: no se guarda */ }
    this.onChange?.();
  },
};
