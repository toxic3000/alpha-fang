// Prueba de humo: abre la app de verdad (app/index.html y app/js/app.js) en jsdom, sin navegador, y recorre todo.
//   node tools/smoke.mjs            español e inglés × vacio, ejemplo y sinred
//   node tools/smoke.mjs en ejemplo solo esa combinación     node tools/smoke.mjs --solo=market   solo ese módulo (o varios: --solo=ledger,market)
// Con SMOKE_VER=1 dice cuánto tarda cada paso y la memoria.
// Falla si hay una excepción, una promesa rechazada, un console.error, una consulta sin respuesta guardada,
// «undefined», «NaN» u «[object Object]» a la vista, código dentro del HTML (la CSP lo bloquea) o,
// en inglés, un texto sin traducir.
//
// Cada módulo agrega sus pasos en tools/smoke/<nombre>.smoke.mjs (se cargan solos):
//   export default async ({ window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ }) => { … }
//   export const seed = (data, { catalog, state, lang }) => { data.algo = … };   opcional: datos de ejemplo suyos
//   export const fixtures = { '/wfm/v2/algo': { data: [] } };                    opcional: valor o (ruta, estado) => valor
//   export const offline = true;                                                opcional: correr también sin internet
// go('market') abre una sección; click, type y key aceptan un selector o un elemento, esperan y revisan la pantalla.
// Un módulo de app/ se importa DENTRO de la función con await import('../../app/js/x.js'), no arriba del archivo.
// Respuestas guardadas: tools/fixtures/<ruta>.json; una carpeta «_» sirve para cualquier nombre. En los JSON,
// "@+90" es dentro de 90 minutos y "@-5", hace 5.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.join(HERE, '..', 'app'), FIX = path.join(HERE, 'fixtures');
const LANGS = ['es', 'en'], STATES = ['vacio', 'ejemplo', 'sinred'], LIMIT = 900000;   // a prioridad baja y con la mitad de los núcleos, las seis a la vez tardan unos 200 s
const args = process.argv.slice(2), child = args[0] === '--hijo', only = args.find(a => a.startsWith('--solo='))?.slice(7);
const BAD = /\bundefined\b|\bNaN\b|\[object \w+\]|Invalid Date/;
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
/** Un error en una línea: el mensaje y dónde pasó dentro de la app o de las pruebas. */
const why = e => { const l = String(e?.stack || e).split('\n').map(x => x.trim()); const diff = e?.generatedMessage && e.operator?.endsWith('trictEqual') ? ` salió ${String(JSON.stringify(e.actual)).slice(0, 200)}, se esperaba ${String(JSON.stringify(e.expected)).slice(0, 200)}` : ''; return [l[0] + diff, ...l.slice(1).filter(x => /\/(app|tools)\//.test(x)).slice(0, 3).map(x => x.replace(/file:\/\/\S*?\/(app|tools)\//, '$1/'))].join(' | '); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

if (child) await run(args[1], args[2]); else await main();

/* ---------- el que reparte: un proceso por idioma y estado, con prioridad baja y los que quepan en la memoria libre (medio GB cada uno, se dejan 3) ---------- */
async function main() {
  const pick = (all, name) => { const p = all.filter(x => args.includes(x)); return p.length ? p : all; };
  const bad = args.filter(a => !a.startsWith('--solo=') && ![...LANGS, ...STATES].includes(a));
  if (bad.length) { console.error('No conozco: ' + bad.join(', ')); process.exit(2); }
  const t0 = Date.now(), jobs = pick(STATES).flatMap(s => pick(LANGS).map(l => [l, s]));
  let failed = 0;
  // Los archivos que pide la página existen.
  const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
  for (const [, f] of html.matchAll(/<(?:link|script|img)[^>]*?(?:href|src)="([^"]+)"/g)) if (!fs.existsSync(path.join(APP, f))) { failed++; console.log(`FALLA  index.html pide ${f} y no existe`); }
  const one = async ([l, s]) => {
    const t = Date.now(), p = spawn(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', '--disable-warning=ExperimentalWarning', fileURLToPath(import.meta.url), '--hijo', l, s, ...(only ? ['--solo=' + only] : [])], { windowsHide: true });
    try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* sigue con la normal */ }
    let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
    const kill = setTimeout(() => { out += `\n  - tardó más de ${LIMIT / 1000} s`; p.kill(); }, LIMIT);
    const code = await new Promise(r => p.on('close', r)); clearTimeout(kill);
    if (code !== 0) failed++;
    console.log(`${code === 0 ? 'bien ' : 'FALLA'}  ${l} ${s.padEnd(7)} ${((Date.now() - t) / 1000).toFixed(1)} s${out.trimEnd() ? '\n' + out.trimEnd() : ''}`);
  };
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, Math.floor((os.freemem() / 2 ** 30 - 3) * 2))) }, async () => { while (jobs.length) await one(jobs.shift()); }));
  console.log(`${failed ? `Prueba de humo: ${failed} con fallas` : 'Prueba de humo: todo bien'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(failed ? 1 : 0);
}

/* ---------- un recorrido ---------- */
async function run(lang, state) {
  const online = state !== 'sinred', problems = [], skipped = [];
  let where = 'al abrir';
  const seen = new Set(), fail = m => { if (!seen.has(m)) { seen.add(m); problems.push(`[${where}] ${m}`); } };   // lo mismo se dice una vez
  
  process.on('unhandledRejection', e => fail('promesa rechazada: ' + why(e)));
  process.on('uncaughtException', e => fail('excepción: ' + why(e)));
  console.error = (...a) => fail('console.error: ' + a.map(why).join(' '));
  console.warn = (...a) => { if (online) fail('console.warn: ' + a.map(why).join(' ')); };

  const net = { busy: 0, extra: {} };
  const window = await page(fail, net, online, state), { document } = window;
  const mods = [];
  const dir = path.join(HERE, 'smoke');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.smoke.mjs')).sort() : []) {
    const name = f.replace('.smoke.mjs', '');
    if (only && !only.split(',').includes(name)) continue;
    where = f;
    try { const m = await import(pathToFileURL(path.join(dir, f))); mods.push({ name, m }); Object.assign(net.extra, m.fixtures); }
    catch (e) { fail('no se pudo cargar: ' + why(e)); }
  }
  where = 'al abrir';
  const catalog = json(path.join(APP, 'data/catalog.json')), data = state === 'ejemplo' ? await example(catalog) : null;
  if (data) for (const { name, m } of mods) try { await m.seed?.(data, { catalog, state, lang }); } catch (e) { fail(`datos de ${name}: ${why(e)}`); }
  window.localStorage.setItem('alphafang.lang', lang);
  if (data) window.localStorage.setItem('alphafang.v1', JSON.stringify(data));

  /* herramientas de los pasos */
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  let last = Date.now();
  new window.MutationObserver(() => { last = Date.now(); }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
  const settle = async (max = 2500) => { const t = Date.now(); last = t; do await sleep(5); while (Date.now() - t < max && (net.busy || Date.now() - last < 14)); };
  const check = () => { look(document, fail); if (lang === 'en') for (const s of window.__i18nMissing || []) if (!told.has(s)) { told.add(s); fail(`sin traducir: «${s}»`); } };
  const told = new Set();
  const wait = async (ms = 0) => { if (ms) await sleep(ms); await settle(); check(); };
  const until = async (fn, max = 5000) => { const t = Date.now(); let v; while (!(v = await fn())) { if (Date.now() - t > max) throw new Error('no llegó lo que se esperaba: ' + fn); await sleep(20); } await wait(); return v; };
  const find = x => { const el = typeof x === 'string' ? $(x) : x; if (!el) throw new Error('no existe ' + x); return el; };
  const usable = x => { const el = find(x); if (hiddenBy(el)) throw new Error(`no está a la vista: ${typeof x === 'string' ? x : el.outerHTML.slice(0, 90)}`); if (el.disabled) throw new Error('está apagado: ' + el.outerHTML.slice(0, 90)); return el; };
  const click = async x => { usable(x).click(); await wait(); };
  const type = async (x, value) => {
    const el = usable(x), ev = n => el.dispatchEvent(new window.Event(n, { bubbles: true }));
    el.focus();
    if (['checkbox', 'radio'].includes(el.type)) { if (el.checked !== !!value) el.click(); } else { el.value = value; if (el.tagName === 'SELECT' && el.value !== String(value)) throw new Error(`no hay opción «${value}»`); ev('input'); ev('change'); }
    await wait(/^(SELECT|checkbox|radio)$/.test(el.tagName === 'SELECT' ? el.tagName : el.type) ? 0 : 170);   // los buscadores esperan un momento antes de buscar
  };
  const key = async (k, opts = {}, x = document.activeElement || document.body) => { find(x).dispatchEvent(new window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...opts })); await wait(); };
  const go = async view => { await click(`.nav-btn[data-view="${view}"]`); assert.ok($(`#view-${view}`)?.classList.contains('active'), `no se abrió ${view}`); };
  const step = async (name, fn) => { where = name; const t = Date.now(); try { await fn(); check(); } catch (e) { fail(why(e)); } for (const d of $$('dialog[open]')) d.close(); await settle(); if (process.env.SMOKE_VER) process.stdout.write(`  ${name}: ${Date.now() - t} ms\n`); };
  const ctx = { window, document, lang, state, go, click, type, key, wait, until, check, assert, $, $$ };

  // Arranca la app. Un import que no termina (await sin fin) también es falla.
  await step('al abrir', async () => {
    await Promise.race([import(pathToFileURL(path.join(APP, 'js/app.js'))), sleep(20000).then(() => { throw new Error('la app no terminó de abrir'); })]);
    await wait();
    assert.equal(document.documentElement.lang, lang);
    assert.equal($('.nav-btn[data-view="relics"]').textContent.includes('Relics'), lang === 'en', 'el idioma no se aplicó');
    assert.equal(!!$('#welcome').open, !data, 'la bienvenida sale solo la primera vez');
    if (data) assert.equal($('#badge-goals').textContent, String(Object.values(data.items).filter(s => ['want', 'building'].includes(s.st)).length), 'no se leyeron los datos de ejemplo');
    await until(() => $('#net-state').hidden === online);   // el aviso de sin conexión, solo sin conexión
  });
  if (!only) await tour({ ...ctx, step, skipped });
  for (const { name, m } of mods) if (typeof m.default === 'function' && (online || m.offline)) await step(name, async () => { await go('home'); await m.default(ctx); });
  await step('al terminar', async () => { await sleep(400); await settle(); });

  if (skipped.length) process.stdout.write(`  (no encontré, y me salté: ${skipped.join(', ')})\n`);
  for (const p of problems.slice(0, 40)) process.stdout.write(`  - ${p}\n`);
  if (problems.length > 40) process.stdout.write(`  … y ${problems.length - 40} más\n`);
  if (process.env.SMOKE_VER) process.stdout.write(`  memoria ${Math.round(process.memoryUsage().rss / 1048576)} MB\n`);
  process.exitCode = problems.length ? 1 : 0;
  await new Promise(r => process.stdout.write('', r));
  process.exit();
}

/* ---------- el recorrido de la app ---------- */
async function tour({ $, $$, document, state, go, click, type, key, wait, until, step, assert, skipped }) {
  // Lo propio de una sección se toca si está: si alguien la rediseña, su recorrido va en tools/smoke/.
  const opt = async (sel, fn = click) => { const el = $(sel); if (!el || hiddenBy(el) || el.disabled) { skipped.push(sel); return false; } await fn(el); return true; };
  const views = $$('.nav-btn').map(b => b.dataset.view);
  for (const v of views) await step(v, async () => {
    await go(v);
    assert.ok($('#view-' + v).textContent.trim().length > 20, 'la sección está vacía');
    // Pestañas y filtros a la vista. Se buscan de nuevo cada vez porque la sección se vuelve a dibujar.
    const tabs = () => $$(`#view-${v} [role="tab"], #view-${v} .chip`).filter(b => !hiddenBy(b) && !b.disabled);
    for (let k = 0, n = Math.min(tabs().length, 14); k < n; k++) if (tabs()[k]) {
      const { wtab, htab } = tabs()[k].dataset, tab = tabs()[k].matches('[role="tab"]') && (wtab ? `[data-wtab="${wtab}"]` : htab && `[data-htab="${htab}"]`);
      await click(tabs()[k]);
      if (tab) assert.equal($(tab).getAttribute('aria-selected'), 'true', `la pestaña ${tab} no responde`);
      if (wtab) assert.deepEqual([$('#world').hidden, $('#alarms').hidden], [wtab !== 'now', wtab !== 'alarms'], `la pestaña ${tab} no cambia lo que se ve`);
    }
    if (tabs()[0]) await click(tabs()[0]);
  });
  await step('arsenal: filtros', async () => {
    await go('arsenal');
    for (const s of ['#f-status', '#f-sort']) await opt(s, async el => { for (const o of [...el.options].map(o => o.value).reverse()) await type(s, o); });
    await opt('#q', async () => { await type('#q', 'rhino'); assert.ok($('#grid .card'), 'la búsqueda no encontró nada'); });
  });
  await step('ficha', async () => {
    const us = state === 'ejemplo' ? $$('#grid .card').slice(0, 4) : $$('#grid .card').slice(0, 2);
    for (const u of us.map(c => c.dataset.u)) {
      await click($$('#grid .card').find(c => c.dataset.u === u));
      assert.ok($('#drawer').classList.contains('open'), 'no se abrió la ficha');
      await wait(400);
    }
    for (const st of ['owned', 'building', 'want']) await opt(`#drawer-body .st-btn[data-st="${st}"]:not(.on)`);
    await opt('#drawer-body [data-act="start"]'); await opt('#drawer-body [data-act="claim"]'); await opt('#drawer-body [data-fav]');
    await click('#drawer-close'); await type('#q', '');
  });
  await step('marcar varios', async () => { await click('#multi-on'); await click('#grid .card'); await click('[data-multi="want"]'); await click('#multi-undo'); await click('#multi-off'); });
  await step('mis metas y fundición', async () => { for (const v of ['goals', 'foundry']) { await go(v); const r = $(`#view-${v} .row[data-u]`); if (r) { await click(r); await click('#drawer-close'); } } });
  await step('reliquias', async () => { await go('relics'); await opt('#rq', async () => { await type('#rq', 'Rhino Prime'); await type('#rq', ''); }); });
  await step('market', async () => {
    await go('market');
    if (state === 'sinred') return;
    await opt('#mk-q', async () => { await type('#mk-q', 'rhino'); if (await opt('#mk-results [data-watch]') && $('#mk-q')) { await type('#mk-q', 'mag prime'); await opt('#mk-results [data-add]'); } });
    await wait(1200);   // los precios llegan de uno en uno
  });
  await step('builds', async () => {
    await go('builds');
    if (!$('#builds [data-build]')) await opt('#build-q', async () => { await type('#build-q', 'rhino'); await opt('#builds [data-new]'); });
    else { for (let k = 0, n = $$('#builds [data-build]').length; k < n; k++) if ($$('#builds [data-build]')[k]) { await click($$('#builds [data-build]')[k]); await opt('#builds [data-slot="3"]'); await opt('#build-back'); } }
  });
  await step('apariencia', async () => {
    await go('settings');
    for (const t of $$('[data-theme]').filter(b => b.closest('#themes')).map(b => b.dataset.theme)) await click(`#themes [data-theme="${t}"]`);
    await opt('#bk-now'); await opt('#show-keys'); await opt('#keys-close'); await opt('#show-welcome');
  });
  await step('buscador', async () => { await click('#finder-open'); await type('#fd-q', 'rhino'); assert.ok($('#fd-list').children.length, 'el buscador no encontró nada'); await type('#fd-q', 'xyzxyz'); });
  await step('carga rápida', async () => {
    await go('arsenal'); await click('#collect-open'); await click('[data-cutab="paste"]');
    await type('#cu-text', 'Rhino Prime\nBraton Prime\nzzzz'); await click('#cu-paste'); await opt('#cu-clear');
  });
  await step('recompensa', async () => { await go('goals'); await opt('#reward-open', async el => { await click(el); await type('#reward-q', 'forma'); await opt('#reward-results button'); }); await opt('#history [data-undo]'); });
  await step('versión mini', async () => { await click('#mini-open'); assert.ok(!$('#mini').hidden, 'no se abrió'); await wait(1100); await key('m', { ctrlKey: true }); assert.ok($('#mini').hidden, 'no se cerró'); });
  await step('otra vuelta', async () => { for (const v of views) await go(v); });   // con lo que se movió en el recorrido
}

/* ---------- qué se ve mal ---------- */
function hiddenBy(el) { return el.closest('[hidden], .view:not(.active), dialog:not([open]), .drawer:not(.open), details:not([open]) > :not(summary)'); }
function look(document, fail) {
  const walk = el => {
    if (el.matches('script, style, [hidden], .view:not(.active), dialog:not([open]), .drawer:not(.open)')) return;
    for (const a of el.attributes) {
      if (/^on/.test(a.name)) fail(`código dentro del HTML (${a.name}): ${el.outerHTML.slice(0, 120)}`);
      if (BAD.test(a.value) || (a.name === 'src' && /\/(null)?$/.test(a.value))) fail(`atributo ${a.name}="${a.value.slice(0, 80)}" en <${el.localName} class="${el.className}">`);
    }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && BAD.test(el.value)) fail(`campo con «${el.value}»`);
    for (const n of el.childNodes) {
      if (n.nodeType === 1) walk(n);
      else if (n.nodeType === 3 && BAD.test(n.nodeValue)) fail(`se ve «${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 120)}» en <${el.localName} class="${el.className}">`);
    }
  };
  walk(document.body);
}

/* ---------- la página: jsdom con lo que le falta ---------- */
async function page(fail, net, online, state) {
  const { JSDOM, VirtualConsole } = await import('jsdom');
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => { if (e.type !== 'not-implemented' && !/^Not implemented/.test(e.message)) fail('excepción: ' + why(e.cause || e)); });
  const { window } = new JSDOM(fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), { url: 'http://localhost/', pretendToBeVisual: true, virtualConsole: vc });
  const W = window, set = (o, k, value) => Object.defineProperty(o, k, { value, configurable: true, writable: true });
  const miss = (o, k, v) => { if (!(k in o)) set(o, k, v); };

  const D = W.HTMLDialogElement.prototype;
  miss(D, 'show', function () { this.setAttribute('open', ''); });
  miss(D, 'showModal', function () {   // como el navegador: abrir dos veces es un error
    if (this.hasAttribute('open')) throw new W.DOMException('El diálogo ya estaba abierto', 'InvalidStateError');
    this.setAttribute('open', ''); (this.querySelector('[autofocus]') || this.querySelector('button, input, select, textarea'))?.focus();
  });
  miss(D, 'close', function (v) { if (!this.hasAttribute('open')) return; if (v !== undefined) this.returnValue = v; this.removeAttribute('open'); setTimeout(() => this.dispatchEvent(new W.Event('close')), 0); });
  const E = W.Element.prototype;
  for (const k of ['scrollIntoView', 'scrollTo', 'scrollBy', 'setPointerCapture', 'releasePointerCapture']) miss(E, k, () => {});
  miss(E, 'animate', () => ({ finished: Promise.resolve(), cancel() {}, finish() {}, addEventListener() {} }));
  miss(E, 'checkVisibility', function () { return !hiddenBy(this); });
  if (!('innerText' in W.HTMLElement.prototype)) Object.defineProperty(W.HTMLElement.prototype, 'innerText', { configurable: true, get() { return this.textContent; }, set(v) { this.textContent = v; } });
  const ctx2d = new Proxy({}, { get: (t, k) => t[k] ?? (k === 'measureText' ? s => ({ width: String(s).length * 7 }) : /^create|^getImageData/.test(String(k)) ? () => ({ addColorStop() {}, data: [] }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  set(W.HTMLCanvasElement.prototype, 'getContext', () => ctx2d);
  set(W.HTMLCanvasElement.prototype, 'toDataURL', () => 'data:image/png;base64,');
  set(W.HTMLMediaElement.prototype, 'play', () => Promise.resolve()); set(W.HTMLMediaElement.prototype, 'pause', () => {});   // nada suena
  miss(W, 'matchMedia', q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  class Seen { constructor(fn) { this.fn = fn; } observe(el) { setTimeout(() => this.fn([{ target: el, isIntersecting: true, intersectionRatio: 1, contentRect: { width: 800, height: 600 } }], this), 0); } unobserve() {} disconnect() {} takeRecords() { return []; } }
  miss(W, 'IntersectionObserver', Seen); miss(W, 'ResizeObserver', Seen);
  miss(W, 'CSS', {}); miss(W.CSS, 'escape', s => String(s).replace(/[^\w-]/g, c => '\\' + c)); miss(W.CSS, 'supports', () => true);
  miss(W, 'requestIdleCallback', fn => setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 10 }), 0)); miss(W, 'cancelIdleCallback', clearTimeout);
  miss(W, 'indexedDB', fakeDb());
  set(W, 'scrollTo', () => {}); set(W, 'open', () => null); set(W, 'alert', () => {}); set(W, 'confirm', () => true); set(W, 'prompt', () => null);
  set(W.navigator, 'clipboard', { writeText: async () => {}, readText: async () => '' });
  if (!online) set(W.navigator, 'onLine', false);
  for (const U of [W.URL, URL]) { set(U, 'createObjectURL', () => 'blob:prueba'); set(U, 'revokeObjectURL', () => {}); }

  set(W, 'fetch', async (input, opts) => {
    net.busy++;
    try { await sleep(2); opts?.signal?.throwIfAborted?.(); return answer(new URL(typeof input === 'string' ? input : input.url || input.href, 'http://localhost/')); } finally { net.busy--; }
  });
  function answer(u) {
    const p = decodeURIComponent(u.pathname), ours = u.hostname === 'localhost';
    const api = !ours || /^\/(wfm\/|world$|eelog$)/.test(p);
    const reply = x => new Response(typeof x === 'string' ? x : JSON.stringify(times(x)), { headers: { 'Content-Type': 'application/json' } });
    if (!api) {   // un archivo de la app
      const f = path.join(APP, p);
      if (f.startsWith(path.resolve(APP)) && fs.existsSync(f) && fs.statSync(f).isFile()) return new Response(fs.readFileSync(f));
      if (!(p in net.extra)) { fail('la app pide un archivo que no existe: ' + p); return new Response('', { status: 404 }); }
    } else if (!online) throw new TypeError('Failed to fetch');
    const k = ours ? p : u.origin + p, own = net.extra[k + u.search] ?? net.extra[k];
    if (own !== undefined) return reply(typeof own === 'function' ? own(k + u.search, state) : own);
    if (u.href === 'https://data.jsdelivr.com/v1/package/npm/@wfcd/items') return reply({ tags: { latest: json(path.join(APP, 'data/catalog.json')).version } });
    if (u.pathname === '/gh/WFCD/warframe-drop-data@gh-pages/data/info.json') return reply({ modified: json(path.join(APP, 'data/catalog.json')).drops });   // tablas de botín: sin novedades
    const f = ours && saved(p);
    if (!f) { fail(`falta una respuesta guardada para ${k}${u.search}`); return new Response('{}', { status: 404 }); }
    const d = json(f);
    if (p === '/world' && state === 'ejemplo') Object.assign(d.voidTrader, { activation: '@-600', expiry: '@+1500', inventory: [{ item: 'Primed Flow', ducats: 350, credits: 110000 }, { item: 'Orthos Prime', ducats: 100, credits: null }] });   // con Baro en su sitio
    return reply(d);
  }

  // Los módulos corren en node: ven la página como si fuera la suya.
  const own = new Set(['Event', 'EventTarget', 'CustomEvent', 'MessageEvent', 'AbortController', 'AbortSignal', 'Blob', 'File', 'FormData', 'DOMException', 'navigator', 'localStorage', 'sessionStorage', 'Storage', 'fetch', 'WebSocket']);
  for (const k of Object.getOwnPropertyNames(W)) if (own.has(k) || !(k in globalThis)) try { set(globalThis, k, W[k]); } catch { /* fijo de node */ }
  for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent', 'getComputedStyle', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'scrollTo']) set(globalThis, k, W[k].bind(W));
  set(globalThis, 'window', W); set(globalThis, 'self', W);
  // En una PC ocupada la tanda dura más de 5 minutos: lo que la app repite cada tanto (pedir otra vez el mundo) no debe caer a media prueba y cambiarle los datos.
  const again = globalThis.setInterval; globalThis.setInterval = (fn, ms, ...a) => again(fn, ms >= 3e5 ? 2 ** 31 - 1 : ms, ...a);
  return W;
}
/** Respuesta guardada: el archivo exacto o, si no, el de la carpeta «_». */
function saved(p) {
  let d = FIX;
  const parts = p.split('/').filter(Boolean);
  if (parts.some(x => x === '..')) return null;
  for (const [k, x] of parts.entries()) {
    const n = k === parts.length - 1 ? '.json' : '', f = [x, '_'].map(y => path.join(d, y + n)).find(y => fs.existsSync(y));
    if (!f) return null;
    d = f;
  }
  return d;
}
function times(x) {
  if (typeof x === 'string') { const m = /^@([+-]\d+)$/.exec(x); return m ? new Date(Date.now() + m[1] * 6e4).toISOString() : x; }
  return Array.isArray(x) ? x.map(times) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, times(v)])) : x;
}
/** Lo justo de IndexedDB: guardar y leer por llave. */
function fakeDb() {
  const stores = {}, ask = (fn, tx) => { const r = {}; setTimeout(() => { r.result = fn(); r.onsuccess?.({ target: r }); if (tx) setTimeout(() => tx.oncomplete?.(), 0); }, 0); return r; };
  const db = { createObjectStore: n => { stores[n] = new Map(); return {}; }, objectStoreNames: { contains: n => n in stores }, close() {},
    transaction: () => { const tx = { objectStore: n => ({
      get: k => ask(() => structuredClone(stores[n].get(k)), tx), put: (v, k) => { v = structuredClone(v); return ask(() => { stores[n].set(k, v); }, tx); },
      delete: k => ask(() => { stores[n].delete(k); }, tx), getAllKeys: () => ask(() => [...stores[n].keys()], tx) }) }; return tx; } };
  let made = false;
  return { open: () => { const r = { result: db }; setTimeout(() => { if (!made) { made = true; r.onupgradeneeded?.({ target: r }); } r.onsuccess?.({ target: r }); }, 0); return r; } };
}

/* ---------- datos de ejemplo ---------- */
async function example(cat) {
  const { readProfile } = await import('../app/js/account-core.js');
  const now = Date.now(), H = 36e5, DAY = 24 * H, by = n => { const i = cat.items.find(x => x.n === n); if (!i) throw new Error('el catálogo ya no trae ' + n); return i; };
  const mod = n => cat.mods.find(m => m.n === n).u, day = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const rhino = by('Rhino Prime'), braton = by('Braton Prime'), orthos = by('Orthos Prime'), mag = by('Mag Prime'), lex = by('Lex Prime'), plain = by('Rhino'), excal = by('Excalibur');
  const own = [excal, lex, ...cat.items.filter(i => !i.prime && i !== plain && i !== excal).slice(0, 12)];
  const slots = (kinds, ...mods) => [...kinds, ...Array(8).fill('mod')].map((kind, k) => ({ kind, pol: k === 2 ? 'madurai' : null, mod: mods[k] || null, rank: null }));
  const profile = { Results: [{ DisplayName: 'Tenno', PlayerLevel: 12, GuildName: 'Fang', GuildTier: 2, DailyFocus: 1000, Created: { $date: { $numberLong: String(now - 900 * DAY) } },
    LoadOutInventory: { XPInfo: [...own.slice(0, 6).map((i, k) => ({ ItemType: i.u, XP: 50000 + k * 2e5 })), { ItemType: braton.u, XP: 90000 }, { ItemType: '/Lotus/Powersuits/EntratiMech/NechroTech', XP: 9e5 }] },
    Affiliations: [{ Tag: 'SteelMeridianSyndicate', Standing: 12000, Title: 2 }, { Tag: 'CetusSyndicate', Standing: 500, Title: 0 }],
    PlayerSkills: { LPS_PILOTING: 4, LPS_GUNNERY: 3, LPS_DRIFT_COMBAT: 5 }, Missions: [{ Tag: 'SolNode1', Completes: 3 }, { Tag: 'SolNode1', Completes: 1, Tier: 1 }] }],
  Stats: { TimePlayedSec: 360000, MissionsCompleted: 420, MissionsFailed: 12, MissionsQuit: 3, Deaths: 30, Income: 5e6, Enemies: [{ type: '/Lotus/x', kills: 9000 }], Weapons: [{ type: excal.u, equipTime: 9000 }, { type: braton.u, kills: 4000, headshots: 200 }] } };
  const part = (i, k) => i.parts.filter(p => !p.res)[k];
  return {
    version: 1,
    items: { ...Object.fromEntries(own.map(i => [i.u, { st: 'owned', parts: {} }])),
      [rhino.u]: { st: 'want', parts: { [part(rhino, 0).u]: true } }, [orthos.u]: { st: 'want', parts: {} }, [plain.u]: { st: 'want', parts: {} },
      [mag.u]: { st: 'building', parts: Object.fromEntries(mag.parts.map(p => [p.u, true])), start: now - H, end: now + 71 * H }, [braton.u]: { st: 'building', parts: {}, start: now - 13 * H, end: now - H } },
    settings: { welcomed: true, mins: {} },
    relics: Object.fromEntries(cat.relics.filter(r => r.r.some(w => [...rhino.parts, ...orthos.parts].some(p => p.u === w.u.replace(/Blueprint$/, 'Component') || p.u === w.u))).slice(0, 5).map((r, k) => [r.n, k + 1])),
    history: [{ t: now - H, u: rhino.u, pu: part(rhino, 0).u, n: 'Rhino Prime Blueprint', marked: true }, { t: now - 2 * DAY, u: lex.u, pu: part(lex, 0).u, n: 'Lex Prime Barrel', marked: false }, { t: now - 3 * DAY, n: 'Forma Blueprint', marked: false }],
    builds: [{ id: 'b1', name: 'Rhino Prime — build 1', u: rhino.u, boost: true, slots: slots(['aura', 'exilus'], null, null, mod('Vitality'), mod('Steel Fiber')), at: now },
      { id: 'b2', name: 'Orthos Prime — build 1', u: orthos.u, boost: false, slots: slots(['stance', 'exilus'], null, null, mod('Pressure Point')), at: now - DAY }],
    spare: [{ slug: 'lex_prime_barrel', n: 'Lex Prime Barrel', img: null, q: 3 }, { slug: 'burston_prime_stock', n: 'Burston Prime Stock', img: null, q: 1 }],
    watch: [{ slug: 'rhino_prime_set', n: 'Rhino Prime', img: rhino.img }, { slug: 'serration', n: 'Serration', img: null }],
    prices: { rhino_prime_set: [[now - 5 * DAY, 40, 30], [now - 2 * DAY, null, 28], [now - DAY, 36, null]], lex_prime_barrel: [[now - DAY, 5, 2]] },
    routine: { done: { sortie: { until: now + 6 * H, n: 1 } }, hidden: [], shown: [], mine: [{ id: 'my:1', n: 'Kuva', p: 'day' }, { id: 'my:2', n: 'Endo', p: 'week' }] },
    trial: { tests: { alarm: { r: 'ok', t: now - DAY }, mini: { r: 'bad', t: now - DAY, note: 'x1' } } },
    alarms: { cycles: ['cetusCycle:night'], before: 5, fis: [{ tier: 'any', mission: 'Capture', kind: 'normal' }], prices: { rhino_prime_set: 1 }, baro: true, mine: true, log: [{ t: now - H, title: 'Orb Vallis', body: 'Fass' }] },
    gains: [[now - 20 * DAY, own[2].u], [now - 9 * DAY, excal.u], [now - 2 * DAY, lex.u], [now - H, rhino.u, part(rhino, 0).u]],
    days: [[day(now - 20 * DAY), 5, 20000], [day(now - 9 * DAY), 9, 32000], [day(now - 2 * DAY), 13, 41000]],
    sessions: [{ s: now - 26 * H, e: now - 25 * H, ok: 2, of: 4 }],
    notes: { [rhino.u]: 'Forma x2' }, favs: [rhino.u, excal.u],
    account: { id: '0123456789abcdef01234567', tried: now - 2 * H, ok: true, at: now - 2 * H, ...readProfile(profile) },
  };
}
