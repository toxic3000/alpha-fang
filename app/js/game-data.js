// Los datos de números (daño, mods por rango, Rivens…): pesan, así que se piden una sola vez, cuando una sección los necesita.
// Los usan el tablero de builds y la sección Rivens.
const FILES = ['stats', 'modstats', 'arcanes', 'rivens', 'abilities', 'shards', 'helminth'];
let asked = null;
/** { stats, modstats, … } tal como vienen en data/. Si falla, la próxima vez se vuelve a intentar. */
export const loadGameData = () => (asked ??= Promise.all(FILES.map(async f => { const r = await fetch(`data/${f}.json`); if (!r.ok) throw new Error('no se pudo leer ' + f); return [f, await r.json()]; })).then(Object.fromEntries).catch(e => { asked = null; throw e; }));
