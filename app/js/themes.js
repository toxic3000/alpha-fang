// Temas espaciales de Alpha Fang. Sin verdes, a pedido.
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
    text: '#1f1b14', muted: '#6c6454', accent: '#8f6a1f', accent2: '#3a5fa8' },
];

export const DEFAULT_LOOK = { theme: 'vacio', accent: null, accent2: null, glow: 55, radius: 12, card: 170, stars: true, motion: true, zoom: 100, contrast: false };

// Texto oscuro o claro sobre el color principal: el que mejor se lea.
export function onColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.0546 > 1.05 / (l + 0.05) ? '#120d02' : '#ffffff';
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
  s.setProperty('--glow', String(look.glow / 100));
  s.setProperty('--radius', look.radius + 'px');
  s.setProperty('--card', look.card + 'px');
  const c = document.documentElement.classList;
  c.toggle('no-stars', !look.stars);
  c.toggle('no-motion', !look.motion);
  c.toggle('light', !!t.light);
  document.documentElement.style.colorScheme = t.light ? 'light' : 'dark';
  return { accent, accent2 };
}
