# Costos y forecast

> Son estimaciones con precios públicos de `us-east-2` (USD, diciembre 2026, aproximados). Verifica los precios exactos en la [AWS Pricing Calculator](https://calculator.aws/) o con `aws pricing get-products`. Puede que la cuenta del curso tenga créditos o capa gratuita que cubran todo esto.

## Idea clave: todo es pago por uso
**No hay costos fijos**: no usamos servidores encendidos 24/7. Si nadie juega, el costo es prácticamente **0 USD** (solo centavos de almacenamiento S3).

## Precios unitarios relevantes

| Servicio | Qué hace en el juego | Precio aprox. |
|---|---|---|
| **Amazon Polly** (voz neural) | Narra la leyenda | 16 USD / 1 M caracteres |
| Amazon Polly (voz estándar) | Alternativa más barata y menos natural | 4 USD / 1 M caracteres |
| **Bedrock**: Claude Haiku | Escribe la leyenda | ~1 USD / 1 M tokens de entrada · ~5 USD / 1 M de salida |
| Bedrock: Amazon Nova Lite | Alternativa más barata | ~0,06 USD / 1 M entrada · ~0,24 USD / 1 M salida |
| Amplify Hosting | Sirve el juego | 0,15 USD / GB servido · 0,01 USD / minuto de build |
| AppSync | API GraphQL | 4 USD / 1 M consultas |
| DynamoDB (on-demand) | Ranking y leyendas | ~0,63 USD / 1 M escrituras · ~0,13 USD / 1 M lecturas |
| Lambda | Orquesta Bedrock + Polly | Capa gratuita de 1 M invocaciones/mes |
| Cognito | Login | Gratis hasta 10 000 usuarios activos/mes |
| S3 | Audios MP3 | 0,023 USD / GB-mes |

## Costo por evento

| Evento | Supuesto | Costo |
|---|---|---|
| **1 muerte → 1 leyenda narrada** | ~500 tokens de entrada, ~300 de salida (Haiku) + ~600 caracteres (Polly neural) | **≈ 0,012 USD** (Polly ≈ 80 %) |
| 1 muerte, versión barata | Nova Lite + Polly estándar | ≈ 0,0025 USD |
| 1 visita al juego | ~1 MB descargado | ≈ 0,00015 USD |

**Conclusión:** casi todo el costo sale de **Polly**. Lo demás es ruido.

## Forecast por escenario

| Escenario | Supuestos | Costo estimado |
|---|---|---|
| **Desarrollo** (13–14 dic) | ~200 muertes de prueba, ~30 builds de 3 min | **≈ 3–4 USD** |
| **Evaluación de jueces** | 100 jugadores × 3 muertes | **≈ 4 USD** |
| **Demo abierta** | 1 000 jugadores × 3 muertes | **≈ 37 USD** (≈ 8 USD en la versión barata) |
| **Se vuelve viral** | 10 000 jugadores × 3 muertes | **≈ 365 USD** (≈ 80 USD en la versión barata) ⚠️ |
| **Nadie juega** | — | **≈ 0 USD/mes** |

## Controles de costo (a implementar)
1. **Alarma de presupuesto** con AWS Budgets; el comando está en [OPERACIONES.md](OPERACIONES.md#alarma-de-presupuesto-muy-recomendado-se-hace-una-sola-vez).
2. **Límite de leyendas por usuario** (p. ej. 10 por día): la Lambda lo verifica en DynamoDB antes de llamar a Bedrock y Polly.
3. **Narración con voz solo para usuarios autenticados**; los invitados reciben solo el texto. Así nadie puede disparar Polly anónimamente en bucle.
4. **Texto corto** (unas 120 palabras), que reduce directamente el costo de Polly.
5. **Plan de emergencia**: si el gasto se dispara, se cambia a Nova Lite + Polly estándar con una línea de configuración, o se apaga el audio.
6. **Después de la hackathon**: bajar todo siguiendo [OPERACIONES.md §5](OPERACIONES.md#5-bajar-recursos-en-este-orden).
