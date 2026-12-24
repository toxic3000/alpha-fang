// Reliquias del Vacío: recompensas, bóveda, las que tienes y cuál abrir para tus metas.
import { store } from './store.js';
import { hay, dropsText } from './catalog.js';
import { icon, rarity, rarityKey } from './icons.js';
import { eraIcon, ring } from './art.js';
import { renderPlan } from './relic-plan.js';
import { place } from './world.js';
import { keepFocus } from './focus.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const REFINE_LABEL = ['Intacta', 'Excepcional', 'Impecable', 'Radiante'];
const RARITY = { C: 'Común', U: 'Poco común', R: 'Rara' };
const ERAS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];
const TOP = 26;   // tope de las barras: lo más probable es 25,33 % (una común en reliquia intacta). Misma escala en todas.

export const rui = { tab: 'mine', q: '', era: 'all', avail: false, mine: false, useful: false, refine: 0 };

let ctx = null; // { catalog, partOwner: Map(partU -> item), relicByName, rar: Map(recompensa -> C, U, R) }

/** Prepara índices cuando cambia el catálogo. */
export function indexRelics(catalog) {
  const partOwner = new Map();
  for (const i of catalog.items) for (const p of i.parts) partOwner.set(p.u, i);
  const relicByName = new Map((catalog.relics || []).map(r => [r.n, r]));
  // La rareza de una recompensa cambia de una reliquia a otra en algunas piezas: ahí no se dice ninguna.
  const rar = new Map(); ctx = { catalog, partOwner, relicByName, rar };
  for (const r of catalog.relics || []) for (const w of r.r) for (const k of new Set([rewardTarget(w.u)?.part || w.u, w.n])) rar.set(k, rar.has(k) && rar.get(k) !== w.ra ? '' : w.ra);
  return ctx;
}

/** Pieza del catálogo a la que corresponde una recompensa (Blueprint ↔ Component). */
export function rewardTarget(u) {
  const alt = u.replace(/Blueprint$/, 'Component');
  if (ctx.partOwner.has(u)) return { item: ctx.partOwner.get(u), part: u };
  if (ctx.partOwner.has(alt)) return { item: ctx.partOwner.get(alt), part: alt };
  return null;
}

/** Piezas que te faltan para tus metas, con cuántas: Map(ruta → cantidad). Las que ya apartaste o tienes sueltas no cuentan. */
export function neededParts() {
  const need = new Map(), loose = { ...store.data.stock };
  for (const i of ctx.catalog.items) {
    const s = store.get(i.u);
    if (s.st !== 'want') continue;   // en la fundición ya gastó sus piezas
    for (const p of i.parts) {
      if (s.parts?.[p.u]) continue;
      const q = p.q || 1, have = Math.min(q, loose[p.u] || 0);
      if (have) loose[p.u] -= have;   // la que ya tienes suelta en el Inventario no hay que buscarla
      if (have < q) need.set(p.u, (need.get(p.u) || 0) + q - have);
    }
  }
  return need;
}

function rewardState(w, need) {
  const t = rewardTarget(w.u);
  if (!t) return '';
  if (need.has(t.part)) return 'need';
  const s = store.get(t.item.u);
  if (s.st === 'owned' || s.parts?.[t.part]) return 'have';
  return '';
}

/** Probabilidad de sacar al menos una pieza que necesitas al abrir esa reliquia. */
export function usefulChance(rel, need, refine) {
  let c = 0;
  for (const w of rel.r) { const t = rewardTarget(w.u); if (t && need.has(t.part)) c += w.c[refine]; }
  return c;
}

/** 'C', 'U' o 'R' de una pieza o de un nombre; '' si no se sabe o depende de la reliquia. */
export const rewardRarity = k => ctx?.rar.get(k) || '';

export function relicByName(name) { return ctx?.relicByName.get(name); }

/** Suma de cada rareza en una reliquia: {C, U, R} en %. Sale de los datos, no de una tabla aparte. */
export function rarityOdds(rel, refine) {
  const o = { C: 0, U: 0, R: 0 };
  for (const w of rel?.r || []) if (w.ra in o) o[w.ra] += w.c[refine] || 0;
  return o;
}
function oddsHtml(refine) {
  const rel = (ctx.catalog.relics || []).find(r => r.r.length === 6), o = rarityOdds(rel, refine);
  if (!rel) return '';
  return `<section class="af-panel odds" aria-label="Probabilidad por rareza">
    <div class="odds-h"><b>Probabilidad por rareza</b><span>${REFINE_LABEL[refine]}</span></div>
    <div class="odds-bar" aria-hidden="true">${['C', 'U', 'R'].map(k => `<i data-rar="${rarityKey(k)}" style="flex-grow:${+o[k].toFixed(2)}"></i>`).join('')}</div>
    <div class="odds-k">${['C', 'U', 'R'].map(k => `<span>${rarity(k)} <b>${Math.round(o[k])} %</b> <small>${rel.r.filter(w => w.ra === k).length > 1 ? `entre ${rel.r.filter(w => w.ra === k).length} piezas` : 'en 1 pieza'}</small></span>`).join('')}</div>
  </section>`;
}

function relicCard(rel, need) {
  const n = store.relicCount(rel.n);
  const chance = usefulChance(rel, need, rui.refine);
  return `<article class="relic ${chance ? 'useful' : ''}" data-relic="${esc(rel.n)}" data-tier="${esc(rel.e)}">
    <header>
      <span class="r-pic"><img src="${IMG}${encodeURIComponent(rel.img || '')}" alt="" loading="lazy">${eraIcon(rel.e)}</span>
      <div><div class="relic-name">${esc(rel.n)}</div>
        <div class="relic-sub">${rel.v ? `<span class="tag vault">${icon('lock')}En la bóveda</span>` : '<span class="tag avail">Se consigue</span>'}
        ${chance ? `<span class="tag meta">${Math.round(chance)} % para tus metas</span>` : ''}</div></div>
      <div class="counter" title="Cuántas tienes">
        <button data-rc="-1" aria-label="Quitar una">−</button><span>${n}</span><button data-rc="1" aria-label="Agregar una">+</button>
      </div>
    </header>
    <ul class="rewards">${rel.r.map(w => {
      const st = rewardState(w, need); const t = rewardTarget(w.u);
      return `<li class="rw ${st}" data-rar="${rarityKey(w.ra)}" style="--v:${+Math.min(1, w.c[rui.refine] / TOP).toFixed(3)}" ${t ? `data-open="${esc(t.item.u)}"` : ''} title="${RARITY[w.ra]}">
        <i></i><span>${esc(w.n)}</span>${st === 'need' ? '<b>meta</b>' : st === 'have' ? `<b class="ok" title="Ya la tienes">${icon('check')}</b>` : ''}<em>${w.c[rui.refine]} %</em></li>`;
    }).join('')}</ul>
    ${!rel.v && rel.loc?.length ? `<div class="relic-loc">${icon('world')}Se consigue en: ${rel.loc.slice(0, 2).map(l => esc(place(l.l))).join(' · ')}</div>` : ''}
  </article>`;
}

/* ---------- pestañas: Mis reliquias y Planeador ---------- */
const TABS = [['mine', 'relics', 'Mis reliquias'], ['plan', 'progress', 'Planeador']];
/** El cuerpo de la pestaña abierta. Las pestañas se dibujan una vez; al cambiar, el cuerpo empieza vacío. */
function body(el) {
  let b = el.querySelector('#rl-b');
  if (!b) {
    el.innerHTML = `<div class="chips al-tabs rl-tabs" role="tablist" aria-label="Reliquias">${TABS.map(([k, ico, n]) => `<button class="chip" type="button" role="tab" id="rl-t-${k}" aria-controls="rl-b" data-rltab="${k}">${icon(ico)}<span>${n}</span></button>`).join('')}</div><div id="rl-b" role="tabpanel"></div>`;
    b = el.querySelector('#rl-b');
    const tabs = el.querySelector('.rl-tabs'), show = k => { rui.tab = k; renderRelics(el); };
    tabs.addEventListener('click', e => { const t = e.target.closest('[data-rltab]'); if (t) show(t.dataset.rltab); });
    tabs.addEventListener('keydown', e => {
      const at = TABS.findIndex(([k]) => k === rui.tab), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key]; if (to === undefined) return;
      e.preventDefault(); show(TABS[(to + TABS.length) % TABS.length][0]); tabs.querySelector('[aria-selected="true"]').focus();
    });
  }
  for (const t of el.querySelectorAll('[data-rltab]')) { const on = t.dataset.rltab === rui.tab; t.classList.toggle('active', on); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; }
  b.setAttribute('aria-labelledby', 'rl-t-' + rui.tab);
  if (b.dataset.of !== rui.tab) { b.dataset.of = rui.tab; b.replaceChildren(); }
  return b;
}

export function renderRelics(el) {
  if (!ctx) return;
  const b = body(el);
  if (rui.tab === 'plan') return renderPlan(b, { catalog: () => ctx.catalog, needed: neededParts, state: w => rewardState(w, neededParts()), target: rewardTarget, q: () => rui.q, mine: draw => { rui.tab = 'mine'; if (draw) renderRelics(el); } });
  const need = neededParts();
  const q = rui.q.trim().toLowerCase();
  let list = ctx.catalog.relics || [];
  list = list.filter(r =>
    (rui.era === 'all' || r.e === rui.era) &&
    (!rui.avail || !r.v) &&
    (!rui.mine || store.relicCount(r.n) > 0) &&
    (!rui.useful || usefulChance(r, need, rui.refine) > 0) &&
    (!q || r.n.toLowerCase().includes(q) || r.r.some(w => hay(w).includes(q))));

  // Qué abrir: primero las que tienes, luego las que se consiguen hoy; ordenadas por probabilidad útil.
  const pick = (ctx.catalog.relics || [])
    .map(r => ({ r, c: usefulChance(r, need, rui.refine), mine: store.relicCount(r.n) }))
    .filter(x => x.c > 0 && (x.mine > 0 || !x.r.v))
    .sort((a, b) => (b.mine > 0) - (a.mine > 0) || b.c - a.c)
    .slice(0, 6);
  const owned = Object.values(store.data.relics || {}).reduce((a, b) => a + b, 0);

  keepFocus(b, () => { b.innerHTML = `
    <section class="pick">
      <div class="pick-h"><h2>Qué abrir para tus metas</h2><span class="af-badge">${REFINE_LABEL[rui.refine]}</span></div>
      ${need.size === 0 ? '<p class="hint">Marca algo como «Me falta» en el Arsenal y aquí verás qué reliquias te sirven.</p>'
        : pick.length ? `<div class="pick-row">${pick.map(x => `
          <button class="pick-card" data-jump="${esc(x.r.n)}" data-tier="${esc(x.r.e)}">
            <span class="r-pic"><img src="${IMG}${encodeURIComponent(x.r.img || '')}" alt="" loading="lazy">${eraIcon(x.r.e)}</span>
            <span class="pk-t"><b>${esc(x.r.n)}</b><small>${x.mine ? `Tienes ${x.mine}` : 'Se consigue'}</small></span>
            ${ring(x.c / 100, { html: `<b>${Math.round(x.c)} %</b>`, label: 'Probabilidad para tus metas' })}</button>`).join('')}</div>`
        : '<p class="hint">Ninguna reliquia disponible o tuya da las piezas que te faltan. Puede que estén en la bóveda: búscalas en el market.</p>'}
    </section>
    ${oddsHtml(rui.refine)}
    <div class="toolbar">
      <div class="chips">${[['all', 'Todas'], ...ERAS.map(e => [e, e])].map(([k, l]) =>
        `<button class="chip ${rui.era === k ? 'active' : ''}" data-era="${k}">${eraIcon(k)}${l}</button>`).join('')}</div>
      <div class="filters">
        <select id="r-refine" aria-label="Refinamiento">${REFINE_LABEL.map((l, i) => `<option value="${i}" ${rui.refine === i ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="check"><input type="checkbox" id="r-avail" ${rui.avail ? 'checked' : ''}> Fuera de bóveda</label>
        <label class="check"><input type="checkbox" id="r-mine" ${rui.mine ? 'checked' : ''}> Las que tengo (${owned})</label>
        <button class="link" type="button" data-goto="inventory:relics">Anotar por refinamiento</button>
        <label class="check"><input type="checkbox" id="r-useful" ${rui.useful ? 'checked' : ''}> Útiles para mis metas</label>
      </div>
    </div>
    ${ctx.catalog.drops ? `<p class="hint small"><span>Qué reliquias salen hoy:</span> <span>${esc(dropsText(ctx.catalog))}</span></p>` : ''}
    <div class="relics">${list.slice(0, 240).map(r => relicCard(r, need)).join('')}</div>
    ${list.length > 240 ? `<p class="hint small">Mostrando 240 de ${list.length}. Usa el buscador o los filtros.</p>` : ''}
    ${list.length === 0 ? '<div class="empty">No hay reliquias con ese filtro.</div>' : ''}`; });
}
