import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { InstancedMesh, Mesh, type Object3D, PerspectiveCamera } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import type { Meal } from './fallen.ts';
import { foodView } from './food-view.ts';

const plant = foodPlantsOf(theValley())[0] as ReturnType<typeof foodPlantsOf>[number];

/** The plants as seen from beside the first one. `drawn` is how many plants and fruit are on the screen. */
function view() {
  let left = 3;
  let meal: Meal | undefined;
  const part = foodView(
    theValley(),
    (number) => (number === 0 ? left : Number.POSITIVE_INFINITY),
    () => meal,
  );
  const camera = new PerspectiveCamera();
  camera.position.set(plant.x, 2, plant.z);
  const drawn = (now: { left?: number; meal?: Meal | undefined }) => {
    left = now.left ?? left;
    meal = now.meal;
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
  return { drawn };
}

describe('the plants to eat', () => {
  test('are drawn with as much fruit as they are told of', () => {
    const { drawn } = view();
    const full = drawn({ left: 3 }).hanging;
    expect(drawn({ left: 1 }).hanging).toBe(full - 2);
    expect(drawn({ left: 0 }).hanging).toBe(full - 3);
    expect(drawn({ left: 3 }).hanging).toBe(full);
  });

  test('have a fruit that has dropped lying on the ground, and not on its plant as well', () => {
    const { drawn } = view();
    const full = drawn({ left: 3 }).hanging;
    const meal = { plant: 0, spot: { x: plant.x + 1, z: plant.z } };
    drawn({ meal });
    const down = drawn({ meal });
    expect(down.hanging).toBe(full - 1);
    expect(down.loose).toHaveLength(1);
    const [fruit] = down.loose;
    expect(fruit?.position.x).toBeCloseTo(meal.spot.x);
    expect(fruit?.position.y).toBeLessThan(
      theValley().groundAt(meal.spot.x, meal.spot.z).height + 0.4,
    );
    expect(drawn({ left: 2 }).loose).toHaveLength(0);
  });
});
