// Imported first in main.tsx: Amplify must be configured before any module
// creates a Data client (imports are evaluated before main.tsx's own code).
import { Amplify } from "aws-amplify";
import { I18n } from "aws-amplify/utils";
import { translations } from "@aws-amplify/ui-react";
import outputs from "../amplify_outputs.json";

Amplify.configure(outputs);

// Sign-in / sign-up forms in Spanish.
I18n.putVocabularies(translations);
I18n.setLanguage("es");
I18n.putVocabulariesForLanguage("es", {
  "Given Name": "Nombre",
  "Family Name": "Apellido",
  "Enter your Given Name": "Tu nombre",
  "Enter your Family Name": "Tu apellido",
});
