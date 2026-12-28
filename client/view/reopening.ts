/** How often the game may open itself again before it asks instead. Otherwise a broken device would loop. */
const MOST_REOPENINGS = 2;
const WITHIN_MS = 60_000;

/**
 * Whether the game may open itself again after losing its graphics now. `remembered` is what the last call said to
 * remember, or null.
 */
export function reopening(
  remembered: string | null,
  now: number,
): { allowed: boolean; remember: string } {
  const recent = timesIn(remembered).filter((time) => time > now - WITHIN_MS);
  const allowed = recent.length < MOST_REOPENINGS;
  return { allowed, remember: JSON.stringify(allowed ? [...recent, now] : recent) };
}

function timesIn(remembered: string | null): number[] {
  try {
    const times: unknown = JSON.parse(remembered ?? '[]');
    return Array.isArray(times) ? times.filter((time) => typeof time === 'number') : [];
  } catch {
    return [];
  }
}
