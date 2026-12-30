import type { Design } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { Object3D } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { standing } from '../../creature/standing.ts';
import { pressesOf } from './presses.ts';

type Spot = [x: number, y: number, z: number];

function piece(of: Volume['of'], from: Spot, to: Spot, radius: number): Volume {
  const point = ([x, y, z]: Spot) => ({ x, y, z });
  return { of, from: point(from), to: point(to), fromRadius: radius, toRadius: radius, tall: 1 };
}

const foot = piece('foot', [0.5, 0.1, 0], [0.5, 0.1, 0.2], 0.1);
const belly = piece('trunk', [0, 1.2, -0.5], [0, 1.2, 0.5], 0.4);
const creature = (volumes: Volume[], x = 0, z = 0, heading = 0) => {
  const object = new Object3D();
  object.position.set(x, 0, z);
  object.rotation.y = heading;
  return { object, volumes };
};
const on = (layer: 'ground' | 'body', presses: ReturnType<typeof pressesOf>) =>
  presses.filter((press) => press.layer === layer);

describe('what a creature presses on', () => {
  test('a foot presses the grass, and a belly held high does not', () => {
    const ground = on('ground', pressesOf(creature([foot, belly]), 0));
    expect(ground).toHaveLength(1);
    expect(ground[0]?.from.x).toBeCloseTo(0.5);
  });

  test('a body held high still pushes bushes aside', () => {
    const body = on('body', pressesOf(creature([belly]), 0));
    expect(body).toHaveLength(1);
  });

  test('a body reaches further into the leaves round it than into the grass', () => {
    const low = piece('trunk', [0, 0.2, 0], [0, 0.2, 0.5], 0.2);
    const presses = pressesOf(creature([low]), 0);
    const [grass] = on('ground', presses);
    const [leaves] = on('body', presses);
    expect(leaves?.fromRadius).toBeGreaterThan((grass?.fromRadius ?? 0) + 0.3);
  });

  test('a body with no legs lies on the grass along its whole length', () => {
    const snake = piece('trunk', [0, 0.2, -1.5], [0, 0.2, 1.5], 0.2);
    const [press] = on('ground', pressesOf(creature([snake]), 0));
    expect(press?.from.z).toBeCloseTo(-1.5);
    expect(press?.to.z).toBeCloseTo(1.5);
  });

  test('presses go where the creature is and turn with it', () => {
    const [press] = on('ground', pressesOf(creature([foot], 10, 20, Math.PI / 2), 0));
    // Turned a quarter, what was to the side is behind.
    expect(press?.from.x).toBeCloseTo(10);
    expect(press?.from.z).toBeCloseTo(19.5);
  });

  test('a large creature presses at least twice as hard as a tiny one', () => {
    const tiny = piece('trunk', [0, 0.2, 0], [0, 0.2, 0.2], 0.1);
    const huge = piece('trunk', [0, 1.6, 0], [0, 1.6, 1], 0.7);
    const weight = (volume: Volume) => pressesOf(creature([volume]), 1.5)[0]?.weight ?? 0;
    expect(weight(huge)).toBeGreaterThan(weight(tiny) * 2.5);
  });

  test('a large creature presses harder than a small one, and a fast one harder than a slow one', () => {
    const small = piece('trunk', [0, 0.2, 0], [0, 0.2, 0.3], 0.15);
    const large = piece('trunk', [0, 1.6, 0], [0, 1.6, 1], 0.8);
    const weight = (volume: Volume, speed: number) =>
      pressesOf(creature([volume]), speed)[0]?.weight ?? 0;
    expect(weight(large, 0)).toBeGreaterThan(weight(small, 0));
    expect(weight(small, 5)).toBeGreaterThan(weight(small, 0));
    expect(weight(large, 100)).toBeLessThanOrEqual(1);
  });
});

describe('real bodies', () => {
  const stood = (design: Design) => {
    const object = new Object3D();
    return pressesOf({ object, volumes: standing(design).volumes }, 0);
  };

  test('a walker treads with its feet, and a body with no legs lies along the ground', () => {
    const feet = on('ground', stood(strider));
    expect(feet.length).toBeGreaterThanOrEqual(2);
    const lying = on('ground', stood(ribbon));
    const long = (presses: typeof lying) => {
      const all = presses.flatMap(({ from, to }) => [from.z, to.z]);
      return Math.max(...all) - Math.min(...all);
    };
    expect(long(lying)).toBeGreaterThan(long(on('body', stood(ribbon))) * 0.7);
  });
});
