import { readFile } from 'node:fs/promises';
import { expect, onTestFinished, test, vi } from 'vitest';
import { capsules } from '../view/capsules.ts';
import type { Picture } from '../view/view.ts';
import { chosenBody, lookCreature } from './look-creature.ts';

test.each([
  ['everyone who opens the game', '', null, 'own'],
  ['a page that asks for no legs', '?body=none', null, 'none'],
  ['a page that asks for something unknown', '?body=wings', null, 'own'],
  ['a page that asks for four legs', '?body=four', null, 'four'],
  ['a device that keeps the plain shapes', '', 'capsule', undefined],
  ['a page that asks for a body, on such a device', '?fps&body=four', 'capsule', 'four'],
])('%s sees the right body', (_, address, saved, body) => {
  expect(chosenBody(address, saved)).toBe(body);
});

test('the body takes the place of the plain shape, and trees keep clear of it, too', async () => {
  // Files come from the folder instead of the network, and nothing here looks at the picture of the scales.
  vi.stubGlobal('fetch', async (address: string) => new Response(await readFile(new URL(address))));
  vi.stubGlobal('createImageBitmap', async () => ({ width: 1, height: 1 }));
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const creature = lookCreature(
    'four',
    capsules(() => ({ height: 2 })),
    () => ({ height: 2 }),
  );
  const you = { x: 3, z: -4, heading: 1 };
  creature.show(you, new Map());
  const plain = creature.object.children.filter((child) => child.visible);
  expect(plain).toHaveLength(1);
  const before = creature.object.children.length;
  await creature.setup?.({ quality: 'low' } as Picture);
  await vi.waitFor(() => expect(creature.object.children.length).toBeGreaterThan(before));

  creature.show(you, new Map());
  expect(plain.filter((child) => child.visible)).toEqual([]);
  expect(creature.yours.visible).toBe(true);
  expect(creature.yours.position).toMatchObject({ x: 3, y: 2, z: -4 });
  creature.show(undefined, new Map());
  expect(creature.yours.visible).toBe(false);
});
