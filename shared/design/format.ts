/**
 * A creature design, version 1: everything a player chooses about a body, and nothing worked out from it.
 * Sizes are whole millimetres of the adult creature, angles whole degrees, everything else whole percent, so
 * a design is saved exactly. Pose, gait, weight and traits are worked out elsewhere. Name, age, skills and
 * wounds belong to the creature, not to its design.
 */
export interface Design {
  version: 1;
  /** From the rump to the base of the head, neck included. */
  spine: Segment[];
  parts: Part[];
  covering: { type: (typeof COVERINGS)[number]; thickness: number };
  blood: (typeof BLOODS)[number];
  organs: Organs;
  color: Color;
}

export interface Segment {
  length: number;
  width: number;
  /** Height as a percentage of width. */
  depth: number;
  /** Degrees upward from the direction of the segment before. */
  bend: number;
  hardness: number;
}

export interface Organs {
  heart: number;
  lungs: number;
  gills: number;
  brain: number;
  stomach: number;
  diet: (typeof DIETS)[number];
}

export interface Color {
  /** Lowercase, like #2457a6. */
  base: string;
  belly: string;
  accent: string;
  pattern: (typeof PATTERNS)[number];
  patternSize: number;
}

interface PartBase {
  id: number;
  /** What the part is attached to: the spine, or the id of another part. */
  on: 'spine' | number;
  /** How far along that the part sits: 0 is the rump, or the root of a part. */
  along: number;
  /** Where around it: 0 is the top, 90 the right side, 180 underneath, -90 the left side. */
  around: number;
  /** Also has a twin on the other side. */
  mirrored: boolean;
  length: number;
  width: number;
  hardness: number;
}

/** Settings that only some parts have. */
interface PartExtras {
  /** `knee` is where the main joint sits, as a percentage of the leg's length. */
  leg: { knee: number };
  horn: { sharpness: number };
  teeth: { sharpness: number };
  claws: { sharpness: number };
}

export type PartType = keyof typeof STYLES;
export type PartOf<T extends PartType> = PartBase & {
  type: T;
  style: (typeof STYLES)[T][number];
} & (T extends keyof PartExtras ? PartExtras[T] : unknown);
export type Part = { [T in PartType]: PartOf<T> }[PartType];

export const STYLES = {
  head: ['round', 'long'],
  tail: ['tapered', 'blunt'],
  leg: ['plain'],
  foot: ['paw', 'toes', 'hoof'],
  fin: ['smooth', 'spiny'],
  mouth: ['snout', 'beak'],
  teeth: ['pointed', 'flat'],
  eye: ['round', 'slit'],
  ear: ['round', 'pointed'],
  horn: ['straight', 'curved'],
  claws: ['straight', 'curved'],
} as const;
export const COVERINGS = ['skin', 'fur', 'scales'] as const;
export const BLOODS = ['warm', 'cold'] as const;
export const DIETS = [
  'herbivore',
  'carnivore',
  'omnivore',
  'insectivore',
  'detritivore',
  'piscivore',
] as const;
export const PATTERNS = ['plain', 'spots', 'stripes', 'bands'] as const;
