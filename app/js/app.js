import './errors.js';
import './images.js';
import { watchGame } from './game.js';
import { THEMES, FX, applyLook, fxChange, lessMotion, DEFAULT_LOOK } from './themes.js';
import { bindLook, paintIcons } from './look.js';
import { icon } from './icons.js';
import { stat, bar, emptyState } from './look.js';
import { catIcon, eraIcon, ring, runClocks } from './art.js';
import { indexWorld } from './world.js';
import { store } from './store.js';
import { notify, askNotifyPermission, copyText, openMarket } from './net.js';
import { world, loadWorld, renderWorld } from './world.js';
import { offline } from './world.js';
import { useSaved } from './world.js';
import { span } from './plan-core.js';
import { setZoom } from './net.js';
import { indexReview, bindReview } from './review.js';
import { runReview } from './review.js';
import { fullReport } from './trial.js';
import { slugFor, priceOf, marketUrl } from './market.js';
import { renderMarket, bindMarket, openItem, toggleWatch, isWatched, resetTradeIndex } from './trade.js';
import { masteryPoints, rankFromXp, xpForRank, rankName, itemRank, maxRank } from './mastery.js';
import { loadCatalog, checkForUpdate, localizeCatalog, hay } from './catalog.js';
import { rui, indexRelics, renderRelics, relicByName } from './relics.js';
import { renderShopping, shoppingText, markResource } from './shopping.js';
import { bui, indexBuilds, renderBuilds, newBuild, updateBuild, deleteBuild, duplicateBuild, getBuild } from './builds.js';
import { resetOcrIndex } from './ocr-match.js';
import { reader, startReader, stopReader, scanScreen, scanMission, renderSeen, seen, sureReward, obviousPick, openRewardPicker, searchRewards, recordReward, undoReward, renderHistory, rewardNotify, resetRewardIndex, mission, rehearse, endRehearsal } from './relics-rewards.js';
import { locale, startI18n, LANGS, lang, setLang } from './i18n.js';
import { renderHome } from './home.js';
import { indexCollect, bindCollect, openCollect } from './collect-ui.js';
import { renderRoutine, bindRoutine, pending, markDone } from './routine.js';
import { indexNext, renderNext, bindNext, howFor } from './next.js';
import { renderTrial, bindTrial } from './trial.js';
import { indexAccount, renderAccount, bindAccount, account, startLogin } from './account.js';
import { diary } from './diary.js';
import { indexAlarms, startAlarms, checkAlarms, renderAlarms, bindAlarms } from './alarms.js';
import { indexFinder, bindFinder, openFinder } from './finder.js';
import { bindWindow } from './window.js';
import { indexMini, bindMini, toggleMini, isMini, renderMini } from './mini.js';
import { indexSession, bindSession, renderSession } from './session.js';
import { toggleItem, newPlan } from './session.js';
import { indexProgress, bindProgress, renderProgress, track } from './progress.js';
import { pauseAlarms, alarmsPaused } from './alarms.js';
import { offerRecovery } from './backup.js';
import { useBackup } from './backup.js';
import { ask } from './ask.js';
import { autoBackup, restoreBackup, renderBackups, openBackupFolder } from './backup.js';

const IMG = 'https://cdn.warframestat.us/img/';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ST_LABEL = { owned: 'Lo tengo', building: 'Haciendo', want: 'Me falta', none: 'Sin marcar' };

let catalog = { categories: {}, items: [] };
let byId = new Map();
const ui = { view: 'home', cat: 'all', q: '', status: 'all', sort: 'name', prime: false, open: null, multi: null, anchor: null };   // multi: Set de elegidos, o null si está apagado

/* ---------- utilidades ---------- */
function img(name, cls = '') {
  return name ? `<img class="${cls}" src="${IMG}${encodeURIComponent(name)}" alt="" loading="lazy" decoding="async">` : '';
}
function fmtDuration(sec) {
  if (sec <= 0) return 'Listo';
  const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = Math.floor(sec % 60);
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
const fmtNum = n => n.toLocaleString(locale());
let toastTimer;
function toast(msg, noUndo) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  // Si acabas de marcar algo, el aviso trae un botón para deshacerlo.
  const can = !noUndo && Date.now() - (store.undo.last()?.t || 0) < 400;
  t.classList.toggle('act', can);
  if (can) { const b = document.createElement('button'); b.className = 'link'; b.textContent = 'Deshacer'; b.onclick = doUndo; t.append(b); }
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show', 'act'), can ? 5000 : 2200);
}
function doUndo() {
  const g = store.undoLast();
  if (!g) return toast('No hay nada que deshacer');
  const has = box => g.ops.filter(o => o.box === box).map(o => o.key), names = [...new Set(has('items').map(u => byId.get(u)?.n).filter(Boolean))];
  const what = names.length === 1 ? names[0] : names.length ? 'varios objetos' : has('relics')[0] || (has('routine').length ? 'tu Rutina' : has('favs').length ? 'tus favoritos' : 'lo último');
  refresh(); renderRoutineBadge(); renderMulti(); renderMini();
  toast(`Deshecho: ${what}`, true);
}

/* ---------- carga ---------- */
function useCatalog(c) {
  // Copias internas del juego (el Grimorio del doble): no se consiguen y contarían dos veces en tu maestría.
  c.items = c.items.filter(i => !/Doppelganger/.test(i.u));
  catalog = c;
  byId = new Map(catalog.items.map(i => [i.u, i]));
  indexRelics(catalog);
  indexWorld(catalog);
  indexCollect(catalog);
  indexBuilds(catalog);
  indexAlarms(catalog);
  indexFinder(catalog);
  indexSession(catalog);
  indexProgress(catalog);
  indexReview(catalog);
  indexAccount(catalog);
  indexMini(catalog);
  resetTradeIndex();
  resetRewardIndex(); resetOcrIndex();
  indexNext(catalog).then(() => { if (ui.view === 'next') renderNext($('#next')); if (ui.view === 'home') paintHome(); });
}
async function load() { useCatalog(await localizeCatalog(await loadCatalog())); }

/* ---------- arsenal ---------- */
function renderCats() {
  const counts = {};
  for (const i of catalog.items) counts[i.c] = (counts[i.c] || 0) + 1;
  const cats = [['all', 'Todo', catalog.items.length], ...Object.entries(catalog.categories)
    .filter(([id], idx, arr) => arr.findIndex(a => a[0] === id) === idx).map(([id, label]) => [id, label, counts[id] || 0])];
  $('#cats').innerHTML = cats.map(([id, label, n]) =>
    `<button class="chip ${ui.cat === id ? 'active' : ''}" data-cat="${id}">${catIcon(id)}${esc(label)} <small>${n}</small></button>`).join('');
}

function filtered() {
  const q = ui.q.trim().toLowerCase();
  let list = catalog.items.filter(i =>
    (ui.cat === 'all' || i.c === ui.cat) &&
    (!ui.prime || i.prime) &&
    (!q || hay(i).includes(q) || (i.t || '').toLowerCase().includes(q) || store.note(i.u).toLowerCase().includes(q)) &&
    (ui.status === 'all' || store.status(i.u) === ui.status || (ui.status === 'note' && !!store.note(i.u))
      || (ui.status === 'fav' && store.isFav(i.u))
    ));
  if (ui.sort === 'new') list = [...list].sort((a, b) => (b.rel || '').localeCompare(a.rel || ''));
  else if (ui.sort === 'mr') list = [...list].sort((a, b) => b.mr - a.mr || a.n.localeCompare(b.n));
  else list = [...list].sort((a, b) => a.n.localeCompare(b.n));
  return list;
}

/** Tu rango en este objeto, si tu perfil lo trae: «Rango 12» o «Dominado». */
function rankLabel(i) {
  const x = account()?.xp?.[i.u];
  if (!x) return '';
  const r = itemRank(i, x);
  return r >= maxRank(i) ? 'Dominado' : rankName(r);
}
const ST_ICON = { owned: 'check', building: 'foundry', want: 'goals' };
/** Cuántas piezas llevas y, si está en la fundición, su tiempo: [inicio, fin]. */
function advance(i, s = store.get(i.u)) {
  const n = i.parts?.length || 0, got = (i.parts || []).filter(p => s.parts?.[p.u]).length;
  const clock = s.st === 'building' && s.end ? [s.start || s.end - (i.bt || 0) * 1000, s.end] : null;
  return { n, got, v: n ? got / n : 0, clock };
}
function cardHtml(i) {
  const st = store.status(i.u), rl = rankLabel(i), a = st === 'want' ? advance(i) : null;
  const sel = ui.multi?.has(i.u);
  return `<article class="card${sel ? ' sel' : ''}" role="button" ${ui.multi ? `aria-pressed="${!!sel}"` : ''} tabindex="0" aria-label="${esc(i.n)}, ${ST_LABEL[st]}" data-u="${esc(i.u)}" data-st="${st}" data-c="${esc(i.c)}"${i.prime ? ' data-prime' : ''} title="${esc(i.n)} — ${ST_LABEL[st]}">
    <div class="card-img">${img(i.img)}
      ${i.prime ? '<span class="tag prime">Prime</span>' : ''}
      ${store.note(i.u) || store.isFav(i.u) ? `<span class="c-marks">${store.note(i.u) ? `<span class="c-mark note" title="Tiene nota">${icon('note')}</span>` : ''}${store.isFav(i.u) ? `<span class="c-mark" title="Favorito">${icon('star-on')}</span>` : ''}</span>` : ''}
      ${ST_ICON[st] ? `<span class="c-st" data-st="${st}">${icon(ST_ICON[st])}<span>${ST_LABEL[st]}</span>${a?.n ? `<small>${a.got}/${a.n}</small>` : ''}</span>` : ''}</div>
    <div class="card-body"><div class="card-name">${esc(i.n)}</div><div class="card-type">${catIcon(i.c)}${esc(i.t || '')}${i.vault ? ' · En la bóveda' : ''}${rl ? `<span> · </span><span class="${rl === 'Dominado' ? 'c-done' : ''}">${rl}</span>` : ''}</div></div>
  </article>`;
}

function renderGrid() {
  const list = filtered();
  $('#grid').innerHTML = list.map(cardHtml).join('');
  $('#grid-empty').hidden = list.length > 0;
  const scope = catalog.items.filter(i => ui.cat === 'all' || i.c === ui.cat);
  const owned = scope.filter(i => store.status(i.u) === 'owned').length;
  $('#cat-bar').style.width = (scope.length ? owned / scope.length * 100 : 0) + '%';
  $('#cat-num').textContent = `${owned} de ${scope.length} en tu colección · mostrando ${list.length}`;
}

/* ---------- marcar varios ---------- */
function renderMulti() {
  const on = !!ui.multi, n = ui.multi?.size || 0;
  $('#multi').hidden = !on;
  $('#multi-on').setAttribute('aria-pressed', on);
  $('#multi-n').textContent = !n ? 'Toca los que quieras marcar' : n === 1 ? '1 elegido' : `${n} elegidos`;
  $('#multi-undo').hidden = !store.lastBulk();
  document.querySelectorAll('[data-multi]').forEach(b => { b.disabled = !n; });
}
function setMulti(on) { ui.multi = on ? new Set() : null; ui.anchor = null; closeDrawer(); renderGrid(); renderMulti(); }
function paintSel() {
  for (const c of document.querySelectorAll('#grid .card')) { const s = ui.multi.has(c.dataset.u); c.classList.toggle('sel', s); c.setAttribute('aria-pressed', s); }
  renderMulti();
}
// Con Mayús se elige todo lo que hay entre el anterior y este.
function pick(u, range) {
  const turnOn = !ui.multi.has(u);
  let us = [u];
  if (range && ui.anchor) {
    const list = filtered().map(i => i.u), a = list.indexOf(ui.anchor), b = list.indexOf(u);
    if (a >= 0 && b >= 0) us = list.slice(Math.min(a, b), Math.max(a, b) + 1);
  }
  for (const x of us) if (turnOn || range) ui.multi.add(x); else ui.multi.delete(x);
  ui.anchor = u; paintSel();
}
const openOrPick = (el, range) => { if (ui.multi && el.closest('#grid')) pick(el.dataset.u, range); else openDrawer(el.dataset.u); };

function renderTotals() {
  const total = catalog.items.length;
  let owned = 0, goals = 0, building = 0;
  for (const i of catalog.items) {
    const st = store.status(i.u);
    if (st === 'owned') owned++;
    if (st === 'want' || st === 'building') goals++;
    if (st === 'building') building++;
  }
  const real = account()?.mr;   // tu rango de verdad, si conectaste tu cuenta
  $('#mr-label').textContent = real != null ? 'Tu maestría' : 'Maestría por tu equipo';
  $('#mr-bar').parentElement.hidden = real != null;
  if (real != null) {
    $('#mr-rank').textContent = rankName(real);
    $('#mr-num').textContent = 'Según tu perfil de Warframe';
  } else {
    let xp = 0;
    for (const i of catalog.items) if (store.status(i.u) === 'owned') xp += masteryPoints(i);
    const r = rankFromXp(xp), lo = xpForRank(r), hi = xpForRank(r + 1);
    $('#mr-rank').textContent = rankName(r);
    $('#mr-bar').style.width = ((xp - lo) / (hi - lo) * 100) + '%';
    $('#mr-num').textContent = `${fmtNum(xp)} de ${fmtNum(hi)} para ${rankName(r + 1)}`;
  }
  $('#total-bar').style.width = (owned / total * 100) + '%';
  $('#total-num').textContent = `${owned} de ${total} · ${Math.round(owned / total * 100)} %`;
  $('#badge-goals').textContent = goals || '';
  $('#badge-foundry').textContent = building || '';
  renderRoutineBadge();
}

// Lo que falta hoy en tu Rutina.
function renderRoutineBadge() { $('#badge-routine').textContent = pending().day.length || ''; }

/* ---------- ficha de detalle ---------- */
function dropsHtml(d) {
  if (!d?.length) return '';
  // Reliquias que se consiguen hoy primero; como máximo 5 lugares.
  const avail = x => { const r = relicByName(x.l.replace(/ Relic$/, '')); return r ? (r.v ? 1 : 0) : 0; };
  d = [...d].sort((a, b) => avail(a) - avail(b) || b.c - a.c).slice(0, 5);
  return `<div class="drops"><ul>${d.map(x => {
    const rel = relicByName(x.l.replace(/ Relic$/, ''));
    const extra = rel ? (rel.v ? ' <span class="tag vault">bóveda</span>' : ' <span class="tag avail">se consigue</span>')
      + (store.relicCount(rel.n) ? ` <span class="tag meta">tienes ${store.relicCount(rel.n)}</span>` : '') : '';
    return `<li>${rel ? eraIcon(rel.e) : ''}<span>${esc(x.l)} <em>${x.c} %</em>${extra}</span></li>`;
  }).join('')}</ul></div>`;
}

function openDrawer(u) {
  const i = byId.get(u); if (!i) return;
  ui.open = u;
  const s = store.get(u);
  const st = s.st || 'none';
  const parts = i.parts || [];
  const got = parts.filter(p => s.parts?.[p.u]).length;
  const building = st === 'building' && s.end, a = advance(i, s), fav = store.isFav(u);
  $('#drawer-body').innerHTML = `
    <div class="d-cover" data-c="${esc(i.c)}"${i.prime ? ' data-prime' : ''}>
      <div class="d-hero">${img(i.img)}</div>
      <div class="d-cap"><h2 class="d-name">${esc(i.n)}</h2>
        <div class="d-tags">
          ${i.prime ? '<span class="tag prime">Prime</span>' : ''}
          <span class="tag vault">${catIcon(i.c)}${esc(catalog.categories[i.c] || i.c)}</span>
          ${i.t && i.t !== 'Warframe' ? `<span class="tag vault">${esc(i.t)}</span>` : ''}
          ${i.vault ? `<span class="tag vault">${icon('lock')}En la bóveda</span>` : ''}
        </div></div>
    </div>
    <div class="status">
      ${['owned', 'building', 'want'].map(k => `<button class="st-btn ${st === k ? 'on' : ''}" data-st="${k}" aria-pressed="${st === k}">${icon(ST_ICON[k])}<span>${ST_LABEL[k]}</span></button>`).join('')}
    </div>
    ${building ? `<div class="d-fnd">${ring(0, { clock: a.clock, label: 'Avance en la fundición', html: '<b data-pc></b>' })}
      <div><b class="timer ${s.end <= Date.now() ? 'done' : ''}" data-end="${s.end}">${fmtDuration((s.end - Date.now()) / 1000)}</b><span>Termina ${new Date(s.end).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="field-row"><button class="btn" data-act="claim">Ya lo reclamé</button><button class="btn ghost" data-act="cancel">Cancelar</button></div></div>`
      : (st !== 'owned' && i.bt ? `<button class="btn alt wide d-start" data-act="start">${icon('foundry')}<span>Empezar en fundición</span></button>` : '')}
    <p class="d-desc">${esc(i.desc)}</p>
    <button class="btn small ghost d-fav" data-fav aria-pressed="${fav}">${icon(fav ? 'star-on' : 'star')}<span>Favorito</span></button>
    ${st !== 'owned' && howFor(u) ? `<p class="d-how"><b>Cómo se consigue</b>${howFor(u)}</p>` : ''}
    <div class="price" id="price" data-u="${esc(i.u)}"><span class="wcard-s">Buscando precio en warframe.market…</span></div>
    <label class="d-note"><span>Tu nota</span><textarea id="d-note" rows="2" maxlength="500" placeholder="Ej. Le falta Forma. Lo cambio por otro.">${esc(store.note(u))}</textarea></label>
    <div class="stats">
      ${account()?.xp?.[u] ? `<div class="stat">${icon('progress')}<b>${itemRank(i, account().xp[u])} / ${maxRank(i)}</b><span>Tu rango</span></div>` : ''}
      <div class="stat">${icon('account')}<b>${i.mr}</b><span>Maestría req.</span></div>
      <div class="stat">${icon('foundry')}<b>${i.bt ? fmtDuration(i.bt) : '—'}</b><span>Fundición</span></div>
      <div class="stat">${icon('credits')}<b>${i.bp ? fmtNum(i.bp) : '—'}</b><span>Créditos</span></div>
    </div>
    ${parts.length ? `<div class="d-need"><h2>Qué necesita · ${got} de ${parts.length}</h2>${bar(a.v, 'Piezas que ya tienes')}</div>
    <div class="parts">${parts.map(p => `
      <label class="part ${s.parts?.[p.u] ? 'got' : ''}">
        <input type="checkbox" data-part="${esc(p.u)}" ${s.parts?.[p.u] ? 'checked' : ''}>
        <span class="p-pic">${img(p.img)}</span>
        <div><span class="part-name">${esc(p.n)}</span><span class="part-qty">×${p.q}</span><span class="part-price" data-pu="${esc(p.u)}" data-pn="${esc(p.efn)}"></span>${dropsHtml(p.d)}</div>
      </label>`).join('')}</div>` : ''}
    ${i.d?.length ? `<h2>Dónde se consigue</h2>${dropsHtml(i.d)}` : ''}
  `;
  $('#drawer').classList.add('open');
  runClocks($('#drawer-body'));
  loadPrices(i);
  $('#drawer').setAttribute('aria-hidden', 'false');
}

const watchText = slug => `${icon(isWatched(slug) ? 'star-on' : 'star')}<span>${isWatched(slug) ? 'Siguiendo precio' : 'Seguir precio'}</span>`;
const watchBtn = slug => `<button class="btn small ghost" data-dwatch="${esc(slug)}">${watchText(slug)}</button>`;

// Precios: el del objeto (o su set) y el de cada pieza que se pueda comerciar. Si cierras la ficha, lo que falte ya no se pide.
async function loadPrices(i) {
  const box = $('#price');
  const stillOpen = () => ui.open === i.u && document.body.contains(box);
  let slug = null;
  const foot = () => `<a href="${esc(marketUrl(slug))}" data-wfm="${esc(slug)}" target="_blank" rel="noopener">Ver en warframe.market ↗</a><button class="btn small ghost" data-dmarket="${esc(slug)}">Ver vendedores</button>${watchBtn(slug)}`;
  try {
    slug = await slugFor(i.u, i.en || i.n);
    if (!stillOpen()) return;
    if (!slug) { box.innerHTML = '<span class="wcard-s">No se comercia en warframe.market.</span>'; }
    else {
      const p = await priceOf(slug, false, stillOpen);
      if (!stillOpen()) return;
      box.innerHTML = p.sell != null
        ? `<span><span class="plat"></span><b>${p.sell}</b> pl</span><span class="wcard-s">venta más baja en línea${p.buy != null ? ` · compran a ${p.buy}` : ''}</span>${foot()}`
        : `<span class="wcard-s">Nadie lo vende en línea ahora.</span>${foot()}`;
    }
    for (const el of box.parentElement.querySelectorAll('.part-price[data-pu]')) {
      const ps = await slugFor(el.dataset.pu, el.dataset.pn);
      if (!stillOpen()) return;
      if (!ps) continue;
      const pp = await priceOf(ps, false, stillOpen);
      if (stillOpen() && pp.sell != null) el.textContent = pp.sell + ' pl';
    }
  } catch (e) {
    if (!stillOpen()) return;
    if (!slug || !box.querySelector('b')) box.innerHTML = `<span class="wcard-s">No se pudo consultar warframe.market ahora.</span>${slug ? foot() : ''}`;
  }
}

function closeDrawer() {
  ui.open = null;
  $('#drawer').classList.remove('open');
  $('#drawer').setAttribute('aria-hidden', 'true');
}

// Pestañas de Inicio: Hoy, Tu sesión y Tu avance.
let homeTab = 'home';
function paintHome() {
  if (homeTab === 'home') renderHome($('#home'), catalog);
  if (homeTab === 'session') renderSession($('#session'));
  if (homeTab === 'progress') renderProgress($('#progress'));
}
function showHome(tab) {
  homeTab = tab;
  document.querySelectorAll('[data-htab]').forEach(b => { const on = b.dataset.htab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); $('#' + b.dataset.htab).hidden = !on; });
  if (ui.view === 'home') paintHome(); else document.querySelector('.nav-btn[data-view="home"]').click();
}
function refresh() {
  track();
  renderTotals();
  if (ui.view === 'home') paintHome();
  if (ui.view === 'routine') renderRoutine($('#routine'));
  if (ui.view === 'next') renderNext($('#next'));
  if (ui.view === 'trial') renderTrial($('#trial'));
  if (ui.view === 'account') renderAccount($('#account'));
  if (ui.view === 'arsenal') renderGrid();
  if (ui.view === 'goals') renderGoals();
  if (ui.view === 'foundry') renderFoundry();
  if (ui.view === 'world') { renderWorld($('#world')); renderAlarms($('#alarms')); }
  if (ui.view === 'relics') renderRelics($('#relics'));
  if (ui.view === 'builds') renderBuilds($('#builds'));
  if (ui.view === 'settings') renderBackups($('#backups'));
  if (ui.view === 'market') renderMarket($('#market'), catalog);
  if (ui.open && document.activeElement?.id !== 'd-note') openDrawer(ui.open);   // no te interrumpe si estás escribiendo
}

/* ---------- metas y fundición ---------- */
function rowHtml(i, right, sub, more = '') {
  return `<div class="row big" role="button" tabindex="0" aria-label="${esc(i.n)}" data-u="${esc(i.u)}" data-c="${esc(i.c)}"${i.prime ? ' data-prime' : ''}><span class="g-pic">${img(i.img)}</span><div class="g-mid"><div class="row-name">${esc(i.n)}</div><div class="row-sub">${catIcon(i.c)}${sub}</div>${more}</div><div class="row-right">${right}</div></div>`;
}
/** Las piezas como miniaturas: con palomita las que ya juntaste. */
const partPics = (i, s) => (i.parts.length ? `<div class="g-parts">${i.parts.slice(0, 9).map(p => { const has = !!s.parts?.[p.u]; return `<span class="g-part${has ? ' got' : ''}" title="${esc(p.n)}${has ? ' — Ya la tienes' : ''}">${img(p.img)}${has ? icon('check') : ''}</span>`; }).join('')}</div>` : '');
const timeRing = (clock, end) => `${ring(0, { clock, label: 'Avance en la fundición', html: '<b data-pc></b>' })}<div class="timer ${end <= Date.now() ? 'done' : ''}" data-end="${end}">${fmtDuration((end - Date.now()) / 1000)}</div>`;

function renderGoals() {
  const list = catalog.items.filter(i => ['want', 'building'].includes(store.status(i.u)));
  // Lo que está en la fundición ya gastó sus piezas: ahí cuenta el tiempo.
  const all = list.map(i => ({ i, s: store.get(i.u) })).map(x => ({ ...x, a: advance(x.i, x.s) })), want = all.filter(x => x.s.st === 'want' && x.a.n);
  const sum = k => want.reduce((t, x) => t + x.a[k], 0);
  $('#goals').innerHTML = list.length ? `<div class="g-sum">${stat({ ico: 'goals', value: list.length, label: list.length === 1 ? 'meta' : 'metas' })}${want.length ? stat({ ico: 'check', value: `${sum('got')} / ${sum('n')}`, label: 'piezas juntadas' }) + stat({ ico: 'forma', value: want.filter(x => x.a.got === x.a.n).length, label: 'con todas sus piezas' }) : ''}${stat({ ico: 'foundry', value: list.length - all.filter(x => x.s.st === 'want').length, label: 'en la fundición' })}</div>
    <div class="list g-grid">${all.map(({ i, s, a }) => rowHtml(i,
    a.clock ? timeRing(a.clock, s.end) : a.n ? `${ring(a.v, { html: `<b>${a.got}/${a.n}</b>`, label: 'Piezas que ya tienes' })}<div class="row-sub">${a.got} de ${a.n} piezas</div>` : '',
    `${ST_LABEL[s.st]} · ${esc(catalog.categories[i.c])}${a.clock && a.got ? ` · ${a.got} de ${a.n} piezas` : ''}`, s.st === 'want' ? partPics(i, s) : '')).join('')}</div>`
    : emptyState({ title: 'Aún no tienes metas', text: 'Abre cualquier objeto del Arsenal y márcalo como «Me falta».' });
  runClocks($('#goals'));
  renderShopping($('#shopping'), catalog);
  renderHistory($('#history'));
  const copy = $('#shop-copy');
  if (copy) copy.addEventListener('click', async () => {
    try { await copyText(shoppingText(catalog)); copy.textContent = '¡Copiada!'; toast('Lista copiada. Pégala donde quieras.'); }
    catch (err) { copy.textContent = 'No se pudo copiar'; copy.title = String(err); toast('No se pudo copiar la lista: ' + err); }
    setTimeout(() => { copy.textContent = 'Copiar la lista'; }, 2500);
  });
}

function renderFoundry() {
  const list = catalog.items.filter(i => store.status(i.u) === 'building' && store.get(i.u).end)
    .sort((a, b) => store.get(a.u).end - store.get(b.u).end);
  $('#foundry').innerHTML = list.length ? `<div class="list g-grid">${list.map(i => {
    const { clock } = advance(i), end = clock[1];
    return rowHtml(i, timeRing(clock, end), `Termina ${new Date(end).toLocaleString(locale(), { weekday: 'long', hour: '2-digit', minute: '2-digit' })}`);
  }).join('')}</div>` : emptyState({ title: 'No hay nada en la fundición', text: 'Cuando empieces algo en el juego, abre su ficha y toca «Empezar en fundición».' });
  runClocks($('#foundry'));
}

// Cronómetros: se actualizan cada segundo y avisan cuando algo termina.
const notified = new Set();
let worldExpired = false, lastWorldPaint = 0, lastTick = Date.now();
function tick() {
  if (!document.hidden) runClocks();
  for (const el of document.querySelectorAll('.timer[data-end]')) {
    const left = (Number(el.dataset.end) - Date.now()) / 1000;
    el.textContent = left <= 0 && 'world' in el.dataset ? 'cambiando…' : fmtDuration(left);
    el.classList.toggle('done', left <= 0);
    if (left <= 0 && 'world' in el.dataset) worldExpired = true;
  }
  // Un ciclo o fisura terminó: recarga el mundo (como mucho una vez por minuto).
  if (worldExpired && Date.now() - lastWorldPaint > 10000) {
    worldExpired = false; lastWorldPaint = Date.now();
    if (Date.now() - Math.max(world.at, world.tried) > 60000) loadWorld().then(worldViews); else worldViews();   // los ciclos se recalculan al pintar
  }
  for (const [u, s] of Object.entries(store.data.items)) {
    if (s.st === 'building' && s.end && s.end <= Date.now() && !notified.has(u)) {
      notified.add(u);
      const name = byId.get(u)?.n || 'Un objeto';
      if (s.end > lastTick) {   // terminó desde la última vuelta (aunque la PC haya estado dormida), no antes de abrir
        toast(`${name} está listo en la fundición`);
        notify('Alfa Fang', `${name} está listo en la fundición`);
      }
    }
  }
  lastTick = Date.now();
}

/* ---------- apariencia ---------- */
function renderThemes() {
  const look = store.data.look;
  $('#themes').innerHTML = THEMES.map(t => `
    <button class="theme ${look.theme === t.id ? 'active' : ''}" data-theme="${t.id}" aria-pressed="${look.theme === t.id}">
      <div class="theme-prev" style="--p-bg:${t.bg};--p-bg2:${t.bg2};--p-a:${t.accent};--p-a2:${t.accent2};--p-line:${t.border}">
        ${[t.accent, t.accent2, t.surface2].map((c, k) => `<i style="--k:${k};--p-c:${c}"></i>`).join('')}
      </div>
      <div class="theme-meta"><div class="theme-name">${esc(t.name)}${look.theme === t.id ? icon('check') : ''}</div><div class="theme-desc">${esc(t.desc)}</div></div>
    </button>`).join('');
  const { accent, accent2, fx } = applyLook(look);
  $('#c-accent').value = accent; $('#c-accent2').value = accent2;
  $('#c-glow').value = look.glow; $('#c-radius').value = look.radius; $('#c-card').value = look.card;
  $('#c-stars').checked = look.stars; $('#c-fx').value = fx;
  $('#c-fx-note').textContent = !look.fx && look.motion && lessMotion() ? 'Windows pide menos movimiento, por eso empieza apagado. Aquí puedes cambiarlo.' : FX[fx][1];
  $('#c-zoom').value = look.zoom; $('#c-contrast').checked = look.contrast;
}

const ZOOMS = [100, 110, 125, 140];
function zoomTo(pct) { setLook({ zoom: pct }); setZoom(pct); }
/** step: 1 agranda, -1 achica, 0 vuelve a la normal. */
function zoomBy(step) {
  const k = Math.max(0, ZOOMS.indexOf(store.data.look.zoom)), z = step ? ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, k + step))] : 100;
  zoomTo(z); toast(`Letra al ${z} %`, true);
}
function setLook(change) { store.setLook(change); renderThemes(); }

/* ---------- eventos ---------- */
function bind() {
  const langSel = $('#lang');
  langSel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${v}</option>`).join('');
  langSel.addEventListener('change', () => setLang(langSel.value));
  // Bienvenida
  const wl = $('#welcome-lang');
  wl.innerHTML = langSel.innerHTML;
  wl.value = lang;
  wl.addEventListener('change', () => setLang(wl.value));
  const closeWelcome = view => { store.setSetting('welcomed', true); $('#welcome').close(); document.querySelector(`.nav-btn[data-view="${view}"]`)?.click(); };
  $('#welcome-go').addEventListener('click', () => closeWelcome('arsenal'));
  $('#welcome-home').addEventListener('click', () => closeWelcome('home'));
  $('#welcome').addEventListener('cancel', () => store.setSetting('welcomed', true));
  $('#show-welcome').addEventListener('click', () => $('#welcome').showModal());

  // Respaldo automático
  $('#backups').addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    try {
      if (b.id === 'bk-now') { await autoBackup(true); toast('Respaldo guardado'); return renderBackups($('#backups')); }
      if (b.id === 'bk-folder') return await openBackupFolder();
      if (b.dataset.restore) {
        if (!(await restoreBackup(b.dataset.restore))) return;
        toast('Respaldo restaurado');
        setTimeout(() => location.reload(), 700);
      }
    } catch (err) { toast(String(err.message || err)); }
  });
  // Accesos de Inicio: llevan a la sección que corresponde.
  for (const id of ['#home', '#session']) $(id).addEventListener('click', e => {
    const j = e.target.closest('[data-jump]');
    if (j?.dataset.jump === 'session') return showHome('session');
    if (j?.dataset.jump === 'alarms') { document.querySelector('.nav-btn[data-view="world"]').click(); return worldTab('alarms'); }
    if (j) document.querySelector(`.nav-btn[data-view="${j.dataset.jump}"]`)?.click();
    if (j && 'login' in j.dataset) startLogin();   // «Iniciar sesión con Warframe» desde Inicio
  });
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => {
    ui.view = b.dataset.view;
    closeDrawer();
    document.querySelectorAll('.nav-btn').forEach(x => x.classList.toggle('active', x === b));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + ui.view));
    document.querySelector('.main').scrollTop = 0;
    if (ui.view === 'foundry') askNotifyPermission();
    if (ui.view === 'world' && Date.now() - world.at > 60000) loadWorld().then(() => ui.view === 'world' && renderWorld($('#world')));
    refresh();
  }));
  $('#shopping').addEventListener('change', e => {
    const cb = e.target;
    if (cb.dataset.shop) store.togglePart(cb.dataset.shop, cb.dataset.part);
    else if (cb.dataset.res) markResource(catalog, cb.dataset.res);
    else return;
    cb.closest('.shop-row').classList.add('done');
    setTimeout(refresh, 350); // deja ver la palomita antes de quitarla de la lista
  });
  // Recompensas: ventanita «¿Qué te salió?», historial y lector de EE.log.
  const reward = $('#reward');
  reward.addEventListener('click', e => {
    const b = e.target.closest('[data-rp], [data-rn]');
    if (b && seen.fake) { reward.close(); return toast('Era un ensayo: no guardé nada'); }
    if (b) {
      const name = recordReward(catalog, b.dataset.ru, b.dataset.rp, b.dataset.rn);
      seen.done = true;   // ya elegiste tú: no se marca nada solo
      reward.close();
      if (name) toast(`Marcado: ${name}`);
      refresh(); return;
    }
    if (e.target.closest('#reward-close, #reward-none') || e.target === reward) reward.close();
  });
  reward.addEventListener('close', endRehearsal);
  let rwTimer;
  $('#reward-q').addEventListener('input', e => { clearTimeout(rwTimer); rwTimer = setTimeout(() => searchRewards(catalog, e.target.value), 120); });
  $('#history').addEventListener('click', e => {
    if (e.target.closest('#reward-open')) return openRewardPicker(catalog);
    const u = e.target.closest('[data-undo]');
    if (u) { undoReward(Number(u.dataset.undo)); toast('Recompensa deshecha'); refresh(); }
  });
  const eeStatus = () => {
    const el = $('#eelog-status');
    if (!reader.on) el.textContent = 'Apagado.';
    else if (reader.found === null) el.textContent = 'Buscando EE.log…';
    else if (!reader.found) el.textContent = 'No encontré EE.log. Se crea cuando abres Warframe; el lector lo detectará solo.';
    else el.textContent = 'Encendido: leyendo EE.log.' + (reader.lastScreen ? ` Última pantalla de recompensas: ${new Date(reader.lastScreen).toLocaleTimeString(locale())}.` : ' Esperando una fisura.') + (reader.lastMission ? ` Última misión terminada: ${new Date(reader.lastMission).toLocaleTimeString(locale())}.` : '');
  };
  const ocrOn = () => store.setting('ocr') !== false;
  // Se abrió la pantalla de recompensas (hay unos 15 s para elegir).
  const onScreen = round => {
    const s = sureReward(catalog, round);
    if (s) {                                  // jugando solo: EE.log ya dice qué te tocó
      const name = recordReward(catalog, s.i?.u, s.p?.u, s.p ? null : s.n);
      diary.add('solo', { n: name });
      toast(`Te salió ${name}`);
      notify('Alfa Fang', `Te salió ${name}. Ya quedó en tu historial.`);
      refresh(); return;
    }
    scanScreen(catalog, round, ocrOn() && !round.ended, renderSeen);
    rewardNotify(); openRewardPicker(catalog);
  };
  // Terminó el tiempo para elegir: si en pantalla había una sola pieza de tus metas, se marca sola.
  const onEnd = round => {
    const s = ocrOn() && obviousPick(round);
    if (!s) return;
    seen.done = true;
    const name = recordReward(catalog, s.i.u, s.p.u);
    if (reward.open) reward.close();
    toast(`Marcado: ${name}`);
    notify('Alfa Fang', `Marqué ${name}. Si elegiste otra, deshazlo en Mis metas.`);
    refresh();
  };
  // Fin de misión: si en la pantalla de recompensas sale una pieza que te falta, se marca sola.
  const told = new Set();
  const onMission = async () => {
    if (!ocrOn()) return;
    reader.lastMission = Date.now(); eeStatus();
    const hits = await scanMission(catalog);
    // Si no se pudo leer la pantalla, se dice por qué, una sola vez por causa.
    if (mission.err && !told.has(mission.err)) { told.add(mission.err); notify('No pude leer el fin de misión', mission.err); }
    if (!hits.length) return;
    const names = hits.map(h => recordReward(catalog, h.i.u, h.p.u)).filter(Boolean);
    const list = names.join(', ');
    toast(`Marcado: ${list}`);
    notify('Alfa Fang', `Marqué ${list} de la misión. Si no te salió, deshazlo en Mis metas.`);
    refresh();
  };
  const eeToggle = (on, quiet) => {
    if (!quiet) diary.add(on ? 'on' : 'off');
    store.setSetting('eelog', on); $('#eelog-on').checked = on; on ? startReader({ screen: onScreen, end: onEnd, mission: onMission, status: eeStatus }) : stopReader(); eeStatus(); };
  $('#ocr-on').checked = ocrOn();
  $('#ocr-on').addEventListener('change', e => store.setSetting('ocr', e.target.checked));
  window.__missionTest = o => scanMission(catalog, o);   // pruebas
  $('#eelog-on').checked = !!store.setting('eelog');
  $('#eelog-on').addEventListener('change', e => eeToggle(e.target.checked));
  if (store.setting('eelog')) eeToggle(true, true); else eeStatus();
  bindTrial($('#trial'), { mini: () => toggleMini(true), toast, refresh, collect: openCollect, reader: eeToggle, rehearse: id => { if (rehearse(catalog, id) && id === 'mission') toast('Ensayo enviado: mira el aviso de Windows'); },
  });
  // ---------- Builds ----------
  const bEl = $('#builds');
  const bRender = keep => {
    const pos = keep && document.activeElement?.id === keep ? document.activeElement.selectionStart : null;
    renderBuilds(bEl);
    if (pos !== null) { const f = document.getElementById(keep); f.focus(); f.setSelectionRange(pos, pos); }
  };
  const bOpen = id => { bui.open = id; bui.slot = null; bui.q = ''; bRender(); bEl.closest('.main')?.scrollTo?.(0, 0); };
  bEl.addEventListener('input', e => {
    if (e.target.id === 'build-q') { bui.pickQ = e.target.value; bRender('build-q'); }
    if (e.target.id === 'mod-q') { bui.q = e.target.value; bRender('mod-q'); }
    if (e.target.id === 'build-name') updateBuild(bui.open, b => ({ ...b, name: e.target.value.slice(0, 80) || 'Build' }));
  });
  bEl.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'build-boost') updateBuild(bui.open, b => ({ ...b, boost: t.checked }));
    else if (t.id === 'slot-pol') updateBuild(bui.open, b => { b.slots[bui.slot].pol = t.value || null; return b; });
    else if (t.dataset.rank) updateBuild(bui.open, b => { b.slots[+t.dataset.rank].rank = +t.value; return b; });
    else return;
    bRender();
  });
  bEl.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('select, label.slot-rank')) return;
    const nw = t.closest('[data-new]');
    if (nw) { const b = newBuild(byId.get(nw.dataset.new)); bui.pickQ = ''; toast('Build creada'); return bOpen(b.id); }
    const row = t.closest('[data-build]');
    if (row) return bOpen(row.dataset.build);
    const btn = t.closest('button'), id = btn?.id;   // el botón, aunque toques su dibujo
    if (id === 'build-back') { bui.open = null; return bRender(); }
    if (id === 'build-dup') { const c = duplicateBuild(bui.open); toast('Build duplicada'); return bOpen(c.id); }
    if (id === 'build-del') {
      // Confirmación dentro de la app: el primer toque pide confirmar; el segundo (en 4 s) borra.
      if (!btn.dataset.armed) {
        btn.dataset.armed = '1'; btn.textContent = '¿Seguro? Toca otra vez';
        setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Borrar'; } }, 4000);
        return;
      }
      deleteBuild(bui.open); bui.open = null; toast('Build borrada'); return bRender();
    }
    if (id === 'slot-clear') { updateBuild(bui.open, b => { b.slots[bui.slot].mod = null; b.slots[bui.slot].rank = null; return b; }); return bRender(); }
    const opt = t.closest('[data-mod]');
    if (opt) {
      updateBuild(bui.open, b => { b.slots[bui.slot].mod = opt.dataset.mod; b.slots[bui.slot].rank = null; return b; });
      const b = getBuild(bui.open); const next = b.slots.findIndex((s, i) => i > bui.slot && !s.mod && s.kind === 'mod');
      bui.slot = next >= 0 ? next : null; bui.q = '';
      return bRender();
    }
    const slot = t.closest('[data-slot]');
    if (slot) { bui.slot = +slot.dataset.slot === bui.slot ? null : +slot.dataset.slot; bui.q = ''; bRender(); }
  });
  bEl.addEventListener('keydown', e => {
    const s = e.target.closest?.('[data-slot], [data-build]');
    if (s && (e.key === 'Enter' || e.key === ' ') && e.target === s) { e.preventDefault(); s.click(); }
  });
  // ---------- Market ----------
  // Enlaces a warframe.market: en el programa se abren en tu navegador.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-wfm]');
    if (!a) return;
    e.preventDefault();
    Promise.resolve(openMarket(a.dataset.wfm)).catch(() => toast('No se pudo abrir el navegador'));
  });
  $('#drawer').addEventListener('click', e => {
    const see = e.target.closest('[data-dmarket]');
    if (see) { closeDrawer(); return openItem(see.dataset.dmarket); }
    const b = e.target.closest('[data-dwatch]');
    if (!b) return;
    const i = byId.get(ui.open);
    toggleWatch({ slug: b.dataset.dwatch, n: i?.n || b.dataset.dwatch, img: i?.img });
    b.innerHTML = watchText(b.dataset.dwatch);
    toast(isWatched(b.dataset.dwatch) ? 'Precio en seguimiento (sección Market)' : 'Dejaste de seguir el precio');
  });
  bindMarket({ toast, open: openDrawer, go: view => document.querySelector(`.nav-btn[data-view="${view}"]`).click() });
  let rqTimer;
  $('#rq').addEventListener('input', e => { clearTimeout(rqTimer); rqTimer = setTimeout(() => { rui.q = e.target.value; renderRelics($('#relics')); }, 150); });
  $('#relics').addEventListener('click', e => {
    const era = e.target.closest('[data-era]');
    if (era) { rui.era = era.dataset.era; renderRelics($('#relics')); return; }
    const rc = e.target.closest('[data-rc]');
    if (rc) {
      const name = rc.closest('[data-relic]').dataset.relic;
      store.setRelic(name, Math.max(0, store.relicCount(name) + Number(rc.dataset.rc)));
      renderRelics($('#relics')); return;
    }
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      rui.q = jump.dataset.jump; rui.era = 'all'; $('#rq').value = rui.q; renderRelics($('#relics')); return;
    }
    const open = e.target.closest('[data-open]');
    if (open) openDrawer(open.dataset.open);
  });
  $('#relics').addEventListener('change', e => {
    if (e.target.id === 'r-refine') rui.refine = Number(e.target.value);
    if (e.target.id === 'r-avail') rui.avail = e.target.checked;
    if (e.target.id === 'r-mine') rui.mine = e.target.checked;
    if (e.target.id === 'r-useful') rui.useful = e.target.checked;
    renderRelics($('#relics'));
  });
  const worldTab = tab => {
    document.querySelectorAll('[data-wtab]').forEach(b => { b.classList.toggle('active', b.dataset.wtab === tab); b.setAttribute('aria-selected', b.dataset.wtab === tab); });
    $('#world').hidden = tab !== 'now'; $('#alarms').hidden = tab === 'now'; $('#world-refresh').hidden = tab !== 'now';
    renderAlarms($('#alarms'));
  };
  $('#view-world .al-tabs').addEventListener('click', e => { const b = e.target.closest('[data-wtab]'); if (b) worldTab(b.dataset.wtab); });
  bindAlarms($('#alarms'), { toast });
  $('#home-tabs').addEventListener('click', e => { const b = e.target.closest('[data-htab]'); if (b) showHome(b.dataset.htab); });
  bindSession($('#session'), $('#home'), {
    toast,
    refresh: () => { refresh(); renderRoutineBadge(); renderMini(); },
    show: () => { showHome('session'); document.querySelector('.main').scrollTop = 0; },
    paint: el => { el.textContent = fmtDuration((Number(el.dataset.end) - Date.now()) / 1000); },
  });
  bindProgress($('#progress'), { toast });
  const goTo = view => document.querySelector(`.nav-btn[data-view="${view}"]`).click();
  bindFinder({
    open: openDrawer,
    relic: n => { rui.q = n; rui.era = 'all'; rui.avail = rui.mine = rui.useful = false; $('#rq').value = n; goTo('relics'); },
    alarms: () => { goTo('world'); worldTab('alarms'); },
    home: showHome,
    before: e => { if (isMini() && !e.act) toggleMini(false); },
    actions: () => [
      alarmsPaused() ? { t: 'Reanudar los avisos', run: () => { pauseAlarms(0); toast('Avisos encendidos'); } } : { t: 'Pausar los avisos 1 hora', run: () => { pauseAlarms(1); toast('Avisos en pausa por 1 hora'); } },
      { t: 'Actualizar el mundo en vivo', run: async () => { await loadWorld(); worldViews(); toast(world.error ? 'No se pudo actualizar. Revisa tu conexión.' : 'Mundo actualizado'); } },
      isMini() ? { t: 'Volver a la ventana completa', run: () => toggleMini(false) } : { t: 'Cambiar a la versión mini', run: () => toggleMini(true) },
      { t: 'Armar un plan de 30 minutos', hay: 'sesion session', run: async () => { await toggleMini(false); newPlan(30); showHome('session'); } },
      { t: 'Deshacer lo último', hay: 'undo', run: doUndo },
      { t: 'Revisar que todo esté bien', hay: 'revision checkup', run: async () => { await toggleMini(false); goTo('settings'); $('#review-h').scrollIntoView(); runReview(); } },
      { t: 'Ayuda: si algo no sale', hay: 'ayuda help problemas', run: async () => { await toggleMini(false); goTo('trial'); $('#trial-help').scrollIntoView(); } },
      { t: 'Abrir la Carga rápida', run: async () => { await toggleMini(false); openCollect(); } },
    ].map(a => ({ act: true, ico: 'next', ...a })),
  });
  bindWindow({ toast });
  bindMini({ tick, refresh, done: id => { markDone(id); renderRoutineBadge(); }, plan: (id, on) => { toggleItem(id, on); renderRoutineBadge(); } });
  $('#world-refresh').addEventListener('click', async () => { await loadWorld(); worldViews(); toast(world.error ? 'No se pudo actualizar. Revisa tu conexión.' : 'Mundo actualizado'); });
  $('#world').addEventListener('click', e => {
    const b = e.target.closest('[data-fis]'); if (b) { world.filter = b.dataset.fis; renderWorld($('#world')); }
  });
  $('#cats').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    ui.cat = b.dataset.cat; renderCats(); renderGrid();
  });
  let qTimer;
  $('#q').addEventListener('input', e => { clearTimeout(qTimer); qTimer = setTimeout(() => { ui.q = e.target.value; renderGrid(); }, 120); });
  $('#f-status').addEventListener('change', e => { ui.status = e.target.value; renderGrid(); });
  $('#f-sort').addEventListener('change', e => { ui.sort = e.target.value; renderGrid(); });
  $('#f-prime').addEventListener('change', e => { ui.prime = e.target.checked; renderGrid(); });

  document.addEventListener('click', e => {
    if (e.target.closest('#relics')) return;
    const card = e.target.closest('.card[data-u], .row[data-u]');
    if (card) openOrPick(card, e.shiftKey);
  });
  $('#grid').addEventListener('mousedown', e => { if (ui.multi && e.shiftKey) e.preventDefault(); });   // Mayús no selecciona texto
  $('#multi-on').addEventListener('click', () => setMulti(!ui.multi));
  $('#multi-off').addEventListener('click', () => setMulti(false));
  $('#multi-all').addEventListener('click', () => { for (const i of filtered()) ui.multi.add(i.u); paintSel(); });
  $('#multi').addEventListener('click', e => {
    const st = e.target.closest('[data-multi]')?.dataset.multi;
    if (!st) return;
    const n = store.bulkStatus([...ui.multi], st);
    ui.multi.clear(); ui.anchor = null; refresh(); renderMulti();
    toast(n === 1 ? `1 objeto: ${ST_LABEL[st]}` : `${n} objetos: ${ST_LABEL[st]}`);
  });
  $('#multi-undo').addEventListener('click', () => {
    const n = store.undoBulk();
    refresh(); renderMulti();
    toast(n === 1 ? 'Deshecho: 1 objeto volvió a como estaba' : `Deshecho: ${n} objetos volvieron a como estaban`);
  });
  bindRoutine($('#routine'), { toast, refresh, repaint: () => { if (ui.view === 'routine') renderRoutine($('#routine')); } });
  bindNext($('#next'), { toast, refresh, open: openDrawer, collect: openCollect });
  bindCollect({ toast, refresh: () => { refresh(); renderMulti(); } });
  $('#collect-open').addEventListener('click', openCollect);
  $('#welcome-collect').addEventListener('click', () => { closeWelcome('arsenal'); openCollect(); });
  $('#drawer-close').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (ui.multi && !ui.open && !document.querySelector('dialog[open]')) setMulti(false); closeDrawer(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.card[data-u], .row[data-u]')) { e.preventDefault(); openOrPick(e.target, e.shiftKey); }
    const busy = document.querySelector('dialog[open]'), typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !['checkbox', 'radio'].includes(document.activeElement.type);
    if (e.key === '/' && !typing && !busy) {   // el buscador de esta sección; si no tiene, el rápido
      e.preventDefault();
      const box = document.querySelector('.view.active input[type="search"]');
      if (box?.offsetParent) { box.focus(); box.select(); } else openFinder();
    }
    if (e.key === '?' && !typing && !busy) { e.preventDefault(); $('#keys').showModal(); }
    const n = e.ctrlKey && !e.altKey && !e.shiftKey && !busy ? '123456789'.indexOf(e.key) : -1;
    if (n >= 0 && e.key.length === 1) { e.preventDefault(); toggleMini(false); document.querySelectorAll('.nav-btn')[n]?.click(); }
    if (e.ctrlKey && !e.altKey && !e.shiftKey && !busy && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
    const zoom = e.ctrlKey && !e.altKey ? { '+': 1, '=': 1, '-': -1, 0: 0 }[e.key] : undefined;
    if (zoom !== undefined) { e.preventDefault(); zoomBy(zoom); }
    if (e.ctrlKey && !e.altKey && !e.shiftKey && !busy && e.key.toLowerCase() === 'm') { e.preventDefault(); toggleMini(); }
  });

  $('#drawer-body').addEventListener('click', e => {
    const u = ui.open; if (!u) return;
    const stBtn = e.target.closest('.st-btn');
    if (stBtn) {
      const cur = store.status(u); const next = cur === stBtn.dataset.st ? 'none' : stBtn.dataset.st;
      const change = { st: next };
      if (next !== 'building') { change.start = undefined; change.end = undefined; }
      store.patch(u, change); toast(`${byId.get(u).n}: ${ST_LABEL[next]}`); refresh(); return;
    }
    if (e.target.closest('[data-fav]')) { store.toggleFav(u); return refresh(); }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'start') {
      const i = byId.get(u); const now = Date.now();
      store.patch(u, { st: 'building', start: now, end: now + i.bt * 1000 });
      toast(`${i.n} en la fundición: ${fmtDuration(i.bt)}`); refresh();
    } else if (act === 'claim') {
      store.patch(u, { st: 'owned', start: undefined, end: undefined }); toast(`${byId.get(u).n} agregado a tu colección`); refresh();
    } else if (act === 'cancel') {
      store.patch(u, { st: 'want', start: undefined, end: undefined }); refresh();
    }
  });
  $('#drawer-body').addEventListener('change', e => {
    const p = e.target.dataset.part; if (p && ui.open) { store.togglePart(ui.open, p); refresh(); }
  });

  $('#drawer-body').addEventListener('input', e => { if (e.target.id === 'd-note' && ui.open) store.setNote(ui.open, e.target.value); });
  $('#drawer-body').addEventListener('change', e => { if (e.target.id === 'd-note' && ui.view === 'arsenal') renderGrid(); });
  $('#themes').addEventListener('click', e => {
    const b = e.target.closest('[data-theme]'); if (b) setLook({ theme: b.dataset.theme, accent: null, accent2: null });
  });
  $('#show-keys').addEventListener('click', () => $('#keys').showModal());
  $('#keys-close').addEventListener('click', () => $('#keys').close());
  $('#c-accent').addEventListener('input', e => setLook({ accent: e.target.value }));
  $('#c-accent2').addEventListener('input', e => setLook({ accent2: e.target.value }));
  $('#c-glow').addEventListener('input', e => setLook({ glow: +e.target.value }));
  $('#c-radius').addEventListener('input', e => setLook({ radius: +e.target.value }));
  $('#c-card').addEventListener('input', e => setLook({ card: +e.target.value }));
  $('#c-stars').addEventListener('change', e => setLook({ stars: e.target.checked }));
  $('#c-fx').addEventListener('change', e => setLook(fxChange(e.target.value)));
  $('#c-reset').addEventListener('click', () => setLook({ ...DEFAULT_LOOK, ...Object.fromEntries(['theme', 'zoom', 'contrast', 'fx', 'motion'].map(k => [k, store.data.look[k]])) }));
  $('#c-zoom').addEventListener('change', e => zoomTo(+e.target.value));
  $('#c-contrast').addEventListener('change', e => setLook({ contrast: e.target.checked }));
  bindReview($('#review'), { toast, report: fullReport });
  bindAccount($('#account'), { toast, refresh });
  store.onFail = () => ask({ title: 'No se pudo guardar', yes: 'Entendido', lines: ['Tus últimos cambios siguen aquí, pero se perderán si cierras la app.', 'Exporta un respaldo en Apariencia y libera espacio en el disco.'] });

  $('#test-notify').addEventListener('click', async () => {
    await askNotifyPermission();
    await notify('Alfa Fang', 'Así se verán los avisos de la fundición.');
    toast('Aviso de prueba enviado');
  });
  $('#export').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' }));
    a.download = `alfa-fang-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(a.href); toast('Respaldo exportado');
  });
  $('#import').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { if (await useBackup(await f.text())) { toast('Respaldo importado'); setTimeout(() => location.reload(), 700); } }
    catch (err) { toast(err.message); }
    e.target.value = '';
  });
}

/* ---------- inicio ---------- */
// Mientras juegas (ventana sin foco o minimizada) se pausan las animaciones para no gastar GPU.
const away = () => document.documentElement.classList.toggle('away', document.hidden || !document.hasFocus());
window.addEventListener('blur', away); window.addEventListener('focus', away); document.addEventListener('visibilitychange', away);
away();
startI18n();
applyLook(store.data.look);
paintIcons();
if (store.data.look.zoom !== 100) setZoom(store.data.look.zoom);
await load();
renderCats();
renderThemes();
bind();
bindLook({ onMotion: renderThemes });
// Antes de guardar nada: ¿tus datos están bien? Si no, se ofrece el último respaldo.
if (await offerRecovery()) { location.reload(); await new Promise(() => {}); }
await useSaved();   // abre con lo último del mundo en vivo mientras llega lo nuevo
refresh();
setInterval(tick, 1000);
// Respaldo automático: al rato de abrir y luego cada 30 min (solo si algo cambió).
// Primera vez: bienvenida (también si cambiaste el idioma desde ella y se recargó).
if (!store.setting('welcomed') && !Object.keys(store.data.items).length) $('#welcome').showModal();
const safeBackup = () => autoBackup().catch(err => console.warn('respaldo no guardado', err));
setTimeout(safeBackup, 8000);
setInterval(safeBackup, 30 * 60000);
function renderNet() {
  const el = $('#net-state'), why = offline();
  el.hidden = !why;
  el.innerHTML = why && `<b>${why}</b>${world.data ? `<span>${`Datos de hace ${span(Math.max(1, (Date.now() - world.at) / 6e4))}`}</span>` : ''}`;
}
const worldViews = () => { renderNet();
  renderRoutineBadge(); renderMini(); if (ui.view === 'routine') renderRoutine($('#routine')); if (ui.view === 'world') renderWorld($('#world')); if (ui.view === 'home' && homeTab !== 'progress') paintHome(); };
watchGame(() => { if (ui.view === 'home') paintHome(); });
loadWorld().then(() => { worldViews(); checkAlarms(); startAlarms(); });
setInterval(() => loadWorld().then(worldViews), 5 * 60000);
// Sin conexión se reintenta cada minuto, y de inmediato cuando Windows dice que volvió.
const retry = async () => { if (!world.error) return; await loadWorld(); worldViews(); if (!world.error) toast('De vuelta en línea'); };
setInterval(retry, 60000);
window.addEventListener('online', retry);
window.addEventListener('offline', () => loadWorld().then(worldViews));
checkForUpdate(catalog).then(async fresh => {
  if (!fresh) return;
  useCatalog(await localizeCatalog(fresh)); renderCats(); refresh();
  toast(`Catálogo actualizado: ${fresh.items.length} objetos`);
});
