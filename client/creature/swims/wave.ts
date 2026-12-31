import { add, type Point } from '@terrain/shared/movement/point.ts';
import { clamp, mix, smooth } from '../numbers.ts';
import { at, type Pose, type Rest, turned } from '../posing.ts';

/** How far the rump, the root and the tip of the tail swing to each side, in radians, when they push with all they have. */
const SWINGS = { rump: 0.16, root: 0.2, tip: 0.6 };
/** The wave of a body that stays in one place is this much smaller. */
const SMALL = 0.35;
/** A tail begins to push at the first of these lengths and pushes with all it has from the second, as shares of the back. */
const TAIL = { from: 0.1, to: 0.8 };
/** Waves in a second, at least and at most. In between, the body goes this many of its lengths with each. */
const OFTEN = { least: 0.35, most: 2.2, lengths: 0.9 };

/** A wave that goes back along a body and grows on its way, down to the tip of the tail. */
export class Wave {
  readonly #rest: Rest;
  readonly #long: number;
  readonly #backLong: number;
  /** How much its back and its tail push, from 0 to 1. */
  readonly #push: { back: number; tail: number };

  /** `stiff` is how hard its back is, from 0 to 1. */
  constructor(rest: Rest, stiff: number) {
    this.#rest = rest;
    this.#backLong = Math.max(0.1, at(rest.trunk, rest.trunk.length - 1).z - at(rest.trunk, 0).z);
    this.#long = this.#backLong + rest.tailLong;
    const tail = smooth(TAIL.from, TAIL.to, rest.tailLong / this.#backLong);
    this.#push = { tail, back: (1 - stiff) * mix(0.4, 1, tail) };
  }

  oftenAt(speed: number) {
    return clamp(speed / (OFTEN.lengths * this.#long), OFTEN.least, OFTEN.most);
  }

  /** Bends this pose so much, from 0 to 1, when so many waves have gone by. */
  bend(pose: Pose, waves: number, effort: number, amount: number): Pose {
    const { trunk, middle, tail } = this.#rest;
    const size = mix(SMALL, 1, effort) * amount;
    const neck = at(trunk, trunk.length - 1).z;
    const swing = (behind: number, wide: number) =>
      wide * size * Math.sin(2 * Math.PI * (waves - behind / this.#long));
    const yaws = trunk.slice(1).map((joint, i) => {
      const behind = neck - (joint.z + at(trunk, i).z) / 2;
      // The head goes straight on.
      return swing(behind, SWINGS.rump * this.#push.back * smooth(0, this.#backLong, behind));
    });
    const line = (from: Point, to: Point, yaw: number) =>
      turned(add(to, from, -1), { yaw, pitch: 0 });
    const joints = [...pose.trunk];
    const step = (from: number, to: number) => {
      const way = line(at(pose.trunk, from), at(pose.trunk, to), at(yaws, Math.min(from, to)));
      joints[to] = add(at(joints, from), way);
    };
    for (let i = middle; i < trunk.length - 1; i++) step(i, i + 1);
    for (let i = middle; i > 0; i--) step(i, i - 1);
    let [last, was] = [at(joints, 0), at(pose.trunk, 0)];
    let behind = this.#backLong;
    const swung = pose.tail.map((joint, i) => {
      const wide = mix(SWINGS.root, SWINGS.tip, i / Math.max(1, tail.length - 1));
      const yaw = swing(behind, wide * this.#push.tail);
      last = add(last, line(was, joint, yaw));
      was = joint;
      behind += at(tail, i).long;
      return last;
    });
    return {
      ...pose,
      trunk: joints,
      turns: pose.turns.map((turn, i) => ({ ...turn, yaw: turn.yaw + at(yaws, i) })),
      tail: swung,
    };
  }
}
