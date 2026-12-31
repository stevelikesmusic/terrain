/*
 * The low branch that many trees have, with a bunch of leaves at its end that a tall creature reaches.
 */
import type { BrowseSpot } from './browse.ts';

export interface Bough extends BrowseSpot {
  /** Which way it grows from its trunk, one metre long over the ground. */
  way: { x: number; z: number };
}

/** The low branch of the tree with this number, if it has one. */
export function boughOf(_tree: number): Bough | undefined {
  return undefined;
}

/** Every low branch in the valley. */
export function boughs(): readonly Bough[] {
  return [];
}
