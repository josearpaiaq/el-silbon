import { useEffect } from "react";
import { Authenticator } from "@aws-amplify/ui-react";
import { t } from "../../core/i18n";
import { Panel } from "./Panel";

export function AuthPanel({ onClose }: { onClose: () => void }) {
  return (
    <Panel title={t("auth.title")} onClose={onClose}>
      <p className="hint">{t("auth.info")}</p>
      <Authenticator>{() => <AutoClose onClose={onClose} />}</Authenticator>
    </Panel>
  );
}

/** Rendered by <Authenticator> once signed in: closes the panel. */
function AutoClose({ onClose }: { onClose: () => void }) {
  useEffect(onClose, [onClose]);
  return null;
}
