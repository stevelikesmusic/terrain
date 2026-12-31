import type { Going } from './going.ts';
import { clamp, wrap } from './numbers.ts';
import type { Turn } from './posing.ts';

/** What a creature does with its head. With neither, it looks around by itself. */
export interface Mind {
  eats?: boolean | undefined;
  /** Where what it eats is, so high above the ground there. Without it, it eats or drinks at the ground. */
  /** Leaves stay where they are, where fruit that is too high for its mouth drops. */
  food?: { x: number; z: number; up: number; stays?: boolean } | undefined;
  /** It is worn out, from thirst for one, and lets its head and tail hang. */
  droops?: boolean | undefined;
  /** Where the one stands that it looks at. */
  watches?: { x: number; z: number } | undefined;
}

/** It looks at about the middle of someone, this high above the ground, in metres. */
const LOOKS_AT = 0.5;
const MOST_UP = 0.6;

/** How the head turns to look at this place from eyes this high. */
export function turnTo(
  { x, z }: { x: number; z: number },
  going: Going,
  eyes: number,
  groundAt: (x: number, z: number) => { height: number },
): Turn {
  const [east, south] = [x - going.x, z - going.z];
  const up = groundAt(x, z).height + LOOKS_AT - groundAt(going.x, going.z).height - eyes;
  const pitch = Math.atan2(up, Math.hypot(east, south));
  return {
    yaw: wrap(Math.atan2(east, south) - going.yaw),
    pitch: clamp(pitch, -MOST_UP, MOST_UP),
  };
}
