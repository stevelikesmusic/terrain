import type { Water } from '@terrain/shared/protocol/messages.ts';

/**
 * How full the drop is drawn. The server fills a creature all at once when a drink is over, so the screen fills the drop
 * bit by bit meanwhile. A drink that is broken off leaves what the server says. `now` is in seconds.
 */
export function filling(drinkSeconds: number) {
  let began: { at: number; left: number } | undefined;
  return ({ left, drinking }: Water, now: number): number => {
    if (!drinking) {
      began = undefined;
      return left;
    }
    began ??= { at: now, left };
    const done = Math.min(1, (now - began.at) / drinkSeconds);
    return began.left + (1 - began.left) * done;
  };
}

/** Whether the drop asks to be noticed. Once the creature drinks, it has been. */
export const callsOut = ({ low, drinking }: Water) => low && !drinking;
