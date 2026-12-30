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
describe('what a creature presses on', () => {
  test('a foot presses the grass, and a belly held high does not', () => {
    const ground = pressesOf(creature([foot, belly]), 0);
    expect(ground).toHaveLength(1);
    expect(ground[0]?.from.x).toBeCloseTo(0.5);
  });

  test('a body with no legs lies on the grass along its whole length', () => {
    const snake = piece('trunk', [0, 0.2, -1.5], [0, 0.2, 1.5], 0.2);
    const [press] = pressesOf(creature([snake]), 0);
    expect(press?.from.z).toBeCloseTo(-1.5);
    expect(press?.to.z).toBeCloseTo(1.5);
  });

  test('presses go where the creature is and turn with it', () => {
    const [press] = pressesOf(creature([foot], 10, 20, Math.PI / 2), 0);
    // Turned a quarter, what was to the side is behind.
    expect(press?.from.x).toBeCloseTo(10);
    expect(press?.from.z).toBeCloseTo(19.5);
  });

  test('a large creature presses harder than a small one, and a fast one harder than a slow one', () => {
    const paw = piece('foot', [0, 0.1, 0], [0, 0.1, 0.2], 0.1);
    const small = [paw, piece('trunk', [0, 0.2, 0], [0, 0.2, 0.3], 0.15)];
    const large = [paw, piece('trunk', [0, 1.6, 0], [0, 1.6, 1], 0.8)];
    const weight = (volumes: Volume[], speed: number) =>
      pressesOf(creature(volumes), speed)[0]?.weight ?? 0;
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
    expect(stood(strider).length).toBeGreaterThanOrEqual(2);
    const all = stood(ribbon).flatMap(({ from, to }) => [from.z, to.z]);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(2);
  });
});
