/*
 * How a creature gets about other bodies, and about a tree beside them. A body is longer than it is wide and it moves, so
 * it takes more than a trunk does: which end to go round, and what happens once two are in each other after all.
 */
import { leanOf, outOfTrunk, roundTrunk, type Trunk } from './around-trunks.ts';
import { type Body, nearestSpot } from './bodies-apart.ts';
import { clamp } from './point.ts';
import type { Place } from './walk.ts';

interface Way {
  x: number;
  z: number;
}

/** The sine of the angle by which a push has to lean to one side of what is ahead, to go round that side. */
const LEANS = 0.35;
/** The same for the way that a creature is already going. */
const GOES = 0.1;
/** A creature this deep in a body, in metres, walks out of it as much as round it. */
const DEEP = 0.15;
/** Metres. Less than this is only what is lost in adding up places. */
const HARDLY = 1e-6;

/** The nearest part of each body that a creature with this much room could touch within so many metres. */
export function bodiesNear(place: Place, bodies: readonly Body[], room: number, metres: number) {
  return bodies.filter((body) => far(place, partOf(place, body, room)) < body.room + room + metres);
}

/** Which way to go among these bodies, and the trunk if there is one, when this is the way asked for, 1 long. */
export function roundBodies(
  from: Place,
  asked: Way,
  bodies: readonly Body[],
  trunk: Trunk | undefined,
  { room, turnAsideMetres }: { room: number; turnAsideMetres: number },
): Way {
  const things = bodies.map((body) => ({
    part: partOf(from, body, room),
    side: sideOf(from, asked, partOf(from, body, room), body),
  }));
  if (trunk) things.push({ part: trunk, side: leanOf(from, asked, trunk) });
  // What is nearest has the last word.
  const gap = ({ part }: { part: Trunk }) => far(from, part) - part.keep;
  things.sort((a, b) => gap(b) - gap(a));
  return things.reduce((way, { part, side }) => {
    const round = roundTrunk(from, way, part, turnAsideMetres, side);
    return outwards(from, round, part);
  }, asked);
}

/** Leads a creature that is in a body out of it, by its own steps and no faster than it goes. */
function outwards(from: Place, way: Way, part: Trunk): Way {
  const gap = far(from, part);
  const share = clamp((part.keep - gap) / DEEP, 0, 1) / (gap || 1);
  const [x, z] = [way.x + (from.x - part.x) * share, way.z + (from.z - part.z) * share];
  // Straight in against straight out leaves no way at all, and it stands.
  const size = Math.hypot(x, z) || 1;
  return { x: x / size, z: z / size };
}

/** Along something long and straight, a push leans to neither side. Then it goes on as it goes, or to the nearer end. */
function sideOf(from: Place, asked: Way, part: Way, middle: Way) {
  const lean = leanOf(from, asked, part);
  if (Math.abs(lean) > LEANS) return lean;
  const goes = asked.z * Math.sin(from.heading) - asked.x * Math.cos(from.heading);
  return Math.abs(goes) > GOES ? goes : leanOf(from, asked, middle);
}

/**
 * The nearest place to `next` that is clear of these bodies. One that has walked into the creature doesn't push it out,
 * but it gets no deeper in, so that it can always walk out and is never shoved.
 */
export function besideBodies(
  from: Place,
  next: Place,
  bodies: readonly Body[],
  room: number,
  limit: number,
): Place {
  return bodies.reduce((beside, body) => {
    const part = partOf(beside, body, room);
    return outOfTrunk(beside, { ...part, keep: nearestAllowed(from, body, room) }, limit);
  }, next);
}

/** Whether a step from one place to another goes into one of these bodies, or deeper into it. */
export const entersBody = (from: Place, to: Place, bodies: readonly Body[], room: number) =>
  bodies.some((body) => {
    const deeper = nearestAllowed(from, body, room) - far(to, partOf(to, body, room));
    return Math.round(deeper / HARDLY) > 0;
  });

/** So many ways out are tried, evenly all round. */
const WAYS_OUT = 16;

/**
 * Where a creature gets to that takes the way which leads it furthest out of the bodies that have walked into it, given
 * where a step each way leads. Undefined when it is in none of them, or no way leads out.
 */
export function wayOut(
  from: Place,
  bodies: readonly Body[],
  room: number,
  stepTo: (way: Way) => Place,
): Place | undefined {
  const depth = (place: Place) =>
    Math.max(0, ...bodies.map((body) => body.room + room - far(place, partOf(place, body, room))));
  const isBetter = (to: Place) => Math.round((depth(from) - depth(to)) / HARDLY) > 0;
  const ways = Array.from({ length: WAYS_OUT }, (_, i) => (2 * Math.PI * i) / WAYS_OUT)
    .map((turn) => stepTo({ x: Math.sin(turn), z: Math.cos(turn) }))
    .filter((to) => isBetter(to) && !entersBody(from, to, bodies, room));
  const least = Math.min(...ways.map(depth));
  return ways.find((to) => depth(to) === least);
}

const nearestAllowed = (from: Place, body: Body, room: number) =>
  Math.min(body.room + room, far(from, partOf(from, body, room)));

/** The part of a body that is nearest to this place, as a round thing for someone who needs this much room. */
const partOf = (place: Place, body: Body, room: number): Trunk => ({
  ...nearestSpot(place, body),
  keep: body.room + room,
});

const far = (a: Way, b: Way) => Math.hypot(a.x - b.x, a.z - b.z);
