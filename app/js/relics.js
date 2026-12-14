// Reliquias del Vacío: recompensas, bóveda, las que tienes y cuál abrir para tus metas.
import { store } from './store.js';
import { hay } from './catalog.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const REFINE_LABEL = ['Intacta', 'Excepcional', 'Impecable', 'Radiante'];
const RARITY = { C: 'Común', U: 'Poco común', R: 'Rara' };
const ERAS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem'];

export const rui = { q: '', era: 'all', avail: false, mine: false, useful: false, refine: 0 };

let ctx = null; // { catalog, partOwner: Map(partU -> item), relicByName }

/** Prepara índices cuando cambia el catálogo. */
export function indexRelics(catalog) {
  const partOwner = new Map();
  for (const i of catalog.items) for (const p of i.parts) partOwner.set(p.u, i);
  const relicByName = new Map((catalog.relics || []).map(r => [r.n, r]));
  ctx = { catalog, partOwner, relicByName };
  return ctx;
}

/** Pieza del catálogo a la que corresponde una recompensa (Blueprint ↔ Component). */
export function rewardTarget(u) {
  const alt = u.replace(/Blueprint$/, 'Component');
  if (ctx.partOwner.has(u)) return { item: ctx.partOwner.get(u), part: u };
  if (ctx.partOwner.has(alt)) return { item: ctx.partOwner.get(alt), part: alt };
  return null;
}

/** Piezas que te faltan para tus metas (Me falta / Haciendo, sin marcar como conseguidas). */
export function neededParts() {
  const need = new Set();
  for (const i of ctx.catalog.items) {
    const s = store.get(i.u);
    if (s.st !== 'want') continue;   // en la fundición ya gastó sus piezas
    for (const p of i.parts) if (!s.parts?.[p.u]) need.add(p.u);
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

export function relicByName(name) { return ctx?.relicByName.get(name); }

function relicCard(rel, need) {
  const n = store.relicCount(rel.n);
  const chance = usefulChance(rel, need, rui.refine);
  return `<article class="relic ${chance ? 'useful' : ''}" data-relic="${esc(rel.n)}">
    <header>
      <img src="${IMG}${encodeURIComponent(rel.img || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <div><div class="relic-name">${esc(rel.n)}</div>
        <div class="relic-sub">${rel.v ? '<span class="tag vault">En la bóveda</span>' : '<span class="tag avail">Se consigue</span>'}
        ${chance ? `<span class="tag meta">${Math.round(chance)} % para tus metas</span>` : ''}</div></div>
      <div class="counter" title="Cuántas tienes">
        <button data-rc="-1" aria-label="Quitar una">−</button><span>${n}</span><button data-rc="1" aria-label="Agregar una">+</button>
      </div>
    </header>
    <ul class="rewards">${rel.r.map(w => {
      const st = rewardState(w, need); const t = rewardTarget(w.u);
      return `<li class="rw ${w.ra} ${st}" ${t ? `data-open="${esc(t.item.u)}"` : ''} title="${RARITY[w.ra]}">
        <i></i><span>${esc(w.n)}</span>${st === 'need' ? '<b>meta</b>' : st === 'have' ? '<b class="ok">✓</b>' : ''}<em>${w.c[rui.refine]} %</em></li>`;
    }).join('')}</ul>
    ${!rel.v && rel.loc?.length ? `<div class="relic-loc">Se consigue en: ${rel.loc.slice(0, 2).map(l => esc(l.l)).join(' · ')}</div>` : ''}
  </article>`;
}

export function renderRelics(el) {
  if (!ctx) return;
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

  el.innerHTML = `
    <section class="pick">
      <h2>Qué abrir para tus metas</h2>
      ${need.size === 0 ? '<p class="hint">Marca algo como «Me falta» en el Arsenal y aquí verás qué reliquias te sirven.</p>'
        : pick.length ? `<div class="pick-row">${pick.map(x => `
          <button class="pick-card" data-jump="${esc(x.r.n)}">
            <b>${esc(x.r.n)}</b><span>${Math.round(x.c)} % ${REFINE_LABEL[rui.refine].toLowerCase()}</span>
            <small>${x.mine ? `Tienes ${x.mine}` : 'Se consigue'}</small></button>`).join('')}</div>`
        : '<p class="hint">Ninguna reliquia disponible o tuya da las piezas que te faltan. Puede que estén en la bóveda: búscalas en el market.</p>'}
    </section>
    <div class="toolbar">
      <div class="chips">${[['all', 'Todas'], ...ERAS.map(e => [e, e])].map(([k, l]) =>
        `<button class="chip ${rui.era === k ? 'active' : ''}" data-era="${k}">${l}</button>`).join('')}</div>
      <div class="filters">
        <select id="r-refine" aria-label="Refinamiento">${REFINE_LABEL.map((l, i) => `<option value="${i}" ${rui.refine === i ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="check"><input type="checkbox" id="r-avail" ${rui.avail ? 'checked' : ''}> Fuera de bóveda</label>
        <label class="check"><input type="checkbox" id="r-mine" ${rui.mine ? 'checked' : ''}> Las que tengo (${owned})</label>
        <label class="check"><input type="checkbox" id="r-useful" ${rui.useful ? 'checked' : ''}> Útiles para mis metas</label>
      </div>
    </div>
    <div class="relics">${list.slice(0, 240).map(r => relicCard(r, need)).join('')}</div>
    ${list.length > 240 ? `<p class="hint small">Mostrando 240 de ${list.length}. Usa el buscador o los filtros.</p>` : ''}
    ${list.length === 0 ? '<div class="empty">No hay reliquias con ese filtro.</div>' : ''}`;
}
