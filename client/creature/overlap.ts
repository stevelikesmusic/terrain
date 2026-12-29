import type { Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';

/** A limb may reach this many metres into another part before it looks wrong. */
const MOST_OVERLAP = 0.02;

/** Every piece of a leg that reaches too far into the body or into another leg. */
export function touching(volumes: Volume[]): Volume[] {
  return volumes.filter((one) => volumes.some((other) => legOverlap(one, other) > MOST_OVERLAP));
}

/** How much of a thigh, from the hip, is still part of the body. */
const HIP_SHARE = 0.4;

/** Like `overlap`, for a piece of a leg and anything it should keep clear of. It may join its own body and leg. */
export function legOverlap(piece: Volume, other: Volume): number {
  const mayTouch =
    piece.limb === undefined ||
    piece.limb === other.limb ||
    (piece.of === 'thigh' && other.limb === undefined);
  if (mayTouch) return Number.NEGATIVE_INFINITY;
  const areThighs = piece.of === 'thigh' && other.of === 'thigh';
  return areThighs ? overlap(belowHip(piece), belowHip(other)) : overlap(piece, other);
}

function belowHip(thigh: Volume): Volume {
  const { from, to, fromRadius, toRadius } = thigh;
  return {
    ...thigh,
    from: {
      x: mix(from.x, to.x, HIP_SHARE),
      y: mix(from.y, to.y, HIP_SHARE),
      z: mix(from.z, to.z, HIP_SHARE),
    },
    fromRadius: mix(fromRadius, toRadius, HIP_SHARE),
  };
}

const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const STEPS = 8;

/** How many metres one part of a body reaches into another. 0 or less means that they are clear of each other. */
export function overlap(a: Volume, b: Volume): number {
  const farApart = roughly(a, b);
  // Most parts are nowhere near each other, and need no closer look.
  if (farApart > 0) return -farApart;
  // Thick ends can be closer than the middle lines are, so look in more places than where those are closest.
  let deepest = reachAt(a, closestShare(a, b), b);
  for (let i = 0; i <= STEPS; i++) deepest = Math.max(deepest, reachAt(a, i / STEPS, b));
  return deepest;
}

/** The least that can be between two parts, as if each were a ball around the whole of it. */
function roughly(a: Volume, b: Volume) {
  const x = a.from.x + a.to.x - b.from.x - b.to.x;
  const y = a.from.y + a.to.y - b.from.y - b.to.y;
  const z = a.from.z + a.to.z - b.from.z - b.to.z;
  return Math.sqrt(x * x + y * y + z * z) / 2 - around(a) - around(b);
}

function around({ from, to, fromRadius, toRadius, tall }: Volume) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const z = to.z - from.z;
  return Math.sqrt(x * x + y * y + z * z) / 2 + Math.max(fromRadius, toRadius) * Math.max(1, tall);
}

/** How far the place at this share of the way along `a` reaches into `b`. */
function reachAt(a: Volume, share: number, b: Volume): number {
  const x = mix(a.from.x, a.to.x, share);
  const y = mix(a.from.y, a.to.y, share);
  const z = mix(a.from.z, a.to.z, share);
  const there = shareNearest(b, x, y, z);
  const away = {
    x: x - mix(b.from.x, b.to.x, there),
    y: y - mix(b.from.y, b.to.y, there),
    z: z - mix(b.from.z, b.to.z, there),
  };
  const apart = Math.sqrt(away.x * away.x + away.y * away.y + away.z * away.z);
  return extent(a, share, away, apart) + extent(b, there, away, apart) - apart;
}

/** The share of the way along a volume that is nearest to a point. */
function shareNearest({ from, to }: Volume, x: number, y: number, z: number) {
  const [lx, ly, lz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const length = lx * lx + ly * ly + lz * lz;
  if (length === 0) return 0;
  const dot = (x - from.x) * lx + (y - from.y) * ly + (z - from.z) * lz;
  return Math.max(0, Math.min(1, dot / length));
}

/** The share of the way along `a` where its middle line comes closest to that of `b`. */
function closestShare(a: Volume, b: Volume) {
  let share = 0.5;
  // Going back and forth between the two lines closes in on the place where they are closest.
  for (let i = 0; i < 6; i++) {
    const there = shareNearest(b, ...pointOf(a, share));
    share = shareNearest(a, ...pointOf(b, there));
  }
  return share;
}

const pointOf = ({ from, to }: Volume, share: number): [number, number, number] => [
  mix(from.x, to.x, share),
  mix(from.y, to.y, share),
  mix(from.z, to.z, share),
];

/** How far a volume reaches from its middle line in a direction. One that is not round lies level from side to side. */
function extent(
  { from, to, fromRadius, toRadius, tall }: Volume,
  share: number,
  way: Point,
  size: number,
) {
  const radius = mix(fromRadius, toRadius, share);
  if (tall === 1) return radius;
  if (size === 0) return radius * Math.min(1, tall);
  // One that goes from side to side, such as a wide foot, has its height straight up.
  const sideways = to.y === from.y && to.z === from.z;
  const [ly, lz] = sideways ? [0, 1] : [to.y - from.y, to.z - from.z];
  // How much of the direction is along the height of the volume, which is at right angles to its length.
  const height = (way.y * lz - way.z * ly) / (size * Math.hypot(ly, lz));
  return radius * Math.sqrt(1 + height * height * (tall * tall - 1));
}
