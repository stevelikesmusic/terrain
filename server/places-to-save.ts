import { isRealPlace } from '@terrain/shared/movement/real-place.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';

/**
 * The places that can be saved, by player. All are saved together or not at all, so one that is nowhere would keep
 * everyone's from being saved. That player keeps the place that was saved last.
 */
export function placesToSave(
  players: Iterable<readonly [player: string, place: Place | undefined]>,
  onLost: () => void,
): Map<string, Place> {
  const places = new Map<string, Place>();
  for (const [player, place] of players) {
    if (!place) continue;
    if (isRealPlace(place)) places.set(player, place);
    else onLost();
  }
  return places;
}
