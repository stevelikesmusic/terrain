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
  /** Over how many metres, centred on `near`, the full model gives way to the simple one. */
  blend?: number;
  /** Over how many metres, ending at `far`, a plant fades away. */
  fade?: number;
}

/** The share of the screen's speckle that a model covers: from the first number up to the second. */
export type Window = [number, number];

/** Which of a plant's two models are drawn, and how much of each. */
export interface Drawn {
  near: Window | undefined;
  far: Window | undefined;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));

/** From 1 to 0 over this many metres, ending at `end`. Over no metres, it drops there at once. */
const fallsTo0 = (away: number, end: number, metres: number) =>
  metres > 0 ? clamp((end - away) / metres) : away > end ? 0 : 1;

const window = (from: number, to: number): Window | undefined =>
  to > from ? [from, to] : undefined;

/**
 * How a plant this far off is drawn. Halfway through the change both models are drawn whole, and only then does
 * the old one dissolve, so that a crown never looks thinner while it changes.
 */
export function drawnAt(away: number, { near, far, blend = 0, fade = 0 }: Reach): Drawn {
  const full = fallsTo0(away, near + blend / 2, blend);
  const seen = fallsTo0(away, far, fade);
  return {
    near: window(0, Math.min(seen, 2 * full)),
    far: window(Math.max(0, 2 * full - 1), seen),
  };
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
