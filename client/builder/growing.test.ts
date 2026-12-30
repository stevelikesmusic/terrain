import { isAllowed } from '@terrain/shared/biology/allowance.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { spineLength } from '@terrain/shared/design/rules.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { change, tuning } from '@terrain/shared/testing/bodies.ts';
import { strider } from '@terrain/shared/testing/examples.ts';
import { describe, expect, test } from 'vitest';
import { openedWith, pullWithin } from './growing.ts';
import { fatten, stretch } from './shaping.ts';

const longer = (from: Design, by: number) =>
  pullWithin(from, (share) => stretch(from, by * share), tuning);
const giant = change(starter, (d) => {
  for (const segment of d.spine) Object.assign(segment, { length: 500, width: 700 });
});

describe('a pull', () => {
  test('that leaves room to grow does all it would', () => {
    expect(longer(starter, 100)).toEqual(stretch(starter, 100));
    expect(longer(starter, -100_000)).toEqual(stretch(starter, -100_000));
  });

  test('stops where the creature is all grown, and says so', () => {
    const { design, stopped } = longer(starter, 3000);
    expect(stopped).toBe('all grown');
    expect(isAllowed(design, tuning)).toBe(true);
    // A few more centimetres would be too much.
    expect(isAllowed(stretch(design, 30).design, tuning)).toBe(false);
  });

  test('stops at the same place, however far the finger goes on', () => {
    const lengths = [2000, 2500, 3000].map((by) => spineLength(longer(starter, by).design.spine));
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(12);
  });

  test('on a creature that is all grown can still make it smaller, or longer where it got thinner', () => {
    const grown = longer(starter, 3000).design;
    expect(longer(grown, -200).stopped).toBeUndefined();
    const thinner = fatten(grown, 0.5, -200).design;
    const more = spineLength(longer(thinner, 3000).design.spine) - spineLength(grown.spine);
    expect(more).toBeGreaterThan(100);
  });

  test('on a creature saved when more was allowed makes it fit', () => {
    const { design } = longer(giant, 10);
    expect(isAllowed(design, tuning)).toBe(true);
    expect(spineLength(design.spine)).toBeGreaterThan(1000);
  });
});

describe('the page opens with', () => {
  const open = (kept: object) =>
    openedWith({ saved: null, draft: null, begunFrom: null, ...kept }, tuning);
  const text = (design: Design) => JSON.stringify(design);

  test('the first creature for someone new', () => {
    expect(open({})).toEqual(starter);
    expect(open({ draft: 'broken' })).toEqual(starter);
  });

  test('the creature from the server', () => {
    expect(open({ saved: strider })).toEqual(strider);
  });

  test('what was made on this device before anything was saved', () => {
    expect(open({ draft: text(strider) })).toEqual(strider);
    expect(open({ draft: text(strider), begunFrom: '' })).toEqual(strider);
  });

  test('changes that were not saved yet, unless another creature was saved since', () => {
    const draft = text(strider);
    expect(open({ saved: starter, draft, begunFrom: text(starter) })).toEqual(strider);
    expect(open({ saved: starter, draft, begunFrom: text(giant) })).toEqual(starter);
    expect(open({ saved: starter, draft })).toEqual(starter);
  });

  test('a creature that fits, when the one on this device is too big', () => {
    const opened = open({ draft: text(giant) });
    expect(isAllowed(opened, tuning)).toBe(true);
    expect(opened.color).toEqual(giant.color);
  });

  test('a saved creature as it is, even when it could not be made any more', () => {
    expect(open({ saved: giant })).toEqual(giant);
    // As the page keeps it, before anything was changed.
    expect(open({ saved: giant, draft: text(giant), begunFrom: text(giant) })).toEqual(giant);
  });
});
