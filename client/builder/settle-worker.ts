import type { Design } from '@terrain/shared/design/format.ts';
import { standing } from '../creature/standing.ts';

addEventListener('message', ({ data }: MessageEvent<{ n: number; design: Design }>) => {
  postMessage({ n: data.n, body: standing(data.design) });
});
