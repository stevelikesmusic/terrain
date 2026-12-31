import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Fineness } from './fineness.ts';
import { cross, dot, minus, mixPoints, size, smoothly, unit } from './point.ts';
import type { Ring } from './surface.ts';

/** What of the one surface from the tail to the nose can be lit up. */
export type LitPart = 'body' | 'head' | 'tail';

/** One of the places that the line through the body goes through, from the tip of the tail to the nose. */
export interface Knot {
  at: Point;
  radius: number;
  tall: number;
  /** Rings from here to the next knot. */
  steps: number;
  /** What the skin from here to the next knot belongs to. */
  part: LitPart;
}

const MANY_PIECES = 8;

export interface Backbone {
  rings: Ring[];
  parts: LitPart[];
  knots: Knot[];
  /** Where each ring is between the knots: 2.5 is halfway from the third to the fourth. */
  places: number[];
}

/** Rings from the tip of the tail, over the back, to the front of the head. */
export function backbone(trunk: Volume[], steps: Fineness['trunk']): Backbone {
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
  const places = knots.flatMap(({ steps }, i) =>
    i === knots.length - 1 ? [i] : Array.from({ length: steps }, (_, s) => i + s / steps),
  );
  return { rings, parts: line.map(({ part }) => part), knots, places };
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
        tall: b.tall + (c.tall - b.tall) * smoothly(t),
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

/** The middle of the round front of a head, which is at the end of its snout if it has one. */
export function muzzleOf({ from, to, toRadius, snout = toRadius }: Volume): Point {
  return add(to, unit(minus(to, from)), Math.max(0, snout - toRadius));
}

/** Where a piece that goes this way is steeper than this, its sides can't be told from its way alone. */
const STEEP = 0.2;

/** Level, and square to the way. Never turned over from one ring to the next, where a neck curls back over itself. */
export function levelSide(way: Point, before?: Point): Point {
  const level = { x: way.z, y: 0, z: -way.x };
  if (size(level) < STEEP) {
    const side = before ?? { x: 1, y: 0, z: 0 };
    return unit(add(side, way, -dot(side, way)));
  }
  return unit(before && dot(level, before) < 0 ? { x: -level.x, y: 0, z: -level.z } : level);
}
