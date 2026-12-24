// Franja del mundo: ciclos a cualquier hora, reloj equivocado, datos raros, fisura que sirve, Baro, qué cabe y avisos de un toque.   node --test tools/skybar.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../app/js/skybar-core.js';
import { THEMES, onColor } from '../app/js/themes.js';

const MIN = 60000, H = 60 * MIN, DAY = 24 * H, now = Date.parse('2026-12-24T16:47:00Z'), iso = ms => new Date(now + ms).toISOString();
// Las reglas de verdad salen de world.js, que necesita página: se leen del archivo.
const src = fs.readFileSync(new URL('../app/js/world.js', import.meta.url), 'utf8'), RULES = new Function('M', `return {${/CYCLE_RULES = \{([\s\S]*?)\n\};/.exec(src)[1]}}`)(MIN);
const len = (k, st) => Object.values(RULES[k]).find(([s]) => s === st)[1];

test('las reglas de world.js se leen y todos los lugares tienen la suya', () => { for (const [k] of Object.values(C.PLACES)) assert.ok(Object.keys(RULES[k]).length >= 2, k); });

test('ciclos: el estado y su final son los mismos con datos frescos, viejos o del futuro', () => {
  for (const [k] of Object.values(C.PLACES)) {
    const rule = RULES[k], lap = Object.values(rule).reduce((a, [, ms]) => a + ms, 0), first = Object.keys(rule)[0], c = { state: first, activation: iso(-len(k, first) + 5 * MIN), expiry: iso(5 * MIN) };
    const base = C.cycleAt(c, rule, now);
    assert.deepEqual([base.state, base.end - now, base.next], [first, 5 * MIN, rule[first][0]], k);
    for (const n of [1, 7, 400, -1, -9]) assert.deepEqual([C.cycleAt(c, rule, now + n * lap).state, C.cycleAt(c, rule, now + n * lap).end - now - n * lap], [first, 5 * MIN], `${k} ${n} vueltas`);
    for (let t = -2 * lap; t < 2 * lap; t += 137 * 1000) { const x = C.cycleAt(c, rule, now + t); assert.ok(x.from <= now + t && now + t < x.end, `${k} ${t}`); assert.equal(x.end - x.from, len(k, x.state)); assert.equal(x.next, rule[x.state][0]); }
    assert.equal(C.cycleAt(c, rule, now + 5 * MIN).state, rule[first][0], 'justo al terminar ya es el siguiente');
  }
});
test('ciclos: si el juego redondea y dura unos segundos más, mandan los datos', () => {
  const c = { state: 'warm', activation: '2026-12-24T16:40:00Z', expiry: '2026-12-24T16:46:48Z' };
  assert.equal(C.cycleAt(c, RULES.vallisCycle, Date.parse('2026-12-24T16:40:03Z')).state, 'warm');
});
test('ciclos: un reloj años adelantado o atrasado no se cuelga', () => {
  const c = { state: 'day', expiry: iso(MIN) }, t = performance.now();
  for (const y of [-40, 40]) { const x = C.cycleAt(c, RULES.cetusCycle, now + y * 365 * DAY); assert.ok(x.end > now + y * 365 * DAY && x.end - now - y * 365 * DAY <= 100 * MIN); }
  assert.ok(performance.now() - t < 20);
});
test('ciclos: lo que no se entiende es null', () => {
  for (const c of [null, undefined, {}, { state: 'day' }, { state: 'dusk', expiry: iso(1) }, { state: 'constructor', expiry: iso(1) }, { state: 'day', expiry: 'ayer' }]) assert.equal(C.cycleAt(c, RULES.cetusCycle, now), null);
  assert.equal(C.cycleAt({ state: 'day', expiry: iso(1) }, undefined, now), null); assert.equal(C.cycleAt({ state: 'day', expiry: iso(1) }, RULES.cetusCycle, NaN), null);
});

test('reloj: solo se corrige si la PC va atrasada; si va adelantada, se duda', () => {
  const d = { timestamp: iso(0) };
  assert.equal(C.skewOf(d, now + 2 * MIN), 0); assert.equal(C.skewOf(d, now - 2 * MIN), 0); assert.equal(C.skewOf(d, now - 3 * H), 3 * H); assert.equal(C.skewOf(d, now + 3 * H), 0);
  assert.equal(C.doubt(d, now + 3 * H), true); assert.equal(C.doubt(d, now + 5 * MIN), false); assert.equal(C.doubt(d, now - 3 * H), false);
  for (const x of [null, {}, { timestamp: 'x' }]) { assert.equal(C.skewOf(x, now), 0); assert.equal(C.doubt(x, now), false); } assert.equal(C.skewOf(d, 0), 0); assert.equal(C.doubt(d, 0), false);
});
test('cuenta regresiva', () => {
  assert.deepEqual([3 * DAY + 4 * H + 9, 80 * MIN, 12 * MIN + 5000, 45000, 400, 0, -9, NaN].map(x => C.left(x)), ['3d 4h', '1h 20m', '12m 05s', '45s', '1s', '0s', '0s', '0s']);
  assert.deepEqual([80 * MIN, 12 * MIN + 5000, 45000].map(x => C.left(x, true)), ['1h 20m', '12m', '45s']);
});

const F = (tier, missionType, end, o = {}) => ({ id: tier + missionType, tier, missionType, node: 'Hepit (Void)', enemy: 'Orokin', activation: iso(-10 * MIN), expiry: iso(end * MIN), isHard: false, isStorm: false, ...o });
test('fisuras: solo las abiertas, por era y luego la que cierra antes; la clave interna no sale como nombre', () => {
  const l = C.fissures({ fissures: [F('Axi', 'Capture', 30), F('Lith', 'Survival', 40), F('Lith', 'Spy', 20), F('Neo', 'Spy', -1), F('Meso', 'Spy', 50, { activation: iso(MIN) }), F('Omnia', 'Convoy_defense', 60, { node: 'TauNode156', enemy: 'TauNode156' }), F('Raro', 'Spy', 9), null, 7, { tier: 'Axi' }] }, now);
  assert.deepEqual(l.map(x => x.tier + x.raw), ['LithSpy', 'LithSurvival', 'AxiCapture', 'OmniaConvoy_defense']);
  assert.deepEqual([l[3].mis, l[3].node, l[3].foe], ['Convoy defense', '', '']);
  for (const d of [null, {}, { fissures: null }, { fissures: 'x' }]) assert.deepEqual(C.fissures(d, now), []);
});
test('fisura que sirve: primero tus reliquias de tus metas, luego las tuyas, luego las que te faltan', () => {
  const l = C.fissures({ fissures: [F('Lith', 'Survival', 60), F('Lith', 'Capture', 20), F('Axi', 'Spy', 60, { isHard: true }), F('Neo', 'Spy', 4), F('Omnia', 'Survival', 90)] }, now), r = (n, e) => ({ n, e });
  const p = s => { const x = C.pickFissure(l, s, now); return x && [x.why, x.r.n, x.f.raw]; };
  assert.deepEqual(p({ goal: [r('Lith A1', 'Lith')], mine: [r('Neo B1', 'Neo')] }), ['goal', 'Lith A1', 'Capture'], 'la rápida gana');
  assert.deepEqual(p({ goal: [r('Requiem I', 'Requiem')], mine: [r('Axi B1', 'Axi')] }), ['mine', 'Axi B1', 'Survival'], 'la de Acero no cuenta y Omnia abre Axi');
  assert.deepEqual(p({ need: [r('Neo Z9', 'Neo')] }), ['need', 'Neo Z9', 'Survival'], 'a la de 4 minutos ya no se llega');
  assert.equal(p({ goal: [r('Requiem I', 'Requiem')] }), null); assert.equal(p({}), null); assert.equal(C.opens('Omnia', 'Requiem'), false);
});
test('Baro: por llegar, aquí, ya se fue y datos raros', () => {
  const b = (a, z, o) => C.baroAt({ voidTrader: { activation: iso(a), expiry: iso(z), location: 'Kronia Relay (Saturn)', inventory: [1, 2], ...o } }, now);
  assert.deepEqual((({ st, end, relay }) => [st, end - now, relay])(b(H, 3 * H)), ['soon', H, 'Kronia']); assert.deepEqual((({ st, end, n }) => [st, end - now, n])(b(-H, 3 * H)), ['here', 3 * H, 2]);
  assert.equal(b(-3 * H, -H).st, 'gone'); assert.equal(b(H, 3 * H, { location: 'Otro sitio' }).relay, 'Otro sitio'); assert.equal(b(H, 3 * H, { inventory: null }).n, 0);
  for (const d of [null, {}, { voidTrader: {} }, { voidTrader: { activation: iso(H), expiry: iso(0) } }]) assert.equal(C.baroAt(d, now), null);
  assert.equal(C.baroAt({ voidTraders: [{ activation: iso(0), expiry: iso(H), location: 'X' }] }, now).st, 'here');
});

test('lo que eliges: orden completo, sin repetidos y a prueba de datos dañados', () => {
  assert.deepEqual(C.cleanPrefs(), { order: C.ITEMS, off: [], hide: false });
  for (const x of [null, 7, 'x', [], { order: 'x', off: {}, hide: 'si' }]) assert.deepEqual(C.cleanPrefs(x), { order: C.ITEMS, off: [], hide: false });
  const p = C.cleanPrefs({ order: ['baro', 'baro', 'luna', 'cetus'], off: ['cetus', 'x'], hide: true });
  assert.deepEqual(p.order.slice(0, 3), ['baro', 'cetus', 'vallis']); assert.equal(p.order.length, C.ITEMS.length); assert.ok(!C.shown(p).includes('cetus')); assert.equal(p.hide, true);
  assert.deepEqual(C.move(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b']); assert.deepEqual(C.move(['a', 'b'], 'a', -1), ['a', 'b']); assert.deepEqual(C.move(['a', 'b'], 'z', 1), ['a', 'b']);
});
test('qué cabe: se van los lugares del final; fisura, Baro y el aviso se quedan', () => {
  const l = [['note', 90], ['cetus', 80, 1], ['vallis', 80, 1], ['duviri', 80, 1], ['fissure', 100], ['baro', 90]].map(([key, w, p]) => ({ key, w, place: !!p }));
  assert.equal(C.fit(l, 520, 40).length, 6); assert.deepEqual(C.fit(l, 519, 40), ['note', 'cetus', 'vallis', 'fissure', 'baro']); assert.deepEqual(C.fit(l, 400, 40), ['note', 'cetus', 'fissure', 'baro']); assert.deepEqual(C.fit(l, 330, 40), ['note', 'fissure', 'baro']);
  assert.deepEqual(C.fit(l, 240, 40), ['note', 'fissure']); assert.deepEqual(C.fit(l, 10, 40), []); assert.deepEqual(C.fit([], 0, 40), []);
  for (let r = 40; r < 600; r += 7) { const k = C.fit(l, r, 40), w = l.filter(x => k.includes(x.key)).reduce((a, x) => a + x.w, 0); assert.ok(w + (k.length < 6 ? 40 : 0) <= r); }
});
test('avisos de un toque: prenden y apagan los mismos de la pestaña Avisos', () => {
  let c = { cycles: ['cetusCycle:day'], fis: [{ tier: 'Axi', mission: 'any', kind: 'normal' }], baro: false };
  for (const id of ['cycle:cetusCycle:night', 'fis:Axi:Void Cascade:hard', 'baro', 'mine']) { const was = structuredClone(c); assert.equal(C.alarmOn(c, id), false); c = { ...c, ...C.flipAlarm(c, id) }; assert.equal(C.alarmOn(c, id), true, id); assert.equal(C.alarmOn({ ...c, ...C.flipAlarm(c, id) }, id), false); assert.notDeepEqual(c, was); }
  assert.deepEqual(c.fis.at(-1), { tier: 'Axi', mission: 'Void Cascade', kind: 'hard' }); assert.equal(c.cycles.length, 2);
});

test('reloj puesto en hora y lista de fisuras: cuándo hay que ponerse al día', () => {
  assert.equal(C.clockFixed(2 * H + 1000, 2 * H - 2 * MIN), true); for (const [j, k] of [[2 * H, 0], [8 * H, 2 * H], [-2 * H, 2 * H]]) assert.equal(C.clockFixed(j, k), false, `${j} ${k}`);
  const f = (a, b) => ({ activation: iso(a * MIN), expiry: iso(b * MIN) }); assert.equal(C.fissuresDue({ fissures: [f(-9, 30), f(4, 60), f(-60, -1), null] }, now), now + 4 * MIN); for (const d of [null, {}, { fissures: 7 }]) assert.equal(C.fissuresDue(d, now), Infinity);
});

/* ---------- la hoja ---------- */
const css = fs.readFileSync(new URL('../app/css/skybar.css', import.meta.url), 'utf8');
test('hoja: llaves completas, sin colores fijos ni movimiento propio', () => {
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
  assert.deepEqual(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-f]{3,8}\b(?![\w-])/gi) || [], []); assert.ok(!/@keyframes|animation|transition/.test(css));
});
test('contraste ≥ 4.5:1 en los 8 temas', () => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), over = (a, b, p) => a.map((v, i) => v * p + b[i] * (1 - p));
  const lum = c => { const [r, g, b] = c.map(lin); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  let low = 99;
  for (const x of THEMES) {
    const [text, muted, a, a2, s, bg] = ['text', 'muted', 'accent', 'accent2', 'surface', 'bg'].map(k => rgb(x[k])), strong = over(muted, text, .55), base = over(s, bg, .82), hot = over(a, base, .16), hov = over(a2, base, .16);
    for (const [n, f, b, min] of [['texto', text, base, 4.5], ['nombre', strong, base, 4.5], ['texto, destacada', text, hot, 4.5], ['nombre al pasar', strong, hov, 4.5], ['dibujo', a, base, 3], ['dibujo frío', a2, base, 3], ['campana prendida', rgb(onColor(x.accent)), a, 4.5]]) { const r = ratio(f, b); if (min === 4.5) low = Math.min(low, r); assert.ok(r >= min, `${x.id} ${n}: ${r.toFixed(2)}`); }
  }
  console.log('el contraste más bajo del texto: ' + low.toFixed(2));
});
