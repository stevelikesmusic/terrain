import { expect, it } from 'vitest';
import { outlineOf } from './covering.ts';
import { TrunkFades } from './trunk-fades.ts';

const creature = outlineOf({ x: 0, y: 0, z: 0 }, 0, { back: -1, front: 1, side: 0.5, top: 1.6 });
const eye = { x: 0, z: -7 };
const FRAME = 1 / 60;
/** One trunk in the way, one well beside it. */
const trunks = [
  { x: 0, z: -3, radius: 0.4 },
  { x: 8, z: -3, radius: 0.4 },
];

/** The share of the trunk in the way that is drawn, after each of this many frames. */
function frames(fades: TrunkFades, count: number, outline?: typeof creature) {
  return Array.from(
    { length: count },
    () => fades.pass(FRAME, eye, outline).find(({ x, z }) => x === 0 && z === -3)?.kept ?? 1,
  );
}

it('fades a trunk in the way gently, and brings it gently back', () => {
  const fades = new TrunkFades(trunks);
  const going = frames(fades, 90, creature);
  const coming = frames(fades, 90);
  expect(going[0]).toBeGreaterThan(0.85);
  expect(going.at(-1)).toBeLessThan(0.5);
  expect(coming[0]).toBeLessThan(0.55);
  expect(coming.at(-1)).toBe(1);
  const all = [...going, ...coming];
  for (const [i, now] of all.entries()) expect(Math.abs(now - (all[i - 1] ?? 1))).toBeLessThan(0.1);
});

it('leaves every other trunk solid', () => {
  const fades = new TrunkFades(trunks);
  frames(fades, 90, creature);
  expect(fades.pass(FRAME, eye, creature)).toEqual([{ x: 0, z: -3, kept: expect.any(Number) }]);
});

it('gives the clearest trunks first, and no more than the picture can take', () => {
  const thicket = Array.from({ length: 20 }, (_, i) => ({ x: 0, z: -6.5 + i * 0.25, radius: 0.1 }));
  const fades = new TrunkFades(thicket);
  let faded = fades.pass(1, eye, creature);
  for (let i = 0; i < 5; i++) faded = fades.pass(1, eye, creature);
  expect(faded).toHaveLength(6);
  expect(faded[0]?.z).toBeLessThan(-5);
  expect(faded.map(({ kept }) => kept)).toEqual(faded.map(({ kept }) => kept).toSorted());
});
