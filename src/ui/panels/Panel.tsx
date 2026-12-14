import { t } from "../../core/i18n";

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
