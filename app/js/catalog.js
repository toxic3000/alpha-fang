// Catálogo de objetos. Viene uno incluido con la app; una vez al día se revisa si
// @wfcd/items publicó datos nuevos (nuevo Warframe, arma, etc.) y se arma uno nuevo aquí mismo.
// Misma lógica que tools/build_catalog.py. Qué reliquias salen hoy se revisa aparte, en las tablas de botín: cambian sin que cambie lo demás.
import { cache } from './net.js';
import { lang, locale } from './i18n.js';
import { buildMods, dropPlaces, applyDrops, dropsOf, FORMAT } from './catalog-core.js';

const CDN = 'https://cdn.jsdelivr.net/npm/@wfcd/items@';
const META = 'https://data.jsdelivr.com/v1/package/npm/@wfcd/items';
const TABLES = 'https://cdn.jsdelivr.net/gh/WFCD/warframe-drop-data@gh-pages/data/';   // las tablas de botín oficiales, en JSON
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

/** Carga el catálogo más nuevo que haya: el guardado o el incluido. Uno armado por una versión vieja de la app no cuenta. */
export async function loadCatalog() {
  let cat = await (await fetch('data/catalog.json')).json();
  try {
    const bundled = cat, saved = await kvGet('catalog'), drops = await kvGet('drops');
    if (saved?.format === bundled.format && cmp(saved.version, bundled.version) > 0) cat = saved;
    const newest = [dropsOf(bundled), drops].reduce((a, b) => (b?.by && b.t > a.t ? b : a));   // la app nueva puede traer tablas más nuevas que las guardadas
    if (newest.t > (cat.drops || 0)) cat = applyDrops(cat, newest);
  } catch { /* sin IndexedDB: se usa el incluido */ }
  return cat;
}

/**
 * Nombres en el idioma de la app. Siempre deja el nombre completo de cada pieza (p.fn) y su versión
 * en inglés (p.efn, la que entiende warframe.market). En español usa los nombres oficiales del juego
 * (data/names-es.json) y guarda el inglés en .en para buscar y consultar precios.
 */
export async function localizeCatalog(cat) {
  const own = new Map(cat.items.map(i => [i.u, i.n]));   // una pieza que es otra arma (la Bronco de la Akbronco) lleva su nombre, no el interno
  for (const i of cat.items) for (const p of i.parts) { p.n = own.get(p.u) || p.n; p.efn = `${i.n} ${p.n}`; p.fn = p.res ? p.n : p.efn; }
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
/** De cuándo son las tablas que dicen qué reliquias salen hoy. */
export const dropsText = cat => (cat?.drops ? `Según las tablas de botín del ${new Date(cat.drops).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}.` : '');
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
    if (!relics.has(name)) relics.set(name, { n: name, e: p[0], v: !!r.vaulted, img: r.imageName, p: '', r: new Map(), loc: [] });
    const rel = relics.get(name);
    if (ref === 0) { rel.loc = slimDrops(r.locations, 4); rel.p = r.uniqueName.split('/').pop(); }   // p: con esto se reconoce en lo que vende Varzia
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
  return { version, format: FORMAT, categories: labels, items, relics: buildRelics(await get('Relics')), mods: buildMods(await get('Mods')) };
}

/** Las tablas de botín si son más nuevas que las que ya hay; null si no. */
async function newDrops(since) {
  const ask = async f => { const r = await fetch(TABLES + f); if (!r.ok) throw new Error(`las tablas de botín respondieron ${r.status}`); return r.json(); };
  const t = Number((await ask('info.json')).modified) || 0;
  if (t <= since) return null;
  const by = dropPlaces(await ask('missionRewards.json'));
  return by && { t, by };
}
/** Revisa (máx. una vez al día) si hay objetos nuevos o cambió qué reliquias salen. Devuelve el catálogo nuevo o null. */
export async function checkForUpdate(current) {
  let changed = false;
  if (!cache.get('af.drops.checked', 864e5)) try {
    const drops = await newDrops(current.drops || 0);
    cache.set('af.drops.checked', drops?.t || current.drops || 1);
    if (drops) { await kvSet('drops', drops); changed = true; }
  } catch (e) { console.warn('no se pudieron leer las tablas de botín', e); }
  if (!cache.get('af.catalog.checked', 864e5)) try {
    const meta = await (await fetch(META)).json();
    cache.set('af.catalog.checked', meta.tags.latest);
    if (cmp(meta.tags.latest, current.version || '0') > 0) {
      const fresh = await build(meta.tags.latest);
      if (fresh.items.length >= current.items.length * 0.9) {   // con datos raros no se usan
        // Lo de hoy, desde las tablas que ya se tienen; si no hay guardadas, se conserva lo que traía el catálogo de ahora.
        const drops = await kvGet('drops');
        await kvSet('catalog', applyDrops(fresh, drops?.t >= (current.drops || 0) ? drops : dropsOf(current))); changed = true;
      }
    }
  } catch (e) { console.warn('no se pudo actualizar el catálogo', e); }
  return changed ? loadCatalog() : null;
}
