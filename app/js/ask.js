// Pregunta dentro de la app, para lo que conviene pensar dos veces.
const $ = s => document.querySelector(s);

/** Devuelve true si tocaste el botón principal; cerrar la ventanita cuenta como no. */
export function ask({ title, lines, yes, no }) {
  const d = $('#ask');
  if (d.open) d.close();
  $('#ask-title').textContent = title;
  $('#ask-body').replaceChildren(...lines.map(l => { const p = document.createElement('p'); p.textContent = l; return p; }));
  $('#ask-yes').textContent = yes;
  $('#ask-no').textContent = no || ''; $('#ask-no').hidden = !no;
  return new Promise(ok => {
    let said = false;
    $('#ask-yes').onclick = () => { said = true; d.close(); };
    $('#ask-no').onclick = () => d.close();
    d.addEventListener('close', () => ok(said), { once: true });
    d.showModal();
  });
}
