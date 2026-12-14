import { useEffect, useMemo, useState } from "react";
import { FRAGMENT_COUNT } from "../../game/data/fragments";
import type { RunStats } from "../../game/Game";
import { NIGHT_COUNT } from "../../game/data/nights";
import { endingAudioUrl, pickEnding } from "../../game/data/endings";
import { t } from "../../core/i18n";
import { requestLegend } from "../../services/legend";
import type { Player } from "../../services/player";
import { saveNight } from "../../services/records";
import { getSettings } from "../../core/settings";

const TYPE_MS = 35; // typewriter speed

type SaveState = "idle" | "saving" | "saved" | "error";

interface Props {
  stats: RunStats;
  player: Player | null;
  /** Died: retry the night. Survived: next night, or a new game after the last one. */
  onContinue: () => void;
  onMenu: () => void;
  onRequestLogin: () => void;
}

/** End-of-night screen: pre-recorded narration + the personal legend written by Bedrock. */
export function EndScreen({ stats, player, onContinue, onMenu, onRequestLogin }: Props) {
  const ending = useMemo(() => pickEnding(stats), [stats]);
  const [legend, setLegend] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [save, setSave] = useState<SaveState>("idle");

  // Narration + legend request, once per night.
  useEffect(() => {
    const audio = new Audio(endingAudioUrl(ending));
    audio.volume = getSettings().volume;
    audio.play().catch(() => {}); // autoplay can be blocked; the text still works
    let cancelled = false;
    requestLegend(stats, player?.alias).then((text) => !cancelled && setLegend(text));
    return () => {
      cancelled = true;
      audio.pause();
    };
    // The player's name is only read once, when the night ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats, ending]);

  // Save automatically when signed in (also right after signing in from this screen).
  useEffect(() => {
    if (!legend || !player || save !== "idle") return;
    setSave("saving");
    saveNight(stats, legend, ending, player.alias)
      .then(() => setSave("saved"))
      .catch((e) => {
        console.error("Could not save the night", e);
        setSave("error");
      });
  }, [legend, player, save, stats, ending]);

  // Typewriter effect.
  useEffect(() => {
    if (!legend || shown >= legend.length) return;
    const id = setTimeout(() => setShown((n) => n + 1), TYPE_MS);
    return () => clearTimeout(id);
  }, [legend, shown]);

  return (
    <div className={`overlay end ${stats.won ? "won" : "dead"}`}>
      <h1>{stats.won ? t("end.won") : t("end.dead")}</h1>
      <p className="hint">
        {stats.won
          ? stats.night < NIGHT_COUNT
            ? t("end.wonNight", { n: stats.night, total: NIGHT_COUNT })
            : t("end.wonAll")
          : t("end.at", { clock: stats.clock, place: t(`place.${stats.place}`) })}
        {" · "}
        {t("end.score")}: {stats.score} · {t("end.fragments")}: {stats.fragments}/{FRAGMENT_COUNT}
      </p>
      <p className="legend">
        {legend ? legend.slice(0, shown) : <span className="writing">{t("end.writing")}</span>}
      </p>
      <p className="hint save">
        {!player && legend && (
          <button className="link" onClick={onRequestLogin}>
            {t("end.loginToSave")}
          </button>
        )}
        {save === "saving" && t("end.saving")}
        {save === "saved" && t("end.saved")}
        {save === "error" && t("end.saveError")}
      </p>
      <div className="actions">
        <button className={stats.won ? "primary" : ""} onClick={onContinue}>
          {!stats.won
            ? t("end.retryNight", { n: stats.night })
            : stats.night < NIGHT_COUNT
              ? t("end.nextNight")
              : t("end.newCampaign")}
        </button>
        <button onClick={onMenu}>{t("end.menu")}</button>
      </div>
    </div>
  );
}
