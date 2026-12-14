import { useCallback, useEffect, useRef, useState } from "react";
import { I18n } from "aws-amplify/utils";
import { EndScreen } from "./EndScreen";
import { Intro } from "./Intro";
import { AuthPanel, BookOfTheDeadPanel, LeaderboardPanel, LegendPanel, Panel } from "./Panels";
import { FRAGMENT_COUNT, fragments } from "./game/content/fragments";
import { Game, type GameStatus, type RunStats } from "./game/Game";
import { NIGHT_COUNT } from "./game/nights";
import { type Key, type Lang, getLang, setLang, t } from "./i18n";
import { usePlayer } from "./player";
import { getSettings, onSettings, updateSettings } from "./settings";

type Screen = "menu" | "intro" | "playing" | "paused" | "ended";
type PanelId = "ranking" | "book" | "auth" | "legend" | "controls" | "settings";

const NIGHT_KEY = "silbon.night";
const loadSavedNight = () => Math.min(Math.max(Number(localStorage.getItem(NIGHT_KEY)) || 1, 1), NIGHT_COUNT);
/** The story intro of a new game (narrated). Nights 2 and 3 get a short title card instead. */
const STORY_LINES: readonly Key[] = ["intro.1", "intro.2", "intro.3", "intro.4", "intro.5", "intro.6"];
/** Title cards before nights 2 and 3. */
const NIGHT_CARDS: Record<number, readonly Key[]> = { 2: ["night.2a", "night.2b"], 3: ["night.3a", "night.3b"] };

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
  /** Legend carousel focus when it is opened with L (the fragment just found). */
  const [legendFocus, setLegendFocus] = useState<number | null>(null);
  /** Campaign night to play next (saved, so "Continue · Night N" survives a reload). */
  const [savedNight, setSavedNightState] = useState(loadSavedNight);
  /** Title card being shown: 1 = story intro, 2..3 = that night's card. */
  const [introNight, setIntroNight] = useState(1);
  const [codexSize, setCodexSize] = useState(() => Game.loadCodex().length);
  const [panel, setPanel] = useState<PanelId | null>(null);
  /** A night is running (started and not ended): the menu offers "Continue". */
  const [inProgress, setInProgress] = useState(false);
  const [lang, setLangState] = useState<Lang>(getLang);
  const closePanel = useCallback(() => {
    setPanel(null);
    setLegendFocus(null);
  }, []);
  const { player, signOut } = usePlayer();

  const setSavedNight = (night: number) => {
    localStorage.setItem(NIGHT_KEY, String(night));
    setSavedNightState(night);
  };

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
        if (locked) {
          setScreen("playing");
          setInProgress(true);
        }
        else if (screenRef.current === "playing") setScreen("paused");
      },
      onEnd: (result) => {
        setStats(result);
        // Surviving a night unlocks the next one; the last one closes the campaign.
        if (result.won) setSavedNight(result.night < NIGHT_COUNT ? result.night + 1 : 1);
        setInProgress(false);
        setCodexSize(Game.loadCodex().length);
        setScreen("ended");
      },
      onStatus: setStatus,
      onOpenLegend: (focus) => {
        setLegendFocus(focus);
        setPanel("legend");
      },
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
  const startNight = (night: number) => {
    gameRef.current?.reset(night);
    play();
  };
  /** Shows the title card of a night (the story intro for night 1), then plays it. */
  const introThen = (night: number) => {
    setIntroNight(night);
    if (night === 1 && !getSettings().intro) startNight(1);
    else setScreen("intro");
  };
  // New game from the title screen: back to night 1.
  const newGame = () => {
    setSavedNight(1);
    introThen(1);
  };

  return (
    <>
      <div ref={containerRef} className="game" />

      {screen === "playing" && status && <Hud status={status} />}

      {screen === "menu" && !panel && (
        <div className="overlay title-screen">
          <h1>El Silbón</h1>
          <p>{t("menu.subtitle")}</p>
          <p className="hint">{t("menu.tagline")}</p>
          {TOUCH_ONLY && <p className="mobile-warning">{t("menu.mobile")}</p>}
          <nav className="title-menu">
            {inProgress && (
              <button className="primary" onClick={play}>
                {t("title.continue")}
              </button>
            )}
            {!inProgress && savedNight > 1 && (
              <button className="primary" onClick={() => introThen(savedNight)}>
                {t("title.continueNight", { n: savedNight })}
              </button>
            )}
            <button className={inProgress || savedNight > 1 ? "" : "primary"} onClick={newGame}>
              {t("title.newGame")}
            </button>
            <button onClick={() => setPanel("book")}>{t("menu.book")}</button>
            <button onClick={() => setPanel("ranking")}>{t("menu.ranking")}</button>
            <button onClick={() => setPanel("legend")}>
              {t("menu.legend")} · {codexSize}/{FRAGMENT_COUNT}
            </button>
            <button onClick={() => setPanel("controls")}>{t("title.controls")}</button>
            <button onClick={() => setPanel("settings")}>{t("title.settings")}</button>
          </nav>
          <p className="hint">{t("menu.headphones")}</p>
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

      {screen === "intro" && (
        <Intro
          key={introNight}
          lines={introNight === 1 ? STORY_LINES : NIGHT_CARDS[introNight]}
          voiced={introNight === 1}
          onDone={() => startNight(introNight)}
        />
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
            <button onClick={() => setPanel("settings")}>{t("title.settings")}</button>
            <button onClick={() => setScreen("menu")}>{t("pause.menu")}</button>
          </div>
        </div>
      )}

      {screen === "ended" && stats && (
        <EndScreen
          stats={stats}
          player={player}
          onContinue={() => {
            if (!stats.won) startNight(stats.night); // retry the same night
            else if (stats.night < NIGHT_COUNT) introThen(stats.night + 1);
            else newGame(); // campaign completed
          }}
          onMenu={() => setScreen("menu")}
          onRequestLogin={() => setPanel("auth")}
        />
      )}

      {panel === "ranking" && <LeaderboardPanel signedIn={!!player} onClose={closePanel} />}
      {panel === "book" && <BookOfTheDeadPanel signedIn={!!player} onClose={closePanel} />}
      {panel === "auth" && <AuthPanel onClose={closePanel} />}
      {panel === "legend" && <LegendPanel focus={legendFocus} onClose={closePanel} />}
      {panel === "controls" && (
        <Panel title={t("title.controls")} onClose={closePanel}>
          <p className="goal">{t("menu.goal")}</p>
          <Help />
        </Panel>
      )}
      {panel === "settings" && <SettingsPanel lang={lang} onLang={changeLang} onClose={closePanel} />}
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

function SettingsPanel({ lang, onLang, onClose }: { lang: Lang; onLang: (l: Lang) => void; onClose: () => void }) {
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

/** Controls and items reference (controls panel and pause screen). */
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

/** The fragment just found, held up on screen while the night goes on. */
function HeldFragment({ index }: { index: number }) {
  const f = fragments()[index];
  return (
    <div className="held-fragment">
      <article className="legend-card">
        <div className="legend-card-seal">{f.note}</div>
        <div className="legend-card-meta">{t("fragment.number", { n: index + 1, total: FRAGMENT_COUNT })}</div>
        <h3>{f.title}</h3>
        <div className="legend-card-rule">
          <span>♪</span>
        </div>
        <p>{f.text}</p>
        <div className="legend-card-hint">
          {t("fragment.hint")}
        </div>
      </article>
    </div>
  );
}

function Hud({ status }: { status: GameStatus }) {
  const inv = status.inventory;
  if (status.scaring) return <div className="scare-flash" />;
  return (
    <>
      {!status.hidden && <div className="crosshair" />}
      {status.hidden && <div className={`vignette ${status.counting ? "counting" : ""}`} />}
      <div className="hud-top">
        <span className="clock">{status.clock}</span>
        <span>{t("hud.night", { n: status.night, total: NIGHT_COUNT })}</span>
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
      {status.prompt && <div className="prompt">{status.prompt}</div>}
      {status.message && <div className="message">{status.message}</div>}
      {status.reading !== null && <HeldFragment index={status.reading} />}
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
