import { type Body, nearestSpot } from './bodies-apart.ts';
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
  if (step.out) {
    const place = stepOut(from, step, pace, seconds, { bodies, players });
    return { place, passing: isClearOf(place, players, pace) ? AT_REST : before };
  }
  if (rules && before.through !== undefined && isGoing) {
    const place = walk(from, step, passingPace(pace, rules, before.through), seconds, bodies);
    const clear = isClearOf(place, players, pace) ? before.clear + seconds : 0;
    const isAway = !before.at || far(place, before.at) > rules.awayMetres;
    // One who is clear for a moment in the middle of the others isn't out yet.
    const isOut = clear >= rules.clearSeconds * (isAway ? 1 : NOT_AWAY);
    return {
      place,
      passing: isOut ? AT_REST : { ...before, through: before.through + seconds, clear },
    };
  }
  const place = walk(from, step, pace, seconds, [...bodies, ...players]);
  if (!rules) return { place, passing: AT_REST };
  if (!isGoing) {
    if (before.through === undefined) return { place, passing: standing(before, rules, seconds) };
    // Others are solid again at once. But one who only taps goes on where they were.
    const { through: _, ...rest } = before;
    const passing = { ...rest, pushed: rules.pushSeconds, looked: 0, still: seconds, clear: 0 };
    return { place, passing: isClearOf(place, players, pace) ? passing : before };
  }
  if (players.length === 0) return { place, passing: AT_REST };
  const { at = from } = before;
  const alone = walk(before.alone ?? from, step, pace, seconds, bodies);
  const isHeldUp = before.at !== undefined || alone.x !== place.x || alone.z !== place.z;
  if (!isHeldUp || far(place, at) > rules.awayMetres) return { place, passing: AT_REST };
  const pushed = before.pushed + seconds;
  const { looked = 0 } = before;
  const passing = { pushed, at: { x: at.x, z: at.z }, alone, looked, clear: 0 };
  const through = { ...passing, pushed: 0, looked: 0, through: 0 };
  // Whoever goes to and fro between others for so long finds no way out, though there may be one.
  const isLost =
    far(alone, at) > rules.awayMetres * WELL_AWAY && isBetween(at, players, rules.awayMetres);
  if (pushed >= rules.patienceSeconds && isLost) return { place, passing: through };
  // Looking ahead costs something, so that is only done now and then.
  if (pushed < rules.pushSeconds || pushed - looked < LOOKS_AGAIN_SECONDS)
    return { place, passing };
  const isShut = (way: Way) => isShutThere(place, way, pace, rules.awayMetres, { bodies, players });
  const onTheWhole = { x: alone.x - at.x, z: alone.z - at.z };
  const isHeld = isShut(onTheWhole) || WAYS_AWAY.filter(isShut).length >= SHUT;
  return { place, passing: isHeld ? through : { ...passing, looked: pushed } };
}

const LOOKS_AGAIN_SECONDS = 0.5;
/** They would be so many times further away without the others, or it isn't those who hold them. */
const WELL_AWAY = 1.5;
/** So many times longer others stay open for one who is clear of them, but hasn't got away. */
const NOT_AWAY = 4;

/** Whether two others are so near on opposite sides. */
const isBetween = (place: Way, players: readonly Body[], metres: number) => {
  const near = players.filter((player) => far(place, player) < metres);
  return near.some((a) =>
    near.some((b) => (a.x - place.x) * (b.x - place.x) + (a.z - place.z) * (b.z - place.z) < 0),
  );
};

/** Someone is shut in when other players shut at least so many of these ways, evenly all round. */
const SHUT = 3;
const WAYS_AWAY = Array.from({ length: 8 }, (_, i) => {
  const turn = (2 * Math.PI * i) / 8;
  return { x: Math.sin(turn), z: Math.cos(turn) };
});
/** Looking ahead, this much is walked at a time, in seconds, and so often at most. */
const STRIDE = 0.1;
const LOOKS_AHEAD = 40;
/** To go round others takes at most so many times longer than the same way without them. */
const ROUND_OTHERS = 3;

/** Whether other players keep one from getting away who goes on this way. Without them, it has to lead away. */
function isShutThere(
  from: Place,
  { x, z }: Way,
  pace: Pace,
  away: number,
  { bodies, players }: Others,
): boolean {
  const long = Math.hypot(x, z) || 1;
  const push = { x: x / long, z: z / long, run: false };
  const strides = (others: readonly Body[], most: number) => {
    let place = from;
    let count = 0;
    for (; count < most && far(place, from) < away; count++)
      place = walk(place, push, pace, STRIDE, others);
    return count;
  };
  const alone = strides(bodies, LOOKS_AHEAD);
  const most = alone * ROUND_OTHERS;
  return alone < LOOKS_AHEAD && strides([...bodies, ...players], most) === most;
}

const far = (a: Way, b: Way) => Math.hypot(a.x - b.x, a.z - b.z);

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
