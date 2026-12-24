// Ficha de un objeto en inglés. Clave = texto en español tal como sale en pantalla; {1}, {2}… = partes que cambian.
import { TXT_EN } from '../../js/relic-plan-core.js';

export default {
  ...TXT_EN,   // refinar, fisuras abiertas y hace cuánto, de relic-plan-core.js
  // cabecera
  'Secciones de la ficha': 'Item sections', 'Resumen': 'Overview', 'Estadísticas': 'Stats', 'Habilidades': 'Abilities', 'Volver a': 'Back to',
  'Pide maestría {1}': 'Requires Mastery {1}', 'No pide maestría': 'No Mastery requirement', 'ya puedes usarlo': 'you can use it', 'te falta 1 rango': '1 rank to go', 'te faltan {1} rangos': '{1} ranks to go',
  '{1} de {2} piezas salen de reliquias de hoy': '{1} of {2} parts drop from current relics', 'Todas sus reliquias están en la bóveda': 'All of its relics are vaulted', 'Dominado': 'Mastered',
  'No se comercia en warframe.market.': 'Not traded on warframe.market.', 'Ver vendedores': 'See sellers',
  'venta más baja en línea': 'lowest sell order online', 'venta más baja en línea · compran a {1}': 'lowest sell order online · buyers pay {1}', 'Sin conexión: es de {1}': 'Offline: this is from {1}',
  'Buscando precio en warframe.market…': 'Looking up the price on warframe.market…', 'Nadie lo vende en línea ahora.': 'Nobody online is selling it right now.',
  // lo mejor ahora
  'Lo mejor ahora': 'Best option now', 'Ya tienes piezas sueltas': 'You already have spare parts', 'Usarlas aquí': 'Use them here', 'Ya tienes todas sus piezas': 'You have all of its parts',
  'Falta marcar o anotar {1} de sus recursos y armas. Si ya los tienes, empieza en la fundición.': '{1} of its resources and weapons are not checked off or counted yet. If you have them, start it in the Foundry.', 'Empieza en la fundición.': 'Start it in the Foundry.',
  'Abre': 'Open', 'Puede salir:': 'Can drop:', 'Probabilidad de sacar algo que te falta': 'Chance of getting something you need', 'La reliquia sale en': 'The relic drops from', 'También sirven:': 'These also work:',
  'Fisura {1} abierta:': '{1} fissure open:', 'Ahora no hay fisura {1} abierta.': 'No {1} fissure is open right now.', 'termina en': 'ends in', 'Tormenta del Vacío': 'Void Storm', 'Camino de Acero': 'Steel Path',
  'O cómpralo ya: {1} pl.': 'Or buy it now: {1}p.', 'O compra ya lo que falta: {1} pl.': 'Or buy what is missing now: {1}p.', 'Precio visto {1}': 'Price seen {1}',
  'Marcada 1 pieza que tenías suelta': 'Checked off 1 spare part', 'Marcadas {1} piezas que tenías sueltas': 'Checked off {1} spare parts',
  // piezas y origen
  'Piezas que ya tienes': 'Parts you already have', 'Recursos': 'Resources', 'Sueltas': 'Spare', 'Quitar una': 'Remove one', 'Agregar una': 'Add one', 'Usar aquí': 'Use here', 'Tienes': 'You have', 'Tienes {1}': 'You have {1}', 'tienes {1}': 'you have {1}',
  'Cuánto tienes de {1}': 'How many {1} you have', 'Te alcanza': 'You have enough', 'Te faltan {1}': 'You need {1} more', 'Lo tienes': 'You have it', 'Es otro objeto: también hay que conseguirlo.': 'It is a separate item: you need to get it too.', 'Ver su ficha': 'Open its page',
  'Su origen está en «Dónde se consigue».': 'See “Where to get it” for its source.', 'De dónde sale': 'Where it drops', 'Con reputación': 'With standing', 'De un evento': 'From an event', 'Aventura': 'Quest',
  'Reliquia': 'Relic', 'Reliquias y probabilidad según su refinamiento': 'Relics and drop chance by refinement', 'Más reliquias': 'More relics', 'Ver otras {1} reliquias': 'See {1} more relics', 'Ver otros {1} lugares': 'See {1} more places',
  'Dónde se consigue': 'Where to get it', 'Descripción': 'Description', 'Tu nota': 'Your note', 'Tu rango': 'Your rank', 'Puntos de maestría': 'Mastery points',
  // estadísticas
  'No se pudieron leer los datos': 'The data could not be read', 'Cierra y abre la app para intentarlo otra vez.': 'Close and reopen the app to try again.',
  'Sin números': 'No numbers', 'Los datos del juego no traen las estadísticas de este objeto. En las piezas modulares dependen de cómo lo armes.': 'The game data has no stats for this item. For modular parts they depend on how you build it.',
  'Contra los demás': 'Compared with the rest', 'Hay muy pocos de su tipo para compararlo.': 'There are too few of its kind to compare it.', 'Mientras más llena la barra, a más supera. La raya del centro es la mitad del grupo.': 'The fuller the bar, the more of them it beats. The middle line is half of the group.',
  'Se compara a rango 30, sin mods.': 'Compared at rank 30, without mods.', 'Todo sin mods.': 'All without mods.', 'Rango 0': 'Rank 0', 'Rango 30': 'Rank 30',
  'Igual que los demás': 'Same as the rest', 'Lo mejor de su grupo': 'Best in its group', 'Lo más bajo de su grupo': 'Lowest in its group', 'Supera al {1} %': 'Beats {1}%', 'Por debajo del {1} %': 'Below {1}%',
  'Salud': 'Health', 'Lo que aguantas antes de caer.': 'How much you can take before going down.', 'Escudo': 'Shield', 'Se gasta antes que la salud y se recupera solo.': 'Runs out before health and recharges on its own.',
  'Armadura': 'Armor', 'Reduce el daño a la salud: con 300 se queda en la mitad.': 'Reduces damage to health: 300 cuts it in half.', 'Energía': 'Energy', 'La que puedes juntar para usar habilidades.': 'How much you can store to cast abilities.',
  'Qué tan rápido corre: 1 es la velocidad base.': 'How fast it runs: 1 is the base speed.',
  'Qué tan seguido el daño sale crítico.': 'How often damage is critical.', 'Daño crítico': 'Critical damage', 'Por cuánto se multiplica un crítico.': 'How much a critical hit is multiplied by.',
  'Qué tan seguido aplica el efecto de su tipo de daño.': 'How often it applies the effect of its damage type.', 'Disposición de Riven': 'Riven disposition', 'Mientras más alta, mejores números le da un Riven.': 'The higher it is, the better the numbers a Riven gives it.',
  'Daño por disparo': 'Damage per shot', 'Daño por golpe': 'Damage per hit', 'La suma de todos sus tipos de daño, sin mods.': 'All of its damage types added up, without mods.', 'Disparos por segundo.': 'Shots per second.',
  'Multidisparo': 'Multishot', 'Proyectiles que salen en cada disparo.': 'Projectiles fired with each shot.', 'Cargador': 'Magazine', 'Disparos antes de recargar.': 'Shots before you reload.', 'Recarga': 'Reload', 'Lo que tarda en recargar. Menos es mejor.': 'How long it takes to reload. Lower is better.',
  'Precisión': 'Accuracy', 'Qué tan juntos caen los disparos.': 'How close together the shots land.', 'Qué tan rápido encadena los golpes.': 'How fast it chains hits.', 'Alcance': 'Range', 'Hasta dónde llega el golpe.': 'How far the hit reaches.',
  'Su daño, sin contar el combo.': 'Its damage, not counting the combo.', 'Preparación del pesado': 'Heavy attack wind-up', 'Lo que tarda en salir. Menos es mejor.': 'How long it takes to come out. Lower is better.', 'Su daño al caer desde el aire.': 'Its damage when you drop from the air.',
  'Lo que dura la cuenta sin pegar.': 'How long the counter lasts without a hit.', 'Qué tan ancho cubre al bloquear.': 'How wide it covers when you block.',
  'Gatillo': 'Trigger', 'Ruido': 'Noise', 'Silenciosa': 'Silent', 'Alerta a los enemigos': 'Alerts enemies', 'Automático': 'Auto', 'Ráfaga': 'Burst', 'Ráfaga automática': 'Auto burst', 'Mantener': 'Held', 'Carga': 'Charge', 'Dúplex': 'Duplex', 'Activo': 'Active',
  'Daño por tipo': 'Damage by type', 'Sus ataques': 'Its attacks', 'Ataque': 'Attack', 'Daño': 'Damage', 'Crítico': 'Critical', 'Estado': 'Status', 'Por segundo': 'Per second', 'Instantáneo': 'Hitscan', 'Proyectil': 'Projectile', 'Área': 'Area', 'Lanzado': 'Thrown', 'Daño en el tiempo': 'Damage over time', 'carga {1} s': '{1} s charge',
  'Otras versiones': 'Other versions',
  // habilidades
  'Sin datos de sus habilidades': 'No ability data', 'Los datos del juego que usa la app no las traen todavía.': 'The game data the app uses does not include them yet.', 'Pasiva': 'Passive', 'Cuesta energía: {1}': 'Energy cost: {1}', 'Cuesta escudo: {1}': 'Shield cost: {1}',
  'Donde ves una X, el juego pone un número que los datos no traen.': 'Where you see an X, the game shows a number the data does not include.', 'El costo y los valores son a rango máximo y sin mods.': 'Cost and values are at max rank, without mods.', 'El costo solo se conoce en las habilidades que Helminth puede copiar.': 'The cost is only known for abilities Helminth can copy.',
  // builds
  'Todavía no tienes builds de este objeto': 'You have no builds for this item yet', 'Crea una y prueba sus mods: verás la capacidad, la Forma y los números que da.': 'Create one and try its mods: you will see capacity, Forma and the resulting numbers.', 'Crear una build': 'Create a build',
  '{1} de {2} ranuras': '{1} of {2} slots', 'quedan {1} de capacidad': '{1} capacity left', 'te pasas por {1} de capacidad': '{1} over capacity',
  // market
  'No se comercia': 'Not tradable', 'Los jugadores no pueden venderse este objeto en warframe.market.': 'Players cannot sell this item to each other on warframe.market.', 'Precios de warframe.market': 'warframe.market prices', 'Qué': 'What', 'Te sobran': 'Extra', 'Precio': 'Price', 'Ducados': 'Ducats', 'Vendedores': 'Sellers',
  'El set completo': 'The full set', 'Conviene venderla': 'Better to sell it', 'Conviene cambiarla por ducados': 'Better to trade it for ducats', 'Sin consultar': 'Not checked', 'compran a {1}': 'buyers pay {1}', 'Ver vendedores de {1}': 'See sellers of {1}',
  'Sale más barato por piezas: {1} pl. Ahorras {2} pl.': 'Cheaper by parts: {1}p. You save {2}p.', 'Sale más barato el set: por piezas serían {1} pl. Ahorras {2} pl.': 'The set is cheaper: by parts it would be {1}p. You save {2}p.', 'Cuesta lo mismo el set que sus piezas.': 'The set costs the same as its parts.', 'Falta algún precio para comparar el set con sus piezas.': 'A price is missing to compare the set with its parts.',
  'Es la venta más baja publicada en línea, no una venta segura.': 'This is the lowest sell order online, not a guaranteed sale.', 'Se sugieren ducados si dan {1} o más por cada platino. Es una regla que puedes cambiar, no un dato del juego.': 'Ducats are suggested when they give {1} or more per platinum. It is a rule you can change, not game data.',
};
