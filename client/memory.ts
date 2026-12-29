/** Something kept in this browser. Some browsers refuse to keep anything, and the game must work without it. */
export function recall(storage: 'localStorage' | 'sessionStorage', name: string): string | null {
  try {
    return window[storage].getItem(name);
  } catch {
    return null;
  }
}

/** Returns whether it was kept. */
export function remember(
  storage: 'localStorage' | 'sessionStorage',
  name: string,
  value: string,
): boolean {
  try {
    window[storage].setItem(name, value);
    return true;
  } catch {
    return false;
  }
}

export function forget(storage: 'localStorage' | 'sessionStorage', name: string) {
  try {
    window[storage].removeItem(name);
  } catch {
    // Then nothing was kept either.
  }
}

/** Something kept for the page that opens next, and for no other after it. */
export function recallOnce(
  storage: 'localStorage' | 'sessionStorage',
  name: string,
): string | null {
  const kept = recall(storage, name);
  forget(storage, name);
  return kept;
}
