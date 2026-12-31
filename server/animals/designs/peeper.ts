import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { plain, segment } from './pieces.ts';

/** Knee-high and round, with big eyes and a thick tail. */
export const peeper: Design = {
  ...starter,
  spine: [
    segment(85, 190, 0),
    segment(90, 240, 0),
    segment(90, 230, 6),
    segment(110, 170, 15),
    segment(100, 150, 20),
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { ...plain, id: 1, type: 'head', style: 'round', on: 'spine', along: 100, around: 0, length: 230, width: 230 },
    { ...plain, id: 2, type: 'mouth', style: 'snout', on: 1, along: 90, around: 180, length: 50, width: 90 },
    { ...plain, id: 3, type: 'eye', style: 'round', on: 1, along: 60, around: 54, mirrored: true, length: 110, width: 110 },
    { ...plain, id: 4, type: 'tail', style: 'blunt', on: 'spine', along: 0, around: 0, length: 420, width: 110 },
    { ...plain, id: 5, type: 'leg', style: 'plain', on: 'spine', along: 14, around: 112, mirrored: true, length: 210, width: 70, knee: 50 },
    { ...plain, id: 6, type: 'leg', style: 'plain', on: 'spine', along: 64, around: 112, mirrored: true, length: 210, width: 70, knee: 50 },
    { ...plain, id: 7, type: 'foot', style: 'paw', on: 5, along: 100, around: 0, length: 90, width: 80 },
    { ...plain, id: 8, type: 'foot', style: 'paw', on: 6, along: 100, around: 0, length: 90, width: 80 },
  ],
  organs: { heart: 35, lungs: 35, gills: 0, brain: 40, stomach: 35, diet: 'herbivore' },
  color: {
    base: '#c4553d',
    belly: '#ffe3c2',
    accent: '#ffc56b',
    pattern: 'stripes',
    patternSize: 30,
  },
};
