import { boughs } from '@terrain/shared/world/boughs.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import {
  BoxGeometry,
  type InstancedMesh,
  Matrix4,
  MeshLambertNodeMaterial,
  Vector3,
} from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { boughView } from './bough-view.ts';
import counts from './plant-counts.json' with { type: 'json' };

const valley = theValley();

describe.each(['high', 'low'] as const)('low branches on %s', (quality) => {
  const material = new MeshLambertNodeMaterial();
  const view = boughView(
    valley,
    () => new BoxGeometry(),
    { wood: material, leaves: [material, material] },
    counts[quality].saplings,
  );
  const [eye] = boughs().filter(({ x, z }) => Math.abs(x) < 100 && Math.abs(z) < 100);
  if (!eye) throw new Error('no low branch');
  view.choose({ x: eye.x, z: eye.z, ahead: { x: 0, z: 1 }, widest: -1 });
  view.draw(eye);

  /** Where each drawn model is put, and which way its own x axis points. */
  const drawn = (mesh: InstancedMesh) =>
    Array.from({ length: mesh.count }, (_, i) => {
      const matrix = new Matrix4();
      mesh.getMatrixAt(i, matrix);
      const at = new Vector3().setFromMatrixPosition(matrix);
      const way = new Vector3(1, 0, 0).transformDirection(matrix);
      return { at, way };
    });

  it('draws each one near where the rules hang it, growing the same way', () => {
    const all = view.meshes.flatMap(drawn);
    const near = boughs().filter((b) => Math.hypot(b.x - eye.x, b.z - eye.z) < 20);
    expect(near.length).toBeGreaterThan(3);
    for (const { x, z, low, way } of near) {
      const here = all.filter(({ at }) => Math.hypot(at.x - x, at.z - z) < 0.01);
      // Its wood and its leaves.
      expect(here).toHaveLength(2);
      for (const found of here) {
        expect(found.at.y).toBeCloseTo(valley.groundAt(x, z).height + low, 4);
        expect(found.way.x).toBeCloseTo(way.x, 4);
        expect(found.way.z).toBeCloseTo(way.z, 4);
      }
    }
  });
});
