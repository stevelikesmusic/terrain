import type { Design } from '@terrain/shared/design/format.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import {
  besideHip,
  canReach,
  CLEAR_BY,
  COMFORTABLE,
  type Hip,
  hipOf,
  LEAST,
  LEG_ENDS,
  type Limb,
  leastHeight,
  limbsOf,
  type Pose,
  reachBeside,
  roomAhead,
  stanceOf,
  TILTS,
} from '@terrain/shared/movement/stance.ts';
import { type Trunk, trunkAt, type Volume } from '@terrain/shared/movement/trunk.ts';
import { legOverlap } from './overlap.ts';
import { dot, minus, size, unit } from './point.ts';

export interface StandingLeg {
  id: number;
  side: 'left' | 'right';
  hip: Point;
  knee: Point;
  ankle: Point;
  /** Whether it stands, or hangs because it can't reach the ground. */
  onGround: boolean;
}

/** An adult body at rest on level ground at y = 0, looking along +z. */
export interface StandingBody {
  volumes: Volume[];
  legs: StandingLeg[];
  carriedBy: 'legs' | 'belly';
  weightAt: Point;
  /** How hard its back is, from 0 to 1. */
  stiff: number;
}

/** How the pieces of a body are held, whatever they are made of. */
type Held = Omit<StandingBody, 'stiff'>;

/** Poses to try before settling for legs that touch. */
const MOST_POSES = 24;
export function standing(design: Design): StandingBody {
  const limbs = limbsOf(design);
  const stance = stanceOf(design);
  const held =
    stance.carriedBy === 'legs' ? onLegs(design, limbs, stance.poses) : onBelly(design, limbs).body;
  return { ...held, stiff: stiffnessOf(design) };
}

/**
 * Like `standing`, but always quick enough for every frame of a finger's movement: about a millisecond, where
 * `standing` can take a quarter of a second. It stands on the same legs, which may bump into each other.
 */
export function quickStanding(design: Design): StandingBody {
  const stance = stanceOf(design);
  return standingIn(design, stance.carriedBy === 'legs' ? stance.poses[0] : undefined);
}

/** Stands in this pose on the legs that reach the ground, or lies down without one. As quick as `quickStanding`. */
export function standingIn(design: Design, pose: Pose | undefined): StandingBody {
  const limbs = limbsOf(design);
  const { body } = pose
    ? arrange(trunkAt(design, pose.tilt, pose.height), limbs, 'legs', STEADY)
    : onBelly(design, limbs, STEADY);
  return { ...body, stiff: stiffnessOf(design) };
}

/** How hard its back is, where long pieces count for more. */
function stiffnessOf({ spine }: Design) {
  const long = spine.reduce((sum, { length }) => sum + length, 0);
  return spine.reduce((sum, { length, hardness }) => sum + length * hardness, 0) / long / 100;
}

/** The first pose in which no leg touches anything, or else the one in which they touch least. */
function onLegs(design: Design, limbs: Limb[], poses: Pose[]): Held {
  const longest = Math.max(...limbs.map(({ length }) => length));
  let best: Arranged | undefined;
  const tried: Pose[] = [];
  for (const { tilt, height } of poses) {
    // A pose much like one that failed would fail too.
    const isLike = (one: Pose) =>
      Math.abs(one.tilt - tilt) < 0.1 && Math.abs(one.height - height) < longest * 0.08;
    if (tried.some(isLike)) continue;
    if (tried.push({ tilt, height }) > MOST_POSES) break;
    const arranged = arrange(trunkAt(design, tilt, height), limbs, 'legs');
    if (!best || arranged.touching < best.touching) best = arranged;
    if (best.touching === 0) break;
  }
  return (best as Arranged).body;
}

/** Lying as it would settle: with its weight as low as it goes. */
function onBelly(design: Design, limbs: Limb[], holds = HOLDS): Arranged {
  const lying = TILTS.map((tilt) => {
    const trunk = trunkAt(design, tilt, 0);
    const height = leastHeight(
      trunk,
      limbs,
      limbs.map((limb) => hipOf(trunk, limb)),
    );
    return { tilt, height, weight: trunk.weightAt.y + height + 0.02 * tilt ** 2 };
  }).reduce((a, b) => (b.weight < a.weight ? b : a));
  return arrange(trunkAt(design, lying.tilt, lying.height), limbs, 'belly', holds);
}

interface Arranged {
  body: Held;
  /** Metres that legs reach into something, all added up. */
  touching: number;
}

/** One way to hold a leg. */
interface Hold {
  /** Which way the knee points. */
  forward: 1 | -1;
  /** How much the knee points to the side. */
  out: number;
  /** How much further to the side the foot stands, as a share of the leg's length. */
  aside: number;
  /** How much further to the front, in the same way. */
  ahead: number;
}
/** From the most natural to the oddest. */
const HOLDS: Hold[] = [0, 0.1, 0.2, 0.35, 0.5]
  .flatMap((aside) =>
    [0, 0.15, -0.15, 0.3, -0.3].flatMap((ahead) =>
      [0.3, 1, 3].flatMap((out) =>
        ([1, -1] as const).map((forward) => ({ forward, out, aside, ahead })),
      ),
    ),
  )
  .sort((a, b) => oddness(a) - oddness(b));

function oddness({ out, aside, ahead }: Hold) {
  return out * 0.005 + aside * 0.1 + Math.abs(ahead) * 0.1;
}
/** The ones that leave a foot where it is. */
const STEADY = HOLDS.filter(({ aside, ahead }) => aside === 0 && ahead === 0);
/** How odd it is for a knee to point the other way than its place on the body suggests. */
const WRONG_WAY = 0.02;

/** Puts the legs under a body, each in the most natural way that keeps it clear of everything else. */
function arrange(
  trunk: Trunk,
  limbs: Limb[],
  carriedBy: StandingBody['carriedBy'],
  holds = HOLDS,
): Arranged {
  const hips = limbs.map((limb) => hipOf(trunk, limb));
  const feet = limbs.map((limb, i) => footPlace(limb, hips[i] as Hip, carriedBy));
  if (carriedBy === 'legs') holdWeight(limbs, hips, feet, trunk.weightAt.z);

  const pairs: Pair[] = [];
  let touching = 0;
  // Twice, since the first legs were placed before there was anything to keep clear of.
  for (let round = 0; round < 2; round++) {
    touching = 0;
    limbs.forEach((limb, i) => {
      const hip = hips[i] as Hip;
      const natural = limbs.length === 1 || hip.z < trunk.weightAt.z ? 1 : -1;
      const others = pairs.filter((_, n) => n !== i).flatMap(({ volumes }) => volumes);
      const obstacles = [...trunk.volumes, ...others];
      let best: { cost: number; touches: number; pair: Pair } | undefined;
      for (const hold of holds) {
        if (best && oddness(hold) >= best.cost) break;
        const odd = oddness(hold) + (hold.forward === natural ? 0 : WRONG_WAY);
        const pair = pairOf(limb, hip, feet[i] as Foot, hold);
        const most = best ? best.cost / 10 : Number.POSITIVE_INFINITY;
        const touches = reachesInto(pair, obstacles, most);
        const cost = touches * 10 + odd;
        if (!best || cost < best.cost) best = { cost, touches, pair };
      }
      if (best) pairs[i] = best.pair;
      touching += best?.touches ?? 0;
    });
  }
  const legs = pairs.flatMap((pair) => pair.legs);
  const { z } = trunk.weightAt;
  // Feet moved out of the way may no longer have the weight between them.
  if (carriedBy === 'legs' && !isBetweenFeet(z, legs) && holds !== STEADY)
    return arrange(trunk, limbs, carriedBy, STEADY);
  const volumes = [...trunk.volumes, ...pairs.flatMap((pair) => pair.volumes)];
  return { body: { volumes, legs, carriedBy, weightAt: trunk.weightAt }, touching };
}

interface Pair {
  legs: [StandingLeg, StandingLeg];
  volumes: Volume[];
}

/** Metres that the left leg of this pair reaches into other things and its twin. Stops counting at `most`. */
function reachesInto({ volumes }: Pair, others: Volume[], most: number): number {
  const [left, right] = (['left', 'right'] as const).map((side) =>
    volumes.filter(({ limb }) => limb?.endsWith(side)),
  ) as [Volume[], Volume[]];
  let sum = 0;
  for (const own of left)
    for (const other of [...others, ...right]) {
      sum += Math.max(0, legOverlap(own, other) + CLEAR_BY);
      if (sum >= most) return sum;
    }
  for (const { from, to, fromRadius, toRadius, tall } of left)
    sum += Math.max(0, fromRadius * tall - from.y, toRadius * tall - to.y);
  return sum;
}

interface Foot {
  ankle: Point;
  onGround: boolean;
}

/** Where a foot stands, or where it hangs if it can't reach the ground. */
function footPlace(limb: Limb, hip: Hip, carriedBy: StandingBody['carriedBy']): Foot {
  const place = besideHip(limb, hip);
  if (canReach(limb, hip, place)) return { ankle: place, onGround: true };
  const way = unit({ x: place.x - hip.x, y: Math.min(0, place.y - hip.y), z: 0 });
  const share = carriedBy === 'legs' ? COMFORTABLE : LEAST;
  const ankle = add(hip, way, share * limb.length);
  return { ankle: { ...ankle, y: Math.max(ankle.y, place.y) }, onGround: false };
}

/** Moves feet forward or back together, as little as needed to have the weight between them. */
function holdWeight(limbs: Limb[], hips: Hip[], feet: Foot[], weightAt: number) {
  const standing = feet.flatMap((foot, i) => {
    const room = roomAhead(limbs[i] as Limb, hips[i] as Hip, foot.ankle);
    return foot.onGround ? [{ foot, room, z: foot.ankle.z }] : [];
  });
  const places = standing.map(({ z }) => z);
  if (weightAt >= Math.min(...places) && weightAt <= Math.max(...places)) return;
  const enough = standing.filter(({ z, room }) => Math.abs(weightAt - z) <= room);
  const least = Math.min(...enough.map(({ z }) => Math.abs(weightAt - z)));
  const shift = least * Math.sign(weightAt - (places[0] as number));
  for (const { foot, room, z } of standing)
    foot.ankle = { ...foot.ankle, z: z + clamp(shift, -room, room) };
}

const isBetweenFeet = (weightAt: number, legs: StandingLeg[]) => {
  const places = legs.filter(({ onGround }) => onGround).map(({ ankle }) => ankle.z);
  return Math.min(...places) <= weightAt + 0.001 && Math.max(...places) >= weightAt - 0.001;
};

const kneeRadius = ({ radius }: Pick<Limb, 'radius'>) => radius * LEG_ENDS.knee;
/** How many places further out are tried for a foot, up to as far as it reaches. */
const STEPS_OUT = 12;

/** A leg held like this, and its twin. */
function pairOf(limb: Limb, hip: Hip, foot: Foot, hold: Hold): Pair {
  const [away, down] = [foot.ankle.x - hip.x, foot.ankle.y - hip.y];
  const front = Math.max(0, reachBeside(limb, Math.hypot(away, down)));
  const z = clamp(foot.ankle.z - hip.z + hold.ahead * limb.length, -front, front);
  const side = reachBeside(limb, Math.hypot(down, z));
  const x = clamp(away + hold.aside * limb.length, away, Math.max(away, side));
  const ankleAt = (x: number) => ({ x: hip.x + x, y: foot.ankle.y, z: hip.z + z });
  let ankle = ankleAt(x);
  let knee = kneeOf(limb, hip, ankle, hold);
  // Folded, a leg with a long thigh has its knee below its ankle. Its foot goes out until the knee is off the ground.
  for (let i = 1; i <= STEPS_OUT && knee.y < kneeRadius(limb) - 1e-9; i++) {
    ankle = ankleAt(x + ((Math.max(x, side) - x) * i) / STEPS_OUT);
    knee = kneeOf(limb, hip, ankle, hold);
  }
  const left: StandingLeg = {
    id: limb.id,
    side: 'left',
    hip: { x: hip.x, y: hip.y, z: hip.z },
    knee,
    ankle,
    onGround: foot.onGround,
  };
  const mirrored = (point: Point) => ({ ...point, x: -point.x });
  // It looks along +z with +y up, so its right is towards -x.
  const right: StandingLeg = {
    ...left,
    side: 'right',
    hip: mirrored(left.hip),
    knee: mirrored(left.knee),
    ankle: mirrored(ankle),
  };
  return { legs: [left, right], volumes: [left, right].flatMap((leg) => legVolumes(leg, limb)) };
}

/** Where the knee is, for a thigh and shin of fixed lengths between these two points. */
function kneeOf(limb: Limb, hip: Point, ankle: Point, { forward, out }: Hold): Point {
  const line = minus(ankle, hip);
  const far = size(line);
  const way = unit(line);
  const thigh = (limb.length * limb.knee) / 100;
  const shin = limb.length - thigh;
  const along = (thigh ** 2 - shin ** 2 + far ** 2) / (2 * far);
  const off = Math.sqrt(Math.max(0, thigh ** 2 - along ** 2));
  // The further a leg is folded, the more its knee goes up and out, away from the body.
  const folded = clamp((COMFORTABLE - far / limb.length) / (COMFORTABLE - LEAST), 0, 1);
  const wish = { x: out + folded, y: folded, z: forward * (1 - 0.7 * folded) };
  const middle = add({ x: hip.x, y: hip.y, z: hip.z }, way, along);
  const bend = unit(add(wish, way, -dot(wish, way)));
  return add(middle, atLeastUp(bend, way, (kneeRadius(limb) - middle.y) / (off || 1)), off);
}

/** This way for a knee to point, square to its leg, or the nearest one that goes up by so much. */
export function atLeastUp(bend: Point, leg: Point, up: number): Point {
  if (bend.y >= up) return bend;
  const highest = unit(add({ x: 0, y: 1, z: 0 }, leg, -leg.y));
  if (highest.y <= up) return highest;
  const aside = unit(add(bend, highest, -dot(bend, highest)));
  const share = up / highest.y;
  return add(add({ x: 0, y: 0, z: 0 }, highest, share), aside, Math.sqrt(1 - share ** 2));
}

function legVolumes({ id, side, hip, knee, ankle }: StandingLeg, { radius, foot }: Limb): Volume[] {
  const same = { limb: `${id} ${side}`, tall: 1 };
  const atKnee = kneeRadius({ radius });
  const atAnkle = Math.min(radius * LEG_ENDS.ankle, foot.radius * foot.tall);
  const flat = foot.length - 2 * foot.radius;
  const beside = foot.width / 2 - foot.radius;
  const heel = add(ankle, { x: -beside, y: 0, z: -Math.min(flat, foot.length * 0.2) });
  const toe = add(heel, { x: 2 * beside, y: 0, z: flat });
  return [
    { ...same, of: 'thigh', from: hip, to: knee, fromRadius: radius, toRadius: atKnee },
    { ...same, of: 'shin', from: knee, to: ankle, fromRadius: atKnee, toRadius: atAnkle },
    {
      ...same,
      of: 'foot',
      from: heel,
      to: toe,
      fromRadius: foot.radius,
      toRadius: foot.radius,
      tall: foot.tall,
    },
  ];
}
