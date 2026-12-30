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
}

/** Where each plant's model and the dark patch under it go. */
export function placed(
  valley: Valley,
  plants: readonly { x: number; z: number; size: number; turn: number; shape: number }[],
  shadowMetres = 0,
): Placed[] {
  const up = new Vector3(0, 1, 0);
  return plants.map(({ x, z, size, turn, shape }) => {
    const { height, slope } = valley.groundAt(x, z);
    const at = new Vector3(x, height, z);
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
    return { x, z, shape, matrix, shadow };
  });
}

export function fill(
  mesh: InstancedMesh,
  plants: readonly Placed[],
  entries: readonly Entry[],
  part: 'matrix' | 'shadow' = 'matrix',
) {
  const shares = mesh.geometry.getAttribute('window') as InstancedBufferAttribute;
  const roots = mesh.geometry.getAttribute('root') as InstancedBufferAttribute;
  mesh.count = entries.length;
  for (const [i, { plant, window }] of entries.entries()) {
    const placed = plants[plant] as Placed;
    mesh.setMatrixAt(i, placed[part]);
    shares.setXYZW(i, ...window, placed.x, placed.z);
    roots.setX(i, placed.matrix.elements[13] as number);
  }
  mesh.instanceMatrix.needsUpdate = true;
  shares.needsUpdate = true;
  roots.needsUpdate = true;
  mesh.visible = entries.length > 0;
}
