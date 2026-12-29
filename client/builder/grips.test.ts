import type { Design } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import type { Point } from '@terrain/shared/movement/point.ts';
import { partsOf } from '@terrain/shared/testing/bodies.ts';
import { describe, expect, test } from 'vitest';
import { quickStanding } from '../creature/standing.ts';
import { type Grip, gripAt, gripsOf, type Look, pull } from './grips.ts';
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
  test('at the nose away from the body stretches it by as much as the finger moved', () => {
    const { design } = pull(starter, dot('nose'), { right: -100, down: 0 }, fromLeft);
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

  test('never makes the body leap when the way to pull points straight at the player', () => {
    const { design } = pull(starter, dot('nose'), { right: 30, down: 30 }, fromFront);
    const more = spineLength(design.spine) - spineLength(starter.spine);
    expect(Math.abs(more)).toBeLessThan(300);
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
    expect(grab(middleOf(piece('head')))?.does).toBe('stretch');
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
