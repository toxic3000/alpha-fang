// Comparar dos builds, compartir una y abrir el código de otra. Solo arma texto para innerHTML; los cálculos son de build-share.js y build-stats.js.
// Todo lo que viene de un código es ajeno: va escapado y con data-no-tr.
import { icon } from './icons.js';
import { esc, vh, miniBoard } from './build-card.js';
import { fmt, numbers, crystal, shardText, changeHtml } from './build-extra.js';

/** Dibujos que no están en icons.js: dos tableros lado a lado y una flecha que sale de una caja. */
export const icoCompare = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="bevel" aria-hidden="true" focusable="false"><path d="M3 5h7v14H3Z M14 5h7v14h-7Z M5.5 9h2 M5.5 12.5h2 M16.5 9h2 M16.5 12.5h2 M16.5 16h2"/></svg>';
export const icoShare = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="bevel" aria-hidden="true" focusable="false"><path d="M13 4h7v7 M20 4l-9 9 M17 14v6H4V7h6"/></svg>';
const head = (title, sub = '') => `<header><h2 id="bd-dlg-t">${title}</h2><button class="drawer-close" type="button" data-dlg="x" aria-label="Cerrar">${icon('close')}</button></header>${sub ? `<p class="hint">${sub}</p>` : ''}`;

/* ---------- comparar ---------- */
/** Los números de un resultado con ese modo de ataque, como los pide compareBuilds. El daño por tipo es el del primer ataque del modo. */
export const statRows = (r, mode = r?.main) => { const first = `t:${r?.modes?.[mode]?.attacks[0] ?? 0}:`; return numbers(r, mode).filter(x => !x.k.startsWith('t:') || x.k.startsWith(first)).map(({ k, label, v, unit, lower, est }) => ({ k: k.replace(first, 't:0:'), label, v, unit, lower, est })); };
const DIFF = { onlyA: 'Se quita', onlyB: 'Se agrega', changed: 'Cambia', variant: 'Otra versión' };
const NONE = { Ataque: '—', Combo: '1×', 'Estados en el enemigo': '0', 'Facción': 'Sin facción', 'Con tu Warframe': 'Ninguna', Condiciones: 'ninguna encendida' };
const KIND = { aura: 'Aura', stance: 'Postura', exilus: 'Exilus', mod: 'Mod' };
const modName = f => (f ? `<span data-no-tr>${esc(f.riven ? f.riven.name || 'Riven' : f.m?.n || String(f.u).split('/').pop())}</span> <small>${vh('Rango')}<span data-no-tr>${f.rank ?? ''}</span></small>` : '<span class="cp-0">Vacía</span>');
const gearRow = (what, a, b, note) => `<tr><th scope="row"><span>${what}</span><small>${note}</small></th><td>${a}</td><td>${b}</td></tr>`;
/**
 * o: { a, b: ids elegidos, listA, listB: [{ id, name, tr }] (tr: el nombre es nuestro y se traduce), r: compareBuilds(…), colors, back: se puede volver a A,
 *      ctxA, ctxB: contextOf(…) de cada una, para decir cuándo la diferencia viene del combo, las condiciones o la Warframe }
 * La columna B es la que tienes abierta: los cambios se leen de A a B.
 */
export function compareHtml({ a, b, listA, listB, r, colors, back, ctxA = [], ctxB = [] }) {
  const pick = (k, label, list, on) => `<label><span>${label}</span><select data-cmp="${k}">${list.map(x => `<option value="${esc(x.id)}"${x.id === on ? ' selected' : ''}${x.tr ? '' : ' data-no-tr'}>${esc(x.name)}</option>`).join('')}</select></label>`;
  const picks = `<div class="cp-pick">${pick('a', 'Build A', listA, a)}${pick('b', 'Build B', listB, b)}</div>`;
  if (!r) return `${head('Comparar builds')}${picks}<p class="bd-why">${icon('info')}<span>Calculando…</span></p>`;
  if (!r.ok) return `${head('Comparar builds')}${picks}<p class="bd-why">${icon('info')}<span>${esc(r.why)}</span></p>`;
  const nums = r.stats.filter(s => s.a !== null || s.b !== null), moved = nums.filter(s => s.d === null || fmt(s.a, s.unit) !== fmt(s.b, s.unit)), same = nums.length - moved.length;
  const cell = (s, v, k) => `<td data-no-tr${s.better === k ? ' class="win"' : ''}>${esc(fmt(v, s.unit))}</td>`;
  const table = moved.length ? `<div class="cp-wrap"><table class="cp-t"><thead><tr><th scope="col">Número</th><th scope="col">A</th><th scope="col">B</th><th scope="col">Diferencia</th></tr></thead><tbody>${moved.map(s => `<tr><th scope="row"><span>${esc(s.label)}</span>${s.est ? ' <em>estimación</em>' : ''}</th>${cell(s, s.a, 'a')}${cell(s, s.b, 'b')}<td>${s.d === null ? '—' : changeHtml(s.better === 'b', s.d > 0, `${fmt(s.d, s.unit, true)}${s.pct ? ` (${fmt(s.pct, '%', true)})` : ''}`)}</td></tr>`).join('')}</tbody></table></div>` : '';
  const rows = [
    ...r.slots.filter(s => !['same', 'empty'].includes(s.diff) || s.rank || s.pol).map(s => gearRow(KIND[s.kind], modName(s.a), modName(s.b), DIFF[s.diff] || (s.rank ? 'Otro rango' : 'Otra polaridad'))),
    ...r.arcanes.filter(s => !['same', 'empty'].includes(s.diff) || s.rank).map(s => gearRow('Arcano', ...[s.a, s.b].map(x => modName(x && { m: x.m, u: x.u, rank: x.rank })), DIFF[s.diff] || 'Otro rango')),
    ...r.shards.filter(s => !['same', 'empty'].includes(s.diff)).map(s => gearRow('Fragmento', ...[s.a, s.b].map(x => (x ? `<span class="cp-sh">${crystal(x.id, { tau: x.tau })}<span data-no-tr>${esc(shardText(x, colors))}</span></span>` : '<span class="cp-0">Sin poner</span>')), DIFF[s.diff])),
    ...(['same', 'empty'].includes(r.helminth.diff) ? [] : [gearRow('Helminth', ...[r.helminth.a, r.helminth.b].map(h => (h ? `<span data-no-tr>${esc(h.ability)}</span>` : '<span class="cp-0">Sin cambio</span>')), DIFF[r.helminth.diff])]),
  ];
  const pair = (label, x, f = v => esc(v)) => (x.a === x.b ? '' : gearRow(label, f(x.a), f(x.b), 'Cambia'));
  const base = pair('Rango', r.level, v => `<span data-no-tr>${v}</span>`) + pair('Forma', r.forma, v => `<span data-no-tr>${v}</span>`) + pair('Capacidad duplicada', r.boost, v => (v ? 'Sí' : 'No'));
  // Con qué se calculó cada una: dos builds iguales dan otros números con otro combo, otra Warframe o una condición encendida.
  const of = (l, k) => l.find(x => x.label === k) || { value: NONE[k], tr: true }, word = x => `<span${x.tr ? '' : ' data-no-tr'}>${esc(x.value)}</span>`;
  const labels = [...new Set([...ctxA, ...ctxB].map(x => x.label))], equal = k => of(ctxA, k).value === of(ctxB, k).value;
  const off = labels.filter(k => !equal(k)).map(k => gearRow(k, word(of(ctxA, k)), word(of(ctxB, k)), 'Cambia')).join(''), alike = labels.filter(equal).map(k => `<span>${k}</span>: ${word(of(ctxA, k))}`).join(' · ');
  return `${head('Comparar builds')}${picks}
    ${table || `<p class="bd-why">${icon('check')}<span>Sus números son iguales.</span></p>`}${moved.length && same ? `<p class="px-hint">${same === 1 ? '1 número es igual.' : `${same} números son iguales.`}</p>` : ''}
    ${off ? `<h3>Con qué se calculó</h3><p class="px-hint">Parte de la diferencia viene de aquí, no de los mods.</p><div class="cp-wrap"><table class="cp-t gear cp-ctx"><thead><tr><th scope="col">Parte</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>${off}</tbody></table></div>` : ''}${alike ? `<p class="px-hint"><span>Igual en las dos:</span> ${alike}</p>` : ''}
    ${rows.length || base ? `<h3>Lo que cambia en el tablero</h3><div class="cp-wrap"><table class="cp-t gear"><thead><tr><th scope="col">Parte</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>${base}${rows.join('')}</tbody></table></div>` : ''}
    ${r.order ? `<p class="bd-why">${icon('info')}<span>Tienen los mismos mods en otro orden: eso puede cambiar cómo se combinan los elementos.</span></p>` : ''}
    <footer>${back ? `<button class="btn ghost" type="button" data-dlg="cmp-back">${icon('undo')}<span>Dejar mi build como en A</span></button>` : ''}<button class="btn" type="button" data-dlg="x">Cerrar</button></footer>`;
}

/* ---------- compartir ---------- */
/** o: { e: encodeBuild(…), text: shareText(…), named, frame: la Warframe enlazada, que no viaja en el código } */
export function shareHtml({ e, text, named, name, frame = '' }) {
  if (!e.ok) return `${head('Compartir')}<p class="bd-why">${icon('warn')}<span>${esc(e.why)}</span></p><footer><button class="btn" type="button" data-dlg="x">Cerrar</button></footer>`;
  return `${head('Compartir', 'Lleva solo esta build: nada de tu cuenta ni de tu colección.')}
    <label class="sh-name"><input type="checkbox" data-share-name${named ? ' checked' : ''}><span>Incluir el nombre: <b data-no-tr>${esc(name)}</b></span></label>
    ${(e.notices || []).length ? `<ul class="st-out">${e.notices.map(n => `<li>${icon('warn')}<span>${esc(n.why)}</span></li>`).join('')}</ul>` : ''}
    ${frame ? `<p class="bd-why sh-frame">${icon('info')}<span><b data-no-tr>${esc(frame)}</b> <span>no va en el código. Los números del texto son sin ella, para que coincidan con lo que verá quien lo abra.</span></span></p>` : ''}
    <h3 id="sh-c">Código</h3><textarea class="sh-code" readonly rows="3" aria-labelledby="sh-c" spellcheck="false">${esc(e.code)}</textarea>
    <button class="btn" type="button" data-dlg="copy-code">${icon('copy')}<span>Copiar código</span></button>
    <h3 id="sh-d">Texto para Discord</h3><textarea class="sh-text" readonly rows="8" aria-labelledby="sh-d" spellcheck="false">${esc(text)}</textarea>
    <button class="btn" type="button" data-dlg="copy-text">${icon('copy')}<span>Copiar texto para Discord</span></button>`;
}

/* ---------- pegar un código ---------- */
export const pasteHtml = (text = '') => `${head('Abrir un código', 'Pega el código o el mensaje completo. Lo ves antes de guardarlo.')}
  <textarea id="bd-code" rows="4" aria-label="Código de la build" placeholder="AFB1-…" spellcheck="false" autocomplete="off">${esc(text)}</textarea><div id="bd-code-out" aria-live="polite"></div>`;
/** r: lo que dio readCode · o: { pic, find, colors, cap, arcs } */
export function pastePreview(r, { find, arcane, colors, cap, forma } = {}) {
  if (!r) return '';
  if (!r.ok) return `<p class="bd-why">${icon('warn')}<span>${esc(r.why)}</span></p>`;
  const { b, item, notices } = r, mods = b.slots.filter(s => s.mod), names = [
    ...mods.map(s => [find(s.mod)?.n || 'Riven', s.rank]), ...(b.arcanes || []).filter(Boolean).map(a => [arcane(a.u)?.n, a.rank]), ...(b.helminth ? [[`Helminth: ${b.helminth.ability}`, null]] : [])];
  return `<div class="pv"><div><b data-no-tr>${esc(b.name)}</b><small data-no-tr>${esc(item.n)}</small><small><span>${mods.length === 1 ? '1 mod' : `${mods.length} mods`}</span> · <span>${forma} Forma</span> · <span>${vh('Capacidad')}<span data-no-tr>${cap.used} / ${cap.total}</span></span></small></div>${miniBoard(b.slots.map(s => ({ kind: s.kind, m: find(s.mod) })))}
    <ul class="pv-l">${names.map(([n, k]) => `<li><span data-no-tr>${esc(n)}</span>${k == null ? '' : ` <small>${`Rango ${k}`}</small>`}</li>`).join('')}${(b.shards || []).filter(Boolean).map(s => `<li>${crystal(s.id, { tau: s.tau })}<span data-no-tr>${esc(shardText(s, colors))}</span></li>`).join('')}</ul></div>
    ${notices.length ? `<h3>Lo que hay que saber</h3><ul class="st-out">${notices.map(n => `<li>${icon('warn')}<span>${esc(n.why)}</span></li>`).join('')}</ul>` : `<p class="bd-why">${icon('check')}<span>Tu catálogo tiene todo lo que trae.</span></p>`}
    <footer><button class="btn" type="button" data-dlg="paste-save">Guardar en mis builds</button></footer>`;
}
