import type { Place, Push } from '@terrain/shared/movement/walk.ts';
import type { ServerMessage, StepsMessage } from '@terrain/shared/protocol/messages.ts';

export class Company {
  hear(_message: ServerMessage, _now: number) {}
  pass(_seconds: number, _push: Push): StepsMessage | undefined {
    return undefined;
  }
  you(): Place | undefined {
    return undefined;
  }
  others(_now: number): Map<number, Place> {
    return new Map();
  }
  serverSeconds(_now: number): number {
    return 0;
  }
}
