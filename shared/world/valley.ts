import map from './valley.json' with { type: 'json' };

export type Zone = 'deep water' | 'riverbank' | 'forest floor' | 'ridge';

export interface Ground {
  /** Metres above the river. */
  height: number;
  /** Metres it rises for each metre east, and for each metre south. */
  slope: { x: number; z: number };
}

export interface Water {
  /** Height of the surface. */
  level: number;
  depth: number;
}

/*
 * The valley is worked out from its map file with adding, multiplying, dividing and square roots only. Those
 * give the same answer on every device, and sines and powers need not.
 */

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) * clamp(x) * (3 - 2 * clamp(x));
const mix = (a: number, b: number, share: number) => a + (b - a) * share;

interface Point {
  x: number;
  z: number;
}

/** How far a place is from a line through some points, and how far along which piece of it is nearest. */
function nearest(x: number, z: number, line: readonly Point[]) {
  let best = { squared: Number.POSITIVE_INFINITY, piece: 0, share: 0 };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1] as Point;
    const b = line[i] as Point;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const share = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    const squared = (x - a.x - dx * share) ** 2 + (z - a.z - dz * share) ** 2;
    if (squared < best.squared) best = { squared, piece: i, share };
  }
  return { away: Math.sqrt(best.squared), piece: best.piece, share: best.share };
}

function riseAt(x: number): number {
  const { rise } = map;
  const next = rise.findIndex((r) => r.x >= x);
  const b = rise[next < 0 ? rise.length - 1 : next] as (typeof rise)[number];
  const a = rise[Math.max(0, next - 1)] as (typeof rise)[number];
  return b.x === a.x ? b.height : mix(a.height, b.height, smooth((x - a.x) / (b.x - a.x)));
}

/** A number from 0 to 1 that looks random and is the same for the same corner every time. */
function chance(x: number, z: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

/** Gentle lumps about `size` metres across, from -1 to 1. */
function lumps(x: number, z: number, size: number): number {
  const [u, w] = [x / size, z / size];
  const [i, k] = [Math.floor(u), Math.floor(w)];
  const [s, t] = [smooth(u - i), smooth(w - k)];
  const north = mix(chance(i, k), chance(i + 1, k), s);
  const south = mix(chance(i, k + 1), chance(i + 1, k + 1), s);
  return mix(north, south, t) * 2 - 1;
}

/** The hills before any water is cut into them. Higher ground is lumpier. */
function hills(x: number, z: number): number {
  // Smooth beside the stream, so that it runs along the slope and not through a gorge.
  const calm = smooth((nearest(x, z, map.stream.points).away - map.stream.halfWidth) / 45);
  // Away from it the contours wander as they run north and south.
  const rise = riseAt(x + calm * (17 * lumps(0, z, 90) + 4 * lumps(x, z, 40)));
  const rough = 0.5 + (rise / 70) * 1.8;
  return rise + calm * rough * (lumps(x, z, 45) + 0.25 * lumps(x, z, 13));
}

/** A bed below `level` near the middle, then a bank that returns to the hills. */
function carved(
  ground: number,
  away: number,
  {
    halfWidth,
    depth,
    bank,
    level,
  }: { halfWidth: number; depth: number; bank: number; level: number },
): number {
  if (away < halfWidth) return level - depth * (1 - (away / halfWidth) ** 2) - 0.02;
  return mix(level + 0.15, ground, smooth((away - halfWidth) / bank));
}

/** The hills with the river cut into them. */
function riverCut(x: number, z: number, ground = hills(x, z)): number {
  const { river } = map;
  const away = nearest(x, z, river.course).away;
  return away < river.halfWidth + river.bank
    ? carved(ground, away, { ...river, level: 0 })
    : ground;
}

/**
 * The stream in short pieces, each end a little below the ground there and never above the one before, so that it
 * only runs downhill. It ends level with the river.
 */
const PIECES = 8;
const course: (Point & { level: number })[] = [];
for (const [i, to] of map.stream.points.entries()) {
  const from = map.stream.points[i - 1];
  for (let n = from ? 1 : PIECES; n <= PIECES; n++) {
    const x = from ? mix(from.x, to.x, n / PIECES) : to.x;
    const z = from ? mix(from.z, to.z, n / PIECES) : to.z;
    const above = course.at(-1)?.level ?? Number.POSITIVE_INFINITY;
    course.push({ x, z, level: Math.max(0, Math.min(above, riverCut(x, z) - 0.5)) });
  }
}
(course.at(-1) as (typeof course)[number]).level = 0;

/** The level the stream has beside the nearest part of its course. */
function streamAt(x: number, z: number) {
  const { away, piece, share } = nearest(x, z, course);
  const from = course[piece - 1] as (typeof course)[number];
  return { away, level: mix(from.level, (course[piece] as typeof from).level, share) };
}

/** The level of the river, stream or pond whose bed is here, if any. The river is at 0. */
function surfaceAt(x: number, z: number): number | undefined {
  const { river, stream, ponds } = map;
  if (nearest(x, z, river.course).away <= river.halfWidth) return 0;
  for (const pond of ponds)
    if ((x - pond.x) ** 2 + (z - pond.z) ** 2 <= pond.radius ** 2) return pondLevel(pond);
  const { away, level } = streamAt(x, z);
  return away <= stream.halfWidth ? level : undefined;
}

const POND_BANK = 20;
const pondLevel = ({ x, z }: Point) => hills(x, z) - 0.6;

function shaped(x: number, z: number): number {
  const { river, pool, stream, ponds } = map;
  let ground = hills(x, z);

  for (const pond of ponds) {
    const away = Math.sqrt((x - pond.x) ** 2 + (z - pond.z) ** 2);
    if (away < pond.radius + POND_BANK)
      ground = carved(ground, away, {
        halfWidth: pond.radius,
        depth: 1.2,
        bank: POND_BANK,
        level: pondLevel(pond),
      });
  }
  ground = riverCut(x, z, ground);
  const fromRiver = nearest(x, z, river.course).away;
  // The stream is cut after the river's banks, and never into its bed.
  const flow = streamAt(x, z);
  if (fromRiver > river.halfWidth && flow.away < stream.halfWidth + stream.bank)
    ground = carved(ground, flow.away, { ...stream, level: flow.level });
  if (fromRiver < river.halfWidth) {
    const fromPool = Math.sqrt((x - pool.x) ** 2 + (z - pool.z) ** 2);
    ground -=
      pool.depth * smooth(1 - fromPool / pool.radius) * smooth(1 - fromRiver / river.halfWidth);
  }
  return ground;
}

/** One height for each whole metre, row by row from the north-west corner. */
const side = map.half * 2 + 1;
const heights = new Float32Array(side * side);
for (let row = 0; row < side; row++)
  for (let column = 0; column < side; column++)
    heights[row * side + column] = shaped(column - map.half, row - map.half);

const heightOf = (column: number, row: number) => heights[row * side + column] as number;

/** Each square of the map is two triangles, split from its north-east corner to its south-west one. */
function groundAt(x: number, z: number): Ground {
  const [u, w] = [x, z].map((p) => Math.min(side - 1, Math.max(0, p + map.half))) as [
    number,
    number,
  ];
  const [column, row] = [u, w].map((p) => Math.min(side - 2, Math.floor(p))) as [number, number];
  const [s, t] = [u - column, w - row];
  const northEast = heightOf(column + 1, row);
  const southWest = heightOf(column, row + 1);
  if (s + t <= 1) {
    const corner = heightOf(column, row);
    const slope = { x: northEast - corner, z: southWest - corner };
    return { height: corner + slope.x * s + slope.z * t, slope };
  }
  const corner = heightOf(column + 1, row + 1);
  const slope = { x: corner - southWest, z: corner - northEast };
  return { height: corner - slope.x * (1 - s) - slope.z * (1 - t), slope };
}

function waterAt(x: number, z: number): Water | undefined {
  const level = surfaceAt(x, z);
  if (level === undefined) return undefined;
  const depth = level - groundAt(x, z).height;
  return depth > 0 ? { level, depth } : undefined;
}

function zoneAt(x: number, z: number): Zone {
  if ((waterAt(x, z)?.depth ?? 0) >= map.deepFrom) return 'deep water';
  const { river } = map;
  if (nearest(x, z, river.course).away <= river.halfWidth + map.riverbankWithin) return 'riverbank';
  return groundAt(x, z).height >= map.ridgeFrom ? 'ridge' : 'forest floor';
}

/** The one map that the server and every device share. */
export const valley = {
  version: map.version,
  /** Metres from the middle to each edge. x runs east and z south. */
  half: map.half,
  heights,
  /** The stream from its spring to the river. */
  stream: { points: course },
  groundAt,
  waterAt,
  zoneAt,
};
