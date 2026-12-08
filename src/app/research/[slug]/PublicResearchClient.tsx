'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { safeExternalHref } from '@/lib/url-safety';

type Mission = {
  status: string; question: string;
  updates: { narrative: string; publishedAt: Date | null; author: string | null }[];
  findings: { claim: string; claimType: string; scope: string; confidence: string; limitations: string | null; publishedAt: Date | null; links: { title: string; targetUrl: string | null }[] }[];
  generativeAnswers: { key: string; label: string; body: string; publishedAt: Date }[];
};

export default function PublicResearchClient({ mission }: Readonly<{ mission: Mission }>) {
  const { t } = useTranslation('research');
  return <main className="mx-auto max-w-3xl space-y-8 px-4 py-10 text-slate-100">
    <Link href="/research" className="text-sm text-sky-300">← {t('back')}</Link>
    <header className="space-y-3"><p className="text-sm uppercase tracking-wide text-sky-300">{mission.status.replaceAll('_', ' ')}</p><h1 className="text-3xl font-bold">{mission.question}</h1></header>
    <section><h2 className="mb-3 text-xl font-semibold">{t('progress')}</h2>{mission.updates.length ? <ol className="space-y-3">{mission.updates.map((update, index) => <li key={`${update.publishedAt}-${index}`} className="rounded-xl border border-slate-700 p-4"><p>{update.narrative}</p><p className="mt-2 text-xs text-slate-400">{update.publishedAt?.toLocaleDateString()}{update.author ? ` · ${update.author}` : ''}</p></li>)}</ol> : <p className="text-slate-400">{t('noPublic')}</p>}</section>
    <section><h2 className="mb-3 text-xl font-semibold">{t('findings')}</h2>{mission.findings.length ? <div className="space-y-3">{mission.findings.map((finding, index) => <article key={`${finding.publishedAt}-${index}`} className="rounded-xl border border-slate-700 p-4"><p className="text-xs uppercase text-sky-300">{finding.claimType} · {finding.confidence.toLowerCase()} {t('confidence').toLowerCase()}</p><h3 className="mt-2 font-semibold">{finding.claim}</h3><p className="mt-2 text-sm text-slate-300">{finding.scope}</p>{finding.limitations && <p className="mt-2 text-sm text-slate-400">{t('limitations')}: {finding.limitations}</p>}{finding.links.map((link) => (safeExternalHref(link.targetUrl) ? <a className="mt-2 block text-sm text-sky-300 underline" key={link.targetUrl} href={safeExternalHref(link.targetUrl)} rel="noreferrer">{link.title}</a> : null))}</article>)}</div> : <p className="text-slate-400">{t('noPublic')}</p>}</section>
    {mission.generativeAnswers.length > 0 && <section><h2 className="mb-3 text-xl font-semibold">{t('learning')}</h2><div className="space-y-3">{mission.generativeAnswers.map((answer) => <article key={answer.key} className="rounded-xl border border-slate-700 p-4"><h3 className="font-semibold">{t(`generative.${answer.key}`)}</h3><p className="mt-2">{answer.body}</p><p className="mt-2 text-xs text-slate-400">{answer.publishedAt.toLocaleDateString()}</p></article>)}</div></section>}
  </main>;
}
