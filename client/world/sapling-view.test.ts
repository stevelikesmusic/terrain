import { saplingsOf } from '@terrain/shared/world/saplings.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { BoxGeometry, type InstancedMesh, MeshLambertNodeMaterial } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import counts from './plant-counts.json' with { type: 'json' };
import { saplingView } from './sapling-view.ts';

const valley = theValley();
const saplings = saplingsOf(valley);
/** Everything that could stop a creature soon. */
const NEAR_METRES = 20;

describe.each(['high', 'low'] as const)('saplings on %s', (quality) => {
  const material = new MeshLambertNodeMaterial();
  const view = saplingView(
    valley,
    () => new BoxGeometry(),
    { wood: material, leaves: material },
    counts[quality].saplings,
  );
  const [eye] = saplings.filter(({ x, z }) => Math.abs(x) < 100 && Math.abs(z) < 100);
  if (!eye) throw new Error('no sapling');
  view.choose({ x: eye.x, z: eye.z, ahead: { x: 0, z: 1 }, widest: -1 });
  view.draw(eye);
  /** Where each mesh has a whole model. */
  const whole = (mesh: InstancedMesh) => {
    const shares = mesh.geometry.getAttribute('window');
    return Array.from({ length: mesh.count }, (_, i) => i)
      .filter((i) => shares.getX(i) === 0 && shares.getY(i) === 1)
      .map((i) => `${shares.getZ(i).toFixed(3)},${shares.getW(i).toFixed(3)}`);
  };

  it('draws every one that stands near, with its stem and its leaves', () => {
    const drawn = view.meshes.filter((mesh) => !mesh.castShadow).flatMap(whole);
    const near = saplings.filter((s) => Math.hypot(s.x - eye.x, s.z - eye.z) < NEAR_METRES);
    expect(near.length).toBeGreaterThan(5);
    for (const { x, z } of near) {
      const here = `${Math.fround(x).toFixed(3)},${Math.fround(z).toFixed(3)}`;
      expect(drawn.filter((at) => at === here)).toHaveLength(2);
    }
  });
});
