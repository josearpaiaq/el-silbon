import { useEffect, useRef, useState } from "react";
import { Game } from "./game/Game";

function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const game = new Game(containerRef.current!);
    game.onLockChange(setPlaying);
    gameRef.current = game;
    return () => game.dispose();
  }, []);

  return (
    <>
      <div ref={containerRef} className="game" />
      {!playing && (
        <div className="overlay" onClick={() => gameRef.current?.lockPointer()}>
          <h1>El Silbón</h1>
          <p>Una noche en el llano</p>
          <p className="hint">Click para jugar · WASD para moverte · Esc para pausar</p>
        </div>
      )}
    </>
  );
}

export default App;
