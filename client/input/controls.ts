/** Where the player wants to go, as they see it. Together, right and forward are no longer than 1. */
export interface Move {
  right: number;
  forward: number;
  run: boolean;
}

/** Everything the player is asking for. It is the same whether they use keys, a mouse or their fingers. */
export interface Asked extends Move {
  /** How far to turn the view since last asked, in radians. */
  look: { right: number; up: number };
}

export class Controls {
  constructor(_surface: HTMLElement) {}

  read(): Asked {
    return { right: 0, forward: 0, run: false, look: { right: 0, up: 0 } };
  }
}
