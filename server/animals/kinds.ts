import type { Design } from '@terrain/shared/design/format.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { grazer } from './designs/grazer.ts';

/** One kind of animal. A new kind is one more of these, and a group of numbers in the tuning file. */
export interface Kind {
  design: Design;
  /** The middle of the ground where they live. How far it reaches is in the tuning file. */
  home: { x: number; z: number };
  /** The group in the tuning file that says how many they are and how they behave. */
  temper: 'grazers';
}
export type Temper = Tuning['animals'] & Tuning[Kind['temper']];

/** The meadow by the river, straight ahead of where new players start. */
export const kinds: Kind[] = [{ design: grazer, home: { x: 8, z: 34 }, temper: 'grazers' }];
