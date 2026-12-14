import { useEffect, useMemo, useState } from "react";
import { FRAGMENTS } from "./game/content/fragments";
import type { RunStats } from "./game/Game";
import { endingAudioUrl, pickEnding } from "./game/endings";
import { requestLegend } from "./legend";
import type { Player } from "./player";
import { saveNight } from "./records";

const TYPE_MS = 35; // typewriter speed

type SaveState = "idle" | "saving" | "saved" | "error";

interface Props {
  stats: RunStats;
  player: Player | null;
  onRetry: () => void;
  onMenu: () => void;
  onRequestLogin: () => void;
}

/** End-of-night screen: pre-recorded narration + the personal legend written by Bedrock. */
export function EndScreen({ stats, player, onRetry, onMenu, onRequestLogin }: Props) {
  const ending = useMemo(() => pickEnding(stats), [stats]);
  const [legend, setLegend] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [save, setSave] = useState<SaveState>("idle");

  // Narration + legend request, once per night.
  useEffect(() => {
    const audio = new Audio(endingAudioUrl(ending));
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
      <h1>{stats.won ? "Amaneció" : "Te encontró"}</h1>
      <p className="hint">
        {stats.won ? "Sobreviviste a la noche" : `A las ${stats.clock}, ${stats.place}`}
        {" · "}Puntos: {stats.score} · Fragmentos: {stats.fragments}/{FRAGMENTS.length}
      </p>
      <p className="legend">
        {legend ? legend.slice(0, shown) : <span className="writing">El cuentacuentos recuerda tu noche…</span>}
      </p>
      <p className="hint save">
        {!player && legend && (
          <button className="link" onClick={onRequestLogin}>
            Inicia sesión para guardar tu leyenda y entrar al ranking
          </button>
        )}
        {save === "saving" && "Guardando en el Libro de los Muertos…"}
        {save === "saved" && "📖 Tu leyenda quedó escrita en el Libro de los Muertos."}
        {save === "error" && "No se pudo guardar tu leyenda."}
      </p>
      <div className="actions">
        <button onClick={onRetry}>Intentar otra noche</button>
        <button onClick={onMenu}>Menú</button>
      </div>
    </div>
  );
}
