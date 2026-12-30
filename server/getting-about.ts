import { paceOf } from '@terrain/shared/biology/pace.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { roomOf } from '@terrain/shared/movement/room.ts';
import type { Pace } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

/** How creatures get about, players and animals alike: how fast, and how much room they need between the trees. */
export const gettingAbout =
  (tuning: Tuning) =>
  (design: Design): Pace => ({
    ...paceOf(design, tuning),
    roomMetres: roomOf(design, tuning.trunks),
    turnAsideMetres: tuning.trunks.turnAsideMetres,
  });
