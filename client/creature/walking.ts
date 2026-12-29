import type { Design } from '@terrain/shared/design/format.ts';
import type { Point } from '@terrain/shared/movement/point.ts';
import { type Limb, leastHeight, reachBeside } from '@terrain/shared/movement/stance.ts';
import { strideMetres } from '@terrain/shared/movement/stride.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import {
  ease,
  type Gait,
  gaitOf,
  homeOf,
  type Lane,
  legOf,
  liftOf,
  mostReach,
  roomAt,
  sinkFor,
  stepAt,
  type WalkSettings,
} from './gait.ts';
import { type Hold, legVolumes, type StandingBody, type StandingLeg, settle } from './standing.ts';

/** Movement is worked out in steps no longer than this, so that it looks the same at any frame rate. */
const LONGEST_TICK = 1 / 120;
/** After a longer pause than this, a creature simply stands where it is now. */
const LONGEST_PAUSE = 0.5;
/** Feet moving slower than this are at rest. Metres a second. */
const AT_REST = 0.02;
/** A creature at rest puts a foot right when it is this far from where it belongs. Metres. */
const OUT_OF_PLACE = 0.02;
const SECONDS_TO_PUT_RIGHT = 0.2;
/** A foot never jumps from place to place. Seconds. */
const SHORTEST_STEP = 0.08;
/** The body sinks and rises by half of what is left this often. */
const SINKS_EVERY_SECONDS = 0.05;

interface Spot {
  x: number;
  z: number;
}

interface Leg {
  limb: Limb;
  side: 1 | -1;
  /** At rest, seen from the creature as if it were a left leg. */
  rest: Lane;
  /** Where its foot goes while the body walks, or where it is tucked up. */
  lane: Lane;
  /** Whether it carries the body. */
  walks: boolean;
  /** When it steps, as a share of the cycle. */
  offset: number;
  /** Where its foot is in the world. */
  foot: Spot;
  up: number;
  swing: { from: Spot; done: number } | undefined;
  /** The cycle in which it was last lifted. */
  lifted: number;
}

/** Moves the legs of a creature as it goes from place to place. A foot on the ground stays where it is in the world. */
export class Walking {
  readonly #body: StandingBody;
  readonly #settings: WalkSettings;
  readonly #stride: number;
  readonly #legs: Leg[];
  readonly #gait: Gait;
  /** How far the body can sink before it touches the ground. */
  readonly #room: number;
  #at: Place;
  #sunk = 0;
  /** Cycles so far. */
  #clock = 0;

  constructor(design: Design, settings: WalkSettings, at: Place) {
    const { body, limbs, holds, trunk } = settle(design);
    this.#body = body;
    this.#settings = settings;
    this.#stride = strideMetres(design, settings);
    this.#at = at;
    const stands = body.carriedBy === 'legs';
    const pairs = limbs.map((limb, i) => {
      const { hip, ankle, onGround } = body.legs[i * 2] as StandingLeg;
      const rest: Lane = { hip, ankle, hold: holds[i] as Hold };
      return { limb, rest, walks: stands && onGround };
    });
    const hips = pairs.map(({ rest: { hip } }) => ({ ...hip, bulge: 0 }));
    this.#room = Math.max(0, -leastHeight(trunk, limbs, hips));
    this.#gait =
      stands && pairs.length > 0
        ? gaitOf({ pairs, trunk: trunk.volumes, room: this.#room, longest: this.#stride, settings })
        : { tight: 1, offsets: pairs.map(() => 0), lanes: pairs.map(({ rest }) => rest) };
    const { lanes, offsets } = this.#gait;
    this.#legs = pairs.flatMap((pair, i) =>
      ([1, -1] as const).map((side) => ({
        ...pair,
        side,
        lane: lanes[i] as Lane,
        offset: (offsets[i] as number) + (side === 1 ? 0 : 0.5),
        foot: { x: 0, z: 0 },
        up: 0,
        swing: undefined,
        lifted: Number.NEGATIVE_INFINITY,
      })),
    );
    this.#stand();
  }

  /** Puts every foot where it belongs. */
  #stand() {
    this.#sunk = 0;
    for (const leg of this.#legs) {
      leg.foot = toWorld(leg.rest.ankle, leg.side, this.#at);
      leg.swing = undefined;
      leg.up = 0;
    }
  }

  /** Where the creature is now, this many seconds after the last time. */
  move(to: Place, seconds: number) {
    if (seconds <= 0) return;
    const from = this.#at;
    if (seconds > LONGEST_PAUSE) {
      this.#at = to;
      this.#stand();
      return;
    }
    const turn = to.heading - from.heading;
    const speed = {
      x: (to.x - from.x) / seconds,
      z: (to.z - from.z) / seconds,
      spin: Math.atan2(Math.sin(turn), Math.cos(turn)) / seconds,
    };
    const ticks = Math.ceil(seconds / LONGEST_TICK - 1e-9);
    for (let i = 1; i <= ticks; i++) {
      this.#at = placeAfter(from, speed, (seconds * i) / ticks);
      this.#tick(speed, seconds / ticks);
    }
  }

  #tick(speed: Speed, seconds: number) {
    const walking = this.#legs.filter(({ walks }) => walks);
    const pace = Math.max(0, ...walking.map((leg) => speedOf(leg, this.#at, speed)));
    const moving = pace > AT_REST;
    const full = this.#settings.mostStepsPerSecond * this.#stride;
    const effort = moving && full > 0 ? Math.min(1, pace / full) : 0;
    const { share, stride } = stepAt(effort, this.#stride, this.#gait.tight, this.#settings);
    const often = moving && stride > 0 ? pace / stride : 0;
    this.#clock += often * seconds;

    const half = (stride * share) / 2;
    const wished = moving ? walking.map(({ limb, lane }) => sinkFor(limb, lane, half)) : [];
    const left = 0.5 ** (seconds / SINKS_EVERY_SECONDS);
    const sink = Math.min(this.#room, Math.max(0, ...wished));
    this.#sunk = sink * (1 - left) + this.#sunk * left;

    for (const leg of walking) {
      const { limb, lane, side } = leg;
      const cycle = Math.floor(this.#clock + leg.offset);
      const phase = this.#clock + leg.offset - cycle;
      const down = moving ? Math.min(share, (2 * roomAt(limb, lane, this.#sunk)) / stride) : 1;
      const due = moving
        ? phase >= down && leg.lifted !== cycle
        : this.#isAstray(leg) && !walking.some(({ swing }) => swing);
      if (!leg.swing && (due || this.#isTooFar(leg))) {
        leg.swing = { from: leg.foot, done: 0 };
        leg.lifted = cycle;
      }
      const { swing } = leg;
      if (!swing) continue;
      // It lands when its next cycle starts.
      const inCycle = moving && leg.lifted === cycle ? (1 - phase) / often : 0;
      const shortest = moving ? SHORTEST_STEP : SECONDS_TO_PUT_RIGHT;
      const landsIn = Math.max(inCycle, shortest * (1 - swing.done));
      const lands = landsIn < seconds;
      swing.done = lands ? 1 : swing.done + ((1 - swing.done) * seconds) / (landsIn + seconds);
      // In the middle of its time on the ground, the foot is where it belongs.
      const until = lands ? 0 : landsIn;
      const home = moving ? homeOf(limb, lane, this.#sunk, stride * down) : leg.rest.ankle;
      const middle = moving ? down / often / 2 : 0;
      const wish = toWorld(home, side, soon(this.#at, speed, moving ? until + middle : 0));
      const goal = this.#withinReach(leg, wish, soon(this.#at, speed, moving ? until : 0));
      const done = ease(swing.done);
      leg.foot = {
        x: swing.from.x + (goal.x - swing.from.x) * done,
        z: swing.from.z + (goal.z - swing.from.z) * done,
      };
      leg.up = lands ? 0 : liftOf(limb, swing.done, effort);
      if (lands) leg.swing = undefined;
    }
  }

  /** This place, or the closest one on which the foot can land when the creature is there. */
  #withinReach({ limb, lane, side }: Leg, wish: Spot, at: Place): Spot {
    const { x, z } = toLocal(wish, at);
    const { hip, ankle } = lane;
    const most = reachBeside(limb, hip.y - this.#sunk - ankle.y);
    const [out, ahead] = [x * side - hip.x, z - hip.z];
    const share = Math.min(1, most / (Math.hypot(out, ahead) || 1));
    return toWorld({ x: hip.x + out * share, z: hip.z + ahead * share }, side, at);
  }

  #isAstray({ rest, side, foot }: Leg) {
    const home = toWorld(rest.ankle, side, this.#at);
    return Math.hypot(home.x - foot.x, home.z - foot.z) > OUT_OF_PLACE;
  }

  #isTooFar(leg: Leg) {
    const { hip, ankle } = this.#pose(leg);
    return Math.hypot(ankle.x - hip.x, ankle.y - hip.y, ankle.z - hip.z) > mostReach(leg.limb);
  }

  /** The hip and ankle of a leg now, seen from the creature as if it were a left leg. */
  #pose({ rest, lane, walks, side, foot, up }: Leg) {
    const hip = { ...rest.hip, y: rest.hip.y - this.#sunk };
    if (!walks) return { hip, ankle: { ...lane.ankle, y: lane.ankle.y - this.#sunk } };
    const { x, z } = toLocal(foot, this.#at);
    return { hip, ankle: { x: x * side, y: rest.ankle.y + up, z } };
  }

  /** The body as it is now, seen from its own place, like `standing`. */
  body(): StandingBody {
    const { volumes, weightAt, carriedBy } = this.#body;
    const lower = (point: Point) => ({ ...point, y: point.y - this.#sunk });
    const trunk = volumes
      .filter(({ limb }) => !limb)
      .map((volume): Volume => ({ ...volume, from: lower(volume.from), to: lower(volume.to) }));
    const legs = this.#legs.map((leg) => {
      const { hip, ankle } = this.#pose(leg);
      const now = legOf(leg.limb, hip, ankle, leg.lane.hold, leg.side);
      return { ...now, onGround: leg.walks && !leg.swing };
    });
    return {
      carriedBy,
      weightAt: lower(weightAt),
      legs,
      volumes: [
        ...trunk,
        ...legs.flatMap((leg, i) => legVolumes(leg, (this.#legs[i] as Leg).limb)),
      ],
    };
  }
}

interface Speed extends Spot {
  spin: number;
}

const placeAfter = (from: Place, speed: Speed, seconds: number): Place => ({
  x: from.x + speed.x * seconds,
  z: from.z + speed.z * seconds,
  heading: from.heading + speed.spin * seconds,
});

/** Where a creature will be if it goes on turning like this. Its path is then a curve. */
function soon(from: Place, speed: Speed, seconds: number): Place {
  const half = (speed.spin * seconds) / 2;
  const [sin, cos] = [Math.sin(half), Math.cos(half)];
  const along = { x: speed.x * cos + speed.z * sin, z: speed.z * cos - speed.x * sin };
  return placeAfter(from, { ...along, spin: speed.spin }, seconds);
}

/** Where a place on a creature is in the world. */
function toWorld({ x: out, z }: Spot, side: 1 | -1, at: Place): Spot {
  const [sin, cos] = [Math.sin(at.heading), Math.cos(at.heading)];
  const x = out * side;
  return { x: at.x + x * cos + z * sin, z: at.z - x * sin + z * cos };
}

function toLocal({ x, z }: Spot, at: Place): Spot {
  const [sin, cos] = [Math.sin(at.heading), Math.cos(at.heading)];
  const [dx, dz] = [x - at.x, z - at.z];
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/** How fast the place where a foot belongs goes through the world. */
function speedOf({ lane, side }: Leg, at: Place, speed: Speed) {
  const spot = toWorld(lane.ankle, side, at);
  return Math.hypot(speed.x + speed.spin * (spot.z - at.z), speed.z - speed.spin * (spot.x - at.x));
}
