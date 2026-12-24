// Franja de arriba: ciclos, la fisura que te sirve y Baro, en todas las secciones; al tocarla, el detalle con sus avisos. La cuenta está en skybar-core.js.
// No tiene temporizador propio: app.js llama a tickSky() en su vuelta de cada segundo, y solo cambia el texto de las cuentas regresivas.
// La franja se vuelve a armar cuando algo de verdad cambia (un ciclo, una fisura, tus datos), no con cada segundo.
import { store } from './store.js';
import { world, offline, missionName, nodeName, CYCLE_RULES } from './world.js';
import { neededParts, usefulChance } from './relics.js';
import { renderAlarms } from './alarms.js';
import * as al from './alarms-core.js';
import * as core from './skybar-core.js';
import { skyIcon, skyTone } from './look-a.js';
import { eraIcon, timeBar } from './art.js';
import { icon } from './icons.js';
import { badge } from './look.js';
import { t, locale } from './i18n.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIN = 60000;
let hooks = {}, relics = [];
export const indexSky = c => { relics = c.relics || []; };
export const skyPrefs = () => core.cleanPrefs(store.setting('sky'));
const setPrefs = change => { store.setSetting('sky', { ...skyPrefs(), ...change }); renderSky(); hooks.prefs?.(); };

/* ---------- los datos, a la hora de esta PC ---------- */
const skew = () => core.skewOf(world.data, world.at);
/** Hora buena y la función que regresa una hora buena a la del reloj de esta PC, que es la que usan las cuentas. */
const clock = () => { const k = skew(), now = Date.now() + k; return { now, back: x => x && { ...x, from: x.from - k, end: x.end - k, ...(x.to && { to: x.to - k }) } }; };
const hhmm = ms => new Date(ms).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const when = ms => new Date(ms).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const stateName = (cyc, st) => al.CYCLE_NAMES[cyc][1][st];
const clockHtml = (x, cls = '') => `<span class="sky-t${cls ? ' ' + cls : ''}" data-no-tr data-end="${x.end}"></span>`;

/** Tus reliquias y las que te faltan, de mejor a peor, como las pide pickFissure. */
function relicSides() {
  const need = neededParts(), goal = [], mine = [], miss = [];
  for (const r of relics) {
    const q = store.relicCount(r.n), c = need.size ? usefulChance(r, need, 0) : 0;
    if (q > 0) (c > 0 ? goal : mine).push({ n: r.n, e: r.e, c, q }); else if (c > 0 && !r.v) miss.push({ n: r.n, e: r.e, c });
  }
  const best = (a, b) => b.c - a.c || (b.q || 0) - (a.q || 0) || a.n.localeCompare(b.n);
  return { goal: goal.sort(best), mine: mine.sort(best), need: miss.sort(best) };
}

/** Las piezas que se ven, en tu orden: { key, ico, tone, name, own, short, val, end, from, tip, alarm }. Lo que falta en los datos se dice; nunca se inventa. */
export function skyItems() {
  const d = world.data, { now, back } = clock();
  if (!d) return [];
  return core.shown(skyPrefs()).map(key => {
    if (key === 'baro') {
      const b = back(core.baroAt(d, now)), it = { key, ico: icon('ducat'), name: 'Baro', short: 'Baro', alarm: 'baro' };
      if (!b) return { ...it, val: 'Sin datos', tip: 'Baro: sin datos por ahora' };
      if (b.st === 'gone') return { ...it, val: 'Ya se fue', tip: 'Baro ya se fue' };
      return b.st === 'soon' ? { ...it, val: 'Llega en', tip: `Baro llega a ${b.relay}: ${when(b.end)}`, end: b.end, from: 0 }
        : { ...it, hot: true, name: `Baro en ${b.relay}`, val: 'Se va en', brief: b.relay, tip: `Baro está en ${b.relay} y se va: ${when(b.end)}`, end: b.end, from: b.from };
    }
    if (key === 'fissure') {
      const list = core.fissures(d, now), p = core.pickFissure(list, relicSides(), now), it = { key, ico: icon('relics'), name: 'Fisuras', short: 'Fisuras' };
      const n = list.filter(f => f.kind === 'normal').length;
      if (!p) return { ...it, val: !list.length ? (world.error ? 'Sin datos al día' : 'Ninguna abierta') : n === 1 ? '1 abierta' : `${n} abiertas`, tip: list.length ? 'Fisuras abiertas ahora' : 'Ahora no hay fisuras que mostrar', edge: Math.min(...list.map(f => back(f).end)) };
      const f = back(p.f), own = p.why !== 'need', m = missionName(f.mis);
      return { ...it, why: p.why, ico: eraIcon(f.tier) || it.ico, hot: p.why === 'goal', name: own ? `Abre tu ${p.r.n}` : `Fisura ${f.tier}`, short: own ? p.r.n : f.tier, own: true, val: m, end: f.end, from: f.from, edge: f.end - core.ENOUGH,
        tip: own ? `Abre tu ${p.r.n} en ${m}, hasta las ${hhmm(f.end)}` : `Fisura ${f.tier}, ${m}: ahí se abren reliquias que te faltan. Hasta las ${hhmm(f.end)}`, alarm: `fis:${f.tier}:${f.raw}:normal`, bell: `Avisarme de otra fisura ${f.tier} de ${m}` };
    }
    const [cyc, name] = core.PLACES[key], c = back(core.cycleAt(d[cyc], CYCLE_RULES[cyc], now)), it = { key, place: true, name, short: name, own: true };
    if (!c) return { ...it, ico: icon('world'), val: 'Sin datos', tip: `${name}: sin datos por ahora` };
    const val = stateName(cyc, c.state);
    return { ...it, ico: skyIcon(c.state), tone: skyTone(c.state), val, end: c.end, from: c.from, tip: `${name}: ${val}, hasta las ${hhmm(c.end)}`, alarm: `cycle:${cyc}:${c.next}`, next: stateName(cyc, c.next) };
  });
}
const ago = () => al.span(Math.max(MIN, Date.now() - world.at));
/** Sin conexión, sin respuesta o con la hora de la PC en duda: { short, val, text } o null. */
export function skyNote() {
  if (world.error) return world.data ? { short: navigator.onLine ? 'Sin respuesta' : 'Sin conexión', val: `Hace ${ago()}`, text: `${offline()}: ves lo guardado hace ${ago()}. Los ciclos se calculan solos; puede haber fisuras nuevas que no salen aquí.` }
    : { short: navigator.onLine ? 'Sin respuesta' : 'Sin conexión', val: 'Sin datos del mundo', text: 'No se pudo leer el mundo en vivo. Revisa tu conexión.' };
  if (skew()) return { short: 'Revisa la hora', val: 'Tu PC va atrasada', text: `La hora de tu PC va atrasada unos ${al.span(skew())}. Aquí ya se corrigió, pero otros tiempos de la app y tus avisos pueden salir mal: ponla en hora en Windows.` };
  if (world.data && core.doubt(world.data, world.at)) return { short: 'Tiempos en duda', val: 'Revisa la hora', text: 'Los datos llegaron con una hora muy vieja: el servicio va atrasado o la hora de tu PC está adelantada. Los tiempos pueden salir mal.' };
  return null;
}

/* ---------- avisos de un toque (los mismos de la pestaña Avisos) ---------- */
export const skyAlarmOn = id => core.alarmOn(store.alarms(), id);
/** Prende o apaga un aviso. Lo que ya está abierto lo estás viendo: no se avisa de eso, sino de lo siguiente. */
export function skyAlarm(id) {
  const c = store.alarms(), change = core.flipAlarm(c, id), now = Date.now(), k = id.split(':')[0];
  if (!core.alarmOn(c, id)) {
    const open = k === 'cycle' ? al.cyclesDue(world.data, { cycles: [id.slice(6)] }, CYCLE_RULES, now) : k === 'fis' ? al.fissuresDue(world.data, { fis: [core.ruleOf(id)] }, now) : k === 'baro' ? al.baroDue(world.data, now).filter(x => x.id === 'b:in') : [];
    if (open.length) change.sent = { ...c.sent, ...Object.fromEntries(open.map(x => [x.id, x.at])) };
  }
  store.setAlarms(change);
  renderAlarms();
  return skyAlarmOn(id);
}
const bell = (id, label) => { const on = skyAlarmOn(id); return `<button class="sky-bell" data-sky-al="${esc(id)}" data-fk="b:${esc(id)}" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}">${icon('alarms')}${on ? icon('check') : ''}</button>`; };
const alChip = (id, text, ico = '') => { const on = skyAlarmOn(id); return `<button class="chip${on ? ' active' : ''}" data-sky-al="${esc(id)}" data-fk="c:${esc(id)}" aria-pressed="${on}">${on ? icon('check') : ico || icon('alarms')}<span>${text}</span></button>`; };

/* ---------- franja ---------- */
let bar = null, last = '', due = Infinity, seenAt = 0, tried = 0, minute = 0;
const itemHtml = x => `<button class="sky-i${x.hot ? ' hot' : ''}" data-sky="${x.key}" ${x.tone ? `data-tone="${x.tone}"` : ''} aria-haspopup="dialog" aria-label="${esc(t(x.tip))}" title="${esc(t(x.tip))}">
  ${x.ico}<span class="sky-b"><small>${esc(t(x.name))}</small> <span class="sky-v"><b>${esc(t(x.val))}</b>${x.end ? ` ${clockHtml(x)}` : ''}</span></span></button>`;
/** Lo siguiente que cambia sin que nadie toque nada: un ciclo que termina, una fisura que ya no alcanza, Baro que llega. */
function nextDue(items) {
  const now = Date.now(), all = items.flatMap(x => [x.end, x.edge]).filter(x => x > now);
  return all.length ? Math.min(...all) : Infinity;
}
/** Vuelve a armar la franja (y el detalle, si está abierto) solo si algo cambió. Se llama al cargar el mundo y cuando cambian tus datos. */
export function renderSky() {
  if (!bar) return;
  const p = skyPrefs(), on = $('#sky-on');
  if (on) on.checked = !p.hide;
  bar.hidden = p.hide;
  const items = skyItems(), note = skyNote();
  due = nextDue(items); minute = Math.floor(Date.now() / MIN);
  if (!p.hide) {
    const all = [...(note ? [{ key: 'note', ico: icon('warn'), name: note.short, val: note.val, tip: note.text }] : []), ...items];
    const html = all.length ? all.map(itemHtml).join('') : `<span class="sky-wait">${esc(t(world.data ? 'Elige qué quieres ver aquí' : 'Cargando el mundo en vivo…'))}</span>`;
    if (html !== last) {
      const row = bar.querySelector('.sky-row'), key = document.activeElement?.closest?.('.sky-i')?.dataset.sky;
      last = html; row.innerHTML = html;
      layout();
      if (key) (row.querySelector(`[data-sky="${key}"]:not([hidden])`) || $('#sky-more:not([hidden])') || $('#sky-set')).focus({ preventScroll: true });
    }
  }
  if (dlg?.open) paint();
}
/** Mide y decide: completas; si no caben, sin segundos (.calm); luego sin dibujo (.tight), que el estado también va escrito; y al final los últimos lugares pasan a «+2». Nada se corta ni pasa a otro renglón. */
function layout() {
  const row = bar.querySelector('.sky-row'), more = $('#sky-more'), items = [...row.querySelectorAll('.sky-i')], w = el => Math.ceil(el.getBoundingClientRect().width);
  for (const el of items) el.hidden = false;
  more.hidden = false; more.querySelector('span').textContent = '+9';
  bar.classList.add('sky-m');
  const room = () => { const css = getComputedStyle(bar); return bar.clientWidth - (parseFloat(css.paddingLeft) || 0) - (parseFloat(css.paddingRight) || 0) - w($('#sky-set')) - 2; };
  const sizes = level => { bar.classList.toggle('calm', level > 0); bar.classList.toggle('tight', level > 1); times(row); return items.map(el => ({ key: el.dataset.sky, w: w(el), place: Object.hasOwn(core.PLACES, el.dataset.sky) })); };
  const sum = l => l.reduce((a, x) => a + x.w, 0);
  let list = sizes(0);
  if (bar.clientWidth > 0) for (let k = 1; k < 3 && sum(list) > room(); k++) list = sizes(k);
  const keep = bar.clientWidth > 0 ? core.fit(list, room(), w(more)) : list.map(x => x.key), out = items.filter(el => !keep.includes(el.dataset.sky));
  bar.classList.remove('sky-m');
  for (const el of out) el.hidden = true;
  more.hidden = !out.length;
  if (out.length) {
    more.querySelector('span').textContent = `+${out.length}`;
    const names = out.map(el => el.querySelector('small').textContent).join(', '), text = t(out.length === 1 ? `Falta 1 que no cabe: ${names}` : `Faltan ${out.length} que no caben: ${names}`);
    more.title = text; more.setAttribute('aria-label', text);
  }
}
/** Escribe las cuentas regresivas. Solo toca las que cambiaron; true si alguna cambió de largo. */
function times(root) {
  const now = Date.now(); let grew = false;
  for (const el of root.querySelectorAll('.sky-t[data-end]')) {
    const s = core.left(el.dataset.end - now, bar?.classList.contains('calm') && !el.closest('#sky-dlg'));
    if (el.textContent === s) continue;
    grew ||= el.textContent.length !== s.length; el.textContent = s;
  }
  return grew;
}
/** Una vuelta por segundo, desde el tick() de app.js. */
export function tickSky(now = Date.now()) {
  if (!bar || document.hidden) return;
  const gap = seenAt ? now - seenAt : 0, jump = Math.abs(gap) > 90000;   // la PC despertó o cambió su hora
  seenAt = now;
  if (jump) {   // si pusiste el reloj en hora, los datos que ya hay se leen con la hora nueva; y si eran viejos o dudosos, se piden otra vez
    const k = skew(), ask = k || core.doubt(world.data, world.at) || Math.abs(now - world.at) > 5 * MIN;
    if (core.clockFixed(gap, k)) world.at += gap;
    if (ask) hooks.reload?.();
  }
  // Algo terminó: se arma de nuevo. Si no hay con qué (faltan datos), se intenta otra vez a los 5 s, no cada segundo.
  if ((now >= due && Math.abs(now - tried) > 5000) || jump || (world.error && Math.floor(now / MIN) !== minute)) { tried = now; renderSky(); }
  if (!bar.hidden && !document.documentElement.classList.contains('mini') && times(bar)) layout();
  if (dlg?.open) { if (tab === 'fis' && now >= fisDue) paint(); times(dlg); }
}

/* ---------- detalle ---------- */
let dlg = null, tab = 'places', from = null;
const f = { kind: 'normal', era: 'any', mis: 'any', mine: false };
const TABS = { places: ['world', 'Lugares'], fis: ['relics', 'Fisuras'], baro: ['ducat', 'Baro'], set: ['eye', 'Elegir qué se ve'] };
const NAMES = { fissure: 'Fisura que te sirve', baro: "Baro Ki'Teer" };

function placesHtml() {
  const d = world.data, { now, back } = clock(), before = store.alarms().before;
  return `<div class="sky-ps">${skyPrefs().order.filter(k => core.PLACES[k]).map(k => {
    const [cyc, name, full] = core.PLACES[k], c = back(core.cycleAt(d?.[cyc], CYCLE_RULES[cyc], now));
    return `<section class="sky-p" data-k="${k}" data-tone="${c ? skyTone(c.state) : ''}" aria-label="${esc(name)}">${c ? skyIcon(c.state) : icon('world')}
      <div class="sky-pn"><h3 data-no-tr>${esc(name)}</h3>${full ? `<small>${esc(full)}</small>` : ''}</div>
      ${c ? `<div class="sky-ps1"><b>${esc(stateName(cyc, c.state))}</b> ${clockHtml(c)}</div>
      <p class="sky-nx">${`Sigue ${esc(stateName(cyc, c.next))}, a las ${hhmm(c.end)}`}</p>${timeBar(c.from, c.end, 'Avance del ciclo')}` : '<p class="sky-nx">Sin datos por ahora.</p>'}
      <div class="sky-al" role="group" aria-label="${esc(`Avisarme en ${name}`)}"><span>Avisarme cuando sea</span>${Object.entries(al.CYCLE_NAMES[cyc][1]).map(([s, l]) => alChip(`cycle:${cyc}:${s}`, l, skyIcon(s))).join('')}</div></section>`;
  }).join('')}</div>
  <p class="sky-foot"><span>${before ? `Los ciclos se avisan ${before} min antes.` : 'Los ciclos se avisan al empezar.'}</span> <button class="link" data-sky-go="alarms" data-fk="go">Cambiarlo en Avisos</button></p>`;
}

const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
let fisDue = Infinity;   // cuándo abre o cierra la siguiente, a la hora de esta PC
/** Los filtros y, aparte, lo que cambia solo: la lista con su número (list) y cuántas hay de cada tipo (count). Así la lista se pone al día sin tocar un filtro abierto. */
function fisParts() {
  const { now, back } = clock(), all = core.fissures(world.data, now).map(back), sides = relicSides(), owned = [...sides.goal, ...sides.mine];
  const kind = all.filter(x => x.kind === f.kind), forMe = x => owned.some(r => core.opens(x.tier, r.e));
  const list = kind.filter(x => (f.era === 'any' || x.tier === f.era) && (f.mis === 'any' || x.raw === f.mis) && (!f.mine || forMe(x)));
  const mis = [...new Map([...all, ...(f.mis === 'any' ? [] : [{ raw: f.mis, mis: f.mis.replace(/_/g, ' ') }])].map(x => [x.raw, t(missionName(x.mis))]))].sort((a, b) => a[1].localeCompare(b[1]));
  const id = `fis:${f.era}:${f.mis}:${f.kind}`, wide = f.era === 'any' && f.mis === 'any';
  const why = x => { const g = sides.goal.find(r => core.opens(x.tier, r.e)); if (g) return badge(`Para tu ${g.n}`, { ico: 'goals', tone: 'energy' }); const n = sides.mine.filter(r => core.opens(x.tier, r.e)).reduce((a, r) => a + r.q, 0); return n ? badge(n === 1 ? 'Tienes 1 reliquia' : `Tienes ${n} reliquias`, { ico: 'relics' }) : ''; };
  fisDue = core.fissuresDue(world.data, now) - skew();
  const count = Object.fromEntries(core.KINDS.map(k => [k, all.filter(x => x.kind === k).length]));
  const top = `<div class="chips sky-kinds" role="group" aria-label="Tipo de fisura">${[['normal', 'Normales'], ['hard', 'Camino de Acero'], ['storm', 'Tormentas del Vacío']].map(([k, l]) => `<button class="chip${f.kind === k ? ' active' : ''}" data-sky-kind="${k}" data-fk="k:${k}" aria-pressed="${f.kind === k}"><span>${l}</span> <small data-no-tr data-n="${k}">${count[k]}</small></button>`).join('')}</div>
    <div class="sky-fil"><label><span>Era</span><select data-sky-f="era" data-fk="era">${opt('any', 'Todas', f.era)}${core.ERAS.map(e => opt(e, e, f.era)).join('')}</select></label>
      <label><span>Misión</span><select data-sky-f="mis" data-fk="mis">${opt('any', 'Todas', f.mis)}${mis.map(([v, l]) => opt(v, l, f.mis)).join('')}</select></label>
      <label class="check"><input type="checkbox" data-sky-f="mine" data-fk="mine" ${f.mine ? 'checked' : ''}> Solo para mis reliquias</label></div>
    <div class="sky-al">${f.mine ? alChip('mine', 'Avisarme de misiones rápidas para abrir mis reliquias que sirven a mis metas') : wide ? '<span>Elige una era o una misión y con un toque te aviso cuando se abra una así.</span>' : alChip(id, 'Avisarme cuando se abra una así')}</div>`;
  const rows = `<p class="sky-n" data-sky-n>${list.length === 1 ? '1 fisura abierta' : `${list.length} fisuras abiertas`}</p>
    ${list.length ? `<ul class="sky-fs">${list.map(x => `<li class="sky-f" data-tier="${x.tier}">${eraIcon(x.tier)}<div class="sky-fn"><b><span data-no-tr>${x.tier}</span> · <span>${esc(missionName(x.mis))}</span></b>${x.node ? `<small data-no-tr>${esc(nodeName(x.node))}${x.foe ? ` · ${esc(x.foe)}` : ''}</small>` : ''}${why(x)}</div>
      ${clockHtml(x)}${bell(`fis:${x.tier}:${x.raw}:${x.kind}`, `Avisarme de otra ${x.tier}: ${missionName(x.mis)}`)}</li>`).join('')}</ul>`
      : `<p class="sky-none">${!world.data ? 'Todavía no hay datos del mundo.' : world.error && !all.length ? 'Las fisuras guardadas ya cerraron. Saldrán las nuevas al volver la conexión.' : f.mine && !owned.length ? 'No has anotado reliquias. Ponlas en Reliquias o en Inventario.' : 'Ahora no hay ninguna así.'}</p>`}`;
  return { top, rows, count };
}
const fisHtml = () => { const x = fisParts(); return `${x.top}<div class="sky-fl" id="sky-fl">${x.rows}</div>`; };

function baroHtml() {
  const { now, back } = clock(), b = back(core.baroAt(world.data, now)), place = b && `<b data-no-tr>${esc(nodeName(b.place))}</b>`;
  return `<div class="sky-baro">${icon('ducat')}<div>${!b ? '<p>Sin datos de Baro por ahora.</p>' : b.st === 'gone' ? '<p>Baro ya se fue. En cuanto lleguen datos nuevos verás su próxima visita.</p>'
    : b.st === 'soon' ? `<h3>Llega en ${clockHtml(b, 'big')}</h3><p><span>Va a estar en</span> ${place}</p><p>${`Llega: ${when(b.from)}`}</p><p>${`Se va: ${when(b.to)}`}</p>`
      : `<h3>Se va en ${clockHtml(b, 'big')}</h3><p><span>Está en</span> ${place}</p><p>${`Se va: ${when(b.to)}`}</p>${b.n ? `<p>${`Trae ${b.n} cosas esta vez.`}</p>` : ''}`}</div></div>
    <div class="sky-al">${alChip('baro', 'Avisarme cuando llegue y cuando esté por irse')}${b?.st === 'here' ? `<button class="btn small ghost" data-sky-go="world" data-fk="world">${icon('go')}<span>Ver lo que trae</span></button>` : ''}</div>`;
}

function setHtml() {
  const p = skyPrefs(), name = k => NAMES[k] || core.PLACES[k][1];
  return `<p class="hint">Marca lo que quieres ver y ponlo en tu orden. Si no cabe todo, los lugares del final pasan al botón «+».</p>
    <ol class="sky-ord">${p.order.map((k, i) => `<li><label class="check"><input type="checkbox" data-sky-show="${k}" data-fk="s:${k}" ${p.off.includes(k) ? '' : 'checked'}> <span ${core.PLACES[k] ? 'data-no-tr' : ''}>${esc(name(k))}</span></label>
      <button class="sky-mv" data-sky-mv="-1" data-k="${k}" data-fk="u:${k}" aria-label="${esc(`Subir ${name(k)}`)}" ${i ? '' : 'disabled'}>${icon('up')}</button><button class="sky-mv" data-sky-mv="1" data-k="${k}" data-fk="d:${k}" aria-label="${esc(`Bajar ${name(k)}`)}" ${i < p.order.length - 1 ? '' : 'disabled'}>${icon('down')}</button></li>`).join('')}</ol>
    <p class="hint small">La versión mini enseña lo mismo y en el mismo orden.</p>
    <div class="sky-al"><button class="btn small ghost" data-sky-reset data-fk="reset">${icon('undo')}<span>Volver a como venía</span></button>${$('#sky-on') ? `<button class="btn small ghost" data-sky-hide data-fk="hide">${icon('eye')}<span>${p.hide ? 'Mostrar la franja' : 'Ocultar la franja'}</span></button>` : ''}</div>`;
}

/** Dibuja la pestaña abierta sin perder dónde ibas: lo que tenía el foco y lo que llevabas deslizado. */
function paint() {
  const b = $('#sky-body'), keep = b.scrollTop, fk = b.contains(document.activeElement) ? document.activeElement.dataset.fk : null, n = skyNote();
  const held = document.activeElement?.tagName === 'SELECT' && b.contains(document.activeElement) && !paint.now;   // un filtro con el foco puede estar abierto: no se toca
  $('#sky-note').innerHTML = `${n ? `<p class="net-note">${esc(n.text)}</p>` : ''}${al.isQuiet(store.alarms(), Date.now()) ? '<p class="net-note">Tus avisos están en silencio en este momento.</p>' : ''}`;
  for (const x of dlg.querySelectorAll('[data-sky-tab]')) { const on = x.dataset.skyTab === tab; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; }
  b.setAttribute('aria-labelledby', `sky-t-${tab}`);
  if (held) { const x = fisParts(); $('#sky-fl').innerHTML = x.rows; for (const el of b.querySelectorAll('[data-n]')) el.textContent = x.count[el.dataset.n]; return void times(dlg); }
  b.innerHTML = { places: placesHtml, fis: fisHtml, baro: baroHtml, set: setHtml }[tab]();
  times(dlg);
  b.scrollTop = keep;
  if (fk) { const same = [...b.querySelectorAll('[data-fk]')].find(x => x.dataset.fk === fk); (same && !same.disabled ? same : same?.parentElement.querySelector('button:not(:disabled), input') || b).focus({ preventScroll: true }); }
}
const force = () => { paint.now = true; try { paint(); } finally { paint.now = false; } };
const say = s => { $('#sky-said').textContent = s; };
/** Abre el detalle: 'places', 'fis', 'baro' o 'set'. key: el lugar que tocaste. */
export function openSky(to = 'places', key = '') {
  if (!dlg || dlg.open) return;
  tab = to; from = document.activeElement?.closest?.('.sky-i')?.dataset.sky || null; say('');
  force(); $('#sky-body').scrollTop = 0;
  dlg.showModal();
  $(`#sky-t-${tab}`).focus({ preventScroll: true });
  if (key) $(`#sky-body [data-k="${key}"]`)?.scrollIntoView({ block: 'nearest' });
}

function toggled(id) {
  const on = skyAlarm(id), [k, a, b] = id.split(':');
  force(); hooks.changed?.();
  say(!on ? 'Aviso apagado' : k === 'cycle' ? `Te aviso cuando sea ${stateName(a, b)} en ${Object.values(core.PLACES).find(p => p[0] === a)[1]}` : k === 'fis' ? 'Te aviso cuando se abra otra así' : k === 'baro' ? 'Te aviso de Baro' : 'Te aviso de tus misiones rápidas');
}

/** Una vez, al abrir. h: { toast, alarms(): va a la pestaña Avisos, world(): va a Mundo en vivo, changed(): cambió un aviso, prefs(): cambió qué se ve en la franja, reload(): vuelve a pedir el mundo } */
export function bindSky(h = {}) {
  hooks = h; bar = $('#skybar');
  if (!bar) return;
  bar.innerHTML = `<div class="sky-row"></div><button class="sky-x" id="sky-more" hidden><span data-no-tr></span></button><button class="sky-x" id="sky-set" aria-haspopup="dialog" aria-label="Elegir qué se ve arriba" title="Elegir qué se ve arriba">${icon('eye')}</button>`;
  last = '';
  dlg = document.createElement('dialog');
  dlg.className = 'reward sky-dlg'; dlg.id = 'sky-dlg'; dlg.setAttribute('aria-labelledby', 'sky-h');
  dlg.innerHTML = `<header><h2 id="sky-h">El mundo ahora</h2><button class="drawer-close" data-sky-close aria-label="Cerrar">${icon('close')}</button></header><div id="sky-note"></div>
    <div class="chips sky-tabs" role="tablist" aria-label="El mundo ahora">${Object.entries(TABS).map(([k, [ico, l]]) => `<button class="chip" role="tab" id="sky-t-${k}" aria-controls="sky-body" data-sky-tab="${k}">${icon(ico)}<span>${l}</span></button>`).join('')}</div>
    <p class="sky-said" id="sky-said" role="status"></p><div id="sky-body" role="tabpanel" tabindex="-1"></div>`;
  document.body.append(dlg);

  bar.addEventListener('click', e => {
    const b = e.target.closest('button'), k = b?.dataset.sky;
    if (b?.id === 'sky-set') openSky('set'); else if (b?.id === 'sky-more') openSky('places'); else if (k) openSky(k === 'fissure' ? 'fis' : k === 'baro' ? 'baro' : 'places', core.PLACES[k] ? k : '');
  });
  const show = k => { tab = k; say(''); force(); $('#sky-body').scrollTop = 0; };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('button'), d = b?.dataset;
    const r = dlg.getBoundingClientRect(), out = e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    if (out || (d && 'skyClose' in d)) return dlg.close();
    if (!d) return;
    if (d.skyTab) show(d.skyTab);
    else if (d.skyAl) toggled(d.skyAl);
    else if (d.skyKind) { f.kind = d.skyKind; force(); }
    else if (d.skyGo) { dlg.close(); hooks[d.skyGo]?.(); }
    else if (d.skyMv) { setPrefs({ order: core.move(skyPrefs().order, d.k, +d.skyMv) }); force(); }
    else if ('skyReset' in d) { setPrefs({ order: [], off: [] }); force(); say('Quedó como venía'); }
    else if ('skyHide' in d) { const hide = !skyPrefs().hide; setPrefs({ hide }); dlg.close(); hooks.toast?.(hide ? 'Franja oculta. Vuelve a ponerla en Apariencia.' : 'La franja volvió', true); }
  });
  dlg.addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.skyF) { f[d.skyF] = d.skyF === 'mine' ? e.target.checked : e.target.value; force(); }
    if (d.skyShow) { const off = skyPrefs().off; setPrefs({ off: e.target.checked ? off.filter(k => k !== d.skyShow) : [...off, d.skyShow] }); }
  });
  dlg.querySelector('.sky-tabs').addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], keys = Object.keys(TABS);
    if (!step) return;
    e.preventDefault(); show(keys[(keys.indexOf(tab) + step + keys.length) % keys.length]); $(`#sky-t-${tab}`).focus();
  });
  // El navegador regresa el foco al botón que lo abrió; si la franja se armó de nuevo mientras tanto, se busca el mismo.
  dlg.addEventListener('close', () => { $('#sky-body').innerHTML = ''; if (from && !document.activeElement?.closest?.('#skybar')) (bar.querySelector(`[data-sky="${from}"]:not([hidden])`) || $('#sky-set')).focus({ preventScroll: true }); from = null; });
  $('#sky-on')?.addEventListener('change', e => setPrefs({ hide: !e.target.checked }));
  // Con una ficha abierta, la franja queda detrás y no recibe el foco.
  const dim = $('#sheet-dim');
  if (dim) new MutationObserver(() => { bar.inert = !dim.hidden; }).observe(dim, { attributes: true, attributeFilter: ['hidden'] });
  let wide = -1;
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const w = bar.clientWidth; if (w === wide) return; wide = w; if (w) layout(); }).observe(bar);   // otra ventana u otro tamaño de letra
  renderSky();
}
