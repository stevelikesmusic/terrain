export class ServerClock {
  hear(_serverSeconds: number, _now: number) {}
  at(_now: number): number {
    return 0;
  }
}
