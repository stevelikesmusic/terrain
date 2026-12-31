import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { legOverlap } from '../overlap.ts';

/** How finely it looks for the most freedom, and at how many moments of how many strokes. */
const TRIES = 10;
const MOMENTS = 64;
const STROKES = 5;

/**
 * How freely the legs of a body can stroke without going through each other: 1 as they like, and 0 close together and as
 * one. `legsAt` gives the legs of one side, each in its pieces, from the rear to the front.
 */
export function freedomOf(legsAt: (strokes: number, free: number) => Volume[][]): number {
  for (let i = TRIES; i > 0; i--) {
    const free = i / TRIES;
    if (isClear((strokes) => legsAt(strokes, free))) return free;
  }
  return 0;
}

function isClear(legsAt: (strokes: number) => Volume[][]) {
  for (let moment = 0; moment < MOMENTS; moment++) {
    const legs = legsAt((moment / MOMENTS) * STROKES);
    for (const [i, leg] of legs.slice(1).entries())
      for (const one of leg)
        for (const other of legs[i] as Volume[]) if (legOverlap(one, other) > 0) return false;
  }
  return true;
}
