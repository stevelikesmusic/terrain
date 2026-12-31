/** A thing counts this far round the way a creature faces, in radians to each side: a third of a turn in all. */
const ASIDE = Math.PI / 3;

/** Whether what lies this far off, this way, is in front of a creature that faces `heading`. */
export function isAhead(heading: number, dx: number, dz: number, distance: number): boolean {
  // Sines are fine here: the server's answer is the one that counts.
  // Stryker disable next-line EqualityOperator: nothing is exactly on the edge of what counts as in front
  return dx * Math.sin(heading) + dz * Math.cos(heading) >= distance * Math.cos(ASIDE);
}
