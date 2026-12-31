import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import type { Going } from '../creature/going.ts';
import {
  clamp,
  damp,
  mix,
  one,
  RIGHTWARD,
  smooth,
  soft,
  turnAbout,
  UP,
  vector,
  wrap,
} from '../creature/numbers.ts';
import { type Body, type Leg, PAW_HEIGHT, type TrunkPiece } from './body.ts';
import { type Feet, type Foot, wring } from './feet.ts';
import type { Rig } from './rig.ts';

/** What a leg remembers, so that its joints never jump to another way of bending. */
interface Habit {
  heelAngle: number;
  kneeOut: number;
  hinge: Vector3;
  pole: Vector3;
}

interface Moment {
  seconds: number;
  going: Going;
  trunk: Quaternion;
  run: number;
  /** 0 while standing and 1 on the move. */
  moving: number;
}

/** Bends every leg between its hip and its paw. */
export class Limbs {
  readonly #body: Body;
  readonly #rig: Rig;
  readonly #feet: Feet;
  readonly #groundAt: (x: number, z: number) => number;
  readonly #habits: Habit[];

  constructor(body: Body, rig: Rig, feet: Feet, groundAt: (x: number, z: number) => number) {
    this.#body = body;
    this.#rig = rig;
    this.#feet = feet;
    this.#groundAt = groundAt;
    this.#habits = body.legs.map(() => ({
      heelAngle: 0.5,
      kneeOut: 0,
      hinge: new Vector3(),
      pole: new Vector3(),
    }));
  }

  go(moment: Moment) {
    this.#feet.feet.forEach((foot, i) => {
      this.#bend(foot, one(this.#habits, i), moment, i);
    });
  }

  #bend(foot: Foot, habit: Habit, moment: Moment, i: number) {
    const { seconds, going, trunk, run, moving } = moment;
    const { leg } = foot;
    const { bone } = leg;
    const rig = this.#rig;
    const length = (from: number) => rig.between(bone + from, bone + from + 1).length();
    const [thigh, shin, heel] = [length(0), length(1), length(2)];
    const { legLength } = this.#body;

    // The shoulder blade slides along with its leg, and rises under load.
    const hip = rig.hung(bone, leg.root);
    const slides = clamp(foot.ahead, -0.6, 0.6) * legLength * (leg.hipZ > 0 ? 0.075 : 0.03);
    hip.addScaledVector(going.forward, slides);
    hip.y += (foot.load - 0.4) * 0.018 * legLength * moving;

    const up = this.#groundUp(foot.spot);
    const pawTurn = new Quaternion()
      .setFromUnitVectors(UP, up)
      .multiply(turnAbout(UP, going.yaw + wring(foot.yaw - going.yaw)))
      .multiply(turnAbout(RIGHTWARD, foot.heel));
    const paw = foot.spot.clone().addScaledVector(up, PAW_HEIGHT + Math.max(0, foot.heel) * 0.055);
    const straight = (thigh + shin + heel) * 0.985;
    const span = paw.clone().sub(hip);
    const stretch = span.length() / straight;
    this.#feet.strain(foot, stretch, going);
    // Out of reach, the toe leaves the ground instead of the leg stretching.
    if (stretch > 1) paw.copy(hip).addScaledVector(span, 1 / stretch);

    // The heel swings between a knee as straight as it goes and one folded shut, so it never flips over.
    const facing = turnAbout(UP, going.yaw + soft((foot.yaw - going.yaw) * 0.5, 0.55));
    const air = foot.isInAir ? Math.sin(Math.PI * foot.progress) : 0;
    const lean =
      (clamp(-foot.ahead * 0.75, -0.5, 0.8) + foot.heel * 0.8) * leg.lean +
      leg.fold * air * mix(0.7, 1.15, run);
    const heelWay = vector(leg.shin)
      .normalize()
      .applyAxisAngle(RIGHTWARD, lean)
      .applyQuaternion(facing);
    const toHip = hip.clone().sub(paw).normalize();
    const hinge = vector(leg.hinge).applyQuaternion(facing);
    const away = Math.max(0.02, hip.distanceTo(paw));
    const angleFor = (kneeSpan: number) =>
      Math.acos(
        clamp((away * away + heel * heel - kneeSpan * kneeSpan) / (2 * away * heel), -1, 1),
      );
    const wanted =
      Math.atan2(toHip.clone().cross(heelWay).dot(hinge), toHip.dot(heelWay)) * leg.hock;
    const longest = (thigh + shin) * 0.985;
    const least = Math.max((thigh + shin) * 0.66, Math.abs(thigh - shin) * 1.1);
    const angle = clamp(wrap(wanted - 0.7) + 0.7, Math.min(1.5, angleFor(least)), 2.2);
    habit.heelAngle = damp(habit.heelAngle, angle, foot.isInAir ? 26 : 45, seconds);
    const flat = (way: Vector3, against: Vector3) =>
      way.addScaledVector(against, -way.dot(against));
    flat(hinge, toHip);
    steady(habit.hinge, hinge, moment);
    flat(hinge, toHip).normalize();
    const hock = toHip
      .clone()
      .applyAxisAngle(hinge, Math.min(habit.heelAngle, angleFor(longest)) * leg.hock)
      .multiplyScalar(heel)
      .add(paw);

    const down = hock.clone().sub(hip);
    const distance = clamp(down.length(), Math.abs(thigh - shin) + 0.005, longest);
    down.normalize();
    // The last few percent of its reach are soft, so that a knee eases straight instead of snapping.
    const used = distance / (thigh + shin);
    const eased = used < 0.88 ? 1 : used / (0.88 + 0.12 * (1 - Math.exp(-(used - 0.88) / 0.12)));
    const [upper, lower] = [thigh * eased, shin * eased];
    const along =
      clamp((upper ** 2 + distance ** 2 - lower ** 2) / (2 * upper * distance), -1, 1) * upper;
    const out = Math.sqrt(upper ** 2 - along ** 2);
    const bends = vector(leg.hinge).applyQuaternion(trunk).cross(down);
    const sure = bends.length();
    bends.normalize();
    const outward = going.aside.multiplyScalar(leg.side);
    const poleAt = (kneeOut: number) =>
      flat(bends.clone().addScaledVector(outward, kneeOut), down).normalize();
    const kneeAt = (pole: Vector3) =>
      hip.clone().addScaledVector(down, along).addScaledVector(pole, out);

    // The knee swings out round the belly and the legs in front, instead of through them.
    let kneeOut = 0;
    for (let tries = 0; tries < 3; tries++) {
      const deep = this.#depth(leg, i, hip, kneeAt(poleAt(kneeOut)), hock);
      if (deep < 0.004) break;
      kneeOut = Math.min(1.6, kneeOut + (deep / Math.max(0.05, out)) * 1.3);
    }
    habit.kneeOut = damp(habit.kneeOut, kneeOut, kneeOut > habit.kneeOut ? 40 : 10, seconds);
    const pole = poleAt(habit.kneeOut).multiplyScalar(sure);
    steady(habit.pole, pole, moment);
    flat(pole, down).normalize();
    const knee = kneeAt(pole);

    const axis = down.clone().cross(pole).normalize();
    this.#turn(leg, 0, hip, knee, axis);
    this.#turn(leg, 1, knee, hock, axis);
    this.#turn(leg, 2, hock, paw, axis);
    rig.put(bone + 3, paw, pawTurn);
    // Helper bones turn half way, so that joints keep their thickness.
    [leg.root, bone, bone + 1, bone + 2].forEach((before, k) => {
      const { spot, turn } = rig.bone(bone + k);
      rig.put(bone + 4 + k, spot, rig.bone(before).turn.clone().slerp(turn, 0.5));
    });
  }

  #groundUp({ x, z }: Vector3): Vector3 {
    const e = 0.12;
    const slope = (dx: number, dz: number) =>
      (this.#groundAt(x + dx, z + dz) - this.#groundAt(x - dx, z - dz)) / (2 * e);
    return new Vector3(-slope(e, 0), 1, -slope(0, e)).normalize();
  }

  /** Turns one bone of a leg. They share a hinge, so knees only bend. Hips and ankles do the twisting. */
  #turn({ bone, bindPole }: Leg, which: number, from: Vector3, to: Vector3, axis: Vector3) {
    const made = this.#rig.between(bone + which, bone + which + 1).normalize();
    const now = frame(to.clone().sub(from).normalize(), axis);
    const before = frame(made, made.clone().cross(vector(bindPole)));
    this.#rig.put(bone + which, from, now.multiply(before.invert()));
  }

  /** How deep a leg would be inside the trunk, or inside a leg on its side that is bent already. */
  #depth(leg: Leg, i: number, hip: Vector3, knee: Vector3, hock: Vector3): number {
    const thick = one(leg.radii, 1);
    const shin = knee.clone().lerp(hock, 0.35);
    const thigh = knee.clone().lerp(hip, 0.3);
    let deep = Math.max(0, thick * 0.9 - this.#trunkGap(knee), thick * 0.75 - this.#trunkGap(shin));
    for (let other = i - 2; other >= 0; other -= 2) {
      const gap = (point: Vector3) => this.#legGap(one(this.#body.legs, other), point);
      deep = Math.max(
        deep,
        thick * 1.15 - gap(knee),
        thick * 1.3 - gap(thigh),
        thick * 0.95 - gap(shin),
      );
    }
    return deep;
  }

  #trunkGap(point: Vector3): number {
    const gaps = this.#body.trunk.map((piece) => {
      const { spot, turn } = this.#rig.bone(piece.bone);
      const inSkin = point
        .clone()
        .sub(spot)
        .applyQuaternion(turn.clone().invert())
        .add(this.#rig.joint(piece.bone));
      return pieceGap(piece, inSkin);
    });
    return Math.min(...gaps);
  }

  #legGap({ bone, radii }: Leg, point: Vector3): number {
    const [knee, heel] = [one(radii, 1), one(radii, 2)];
    const thick = [knee * 1.15, knee, heel, heel];
    const gaps = [0, 1, 2].map((k) => {
      const { spot } = this.#rig.bone(bone + k);
      const way = this.#rig
        .bone(bone + k + 1)
        .spot.clone()
        .sub(spot);
      const along = clamp(point.clone().sub(spot).dot(way) / way.lengthSq(), k === 0 ? 0.5 : 0, 1);
      const near = spot.clone().addScaledVector(way, along);
      return near.distanceTo(point) - mix(one(thick, k), one(thick, k + 1), along);
    });
    return Math.min(...gaps);
  }
}

/**
 * Trusts a direction only as far as it is well defined, which its length says. When a leg points along its own hinge,
 * the answer is noise, so the last good one is kept and eased.
 */
function steady(kept: Vector3, wanted: Vector3, { seconds, going }: Moment) {
  const sure = smooth(0.25, 0.75, wanted.length());
  const own = wanted.normalize().clone().applyAxisAngle(UP, -going.yaw);
  if (kept.lengthSq() === 0) kept.copy(own);
  kept.lerp(own, 1 - Math.exp(-seconds * mix(7, 260, sure))).normalize();
  wanted.copy(kept).applyAxisAngle(UP, going.yaw);
}

/** The turn that brings +y to `along`, and +x as near to `axis` as that leaves it. */
function frame(along: Vector3, axis: Vector3): Quaternion {
  const x = axis.clone().addScaledVector(along, -axis.dot(along)).normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, along, x.clone().cross(along)),
  );
}

function pieceGap({ lump, cone }: TrunkPiece, point: Vector3): number {
  if (lump) {
    const from = point.sub(vector(lump.at));
    const radii = vector(lump.radii);
    const near = from.clone().divide(radii).length();
    const steep = from.divide(radii).divide(radii).length();
    return steep < 1e-6 ? -Math.min(...lump.radii) : (near * (near - 1)) / steep;
  }
  if (!cone) return Number.POSITIVE_INFINITY;
  const squeeze = new Vector3(1 / cone.wide, 1, 1);
  const from = point.sub(vector(cone.from)).multiply(squeeze);
  const way = vector(cone.to).sub(vector(cone.from)).multiply(squeeze);
  const along = clamp(from.dot(way) / way.lengthSq(), 0, 1);
  return from.addScaledVector(way, -along).length() - mix(cone.fromRadius, cone.toRadius, along);
}
