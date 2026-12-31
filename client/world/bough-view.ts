import type { theValley } from '@terrain/shared/world/valley.ts';
import type { BufferGeometry, InstancedMesh, MeshLambertNodeMaterial } from 'three/webgpu';
import type { View } from './plant-choice.ts';

type Valley = ReturnType<typeof theValley>;

/** The low branches of trees, each hung where the rules say its leaves are. */
export function boughView(
  _valley: Valley,
  _model: (name: string) => BufferGeometry,
  _materials: {
    wood: MeshLambertNodeMaterial;
    leaves: readonly [MeshLambertNodeMaterial, MeshLambertNodeMaterial];
  },
  _reach: { far: number; fade?: number },
) {
  return {
    meshes: [] as InstancedMesh[],
    reaches: [],
    choose(_view: View) {},
    draw(_eye: { x: number; z: number }) {},
  };
}
