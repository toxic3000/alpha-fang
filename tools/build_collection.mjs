// Arma app/data/collection.json, lo que no trae el catálogo y usan inventory-core.js y mastery-core.js:
//   pieces  {ruta de la pieza prime: [slug de warframe.market, ducados]}   (la ruta va sin PRE)
//   nodes   {nodo de la carta estelar: puntos de maestría}                 (los que dan 0 no vienen)
//   credits {ruta del arma: créditos}                                      (armas que el juego vende ya hechas)
//   res     [ruta, inglés, español, imagen]                               (recursos del juego; los que pide una receta ya vienen en el catálogo, con su mismo nombre)
//   mods    [ruta, inglés, español, imagen, rango máximo]                 (los que el catálogo no trae: compañeros, Archwing, Parazon, Railjack, K-Drive…)
//   arcs    [ruta, inglés, español, imagen, rango máximo]                 (los de arcanes.json, con su nombre en español para buscarlos)
//   modular [ruta, inglés, español, imagen, 'Kitgun' o 'K-Drive', segundos, créditos]   (cámaras y tablas que dan maestría y no están en el Arsenal)
// Las rutas de res, mods, arcs y modular van sin «/Lotus/».
// Uso: node tools/build_collection.mjs --raw=<carpeta con Resources.json, Misc.json y Mods.json de @wfcd/items> --es=<su i18n/es.json> [--solo-listas] [--wfm=items.json] [--regions=ExportRegions.json] [--wiki=creditos.json]
// Lo que no se dé como archivo se pide una sola vez (tres consultas en total).
import fs from 'node:fs';

const PRE = '/Lotus/Types/Recipes/';
const SRC = {
  wfm: 'https://api.warframe.market/v2/items',
  regions: 'https://cdn.jsdelivr.net/npm/warframe-public-export-plus/ExportRegions.json',
  wiki: 'https://wiki.warframe.com/api.php?action=query&format=json&formatversion=2&generator=categorymembers&gcmtitle=Category:Weapons_Purchasable_For_Credits&gcmlimit=50&prop=revisions&rvprop=content&rvslots=main',
};
const JUNCTION = 1000;   // wiki.warframe.com/w/Mastery_Rank, leída el 24-dic-2026: cada unión da 1 000 (la primera vez, y otra en Camino de Acero)

const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
async function get(k) {
  if (arg(k)) return JSON.parse(fs.readFileSync(arg(k), 'utf8'));
  const r = await fetch(SRC[k], { headers: { 'User-Agent': 'AlfaFang/1.3', Accept: 'application/json' } });
  if (!r.ok) throw new Error(`${k}: respondió ${r.status}`);
  return r.json();
}
const APP = new URL('../app/data/', import.meta.url), cat = JSON.parse(fs.readFileSync(new URL('catalog.json', APP), 'utf8'));

/* ---------- listas para el Inventario: recursos, mods y arcanos ---------- */
const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), clean = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), cut = u => u.replace(/^\/Lotus\//, '');
function lists() {
  if (!arg('raw') || !arg('es')) throw new Error('faltan --raw y --es');
  const raw = f => read(`${arg('raw')}/${f}.json`), es = read(arg('es')), esOf = u => clean(es[u]?.name), arcs = read(new URL('arcanes.json', APP)).arcanes;
  // Lo que se junta y se cuenta. Fuera: canciones, regalos, citas, adornos, paquetes y entradas internas (esas no traen nombre en el juego).
  const KINDS = ['Resource', 'Gem', 'Cut Gem', 'Plant', 'Alloy', 'Eidolon Shard', 'Fish Part', 'Pet Resource', 'Currency', 'Medallion', 'Ayatan Star', 'Ayatan Sculpture', 'Focus Lens', 'Equipment Adapter', 'Extractor', 'Misc'];
  const NOT = /\/(?:Gifts|SongItems|CapturaDates|LoreCards|MegaPrimeVault|Quest|WeeklyHard)\//, NOTN = /\bCred$|Peely Pak|^Stock$|Decorations$|^Additional |^Unlock /, res = new Map();
  for (const x of [...raw('Resources'), ...raw('Misc')]) {
    const n = clean(x.name);
    if (KINDS.includes(x.type) && x.uniqueName.startsWith('/Lotus/Types/') && !NOT.test(x.uniqueName) && !NOTN.test(n) && esOf(x.uniqueName) && !res.has(n)) res.set(n, [cut(x.uniqueName), n, esOf(x.uniqueName), x.imageName || null]);
  }
  res.set('Endo', ['Endo', 'Endo', 'Endo', null]);   // el Endo no viene con ruta propia en los datos: la clave es nuestra
  const have = new Set([...cat.mods, ...arcs].map(m => m.n)), SKIP = /Riven|^Focus Way$|^Mod Set Mod$/, mods = new Map();
  for (const m of raw('Mods')) if (!SKIP.test(m.type) && !have.has(m.name) && !mods.has(m.name) && esOf(m.uniqueName)) mods.set(m.name, [cut(m.uniqueName), clean(m.name), esOf(m.uniqueName), m.imageName || null, Number(m.fusionLimit) || 0]);
  const inCat = new Set(cat.items.map(i => i.u)), MOD = { 'Kitgun Component': 'Kitgun', 'K-Drive Component': 'K-Drive' };
  const modular = raw('Misc').filter(x => x.masterable && MOD[x.type] && !inCat.has(x.uniqueName)).map(x => [cut(x.uniqueName), x.name, esOf(x.uniqueName) || x.name, x.imageName || null, MOD[x.type], x.buildTime || 0, x.buildPrice || 0]);
  const out = { modular, res: [...res.values()], mods: [...mods.values()], arcs: arcs.map(a => [cut(a.u), a.n, esOf(a.u) || a.n, a.img || null, a.max]) };
  if (out.res.length < 400 || out.mods.length < 200 || !modular.length) throw new Error('vino muy poco: no se guarda');
  console.log({ modulares: modular.map(m => m[1]).join(', '), recursos: out.res.length, mods: out.mods.length, arcanos: out.arcs.length });
  return out;
}
const more = lists();
if (process.argv.includes('--solo-listas')) {
  fs.writeFileSync(new URL('collection.json', APP), JSON.stringify({ ...read(new URL('collection.json', APP)), ...more }));
  process.exit(0);
}

const wfm = (await get('wfm')).data, idx = new Map();
for (const i of wfm) { if (i.gameRef) idx.set(i.gameRef, i); idx.set('n:' + i.i18n.en.name.toLowerCase(), i); }
const pieces = {}, miss = [];
for (const i of cat.items) if (i.prime) for (const p of i.parts) if (!p.res) {
  const n = `n:${i.n} ${p.n}`.toLowerCase(), m = idx.get(p.u) || idx.get(p.u.replace(/Component$/, 'Blueprint')) || idx.get(n) || idx.get(n + ' blueprint');
  if (m?.ducats > 0) pieces[p.u.startsWith(PRE) ? p.u.slice(PRE.length) : p.u] = [m.slug, m.ducats]; else miss.push(`${i.n} ${p.n}`);
}

const nodes = {};
for (const [tag, r] of Object.entries(await get('regions'))) { const pts = r.missionType === 'MT_JUNCTION' ? JUNCTION : r.masteryExp; if (pts > 0) nodes[tag] = pts; }

const credits = {}, byName = new Map(cat.items.map(i => [i.n, i])), odd = [];
for (const p of (await get('wiki')).query.pages) {
  const m = /(?:purchased|bought) (?:from|in) the \[\[Market\]\] for \{\{cc\|([\d,]+)\}\}/i.exec(p.revisions[0].slots.main.content), i = byName.get(p.title);
  if (m && i) credits[i.u] = Number(m[1].replace(/,/g, '')); else odd.push(p.title);
}

const n = o => Object.keys(o).length, sum = Object.values(nodes).reduce((a, b) => a + b, 0);
if (n(pieces) < 550 || n(nodes) < 150 || !n(credits)) throw new Error('vino muy poco: no se guarda');
fs.writeFileSync(new URL('collection.json', APP), JSON.stringify({ t: new Date().toISOString().slice(0, 10), pieces, nodes, credits, ...more }));
console.log({ piezas: n(pieces), sinDucados: miss, nodos: n(nodes), puntosCarta: sum, armasPorCreditos: n(credits), raras: odd });
