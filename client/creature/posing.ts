import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';

/** How a piece is turned from how it is at rest: to its left, and with its front up. */
export interface Turn {
  yaw: number;
  pitch: number;
}

/** Where the joints of a body are, in the creature's own space: looking along +z, with the ground under it at 0. */
export interface Pose {
  /** From the rump to the neck. */
  trunk: Point[];
  /** How each piece between two of those is turned. */
  turns: Turn[];
  head: Turn;
  /** From the root to the tip, without the root itself. */
  tail: Point[];
}

/** A body at rest without its legs, as joints that can be moved. */
export interface Rest {
  volumes: Volume[];
  trunk: Point[];
  /** How far the skin reaches below each of those. */
  thick: number[];
  /** The joint nearest to its weight. Everything bends from here. */
  middle: number;
  /** From the neck to the front of the head, in metres. */
  headLong: number;
  headRadius: number;
  /** How far it reaches below the neck. */
  headThick: number;
  tail: { long: number; along: number; drops: number; radius: number }[];
  tailLong: number;
  widest: number;
}

export function restOf(volumes: Volume[]): Rest {
  const back = volumes.filter(({ of }) => of === 'trunk');
  const trunk = [(back[0] as Volume).from, ...back.map(({ to }) => to)];
  const thick = trunk.map((_, i) => {
    const [behind, ahead] = [back[i - 1], back[i]];
    return Math.max(
      behind ? behind.toRadius * behind.tall : 0,
      ahead ? ahead.fromRadius * ahead.tall : 0,
    );
  });
  const head = volumes.find(({ of }) => of === 'head') as Volume;
  const tail = volumes
    .filter(({ of }) => of === 'tail')
    .map(({ from, to, toRadius }) => ({
      long: Math.hypot(to.y - from.y, to.z - from.z),
      along: from.z - to.z,
      drops: Math.atan2(from.y - to.y, from.z - to.z),
      radius: toRadius,
    }));
  const isNearer = (a: Point, b: Point) => Math.abs(a.z) < Math.abs(b.z);
  return {
    volumes,
    trunk,
    thick,
    middle: trunk.reduce((best, joint, i) => (isNearer(joint, at(trunk, best)) ? i : best), 0),
    headLong: head.to.z - head.from.z,
    headRadius: head.fromRadius,
    headThick: head.fromRadius * head.tall,
    tail,
    tailLong: tail.reduce((sum, { long }) => sum + long, 0),
    widest: Math.max(...back.map(({ fromRadius }) => fromRadius)),
  };
}

/** The next joint of a body after this one, on the same line as it was, but exactly this far away. */
export function apartBy(long: number, from: Point, was: { from: Point; to: Point }): Point {
  const line = add(was.to, was.from, -1);
  return add(from, line, long / (Math.hypot(line.x, line.y, line.z) || 1));
}

/** One of a list that is known to be there. */
export const at = <T>(list: readonly T[], i: number) => list[i] as T;

export function turned({ x, y, z }: Point, { yaw, pitch }: Turn): Point {
  const [sinPitch, cosPitch] = [Math.sin(pitch), Math.cos(pitch)];
  const [sinYaw, cosYaw] = [Math.sin(yaw), Math.cos(yaw)];
  const ahead = z * cosPitch - y * sinPitch;
  return {
    x: x * cosYaw + ahead * sinYaw,
    y: y * cosPitch + z * sinPitch,
    z: ahead * cosYaw - x * sinYaw,
  };
}

/** Where a place on the resting body goes when the piece of the trunk that it sits on moves. */
export function carried(
  place: Point,
  piece: number,
  rest: Rest,
  pose: Pick<Pose, 'trunk' | 'turns'>,
): Point {
  const from = at(rest.trunk, piece);
  return add(at(pose.trunk, piece), turned(add(place, from, -1), at(pose.turns, piece)));
}

/** The piece of the trunk that is nearest to this place on the resting body. */
export function pieceAt(place: Point, { trunk }: Rest): number {
  let [best, least] = [0, Number.POSITIVE_INFINITY];
  for (let i = 0; i < trunk.length - 1; i++) {
    const [from, to] = [at(trunk, i), at(trunk, i + 1)];
    const line = add(to, from, -1);
    const off = add(place, from, -1);
    const long = line.y ** 2 + line.z ** 2 || 1;
    const share = Math.min(1, Math.max(0, (off.y * line.y + off.z * line.z) / long));
    const away = Math.hypot(off.y - line.y * share, off.z - line.z * share);
    if (away < least) [best, least] = [i, away];
  }
  return best;
}

/**
 * The pieces of a body in this pose, in the same order as at rest. `under` is how high the ground is, and `breath` how
 * much wider the breath makes its chest, as a share.
 */
export function posed(
  rest: Rest,
  pose: Pose,
  under: (x: number, z: number) => number,
  breath: number,
): Volume[] {
  const onGround = (point: Point) => ({ ...point, y: point.y + under(point.x, point.z) });
  const trunk = pose.trunk.map(onGround);
  const rump = at(trunk, 0);
  const tail = [rump, ...pose.tail.map(onGround)];
  const neck = at(trunk, trunk.length - 1);
  const filled = (joint: number) => 1 + breath * Math.sin((Math.PI * joint) / (trunk.length - 1));
  let [back, behind] = [0, 0];
  return rest.volumes.map((one) => {
    if (one.of === 'head')
      return {
        ...one,
        from: neck,
        to: add(neck, turned({ x: 0, y: 0, z: rest.headLong }, pose.head)),
      };
    if (one.of === 'tail') {
      behind++;
      return { ...one, from: at(tail, behind - 1), to: at(tail, behind) };
    }
    back++;
    return {
      ...one,
      from: at(trunk, back - 1),
      to: at(trunk, back),
      fromRadius: one.fromRadius * filled(back - 1),
      toRadius: one.toRadius * filled(back),
    };
  });
}
