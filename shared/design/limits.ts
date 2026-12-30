import type { Organs, PartType, Segment } from './format.ts';

/**
 * Limits that keep a body buildable. They belong to the format, not to tuning, so that changing the balance of the
 * game can never make a saved creature invalid. Players have saved creatures, so making one of these tighter needs a new
 * format version and a migration. 3,000 random bodies were tried first: all could stand, be drawn and have their traits
 * worked out, and the longest took 4,715 characters.
 */
export interface Range {
  min: number;
  max: number;
}

const range = (min: number, max: number): Range => ({ min, max });
export const PERCENT = range(0, 100);

/** The longest text that is even looked at. A design with every part allowed takes less than half of it. */
export const MOST_SAVED_CHARACTERS = 16_384;

export const SEGMENT: Record<keyof Segment, Range> = {
  length: range(40, 600),
  width: range(60, 900),
  depth: range(60, 150),
  bend: range(-45, 45),
  hardness: PERCENT,
};
export const SPINE_SEGMENTS = range(2, 12);
export const SPINE_LENGTH = range(250, 4000);
/** Wider steps than this stretch the skin. */
export const MOST_WIDTH_STEP = 2.5;
/** A segment wider than this many times its length folds badly when it bends further than `MOST_THICK_BEND`. */
export const THICK_SEGMENT = 1.5;
export const MOST_THICK_BEND = 15;

export const ORGANS: Record<Exclude<keyof Organs, 'diet'>, Range> = {
  heart: range(5, 100),
  lungs: PERCENT,
  gills: PERCENT,
  brain: range(5, 100),
  stomach: range(5, 100),
};
/** Lungs or gills must be at least this big. */
export const LEAST_BREATH = 10;

export const MOST_PARTS = 32;
export const PART_ID = range(1, 9999);
export const AROUND = range(-179, 180);
/** A mirrored part sits on the right, clear of the middle line, and its twin on the left. */
export const AROUND_MIRRORED = range(1, 179);
export const AROUND_LEG = range(60, 150);
export const KNEE = range(30, 70);
/** A leg thicker than its length divided by this folds badly at the knee. */
export const LEG_SLIMNESS = 3;
/**
 * How far apart pairs of legs sit along the spine, so that they have room to step: whichever is furthest of these
 * percentages of their two widths, of the shorter leg's length, and of the length of their two feet.
 */
export const LEG_SPACING = { widths: 60, shorterLeg: 15, feet: 20 };

interface PartLimits {
  /** What it may be attached to. No type can lead back to itself, so parts can never form a loop. */
  on: readonly ('spine' | PartType)[];
  length: Range;
  width: Range;
  /** The most on one body, twins included. */
  most: number;
  /** At most one on each parent. */
  single?: true;
  /** Left out when it may have one or not. */
  twin?: 'always' | 'never';
}

export const PARTS: Record<PartType, PartLimits> = {
  head: { on: ['spine'], length: range(80, 600), width: range(60, 500), most: 1, twin: 'never' },
  tail: { on: ['spine'], length: range(100, 2500), width: range(30, 500), most: 1, twin: 'never' },
  leg: { on: ['spine'], length: range(100, 1500), width: range(30, 350), most: 8, twin: 'always' },
  foot: {
    on: ['leg'],
    length: range(30, 400),
    width: range(30, 400),
    most: 8,
    single: true,
    twin: 'never',
  },
  fin: {
    on: ['spine', 'tail', 'leg'],
    length: range(40, 900),
    width: range(30, 700),
    most: 8,
  },
  mouth: { on: ['head'], length: range(20, 400), width: range(20, 400), most: 1, twin: 'never' },
  teeth: { on: ['mouth'], length: range(3, 80), width: range(3, 60), most: 1, twin: 'never' },
  eye: { on: ['head'], length: range(10, 150), width: range(10, 150), most: 6 },
  ear: { on: ['head'], length: range(20, 500), width: range(10, 300), most: 4 },
  horn: {
    on: ['head', 'spine'],
    length: range(20, 700),
    width: range(10, 200),
    most: 12,
  },
  claws: {
    on: ['foot'],
    length: range(5, 150),
    width: range(3, 50),
    most: 8,
    single: true,
    twin: 'never',
  },
};
export const NEEDED = ['head', 'mouth', 'eye'] as const satisfies PartType[];
