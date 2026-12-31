import { type Body, nearestSpot } from './bodies-apart.ts';
import { far, isBetween, isShutIn, type Way } from './shut-in.ts';
import { type Pace, type Place, type Push, walk } from './walk.ts';

/*
 * How a player gets about other players. They are as solid as animals, but whoever keeps pushing at them gets through, so
 * that nobody can be shut in. Nobody is ever moved by someone else: each only takes steps of their own.
 */

/** The numbers for getting through other players. */
export interface PassingRules {
  /** After pushing for so long without getting away, a player gets through. */
  pushSeconds: number;
  /** And after so long at the latest, also where others only leave a way out that they don't find. */
  patienceSeconds: number;
  /** They have got away once they are this far from where someone first held them up. */
  awayMetres: number;
  /** A pause up to this long is only a tap, and counts as pushing. */
  pauseSeconds: number;
  /** Standing still for so long makes all of the pushing forgotten. */
  forgetSeconds: number;
  /** The share of a walk at which someone starts to get through, */
  slowShare: number;
  /** and after how long their full pace is back. */
  fullPaceSeconds: number;
  /** After being clear of everyone for so long, others are solid again. */
  clearSeconds: number;
}

/** How far a player is with getting through others. In seconds. */
export interface Passing {
  /** For how long they have pushed since someone held them up. */
  pushed: number;
  /** Where that was. */
  at?: Way;
  /** Where the same steps would have led them by now without the other players. */
  alone?: Place;
  /** How long they had pushed when it was last looked at whether others shut them in. */
  looked?: number;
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
  if (step.out) {
    const place = stepOut(from, step, pace, seconds, { bodies, players });
    return { place, passing: isClearOf(place, players, pace) ? AT_REST : before };
  }
  if (rules && before.through !== undefined && isGoing) {
    const place = walk(from, step, passingPace(pace, rules, before.through), seconds, bodies);
    const clear = isClearOf(place, players, pace) ? before.clear + seconds : 0;
    // Stryker disable next-line EqualityOperator: nobody is exactly so far away
    const isAway = !before.at || far(place, before.at) > rules.awayMetres;
    // One who is clear for a moment in the middle of the others isn't out yet.
    // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
    const isOut = clear >= rules.clearSeconds * (isAway ? 1 : NOT_AWAY);
    const { still: _, ...rest } = before;
    return {
      place,
      passing: isOut ? AT_REST : { ...rest, through: before.through + seconds, clear },
    };
  }
  const place = walk(from, step, pace, seconds, [...bodies, ...players]);
  if (!rules) return { place, passing: AT_REST };
  if (!isGoing) {
    if (before.through === undefined) return { place, passing: standing(before, rules, seconds) };
    if (!isClearOf(place, players, pace)) return { place, passing: before };
    // One who only taps goes on as they were. For one who stops, others are solid again.
    const { through: _, ...rest } = before;
    const still = (before.still ?? 0) + seconds;
    // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
    if (still <= rules.pauseSeconds) return { place, passing: { ...before, still } };
    return { place, passing: { ...rest, pushed: rules.pushSeconds, looked: 0, still, clear: 0 } };
  }
  if (players.length === 0) return { place, passing: AT_REST };
  const { at = from } = before;
  const alone = walk(before.alone ?? from, step, pace, seconds, bodies);
  const isHeldUp = alone.x !== place.x || alone.z !== place.z;
  // Stryker disable next-line EqualityOperator: nobody is exactly so far away
  if (!isHeldUp || far(place, at) > rules.awayMetres) return { place, passing: AT_REST };
  const pushed = before.pushed + seconds;
  const { looked = 0 } = before;
  const passing = { pushed, at: { x: at.x, z: at.z }, alone, looked, clear: 0 };
  const through = { ...passing, pushed: 0, looked: 0, through: 0 };
  // Whoever goes to and fro between others for so long finds no way out, though there may be one.
  // Stryker disable next-line EqualityOperator: nobody is exactly so far away
  const isWellAway = far(alone, at) > rules.awayMetres * WELL_AWAY;
  const isLost = isWellAway && isBetween(at, players, rules.awayMetres);
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  if (pushed >= rules.patienceSeconds && isLost) return { place, passing: through };
  // Looking ahead costs something, so that is only done now and then.
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  if (pushed < rules.pushSeconds || pushed - looked < LOOKS_AGAIN_SECONDS)
    return { place, passing };
  const onTheWhole = { x: alone.x - at.x, z: alone.z - at.z };
  const isHeld = isShutIn(place, onTheWhole, pace, rules.awayMetres, { bodies, players });
  return { place, passing: isHeld ? through : { ...passing, looked: pushed } };
}

const LOOKS_AGAIN_SECONDS = 0.5;
/** They would be so many times further away without the others, or it isn't those who hold them. */
const WELL_AWAY = 1.5;
/** So many times longer others stay open for one who is clear of them, but hasn't got away. */
const NOT_AWAY = 4;

/** How far someone is who stands still. A tap counts as pushing, and after that they forget it little by little. */
function standing(before: Passing, rules: PassingRules, seconds: number): Passing {
  if (before.pushed === 0) return AT_REST;
  const still = (before.still ?? 0) + seconds;
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  if (still <= rules.pauseSeconds) return { ...before, pushed: before.pushed + seconds, still };
  const left = rules.forgetSeconds - still;
  // Stryker disable next-line EqualityOperator: a tick more or less makes no difference
  if (left <= 0) return AT_REST;
  return { ...before, pushed: (before.pushed * left) / (left + seconds), looked: 0, still };
}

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
