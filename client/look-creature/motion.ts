import type { Place } from '@terrain/shared/movement/walk.ts';
import { Quaternion, Vector3 } from 'three/webgpu';
import type { Body } from './body.ts';

/** Only glides so far. */
export class Motion {
  readonly size = 1.4;
  readonly bones: { spot: Vector3; turn: Quaternion }[];
  #groundAt: (x: number, z: number) => { height: number };

  constructor(
    body: Body,
    groundAt: (x: number, z: number) => { height: number },
    _random: () => number,
  ) {
    this.bones = body.joints.map(() => ({ spot: new Vector3(), turn: new Quaternion() }));
    this.#groundAt = groundAt;
  }

  follow(_seconds: number, { x, z }: Place) {
    for (const { spot } of this.bones) spot.set(x, this.#groundAt(x, z).height, z);
  }

  touching(): { x: number; y: number; z: number; isDown: boolean }[] {
    return [];
  }
}
