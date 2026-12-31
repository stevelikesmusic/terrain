import type { Design } from '@terrain/shared/design/format.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import { plain, segment } from './pieces.ts';

/** Slim and long-legged, with its head held high on a long neck. */
export const grazer: Design = {
  ...starter,
  spine: [
    segment(150, 320, 0),
    segment(170, 400, 0),
    segment(170, 410, 0),
    segment(150, 360, 8),
    segment(165, 240, 36),
    segment(150, 180, 16),
    segment(130, 170, 0),
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { ...plain, id: 1, type: 'head', style: 'long', on: 'spine', along: 100, around: 0, length: 300, width: 250 },
    { ...plain, id: 2, type: 'mouth', style: 'snout', on: 1, along: 90, around: 180, length: 80, width: 120 },
    { ...plain, id: 3, type: 'eye', style: 'round', on: 1, along: 48, around: 58, mirrored: true, length: 110, width: 110 },
    { ...plain, id: 4, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, length: 180, width: 150 },
    { ...plain, id: 5, type: 'leg', style: 'plain', on: 'spine', along: 12, around: 112, mirrored: true, length: 600, width: 120, knee: 45 },
    { ...plain, id: 6, type: 'leg', style: 'plain', on: 'spine', along: 52, around: 112, mirrored: true, length: 600, width: 120, knee: 45 },
    { ...plain, id: 7, type: 'foot', style: 'hoof', on: 5, along: 100, around: 0, length: 130, width: 110 },
    { ...plain, id: 8, type: 'foot', style: 'hoof', on: 6, along: 100, around: 0, length: 130, width: 110 },
  ],
  organs: { heart: 40, lungs: 40, gills: 0, brain: 30, stomach: 50, diet: 'herbivore' },
  color: {
    base: '#cf9a5e',
    belly: '#fbf0dc',
    accent: '#fbf0dc',
    pattern: 'spots',
    patternSize: 15,
  },
};
