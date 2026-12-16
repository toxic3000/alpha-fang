// Arma app/data/where.json: de dónde sale el plano de cada objeto (mercado del juego, dojo, vendedor…).
// Uso: node tools/build_where.mjs <carpeta de @wfcd/items> <carpeta de warframe-public-export-plus> app/data/catalog.json app/data/where.json
import fs from 'node:fs';
const [, , items, pe, catalog, out] = process.argv;
const J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const FILES = ['Warframes', 'Primary', 'Secondary', 'Melee', 'Sentinels', 'Pets', 'SentinelWeapons', 'Archwing', 'Arch-Gun', 'Arch-Melee'];
const raw = new Map(FILES.flatMap(f => J(`${items}/${f}.json`)).map(x => [x.uniqueName, x]));
const { research } = J(`${pe}/ExportDojoRecipes.json`);
const bps = {};
for (const [k, v] of Object.entries(J(`${pe}/ExportRecipes.json`))) (bps[v.resultType] ??= []).push(k);
// Solo vendedores fijos; los de eventos y los que rotan por temporada no se anotan.
const VENDORS = {
  NightcapVendorManifest: 'nightcap', FiveFatesVendorManifest: 'saya', PerrinSequenceWeaponVendorManifest: 'glast', ChipperVendorManifest: 'chipper',
  InfestedLichWeaponVendorManifest: 'eleanor', HexScaldranWeaponsVendorManifest: 'hollvania', Temple1999VendorManifest: 'hollvania', OtakLastWishManifest: 'otak',
  AscensionVendorManifest: 'ordis', EntratiLabsDisruptionVendorManifest: 'sanctum', ArchimedeanVoidEclipseManifest: 'yonta', AcrithisKullervoShopManifest: 'acrithis',
  TriadPityVendorManifest: 'cathedrale', HunhowVendorManifest: 'hunhow', MelicaVendorManifest: 'melica', AspirantZorbaVendorManifest: 'zorba',
};
const sold = {};
for (const [m, v] of Object.entries(J(`${pe}/ExportVendors.json`))) {
  const who = VENDORS[m.split('/').pop()];
  if (who) for (const it of v.items || []) sold[(it.storeItem || '').replace('/StoreItems', '')] ??= who;
}
const res = {}, n = {};
for (const i of J(catalog).items) {
  const x = raw.get(i.u) || {}, b = bps[i.u] || [], tags = x.tags || [];
  const who = [i.u, ...b].map(k => sold[k]).find(Boolean);
  const w = b.some(k => research[k]) ? ['dojo'] : x.bpCost && x.marketCost ? ['market', x.bpCost] : who ? ['vendor', who]
    : x.bpStanding ? ['vendor', 'standing'] : tags.includes('Baro') ? ['baro'] : tags.includes('Kuva Lich') ? ['lich'] : tags.includes('Tenet') ? ['sister'] : tags.includes('Zaw') ? ['zaw'] : null;
  if (w) { res[i.u] = w; n[w[0]] = (n[w[0]] || 0) + 1; }
}
fs.writeFileSync(out, JSON.stringify(res));
console.log(n);
