// Mi cuenta: conectar tu perfil público de Warframe con tu ID de cuenta. Nunca pide tu contraseña.
import { store } from './store.js';
import { profileGet, openWf, wfLogin, onWfId } from './net.js';
import { findId, readProfile, waitLeft, changes, outside, pathName } from './account-core.js';
import { rankName, itemRank, maxRank, masteryPoints } from './mastery.js';
import { locale, t } from './i18n.js';
import { ask } from './ask.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';
import { crest, pic as pedestal } from './look-a.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n).toLocaleString(locale());
const when = ms => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const hours = ms => { const h = Math.ceil(ms / 3600e3); return h <= 1 ? 'en menos de una hora' : `en ${h} horas`; };

let el = null, catalog = null, hooks = {}, busy = false, msg = null, waiting = false;
export const indexAccount = c => { catalog = c; };
/** Tu cuenta, si la conectaste: {id, at, name, mr, xp, missions, tried, ok}. */
export const account = () => (store.data.account?.id ? store.data.account : null);
/** Dijiste que ya lo subiste al máximo y sigue valiendo: un perfil más nuevo que la marca ya dice la verdad. */
export const leveled = u => Number(store.data.leveled?.[u]) > (account()?.at || 0);
/** Tu rango en un objeto: el máximo si lo marcaste, el de tu perfil, o null si no se sabe. */
export const rankOf = i => (leveled(i.u) ? maxRank(i) : account()?.xp?.[i.u] ? itemRank(i, account().xp[i.u]) : null);
/** Tu rango de maestría: el que escribiste (Qué sigue o Maestría), el de tu perfil, o null. */
export const saidRank = () => (Number.isInteger(store.setting('mr')) ? store.setting('mr') : null);
export const myRank = () => saidRank() ?? account()?.mr ?? null;
/** Sin perfil: los puntos de lo que tienes o marcaste como subido, suponiendo que está al máximo. */
export const gearXp = items => items.reduce((s, i) => s + (store.status(i.u) === 'owned' || leveled(i.u) ? masteryPoints(i) : 0), 0);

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
  const out = outside(p.xp, known), outXp = Object.fromEntries(Object.values(out).flat().map(u => [u, p.xp[u]]));   // lo que subiste y no está en el Arsenal (K-Drives, Kitguns, Plexus…), con su experiencia: Maestría suma sus puntos
  save({ tried: now, ok: true, at: now, name: p.name, mr: p.mr, missions: p.missions, xp, news, more: { ...(p.more || {}), out, outXp } });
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
/** Una cosa con su imagen y, si hace falta, una etiqueta (Dominado, Rango N). */
const tile = (i, badge = '') => `<div class="ac-tile">${pedestal(i.img, i.c === 'warframes' ? 'account' : 'arsenal')}<span>${esc(i.n)}</span>${badge}</div>`;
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
        <small class="ac-lock">${icon('lock')} <span>Tu contraseña la escribes en warframe.com, no en Alfa Fang. La app solo toma tu ID de cuenta.</span></small>
      </div>
    </div>
    ${waiting ? '<p class="ac-wait" role="status"><span>Inicia sesión en la ventana de Warframe.</span> <span>Cuando entres, se cierra sola y aquí verás tu cuenta.</span></p>' : ''}
    <details class="ac-alt"><summary>Otra forma: pegar tu ID</summary>
    <ol class="ac-steps">
      <li><b>Entra a warframe.com en tu navegador.</b> <span>Inicia sesión con tu cuenta, como siempre.</span>
        <div><button class="btn ghost small" data-acopen>Abrir warframe.com</button></div></li>
      <li><b>Copia la cookie «user-info».</b> <span>Pulsa F12 y abre Aplicación (Chrome o Edge) o Almacenamiento (Firefox) → Cookies → https://www.warframe.com → user-info, y copia su valor.</span> <span>Alfa Fang solo toma tu ID de 24 letras y números y olvida lo demás.</span></li>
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

/** Lo que hay en tu perfil, contado sobre el Arsenal: con experiencia y dominado (rango máximo o marcado por ti). */
function tally() {
  const leveled = [], mastered = [];
  for (const i of catalog.items) {
    const r = rankOf(i); if (r === null) continue;
    leveled.push(i);
    if (r >= maxRank(i)) mastered.push(i);
  }
  return { leveled, mastered };
}

/** El warframe de tu perfil: el que más horas llevas o, si no viene ese dato, el que más has subido. {i, secs} o null. */
export function topFrame(a) {
  if (!a?.at || !catalog) return null;
  const frames = new Map(catalog.items.filter(i => i.c === 'warframes' && i.img).map(i => [i.u, i]));
  const s = (a.more?.stats?.suits || []).find(e => frames.has(e.u));
  if (s) return { i: frames.get(s.u), secs: s.n };
  const u = Object.keys(a.xp || {}).filter(k => frames.has(k)).sort((x, y) => a.xp[y] - a.xp[x])[0];
  return u ? { i: frames.get(u), secs: 0 } : null;
}

function cardHtml(a) {
  const left = waitLeft(a, Date.now()), { leveled, mastered } = tally(), n = leveled.length, m = mastered.length, fav = topFrame(a);
  const stat = (ico, v, label) => `<div class="ac-stat">${icon(ico)}<b>${num(v)}</b><span>${label}</span></div>`;
  return `<div class="ac-hero ac-card">
    ${crest(a.at ? a.mr : null)}
    <div class="ac-who"><small>Cuenta conectada</small><h2>${esc(a.name || 'Tu cuenta')}</h2>
      ${a.at ? `<p><span>${a.mr != null ? rankName(a.mr) : 'Rango sin dato'}</span> · <span>${`al día el ${when(a.at)}`}</span></p>
        <div class="ac-stats">${stat('up', n, n === 1 ? 'cosa con experiencia' : 'cosas con experiencia')}${stat('check', m, m === 1 ? 'dominada' : 'dominadas')}${stat('goals', n - m, 'por dominar')}</div>`
        : '<p>Todavía no se trae tu perfil.</p>'}</div>
    ${fav ? `<div class="ac-fav">${pic(fav.i)}<small>${fav.secs ? 'Tu warframe más usado' : 'El warframe que más has subido'}</small><b data-no-tr>${esc(fav.i.n)}</b></div>` : ''}
    <div class="ac-act">
      <button class="btn" data-acget ${busy ? 'aria-disabled="true"' : left ? 'disabled' : ''}>${busy ? 'Trayendo…' : a.at ? 'Actualizar' : 'Traer mi perfil'}</button>
      ${left && !busy ? `<small>${`Se puede pedir otra vez ${hours(left)}`}</small>` : ''}
      ${a.at ? '<button class="btn ghost small" data-goto="mastery">Mi camino al siguiente rango</button>' : ''}
      <button class="btn ghost small" data-acout>Desconectar</button>
    </div>
  </div>`;
}

/** Una tarjeta por categoría: tu cosa con más experiencia, cuántas dominaste y cuántas vas subiendo. */
function catsHtml(a) {
  if (!a?.at) return '';
  const { leveled, mastered } = tally(), done = new Set(mastered.map(i => i.u));
  const cards = Object.entries(catalog.categories).map(([c, label]) => {
    const total = catalog.items.filter(i => i.c === c).length; if (!total) return '';
    const mine = leveled.filter(i => i.c === c), m = mine.filter(i => done.has(i.u)).length, up = mine.length - m;
    const top = mine.slice().sort((x, y) => (a.xp[y.u] || 0) - (a.xp[x.u] || 0))[0];
    const pm = (m / total) * 100, pu = (up / total) * 100;
    return `<div class="ac-cat">
      ${top ? pedestal(top.img, 'arsenal', 'ac-cat-pic') : `<div class="ac-cat-pic">${pic(catalog.items.find(i => i.c === c && i.img), 'ghost')}</div>`}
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

/** Sindicatos: el nombre de cada uno (Warframe solo da su clave). */
const SYN = {
  SteelMeridianSyndicate: 'Meridiano de Acero', ArbitersSyndicate: 'Árbitros de Hexis', CephalonSudaSyndicate: 'Cephalon Suda',
  PerrinSyndicate: 'Secuencia Perrin', RedVeilSyndicate: 'Velo Rojo', NewLokaSyndicate: 'Nueva Loka', CetusSyndicate: 'Ostron',
  QuillsSyndicate: 'Los Quills', SolarisSyndicate: 'Solaris Unidos', VoxSyndicate: 'Vox Solaris', VentKidsSyndicate: 'Ventkids',
  EntratiSyndicate: 'Entrati', NecraloidSyndicate: 'Necraloide', ZarimanSyndicate: 'Los Aferrados', KahlSyndicate: 'Guarnición de Kahl',
  EntratiLabSyndicate: 'Cavia', HexSyndicate: 'El Hex', LibrarySyndicate: 'Cephalon Simaris', ConclaveSyndicate: 'Cónclave',
};
const synName = tag => SYN[tag] || (/^RadioLegion/.test(tag) ? 'Onda nocturna' : pathName(tag.replace(/Syndicate$/, '')));
const KIND = { necramech: ['Necramech', 'Necramechs'], kdrive: ['K-Drive', 'K-Drives'], amp: ['amplificador', 'amplificadores'],
  kitgun: ['Kitgun', 'Kitguns'], zaw: ['Zaw', 'Zaws'], moa: ['MOA', 'MOA'], hound: ['Sabueso', 'Sabuesos'], kubrow: ['mascota', 'mascotas'],
  plexus: ['Railjack', 'Railjack'], parazon: ['Parazon', 'Parazon'], archwing: ['Archwing', 'Archwing'], other: ['otra cosa', 'otras cosas'] };
const RJ = { engineering: 'Ingeniería', gunnery: 'Artillería', piloting: 'Pilotaje', tactical: 'Táctica', command: 'Mando' };
const DR = { riding: 'Montar', combat: 'Combate', opportunity: 'Oportunidad', endurance: 'Resistencia' };

/** Lo demás de tu perfil: tus números, lo que más usas, sindicatos, intrínsecos, mapa y lo que no está en el Arsenal. */
function moreHtml(a) {
  const m = a?.more; if (!a?.at || !m) return '';
  const byU = new Map(catalog.items.map(i => [i.u, i])), st = m.stats, parts = [];
  const big = (ico, v, label, sub = '') => `<div class="ac-num">${icon(ico)}<b>${v}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  if (st) {
    const h = Math.round(st.secs / 3600);
    parts.push(`<section class="ac-more"><h2>Tu Warframe en números</h2>
      ${m.clan || m.since ? `<p class="ac-sub">${m.clan ? `<span>Clan:</span> <b>${esc(m.clan.name)}</b>` : ''}${m.clan && m.since ? ' · ' : ''}${m.since ? `<span>${`Tenno desde ${new Date(m.since).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}`}</span>` : ''}</p>` : ''}
      <div class="ac-nums">
        ${big('session', num(h), h === 1 ? 'hora jugada' : 'horas jugadas')}
        ${big('world', num(st.done), 'misiones completadas')}
        ${big('dmg-slash', num(st.kills), 'enemigos eliminados', st.headshots ? `<span>${`${num(st.headshots)} tiros a la cabeza`}</span>` : '')}
        ${big('credits', num(st.credits), 'créditos ganados')}
        ${big('plus', num(st.revives), 'aliados revividos')}
        ${big('scan', num(st.scans), 'escaneos del Códice')}
      </div></section>`);
    const use = (list, unit) => list.map(e => { const i = byU.get(e.u);
      return `<div class="ac-tile" style="--v:${(e.n / Math.max(1, list[0].n)).toFixed(3)}">${pedestal(i?.img, 'arsenal')}<span>${esc(i?.n || pathName(e.u))}</span><em>${unit(e.n)}</em><i class="ac-much" aria-hidden="true"></i></div>`; }).join('');
    const cols = [];
    if (st.suits.length) cols.push(`<div><h3>Tus warframes</h3><div class="ac-tiles">${use(st.suits, s => `${num(Math.max(1, Math.round(s / 3600)))} h`)}</div></div>`);
    if (st.weapons.length) cols.push(`<div><h3>Tus armas</h3><div class="ac-tiles">${use(st.weapons, k => `${num(k)} bajas`)}</div></div>`);
    if (cols.length) parts.push(`<section class="ac-more"><h2>Lo que más usas</h2><div class="ac-use">${cols.join('')}</div>
      ${st.abilities.length ? `<p class="ac-sub"><span>Tus habilidades favoritas:</span> ${st.abilities.map(e => `<b>${esc(pathName(e.u))}</b> <span>${`(${num(e.n)} veces)`}</span>`).join(' · ')}</p>` : ''}</section>`);
  }
  const syn = (m.syn || []).filter(s => s.title || s.standing).sort((x, y) => y.title - x.title || y.standing - x.standing);
  if (syn.length) parts.push(`<section class="ac-more"><h2>Tus sindicatos</h2><div class="ac-syn">${syn.map(s => `<div class="ac-syn-c"><span class="a-hex" aria-hidden="true" data-no-tr>${s.title}</span>
      <b>${esc(synName(s.tag))}</b><span class="ac-rank">${`Rango ${s.title}`}</span><small>${`${num(s.standing)} de reputación`}</small></div>`).join('')}</div></section>`);
  const intr = m.intr, lv = o => Object.values(o).reduce((s, v) => s + v, 0);
  if (intr && (lv(intr.railjack) || lv(intr.drifter))) {
    const card = (title, o, names) => `<div class="ac-intr"><b>${title}</b>${Object.entries(o).map(([k, v]) => `<div class="ac-lv"><span>${names[k]}</span>
      <i role="img" aria-label="${esc(`${v} de 10`)}"><i style="width:${Math.min(100, v * 10)}%"></i></i><em>${v}</em></div>`).join('')}</div>`;
    parts.push(`<section class="ac-more"><h2>Intrínsecos</h2><div class="ac-intrs">${card('Railjack', intr.railjack, RJ)}${card('Drifter', intr.drifter, DR)}</div></section>`);
  }
  const out = m.out || {}, kinds = Object.entries(out).filter(([, l]) => l.length);
  if (m.nodes || kinds.length) parts.push(`<section class="ac-more"><h2>Más allá del Arsenal</h2><div class="ac-nums">
      ${m.nodes ? big('world', num(m.nodes.done), 'misiones del mapa terminadas', m.nodes.steel ? `<span>${`${num(m.nodes.steel)} en Camino de Acero`}</span>` : '') : ''}
      ${kinds.map(([k, l]) => big('collection', num(l.length), KIND[k]?.[l.length === 1 ? 0 : 1] || k, `<span>${'con experiencia'}</span>`)).join('')}</div>
      ${kinds.length ? '<p class="hint">Estas cosas cuentan para tu maestría. No están en el Arsenal; en Maestría se suman las que se reconocen.</p>' : ''}</section>`);
  return parts.join('');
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
    ${doneList.length ? `<p><b>${doneList.length === 1 ? 'Dominaste 1:' : `Dominaste ${doneList.length}:`}</b></p>${tiles(doneList, 12, () => `<em class="ok">${icon('check')}<span>Dominado</span></em>`)}` : ''}
    ${rest.length ? `<p><b>${rest.length === 1 ? 'Subiste de rango 1:' : `Subiste de rango ${rest.length}:`}</b></p>${tiles(rest, 12, rank)}` : ''}
    <small>${`Al actualizar el ${when(n.t)}`}</small></section>`;
}

function fillHtml(a) {
  if (!a?.at) return '';
  const list = notMarked(), n = list.length;
  if (!n) return `<p class="ac-ok">${icon('check')}<span>Todo lo que has subido de nivel ya está en tu colección.</span></p>`;
  return `<section class="ac-fill"><h2>Llena tu colección</h2>
    <p><span>${n === 1 ? 'Encontré 1 cosa que ya subiste de nivel y no tienes marcada.' : `Encontré ${num(n)} cosas que ya subiste de nivel y no tienes marcadas.`}</span> <span>Cuentan aunque las hayas vendido: su maestría ya es tuya.</span></p>
    ${tiles(list, 11)}
    <button class="btn" data-acfill>Marcarlas como «Lo tengo»</button></section>`;
}

export function render() {
  if (!el) return;
  const a = account();
  keepFocus(el, () => { el.innerHTML = `${a ? cardHtml(a) : connectHtml()}
    ${msg ? `<p class="ac-msg" role="alert">${msg}</p>` : ''}
    ${a ? pasteHtml(a) : ''}
    ${fillHtml(a)}
    ${newsHtml(a)}
    ${moreHtml(a)}
    ${catsHtml(a)}
    <p class="hint ac-safe">Tu ID no es tu contraseña: con él solo se ve lo mismo que ve otro jugador en tu perfil. Se guarda en esta PC y solo se envía a los servidores de Warframe, como mucho una vez cada 12 horas y solo cuando tú lo pides.</p>`; });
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
  if (!a) return `<div class="ac-hero h-hero h-invite">${crest(null)}
      <div class="ac-who"><h2>Conecta tu cuenta de Warframe</h2>
        <p>Tu rango real y todo lo que subiste de nivel, en un clic. Sin darle tu contraseña a Alfa Fang.</p></div>
      <button class="btn big" data-jump="account" data-login>Iniciar sesión con Warframe</button></div>`;
  if (!a.at) return '';
  const { leveled, mastered } = tally(), done = new Set(mastered.map(i => i.u));
  // las que están más cerca de dominarse
  const close = leveled.filter(i => !done.has(i.u)).map(i => [i, itemRank(i, a.xp[i.u]) / maxRank(i)]).sort((p, q) => q[1] - p[1]).slice(0, 5).map(p => p[0]);
  return `<div class="ac-hero h-hero">
    ${crest(a.mr)}
    <div class="ac-who"><small>${esc(a.name || 'Tu cuenta')}</small><h2>${a.mr != null ? rankName(a.mr) : 'Rango sin dato'}</h2>
      <p><span>${`${num(mastered.length)} dominadas`}</span> · <span>${`${num(leveled.length - mastered.length)} subiendo`}</span></p>
      <button class="btn ghost small" data-jump="account">Ver mi cuenta</button> <button class="btn ghost small" data-jump="mastery">Ver mi maestría</button></div>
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
    if ('acopen' in b.dataset) openWf('home').catch(() => hooks.toast('No se pudo abrir el navegador'));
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
