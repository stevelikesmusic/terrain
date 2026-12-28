import { expect, test } from 'vitest';
import { change, tuning } from '../testing/bodies.ts';
import { strider } from '../testing/examples.ts';
import { type LearningTuning, learningRate } from './learning.ts';

const brained = (brain: number) =>
  change(strider, (d) => {
    d.organs.brain = brain;
  });

test('a bigger brain learns faster', () => {
  expect(learningRate(brained(90), 'adult', tuning)).toBeGreaterThan(
    learningRate(brained(10), 'adult', tuning),
  );
});

test('babies and the young learn faster than adults', () => {
  for (const stage of ['baby', 'young'] as const)
    expect(learningRate(strider, stage, tuning)).toBeGreaterThan(
      learningRate(strider, 'adult', tuning),
    );
});

test('worked out by hand: a half-size brain, and twice as fast while young', () => {
  const simple: LearningTuning = {
    learning: { leastLearning: 0.5, brainLearning: 2, youngLearning: 2 },
  };
  expect(learningRate(brained(50), 'adult', simple)).toBeCloseTo(1.5, 5);
  expect(learningRate(brained(50), 'young', simple)).toBeCloseTo(3, 5);
  expect(learningRate(brained(50), 'elder', simple)).toBeCloseTo(1.5, 5);
});
