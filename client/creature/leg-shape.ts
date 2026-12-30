import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Fineness } from './fineness.ts';
import { blend } from './paint.ts';
import { cross, dot, minus, mixPoints, size, smoothly, unit } from './point.ts';
import { capped, type Paint, type Ring, type Surface } from './surface.ts';

/** How much wider a leg is where it leaves the body. */
const FLARE = 1.3;

export function drawLeg(
  surface: Surface,
  leg: Volume[],
  trunk: Volume[],
  color: Paint,
  fine: Fineness,
) {
  const [thigh, shin, foot] = (['thigh', 'shin', 'foot'] as const).map((of) =>
    leg.find((one) => one.of === of),
  ) as [Volume, Volume, Volume];
  const steps = fine.leg.along;
  // Around the knee, the leg follows a curve instead of a corner.
  const soft = 0.35;
  const line = (volume: Volume, share: number) => ({
    at: mixPoints(volume.from, volume.to, share),
    radius: volume.fromRadius + (volume.toRadius - volume.fromRadius) * share,
  });
  const [above, below] = [line(thigh, 1 - soft), line(shin, soft)];
  const path: { at: Point; radius: number }[] = [];
  for (let s = 0; s < steps; s++) {
    const share = (s / steps) * (1 - soft);
    const { at, radius } = line(thigh, share);
    path.push({ at, radius: radius * (1 + (FLARE - 1) * (1 - smoothly(share / 0.6))) });
  }
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    path.push({
      at: mixPoints(mixPoints(above.at, thigh.to, t), mixPoints(thigh.to, below.at, t), t),
      radius: above.radius + (below.radius - above.radius) * t,
    });
  }
  for (let s = 1; s <= steps; s++) path.push(line(shin, soft + (s / steps) * (1 - soft)));

  let side: Point = { x: 1, y: 0, z: 0 };
  const rings = path.map(({ at, radius }, i): Ring => {
    const [behind, ahead] = [path[i - 1]?.at ?? at, path[i + 1]?.at ?? at];
    const way = unit(minus(ahead, behind));
    // Carried along from ring to ring, so that the skin never twists.
    const level = add(side, way, -dot(side, way));
    side = size(level) > 1e-6 ? unit(level) : unit(cross({ x: 0, y: 1, z: 0 }, way));
    return { at, radius, side, up: cross(way, side), tall: 1 };
  });
  // Near the body, a leg takes the light as the body does, which hides the seam between them.
  const lastNear = fine.cap + steps;
  const melt = (at: Point, normal: Point, ring: number): Point => {
    if (ring > lastNear) return normal;
    const { away, outward } = nearest(at, trunk);
    const share = smoothly(1 - away / (thigh.fromRadius * 0.9));
    return unit(add(add({ x: 0, y: 0, z: 0 }, normal, 1 - share), outward, share));
  };
  surface.tube(capped(rings, fine.cap), fine.leg.around, () => color, melt);
  drawFoot(surface, foot, blend(color, [0, 0, 0], 0.12), fine);
}

/** A flat, rounded foot. It goes from heel to toe, or from side to side when it is wider than long. */
function drawFoot(
  surface: Surface,
  { from, to, fromRadius, tall }: Volume,
  color: Paint,
  fine: Fineness,
) {
  const line = minus(to, from);
  const way = size(line) > 1e-6 ? unit(line) : { x: 0, y: 0, z: 1 };
  const up = { x: 0, y: 1, z: 0 };
  const ring = { side: unit(cross(up, way)), up, radius: fromRadius, tall };
  const rings = [0, 1].map((share): Ring => ({ ...ring, at: mixPoints(from, to, share) }));
  surface.tube(capped(rings, fine.cap), fine.leg.around, () => color);
}

/**
 * How far a place is outside the body, and which way is out there. Every point near the top of a leg asks this about
 * every piece of the body, in every frame, so it makes no objects on the way.
 */
function nearest({ x, y, z }: Point, trunk: Volume[]) {
  let away = Number.POSITIVE_INFINITY;
  let [outX, outY, outZ, far] = [0, 1, 0, 1];
  for (const { from, to, fromRadius, toRadius } of trunk) {
    const lineX = to.x - from.x;
    const lineY = to.y - from.y;
    const lineZ = to.z - from.z;
    const along = (x - from.x) * lineX + (y - from.y) * lineY + (z - from.z) * lineZ;
    const long = lineX * lineX + lineY * lineY + lineZ * lineZ;
    const share = clamp(along / (long || 1), 0, 1);
    const offX = x - (from.x + lineX * share);
    const offY = y - (from.y + lineY * share);
    const offZ = z - (from.z + lineZ * share);
    const off = Math.sqrt(offX * offX + offY * offY + offZ * offZ);
    const outside = off - (fromRadius + (toRadius - fromRadius) * share);
    if (outside >= away || off === 0) continue;
    away = outside;
    outX = offX;
    outY = offY;
    outZ = offZ;
    far = off;
  }
  return { away, outward: { x: outX / far, y: outY / far, z: outZ / far } };
}
