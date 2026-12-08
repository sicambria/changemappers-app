/**
 * Detects a "stale server action" failure — a client tab holding an old bundle
 * whose action ID no longer exists on a redeployed server (Next throws
 * "Failed to find Server Action ... from an older or newer deployment").
 *
 * NOTE: this is best-effort polish only. Next sanitises server-origin error
 * messages to a generic string + digest in production, so a positive match is
 * mostly a dev/nicer-copy signal. The robust recovery in `run-resilient-action`
 * does NOT depend on this returning true — it treats any thrown infrastructure
 * error as recoverable (see that module). Keep this pure and side-effect free.
 */

const STALE_SIGNATURES = [
  'Failed to find Server Action',
  'older or newer deployment',
  'An unexpected response was received from the server',
] as const;

export function isStaleServerActionError(err: unknown): boolean {
  if (!err) return false;

  let message = '';
  if (err instanceof Error) message = err.message;
  else if (typeof err === 'string') message = err;

  const digest = (err as { digest?: unknown } | null)?.digest;
  const digestStr = typeof digest === 'string' ? digest : '';

  const haystack = `${message} ${digestStr}`;
  return STALE_SIGNATURES.some((sig) => haystack.includes(sig));
}
