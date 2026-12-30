import type { Body } from '../movement/bodies-apart.ts';
import { isRealPlace } from '../movement/real-place.ts';
import type { Look, Seen } from './messages.ts';

/**
 * The ground that these creatures take up, by what devices are told about them. The server uses this too, and not what
 * it knows more exactly, so that both work out the same steps. One that is nowhere is in nobody's way.
 */
export function bodiesSeen(looks: readonly Look[], seen: readonly Seen[]): Body[] {
  const sizes = new Map(looks.flatMap(({ ids, size }) => ids.map((id) => [id, size] as const)));
  return seen.flatMap(({ id, ...place }) => {
    const size = sizes.get(id);
    return size && isRealPlace(place) ? { ...place, ...size } : [];
  });
}
