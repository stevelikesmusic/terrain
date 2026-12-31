/** The ways to ask for a closer look that every page shares: a mouse wheel, a pinch and two keys. */

export interface Spot {
  x: number;
  y: number;
}

/** How much closer one press of a button or a key looks. */
export const ZOOM_STEP = 1.4;
/** How much closer each pixel of a mouse wheel looks. Pinching on a trackpad reports far fewer of them. */
const ZOOM_PER_PIXEL = { wheel: 0.002, pinch: 0.01 };
/** Pixels in a line and in a page, for a wheel that counts those. */
const WHEEL_UNITS = [1, 16, 400];
/** Fingers closer together than this many pixels count as this far apart, or a small move would zoom a lot. */
const LEAST_APART = 20;

/** The keys that look closer and farther away, by what they print, with and without the shift key. */
const ZOOM_KEYS: Record<string, 'in' | 'out'> = { '+': 'in', '=': 'in', '-': 'out', _: 'out' };

/** Whether this key looks closer or farther away. With the control key, it makes the page itself larger instead. */
export function zoomKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey'>) {
  return event.ctrlKey || event.metaKey ? undefined : ZOOM_KEYS[event.key];
}

/** The point between two fingers, and how far apart they are. */
export function pinchOf(one: Spot, two: Spot) {
  const apart = Math.max(LEAST_APART, Math.hypot(one.x - two.x, one.y - two.y));
  return { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2, apart };
}

/**
 * Tells how many times closer to look, and at which spot, when someone turns a wheel or pinches on a trackpad. It listens
 * to the whole window, since the browser would otherwise zoom the page when someone pinches over a button.
 */
export function onWheelOrTrackpad(zoom: (by: number, at: Spot) => void, isTouched: () => boolean) {
  addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const { deltaY, deltaMode, ctrlKey, clientX: x, clientY: y } = event;
      // Browsers report pinching on a trackpad as a wheel with the control key.
      const each = ctrlKey && deltaMode === 0 && Math.abs(deltaY) < 50 ? 'pinch' : 'wheel';
      const pixels = deltaY * (WHEEL_UNITS[deltaMode] ?? 1);
      zoom(Math.exp(-pixels * ZOOM_PER_PIXEL[each]), { x, y });
    },
    { passive: false },
  );

  // Safari has events of its own for pinching. With fingers on the screen, those are counted already.
  let pinchedTo = 1;
  for (const type of ['gesturestart', 'gesturechange', 'gestureend'])
    addEventListener(
      type,
      (event) => {
        event.preventDefault();
        const { scale, clientX: x, clientY: y } = event as MouseEvent & { scale: number };
        if (type === 'gesturechange' && !isTouched()) zoom(scale / pinchedTo, { x, y });
        pinchedTo = type === 'gesturechange' ? scale : 1;
      },
      { passive: false },
    );
}
