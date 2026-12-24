// Idiomas. La app está escrita en español; el inglés vive en ../i18n/en.js y, por tema, en ../i18n/en/*.js.
// En inglés, un traductor revisa cada texto que aparece en pantalla y lo cambia por su versión del diccionario.
import { EN as BASE } from '../i18n/en.js';
import market from '../i18n/en/market.js';
import look from '../i18n/en/look.js';
import lookB from '../i18n/en/look-b.js';
import lookA from '../i18n/en/look-a.js';
import builds from '../i18n/en/builds.js';
import rivens from '../i18n/en/rivens.js';
import collection from '../i18n/en/collection.js';
import trade2 from '../i18n/en/trade2.js';
import sheet from '../i18n/en/sheet.js';
import inventory from '../i18n/en/inventory.js';
import relicPlan from '../i18n/en/relic-plan.js';
import ledger from '../i18n/en/ledger.js';
import rivenWatch from '../i18n/en/riven-watch.js';
import skybar from '../i18n/en/skybar.js';

// Si un texto está en dos archivos, gana el del tema.
const EN = { ...BASE, ...market, ...look, ...lookB, ...lookA, ...builds, ...rivens, ...rivenWatch, ...sheet, ...inventory, ...relicPlan, ...trade2, ...collection, ...ledger, ...skybar };

const KEY = 'alphafang.lang';
export const LANGS = { es: 'Español', en: 'English' };
export let lang = localStorage.getItem(KEY) || ((navigator.language || 'es').startsWith('es') ? 'es' : 'en');
if (!LANGS[lang]) lang = 'es';
/** Formato de fechas y números según el idioma. */
export const locale = () => (lang === 'en' ? 'en-US' : 'es-MX');

export function setLang(l) {
  if (!LANGS[l] || l === lang) return;
  localStorage.setItem(KEY, l);
  location.reload();
}

// Diccionario: textos fijos y plantillas con {1}, {2}… (lo que va en {n} también se traduce).
const exact = new Map(), patterns = [];
for (const [es, en] of Object.entries(EN)) {
  if (/\{\d\}/.test(es)) {
    const order = [];
    const src = es.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\d)\}/g, (_, n) => { order.push(+n); return '([\\s\\S]*?)'; });
    patterns.push({ re: new RegExp('^' + src + '$'), order, en, lit: es.replace(/\{\d\}/g, '').length });
  } else exact.set(es, en);
}
patterns.sort((a, b) => b.lit - a.lit);   // las plantillas más específicas primero

const missing = new Set();
const SPANISH = /[áéíóúñ¿¡]|\b(de|la|el|los|las|que|para|con|sin|tu|tus|ya|se|lo|en|un|una|por|hay|aún)\b/i;

/** Traduce un texto (sin espacios a los lados). Devuelve el mismo texto si no hay traducción. */
export function tr(s, depth = 0) {
  if (lang === 'es' || !s || depth > 4) return s;
  const hit = exact.get(s);
  if (hit !== undefined) return hit;
  if (!/[A-Za-zÁÉÍÓÚáéíóúñ]/.test(s)) return s;
  for (const p of patterns) {
    const m = p.re.exec(s);
    if (!m) continue;
    // Si un pedazo sigue en español sin traducción, esta plantilla no era la buena (p. ej. «{1} de {2}» en una frase larga).
    const caps = m.slice(1).map(c => keepSpace(c ?? '', depth + 1));
    if (m.slice(1).some((c, i) => c && SPANISH.test(c) && caps[i] === c)) continue;
    return p.en.replace(/\{(\d)\}/g, (_, n) => caps[p.order.indexOf(+n)] ?? '');
  }
  // Textos compuestos («Soma — Sin marcar», «Rifle · En la bóveda»): se traduce cada pedazo.
  for (const sep of [' — ', ' · ', ', ', ': ']) {
    if (!s.includes(sep)) continue;
    const parts = s.split(sep), out = parts.map(p => tr(p, depth + 1));
    if (out.some((p, i) => p !== parts[i])) return out.join(sep);
  }
  if (SPANISH.test(s)) missing.add(s);
  return s;
}
const keepSpace = (s, depth) => {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  return m[1] + tr(m[2], depth) + m[3];
};
/** Para textos que no van a pantalla (avisos de Windows, portapapeles, preguntas). */
export const t = s => keepSpace(String(s), 0);

const ATTRS = ['placeholder', 'title', 'aria-label', 'aria-valuetext', 'alt'];
function translateTree(root) {
  if (root.nodeType === 3) { fixText(root); return; }
  if (root.nodeType !== 1 || root.closest?.('script, style, [data-no-tr]') || root.parentElement?.closest('textarea')) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = root; n; n = walk.nextNode()) {
    if (n.nodeType === 3) fixText(n);
    else {
      if (n.matches('script, style, [data-no-tr]')) continue;   // de un textarea se traduce la pista, no lo que escribes
      for (const a of ATTRS) if (n.hasAttribute(a)) { const v = n.getAttribute(a), w = t(v); if (w !== v) n.setAttribute(a, w); }
      if (n.tagName === 'OPTION' || (n.tagName === 'INPUT' && n.type === 'button')) { /* su texto es un nodo de texto */ }
    }
  }
}
function fixText(node) {
  const v = node.nodeValue;
  if (!v || !v.trim() || node.parentElement?.closest('script, style, textarea, [data-no-tr]')) return;
  const w = t(v.replace(/\s+/g, ' '));
  if (w !== v.replace(/\s+/g, ' ')) node.nodeValue = w;
}

/** Arranca el traductor: traduce lo que ya hay y lo que se vaya dibujando. */
export function startI18n() {
  document.documentElement.lang = lang;
  if (lang === 'es') return;
  document.title = t(document.title);
  translateTree(document.body);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') { const v = m.target.getAttribute(m.attributeName); const w = v && t(v); if (w && w !== v) m.target.setAttribute(m.attributeName, w); }
      else m.addedNodes.forEach(translateTree);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  window.__i18nMissing = missing;   // para revisar textos sin traducir
}
