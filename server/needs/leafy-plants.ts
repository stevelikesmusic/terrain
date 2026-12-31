import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { Browse } from './browse.ts';

/** The shrubs and ferns that grow low. */
export const leafyPlants = (tuning: Tuning, now: () => number) =>
  (['shrub', 'fern'] as const).map((of) => new Browse(of, tuning.browsing.leafyBites, tuning, now));
