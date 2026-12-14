import { useEffect, useState } from "react";
import { type Key, getLang, t } from "./i18n";
import { getSettings } from "./settings";

const FADE_MS = 900;

/** Narration for a line, if it was generated (tools/generate-voices.mjs). */
const voiceUrl = (i: number) => `/audio/intro/${i + 1}.${getLang()}.mp3`;

/**
 * Lines of text over black, one at a time (story intro, or a night's title card). Narrated when
 * `voiced` and the voice files exist. It ends on a click, because only a click can capture the mouse.
 */
export function Intro({ lines, voiced = false, onDone }: { lines: readonly Key[]; voiced?: boolean; onDone: () => void }) {
  const [line, setLine] = useState(0);
  const [visible, setVisible] = useState(false);
  const finished = line >= lines.length;

  // Llano ambience under the whole intro.
  useEffect(() => {
    const ambience = new Audio("/audio/ambience-llano.mp3");
    ambience.loop = true;
    ambience.volume = 0.35 * getSettings().volume;
    void ambience.play().catch(() => {});
    return () => ambience.pause();
  }, []);

  // One line at a time: fade in, hold (voice length or reading time), fade out, next.
  useEffect(() => {
    if (finished) return;
    let cancelled = false;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => !cancelled && fn(), ms));
    const readingMs = Math.max(3500, t(lines[line]).length * 60);
    const voice = new Audio(voiced ? voiceUrl(line) : undefined);
    voice.volume = getSettings().volume;

    const show = (holdMs: number) => {
      setVisible(true);
      later(() => setVisible(false), FADE_MS + holdMs);
      later(() => setLine((l) => l + 1), FADE_MS * 2 + holdMs);
    };
    let started = false;
    const start = (holdMs: number) => {
      if (started) return;
      started = true;
      show(holdMs);
    };
    voice.addEventListener("loadedmetadata", () => {
      void voice.play().catch(() => {});
      start(Math.max(readingMs * 0.6, voice.duration * 1000 + 600));
    });
    voice.addEventListener("error", () => start(readingMs)); // no voice file: text only
    later(() => start(readingMs), voiced ? 1500 : 0); // slow network: don't wait for the voice

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      voice.pause();
    };
  }, [line, finished, lines, voiced]);

  // Esc skips to the "click to begin" prompt (Esc cannot capture the mouse itself).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") setLine(lines.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lines]);

  return (
    <div className="intro" onClick={finished ? onDone : undefined}>
      {finished ? (
        <p className="intro-start">{t("intro.start")}</p>
      ) : (
        <>
          <p className={`intro-line ${visible ? "visible" : ""}`}>{t(lines[line])}</p>
          <button className="link intro-skip" onClick={onDone}>
            {t("intro.skip")}
          </button>
        </>
      )}
    </div>
  );
}
