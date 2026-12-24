// Qué sigue: qué te conviene conseguir o hacer después, según lo que marcaste.
import { store } from './store.js';
import { relicByName } from './relics.js';
import { missionName } from './world.js';
import { masteryPoints, rankFromXp, rankName, itemRank, maxRank } from './mastery.js';
import { account } from './account.js';
import { lang, locale } from './i18n.js';
import { analyze, recommend, canRecommend, pathToNext, almost, keepers, trips } from './next-core.js';
import { STORY, SIDE } from './next-data.js';
import { icon } from './icons.js';
import { bar, badge } from './look.js';
import { pic as picture, crest, headRing, tileIco } from './look-a.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => n.toLocaleString(locale());
const pic = (i, cls = '') => picture(i.img, 'arsenal', cls);
const raw = s => `<span data-no-tr>${esc(s)}</span>`;

const PLANET = { Mercury: 'Mercurio', Earth: 'Tierra', Mars: 'Marte', Phobos: 'Fobos', Jupiter: 'Júpiter', Saturn: 'Saturno', Uranus: 'Urano', Neptune: 'Neptuno', Pluto: 'Plutón', Void: 'Vacío', 'Kuva Fortress': 'Fortaleza Kuva' };
const VENDOR = {
  nightcap: 'Lo vende Nightcap, en Fortuna', saya: 'Lo vende Saya, en Cetus', glast: 'Lo vende Ergo Glast, en un repetidor', chipper: 'Lo vende Chipper, en el Campamento del Viajero',
  eleanor: 'Lo vende Eleanor, en Höllvania', hollvania: 'Se compra en Höllvania', otak: 'Lo vende Otak, en Deimos', ordis: 'Lo vende Ordis, en el repetidor Larunda', sanctum: 'Se compra en el Sanctum Anatomica, en Deimos',
  yonta: 'Lo vende Yonta, en el Zariman', acrithis: 'Lo vende Acrithis, en Duviri', cathedrale: 'Se compra en La Cathédrale', hunhow: 'Lo vende Hunhow', melica: 'Lo vende Melica', zorba: 'Lo vende Zorba',
  standing: 'Se compra con reputación de su facción',
};
const SPECIAL = { vault: 'En la bóveda: cómpralo a otro jugador', baro: "Lo trae Baro Ki'Teer de vez en cuando", lich: 'De un Lich de Kuva', sister: 'De una Hermana de Parvos', zaw: 'Se arma con Hok, en Cetus', other: 'No tengo el dato seguro: puede ser de un evento, una aventura o la tienda del juego' };

/** «Venus/Fossa (Assassination)» → «Fossa, Venus · Asesinato». En inglés se deja como viene. */
function place(l) {
  if (lang !== 'es') return l;
  const [, where, type, rot] = /^(.*?)(?: \(([^)]+)\))?(?:, Rotation (\w))?$/.exec(l), [planet, node] = where.split('/');
  const b = /^Level +(\d+) - (\d+) .*Bounty$/.exec(type || '');
  return (node ? `${missionName(node)}, ${PLANET[planet] || planet}` : where) + (b ? ` · contrato de nivel ${b[1]} a ${b[2]}` : type ? ` · ${type === 'Steel Path' ? 'Camino de Acero' : missionName(type)}` : '') + (rot ? ` (rotación ${rot})` : '');
}

let ctx = null, all = [], catalog = null;
export async function indexNext(c) {
  catalog = c;
  let where = ctx?.where;
  try { where ??= await (await fetch('data/where.json')).json(); } catch { where = {}; }
  if (catalog !== c) return;   // llegó otro catálogo mientras tanto
  ctx = { where, byId: new Map(c.items.map(i => [i.u, i])), relic: relicByName };
  all = c.items.map(i => analyze(i, ctx));
}

/** Cómo se consigue, en una frase con pedazos separados por puntos. */
function how(a) {
  if (a.way in SPECIAL) return `<span>${SPECIAL[a.way]}</span>`;
  const out = [];
  if (a.ways.has('market')) out.push(`<span>${`Plano en el mercado del juego: ${num(a.w[1])} créditos`}</span>`);
  if (a.ways.has('dojo')) out.push('<span>Plano en los laboratorios de tu clan</span>');
  if (a.ways.has('quest')) out.push("<span>Se consigue en su aventura; después lo vende Céfalon Simaris</span>");
  if (a.shops.length) out.push(`<span>Con reputación de</span> ${raw(a.shops.slice(0, 3).join(', '))}`);
  else if (a.ways.has('vendor')) out.push(`<span>${VENDOR[a.w[1]]}</span>`);
  out.push(...a.places.slice(0, 2).map(l => raw(place(l))));
  if (a.places.length > 2) out.push('<span>y más lugares en su ficha</span>');
  if (a.relics.length) out.push(`<span>Reliquias</span> ${raw(a.relics.slice(0, 4).join(', '))}`);
  if (a.uses.length) out.push(`<span>Necesita</span> ${raw(a.uses.map(u => ctx.byId.get(u).n).join(', '))}`);
  return out.join(' · ');
}

/** Para la ficha de un objeto: cómo se consigue. */
export function howFor(u) { const a = all.find(x => x.i.u === u); return a ? how(a) : ''; }

const PAGE = 12;
const nui = { n: PAGE, cat: 'all', way: 'all', tab: 'get' };

/** Tu rango: el que escribiste, el de tu perfil de Warframe, o null si no se sabe. */
const fromProfile = () => !Number.isInteger(store.setting('mr')) && account()?.mr != null;
const myRank = () => (Number.isInteger(store.setting('mr')) ? store.setting('mr') : account()?.mr ?? null);
const gearXp = () => catalog.items.reduce((s, i) => s + (store.status(i.u) === 'owned' ? masteryPoints(i) : 0), 0);
const opts = () => ({ status: u => store.status(u), rank: myRank(), hidden: store.next().hidden });

/** La mejor recomendación, para Inicio (o la mejor de una categoría): {u, n, img, html} o null. */
export function topNext(cat) {
  const a = ctx && recommend(all, opts()).find(x => !cat || x.i.c === cat);
  return a ? { u: a.i.u, n: a.i.n, img: a.i.img, html: how(a) } : null;
}

const row = (i, body, side = '', cls = '') => `<article class="nx-row${cls}" data-open="${esc(i.u)}">${pic(i)}<div><button class="nx-name" data-open="${esc(i.u)}">${esc(i.n)}</button>${body}</div>${side ? `<div class="nx-act">${side}</div>` : ''}</article>`;

/** De dónde sale, con su icono. */
const WAY_ICO = { market: 'credits', dojo: 'account', mission: 'world', quest: 'note', relic: 'relics', vendor: 'trade' };
function recRow(a, k) {
  const u = esc(a.i.u), first = k === 0;   // la primera va en grande
  return row(a.i, `${first ? '<em class="nx-best">Lo que más te conviene</em>' : ''}<small>${how(a)}</small><div class="nx-meta">${badge(WAYS[a.way], { ico: WAY_ICO[a.way] })}${badge(`${num(a.pts)} puntos de maestría`, { ico: 'up', tone: 'energy' })}${a.i.mr ? badge(`pide rango ${a.i.mr}`, { ico: 'lock' }) : ''}</div>`,
    `<button class="btn small" data-want="${u}">Me falta</button><button class="btn small ghost" data-own="${u}">Lo tengo</button><button class="rt-x" data-nohide="${u}" title="No me interesa o ya lo subí" aria-label="No me interesa o ya lo subí">${icon('close')}</button>`, first ? ' nx-top' : '');
}

function rankHtml() {
  const r = myRank();
  return `<div class="nx-rank"><label><span>Mi rango de maestría</span> <select id="nx-rank"><option value="">${account()?.mr != null ? 'Según mi perfil' : 'Sin decir'}</option>${Array.from({ length: 36 }, (_, k) => `<option value="${k}" ${r === k && !fromProfile() ? 'selected' : ''}>${rankName(k)}</option>`).join('')}</select></label>
    <span>${r == null ? 'Dilo y verás solo lo que ya puedes usar.' : fromProfile() ? 'Según tu perfil de Warframe. Ves solo lo que ya puedes usar.' : 'Ves solo lo que ya puedes usar.'}</span></div>`;
}

function pathHtml(recs) {
  const said = myRank(), xp = said == null ? gearXp() : null, r = said ?? rankFromXp(xp), p = pathToNext(recs, r, xp);
  if (!p.take.length) return '';
  return `<section class="nx-path">${crest(r, 'sm')}<div class="nx-path-t"><h2>${`Para llegar a ${rankName(r + 1)}`}</h2>
    <p><span>${said == null ? `Por lo que marcaste, te faltan ${num(p.need)} puntos.` : `De ${rankName(r)} a ${rankName(r + 1)} son ${num(p.need)} puntos.`}</span> <span>${!p.enough ? 'Esto es lo que puedes conseguir ahora:' : p.take.length === 1 ? 'Llegas si subes esto a su rango máximo:' : `Llegas si subes estas ${p.take.length} cosas a su rango máximo:`}</span></p>
    <div class="nx-steps">${p.take.slice(0, 10).map(a => `<button class="nx-step" data-open="${esc(a.i.u)}">${pic(a.i)}<b data-no-tr>${esc(a.i.n)}</b> <small data-no-tr>+${num(a.pts)}</small></button>`).join('')}${p.take.length > 10 ? `<span class="nx-more">${`y ${p.take.length - 10} más`}</span>` : ''}</div></div>${crest(r + 1, 'sm goal')}</section>`;
}

const WAYS = { all: 'De cualquier forma', market: 'Mercado del juego', dojo: 'Clan', mission: 'Misiones', quest: 'Aventuras', relic: 'Reliquias', vendor: 'Vendedores' };
function filterHtml() {
  const cats = [['all', 'Todo'], ...Object.entries(catalog.categories)];
  return `<div class="toolbar"><div class="chips">${cats.map(([k, l]) => `<button class="chip ${nui.cat === k ? 'active' : ''}" data-ncat="${k}">${esc(l)}</button>`).join('')}</div>
    <div class="filters"><select id="nx-way" aria-label="Cómo se consigue">${Object.entries(WAYS).map(([k, l]) => `<option value="${k}" ${nui.way === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>`;
}

const isVault = d => (relicByName(d.l.replace(/ Relic$/, ''))?.v ? 1 : 0);
const bestPlace = p => [...p.d].sort((a, b) => isVault(a) - isVault(b) || b.c - a.c)[0]?.l.replace(/ Relic$/, '');
function almostHtml() {
  const l = almost(catalog.items, u => store.get(u)).filter(x => !store.next().hidden.includes(x.i.u));
  if (!l.length) return '';
  return `<section><h2>Ya casi lo tienes</h2><div class="nx-list">${l.slice(0, 6).map(x => row(x.i, `<small>${x.miss.length
    ? `<span>Te falta</span> ${x.miss.slice(0, 3).map(p => { const b = bestPlace(p); return raw(p.fn + (b ? ` (${place(b)})` : '')); }).join(' · ')}`
    : '<span>Ya tienes todas las piezas: constrúyelo en la fundición.</span>'}</small>${bar(x.got / x.total, 'Piezas')}`, `<b>${x.got} de ${x.total}</b>`)).join('')}</div></section>`;
}

function hiddenHtml() {
  const h = store.next().hidden.map(u => ctx.byId.get(u)).filter(Boolean);
  return h.length ? `<details class="nx-hidden"><summary>${`Las que quitaste · ${h.length}`}</summary><div class="chips">${h.map(i => `<button class="chip" data-unhide="${esc(i.u)}" title="Volver a verla">+ ${raw(i.n)}</button>`).join('')}</div></details>` : '';
}

function keepHtml() {
  const l = keepers(catalog.items, ctx.byId, u => store.status(u), store.next().hidden);
  if (!l.length) return '<div class="empty">Nada de lo que tienes marcado sirve para construir algo que te falte.</div>';
  return `<p class="hint">Estas armas tuyas se usan para construir otras que no tienes. Súbelas a su rango máximo antes de usarlas: al construir se gastan.</p>
    <div class="nx-list">${l.map(k => row(k.i, `<small><span>Sirve para</span> ${k.into.map(x => `<button class="link" data-open="${esc(x.i.u)}">${raw(x.i.n + (x.q > 1 ? ` (×${x.q})` : ''))}</button>`).join(' · ')}</small>`)).join('')}</div>`;
}

function tripsHtml() {
  const l = trips(catalog.items, u => store.get(u), { rank: myRank(), hidden: store.next().hidden }).slice(0, 10);
  if (!l.length) return '<div class="empty">No hay una misión que dé dos piezas o más de lo que te falta.</div>';
  return `<p class="hint">Misiones donde caen varias piezas de lo que te falta. Primero las que ayudan a tus metas.</p>
    <div class="nx-list">${l.map(x => `<article class="nx-row nx-trip">${tileIco('world')}<div><b data-no-tr>${esc(place(x.l))}</b>
      <ul>${x.parts.slice(0, 6).map(p => `<li>${pic(p.i)}<button class="link" data-open="${esc(p.i.u)}">${raw(p.p.fn)}</button> <em>${num(p.c)} %</em>${p.goal ? ' <span class="tag meta">meta</span>' : ''}</li>`).join('')}</ul>
      ${x.parts.length > 6 ? `<small>${`y ${x.parts.length - 6} más`}</small>` : ''}</div><div class="nx-act"><b>${`${x.parts.length} piezas`}</b></div></article>`).join('')}</div>`;
}

/** El warframe al que da acceso una aventura, si está en el catálogo. */
const frameOf = gives => { const n = gives?.split(', ')[0]; return n && catalog.items.find(i => i.c === 'warframes' && (i.en || i.n) === n); };
const questRow = ([es, en, gives], k, done, here) => `<div class="rt-row ${done ? 'done' : ''} ${here ? 'here' : ''}"><label><input type="checkbox" data-quest="${esc(en)}" ${done ? 'checked' : ''}>
  ${frameOf(gives) ? pic(frameOf(gives)) : tileIco(done ? 'check' : 'note')}<span><b data-no-tr>${k ? k + '. ' : ''}${esc(lang === 'es' ? es : en)}</b>${gives ? `<small><span>Da acceso a</span> ${raw(gives)}</small>` : ''}</span></label>
  ${here ? '<span class="tag meta">Sigue esta</span>' : k && !done ? `<button class="link nx-here" data-here="${k}">Voy aquí</button>` : ''}</div>`;
function storyHtml() {
  const done = new Set(store.next().quests), at = STORY.findIndex(q => !done.has(q[1])), n = STORY.filter(q => done.has(q[1])).length;
  return `${headRing({ n, of: STORY.length, title: 'Historia principal' })}
    <p class="hint">¿Ya llevas camino? Toca «Voy aquí» en la aventura que te toca y las anteriores quedan hechas.</p>
    <div class="rt-list nx-story">${STORY.map((q, k) => questRow(q, k + 1, done.has(q[1]), k === at)).join('')}</div>
    ${headRing({ n: SIDE.filter(q => done.has(q[1])).length, of: SIDE.length, title: 'Aventuras aparte que dan un warframe' })}<div class="rt-list">${SIDE.map(q => questRow(q, 0, done.has(q[1]))).join('')}</div>`;
}

/** Lo que ya tienes y todavía da maestría, según tu perfil. */
function levelHtml() {
  const a = account();
  if (!a?.at) return '<div class="empty">Conecta tu cuenta en Mi cuenta y aquí verás lo que tienes sin subir a su rango máximo.</div>';
  const l = catalog.items.filter(i => store.status(i.u) === 'owned')
    .map(i => { const r = itemRank(i, a.xp?.[i.u]), m = maxRank(i); return { i, r, m, left: Math.round(masteryPoints(i) * (m - r) / m) }; })
    .filter(x => x.r < x.m).sort((x, y) => y.left - x.left || x.i.n.localeCompare(y.i.n));
  if (!l.length) return '<div class="empty">Todo lo que tienes ya está en su rango máximo.</div>';
  const sum = l.reduce((s, x) => s + x.left, 0);
  return `<p class="hint"><span>Lo que ya tienes y todavía da maestría. Primero lo que más te da.</span> <span>${`En total, ${num(sum)} puntos.`}</span></p>
    <div class="nx-list">${l.slice(0, nui.n).map(x => row(x.i, `<small><span>${x.r ? `Rango ${x.r} de ${x.m}` : 'Sin subir'}</span> · <span>${`${num(x.left)} puntos de maestría`}</span></small>${bar(x.r / x.m, 'Rango')}`)).join('')}</div>
    ${l.length > nui.n ? `<button class="btn ghost nx-next" data-more>${`Ver más · quedan ${num(l.length - nui.n)}`}</button>` : ''}
    <p class="hint small"><span>${`Según tu perfil del ${new Date(a.at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}.`}</span> <span>Lo que subas después se ve al actualizar en Mi cuenta.</span></p>`;
}

function getHtml() {
  const recs = recommend(all, opts());
  const list = recs.filter(a => (nui.cat === 'all' || a.i.c === nui.cat) && (nui.way === 'all' || a.way === nui.way));
  const rest = all.filter(a => !canRecommend(a) && store.status(a.i.u) === 'none').length;
  const few = catalog.items.filter(i => store.status(i.u) === 'owned').length < 5;
  return `${few ? '<div class="nx-first"><span class="nx-first-t"><b>Marca primero lo que ya tienes</b><small>Así no te recomiendo algo que ya está en tu arsenal.</small></span><button class="btn small" data-collect>Carga rápida</button></div>' : ''}
    ${rankHtml()}
    ${almostHtml()}
    ${pathHtml(recs)}
    <h2>Lo más fácil de conseguir</h2>
    ${filterHtml()}
    ${list.length ? `<div class="nx-list">${list.slice(0, nui.n).map(recRow).join('')}</div>` : '<div class="empty">No queda nada aquí que puedas conseguir por tu cuenta.</div>'}
    ${list.length > nui.n ? `<button class="btn ghost nx-next" data-more>${`Ver más · quedan ${num(list.length - nui.n)}`}</button>` : ''}
    ${hiddenHtml()}
    <p class="hint small">Primero lo que da más maestría con menos esfuerzo: planos de créditos, luego clan, misiones, aventuras, reliquias y reputación. No toma en cuenta cuántos recursos tienes.</p>
    ${rest ? `<p class="hint small">${`Quedan fuera ${num(rest)} que están en la bóveda o dependen de Baro, un lich, un evento o algo que no tengo seguro.`}</p>` : ''}`;
}

export function renderNext(el) {
  if (!ctx) { el.innerHTML = '<div class="empty">Cargando…</div>'; return; }
  const open = el.querySelector('.nx-hidden')?.open;
  const TABS = { get: ['Conseguir', getHtml, 'goals'], level: ['Súbelos', levelHtml, 'up'], trips: ['Un viaje, varias piezas', tripsHtml, 'world'], keep: ['No lo vendas', keepHtml, 'lock'], story: ['Historia', storyHtml, 'note'] };
  el.innerHTML = `<div class="chips nx-tabs" role="tablist">${Object.entries(TABS).map(([k, [l, , ico]]) => `<button class="chip ${nui.tab === k ? 'active' : ''}" role="tab" aria-selected="${nui.tab === k}" data-ntab="${k}">${icon(ico)} <span>${l}</span></button>`).join('')}</div>${TABS[nui.tab][1]()}`;
  if (open && el.querySelector('.nx-hidden')) el.querySelector('.nx-hidden').open = true;
}

/** h: {toast, refresh, open(u), collect()} */
export function bindNext(el, h) {
  el.addEventListener('change', e => {
    if (e.target.id === 'nx-rank') { store.setSetting('mr', e.target.value === '' ? null : Number(e.target.value)); nui.n = PAGE; h.refresh(); }
    if (e.target.id === 'nx-way') { nui.way = e.target.value; nui.n = PAGE; h.refresh(); }
    const q = e.target.dataset.quest;
    if (q) { const l = store.next().quests.filter(x => x !== q); store.setNext({ quests: e.target.checked ? [...l, q] : l }); h.refresh(); }
  });
  el.addEventListener('click', e => {
    const d = e.target.closest('button')?.dataset;
    if (d) {
      if (d.want) { store.patch(d.want, { st: 'want' }); h.toast('Agregado a Mis metas'); return h.refresh(); }
      if (d.own) { store.patch(d.own, { st: 'owned' }); h.toast('Agregado a tu colección'); return h.refresh(); }
      if ('more' in d) { nui.n += PAGE; return h.refresh(); }
      if ('collect' in d) return h.collect();
      if (d.ncat) { nui.cat = d.ncat; nui.n = PAGE; return h.refresh(); }
      if (d.nohide) { store.setNext({ hidden: [...new Set([...store.next().hidden, d.nohide])] }); h.toast('Quitada. Está abajo por si la quieres de vuelta.'); return h.refresh(); }
      if (d.unhide) { store.setNext({ hidden: store.next().hidden.filter(u => u !== d.unhide) }); return h.refresh(); }
      if (d.ntab) { nui.tab = d.ntab; return h.refresh(); }
      if (d.here) { const before = STORY.slice(0, d.here - 1).map(q => q[1]); store.setNext({ quests: [...new Set([...store.next().quests, ...before])] }); h.toast('Listo, sigues desde aquí'); return h.refresh(); }
    }
    const o = e.target.closest('[data-open]');
    if (o) h.open(o.dataset.open);
  });
}
