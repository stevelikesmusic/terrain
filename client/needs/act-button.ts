/* The one button that drinks or eats, and its key. It shows a picture of what it will do. */
import type { Offer } from './offer.ts';

/** By where it is on the keyboard. */
const KEY = 'KeyE';

const PICTURES: Record<Offer, { label: string; picture: string }> = {
  drink: {
    label: 'Drink',
    picture: `
      <path class="water" d="M16 3c0 0-7 9-7 14a7 7 0 0 0 14 0c0-5-7-14-7-14Z"/>
      <path class="wave" d="M3 28q3.25-3 6.5 0t6.5 0 6.5 0 6.5 0"/>`,
  },
  eat: {
    label: 'Eat',
    picture: `
      <path class="fruit" d="M16 10c-5-4-11 0-11 8 0 7 4 11 7 11 2 0 2-1 4-1s2 1 4 1c3 0 7-4 7-11 0-8-6-12-11-8Z"/>
      <path class="stalk" d="M16 10V4"/>
      <path class="leaf" d="M17 6c1-4 5-5 8-3-1 4-5 5-8 3Z"/>`,
  },
  graze: {
    label: 'Eat',
    picture: `
      <path class="leaf" d="M9 28C8 20 6 15 2 12c7 1 11 8 11 16Z M23 28c1-8 3-13 7-16-7 1-11 8-11 16Z"/>
      <path class="leaf" d="M16 28C8 22 8 11 16 3c8 8 8 19 0 25Z"/>
      <path class="stalk" d="M16 29V12"/>`,
  },
};

export function actButton(onAct: (what: Offer) => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'act';
  button.hidden = true;
  button.innerHTML =
    '<svg viewBox="0 0 32 32" aria-hidden="true"></svg><kbd aria-hidden="true">E</kbd>';
  const picture = button.querySelector('svg') as SVGElement;
  let offered: Offer | undefined;

  const act = () => offered && onAct(offered);
  button.addEventListener('click', act);
  window.addEventListener('keydown', ({ code, repeat, metaKey, ctrlKey, altKey, target }) => {
    if (code !== KEY || repeat || metaKey || ctrlKey || altKey) return;
    if (target instanceof Element && target.closest('input, textarea, select')) return;
    act();
  });

  return {
    button,
    show(what: Offer | undefined) {
      button.hidden = !what;
      if (what === offered) return;
      offered = what;
      if (!what) return;
      button.setAttribute('aria-label', PICTURES[what].label);
      picture.innerHTML = PICTURES[what].picture;
    },
  };
}
