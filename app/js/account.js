// Mi cuenta: conectar tu perfil público de Warframe con tu ID de cuenta. Nunca pide tu contraseña.
import { store } from './store.js';
import { profileGet, openWf } from './net.js';
import { findId, readProfile, waitLeft, changes } from './account-core.js';
import { rankName, itemRank, maxRank } from './mastery.js';
import { locale } from './i18n.js';
import { ask } from './ask.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString(locale());
const when = ms => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const hours = ms => { const h = Math.ceil(ms / 3600e3); return h <= 1 ? 'en menos de una hora' : `en ${h} horas`; };

let el = null, catalog = null, hooks = {}, busy = false, msg = null;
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

function connectHtml() {
  return `<p class="hint">Conecta tu perfil público de Warframe y Alpha Fang sabrá qué has subido de nivel y tu rango de maestría. No pide tu contraseña.</p>
    <ol class="ac-steps">
      <li><b>Abre tu página de cuenta.</b> <span>Si te lo pide, inicia sesión en warframe.com. Verás un texto con muchos datos.</span>
        <div><button class="btn ghost small" data-acopen>Abrir warframe.com</button></div></li>
      <li><b>Copia tu ID.</b> <span>Es el código de 24 letras y números que va después de «user_id». También puedes copiar toda la página: Alpha Fang solo toma tu ID y olvida lo demás.</span></li>
      <li><b>Pégalo aquí.</b>
        <form class="ac-form" data-acform><textarea id="ac-id" rows="2" spellcheck="false" aria-label="Tu ID de cuenta" placeholder="Ej. 5a1b2c3d4e5f60718293a4b5"></textarea><button class="btn">Conectar</button></form></li>
    </ol>`;
}

function cardHtml(a) {
  const left = waitLeft(a, Date.now()), n = Object.keys(a.xp || {}).length;
  return `<div class="ac-card">
    <div><small>Cuenta conectada</small><h2>${esc(a.name || 'Tu cuenta')}</h2>
      ${a.at ? `<p><span>${a.mr != null ? rankName(a.mr) : 'Rango sin dato'}</span> · <span>${n === 1 ? '1 cosa con experiencia' : `${num(n)} cosas con experiencia`}</span> · <span>${`al día el ${when(a.at)}`}</span></p>` : '<p>Todavía no se trae tu perfil.</p>'}</div>
    <div class="ac-act">
      <button class="btn" data-acget ${left || busy ? 'disabled' : ''}>${busy ? 'Trayendo…' : a.at ? 'Actualizar' : 'Traer mi perfil'}</button>
      ${left && !busy ? `<small>${`Se puede pedir otra vez ${hours(left)}`}</small>` : ''}
      <button class="btn ghost small" data-acout>Desconectar</button>
    </div>
  </div>`;
}

/** Lo que ya subiste de nivel y no está en tu colección (lo que estás construyendo no se toca). */
const notMarked = () => { const a = account(); return a?.xp ? catalog.items.filter(i => a.xp[i.u] && ['none', 'want'].includes(store.status(i.u))) : []; };

/** Lo que subiste entre los dos últimos perfiles. */
function newsHtml(a) {
  const n = a?.news;
  if (!n || !n.up.length) return '';
  const byU = new Map(catalog.items.map(i => [i.u, i])), name = u => esc(byU.get(u)?.n || '');
  const done = new Set(n.done), rest = n.up.filter(u => !done.has(u));
  return `<section class="ac-news"><h2>Desde la última vez</h2>
    ${n.done.length ? `<p><b>${n.done.length === 1 ? 'Dominaste 1:' : `Dominaste ${n.done.length}:`}</b> ${n.done.map(name).join(', ')}</p>` : ''}
    ${rest.length ? `<p><b>${rest.length === 1 ? 'Subiste de rango 1:' : `Subiste de rango ${rest.length}:`}</b> ${rest.slice(0, 20).map(name).join(', ')}${rest.length > 20 ? ` <span>${`y ${num(rest.length - 20)} más`}</span>` : ''}</p>` : ''}
    <small>${`Al actualizar el ${when(n.t)}`}</small></section>`;
}

function fillHtml(a) {
  if (!a?.at) return '';
  const list = notMarked(), n = list.length;
  if (!n) return '<p class="ac-ok">✔ Todo lo que has subido de nivel ya está en tu colección.</p>';
  return `<section class="ac-fill"><h2>Llena tu colección</h2>
    <p><span>${n === 1 ? 'Encontré 1 cosa que ya subiste de nivel y no tienes marcada.' : `Encontré ${num(n)} cosas que ya subiste de nivel y no tienes marcadas.`}</span> <span>Cuentan aunque las hayas vendido: su maestría ya es tuya.</span></p>
    <div class="chips">${list.slice(0, 14).map(i => `<span class="chip">${esc(i.n)}</span>`).join('')}${n > 14 ? `<span class="nx-more">${`y ${num(n - 14)} más`}</span>` : ''}</div>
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
    <p class="hint ac-safe">Tu ID no es tu contraseña: con él solo se ve lo mismo que ve otro jugador en tu perfil. Se guarda en esta PC y solo se envía a los servidores de Warframe, como mucho una vez cada 12 horas y solo cuando tú lo pides.</p>`;
}
export const renderAccount = into => { el = into; render(); };

export function bindAccount(root, h) {
  el = root; hooks = h;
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
