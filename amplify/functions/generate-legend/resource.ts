import { defineFunction } from "@aws-amplify/backend";

// Amazon Nova models need no extra access form. Anthropic models (e.g. Claude Haiku)
// would require submitting the Anthropic use-case form for the account first.
// "us." = cross-region inference profile (on-demand calls require it for these models).
export const MODEL_ID = "us.amazon.nova-2-lite-v1:0";
export const FALLBACK_MODEL_ID = "us.amazon.nova-pro-v1:0";

/** Writes the player's personal death legend with Amazon Bedrock. */
export const generateLegend = defineFunction({
  name: "generate-legend",
  entry: "./handler.ts",
  timeoutSeconds: 20,
  memoryMB: 256,
  runtime: 22,
  environment: {
    MODEL_ID,
    FALLBACK_MODEL_ID,
  },
});
