// Cálculo de builds. Cada caso dice de dónde sale: «wiki X» es la página X de wiki.warframe.com, leída el 24-dic-2026;
// «datos» son los json de app/data. Se corre con node --test tools/build-stats.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as s from '../app/js/build-stats.js';
import * as c from '../app/js/builds-core.js';

const json = n => JSON.parse(readFileSync(new URL(`../app/data/${n}.json`, import.meta.url), 'utf8'));
const raw = Object.fromEntries(['catalog', 'stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'].map(n => [n, json(n)]));
const D = s.makeData(raw), { catalog } = raw;
const item = n => catalog.items.find(i => i.n === n) || assert.fail('sin objeto ' + n);
const mod = n => catalog.mods.find(m => m.n === n) || assert.fail('sin mod ' + n);
const arc = (n, rank = null) => ({ u: (raw.arcanes.arcanes.find(a => a.n === n) || assert.fail('sin arcano ' + n)).u, rank });
/** Build con los mods en orden de ranura; un texto con «:» lleva el rango («Serration:5»). */
const build = (it, names = [], extra = {}) => {
  const free = c.freshSlots(it).map(x => ({ ...x, mod: null, rank: null })), slots = [...free];
  for (const x of names) {
    const [n, rank] = x.split(':'), r = n === 'riven', m = r ? null : mod(n), kind = r ? 'mod' : m.cn === 'AURA' ? 'aura' : m.ty === 'Stance Mod' ? 'stance' : 'mod', i = slots.findIndex(o => o.kind === kind && !o.mod);
    slots[i < 0 ? slots.push({ kind, pol: null }) - 1 : i] = { ...(slots[i] || { kind, pol: null }), mod: r ? 'riven:r1' : m.u, rank: rank ? +rank : null };
  }
  return { id: 'b', name: 'x', u: it.u, boost: true, slots, ...extra };
};
const calc = (n, names, extra, opts) => { const it = item(n), r = s.buildStats(build(it, names, extra), it, D, opts); assert.ok(r.ok, n + ': ' + r.why); return r; };
const near = (a, b, e = 1e-3, msg) => assert.ok(Math.abs(a - b) <= e, `${msg || ''} ${a} ≠ ${b}`);
/** Un arma inventada para los ejemplos de la wiki cuyos números base ya no son los del juego. */
const fakeGun = (d, over = {}, it = {}) => {
  const total = Object.values(d).reduce((a, b) => a + b, 0), w = { attacks: [{ n: 'Normal Attack', d, fr: 1, cc: 0, cm: 1, sc: 0, t: 'Hit-Scan', ...over.a }], damage: d, total, critChance: over.a?.cc || 0, critMult: over.a?.cm || 1, status: over.a?.sc || 0, fireRate: 1, multishot: 1, magazine: 10, reload: 1, trigger: 'Auto', riven: 'rifle', ...over };
  delete w.a; return [{ u: '/fake', n: 'Falsa', c: 'primary', t: 'Rifle', ...it }, { ...D, stats: { ...D.stats, weapons: { '/fake': w } } }];
};
const onFake = ([it, d], names = [], extra = {}, opts = {}) => { const r = s.weaponStats(build(it, names, extra), it, d, opts); assert.ok(r.ok); return r; };
const types = a => Object.fromEntries(a.types.map(x => [x.t, x.v]));

test('piezas sueltas con números de la wiki', () => {
  // wiki Armor: AR / (AR + 300); 1,000 de salud con 100 de armadura valen 1,333 y con 600, 3,000
  near(1000 / (1 - s.armorCut(600)), 3000); near(1000 / (1 - s.armorCut(100)), 1333.333, .01); assert.equal(s.armorCut(300), .5);
  // wiki Ability Efficiency: 25 de energía con Streamline (+30 %) = 17.5; tope 175 % = 25 % del costo
  near(s.abilityCost(25, 1.3), 17.5); near(s.abilityCost(100, 1.75), 25); near(s.abilityCost(100, 2.5), 25); near(s.channelCost(4, 1, 2), 2); near(s.channelCost(4, 1.75, 3), 1);
  // wiki Melee Combo: 2x a 20 golpes, 3x a 50 no: a 40 («A 50-hit Combo Counter with a 3.0x»), 12x a 220, Venka Prime 13x a 240
  assert.deepEqual([0, 19, 20, 50, 220, 999].map(n => s.comboTier(n)), [1, 1, 2, 3, 12, 12]); assert.equal(s.comboTier(240, 13), 13);
  // wiki Fire Rate: carga + 1/cadencia; arcos carga + recarga; Lanka solo carga; la carga no pasa de 10 veces la normal
  near(s.effectiveRate({ kind: 'charge', rate: 1, charge: 2 }), 1 / 3); near(s.effectiveRate({ kind: 'bow', rate: 1, charge: .5, reload: .7 }), 1 / 1.2); near(s.effectiveRate({ kind: 'lanka', rate: 1, charge: 1 }), 1); near(s.timeWith(.5, -.95), 5); near(s.timeWith(2, 1), 1);
});

test('elementos: orden de ranuras e innatos (wiki Damage)', () => {
  const m = (...x) => x.map(t => ({ t, v: 1 })), names = r => r.map(x => x.t).sort();
  // «innate electricity + cold, toxin, heat → viral + radiation»
  assert.deepEqual(names(s.combineElements(m('cold', 'toxin', 'heat'), m('electricity'))), ['radiation', 'viral']);
  assert.deepEqual(names(s.combineElements(m('heat', 'cold', 'toxin'))), ['blast', 'toxin']);
  assert.deepEqual(names(s.combineElements(m('cold', 'heat'), m('cold'))), ['blast']);                    // el mismo elemento conserva su primer lugar
  assert.deepEqual(names(s.combineElements(m('toxin'), m('radiation'))), ['radiation', 'toxin']);          // un innato ya combinado no se mezcla
  assert.deepEqual(names(s.combineElements([], m('toxin', 'heat'))), ['gas']);
  for (const [a, b, r] of [['heat', 'cold', 'blast'], ['heat', 'electricity', 'radiation'], ['heat', 'toxin', 'gas'], ['cold', 'toxin', 'viral'], ['cold', 'electricity', 'magnetic'], ['electricity', 'toxin', 'corrosive']]) assert.deepEqual(s.combineElements(m(b, a)), [{ t: r, v: 2 }]);
});

test('cuantización (wiki Damage/Calculation)', () => {
  // 30/30/40 → 31.25/31.25/40.625 = 103.125
  const q = s.quantize([{ t: 'impact', v: 30 }, { t: 'puncture', v: 30 }, { t: 'slash', v: 40 }], 100);
  assert.deepEqual(q.map(x => x.v), [31.25, 31.25, 40.625]);
  assert.equal(s.quantize([{ t: 'slash', v: 88 }], 100)[0].v, 87.5);   // 40 × 2.2 = 88 → 87.5
  // El ejemplo completo: Nagantaka Prime con +90 % frío, +60 % toxina, +90 % calor, +120 % perforación y +200 % gas = 951.5.
  // Piercing Caliber da hoy +180 %, así que la perforación y el gas del ejemplo se ponen con un Riven.
  const rivens = { r1: { name: 'r', rank: 8, pos: [{ k: 'puncture_damage', v: 120 }, { k: 'gas', v: 200 }], neg: null } };
  const g = calc('Nagantaka Prime', ['Cryo Rounds', 'Malignant Force', 'Hellfire', 'riven'], { rivens }), t = types(g.attacks[0]);
  assert.equal(t.impact, undefined); near(t.puncture, 32.4375); near(t.slash, 156.78125); near(t.viral, 259.5); near(t.heat, 156.78125); near(t.gas, 346); near(g.attacks[0].total, 951.5);
});

test('daño y multidisparo: base × (1 + suma)', () => {
  // wiki Shooting Gallery: 130 × (1 + 2.2 …) con Hornet Strike en la Lex
  near(calc('Lex', ['Hornet Strike']).stats.damage.final, 130 * 3.2, 3);   // el redondeo por tipo mueve hasta 1/64 por tipo
  // wiki Multishot: Lex con +180 % = 2.8; Hek 7 con Hell's Chamber (120 %) = 15.4
  near(calc('Lex', ['Barrel Diffusion', 'Lethal Torrent']).stats.multishot.final, 2.8); near(calc('Hek', ["Hell's Chamber"]).stats.multishot.final, 15.4);
  // wiki Damage Calculation: el elemento es un % de todo el daño base
  const r = onFake(fakeGun({ puncture: 100 }), ['Serration', 'Hellfire']); near(types(r.attacks[0]).puncture, 265); near(types(r.attacks[0]).heat, 90.625 * 2.65);
  assert.deepEqual(r.stats.damage.parts, [{ u: mod('Serration').u, n: 'Serration', v: 1.65, how: 'pct' }]);
  near(onFake(fakeGun({ puncture: 100 }), ['Serration:0']).stats.damage.final, 115);   // datos: +15 % a rango 0
});

test('crítico (wiki Critical Hit)', () => {
  // Braton 12 % × (1 + 1.5 + 1.35) con Point Strike y Argon Scope; sin apuntar, 12 % × 2.5
  const scope = mod('Argon Scope').u, off = calc('Braton', ['Point Strike', 'Argon Scope']);
  near(off.stats.critChance.final, .3); const on = calc('Braton', ['Point Strike', 'Argon Scope'], {}, { on: { [scope]: true } }); near(on.stats.critChance.final, .462);
  assert.deepEqual(off.conditions.map(x => [x.id, x.on, x.max, x.when]), [[scope, 0, 1, s.TXT.wWeakAim]]); assert.equal(on.conditions[0].on, 1);
  // Arcane Avenger: 45 puntos fijos: 12 % × 2.5 + 45 %
  const vl = item('Rhino'), fr = s.frameStats(build(vl, [], { arcanes: [arc('Arcane Avenger')] }), vl, D);
  near(calc('Braton', ['Point Strike'], {}, { frame: fr, on: { [arc('Arcane Avenger').u]: true } }).stats.critChance.final, .75); near(calc('Braton', ['Point Strike'], {}, { frame: fr }).stats.critChance.final, .3);
  // Blood Rush: 20 % × [1 + 1.2 + 0.4 × (4 − 1)] = 68 %; Weeping Wounds: 20 % × [1 + 0.6 + 0.4 × (4 − 1)] = 56 %
  const melee = fakeGun({ slash: 100 }, { a: { cc: .2, cm: 2, sc: .2 }, comboDuration: 5, heavy: 500 }, { c: 'melee', t: 'Melee' });
  near(onFake(melee, ['True Steel', 'Blood Rush'], {}, { on: { combo: 4 } }).stats.critChance.final, .68); near(onFake(melee, ['Voltaic Strike', 'Weeping Wounds'], {}, { on: { combo: 4 } }).stats.statusChance.final, .56);
  near(onFake(melee, ['Blood Rush', 'Weeping Wounds']).stats.critChance.final, .2);   // «Without a Combo Counter, Blood Rush provides no bonus»
  // Braton: 1.6 × (1 + 1.2) con Vital Sense; el 1.6 se guarda como 1.6019…
  near(calc('Braton', ['Vital Sense']).stats.critDamage.final, 1.6 * 2.2, .01); near(s.critMultQuant(1.6), 1.6, .004); near(s.critAverage(1.5, 2), 2.5);
  // Secondary Enervate: Lato 10 % + 7 × 10 % = 80 % (wiki Secondary Enervate); Bolto 16 % × (1 + 1.2 + 3 × 0.2) (wiki Secondary Kinship)
  const pistol = cc => fakeGun({ puncture: 50 }, { a: { cc, cm: 2 } }, { c: 'secondary', t: 'Pistol' }), en = arc('Secondary Enervate'), ki = arc('Secondary Kinship');
  near(onFake(pistol(.1), [], { arcanes: [en], cond: { [en.u]: 7 } }).stats.critChance.final, .8); near(onFake(pistol(.16), ['Pistol Gambit'], { arcanes: [ki], cond: { [ki.u]: 3 } }).stats.critChance.final, .448);
});

test('estado (wiki Status Effect) y ráfaga', () => {
  // Reparto por parte del daño: 20/5/10/25/50 → 18.18/4.55/9.09/22.73/45.45 %. Multidisparo 1.9 × 80 % = 1.52
  const g = onFake(fakeGun({ impact: 20, puncture: 5, slash: 10, toxin: 25, radiation: 50 }, { a: { sc: .8 }, multishot: 1.9 }));
  const want = { impact: .1818, puncture: .0455, slash: .0909, toxin: .2273, radiation: .4545 }; for (const x of g.attacks[0].share) near(x.p, want[x.t], .015, x.t); near(g.modes[0].procs, 1.52);
  // Rifle Elementalist (+90 % daño de estados): 50 → 95 por segundo en un arma de 100
  const heat = fakeGun({ heat: 100 }, { a: { sc: 1 } }); near(onFake(heat).attacks[0].dots[0].tick, 50); near(onFake(heat, ['Rifle Elementalist']).attacks[0].dots[0].tick, 95); assert.equal(onFake(heat).attacks[0].dots[0].ticks, 6);
  near(onFake(fakeGun({ slash: 100 }, { a: { sc: 1 } })).attacks[0].dots[0].tick, 35);   // «35 % of the triggering attack's base damage»
  // 100 de daño, 5 por segundo, 10 balas y 2 s de recarga: 10 balas cada 4 s = 250 por segundo
  const m = onFake(fakeGun({ puncture: 100 }, { a: { fr: 5 }, fireRate: 5, reload: 2 })).modes[0]; near(m.burst, 500); near(m.sustained, 250);
});

test('facción: cuenta en el golpe y otra vez en el estado (wiki Faction Damage Bonus)', () => {
  const f = fakeGun({ slash: 100 }, { a: { sc: 1 } }), bane = ['Primed Bane Of Grineer'], r = onFake(f, bane, {}, { on: { faction: 'grineer' } }), no = onFake(f, bane, {}, { on: { faction: 'corpus' } });
  near(r.stats.faction.final, 1.55); near(r.modes[0].avg, 155); near(r.attacks[0].dots[0].tick, 35 * 1.55 ** 2); near(no.modes[0].avg, 100);
});

test('melee: ataque pesado (wiki Melee)', () => {
  // «222 × (1 + 1.2) × (1 + 0.9) × 6 × 7 = 38,974.32» en la Paracesis: Pressure Point (120 %), un elemento de 90 % y combo 7x
  const r = calc('Paracesis', ['Pressure Point', 'North Wind'], {}, { on: { combo: 7 } }), h = r.attacks.find(a => a.kind === 'heavy'); near(h.total, 38974.32, 38974 * .012);
  // El combo no toca el golpe normal
  assert.equal(r.attacks[0].total, calc('Paracesis', ['Pressure Point', 'North Wind']).attacks[0].total);
  // Reaper Prime: estado cortante de «[200 × 2.2 × 1.3] × 6 × 5 × 1.3 × 0.35 × 6 = 46,846.8» (Pressure Point, facción 1.3, combo 5x)
  const [it, d] = fakeGun({ slash: 200 }, { a: { sc: 1 }, comboDuration: 5, heavy: 1200 }, { c: 'melee', t: 'Melee' });
  near(onFake([it, d], ['Pressure Point', 'Smite Grineer'], {}, { on: { combo: 5, faction: 'grineer' } }).attacks.at(-1).dots[0].total, 46846.8, .1);
  // datos: Fragor 200 × 6 y Nikana 142 × 5 (wiki Melee: 1,200 y 710)
  near(D.stats.weapons[item('Fragor').u].heavy, 1200); near(D.stats.weapons[item('Nikana').u].heavy, 710);
  // Killing Blow suma con Pressure Point; el crítico de True Steel vale el doble en el pesado (texto del mod)
  const k = onFake([it, d], ['Pressure Point', 'Killing Blow']); near(k.attacks.at(-1).total, 200 * (1 + 1.2 + 1.2) * 6); near(k.attacks[0].total, 440);
  // Condition Overload suma con Pressure Point en el golpe directo (wiki Condition Overload (Mechanic))
  near(onFake([it, d], ['Pressure Point', 'Condition Overload'], {}, { on: { statuses: 3 } }).attacks[0].total, 200 * (1 + 1.2 + 2.4));
});

test('Melee Doughty y Melee Retaliation (sus páginas en la wiki)', () => {
  // Destreza Prime: 119/312.8 … × 20 % × (1 + 0.4 + 0.4 × 11) … = +9.7. Aquí la misma cuenta con números de un arma sencilla:
  const do_ = arc('Melee Doughty'), f = fakeGun({ puncture: 100 }, { a: { cm: 2, sc: .3 }, comboDuration: 5 }, { c: 'melee', t: 'Melee' });
  near(onFake(f, [], { arcanes: [do_] }).stats.critDamage.final, s.critMultQuant(2) + 3);   // 100 % perforante × 30 % ÷ 10 % = 3
  // 700 de escudo: 30 % × ⌊700/200⌋ = 90 %
  const re = arc('Melee Retaliation'), frame = { ok: true, stats: { shield: { final: 700 }, armor: { final: 0 }, energy: { final: 0 } }, gives: [] };
  near(onFake(f, [], { arcanes: [re], cond: { [re.u]: true } }, { frame }).stats.damage.final, 190); assert.ok(onFake(f, [], { arcanes: [re] }).out.some(x => x.why === s.TXT.outOther));
});

test('mods que bloquean: Acuity y Cannonade (wiki Primary Acuity y Fire Rate)', () => {
  const a = onFake(fakeGun({ puncture: 100 }), ['Primary Acuity', 'Split Chamber']); assert.equal(a.stats.multishot.final, 1); assert.ok(a.out.some(x => x.n === 'Split Chamber' && x.why === s.TXT.outLock));
  near(a.extras.find(x => x.k === 'weakPointDamage').final, 3.5);
  assert.equal(onFake(fakeGun({ puncture: 100 }, { trigger: 'Semi' }), ['Semi-Rifle Cannonade', 'Speed Trigger']).stats.fireRate.final, 1);
  assert.equal(onFake(fakeGun({ puncture: 100 }, { trigger: 'Semi', fireRate: 8 }), ['Speed Trigger']).stats.fireRate.final, 10);   // «Semi-Auto weapons are capped at 10»
});

test('Riven propio: valores, rango y orden de elementos', () => {
  const riven = (pos, neg = null, rank = 8) => ({ r1: { weapon: 'x', name: 'Prueba', pol: 'madurai', rank, pos, neg } }), k = (k, v) => ({ k, v }), f = fakeGun({ puncture: 100 }, { a: { cc: .2, cm: 2 } });
  const r = onFake(f, ['riven'], { rivens: riven([k('critical_chance', 150), k('multishot', 90)], k('zoom', -20)) }); near(r.stats.critChance.final, .5); near(r.stats.multishot.final, 1.9); assert.equal(r.stats.multishot.parts[0].n, 'Prueba');
  near(onFake(f, ['riven:0'], { rivens: riven([k('critical_chance', 90)]) }).stats.critChance.final, .2 * 1.1);   // datos: a rango 0 da una novena parte
  // El último elemento de la carta va primero (wiki Damage): calor, frío → frío, calor; con toxina detrás, explosión + toxina
  assert.deepEqual(s.rivenEffects(riven([k('heat_damage', 90), k('cold_damage', 90)]).r1, 'rifle', D).map(e => e.k), ['cold', 'heat']);
  // Sirve igual con el nombre interno y en facciones se escribe x1.45
  const fac = s.rivenEffects({ pos: [k('damage_vs_grineer', 1.45)], neg: k('recoil', 30) }, 'rifle', D); near(fac[0].v, .45); assert.ok(fac[1].v > 0, 'el retroceso malo sube'); assert.ok(s.rivenEffects({ pos: [k('recoil', 30)] }, 'rifle', D)[0].v < 0);
  assert.equal(s.rivenEffects({ pos: [k('WeaponCritChanceMod', 100)] }, 'rifle', D)[0].k, 'critChance'); assert.equal(s.rivenEffects({ pos: [k('nada', 100)] }, 'rifle', D)[0].k, null);
  assert.ok(onFake(f, ['riven']).out[0].why === s.TXT.outUnknown);   // Riven que ya no existe
  for (const [ty, { attributes }] of Object.entries(raw.rivens.types)) for (const a of attributes) assert.ok(s.rivenEffects({ pos: [k(a.slug, 50)] }, ty, D)[0].k, `${ty}: ${a.slug}`);
});

test('Warframe: rango, mods, Umbral y salud efectiva', () => {
  const rh = item('Rhino'), st = D.stats.frames[rh.u], r = calc('Rhino', ['Vitality', 'Steel Fiber']); assert.equal(r.stats.health.base, st.r30.health); near(r.stats.health.final, st.r30.health * 2); near(r.stats.armor.final, st.armor * 2);
  assert.equal(calc('Rhino', [], { level: 0 }).stats.health.final, st.health); assert.equal(calc('Rhino', [], { level: 15 }).notes[0], s.TXT.nRank);
  near(r.ehp.health, r.stats.health.final * (r.stats.armor.final + 300) / 300, .01); near(r.ehp.shield, r.stats.shield.final * 2);
  // wiki Umbral Set: con 2, Vitality y Fiber +30 % e Intensify +25 %; con 3, +80 % y +75 %
  const two = calc('Rhino', ['Umbral Vitality', 'Umbral Intensify']), three = calc('Rhino', ['Umbral Vitality', 'Umbral Intensify', 'Umbral Fiber']);
  near(calc('Rhino', ['Umbral Intensify']).stats.strength.final, 1.44); near(two.stats.strength.final, 1 + .44 * 1.25); near(three.stats.strength.final, 1.77); near(three.stats.health.final, st.r30.health * 2.8); near(three.stats.armor.final, st.armor * 2.8);
  assert.ok(three.out.some(x => /Tau Resistance/.test(x.text)));   // la segunda línea no se suma y se dice
  // Eficiencia: tope 175 %; Blind Rage la baja
  const ef = calc('Rhino', ['Fleeting Expertise', 'Streamline']).stats; assert.equal(ef.efficiency.final, 1.75); near(ef.efficiency.raw, 1.9); near(ef.duration.final, .4);
  const br = calc('Rhino', ['Blind Rage', 'Transient Fortitude']).stats; near(br.strength.final, 1 + .99 + .55); near(br.efficiency.final, .45); near(br.duration.final, .725); assert.equal(br.strength.parts.length, 2);
  // Cambios fijos y multiplicadores del texto
  near(calc('Rhino', ['Catalyzing Shields']).stats.shield.final, st.r30.shield * .2); near(calc('Rhino', ['Adrenaline Boost']).stats.energy.final, st.r30.energy * 1.5);
  assert.equal(calc('Rhino', ['Precision Intensify']).stats.strength.final, 1); near(calc('Rhino', ['Precision Intensify']).extras[0].final, .9);
});

test('auras propias y Coaction Drift (wiki Coaction Drift/Aura Table: 1.15²)', () => {
  const rh = item('Rhino'), h = D.stats.frames[rh.u].r30.health; near(calc('Rhino', ['Physique', 'Vitality']).stats.health.final, h * 2.2); near(calc('Rhino', ['Physique', 'Coaction Drift']).stats.health.final, h * (1 + .2 * 1.15 ** 2), .01); near(calc('Rhino', ['Power Donation', 'Coaction Drift']).stats.strength.final, .7);
  const with_ = (a, w, mods = []) => calc(w, mods, {}, { frame: calc('Rhino', [a]) });
  near(with_('Steel Charge', 'Skana', ['Pressure Point']).stats.damage.parts.reduce((n, x) => n + x.v, 0), 1.8); near(with_('Shotgun Amp', 'Hek').stats.damage.parts[0].v, .18); assert.equal(with_('Rifle Amp', 'Hek').stats.damage.parts.length, 0); assert.equal(with_('Rifle Amp', 'Braton').stats.damage.parts.length, 1); assert.equal(with_('Dead Eye', 'Braton').stats.damage.parts.length, 0);
});

test('fragmentos (wiki Archon Shard)', () => {
  const sh = (id, opt, tau = false) => ({ id, opt, tau }), st = D.stats.frames[item('Rhino').u].r30, go = (shards, n = 'Rhino', mods = [], extra) => calc(n, mods, { shards, ...extra });
  const r = go([sh('crimson', 'strength'), sh('crimson', 'strength', true), sh('azure', 'health', true), null, sh('azure', 'armor')], 'Rhino', ['Vitality']); near(r.stats.strength.final, 1.25); near(r.stats.health.final, st.health * 2 + 225); near(r.stats.armor.final, st.armor + 150);
  near(go([sh('crimson', 3)]).stats.strength.final, 1.1);   // opt también puede ser su número
  assert.equal(go([sh('azure', 'shield')], 'Inaros').out[0].why, s.TXT.outNot); assert.equal(go([sh('amber', 'healthOrb')]).out[0].why, s.TXT.outShard); assert.equal(go([sh('rosa', 'x')]).out[0].why, s.TXT.outUnknown);
  assert.equal(go(Array(9).fill(sh('crimson', 'strength'))).stats.strength.final, 1.5);   // solo cinco huecos
  // «a Tauforged and a normal shard … +2.5% per kill … maximum of 125%»
  const id = 'shard:topaz:heatCrit', fr = go([sh('topaz', 'heatCrit', true), sh('topaz', 'heatCrit')]), lex = o => calc('Lex', [], {}, { frame: fr, on: o }).stats.critChance.final;
  near(lex({}), .2); near(lex({ [id]: 1 }), .2 * 1.025); near(lex({ [id]: true }), .2 * 2.25);
  // Violeta: se duplica con más de 500 de energía máxima («you must have 501 or more»)
  const cd = f => f.gives.find(e => e.k === 'critDamage').v; near(cd(go([sh('violet', 'meleeCritEnergy')])), .25); near(cd(go([sh('violet', 'meleeCritEnergy'), sh('azure', 'energy')], 'Rhino', ['Primed Flow', 'Adrenaline Boost'])), .5);
  // Violeta y carmesí: 30 % + 10 % por cada fragmento carmesí, azur o violeta
  near(go([sh('violet', 'primaryElectric'), sh('crimson', 'strength'), sh('amber', 'parkour')]).gives[0].v, .5);
  for (const [k, x] of Object.entries(raw.shards.colors)) { assert.deepEqual(x.opts, x.fx.map(f => f.id), k); for (const f of x.fx) if (f.id !== 'blastHealth') near(f.tau, f.v * 1.5, 1e-9, k + f.id); }
  assert.equal(raw.shards.slots, 5);
});

test('arcanos de Warframe (sus páginas en la wiki)', () => {
  const go = (n, mods = [], cond = {}, w = 'Rhino') => calc(w, mods, { arcanes: [arc(n)], cond }), st = D.stats.frames[item('Rhino').u].r30, u = n => arc(n).u;
  // Bellicose: 0.024 % por punto de salud; Molt Augmented: 0.24 % × 250 = 60 %; Battery: 0.30 por punto de armadura
  const b = go('Arcane Bellicose', ['Vitality']); near(b.stats.strength.final, 1 + Math.round(b.stats.health.final * .024) / 100); near(go('Arcane Battery').stats.energy.final, st.energy + st.armor * .3, .01);
  near(go('Molt Augmented').stats.strength.final, 1); near(go('Molt Augmented', [], { [u('Molt Augmented')]: true }).stats.strength.final, 1.6); near(go('Molt Augmented', [], { [u('Molt Augmented')]: 100 }).stats.strength.final, 1.24);
  near(go('Arcane Guardian', ['Steel Fiber'], { [u('Arcane Guardian')]: true }).stats.armor.final, st.armor * 2 + 900); near(go('Arcane Blessing', [], { [u('Arcane Blessing')]: true }).stats.health.final, st.health + 1200);
  assert.equal(go('Arcane Persistence').stats.shield.final, 0); assert.equal(go('Arcane Expertise').out[0].why, s.TXT.outFormula);
  // Crepuscular: 30 % de fuerza y +3x crítico en cualquier arma, solo invisible
  const cr = go('Arcane Crepuscular', [], { [u('Arcane Crepuscular')]: true }); near(cr.stats.strength.final, 1.3); near(calc('Braton', [], {}, { frame: cr }).stats.critDamage.final, s.critMultQuant(1.6) + 3); near(calc('Braton', [], {}, { frame: go('Arcane Crepuscular') }).stats.critDamage.final, s.critMultQuant(1.6));
});

test('arcanos de arma: Merciless suma con Serration (wiki Primary Merciless)', () => {
  const a = arc('Primary Merciless'), go = cond => calc('Braton', ['Serration'], { arcanes: [a], cond }); near(go({}).stats.damage.parts.length, 1); near(go({}).stats.reload.final, 2 / 1.3);
  const full = go({ [a.u]: true }); assert.equal(full.conditions[0].max, 12); near(full.stats.damage.parts.find(x => x.stacks === 12).v, 3.6); near(calc('Braton', [], { arcanes: [{ ...a, rank: 0 }], cond: { [a.u]: true } }).stats.damage.parts[0].v, .6);
});

test('Helminth: valores a la fuerza, duración y alcance de la build', () => {
  // wiki Roar: 50 % y 30 s, 25 m; con Helminth 30 %. wiki Eclipse: reducción con tope de 90 %, 75 % con Helminth
  const own = calc('Rhino', ['Intensify', 'Stretch']).abilities[2]; assert.equal(own.n, 'Roar'); near(own.vals[0].v, 65); near(own.vals[2].v, 25 * 1.45); assert.equal(own.sub, false);
  const roar = calc('Excalibur', ['Intensify', 'Streamline'], { helminth: { ability: 'Roar', slot: 0 } }).abilities[0]; assert.equal(roar.over, 'Slash Dash'); near(roar.vals[0].v, 39); near(roar.energy.v, 75 * .7); assert.equal(roar.buff, true);
  const ecl = calc('Excalibur', ['Blind Rage'], { helminth: { ability: 'Eclipse', slot: 1 } }).abilities[1]; assert.equal(ecl.vals[1].v, 75); near(calc('Mirage', ['Blind Rage']).abilities[2].vals[1].v, 90);
  const none = calc('Excalibur').abilities[0]; assert.equal(none.vals, null); assert.equal(none.note, s.TXT.nAbility);
  const H = raw.helminth, all = new Set(Object.values(raw.abilities.frames).flatMap(f => f.abilities.map(a => a.n.toLowerCase())));
  assert.equal(H.abilities.length, 80); assert.equal(H.abilities.filter(a => !a.w).length, 13); assert.deepEqual(H.abilities.filter(a => a.buff).map(a => a.n).sort(), ['Eclipse', 'Roar', "Xata's Whisper"]);
  for (const a of H.abilities) { if (a.w) assert.ok(all.has(a.n.toLowerCase()), a.n); for (const v of a.vals) assert.ok('sdrc'.includes(v.k) && v.v > 0 && v.n && v.en, a.n); }
  for (const a of H.abilities) for (const k of ['note', 'own', 'miss']) assert.equal(!a[k], !a[k + 'En'], `${a.n} ${k} sin inglés`);
});

test('Helminth: costo integrado, valores que crecen distinto y lo que falta (wiki)', () => {
  const put = (n, ability, mods = [], slot = 0) => calc(n, mods, { helminth: { ability, slot } }).abilities[slot], own = (n, a) => calc(n).abilities.find(o => o.n === a), val = (a, re) => a.vals.find(v => re.test(v.en))?.v;
  // wiki Pillage: 150 de escudo en Hildryn, 50 de energía integrada; en Hildryn lo integrado cuesta 10 veces en escudo y en Lavos espera 10 s
  assert.deepEqual(put('Rhino Prime', 'Pillage', ['Overextended'], 2).energy, { base: 50, v: 50 }); assert.deepEqual(own('Hildryn', 'Pillage').energy, { base: 150, v: 150, shield: true });
  assert.deepEqual(put('Hildryn', 'Gloom').energy, { base: 500, v: 500, shield: true }); const lav = put('Lavos', 'Gloom'); assert.deepEqual([lav.energy, lav.cool], [null, 10]);
  near(put('Rhino Prime', 'Pillage', ['Stretch'], 2).vals.find(v => v.by === 'r').v, 8 * 1.45);
  // wiki Nourish: integrada, 1 + 0.6 × fuerza; no 1.6 × fuerza
  near(put('Excalibur', 'Nourish', ['Intensify']).vals[0].v, 1 + .6 * 1.3); assert.match(own('Grendel', 'Nourish').note, /estimación/);
  // wiki Thermal Sunder integrada: 450 de frío y 900 de calor; su estado no tiene dato y se dice
  const th = put('Excalibur', 'Thermal Sunder', ['Intensify']); assert.deepEqual(th.vals.slice(0, 2).map(v => v.v), [585, 1170]); assert.ok(th.miss && th.missEn);
  const rr = put('Excalibur', 'Rest & Rage', ['Intensify']); assert.deepEqual(rr.vals.slice(0, 2).map(v => v.v), [65, 26]);
  // wiki Gloom: 0.75 de energía por segundo y enemigo, entre eficiencia y duración
  near(put('Excalibur', 'Gloom', ['Continuity']).vals.find(v => v.by === 'c').v, .75 / 1.3);
});

test('daño por cada estado: multiplica, se suma o no cuenta según el ataque (wiki Condition Overload, Attack Catalog)', () => {
  const sav = mod('Galvanized Savvy').u, r = calc('Tenet Arca Plasmor', ['Primed Point Blank', 'Galvanized Savvy'], { cond: { [sav]: 2, statuses: 3 } });
  near(r.attacks[0].total, 760 * 2.65 * 3.4, 2); assert.ok(r.notes.includes(s.TXT.nMulti)); assert.deepEqual(r.stats.damage.parts.map(p => p.how), ['pct', 'mult']);
  const apt = mod('Galvanized Aptitude').u, go = n => calc(n, ['Serration', 'Galvanized Aptitude'], { cond: { [apt]: 2, statuses: 2 } }), one = go('Braton'), w = D.stats.weapons[item('Braton').u];
  near(one.stats.damage.final, w.total * (1 + 1.65 + 1.6), 4); assert.ok(!one.notes.includes(s.TXT.nMulti));   // lo que no está en la tabla se suma
  const bow = go('Paris'), shot = D.stats.weapons[item('Paris').u].attacks.find(a => a.n === 'Charged Shot'), base = Object.values(shot.d).reduce((a, b) => a + b, 0); near(bow.attacks.find(a => a.n === 'Charged Shot').total, base * (1 + 1.65 + .8), base * .12); assert.ok(bow.notes.includes(s.TXT.nPart));
  // cada nombre de la tabla existe en nuestros datos: un ataque renombrado no se pierde en silencio
  const by = new Map(raw.catalog.items.map(i => [i.en || i.n, raw.stats.weapons[i.u]]).filter(x => x[1]));
  for (const [n, l] of [...Object.entries(s.CO_MULT).map(([n, x]) => [n, x.split('|')]), ...Object.entries(s.CO_PART).map(([n, x]) => [n, Object.keys(x)])]) if (by.has(n)) for (const a of l) assert.ok(by.get(n).attacks.some(o => o.n === a), `${n}: ${a}`);
});

test('mods: cada renglón cuenta o se dice que no; acertar y eliminar son dos interruptores', () => {
  const out = (w, m) => calc(w, [m]).out.filter(o => o.n === m || o.u === mod(m).u).map(o => o.text).join('\n');
  assert.match(out('Lato', 'Bright Purity') || out('Skana', 'Bright Purity'), /Purity/); assert.match(out('Nikana', 'Blade Of Truth'), /Truth/); assert.match(out('Penta', 'Static Alacrity'), /Blast Radius/); assert.match(out('Furax', 'Amalgam Furax Body Count'), /Melee kills/);
  assert.equal(out('Braton', 'Amalgam Serration'), '+25% Sprint Speed', 'el daño sí entró y no se repite');
  assert.ok(calc('Vectis', ['Harkonar Scope']).extras.some(e => e.k === 'comboDuration' && e.final === 12));
  const g = mod('Galvanized Scope').u, list = calc('Braton', ['Galvanized Scope']).conditions; assert.equal(list.length, 2); assert.deepEqual(list.map(x => [x.when, x.max, x.fx.map(f => f.v)]), [[s.TXT.wWeakAim, 1, [1.2]], [s.TXT.wWeakKillAim, 5, [.4]]]); assert.equal(list[1].id, g, 'el de las acumulaciones conserva el nombre de siempre');
  const w = D.stats.weapons[item('Braton').u], cc = on => calc('Braton', ['Galvanized Scope'], { cond: on }).stats.critChance.final; near(cc({ [list[0].id]: true }), w.critChance * 2.2); near(cc({ [g]: 5 }), w.critChance * 3);
  const sp = mod('Split Flights').u, f = calc('Paris', ['Split Flights'], { cond: { [sp]: 4 } }); near(f.stats.multishot.final, 5); assert.ok(f.stats.multishot.parts[0].est, 'su total no está publicado: es una estimación');
});

test('el alcance de un cuerpo a cuerpo no baja de 0', () => {
  const rivens = { r1: { name: 'r', rank: 8, pos: [], neg: { k: 'range', v: 1.7 } } }; assert.equal(calc('Xoris', ['riven'], { rivens }).stats.range.final, 0);
});

test('Maglev y Quick Thinking con los valores de la wiki', () => {
  // wiki Maglev: rango 5, costo 11, +30 % / −30 %. wiki Quick Thinking: rango 5, costo 15, 240 %
  const m = mod('Maglev'), q = mod('Quick Thinking'); assert.deepEqual([m.r, m.d + m.r, q.r, q.d + q.r], [5, 11, 5, 15]); assert.match(q.st, /240%/); assert.match(m.st, /30%/);
  const e = calc('Rhino', ['Maglev']).extras; near(e.find(x => x.k === 'slide').final, .3); near(e.find(x => x.k === 'friction').final, -.3); near(calc('Rhino', ['Maglev:2']).extras[0].final, .15);
  assert.ok(calc('Rhino', ['Quick Thinking']).out.some(x => /240%/.test(x.text)));
});

test('modos: carga, arco, explosión y lo que no se sabe', () => {
  const bow = calc('Paris Prime'); near(bow.modes[bow.main].rate, 1 / (.5 + .7)); assert.equal(bow.modes[bow.main].n, 'Charged Shot'); near(calc('Paris Prime', ['Shred']).modes[bow.main].rate, 1 / (.5 / 1.6 + .7), 1e-3);   // el doble en arcos
  const op = calc('Opticor'); near(op.modes[0].rate, 1 / 3); assert.equal(op.modes[0].attacks.length, 2); near(op.modes[0].avg, op.attacks[0].avg + op.attacks[1].avg); near(calc('Lanka').modes[1].rate, 1);
  const st = calc('Strun Wraith'); assert.equal(st.modes[0].est, false); assert.ok(st.modes[1].est && st.notes.includes(s.TXT.nPellets));
  const kb = calc('Kuva Bramma'); assert.deepEqual(kb.modes[0].attacks.map(i => kb.attacks[i].n), ['Charged Shot', 'Radial Attack']); assert.equal(kb.modes[0].label, 'Disparo cargado');
  // datos: en la Acceltra Prime el total suma el golpe (44) y la explosión (53): no se cuenta dos veces
  const ac = calc('Acceltra Prime'); near(ac.stats.damage.base, 44, .1); assert.equal(ac.modes[0].attacks.length, 2);
});

test('lo que no se calcula se dice, y nada truena', () => {
  const r = calc('Braton', ['Hunter Munitions', 'Serration']); assert.deepEqual(r.out.map(x => [x.n, x.why]), [['Hunter Munitions', s.TXT.outText], ['Hunter', s.TXT.outText]]);
  assert.ok(calc('Skana', ['Sword Alone']).out[0].why === s.TXT.outOther); assert.equal(s.buildStats({ slots: [] }, { u: 'nada', n: 'nada' }, D).ok, false);
  assert.ok(calc('Braton', [], { slots: [{ kind: 'mod', mod: '/no/existe', rank: null }] }).out[0].why === s.TXT.outUnknown);
  // Todos los objetos, con cada mod que les entra, todo prendido: números de verdad y cada mod en los números o en la lista de fuera
  const ES = new Set(Object.values(s.TXT)), seen = new Set(), all = new Proxy({}, { get: () => true, ownKeys: () => [], has: () => true }); let n = 0, silent = [];
  for (const it of catalog.items) {
    const mods = catalog.mods.filter(m => c.fits(m, it, m.cn === 'AURA' ? 'aura' : m.ty === 'Stance Mod' ? 'stance' : 'mod')), pack = seen.has(it.c + it.t) ? mods.slice(0, 0) : mods; seen.add(it.c + it.t);
    for (const list of [[], ...pack.map(m => [m])]) {
      const b = { u: it.u, slots: list.map(m => ({ kind: 'mod', mod: m.u, rank: null })), cond: Object.fromEntries(list.map(m => [m.u, true])) }, x = s.buildStats(b, it, D, { on: { combo: 12, statuses: 3 } }); n++;
      if (!x.ok) { assert.equal(x.why, s.TXT.noStats); continue; }
      for (const v of Object.values(x.stats)) assert.ok(Number.isFinite(v.final) && Number.isFinite(v.base) && ES.has(v.label), `${it.n} ${list[0]?.n} ${v.k}`);
      for (const m of x.modes || []) assert.ok(Number.isFinite(m.avg) && (m.burst === null || Number.isFinite(m.burst) && Number.isFinite(m.sustained)), it.n);
      for (const o of x.out) assert.ok(ES.has(o.why)); for (const k of x.conditions) assert.ok(ES.has(k.when) && k.fx.every(f => f.label), list[0]?.n); for (const e of x.extras) assert.ok(ES.has(e.label), `${e.k} de ${list[0]?.n}`);
      if (list.length) { const u = list[0].u, used = [...Object.values(x.stats), ...x.extras, ...(x.elements || [])].some(v => v.parts.some(p => p.u === u)) || x.gives?.some(g => g.src.u === u) || x.out.some(o => o.u === u) || x.conditions.some(k => k.u === u); if (!used) silent.push(`${it.n}: ${list[0].n}`); }
    }
  }
  assert.ok(n > 2000, n); assert.deepEqual(silent.filter(x => !/Coaction Drift/.test(x)), []);
});

test('todos los arcanos: su efecto sale o se lista; ninguna condición sin texto', () => {
  const ES = new Set(Object.values(s.TXT)), fr = item('Rhino'), known = [];
  for (const a of raw.arcanes.arcanes) {
    const it = { Primary: 'Braton', Secondary: 'Lex', Melee: 'Skana', Bow: 'Paris Prime', Shotgun: 'Hek' }[a.type.split(' ')[0]] || 'Rhino', frame = s.frameStats(build(fr), fr, D), x = calc(it, [], { arcanes: [{ u: a.u, rank: null }] }, { frame });
    const cond = [...x.conditions, ...(x.gives || []).filter(g => g.cond).map(g => ({ id: g.src.u, when: s.TXT[g.when], fx: [{ v: g.v }] }))]; for (const k of cond) { assert.ok(ES.has(k.when), a.n); assert.ok(k.fx.every(f => Number.isFinite(f.v) && f.v !== 0), a.n); }
    if (cond.length) known.push(a.n); else assert.ok(x.out.some(o => o.u === a.u) || Object.values(x.stats).some(v => v.parts.some(p => p.u === a.u)) || a.n === 'Primary Bulwark', a.n + ' no aparece en ningún lado');
  }
  assert.ok(known.length >= 45, `${known.length} arcanos con condición`);
});

test('textos: todo tiene traducción y el resumen sirve para compartir', () => {
  for (const [k, t] of Object.entries(s.TXT)) assert.ok(s.TXT_EN[t], 'sin inglés: ' + k); assert.equal(new Set(Object.values(s.TXT)).size >= Object.keys(s.TXT).length - 1, true);
  const g = s.summary(calc('Braton')); assert.ok(g.every(x => s.TXT_EN[x.label] && Number.isFinite(x.v)), JSON.stringify(g)); assert.equal(g.find(x => x.k === 'reload').lower, true); assert.ok(s.summary(calc('Rhino')).some(x => x.k === 'ehp')); assert.deepEqual(s.summary({ ok: false }), []);
});

test('no cambia lo que recibe', () => {
  const it = item('Braton'), b = build(it, ['Serration', 'Shred', 'Hellfire']), copy = JSON.stringify(b), before = JSON.stringify(D.mods[mod('Shred').u]), one = s.weaponStats(b, it, D), two = s.weaponStats(b, it, D);
  assert.equal(JSON.stringify(b), copy); assert.equal(JSON.stringify(D.mods[mod('Shred').u]), before); assert.deepEqual(one, two);
});
