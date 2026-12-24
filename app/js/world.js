// Mundo en vivo: datos públicos de api.warframestat.us (comunidad WFCD).
import { lang, locale } from './i18n.js';
import { worldGet } from './net.js';
import { kvGet, kvSet } from './catalog.js';
import { span } from './plan-core.js';
import { store } from './store.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';
import { badge, skeleton } from './look.js';
import { eraIcon, scene, poster, timeBar, runClocks } from './art.js';

const MISSION = {
  Survival: 'Supervivencia', Defense: 'Defensa', 'Mobile Defense': 'Defensa móvil', Exterminate: 'Exterminio', Extermination: 'Exterminio',
  Capture: 'Captura', Rescue: 'Rescate', Sabotage: 'Sabotaje', Spy: 'Espionaje', Interception: 'Intercepción',
  Excavation: 'Excavación', Disruption: 'Disrupción', Hijack: 'Secuestro', 'Assassination': 'Asesinato',
  Alchemy: 'Alquimia', Cascade: 'Cascada', Flood: 'Inundación', Void: 'Vacío', 'Void Cascade': 'Cascada del Vacío',
  'Void Flood': 'Inundación del Vacío', 'Void Armageddon': 'Armagedón del Vacío', Skirmish: 'Escaramuza',
  Volatile: 'Volátil', Orphix: 'Orphix', Assault: 'Asalto', Defection: 'Deserción', Netracells: 'Netracells',
  'Infested Salvage': 'Rescate infestado', 'Mirror Defense': 'Defensa espejo', 'Free Roam': 'Mundo abierto', Caches: 'Alijos',
};
const TIERS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia'];
const CYCLES = [
  ['cetusCycle', 'Llanuras de Eidolon', s => s === 'day' ? 'Día' : 'Noche'],
  ['vallisCycle', 'Orb Vallis', s => s === 'warm' ? 'Cálido' : 'Frío'],
  ['cambionCycle', 'Deriva Cambion', s => s === 'fass' ? 'Fass' : 'Vome'],
  ['zarimanCycle', 'Zariman', s => s === 'corpus' ? 'Corpus' : 'Grineer'],
  ['earthCycle', 'Tierra', s => s === 'day' ? 'Día' : 'Noche'],
  ['duviriCycle', 'Duviri', s => ({ joy: 'Alegría', anger: 'Ira', envy: 'Envidia', sorrow: 'Tristeza', fear: 'Miedo' }[s] || s)],
];

export const world = { data: null, error: null, at: 0, tried: 0, filter: 'normal' };

// Los ciclos se repiten con duración fija. Si la API llega atrasada (el ciclo ya terminó),
// se calcula el estado de ahora en vez de mostrar «cambiando…».
const M = 60000;
export const CYCLE_RULES = {
  cetusCycle: { day: ['night', 50 * M], night: ['day', 100 * M] },
  cambionCycle: { fass: ['vome', 50 * M], vome: ['fass', 100 * M] },
  vallisCycle: { warm: ['cold', 20 * M], cold: ['warm', 400000] },
  earthCycle: { day: ['night', 240 * M], night: ['day', 240 * M] },
  zarimanCycle: { corpus: ['grineer', 150 * M], grineer: ['corpus', 150 * M] },
  duviriCycle: { joy: ['anger', 120 * M], anger: ['envy', 120 * M], envy: ['sorrow', 120 * M], sorrow: ['fear', 120 * M], fear: ['joy', 120 * M] },
};
export function freshCycles() {
  const d = world.data;
  if (!d) return;
  const now = Date.now();
  for (const [k, rule] of Object.entries(CYCLE_RULES)) {
    const c = d[k];
    if (!c?.expiry || !rule[c.state]) continue;
    let end = Date.parse(c.expiry), state = c.state, n = 0;
    while (end <= now && n++ < 50) { const [next, dur] = rule[state]; state = next; end += dur; }
    if (n) d[k] = { ...c, state, expiry: new Date(end).toISOString() };
  }
}

export async function loadWorld() {
  world.tried = Date.now();
  try {
    world.data = await worldGet();
    world.error = null;
    world.at = Date.now();
    kvSet('world', { t: world.at, d: world.data }).catch(() => {});   // para cuando no haya internet
    freshCycles();
  } catch (e) {
    world.error = 'No se pudo leer el mundo en vivo. Revisa tu conexión.';
    await useSaved();
  }
}
/** Si no hay nada que mostrar, pone lo último guardado (de hoy; más viejo ya no sirve). */
export async function useSaved() {
  if (world.data) return;
  try {
    const old = await kvGet('world');
    if (!old?.d || world.data || Date.now() - old.t > 24 * 60 * M || old.t > Date.now()) return;
    world.data = old.d; world.at = old.t;
    freshCycles();
  } catch { /* sin IndexedDB */ }
}
/** Qué pasa con la conexión: '' si todo va bien. */
export const offline = () => (!world.error ? '' : navigator.onLine ? 'El mundo en vivo no responde' : 'Sin conexión');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t = s => MISSION[s] || s;
export const missionName = t;
const PLANET = { Mercury: 'Mercurio', Earth: 'Tierra', Mars: 'Marte', Phobos: 'Fobos', Jupiter: 'Júpiter', Saturn: 'Saturno', Uranus: 'Urano', Neptune: 'Neptuno', Pluto: 'Plutón', Void: 'Vacío', 'Kuva Fortress': 'Fortaleza Kuva' };
/** «Venus/Fossa (Assassination)» → «Fossa, Venus · Asesinato». En inglés se deja como viene. */
export function place(l) {
  if (lang !== 'es') return l;
  const [, where, type, rot] = /^(.*?)(?: \(([^)]+)\))?(?:, Rotation (\w))?$/.exec(l), [planet, node] = where.split('/');
  const b = /^Level +(\d+) - (\d+) .*Bounty$/.exec(type || '');
  return (node ? `${missionName(node)}, ${PLANET[planet] || planet}` : where) + (b ? ` · contrato de nivel ${b[1]} a ${b[2]}` : type ? ` · ${type === 'Steel Path' ? 'Camino de Acero' : missionName(type)}` : '') + (rot ? ` (rotación ${rot})` : '');
}
/** «Everest (Earth)» → «Everest (Tierra)». */
export const nodeName = n => (lang !== 'es' ? n : String(n || '').replace(/ \(([^)]+)\)$/, (_, p) => ` (${PLANET[p] || p})`));

function left(ms) {
  const sec = Math.max(0, ms / 1000), d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), x = Math.floor(sec % 60);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${String(m).padStart(2, '0')}m ${String(x).padStart(2, '0')}s` : `${m}m ${String(x).padStart(2, '0')}s`;
}
export const ends = iso => `<span class="timer" data-world data-end="${Date.parse(iso)}">${left(Date.parse(iso) - Date.now())}</span>`;

/** Imagen y estado de lo que trae Baro: por su ruta en el juego o por su nombre en inglés. */
let goods = new Map();
export function indexWorld(catalog) {
  goods = new Map();
  for (const x of [...(catalog.mods || []), ...catalog.items]) for (const k of [x.u, x.en || x.n]) goods.set(k, x);
}
const IMG = 'https://cdn.warframestat.us/img/';
function goodHtml(i) {
  const x = goods.get(i.uniqueName?.replace('/StoreItems/', '/')) || goods.get(i.item), st = x ? store.status(x.u) : '';
  return `<li${st === 'want' ? ' class="want"' : ''}><span class="g-pic">${x?.img ? `<img src="${IMG}${encodeURIComponent(x.img)}" alt="" loading="lazy" decoding="async">` : icon('reward')}</span>
    <span><b>${esc(x ? x.n : i.item)}</b><em>${+i.ducats || 0} ducados · ${(+i.credits || 0).toLocaleString(locale())} cr</em>${st === 'want' ? badge('Me falta', { ico: 'goals', tone: 'energy' }) : st === 'owned' ? badge('Lo tengo', { ico: 'check' }) : ''}</span></li>`;
}
/** Cuánto dura el estado de ahora y cuál sigue, según las reglas de arriba: [estado que sigue, duración] o null. */
function turn(k, state) {
  const rule = CYCLE_RULES[k], prev = rule && Object.values(rule).find(([s]) => s === state);
  return prev && rule[state] ? [rule[state][0], prev[1]] : null;
}
function cycleHtml(c, k, name, label) {
  const to = Date.parse(c.expiry), next = turn(k, c.state);
  return `<article class="wcard w-cyc">${scene(k, c.state)}<div class="w-b"><div class="wcard-k">${name}</div><div class="wcard-v">${esc(label(c.state))}</div>
    <div class="wcard-s"><span>${next ? `cambia a ${esc(label(next[0]))} en` : 'cambia en'}</span> ${ends(c.expiry)}</div>${next ? timeBar(to - next[1], to, 'Avance del ciclo') : ''}</div></article>`;
}

export function renderWorld(el) { keepFocus(el, () => draw(el)); }
function draw(el) {
  freshCycles();
  if (!world.data) {
    el.innerHTML = world.error ? `<div class="empty">${world.error}</div>` : `<p class="hint">Cargando el mundo en vivo…</p>${skeleton(3, 'card')}`;
    return;
  }
  const d = world.data;
  const cycles = CYCLES.filter(([k]) => d[k]).map(([k, name, label]) => cycleHtml(d[k], k, name, label)).join('');

  const now = Date.now(), baro = Date.parse(d.voidTrader?.expiry) > now ? d.voidTrader : null;
  const baroActive = baro && Date.parse(baro.activation) <= now;
  const baroHtml = baro ? `
    <article class="wcard w-baro ${baroActive ? 'hot' : ''}">${poster('baro')}<div class="w-b">
      <div class="wcard-k">${esc(baro.character)}</div>
      <div class="wcard-v">${baroActive ? 'Está aquí' : 'Llega en ' + ends(baro.activation)}</div>
      <div class="wcard-s">${esc(baro.location)}${baroActive ? ' · se va en ' + ends(baro.expiry) : ''}</div>
      ${baroActive && baro.inventory?.length ? `<ul class="baro">${baro.inventory.map(goodHtml).join('')}</ul>` : ''}
    </div></article>` : '';

  const steps = o => [...(o.missions || []), ...(o.variants || [])].filter(m => m.missionType || m.type).slice(0, 3);
  const boss = (o, label, art) => o?.boss && Date.parse(o.expiry) > now ? `<article class="wcard w-boss">${poster(art)}<div class="w-b"><div class="wcard-k">${label}</div><div class="wcard-v">${esc(o.boss)}</div>
    <div class="wcard-s">${esc(o.faction)} · termina en ${ends(o.expiry)}</div>
    ${steps(o).length ? `<ol class="w-steps3">${steps(o).map(m => `<li><b>${esc(t(m.missionType || m.type))}</b><span data-no-tr>${esc(nodeName(m.node))}</span></li>`).join('')}</ol>` : ''}</div></article>` : '';

  const f = world.filter;
  const fis = (d.fissures || [])
    .filter(x => Date.parse(x.expiry) > Date.now())
    .filter(x => f === 'storm' ? x.isStorm : f === 'hard' ? x.isHard && !x.isStorm : !x.isHard && !x.isStorm)
    .sort((a, b) => (a.tierNum - b.tierNum) || Date.parse(a.expiry) - Date.parse(b.expiry));
  const byTier = TIERS.map(tier => [tier, fis.filter(x => x.tier === tier)]).filter(([, l]) => l.length);

  el.innerHTML = `
    ${world.error ? `<p class="net-note">${`${offline()}: ves lo último que se guardó, de hace ${span(Math.max(1, (now - world.at) / 6e4))}. Puede haber fisuras nuevas que no salen aquí.`}</p>` : ''}
    <h2>Ciclos</h2><div class="wgrid w-cycles">${cycles}</div>
    <h2>Comerciante y jefes</h2><div class="wgrid w-visits">${baroHtml}${boss(d.sortie, 'Incursión (sortie)', 'sortie')}${boss(d.archonHunt, 'Caza de Arconte', 'archon')}</div>
    <h2>Fisuras del Vacío</h2>
    <div class="chips" id="fis-filter">
      ${[['normal', 'Normales'], ['hard', 'Camino de Acero'], ['storm', 'Tormentas del Vacío']].map(([k, l]) =>
        `<button class="chip ${f === k ? 'active' : ''}" data-fis="${k}">${l}</button>`).join('')}
    </div>
    <div class="fis">${byTier.length ? byTier.map(([tier, l]) => `
      <div class="fis-col" data-tier="${tier}"><div class="fis-tier">${eraIcon(tier)}<b>${tier}</b> <small>${l.length}</small></div>
      ${l.map(x => `<div class="fis-row"><div><b>${esc(t(x.missionType))}</b><div class="wcard-s">${esc(nodeName(x.node))} · ${esc(x.enemy)}</div></div>${ends(x.expiry)}</div>`).join('')}
      </div>`).join('') : '<div class="empty">No hay fisuras de este tipo ahora.</div>'}</div>
    <p class="hint small">Actualizado ${new Date(world.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })} · datos de la comunidad (warframestat.us)</p>`;
  runClocks(el);
}
