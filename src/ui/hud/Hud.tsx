import { DEBUG } from "../../core/debug";
import { t } from "../../core/i18n";
import { FRAGMENT_COUNT } from "../../game/data/fragments";
import type { GameStatus } from "../../game/Game";
import { NIGHT_COUNT } from "../../game/data/nights";
import { HeldFragment } from "./HeldFragment";

export function Hud({ status }: { status: GameStatus }) {
  const inv = status.inventory;
  if (status.scaring) return <div className="scare-flash" />;
  return (
    <>
      {!status.hidden && <div className="crosshair" />}
      {status.hidden && <div className={`vignette ${status.counting ? "counting" : ""}`} />}
      <div className="hud-top">
        <span className="clock">{status.clock}</span>
        <span>{t("hud.night", { n: status.night, total: NIGHT_COUNT })}</span>
        <span>
          🔥 {status.firesLit} · 📜 {status.fragments}/{FRAGMENT_COUNT}
        </span>
      </div>
      <div className="hud-inventory">
        <span className={inv.matches ? "" : "off"}>🧰 {t("hud.matches")}</span>
        <span className={inv.kerosene ? "" : "off"}>🛢️ {inv.kerosene}</span>
        <span className={inv.aji ? "" : "off"}>🌶️ {inv.aji}</span>
        <span className={inv.chaparro ? "" : "off"}>🪢 {inv.chaparro}</span>
        {inv.bones > 0 && <span>🦴 {inv.bones}</span>}
      </div>
      {!status.hidden && <div className="objective">{status.objective}</div>}
      {status.safe && !status.hidden && <div className="safe">{t("hud.safe")}</div>}
      {status.prompt && <div className="prompt">{status.prompt}</div>}
      {status.message && <div className="message">{status.message}</div>}
      {status.reading !== null && <HeldFragment index={status.reading} />}
      <div className="hud-bottom">
        <div className="bar">
          <div style={{ width: `${status.stamina * 100}%` }} />
        </div>
        <div className="bar battery">
          <div style={{ width: `${status.battery * 100}%` }} />
        </div>
        {DEBUG && (
          <div className="debug">
            {status.silbonState} · {status.silbonDistance.toFixed(1)} m
          </div>
        )}
      </div>
    </>
  );
}
