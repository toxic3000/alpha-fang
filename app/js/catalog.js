// Catálogo de objetos. Viene uno incluido con la app; una vez al día se revisa si
// @wfcd/items publicó datos nuevos (nuevo Warframe, arma, etc.) y se arma uno nuevo aquí mismo.
// Misma lógica que tools/build_catalog.py.
import { cache } from './net.js';
import { lang } from './i18n.js';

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
export async function kvGet(key) {
  const db = await idb();
  return new Promise(ok => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
}
export async function kvSet(key, val) {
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
    const saved = await kvGet('catalog');
    if (saved && cmp(saved.version, bundled.version) > 0) return saved;
  } catch { /* sin IndexedDB: se usa el incluido */ }
  return bundled;
}

/**
 * Nombres en el idioma de la app. Siempre deja el nombre completo de cada pieza (p.fn) y su versión
 * en inglés (p.efn, la que entiende warframe.market). En español usa los nombres oficiales del juego
 * (data/names-es.json) y guarda el inglés en .en para buscar y consultar precios.
 */
export async function localizeCatalog(cat) {
  for (const i of cat.items) for (const p of i.parts) { p.efn = `${i.n} ${p.n}`; p.fn = p.res ? p.n : p.efn; }
  if (lang !== 'es') return cat;
  let es;
  try { es = await (await fetch('data/names-es.json')).json(); } catch { return cat; }
  for (const i of cat.items) {
    i.en = i.n; i.n = es.n[i.u] || i.n; i.desc = es.d[i.u] || i.desc;
    for (const p of i.parts) {
      p.en = p.n;
      if (p.res) { p.n = p.fn = es.n[p.u] || p.n; continue; }
      p.fn = es.n[p.u] || p.efn;
      p.n = es.p[p.n] || p.n;
    }
  }
  for (const r of cat.relics) for (const w of r.r) { w.en = w.n; w.n = es.n[w.u] || w.n; }
  for (const m of cat.mods) { m.en = m.n; m.n = es.n[m.u] || m.n; m.st = es.st[m.u] || m.st; }
  return cat;
}
/** Texto donde buscar: el nombre que ves y, si es otro, el original en inglés. */
export const hay = x => (x.n + ' ' + (x.en || '')).toLowerCase();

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

const REFINES = ['Intact', 'Exceptional', 'Flawless', 'Radiant'];
const ERA = { Lith: 0, Meso: 1, Neo: 2, Axi: 3, Requiem: 4 };
function buildRelics(raw) {
  const relics = new Map();
  for (const r of raw) {
    const p = r.name.split(' ');
    if (p.length !== 3 || !REFINES.includes(p[2])) continue;
    const name = p[0] + ' ' + p[1], ref = REFINES.indexOf(p[2]);
    if (!relics.has(name)) relics.set(name, { n: name, e: p[0], v: !!r.vaulted, img: r.imageName, r: new Map(), loc: [] });
    const rel = relics.get(name);
    if (ref === 0) rel.loc = slimDrops(r.locations, 4);
    for (const w of r.rewards || []) {
      const it = w.item || {}, u = it.uniqueName || it.name;
      if (!rel.r.has(u)) rel.r.set(u, { u, n: it.name || '', ra: 'C', c: [0, 0, 0, 0] });
      rel.r.get(u).c[ref] = w.chance || 0;
    }
  }
  return [...relics.values()].map(rel => {
    const r = [...rel.r.values()];
    for (const x of r) x.ra = x.c[0] >= 20 ? 'C' : x.c[0] >= 8 ? 'U' : 'R';
    r.sort((a, b) => 'RUC'.indexOf(a.ra) - 'RUC'.indexOf(b.ra) || a.n.localeCompare(b.n));
    return { ...rel, r };
  }).sort((a, b) => (ERA[a.e] ?? 9) - (ERA[b.e] ?? 9) || a.n.localeCompare(b.n, 'en', { numeric: true }));
}

const MOD_TYPES = new Set(['Warframe Mod', 'Primary Mod', 'Shotgun Mod', 'Secondary Mod', 'Melee Mod', 'Stance Mod']);
function buildMods(raw) {
  const seen = new Set(), out = [];
  const mods = raw.filter(m => MOD_TYPES.has(m.type) && m.baseDrain != null && !(m.name || '').includes('Riven')).map(m => {
    const stats = (m.levelStats || [{}]).at(-1)?.stats || [];
    return { u: m.uniqueName, n: m.name, ty: m.type, cn: m.compatName ?? null, pol: m.polarity || 'universal', d: m.baseDrain,
      r: m.fusionLimit || 0, ra: m.rarity, img: m.imageName, ex: !!m.isUtility, aug: !!m.isAugment, st: stats.join(' · ').replace(/<[^>]+>/g, '').slice(0, 160) };
  }).sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0) || b.r - a.r || a.u.includes('Beginner') - b.u.includes('Beginner'));
  for (const m of mods) { const k = m.n + '|' + m.ty; if (!seen.has(k)) { seen.add(k); out.push(m); } }
  return out;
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
        u: x.uniqueName, n: x.name, c: id, t: x.type, img: x.imageName, desc: (x.description || '').replace(/<[^>]+>/g, '').slice(0, 400),
        mr: x.masteryReq || 0, bt: x.buildTime || 0, bp: x.buildPrice || 0, prime: !!x.isPrime, vault: !!x.vaulted,
        rel: x.releaseDate, pol: x.polarities || [], aura: x.aura || x.auraPolarity || null, stp: x.stancePolarity || null, exp: x.exilusPolarity || null,
        parts: (x.components || []).map(c => {
          const info = lookup.get(c.uniqueName) || {};
          return {
            u: c.uniqueName, n: info.name || nameFromPath(c.uniqueName), q: c.itemCount || 1, img: info.imageName,
            res: ['Resources', 'Misc'].includes(info.category) || !c.uniqueName.includes('/Recipes/'), d: slimDrops(info.drops, 12),
          };
        }),
        d: slimDrops(x.drops, 3),
      });
    }
  }
  items.sort((a, b) => a.c.localeCompare(b.c) || a.n.localeCompare(b.n));
  return { version, categories: labels, items, relics: buildRelics(await get('Relics')), mods: buildMods(await get('Mods')) };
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
    await kvSet('catalog', fresh);
    return fresh;
  } catch (e) {
    console.warn('no se pudo actualizar el catálogo', e);
    return null;
  }
}
