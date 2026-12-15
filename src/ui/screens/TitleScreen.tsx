import { t } from "../../core/i18n";
import { FRAGMENT_COUNT } from "../../game/data/fragments";
import type { Player } from "../../services/player";
import type { PanelId } from "../types";

const TOUCH_ONLY = window.matchMedia("(pointer: coarse)").matches;

interface Props {
  /** A night is running (started and not ended): offer "Continue". */
  inProgress: boolean;
  /** Campaign night to play next. */
  savedNight: number;
  codexSize: number;
  player: Player | null;
  onResume: () => void;
  onContinueNight: () => void;
  onNewGame: () => void;
  onPanel: (panel: PanelId) => void;
  onSignOut: () => void;
}

export function TitleScreen({
  inProgress,
  savedNight,
  codexSize,
  player,
  onResume,
  onContinueNight,
  onNewGame,
  onPanel,
  onSignOut,
}: Props) {
  return (
    <div className="overlay title-screen">
      <h1>El Silbón</h1>
      <p>{t("menu.subtitle")}</p>
      <p className="hint">{t("menu.tagline")}</p>
      {TOUCH_ONLY && <p className="mobile-warning">{t("menu.mobile")}</p>}
      <nav className="title-menu">
        {!TOUCH_ONLY && (
          <>
            {inProgress && (
              <button className="primary" onClick={onResume}>
                {t("title.continue")}
              </button>
            )}
            {!inProgress && savedNight > 1 && (
              <button className="primary" onClick={onContinueNight}>
                {t("title.continueNight", { n: savedNight })}
              </button>
            )}
            <button
              className={inProgress || savedNight > 1 ? "" : "primary"}
              onClick={onNewGame}
            >
              {t("title.newGame")}
            </button>
          </>
        )}
        <button onClick={() => onPanel("book")}>{t("menu.book")}</button>
        <button onClick={() => onPanel("ranking")}>{t("menu.ranking")}</button>
        <button onClick={() => onPanel("legend")}>
          {t("menu.legend")} · {codexSize}/{FRAGMENT_COUNT}
        </button>
        <button onClick={() => onPanel("controls")}>
          {t("title.controls")}
        </button>
        <button onClick={() => onPanel("settings")}>
          {t("title.settings")}
        </button>
      </nav>
      <p className="hint">{t("menu.headphones")}</p>
      <p className="hint account">
        {player ? (
          <>
            {t("menu.playingAs")} <strong>{player.alias}</strong> ·{" "}
            <button className="link" onClick={onSignOut}>
              {t("menu.signOut")}
            </button>
          </>
        ) : (
          <>
            {t("menu.guest")} ·{" "}
            <button className="link" onClick={() => onPanel("auth")}>
              {t("menu.signIn")}
            </button>
          </>
        )}
      </p>
    </div>
  );
}
