// Prueba el lector de Rivens: lecturas reales del OCR de Windows sobre cartas dibujadas (tools/riven_cards.py), casos escritos a mano y ruido al azar.
// Lo que más importa: lo que se leyó mal nunca pasa como seguro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readRivens, fixCard, toRiven, pairUp, splitRow, PHRASES, UNPROVEN_ES, DOUBTS } from '../app/js/riven-read.js';

const json = p => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const data = json('app/data/rivens.json'), esAll = json('app/data/names-es.json'), namesEs = esAll.n, saved = json('tools/fixtures/riven-ocr.json');
const read = ls => readRivens(ls, data, { namesEs });
/** Una carta de texto centrada en x: un renglón debajo de otro, y abajo el rango de maestría y los ciclos. */
const L = (t, x, y) => { const w = t.length * 0.0055; return [t, x - w / 2, y, w, 0.016]; };
const card = (rows, x = 0.5, foot = ['MR 12', 'C 14']) => [...rows.map((t, i) => L(t, x, 0.45 + i * 0.024)), L(foot[0], x - 0.06, 0.68), L(foot[1], x + 0.06, 0.68)].filter(l => l[0]);
const one = (rows, ...a) => read(card(rows, ...a)).cards[0];
const vals = c => c.stats.map(s => [s.slug, s.shown, s.neg]);

test('al ciclar, una carta sin título no se descarta en silencio; un mod sin pie de Riven, sí', () => {
  const A = ['Rubico Crita-acrican', '+185.1% Critical Chance', '+142.0% Critical Damage', '+99.1% Multishot', '-55.0% Zoom'], B = ['+150.2% Critical Damage', '+107.0% Multishot'];
  const out = read([...card(A, .33), ...card(B, .67, ['MR 12', 'C 15'])]); assert.equal(out.kind, 'cycle'); const b = out.cards[1]; assert.deepEqual(vals(b), [['critical_damage', 150.2, false], ['multishot', 107, false]]); assert.equal(b.weapon.v, 'rubico'); assert.ok(b.weapon.doubts.includes('other') && !b.ready, 'queda marcada');
  assert.equal(read([...card(A, .33), ...card(['+60% Toxin', '+60% Status Chance'], .67, ['', ''])]).kind, 'card');
});
test('dos cartas juntas: armas distintas y cuál es la anterior se vuelven a revisar tras corregir', () => {
  const A = ['Rubico Crita-acrican', '+185.1% Critical Chance', '+142.0% Critical Damage', '+99.1% Multishot', '-55.0% Zoom'], B = ['Torid Acrican', '+150.2% Critical Damage', '+107.0% Multishot'];
  const out = read([...card(A, .33, ['MR 12', '']), ...card(B, .67, ['MR 12', 'C 15'])]); assert.deepEqual(out.doubts, ['weapons', 'side']); assert.deepEqual(pairUp([out.cards[0]]), []);
  const x = fixCard(out.cards[0], { rerolls: 14 }, data), y = fixCard(out.cards[1], { weapon: 'rubico' }, data); assert.deepEqual(pairUp([x, y]), []); assert.deepEqual([x.role, y.role], ['old', 'new']);
});
test('lo que la persona deja vacío falta: no se vuelve a lo leído', () => {
  const c = fixCard(one(['Rubico Crita-acrican', '+185.1% Critical Chance', '+142.0% Critical Damage', '+99.1% Multishot', '-55.0% Zoom']), { polarity: 'madurai' }, data); assert.ok(toRiven(c));
  const n = fixCard(c, { stats: { 0: { shown: null } } }, data), k = fixCard(c, { stats: { 1: { slug: null } } }, data), w = fixCard(c, { weapon: null }, data);
  for (const x of [n, k, w]) { assert.equal(toRiven(x), null); assert.equal(x.ready, false); }
  assert.deepEqual([n.stats[0].shown, n.stats[0].doubts, n.stats[0].alts], [null, ['number'], [{ shown: 185.1 }]]); assert.deepEqual([k.stats[1].slug, k.stats[1].shown], [null, 142]); assert.deepEqual([w.weapon.v, w.weapon.alts[0]], [null, 'rubico']);
  // y se puede volver a llenar
  assert.deepEqual(toRiven(fixCard(n, { stats: { 0: { shown: 185.1 } } }, data)), toRiven(c)); assert.deepEqual(toRiven(fixCard(k, { stats: { 1: { slug: 'critical_damage' } } }, data)), toRiven(c)); assert.deepEqual(toRiven(fixCard(w, { weapon: 'rubico' }, data)), toRiven(c));
  assert.doesNotThrow(() => fixCard(fixCard(fixCard(c, { stats: { 3: null }, add: [{ slug: 'zoom' }] }, data), { stats: { 3: { slug: null } } }, data), { weapon: 'torid' }, data));
});

test('cada estadística tiene su texto en los dos idiomas', () => {
  const all = new Set(Object.values(data.types).flatMap(t => t.attributes.map(a => a.slug)));
  assert.deepEqual([...all].filter(s => !PHRASES[s]), []);
  assert.deepEqual(Object.keys(PHRASES).filter(s => !all.has(s)), []);
  for (const t of Object.values(data.types)) for (const a of t.attributes) assert.ok(PHRASES[a.slug].includes(a.name.toLowerCase()), a.name);
  // El español sale del propio juego: efectos de otros mods con la misma estadística.
  const game = Object.values(esAll.st).join('\n').toLowerCase();
  for (const [slug, ps] of Object.entries(PHRASES)) ps.forEach((p, i) => { if (i % 2 && !UNPROVEN_ES.includes(slug)) assert.ok(game.includes(p), `sin fuente en español: ${p}`); });
});

test('lecturas reales de Windows: todo correcto, o marcado', () => {
  for (const [name, { cards, ocr }] of Object.entries(saved)) for (const input of [ocr, ocr[0], ocr[1]]) {
    const out = read(input), both = input === ocr;
    assert.equal(out.cards.length, cards.length, name); assert.equal(out.kind, cards.length === 2 ? 'cycle' : 'card', name);
    out.cards.forEach((c, i) => {
      const e = cards[i];
      assert.equal(c.weapon.v, e.weapon, name);
      assert.equal(c.stats.length, e.stats.length, name);
      c.stats.forEach((s, k) => { const ok = s.slug === e.stats[k].slug && s.shown === e.stats[k].shown && s.neg === e.stats[k].neg; assert.ok(ok || (!both && s.doubts.length), `${name}: ${s.raw}`); });
      if (both) {
        assert.equal(c.name.v, e.title.at(-1), name); assert.equal(c.mr.v, e.mr, name); assert.equal(c.rank.v, e.rank, name); assert.equal(c.lang, name.slice(0, 2), name);
        assert.ok(e.rolls > 9 ? c.rerolls.v === e.rolls : c.rerolls.v === null && c.rerolls.doubts.includes('rerolls'), name);
        assert.equal(c.polarity.v, null); assert.deepEqual(c.polarity.doubts, ['polarity']);
      }
    });
    if (out.kind === 'cycle') assert.deepEqual(out.cards.map(c => [c.side, c.role]), [['left', 'old'], ['right', 'new']], name);
  }
});

test('partir un renglón: signo, número y texto', () => {
  const s = (t, sign, num, pct, text) => assert.deepEqual(splitRow(t), { sign, num, pct, text }, t);
  s('+187.5% Critical Chance', '+', '187.5', true, 'Critical Chance');
  s('+ 187.596 Critical Chance', '+', '187.596', false, 'Critical Chance');
  s("+201.59'0 Damage", '+', '201.5', true, 'Damage');
  s('+81.40/0 0 Heat', '+', '81.4', true, '0 Heat');
  s('+1 31.5% de daño al rematar', '+', '131.5', true, 'de daño al rematar');
  s('+ 141 ,9% de multidisparo', '+', '141,9', true, 'de multidisparo');
  s('−48,6 % de zoom', '-', '48,6', true, 'de zoom');
  s('– 48.6% Zoom', '-', '48.6', true, 'Zoom');
  s('xl .45 Damage to Grineer', 'x', 'l.45', false, 'Damage to Grineer');
  s('xc).58 Damage to Infested', 'x', '0.58', false, 'Damage to Infested');
  s('+120%Critical Chance', '+', '120', true, 'Critical Chance');
  s('+2.7Punch Through', '+', '2.7', false, 'Punch Through');
  s('+8.9 s de duración de combo', '+', '8.9', false, 's de duración de combo');
  s('Critical Chance', '', '', false, 'Critical Chance');
  s('', '', '', false, '');
});

const BRATON = ['Braton Crita-acrican', '+145.8% Critical Damage', '+170.4% Critical Chance', '+94.2% Multishot', '-55.3% Zoom'];
const swap = (i, t) => BRATON.map((r, k) => (k === i ? t : r));
const TRUE = [['critical_damage', 145.8, false], ['critical_chance', 170.4, false], ['multishot', 94.2, false], ['zoom', -55.3, true]];
test('carta limpia: lista, con rango y valores a rango 8', () => {
  const c = one(BRATON);
  assert.deepEqual(vals(c), TRUE); assert.equal(c.ready, true); assert.equal(c.rank.v, 8); assert.deepEqual(c.rank.doubts, ['rank']);
  assert.deepEqual(toRiven(c), { weapon: 'braton', pos: [{ k: 'critical_damage', v: 145.8 }, { k: 'critical_chance', v: 170.4 }, { k: 'multishot', v: 94.2 }], neg: { k: 'zoom', v: 55.3 }, rank: 8, pol: null, name: 'Crita-acrican', mr: 12, rerolls: 14 });
  assert.equal(c.stats[3].value, -0.553);
});
test('errores típicos del OCR: se corrige lo que solo puede ser una cosa', () => {
  const same = (i, t, doubt) => { const c = one(swap(i, t)); assert.deepEqual(vals(c), TRUE, t); if (doubt) { assert.ok(c.stats[i - 1].doubts.includes(doubt), `${t}: ${c.stats[i - 1].doubts}`); assert.equal(c.ready, false); } else assert.equal(c.ready, true, t); };
  same(1, '+145.896 Critical Damage'); same(1, "+145.89'0 CriticaI Damage"); same(1, '+145,8 % Critica1 Darnage'); same(1, '+ 145.80/0 Critical Damage');
  same(1, '+1458% Critical Damage', 'decimal'); same(1, '+l45.8% Critical Damage', 'digits'); same(1, '+14S.8% Critical Damage', 'digits'); same(2, '+17O.4% Critical Chance', 'digits');
  same(1, '+145.8 Critical Damage', 'noPercent'); same(4, '55.3% Zoom', 'sign'); same(1, '145.8% Critical Damage', 'sign'); same(1, '4145.8% Critical Damage', 'sign'); same(4, '~55.3% Zoom');
});
test('lo que no se puede saber se dice, no se inventa', () => {
  const bad = (rows, i, doubt, want) => { const s = one(rows).stats[i]; assert.ok(s.doubts.includes(doubt), `${rows[i + 1]}: ${s.doubts}`); if (want) want(s); assert.equal(one(rows).ready, false); };
  bad(swap(1, '+ Critical Damage'), 0, 'number', s => { assert.equal(s.slug, 'critical_damage'); assert.equal(s.shown, null); });
  bad(swap(1, 'Critical Damage'), 0, 'number', s => assert.equal(s.shown, null));
  bad(swap(1, '+945.8% Critical Damage'), 0, 'range');
  bad(swap(3, '+94.2% Mxltxxbqt'), 2, 'text', s => { assert.equal(s.slug, null); assert.ok(s.alts.some(a => a.slug === 'multishot')); });
  bad(swap(3, '+110.0% Heat'), 2, 'notInName', s => assert.ok(s.alts.some(a => a.slug === 'multishot')));
  bad(swap(3, '+170.4% Critical Chance'), 2, 'twice');
  bad(swap(3, '+2.5 Range'), 2, 'type');
  bad(swap(4, '-75.0% Heat'), 3, 'curse');
  assert.ok(one(swap(3, '')).doubts.includes('missing'));
  assert.ok(one(swap(3, '#@ xq')).stats.length === 3);
  const lost = one(swap(4, '')); assert.ok(lost.doubts.includes('shape')); assert.equal(lost.rank.v, null); assert.equal(toRiven(lost), null);
  assert.ok(one(swap(1, '+110.2% Critical Damage')).stats[0].doubts.includes('outlier'));   // posible a otro rango, no con estos
});
test('la segunda mitad perdida de un texto largo no lo cambia por otro', () => {
  const s = one(['Skiajati Pleci-critator', '+140.2% Critical Chance for', '+254.0% Critical Chance (x2', 'for Heavy Attacks)', '+2.6 Range']).stats;
  assert.ok(s[0].doubts.includes('cut')); assert.ok(s[0].alts.some(a => a.slug === 'critical_chance_on_slide_attack'));
  assert.deepEqual([s[1].slug, s[1].doubts.includes('cut')], ['critical_chance', false]);
});
test('facciones, retroceso y unidades', () => {
  const c = one(['Lex Argi-satizeti', 'x1.50 Damage to Grineer', '+114.5% Multishot', '-92.3% Weapon Recoil', 'x0.64 Damage to Corpus']);
  assert.deepEqual(vals(c), [['damage_vs_grineer', 1.5, false], ['multishot', 114.5, false], ['recoil', -92.3, false], ['damage_vs_corpus', 0.64, true]]);
  assert.deepEqual(c.stats.map(s => s.value), [0.5, 1.145, -0.923, -0.36]);
  const worse = one(['Lex Satitox', '+140.0% Multishot', '+130.1% Toxin', '+52.8% retroceso']);
  assert.deepEqual(vals(worse)[2], ['recoil', 52.8, true]);
  const x = one(['Lex Argi-satimag', 'x150 Damage to Grineer', '+114.5% Multishot', '-92.3% Weapon Recoil', '-36% Damage to Corpus']);
  assert.deepEqual([x.stats[0].shown, x.stats[0].doubts], [1.5, ['decimal']]);
  assert.deepEqual([x.stats[3].shown, x.stats[3].neg, x.stats[3].doubts], [0.64, true, ['sign']]);
  assert.equal(one(['Skiajati Tempitor', '+10.1s Combo Duration', '+2.3 Range']).stats[0].shown, 10.1);
  assert.equal(one(['Skiajati Tempitor', '+10.15 Combo Duration', '+2.3 Range']).stats[0].shown, 10.1);
});
test('el arma en español, con letras cambiadas y las de nombre corto', () => {
  const w = t => one([t + ' Critacan', '+185.0% Critical Chance', '+110.0% Multishot']).weapon;
  assert.equal(w('Plasmor Arca').v, 'arca_plasmor'); assert.equal(w('Grakatas Gemelas').v, 'twin_grakatas'); assert.equal(w('Krohkur Gemelos').v, 'twin_krohkur');
  assert.deepEqual([w('Rublco').v, w('Rublco').doubts], ['rubico', []]);
  assert.ok(w('Lox').doubts.includes('weapon')); assert.ok(w('Xyzzyq').v === null || w('Xyzzyq').doubts.includes('weapon'));
  assert.ok(w('Kuva Nukor').doubts.includes('weapon'));   // sobra una palabra: que lo confirme
});
test('ciclar: dos cartas por su posición, aunque el OCR junte renglones', () => {
  const A = ['Braton Crita-acrican', '+145.8% Critical Damage', '+170.4% Critical Chance', '+94.2% Multishot', '-55.3% Zoom'], B = ['Braton Satitox', '+108.0% Multishot', '+109.0% Toxin'];
  const two = (fa, fb) => read([['CYCLE RIVEN MOD', 0.4, 0.08, 0.2, 0.03], ...card(B, 0.65, fb), ...card(A, 0.35, fa)]);
  const o = two(['MR 12', 'C 14'], ['MR 12', 'C 15']);
  assert.equal(o.kind, 'cycle'); assert.deepEqual(o.cards.map(c => c.name.v), ['Crita-acrican', 'Satitox']); assert.deepEqual(o.cards.map(c => c.role), ['old', 'new']); assert.deepEqual(o.doubts, []);
  assert.deepEqual(two(['MR 12', 'C 15'], ['MR 12', 'C 14']).cards.map(c => c.role), ['new', 'old']);
  const no = two(['MR 12', ''], ['MR 12', '']); assert.deepEqual(no.doubts, ['side']); assert.deepEqual(no.cards.map(c => c.role), [null, null]);
  const glued = read([L('Braton Crita-acrican', 0.35, 0.45), L('Braton Satitox', 0.65, 0.45), ['+145.8% Critical Damage +108.0% Multishot', 0.29, 0.474, 0.42, 0.016], L('+170.4% Critical Chance', 0.35, 0.498), L('+109.0% Toxin', 0.65, 0.498), L('+94.2% Multishot', 0.35, 0.522), L('-55.3% Zoom', 0.35, 0.546)]);
  assert.deepEqual(glued.cards.map(c => c.stats.length), [4, 2]); assert.deepEqual(vals(glued.cards[0]), TRUE);
  const help = read([...card(A, 0.35), ...card(['Bxqtzn Satitox', ...B.slice(1)], 0.65)]);
  assert.equal(help.cards[1].weapon.v, 'braton'); assert.deepEqual(help.cards[1].weapon.doubts, ['other']);
});
test('dos lecturas: si no coinciden, se dice', () => {
  const o = read([card(BRATON), card(swap(1, '+143.8% Critical Damage'))]).cards[0].stats[0];
  assert.ok(o.doubts.includes('readings')); assert.ok(o.alts.some(a => a.shown === 143.8 || a.shown === 145.8));
  assert.equal(read([card(BRATON), card(BRATON.slice(0, 3))]).cards[0].stats.length, 4);
});
test('lo que no es un Riven no se toma como uno', () => {
  const none = ls => assert.equal(read(ls).kind, 'none');
  none([]); none([[], []]); none([L('Rail: WTS [Braton Critacan] 300p', 0.2, 0.5), L('Loto: +cc +cd 120 pl', 0.2, 0.53)]);
  none(['CRITICAL CHANCE 24%', 'FIRE RATE 8.75', 'MAGAZINE 45', 'DAMAGE 35'].map((t, i) => L(t, 0.8, 0.3 + i * 0.03)));
  none(['Rhino Prime Blueprint', 'Forma', '2x Orokin Cell', '3,500 Kuva'].map((t, i) => L(t, 0.5, 0.3 + i * 0.03)));
  const grid = read([...card(BRATON, 0.7), L('Serration', 0.2, 0.45), L('+165% Damage', 0.2, 0.474), L('Vile Acceleration', 0.4, 0.45), L('+90% Fire Rate', 0.4, 0.474), L('-15% Damage', 0.4, 0.498)]);
  assert.equal(grid.kind, 'card'); assert.deepEqual(vals(grid.cards[0]), TRUE);
});
test('corregir a mano: se revisa otra vez y la original no cambia', () => {
  const c = one(swap(3, '+94.2% Mxltxxbqt')), f = fixCard(c, { stats: { 2: { slug: 'multishot' } }, rerolls: 3, polarity: 'madurai' }, data, { namesEs });
  assert.equal(c.stats[2].slug, null); assert.deepEqual(vals(f), TRUE); assert.equal(f.ready, true); assert.equal(f.rank.v, 8);
  assert.deepEqual([f.rerolls.v, f.rerolls.doubts, f.polarity.v, f.polarity.doubts], [3, [], 'madurai', []]); assert.equal(toRiven(f).pol, 'madurai');
  const w = one(['Bxqtzn Crita-acrican', ...BRATON.slice(1)]); assert.equal(w.ready, false);
  const g = fixCard(w, { weapon: 'braton' }, data, { namesEs }); assert.equal(g.ready, true); assert.deepEqual(vals(g), TRUE); assert.equal(g.stats[0].tag, 'WeaponCritDamageMod');
  assert.equal(fixCard(one(BRATON), { stats: { 3: null } }, data).stats.length, 3);
  assert.equal(fixCard(one(swap(4, '')), { add: [{ slug: 'zoom', shown: -55.3 }] }, data).ready, true);
  assert.throws(() => fixCard(c, { weapon: 'nada' }, data)); assert.throws(() => fixCard(c, { stats: { 0: { slug: 'nada' } } }, data));
});
test('sin rango máximo: los valores pasan a rango 8', () => {
  const c = read(saved['en-rango-0'].ocr).cards[0], r = toRiven(c);
  assert.equal(c.rank.v, 0); assert.equal(r.pos[0].v, Math.round(c.stats[0].shown * 9 * 1e4) / 1e4);
  assert.equal(toRiven(fixCard(c, { rank: 8 }, data)).pos[0].v, c.stats[0].shown);
});

// ---------- Ruido al azar ----------
// Cartas inventadas de cualquier arma, con valores posibles, y encima los errores de Windows. Ninguna lectura equivocada puede salir sin marca.
// (Un dígito cambiado por otro posible, 3 por 8, no se puede notar en una sola lectura: por eso la persona siempre confirma.)
function rng(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const LET = { o: '0', l: '1', i: 'l', a: 'o', e: 'c', c: 'e', n: 'ri', t: 'f', s: '5', h: 'b', g: 'q', u: 'v' };
function random(R) {
  const pick = a => a[Math.floor(R() * a.length)], w = pick(data.weapons), A = data.types[w.type].attributes, es = R() < 0.5 ? 1 : 0, close = ['melee', 'zaw'].includes(w.type);
  const buffs = 2 + (R() < 0.5), curses = +(R() < 0.5), got = [];
  while (got.length < buffs + curses) { const a = pick(A), neg = got.length >= buffs; if ((neg ? a.canBeCurse : a.canBeBuff && a.prefix) && !got.some(g => g.a.slug === a.slug)) got.push({ a, neg }); }
  const m = data.mults[`${buffs}+${curses}`], b = got.map(g => g.a), low = s => s.toLowerCase();
  return { w, title: `${es ? namesEs[w.u] || w.n : w.n} ${buffs === 2 ? b[0].prefix + low(b[1].suffix) : `${b[0].prefix}-${low(b[1].prefix + b[2].suffix)}`}`, rows: got.map(({ a, neg }) => {
    const v = a.base * 90 * w.disposition * m[+neg] * (0.9 + R() * 0.2), x = a.unit === 'multiply', ph = PHRASES[a.slug];
    const shown = x ? Math.round((1 + v) * 100) / 100 : Math.round(v * (a.unit === 'percent' ? 1000 : 10)) / 10;
    let t = ph[(close && ph.length > 2 ? 2 : 0) + es];
    if (a.slug === 'critical_chance' && close) t += es ? ' (x2 para ataques pesados)' : ' (x2 for Heavy Attacks)';
    if (a.unit === 's') t = 's ' + t;
    return { slug: a.slug, shown, neg, num: x ? 'x' + shown.toFixed(2) : (shown < 0 ? '-' : '+') + Math.abs(shown).toFixed(1), pct: a.unit === 'percent', t: es && a.slug !== 'recoil' && a.unit !== 's' ? 'de ' + t : t };
  }) };
}
function noisy(R, c, P) {
  const pick = a => a[Math.floor(R() * a.length)], word = t => [...t].map(ch => (R() < P * 0.12 ? LET[ch] ?? ch : ch)).join(''), out = [word(c.title)];
  for (const r of c.rows) {
    let n = r.num, u = r.pct ? '%' : '';
    if (R() < P) n = n.replace(pick(['0', '1', '5']), d => ({ 0: 'O', 1: 'l', 5: 'S' })[d]);
    if (R() < P * 0.6) n = n.replace('.', pick(['', ',', ' .']));
    if (R() < P * 0.3) n = n.replace(/^[+-]/, s => pick(s === '-' ? ['', '~', '- '] : ['', '+ ']));
    if (u && R() < P) u = pick(['96', '0/0', "9'0", '', ' %']);
    let cur = '';
    for (const q of `${n}${u} ${word(r.t)}`.split(' ')) { if (cur && `${cur} ${q}`.length > 28) { out.push(cur); cur = q; } else cur = cur ? `${cur} ${q}` : q; }
    out.push(cur);
  }
  return card(out);
}
test('ruido al azar: cero lecturas equivocadas sin marca', () => {
  for (const [seed, n, P, min] of [[1, 250, 0, 1], [2, 400, 0.25, 0.95], [3, 300, 0.6, 0.85]]) {
    const R = rng(seed); let rows = 0, right = 0;
    for (let k = 0; k < n; k++) {
      const c = random(R), o = read(noisy(R, c, P)), g = o.cards[0];
      rows += c.rows.length;
      if (!g) continue;
      if (g.weapon.v !== c.w.slug) assert.ok(g.weapon.doubts.length, `${c.title} → ${g.weapon.v}`);
      for (const s of g.stats) { const r = c.rows.find(x => x.slug === s.slug), ok = r && r.shown === s.shown && r.neg === s.neg; if (ok) right++; else assert.ok(s.doubts.length && !g.ready, `sin marca: ${s.raw} → ${s.slug} ${s.shown}`); }
      if (g.stats.length !== c.rows.length) assert.equal(g.ready, false, c.title);
      for (const d of [...g.doubts, ...g.weapon.doubts, ...g.name.doubts, ...g.stats.flatMap(s => s.doubts), ...g.mr.doubts, ...g.rerolls.doubts, ...g.rank.doubts]) assert.ok(DOUBTS[d], d);
    }
    assert.ok(right / rows >= min, `ruido ${P}: ${right} de ${rows}`);
  }
});
