import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import { add, type Point } from '@terrain/shared/movement/point.ts';
import { clamp, damp, wrap } from './numbers.ts';
import { size } from './point.ts';
import { apartBy, at, type Pose, type Rest } from './posing.ts';
import { TO_SPARE } from './round-trunks.ts';

/** How quickly a joint is moved aside, and how gently it comes back, for each second. */
const ASIDE = 60;
const BACK = 5;
/** How fast a joint goes round a trunk to where its body went, in radians a second, and how near to that is enough. */
const ROUND_SPEED = 15;
const NEARLY = 0.3;

/**
 * Keeps a body that lies on the ground out of trunks. It lies along the way it came, and that already goes round them.
 * So only what winds or cuts a corner into one is moved out, by the shortest way.
 */
export class LieRoundTrunks {
  readonly #rest: Rest;
  readonly #radii: number[];
  /** How far each joint is moved aside now, from the neck to the tip of the tail. */
  #moved: { x: number; z: number }[] = [];

  constructor(rest: Rest) {
    this.#rest = rest;
    const back = rest.volumes.filter(({ of }) => of === 'trunk');
    const neck = back.at(-1)?.toRadius ?? 0;
    this.#radii = [...back.map(({ fromRadius }) => fromRadius), neck]
      .reverse()
      .concat(rest.tail.map(({ radius }) => radius));
  }

  /** Which trunk each joint lies against, and on which side of it, as an angle in the world. */
  readonly #beside: ({ name: string; lies: number } | undefined)[] = [];

  /** How far it reaches from its middle, in metres, however it winds. */
  get reach() {
    const { trunk, tailLong } = this.#rest;
    return Math.max(...trunk.map(({ z }) => Math.abs(z))) + tailLong + 1;
  }

  /** Lets a short time pass. The trunks are where a creature sees them that faces this way. */
  bend(pose: Pose, trunks: ReadonlyMap<string, Trunk>, seconds: number, yaw: number): Pose {
    const joints = [...pose.trunk].reverse().concat(pose.tail);
    this.#moved = joints.map((joint, i) => {
      const was = this.#moved[i] ?? { x: 0, z: 0 };
      const goal = this.#aside(i, joint, trunks, { seconds, yaw });
      const eager = Math.hypot(goal.x, goal.z) < Math.hypot(was.x, was.z) ? BACK : ASIDE;
      return { x: damp(was.x, goal.x, eager, seconds), z: damp(was.z, goal.z, eager, seconds) };
    });
    if (this.#moved.every(({ x, z }) => Math.hypot(x, z) < 1e-4)) return pose;
    const goals = joints.map((joint, i) => add(joint, { ...at(this.#moved, i), y: 0 }));
    // Every piece stays as long as it is.
    const spots = [at(goals, 0)];
    for (let i = 1; i < goals.length; i++) {
      const long = size(add(at(joints, i), at(joints, i - 1), -1));
      spots.push(apartBy(long, at(spots, i - 1), { from: at(spots, i - 1), to: at(goals, i) }));
    }
    const necks = pose.trunk.length;
    return { ...pose, trunk: spots.slice(0, necks).reverse(), tail: spots.slice(necks) };
  }
  /** How far a joint has to go to lie beside the trunk that it is in, or that it is still on its way round. */
  #aside(
    joint: number,
    { x, z }: Point,
    trunks: ReadonlyMap<string, Trunk>,
    { seconds, yaw }: { seconds: number; yaw: number },
  ) {
    for (const [name, trunk] of trunks) {
      const clear = trunk.keep + at(this.#radii, joint) + TO_SPARE;
      const [east, south] = [x - trunk.x, z - trunk.z];
      const wished = Math.atan2(east, south) + yaw;
      const last = this.#beside[joint];
      const lies = last?.name === name ? last.lies : wished;
      const left = wrap(wished - lies);
      const isIn = Math.hypot(east, south) < clear;
      if (!isIn && (last?.name !== name || Math.abs(left) < NEARLY)) continue;
      const most = ROUND_SPEED * seconds;
      const goes = lies + clamp(left, -most, most);
      this.#beside[joint] = { name, lies: goes };
      const way = goes - yaw;
      return { x: Math.sin(way) * clear - east, z: Math.cos(way) * clear - south };
    }
    this.#beside[joint] = undefined;
    return { x: 0, z: 0 };
  }
}
