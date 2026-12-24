// Pone en app/data/catalog.json qué reliquias salen hoy y dónde, según las tablas de botín oficiales. Se corre siempre después de build_catalog.py.
//   node tools/apply_drops.mjs <carpeta con missionRewards.json e info.json>
// Se bajan de https://cdn.jsdelivr.net/gh/WFCD/warframe-drop-data@gh-pages/data/. La app hace lo mismo una vez al día (app/js/catalog.js).
import fs from 'node:fs';
import path from 'node:path';
import { dropPlaces, applyDrops } from '../app/js/catalog-core.js';

const dir = process.argv[2], read = f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), out = new URL('../app/data/catalog.json', import.meta.url);
const by = dropPlaces(read('missionRewards.json')), t = Number(read('info.json').modified);
if (!by || !t) throw new Error('las tablas no traen lo que se esperaba');
const cat = applyDrops(JSON.parse(fs.readFileSync(out, 'utf8')), { t, by });
fs.writeFileSync(out, JSON.stringify(cat));
console.log(`${cat.relics.filter(r => !r.v).length} reliquias salen hoy, según las tablas del ${new Date(t).toISOString().slice(0, 10)}`);
