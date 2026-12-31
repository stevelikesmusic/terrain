import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { plain, segment } from './pieces.ts';

/** Big and heavy, with a broad back, thick legs and a long head that it carries low. */
export const plodder: Design = {
  ...starter,
  spine: [
    segment(200, 470, 0),
    segment(220, 600, 0),
    segment(220, 640, 0),
    segment(220, 650, 0),
    segment(210, 580, -3),
    segment(170, 430, -4),
    segment(130, 350, 0),
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { ...plain, id: 1, type: 'head', style: 'long', on: 'spine', along: 100, around: 0, length: 380, width: 320 },
    { ...plain, id: 2, type: 'mouth', style: 'snout', on: 1, along: 90, around: 180, length: 120, width: 240 },
    { ...plain, id: 3, type: 'eye', style: 'round', on: 1, along: 45, around: 58, mirrored: true, length: 90, width: 90 },
    { ...plain, id: 4, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, length: 420, width: 150 },
    { ...plain, id: 5, type: 'leg', style: 'plain', on: 'spine', along: 13, around: 115, mirrored: true, length: 520, width: 165, knee: 50 },
    { ...plain, id: 6, type: 'leg', style: 'plain', on: 'spine', along: 66, around: 115, mirrored: true, length: 520, width: 165, knee: 50 },
    { ...plain, id: 7, type: 'foot', style: 'hoof', on: 5, along: 100, around: 0, length: 190, width: 180 },
    { ...plain, id: 8, type: 'foot', style: 'hoof', on: 6, along: 100, around: 0, length: 190, width: 180 },
  ],
  organs: { heart: 38, lungs: 38, gills: 0, brain: 12, stomach: 55, diet: 'herbivore' },
  color: {
    base: '#5f7488',
    belly: '#c3ced4',
    accent: '#3d5a63',
    pattern: 'spots',
    patternSize: 70,
  },
};
