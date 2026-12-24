// Builds en inglés. Clave = texto en español tal como sale en pantalla; {1}, {2}… = partes que cambian.
import { WHY_EN } from '../../js/builds-core.js';

export default {
  ...WHY_EN,   // por qué un mod no entra en una ranura
  // «Tus builds»
  'Nueva build': 'New build',
  'Busca un warframe o arma (ej. Rhino Prime, Soma)…': 'Search a Warframe or weapon (e.g. Rhino Prime, Soma)…',
  'No encontré ese equipo. Prueba con otra parte de su nombre.': 'No gear found. Try another part of its name.',
  'Su equipo no está en el catálogo de ahora. La build sigue guardada.': 'Its gear isn’t in the current catalog. The build is still saved.',
  '1 mod': '1 mod', '{1} mods': '{1} mods', '{1} Forma': '{1} Forma', 'mod': 'mod', 'mods': 'mods', 'Mods': 'Mods',
  'Capacidad': 'Capacity',
  'tu build': 'your build',
  // barra
  'Duplica la capacidad': 'Doubles the capacity',
  'Reactor': 'Reactor', 'Catalizador': 'Catalyst',
  'de capacidad libre': 'capacity left', 'te pasas de capacidad': 'over capacity', 'Capacidad usada': 'Capacity used',
  'usas {1} de {2}': 'using {1} of {2}', '{1} + {2} de aura': '{1} + {2} from aura', '{1} + {2} de postura': '{1} + {2} from stance',
  'Cuenta las que pide subir a rango 40': 'Includes the ones needed to reach rank 40',
  'Deshacer (Ctrl+Z)': 'Undo (Ctrl+Z)',
  'Acomodar': 'Make it fit',
  // tablero
  'Equipo': 'Gear', 'Ranuras especiales': 'Special slots', 'Ranuras de mods': 'Mod slots',
  'Exilus': 'Exilus', 'Aura {1}': 'Aura {1}',
  'Mod fuera del catálogo': 'Mod not in the catalog',
  'Rango y Forma': 'Rank and Forma', 'Poner Forma': 'Add Forma',
  'Ya no tienen ranura en este equipo:': 'No longer have a slot on this gear:', 'Descartar': 'Discard', 'Descartado.': 'Discarded.',
  'Flechas para moverte, Enter para elegir, Espacio para llevar el mod a otra ranura, Supr para quitarlo, números para el rango y la tecla de menú para la Forma.':
    'Arrows to move, Enter to pick, Space to carry the mod to another slot, Delete to remove it, numbers for the rank and the menu key for Forma.',
  // colección
  'Colección de mods': 'Mod collection',
  'Buscar mod o efecto…': 'Search mod or effect…', 'Buscar mod o efecto': 'Search mod or effect',
  'Rareza': 'Rarity', 'Tipo': 'Type', 'Aumentos y exclusivos': 'Augments and exclusives',
  'Coinciden': 'Matching', 'Costo': 'Cost', 'Caben': 'Fits',
  'Quitar filtros': 'Clear filters',
  'El catálogo todavía no trae mods para este equipo.': 'The catalog has no mods for this gear yet.',
  'Arrastra un mod al tablero o tócalo para ponerlo. Clic derecho en una ranura: rango y Forma.': 'Drag a mod onto the board or click it to place it. Right-click a slot for rank and Forma.',
  'Eliges para:': 'Picking for:', 'Eliges para': 'Picking for', 'Ver todos': 'Show all',
  'Puesto': 'Equipped', 'Sin ranura libre': 'No free slot', 'Faltan {1}': '{1} short',
  'No hay una ranura libre para este mod. Elige una ranura para cambiar el que tiene.': 'No free slot for this mod. Pick a slot to replace the one it holds.',
  'Ya está puesto: {1}': 'Already equipped: {1}',
  // atajos
  'llevar el mod': 'carry the mod', 'quitarlo': 'remove it', 'rango': 'rank', 'Espacio': 'Space', 'Supr': 'Del', 'Menú': 'Menu', 'Mayús': 'Shift',
  'Tablero de builds, con el foco en una ranura': 'Build board, with the focus on a slot', 'Moverte entre las ranuras': 'Move between slots', 'Elegir la ranura y buscar un mod para ella': 'Pick the slot and search a mod for it',
  'Llevar el mod a otra ranura; otra vez para soltarlo': 'Carry the mod to another slot; again to drop it', 'Quitar el mod': 'Remove the mod', 'Cambiar el rango del mod': 'Change the mod rank', 'Rango y Forma de la ranura': 'Slot rank and Forma',
  // cartas
  'Cuesta': 'Costs', 'Da': 'Gives', 'coincide': 'matches', 'choca': 'clashes',
  'Al máximo:': 'At max rank:', 'Conjunto de {1}': 'Set of {1}',
  'Coincide: da el doble.': 'Match: gives double.', 'Coincide: cuesta la mitad.': 'Match: costs half.',
  'Choca: da menos capacidad.': 'Clash: gives less capacity.', 'Choca: cuesta más.': 'Clash: costs more.',
  'Te pasarías por {1} de capacidad.': 'You would be {1} over capacity.', 'Quedarían {1} de capacidad.': '{1} capacity would be left.',
  // menú de la ranura
  'Polaridad de la ranura': 'Slot polarity', 'de fábrica': 'factory', 'Cambiar mod': 'Change mod',
  // «Acomodar»
  'Acomodar la build': 'Make the build fit',
  'Todo cabe: quedan {1} de capacidad.': 'Everything fits: {1} capacity left.',
  'Poner el Reactor Orokin': 'Install the Orokin Reactor', 'Poner el Catalizador Orokin': 'Install the Orokin Catalyst',
  'Poner las Forma que faltan': 'Add the missing Forma', 'Mover mods y poner Forma': 'Move mods and add Forma', '{1} Forma · quedan {2}': '{1} Forma · {2} left',
  'Bajar rangos hasta que quepa': 'Lower ranks until it fits', 'Cambia 1 mod': 'Changes 1 mod', 'Cambia {1} mods': 'Changes {1} mods',
  'Todos los mods a rango máximo': 'All mods to max rank', 'Volver a las polaridades de fábrica': 'Back to factory polarities', 'Quitar todos los mods': 'Remove all mods',
  'Tablero vacío': 'Board cleared', 'Polaridades de fábrica': 'Factory polarities', 'Mods a rango máximo': 'Mods at max rank', 'Rangos ajustados': 'Ranks adjusted',
  'Capacidad duplicada': 'Capacity doubled', 'Listo con {1} Forma': 'Done with {1} Forma', 'Listo.': 'Done.',
  // arrastrar y avisos para el lector de pantalla
  'Suelta aquí para quitarlo': 'Drop here to remove it', 'Suelta para quitarlo': 'Drop to remove it',
  'Quedan {1} de capacidad.': '{1} capacity left.',
  '{1}: vacía.': '{1}: empty.', '{1}: Sin polaridad.': '{1}: no polarity.', 'Rango {1} de {2}.': 'Rank {1} of {2}.', 'Ranura {1}.': 'Slot {1}.', 'Aura {1}.': 'Aura {1}.', 'Postura.': 'Stance.',
  'Llevas {1}.': 'Carrying {1}.', 'Flechas para elegir la ranura, Espacio para soltar, Esc para cancelar.': 'Arrows to pick the slot, Space to drop, Esc to cancel.',
  'Aquí sí se puede.': 'It fits here.', 'Se queda donde estaba.': 'It stays where it was.',
};
