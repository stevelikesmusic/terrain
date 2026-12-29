import type { Design } from '@terrain/shared/design/format.ts';
import type { StandingBody } from '../creature/standing.ts';

/**
 * Finds the best way to stand without holding up the picture, since that can take a quarter of a second. Only the
 * answer for the latest design is passed on. Without an answer, a body just keeps its simpler pose.
 */
export function settling(onSettled: (design: Design, body: StandingBody) => void) {
  const worker = new Worker(new URL('./settle-worker.ts', import.meta.url), { type: 'module' });
  let latest: Design | undefined;
  let asked = 0;
  worker.addEventListener(
    'message',
    ({ data }: MessageEvent<{ n: number; body: StandingBody }>) => {
      if (latest && data.n === asked) onSettled(latest, data.body);
    },
  );
  return {
    settle(design: Design) {
      latest = design;
      worker.postMessage({ n: ++asked, design });
    },
    /** The body is changing again, so an answer that is still on its way is out of date. */
    forget() {
      latest = undefined;
    },
  };
}
