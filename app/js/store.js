// Guardado local. Todo vive en esta PC; nada se envía a ningún servidor.
import { DEFAULT_LOOK } from './themes.js';
import { tidy, parseBackup, whole, fitRefined } from './data-core.js';
import { createUndo } from './undo-core.js';
import { makeMove, sorted, planInv, cleanInv, reverse, scale, fail, fromCsv, oldSales, MAX_MOVES } from './ledger-core.js';

import { noteGains } from './progress-core.js';

const KEY = 'alphafang.v1';

// items[uniqueName] = { st: 'none'|'want'|'building'|'owned', parts: {partUnique: true}, start: ms, end: ms }
// stock[pieza] = piezas sueltas (sin contar las marcadas en un objeto ni las de spare, que son las que vendes en Market)
// leveled[objeto] = cuándo dijiste que ya lo subiste al máximo (leveled() de account.js dice si sigue valiendo)
// mods[ruta] = mods y arcanos sin subir; mods['ruta@rango'] = los de ese rango (sin contar los de spare)
// res[recurso] = cuánto tienes · relics[nombre] = total · relicRef[nombre] = [excepcionales, impecables, radiantes] de ese total
// ledger = historial de comercio, del más nuevo al más viejo (ver ledger-core.js) · settings.ledgerSince = cuándo empezó a haber historial en esta copia
const empty = () => ({ version: 1, items: {}, look: { ...DEFAULT_LOOK }, settings: {}, history: [], builds: [], spare: [], ledger: [], stock: {}, res: {}, mods: {}, leveled: {}, relicRef: {}, watch: [], prices: {}, routine: {}, next: {}, trial: {}, alarms: {}, rivenWatch: {} });

/** Unos datos de antes de la 2.0 no traen historial: se anota desde cuándo lo hay, para ofrecer una vez lo que quizá ya habías vendido. */
const since = (raw, data) => { if (raw.ledger === undefined && data.settings.ledgerSince === undefined) data.settings = { ...data.settings, ledgerSince: Date.now() }; return data; };

// Si algo viene mal, lo dañado se guarda aparte y la app ofrece volver a un respaldo (backup.js).
let problem = null;
function read() {
  const text = localStorage.getItem(KEY);
  if (text === null) { problem = { kind: 'missing' }; return empty(); }
  try {
    const raw = parseBackup(text), { data, lost } = tidy(raw);
    since(raw, data);
    if (lost) { aside(text); problem = { kind: 'broken', lost }; }
    return { ...empty(), ...data, look: { ...DEFAULT_LOOK, ...data.look } };
  } catch { aside(text); problem = { kind: 'broken' }; }
  return empty();
}
function aside(text) { try { localStorage.setItem('alphafang.broken', text); } catch { /* sin espacio */ } }

export const store = {
  data: read(),
  problem,   // qué pasó al leer tus datos: null, {kind: 'missing'} o {kind: 'broken', lost}
  undo: createUndo(() => store.data),
  /** Guarda. Si no se puede (disco lleno), avisa una vez y lo sigue intentando con cada cambio. */
  save() {
    if (this.held) return;   // varios cambios juntos: se guarda una vez, al final
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this.failed = false; }
    catch { if (!this.failed) { this.failed = true; this.onFail?.(); } }
  },
  /** Vuelve un paso atrás. Devuelve lo que se deshizo, o null. */
  undoLast() { const g = this.undo.undo(); if (g) this.save(); return g; },
  get(u) { return this.data.items[u] || { st: 'none', parts: {} }; },
  status(u) { return this.get(u).st || 'none'; },
  patch(u, change) {
    const cur = { ...this.get(u), ...change };
    this.undo.note('items', u); this.undo.note('gains');
    this.data.gains = noteGains(this.data.gains || [], u, this.get(u), cur, Date.now());   // lo que vas consiguiendo
    if (cur.st === 'none' && !Object.keys(cur.parts || {}).length) delete this.data.items[u];
    else this.data.items[u] = cur;
    this.save();
  },
  // Cambio en bloque (carga rápida, marcar varios). Guarda cómo estaba cada objeto para poder deshacer el último.
  bulkStatus(us, st) {
    const prev = {};
    for (const u of us) {
      const cur = this.data.items[u];
      if ((cur?.st || 'none') === st) continue;
      prev[u] = cur || null;
      this.undo.note('items', u);
      const next = { ...(cur || { parts: {} }), st };
      delete next.start; delete next.end;
      if (st === 'none' && !Object.keys(next.parts || {}).length) delete this.data.items[u]; else this.data.items[u] = next;
    }
    const n = Object.keys(prev).length;
    if (n) this.undo.note('lastBulk');
    if (n) { this.data.lastBulk = { t: Date.now(), st, prev }; this.save(); }
    return n;
  },
  lastBulk() { const b = this.data.lastBulk; return b ? { t: b.t, n: Object.keys(b.prev).length } : null; },
  undoBulk() {
    const b = this.data.lastBulk;
    if (!b) return 0;
    let n = 0;
    for (const [u, old] of Object.entries(b.prev)) {
      if (this.status(u) !== b.st) continue;   // lo cambiaste después a mano: se respeta
      this.undo.note('items', u);
      if (old) this.data.items[u] = old; else delete this.data.items[u];
      n++;
    }
    this.undo.note('lastBulk');
    delete this.data.lastBulk; this.save();
    return n;
  },
  // Rutina: done[id] = {until: ms en que se borra sola, n: cuántas van}
  routine() { const r = this.data.routine || {}; return { done: {}, hidden: [], shown: [], mine: [], ...r }; },
  setRoutine(change) { this.undo.note('routine'); this.data.routine = { ...this.routine(), ...change }; this.save(); },
  setRoutineDone(id, n, until) {
    const now = Date.now(), done = Object.fromEntries(Object.entries(this.routine().done).filter(([, d]) => d.until > now));
    if (n > 0) done[id] = { until, n }; else delete done[id];
    this.setRoutine({ done });
  },
  // Qué sigue: hidden = lo que no te interesa, quests = aventuras hechas (por su nombre en inglés)
  next() { return { hidden: [], quests: [], ...this.data.next }; },
  setNext(change) { this.undo.note('next'); this.data.next = { ...this.next(), ...change }; this.save(); },
  // Prueba en el juego: tests[id] = {r: 'ok'|'bad', t, note}
  trial() { return { tests: {}, ...this.data.trial }; },
  setTrial(change) { this.data.trial = { ...this.trial(), ...change }; this.save(); },
  // Avisos: lo que elegiste y lo que ya se avisó (sent: {id: hora}, hits: {slug: precio})
  alarms() { return { cycles: [], before: 0, fis: [], prices: {}, hits: {}, hours: 2, quiet: { on: false, from: 23, to: 8 }, pause: 0, sent: {}, log: [], ...this.data.alarms }; },
  setAlarms(change) { this.data.alarms = { ...this.data.alarms, ...change }; this.save(); },
  togglePart(u, part) {
    const cur = this.get(u);
    const parts = { ...cur.parts };
    if (parts[part]) delete parts[part]; else parts[part] = true;
    this.patch(u, { parts });
  },
  relicCount(name) { return this.data.relics?.[name] || 0; },
  setRelic(name, n) {
    this.undo.note('relics', name);
    this.data.relics = { ...(this.data.relics || {}) };
    if (n > 0) this.data.relics[name] = n; else delete this.data.relics[name];
    if (this.data.relicRef?.[name]) this.putRefined(name, this.data.relicRef[name]);   // si ya no caben, bajan las refinadas
    this.save();
  },
  putRefined(name, ref) {
    this.undo.note('relicRef', name);
    const fit = fitRefined(this.relicCount(name), ref), all = { ...this.data.relicRef };
    if (fit) all[name] = fit; else delete all[name];
    this.data.relicRef = all;
  },
  /** Cuántas tienes de cada refinamiento: [intactas, excepcionales, impecables, radiantes]. Lo que no se dijo cuenta como intacta. */
  relicSplit(name) { const t = this.relicCount(name), r = this.data.relicRef?.[name] || [0, 0, 0]; return [Math.max(0, t - r[0] - r[1] - r[2]), ...r]; },
  /** Cambia cuántas tienes de un refinamiento (0 a 3); el total se ajusta solo. */
  setRelicRef(name, ref, n) {
    const s = this.relicSplit(name); s[ref] = whole(n);
    this.undo.note('relicRef', name);
    this.data.relicRef = { ...this.data.relicRef, [name]: s.slice(1) };
    this.setRelic(name, s[0] + s[1] + s[2] + s[3]);
  },
  /** Refinas n intactas: pasan a ref (1 a 3) y el total no cambia. Devuelve cuántas pasaron. */
  refineRelic(name, ref, n = 1) {
    const s = this.relicSplit(name), k = Math.min(whole(n), s[0]);
    if (!k || !(ref >= 1 && ref <= 3)) return 0;
    s[ref] += k; this.putRefined(name, s.slice(1)); this.save();
    return k;
  },
  // Cantidades de inventario: box es 'stock' (piezas sueltas), 'res' (recursos) o 'mods' (mods y arcanos). Nunca bajan de 0. Devuelven cuánto quedó.
  setQty(box, u, n) {
    this.undo.note(box, u);
    const all = { ...this.data[box] }, q = whole(n);
    if (q) all[u] = q; else delete all[u];
    this.data[box] = all; this.save();
    return q;
  },
  addQty(box, u, d) { return this.setQty(box, u, (this.data[box]?.[u] || 0) + d); },
  /**
   * Usa piezas sueltas en un objeto: list = [{u, q}] (como lo da coverGoals en inventory-core.js).
   * Las marca como conseguidas y las quita de lo suelto. Si no alcanza para una, esa no se toca. Devuelve cuántas marcó.
   */
  useStock(itemU, list) {
    let n = 0;
    for (const { u, q } of list) {
      if (this.get(itemU).parts?.[u] || (this.data.stock?.[u] || 0) < q) continue;
      this.addQty('stock', u, -q); this.togglePart(itemU, u); n++;
    }
    return n;
  },
  // Historial de comercio. La interfaz completa está en la cabecera de ledger-core.js.
  together(fn) { if (this.held) return fn(); this.held = true; try { return fn(); } finally { this.held = false; this.save(); } },
  putLedger(list) { this.undo.note('ledger'); this.data.ledger = sorted(list); this.save(); },
  /** Aplica [[caja, clave, cambio]] al inventario. m: el movimiento, por si hay que volver a poner su renglón en la lista de venta. */
  moveInv(inv, m) {
    for (const [box, key, d] of inv) {
      if (box === 'relics') { const at = key.lastIndexOf('@'), name = key.slice(0, at), ref = Math.min(3, whole(key.slice(at + 1))); this.setRelicRef(name, ref, this.relicSplit(name)[ref] + d); continue; }
      if (box !== 'spare') { this.addQty(box, key, d); continue; }
      const list = this.data.spare || [], s = list.find(x => x.slug === key), q = whole((s?.q || 0) + d);
      this.undo.note('spare');
      this.data.spare = s ? list.map(x => (x === s ? { ...x, q } : x)).filter(x => x.q > 0) : q ? [...list, { slug: key, n: m.n, img: m.img || null, q }] : list;
      this.save();
    }
  },
  /** Anota un movimiento y descuenta del inventario una sola vez. */
  addMove(raw, { inv = true } = {}) {
    const list = this.data.ledger || [], twin = list.find(m => (raw.id && m.id === raw.id) || (raw.src && m.src === raw.src));
    if (twin) return { move: twin, miss: 0, dup: true };
    if (list.length >= MAX_MOVES) fail('full');
    const m = makeMove({ ...raw, inv: null }), p = Array.isArray(inv) ? { inv: cleanInv(inv), miss: 0 } : inv ? planInv(this.data, m) : { inv: [], miss: 0 };
    if (p.inv.length) m.inv = p.inv;
    this.together(() => { this.moveInv(p.inv, m); this.putLedger([m, ...list]); });
    return { move: m, miss: p.miss, dup: false };
  },
  /** Corrige un movimiento. Si cambia qué o cuánto, primero regresa lo que había descontado y luego descuenta lo nuevo. En una compra solo se mueve la diferencia: lo que ya usaste no vuelve. */
  editMove(id, change, { inv } = {}) {
    const list = this.data.ledger || [], old = list.find(m => m.id === id);
    if (!old) return null;
    // Si pasa a ser otro objeto, lo que era del anterior (ruta, imagen, rango, piezas) no se arrastra.
    const other = change.slug !== undefined && (change.slug || '') !== (old.slug || '') ? { u: null, img: null, rank: null, parts: null } : {};
    const m = makeMove({ ...old, ...other, ...change, id, src: old.src, inv: null }), out = m.k === 'sell' || m.k === 'ducats';
    const same = ['k', 'q', 'slug', 'u', 'rank'].every(k => old[k] === m[k]) && JSON.stringify(old.parts) === JSON.stringify(m.parts);
    let miss = 0;
    this.together(() => {
      if (inv === undefined && (same || !old.inv)) { if (old.inv) m.inv = old.inv; } else if (inv === undefined && !out && old.k === m.k) {
        m.inv = scale(old.inv, old.q, m.q);
        this.moveInv(m.inv.map(([b, k, n], i) => [b, k, n - old.inv[i][2]]).filter(x => x[2]), m);
      } else {
        this.moveInv(reverse(old.inv), old);
        const p = Array.isArray(inv) ? { inv: cleanInv(inv), miss: 0 } : inv === false ? { inv: [], miss: 0 } : out ? planInv(this.data, m) : { inv: [], miss: 0 };
        if (p.inv.length) m.inv = p.inv;
        this.moveInv(p.inv, m); miss = p.miss;
      }
      this.putLedger(list.map(x => (x === old ? m : x)));
    });
    return { move: m, miss };
  },
  /** Borra un movimiento y regresa al inventario justo lo que había movido. */
  removeMove(id, { inv = true } = {}) {
    const list = this.data.ledger || [], old = list.find(m => m.id === id);
    if (!old) return false;
    this.together(() => { if (inv) this.moveInv(reverse(old.inv), old); this.putLedger(list.filter(m => m !== old)); });
    return true;
  },
  /** Suma lo de un archivo exportado; lo que ya está no se repite. No toca el inventario. */
  importMoves(text) {
    const list = this.data.ledger || [], { moves, same, bad } = fromCsv(text, list);
    if (moves.length) this.putLedger([...moves, ...list]);
    return { added: moves.length, same, bad };
  },
  oldSales() { return oldSales(this.data); },
  skipOldSales() { this.undo.note('settings', 'ledgerSince'); this.setSetting('ledgerSince', 0); },
  setting(k) { return this.data.settings?.[k]; },
  setSetting(k, v) { this.data.settings = { ...(this.data.settings || {}), [k]: v }; this.save(); },
  addHistory(entry) { this.undo.note('history'); this.data.history = [entry, ...(this.data.history || [])].slice(0, 300); this.save(); },
  /** Anota algo en varias recompensas del historial. ts: Set de sus horas. */
  tagHistory(ts, change) { this.undo.note('history'); this.data.history = (this.data.history || []).map(h => (ts.has(h.t) ? { ...h, ...change } : h)); this.save(); },
  removeHistory(t) { this.undo.note('history'); this.data.history = (this.data.history || []).filter(h => h.t !== t); this.save(); },
  note(u) { return this.data.notes?.[u] || ''; },
  setNote(u, text) {
    const all = { ...this.data.notes };
    if (text.trim()) all[u] = text.slice(0, 500); else delete all[u];
    this.data.notes = all; this.save();
  },
  isFav(u) { return !!this.data.favs?.includes(u); },
  toggleFav(u) {
    this.undo.note('favs');
    this.data.favs = this.isFav(u) ? this.data.favs.filter(x => x !== u) : [...(this.data.favs || []), u];
    this.save();
  },
  setLook(look) { this.data.look = { ...this.data.look, ...look }; this.save(); },
  export() {
    return JSON.stringify({ app: 'Alfa Fang', exported: new Date().toISOString(), ...this.data }, null, 2);
  },
  import(text) {
    const raw = parseBackup(text), { data } = tidy(raw);
    since(raw, data);
    delete data.lastBulk;
    const next = { ...empty(), ...data, look: { ...DEFAULT_LOOK, ...data.look } };
    // Primero se guarda: si no cabe, lo que tenías sigue igual, aquí y en el disco.
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { throw new Error('No hay espacio para guardar ese respaldo, así que no cambié nada.'); }
    this.data = next; this.failed = false;
    this.undo.clear();
  },
};
