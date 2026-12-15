# El Silbón: Una noche en el llano

> Survival horror folclórico en 3D, jugable desde el navegador.
> Hackathon AWS · Reto 4: Videojuegos · Entrega: **14 dic, medianoche hora de México** (≈ 01:00 del 15 dic en Panamá).

## Pitch
*"Si lo oyes cerca, está lejos. Si lo oyes lejos... ya está aquí."*

Es de noche en los llanos venezolanos. Tienes que llegar al amanecer recorriendo un mundo 3D de bajo polígono, buscando objetos, refugios y fragmentos de la leyenda, mientras el Silbón te caza guiado por un silbido que **engaña a tu oído**. Si mueres, la IA escribe y **narra en voz alta tu propia leyenda**: cómo te convertiste en una víctima más del Silbón.

---

## Desarrollo rápido

```bash
npm install
npx ampx sandbox --profile aws2      # backend en AWS (modo watch); genera amplify_outputs.json
npm run dev                          # en otra terminal → http://localhost:5173
```

- [docs/OPERACIONES.md](OPERACIONES.md): cómo funciona Amplify sobre CloudFormation, despliegue, monitoreo y cómo bajar recursos.
- [docs/COSTOS.md](COSTOS.md): forecast de costos y controles.

| Carpeta | Contenido |
|---|---|
| `amplify/` | Backend como código (auth, data; luego la función `generateLegend`) |
| `src/game/` | El juego en Three.js (TypeScript puro, sin React) |
| `src/ui/` | Interfaz en React sobre el canvas: pantallas, HUD y paneles (`App.tsx` solo cambia de pantalla) |
| `src/services/` | Acceso a AWS: Amplify, sesión, ranking, libro y leyenda |

---

## Diferenciación frente a lo que ya existe

Hay varios juegos indie sobre el Silbón. Todos son descargables para Windows y casi todos repiten la misma fórmula: primera persona, estética PSX y huir hasta llegar a un pueblo.

| Juego | Formato | Mecánica |
|---|---|---|
| [El sonido de un sueño](https://store.steampowered.com/app/4993720/) (Mooneva Studio) | Steam, Windows | Folk horror en 1ª persona: sigilo, acertijos y culpa |
| [El Silbon](https://1upcreations.itch.io/el-silbon) (1upcreations) | itch.io, descarga | Silbido invertido; llegar al siguiente pueblo |
| [El-Silbon](https://whitestorm0.itch.io/el-silbon) (WhiteStorm) | itch.io, Unity | Despiertas por un silbido; supervivencia |
| [The Whistler](https://exiledbrothers.itch.io/the-whistler) | itch.io | Horror corto |
| [The whistler](https://icebytestudio.itch.io/the-whistler) (Ice Byte) | itch.io | Llegar a una ambulancia esquivando aldeanos poseídos |
| [El Silbon](https://katatoe.itch.io/el-silbon) (katatoe) | itch.io, Windows | 1ª persona, ítem de pimienta |

**Lo que nos hace distintos:**
1. **Corre en el navegador** y no hay que instalar nada. Cualquiera lo prueba con un enlace.
2. **Tu muerte se vuelve leyenda**: Bedrock escribe un relato único con los datos de tu partida (dónde moriste, qué llevabas, cuánto aguantaste) y una voz pre-grabada (ElevenLabs) narra el final.
3. **El "Libro de los Muertos"**: un muro global donde se leen y escuchan las leyendas de otros jugadores. Es social, asíncrono y aprovecha la base de datos de forma natural.
4. **Reglas de la leyenda real como mecánicas**: perros, ají, el saco de huesos y el conteo en la puerta. Lo que aprendes del folclor te salva la vida, y eso lo hace educativo sin decirlo.
5. **Bilingüe (ES/EN)** desde el día 1, para el público global.

---

## Mecánicas

### 1. El silbido invertido (núcleo)
- Usamos audio espacial 3D (Web Audio `PannerNode`), **pero con el volumen invertido según la distancia**: fuerte cuando está lejos y suave cuando está cerca.
- La dirección sí es honesta (izquierda/derecha), así que el jugador aprende a usar las dos pistas juntas.
- Sigue la escala musical de la leyenda (do-re-mi-fa-sol-la-si, subiendo).

### 2. Objetivo: llegar al amanecer
- Una noche dura ~8 minutos reales (de 18:00 a 06:00 en el reloj del juego).
- **Para que amanezca no basta con esperar**: hay que encender **3 fogatas/velas en la capilla** con objetos recolectados (fósforos + kerosene). Si las enciendes todas, el reloj avanza el doble de rápido. Esto obliga a explorar.

### 3. Objetos
| Objeto | Efecto | Base en la leyenda |
|---|---|---|
| 🌶️ Ají picante | Lo aturde unos segundos si te alcanza (1 uso) | El ají lo ahuyenta |
| 🪢 Chaparro (látigo) | Lo empuja hacia atrás (2 usos) | Lo castigaron con chaparro |
| 🔦 Linterna + baterías | Ver; la batería se agota | — |
| 🔥 Fósforos / kerosene | Encender fogatas y velas (objetivo) | — |
| 📜 Fragmentos de la leyenda (7) | Cuentan la leyenda y enseñan reglas de supervivencia (ver §3b) | Las 7 notas del silbido |
| 🦴 Hueso | ⚠️ Recogerlo lo atrae más rápido (riesgo/recompensa: da puntos extra) | El saco de huesos del padre |

### 3b. Fragmentos de la leyenda (coleccionables)
- Hay **7 fragmentos**, uno por cada nota del silbido (do → si), escondidos por el mapa. Su posición cambia en cada noche. El texto está en [docs/LEYENDA.md](LEYENDA.md).
- Al recoger uno se pausa la persecución unos segundos: el texto aparece en pantalla con una **narración corta pre-grabada** (misma voz que los finales).
- Varios fragmentos **revelan mecánicas**: que el chaparro, el ají y los perros lo espantan, que los huesos lo atraen, cómo funciona el silbido y qué es el conteo. Aprender la leyenda te ayuda a sobrevivir.
- **Códice persistente**: los fragmentos que has leído quedan guardados entre noches (en tu cuenta si iniciaste sesión, o en el navegador si juegas como invitado). Así siempre puedes releerlos desde el menú.
- **Final verdadero**: si reúnes **los 7 en una sola noche y sobrevives al amanecer**, escuchas la leyenda completa narrada de principio a fin y desbloqueas un final especial. Con poco tiempo y mucho riesgo, es el reto para jugadores expertos.
- Puntos: cada fragmento suma al ranking, y conseguir los 7 en una noche da un bonus.

### 4. Zonas seguras
- **Casas con perro**: el Silbón no entra mientras el perro ladre, pero el perro se cansa (temporizador).
- **Fogata encendida**: un radio de luz que no cruza.
- **Capilla**: el refugio final y el lugar donde se cumple el objetivo.

### 5. El conteo en la puerta (evento especial)
Si te escondes demasiado tiempo en una casa, oyes el saco caer en la puerta y **cómo cuenta los huesos**. Tienes que salir y hacer ruido antes de que termine de contar, o pierdes. Así evitamos que el jugador se quede escondido todo el tiempo.

### 6. Cámaras
- **Primera persona** por defecto, con pointer lock y WASD.
- **Tercera persona** con la tecla `V` (cámara detrás del hombro).

### 7. Comportamiento del Silbón (máquina de estados)
`DEAMBULA` → (oye ruido o detecta la linterna) → `ACECHA` → (está a menos de X m) → `PERSIGUE` → (lo repelen o pierde la vista) → `DEAMBULA`
- Correr hace ruido; agacharse (`C`) es silencioso pero lento.
- Su velocidad aumenta a medida que pasa la noche.

---

## La leyenda al morir (voz pre-grabada + texto de Bedrock)

La pantalla de muerte combina dos capas:

**1. Narración tenebrosa pre-grabada (ElevenLabs, una sola vez y fuera del juego)**
- Hay ~6 finales según **cómo** moriste (en el llano abierto, durante el conteo en la puerta, por recoger un hueso, cerca de la capilla, sin linterna, casi al amanecer), cada uno en ES y EN.
- Se generan con `tools/generate-voices.mjs endings` a partir de los guiones en `tools/endings/*.txt`: voz de ElevenLabs, más eco y el ambiente del llano mezclados con ffmpeg. (La primera versión usaba Polly con SSML; se cambió por calidad.)
- Quedan como MP3 estáticos en `public/audio/endings/`, así que no hay costo en ejecución.

**2. Tu leyenda personal, escrita en vivo (Bedrock)**
- El cliente envía las estadísticas de la partida: hora del reloj, lugar, objetos, distancia, fragmentos e idioma.
- Una **Lambda** llama a **Bedrock** (Amazon Nova 2 Lite, con Nova Pro de respaldo) con un prompt de "cuentacuentos llanero": unas 100 palabras en 2ª persona.
- El texto aparece letra por letra **mientras suena** la narración pre-grabada.
- Si el jugador está autenticado, se guarda en el **Libro de los Muertos** (DynamoDB).

> **¿Por qué Bedrock en vivo si el audio es pre-grabado?** El audio es genérico (6 tipos de muerte), mientras que el texto usa **los datos únicos de tu partida** (tu alias, la hora exacta, qué llevabas, cuántos fragmentos encontraste). Eso no se puede pre-generar. Además es lo que alimenta el Libro de los Muertos y cuesta ~0,2 ¢ por muerte.

---

## Arquitectura (AWS Amplify Gen 2)

```
Navegador (Vite + Three.js)
   │
   ├─ Amplify Hosting ............ URL pública (CI/CD desde Git)
   ├─ Cognito (Amplify Auth) ..... login opcional; se juega como invitado
   ├─ AppSync + DynamoDB (Amplify Data)
   │     ├─ Run       → ranking (noches sobrevividas, tiempo, puntuación)
   │     └─ Legend    → Libro de los Muertos (texto, audioKey, idioma, fecha)
   ├─ Lambda (Amplify Function) "generateLegend"
   │     └─ Bedrock  → texto personalizado de la leyenda
   └─ /audio/endings/*.mp3 ......... narraciones pre-grabadas (ElevenLabs, generadas una sola vez)
```

**Stack del cliente:** Vite + TypeScript + Three.js. Las mallas low-poly se generan por código (primitivas) para no depender de assets externos, y los sonidos son libres (CC0) o se sintetizan con Web Audio.

---

## Plan de trabajo (solo, ~36 h hábiles)

El orden prioriza tener **algo desplegado y jugable lo antes posible**; lo demás se suma encima.

| Bloque | Entregable | Verificación |
|---|---|---|
| **1. Esqueleto** | Vite + Three.js + Amplify Gen 2 desplegado con "hola mundo" 3D | La URL pública abre en el navegador |
| **2. Mundo** | Terreno del llano, palmas, casas, capilla, niebla y noche | Se camina en 1ª persona con colisiones básicas |
| **3. Silbón + audio** | IA de estados + silbido invertido espacial | Se puede jugar a escapar y morir |
| **4. Objetivo** | Objetos, fogatas, capilla, reloj y amanecer = victoria | Se puede ganar y perder |
| **5. Leyenda IA** | Lambda + Bedrock, finales pre-grabados y pantalla de muerte | Al morir suena la narración y aparece tu leyenda |
| **6. Backend social** | Cognito + ranking + Libro de los Muertos | Las leyendas se ven en otro navegador |
| **7. Pulido** | Zonas seguras, perro, conteo en la puerta, 3ª persona, ES/EN, menú | Prueba completa de una partida |
| **8. Entrega** | Video demo, README final y capturas | — |

**Si falta tiempo, se recorta en este orden:** conteo en la puerta → 3ª persona → perro → Libro de los Muertos (queda solo el ranking) → finales por tipo de muerte (queda uno solo).
**Lo que no se recorta:** mundo 3D, silbido invertido, objetivo con objetos, leyenda de Bedrock y despliegue en Amplify.

---

## Ideas extra (backlog)
- **Modo "abuela"**: la leyenda la narra una abuela llanera, con una voz y un estilo distintos.
- **Noches procedurales**: la posición de los objetos cambia en cada partida (semilla diaria igual para todos, como Wordle → ranking justo).
- **Compartir tu leyenda**: un enlace público a tu muerte, como gancho viral.
- **Clima**: lluvia y relámpagos que iluminan al Silbón por un instante.
- **Arte**: cambiar las primitivas por modelos GLTF low-poly más adelante.

## Datos
Solo se usan datos de prueba y los generados por el juego. No se almacena información personal más allá del alias elegido por el jugador.
