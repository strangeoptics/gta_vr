/**
 * Safe `window.localStorage` wrappers that swallow private-mode / sandboxed-iframe
 * `SecurityError` and `QuotaExceededError` exceptions cleanly in one place.
 */
export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or restricted-context errors gracefully
  }
}

export function readStoredBool(key: string, fallback: boolean): boolean {
  const raw = readStorage(key);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

export function writeStoredBool(key: string, value: boolean): void {
  writeStorage(key, value ? 'true' : 'false');
}
