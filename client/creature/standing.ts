import type { Design } from '@terrain/shared/design/format.ts';
import { footOf, legsFromRumpToHead } from '@terrain/shared/design/rules.ts';
import { legOverlap } from './overlap.ts';
import { add, clamp, dot, minus, type Point, size, unit } from './point.ts';
import { type Trunk, trunkAt } from './trunk.ts';

/** A rounded piece of a body that narrows evenly from one end to the other. Sizes are metres. */
export interface Volume {
  of: 'trunk' | 'head' | 'tail' | 'thigh' | 'shin' | 'foot';
  /** Which leg it belongs to, such as `4 left`. */
  limb?: string;
  from: Point;
  to: Point;
  fromRadius: number;
  toRadius: number;
  /** Height as a share of width. */
  tall: number;
}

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
}

/** Sizes of a pair of legs, in metres. */
interface Limb {
  id: number;
  along: number;
  /** Radians from the top of the body. */
  around: number;
  length: number;
  thigh: number;
  radius: number;
  /** The radius is that of its rounded edge. */
  foot: { length: number; width: number; radius: number; tall: number };
}

// How a body likes to stand. These are looks, not play: the server knows nothing of them.
/** Distance from hip to ankle, as a share of the leg's length. */
const COMFORTABLE = 0.88;
const FURTHEST = 0.96;
const LEAST = 0.5;
/** How far a foot may stand ahead of or behind its hip, as a share of the leg's length. */
const MOST_SHIFT = 0.45;
const TILTS = Array.from({ length: 61 }, (_, i) => ((i - 25) * 2 * Math.PI) / 180);
/** Radians of tilt, and share of folding, that feel as bad as each other. */
const EASY_TILT = 0.5;
const EASY_FOLD = 0.35;
/** How bad it is to leave a leg hanging, on the same scale. */
const HANGING = 3;
const HEIGHTS = 8;
/** Poses to try before settling for legs that touch. */
const MOST_POSES = 24;
const LEAST_CLEARANCE = 0.01;
/** Legs keep at least this far from each other and the body. */
const CLEAR_BY = 0.005;

const LEG_ENDS = { knee: 0.75, ankle: 0.5 };

export function standing(design: Design): StandingBody {
  const limbs = limbsOf(design);
  const up = onLegs(design, limbs);
  if (up?.touching === 0) return up.body;
  const lying = onBelly(design, limbs);
  return up && up.touching <= lying.touching ? up.body : lying.body;
}

function limbsOf(design: Design): Limb[] {
  return legsFromRumpToHead(design.parts).map((leg) => {
    const radius = leg.width / 2000;
    const foot = footOf(leg, design.parts);
    const footLength = foot ? foot.length / 1000 : radius * 2 * LEG_ENDS.ankle;
    const footWidth = foot ? foot.width / 1000 : footLength;
    return {
      id: leg.id,
      along: leg.along / 100,
      around: (leg.around * Math.PI) / 180,
      length: leg.length / 1000,
      thigh: (leg.length * leg.knee) / 100_000,
      radius,
      foot: {
        length: footLength,
        width: footWidth,
        radius: Math.min(footWidth, footLength) / 2,
        tall: foot ? 0.5 : 1,
      },
    };
  });
}

interface Hip extends Point {
  /** How far the body bulges out where the leg passes it. */
  bulge: number;
}

function hipOf(trunk: Trunk, limb: Limb): Hip {
  const { at, up, radius, tall } = trunk.along(limb.along);
  // The leg starts a little inside the body, so that the two are one.
  const inside = 0.8;
  const hip = add(at, up, Math.cos(limb.around) * radius * tall * inside);
  const near = limb.length * 0.45;
  return {
    ...hip,
    x: Math.sin(limb.around) * radius * inside,
    bulge: trunk.widest(hip.z - near, hip.z + near),
  };
}

const ankleHeight = ({ foot }: Limb) => foot.radius * foot.tall;

/** The pose with the most comfortable legs that carries the weight, if there is one. */
function onLegs(design: Design, limbs: Limb[]): Arranged | undefined {
  const poses: { cost: number; tilt: number; height: number }[] = [];
  for (const tilt of limbs.length > 0 ? TILTS : []) {
    const low = trunkAt(design, tilt, 0);
    const hips = limbs.map((limb) => hipOf(low, limb));
    const least = leastHeight(low, limbs, hips) + LEAST_CLEARANCE;
    const wished = limbs.map(
      (limb, i) => limb.length * COMFORTABLE + ankleHeight(limb) - (hips[i] as Hip).y,
    );
    const between = (Math.max(...wished) - least) / HEIGHTS;
    const heights = [...wished, ...Array.from({ length: HEIGHTS }, (_, i) => least + between * i)];
    for (const height of heights) {
      if (height < least) continue;
      const cost = discomfort(limbs, hips, height, low.weightAt.z, tilt);
      if (cost !== undefined) poses.push({ cost, tilt, height });
    }
  }
  // The first pose in which no leg touches anything, or else the one in which they touch least.
  const longest = Math.max(...limbs.map(({ length }) => length));
  let best: Arranged | undefined;
  const tried: { tilt: number; height: number }[] = [];
  for (const { tilt, height } of poses.sort((a, b) => a.cost - b.cost)) {
    // A pose much like one that failed would fail too.
    const isLike = (one: { tilt: number; height: number }) =>
      Math.abs(one.tilt - tilt) < 0.1 && Math.abs(one.height - height) < longest * 0.08;
    if (tried.some(isLike)) continue;
    if (tried.push({ tilt, height }) > MOST_POSES) break;
    const arranged = arrange(trunkAt(design, tilt, height), limbs, 'legs');
    if (arranged && (!best || arranged.touching < best.touching)) best = arranged;
    if (best?.touching === 0) break;
  }
  return best;
}

/** How far to lift the body for nothing to be in the ground. */
const leastHeight = (trunk: Trunk, limbs: Limb[], hips: Hip[]) =>
  Math.max(-trunk.lowest, ...hips.map((hip, i) => (limbs[i] as Limb).radius - hip.y));

/** How far this is from standing at ease. Undefined when it would fall over. */
function discomfort(
  limbs: Limb[],
  hips: Hip[],
  height: number,
  weightAt: number,
  tilt: number,
): number | undefined {
  let cost = (tilt / EASY_TILT) ** 2;
  let [back, front] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  limbs.forEach((limb, i) => {
    const hip = hips[i] as Hip;
    const down = height + hip.y - ankleHeight(limb);
    if (down > FURTHEST * limb.length) {
      cost += HANGING;
      return;
    }
    cost += ((down / limb.length - COMFORTABLE) / EASY_FOLD) ** 2;
    const room = Math.min(MOST_SHIFT * limb.length, reachBeside(limb, down));
    back = Math.min(back, hip.z - room);
    front = Math.max(front, hip.z + room);
  });
  return weightAt < back || weightAt > front ? undefined : cost;
}

/** How far from straight below its hip an ankle can be, this far down. */
const reachBeside = (limb: Limb, down: number) =>
  Math.sqrt(Math.max(0, (FURTHEST * limb.length) ** 2 - down ** 2));

/** Lying as it would settle: with its weight as low as it goes. */
function onBelly(design: Design, limbs: Limb[]): Arranged {
  const lying = TILTS.map((tilt) => {
    const trunk = trunkAt(design, tilt, 0);
    const height = leastHeight(
      trunk,
      limbs,
      limbs.map((limb) => hipOf(trunk, limb)),
    );
    return { tilt, height, weight: trunk.weightAt.y + height + 0.02 * tilt ** 2 };
  }).reduce((a, b) => (b.weight < a.weight ? b : a));
  return arrange(trunkAt(design, lying.tilt, lying.height), limbs, 'belly') as Arranged;
}

interface Arranged {
  body: StandingBody;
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
/** How odd it is for a knee to point the other way than its place on the body suggests. */
const WRONG_WAY = 0.02;

/** Puts the legs under a body, each in the most natural way that keeps it clear of everything else. */
function arrange(
  trunk: Trunk,
  limbs: Limb[],
  carriedBy: StandingBody['carriedBy'],
): Arranged | undefined {
  const hips = limbs.map((limb) => hipOf(trunk, limb));
  const feet = limbs.map((limb, i) => footPlace(limb, hips[i] as Hip, carriedBy));
  if (carriedBy === 'legs' && !holdsWeight(limbs, hips, feet, trunk.weightAt.z)) return undefined;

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
      for (const hold of HOLDS) {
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
  if (carriedBy === 'legs' && !isBetweenFeet(z, legs)) return undefined;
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

/** Where a foot would like to be: below its hip, out of the way of the body. On the left, which is towards +x. */
function footPlace(limb: Limb, hip: Hip, carriedBy: StandingBody['carriedBy']): Foot {
  const y = ankleHeight(limb);
  const down = hip.y - y;
  const beside = Math.max(
    hip.x + limb.length * 0.04,
    hip.bulge + Math.max(limb.radius, limb.foot.width / 2),
    limb.foot.width / 2 + CLEAR_BY,
  );
  // A leg too long to stand straight goes out to the side.
  const sideways = Math.sqrt(Math.max(0, (LEAST * limb.length) ** 2 - down ** 2));
  const x = Math.max(beside, hip.x + sideways);
  if (Math.hypot(x - hip.x, down) <= FURTHEST * limb.length)
    return { ankle: { x, y, z: hip.z }, onGround: true };
  const way = unit({ x: x - hip.x, y: -Math.max(0, down), z: 0 });
  const share = carriedBy === 'legs' ? COMFORTABLE : LEAST;
  const ankle = add(hip, way, share * limb.length);
  return { ankle: { ...ankle, y: Math.max(ankle.y, y) }, onGround: false };
}

/** Moves feet forward or back as little as needed to have the weight between them. False if no foot can stand. */
function holdsWeight(limbs: Limb[], hips: Hip[], feet: Foot[], weightAt: number): boolean {
  const places = () => feet.filter(({ onGround }) => onGround).map(({ ankle }) => ankle.z);
  if (places().length === 0) return false;
  const shift = clamp(weightAt, Math.min(...places()), Math.max(...places()));
  feet.forEach((foot, i) => {
    if (!foot.onGround) return;
    const [limb, hip] = [limbs[i] as Limb, hips[i] as Hip];
    const room = reachBeside(limb, Math.hypot(foot.ankle.x - hip.x, hip.y - foot.ankle.y));
    const z = clamp(foot.ankle.z + weightAt - shift, hip.z - room, hip.z + room);
    foot.ankle = { ...foot.ankle, z };
  });
  return true;
}

const isBetweenFeet = (weightAt: number, legs: StandingLeg[]) => {
  const places = legs.filter(({ onGround }) => onGround).map(({ ankle }) => ankle.z);
  return Math.min(...places) <= weightAt + 0.001 && Math.max(...places) >= weightAt - 0.001;
};

/** A leg held like this, and its twin. */
function pairOf(limb: Limb, hip: Hip, foot: Foot, hold: Hold): Pair {
  const [away, down] = [foot.ankle.x - hip.x, foot.ankle.y - hip.y];
  const front = Math.max(0, reachBeside(limb, Math.hypot(away, down)));
  const z = clamp(foot.ankle.z - hip.z + hold.ahead * limb.length, -front, front);
  const side = reachBeside(limb, Math.hypot(down, z));
  const x = clamp(away + hold.aside * limb.length, away, Math.max(away, side));
  const ankle = { x: hip.x + x, y: foot.ankle.y, z: hip.z + z };
  const left: StandingLeg = {
    id: limb.id,
    side: 'left',
    hip: { x: hip.x, y: hip.y, z: hip.z },
    knee: kneeOf(limb, hip, ankle, hold),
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
  const shin = limb.length - limb.thigh;
  const along = (limb.thigh ** 2 - shin ** 2 + far ** 2) / (2 * far);
  const off = Math.sqrt(Math.max(0, limb.thigh ** 2 - along ** 2));
  // The further a leg is folded, the more its knee goes up and out, away from the body.
  const folded = clamp((COMFORTABLE - far / limb.length) / (COMFORTABLE - LEAST), 0, 1);
  const wish = { x: out + folded, y: folded, z: forward * (1 - 0.7 * folded) };
  const bend = unit(add(wish, way, -dot(wish, way)));
  return add(add({ x: hip.x, y: hip.y, z: hip.z }, way, along), bend, off);
}

function legVolumes({ id, side, hip, knee, ankle }: StandingLeg, { radius, foot }: Limb): Volume[] {
  const same = { limb: `${id} ${side}`, tall: 1 };
  const atKnee = radius * LEG_ENDS.knee;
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
