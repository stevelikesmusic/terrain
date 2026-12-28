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
}

/** One tick of movement. The server and the client both use this, so the client can predict what the server will say. */
export function walk(_from: Place, _push: Push, _pace: Pace, _seconds: number): Place {
  throw new Error('not built yet');
}
