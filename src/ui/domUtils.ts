/**
 * Shared DOM & CSS formatting helpers for UI controllers.
 */
export function getRequiredElement<T extends HTMLElement = HTMLElement>(
  id: string,
  contextLabel = 'UI'
): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`${contextLabel}-Element #${id} nicht gefunden.`);
  }
  return el as T;
}

export function hexToCss(hex: number): string {
  return `#${(hex & 0xffffff).toString(16).padStart(6, '0')}`;
}
