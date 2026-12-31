import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { Browse } from './browse.ts';

/** The leaves of trees and saplings, for those whose mouths get up to them. */
export const treeLeaves = (tuning: Tuning, now: () => number) => [
  new Browse('tree', tuning.browsing.treeBites, tuning, now),
  new Browse('sapling', tuning.browsing.leafyBites, tuning, now),
];
