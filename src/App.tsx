import { useCallback, useEffect, useRef, useState } from "react";
import { I18n } from "aws-amplify/utils";
import { EndScreen } from "./EndScreen";
import { AuthPanel, BookOfTheDeadPanel, LeaderboardPanel, LegendPanel } from "./Panels";
import { FRAGMENT_COUNT, fragments } from "./game/content/fragments";
import { Game, type GameStatus, type RunStats } from "./game/Game";
import { type Lang, getLang, setLang, t } from "./i18n";
import { usePlayer } from "./player";

type Screen = "menu" | "playing" | "paused" | "ended";

// Debug info and console cheats (window.__game): only in `npm run dev`, with ?debug in the URL.
const TOUCH_ONLY = window.matchMedia("(pointer: coarse)").matches;
const DEBUG = import.meta.env.DEV && new URLSearchParams(window.location.search).has("debug");

function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const screenRef = useRef<Screen>("menu");
  const [screen, setScreenState] = useState<Screen>("menu");
  const [status, setStatus] = useState<GameStatus | null>(null);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [fragment, setFragment] = useState<number | null>(null);
  const [codexSize, setCodexSize] = useState(() => Game.loadCodex().length);
  const [panel, setPanel] = useState<"ranking" | "book" | "auth" | "legend" | null>(null);
  const [lang, setLangState] = useState<Lang>(getLang);
  const closePanel = useCallback(() => setPanel(null), []);
  const { player, signOut } = usePlayer();

  const setScreen = (next: Screen) => {
    screenRef.current = next;
    setScreenState(next);
  };

  const changeLang = (next: Lang) => {
    setLang(next);
    I18n.setLanguage(next); // sign-in forms
    setLangState(next);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const game = new Game(containerRef.current!, {
      onLockChange: (locked) => {
        if (locked) setScreen("playing");
        else if (screenRef.current === "playing") setScreen("paused");
      },
      onEnd: (result) => {
        setStats(result);
        setCodexSize(Game.loadCodex().length);
        setScreen("ended");
      },
      onStatus: setStatus,
      onFragment: setFragment,
    });
    gameRef.current = game;
    if (DEBUG) Object.assign(window, { __game: game }); // inspect from the browser console
    return () => game.dispose();
  }, []);

  const play = () => gameRef.current?.lockPointer();

  // P toggles pause; in the pause screen Enter, P (and Esc, where the browser allows it) resume.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (panel) return;
      if (screen === "playing" && e.code === "KeyP") gameRef.current?.unlockPointer();
      if (screen === "paused" && ["KeyP", "Enter", "Escape"].includes(e.code)) gameRef.current?.lockPointer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, panel]);
  const retry = () => {
    gameRef.current?.reset();
    play();
  };
  // From the menu: continue a fresh game, or start a new night after one has ended.
  const playFromMenu = () => (stats ? retry() : play());

  return (
    <>
      <div ref={containerRef} className="game" />

      {screen === "playing" && status && <Hud status={status} reading={fragment !== null} />}

      {screen === "playing" && fragment !== null && (
        <div className="fragment">
          <div className="note">
            {fragments()[fragment].note} · {t("fragment.number", { n: fragment + 1, total: FRAGMENT_COUNT })}
          </div>
          <h2>{fragments()[fragment].title}</h2>
          <p>{fragments()[fragment].text}</p>
          <div className="note">{t("prompt.closeFragment")}</div>
        </div>
      )}

      {screen === "menu" && !panel && (
        <div className="overlay">
          <div className="lang">
            {(["es", "en"] as const).map((l) => (
              <button key={l} className={`link ${l === lang ? "active" : ""}`} onClick={() => changeLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <h1>El Silbón</h1>
          <p>{t("menu.subtitle")}</p>
          <p className="hint">{t("menu.tagline")}</p>
          <p className="goal">{t("menu.goal")}</p>
          {TOUCH_ONLY && <p className="mobile-warning">{t("menu.mobile")}</p>}
          <p className="hint">
            {t("menu.headphones")} · {t("menu.codex")}: {codexSize}/{FRAGMENT_COUNT}
          </p>
          <div className="actions">
            <button className="primary" onClick={playFromMenu}>
              {t("menu.play")}
            </button>
            <button onClick={() => setPanel("ranking")}>{t("menu.ranking")}</button>
            <button onClick={() => setPanel("book")}>{t("menu.book")}</button>
            <button onClick={() => setPanel("legend")}>{t("menu.legend")}</button>
          </div>
          <Help />
          <p className="hint account">
            {player ? (
              <>
                {t("menu.playingAs")} <strong>{player.alias}</strong> ·{" "}
                <button className="link" onClick={signOut}>
                  {t("menu.signOut")}
                </button>
              </>
            ) : (
              <>
                {t("menu.guest")} ·{" "}
                <button className="link" onClick={() => setPanel("auth")}>
                  {t("menu.signIn")}
                </button>
              </>
            )}
          </p>
        </div>
      )}

      {screen === "paused" && (
        <div className="overlay">
          <h1>{t("pause.title")}</h1>
          <Help />
          <div className="actions">
            <button className="primary" onClick={play}>
              {t("pause.continue")}
            </button>
            <button onClick={() => setPanel("legend")}>{t("menu.legend")}</button>
            <button onClick={() => setScreen("menu")}>{t("pause.menu")}</button>
          </div>
        </div>
      )}

      {screen === "ended" && stats && (
        <EndScreen
          stats={stats}
          player={player}
          onRetry={retry}
          onMenu={() => setScreen("menu")}
          onRequestLogin={() => setPanel("auth")}
        />
      )}

      {panel === "ranking" && <LeaderboardPanel signedIn={!!player} onClose={closePanel} />}
      {panel === "book" && <BookOfTheDeadPanel signedIn={!!player} onClose={closePanel} />}
      {panel === "auth" && <AuthPanel onClose={closePanel} />}
      {panel === "legend" && <LegendPanel onClose={closePanel} />}
    </>
  );
}

const CONTROLS = [
  ["WASD", "help.move"],
  ["Shift", "help.run"],
  ["C", "help.crouch"],
  ["E", "help.use"],
  ["F", "help.flashlight"],
  ["Q", "help.whip"],
  ["V", "help.camera"],
  ["M", "help.map"],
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

/** Controls and items reference (menu and pause screen). */
function Help() {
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

function Hud({ status, reading }: { status: GameStatus; reading: boolean }) {
  const inv = status.inventory;
  if (status.scaring) return <div className="scare-flash" />;
  return (
    <>
      {!reading && !status.hidden && <div className="crosshair" />}
      {status.hidden && <div className={`vignette ${status.counting ? "counting" : ""}`} />}
      <div className="hud-top">
        <span className="clock">{status.clock}</span>
        <span>
          🔥 {status.firesLit} · 📜 {status.fragments}/{FRAGMENT_COUNT}
        </span>
      </div>
      <div className="hud-inventory">
        <span className={inv.matches ? "" : "off"}>🧰 {t("hud.matches")}</span>
        <span className={inv.kerosene ? "" : "off"}>🛢️ {inv.kerosene}</span>
        <span className={inv.aji ? "" : "off"}>🌶️ {inv.aji}</span>
        <span className={inv.chaparro ? "" : "off"}>🪢 {inv.chaparro}</span>
        {inv.bones > 0 && <span>🦴 {inv.bones}</span>}
      </div>
      {!status.hidden && <div className="objective">{status.objective}</div>}
      {status.safe && !status.hidden && <div className="safe">{t("hud.safe")}</div>}
      {status.prompt && !reading && <div className="prompt">{status.prompt}</div>}
      {status.message && <div className="message">{status.message}</div>}
      <div className="hud-bottom">
        <div className="bar">
          <div style={{ width: `${status.stamina * 100}%` }} />
        </div>
        <div className="bar battery">
          <div style={{ width: `${status.battery * 100}%` }} />
        </div>
        {DEBUG && (
          <div className="debug">
            {status.silbonState} · {status.silbonDistance.toFixed(1)} m
          </div>
        )}
      </div>
    </>
  );
}

export default App;
