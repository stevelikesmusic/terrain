import type { Design } from '@terrain/shared/design/format.ts';
import { standing } from './standing.ts';

addEventListener('message', ({ data }: MessageEvent<{ n: number; design: Design }>) => {
  postMessage({ n: data.n, body: standing(data.design) });
});
