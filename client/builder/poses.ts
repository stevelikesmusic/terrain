import type { Design } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { atEase } from '../creature/at-ease.ts';
import { quickStanding } from '../creature/standing.ts';

/** Everything about a design that decides how it stands, so not its color. */
const shapeOf = ({ spine, parts }: Design) => JSON.stringify([spine, parts]);

/** Remembers the best pose of the latest shape, so that a creature doesn't move when its shape stays the same. */
export class Poses {
  #best: { shape: string; volumes: Volume[] } | undefined;

  /** The best pose for this design has been found. */
  settled(design: Design, volumes: Volume[]) {
    this.#best = { shape: shapeOf(design), volumes };
  }

  /** How a design stands: at its best if that is known, and otherwise in a quick pose. */
  of(design: Design): { volumes: Volume[]; isSettled: boolean } {
    if (this.#best?.shape === shapeOf(design))
      return { volumes: this.#best.volumes, isSettled: true };
    return { volumes: atEase(quickStanding(design)), isSettled: false };
  }
}
