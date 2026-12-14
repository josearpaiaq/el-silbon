# Guion del video demo (~3:00 min)

> Graba con el audio del sistema activado: el silbido es el protagonista. Juega en **español** y muestra el cambio a inglés al final.
> Grabación en macOS: `Cmd + Shift + 5` → "Grabar pantalla completa". Graba la **voz aparte** (QuickTime → Nueva grabación de audio, o una voz clonada en ElevenLabs) y mézclala después: así puedes repetir frases sin volver a jugar.
> Cada frase dura lo que dura su escena. Si una escena se alarga, deja silencio: el ambiente y el silbido llenan.

| Tiempo | En pantalla | Qué decir |
|---|---|---|
| **0:00–0:12** | Pantalla de título (sombrero y ojos rojos en la pestaña del navegador) | "En los llanos de Venezuela hay una leyenda que asusta a generaciones: el Silbón. Este es mi juego sobre él." |
| **0:12–0:35** | **Nueva partida** → la intro narrada (dejar 2–3 frases) → clic para comenzar | *(Sin hablar: deja que suene la intro.)* |
| **0:35–0:55** | Caminar por el llano: pasto con viento, samanes, cerca de alambre. Se oye el silbido; girar la cámara hacia él | "Su silbido es la mecánica principal: la dirección es real, pero el volumen está invertido. Si lo oyes cerca, está lejos. Si lo oyes lejos... ya está aquí." |
| **0:55–1:15** | Recoger kerosene al pasar, mirar el mapa con **M** (se ve el anillo que se acaba), encender una fogata | "Sobrevives encendiendo fogatas, donde él no puede entrar. Pero el fuego se apaga y el mapa solo dura unos segundos: hay que decidir rápido." |
| **1:15–1:30** | Recoger un fragmento: la carta aparece en la mano mientras sigues caminando. Pulsar **L**: el mazo de la leyenda | "Hay siete fragmentos de la leyenda real escondidos en el llano. Los lees sin detener la noche, y los vas juntando en tu libro." |
| **1:30–1:50** | Entrar a una casa (E), esperar a que empiece el conteo y salir corriendo | "Esconderte funciona... un rato. Si te quedas mucho, deja su saco en la puerta y empieza a contar los huesos. Hay que salir antes del siete." |
| **1:50–2:15** | Dejarse atrapar: jump scare → pantalla final con la narración y la leyenda escribiéndose | "Y cuando te atrapa pasa lo mejor: Amazon Bedrock escribe tu leyenda personal con lo que pasó en tu partida. Cada muerte es una historia distinta." |
| **2:15–2:30** | Ganar una noche (o mostrar "Siguiente noche") → tarjeta "Segunda noche" | "Son tres noches, cada una más difícil: más larga, con el Silbón más rápido y menos ayuda en el llano." |
| **2:30–2:45** | Menú → Libro de los Muertos y Ranking | "Con una cuenta, tu leyenda queda en el Libro de los Muertos que leen todos los jugadores, y tu puntaje entra al ranking." |
| **2:45–3:00** | Diagrama de arquitectura del README; cambiar a **English** en Ajustes | "Todo corre en AWS con Amplify Gen 2: Cognito, AppSync, DynamoDB, Lambda y Bedrock, desplegado desde GitHub. Cada partida cuesta una décima de centavo. Y está en español e inglés, para que el folclor venezolano llegue a todo el mundo." |

## Antes de grabar
- [ ] Juega una noche completa antes, para que el reloj y los objetos se vean naturales.
- [ ] Ten una cuenta con 1–2 leyendas guardadas, para que el Libro y el Ranking no estén vacíos.
- [ ] Sube el brillo de la pantalla: el juego es oscuro a propósito y los videos comprimen las sombras.
- [ ] En **Ajustes**, deja el volumen al 100 % y la intro activada.
- [ ] Para la escena del conteo, quédate unos 15 segundos dentro de la casa antes de que empiece.

## Edición
Con el video (`.mov`) y la voz (`.m4a`) se mezclan con `ffmpeg`: el juego baja automáticamente cuando hablas.
