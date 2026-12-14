// Guardado local. Todo vive en esta PC; nada se envía a ningún servidor.
import { DEFAULT_LOOK } from './themes.js';

const KEY = 'alphafang.v1';

// items[uniqueName] = { st: 'none'|'want'|'building'|'owned', parts: {partUnique: true}, start: ms, end: ms }
const empty = () => ({ version: 1, items: {}, look: { ...DEFAULT_LOOK }, settings: {}, history: [], builds: [], spare: [], watch: [], prices: {} });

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
    if (cur.st === 'none' && !Object.keys(cur.parts || {}).length) delete this.data.items[u];
    else this.data.items[u] = cur;
    this.save();
  },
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
    this.data = { version: 1, items: raw.items, relics: raw.relics || {}, settings: raw.settings || {}, history: raw.history || [], builds: raw.builds || [], spare: raw.spare || [], watch: raw.watch || [], prices: raw.prices || {}, look: { ...DEFAULT_LOOK, ...raw.look } };
    this.save();
  },
};
