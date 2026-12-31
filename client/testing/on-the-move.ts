import type { Age } from '@terrain/shared/biology/age.ts';
import { paceOf } from '@terrain/shared/biology/pace.ts';
import { swimmingOf } from '@terrain/shared/biology/swimming.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import { tuning } from '@terrain/shared/testing/bodies.ts';
import { Vector3 } from 'three/webgpu';
import { atAge } from '../creature/at-age.ts';
import { floorOf, type WaterAt } from '../creature/floor.ts';
import { minus } from '../creature/point.ts';
import { quickStanding } from '../creature/standing.ts';
import { standingAtAge } from '../creature/standing-at-age.ts';
import { type GroundAt, Stroll } from '../creature/strolling.ts';

/** A foot, in the world. */
export interface SeenFoot {
  x: number;
  z: number;
  /** Of the sole, above the ground below it. */
  up: number;
  end: 'rear' | 'front' | 'between';
  side: 'left' | 'right';
}

/** A leg as its own body sees it: from its hip, in metres out to its own side, up, and ahead. */
export interface SeenLeg {
  out: number;
  up: number;
  ahead: number;
  end: SeenFoot['end'];
  side: SeenFoot['side'];
}

export interface SeenBody {
  feet: SeenFoot[];
  /** All its pieces, in its own space. */
  volumes: readonly Volume[];
  /** In the same order as the feet. */
  legs: SeenLeg[];
  /** From the rump to the neck. */
  back: Vector3[];
  /** From the root to the tip. */
  tail: Vector3[];
  head: Vector3;
  /** The lowest point of its back above the ground. */
  clear: number;
}

/** A foot this near to the ground is on it, in metres. */
export const DOWN = 0.002;

/** A body that goes at its own pace, moved as the server would, and what is seen of it in every frame. */
export function onTheMove(
  design: Design,
  {
    frame = 1 / 60,
    groundAt = () => ({ height: 0 }),
    waterAt,
    from = { x: 0, z: 0, heading: 0 },
    age,
  }: { frame?: number; groundAt?: GroundAt; waterAt?: WaterAt; from?: Place; age?: Age } = {},
) {
  const standing = age ? standingAtAge(design, age) : quickStanding(design);
  const stroll = new Stroll(standing, { random: () => 0.8 });
  // The ground in most tests is not that of the valley, so they do without its water too.
  const grown = paceOf(design, tuning);
  const swims = swimmingOf(design, tuning);
  const share = age?.pace ?? 1;
  const pace = {
    ...grown,
    walkMetresPerSecond: grown.walkMetresPerSecond * share,
    runMetresPerSecond: grown.runMetresPerSecond * share,
    ...(waterAt && { swimming: { ...swims, metresPerSecond: swims.metresPerSecond * share } }),
  };
  const floor = floorOf(age ? atAge(design, age) : design, groundAt, waterAt);
  let place = from;
  const ends = standing.legs.map(({ hip }) => hip.z);
  const endOf = (z: number) => {
    if (z === Math.min(...ends)) return 'rear';
    return z === Math.max(...ends) ? 'front' : 'between';
  };

  const look = (): SeenBody => {
    const inWorld = ({ x, y, z }: Volume['from']) =>
      new Vector3(x, y, z).applyQuaternion(stroll.turn).add(stroll.at);
    const all = (kind: Volume['of']) => stroll.volumes.filter(({ of }) => of === kind);
    const joints = (kind: Volume['of']) => {
      const pieces = all(kind);
      return pieces
        .slice(0, 1)
        .map(({ from }) => inWorld(from))
        .concat(pieces.map(({ to }) => inWorld(to)));
    };
    const above = (at: Volume['from'], radius: number) => {
      const { x, y, z } = inWorld(at);
      return y - radius - groundAt(x, z).height;
    };
    return {
      feet: all('foot').map(({ from, fromRadius, tall }, i) => {
        const leg = standing.legs[i] as (typeof standing.legs)[number];
        const { x, z } = inWorld(from);
        return { x, z, up: above(from, fromRadius * tall), end: endOf(leg.hip.z), side: leg.side };
      }),
      volumes: stroll.volumes,
      legs: all('thigh').map(({ from }, i) => {
        const leg = standing.legs[i] as (typeof standing.legs)[number];
        const { x, y, z } = minus((all('shin')[i] as Volume).to, from);
        const out = leg.side === 'left' ? x : -x;
        return { out, up: y, ahead: z, end: endOf(leg.hip.z), side: leg.side };
      }),
      back: joints('trunk'),
      tail: joints('tail'),
      head: inWorld((all('head')[0] as Volume).from),
      clear: Math.min(...all('trunk').map((one) => above(one.from, one.fromRadius * one.tall))),
    };
  };

  stroll.go(frame, place, floor);
  return {
    pace,
    /** Pushed this way, or not at all. */
    go: (seconds: number, heading?: number, run = false): SeenBody[] =>
      Array.from({ length: Math.round(seconds / frame) }, () => {
        const [x, z] = heading === undefined ? [0, 0] : [Math.sin(heading), Math.cos(heading)];
        place = walk(place, { x, z, run }, pace, frame);
        stroll.go(frame, place, floor);
        return look();
      }),
  };
}

/** In which frames each foot comes down. */
export function landings(seen: SeenBody[]): number[][] {
  return (seen[0] as SeenBody).feet.map((_, n) => {
    const isDown = seen.map(({ feet }) => (feet[n] as SeenFoot).up < DOWN);
    return isDown.flatMap((down, i) => (down && isDown[i - 1] === false ? [i] : []));
  });
}

/** How far each foot moves over the ground from frame to frame, for every time that it is down in both, in metres. */
export function slides(seen: SeenBody[]): number[] {
  return seen.slice(1).flatMap(({ feet }, i) =>
    feet.flatMap(({ x, z, up }, n) => {
      const before = seen[i]?.feet[n] as SeenFoot;
      return up < DOWN && before.up < DOWN ? [Math.hypot(x - before.x, z - before.z)] : [];
    }),
  );
}
