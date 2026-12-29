import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';

export type LegsTuning = Pick<Tuning, 'legs'>;

/** Legs only sit on the spine, so a mirrored one is two and nothing multiplies it further. */
export const legCount = ({ parts }: Design): number =>
  parts.reduce((n, part) => n + (part.type === 'leg' ? (part.mirrored ? 2 : 1) : 0), 0);

/**
 * How far the legs are too tall for the body: their average length beyond what suits its length, as a share of
 * that length. Nothing for legs that suit it, or for none.
 */
export function tallness({ parts, spine }: Design, { legs }: LegsTuning): number {
  const lengths = parts.flatMap((part) => (part.type === 'leg' ? [part.length] : []));
  const usual = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  const body = spine.reduce((sum, s) => sum + s.length, 0);
  return Math.max(0, usual / body - legs.tallFrom);
}
