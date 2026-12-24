// Inicio: resumen del día y qué conviene hacer hoy, con tus metas y el mundo en vivo.
import { store } from './store.js';
import { world, ends, missionName, nodeName, place, freshCycles } from './world.js';
import { neededParts, usefulChance, rewardTarget } from './relics.js';
import { shoppingList, whereText } from './shopping.js';
import { priceHistory } from './market.js';
import { pending } from './routine.js';
import { topNext } from './next.js';
import { TESTS, nextTest } from './trial-core.js';
import { lastAlarm, anyAlarm } from './alarms.js';
import { askHtml, current } from './session.js';
import { skyPrefs } from './skybar.js';
import { PLACES, shown } from './skybar-core.js';
import { pendingTrades } from './ledger.js';
import { watch } from './riven-watch.js';
import { game } from './game.js';
import { reader } from './relics-rewards.js';
import { invTips } from './inventory.js';
import { locale } from './i18n.js';
import { account, homeHero, topFrame } from './account.js';
import { waitLeft } from './account-core.js';
import { itemRank, maxRank, rankName } from './mastery.js';
import { CYCLE_NAMES } from './alarms-core.js';
import { icon } from './icons.js';
import { keepFocus } from './focus.js';
import { bar, badge, ribbon } from './look.js';
import { pic, partsOf, skyIcon, skyTone } from './look-a.js';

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
  if (ready.length) tips.push({ ico: 'foundry', jump: 'foundry', hot: true, img: ready[0].img,
    title: ready.length === 1 ? `Reclama ${ready[0].n} en la fundición` : `Reclama ${ready.length} cosas en la fundición`,
    sub: ready.slice(0, 3).map(i => i.n).join(' · ') });

  // Tu cuenta de Warframe: sin conectar, con cosas sin marcar o con el perfil viejo.
  const acc = account();
  if (!acc) tips.push({ ico: 'account', jump: 'account', hot: catalog.items.filter(i => store.status(i.u) === 'owned').length < 10,
    title: 'Conecta tu cuenta de Warframe', sub: 'Así se marca solo lo que ya subiste de nivel y ves tu rango real. Sin tu contraseña.' });
  else if (acc.at) {
    const loose = catalog.items.filter(i => acc.xp?.[i.u] && ['none', 'want'].includes(store.status(i.u))).length, days = Math.floor((now - acc.at) / 864e5);
    if (loose) tips.push({ ico: 'account', jump: 'account', hot: true, title: loose === 1 ? 'Subiste 1 cosa de nivel y no está marcada' : `Subiste ${loose} cosas de nivel y no están marcadas`, sub: loose === 1 ? 'Márcala con un toque en Mi cuenta.' : 'Márcalas con un toque en Mi cuenta.' });
    else if (days >= 7 && !waitLeft(acc, now)) tips.push({ ico: 'account', jump: 'account', title: 'Actualiza tu perfil', sub: `Lo trajiste hace ${days} días.` });
  }

  // Lo que llegó solo y espera por ti: intercambios por confirmar y Rivens que encontró «Buscar y avisar».
  const deals = pendingTrades(), found = watch.status().unseen;
  if (deals) tips.push({ ico: 'plat', jump: 'market:sales', hot: true, title: deals === 1 ? 'Confirma 1 intercambio' : `Confirma ${deals} intercambios`, sub: 'Los leí del registro del juego. Confírmalos en «Mis ventas».' });
  if (found) tips.push({ ico: 'rivens', jump: 'rivens:watch', hot: true, title: found === 1 ? 'Salió 1 Riven como los que buscas' : `Salieron ${found} Rivens como los que buscas`, sub: 'Míralos en Rivens, en «Buscar y avisar».' });

  const need = neededParts();
  const goals = catalog.items.filter(i => ['want', 'building'].includes(store.status(i.u)));
  if (!goals.length) {
    tips.push({ ico: 'goals', jump: 'arsenal', title: 'Elige qué quieres conseguir', sub: 'Marca algo como «Me falta» en el Arsenal y aquí verás qué hacer cada día.' });
  } else if (need.size) {
    // 2. Reliquias tuyas que te sirven, con una fisura abierta ahora.
    const rels = (catalog.relics || []).map(r => ({ r, c: usefulChance(r, need, 0) })).filter(x => x.c > 0);
    const mine = rels.filter(x => store.relicCount(x.r.n) > 0).sort((a, b) => b.c - a.c);
    const done = new Set();
    for (const { r, c } of mine) {
      const f = fissureFor(r.e);
      if (!f || done.has(r.e)) continue;
      done.add(r.e);
      const goal = relicFor(r, need);
      tips.push({ ico: 'relics', jump: 'relics', img: r.img,
        title: `Abre tu ${r.n} (${Math.round(c)} % para tus metas)`,
        sub: `Fisura ${r.e} ahora: ${esc(missionName(f.missionType))} en ${esc(nodeName(f.node))}, termina en ${ends(f.expiry)}${goal ? ` · puede salir ${esc(goal.n)}` : ''}`, html: true });
      if (done.size >= 2) break;
    }
    if (mine.length && !done.size) tips.push({ ico: 'relics', jump: 'world', img: mine[0].r.img,
      title: `Tienes ${mine.length} reliquia${mine.length > 1 ? 's' : ''} que te sirve${mine.length > 1 ? 'n' : ''}`,
      sub: `Ahora no hay fisura ${[...new Set(mine.map(x => x.r.e))].join(' / ')} abierta; revisa Mundo en vivo más tarde.` });
    // 3. Si no tienes reliquias útiles: cuál conseguir.
    if (!mine.length) {
      const farm = rels.filter(x => !x.r.v && x.r.loc?.length).sort((a, b) => b.c - a.c)[0];
      if (farm) tips.push({ ico: 'relics', jump: 'relics', img: farm.r.img,
        title: `Consigue la reliquia ${farm.r.n} (${Math.round(farm.c)} % para tus metas)`,
        sub: `Sale en ${place(farm.r.loc[0].l)} (${farm.r.loc[0].c} %)` });
    }
    // 4. Piezas que se consiguen en misiones (no en reliquias).
    const shop = shoppingList(catalog);
    const m = shop.rows.mission.find(x => need.has(x.p.u));
    if (m) tips.push({ ico: 'arsenal', jump: 'goals', img: m.i.img, title: `Busca ${m.p.fn}`, sub: whereText(m.src) || 'Revisa dónde cae en su ficha.' });
    const have = r => store.data.res?.[r.p.u] || 0, res = shop.rows.resource.find(r => have(r) < r.q);   // sin lo que ya anotaste en Inventario
    if (res && tips.length < 5) tips.push({ ico: 'arsenal', jump: 'goals', img: res.p.img, title: `Junta ${res.p.n} ×${num(res.q - have(res))}`, sub: `Para ${[...new Set(res.for.map(x => x.i.n))].join(', ')}` });
  } else if (goals.some(i => store.status(i.u) === 'want')) {
    tips.push({ ico: 'foundry', jump: 'goals', title: 'Ya tienes todas las piezas de tus metas', sub: 'Ve a Mis metas y empieza a construir en la fundición.' });
  }
  // Tu inventario: piezas sueltas que una meta pide y lo que ninguna necesita.
  const inv = invTips(), n = inv.cover.length;
  if (n) tips.push({ ico: 'inventory', jump: 'inventory:parts', hot: true, img: inv.cover[0].i.img, title: n === 1 ? `Ya tienes piezas para ${inv.cover[0].i.n}` : `Ya tienes piezas para ${n} de tus metas`, sub: 'Están sueltas en tu Inventario: apártalas con un toque.' });
  else if (inv.loose) tips.push({ ico: 'inventory', jump: 'inventory:free', title: inv.loose === 1 ? 'Te sobra 1 pieza suelta' : `Te sobran ${num(inv.loose)} piezas sueltas`, sub: 'Mira en Inventario cuáles vender y cuáles cambiar por ducados.' });

  // Lo más fácil de conseguir de lo que no has marcado.
  const top = topNext();
  if (top) tips.push({ ico: 'next', jump: 'next', img: top.img, title: `Sigue con ${top.n}`, sub: top.html, html: true });

  // La prueba en el juego, mientras falte algo y no la hayas quitado.
  const tr = store.trial(), test = nextTest(tr.tests);
  if (test && !tr.hide) tips.push({ ico: 'trial', jump: 'trial', title: `Prueba en el juego: ${TESTS.filter(x => tr.tests[x.id]).length} de ${TESTS.length}`, sub: `Sigue: ${test.n}` });

  // El último aviso, por si no lo viste; o la invitación a elegir alguno.
  const al = lastAlarm();
  if (al) tips.unshift({ ico: 'alarms', jump: 'alarms', title: al.title, sub: `${al.body} · aviso de hace ${Math.max(1, Math.round((Date.now() - al.t) / 60000))} min` });
  else if (!anyAlarm()) tips.push({ ico: 'alarms', jump: 'alarms', title: 'Elige de qué quieres que te avise', sub: 'Ciclos, fisuras, Baro, precios, Rivens y tu Rutina.' });

  // 5. Baro Ki'Teer, si no lo ves ya en la franja de arriba.
  const baro = world.data?.voidTrader, sky = skyPrefs();
  if ((sky.hide || sky.off.includes('baro')) && baro && Date.parse(baro.activation) <= now && Date.parse(baro.expiry) > now) tips.push({ ico: 'world', jump: 'world',
    title: `Baro Ki'Teer está en ${baro.location}`, sub: `Se va en ${ends(baro.expiry)}`, html: true });

  // 6. Lo que te sobra (con los últimos precios que viste, sin consultar nada).
  let pl = 0;
  for (const s of store.data.spare || []) { const last = priceHistory(s.slug).at(-1); if (last?.[1]) pl += last[1] * s.q; }
  if (pl > 0) tips.push({ ico: 'market', jump: 'market', title: `Lo que te sobra vale unos ${num(pl)} pl`, sub: 'Con los últimos precios que consultaste. Ábrelo para actualizarlos.' });
  // Nada pendiente: lo que se está construyendo, o una invitación a elegir otra meta.
  if (!tips.length) {
    const next = catalog.items.filter(i => store.status(i.u) === 'building').sort((a, b) => store.get(a.u).end - store.get(b.u).end)[0];
    tips.push(next
      ? { ico: 'foundry', jump: 'foundry', img: next.img, title: `Todo en marcha: ${next.n} está en la fundición`, sub: `Termina en <span class="timer" data-end="${store.get(next.u).end}"></span>`, html: true }
      : { ico: 'star', jump: 'arsenal', title: 'Nada pendiente hoy', sub: 'Elige otra meta en el Arsenal.' });
  }
  // 7. Tu rutina: primero lo de hoy; si ya está, lo de la semana.
  const { day, week } = pending(), left = day.length ? day : week;
  if (left.length) tips.splice(ready.length ? 1 : 0, 0, { ico: 'routine', jump: 'routine',
    title: day.length ? (day.length === 1 ? 'Te falta 1 cosa de hoy' : `Te faltan ${day.length} cosas de hoy`) : week.length === 1 ? 'Te falta 1 cosa de la semana' : `Te faltan ${week.length} cosas de la semana`,
    sub: left.slice(0, 3).map(t => `<span ${t.own ? 'data-no-tr' : ''}>${esc(t.n)}</span>`).join(' · ') + (left.length > 3 ? ' …' : ''), html: true });
  // Estás jugando con el lector apagado: es lo que hace que se marque solo lo que te sale.
  if (game.open && !reader.on && !tr.hide) tips.unshift({ ico: 'play', jump: 'trial', hot: true, title: 'Warframe está abierto', sub: 'Enciende el lector y lo que te salga se marca solo.' });
  // La sesión en marcha va antes que todo.
  if (current()?.start) tips.unshift({ ico: 'session', jump: 'session', hot: true, title: 'Tienes una sesión en marcha', sub: 'Toca para ver tu plan.' });
  return tips;
}

// ---------- Portada ----------
const isGoal = i => ['want', 'building'].includes(store.status(i.u));
/** Tus metas, primero las que están más cerca: lo que ya está listo, lo que se construye y lo que más piezas lleva. */
const byClose = (a, b) => near(b) - near(a) || a.n.localeCompare(b.n);
function near(i) { const s = store.get(i.u); return s.st === 'building' ? (s.end <= Date.now() ? 3 : 2) : partsOf(i, s).v; }

/** De quién es la portada: tu warframe más usado, un favorito, tu meta más cercana o lo que te conviene conseguir. */
export function coverOf(catalog) {
  const top = topFrame(account());
  if (top) return { kind: 'used', ...top };
  const by = new Map(catalog.items.map(i => [i.u, i])), favs = (store.data.favs || []).map(u => by.get(u)).filter(Boolean), fav = favs.find(i => i.c === 'warframes') || favs[0];
  if (fav) return { kind: 'fav', i: fav };
  const goal = catalog.items.filter(isGoal).sort(byClose)[0];
  if (goal) return { kind: 'goal', i: goal };
  const frame = topNext('warframes'), next = frame || topNext();
  if (next && by.has(next.u)) return { kind: 'next', frame: !!frame, i: by.get(next.u), html: next.html };
  return { kind: 'start', i: catalog.items.find(i => i.u === '/Lotus/Powersuits/Excalibur/ExcaliburPrime') || catalog.items.find(i => i.c === 'warframes') };
}
const WHY = { used: ['star-on', 'Tu warframe más usado'], xp: ['star-on', 'El warframe que más has subido'], fav: ['star-on', 'Tu favorito'], goal: ['goals', 'Tu meta más cercana'], next: ['next', 'Lo más fácil de conseguir'], frame: ['next', 'El warframe más fácil de conseguir'], start: ['arsenal', 'Tu compañero para Warframe'] };

/** Cómo va una meta: barra y texto, o cuánto le falta en la fundición. */
function goalState(i) {
  const s = store.get(i.u), p = partsOf(i, s);
  if (s.st === 'building') return s.end <= Date.now() ? '<small>Listo para reclamar</small>' : `<small><span>Termina en</span> <span class="timer" data-end="${s.end}"></span></small>`;
  return p.total ? `${bar(p.v, 'Piezas')}<small>${`${p.got} de ${p.total} piezas`}</small>` : '<small>Por conseguir</small>';
}
function coverHtml(c, catalog, date) {
  const i = c.i, a = account(), [ico, why] = WHY[c.kind === 'used' && !c.secs ? 'xp' : c.frame ? 'frame' : c.kind];
  if (!i) return '';
  const r = a?.xp?.[i.u] ? itemRank(i, a.xp[i.u]) : null, facts = [];
  if (c.secs) facts.push(badge(`${num(Math.max(1, Math.round(c.secs / 3600)))} h de uso`, { ico: 'session', tone: 'energy' }));
  if (r != null) facts.push(r >= maxRank(i) ? badge('Dominado', { ico: 'check', tone: 'energy' }) : badge(rankName(r), { ico: 'up', tone: 'energy' }));
  if (i.prime) facts.push(badge('Prime', { ico: 'rar-prime' }));
  // Al lado de tu warframe va lo que sigue: tu meta más cercana o, si no tienes, lo más fácil de conseguir.
  const goal = c.kind !== 'goal' && catalog.items.filter(x => isGoal(x) && x !== i).sort(byClose)[0], next = !goal && ['used', 'fav'].includes(c.kind) && topNext();
  const mini = (img, small, name, body, jump) => `<button class="h-next" data-jump="${jump}">${pic(img, jump)}<span><em>${small}</em><b data-no-tr>${esc(name)}</b>${body}</span>${icon('go')}</button>`;
  const side = goal ? mini(goal.img, 'Tu meta más cercana', goal.n, goalState(goal), store.status(goal.u) === 'building' ? 'foundry' : 'goals')
    : next ? mini(next.img, 'Te conviene conseguir', next.n, '', 'next') : '';
  const text = { goal: goalState(i), next: `<p>${c.html}</p>`, start: '<p>Marca lo que tienes y lo que quieres, y aquí verás qué te conviene hacer cada día.</p>' }[c.kind] || '';
  const go = { goal: ['goals', 'Ver mis metas'], next: ['next', 'Ver cómo conseguirlo'], start: ['arsenal', 'Ir al Arsenal'] }[c.kind] || ['next', 'Ver qué sigue'];
  return `<section class="h-cover" data-kind="${c.kind}">
    <img class="h-cover-img" src="https://cdn.warframestat.us/img/${encodeURIComponent(i.img)}" alt="" decoding="async">
    <div class="h-cover-t">
      <p class="h-date">${esc(date)}</p>
      <p class="h-why">${icon(ico)}<span>${why}</span></p>
      <h2 ${c.kind === 'start' ? '' : 'data-no-tr'}>${c.kind === 'start' ? 'Bienvenido, Tenno' : esc(i.n)}</h2>
      ${facts.length ? `<div class="h-facts">${facts.join('')}</div>` : ''}
      ${text ? `<div class="h-cover-s">${text}</div>` : ''}
      ${side}
      <button class="btn ${a ? '' : 'ghost'}" data-jump="${go[0]}">${go[1]}</button>
    </div></section>`;
}

const tile = (label, value, sub, jump, { img = '', v = null } = {}) => `<button class="h-tile" data-jump="${jump}">${img ? pic(img, jump) : ''}${icon(jump)}<small>${label}</small><b>${value}</b><span>${sub}</span>${v == null ? '' : bar(v, label)}</button>`;

export function renderHome(el, catalog) { keepFocus(el, () => draw(el, catalog)); }
function draw(el, catalog) {
  const now = Date.now();
  const items = catalog.items;
  const goals = items.filter(isGoal).sort(byClose);
  const building = goals.filter(i => store.status(i.u) === 'building');
  const ready = building.filter(i => store.get(i.u).end <= now).length;
  const owned = items.filter(i => store.status(i.u) === 'owned').length;
  const need = neededParts();
  const mine = Object.entries(store.data.relics || {}).sort((a, b) => b[1] - a[1]), myRelics = mine.reduce((a, b) => a + b[1], 0);
  const relImg = mine[0] && (catalog.relics || []).find(r => r.n === mine[0][0])?.img;
  const date = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const cover = coverOf(catalog), told = !goals.length && ['used', 'fav'].includes(cover.kind);   // la portada ya dice qué sigue
  const tips = todayTips(catalog).filter(x => (x.jump !== 'account' || account()) && !(told && x.jump === 'next'));   // la invitación a conectar tu cuenta ya va arriba, en grande
  freshCycles();
  const d = world.data;
  const sky = skyPrefs(), up = sky.hide ? [] : shown(sky).map(k => PLACES[k]?.[0]);   // los ciclos que ya ves en la franja de arriba no se repiten aquí
  const cyc = d ? Object.entries(CYCLE_NAMES).filter(([k, [, st]]) => k !== 'earthCycle' && !up.includes(k) && st[d[k]?.state]) : [];
  const was = el.querySelector('.h-cover-img');
  el.innerHTML = `
    ${coverHtml(cover, catalog, date)}
    ${homeHero()}
    <div class="h-tiles">
      ${tile('Mis metas', goals.length, goals.length ? (need.size ? `${need.size} piezas por conseguir` : 'todo en la fundición') : 'Ninguna todavía', 'goals', { img: goals.find(i => store.status(i.u) === 'want')?.img })}
      ${tile('Fundición', building.length, ready ? `${ready} listo${ready > 1 ? 's' : ''} para reclamar` : building.length ? 'construyendo' : 'Nada construyendo', 'foundry', { img: building[0]?.img })}
      ${tile('Colección', `${owned} <i>/ ${items.length}</i>`, `${Math.round(owned / items.length * 100)} % del arsenal`, 'arsenal', { v: owned / items.length })}
      ${tile('Reliquias', myRelics, myRelics ? 'en tu inventario' : 'Anota las que tienes', 'relics', { img: relImg })}
    </div>
    ${askHtml()}
    ${tips.length ? '<h2>Qué hacer hoy</h2>' : ''}
    <div class="h-tips">${tips.map(x => `
      <button class="h-tip ${x.hot ? 'hot' : ''}" data-jump="${x.jump}"><span class="h-pic ${x.img ? 'has' : ''}">${x.img ? pic(x.img, x.ico) : ''}<span class="h-ico">${icon(x.ico)}</span></span>
        <span><b>${esc(x.title)}</b><small>${x.html ? x.sub : esc(x.sub)}</small></span><span class="h-go">${icon('go')}</span></button>`).join('')}</div>
    ${goals.length ? `<h2>Tus metas</h2><div class="h-goals af-stag">${goals.slice(0, 6).map(i => { const s = store.get(i.u), b = s.st === 'building';
      return `<button class="af-card" data-jump="${b ? 'foundry' : 'goals'}">${b && s.end <= now ? ribbon('Listo') : ''}${pic(i.img, 'goals', 'big')}<span class="af-card-b"><b data-no-tr>${esc(i.n)}</b>${goalState(i)}</span></button>`; }).join('')}</div>` : ''}
    ${cyc.length ? `<h2>Ciclos ahora</h2><div class="h-cycles">${cyc.map(([k, [n, st]]) => `<div class="h-cyc" data-sky="${skyTone(d[k].state)}">${skyIcon(d[k].state)}<small>${n}</small><b>${st[d[k].state]}</b><span><span>cambia en</span> ${ends(d[k].expiry)}</span></div>`).join('')}</div>`
      : !d ? `<p class="hint">${world.error ? 'No se pudo leer el mundo en vivo. Revisa tu conexión.' : 'Cargando el mundo en vivo…'}</p>` : ''}
  `;
  const img = el.querySelector('.h-cover-img');
  if (was && img?.src === was.src) img.replaceWith(was);   // la misma imagen: se queda la que ya está pintada, sin parpadeo
}
