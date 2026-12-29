import type { Design } from '../design/format.ts';

export type Stance =
  | { carriedBy: 'legs'; legs: number[]; poses: { tilt: number; height: number }[] }
  | { carriedBy: 'belly'; because: 'no leg reaches' | 'no balance' };

export function stanceOf(_design: Design): Stance {
  return { carriedBy: 'legs', legs: [], poses: [] };
}
