import type { Point, Volume } from '../creature/standing.ts';

const mix = (a: number, b: number, share: number) => a + (b - a) * share;
const STEPS = 12;

/** How many metres one part of a body reaches into another. 0 or less means that they are clear of each other. */
export function overlap(a: Volume, b: Volume): number {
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
