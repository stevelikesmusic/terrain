import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { Stage } from './age.ts';

export type LearningTuning = Pick<Tuning, 'learning'>;

/** How fast skills grow with practice. A bigger brain learns faster, and so do the young. */
export function learningRate(
  { organs }: Design,
  stage: Stage,
  { learning }: LearningTuning,
): number {
  const brain = learning.leastLearning + (learning.brainLearning * organs.brain) / 100;
  const isYoung = stage === 'baby' || stage === 'young';
  return brain * (isYoung ? learning.youngLearning : 1);
}
