import type { Point } from '@terrain/shared/movement/point.ts';
import type { Vector3 } from 'three/webgpu';
import { type Foot, USUAL_LOAD } from './back.ts';
import type { Gait, Stepping } from './gaits/gait.ts';
import { Rhythm } from './gaits/rhythm.ts';
import type { Going } from './going.ts';
import { clamp, damp, mix, smooth, wrap } from './numbers.ts';

/** Slower than this, steps get smaller and smaller until it stands, in metres a second. */
const SMALL_STEPS_BELOW = 0.8;
/** At this speed, for each root of a metre of leg, it takes its longest steps. */
const FULL_STRIDE = 7;
/** The furthest a foot goes over the ground in one step, as a share of the leg's length. */
const LONGEST_STEP = 0.76;
const SHORTEST_STEP = 0.4;
/** Legs that stand quite straight still take steps, of this share of their length. */
const LEAST_UNDER = 0.2;
/** Share of the time that a foot is on the ground, walking slowly and at full stride. */
const ON_GROUND = { slow: 0.62, fast: 0.32 };
/**
 * How often a leg of one metre steps at most, in a second, walking slowly and at full stride. A faster creature leaps
 * instead. Legs swing as pendulums do: the longer, the slower, with the root of their length.
 */
const MOST_STEPS = { slow: 1.27, fast: 2.75 };
/** It walks from this speed on, in metres a second. Slower than the second one, it has stopped, unless it is asked to go. */
const GOES = 0.05;
const STOPPED = 0.35;
/** A creature that stands turns on its feet until it is this far from where it is going to face, in radians. */
const TURNS = 0.3;
/** How long it takes to put a foot back in its place, and how short a step can be, in seconds. */
const HOME_SECONDS = 0.2;
const SHORTEST_SECONDS = 0.13;
/** Legs shorter than this, in metres, step quicker than that, as they swing quicker too. */
const QUICK_LEGS = 0.3;
/** Standing, a foot this many metres out of its place is put right. */
const OUT_OF_PLACE = 0.004;
/** A foot on the ground is lifted early when its leg would have to be longer than this, as a share of its length. */
const TOO_FAR = 0.99;
/** How much of its round has to be over for a foot that is lifted early at a run to wait for the end of it. */
const WAITS_FROM = 0.1;
/** How fast it goes up and down in a leap at most, as a share of how fast its legs swing by themselves. */
const LEAPS = 0.95;
/** Legs longer than this, in metres, leap higher than these, but by less than they are longer. Else it would look thrown. */
const HIGH_LEGS = 0.42;
/** The furthest from its hip that a foot lands, on the same scale. */
const REACHES = 0.97;
/** How far a foot on the ground can be turned against its body, in radians. */
const MOST_TWIST = 0.7;
/** How quickly a foot in the air takes to a new plan, for each second. */
const NEW_PLAN = 25;

/** A leg that walks, in the creature's own space. */
export interface WalkingLeg extends Stepping {
  /** Where its hip and its ankle are when it stands. */
  hip: Point;
  ankle: Point;
  long: number;
  /** How far its hip can sink while it goes, so that its foot reaches further. */
  sinks: number;
}

/** How the ground lies under a creature: which way is left and ahead along it. */
export interface Lie {
  left: Vector3;
  ahead: Vector3;
}

interface Spot {
  x: number;
  z: number;
}

interface Placed {
  /** Where it is in the world. */
  spot: Spot;
  yaw: number;
  /** Metres above where it stands. */
  lift: number;
  load: number;
  /** The last round of the rhythm in which it was lifted, or in which it waits on the ground. */
  round: number;
  swing: Swing | undefined;
}

interface Swing {
  from: Spot & { yaw: number };
  /** From 0 to 1. */
  done: number;
  /** Whether it lands when its next round begins, or else after some time of its own. */
  inRhythm: boolean;
  high: number;
  /** Where it is going to land, and how far the way there still is from that. */
  plan: Spot | undefined;
  off: Spot;
}

/** Puts feet down one step after another. On the ground, a foot stays where it is in the world. */
export class Feet {
  readonly #legs: WalkingLeg[];
  /** Of the shortest leg. */
  readonly #legLength: number;
  /** The speed at which legs of that length swing by themselves, in metres a second. */
  readonly #natural: number;
  /** How short a step can be, in seconds. */
  readonly #shortest: number;
  /** Metres that a body can go on over a foot on the ground without lifting it. */
  readonly #mostUnder: number;
  readonly #feet: Placed[];
  readonly #rhythm: Rhythm;
  #isMoving = false;
  /** Metres that the body goes on while a foot is on the ground. */
  #far = 0;
  /** The share of the time that a foot is on the ground, and from 0, standing, to 1 for whole steps. */
  #onGround = 1;
  #effort = 0;
  /** How high the body is in a leap now, in metres. */
  #leap = 0;
  /** The length of leg that its leaps are measured by. */
  readonly #leaps: number;

  constructor(legs: WalkingLeg[], run: Gait, going: Going, lie: Lie) {
    this.#legs = legs;
    this.#rhythm = new Rhythm(legs, run);
    this.#legLength = Math.min(...legs.map(({ long }) => long));
    this.#leaps = Math.min(this.#legLength, Math.sqrt(this.#legLength * HIGH_LEGS));
    this.#natural = Math.sqrt(9.81 * this.#legLength);
    this.#shortest = SHORTEST_SECONDS * Math.min(1, Math.sqrt(this.#legLength / QUICK_LEGS));
    this.#mostUnder = Math.max(2 * Math.min(...legs.map(roomOf)), LEAST_UNDER * this.#legLength);
    this.#feet = legs.map((leg) => ({
      spot: placeOf(leg.ankle, going, going.yaw, lie),
      yaw: going.yaw,
      lift: 0,
      load: USUAL_LOAD,
      round: Number.NEGATIVE_INFINITY,
      swing: undefined,
    }));
  }

  /** Where each foot is in the world, how high it is lifted, and which way it points. */
  get placed(): readonly Readonly<Pick<Placed, 'spot' | 'lift' | 'yaw' | 'swing'>>[] {
    return this.#feet;
  }

  /** How high the body is in a leap now, in metres. Feet in the air go up with it. */
  get leap() {
    return this.#leap;
  }

  /** The load that feet share now. */
  get usualLoad() {
    return mix(1, this.#onGround, this.#effort) * USUAL_LOAD;
  }

  /** How far the back moves with the steps now, and how far it is curled up. */
  get rhythm(): Pick<Rhythm, 'moves' | 'curl' | 'running'> {
    return this.#rhythm;
  }

  /** What each foot does to the back: from half a step ahead to half a step behind, and back through the air. */
  get pressed(): Foot[] {
    const [far, down] = [this.#far / this.#legLength, this.#onGround];
    return this.#feet.map(({ load }, i) => {
      const { now } = this.#rhythm.turnOf(i);
      const inAir = (now - down) / (1 - down);
      return { load, ahead: far * (now < down ? 0.5 - now / down : smooth(0, 1, inAir) - 0.5) };
    });
  }

  /** Lets a short time pass. `hips` is where the back holds each hip now. */
  go(seconds: number, going: Going, lie: Lie, hips: readonly Point[]) {
    const fastest = this.#fastest(going, lie);
    const isAsked = going.goalSpeed > GOES || Math.abs(going.goalYaw - going.yaw) > TURNS;
    const isMoving = fastest > STOPPED || (isAsked && fastest > GOES);
    const often = this.#stepsAt(fastest);
    const down = this.#onGround;
    // The first feet are lifted at once. Those that would be in the air already wait for their next turn.
    if (isMoving && !this.#isMoving) {
      this.#rhythm.begin(down);
      this.#feet.forEach((foot, i) => {
        const { round, now } = this.#rhythm.turnOf(i);
        foot.round = now > down + 0.01 ? round : round - 1;
      });
    }
    this.#isMoving = isMoving;
    this.#rhythm.go(seconds, isMoving ? often : 0, going.speed / this.#natural);
    // A foot that is still on the ground holds the body back.
    const flies = isMoving && this.#feet.every(({ swing }) => swing);
    const leap = flies ? this.#rhythm.leap(down) * this.#leaps * this.#effort : 0;
    // One that begins or ends out of the rhythm, such as at a stop, does it no quicker than any other.
    const most = LEAPS * this.#natural * seconds;
    this.#leap += clamp(leap - this.#leap, -most, most);
    const goHome = isMoving ? [] : this.#outOfPlace(going, lie);

    this.#feet.forEach((foot, i) => {
      const { round, now } = this.#rhythm.turnOf(i);
      const hip = this.#hipOf(i, hips[i] as Point);
      if (!foot.swing) {
        const isDue = isMoving && now >= down && foot.round < round;
        if (isDue || goHome.includes(i) || (isMoving && this.#isTooFar(i, going, lie, hip)))
          this.#lift(foot, isDue || (isMoving && this.#isNearlyDue(now)), round);
      }
      const { swing } = foot;
      if (swing) {
        const inRhythm = isMoving && swing.inRhythm;
        const left = foot.round === round ? (1 - now) / this.#rhythm.oftenOf(i) : 0;
        const least = (inRhythm ? this.#shortest : HOME_SECONDS) * (1 - swing.done);
        this.#swing(foot, i, seconds, {
          ...{ going, lie, isMoving, hip },
          landsIn: Math.max(inRhythm ? left : 0, least),
          downSeconds: isMoving ? down / this.#rhythm.oftenOf(i) : 0,
        });
      }
      const pressed = now < down ? Math.sin((Math.PI * now) / down) : 0;
      const stepping = foot.swing ? 0 : mix(USUAL_LOAD, pressed, this.#effort);
      foot.load = damp(foot.load, isMoving ? stepping : USUAL_LOAD, 60, seconds);
      foot.yaw = going.yaw + clamp(wrap(foot.yaw - going.yaw), -MOST_TWIST, MOST_TWIST);
    });
  }

  /** The speed of the foot's place that goes fastest. In a turn, that is one on the outside. */
  #fastest(going: Going, lie: Lie) {
    const { velocity, yawRate } = going;
    const speeds = this.#legs.map(({ ankle }) => {
      const home = placeOf(ankle, going, going.yaw, lie);
      return Math.hypot(
        velocity.x + yawRate * (home.z - going.z),
        velocity.z - yawRate * (home.x - going.x),
      );
    });
    return Math.max(...speeds);
  }

  /** Sets the size of the steps for this speed, and gives how many each leg takes in a second. */
  #stepsAt(speed: number) {
    const length = this.#legLength;
    const stride = Math.min(1, speed / (FULL_STRIDE * Math.sqrt(length)));
    this.#effort = Math.min(1, speed / SMALL_STEPS_BELOW);
    const longest = LONGEST_STEP * (SHORTEST_STEP + (1 - SHORTEST_STEP) * stride);
    const far = Math.min(length * longest, this.#mostUnder) * this.#effort;
    this.#far = far;
    this.#onGround = ON_GROUND.slow + (ON_GROUND.fast - ON_GROUND.slow) * stride;
    if (far === 0) return 0;
    // Under a body that goes on, a foot on the ground falls behind exactly as fast.
    const wished = (this.#onGround * speed) / far;
    const quick = mix(MOST_STEPS.slow, MOST_STEPS.fast, stride) / Math.sqrt(length);
    const most = quick * this.#rhythm.moves.often;
    const often = Math.min(wished, most);
    this.#onGround *= often / wished;
    return often;
  }

  /** Feet that a standing creature puts right now: those that step together, and never while others are in the air. */
  #outOfPlace(going: Going, lie: Lie): number[] {
    if (this.#feet.some(({ swing }) => swing)) return [];
    const away = this.#feet.map(({ spot }, i) => {
      const home = this.#rests(i, going, lie);
      return Math.hypot(home.x - spot.x, home.z - spot.z);
    });
    const worst = away.indexOf(Math.max(...away));
    const { begins } = this.#legs[worst] as WalkingLeg;
    return away.flatMap((metres, i) =>
      metres > OUT_OF_PLACE && this.#legs[i]?.begins === begins ? [i] : [],
    );
  }

  /** Where a foot will stand once the creature has come to rest. */
  #rests(i: number, going: Going, lie: Lie) {
    return placeOf((this.#legs[i] as WalkingLeg).ankle, going.goal, going.goalYaw, lie);
  }

  /** Whether a foot that a run lifts early can wait for its turn to come down. If that is far off, it takes a quick step. */
  #isNearlyDue(now: number) {
    return this.#rhythm.running > 0 && now > WAITS_FROM;
  }

  #isTooFar(i: number, going: Going, lie: Lie, hip: Point) {
    const { ankle, long, sinks } = this.#legs[i] as WalkingLeg;
    const { spot } = this.#feet[i] as Placed;
    const above = placeOf(hip, going, going.yaw, lie);
    const across = Math.hypot(spot.x - above.x, spot.z - above.z);
    return Math.hypot(across, hip.y - sinks - ankle.y) > long * TOO_FAR;
  }

  /** Where a hip is for its foot to reach out from. At a run, the back moves it up and down too far to be left out. */
  #hipOf(i: number, held: Point): Point {
    const { hip } = this.#legs[i] as WalkingLeg;
    const { running } = this.#rhythm;
    if (running === 0) return hip;
    return { x: hip.x, y: mix(hip.y, held.y, running), z: mix(hip.z, held.z, running) };
  }

  #lift(foot: Placed, inRhythm: boolean, round: number) {
    foot.round = round;
    foot.swing = {
      from: { ...foot.spot, yaw: foot.yaw },
      ...{ done: 0, inRhythm, high: 0, plan: undefined, off: { x: 0, z: 0 } },
    };
  }

  #swing(
    foot: Placed,
    i: number,
    seconds: number,
    how: {
      going: Going;
      lie: Lie;
      hip: Point;
      isMoving: boolean;
      landsIn: number;
      downSeconds: number;
    },
  ) {
    const { going, lie, hip, isMoving, landsIn, downSeconds } = how;
    const leg = this.#legs[i] as WalkingLeg;
    const swing = foot.swing as Swing;
    const lands = landsIn <= seconds;
    swing.done = lands ? 1 : swing.done + ((1 - swing.done) * seconds) / landsIn;
    const left = lands ? 0 : landsIn;
    // Halfway through its time on the ground, a foot is where it belongs.
    const middle = going.after(left + downSeconds / 2);
    const yaw = isMoving ? middle.yaw : going.goalYaw;
    const wished = isMoving
      ? withinReach({ ...leg, hip }, placeOf(leg.ankle, middle, yaw, lie), going.after(left), lie)
      : this.#rests(i, going, lie);

    const { from, off } = swing;
    const before = swing.plan ?? wished;
    swing.plan = wished;
    // Close to the ground it is too late for that, and its next step puts it right.
    const isOpen = smooth(1, 0.6, swing.done);
    const melts = Math.exp(-NEW_PLAN * seconds * isOpen);
    off.x = (off.x + before.x - wished.x) * melts;
    off.z = (off.z + before.z - wished.z) * melts;
    // But no foot comes down where its leg can't hold it, or it would have to step again at once.
    if (isMoving) {
      const aim = { x: wished.x + off.x, z: wished.z + off.z };
      const held = withinReach({ ...leg, hip }, aim, going.after(left), lie);
      const gives = 1 - Math.exp(-NEW_PLAN * seconds * (1 - isOpen));
      off.x += (held.x - aim.x) * gives;
      off.z += (held.z - aim.z) * gives;
    }
    const over = smooth(0, 1, swing.done);
    foot.spot = {
      x: mix(from.x, wished.x + off.x, over),
      z: mix(from.z, wished.z + off.z, over),
    };
    foot.yaw = from.yaw + wrap(yaw - from.yaw) * over;
    // A foot that hardly has to move is hardly lifted.
    const far = Math.hypot(wished.x - from.x, wished.z - from.z) / leg.long;
    const effort = Math.min(1, Math.max(far * 3, isMoving ? this.#effort : 0));
    swing.high = swing.high === 0 ? effort : damp(swing.high, effort, 12, seconds);
    const lift = Math.sin(Math.PI * swing.done) * this.#rhythm.moves.lifts * leg.long * swing.high;
    foot.lift = lands ? 0 : lift + this.#leap;
    if (lands) foot.swing = undefined;
  }
}

/** Where a place on a creature that is here is in the world, seen from above. */
function placeOf({ x, z }: Spot, at: Spot, yaw: number, { left, ahead }: Lie): Spot {
  // The ground is taken to lie the same there as it does here.
  const turn = yaw - Math.atan2(ahead.x, ahead.z);
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const [dx, dz] = [left.x * x + ahead.x * z, left.z * x + ahead.z * z];
  return { x: at.x + dx * cos + dz * sin, z: at.z - dx * sin + dz * cos };
}

/** How far from under its hip a leg can put its foot. */
const reachOf = ({ hip, ankle, long, sinks }: WalkingLeg) =>
  Math.sqrt(Math.max(0, (long * REACHES) ** 2 - (hip.y - sinks - ankle.y) ** 2));

/** How far a foot can go ahead of where it stands, and just as far behind. */
function roomOf(leg: WalkingLeg) {
  const { hip, ankle } = leg;
  const along = Math.sqrt(Math.max(0, reachOf(leg) ** 2 - (ankle.x - hip.x) ** 2));
  return along - Math.abs(ankle.z - hip.z);
}

/** This place, or else the nearest one that the leg can reach from a creature that is there. */
function withinReach(leg: WalkingLeg, wished: Spot, at: Spot & { yaw: number }, lie: Lie): Spot {
  const above = placeOf(leg.hip, at, at.yaw, lie);
  const [dx, dz] = [wished.x - above.x, wished.z - above.z];
  const share = Math.min(1, reachOf(leg) / (Math.hypot(dx, dz) || 1));
  return { x: above.x + dx * share, z: above.z + dz * share };
}
