interface RandomRuns {
  numRuns: number;
  seed?: number;
  endOnFailure?: boolean;
}

/**
 * How many random cases a fast-check test tries: `fc.assert(property, randomRuns(2000))`.
 * Mutation testing repeats each test hundreds of times, so there it tries a twentieth of them, but at
 * least 50. They are always the same ones, so its result never changes by luck.
 */
export function randomRuns(count: number, breakingRules = isBreakingRules()): RandomRuns {
  if (!breakingRules) return { numRuns: count };
  const fewer = Math.max(50, Math.ceil(count / 20));
  return { numRuns: Math.min(count, fewer), seed: 1, endOnFailure: true };
}

/** Set by scripts/mutation. `shared` also runs in the browser, where there is no `process`. */
function isBreakingRules(): boolean {
  const { process } = globalThis as { process?: { env: Record<string, string | undefined> } };
  return process?.env.BREAKING_RULES === 'true';
}
