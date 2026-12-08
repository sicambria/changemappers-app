'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { createSession, getEncryptionConfig } from '@/app/actions/coachme';
import { encryptSessionFields, unlockEncryption } from '@/lib/coachme-crypto';
import { proveKey } from '@/lib/coachme-key-proof';
import type { CoachMeEncryptionModel } from '@/lib/coachme-crypto';
import { hasCrisisSignalInValues } from '@/lib/coachme-crisis';
import { PauseForSupport } from '@/app/coachme/components';

interface EncryptionConfig {
  model: CoachMeEncryptionModel;
  salt: string;
  encryptedDek: string | null;
}

type KeyResult = { key: CryptoKey } | { errorKey: string };

async function resolveKey(config: EncryptionConfig, password: string): Promise<KeyResult> {
  try {
    const key = await unlockEncryption(config.model === 'STRONG' ? password : '', config.salt, config.encryptedDek, config.model);
    return (await proveKey(key, config.model, password)) ? { key } : { errorKey: 'unlock.wrongPassword' };
  } catch {
    return { errorKey: 'unlock.wrongPassword' };
  }
}

type SubmitOutcome =
  | { href: string; crisis: boolean }
  | { error: string | null; errorKey: string };

async function submitEncryptedSession(
  config: EncryptionConfig,
  password: string,
  plain: Record<string, string>,
): Promise<SubmitOutcome> {
  const keyResult = await resolveKey(config, password);
  if ('errorKey' in keyResult) return { error: null, errorKey: keyResult.errorKey };

  // Crisis phrases can only be seen here, on plaintext: the server receives ciphertext only.
  const crisis = hasCrisisSignalInValues(Object.values(plain));
  const encrypted = await encryptSessionFields(plain, keyResult.key);
  const result = await createSession({ focusTag: 'OTHER', ...encrypted } as Parameters<typeof createSession>[0]);

  if (result.success && result.data) return { href: `/coachme/session/${result.data.id}`, crisis };
  return { error: 'error' in result && result.error ? result.error : null, errorKey: 'errors.startFailed' };
}

export default function NewSessionClient() {
  const { t } = useTranslation('coachme');
  const tRef = useRef(t);
  useEffect(() => { tRef.current = t; }); // §1B: mirror latest t for effects/callbacks below; no deps array on purpose
  const router = useRouter();

  const [topic, setTopic] = useState('');
  const [whyImportant, setWhyImportant] = useState('');
  const [sessionGoal, setSessionGoal] = useState('');
  const [sessionSuccessCriteria, setSessionSuccessCriteria] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [config, setConfig] = useState<EncryptionConfig | null>(null);
  const [password, setPassword] = useState('');
  const [pauseHref, setPauseHref] = useState<string | null>(null);

  useEffect(() => {
    getEncryptionConfig().then((res) => {
      if (res.success && res.data) {
        setConfig({ model: res.data.encryptionModel, salt: res.data.encryptionSalt, encryptedDek: res.data.encryptedDek });
      }
    });
  }, []);

  const handleSubmit = useCallback(async () => {
    if (topic.length < 3 || whyImportant.length < 3 || sessionGoal.length < 3 || sessionSuccessCriteria.length < 3) {
      setError(tRef.current('errors.minLength'));
      return;
    }
    if (!config) {
      setError(tRef.current('errors.encryptionNotConfigured'));
      return;
    }

    setError(null);
    setIsSubmitting(true);

    const outcome = await submitEncryptedSession(
      config,
      password,
      { customFocusTag: topic, whyImportant, sessionGoal, sessionSuccessCriteria },
    );

    if ('error' in outcome) {
      setError(outcome.error ?? tRef.current(outcome.errorKey));
      setIsSubmitting(false);
    } else if (outcome.crisis) {
      setPauseHref(outcome.href);
    } else {
      router.push(outcome.href);
    }
  }, [topic, whyImportant, sessionGoal, sessionSuccessCriteria, config, password, router]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white dark:bg-gray-900 rounded-xl shadow-lg p-6 space-y-6">
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-white">
          {t('phases.focus.title')}
        </h1>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('phases.focus.topicLabel')}
          </label>
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={t('phases.focus.topicPlaceholder')}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            rows={3}
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('phases.focus.whyImportantLabel')}
          </label>
          <textarea
            value={whyImportant}
            onChange={(e) => setWhyImportant(e.target.value)}
            placeholder={t('phases.focus.whyImportantPlaceholder')}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            rows={3}
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('phases.focus.sessionGoalLabel')}
          </label>
          <textarea
            value={sessionGoal}
            onChange={(e) => setSessionGoal(e.target.value)}
            placeholder={t('phases.focus.sessionGoalPlaceholder')}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            rows={3}
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('phases.focus.successCriteriaLabel')}
          </label>
          <textarea
            value={sessionSuccessCriteria}
            onChange={(e) => setSessionSuccessCriteria(e.target.value)}
            placeholder={t('phases.focus.successCriteriaPlaceholder')}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            rows={3}
          />
        </div>

        {config?.model === 'STRONG' && (
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('unlock.accountPasswordPlaceholder')}
            aria-label={t('unlock.accountPasswordPlaceholder')}
            autoComplete="current-password"
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
        )}

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg text-sm">
            {error}
          </div>
        )}

        <button
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="w-full py-3 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
        >
          {isSubmitting ? '...' : t('phases.focus.continueButton')}
        </button>
      </div>
      <PauseForSupport
        isOpen={pauseHref !== null}
        onClose={() => pauseHref && router.push(pauseHref)}
        onEndSession={() => router.push('/reflect')}
      />
    </div>
  );
}

