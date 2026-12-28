import type { Design, PartType } from './format.ts';

/** What a change was made to. Segments are counted from the rump, starting at 0. */
export type Changed =
  { segment: number } | { part: number; type: PartType } | 'covering' | 'organs' | 'color';

/** One thing that was altered, for the builder screen to explain in its own words. */
export type Change =
  | { did: 'added' | 'removed'; what: Changed; why: string }
  | { did: 'changed'; what: Changed; field: string; from: unknown; to: unknown; why: string };

/**
 * The valid design closest to what the player is making, and what had to change to get there. The draft itself is left
 * alone. A valid design comes back as it was, so doing this twice changes nothing more.
 */
export function nearestValid(_draft: Design): { design: Design; changes: Change[] } {
  throw new Error('not built yet');
}
