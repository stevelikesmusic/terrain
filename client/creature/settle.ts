import type { Design } from '@terrain/shared/design/format.ts';
import { bestStance } from './stances.ts';
import type { StandingBody } from './standing.ts';

/**
 * Finds the best way to stand for one body that keeps changing. Only the answer for the latest design is passed on.
 * Without an answer, a body just keeps its simpler pose.
 */
export function settling(onSettled: (design: Design, body: StandingBody) => void) {
  let latest: Design | undefined;
  return {
    settle(design: Design) {
      latest = design;
      void bestStance(design).then((body) => {
        if (latest === design) onSettled(design, body);
      });
    },
    /** The body is changing again, so an answer that is still on its way is out of date. */
    forget() {
      latest = undefined;
    },
  };
}
