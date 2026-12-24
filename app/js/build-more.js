// Lo que completa el tablero: datos, estadísticas en vivo, arcanos, fragmentos, Helminth, tus Rivens, comparar y compartir.
// builds.js dibuja las ranuras y la colección, y le presta aquí lo suyo (h). Lo que se ve lo arman build-extra.js y build-compare.js.
import { store } from './store.js';
import { t, lang, locale } from './i18n.js';
import { copyText } from './net.js';
import { plain } from './finder-core.js';
import * as core from './builds-core.js';
import { icon, rarity, rarityKey } from './icons.js';
import { effectAt, esc } from './build-card.js';
import { makeData, buildStats, setCount } from './build-stats.js';
import { shareRefs, encodeBuild, readCode, shareText, compareBuilds, comparable, helBlock } from './build-share.js';
import * as x from './build-extra.js';
import { loadGameData } from './game-data.js';
import { makeRivens, score } from './riven-core.js';
import { gradeHtml } from './riven-view.js';
import { compareHtml, shareHtml, pasteHtml, pastePreview, statRows } from './build-compare.js';

const TABS = { mods: 'Mods', arcanes: 'Arcanos', shards: 'Fragmentos', helminth: 'Helminth', stats: 'Números' };
const isFrame = item => item.c === 'warframes' && item.t !== 'Necramech', canRiven = item => ['primary', 'secondary', 'melee'].includes(item.c);
const whoOf = item => (item.en || item.n).replace(/ (Prime|Umbra)$/, '');

/** h: { $, $$, set, cur, commit, say, toast, bui, ctx: () => ctx, all, save, newId, bare, paint, put, plan, open } */
export function createMore(h) {
  const { $, $$, set, cur, commit, say, bui } = h, ui = { id: null, tab: 'mods', arc: 0, shard: 0, tau: false, hslot: null, q: '', mode: null, open: new Set(), before: null };
  x.useLocale(locale());

  /* ---------- datos: pesan, así que se piden al abrir la primera build ---------- */
  let raw = null, D = null, refs = null, colors = null, fam = null, imgs = null, of = null, asked = null, failed = false;
  function load() {
    return asked ??= (async () => {
      try { raw = await loadGameData(); failed = false; }
      catch { failed = true; asked = null; }
      h.ready();
    })();
  }
  /** Prepara los datos con el catálogo de ahora. false si todavía no llegan. */
  function ready() {
    const { catalog, byU } = h.ctx();
    if (!raw || !catalog) return false;
    if (of === byU) return true;
    of = byU;
    const en = lang === 'en';
    colors = Object.fromEntries(Object.entries(raw.shards.colors).map(([k, c]) => [k, { ...c, n: en ? c.en : c.n, fx: c.fx.map(f => ({ ...f, es: en ? f.en : f.es })) }]));
    D = makeData({ catalog, ...raw, shards: { ...raw.shards, colors } });
    refs = shareRefs({ catalog, arcanes: raw.arcanes, rivens: raw.rivens, abilities: raw.abilities, shards: raw.shards.colors, helminth: raw.helminth.abilities.map(a => ({ ...a, id: a.n })), alone: raw.helminth.alone });
    fam = new Map(Object.entries(raw.stats.weapons).flatMap(([u, w]) => (w.rivenSlug ? [[u, w.rivenSlug]] : [])));
    fam.alias = new Map([...fam, ...raw.rivens.weapons.flatMap(w => [[w.u, w.slug], [w.slug, w.slug], [w.n, w.slug]])]);
    fam.names = new Map(raw.rivens.weapons.map(w => [w.slug, w.n]));
    core.linkRivens(byU, fam);
    imgs = new Map(Object.values(raw.abilities.frames).flatMap(f => f.abilities.map(a => [a.n, a.img])));
    return true;
  }

  /* ---------- tus Rivens: store.data.rivens = [{ id, at, …riven }] ---------- */
  let shelf = { of: null, list: [] }, mix = {};
  const saved = () => (Array.isArray(store.data.rivens) ? store.data.rivens : []);
  /** Los guardados que sirven; uno dañado no se muestra, pero tampoco se borra. */
  function library() {
    const all = store.data.rivens;
    if (shelf.of !== all) shelf = { of: all, list: saved().flatMap(r => { const c = core.cleanRiven(r); return c && typeof r.id === 'string' && core.okId(r.id) ? [{ id: r.id, riven: c }] : []; }) };
    return shelf.list;
  }
  /** Todos los mods que conoce esta build: los del catálogo, tus Rivens y los que trae puestos. */
  function view(b) {
    const lib = library(), { byU } = h.ctx();
    if (mix.lib !== lib || mix.own !== b?.rivens || !mix.all) mix = { lib, own: b?.rivens, all: { ...Object.fromEntries(lib.map(r => [r.id, r.riven])), ...b?.rivens } };
    return core.modsOf({ rivens: mix.all }, byU);
  }
  /** La build con ese Riven a la mano, para poder ponerlo. Un mod normal no cambia nada. */
  function ready4(b, u) {
    if (!core.isRiven(u)) return b;
    const id = u.slice(core.RIVEN.length), r = library().find(r => r.id === id)?.riven;
    return b.rivens?.[id] || !r ? b : core.withRiven(b, id, r);
  }
  /** Rivens para esta arma: los tuyos y los que tiene puestos la build. Uno que borraste y ya no usas aquí no vuelve a salir. null si no lleva. */
  function rivensOf({ b, item }) {
    if (!canRiven(item)) return null;
    const own = Object.keys(b.rivens || {}), slug = fam?.get(item.u), mine = library().filter(r => own.includes(r.id) || (slug && (fam.alias.get(r.riven.weapon) ?? r.riven.weapon) === slug)).map(r => r.id);
    const placed = own.filter(id => [...b.slots, ...(b.fuera || [])].some(s => s.mod === core.RIVEN + id));
    return { can: !!slug, ids: [...new Set([...mine, ...placed])] };
  }
  const typeOf = item => raw?.stats.weapons[item.u]?.riven, attrsOf = item => x.rivenAttrs(raw?.rivens.types[typeOf(item)]?.attributes, item);
  const linesOf = (r, item, rank) => (D && typeOf(item) ? x.rivenLines(r, typeOf(item), attrsOf(item), D, rank) : []);
  const rivenFx = (r, rank) => { const c = cur(); return { text: c ? linesOf(r, c.item, rank).map(l => `${l.text} ${t(l.label)}`).join(' · ') : '', top: false }; };
  function dropRiven(u) { const id = u.slice(core.RIVEN.length); return !!library().find(r => r.id === id); }

  /* ---------- números ---------- */
  let cache = new WeakMap(), seen = null, last = [], pv = null, pvTimer, tries = new Map();
  const frameOf = b => { const f = b.frame && h.all().find(o => o.id === b.frame), item = f && h.ctx().items.get(f.u); return item && isFrame(item) ? { b: f, item } : null; };
  /** ¿Ese arcano cuenta ahí? No si va en otro equipo o si es el segundo igual. */
  const arcOk = (b, item, k) => { const a = b.arcanes[k]; return !b.arcanes.slice(0, k).some(o => o?.u === a.u) && (!D.arcs.has(a.u) || core.arcaneFits(D.arcs.get(a.u), item, k)); };
  /** Lo que de verdad lleva puesto: un arcano repetido o que no va en este equipo no cuenta (y se avisa junto al tablero). */
  function worn(b, item) {
    const n = core.arcaneSlots(item).length, arcanes = (b.arcanes || []).slice(0, n).filter((a, k) => a && arcOk(b, item, k));
    return { ...b, arcanes, ...(isFrame(item) ? {} : { shards: [], helminth: null }) };
  }
  function result(b, item) {
    if (!ready()) return null;
    const f = canRiven(item) ? frameOf(b) : null, hit = cache.get(b);
    if (hit && hit.D === D && hit.f === f?.b) return hit.r;
    let r;
    try { r = buildStats(worn(b, item), item, D, f ? { frame: result(f.b, f.item), sets: setCount([f.b], D) } : {}); }
    catch (e) { console.error(e); r = { ok: false, why: 'No se pudieron calcular los números de esta build.' }; }
    cache.set(b, { D, f: f?.b, r });
    return r;
  }
  const modeOf = r => (ui.mode !== null && r?.modes?.[ui.mode] ? ui.mode : r?.main);
  /** Cómo quedaría la build con lo que estás mirando: { b, name } o null. */
  function wouldBe(el, c) {
    const { b, item } = c, d = el.dataset;
    if (d.mod !== undefined) {
      const m = h.find(d.mod), p = m && h.planOf(m); if (!m || !p || p.i < 0 || p.state === 'used') return null;
      const r = core.place(ready4(b, d.mod), item, p.i, d.mod, h.ctx().byU); return r.ok ? { b: r.b, name: m.n } : null;
    }
    if (d.arcane !== undefined) { const a = D?.arcs.get(d.arcane), k = (b.arcanes || []).findIndex(y => y?.u === d.arcane); return a && k < 0 ? { b: withArcane(b, ui.arc, { u: a.u, rank: null }), name: a.n } : null; }
    if (d.fx !== undefined && el.ariaDisabled !== 'true' && !el.hasAttribute('aria-disabled')) { const s = shardOf(d.fx); return { b: withShard(b, ui.shard, s), name: x.shardText(s, colors) }; }
    if (d.ab !== undefined) return ui.hslot !== null && d.state !== 'no' ? { b: { ...b, helminth: { ability: d.ab, slot: ui.hslot } }, name: d.ab } : null;
    return null;
  }
  /** Qué cambiaría. Se calcula solo lo que miras y se recuerda mientras la build no cambie. */
  function deltas(el) {
    const c = cur(); if (!c || !ready()) return null;
    if (tries.b !== c.b || tries.D !== D) { tries = new Map(); tries.b = c.b; tries.D = D; }
    const d = el.dataset, key = [d.mod, d.arcane, d.fx, d.ab, bui.slot, ui.arc, ui.shard, ui.tau, ui.hslot, ui.mode].join('|');
    if (!tries.has(key)) { const w = wouldBe(el, c), was = result(c.b, c.item); tries.set(key, w && was?.ok ? { name: w.name, list: x.diffs(was, result(w.b, c.item), modeOf(was)) } : null); }
    return tries.get(key);
  }
  function preview(el) {
    clearTimeout(pvTimer);
    const next = el ? deltas(el) : null; if (!next && !pv) return;
    pv = next; mark();
    if (next) set($('#bd-pvt'), next.list.length ? `<span>Si lo pones:</span>${x.diffList(next.list, 3)}` : '<span>No cambia los números.</span>');
  }
  const hover = el => { clearTimeout(pvTimer); if (el) pvTimer = setTimeout(() => preview(el), 90); else if (pv) preview(null); };
  /** Escribe la diferencia junto a cada número: lo que miras o, si no miras nada, tu último cambio. */
  function mark() {
    const list = pv ? pv.list : last, by = new Map(list.map(d => [d.k, d])), shown = new Set();
    for (const el of $$('#bd-stats [data-k], #bd-strip [data-k]')) { shown.add(el.dataset.k); set(el.querySelector('.st-d'), x.deltaHtml(by.get(el.dataset.k))); }
    const more = list.filter(d => !shown.has(d.k));
    set($('#st-new'), more.length ? `<p class="px-hint">También cambia:</p>${x.diffList(more.map(d => ({ ...d, k: '' })), 12)}` : '');
    const tag = pv ? `<span>Con</span> <b data-no-tr>${esc(pv.name)}</b>${pv.list.length ? '' : ' <span>no cambian</span>'}` : last.length ? '<span>Tu último cambio</span>' : '';
    for (const el of $$('.st-tag')) set(el, tag);
  }
  const lastSay = () => { const d = last.find(y => !y.k.startsWith('t:')); return d ? `${t(d.label)}: ${x.fmt(d.d, d.unit, true)}.` : ''; };
  /** El efecto de algo que no entró en los números, en el idioma de la app si lo hay. */
  const textOf = (b, item) => o => {
    if (core.isRiven(o.u)) return o.text;
    const m = core.findMod(h.ctx().byU, o.u); if (!m) return o.text;
    const s = b.slots.find(y => core.findMod(h.ctx().byU, y.mod)?.u === m.u);
    const full = effectAt(m, raw.modstats.mods?.[m.u], s ? core.rankAt(s, m) : m.r, lang).text, lines = full.split(' · ');
    return !full ? o.text : !o.at ? full : lines.length === raw.modstats.mods[m.u].r[0].split('\n').length ? o.at.map(i => lines[i]).join(' · ') : o.text;   // solo los renglones que no entraron
  };
  function paintStats(c) {
    const { b, item } = c, r = result(b, item);
    if (seen?.id === b.id && seen.b !== b && r) last = x.diffs(result(seen.b, item), r, modeOf(r));
    if (seen?.id !== b.id) last = [];
    if (r) seen = { id: b.id, b };
    const frames = canRiven(item) ? h.all().filter(o => { const i = h.ctx().items.get(o.u); return i && isFrame(i); }) : [];
    set($('#bd-stats'), r ? x.statsHtml(r, { mode: modeOf(r), open: ui.open, faction: b.cond?.faction, frame: frameOf(b)?.b.id, frames, textOf: textOf(b, item), en: lang === 'en' })
      : failed ? `<p class="st-none">${icon('warn')}<span>No se pudieron leer los datos de los números.</span></p><button class="btn ghost small" type="button" data-retry>Reintentar</button>` : `<p class="st-none">${icon('info')}<span>Calculando…</span></p>`);
    set($('#bd-strip'), r?.ok ? x.stripHtml(r, modeOf(r)) : ''); $('#bd-strip').hidden = !r?.ok;
    mark();
  }

  /* ---------- arcanos, fragmentos y Helminth ---------- */
  const trimmed = list => { const l = [...list]; while (l.length && !l.at(-1)) l.pop(); return l; };
  function withList(b, k, list) { const l = trimmed(list), n = { ...b }; if (l.length) n[k] = l; else delete n[k]; return n; }
  const withArcane = (b, k, a) => withList(b, 'arcanes', Array.from({ length: Math.max(k + 1, b.arcanes?.length || 0) }, (_, i) => (i === k ? a : b.arcanes?.[i] || null)));
  const withShard = (b, k, s) => withList(b, 'shards', Array.from({ length: 5 }, (_, i) => (i === k ? s : b.shards?.[i] || null)));
  const shardOf = fx => { const [id, o] = fx.split(':'); return { id, tau: ui.tau, opt: o }; };
  const arcsOf = ({ b, item }) => core.arcaneSlots(item).map((_, k) => { const y = b.arcanes?.[k], a = (y && D?.arcs.get(y.u)) || null; return { a, u: D ? y?.u : null, rank: a ? Math.min(a.max, y.rank ?? a.max) : 0 }; });
  const ownOf = item => D?.frames[item.u]?.abilities || [];
  const helOf = b => (b.helminth?.ability != null ? { ...b.helminth, ability: String(b.helminth.ability) } : null);
  const tabsOf = item => ['mods', ...(core.arcaneSlots(item).length ? ['arcanes'] : []), ...(isFrame(item) ? ['shards', 'helminth'] : []), ...(narrow() ? ['stats'] : [])];
  const media = () => globalThis.matchMedia?.('(max-width: 1180px)'), narrow = () => !!media()?.matches;   // el mismo corte que builds.css
  media()?.addEventListener?.('change', () => { if (cur() && $('#bd-tabs')) h.paint(); });

  function paintTiles(c) {
    const { b, item } = c, A = $('.bd-room[data-room="arcanes"]'), S = $('.bd-room[data-room="shards"]'), arcs = arcsOf(c), hel = helOf(b);
    A.hidden = !arcs.length; set(A, x.arcaneTiles(arcs, ui.tab === 'arcanes' ? ui.arc : -1));
    S.hidden = !isFrame(item) && !canRiven(item);
    const rv = b.slots.map(s => h.find(s.mod)).find(m => m?.riven);
    if (!S.hidden) set(S, isFrame(item) ? x.shardTiles(b.shards || [], colors, ui.tab === 'shards' ? ui.shard : -1) + x.helminthTile(hel, hel && hel.slot !== null ? hel.slot + 1 : 0, hel && imgs?.get(hel.ability), ui.tab === 'helminth') : x.rivenTile(rv ? rv.n : '', false));
    // arcanos que llegaron en un código y no van en este equipo
    const extra = D ? (b.arcanes || []).flatMap((a, k) => (a && D.arcs.has(a.u) && !arcOk(b, item, k) ? [[k, D.arcs.get(a.u).n]] : [])) : [];
    $('#bd-arc-out').hidden = !extra.length;
    set($('#bd-arc-out'), extra.length ? `${icon('info')}<span>Estos arcanos están repetidos o no van en ese hueco, y no cuentan:</span>${extra.map(([k, n]) => `<span class="bd-out-m"><b data-no-tr>${esc(n)}</b><button class="btn ghost small" type="button" data-arc-out="${k}" aria-label="Descartar">${icon('close')}</button></span>`).join('')}` : '');
  }
  function paintPane(c) {
    const { b, item } = c, tabs = tabsOf(item); if (!tabs.includes(ui.tab)) ui.tab = 'mods';
    // el panel de números vive a la izquierda; en ventana angosta pasa a su pestaña
    const stats = $('.bd-room[data-room="stats"]'), home = narrow() ? $('.bd-col') : $('.bd-obj');
    if (stats.parentElement !== home) home.append(stats);
    stats.hidden = narrow() && ui.tab !== 'stats';
    if (narrow()) { stats.setAttribute('role', 'tabpanel'); stats.setAttribute('aria-labelledby', 'bd-t-stats'); } else { stats.setAttribute('role', 'region'); stats.setAttribute('aria-labelledby', 'st-h'); }
    const row = $('#bd-tabs'); row.hidden = tabs.length < 2;
    set(row, tabs.map(k => `<button type="button" role="tab" id="bd-t-${k}" data-tab="${k}" data-fk="tab:${k}" aria-selected="${k === ui.tab}" aria-controls="${k === 'mods' ? 'bd-p-mods' : k === 'stats' ? 'bd-p-stats' : 'bd-px'}" tabindex="${k === ui.tab ? 0 : -1}">${TABS[k]}</button>`).join(''));
    $('#bd-p-mods').hidden = ui.tab !== 'mods'; $('.bd').dataset.pane = ui.tab;
    const px = $('#bd-px'), here = ['arcanes', 'shards', 'helminth'].includes(ui.tab); px.hidden = !here; if (!here) return;
    px.setAttribute('aria-labelledby', 'bd-t-' + ui.tab); px.dataset.pane = ui.tab;
    $('#px-s').hidden = ui.tab === 'shards';
    const box = $('#px-q'), hint = ui.tab === 'arcanes' ? 'Buscar arcano o efecto…' : 'Buscar habilidad o Warframe…';
    if (box.dataset.for !== ui.tab) { box.dataset.for = ui.tab; box.placeholder = hint; box.setAttribute('aria-label', hint); }
    if (box.value !== ui.q) box.value = ui.q;
    if (!D) { set($('#px-h'), ''); return set($('#px-b'), `<p class="st-none">${icon('info')}<span>${failed ? 'No se pudieron leer los datos.' : 'Cargando…'}</span></p>`); }
    const words = plain(ui.q).split(/\s+/).filter(Boolean), hit = s => words.every(w => plain(s).includes(w));
    let html = '';
    if (ui.tab === 'arcanes') {
      const arcs = arcsOf(c); ui.arc = Math.min(ui.arc, arcs.length - 1);
      set($('#px-h'), x.arcaneHead({ arcs, on: ui.arc }) + (lang === 'en' ? '' : '<span class="px-hint">Los datos del juego traen el efecto de los arcanos solo en inglés.</span>'));
      html = x.arcaneCards([...D.arcs.values()].filter(a => core.arcaneFits(a, item, ui.arc) && hit(`${a.n} ${x.arcaneText(a)}`)).sort((p, q) => p.n.localeCompare(q.n)).map(a => ({ a, used: arcs.findIndex(y => y.a === a) })), ui.arc);
    } else if (ui.tab === 'shards') {
      set($('#px-h'), x.shardHead({ shards: b.shards || [], on: ui.shard, tau: ui.tau }));
      html = x.shardOptions(colors, { cur: b.shards?.[ui.shard], tau: ui.tau, who: whoOf(item) });
    } else {
      const own = ownOf(item), hel = helOf(b);
      set($('#px-h'), x.helminthHead({ own, slot: ui.hslot, hel }));
      html = x.helminthCards(raw.helminth.abilities.filter(a => hit(`${a.n} ${a.w || 'Helminth'}`)).sort((p, q) => p.n.localeCompare(q.n)).map(a => ({ a, img: imgs.get(a.n), no: helNo(a, item) })), hel && hel.slot !== null && hel.slot === ui.hslot ? hel : null, whoOf(item));
    }
    set($('#px-b'), html ? `<div class="${ui.tab === 'shards' ? 'sh-cols' : 'bd-cards'}" role="group" aria-label="${TABS[ui.tab]}">${html}</div>` : '<div class="bd-none"><p>Nada coincide con lo que buscas.</p></div>');
    const all = pvs(); if (all.length && !all.some(e => e.tabIndex === 0)) all[0].tabIndex = 0;
  }
  /** Por qué esa habilidad no puede ir ahí (wiki Helminth, 24-dic-2026), o ''. */
  function helNo(a, item, slot = ui.hslot) { const no = helBlock(a.n, item, slot, refs); return no === 'own' ? 'Esta Warframe ya la tiene' : no && `Aquí solo puede sustituir a ${no}`; }
  const pvs = () => $$('#px-b [data-pv]');
  function setTab(k, { focus = false } = {}) {
    if (ui.tab !== k) { ui.q = ''; ui.tab = k; const sc = $('#px-b'); if (sc) sc.scrollTop = 0; }
    const c = cur(); if (k === 'helminth' && c) ui.hslot = helOf(c.b)?.slot ?? null; if (k === 'shards' && c) ui.tau = !!(c.b.shards?.[ui.shard]?.tau ?? ui.tau);
    preview(null); h.paint();
    if (focus) (k === 'arcanes' ? $('#px-q') : k === 'mods' ? $('#mod-q') : k === 'stats' ? $('#bd-t-stats') : k === 'helminth' ? $('#px-h [data-hslot]') : pvs()[0])?.focus({ preventScroll: true });
  }
  function putArcane(u) {
    const c = cur(), a = D.arcs.get(u), k = ui.arc, at = arcsOf(c).findIndex(y => y.a === a);
    if (at >= 0) { const w = at === k ? 'Ese arcano ya está puesto.' : `Ya está en el arcano ${at + 1}. No se puede repetir.`; h.toast(w); return say(w); }
    const free = arcsOf(c).findIndex((y, i) => i !== k && !y.u), changed = arcsOf(c)[k].u; if (free >= 0 && !changed) ui.arc = free;
    commit({ ok: true, b: withArcane(c.b, k, { u, rank: null }) }, `${a.n}: ${t(`arcano ${k + 1}`)}.`);
  }
  function putShard(fx) {
    const c = cur(), s = shardOf(fx), k = ui.shard, was = c.b.shards?.[k], free = [1, 2, 3, 4].map(i => (k + i) % 5).find(i => !c.b.shards?.[i]);
    if (!was && free !== undefined) ui.shard = free;
    commit({ ok: true, b: withShard(c.b, k, s) }, `${t(`Fragmento ${k + 1}`)}: ${x.shardText(s, colors)}.`);
  }
  function putAbility(n) {
    const { b, item } = cur(), a = raw.helminth.abilities.find(y => y.n === n), no = ui.hslot === null ? 'Primero toca la habilidad que quieres sustituir.' : helNo(a, item);
    if (no) { h.toast(no); return say(no); }
    commit({ ok: true, b: { ...b, helminth: { ability: n, slot: ui.hslot } } }, `${n}: ${t('en lugar de')} ${ownOf(item)[ui.hslot]?.n}.`);
  }
  const without = (b, k) => { const n = { ...b }; delete n[k]; return n; };
  function withCond(b, change) { const cond = { ...b.cond, ...change }; for (const [k, v] of Object.entries(cond)) if (v === null || v === undefined || v === 0 || v === false || v === '') delete cond[k]; return Object.keys(cond).length ? { ...b, cond } : without(b, 'cond'); }

  /* ---------- ventanas: Riven, comparar, compartir y pegar ---------- */
  let dlg = null;
  const DLG = '<dialog class="reward bd-dlg" id="bd-dlg" aria-labelledby="bd-dlg-t"><div id="bd-dlg-b"></div></dialog>';
  function show(state) {
    const el = $('#bd-dlg'); dlg = state; el.dataset.k = state.k;
    draw(); if (!el.open) { const back = document.activeElement?.dataset?.fk || document.activeElement?.id; el.addEventListener('close', () => { dlg = null; h.closed(); const to = back && ($(`#${CSS.escape(back)}`) || $(`[data-fk="${CSS.escape(back)}"]`)); if (to && !el.contains(document.activeElement) || to && document.activeElement === document.body) to.focus({ preventScroll: true }); }, { once: true }); el.showModal(); }
  }
  const close = () => $('#bd-dlg')?.open && $('#bd-dlg').close();
  function draw() {
    const box = $('#bd-dlg-b'), c = cur();
    if (dlg.k === 'riven') {
      const { item } = c, mine = rivensOf(c).ids.map(id => ({ id, name: rivenById(id)?.name || 'Riven', on: id === dlg.id }));
      box.innerHTML = x.rivenForm({ draft: dlg.draft, attrs: attrsOf(item), type: typeOf(item), D, weaponName: fam.names.get(fam.get(item.u)) || item.n, mine, errs: dlg.errs, saved: !!dlg.id && dropRiven(core.RIVEN + dlg.id), tr: t });
      return rivenCard();
    }
    if (dlg.k === 'compare') {
      const list = [...(ui.before?.id === c.b.id ? [{ id: '@', name: 'Mi build antes de los cambios', tr: true }] : []), ...h.all().filter(o => comparable(h.ctx().items.get(o.u), c.item)).map(o => ({ id: o.id, name: o.name }))];
      const get = id => (id === '@' ? ui.before.b : h.all().find(o => o.id === id)), A = get(dlg.a), B = get(dlg.b), ok = ready() && A && B;
      // El modo que tienes elegido vale para la misma arma; en otra se usa su ataque principal.
      const one = b => { const it = h.ctx().items.get(b.u), n = core.normalizeBuild(b, it, h.ctx().byU), r = result(n, it), mode = it === c.item ? modeOf(r) : r?.main; return { st: statRows(r, mode), ctx: x.contextOf(r, { faction: n.cond?.faction, frame: canRiven(it) ? frameOf(n)?.b.name : '', mode }) }; }, p = ok && one(A), q = ok && one(B);
      box.innerHTML = compareHtml({ a: dlg.a, b: dlg.b, listA: list, listB: list, colors, r: ok ? compareBuilds(A, B, refs, { statsA: p.st, statsB: q.st }) : null, ctxA: p?.ctx || [], ctxB: q?.ctx || [], back: dlg.a === '@' && dlg.b === c.b.id && h.bare(ui.before.b) !== h.bare(c.b) });
    }
    if (dlg.k === 'share') {
      // La Warframe enlazada no viaja en el código: estos números van sin ella para que coincidan con los de quien lo abra.
      const { b, item } = c, frame = canRiven(item) ? frameOf(b)?.b.name : '', r = result(frame ? without(b, 'frame') : b, item), mode = modeOf(r), e = encodeBuild(b, refs, { name: dlg.named ? b.name : '' }); dlg.code = e.code;
      dlg.text = e.ok ? shareText(dlg.named ? b : { ...b, name: item.n }, refs, { t, code: e.code, stats: x.keyNumbers(r, mode).map(n => ({ label: t(n.label), value: n.est ? `≈ ${n.value} (${t('estimación')})` : n.value })), assume: x.contextOf(r, { faction: b.cond?.faction, mode }).map(y => ({ label: t(y.label), value: y.tr ? t(y.value) : y.value })), shardText: s => x.shardText(s, colors),
        rivenText: (y, neg, rank) => { const l = linesOf(neg ? { pos: [], neg: y } : { pos: [y], neg: null }, item, rank)[0]; return l ? `${l.text} ${t(l.label)}` : String(y.k); } }) : '';
      box.innerHTML = shareHtml({ e, text: dlg.text, named: dlg.named, name: b.name, frame });
    }
    if (dlg.k === 'paste') { box.innerHTML = pasteHtml(dlg.text); if (dlg.text) readPaste(); }
  }
  let R = null;   // riven-core.js con estos mismos datos
  const rivenById = id => cur()?.b.rivens?.[id] || library().find(r => r.id === id)?.riven || null;
  function openRiven(id = null) {
    const c = cur(); if (!ready()) return h.toast('Los datos de los Rivens todavía se están cargando.');
    if (!rivensOf(c)?.can) return h.toast('Esta arma no lleva Riven.');
    const r = id && rivenById(id); show({ k: 'riven', id: r ? id : null, draft: x.rivenDraft(r, attrsOf(c.item)), errs: [] });
  }
  /** La carta morada mientras escribes: con lo que ya se entiende. */
  function rivenCard() {
    const { item } = cur(), d = dlg.draft, ok = y => y.k && Number.isFinite(x.numOf(y.v)) ? { k: y.k, v: x.numOf(y.v) } : null;
    set($('#rv-card'), x.rivenPreview(d.name.trim() || 'Riven', d.pol, d.rank, linesOf({ pos: d.pos.map(ok).filter(Boolean), neg: ok(d.neg) }, item, 8)));
    // Su calificación en cuanto los datos están completos. La polaridad no cambia la nota: no se espera por ella.
    const r = x.checkRiven({ ...d, pol: d.pol || x.RIVEN_POLS[0] }, attrsOf(item), fam.get(item.u)), room = $('#bd-dlg [data-room="riven-rate"]');
    if (R?.D !== D) R = makeRivens({ ...raw, catalog: h.ctx().catalog }, D);
    room.hidden = !r.ok; set(room, r.ok ? gradeHtml(score(r.riven, item, R), r.riven, R, { short: true }) : '');
  }
  function saveRiven(put) {
    const c = cur(), r = x.checkRiven(dlg.draft, attrsOf(c.item), fam.get(c.item.u));
    if (!r.ok) { dlg.errs = r.errs; draw(); $('#bd-dlg [aria-invalid="true"]')?.focus(); return; }
    let id = dlg.id; if (!id) { let n = Date.now(); do id = 'r' + (n++).toString(36); while (rivenById(id)); }
    const old = saved().find(y => y?.id === id), row = { ...old, ...r.riven, id, at: Date.now() };
    store.undo.note('rivens'); store.data.rivens = old ? saved().map(y => (y === old ? row : y)) : [row, ...saved()]; store.save();
    if (h.all().some(b => b.rivens?.[id])) h.save(h.all().map(b => (b.rivens?.[id] ? core.withRiven(b, id, r.riven) : b)));   // el mismo Riven en tus otras builds
    close(); h.paint();
    if (put && !cur().b.slots.some(s => s.mod === core.RIVEN + id)) return h.put(core.RIVEN + id);
    h.toast('Riven guardado'); say('Riven guardado', lastSay());
  }
  function readPaste() {
    const r = dlg.text.trim() && ready() ? readCode(dlg.text, refs) : null; dlg.r = r;
    const fit = r?.ok && { find: u => core.findMod(core.modsOf(r.b, refs.byU), u), arcane: u => refs.arcs.get(u), colors, cap: core.capacity(r.b, r.item, h.ctx().byU), forma: core.formaCount(r.b, r.item) };
    set($('#bd-code-out'), failed ? `<p class="bd-why">${icon('warn')}<span>No se pudieron leer los datos.</span></p>` : pastePreview(r, fit || {}));
  }
  /** Guarda la build de un código con ids nuestros. */
  function keepPaste() {
    const { b } = dlg.r, ids = Object.keys(b.rivens || {}), stamp = Date.now().toString(36), to = new Map(ids.map((k, i) => [k, `c${stamp}${i}`]));
    const mine = { ...b, id: h.newId(), at: Date.now(), slots: b.slots.map(s => (core.isRiven(s.mod) ? { ...s, mod: core.RIVEN + to.get(s.mod.slice(core.RIVEN.length)) } : s)), ...(ids.length ? { rivens: Object.fromEntries(ids.map(k => [to.get(k), b.rivens[k]])) } : {}) };
    close(); h.save([mine, ...h.all()]); h.open(mine.id); h.toast('Build guardada');
  }
  const paste = async (text = '') => { show({ k: 'paste', text }); $('#bd-code').focus(); await load(); if (dlg?.k === 'paste') readPaste(); };
  const copy = (text, done) => copyText(text).then(() => h.toast(done), () => h.toast('No se pudo copiar. Selecciona el texto y usa Ctrl+C.'));
  function dialogDo(k, btn) {
    if (k === 'x') return close();
    if (k === 'rv-save' || k === 'rv-put') return saveRiven(k === 'rv-put');
    if (k === 'rv-del') {
      if (!btn.dataset.armed) { btn.dataset.armed = '1'; btn.querySelector('span').textContent = '¿Seguro? Toca otra vez'; return; }
      const { id } = dlg; store.undo.note('rivens'); store.data.rivens = saved().filter(r => r?.id !== id); store.save(); close(); h.paint(); return h.toast('Riven borrado. Las builds que lo usan lo conservan.');
    }
    if (k === 'cmp-back') { const { b } = ui.before; close(); commit({ ok: true, b: { ...b, id: cur().b.id } }, 'Tu build quedó como al abrirla.'); return h.toast('Tu build quedó como al abrirla'); }
    if (k === 'copy-code') return copy(dlg.code, 'Código copiado');
    if (k === 'copy-text') return copy(dlg.text, 'Texto copiado');
    if (k === 'paste-save') return keepPaste();
  }

  /* ---------- lo que se toca ---------- */
  /** true si el clic era de aquí. */
  function click(target, btn, keyboard) {
    const d = btn?.dataset || {};
    if (target.closest('#bd-dlg')) { if (d.dlg) dialogDo(d.dlg, btn); else if (d.rvOpen !== undefined) { openRiven(d.rvOpen || null); $('#bd-dlg .rv-mine [aria-pressed="true"]')?.focus({ preventScroll: true }); } return true; }
    if (d.paste !== undefined) { paste(d.paste ? bui.pickQ : ''); return true; }
    const c = cur(); if (!c || !btn) return false;
    const { b } = c, acts = {
      tab: () => setTab(d.tab), retry: () => load(), arcOff: () => commit({ ok: true, b: withArcane(b, ui.arc, null) }, `${t(`Arcano ${ui.arc + 1}`)}: ${t('vacío')}.`),
      arcane: () => putArcane(d.arcane), fx: () => (btn.hasAttribute('aria-disabled') ? h.toast('No funciona en esta Warframe') : putShard(d.fx)), ab: () => putAbility(d.ab),
      arc: () => { ui.arc = +d.arc; setTab('arcanes', { focus: keyboard && !target.closest('#px-h') }); }, hel: () => setTab('helminth', { focus: keyboard }),
      shard: () => { ui.shard = +d.shard; ui.tau = !!(b.shards?.[ui.shard]?.tau ?? ui.tau); setTab('shards', { focus: keyboard && !target.closest('#px-h') }); },
      arank: () => commit({ ok: true, b: withArcane(b, ui.arc, { ...b.arcanes[ui.arc], rank: +d.arank === D.arcs.get(b.arcanes[ui.arc].u).max ? null : +d.arank }) }, `Rango ${d.arank}.`),
      arcOut: () => commit({ ok: true, b: withArcane(b, +d.arcOut, null) }, 'Descartado.'),
      shardOff: () => commit({ ok: true, b: withShard(b, ui.shard, null) }, `${t(`Fragmento ${ui.shard + 1}`)}: ${t('vacío')}.`),
      shardFill: () => commit({ ok: true, b: withList(b, 'shards', Array.from({ length: 5 }, (_, i) => b.shards?.[i] || { ...b.shards[ui.shard] })) }, 'Listo.'),
      hslot: () => { ui.hslot = +d.hslot; preview(null); h.paint(); }, helOff: () => commit({ ok: true, b: without(b, 'helminth') }, 'Habilidades originales.'),
      riv: () => openRiven(b.slots.find(s => core.isRiven(s.mod))?.mod.slice(core.RIVEN.length) ?? null), rivNew: () => openRiven(),
      st: () => { ui.open.has(d.st) ? ui.open.delete(d.st) : ui.open.add(d.st); h.paint(); },
      condAll: () => commit({ ok: true, b: withCond(b, Object.fromEntries(result(b, c.item).conditions.map(y => [y.id, d.condAll === '1' ? (y.max === 1 ? true : y.on || y.max || 1) : null]))) }, d.condAll === '1' ? 'Condiciones encendidas.' : 'Condiciones apagadas.'),
    };
    if (btn.id === 'build-share') { ready() ? show({ k: 'share', named: true }) : h.toast('Los datos todavía se están cargando.'); return true; }
    if (btn.id === 'build-compare') { const other = h.all().find(o => o.id !== b.id && comparable(h.ctx().items.get(o.u), c.item)), moved = h.bare(ui.before.b) !== h.bare(b); show({ k: 'compare', a: moved || !other ? '@' : other.id, b: b.id }); return true; }
    const k = Object.keys(acts).find(y => d[y] !== undefined); if (!k) return false;
    acts[k](); return true;
  }
  function change(el) {
    const d = el.dataset, c = cur();
    if (el.closest('#bd-dlg')) {
      if (d.cmp) { dlg[d.cmp] = el.value; draw(); $(`[data-cmp="${d.cmp}"]`)?.focus(); }
      if (d.shareName !== undefined) { dlg.named = el.checked; draw(); $('[data-share-name]')?.focus(); }
      return true;
    }
    if (!c) return false;
    const n = (k, v) => commit({ ok: true, b: withCond(c.b, { [k]: v }) }, 'Listo.');
    if (d.cond) { const v = d.cond === 'faction' ? el.value : +el.value; n(d.cond, d.cond === 'combo' && v === 1 ? null : v); return true; }
    if (d.condOn !== undefined) { n(d.condOn, !el.checked ? null : d.max === '1' ? true : +d.max || 1); return true; }
    if (d.condN !== undefined) { const top = +el.max || 999; n(d.condN, Math.min(top, Math.max(0, Math.round(+el.value) || 0))); return true; }
    if (d.frame !== undefined) { commit({ ok: true, b: el.value ? { ...c.b, frame: el.value } : without(c.b, 'frame') }, 'Listo.'); return true; }
    if (d.mode !== undefined) { ui.mode = +el.value; last = []; h.paint(); return true; }
    if (d.tau !== undefined) { ui.tau = el.checked; const s = c.b.shards?.[ui.shard]; if (s) commit({ ok: true, b: withShard(c.b, ui.shard, { ...s, tau: ui.tau }) }, ui.tau ? 'Tauforged.' : 'Normal.'); else h.paint(); return true; }
    return false;
  }
  let qTimer;
  function input(el) {
    if (el.id === 'px-q') { ui.q = el.value; clearTimeout(qTimer); qTimer = setTimeout(() => { const c = cur(); if (c) { preview(null); paintPane(c); $('#px-b').scrollTop = 0; } }, 90); return true; }
    if (el.id === 'bd-code') { dlg.text = el.value; readPaste(); return true; }
    const k = el.dataset.rv; if (!k || dlg?.k !== 'riven') return false;
    const d = dlg.draft, n = k.match(/^([kv])(\d)$/);
    if (n) { const row = n[2] === '3' ? d.neg : d.pos[n[2]]; row[n[1]] = el.value; if (n[1] === 'k') { const a = attrsOf(cur().item).find(y => y.slug === el.value); el.parentElement.querySelector('.rv-u').textContent = a ? { percent: '%', multiply: '×', m: 'm', s: 's' }[a.unit] || '' : ''; } }
    else d[k] = k === 'rank' ? +el.value : el.value;
    rivenCard(); return true;
  }
  /** Flechas entre pestañas y entre lo que se puede elegir; Esc vuelve a los mods. */
  function key(e, el) {
    if (el.closest('#bd-dlg')) return e.key === 'Escape' ? 'pass' : 'dialog';
    const arrow = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (el.dataset.tab) { const all = $$('#bd-tabs [data-tab]'), i = all.indexOf(el), to = arrow ? all[(i + arrow + all.length) % all.length] : { Home: all[0], End: all.at(-1) }[e.key]; if (!to) return false; const k = to.dataset.tab; setTab(k); $(`#bd-t-${k}`)?.focus(); return true; }
    if (e.key !== 'Escape' && el.dataset.pv !== undefined && !el.dataset.mod) return roam(e, pvs(), el, () => (ui.tab === 'shards' ? $('#px-h button') : $('#px-q')).focus());
    if (el.id === 'px-q' && e.key === 'ArrowDown') { pvs()[0]?.focus(); return true; }
    if (e.key === 'Escape' && ui.tab !== 'mods' && el.closest('#bd-px, #bd-tabs, .bd-room[data-room="stats"]') && !(el.id === 'px-q' && el.value)) { const k = ui.tab; setTab('mods'); ($(k === 'arcanes' ? `[data-fk="arc:${ui.arc}"]` : k === 'shards' ? `[data-fk="shard:${ui.shard}"]` : k === 'helminth' ? '[data-fk="hel"]' : '#bd-t-mods'))?.focus({ preventScroll: true }); return true; }
    return false;
  }
  function roam(e, all, el, up) {
    const i = all.indexOf(el), y = el.offsetTop, near = d => all.filter(o => (d > 0 ? o.offsetTop > y : o.offsetTop < y) ).sort((p, q) => Math.abs(p.offsetTop - y) - Math.abs(q.offsetTop - y) || Math.abs(p.offsetLeft - el.offsetLeft) - Math.abs(q.offsetLeft - el.offsetLeft))[0];
    const to = { ArrowRight: () => all[i + 1], ArrowLeft: () => all[i - 1], ArrowDown: () => near(1), ArrowUp: () => near(-1), Home: () => all[0], End: () => all.at(-1) }[e.key]; if (!to) return false;
    const go = to(); if (!go) { if (e.key === 'ArrowUp') up(); return true; }
    for (const o of all) o.tabIndex = o === go ? 0 : -1;
    go.focus(); return true;
  }
  /** La carta grande de un arcano o de una habilidad, con lo que cambiaría. */
  function peek(el) {
    const d = el.dataset, c = cur(), chg = d.pv !== undefined ? deltas(el) : null, more = chg ? x.diffList(chg.list) : '';
    const y = d.arc !== undefined && !d.pv ? arcsOf(c)[d.arc] : null, a = y ? y.a : D?.arcs.get(d.arcane), ab = D && (d.ab !== undefined ? raw.helminth.abilities.find(o => o.n === d.ab) : null);
    if (a) { const k = y ? y.rank : a.max; return x.bigInfo({ rar: rarityKey(a.rarity) || '', img: a.img, ico: 'arcanes', name: a.n, text: x.arcaneText(a, k), textEn: true, foot: `${rarity(a.rarity)}<span class="bm-rk">Rango ${k} de ${a.max}</span>`, more }); }
    if (ab) return x.bigInfo({ img: imgs.get(ab.n), ico: 'refresh', name: ab.n, sub: ab.w ? `<span>De</span> <span data-no-tr>${esc(ab.w)}</span>` : '<span>Propia de Helminth</span>', foot: c ? x.priceHtml(ab, whoOf(c.item)) : '',
      text: [...ab.vals.map(v => [v, v.sub === undefined ? v.v : v.sub]).filter(([, n]) => n != null).map(([v, n]) => `${lang === 'en' ? v.en || v.n : v.n}: ${n}${v.u ? '\u00a0' + v.u : ''}`), ab.miss && `${t('Faltan valores:')} ${lang === 'en' ? ab.missEn : ab.miss}`, lang === 'en' ? ab.noteEn : ab.note].filter(Boolean).join(' · '), more });
    return '';
  }

  return {
    ui, load, ready, view, with: ready4, rivensOf, rivenFx, openRiven, preview, hover, deltas, peek, click, change, input, key, setTab, lastSay, close, DLG, roam,
    get modstats() { return raw?.modstats; }, get dialog() { return !!$('#bd-dlg')?.open; },
    /** Si el botón con el foco ya no existe (quitaste lo que tenía), el hueco al que pertenecía. */
    heir(key) {
      const k = key.match(/data-fk="([\w-]+)"/)?.[1], one = s => $(`[data-fk="${s}"]`);
      return { 'arc-off': () => one(`arcp:${ui.arc}`) || one(`arc:${ui.arc}`), 'shard-off': () => one(`shardp:${ui.shard}`), 'shard-fill': () => one(`shardp:${ui.shard}`), 'hel-off': () => one(`hs:${ui.hslot ?? 0}`) }[k]?.() || null;
    },
    /** Al abrir una build: se recuerda cómo estaba, para comparar. */
    opened(b) { Object.assign(ui, { id: b.id, tab: 'mods', arc: 0, shard: 0, tau: false, hslot: null, q: '', mode: null, before: { id: b.id, b } }); ui.open.clear(); seen = null; last = []; pv = null; },
    paint(c) { if (ui.id !== c.b.id) this.opened(c.b); ready(); pv = null; paintTiles(c); paintPane(c); paintStats(c); },
    diffsHtml: el => { const y = deltas(el); return y ? x.diffList(y.list) : ''; },
  };
}
