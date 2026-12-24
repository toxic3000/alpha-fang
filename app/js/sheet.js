// Ficha de un objeto: qué es, cómo se consigue hoy, sus números contra los demás, habilidades, piezas, tus builds y su precio.
//   indexSheet(catalog)   al cambiar de catálogo          bindSheet(hooks)   una vez, al abrir
//   openSheet(ruta)       la abre; si ya está abierta con ese objeto, la vuelve a dibujar sin perder el foco ni el lugar
//   Si la abriste desde una lista, «Anterior» y «Siguiente» (Alt + flechas) la recorren en su orden y con sus filtros.
//   closeSheet(stay)      la cierra y regresa el foco a lo que tocaste para abrirla (stay: no, porque vas a otra sección)
// Los números salen de data/stats.json y data/abilities.json. Lo que esos datos no traen se dice; nada se supone.
import { store } from './store.js';
import { lang, locale } from './i18n.js';
import { icon, dmgIcon } from './icons.js';
import { bar, badge, emptyState, skeleton } from './look.js';
import { catIcon, eraIcon, ring, runClocks } from './art.js';
import { rewardTarget, REFINE_LABEL } from './relics.js';
import { howFor, wayOf } from './next.js';
import { placeKind } from './next-core.js';
import { myRank, rankOf } from './account.js';
import { masteryPoints, maxRank } from './mastery.js';
import { loadCollection } from './inventory.js';
import { slugFor, slugSync, priceOf, lastQuote, itemOf, marketUrl } from './market.js';
import { ledgerBtn } from './ledger.js';
import { setOrParts } from './market-core.js';
import { isWatched, toggleWatch } from './trade.js';
import { world, ends, missionName, place, nodeName } from './world.js';
import { makePlan, ago } from './relic-plan-core.js';
import { split, inventory, verdict, rateOf } from './inventory-core.js';
import { loadGameData } from './game-data.js';
import { makeData, buildStats, abilityPrice } from './build-stats.js';
import { BUILD_CATS, capacity, formaCount, newBuild } from './builds.js';
import { findMod } from './builds-core.js';

const IMG = 'https://cdn.warframestat.us/img/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = n => (n ? `<img src="${IMG}${encodeURIComponent(n)}" alt="" loading="lazy" decoding="async">` : '');
const num = (n, d = 2) => Number(n).toLocaleString(locale(), { maximumFractionDigits: d });
const pct = (n, d = 1) => `${num(n, d)} %`;
const raw = s => `<span data-no-tr>${esc(s)}</span>`;
const enName = x => x.en || x.n;

/** Lo abierto. back: las fichas por las que pasaste para llegar a esta. list: los objetos de la lista desde donde la abriste. */
export const sheet = { u: null, tab: 'sum', back: [], list: [] };
let hooks = {}, cat = null, byId = new Map(), from = new Map(), origin = null;
let game = null, D = null, gameBad = false, coll = null, groups = new Map();
let price = { state: 'busy', ref: null };   // busy | ok | none | fail

export function indexSheet(catalog) {
  cat = catalog; byId = new Map(cat.items.map(i => [i.u, i])); from = null; groups = new Map();
  if (game) D = makeData({ catalog: cat, ...game });
}
/** Las reliquias de cada pieza: Map(pieza → [{rel, w}]). El catálogo solo apunta 12 lugares por pieza; aquí van todas. */
function relicsOf(u) {
  if (!from) {
    from = new Map();
    for (const rel of cat.relics || []) for (const w of rel.r) { const t = rewardTarget(w.u); if (t) (from.get(t.part) || from.set(t.part, []).get(t.part)).push({ rel, w }); }
  }
  return from.get(u) || [];
}
async function needGame() {
  if (game || gameBad) return;
  try { game = await loadGameData(); D = makeData({ catalog: cat, ...game }); } catch { gameBad = true; }
  if (sheet.u) paint();
}
async function needColl() {
  if (coll) return;
  coll = await loadCollection() || {};
  if (sheet.u && sheet.tab === 'market') paint();
}

/* ---------- números contra los demás ---------- */
/** Dónde queda v entre los demás: { v: 0 a 1, text } o null si son muy pocos. lower: menos es mejor. */
export function standing(all, v, lower = false) {
  if (all.length < 8 || v == null) return null;
  const less = all.filter(x => x < v).length, more = all.filter(x => x > v).length, wins = lower ? more : less, loses = lower ? less : more, of = all.length - 1;
  const p = n => Math.min(99, Math.max(1, Math.round(n / of * 100)));
  return { v: (wins + (all.length - wins - loses) / 2) / all.length,
    text: !wins && !loses ? 'Igual que los demás' : !loses ? 'Lo mejor de su grupo' : !wins ? 'Lo más bajo de su grupo' : wins >= loses ? `Supera al ${p(wins)} %` : `Por debajo del ${p(loses)} %` };
}
const PCT = v => pct(v * 100), SEC = v => `${num(v)} s`, MET = v => `${num(v)} m`, MUL = v => `${num(v)}×`;
// [dato, nombre, qué significa, formato, menos es mejor]
const FRAME = [
  ['health', 'Salud', 'Lo que aguantas antes de caer.'], ['shield', 'Escudo', 'Se gasta antes que la salud y se recupera solo.'],
  ['armor', 'Armadura', 'Reduce el daño a la salud: con 300 se queda en la mitad.'], ['energy', 'Energía', 'La que puedes juntar para usar habilidades.'],
  ['sprint', 'Velocidad de carrera', 'Qué tan rápido corre: 1 es la velocidad base.'],
];
const CRIT = [
  ['critChance', 'Probabilidad crítica', 'Qué tan seguido el daño sale crítico.', PCT], ['critMult', 'Daño crítico', 'Por cuánto se multiplica un crítico.', MUL],
  ['status', 'Probabilidad de estado', 'Qué tan seguido aplica el efecto de su tipo de daño.', PCT],
];
const GUN = [
  ['total', 'Daño por disparo', 'La suma de todos sus tipos de daño, sin mods.'], ...CRIT, ['fireRate', 'Cadencia', 'Disparos por segundo.'], ['multishot', 'Multidisparo', 'Proyectiles que salen en cada disparo.'],
  ['magazine', 'Cargador', 'Disparos antes de recargar.'], ['reload', 'Recarga', 'Lo que tarda en recargar. Menos es mejor.', SEC, true], ['accuracy', 'Precisión', 'Qué tan juntos caen los disparos.'],
];
const MELEE = [
  ['total', 'Daño por golpe', 'La suma de todos sus tipos de daño, sin mods.'], ...CRIT, ['fireRate', 'Velocidad de ataque', 'Qué tan rápido encadena los golpes.'], ['range', 'Alcance', 'Hasta dónde llega el golpe.', MET],
  ['heavy', 'Ataque pesado', 'Su daño, sin contar el combo.'], ['windUp', 'Preparación del pesado', 'Lo que tarda en salir. Menos es mejor.', SEC, true], ['slam', 'Golpe al suelo', 'Su daño al caer desde el aire.'],
  ['comboDuration', 'Duración del combo', 'Lo que dura la cuenta sin pegar.', SEC], ['blockAngle', 'Ángulo de bloqueo', 'Qué tan ancho cubre al bloquear.', v => `${num(v)}°`],
];
const kindOf = i => (game.stats.frames[i.u] ? 'frames' : game.stats.companions[i.u] ? 'companions' : game.stats.weapons[i.u] ? 'weapons' : null);
const numbers = i => { const k = kindOf(i); return k ? game.stats[k][i.u] : null; };
const at30 = (s, k) => s.r30?.[k] ?? s[k] ?? null;
/** Con quién se compara: los de su categoría; en Warframes y Archwing, además, los de su tipo. */
const groupOf = i => (['warframes', 'archwing'].includes(i.c) ? `${i.c}|${i.t}` : i.c);
function peers(i) {
  const g = groupOf(i);
  if (!groups.has(g)) groups.set(g, cat.items.filter(x => groupOf(x) === g).map(numbers).filter(s => s && (s.total || s.health)));
  return groups.get(g);
}
const groupName = i => (i.c === 'archwing' || i.t === 'Necramech' ? i.t : cat.categories[i.c] || i.c);

function statRow([k, label, why, f = num, lower], s, list, frame) {
  const v = at30(s, k);
  if (v == null || (k === 'multishot' && v === 1)) return '';
  const st = standing(list.map(x => at30(x, k)).filter(x => x != null), v, lower), base = frame && s.r30 && s[k] !== v ? s[k] : null;
  return `<li><div class="sh-st"><b>${label}</b><small>${why}</small></div>
    <div class="sh-val">${base != null ? `<span class="sh-r0"><small>Rango 0</small><span data-no-tr>${esc(f(base))}</span></span>` : ''}<span>${frame && s.r30 && base != null ? '<small>Rango 30</small>' : ''}<b data-no-tr>${esc(f(v))}</b></span></div>
    <div class="sh-cmp">${st ? `<span class="sh-bar" style="--v:${+st.v.toFixed(3)}" aria-hidden="true"><i></i></span><small>${st.text}</small>` : ''}</div></li>`;
}
const TRIGGER = { Auto: 'Automático', Semi: 'Semiautomático', Burst: 'Ráfaga', 'Auto Burst': 'Ráfaga automática', Held: 'Mantener', Charge: 'Carga', Duplex: 'Dúplex', Active: 'Activo' };
const SHOT = { 'Hit-Scan': 'Instantáneo', Hitscan: 'Instantáneo', Projectile: 'Proyectil', AoE: 'Área', Thrown: 'Lanzado', DoT: 'Daño en el tiempo' };
function attackRow(a, label) {
  const total = Object.values(a.d).reduce((x, y) => x + y, 0), far = a.t === 'AoE' && a.fo?.[1] > 0 ? a.fo[1] : null;
  return `<tr><th scope="row"><b>${esc(label)}</b><small>${[a.t && SHOT[a.t] ? `<span>${SHOT[a.t]}</span>` : '', far ? `<span data-no-tr>${esc(MET(far))}</span>` : '', a.ps ? `<span data-no-tr>${esc(num(a.ps))} m/s</span>` : '', a.ct ? `<span>${`carga ${num(a.ct)} s`}</span>` : ''].filter(Boolean).join(' · ')}</small></th>
    <td><b data-no-tr>${num(total, 1)}</b><span class="sh-ds">${Object.keys(a.d).map(k => dmgIcon(k)).join('')}</span></td><td data-no-tr>${a.cc != null ? `${pct(a.cc * 100)}<small>${a.cm != null ? MUL(a.cm) : ''}</small>` : '—'}</td><td data-no-tr>${a.sc != null ? pct(a.sc * 100) : '—'}</td><td data-no-tr>${a.fr != null ? num(a.fr) : '—'}</td></tr>`;
}
function versions(i, s) {
  if (!s.base) return '';
  const list = cat.items.filter(x => x !== i && x.c === i.c && game.stats.weapons[x.u]?.base === s.base);
  return list.length ? `<section class="af-panel sh-p"><h3>Otras versiones</h3><div class="sh-vers">${list.map(x => `<button class="sh-mini" data-open="${esc(x.u)}" data-fk="v:${esc(x.u)}">${img(x.img)}<span data-no-tr>${esc(x.n)}</span></button>`).join('')}</div></section>` : '';
}
const wait = () => (gameBad ? emptyState({ title: 'No se pudieron leer los datos', text: 'Cierra y abre la app para intentarlo otra vez.' }) : skeleton(4, 'line'));
function statsPanel(i) {
  if (!game) return wait();
  const s = numbers(i), frame = !['weapons', null].includes(kindOf(i));
  if (!s || !(s.total || s.health)) return emptyState({ title: 'Sin números', text: 'Los datos del juego no traen las estadísticas de este objeto. En las piezas modulares dependen de cómo lo armes.' });
  const list = peers(i), melee = s.comboDuration != null, rows = frame ? FRAME : melee ? MELEE : GUN, few = list.length < 8;
  const atk = (s.attacks || []).filter(a => a.d), named = frame || !s.damage ? [] : buildStats({ u: i.u, slots: [] }, i, D)?.attacks || [];
  const sum = frame ? 0 : Object.values(s.damage).reduce((a, b) => a + b, 0);
  return `<section class="af-panel sh-p"><div class="sh-h"><h3>Contra los demás</h3>${few ? '' : `<span class="sh-of"><b data-no-tr>${list.length}</b> · <span>${esc(groupName(i))}</span></span>`}</div>
      <p class="sh-note">${few ? 'Hay muy pocos de su tipo para compararlo.' : 'Mientras más llena la barra, a más supera. La raya del centro es la mitad del grupo.'}${frame && s.r30 ? ' <span>Se compara a rango 30, sin mods.</span>' : ' <span>Todo sin mods.</span>'}</p>
      <ul class="sh-stats">${rows.map(r => statRow(r, s, list, frame)).join('')}</ul>
      ${s.trigger || s.noise ? `<p class="sh-tr">${s.trigger ? `<span><span>Gatillo</span> <b>${esc(TRIGGER[s.trigger] || s.trigger)}</b></span>` : ''}${s.noise ? `<span><span>Ruido</span> <b>${/silent/i.test(s.noise) ? 'Silenciosa' : 'Alerta a los enemigos'}</b></span>` : ''}</p>` : ''}</section>
    ${sum ? `<section class="af-panel sh-p"><h3>Daño por tipo</h3><ul class="sh-dmg">${Object.entries(s.damage).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li>${dmgIcon(k, { text: true })}<span class="sh-bar flat" style="--v:${+(v / sum).toFixed(3)}" aria-hidden="true"><i></i></span><span data-no-tr><b>${num(v, 1)}</b> · ${pct(v / sum * 100, 0)}</span></li>`).join('')}</ul></section>` : ''}
    ${atk.length ? `<section class="af-panel sh-p"><h3>Sus ataques</h3><div class="sh-scroll" tabindex="0" role="region" aria-label="Sus ataques" data-fk="atk"><table class="sh-t"><thead><tr><th scope="col">Ataque</th><th scope="col">Daño</th><th scope="col">Crítico</th><th scope="col">Estado</th><th scope="col">Por segundo</th></tr></thead><tbody>${atk.map((a, k) => attackRow(a, named[k]?.n === a.n ? named[k].label : a.n)).join('')}</tbody></table></div></section>` : ''}
    ${versions(i, s)}`;
}

/* ---------- habilidades ---------- */
const hasAbilities = i => i.c === 'warframes' || i.t === 'Archwing';
function abilitiesPanel(i) {
  if (!game) return wait();
  const f = game.abilities.frames[i.u];
  if (!f?.abilities?.length) return emptyState({ title: 'Sin datos de sus habilidades', text: 'Los datos del juego que usa la app no las traen todavía.' });
  const who = enName(i).replace(/ (Prime|Umbra)$/, ''), holes = /\bX\b/.test([f.passive, ...f.abilities.map(a => a.d)].join(' '));
  let cost = 0;
  const cards = f.abilities.map((a, k) => {
    const x = D.helminth.get(a.n.toLowerCase()), own = x?.w === who ? x : null, p = own && abilityPrice(own, who, false);
    if (p) cost++;
    return `<li class="af-panel sh-ab"><span class="sh-abi">${icon('star')}${img(a.img)}</span><div><div class="sh-h"><h3><span data-no-tr>${k + 1}. ${esc(a.n)}</span></h3>${p ? badge(`${p.kind === 'shield' ? 'Cuesta escudo:' : 'Cuesta energía:'} ${num(p.v)}`, { tone: 'energy' }) : ''}</div>
      <p lang="en" data-no-tr>${esc(a.d)}</p>${own?.vals?.length ? `<ul class="sh-vals">${own.vals.filter(v => v.v != null).map(v => `<li data-no-tr><small>${esc(lang === 'en' ? v.en || v.n : v.n)}</small><b>${num(v.v)}${v.u ? ` ${esc(v.u === 'x' ? '×' : v.u)}` : ''}</b></li>`).join('')}</ul>` : ''}</div></li>`;
  }).join('');
  return `${f.passive ? `<section class="af-panel sh-p sh-pas"><h3>Pasiva</h3><p lang="en" data-no-tr>${esc(f.passive)}</p></section>` : ''}<ol class="sh-abs">${cards}</ol>
    <ul class="sh-foot">${lang === 'es' ? '<li>El texto de cada habilidad viene en inglés: así llega en los datos.</li>' : ''}${holes ? '<li>Donde ves una X, el juego pone un número que los datos no traen.</li>' : ''}${cost ? '<li>El costo y los valores son a rango máximo y sin mods.</li>' : ''}${cost < f.abilities.length ? '<li>El costo solo se conoce en las habilidades que Helminth puede copiar.</li>' : ''}</ul>`;
}

/* ---------- de dónde sale ---------- */
const KIND = { event: 'De un evento', shop: 'Con reputación', quest: 'Aventura' };
export { place };
const isRelic = l => / Relic$/.test(l);
const byChance = (a, b) => (placeKind(a.l) !== 'mission') - (placeKind(b.l) !== 'mission') || b.c - a.c;
const placeLi = d => { const k = KIND[placeKind(d.l)]; return `<li><span data-no-tr>${esc(place(d.l))}</span>${k ? `<span class="tag vault">${k}</span>` : ''}<b data-no-tr>${pct(d.c)}</b></li>`; };
/** Una lista con lo primero a la vista y lo demás en un desplegable. key: para recordar si estaba abierto. */
function placesHtml(d, key, show = 3) {
  const l = [...d].filter(x => !isRelic(x.l)).sort(byChance); if (l.length === show + 1) show++;   // por uno solo no hace falta desplegar
  return l.length ? `<ul class="sh-pl">${l.slice(0, show).map(placeLi).join('')}</ul>${l.length > show ? `<details data-d="${esc(key)}"><summary data-fk="d:${esc(key)}">${`Ver otros ${l.length - show} lugares`}</summary><ul class="sh-pl">${l.slice(show).map(placeLi).join('')}</ul></details>` : ''}` : '';
}
const relHead = `<thead><tr><th scope="col">Reliquia</th>${REFINE_LABEL.map(l => `<th scope="col">${l}</th>`).join('')}</tr></thead>`;
function relRow({ rel, w }) {
  const mine = store.relicSplit(rel.n), n = store.relicCount(rel.n), top = Math.max(...w.c);
  return `<tr${n ? ' class="mine"' : ''}><th scope="row"><button class="link" data-relic="${esc(rel.n)}" data-fk="r:${esc(w.u + rel.n)}">${eraIcon(rel.e)}${raw(rel.n)}</button><small>${rel.v ? `<span class="tag vault">${icon('lock')}En la bóveda</span>` : '<span class="tag avail">Se consigue</span>'}${n ? ` <span class="tag meta">Tienes ${n}</span>` : ''}</small></th>
    ${w.c.map((c, k) => `<td${c === top && c > Math.min(...w.c) ? ' class="top"' : ''}><b data-no-tr>${c ? pct(c) : '—'}</b>${mine[k] ? `<small>tienes ${mine[k]}</small>` : ''}</td>`).join('')}</tr>`;
}
/** Primero las que tienes, luego las que se consiguen hoy y al final las de la bóveda. */
export const relicOrder = (list, count) => [...list].sort((a, b) => (count(b.rel.n) > 0) - (count(a.rel.n) > 0) || !!a.rel.v - !!b.rel.v || Math.max(...b.w.c) - Math.max(...a.w.c) || a.rel.n.localeCompare(b.rel.n, 'en', { numeric: true }));
function relicsHtml(p, show = 3) {
  const l = relicOrder(relicsOf(p.u), n => store.relicCount(n)); if (!l.length) return ''; if (l.length === show + 1) show++;
  const table = (rows, more) => `<table class="sh-t sh-rel"><caption class="sh-vh">${more ? 'Más reliquias' : 'Reliquias y probabilidad según su refinamiento'}</caption>${relHead}<tbody>${rows.map(relRow).join('')}</tbody></table>`;
  return `${table(l.slice(0, show))}${l.length > show ? `<details data-d="rel:${esc(p.u)}"><summary data-fk="d:rel:${esc(p.u)}">${`Ver otras ${l.length - show} reliquias`}</summary>${table(l.slice(show), true)}</details>` : ''}`;
}

/* ---------- piezas ---------- */
const refOf = p => slugSync(p.u, p.efn);
const sellOf = p => { const r = refOf(p), q = r && lastQuote(r); return q?.sell ?? null; };
/** Si lo que anotaste de un recurso alcanza para este objeto. */
function enough(p, i) {
  const s = store.get(i.u), n = store.data.res?.[p.u] || 0;
  return !n || s.parts?.[p.u] || ['owned', 'building'].includes(s.st) ? '' : n >= p.q ? badge('Te alcanza', { ico: 'check' }) : `<span>${`Te faltan ${num(p.q - n)}`}</span>`;
}
function pieceHtml(p, i, s, k) {
  const got = !!s.parts?.[p.u], other = byId.get(p.u), res = p.res && enName(p) !== 'Blueprint' && !other, using = !['owned', 'building'].includes(s.st), pl = sellOf(p);
  let have = '';
  if (other) have = `<p class="sh-have">${store.status(p.u) === 'owned' ? badge('Lo tienes', { ico: 'check' }) : '<span>Es otro objeto: también hay que conseguirlo.</span>'}<button class="btn small ghost" data-open="${esc(p.u)}" data-fk="o:${k}">Ver su ficha</button></p>`;
  else if (res) {
    const n = store.data.res?.[p.u] || 0;
    have = `<p class="sh-have"><label><span>Tienes</span> <input type="number" min="0" step="1" inputmode="numeric" value="${n}" data-res="${esc(p.u)}" data-fk="q:${esc(p.u)}" aria-label="${esc(`Cuánto tienes de ${p.n}`)}"></label><span data-enough="${k}">${enough(p, i)}</span></p>`;
  } else {
    const n = store.data.stock?.[p.u] || 0;
    have = `<p class="sh-have"><span>Sueltas</span><span class="counter"><button data-stock="-1" data-p="${esc(p.u)}" data-fk="s-:${k}" aria-label="Quitar una"${n ? '' : ' disabled'}>−</button><span data-no-tr>${n}</span><button data-stock="1" data-p="${esc(p.u)}" data-fk="s+:${k}" aria-label="Agregar una">+</button></span>${using && !got && n >= p.q ? `<button class="btn small" data-use="${esc(p.u)}" data-q="${p.q}" data-fk="u:${k}">Usar aquí</button>` : ''}</p>`;
  }
  const src = other ? '' : relicsHtml(p) + placesHtml(p.d || [], 'pl:' + k);
  const more = src && (got || res) ? `<details data-d="src:${k}"><summary data-fk="d:src:${k}">De dónde sale</summary>${src}</details>` : src;
  return `<li class="sh-pc${res ? ' res' : ''}${got ? ' got' : ''}"><label class="part${got ? ' got' : ''}"><input type="checkbox" data-part="${esc(p.u)}" data-fk="p:${k}"${got ? ' checked' : ''}><span class="p-pic">${img(p.img)}</span>
      <span><span class="part-name">${esc(p.n)}</span> <span class="part-qty" data-no-tr>×${num(p.q)}</span><span class="part-price" data-pk="${k}" data-no-tr>${pl != null ? `${num(pl)} pl` : ''}</span></span></label>
    <div class="sh-src">${have}${more || (!other && !res ? '<p class="sh-note">Su origen está en «Dónde se consigue».</p>' : res ? '<p class="sh-note">Los datos no dicen dónde sale.</p>' : '')}</div></li>`;
}
function piecesHtml(i, s) {
  const ps = i.parts.map((p, k) => ({ p, k })), got = ps.filter(x => s.parts?.[x.p.u]).length; if (!ps.length) return '';
  const res = x => x.p.res && enName(x.p) !== 'Blueprint' && !byId.has(x.p.u), a = ps.filter(x => !res(x)), b = ps.filter(res), list = (l, cls) => (l.length ? `<ul class="sh-pcs ${cls}">${l.map(({ p, k }) => pieceHtml(p, i, s, k)).join('')}</ul>` : '');
  return `<div class="d-need"><h2>${`Qué necesita · ${got} de ${ps.length}`}</h2>${bar(got / ps.length, 'Piezas que ya tienes')}</div>${list(a, 'main')}${b.length ? `<h3 class="sh-sub">Recursos</h3>${list(b, 'few')}` : ''}`;
}

/* ---------- lo mejor ahora ---------- */
const kinds = f => (f.isStorm ? 'Tormenta del Vacío' : f.isHard ? 'Camino de Acero' : '');
function fissureLine(P, era) {
  const L = P.live('any'), f = [...(L.by[era] || [])].sort((a, b) => (a.isStorm || a.isHard ? 1 : 0) - (b.isStorm || b.isHard ? 1 : 0))[0];
  if (!L.known) return `<p>${icon('info')}<span>${L.text}</span></p>`;
  return `<p>${icon(f ? 'world' : 'info')}<span>${f ? `<span>${`Fisura ${esc(f.tier)} abierta:`}</span> <b>${esc(missionName(f.missionType))}</b> · <span data-no-tr>${esc(nodeName(f.node))}</span>${kinds(f) ? ` · <span>${kinds(f)}</span>` : ''} · <span>termina en</span> ${ends(f.expiry)}` : `<span>${`Ahora no hay fisura ${esc(era)} abierta.`}</span>`}</span></p>${L.text ? `<p class="sh-note">${L.text}</p>` : ''}`;
}
/** Qué reliquia abrir para lo que falta de este objeto: tuyas con fisura, tuyas, y luego las que se consiguen hoy (con Varzia, si ahora la vende). */
function relicWay(miss) {
  const P = makePlan({ catalog: cat, missing: new Map(miss.map(x => [x.u, x.q - (store.data.stock?.[x.u] || 0)])), owned: store.data.relics || {}, split: n => store.relicSplit(n), world });
  const live = P.live('any'), open = r => !!live.by[r.rel.e]?.length;
  const rows = P.rank({ by: 'missing', useful: true, refine: 'best' }).rows.filter(r => r.value > 0 && (r.owned || !r.rel.v || r.varzia)).sort((a, b) => (b.owned > 0) - (a.owned > 0) || open(b) - open(a) || b.value - a.value);
  if (!rows.length) return '';
  // H: la probabilidad tal como la tienes hoy; lo que ganarías al refinarla va aparte, con su costo.
  const r = rows[0], H = r.now || r, c = P.chance(r.rel, 1, { refine: H.refine }), tip = P.refine(r.rel, { by: 'missing' }), src = !r.owned && !r.varzia && r.rel.loc?.[0];
  const got = x => (x.owned ? `<small>${`Tienes ${x.owned}`}</small>` : x.varzia ? '<small>Con Varzia</small>' : '');
  return `<div class="sh-way"><div class="sh-wmain">${ring(c.p, { html: `<b>${Math.round(c.p * 100)} %</b>`, label: 'Probabilidad de sacar algo que te falta' })}
      <div><b class="sh-wt"><span>Abre</span> <button class="link" data-relic="${esc(r.rel.n)}" data-fk="w:${esc(r.rel.n)}">${raw(r.rel.n)}</button> <span class="sh-ref">${H.label}</span></b>
      <p>${r.owned ? badge(`Tienes ${r.owned}`, { ico: 'check' }) : r.varzia ? badge('Con Varzia', { ico: 'trade' }) : badge('Se consigue', { ico: 'relics' })} <span>Puede salir:</span> ${c.parts.map(x => `<span data-no-tr>${esc(x.n)} (${pct(x.p * 100)})</span>`).join(', ')}</p></div></div>
    ${r.now ? `<p class="sh-up">${icon('up')}<span>${`${pct(r.value * 100)} si la subes a ${esc(r.label)} por ${r.cost} trazas.`}</span></p>` : ''}
    ${fissureLine(P, r.rel.e)}<p>${icon('relics')}<span>${tip.ready ? `<span>${`Ya tienes ${tip.ready} en ${esc(REFINE_LABEL[tip.best])}: ábrelas primero.`}</span> <span>${`Para las que tienes en ${esc(REFINE_LABEL[tip.from])}:`}</span> ` : ''}<span>${esc(tip.text)}</span></span></p>${r.varzia ? `<p>${icon('trade')}<span>${`Está en la bóveda, pero Varzia la vende por Aya hasta el ${new Date(r.varzia).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}.`}</span></p>` : ''}${src ? `<p>${icon('goals')}<span><span>La reliquia sale en</span> <span data-no-tr>${esc(place(src.l))} (${pct(src.c)})</span></span></p>` : ''}
    ${rows.length > 1 ? `<div class="sh-alt"><span>También sirven:</span>${rows.slice(1, 4).map(x => `<button class="sh-mini" data-relic="${esc(x.rel.n)}" data-fk="w:${esc(x.rel.n)}">${eraIcon(x.rel.e)}<b data-no-tr>${esc(x.rel.n)}</b><small>${(x.now || x).G.text}</small>${got(x)}</button>`).join('')}</div>` : ''}</div>`;
}
/** La misión que da más de lo que falta. */
function missionWay(miss) {
  const at = new Map();
  for (const x of miss) for (const d of x.p.d || []) if (!isRelic(d.l) && placeKind(d.l) === 'mission') { const l = at.get(d.l) || at.set(d.l, []).get(d.l); if (!l.some(y => y.p === x.p)) l.push({ p: x.p, c: d.c }); }
  const [l, ps] = [...at].sort((a, b) => b[1].length - a[1].length || Math.max(...b[1].map(x => x.c)) - Math.max(...a[1].map(x => x.c)))[0] || [];
  return l ? `<div class="sh-way"><b class="sh-wt" data-no-tr>${esc(place(l))}</b><p>${icon('world')}<span><span>Puede salir:</span> ${ps.map(x => `<span data-no-tr>${esc(x.p.n)} (${pct(x.c)})</span>`).join(', ')}</span></p></div>` : '';
}
function buyWay(i, miss) {
  const set = price.ref && lastQuote(price.ref), costs = miss.map(x => { const v = sellOf(x.p); return v == null ? null : v * x.q; }), ok = miss.length && costs.every(c => c != null), sum = ok ? costs.reduce((a, b) => a + b, 0) : null;
  if (sum == null && set?.sell == null) return '';
  const t = Math.min(...[set?.t, ...miss.map(x => lastQuote(refOf(x.p))?.t)].filter(Boolean)), whole = set?.sell != null && (sum == null || set.sell <= sum);
  return `<p class="sh-buy">${icon('plat')}<span><span>${whole ? `O cómpralo ya: ${num(set.sell)} pl.` : `O compra ya lo que falta: ${num(sum)} pl.`}</span> ${Number.isFinite(t) ? `<small>${`Precio visto ${ago(Date.now() - t)}`}</small>` : ''}</span></p>`;
}
function bestHtml(i, s) {
  if (['owned', 'building'].includes(s.st)) return '';
  const all = split(i, byId), miss = all.parts.filter(x => !s.parts?.[x.u]), loose = miss.filter(x => (store.data.stock?.[x.u] || 0) >= x.q), left = miss.filter(x => !loose.includes(x));
  const need = [...all.weapons, ...all.res].filter(x => !s.parts?.[x.u] && !(all.weapons.includes(x) ? store.status(x.u) === 'owned' : (store.data.res?.[x.u] || 0) >= x.q)).length, out = [];
  if (loose.length) out.push(`<div class="sh-way"><b class="sh-wt">Ya tienes piezas sueltas</b><p>${icon('check')}<span data-no-tr>${loose.map(x => esc(x.p.n)).join(', ')}</span></p><button class="btn small" data-useall data-fk="useall">Usarlas aquí</button></div>`);
  if (all.parts.length && !miss.length) out.push(`<div class="sh-way"><b class="sh-wt">Ya tienes todas sus piezas</b><p>${icon('foundry')}<span>${need ? `Falta marcar o anotar ${need} de sus recursos y armas. Si ya los tienes, empieza en la fundición.` : 'Empieza en la fundición.'}</span></p></div>`);
  if (left.length || !all.parts.length) { const how = wayOf(i.u) !== 'other' && howFor(i.u); out.push((left.length && (relicWay(left) || missionWay(left))) || (how ? `<div class="sh-way"><p>${icon('goals')}<span>${how}</span></p></div>` : '')); }
  const buy = left.length || !all.parts.length ? buyWay(i, left) : '', html = out.join('');
  return html || buy ? `<section class="af-panel gold sh-best"><h3>Lo mejor ahora</h3>${html}${buy}</section>` : '';
}

/* ---------- las secciones ---------- */
function sumPanel(i, s) {
  const how = howFor(i.u), r = rankOf(i), st = (ico, v, l) => `<div class="stat">${icon(ico)}<b>${v}</b><span>${l}</span></div>`;
  return `<div id="sh-best">${bestHtml(i, s)}</div>
    <div class="stats">${r != null ? st('progress', `${r} / ${maxRank(i)}`, 'Tu rango') : ''}${st('up', num(masteryPoints(i)), 'Puntos de maestría')}${st('foundry', i.bt ? hooks.fmtDuration(i.bt) : '—', 'Fundición')}${st('credits', i.bp ? num(i.bp) : '—', 'Créditos')}</div>
    ${piecesHtml(i, s)}
    <div class="sh-row sh-links">${split(i, byId).parts.length ? `<button class="btn small ghost" data-dgo="inventory" data-fk="go:inventory">${icon('inventory')}<span>Sus piezas en Inventario</span></button>` : ''}${masteryPoints(i) ? `<button class="btn small ghost" data-dgo="mastery" data-fk="go:mastery">${icon('mastery')}<span>Su avance en Maestría</span></button>` : ''}</div>
    ${how || i.d?.length ? `<h2>Dónde se consigue</h2>${how ? `<p class="d-how">${how}</p>` : ''}${placesHtml(i.d || [], 'item')}` : ''}
    <div class="sh-end">${i.desc ? `<div><h2>Descripción</h2><p class="d-desc" data-no-tr>${esc(i.desc)}</p></div>` : ''}
    <div class="d-note"><h2 id="sh-noteh">Tu nota</h2><textarea aria-labelledby="sh-noteh" id="d-note" rows="3" maxlength="500" data-fk="note" placeholder="Ej. Le falta Forma. Lo cambio por otro.">${esc(store.note(i.u))}</textarea></div></div>`;
}
const buildsOf = i => (store.data.builds || []).filter(b => b.u === i.u);
function buildsPanel(i) {
  const list = buildsOf(i), mods = D?.byU, create = `<button class="btn" data-newbuild data-fk="newbuild">${icon('plus')}<span>Crear una build</span></button>`;
  if (!list.length) return `${emptyState({ title: 'Todavía no tienes builds de este objeto', text: 'Crea una y prueba sus mods: verás la capacidad, la Forma y los números que da.' })}<div class="sh-row center">${create}</div>`;
  return `<ul class="sh-bds">${list.map(b => {
    const c = capacity(b, i), on = b.slots.filter(x => x.mod), pics = on.map(x => (mods ? findMod(mods, x.mod) : cat.mods?.find(m => m.u === x.mod))).filter(m => m?.img).slice(0, 8);
    return `<li><button class="af-panel sh-bd" data-build="${esc(b.id)}" data-fk="b:${esc(b.id)}"><b data-no-tr>${esc(b.name)}</b><span class="sh-mods" aria-hidden="true">${pics.map(m => img(m.img)).join('')}</span>
      <small><span>${`${on.length} de ${b.slots.length} ranuras`}</span> · <span>${c.left < 0 ? `te pasas por ${-c.left} de capacidad` : `quedan ${c.left} de capacidad`}</span> · <span data-no-tr>${formaCount(b, i)} Forma</span></small></button></li>`; }).join('')}</ul><div class="sh-row">${create}</div>`;
}
const VERDICT = { plat: 'Conviene venderla', ducats: 'Conviene cambiarla por ducados' };
function marketPanel(i) {
  if (price.state === 'none') return emptyState({ title: 'No se comercia', text: 'Los jugadores no pueden venderse este objeto en warframe.market.' });
  if (!coll) return skeleton(3);
  const own = split(i, byId).parts, rows = new Map(inventory({ items: cat.items, relics: [], data: store.data, coll, slug: slugSync, wfm: itemOf, quote: lastQuote }, { all: true }).filter(r => r.k === 'part').map(r => [r.u, r]));
  const parts = own.map(x => ({ ...x, r: rows.get(x.u) })).filter(x => x.r?.ref), rate = rateOf(store.data), set = price.ref && lastQuote(price.ref), v = parts.map(x => verdict(x.r, rate)), told = v.some(x => VERDICT[x?.v]);
  const cmp = setOrParts(set?.sell ?? null, parts.map(x => { const q = lastQuote(x.r.ref); return q?.sell == null ? null : q.sell * x.q; }));
  const cell = ref => { const q = lastQuote(ref); return `<td>${!q ? '<small>Sin consultar</small>' : q.sell != null ? `<b data-no-tr>${num(q.sell)} pl</b>` : '<small>Nadie lo vende</small>'}${q?.buy != null ? `<small>${`compran a ${num(q.buy)}`}</small>` : ''}</td>`; };
  const go = (ref, n, k) => `<td><button class="btn small ghost" data-dmarket="${esc(ref)}" data-fk="m:${k}" aria-label="${esc(`Ver vendedores de ${n}`)}">Ver</button></td>`;
  return `<section class="af-panel sh-p"><h3>Precios de warframe.market</h3><div class="sh-scroll" tabindex="0" role="region" aria-label="Precios de warframe.market" data-fk="mk"><table class="sh-t sh-mk"><thead><tr><th scope="col">Qué</th><th scope="col">Tienes</th><th scope="col">Te sobran</th><th scope="col">Precio</th><th scope="col">Ducados</th><th scope="col"><span class="sh-vh">Vendedores</span></th></tr></thead><tbody>
      ${price.ref ? `<tr class="mine"><th scope="row"><b data-no-tr>${esc(i.n)}</b>${parts.length ? '<small>El set completo</small>' : ''}</th><td>—</td><td>—</td>${cell(price.ref)}<td>—</td>${go(price.ref, i.n, 'set')}</tr>` : ''}
      ${parts.map(({ p, q, r }, k) => `<tr><th scope="row"><span data-no-tr>${esc(p.n)}${q > 1 ? ` ×${q}` : ''}</span>${VERDICT[v[k]?.v] ? `<small class="sh-tip">${icon(v[k].v === 'plat' ? 'plat' : 'ducat')}<span>${VERDICT[v[k].v]}</span></small>` : ''}</th><td data-no-tr>${r.q}</td><td data-no-tr>${r.free}</td>${cell(r.ref)}<td data-no-tr>${r.duc || '—'}</td>${go(r.ref, r.n, k)}</tr>`).join('')}</tbody></table></div>
      ${parts.length > 1 ? `<p class="sh-cmpset">${icon('market')}<span>${cmp.best === 'parts' ? `Sale más barato por piezas: ${num(cmp.sum)} pl. Ahorras ${num(cmp.diff)} pl.` : cmp.best === 'set' ? `Sale más barato el set: por piezas serían ${num(cmp.sum)} pl. Ahorras ${num(cmp.diff)} pl.` : cmp.best === 'same' ? 'Cuesta lo mismo el set que sus piezas.' : 'Falta algún precio para comparar el set con sus piezas.'}</span></p>` : ''}
      <ul class="sh-foot"><li>Es la venta más baja publicada en línea, no una venta segura.</li>${told ? `<li>${`Se sugieren ducados si dan ${num(rate)} o más por cada platino. Es una regla que puedes cambiar, no un dato del juego.`}</li>` : ''}</ul></section>`;
}
const TABS = [['sum', 'Resumen', 'goals', () => true], ['stats', 'Estadísticas', 'progress', () => true], ['abs', 'Habilidades', 'star', hasAbilities], ['builds', 'Builds', 'builds', i => BUILD_CATS.includes(i.c)], ['market', 'Market', 'market', () => true]];
const PANEL = { sum: sumPanel, stats: statsPanel, abs: abilitiesPanel, builds: buildsPanel, market: marketPanel };

/* ---------- la cabecera ---------- */
const watchText = ref => `${icon(isWatched(ref) ? 'star-on' : 'star')}<span>${isWatched(ref) ? 'Siguiendo precio' : 'Seguir precio'}</span>`;
function priceHtml() {
  const { state, ref } = price, q = ref && lastQuote(ref);
  if (state === 'none') return '<span class="wcard-s">No se comercia en warframe.market.</span>';
  const foot = ref ? `<span class="sh-pf"><button class="btn small ghost" data-dmarket="${esc(ref)}" data-fk="see">Ver vendedores</button><button class="btn small ghost" data-dwatch="${esc(ref)}" data-fk="watch" aria-pressed="${isWatched(ref)}">${watchText(ref)}</button>${ledgerBtn(ref)}<a href="${esc(marketUrl(ref))}" data-wfm="${esc(ref)}" data-fk="wfm" target="_blank" rel="noopener">Ver en warframe.market ↗</a></span>` : '';
  if (q?.sell != null) return `<span><span class="plat"></span><b data-no-tr>${num(q.sell)}</b> pl</span><span class="wcard-s">${`venta más baja en línea${q.buy != null ? ` · compran a ${num(q.buy)}` : ''}`}</span>${state === 'fail' ? `<span class="wcard-s">${`Sin conexión: es de ${ago(Date.now() - q.t)}`}</span>` : ''}${foot}`;
  return `<span class="wcard-s">${state === 'busy' ? 'Buscando precio en warframe.market…' : state === 'fail' ? 'No se pudo consultar warframe.market ahora.' : 'Nadie lo vende en línea ahora.'}</span>${foot}`;
}
function factsHtml(i) {
  const mine = myRank(), out = [];
  out.push(['account', i.mr ? `Pide maestría ${i.mr}` : 'No pide maestría', !i.mr || mine == null ? '' : mine >= i.mr ? 'ya puedes usarlo' : i.mr - mine === 1 ? 'te falta 1 rango' : `te faltan ${i.mr - mine} rangos`]);
  const rel = split(i, byId).parts.filter(x => relicsOf(x.u).length), now = rel.filter(x => relicsOf(x.u).some(y => !y.rel.v)).length;
  if (rel.length) out.push([now ? 'relics' : 'lock', now ? `${now} de ${rel.length} piezas salen de reliquias de hoy` : 'Todas sus reliquias están en la bóveda', '']);
  if (rankOf(i) >= maxRank(i)) out.push(['check', 'Dominado', '']);
  return `<ul class="sh-facts">${out.map(([ico, a, b]) => `<li>${icon(ico)}<span>${a}</span>${b ? `<em>${b}</em>` : ''}</li>`).join('')}</ul>`;
}
/** Los vecinos de esta ficha en la lista desde donde la abriste. */
const near = d => { const k = sheet.back.length ? -1 : sheet.list.indexOf(sheet.u); return k < 0 ? null : byId.get(sheet.list[k + d]) || null; };
function stepsHtml(i) {
  if (sheet.back.length || sheet.list.length < 2) return '';
  const one = (d, l, ico) => { const x = near(d); return `<button class="btn small ghost" data-step="${d}" data-fk="step:${d}"${x ? ` aria-label="${esc(`${l}: ${x.n}`)}" title="${esc(x.n)}"` : ' disabled'}>${d < 0 ? icon(ico) : ''}<span>${l}</span>${d > 0 ? icon(ico) : ''}</button>`; };
  return `<div class="sh-steps" role="group" aria-label="Recorrer la lista">${one(-1, 'Anterior', 'back')}<small data-no-tr>${num(sheet.list.indexOf(i.u) + 1)} / ${num(sheet.list.length)}</small>${one(1, 'Siguiente', 'go')}</div>`;
}
function sideHtml(i, s) {
  const st = s.st || 'none', building = st === 'building' && s.end, fav = store.isFav(i.u), prev = byId.get(sheet.back.at(-1)), L = hooks.labels;
  return `<div class="d-cover" data-c="${esc(i.c)}"${i.prime ? ' data-prime' : ''}>
      ${stepsHtml(i)}
      ${prev ? `<button class="btn small ghost sh-back" data-back data-fk="back">${icon('back')}<span>Volver a</span> ${raw(prev.n)}</button>` : ''}
      <div class="d-hero">${img(i.img)}</div>
      <div class="d-cap"><h2 class="d-name" id="sh-name" tabindex="-1" data-fk="name">${esc(i.n)}</h2>
        <div class="d-tags">${i.prime ? '<span class="tag prime">Prime</span>' : ''}<span class="tag vault">${catIcon(i.c)}${esc(cat.categories[i.c] || i.c)}</span>${i.t && i.t !== 'Warframe' ? `<span class="tag vault">${esc(i.t)}</span>` : ''}${i.vault ? `<span class="tag vault">${icon('lock')}En la bóveda</span>` : ''}</div>
        ${factsHtml(i)}</div></div>
    <div class="sh-do"><div class="status" role="group" aria-label="Estado">${['owned', 'building', 'want'].map(k => `<button class="st-btn ${st === k ? 'on' : ''}" data-st="${k}" data-fk="st:${k}" aria-pressed="${st === k}">${icon(hooks.icons[k])}<span>${L[k]}</span></button>`).join('')}</div>
      ${building ? `<div class="d-fnd">${ring(0, { clock: hooks.advance(i, s).clock, label: 'Avance en la fundición', html: '<b data-pc></b>' })}
        <div><b class="timer ${s.end <= Date.now() ? 'done' : ''}" data-end="${s.end}">${hooks.fmtDuration((s.end - Date.now()) / 1000)}</b><span>${`Termina ${new Date(s.end).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`}</span></div>
        <div class="field-row"><button class="btn" data-act="claim" data-fk="claim">Ya lo reclamé</button><button class="btn ghost" data-act="cancel" data-fk="cancel">Cancelar</button></div></div>`
      : st !== 'owned' && i.bt ? `<button class="btn alt wide d-start" data-act="start" data-fk="start">${icon('foundry')}<span>Empezar en fundición</span></button>` : ''}
      <button class="btn small ghost d-fav" data-fav data-fk="fav" aria-pressed="${fav}">${icon(fav ? 'star-on' : 'star')}<span>Favorito</span></button>
      <div class="price" id="price">${priceHtml()}</div></div>`;
}

/* ---------- dibujar ---------- */
const body = () => $('#drawer-body'), scrollers = () => [body(), $('#drawer .sh-side'), $('#drawer .sh-main')];
function paint(fresh) {
  const i = byId.get(sheet.u); if (!i) return closeSheet();
  const s = store.get(i.u), tabs = TABS.filter(t => t[3](i)), el = body(), act = document.activeElement;
  if (!tabs.some(t => t[0] === sheet.tab)) sheet.tab = 'sum';
  // Volver a dibujar no mueve nada: se guardan el foco, los desplegables abiertos y hasta dónde ibas.
  const fk = !fresh && el.contains(act) ? act.dataset.fk : null, open = fresh ? [] : [...el.querySelectorAll('details[open][data-d]')].map(d => d.dataset.d), tops = fresh ? [] : scrollers().map(x => x?.scrollTop || 0), n = buildsOf(i).length;
  el.innerHTML = `<div class="sh-side">${sideHtml(i, s)}</div><div class="sh-main"><div class="sh-tabs" role="tablist" aria-label="Secciones de la ficha">${tabs.map(([k, l, ico]) => `<button role="tab" id="sh-t-${k}" data-shtab="${k}" data-fk="t:${k}" aria-controls="sh-panel" aria-selected="${sheet.tab === k}" tabindex="${sheet.tab === k ? 0 : -1}">${icon(ico)}<span>${l}</span>${k === 'builds' && n ? `<small data-no-tr>${n}</small>` : ''}</button>`).join('')}</div>
    <div id="sh-panel" class="sh-panel" role="tabpanel" aria-labelledby="sh-t-${sheet.tab}">${PANEL[sheet.tab](i, s)}</div></div>`;
  for (const d of el.querySelectorAll('details[data-d]')) d.open = open.includes(d.dataset.d);
  scrollers().forEach((x, k) => { if (x) x.scrollTop = tops[k] || 0; });
  runClocks(el);
  if (fk) (el.querySelector(`[data-fk="${CSS.escape(fk)}"]:not(:disabled)`) || el.querySelector('[role="tab"][aria-selected="true"]')).focus({ preventScroll: true });
  if (['stats', 'abs', 'builds'].includes(sheet.tab)) needGame();
  if (sheet.tab === 'market') needColl();
}
function showTab(k) {
  sheet.tab = k; gameBad = false; paint();
  const main = $('#drawer .sh-main'), top = $('#drawer .sh-side').offsetHeight; main.scrollTop = 0;
  if (body().scrollTop > top) body().scrollTop = top;   // en ventana chica: el principio de la sección, bajo las pestañas
}

/** Solo lo que depende de los precios, para no volver a dibujar todo cada vez que llega uno. */
function paintPrices() {
  const i = byId.get(sheet.u), el = body(), box = el.querySelector('#price'), act = document.activeElement, fk = act && el.contains(act) ? act.dataset.fk : null;
  const put = (x, html) => { if (x && x.innerHTML !== html) x.innerHTML = html; };
  put(box, priceHtml());
  if (sheet.tab === 'sum') {
    for (const x of el.querySelectorAll('.part-price[data-pk]')) { const pl = sellOf(i.parts[x.dataset.pk]); x.textContent = pl != null ? `${num(pl)} pl` : ''; }
    put(el.querySelector('#sh-best'), bestHtml(i, store.get(i.u))); runClocks(el);
  }
  if (sheet.tab === 'market') put(el.querySelector('#sh-panel'), marketPanel(i));
  if (fk && !el.contains(document.activeElement)) el.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
}
let turn = 0;
/** El precio del objeto (o de su set) y el de cada pieza que se comercie. Si cierras la ficha, lo que falte ya no se pide. */
async function loadPrices(i) {
  const me = ++turn, alive = () => me === turn && sheet.u === i.u;
  try {
    const ref = await slugFor(i.u, enName(i)); if (!alive()) return;
    price = { state: ref ? 'busy' : 'none', ref }; paintPrices();
    if (ref) { await priceOf(ref, false, alive); if (!alive()) return; price = { state: 'ok', ref }; paintPrices(); }
    for (const r of new Set(i.parts.map(refOf).filter(Boolean))) { await priceOf(r, false, alive); if (!alive()) return; paintPrices(); }
  } catch { if (alive()) { price = { state: price.state === 'ok' ? 'ok' : 'fail', ref: price.ref }; paintPrices(); } }
}

export function openSheet(u, { push = false } = {}) {
  const i = byId.get(u); if (!i) return;
  if (sheet.u === u) return paint();
  if (!sheet.u) { origin = { el: document.activeElement, u }; sheet.list = listOf(document.activeElement, u); }
  sheet.back = push && sheet.u ? [...sheet.back, sheet.u].slice(-12) : [];
  show(i);
}
/** Los objetos de la lista donde estaba lo que tocaste, en su orden: el grupo más chico que lo contiene junto con otros. */
function listOf(el, u) {
  if (!el || el === document.body) el = document.querySelector(`.view.active :is([data-u="${CSS.escape(u)}"], [data-open="${CSS.escape(u)}"])`);
  for (; el && !el.matches('.view'); el = el.parentElement) {
    const l = [...new Set([...el.querySelectorAll('[data-u], [data-open]')].map(x => x.dataset.u || x.dataset.open))].filter(x => byId.has(x));
    if (l.length > 1 && l.includes(u)) return l;
  }
  return [];
}
/** Pasa a la ficha vecina y se queda en la misma sección. */
function step(d) {
  const i = near(d); if (!i) return;
  const on = document.activeElement?.dataset?.step, tab = sheet.tab;
  origin = { el: null, u: i.u }; show(i, tab);
  if (on) ($(`#drawer [data-step="${on}"]:not(:disabled)`) || $('#sh-name')).focus({ preventScroll: true });   // para seguir pasando con Enter
}
function show(i, tab = 'sum') {
  const el = $('#drawer');
  sheet.u = i.u; sheet.tab = tab; price = { state: 'busy', ref: null };
  el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); $('#sheet-dim').hidden = false;
  for (const x of document.querySelectorAll('.side, .main')) x.inert = true;
  paint(true);
  $('#sh-name').focus({ preventScroll: true });
  loadPrices(i);
}
export function closeSheet(stay) {
  if (!sheet.u) return;
  const el = $('#drawer'), act = document.activeElement, inside = el.contains(act) || act === document.body || !act;
  // Lo que estabas escribiendo se guarda: con Esc el campo se va sin avisar que cambió.
  const typed = act?.dataset?.res && el.contains(act) && act.value !== '' && Number(act.value) !== (store.data.res?.[act.dataset.res] || 0);
  if (typed) store.setQty('res', act.dataset.res, act.value);
  sheet.u = null; sheet.back = []; sheet.list = []; turn++;
  el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); $('#sheet-dim').hidden = true;
  for (const x of document.querySelectorAll('.side, .main')) x.inert = false;
  const o = origin; origin = null;
  if (el.contains(act)) act.blur();
  if (typed) hooks.refresh();
  if (stay || !inside || !o) return;
  const id = CSS.escape(o.u), back = o.el?.isConnected && o.el !== document.body && !o.el.closest('dialog') && o.el.checkVisibility?.() !== false ? o.el : document.querySelector(`.view.active :is([data-u="${id}"], [data-open="${id}"])`);
  back?.focus({ preventScroll: true });
  if (!o.el) back?.scrollIntoView?.({ block: 'nearest' });   // pasaste a otra ficha: su tarjeta puede no estar a la vista
}

/* ---------- eventos ---------- */
function onClick(e) {
  const u = sheet.u, i = byId.get(u); if (!i) return;
  const b = e.target.closest('button, a'); if (!b) return;
  const d = b.dataset, { toast, refresh } = hooks;
  if (d.shtab) return showTab(d.shtab);
  if (d.step) return step(+d.step);
  if ('back' in d) { const prev = byId.get(sheet.back.pop()); return prev && show(prev); }
  if (d.open) return openSheet(d.open, { push: true });
  if (d.relic) { closeSheet(true); return hooks.relic(d.relic); }
  if (d.build) { closeSheet(true); return hooks.build(d.build); }
  if ('newbuild' in d) { const id = newBuild(i).id; closeSheet(true); return hooks.build(id); }
  if (d.dmarket) { closeSheet(true); return hooks.market(d.dmarket); }
  if (d.dgo) { const n = i.n; closeSheet(true); return hooks.section(d.dgo, n); }
  if (d.dwatch) { toggleWatch({ slug: d.dwatch, n: i.n, img: i.img }); paintPrices(); return toast(isWatched(d.dwatch) ? 'Precio en seguimiento (sección Market)' : 'Dejaste de seguir el precio'); }
  if (d.st && b.classList.contains('st-btn')) {
    const next = store.status(u) === d.st ? 'none' : d.st;
    store.patch(u, { st: next, ...(next !== 'building' ? { start: undefined, end: undefined } : {}) }); toast(`${i.n}: ${hooks.labels[next]}`); return refresh();
  }
  if ('fav' in d) { store.toggleFav(u); return refresh(); }
  if (d.act === 'start') { const now = Date.now(); store.patch(u, { st: 'building', start: now, end: now + i.bt * 1000 }); toast(`${i.n} en la fundición: ${hooks.fmtDuration(i.bt)}`); return refresh(); }
  if (d.act === 'claim') { store.patch(u, { st: 'owned', start: undefined, end: undefined }); toast(`${i.n} agregado a tu colección`); return refresh(); }
  if (d.act === 'cancel') { store.patch(u, { st: 'want', start: undefined, end: undefined }); return refresh(); }
  if (d.stock) { store.addQty('stock', d.p, +d.stock); return refresh(); }
  if (d.use || 'useall' in d) {
    const n = store.useStock(u, d.use ? [{ u: d.use, q: +d.q }] : split(i, byId).parts.map(x => ({ u: x.u, q: x.q })));
    toast(n === 1 ? 'Marcada 1 pieza que tenías suelta' : `Marcadas ${n} piezas que tenías sueltas`); refresh();
  }
}
const canFocus = 'button:not(:disabled), a[href], input:not(:disabled), textarea, select, summary, [tabindex="0"]';
function onKey(e) {
  if (!sheet.u || document.querySelector('dialog[open]') || document.documentElement.classList.contains('mini')) return;
  const el = $('#drawer'), tab = e.target.closest?.('#drawer [role="tab"]');
  if (e.altKey && !e.ctrlKey && !e.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();   // si no, la ventana regresaría de página
    if (!e.target.matches?.('input:not([type="checkbox"]), textarea')) step(e.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
    const all = [...el.querySelectorAll('[role="tab"]')], k = all.indexOf(tab), to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (k + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    e.preventDefault(); showTab(all[to].dataset.shtab); $(`#sh-t-${sheet.tab}`).focus({ preventScroll: true }); return;
  }
  if (e.key !== 'Tab') return;
  // El foco da la vuelta dentro de la ficha; «Deshacer», del aviso de abajo, también entra.
  const list = [...el.querySelectorAll(canFocus), ...document.querySelectorAll('.toast.show button')].filter(x => x.tabIndex >= 0 && x.checkVisibility?.() !== false), a = document.activeElement, first = list[0], last = list.at(-1);
  if (!list.includes(a) && a?.id !== 'sh-name' || (e.shiftKey && (a === first || a?.id === 'sh-name'))) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
}
/** hooks: toast, refresh, fmtDuration, advance, labels, icons (de cada estado), noted (cambió la nota), relic(nombre), build(id), market(ref), section('inventory' o 'mastery', nombre) */
export function bindSheet(h) {
  hooks = h;
  const el = $('#drawer');
  $('#drawer-close').addEventListener('click', () => closeSheet());
  $('#sheet-dim').addEventListener('click', () => closeSheet());
  el.addEventListener('click', onClick);
  el.addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.part && sheet.u) { store.togglePart(sheet.u, d.part); hooks.refresh(); }
    // Aquí no se vuelve a dibujar la ficha: el cambio llega al soltar el campo, y el botón que ibas a tocar desaparecería.
    if (d.res && sheet.u) {
      const i = byId.get(sheet.u), n = store.setQty('res', d.res, e.target.value), best = $('#sh-best'), html = bestHtml(i, store.get(i.u));
      for (const x of el.querySelectorAll('input[data-res]')) if (x.dataset.res === d.res) x.value = n;
      for (const x of el.querySelectorAll('[data-enough]')) x.innerHTML = enough(i.parts[x.dataset.enough], i);
      if (best && best.innerHTML !== html) { best.innerHTML = html; runClocks(best); }
    }
    if (e.target.id === 'd-note') hooks.noted();
  });
  el.addEventListener('input', e => { if (e.target.id === 'd-note' && sheet.u) store.setNote(sheet.u, e.target.value); });
  document.addEventListener('keydown', onKey);
}
/** Al refrescar la app: se vuelve a dibujar, salvo que estés escribiendo en ella. */
export function refreshSheet() { const a = document.activeElement; if (sheet.u && !(a?.id === 'd-note' || (a?.dataset?.res && $('#drawer').contains(a)))) paint(); }
