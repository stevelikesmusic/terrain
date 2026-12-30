import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Fineness } from './fineness.ts';
import { blend } from './paint.ts';
import { nearest, piecesBy } from './near-body.ts';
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
  const reach = thigh.fromRadius * 0.9;
  const all = capped(rings, fine.cap);
  const beside = all.slice(0, lastNear + 1).map((ring) => piecesBy(ring, trunk, reach));
  const melt = (at: Point, normal: Point, ring: number): Point => {
    const pieces = beside[ring] as Volume[];
    if (pieces.length === 0) return normal;
    const { away, outward } = nearest(at, pieces);
    const share = smoothly(1 - away / reach);
    return unit(add(add({ x: 0, y: 0, z: 0 }, normal, 1 - share), outward, share));
  };
  surface.tube(all, fine.leg.around, { all: color }, melt, lastNear + 1);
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
  surface.tube(capped(rings, fine.cap), fine.leg.around, { all: color });
}
