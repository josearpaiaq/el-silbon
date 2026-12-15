import { t } from "../../core/i18n";
import { Help } from "../Help";
import type { PanelId } from "../types";

export function PauseScreen({
  onResume,
  onPanel,
  onMenu,
}: {
  onResume: () => void;
  onPanel: (panel: PanelId) => void;
  onMenu: () => void;
}) {
  return (
    <div className="overlay">
      <h1>{t("pause.title")}</h1>
      <Help />
      <div className="actions">
        <button className="primary" onClick={onResume}>
          {t("pause.continue")}
        </button>
        <button onClick={() => onPanel("legend")}>{t("menu.legend")}</button>
        <button onClick={() => onPanel("settings")}>{t("title.settings")}</button>
        <button onClick={onMenu}>{t("pause.menu")}</button>
      </div>
    </div>
  );
}
