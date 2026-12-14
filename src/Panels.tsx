import { useEffect, useState } from "react";
import { Authenticator } from "@aws-amplify/ui-react";
import { FRAGMENTS } from "./game/content/fragments";
import { type EndingId, endingAudioUrl } from "./game/endings";
import { type LegendRecord, type RunRecord, latestLegends, topRuns } from "./records";

/** Full-screen panel with a close button (menus, ranking, book). */
function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="overlay panel" onClick={(e) => e.stopPropagation()}>
      <div className="panel-box">
        <div className="panel-head">
          <h2>{title}</h2>
          <button className="link" onClick={onClose}>
            ✕ Cerrar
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
    <Panel title="Ranking" onClose={onClose}>
      {error && <p className="hint">No se pudo cargar el ranking.</p>}
      {!items && !error && <p className="hint">Cargando…</p>}
      {items?.length === 0 && <p className="hint">Nadie ha sobrevivido todavía. Sé el primero.</p>}
      {items && items.length > 0 && (
        <ol className="ranking">
          {items.map((run) => (
            <li key={run.id}>
              <span className="name">{run.alias}</span>
              <span className="meta">
                {run.won ? "🌅" : "💀"} · 📜 {run.fragments ?? 0}/{FRAGMENTS.length}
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

  const listen = (ending: string) => {
    audio?.pause();
    const next = new Audio(endingAudioUrl(ending as EndingId));
    void next.play().catch(() => {});
    setAudio(next);
  };

  return (
    <Panel title="Libro de los Muertos" onClose={onClose}>
      {error && <p className="hint">No se pudo abrir el libro.</p>}
      {!items && !error && <p className="hint">Cargando…</p>}
      {items?.length === 0 && <p className="hint">El libro está en blanco. Por ahora.</p>}
      {items?.map((legend) => (
        <article key={legend.id} className="book-entry">
          <header>
            <strong>{legend.alias}</strong>
            <span className="hint">
              {legend.won ? "sobrevivió" : `${legend.clock ?? ""}, ${legend.place ?? ""}`} ·{" "}
              {new Date(legend.createdAt).toLocaleDateString()}
            </span>
            {legend.ending && (
              <button className="link" onClick={() => listen(legend.ending!)}>
                🔊 Escuchar
              </button>
            )}
          </header>
          <p>{legend.text}</p>
        </article>
      ))}
    </Panel>
  );
}

export function AuthPanel({ onClose }: { onClose: () => void }) {
  return (
    <Panel title="Tu cuenta" onClose={onClose}>
      <p className="hint">
        Con una cuenta tu nombre aparece en el ranking y tus leyendas quedan en el Libro de los Muertos. Públicamente
        solo se muestra tu nombre y la inicial de tu apellido.
      </p>
      <Authenticator>{() => <AutoClose onClose={onClose} />}</Authenticator>
    </Panel>
  );
}

/** Rendered by <Authenticator> once signed in: closes the panel. */
function AutoClose({ onClose }: { onClose: () => void }) {
  useEffect(onClose, [onClose]);
  return null;
}
