import { type Place, walk } from '@terrain/shared/movement/walk.ts';
import type { Animal, Around, Motion } from './animal.ts';
import type { Temper } from './kinds.ts';
import { besideAll } from './make-room.ts';

/** What it would like of the next moment. It gets there gently. */
export interface Aim {
  speed: number;
  turning: number;
  slant: number;
}

/** So long it takes until it turns as fast as it can, in seconds. */
const TURN_GENTLENESS = 0.25;
/** Slower than this is standing, and turning would be turning on the spot. */
const HARDLY = 0.03;
/** How fast it gets on may change by this many times as much as its speed does. */
const UNEVEN = 2;

const STOPS = { speed: 0, turning: 0 };

/**
 * The next moment of an animal that aims for this, or undefined if there is no room for it, or
 * it would hardly get on.
 */
export function stride(
  { pace, size }: Pick<Animal, 'pace' | 'size'>,
  from: Motion,
  aim: Aim,
  { temper, footing, bodies }: Around,
  seconds: number,
): Motion | undefined {
  const change = seconds / temper.gentleness;
  const speed = from.speed + limited(aim.speed - from.speed, change);
  if (speed < HARDLY) return { place: from.place, ...STOPS, covered: 0, slant: 0 };
  const turning = turnsOn(from.turning, aim.turning, temper, seconds);
  const heading = from.place.heading + turning * seconds;
  const way = heading + aim.slant;
  // Faster than its walk it runs, which is a push of 1 at its fastest.
  const run = speed > 1;
  const push = run ? (speed * pace.walkMetresPerSecond) / pace.runMetresPerSecond : speed;
  const ahead = { x: Math.sin(way) * push, z: Math.cos(way) * push, run };
  // At a trunk, `walk` turns a body at once. An animal has seen it coming, and turns no faster than it can.
  const next = { ...walk(from.place, ahead, pace, seconds), heading };
  const full = pace.walkMetresPerSecond * seconds;
  const place = besideAll(from.place, next, size, bodies, temper.asideShare * full);
  if (!place || !footing.isFirm(place)) return undefined;
  const covered = Math.hypot(place.x - from.place.x, place.z - from.place.z) / full;
  return covered < HARDLY ? undefined : { place, speed, covered, turning, slant: aim.slant };
}

/** Where it would come to a gentle stop from here, or undefined if there is no room for that. */
export function stopFrom(
  animal: Pick<Animal, 'pace' | 'size'>,
  from: Motion,
  around: Around,
  seconds: number,
): Place | undefined {
  let now: Motion | undefined = from;
  while (now && now.speed > 0) {
    const then = stride(animal, now, { ...STOPS, slant: now.slant }, around, seconds);
    now = then && unevenness(now, then, around.temper, seconds) <= 1 ? then : undefined;
  }
  return now?.place;
}

/** How suddenly it changes its pace, where up to 1 still looks gentle. */
export function unevenness(from: Motion, to: Motion, { gentleness }: Temper, seconds: number) {
  return (Math.abs(to.covered - from.covered) * gentleness) / (seconds * UNEVEN);
}

/** How fast it turns a moment later, when it would like to turn this fast. */
export function turnsOn(now: number, aim: number, { turnSpeed }: Temper, seconds: number) {
  return now + limited(aim - now, (turnSpeed * seconds) / TURN_GENTLENESS);
}

const limited = (value: number, most: number) => Math.max(-most, Math.min(most, value));
