// Sección Prueba: qué probar jugando, si la PC está lista y qué vio el lector.
import { store } from './store.js';
import { TESTS, lineFor, autoResults, report } from './trial-core.js';
import { guide } from './trial-core.js';
import { HELP } from './help.js';
import { reviewRows } from './review.js';
import { errors, clearErrors } from './errors.js';
import { reader } from './relics-rewards.js';
import { gameCheck, notify, copyText, namesOcr } from './net.js';
import { neededParts } from './relics.js';
import { diary, textOf } from './diary.js';
import { recognize } from './collect-ui.js';
import { locale, t as tr } from './i18n.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';
import { badge } from './look.js';
import { tileIco, headRing } from './look-a.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = t => new Date(t).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
let el = null, hooks = {};
const results = () => store.trial().tests;
function setResult(id, r) {
  const tests = { ...results() };
  if (r) tests[id] = { ...tests[id], ...r, t: Date.now() }; else delete tests[id];
  // «Volver a probar»: lo anterior a ahora ya no cuenta.
  store.setTrial({ tests, since: r ? store.trial().since : { ...store.trial().since, [id]: Date.now() } });
}

// ---------- Revisión previa ----------
const check = { game: null, busy: false };
let black = '';   /* lo que solo se sabe al hacer la lectura de prueba */
/** look: además toma una lectura de prueba de la ventana (solo cuando tocas «Revisar»). */
async function runCheck(look) {
  check.busy = true; renderTrial();
  try { check.game = await gameCheck(look); } catch (e) { check.game = { log: false, win: String(e.message || e), lang: '' }; }
  if (look) { check.seen = !check.game.win; black = /negra/.test(check.game.win) ? check.game.win : ''; }
  check.busy = false; renderTrial();
}
function checks() {
  const g = check.game, n = neededParts().size;
  return [
    { n: 'Lector', ok: reader.on, s: reader.on ? 'Encendido' : 'Apagado. Enciéndelo para probar las misiones y las fisuras.', act: reader.on ? '' : 'reader' },
    ...(g ? [
      { n: 'Registro del juego', ok: g.log, s: g.log ? 'Encontrado' : 'No está todavía. Aparece cuando abres Warframe.' },
      { n: 'Ventana de Warframe', ok: !g.win, s: g.win || `Se ve bien (${g.size})` },
      { n: 'Lectura de texto de Windows', ok: !!g.lang, s: g.lang ? `Lista (${g.lang})` : 'Windows no tiene OCR para tu idioma' },
    ] : []),
    { n: 'Lectura de pantalla', ok: store.setting('ocr') !== false, s: store.setting('ocr') !== false ? 'Permitida' : 'Apagada en Apariencia' },
    { n: 'Piezas por conseguir', ok: n > 0, s: n ? (n === 1 ? '1 en tus metas' : `${n} en tus metas`) : 'Ninguna. Marca «Me falta» en algo para probar el fin de misión.' },
  ];
}
const checksHtml = () => `
  <div class="tl-head"><h2>Antes de jugar</h2><span class="tl-btns"><button class="btn ghost small" data-tnotify>${icon('alarms')}Probar el aviso</button><button class="btn small" data-tcheck ${check.busy ? 'aria-disabled="true"' : ''}>${check.busy ? 'Revisando…' : 'Revisar'}</button></span></div>
  <p class="hint">Abre Warframe y toca «Revisar». Conviene tener el juego en ventana sin bordes y Alfa Fang en otro monitor.</p>
  <ul class="tl-checks">${checks().map(c => `<li class="${c.ok ? 'ok' : 'no'}"><span aria-hidden="true">${icon(c.ok ? 'check' : 'close')}</span><b>${c.n}</b><span>${esc(c.s)}</span>${c.act ? `<button class="btn small" data-treader>Encender el lector</button>` : ''}</li>`).join('')}</ul>`;

// ---------- Guía ----------
const ICO = { open: 'play', reader: 'eye', check: 'scan', report: 'copy', done: 'reward', alarm: 'alarms', collect: 'download', mini: 'mini', mission: 'world', relic: 'relics' };
const STEPS = {
  open: ['Abre Warframe', 'Ponlo en ventana sin bordes. Si tienes dos monitores, deja Alfa Fang en el otro.', ''],
  reader: ['Enciende el lector', 'Lee el registro que escribe el juego, para saber cuándo terminas una misión o sale una recompensa.', '<button class="btn" data-treader>Encender el lector</button>'],
  check: ['Comprueba que se ve el juego', 'Deja Warframe a la vista, en cualquier pantalla que no sea de carga.', '<button class="btn" data-tcheck>Revisar</button>'],
  report: ['Cuéntame qué falló', 'Ya probaste todo y algo no salió. Copia el informe y compártelo para arreglarlo.', '<button class="btn" data-tcopy>Copiar el informe</button>'],
  done: ['Todo funciona', 'Ya puedes jugar con Alfa Fang abierta. No hay nada más que probar.', ''],
};
const step = () => guide({ open: !!check.game && check.game.win !== 'Warframe no está abierto', reader: reader.on, seen: check.seen, results: results() });
function guideHtml() {
  const g = step(), [title, text, act] = STEPS[g.id] || [g.test.n, '', ''];
  return `<section class="tl-guide" aria-live="polite">${tileIco(ICO[g.test?.id || g.id], 'big')}<div>
    ${g.id === 'done' ? '' : `<span class="tl-steps" aria-hidden="true">${Array.from({ length: g.of }, (_, k) => `<i class="${k + 1 < g.n ? 'ok' : k + 1 === g.n ? 'on' : ''}"></i>`).join('')}</span>`}
    ${g.id === 'done' ? '' : `<small>Paso ${g.n} de ${g.of}</small>`}
    <h2>${title}</h2>
    ${g.test ? `<ol>${g.test.steps.map(s => `<li>${s}</li>`).join('')}</ol><p><b>Debe pasar:</b> <span>${g.test.good}</span></p>` : `<p>${text}</p>`}
    <div class="tl-btns">${g.test ? `${tryBtn(g.test.id)}<button class="btn small" data-tok="${g.test.id}">Funcionó</button><button class="btn ghost small" data-tbad="${g.test.id}">Falló</button>` : act}</div>
  </div></section>`;
}
/** El botón que ayuda a hacer cada prueba. */
const tryBtn = id => ({
  collect: '<button class="btn ghost small" data-tcollect>Abrir Carga rápida</button>',
  alarm: '<button class="btn ghost small" data-tdelay>Avisarme en 8 segundos</button>',
  mini: '<button class="btn ghost small" data-tmini>Abrir la versión mini</button>',
}[id] || `<button class="btn ghost small" data-tfake="${id}">Ensayar sin el juego</button>`);

// ---------- Pruebas ----------
function testHtml(x, k) {
  const r = results()[x.id];
  const auto = autoResults(diary.list, store.trial().since)[x.id];
  return `<article class="tl-test ${r?.r || ''}">
    <header>${tileIco(ICO[x.id])}<h3>${k + 1}. ${x.n}</h3>${r?.r === 'ok' ? badge('Funcionó', { ico: 'check', tone: 'energy' }) : r ? badge('Falló', { tone: 'warn' }) : badge('Sin probar')}</header>
    <ol>${x.steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <p class="hint"><b>Debe pasar:</b> <span>${x.good}</span></p>
    ${auto && !r ? `<p class="tl-last"><b>Lo último que vi:</b> <span>${esc(lineFor(auto.e))}</span></p>` : ''}
    ${r?.r === 'bad' ? `<textarea data-tnote="${x.id}" rows="2" aria-label="Qué pasó" placeholder="¿Qué pasó? Por ejemplo: salió el aviso, pero marcó otra pieza.">${esc(r.note)}</textarea>` : ''}
    <div class="tl-btns">
      ${tryBtn(x.id)}
      ${r ? `<button class="link" data-tclear="${x.id}">Volver a probar</button>` : `<button class="btn small" data-tok="${x.id}">Funcionó</button><button class="btn ghost small" data-tbad="${x.id}">Falló</button>`}
    </div>
  </article>`;
}

// ---------- Lectura de prueba ----------
const now = { left: 0, msg: '', timer: null };
function readNow() {
  now.left = 5; now.msg = ''; renderTrial();
  clearInterval(now.timer);
  now.timer = setInterval(async () => {
    if (--now.left > 0) return renderTrial();
    clearInterval(now.timer); now.left = 0; now.msg = 'Leyendo…'; renderTrial();
    try {
      const lines = await namesOcr(), hits = (await recognize(lines)).slice(0, 12);
      now.msg = hits.length ? `Reconocí: ${hits.join(', ')}` : lines.length ? `Leí ${lines.length} renglones, pero ningún nombre que conozca.` : 'No había texto que leer.';
      diary.add('now', { hits, text: textOf(lines) });
    } catch (e) { now.msg = String(e.message || e); diary.add('now', { err: now.msg }); }
    renderTrial();
  }, 1000);
}

// ---------- Diario ----------
const LOG = { on: 'play', off: 'pause', log: 'folder', screen: 'relics', end: 'session', mission: 'world', solo: 'relics', mark: 'check', undo: 'undo', relic: 'relics', fin: 'reward', collect: 'download', now: 'scan' };
const open = new Set();   /* lecturas desplegadas, para que no se cierren al redibujar */
function rowHtml(e) {
  const text = e.d?.text?.length ? `<details data-tt="${e.t}" ${open.has(String(e.t)) ? 'open' : ''}><summary>Ver el texto leído</summary><pre data-no-tr>${e.d.text.map(esc).join('\n')}</pre></details>` : '';
  return `<li>${icon(e.d?.err || e.k === 'failed' || e.k === 'nolog' ? 'warn' : LOG[e.k] || 'note')}<time>${when(e.t)}</time><div><span>${esc(lineFor(e))}</span>${text}</div></li>`;
}
const diaryHtml = () => `
  <div class="tl-head"><h2>Diario del lector</h2><span class="tl-btns">
    <button class="btn ghost small" data-tnow ${now.left || now.msg === 'Leyendo…' ? 'aria-disabled="true"' : ''}>${now.left ? `Vuelve al juego: ${now.left}` : 'Leer la pantalla ahora'}</button>
    ${diary.list.length ? '<button class="link" data-tempty>Vaciar</button>' : ''}</span></div>
  <p class="hint">Lo que el lector vio y lo que hizo. Se guarda solo en esta PC, con el texto de las últimas 8 lecturas; las imágenes nunca se guardan.</p>
  ${now.msg ? `<p class="tl-last" role="status">${esc(now.msg)}</p>` : ''}
  ${diary.list.length ? `<ul class="tl-diary">${diary.list.slice(0, 40).map(rowHtml).join('')}</ul>` : '<p class="hint">Todavía nada. Enciende el lector y juega una misión.</p>'}`;

// ---------- Informe ----------
const version = () => document.querySelector('.brand-ver')?.textContent.replace('v', '') || '';
const reportText = () => report({ version: version(), checks: checks(), services: reviewRows(), results: results(), diary: diary.list, errors: errors() }, tr, when);
export const fullReport = reportText;
let showReport = false;
const reportHtml = () => `
  <div class="tl-head"><h2>Si algo falló</h2><span class="tl-btns"><button class="btn small" data-tcopy>${icon('copy')}Copiar el informe</button></span></div>
  <p class="hint">Copia el informe y pégalo donde lo quieras compartir. Trae tus resultados, el diario, los errores de la app y el texto que se leyó de la pantalla, donde pueden salir nombres de tu escuadrón. Revísalo antes; no se envía solo.</p>
  <details data-treport ${showReport ? 'open' : ''}><summary>Ver el informe</summary><pre data-no-tr>${showReport ? esc(reportText()) : ''}</pre></details>`;

const helpHtml = () => `
  <h2 id="trial-help">Si algo no sale</h2>
  <div class="tl-help">${HELP.map(([q, a], k) => `<details data-tt="h${k}" ${open.has('h' + k) ? 'open' : ''}><summary>${q}</summary><p>${a}</p></details>`).join('')}</div>`;

export function renderTrial(into) {
  el = into || el;
  if (!el || !el.closest('.view.active')) return;
  if (el.contains(document.activeElement) && document.activeElement.matches('textarea')) return;   /* estás escribiendo */
  if (!check.game && !check.busy) { check.busy = true; gameCheck(false).then(g => { check.game = g; }, () => {}).finally(() => { check.busy = false; renderTrial(); }); }
  const done = TESTS.filter(x => results()[x.id]?.r === 'ok').length;
  keepFocus(el, () => { el.innerHTML = `
    ${guideHtml()}
    ${checksHtml()}
    ${headRing({ n: done, of: TESTS.length, title: 'Qué probar' })}
    <div class="tl-tests">${TESTS.map(testHtml).join('')}</div>
    ${helpHtml()}
    ${reportHtml()}
    ${diaryHtml()}
    <label class="field check tl-home"><input type="checkbox" data-thome ${store.trial().hide ? '' : 'checked'}> Recordármelo en Inicio</label>
  `; });
}

/** h: {toast, refresh, reader(on), collect, rehearse} */
export function bindTrial(root, h) {
  el = root; hooks = h;
  // Mientras ves esta sección: ¿ya abriste Warframe? Así la guía avanza sola.
  setInterval(async () => {
    if (check.busy || now.left || document.hidden || !el.closest('.view.active')) return;
    const g = await gameCheck(false).catch(() => null);
    if (!g || check.busy) return;
    if (!g.win) g.win = black;
    if (g.win !== check.game?.win || g.log !== check.game?.log) { check.game = g; if (g.win === 'Warframe no está abierto') check.seen = false; renderTrial(); }
  }, 5000);
  diary.onChange = () => {
    for (const [id, a] of Object.entries(autoResults(diary.list, store.trial().since))) if (a.ok && !results()[id]) setResult(id, { r: 'ok' });
    renderTrial();
  };
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    if (d.tok) { setResult(d.tok, { r: 'ok' }); hooks.toast('Anotado: funcionó'); }
    else if (d.tbad) { setResult(d.tbad, { r: 'bad' }); hooks.toast('Anotado. Cuéntame qué pasó y copia el informe.'); }
    else if (d.tclear) setResult(d.tclear, null);
    else if ('tcollect' in d) return hooks.collect();
    else if ('tcheck' in d) return runCheck(true);
    else if ('treader' in d) hooks.reader(true);
    else if ('tnotify' in d) { notify('Alfa Fang', 'Así te aviso mientras juegas.'); return hooks.toast('Aviso enviado'); }
    else if ('tdelay' in d) { setTimeout(() => notify('Alfa Fang', 'Así te aviso mientras juegas.'), 8000); return hooks.toast('Vuelve al juego: el aviso sale en 8 segundos'); }
    else if ('tmini' in d) return hooks.mini();
    else if ('tempty' in d) { diary.clear(); return; }
    else if ('tcopy' in d) {
      try { await copyText(reportText()); clearErrors(); hooks.toast('Informe copiado'); }
      catch { hooks.toast('No se pudo copiar'); }
      return;
    }
    else if (d.tfake) return hooks.rehearse(d.tfake);
    else if ('tnow' in d) return readNow();
    renderTrial();
  });
  root.addEventListener('change', e => {
    const id = e.target.dataset.tnote;
    if (id) setResult(id, { note: e.target.value.trim().slice(0, 500) });
    if ('thome' in e.target.dataset) store.setTrial({ hide: !e.target.checked });
  });
  root.addEventListener('toggle', e => {
    const t = e.target.dataset?.tt;
    if (t) { if (e.target.open) open.add(t); else open.delete(t); }
    if ('treport' in (e.target.dataset || {}) && e.target.open !== showReport) { showReport = e.target.open; e.target.querySelector('pre').textContent = showReport ? reportText() : ''; }
  }, true);
}
