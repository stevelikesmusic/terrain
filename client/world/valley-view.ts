import map from '@terrain/shared/world/valley.json' with { type: 'json' };
import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  BufferAttribute,
  BackSide,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  float,
  mix,
  normalize,
  positionWorld,
  sin,
  smoothstep,
  time,
} from 'three/tsl';
import type { ScenePart } from '../view/view.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { beyondMesh, beyondOf } from './distance.ts';
import { groundMaterial } from './ground-material.ts';
import { groundMesh, type Patch, type Mesh as Triangles, waterMesh, waterSheet } from './meshes.ts';
import { waterAir } from './water-air.ts';
import { depthUnder } from './water-light.ts';
import water from './water.json' with { type: 'json' };

/** Squares of the grid along one side of a patch: 100 metres, small enough to leave out most of the valley. */
const PATCH = 50;

function geometryOf({
  positions,
  normals,
  colors,
  index,
  opacities,
}: Triangles & { opacities?: Float32Array }): BufferGeometry {
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
    .setAttribute('color', new BufferAttribute(colors, 3))
    .setIndex(index);
  if (opacities) geometry.setAttribute('opacity', new BufferAttribute(opacities, 1));
  return geometry;
}

/**
 * The surface seen from below: the sky comes through it straight overhead, and hardly at all further off. Its ripples
 * move, but for a device that asks for less motion.
 */
function underside(calm: boolean): MeshBasicNodeMaterial {
  const { straightUp, grazing, ripples } = water.underside;
  const material = new MeshBasicNodeMaterial({
    side: BackSide,
    transparent: true,
    depthWrite: false,
  });
  // Ripples, which show where the surface is.
  const { x, z } = positionWorld;
  const moved = calm ? float(0) : time;
  const ripple = sin(
    x
      .mul(2.3)
      .add(sin(z.mul(1.1)).mul(2))
      .add(moved),
  ).mul(
    sin(
      z
        .mul(1.9)
        .add(sin(x.mul(0.7)).mul(2))
        .sub(moved.mul(0.8)),
    ),
  );
  material.colorNode = waterAir.surface.mul(ripple.mul(ripples).add(1));
  const up = normalize(positionWorld.sub(cameraPosition)).y;
  material.opacityNode = mix(grazing, straightUp, smoothstep(0.45, 0.8, up));
  return material;
}

/** The ground and water of the valley. */
export function valleyView(
  valley: ReturnType<typeof theValley>,
  { calm }: { calm: boolean },
): ScenePart {
  const ground = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 1 });
  const surfaces = new MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.65,
    transparent: true,
    // What is seen through it is drawn after it.
    depthWrite: false,
  });
  surfaces.opacityNode = attribute('opacity', 'float');
  const fromBelow = underside(calm);
  const undersides = new Group();
  undersides.visible = false;
  const addWater = (surface: Triangles & { opacities: Float32Array }) => {
    const geometry = geometryOf(surface);
    object.add(new Mesh(geometry, surfaces));
    undersides.add(new Mesh(geometry, fromBelow));
  };
  const across = (valley.half * 2) / valley.spacing / PATCH;
  const patches: Patch[] = Array.from({ length: across * across }, (_, i) => ({
    column: (i % across) * PATCH,
    row: Math.floor(i / across) * PATCH,
    squares: PATCH,
  }));

  const object = new Group().add(undersides);
  const grounds: Mesh[] = [];
  for (const patch of patches) {
    const mesh = new Mesh(geometryOf(groundMesh(valley, patch)), ground);
    grounds.push(mesh);
    object.add(mesh);
    const surface = waterMesh(valley, patch);
    if (surface.index.length > 0) addWater(surface);
  }
  /** What is past the edge. Nobody sees that far through water, so it is left out under it. */
  const beyond = new Group();
  object.add(beyond);
  /** The land past the edge, and the river running on over it. */
  const addBeyond = () => {
    const { distance } = counts.high;
    beyond.add(
      new Mesh(geometryOf(beyondMesh(valley, beyondOf(valley, distance), distance)), ground),
    );
    const { course, halfWidth } = map.river;
    for (const [end, out] of [
      [course[0], -1],
      [course.at(-1), 1],
    ] as const) {
      const x = end?.x ?? 0;
      const [near, far] = [out * valley.half, out * (valley.half + distance.reach)];
      const [west, east] = [x - halfWidth - 2, x + halfWidth + 2];
      const flat = waterSheet(west, east, Math.min(near, far), Math.max(near, far));
      addWater(flat);
    }
  };
  return {
    object,
    update({ camera }) {
      undersides.visible = depthUnder(valley, camera.position) !== undefined;
      beyond.visible = !undersides.visible;
    },
    setup({ quality, renderer }) {
      if (quality !== 'high') return;
      addBeyond();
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
