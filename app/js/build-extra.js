// Lo que se ve de una build completa: arcanos, fragmentos de Archon, Helminth, Rivens propios y el panel de estadísticas.
// Solo arma texto para innerHTML y revisa el Riven que escribes: sin estado, sin guardar nada y con pruebas.
// Los números los hace build-stats.js. Lo que viene del juego o de ti lleva data-no-tr y va escapado.
import { icon, polIcon, dmgIcon, rarity, rarityKey } from './icons.js';
import { IMG, esc, vh, pips } from './build-card.js';
import { TXT, TXT_EN, rivenEffects, abilityPrice } from './build-stats.js';

/* ---------- números ---------- */
let LOC = 'es-MX', GAP = '\u00a0';
export function useLocale(loc) { LOC = loc; GAP = loc.startsWith('en') ? '' : '\u00a0'; }
const plainNum = (v, d) => { const a = Math.abs(v); return a.toLocaleString(LOC, { maximumFractionDigits: d ?? (a >= 100 ? 0 : a >= 10 ? 1 : 2) }); };
/** Un número con su unidad: % (viene en fracción), x (multiplicador), s, m o n. sign: con su + o −. */
export function fmt(v, unit = 'n', sign = false) {
  if (v == null || !Number.isFinite(v)) return '—';
  const s = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  if (unit === '%') return `${s}${plainNum(v * 100, 1)}${GAP}%`;
  if (unit === 'x') return `${s}${plainNum(v, 2)}×`;
  return `${s}${plainNum(v)}${unit === 's' || unit === 'm' ? '\u00a0' + unit : ''}`;
}
const LOWER = new Set(['reload', 'windUp', 'recoil', 'shieldRechargeDelay', 'friction']);
const MODE = [['sustained', 'Daño por segundo con recargas'], ['burst', 'Daño por segundo'], ['avg', 'Daño medio por disparo'], ['procsPerSecond', 'Estados por segundo']];
/** Todos los números de un resultado en una sola lista, cada uno con su llave: sirve para pintar, comparar y buscar qué cambió. */
export function numbers(r, mode = r?.main) {
  if (!r?.ok) return [];
  const row = (pre, s) => ({ k: pre + s.k, label: s.label, v: s.final, base: s.base, unit: s.unit, parts: s.parts, lower: LOWER.has(s.k) }), out = [], m = r.modes?.[mode];
  if (r.ehp) out.push({ k: 'ehp', label: 'Salud efectiva', v: r.ehp.total, unit: 'n', parts: [] });
  if (m) for (const [k, label] of MODE) if (m[k] != null && !(k === 'burst' && m.burst === m.sustained)) out.push({ k: 'm:' + k, label: k === 'sustained' && m.burst === m.sustained ? 'Daño por segundo' : k === 'avg' && r.kind === 'melee' ? 'Daño medio por golpe' : label, v: m[k], unit: 'n', parts: [], est: m.est && k !== 'procsPerSecond' });
  out.push(...Object.values(r.stats).map(s => row('s:', s)), ...(r.extras || []).map(s => row('x:', s)));
  for (const j of m?.attacks || []) for (const t of r.attacks[j].types) out.push({ k: `t:${j}:${t.t}`, label: t.label, v: t.v, unit: 'n', parts: [] });
  return out;
}
/** Qué cambió de a a b: [{ k, label, unit, a, b, d, better }]. Lo que falta en uno de los dos cuenta como 0. */
export function diffs(a, b, mode) {
  const A = new Map(numbers(a, mode).map(x => [x.k, x])), B = new Map(numbers(b, mode).map(x => [x.k, x]));
  return [...new Set([...B.keys(), ...A.keys()])].flatMap(k => {
    const p = A.get(k), q = B.get(k), x = q || p, d = (q?.v ?? 0) - (p?.v ?? 0);
    return Math.abs(d) < 1e-6 || fmt(p?.v ?? 0, x.unit) === fmt(q?.v ?? 0, x.unit) ? [] : [{ k, label: x.label, unit: x.unit, a: p?.v ?? 0, b: q?.v ?? 0, d, better: d > 0 !== !!x.lower }];
  });
}
/** Un cambio: palomita o tache dice si conviene, la flecha si sube o baja. El color solo acompaña: en algún tema los dos se parecen. */
export const changeHtml = (good, up, text) => `<span class="st-chg" data-good="${good}">${icon(good ? 'check' : 'close')}${icon(up ? 'up' : 'down')}${vh(good ? 'mejora' : 'empeora')}<span data-no-tr>${esc(text)}</span></span>`;
export const deltaHtml = x => (x ? changeHtml(x.better, x.d > 0, fmt(x.d, x.unit, true)) : '');
/** Los cambios más importantes, para la carta grande. */
export const diffList = (list, max = 5) => (list.length ? `<ul class="st-diff">${list.filter(x => !x.k.startsWith('t:')).slice(0, max).map(x => `<li><span>${esc(x.label)}</span>${deltaHtml(x)}</li>`).join('')}</ul>` : '');

/* ---------- resumen: los números clave siempre a la vista ---------- */
const KEY = { frame: [['ehp', 'Aguante'], ['s:energy', 'Energía'], ['s:strength', 'Fuerza'], ['s:duration', 'Duración'], ['s:abilityRange', 'Alcance'], ['s:efficiency', 'Eficiencia']],
  gun: [['m:sustained', 'Daño/s'], ['m:avg', 'Por disparo'], ['m:procsPerSecond', 'Estados/s'], ['s:critChance', 'Crítico'], ['s:critDamage', 'Mult. crítico'], ['s:statusChance', 'Estado']],
  melee: [['m:sustained', 'Daño/s'], ['m:avg', 'Por golpe'], ['s:attackSpeed', 'Velocidad'], ['s:critChance', 'Crítico'], ['s:critDamage', 'Mult. crítico'], ['s:statusChance', 'Estado']] };
/** Los números clave: [{ k, label, value, est }], para la tira y para compartir. est: hay que decir que es una estimación. */
export function keyNumbers(r, mode) {
  const by = new Map(numbers(r, mode).map(x => [x.k, x]));
  return (KEY[r?.kind] || []).filter(([k]) => by.has(k)).map(([k, label]) => ({ k, label, value: fmt(by.get(k).v, by.get(k).unit), est: !!by.get(k).est }));
}
export function stripHtml(r, mode) {
  return keyNumbers(r, mode).map(x => `<span class="ss" data-k="${x.k}"><small>${x.label}</small><b data-no-tr>${x.est ? '≈\u00a0' : ''}${esc(x.value)}</b>${x.est ? vh('estimación') : ''}<span class="st-d"></span></span>`).join('');
}

/* ---------- panel de estadísticas ---------- */
const partValue = (p, s) => (p.how === 'mult' ? '×' + plainNum(p.v) : p.how === 'pct' ? fmt(p.v, '%', true) : fmt(p.v, s.unit, true));
function rowHtml(s, open) {
  const inside = `<span class="st-l">${esc(s.label)}${s.est ? ' <em>estimación</em>' : ''}</span><b class="st-v" data-no-tr>${esc(fmt(s.v, s.unit))}</b>${s.base !== undefined && !s.k.startsWith('x:') ? `<small class="st-base"><span>Base</span> <span data-no-tr>${esc(fmt(s.base, s.unit))}</span></small>` : '<small class="st-base"></small>'}<span class="st-d"></span>`;
  if (!s.parts?.length) return `<li class="st-row" data-k="${esc(s.k)}"><div class="st-b">${inside}</div></li>`;
  const on = open.has(s.k);
  return `<li class="st-row" data-k="${esc(s.k)}"><button class="st-b" type="button" data-st="${esc(s.k)}" data-fk="st:${esc(s.k)}" aria-expanded="${on}">${inside}${icon('down')}</button>${on ? `<ul class="st-parts">${s.parts.map(p => `<li><span data-no-tr>${esc(p.n)}</span>${p.stacks ? ` <small data-no-tr>×${p.stacks}</small>` : ''}${p.est ? ' <em>estimación</em>' : ''}<b data-no-tr>${esc(partValue(p, s))}</b></li>`).join('')}</ul>` : ''}</li>`;
}
const block = (title, body, cls = '') => (body ? `<section class="st-sec ${cls}"><h3>${title}</h3>${body}</section>` : '');
const opt = (v, n, on, no = '') => `<option value="${esc(v)}"${String(v) === String(on ?? '') ? ' selected' : ''}${no}>${esc(n)}</option>`;
/** Daño por tipo: icono, nombre, número y barra. top: el más alto de lo que se ve, para que las barras se comparen. */
function attackHtml(a, j, top) {
  return `<div class="st-atk"><p><b>${esc(a.label)}</b><span data-no-tr>${esc(fmt(a.total))}</span></p>
    <p class="st-mini"><span>Crítico</span> <b data-no-tr>${esc(fmt(a.critChance, '%'))}</b> <b data-no-tr>${esc(fmt(a.critMult, 'x'))}</b> · <span>Estado</span> <b data-no-tr>${esc(fmt(a.statusChance, '%'))}</b>${a.multishot !== 1 ? ` · <span>Multidisparo</span> <b data-no-tr>${esc(fmt(a.multishot))}</b>` : ''}</p>
    <ul class="st-types">${a.types.map(t => `<li data-dmg="${esc(t.t)}" data-k="t:${j}:${esc(t.t)}">${dmgIcon(t.t, { text: true }) || `<span>${esc(t.label)}</span>`}<b data-no-tr>${esc(fmt(t.v))}</b><i aria-hidden="true"><i style="--v:${top > 0 ? +(t.v / top).toFixed(4) : 0}"></i></i><span class="st-d"></span></li>`).join('')}</ul>
    ${a.dots.length ? `<p class="st-mini">${a.dots.map(d => `<span>${esc(d.label)}</span> <span data-no-tr>${esc(fmt(d.tick))} × ${d.ticks}</span>`).join(' · ')}${vh('Daño del estado en el tiempo')}</p>` : ''}</div>`;
}
const FACTIONS = [['', 'Sin facción'], ['grineer', 'Grineer'], ['corpus', 'Corpus'], ['infested', 'Infestados'], ['orokin', 'Orokin'], ['murmur', 'El Murmullo'], ['sentients', 'Conscientes'], ['scaldra', 'Scaldra'], ['techrot', 'Techrot']];
/** De qué dependen los números de ese resultado: [{ label, value, tr }]. Lo que está en cero no se dice. tr: el valor es nuestro y se traduce. */
export function contextOf(r, { faction = '', frame = '', mode = r?.main } = {}) {
  if (!r?.ok) return [];
  const on = r.conditions.filter(c => c.on), twice = c => r.conditions.filter(o => o.n === c.n).length > 1, out = [];
  if (r.modes?.length > 1) out.push({ label: 'Ataque', value: r.modes[mode]?.label || '', tr: true });
  if (r.kind === 'melee' && r.combo > 1) out.push({ label: 'Combo', value: `${r.combo}×` });
  if (r.statuses) out.push({ label: 'Estados en el enemigo', value: String(r.statuses) });
  if (r.kind !== 'frame' && faction) out.push({ label: 'Facción', value: FACTIONS.find(([v]) => v === faction)?.[1] || faction, tr: true });
  if (frame) out.push({ label: 'Con tu Warframe', value: frame });
  if (r.conditions.length) out.push(on.length ? { label: 'Condiciones', value: on.slice(0, 6).map(c => `${c.n}${twice(c) ? ` +${fmt(c.fx[0].v, c.fx[0].unit)}` : ''}${c.on > 1 ? ` ×${c.on}` : ''}`).join(', ') + (on.length > 6 ? ` +${on.length - 6}` : '') } : { label: 'Condiciones', value: 'ninguna encendida', tr: true });
  return out;
}
/** Lo que no cambia con tu build pero sí el resultado: a quién le pegas y con quién juegas. */
function targetHtml(r, { faction = '', frame = '', frames = [] }) {
  if (r.kind === 'frame') return '';
  const pick = (k, label, body) => `<label><span>${label}</span>${body}</label>`;
  return `<div class="st-set">${r.kind === 'melee' ? pick('combo', 'Combo', `<select data-cond="combo" data-fk="c:combo">${Array.from({ length: 13 }, (_, k) => opt(k + 1, `${k + 1}×`, r.combo)).join('')}</select>`) : ''}
    ${pick('statuses', 'Estados en el enemigo', `<select data-cond="statuses" data-fk="c:statuses">${Array.from({ length: 14 }, (_, k) => opt(k, k, r.statuses)).join('')}</select>`)}
    ${pick('faction', 'Facción', `<select data-cond="faction" data-fk="c:faction">${FACTIONS.map(([v, n]) => opt(v, n, faction)).join('')}</select>`)}
    ${pick('frame', 'Con tu Warframe', `<select data-frame data-fk="c:frame"${frames.length ? '' : ' disabled'}>${opt('', frames.length ? 'Ninguna' : 'No tienes builds de Warframe', frame)}${frames.map(f => `<option value="${esc(f.id)}" data-no-tr${f.id === frame ? ' selected' : ''}>${esc(f.name)}</option>`).join('')}</select>`)}</div>`;
}
/** Condiciones: apagadas mientras tú no las prendas. Las que se acumulan llevan su cuenta. */
function condsHtml(list) {
  if (!list.length) return '';
  const on = list.filter(c => c.on).length;
  return `<div class="st-condh"><span><b data-no-tr>${on} / ${list.length}</b> <span>encendidas</span></span><button class="link" type="button" data-cond-all="${on < list.length ? 1 : 0}" data-fk="cond-all">${on < list.length ? 'Encender todas' : 'Apagar todas'}</button></div>
  <ul class="st-conds">${list.map((c, i) => `<li${c.on ? ' class="on"' : ''}><label><input type="checkbox" data-cond-on="${esc(c.id)}" data-max="${c.max ?? ''}" data-fk="c:${i}"${c.on ? ' checked' : ''}><span><b data-no-tr>${esc(c.n)}</b> <small><span>${esc(c.when)}</span>${c.sec ? ` · <span data-no-tr>${esc(fmt(c.sec, 's'))}</span>` : ''}</small>
    <small>${c.fx.map(f => `<span data-no-tr>${esc(fmt(f.v, f.unit, true))}</span> <span>${esc(f.label)}</span>${f.max === 1 ? '' : ' <span>por cada una</span>'}${f.est ? ' <em>estimación</em>' : ''}`).join(' · ')}</small></span></label>
    ${c.max === 1 ? '' : `<label class="st-n">${vh('Acumulaciones')}<input type="number" min="0" max="${c.max ?? 999}" step="1" inputmode="numeric" value="${c.on}" data-cond-n="${esc(c.id)}" data-fk="n:${i}"><span data-no-tr>${c.max ? '/ ' + c.max : ''}</span></label>`}</li>`).join('')}</ul>`;
}
/** Lo que no entra en los números, con su motivo: siempre a la vista. text: el efecto en el idioma de la app, si lo hay. */
function outHtml(list, textOf) {
  return list.length ? `<ul class="st-out">${list.map(o => { const x = textOf(o), ours = Object.hasOwn(TXT_EN, x || ''); return `<li>${icon('info')}<span><b data-no-tr>${esc(o.n)}</b> <span>${esc(o.why)}</span>${x ? `<small${ours ? '' : ' data-no-tr'}>${esc(x)}</small>` : ''}</span></li>`; }).join('')}</ul>` : '';
}
function abilitiesHtml(list, en) {
  const known = list.filter(a => a.vals), rest = list.filter(a => !a.vals);
  return `${known.map(a => `<div class="st-ab"><p><b data-no-tr>${esc(a.n)}</b>${a.sub ? ' <em>Helminth</em>' : ''}${a.energy ? `<span class="st-e"><span>${a.energy.shield ? 'Cuesta escudo' : 'Energía'}</span> <b data-no-tr>${esc(fmt(a.energy.v))}</b></span>` : a.cool ? `<span class="st-e"><span>Sin energía, espera</span> <b data-no-tr>${esc(fmt(a.cool, 's'))}</b></span>` : ''}</p>
    <ul>${a.vals.map(v => `<li><span data-no-tr>${esc(en ? v.en || v.n : v.n)}</span><span data-no-tr>${esc(plainNum(v.base))} → <b>${esc(plainNum(v.v))}</b>${v.unit ? '\u00a0' + esc(v.unit === 'x' ? '×' : v.unit) : ''}</span></li>`).join('')}</ul>${a.miss ? `<small class="st-miss"><span>Faltan valores:</span> <span data-no-tr>${esc(en ? a.missEn || a.miss : a.miss)}.</span></small>` : ''}${a.note ? `<small data-no-tr>${esc(en ? a.noteEn || a.note : a.note)}</small>` : ''}</div>`).join('')}
    ${rest.length ? `<p class="st-mini"><span>Sin datos de cuánto cambian:</span> <span data-no-tr>${rest.map(a => esc(a.n)).join(', ')}</span></p>` : ''}`;
}
/** Todo el panel. o: { mode, open: Set, faction, frame, frames, textOf, en } */
export function statsHtml(r, o) {
  if (!r.ok) return `<p class="st-none">${icon('info')}<span>${esc(r.why)}</span></p>`;
  const rows = numbers(r, o.mode).filter(x => !x.k.startsWith('t:')), m = r.modes?.[o.mode], atk = (m?.attacks || []).map(j => [r.attacks[j], j]), top = Math.max(0, ...atk.flatMap(([a]) => a.types.map(t => t.v)));
  // Tres fragmentos iguales son un solo renglón con su suma.
  const given = new Map(); if (r.kind === 'frame') for (const g of r.gives) { const k = [g.src.u, g.k, g.u].join('|'), x = given.get(k) || { ...g, v: 0, times: 0 }; x.v += g.v; x.times++; given.set(k, x); }
  const gives = given.size ? `<ul class="st-out">${[...given.values()].map(g => `<li>${icon('go')}<span><b data-no-tr>${esc(g.src.n)}${g.times > 1 ? ` ×${g.times}` : ''}</b> <span data-no-tr>${esc(fmt(g.v, g.u, true))}</span> <span>${esc(TXT[g.k])}</span>${g.est ? ' <em>estimación</em>' : ''}</span></li>`).join('')}</ul>` : '';
  return `${targetHtml(r, o)}
    ${r.modes?.length > 1 ? `<label class="st-mode"><span>Modo de ataque</span><select data-mode data-fk="mode">${r.modes.map((x, i) => opt(i, x.label, o.mode)).join('')}</select></label>` : ''}
    <ul class="st-list">${rows.map(s => rowHtml(s, o.open)).join('')}</ul>
    ${block('Daño por tipo', atk.map(([a, j]) => attackHtml(a, j, top)).join(''))}
    ${block('Condiciones', condsHtml(r.conditions))}
    ${r.kind === 'frame' && r.abilities.length ? block('Habilidades', abilitiesHtml(r.abilities, o.en)) : ''}
    ${block('Va para tus armas', gives)}
    ${block('No entra en los números', outHtml(r.out, o.textOf), 'st-warn')}
    ${r.notes.length ? block('Ten en cuenta', `<ul class="st-notes">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`) : ''}`;
}

/* ---------- cristales de Archon: una silueta por color, dibujadas aquí ---------- */
// La esmeralda se reconoce por su talla (rectángulo escalonado) y su nombre: su tono es plata porque la app no usa verdes.
const CUT = {
  crimson: ['M12 2 18.5 8v11L12 26l-6.5-7V8Z', 'M5.5 8 12 11.5 18.5 8M12 11.5V26'],
  amber: ['M12 2 21 11 12 26 3 11Z', 'M3 11h18M12 2 8.5 11 12 26l3.5-15Z'],
  azure: ['M10 2h6l4 7-5 17H8L4 11Z', 'M4 11l8 2 8-4M12 13l-1 13M10 2l2 11'],
  emerald: ['M8 2h8l4.5 4.5v15L16 26H8l-4.5-4.5v-15Z', 'M9 6.5h6l2 2v11l-2 2H9l-2-2v-11ZM8 2l1 4.5M16 2l-1 4.5M8 26l1-4.5M16 26l-1-4.5'],
  topaz: ['M7 3h10l4 6-9 17L3 9Z', 'M3 9h18M7 3l2.5 6L12 26l2.5-17L17 3'],
  violet: ['M10 2l5 4.5V20l-5 6-4.5-5V7ZM15 11l4.5 3v7L15 24', 'M5.5 7 10 9.5l5-3M10 9.5V26'],
};
export const SHARD_IDS = Object.keys(CUT);
export function crystal(id, { tau = false } = {}) {
  const c = CUT[id]; if (!c) return `<svg class="cry void" viewBox="0 0 24 28" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.5 2.5" aria-hidden="true" focusable="false"><path d="M12 3 19 9v10l-7 6.5L5 19V9Z"/></svg>`;
  return `<svg class="cry" data-sh="${id}" viewBox="0 0 24 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true" focusable="false"><path class="in" d="${c[0]}"/><path d="${c[0]}"/><path class="cut" d="${c[1]}"/>${tau ? '<path class="tau" d="M19.5 0 20.900 3.600 24 5l-3.100 1.400L19.5 10l-1.400-3.600L15 5l3.100-1.400Z"/>' : ''}</svg>`;
}
export const shardFx = (s, colors) => { const c = colors?.[s?.id]; return c ? (typeof s.opt === 'number' ? c.fx[s.opt] : c.fx.find(f => f.id === s.opt)) || null : null; };
export const shardValue = (f, tau) => fmt(tau ? f.tau : f.v, f.u, true);
/** «Fragmento de Archon carmesí Tauforged: Fuerza de habilidad +15 %», para el lector de pantalla y para compartir. */
export function shardText(s, colors) { const c = colors?.[s.id], f = shardFx(s, colors); return c ? `${c.n}${s.tau ? ' Tauforged' : ''}${f ? `: ${f.es} ${shardValue(f, s.tau)}` : ''}` : String(s.id); }

/* ---------- lo que va junto a las ranuras ---------- */
const rarOf = a => { const k = rarityKey(a?.rarity); return k ? ` data-rar="${k}"` : ''; };
const pict = (img, ico) => `<span class="gx-pic">${icon(ico)}${img ? `<img src="${IMG}${encodeURIComponent(img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>`;
const gear = (attrs, on, pic, top, name, note = '', noTr = true) => `<button class="gx" type="button" ${attrs} aria-pressed="${on}">${pic}<span><small>${top}</small><b${noTr ? ' data-no-tr' : ''}>${esc(name)}</b></span>${note}</button>`;
/** arcs: [{ a: arcano | null, rank, u }] de cada hueco */
export function arcaneTiles(arcs, on) {
  return arcs.map((x, k) => gear(`data-arc="${k}" data-fk="arc:${k}"${rarOf(x.a)}`, on === k, pict(x.a?.img, 'arcanes'), arcs.length > 1 ? `Arcano ${k + 1}` : 'Arcano', x.a ? x.a.n : x.u ? 'Fuera del catálogo' : 'Sin poner', x.a ? `<i class="gx-r">${vh('Rango')}<span data-no-tr>${x.rank}</span></i>` : '', !!x.a)).join('');
}
export function shardTiles(shards, colors, on) {
  return `<div class="gs-row" role="group" aria-label="Fragmentos de Archon">${Array.from({ length: 5 }, (_, i) => { const s = shards[i]; return `<button class="gs" type="button" data-shard="${i}" data-fk="shard:${i}" aria-pressed="${on === i}">${crystal(s?.id, { tau: s?.tau })}${vh(`Fragmento ${i + 1}`)}${s ? `<span class="bd-vh" data-no-tr>${esc(shardText(s, colors))}</span>` : vh('vacío')}</button>`; }).join('')}</div>`;
}
/** over: número de la habilidad que se sustituye; null si el código o la build no lo decían. */
export const helminthTile = (hel, over, img, on) => gear('data-hel data-fk="hel"', on, pict(img, 'refresh'), !hel ? 'Helminth' : over ? `Helminth ${over}` : 'Falta elegir qué sustituye', hel ? hel.ability : 'Sin cambio', '', !!hel);
export const rivenTile = (name, on) => gear('data-riv data-fk="riv" data-rar="riven"', on, pict(null, 'rar-riven'), 'Riven', name || 'Riven propio', '', !!name);

/** La carta grande de lo que no es un mod. */
export const bigInfo = ({ rar = '', img, ico, name, sub = '', text = '', textEn = false, foot = '', more = '' }) => `<div class="bm big"${rar ? ` data-rar="${esc(rar)}"` : ''}><span class="bm-art">${icon(ico)}${img ? `<img src="${IMG}${encodeURIComponent(img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span><span class="bm-b"><b class="bm-n" data-no-tr>${esc(name)}</b>${sub ? `<small>${sub}</small>` : ''}${text ? `<span class="bm-fx" data-no-tr${textEn ? ' lang="en"' : ''}>${esc(text)}</span>` : ''}</span><span class="bm-foot">${foot}</span>${more}</div>`;
export const arcaneText = (a, rank = a.max) => String(a.r?.[rank] ?? a.r?.at(-1) ?? '').replace(/\n?\+1 Arcane Revive/, '').replace(/\n/g, ' · ');

/* ---------- elegir arcano ---------- */
export function arcaneHead({ arcs, on }) {
  const x = arcs[on];
  return `${arcs.length > 1 ? `<div class="px-slots" role="group" aria-label="Huecos de arcano">${arcs.map((y, k) => `<button class="chip${k === on ? ' active' : ''}" type="button" data-arc="${k}" data-fk="arcp:${k}" aria-pressed="${k === on}">Arcano ${k + 1}</button>`).join('')}</div>` : ''}
    ${x?.a ? `<b data-no-tr>${esc(x.a.n)}</b><div class="bd-ranks" role="group" aria-label="Rango">${Array.from({ length: x.a.max + 1 }, (_, r) => `<button type="button" data-arank="${r}" data-fk="ar:${r}" aria-pressed="${r === x.rank}">${r}${r === x.rank ? icon('check') : ''}</button>`).join('')}</div>` : `<span class="px-hint">${x?.u ? 'Ese arcano no está en los datos de esta versión.' : 'Toca un arcano para ponerlo en este hueco.'}</span>`}
    ${x?.u ? `<button class="btn ghost small" type="button" data-arc-off data-fk="arc-off">${icon('trash')}<span>Quitar</span></button>` : ''}`;
}
/** list: [{ a, used: hueco donde ya está o -1 }] */
export function arcaneCards(list, on) {
  return list.map((x, i) => { const { a, used } = x, st = used === on ? 'used' : used >= 0 ? 'no' : ''; return `<button class="bm" type="button" data-arcane="${esc(a.u)}" data-pv data-fk="a:${esc(a.u)}" data-state="${st}"${rarOf(a)} tabindex="${i ? -1 : 0}"><span class="bm-art">${icon('arcanes')}${a.img ? `<img src="${IMG}${encodeURIComponent(a.img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>
    <span class="bm-b"><b class="bm-n" data-no-tr>${esc(a.n)}</b><span class="bm-fx" lang="en" data-no-tr>${esc(arcaneText(a))}</span></span><span class="bm-foot">${rarity(a.rarity)}${pips(a.max, a.max)}</span><span class="bm-note">${st ? `${icon(st === 'used' ? 'check' : 'lock')}<span>${st === 'used' ? 'Puesto' : `Ya está en el arcano ${used + 1}`}</span>` : ''}</span></button>`; }).join('');
}

/* ---------- elegir fragmento ---------- */
export function shardHead({ shards, on, tau }) {
  const s = shards[on], free = Array.from({ length: 5 }, (_, i) => shards[i]).filter(x => !x).length;
  return `<div class="px-slots" role="group" aria-label="Huecos de fragmento">${Array.from({ length: 5 }, (_, i) => `<button class="gs" type="button" data-shard="${i}" data-fk="shardp:${i}" aria-pressed="${i === on}">${crystal(shards[i]?.id, { tau: shards[i]?.tau })}${vh(`Fragmento ${i + 1}`)}<span aria-hidden="true">${i + 1}</span></button>`).join('')}</div>
    <label class="px-tau"><input type="checkbox" data-tau data-fk="tau"${tau ? ' checked' : ''}><span>Tauforged</span></label>
    ${s ? `${s.opt != null && free ? `<button class="btn ghost small" type="button" data-shard-fill data-fk="shard-fill">${icon('copy')}<span>Repetir en los vacíos</span></button>` : ''}<button class="btn ghost small" type="button" data-shard-off data-fk="shard-off">${icon('trash')}<span>Quitar</span></button>` : '<span class="px-hint">Toca un efecto para poner su fragmento en este hueco.</span>'}`;
}
/** Cada color con lo que puede dar; un toque pone el fragmento. who: Warframe sin Prime, para lo que no le sirve. */
export function shardOptions(colors, { cur, tau, who }) {
  return SHARD_IDS.filter(id => colors[id]).map(id => { const c = colors[id];
    return `<section class="sh-col" data-sh="${id}"><h4>${crystal(id, { tau })}<span data-no-tr>${esc(c.n)}</span></h4>${c.fx.map(f => { const on = cur?.id === id && shardFx(cur, colors) === f, no = f.not?.includes(who);
      return `<button class="sh-fx" type="button" data-fx="${id}:${esc(f.id)}" data-pv data-fk="fx:${id}:${esc(f.id)}" aria-pressed="${on}" tabindex="-1"${no ? ' aria-disabled="true"' : ''}>${on ? icon('check') : ''}<span><span data-no-tr>${esc(f.es)}</span>${no ? ' <small>No funciona en esta Warframe</small>' : f.k ? '' : ' <small>No se suma a los números</small>'}</span><b data-no-tr>${esc(shardValue(f, tau))}</b></button>`; }).join('')}</section>`; }).join('');
}

/* ---------- Helminth ---------- */
/** own: las 4 habilidades de la Warframe; slot: la que se sustituye; hel: lo puesto. */
export function helminthHead({ own, slot, hel }) {
  return `<div class="hl-own" role="group" aria-label="Habilidad que se sustituye">${own.map((a, i) => { const out = hel && hel.slot === i; return `<button class="gx" type="button" data-hslot="${i}" data-fk="hs:${i}" aria-pressed="${slot === i}">${pict(a.img, 'star')}<span><small><span data-no-tr>${i + 1}</span>${out ? ' <span>sustituida</span>' : ''}</small><b data-no-tr${out ? ' class="off"' : ''}>${esc(a.n)}</b>${out ? `<b data-no-tr>${esc(hel.ability)}</b>` : ''}</span>${slot === i ? icon('check') : ''}</button>`; }).join('')}</div>
    <p class="px-hint">${slot == null ? 'Primero toca la habilidad que quieres sustituir.' : 'Ahora elige la habilidad de Helminth que va en su lugar.'}</p>
    ${hel ? `<button class="btn ghost small" type="button" data-hel-off data-fk="hel-off">${icon('undo')}<span>Volver a las originales</span></button>` : ''}`;
}
/** Lo que cuesta integrada, en palabras: «50 de energía», «500 de escudo» (Hildryn) o «10 s de espera» (Lavos). */
export const priceHtml = (a, who) => { const p = abilityPrice(a, who, true); return p ? `<span data-no-tr>${p.v}${p.kind === 'cool' ? '\u00a0s' : ''}</span> <span>${{ energy: 'de energía', shield: 'de escudo', cool: 'de espera' }[p.kind]}</span>` : ''; };
/** list: [{ a: habilidad de helminth.json, img, no: '' o por qué no }]; who: la Warframe que la recibe */
export function helminthCards(list, hel, who) {
  return list.map((x, i) => { const { a, img, no } = x, on = hel?.ability === a.n; return `<button class="bm" type="button" data-ab="${esc(a.n)}" data-pv data-fk="ab:${esc(a.n)}" data-state="${on ? 'used' : no ? 'no' : ''}" tabindex="${i ? -1 : 0}"><span class="bm-art ab">${icon('refresh')}${img ? `<img src="${IMG}${encodeURIComponent(img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>
    <span class="bm-b"><b class="bm-n" data-no-tr>${esc(a.n)}</b><span class="bm-fx">${a.w ? `<span>De</span> <span data-no-tr>${esc(a.w)}</span>` : '<span>Propia de Helminth</span>'}${a.unlock ? ` · <span>Rango ${a.unlock} de Helminth</span>` : ''}${priceHtml(a, who) && ' · ' + priceHtml(a, who)}</span></span><span class="bm-note">${on ? `${icon('check')}<span>Puesta</span>` : no ? `${icon('lock')}<span>${esc(no)}</span>` : ''}</span></button>`; }).join('');
}

/* ---------- Riven propio ---------- */
export const RIVEN_POLS = ['madurai', 'vazarin', 'naramon'];   // wiki Riven Mods (24-dic-2026)
const TOP = 90 * 1.2375 * 1.1 * 1.55;   // rango 8, dos buenas y una mala, la mejor tirada y la disposición más alta: más que esto no existe
/** Las estadísticas que puede llevar, sin repetir nombres y en orden. attrs: rivens.types[tipo].attributes */
export const rivenAttrs = (attrs, item) => (attrs || []).filter(a => !(a.restrictions || []).includes('NotGrimoire') || (item?.en || item?.n) !== 'Grimoire');
const find = (attrs, k) => attrs.find(a => a.tag === k || a.slug === k || a.name === k);
/** Nombre en español de una estadística de Riven: el mismo que usa el panel. */
export function attrLabel(a, type, D) {
  const k = rivenEffects({ pos: [{ k: a.tag, v: 50 }], neg: null }, type, D, 8)[0]?.k, melee = type === 'melee' || type === 'zaw';
  return (k === 'fireRate' && melee ? TXT.attackSpeed : TXT[k]) || a.name;
}
/** Lo que enseña el juego ↔ fracción a rango 8. */
const rawOf = (a, v) => (a.unit === 'multiply' ? (Math.abs(v) < 5 ? Math.abs(v - 1) : Math.abs(v) / 100) : a.unit === 'percent' ? Math.abs(v) / 100 : Math.abs(v));
const showOf = (a, raw, good) => (a.unit === 'multiply' ? (good ? 1 + raw : 1 - raw) : a.unit === 'percent' ? raw * 100 : raw);
const near = v => Math.round(v * 1e4) / 1e4;
/** Cada estadística con su nombre y su valor a ese rango: [{ label, text, good }]. */
export function rivenLines(r, type, attrs, D, rank = r.rank ?? 8) {
  const one = (x, good) => { const a = x && find(attrs, x.k); if (!a) return x ? [{ label: x.k, text: '', good }] : [];
    const raw = rawOf(a, x.v) * (rank + 1) / 9, sign = (good ? 1 : -1) * (a.lowerIsBetter ? -1 : 1);
    return [{ label: attrLabel(a, type, D), good, text: a.unit === 'multiply' ? fmt(1 + sign * raw, 'x') : fmt(sign * raw, a.unit === 'percent' ? '%' : a.unit === 'flat' ? 'n' : a.unit, true) }]; };
  return [...r.pos.flatMap(x => one(x, true)), ...one(r.neg, false)];
}
export const rivenDraft = (r, attrs) => { const k8 = ((r?.rank ?? 8) + 1) / 9, back = (x, good) => { const a = x && find(attrs, x.k); return a ? { k: a.slug, v: String(near(showOf(a, rawOf(a, x.v) * k8, good))) } : { k: '', v: '' }; };
  return { name: r?.name || '', pol: r?.pol || '', rank: r?.rank ?? 8, pos: [0, 1, 2].map(i => back(r?.pos[i], true)), neg: back(r?.neg, false) }; };
/** «165», «+165 %», «x1,45»: como sea que lo copies del juego. */
export const numOf = v => (String(v).trim() ? Number(String(v).replace(',', '.').replace(/−/g, '-').replace(/[%×x+\s]/gi, '')) : NaN);
/** Revisa lo que escribiste. Los números se escriben como se ven a su rango y se guardan a rango 8. → { ok, riven, errs: [{ at, why, top: rebasa lo posible }] } */
export function checkRiven(d, attrs, weapon) {
  const errs = [], seen = new Set(), k8 = 9 / (d.rank + 1), bad = (at, why, more) => { errs.push({ at, why, ...more }); return []; };
  const one = (x, at, good) => {
    const sign = { '-': -1, '−': -1, '+': 1 }[String(x.v).trim()[0]];
    if (!x.k && !String(x.v).trim()) return [];
    const a = find(attrs, x.k); if (!a) return bad(at, 'Elige qué estadística es.');
    if (seen.has(a.name)) return bad(at, 'Esa estadística está dos veces.'); seen.add(a.name);
    if (!(good ? a.canBeBuff : a.canBeCurse)) return bad(at, good ? 'Esa estadística no puede ser buena.' : 'Esa estadística no puede ser negativa.');
    const v = numOf(x.v); if (!Number.isFinite(v) || !rawOf(a, v)) return bad(at, 'Escribe su número.');
    // Un signo al revés es el renglón equivocado: «-50» no se guarda como +50. En retroceso, lo bueno es el menos.
    if (sign && sign !== (good ? 1 : -1) * (a.lowerIsBetter ? -1 : 1)) return bad(at, good ? 'Con ese signo es una estadística negativa: va en el último renglón.' : 'Con ese signo es una estadística buena: va en los renglones de arriba.');
    if (a.unit === 'multiply' && Math.abs(v) < 5 && (good ? v < 1 : v > 1)) return bad(at, good ? 'Escríbelo como sale en el juego, por ejemplo 1.45.' : 'Escríbelo como sale en el juego, por ejemplo 0.55.');
    const raw = rawOf(a, v) * k8; if (raw > Math.abs(a.base) * TOP) return bad(at, 'Ese número es más alto de lo que puede dar un Riven.', { top: true });
    return [{ k: a.slug, v: near(showOf(a, raw, good)) }];
  };
  const pos = d.pos.flatMap((x, i) => one(x, i, true)), neg = one(d.neg, 3, false)[0] || null;
  if (!errs.length && pos.length < 2) bad(pos.length, 'Un Riven tiene al menos dos estadísticas buenas.');
  if (!RIVEN_POLS.includes(d.pol)) bad('pol', 'Elige su polaridad.');
  return { ok: !errs.length, errs, riven: errs.length ? null : { weapon, pos, neg, rank: d.rank, pol: d.pol, name: d.name.trim().slice(0, 40) } };
}
const ERR = (errs, at) => { const e = errs.find(x => x.at === at); return e ? `<small class="rv-err" id="rv-e-${at}">${icon('warn')}<span>${esc(e.why)}</span></small>` : ''; };
/** El editor. o: { draft, attrs, type, D, weaponName, mine: [{ id, name, on }], errs, saved } */
export function rivenForm({ draft: d, attrs, type, D, weaponName, mine, errs = [], saved = false, tr = s => s }) {
  const names = attrs.map(a => ({ a, n: tr(attrLabel(a, type, D)) })).sort((x, y) => x.n.localeCompare(y.n));
  const pick = (x, good) => { const l = names.filter(({ a }) => (good ? a.canBeBuff : a.canBeCurse)), o = ({ a, n }) => `<option value="${esc(a.slug)}"${a.slug === x.k ? ' selected' : ''} data-no-tr>${esc(n)}</option>`, far = l.filter(({ a }) => a.isAdvancedTrait);
    return `<option value="">${good ? 'Sin estadística' : 'Sin negativa'}</option>${l.filter(({ a }) => !a.isAdvancedTrait).map(o).join('')}${far.length ? `<optgroup label="Solo con Riven Splicing">${far.map(o).join('')}</optgroup>` : ''}`; };
  const unit = k => { const a = find(attrs, k); return a ? { percent: '%', multiply: '×', m: 'm', s: 's' }[a.unit] || '' : ''; };
  const row = (x, i, good) => `<div class="rv-row" data-good="${good}">${icon(good ? 'plus' : 'minus')}<select data-rv="k${i}" aria-label="${good ? `Estadística ${i + 1}` : 'Estadística negativa'}"${errs.some(e => e.at === i) ? ` aria-invalid="true" aria-describedby="rv-e-${i}"` : ''}>${pick(x, good)}</select><input data-rv="v${i}" type="text" inputmode="decimal" autocomplete="off" maxlength="9" value="${esc(x.v)}" aria-label="${good ? `Valor ${i + 1}` : 'Valor de la negativa'}"${errs.some(e => e.at === i) ? ` aria-describedby="rv-e-${i}"` : ''}><span class="rv-u" data-no-tr>${unit(x.k)}</span>${ERR(errs, i)}</div>`;
  return `<header><h2 id="bd-dlg-t">Riven propio</h2><button class="drawer-close" type="button" data-dlg="x" aria-label="Cerrar">${icon('close')}</button></header>
    <p class="hint"><span>Para</span> <b data-no-tr>${esc(weaponName)}</b>. <span>Lo guardas una vez y lo usas en todas las builds de esa arma y sus variantes.</span></p>
    ${mine.length ? `<div class="chips rv-mine" role="group" aria-label="Tus Rivens de esta arma"><button class="chip${mine.some(m => m.on) ? '' : ' active'}" type="button" data-rv-open="" aria-pressed="${!mine.some(m => m.on)}">Nuevo</button>${mine.map(m => `<button class="chip${m.on ? ' active' : ''}" type="button" data-rv-open="${esc(m.id)}" aria-pressed="${!!m.on}"><span data-no-tr>${esc(m.name)}</span></button>`).join('')}</div>` : ''}
    <div class="rv-grid"><div class="rv-form">
      <label><span>Nombre (opcional)</span><input data-rv="name" type="text" maxlength="40" value="${esc(d.name)}" autocomplete="off"></label>
      <div class="rv-two"><label><span>Polaridad</span><select data-rv="pol"${errs.some(e => e.at === 'pol') ? ' aria-invalid="true" aria-describedby="rv-e-pol"' : ''}>${opt('', 'Elige', d.pol)}${RIVEN_POLS.map(p => opt(p, p[0].toUpperCase() + p.slice(1), d.pol)).join('')}</select></label><label><span>Rango</span><select data-rv="rank">${Array.from({ length: 9 }, (_, r) => opt(r, r, d.rank)).join('')}</select></label></div>${ERR(errs, 'pol')}
      <p class="px-hint">Escribe los números como los ves en el juego con ese rango.</p>
      ${d.pos.map((x, i) => row(x, i, true)).join('')}${row(d.neg, 3, false)}</div>
      <div class="rv-side"><div id="rv-card"></div><div class="bd-room" data-room="riven-rate" hidden></div></div></div>
    <footer>${saved ? `<button class="btn ghost danger" type="button" data-dlg="rv-del">${icon('trash')}<span>Borrar de mis Rivens</span></button>` : ''}<button class="btn ghost" type="button" data-dlg="rv-save">Guardar</button><button class="btn" type="button" data-dlg="rv-put">Guardar y poner</button></footer>`;
}
/** La carta morada, para el editor. */
export const rivenPreview = (name, pol, rank, lines) => `<div class="bm big riv" data-rar="riven"><span class="bm-art">${icon('rar-riven')}</span><span class="bm-top">${polIcon(pol || null)}</span><span class="bm-b"><b class="bm-n" data-no-tr>${esc(name)}</b><span class="rv-lines">${lines.length ? lines.map(l => `<span data-good="${l.good}">${icon(l.good ? 'up' : 'down')}<span data-no-tr>${esc(l.text)}</span> <span>${esc(l.label)}</span></span>`).join('') : '<span>Aquí verás cómo queda.</span>'}</span></span><span class="bm-foot">${rarity('riven')}<span class="bm-rk">Rango ${rank} de 8</span></span>${pips(rank, 8)}</div>`;
