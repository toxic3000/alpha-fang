// Planeador de reliquias en inglés. Clave = texto en español tal como sale en pantalla; {1}, {2}… = partes que cambian.
import { TXT_EN } from '../../js/relic-plan-core.js';

export default {
  ...TXT_EN,   // refinar, trazas, probabilidad, precios guardados y fisuras: relic-plan-core.js
  // pestañas y controles
  'Mis reliquias': 'My relics', 'Planeador': 'Planner', 'Qué quieres': 'What you want', '¿Qué quieres sacar?': 'What do you want to get?',
  '1 de platino equivale a estos ducados': '1 platinum is worth this many ducats', 'Una pieza que me falta suma este platino': 'A part I’m missing adds this much platinum',
  'Jugadores en el escuadrón': 'Players in the squad', 'Era': 'Era', 'Todos abren la misma reliquia y tú te quedas con el mejor premio que salga.': 'Everyone opens the same relic and you keep the best reward that drops.',
  'Refinamiento': 'Refinement', 'El mejor': 'The best one', 'El que más rinde por traza': 'The one that gives the most per trace', 'Bóveda': 'Vault', 'Se consiguen hoy': 'Available today', 'Con fisura activa': 'With an active fissure', 'No importa': 'Doesn’t matter', 'Cualquiera': 'Any', 'Normal': 'Normal',
  'Solo las que tengo ({1})': 'Only the ones I have ({1})', 'Más opciones': 'More options', 'Qué precio usar': 'Which price to use', 'La venta más baja': 'The lowest listing', 'Lo que te pagan ya': 'What buyers pay right now', 'Quién refina': 'Who refines', 'Todo el escuadrón': 'The whole squad', 'Solo yo': 'Only me',
  'Si sale algo que me falta, me lo quedo siempre': 'If something I’m missing drops, I always keep it',
  // la mejor
  'Abre': 'Open', 'Consigue y abre': 'Get and open', 'Fisura activa': 'Active fissure', 'por apertura, en promedio': 'per opening, on average', 'de sacar algo que te falta': 'to get something you’re missing',
  'Si abres 10 así, serían unos {1} en total. En una sola puede salirte más o menos.': 'If you open 10 like this, it would be about {1} in total. A single one can give you more or less.',
  'Lo mejor que trae:': 'Its best reward:', 'Te lo llevas casi siempre.': 'You get it almost every time.', 'Te lo llevas {1} veces.': 'You get it {1} times.', '1 de cada {1}': '1 in {1}', '{1} de cada 10': '{1} in 10', 'casi siempre': 'almost always',
  'Ya tienes {1}.': 'You already have {1}.', 'No la tienes, pero se consigue hoy. Abre su detalle para ver dónde.': 'You don’t have it, but it is available today. Open its details to see where.',
  'Hay una fisura para abrirla:': 'There is a fissure to open it:', 'Ahora no hay una fisura para abrirla.': 'There is no fissure to open it right now.', 'Le sigue': 'Next is', ', con {1}.': ', with {1}.', 'Ver sus premios': 'See its rewards', 'La mejor: {1}, {2}.': 'The best one: {1}, {2}.',
  'Sin precios': 'No prices', 'Sin datos': 'No data',
  'Primero di qué te falta': 'First say what you’re missing', 'Ver por platino': 'Rank by platinum', 'Ninguna de esta lista trae algo que te falte': 'None on this list has something you’re missing', 'Prueba con las que se consiguen hoy o con todas.': 'Try the ones available today, or all of them.',
  'Ver las que se consiguen hoy': 'See the ones available today', 'Ver todas': 'See all', 'Faltan precios para decirte cuál conviene': 'Prices are missing to tell you which one to open', 'Actualízalos una vez y quedan guardados para cuando no haya internet.': 'Update them once and they are saved for when you’re offline.',
  'Con esto, ninguna destaca': 'With this, none stands out', 'Los premios de esta lista cuentan 0 con lo que elegiste. Cambia qué quieres sacar o los filtros.': 'The rewards on this list count as 0 with what you chose. Change what you want to get, or the filters.', 'Quitar filtros': 'Clear filters',
  // trazas
  'En qué gastar tus trazas': 'What to spend your traces on', 'Trazas del Vacío que tienes': 'Void Traces you have', 'Con tu rango de maestría te caben {1}.': 'Your Mastery Rank lets you hold {1}.', 'En cuáles gastarlas': 'Which ones to spend them on',
  'Anota cuántas reliquias tienes en «Mis reliquias» y aquí verás en cuáles gastarlas.': 'Note how many relics you have in “My relics” and you’ll see here which ones to spend them on.', 'Escribe cuántas tienes y te digo en cuáles reliquias tuyas rinden más.': 'Type how many you have and I’ll tell you which of your relics make the most of them.',
  '{1} trazas': '{1} traces', '+{1} cada una': '+{1} each', 'Te sobran {1} trazas.': 'You have {1} traces left over.', 'Cuenta todas tus reliquias intactas, aunque un filtro las esconda. Las que ya refinaste se quedan como están.': 'It counts all your intact relics, even if a filter hides them. The ones you already refined stay as they are.',
  // precios
  'Precios de esta lista': 'Prices for this list', 'Bajando la lista de warframe.market…': 'Downloading the warframe.market list…', 'Reintentar': 'Try again', 'Detener': 'Stop', 'Deteniendo…': 'Stopping…', 'Preparando la lista…': 'Getting the list ready…', 'Avance de los precios': 'Price update progress', 'Van {1} de {2} precios.': '{1} of {2} prices done.',
  'La lista se acomoda al terminar. Puedes seguir usando la app.': 'The list is sorted again when it finishes. You can keep using the app.', 'Lo detuviste: se actualizaron {1} y faltan {2}.': 'You stopped it: {1} updated and {2} left.', 'No se pudo consultar warframe.market. Revisa tu conexión: mientras, se usa lo guardado.': 'warframe.market could not be reached. Check your connection: saved data is used in the meantime.',
  'Para lo que elegiste, los precios casi no cambian el orden.': 'For what you chose, prices barely change the order.', 'Son de warframe.market. Solo se consultan cuando tocas el botón, y se guardan en esta PC.': 'They come from warframe.market. They are only checked when you press the button, and they are saved on this PC.',
  // la lista
  'De mejor a peor': 'Best to worst', '1 reliquia': '1 relic', '{1} reliquias': '{1} relics', 'La probabilidad de que en una apertura salga al menos una pieza que te falta. Sale de las tablas del juego.': 'The chance that at least one part you’re missing drops in one opening. It comes from the game’s tables.',
  'Lo que te llevas en promedio en cada apertura. Entre más alto, mejor.': 'What you get on average in each opening. The higher, the better.', 'Buscarla en Mis reliquias': 'Search in My relics', 'Ver {1} más': 'See {1} more',
  'Platino por apertura': 'Platinum per opening', 'Ducados por apertura': 'Ducats per opening', 'Sale algo que te falta': 'Drops something you’re missing', 'Valor por apertura': 'Value per opening', 'Mejor premio': 'Best reward', 'Probabilidad': 'Chance', '¿Refinarla?': 'Refine it?',
  'Falta consultarlo': 'Not checked yet', 'Nada que te falte': 'Nothing you’re missing', 'Nada con esto': 'Nothing with this', 'Sí, a {1}': 'Yes, to {1}', 'Faltan precios': 'Prices missing', 'No conviene': 'Not worth it', '+{1} por {2} trazas': '+{1} for {2} traces', 'Detalle de {1}': 'Details for {1}',
  // el detalle
  'Sus premios': 'Its rewards', 'Precios: estimación': 'Prices: estimate', 'Premios de {1}': '{1} rewards', 'Premio': 'Reward', 'Sale en la tuya': 'Drops in yours', 'Te la llevas': 'You take it', 'Precio': 'Price', 'Ducados': 'Ducats', '¿Te falta?': 'Missing?', 'Ya la tienes': 'You already have it',
  'No se vende': 'Not tradable', 'Nadie lo compra': 'Nobody buys it', 'Sin consultar': 'Not checked', 'oferta de compra': 'buy offer',
  '¿Conviene refinarla?': 'Is refining it worth it?', 'Niveles de {1}': '{1} levels', 'Nivel': 'Level', 'Trazas': 'Traces', 'Cambio': 'Change', 'Ganas por cada 100 trazas': 'Gain per 100 traces', 'La que más da': 'Gives the most', 'Rinde más por traza': 'Most per trace',
  'Cuántas abrir para lo que te falta': 'How many to open for what you’re missing', '{1} en cada apertura': '{1} in each opening', 'Con 1 apertura': 'With 1 opening', 'Con {1} aperturas': 'With {1} openings', '{1}, la mitad de las veces ya la tienes': '{1}, you have it half the time', '{1}, 9 de cada 10 veces ya la tienes': '{1}, you have it 9 times in 10',
  'Dónde y con qué': 'Where and how', 'Se consigue en:': 'Found in:', 'Se consigue hoy, pero los datos no dicen dónde.': 'It is available today, but the data does not say where.', 'Actualizar sus precios': 'Update its prices', 'Ver en Mis reliquias': 'See in My relics', 'termina en': 'ends in',
};
