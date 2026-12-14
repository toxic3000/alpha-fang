// Catálogo de objetos. Viene uno incluido con la app; una vez al día se revisa si
// @wfcd/items publicó datos nuevos (nuevo Warframe, arma, etc.) y se arma uno nuevo aquí mismo.
// Misma lógica que tools/build_catalog.py.
import { cache } from './net.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@wfcd/items@';
const META = 'https://data.jsdelivr.com/v1/package/npm/@wfcd/items';
const CATEGORIES = {
  Warframes: ['warframes', 'Warframes'], Primary: ['primary', 'Primarias'], Secondary: ['secondary', 'Secundarias'],
  Melee: ['melee', 'Cuerpo a cuerpo'], Sentinels: ['companions', 'Compañeros'], Pets: ['companions', 'Compañeros'],
  SentinelWeapons: ['companion_weapons', 'Armas de compañero'], Archwing: ['archwing', 'Archwing'],
  'Arch-Gun': ['archwing', 'Archwing'], 'Arch-Melee': ['archwing', 'Archwing'],
};
const LOOKUP = ['Components', 'Resources', 'Misc'];
const REFINE = /\s*\((Intact|Exceptional|Flawless|Radiant)\)/;

/* IndexedDB mínimo para guardar el catálogo actualizado (pesa ~1 MB). */
function idb() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open('alphafang', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function idbGet(key) {
  const db = await idb();
  return new Promise(ok => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
}
async function idbSet(key, val) {
  const db = await idb();
  return new Promise(ok => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(val, key); tx.oncomplete = ok; tx.onerror = ok; });
}

const cmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

/** Carga el catálogo más nuevo que haya: el guardado o el incluido. */
export async function loadCatalog() {
  const bundled = await (await fetch('data/catalog.json')).json();
  try {
    const saved = await idbGet('catalog');
    if (saved && cmp(saved.version, bundled.version) > 0) return saved;
  } catch { /* sin IndexedDB: se usa el incluido */ }
  return bundled;
}

function nameFromPath(u) {
  const tail = u.replace(/\/$/, '').split('/').pop().replace(/(Blueprint|Component)$/, '');
  return tail.replace(/(?!^)(?=[A-Z])/g, ' ').trim() || tail;
}
function slimDrops(drops, limit = 4) {
  const best = {};
  for (const d of drops || []) {
    const l = (d.location || '').replace(REFINE, '');
    const c = d.chance || 0;
    if (!best[l] || c > best[l].c) best[l] = { l, c: Math.round(c * 100) / 100, r: d.rarity || '' };
  }
  return Object.values(best).sort((a, b) => b.c - a.c).slice(0, limit);
}

async function build(version) {
  const get = async name => (await fetch(`${CDN}${version}/data/json/${name}.json`)).json();
  const lookup = new Map();
  for (const name of LOOKUP) for (const x of await get(name)) lookup.set(x.uniqueName, x);
  const items = [], seen = new Set(), labels = {};
  for (const [src, [id, label]] of Object.entries(CATEGORIES)) {
    labels[id] = label;
    for (const x of await get(src)) {
      if (!x.masterable || seen.has(x.uniqueName)) continue;
      seen.add(x.uniqueName);
      items.push({
        u: x.uniqueName, n: x.name, c: id, t: x.type, img: x.imageName, desc: (x.description || '').slice(0, 400),
        mr: x.masteryReq || 0, bt: x.buildTime || 0, bp: x.buildPrice || 0, prime: !!x.isPrime, vault: !!x.vaulted,
        rel: x.releaseDate,
        parts: (x.components || []).map(c => {
          const info = lookup.get(c.uniqueName) || {};
          return {
            u: c.uniqueName, n: info.name || nameFromPath(c.uniqueName), q: c.itemCount || 1, img: info.imageName,
            res: ['Resources', 'Misc'].includes(info.category) || !c.uniqueName.includes('/Recipes/'), d: slimDrops(info.drops),
          };
        }),
        d: slimDrops(x.drops, 3),
      });
    }
  }
  items.sort((a, b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n));
  return { version, categories: labels, items };
}

/** Revisa (máx. una vez al día) si hay datos nuevos. Devuelve el catálogo nuevo o null. */
export async function checkForUpdate(current) {
  if (cache.get('af.catalog.checked', 864e5)) return null;
  try {
    const meta = await (await fetch(META)).json();
    cache.set('af.catalog.checked', meta.tags.latest);
    if (cmp(meta.tags.latest, current.version || '0') <= 0) return null;
    const fresh = await build(meta.tags.latest);
    if (fresh.items.length < current.items.length * 0.9) return null; // datos raros: no se usan
    await idbSet('catalog', fresh);
    return fresh;
  } catch (e) {
    console.warn('no se pudo actualizar el catálogo', e);
    return null;
  }
}
