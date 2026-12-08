'use client';

// Step-up re-authentication dialog. Rendered by `useStepUpAction`; not used directly.
// Prompts for the password (always) and an authenticator code (when the account has TOTP
// enabled), calls grantStepUpAction, and signals success/cancel back to the hook.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Button, Input } from '@/components/ui';
import { grantStepUpAction, getStepUpStatusAction } from '@/app/actions/step-up';
import type { StepUpPurpose } from '@/lib/step-up';

export interface StepUpDialogProps {
    /** The purpose the grant is being requested for (scopes the issued grant). */
    purpose: StepUpPurpose;
    /** Called when a grant was successfully issued. The caller should retry its action. */
    onGranted: () => void;
    /** Called when the user dismisses the dialog without re-authenticating. */
    onCancel: () => void;
}

interface CredentialFieldsProps {
    password: string;
    setPassword: (v: string) => void;
    code: string;
    setCode: (v: string) => void;
    requiresCode: boolean;
}

function StepUpCredentialFields({
    password,
    setPassword,
    code,
    setCode,
    requiresCode,
}: Readonly<CredentialFieldsProps>) {
    const { t } = useTranslation('auth');
    return (
        <>
            <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t('stepUp.passwordLabel')}
                <Input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1"
                    autoFocus
                    required
                    data-testid="step-up-password"
                />
            </label>

            {requiresCode && (
                <label className="mt-4 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    {t('stepUp.codeLabel')}
                    <Input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        className="mt-1"
                        data-testid="step-up-code"
                    />
                    <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                        {t('stepUp.codeHint')}
                    </span>
                </label>
            )}
        </>
    );
}

export function StepUpDialog({ purpose, onGranted, onCancel }: Readonly<StepUpDialogProps>) {
    const { t } = useTranslation('auth');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [requiresCode, setRequiresCode] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Ask the server whether a second factor is required so we only show the code field
    // when the account actually has TOTP enabled.
    useEffect(() => {
        let active = true;
        getStepUpStatusAction(purpose).then((res) => {
            if (active && res.success) setRequiresCode(res.data.requiresSecondFactor);
        });
        return () => {
            active = false;
        };
    }, [purpose]);

    // Declared after the status effect so the :88 anchor above stays line-stable.
    const pendingRef = useRef(false);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        // Synchronous re-entry guard: rapid double-Enter can re-fire submit
        // before the pending state re-renders (the claims approve/reject
        // pendingRef pattern).
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setError(null);
        try {
            const res = await grantStepUpAction({ purpose, password, code: code.trim() || undefined });
            if (res.success) {
                onGranted();
            } else {
                setError(res.error ?? t('stepUp.error', { defaultValue: '' }));
            }
        } catch {
            setError(t('stepUp.error', { defaultValue: '' }));
        } finally {
            pendingRef.current = false;
            setPending(false);
        }
    }

    return (
        <Modal isOpen onClose={onCancel} ariaLabel={t('stepUp.title')} data-testid="step-up-dialog">
            <form
                onSubmit={handleSubmit}
                className="w-full max-w-md rounded-2xl bg-white dark:bg-gray-900 p-6 shadow-xl"
            >
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    {t('stepUp.title')}
                </h2>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                    {requiresCode ? t('stepUp.descriptionWithCode') : t('stepUp.description')}
                </p>

                <StepUpCredentialFields
                    password={password}
                    setPassword={setPassword}
                    code={code}
                    setCode={setCode}
                    requiresCode={requiresCode}
                />

                {error && (
                    <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">
                        {error}
                    </p>
                )}

                <div className="mt-6 flex justify-end gap-3">
                    <Button type="button" variant="ghost" onClick={onCancel}>
                        {t('stepUp.cancel')}
                    </Button>
                    <Button type="submit" variant="danger" isLoading={pending}>
                        {pending ? t('stepUp.verifying') : t('stepUp.submit')}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
