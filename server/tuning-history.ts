import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

export interface TuningChange {
  setting: string;
  /** Null the first time a setting is seen. */
  from: number | null;
  to: number;
}

/**
 * Compares the settings with those of the last start, adds any change to the history file, and returns the changes.
 */
export async function recordTuning(
  _historyFile: string,
  _tuning: Tuning,
  _now: Date,
): Promise<TuningChange[]> {
  throw new Error('not built yet');
}
