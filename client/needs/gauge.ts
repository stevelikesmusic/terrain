/*
 * A picture that empties: how much the creature has of something, without words or numbers. Its shape says of what, so
 * that color is never the only sign.
 */

export interface Shape {
  /** The name it has for a screen reader. */
  label: string;
  /** A class of its own, for its color. */
  kind: string;
  /** Its outline, in a box 24 wide and 32 high. */
  outline: string;
  /** What is drawn over it and never empties, such as a stalk. */
  more?: string;
}

export const DROP: Shape = {
  label: 'Water',
  kind: 'drop',
  outline: 'M12 1C12 1 2 14 2 21a10 10 0 0 0 20 0C22 14 12 1 12 1Z',
};

export const FRUIT: Shape = {
  label: 'Food',
  kind: 'fruit',
  outline: 'M12 10C7 6 1 10 1 19c0 7 5 12 8 12 1.5 0 2-1 3-1s1.5 1 3 1c3 0 8-5 8-12 0-9-6-13-11-9Z',
  more: '<path class="stalk" d="M12 10V4"/><path class="leaf" d="M13 6c1-4 5-6 9-4-1 4-5 6-9 4Z"/>',
};

export function gauge({ label, kind, outline, more = '' }: Shape) {
  const holder = document.createElement('div');
  holder.innerHTML = `
    <svg class="gauge ${kind}" viewBox="0 0 24 32" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" hidden>
      <clipPath id="in-the-${kind}"><path d="${outline}"/></clipPath>
      <path class="empty" d="${outline}"/>
      <rect class="level" clip-path="url(#in-the-${kind})" x="0" width="24" height="32"/>
      <path class="edge" d="${outline}"/>
      ${more}
    </svg>`;
  const picture = holder.firstElementChild as SVGElement;
  const level = picture.querySelector('rect') as SVGRectElement;
  return {
    picture,
    /** Shows this much of it, from 0 to 1, and whether it asks to be noticed. Without an amount, it is away. */
    show(full: number | undefined, calls: boolean) {
      picture.toggleAttribute('hidden', full === undefined);
      if (full === undefined) return;
      picture.setAttribute('aria-valuenow', String(Math.round(full * 100)));
      picture.classList.toggle('low', calls);
      // The shapes are narrow at the top, so the surface never quite leaves them before they are empty.
      level.setAttribute('y', String(32 * (1 - full)));
    },
  };
}
