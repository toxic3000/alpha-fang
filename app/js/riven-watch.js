// Vigilante de Rivens (motor, sin pantalla): consulta por turnos las búsquedas guardadas y avisa cuando sale un Riven como los que pediste o baja de precio.
// Solo lee anuncios públicos: no compra, no publica y no escribe a nadie. Lo que se decide está en riven-watch-core.js, y ahí mismo, cómo es una búsqueda (S), un hallazgo (F) y lo guardado.
//
//   import { watch } from './riven-watch.js'
//   watch.index(catalog)      el catálogo, cuando llega o cambia             watch.start() / watch.stop()      start() se llama una vez, al abrir; al cerrar la página se detiene solo
//   watch.list() → [{ …S, run: { last, next, n, cut, err, found: [F], fresh: cuántos sin ver } }]
//   watch.status() → { state, until, on, active, saved, unseen, perHour, told }
//        state: 'stopped' · 'off' apagado por ti · 'empty' sin búsquedas activas · 'nodata' no se leyeron los datos · 'quiet' en silencio · 'offline' sin internet
//               'wait' Market pidió esperar · 'retry' no contestó · 'asking' consultando ahora · 'idle' esperando turno.      until: hasta cuándo (wait y retry) o cuándo toca la siguiente (idle); 0 si no se sabe
//   await watch.save(S sin id para una nueva, o con él) → { ok: true, id } | { ok: false, errs: [{ field, why }] }      field: los de checkSearch, 'list' si ya no caben o 'data' si no hay datos
//   watch.toggle(id, on) → { ok, why? }      watch.remove(id) → lo que quitó, para devolverlo con watch.restore(x)      watch.checkNow(id) → { ok, why?: 'off' | 'soon' | 'wait' | 'offline' | 'busy' }
//   watch.seenAll(id?) marca como vistos      watch.clear(id) vacía sus hallazgos (no los vuelve a avisar)      watch.setOn(bool)      watch.setPerHour(1–30)
//   watch.onChange(fn) → función para dejar de escuchar
//   watch.netBack()           ya hay red otra vez: quita la espera por falta de conexión (la que pidió Market se respeta). También lo hace solo con el evento online
//   watch.noteAds(n), watch.adsRoom()      para que la búsqueda a mano de la sección Rivens cuente en las 10 por minuto: apunta cada consulta y pregunta si queda lugar
//   createWatch({ … }) otro vigilante con reloj, red, datos y avisos de mentira (pruebas)
//
// Cada cuánto. Una consulta por turno y mínimo 30 s entre dos; cada búsqueda, cada 5 minutos o más (10 de fábrica) con hasta 20 % de variación. Con el tope de 8 activas, de
// fábrica son menos de una por minuto. Pasa por la fila de market.js (rivenAds), que ante un 429 reintenta hasta 3 veces por su cuenta: por eso una falla cuenta como 4 consultas y solo
// se empieza con 4 lugares libres. Si falla, todo el vigilante espera 2, 4, 8… hasta 60 minutos, aunque cierres y abras la app; a la primera que contesta, vuelve a lo normal.
// Si lo que falló fue la red, «Consultar ahora» sí prueba, y la espera se quita al volver la conexión. Si Market pidió esperar (429), no hay atajo.
//
// Ventana oculta: SÍ sigue. Es cuando más sirve, porque estás jugando, y es lo mismo que hacen los demás avisos. Chromium frena los temporizadores de una página que considera oculta: a uno
// por segundo y, tras 5 minutos, a uno por minuto (developer.chrome.com/blog/timer-throttling-in-chrome-88). Por eso nada se cuenta en vueltas: cada una mira la hora y hace, como mucho, una
// consulta. En el peor caso, con 8 búsquedas de 5 minutos, cada una se atiende cada 8 o 9; el aviso sale igual. Tauri no le dice a WebView2 que la ventana está escondida o minimizada (wry 0.58), así
// que quizá ni la frene; no dependemos de ello. Con «seguir junto al reloj» también corre; si la cierras de verdad, se detiene.
//
// Al volver tras horas apagada o con la PC dormida: se ponen al día una por una y todo lo encontrado sale en UN aviso. En silencio (el de Avisos) no consulta ni avisa, y al terminar uno largo se hace lo mismo.
import { store } from './store.js';
import { notify } from './net.js';
import { rivenAds } from './market.js';
import { GONE } from './market-core.js';
import { isQuiet } from './alarms-core.js';
import { loadGameData } from './game-data.js';
import { makeData } from './build-stats.js';
import { makeRivens, cleanAds, isCut } from './riven-core.js';
import * as core from './riven-watch-core.js';

const { LIM } = core, MIN = 6e4, HOUR = 60 * MIN;
const TICK = 15000, START = 45000, WAKE = 20000, ASLEEP = 30 * MIN, AWAY = 2 * HOUR, BACK = 15 * MIN, AGAIN = MIN;

/** Los avisos de siempre: el de Windows y la lista «Últimos avisos». */
function tell(list, now) {
  for (const x of list) notify(x.title, x.body);
  store.setAlarms({ log: [...list.map(x => ({ t: now, title: x.title, body: x.body })), ...store.alarms().log].slice(0, 40) });
}
/** { R, item(slug, u) }: el objeto con el que se califica: la variante elegida, una que tengas o la primera. */
async function readKit(catalog) {
  const raw = await loadGameData(), R = makeRivens({ rivens: raw.rivens, stats: raw.stats, catalog }, makeData({ catalog, ...raw }));
  return { R, item: (slug, u) => { const l = R.itemsOf(slug); return l.find(i => i.u === u) || l.find(i => store.status(i.u) === 'owned') || l[0] || null; } };
}

export function createWatch({
  data = { get: () => store.data.rivenWatch, set: v => { store.data.rivenWatch = v; }, save: () => store.save() },
  ask = (path, alive, fresh) => rivenAds(path, { alive, fresh }), deliver = tell, quiet = now => isQuiet(store.alarms(), now), online = () => globalThis.navigator?.onLine !== false,
  kit = readKit, now = Date.now, random = Math.random, every = (fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id); },
} = {}) {
  const budget = core.createBudget(), fans = new Set();
  let catalog = null, K = null, kitAsk = null, kitBad = 0, mine = null, stopTimer = null, asking = null, free = 0, lastTick = 0, back = null, manual = null, hushed = false;

  /** Lo guardado, revisado una vez; si se restauró un respaldo es otro objeto y se vuelve a revisar. */
  function W() {
    const v = data.get();
    if (!mine || v !== mine) { mine = core.cleanWatch(v); core.fixClock(mine, now()); data.set(mine); }
    return mine;
  }
  const at = id => W().list.find(s => s.id === id) || null;
  const saved = () => { data.save(); changed(); };
  const changed = () => { for (const f of fans) try { f(); } catch (e) { console.warn('vigilante', e); } };
  const active = () => W().list.filter(s => s.on);

  /* ---------- datos del juego: solo se leen si hay algo que vigilar ---------- */
  function ready() {
    if (!catalog) return Promise.reject(new Error('sin catálogo'));
    if (K?.of === catalog) return Promise.resolve(K);
    if (kitAsk?.of === catalog) return kitAsk.p;
    const of = catalog, p = Promise.resolve().then(() => kit(of)).then(k => { kitAsk = null; kitBad = 0; k = { ...k, of }; if (catalog === of) K = k; return k; }, e => { kitAsk = null; kitBad = now(); throw e; });
    kitAsk = { of, p };
    return p;
  }

  /* ---------- la vuelta ---------- */
  /** Una vuelta: da los avisos pendientes y hace, como mucho, una consulta. */
  async function tick() {
    if (!stopTimer) return;
    const t = now(), w = W();
    if (lastTick && (t - lastTick > ASLEEP || t < lastTick - MIN)) { core.fixClock(w, t); free = t + WAKE; cameBack(t); }   // la PC durmió, o le movieron la hora
    lastTick = t;
    const hush = quiet(t); if (hushed && !hush) cameBack(t);   // terminó el silencio: lo de esas horas sale junto
    hushed = hush;
    if (manual && !at(manual)?.on) manual = null;
    if (asking) return;
    flush(t);
    if (!w.on || !online() || t < free || (t < w.hold.until && !(manual && w.hold.why === 'net'))) return;
    const s = manual ? at(manual) : hush ? null : core.pickDue(w, t);
    if (!s || budget.room(t) < LIM.cost || (kitBad && t - kitBad < 5 * MIN)) return;
    const me = asking = { id: s.id };   // stop() lo cambia: lo que llegue después ya no cuenta
    changed();
    try { await run(s, () => asking === me && !!at(s.id)?.on); }
    catch (e) { console.warn('vigilante', e); if (asking === me && at(s.id)) { W().runs[s.id].next = core.nextAt(s, now(), random); data.save(); } }
    finally { if (asking === me) { asking = null; free = now() + LIM.space; if (manual === s.id) manual = null; flush(now()); changed(); } }
  }
  async function run(s, alive) {
    const k = await ready().catch(() => null); if (!k || !alive()) return;
    const key = JSON.stringify(s), path = core.searchPath(s);
    budget.note(now());
    let x = null, err = null;
    try { x = await ask(path, alive, manual === s.id); } catch (e) { err = e; if ((e?.message || e) === GONE) return; }
    const t = now(); if (!x || x.old) budget.note(t, LIM.cost - 1);
    if (!alive()) return;
    const w = W(), now2 = at(s.id), r = w.runs[s.id];
    if (!x || x.old) {   // old: market.js devolvió lo guardado porque Market no contestó; x.why dice qué falló
      const why = err ? core.failOf(err) : core.failOf(x.why) === 'busy' ? 'busy' : 'net', again = manual === s.id && why === 'net' && w.hold.why === 'net' && t < w.hold.until;
      if (why === 'bad') { r.err = 'bad'; r.next = t + 6 * HOUR; } else if (again) r.next = core.nextAt(s, t, random);   // la pediste tú y sigue sin red: la espera no crece
      else { w.hold = { n: Math.min(20, w.hold.n + 1), until: 0, why }; w.hold.until = t + core.waitFor(w.hold.n, random); r.next = core.nextAt(s, t, random); }   // al volver, primero las demás
      return data.save();
    }
    w.hold = { n: 0, until: 0, why: '' };
    if (JSON.stringify(now2) !== key) return void data.save();   // la cambiaste mientras contestaba: su turno sigue pendiente
    const hits = core.sift(cleanAds(x.data, k.R), s, k.R, k.item(s.weapon, s.u)), ids = new Set(hits.map(h => h.ad.id));
    const fresh = core.news(hits, r, t, w.list.filter(o => o.id !== s.id).map(o => w.runs[o.id])), again = new Set(fresh.map(f => f.id));
    Object.assign(r, { last: t, next: core.nextAt(s, t, random), cut: isCut(x.data), err: '' });
    // Lo que esperaba aviso y ya no está (se vendió, subió o su dueño se fue) no se avisa.
    w.pend = [...w.pend.filter(p => !again.has(p.id) && (p.sid !== s.id || ids.has(p.id))), ...fresh.map(f => ({ ...f, sid: s.id, weapon: s.weapon }))].slice(-LIM.pend);
    data.save();
  }

  /* ---------- avisar ---------- */
  /** Si llevaba horas sin mirar, se espera a que todas se pongan al día para dar un solo aviso. */
  function cameBack(t) {
    const ids = active().filter(s => { const l = W().runs[s.id].last; return l && t - l > AWAY; }).map(s => s.id);
    back = ids.length ? { ids, t, until: t + BACK } : null;
  }
  function flush(t) {
    const w = W(), late = back && t < back.until && back.ids.some(id => at(id)?.on && w.runs[id].last < back.t), join = !!back;
    if (late || !w.on || !K || quiet(t)) return;
    back = null; if (!w.pend.length) return;
    w.told = w.told.filter(x => x <= t && t - x < HOUR);
    const live = w.pend.filter(p => t - p.at < LIM.pendAge && at(p.sid)?.on), list = core.notices(live, K.R, w.perHour - w.told.length, join);
    if (live.length && !list.length) return;   // ya van los de esta hora: se juntan para el siguiente
    w.pend = []; w.told.push(...list.map(() => t));
    data.save();
    if (list.length) deliver(list, t);
  }

  /** Si se pausa o se quita una búsqueda, lo que tenía por avisar pasa a otra activa que también lo encontró. Lo que nadie más encontró se queda como estaba. */
  function handOver(w, id) {
    w.pend = w.pend.flatMap(p => {
      const has = o => w.runs[o.id].found.find(f => f.id === p.id && !f.gone), o = p.sid === id && w.list.find(s => s.id !== id && s.on && has(s));
      return !o ? [p] : w.pend.some(q => q.sid === o.id && q.id === p.id) ? [] : [{ ...p, sid: o.id, weapon: o.weapon, score: has(o).score }];
    });
  }
  /** Volvió la conexión: no se sigue esperando por una falla de red. */
  function netBack() { const w = W(); if (w.hold.why !== 'net') return; w.hold = { n: 0, until: 0, why: '' }; saved(); }

  /* ---------- lo que usa la pantalla ---------- */
  function start() {
    if (stopTimer) return;
    const t = now(); lastTick = t; free = Math.max(free, t + START); core.fixClock(W(), t); cameBack(t);
    stopTimer = every(() => { tick().catch(e => console.warn('vigilante', e)); }, TICK);
    globalThis.addEventListener?.('pagehide', stop); globalThis.addEventListener?.('online', netBack);
    changed();
  }
  function stop() {
    if (!stopTimer) return;
    stopTimer(); stopTimer = null; asking = null; manual = null;
    globalThis.removeEventListener?.('pagehide', stop); globalThis.removeEventListener?.('online', netBack);
    changed();
  }
  const room = () => active().length < LIM.on;
  async function save(x) {
    const s = core.cleanSearch(x); if (!s) return { ok: false, errs: [{ field: 'weapon', why: core.TXT.weapon }] };
    const k = await ready().catch(() => null); if (!k) return { ok: false, errs: [{ field: 'data', why: 'No se pudieron leer los datos de los Rivens. Cierra y abre la app.' }] };
    s.weapon = k.R.weapon(s.weapon)?.slug || s.weapon;
    const errs = core.checkSearch(s, k.R, k.item(s.weapon, s.u)); if (errs.length) return { ok: false, errs };
    const w = W(), old = s.id && at(s.id);
    if (!old && w.list.length >= LIM.saved) return { ok: false, errs: [{ field: 'list', why: core.say('full', LIM.saved) }] };
    if (s.on && !old?.on && !room()) return { ok: false, errs: [{ field: 'list', why: core.say('many', LIM.on) }] };
    if (!old) { let n = now(); do s.id = 'w' + (n++).toString(36); while (w.runs[s.id]); }
    if (old) handOver(w, s.id);
    // Otra arma es otra búsqueda. Si cambian las condiciones, se consulta en el siguiente turno, pero lo ya avisado no se repite; lo que aún esperaba aviso se mira otra vez.
    if (!old || old.weapon !== s.weapon) w.runs[s.id] = core.blankRun(); else { w.runs[s.id].next = 0; for (const p of w.pend) if (p.sid === s.id) delete w.runs[s.id].seen[p.id]; }
    w.runs[s.id].err = ''; w.pend = w.pend.filter(p => p.sid !== s.id);
    w.list = old ? w.list.map(o => (o.id === s.id ? s : o)) : [...w.list, s];
    saved();
    return { ok: true, id: s.id };
  }
  function toggle(id, on) {
    const s = at(id); if (!s) return { ok: false };
    if (on && !s.on && !room()) return { ok: false, why: core.say('many', LIM.on) };
    s.on = !!on; if (!on) handOver(W(), id); saved();
    return { ok: true };
  }
  function remove(id) {
    const w = W(), s = at(id); if (!s) return null;
    const out = { s, run: w.runs[id], i: w.list.indexOf(s) };
    handOver(w, id);
    w.list = w.list.filter(o => o !== s); delete w.runs[id]; w.pend = w.pend.filter(p => p.sid !== id);
    saved();
    return out;
  }
  function restore(x) {
    const w = W(); if (!x?.s || at(x.s.id) || w.list.length >= LIM.saved) return false;
    w.list = [...w.list.slice(0, x.i), { ...x.s, on: x.s.on && room() }, ...w.list.slice(x.i)]; w.runs[x.s.id] = x.run;
    saved();
    return true;
  }
  /** Adelanta su turno, con los mismos topes. En silencio también consulta (la estás viendo), pero no avisa. */
  function checkNow(id) {
    const w = W(), s = at(id), t = now(); if (!s?.on || !w.on || !stopTimer) return { ok: false, why: 'off' };
    if (!online()) return { ok: false, why: 'offline' };
    if (t < w.hold.until && w.hold.why !== 'net') return { ok: false, why: 'wait' };
    if (asking || manual) return { ok: false, why: 'busy' };
    if (t - w.runs[id].last < AGAIN) return { ok: false, why: 'soon' };
    manual = id; tick().catch(e => console.warn('vigilante', e));
    return { ok: true };
  }
  function seenAll(id) { const w = W(); let n = 0; for (const s of w.list) if (!id || s.id === id) for (const f of w.runs[s.id].found) if (f.un) { f.un = false; n++; } if (n) saved(); return n; }
  function clear(id) { const w = W(); if (!at(id)) return; w.runs[id].found = []; w.pend = w.pend.filter(p => p.sid !== id); saved(); }
  function status() {
    const w = W(), t = now(), l = active(), next = l.length ? Math.max(free, Math.min(...l.map(s => w.runs[s.id].next))) : 0;
    const state = !stopTimer ? 'stopped' : !w.on ? 'off' : !l.length ? 'empty' : asking ? 'asking' : !online() ? 'offline' : kitBad ? 'nodata' : quiet(t) ? 'quiet' : t < w.hold.until ? (w.hold.why === 'busy' ? 'wait' : 'retry') : 'idle';
    return { state, until: state === 'wait' || state === 'retry' ? w.hold.until : state === 'idle' ? next : 0, on: w.on, active: l.length, saved: w.list.length, unseen: w.list.reduce((n, s) => n + w.runs[s.id].found.filter(f => f.un).length, 0), perHour: w.perHour, told: w.told.filter(x => x <= t && t - x < HOUR).length };
  }
  return {
    index(c) { catalog = c; K = null; }, start, stop, tick, status, netBack, save, toggle, remove, restore, checkNow, seenAll, clear,
    list: () => W().list.map(s => { const { seen, ...r } = W().runs[s.id]; return { ...s, run: { ...r, fresh: r.found.filter(f => f.un).length } }; }),
    setOn(on) { W().on = !!on; saved(); }, setPerHour(n) { W().perHour = Math.min(LIM.perHour[2], Math.max(LIM.perHour[0], Math.floor(n) || LIM.perHour[1])); saved(); },
    onChange(fn) { fans.add(fn); return () => fans.delete(fn); },
    noteAds: (n = 1) => budget.note(now(), n), adsRoom: () => budget.room(now()) > 0,
  };
}
export const watch = createWatch();
