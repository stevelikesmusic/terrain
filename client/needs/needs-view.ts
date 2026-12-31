import type { Water } from '@terrain/shared/protocol/messages.ts';
import { callsOut, filling } from './filling.ts';

/** A drop, 24 wide and 32 high, with its point at the top. */
const DROP = 'M12 1C12 1 2 14 2 21a10 10 0 0 0 20 0C22 14 12 1 12 1Z';
/** Above this there is nothing to drink for, so no hint shows. */
const FULL_ENOUGH = 0.95;
/** The key that drinks, by where it is on the keyboard. */
const KEY = 'KeyE';

/**
 * How much water the player's creature has, as a drop that empties, and a button to drink by water. Hunger and warmth
 * are to stand beside the drop.
 */
export function needsView(onDrink: () => void) {
  const view = document.createElement('div');
  view.className = 'needs';
  view.innerHTML = `
    <svg class="drop" viewBox="0 0 24 32" role="meter" aria-label="Water" aria-valuemin="0" aria-valuemax="100" hidden>
      <clipPath id="in-the-drop"><path d="${DROP}"/></clipPath>
      <path class="empty" d="${DROP}"/>
      <rect class="water" clip-path="url(#in-the-drop)" x="0" width="24" height="32"/>
      <path class="edge" d="${DROP}"/>
    </svg>
    <button type="button" class="drink" aria-label="Drink" hidden>
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path class="water" d="M16 3c0 0-7 9-7 14a7 7 0 0 0 14 0c0-5-7-14-7-14Z"/>
        <path class="wave" d="M3 28q3.25-3 6.5 0t6.5 0 6.5 0 6.5 0"/>
      </svg>
      <kbd aria-hidden="true">E</kbd>
    </button>`;
  document.body.append(view);
  const drop = view.querySelector('.drop') as SVGElement;
  const water = drop.querySelector('rect') as SVGRectElement;
  const button = view.querySelector('button') as HTMLButtonElement;

  button.addEventListener('click', onDrink);
  window.addEventListener('keydown', ({ code, repeat, metaKey, ctrlKey, altKey, target }) => {
    if (code !== KEY || repeat || metaKey || ctrlKey || altKey || button.hidden) return;
    if (target instanceof Element && target.closest('input, textarea, select')) return;
    onDrink();
  });

  let fill: ReturnType<typeof filling> | undefined;
  return {
    /** Shows how things are now. `isNearWater` is whether the creature could drink where it is. */
    show(now: Water | undefined, isNearWater: boolean, drinkSeconds = 0) {
      drop.toggleAttribute('hidden', !now);
      button.hidden = !now || !isNearWater || now.drinking || now.left > FULL_ENOUGH;
      if (!now) return;
      fill ??= filling(drinkSeconds);
      const full = fill(now, performance.now() / 1000);
      drop.setAttribute('aria-valuenow', String(Math.round(full * 100)));
      drop.classList.toggle('low', callsOut(now));
      // The drop is narrow at the top, so the surface never quite leaves it before it is empty.
      water.setAttribute('y', String(32 * (1 - full)));
    },
  };
}
