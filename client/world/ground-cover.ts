export function groundCover(..._: unknown[]) {
  return {
    side: 0,
    data: new Uint8Array(),
    at: (_x: number, _z: number) => ({ dirt: 0, shade: 0 }),
  };
}
