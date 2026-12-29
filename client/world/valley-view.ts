import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import type { ScenePart } from '../view/view.ts';
import { groundMaterial } from './ground-material.ts';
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

/** The ground and water of the valley. */
export function valleyView(valley: ReturnType<typeof theValley>): ScenePart {
  const ground = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 1 });
  const water = new MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.65,
    transparent: true,
    opacity: 0.8,
  });
  const across = (valley.half * 2) / valley.spacing / PATCH;
  const patches: Patch[] = Array.from({ length: across * across }, (_, i) => ({
    column: (i % across) * PATCH,
    row: Math.floor(i / across) * PATCH,
    squares: PATCH,
  }));

  const object = new Group();
  const grounds: Mesh[] = [];
  for (const patch of patches) {
    const mesh = new Mesh(geometryOf(groundMesh(valley, patch)), ground);
    grounds.push(mesh);
    object.add(mesh);
    const surface = waterMesh(valley, patch);
    if (surface.index.length > 0) object.add(new Mesh(geometryOf(surface), water));
  }
  return {
    object,
    setup({ quality, renderer }) {
      if (quality !== 'high') return;
      // Plain or textured, it lies in the shadows.
      for (const mesh of grounds) mesh.receiveShadow = true;
      // The game does not wait for the pictures of the ground, and goes on with plain colors without them.
      groundMaterial(valley).then(
        (textured) => {
          for (const mesh of grounds) {
            mesh.material = textured;
          }
          // Says on the page that it is there, as `data-planted` does for the plants.
          renderer.domElement.dataset.textured = '';
        },
        (error: unknown) => console.warn('the ground stays plain', error),
      );
    },
  };
}
