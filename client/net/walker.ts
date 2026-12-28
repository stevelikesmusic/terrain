import type { Pace, Place, Push } from '@terrain/shared/movement/walk.ts';
import type { StepsMessage } from '@terrain/shared/protocol/messages.ts';

interface WalkerOptions {
  start: Place;
  pace: Pace;
  tickSeconds: number;
}

/** The player's own creature. It moves at once, without waiting for the server, and then agrees with the server. */
export class Walker {
  constructor(_options: WalkerOptions) {
    throw new Error('not built yet');
  }

  /** Lets time pass while the player pushes this way. Returns a message for the server when there is something to say. */
  pass(_seconds: number, _push: Push): StepsMessage | undefined {
    throw new Error('not built yet');
  }

  /** Takes the server's word for where the creature was after its last confirmed step. */
  correct(_place: Place, _confirmed: number) {
    throw new Error('not built yet');
  }

  /** Where to draw the creature now. */
  shown(): Place {
    throw new Error('not built yet');
  }
}
