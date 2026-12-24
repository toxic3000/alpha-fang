// Builds en inglés. Clave = texto en español tal como sale en pantalla; {1}, {2}… = partes que cambian.
import { WHY_EN } from '../../js/builds-core.js';
import { TXT_EN } from '../../js/build-stats.js';
import { SHARE_EN } from '../../js/build-share.js';

export default {
  ...TXT_EN, ...SHARE_EN,   // nombres de las estadísticas y avisos de los códigos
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
  // ---------- builds completas ----------
  'Tus builds con mods, arcanos, fragmentos, Helminth y Riven, y los números que dan.': 'Your builds with mods, arcanes, shards, Helminth and Riven, and the numbers they give.', 'Cambiar de pestaña: mods, arcanos, fragmentos o Helminth': 'Switch tabs: mods, arcanes, shards or Helminth', 'Volver a los mods': 'Back to the mods',
  'tu Riven': 'your Riven',
  // pestañas y tablero
  'Qué poner': 'What to add', 'Colección': 'Collection', 'Arcanos': 'Arcanes', 'Fragmentos': 'Shards', 'Helminth': 'Helminth', 'Números': 'Numbers', 'Números clave': 'Key numbers',
  'Comparar': 'Compare', 'Compartir': 'Share', 'Arcano': 'Arcane', 'Arcano {1}': 'Arcane {1}', 'arcano {1}': 'arcane {1}', 'Sin poner': 'Empty', 'vacío': 'empty', 'vacío.': 'empty.', 'Fuera del catálogo': 'Not in the catalog',
  'Fragmentos de Archon': 'Archon Shards', 'Fragmento': 'Shard', 'Fragmento {1}': 'Shard {1}', 'Helminth {1}': 'Helminth {1}', 'Sin cambio': 'No change', 'Riven propio': 'Your own Riven',
  'Estos arcanos están repetidos o no van en ese hueco, y no cuentan:': 'These arcanes are repeated or do not go in that slot, and are not counted:', 'Cargando…': 'Loading…', 'No se pudieron leer los datos.': 'The data could not be read.',
  'Buscar arcano o efecto…': 'Search arcane or effect…', 'Buscar habilidad o Warframe…': 'Search ability or Warframe…', 'Nada coincide con lo que buscas.': 'Nothing matches your search.',
  // arcanos y fragmentos
  'Huecos de arcano': 'Arcane slots', 'Ese arcano no está en los datos de esta versión.': 'That arcane is not in this version’s data.', 'Toca un arcano para ponerlo en este hueco.': 'Pick an arcane for this slot.',
  'Los datos del juego traen el efecto de los arcanos solo en inglés.': 'The game data has arcane effects in English only.',
  'Ya está en el arcano {1}': 'Already in arcane {1}', 'Ya está en el arcano {1}. No se puede repetir.': 'Already in arcane {1}. It cannot be repeated.', 'Ese arcano ya está puesto.': 'That arcane is already equipped.', 'Rango {1}.': 'Rank {1}.',
  'Huecos de fragmento': 'Shard slots', 'Tauforged': 'Tauforged', 'Tauforged.': 'Tauforged.', 'Normal.': 'Normal.', 'Repetir en los vacíos': 'Repeat in the empty ones', 'Toca un efecto para poner su fragmento en este hueco.': 'Pick an effect to put its shard in this slot.',
  'No funciona en esta Warframe': 'It does not work on this Warframe', 'No se suma a los números': 'Not added to the numbers',
  // Helminth
  'Habilidad que se sustituye': 'Ability being replaced', 'sustituida': 'replaced', 'Primero toca la habilidad que quieres sustituir.': 'First pick the ability you want to replace.', 'Ahora elige la habilidad de Helminth que va en su lugar.': 'Now pick the Helminth ability that takes its place.',
  'Volver a las originales': 'Back to the originals', 'Habilidades originales.': 'Original abilities.', 'De': 'From', 'Propia de Helminth': 'Helminth’s own', 'Rango {1} de Helminth': 'Helminth rank {1}', 'de energía': 'energy', 'de escudo': 'shields', 'de espera': 'cooldown', 'Falta elegir qué sustituye': 'Choose what it replaces', 'Puesta': 'Equipped',
  'Esta Warframe ya la tiene': 'This Warframe already has it', 'Aquí solo puede sustituir a {1}': 'Here it can only replace {1}',
  // números
  'Calculando…': 'Calculating…', 'No se pudieron leer los datos de los números.': 'The data for the numbers could not be read.', 'Reintentar': 'Try again', 'No se pudieron calcular los números de esta build.': 'This build’s numbers could not be calculated.',
  'Si lo pones:': 'If you add it:', 'No cambia los números.': 'It does not change the numbers.', 'También cambia:': 'Also changes:', 'Con': 'With', 'no cambian': 'no change', 'Tu último cambio': 'Your last change', 'mejora': 'better', 'empeora': 'worse',
  'Base': 'Base', 'estimación': 'estimate', 'Aguante': 'Toughness', 'Fuerza': 'Strength', 'Duración': 'Duration', 'Alcance': 'Range', 'Eficiencia': 'Efficiency', 'Daño/s': 'Damage/s', 'Por disparo': 'Per shot', 'Por golpe': 'Per hit', 'Estados/s': 'Status/s', 'Crítico': 'Critical', 'Mult. crítico': 'Crit. mult.', 'Estado': 'Status', 'Velocidad': 'Speed',
  'Daño medio por golpe': 'Average damage per hit', 'Modo de ataque': 'Attack mode', 'Daño por tipo': 'Damage by type', 'Daño del estado en el tiempo': 'Status damage over time', 'Condiciones': 'Conditions', 'Habilidades': 'Abilities', 'Va para tus armas': 'Goes to your weapons', 'No entra en los números': 'Not in the numbers', 'Ten en cuenta': 'Keep in mind',
  'Combo': 'Combo', 'Estados en el enemigo': 'Statuses on the enemy', 'Facción': 'Faction', 'Sin facción': 'No faction', 'Infestados': 'Infested', 'El Murmullo': 'The Murmur', 'Conscientes': 'Sentients', 'Con tu Warframe': 'With your Warframe', 'Ninguna': 'None', 'No tienes builds de Warframe': 'You have no Warframe builds',
  'encendidas': 'on', 'Encender todas': 'Turn all on', 'Apagar todas': 'Turn all off', 'Condiciones encendidas.': 'Conditions on.', 'Condiciones apagadas.': 'Conditions off.', 'por cada una': 'each', 'Acumulaciones': 'Stacks', 'Sin datos de cuánto cambian:': 'No data on how much they change:', 'Faltan valores:': 'Missing values:', 'Cuesta escudo': 'Costs shields', 'Sin energía, espera': 'No energy, cooldown', 'Ataque': 'Attack', 'ninguna encendida': 'none on',
  // Riven propio
  'Tus Rivens': 'Your Rivens', 'Escribe las estadísticas del tuyo y úsalo en tus builds.': 'Enter your Riven’s stats and use it in your builds.', 'Editar Riven': 'Edit Riven', 'Para': 'For', 'Lo guardas una vez y lo usas en todas las builds de esa arma y sus variantes.': 'Save it once and use it in every build for that weapon and its variants.',
  'Tus Rivens de esta arma': 'Your Rivens for this weapon', 'Nuevo': 'New', 'Nombre (opcional)': 'Name (optional)', 'Elige': 'Choose', 'Escribe los números como los ves en el juego con ese rango.': 'Enter the numbers as the game shows them at that rank.',
  'Estadística {1}': 'Stat {1}', 'Estadística negativa': 'Negative stat', 'Valor {1}': 'Value {1}', 'Valor de la negativa': 'Negative stat value', 'Sin estadística': 'No stat', 'Sin negativa': 'No negative', 'Solo con Riven Splicing': 'Only with Riven Splicing',
  'Borrar de mis Rivens': 'Delete from my Rivens', 'Guardar': 'Save', 'Guardar y poner': 'Save and equip', 'Aquí verás cómo queda.': 'You will see it here.', 'Riven guardado': 'Riven saved', 'Riven borrado. Las builds que lo usan lo conservan.': 'Riven deleted. Builds that use it keep it.',
  'Elige qué estadística es.': 'Choose which stat it is.', 'Esa estadística está dos veces.': 'That stat is there twice.', 'Esa estadística no puede ser buena.': 'That stat cannot be positive.', 'Esa estadística no puede ser negativa.': 'That stat cannot be negative.', 'Escribe su número.': 'Enter its number.', 'Con ese signo es una estadística negativa: va en el último renglón.': 'With that sign it is a negative stat: it goes in the last row.', 'Con ese signo es una estadística buena: va en los renglones de arriba.': 'With that sign it is a positive stat: it goes in the rows above.',
  'Escríbelo como sale en el juego, por ejemplo 1.45.': 'Enter it as the game shows it, for example 1.45.', 'Escríbelo como sale en el juego, por ejemplo 0.55.': 'Enter it as the game shows it, for example 0.55.', 'Ese número es más alto de lo que puede dar un Riven.': 'That number is higher than a Riven can roll.',
  'Un Riven tiene al menos dos estadísticas buenas.': 'A Riven has at least two positive stats.', 'Elige su polaridad.': 'Choose its polarity.', 'Los datos de los Rivens todavía se están cargando.': 'The Riven data is still loading.', 'Esta arma no lleva Riven.': 'This weapon has no Rivens.',
  // comparar
  'Comparar builds': 'Compare builds', 'Build A': 'Build A', 'Build B': 'Build B', 'Mi build antes de los cambios': 'My build before the changes', 'Número': 'Number', 'Diferencia': 'Difference', 'Sus números son iguales.': 'Their numbers are the same.', '1 número es igual.': '1 number is the same.', '{1} números son iguales.': '{1} numbers are the same.',
  'Con qué se calculó': 'What it was calculated with', 'Parte de la diferencia viene de aquí, no de los mods.': 'Part of the difference comes from here, not from the mods.', 'Igual en las dos:': 'Same in both:',
  'Lo que cambia en el tablero': 'What changes on the board', 'Parte': 'Part', 'Se quita': 'Removed', 'Se agrega': 'Added', 'Cambia': 'Changes', 'Otra versión': 'Another version', 'Otro rango': 'Another rank', 'Otra polaridad': 'Another polarity', 'Vacía': 'Empty', 'Mod': 'Mod', 'Sí': 'Yes', 'No': 'No', 'Forma': 'Forma',
  'Tienen los mismos mods en otro orden: eso puede cambiar cómo se combinan los elementos.': 'They have the same mods in a different order: that can change how elements combine.', 'Dejar mi build como en A': 'Make my build like A', 'Tu build quedó como al abrirla': 'Your build is back to how you opened it', 'Tu build quedó como al abrirla.': 'Your build is back to how you opened it.',
  // compartir y abrir un código
  'Lleva solo esta build: nada de tu cuenta ni de tu colección.': 'It carries only this build: nothing from your account or your collection.', 'Incluir el nombre:': 'Include the name:', 'Código': 'Code', 'Copiar código': 'Copy code', 'Texto para Discord': 'Text for Discord', 'Copiar texto para Discord': 'Copy text for Discord',
  'no va en el código. Los números del texto son sin ella, para que coincidan con lo que verá quien lo abra.': 'is not in the code. The numbers in the text leave it out, so they match what whoever opens it will see.',
  'Código copiado': 'Code copied', 'Texto copiado': 'Text copied', 'No se pudo copiar. Selecciona el texto y usa Ctrl+C.': 'It could not be copied. Select the text and use Ctrl+C.', 'Los datos todavía se están cargando.': 'The data is still loading.',
  'Abrir un código': 'Open a code', 'Ver la build de ese código': 'See that code’s build', 'Pega el código o el mensaje completo. Lo ves antes de guardarlo.': 'Paste the code or the whole message. You see it before saving it.', 'Código de la build': 'Build code',
  'Lo que hay que saber': 'What you should know', 'Tu catálogo tiene todo lo que trae.': 'Your catalog has everything it carries.', 'Guardar en mis builds': 'Save to my builds', 'Build guardada': 'Build saved',
};
