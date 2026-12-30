import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { type Mesh, type Object3D, PerspectiveCamera } from 'three/webgpu';
import { expect, test } from 'vitest';
import { capsules } from '../view/capsules.ts';
import type { Frame, Picture } from '../view/view.ts';
import { ownCreature } from './own-creature.ts';
import { standing } from './standing.ts';

const groundAt = () => ({ height: 2 });
const you = { x: 3, z: -4, heading: 1 };
const frame: Frame = {
  seconds: 1 / 60,
  camera: new PerspectiveCamera(),
  quality: 'low',
  serverSeconds: 0,
};

/** Your own creature, and a way to say when its best pose has been found. */
function creature() {
  let found = () => {};
  const made = ownCreature(capsules(groundAt), groundAt, {}, (onSettled) => ({
    settle(design: Design) {
      found = () => onSettled(design, standing(design));
    },
    forget() {},
  }));
  const before = new Set<Object3D>(made.object.children);
  void made.setup?.({ quality: 'low' } as Picture);
  const body = made.object.children.find((one) => !before.has(one)) as Mesh;
  return { ...made, body, settle: () => found() };
}
const pointsOf = ({ geometry }: Mesh) => [...(geometry.getAttribute('position')?.array ?? [])];

test('you are the body you made, where you are, and trees keep clear of it', () => {
  const { become, show, update, body, yours } = creature();
  become?.(strider);
  show(you, new Map());
  update?.(frame);
  expect(body.position).toMatchObject({ x: 3, y: 2, z: -4 });
  expect(yours.visible).toBe(true);
  expect(yours.position).toMatchObject({ x: 3, y: 2, z: -4 });
  const one = pointsOf(body);
  become?.(starter);
  update?.(frame);
  expect(pointsOf(body)).not.toEqual(one);
});

test('from the first frame on, something is drawn with its material, where nobody sees it', () => {
  const { body, show, update, become } = creature();
  update?.(frame);
  expect(body.visible).toBe(true);
  expect(pointsOf(body).length).toBeGreaterThan(1000);
  expect(body.position.y).toBeLessThan(-100);
  become?.(starter);
  show(you, new Map());
  update?.(frame);
  expect(body.position.y).toBe(2);
  // Such as when the connection is made anew.
  show(undefined, new Map());
  update?.(frame);
  expect(body.position.y).toBeLessThan(-100);
});

test('it goes softly to its best pose once that is found', () => {
  const { become, show, update, body, settle } = creature();
  become?.(strider);
  show(you, new Map());
  update?.(frame);
  const quick = pointsOf(body);
  settle();
  update?.(frame);
  const farthest = Math.max(...pointsOf(body).map((p, i) => Math.abs(p - (quick[i] ?? 0))));
  expect(farthest).toBeLessThan(0.05);
});

test('it is drawn whole when its best pose is found before the first picture', () => {
  const { become, show, update, body, settle } = creature();
  become?.(strider);
  settle();
  show(you, new Map());
  // No time has passed yet in the very first picture.
  update?.({ ...frame, seconds: 0 });
  const points = pointsOf(body);
  expect(points.every(Number.isFinite)).toBe(true);
  update?.({ ...frame, seconds: 0 });
  expect(pointsOf(body)).toEqual(points);
  const highest = Math.max(...points.filter((_, i) => i % 3 === 1));
  expect(highest).toBeGreaterThan(0.5);
});

test('the plants are told how you lie and how big you are', () => {
  const { become, show, yours } = creature();
  become?.(starter);
  show(you, new Map());
  expect(yours.rotation.y).toBe(1);
  const small = yours.userData.shape;
  expect(small.front).toBeGreaterThan(0);
  expect(small.back).toBeLessThan(0);
  expect(small.side).toBeGreaterThan(0);
  expect(small.top).toBeGreaterThan(0);
  become?.(strider);
  expect(yours.userData.shape).not.toEqual(small);
});

test('your body is there to press on plants once it is in the picture, and not before', () => {
  const { become, show, update, inPicture, body } = creature();
  update?.(frame);
  expect(inPicture?.()).toEqual([]);
  become?.(strider);
  show(you, new Map());
  update?.(frame);
  const [one] = inPicture?.() ?? [];
  expect(one?.object).toBe(body);
  expect(one?.volumes.some(({ of }) => of === 'foot')).toBe(true);
  show(undefined, new Map());
  update?.(frame);
  expect(inPicture?.()).toEqual([]);
});
