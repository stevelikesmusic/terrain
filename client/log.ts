/**
 * Notes for whoever works on the game, in the browser's console. The built game has none. Never pass anything that says
 * who is playing.
 */
export function log(...notes: (string | number)[]) {
  if (import.meta.env.DEV) console.debug('Terrain:', ...notes);
}
