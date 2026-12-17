// Guardado local. Todo vive en esta PC; nada se envía a ningún servidor.
import { DEFAULT_LOOK } from './themes.js';

import { noteGains } from './progress-core.js';

const KEY = 'alphafang.v1';

// items[uniqueName] = { st: 'none'|'want'|'building'|'owned', parts: {partUnique: true}, start: ms, end: ms }
const empty = () => ({ version: 1, items: {}, look: { ...DEFAULT_LOOK }, settings: {}, history: [], builds: [], spare: [], watch: [], prices: {}, routine: {}, next: {}, trial: {}, alarms: {} });

function read() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.version === 1) return { ...empty(), ...raw, look: { ...DEFAULT_LOOK, ...raw.look } };
  } catch { /* datos dañados: se empieza de cero */ }
  return empty();
}

export const store = {
  data: read(),
  save() { localStorage.setItem(KEY, JSON.stringify(this.data)); },
  get(u) { return this.data.items[u] || { st: 'none', parts: {} }; },
  status(u) { return this.get(u).st || 'none'; },
  patch(u, change) {
    const cur = { ...this.get(u), ...change };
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
      const next = { ...(cur || { parts: {} }), st };
      delete next.start; delete next.end;
      if (st === 'none' && !Object.keys(next.parts || {}).length) delete this.data.items[u]; else this.data.items[u] = next;
    }
    const n = Object.keys(prev).length;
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
      if (old) this.data.items[u] = old; else delete this.data.items[u];
      n++;
    }
    delete this.data.lastBulk; this.save();
    return n;
  },
  // Rutina: done[id] = {until: ms en que se borra sola, n: cuántas van}
  routine() { const r = this.data.routine || {}; return { done: {}, hidden: [], shown: [], mine: [], ...r }; },
  setRoutine(change) { this.data.routine = { ...this.routine(), ...change }; this.save(); },
  setRoutineDone(id, n, until) {
    const now = Date.now(), done = Object.fromEntries(Object.entries(this.routine().done).filter(([, d]) => d.until > now));
    if (n > 0) done[id] = { until, n }; else delete done[id];
    this.setRoutine({ done });
  },
  // Qué sigue: hidden = lo que no te interesa, quests = aventuras hechas (por su nombre en inglés)
  next() { return { hidden: [], quests: [], ...this.data.next }; },
  setNext(change) { this.data.next = { ...this.next(), ...change }; this.save(); },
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
    this.data.relics = { ...(this.data.relics || {}) };
    if (n > 0) this.data.relics[name] = n; else delete this.data.relics[name];
    this.save();
  },
  setting(k) { return this.data.settings?.[k]; },
  setSetting(k, v) { this.data.settings = { ...(this.data.settings || {}), [k]: v }; this.save(); },
  addHistory(entry) { this.data.history = [entry, ...(this.data.history || [])].slice(0, 300); this.save(); },
  removeHistory(t) { this.data.history = (this.data.history || []).filter(h => h.t !== t); this.save(); },
  setLook(look) { this.data.look = { ...this.data.look, ...look }; this.save(); },
  export() {
    return JSON.stringify({ app: 'Alpha Fang', exported: new Date().toISOString(), ...this.data }, null, 2);
  },
  import(text) {
    const raw = JSON.parse(text);
    if (raw.version !== 1 || typeof raw.items !== 'object') throw new Error('El archivo no es un respaldo de Alpha Fang.');
    this.data = { version: 1, items: raw.items, relics: raw.relics || {}, settings: raw.settings || {}, history: raw.history || [], builds: raw.builds || [], spare: raw.spare || [], watch: raw.watch || [], prices: raw.prices || {}, routine: raw.routine || {}, next: raw.next || {}, trial: raw.trial || {}, alarms: raw.alarms || {}, look: { ...DEFAULT_LOOK, ...raw.look } };
    this.data.session = raw.session || null;
    this.data.sessions = raw.sessions || [];
    this.data.gains = raw.gains || [];
    this.data.days = raw.days || [];
    this.save();
  },
};
