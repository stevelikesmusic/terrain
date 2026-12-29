import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  attribute,
  cameraPosition,
  cos,
  distance,
  dot,
  float,
  max,
  mix,
  mx_noise_float,
  normalize,
  positionWorld,
  pow,
  smoothstep,
  transformNormalToView,
  uniform,
  vec3,
  vertexColor,
} from 'three/tsl';
import {
  BufferAttribute,
  BufferGeometry,
  type Color,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  type Node,
  type UniformNode,
} from 'three/webgpu';
import type { ScenePart } from '../view/view.ts';
import {
  groundMesh,
  type Patch,
  surroundMesh,
  type Mesh as Triangles,
  waterMesh,
} from './meshes.ts';

/** Squares of the grid along one side of a patch: 100 metres, small enough to leave out most of the valley. */
const PATCH = 50;

function geometryOf({ positions, normals, colors, index, depths }: Triangles): BufferGeometry {
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(positions, 3))
    .setAttribute('normal', new BufferAttribute(normals, 3))
    .setAttribute('color', new BufferAttribute(colors, 3))
    .setIndex(index);
  if (depths) geometry.setAttribute('depth', new BufferAttribute(depths, 1));
  return geometry;
}

/** Small waves that move with the server's time, and reflect the sky more the flatter they are seen. */
function waterMaterial(horizon: Color, seconds: UniformNode<'float', number>) {
  const material = new MeshStandardNodeMaterial({
    roughness: 0.65,
    transparent: true,
    // Its edge lies where the water runs out, and it must not hide what is under its clear parts.
    depthWrite: false,
  });
  // Fading out in the shallows makes the bank a soft line, where the ground's grid would make saw teeth of it.
  material.opacityNode = smoothstep(0, 0.35, attribute('depth', 'float')).mul(0.85);
  const { x, z } = positionWorld;
  // Each wave comes round a whole number of times in the thousand seconds after which the clock starts again.
  const wave = (along: Node<'float'>, turns: number) =>
    cos(along.add(seconds.mul((2 * Math.PI * turns) / 1000)));
  // Flatter further off, where waves smaller than a pixel would make a pattern.
  const height = float(0.09).div(distance(cameraPosition, positionWorld).div(18).add(1));
  // The swell bends the ripples, so that they do not line up in rows.
  const swell = wave(x.mul(0.23).sub(z.mul(0.31)), 60).mul(2);
  const east = wave(x.mul(1.7).add(z.mul(0.9)).add(swell), 310).mul(height);
  const south = wave(z.mul(2.1).sub(x.mul(1.2)).sub(swell), 430).mul(height);
  const ripple = normalize(vec3(east, 1, south));
  const toEye = normalize(cameraPosition.sub(positionWorld));
  const glance = pow(float(1).sub(max(dot(ripple, toEye), 0)), 3);
  const sky = uniform(horizon);
  material.normalNode = transformNormalToView(ripple);
  material.colorNode = mix(vertexColor().rgb, vec3(0), glance);
  material.emissiveNode = sky.mul(glance.mul(0.75).add(east.add(south).mul(0.25)).max(0));
  return material;
}

/**
 * The ground and water of the valley. The water reflects `horizon`, the color of the sky there. It holds still for
 * someone who has asked their device for less motion.
 */
export function valleyView(
  valley: ReturnType<typeof theValley>,
  horizon: Color,
  calm: boolean,
): ScenePart {
  const ground = new MeshStandardNodeMaterial({ roughness: 1 });
  // Finer than the grid can hold: tufts and pebbles, fading out before they would shimmer.
  const near = float(1).sub(distance(cameraPosition, positionWorld).div(90)).max(0);
  const speck = mx_noise_float(positionWorld.mul(1.6)).add(mx_noise_float(positionWorld.mul(0.45)));
  ground.colorNode = vertexColor().rgb.mul(speck.mul(near).mul(0.22).add(1));
  const seconds = uniform(0);
  const water = waterMaterial(horizon, seconds);
  const across = (valley.half * 2) / valley.spacing / PATCH;
  const patches: Patch[] = Array.from({ length: across * across }, (_, i) => ({
    column: (i % across) * PATCH,
    row: Math.floor(i / across) * PATCH,
    squares: PATCH,
  }));

  const object = new Group();
  object.add(new Mesh(geometryOf(surroundMesh(valley)), ground));
  for (const patch of patches) {
    object.add(new Mesh(geometryOf(groundMesh(valley, patch)), ground));
    const surface = waterMesh(valley, patch);
    if (surface.index.length > 0) object.add(new Mesh(geometryOf(surface), water));
  }
  return {
    object,
    update({ serverSeconds }) {
      if (!calm) seconds.value = serverSeconds % 1000;
    },
  };
}
