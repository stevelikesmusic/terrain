import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change } from '@terrain/shared/testing/bodies.ts';
import { ribbon, strider } from '@terrain/shared/testing/examples.ts';
import { type Mesh, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Frame, Picture } from '../view/view.ts';
import { type Living, livingBodies } from './bodies.ts';
import { type StandingBody, standing } from './standing.ts';

const groundAt = () => ({ height: 2 });
/** At the middle of the world, looking along +z, as when a player starts. */
const camera = new PerspectiveCamera(45, 1.5, 0.1, 1000);
camera.position.set(0, 4, 0);
camera.lookAt(0, 4, 10);
const frame: Frame = { seconds: 1 / 60, camera, quality: 'high', serverSeconds: 0 };

let complaints: unknown[];
beforeEach(() => {
  complaints = [];
  vi.spyOn(console, 'error').mockImplementation((complaint) => complaints.push(complaint));
});
afterEach(() => {
  vi.restoreAllMocks();
});

function drawing(
  stanceOf = async (design: Design): Promise<StandingBody> => standing(design),
  options: Parameters<typeof livingBodies>[1] = {},
) {
  const bodies = livingBodies(groundAt, options, stanceOf);
  void bodies.setup?.({ quality: 'high' } as Picture);
  const all = new Map<number, Living>();
  /** Shows them all for some frames, with time between for what is worked out elsewhere. */
  const play = async (frames = 20) => {
    for (let i = 0; i < frames; i++) {
      bodies.show(all);
      bodies.update?.(frame);
      await Promise.resolve();
    }
  };
  const drawn = () => bodies.object.children.filter(({ visible }) => visible) as Mesh[];
  const at = (x: number, z: number) =>
    drawn().find(({ position }) => position.distanceTo(new Vector3(x, 2, z)) < 0.01);
  const { object, inPicture, swimmers, drops } = bodies;
  return { all, play, drawn, at, object, inPicture, swimmers, drops };
}
const living = (creature: Design, x: number, z: number): Living => ({
  creature,
  place: { x, z, heading: 0 },
});
const corners = (mesh: Mesh | undefined) => mesh?.geometry.getAttribute('position')?.count ?? 0;

test('every creature is drawn as its own body, where it is', async () => {
  const { all, play, drawn, at } = drawing();
  all.set(-1, living(strider, 0, 8)).set(-2, living(ribbon, 2, 9));
  await play();
  expect(drawn()).toHaveLength(2);
  expect(corners(at(0, 8))).toBeGreaterThan(1000);
  expect(corners(at(0, 8))).not.toBe(corners(at(2, 9)));
  all.set(-1, living(strider, 0, 8.05));
  await play(60);
  expect(at(0, 8.05)).toBeDefined();
});

test('until its body is ready, nothing is drawn, and the others go on', async () => {
  let ready = () => {};
  const { all, play, at } = drawing(
    (design) =>
      new Promise((found) => {
        if (design === strider) ready = () => found(standing(design));
        else found(standing(design));
      }),
  );
  all.set(-1, living(strider, 0, 8)).set(-2, living(ribbon, 2, 9));
  await play();
  expect(at(0, 8)).toBeUndefined();
  expect(at(2, 9)).toBeDefined();
  ready();
  await play();
  expect(at(0, 8)).toBeDefined();
});

test('no more than one new body is made in one frame, so that the picture never stops for a herd', async () => {
  const { all, play, drawn } = drawing();
  for (let i = 0; i < 6; i++) all.set(-1 - i, living(strider, i - 3, 15));
  let before = 0;
  for (let i = 0; i < 30; i++) {
    await play(1);
    expect(drawn().length - before).toBeLessThanOrEqual(1);
    before = drawn().length;
  }
  expect(before).toBe(6);
});

test('one that cannot be drawn is left out and told about once, and all others go on', async () => {
  const broken = change(strider, (d) => {
    d.parts = [];
  });
  const { all, play, drawn, at } = drawing(async (design) => {
    if (design === ribbon) throw new Error('No way to stand');
    return design === broken ? { ...standing(strider), volumes: [] } : standing(design);
  });
  all
    .set(-1, living(broken, -2, 9))
    .set(-2, living(ribbon, 2, 9))
    .set(-3, living(starter, 0, 8));
  await play();
  expect(drawn()).toHaveLength(1);
  expect(at(0, 8)).toBeDefined();
  expect(complaints).toHaveLength(2);
});

test('one that is gone leaves nothing behind', async () => {
  const { all, play, object } = drawing();
  all.set(-1, living(strider, 0, 8));
  await play();
  const [mesh] = object.children as [Mesh];
  let isFreed = false;
  mesh.geometry.addEventListener('dispose', () => {
    isFreed = true;
  });
  all.clear();
  await play(1);
  expect(object.children).toHaveLength(0);
  expect(isFreed).toBe(true);
});

test('behind the camera, nothing is drawn, and it is where it should be when the camera turns', async () => {
  const { all, play, drawn, at } = drawing();
  all.set(-1, living(strider, 0, -8));
  await play();
  expect(drawn()).toHaveLength(0);
  all.set(-1, living(strider, 0, 8));
  await play(1);
  expect(at(0, 8)).toBeDefined();
});

test('far away and in a crowd, bodies are simpler, and the nearest is the finest', async () => {
  const { all, play, at } = drawing();
  for (let i = 0; i < 12; i++) all.set(-1 - i, living(strider, 0, 6 + i * 2));
  all.set(-20, living(strider, 0, 90));
  await play(30);
  const counts = [6, 12, 28, 90].map((z) => corners(at(0, z)));
  expect(counts[0]).toBeGreaterThan((counts[1] ?? 0) * 1.5);
  expect(counts[1]).toBeGreaterThan((counts[2] ?? 0) * 1.5);
  expect(counts[3]).toBe(counts[2]);
  expect(counts[3]).toBeGreaterThan(200);
});

test('only the bodies in the picture are there to press on plants', async () => {
  const { all, play, inPicture } = drawing();
  all.set(-1, living(strider, 0, 8)).set(-2, living(ribbon, 0, -30));
  await play();
  expect(inPicture().map(({ object }) => object.position.z)).toEqual([8]);
  expect(inPicture()[0]?.volumes.length).toBeGreaterThan(0);
});

const friend = (creature: Design, x: number, z: number): Living => ({
  ...living(creature, x, z),
  isPlayer: true,
});

test('a friend in deep water floats and stirs it, and one on the bank does not', async () => {
  const waterAt = (x: number) => (x > 1 ? 5 : undefined);
  const { all, play, drawn, swimmers } = drawing(undefined, { waterAt });
  all.set(1, friend(starter, -2, 9)).set(2, friend(starter, 2, 9));
  await play();
  const [bank, water] = [-2, 2].map((x) => drawn().find(({ position }) => position.x === x));
  expect(bank?.position.y).toBeCloseTo(2);
  expect(water?.position.y).toBeGreaterThan(3.5);
  expect(water?.position.y).toBeLessThan(5);
  expect(swimmers().map(({ id }) => id)).toEqual([2]);
});

test('fruit too high for a friend drops in front of them, and fruit in reach does not', async () => {
  const { all, play, drops } = drawing();
  const eating = (up: number): Living => ({
    ...friend(starter, 0, 8),
    mind: { eats: true, food: { x: 0, z: 9, up } },
  });
  all
    .set(1, eating(6))
    .set(2, eating(0.4))
    .set(3, friend(starter, 3, 8));
  await play(30);
  expect(drops(1)?.x).toBeCloseTo(0);
  expect(drops(1)?.z).toBeGreaterThan(8);
  expect(drops(2)).toBeUndefined();
  expect(drops(3)).toBeUndefined();
});

test('a friend who made another creature is drawn as that, and told the same again keeps their body', async () => {
  const { all, play, drawn } = drawing();
  all.set(1, friend(strider, 0, 8)).set(2, friend(strider, 2, 8));
  await play();
  const before = drawn();
  expect(before).toHaveLength(2);
  // A new connection brings the same creature as another object.
  all.set(1, friend(structuredClone(strider), 0, 8));
  await play(1);
  expect(drawn()).toEqual(before);
  all.set(1, friend(ribbon, 0, 8));
  await play();
  expect(drawn()).toHaveLength(2);
  expect(drawn()).toContain(before[1]);
  expect(drawn()).not.toContain(before[0]);
});

test('a friend whose creature makes no sense is left out, and the game goes on', async () => {
  const { all, play, drawn } = drawing();
  all.set(1, friend({} as Design, 0, 8)).set(2, friend(strider, 2, 8));
  await play();
  all.set(1, friend({ version: 1 } as unknown as Design, 0, 8));
  await play();
  expect(drawn()).toHaveLength(1);
  expect(complaints.length).toBeGreaterThan(0);
});
