import { actButton } from './act-button.ts';
import { callsOut, filling } from './filling.ts';
import { DROP, FRUIT, gauge } from './gauge.ts';
import { type Now, type Offer, offer } from './offer.ts';

/**
 * How much water and food the player's creature has, as a drop and a fruit that empty, and a button to drink or eat.
 * Warmth is to stand beside them.
 */
export function needsView(onAct: (what: Offer) => void) {
  const view = document.createElement('div');
  view.className = 'needs';
  const drop = gauge(DROP);
  const fruit = gauge(FRUIT);
  const button = actButton(onAct);
  view.append(drop.picture, fruit.picture, button.button);
  document.body.append(view);

  let fill: ReturnType<typeof filling> | undefined;
  return {
    /** Shows how things are now. */
    show(now: Now, drinkSeconds = 0) {
      const { water, food } = now;
      button.show(offer(now));
      if (water) {
        fill ??= filling(drinkSeconds);
        drop.show(fill(water, performance.now() / 1000), callsOut(water));
      } else drop.show(undefined, false);
      // What is eaten counts at once, so this needs no filling of its own.
      fruit.show(food?.left, !!food?.low && food.eating === undefined && !food.browsing);
    },
  };
}
