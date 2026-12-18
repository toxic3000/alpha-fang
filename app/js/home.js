// Inicio: resumen del día y qué conviene hacer hoy, con tus metas y el mundo en vivo.
import { store } from './store.js';
import { world, ends, missionName, freshCycles } from './world.js';
import { neededParts, usefulChance, rewardTarget } from './relics.js';
import { shoppingList, whereText } from './shopping.js';
import { priceHistory } from './market.js';
import { pending } from './routine.js';
import { topNext } from './next.js';
import { TESTS, nextTest } from './trial-core.js';
import { lastAlarm, anyAlarm } from './alarms.js';
import { askHtml } from './session.js';
import { current } from './session.js';
import { game } from './game.js';
import { reader } from './relics-rewards.js';
import { locale } from './i18n.js';
import { account, homeHero } from './account.js';
import { waitLeft } from './account-core.js';

const IMG = 'https://cdn.warframestat.us/img/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => n.toLocaleString(locale());
const ERA = { Lith: 1, Meso: 2, Neo: 3, Axi: 4, Requiem: 5 };

/** Fisura normal activa de esa era que dure más (para que te dé tiempo). */
export function fissureFor(era) {
  const now = Date.now();
  return (world.data?.fissures || [])
    .filter(f => f.tier === era && !f.isStorm && !f.isHard && Date.parse(f.expiry) - now > 4 * 6e4)
    .sort((a, b) => Date.parse(b.expiry) - Date.parse(a.expiry))[0] || null;
}

/** Para qué meta sirve una reliquia (la pieza más probable). */
export function relicFor(rel, need) {
  let best = null;
  for (const w of rel.r) {
    const t = rewardTarget(w.u);
    if (t && need.has(t.part) && (!best || w.c[0] > best.c)) best = { n: `${t.item.n} ${t.item.parts.find(p => p.u === t.part)?.n || ''}`.trim(), c: w.c[0] };
  }
  return best;
}

/** Lista de sugerencias para hoy, de la más urgente a la menos. */
export function todayTips(catalog) {
  const tips = [];
  const now = Date.now();
  // 1. Lo que ya terminó en la fundición.
  const ready = catalog.items.filter(i => store.status(i.u) === 'building' && store.get(i.u).end <= now);
  if (ready.length) tips.push({ ico: '⧗', jump: 'foundry', hot: true,
    title: ready.length === 1 ? `Reclama ${ready[0].n} en la fundición` : `Reclama ${ready.length} cosas en la fundición`,
    sub: ready.slice(0, 3).map(i => i.n).join(' · ') });

  // Tu cuenta de Warframe: sin conectar, con cosas sin marcar o con el perfil viejo.
  const acc = account();
  if (!acc) tips.push({ ico: '◉', jump: 'account', hot: catalog.items.filter(i => store.status(i.u) === 'owned').length < 10,
    title: 'Conecta tu cuenta de Warframe', sub: 'Así se marca solo lo que ya subiste de nivel y ves tu rango real. Sin tu contraseña.' });
  else if (acc.at) {
    const loose = catalog.items.filter(i => acc.xp?.[i.u] && ['none', 'want'].includes(store.status(i.u))).length, days = Math.floor((now - acc.at) / 864e5);
    if (loose) tips.push({ ico: '◉', jump: 'account', hot: true, title: loose === 1 ? 'Subiste 1 cosa de nivel y no está marcada' : `Subiste ${loose} cosas de nivel y no están marcadas`, sub: loose === 1 ? 'Márcala con un toque en Mi cuenta.' : 'Márcalas con un toque en Mi cuenta.' });
    else if (days >= 7 && !waitLeft(acc, now)) tips.push({ ico: '◉', jump: 'account', title: 'Actualiza tu perfil', sub: `Lo trajiste hace ${days} días.` });
  }

  const need = neededParts();
  const goals = catalog.items.filter(i => ['want', 'building'].includes(store.status(i.u)));
  if (!goals.length) {
    tips.push({ ico: '◎', jump: 'arsenal', title: 'Elige qué quieres conseguir', sub: 'Marca algo como «Me falta» en el Arsenal y aquí verás qué hacer cada día.' });
  } else if (need.size) {
    // 2. Reliquias tuyas que te sirven, con una fisura abierta ahora.
    const rels = (catalog.relics || []).map(r => ({ r, c: usefulChance(r, need, 0) })).filter(x => x.c > 0);
    const mine = rels.filter(x => store.relicCount(x.r.n) > 0).sort((a, b) => b.c - a.c);
    const shown = new Set();
    for (const { r, c } of mine) {
      const f = fissureFor(r.e);
      if (!f || shown.has(r.e)) continue;
      shown.add(r.e);
      const goal = relicFor(r, need);
      tips.push({ ico: '⬡', jump: 'relics',
        title: `Abre tu ${r.n} (${Math.round(c)} % para tus metas)`,
        sub: `Fisura ${r.e} ahora: ${esc(missionName(f.missionType))} en ${esc(f.node)}, termina en ${ends(f.expiry)}${goal ? ` · puede salir ${esc(goal.n)}` : ''}`, html: true });
      if (shown.size >= 2) break;
    }
    if (mine.length && !shown.size) tips.push({ ico: '⬡', jump: 'world',
      title: `Tienes ${mine.length} reliquia${mine.length > 1 ? 's' : ''} que te sirve${mine.length > 1 ? 'n' : ''}`,
      sub: `Ahora no hay fisura ${[...new Set(mine.map(x => x.r.e))].join(' / ')} abierta; revisa Mundo en vivo más tarde.` });
    // 3. Si no tienes reliquias útiles: cuál conseguir.
    if (!mine.length) {
      const farm = rels.filter(x => !x.r.v && x.r.loc?.length).sort((a, b) => b.c - a.c)[0];
      if (farm) tips.push({ ico: '⬡', jump: 'relics',
        title: `Consigue la reliquia ${farm.r.n} (${Math.round(farm.c)} % para tus metas)`,
        sub: `Sale en ${farm.r.loc[0].l} (${farm.r.loc[0].c} %)` });
    }
    // 4. Piezas que se consiguen en misiones (no en reliquias).
    const shop = shoppingList(catalog);
    const m = shop.rows.mission[0];
    if (m) tips.push({ ico: '◈', jump: 'goals', title: `Busca ${m.p.fn}`, sub: whereText(m.src) || 'Revisa dónde cae en su ficha.' });
    const res = shop.rows.resource[0];
    if (res && tips.length < 5) tips.push({ ico: '◈', jump: 'goals', title: `Junta ${res.p.n} ×${num(res.q)}`, sub: `Para ${[...new Set(res.for.map(x => x.i.n))].join(', ')}` });
  } else if (goals.some(i => store.status(i.u) === 'want')) {
    tips.push({ ico: '⧗', jump: 'goals', title: 'Ya tienes todas las piezas de tus metas', sub: 'Ve a Mis metas y empieza a construir en la fundición.' });
  }

  // Lo más fácil de conseguir de lo que no has marcado.
  const top = topNext();
  if (top) tips.push({ ico: '➤', jump: 'next', title: `Sigue con ${top.n}`, sub: top.html, html: true });

  // La prueba en el juego, mientras falte algo y no la hayas quitado.
  const tr = store.trial(), test = nextTest(tr.tests);
  if (test && !tr.hide) tips.push({ ico: '✓', jump: 'trial', title: `Prueba en el juego: ${TESTS.filter(x => tr.tests[x.id]).length} de ${TESTS.length}`, sub: `Sigue: ${test.n}` });

  // El último aviso, por si no lo viste; o la invitación a elegir alguno.
  const al = lastAlarm();
  if (al) tips.unshift({ ico: '◐', jump: 'alarms', title: al.title, sub: `${al.body} · aviso de hace ${Math.max(1, Math.round((Date.now() - al.t) / 60000))} min` });
  else if (!anyAlarm()) tips.push({ ico: '◐', jump: 'alarms', title: 'Elige de qué quieres que te avise', sub: 'Ciclos, fisuras, Baro, precios y tu Rutina.' });

  // 5. Baro Ki'Teer.
  const baro = world.data?.voidTrader;
  if (baro && Date.parse(baro.activation) <= now && Date.parse(baro.expiry) > now) tips.push({ ico: '◐', jump: 'world',
    title: `Baro Ki'Teer está en ${baro.location}`, sub: `Se va en ${ends(baro.expiry)}`, html: true });

  // 6. Lo que te sobra (con los últimos precios que viste, sin consultar nada).
  let pl = 0;
  for (const s of store.data.spare || []) { const last = priceHistory(s.slug).at(-1); if (last?.[1]) pl += last[1] * s.q; }
  if (pl > 0) tips.push({ ico: '◇', jump: 'market', title: `Lo que te sobra vale unos ${num(pl)} pl`, sub: 'Con los últimos precios que consultaste. Ábrelo para actualizarlos.' });
  // Nada pendiente: lo que se está construyendo, o una invitación a elegir otra meta.
  if (!tips.length) {
    const next = catalog.items.filter(i => store.status(i.u) === 'building').sort((a, b) => store.get(a.u).end - store.get(b.u).end)[0];
    tips.push(next
      ? { ico: '⧗', jump: 'foundry', title: `Todo en marcha: ${next.n} está en la fundición`, sub: `Termina en <span class="timer" data-end="${store.get(next.u).end}"></span>`, html: true }
      : { ico: '✦', jump: 'arsenal', title: 'Nada pendiente hoy', sub: 'Elige otra meta en el Arsenal.' });
  }
  // 7. Tu rutina: primero lo de hoy; si ya está, lo de la semana.
  const { day, week } = pending(), left = day.length ? day : week;
  if (left.length) tips.splice(ready.length ? 1 : 0, 0, { ico: '☑', jump: 'routine',
    title: day.length ? (day.length === 1 ? 'Te falta 1 cosa de hoy' : `Te faltan ${day.length} cosas de hoy`) : week.length === 1 ? 'Te falta 1 cosa de la semana' : `Te faltan ${week.length} cosas de la semana`,
    sub: left.slice(0, 3).map(t => `<span ${t.own ? 'data-no-tr' : ''}>${esc(t.n)}</span>`).join(' · ') + (left.length > 3 ? ' …' : ''), html: true });
  // Estás jugando con el lector apagado: es lo que hace que se marque solo lo que te sale.
  if (game.open && !reader.on && !tr.hide) tips.unshift({ ico: '▶', jump: 'trial', hot: true, title: 'Warframe está abierto', sub: 'Enciende el lector y lo que te salga se marca solo.' });
  // La sesión en marcha va antes que todo.
  if (current()?.start) tips.unshift({ ico: '▶', jump: 'session', hot: true, title: 'Tienes una sesión en marcha', sub: 'Toca para ver tu plan.' });
  return tips;
}

function tile(label, value, sub, jump) {
  return `<button class="h-tile" data-jump="${jump}"><small>${label}</small><b>${value}</b><span>${sub}</span></button>`;
}

export function renderHome(el, catalog) {
  const now = Date.now();
  const items = catalog.items;
  const goals = items.filter(i => ['want', 'building'].includes(store.status(i.u)));
  const building = items.filter(i => store.status(i.u) === 'building');
  const ready = building.filter(i => store.get(i.u).end <= now).length;
  const owned = items.filter(i => store.status(i.u) === 'owned').length;
  const need = neededParts();
  const myRelics = Object.values(store.data.relics || {}).reduce((a, b) => a + b, 0);
  const date = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const tips = todayTips(catalog).filter(x => x.jump !== 'account' || account());   // la invitación ya va arriba, en grande
  freshCycles();
  const d = world.data;
  const cyc = d ? [['Llanuras de Eidolon', d.cetusCycle, s => s === 'day' ? 'Día' : 'Noche'], ['Orb Vallis', d.vallisCycle, s => s === 'warm' ? 'Cálido' : 'Frío'], ['Deriva Cambion', d.cambionCycle, s => s === 'fass' ? 'Fass' : 'Vome']]
    .filter(c => c[1]) : [];
  el.innerHTML = `
    <p class="h-date">${esc(date)}</p>
    ${homeHero()}
    ${askHtml()}
    <div class="h-tiles">
      ${tile('Mis metas', goals.length, goals.length ? (need.size ? `${need.size} piezas por conseguir` : 'todo en la fundición') : 'Ninguna todavía', 'goals')}
      ${tile('Fundición', building.length, ready ? `${ready} listo${ready > 1 ? 's' : ''} para reclamar` : building.length ? 'construyendo' : 'Nada construyendo', 'foundry')}
      ${tile('Colección', `${owned} / ${items.length}`, `${Math.round(owned / items.length * 100)} % del arsenal`, 'arsenal')}
      ${tile('Reliquias', myRelics, myRelics ? 'en tu inventario' : 'Anota las que tienes', 'relics')}
    </div>
    <h2>Qué hacer hoy</h2>
    <div class="h-tips">${tips.map(x => `
      <button class="h-tip ${x.hot ? 'hot' : ''}" data-jump="${x.jump}"><span class="h-ico">${x.ico}</span>
        <span><b>${esc(x.title)}</b><small>${x.html ? x.sub : esc(x.sub)}</small></span><span class="h-go">›</span></button>`).join('')}</div>
    ${cyc.length ? `<h2>Ciclos ahora</h2><div class="h-cycles">${cyc.map(([n, c, f]) => `<div class="h-cyc"><small>${n}</small><b>${f(c.state)}</b><span>cambia en ${ends(c.expiry)}</span></div>`).join('')}</div>`
      : !d ? `<p class="hint">${world.error ? 'No se pudo leer el mundo en vivo. Revisa tu conexión.' : 'Cargando el mundo en vivo…'}</p>` : ''}
  `;
}
