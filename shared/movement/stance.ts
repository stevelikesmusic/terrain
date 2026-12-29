import type { Design } from '../design/format.ts';
import { footOf, legsFromRumpToHead } from '../design/rules.ts';
import { add, clamp, type Point, unit } from './point.ts';
import { type Trunk, trunkAt } from './trunk.ts';

/**
 * How an adult body rests on level ground. The server and the drawing both use this, so a creature that lies down also
 * moves like one. It takes about a millisecond, so work it out once for each design.
 */
export type Stance =
  | {
      carriedBy: 'legs';
      /** The ids of the legs that carry it. The others hang. */
      legs: number[];
      /** The ways to stand on those legs, from the most to the least comfortable. */
      poses: Pose[];
      /** How surely each leg can stand while the body keeps its balance, from 0 to 1, by its id. */
      reach: Map<number, number>;
    }
  | { carriedBy: 'belly'; because: 'no leg reaches' | 'no balance' };

export interface Pose {
  /** Radians that the rump end of the back points up. */
  tilt: number;
  /** Metres from the ground to the rump. */
  height: number;
}

/** Sizes of a pair of legs, in metres. */
export interface Limb {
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
export const COMFORTABLE = 0.88;
export const FURTHEST = 0.96;
export const LEAST = 0.5;
/** How far a foot may stand ahead of or behind its hip, as a share of the leg's length. */
export const MOST_SHIFT = 0.45;
export const TILTS = Array.from({ length: 61 }, (_, i) => ((i - 25) * 2 * Math.PI) / 180);
/** Radians of tilt, and share of folding, that feel as bad as each other. */
export const EASY_TILT = 0.5;
export const EASY_FOLD = 0.35;
/** How bad it is to leave a leg hanging, on the same scale. */
export const HANGING = 3;
export const HEIGHTS = 8;
/** A leg this much shorter than its furthest reach, as a share of its length, is sure to reach the ground. */
const SURE_REACH = 0.1;
/** Feet that can stand this much beyond the weight, as a share of the leg's length, are sure to hold it. */
const SURE_BALANCE = 0.2;
const LEAST_CLEARANCE = 0.01;
/** Legs keep at least this far from each other and the body. */
export const CLEAR_BY = 0.005;

export const LEG_ENDS = { knee: 0.75, ankle: 0.5 };

export function stanceOf(design: Design): Stance {
  const limbs = limbsOf(design);
  let reaches = false;
  const reach = new Map<number, number>();
  const found: (Pose & { cost: number; legs: number[] })[] = [];
  for (const tilt of TILTS) {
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
      const pose = tryPose(limbs, hips, height, low.weightAt.z, tilt);
      if (pose.legs.length > 0) reaches = true;
      if (pose.balance <= 0) continue;
      found.push({ tilt, height, cost: pose.cost, legs: pose.legs });
      limbs.forEach(({ id }, i) => {
        const sure = Math.min(pose.balance, pose.reach[i] as number);
        reach.set(id, Math.max(reach.get(id) ?? 0, sure));
      });
    }
  }
  const [best, ...others] = found.sort((a, b) => a.cost - b.cost);
  if (!best) return { carriedBy: 'belly', because: reaches ? 'no balance' : 'no leg reaches' };
  const same = others.filter(({ legs }) => String(legs) === String(best.legs));
  return { carriedBy: 'legs', legs: best.legs, poses: [best, ...same], reach };
}

/** How far this is from standing at ease, on which legs, and whether they can hold the weight between them. */
function tryPose(limbs: Limb[], hips: Hip[], height: number, weightAt: number, tilt: number) {
  let cost = (tilt / EASY_TILT) ** 2;
  let [behind, ahead] = [0, 0];
  const legs: number[] = [];
  const reach = limbs.map((limb, i) => {
    const low = hips[i] as Hip;
    const hip = { ...low, y: low.y + height };
    const { ankle, onGround } = footPlace(limb, hip, 'legs');
    if (!onGround) {
      cost += HANGING;
      return 0;
    }
    legs.push(limb.id);
    const down = hip.y - ankle.y;
    cost += ((down / limb.length - COMFORTABLE) / EASY_FOLD) ** 2;
    const room = Math.min(MOST_SHIFT * limb.length, roomAhead(limb, hip, ankle));
    const far = Math.hypot(ankle.x - hip.x, down) / limb.length;
    const sure = clamp((FURTHEST - far) / SURE_REACH, 0, 1);
    const enough = SURE_BALANCE * limb.length;
    behind = Math.max(behind, Math.min(sure, (weightAt - hip.z + room) / enough));
    ahead = Math.max(ahead, Math.min(sure, (hip.z + room - weightAt) / enough));
    return sure;
  });
  return { cost, legs, reach, balance: Math.min(behind, ahead) };
}

/** How far a foot can go forward or back from beside its hip. */
export const roomAhead = (limb: Limb, hip: Point, ankle: Point) =>
  reachBeside(limb, Math.hypot(ankle.x - hip.x, hip.y - ankle.y));

export function limbsOf(design: Design): Limb[] {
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

export interface Hip extends Point {
  /** How far the body bulges out where the leg passes it. */
  bulge: number;
}

export function hipOf(trunk: Trunk, limb: Limb): Hip {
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

export const ankleHeight = ({ foot }: Limb) => foot.radius * foot.tall;

/** How far to lift the body for nothing to be in the ground. */
export const leastHeight = (trunk: Trunk, limbs: Limb[], hips: Hip[]) =>
  Math.max(-trunk.lowest, ...hips.map((hip, i) => (limbs[i] as Limb).radius - hip.y));

/** How far from straight below its hip an ankle can be, this far down. */
export const reachBeside = (limb: Limb, down: number) =>
  Math.sqrt(Math.max(0, (FURTHEST * limb.length) ** 2 - down ** 2));

export interface Foot {
  ankle: Point;
  onGround: boolean;
}

/** Where a foot would like to be: below its hip, out of the way of the body. On the left, which is towards +x. */
export function footPlace(limb: Limb, hip: Hip, carriedBy: Stance['carriedBy']): Foot {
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
