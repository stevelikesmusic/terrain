/** The names this computer has for itself. Home network names join them once there is sign-in. */
const OUR_NAMES = ['localhost', '127.0.0.1'];

/**
 * Whether a request called us by a name of our own. Any website can point its own name at this computer, and a
 * player's browser would then treat that website and the game as one and the same.
 */
export function isOurName(host: string | undefined): boolean {
  return OUR_NAMES.includes(URL.parse(`http://${host}`)?.hostname ?? '');
}
