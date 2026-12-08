'use client';

import { useTranslation } from 'react-i18next';

interface RestoreDraftBannerProps {
  /** Apply the saved draft to the form. */
  onRestore: () => void;
  /** Discard the saved draft and dismiss the banner. */
  onDiscard: () => void;
}

/**
 * Dismissible "you have an unsaved draft" banner shown when a form mounts with a
 * persisted draft (see `useFormDraft`). Restore applies the draft; Discard
 * clears it. Shown for both new and edit forms so an edit form never silently
 * overrides freshly-saved DB values with a stale draft.
 */
export default function RestoreDraftBanner({ onRestore, onDiscard }: Readonly<RestoreDraftBannerProps>) {
  const { t } = useTranslation('common');

  return (
    <output className="mb-4 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
      <span className="flex items-center gap-2">
        <span aria-hidden="true">ⓘ</span>
        {t('formDraft.title', 'You have an unsaved draft from earlier.')}
      </span>
      <span className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={onRestore}
          className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
        >
          {t('formDraft.restore', 'Restore')}
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-700 dark:text-amber-200 dark:hover:bg-amber-900/40"
        >
          {t('formDraft.discard', 'Discard')}
        </button>
      </span>
    </output>
  );
}
