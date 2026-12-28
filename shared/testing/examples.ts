import type { Design, Part } from '../design/format.ts';

const face = (head: number, eyeSize: number): Part[] => [
  // biome-ignore format: one part per line reads as a table
  { id: 11, type: 'mouth', style: 'snout', on: head, along: 90, around: 180, mirrored: false, length: 90, width: 80, hardness: 20 },
  // biome-ignore format: one part per line reads as a table
  { id: 12, type: 'teeth', style: 'pointed', on: 11, along: 50, around: 0, mirrored: false, length: 12, width: 8, hardness: 80, sharpness: 50 },
  // biome-ignore format: one part per line reads as a table
  { id: 13, type: 'eye', style: 'round', on: head, along: 55, around: 60, mirrored: true, length: eyeSize, width: eyeSize, hardness: 0 },
];

/** Two legs: a long-necked runner with a tail to balance it. */
export const strider: Design = {
  version: 1,
  spine: [
    { length: 160, width: 300, depth: 100, bend: 0, hardness: 30 },
    { length: 180, width: 320, depth: 100, bend: 10, hardness: 30 },
    { length: 170, width: 280, depth: 100, bend: 10, hardness: 30 },
    { length: 200, width: 150, depth: 100, bend: 40, hardness: 30 },
    { length: 200, width: 130, depth: 100, bend: 20, hardness: 30 },
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { id: 1, type: 'head', style: 'long', on: 'spine', along: 100, around: 0, mirrored: false, length: 230, width: 180, hardness: 40 },
    ...face(1, 60),
    { id: 2, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, mirrored: false, length: 900, width: 190, hardness: 20 },
    { id: 3, type: 'leg', style: 'plain', on: 'spine', along: 12, around: 110, mirrored: true, length: 720, width: 150, hardness: 40, knee: 45 },
    { id: 4, type: 'foot', style: 'toes', on: 3, along: 100, around: 0, mirrored: false, length: 150, width: 120, hardness: 40 },
    { id: 5, type: 'claws', style: 'curved', on: 4, along: 100, around: 0, mirrored: false, length: 25, width: 12, hardness: 80, sharpness: 60 },
  ],
  covering: { type: 'scales', thickness: 30 },
  blood: 'warm',
  organs: { heart: 60, lungs: 55, gills: 0, brain: 40, stomach: 45, diet: 'omnivore' },
  color: {
    base: '#2457a6',
    belly: '#c9d6e8',
    accent: '#f0c34a',
    pattern: 'spots',
    patternSize: 40,
  },
};

/** Six legs: low, slow and well fed on fallen leaves. */
export const trundler: Design = {
  version: 1,
  spine: [
    { length: 240, width: 360, depth: 100, bend: 0, hardness: 60 },
    { length: 140, width: 150, depth: 100, bend: 0, hardness: 40 },
    { length: 200, width: 240, depth: 100, bend: 0, hardness: 50 },
    { length: 120, width: 160, depth: 100, bend: 15, hardness: 40 },
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { id: 1, type: 'head', style: 'round', on: 'spine', along: 100, around: 0, mirrored: false, length: 200, width: 190, hardness: 50 },
    ...face(1, 70),
    { id: 2, type: 'ear', style: 'round', on: 1, along: 30, around: 45, mirrored: true, length: 120, width: 60, hardness: 10 },
    { id: 3, type: 'horn', style: 'curved', on: 1, along: 40, around: 0, mirrored: false, length: 60, width: 30, hardness: 70, sharpness: 20 },
    { id: 4, type: 'leg', style: 'plain', on: 'spine', along: 20, around: 100, mirrored: true, length: 420, width: 70, hardness: 60, knee: 50 },
    { id: 5, type: 'leg', style: 'plain', on: 'spine', along: 50, around: 100, mirrored: true, length: 420, width: 70, hardness: 60, knee: 50 },
    { id: 6, type: 'leg', style: 'plain', on: 'spine', along: 78, around: 100, mirrored: true, length: 420, width: 70, hardness: 60, knee: 50 },
    { id: 7, type: 'foot', style: 'paw', on: 4, along: 100, around: 0, mirrored: false, length: 70, width: 60, hardness: 60 },
    { id: 8, type: 'foot', style: 'paw', on: 5, along: 100, around: 0, mirrored: false, length: 70, width: 60, hardness: 60 },
    { id: 9, type: 'foot', style: 'paw', on: 6, along: 100, around: 0, mirrored: false, length: 70, width: 60, hardness: 60 },
  ],
  covering: { type: 'skin', thickness: 50 },
  blood: 'cold',
  organs: { heart: 35, lungs: 40, gills: 0, brain: 30, stomach: 70, diet: 'detritivore' },
  color: {
    base: '#1f6b5c',
    belly: '#cfd8a8',
    accent: '#e8813a',
    pattern: 'spots',
    patternSize: 40,
  },
};

/** No legs: a long swimmer that breathes in water and on land. */
export const ribbon: Design = {
  version: 1,
  spine: [
    ...Array.from({ length: 8 }, () => ({
      length: 200,
      width: 220,
      depth: 100,
      bend: 0,
      hardness: 30,
    })),
    { length: 180, width: 200, depth: 100, bend: 15, hardness: 30 },
    { length: 160, width: 180, depth: 100, bend: 20, hardness: 30 },
  ],
  // biome-ignore format: one part per line reads as a table
  parts: [
    { id: 1, type: 'head', style: 'round', on: 'spine', along: 100, around: 0, mirrored: false, length: 200, width: 190, hardness: 30 },
    ...face(1, 60),
    { id: 2, type: 'tail', style: 'tapered', on: 'spine', along: 0, around: 0, mirrored: false, length: 1600, width: 215, hardness: 15 },
    { id: 3, type: 'fin', style: 'smooth', on: 2, along: 95, around: 0, mirrored: false, length: 200, width: 150, hardness: 5 },
  ],
  covering: { type: 'scales', thickness: 20 },
  blood: 'cold',
  organs: { heart: 35, lungs: 30, gills: 40, brain: 25, stomach: 50, diet: 'piscivore' },
  color: {
    base: '#3a2f63',
    belly: '#e0c48a',
    accent: '#f2efe2',
    pattern: 'bands',
    patternSize: 40,
  },
};
