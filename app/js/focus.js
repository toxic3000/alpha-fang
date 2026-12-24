// Volver a dibujar una sección sin perder el foco del teclado (tools/focus.test.mjs).
const CAN = 'button, input, select, textarea, summary, a[href], [tabindex]';
const data = x => [...x.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-no-tr');
const cls = x => x?.classList[0] || '';
/** Qué clase de control es («Me falta» de cualquier renglón) y cuál es (el de ese renglón). */
const kind = x => [x.tagName, cls(x), ...data(x).map(a => a.name)].join(' ');
const name = x => (x.id ? '#' + x.id : [kind(x), ...data(x).map(a => a.value)].join('\n'));
/** Los controles de la sección, en orden: [{ x, kind, key }]. Los repetidos se numeran. */
function controls(el) {
  const n = new Map();
  return [...el.querySelectorAll(CAN)].map(x => { const k = name(x), c = n.get(k) || 0; n.set(k, c + 1); return { x, kind: kind(x), key: `${k}\n${c}` }; });
}
/** Dónde puede quedar el foco, de lo mejor a lo que sea. was: los de antes; i: el que lo tenía; now: los de ahora. */
function* places(was, i, now) {
  const on = was[i], by = new Map(now.map(c => [c.key, c])), old = new Set(was.map(c => c.key)), same = c => c.kind === on.kind;
  if (by.has(on.key)) yield by.get(on.key);
  // El que ocupa su lugar en el mismo renglón: «Volver a probar» donde estaba «Funcionó», «−» si «+» llegó al tope.
  const vals = data(on.x).map(a => a.value).filter(Boolean), up = x => cls(x.parentElement) + ' ' + cls(x.parentElement?.parentElement);
  yield* now.filter(c => up(c.x) === up(on.x) && data(c.x).some(a => vals.includes(a.value)));
  // Uno nuevo de la misma clase en el mismo sitio; si no, el siguiente de la lista o el anterior.
  const at = now.filter(same)[was.filter(same).indexOf(on)];
  if (at && !old.has(at.key)) yield at;
  const near = [...was.slice(i + 1), ...was.slice(0, i).reverse()];
  for (const c of [...near.filter(same), ...now.filter(same), ...near]) if (by.has(c.key)) yield by.get(c.key);
  yield* now;
}
/** Llama a draw(), que vuelve a dibujar el, y deja el foco en el mismo control o en el que lo sustituye. Conserva lo que ibas escribiendo. */
export function keepFocus(el, draw) {
  const on = el?.contains(document.activeElement) && document.activeElement !== el ? document.activeElement : null;
  if (!on) return draw();
  const was = controls(el), i = was.findIndex(c => c.x === on), out = draw();
  if (i < 0 || on.isConnected || el.contains(document.activeElement)) return out;
  for (const { x, key } of places(was, i, controls(el))) {
    if (x.disabled || x.closest('[hidden]')) continue;
    x.focus({ preventScroll: true });
    if (document.activeElement !== x) continue;   // no estaba a la vista
    if (key === was[i].key && /^(INPUT|TEXTAREA)$/.test(x.tagName) && !/^(checkbox|radio)$/.test(x.type) && on.value !== on.defaultValue) {
      x.value = on.value;
      try { x.setSelectionRange(on.selectionStart, on.selectionEnd); } catch { /* un campo de número no lo admite */ }
    }
    break;
  }
  return out;
}
