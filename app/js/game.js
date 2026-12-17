// ¿Está abierto Warframe? Solo pregunta a Windows si existe su ventana; no la lee.
import { gameCheck } from './net.js';

export const game = { open: false };
/** onChange: al abrir o cerrar el juego. */
export function watchGame(onChange) {
  const look = async () => {
    const g = await gameCheck(false).catch(() => null), open = !!g && g.win !== 'Warframe no está abierto';
    if (open !== game.open) { game.open = open; onChange(); }
  };
  look(); setInterval(look, 30000);
}
