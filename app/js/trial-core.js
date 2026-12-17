// Prueba en el juego: qué hay que probar y qué significa lo que anotó el lector.
// Sin pantalla ni red: node --test tools/trial.test.mjs

export const TESTS = [
  { id: 'collect', n: 'Carga rápida',
    steps: ['En Warframe abre el Arsenal y entra a cambiar tu warframe: sale la lista de los que tienes.', 'Aquí abre Carga rápida y toca «Empezar a leer».', 'Vuelve al juego y baja la lista despacio, unos 2 segundos en cada pantalla.'],
    good: 'Salen los nombres que vas viendo y ninguno que no tengas.' },
  { id: 'mission', n: 'Fin de misión',
    steps: ['Marca «Me falta» en algo que caiga en misiones. Por ejemplo Rhino: sus piezas salen en Fossa, en Venus.', 'Enciende el lector y juega esa misión.', 'Al terminar, espera unos 5 segundos en la pantalla de recompensas.'],
    good: 'Te llega un aviso y la pieza que te salió queda marcada.' },
  { id: 'relic', n: 'Recompensas de fisura',
    steps: ['Enciende el lector.', 'Entra en escuadrón a una fisura del Vacío, con una reliquia puesta.', 'Cuando salgan las recompensas, espera unos 5 segundos antes de elegir.'],
    good: 'Se abre una ventanita aquí con las recompensas de tu pantalla y una recomendada.' },
];
/** La primera prueba sin resultado. */



