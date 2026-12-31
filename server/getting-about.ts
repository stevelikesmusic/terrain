import { paceOf } from '@terrain/shared/biology/pace.ts';
import { swimmingOf } from '@terrain/shared/biology/swimming.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import type { Pace } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

/** How creatures get about, players and animals alike: how fast on land and in water, and how much room they take. */
export const gettingAbout =
  (tuning: Tuning) =>
  (design: Design): Pace => {
    const size = sizeOf(design, tuning.trunks);
    return {
      ...paceOf(design, tuning),
      roomMetres: size.room,
      turnAsideMetres: tuning.trunks.turnAsideMetres,
      size,
      swimming: swimmingOf(design, tuning),
      passing: tuning.passing,
    };
  };
