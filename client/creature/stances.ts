import type { Design } from '@terrain/shared/design/format.ts';
import type { StandingBody } from './standing.ts';

let worker: Worker | undefined;
let asked = 0;
const waiting = new Map<number, (body: StandingBody) => void>();

function theWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./settle-worker.ts', import.meta.url), { type: 'module' });
  worker.addEventListener(
    'message',
    ({ data }: MessageEvent<{ n: number; body: StandingBody }>) => {
      waiting.get(data.n)?.(data.body);
      waiting.delete(data.n);
    },
  );
  return worker;
}

/**
 * Finds the best way for a body to stand without holding up the picture, since that can take a quarter of a second.
 * One worker does it for all bodies, one after another. A body it can't work out never gets an answer.
 */
export function bestStance(design: Design): Promise<StandingBody> {
  return new Promise((found) => {
    waiting.set(++asked, found);
    theWorker().postMessage({ n: asked, design });
  });
}
