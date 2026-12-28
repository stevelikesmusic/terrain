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
  const eyes = found(design, 'eye');
  const ears = found(design, 'ear');
  const sight = senses.leastSight + senses.eyeSight * eyes.size * several(eyes.count);
  return {
    sight,
    nightSight: sight * (senses.leastNight + (1 - senses.leastNight) * eyes.size),
    hearing: senses.leastHearing + senses.earHearing * ears.size * several(ears.count),
    scent: senses.leastScent + senses.snoutScent * found(design, 'mouth').size,
  };
}

/** Each one more adds less than the one before. */
const several = (count: number) => count / (count + 1);

/** How many there are of a part, and the longest compared with the longest allowed. */
function found({ parts }: Design, type: PartType) {
  const these = parts.filter((part) => part.type === type);
  return {
    // Eyes, ears and mouths only ever sit on the one head, so a mirrored one is two.
    count: these.reduce((total, part) => total + (part.mirrored ? 2 : 1), 0),
    size: Math.max(0, ...these.map((part) => part.length)) / PARTS[type].length.max,
  };
}
