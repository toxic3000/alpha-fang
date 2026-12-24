// Lista de compras: todo lo que falta en tus metas, sumado y agrupado por dónde se consigue.
import { store } from './store.js';
import { relicByName } from './relics.js';
import { locale, t } from './i18n.js';
import { icon } from './icons.js';
import { stat, emptyState } from './look.js';
import { eraIcon } from './art.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => n.toLocaleString(locale());
const loose = u => store.data.stock?.[u] || 0, have = u => store.data.res?.[u] || 0;   // lo anotado en el Inventario

const GROUPS = [
  ['relic', 'Reliquias del Vacío', 'Ábrelas en fisuras. Primero las que se consiguen hoy.'],
  ['mission', 'Misiones y jefes', 'Donde cae la pieza, con su probabilidad.'],
  ['market', 'Mercado del juego, laboratorios del clan o eventos', 'Planos que no caen en misiones.'],
  ['resource', 'Recursos', 'Sumados entre todas tus metas.'],
];

/** Dónde se consigue una pieza, según sus fuentes. */
function sourceOf(p) {
  if (p.res) return { g: 'resource' };
  const d = p.d || [];
  const relics = d.filter(x => / Relic$/.test(x.l)).map(x => ({ ...x, rel: relicByName(x.l.replace(/ Relic$/, '')) }));
  if (relics.length) {
    relics.sort((a, b) => (a.rel?.v ? 1 : 0) - (b.rel?.v ? 1 : 0) || b.c - a.c);
    const avail = relics.filter(x => x.rel && !x.rel.v);
    return { g: 'relic', where: relics.slice(0, 3), vaulted: avail.length === 0 };
  }
  if (d.length) return { g: 'mission', where: [...d].sort((a, b) => b.c - a.c).slice(0, 2) };
  return { g: 'market' };
}

const G_ICON = { relic: 'relics', mission: 'world', market: 'market', resource: 'endo' };
const thumb = n => `<span class="p-pic">${n ? `<img src="${IMG}${encodeURIComponent(n)}" alt="" loading="lazy">` : icon('reward')}</span>`;

/** Calcula la lista a partir del catálogo y de lo que marcaste. */
export function shoppingList(catalog) {
  const goals = catalog.items.filter(i => ['want', 'building'].includes(store.status(i.u)));
  const rows = { relic: [], mission: [], market: [], resource: new Map() };
  let credits = 0, missing = 0;
  for (const i of goals) {
    const s = store.get(i.u);
    if (s.st === 'want') credits += i.bp || 0;
    if (s.st === 'building') continue;   // en la fundición ya gastó sus piezas
    for (const p of i.parts) {
      if (s.parts?.[p.u]) continue;
      missing++;
      const src = sourceOf(p);
      if (src.g === 'resource') {
        const r = rows.resource.get(p.u) || { p, q: 0, for: [] };
        r.q += p.q || 1; r.for.push({ i, p });
        rows.resource.set(p.u, r);
      } else rows[src.g].push({ i, p, src });
    }
  }
  rows.resource = [...rows.resource.values()].sort((a, b) => a.p.n.localeCompare(b.p.n));
  return { goals, rows, credits, missing };
}

export function whereText(src) {
  if (!src.where) return '';
  return src.where.map(x => {
    const tag = x.rel ? (x.rel.v ? ' (bóveda)' : '') : '';
    return `${x.l.replace(/ Relic$/, '')}${tag} ${x.c} %`;
  }).join(' · ');
}

export function renderShopping(el, catalog) {
  const { goals, rows, credits, missing } = shoppingList(catalog);
  if (!goals.length) { el.innerHTML = ''; return; }
  const part = ({ i, p, src }) => `
    <label class="shop-row">
      <input type="checkbox" data-shop="${esc(i.u)}" data-part="${esc(p.u)}">
      ${thumb(p.img)}
      <span class="shop-name"><b>${esc(p.fn)}</b>${p.q > 1 ? ` ×${p.q}` : ''}
        <small>${src.g === 'relic' ? eraIcon(src.where[0].rel?.e) : ''}${esc(whereText(src))}${src.vaulted ? ' · <em>todas en la bóveda: búscala en el market</em>' : ''}${loose(p.u) >= (p.q || 1) ? `<em class="need">Ya la tienes suelta: apártala en Inventario</em>` : ''}</small></span>
    </label>`;
  const res = r => `
    <label class="shop-row">
      <input type="checkbox" data-res="${esc(r.p.u)}">
      ${thumb(r.p.img)}
      <span class="shop-name"><b>${esc(r.p.n)}</b> ×${num(r.q)}<small>Para ${esc([...new Set(r.for.map(f => f.i.n))].join(', '))}${have(r.p.u) ? ` · <em class="need">${have(r.p.u) >= r.q ? 'Ya te alcanza' : `Te faltan ${num(r.q - have(r.p.u))}`}</em>` : ''}</small></span>
    </label>`;
  el.innerHTML = `
    <div class="shop-head">
      <h2>Lista de compras</h2>
      <button class="btn ghost" id="shop-copy">Copiar la lista</button>
    </div>
    <div class="g-sum">${stat({ ico: 'reward', value: num(missing), label: 'cosas por conseguir' })}${stat({ ico: 'credits', value: num(credits), label: 'créditos para construir' })}</div>
    ${missing === 0 ? emptyState({ text: 'Ya tienes todo lo de tus metas. ¡A la fundición!' }) : ''}
    ${GROUPS.map(([k, title, hint]) => {
      const list = rows[k];
      if (!list.length) return '';
      return `<section class="shop-group af-panel"><h3>${icon(G_ICON[k])}${title} <span class="pill">${list.length}</span></h3><p class="hint small">${hint}</p>
        <div class="shop-list">${k === 'resource' ? list.map(res).join('') : list.map(part).join('')}</div></section>`;
    }).join('')}`;
}

/** La lista como texto, para pegarla donde quieras. */
export function shoppingText(catalog) {
  const { rows, credits, missing } = shoppingList(catalog);
  const out = [`Alfa Fang · Lista de compras (${new Date().toLocaleDateString(locale())})`, `${missing} cosas por conseguir · ${num(credits)} créditos`, ''];
  for (const [k, title] of GROUPS) {
    const list = rows[k];
    if (!list.length) continue;
    out.push(`== ${title} ==`);
    if (k === 'resource') for (const r of list) out.push(`[ ] ${r.p.n} ×${num(r.q)}`);
    else for (const x of list) { const w = whereText(x.src); out.push(`[ ] ${x.p.fn}${x.p.q > 1 ? ` ×${x.p.q}` : ''}${w ? ` — ${w}` : ''}`); }
    out.push('');
  }
  return out.map(l => l.startsWith('[ ]') ? l : t(l)).join('\n');
}

/** Marca como conseguido un recurso en todas las metas que lo piden. */
export function markResource(catalog, resU) {
  const { rows } = shoppingList(catalog);
  const r = rows.resource.find(x => x.p.u === resU);
  if (r) for (const f of r.for) store.togglePart(f.i.u, f.p.u);
}
