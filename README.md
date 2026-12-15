# El Silbón: Una noche en el llano

> *"Si lo oyes cerca, está lejos. Si lo oyes lejos... ya está aquí."*

**Survival horror folclórico en 3D que se juega en el navegador**, inspirado en la leyenda venezolana del Silbón. Cuando mueres, una IA escribe **tu propia leyenda** con lo que pasó en tu partida.

🎮 **Jugar:** https://main.d3htd3e52x5mqs.amplifyapp.com · 🎧 con audífonos · Español / English

Hackathon AWS · **Reto 4: Videojuegos**

![Menú](docs/screenshots/menu.png)

---

## El juego

Es de noche en los llanos de Venezuela. Tienes que sobrevivir hasta las 6:00 mientras el Silbón te caza. Su silbido **engaña a tu oído**: la dirección es real, pero el volumen va al revés. Cuando suena fuerte está lejos; cuando casi no lo oyes, lo tienes al lado.

| | |
|---|---|
| ![El Silbón](docs/screenshots/silbon.png) | ![La capilla](docs/screenshots/chapel.png) |
| ![Tercera persona y perro guardián](docs/screenshots/third-person.png) | ![Tu leyenda escrita por IA](docs/screenshots/legend.png) |
| ![Jump scare](docs/screenshots/jumpscare.png) | |

**Objetivo:** llegar al amanecer. Empiezas con fósforos: busca kerosene y enciende **fogatas** (hay 6 en el llano). Junto al fuego estás a salvo, y un anillo en el suelo marca la zona segura. Con 3 fogatas encendidas se encienden las velas de la capilla y la noche pasa el doble de rápido. Al alba suenan las **campanas de la capilla**: el Silbón sale a cazarte y tienes que correr hasta ella antes de que salga el sol. El tiempo que te queda depende de lo lejos que estés; si te agarra el amanecer junto a una fogata o escondido sobrevives, y en el llano abierto, no. El objetivo actual siempre se ve en pantalla, y un minimapa muestra fogatas, casas y la capilla, pero nunca al Silbón ni los objetos.

**La leyenda real convertida en mecánicas:**
- 🔊 **El silbido invertido**: el núcleo del juego. Audio espacial 3D con volumen invertido.
- 🌶️ **El ají** y 🪢 **el chaparro** lo ahuyentan, como en la leyenda.
- 🐕 **Los perros** le ladran y no lo dejan acercarse, hasta que se cansan.
- 🦴 **Los huesos** dan puntos, pero recogerlos lo atrae hacia ti.
- 🚪 **El conteo**: si te escondes demasiado en una casa, deja el saco en la puerta y cuenta los huesos. Tienes que salir antes de que llegue a siete.
- 📜 **7 fragmentos de la leyenda**, uno por cada nota del silbido. Varios te enseñan cómo sobrevivir. Si reúnes los 7 y llegas al amanecer, escuchas la leyenda completa.

**Al terminar la noche** suena un final narrado según cómo caíste, y **Amazon Bedrock escribe tu leyenda personal** con los datos de tu partida: la hora, el lugar, lo que llevabas y lo que descubriste. Si iniciaste sesión, queda guardada en el **Libro de los Muertos**, que todos los jugadores pueden leer y escuchar, y tu puntaje entra al **ranking global**.

**Lo que viene:** el juego está pensado como una antología de leyendas latinoamericanas (La Sayona, La Llorona, La Bola de Fuego…), con una noche por leyenda. Ver [docs/ROADMAP.md](docs/ROADMAP.md).

### Controles
Los objetos se recogen solos al pasar sobre ellos, salvo los huesos, que se recogen con `E`. `WASD` moverse · `Shift` correr · `C` agacharse · `E` encender fogatas / recoger huesos / esconderse · `F` linterna · `Q` chaparro · `V` 1ª / 3ª persona · `M` mapa · `L` leer la leyenda (pausa) · `Espacio` (mantener) mirar atrás · `Esc` / `P` pausa (`P` o `Enter` para continuar) (muestra controles y objetos)

---

## Arquitectura en AWS

```
                 ┌────────────────────── Amplify Hosting (CI/CD desde GitHub) ──────────────────────┐
Navegador        │                                                                                   │
(React + Three.js) ──► CloudFront ──► juego estático + voces y efectos MP3 pre-generados (ElevenLabs)│
   │             └───────────────────────────────────────────────────────────────────────────────────┘
   │
   ├─► Amazon Cognito ─────── cuentas (email + contraseña) e invitados (identity pool)
   │
   └─► AWS AppSync (GraphQL)
          ├─► DynamoDB  Run     → ranking (índice por puntaje)
          ├─► DynamoDB  Legend  → Libro de los Muertos (índice por fecha)
          └─► AWS Lambda "generateLegend" ──► Amazon Bedrock (Nova 2 Lite, respaldo Nova Pro)
```

| Servicio | Para qué |
|---|---|
| **AWS Amplify Gen 2** | Infraestructura como código en TypeScript (CDK → CloudFormation), hosting y CI/CD |
| **Amazon Bedrock** | Escribe la leyenda personal de cada partida, en español o inglés |
| **AWS Lambda** | Arma el prompt con datos saneados y llama a Bedrock con permisos mínimos |
| **AWS AppSync** | API GraphQL con reglas por usuario: invitados leen, dueños escriben |
| **Amazon DynamoDB** | Ranking y Libro de los Muertos, consultados por índices secundarios |
| **Amazon Cognito** | Registro e inicio de sesión; acceso de invitado sin cuenta |

**Decisiones de diseño:**
- **Costo:** se paga solo por uso, ~0,1 ¢ por partida. Las voces se pre-graban una sola vez, así que no hay costo de voz en ejecución. Detalle en [docs/COSTOS.md](docs/COSTOS.md).
- **Voces:** la primera versión narraba con **Amazon Polly** (voces estándar con susurro, SSML y ffmpeg). Las cambiamos a **ElevenLabs** (intro, noches, finales, conteo de huesos y ladridos) porque la calidad y la expresividad eran claramente mejores para el terror.
- **Seguridad:** la Lambda solo puede invocar los 2 modelos que usa. Los datos que manda el navegador se limpian antes de entrar al prompt para resistir *prompt injection*.
- **Privacidad:** en lo público solo se muestra el nombre y la inicial del apellido. No se usan datos reales de terceros.
- **Resiliencia:** si Bedrock falla, el juego muestra un texto de respaldo y nunca se rompe.

---

## Desarrollo

Requisitos: Node 22, AWS CLI con credenciales (perfil `aws2`) y ffmpeg (solo para regenerar las voces).

```bash
npm install
npx ampx sandbox --profile aws2   # backend personal en AWS (genera amplify_outputs.json)
npm run dev                       # http://localhost:5173  (con ?debug: estado del Silbón y trampas en consola)
```

| Ruta | Contenido |
|---|---|
| `amplify/` | Backend como código: auth, data (modelos + índices) y la función `generate-legend` |
| `src/game/` | El juego en Three.js, sin React: `Game.ts` orquesta y cada parte vive en su carpeta: `world/` (llano, fogatas, casas, objetos), `silbon/` (IA y modelo), `player/`, `audio/`, `render/` y `data/` (noches, finales, fragmentos) |
| `src/ui/` | Interfaz React: `screens/` (título, intro, pausa, final), `hud/` y `panels/` (ranking, libro, leyenda, ajustes, cuenta) |
| `src/services/` | Todo lo que habla con AWS: configuración de Amplify, sesión, ranking/libro y la leyenda de Bedrock |
| `src/core/` · `src/styles/` | Idiomas (ES/EN), ajustes guardados y estilos separados por área |
| `tools/` | Script que pre-genera voces y efectos con ElevenLabs + ffmpeg (`generate-voices.mjs`) y los guiones de los finales |
| `docs/` | [Diseño](docs/DISENO.md) · [Leyenda](docs/LEYENDA.md) · [Operaciones en AWS](docs/OPERACIONES.md) · [Costos](docs/COSTOS.md) · [Guion del demo](docs/DEMO.md) · [Roadmap](docs/ROADMAP.md) |

**Despliegue:** cada push a `main` despliega solo el backend y el frontend con Amplify Hosting (`amplify.yml`). Cómo monitorear y cómo bajar todos los recursos está en [docs/OPERACIONES.md](docs/OPERACIONES.md).

---

## English summary

**El Silbón** is a browser-based 3D folk-horror survival game based on a Venezuelan legend. A ghost hunts you across the plains, and his whistle deceives you: loud when he is far, faint when he is close. Survive until dawn by lighting campfires, hiding in houses (until he starts counting bones at the door), using chili, whips and guard dogs, and collecting the 7 fragments of the legend. When the night ends, **Amazon Bedrock writes your personal legend** from what happened in your run; signed-in players get it saved in a shared **Book of the Dead** and join a global ranking. Built with AWS Amplify Gen 2 (Cognito, AppSync, DynamoDB, Lambda, Bedrock), with voices and sound effects pre-generated with ElevenLabs (the first version used Amazon Polly). Fully playable in Spanish and English.
