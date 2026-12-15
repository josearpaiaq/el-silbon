import type { ItemKind } from "../world/Items";

/** One night of the campaign: each one is longer and El Silbón is sharper. */
export interface NightConfig {
  /** Real seconds from 18:00 to 06:00. */
  seconds: number;
  /** Multiplies all his speeds. */
  silbonSpeed: number;
  /** Multiplies how far he hears you and sees your flashlight. */
  perception: number;
  /** Seconds he stays dormant at the start of the night. */
  dormantSeconds: number;
  /** Item counts that differ from the default spawn. */
  spawn: Partial<Record<ItemKind, number>>;
  /** Score multiplier for this night. */
  scoreFactor: number;
  /** Each look at the minimap (M) lasts this many seconds, then it closes by itself... */
  mapSeconds: number;
  /** ...and it can't be opened again for this many seconds. */
  mapCooldown: number;
  /** Seconds a campfire burns before it goes out (it can be relit with more kerosene). */
  fireSeconds: number;
  /** The final night: blood moon, apparitions and the silence before he strikes. */
  dread: boolean;
}

export const NIGHTS: readonly NightConfig[] = [
  // 1: learn the rules. Short, he is slow and half-deaf, plenty of help on the ground.
  { seconds: 300, silbonSpeed: 0.85, perception: 0.75, dormantSeconds: 20, spawn: { aji: 4, battery: 6, kerosene: 8 }, scoreFactor: 1, mapSeconds: 15, mapCooldown: 5, fireSeconds: 150, dread: false },
  // 2: the real night.
  { seconds: 420, silbonSpeed: 1, perception: 1, dormantSeconds: 12, spawn: {}, scoreFactor: 1.5, mapSeconds: 10, mapCooldown: 10, fireSeconds: 100, dread: false },
  // 3: he knows you. Long, fast, sharp ears, and the plains give you less.
  { seconds: 540, silbonSpeed: 1.12, perception: 1.3, dormantSeconds: 6, spawn: { aji: 2, battery: 3, kerosene: 5 }, scoreFactor: 2, mapSeconds: 6, mapCooldown: 15, fireSeconds: 70, dread: true },
];

export const NIGHT_COUNT = NIGHTS.length;

/** 1-based night number → config. */
export const nightConfig = (night: number) => NIGHTS[Math.min(Math.max(night, 1), NIGHT_COUNT) - 1];
