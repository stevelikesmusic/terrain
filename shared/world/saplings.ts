import type { theValley } from './valley.ts';

export interface Sapling {
  x: number;
  z: number;
  size: number;
  turn: number;
  shape: 0 | 1;
  radius: number;
}

/** Not grown yet: only the tests' shape of what is to come. */
export function saplingsOf(_valley: ReturnType<typeof theValley>): Sapling[] {
  return [];
}
