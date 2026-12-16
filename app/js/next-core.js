// Qué sigue: con qué facilidad se consigue cada cosa. Sin pantalla, para poder probarlo aparte.
import { masteryPoints, xpForRank } from './mastery.js';

const isRelic = l => / Relic$/.test(l);
const isBp = p => (p.en || p.n) === 'Blueprint';
// Esfuerzo base de cada forma; a eso se le suman los intentos que pide la probabilidad de cada pieza.
const BASE = { market: 0, dojo: 20, mission: 25, quest: 40, relic: 60, vendor: 90 };
const ORDER = ['market', 'dojo', 'mission', 'quest', 'relic', 'vendor'];

// Los datos del juego mezclan misiones con compras y eventos. Aquí se separan.
const EVENT = /^(Operational Supply|Operation: |Fomorian|Galleon Of Ghouls|Ghoul |Duviri Murmur|Wolf Of Saturn|Razorback|Conclave|Cephalon Simaris, Unlock through Daily Tribute)/;
const QUEST = /^Cephalon Simaris, (Complete|Unlock through) /;
const SHOP = /^(New Loka|Steel Meridian|Red Veil|Arbiters of Hexis|The Perrin Sequence|Cephalon Suda|Cephalon Simaris|NecraLoid|Solaris United|The Holdfasts|Entrati|Kahl's Garrison|Ventkids|Vox Solaris|The Quills|Ostron|Necraloid|Cavia|The Hex)( \([^)]+\))?(,|$)/;
export const placeKind = l => (EVENT.test(l) ? 'event' : QUEST.test(l) ? 'quest' : SHOP.test(l) ? 'shop' : 'mission');

/**
 * Cómo se consigue un objeto. ctx: {where, byId, relic(nombre)}.
 * way: market | dojo | mission | quest | relic | vendor (recomendable) · vault | baro | lich | sister | zaw | other (no depende solo de ti, o no se sabe).
 */
export function analyze(i, ctx) {
  const w = ctx.where[i.u] || [], ways = new Set(), places = [], relics = [], shops = [], uses = [];
  let cost = 0, vault = false, unknown = false;
  // Lo que se compra ya hecho no tiene piezas: cuenta de dónde sale el objeto.
  for (const p of i.parts.length || w[0] ? i.parts : [{ u: '', n: '', d: i.d || [] }]) {
    if (ctx.byId.has(p.u)) { uses.push(p.u); continue; }
    if (p.res) continue;
    const rel = p.d.filter(d => isRelic(d.l)), mis = p.d.filter(d => !isRelic(d.l) && placeKind(d.l) === 'mission');
    const quest = p.d.some(d => placeKind(d.l) === 'quest'), shop = p.d.find(d => placeKind(d.l) === 'shop');
    if (rel.length) {
      const now = rel.filter(d => { const r = ctx.relic(d.l.replace(/ Relic$/, '')); return r && !r.v; }).sort((a, b) => b.c - a.c)[0];
      if (!now) { vault = true; continue; }
      ways.add('relic'); relics.push(now.l.replace(/ Relic$/, '')); cost += 100 / now.c;
    } else if (mis.length) {
      const best = mis.reduce((a, b) => (b.c > a.c ? b : a));
      ways.add('mission'); places.push(best.l); cost += 100 / best.c;
    } else if (w[0] === 'dojo' || w[0] === 'vendor' || (w[0] === 'market' && isBp(p))) ways.add(w[0]);
    else if (quest) ways.add('quest');
    else if (shop) { ways.add('vendor'); shops.push(shop.l.split(/ \(|,/)[0]); }
    else unknown = true;
  }
  if (!i.parts.length && w[0] === 'vendor') ways.add('vendor');
  // Hecho solo de recursos o de otras armas: cuenta de dónde sale el plano.
  if (!ways.size && !vault && i.parts.length && ['market', 'dojo', 'vendor'].includes(w[0])) ways.add(w[0]);
  if (!ways.size) unknown = true;
  const way = vault ? 'vault' : unknown ? (['baro', 'lich', 'sister', 'zaw'].includes(w[0]) ? w[0] : 'other') : ORDER.filter(k => ways.has(k)).pop();
  const pts = masteryPoints(i);
  return {
    i, way, ways, w, places: [...new Set(places)], relics: [...new Set(relics)], shops: [...new Set(shops)], uses: [...new Set(uses)], pts,
    score: (BASE[way] + cost + uses.length * 15 + (i.c === 'archwing' ? 25 : 10)) * 3000 / pts,
  };
}
export const canRecommend = a => a.way in BASE;

/** Lo que conviene conseguir, del menor esfuerzo por punto de maestría al mayor. */
export function recommend(list, { status, rank = null, hidden = [] }) {
  return list.filter(a => canRecommend(a) && status(a.i.u) === 'none' && (rank == null || a.i.mr <= rank) && !hidden.includes(a.i.u))
    .sort((a, b) => a.score - b.score || a.i.mr - b.i.mr || a.i.n.localeCompare(b.i.n));
}

/** Lo primero de la lista que junta los puntos para subir del rango r al siguiente (xp: los que ya llevas, si se saben). */
export function pathToNext(recs, r, xp = null) {
  const need = xpForRank(r + 1) - Math.max(xp ?? 0, xpForRank(r)), take = [];
  let sum = 0;
  for (const a of recs) { if (sum >= need) break; take.push(a); sum += a.pts; }
  return { need, take, sum, enough: sum >= need };
}

/** Objetos con la mitad o más de sus piezas ya marcadas. Los recursos no cuentan como piezas. */
export function almost(items, get) {
  return items.map(i => {
    const s = get(i.u), need = i.parts.filter(p => !p.res), miss = need.filter(p => !s.parts?.[p.u]);
    return { i, st: s.st || 'none', miss, got: need.length - miss.length, total: need.length };
  }).filter(x => ['none', 'want'].includes(x.st) && x.got > 0 && x.got * 2 >= x.total)
    .sort((a, b) => a.miss.length - b.miss.length || b.got - a.got || a.i.n.localeCompare(b.i.n));
}

/** Lo que tienes y sirve para construir algo que todavía no tienes: [{i, into: [{i, q}]}]. */
export function keepers(items, byId, status, hidden = []) {
  const out = new Map();
  for (const y of items) {
    if (['owned', 'building'].includes(status(y.u)) || hidden.includes(y.u)) continue;
    for (const p of y.parts) {
      if (!byId.has(p.u) || status(p.u) !== 'owned') continue;
      const k = out.get(p.u) || { i: byId.get(p.u), into: [] }, e = k.into.find(x => x.i === y);
      if (e) e.q += p.q; else k.into.push({ i: y, q: p.q });
      out.set(p.u, k);
    }
  }
  return [...out.values()].sort((a, b) => b.into.length - a.into.length || a.i.n.localeCompare(b.i.n));
}

/** Misiones donde caen dos piezas o más de lo que te falta. Pesan más las de tus metas. */
export function trips(items, get, { rank = null, hidden = [] } = {}) {
  const at = new Map();
  for (const i of items) {
    const s = get(i.u), st = s.st || 'none';
    if (!['none', 'want'].includes(st) || hidden.includes(i.u) || (rank != null && i.mr > rank)) continue;
    for (const p of i.parts) {
      if (p.res || s.parts?.[p.u]) continue;
      for (const d of p.d) {
        const l = d.l.replace(/, Rotation \w+$/, '');
        if (!/^[^/]+\/[^(]+ \([^)]+\)$/.test(l) || /Bounty/.test(l) || d.c < 3) continue;
        const m = at.get(l) || at.set(l, new Map()).get(l), old = m.get(p.u);
        if (!old || old.c < d.c) m.set(p.u, { i, p, c: d.c, goal: st === 'want' });
      }
    }
  }
  return [...at].map(([l, m]) => ({ l, parts: [...m.values()].sort((a, b) => b.goal - a.goal || b.c - a.c) })).filter(x => x.parts.length > 1)
    .map(x => ({ ...x, v: x.parts.reduce((s, p) => s + p.c * (p.goal ? 4 : 1), 0) })).sort((a, b) => b.v - a.v);
}
