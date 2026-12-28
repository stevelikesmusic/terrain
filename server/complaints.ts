const HOUR = 3_600_000;

/**
 * Returns a function that tells whoever runs the server about trouble. The same trouble is told once an hour, since
 * telling it for every request would fill the disk that may be the trouble.
 */
export function newComplaints(about: string): (error: unknown) => void {
  let last = '';
  let toldAt = 0;
  return (error) => {
    const now = Date.now();
    if (String(error) === last && now - toldAt < HOUR) return;
    last = String(error);
    toldAt = now;
    console.error(about, error);
  };
}
