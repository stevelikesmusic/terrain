import { type Body, nearestSpot } from './bodies-apart.ts';
import { type Pace, type Place, type Push, walk } from './walk.ts';

/*
 * How a player gets about other players. They are as solid as animals, but whoever keeps pushing at them gets through, so
 * that nobody can be shut in. Nobody is ever moved by someone else: each only takes steps of their own.
 */

/** The numbers for getting through other players. */
export interface PassingRules {
  /** After pushing for so long, a player gets through. */
  pushSeconds: number;
  /** A pause up to this long is still tapping, and takes nothing away. */
  pauseSeconds: number;
  /** Standing still for so long makes all of that forgotten. */
  forgetSeconds: number;
  /** It counts as pushing when friends leave less than this share of the way that was asked for. */
  pushShare: number;
  /** The share of a walk at which someone starts to get through, */
  slowShare: number;
  /** and after how long their full pace is back. */
  fullPaceSeconds: number;
  /** After being clear of everyone for so long, others are solid again. */
  clearSeconds: number;
}

/** How far a player is with getting through others. In seconds. */
export interface Passing {
  /** For how long they have pushed at someone. */
  pushed: number;
  /** For how long they have stood still since. Left out while they push. */
  still?: number;
  /** For how long they have been getting through. Left out while others are solid. */
  through?: number;
  /** For how long they have been clear of others since. */
  clear: number;
}

/** Everyone who is in the way: animals and the like, and the other players. */
export interface Others {
  bodies: readonly Body[];
  players: readonly Body[];
}

interface Way {
  x: number;
  z: number;
}

/** A player whom nobody holds. */
export const AT_REST: Passing = { pushed: 0, clear: 0 };

/** Metres. Less than this is only what is lost in adding up places. */
const HARDLY = 1e-6;
/** So many ways out are tried, evenly all round, and for so long each. */
const WAYS_OUT = 16;
const MOST_SECONDS_OUT = 2;
/** The share of a walk at which a player steps out of another. */
const GENTLY = 0.5;

/** Whether a creature here is in none of these bodies. It may touch them. */
export const isClearOf = (place: Place, others: readonly Body[], { roomMetres = 0 }: Pace) =>
  others.every((body) => {
    const { x, z } = nearestSpot(place, body);
    // Stryker disable next-line EqualityOperator: nobody is exactly so far away
    return Math.hypot(place.x - x, place.z - z) > body.room + roomMetres - HARDLY;
  });

/**
 * One tick of a player's movement among others. The server and the device both use this. A step without a push is for one
 * who stands still, and a step `out` leads one who let go out of the player they are in.
 */
export function stepAmong(
  from: Place,
  step: Push & { out?: boolean },
  pace: Pace,
  seconds: number,
  { bodies, players }: Others,
  before: Passing,
): { place: Place; passing: Passing } {
  const { passing: rules } = pace;
  const isGoing = step.x !== 0 || step.z !== 0;
  if (rules && before.through !== undefined && isGoing && !step.out) {
    const slowly = passingPace(pace, rules, before.through);
    const place = walk(from, step, slowly, seconds, bodies);
    const clear = isClearOf(place, players, pace) ? before.clear + seconds : 0;
    // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
    const isOver = clear >= rules.clearSeconds;
    const passing = { pushed: 0, through: before.through + seconds, clear };
    return { place, passing: isOver ? AT_REST : passing };
  }
  if (step.out) {
    const place = stepOut(from, step, pace, seconds, { bodies, players });
    return { place, passing: isClearOf(place, players, pace) ? AT_REST : before };
  }
  const place = walk(from, step, pace, seconds, [...bodies, ...players]);
  if (!rules) return { place, passing: AT_REST };
  if (!isGoing) {
    if (before.through === undefined) return { place, passing: forgetting(before, rules, seconds) };
    // Others are solid again at once. But one who only taps goes on where they were.
    const passing = { pushed: rules.pushSeconds, still: seconds, clear: 0 };
    return { place, passing: isClearOf(place, players, pace) ? passing : before };
  }
  // Stryker disable next-line ConditionalExpression,EqualityOperator: this only saves work
  const free = players.length > 0 ? walk(from, step, pace, seconds, bodies) : place;
  const pushed = pushedFor(before.pushed, along(from, place, step), along(from, free, step));
  if (pushed === 0) return { place, passing: AT_REST };
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  return { place, passing: pushed < rules.pushSeconds ? { pushed, clear: 0 } : THROUGH };

  /**
   * One who is shut in goes to and fro, so what counts is how far they get on the whole. Each tick with less than the
   * share adds to the time, and each with more takes from it.
   */
  function pushedFor(sofar: number, got: number, wanted: number) {
    // Stryker disable next-line EqualityOperator: no step goes exactly so far
    const share = wanted > HARDLY ? got / wanted : 1;
    return Math.max(0, sofar + seconds * (1 - share / (rules as PassingRules).pushShare));
  }
}

/** How much is left of the pushing of someone who stands still. */
function forgetting(before: Passing, rules: PassingRules, seconds: number): Passing {
  const { pushSeconds, pauseSeconds, forgetSeconds } = rules;
  const still = (before.still ?? 0) + seconds;
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  const lost = still > pauseSeconds ? (seconds * pushSeconds) / (forgetSeconds - pauseSeconds) : 0;
  const pushed = before.pushed - lost;
  return pushed > 0 ? { pushed, still, clear: 0 } : AT_REST;
}

const THROUGH: Passing = { pushed: 0, through: 0, clear: 0 };

/** How much of a step went the way that was asked for, only to be compared with another for the same push. */
const along = (from: Place, to: Place, { x, z }: Way) => (to.x - from.x) * x + (to.z - from.z) * z;

/** How fast someone gets through who has been at it for so long. */
function passingPace(pace: Pace, { slowShare, fullPaceSeconds }: PassingRules, since: number) {
  const { walkMetresPerSecond, runMetresPerSecond, swimming } = pace;
  const back = Math.min(1, since / fullPaceSeconds);
  const from = (slow: number, full: number) => slow * slowShare + (full - slow * slowShare) * back;
  return {
    ...pace,
    walkMetresPerSecond: from(walkMetresPerSecond, walkMetresPerSecond),
    runMetresPerSecond: from(walkMetresPerSecond, runMetresPerSecond),
    ...(swimming && {
      swimming: {
        ...swimming,
        metresPerSecond: from(swimming.metresPerSecond, swimming.metresPerSecond),
      },
    }),
  };
}

/** A step out of the players that a creature is in. Only those give way, and nobody else does. */
const stepOut = (from: Place, way: Way, pace: Pace, seconds: number, others: Others) => {
  const solid = others.players.filter((player) => isClearOf(from, [player], pace));
  return walk(from, { ...way, run: false }, pace, seconds, [...others.bodies, ...solid]);
};

/** The push that leads out of these players soonest without getting into anything else. Undefined when none does. */
export function wayOutOf(
  from: Place,
  pace: Pace,
  seconds: number,
  others: Others,
): Way | undefined {
  const ways = Array.from({ length: WAYS_OUT }, (_, i) => {
    const turn = (2 * Math.PI * i) / WAYS_OUT;
    return { x: Math.sin(turn) * GENTLY, z: Math.cos(turn) * GENTLY };
  });
  let places = ways.map((way) => ({ way, place: from }));
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  for (let tick = 0; tick < MOST_SECONDS_OUT / seconds; tick++) {
    places = places.map(({ way, place }) => ({
      way,
      place: stepOut(place, way, pace, seconds, others),
    }));
    const out = places.find(({ place }) => isClearOf(place, others.players, pace));
    if (out) return out.way;
  }
  return undefined;
}
