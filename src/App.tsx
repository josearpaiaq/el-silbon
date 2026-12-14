import { useEffect, useRef, useState } from "react";
import { FRAGMENTS } from "./game/content/fragments";
import { Game, type GameStatus, type RunStats } from "./game/Game";

type Screen = "menu" | "playing" | "paused" | "ended";

// Debug info while tuning the AI: add ?debug to the URL.
const DEBUG = new URLSearchParams(window.location.search).has("debug");

function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const screenRef = useRef<Screen>("menu");
  const [screen, setScreenState] = useState<Screen>("menu");
  const [status, setStatus] = useState<GameStatus | null>(null);
  const [stats, setStats] = useState<RunStats | null>(null);
  const [fragment, setFragment] = useState<number | null>(null);
  const [codexSize, setCodexSize] = useState(() => Game.loadCodex().length);

  const setScreen = (next: Screen) => {
    screenRef.current = next;
    setScreenState(next);
  };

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

  return (
    <>
      <div ref={containerRef} className="game" />

      {screen === "playing" && status && <Hud status={status} />}

      {screen === "playing" && fragment !== null && (
        <div className="fragment">
          <div className="note">
            {FRAGMENTS[fragment].note} · {status?.fragments ?? 0}/{FRAGMENTS.length}
          </div>
          <h2>{FRAGMENTS[fragment].title}</h2>
          <p>{FRAGMENTS[fragment].text}</p>
        </div>
      )}

      {screen === "menu" && (
        <div className="overlay" onClick={play}>
          <h1>El Silbón</h1>
          <p>Una noche en el llano</p>
          <p className="hint">Si lo oyes cerca, está lejos. Si lo oyes lejos... ya está aquí.</p>
          <p className="goal">
            Sobrevive hasta las 6:00. Enciende las 3 fogatas con fósforos y kerosene para que la noche pase
            más rápido. Reúne los 7 fragmentos de la leyenda.
          </p>
          <p className="hint">
            WASD moverse · Shift correr · C agacharse · E usar · F linterna · Q chaparro · Esc pausa
          </p>
          <p className="hint">
            🎧 Usa audífonos · 📜 Leyenda descubierta: {codexSize}/{FRAGMENTS.length}
          </p>
          <p className="cta">Click para empezar</p>
        </div>
      )}

      {screen === "paused" && (
        <div className="overlay" onClick={play}>
          <h1>Pausa</h1>
          <p className="hint">Click para continuar</p>
        </div>
      )}

      {screen === "ended" && stats && (
        <div className={`overlay ${stats.won ? "won" : "dead"}`}>
          <h1>{stats.won ? "Amaneció" : "Te encontró"}</h1>
          {stats.won ? (
            <p>
              Sobreviviste a la noche.
              {stats.allFragments && " Y conoces la leyenda completa."}
            </p>
          ) : (
            <p>
              A las {stats.clock}, {stats.place}.
            </p>
          )}
          <p className="hint">
            Puntos: {stats.score} · Fragmentos: {stats.fragments}/{FRAGMENTS.length} · Tiempo: {stats.survivedSeconds}s
          </p>
          <button onClick={retry}>Intentar otra noche</button>
        </div>
      )}
    </>
  );
}

function Hud({ status }: { status: GameStatus }) {
  const inv = status.inventory;
  return (
    <>
      <div className="hud-top">
        <span className="clock">{status.clock}</span>
        <span>
          🔥 {status.firesLit}/3 · 📜 {status.fragments}/{FRAGMENTS.length}
        </span>
      </div>
      <div className="hud-inventory">
        <span className={inv.matches ? "" : "off"}>🔥 fósforos</span>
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
