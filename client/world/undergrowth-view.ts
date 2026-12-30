import type { Plant } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import type { BufferGeometry, InstancedMesh, MeshLambertNodeMaterial, Texture } from 'three/webgpu';
import { theCover } from './cover-texture.ts';
import { fill, type Placed, placed } from './instances.ts';
import {
  AGAIN_METRES,
  type Entry,
  modelled,
  type Reach,
  type View,
  worthDrawing,
} from './plant-choice.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { many, rockMaterial, type Scene } from './plant-materials.ts';
import { SHADOWS_ONLY } from './shadow-place.ts';
import { undergrowthMaterials } from './undergrowth-materials.ts';
import { type Growth, undergrowthOf } from './undergrowth.ts';

type Valley = ReturnType<typeof theValley>;
type Place = { x: number; z: number };

type Kind = keyof typeof counts.high.undergrowth.kinds;

/** What is tall enough to give shade. */
const SHADING: Kind[] = ['flowers', 'bigleaves', 'mushrooms', 'rocks', 'bushes', 'saplings'];

/** Flowers, big-leaved plants, mushrooms, clover, rocks, bushes and saplings, which only High draws. */
export function undergrowthView(
  valley: Valley,
  scene: Scene,
  model: (name: string) => BufferGeometry,
  rock: Texture,
  trees: readonly Plant[],
  /** What the trees and shrubs are made of. A sapling's wood thins like its leaves. */
  { wood, leaves, bush }: Record<'wood' | 'leaves' | 'bush', MeshLambertNodeMaterial>,
) {
  const { open, kinds } = counts.high.undergrowth;
  const grown = undergrowthOf(valley, kinds as Record<Kind, Growth>, {
    open,
    trees,
    dirtAt: theCover(valley).at,
  });

  const made = undergrowthMaterials(scene);
  const stone = rockMaterial(rock);
  /** For each kind, its looks: the parts of each, which are a model and what it is made of. */
  type Part = [string, MeshLambertNodeMaterial];
  const looks: Record<Kind, Part[][]> = {
    flowers: [[['bellflower', made.flowers[0]]], [['bellflower', made.flowers[1]]]],
    bigleaves: [[['bigleaf', made.bigleaf]]],
    mushrooms: [[['capshroom', made.capshroom]]],
    clover: [[['clover', made.clover]]],
    bushes: [[['shrubFar', bush]]],
    // A tree in small, from the simple models.
    saplings: [
      [
        ['trunkFar0', wood],
        ['canopyFar0', leaves],
      ],
      [
        ['trunkFar1', wood],
        ['canopyFar1', leaves],
      ],
    ],
    rocks: [[['rock0', stone]], [['rock1', stone]]],
  };

  const beds = (Object.keys(looks) as Kind[]).map((kind) => {
    const { far, fade } = kinds[kind];
    const plants = placed(valley, grown[kind]);
    const reach: Reach = { near: far, far, fade };
    const meshes = looks[kind].flatMap((parts, shape, all) => {
      const mine = (entries: Entry[]) =>
        all.length === 1 ? entries : entries.filter((e) => plants[e.plant]?.shape === shape);
      return parts.map(([name, material]) => {
        const mesh = many(model(name), material, plants.length);
        mesh.receiveShadow = true;
        let shadow: InstancedMesh | undefined;
        if (SHADING.includes(kind)) {
          shadow = many(model(name), material, plants.length);
          shadow.layers.set(SHADOWS_ONLY);
          shadow.castShadow = true;
        }
        return { mesh, shadow, mine };
      });
    });
    return { plants, reach, meshes, inSight: [] as number[] };
  });

  let shadedAt: Place | undefined;
  return {
    meshes: beds.flatMap(({ meshes }) =>
      meshes.flatMap(({ mesh, shadow }) => (shadow ? [mesh, shadow] : [mesh])),
    ),
    reaches: beds.map(({ reach }) => reach),
    choose(view: View) {
      for (const bed of beds) bed.inSight = worthDrawing(bed.plants, view, bed.reach.far);
    },
    draw(eye: Place) {
      for (const { plants, reach, meshes, inSight } of beds) {
        const { near } = modelled(plants, inSight, eye, reach);
        for (const { mesh, mine } of meshes) fill(mesh, plants, mine(near));
      }
    },
    /** Those behind the eye cast shadows too. */
    shade({ x, z }: Place) {
      if (shadedAt && Math.hypot(x - shadedAt.x, z - shadedAt.z) < AGAIN_METRES) return;
      shadedAt = { x, z };
      const reach = counts.high.shadows.metres;
      const within = (plants: readonly Placed[]) =>
        plants.flatMap((plant, i): Entry[] =>
          Math.hypot(plant.x - x, plant.z - z) < reach ? [{ plant: i, window: [0, 1] }] : [],
        );
      for (const { plants, meshes } of beds) {
        const near = within(plants);
        for (const { shadow, mine } of meshes) if (shadow) fill(shadow, plants, mine(near));
      }
    },
  };
}
