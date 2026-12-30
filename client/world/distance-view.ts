import type { Plant } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  attribute,
  cameraPosition,
  length,
  max,
  mix,
  positionGeometry,
  positionLocal,
  smoothstep,
  vec3,
} from 'three/tsl';
import {
  type BufferGeometry,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import { type Distance, distantWoods, type FarTree } from './distance.ts';
import { linear } from './plant-materials.ts';

type Valley = ReturnType<typeof theValley>;

/** The woods are cut into this many slices round the middle of the valley, to leave out those out of sight. */
const SLICES = 8;

/** A lumpy crown of twenty triangles, about as large as a tree's, standing where its trunk would hold it. */
function crown(): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, 0);
  const points = geometry.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    // The same for a corner each time it comes, so that no crack opens.
    const lump = 1 + 0.25 * Math.sin(7 * x + 11 * y + 13 * z);
    points.setXYZ(i, x * 4 * lump, 3.4 + y * 3.2 * lump, z * 4 * lump);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The trees seen from far off: one crown of a few triangles each, reaching nearly to the ground. A tree of the valley
 * has one only far off, where it fills the gap under its own model and then takes its place.
 */
export function distanceView(
  valley: Valley,
  trees: readonly Plant[],
  { from, blend, ...distance }: Distance & { from: number; blend: number },
) {
  const woods = distantWoods(valley, trees, distance);
  const slice = ({ x, z }: FarTree) =>
    Math.min(SLICES - 1, Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * SLICES));
  const geometry = crown();

  const materials = [
    [0x2a5218, 0x5c8230],
    [0x1c4a2a, 0x3f7444],
  ].map(([low = 0, high = 0]) => {
    const material = new MeshLambertNodeMaterial();
    // How far the trunk is from the eye, so that a crown comes or goes whole.
    const away = length(attribute('stands', 'vec3').xz.sub(cameraPosition.xz));
    const shown = max(smoothstep(from, from + blend, away), attribute('stands', 'vec3').y);
    // Shrinks into the ground where the tree's own model stands.
    const at = attribute('stands', 'vec3');
    material.positionNode = mix(vec3(at.x, -100, at.z), positionLocal, shown);
    material.colorNode = mix(
      linear(low),
      linear(high),
      smoothstep(-0.8, 0.9, positionGeometry.y.sub(3.4).div(3.2)),
    );
    return material;
  });

  const up = new Vector3(0, 1, 0);
  const meshes = materials.flatMap((material, shape) =>
    Array.from({ length: SLICES }, (_, i) => {
      const mine = woods.filter((tree) => tree.shape === shape && slice(tree) === i);
      const own = geometry.clone();
      // Where each trunk stands, and whether it is past the edge, in the middle number.
      own.setAttribute(
        'stands',
        new InstancedBufferAttribute(
          Float32Array.from(mine.flatMap(({ x, z, past }) => [x, past ? 1 : 0, z])),
          3,
        ),
      );
      const mesh = new InstancedMesh(own, material, mine.length);
      const matrix = new Matrix4();
      for (const [n, { x, y, z, size }] of mine.entries())
        mesh.setMatrixAt(
          n,
          matrix.compose(
            new Vector3(x, y, z),
            new Quaternion().setFromAxisAngle(up, (x * 7 + z) % 6.283),
            new Vector3(size, size, size),
          ),
        );
      mesh.computeBoundingSphere();
      return mesh;
    }),
  );
  return { meshes };
}
