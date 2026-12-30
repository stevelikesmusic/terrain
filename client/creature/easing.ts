import type { Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';

/** Differences smaller than this, in metres, can't be seen. */
const TINY = 0.0002;

/**
 * The pieces of a body on their way to a new pose. `pace` is how eagerly they go, for each second. New pieces grow out
 * of the body, and pieces that are gone vanish at once.
 */
export function easeTo(now: Volume[], to: Volume[], seconds: number, pace: number): Volume[] {
  const left = Math.exp(-pace * seconds);
  const before = new Map(named(now));
  let farthest = 0;
  const mix = (from: number, target: number) => {
    const value = target + (from - target) * left;
    farthest = Math.max(farthest, Math.abs(value - target));
    return value;
  };
  const mixed = (from: Point, target: Point): Point => ({
    x: mix(from.x, target.x),
    y: mix(from.y, target.y),
    z: mix(from.z, target.z),
  });
  const eased = named(to).map(([name, target]) => {
    const from = before.get(name) ?? sprout(target, to);
    return {
      ...target,
      from: mixed(from.from, target.from),
      to: mixed(from.to, target.to),
      fromRadius: mix(from.fromRadius, target.fromRadius),
      toRadius: mix(from.toRadius, target.toRadius),
      tall: mix(from.tall, target.tall),
      ...(target.snout === undefined
        ? {}
        : { snout: mix(from.snout ?? target.snout, target.snout) }),
    };
  });
  return farthest < TINY ? to : eased;
}

/** Each piece with a name that stays the same while the body changes, such as `trunk 3` or `4 left shin`. */
function named(volumes: Volume[]): [string, Volume][] {
  const count = new Map<string, number>();
  return volumes.map((volume) => {
    const kind = `${volume.limb ?? ''} ${volume.of}`;
    const n = count.get(kind) ?? 0;
    count.set(kind, n + 1);
    return [`${kind} ${n}`, volume];
  });
}

/** A new piece before it has grown: a point where its leg leaves the body. */
function sprout(piece: Volume, all: Volume[]): Volume {
  const thigh = all.find(({ of, limb }) => of === 'thigh' && limb === piece.limb);
  const at = thigh?.from ?? piece.from;
  return { ...piece, from: at, to: at, fromRadius: 0, toRadius: 0 };
}
