import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { Object3D } from 'three/webgpu';
import { describe, expect, test } from 'vitest';
import { TouchMap } from './touch-map.ts';
import { Touching } from './touching.ts';

const SIZE = { metres: 32, texels: 128, memorySeconds: 6 };
const HERE = { x: 0, z: 0 };
const point = { x: 0, y: 0.1, z: 0 };
const foot: Volume = {
  of: 'foot',
  from: point,
  to: point,
  fromRadius: 0.2,
  toRadius: 0.2,
  tall: 1,
};

const walker = () => ({ object: new Object3D(), volumes: [foot] });

describe('creatures leaving their mark as they go', () => {
  test('one that runs presses harder than one that stands', () => {
    const map = new TouchMap(SIZE);
    const touching = new Touching(map);
    const [standing, running] = [walker(), walker()];
    standing.object.position.set(-5, 0, 0);
    touching.pass(0.1, HERE, [standing, running]);
    running.object.position.set(0, 0, 0.5);
    touching.pass(0.1, HERE, [standing, running]);
    map.pass(0.5, HERE);
    expect(map.at(0, 0.5, 'ground').strength).toBeGreaterThan(map.at(-5, 0, 'ground').strength);
  });

  test('one that appears from far off is not taken to have run here', () => {
    const map = new TouchMap(SIZE);
    const touching = new Touching(map);
    const [standing, jumped] = [walker(), walker()];
    standing.object.position.set(-5, 0, 0);
    jumped.object.position.set(500, 0, 0);
    touching.pass(0.1, HERE, [standing, jumped]);
    jumped.object.position.set(0, 0, 0);
    touching.pass(0.1, HERE, [standing, jumped]);
    map.pass(0.5, HERE);
    expect(map.at(0, 0, 'ground').strength).toBeCloseTo(map.at(-5, 0, 'ground').strength, 2);
  });
});
