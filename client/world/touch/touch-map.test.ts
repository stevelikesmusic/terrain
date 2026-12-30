import { describe, expect, test } from 'vitest';
import type { Press } from './presses.ts';
import { TouchMap } from './touch-map.ts';

const SIZE = { metres: 32, texels: 128, memorySeconds: 6 };
const HERE = { x: 0, z: 0 };
const FRAME = 1 / 60;

const step = (x: number, z: number, weight = 1, layer: Press['layer'] = 'ground'): Press => ({
  layer,
  from: { x, z },
  to: { x, z },
  fromRadius: 0.5,
  toRadius: 0.5,
  weight,
});

function fresh(calm = false) {
  const map = new TouchMap(SIZE, calm);
  map.pass(0, HERE);
  return map;
}

/** Presses once, and lets the plants there get all the way over. */
function pressed(map: TouchMap, press: Press) {
  map.press(press);
  map.pass(0.5, HERE);
}

describe('what the ground remembers of where creatures have been', () => {
  test('a step marks where it lands, and nowhere else', () => {
    const map = fresh();
    for (let i = 0; i < 30; i++) {
      map.press(step(2, 3));
      map.pass(FRAME, HERE);
    }
    expect(map.at(2, 3, 'ground').strength).toBeCloseTo(1, 1);
    expect(map.at(5, 3, 'ground').strength).toBe(0);
    expect(map.at(2, 3, 'body').strength).toBe(0);
  });

  test('what is pressed goes over softly, not all at once', () => {
    const map = fresh();
    map.press(step(2, 3, 1, 'body'));
    map.pass(FRAME, HERE);
    expect(map.at(2, 3, 'body').strength).toBeLessThan(0.1);
  });

  test('what is marked is pushed away from the middle of what pressed it', () => {
    const map = fresh();
    pressed(map, step(2, 3));
    expect(map.at(2.4, 3, 'ground').east).toBeGreaterThan(0.5);
    expect(map.at(1.6, 3, 'ground').east).toBeLessThan(-0.5);
    expect(map.at(2, 3.4, 'ground').south).toBeGreaterThan(0.5);
  });

  test('what is walked through is pushed the way the walker goes', () => {
    const map = fresh();
    pressed(map, { ...step(2, 3), going: { x: 0, z: 1 } });
    expect(map.at(2, 3, 'ground').south).toBeGreaterThan(0.8);
  });

  test('trodden grass stays down for a while, and is up again after a few seconds', () => {
    const map = fresh();
    pressed(map, step(2, 3));
    map.pass(1, HERE);
    expect(map.at(2, 3, 'ground').strength).toBeGreaterThan(0.5);
    map.pass(5, HERE);
    expect(map.at(2, 3, 'ground').strength).toBe(0);
  });

  test('a branch let go of swings past upright and comes to rest', () => {
    const map = fresh();
    pressed(map, step(2, 3, 1, 'body'));
    const seen: number[] = [];
    for (let i = 0; i < 180; i++) {
      map.pass(FRAME, HERE);
      seen.push(map.at(2, 3, 'body').strength);
    }
    expect(Math.min(...seen)).toBeLessThan(-0.1);
    map.pass(5, HERE);
    expect(map.at(2, 3, 'body').strength).toBe(0);
  });

  test('with reduced motion it comes back without swinging past', () => {
    const map = fresh(true);
    pressed(map, step(2, 3, 1, 'body'));
    for (let i = 0; i < 180; i++) {
      map.pass(FRAME, HERE);
      expect(map.at(2, 3, 'body').strength).toBeGreaterThanOrEqual(-0.01);
    }
  });

  test('a light step leaves a heavy mark as it is', () => {
    const map = fresh();
    pressed(map, step(2, 3, 1));
    pressed(map, step(2, 3, 0.4));
    expect(map.at(2, 3, 'ground').strength).toBeCloseTo(1, 1);
  });

  test('nothing jerks as a creature walks past or through', () => {
    for (const layer of ['ground', 'body'] as const)
      for (const aside of [0, 0.3]) {
        const map = fresh();
        let before = 0;
        let most = 0;
        for (let i = 0; i < 300; i++) {
          if (i < 180)
            map.press({ ...step(-2 + i * 0.025, 3 + aside, 1, layer), going: { x: 1, z: 0 } });
          map.pass(FRAME, HERE);
          const { east, south, strength } = map.at(0, 3, layer);
          const now = Math.hypot(east, south) * strength * Math.sign(east || 1);
          most = Math.max(most, Math.abs(now - before));
          before = now;
        }
        expect(most).toBeLessThan(0.15);
      }
  });

  test('a mark left far behind does not turn up again further on', () => {
    const map = fresh();
    pressed(map, step(2, 3));
    map.pass(0.1, { x: SIZE.metres, z: 0 });
    expect(map.at(2 + SIZE.metres, 3, 'ground').strength).toBe(0);
    map.pass(0.1, HERE);
    expect(map.at(2, 3, 'ground').strength).toBe(0);
  });

  test('nothing far from the middle is marked', () => {
    const map = fresh();
    pressed(map, step(100, 0));
    expect(map.at(100, 0, 'ground').strength).toBe(0);
    expect(map.at(100 - SIZE.metres * 3, 0, 'ground').strength).toBe(0);
  });

  test('it says when the picture card needs it again', () => {
    const map = fresh();
    const before = map.version;
    map.pass(0.1, HERE);
    expect(map.version).toBe(before);
    pressed(map, step(2, 3));
    expect(map.version).toBeGreaterThan(before);
  });
});
