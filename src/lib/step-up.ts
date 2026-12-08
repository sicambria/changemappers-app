/**
 * Step-up re-authentication ("sudo mode") — shared contract.
 *
 * ──────────────────────────── CONTRACT (frozen for downstream features) ───────────────
 * Server side (guarded action):
 *   const auth = await getCurrentUser();                       // must be authenticated
 *   const gate = await requireStepUp(STEP_UP_PURPOSES.WIPE_DB, auth.data.id);  // server guard
 *   if (!gate.ok) return stepUpRequiredResponse(STEP_UP_PURPOSES.WIPE_DB, msg);
 *   // ...perform the destructive work...
 *   (`requireStepUp` lives in `@/lib/step-up-guard` — server-only, reads next/headers.)
 *
 * Client side (caller):
 *   const { runWithStepUp, dialog } = useStepUpAction();
 *   const res = await runWithStepUp(() => wipeDemoDataAction());  // auto-prompts + retries
 *   return (<>{dialog}{button}</>);
 * ──────────────────────────────────────────────────────────────────────────────────────
 *
 * This module is CLIENT-SAFE: types, purpose constants, and the cross-boundary response
 * shape only. It imports no server-only APIs so the client hook/dialog can use it. The
 * token mint/verify lives in `@/lib/auth`; the cookie + server guard in
 * `@/lib/set-auth-cookies` and `@/lib/step-up-guard`.
 */

/**
 * Every sensitive action that requires step-up declares a purpose. A grant earned for one
 * purpose can NEVER authorize another (`verifyStepUpGrantToken` checks the purpose claim),
 * which prevents a window earned by a mild action from unlocking a destructive one.
 */
export const STEP_UP_PURPOSES = {
  ACCOUNT_DELETION: 'account-deletion',
  ANALYTICS_RESET: 'analytics-reset',
  WIPE_DB: 'wipe-db',
} as const;

export type StepUpPurpose = (typeof STEP_UP_PURPOSES)[keyof typeof STEP_UP_PURPOSES];

export function isStepUpPurpose(value: unknown): value is StepUpPurpose {
  return (
    typeof value === 'string' &&
    (Object.values(STEP_UP_PURPOSES) as string[]).includes(value)
  );
}

/**
 * What a guarded server action returns when the caller lacks a valid step-up grant. It is
 * deliberately distinct from `ApiResponse` (which is a closed union) so callers can
 * narrow on the `stepUpRequired` discriminant and trigger the re-auth dialog.
 */
export type StepUpRequiredResponse = {
  success: false;
  stepUpRequired: true;
  purpose: StepUpPurpose;
  error: string;
};

export function stepUpRequiredResponse(
  purpose: StepUpPurpose,
  message: string,
): StepUpRequiredResponse {
  return { success: false, stepUpRequired: true, purpose, error: message };
}

/** Type-guard the client uses to detect a step-up challenge from any action result. */
export function isStepUpRequired(value: unknown): value is StepUpRequiredResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'stepUpRequired' in value &&
    (value as { stepUpRequired?: unknown }).stepUpRequired === true
  );
}
