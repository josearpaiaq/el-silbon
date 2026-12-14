import { useCallback, useEffect, useState } from "react";
import { FRAGMENT_COUNT, fragments } from "../../game/data/fragments";
import { Game } from "../../game/Game";
import { t } from "../../core/i18n";
import { Panel } from "./Panel";

/**
 * Re-read the fragments found so far (saved in this browser) as an endless carousel:
 * after the last one comes the first. Arrows on screen and on the keyboard.
 */
export function LegendPanel({ focus, onClose }: { focus?: number | null; onClose: () => void }) {
  const found = [...new Set(Game.loadCodex())].sort((a, b) => a - b);
  const [pos, setPos] = useState(() => Math.max(0, found.indexOf(focus ?? -1)));
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const count = found.length;
  const go = useCallback(
    (step: 1 | -1) => {
      setDirection(step === 1 ? "next" : "prev");
      setPos((p) => (p + step + count) % count);
    },
    [count],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (count < 2) return;
      if (e.code === "ArrowRight" || e.code === "KeyD") go(1);
      if (e.code === "ArrowLeft" || e.code === "KeyA") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, go]);

  const all = fragments();
  const index = found[pos];
  const f = all[index];
  return (
    <Panel title={t("menu.legend")} onClose={onClose}>
      {count === 0 ? (
        <p className="hint">{t("codex.empty")}</p>
      ) : (
        <div className="carousel">
          <ol className="carousel-notes" aria-label={t("codex.found", { found: count, total: FRAGMENT_COUNT })}>
            {all.map((n, i) => (
              <li key={i}>
                <button
                  className={`${found.includes(i) ? "found" : ""} ${i === index ? "current" : ""}`}
                  disabled={!found.includes(i)}
                  onClick={() => {
                    setDirection(i > index ? "next" : "prev");
                    setPos(found.indexOf(i));
                  }}
                >
                  {n.note}
                </button>
              </li>
            ))}
          </ol>
          <div className="carousel-stage">
            {count > 1 && (
              <button className="carousel-arrow" aria-label={t("codex.prev")} onClick={() => go(-1)}>
                ‹
              </button>
            )}
            <div className="card-stack">
              {/* The other fragments found, piled underneath like a deck. */}
              {Array.from({ length: Math.min(count - 1, 3) }, (_, i) => (
                <div key={i} className={`legend-card stacked stacked-${i + 1}`} aria-hidden />
              ))}
              <article key={index} className={`legend-card ${direction}`}>
                <div className="legend-card-seal">{f.note}</div>
                <div className="legend-card-meta">
                  {t("fragment.number", { n: index + 1, total: FRAGMENT_COUNT })}
                </div>
                <h3>{f.title}</h3>
                <div className="legend-card-rule">
                  <span>♪</span>
                </div>
                <p>{f.text}</p>
              </article>
            </div>
            {count > 1 && (
              <button className="carousel-arrow" aria-label={t("codex.next")} onClick={() => go(1)}>
                ›
              </button>
            )}
          </div>
          <p className="hint">{t("codex.position", { i: pos + 1, n: count })} · ← →</p>
        </div>
      )}
    </Panel>
  );
}
