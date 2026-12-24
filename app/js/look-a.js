// Piezas que comparten Inicio, Tu sesión, Tu avance, Rutina, Qué sigue, Mi cuenta, Prueba y la versión mini (estilos en css/look-a.css).
import { icon } from './icons.js';
import { rankName } from './mastery.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HEX = 'points="50,4 90,27 90,73 50,96 10,73 10,27"';

/** Imagen del juego en su lugar; ico es lo que se ve si no hay imagen o no hay internet. */
export const pic = (img, ico = 'arsenal', cls = '') => `<span class="a-pic${cls ? ' ' + esc(cls) : ''}" aria-hidden="true">${icon(ico)}${img ? `<img src="https://cdn.warframestat.us/img/${encodeURIComponent(img)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
/** Un icono en su casilla. */
export const tileIco = (ico, cls = '') => `<span class="a-ico${cls ? ' ' + esc(cls) : ''}" aria-hidden="true">${icon(ico)}</span>`;

/** Avance en un hexágono; v va de 0 a 1. inner es HTML ya escapado y label lo que lee el lector de pantalla. */
export function ring(v, inner, label) {
  const p = Math.round(Math.min(1, Math.max(0, Number(v) || 0)) * 100);
  return `<span class="a-ring${p === 100 ? ' all' : ''}" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 100 100" aria-hidden="true"><polygon class="t" ${HEX}/>${p ? `<polygon class="v" ${HEX} pathLength="100"${p < 100 ? ` stroke-dasharray="${p} 100"` : ''}/>` : ''}</svg><b data-no-tr>${inner}</b></span>`;
}
/** Encabezado de un grupo: hexágono con «3/7», título y una línea. sub y side son HTML ya escapado. */
export const headRing = ({ n, of, title, sub = '', side = '' }) => `<header class="a-head">${ring(of ? n / of : 0, `${n}<small>/${of}</small>`, `${n} de ${of}`)}<div class="a-head-t"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${side}</header>`;

/** El emblema de un rango de maestría: el número grande dentro de un hexágono. */
export function crest(mr, cls = '') {
  const big = mr == null ? '?' : mr > 30 ? `L${mr - 30}` : String(mr);
  return `<div class="ac-crest${cls ? ' ' + esc(cls) : ''}" role="img" aria-label="${esc(mr == null ? 'Rango sin dato' : rankName(mr))}">
    <svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,3 93,27 93,73 50,97 7,73 7,27" /><polygon class="in" points="50,13 84,32 84,68 50,87 16,68 16,32" /></svg>
    <b data-no-tr>${big}</b><small>Maestría</small></div>`;
}

/** Piezas (sin recursos) que ya juntaste de algo: {got, total, v}. */
export function partsOf(i, s) {
  const need = i.parts.filter(p => !p.res), got = need.filter(p => s.parts?.[p.u]).length;
  return { got, total: need.length, v: need.length ? got / need.length : 0 };
}

/** Cómo se ve cada ciclo: con sol, luna, calor… y cálido (warm) o frío (cool). El nombre del estado va siempre escrito al lado. */
const DAY = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 7l5 5-5 5-5-5Z" fill="var(--ico2,currentColor)"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></svg>';
const NIGHT = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14.5 3 8 6.5 5 12l3 5.5 6.5 3.5 4.5-2.5-5-2.5-2-4 2-4 5-2.5Z"/><path d="M19 9.5l1.6 2.2L19 14l-1.6-2.3Z" fill="var(--ico2,currentColor)" stroke="none"/></svg>';
const SKY = { day: DAY, night: NIGHT, warm: 'dmg-heat', cold: 'dmg-cold', fass: 'dmg-heat', vome: 'dmg-void', corpus: 'credits', grineer: 'dmg-impact', joy: 'star', anger: 'dmg-blast', envy: 'eye', sorrow: 'dmg-magnetic', fear: 'warn' };
export const skyIcon = st => { const x = Object.hasOwn(SKY, st) ? SKY[st] : 'world'; return x[0] === '<' ? x : icon(x); };
export const skyTone = st => (['night', 'cold', 'vome', 'sorrow', 'fear', 'corpus'].includes(st) ? 'cool' : 'warm');
