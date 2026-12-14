import { FRAGMENT_COUNT } from "../../game/data/fragments";
import { t } from "../../core/i18n";
import { type RunRecord, topRuns } from "../../services/records";
import { Panel } from "./Panel";
import { useRecords } from "./useRecords";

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
