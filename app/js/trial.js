// Sección Prueba: qué probar jugando, si la PC está lista y qué vio el lector.
import { store } from './store.js';
import { TESTS } from './trial-core.js';
import { reader } from './relics-rewards.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let el = null, hooks = {};
const results = () => store.trial().tests;
function setResult(id, r) {
  const tests = { ...results() };
  if (r) tests[id] = { ...tests[id], ...r, t: Date.now() }; else delete tests[id];
  store.setTrial({ tests });
}


// ---------- Pruebas ----------
function testHtml(x, k) {
  const r = results()[x.id];
  return `<article class="tl-test ${r?.r || ''}">
    <header><h3>${k + 1}. ${x.n}</h3><span class="tag ${r?.r === 'ok' ? 'avail' : r ? 'bad' : 'vault'}">${r?.r === 'ok' ? 'Funcionó' : r ? 'Falló' : 'Sin probar'}</span></header>
    <ol>${x.steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <p class="hint"><b>Debe pasar:</b> <span>${x.good}</span></p>
    <div class="tl-btns">
      ${x.id === 'collect' ? '<button class="btn ghost small" data-tcollect>Abrir Carga rápida</button>' : ''}
      ${r ? `<button class="link" data-tclear="${x.id}">Volver a probar</button>` : `<button class="btn small" data-tok="${x.id}">Funcionó</button><button class="btn ghost small" data-tbad="${x.id}">Falló</button>`}
    </div>
  </article>`;
}




export function renderTrial(into) {
  el = into || el;
  if (!el || !el.closest('.view.active')) return;
  const done = TESTS.filter(x => results()[x.id]?.r === 'ok').length;
  el.innerHTML = `
    <div class="rt-head"><h2>Qué probar</h2><b class="${done === TESTS.length ? 'all' : ''}">${done} de ${TESTS.length}</b></div>
    <div class="bar rt-bar"><div class="bar-fill" style="width:${done / TESTS.length * 100}%"></div></div>
    <div class="tl-tests">${TESTS.map(testHtml).join('')}</div>
  `;
}

/** h: {toast, refresh, reader(on), collect, rehearse} */
export function bindTrial(root, h) {
  el = root; hooks = h;
  root.addEventListener('click', async e => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (!b) return;
    if (d.tok) { setResult(d.tok, { r: 'ok' }); hooks.toast('Anotado: funcionó'); }
    else if (d.tbad) { setResult(d.tbad, { r: 'bad' }); hooks.toast('Anotado: falló'); }
    else if (d.tclear) setResult(d.tclear, null);
    else if ('tcollect' in d) return hooks.collect();
    renderTrial();
  });
}
