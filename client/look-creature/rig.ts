import { Quaternion, Vector3 } from 'three/webgpu';
import { one, vector } from '../creature/numbers.ts';
import type { Body } from './body.ts';

export interface Bone {
  spot: Vector3;
  turn: Quaternion;
}

/** Where every bone is. */
export class Rig {
  readonly bones: Bone[];
  readonly #joints: Vector3[];
  readonly #parents: number[];

  constructor({ joints, parents }: Body) {
    this.#joints = joints.map(vector);
    this.#parents = parents;
    this.bones = joints.map(() => ({ spot: new Vector3(), turn: new Quaternion() }));
  }

  bone = (which: number): Bone => one(this.bones, which);
  /** Where a joint is in the skin as it was made. */
  joint = (which: number): Vector3 => one(this.#joints, which).clone();
  /** The way from one joint to another in the skin as it was made. */
  between = (from: number, to: number): Vector3 => this.joint(to).sub(one(this.#joints, from));

  put(which: number, spot: Vector3, turn: Quaternion) {
    const bone = this.bone(which);
    bone.spot.copy(spot);
    bone.turn.copy(turn);
  }

  /** Where a bone's joint is when it hangs from this other bone. */
  hung(which: number, from: number): Vector3 {
    const { spot, turn } = this.bone(from);
    return this.between(from, which).applyQuaternion(turn).add(spot);
  }

  /** Hangs a bone from its parent, turned this much against it. */
  hang(which: number, turn: Quaternion) {
    const parent = one(this.#parents, which);
    this.put(which, this.hung(which, parent), this.bone(parent).turn.clone().multiply(turn));
  }
}
