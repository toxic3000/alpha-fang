// Recuperar y restaurar respaldos con la ventana de pregunta de verdad (jsdom, sin navegador).
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<dialog id="ask"><h2 id="ask-title"></h2><div id="ask-body"></div><button id="ask-yes"></button><button id="ask-no"></button></dialog>');
const D = window.HTMLDialogElement.prototype;
let asked = [], answer = true;
D.showModal = function () { this.setAttribute('open', ''); asked.push({ title: document.querySelector('#ask-title').textContent, text: document.querySelector('#ask-body').textContent }); setTimeout(() => document.querySelector(answer ? '#ask-yes' : '#ask-no').click()); };
D.close = function () { this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
const mem = new Map([['alphafang.lang', 'es']]);
let full = false;   // sin espacio solo para tus datos: en el programa, la copia previa va a un archivo
Object.assign(globalThis, { window, document: window.document, localStorage: { getItem: k => mem.get(k) ?? null, removeItem: k => mem.delete(k), setItem: (k, v) => { if (full && k === 'alphafang.v1') throw new Error('QuotaExceededError'); mem.set(k, String(v)); } } });
const { store } = await import('../app/js/store.js');
const { offerRecovery, useBackup } = await import('../app/js/backup.js');

const backup = (o, name = 'alpha-fang-2026-12-20.json', t = 1) => mem.set('alphafang.backups', JSON.stringify({ [name]: { t, text: JSON.stringify({ version: 1, exported: '2026-12-20T10:00:00Z', items: {}, ...o }) } }));
const reset = () => { asked = []; answer = true; full = false; store.failed = false; store.problem = null; };

for (const [what, o, says] of [['builds', { builds: [{ id: 'b1' }, { id: 'b2' }] }, /Builds guardadas: 2\./], ['Rivens', { rivens: [{ id: 'r1' }] }, /Rivens guardados: 1\./], ['historial', { history: [{ t: 1, n: 'Forma' }] }, null], ['tareas propias', { routine: { mine: [{ id: 'my:1', n: 'x', p: 'day' }] } }, null]])
  test(`datos dañados y un respaldo que solo trae ${what}: se ofrece`, async () => {
    reset(); backup(o); store.problem = { kind: 'broken' };
    assert.equal(await offerRecovery(), true);
    assert.match(asked[0].text, /Hay un respaldo del/); if (says) assert.match(asked[0].text, says);
    const k = Object.keys(o)[0]; assert.deepEqual(k === 'routine' ? store.data.routine.mine : store.data[k], k === 'routine' ? o.routine.mine : o[k]);
  });
test('un respaldo vacío no se ofrece', async () => {
  reset(); backup({}); store.problem = { kind: 'broken' };
  assert.equal(await offerRecovery(), false); assert.match(asked[0].text, /No encontré un respaldo que sirva/);
});
test('sin espacio al restaurar: lo dice, no cambia nada y lo tuyo sigue igual', async () => {
  reset(); store.data.items = { a: { st: 'owned', parts: {} } }; store.save();
  const before = mem.get('alphafang.v1'); let fails = 0; store.onFail = () => fails++; full = true;
  await assert.rejects(useBackup(JSON.stringify({ version: 1, items: { b: { st: 'owned', parts: {} } } })), /No hay espacio para guardar ese respaldo/);
  assert.deepEqual([Object.keys(store.data.items), mem.get('alphafang.v1') === before, fails], [['a'], true, 0]);
  full = false; assert.equal(await useBackup(JSON.stringify({ version: 1, items: { b: { st: 'owned', parts: {} } } })), true);
  assert.deepEqual([Object.keys(store.data.items), Object.keys(JSON.parse(mem.get('alphafang.v1')).items)], [['b'], ['b']]);
});
test('sin espacio al recuperar: la app abre igual y no dice que se recuperó', async () => {
  reset(); backup({ builds: [{ id: 'b1' }] }); store.problem = { kind: 'missing' }; full = true;
  assert.equal(await offerRecovery(), false); assert.equal(asked[1].title, 'No se pudo guardar');
});
