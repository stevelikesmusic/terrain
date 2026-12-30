import type { Vector3 } from 'three/webgpu';
import type { Quality } from '../view/settings.ts';
import type { Detail } from './fineness.ts';

/** So many of the nearest bodies are drawn this fine, if they are within so many metres. All others are the simplest. */
const FINE: Record<Quality, { detail: Detail; most: number; within: number }[]> = {
  high: [
    { detail: 'high', most: 2, within: 14 },
    { detail: 'low', most: 4, within: 30 },
  ],
  low: [{ detail: 'low', most: 2, within: 14 }],
};
/** A body keeps its detail until another is clearly nearer, or two side by side would change all the time. */
const KEEPS = 0.85;

interface InCrowd {
  moving?: { at: Vector3 } | undefined;
  detail?: Detail;
}

/** How fine to draw each of these, from the nearest to the furthest. However many there are, the cost stays bounded. */
export function detailsFor<B extends InCrowd>(
  bodies: readonly B[],
  sight: { farTo(at: Vector3): number },
  quality: Quality,
): [B, Detail][] {
  const steps = FINE[quality];
  const farness = ({ moving, detail }: B) =>
    moving ? sight.farTo(moving.at) * (detail && detail !== 'far' ? KEEPS : 1) : 0;
  const near = bodies.map((body) => ({ body, far: farness(body) })).sort((a, b) => a.far - b.far);
  let [step, used] = [0, 0];
  return near.map(({ body, far }) => {
    while (steps[step] && (far > (steps[step]?.within ?? 0) || used >= (steps[step]?.most ?? 0))) {
      step++;
      used = 0;
    }
    used++;
    return [body, steps[step]?.detail ?? 'far'];
  });
}
