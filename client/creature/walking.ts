import type { Design } from '@terrain/shared/design/format.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { type StandingBody, standing } from './standing.ts';

/** Moves the legs of a creature as it goes from place to place. */
export class Walking {
  readonly #rest: StandingBody;

  constructor(
    design: Design,
    _settings: Pick<Tuning, 'stride'> & { mostStepsPerSecond: number },
    _at: Place,
  ) {
    this.#rest = standing(design);
  }

  /** Where the creature is now, this many seconds after the last time. */
  move(_to: Place, _seconds: number) {}

  /** The body as it is now, seen from its own place, like `standing`. */
  body(): StandingBody {
    return this.#rest;
  }
}
