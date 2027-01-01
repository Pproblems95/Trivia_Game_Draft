# Trivia familiar

## Propósito

Juego web de preguntas para eventos familiares. Debe ser fácil de jugar en un solo dispositivo compartido, en español, con una interfaz colorida, clara y accesible para personas con poca experiencia usando computadoras.

La experiencia debe evitar la frustración y mantener a ambos equipos con posibilidades de ganar, sin que la diferencia de puntaje domine la partida.

## Tecnología y comandos

- React y TypeScript.
- Vite como servidor de desarrollo y herramienta de compilación.
- `npm run dev`: inicia el servidor local.
- `npm run build`: verifica TypeScript y genera la versión de producción.
- `npm run preview`: previsualiza la compilación.

## Reglas del juego

- La partida tiene tres rondas y dos equipos.
- Los equipos responden alternadamente dos preguntas por ronda.
- Después de esas preguntas, cada equipo puede intentar una pregunta opcional.
- Si acierta la pregunta opcional, duplica los puntos obtenidos durante su ronda.
- Si falla, el otro equipo recibe una pregunta extra nueva; si la acierta, obtiene todos los puntos que el equipo rival acumuló en esa ronda.
- Al inicio de la primera pregunta de cada equipo en la tercera ronda, se gira una ruleta con resultados positivos y negativos.
- La ruleta debe favorecer al equipo que va perdiendo y dificultar el resultado del equipo que va ganando; la diferencia debe mostrarse claramente.
- Gana el equipo con más puntos al terminar la tercera ronda.
- Las preguntas se organizan por categoría y dificultad del 1 al 3. La dificultad debe aumentar para el equipo que va ganando.
- Las respuestas correctas de las preguntas principales valen tantos puntos como el nivel de dificultad.
- Una diferencia de al menos tres puntos sube un nivel la dificultad del equipo que va ganando y baja un nivel la del equipo que va perdiendo, dentro del rango de niveles 1 a 3.
- Una respuesta correcta en la pregunta opcional duplica el total de puntos que ese equipo ha acumulado en la ronda. Un robo correcto transfiere los puntos de esa ronda al equipo que robó.
- Cada pregunta tiene un temporizador de 60 segundos; si se agota, se registra automáticamente una respuesta incorrecta y continúa el flujo normal de la pregunta.
- Si un equipo responde correctamente su pregunta opcional con cero puntos acumulados en la ronda, recibe dos puntos en vez de duplicar cero.
- El puntaje general combinado de ambos equipos se muestra en la parte superior de la pantalla durante la partida.
- La ruleta aplica su resultado al marcador antes de la primera pregunta de cada equipo en la ronda final. Si hay empate, ambos usan una ruleta equilibrada; el equipo que va perdiendo tiene más casillas positivas y el que va ganando más casillas negativas.
- La partida activa se guarda en el almacenamiento local del navegador para poder continuar en el mismo dispositivo.

## Interfaz y accesibilidad

- Mantener visibles en todo momento el marcador y el equipo que tiene el turno.
- Diseñar para una pantalla compartida: controles grandes, texto legible, instrucciones breves y estados de turno/resultados inequívocos.
- Usar español para todo el contenido visible.
- No depender de gestos precisos, conocimiento técnico ni instrucciones que haya que recordar.
- Evitar que una ventaja temprana haga que el equipo contrario sienta que ya no puede ganar.

## Banco de preguntas

- El banco inicial está en `src/data/questions.json`.
- Mantener las preguntas en español, familiares, claras y con una única respuesta correcta.
- Cada pregunta incluye cuatro opciones, una respuesta correcta, una explicación breve y un enlace de referencia.
- Conservar la estructura `version`, `language`, `categories` y `questions`; cada pregunta usa `id`, `category`, `difficulty`, `question`, `options`, `answer`, `explanation` y `source`.
- Antes de añadir preguntas, verificar los datos y la respuesta en una fuente fiable; no inventar hechos ni referencias.
- En cada turno, elegir aleatoriamente una categoría entre las menos usadas que aún tengan preguntas disponibles del nivel requerido y, después, una pregunta aleatoria de esa categoría. No repetir preguntas dentro de una misma partida.
- Mantener cantidades equilibradas de preguntas por categoría y dificultad para que todas las categorías puedan aparecer durante una partida.

## Estado actual

La aplicación implementa el flujo de juego de tres rondas, el marcador, las preguntas, las oportunidades opcionales y de robo, la ruleta final y el guardado local de la partida.
