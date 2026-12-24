// Lenguaje visual: contraste de los 8 temas, iconos, ilustraciones, niveles de efectos y movimiento.   node tools/look.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { icon, iconNames, polIcon, dmgIcon, rarity, rarityKey, SYMBOLS, hasIcon, RAR_NAMES, DMG_NAMES, POL_NAMES } from '../app/js/icons.js';
import { THEMES, DEFAULT_LOOK, FX, fxLevel, fxChange, onColor, textColor } from '../app/js/themes.js';
import { stat, bar, badge, emptyState, skeleton, card } from '../app/js/look.js';
import look from '../app/i18n/en/look.js';

const app = new URL('../app/', import.meta.url), css = fs.readFileSync(new URL('css/look.css', app), 'utf8'), html = fs.readFileSync(new URL('index.html', app), 'utf8');
/* ---------- color: WCAG y mezclas en oklab, como las hace CSS ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = v => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const lab = c => { const [r, g, b] = c.map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const unlab = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => gam(Math.min(1, Math.max(0, v)))); };
const mix = (a, b, p) => { const x = lab(a), y = lab(b); return unlab(x.map((v, i) => v * p + y[i] * (1 - p))); };
const lum = c => { const [r, g, b] = c.map(lin); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
assert.equal(ratio(rgb('#ffffff'), rgb('#000000')).toFixed(2), '21.00');

const vars = block => Object.fromEntries([...block.matchAll(/--(rar-\w+): (#\w{6})/g)].map(m => [m[1], m[2]]));
const dark = vars(css.slice(css.indexOf(':root {'), css.indexOf(':root.light {'))), light = vars(css.slice(css.indexOf(':root.light {'), css.indexOf('/* ---------- iconos')));
const dmg = Object.fromEntries([...css.matchAll(/\[data-dmg=(\w+)\] \{ --dmg: (#\w{6})/g)].map(m => [m[1], m[2]]));
assert.deepEqual(Object.keys(dark).sort(), Object.keys(RAR_NAMES).map(k => 'rar-' + k).sort());
assert.deepEqual(Object.keys(light).sort(), Object.keys(dark).sort());
assert.deepEqual(Object.keys(dmg).sort(), Object.keys(DMG_NAMES).sort());
const pol = Object.fromEntries([...css.matchAll(/\[data-pol=(\w+)\] \{ --pol: (#\w{6})/g)].map(m => [m[1], m[2]]));
assert.deepEqual(Object.keys(pol).sort(), Object.keys(POL_NAMES).filter(k => k !== 'universal').sort(), 'cada polaridad con su tono; la universal usa el del tema');
let low = [99, ''];
const need = (a, b, min, what) => { const r = ratio(a, b); if (r / min < low[0]) low = [r / min, `${what} ${r.toFixed(2)}`]; assert.ok(r >= min, `${what}: ${r.toFixed(2)} < ${min}`); };
for (const t of THEMES) {
  const strong = mix(rgb(t.muted), rgb(t.text), .55), on = rgb(onColor(t.accent));
  need(on, rgb(t.accent), 4.5, `${t.id} texto del botón`);
  for (const s of ['bg', 'bg2', 'surface', 'surface2']) {
    const S = rgb(t[s]);
    need(rgb(t.text), S, 4.5, `${t.id} text/${s}`); need(strong, S, 4.5, `${t.id} muted-strong/${s}`); need(rgb(t.muted), S, 4.5, `${t.id} muted/${s}`);
    need(rgb(t.accent), S, 4.5, `${t.id} accent/${s}`); need(rgb(t.accent2), S, 4.5, `${t.id} accent2/${s}`);
    for (const [k, v] of Object.entries(t.light ? light : dark)) need(rgb(v), S, 4.5, `${t.id} ${k}/${s}`);
    for (const [k, v] of Object.entries({ ...dmg, ...pol })) need(t.light ? mix(rgb(v), rgb('#1a1206'), .45) : rgb(v), S, 3, `${t.id} daño o polaridad ${k}/${s}`);
  }
  // Menú: el texto de la sección abierta, sobre su fondo con 22 % del color principal.
  const S = rgb(t.surface2), top = rgb(t.accent).map((v, i) => v * .22 + S[i] * .78);
  need(rgb(t.text), top, 4.5, `${t.id} menú activo`);
}
// Con cualquier color que elijas: lo que va encima se lee, y el texto pintado con él se acerca al del tema hasta leerse.
const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''), steps = [0, 51, 102, 128, 153, 204, 255];
for (const r of steps) for (const g of steps) for (const b of steps) { const c = hex(r, g, b); assert.ok(ratio(rgb(onColor(c)), rgb(c)) >= 4.5, 'sobre ' + c);
  for (const t of THEMES) { const x = rgb(textColor(c, t)); for (const s of ['bg', 'bg2', 'surface', 'surface2']) assert.ok(ratio(x, rgb(t[s])) >= 4.5, `${t.id}: ${c} sobre ${s}`); } }
for (const t of THEMES) for (const k of ['accent', 'accent2']) assert.equal(textColor(t[k], t), t[k], `${t.id}: el color de fábrica no cambia`);
const sheets = ['app', 'market', 'look', 'look-a', 'look-b'].map(f => [f, fs.readFileSync(new URL(`css/${f}.css`, app), 'utf8')]);
for (const [f, s] of sheets) { assert.ok(!/(?:^|[\s{;])color: var\(--accent2?\)/.test(s), f + '.css: texto con --accent; usa --accent-text'); assert.ok(!/background: var\(--accent2\)[^}]*[^-]color: var\(--bg\)/.test(s), f + '.css: sobre --accent2 va --on-accent2'); }
// Sin verdes: ningún color propio cae entre 100° y 175° de OKLCH con croma visible.
for (const [k, v] of Object.entries({ ...dark, ...dmg, ...pol, ...Object.fromEntries(Object.entries(light).map(([a, b]) => [a + ' claro', b])) })) { const [, a, b] = lab(rgb(v)), h = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; assert.ok(Math.hypot(a, b) < .03 || h < 100 || h > 175, `${k} es verde (${h.toFixed(0)}°)`); }

/* ---------- iconos ---------- */
const views = [...html.matchAll(/data-view="(\w+)"/g)].map(m => m[1]);
assert.ok(views.length >= 13);
for (const v of views) { assert.ok(hasIcon(v), 'sin icono: ' + v); assert.ok(fs.existsSync(new URL(`img/sec/${v}.svg`, app)), 'sin ilustración: ' + v); assert.ok(css.includes(`#view-${v} > .view-head`), 'sin regla: ' + v); }
for (const [, n] of html.matchAll(/data-ico="([\w-]+)"/g)) assert.ok(hasIcon(n), 'icono desconocido: ' + n);
for (const n of Object.values(SYMBOLS)) assert.ok(hasIcon(n), n);
const seen = new Map();
for (const n of iconNames()) { const s = icon(n); assert.match(s, /^<svg class="ic"[^>]*aria-hidden="true"[^>]*>.+<\/svg>$/, n); assert.ok(!/undefined|NaN|#[0-9a-f]{3}/i.test(s), n); assert.ok(!seen.has(s), `${n} es igual a ${seen.get(s)}`); seen.set(s, n); }
assert.equal(icon('nada'), ''); assert.equal(icon('constructor'), ''); assert.equal(icon(), '');
assert.match(icon('close', { label: 'Cerrar "x"' }), /role="img" aria-label="Cerrar &quot;x&quot;"/);
assert.deepEqual(['RARE', 'r', 'Raro', 'COMMON', 'Poco común', 'Legendary', 'prime', 'riven', 'x', null, 'constructor'].map(rarityKey), ['rare', 'rare', 'rare', 'common', 'uncommon', 'legendary', 'prime', 'riven', null, null, null]);
assert.match(rarity('UNCOMMON'), /data-rar="uncommon"><svg.*<span>Poco común<\/span>/); assert.equal(rarity('?'), '');
for (const p of Object.keys(POL_NAMES)) assert.match(polIcon(p), /<svg/);
assert.match(polIcon(null), /data-pol="none".*Sin polaridad/); assert.equal(dmgIcon('nada'), ''); assert.match(dmgIcon('heat', { text: true }), /<span>Calor<\/span>/);

/* ---------- archivos que pide la hoja ---------- */
for (const [, u] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(new URL(u.replace('../', ''), app)), 'falta ' + u);
for (const f of fs.readdirSync(new URL('img/sec/', app))) { const s = fs.readFileSync(new URL('img/sec/' + f, app), 'utf8'); assert.ok(!/NaN|undefined|<script|href=/.test(s), f); assert.ok(s.length < 6000, f + ' pesa de más'); }

/* ---------- movimiento: solo transform y opacity; nada eterno ---------- */
for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{((?:[^{}]|\{[^{}]*\})*)\}/g)) for (const [, p] of body.matchAll(/([\w-]+):/g)) assert.ok(['opacity', 'transform'].includes(p), 'keyframe con ' + p);
for (const [, v] of css.matchAll(/[ {]transition(?:-property)?: ([^;}]+)/g)) for (const part of v.replace(/\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '').split(',')) assert.match(part.trim(), /^(transform|opacity|none)\b|^visibility 0s\b/, 'transición: ' + v);
for (const [f, s] of sheets) assert.ok(!/infinite/.test(s), f + '.css: algo se mueve para siempre');
assert.match(css, /:root\.fx-full\.away \.stars::after \{ animation-play-state: paused; \}/);
assert.ok(!/:(?:is|has|not)\([^()]*(?:\([^()]*\)[^()]*)*::/.test(css), ':is() no admite pseudo-elementos: esa parte se ignora');
assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);

/* ---------- rareza: luz solo en Completo, y el reflejo de su color ---------- */
assert.match(css, /:root\.fx-full :is\(\[data-rar\], \[data-prime\]\) \{ --rar-glow: /); assert.equal((css.match(/--rar-glow: /g) || []).length, 1, 'en Suave y Apagado no hay luz');
assert.match(css, /::before \{ content: "";[^}]*var\(--rar, var\(--accent\)\) 26%/);
/* ---------- buscador con teclado, menú y letra grande ---------- */
assert.match(css, /\.search input:focus-visible \{ outline: 2px solid var\(--accent-text\); outline-offset: 2px; \}/);
assert.ok(!/<kbd/.test(html.slice(html.indexOf('class="quick"'), html.indexOf('</nav>'))), 'con «Ctrl K» dentro del botón, «Versión mini» se corta');
assert.match(css.slice(css.lastIndexOf('@media (max-width: 760px)')), /\.view-head::before, \.view-head:has\(> \.sec-t ~ \*\)::before \{ opacity: \.15; \}/);

/* ---------- nada deja la página más ancha que la ventana ---------- */
assert.match(css, /^\.shell \{ overflow: clip; \}/m, 'el dibujo del fondo (right: -14vh) ensancha la página');
{ const a = sheets.find(([f]) => f === 'app')[1]; assert.match(a, /\.drawer \{[^}]*visibility: hidden/); assert.match(a, /\.drawer\.open \{[^}]*visibility: visible/); }
assert.notEqual(icon('fit'), icon('forma')); assert.match(fs.readFileSync(new URL('js/builds.js', app), 'utf8'), /id="build-fix"[^>]*>\$\{icon\('fit'\)\}/);
/* ---------- niveles ---------- */
assert.equal(fxLevel(DEFAULT_LOOK, false), 'full'); assert.equal(fxLevel(DEFAULT_LOOK, true), 'off');
assert.equal(fxLevel({ ...DEFAULT_LOOK, motion: false }, false), 'off');              // guardado por una versión anterior
assert.equal(fxLevel({ theme: 'kuva', motion: true }, false), 'full');                // sin el campo nuevo
assert.equal(fxLevel({ ...DEFAULT_LOOK, fx: 'soft' }, true), 'soft'); assert.equal(fxLevel({ ...DEFAULT_LOOK, fx: 'raro' }, false), 'full');
for (const k in FX) assert.equal(fxLevel({ ...DEFAULT_LOOK, motion: false, ...fxChange(k) }, true), k);   // elegir siempre se respeta
assert.deepEqual(Object.keys(DEFAULT_LOOK), ['theme', 'accent', 'accent2', 'glow', 'radius', 'card', 'stars', 'motion', 'fx', 'zoom', 'contrast']);

/* ---------- piezas: escapan lo que reciben ---------- */
const X = '<img src=x onerror=1>';
for (const s of [stat({ ico: 'plat', value: X, label: X, sub: X }), badge(X, { tone: X }), emptyState({ title: X, text: X, action: { id: X, text: X } }), card({ name: X, sub: X, src: '"' + X, rib: X, attrs: { u: X } }), bar(2, X)]) assert.ok(!s.includes('<img src=x'), s);
assert.match(bar(.625), /--v:0.625".*aria-valuenow="63"/); assert.match(bar(NaN), /--v:0"/); assert.match(bar(9), /--v:1"/);
assert.equal((skeleton(4).match(/af-skel/g) || []).length, 4); assert.match(badge('Ojo', { tone: 'warn' }), /<svg/);
for (const n of [...Object.values(RAR_NAMES), ...Object.values(DMG_NAMES)]) assert.ok(look[n] || ['Prime', 'Riven', 'Gas', 'Viral', 'Tau'].includes(n), 'sin inglés: ' + n);
console.log(`look: todo bien (${iconNames().length} iconos, ${THEMES.length} temas; el par más justo: ${low[1]})`);

/* la pestaña «Buscar y avisar» no comparte clase con los renglones de recompensas de Reliquias (.rw) */
assert.doesNotMatch(fs.readFileSync(new URL('css/riven-watch.css', app), 'utf8'), /\.rw(?![-a-z0-9])/); assert.doesNotMatch(fs.readFileSync(new URL('js/riven-watch-view.js', app), 'utf8'), /class="rw[" ]/);
