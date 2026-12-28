import type { Design } from '../../shared/design/format.ts';
import type { Tuning } from '../../shared/tuning/tuning.ts';
import type { Zone } from './zones.ts';

export interface Life {
  /** Minutes lived, up to the length of the test. */
  minutes: number;
  /** What it ran out of, if it died before the end. */
  ranOutOf: 'food' | 'water' | undefined;
  /** Share of its life spent looking for food and water. The rest is free for play. */
  searching: number;
}

export function live(_design: Design, _zone: Zone, _minutes: number, _tuning: Tuning): Life {
  return { minutes: 0, ranOutOf: undefined, searching: 0 };
}
