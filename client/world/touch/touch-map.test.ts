import { describe, expect, test } from 'vitest';
import type { Press } from './presses.ts';
import { TouchMap } from './touch-map.ts';

const SIZE = { metres: 32, texels: 128, memorySeconds: 6 };
const HERE = { x: 0, z: 0 };

const step = (x: number, z: number, weight = 1, layer: Press['layer'] = 'ground'): Press => ({
  layer,
  from: { x, z },
  to: { x, z },
  fromRadius: 0.5,
  toRadius: 0.5,
  weight,
});

function fresh() {
  const map = new TouchMap(SIZE);
  map.pass(0, HERE);
  return map;
}

describe('what the ground remembers of where creatures have been', () => {
  test('a step marks where it lands, and nowhere else', () => {
    const map = fresh();
    map.press(step(2, 3));
    expect(map.at(2, 3, 'ground').strength).toBeCloseTo(1, 1);
    expect(map.at(5, 3, 'ground').strength).toBe(0);
    expect(map.at(2, 3, 'body').strength).toBe(0);
  });

  test('what is marked is pushed away from the middle of what pressed it', () => {
    const map = fresh();
    map.press(step(2, 3));
    expect(map.at(2.4, 3, 'ground').east).toBeGreaterThan(0.5);
    expect(map.at(1.6, 3, 'ground').east).toBeLessThan(-0.5);
    expect(map.at(2, 3.4, 'ground').south).toBeGreaterThan(0.5);
  });

  test('a mark grows old, and is forgotten after a while', () => {
    const map = fresh();
    map.press(step(2, 3));
    map.pass(2, HERE);
    expect(map.at(2, 3, 'ground').age).toBeCloseTo(2, 1);
    expect(map.at(2, 3, 'ground').strength).toBeCloseTo(1, 1);
    map.pass(5, HERE);
    expect(map.at(2, 3, 'ground').strength).toBe(0);
  });

  test('stepping there again makes the mark new', () => {
    const map = fresh();
    map.press(step(2, 3));
    map.pass(3, HERE);
    map.press(step(2, 3));
    expect(map.at(2, 3, 'ground').age).toBeCloseTo(0, 1);
  });

  test('a light step leaves a fresh heavy mark as it is', () => {
    const map = fresh();
    map.press(step(2, 3, 1));
    map.press(step(2, 3, 0.4));
    expect(map.at(2, 3, 'ground').strength).toBeCloseTo(1, 1);
  });

  test('what is stood on stays down, however lightly it is pressed now', () => {
    const map = fresh();
    map.press(step(2, 3, 1));
    for (let i = 0; i < 10; i++) {
      map.pass(0.3, HERE);
      map.press(step(2, 3, 0.4));
    }
    expect(map.at(2, 3, 'ground').age).toBeCloseTo(0, 1);
    expect(map.at(2, 3, 'ground').strength).toBeGreaterThan(0.39);
  });

  test('a mark left far behind does not turn up again further on', () => {
    const map = fresh();
    map.press(step(2, 3));
    map.pass(0.1, { x: SIZE.metres, z: 0 });
    expect(map.at(2 + SIZE.metres, 3, 'ground').strength).toBe(0);
    map.pass(0.1, HERE);
    expect(map.at(2, 3, 'ground').strength).toBe(0);
  });

  test('nothing far from the middle is marked', () => {
    const map = fresh();
    map.press(step(100, 0));
    expect(map.at(100, 0, 'ground').strength).toBe(0);
    expect(map.at(100 - SIZE.metres * 3, 0, 'ground').strength).toBe(0);
  });

  test('it says when the picture card needs it again', () => {
    const map = fresh();
    const before = map.version;
    map.pass(0.1, HERE);
    expect(map.version).toBe(before);
    map.press(step(2, 3));
    expect(map.version).toBeGreaterThan(before);
  });
});
