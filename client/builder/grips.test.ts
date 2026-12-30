import type { Design } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import type { Point } from '@terrain/shared/movement/point.ts';
import { partsOf, withoutParts } from '@terrain/shared/testing/bodies.ts';
import { describe, expect, test } from 'vitest';
import { quickStanding } from '../creature/standing.ts';
import { dotAt, type Grip, gripAt, gripsOf, type Look, pull } from './grips.ts';
import { starter } from '@terrain/shared/design/starter.ts';

const PER_METRE = 200;
/** From the creature's left, far away: its head is on the left of the screen. */
const fromLeft: Look = ({ x, y, z }: Point) => ({
  ...{ x: 500 - z * PER_METRE, y: 400 - y * PER_METRE },
  ...{ depth: 10 - x, perMetre: PER_METRE },
});
/** From straight ahead of it. */
const fromFront: Look = ({ x, y, z }: Point) => ({
  ...{ x: 500 + x * PER_METRE, y: 400 - y * PER_METRE },
  ...{ depth: 10 - z, perMetre: PER_METRE },
});

const { volumes } = quickStanding(starter);
const [hind, front] = partsOf(starter, 'leg').map(({ id }) => id) as [number, number];
const leg = (design: Design, id: number) => partsOf(design, 'leg').find((one) => one.id === id);
const dots = gripsOf(volumes, 'left');
const dot = (name: string) => dots.find((one) => one.name === name) as Grip;
const width = (design: Design) => Math.max(...design.spine.map((one) => one.width));
const piece = (of: string, limb?: string) =>
  volumes.find((one) => one.of === of && one.limb === limb) as (typeof volumes)[number];
const middleOf = ({ from, to }: (typeof volumes)[number]): Point => ({
  ...{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
  z: (from.z + to.z) / 2,
});
const grab = (at: Point, look = fromLeft) => gripAt(look(at), volumes, look);

describe('pulling a dot', () => {
  test('at the neck away from the body stretches it by as much as the finger moved', () => {
    const { design } = pull(starter, dot('neck'), { right: -100, down: 0 }, fromLeft);
    expect(spineLength(design.spine) - spineLength(starter.spine)).toBeCloseTo(500, -1);
  });

  test('at the rump away from the body stretches it too', () => {
    const { design } = pull(starter, dot('rump'), { right: 100, down: 0 }, fromLeft);
    expect(spineLength(design.spine) - spineLength(starter.spine)).toBeCloseTo(500, -1);
  });

  test('on the back makes it fatter upward and thinner downward', () => {
    const by = (down: number) =>
      width(pull(starter, dot('middle'), { right: 0, down }, fromLeft).design) - width(starter);
    expect(by(-20)).toBeCloseTo(200, -1);
    expect(by(10)).toBeLessThan(-20);
  });

  test('at a hip slides that pair, and at a foot changes its length', () => {
    const slid = pull(starter, dot(`${front} hip`), { right: 20, down: 0 }, fromLeft).design;
    expect(leg(slid, front)?.along).toBeLessThan(leg(starter, front)?.along ?? 0);
    const long = pull(starter, dot(`${hind} foot`), { right: 0, down: 20 }, fromLeft).design;
    expect(leg(long, hind)?.length).toBeCloseTo((leg(starter, hind)?.length ?? 0) + 100, 0);
  });

  test.each([
    ['head length', { right: -20, down: 0 }],
    ['head width', { right: 0, down: 10 }],
    ['tail length', { right: 20, down: 0 }],
    ['tail width', { right: 0, down: 10 }],
  ])(
    'of the %s goes along with the finger, and leaves the rest of the body as it is',
    (name, by) => {
      const { design } = pull(starter, dot(name), by, fromLeft);
      const after = gripsOf(quickStanding(design).volumes, 'left').find((one) => one.name === name);
      const [from, to] = [fromLeft(dot(name).at), fromLeft((after as Grip).at)];
      // On a head as wide as it is long, the curve at its front takes a little of the length.
      expect(Math.abs(to.x - from.x - by.right)).toBeLessThan(4);
      expect(Math.abs(to.y - from.y - by.down)).toBeLessThan(4);
      const [type] = name.split(' ');
      const others = (one: Design) => ({ ...one, parts: one.parts.filter((p) => p.type !== type) });
      expect(others(design)).toEqual(others(starter));
      expect(design).not.toEqual(starter);
    },
  );

  test('of the head width follows the finger to a wide head too, though that is flatter', () => {
    const { design } = pull(starter, dot('head width'), { right: 0, down: -8 }, fromLeft);
    const after = gripsOf(quickStanding(design).volumes, 'left');
    const { at } = after.find(({ name }) => name === 'head width') as Grip;
    expect(fromLeft(at).y - fromLeft(dot('head width').at).y).toBeCloseTo(-8, 0);
  });

  test('never makes the body leap when the way to pull points straight at the player', () => {
    const { design } = pull(starter, dot('neck'), { right: 30, down: 30 }, fromFront);
    const more = spineLength(design.spine) - spineLength(starter.spine);
    expect(Math.abs(more)).toBeLessThan(300);
  });
});

describe('the dots', () => {
  test('say which part they pull: the body, its head, its tail or a leg', () => {
    const pulled = (part: Grip['part']) =>
      dots.filter((one) => one.part === part).map(({ name }) => name);
    expect(pulled('head').toSorted()).toEqual(['head length', 'head width']);
    expect(pulled('tail').toSorted()).toEqual(['tail length', 'tail width']);
    expect(pulled('body').toSorted()).toEqual(['back', 'front', 'middle', 'neck', 'rump']);
  });

  test('for a tail are only there when the body has one', () => {
    const tailless = quickStanding(withoutParts(starter, 'tail')).volumes;
    expect(gripsOf(tailless, 'left').some(({ part }) => part === 'tail')).toBe(false);
  });

  test('that lie close together each answer to a finger that is nearest to them', () => {
    const look: Look = (at) => ({ ...fromLeft(at), x: fromLeft(at).x / 4, y: fromLeft(at).y / 4 });
    for (const one of dots) expect(dotAt(look(one.at), dots, look)).toBe(one);
    const { x, y } = fromLeft(dot('head length').at);
    expect(dotAt({ x: x - 20, y }, dots, fromLeft)?.name).toBe('head length');
    expect(dotAt({ x: x - 60, y }, dots, fromLeft)).toBeUndefined();
  });
});

test('every pair of legs has its dots on the side that the player sees', () => {
  const side = (one: Grip) => Math.sign(one.at.x);
  const ofLegs = (which: 'left' | 'right') =>
    gripsOf(volumes, which).filter((one) => one.leg !== undefined);
  expect(ofLegs('left').map(side)).toEqual([1, 1, 1, 1]);
  expect(ofLegs('right').map(side)).toEqual([-1, -1, -1, -1]);
});

describe('grabbing the body itself', () => {
  test('works like the dot for that part', () => {
    expect(grab(middleOf(piece('head')))?.name).toBe('head length');
    expect(grab(volumes.findLast(({ of }) => of === 'tail')?.to as Point)?.name).toBe(
      'tail length',
    );
    expect(grab(middleOf(piece('thigh', `${front} left`)))).toMatchObject({
      ...{ does: 'slide', leg: front },
    });
    expect(grab(middleOf(piece('foot', `${hind} left`)))).toMatchObject({
      ...{ does: 'lengthen', leg: hind },
    });
  });

  test('by its belly makes that spot fatter when it is pulled down', () => {
    const middle = volumes.filter(({ of }) => of === 'trunk')[2] as (typeof volumes)[number];
    const belly = { ...middle.to, y: middle.to.y - middle.toRadius * 0.8 };
    const grip = grab(belly) as Grip;
    const { design } = pull(starter, grip, { right: 0, down: 20 }, fromLeft);
    expect(width(design)).toBeGreaterThan(width(starter) + 150);
    expect(design.spine[7]?.width).toBeLessThan((starter.spine[7]?.width ?? 0) + 20);
  });

  test('takes the leg in front of the one behind it', () => {
    expect(grab(middleOf(piece('foot', `${front} left`)))?.at.x).toBeGreaterThan(0);
  });

  test('a little beside it still counts, and far from it is no grab at all', () => {
    const { x, y } = fromLeft(piece('head').to);
    const edge = x - piece('head').toRadius * PER_METRE;
    expect(gripAt({ x: edge - 8, y }, volumes, fromLeft)).toBeDefined();
    expect(gripAt({ x: edge - 80, y }, volumes, fromLeft)).toBeUndefined();
  });
});
