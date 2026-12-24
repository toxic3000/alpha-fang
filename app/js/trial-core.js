// Prueba en el juego: qué hay que probar y qué significa lo que anotó el lector.
// Sin pantalla ni red: node --test tools/trial.test.mjs

export const TESTS = [
  { id: 'alarm', n: 'Avisos mientras juegas',
    steps: ['Toca «Avisarme en 8 segundos».', 'Vuelve a Warframe y espera.'],
    good: 'Sale el aviso en una esquina. Si solo queda en el centro de notificaciones, mira «Si algo no sale».' },
  { id: 'collect', n: 'Carga rápida',
    steps: ['En Warframe abre el Arsenal y entra a cambiar tu warframe: sale la lista de los que tienes.', 'Aquí abre Carga rápida y toca «Empezar a leer».', 'Vuelve al juego y baja la lista despacio, unos 2 segundos en cada pantalla.'],
    good: 'Salen los nombres que vas viendo y ninguno que no tengas.' },
  { id: 'mini', n: 'Versión mini sobre el juego',
    steps: ['Toca «Abrir la versión mini» y enciende «Siempre visible».', 'Ponla en una esquina de Warframe y vuelve al juego.'],
    good: 'Se queda a la vista, no te quita el control y el lector sigue leyendo.' },
  { id: 'mission', n: 'Fin de misión',
    steps: ['Marca «Me falta» en algo que caiga en misiones. Por ejemplo Rhino: sus piezas salen en Fossa, en Venus.', 'Enciende el lector y juega esa misión.', 'Al terminar, espera unos 5 segundos en la pantalla de recompensas.'],
    good: 'Te llega un aviso y la pieza que te salió queda marcada.' },
  { id: 'relic', n: 'Recompensas de fisura',
    steps: ['Enciende el lector.', 'Entra en escuadrón a una fisura del Vacío, con una reliquia puesta.', 'Cuando salgan las recompensas, espera unos 5 segundos antes de elegir.'],
    good: 'Se abre un cuadro aquí con las recompensas de tu pantalla y una recomendada.' },
];
/** La primera prueba sin resultado. */
export const nextTest = results => TESTS.find(x => !results[x.id]) || null;

/** Lo que toca hacer ahora, de una cosa a la vez. open: Warframe abierto; seen: la lectura de prueba salió bien. */
export function guide({ open, reader, seen, results = {} }) {
  const of = TESTS.length + 3, done = TESTS.filter(x => results[x.id]).length, at = (id, n) => ({ id, n, of });
  const test = nextTest(results);
  if (!test) return at(TESTS.some(x => results[x.id].r === 'bad') ? 'report' : 'done', of);
  if (!open) return at('open', 1);
  if (!reader) return at('reader', 2);
  if (!seen && !done) return at('check', 3);
  return { ...at('test', done + 4), test };
}

const list = a => (a || []).join(', ');
/** Un renglón del diario, en español (la pantalla y el informe lo traducen). */
export function lineFor({ k, d = {} }) {
  switch (k) {
    case 'on': return 'Encendiste el lector';
    case 'off': return 'Apagaste el lector';
    case 'log': return 'Encontré el registro del juego';
    case 'nolog': return 'No encontré el registro del juego';
    case 'screen': return 'Salió la pantalla de recompensas de fisura';
    case 'end': return 'Terminó el tiempo para elegir recompensa';
    case 'mission': return 'Terminó una misión';
    case 'failed': return 'La misión falló o la abandonaste';
    case 'solo': return `Jugaste sin escuadrón y tu reliquia dio ${d.n}`;
    case 'mark': return `Marqué ${d.n}`;
    case 'undo': return `Deshiciste ${d.n}`;
    case 'nogoal': return 'Fin de misión: no leí la pantalla porque no te falta ninguna pieza en tus metas';
    case 'relic': return d.err ? `No pude leer la pantalla de fisura: ${d.err}` : d.hits?.length ? `En la fisura leí: ${list(d.hits)}` : 'En la fisura leí la pantalla, pero no reconocí ninguna recompensa';
    case 'fin': return d.err ? `No pude leer el fin de misión: ${d.err}` : d.hits?.length ? `En el fin de misión leí: ${list(d.hits)}` : 'En el fin de misión leí la pantalla y no salió nada que te falte';
    case 'collect': return d.err ? `Carga rápida no pudo leer: ${d.err}` : d.n ? `Carga rápida encontró ${d.n} nombres` : 'Carga rápida leyó la pantalla, pero no encontró nombres';
    case 'now': return d.err ? `Lectura de prueba: ${d.err}` : d.hits?.length ? `En la lectura de prueba reconocí: ${list(d.hits)}` : 'En la lectura de prueba no reconocí ningún nombre';
  }
  return k;
}

/** Lo que dice el diario de cada prueba: {ok, e}. ok = se vio funcionar; e = lo último que pasó. */
export function autoResults(diary, since = {}) {
  const out = {};
  for (const e of diary) {   /* del más nuevo al más viejo */
    const d = e.d || {};
    const id = e.k === 'collect' ? 'collect' : ['fin', 'nogoal'].includes(e.k) ? 'mission' : ['relic', 'solo'].includes(e.k) ? 'relic' : null;
    if (!id || e.t <= (since[id] || 0)) continue;
    const ok = !d.err && (e.k === 'solo' || (e.k === 'collect' ? d.n > 0 : e.k === 'relic' ? d.hits?.length > 1 : d.hits?.length > 0));
    out[id] ??= { ok: false, e };
    if (ok && !out[id].ok) out[id] = { ok: true, e };
  }
  return out;
}

/** Informe en texto para pasarlo a quien arregla la app. tr traduce; when da formato a la hora. */
export function report({ version, checks = [], services = [], results = {}, diary = [], errors = [] }, tr = s => s, when = t => new Date(t).toISOString()) {
  const out = [`Alfa Fang ${version} · ${tr('Informe de prueba')}`, ''];
  if (checks.length) out.push(tr('Revisión previa'), ...checks.map(c => `${c.ok ? '✔' : '✕'} ${tr(c.n)}: ${tr(c.s)}`), '');
  if (services.length) out.push(tr('Revisión'), ...services.map(c => `${c.ok ? '✔' : '✕'} ${tr(c.n)}: ${tr(c.s)}`), '');
  out.push(tr('Pruebas'));
  for (const x of TESTS) {
    const r = results[x.id];
    out.push(`${!r ? '·' : r.r === 'ok' ? '✔' : '✕'} ${tr(x.n)}: ${tr(!r ? 'Sin probar' : r.r === 'ok' ? 'Funcionó' : 'Falló')}${r?.note ? ` — ${r.note}` : ''}`);
  }
  if (errors.length) out.push('', tr('Errores'), ...errors.map(e => `${when(e.t)}  ${e.m}${e.w ? ` (${e.w})` : ''}`));
  out.push('', tr('Diario del lector'), ...(diary.length ? diary.slice(0, 60).map(e => `${when(e.t)}  ${tr(lineFor(e))}`) : [tr('Todavía nada.')]));
  const reads = diary.filter(e => e.d?.text?.length).slice(0, 4);
  for (const e of reads) out.push('', `${tr('Texto leído')} · ${when(e.t)}`, ...e.d.text.map(x => '  ' + x));
  return out.join('\n');
}
