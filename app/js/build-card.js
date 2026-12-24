// Cartas de mod y miniaturas del tablero de builds. Arma texto para innerHTML y calcula dónde va la carta grande: sin estado, sin guardar nada y con pruebas.
// Todo lo que llega de fuera se escapa aquí. Los nombres y efectos llevan data-no-tr: ya vienen en el idioma de la app.
import { icon, polIcon, rarity, rarityKey } from './icons.js';
import { polMatch } from './builds-core.js';

export const IMG = 'https://cdn.warframestat.us/img/';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Texto que solo lee el lector de pantalla. */
export const vh = s => `<span class="bd-vh">${esc(s)}</span>`;

/* ---------- efecto según el rango ---------- */
const NUM = /\d+(?:[.,]\d+)*/g;
const val = n => n.replace(/,(?=\d{3}\b)/g, '');
const flat = s => String(s ?? '').replace(/\\n|\s*\n\s*/g, ' · ').replace(/(?: · ){2,}/g, ' · ').trim();
/**
 * Efecto del mod en ese rango. x = su entrada en modstats.json (en inglés, un texto por rango).
 * En español los datos solo traen el texto del rango máximo: se cambian sus números por los del rango pedido, y solo si
 * cada número tiene un único reemplazo posible. Si no, se da el del máximo y se dice (top: true).
 */
export function effectAt(m, x, rank = m.r, lang = 'es') {
  const max = flat(m.st), r = x?.r;
  if (!r?.length) return { text: max, top: rank < m.r && !!max };
  const at = r.length === 1 ? 0 : Math.min(r.length - 1, Math.max(0, rank)), full = r[Math.min(r.length - 1, m.r)];
  if (lang !== 'es' || !max || max === flat(full)) return { text: flat(r[at]), top: false };
  if (rank >= m.r || r.length === 1) return { text: max, top: false };
  const a = full.match(NUM) || [], b = r[at].match(NUM) || [], swap = new Map();
  if (full.replace(NUM, '#') !== r[at].replace(NUM, '#')) return { text: max, top: true };
  for (const [k, n] of a.entries()) { if (swap.has(val(n)) && swap.get(val(n)) !== b[k]) return { text: max, top: true }; swap.set(val(n), b[k]); }
  const mine = (m.st.match(NUM) || []).map(val);
  if (mine.some(n => !swap.has(n)) || a.some((n, k) => n !== b[k] && !mine.includes(val(n)))) return { text: max, top: true };
  return { text: max.replace(NUM, n => swap.get(val(n))), top: false };
}

/* ---------- piezas ---------- */
const FIT = { match: ['check', 'coincide'], clash: ['close', 'choca'] };
/** Costo con su polaridad. La señal es doble: palomita con fondo lleno si coincide, tache con borde si choca. */
export function costHtml(cost, fit, pol) {
  const f = FIT[fit];
  return `<span class="bm-cost" data-fit="${esc(fit)}">${f ? icon(f[0]) : ''}${vh(cost < 0 ? 'Da' : 'Cuesta')}<b>${cost < 0 ? '+' + -cost : cost}</b>${polIcon(pol)}${f ? vh(f[1]) : ''}</span>`;
}
export const pips = (rank, max) => (max > 0 ? `<span class="bm-pips" role="img" aria-label="Rango ${rank} de ${max}">${Array.from({ length: max }, (_, k) => `<i${k < rank ? ' class="on"' : ''}></i>`).join('')}</span>` : '');
/** La ilustración; detrás hay un dibujo nuestro que se ve si la imagen no carga. */
export const art = m => `<span class="bm-art">${icon('mods')}${m?.img ? `<img src="${IMG}${encodeURIComponent(m.img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</span>`;
export const rarAttr = m => { const r = rarityKey(m?.ra); return r ? ` data-rar="${r}"` : ''; };
export const fitOf = (slotPol, m) => polMatch(slotPol, m.pol);
export const fxHtml = (e, cls = 'bm-fx') => (e.text ? `<span class="${cls}">${e.top ? '<em>Al máximo:</em> ' : ''}<span data-no-tr>${esc(e.text)}</span></span>` : '');

/** Lo que cambia en una carta de la colección al mover la build. s: { cost, fit, state: '' | 'used' | 'no' | 'over', note } */
export const cardTop = (m, s) => costHtml(s.cost, s.fit, m.pol);
export const cardNote = s => (s.note ? `${icon(s.state === 'used' ? 'check' : s.state === 'no' ? 'lock' : 'warn')}<span>${esc(s.note)}</span>` : '');
/** Carta de la colección. */
export function modCard(m, s, effect, focus = false) {
  return `<button class="bm" type="button" data-mod="${esc(m.u)}" data-state="${s.state}"${rarAttr(m)} tabindex="${focus ? 0 : -1}">${art(m)}<span class="bm-top">${cardTop(m, s)}</span>
    <span class="bm-b"><b class="bm-n" data-no-tr>${esc(m.n)}</b>${fxHtml(effect)}</span><span class="bm-foot">${rarity(m.ra)}${pips(m.r, m.r)}</span><span class="bm-note">${cardNote(s)}</span></button>`;
}
/** Lo de adentro de una ranura con mod. */
export function slotFace(m, { cost, fit, rank, pol, effect }) {
  return `${art(m)}<span class="bm-top">${pol}${costHtml(cost, fit, m.pol)}</span><span class="bm-b"><b class="bm-n" data-no-tr>${esc(m.n)}</b><span class="bm-fxs">${fxHtml(effect)}</span></span><span class="bm-foot">${rarity(m.ra)}${pips(rank, m.r)}</span>`;
}
/** Carta grande, al pasar el ratón o enfocar. */
export function bigCard(m, { cost, fit, rank, effect, why = '', set = null, more = '' }) {
  const gain = m.d < 0, tell = fit === 'match' ? (gain ? 'Coincide: da el doble.' : 'Coincide: cuesta la mitad.') : fit === 'clash' ? (gain ? 'Choca: da menos capacidad.' : 'Choca: cuesta más.') : '';
  return `<div class="bm big"${rarAttr(m)}>${art(m)}<span class="bm-top">${costHtml(cost, fit, m.pol)}</span>
    <span class="bm-b"><b class="bm-n" data-no-tr>${esc(m.n)}</b>${m.en && m.en !== m.n ? `<small data-no-tr>${esc(m.en)}</small>` : ''}${fxHtml(effect)}
      ${set ? `<span class="bm-set"><span>Conjunto de ${set.size}</span> <span data-no-tr>${esc(set.n)}</span></span>` : ''}</span>
    <span class="bm-foot">${rarity(m.ra)}<span class="bm-rk">Rango ${rank} de ${m.r}</span></span>${pips(rank, m.r)}
    ${tell ? `<span class="bm-tell" data-fit="${fit}">${icon(FIT[fit][0])}<span>${tell}</span></span>` : ''}${why ? `<span class="bm-tell" data-fit="clash">${icon('warn')}<span>${esc(why)}</span></span>` : ''}${more}</div>`;
}
/**
 * Dónde va la carta grande de una ranura. a: la ranura; w y h: lo que mide la carta; W y H: la ventana; near: lo que no debe tapar.
 * Prueba a la derecha, a la izquierda, abajo, arriba y a los lados de todo el grupo; gana donde tape menos y, si empatan, lo más cerca.
 */
export function placePeek(a, w, h, W, H, near = [], gap = 8) {
  const fitX = x => Math.round(Math.max(8, Math.min(x, W - w - 8))), fitY = y => Math.round(Math.max(8, Math.min(y, H - h - 8)));
  const all = [a, ...near], L = Math.min(...all.map(r => r.left)), R = Math.max(...all.map(r => r.right)), T = Math.min(...all.map(r => r.top)), B = Math.max(...all.map(r => r.bottom));
  const at = [[a.right + gap, a.top], [a.left - w - gap, a.top], [a.left, a.bottom + gap], [a.left, a.top - h - gap], [L - w - gap, a.top], [R + gap, a.top], [a.left, B + gap], [a.left, T - h - gap]];
  const hit = (r, x, y) => Math.max(0, Math.min(r.right, x + w) - Math.max(r.left, x)) * Math.max(0, Math.min(r.bottom, y + h) - Math.max(r.top, y));
  const far = (x, y) => Math.max(0, x - a.right, a.left - x - w) + Math.max(0, y - a.bottom, a.top - y - h);
  return at.map(([x, y]) => [fitX(x), fitY(y)]).map(([x, y]) => ({ x, y, cost: hit(a, x, y) * 50 + near.reduce((n, r) => n + hit(r, x, y), 0), far: far(x, y) }))
    .reduce((m, c) => (c.cost < m.cost || (c.cost === m.cost && c.far < m.far) ? c : m));
}
/** El tablero en chico para «Tus builds»: arriba lo especial y abajo las ranuras normales. slots: [{ kind, m }] */
export function miniBoard(slots) {
  const cell = s => `<i${rarAttr(s.m)} data-kind="${esc(s.kind)}">${s.m?.img ? `<img src="${IMG}${encodeURIComponent(s.m.img)}" alt="" loading="lazy" decoding="async">` : ''}</i>`;
  const top = slots.filter(s => s.kind !== 'mod'), rest = slots.filter(s => s.kind === 'mod');
  return `<span class="bd-mini" aria-hidden="true">${top.length ? `<span>${top.map(cell).join('')}</span>` : ''}<span class="g">${rest.map(cell).join('')}</span></span>`;
}
