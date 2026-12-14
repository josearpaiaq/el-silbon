import { defineBackend } from "@aws-amplify/backend";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { Stack } from "aws-cdk-lib";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { FALLBACK_MODEL_ID, MODEL_ID, generateLegend } from "./functions/generate-legend/resource";

const backend = defineBackend({
  auth,
  data,
  generateLegend,
});

// Least privilege: the Lambda can only invoke the two Bedrock models it uses.
// A "us." inference profile may route to any US region, so the underlying
// foundation model is allowed in every region (the account's SCP still applies on top).
const legendLambda = backend.generateLegend.resources.lambda;
const { account } = Stack.of(legendLambda);
legendLambda.addToRolePolicy(
  new PolicyStatement({
    actions: ["bedrock:InvokeModel"],
    resources: [MODEL_ID, FALLBACK_MODEL_ID].flatMap((profile) => [
      `arn:aws:bedrock:*:${account}:inference-profile/${profile}`,
      `arn:aws:bedrock:*::foundation-model/${profile.replace(/^us\./, "")}`,
    ]),
  }),
);
