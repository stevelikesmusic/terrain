export type Quality = 'high' | 'low';

export interface ViewSettings {
  quality: Quality;
  showFrameRate: boolean;
  /** Draws with WebGL2 even where WebGPU works. */
  forceWebGL: boolean;
}

export function viewSettings(_from: {
  address: string;
  saved: string | null;
  touch: boolean;
  development: boolean;
}): ViewSettings {
  return { quality: 'high', showFrameRate: false, forceWebGL: false };
}
