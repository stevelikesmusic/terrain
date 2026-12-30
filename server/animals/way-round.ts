import { between } from '@terrain/shared/movement/bodies-apart.ts';
import { type Animal, type Around, apart, type Spot } from './animal.ts';

/** So far ahead it sees who is in its way, in metres. */
const LOOKS_AHEAD = 4;
/** How strongly it goes round someone ahead, and keeps away from anyone beside it, next to where it wants to go. */
const ROUND = 2.5;
const AWAY = 1.5;
/** It passes a trunk with this much to spare, in metres. */
const TO_SPARE = 0.4;
/** How strongly it turns away from a body that it nearly touches, and from how many metres on. */
const APART = 3;
const CLOSE = 0.5;
/** Someone closer than this is on top of it, and then which side they are on changes all the time. */
const ON_TOP = 0.4;

/** The heading that leads to a place, and in good time round anyone and any tree on the way there. */
export function wayRound(
  { place: from, size }: Pick<Animal, 'place' | 'size'>,
  to: Spot,
  { temper, mates, players, footing, bodies }: Around,
): number {
  const far = apart(from, to) || 1;
  const way = { x: (to.x - from.x) / far, z: (to.z - from.z) / far };
  const room = temper.apartMetres;
  const others = [
    ...mates.map((one) => ({ ...one, room, follows: false })),
    ...players.map((one) => ({ ...one, room, follows: true })),
  ];
  const trunks = footing.trunksBy(from, way, Math.min(LOOKS_AHEAD, far));
  let { x, z } = way;
  for (const other of [
    ...others,
    ...trunks.map((one) => ({ ...one, room: one.keep + TO_SPARE, follows: false })),
  ]) {
    const [east, south] = [other.x - from.x, other.z - from.z];
    const gap = Math.hypot(east, south) || 1;
    // From a player, only as far as its way leads towards them. Turning away from one who follows it would lead both
    // round in circles.
    const towards = other.follows ? Math.max(0, (east * way.x + south * way.z) / gap) : 1;
    const near = AWAY * towards * Math.max(0, 1 - gap / other.room);
    x -= (east / Math.max(gap, ON_TOP)) * near;
    z -= (south / Math.max(gap, ON_TOP)) * near;

    const ahead = east * way.x + south * way.z;
    if (ahead <= 0 || ahead > Math.min(LOOKS_AHEAD, far)) continue;
    const toLeft = east * way.z - south * way.x;
    const inTheWay = Math.max(0, 1 - Math.abs(toLeft) / other.room);
    // Past them on the side where they are not.
    const aside = (toLeft > 0 ? -1 : 1) * ROUND * inTheWay * (1 - ahead / LOOKS_AHEAD);
    x += way.z * aside;
    z -= way.x * aside;
  }
  for (const body of bodies) {
    const beside = between({ ...from, ...size }, body);
    // Here too, only as far as its way leads into them.
    const into = Math.max(0, -(x * beside.x + z * beside.z) / (Math.hypot(x, z) || 1));
    const near = APART * into * Math.max(0, 1 - Math.max(0, beside.gap) / CLOSE);
    x += beside.x * near;
    z += beside.z * near;
  }
  return Math.atan2(x, z);
}
