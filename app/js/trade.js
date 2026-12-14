// Market avanzado: lo que tienes de sobra, cuánto vale y los precios que sigues.
// Solo lee warframe.market (precios públicos); no publica ni compra nada.
import { store } from './store.js';
import { ensureIndex, slugSync, priceOf, priceHistory, marketUrl } from './market.js';
import { locale } from './i18n.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const img = n => n ? `<img src="${IMG}${encodeURIComponent(n)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<span></span>';
const pl = v => v == null ? '—' : `${v.toLocaleString(locale())} pl`;

export const tui = { q: '' };
let cands = null, gen = 0;

/** Todo lo que se puede comerciar: objetos, sus piezas, mods y reliquias. */
function candidates(catalog) {
  if (cands) return cands;
  const seen = new Set(), out = [];
  const add = (u, n, im, kind, en = n) => {
    const slug = slugSync(u, en);
    if (!slug || seen.has(slug)) return;
    seen.add(slug);
    out.push({ slug, n, img: im, kind, l: (n + ' ' + en).toLowerCase() });
  };
  for (const i of catalog.items) {
    add(i.u, i.n, i.img, 'Set u objeto', i.en);
    for (const p of i.parts || []) if (!p.res) add(p.u, p.fn, p.img || i.img, 'Pieza', p.efn);
  }
  for (const m of catalog.mods || []) add(m.u, m.n, m.img, 'Mod', m.en);
  for (const r of catalog.relics || []) add('', `${r.n} Relic`, r.img, 'Reliquia');
  return (cands = out);
}
export function resetTradeIndex() { cands = null; }

function search(q) {
  const t = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!t.length || !cands) return [];
  return cands.filter(c => t.every(w => c.l.includes(w)))
    .sort((a, b) => (b.l.startsWith(t[0]) - a.l.startsWith(t[0])) || a.n.length - b.n.length)
    .slice(0, 10);
}

/** Lo que salió de fisuras y no te hacía falta: lo que ya tenías o no es de tus metas. */
function suggestions() {
  const have = new Set((store.data.spare || []).map(s => s.slug));
  const out = new Map();
  for (const h of store.data.history || []) {
    if (h.u && h.marked) continue;               // se usó para una meta
    const slug = slugSync(h.pu || '', h.n);
    if (!slug || have.has(slug) || out.has(slug)) continue;
    out.set(slug, { slug, n: h.n, why: h.u ? 'ya lo tenías' : 'no es de tus metas' });
  }
  return [...out.values()].slice(0, 8);
}

/* ---------- cambios ---------- */
const save = () => store.save();
export function addSpare(c, q = 1) {
  const list = store.data.spare || (store.data.spare = []);
  const cur = list.find(s => s.slug === c.slug);
  if (cur) cur.q += q; else list.push({ slug: c.slug, n: c.n, img: c.img || null, q });
  save();
}
export function setSpareQty(slug, q) {
  store.data.spare = (store.data.spare || []).map(s => s.slug === slug ? { ...s, q } : s).filter(s => s.q > 0);
  save();
}
export const isWatched = slug => (store.data.watch || []).some(w => w.slug === slug);
export function toggleWatch(c) {
  const list = store.data.watch || [];
  store.data.watch = isWatched(c.slug) ? list.filter(w => w.slug !== c.slug) : [...list, { slug: c.slug, n: c.n, img: c.img || null }];
  save();
}
export const findCand = slug => cands?.find(c => c.slug === slug)
  || [...(store.data.spare || []), ...(store.data.watch || [])].find(c => c.slug === slug)
  || null;

/* ---------- dibujo ---------- */
function spark(pts) {
  const v = pts.map(p => p[1]).filter(x => x != null);
  if (v.length < 2) return '<span class="mk-spark empty">Aún sin historial</span>';
  const lo = Math.min(...v), hi = Math.max(...v), w = 120, h = 30;
  const xy = v.map((y, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 3 - (hi === lo ? .5 : (y - lo) / (hi - lo)) * (h - 6)).toFixed(1)}`).join(' ');
  return `<svg class="mk-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${xy}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}
function trend(slug, now) {
  const week = Date.now() - 7 * 864e5;
  const old = priceHistory(slug).find(p => p[0] >= week && p[1] != null);
  if (!old || now == null || old[1] === now) return '';
  const d = now - old[1];
  return `<span class="mk-trend ${d > 0 ? 'up' : 'down'}" title="Desde ${new Date(old[0]).toLocaleDateString(locale())}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
}
const openLink = slug => `<a class="mk-open" href="${marketUrl(slug)}" data-wfm="${esc(slug)}" target="_blank" rel="noopener" title="Abrir en warframe.market">warframe.market ↗</a>`;

export function renderResults(el) {
  const res = search(tui.q);
  el.innerHTML = !tui.q.trim() ? '' : res.length ? res.map(c => `
    <div class="mk-res">${img(c.img)}<div><b>${esc(c.n)}</b><small>${c.kind}</small></div>
      <button class="btn small" data-add="${esc(c.slug)}">+ Tengo de sobra</button>
      <button class="btn small ghost" data-watch="${esc(c.slug)}">${isWatched(c.slug) ? '★ Siguiendo' : '☆ Seguir precio'}</button></div>`).join('')
    : '<p class="muted">Nada que se comercie con ese nombre.</p>';
}

export async function renderMarket(el, catalog) {
  const my = ++gen;
  if (!cands) {
    el.innerHTML = '<p class="muted">Cargando la lista de warframe.market…</p>';
    try { await ensureIndex(); } catch { if (my === gen) el.innerHTML = '<p class="muted">No se pudo conectar con warframe.market ahora. Prueba en un rato.</p>'; return; }
    if (my !== gen) return;
    candidates(catalog);
  }
  const spare = store.data.spare || [], watch = store.data.watch || [], sug = suggestions();
  el.innerHTML = `
    <section class="mk-sum">
      <div><small>Lo que te sobra vale</small><b id="mk-total">…</b><span class="muted" id="mk-fast"></span></div>
      <button class="btn ghost" id="mk-refresh">Actualizar precios</button>
    </section>
    <h2>Lo que tienes para vender</h2>
    <div class="mk-add"><input id="mk-q" placeholder="Agrega lo que te sobra: pieza, set, mod o reliquia…" value="${esc(tui.q)}" autocomplete="off"><div id="mk-results"></div></div>
    ${sug.length ? `<div class="mk-sugg"><small>De tu historial de fisuras:</small>${sug.map(s => `<button class="chip" data-sugg="${esc(s.slug)}" data-n="${esc(s.n)}" title="${s.why}">+ ${esc(s.n)}</button>`).join('')}</div>` : ''}
    <div class="mk-list" id="mk-spare">${spare.length ? spare.map(s => `
      <div class="mk-row" data-row="${esc(s.slug)}">${img(s.img)}
        <div class="mk-name"><b>${esc(s.n)}</b>${openLink(s.slug)}</div>
        <div class="mk-qty"><button class="btn small ghost" data-qty="-1" aria-label="Uno menos">−</button><span>${s.q}</span><button class="btn small ghost" data-qty="1" aria-label="Uno más">+</button></div>
        <div class="mk-p"><b class="mk-sell">…</b><small class="mk-buy"></small></div>
        <div class="mk-sub">…</div>
        <button class="btn small ghost mk-star" data-watch="${esc(s.slug)}" title="Seguir su precio">${isWatched(s.slug) ? '★' : '☆'}</button>
      </div>`).join('') : '<p class="muted">Aún no agregas nada. Búscalo arriba o tómalo de tu historial de fisuras.</p>'}</div>
    <h2>Precios que sigues</h2>
    <div class="mk-list" id="mk-watch">${watch.length ? watch.map(w => `
      <div class="mk-row watch" data-wrow="${esc(w.slug)}">${img(w.img)}
        <div class="mk-name"><b>${esc(w.n)}</b>${openLink(w.slug)}</div>
        ${spark(priceHistory(w.slug))}
        <div class="mk-p"><b class="mk-sell">…</b><small class="mk-buy"></small></div>
        <div class="mk-range"></div>
        <button class="btn small ghost" data-watch="${esc(w.slug)}" title="Dejar de seguir">★</button>
      </div>`).join('') : '<p class="muted">No sigues ningún precio. Toca ☆ en algo para ver cómo cambia con el tiempo.</p>'}</div>
    <p class="muted small-note">Precio = venta más baja de jugadores en línea; «compran a» = mejor oferta de compra. El historial se guarda en esta PC cada vez que consultas un precio.</p>`;
  renderResults(el.querySelector('#mk-results'));
  fillPrices(el, my, false);
}

export async function fillPrices(el, my = gen, fresh = true) {
  const spare = store.data.spare || [], watch = store.data.watch || [];
  let total = 0, fast = 0, missing = 0;
  const slugs = [...new Set([...spare.map(s => s.slug), ...watch.map(w => w.slug)])];
  for (const slug of slugs) {
    let p;
    try { p = await priceOf(slug, fresh); } catch { p = null; }
    if (my !== gen) return;
    const sp = spare.find(s => s.slug === slug);
    for (const row of el.querySelectorAll(`[data-row="${CSS.escape(slug)}"], [data-wrow="${CSS.escape(slug)}"]`)) {
      row.dataset.price = p?.sell ?? -1;
      row.querySelector('.mk-sell').innerHTML = p ? `${pl(p.sell)} ${trend(slug, p.sell)}` : 'Sin conexión';
      row.querySelector('.mk-buy').textContent = p?.buy != null ? `compran a ${p.buy}` : '';
      const sub = row.querySelector('.mk-sub');
      if (sub) sub.textContent = p?.sell != null ? pl(p.sell * sp.q) : '—';
      const rg = row.querySelector('.mk-range');
      if (rg) {
        const v = priceHistory(slug).map(x => x[1]).filter(x => x != null);
        rg.innerHTML = v.length ? `<small>mín ${Math.min(...v)} · máx ${Math.max(...v)}</small><small>${v.length} consulta${v.length > 1 ? 's' : ''}</small>` : '';
        const sv = row.querySelector('.mk-spark'); if (sv) sv.outerHTML = spark(priceHistory(slug));
      }
    }
    if (sp) { if (p?.sell != null) { total += p.sell * sp.q; fast += (p.buy ?? 0) * sp.q; } else missing++; }
  }
  // Ordena lo que vendes de más caro a más barato.
  const list = el.querySelector('#mk-spare');
  [...list.querySelectorAll('[data-row]')].sort((a, b) => b.dataset.price - a.dataset.price).forEach(r => list.appendChild(r));
  el.querySelector('#mk-total').textContent = spare.length ? pl(total) : '0 pl';
  el.querySelector('#mk-fast').textContent = spare.length
    ? `${fast ? ` · ${pl(fast)} si lo vendes ya a quien compra` : " · ahora nadie está comprando"}${missing ? ` · ${missing} sin precio` : ""}` : "";
}
