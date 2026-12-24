// Inicio, Tu sesión, Tu avance, Rutina, Qué sigue, Mi cuenta, Prueba y mini: piezas, contraste y movimiento de css/look-a.css.   node tools/look-a.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { ring, headRing, crest, pic, tileIco, partsOf, skyIcon, skyTone } from '../app/js/look-a.js';
import { THEMES, onColor } from '../app/js/themes.js';
import { CYCLE_NAMES } from '../app/js/alarms-core.js';

const app = new URL('../app/', import.meta.url), css = fs.readFileSync(new URL('css/look-a.css', app), 'utf8'), html = fs.readFileSync(new URL('index.html', app), 'utf8');
/* ---------- piezas ---------- */
assert.match(ring(.625, '5<small>/8</small>', '5 de 8'), /aria-label="5 de 8".*stroke-dasharray="63 100"/);
assert.ok(!ring(0, '0', 'x').includes('class="v"')); assert.ok(!ring(NaN, '0', 'x').includes('class="v"'));
assert.match(ring(1, '8', 'x'), /a-ring all/); assert.ok(!ring(1, '8', 'x').includes('dasharray')); assert.match(ring(9, '8', 'x'), /a-ring all/);
assert.match(headRing({ n: 0, of: 0, title: 'Hoy' }), /0 de 0/);   // sin tareas no se divide entre cero
assert.match(crest(null), />\?</); assert.match(crest(12), /Rango 12/); assert.match(crest(33), />L3</);
const X = '"><img src=x onerror=1>';
for (const s of [ring(.5, '', X), pic(X, X, X), tileIco(X, X), crest(3, X)]) assert.ok(!s.includes('<img src=x'), s);
assert.ok(!pic('').includes('<img')); assert.match(pic('Rhino Prime.png'), /img\/Rhino%20Prime\.png/);
assert.deepEqual(partsOf({ parts: [{ u: 'a' }, { u: 'b' }, { u: 'r', res: true }] }, { parts: { a: true, r: true } }), { got: 1, total: 2, v: .5 });
assert.deepEqual(partsOf({ parts: [] }, {}), { got: 0, total: 0, v: 0 });
for (const [, st] of Object.values(CYCLE_NAMES)) for (const k in st) { assert.match(skyIcon(k), /^<svg/, k); assert.ok(['warm', 'cool'].includes(skyTone(k))); }
assert.notEqual(skyIcon('day'), skyIcon('night')); assert.match(skyIcon('constructor'), /^<svg/);

/* ---------- la hoja ---------- */
assert.ok(html.indexOf('css/look-a.css') > html.indexOf('css/look.css'), 'look-a.css va después de look.css');
for (const [, u] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(new URL(u.replace('../', ''), app)), 'falta ' + u);
assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
assert.ok(!/@keyframes|transition|infinite/.test(css), 'el movimiento se define en look.css');
for (const l of css.split('\n')) if (/animation/.test(l)) assert.match(l, /:root\.fx-full \.view\.af-enter/, l);
assert.deepEqual([...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(m => m[0]).filter(c => !['#000', '#e0607e'].includes(c)), [], 'color fijo');   // #000 es de máscara; #e0607e, el borde de aviso de look.css

/* ---------- contraste sobre los fondos teñidos ---------- */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const over = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p)), lum = c => { const [r, g, b] = c.map(lin); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
let low = [99, ''];
const need = (a, b, min, what) => { const r = ratio(a, b); if (r / min < low[0]) low = [r / min, `${what} ${r.toFixed(2)}`]; assert.ok(r >= min, `${what}: ${r.toFixed(2)} < ${min}`); };
for (const t of THEMES) {
  const [text, muted, a, a2, s, s2] = ['text', 'muted', 'accent', 'accent2', 'surface', 'surface2'].map(k => rgb(t[k])), strong = over(muted, text, .55), on = rgb(onColor(t.accent));
  for (const [n, bg] of [['principal 16 %', over(a, s2, .16)], ['secundario 22 %', over(a2, s2, .22)]]) { need(text, bg, 4.5, `${t.id} texto, ${n}`); need(strong, bg, 4.5, `${t.id} gris, ${n}`); }
  need(a, over(s2, s, .7), 4.5, `${t.id} puntos de cada paso`);
  need(a, over(a, s2, .16), 3, `${t.id} icono en su casilla`); need(on, a, 4.5, `${t.id} hecho`);
  need(text, over(a2, s, .2), 4.5, `${t.id} tramo del plan`);
  need(a2, over(muted, s2, .2), 3, `${t.id} hexágono`); need(a, over(muted, s2, .2), 3, `${t.id} hexágono completo`);
  need(muted, s2, 3, `${t.id} barra de la semana anterior`);
}
/* ---------- nombres y contadores que no se aplastan ---------- */
{ const a = fs.readFileSync(new URL('../app/css/look-a.css', import.meta.url), 'utf8'), m = fs.readFileSync(new URL('../app/css/market.css', import.meta.url), 'utf8');
  assert.match(a, /\.h-close \.ac-tile \{ grid-template-columns: minmax\(0, 1fr\)/, '«Casi dominadas»: la columna no crece con la imagen'); assert.match(a, /\.h-close \.ac-tile \.a-pic \{ width: 56px/, 'le gana a los 84 px de .ac-tile .a-pic');
  assert.match(a, /#routine \.rt-row:has\(> \.rt-step\) \{[^}]*flex-wrap: wrap/); assert.match(m, /\.mk-card \.mk-hp \{ display: grid;/); }
console.log(`look-a: todo bien (${THEMES.length} temas; el par más justo: ${low[1]})`);
