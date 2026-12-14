import { useEffect, useState } from "react";
import { type EndingId, endingAudioUrl } from "../../game/data/endings";
import { t } from "../../core/i18n";
import { getSettings } from "../../core/settings";
import { type LegendRecord, latestLegends } from "../../services/records";
import { Panel } from "./Panel";
import { useRecords } from "./useRecords";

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
