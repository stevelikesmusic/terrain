/** Where the picture is taken from. */
export interface View {
  x: number;
  z: number;
  /** One metre long, over the ground. */
  ahead: { x: number; z: number };
  /** The cosine of the widest angle from straight ahead that is on the screen. */
  widest: number;
}

/** How far, in metres, plants are drawn in full, and drawn at all. */
export interface Reach {
  near: number;
  far: number;
}

/** A plant this close is drawn whichever way the eye looks, since its leaves reach far from its trunk. */
const BESIDE_METRES = 10;

/** Which of the plants to draw, by their place in the list. */
export function chosen(
  plants: readonly { x: number; z: number }[],
  view: View,
  reach: Reach,
): { near: number[]; far: number[] } {
  const near: number[] = [];
  const far: number[] = [];
  for (const [i, plant] of plants.entries()) {
    const east = plant.x - view.x;
    const south = plant.z - view.z;
    const away = Math.hypot(east, south);
    if (away > reach.far) continue;
    const forward = east * view.ahead.x + south * view.ahead.z;
    if (away > BESIDE_METRES && forward < away * view.widest) continue;
    (away > reach.near ? far : near).push(i);
  }
  return { near, far };
}
