import type { Design } from '@terrain/shared/design/format.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { grazer } from './designs/grazer.ts';
import { peeper } from './designs/peeper.ts';
import { plodder } from './designs/plodder.ts';

/** One kind of animal. A new kind is one more of these, and a group of numbers in the tuning file. */
export interface Kind {
  design: Design;
  /** The middle of the ground where they live. How far it reaches is in the tuning file. */
  home: { x: number; z: number };
  /** The group in the tuning file that says how many they are and how they behave. */
  temper: 'grazers' | 'plodders' | 'peepers';
}
export type Temper = Tuning['animals'] & Tuning[Kind['temper']];

export function temperOf({ animals, ...tuning }: Tuning, { temper }: Kind): Temper {
  const own = tuning[temper];
  // Bigger bodies need more room, from middle to middle.
  const { apartMetres, asideMetres } = animals;
  const { roomMetres: more } = own;
  return {
    ...animals,
    ...own,
    apartMetres: apartMetres + more,
    asideMetres: asideMetres + more,
  };
}

export const kinds: Kind[] = [
  /** Shy and quick, in the meadow by the river, straight ahead of where new players start. */
  { design: grazer, home: { x: 8, z: 34 }, temper: 'grazers' },
  /** Slow and calm, further on in the same meadow, where they can be seen from afar. */
  { design: plodder, home: { x: 12, z: 70 }, temper: 'plodders' },
  /** Curious, where the path goes from the meadow into the forest. */
  { design: peeper, home: { x: -18, z: 28 }, temper: 'peepers' },
];
