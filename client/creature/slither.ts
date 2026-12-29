import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Going } from './going.ts';
import { clamp, damp, mix, smooth, wrap } from './numbers.ts';
import { size } from './point.ts';
import { apartBy, at, type Pose, type Rest, type Turn } from './posing.ts';

/** How far the front of a body 2.4 m long winds to each side, in metres. */
const WIDE = 0.17;
const USUAL_LENGTH = 2.4;
/** How many radians of its wave fit in a metre, for a body of that length. */
const TIGHT = 4.6;
/** A fast body winds in longer curves, so that it never goes from side to side more often than this in a second. */
const MOST_WINDS_PER_SECOND = 2.4;
/** The tightest curve it winds in, as a share of what its thickness allows. */
const TIGHTEST = 0.42;
/** The front never goes faster than this many times the creature's speed. */
const FRONT_SPEED = 2;
const LEAST_STEP = 0.015;
/** How fast a stretch of it swings round on the ground at most, in radians a second. */
const SWING_SPEED = 20;
/**
 * How far one joint bends at most, in radians. A thick body with short pieces bends less, or the inside of the bend
 * would fold through itself.
 */
const MOST_BEND = 1.1;
/** How much one joint bends at most, in radians, when its piece is as long as its skin is wide from the middle. */
const TIGHTEST_CURVE = 0.6;

/** How steeply a lying body goes from a thick part down to a thin one, or up to its head, as a share of its length. */
const STEEPEST = { back: 0.3, tail: 0.4 };
/** How far it holds its head up, as a share of the head's own size. */
const HEAD_UP = 0.5;

interface Joint {
  name: string;
  /** The skin around it reaches this far. A thick part also stiffens the joints beside it, which lie within its skin. */
  radius: number;
  z: number;
  /** Above the ground. */
  y: number;
}

/**
 * The joints of a body that lies down, from the neck to the tip of its tail. Standing still in one piece, only its
 * lowest spot would touch the ground. A body that lies there is soft, so every part sinks until it does. Only what its
 * legs hang from stays as it is, since they lie under it.
 */
function lying(rest: Rest, held: number[]): Joint[] {
  const { trunk, thick, tail, headThick } = rest;
  const neck = trunk.length - 1;
  const isHeld = (joint: number) => held.some((piece) => piece === joint || piece === joint - 1);
  const joints = trunk.map(({ y, z }, i) => ({
    name: `trunk ${i}`,
    radius: at(thick, i),
    z,
    y: isHeld(i) ? y : at(thick, i),
    rests: { y, z },
    isHeld: isHeld(i),
  }));
  const front = at(joints, neck);
  if (!front.isHeld) front.y = Math.max(front.y, headThick * (1 + HEAD_UP));
  joints.reverse();
  let behind = at(trunk, 0);
  tail.forEach(({ along, drops, long, radius }, i) => {
    behind = { x: 0, y: behind.y - Math.sin(drops) * long, z: behind.z - along };
    joints.push({
      ...{ name: `tail ${i}`, radius, z: behind.z, y: radius },
      ...{ rests: { y: behind.y, z: behind.z }, isHeld: false },
    });
  });
  const longs = joints.slice(1).map(({ rests }, i) => {
    const before = at(joints, i).rests;
    return Math.hypot(rests.y - before.y, rests.z - before.z);
  });
  // A thin part beside a thick one hangs between it and the ground.
  const lift = (joint: number, beside: number, long: number) => {
    const one = at(joints, joint);
    const steepest = Math.max(joint, beside) > neck ? STEEPEST.tail : STEEPEST.back;
    if (!one.isHeld) one.y = Math.max(one.y, at(joints, beside).y - long * steepest);
  };
  longs.forEach((long, i) => {
    lift(i + 1, i, long);
  });
  for (let i = longs.length - 1; i >= 0; i--) lift(i, i + 1, at(longs, i));

  // Flat on the ground it reaches further. The joint at its weight stays where it is.
  const middle = neck - rest.middle;
  const place = (joint: number, beside: number, long: number, way: number) => {
    const [one, other] = [at(joints, joint), at(joints, beside)];
    const across = Math.sqrt(Math.max(0, long ** 2 - (one.y - other.y) ** 2));
    one.z = other.z + (one.isHeld && other.isHeld ? one.rests.z - other.rests.z : way * across);
  };
  for (let i = middle; i > 0; i--) place(i - 1, i, at(longs, i - 1), 1);
  for (let i = middle; i < longs.length; i++) place(i + 1, i, at(longs, i), -1);
  return joints.map(({ name, z, y }) => ({
    ...{ name, z, y },
    radius: Math.max(...joints.map((other) => other.radius - Math.abs(other.z - z))),
  }));
}

interface Spot {
  x: number;
  z: number;
}
interface Laid extends Spot {
  /** How far along the way it is. */
  along: number;
}

/** A body that lies down: its front lays a winding way on the ground, and all of it passes along that same way. */
export class Slither {
  readonly #rest: Rest;
  readonly #wide: number;
  /** Every joint of the trunk and the tail, from the front to the tip of the tail, with its height above the ground. */
  readonly #chain: Joint[];
  /** Metres from the creature's place to its front, and how much of the way is always kept. */
  readonly #reach: number;
  readonly #kept: number;
  readonly #size: number;
  #way: Laid[] = [];
  #last: Spot;
  #amount = 0;
  #wave = 0;
  readonly #swung: { bend: number; facing: number }[] = [];
  #spots: Spot[] = [];

  /** `wide` is the share of its usual winding, and `held` the pieces of its trunk that legs hang from. */
  constructor(rest: Rest, going: Going, wide: number, held: number[]) {
    this.#rest = rest;
    this.#wide = wide;
    this.#chain = lying(rest, held).sort((a, b) => b.z - a.z);
    this.#reach = at(this.#chain, 0).z;
    this.#size = this.#reach - at(this.#chain, this.#chain.length - 1).z;
    this.#kept = this.#size * 1.5 + 1;
    const { x, z, forward } = going;
    this.#last = { x, z };
    for (const back of [this.#kept, 0]) {
      const ahead = this.#reach - back;
      this.#lay({ x: x + forward.x * ahead, z: z + forward.z * ahead });
    }
    this.#follow(0, going.yaw);
  }

  go(seconds: number, going: Going) {
    const { x, z, speed, forward, aside, yaw, yawRate } = going;
    const share = Math.sqrt(this.#size / USUAL_LENGTH);
    const usual = TIGHT / Math.max(0.45, share);
    const tight = Math.min(usual, (2 * Math.PI * MOST_WINDS_PER_SECOND) / Math.max(speed, 0.1));
    const widest = TIGHTEST / (this.#rest.widest * tight * tight);
    const turning = 1 - 0.7 * smooth(1, 5, Math.abs(yawRate));
    const wide = Math.min(WIDE * share, widest) * turning * this.#wide;

    const passed = speed * seconds;
    const onward = (x - this.#last.x) * forward.x + (z - this.#last.z) * forward.z;
    this.#last = { x, z };
    this.#wave += (onward < 0 ? -passed : passed) * tight;
    // It changes with the way it goes and not with time, so that nothing moves when it stops.
    this.#amount = damp(this.#amount, wide, 2.5, passed);
    const winds = this.#amount * Math.sin(this.#wave);
    // After a stop it comes back a little. Then all of it goes back along the way it came.
    if (onward < 0) this.#backUp(-onward);
    else
      this.#goToward(
        {
          x: x + forward.x * this.#reach + aside.x * winds,
          z: z + forward.z * this.#reach + aside.z * winds,
        },
        passed * FRONT_SPEED,
      );
    this.#follow(seconds, yaw);
  }

  /** Its joints, seen by a creature that is here. */
  pose({ x, z, yaw, forward, aside }: Going): Pick<Pose, 'trunk' | 'turns' | 'tail'> {
    const places = new Map<string, { spot: Point; facing: number }>();
    this.#chain.forEach(({ name, y }, i) => {
      const [dx, dz] = [at(this.#spots, i).x - x, at(this.#spots, i).z - z];
      places.set(name, {
        spot: { x: dx * aside.x + dz * aside.z, y, z: dx * forward.x + dz * forward.z },
        facing: (this.#swung[Math.max(1, i)]?.facing ?? yaw) - yaw,
      });
    });
    const place = (name: string) => places.get(name) as { spot: Point; facing: number };
    const { trunk, tail } = this.#rest;
    const turns = trunk
      .slice(1)
      .map((_, i): Turn => ({ yaw: place(`trunk ${i}`).facing, pitch: 0 }));
    // From the neck to the tip of the tail, as the body goes. Where a back folds over itself, that is not the order in
    // which its joints lie on the way, so there they are put as far apart as they are at rest.
    const spots = trunk
      .map((_, i) => place(`trunk ${i}`).spot)
      .reverse()
      .concat(tail.map((_, i) => place(`tail ${i}`).spot));
    const longs = trunk
      .slice(1)
      .map((joint, i) => size(add(joint, at(trunk, i), -1)))
      .reverse()
      .concat(tail.map(({ long }) => long));
    const kept = [at(spots, 0)];
    longs.forEach((long, i) => {
      kept.push(apartBy(long, at(kept, i), { from: at(spots, i), to: at(spots, i + 1) }));
    });
    return { turns, trunk: kept.slice(0, trunk.length).reverse(), tail: kept.slice(trunk.length) };
  }

  /** Takes this much away from the end of the way, but always leaves enough to lie on. */
  #backUp(metres: number) {
    const way = this.#way;
    const end = at(way, way.length - 1);
    const along = Math.max(end.along - metres, at(way, 0).along + this.#size);
    if (along >= end.along) return;
    while (at(way, way.length - 2).along > along) way.pop();
    way[way.length - 1] = { ...this.#onWay(along), along };
  }

  /** Lays the way on toward this place, but no further than this, so that the front never jumps to it. */
  #goToward({ x, z }: Spot, most: number) {
    const end = at(this.#way, this.#way.length - 1);
    const metres = Math.hypot(x - end.x, z - end.z);
    if (metres === 0) return;
    const part = Math.min(1, most / metres);
    this.#lay({ x: mix(end.x, x, part), z: mix(end.z, z, part) });
  }

  #lay({ x, z }: Spot) {
    const [before, last] = this.#way.slice(-2);
    if (before && last && Math.hypot(last.x - before.x, last.z - before.z) < LEAST_STEP)
      this.#way.pop();
    const end = this.#way.at(-1);
    const along = end ? end.along + Math.hypot(x - end.x, z - end.z) : 0;
    this.#way.push({ x, z, along });
    const kept = this.#way.findIndex((spot) => along - spot.along < this.#kept) - 1;
    if (kept > 100) this.#way.splice(0, kept);
  }

  #onWay(along: number): Spot {
    const way = this.#way;
    let [low, high] = [0, way.length - 1];
    while (high - low > 1) {
      const half = (low + high) >> 1;
      if (at(way, half).along > along) high = half;
      else low = half;
    }
    const [a, b] = [at(way, low), at(way, high)];
    const part = clamp((along - a.along) / Math.max(1e-6, b.along - a.along), 0, 1);
    return { x: mix(a.x, b.x, part), z: mix(a.z, b.z, part) };
  }

  /**
   * How much of the way a straight piece of this length takes from here. That is more where the way winds. Folded
   * double, the way may never get that far from here, so there is a limit.
   */
  #wayFor(long: number, { x, z }: Spot, along: number): number {
    let taken = long;
    for (let i = 0; i < 4; i++) {
      const spot = this.#onWay(along - taken);
      taken = clamp(taken + long - Math.hypot(spot.x - x, spot.z - z), long, 1.5 * long);
    }
    return taken;
  }

  /** Puts every joint on the way, as far behind the front as it is at rest. */
  #follow(seconds: number, yaw: number) {
    const end = at(this.#way, this.#way.length - 1).along;
    const chain = this.#chain;
    let facing = yaw;
    const spots: Spot[] = [];
    let along = end;
    chain.forEach(({ z, radius }, i) => {
      const before = spots[i - 1];
      if (!before) {
        spots.push(this.#onWay(end));
        return;
      }
      const long = at(chain, i - 1).z - z;
      along -= this.#wayFor(long, before, along);
      const spot = this.#onWay(along);
      // Pieces keep their length round bends, and never fold back on each other.
      if (long < 0.001) {
        this.#swung[i] = { bend: 0, facing };
        spots.push(before);
        return;
      }
      const wanted = Math.atan2(before.x - spot.x, before.z - spot.z);
      const last = this.#swung[i];
      const was = last ? last.bend : wrap(wanted - facing);
      const most = i === 1 ? Math.PI : clamp((TIGHTEST_CURVE * long) / radius, 0.05, MOST_BEND);
      // Folded double, left and right are the same to it, so it stays on the side where it is.
      const bend = clamp(was + wrap(wanted - facing - was), -most, most);
      const swing = last ? wrap(facing + bend - last.facing) : 0;
      const fastest = SWING_SPEED * seconds;
      facing = last ? last.facing + clamp(swing, -fastest, fastest) : facing + bend;
      this.#swung[i] = { bend, facing };
      spots.push({ x: before.x - Math.sin(facing) * long, z: before.z - Math.cos(facing) * long });
    });
    this.#spots = spots;
  }
}
