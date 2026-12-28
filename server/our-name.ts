/** The names this computer has for itself. */
const OUR_NAMES = ['localhost', '127.0.0.1'];

/**
 * Whether a request called us by a name of our own, or by our address on the home network if the game is open there.
 * Any website can point its own name at this computer, and a player's browser would then treat that website and the game
 * as one and the same.
 */
export function isOurName(host: string | undefined, home?: string): boolean {
  const name = URL.parse(`http://${host}`)?.hostname ?? '';
  return OUR_NAMES.includes(name) || (home !== undefined && name === home);
}
