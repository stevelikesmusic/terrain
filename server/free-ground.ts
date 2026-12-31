import { isClearOf } from '@terrain/shared/movement/among-players.ts';
import { type Body, gapBetween } from '@terrain/shared/movement/bodies-apart.ts';
import { NO_SIZE } from '@terrain/shared/movement/body-size.ts';
import { inWater } from '@terrain/shared/movement/in-water.ts';
import { inside, type Pace, type Place } from '@terrain/shared/movement/walk.ts';

/** It looks in rings round the place, this far apart and up to so far away, in metres. */
const RING = 0.5;
const FURTHEST = 15;
/** Whoever is moved gets this much room to the nearest other, in metres. */
const APART = 0.1;

/**
 * Where a creature with this pace starts that was last here: right there when it is in nobody, or else on the nearest
 * ground that is free of these bodies and of trunks. It isn't put in water that carries it unless it was in some. Where
 * nothing is free, it starts there anyway, since whoever keeps pushing gets through.
 */
export function freeGround(place: Place, pace: Pace, others: readonly Body[]): Place {
  if (isClearOf(place, others, pace)) return place;
  const size = pace.size ?? NO_SIZE;
  const isAfloat = (at: Place) =>
    !!pace.swimming && inWater(at, pace.swimming.draughtMetres).deep >= 1;
  const mayFloat = isAfloat(place);
  const isFree = (at: Place) => {
    const within = inside(at, pace);
    if (within.x !== at.x || within.z !== at.z) return false;
    if (!mayFloat && isAfloat(at)) return false;
    return others.every((other) => gapBetween({ ...at, ...size }, other) >= APART);
  };
  for (let far = RING; far <= FURTHEST; far += RING) {
    const many = Math.ceil((2 * Math.PI * far) / RING);
    for (let i = 0; i < many; i++) {
      // To the side first: right in front of someone, they would hide each other.
      const turn = place.heading + Math.PI / 2 + (2 * Math.PI * i) / many;
      const at = { ...place, x: place.x + Math.sin(turn) * far, z: place.z + Math.cos(turn) * far };
      if (isFree(at)) return at;
    }
  }
  return place;
}
