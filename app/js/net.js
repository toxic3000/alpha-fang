// Red y avisos. En el programa de escritorio usa Rust (window.__TAURI__);
// en el navegador de desarrollo usa el servidor de tools/dev_server.py.
import { t } from './i18n.js';
const tauri = window.__TAURI__;
export const isDesktop = !!tauri?.core;

/** GET de solo lectura a warframe.market. Solo pasan las rutas de la lista cerrada de src-tauri/src/main.rs (wfm_path_ok). Devuelve el JSON. */
export async function wfm(path) {
  if (isDesktop) return JSON.parse(await tauri.core.invoke('wfm_get', { path }));
  const res = await fetch('/wfm/' + path);
  if (!res.ok) throw new Error('warframe.market respondió ' + res.status);
  return res.json();
}

/** Mundo en vivo (api.warframestat.us). Lo pide el programa, no la página: el servicio rechaza pedidos de páginas web. */
export async function worldGet() {
  if (isDesktop) return JSON.parse(await tauri.core.invoke('world_get'));
  const res = await fetch('/world');
  if (!res.ok) throw new Error('respuesta ' + res.status);
  return res.json();
}

/** Lo nuevo de EE.log (solo lectura): [encontrado, offset, eventos]. Qué eventos hay: src-tauri/src/eelog.rs. */
export async function eelogPoll(offset) {
  if (isDesktop) return tauri.core.invoke('eelog_poll', { offset: offset ?? null });
  const res = await fetch('/eelog?offset=' + (offset ?? ''));
  return res.json();
}

/** Lee la pantalla de recompensas con el OCR de Windows: [[texto, x, y, ancho, alto], …] (fracciones de la ventana). */
export async function rewardOcr() {
  if (isDesktop) return tauri.core.invoke('reward_ocr');
  if (window.__fakeOcr) return window.__fakeOcr;   // pruebas en el navegador
  throw new Error('El OCR solo funciona en el programa.');
}

/** Nombres que se ven en la ventana de Warframe (carga rápida). Mismo formato que rewardOcr. */
export async function namesOcr() {
  if (isDesktop) return tauri.core.invoke('names_ocr');
  if (window.__fakeOcr) return window.__fakeOcr;   // pruebas en el navegador
  throw new Error('El OCR solo funciona en el programa.');
}

/** ¿Está todo listo para leer el juego? {log, win: '' o qué lo impide, size, lang}. look: toma además una lectura de prueba. */
export async function gameCheck(look) {
  if (isDesktop) { const [log, win, size, lang] = await tauri.core.invoke('game_check', { look: !!look }); return { log, win, size, lang }; }
  if (window.__fakeCheck) return window.__fakeCheck;   // pruebas en el navegador
  return { log: false, win: 'Warframe no está abierto', size: '', lang: 'es-MX' };
}

/** Aviso del sistema. */
export async function notify(title, body) {
  title = t(title); body = t(body);
  try {
    if (isDesktop) return await tauri.core.invoke('notify', { title, body });
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
  } catch (e) { console.warn('aviso no enviado', e); }
}

// Ventana: junto al reloj, arrancar con Windows y ventanita. En el navegador solo se recuerda, para probar.
const fakePrefs = { tray: false, auto: false, top: true };
export const winPrefs = async () => (isDesktop ? tauri.core.invoke('win_prefs') : { ...fakePrefs });
export async function setWinPref(key, on) { if (isDesktop) return tauri.core.invoke('set_win_pref', { key, on }); fakePrefs[key] = on; }
/** Textos del menú junto al reloj, en el idioma de la app. */
export const trayLabels = labels => isDesktop && tauri.core.invoke('tray_labels', { labels: labels.map(t) });
/** Escucha lo que pasa con la ventana ('af-hidden', 'af-mini'). */
export const onWindow = (name, fn) => isDesktop && tauri.event.listen(name, fn);
export const setMini = async on => { if (isDesktop) await tauri.core.invoke('set_mini', { on }); };

/** Tamaño de todo lo que se ve, en %. */
export const setZoom = pct => { if (isDesktop) return tauri.core.invoke('set_zoom', { to: pct / 100 }); document.documentElement.style.zoom = pct / 100; };

/** Copia texto: en el programa usa el portapapeles de Windows; en el navegador, el del navegador. */
export async function copyText(text) {
  if (isDesktop) return tauri.core.invoke('copy_text', { text });
  return navigator.clipboard.writeText(text);
}

/** Tu perfil público de Warframe (texto JSON). Solo lo pide el programa: tu ID va únicamente a los servidores de Warframe. */
export async function profileGet(id) {
  if (window.__fakeProfile) { if (window.__fakeProfile instanceof Error) throw window.__fakeProfile.message; return window.__fakeProfile; }   // pruebas en el navegador
  if (isDesktop) return tauri.core.invoke('profile_get', { id });
  throw 'net';
}
/** Abre en tu navegador una página fija de warframe.com ('home': warframe.com, donde inicias sesión; 'profile': tu perfil público). */
export function openWf(page, id) {
  if (isDesktop) return tauri.core.invoke('open_wf', { page, id: id ?? null });
  window.open({ home: 'https://www.warframe.com/', profile: `https://api.warframe.com/cdn/getProfileViewingData.php?playerId=${id}` }[page], '_blank', 'noopener');
  return Promise.resolve();
}

/** Abre la ventana con la página oficial de warframe.com para iniciar sesión. Tu ID llega con el aviso «wf-id». */
export function wfLogin(title) {
  if (window.__fakeLogin) { setTimeout(() => window.dispatchEvent(new CustomEvent('af-wf-id', { detail: window.__fakeLogin })), 300); return Promise.resolve(); }   // pruebas en el navegador
  if (isDesktop) return tauri.core.invoke('wf_login', { title });
  return Promise.reject('desktop');
}
/** Llama a fn(id) cuando la ventana de Warframe encuentra tu ID, y a closed() cuando esa ventana se cierra. */
export function onWfId(fn, closed) {
  window.addEventListener('af-wf-id', e => fn(e.detail));
  window.addEventListener('af-wf-closed', () => closed?.());
  if (isDesktop) { tauri.event.listen('wf-id', e => fn(e.payload)); tauri.event.listen('wf-login-closed', () => closed?.()); }
}

/** Lee las cartas de Riven que se ven en Warframe con una captura, solo cuando tú lo pides. Lo entiende riven-read.js. */
export async function rivenOcr() {
  if (window.__fakeRivenOcr) return window.__fakeRivenOcr;   // pruebas en el navegador
  if (isDesktop) return tauri.core.invoke('riven_ocr');
  throw new Error('El OCR solo funciona en el programa.');
}
export const canReadRiven = () => isDesktop || !!window.__fakeRivenOcr;
/** Enciende el atajo de teclado para leer un Riven («Ctrl+Alt+R»); con '' lo apaga. Al oprimirlo llega «af-riven-key». */
export async function rivenKey(combo) { if (window.__fakeRivenKey) return window.__fakeRivenKey(combo); if (isDesktop) return tauri.core.invoke('riven_key', { combo }); }
export const canRivenKey = () => isDesktop || !!window.__fakeRivenKey;

/** Abre en warframe.market un objeto («mag_prime_set»), un anuncio («auction/…»), una búsqueda de Rivens («auctions/search?…») o, sin nada, la portada.
    En el programa, con tu navegador; en el navegador, en otra pestaña. Las reglas son las de market_url en src-tauri/src/main.rs. */
export function openMarket(ref) {
  const slug = String(ref || '').split('@')[0];   // «serration@10» también es la página de serration
  if (isDesktop) return tauri.core.invoke('open_market', { slug });
  const page = /^auction\/[0-9a-f]{24}$/.test(slug) || /^auctions\/search\?type=riven&weapon_url_name=[\w()&=,/-]+$/.test(slug);
  window.open('https://warframe.market/' + (page ? slug : slug ? 'items/' + encodeURIComponent(slug) : ''), '_blank', 'noopener');
}

export async function askNotifyPermission() {
  if (!isDesktop && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
}

/** Lee/guarda JSON en localStorage con caducidad (ms). */
export const cache = {
  get(key, maxAge) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      if (v && Date.now() - v.t < maxAge) return v.d;
    } catch { /* nada */ }
    return null;
  },
  set(key, d) {
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch { /* lleno: no se guarda */ }
  },
};
