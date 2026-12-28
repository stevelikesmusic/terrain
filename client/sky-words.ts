import type { Sky } from '@terrain/shared/world/sky.ts';

/** What a child reads about the sky. */
export function skyWords({ phase, progress }: Sky): string {
  if (phase === 'night') return 'The stars are out.';
  if (progress < 0.1) return 'The sun is rising.';
  if (progress > 0.9) return 'The sun is setting.';
  return 'The sun is high.';
}
