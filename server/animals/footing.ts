import { inside, type Pace } from '@terrain/shared/movement/walk.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { apart, type Spot } from './animal.ts';

/** Where an animal may put its feet. */
export interface Footing {
  /** On dry ground, inside the valley and out of everything that stops a creature. */
  isFirm(spot: Spot): boolean;
  /** Whether all of the straight way there is dry. It can go round what is in between. */
  isDryTo(from: Spot, to: Spot): boolean;
}

/** Metres between the places that are looked at along a way. */
const LOOKS_EVERY = 0.5;
/** Its feet are this far from its middle, and they stay dry too. */
const FEET = 0.6;
const ROUND = [
  { x: 0, z: 0 },
  { x: FEET, z: 0 },
  { x: -FEET, z: 0 },
  { x: 0, z: FEET },
  { x: 0, z: -FEET },
];

export function footingFor(pace: Pace): Footing {
  const valley = theValley();
  const isDry = ({ x, z }: Spot) =>
    ROUND.every((foot) => valley.waterAt(x + foot.x, z + foot.z) === undefined);
  return {
    isFirm(spot) {
      const held = inside({ ...spot, heading: 0 }, pace);
      return held.x === spot.x && held.z === spot.z && isDry(spot);
    },
    isDryTo(from, to) {
      const pieces = Math.ceil(apart(from, to) / LOOKS_EVERY);
      return Array.from({ length: pieces }, (_, i) => (i + 1) / pieces).every((share) =>
        isDry({ x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share }),
      );
    },
  };
}
