// Recompensas de fisura: el lector de EE.log avisa cuándo sale la pantalla de recompensas y qué soltó
// tu reliquia. Si juegas solo, eso basta para registrarla. En escuadrón puedes elegir cualquiera de las 4
// y EE.log no dice cuál: Alfa Fang lee los nombres con el OCR de Windows (si lo dejaste encendido).
import { store } from './store.js';
import { hay } from './catalog.js';
import { eelogPoll, notify, rewardOcr } from './net.js';
import { matchRewards, matchMissionParts } from './ocr-match.js';
import { slugSync, priceOf, ensureIndex } from './market.js';
import { rewardTarget, neededParts, rewardRarity } from './relics.js';
import { split } from './inventory-core.js';
import { setSpareQty } from './trade.js';
import { createRounds, certain } from './rounds.js';
import { diary, textOf } from './diary.js';
import { locale } from './i18n.js';
import { icon, rarity, rarityKey } from './icons.js';
import { badge } from './look.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Lo registrado en esta misión ----------
// El fin de misión vuelve a listar lo que ya salió en las fisuras, y en una misión sin fin su aviso llega varias veces.
// Se recuerda qué se registró para no sumarlo otra vez. El registro no dice cuándo empieza otra misión: part separa lo de
// antes y después de cada aviso de fin (la fisura siguiente puede ser de otra misión o la ronda que sigue de esta).
const trip = { list: [], rounds: [], part: 0, over: false };   // list: [{ u, t, part }]; rounds: rondas de fisura (offer: lo que ofreció, known: cuántas recompensas se supieron, got: lo registrado, fin: lo que registró por ella el fin de misión, finT: su hora en el historial)
const newTrip = () => Object.assign(trip, { list: [], rounds: [], part: 0, over: false });

// ---------- Lector ----------
export const reader = { on: false, found: null, offset: null, lastScreen: null, timer: null, lang: null };   // lang: idioma del juego, si el registro lo dijo

/** on: { screen(round), end(round), mission(), status(), log(líneas del registro que sirven al historial de comercio) } */
export function startReader(on) {
  stopReader();
  reader.on = true; reader.offset = null; reader.lang = null; newTrip();
  const rounds = createRounds();
  const act = {
    // Las 4 recompensas para elegir no son lo que te salió: se deja de buscar el fin de misión.
    screen: a => { diary.add('screen');
      if (trip.over) { trip.part++; trip.over = false; }
      a.round.part = trip.part; trip.rounds.push(a.round);
      cancelMissionScan(); reader.lastScreen = Date.now(); on.screen(a.round); },
    end: a => { diary.add('end'); on.end(a.round); },
    mission: () => { diary.add('mission'); trip.over = true; on.mission(); },
    failed: () => { diary.add('failed'); newTrip(); cancelMissionScan(); },
  };
  let busy = false;
  let was = null;
  const poll = async () => {
    if (busy) return;
    busy = true;
    let events = [];
    try {
      const [found, off, ev] = await eelogPoll(reader.offset);
      reader.found = found; reader.offset = found ? off : null; events = ev;
    } catch { reader.found = false; }
    busy = false;
    if (!reader.on) return;
    if (reader.found !== was) { was = reader.found; diary.add(was ? 'log' : 'nolog'); }
    const log = events.filter(e => e.startsWith('log:')).map(e => e.slice(4));
    for (const l of log) reader.lang = /\]: Using language: _?([a-z]+)/i.exec(l)?.[1].toLowerCase() || reader.lang;
    if (log.length) on.log?.(log);
    for (const a of rounds.feed(events.filter(e => !e.startsWith('log:')))) act[a.type](a);
    on.status();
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

const face = i => `<span class="p-pic"><img src="${IMG}${encodeURIComponent(i.img || '')}" alt="" loading="lazy"></span>`;
const noFace = `<span class="p-pic noimg">${icon('relics')}</span>`;
const recommended = badge('recomendada', { ico: 'star-on', tone: 'gold' });
/** Rareza de un premio: para el botón y su insignia. Nada si depende de la reliquia. */
const rarAt = k => { const r = rarityKey(rewardRarity(k)); return r ? ` data-rar="${r}"` : ''; }, rarOf = k => { const r = rarity(rewardRarity(k)); return r && ' ' + r; };
const choiceBtn = ({ i, p, name }) => i ? `
  <button class="pick-reward" data-ru="${esc(i.u)}" data-rp="${esc(p.u)}"${rarAt(p.u)}>
    ${face(i)}
    <span><b>${esc(p.fn)}</b>${rarOf(p.u)}${store.get(i.u).parts?.[p.u] ? ' <em>ya la tenías</em>' : ''}</span>
  </button>` : `
  <button class="pick-reward" data-rn="${esc(name)}"${rarAt(name)}>${noFace}<span><b>${esc(name)}</b>${rarOf(name)} <em>solo historial</em></span></button>`;

// ---------- Lo que se ve en la pantalla (OCR) ----------
export const seen = { list: [], at: 0, status: '', round: null, read: 0, done: false };

/** El juego puede estar en español aunque la app esté en inglés: el lector busca los dos nombres. */
let es = null;
async function spanish() {
  try { es ??= (await (await fetch('data/names-es.json')).json()).n; } catch { /* solo los de la app */ }
  return es;
}
const NO_LANG = 'Solo leo el juego en español o inglés';
const otherLang = () => !!reader.lang && !['es', 'en'].includes(reader.lang);

/** La recompensa de EE.log (/Lotus/StoreItems/…) como recompensa del catálogo, o null. */
function fromLog(catalog, path) {
  const u = path.replace('/Lotus/StoreItems/', '/Lotus/');
  for (const r of catalog.relics || []) for (const w of r.r) if (w.u === u) return { u: w.u, n: w.n, en: w.en || w.n, own: true };
  return null;
}
function fill(list) {
  const need = neededParts();
  for (const s of list) {
    const t = rewardTarget(s.u);
    s.i = t?.item; s.p = t && t.item.parts.find(p => p.u === t.part);
    s.need = !!(s.p && need.has(s.p.u));
  }
  return list;
}

/** Jugando solo: la recompensa que seguro te tocó. En escuadrón, null. */
export function sureReward(catalog, round) {
  const w = certain(round) && fromLog(catalog, round.own[0].path);
  return w ? fill([w])[0] : null;
}

/** Junta lo que dice EE.log (tu reliquia) con lo que se lee en la pantalla y elige la recomendada. */
export async function scanScreen(catalog, round, useOcr, onUpdate) {
  const own = round.own.map(o => fromLog(catalog, o.path)).filter(Boolean), other = useOcr && otherLang();
  if (other) useOcr = false;
  round.offer = new Set(fill(own).map(s => s.p?.u || s.u)); round.known = own.length;
  Object.assign(seen, { list: fill([...own]), at: Date.now(), round, read: 0, done: false, fake: false, status: useOcr ? 'Leyendo tu pantalla…' : other ? `${NO_LANG}. Marca la tuya abajo.` : '' });
  pickBest(); onUpdate();
  let err = '', last = [], ms = 0;
  const names = useOcr && await spanish();
  for (const wait of useOcr ? [800, 2000, 2500, 3000] : []) {   // los nombres tardan un momento en aparecer
    await new Promise(r => setTimeout(r, wait));
    if (seen.round !== round || round.ended) break;             // ya no están en pantalla
    let lines;
    try { lines = await rewardOcr(); } catch (e) { err = String(e.message || e); if (seen.round === round) { seen.status = err; onUpdate(); } continue; }
    if (seen.round !== round) return;
    err = ''; ms++; if (lines.length >= last.length) last = lines;
    const got = matchRewards(catalog, lines, names);
    if (got.length <= seen.read) continue;
    seen.read = got.length; seen.status = '';
    const mine = new Set(own.map(o => o.u));
    for (const g of got) g.own = mine.has(g.u);
    seen.list = fill([...got, ...own.filter(o => !got.some(g => g.u === o.u))]);
    for (const s of seen.list) round.offer.add(s.p?.u || s.u);
    round.known = seen.list.length;
    pickBest(); onUpdate();
    if (seen.read >= (round.ids.size || 4)) break;
  }
  if (seen.round !== round) return;
  if (useOcr && !seen.read) seen.status = ms ? 'Leí la pantalla, pero no reconocí los nombres. Marca la tuya abajo.' : err ? `No pude leer la pantalla: ${err.replace(/\.$/, '')}. Marca la tuya abajo.` : 'No pude leer los nombres. Marca la tuya abajo.';
  else if (useOcr && seen.list.length < round.ids.size) seen.status = `Solo pude leer ${seen.read} de ${round.ids.size}. Marca la tuya abajo.`;
  const hits = seen.list.slice(0, seen.read).map(s => s.p?.fn || s.n);
  if (useOcr && (ms || err)) diary.add('relic', ms ? { hits, text: textOf(last) } : { err });
  onUpdate();
  // Precios para decidir entre lo que no te falta.
  const list = seen.list;
  try { await ensureIndex(); } catch { /* sin conexión: sin precios */ }
  await Promise.all(list.map(async s => {
    try { const slug = slugSync(s.u, s.p ? s.p.efn : (s.en || s.n)); if (slug) s.pl = (await priceOf(slug, false, undefined, true))?.sell ?? null; } catch { s.pl = null; }
  }));
  if (seen.round !== round) return;
  pickBest(); onUpdate();
}
function pickBest() {
  if (seen.list.length < (seen.round?.ids.size || 0)) { for (const s of seen.list) s.best = false; return; }   // faltan por leer: no se recomienda a ciegas
  const pool = seen.list.filter(s => s.need).length ? seen.list.filter(s => s.need) : seen.list;
  const best = [...pool].sort((a, b) => (b.pl ?? -1) - (a.pl ?? -1))[0];
  for (const s of seen.list) s.best = s === best;
}
/**
 * La única pieza de tus metas que salió en pantalla (la que casi seguro elegiste). Si faltó leer alguna
 * recompensa, hay más de una que te sirve o ya marcaste tú, no se adivina: null.
 */
export function obviousPick(round) {
  if (seen.round !== round || seen.done || seen.read < Math.max(2, round.ids.size)) return null;
  const needed = seen.list.filter(s => s.need);
  return new Set(needed.map(s => s.u)).size === 1 ? needed[0] : null;
}

function seenHtml() {
  if (Date.now() - seen.at > 5 * 60000) return '';   // de una reliquia anterior
  const st = seen.status ? `<p class="hint small">${esc(seen.status)}</p>` : '';
  if (!seen.list.length) return st;
  return st + `<p class="hint small">En tu pantalla:</p>` + seen.list.map(s => s.p ? `
  <button class="pick-reward${s.best ? ' best' : ''}" data-ru="${esc(s.i.u)}" data-rp="${esc(s.p.u)}"${rarAt(s.p.u)}>
    ${face(s.i)}
    <span><b>${esc(s.p.fn)}</b>${rarOf(s.p.u)}${s.own ? ' <em>tu reliquia</em>' : ''}${s.need ? ' <em class="need">te falta</em>' : store.get(s.i.u).parts?.[s.p.u] ? ' <em>ya la tenías</em>' : ''}${s.pl != null ? ` <em>${s.pl} pl</em>` : ''}${s.best ? ' ' + recommended : ''}</span>
  </button>` : `
  <button class="pick-reward${s.best ? ' best' : ''}" data-rn="${esc(s.n)}"${rarAt(s.n)}>${noFace}<span><b>${esc(s.n)}</b>${rarOf(s.n)}${s.own ? ' <em>tu reliquia</em>' : ''}${s.pl != null ? ` <em>${s.pl} pl</em>` : ''}${s.best ? ' ' + recommended : ''}</span></button>`).join('');
}
export function renderSeen() {
  const el = document.getElementById('reward-seen');
  if (el) el.innerHTML = seenHtml();
}

let asked = null;   // la ronda por la que se abrió la ventana; null si la abriste tú desde el historial
/** De qué ronda es el botón que tocaste, o null: los de tu pantalla son de la que se leyó; los demás, de la que abrió la ventana si no salió otra después. */
export const roundOf = b => (seen.done ? null : b.closest('#reward-seen') ? seen.round : asked && (trip.rounds.at(-1) || asked) === asked ? asked : null);
export function openRewardPicker(catalog, round = null) {
  const dlg = document.getElementById('reward');
  asked = round;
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

/** La hora es el nombre de cada recompensa: dos en el mismo instante no pueden compartirla. */
function stamp() { const used = new Set((store.data.history || []).map(h => h.t)); let t = Date.now(); while (used.has(t)) t++; return t; }
/**
 * Registra lo que te salió, en un solo lugar: si a ese objeto todavía le falta la pieza, queda apartada para él;
 * si ya la tenías, va a tus piezas sueltas del Inventario. Si pide varias iguales, se juntan sueltas hasta completar.
 * En el historial, marked: quedó apartada (q: cuántas usó) · to: 'stock' suelta en tu inventario, 'spare' en tu lista de venta.
 * round: la ronda de fisura en que salió, si se sabe.
 */
export function recordReward(catalog, itemU, partU, name, round) {
  if (round && name) round.got = name;
  if (name) { store.addHistory({ t: stamp(), n: name, marked: false }); return name; }
  const i = catalog.items.find(x => x.u === itemU);
  const p = i?.parts.find(x => x.u === partU);
  if (!p) return null;
  if (round) {
    const told = round.fin === partU && !round.got && store.data.history?.some(h => h.t === round.finT);   // el fin de misión ya la registró por esta ronda y no lo deshiciste
    round.got = partU;
    if (told) return p.fn;
  }
  trip.list.push({ u: partU, t: Date.now(), part: trip.part });
  const q = split(i, new Map(catalog.items.map(x => [x.u, x]))).parts.find(x => x.u === partU)?.q || 1;
  const wants = !store.get(itemU).parts?.[partU] && !['owned', 'building'].includes(store.status(itemU));
  let marked = wants && q === 1;
  if (marked) store.togglePart(itemU, partU);
  else { store.addQty('stock', partU, 1); marked = wants && store.useStock(itemU, [{ u: partU, q }]) > 0; }
  store.addHistory({ t: stamp(), u: itemU, pu: partU, n: p.fn, marked, ...(marked ? q > 1 && { q } : { to: 'stock' }) });
  diary.add('mark', { n: p.fn });
  return p.fn;
}

/** Registra lo que se vio en el fin de misión (scanMission), sin repetir lo que ya se registró en sus fisuras. Devuelve los nombres de lo nuevo. */
export function recordMission(catalog, hits) {
  const names = [];
  for (const h of hits) {
    const u = h.p.u, relic = (catalog.relics || []).some(r => r.r.some(w => (rewardTarget(w.u)?.part || w.u) === u));
    // Lo que no sale de reliquias no tiene ronda que lo explique: solo se descarta si es la misma pantalla leída otra vez.
    const had = trip.list.filter(x => x.u === u && (relic || Date.now() - x.t < 60000));
    const now = had.filter(x => x.part === trip.part).length;
    const free = trip.rounds.filter(r => r.part === trip.part && !r.got && !r.fin), due = free.filter(r => r.offer?.has(u));   // rondas que la ofrecieron y quedaron sin registrar
    if (relic && !now && !due.length) due.push(...free.filter(r => (r.known || 0) < (r.ids.size || 4)).slice(-1));   // o la que no se pudo leer completa
    let add = Math.max(h.n - had.length, Math.min(due.length, h.n - now));
    if (!h.exact) add = Math.min(add, had.length ? due.length : Math.max(1, due.length));   // un nombre repetido en pantalla no prueba que sean dos
    for (let k = 0; k < add; k++) {
      const name = recordReward(catalog, h.i.u, u), r = due[k] || free.filter(r => !r.fin).at(-1);
      if (name) names.push(name);
      if (r) Object.assign(r, { fin: u, finT: store.data.history[0].t });
    }
  }
  return names;
}

/** Dónde quedó lo último que se registró, en una frase. names: si fueron varias. */
export function savedText(name, h = store.data.history?.[0]) {
  return h?.marked ? `Marcado: ${name}` : h?.to === 'stock' ? `A tu inventario: ${name}` : `En tu historial: ${name}`;
}
const WENT = { stock: 'a tu inventario', spare: 'a tu lista de venta' };

export function undoReward(t) {
  const h = (store.data.history || []).find(x => x.t === t);
  if (!h) return;
  if (h.marked && store.get(h.u).parts?.[h.pu]) { store.togglePart(h.u, h.pu); if (h.q > 1) store.addQty('stock', h.pu, h.q - 1); }
  if (h.to === 'stock') {
    // Si ya no está suelta es porque otra completó el par y se apartaron juntas: se separan y se quita solo esta.
    const pair = !(store.data.stock?.[h.pu] > 0) && store.data.history.find(x => x.marked && x.q > 1 && x.pu === h.pu && x.t !== t && store.get(x.u).parts?.[x.pu]);
    if (pair) { store.togglePart(pair.u, pair.pu); store.addQty('stock', h.pu, pair.q - 1); store.tagHistory(new Set([pair.t]), { marked: false, to: 'stock', q: undefined }); }
    else store.addQty('stock', h.pu, -1);
  }
  if (h.to === 'spare') { const s = store.data.spare?.find(x => x.slug === h.slug); if (s) setSpareQty(s.slug, s.q - 1); }
  store.removeHistory(t);
  diary.add('undo', { n: h.n });
}

// ---------- Historial ----------
export function renderHistory(el) {
  const list = (store.data.history || []);
  const today = new Date().toDateString();
  const todays = list.filter(h => new Date(h.t).toDateString() === today);
  el.innerHTML = `
    <div class="shop-head"><h2>Recompensas registradas</h2>
      <span class="shop-stats"><span><b>${todays.length}</b> hoy</span><span><b>${list.length}</b> en total</span></span>
      <button class="btn ghost" id="reward-open">${icon('plus')}Registrar una recompensa</button></div>
    ${list.length ? `<div class="history">${list.slice(0, 25).map(h => `
      <div class="hist-row"><i>${icon(h.u ? 'reward' : 'relics')}</i><time>${new Date(h.t).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
        <span><span>${esc(h.n)}</span>${h.marked || h.to ? ` <small>${h.marked ? 'apartada para su objeto' : WENT[h.to] || ''}</small>` : ''}</span><button class="link" data-undo="${h.t}">Deshacer</button></div>`).join('')}</div>`
      : '<p class="hint">Cuando abras reliquias con el lector de EE.log encendido (en Apariencia), aquí quedará lo que te salió.</p>'}`;
}

export function rewardNotify() {
  notify('Recompensas de fisura', 'Abre Alfa Fang y toca lo que te salió para marcarlo.');
}

// ---------- Fin de misión ----------
// EE.log avisa cuando se dan las recompensas, pero no dice cuáles. La pantalla dura entre 10 y 17 segundos
// (medido en registros reales), así que se lee enseguida y cada 2,5 s. En misiones largas el aviso sale
// varias veces: cada uno vuelve a empezar la lectura.
export const mission = { run: 0, err: '' };   // err: por qué no se pudo leer la última
export function cancelMissionScan() { mission.run++; }

function missingParts(catalog) {
  const need = neededParts(), out = [];
  for (const i of catalog.items) for (const p of i.parts) if (!p.res && need.has(p.u) && !store.get(i.u).parts?.[p.u]) out.push({ i, p });
  return out;
}

/** Lee la pantalla de fin de misión y devuelve las piezas de tus metas que aparecen (sin marcarlas). */
export async function scanMission(catalog, { tries = 10, every = 2500, first = 1000 } = {}) {
  const run = ++mission.run;
  const found = new Map();
  let left = tries;
  let err = '', ms = 0, last = [];
  mission.err = '';
  if (otherLang()) { mission.err = NO_LANG; diary.add('fin', { err: NO_LANG }); return []; }
  const es = await spanish();
  for (let k = 0; k < left; k++) {
    await new Promise(r => setTimeout(r, k ? every : first));
    if (run !== mission.run) return [];
    const parts = missingParts(catalog);
    if (!parts.length) { if (!found.size && !ms) diary.add('nogoal'); break; }   // no te falta nada: ni se mira la pantalla
    let lines;
    try { lines = await rewardOcr(); } catch (e) { err = String(e.message || e); continue; }   // juego minimizado, tapado o cargando
    if (run !== mission.run) return [];
    ms++; if (!found.size && lines.length >= last.length) last = lines;
    for (const h of matchMissionParts(parts, lines, es)) {
      if (!found.size) left = Math.min(left, k + 3);           // dos lecturas más por si faltaba algo
      if (!found.size) last = lines;
      if (!(found.get(h.p.u)?.n >= h.n)) found.set(h.p.u, h);
    }
  }
  const hits = [...found.values()].map(h => h.p.fn);
  if (ms || err) diary.add('fin', ms ? { hits, text: textOf(last) } : { err });
  if (!ms) mission.err = err;
  return [...found.values()];
}

// ---------- Ensayo ----------
/** Muestra cómo se ve cada cosa sin abrir el juego y sin guardar nada. Pasa por el mismo lector de nombres. */
export function rehearse(catalog, id) {
  if (id === 'mission') {
    const all = catalog.items.flatMap(i => i.parts.filter(p => !p.res).map(p => ({ i, p })));
    const pick = [...missingParts(catalog), ...all.filter(x => /^Rhino Chassis/.test(x.p.efn))];
    const hit = pick.find(one => matchMissionParts([one], [[one.p.fn, .4, .4, .2, .02]]).length);
    if (hit) notify('Ensayo', `Así te aviso: marqué ${hit.p.fn} de la misión.`);
    return !!hit;
  }
  // Cuatro recompensas de reliquias: una de tus metas, si hay, y otras tres distintas.
  const need = neededParts(), pool = [], used = new Set();
  const take = w => { const t = rewardTarget(w.u); if (t && !used.has(t.item.u) && pool.length < 4) { used.add(t.item.u); pool.push(w); } };
  const all = (catalog.relics || []).filter(r => !r.v).flatMap(r => r.r);
  all.filter(w => need.has(rewardTarget(w.u)?.part)).slice(0, 1).forEach(take);
  for (const w of all) take(w);
  const lines = pool.map((w, k) => [w.n, .14 + k * .2, .5, .12, .02]);
  const got = matchRewards(catalog, lines);
  Object.assign(seen, { list: fill(got), at: Date.now(), round: null, read: got.length, done: true, fake: true, status: 'Ensayo: nada de esto se guarda.' });
  pickBest(); openRewardPicker(catalog);
  return got.length === 4;
}
export function endRehearsal() {
  if (seen.fake) Object.assign(seen, { list: [], at: 0, fake: false, status: '' });
}
