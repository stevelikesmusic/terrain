/* The plants to eat, with the fruit that is on each one. It draws what it is told, and keeps no rules. */
import { FOOD_KINDS, type FoodKind, foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import { attribute } from 'three/tsl';
import {
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertNodeMaterial,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import type { ScenePart } from '../../view/view.ts';
import { fallenFruits, type Loose, type Meal } from './fallen.ts';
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
  /** The numbers of the fruit that is left on the plant with this number, or undefined when it is full. */
  fruitLeft: (plant: number) => readonly number[] | undefined = () => undefined,
  /** The meals whose fruit has dropped to the ground, while there are any. */
  fallen: () => readonly Meal[] = () => [],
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
      return [{ number, x, z, size, at, fruit }];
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
    /** Fruit that is off its plant, one for each creature that eats so. */
    const loose: Mesh[] = [];
    const addLoose = () => {
      const one = new Mesh(model.fruit, fruit.material);
      object.add(one);
      loose.push(one);
      return one;
    };
    model.fruit.computeBoundingBox();
    const underside = -(model.fruit.boundingBox?.min.y ?? 0);
    return { mine, bodies, fruit, loose, addLoose, underside };
  });
  const fall = fallenFruits();

  /** Draws the fruit that is on its way, and no other. */
  function drawLoose(all: readonly Loose[]) {
    for (const { mine, loose, addLoose, underside } of kinds) {
      let used = 0;
      for (const one of all) {
        const plant = mine.find(({ number }) => number === one.plant);
        const grows = plant?.fruit[one.fruit];
        if (!plant || !grows) continue;
        const mesh = loose[used++] ?? addLoose();
        const { x, z } = one.spot;
        const lies = valley.groundAt(x, z).height + underside * plant.size;
        mesh.position.setFromMatrixPosition(grows).lerp(new Vector3(x, lies, z), one.fell);
        mesh.quaternion.setFromRotationMatrix(new Matrix4().extractRotation(plant.at));
        mesh.scale.setScalar(plant.size * one.size);
      }
      for (const [i, mesh] of loose.entries()) mesh.visible = i < used;
    }
  }

  let from: { x: number; z: number } | undefined;
  let shown = '';
  return {
    object,
    setup({ quality }) {
      far = FAR[quality];
    },
    update({ camera, seconds }) {
      const loose = fall(
        seconds,
        fallen(),
        (plant, fruit) => fruitLeft(plant)?.includes(fruit) !== false,
      );
      drawLoose(loose);
      /** Which fruit hangs on a plant: all that is left, but for those that are off it. */
      const hanging = ({ number, fruit }: { number: number; fruit: Matrix4[] }) => {
        const left = fruitLeft(number);
        return fruit.filter(
          (_, i) =>
            left?.includes(i) !== false &&
            !loose.some((one) => one.plant === number && one.fruit === i),
        );
      };
      const { x, z } = camera.position;
      const moved = !from || Math.hypot(x - from.x, z - from.z) > AGAIN_METRES;
      if (moved) from = { x, z };
      const near = kinds.map((kind) => ({
        ...kind,
        near: kind.mine.filter((one) => Math.hypot(one.x - x, one.z - z) < far),
      }));
      const now = near
        .flatMap((kind) =>
          kind.near.map(
            (plant) => `${plant.number}:${hanging(plant).map((at) => plant.fruit.indexOf(at))}`,
          ),
        )
        .join();
      if (!moved && now === shown) return;
      shown = now;
      for (const { near: those, bodies, fruit } of near) {
        let picked = 0;
        for (const [i, one] of those.entries()) {
          bodies.setMatrixAt(i, one.at);
          for (const matrix of hanging(one)) fruit.setMatrixAt(picked++, matrix);
        }
        bodies.count = those.length;
        fruit.count = picked;
        bodies.instanceMatrix.needsUpdate = fruit.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
