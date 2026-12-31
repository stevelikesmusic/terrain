import { saplingsOf } from '@terrain/shared/world/saplings.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import type { BufferGeometry, MeshLambertNodeMaterial } from 'three/webgpu';
import { fill, placed } from './instances.ts';
import {
  AGAIN_METRES,
  type Entry,
  modelled,
  type Reach,
  type View,
  worthDrawing,
} from './plant-choice.ts';
import { many } from './plant-materials.ts';
import { SHADOWS_ONLY } from './shadow-place.ts';

type Valley = ReturnType<typeof theValley>;
type Place = { x: number; z: number };

/**
 * The young trees. They stop creatures, so every setting draws every one of them that is near, each a tree in small
 * from the simple models.
 */
export function saplingView(
  valley: Valley,
  model: (name: string) => BufferGeometry,
  { wood, leaves }: Record<'wood' | 'leaves', MeshLambertNodeMaterial>,
  { far, fade }: { far: number; fade?: number },
  /** Within this many metres they cast shadows. Without it, none do. */
  shadowMetres?: number,
) {
  const plants = placed(valley, saplingsOf(valley));
  const reach: Reach = { near: far, far, ...(fade !== undefined && { fade }) };
  const parts = ([0, 1] as const).flatMap((shape) =>
    (
      [
        [`trunkFar${shape}`, wood],
        [`canopyFar${shape}`, leaves],
      ] as const
    ).map(([name, material]) => {
      const mesh = many(model(name), material, plants.length);
      mesh.receiveShadow = shadowMetres !== undefined;
      let shadow: ReturnType<typeof many> | undefined;
      if (shadowMetres !== undefined) {
        shadow = many(model(name), material, plants.length);
        shadow.layers.set(SHADOWS_ONLY);
        shadow.castShadow = true;
      }
      const mine = (entries: Entry[]) => entries.filter((e) => plants[e.plant]?.shape === shape);
      return { mesh, shadow, mine };
    }),
  );

  let inSight: number[] = [];
  let shadedAt: Place | undefined;
  return {
    meshes: parts.flatMap(({ mesh, shadow }) => (shadow ? [mesh, shadow] : [mesh])),
    reaches: [reach],
    choose(view: View) {
      inSight = worthDrawing(plants, view, far);
    },
    draw(eye: Place) {
      const { near } = modelled(plants, inSight, eye, reach);
      for (const { mesh, mine } of parts) fill(mesh, plants, mine(near));
    },
    /** Those behind the eye cast shadows too. */
    shade({ x, z }: Place) {
      if (shadowMetres === undefined) return;
      if (shadedAt && Math.hypot(x - shadedAt.x, z - shadedAt.z) < AGAIN_METRES) return;
      shadedAt = { x, z };
      const near = plants.flatMap((plant, i): Entry[] =>
        Math.hypot(plant.x - x, plant.z - z) < shadowMetres ? [{ plant: i, window: [0, 1] }] : [],
      );
      for (const { shadow, mine } of parts) if (shadow) fill(shadow, plants, mine(near));
    },
  };
}
