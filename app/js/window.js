// Ajustes de la ventana: seguir junto al reloj y arrancar con Windows.
import { winPrefs, setWinPref, trayLabels, onWindow, notify } from './net.js';
import { store } from './store.js';
import { toggleMini } from './mini.js';

const $ = s => document.querySelector(s);
export async function renderWindow() {
  const p = await winPrefs();
  $('#w-tray').checked = p.tray;
  $('#w-auto').checked = p.auto;
}
/** h: {toast} */
export function bindWindow({ toast }) {
  trayLabels(['Abrir Alfa Fang', 'Salir', 'Versión mini']);
  renderWindow();
  const change = (id, key, on, off) => $(id).addEventListener('change', async e => {
    const want = e.target.checked;
    try { await setWinPref(key, want); toast(want ? on : off); } catch { toast('Windows no dejó cambiar ese ajuste'); }
    renderWindow();
  });
  change('#w-tray', 'tray', 'Al cerrarla, sigue junto al reloj', 'Al cerrarla, se apaga');
  change('#w-auto', 'auto', 'Se abrirá al encender la PC', 'Ya no se abre sola');
  // La primera vez que se esconde, avisa dónde quedó.
  onWindow('af-hidden', () => {
    if (store.setting('trayTold')) return;
    store.setSetting('trayTold', true);
    notify('Alfa Fang sigue abierta', 'Está junto al reloj. Para apagarla: clic derecho en su icono y Salir.');
  });
  onWindow('af-mini', () => toggleMini(true));
}
