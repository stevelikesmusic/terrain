import type { Design, Segment } from '@terrain/shared/design/format.ts';

const segment = (width: number, bend: number): Segment => ({
  length: 125,
  width,
  depth: 96,
  bend,
  hardness: 30,
});
const plain = { mirrored: false, hardness: 30 };
const legs = { ...plain, type: 'leg', style: 'plain', on: 'spine', mirrored: true } as const;
const foot = { ...plain, type: 'foot', style: 'paw', along: 100, around: 0 } as const;

/** The friendly creature that every player starts from: round, on four sturdy legs, with big eyes. */
export const starter: Design = {
  version: 1,
  // Many short segments, so that one spot can get fat or thin without the whole body following.
  spine: [
    segment(330, 0),
    segment(390, 0),
    segment(420, 0),
    segment(420, 0),
    segment(400, 2),
    segment(360, 8),
    segment(300, 14),
    segment(250, 14),
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { ...plain, id: 1, type: 'head', style: 'round', on: 'spine', along: 100, around: 0, length: 330, width: 330 },
    { ...plain, id: 2, type: 'mouth', style: 'snout', on: 1, along: 90, around: 180, length: 90, width: 150 },
    { ...plain, id: 3, type: 'eye', style: 'round', on: 1, along: 62, around: 52, mirrored: true, length: 110, width: 110 },
    { ...plain, id: 4, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, length: 420, width: 170 },
    { ...legs, id: 5, along: 17, around: 108, length: 430, width: 135, knee: 50 },
    { ...legs, id: 6, along: 74, around: 108, length: 430, width: 135, knee: 50 },
    { ...foot, id: 7, on: 5, length: 170, width: 150 },
    { ...foot, id: 8, on: 6, length: 170, width: 150 },
  ],
  covering: { type: 'skin', thickness: 30 },
  blood: 'warm',
  organs: { heart: 50, lungs: 50, gills: 0, brain: 40, stomach: 50, diet: 'omnivore' },
  color: {
    base: '#f2a03d',
    belly: '#fbe0bd',
    accent: '#f2a03d',
    pattern: 'plain',
    patternSize: 40,
  },
};
