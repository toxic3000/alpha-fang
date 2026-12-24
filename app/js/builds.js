// Constructor de builds: ranuras, polaridades, Forma y capacidad, como en el arsenal del juego.
import { store } from './store.js';
import { hay } from './catalog.js';
import { maxRank } from './mastery.js';
import { icon, polIcon, rarity, rarityKey } from './icons.js';
import { emptyState } from './look.js';
import { catIcon } from './art.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const BUILD_CATS = ['warframes', 'primary', 'secondary', 'melee'];
// Polaridades: nombre propio del juego. El símbolo sale de icons.js (polIcon).
export const POLS = {
  madurai: ['Madurai'], vazarin: ['Vazarin'], naramon: ['Naramon'], zenurik: ['Zenurik'],
  unairu: ['Unairu'], penjaga: ['Penjaga'], umbra: ['Umbra'], universal: ['Universal'],
};

let ctx = { catalog: null, mods: [], byU: new Map() };
export function indexBuilds(catalog) {
  ctx = { catalog, mods: catalog.mods || [], byU: new Map((catalog.mods || []).map(m => [m.u, m])) };
}

export const bui = { open: null, slot: null, q: '', pickQ: '' };

/* ---------- reglas ---------- */
const baseName = n => n.replace(/ (Prime|Umbra|Prisma|Wraith|Vandal|Kuva|Tenet|Coda|Dex|Mara|Rakta|Sancti|Secura|Synoid|Telos|Vaykor)$/, '').replace(/^(Kuva|Tenet|Coda|Prisma|Mk1-|Dex|Mara|Rakta|Sancti|Secura|Synoid|Telos|Vaykor) /, '');
const forItem = (m, item) => m.cn && (item.n === m.cn || item.n.startsWith(m.cn + ' ') || baseName(item.n) === m.cn);

/** ¿Este mod se puede poner en esta ranura de este objeto? */
export function fits(m, item, kind) {
  const c = item.c, t = item.t;
  if (kind === 'aura') return m.cn === 'AURA';
  if (kind === 'stance') return m.ty === 'Stance Mod';
  if (kind === 'exilus' && !m.ex) return false;
  if (c === 'warframes') return m.ty === 'Warframe Mod' && m.cn !== 'AURA' && (!m.cn || ['WARFRAME', 'ANY'].includes(m.cn) || forItem(m, item));
  if (c === 'secondary') return m.ty === 'Secondary Mod' && (!m.cn || ['Pistol', 'ANY', 'SECONDARY'].includes(m.cn) || forItem(m, item));
  if (c === 'melee') return m.ty === 'Melee Mod' && (!m.cn || ['Melee', 'ANY'].includes(m.cn) || forItem(m, item));
  if (c === 'primary') {
    if (t === 'Shotgun') return (m.ty === 'Shotgun Mod' && (!m.cn || m.cn === 'Shotgun' || forItem(m, item))) || (m.ty === 'Primary Mod' && m.cn === 'PRIMARY');
    return m.ty === 'Primary Mod' && (!m.cn || ['Rifle', 'PRIMARY', 'ANY', t].includes(m.cn) || (m.cn === 'Assault Rifle' && t === 'Rifle') || forItem(m, item));
  }
  return false;
}

/** Costo de un mod en una ranura (negativo = da capacidad, como auras y posturas). */
export function slotCost(slot) {
  const m = slot.mod && ctx.byU.get(slot.mod);
  if (!m) return 0;
  const rank = Math.min(slot.rank ?? m.r, m.r);
  const match = slot.pol && (slot.pol === m.pol || slot.pol === 'universal');
  const clash = slot.pol && !match && m.pol !== 'universal';
  if (m.d < 0) { // aura o postura: suma capacidad
    const bonus = Math.abs(m.d) + rank;
    return -(match ? bonus * 2 : clash ? Math.round(bonus * 0.75) : bonus);
  }
  const cost = m.d + rank;
  return match ? Math.ceil(cost / 2) : clash ? Math.round(cost * 1.25) : cost;
}

export function capacity(b, item) {
  const base = maxRank(item) * (b.boost ? 2 : 1);
  let used = 0, bonus = 0;
  for (const s of b.slots) { const c = slotCost(s); if (c < 0) bonus -= c; else used += c; }
  return { base, bonus, total: base + bonus, used, left: base + bonus - used };
}

/** Ranuras iniciales según el objeto, con sus polaridades de fábrica. */
function freshSlots(item) {
  const slots = [];
  if (item.c === 'warframes') slots.push({ kind: 'aura', pol: item.aura || null });
  if (item.c === 'melee') slots.push({ kind: 'stance', pol: item.stp || null });
  slots.push({ kind: 'exilus', pol: item.exp || null });
  for (let n = 0; n < 8; n++) slots.push({ kind: 'mod', pol: item.pol?.[n] || null });
  return slots;
}
const innatePol = (item, i) => freshSlots(item)[i]?.pol || null;
export function formaCount(b, item) {
  return b.slots.filter((s, i) => (s.pol || null) !== innatePol(item, i)).length;
}

/* ---------- guardado ---------- */
const all = () => store.data.builds || [];
const save = list => { store.data.builds = list; store.save(); };
export function newBuild(item) {
  const b = { id: Date.now().toString(36), name: `${item.n} — build ${all().filter(x => x.u === item.u).length + 1}`, u: item.u, boost: true, slots: freshSlots(item), at: Date.now() };
  save([b, ...all()]);
  return b;
}
export const getBuild = id => all().find(b => b.id === id);
export function updateBuild(id, fn) {
  save(all().map(b => (b.id === id ? { ...fn(structuredClone(b)), at: Date.now() } : b)));
}
export function deleteBuild(id) { save(all().filter(b => b.id !== id)); }
export function duplicateBuild(id) {
  const b = getBuild(id); if (!b) return null;
  const copy = { ...structuredClone(b), id: Date.now().toString(36), name: b.name + ' (copia)', at: Date.now() };
  save([copy, ...all()]);
  return copy;
}

/* ---------- vista ---------- */
const polBadge = p => polIcon(p);
/** La imagen del mod en su marco; el marco toma el color de su rareza (data-rar en el contenedor). */
const modPic = m => `<span class="p-pic">${m.img ? `<img src="${IMG}${encodeURIComponent(m.img)}" alt="" loading="lazy">` : icon('builds')}</span>`;
const rarAt = m => { const r = rarityKey(m?.ra); return r ? ` data-rar="${r}"` : ''; };
const KIND = { aura: 'Aura', stance: 'Postura', exilus: 'Exilus', mod: '' };

function slotHtml(s, i, item) {
  const m = s.mod && ctx.byU.get(s.mod);
  const c = slotCost(s);
  const formaed = (s.pol || null) !== innatePol(item, i);
  return `<div class="slot ${s.kind} ${bui.slot === i ? 'active' : ''} ${m ? 'filled' : ''}" data-slot="${i}"${rarAt(m)} role="button" tabindex="0"
      aria-label="${KIND[s.kind] || 'Ranura ' + (i + 1)}${m ? ': ' + esc(m.n) : ', vacía'}">
    <div class="slot-top">${polBadge(s.pol)}<span class="slot-kind">${KIND[s.kind]}${formaed ? ' <b title="Con Forma">F</b>' : ''}</span>
      ${m ? `<span class="slot-cost ${c < 0 ? 'plus' : ''}">${c < 0 ? '+' + -c : c}</span>` : ''}</div>
    ${m ? `<div class="slot-mod">${modPic(m)}<span><b>${esc(m.n)}</b>${rarity(m.ra)}</span><small>${esc(m.st)}</small>
        <label class="slot-rank">Rango <select data-rank="${i}">${Array.from({ length: m.r + 1 }, (_, r) => `<option ${r === (s.rank ?? m.r) ? 'selected' : ''}>${r}</option>`).join('')}</select> de ${m.r}
        ${polBadge(m.pol)}</label></div>`
      : `<div class="slot-empty">${icon('plus')}<span>Elegir mod</span></div>`}
  </div>`;
}

function pickerHtml(b, item) {
  const s = b.slots[bui.slot];
  if (!s) return '';
  const used = new Set(b.slots.map(x => x.mod).filter(Boolean));
  const q = bui.q.trim().toLowerCase();
  const list = ctx.mods.filter(m => fits(m, item, s.kind) && !used.has(m.u) && (!q || hay(m).includes(q) || m.st.toLowerCase().includes(q)))
    .sort((a, b2) => (b2.pol === s.pol) - (a.pol === s.pol) || a.n.localeCompare(b2.n)).slice(0, 80);
  return `<aside class="mod-picker">
    <header><b>${KIND[s.kind] || 'Ranura ' + (bui.slot + 1)}</b>
      <label>Polaridad <select id="slot-pol">${['', ...Object.keys(POLS)].map(p => `<option value="${p}" ${(s.pol || '') === p ? 'selected' : ''}>${p ? POLS[p][0] : 'Ninguna'}</option>`).join('')}</select></label>
      ${s.mod ? '<button class="btn ghost small" id="slot-clear">Quitar mod</button>' : ''}</header>
    <input id="mod-q" type="search" placeholder="Buscar mod o efecto (ej. Serration, Damage)…" value="${esc(bui.q)}" autocomplete="off">
    <div class="mod-list">${list.map(m => `<button class="mod-opt" data-mod="${esc(m.u)}"${rarAt(m)}>
        ${modPic(m)}<span><b>${esc(m.n)}</b><small>${esc(m.st)}</small>${rarity(m.ra)}</span><span class="mod-cost"><em>${m.d < 0 ? '+' + (Math.abs(m.d) + m.r) : m.d + m.r}</em>${polBadge(m.pol)}</span></button>`).join('')
      || '<p class="hint">No hay mods que coincidan.</p>'}</div>
  </aside>`;
}

export function renderBuilds(el) {
  const { catalog } = ctx;
  const b = bui.open && getBuild(bui.open);
  const item = b && catalog.items.find(i => i.u === b.u);
  if (!b || !item) {
    bui.open = null;
    const q = bui.pickQ.trim().toLowerCase();
    const items = q.length >= 2 ? catalog.items.filter(i => BUILD_CATS.includes(i.c) && hay(i).includes(q)).slice(0, 12) : [];
    el.innerHTML = `
      <div class="build-new"><input id="build-q" type="search" placeholder="Nueva build: busca un warframe o arma (ej. Rhino Prime, Soma)…" value="${esc(bui.pickQ)}" autocomplete="off">
        <div class="build-items">${items.map(i => `<button class="build-item" data-new="${esc(i.u)}"><img src="${IMG}${encodeURIComponent(i.img || '')}" alt="" loading="lazy"><span>${esc(i.n)}<small>${esc(catalog.categories[i.c])}</small></span></button>`).join('')}</div></div>
      <h2>Tus builds</h2>
      ${all().length ? `<div class="list">${all().map(x => {
        const it = catalog.items.find(i => i.u === x.u); if (!it) return '';
        const cap = capacity(x, it);
        return `<div class="row big" role="button" tabindex="0" data-build="${x.id}" data-c="${esc(it.c)}"${it.prime ? ' data-prime' : ''}><span class="g-pic"><img src="${IMG}${encodeURIComponent(it.img || '')}" alt="" loading="lazy"></span>
          <div class="g-mid"><div class="row-name">${esc(x.name)}</div><div class="row-sub">${catIcon(it.c)}${esc(it.n)} · ${x.slots.filter(s => s.mod).length} mods · ${formaCount(x, it)} Forma</div></div>
          <div class="row-right"><span class="${cap.left < 0 ? 'over' : ''}">${cap.used} / ${cap.total}</span></div></div>`;
      }).join('')}</div>` : emptyState({ text: 'Aún no tienes builds. Busca arriba un warframe o arma para empezar.' })}`;
    return;
  }
  const cap = capacity(b, item);
  el.innerHTML = `
    <div class="build-head">
      <button class="btn ghost small" id="build-back">${icon('back')}Tus builds</button>
      <input id="build-name" value="${esc(b.name)}" aria-label="Nombre de la build">
      <button class="btn ghost small" id="build-dup">${icon('copy')}Duplicar</button>
      <button class="btn ghost small danger" id="build-del">Borrar</button>
    </div>
    <div class="build-sub">
      <img src="${IMG}${encodeURIComponent(item.img || '')}" alt="">
      <div><b>${esc(item.n)}</b><small>${esc(catalog.categories[item.c])}${item.t && item.t !== 'Warframe' ? ' · ' + esc(item.t) : ''} · rango ${maxRank(item)}</small></div>
      <label class="field check"><input type="checkbox" id="build-boost" ${b.boost ? 'checked' : ''}> ${item.c === 'warframes' ? 'Reactor Orokin' : 'Catalizador Orokin'} (capacidad ×2)</label>
      <div class="cap ${cap.left < 0 ? 'over' : ''}"><b>${cap.left}</b><small>libre de ${cap.total}${cap.bonus ? ` (${cap.base} + ${cap.bonus} de ${item.c === 'melee' ? 'postura' : 'aura'})` : ''}</small>
        <div class="bar"><div class="bar-fill" style="width:${Math.min(100, Math.max(0, cap.used / Math.max(1, cap.total) * 100))}%"></div></div></div>
      <div class="forma"><b>${formaCount(b, item)}</b><small>Forma</small></div>
    </div>
    ${cap.left < 0 ? `<p class="warn">Te pasas por ${-cap.left} de capacidad. Pon Forma en las ranuras (polaridad igual al mod), baja rangos o quita mods.</p>` : ''}
    <div class="build-body">
      <div class="slots">${b.slots.map((s, i) => slotHtml(s, i, item)).join('')}</div>
      ${pickerHtml(b, item)}
    </div>`;
}
