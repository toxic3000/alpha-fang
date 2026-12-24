// Iconos propios de Alfa Fang: secciones, acciones, polaridades, daño y rarezas. Trazo de 24×24 en el color del texto;
// el núcleo relleno usa --ico2 si existe (en el menú, el color secundario). Dibujados aquí: nada viene del juego ni de otros programas.
//   icon('relics')                         decorativo, va junto a un texto
//   icon('refresh', { label: 'Actualizar' })   solo, sin texto al lado: la etiqueta la lee el lector de pantalla
//   polIcon('madurai')   dmgIcon('heat')   rarity('rare')  -> insignia con forma y nombre
const S = d => `<path d="${d}"/>`;                                                        // trazo
const F = d => `<path d="${d}" fill="var(--ico2,currentColor)" stroke="none"/>`;          // núcleo
const turn = (n, body) => Array.from({ length: n }, (_, k) => `<g transform="rotate(${360 / n * k} 12 12)">${body}</g>`).join('');

const PLAIN = {
  /* ---------- secciones (mismo nombre que data-view) ---------- */
  home: S('M4 10.5 12 3l8 7.5V18l-3 3H7l-3-3Z') + F('M12 10l3 4-3 4-3-4Z'),
  routine: S('M7 4h13v13l-3 3H4V7Z M8 12.2l3 3 5.5-6.4'),
  next: S('M4 5h4l6 7-6 7H4l6-7Z') + F('M18.5 8.5l3 3.5-3 3.5-3-3.5Z'),
  arsenal: S('M12 2.5 14.5 6v9h-5V6Z M5 11l2 4h10l2-4 M12 15v6 M9.5 21.2h5'),
  relics: S('M12 2l5.5 4.5v11L12 22l-5.5-4.5v-11Z M6.5 9 12 6.5 17.5 9 M6.5 15l5.5 2.5 5.5-2.5') + F('M12 9.4l2 2.6-2 2.6-2-2.6Z'),
  world: S('M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z M5.6 8.6 2 12l3.6 3.4 M18.4 8.6 22 12l-3.6 3.4') + F('M12 6a6 6 0 0 1 0 12Z'),
  goals: S('M12 2.5 21.5 12 12 21.5 2.5 12Z M12 7.2 16.8 12 12 16.8 7.2 12Z') + F('M12 10.2 13.8 12 12 13.8 10.2 12Z'),
  inventory: S('M3.5 9.5h17V20h-17Z M5.6 9.5 7.4 4h9.2l1.8 5.5 M3.5 13.5h5.7 M14.8 13.5h5.7') + F('M12 10.4l2.8 3.1-2.8 3.1-2.8-3.1Z'),
  mastery: S('M4.5 14.5 12 8.5l7.5 6 M4.5 20.5l7.5-6 7.5 6') + F('M12 1.6l2.4 2.7L12 7 9.6 4.3Z'),
  market: S('M12 2.5 20.2 7.2v9.6L12 21.5l-8.2-4.7V7.2Z M8 10.6h7.6l-2.2-2.2 M16 13.4H8.4l2.2 2.2'),
  builds: S('M4 4h6v6H4Z M14 4h6v6h-6Z M4 14h6v6H4Z M10 7h4 M7 10v4') + F('M17 13.2l3.8 3.8-3.8 3.8-3.8-3.8Z'),
  foundry: S('M5.5 3h13 M5.5 21h13 M7.5 3v4.5L12 12l-4.5 4.5V21 M16.5 3v4.5L12 12l4.5 4.5V21') + F('M12 15.2l3 4.3H9Z'),
  trial: S('M8 3H4.5L3 4.5V8 M16 3h3.5L21 4.5V8 M8 21H4.5L3 19.5V16 M16 21h3.5l1.5-1.5V16 M8 12.3l3 3 5-6.2'),
  settings: S('M12 2.5 20.2 7.2v9.6L12 21.5l-8.2-4.7V7.2Z M12 12 3.8 16.8') + F('M12 12V2.5l8.2 4.7v9.6Z'),
  account: S('M12 3l6 4v5l-3 6.5H9L6 12V7Z M8.6 10.6 12 12.8l3.4-2.2 M12 12.8v5.7 M3 9.5v4l2.6 5 M21 9.5v4l-2.6 5'),
  rivens: S('M12.5 2.5 19 9l-5.5 12.5L5.5 14Z M12.5 2.5l-2 8 3 2.6v8.4 M5.5 14l5-3.5 M13.5 13.1 19 9') + F('M20.4 15.4l1.6 2.1-1.6 2.1-1.6-2.1Z'),
  collection: S('M8 7h10.5L20.5 9v12H10l-2-2Z M4.5 17V3.5H16') + F('M14.2 10.6l2.7 3.4-2.7 3.4-2.7-3.4Z'),
  trade: S('M3 8h15l-3.6-4 M21 16H6l3.6 4') + F('M12 10.2l1.8 1.8-1.8 1.8-1.8-1.8Z'),
  alarms: S('M12 3l5.5 4v7l2 3.5h-15l2-3.5V7Z') + F('M9.6 19.5h4.8L12 22Z'),
  session: S('M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3Z M12 7.5V12l3.5 2.6'),
  progress: S('M4 3v17h17 M7.5 15.5l4-5 3 2.5 4.2-5.8') + F('M19.4 3.6l2.1 2.4-2.1 2.4L17.3 6Z'),
  mods: S('M7 3h10l2 2.5v13L17 21H7l-2-2.5v-13Z M8 15h8 M9.5 18h5') + F('M12 5.8l2.7 3.2-2.7 3.2L9.3 9Z'),
  arcanes: S('M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8Z') + F('M12 9.8l2.2 2.2-2.2 2.2L9.8 12Z'),

  /* ---------- acciones ---------- */
  search: S('M10.5 3.8l6.7 6.7-6.7 6.7-6.7-6.7Z M14 14l6.8 6.8'),
  mini: S('M3 5h18v14H3Z') + F('M12 12h6.5v4.5H12Z'),
  refresh: S('M19.4 9A8 8 0 0 0 5 8.4 M4.6 15A8 8 0 0 0 19 15.6 M5 3.8v4.6h4.6 M19 20.2v-4.6h-4.6'),
  close: S('M5.5 5.5l13 13 M18.5 5.5l-13 13'),
  check: S('M4.5 12.5l5 5L19.5 6.5'),
  plus: S('M12 4.5v15 M4.5 12h15'),
  minus: S('M4.5 12h15'),
  edit: S('M15.5 4 20 8.5 8.5 20H4v-4.5Z M12.8 6.7l4.5 4.5'),
  trash: S('M4 6.5h16 M9 6.5v-3h6v3 M6.5 6.5l1 14h9l1-14 M10.5 10.5v6 M13.5 10.5v6'),
  copy: S('M9 8h9l2 2v11H9Z M5 16V3h10'),
  upload: S('M12 15V3.5 M7.5 8 12 3.5 16.5 8 M4 14v6.5h16V14'),
  download: S('M12 3.5V15 M7.5 10.5 12 15l4.5-4.5 M4 14v6.5h16V14'),
  star: S('M12 2.8l2.6 6 6.6.6-5 4.3 1.5 6.5-5.7-3.4-5.7 3.4 1.5-6.5-5-4.3 6.6-.6Z'),
  'star-on': F('M12 2.8l2.6 6 6.6.6-5 4.3 1.5 6.5-5.7-3.4-5.7 3.4 1.5-6.5-5-4.3 6.6-.6Z'),
  play: S('M7 4l12 8-12 8Z'),
  pause: S('M8.5 5v14 M15.5 5v14'),
  stop: S('M7.5 5h11.5v11.5L16.5 19H5V7.5Z'),
  external: S('M10 5H4.5v14.5H19V14 M13.5 4H20v6.5 M20 4l-9 9'),
  back: S('M14.5 5l-7 7 7 7'),
  go: S('M9.5 5l7 7-7 7'),
  down: S('M5 8.5l7 7 7-7'),
  up: S('M5 15.5l7-7 7 7'),
  undo: S('M4 9h10.5l5 5v.8l-5 5H8 M8 5 4 9l4 4'),
  filter: S('M3.5 5h17L14 13v6.5l-4-2V13Z'),
  sort: S('M8 4v15.5 M4.5 16 8 19.5l3.5-3.5 M16 20V4.5 M12.5 8 16 4.5 19.5 8'),
  folder: S('M3 19.5V5h6.5l2 2.5H21v12Z'),
  scan: S('M8 3.5H3.5V8 M16 3.5h4.5V8 M8 20.5H3.5V16 M16 20.5h4.5V16 M3 12h18'),
  warn: S('M12 3.5 21.5 20h-19Z M12 9.5v5') + F('M11 16h2v2h-2Z'),
  info: S('M12 2.5 21.5 12 12 21.5 2.5 12Z M12 11v5.5') + F('M11 7.2h2v2h-2Z'),
  lock: S('M5.5 10.5h13v10h-13Z M8 10.5V7l4-3.5L16 7v3.5') + F('M12 13l1.7 2.5L12 18l-1.7-2.5Z'),
  eye: S('M2.5 12 8 6.5h8l5.5 5.5-5.5 5.5H8Z') + F('M12 9.2l2.4 2.8-2.4 2.8L9.6 12Z'),
  note: S('M5 3.5h10l4 4v13H5Z M8.5 11h7 M8.5 15h5'),
  reward: S('M8 4h8l5 5.5L12 21 3 9.5Z M3 9.5h18 M8 4l4 5.5L16 4 M12 9.5V21'),
  forma: S('M4 8l8-5 8 5-8 5Z M4 12l8 5 8-5 M4 16l8 5 8-5'),
  fit: S('M3.5 12h17 M12 2.5v6 M8.8 5.6 12 8.8l3.2-3.2 M12 21.5v-6 M8.8 18.4 12 15.2l3.2 3.2') + F('M3.5 9.8 5.7 12l-2.2 2.2L1.3 12Z M20.5 9.8l2.2 2.2-2.2 2.2-2.2-2.2Z'),   // acomodar: apretar hasta que quepa
  plat: S('M8 3.5h8L21 12l-5 8.5H8L3 12Z') + F('M12 8l3 4-3 4-3-4Z'),
  ducat: S('M12 2.5 21 12l-9 9.5L3 12Z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z'),
  credits: S('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M15.5 9 13 7h-2L8.5 9v6l2.5 2h2l2.5-2'),
  endo: S('M12 2.5 18.5 9v6L12 21.5 5.5 15V9Z M12 2.5V9 M5.5 15 12 9l6.5 6'),
};

/* ---------- polaridades: el nombre del juego y un trazo nuestro que lo recuerda ---------- */
const POL = {
  madurai: ['Madurai', S('M4 5l8 14.5L20 5 M9 5l3 5.5L15 5')],
  vazarin: ['Vazarin', S('M6 4h6l6.5 6v4L12 20H6Z M10 9v6')],
  naramon: ['Naramon', S('M3 9h14.5L21 12l-3.5 3H3l3-3Z')],
  zenurik: ['Zenurik', S('M4 5h12.5l3.5 3 M4 10.5h12.5l3.5 3 M4 16h12.5l3.5 3')],
  unairu: ['Unairu', S('M6 4v9l6 7 6-7V4 M3 11h18')],
  penjaga: ['Penjaga', S('M5 4l7 8 7-8 M12 12v8.5')],
  umbra: ['Umbra', S('M4 4h4.5v2.5L5 11v5l4 4.5h6l4-4.5v-5l-3.5-4.5V4H20')],
  universal: ['Universal', F('M12 2.5 14 10l7.5 2-7.5 2-2 7.5L10 14l-7.5-2L10 10Z')],
};

/* ---------- tipos de daño ---------- */
const DMG = {
  impact: ['Impacto', S('M3 12h10 M9 7l5 5-5 5 M18.5 3.5v17 M21.5 7v10')],
  puncture: ['Perforación', S('M3 21 14.5 9.5') + F('M21.5 2.5 19 12l-7-7Z')],
  slash: ['Cortante', S('M3.5 16 13 3.5 M7 20.5l12.5-16 M13.5 20.5l7-9')],
  heat: ['Calor', S('M12.5 2.5 17.5 9.5 19 15l-3.5 6h-7L5 15l2-5 2.6 2.6Z') + F('M12 14l2.2 3.5L12 21l-2.2-3.5Z')],
  cold: ['Frío', S('M12 2.5v19 M3.8 7.2l16.4 9.6 M20.2 7.2 3.8 16.8 M9.3 3.8 12 6.4l2.7-2.6 M9.3 20.2l2.7-2.6 2.7 2.6')],
  electricity: ['Electricidad', S('M14 2.5 5.5 13.5H11L9.5 21.5 18.5 10H13Z')],
  toxin: ['Toxina', S('M12 2.5l6.5 10v4L14.5 21h-5l-4-4.5v-4Z') + F('M12 11l2.4 3-2.4 3-2.4-3Z')],
  blast: ['Explosión', turn(8, S('M12 2v4.2')) + F('M12 8l4 4-4 4-4-4Z')],
  radiation: ['Radiación', turn(3, S('M7.6 3.5h8.8l-3 5.3h-2.8Z')) + F('M12 10.2l1.8 1.8-1.8 1.8-1.8-1.8Z')],
  gas: ['Gas', S('M3.5 8H15l2.5-3.5 M3.5 12h16.5 M6.5 16h10.5l3 3.5') + F('M4.5 17.6l1.8 1.9-1.8 1.9-1.8-1.9Z')],
  magnetic: ['Magnético', S('M4.5 4h5v9l2.5 2.5 2.5-2.5V4h5v10.5L14.5 20.5h-5l-5-6Z M4.5 8h5 M14.5 8h5')],
  viral: ['Viral', S('M12 7l4.3 2.5v5L12 17l-4.3-2.5v-5Z') + turn(6, S('M12 7V3 M10.6 2.8h2.8')) + F('M12 10.2l1.6 1.8-1.6 1.8-1.6-1.8Z')],
  corrosive: ['Corrosivo', S('M3 14h4.5l2 3.5h5l2-3.5H21v6.5H3Z') + F('M12 2.5l3.2 5.8-3.2 3.7-3.2-3.7Z')],
  void: ['Vacío', S('M12 2l4 10-4 10-4-10Z M3.5 7.5 6 12l-2.5 4.5 M20.5 7.5 18 12l2.5 4.5')],
  tau: ['Tau', S('M4 8.5 6 5h14l-1.5 3.5Z M12.5 8.5V17l2.5 3.5')],
  true: ['Verdadero', S('M12 2.5 20 7v5.5l-8 9-8-9V7Z M12 8v8 M8.5 12h7')],
};

/* ---------- rarezas: cada una con su forma, no solo su color ---------- */
const RAR = {
  common: ['Común', F('M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z')],
  uncommon: ['Poco común', F('M12 4.5 20.5 19h-17Z')],
  rare: ['Raro', F('M12 2.5 20 12l-8 9.5L4 12Z')],
  legendary: ['Legendario', F('M12 1.5 14.6 9.4 22.5 12l-7.9 2.6L12 22.5l-2.6-7.9L1.5 12l7.9-2.6Z')],
  prime: ['Prime', F('M2.5 7.5l5 4L12 3.5l4.5 8 5-4L19 20H5Z')],
  riven: ['Riven', F('M10.5 2v16.5L3 11Z M13.5 5.5 21 13l-7.5 9Z')],
};
const RAR_KEY = { c: 'common', u: 'uncommon', r: 'rare', l: 'legendary', 'poco común': 'uncommon', común: 'common', raro: 'rare', legendario: 'legendary' };

const ICONS = { ...PLAIN };
for (const [pre, set] of [['pol-', POL], ['dmg-', DMG], ['rar-', RAR]]) for (const k in set) ICONS[pre + k] = set[k][1];
export const iconNames = () => Object.keys(ICONS);
export const hasIcon = n => Object.hasOwn(ICONS, n ?? '');

const attr = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** El icono como texto para innerHTML. Si no existe, nada: el texto de al lado se queda igual. */
export function icon(name, { cls = '', label = '' } = {}) {
  if (!hasIcon(name)) return '';
  return `<svg class="ic${cls ? ' ' + attr(cls) : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="miter" ${label ? `role="img" aria-label="${attr(label)}"` : 'aria-hidden="true"'} focusable="false">${ICONS[name]}</svg>`;
}

export const POL_NAMES = Object.fromEntries(Object.entries(POL).map(([k, v]) => [k, v[0]]));
export const DMG_NAMES = Object.fromEntries(Object.entries(DMG).map(([k, v]) => [k, v[0]]));
export const RAR_NAMES = Object.fromEntries(Object.entries(RAR).map(([k, v]) => [k, v[0]]));
const known = (set, k) => (Object.hasOwn(set, String(k ?? '').toLowerCase()) ? String(k).toLowerCase() : null);

/** Polaridad: marco con su símbolo; el nombre va en la etiqueta. */
export function polIcon(p) {
  const k = known(POL, p), n = k ? POL[k][0] : 'Sin polaridad';
  return `<span class="af-pol" data-pol="${k || 'none'}" role="img" aria-label="${n}" title="${n}">${k ? icon('pol-' + k) : '·'}</span>`;
}
/** Tipo de daño. text: con su nombre al lado (así se usa si el icono va solo en una fila). */
export function dmgIcon(d, { text = false } = {}) {
  const k = known(DMG, d);
  if (!k) return '';
  return text ? `<span class="af-dmg" data-dmg="${k}">${icon('dmg-' + k)}<span>${DMG[k][0]}</span></span>` : `<span class="af-dmg" data-dmg="${k}" title="${DMG[k][0]}">${icon('dmg-' + k, { label: DMG[k][0] })}</span>`;
}
/** 'Rare', 'RARE', 'R' o 'Raro' -> 'rare'. null si no se conoce. */
export const rarityKey = r => { const k = String(r ?? '').trim().toLowerCase(); return known(RAR, k) || (Object.hasOwn(RAR_KEY, k) ? RAR_KEY[k] : null); };
/** Insignia de rareza: forma + nombre. */
export function rarity(r) {
  const k = rarityKey(r);
  return k ? `<span class="af-rar" data-rar="${k}">${icon('rar-' + k)}<span>${RAR[k][0]}</span></span>` : '';
}

/** Los símbolos de texto que se usaban antes y su icono. */
export const SYMBOLS = { '⌂': 'home', '☑': 'routine', '➤': 'next', '◈': 'arsenal', '⬡': 'relics', '◐': 'world', '◎': 'goals', '◇': 'market', '⚙': 'builds', '⧗': 'foundry', '✓': 'trial', '✦': 'settings', '◉': 'account', '▶': 'play', '↗': 'progress' };
