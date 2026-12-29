import type { Design } from '@terrain/shared/design/format.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import { FURTHEST, type Limb, leastHeight, reachBeside } from '@terrain/shared/movement/stance.ts';
import { strideMetres } from '@terrain/shared/movement/stride.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import {
  type Hold,
  kneeOf,
  legVolumes,
  type StandingBody,
  type StandingLeg,
  settle,
} from './standing.ts';

export interface WalkSettings extends Pick<Tuning, 'stride'> {
  /** How often each leg steps at a full run. */
  mostStepsPerSecond: number;
}

/** Movement is worked out in steps no longer than this, so that it looks the same at any frame rate. */
const LONGEST_TICK = 1 / 120;
/** After a longer pause than this, a creature simply stands where it is now. */
const LONGEST_PAUSE = 0.5;
/** Share of the time that a foot is on the ground in the slowest walk. */
const SLOW_ON_GROUND = 0.7;
/** Feet moving slower than this are at rest. Metres a second. */
const AT_REST = 0.02;
/** A creature at rest puts a foot right when it is this far from where it belongs. Metres. */
const OUT_OF_PLACE = 0.02;
const SECONDS_TO_PUT_RIGHT = 0.2;
/** A foot never jumps from place to place. Seconds. */
const SHORTEST_STEP = 0.08;
/** How high a foot is lifted at a full run, as a share of its leg. */
const LIFT = 0.18;
/** The body sinks and rises by half of what is left this often. */
const SINKS_EVERY_SECONDS = 0.05;

interface Spot {
  x: number;
  z: number;
}

interface Leg {
  limb: Limb;
  hold: Hold;
  /** 1 on the left, -1 on the right. */
  side: 1 | -1;
  /** At rest, seen from the creature. */
  rest: StandingLeg;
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
  readonly #rest: StandingBody;
  readonly #settings: WalkSettings;
  readonly #stride: number;
  /** The legs that carry it. */
  readonly #legs: Leg[];
  /** How far the body can sink before it touches the ground. */
  readonly #room: number;
  #at: Place;
  #sunk = 0;
  /** Cycles so far. */
  #clock = 0;

  constructor(design: Design, settings: WalkSettings, at: Place) {
    const { body, limbs, holds, trunk } = settle(design);
    this.#rest = body;
    this.#settings = settings;
    this.#stride = strideMetres(design, settings);
    this.#at = at;
    const hips = body.legs.filter(({ side }) => side === 'left').map(({ hip }) => hip);
    this.#room = Math.max(
      0,
      -leastHeight(
        trunk,
        limbs,
        hips.map((hip) => ({ ...hip, bulge: 0 })),
      ),
    );
    const legs = body.legs.map((rest): Leg => {
      const pair = limbs.findIndex(({ id }) => id === rest.id);
      return {
        limb: limbs[pair] as Limb,
        hold: holds[pair] as Hold,
        side: rest.side === 'left' ? 1 : -1,
        rest,
        offset: pair * 0.5 + (rest.side === 'left' ? 0 : 0.5),
        foot: { x: 0, z: 0 },
        up: 0,
        swing: undefined,
        lifted: Number.NEGATIVE_INFINITY,
      };
    });
    this.#legs = body.carriedBy === 'legs' ? legs.filter(({ rest }) => rest.onGround) : [];
    this.#stand();
  }

  /** Puts every foot where it belongs. */
  #stand() {
    this.#sunk = 0;
    for (const leg of this.#legs) {
      leg.foot = this.#toWorld(leg.rest.ankle, this.#at);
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
    const turn = Math.atan2(
      Math.sin(to.heading - from.heading),
      Math.cos(to.heading - from.heading),
    );
    const ticks = Math.ceil(seconds / LONGEST_TICK - 1e-9);
    const speed = {
      x: (to.x - from.x) / seconds,
      z: (to.z - from.z) / seconds,
      spin: turn / seconds,
    };
    for (let i = 1; i <= ticks; i++) {
      const time = (seconds * i) / ticks;
      this.#at = placeAfter(from, speed, time);
      this.#tick(speed, seconds / ticks);
    }
  }

  #tick(speed: Speed, seconds: number) {
    const pace = Math.max(
      0,
      ...this.#legs.map(({ rest: { ankle } }) => speedOf(ankle, this.#at, speed)),
    );
    const moving = pace > AT_REST;
    const { mostStepsPerSecond, stride: tuned } = this.#settings;
    const effort = clamp(pace / (mostStepsPerSecond * this.#stride || 1), 0, 1);
    const share = SLOW_ON_GROUND + (tuned.onGround - SLOW_ON_GROUND) * effort;
    const stride = this.#stride * Math.min(Math.sqrt(effort), tuned.onGround / share);
    const often = moving ? pace / stride : 0;
    this.#clock += often * seconds;

    const sweep = stride * share;
    const wished = moving ? Math.max(0, ...this.#legs.map((leg) => sinkFor(leg, sweep / 2))) : 0;
    const left = 0.5 ** (seconds / SINKS_EVERY_SECONDS);
    this.#sunk = Math.min(wished, this.#room) * (1 - left) + this.#sunk * left;

    for (const leg of this.#legs) {
      const cycle = Math.floor(this.#clock + leg.offset);
      const phase = this.#clock + leg.offset - cycle;
      const most = 2 * roomAt(leg, this.#sunk);
      const down = moving ? Math.min(share, most / stride) : 1;
      if (!leg.swing) {
        const due = moving && phase >= down && leg.lifted !== cycle;
        const misplaced = !moving && !this.#legs.some(({ swing }) => swing) && this.#isAstray(leg);
        if (due || misplaced || this.#isTooFar(leg)) {
          leg.swing = { from: leg.foot, done: 0 };
          leg.lifted = cycle;
        }
      }
      if (!leg.swing) continue;
      const { swing } = leg;
      // It lands when its next cycle starts.
      const inCycle = moving && leg.lifted === cycle ? (1 - phase) / often : 0;
      const shortest = moving ? SHORTEST_STEP : SECONDS_TO_PUT_RIGHT;
      const landsIn = Math.max(inCycle, shortest * (1 - swing.done));
      swing.done += (1 - swing.done) * Math.min(1, seconds / (landsIn + seconds));
      if (landsIn < seconds) swing.done = 1;
      // In the middle of its time on the ground, the foot is where it belongs.
      const untilDown = swing.done === 1 ? 0 : landsIn;
      const ahead = moving ? untilDown + down / often / 2 : 0;
      const goal = this.#toWorld(this.#home(leg, stride * down), placeAfter(this.#at, speed, ahead));
      const eased = swing.done ** 2 * (3 - 2 * swing.done);
      leg.foot = {
        x: swing.from.x + (goal.x - swing.from.x) * eased,
        z: swing.from.z + (goal.z - swing.from.z) * eased,
      };
      leg.up = Math.sin(Math.PI * swing.done) * leg.limb.length * LIFT * (0.4 + 0.6 * effort);
      if (swing.done < 1) continue;
      leg.swing = undefined;
      leg.up = 0;
    }
  }

  /** Where a foot belongs, seen from the creature. The longer its steps, the closer that is to right below the hip. */
  #home(leg: Leg, sweep: number): Point {
    const { ankle, hip } = leg.rest;
    const spare = Math.max(0, roomAt(leg, this.#sunk) - sweep / 2);
    return { ...ankle, z: hip.z + clamp(ankle.z - hip.z, -spare, spare) };
  }

  #isAstray(leg: Leg) {
    const home = this.#toWorld(leg.rest.ankle, this.#at);
    return Math.hypot(home.x - leg.foot.x, home.z - leg.foot.z) > OUT_OF_PLACE;
  }

  #isTooFar(leg: Leg) {
    const { hip, ankle } = this.#pose(leg);
    return Math.hypot(ankle.x - hip.x, ankle.y - hip.y, ankle.z - hip.z) > mostReach(leg);
  }

  /** The hip and ankle of a leg now, seen from the creature. */
  #pose({ rest, foot, up }: Leg) {
    const { x, z } = toLocal(foot, this.#at);
    return {
      hip: { ...rest.hip, y: rest.hip.y - this.#sunk },
      ankle: { x, y: rest.ankle.y + up, z },
    };
  }

  #toWorld({ x, z }: Spot, { x: atX, z: atZ, heading }: Place): Spot {
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    return { x: atX + x * cos + z * sin, z: atZ - x * sin + z * cos };
  }

  /** The body as it is now, seen from its own place, like `standing`. */
  body(): StandingBody {
    const { volumes, legs, weightAt, carriedBy } = this.#rest;
    const lower = <T extends Point>(point: T): T => ({ ...point, y: point.y - this.#sunk });
    const moved = legs.map((rest): StandingLeg => {
      const leg = this.#legs.find((one) => one.rest === rest);
      if (!leg) {
        const { hip, knee, ankle } = rest;
        return { ...rest, hip: lower(hip), knee: lower(knee), ankle: lower(ankle) };
      }
      return this.#legNow(leg);
    });
    const own = volumes.filter(({ limb }) => !limb);
    const limbs = new Map(this.#legs.map(({ limb, rest }) => [rest, limb]));
    return {
      carriedBy,
      weightAt: lower(weightAt),
      legs: moved,
      volumes: [
        ...own.map((volume) => ({ ...volume, from: lower(volume.from), to: lower(volume.to) })),
        ...legs.flatMap((rest, i): Volume[] => {
          const limb = limbs.get(rest);
          if (limb) return legVolumes(moved[i] as StandingLeg, limb);
          return volumes
            .filter((volume) => volume.limb === `${rest.id} ${rest.side}`)
            .map((volume) => ({ ...volume, from: lower(volume.from), to: lower(volume.to) }));
        }),
      ],
    };
  }

  #legNow(leg: Leg): StandingLeg {
    const { hip, ankle: wished } = this.#pose(leg);
    const line = { x: wished.x - hip.x, y: wished.y - hip.y, z: wished.z - hip.z };
    const far = Math.hypot(line.x, line.y, line.z);
    // No leg gets longer than it is.
    const ankle = far > mostReach(leg) ? add(hip, line, mostReach(leg) / far) : wished;
    // Knees are worked out for a left leg.
    const mirror = (point: Point) => ({ ...point, x: point.x * leg.side });
    const knee = mirror(kneeOf(leg.limb, mirror(hip), mirror(ankle), leg.hold));
    return { ...leg.rest, hip, knee, ankle, onGround: !leg.swing };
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

function toLocal({ x, z }: Spot, at: Place): Spot {
  const [sin, cos] = [Math.sin(at.heading), Math.cos(at.heading)];
  const [dx, dz] = [x - at.x, z - at.z];
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/** How fast a place on a creature goes through the world. */
function speedOf({ x, z }: Spot, { heading }: Place, { x: vx, z: vz, spin }: Speed) {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return Math.hypot(vx + spin * (z * cos - x * sin), vz - spin * (z * sin + x * cos));
}

const mostReach = ({ limb }: Leg) => (FURTHEST + 0.01) * limb.length;

/** How far ahead of its hip a foot can stand when the body has sunk by this much. */
function roomAt({ limb, rest: { hip, ankle } }: Leg, sunk: number) {
  return reachBeside(limb, Math.hypot(ankle.x - hip.x, hip.y - sunk - ankle.y));
}

/** How far the body must sink for a foot to stand this far ahead of its hip. */
function sinkFor({ limb, rest: { hip, ankle } }: Leg, ahead: number) {
  const down = reachBeside(limb, Math.hypot(ankle.x - hip.x, ahead));
  return Math.max(0, hip.y - ankle.y - down);
}
