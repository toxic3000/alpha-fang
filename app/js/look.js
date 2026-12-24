// Lenguaje visual: pone los iconos, la entrada de cada sección y las piezas que usan todas (las clases están al inicio de css/look.css).
import { icon, hasIcon, rarityKey, SYMBOLS } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = v => Math.min(1, Math.max(0, Number(v) || 0));

/* ---------- piezas (texto para innerHTML; ico, title, label… se escapan aquí) ---------- */
/** Dato grande con icono. value puede ser número o texto ya con formato. */
export const stat = ({ ico, value, label, sub = '' }) => `<div class="af-stat">${icon(ico)}<b>${esc(value)}</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
/** Barra de avance; v va de 0 a 1. */
export const bar = (v, label = 'Avance') => { const p = clamp(v); return `<div class="af-bar" style="--v:${+p.toFixed(4)}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}" aria-label="${esc(label)}"><i></i></div>`; };
/** Insignia. tone: '', 'gold', 'energy' o 'warn' (esa siempre con icono: el color solo no basta). */
export const badge = (text, { ico = '', tone = '' } = {}) => `<span class="af-badge${tone ? ' ' + esc(tone) : ''}">${icon(ico || (tone === 'warn' ? 'warn' : ''))}${esc(text)}</span>`;
export const ribbon = text => `<span class="af-ribbon">${esc(text)}</span>`;
/** Estado vacío con dibujo. action: {id, text} pone un botón. */
export const emptyState = ({ title = '', text = '', action = null }) => `<div class="empty">${title ? `<b>${esc(title)}</b>` : ''}<span>${esc(text)}</span>${action ? `<button class="btn" id="${esc(action.id)}">${esc(action.text)}</button>` : ''}</div>`;
/** Lugar de lo que está por llegar. kind: 'row', 'card' o 'line'. */
export const skeleton = (n = 3, kind = 'row') => `<div class="${kind === 'card' ? 'grid' : ''}" role="status" aria-label="Cargando…">${`<div class="af-skel" data-kind="${esc(kind)}"></div>`.repeat(n)}</div>`;
/** Tarjeta con imagen. src: dirección completa; rar: rareza; attrs: datos del botón ({ u: id } -> data-u). */
export function card({ src = '', name, sub = '', rar = '', rib = '', attrs = {} }) {
  const data = Object.entries(attrs).map(([k, v]) => ` data-${esc(k)}="${esc(v)}"`).join(''), r = rarityKey(rar);
  return `<button class="af-card"${r ? ` data-rar="${r}"` : ''}${data}>${rib ? ribbon(rib) : ''}<span class="af-pic">${src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">` : ''}</span><span class="af-card-b"><b data-no-tr>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
}

/* ---------- iconos en la página ---------- */
/** El símbolo de texto se queda escondido: el buscador rápido lo usa para saber qué icono toca. */
function dress(el, name) {
  if (!hasIcon(name) || el.querySelector('.ic')) return;
  const old = el.textContent.trim();
  el.innerHTML = (old ? `<span hidden>${esc(old)}</span>` : '') + icon(name);
}
/** Pone los iconos de lo que haya dentro de root: menú, [data-ico] y los símbolos de texto de Inicio y del buscador. */
export function paintIcons(root = document) {
  for (const el of root.querySelectorAll('.nav-btn .ico')) dress(el, el.dataset.ico || (hasIcon(el.parentElement.dataset.view) ? el.parentElement.dataset.view : SYMBOLS[el.textContent.trim()]));
  for (const el of root.querySelectorAll('[data-ico]')) dress(el, el.dataset.ico);
  for (const el of root.querySelectorAll('.h-ico, .fd-row > i')) dress(el, SYMBOLS[el.textContent.trim()]);
  for (const el of root.querySelectorAll('.h-tile[data-jump]')) if (!el.querySelector('.ic')) el.insertAdjacentHTML('beforeend', icon(el.dataset.jump));
}

/* ---------- entrada de la sección ---------- */
let last = '', timer;
function enter() {
  const v = document.querySelector('.view.active');
  if (!v || v.id === last) return;
  document.querySelector('.view.af-enter')?.classList.remove('af-enter');
  last = v.id;
  if (document.documentElement.classList.contains('away')) return;
  v.classList.add('af-enter');
  clearTimeout(timer); timer = setTimeout(() => v.classList.remove('af-enter'), 800);
}

/** Una sola vez, al abrir. onMotion: se llama si cambias en Windows «Efectos de animación» con la app abierta. */
export function bindLook({ onMotion } = {}) {
  paintIcons();
  // Inicio y el buscador se vuelven a dibujar enteros: basta mirar cuando cambian sus hijos directos.
  for (const id of ['home', 'fd-list']) {
    const el = document.getElementById(id);
    if (el) { paintIcons(el); new MutationObserver(() => paintIcons(el)).observe(el, { childList: true }); }
  }
  document.querySelector('.nav')?.addEventListener('click', enter);   // corre después del botón, ya con la sección cambiada
  enter();
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => onMotion?.());
}
