# Costos y forecast

> Son estimaciones con precios públicos de `us-east-2` (USD, diciembre 2026, aproximados). Verifica los precios exactos en la [AWS Pricing Calculator](https://calculator.aws/) o con `aws pricing get-products`. Puede que la cuenta del curso tenga créditos o capa gratuita que cubran todo esto.

## Idea clave: todo es pago por uso
**No hay costos fijos**: no usamos servidores encendidos 24/7. Si nadie juega, el costo es prácticamente **0 USD** (solo centavos de almacenamiento S3).

## Decisión de voz: narraciones pre-grabadas
Todas las voces (intro, noches, finales, conteo de huesos) y los ladridos se generan **una sola vez** y se sirven como MP3 estáticos. En ejecución **no se llama a ningún servicio de voz**.

| Opción evaluada | Costo | Por qué sí o por qué no |
|---|---|---|
| Polly neural en cada muerte | ~1 ¢/muerte | ❌ Era el 80 % del costo variable |
| Web Speech API (voz del navegador) | Gratis | ❌ Suena robótica y distinta en cada SO/navegador |
| Polly estándar pre-grabado (primera versión) | < 0,10 USD una sola vez | ⚠️ Barato, pero sonaba plano frente a la alternativa |
| **ElevenLabs pre-grabado** | Plan Starter (~5 USD/mes), una sola generación | ✅ Voces mucho más expresivas y efectos de sonido reales; sin costo en ejecución |

## Precios unitarios relevantes

| Servicio | Qué hace en el juego | Precio aprox. |
|---|---|---|
| **Bedrock**: Amazon Nova 2 Lite | Escribe la leyenda personal en vivo (modelo principal) | ~0,3 USD / 1 M tokens de entrada · ~2,5 USD / 1 M de salida |
| Bedrock: Amazon Nova Pro | Respaldo si falla el principal | ~0,8 USD / 1 M entrada · ~3,2 USD / 1 M salida |

> Claude Haiku no está habilitado: los modelos de Anthropic piden llenar en la cuenta un formulario de caso de uso. Los modelos Nova de Amazon no lo necesitan.
| Amplify Hosting | Sirve el juego y los MP3 | 0,15 USD / GB servido · 0,01 USD / minuto de build |
| AppSync | API GraphQL | 4 USD / 1 M consultas |
| DynamoDB (on-demand) | Ranking y leyendas | ~0,63 USD / 1 M escrituras · ~0,13 USD / 1 M lecturas |
| Lambda | Llama a Bedrock | Capa gratuita de 1 M invocaciones/mes |
| Cognito | Login | Gratis hasta 10 000 usuarios activos/mes |

## Costo por evento

| Evento | Supuesto | Costo |
|---|---|---|
| Generar los 12 finales (6 × ES/EN) | ~12 × 600 caracteres con voz estándar | **≈ 0,03 USD, una sola vez** |
| **1 muerte → 1 leyenda** | ~500 tokens de entrada, ~250 de salida (Nova 2 Lite) | **≈ 0,001 USD** |
| 1 visita al juego | ~1 MB de juego + ~0,3 MB del MP3 del final | ≈ 0,0002 USD |

## Forecast por escenario

| Escenario | Supuestos | Costo estimado |
|---|---|---|
| **Desarrollo** (13–14 dic) | ~200 muertes de prueba, ~30 builds de 3 min | **≈ 1–2 USD** |
| **Evaluación de jueces** | 100 jugadores × 3 muertes | **< 1 USD** |
| **Demo abierta** | 1 000 jugadores × 3 muertes | **≈ 4 USD** |
| **Se vuelve viral** | 10 000 jugadores × 3 muertes | **≈ 35 USD** |
| **Nadie juega** | — | **≈ 0 USD/mes** |

## Controles de costo
1. **Alarma de presupuesto** con AWS Budgets; el comando está en [OPERACIONES.md](OPERACIONES.md#alarma-de-presupuesto-muy-recomendado-se-hace-una-sola-vez).
2. **Límite de leyendas por usuario** (p. ej. 10 por día): la Lambda lo verifica en DynamoDB antes de llamar a Bedrock.
3. **Plan de emergencia**: mostrar un texto genérico sin llamar a Bedrock. El texto de respaldo ya existe en la Lambda y en el cliente, por si Bedrock falla.
4. **Después de la hackathon**: bajar todo siguiendo [OPERACIONES.md §5](OPERACIONES.md#5-bajar-recursos-en-este-orden).
