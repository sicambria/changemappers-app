'use client';

import { useState, useSyncExternalStore } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type PracticeCard = { id: string; title: string; invitation: string; steps: string[] };

const STORAGE_KEY = 'cm_practice_cards_opened';
const CHANGE_EVENT = 'cm-practice-cards-change';

function readMarks(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function writeMarks(value: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Storage can be blocked; the cards work without marks.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Cards arrive in their suggested order. Marks stay in this browser and are never counted. */
export function PracticeCards({ cards }: Readonly<{ cards: PracticeCard[] }>) {
  const { t } = useTranslation('learning');
  const stored = useSyncExternalStore(subscribe, readMarks, () => '');
  const marked = new Set(stored.split(',').filter(Boolean));
  const [openId, setOpenId] = useState<string | null>(null);

  const toggle = (id: string) => {
    setOpenId(openId === id ? null : id);
    if (openId !== id && !marked.has(id)) writeMarks([...marked, id].join(','));
  };

  return (
    <div className="mt-8 space-y-4">
      {cards.map((card) => {
        const isOpen = openId === card.id;
        const isMarked = marked.has(card.id);
        return (
          <article key={card.id} className={`rounded-xl border p-5 ${isMarked ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950' : 'border-gray-200 dark:border-gray-800'}`}>
            <h2 className="text-lg font-semibold text-gray-950 dark:text-gray-50">
              <button type="button" className="flex w-full cursor-pointer items-center justify-between gap-3 rounded text-left hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700" aria-expanded={isOpen} aria-controls={`practice-${card.id}`} onClick={() => toggle(card.id)}>
                {card.title}
                <ChevronDown aria-hidden="true" className={`h-5 w-5 shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
              </button>
            </h2>
            <p className="mt-1 text-gray-700 dark:text-gray-300">{card.invitation}</p>
            {isMarked && <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">{t('practices.opened')}</p>}
            <ul id={`practice-${card.id}`} hidden={!isOpen} className="mt-3 list-disc space-y-2 pl-5 text-gray-800 dark:text-gray-200">
              {card.steps.map((step) => <li key={step}>{step}</li>)}
            </ul>
          </article>
        );
      })}
      <p className="text-sm text-gray-600 dark:text-gray-400">{t('practices.marks')}</p>
      {marked.size > 0 && (
        <button type="button" onClick={() => writeMarks('')} className="text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300">
          {t('practices.clear')}
        </button>
      )}
    </div>
  );
}
