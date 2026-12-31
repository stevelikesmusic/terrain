import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  type InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import type { Entry } from './plant-choice.ts';

/* Where each plant stands, and handing the ones to be drawn to a model. */

type Valley = ReturnType<typeof theValley>;

export interface Placed {
  x: number;
  z: number;
  /** Which of its kind's looks it has. */
  shape: number;
  matrix: Matrix4;
  shadow: Matrix4;
  /** Where the trunk stands that it clears from view with, if not where it is itself. */
  trunk?: { x: number; z: number };
}

/** Where each plant's model and the dark patch under it go. */
export function placed(
  valley: Valley,
  plants: readonly {
    x: number;
    z: number;
    size: number;
    turn: number;
    shape: number;
    /** How many metres above the ground its model is put. */
    lift?: number;
    trunk?: { x: number; z: number };
  }[],
  shadowMetres = 0,
): Placed[] {
  const up = new Vector3(0, 1, 0);
  return plants.map(({ x, z, size, turn, shape, lift = 0, trunk }) => {
    const { height, slope } = valley.groundAt(x, z);
    const at = new Vector3(x, height + lift, z);
    const matrix = new Matrix4().compose(
      at,
      new Quaternion().setFromAxisAngle(up, turn * 2 * Math.PI),
      new Vector3(size, size, size),
    );
    const normal = new Vector3(-slope.x, 1, -slope.z).normalize();
    const shadow = new Matrix4().compose(
      at.clone().setY(height + 0.12),
      new Quaternion().setFromUnitVectors(up, normal),
      new Vector3(size, size, size).multiplyScalar(shadowMetres),
    );
    return { x, z, shape, matrix, shadow, ...(trunk && { trunk }) };
  });
}

export function fill(
  mesh: InstancedMesh,
  plants: readonly Placed[],
  entries: readonly Entry[],
  part: 'matrix' | 'shadow' = 'matrix',
) {
  const shares = mesh.geometry.getAttribute('window') as InstancedBufferAttribute;
  mesh.count = entries.length;
  for (const [i, { plant, window }] of entries.entries()) {
    const placed = plants[plant] as Placed;
    mesh.setMatrixAt(i, placed[part]);
    const stands = placed.trunk ?? placed;
    shares.setXYZW(i, ...window, stands.x, stands.z);
  }
  mesh.instanceMatrix.needsUpdate = true;
  shares.needsUpdate = true;
  mesh.visible = entries.length > 0;
}
