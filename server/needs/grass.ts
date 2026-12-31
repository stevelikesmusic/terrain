import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { Browse } from './browse.ts';

/** The grass underfoot, square by square. Anyone reaches it. */
export const grass = (tuning: Tuning, now: () => number) =>
  new Browse('grass', tuning.browsing.grassBites, tuning, now);
