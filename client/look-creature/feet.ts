import { Vector3 } from 'three/webgpu';
import type { Going } from '../creature/going.ts';
import { clamp, damp, mix, one, share, smooth, soft, vector, wrap } from '../creature/numbers.ts';
import { type Body, type Leg, PAW_HEIGHT } from './body.ts';

// When each leg lifts, as a share of the stride: front left, front right, hind left, hind right.
const WALK = [0.25, 0.75, 0, 0.5];
const RUN = [0.4, 0.52, 0, 0.12];
/** The share of the stride that a foot is down. */
const DOWN = { walking: 0.66, running: 0.36 };
/** The length of a stride for legs of length 1, at a speed that is natural for them. */
const STRIDE = 2.15;
/** The least time a foot stays down, unless it has to hurry. */
const LEAST_DOWN_SECONDS = 0.135;
/** How long a step takes that only brings a foot back under the body. */
const HOME_SECONDS = 0.3;

export interface Foot {
  leg: Leg;
  spot: Vector3;
  yaw: number;
  isInAir: boolean;
  /** How much of its way through the air is over, from 0 to 1. */
  progress: number;
  /** How far the heel is lifted, in radians. */
  heel: number;
  /** How hard it presses on the ground. About 0.64 is its share of standing. */
  load: number;
  /** How far it is in front of its place under the body, for legs of length 1. */
  ahead: number;
  /** The leg is about to run out of length, or has done so already. */
  isFar: boolean;
  isLost: boolean;
}

interface Step extends Foot {
  /** Runs from 0 to 1 once in a stride: down first, then in the air. A leg lifts once in a stride and no more. */
  phase: number;
  offset: number;
  drift: number;
  /** It would be in the air, but is still down from standing. */
  waits: boolean;
  isGoingHome: boolean;
  gentle: number;
  downSeconds: number;
  from: { spot: Vector3; yaw: number; phase: number };
  plan: { x: number; z: number; yaw: number } | undefined;
  /** How far the way to the plan still is from the plan, and how fast that changes. */
  off: Melting[];
}

interface Melting {
  value: number;
  speed: number;
}

/** What the feet say about the trunk. */
export interface Footing {
  isMoving: boolean;
  down: number;
  /** All loads together, then those in front less those behind, and left less right. */
  load: number;
  frontLoad: number;
  leftLoad: number;
}

/** A paw turns freely up to 45 degrees against its body, and then gives way. */
export const wring = (angle: number) =>
  Math.abs(angle) < 0.8 ? angle : Math.sign(angle) * (0.8 + soft(Math.abs(angle) - 0.8, 0.35));

/** Puts down four feet, one stride after another. A foot that is down stays where it is. */
export class Feet {
  readonly feet: Step[];
  /** How far the strides have come. */
  cycle = 0;
  readonly #legLength: number;
  /** How far a foot may travel under the body while it is down. */
  readonly #sweep: number;
  readonly #groundAt: (x: number, z: number) => number;
  #isMoving = false;
  #turning = 0;

  constructor(body: Body, groundAt: (x: number, z: number) => number, going: Going) {
    this.#groundAt = groundAt;
    this.#legLength = body.legLength;
    this.#sweep = sweepOf(body);
    this.feet = body.legs.map((leg, i) => {
      const spot = this.#home(leg, going);
      const { yaw } = going;
      return {
        leg,
        spot,
        yaw,
        isInAir: false,
        progress: 0,
        heel: 0,
        load: 0,
        ahead: 0,
        isFar: false,
        isLost: false,
        phase: 0,
        offset: one(WALK, i),
        drift: 0,
        waits: false,
        isGoingHome: false,
        gentle: 0,
        downSeconds: 1,
        from: { spot: spot.clone(), yaw, phase: 0 },
        plan: undefined,
        off: [],
      };
    });
  }

  /** Lets a short time pass. `pace` is the speed for legs of length 1, and `run` is 1 for a full run. */
  go(seconds: number, going: Going, pace: number, run: number): Footing {
    const legLength = this.#legLength;
    const { speed, goalSpeed } = going;
    const isMoving = speed > 0.05 && (goalSpeed > 0.05 || pace > 0.12);
    // A fast run takes longer leaps, instead of steps that are too quick to see.
    const longest = this.#sweep / mix(0.27, 0.2, smooth(1.4, 2.2, pace));
    const stride = clamp(
      STRIDE * legLength * Math.max(pace, 0.02) ** 0.68,
      0.42 * legLength,
      longest,
    );
    const down = Math.min(mix(DOWN.walking, DOWN.running, run), this.#sweep / stride);
    // Turning needs steps too, or feet would be twisted.
    this.#turning = damp(this.#turning, (Math.abs(going.yawRate) * down) / 1.5, 8, seconds);
    const slowest = goalSpeed > 0.05 ? 0.55 / Math.sqrt(legLength) : 0;
    const often = isMoving ? Math.max(speed / stride, slowest, this.#turning) : 0;
    const wanted = (i: number) => mix(one(WALK, i), one(RUN, i), smooth(0.35, 0.65, run));

    if (isMoving && !this.#isMoving) this.#setOff(down, wanted);
    this.#isMoving = isMoving;
    this.cycle += often * seconds;
    const goHome = isMoving ? [] : this.#outOfPlace(going);
    const leastDown = Math.min(LEAST_DOWN_SECONDS, (0.8 * down) / Math.max(often, 0.3));

    this.feet.forEach((foot, i) => {
      const drifts = clamp(wrap((wanted(i) - foot.offset) * 2 * Math.PI) * 1.43, -0.36, 0.5);
      foot.drift = damp(foot.drift, drifts * often, 9, seconds);
      foot.offset += foot.drift * seconds;
      foot.phase += (often + foot.drift) * seconds;
      const isNewStride = foot.phase >= 1;
      if (isNewStride) {
        foot.phase -= 1;
        foot.waits = false;
      }
      if (!foot.isInAir) {
        foot.downSeconds += seconds;
        const isDue =
          !foot.waits && (foot.phase >= down || (foot.isFar && foot.phase > down * 0.55));
        const others = this.feet.filter((other) => !other.isInAir).length;
        const isCalled = foot.isLost && others > 2;
        const lifts = isMoving
          ? !isNewStride && (isDue || isCalled)
          : goHome.includes(foot) || isCalled;
        if (lifts && foot.downSeconds >= leastDown) this.#lift(foot, isMoving, down);
        else this.#stand(foot, { seconds, going, travel: stride * down, isMoving });
      }
      if (foot.isInAir)
        this.#swing(foot, { seconds, going, down, often, run, isMoving, isNewStride });
      this.#press(foot, seconds, going, isMoving, down);
    });

    const sum = (each: (foot: Step) => number) =>
      this.feet.reduce((all, foot) => all + each(foot), 0);
    return {
      isMoving,
      down,
      load: sum(({ load }) => load),
      frontLoad: sum(({ load, leg }) => load * leg.hipZ),
      leftLoad: sum(({ load, leg }) => load * leg.side),
    };
  }

  /** Sees whether the leg above a foot is about to run out of length. `stretch` is 1 for a straight leg. */
  strain(foot: Foot, stretch: number, going: Going) {
    const twist = Math.abs(foot.yaw - going.yaw);
    const { aside } = going;
    const across = (foot.spot.x - going.x) * aside.x + (foot.spot.z - going.z) * aside.z;
    const isCrossed = across * foot.leg.side < Math.abs(one(foot.leg.foot, 0)) * 0.3;
    const isBehind = Math.abs(foot.ahead) * this.#legLength > this.#sweep * 0.62;
    foot.isFar = !foot.isInAir && (stretch > 1 || isBehind || twist > 0.8);
    foot.isLost = !foot.isInAir && (stretch > 1.06 || twist > 1 || isCrossed);
  }

  /** Where a foot stands under a body that is here. */
  #home({ foot }: Leg, { x, z, yaw }: { x: number; z: number; yaw: number }): Vector3 {
    const spot = vector(foot).applyAxisAngle(new Vector3(0, 1, 0), yaw);
    spot.x += x;
    spot.z += z;
    spot.y = this.#groundAt(spot.x, spot.z);
    return spot;
  }

  /** A hind leg lifts first. Legs that would be in the air already wait for their next turn. */
  #setOff(down: number, wanted: (i: number) => number) {
    this.cycle = down - 0.02 - one(WALK, 2);
    this.feet.forEach((foot, i) => {
      if (foot.isInAir) {
        foot.phase = Math.max(down, foot.phase);
        foot.offset = share(foot.phase - this.cycle);
      } else {
        foot.offset = wanted(i);
        foot.phase = share(this.cycle + foot.offset);
        foot.waits = foot.phase >= down;
      }
    });
  }

  /** While standing, a foot goes back under the body, and with it the one across, if that is out of place too. */
  #outOfPlace(going: Going): Step[] {
    if (this.feet.some(({ isInAir }) => isInAir)) return [];
    const away = (foot: Step) => {
      const home = this.#home(foot.leg, going);
      const twist = Math.abs(going.yaw - foot.yaw) * 0.12;
      return Math.hypot(home.x - foot.spot.x, home.z - foot.spot.z) + twist;
    };
    const far = this.feet
      .filter((foot) => away(foot) > 0.03 * this.#legLength + 0.02)
      .sort((a, b) => away(b) - away(a));
    const [worst] = far;
    if (!worst) return [];
    const across = one(this.feet, this.feet.length - 1 - this.feet.indexOf(worst));
    return far.filter((foot) => foot === worst || foot === across);
  }

  #lift(foot: Step, isMoving: boolean, down: number) {
    if (isMoving && (foot.phase < down || (foot.isLost && foot.phase > down + 0.06))) {
      // Called early, it skips ahead in its stride and drifts back into step afterwards.
      foot.phase = down;
      foot.offset = share(foot.phase - this.cycle);
    }
    foot.isInAir = true;
    foot.isGoingHome = !isMoving;
    foot.gentle = isMoving ? 0 : 1;
    foot.progress = 0;
    foot.from = { spot: foot.spot.clone(), yaw: foot.yaw, phase: Math.min(0.97, foot.phase) };
    foot.plan = undefined;
    foot.off = [0, 1, 2].map(() => ({ value: 0, speed: 0 }));
  }

  #stand(foot: Step, how: { seconds: number; going: Going; travel: number; isMoving: boolean }) {
    const { seconds, going, travel, isMoving } = how;
    // The paw turns on the spot rather than wringing the ankle.
    const twist = foot.yaw - going.yaw;
    if (Math.abs(twist) > 0.8) foot.yaw = going.yaw + wring(twist);
    const back = -this.#ahead(foot, going) / (travel * 0.5 + 0.01);
    foot.heel = isMoving
      ? damp(foot.heel, clamp(back, 0, 1.2) ** 3 * 0.55, 30, seconds)
      : damp(foot.heel, 0, 5, seconds);
  }

  #swing(
    foot: Step,
    how: {
      seconds: number;
      going: Going;
      down: number;
      often: number;
      run: number;
      isMoving: boolean;
      isNewStride: boolean;
    },
  ) {
    const { seconds, going, down, often, run, isMoving, isNewStride } = how;
    const { leg, from, spot } = foot;
    // A leg that a stop catches in the air finishes its step.
    if (!isMoving) foot.isGoingHome = true;
    if (foot.isGoingHome) foot.progress += seconds / HOME_SECONDS;
    else
      foot.progress = isNewStride
        ? 1
        : Math.max(foot.progress, (foot.phase - from.phase) / (1 - from.phase));
    foot.progress = Math.min(1, foot.progress);
    const { progress } = foot;

    const airSeconds = foot.isGoingHome ? HOME_SECONDS : (1 - from.phase) / Math.max(often, 0.3);
    const left = (1 - progress) * airSeconds;
    const downSeconds = isMoving ? down / Math.max(often, 0.3) : 0;
    const landing = going.after(left);
    landing.yaw = going.after(Math.min(0.35, left + downSeconds / 2)).yaw;
    // It lands in front, so that it is under the body halfway through its time on the ground.
    const lead = going.onward(Math.min(this.#sweep, going.goalSpeed * downSeconds) / 2);
    const home = this.#home(leg, landing);
    const plan = { x: home.x + lead.x, z: home.z + lead.z, yaw: landing.yaw };
    const [x, z, yaw] = this.#melt(foot, plan, seconds);

    foot.gentle = damp(foot.gentle, foot.isGoingHome ? 1 : 0, 14, seconds);
    const over = progress * progress * (3 - 2 * progress);
    const arch = Math.sin(Math.PI * progress ** 0.8) ** 1.3 || 0;
    const height = this.#legLength * mix(0.12, 0.18, run) * mix(1, 0.5, foot.gentle);
    spot.set(mix(from.spot.x, x, over), 0, mix(from.spot.z, z, over));
    const { aside } = going;
    spot.addScaledVector(
      aside,
      leg.side * arch * leg.wide * mix(0.6, 1, run) * mix(1, 0.3, foot.gentle),
    );
    // A foot in the air stays on its own side of the body.
    const across = ((spot.x - going.x) * aside.x + (spot.z - going.z) * aside.z) * leg.side;
    const inward = Math.max(0, Math.abs(one(leg.foot, 0)) * 0.55 - across);
    spot.addScaledVector(aside, leg.side * inward * smooth(0, 0.65, progress));
    const ground = this.#groundAt(spot.x, spot.z);
    spot.y = Math.max(mix(from.spot.y, this.#groundAt(x, z), over) + height * arch, ground);
    foot.yaw = mix(from.yaw, yaw, over);
    const toes =
      mix(0.75, -0.3, smooth(0.1, 0.85, progress)) *
      Math.sin(Math.PI * Math.min(1, progress + 0.12));
    foot.heel = damp(foot.heel, toes, 18, seconds);
    if (progress < 1) return;
    foot.isInAir = foot.isGoingHome = false;
    foot.downSeconds = 0;
    foot.waits = isMoving && foot.phase >= down;
    spot.y = ground;
  }

  /** A change of plan blends in, and quicker than the foot comes down. */
  #melt(foot: Step, plan: { x: number; z: number; yaw: number }, seconds: number) {
    const before = foot.plan ?? plan;
    foot.plan = plan;
    return (['x', 'z', 'yaw'] as const).map((axis, i) => {
      const off = one(foot.off, i);
      off.value += before[axis] - plan[axis];
      off.speed += (-off.value * 17 * 17 - 34 * off.speed) * seconds;
      off.value += off.speed * seconds;
      return plan[axis] + off.value;
    }) as [number, number, number];
  }

  /** Nothing in the air, and most halfway. Front feet brake early, and hind feet push late. */
  #press(foot: Step, seconds: number, going: Going, isMoving: boolean, down: number) {
    const through = clamp(foot.phase / down, 0, 1);
    const stepping = Math.sin(Math.PI * through ** (foot.leg.hipZ > 0 ? 0.85 : 1.15));
    const standing = foot.waits || !isMoving ? 0.64 : stepping;
    foot.load = damp(foot.load, foot.isInAir ? 0 : standing, 60, seconds);
    foot.ahead = this.#ahead(foot, going) / this.#legLength;
  }

  #ahead(foot: Step, going: Going): number {
    const home = this.#home(foot.leg, going);
    const { forward } = going;
    return (foot.spot.x - home.x) * forward.x + (foot.spot.z - home.z) * forward.z;
  }
}

function sweepOf({ joints, legs }: Body): number {
  const joint = (which: number) => vector(one(joints, which));
  const reach = Math.min(
    ...legs.map(({ bone }) => {
      const long = [0, 1, 2].reduce(
        (sum, i) => sum + joint(bone + i).distanceTo(joint(bone + i + 1)),
        0,
      );
      const hip = (joint(bone).y - PAW_HEIGHT) * 0.9;
      return Math.sqrt(Math.max(0.01, (long * 0.955) ** 2 - hip * hip));
    }),
  );
  const [front, hind] = [one(legs, 0), one(legs, legs.length - 1)];
  return Math.min(1.25 * reach, 0.93 * (joint(front.bone).z - joint(hind.bone).z));
}
