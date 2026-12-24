// El foco del teclado al volver a dibujar (app/js/focus.js).   node --test tools/focus.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { keepFocus } from '../app/js/focus.js';

const { window } = new JSDOM('<div id="a"></div><button id="fuera"></button>'); globalThis.document = window.document;
const el = document.querySelector('#a'), on = () => document.activeElement;
/** Dibuja html, enfoca sel, vuelve a dibujar con next y devuelve el que quedó con el foco. */
const turn = (html, sel, next, before = () => {}) => { el.innerHTML = html; const x = el.querySelector(sel); x.focus(); assert.equal(on(), x); before(x); keepFocus(el, () => { el.innerHTML = next; }); return on(); };

test('el mismo control: por id, por sus data-* y, si se repite, por su lugar', () => {
  const list = '<select id="way"><option>a</option></select><button class="chip" data-k="1">1</button><button class="chip" data-k="1">otro</button>';
  assert.equal(turn(list, '#way', list).id, 'way');
  assert.equal(turn(list, 'button:last-child', list).textContent, 'otro');
  assert.equal(turn(list, '[data-k]', list.replace('class="chip"', 'class="chip active"')).textContent, '1');
});
test('si desapareció: el que lo sustituye, el siguiente o el anterior, nunca se pierde', () => {
  const row = u => `<article class="r"><div class="b"><button class="btn" data-want="${u}">w${u}</button><button class="btn" data-own="${u}">o${u}</button></div></article>`;
  assert.equal(turn(row(1) + row(2) + row(3), '[data-own="2"]', row(1) + row(3)).textContent, 'o3');
  assert.equal(turn(row(1) + row(2), '[data-want="2"]', row(1)).textContent, 'w1');
  assert.equal(turn(row(1) + row(2) + row(3), '[data-want="2"]', row(1) + row(9) + row(3)).textContent, 'w9', 'uno nuevo en su sitio');
  assert.equal(turn('<button class="btn" data-ss="start">Empezar</button>', 'button', '<button class="btn" data-ss="more">+15</button><button class="btn" data-ss="end">Fin</button>').textContent, '+15');
  assert.equal(turn('<div class="t"><div class="b"><button class="btn" data-tok="x">Funcionó</button></div></div>', 'button', '<button data-otro="1"></button><div class="t ok"><div class="b"><button class="link" data-tclear="x">Volver</button></div></div>').textContent, 'Volver');
  assert.equal(turn('<button data-solo="1">a</button>', 'button', '<p>nada</p><button data-x="">b</button>').textContent, 'b');
});
test('un botón apagado o escondido no recibe el foco', () => {
  const step = off => `<div class="row"><span class="step"><button class="btn" data-less="1">−</button><button class="btn" data-more="1"${off ? ' disabled' : ''}>+</button></span></div>`;
  assert.equal(turn(step(), '[data-more]', step(true)).textContent, '−');
  assert.equal(turn('<button data-a="1">1</button><button data-a="2">2</button>', '[data-a="1"]', '<div hidden><button data-a="1">1</button></div><button data-a="2">2</button>').textContent, '2');
});
test('conserva lo que ibas escribiendo y no toca lo de fuera', () => {
  const x = turn('<input type="text" id="q" value="">', '#q', '<input type="text" id="q" value="">', i => { i.value = 'rhino'; i.setSelectionRange(2, 2); });
  assert.deepEqual([x.value, x.selectionStart], ['rhino', 2]);
  assert.equal(turn('<input type="number" id="n" value="5">', '#n', '<input type="number" id="n" value="5">', i => { i.value = '45'; }).value, '45');
  document.querySelector('#fuera').focus(); keepFocus(el, () => { el.innerHTML = '<button>1</button>'; }); assert.equal(on().id, 'fuera');
  assert.equal(keepFocus(el, () => 7), 7);
});
