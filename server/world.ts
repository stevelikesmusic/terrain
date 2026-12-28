import type { Pace } from '@terrain/shared/movement/walk.ts';
import type {
  StepsMessage,
  WelcomeMessage,
  WorldMessage,
} from '@terrain/shared/protocol/messages.ts';

export interface WorldSettings {
  ticksPerSecond: number;
  /** How many ticks of movement a player may catch up on after a network hiccup. */
  mostTicksToCatchUp: number;
  pace: Pace;
}

/** Everyone in one terrain. It alone decides where they are; devices only ask to move. */
export class World {
  constructor(_settings: WorldSettings) {
    throw new Error('not built yet');
  }

  join(): WelcomeMessage {
    throw new Error('not built yet');
  }

  leave(_id: number) {
    throw new Error('not built yet');
  }

  receive(_id: number, _message: StepsMessage) {
    throw new Error('not built yet');
  }

  /** Moves everyone on by one tick. */
  tick() {
    throw new Error('not built yet');
  }

  /** The world as sent to one player. */
  seenBy(_id: number): WorldMessage {
    throw new Error('not built yet');
  }
}
