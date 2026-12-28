import type { Place } from '@terrain/shared/movement/walk.ts';

/** Another player's creature: drawn a moment in the past, so there is always a next place to move towards. */
export class Follower {
  /** The server's word for where the creature was at `seconds`. */
  add(_seconds: number, _place: Place) {
    throw new Error('not built yet');
  }

  /** Where to draw it at `seconds`. Undefined before anything is known. */
  at(_seconds: number): Place | undefined {
    throw new Error('not built yet');
  }
}
