export async function listenForCommands(
  _folder: string,
  _game: { saves: unknown; signIn: unknown; now: () => number; address: string },
): Promise<() => Promise<void>> {
  return async () => {};
}
