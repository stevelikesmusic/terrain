import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import { add, type Point } from '@terrain/shared/movement/point.ts';
import { size } from './point.ts';
import { apartBy, at, type Pose, type Rest } from './posing.ts';
import type { Bender } from './round-trunks.ts';

/** It stays this far from a trunk, in metres, so that it still clears it while it is on its way there. */
export const TO_SPARE = 0.05;
/** How gently it comes back, for each second. */
const BACK = 5;
/** Moving one joint out moves those behind it, perhaps into a trunk, so it looks this often. */
const LOOKS = 6;
/** Less than this, in metres, can't be seen. */
const HARDLY = 1e-4;

/**
 * Moves the joints of a body out of trunks, by the shortest way. Each starts from where it lay a moment ago, so that it
 * stays on its side of a trunk. All of a body that lies on the ground can move, but only the tail of one on legs.
 */
export class ClearOfTrunks implements Bender {
  readonly reach: number;
  readonly #radii: number[];
  readonly #onlyTail: boolean;
  /** How far each joint is moved aside now, from the front to the tip of the tail. */
  #moved: Point[] = [];

  constructor({ trunk, tail, tailLong, volumes }: Rest, onlyTail: boolean) {
    this.#onlyTail = onlyTail;
    const back = volumes.filter(({ of }) => of === 'trunk');
    const neck = back.at(-1)?.toRadius ?? 0;
    const radii = [...back.map(({ fromRadius }) => fromRadius), neck].reverse();
    this.#radii = (onlyTail ? radii.slice(-1) : radii).concat(tail.map(({ radius }) => radius));
    this.reach = Math.max(...trunk.map(({ z }) => Math.abs(z))) + tailLong + 1;
  }

  /** Lets a short time pass. The trunks are where the creature sees them, each by a name of its own. */
  bend(pose: Pose, trunks: ReadonlyMap<string, Trunk>, seconds: number): Pose {
    const front = this.#onlyTail ? pose.trunk.slice(0, 1) : [...pose.trunk].reverse();
    const joints = front.concat(pose.tail);
    const stays = Math.exp(-BACK * seconds);
    let spots = joints.map((joint, i) => {
      const moved = this.#moved[i];
      return moved ? add(joint, moved, stays) : joint;
    });
    const clear = (spot: Point, i: number) =>
      this.#onlyTail && i === 0 ? spot : outOf(spot, at(this.#radii, i), trunks);
    for (let look = 0; look < LOOKS; look++) spots = asLong(joints, spots.map(clear));
    this.#moved = spots.map((spot, i) => add(spot, at(joints, i), -1));
    if (this.#moved.every((moved) => size(moved) < HARDLY)) return pose;
    const tail = spots.slice(front.length);
    if (this.#onlyTail) return { ...pose, tail };
    return { ...pose, trunk: spots.slice(0, front.length).reverse(), tail };
  }
}

/** The same spots, but with every piece as long as it is between these joints. */
function asLong(joints: Point[], goals: Point[]) {
  const spots = [at(goals, 0)];
  for (let i = 1; i < goals.length; i++) {
    const long = size(add(at(joints, i), at(joints, i - 1), -1));
    const before = at(spots, i - 1);
    spots.push(apartBy(long, before, { from: before, to: at(goals, i) }));
  }
  return spots;
}

/** The nearest spot beside the trunk that this joint is in, if it is in one. */
function outOf(spot: Point, radius: number, trunks: ReadonlyMap<string, Trunk>): Point {
  for (const { x, z, keep } of trunks.values()) {
    const [east, south] = [spot.x - x, spot.z - z];
    const far = Math.hypot(east, south);
    const clear = keep + radius + TO_SPARE;
    if (far > 0 && far < clear)
      return { ...spot, x: x + (east / far) * clear, z: z + (south / far) * clear };
  }
  return spot;
}
