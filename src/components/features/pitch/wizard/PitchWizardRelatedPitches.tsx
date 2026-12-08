'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { findRelatedPitchesAction, type RelatedPitch } from '@/app/actions/pitch';
import type { WizardFormData } from './config/wizard-types';

type NeedFilter = 'ALL' | 'FUNDING' | 'PARTNERS' | 'VOLUNTEERS';

type Props = { data: WizardFormData };

export function filterRelatedPitches(pitches: readonly RelatedPitch[], need: NeedFilter, stage: string): RelatedPitch[] {
  return pitches.filter((p) => {
    if (stage !== 'ALL' && p.stage !== stage) return false;
    if (need === 'FUNDING') return p.needsFunding;
    if (need === 'PARTNERS') return p.needsPartners;
    if (need === 'VOLUNTEERS') return p.needsVolunteers;
    return true;
  });
}

export default function PitchWizardRelatedPitches({ data }: Readonly<Props>) {
  const { t } = useTranslation('pitch-wizard');
  const [pitches, setPitches] = useState<RelatedPitch[]>([]);
  const [need, setNeed] = useState<NeedFilter>('ALL');
  const [stage, setStage] = useState('ALL');

  // Stable string keys: depending on the arrays themselves would refire the server action on every render.
  const rdgKey = JSON.stringify(data.rdgTags ?? []);
  const topicKey = JSON.stringify(data.topicTags ?? []);

  useEffect(() => {
    const rdgTags: string[] = JSON.parse(rdgKey);
    const topicTags: string[] = JSON.parse(topicKey);
    if (rdgTags.length === 0 && topicTags.length === 0) return;
    let cancelled = false;
    findRelatedPitchesAction({ rdgTags, topicTags })
      .then((result) => {
        if (!cancelled) setPitches(result.success && result.data ? result.data : []);
      })
      .catch(() => {
        if (!cancelled) setPitches([]);
      });
    return () => {
      cancelled = true;
    };
  }, [rdgKey, topicKey]);

  const visible = useMemo(() => filterRelatedPitches(pitches, need, stage), [pitches, need, stage]);
  if ((rdgKey === '[]' && topicKey === '[]') || pitches.length === 0) return null;

  return (
    <section aria-labelledby="pitch-wizard-related-title" className="rounded-xl border border-gray-200 dark:border-gray-700 p-5">
      <h3 id="pitch-wizard-related-title" className="font-semibold text-gray-900 dark:text-gray-100">{t('related.title')}</h3>
      <p className="mt-1 text-xs text-gray-600 dark:text-gray-400">{t('related.note')}</p>
      <div className="mt-3 flex flex-wrap gap-3 text-xs">
        <label className="flex items-center gap-2">
          <span>{t('related.filterNeed')}</span>
          <select value={need} onChange={(e) => setNeed(e.target.value as NeedFilter)} className="rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 px-2 py-1">
            <option value="ALL">{t('related.all')}</option>
            <option value="FUNDING">{t('related.needFunding')}</option>
            <option value="PARTNERS">{t('related.needPartners')}</option>
            <option value="VOLUNTEERS">{t('related.needVolunteers')}</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span>{t('related.filterStage')}</span>
          <select value={stage} onChange={(e) => setStage(e.target.value)} className="rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-200 px-2 py-1">
            <option value="ALL">{t('related.all')}</option>
            {['IDEA', 'RESEARCH', 'PROTOTYPE', 'PILOT', 'OPERATING', 'SCALING'].map((s) => (
              <option key={s} value={s}>{t(`related.stage.${s}`)}</option>
            ))}
          </select>
        </label>
      </div>
      <ul className="mt-3 space-y-3">
        {visible.map((p) => (
          <li key={p.id} className="text-sm text-gray-800 dark:text-gray-200">
            <p className="font-medium">{p.name}</p>
            <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">{p.summary}</p>
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              <Link href={`/pitch/${p.id}`} className="text-emerald-700 dark:text-emerald-300 hover:underline">{t('related.view')}</Link>
              {p.usePlatformMessaging && (
                <Link href={`/messages?userId=${encodeURIComponent(p.authorId)}`} className="text-emerald-700 dark:text-emerald-300 hover:underline">{t('related.message')}</Link>
              )}
            </div>
          </li>
        ))}
        {visible.length === 0 && <li className="text-xs text-gray-500 dark:text-gray-400">{t('related.empty')}</li>}
      </ul>
    </section>
  );
}
