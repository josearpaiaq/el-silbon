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
  Run: a
    .model({
      alias: a.string().required(),
      score: a.integer().required(),
      survivedSeconds: a.integer().required(),
      won: a.boolean().required(),
      lang: a.string(),
    })
    .authorization((allow) => [
      allow.guest().to(["read"]),
      allow.authenticated().to(["read"]),
      allow.owner(),
    ]),

  // A personal legend written by Bedrock ("Book of the Dead").
  Legend: a
    .model({
      alias: a.string().required(),
      text: a.string().required(),
      ending: a.string(), // id of the pre-recorded narration, e.g. "open-plain"
      lang: a.string(),
      place: a.string(),
    })
    .authorization((allow) => [
      allow.guest().to(["read"]),
      allow.authenticated().to(["read"]),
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
    .authorization((allow) => [allow.guest(), allow.authenticated()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    // "iam" lets guests (Cognito Identity Pool) read without signing in.
    defaultAuthorizationMode: "iam",
  },
});
