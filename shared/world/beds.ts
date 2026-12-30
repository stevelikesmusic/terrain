import map from './valley.json' with { type: 'json' };
import { some } from './valley.ts';

interface Point {
  x: number;
  z: number;
}

// Only sums and square roots, which give the same answer on every device.
/** Metres from a place to the nearest point of a line through these. */
function awayFrom(x: number, z: number, line: readonly Point[]): number {
  return Math.min(
    ...line.slice(1).map((b, i) => {
      const a = line[i] as Point;
      const [east, south] = [b.x - a.x, b.z - a.z];
      const along = ((x - a.x) * east + (z - a.z) * south) / (east * east + south * south);
      const share = Math.min(1, Math.max(0, along));
      return Math.sqrt((x - a.x - east * share) ** 2 + (z - a.z - south * share) ** 2);
    }),
  );
}

/**
 * Whether the bed of the river, the stream or a pond comes within this many metres of a place. Water lies nowhere
 * else, so where none does, the ground is dry all round.
 */
export function bedWithin(x: number, z: number, reach: number): boolean {
  const { river, stream, ponds } = map;
  return (
    some(river.halfWidth + reach - awayFrom(x, z, river.course)) ||
    some(stream.halfWidth + reach - awayFrom(x, z, stream.points)) ||
    ponds.some((pond) => some((pond.radius + reach) ** 2 - (x - pond.x) ** 2 - (z - pond.z) ** 2))
  );
}
