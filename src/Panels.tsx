import { useCallback, useEffect, useState } from "react";
import { Authenticator } from "@aws-amplify/ui-react";
import { FRAGMENT_COUNT, fragments } from "./game/content/fragments";
import { Game } from "./game/Game";
import { type EndingId, endingAudioUrl } from "./game/endings";
import { t } from "./i18n";
import { type LegendRecord, type RunRecord, latestLegends, topRuns } from "./records";
import { getSettings } from "./settings";

/** Full-screen panel with a close button (menus, ranking, book). */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="overlay panel" onClick={(e) => e.stopPropagation()}>
      <div className="panel-box">
        <div className="panel-head">
          <h2>{title}</h2>
          <button className="link" onClick={onClose}>
            {t("panel.close")}
          </button>
        </div>
        <div className="panel-body">{children}</div>
      </div>
    </div>
  );
}

/** Loads data when the panel opens; shows loading / error / empty states. */
function useRecords<T>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    load()
      .then(setItems)
      .catch((e) => {
        console.error(e);
        setError(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { items, error };
}

export function LeaderboardPanel({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const { items, error } = useRecords<RunRecord>(() => topRuns(signedIn));
  return (
    <Panel title={t("menu.ranking")} onClose={onClose}>
      {error && <p className="hint">{t("ranking.error")}</p>}
      {!items && !error && <p className="hint">{t("panel.loading")}</p>}
      {items?.length === 0 && <p className="hint">{t("ranking.empty")}</p>}
      {items && items.length > 0 && (
        <ol className="ranking">
          {items.map((run) => (
            <li key={run.id}>
              <span className="name">{run.alias}</span>
              <span className="meta">
                {run.won ? "🌅" : "💀"} · 📜 {run.fragments ?? 0}/{FRAGMENT_COUNT}
              </span>
              <span className="score">{run.score}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

export function BookOfTheDeadPanel({ signedIn, onClose }: { signedIn: boolean; onClose: () => void }) {
  const { items, error } = useRecords<LegendRecord>(() => latestLegends(signedIn));
  const [audio, setAudio] = useState<HTMLAudioElement | null>(null);

  useEffect(() => () => audio?.pause(), [audio]);

  const listen = (ending: string, lang?: string | null) => {
    audio?.pause();
    const next = new Audio(endingAudioUrl(ending as EndingId, lang === "en" ? "en" : "es"));
    next.volume = getSettings().volume;
    void next.play().catch(() => {});
    setAudio(next);
  };

  return (
    <Panel title={t("menu.book")} onClose={onClose}>
      {error && <p className="hint">{t("book.error")}</p>}
      {!items && !error && <p className="hint">{t("panel.loading")}</p>}
      {items?.length === 0 && <p className="hint">{t("book.empty")}</p>}
      {items?.map((legend) => (
        <article key={legend.id} className="book-entry">
          <header>
            <strong>{legend.alias}</strong>
            <span className="hint">
              {legend.won ? t("book.survived") : `${legend.clock ?? ""}, ${legend.place ?? ""}`} ·{" "}
              {new Date(legend.createdAt).toLocaleDateString()}
            </span>
            {legend.ending && (
              <button className="link" onClick={() => listen(legend.ending!, legend.lang)}>
                {t("book.listen")}
              </button>
            )}
          </header>
          <p>{legend.text}</p>
        </article>
      ))}
    </Panel>
  );
}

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

export function AuthPanel({ onClose }: { onClose: () => void }) {
  return (
    <Panel title={t("auth.title")} onClose={onClose}>
      <p className="hint">{t("auth.info")}</p>
      <Authenticator>{() => <AutoClose onClose={onClose} />}</Authenticator>
    </Panel>
  );
}

/** Rendered by <Authenticator> once signed in: closes the panel. */
function AutoClose({ onClose }: { onClose: () => void }) {
  useEffect(onClose, [onClose]);
  return null;
}
