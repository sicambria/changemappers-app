/**
 * Structured error logging for Server Actions (AUDIT-20260612-007).
 *
 * Server-only module: routes action errors through the Pino logger so they
 * carry structured fields (action name, error message, stack) instead of
 * disappearing into raw `console.error` output. Raw console usage in
 * `src/app/actions/` is forbidden by an ESLint `no-console` rule.
 *
 * Usage:
 *
 *   try {
 *     ...
 *   } catch (error) {
 *     logActionError('createThing', error, { userId });
 *     return { success: false, error: 'Something went wrong.' };
 *   }
 *
 * For a full try/catch boundary that also produces the typed failure
 * response, prefer `runAction` from `@/lib/server-action-wrapper`.
 */
import { reportError } from '@/lib/observability/report-error';

export function logActionError(
  actionName: string,
  error: unknown,
  context?: Record<string, unknown>,
): void {
  // Dual-sink: Pino (VPS logs) + Sentry. `action` stays a top-level Pino field
  // for continuity with the pre-existing structured shape (AUDIT-20260612-007).
  reportError(error, {
    scope: `action:${actionName}`,
    msg: 'Server action error',
    context: { action: actionName, ...context },
  });
}
