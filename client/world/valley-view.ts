import type { theValley } from '@terrain/shared/world/valley.ts';
import { cameraPosition, distance, float, mx_noise_float, positionWorld, vec3 } from 'three/tsl';
import {
  BufferAttribute,
  BufferGeometry,
  Group,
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
  for (const patch of patches) {
    object.add(new Mesh(geometryOf(groundMesh(valley, patch)), ground));
    const surface = waterMesh(valley, patch);
    if (surface.index.length > 0) object.add(new Mesh(geometryOf(surface), water));
  }
  return {
    object,
    setup({ quality }) {
      // Each point of the screen costs time for this, which a phone has not got.
      if (quality === 'low') return;
      // Finer than the grid can hold: tufts and pebbles, fading out before they would shimmer.
      const near = float(1).sub(distance(cameraPosition, positionWorld).div(90)).max(0);
      const speck = mx_noise_float(positionWorld.mul(1.6)).add(
        mx_noise_float(positionWorld.mul(0.45)),
      );
      // The material multiplies this by the color of each corner.
      ground.colorNode = vec3(speck.mul(near).mul(0.22).add(1));
    },
  };
}
