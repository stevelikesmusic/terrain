import type { Place } from './walk.ts';

/**
 * Whether this is somewhere at all. A mistake in adding up can lead to a place that is no number, and everything that is
 * worked out from it is no number either, so nobody comes back from there by themselves.
 */
export const isRealPlace = ({ x, z, heading }: Place) => [x, z, heading].every(Number.isFinite);
