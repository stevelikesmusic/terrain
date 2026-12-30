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

/** Whether there is any of it. Asked this way, an edge has only one reading. */
export const some = (amount: number) => Math.max(0, amount) > 0;

/** How far a place is from the straight run between two points, squared, and how far along it is nearest. */
function fromRun(x: number, z: number, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const share = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
  return { squared: (x - a.x - dx * share) ** 2 + (z - a.z - dz * share) ** 2, share };
}

/** How far a place is from a line through some points. */
function awayFrom(x: number, z: number, line: readonly Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  line.reduce((a, b) => {
    best = Math.min(best, fromRun(x, z, a, b).squared);
    return b;
  });
  return Math.sqrt(best);
}

/** Level beyond the first and last of its points, and easing from each to the next. */
function riseAt(x: number): number {
  const { rise } = map;
  return rise.slice(1).reduce(
    (height, b, i) => {
      const a = rise[i] as typeof b;
      return height + (b.height - a.height) * smooth((x - a.x) / (b.x - a.x));
    },
    (rise[0] as (typeof rise)[number]).height,
  );
}

/** A number from 0 to 1 that looks random and is the same for the same corner every time. */
export function chance(x: number, z: number): number {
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
  const calm = smooth((awayFrom(x, z, map.stream.points) - map.stream.halfWidth) / 45);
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

/** The hills with the river cut into them. Beyond its banks, carving leaves them as they were. */
function riverCut(x: number, z: number, ground = hills(x, z)): number {
  const { river } = map;
  return carved(ground, awayFrom(x, z, river.course), { ...river, level: 0 });
}

/**
 * The stream in short pieces, each end a little below the ground there and never above the one before, so that it
 * only runs downhill. It ends level with the river.
 */
const PIECES = 8;
type Course = (Point & { level: number })[];

function streamCourse(): Course {
  const course: Course = [];
  let lowest = Number.POSITIVE_INFINITY;
  for (const [i, to] of map.stream.points.entries()) {
    const from = map.stream.points[i - 1];
    for (let n = from ? 1 : PIECES; n <= PIECES; n++) {
      const x = from ? mix(from.x, to.x, n / PIECES) : to.x;
      const z = from ? mix(from.z, to.z, n / PIECES) : to.z;
      lowest = Math.min(lowest, riverCut(x, z) - 0.5);
      course.push({ x, z, level: Math.max(0, lowest) });
    }
  }
  (course.at(-1) as Course[number]).level = 0;
  return course;
}

/** Each pond lies a little below the ground at its middle. */
const pondLevels = () =>
  map.ponds.map((pond) => ({ ...pond, level: hills(pond.x, pond.z) - map.pond.below }));

/** What has to be known about the water before the ground can be shaped round it. */
interface Waters {
  course: Course;
  ponds: ReturnType<typeof pondLevels>;
}

/** The level of the stream this many short pieces down from its spring. */
function levelAlong(course: Course, along: number): number {
  const last = Math.min(course.length - 2, Math.floor(along));
  const from = course[last] as Course[number];
  return mix(from.level, (course[last + 1] as Course[number]).level, along - last);
}

/**
 * How far the stream is, and the level it has here. Its short pieces lie along the straight runs between the
 * map's points, and every run has its say, the nearer the far louder, so the surface has no step where one run
 * becomes nearer than another at a bend.
 */
function streamAt(x: number, z: number, course: Course) {
  let nearest = Number.POSITIVE_INFINITY;
  let levels = 0;
  let weights = 0;
  map.stream.points.slice(1).forEach((b, i) => {
    const { squared, share } = fromRun(x, z, map.stream.points[i] as typeof b, b);
    const weight = 1 / (squared * squared + 0.01);
    nearest = Math.min(nearest, squared);
    levels += weight * levelAlong(course, (i + share) * PIECES);
    weights += weight;
  });
  return { away: Math.sqrt(nearest), level: levels / weights };
}

/** The level of the river, stream or pond whose bed is here, if any. The river is at 0. */
function surfaceAt(x: number, z: number, { course, ponds }: Waters): number | undefined {
  const { river, stream } = map;
  if (some(river.halfWidth - awayFrom(x, z, river.course))) return 0;
  for (const pond of ponds)
    if (some(pond.radius ** 2 - (x - pond.x) ** 2 - (z - pond.z) ** 2)) return pond.level;
  const { away, level } = streamAt(x, z, course);
  return some(stream.halfWidth - away) ? level : undefined;
}

/**
 * Whether the bed of the river, the stream or a pond comes within this many metres of a place. Water lies nowhere
 * else, so where none does, the ground is dry all round.
 */
function bedWithin(x: number, z: number, reach: number): boolean {
  const { river, stream } = map;
  return (
    some(river.halfWidth + reach - awayFrom(x, z, river.course)) ||
    some(stream.halfWidth + reach - awayFrom(x, z, stream.points)) ||
    map.ponds.some((pond) =>
      some((pond.radius + reach) ** 2 - (x - pond.x) ** 2 - (z - pond.z) ** 2),
    )
  );
}

function shaped(x: number, z: number, { course, ponds }: Waters): number {
  const { river, pool, stream } = map;
  let ground = hills(x, z);

  for (const pond of ponds) {
    const away = Math.sqrt((x - pond.x) ** 2 + (z - pond.z) ** 2);
    ground = carved(ground, away, {
      halfWidth: pond.radius,
      depth: map.pond.depth,
      bank: map.pond.bank,
      level: pond.level,
    });
  }
  ground = riverCut(x, z, ground);
  const fromRiver = awayFrom(x, z, river.course);
  // The stream is cut after the river's banks, and never into its bed.
  const flow = streamAt(x, z, course);
  if (!some(river.halfWidth - fromRiver))
    ground = carved(ground, flow.away, { ...stream, level: flow.level });
  const fromPool = Math.sqrt((x - pool.x) ** 2 + (z - pool.z) ** 2);
  const inRiver = smooth(1 - fromRiver / river.halfWidth);
  return ground - pool.depth * smooth(1 - fromPool / pool.radius) * inRiver;
}

const { spacing } = map;
/** Points along one edge of the grid. */
const side = (map.half * 2) / spacing + 1;

/** Each height of the grid is worked out when it is first wanted, which keeps each check of the rules small. */
export function buildValley() {
  const waters: Waters = { course: streamCourse(), ponds: pondLevels() };
  const known: number[] = [];
  /** One height at each point of a square grid, row by row from the north-west corner. */
  const heightAt = (i: number): number => {
    known[i] ??= Math.fround(
      shaped((i % side) * spacing - map.half, Math.floor(i / side) * spacing - map.half, waters),
    );
    return known[i];
  };
  const heightOf = (column: number, row: number) => heightAt(row * side + column);

  /** Each square of the grid is two triangles, split from its north-east corner to its south-west one. */
  function groundAt(x: number, z: number): Ground {
    const [u, w] = [x, z].map((p) => Math.min(side - 1, Math.max(0, (p + map.half) / spacing))) as [
      number,
      number,
    ];
    const [column, row] = [u, w].map((p) => Math.min(side - 2, Math.floor(p))) as [number, number];
    const [s, t] = [u - column, w - row];
    const northEast = heightOf(column + 1, row);
    const southWest = heightOf(column, row + 1);
    const upper = s + t <= 1;
    const corner = upper ? heightOf(column, row) : heightOf(column + 1, row + 1);
    const east = upper ? northEast - corner : corner - southWest;
    const south = upper ? southWest - corner : corner - northEast;
    const height = upper
      ? corner + east * s + south * t
      : corner - east * (1 - s) - south * (1 - t);
    return { height, slope: { x: east / spacing, z: south / spacing } };
  }

  function waterAt(x: number, z: number): Water | undefined {
    const level = surfaceAt(x, z, waters) ?? Number.NEGATIVE_INFINITY;
    const depth = level - groundAt(x, z).height;
    return some(depth) ? { level, depth } : undefined;
  }

  function zoneAt(x: number, z: number): Zone {
    if (!some(map.deepFrom - (waterAt(x, z)?.depth ?? 0))) return 'deep water';
    const { river } = map;
    const beyondBank = awayFrom(x, z, river.course) - river.halfWidth - map.riverbankWithin;
    if (!some(beyondBank)) return 'riverbank';
    return some(map.ridgeFrom - groundAt(x, z).height) ? 'forest floor' : 'ridge';
  }

  return {
    version: map.version,
    /** Metres from the middle to each edge. x runs east and z south. */
    half: map.half,
    /** Metres between one point of the grid and the next. */
    spacing,
    /** Every height of the grid, for drawing it. */
    heights: () => Float32Array.from({ length: side * side }, (_, i) => heightAt(i)),
    /** The stream from its spring to the river. */
    stream: { points: waters.course },
    ponds: map.ponds,
    groundAt,
    waterAt,
    bedWithin,
    zoneAt,
  };
}

let built: ReturnType<typeof buildValley> | undefined;

/** The one map that the server and every device share. */
export function theValley(): ReturnType<typeof buildValley> {
  built ??= buildValley();
  return built;
}
