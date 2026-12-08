'use client';

// useStepUpAction — the client contract for invoking a step-up-guarded server action.
//
//   const { runWithStepUp, dialog } = useStepUpAction();
//   const onDelete = async () => {
//     const res = await runWithStepUp(() => deleteAccountAction(input));
//     if (isStepUpRequired(res)) return;          // user cancelled the re-auth
//     // ...handle res (the action's normal ApiResponse)...
//   };
//   return (<>{button}{dialog}</>);
//
// `runWithStepUp` calls the action; if it returns a step-up challenge, it opens the
// dialog, waits for a grant, and transparently retries the action once. If the user
// cancels, it returns the original challenge so the caller can no-op.
//
// Concurrency: at most one grant dialog is ever open. A second concurrent
// `runWithStepUp` that receives a challenge while a grant is pending gets the
// challenge back immediately (caller no-ops, same as cancel) instead of
// overwriting the single-slot resolver and hanging the first waiter.

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { isStepUpRequired, type StepUpPurpose, type StepUpRequiredResponse } from '@/lib/step-up';
import { StepUpDialog } from '@/components/features/auth/StepUpDialog';

export interface UseStepUpAction {
    runWithStepUp: <T>(action: () => Promise<T>) => Promise<T | StepUpRequiredResponse>;
    dialog: ReactNode;
}

export function useStepUpAction(): UseStepUpAction {
    const [purpose, setPurpose] = useState<StepUpPurpose | null>(null);
    const resolverRef = useRef<((granted: boolean) => void) | null>(null);
    // A grant dialog is already open for an earlier caller. A second
    // concurrent caller must NOT overwrite the single-slot resolver (the
    // first waiter would hang or receive the wrong grant) — it gets the
    // challenge back immediately and no-ops, exactly as on cancel.
    const pendingRef = useRef(false);

    const awaitGrant = useCallback((p: StepUpPurpose) => {
        return new Promise<boolean>((resolve) => {
            resolverRef.current = resolve;
            setPurpose(p);
        });
    }, []);

    const settle = useCallback((granted: boolean) => {
        setPurpose(null);
        const resolve = resolverRef.current;
        resolverRef.current = null;
        resolve?.(granted);
    }, []);

    const runWithStepUp = useCallback(
        async <T,>(action: () => Promise<T>): Promise<T | StepUpRequiredResponse> => {
            const result = await action();
            if (!isStepUpRequired(result)) return result;
            if (pendingRef.current) return result;
            // The busy guard covers the grant wait ONLY: it clears when the
            // grant settles, before the retry, so a re-challenge from the
            // retry re-prompts normally instead of returning unprompted.
            pendingRef.current = true;
            let granted: boolean;
            try {
                granted = await awaitGrant(result.purpose);
            } finally {
                pendingRef.current = false;
            }
            if (!granted) return result;
            return action();
        },
        [awaitGrant],
    );

    const dialog = purpose ? (
        <StepUpDialog purpose={purpose} onGranted={() => settle(true)} onCancel={() => settle(false)} />
    ) : null;

    return { runWithStepUp, dialog };
}
