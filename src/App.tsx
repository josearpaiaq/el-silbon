import { useCallback, useEffect, useRef, useState } from "react";
import { I18n } from "aws-amplify/utils";
import { DEBUG } from "./core/debug";
import { type Key, type Lang, getLang, setLang } from "./core/i18n";
import { getSettings } from "./core/settings";
import { NIGHT_COUNT } from "./game/data/nights";
import { Game, type GameStatus, type RunStats } from "./game/Game";
import { usePlayer } from "./services/player";
import { Hud } from "./ui/hud/Hud";
import { AuthPanel } from "./ui/panels/AuthPanel";
import { BookOfTheDeadPanel } from "./ui/panels/BookOfTheDeadPanel";
import { ControlsPanel } from "./ui/panels/ControlsPanel";
import { LeaderboardPanel } from "./ui/panels/LeaderboardPanel";
import { LegendPanel } from "./ui/panels/LegendPanel";
import { SettingsPanel } from "./ui/panels/SettingsPanel";
import { EndScreen } from "./ui/screens/EndScreen";
import { Intro } from "./ui/screens/Intro";
import { PauseScreen } from "./ui/screens/PauseScreen";
import { TitleScreen } from "./ui/screens/TitleScreen";
import type { PanelId, Screen } from "./ui/types";

const NIGHT_KEY = "silbon.night";
const loadSavedNight = () => Math.min(Math.max(Number(localStorage.getItem(NIGHT_KEY)) || 1, 1), NIGHT_COUNT);
/** The story intro of a new game (narrated). Nights 2 and 3 get a short title card instead. */
const STORY_LINES: readonly Key[] = ["intro.1", "intro.2", "intro.3", "intro.4", "intro.5", "intro.6"];
/** Title cards before nights 2 and 3. */
const NIGHT_CARDS: Record<number, readonly Key[]> = { 2: ["night.2a", "night.2b"], 3: ["night.3a", "night.3b"] };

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
        <TitleScreen
          inProgress={inProgress}
          savedNight={savedNight}
          codexSize={codexSize}
          player={player}
          onResume={play}
          onContinueNight={() => introThen(savedNight)}
          onNewGame={newGame}
          onPanel={setPanel}
          onSignOut={signOut}
        />
      )}

      {screen === "intro" && (
        <Intro
          key={introNight}
          lines={introNight === 1 ? STORY_LINES : NIGHT_CARDS[introNight]}
          onDone={() => startNight(introNight)}
        />
      )}

      {screen === "paused" && (
        <PauseScreen onResume={play} onPanel={setPanel} onMenu={() => setScreen("menu")} />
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
      {panel === "controls" && <ControlsPanel onClose={closePanel} />}
      {panel === "settings" && <SettingsPanel lang={lang} onLang={changeLang} onClose={closePanel} />}
    </>
  );
}

export default App;
