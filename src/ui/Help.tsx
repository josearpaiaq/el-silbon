import { t } from "../core/i18n";

const CONTROLS = [
  ["WASD", "help.move"],
  ["Shift", "help.run"],
  ["C", "help.crouch"],
  ["E", "help.use"],
  ["F", "help.flashlight"],
  ["Q", "help.whip"],
  ["V", "help.camera"],
  ["M", "help.map"],
  ["L", "help.legend"],
  ["Space", "help.lookBack"],
  ["Esc / P", "help.pause"],
] as const;

const ITEMS = [
  ["🧰", "help.matches"],
  ["🌶️", "help.aji"],
  ["🪢", "help.chaparro"],
  ["🔋", "help.battery"],
  ["🦴", "help.bone"],
  ["📜", "help.fragment"],
  ["🏚️", "help.house"],
] as const;

/** Controls and items reference (controls panel and pause screen). */
export function Help() {
  return (
    <div className="help">
      <div>
        <h3>{t("pause.controls")}</h3>
        {CONTROLS.map(([key, label]) => (
          <div key={key}>
            <kbd>{key === "Space" ? t("key.space") : key}</kbd> {t(label)}
          </div>
        ))}
      </div>
      <div>
        <h3>{t("pause.items")}</h3>
        {ITEMS.map(([icon, label]) => (
          <div key={label}>
            {icon} {t(label)}
          </div>
        ))}
      </div>
    </div>
  );
}
