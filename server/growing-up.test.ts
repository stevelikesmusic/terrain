import { tuning } from '@terrain/shared/testing/bodies.ts';
import { describe, expect, test } from 'vitest';
import { GrowingUp } from './growing-up.ts';

const ME = 1;
const { babyMinutes, youngMinutes, hatchSize } = tuning.age;

function creature(saved?: number, how = tuning) {
  const all = new GrowingUp(how);
  all.join(ME, saved);
  const play = (minutes: number) => {
    for (let tick = 0; tick < minutes * 600; tick++) all.tick(0.1);
  };
  return { all, play, stage: () => all.stageOf(ME), size: () => all.sizeOf(ME) };
}

describe('a creature', () => {
  test('hatches small, is a baby and then young, and is grown after ten minutes of play', () => {
    const { play, stage, size } = creature();
    expect([stage(), size()]).toEqual(['baby', hatchSize]);
    play(babyMinutes - 0.1);
    expect(stage()).toBe('baby');
    play(0.2);
    expect(stage()).toBe('young');
    expect(size()).toBeGreaterThan(hatchSize);
    play(youngMinutes - 0.2);
    expect(stage()).toBe('young');
    expect(size()).toBeLessThanOrEqual(1);
    play(0.2);
    expect([stage(), size()]).toEqual(['adult', 1]);
  });

  test('stays grown however long it is played', () => {
    const { play, stage, size } = creature();
    play(200);
    expect([stage(), size()]).toEqual(['adult', 1]);
  });

  test('does not grow while its player is away, and goes on the next day as it was', () => {
    const before = creature();
    before.play(2);
    const [size, saved] = [before.size(), before.all.saved(ME)];
    before.all.leave(ME);
    before.play(5);
    expect(before.all.saved(ME)).toBeUndefined();
    const after = creature(saved);
    expect(after.size()).toBe(size);
    after.play(babyMinutes + youngMinutes - 1.9);
    expect(after.stage()).toBe('adult');
  });

  test('keeps its age when its player comes on another device or with a new shape', () => {
    const { all, play, size } = creature();
    play(5);
    const before = size();
    all.join(ME, 0);
    expect(size()).toBe(before);
  });

  test('that is grown stays grown when growing up is made to take longer', () => {
    const { all, play } = creature();
    play(babyMinutes + youngMinutes + 0.1);
    const slower = { ...tuning, age: { ...tuning.age, babyMinutes: 8, youngMinutes: 11 } };
    expect(creature(all.saved(ME), slower).stage()).toBe('adult');
  });
});
