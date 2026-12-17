// Imágenes que no cargan (sin internet, o que ya no existen): se deja el hueco limpio, sin el icono roto.
// Va aquí y no en cada imagen: la protección de la página no permite código suelto dentro del HTML.
const off = new Set();
document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.src) { i.style.visibility = 'hidden'; off.add(i); } }, true);
document.addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && off.delete(i)) i.style.visibility = ''; }, true);
/** Al volver el internet, se piden otra vez las que faltaron. */
window.addEventListener('online', () => { for (const i of off) if (i.isConnected) { const s = i.src; i.src = ''; i.src = s; } else off.delete(i); });
