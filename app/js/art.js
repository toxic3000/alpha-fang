// Dibujos con significado: eras de las reliquias, tipo de equipo, ciclos y anillos de avance (las clases están en css/look-b.css).
//   eraIcon('Axi')   catIcon('melee')   scene('cetusCycle', 'night')   ring(.5, { text: '50 %' })
// Lo que lleva from y to avanza solo con el reloj: app.js llama a runClocks() cada segundo.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = v => Math.min(1, Math.max(0, Number(v) || 0));

export const ERAS = ['Lith', 'Meso', 'Neo', 'Axi', 'Requiem', 'Omnia', 'Vanguard'];
export const CATS = ['all', 'warframes', 'primary', 'secondary', 'melee', 'companions', 'companion_weapons', 'archwing'];
/** Símbolo de la era. Siempre va junto a su nombre: por eso es decorativo. */
export const eraIcon = e => (ERAS.includes(e) ? `<span class="era" data-tier="${e}" aria-hidden="true"></span>` : '');
export const catIcon = c => (CATS.includes(c) ? `<span class="cat" data-c="${c}" aria-hidden="true"></span>` : '');

const SCENES = {
  cetusCycle: ['cetus', 'day', 'night'], vallisCycle: ['vallis', 'warm', 'cold'], cambionCycle: ['cambion', 'fass', 'vome'],
  zarimanCycle: ['zariman', 'corpus', 'grineer'], earthCycle: ['earth', 'day', 'night'], duviriCycle: ['duviri', 'joy', 'anger', 'envy', 'sorrow', 'fear'],
};
export const sceneNames = () => [...Object.values(SCENES).flatMap(([n, ...s]) => s.map(x => `${n}-${x}`)), 'baro', 'sortie', 'archon'];
const pic = n => `<span class="w-art"><img src="img/world/${n}.svg" alt="" loading="lazy" decoding="async"></span>`;
/** Ilustración de un ciclo; si llega un estado que no conocemos, nada. */
export function scene(cycle, state) {
  const s = Object.hasOwn(SCENES, cycle) ? SCENES[cycle] : null;
  return s && s.indexOf(state) > 0 ? pic(`${s[0]}-${state}`) : '';
}
export const poster = n => (['baro', 'sortie', 'archon'].includes(n) ? pic(n) : '');

/* ---------- avance ---------- */
/** Qué parte va de un tiempo, de 0 a 1. */
export const partOf = (from, to, now = Date.now()) => (to > from ? clamp((now - from) / (to - from)) : +(now >= to));
const meter = (v, label, clock) => `style="--v:${+clamp(v).toFixed(4)}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(clamp(v) * 100)}" aria-label="${esc(label)}"${clock ? ` data-from="${+clock[0]}" data-to="${+clock[1]}"` : ''}`;
/** Anillo. html: lo que va en medio, ya escapado; clock: [inicio, fin] en ms si avanza con el reloj. */
export const ring = (v, { html = '', label = 'Avance', clock = null, cls = '' } = {}) => `<div class="ring${cls ? ' ' + esc(cls) : ''}${clamp(clock ? partOf(...clock) : v) >= 1 ? ' full' : ''}" ${meter(clock ? partOf(...clock) : v, label, clock)}><span>${html}</span></div>`;
/** Barra que avanza con el reloj. */
export const timeBar = (from, to, label = 'Avance') => `<div class="af-bar thin" ${meter(partOf(from, to), label, [from, to])}><i></i></div>`;
/** Mueve los anillos y barras con reloj. Solo toca los que cambiaron. */
export function runClocks(root = document, now = Date.now()) {
  for (const el of root.querySelectorAll('[data-from][data-to]')) {
    const v = partOf(+el.dataset.from, +el.dataset.to, now), s = v.toFixed(3), pc = String(Math.round(v * 100));
    if (el.dataset.at === s) continue;
    el.dataset.at = s; el.style.setProperty('--v', s); el.setAttribute('aria-valuenow', pc);
    if (el.classList.contains('ring')) { el.classList.toggle('full', v >= 1); const p = el.querySelector('[data-pc]'); if (p) p.textContent = `${pc} %`; }
  }
}
