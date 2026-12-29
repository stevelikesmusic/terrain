import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import type { ScenePart } from '../view/view.ts';
import { groundMesh, type Patch, type Mesh as Triangles, waterMesh } from './meshes.ts';

/** Squares of the grid along one side of a patch: 100 metres, small enough to leave out most of the valley. */
const PATCH = 50;

function geometryOf({ positions, normals, colors, index }: Triangles): BufferGeometry {
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
    .setAttribute('color', new BufferAttribute(colors, 3))
    .setIndex(index);
}

/** The ground and water of the valley, with a fixed sun and sky until those of the game's own day arrive. */
export function valleyView(valley: ReturnType<typeof theValley>): ScenePart {
  const ground = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 1 });
  const water = new MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.3,
    transparent: true,
    opacity: 0.8,
  });
  const across = (valley.half * 2) / valley.spacing / PATCH;
  const patches: Patch[] = Array.from({ length: across * across }, (_, i) => ({
    column: (i % across) * PATCH,
    row: Math.floor(i / across) * PATCH,
    squares: PATCH,
  }));

  const sun = new DirectionalLight(new Color(1, 0.95, 0.85), 3);
  sun.position.set(-4, 2, -1);
  const object = new Group();
  object.add(sun, new HemisphereLight(0xbcd8ff, 0x6b7a4a, 1));
  for (const patch of patches) {
    object.add(new Mesh(geometryOf(groundMesh(valley, patch)), ground));
    const surface = waterMesh(valley, patch);
    if (surface.index.length > 0) object.add(new Mesh(geometryOf(surface), water));
  }
  return {
    object,
    setup({ scene }) {
      scene.background = new Color(0x8fb8e8);
    },
  };
}
