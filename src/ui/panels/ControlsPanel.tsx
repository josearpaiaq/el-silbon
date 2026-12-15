import { t } from "../../core/i18n";
import { Help } from "../Help";
import { Panel } from "./Panel";

export function ControlsPanel({ onClose }: { onClose: () => void }) {
  return (
    <Panel title={t("title.controls")} onClose={onClose}>
      <p className="goal">{t("menu.goal")}</p>
      <Help />
    </Panel>
  );
}
