import type { Design, Segment } from '@terrain/shared/design/format.ts';

const segment = (width: number, bend: number): Segment => ({
  length: 110,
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
    segment(400, 0),
    segment(440, 0),
    segment(440, 0),
    segment(410, 4),
    segment(350, 13),
    segment(280, 15),
    segment(240, 15),
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { ...plain, id: 1, type: 'head', style: 'round', on: 'spine', along: 100, around: 0, length: 360, width: 360 },
    { ...plain, id: 2, type: 'mouth', style: 'snout', on: 1, along: 90, around: 180, length: 90, width: 220 },
    { ...plain, id: 3, type: 'eye', style: 'round', on: 1, along: 62, around: 52, mirrored: true, length: 130, width: 130 },
    { ...plain, id: 4, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, length: 300, width: 190 },
    { ...legs, id: 5, along: 14, around: 108, length: 420, width: 140, knee: 50 },
    { ...legs, id: 6, along: 63, around: 108, length: 420, width: 140, knee: 50 },
    { ...foot, id: 7, on: 5, length: 180, width: 160 },
    { ...foot, id: 8, on: 6, length: 180, width: 160 },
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
