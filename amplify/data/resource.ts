import { type ClientSchema, a, defineData } from "@aws-amplify/backend";
import { generateLegend } from "../functions/generate-legend/resource";

/**
 * Game data, stored in DynamoDB (one table per model) behind an AppSync GraphQL API.
 *
 * Authorization:
 * - Guests (not signed in) can only READ: anyone can see the ranking and the Book of the Dead.
 * - Signed-in players can create entries; only the owner can edit or delete their own.
 */
const schema = a.schema({
  // One played night (ranking).
  // "board" is always "global": a fixed partition key so the index below can return
  // the top scores already sorted (a DynamoDB Query instead of scanning the whole table).
  Run: a
    .model({
      board: a.string().required(),
      alias: a.string().required(), // public name: first name + last-name initial
      score: a.integer().required(),
      survivedSeconds: a.integer().required(),
      won: a.boolean().required(),
      fragments: a.integer(),
      lang: a.string(),
    })
    .secondaryIndexes((index) => [index("board").sortKeys(["score"]).queryField("runsByScore")])
    .authorization((allow) => [
      allow.guest().to(["read"]),
      allow.authenticated().to(["read"]),
      allow.authenticated("identityPool").to(["read"]), // signed in, but calling with IAM
      allow.owner(),
    ]),

  // A personal legend written by Bedrock ("Book of the Dead"), newest first.
  Legend: a
    .model({
      board: a.string().required(),
      createdAt: a.datetime().required(),
      alias: a.string().required(),
      text: a.string().required(),
      ending: a.string(), // id of the pre-recorded narration, e.g. "open-plain"
      won: a.boolean(),
      clock: a.string(),
      place: a.string(),
      lang: a.string(),
    })
    .secondaryIndexes((index) => [index("board").sortKeys(["createdAt"]).queryField("legendsByDate")])
    .authorization((allow) => [
      allow.guest().to(["read"]),
      allow.authenticated().to(["read"]),
      allow.authenticated("identityPool").to(["read"]), // signed in, but calling with IAM
      allow.owner(),
    ]),

  // Lambda + Bedrock: writes the legend of the night that just ended.
  generateLegend: a
    .query()
    .arguments({
      lang: a.string(),
      alias: a.string(),
      won: a.boolean(),
      clock: a.string(),
      place: a.string(),
      survivedSeconds: a.integer(),
      fragments: a.integer(),
      firesLit: a.integer(),
      bones: a.integer(),
      aji: a.integer(),
      chaparro: a.integer(),
    })
    .returns(a.string())
    .handler(a.handler.function(generateLegend))
    .authorization((allow) => [allow.guest(), allow.authenticated(), allow.authenticated("identityPool")]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    // "iam" lets guests (Cognito Identity Pool) read without signing in.
    defaultAuthorizationMode: "iam",
  },
});
