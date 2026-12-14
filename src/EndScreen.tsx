import { useEffect, useState } from "react";
import { FRAGMENTS } from "./game/content/fragments";
import type { RunStats } from "./game/Game";
import { endingAudioUrl, pickEnding } from "./game/endings";
import { requestLegend } from "./legend";

const TYPE_MS = 35; // typewriter speed

/** End-of-night screen: pre-recorded narration + the personal legend written by Bedrock. */
export function EndScreen({ stats, onRetry }: { stats: RunStats; onRetry: () => void }) {
  const [legend, setLegend] = useState<string | null>(null);
  const [shown, setShown] = useState(0);

  // Narration + legend request, once per night.
  useEffect(() => {
    const audio = new Audio(endingAudioUrl(pickEnding(stats)));
    audio.play().catch(() => {}); // autoplay can be blocked; the text still works
    let cancelled = false;
    requestLegend(stats).then((text) => !cancelled && setLegend(text));
    return () => {
      cancelled = true;
      audio.pause();
    };
  }, [stats]);

  // Typewriter effect.
  useEffect(() => {
    if (!legend || shown >= legend.length) return;
    const id = setTimeout(() => setShown((n) => n + 1), TYPE_MS);
    return () => clearTimeout(id);
  }, [legend, shown]);

  return (
    <div className={`overlay end ${stats.won ? "won" : "dead"}`}>
      <h1>{stats.won ? "Amaneció" : "Te encontró"}</h1>
      <p className="hint">
        {stats.won ? "Sobreviviste a la noche" : `A las ${stats.clock}, ${stats.place}`}
        {" · "}Puntos: {stats.score} · Fragmentos: {stats.fragments}/{FRAGMENTS.length}
      </p>
      <p className="legend">
        {legend ? legend.slice(0, shown) : <span className="writing">El cuentacuentos recuerda tu noche…</span>}
      </p>
      <button onClick={onRetry}>Intentar otra noche</button>
    </div>
  );
}
