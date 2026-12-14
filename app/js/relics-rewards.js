// Recompensas de fisura: el lector de EE.log avisa cuándo sale la pantalla de recompensas
// y aquí marcas en un clic lo que te salió. EE.log no dice qué objeto tocó: para saberlo, Alpha Fang
// lee los nombres de la pantalla con el OCR de Windows (si lo dejaste encendido) y te recomienda uno.
import { store } from './store.js';
import { hay } from './catalog.js';
import { eelogPoll, notify, rewardOcr } from './net.js';
import { matchRewards, matchMissionParts } from './ocr-match.js';
import { slugSync, priceOf, ensureIndex } from './market.js';
import { rewardTarget, neededParts } from './relics.js';
import { locale } from './i18n.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Lector ----------
export const reader = { on: false, found: null, offset: null, lastScreen: null, timer: null };

export function startReader(onScreen, onStatus, onPicked = () => {}, onMission = () => {}) {
  stopReader();
  reader.on = true; reader.offset = null;
  const poll = async () => {
    try {
      const [found, off, events] = await eelogPoll(reader.offset);
      reader.found = found; reader.offset = found ? off : null;
      if (events.includes('screen')) { reader.lastScreen = Date.now(); onScreen(); }
      if (events.includes('picked')) onPicked();
      if (events.includes('failed')) cancelMissionScan();
      else if (events.includes('mission')) onMission();
    } catch { reader.found = false; }
    onStatus();
  };
  poll();
  reader.timer = setInterval(poll, 2000);
}

export function stopReader() {
  clearInterval(reader.timer);
  Object.assign(reader, { on: false, found: null, offset: null, timer: null });
}

// ---------- Ventanita «¿Qué te salió?» ----------
/** Piezas de tus metas que salen de reliquias (lo que más probablemente te tocó). */
function goalChoices(catalog) {
  const need = neededParts();
  const out = [];
  for (const i of catalog.items) for (const p of i.parts) {
    if (need.has(p.u) && (p.d || []).some(x => / Relic$/.test(x.l))) out.push({ i, p });
  }
  return out;
}

/** Todas las recompensas de reliquias que existen en el catálogo, para el buscador. */
let allRewards = null;
function rewardIndex(catalog) {
  if (allRewards) return allRewards;
  const seen = new Map();
  for (const r of catalog.relics || []) for (const w of r.r) {
    const t = rewardTarget(w.u);
    const p = t && t.item.parts.find(p => p.u === t.part);
    const key = p ? t.part : w.n;
    if (!seen.has(key)) seen.set(key, p ? { i: t.item, p, name: p.fn, l: `${p.fn} ${p.efn}`.toLowerCase() } : { name: w.n, l: hay(w) });
  }
  return (allRewards = [...seen.values()]);
}
export function resetRewardIndex() { allRewards = null; }

const choiceBtn = ({ i, p, name }) => i ? `
  <button class="pick-reward" data-ru="${esc(i.u)}" data-rp="${esc(p.u)}">
    <img src="${IMG}${encodeURIComponent(i.img || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    <span><b>${esc(p.fn)}</b>${store.get(i.u).parts?.[p.u] ? ' <em>ya la tenías</em>' : ''}</span>
  </button>` : `
  <button class="pick-reward" data-rn="${esc(name)}"><span class="noimg">⬡</span><span><b>${esc(name)}</b> <em>solo historial</em></span></button>`;

// ---------- Lo que se ve en la pantalla (OCR) ----------
export const seen = { list: [], at: 0, status: '' };

/** Lee la pantalla de recompensas, reconoce las 4 recompensas y elige la recomendada. */
export async function scanScreen(catalog, onUpdate) {
  seen.list = []; seen.at = Date.now(); seen.status = 'Leyendo tu pantalla…'; onUpdate();
  let lines = [];
  for (const wait of [1500, 2500, 3000]) {      // los nombres tardan un momento en aparecer
    await new Promise(r => setTimeout(r, wait));
    try { lines = await rewardOcr(); } catch (e) { seen.status = String(e.message || e); onUpdate(); return; }
    seen.list = matchRewards(catalog, lines);
    if (seen.list.length >= 2) break;
  }
  const need = neededParts();
  try { await ensureIndex(); } catch { /* sin conexión: sin precios */ }
  for (const s of seen.list) {
    const t = rewardTarget(s.u);
    s.i = t?.item; s.p = t && t.item.parts.find(p => p.u === t.part);
    s.need = !!(s.p && need.has(s.p.u));
    s.slug = slugSync(s.u, s.p ? s.p.efn : (s.en || s.n));
  }
  seen.status = seen.list.length ? '' : 'No pude leer los nombres. Marca la tuya abajo.';
  pickBest(); onUpdate();
  // Precios para decidir entre lo que no te falta.
  await Promise.all(seen.list.map(async s => { try { if (s.slug) s.pl = (await priceOf(s.slug))?.sell ?? null; } catch { s.pl = null; } }));
  pickBest(); onUpdate();
}
function pickBest() {
  const pool = seen.list.filter(s => s.need).length ? seen.list.filter(s => s.need) : seen.list;
  const best = [...pool].sort((a, b) => (b.pl ?? -1) - (a.pl ?? -1))[0];
  for (const s of seen.list) s.best = s === best;
}
/** La única pieza de tus metas que salió en pantalla (la que casi seguro elegiste), si hay una sola. */
export function obviousPick() {
  const needed = seen.list.filter(s => s.need);
  return Date.now() - seen.at < 5 * 60000 && new Set(needed.map(s => s.u)).size === 1 ? needed[0] : null;
}

function seenHtml() {
  if (seen.status && !seen.list.length) return `<p class="hint small">${esc(seen.status)}</p>`;
  if (!seen.list.length) return '';
  return `<p class="hint small">En tu pantalla:</p>` + seen.list.map(s => s.p ? `
  <button class="pick-reward${s.best ? ' best' : ''}" data-ru="${esc(s.i.u)}" data-rp="${esc(s.p.u)}">
    <img src="${IMG}${encodeURIComponent(s.i.img || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    <span><b>${esc(s.p.fn)}</b>${s.need ? ' <em class="need">te falta</em>' : store.get(s.i.u).parts?.[s.p.u] ? ' <em>ya la tenías</em>' : ''}${s.pl != null ? ` <em>${s.pl} pl</em>` : ''}${s.best ? ' <em class="rec">★ recomendada</em>' : ''}</span>
  </button>` : `
  <button class="pick-reward${s.best ? ' best' : ''}" data-rn="${esc(s.n)}"><span class="noimg">⬡</span><span><b>${esc(s.n)}</b>${s.pl != null ? ` <em>${s.pl} pl</em>` : ''}${s.best ? ' <em class="rec">★ recomendada</em>' : ''}</span></button>`).join('');
}
export function renderSeen() {
  const el = document.getElementById('reward-seen');
  if (el) el.innerHTML = seenHtml();
}

export function openRewardPicker(catalog) {
  const dlg = document.getElementById('reward');
  renderSeen();
  const goals = goalChoices(catalog);
  dlg.querySelector('#reward-goals').innerHTML = goals.length
    ? goals.map(choiceBtn).join('')
    : '<p class="hint">Ninguna pieza de tus metas sale de reliquias. Usa el buscador si te tocó algo que quieras guardar.</p>';
  dlg.querySelector('#reward-q').value = '';
  dlg.querySelector('#reward-results').innerHTML = '';
  if (!dlg.open) dlg.showModal();
}

export function searchRewards(catalog, q) {
  q = q.trim().toLowerCase();
  const el = document.getElementById('reward-results');
  if (q.length < 2) { el.innerHTML = ''; return; }
  const hits = rewardIndex(catalog).filter(x => x.l.includes(q)).slice(0, 8);
  el.innerHTML = hits.length ? hits.map(choiceBtn).join('') : '<p class="hint small">Nada con ese nombre.</p>';
}

/** Registra lo que te salió: lo marca como conseguido y lo guarda en el historial. */
export function recordReward(catalog, itemU, partU, name) {
  if (name) { store.addHistory({ t: Date.now(), n: name, marked: false }); return name; }
  const i = catalog.items.find(x => x.u === itemU);
  const p = i?.parts.find(x => x.u === partU);
  if (!p) return null;
  const was = !!store.get(itemU).parts?.[partU];
  if (!was) store.togglePart(itemU, partU);
  store.addHistory({ t: Date.now(), u: itemU, pu: partU, n: p.fn, marked: !was });
  return p.fn;
}

export function undoReward(t) {
  const h = (store.data.history || []).find(x => x.t === t);
  if (!h) return;
  if (h.marked && store.get(h.u).parts?.[h.pu]) store.togglePart(h.u, h.pu);
  store.removeHistory(t);
}

// ---------- Historial ----------
export function renderHistory(el) {
  const list = (store.data.history || []);
  const today = new Date().toDateString();
  const todays = list.filter(h => new Date(h.t).toDateString() === today);
  el.innerHTML = `
    <div class="shop-head"><h2>Recompensas registradas</h2>
      <span class="shop-stats"><span><b>${todays.length}</b> hoy</span><span><b>${list.length}</b> en total</span></span>
      <button class="btn ghost" id="reward-open">Registrar una recompensa</button></div>
    ${list.length ? `<div class="history">${list.slice(0, 25).map(h => `
      <div class="hist-row"><time>${new Date(h.t).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
        <span>${esc(h.n)}</span><button class="link" data-undo="${h.t}">Deshacer</button></div>`).join('')}</div>`
      : '<p class="hint">Cuando abras reliquias con el lector de EE.log encendido (en Apariencia), aquí quedará lo que te salió.</p>'}`;
}

export function rewardNotify() {
  notify('Recompensas de fisura', 'Abre Alpha Fang y toca lo que te salió para marcarlo.');
}

// ---------- Fin de misión ----------
// EE.log avisa cuando extraes, pero no dice qué te tocó. La pantalla de fin de misión sale unos segundos
// (o hasta un minuto) después, así que se lee la pantalla cada pocos segundos buscando piezas que te faltan.
export const mission = { scanning: false, at: 0, run: 0, lastAt: 0 };
export function cancelMissionScan() { mission.run++; mission.scanning = false; }

/** Lee la pantalla de fin de misión y devuelve las piezas de tus metas que aparecen (sin marcarlas). */
export async function scanMission(catalog, { tries = 20, every = 4000, first = 6000 } = {}) {
  if (mission.scanning && Date.now() - mission.lastAt < 120000) return [];
  const run = ++mission.run;
  mission.scanning = true; mission.at = mission.lastAt = Date.now();
  let found = [];
  try {
    for (let k = 0; k < tries; k++) {
      await new Promise(r => setTimeout(r, k ? every : first));
      if (run !== mission.run) return [];
      let lines;
      try { lines = await rewardOcr(); } catch { continue; }     // juego minimizado o pantalla de carga
      const need = neededParts();
      const parts = [];
      for (const i of catalog.items) for (const p of i.parts) if (!p.res && need.has(p.u) && !store.get(i.u).parts?.[p.u]) parts.push({ i, p });
      if (!parts.length) return [];
      const hit = matchMissionParts(parts, lines);
      if (hit.length) {
        // Una lectura más para no perder lo que estaba apareciendo.
        await new Promise(r => setTimeout(r, 2000));
        try { for (const h of matchMissionParts(parts, await rewardOcr())) if (!hit.includes(h)) hit.push(h); } catch { /* ya basta con lo leído */ }
        found = hit; break;
      }
    }
  } finally { if (run === mission.run) mission.scanning = false; }
  return found;
}
