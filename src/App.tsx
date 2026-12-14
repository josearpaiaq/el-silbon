import { useCallback, useEffect, useRef, useState } from "react";
import { I18n } from "aws-amplify/utils";
import { EndScreen } from "./EndScreen";
import { AuthPanel, BookOfTheDeadPanel, LeaderboardPanel } from "./Panels";
import { FRAGMENT_COUNT, fragments } from "./game/content/fragments";
import { Game, type GameStatus, type RunStats } from "./game/Game";
import { type Lang, getLang, setLang, t } from "./i18n";
import { usePlayer } from "./player";

type Screen = "menu" | "playing" | "paused" | "ended";

// Debug info and console cheats (window.__game): only in `npm run dev`, with ?debug in the URL.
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
  const [panel, setPanel] = useState<"ranking" | "book" | "auth" | null>(null);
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
  const retry = () => {
    gameRef.current?.reset();
    play();
  };
  // From the menu: continue a fresh game, or start a new night after one has ended.
  const playFromMenu = () => (stats ? retry() : play());

  return (
    <>
      <div ref={containerRef} className="game" />

      {screen === "playing" && status && <Hud status={status} />}

      {screen === "playing" && fragment !== null && (
        <div className="fragment">
          <div className="note">
            {fragments()[fragment].note} · {status?.fragments ?? 0}/{FRAGMENT_COUNT}
          </div>
          <h2>{fragments()[fragment].title}</h2>
          <p>{fragments()[fragment].text}</p>
        </div>
      )}

      {screen === "menu" && (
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
          <p className="hint">{t("menu.controls")}</p>
          <p className="hint">
            {t("menu.headphones")} · {t("menu.codex")}: {codexSize}/{FRAGMENT_COUNT}
          </p>
          <div className="actions">
            <button className="primary" onClick={playFromMenu}>
              {t("menu.play")}
            </button>
            <button onClick={() => setPanel("ranking")}>{t("menu.ranking")}</button>
            <button onClick={() => setPanel("book")}>{t("menu.book")}</button>
          </div>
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
        <div className="overlay" onClick={play}>
          <h1>{t("pause.title")}</h1>
          <p className="hint">{t("pause.hint")}</p>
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
    </>
  );
}

function Hud({ status }: { status: GameStatus }) {
  const inv = status.inventory;
  return (
    <>
      {status.hidden && <div className={`vignette ${status.counting ? "counting" : ""}`} />}
      <div className="hud-top">
        <span className="clock">{status.clock}</span>
        <span>
          🔥 {status.firesLit}/3 · 📜 {status.fragments}/{FRAGMENT_COUNT}
        </span>
      </div>
      <div className="hud-inventory">
        <span className={inv.matches ? "" : "off"}>🧰 {t("hud.matches")}</span>
        <span className={inv.kerosene ? "" : "off"}>🛢️ {inv.kerosene}</span>
        <span className={inv.aji ? "" : "off"}>🌶️ {inv.aji}</span>
        <span className={inv.chaparro ? "" : "off"}>🪢 {inv.chaparro}</span>
        {inv.bones > 0 && <span>🦴 {inv.bones}</span>}
      </div>
      {status.prompt && <div className="prompt">{status.prompt}</div>}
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
