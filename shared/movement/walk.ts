import map from '../world/valley.json' with { type: 'json' };

/** Where a creature stands, in metres, and which way it faces, in radians. Heading 0 looks along +z. */
export interface Place {
  x: number;
  z: number;
  heading: number;
}

/** What the player asks for during one tick: a direction no longer than 1, and whether to run. */
export interface Push {
  x: number;
  z: number;
  run: boolean;
}

export interface Pace {
  walkMetresPerSecond: number;
  runMetresPerSecond: number;
  /** Creatures stop this far short of where the ground ends. */
  stopShortOfEdgeMetres?: number;
}

/** One tick of movement. The server and the client both use this, so the client can predict what the server will say. */
export function walk(from: Place, push: Push, pace: Pace, seconds: number): Place {
  const size = Math.hypot(push.x, push.z);
  if (size === 0) return from;
  const metresPerSecond = push.run ? pace.runMetresPerSecond : pace.walkMetresPerSecond;
  const distance = (metresPerSecond * seconds) / Math.max(1, size);
  return inside(
    {
      x: from.x + push.x * distance,
      z: from.z + push.z * distance,
      heading: Math.atan2(push.x, push.z),
    },
    pace,
  );
}

/**
 * The nearest place to this one that a creature may stand. Each direction is limited by itself, so that a creature
 * pushing at an edge at a slant slides along it.
 */
export function inside(place: Place, { stopShortOfEdgeMetres = 0 }: Pace): Place {
  const limit = map.half - stopShortOfEdgeMetres;
  const held = (metres: number) => Math.max(-limit, Math.min(limit, metres));
  return { ...place, x: held(place.x), z: held(place.z) };
}
