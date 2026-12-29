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

/** How long steps are, and the share of the time that a foot is on the ground, from 0 (resting) to 1 (a full run). */
export function stepAt(effort: number, longest: number, { stride: { onGround } }: WalkSettings) {
  const share = SLOW_ON_GROUND + (onGround - SLOW_ON_GROUND) * effort;
  return { share, stride: longest * Math.min(Math.sqrt(effort), onGround / share) };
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
  /** When it steps, as a share of the cycle. The right leg is half a cycle later. */
  offset: number;
  /** How it stands, or hangs. */
  rest: Lane;
  walks: boolean;
}

interface Herd {
  pairs: Pair[];
  trunk: Volume[];
  /** How far the body can sink. */
  room: number;
  longest: number;
  settings: WalkSettings;
}

/** Moments at which legs are checked. */
const EFFORTS = [0.1, 0.4, 1];
const MOMENTS = Array.from({ length: 12 }, (_, i) => i / 12);
/** How much further out than at rest a foot may walk, as a share of its leg. */
const ASIDE = [0, 0.08, 0.16, 0.25, 0.35, 0.45];
const KNEES_OUT = [1, 3];
/** Where a foot is tucked, as shares of its leg: out, down and ahead. */
const TUCKED = [0.1, 0.25, 0.4].flatMap((x) =>
  [0.45, 0.25, 0.1].flatMap((y) => [-0.3, 0.3, -0.45].map((z) => ({ x, y: -y, z }))),
);
/** Legs keep at least this far apart. */
const CLEAR_BY = 0.005;
/** What it costs to have a foot this much further out, in metres of touching. */
const ODD = 0.05;

/** One way for a pair of legs to move: everything it is made of, at each moment. */
interface Path {
  lane: Lane;
  odd: number;
  moments: Volume[][];
}

/** The most natural lane for each pair in which its legs stay clear of everything else, for good. */
export function lanesOf(herd: Herd): Lane[] {
  const { pairs, trunk, longest, settings } = herd;
  const lanes = pairs.map(({ rest }) => rest);
  const sinks = () =>
    EFFORTS.map((effort) => {
      const { share, stride } = stepAt(effort, longest, settings);
      const wished = pairs.map(({ limb, walks }, i) =>
        walks ? sinkFor(limb, lanes[i] as Lane, (stride * share) / 2) : 0,
      );
      return Math.min(herd.room, Math.max(0, ...wished));
    });
  const body = trunk;
  let paths = pairs.map((pair, i) => pathOf(pair, lanes[i] as Lane, 0, sinks(), herd));
  for (let round = 0; round < 3; round++) {
    const sunk = sinks();
    paths = paths.map(({ lane, odd }, i) => pathOf(pairs[i] as Pair, lane, odd, sunk, herd));
    let changed = false;
    // Hanging legs last: they fit in what room is left.
    const order = pairs.map((_, i) => i).sort((a, b) => rank(pairs[b]) - rank(pairs[a]));
    for (const i of order) {
      const pair = pairs[i] as Pair;
      const others = paths.filter((_, n) => n !== i);
      let best: Path | undefined;
      let least = Number.POSITIVE_INFINITY;
      for (const { lane, odd } of choices(pair)) {
        if (odd >= least) continue;
        const path = pathOf(pair, lane, odd, sunk, herd);
        const cost = odd + touched(path, others, body, sunk, least - odd);
        if (cost < least) [best, least] = [path, cost];
      }
      if (!best) continue;
      if (best.lane !== lanes[i]) changed = true;
      lanes[i] = best.lane;
      paths[i] = best;
    }
    if (!changed) break;
  }
  return lanes;
}

const rank = (pair: Pair | undefined) => (pair?.walks ? 100 : 0) - (pair?.limb.length ?? 0);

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
        found.push({ lane, odd: ODD * aside + 0.001 * out });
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

function pathOf(pair: Pair, lane: Lane, odd: number, sunk: number[], herd: Herd): Path {
  const { limb, offset, walks } = pair;
  const moments = EFFORTS.flatMap((effort, e) => {
    const low = sunk[e] as number;
    const { share, stride } = stepAt(effort, herd.longest, herd.settings);
    const down = Math.min(share, (2 * roomAt(limb, lane, low)) / stride);
    const home = homeOf(limb, lane, low, stride * down);
    return MOMENTS.map((moment) => {
      const legs = ([1, -1] as const).flatMap((side) => {
        const hip = { ...lane.hip, y: lane.hip.y - low };
        const phase = (moment + offset + (side === 1 ? 0 : 0.5)) % 1;
        const ankle = walks
          ? footAt(limb, home, phase, down, stride, effort)
          : { ...lane.ankle, y: lane.ankle.y - low };
        return legVolumes(legOf(limb, hip, ankle, lane.hold, side), limb);
      });
      return legs;
    });
  });
  return { lane, odd, moments };
}

/** Where a foot is at this phase of a steady walk, seen from the creature. */
function footAt(
  limb: Limb,
  home: Point,
  phase: number,
  down: number,
  stride: number,
  effort: number,
): Point {
  const front = home.z + (down * stride) / 2;
  if (phase < down) return { ...home, z: front - phase * stride };
  const done = (phase - down) / (1 - down);
  const back = front - down * stride;
  return {
    ...home,
    y: home.y + liftOf(limb, done, effort),
    z: back + ease(done) * stride - (phase - down) * stride,
  };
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

/** Metres that this pair reaches into anything, on average over all moments. Stops counting at `most`. */
function touched(path: Path, others: Path[], trunk: Volume[], sunk: number[], most: number) {
  const enough = most * path.moments.length;
  let sum = 0;
  for (const [m, own] of path.moments.entries()) {
    const low = sunk[Math.floor(m / MOMENTS.length)] as number;
    for (const piece of own) {
      // The body is where it was, and the leg is held that much higher.
      const lifted = {
        ...piece,
        from: { ...piece.from, y: piece.from.y + low },
        to: { ...piece.to, y: piece.to.y + low },
      };
      for (const part of trunk) sum += Math.max(0, legOverlap(lifted, part) + CLEAR_BY);
      for (const other of others)
        for (const theirs of other.moments[m] as Volume[])
          sum += Math.max(0, legOverlap(piece, theirs) + CLEAR_BY);
      for (const twin of own) sum += Math.max(0, legOverlap(piece, twin) + CLEAR_BY) / 2;
      if (sum >= enough) return Number.POSITIVE_INFINITY;
    }
  }
  return sum / path.moments.length;
}
