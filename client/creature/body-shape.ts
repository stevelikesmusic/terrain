import type { Design, PartOf, PartType } from '@terrain/shared/design/format.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { dot, minus, size, unit } from './point.ts';

/** A whole body as one surface, ready to draw at once. Colors are linear, from 0 to 1. */
export interface Shape {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /** Three corners for each triangle. */
  index: number[];
}

export type Detail = 'high' | 'low';
interface Fineness {
  /** Rings along each piece of the back, and points around it. */
  trunk: { along: number; around: number };
  leg: { along: number; around: number };
  /** Rings that round off each end. */
  cap: number;
  eye: { along: number; around: number };
}
const FINENESS: Record<Detail, Fineness> = {
  high: {
    trunk: { along: 5, around: 40 },
    leg: { along: 7, around: 20 },
    cap: 7,
    eye: { along: 14, around: 20 },
  },
  low: {
    trunk: { along: 3, around: 24 },
    leg: { along: 4, around: 12 },
    cap: 4,
    eye: { along: 8, around: 12 },
  },
};

type Paint = [number, number, number];
/** One slice through a piece: a circle, or an oval when it is not as tall as it is wide. */
interface Ring {
  at: Point;
  side: Point;
  up: Point;
  radius: number;
  tall: number;
}

/**
 * Draws a body straight from its design and the places of its pieces: one smooth surface from the tail to the nose, and
 * legs whose tops melt into it. `chosen` is the id of a pair of legs to light up.
 */
export function bodyShape(
  design: Design,
  volumes: Volume[],
  detail: Detail,
  chosen?: number,
): Shape {
  const fine = FINENESS[detail];
  const surface = new Surface();
  const [base, belly] = [linear(design.color.base), linear(design.color.belly)];
  const trunk = volumes.filter(({ limb }) => limb === undefined);

  const underneath = (_: Point, normal: Point) =>
    blend(base, belly, smooth((-normal.y - 0.15) / 0.6));
  surface.tube(capped(backbone(trunk, fine.trunk.along), fine.cap), fine.trunk.around, underneath);

  const limbs = new Set(volumes.flatMap(({ limb }) => limb ?? []));
  for (const limb of limbs) {
    const isChosen = chosen !== undefined && limb.startsWith(`${chosen} `);
    const color = isChosen ? blend(base, [1, 1, 0.75], 0.45) : base;
    drawLeg(
      surface,
      volumes.filter((one) => one.limb === limb),
      trunk,
      color,
      fine,
    );
  }
  drawFace(surface, design, trunk, base, fine);
  return surface.shape();
}

/** Everything drawn so far. */
class Surface {
  readonly #positions: number[] = [];
  readonly #normals: number[] = [];
  readonly #colors: number[] = [];
  readonly #index: number[] = [];

  /** A closed skin over these rings. The first and last ring have no size, so nothing is left open. */
  tube(
    rings: Ring[],
    around: number,
    paint: (at: Point, normal: Point) => Paint,
    bend: (at: Point, normal: Point) => Point = (_, normal) => normal,
  ) {
    const first = this.#positions.length / 3;
    const spots = rings.map((ring) => {
      return Array.from({ length: around }, (_, i) => {
        const angle = (i / around) * 2 * Math.PI;
        const [x, y] = [Math.cos(angle) * ring.radius, Math.sin(angle) * ring.radius * ring.tall];
        return add(add(ring.at, ring.side, x), ring.up, y);
      });
    });
    rings.forEach((ring, r) => {
      const [before, after] = [spots[Math.max(0, r - 1)], spots[Math.min(rings.length - 1, r + 1)]];
      const isEnd = r === 0 || r === rings.length - 1;
      const ahead = cross(ring.side, ring.up);
      for (let i = 0; i < around; i++) {
        const at = spots[r]?.[i] as Point;
        const along = minus(after?.[i] as Point, before?.[i] as Point);
        const next = spots[r]?.[(i + 1) % around] as Point;
        const last = spots[r]?.[(i + around - 1) % around] as Point;
        const outward = isEnd
          ? add({ x: 0, y: 0, z: 0 }, ahead, r === 0 ? -1 : 1)
          : cross(minus(next, last), along);
        // Where a sharp bend folds the skin over itself, its direction is of no use.
        const straight = minus(at, ring.at);
        const usable = size(outward) > 1e-12 ? unit(outward) : unit(straight);
        const normal = bend(at, isEnd || dot(usable, straight) >= 0 ? usable : unit(straight));
        this.#positions.push(at.x, at.y, at.z);
        this.#normals.push(normal.x, normal.y, normal.z);
        this.#colors.push(...paint(at, normal));
      }
    });
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < around; i++) {
        const next = (i + 1) % around;
        const [a, b] = [first + r * around + i, first + r * around + next];
        const [c, d] = [a + around, b + around];
        // The ends are points, so half of their triangles have nothing to show.
        if (r > 0) this.#index.push(a, b, c);
        if (r < rings.length - 2) this.#index.push(b, d, c);
      }
  }

  ball(at: Point, radius: number, { along, around }: Fineness['eye'], color: Paint) {
    const rings = Array.from({ length: along + 1 }, (_, i): Ring => {
      const angle = (i / along) * Math.PI;
      const isEnd = i === 0 || i === along;
      return {
        at: { ...at, z: at.z - Math.cos(angle) * radius },
        side: { x: 1, y: 0, z: 0 },
        up: { x: 0, y: 1, z: 0 },
        radius: isEnd ? 0 : Math.sin(angle) * radius,
        tall: 1,
      };
    });
    this.tube(rings, around, () => color);
  }

  shape(): Shape {
    return {
      positions: new Float32Array(this.#positions),
      normals: new Float32Array(this.#normals),
      colors: new Float32Array(this.#colors),
      index: this.#index,
    };
  }
}

interface Knot {
  at: Point;
  radius: number;
  tall: number;
}

/** Rings from the tip of the tail, over the back, to the front of the head. All in the plane x = 0. */
function backbone(trunk: Volume[], along: number): Ring[] {
  const back = trunk.filter(({ of }) => of === 'trunk');
  const tail = trunk.filter(({ of }) => of === 'tail');
  const head = trunk.find(({ of }) => of === 'head') as Volume;
  const knots: Knot[] = tail
    .toReversed()
    .map(({ to, toRadius }) => ({ at: to, radius: toRadius, tall: 1 }));
  back.forEach(({ from, fromRadius, tall }, i) => {
    const behind = back[i - 1];
    knots.push({ at: from, radius: fromRadius, tall: behind ? (behind.tall + tall) / 2 : tall });
  });
  const neck = back.at(-1)?.toRadius ?? 0;
  knots.push(
    { at: head.from, radius: Math.max(neck, head.fromRadius), tall: head.tall },
    { at: head.to, radius: head.toRadius, tall: head.tall },
  );
  return throughKnots(knots, along).map(({ at, radius, tall }, i, all) => {
    const [behind, ahead] = [all[i - 1] ?? all[i], all[i + 1] ?? all[i]] as [Knot, Knot];
    const way = unit(minus(ahead.at, behind.at));
    return { at, radius, tall, side: { x: 1, y: 0, z: 0 }, up: { x: 0, y: way.z, z: -way.y } };
  });
}

/** A smooth line through all of these, with this many steps from each to the next. */
function throughKnots(knots: Knot[], steps: number): Knot[] {
  const smoothed: Knot[] = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const at = (n: number) => knots[clamp(n, 0, knots.length - 1)] as Knot;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const curve = (value: (knot: Knot) => number) => through([a, b, c, d].map(value), t);
      const [low, high] = [Math.min(b.radius, c.radius), Math.max(b.radius, c.radius)];
      smoothed.push({
        at: { x: 0, y: curve((k) => k.at.y), z: curve((k) => k.at.z) },
        radius: clamp(
          curve((k) => k.radius),
          low * 0.95,
          high * 1.05,
        ),
        tall: b.tall + (c.tall - b.tall) * smooth(t),
      });
    }
  }
  return [...smoothed, knots.at(-1) as Knot];
}

/** A curve from the second of four numbers to the third, that has no corners where it meets the next one. */
function through([a = 0, b = 0, c = 0, d = 0]: number[], t: number) {
  const [first, second, third] = [c - a, 2 * a - 5 * b + 4 * c - d, 3 * b - a - 3 * c + d];
  return b + 0.5 * t * (first + t * (second + t * third));
}

/** Adds rounded ends to a row of rings. */
function capped(rings: Ring[], steps: number): Ring[] {
  const end = (ring: Ring, way: 1 | -1) =>
    Array.from({ length: steps }, (_, i): Ring => {
      const angle = ((i + 1) / steps) * (Math.PI / 2);
      const ahead = cross(ring.side, ring.up);
      return {
        ...ring,
        at: add(ring.at, ahead, way * Math.sin(angle) * ring.radius),
        radius: i === steps - 1 ? 0 : Math.cos(angle) * ring.radius,
      };
    });
  const [first, last] = [rings[0] as Ring, rings.at(-1) as Ring];
  return [...end(first, -1).toReversed(), ...rings, ...end(last, 1)];
}

/** How much wider a leg is where it leaves the body. */
const FLARE = 1.3;

function drawLeg(surface: Surface, leg: Volume[], trunk: Volume[], color: Paint, fine: Fineness) {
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
    path.push({ at, radius: radius * (1 + (FLARE - 1) * (1 - smooth(share / 0.6))) });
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
  const melt = (at: Point, normal: Point): Point => {
    const { away, outward } = nearest(at, trunk);
    const share = smooth(1 - away / (thigh.fromRadius * 0.9));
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

const WHITE: Paint = [0.95, 0.95, 0.92];
const BLACK: Paint = [0.012, 0.012, 0.02];

function drawFace(surface: Surface, design: Design, trunk: Volume[], base: Paint, fine: Fineness) {
  const head = trunk.find(({ of }) => of === 'head') as Volume;
  const partsOf = <T extends PartType>(type: T) =>
    design.parts.filter((part) => part.type === type) as PartOf<T>[];
  // While it grows, the head can be smaller than its design says.
  const wanted = Math.min(...partsOf('head').map(({ width, length }) => Math.min(width, length)));
  const grown = Math.min(1, (head.fromRadius * 2000) / wanted);

  for (const eye of partsOf('eye')) {
    const share = eye.along / 100;
    const at = mixPoints(head.from, head.to, share);
    const across = head.fromRadius + (head.toRadius - head.fromRadius) * share;
    const radius = (Math.min(eye.width, eye.length) / 2000) * grown;
    const angle = (eye.around * Math.PI) / 180;
    for (const twin of eye.mirrored ? [1, -1] : [1]) {
      // It looks along +z with +y up, so its right is towards -x.
      const out = { x: -Math.sin(angle) * twin, y: Math.cos(angle) * head.tall, z: 0 };
      const middle = add(at, out, across - radius * 0.35);
      const looks = unit(add(unit(out), { x: 0, y: -0.1, z: 1 }, 1.1));
      surface.ball(middle, radius, fine.eye, WHITE);
      surface.ball(add(middle, looks, radius * 0.46), radius * 0.64, fine.eye, BLACK);
      const glint = unit(add(looks, { x: 0.15, y: 0.75, z: 0 }));
      surface.ball(add(middle, glint, radius * 0.98), radius * 0.17, fine.eye, WHITE);
    }
  }
  for (const { width } of partsOf('mouth')) drawSmile(surface, head, width / 1000, base, fine);
}

/** A thin, dark line around the front of the head, turned up at both ends. */
function drawSmile(surface: Surface, head: Volume, width: number, base: Paint, fine: Fineness) {
  const radius = head.toRadius;
  const widest = clamp(width / 2 / radius, 0.3, 1.1);
  const steps = 12;
  const path = Array.from({ length: steps + 1 }, (_, i): Point => {
    const share = (i / steps) * 2 - 1;
    const [turn, rise] = [share * widest, -0.42 + 0.26 * share ** 2];
    return add(head.to, {
      x: Math.sin(turn) * Math.cos(rise) * radius,
      y: Math.sin(rise) * radius * head.tall,
      z: Math.cos(turn) * Math.cos(rise) * radius,
    });
  });
  const rings = path.map((at, i): Ring => {
    const way = unit(minus(path[i + 1] ?? at, path[i - 1] ?? at));
    const out = unit(minus(at, head.to));
    const up = unit(add(out, way, -dot(out, way)));
    return { at, side: cross(up, way), up, radius: radius * 0.045, tall: 1 };
  });
  const dark = blend(base, BLACK, 0.8);
  surface.tube(capped(rings, 2), Math.min(8, fine.leg.around), () => dark);
}

/** How far a place is outside the body, and which way is out there. */
function nearest(place: Point, trunk: Volume[]) {
  let best = { away: Number.POSITIVE_INFINITY, outward: { x: 0, y: 1, z: 0 } as Point };
  for (const { from, to, fromRadius, toRadius } of trunk) {
    const line = minus(to, from);
    const share = clamp(dot(minus(place, from), line) / (dot(line, line) || 1), 0, 1);
    const off = minus(place, mixPoints(from, to, share));
    const away = size(off) - (fromRadius + (toRadius - fromRadius) * share);
    if (away < best.away && size(off) > 0) best = { away, outward: unit(off) };
  }
  return best;
}

const mixPoints = (a: Point, b: Point, share: number) => add(a, minus(b, a), share);
const smooth = (x: number) => clamp(x, 0, 1) ** 2 * (3 - 2 * clamp(x, 0, 1));
const cross = (a: Point, b: Point): Point => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const blend = (a: Paint, b: Paint, share: number) =>
  a.map((value, i) => value + ((b[i] as number) - value) * share) as Paint;

/** From a color as written in a web page, like #2457a6. */
function linear(hex: string): Paint {
  return [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as Paint;
}
