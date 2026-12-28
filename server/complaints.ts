const HOUR = 3_600_000;
const MOST_TROUBLES = 20;

/**
 * Returns a function that tells whoever runs the server about trouble. The same trouble is told once an hour, since
 * telling it for every request would fill the disk that may be the trouble.
 */
export function newComplaints(about: string): (error: unknown) => void {
  const toldAt = new Map<string, number>();
  return (error) => {
    const now = Date.now();
    for (const [trouble, at] of toldAt) if (now - at >= HOUR) toldAt.delete(trouble);
    if (toldAt.has(String(error)) || toldAt.size >= MOST_TROUBLES) return;
    toldAt.set(String(error), now);
    console.error(about, error);
  };
}
