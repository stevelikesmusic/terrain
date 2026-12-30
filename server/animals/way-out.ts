import { type Animal, type Around, apart, type Spot } from './animal.ts';

/** So many ways are looked at, and so far along each, in metres. */
const WAYS = 16;
const LOOKS_AHEAD = 8;
/** A way that comes nearer to a player than an animal steps aside for is this much worse for each metre. */
const PASSES = 4;
/** Turning right round is as bad as getting this many metres less far away. */
const TURNS = 2;
/** Beyond their home, each metre further from it is this much worse than a metre nearer to a player is. */
const HOMESICK = 0.6;
/** A way that ends sooner than this ends in a corner, and each metre that it is shorter is this much worse. */
const SHORT = 4;
const CORNERED = 2;

/**
 * The heading that leads best away from everyone near: not into a corner between water and a player, not right past them,
 * and rather home than further away. Undefined if there is no way at all.
 */
export function wayOut({ place }: Animal, around: Around, facing: number): number | undefined {
  const { players, temper, home, footing } = around;
  const near = players.filter((one) => apart(one, place) < temper.fleeMetres + LOOKS_AHEAD);
  let best: number | undefined;
  let most = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < WAYS; i++) {
    const heading = facing + (i * 2 * Math.PI) / WAYS;
    const way = { x: Math.sin(heading), z: Math.cos(heading) };
    const free = footing.dryMetres(place, way, LOOKS_AHEAD);
    if (free === 0) continue;
    const end = { x: place.x + way.x * free, z: place.z + way.z * free };
    const away = Math.min(2 * LOOKS_AHEAD, ...near.map((one) => apart(one, end)));
    const passes = near.map((one) => temper.asideMetres - passesAt(place, way, free, one));
    const outside = Math.max(0, apart(end, home) - temper.homeMetres);
    const good =
      away -
      PASSES * Math.max(0, ...passes) -
      TURNS * ((1 - Math.cos(heading - facing)) / 2) -
      HOMESICK * outside -
      CORNERED * Math.max(0, SHORT - free);
    if (good > most) [best, most] = [heading, good];
  }
  return best;
}

/** How near this way comes to someone who is ahead. Anyone else is only left behind. */
function passesAt(from: Spot, way: Spot, metres: number, one: Spot) {
  const [east, south] = [one.x - from.x, one.z - from.z];
  const along = Math.min(metres, east * way.x + south * way.z);
  if (along <= 0) return Number.POSITIVE_INFINITY;
  return Math.hypot(east - way.x * along, south - way.z * along);
}
