import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import type { Schema } from "../../data/resource";
import { env } from "$amplify/env/generate-legend";

const bedrock = new BedrockRuntimeClient();

const SYSTEM_PROMPT = `Eres un viejo cuentacuentos de los llanos venezolanos. Cuentas, junto al fuego, \
lo que le pasó a alguien esa noche con el Silbón. Le hablas directamente a esa persona, en segunda persona \
(tú: caminaste, escuchaste, te encontró). Tono de leyenda oral, sombrío pero sin violencia gráfica, \
con imágenes del llano. No enumeres los datos: úsalos con naturalidad y solo los que den buena historia. \
Si el Silbón la atrapó, cuenta cómo. Si sobrevivió, cuenta cómo llegó al amanecer y advierte que él volverá. \
Máximo 90 palabras, un solo párrafo, sin título, sin comillas, sin emojis.`;

const SYSTEM_PROMPT_EN = `You are an old storyteller from the Venezuelan plains (los llanos). By the fire, \
you tell what happened to someone that night with El Silbón. Speak directly to that person, in second person \
(you walked, you heard, he found you). Oral-legend tone, dark but without graphic violence, with imagery \
of the plains. Do not list the facts: weave in only the ones that make a good story. \
If El Silbón caught them, tell how. If they survived, tell how they reached dawn and warn that he will return. \
At most 90 words, one paragraph, no title, no quotes, no emojis. Write in English.`;

const FALLBACK_TEXT = {
  es: "Esa noche el llano se tragó otro silbido. Dicen que todavía se oyen tus pasos entre las palmas, buscando el camino que nunca encontraste. Y que, en el saco del Silbón, suena un hueso más.",
  en: "That night the plains swallowed another whistle. They say your footsteps can still be heard among the palms, looking for the path you never found. And in El Silbón's sack, one more bone rattles.",
};

/** Untrusted text from the browser: keep it short and plain so it cannot steer the prompt. */
const clean = (value: string | null | undefined, max: number) =>
  (value ?? "").replace(/[^\p{L}\p{N} .,:'-]/gu, "").slice(0, max).trim();

export const handler: Schema["generateLegend"]["functionHandler"] = async (event) => {
  const a = event.arguments;
  const lang = a.lang === "en" ? "en" : "es";
  const count = (n: number | null | undefined, max: number) => Math.max(0, Math.min(max, Math.round(n ?? 0)));

  const facts = [
    `Nombre: ${clean(a.alias, 24) || "un forastero"}`,
    `Resultado: ${a.won ? "sobrevivió hasta el amanecer" : "el Silbón lo atrapó"}`,
    `Hora: ${clean(a.clock, 5)}`,
    `Lugar: ${clean(a.place, 40)}`,
    `Minutos en el llano: ${Math.round(count(a.survivedSeconds, 3600) / 60)}`,
    `Fragmentos de la leyenda que leyó: ${count(a.fragments, 7)} de 7`,
    `Fogatas que encendió: ${count(a.firesLit, 3)} de 3`,
    `Huesos del saco del Silbón que recogió: ${count(a.bones, 9)}`,
    `Ají que llevaba sin usar: ${count(a.aji, 9)}`,
    `Golpes de chaparro que le quedaban: ${count(a.chaparro, 9)}`,
  ].join("\n");

  for (const modelId of [env.MODEL_ID, env.FALLBACK_MODEL_ID]) {
    try {
      const response = await bedrock.send(
        new ConverseCommand({
          modelId,
          system: [{ text: lang === "en" ? SYSTEM_PROMPT_EN : SYSTEM_PROMPT }],
          messages: [{ role: "user", content: [{ text: `Datos de la partida:\n${facts}` }] }],
          inferenceConfig: { maxTokens: 300, temperature: 0.9 },
        }),
      );
      const text = response.output?.message?.content?.[0]?.text?.trim();
      if (text) return text;
    } catch (error) {
      console.error(`Bedrock call failed for ${modelId}`, error);
    }
  }
  return FALLBACK_TEXT[lang];
};
