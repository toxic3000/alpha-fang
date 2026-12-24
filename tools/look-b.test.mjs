// Secciones B: dibujos, tonos, anillos, reglas de movimiento y probabilidades.   node tools/look-b.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { ERAS, CATS, eraIcon, catIcon, scene, sceneNames, poster, partOf, ring, timeBar } from '../app/js/art.js';
import { THEMES, onColor } from '../app/js/themes.js';

const app = new URL('../app/', import.meta.url), read = f => fs.readFileSync(new URL(f, app), 'utf8'), css = read('css/look-b.css'), html = read('index.html');
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = v => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const lab = c => { const [r, g, b] = c.map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const unlab = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => gam(Math.min(1, Math.max(0, v)))); };
const mix = (a, b, p) => { const x = lab(a), y = lab(b); return unlab(x.map((v, i) => v * p + y[i] * (1 - p))); };
const lum = c => { const [r, g, b] = c.map(lin); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const isGreen = h => { const [, a, b] = lab(rgb(h)), d = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; return Math.hypot(a, b) >= .03 && d >= 100 && d <= 175; };

/* ---------- tonos y contraste en los 8 temas ---------- */
const tones = Object.fromEntries([...css.matchAll(/\[data-(?:c|tier)=(\w+)\] \{ --tone: (#\w{6})/g)].map(m => [m[1], m[2]]));
for (const k of [...CATS.filter(c => c !== 'all'), ...ERAS]) assert.ok(tones[k], 'sin tono: ' + k);
const look = read('css/look.css'), rar = (from, to) => /--rar-prime: (#\w{6})/.exec(look.slice(look.indexOf(from), look.indexOf(to)))[1];
const primeDark = rar(':root {', ':root.light {'), primeLight = rar(':root.light {', '/* ---------- iconos');
let low = [99, ''];
const need = (a, b, min, what) => { const r = ratio(a, b); if (r / min < low[0]) low = [r / min, `${what} ${r.toFixed(2)}`]; assert.ok(r >= min, `${what}: ${r.toFixed(2)} < ${min}`); };
for (const t of THEMES) {
  const c = k => rgb(t[k]), strong = mix(c('muted'), c('text'), .55), prime = rgb(t.light ? primeLight : primeDark);
  need(rgb(onColor(t.accent2)), c('accent2'), 4.5, `${t.id} «Haciendo»`); need(c('text'), c('surface'), 4.5, `${t.id} «Me falta»`);
  need(prime, mix(prime, c('surface'), .1), 4.5, `${t.id} insignia Prime`);
  // «meta» y «Se consigue»: el texto del tema sobre el tinte de su color, en la parte clara de la tarjeta.
  const over = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p)), panel = over(c('surface2'), c('bg'), .9);
  need(c('text'), over(c('accent'), panel, .16), 4.5, `${t.id} «meta»`); for (const e of ERAS) need(c('text'), over(c('accent2'), over(rgb(tones[e]), panel, .09), .16), 4.5, `${t.id} «Se consigue» ${e}`);
  need(strong, over(rgb(new RegExp('--rar-rare: (#\\w{6})').exec(look.slice(look.indexOf(t.light ? ':root.light {' : ':root {')))[1]), panel, .23), 4.5, `${t.id} premio raro con su luz`);
  for (const [k, h] of Object.entries(tones)) for (const s of ['surface', 'surface2', 'bg2']) need(t.light ? mix(rgb(h), rgb('#1a1206'), .45) : rgb(h), c(s), 3, `${t.id} icono ${k}/${s}`);
  // Texto sobre los paneles que se tiñen con el tono (hasta 14 % arriba de la ficha y 12 % en las fisuras).
  for (const h of Object.values(tones)) { const bg = mix(rgb(h), c('surface2'), .14); need(c('text'), bg, 4.5, `${t.id} texto sobre tono`); need(strong, bg, 4.5, `${t.id} gris sobre tono`); }
}
for (const [k, h] of Object.entries(tones)) assert.ok(!isGreen(h), k + ' es verde');

assert.ok(!/:root\.light [^{]*\.tag\.prime/.test(read('css/app.css')), 'la insignia Prime de siempre le gana a la nueva en el tema claro');
assert.match(css, /\.tag\.meta, \.tag\.avail, \.rw b \{ color: var\(--text\); \}/);
assert.match(css, /\.relic-sub \{ grid-column: 2 \/ -1/);   // las etiquetas usan también el ancho del contador: «En la bóveda» cabe en un renglón

/* ---------- dibujos ---------- */
for (const n of sceneNames()) { const s = read(`img/world/${n}.svg`); assert.ok(s.length < 7000 && !/NaN|undefined|<script|href=/.test(s), n); for (const [h] of s.matchAll(/#\w{6}/g)) assert.ok(!isGreen(h), `${n}: ${h} es verde`); }
for (const e of ERAS) assert.ok(fs.existsSync(new URL(`img/era/${e.toLowerCase()}.svg`, app)), e);
for (const c of [...CATS, 'prime']) assert.ok(fs.existsSync(new URL(`img/cat/${c}.svg`, app)), c);
const cat = JSON.parse(read('data/catalog.json'));
for (const c of Object.keys(cat.categories)) assert.ok(CATS.includes(c), 'categoría sin dibujo: ' + c);
for (const e of new Set(cat.relics.map(r => r.e))) assert.ok(ERAS.includes(e), 'era sin dibujo: ' + e);
const world = read('js/world.js');   // cada estado de los ciclos tiene su escena
for (const [, k, body] of world.matchAll(/^ {2}(\w+Cycle): \{(.+)\},$/gm)) for (const [, s] of body.matchAll(/(\w+): \[/g)) assert.match(scene(k, s), /img\/world\/[\w-]+\.svg/, `${k} ${s}`);
assert.equal(scene('cetusCycle', '"><img>'), ''); assert.equal(scene('constructor', 'day'), ''); assert.equal(scene('cetusCycle', 'cetus'), ''); assert.equal(poster('x'), '');
assert.equal(eraIcon('"x'), ''); assert.equal(catIcon('nada'), ''); assert.match(eraIcon('Axi'), /data-tier="Axi"/);

/* ---------- avance ---------- */
assert.deepEqual([partOf(0, 100, 25), partOf(0, 100, -5), partOf(0, 100, 900), partOf(100, 100, 50), partOf(100, 100, 100), partOf(NaN, 5, 9)], [.25, 0, 1, 0, 1, 1]);
assert.match(ring(.5, { html: 'x' }), /--v:0\.5".*aria-valuenow="50"/); assert.match(ring(NaN), /--v:0"/); assert.match(ring(7), /class="ring full"/); assert.ok(!ring(0, { label: '"><img>' }).includes('<img'));
assert.match(timeBar(0, 1), /--v:1".*data-from="0" data-to="1"/);

/* ---------- hoja ---------- */
for (const [, u] of css.matchAll(/url\(([^)]+)\)/g)) assert.ok(fs.existsSync(new URL(u.replace('../', ''), app)), 'falta ' + u);
for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{((?:[^{}]|\{[^{}]*\})*)\}/g)) for (const [, p] of body.matchAll(/([\w-]+):/g)) assert.ok(['opacity', 'transform'].includes(p), 'keyframe con ' + p);
for (const [, v] of css.matchAll(/[ {]transition: ([^;}]+)/g)) assert.match(v, /^(transform|opacity|none)\b/, v);
assert.ok(!/infinite/.test(css)); assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
assert.ok(!/:(?:is|has|not)\([^()]*(?:\([^()]*\)[^()]*)*::/.test(css), ':is() no admite pseudo-elementos');
assert.ok(html.indexOf('css/look.css') < html.indexOf('css/look-b.css'));

/* ---------- probabilidades: salen de los datos ---------- */
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window ??= { addEventListener() {} }; globalThis.document ??= { addEventListener() {}, documentElement: {} };
const { rarityOdds } = await import('../app/js/relics.js');
const six = cat.relics.filter(r => r.r.length === 6);
for (const r of six) for (const k of [0, 1, 2, 3]) { const o = rarityOdds(r, k), sum = o.C + o.U + o.R; assert.ok(Math.abs(sum - 100) < .1, `${r.n}: ${sum}`); }
assert.deepEqual(Object.values(rarityOdds(six[0], 0)).map(Math.round), [76, 22, 2]); assert.deepEqual(rarityOdds(null, 0), { C: 0, U: 0, R: 0 });
assert.ok(cat.relics.every(r => r.r.every(w => w.c.every(c => c <= 26))), 'una recompensa se sale de la escala de las barras');
console.log(`look-b: todo bien (${sceneNames().length} escenas, ${six.length} reliquias; el par más justo: ${low[1]})`);
