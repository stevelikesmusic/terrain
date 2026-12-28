/** Every setting the game needs. A name missing from the tuning file, or one it does not know, is a mistake. */
export const SETTINGS = {
  sky: ['dayLightSeconds', 'nightSeconds'],
} as const;

type Settings = typeof SETTINGS;
/** The numbers that affect play, by group and name. */
export type Tuning = { [G in keyof Settings]: { [N in Settings[G][number]]: number } };

export type TuningRead = { ok: true; tuning: Tuning } | { ok: false; problems: string[] };

/** Reads the tuning file. Problems are written for the person who edited it. */
export function readTuning(_text: string): TuningRead {
  throw new Error('not built yet');
}
