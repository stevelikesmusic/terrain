import type { Point } from '@terrain/shared/movement/point.ts';
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import type { Lie } from './feet.ts';
import type { Going } from './going.ts';
import type { Under } from './leg.ts';
import type { GroundAt } from './strolling.ts';

export type Lying = Lie & { up: Vector3 };

/** The creature's own space: looking along +z, with the ground under it at 0. */
export class OwnSpace {
  /** Where it is in the world, and how it is turned: ahead, and to lie along the slope. */
  readonly at = new Vector3();
  readonly turn = new Quaternion();
  /** Metres from the middle to where the slope is felt. */
  half = { long: 1, wide: 0.2 };

  /** Puts its space on the ground, along the slope between its ends and between its sides. */
  lieAlong({ x, z, yaw }: Going, groundAt: GroundAt): Lying {
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const height = (left: number, ahead: number) =>
      groundAt(x + cos * left + sin * ahead, z - sin * left + cos * ahead).height;
    const { long, wide } = this.half;
    const slopeAhead = (height(0, long) - height(0, -long)) / (2 * long);
    const slopeLeft = (height(wide, 0) - height(-wide, 0)) / (2 * wide);
    const ahead = new Vector3(sin, slopeAhead, cos).normalize();
    const up = ahead
      .clone()
      .cross(new Vector3(cos, slopeLeft, -sin))
      .normalize();
    const left = up.clone().cross(ahead);
    this.at.set(x, groundAt(x, z).height, z);
    this.turn.setFromRotationMatrix(new Matrix4().makeBasis(left, up, ahead));
    return { left, up, ahead };
  }

  /** How high the ground is at a place in its space, since the real ground is not flat. */
  under({ left, up, ahead }: Lying, groundAt: GroundAt): Under {
    return (toLeft: number, toFront: number) => {
      const spot = this.at.clone().addScaledVector(left, toLeft).addScaledVector(ahead, toFront);
      return (groundAt(spot.x, spot.z).height - spot.y) * up.y;
    };
  }

  /** Where something this high above a spot on the ground is in its space. */
  place({ x, z }: { x: number; z: number }, high: number, groundAt: GroundAt): Point {
    const place = new Vector3(x, groundAt(x, z).height + high, z);
    const { x: left, y, z: ahead } = place.sub(this.at).applyQuaternion(this.turn.clone().invert());
    // Far from the middle of the world, a place on the body is only known to so many digits.
    const exact = (metres: number) => Math.round(metres * 1e7) / 1e7;
    return { x: exact(left), y: exact(y), z: exact(ahead) };
  }
}
