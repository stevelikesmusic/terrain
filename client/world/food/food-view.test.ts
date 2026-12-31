import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { fruitAt } from '@terrain/shared/world/fruit-places.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import {
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import type { Meal } from './fallen.ts';
import { foodView } from './food-view.ts';

const plant = foodPlantsOf(theValley())[0] as ReturnType<typeof foodPlantsOf>[number];

/** The plants as seen from beside the first one. `drawn` is how many plants and fruit are on the screen. */
function view() {
  let left = [0, 1, 2];
  let meals: readonly Meal[] = [];
  const part = foodView(
    theValley(),
    (number) => (number === 0 ? left : undefined),
    () => meals,
  );
  const camera = new PerspectiveCamera();
  camera.position.set(plant.x, 2, plant.z);
  const drawn = (now: { left?: number[]; meals?: readonly Meal[] }) => {
    left = now.left ?? left;
    meals = now.meals ?? [];
    part.update?.({ seconds: 1, camera, quality: 'high', serverSeconds: 0 });
    const all = part.object.children as Object3D[];
    const hanging = all.reduce(
      (sum, one) => sum + (one instanceof InstancedMesh ? one.count : 0),
      0,
    );
    const loose = all.filter(
      (one) => one instanceof Mesh && !(one instanceof InstancedMesh) && one.visible,
    );
    return { hanging, loose };
  };
  return { drawn, part };
}

/** Where the fruit hangs that is drawn on the first plant. */
function drawnOnFirst(part: ReturnType<typeof foodView>) {
  const found: Vector3[] = [];
  for (const one of part.object.children as Object3D[]) {
    if (!(one instanceof InstancedMesh)) continue;
    for (let i = 0; i < one.count; i++) {
      const at = new Matrix4();
      one.getMatrixAt(i, at);
      const spot = new Vector3().setFromMatrixPosition(at);
      // The plants themselves stand at its foot.
      const away = Math.hypot(spot.x - plant.x, spot.z - plant.z);
      if (away > 0.01 && away < 1) found.push(spot);
    }
  }
  return found;
}

describe('the plants to eat', () => {
  test('are drawn with the fruit that they are told is left', () => {
    const { drawn } = view();
    const full = drawn({ left: [0, 1, 2] }).hanging;
    expect(drawn({ left: [1] }).hanging).toBe(full - 2);
    expect(drawn({ left: [] }).hanging).toBe(full - 3);
    expect(drawn({ left: [0, 1, 2] }).hanging).toBe(full);
  });

  test.each([0, 1, 2])('have fruit %i where the server takes it to be', (fruit) => {
    const { drawn, part } = view();
    drawn({ left: [fruit] });
    const [at, ...more] = drawnOnFirst(part);
    expect(more).toEqual([]);
    const meant = fruitAt(plant, fruit);
    expect(at?.x).toBeCloseTo(meant.x, 3);
    expect(at?.z).toBeCloseTo(meant.z, 3);
    expect(at?.y).toBeCloseTo(theValley().groundAt(plant.x, plant.z).height + meant.up, 3);
  });

  test('have a fruit that has dropped lying on the ground, and not on its plant as well', () => {
    const { drawn } = view();
    const full = drawn({ left: [0, 1, 2] }).hanging;
    const meal = { plant: 0, fruit: 1, spot: { x: plant.x + 1, z: plant.z } };
    drawn({ meals: [meal] });
    const down = drawn({ meals: [meal] });
    expect(down.hanging).toBe(full - 1);
    expect(down.loose).toHaveLength(1);
    const [fruit] = down.loose;
    expect(fruit?.position.x).toBeCloseTo(meal.spot.x);
    expect(fruit?.position.y).toBeLessThan(
      theValley().groundAt(meal.spot.x, meal.spot.z).height + 0.4,
    );
    expect(drawn({ left: [0, 2] }).loose).toHaveLength(0);
  });

  test('drop fruit for two who eat at the same time, each in front of its own eater', () => {
    const { drawn } = view();
    const full = drawn({ left: [0, 1, 2] }).hanging;
    const one = { plant: 0, fruit: 0, spot: { x: plant.x + 1, z: plant.z } };
    const other = { plant: 0, fruit: 2, spot: { x: plant.x - 1, z: plant.z } };
    drawn({ meals: [one] });
    drawn({ meals: [one, other] });
    const both = drawn({ meals: [one, other] });
    expect(both.hanging).toBe(full - 2);
    const spots = both.loose.map(({ position }) => position.x - plant.x).sort((a, b) => a - b);
    expect(spots[0]).toBeCloseTo(-1);
    expect(spots[1]).toBeCloseTo(1);
    // The first is eaten up, and the other still lies there.
    expect(drawn({ left: [1, 2], meals: [other] }).loose).toHaveLength(1);
  });
});
