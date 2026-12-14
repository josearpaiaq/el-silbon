import { useEffect, useState } from "react";
import { type Lang, t } from "../../core/i18n";
import { getSettings, onSettings, updateSettings } from "../../core/settings";
import { Panel } from "./Panel";

export function SettingsPanel({ lang, onLang, onClose }: { lang: Lang; onLang: (l: Lang) => void; onClose: () => void }) {
  const [settings, setSettings] = useState(getSettings);
  useEffect(() => onSettings(setSettings), []);
  return (
    <Panel title={t("title.settings")} onClose={onClose}>
      <div className="settings">
        <label>
          <span>{t("settings.language")}</span>
          <span className="segmented">
            {(["es", "en"] as const).map((l) => (
              <button key={l} className={l === lang ? "active" : ""} onClick={() => onLang(l)}>
                {l === "es" ? "Español" : "English"}
              </button>
            ))}
          </span>
        </label>
        <label>
          <span>
            {t("settings.volume")} · {Math.round(settings.volume * 100)}%
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
          />
        </label>
        <label>
          <span>
            {t("settings.sensitivity")} · {settings.sensitivity.toFixed(1)}×
          </span>
          <input
            type="range"
            min={0.3}
            max={2}
            step={0.1}
            value={settings.sensitivity}
            onChange={(e) => updateSettings({ sensitivity: Number(e.target.value) })}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.intro}
            onChange={(e) => updateSettings({ intro: e.target.checked })}
          />
          <span>{t("settings.intro")}</span>
        </label>
      </div>
    </Panel>
  );
}
