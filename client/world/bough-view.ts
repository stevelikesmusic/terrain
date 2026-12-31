import { boughs } from '@terrain/shared/world/boughs.ts';
import { plantsOf } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import type { BufferGeometry, MeshLambertNodeMaterial } from 'three/webgpu';
import { fill, placed } from './instances.ts';
import { type Entry, modelled, type Reach, type View, worthDrawing } from './plant-choice.ts';
import { many } from './plant-materials.ts';

type Valley = ReturnType<typeof theValley>;

/** The low branches of trees, each hung where the rules say its leaves are. */
export function boughView(
  valley: Valley,
  model: (name: string) => BufferGeometry,
  {
    wood,
    leaves,
  }: {
    wood: MeshLambertNodeMaterial;
    /** By the shape of the tree. */
    leaves: readonly [MeshLambertNodeMaterial, MeshLambertNodeMaterial];
  },
  { far, fade }: { far: number; fade?: number },
) {
  const trees = plantsOf(valley, 'tree');
  const hung = placed(
    valley,
    boughs().map(({ at, x, z, low, way }) => ({
      x,
      z,
      lift: low,
      size: 1,
      turn: Math.atan2(-way.z, way.x) / (2 * Math.PI),
      shape: trees[at]?.shape ?? 0,
      trunk: trees[at] as (typeof trees)[number],
    })),
  );
  const reach: Reach = { near: far, far, ...(fade !== undefined && { fade }) };
  const parts = (
    [
      ['boughWood', wood, undefined],
      ['boughLeaves', leaves[0], 0],
      ['boughLeaves', leaves[1], 1],
    ] as const
  ).map(([name, material, shape]) => {
    const mesh = many(model(name), material, hung.length);
    // The wood lies in shade like a trunk. Leaves don't, as crowns don't: they would streak.
    mesh.receiveShadow = shape === undefined;
    const mine = (entries: Entry[]) =>
      entries.filter((e) => shape === undefined || hung[e.plant]?.shape === shape);
    return { mesh, mine };
  });

  let inSight: number[] = [];
  return {
    meshes: parts.map(({ mesh }) => mesh),
    reaches: [reach],
    choose(view: View) {
      inSight = worthDrawing(hung, view, far);
    },
    draw(eye: { x: number; z: number }) {
      const { near } = modelled(hung, inSight, eye, reach);
      for (const { mesh, mine } of parts) fill(mesh, hung, mine(near));
    },
  };
}
