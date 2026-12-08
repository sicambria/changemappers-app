'use client';

import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { FeedbackModal } from '@/components/features/feedback/FeedbackModal';

/**
 * Dedicated /feedback route (see §9 `sonar-code-smell-cleanup`).
 * The feedback feature is modal-based; this page hosts the same modal open by
 * default so the `menuConfig.ts` nav item resolves to a real route. Closing the
 * dialog returns to the home page. The form implementation is intentionally
 * shared with `FeedbackModal` — no duplicated submit logic.
 */
export function FeedbackPageClient() {
  const router = useRouter();
  const { t } = useTranslation(['feedback', 'common']);

  const handleClose = () => {
    router.push('/');
  };

  return (
    <main className="min-h-screen bg-white dark:bg-gray-950">
      <div className="mx-auto max-w-2xl px-4 pt-16 pb-8 text-center sm:px-6">
        <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">
          {t('title', 'Share your feedback')}
        </h1>
        <p className="mt-3 text-base text-gray-600 dark:text-gray-400">
          {t('page.subtitle', 'Tell us what you like or what could be better.')}
        </p>
      </div>
      <FeedbackModal isOpen onClose={handleClose} />
    </main>
  );
}
