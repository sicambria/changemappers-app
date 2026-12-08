'use client';

import { unstable_rethrow } from 'next/navigation';
import { toast } from 'sonner';
import { isStaleServerActionError } from './stale-server-action';

/**
 * Wraps a server-action call so a failed dispatch self-heals instead of losing
 * the user's work.
 *
 * Contract (see the draft-safe-forms plan): every target action routes through
 * `runAction` and RETURNS its business/validation/auth failures — it never
 * throws them. So a thrown error out of `run()` is infrastructure (a stale
 * server-action hash after a redeploy, or a transient network failure); both
 * recover by persisting the draft and hard-reloading (a soft retry cannot fix a
 * stale action — the action ID is baked into the loaded bundle).
 *
 * `unstable_rethrow` is called FIRST so Next control-flow throws
 * (`redirect()` / `notFound()`, which surface as throws) are never mistaken for
 * infrastructure and swallowed.
 *
 * A short-TTL sessionStorage guard bounds reloads: a misclassified throw costs
 * at most one wasted reload, never a loop.
 */

const RELOAD_GUARD_KEY = 'cm-stale-action-reload';
const GUARD_TTL_MS = 60_000;
const DEFAULT_MESSAGE = 'The app was updated — reloading to restore your work…';

export function staleActionGuardIsFresh(): boolean {
  if (globalThis.window === undefined) return false;
  try {
    const raw = globalThis.sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (!raw) return false;
    const at = Number.parseInt(raw, 10);
    return Number.isFinite(at) && Date.now() - at < GUARD_TTL_MS;
  } catch {
    return false;
  }
}

function armReloadGuard(): void {
  try {
    globalThis.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

export function clearStaleActionGuard(): void {
  if (globalThis.window === undefined) return;
  try {
    globalThis.sessionStorage.removeItem(RELOAD_GUARD_KEY);
  } catch {
    /* ignore */
  }
}

export type ResilientActionOptions = {
  /** Persist the current draft synchronously before reloading. */
  flushDraft?: () => void;
  /** Toast copy shown before the reload. */
  message?: string;
};

export async function withStaleActionRecovery<T>(
  run: () => Promise<T>,
  options: ResilientActionOptions = {},
): Promise<T | undefined> {
  try {
    const result = await run();
    // Success clears the guard so a LATER genuine redeploy can still recover.
    clearStaleActionGuard();
    return result;
  } catch (err) {
    // Re-throw Next control-flow errors (redirect/notFound) before anything else.
    unstable_rethrow(err);

    // Already reloaded within the TTL → don't loop; let normal error handling run.
    if (staleActionGuardIsFresh()) throw err;

    options.flushDraft?.();
    armReloadGuard();

    // Recovery is identical for any infra throw, so the copy is fixed. Stale-hash
    // vs transient-network discrimination lives in `stale-server-action.ts` for
    // callers that want it; here it would not change behaviour.
    const message = options.message ?? DEFAULT_MESSAGE;
    try {
      toast.warning(message);
    } catch {
      /* toast surface unavailable — reload still recovers via the draft banner */
    }

    if (globalThis.window !== undefined) globalThis.location.reload();
    return undefined;
  }
}

/**
 * Error-boundary backstop for the path where a stale server-action failure
 * surfaces as a caught render error (bypassing the in-form recovery). Unlike the
 * in-form path, a boundary can be reached by a genuine render bug, so here we
 * reload ONLY on a positively-detected stale-action error (never "any error"),
 * guarded so a false positive costs at most one reload. The draft is already
 * persisted, so after the reload the Restore banner recovers the work.
 */
export function maybeRecoverStaleActionInBoundary(error: unknown): void {
  if (globalThis.window === undefined) return;
  if (!isStaleServerActionError(error)) return;
  if (staleActionGuardIsFresh()) return;
  armReloadGuard();
  globalThis.location.reload();
}
