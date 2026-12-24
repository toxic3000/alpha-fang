// Cartas de mod: efecto por rango, señales que no dependen del color, escape y contraste en los 8 temas.   node --test tools/build-card.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { effectAt, modCard, costHtml, pips, slotFace, bigCard, miniBoard, placePeek } from '../app/js/build-card.js';
import { THEMES } from '../app/js/themes.js';

const app = new URL('../app/', import.meta.url), read = f => fs.readFileSync(new URL(f, app), 'utf8'), json = f => JSON.parse(read(f));
const catalog = json('data/catalog.json'), stats = json('data/modstats.json').mods, es = json('data/names-es.json').st;
const mod = n => catalog.mods.find(m => m.n === n) || assert.fail('sin mod ' + n);
const inEs = m => ({ ...m, en: m.n, st: es[m.u] || m.st });
const at = (n, r, lang) => { const m = lang === 'es' ? inEs(mod(n)) : mod(n); return effectAt(m, stats[m.u], r, lang); };

test('efecto del rango elegido, en inglés tal cual y en español con los números de ese rango', () => {
  assert.deepEqual(at('Serration', 0, 'en'), { text: '+15% Damage', top: false });
  assert.deepEqual(at('Serration', 10, 'en'), { text: '+165% Damage', top: false });
  assert.deepEqual(at('Serration', 0, 'es'), { text: '+15% de daño', top: false });
  assert.deepEqual(at('Serration', 10, 'es'), { text: '+165% de daño', top: false });
  assert.deepEqual(at('Umbral Vitality', 2, 'es'), { text: '+27% de salud · +3 % de resistencia Tau', top: false });
  assert.match(at('Transient Fortitude', 1, 'es').text, /^\+10% .* · -5% /);
});
test('si no se puede saber el número de ese rango, se da el del máximo y se dice', () => {
  const m = { u: 'x', r: 1, st: 'a 10 y 10' };
  assert.deepEqual(effectAt(m, { r: ['5 and 6', '10 and 10'] }, 0, 'es'), { text: 'a 10 y 10', top: true });      // el 10 podría ser 5 o 6
  assert.deepEqual(effectAt({ ...m, st: 'a 99' }, { r: ['5', '10'] }, 0, 'es'), { text: 'a 99', top: true });
  assert.deepEqual(effectAt({ ...m, st: 'sin números' }, { r: ['5', '10'] }, 0, 'es'), { text: 'sin números', top: true });
  assert.deepEqual(effectAt(m, null, 0, 'es'), { text: 'a 10 y 10', top: true });
  assert.deepEqual(effectAt(m, null, 1, 'es'), { text: 'a 10 y 10', top: false });
});
test('todos los mods, en todos sus rangos: nunca un número que no esté en los datos', () => {
  const num = s => (s.match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/,(?=\d{3}\b)/g, ''));
  let all = 0, exact = 0;
  for (const raw of catalog.mods) for (const m of [raw, inEs(raw)]) for (let r = 0; r <= m.r; r++) {
    const lang = m === raw ? 'en' : 'es', e = effectAt(m, stats[m.u], r, lang);
    assert.ok(!/undefined|NaN|\\n|\n/.test(e.text), m.n + ' ' + e.text);
    if (lang !== 'es' || !stats[m.u]?.r || r === m.r) continue;
    all++; if (!e.top) { exact++; const ok = new Set(num(stats[m.u].r[Math.min(r, stats[m.u].r.length - 1)])); if (stats[m.u].r.length > 1) assert.ok(num(e.text).every(n => ok.has(n)), `${m.n} rango ${r}: ${e.text}`); }
  }
  assert.ok(exact / all > 0.9, `solo ${exact} de ${all} con el número del rango`);
});

test('ningún efecto sale cortado, en ningún idioma', () => {
  for (const raw of catalog.mods) for (const m of [raw, inEs(raw)]) assert.ok(!/…$/.test(effectAt(m, stats[m.u], m.r, m === raw ? 'en' : 'es').text), m.n);
  assert.match(at('Galvanized Acceleration', 10, 'es').text, /Se acumula hasta 2 veces\.$/);
  const long = 'x'.repeat(200); assert.equal(effectAt({ st: long, r: 0 }, null, 0, 'es').text, long);
  // los números del texto en español son los mismos que los del texto en inglés
  const num = s => (s.match(/\d+(?:[.,]\d+)*/g) || []).map(n => n.replace(/,(?=\d{3}\b)/g, '')).sort().join();
  const odd = catalog.mods.filter(m => es[m.u]?.length >= 160 && num(es[m.u]) !== num(m.st)).map(m => m.n);
  assert.deepEqual(odd, []);
});

test('coincide y choca se distinguen por icono y texto, no solo por color', () => {
  const a = costHtml(7, 'match', 'madurai'), b = costHtml(18, 'clash', 'madurai'), c = costHtml(14, 'flat', 'madurai'), svg = h => /<svg.*?<\/svg>/.exec(h)[0];
  assert.match(a, /coincide/); assert.match(b, /choca/); assert.ok(!/coincide|choca/.test(c));
  assert.notEqual(svg(a), svg(b));
  assert.match(costHtml(-18, 'match', 'madurai'), />Da<.*\+18/);
});
test('la carta lleva imagen perezosa, rareza con forma y nombre, polaridad y rango', () => {
  const m = mod('Serration'), h = modCard(m, { cost: 14, fit: 'flat', state: '', note: '' }, { text: 'x', top: false });
  assert.match(h, /data-rar="uncommon"/); assert.match(h, /loading="lazy"/); assert.match(h, /class="af-rar".*<svg.*Poco común/s); assert.match(h, /aria-label="Madurai"/); assert.match(h, /Rango 10 de 10/);
  assert.equal(pips(3, 5).match(/<i/g).length, 5); assert.equal(pips(3, 5).match(/class="on"/g).length, 3); assert.equal(pips(0, 0), '');
});
test('nada de lo que viene de los datos se cuela como HTML', () => {
  const bad = '"><img src=x onerror=1>', m = { u: bad, n: bad, en: bad + 1, st: bad, img: bad, pol: bad, ra: bad, d: 4, r: 1 };
  for (const h of [modCard(m, { cost: 1, fit: 'flat', state: 'no', note: bad }, { text: bad }), slotFace(m, { cost: 1, fit: 'match', rank: 0, pol: '', effect: { text: bad } }), bigCard(m, { cost: 1, fit: 'clash', rank: 0, effect: { text: bad }, why: bad, set: { n: bad, size: 2 } }), miniBoard([{ kind: bad, m }])]) assert.ok(!h.includes('<img src=x'), h);
});

test('la carta grande no tapa las ranuras vecinas si hay sitio, y nunca se sale de la ventana', () => {
  const box = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h }), hit = (r, p, w, h) => Math.max(0, Math.min(r.right, p.x + w) - Math.max(r.left, p.x)) * Math.max(0, Math.min(r.bottom, p.y + h) - Math.max(r.top, p.y));
  const board = (x, y, w, h, rows) => Array.from({ length: rows * 4 }, (_, i) => box(x + (i % 4) * (w + 8), y + Math.floor(i / 4) * (h + 8), w, h));
  for (const [W, H, all, clear] of [[1280, 820, board(573, 125, 166, 106, 3), true], [1920, 1040, board(686, 82, 298, 150, 3), true], [1181, 660, board(536, 125, 155, 68, 3), true], [900, 600, board(252, 235, 151, 68, 2), false]]) for (const a of all) {
    const near = all.filter(r => r !== a), p = placePeek(a, 270, 345, W, H, near);
    assert.ok(p.x >= 8 && p.y >= 8 && p.x + 270 <= W - 8 && p.y + 345 <= H - 8, `${W}: fuera de la ventana`); assert.equal(hit(a, p, 270, 345), 0, `${W}: tapa su propia ranura`);
    if (clear) assert.equal(near.reduce((n, r) => n + hit(r, p, 270, 345), 0), 0, `${W}: tapa una vecina`);
  }
  assert.deepEqual([placePeek(box(100, 100, 50, 50), 200, 200, 1000, 800)].map(p => [p.x, p.y]), [[158, 100]], 'con sitio, a la derecha');
});
test('la ranura: rango en bloques con ancho propio, efecto por renglones enteros y palomita fuera del nombre', () => {
  const m = mod('Serration'), h = slotFace(m, { cost: 14, fit: 'flat', rank: 4, pol: '', effect: { text: 'x' } });
  assert.match(h, /class="bm-foot">.*aria-label="Rango 4 de 10"/); assert.equal(h.match(/<i class="on"/g).length, 4); assert.match(h, /<span class="bm-fxs"><span class="bm-fx">/);
  const css = read('css/builds.css');
  assert.match(css, /\.bm-pips i \{ flex: 0 1 auto; width: 8px;/, 'solo con flex-basis, los bloques de la ranura miden 0');
  assert.match(css, /\.bm-fxs \{[^}]*container: efecto \/ size/); assert.match(css, /@container efecto \(min-height: 15\.5px\)[^\n]*text-overflow: ellipsis/);
  assert.match(css, /\.bd-drop \{[^}]*place-items: end/); assert.match(css, /max-width: 130px\) and \(max-height: 95\.9px\) \{[^@]*\.af-rar \{ position: static/);
});

/* contraste: rojo de aviso, grises y bordes sobre los fondos del tablero */
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const lum = h => { const [r, g, b] = rgb(h).map(lin); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
test('contraste en los 8 temas', () => {
  const css = read('css/builds.css'), dark = /:root \{ --bd-bad: (#\w{6})/.exec(css)[1], light = /:root\.light \{ --bd-bad: (#\w{6})/.exec(css)[1];
  let low = [99, ''];
  const need = (a, b, min, what) => { const r = ratio(a, b); if (r / min < low[0]) low = [r / min, `${what} ${r.toFixed(2)}:1`]; assert.ok(r >= min, `${what}: ${r.toFixed(2)} < ${min}`); };
  for (const t of THEMES) for (const s of ['surface', 'surface2', 'bg', 'bg2']) {
    need(t.light ? light : dark, t[s], 4.5, `${t.id} aviso/${s}`);
    need(t.muted, t[s], 3, `${t.id} borde/${s}`);
  }
  console.log('el par más justo:', low[1]);
});
test('la hoja: llaves completas, sin literales sueltos y solo transform y opacity en las animaciones', () => {
  const css = read('css/builds.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(css.split('{').length, css.split('}').length);
  // los únicos colores propios (faltas, fragmentos y el fondo de las habilidades) son variables de :root; lo demás sale de los temas
  assert.ok(!/#[0-9a-f]{6}\b/i.test(css.replace(/^:root(?:\.light)? \{[^}]*\}/gm, '')), 'hay un color suelto fuera de :root');
  for (const [, body] of css.matchAll(/@keyframes [\w-]+ \{((?:[^{}]|\{[^{}]*\})*)\}/g)) for (const [, p] of body.matchAll(/([\w-]+):/g)) assert.ok(['opacity', 'transform'].includes(p), p);
  assert.ok(!/infinite/.test(css));
});
test('la hoja: los estados se ven con cualquier acento y en la ventana mínima caben cartas y nombres', () => {
  const css = read('css/builds.css').replace(/\/\*[\s\S]*?\*\//g, ''), rule = s => css.split('\n').find(l => l.includes(s)) || assert.fail('sin regla ' + s);
  // elegida, especial, que coincide, llevada, rango y polaridad elegidos y medidor: nunca el acento tal cual, que puede parecerse al fondo
  for (const s of ['.bd-slot.active .bd-face {', '.bd-slot:not([data-kind=mod]) .bd-face {', '.bd-slot.carry .bd-face {']) { assert.match(rule(s), /--accent2?-text/, s); assert.ok(!/--accent2?\)/.test(rule(s)), s); }
  assert.match(css, /\.bm-cost\[data-fit=match\] \{ border-color: var\(--accent2-text\)/); assert.match(css, /button\[aria-pressed=true\] \{ border-color: var\(--accent-text\)/); assert.match(css, /\.bd-meter i \{[^}]*var\(--accent2-text\), var\(--accent-text\)/);
  for (const f of ['app', 'look', 'market', 'builds']) assert.ok(!/focus-visible[^{}]*\{[^}]*outline:[^;}]*var\(--accent2?\)/.test(read(`css/${f}.css`)), 'foco en ' + f);
  assert.match(css, /:root\.fx-soft \.bd-meter i \{ transition: none; \}/);
  const small = css.slice(css.indexOf('@media (max-width: 760px)')); assert.match(small, /\.bd-col \{ flex: none; min-height: 0; \} \.bd-scroll \{ flex: none; max-height: 60dvh; \}/); assert.match(small, /scroll-padding-top/);
  assert.match(css, /@container ranura \(max-width: 130px\) \{[^\n]*\.bd-face > \.bm-art \{ display: none; \}/);
});
