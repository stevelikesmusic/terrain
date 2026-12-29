import { expect, test } from 'vitest';
import { loadDesign, saveDesign } from './save.ts';
import { starter } from './starter.ts';

// Creatures as they are in saved games, written out here so that nothing in the code can change them. If one of these
// stops loading, a child has lost a creature: the format needs a new version and a migration, not a new text here.
const FACE =
  '{"id":2,"type":"mouth","style":"snout","on":1,"along":90,"around":180,"mirrored":false,"length":90,"width":220,"hardness":30},{"id":3,"type":"eye","style":"round","on":1,"along":62,"around":52,"mirrored":true,"length":130,"width":130,"hardness":30}';
const REST =
  '"covering":{"type":"skin","thickness":30},"blood":"warm","organs":{"heart":50,"lungs":50,"gills":0,"brain":40,"stomach":50,"diet":"omnivore"},"color":{"base":"#3f7fd6","belly":"#bcd2f1","accent":"#3f7fd6","pattern":"plain","patternSize":40}';
const segment = (length: number, width: number, bend = 0) =>
  `{"length":${length},"width":${width},"depth":96,"bend":${bend},"hardness":30}`;
const spine = (...segments: string[]) => `"spine":[${segments.join(',')}]`;
const head = (size: number, width = size) =>
  `{"id":1,"type":"head","style":"round","on":"spine","along":100,"around":0,"mirrored":false,"length":${size},"width":${width},"hardness":30}`;
const leg = (id: number, along: number, length: number, width: number) =>
  `{"id":${id},"type":"leg","style":"plain","on":"spine","along":${along},"around":108,"mirrored":true,"length":${length},"width":${width},"hardness":30,"knee":50},{"id":${id + 10},"type":"foot","style":"paw","on":${id},"along":100,"around":0,"mirrored":false,"length":180,"width":160,"hardness":30}`;

test.each([
  [
    'the longest, with the widest and thinnest spots',
    `{"version":1,${spine(segment(500, 900), segment(500, 900), segment(500, 360), segment(500, 144), segment(500, 60), segment(500, 60), segment(500, 60), segment(500, 60))},"parts":[${head(360)},${FACE}],${REST}}`,
  ],
  [
    'the shortest, on the shortest legs',
    `{"version":1,${spine(...Array(8).fill(segment(40, 60)))},"parts":[${head(80)},${FACE},${leg(5, 50, 100, 33)}],${REST}}`,
  ],
  [
    'one on the longest legs, as close together and as far apart as they go',
    `{"version":1,${spine(...Array(8).fill(segment(110, 330)))},"parts":[${head(600, 500)},${FACE},${leg(5, 0, 1500, 140)},${leg(6, 26, 1500, 140)},${leg(7, 52, 1500, 140)},${leg(8, 100, 1500, 350)}],${REST}}`,
  ],
])('%s still opens exactly as it was saved', (_, text) => {
  const loaded = loadDesign(text);
  expect(loaded).toMatchObject({ ok: true });
  expect(loaded.ok && saveDesign(loaded.design)).toBe(text);
});

test('the creature that every player starts from can be saved and opened, and has two eyes', () => {
  expect(loadDesign(saveDesign(starter))).toEqual({ ok: true, design: starter });
  expect(starter.parts.find(({ type }) => type === 'eye')).toMatchObject({ mirrored: true });
});
