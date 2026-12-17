// Avisos: cuándo toca cada uno, y que no se repita.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../app/js/alarms-core.js';

const MIN = 60000, H = 60 * MIN, now = Date.parse('2026-12-16T18:00:00Z'), iso = ms => new Date(now + ms).toISOString();
const RULES = { cetusCycle: { day: ['night', 50 * MIN], night: ['day', 100 * MIN] } };
const cetus = (state, left) => ({ cetusCycle: { state, expiry: iso(left) } });
const cyc = (d, o) => core.cyclesDue(d, { cycles: ['cetusCycle:night'], ...o }, RULES, now);

test('un ciclo avisa al empezar, no a la mitad ni si elegiste el otro', () => {
  assert.equal(cyc(cetus('night', 49 * MIN))[0].title, 'Llanuras de Eidolon: Noche');
  assert.match(cyc(cetus('night', 49 * MIN))[0].body, /49 min/);
  assert.equal(cyc(cetus('night', 30 * MIN)).length, 0);
  assert.equal(cyc(cetus('day', 99 * MIN)).length, 0);
  assert.equal(cyc({}).length, 0);
  assert.equal(core.cyclesDue(null, { cycles: ['cetusCycle:night'] }, RULES, now).length, 0);
});
test('no se repite, aunque la hora llegue con unos segundos de diferencia', () => {
  const [a] = cyc(cetus('night', 49 * MIN)), sent = { [a.id]: a.at + 20000 };
  assert.equal(core.fresh([a, a]).length, 1);
  assert.equal(core.fresh([a], sent).length, 0);
  assert.equal(core.fresh([{ ...a, at: a.at + 150 * MIN }], sent).length, 1);   // la noche siguiente
  assert.deepEqual(core.prune({ x: now - 100 * 24 * H, w: now - 40 * 24 * H, y: now }, now), { w: now - 40 * 24 * H, y: now });
});
test('las duraciones se leen bien', () => {
  assert.deepEqual([9 * MIN, 60 * MIN, 80 * MIN, 1000].map(core.span), ['9 min', '1 h', '1 h 20 min', '1 min']);
});

test('minutos antes: avisa una vez y no vuelve a avisar al empezar', () => {
  const [a] = cyc(cetus('day', 8 * MIN), { before: 10 });
  assert.match(a.body, /Empieza en 8 min/);
  assert.equal(cyc(cetus('day', 12 * MIN), { before: 10 }).length, 0);
  const [b] = core.cyclesDue({ cetusCycle: { state: 'night', expiry: iso(58 * MIN) } }, { cycles: ['cetusCycle:night'], before: 10 }, RULES, now + 9 * MIN);
  assert.equal(core.fresh([b], { [a.id]: a.at }).length, 0);
});

const fis = (o = {}) => ({ id: 'x', tier: 'Lith', missionType: 'Capture', node: 'Hepit (Void)', activation: iso(-MIN), expiry: iso(H), isStorm: false, isHard: false, ...o });
test('fisuras: solo las que pediste y a las que les queda tiempo', () => {
  const n = (f, r) => core.fissuresDue({ fissures: [f] }, { fis: [{ tier: 'Lith', mission: 'Capture', kind: 'normal', ...r }] }, now).length;
  assert.equal(n(fis()), 1);
  assert.equal(n(fis({ tier: 'Axi' })), 0); assert.equal(n(fis({ tier: 'Axi' }), { tier: 'any' }), 1);
  assert.equal(n(fis({ missionType: 'Spy' })), 0); assert.equal(n(fis({ missionType: 'Spy' }), { mission: 'any' }), 1);
  assert.equal(n(fis({ isHard: true })), 0); assert.equal(n(fis({ isHard: true }), { kind: 'hard' }), 1);
  assert.equal(n(fis({ expiry: iso(3 * MIN) })), 0);
  assert.equal(n(fis({ activation: iso(MIN) })), 0);
});

test('tus reliquias: la mejor de esa era y solo misiones rápidas', () => {
  const mine = [{ n: 'Lith G14', e: 'Lith', c: 25 }, { n: 'Lith A13', e: 'Lith', c: 5 }];
  const r = core.mineDue({ fissures: [fis(), fis({ id: 'y', missionType: 'Survival' }), fis({ id: 'z', tier: 'Neo' })] }, mine, now);
  assert.deepEqual(r.map(x => x.title), ['Abre tu Lith G14']);
  assert.equal(core.fresh([...r, { id: 'f:x', at: r[0].at, title: 'Fisura Lith' }]).length, 1);   // la misma fisura no avisa dos veces
});

test('Baro: al llegar y al irse', () => {
  const b = (a, e, w) => core.baroDue({ voidTrader: { activation: iso(a), expiry: iso(e), location: 'Kronia Relay (Saturn)' } }, now, w);
  assert.equal(b(H, 49 * H).length, 0);
  assert.match(b(-H, 47 * H)[0].body, /Kronia/);
  assert.match(b(-H, 47 * H, ['Prisma Gorgon'])[0].body, /Prisma Gorgon/);
  assert.equal(b(-46 * H, 2 * H)[0].id, 'b:out');
  assert.equal(b(-50 * H, -H).length, 0);
});

test('premios: catalizador sí, Fieldron no, salvo que te falte', () => {
  const item = (type, uniqueName) => ({ countedItems: [{ type, uniqueName, count: 1 }], items: [] });
  const d = { invasions: [{ id: 1, node: 'Bode (Ceres)', activation: iso(-H), attacker: { reward: item('Fieldron', '/F') }, defender: { reward: item('Orokin Catalyst Blueprint', '/C') } }, { id: 2, completed: true, activation: iso(-H), attacker: { reward: item('Forma', '/X') } }],
    alerts: [{ id: 3, activation: iso(-H), expiry: iso(H), mission: { node: 'Cambria (Earth)', reward: item('Sentient Systems Component', '/S') } }] };
  assert.deepEqual(core.rewardsDue(d, now).map(x => x.title), ['Invasión: Orokin Catalyst Blueprint']);
  assert.equal(core.rewardsDue(d, now, new Set(['/S'])).length, 2);
  assert.equal(core.rewardsDue({}, now).length, 0);
});

test('precio: avisa al llegar al tope, otra vez si baja más, y se rearma si sube', () => {
  assert.deepEqual(core.priceDue(40, 50, undefined), { fire: true, hit: 40 });
  assert.equal(core.priceDue(40, 50, 40).fire, false);
  assert.equal(core.priceDue(45, 50, 40).fire, false);
  assert.equal(core.priceDue(35, 50, 40).fire, true);
  assert.deepEqual(core.priceDue(60, 50, 35), { fire: false, hit: null });
  assert.equal(core.priceDue(null, 50, 35).fire, false);
});

test('Rutina: recuerda solo lo pendiente y a su hora', () => {
  const day = [{ n: 'Enfoque', p: 'day' }], week = [{ n: 'Caza de Arconte', p: 'week' }], resets = { day: now + H, sortie: now + 20 * H, week: now + 30 * H };
  assert.deepEqual(core.routineDue({ day, week }, resets, now, 2).map(x => x.id), ['t:day']);
  assert.equal(core.routineDue({ day, week }, { ...resets, day: now + 3 * H }, now, 2).length, 0);
  assert.equal(core.routineDue({ day: [], week }, { ...resets, week: now + 20 * H }, now, 2)[0].id, 't:week');
  assert.equal(core.routineDue({ day: [{ n: 'Incursión', p: 'sortie' }] }, resets, now, 2).length, 0);
});

test('silencio: cruza la medianoche, y la pausa manda', () => {
  const at = h => new Date(2026, 11, 16, h, 30).getTime(), q = { on: true, from: 23, to: 8 };
  assert.deepEqual([22, 23, 3, 8].map(h => core.isQuiet({ quiet: q }, at(h))), [false, true, true, false]);
  assert.deepEqual([9, 14, 18].map(h => core.isQuiet({ quiet: { on: true, from: 9, to: 18 } }, at(h))), [true, true, false]);
  assert.equal(core.isQuiet({ quiet: { ...q, on: false } }, at(3)), false);
  assert.equal(core.isQuiet({ pause: at(12) + 1 }, at(12)), true);
});
