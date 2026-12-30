import { clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { dot, minus, mixPoints, size } from './point.ts';
import type { Ring } from './surface.ts';

/**
 * The pieces of the body that could be the nearest one to some point of this ring. There are none when all of the ring
 * is further than `reach` from the body. Asking this once for a ring saves asking each of its points about every piece.
 */
export function piecesBy({ at, radius, tall }: Ring, trunk: Volume[], reach: number): Volume[] {
  const wide = radius * Math.max(1, tall);
  const spans = trunk.map((piece) => {
    const { from, to, fromRadius, toRadius } = piece;
    const away = outside(at, piece);
    // Along a piece that gets thinner, the skin comes nearer or goes away faster than the point itself.
    const long = size(minus(to, from));
    const most = wide * (1 + Math.abs(toRadius - fromRadius) / (long || 1)) + TO_SPARE;
    return { piece, least: away - most, most: away + most };
  });
  const nearestMost = Math.min(reach, ...spans.map(({ most }) => most));
  return spans.filter(({ least }) => least <= nearestMost).map(({ piece }) => piece);
}
/** For what is lost in rounding, in metres. */
const TO_SPARE = 1e-4;

/** How far a place is outside one piece of the body. */
function outside(at: Point, { from, to, fromRadius, toRadius }: Volume) {
  const line = minus(to, from);
  const share = clamp(dot(minus(at, from), line) / (dot(line, line) || 1), 0, 1);
  return (
    size(minus(at, mixPoints(from, to, share))) - (fromRadius + (toRadius - fromRadius) * share)
  );
}

/**
 * How far a place is outside the body, and which way is out there. Every point near the top of a leg asks this in
 * every frame, so it makes no objects on the way.
 */
export function nearest({ x, y, z }: Point, trunk: Volume[]) {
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
