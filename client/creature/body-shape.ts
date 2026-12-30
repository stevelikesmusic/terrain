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
  /** Rings along each piece of the body, and points around it. */
  trunk: { tail: number; back: number; head: number; around: number };
  leg: { along: number; around: number };
  /** Rings that round off each end. */
  cap: number;
  eye: { along: number; around: number };
}
const FINENESS: Record<Detail, Fineness> = {
  high: {
    trunk: { tail: 4, back: 6, head: 10, around: 44 },
    leg: { along: 7, around: 20 },
    cap: 9,
    eye: { along: 14, around: 20 },
  },
  low: {
    trunk: { tail: 2, back: 3, head: 7, around: 28 },
    leg: { along: 4, around: 12 },
    cap: 5,
    eye: { along: 8, around: 14 },
  },
};

type Paint = [number, number, number];
/** What of the one surface from the tail to the nose can be lit up. */
export type LitPart = 'body' | 'head' | 'tail';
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
 * legs whose tops melt into it. `chosen` is the id of a pair of legs to light up, and `lit` another part.
 */
export function bodyShape(
  design: Design,
  volumes: Volume[],
  detail: Detail,
  chosen?: number,
  lit?: LitPart,
): Shape {
  const fine = FINENESS[detail];
  const surface = new Surface();
  const [base, belly] = [linear(design.color.base), linear(design.color.belly)];
  const trunk = volumes.filter(({ limb }) => limb === undefined);

  // A few shades from the back to the belly, made once.
  const shades = Array.from({ length: 33 }, (_, i) => blend(base, belly, i / 32));
  const bright = shades.map(litUp);
  const { rings, parts } = backbone(trunk, fine.trunk);
  const partAt = (ring: number) => parts[clamp(ring - fine.cap, 0, parts.length - 1)];
  const underneath = (up: number, ring: number) =>
    (lit !== undefined && partAt(ring) === lit ? bright : shades)[
      Math.round(smooth((-up - 0.15) / 0.6) * 32)
    ] as Paint;
  surface.tube(capped(rings, fine.cap), fine.trunk.around, underneath);

  const limbs = new Set(volumes.flatMap(({ limb }) => limb ?? []));
  for (const limb of limbs) {
    const isChosen = chosen !== undefined && limb.startsWith(`${chosen} `);
    const color = isChosen ? litUp(base) : base;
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

const litUp = (color: Paint) => blend(color, [1, 1, 0.8], 0.22);

/** The sines and cosines for this many points around a ring. */
const circles = new Map<number, { cos: number; sin: number }[]>();
function circle(points: number) {
  const known = circles.get(points);
  if (known) return known;
  const made = Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * 2 * Math.PI;
    return { cos: Math.cos(angle), sin: Math.sin(angle) };
  });
  circles.set(points, made);
  return made;
}

/** Everything drawn so far. This runs in every frame while a finger moves, so its loops make no objects. */
class Surface {
  #positions = new Float32Array(3 * 4096);
  #normals = new Float32Array(3 * 4096);
  #colors = new Float32Array(3 * 4096);
  #count = 0;
  readonly #index: number[] = [];

  /**
   * A closed skin over these rings. The first and last ring have no size, so nothing is left open. `paint` gets the
   * direction of the skin and the number of the ring, and `bend` may turn that direction.
   */
  tube(
    rings: Ring[],
    around: number,
    paint: (up: number, ring: number) => Paint,
    bend?: (at: Point, normal: Point, ring: number) => Point,
  ) {
    const first = this.#count;
    this.#makeRoom(rings.length * around);
    const [positions, normals, colors] = [this.#positions, this.#normals, this.#colors];
    const points = circle(around);
    let p = first * 3;
    for (const { at, side, up, radius, tall } of rings)
      for (const { cos, sin } of points) {
        const across = cos * radius;
        const high = sin * radius * tall;
        positions[p++] = at.x + side.x * across + up.x * high;
        positions[p++] = at.y + side.y * across + up.y * high;
        positions[p++] = at.z + side.z * across + up.z * high;
      }

    const last = rings.length - 1;
    const place = (corner: number, axis: number) => positions[corner * 3 + axis] as number;
    for (let r = 0; r <= last; r++) {
      const { at, side, up } = rings[r] as Ring;
      const isEnd = r === 0 || r === last;
      const ahead = cross(side, up);
      const way = r === 0 ? -1 : 1;
      const row = first + r * around;
      for (let i = 0; i < around; i++) {
        const corner = row + i;
        let x = ahead.x * way;
        let y = ahead.y * way;
        let z = ahead.z * way;
        if (!isEnd) {
          const next = row + ((i + 1) % around);
          const before = row + ((i + around - 1) % around);
          const ax = place(next, 0) - place(before, 0);
          const ay = place(next, 1) - place(before, 1);
          const az = place(next, 2) - place(before, 2);
          const bx = place(corner + around, 0) - place(corner - around, 0);
          const by = place(corner + around, 1) - place(corner - around, 1);
          const bz = place(corner + around, 2) - place(corner - around, 2);
          x = ay * bz - az * by;
          y = az * bx - ax * bz;
          z = ax * by - ay * bx;
          const outX = place(corner, 0) - at.x;
          const outY = place(corner, 1) - at.y;
          const outZ = place(corner, 2) - at.z;
          // Where a sharp bend folds the skin over itself, its direction is of no use.
          if (x * outX + y * outY + z * outZ <= 0) {
            x = outX;
            y = outY;
            z = outZ;
          }
        }
        const long = Math.sqrt(x * x + y * y + z * z) || 1;
        x /= long;
        y /= long;
        z /= long;
        if (bend) {
          const spot = { x: place(corner, 0), y: place(corner, 1), z: place(corner, 2) };
          ({ x, y, z } = bend(spot, { x, y, z }, r));
        }
        const color = paint(y, r);
        const n = corner * 3;
        for (let axis = 0; axis < 3; axis++) colors[n + axis] = color[axis] as number;
        normals[n] = x;
        normals[n + 1] = y;
        normals[n + 2] = z;
      }
    }
    for (let r = 0; r < last; r++)
      for (let i = 0; i < around; i++) {
        const next = (i + 1) % around;
        const [a, b] = [first + r * around + i, first + r * around + next];
        const [c, d] = [a + around, b + around];
        // The ends are points, so half of their triangles have nothing to show.
        if (r > 0) this.#index.push(a, b, c);
        if (r < last - 1) this.#index.push(b, d, c);
      }
    this.#count += rings.length * around;
  }

  #makeRoom(corners: number) {
    const needed = (this.#count + corners) * 3;
    if (needed <= this.#positions.length) return;
    const larger = (old: Float32Array<ArrayBuffer>) => {
      const next = new Float32Array(Math.max(needed, old.length * 2));
      next.set(old);
      return next;
    };
    this.#positions = larger(this.#positions);
    this.#normals = larger(this.#normals);
    this.#colors = larger(this.#colors);
  }

  /** A ball whose first ring lies towards `looks`. `paint` gets the angle away from that, in radians. */
  ball(
    at: Point,
    radius: number,
    looks: Point,
    { along, around }: Fineness['eye'],
    paint: (angle: number) => Paint,
    /** Where the color changes, for a clean edge. */
    edge?: number,
  ) {
    const angles = Array.from({ length: along + 1 }, (_, i) => (i / along) * Math.PI);
    if (edge !== undefined) angles.push(edge - 0.02, edge + 0.02);
    angles.sort((a, b) => a - b);
    const side = unit(cross({ x: 0, y: 1, z: 0 }, looks));
    const rings = angles.toReversed().map((angle, i): Ring => {
      const isEnd = i === 0 || i === angles.length - 1;
      return {
        at: add(at, looks, Math.cos(angle) * radius),
        side,
        up: cross(looks, side),
        radius: isEnd ? 0 : Math.sin(angle) * radius,
        tall: 1,
      };
    });
    const paints = angles.toReversed().map(paint);
    this.tube(rings, around, (_, ring) => paints[ring] as Paint);
  }

  shape(): Shape {
    const used = this.#count * 3;
    return {
      positions: this.#positions.subarray(0, used),
      normals: this.#normals.subarray(0, used),
      colors: this.#colors.subarray(0, used),
      index: this.#index,
    };
  }
}

interface Knot {
  at: Point;
  radius: number;
  tall: number;
  /** Rings from here to the next knot. */
  steps: number;
  /** What the skin from here to the next knot belongs to. */
  part: LitPart;
}

const MANY_PIECES = 9;

/** Rings from the tip of the tail, over the back, to the front of the head. */
function backbone(trunk: Volume[], steps: Fineness['trunk']): { rings: Ring[]; parts: LitPart[] } {
  const back = trunk.filter(({ of }) => of === 'trunk');
  const tail = trunk.filter(({ of }) => of === 'tail');
  const head = trunk.find(({ of }) => of === 'head') as Volume;
  const knots: Knot[] = tail.toReversed().map(({ to, toRadius }) => ({
    ...{ at: to, radius: toRadius, tall: 1, steps: steps.tail },
    part: 'tail',
  }));
  // The longest bodies have so many pieces that fewer rings each look as smooth.
  const each = back.length > MANY_PIECES ? steps.back - 1 : steps.back;
  back.forEach(({ from, fromRadius, tall }, i) => {
    const behind = back[i - 1];
    const last = i === back.length - 1;
    knots.push({
      ...{ at: from, radius: fromRadius, tall: behind ? (behind.tall + tall) / 2 : tall },
      // The last one swells into the head.
      steps: last ? steps.head : each,
      part: 'body',
    });
  });
  const neck = back.at(-1)?.toRadius ?? 0;
  const muzzle = muzzleOf(head);
  // How much of a snout it has, from none to a whole one, since it grows slowly out of a round head.
  const snout = clamp(size(minus(muzzle, head.to)) / (head.toRadius * 0.6 || 1), 0, 1);
  const between = (head.fromRadius + head.toRadius) / 2;
  knots.push(
    {
      at: head.from,
      radius: Math.max(neck, head.fromRadius * 0.96),
      tall: head.tall,
      steps: steps.head,
      part: 'head',
    },
    // Round as far as its middle, and only then narrower towards the nose. A snout begins earlier.
    {
      at: mixPoints(head.from, head.to, 0.5),
      radius: head.fromRadius + (between - head.fromRadius) * snout,
      tall: head.tall,
      steps: steps.head,
      part: 'head',
    },
    { at: head.to, radius: head.toRadius, tall: head.tall, steps: steps.head, part: 'head' },
  );
  if (snout > 0.01)
    knots.push({ at: muzzle, radius: head.toRadius, tall: head.tall, steps: 1, part: 'head' });
  const line = throughKnots(knots);
  const ways = keptApart(line, sharedWays(line));
  let side: Point | undefined;
  const rings = line.map(({ at, radius, tall }, i): Ring => {
    const way = ways[i] as Point;
    side = levelSide(way, side);
    return { at, radius, tall, side, up: cross(way, side) };
  });
  return { rings, parts: line.map(({ part }) => part) };
}

/** The middle of the round front of a head, which is at the end of its snout if it has one. */
function muzzleOf({ from, to, toRadius, snout = toRadius }: Volume): Point {
  return add(to, unit(minus(to, from)), Math.max(0, snout - toRadius));
}

/** How much of the line around it decides which way a ring faces, for each metre of its radius. */
const SHARES = 1;

/**
 * Which way the skin's rings face. The wider a ring is, the more of the line around it counts. If each only looked at
 * its own spot, wide rings close together would cut through each other in every bend, and leave holes in the skin.
 */
function sharedWays(line: Knot[]): Point[] {
  const steps = line.slice(1).map(({ at }, i) => minus(at, (line[i] as Knot).at));
  let far = 0;
  const middles = steps.map((step) => {
    const long = size(step);
    far += long;
    return far - long / 2;
  });
  let along = 0;
  return line.map(({ radius }, i) => {
    const [behind, ahead] = [line[i - 1] ?? line[i], line[i + 1] ?? line[i]] as [Knot, Knot];
    if (i > 0) along += size(steps[i - 1] as Point);
    // As if the line went straight on beyond both ends. A short head would otherwise count for less than the neck.
    const before = radius - along;
    const beyond = radius - (far - along);
    // Its own spot always counts a little, also where the ring has hardly any size.
    let sum = add({ x: 0, y: 0, z: 0 }, minus(ahead.at, behind.at), 0.001);
    steps.forEach((step, n) => {
      const share = 1 - Math.abs((middles[n] as number) - along) / (radius * SHARES);
      if (share > 0) sum = add(sum, step, share);
    });
    if (before > 0) sum = add(sum, unit(steps[0] as Point), before ** 2 / (2 * radius));
    if (beyond > 0) sum = add(sum, unit(steps.at(-1) as Point), beyond ** 2 / (2 * radius));
    return unit(sum);
  });
}

/** The share of the room between two rings that a turn between them may take. */
const ROOM = 0.8;
/** How far a ring may be turned away from the line at its own spot to keep clear of others, in radians. */
const MOST_ASKEW = 1;

/**
 * Turns each ring no further from the next one than leaves room between their edges. A wide head on a short piece of
 * neck would otherwise cut through it. It goes from the nose back, so the turn moves to where the neck is thinner.
 */
function keptApart(line: Knot[], ways: Point[]): Point[] {
  const kept = [...ways];
  for (let i = line.length - 2; i >= 0; i--) {
    const [here, next] = [line[i], line[i + 1]] as [Knot, Knot];
    const [way, ahead] = [ways[i], kept[i + 1]] as [Point, Point];
    const room = Math.max(0, dot(minus(next.at, here.at), ahead)) * ROOM;
    const most = Math.asin(Math.min(1, room / Math.max(here.radius, next.radius)));
    // Where a back folds over itself there is never enough room, and there its own way counts more.
    kept[i] = turnedToward(way, turnedToward(ahead, way, most), MOST_ASKEW);
  }
  return kept;
}

/** This way, turned toward another one by at most so many radians. Both are of length 1. */
function turnedToward(way: Point, other: Point, most: number): Point {
  const aside = add(other, way, -dot(other, way));
  const [far, straight] = [size(aside), dot(other, way)];
  if (Math.atan2(far, straight) <= most) return other;
  if (far < 1e-9) return way;
  return add(add({ x: 0, y: 0, z: 0 }, way, Math.cos(most)), aside, Math.sin(most) / far);
}

/** Where a piece that goes this way is steeper than this, its sides can't be told from its way alone. */
const STEEP = 0.2;

/** Level, and square to the way. Never turned over from one ring to the next, where a neck curls back over itself. */
function levelSide(way: Point, before?: Point): Point {
  const level = { x: way.z, y: 0, z: -way.x };
  if (size(level) < STEEP) {
    const side = before ?? { x: 1, y: 0, z: 0 };
    return unit(add(side, way, -dot(side, way)));
  }
  return unit(before && dot(level, before) < 0 ? { x: -level.x, y: 0, z: -level.z } : level);
}

/** A smooth line through all of these. */
function throughKnots(knots: Knot[]): Knot[] {
  const smoothed: Knot[] = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const at = (n: number) => knots[clamp(n, 0, knots.length - 1)] as Knot;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const { steps, part } = b;
    const [atStart, atEnd] = [passing(a, b, c), passing(b, c, d)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const curve = (value: (knot: Knot) => number) => through([a, b, c, d].map(value), t);
      smoothed.push({
        at: between(b.at, c.at, atStart, atEnd, t),
        // Where it gets thinner quickly, the curve would dip too far.
        radius: Math.max(
          curve((k) => k.radius),
          Math.min(b.radius, c.radius) * 0.95,
        ),
        tall: b.tall + (c.tall - b.tall) * smooth(t),
        steps,
        part,
      });
    }
  }
  return [...smoothed, knots.at(-1) as Knot];
}

/** Which way the line passes the middle one of three knots, and how fast. */
function passing({ at: before }: Knot, { at }: Knot, { at: after }: Knot): Point {
  const way = minus(after, before);
  // Beside a very short piece, a line at full speed would shoot past its end and come back.
  const [behind, ahead] = [size(minus(at, before)), size(minus(after, at))];
  const shorter = Math.min(behind || ahead, ahead || behind);
  return add({ x: 0, y: 0, z: 0 }, way, Math.min(0.5, (MOST_SPEED * shorter) / (size(way) || 1)));
}
/** As a share of the shorter piece beside a knot. From 3 on, a line can turn back. */
const MOST_SPEED = 2.5;

/** A curve from one place to another that leaves and arrives this way and this fast. */
function between(from: Point, to: Point, leaves: Point, arrives: Point, t: number): Point {
  const curved = t * t * (3 - 2 * t);
  const along = add(mixPoints(from, to, curved), leaves, t * (1 - t) ** 2);
  return add(along, arrives, -t * t * (1 - t));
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
  const lastNear = fine.cap + steps;
  const melt = (at: Point, normal: Point, ring: number): Point => {
    if (ring > lastNear) return normal;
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
/** How large a pupil is, as an angle from its middle. */
const PUPIL = 0.72;
/** How large an eye is drawn at most, as a share of the head around it. */
const MOST_EYE = 0.55;

function drawFace(surface: Surface, design: Design, trunk: Volume[], base: Paint, fine: Fineness) {
  const head = trunk.find(({ of }) => of === 'head') as Volume;
  const partsOf = <T extends PartType>(type: T) =>
    design.parts.filter((part) => part.type === type) as PartOf<T>[];
  // While it grows, the head can be smaller than its design says.
  const wanted = Math.min(...partsOf('head').map(({ width }) => width));
  const grown = Math.min(1, (head.fromRadius * 2000) / wanted);
  const facing = facingOf(head);

  for (const eye of partsOf('eye')) {
    const share = eye.along / 100;
    const at = mixPoints(head.from, head.to, share);
    const across = head.fromRadius + (head.toRadius - head.fromRadius) * share;
    // On a very small head, its eyes would meet in the middle.
    const most = across * MOST_EYE;
    const radius = Math.min(most, (Math.min(eye.width, eye.length) / 2000) * grown);
    const angle = (eye.around * Math.PI) / 180;
    for (const twin of eye.mirrored ? [1, -1] : [1]) {
      // It looks along +z with +y up, so its right is towards -x.
      const out = { x: -Math.sin(angle) * twin, y: Math.cos(angle) * head.tall, z: 0 };
      const middle = add(at, facing(out), across - radius * 0.35);
      const looks = facing(unit(add(unit(out), { x: 0, y: -0.1, z: 1 }, 1.1)));
      surface.ball(
        ...[middle, radius, looks, fine.eye],
        (angle) => (angle < PUPIL ? BLACK : WHITE),
        PUPIL,
      );
      const glint = unit(add(looks, { x: 0, y: 1, z: 0 }, 0.42));
      const small = { along: 5, around: 8 };
      surface.ball(add(middle, glint, radius * 0.9), radius * 0.17, looks, small, () => WHITE);
    }
  }
  for (const { width } of partsOf('mouth')) drawSmile(surface, head, width / 1000, base);
}

/** Turns what was made for a head that looks along +z to where this one looks. */
function facingOf({ from, to }: Volume) {
  const ahead = unit(minus(to, from));
  const side = levelSide(ahead);
  const up = cross(ahead, side);
  return ({ x, y, z }: Point): Point => ({
    x: side.x * x + up.x * y + ahead.x * z,
    y: side.y * x + up.y * y + ahead.y * z,
    z: side.z * x + up.z * y + ahead.z * z,
  });
}

/** A thin, dark line around the front of the head, turned up at both ends. */
function drawSmile(surface: Surface, head: Volume, width: number, base: Paint) {
  const radius = head.toRadius;
  const widest = clamp(width / 2 / radius, 0.3, 1.1);
  const steps = 10;
  const facing = facingOf(head);
  const middle = muzzleOf(head);
  const path = Array.from({ length: steps + 1 }, (_, i): Point => {
    const share = (i / steps) * 2 - 1;
    const [turn, rise] = [share * widest, -0.42 + 0.26 * share ** 2];
    const out = {
      x: Math.sin(turn) * Math.cos(rise) * radius,
      y: Math.sin(rise) * radius * head.tall,
      z: Math.cos(turn) * Math.cos(rise) * radius,
    };
    return add(middle, facing(out));
  });
  const rings = path.map((at, i): Ring => {
    const way = unit(minus(path[i + 1] ?? at, path[i - 1] ?? at));
    const out = unit(minus(at, middle));
    const up = unit(add(out, way, -dot(out, way)));
    return { at, side: cross(up, way), up, radius: radius * 0.045, tall: 1 };
  });
  const dark = blend(base, BLACK, 0.8);
  surface.tube(capped(rings, 2), 6, () => dark);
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
