import { FRAGMENT_COUNT, fragments } from "../../game/data/fragments";
import { t } from "../../core/i18n";

/** The fragment just found, held up on screen while the night goes on. */
export function HeldFragment({ index }: { index: number }) {
  const f = fragments()[index];
  return (
    <div className="held-fragment">
      <article className="legend-card">
        <div className="legend-card-seal">{f.note}</div>
        <div className="legend-card-meta">{t("fragment.number", { n: index + 1, total: FRAGMENT_COUNT })}</div>
        <h3>{f.title}</h3>
        <div className="legend-card-rule">
          <span>♪</span>
        </div>
        <p>{f.text}</p>
        <div className="legend-card-hint">
          {t("fragment.hint")}
        </div>
      </article>
    </div>
  );
}
