import type { Vector3 } from 'three/webgpu';
import type { Quality } from '../view/settings.ts';
import type { Detail } from './fineness.ts';

/**
 * So many of the nearest bodies are drawn this fine, if they are within so many metres. All others are the simplest.
 * From further away, on a sharp screen, a body looks the same with fewer corners.
 */
const FINE: Record<Quality, { detail: Detail; most: number; within: number }[]> = {
  high: [
    { detail: 'high', most: 2, within: 7 },
    { detail: 'low', most: 4, within: 14 },
  ],
  low: [{ detail: 'low', most: 2, within: 12 }],
};
/** Those distances are for a body that reaches this far, in metres. One twice as large looks as large from twice as far. */
const USUAL_REACH = 2.4;
/** A body keeps its detail until another is clearly nearer, or two side by side would change all the time. */
const KEEPS = 0.85;
/** The finer it is drawn, the more often that counts, so that each detail is kept beside the next. */
const KEPT: Record<Detail, number> = { far: 1, low: KEEPS, high: KEEPS ** 2 };

interface InCrowd {
  moving?: { at: Vector3; reach: number } | undefined;
  detail?: Detail;
  isPlayer?: boolean | undefined;
}

/**
 * How fine to draw each of these: players first, and then from the one that looks largest to the smallest. However many
 * there are, the cost stays bounded.
 */
export function detailsFor<B extends InCrowd>(
  bodies: readonly B[],
  sight: { farTo(at: Vector3): number },
  quality: Quality,
): [B, Detail][] {
  const steps = FINE[quality];
  const farness = ({ moving, detail }: B) =>
    moving ? ((sight.farTo(moving.at) * USUAL_REACH) / moving.reach) * KEPT[detail ?? 'far'] : 0;
  const inTurn = bodies
    .map((body) => ({ body, far: farness(body) }))
    .sort((a, b) => Number(!!b.body.isPlayer) - Number(!!a.body.isPlayer) || a.far - b.far);
  const left = steps.map(({ most }) => most);
  return inTurn.map(({ body, far }) => {
    const step = steps.findIndex(({ within }, i) => far <= within && (left[i] ?? 0) > 0);
    if (step >= 0) left[step] = (left[step] ?? 0) - 1;
    return [body, steps[step]?.detail ?? 'far'];
  });
}
