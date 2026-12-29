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

/** What is in sight is chosen again after the eye has moved this far. */
export const AGAIN_METRES = 2;

/** Where models blend, how far the eye moves before each plant's share of each is worked out again. */
const STEP_METRES = 0.05;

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

type Place = { x: number; z: number };

/**
 * The plants that may be drawn before the eye has moved far enough to choose again, by their place in the list. A
 * little more than the reach, for the last step that takes it there.
 */
export function worthDrawing(plants: readonly Place[], view: View, far: number): number[] {
  const most = far + AGAIN_METRES + 1;
  return chosen(plants, view, { near: most, far: most }).near;
}

/** A plant handed to a model, and how much of the screen's speckle it covers there. */
export interface Entry {
  plant: number;
  window: Window;
}

/** The plants each model draws with the eye here. */
export function modelled(
  plants: readonly Place[],
  candidates: readonly number[],
  eye: Place,
  reach: Reach,
): { near: Entry[]; far: Entry[] } {
  const near: Entry[] = [];
  const far: Entry[] = [];
  for (const plant of candidates) {
    const { x, z } = plants[plant] as Place;
    const drawn = drawnAt(Math.hypot(x - eye.x, z - eye.z), reach);
    if (drawn.near) near.push({ plant, window: drawn.near });
    if (drawn.far) far.push({ plant, window: drawn.far });
  }
  return { near, far };
}

/**
 * Whether the models have to be handed their plants again. Each time costs the graphics card a copy of them all, so
 * where nothing blends or fades it waits until what is in sight is chosen again.
 */
export function refills(
  { chose, moved }: { chose: boolean; moved: number },
  reaches: readonly Reach[],
): boolean {
  if (chose) return true;
  return moved >= STEP_METRES && reaches.some(({ blend, fade }) => blend || fade);
}
