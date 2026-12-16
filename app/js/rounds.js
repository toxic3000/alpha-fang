// Sigue cada apertura de reliquias con los eventos de EE.log (ver src-tauri/src/eelog.rs) y dice qué hacer.
// Sin pantalla ni red, para poder probarlo con registros reales: node --test tools/rounds.test.mjs
const CHOOSE_MS = 20000;   // hay ~15 s para elegir; si el registro no dice que se cerró, se da por terminada

const fresh = () => ({ own: [], ids: new Set(), shown: 0, ended: false });

/** ¿Sabemos con certeza qué te tocó? Solo si jugaste sin escuadrón: en pantalla no había otra recompensa. */
export const certain = r => r.own.length === 1 && r.ids.size === 1 && r.ids.has(r.own[0].id);

export function createRounds(now = () => Date.now()) {
  let r = fresh();
  return {
    /** Recibe los eventos nuevos, en orden, y devuelve acciones: screen, end, mission, failed. */
    feed(events) {
      const out = [];
      const end = () => { if (r.shown && !r.ended) { r.ended = true; out.push({ type: 'end', round: r }); } };
      const open = () => { if (r.ended) r = fresh(); };
      for (const e of events) {
        const [kind, id, path] = e.split(':');
        if (kind === 'open') { end(); r = fresh(); }
        else if (kind === 'own') { open(); r.own.push({ id, path }); }
        else if (kind === 'info') { open(); r.ids.add(id); }
        else if (kind === 'screen') { open(); if (!r.shown) { r.shown = now(); out.push({ type: 'screen', round: r }); } }
        else if (kind === 'closed') end();
        else if (kind === 'mission' || kind === 'failed') { end(); out.push({ type: kind }); }
      }
      if (now() - r.shown > CHOOSE_MS) end();
      return out;
    },
  };
}
