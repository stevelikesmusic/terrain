export type Quality = 'high' | 'low';

export interface ViewSettings {
  /** Changes how the game looks, never its rules. */
  quality: Quality;
  showFrameRate: boolean;
  /** Draws with WebGL2 even where WebGPU works. */
  forceWebGL: boolean;
  /** Seconds since the first sunrise to hold the sky at, instead of following the server. */
  skyHeldAt?: number | undefined;
}

interface Device {
  /** The part of the page's address from the question mark on. */
  address: string;
  /** The quality chosen on this device before, if any. */
  saved: string | null;
  /** Whether fingers are the main way to use it. */
  touch: boolean;
  development: boolean;
}

export function viewSettings({ address, saved, touch, development }: Device): ViewSettings {
  const asked = new URLSearchParams(address);
  const chosen = saved === 'high' || saved === 'low' ? saved : undefined;
  return {
    quality: chosen ?? (touch ? 'low' : 'high'),
    showFrameRate: development || asked.has('fps'),
    forceWebGL: asked.has('webgl'),
    skyHeldAt: secondsOf(asked.get('sky')),
  };
}

/** A number of seconds from an address, or undefined when it is nothing of the kind. */
function secondsOf(text: string | null): number | undefined {
  const seconds = Number(text || Number.NaN);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}
