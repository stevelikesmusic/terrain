import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import { FURTHEST, type Limb, reachBeside } from '@terrain/shared/movement/stance.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { legOverlap } from './overlap.ts';
import { type Hold, kneeOf, legVolumes, type StandingLeg } from './standing.ts';

export interface WalkSettings extends Pick<Tuning, 'stride'> {
  /** How often each leg steps at a full run. */
  mostStepsPerSecond: number;
}

/** Share of the time that a foot is on the ground in the slowest walk. */
const SLOW_ON_GROUND = 0.7;
/** How high a foot is lifted at a full run, as a share of its leg. */
const LIFT = 0.18;

export interface Step {
  /** Metres that the body goes in one cycle. */
  stride: number;
  /** Share of the time that a foot is on the ground. */
  share: number;
}

/**
 * How a creature steps, from 0 (resting) to 1 (a full run). Feet sweep over less ground when `tight` is below 1. When
 * there is time for it that means more and shorter steps, and else less time on the ground. The speed stays the same.
 */
export function stepAt(
  effort: number,
  longest: number,
  tight: number,
  { stride: { onGround } }: WalkSettings,
): Step {
  const share = SLOW_ON_GROUND + (onGround - SLOW_ON_GROUND) * effort;
  const free = longest * Math.min(Math.sqrt(effort), onGround / share);
  const stride = Math.max(free * tight, longest * effort);
  return { stride, share: (share * free * tight) / stride };
}

export const ease = (done: number) => done ** 2 * (3 - 2 * done);
export const liftOf = (limb: Limb, done: number, effort: number) =>
  Math.sin(Math.PI * done) * limb.length * LIFT * (0.4 + 0.6 * effort);

/** Where a pair of feet goes while the body walks. Seen from the creature, on its left. */
export interface Lane {
  hip: Point;
  ankle: Point;
  hold: Hold;
}

/** How far ahead of its hip a foot can stand when the body has sunk by this much. */
export const roomAt = (limb: Limb, { hip, ankle }: Lane, sunk: number) =>
  reachBeside(limb, Math.hypot(ankle.x - hip.x, hip.y - sunk - ankle.y));

/** How far the body must sink for a foot to stand this far ahead of its hip. */
export function sinkFor(limb: Limb, { hip, ankle }: Lane, ahead: number) {
  const down = reachBeside(limb, Math.hypot(ankle.x - hip.x, ahead));
  return Math.max(0, hip.y - ankle.y - down);
}

/** Where a foot belongs. The longer its steps, the closer that is to right below the hip. */
export function homeOf(limb: Limb, lane: Lane, sunk: number, sweep: number): Point {
  const spare = Math.max(0, roomAt(limb, lane, sunk) - sweep / 2);
  const { ankle, hip } = lane;
  return { ...ankle, z: hip.z + clamp(ankle.z - hip.z, -spare, spare) };
}

export const mostReach = (limb: Limb) => (FURTHEST + 0.01) * limb.length;

export interface Pair {
  limb: Limb;
  /** How it stands, or hangs. */
  rest: Lane;
  walks: boolean;
}

export interface Herd {
  pairs: Pair[];
  trunk: Volume[];
  /** How far the body can sink. */
  room: number;
  longest: number;
  settings: WalkSettings;
}

/** How a body moves its legs. Worked out once for each design. */
export interface Gait {
  /** Below 1, feet sweep over less ground than they could. */
  tight: number;
  /** For each pair, when it steps, as a share of the cycle. The right leg is half a cycle later. */
  offsets: number[];
  lanes: Lane[];
}

/** Ways to move in which legs are checked: how hard, which way, and how much it turns in one second. */
const MOTIONS = [
  { effort: 0.1, way: 1, spin: 0 },
  { effort: 0.35, way: 1, spin: 0 },
  { effort: 1, way: 1, spin: 0 },
  { effort: 0.35, way: 1, spin: 3 },
  { effort: 0, way: 0, spin: 3 },
];
const MOMENTS = Array.from({ length: 10 }, (_, i) => i / 10);
/** On a straight line the second half of a cycle mirrors the first. */
const momentsOf = ({ spin }: Motion) => (spin === 0 ? MOMENTS.slice(0, 5) : MOMENTS);
const MOTION_AT = MOTIONS.flatMap((motion, m) => momentsOf(motion).map(() => m));
/** How much further out than at rest a foot may walk, as a share of its leg. */
const ASIDE = [0, 0.08, 0.16, 0.25, 0.35, 0.45];
const KNEES_OUT = [1, 3];
/** Where a foot is tucked, as shares of its leg: out, down and ahead. */
const TUCKED = [0.1, 0.25, 0.4].flatMap((x) =>
  [0.45, 0.25, 0.1].flatMap((y) => [-0.3, 0.3, -0.45].map((z) => ({ x, y: -y, z }))),
);
/** From lively to careful. A pair steps this much later than the one behind it, for each step length between them. */
const DELAYS = [Number.POSITIVE_INFINITY, 0.5, 0.2, 0];
const TIGHT = [1, 0.8, 0.62];
/** How far front feet reach forward and rear feet back, as a share of their legs. */
const FANS = [0, 0.15, 0.3];
/** Legs keep at least this far apart. */
const CLEAR_BY = 0.005;
/** What it costs to look less natural, in metres of touching. */
const ODD = { aside: 0.05, delay: 0.002, tight: 0.01, fan: 0.004 };
/** More are hardly ever better, and each takes time. */
const MOST_TRIED = 8;
/** So little touching is not worth another look. */
const CLEAR_ENOUGH = 0.0002;

/** One way for a pair of legs to move: everything it is made of, at each moment. */
interface Path {
  lane: Lane;
  odd: number;
  moments: Volume[][];
}

/** The most natural way to walk in which legs stay clear of everything else. Hanging legs fit in what room is left. */
export function gaitOf(all: Herd): Gait {
  const herd = { ...all, pairs: all.pairs.filter(({ walks }) => walks) };
  const { tight, offsets, lanes } = walkOf(herd);
  const whole = all.pairs.map((pair) => {
    const at = herd.pairs.indexOf(pair);
    return { lane: lanes[at] ?? pair.rest, offset: offsets[at] ?? 0 };
  });
  const settled = lanesOf(all, {
    tight,
    offsets: whole.map(({ offset }) => offset),
    start: whole.map(({ lane }) => lane),
    moves: ({ walks }) => !walks,
  });
  return { tight, offsets: whole.map(({ offset }) => offset), lanes: settled.lanes };
}

/** The same, for legs that all walk. */
function walkOf(herd: Herd): Gait {
  const { pairs, longest } = herd;
  const ways = TIGHT.flatMap((tight, t) =>
    DELAYS.flatMap((delay, d) =>
      FANS.map((fan, f) => ({
        tight,
        delay,
        fan,
        odd: t * ODD.tight + d * ODD.delay + f * ODD.fan,
      })),
    ),
  ).sort((a, b) => a.odd - b.odd);
  let best: { cost: number; gait: Gait } | undefined;
  for (const { tight, delay, fan, odd } of ways.slice(0, pairs.length > 1 ? MOST_TRIED : 1)) {
    if (best && best.cost <= odd + CLEAR_ENOUGH) break;
    let offset = 0;
    const offsets = pairs.map(({ rest }, i) => {
      const behind = pairs[i - 1];
      if (behind)
        offset += Math.min(
          0.5,
          delay * Math.max(0, (rest.hip.z - behind.rest.hip.z) / longest) || 0,
        );
      return offset;
    });
    const middle = (pairs.length - 1) / 2;
    const start = pairs.map(({ limb, rest }, i) => {
      const ahead = middle > 0 ? ((i - middle) / middle) * fan * limb.length : 0;
      return { ...rest, ankle: { ...rest.ankle, z: rest.ankle.z + ahead } };
    });
    const most = best ? best.cost - odd : Number.POSITIVE_INFINITY;
    const found = lanesOf(herd, { tight, offsets, start, moves: () => true, most });
    if (!best || found.cost + odd < best.cost)
      best = { cost: found.cost + odd, gait: { tight, offsets, lanes: found.lanes } };
  }
  return best?.gait as Gait;
}

interface Search {
  tight: number;
  offsets: number[];
  start: Lane[];
  moves: (pair: Pair) => boolean;
  /** Stop looking when it is sure to cost more than this. */
  most?: number;
}

/** The most natural lane for each pair, walking like this, and what they cost in all. */
function lanesOf(herd: Herd, { tight, offsets, start, moves, most = Infinity }: Search) {
  const { trunk } = herd;
  const pairs = herd.pairs.map((pair, i) => ({
    ...pair,
    offset: offsets[i] as number,
    tight,
    rest: start[i] as Lane,
  }));
  const lanes = pairs.map(({ rest }) => rest);
  const sinks = () =>
    MOTIONS.map((motion) => {
      const { share, stride } = stepOf(motion, herd, tight);
      const wished = pairs.map(({ limb, walks }, i) =>
        walks ? sinkFor(limb, lanes[i] as Lane, (stride * share) / 2) : 0,
      );
      return Math.min(herd.room, Math.max(0, ...wished));
    });
  let cost = 0;
  let paths = pairs.map((pair, i) => pathOf(pair, lanes[i] as Lane, 0, sinks(), herd));
  for (let round = 0; round < 3; round++) {
    const sunk = sinks();
    paths = paths.map(({ lane, odd }, i) => pathOf(pairs[i] as Stepping, lane, odd, sunk, herd));
    let changed = false;
    cost = 0;
    // Long legs first: they have the least choice.
    const order = pairs.map((_, i) => i).sort((a, b) => lengthOf(pairs[b]) - lengthOf(pairs[a]));
    for (const i of order) {
      const pair = pairs[i] as Stepping;
      if (!moves(pair)) continue;
      const others = paths.filter((_, n) => n !== i);
      let best: Path | undefined;
      let least = Number.POSITIVE_INFINITY;
      const now = { lane: lanes[i] as Lane, odd: paths[i]?.odd ?? 0 };
      for (const { lane, odd } of [now, ...choices(pair)]) {
        if (odd >= least) continue;
        const path = pathOf(pair, lane, odd, sunk, herd);
        const cost = odd + touched(path, others, trunk, sunk, least - odd);
        if (cost < least) [best, least] = [path, cost];
      }
      if (!best) continue;
      cost += least;
      if (best.lane !== lanes[i]) changed = true;
      lanes[i] = best.lane;
      paths[i] = best;
    }
    if (!changed || cost > 2 * most) break;
  }
  return { lanes, cost };
}

const lengthOf = (pair: Pair | undefined) => pair?.limb.length ?? 0;

/** Every way this pair could move, with how odd it looks. */
function choices({ limb, rest, walks }: Pair): { lane: Lane; odd: number }[] {
  const found = [{ lane: rest, odd: 0 }];
  const { hip, ankle, hold } = rest;
  if (walks)
    for (const aside of ASIDE)
      for (const out of KNEES_OUT) {
        const lane = {
          hip,
          ankle: { ...ankle, x: ankle.x + aside * limb.length },
          hold: { ...hold, out },
        };
        // It must still be able to stand and to step.
        if (roomAt(limb, lane, 0) + 1e-9 < 0.15 * limb.length && aside > 0) continue;
        found.push({ lane, odd: ODD.aside * aside + 0.001 * out });
      }
  else
    TUCKED.forEach((way, i) => {
      const at = add(hip, way, limb.length);
      found.push({
        lane: { hip, ankle: { ...at, y: Math.max(at.y, ankle.y) }, hold: { ...hold, out: 1 } },
        odd: -0.01 + 0.0002 * i,
      });
    });
  return found.sort((a, b) => a.odd - b.odd);
}

interface Stepping extends Pair {
  offset: number;
  tight: number;
}
type Motion = (typeof MOTIONS)[number];

/** How feet turn on the spot, in metres a second, is what sets their steps. */
function paceOf({ effort, spin }: Motion, { pairs, longest, settings }: Herd) {
  const full = longest * settings.mostStepsPerSecond;
  if (effort > 0) return { full, pace: effort * full };
  const reach = Math.max(
    0,
    ...pairs.map(({ rest: { ankle }, walks }) => (walks ? Math.hypot(ankle.x, ankle.z) : 0)),
  );
  return { full, pace: reach * spin };
}

function stepOf(motion: Motion, herd: Herd, tight: number) {
  const { full, pace } = paceOf(motion, herd);
  const effort = Math.min(1, pace / full);
  const step = stepAt(effort, herd.longest, tight, herd.settings);
  return { ...step, effort, seconds: step.stride / pace, forward: motion.way * pace };
}

function pathOf(pair: Stepping, lane: Lane, odd: number, sunk: number[], herd: Herd): Path {
  const { limb, offset, walks } = pair;
  const moments = MOTIONS.flatMap((motion, m) => {
    const low = sunk[m] as number;
    const { share, stride, effort, seconds, forward } = stepOf(motion, herd, pair.tight);
    const down = Math.min(share, (2 * roomAt(limb, lane, low)) / stride);
    const home = homeOf(limb, lane, low, stride * down);
    const hip = { ...lane.hip, y: lane.hip.y - low };
    /** Where a place that was right for the body this long ago is now, seen from the creature. */
    const since = (spot: Point, time: number): Point => {
      const turned = motion.spin * time;
      const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
      const [far, near] = [
        forward * time * Math.sin(turned / 2),
        forward * time * Math.cos(turned / 2),
      ];
      const [dx, dz] = [spot.x - far, spot.z - near];
      return { x: dx * cos - dz * sin, y: spot.y, z: dx * sin + dz * cos };
    };
    return momentsOf(motion).map((moment) =>
      ([1, -1] as const).flatMap((side) => {
        const phase = (moment + offset + (side === 1 ? 0 : 0.5)) % 1;
        const at = { ...home, x: home.x * side };
        let ankle = { ...lane.ankle, y: lane.ankle.y - low };
        if (walks) {
          const last = since(at, (phase - down / 2) * seconds);
          const next = since(at, (phase - 1 - down / 2) * seconds);
          const done = phase < down ? 0 : (phase - down) / (1 - down);
          const eased = ease(done);
          ankle = {
            x: (last.x + (next.x - last.x) * eased) * side,
            y: home.y + liftOf(limb, done, effort),
            z: last.z + (next.z - last.z) * eased,
          };
        }
        return legVolumes(legOf(limb, hip, ankle, lane.hold, side), limb);
      }),
    );
  });
  return { lane, odd, moments };
}

/** A leg from here to there, no longer than it is. */
export function legOf(
  limb: Limb,
  hip: Point,
  wished: Point,
  hold: Hold,
  side: 1 | -1,
): StandingLeg {
  const line = add(wished, hip, -1);
  const far = Math.hypot(line.x, line.y, line.z);
  const ankle = far > mostReach(limb) ? add(hip, line, mostReach(limb) / far) : wished;
  const mirror = (point: Point) => ({ ...point, x: point.x * side });
  return {
    id: limb.id,
    side: side === 1 ? 'left' : 'right',
    hip: mirror(hip),
    knee: mirror(kneeOf(limb, hip, ankle, hold)),
    ankle: mirror(ankle),
    onGround: true,
  };
}

/** How far one piece reaches into another, with room to spare. Most are nowhere near each other, which is quick to see. */
function reachInto(a: Volume, b: Volume) {
  const x = a.from.x + a.to.x - b.from.x - b.to.x;
  const y = a.from.y + a.to.y - b.from.y - b.to.y;
  const z = a.from.z + a.to.z - b.from.z - b.to.z;
  const far = sizeOf(a) + sizeOf(b) + 2 * CLEAR_BY;
  if (x * x + y * y + z * z > far * far) return 0;
  return Math.max(0, legOverlap(a, b) + CLEAR_BY);
}

/** Twice the radius of a ball that holds it. */
const sizeOf = ({ from, to, fromRadius, toRadius, tall }: Volume) =>
  Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) +
  2 * Math.max(fromRadius, toRadius) * Math.max(1, tall);

/** Metres that this pair reaches into anything, on average over all moments. Stops counting at `most`. */
function touched(path: Path, others: Path[], trunk: Volume[], sunk: number[], most: number) {
  const enough = most * path.moments.length;
  let sum = 0;
  for (const [m, own] of path.moments.entries()) {
    const low = sunk[MOTION_AT[m] as number] as number;
    for (const piece of own) {
      // The body is where it was, and the leg is held that much higher.
      const lifted = {
        ...piece,
        from: { ...piece.from, y: piece.from.y + low },
        to: { ...piece.to, y: piece.to.y + low },
      };
      for (const part of trunk) sum += reachInto(lifted, part);
      for (const other of others)
        for (const theirs of other.moments[m] as Volume[]) sum += reachInto(piece, theirs);
      for (const twin of own) sum += reachInto(piece, twin) / 2;
      if (sum >= enough) return Number.POSITIVE_INFINITY;
    }
  }
  return sum / path.moments.length;
}
