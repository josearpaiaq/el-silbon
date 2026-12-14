/** Player settings (volume, mouse sensitivity, intro), saved in this browser. */
export interface Settings {
  /** Master volume, 0..1. */
  volume: number;
  /** Mouse look speed multiplier, 0.3..2. */
  sensitivity: number;
  /** Play the story intro when starting a new game. */
  intro: boolean;
}

const KEY = "silbon.settings";
const DEFAULTS: Settings = { volume: 1, sensitivity: 1, intro: true };

let current: Settings = load();
const listeners = new Set<(s: Settings) => void>();

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
}

export const getSettings = () => current;

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l(current));
}

/** Calls `listener` now and on every change. Returns an unsubscribe function. */
export function onSettings(listener: (s: Settings) => void) {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}
