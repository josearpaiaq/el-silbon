// Imported first in main.tsx: Amplify must be configured before any module
// creates a Data client (imports are evaluated before main.tsx's own code).
import { Amplify } from "aws-amplify";
import { I18n } from "aws-amplify/utils";
import { translations } from "@aws-amplify/ui-react";
import outputs from "../../amplify_outputs.json";
import { getLang } from "../core/i18n";

Amplify.configure(outputs);

// Sign-in / sign-up forms follow the game language (App updates it on change).
I18n.putVocabularies(translations);
I18n.setLanguage(getLang());
I18n.putVocabulariesForLanguage("es", {
  "Given Name": "Nombre",
  "Family Name": "Apellido",
  "Enter your Given Name": "Tu nombre",
  "Enter your Family Name": "Tu apellido",
  "Sign In": "Iniciar sesión",
  "Enter your Email": "tu@email.com",
  "Enter your Password": "Tu contraseña",
  "Please confirm your Password": "Repite tu contraseña",
});
I18n.putVocabulariesForLanguage("en", {
  "Enter your Email": "you@email.com",
});
