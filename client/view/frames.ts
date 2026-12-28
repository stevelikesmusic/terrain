export interface FrameReading {
  framesPerSecond: number;
  slowestMs: number;
}

export class FrameTimer {
  secondsAt(_now: number): number {
    return -1;
  }
}

export class FrameRate {
  frameAt(_now: number): FrameReading | undefined {
    return undefined;
  }
}
