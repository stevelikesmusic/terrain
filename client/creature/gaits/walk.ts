import type { Moves } from './gait.ts';

/** How every body on legs walks, and how those run that have no other way to. */
export const walks: Moves = {
  rises: 0.055,
  sways: 0.14,
  rolls: 0.09,
  twists: 0.32,
  sags: 0.05,
  lifts: 0.22,
};
