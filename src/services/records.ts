import { generateClient } from "aws-amplify/data";
import type { Schema } from "../../amplify/data/resource";
import type { RunStats } from "../game/Game";
import type { EndingId } from "../game/data/endings";
import { getLang, t } from "../core/i18n";

const client = generateClient<Schema>();
const BOARD = "global";

export type RunRecord = Schema["Run"]["type"];
export type LegendRecord = Schema["Legend"]["type"];

// Guests read with IAM (Cognito identity pool); signed-in players use their user pool token.
const authMode = (signedIn: boolean) => (signedIn ? "userPool" : "iam");

/** Saves the night to the ranking and its legend to the Book of the Dead (signed-in only). */
export async function saveNight(stats: RunStats, legend: string, ending: EndingId, alias: string) {
  const options = { authMode: "userPool" as const };
  const [run, entry] = await Promise.all([
    client.models.Run.create(
      {
        board: BOARD,
        alias,
        score: stats.score,
        survivedSeconds: stats.survivedSeconds,
        won: stats.won,
        fragments: stats.fragments,
        lang: getLang(),
      },
      options,
    ),
    client.models.Legend.create(
      {
        board: BOARD,
        createdAt: new Date().toISOString(),
        alias,
        text: legend,
        ending,
        won: stats.won,
        clock: stats.clock,
        place: t(`place.${stats.place}`),
        lang: getLang(),
      },
      options,
    ),
  ]);
  const errors = [...(run.errors ?? []), ...(entry.errors ?? [])];
  if (errors.length) throw new Error(errors[0].message);
}

export async function topRuns(signedIn: boolean, limit = 20): Promise<RunRecord[]> {
  const { data, errors } = await client.models.Run.runsByScore(
    { board: BOARD },
    { sortDirection: "DESC", limit, authMode: authMode(signedIn) },
  );
  if (errors?.length) throw new Error(errors[0].message);
  return data;
}

export async function latestLegends(signedIn: boolean, limit = 20): Promise<LegendRecord[]> {
  const { data, errors } = await client.models.Legend.legendsByDate(
    { board: BOARD },
    { sortDirection: "DESC", limit, authMode: authMode(signedIn) },
  );
  if (errors?.length) throw new Error(errors[0].message);
  return data;
}
