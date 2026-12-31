import {
  type BufferGeometry,
  type Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Mesh as ThreeMesh,
} from 'three/webgpu';
import { expect, test } from 'vitest';
import type { Frame } from '../view/view.ts';
import { clearWaterView } from './water-clear.ts';

/** A river up to a height of 3 where x is above 0, and land everywhere else. */
const valley = { waterAt: (x: number) => (x > 0 ? { level: 3 } : undefined) };

function seenFrom(cameraHeight: number, x: number) {
  const body = new ThreeMesh<BufferGeometry>(new PlaneGeometry());
  body.position.set(x, 2.8, 5);
  body.rotation.y = 1;
  const part = clearWaterView(valley, () => [{ object: body }]);
  const camera = new PerspectiveCamera();
  camera.position.set(8, cameraHeight, 5);
  const frame: Frame = { seconds: 1 / 60, camera, quality: 'low', serverSeconds: 0 };
  part.update?.(frame);
  const drawn = part.object.children as Mesh[];
  return { body, shown: drawn.filter(({ position }) => position.y > -100), part, frame, drawn };
}

test('what a creature has under water is drawn again over the surface, exactly where it is', () => {
  const { body, shown } = seenFrom(6, 4);
  expect(shown).toHaveLength(1);
  expect(shown[0]?.geometry).toBe(body.geometry);
  expect(shown[0]?.position).toEqual(body.position);
  expect(shown[0]?.quaternion.angleTo(body.quaternion)).toBeCloseTo(0);
});

test('on land nothing is drawn twice, and neither is it for an eye under water', () => {
  expect(seenFrom(6, -4).shown).toHaveLength(0);
  expect(seenFrom(2, 4).shown).toHaveLength(0);
});

test('its material is ready before anyone swims, so that the picture does not stop at the first step in', () => {
  const { drawn } = seenFrom(6, -4);
  expect(drawn.length).toBeGreaterThan(0);
  for (const { visible, frustumCulled } of drawn) {
    expect(visible).toBe(true);
    expect(frustumCulled).toBe(false);
  }
});
