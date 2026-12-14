import { generateClient } from "aws-amplify/data";
import type { Schema } from "../amplify/data/resource";
import type { RunStats } from "./game/Game";

const client = generateClient<Schema>();

const OFFLINE_LEGEND =
  "Esa noche el llano se tragó otro silbido. Dicen que todavía se oyen tus pasos entre las palmas, buscando el camino que nunca encontraste.";

/** Asks the backend (AppSync → Lambda → Bedrock) to write the legend of this night. */
export async function requestLegend(stats: RunStats, alias?: string): Promise<string> {
  // Signed-in players call with their user pool token; guests with IAM (identity pool).
  const authMode = alias ? "userPool" : "iam";
  try {
    const { data, errors } = await client.queries.generateLegend({
      lang: "es",
      alias,
      won: stats.won,
      clock: stats.clock,
      place: stats.place,
      survivedSeconds: stats.survivedSeconds,
      fragments: stats.fragments,
      firesLit: stats.firesLit,
      bones: stats.inventory.bones,
      aji: stats.inventory.aji,
      chaparro: stats.inventory.chaparro,
    }, { authMode });
    if (errors?.length || !data) throw new Error(errors?.[0]?.message ?? "empty legend");
    return data;
  } catch (error) {
    console.error("Could not generate the legend", error);
    return OFFLINE_LEGEND;
  }
}
