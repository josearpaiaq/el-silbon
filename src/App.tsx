import { useEffect, useRef, useState } from "react";
import { Game, type GameStatus } from "./game/Game";

type Screen = "menu" | "playing" | "paused" | "dead";

// Temporary debug info while tuning the AI; add ?debug to the URL to see it.
const DEBUG = new URLSearchParams(window.location.search).has("debug");

function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const screenRef = useRef<Screen>("menu");
  const [screen, setScreenState] = useState<Screen>("menu");
  const [status, setStatus] = useState<GameStatus | null>(null);
  const [survivedSeconds, setSurvivedSeconds] = useState(0);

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
      onDeath: ({ survivedSeconds }) => {
        setSurvivedSeconds(survivedSeconds);
        setScreen("dead");
      },
      onStatus: setStatus,
    });
    gameRef.current = game;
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

      {screen === "playing" && status && (
        <div className="hud">
          <div className="stamina">
            <div style={{ width: `${status.stamina * 100}%` }} />
          </div>
          {DEBUG && (
            <div className="debug">
              {status.silbonState} · {status.silbonDistance.toFixed(1)} m
            </div>
          )}
        </div>
      )}

      {screen === "menu" && (
        <div className="overlay" onClick={play}>
          <h1>El Silbón</h1>
          <p>Una noche en el llano</p>
          <p className="hint">Si lo oyes cerca, está lejos. Si lo oyes lejos... ya está aquí.</p>
          <p className="hint">Click para jugar · WASD moverse · Shift correr · C agacharse · Esc pausa</p>
          <p className="hint">🎧 Usa audífonos</p>
        </div>
      )}

      {screen === "paused" && (
        <div className="overlay" onClick={play}>
          <h1>Pausa</h1>
          <p className="hint">Click para continuar</p>
        </div>
      )}

      {screen === "dead" && (
        <div className="overlay dead">
          <h1>Te encontró</h1>
          <p>Sobreviviste {survivedSeconds} segundos.</p>
          <button onClick={retry}>Intentar otra noche</button>
        </div>
      )}
    </>
  );
}

export default App;
