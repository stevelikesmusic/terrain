import type { Point } from './point.ts';
import type { Volume } from './standing.ts';

const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const STEPS = 12;

/** How many metres one part of a body reaches into another. 0 or less means that they are clear of each other. */
export function overlap(a: Volume, b: Volume): number {
  const farApart = roughly(a, b);
  // Most parts are nowhere near each other, and need no closer look.
  if (farApart > 0) return -farApart;
  let deepest = Number.NEGATIVE_INFINITY;
  for (let i = 0; i <= STEPS; i++) {
    const share = i / STEPS;
    const center = {
      x: mix(a.from.x, a.to.x, share),
      y: mix(a.from.y, a.to.y, share),
      z: mix(a.from.z, a.to.z, share),
    };
    const radius = mix(a.fromRadius, a.toRadius, share);
    deepest = Math.max(deepest, reachInto(center, radius * Math.min(1, a.tall), b));
  }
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

/** How far a ball reaches into a volume, which may be taller or flatter than it is wide. */
function reachInto(
  center: Point,
  radius: number,
  { from, to, fromRadius, toRadius, tall }: Volume,
) {
  const along = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const away = { x: center.x - from.x, y: center.y - from.y, z: center.z - from.z };
  const length = Math.hypot(along.x, along.y, along.z) || 1e-9;
  const dot = (away.x * along.x + away.y * along.y + away.z * along.z) / length ** 2;
  const share = Math.max(0, Math.min(1, dot));
  const wide = mix(fromRadius, toRadius, share);
  const off = Math.hypot(
    away.x - along.x * share,
    (away.y - along.y * share) / tall,
    (away.z - along.z * share) / tall,
  );
  const direct = Math.hypot(
    away.x - along.x * share,
    away.y - along.y * share,
    away.z - along.z * share,
  );
  // Measured along the line from the middle of the volume to the ball.
  const surface = off === 0 ? wide * Math.min(1, tall) : (direct / off) * wide;
  return surface + radius - direct;
}
