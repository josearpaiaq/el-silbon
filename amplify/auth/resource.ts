import { defineAuth } from "@aws-amplify/backend";

/**
 * Cognito User Pool: email + password sign-in.
 * First and last name are requested at sign-up and stored as standard
 * Cognito attributes (given_name / family_name).
 * @see https://docs.amplify.aws/react/build-a-backend/auth/
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  userAttributes: {
    givenName: { required: true, mutable: true },
    familyName: { required: true, mutable: true },
  },
});
