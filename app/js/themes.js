// Temas espaciales de Alfa Fang. Sin verdes, a pedido.
export const THEMES = [
  { id: 'vacio', name: 'Vacío Orokin', desc: 'Negro profundo y oro',
    bg: '#06070c', bg2: '#0e1122', surface: '#11152a', surface2: '#181d38', border: '#272d4f',
    text: '#eceefa', muted: '#8e95ba', accent: '#d9b26a', accent2: '#7aa7ff' },
  { id: 'nebulosa', name: 'Nebulosa', desc: 'Violeta y magenta',
    bg: '#09060f', bg2: '#170c26', surface: '#170f28', surface2: '#211538', border: '#36244f',
    text: '#f1eafd', muted: '#a593c4', accent: '#b57bff', accent2: '#ff6ec7' },
  { id: 'lotus', name: 'Lotus', desc: 'Azul marino y cian',
    bg: '#040913', bg2: '#0a1830', surface: '#0d1a30', surface2: '#12223e', border: '#1f3558',
    text: '#e6f1ff', muted: '#86a0c4', accent: '#5cc8ff', accent2: '#8f9bff' },
  { id: 'eclipse', name: 'Eclipse', desc: 'Corona de sol, ámbar',
    bg: '#0a0706', bg2: '#1c0f0a', surface: '#1a110d', surface2: '#251812', border: '#3d281d',
    text: '#fbeee6', muted: '#b39684', accent: '#ff8a3d', accent2: '#ffd36b' },
  { id: 'kuva', name: 'Marea Kuva', desc: 'Rojo carmesí',
    bg: '#0b0507', bg2: '#1e0a10', surface: '#1b0c12', surface2: '#26111a', border: '#42202d',
    text: '#fdecef', muted: '#bb8e99', accent: '#ff3d5a', accent2: '#ff9fb0' },
  { id: 'polar', name: 'Estrella polar', desc: 'Hielo y plata',
    bg: '#06080d', bg2: '#0e1520', surface: '#111925', surface2: '#172131', border: '#26344a',
    text: '#eef4ff', muted: '#94a4bc', accent: '#cfe3ff', accent2: '#6fa8ff' },
  { id: 'abismo', name: 'Abismo', desc: 'Índigo casi negro',
    bg: '#030308', bg2: '#0a0a1c', surface: '#0d0d20', surface2: '#14142c', border: '#24244a',
    text: '#e7e7ff', muted: '#8a8ab8', accent: '#7c7cff', accent2: '#c08bff' },
  { id: 'orokin', name: 'Orokin claro', desc: 'Marfil y oro (modo claro)', light: true,
    bg: '#f2eee5', bg2: '#e6e0d2', surface: '#fbf9f4', surface2: '#ffffff', border: '#d9d0bd',
    text: '#1f1b14', muted: '#635b4c', accent: '#7c5a16', accent2: '#355896' },
];

// motion es la opción de siempre (sin animaciones); fx, el nivel elegido: 'full', 'soft', 'off' o null si nunca se ha elegido.
export const DEFAULT_LOOK = { theme: 'vacio', accent: null, accent2: null, glow: 55, radius: 12, card: 170, stars: true, motion: true, fx: null, zoom: 100, contrast: false };

export const FX = {
  full: ['Completo', 'Las listas entran una tras otra, lo raro brilla con su color y las estrellas se mueven los primeros minutos.'],
  soft: ['Suave', 'Solo fundidos cortos al cambiar de sección.'],
  off: ['Apagado', 'Nada se mueve.'],
};
/** ¿Windows pide menos movimiento? */
export const lessMotion = () => !!globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Nivel de efectos que toca. Lo que ya tenías sin animaciones sigue sin ellas; si no has elegido, manda Windows. */
export function fxLevel(look, less = lessMotion()) {
  if (look.motion === false) return 'off';
  if (Object.hasOwn(FX, look.fx ?? '')) return look.fx;
  return less ? 'off' : 'full';
}
/** El cambio que se guarda al elegir un nivel. */
export const fxChange = level => ({ fx: Object.hasOwn(FX, level) ? level : 'full', motion: level !== 'off' });

const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = hex => { const [r, g, b] = rgbOf(hex).map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** Contraste entre dos colores (WCAG), de 1 a 21. */
const contrast = (a, b) => { const x = lum(a) + 0.05, y = lum(b) + 0.05; return x > y ? x / y : y / x; };
/** Texto oscuro o claro sobre un color: el que mejor se lea. Con estos dos, el mejor siempre llega a 4.5:1. */
export const onColor = hex => (contrast(hex, '#060401') > contrast(hex, '#ffffff') ? '#060401' : '#ffffff');
/** El mismo color para texto: si elegiste uno que no se lee en este tema, se acerca al del texto hasta llegar a 4.5:1. */
export function textColor(hex, t) {
  const from = rgbOf(hex), to = rgbOf(t.text);
  for (let p = 0; p < 1; p += 0.05) {
    const c = '#' + from.map((v, i) => Math.round(v + (to[i] - v) * p).toString(16).padStart(2, '0')).join('');
    if (['bg', 'bg2', 'surface', 'surface2'].every(k => contrast(c, t[k]) >= 4.5)) return c;
  }
  return t.text;
}

export function applyLook(look) {
  const t = THEMES.find(x => x.id === look.theme) || THEMES[0];
  const accent = look.accent || t.accent;
  const accent2 = look.accent2 || t.accent2;
  const s = document.documentElement.style;
  for (const k of ['bg', 'bg2', 'surface', 'surface2', 'border', 'text', 'muted']) s.setProperty('--' + k, t[k]);
  if (look.contrast) {   // los grises y los bordes se acercan al color del texto
    s.setProperty('--muted', `color-mix(in oklab, ${t.muted} 35%, ${t.text})`);
    s.setProperty('--border', `color-mix(in oklab, ${t.border} 55%, ${t.text})`);
  }
  document.documentElement.classList.toggle('contrast', !!look.contrast);
  s.setProperty('--accent', accent);
  s.setProperty('--accent2', accent2);
  s.setProperty('--on-accent', onColor(accent));
  s.setProperty('--on-accent2', onColor(accent2));
  s.setProperty('--accent-text', textColor(accent, t));
  s.setProperty('--accent2-text', textColor(accent2, t));
  s.setProperty('--glow', String(look.glow / 100));
  s.setProperty('--radius', look.radius + 'px');
  s.setProperty('--card', look.card + 'px');
  const c = document.documentElement.classList;
  c.toggle('no-stars', !look.stars);
  const fx = fxLevel(look);
  c.toggle('no-motion', fx === 'off');
  for (const k in FX) c.toggle('fx-' + k, k === fx);
  c.toggle('fx-set', !!look.fx || look.motion === false);   // lo elegiste tú: gana a lo que pida Windows
  c.toggle('light', !!t.light);
  document.documentElement.style.colorScheme = t.light ? 'light' : 'dark';
  return { accent, accent2, fx };
}
