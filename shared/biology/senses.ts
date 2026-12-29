import type { Design, PartType } from '../design/format.ts';
import { PARTS } from '../design/limits.ts';
import type { Tuning } from '../tuning/tuning.ts';

/** How far a creature notices things, in metres. */
export interface Senses {
  sight: number;
  nightSight: number;
  hearing: number;
  scent: number;
}

export type SensesTuning = Pick<Tuning, 'senses'>;

export function sensesOf(design: Design, { senses }: SensesTuning): Senses {
  const eyes = partSizes(design, 'eye');
  const ears = partSizes(design, 'ear');
  const sight = senses.leastSight + senses.eyeSight * several(eyes.total);
  return {
    sight,
    nightSight: sight * (senses.leastNight + (1 - senses.leastNight) * eyes.largest),
    hearing: senses.leastHearing + senses.earHearing * several(ears.total),
    scent: senses.leastScent + senses.snoutScent * partSizes(design, 'mouth').largest,
  };
}

/** Each bit more adds less than the one before. */
const several = (total: number) => total / (total + 1);

/** The longest of a type of part, and all of them added up, each compared with the longest allowed. */
export function partSizes({ parts }: Design, type: PartType) {
  const sizes = parts.flatMap((part) => {
    if (part.type !== type) return [];
    // Eyes, ears and mouths only ever sit on the one head, so a mirrored one is two.
    const size = part.length / PARTS[type].length.max;
    return part.mirrored ? [size, size] : [size];
  });
  return {
    largest: Math.max(0, ...sizes),
    total: sizes.reduce((sum, size) => sum + size, 0),
  };
}
