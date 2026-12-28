export type Phase = 'day' | 'night';

export interface Sky {
  phase: Phase;
  /** How far through the phase we are, from 0 up to but not including 1. */
  progress: number;
}

export interface SkyLengths {
  dayLightSeconds: number;
  nightSeconds: number;
}

/** The sky over a terrain that has been awake for `elapsedSeconds`. The first day starts at sunrise. */
export function skyAt(elapsedSeconds: number, { dayLightSeconds, nightSeconds }: SkyLengths): Sky {
  const intoCycle = elapsedSeconds % (dayLightSeconds + nightSeconds);
  if (intoCycle < dayLightSeconds) {
    return { phase: 'day', progress: intoCycle / dayLightSeconds };
  }
  return { phase: 'night', progress: (intoCycle - dayLightSeconds) / nightSeconds };
}
