// Deshacer: recuerda cómo estaba cada cosa antes de cambiarla. Sin pantalla, para poder probarlo aparte.
// Todo lo que cambia en un mismo toque se deshace junto. Los datos se reemplazan, nunca se editan por dentro: basta guardar lo anterior.

/** data(): los datos de ahora. */
export function createUndo(data, { most = 50, now = Date.now, later = queueMicrotask } = {}) {
  let stack = [], open = null;
  return {
    /**
     * Antes de cambiar data[box] entero, o solo data[box][key]. back(data): cómo se deshace, para una lista a la que también le llegan
     * cosas solas: reponerla como estaba borraría lo que llegó después.
     */
    note(box, key, back) {
      if (!open) {
        stack.push(open = { t: now(), ops: [] });
        if (stack.length > most) stack.shift();
        later(() => { open = null; });
      }
      if (back) { open.ops.push({ box, key, back }); return; }
      if (open.ops.some(o => o.box === box && o.key === key)) return;
      const d = data(), home = key === undefined ? d : d[box] || {}, k = key === undefined ? box : key;
      open.ops.push({ box, key, had: k in home, prev: home[k] });
    },
    /** Vuelve atrás un paso. Devuelve lo que se deshizo, o null. */
    undo() {
      const g = stack.pop();
      open = null;
      if (!g) return null;
      const d = data();
      for (const o of [...g.ops].reverse()) {
        if (o.back) { o.back(d); continue; }
        if (o.key === undefined) { if (o.had) d[o.box] = o.prev; else delete d[o.box]; continue; }
        const box = { ...d[o.box] };
        if (o.had) box[o.key] = o.prev; else delete box[o.key];
        d[o.box] = box;
      }
      return g;
    },
    last: () => stack.at(-1) || null,
    clear() { stack = []; open = null; },
  };
}
