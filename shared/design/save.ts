import type { Design, Part, PartType } from './format.ts';
import { BLOODS, COVERINGS, DIETS, PATTERNS, STYLES } from './format.ts';
import {
  AROUND,
  KNEE,
  MOST_PARTS,
  MOST_SAVED_CHARACTERS,
  ORGANS,
  PART_ID,
  PARTS,
  PERCENT,
  SEGMENT,
  SPINE_SEGMENTS,
} from './limits.ts';
import {
  hexColor,
  isObject,
  listOf,
  literal,
  objectOf,
  oneOf,
  type Problem,
  type Reader,
  trueOrFalse,
  wholeNumber,
} from './read.ts';
import { brokenRules } from './rules.ts';

export type Loaded = { ok: true; design: Design } | { ok: false; problems: Problem[] };

export function saveDesign(design: Design): string {
  return JSON.stringify(design);
}

/** Reads a saved design, or one sent by a device. Never throws: anything that is not a valid design is refused. */
export function loadDesign(text: string): Loaded {
  if (text.length > MOST_SAVED_CHARACTERS) return refused({ at: '', why: 'too-big' });
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return refused({ at: '', why: 'not-readable' });
  }
  return parseDesign(value);
}

/** Checks a value that has already been read from JSON, such as part of a message whose size was limited. */
export function parseDesign(value: unknown): Loaded {
  // Checked first, because every other complaint about a newer format would be misleading.
  if (isObject(value) && value.version !== 1)
    return refused({ at: 'version', why: 'unknown-version' });
  const problems: Problem[] = [];
  const design = readDesign(value, '', problems);
  if (problems.length === 0) problems.push(...brokenRules(design));
  return problems.length === 0 ? { ok: true, design } : { ok: false, problems };
}

const refused = (problem: Problem): Loaded => ({ ok: false, problems: [problem] });

const readParent: Reader<'spine' | number> = (value, at, problems) =>
  value === 'spine' ? value : wholeNumber(PART_ID)(value, at, problems);

const EXTRAS: { [T in PartType]?: Record<string, Reader<number>> } = {
  leg: { knee: wholeNumber(KNEE) },
  horn: { sharpness: wholeNumber(PERCENT) },
  teeth: { sharpness: wholeNumber(PERCENT) },
  claws: { sharpness: wholeNumber(PERCENT) },
};
const PART_TYPES = Object.keys(STYLES) as PartType[];
const PART_READERS = new Map(PART_TYPES.map((type) => [type, partReader(type)]));

function partReader(type: PartType) {
  return objectOf({
    id: wholeNumber(PART_ID),
    type: literal(type, 'unknown-choice'),
    style: oneOf<string>(STYLES[type]),
    on: readParent,
    along: wholeNumber(PERCENT),
    around: wholeNumber(AROUND),
    mirrored: trueOrFalse,
    length: wholeNumber(PARTS[type].length),
    width: wholeNumber(PARTS[type].width),
    hardness: wholeNumber(PERCENT),
    ...EXTRAS[type],
  }) as Reader<unknown> as Reader<Part>;
}

/** The type decides which fields a part has, so it is read before the rest. */
const readPart: Reader<Part> = (value, at, problems) => {
  const type = isObject(value) ? value.type : undefined;
  const read = PART_READERS.get(type as PartType);
  if (read) return read(value, at, problems);
  problems.push(
    isObject(value) ? { at: `${at}.type`, why: 'unknown-choice' } : { at, why: 'wrong-kind' },
  );
  return undefined as never;
};

const readDesign = objectOf<Design>({
  version: literal(1, 'unknown-version'),
  spine: listOf(
    objectOf({
      length: wholeNumber(SEGMENT.length),
      width: wholeNumber(SEGMENT.width),
      depth: wholeNumber(SEGMENT.depth),
      bend: wholeNumber(SEGMENT.bend),
      hardness: wholeNumber(SEGMENT.hardness),
    }),
    SPINE_SEGMENTS,
  ),
  parts: listOf(readPart, { min: 0, max: MOST_PARTS }),
  covering: objectOf({ type: oneOf(COVERINGS), thickness: wholeNumber(PERCENT) }),
  blood: oneOf(BLOODS),
  organs: objectOf({
    heart: wholeNumber(ORGANS.heart),
    lungs: wholeNumber(ORGANS.lungs),
    gills: wholeNumber(ORGANS.gills),
    brain: wholeNumber(ORGANS.brain),
    stomach: wholeNumber(ORGANS.stomach),
    diet: oneOf(DIETS),
  }),
  color: objectOf({
    base: hexColor,
    belly: hexColor,
    accent: hexColor,
    pattern: oneOf(PATTERNS),
    patternSize: wholeNumber(PERCENT),
  }),
});
