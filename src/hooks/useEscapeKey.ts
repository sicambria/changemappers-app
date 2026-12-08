'use client';

import { useEffect } from 'react';

type EscapeOptions = Readonly<{
  /** When true the listener is not attached. Defaults to false. */
  disabled?: boolean;
}>;

/**
 * Invokes `handler` when the Escape key is pressed anywhere in the document.
 * Shared dismiss path for modal/backdrop/menu refactors (oracle-jsx-a11y-manual):
 * one hook instead of per-component document keydown effects, so Escape parity
 * is uniform and unit-tested. Handlers that only reset state (`setX(false)`,
 * `onClose`) are idempotent; toggle-style closers must ensure exactly one
 * Escape path exists per surface (see the item plan).
 */
export function useEscapeKey(
  handler: (event: KeyboardEvent) => void,
  { disabled = false }: EscapeOptions = {},
): void {
  useEffect(() => {
    if (disabled) return undefined;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handler(event);
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [handler, disabled]);
}
