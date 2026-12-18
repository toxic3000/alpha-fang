// Mi cuenta: conectar tu perfil público de Warframe con tu ID de cuenta. Nunca pide tu contraseña.
import { store } from './store.js';
import { profileGet, openWf, wfLogin, onWfId } from './net.js';
import { findId, readProfile, waitLeft, changes } from './account-core.js';
import { rankName, itemRank, maxRank } from './mastery.js';
import { locale, t } from './i18n.js';
import { ask } from './ask.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString(locale());
const when = ms => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const hours = ms => { const h = Math.ceil(ms / 3600e3); return h <= 1 ? 'en menos de una hora' : `en ${h} horas`; };

let el = null, catalog = null, hooks = {}, busy = false, msg = null, waiting = false;
export const indexAccount = c => { catalog = c; };
/** Tu cuenta, si la conectaste: {id, at, name, mr, xp, missions, tried, ok}. */
export const account = () => (store.data.account?.id ? store.data.account : null);

const ERR = {
  id: 'Eso no parece un ID de cuenta. Es un código de 24 letras y números.',
  wait: 'Warframe está limitando los pedidos desde tu conexión. Espera unas horas antes de intentar otra vez.',
  noprofile: 'No encontré un perfil con ese ID. Revisa que lo copiaste completo y que es tu cuenta de PC.',
  net: 'No se pudo conectar con Warframe. Revisa tu internet.',
};

function save(change) { store.data.account = { ...store.data.account, ...change }; store.save(); }

/** Guarda lo que sirve del perfil: solo lo que hay en el Arsenal. */
function use(p) {
  const now = Date.now();
  const known = new Set(catalog.items.map(i => i.u));
  const xp = Object.fromEntries(Object.entries(p.xp).filter(([u]) => known.has(u)));
  const before = account()?.at ? account().xp : null, byU = new Map(catalog.items.map(i => [i.u, i]));
  // La primera vez no hay con qué comparar; después, lo que subiste desde la última vez.
  const news = before ? { t: now, ...changes(before, xp, (u, x) => itemRank(byU.get(u), x), u => maxRank(byU.get(u))) } : account()?.news;
  save({ tried: now, ok: true, at: now, name: p.name, mr: p.mr, missions: p.missions, xp, news });
  hooks.toast(news?.t === store.data.account.at && news.up.length ? `Subiste ${news.up.length} desde la última vez` : 'Tu perfil está al día');
}

/** Plan B: abres tu perfil en el navegador y pegas lo que sale. */
function pasteHtml(a) {
  return `<details class="ac-paste" ${msg ? 'open' : ''}><summary>¿No carga tu perfil?</summary>
    <p><span>Ábrelo en tu navegador, selecciona todo (Ctrl+A), cópialo y pégalo aquí.</span> <span>Si sale vacío, Warframe está limitando los pedidos: espera unas horas.</span></p>
    <div class="field-row"><button class="btn ghost small" data-acprof>Abrir mi perfil</button></div>
    <form class="ac-form" data-acpaste><textarea id="ac-json" rows="3" spellcheck="false" aria-label="Tu perfil" placeholder='{"Results":[…'></textarea><button class="btn">Usar este perfil</button></form>
  </details>`;
}

/** Trae tu perfil, si ya pasó el tiempo de espera. */
async function fetchNow() {
  const a = account();
  if (!a || busy || waitLeft(a, Date.now())) return;
  busy = true; msg = null; render();
  try {
    use(readProfile(await profileGet(a.id)));
  } catch (e) {
    const code = String(e?.message || e);
    save({ tried: Date.now(), ok: code === 'wait' ? 'wait' : false });   // si Warframe pidió esperar, se esperan las 12 horas
    msg = ERR[code] || ERR.net;
  }
  busy = false; render(); hooks.refresh?.();
}

const IMG = 'https://cdn.warframestat.us/img/';
const pic = (i, cls = '') => i?.img ? `<img class="${cls}" src="${IMG}${encodeURIComponent(i.img)}" alt="" loading="lazy" decoding="async">` : '';
/** Una cosa con su imagen y, si hace falta, una etiqueta (✔ Dominado, Rango N). */
const tile = (i, badge = '') => `<div class="ac-tile">${pic(i)}<span>${esc(i.n)}</span>${badge}</div>`;
const tiles = (list, max, badge) => `<div class="ac-tiles">${list.slice(0, max).map(i => tile(i, badge?.(i))).join('')}${list.length > max ? `<div class="ac-tile more"><b>+${num(list.length - max)}</b><span>más</span></div>` : ''}</div>`;
/** Tres warframes para adornar la invitación (siempre los mismos). */
const SHOW = ['/Lotus/Powersuits/Excalibur/ExcaliburPrime', '/Lotus/Powersuits/Mag/MagPrime', '/Lotus/Powersuits/Volt/VoltPrime'];
const showcase = () => { const byU = new Map(catalog.items.map(i => [i.u, i])), all = catalog.items.filter(i => i.c === 'warframes' && i.img);
  return SHOW.map((u, k) => byU.get(u) || all[k]); };

function connectHtml() {
  const [a, b, c] = showcase();
  return `<div class="ac-hero ac-invite">
      <div class="ac-art" aria-hidden="true">${pic(b, 'ac-art-2')}${pic(a, 'ac-art-1')}${pic(c, 'ac-art-3')}</div>
      <div class="ac-who">
        <h2>Conecta tu cuenta de Warframe</h2>
        <p>Entra con tu cuenta en la página oficial de Warframe y Alfa Fang trae tu rango de maestría y todo lo que has subido de nivel.</p>
        <button class="btn big" data-aclogin>${waiting ? 'Ir a la ventana de Warframe' : 'Iniciar sesión con Warframe'}</button>
        <small class="ac-lock"><span aria-hidden="true">🔒</span> <span>Tu contraseña la escribes en warframe.com, no en Alfa Fang. La app solo toma tu ID de cuenta.</span></small>
      </div>
    </div>
    ${waiting ? '<p class="ac-wait" role="status"><span>Inicia sesión en la ventana de Warframe.</span> <span>Cuando entres, se cierra sola y aquí verás tu cuenta.</span></p>' : ''}
    <details class="ac-alt"><summary>Otra forma: pegar tu ID</summary>
    <ol class="ac-steps">
      <li><b>Abre tu página de cuenta.</b> <span>Si te lo pide, inicia sesión en warframe.com. Verás un texto con muchos datos.</span>
        <div><button class="btn ghost small" data-acopen>Abrir warframe.com</button></div></li>
      <li><b>Copia tu ID.</b> <span>Es el código de 24 letras y números que va después de «user_id». También puedes copiar toda la página: Alfa Fang solo toma tu ID y olvida lo demás.</span></li>
      <li><b>Pégalo aquí.</b>
        <form class="ac-form" data-acform><textarea id="ac-id" rows="2" spellcheck="false" aria-label="Tu ID de cuenta" placeholder="Ej. 5a1b2c3d4e5f60718293a4b5"></textarea><button class="btn">Conectar</button></form></li>
    </ol></details>`;
}

/** Llegó tu ID desde la ventana de Warframe. */
function gotId(id) {
  waiting = false;
  if (!findId(id)) { msg = ERR.id; return render(); }
  msg = null;
  if (account()?.id !== id) save({ id });
  render(); fetchNow();
}

/** Lo que hay en tu perfil, contado sobre el Arsenal: con experiencia y dominado (rango máximo). */
function tally(a) {
  const byU = new Map(catalog.items.map(i => [i.u, i])), leveled = [], mastered = [];
  for (const [u, x] of Object.entries(a.xp || {})) {
    const i = byU.get(u); if (!i) continue;
    leveled.push(i);
    if (itemRank(i, x) >= maxRank(i)) mastered.push(i);
  }
  return { leveled, mastered };
}

/** El emblema de tu rango: el número grande dentro de un hexágono. */
function crest(mr) {
  const big = mr == null ? '?' : mr > 30 ? `L${mr - 30}` : String(mr);
  return `<div class="ac-crest" role="img" aria-label="${esc(mr == null ? 'Rango sin dato' : rankName(mr))}">
    <svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" /><polygon class="in" points="50,13 84,32 84,68 50,87 16,68 16,32" /></svg>
    <b>${big}</b><small>Maestría</small></div>`;
}

function cardHtml(a) {
  const left = waitLeft(a, Date.now()), { leveled, mastered } = tally(a), n = leveled.length, m = mastered.length;
  const stat = (v, label) => `<div class="ac-stat"><b>${num(v)}</b><span>${label}</span></div>`;
  return `<div class="ac-hero ac-card">
    ${crest(a.at ? a.mr : null)}
    <div class="ac-who"><small>Cuenta conectada</small><h2>${esc(a.name || 'Tu cuenta')}</h2>
      ${a.at ? `<p><span>${a.mr != null ? rankName(a.mr) : 'Rango sin dato'}</span> · <span>${`al día el ${when(a.at)}`}</span></p>
        <div class="ac-stats">${stat(n, n === 1 ? 'cosa con experiencia' : 'cosas con experiencia')}${stat(m, m === 1 ? 'dominada' : 'dominadas')}${stat(n - m, 'por dominar')}</div>`
        : '<p>Todavía no se trae tu perfil.</p>'}</div>
    <div class="ac-act">
      <button class="btn" data-acget ${left || busy ? 'disabled' : ''}>${busy ? 'Trayendo…' : a.at ? 'Actualizar' : 'Traer mi perfil'}</button>
      ${left && !busy ? `<small>${`Se puede pedir otra vez ${hours(left)}`}</small>` : ''}
      <button class="btn ghost small" data-acout>Desconectar</button>
    </div>
  </div>`;
}

/** Una tarjeta por categoría: tu cosa con más experiencia, cuántas dominaste y cuántas vas subiendo. */
function catsHtml(a) {
  if (!a?.at) return '';
  const { leveled, mastered } = tally(a), done = new Set(mastered.map(i => i.u));
  const cards = Object.entries(catalog.categories).map(([c, label]) => {
    const total = catalog.items.filter(i => i.c === c).length; if (!total) return '';
    const mine = leveled.filter(i => i.c === c), m = mine.filter(i => done.has(i.u)).length, up = mine.length - m;
    const top = mine.slice().sort((x, y) => (a.xp[y.u] || 0) - (a.xp[x.u] || 0))[0];
    const pm = (m / total) * 100, pu = (up / total) * 100;
    return `<div class="ac-cat">
      <div class="ac-cat-pic">${top ? pic(top) : pic(catalog.items.find(i => i.c === c && i.img), 'ghost')}</div>
      <div class="ac-cat-txt"><b>${esc(label)}</b>
        <div class="ac-bar" role="img" aria-label="${esc(`${m} dominadas y ${up} subiendo, de ${total}`)}"><i class="m" style="width:${pm.toFixed(1)}%"></i><i class="u" style="width:${pu.toFixed(1)}%"></i></div>
        <small><span>${`${m} dominadas`}</span> · <span>${`${up} subiendo`}</span> · <span>${`de ${total}`}</span></small>
        ${top ? `<small class="ac-cat-top"><span>Tu favorita:</span> <span>${esc(top.n)}</span></small>` : ''}</div>
    </div>`;
  }).join('');
  return `<section class="ac-cats"><h2>Tu arsenal por categoría</h2>
    <p class="ac-legend"><span class="k m" aria-hidden="true"></span> <span>Dominadas</span> <span class="k u" aria-hidden="true"></span> <span>Subiendo</span></p>
    <div class="ac-cat-grid">${cards}</div></section>`;
}

/** Lo que ya subiste de nivel y no está en tu colección (lo que estás construyendo no se toca). */
const notMarked = () => { const a = account(); return a?.xp ? catalog.items.filter(i => a.xp[i.u] && ['none', 'want'].includes(store.status(i.u))) : []; };

/** Lo que subiste entre los dos últimos perfiles. */
function newsHtml(a) {
  const n = a?.news;
  if (!n || !n.up.length) return '';
  const byU = new Map(catalog.items.map(i => [i.u, i])), done = new Set(n.done);
  const doneList = n.done.map(u => byU.get(u)).filter(Boolean), rest = n.up.filter(u => !done.has(u)).map(u => byU.get(u)).filter(Boolean);
  const rank = i => `<em>${rankName(itemRank(i, a.xp[i.u] || 0))}</em>`;
  return `<section class="ac-news"><h2>Desde la última vez</h2>
    ${doneList.length ? `<p><b>${doneList.length === 1 ? 'Dominaste 1:' : `Dominaste ${doneList.length}:`}</b></p>${tiles(doneList, 12, () => '<em class="ok">✔ Dominado</em>')}` : ''}
    ${rest.length ? `<p><b>${rest.length === 1 ? 'Subiste de rango 1:' : `Subiste de rango ${rest.length}:`}</b></p>${tiles(rest, 12, rank)}` : ''}
    <small>${`Al actualizar el ${when(n.t)}`}</small></section>`;
}

function fillHtml(a) {
  if (!a?.at) return '';
  const list = notMarked(), n = list.length;
  if (!n) return '<p class="ac-ok">✔ Todo lo que has subido de nivel ya está en tu colección.</p>';
  return `<section class="ac-fill"><h2>Llena tu colección</h2>
    <p><span>${n === 1 ? 'Encontré 1 cosa que ya subiste de nivel y no tienes marcada.' : `Encontré ${num(n)} cosas que ya subiste de nivel y no tienes marcadas.`}</span> <span>Cuentan aunque las hayas vendido: su maestría ya es tuya.</span></p>
    ${tiles(list, 11)}
    <button class="btn" data-acfill>Marcarlas como «Lo tengo»</button></section>`;
}

export function render() {
  if (!el) return;
  const a = account();
  el.innerHTML = `${a ? cardHtml(a) : connectHtml()}
    ${msg ? `<p class="ac-msg" role="alert">${msg}</p>` : ''}
    ${a ? pasteHtml(a) : ''}
    ${fillHtml(a)}
    ${newsHtml(a)}
    ${catsHtml(a)}
    <p class="hint ac-safe">Tu ID no es tu contraseña: con él solo se ve lo mismo que ve otro jugador en tu perfil. Se guarda en esta PC y solo se envía a los servidores de Warframe, como mucho una vez cada 12 horas y solo cuando tú lo pides.</p>`;
}
export const renderAccount = into => { el = into; render(); };

/** Abre la ventana de Warframe para iniciar sesión (desde Mi cuenta o desde Inicio). */
export function startLogin() {
  waiting = true; msg = null; render();
  wfLogin(t('Inicia sesión en Warframe · Alfa Fang')).catch(() => { waiting = false; msg = 'No se pudo abrir la ventana de Warframe. Usa «Otra forma: pegar tu ID».'; render(); });
}

/** Lo primero en Inicio: tu cuenta en grande, o la invitación a conectarla. */
export function homeHero() {
  const a = account();
  if (!a) {
    const [x, y, z] = showcase();
    return `<div class="ac-hero h-hero">
      <div class="ac-art sm" aria-hidden="true">${pic(y, 'ac-art-2')}${pic(x, 'ac-art-1')}${pic(z, 'ac-art-3')}</div>
      <div class="ac-who"><h2>Conecta tu cuenta de Warframe</h2>
        <p>Tu rango real y todo lo que subiste de nivel, en un clic. Sin darle tu contraseña a Alfa Fang.</p>
        <button class="btn big" data-jump="account" data-login>Iniciar sesión con Warframe</button></div></div>`;
  }
  if (!a.at) return '';
  const { leveled, mastered } = tally(a), done = new Set(mastered.map(i => i.u));
  // las que están más cerca de dominarse
  const close = leveled.filter(i => !done.has(i.u)).map(i => [i, itemRank(i, a.xp[i.u]) / maxRank(i)]).sort((p, q) => q[1] - p[1]).slice(0, 5).map(p => p[0]);
  return `<div class="ac-hero h-hero">
    ${crest(a.mr)}
    <div class="ac-who"><small>${esc(a.name || 'Tu cuenta')}</small><h2>${a.mr != null ? rankName(a.mr) : 'Rango sin dato'}</h2>
      <p><span>${`${num(mastered.length)} dominadas`}</span> · <span>${`${num(leveled.length - mastered.length)} subiendo`}</span></p>
      <button class="btn ghost small" data-jump="account">Ver mi cuenta</button></div>
    ${close.length ? `<div class="h-close"><small>Casi dominadas</small>${tiles(close, 5, i => `<em>${`${itemRank(i, a.xp[i.u])} / ${maxRank(i)}`}</em>`)}</div>` : ''}
  </div>`;
}

export function bindAccount(root, h) {
  el = root; hooks = h;
  onWfId(gotId, () => { if (waiting) { waiting = false; render(); } });
  root.addEventListener('submit', e => {
    if (e.target.closest('[data-acpaste]')) {
      e.preventDefault();
      const box = root.querySelector('#ac-json');
      try { use(readProfile(box.value)); msg = null; } catch { msg = 'Eso no es tu perfil. Copia toda la página que se abre con «Abrir mi perfil».'; }
      box.value = ''; render(); hooks.refresh?.();
      return;
    }
    if (!e.target.closest('[data-acform]')) return;
    e.preventDefault();
    const box = root.querySelector('#ac-id'), id = findId(box.value);
    box.value = '';   // lo que pegaste no se guarda: solo el ID
    if (!id) { msg = ERR.id; return render(); }
    msg = null; save({ id }); render(); fetchNow();
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('aclogin' in b.dataset) startLogin();
    if ('acopen' in b.dataset) openWf('user-data').catch(() => hooks.toast('No se pudo abrir el navegador'));
    if ('acprof' in b.dataset) openWf('profile', account()?.id).catch(() => hooks.toast('No se pudo abrir el navegador'));
    if ('acget' in b.dataset) fetchNow();
    if ('acfill' in b.dataset) {   // se puede deshacer con Ctrl+Z o desde el aviso
      const n = store.bulkStatus(notMarked().map(i => i.u), 'owned');
      hooks.refresh?.(); render(); hooks.toast(n === 1 ? '1 cosa más en tu colección' : `${num(n)} cosas más en tu colección`);
    }
    if ('acout' in b.dataset) ask({ title: '¿Desconectar tu cuenta?', yes: 'Desconectar', no: 'Cancelar',
      lines: ['Se borran tu ID y lo que trajo tu perfil. Lo que marcaste en tu colección se queda.', 'Puedes volver a conectarla cuando quieras.'] }).then(yes => {
      if (!yes) return;
      const { tried, ok } = store.data.account || {};   // la espera se queda: es de tu conexión, no de la cuenta
      store.data.account = { tried, ok }; store.save(); msg = null; render(); hooks.refresh?.();
      hooks.toast('Cuenta desconectada', true);
    });
  });
}
