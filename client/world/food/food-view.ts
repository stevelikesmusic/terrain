/* The plants to eat, with the fruit that is on each one. It draws what it is told, and keeps no rules. */
import { FOOD_KINDS, type FoodKind, foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import { attribute } from 'three/tsl';
import {
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshLambertNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import type { ScenePart } from '../../view/view.ts';
import { FOOD_MODELS } from './models.ts';

/** Metres from the eye that they are drawn to. */
const FAR = { high: 110, low: 60 };
/** The eye moves this far before they are gathered again. */
const AGAIN_METRES = 4;
/** How brightly a fruit shows by itself, so that it is seen in the shade and at night. */
const SHOWS = { fruit: 0.35, plant: 0.08 };

const UP = new Vector3(0, 1, 0);

function material(shows: number) {
  const made = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  made.emissiveNode = attribute('color', 'vec3').mul(shows);
  return made;
}

export function foodView(
  valley: ReturnType<typeof theValley>,
  /** How many helpings are on the plant with this number. Without it, every plant is full. */
  fruitOn: (plant: number) => number = () => Number.POSITIVE_INFINITY,
): ScenePart {
  const object = new Group();
  const plants = foodPlantsOf(valley);
  let far = FAR.high;
  const kinds = FOOD_KINDS.map((kind: FoodKind) => {
    const model = FOOD_MODELS[kind]();
    const mine = plants.flatMap((plant, number) => {
      if (plant.kind !== kind) return [];
      const { x, z, size, turn } = plant;
      const at = new Matrix4().compose(
        new Vector3(x, valley.groundAt(x, z).height, z),
        new Quaternion().setFromAxisAngle(UP, turn * 2 * Math.PI),
        new Vector3(size, size, size),
      );
      const fruit = model.fruitAt.map((point) =>
        at.clone().multiply(new Matrix4().makeTranslation(...point)),
      );
      return [{ number, x, z, at, fruit }];
    });
    const bodies = new InstancedMesh(model.plant, material(SHOWS.plant), mine.length);
    const fruit = new InstancedMesh(
      model.fruit,
      material(SHOWS.fruit),
      mine.length * model.fruitAt.length,
    );
    // What is near is chosen here, and the box round them all would be the whole valley.
    bodies.frustumCulled = fruit.frustumCulled = false;
    object.add(bodies, fruit);
    return { mine, bodies, fruit };
  });

  let from: { x: number; z: number } | undefined;
  let shown = '';
  return {
    object,
    setup({ quality }) {
      far = FAR[quality];
    },
    update({ camera }) {
      const { x, z } = camera.position;
      const moved = !from || Math.hypot(x - from.x, z - from.z) > AGAIN_METRES;
      if (moved) from = { x, z };
      const near = kinds.map((kind) => ({
        ...kind,
        near: kind.mine.filter((one) => Math.hypot(one.x - x, one.z - z) < far),
      }));
      const now = near
        .flatMap((kind) => kind.near.map(({ number }) => `${number}:${fruitOn(number)}`))
        .join();
      if (!moved && now === shown) return;
      shown = now;
      for (const { near: those, bodies, fruit } of near) {
        let picked = 0;
        for (const [i, one] of those.entries()) {
          bodies.setMatrixAt(i, one.at);
          for (const matrix of one.fruit.slice(0, fruitOn(one.number)))
            fruit.setMatrixAt(picked++, matrix);
        }
        bodies.count = those.length;
        fruit.count = picked;
        bodies.instanceMatrix.needsUpdate = fruit.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
