# Roadmap: más noches, más leyendas

La entrega del hackathon es **la primera noche: el llano y el Silbón**. La idea es que el juego crezca como una **antología de leyendas latinoamericanas**: cada nivel es una noche, un lugar y un espanto distintos, con una mecánica central sacada de su propia leyenda.

## Mundos propuestos

| # | Noche | Origen | Lugar | Mecánica central (sacada de la leyenda) |
|---|---|---|---|---|
| 1 | **El Silbón** ✅ | Venezuela, los llanos | Sabana, palmas, casas, capilla | Silbido con volumen invertido; ají, chaparro, perros; cuenta los huesos en la puerta |
| 2 | **La Sayona** | Venezuela | Pueblo y río | Aparece como una mujer conocida: hay que distinguirla de los aldeanos reales por detalles (sombra, reflejo en el agua) |
| 3 | **La Llorona** | México y toda Latinoamérica | Orillas de un río, puentes | Su llanto suena lejos cuando está cerca (como el Silbón, pero bajo el agua). Hay que cruzar el río sin hacer ruido y nunca responderle |
| 4 | **La Bola de Fuego** | Venezuela y Colombia | Caminos de tierra entre haciendas | Una bola de fuego que persigue la luz: tienes que moverte a oscuras y usar oraciones y antorchas como señuelo |
| 5 | **El Ánima Sola** | Venezuela | Cementerio y caminos de peregrinos | Velas que hay que mantener encendidas; si se apagan, el alma te sigue |
| 6 | **La Patasola** | Colombia | Selva | Se oye un solo paso, que no encaja con el ritmo de tus pasos. Hay que leer los rastros en el barro |

Cada noche tendría sus 7 fragmentos de leyenda, sus finales narrados y su propio ranking.

## Qué hay que construir en el código

El código ya separa casi todo lo necesario, así que agregar una noche es sobre todo **contenido**:

1. **Definición de nivel** (`src/game/levels/<id>.ts`): mundo (terreno, refugios, objetos), el espanto (IA y modelo), el audio, los fragmentos, los finales y los textos ES/EN. `Game` recibiría un nivel en vez de construir el llano a mano.
2. **Progresión**: sobrevivir una noche desbloquea la siguiente. Se guarda en el navegador para invitados y en DynamoDB para cuentas.
3. **Ranking por noche**: el modelo `Run` **ya tiene la clave `board`** (hoy siempre vale `"global"`). Basta con usar el id del nivel; no hace falta cambiar la base de datos.
4. **Bedrock por nivel**: el prompt de la leyenda personal recibe el espanto y el lugar, así que es un cambio de texto.
5. **Voces**: `tools/generate-endings.sh` ya genera los finales por id. Solo hay que agregar los SSML de cada nivel.

## Mejoras técnicas pendientes

- **Controles táctiles** para jugar en el celular (joystick virtual + botones).
- **Sombras** de la luna y la linterna (hoy no hay sombras, por rendimiento).
- **Clima**: lluvia y relámpagos que tapan el silbido o lo dejan ver.
- **Voz más natural** (ElevenLabs u otra región de Polly con voces neurales) cuando haya presupuesto.
- **Modo cooperativo**: dos jugadores en la misma noche (AppSync subscriptions).

## Costo de crecer

Agregar noches **no cambia el modelo de costos**: sigue siendo pago por partida, con ~0,1 ¢ de Bedrock por leyenda (ver [COSTOS.md](COSTOS.md)). Las voces se generan una sola vez por nivel.
