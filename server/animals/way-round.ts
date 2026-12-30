import { type Around, apart, type Spot } from './animal.ts';

/** So far ahead it sees who is in its way, in metres. */
const LOOKS_AHEAD = 4;
/** How strongly it goes round someone ahead, and keeps away from anyone beside it, next to where it wants to go. */
const ROUND = 2.5;
const AWAY = 1.5;

/** The heading that leads to a place, and in good time round anyone who is on the way there. */
export function wayRound(from: Spot, to: Spot, { temper, mates, players }: Around): number {
  const far = apart(from, to) || 1;
  const way = { x: (to.x - from.x) / far, z: (to.z - from.z) / far };
  let { x, z } = way;
  for (const other of [...mates, ...players]) {
    const [east, south] = [other.x - from.x, other.z - from.z];
    const gap = Math.hypot(east, south) || 1;
    const near = AWAY * Math.max(0, 1 - gap / temper.apartMetres);
    x -= (east / gap) * near;
    z -= (south / gap) * near;

    const ahead = east * way.x + south * way.z;
    if (ahead <= 0 || ahead > Math.min(LOOKS_AHEAD, far)) continue;
    const toLeft = east * way.z - south * way.x;
    const inTheWay = Math.max(0, 1 - Math.abs(toLeft) / temper.apartMetres);
    // Past them on the side where they are not.
    const aside = (toLeft > 0 ? -1 : 1) * ROUND * inTheWay * (1 - ahead / LOOKS_AHEAD);
    x += way.z * aside;
    z -= way.x * aside;
  }
  return Math.atan2(x, z);
}
