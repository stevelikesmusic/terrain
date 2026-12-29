import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';

export function strideMetres(_design: Design, _tuning: Pick<Tuning, 'stride'>): number {
  return Number.NaN;
}
