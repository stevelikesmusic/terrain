import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

/** One kind of animal. A new kind is one more of these, and a group of numbers in the tuning file. */
export interface Kind {
  design: Design;
  /** The middle of the ground where they live. How far it reaches is in the tuning file. */
  home: { x: number; z: number };
  /** The group in the tuning file that says how many they are and how they behave. */
  temper: 'grazers';
}
export type Temper = Tuning['animals'] & Tuning[Kind['temper']];

const plain = { mirrored: false, hardness: 30 };
const segment = (length: number, width: number, bend: number) => ({
  ...{ length, width, bend },
  depth: 100,
  hardness: 30,
});

/** Slim and long-legged, with its head held high on a long neck. */
const grazer: Design = {
  ...starter,
  spine: [
    segment(170, 300, 0),
    segment(180, 350, 0),
    segment(180, 340, 0),
    segment(150, 290, 12),
    segment(150, 190, 34),
    segment(150, 150, 14),
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { ...plain, id: 1, type: 'head', style: 'long', on: 'spine', along: 100, around: 0, length: 270, width: 190 },
    { ...plain, id: 2, type: 'mouth', style: 'snout', on: 1, along: 90, around: 180, length: 80, width: 90 },
    { ...plain, id: 3, type: 'eye', style: 'round', on: 1, along: 45, around: 62, mirrored: true, length: 75, width: 75 },
    { ...plain, id: 4, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, length: 220, width: 110 },
    { ...plain, id: 5, type: 'leg', style: 'plain', on: 'spine', along: 12, around: 112, mirrored: true, length: 640, width: 100, knee: 45 },
    { ...plain, id: 6, type: 'leg', style: 'plain', on: 'spine', along: 58, around: 112, mirrored: true, length: 640, width: 100, knee: 45 },
    { ...plain, id: 7, type: 'foot', style: 'hoof', on: 5, along: 100, around: 0, length: 110, width: 90 },
    { ...plain, id: 8, type: 'foot', style: 'hoof', on: 6, along: 100, around: 0, length: 110, width: 90 },
  ],
  organs: { heart: 40, lungs: 40, gills: 0, brain: 30, stomach: 50, diet: 'herbivore' },
  color: {
    base: '#8a5a34',
    belly: '#ead9bd',
    accent: '#ead9bd',
    pattern: 'plain',
    patternSize: 40,
  },
};

/** The meadow by the river, straight ahead of where new players start. */
export const kinds: Kind[] = [{ design: grazer, home: { x: 8, z: 34 }, temper: 'grazers' }];
