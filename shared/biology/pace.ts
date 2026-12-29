import type { Design } from '../design/format.ts';
import type { Pace } from '../movement/walk.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { BodyTuning } from './body.ts';

export type PaceTuning = BodyTuning & Pick<Tuning, 'movement'>;

export function paceOf(_design: Design, { movement }: PaceTuning): Pace {
  return movement;
}
