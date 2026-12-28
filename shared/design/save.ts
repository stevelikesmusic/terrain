import type { Design } from './format.ts';

export type Loaded = { ok: true; design: Design } | { ok: false; problems: Problem[] };

export interface Problem {
  /** Where in the design, such as `parts.3.length`. Empty when it is about the whole design. */
  at: string;
  why: string;
}

export function saveDesign(_design: Design): string {
  throw new Error('not built yet');
}

/** Reads a saved design, or one sent by a device. Never throws: anything that is not a valid design is refused. */
export function loadDesign(_text: string): Loaded {
  throw new Error('not built yet');
}
